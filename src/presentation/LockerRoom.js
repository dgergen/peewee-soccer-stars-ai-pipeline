import * as THREE from "three";
import { BotRole, Team } from "../core/contracts.js";
import { AssetRegistry } from "./AssetRegistry.js";
import { getExtendedCosmeticsCatalog } from "./PipelineContentLoader.js";

/**
 * 3D Locker Room Store (20 procedural cosmetics across 5 categories, rotating 3D bot preview).
 * Immediate, permanent, non-refundable SP spending persisted via SaveManager.
 * Owner: Sub-Agent 3 (3D Spatial UI & Child Ergonomics Agent)
 */

const CATEGORIES = [
  { id: "chassis", label: "🤖 Chassis" },
  { id: "trail", label: "✨ Trails" },
  { id: "headgear", label: "🎩 Headgear" },
  { id: "cleats", label: "👟 Cleats" },
  { id: "celebrationBall", label: "⚽ Balls" },
];

const PREVIEW_ROLES = [
  { role: BotRole.GOALIE, label: "⚓ GK" },
  { role: BotRole.DEFENDER_L, label: "🛡️ Def" },
  { role: BotRole.MIDFIELDER, label: "🐴 Mid" },
  { role: BotRole.FORWARD_L, label: "🗡️ Fwd" },
];

const ITEM_SHOWCASE = {
  // Chassis
  chassis_default: { icon: "🤖", rarity: "STARTER", perk: "Classic Neon Blue team armor & cape.", burstColor: 0x00a8ff },
  chassis_neon_stripe: { icon: "⚡", rarity: "RARE", perk: "Glowing cyber-lime energy stripes + twin shoulder fins!", burstColor: 0x39ff14 },
  chassis_bumblebee: { icon: "🐝", rarity: "RARE", perk: "Gold & black racing armor + fluttering aero buzz-wings!", burstColor: 0xfacc15 },
  chassis_galaxy: { icon: "🌌", rarity: "EPIC", perk: "Cosmic nebula starfield armor + orbiting Saturn halo ring!", burstColor: 0xc084fc },
  // Trails
  trail_default: { icon: "💠", rarity: "STARTER", perk: "Clean sky-blue hover thruster glow.", burstColor: 0x38bdf8 },
  trail_rainbow: { icon: "🌈", rarity: "RARE", perk: "Orbiting 6-color prism crystals + rainbow movement sparkles!", burstColor: 0xf472b6 },
  trail_zoom_bubbles: { icon: "💬", rarity: "EPIC", perk: "Floating comic \"ZOOM!\" badge + pop-art speed bubbles!", burstColor: 0xffe047 },
  trail_pixel_flame: { icon: "🔥", rarity: "EPIC", perk: "Flickering voxel fire ring + blazing flame trail on moves!", burstColor: 0xff5500 },
  trail_castle_stars: { icon: "🏰", rarity: "LEGENDARY", perk: "AI Pipeline 3D castle stars orbiting your hover thruster!", burstColor: 0xffe047 },
  // Headgear
  headgear_default: { icon: "🙂", rarity: "STARTER", perk: "Clean helmet & visor with no extra topper.", burstColor: 0x94a3b8 },
  headgear_dragon_shades: { icon: "🐉", rarity: "RARE", perk: "Spiky emerald dragon-wing shades with golden aviator lenses!", burstColor: 0x22c55e },
  headgear_foam_antenna: { icon: "☝️", rarity: "EPIC", perk: "Bouncy spring-mounted #1 Foam Finger that wobbles live!", burstColor: 0xef4444 },
  headgear_viking: { icon: "⚔️", rarity: "LEGENDARY", perk: "Steel Viking crown with gold rivets & huge curved ivory horns!", burstColor: 0xfacc15 },
  headgear_blimp_goggles: { icon: "🥽", rarity: "LEGENDARY", perk: "AI Pipeline 3D blimp pilot goggles with golden rims!", burstColor: 0x38bdf8 },
  // Cleats
  cleats_default: { icon: "👟", rarity: "STARTER", perk: "Holo-cyan cleat flash whenever your bot kicks.", burstColor: 0x00ffff },
  cleats_spring_boots: { icon: "🌀", rarity: "EPIC", perk: "Giant pink cartoon spring-boots + \"BOING!\" kick burst!", burstColor: 0xff2e93 },
  cleats_rocket_gold: { icon: "🚀", rarity: "EPIC", perk: "Golden twin-thruster jet boots with live flame exhaust!", burstColor: 0xff6b00 },
  cleats_turbo_lightning: { icon: "⚡", rarity: "LEGENDARY", perk: "Winged thunderbolt boots + crackling electric kick burst!", burstColor: 0xffe047 },
  // Celebration Balls
  ball_default: { icon: "⚽", rarity: "STARTER", perk: "Classic Peewee soccer ball & team goal burst.", burstColor: 0xffffff },
  ball_confetti_flip: { icon: "🎉", rarity: "EPIC", perk: "Party ball + team 360° victory backflip & Confetti Cannon!", burstColor: 0xf472b6 },
  ball_disco: { icon: "🪩", rarity: "LEGENDARY", perk: "Mirror-tile disco ball + rainbow strobe \"DISCO GOAL!\" show!", burstColor: 0xf0abfc },
  ball_retro_poly: { icon: "🕹️", rarity: "LEGENDARY", perk: "Neon wireframe cyber ball + arcade \"HIGH SCORE!\" explosion!", burstColor: 0x00ffff },
  ball_sunburst_toon: { icon: "🌟", rarity: "LEGENDARY", perk: "AI Pipeline 3D golden sunburst ball + \"SUPERSTAR!\" burst!", burstColor: 0xffe047 },
};

function getShowcaseMeta(item) {
  if (ITEM_SHOWCASE[item.id]) return ITEM_SHOWCASE[item.id];
  const fallbackRarity = item.cost >= 150 ? "LEGENDARY" : item.cost >= 100 ? "EPIC" : item.cost > 0 ? "RARE" : "STARTER";
  return {
    icon: item.source === "AI_PIPELINE" ? "✨" : "⭐",
    rarity: fallbackRarity,
    perk: item.description || "Custom Sporting Spirit 3D gear visible in every match!",
    burstColor: 0xffe047,
  };
}

export class LockerRoom {
  constructor(saveManager, audioManager, onClose) {
    this.saveManager = saveManager;
    this.audioManager = audioManager;
    this.onClose = onClose;

    this.activeCategory = "chassis";
    this.previewRole = BotRole.MIDFIELDER;
    this.previewOverrides = {};
    this.pendingPurchaseItem = null;
    this.assets = new AssetRegistry();
    this._previewRenderer = null;
    this._previewScene = null;
    this._previewCamera = null;
    this._previewBot = null;
    this._previewBall = null;
    this._pedestalRing = null;
    this._previewParticles = [];
    this._previewFlipTimer = 0;
    this._lastFrameTime = performance.now();
    this._rafId = null;
  }

  mount(containerEl, initialCategory = null) {
    this._containerEl = containerEl;
    if (initialCategory) this.activeCategory = initialCategory;
    this.assets.registerExternalCosmetics(getExtendedCosmeticsCatalog());
    this.assets.loadOverridesManifest().then(() => {
      if (this._containerEl && this._previewScene) this.render();
    }).catch(() => {});
    this.audioManager?.playCoachVoice(
      "COACH_LOCKER_WELCOME",
      "Welcome to the locker room! Spend your Spirit Points!"
    );
    this.render();
  }

  render() {
    if (!this._containerEl) return;
    this._stopPreviewLoop();

    const save = this.saveManager.getState();
    const catalog = getExtendedCosmeticsCatalog();
    this.assets.registerExternalCosmetics(catalog);
    const items = catalog.filter((c) => c.category === this.activeCategory);
    const effectivePreview = { ...save.cosmetics.equipped, ...this.previewOverrides };
    const ownedCount = Math.min(
      catalog.length,
      catalog.filter((c) => save.cosmetics.ownedIds.includes(c.id)).length
    );

    this._containerEl.innerHTML = `
      <div class="locker-card">
        <div class="locker-header">
          <div>
            <h2>🏆 Sporting Spirit Locker Room</h2>
            <p class="locker-sub">Unlock 3D gear, live pitch trails, cleat kick FX & signature goal celebrations!</p>
          </div>
          <div class="locker-header-right">
            <span class="locker-collection-pill" title="Unlocked Rewards">🎒 ${ownedCount}/${catalog.length}</span>
            <span class="sp-pill sp-big">✨ ${save.economy.spiritPoints} SP</span>
            <button id="locker-back-btn" class="btn-chunky btn-orange" type="button">⬅ BACK</button>
          </div>
        </div>

        <div class="locker-body">
          <div class="locker-preview-pane">
            <div id="locker-3d-stage" class="locker-3d-stage" aria-label="3D Bot Preview"></div>
            <div class="locker-tabs" style="justify-content:center;margin-top:8px;margin-bottom:6px">
              ${PREVIEW_ROLES.map(
                (r) => `
                  <button class="locker-tab locker-role-btn ${r.role === this.previewRole ? "active" : ""}"
                    data-role="${r.role}" type="button" style="padding:5px 8px;font-size:12px">${r.label}</button>
                `
              ).join("")}
            </div>
            <div style="text-align:center;margin-bottom:4px">
              <button id="locker-test-fx" class="btn-small btn-purple" type="button" style="width:100%">🎉 TEST EFFECT & CELEBRATION!</button>
            </div>
            <div class="locker-preview-caption">Live 3D Animated Showcase • Team Blue Accent Always Visible</div>
          </div>

          <div class="locker-catalog-pane">
            <div class="locker-tabs">
              ${CATEGORIES.map(
                (cat) => `
                  <button class="locker-tab ${cat.id === this.activeCategory ? "active" : ""}"
                    data-cat="${cat.id}" type="button">${cat.label}</button>
                `
              ).join("")}
            </div>
            <div class="locker-grid">
              ${items
                .map((item) => {
                  const meta = getShowcaseMeta(item);
                  const owned = save.cosmetics.ownedIds.includes(item.id);
                  const equipped = save.cosmetics.equipped[item.category] === item.id;
                  const isPreviewing = this.previewOverrides[item.category] === item.id;
                  const canAfford = save.economy.spiritPoints >= item.cost;
                  const rarityClass = `rarity-${meta.rarity.toLowerCase()}`;
                  let btnHtml;
                  if (equipped) {
                    btnHtml = `<button class="btn-small btn-equipped" disabled type="button">✅ EQUIPPED</button>`;
                  } else if (owned) {
                    btnHtml = `<button class="btn-small btn-blue locker-equip-btn" data-id="${item.id}" type="button">EQUIP</button>`;
                  } else {
                    btnHtml = `
                      <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center">
                        <button class="btn-small ${canAfford ? "btn-green" : "btn-disabled"} locker-buy-btn"
                          data-id="${item.id}" ${canAfford ? "" : "disabled"} type="button">BUY • ${item.cost} SP</button>
                        <button class="btn-small ${isPreviewing ? "btn-orange" : "btn-blue"} locker-preview-btn"
                          data-id="${item.id}" data-cat="${item.category}" type="button">${isPreviewing ? "👁️ ON" : "👁️ TRY"}</button>
                      </div>
                    `;
                  }
                  const rarityLabel = item.source === "AI_PIPELINE" ? `✨ ${meta.rarity} • GLB` : meta.rarity;
                  return `
                    <div class="cosmetic-card ${rarityClass} ${equipped || isPreviewing ? "equipped" : ""}" data-cosmetic-id="${item.id}">
                      <div class="cosmetic-card-top">
                        <span class="cosmetic-icon" aria-hidden="true">${meta.icon}</span>
                        <span class="rarity-pill ${rarityClass}">${rarityLabel}</span>
                      </div>
                      <div class="cosmetic-name">${item.name}</div>
                      <div class="cosmetic-perk">${meta.perk}</div>
                      <div class="cosmetic-cost">${item.cost === 0 ? "FREE DEFAULT" : `${item.cost} SP`}</div>
                      ${btnHtml}
                    </div>
                  `;
                })
                .join("")}
            </div>
          </div>
        </div>
        ${
          this.pendingPurchaseItem
            ? `
          <div id="locker-confirm-backdrop" class="locker-confirm-backdrop" role="dialog" aria-modal="true" aria-label="Confirm Purchase">
            <div class="locker-confirm-card">
              <div style="font-size:38px;margin-bottom:6px" aria-hidden="true">${getShowcaseMeta(this.pendingPurchaseItem).icon}✨</div>
              <h3 style="margin:0 0 8px;color:#FFE047">Are you sure you want to buy that?</h3>
              <p style="margin:0 0 4px;font-size:18px;font-weight:900">${this.pendingPurchaseItem.name}</p>
              <p style="margin:0 0 10px;color:#7dd3fc;font-size:13px;font-weight:700">${getShowcaseMeta(this.pendingPurchaseItem).perk}</p>
              <p style="margin:0 0 16px;color:#cbd5e1;font-size:14px">
                Cost: <strong style="color:#FFE047">${this.pendingPurchaseItem.cost} SP</strong> •
                SP Left After: <strong style="color:#4ade80">${Math.max(0, save.economy.spiritPoints - this.pendingPurchaseItem.cost)} SP</strong>
              </p>
              <div class="row-flex">
                <button id="locker-confirm-yes" class="btn-chunky btn-green" type="button">✅ YES, BUY IT!</button>
                <button id="locker-confirm-no" class="btn-chunky btn-cam" type="button">✖ NO, CANCEL</button>
              </div>
            </div>
          </div>
        `
            : ""
        }
      </div>
    `;

    this._containerEl.querySelector("#locker-back-btn")?.addEventListener("click", () => {
      this.pendingPurchaseItem = null;
      this._disposePreview();
      if (this.onClose) this.onClose();
    });

    this._containerEl.querySelectorAll(".locker-role-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.previewRole = btn.getAttribute("data-role");
        this.audioManager?.playSFX("radial_pop");
        this.render();
      });
    });

    this._containerEl.querySelectorAll(".locker-tab[data-cat]").forEach((tab) => {
      tab.addEventListener("click", () => {
        this.activeCategory = tab.getAttribute("data-cat");
        this.pendingPurchaseItem = null;
        this.audioManager?.playSFX("radial_pop");
        this.render();
      });
    });

    // Purchase misclick protection: preview item and ask "Are you sure you want to buy that?" before spending SP
    this._containerEl.querySelectorAll(".locker-buy-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-id");
        const item = catalog.find((c) => c.id === id);
        if (!item) return;
        this.previewOverrides[item.category] = item.id;
        this.pendingPurchaseItem = item;
        this.audioManager?.playSFX("radial_pop");
        this.render();
      });
    });

    this._containerEl.querySelector("#locker-confirm-yes")?.addEventListener("click", () => {
      const item = this.pendingPurchaseItem;
      this.pendingPurchaseItem = null;
      if (item) {
        const res = this.saveManager.purchaseCosmetic(item.id);
        if (res.ok) {
          delete this.previewOverrides[item.category];
          this.audioManager?.playSFX("sparkle");
          this._pendingCelebrationBurstColor = getShowcaseMeta(item).burstColor;
        }
      }
      this.render();
    });

    this._containerEl.querySelector("#locker-test-fx")?.addEventListener("click", () => {
      const activeId = effectivePreview[this.activeCategory];
      const activeItem = catalog.find((c) => c.id === activeId);
      const meta = activeItem ? getShowcaseMeta(activeItem) : { burstColor: 0xffe047 };
      this._triggerPreviewBurst(meta.burstColor, activeId === "ball_confetti_flip" || this.activeCategory === "celebrationBall");
      this.audioManager?.playSFX("sparkle");
    });

    const cancelPurchase = () => {
      this.pendingPurchaseItem = null;
      this.audioManager?.playSFX("radial_pop");
      this.render();
    };
    this._containerEl.querySelector("#locker-confirm-no")?.addEventListener("click", cancelPurchase);
    this._containerEl.querySelector("#locker-confirm-backdrop")?.addEventListener("click", (e) => {
      if (e.target.id === "locker-confirm-backdrop") cancelPurchase();
    });

    this._containerEl.querySelectorAll(".locker-equip-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const res = this.saveManager.equipCosmetic(btn.getAttribute("data-id"));
        if (res.ok) {
          delete this.previewOverrides[res.item.category];
          this.audioManager?.playSFX("radial_pop");
          this.render();
        }
      });
    });

    this._containerEl.querySelectorAll(".locker-preview-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-id");
        const cat = btn.getAttribute("data-cat");
        if (this.previewOverrides[cat] === id) {
          delete this.previewOverrides[cat];
        } else {
          this.previewOverrides[cat] = id;
        }
        this.audioManager?.playSFX("radial_pop");
        this.render();
      });
    });

    this._initPreview3D(effectivePreview);
  }

  _disposeObject3D(root) {
    if (!root) return;
    root.traverse((obj) => {
      if (obj.userData?.sharedGltfResource) return;
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) m.dispose();
      }
    });
  }

  _stopPreviewLoop() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this._rafId = null;
  }

  _triggerPreviewBurst(colorHex = 0xffe047, doFlip = false) {
    if (!this._previewScene) return;
    const reducedMotion = Boolean(this.saveManager.getState()?.settings?.reducedMotion);
    const count = reducedMotion ? 8 : 24;
    const palette =
      doFlip
        ? [0xef4444, 0xffe047, 0x00a8ff, 0xf472b6, 0x4ade80, colorHex]
        : [colorHex, 0xffffff, 0xffe047];
    for (let i = 0; i < count; i += 1) {
      const col = palette[i % palette.length];
      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16),
        new THREE.MeshBasicMaterial({ color: col })
      );
      mesh.position.set(0, 2.0, 0);
      const angle = (i / count) * Math.PI * 2;
      const spd = 2.2 + (i % 4) * 0.9;
      this._previewScene.add(mesh);
      this._previewParticles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 3.6 + (i % 3) * 1.4,
        vz: Math.sin(angle) * spd,
        life: 0.95,
      });
    }
    if (this._previewBot) {
      this.assets.setBotExpression(this._previewBot, "GOAL");
      setTimeout(() => {
        if (this._previewBot) this.assets.setBotExpression(this._previewBot, "HAPPY");
      }, 1200);
    }
    if (doFlip && !reducedMotion) {
      this._previewFlipTimer = 0.9;
    }
  }

  _initPreview3D(equipped) {
    const stage = this._containerEl?.querySelector("#locker-3d-stage");
    if (!stage) return;

    try {
      const w = 260;
      const h = 260;

      // Reuse a single WebGLRenderer across role/tab/buy/equip clicks to prevent WebGL context exhaustion!
      if (!this._previewRenderer) {
        this._previewRenderer = new THREE.WebGLRenderer({ antialias: true });
        this._previewRenderer.setSize(w, h);
        this._previewCamera = new THREE.PerspectiveCamera(42, w / h, 0.1, 60);
        this._previewCamera.position.set(0, 3.65, 10.4);
        this._previewCamera.lookAt(0, 2.55, 0);
        this._previewScene = new THREE.Scene();
        this._previewScene.background = new THREE.Color(0x0f172a);
        const hemi = new THREE.HemisphereLight(0xffffff, 0x1e293b, 1.05);
        const dir = new THREE.DirectionalLight(0xffffff, 0.9);
        dir.position.set(4, 8, 6);
        this._previewScene.add(hemi, dir);
        const pedestal = new THREE.Mesh(
          new THREE.CylinderGeometry(2.35, 2.65, 0.4, 24),
          new THREE.MeshToonMaterial({ color: 0x334155 })
        );
        pedestal.position.y = -0.2;
        this._pedestalRing = new THREE.Mesh(
          new THREE.TorusGeometry(2.42, 0.08, 8, 32),
          new THREE.MeshBasicMaterial({ color: 0x00a8ff })
        );
        this._pedestalRing.rotation.x = Math.PI / 2;
        this._pedestalRing.position.y = 0.02;
        this._previewScene.add(pedestal, this._pedestalRing);
      }

      // Color-match turntable spotlight ring to active category's previewed item
      if (this._pedestalRing) {
        const activeId = equipped[this.activeCategory];
        const col = ITEM_SHOWCASE[activeId]?.burstColor ?? 0x00a8ff;
        this._pedestalRing.material.color.setHex(col);
      }

      stage.appendChild(this._previewRenderer.domElement);

      if (this._previewBot) {
        this._previewScene.remove(this._previewBot);
        this._disposeObject3D(this._previewBot);
      }
      if (this._previewBall) {
        this._previewScene.remove(this._previewBall);
        this._disposeObject3D(this._previewBall);
      }

      this._previewBot = this.assets.getBotMesh(Team.PLAYER, this.previewRole, equipped);
      this._previewBot.userData.bodyGroup.rotation.y = 0; // Front view
      this._previewBot.userData.cleatsGroup.visible = true; // Showcase cleats
      this._previewScene.add(this._previewBot);

      this._previewBall = this.assets.getBallMesh(equipped.celebrationBall);
      this._previewBall.position.set(1.5, 0.05, 0.95);
      this._previewBall.scale.setScalar(0.62);
      this._previewScene.add(this._previewBall);

      if (this._pendingCelebrationBurstColor) {
        const burstCol = this._pendingCelebrationBurstColor;
        this._pendingCelebrationBurstColor = null;
        this._triggerPreviewBurst(burstCol, true);
      }

      this._lastFrameTime = performance.now();
      const reducedMotion = Boolean(this.saveManager.getState()?.settings?.reducedMotion);
      const animate = (now) => {
        this._rafId = requestAnimationFrame(animate);
        const dt = Math.min(0.05, Math.max(0.001, (now - this._lastFrameTime) / 1000));
        this._lastFrameTime = now;

        if (this._previewBot) {
          if (!reducedMotion) this._previewBot.rotation.y += dt * 0.9;
          if (this._previewFlipTimer > 0 && !reducedMotion) {
            this._previewFlipTimer = Math.max(0, this._previewFlipTimer - dt);
            const p = 1 - this._previewFlipTimer / 0.9;
            this._previewBot.userData.bodyGroup.position.y = Math.sin(p * Math.PI) * 1.4;
            this._previewBot.userData.bodyGroup.rotation.x = p * Math.PI * 2;
          } else {
            this._previewBot.userData.bodyGroup.position.y = reducedMotion ? 0 : Math.sin(now * 0.004) * 0.1;
            this._previewBot.userData.bodyGroup.rotation.x = 0;
          }
        }
        if (this._previewBall && !reducedMotion) {
          this._previewBall.rotation.y -= dt * 1.5;
        }
        this.assets.animateCosmetics(this._previewBot, this._previewBall, now, dt, reducedMotion);

        for (let i = this._previewParticles.length - 1; i >= 0; i -= 1) {
          const pt = this._previewParticles[i];
          pt.life -= dt;
          pt.vy -= 10 * dt;
          pt.mesh.position.x += pt.vx * dt;
          pt.mesh.position.y = Math.max(0.1, pt.mesh.position.y + pt.vy * dt);
          pt.mesh.position.z += pt.vz * dt;
          pt.mesh.rotation.y += dt * 6;
          if (pt.life <= 0) {
            this._previewScene.remove(pt.mesh);
            this._disposeObject3D(pt.mesh);
            this._previewParticles.splice(i, 1);
          }
        }

        this._previewRenderer.render(this._previewScene, this._previewCamera);
      };
      this._rafId = requestAnimationFrame(animate);
    } catch {
      stage.innerHTML = `<div class="preview-fallback">🤖 3D Preview Ready</div>`;
    }
  }

  _disposePreview() {
    this._stopPreviewLoop();
    this._previewParticles = [];
    this._previewFlipTimer = 0;
    this._pedestalRing = null;
    if (this._previewScene) {
      this._disposeObject3D(this._previewScene);
      this._previewScene = null;
    }
    this._previewBot = null;
    this._previewBall = null;
    if (this._previewRenderer) {
      this._previewRenderer.forceContextLoss?.();
      this._previewRenderer.dispose();
      this._previewRenderer = null;
    }
  }
}
