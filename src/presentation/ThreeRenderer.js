import * as THREE from "three";
import { Action, CameraMode, EventType, Phase, Team } from "../core/contracts.js";
import { gridToWorld } from "../core/RuleQueries.js";
import { AssetRegistry } from "./AssetRegistry.js";
import { CameraController } from "./CameraController.js";

/**
 * Toybox Toon Three.js Renderer (60 FPS budget: <= 3 lights, <= 12 bots, <= 60 particles).
 * Strictly Presentation Layer: reads GameState & subscribes to EventBus only.
 * Owner: Sub-Agent 3 (3D Spatial UI & Child Ergonomics Agent)
 */
export class ThreeRenderer {
  constructor(container, eventBus, options = {}) {
    this.container = container;
    this.eventBus = eventBus;
    this.assets = options.assetRegistry ?? new AssetRegistry();
    this.reducedMotion = Boolean(options.reducedMotion);
    this.onContextLost = options.onContextLost ?? null;
    this.onBotClicked = options.onBotClicked ?? null;
    this.onCellClicked = options.onCellClicked ?? null;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x6ecbff);
    this.scene.fog = new THREE.Fog(0xa6e1ff, 185, 360);

    const width = container?.clientWidth || window.innerWidth || 960;
    const height = container?.clientHeight || window.innerHeight || 540;
    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.5, 650);

    this.renderer = null;
    this.webglAvailable = false;
    this._initRenderer(width, height);

    // Performance budget: <= 3 scene lights (1 Hemisphere + 1 Directional)
    const hemi = new THREE.HemisphereLight(0xffffff, 0x3b8c52, 0.95);
    const dir = new THREE.DirectionalLight(0xfffbeb, 0.85);
    dir.position.set(35, 75, 45);
    this.scene.add(hemi, dir);

    // Storybook Toybox Skybox Dome + drifting 3D fluffy cloud ring
    this.skyboxGroup = this.assets.getSkyboxProps();
    this.scene.add(this.skyboxGroup);

    this.cameraController = new CameraController(this.camera, this.renderer?.domElement);

    this.stadiumGroup = null;
    this.botMeshes = new Map();
    this.botAnimTargets = new Map();
    this.ballMesh = null;
    this.coinMesh = null;
    this.ballAnim = { from: new THREE.Vector3(50, 0, 50), to: new THREE.Vector3(50, 0, 50), t: 1, highArc: false };
    this._ballWaypoints = [];
    this.arrowsGroup = new THREE.Group();
    this.targetHighlightsGroup = new THREE.Group();
    this.hoverPreviewGroup = new THREE.Group();
    this.vfxGroup = new THREE.Group();
    this.particles = [];
    this.callouts = [];
    this.scene.add(this.arrowsGroup, this.targetHighlightsGroup, this.hoverPreviewGroup, this.vfxGroup);

    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._gameState = null;
    this._selectedBotId = null;
    this._targetingCells = [];
    this._hoveredTile = null;
    this._rafId = null;
    this._lastTime = performance.now();
    this._equippedCosmetics = {};
    this._resolutionVisualTimer = 0;
    this._botMoveDelayTimer = 0;
    this._celebrationFlipTimer = 0;
    this._blimpGoalHoldUntil = 0;
    this._blimpGoalText = "";
    this._blimpObj = null;
    this._castleFlagsObj = null;
    this._visorHoldUntil = new Map();
    this._onResize = null;
    this._onPointerUpCanvas = null;
    this._onPointerMoveCanvas = null;
    this._boundCanvas = null;
    this._unsubs = [];

    this._bindEvents();
    this._bindResizeAndClick();
    this.assets.loadOverridesManifest();
  }

  _disposeObject3D(obj) {
    if (!obj) return;
    obj.traverse((child) => {
      if (child.userData?.sharedGltfResource) return;
      if (child.geometry && typeof child.geometry.dispose === "function") {
        child.geometry.dispose();
      }
      if (child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (m && typeof m.dispose === "function") {
            m.dispose();
          }
        }
      }
    });
  }

  _initRenderer(width, height) {
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(width, height);
      this.renderer.outputEncoding = THREE.sRGBEncoding;
      if (this.container) {
        this.container.innerHTML = "";
        this.container.appendChild(this.renderer.domElement);
      }
      this.renderer.domElement.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        this.webglAvailable = false;
        if (this.onContextLost) this.onContextLost("WebGL context lost. Tap Try Again to reload!");
      });
      this.webglAvailable = true;
    } catch {
      this.webglAvailable = false;
      if (this.onContextLost) {
        this.onContextLost("WebGL is unavailable in this browser.");
      }
    }
  }

  reinitialize() {
    const width = this.container?.clientWidth || window.innerWidth || 960;
    const height = this.container?.clientHeight || window.innerHeight || 540;
    this._initRenderer(width, height);
    if (this.webglAvailable && this.renderer) {
      this.cameraController.dispose();
      this.cameraController = new CameraController(this.camera, this.renderer.domElement);
      this._bindResizeAndClick();
    }
    return this.webglAvailable;
  }

  setReducedMotion(val) {
    this.reducedMotion = Boolean(val);
  }

  _bindEvents() {
    this._unsubs.push(
      this.eventBus.on(EventType.ACTION_COMMITTED, () => {
        // Hold visual resolution window across the bot/ball glide for FPS Optical Camouflage & stationary camera comfort
        this._resolutionVisualTimer = this.reducedMotion ? 0.25 : 0.65;
        this._ballWaypoints = [];
      }),
      this.eventBus.on(EventType.BALL_RELEASED, ({ sourceBotId, action, source }) => {
        // Stage Sub-Phase 3A (ball flight) visually ahead of Sub-Phase 3B (bot glide)
        this._botMoveDelayTimer = this.reducedMotion ? 0 : 0.24;
        const botGroup = this.botMeshes.get(sourceBotId);
        if (botGroup?.userData?.cleatsGroup) {
          const cg = botGroup.userData.cleatsGroup;
          cg.visible = true;
          cg.scale.setScalar(1.22);
          setTimeout(() => {
            if (botGroup?.userData?.cleatsGroup) {
              cg.scale.setScalar(1);
              if (!cg.userData.alwaysVisible) cg.visible = false;
            }
          }, 550);
        }
        if (this._gameState) {
          const wFrom = gridToWorld(this._gameState.grid, source, 0);
          const kicker = this._gameState.bots.find((b) => b.id === sourceBotId);
          const fwdOffset = kicker ? this._getCarrierBallOffsetX(this._gameState.grid, kicker) : 0;
          if (this.ballMesh) this.ballMesh.position.set(wFrom.worldX + fwdOffset, 0, wFrom.worldZ);
          if (action === Action.HIGH_KICK) {
            this.spawnCallout("ZOOM!", wFrom.worldX, 5.5, wFrom.worldZ, "#38BDF8");
          }
          // Signature Cleat Kick VFX for Player team!
          if (kicker?.team === Team.PLAYER) {
            const cleatPreset = botGroup?.userData?.cleatsGroup?.userData?.cleatPreset;
            if (cleatPreset === "spring_boots") {
              this.spawnBurst(wFrom.worldX, 1.4, wFrom.worldZ, 0xff2e93, 14);
              if (action !== Action.HIGH_KICK) {
                this.spawnCallout("BOING! 🌀", wFrom.worldX, 5.2, wFrom.worldZ, "#FF66C4");
              }
            } else if (cleatPreset === "rocket_gold") {
              this.spawnBurst(wFrom.worldX, 1.4, wFrom.worldZ, 0xff6b00, 14);
              this.spawnBurst(wFrom.worldX, 1.8, wFrom.worldZ, 0xfacc15, 10);
            } else if (cleatPreset === "lightning_boots") {
              this.spawnBurst(wFrom.worldX, 1.6, wFrom.worldZ, 0x38bdf8, 12);
              this.spawnBurst(wFrom.worldX, 1.8, wFrom.worldZ, 0xffe047, 10);
            }
          }
        }
      }),
      this.eventBus.on(EventType.BOT_MOVED, ({ botId, from }) => {
        if (!this._gameState || this.reducedMotion || !botId?.startsWith("P_")) return;
        const trailId = this._equippedCosmetics?.trail;
        if (!trailId || trailId === "trail_default") return;
        const w = gridToWorld(this._gameState.grid, from, 0);
        if (trailId === "trail_rainbow") {
          const colors = [0xef4444, 0xfacc15, 0x22c55e, 0x38bdf8, 0xa855f7];
          const pick = colors[Math.abs(from.x * 3 + from.y) % colors.length];
          this.spawnBurst(w.worldX, 0.8, w.worldZ, pick, 6);
        } else if (trailId === "trail_zoom_bubbles") {
          this.spawnBurst(w.worldX, 1.0, w.worldZ, 0x38bdf8, 5);
        } else if (trailId === "trail_pixel_flame") {
          this.spawnBurst(w.worldX, 0.7, w.worldZ, 0xff5500, 7);
        } else {
          this.spawnBurst(w.worldX, 0.9, w.worldZ, 0xffe047, 6);
        }
      }),
      this.eventBus.on(EventType.BALL_MOVED_CELL, ({ to, altitude }) => {
        if (!this._gameState) return;
        const w = gridToWorld(this._gameState.grid, to, altitude);
        this._ballWaypoints.push({
          pos: new THREE.Vector3(w.worldX, w.worldY, w.worldZ),
          highArc: altitude === 1,
        });
      }),
      this.eventBus.on(EventType.BALL_GOALIE_SAVED, ({ pos }) => {
        if (!this._gameState) return;
        const w = gridToWorld(this._gameState.grid, pos, 0);
        this._ballWaypoints.push({ pos: new THREE.Vector3(w.worldX, 0, w.worldZ), highArc: false });
        this.spawnCallout("SAVE! 🧤", w.worldX, 5.8, w.worldZ, "#38BDF8");
      }),
      this.eventBus.on(EventType.BALL_INTERCEPTED, ({ pos }) => {
        if (!this._gameState) return;
        const w = gridToWorld(this._gameState.grid, pos, 0);
        this.spawnCallout("PICKED!", w.worldX, 5.4, w.worldZ, "#FFE047");
      }),
      this.eventBus.on(EventType.BALL_STOLEN, ({ stealerBotId, victimBotId, pos }) => {
        const victim = this.botMeshes.get(victimBotId);
        if (victim) {
          this.assets.setBotExpression(victim, "SURPRISE");
          this._visorHoldUntil.set(victimBotId, performance.now() + 1400);
        }
        if (this._gameState) {
          const w = gridToWorld(this._gameState.grid, pos, 0);
          this.spawnCallout("ZAP!", w.worldX, 5.5, w.worldZ, "#FFE047");
          this.spawnBurst(w.worldX, 2.5, w.worldZ, 0x00ffff, 12);
          const stealer = this.botMeshes.get(stealerBotId);
          if (stealer && victim) {
            this._spawnMagnetBeam(stealer.position, victim.position);
          }
        }
      }),
      this.eventBus.on(EventType.BOT_MISTAKE_TRIGGERED, ({ botId, mistake, pos }) => {
        const botGroup = this.botMeshes.get(botId);
        if (botGroup) {
          this.assets.setBotExpression(botGroup, "WHIFF");
          this._visorHoldUntil.set(botId, performance.now() + 1400);
          if (botGroup.userData.dizzyGroup && !this.reducedMotion) {
            botGroup.userData.dizzyGroup.visible = true;
            setTimeout(() => {
              if (botGroup.userData.dizzyGroup) botGroup.userData.dizzyGroup.visible = false;
            }, 1400);
          }
        }
        if (this._gameState) {
          const w = gridToWorld(this._gameState.grid, pos, 0);
          const label = mistake === "WHIFF" ? "WHIFF!" : mistake === "OVERSHOOT" ? "WHOA!" : "OOPS!";
          this.spawnCallout(label, w.worldX, 5.8, w.worldZ, "#FF8A3D");
          this.spawnBurst(w.worldX, 3.2, w.worldZ, 0xffe047, 10);
        }
      }),
      this.eventBus.on(EventType.GOAL_SCORED, ({ scoringTeam, crossPoint }) => {
        if (this._gameState && crossPoint) {
          const wg = gridToWorld(this._gameState.grid, crossPoint, 0);
          this._ballWaypoints.push({ pos: new THREE.Vector3(wg.worldX, 1.2, wg.worldZ), highArc: false });
        }
        const goalX = scoringTeam === Team.PLAYER ? 97 : 3;
        if (this._gameState) {
          this._blimpGoalText = scoringTeam === Team.PLAYER ? "GOOOAL! YOU!!" : "BOTS SCORED!";
          this._blimpGoalHoldUntil = performance.now() + 3000;
          this.assets.updateBlimpScoreboard(
            this._gameState.score?.player ?? 0,
            this._gameState.score?.opponent ?? 0,
            this._blimpGoalText
          );
        }
        const ballId = this._equippedCosmetics?.celebrationBall;
        if (scoringTeam === Team.PLAYER && ballId === "ball_confetti_flip") {
          this.spawnCallout("PARTY TIME! 🎉", goalX, 8.5, 50, "#FFE047");
          const confettiPalette = [0xef4444, 0xffe047, 0x00a8ff, 0xf472b6, 0x4ade80];
          const perColor = this.reducedMotion ? 4 : 14;
          confettiPalette.forEach((col, i) => {
            this.spawnBurst(goalX, 4.5, 44 + i * 3, col, perColor);
          });
          this._celebrationFlipTimer = this.reducedMotion ? 0 : 1.15;
        } else if (scoringTeam === Team.PLAYER && ballId === "ball_disco") {
          this.spawnCallout("DISCO GOAL! 🪩", goalX, 8.5, 50, "#F0ABFC");
          const discoColors = [0xf0abfc, 0x38bdf8, 0xfef08a, 0xa855f7];
          const perColor = this.reducedMotion ? 4 : 15;
          discoColors.forEach((col, i) => {
            this.spawnBurst(goalX - 1, 5.2, 45 + i * 3.2, col, perColor);
          });
        } else if (scoringTeam === Team.PLAYER && ballId === "ball_retro_poly") {
          this.spawnCallout("HIGH SCORE! 🕹️", goalX, 8.5, 50, "#00FFFF");
          this.spawnBurst(goalX, 4.5, 48, 0x00ffff, this.reducedMotion ? 8 : 30);
          this.spawnBurst(goalX, 4.5, 52, 0xf472b6, this.reducedMotion ? 8 : 30);
        } else if (scoringTeam === Team.PLAYER && ballId === "ball_sunburst_toon") {
          this.spawnCallout("SUPERSTAR! 🌟", goalX, 8.5, 50, "#FFE047");
          this.spawnBurst(goalX, 4.5, 50, 0xffe047, this.reducedMotion ? 10 : 36);
          this.spawnBurst(goalX, 5.0, 50, 0xf97316, this.reducedMotion ? 6 : 24);
        } else {
          this.spawnCallout("GOOOAL!", goalX, 8, 50, "#FFE047");
          this.spawnBurst(goalX, 4, 50, scoringTeam === Team.PLAYER ? 0x00a8ff : 0xff6b1a, this.reducedMotion ? 12 : 55);
        }
        const holdUntil = performance.now() + 1800;
        for (const [id, group] of this.botMeshes) {
          if (group.userData.team === scoringTeam) {
            this.assets.setBotExpression(group, "GOAL");
            this._visorHoldUntil.set(id, holdUntil);
          }
        }
      }),
      this.eventBus.on(EventType.SPIRIT_POINTS_AWARDED, ({ amount }) => {
        if (!this._gameState) return;
        const w = gridToWorld(this._gameState.grid, this._gameState.ball.pos, 0);
        this.spawnCallout(`+${amount} SP ✨`, w.worldX, 6.2, w.worldZ, "#4ADE80");
        this.spawnBurst(w.worldX, 2.8, w.worldZ, 0x4ade80, this.reducedMotion ? 10 : 28);
      })
    );
  }

  _unbindResizeAndClick() {
    if (this._onResize) {
      window.removeEventListener("resize", this._onResize);
      this._onResize = null;
    }
    if (this._boundCanvas) {
      if (this._onPointerUpCanvas) {
        this._boundCanvas.removeEventListener("pointerup", this._onPointerUpCanvas);
        this._onPointerUpCanvas = null;
      }
      if (this._onPointerMoveCanvas) {
        this._boundCanvas.removeEventListener("pointermove", this._onPointerMoveCanvas);
        this._onPointerMoveCanvas = null;
      }
      this._boundCanvas.style.cursor = "";
      this._boundCanvas = null;
    }
  }

  _setHoveredTile(tile) {
    if (this._hoveredTile === tile) return;

    // Restore previous hovered tile
    if (this._hoveredTile) {
      const prev = this._hoveredTile;
      prev.material.color.setHex(prev.userData.baseColor);
      prev.material.opacity = prev.userData.baseOpacity;
      prev.position.y = 0.18;
      if (prev.userData.borderMesh) {
        prev.userData.borderMesh.material.color.setHex(prev.userData.baseBorderColor);
      }
    }

    this._hoveredTile = tile;

    // Clear previous hover preview line
    while (this.hoverPreviewGroup.children.length > 0) {
      const child = this.hoverPreviewGroup.children[0];
      this.hoverPreviewGroup.remove(child);
      this._disposeObject3D(child);
    }

    if (!tile) {
      if (this._boundCanvas) this._boundCanvas.style.cursor = "";
      return;
    }

    // Highlight hovered tile brightly in gold-yellow so player sees exact click target
    tile.material.color.setHex(0xffe047);
    tile.material.opacity = 0.88;
    tile.position.y = 0.28;
    if (tile.userData.borderMesh) {
      tile.userData.borderMesh.material.color.setHex(0xffffff);
    }
    if (this._boundCanvas) this._boundCanvas.style.cursor = "pointer";

    // Draw live preview trajectory arrow from selected bot to hovered cell
    if (this._gameState && this._selectedBotId && tile.userData.cell) {
      const bot = this._gameState.bots.find((b) => b.id === this._selectedBotId);
      if (bot) {
        const from = gridToWorld(this._gameState.grid, bot.pos, 0);
        const to = gridToWorld(this._gameState.grid, tile.userData.cell, 0);
        const startVec = new THREE.Vector3(from.worldX, 0.45, from.worldZ);
        const endVec = new THREE.Vector3(to.worldX, 0.45, to.worldZ);
        if (startVec.distanceTo(endVec) > 0.2) {
          const line = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([startVec, endVec]),
            new THREE.LineBasicMaterial({ color: 0xffe047 })
          );
          const dir = endVec.clone().sub(startVec).normalize();
          const head = new THREE.Mesh(
            new THREE.ConeGeometry(0.95, 2.0, 8),
            new THREE.MeshBasicMaterial({ color: 0xffe047 })
          );
          head.position.copy(endVec);
          head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
          this.hoverPreviewGroup.add(line, head);
        }
      }
    }
  }

  _bindResizeAndClick() {
    this._unbindResizeAndClick();
    this._onResize = () => {
      if (!this.renderer || !this.container) return;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / Math.max(1, h);
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener("resize", this._onResize);

    if (this.renderer?.domElement) {
      this._boundCanvas = this.renderer.domElement;
      this._onPointerMoveCanvas = (e) => {
        if (!this._gameState || this._targetingCells.length === 0) {
          if (this._hoveredTile) this._setHoveredTile(null);
          return;
        }
        const rect = this.renderer.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        this.raycaster.setFromCamera(ndc, this.camera);
        const cellHits = this.raycaster.intersectObjects(this.targetHighlightsGroup.children, false);
        const hitTile = cellHits.length > 0 && cellHits[0].object.userData.cell ? cellHits[0].object : null;
        this._setHoveredTile(hitTile);
      };
      this.renderer.domElement.addEventListener("pointermove", this._onPointerMoveCanvas);

      this._onPointerUpCanvas = (e) => {
        if (!this._gameState || this.cameraController.wasDrag()) return;
        const rect = this.renderer.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        this.raycaster.setFromCamera(ndc, this.camera);

        // If targeting mode active, prioritize in-range 3D teammate clicks (for PASS/HIGH_KICK/THROW_IN) then target tiles (Audit #8 A8-4)
        if (this._targetingCells.length > 0 && this.onCellClicked) {
          const isPassTargetAction =
            this._targetingAction === Action.PASS ||
            this._targetingAction === Action.HIGH_KICK ||
            this._targetingAction === Action.THROW_IN;
          if (isPassTargetAction) {
            const visibleAllies = [...this.botMeshes.entries()]
              .filter(([id, m]) => m.visible && id.startsWith("P_"))
              .map(([, m]) => m.userData.bodyGroup || m);
            const allyHits = this.raycaster.intersectObjects(visibleAllies, true);
            if (allyHits.length > 0) {
              let obj = allyHits[0].object;
              while (obj && !obj.userData.botId) obj = obj.parent;
              const hitBot = obj?.userData?.botId
                ? this._gameState.bots.find((b) => b.id === obj.userData.botId)
                : null;
              if (
                hitBot &&
                this._targetingCells.some((c) => c.x === hitBot.pos.x && c.y === hitBot.pos.y)
              ) {
                this.onCellClicked({ x: hitBot.pos.x, y: hitBot.pos.y });
                return;
              }
            }
          }

          const cellHits = this.raycaster.intersectObjects(this.targetHighlightsGroup.children, false);
          if (cellHits.length > 0 && cellHits[0].object.userData.cell) {
            this.onCellClicked(cellHits[0].object.userData.cell);
            return;
          }
        }

        // Check bot body hit ONLY (never invisible beacons/rings or hidden FPS viewpoint bot)
        const botBodies = [...this.botMeshes.values()]
          .filter((m) => m.visible)
          .map((m) => m.userData.bodyGroup || m);
        const hits = this.raycaster.intersectObjects(botBodies, true);
        if (hits.length > 0 && this.onBotClicked) {
          let obj = hits[0].object;
          while (obj && !obj.userData.botId) obj = obj.parent;
          if (obj?.userData?.botId) {
            this.onBotClicked(obj.userData.botId, { x: e.clientX, y: e.clientY });
            return;
          }
        }
      };
      this.renderer.domElement.addEventListener("pointerup", this._onPointerUpCanvas);
    }
  }

  /**
   * Computes a presentation-only forward world-X offset so the possessed soccer ball sits clearly
   * in front of where the carrier bot is facing (+X for Player, -X for Opponent) instead of under it.
   */
  _getCarrierBallOffsetX(grid, ownerBot) {
    if (!ownerBot) return 0;
    const cellX = 100 / (grid?.cols || 14);
    const baseReach = ownerBot.role === "MIDFIELDER" ? 2.55 : ownerBot.isGoalie ? 2.45 : 2.15;
    const mag = Math.max(1.85, Math.min(baseReach, cellX * 0.36));
    return ownerBot.team === Team.PLAYER ? mag : -mag;
  }

  _getBallVisualTarget(gameState) {
    const bw = gridToWorld(gameState.grid, gameState.ball.pos, gameState.ball.altitude);
    let offsetX = 0;
    if (gameState.ball.isPossessed && gameState.ball.ownerBotId && gameState.ball.altitude === 0) {
      const owner = gameState.bots.find((b) => b.id === gameState.ball.ownerBotId);
      offsetX = this._getCarrierBallOffsetX(gameState.grid, owner);
    }
    return new THREE.Vector3(bw.worldX + offsetX, bw.worldY, bw.worldZ);
  }

  syncMatchScene(gameState, equippedCosmetics = {}) {
    this._gameState = gameState;
    this._equippedCosmetics = equippedCosmetics;

    // Rebuild stadium for grid density (dispose old GPU resources)
    if (this.stadiumGroup) {
      this.scene.remove(this.stadiumGroup);
      this._disposeObject3D(this.stadiumGroup);
    }
    this.stadiumGroup = this.assets.getStadiumProps(gameState.grid);
    this.scene.add(this.stadiumGroup);
    this._blimpObj = this.stadiumGroup.getObjectByName("scoreboard_blimp");
    this._castleFlagsObj = this.stadiumGroup.getObjectByName("castle_flags");
    this._blimpGoalHoldUntil = 0;
    this.assets.updateBlimpScoreboard(
      gameState.score?.player ?? 0,
      gameState.score?.opponent ?? 0,
      gameState.mode === "DRILL" ? "TRAINING DRILL!" : `HALF ${gameState.half ?? 1}`
    );

    // Rebuild bot meshes (<= 12 rigs)
    for (const [, mesh] of this.botMeshes) {
      this.scene.remove(mesh);
      this._disposeObject3D(mesh);
    }
    this.botMeshes.clear();
    this.botAnimTargets.clear();
    this._visorHoldUntil.clear();

    for (const bot of gameState.bots) {
      const cosmetics = bot.team === Team.PLAYER ? equippedCosmetics : {};
      const mesh = this.assets.getBotMesh(bot.team, bot.role, cosmetics);
      mesh.userData.botId = bot.id;
      const w = gridToWorld(gameState.grid, bot.pos, 0);
      mesh.position.set(w.worldX, 0, w.worldZ);
      this.scene.add(mesh);
      this.botMeshes.set(bot.id, mesh);
      this.botAnimTargets.set(bot.id, new THREE.Vector3(w.worldX, 0, w.worldZ));
    }

    // Rebuild ball mesh
    if (this.ballMesh) {
      this.scene.remove(this.ballMesh);
      this._disposeObject3D(this.ballMesh);
    }
    this.ballMesh = this.assets.getBallMesh(equippedCosmetics.celebrationBall);
    const startBallVec = this._getBallVisualTarget(gameState);
    this.ballMesh.position.copy(startBallVec);
    this.ballAnim = {
      from: startBallVec.clone(),
      to: startBallVec.clone(),
      t: 1,
      highArc: false,
    };
    this._ballWaypoints = [];
    this.scene.add(this.ballMesh);

    // 3D Midfield Coin (visible during Phase.COIN_TOSS)
    if (this.coinMesh) {
      this.scene.remove(this.coinMesh);
      this._disposeObject3D(this.coinMesh);
    }
    this.coinMesh = this.assets.getCoinMesh();
    this.coinMesh.position.set(50, 14, 50);
    this.coinMesh.visible = gameState.phase === Phase.COIN_TOSS;
    this.scene.add(this.coinMesh);

    this.cameraController.resetForMode(gameState.cameraMode);
    this.refreshTacticalArrows(gameState);
  }

  updateFromState(gameState, selectedBotId = null) {
    this._gameState = gameState;
    this._selectedBotId = selectedBotId;
    if (!gameState) return;

    const blimpBanner =
      performance.now() < this._blimpGoalHoldUntil && this._blimpGoalText
        ? this._blimpGoalText
        : gameState.phase === Phase.MATCH_END
          ? "FULL TIME!"
          : gameState.phase === Phase.HALF_TIME
            ? "HALF TIME!"
            : gameState.mode === "DRILL"
              ? "COACH DRILL!"
              : `HALF ${gameState.half} • ${gameState.turnsLeft}T`;
    this.assets.updateBlimpScoreboard(
      gameState.score?.player ?? 0,
      gameState.score?.opponent ?? 0,
      blimpBanner
    );

    const isResolution =
      this._resolutionVisualTimer > 0 ||
      gameState.phase === Phase.RESOLUTION_3A_BALL ||
      gameState.phase === Phase.RESOLUTION_3B_BOTS;

    const activeFpsBotId =
      gameState.cameraMode === CameraMode.FIRST_PERSON && gameState.phase !== Phase.COIN_TOSS
        ? gameState.viewpointBotId || "P_MID"
        : null;

    for (const bot of gameState.bots) {
      const mesh = this.botMeshes.get(bot.id);
      if (!mesh) continue;
      const w = gridToWorld(gameState.grid, bot.pos, 0);
      this.botAnimTargets.set(bot.id, new THREE.Vector3(w.worldX, 0, w.worldZ));

      // Selection ring, Ball-Carrier Possession Ring, & 3D Vertical Highlight Beacon
      mesh.userData.selectRing.visible = bot.id === selectedBotId;
      if (mesh.userData.possessionRing) {
        mesh.userData.possessionRing.visible =
          Boolean(gameState.ball.isPossessed && gameState.ball.ownerBotId === bot.id);
      }
      mesh.userData.beacon.visible = bot.id === gameState.highlightedBotId;

      // First-Person Viewpoint Visibility:
      // The currently occupied ally bot is completely invisible in FIRST_PERSON so it never blocks the camera.
      // Switching to another bot, DRONE, or SIDELINE immediately makes the previous bot reappear.
      const isFpsOccupied = activeFpsBotId !== null && bot.id === activeFpsBotId;

      if (isFpsOccupied) {
        // Stay completely invisible while occupying this bot (if it detaches during resolution, tick() reveals it with 60% camo)
        mesh.visible = false;
        this.assets.setOpticalCamouflage(mesh, isResolution, this.reducedMotion);
      } else {
        mesh.visible = true;
        this.assets.setOpticalCamouflage(mesh, false, this.reducedMotion);
      }
    }

    if (this.coinMesh) {
      const wasCoinToss = this.coinMesh.visible;
      this.coinMesh.visible = gameState.phase === Phase.COIN_TOSS;
      // Snap ball cleanly to kickoff carrier right after Coin Toss resolves
      if (wasCoinToss && gameState.phase !== Phase.COIN_TOSS && this.ballMesh) {
        const kickoffTarget = this._getBallVisualTarget(gameState);
        this.ballMesh.position.copy(kickoffTarget);
        this.ballAnim = { from: kickoffTarget.clone(), to: kickoffTarget.clone(), t: 1, highArc: false };
        this._ballWaypoints = [];
      }
    }

    const finalTarget = this._getBallVisualTarget(gameState);
    // Append final position only if step-by-step waypoints didn't already end there
    const lastQueued =
      this._ballWaypoints.length > 0
        ? this._ballWaypoints[this._ballWaypoints.length - 1].pos
        : this.ballAnim.to;
    if (lastQueued.distanceToSquared(finalTarget) > 0.01) {
      this._ballWaypoints.push({
        pos: finalTarget,
        highArc: gameState.ball.altitude === 1 || gameState.ball.flightAction === Action.HIGH_KICK,
      });
    }

    this.refreshTacticalArrows(gameState);
  }

  setTargetingCells(cells, action, blockedCells = []) {
    this._setHoveredTile(null);
    this._targetingCells = cells || [];
    this._targetingAction = action ?? null;
    while (this.targetHighlightsGroup.children.length > 0) {
      const child = this.targetHighlightsGroup.children[0];
      this.targetHighlightsGroup.remove(child);
      this._disposeObject3D(child);
    }
    if (!this._gameState || (this._targetingCells.length === 0 && blockedCells.length === 0)) return;

    const cellX = 100 / this._gameState.grid.cols;
    const cellZ = 100 / this._gameState.grid.rows;

    // Distinct high-contrast translucent team-blue MOVE grid & clear action-coded overlays
    const color =
      action === Action.SHOOT
        ? 0xff3b3b
        : action === Action.PASS || action === Action.THROW_IN
          ? 0x00d4ff
          : action === Action.HIGH_KICK
            ? 0xa855f7
            : action === Action.INTERCEPT
              ? 0xf59e0b
              : 0x00a8ff; // Team Neon Blue for MOVE (pops clearly off green turf!)

    const borderColor =
      action === Action.SHOOT
        ? 0xfef08a
        : action === Action.HIGH_KICK
          ? 0xf5d0fe
          : 0xe0f2fe;

    const baseOpacity = action === Action.MOVE ? 0.56 : 0.48;

    for (const cell of this._targetingCells) {
      const w = gridToWorld(this._gameState.grid, cell, 0);
      const planeGeo = new THREE.PlaneGeometry(cellX * 0.9, cellZ * 0.9);
      const tile = new THREE.Mesh(
        planeGeo,
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: baseOpacity,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      tile.rotation.x = -Math.PI / 2;
      tile.position.set(w.worldX, 0.18, w.worldZ);

      // Crisp bright border frame around every selectable tile
      const borderMesh = new THREE.LineSegments(
        new THREE.EdgesGeometry(planeGeo),
        new THREE.LineBasicMaterial({ color: borderColor })
      );
      borderMesh.position.z = 0.02;
      tile.add(borderMesh);

      tile.userData = {
        cell,
        baseColor: color,
        baseOpacity,
        borderMesh,
        baseBorderColor: borderColor,
      };
      this.targetHighlightsGroup.add(tile);
    }

    // Show faint red non-clickable keep-out tiles for neighbor cells restricted by Kickoff/Build-Out/Corner/Box rules
    for (const blocked of blockedCells) {
      const w = gridToWorld(this._gameState.grid, blocked, 0);
      const planeGeo = new THREE.PlaneGeometry(cellX * 0.86, cellZ * 0.86);
      const tile = new THREE.Mesh(
        planeGeo,
        new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      tile.rotation.x = -Math.PI / 2;
      tile.position.set(w.worldX, 0.16, w.worldZ);
      tile.raycast = () => {};
      const borderMesh = new THREE.LineSegments(
        new THREE.EdgesGeometry(planeGeo),
        new THREE.LineBasicMaterial({ color: 0xfca5a5 })
      );
      borderMesh.position.z = 0.02;
      tile.add(borderMesh);
      this.targetHighlightsGroup.add(tile);
    }
  }

  refreshTacticalArrows(gameState) {
    while (this.arrowsGroup.children.length > 0) {
      const child = this.arrowsGroup.children[0];
      this.arrowsGroup.remove(child);
      this._disposeObject3D(child);
    }
    if (!gameState || gameState.phase !== Phase.PLANNING) return;

    for (const bot of gameState.bots) {
      if (bot.team !== Team.PLAYER) continue;
      const explicit = bot.queuedAction;
      const act = explicit || bot.defaultIntent;
      if (!act || act.action === Action.WAIT || act.action === Action.BLOCK) continue;

      const from = gridToWorld(gameState.grid, bot.pos, 0);
      const to = gridToWorld(gameState.grid, act.target, 0);
      const startVec = new THREE.Vector3(from.worldX, 0.35, from.worldZ);
      const endVec = new THREE.Vector3(to.worldX, 0.35, to.worldZ);
      if (startVec.distanceTo(endVec) < 0.2) continue;

      const color = explicit ? 0xffe047 : 0xe2e8f0;
      const pts = [startVec, endVec];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);

      let line;
      if (explicit) {
        line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, linewidth: 2 }));
      } else {
        line = new THREE.Line(
          geo,
          new THREE.LineDashedMaterial({ color, dashSize: 1.2, gapSize: 0.9, transparent: true, opacity: 0.55 })
        );
        line.computeLineDistances();
      }
      this.arrowsGroup.add(line);

      // Arrowhead cone
      const dir = endVec.clone().sub(startVec).normalize();
      const head = new THREE.Mesh(
        new THREE.ConeGeometry(explicit ? 0.85 : 0.6, explicit ? 1.8 : 1.3, 8),
        new THREE.MeshBasicMaterial({ color, transparent: !explicit, opacity: explicit ? 1 : 0.55 })
      );
      head.position.copy(endVec);
      head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      this.arrowsGroup.add(head);
    }
  }

  _spawnMagnetBeam(fromPos, toPos) {
    const pts = [
      new THREE.Vector3(fromPos.x, 2, fromPos.z),
      new THREE.Vector3(toPos.x, 2, toPos.z),
    ];
    const beam = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x00ffff })
    );
    this.vfxGroup.add(beam);
    setTimeout(() => {
      this.vfxGroup.remove(beam);
      this._disposeObject3D(beam);
    }, 450);
  }

  spawnCallout(text, x, y, z, colorHex = "#FFE047") {
    const sprite = this.assets.createComicCallout(text, colorHex);
    sprite.position.set(x, y, z);
    this.vfxGroup.add(sprite);
    this.callouts.push({ sprite, life: 1.15 });
  }

  spawnBurst(x, y, z, color, count = 20) {
    const maxTotal = this.reducedMotion ? 12 : 60;
    const available = Math.max(0, maxTotal - this.particles.length);
    const capped = Math.min(count, available);
    if (capped <= 0) return;
    const geo = new THREE.BoxGeometry(0.45, 0.45, 0.45);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < capped; i += 1) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      const angle = (i / capped) * Math.PI * 2;
      const speed = 4 + (i % 5) * 2.2;
      this.vfxGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * speed,
        vy: 6 + (i % 4) * 2.5,
        vz: Math.sin(angle) * speed,
        life: 0.9,
      });
    }
  }

  getBotScreenPosition(botId) {
    const mesh = this.botMeshes.get(botId);
    if (!mesh || !mesh.visible || !this.renderer) {
      return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    }
    const v = mesh.position.clone().add(new THREE.Vector3(0, 2.5, 0));
    v.project(this.camera);
    if (v.z > 1) {
      return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    }
    const rect = this.renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + ((v.x + 1) / 2) * rect.width,
      y: rect.top + ((-v.y + 1) / 2) * rect.height,
    };
  }

  startLoop(onFrame) {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    const tick = (now) => {
      this._rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - this._lastTime) / 1000);
      this._lastTime = now;

      const lerpDuration = this.reducedMotion ? 0.2 : 0.5;
      const botLerpFactor = Math.min(1, dt / (lerpDuration * 0.4));

      if (this._botMoveDelayTimer > 0) {
        this._botMoveDelayTimer = Math.max(0, this._botMoveDelayTimer - dt);
      }

      if (this._celebrationFlipTimer > 0) {
        this._celebrationFlipTimer = Math.max(0, this._celebrationFlipTimer - dt);
      }

      // Smooth bot glide (staged after 3A ball flight), gentle hover bob, & live cosmetic animation
      for (const [id, mesh] of this.botMeshes) {
        const target = this.botAnimTargets.get(id);
        if (target && this._botMoveDelayTimer <= 0) {
          mesh.position.x = THREE.MathUtils.lerp(mesh.position.x, target.x, botLerpFactor);
          mesh.position.z = THREE.MathUtils.lerp(mesh.position.z, target.z, botLerpFactor);
        }
        if (mesh.userData.bodyGroup && !this.reducedMotion) {
          const isFlipping = this._celebrationFlipTimer > 0 && mesh.userData.team === Team.PLAYER;
          if (isFlipping) {
            const prog = 1 - this._celebrationFlipTimer / 1.15;
            mesh.userData.bodyGroup.position.y = Math.sin(prog * Math.PI) * 2.8;
            mesh.userData.bodyGroup.rotation.x = prog * Math.PI * 2;
          } else {
            mesh.userData.bodyGroup.position.y = Math.sin(now * 0.005 + mesh.position.x) * 0.14;
            mesh.userData.bodyGroup.rotation.x = 0;
          }
        }
        if (mesh.userData.dizzyGroup?.visible && !this.reducedMotion) {
          mesh.userData.dizzyGroup.rotation.y += dt * 5;
        }
        this.assets.animateCosmetics(mesh, null, now, dt, this.reducedMotion);
      }

      this.assets.animateCosmetics(null, this.ballMesh, now, dt, this.reducedMotion);

      // Step-by-step Ball Waypoint Playback + Parabolic HIGH_KICK arc peaking at y = 4.5
      if (this.ballMesh) {
        if (this.ballAnim.t >= 1 && this._ballWaypoints.length > 0) {
          const nextWp = this._ballWaypoints.shift();
          this.ballAnim = {
            from: this.ballMesh.position.clone(),
            to: nextWp.pos,
            t: 0,
            highArc: nextWp.highArc,
          };
        }
        if (this.ballAnim.t < 1) {
          const stepDur = this._ballWaypoints.length > 0
            ? (this.reducedMotion ? 0.07 : 0.14)
            : lerpDuration;
          this.ballAnim.t = Math.min(1, this.ballAnim.t + dt / Math.max(0.04, stepDur));
          const t = this.ballAnim.t;
          const pos = new THREE.Vector3().lerpVectors(this.ballAnim.from, this.ballAnim.to, t);
          if (this.ballAnim.highArc) {
            pos.y = Math.max(pos.y, Math.sin(t * Math.PI) * 4.5);
          }
          this.ballMesh.position.copy(pos);
          if (this.ballMesh.userData.shadow) {
            this.ballMesh.userData.shadow.position.y = -pos.y + 0.05;
          }
        } else if (
          this._gameState?.ball?.isPossessed &&
          this._gameState.ball.ownerBotId &&
          this._ballWaypoints.length === 0
        ) {
          // Keep possessed ball visibly riding right in front of the carrier bot as it glides
          const ownerBot = this._gameState.bots.find((b) => b.id === this._gameState.ball.ownerBotId);
          const ownerMesh = this.botMeshes.get(this._gameState.ball.ownerBotId);
          if (ownerBot && ownerMesh) {
            const offsetX = this._getCarrierBallOffsetX(this._gameState.grid, ownerBot);
            this.ballMesh.position.set(ownerMesh.position.x + offsetX, 0, ownerMesh.position.z);
            if (this.ballMesh.userData.ballMesh && !this.reducedMotion) {
              this.ballMesh.userData.ballMesh.rotation.y += dt * 1.8;
            }
          }
        }
      }

      // Spin 3D Coin during Phase.COIN_TOSS
      if (this.coinMesh?.visible && !this.reducedMotion) {
        this.coinMesh.rotation.y += dt * 4.2;
        this.coinMesh.position.y = 14 + Math.sin(now * 0.005) * 1.4;
      }

      // Animate Giant Scoreboard Blimp (gentle bob + twin spinning propellers), waving Castle flags, & drifting sky clouds!
      const blimp = this._blimpObj;
      if (blimp && !this.reducedMotion) {
        const baseY = blimp.userData?.baseY ?? 30;
        blimp.position.y = baseY + Math.sin(now * 0.0012) * 1.6;
        blimp.rotation.z = Math.sin(now * 0.0009) * 0.025;
        const props = blimp.userData?.propellers;
        if (props) {
          for (const hub of props.children) {
            hub.rotation.z += dt * 11;
          }
        }
      }
      const castleFlags = this._castleFlagsObj;
      if (castleFlags && !this.reducedMotion) {
        for (const flag of castleFlags.children) {
          const phase = flag.userData?.phase ?? 0;
          flag.rotation.y = Math.sin(now * 0.0045 + phase) * 0.24;
        }
      }
      if (this.skyboxGroup?.userData?.cloudsGroup && !this.reducedMotion) {
        this.skyboxGroup.userData.cloudsGroup.rotation.y += dt * 0.012;
      }

      // Tick visual resolution window (Optical Camouflage when detached + stationary FPS camera during glide)
      if (this._resolutionVisualTimer > 0) {
        this._resolutionVisualTimer = Math.max(0, this._resolutionVisualTimer - dt);
        if (this._gameState?.cameraMode === CameraMode.FIRST_PERSON && this._gameState.phase !== Phase.COIN_TOSS) {
          const vpId = this._gameState.viewpointBotId || "P_MID";
          const vpMesh = this.botMeshes.get(vpId);
          if (vpMesh) {
            if (this._resolutionVisualTimer > 0) {
              // Reveal with 60% Optical Camouflage only if the occupied bot actually detached from the stationary camera
              const dx = vpMesh.position.x - this.camera.position.x;
              const dz = vpMesh.position.z - this.camera.position.z;
              const detached = Math.hypot(dx, dz) > 1.8;
              vpMesh.visible = detached;
              this.assets.setOpticalCamouflage(vpMesh, detached, this.reducedMotion);
            } else {
              // Back inside viewpoint bot after resolution -> completely invisible again
              vpMesh.visible = false;
              this.assets.setOpticalCamouflage(vpMesh, false, this.reducedMotion);
            }
          }
        }
      }

      // Reset expired LED visor expressions back to HAPPY
      for (const [id, until] of this._visorHoldUntil) {
        if (now >= until) {
          const mesh = this.botMeshes.get(id);
          if (mesh) this.assets.setBotExpression(mesh, "HAPPY");
          this._visorHoldUntil.delete(id);
        }
      }

      // Update particles
      for (let i = this.particles.length - 1; i >= 0; i -= 1) {
        const p = this.particles[i];
        p.life -= dt;
        p.vy -= 18 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y = Math.max(0.2, p.mesh.position.y + p.vy * dt);
        p.mesh.position.z += p.vz * dt;
        if (p.life <= 0) {
          this.vfxGroup.remove(p.mesh);
          this._disposeObject3D(p.mesh);
          this.particles.splice(i, 1);
        }
      }

      // Update comic callouts
      for (let i = this.callouts.length - 1; i >= 0; i -= 1) {
        const c = this.callouts[i];
        c.life -= dt;
        c.sprite.position.y += dt * 2.2;
        c.sprite.material.opacity = Math.max(0, c.life);
        if (c.life <= 0) {
          this.vfxGroup.remove(c.sprite);
          c.sprite.material.map?.dispose();
          c.sprite.material.dispose();
          this.callouts.splice(i, 1);
        }
      }

      if (this._gameState) {
        this.cameraController.update(
          this._gameState,
          dt,
          this.reducedMotion,
          this._resolutionVisualTimer > 0
        );
      }
      if (typeof onFrame === "function") onFrame(dt);

      if (this.webglAvailable && this.renderer) {
        this.renderer.render(this.scene, this.camera);
      }
    };
    this._rafId = requestAnimationFrame(tick);
  }

  dispose() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    for (const unsub of this._unsubs) unsub();
    this._unbindResizeAndClick();
    this.cameraController?.dispose();
    this.renderer?.dispose();
  }
}
