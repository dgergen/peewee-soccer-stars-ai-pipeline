import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { BotRole, COSMETICS_CATALOG, Team } from "../core/contracts.js";
import { getBuildOutLineX, getGoalRowBounds, getGoalieBox } from "../core/RuleQueries.js";

/**
 * Procedural "Toybox Toon" Three.js Asset Registry with optional assetOverrides.json .glb hooks.
 * Owner: Sub-Agent 3 (3D Spatial UI & Child Ergonomics Agent)
 */

const TEAM_COLORS = {
  [Team.PLAYER]: { primary: 0x00a8ff, hex: "#00A8FF", accent: 0x7ce0ff, dark: 0x004a80 },
  [Team.OPPONENT]: { primary: 0xff6b1a, hex: "#FF6B1A", accent: 0xffb36b, dark: 0x8a2e00 },
};

const ROLE_ICONS = {
  [BotRole.GOALIE]: "🧤",
  [BotRole.DEFENDER_L]: "🛡️",
  [BotRole.DEFENDER_R]: "🛡️",
  [BotRole.MIDFIELDER]: "⭐",
  [BotRole.FORWARD_L]: "⚡",
  [BotRole.FORWARD_R]: "⚡",
};

const CATALOG_MAP = new Map(COSMETICS_CATALOG.map((c) => [c.id, c]));

export class AssetRegistry {
  constructor() {
    this._overrides = null;
    this._gltfLoader = new GLTFLoader();
    this._gltfCache = new Map();
    this._gradientMap = this._createToonGradientMap();
    this._visorTextures = new Map();
    this._roleTextures = new Map();
    this._chassisTextures = new Map();
    this._ballTextures = new Map();
    this._foamBadgeTex = null;
    this._zoomBadgeTex = null;
    this._skyTexture = null;
    this._castleBrickTex = null;
    this._blimpHullTex = null;
    this._blimpScoreCanvas = null;
    this._blimpScoreTex = null;
    this._blimpScoreSig = "";
    this._catalogMap = new Map(CATALOG_MAP);
  }

  /**
   * Registers validated runtime cosmetics emitted by the AI Dev Pipeline.
   */
  registerExternalCosmetics(items) {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      if (item && item.id) {
        this._catalogMap.set(item.id, item);
      }
    }
  }

  /**
   * Optional manifest check for future drop-in .glb replacements without code edits.
   */
  async loadOverridesManifest() {
    if (typeof fetch === "undefined") return null;
    try {
      const resp = await fetch("./assetOverrides.json", { cache: "no-store" });
      const contentType = resp.headers?.get("content-type") || "";
      if (resp.ok && contentType.includes("application/json")) {
        this._overrides = await resp.json();
      }
    } catch {
      this._overrides = null;
    }
    return this._overrides;
  }

  /**
   * Attaches a cached or freshly loaded local .glb override onto a container group when listed in assetOverrides.json.
   */
  _tryApplyGltfOverride(overrideKey, targetGroup) {
    const glbPath = this._overrides?.[overrideKey];
    if (!glbPath || typeof window === "undefined") return;
    const attach = (gltfScene) => {
      // Replace procedural visuals cleanly instead of stacking .glb on top
      for (const existing of targetGroup.children) {
        if (!existing.userData?.keepWithGltf) {
          existing.visible = false;
        }
      }
      const clone = gltfScene.clone(true);
      clone.name = `glb_override_${overrideKey}`;
      clone.traverse((node) => {
        node.userData.sharedGltfResource = true;
      });
      targetGroup.add(clone);
    };
    if (this._gltfCache.has(glbPath)) {
      attach(this._gltfCache.get(glbPath));
      return;
    }
    this._gltfLoader.load(
      glbPath,
      (gltf) => {
        this._gltfCache.set(glbPath, gltf.scene);
        attach(gltf.scene);
      },
      undefined,
      () => {
        // Fallback silently to procedural mesh already in targetGroup
      }
    );
  }

  /**
   * Procedural 3D Coin for the opening Midfield Coin Toss (HEADS = Blue Bot, TAILS = Ball).
   */
  getCoinMesh() {
    const group = new THREE.Group();
    const coinBody = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.2, 0.85, 28),
      this._makeToonMat(0xffd700)
    );
    coinBody.rotation.z = Math.PI / 2;
    const headsFace = new THREE.Mesh(
      new THREE.CircleGeometry(3.5, 24),
      this._makeToonMat(0x00a8ff)
    );
    headsFace.position.x = 0.45;
    headsFace.rotation.y = Math.PI / 2;
    const tailsFace = new THREE.Mesh(
      new THREE.CircleGeometry(3.5, 24),
      this._makeToonMat(0xff6b1a)
    );
    tailsFace.position.x = -0.45;
    tailsFace.rotation.y = -Math.PI / 2;
    group.add(coinBody, headsFace, tailsFace);
    return group;
  }

  _createToonGradientMap() {
    const colors = new Uint8Array([95, 175, 255]);
    const tex = new THREE.DataTexture(colors, 3, 1, THREE.RedFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    return tex;
  }

  _makeToonMat(color, extra = {}) {
    return new THREE.MeshToonMaterial({
      color,
      gradientMap: this._gradientMap,
      ...extra,
    });
  }

  _getVisorTexture(expression = "HAPPY", teamHex = "#00A8FF") {
    const key = `${expression}_${teamHex}`;
    if (this._visorTextures.has(key)) return this._visorTextures.get(key);

    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#101828";
    ctx.fillRect(0, 0, 128, 64);

    // Subtle LED scanlines
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    for (let y = 0; y < 64; y += 6) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      ctx.stroke();
    }

    ctx.fillStyle = teamHex;
    ctx.strokeStyle = teamHex;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";

    if (expression === "WHIFF") {
      // Spiral/X dizzy eyes
      for (const cx of [38, 90]) {
        ctx.beginPath();
        ctx.moveTo(cx - 10, 20);
        ctx.lineTo(cx + 10, 42);
        ctx.moveTo(cx + 10, 20);
        ctx.lineTo(cx - 10, 42);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(64, 52, 8, 0, Math.PI * 2);
      ctx.stroke();
    } else if (expression === "SURPRISE") {
      for (const cx of [38, 90]) {
        ctx.beginPath();
        ctx.arc(cx, 30, 12, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(64, 50, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (expression === "GOAL") {
      ctx.font = "bold 28px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#FFE047";
      ctx.fillText("★", 38, 30);
      ctx.fillText("★", 90, 30);
      ctx.strokeStyle = "#FFE047";
      ctx.beginPath();
      ctx.arc(64, 38, 16, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else {
      // HAPPY / focused eyes
      for (const cx of [38, 90]) {
        ctx.beginPath();
        ctx.arc(cx, 30, 10, Math.PI, 0);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(64, 36, 12, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    this._visorTextures.set(key, tex);
    return tex;
  }

  _getRoleBadgeTexture(role, teamHex) {
    const key = `${role}_${teamHex}`;
    if (this._roleTextures.has(key)) return this._roleTextures.get(key);

    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(32, 32, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 5;
    ctx.strokeStyle = teamHex;
    ctx.stroke();

    ctx.font = "30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(ROLE_ICONS[role] || "⚽", 32, 34);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    this._roleTextures.set(key, tex);
    return tex;
  }

  _getChassisTexture(teamHex, preset) {
    const key = `${teamHex}_${preset}`;
    if (this._chassisTextures.has(key)) return this._chassisTextures.get(key);
    if (typeof document === "undefined") return null;

    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");

    if (preset === "stripe_neon") {
      // Deep cyber-blue base with glowing electric-lime racing chevrons & circuit nodes
      ctx.fillStyle = "#005c99";
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = teamHex;
      ctx.fillRect(0, 14, 128, 30);
      ctx.fillRect(0, 82, 128, 30);
      ctx.strokeStyle = "#39ff14";
      ctx.lineWidth = 7;
      for (let y = 16; y < 128; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(32, y - 10);
        ctx.lineTo(64, y);
        ctx.lineTo(96, y - 10);
        ctx.lineTo(128, y);
        ctx.stroke();
      }
      ctx.fillStyle = "#c8ff00";
      for (let x = 16; x < 128; x += 32) {
        ctx.beginPath();
        ctx.arc(x, 64, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (preset === "stripe_gold") {
      // Bold Bumblebee honey-gold & midnight-black diagonal stripes with neon-blue edge piping
      ctx.fillStyle = "#facc15";
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = "#111827";
      for (let i = -128; i < 256; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 15, 0);
        ctx.lineTo(i - 49, 128);
        ctx.lineTo(i - 64, 128);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = teamHex;
      ctx.fillRect(0, 0, 128, 22);
      ctx.fillRect(0, 106, 128, 22);
    } else if (preset === "swirl_galaxy") {
      // Deep cosmic nebula gradient + bright Team Blue bands so team identity stays crisp from Sideline view!
      const grad = ctx.createLinearGradient(0, 0, 128, 128);
      grad.addColorStop(0, "#0284c7");
      grad.addColorStop(0.32, "#1e1b4b");
      grad.addColorStop(0.55, "#6d28d9");
      grad.addColorStop(0.82, "#00a8ff");
      grad.addColorStop(1, "#1e3a8a");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = teamHex;
      ctx.fillRect(0, 0, 128, 16);
      ctx.fillRect(0, 112, 128, 16);
      ctx.strokeStyle = "rgba(244, 114, 182, 0.55)";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(-10, 96);
      ctx.bezierCurveTo(32, 30, 96, 110, 138, 28);
      ctx.stroke();
      ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-10, 42);
      ctx.bezierCurveTo(44, 96, 86, 14, 138, 86);
      ctx.stroke();
      const stars = [
        [18, 22, 3.5], [52, 16, 2.5], [98, 28, 4], [24, 72, 2.5], [76, 56, 3.5],
        [112, 74, 3], [40, 108, 4], [88, 102, 2.5], [14, 116, 2], [62, 84, 2.5],
      ];
      for (const [sx, sy, sr] of stars) {
        ctx.fillStyle = sr >= 3.5 ? "#fef08a" : "#ffffff";
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      return null;
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    this._chassisTextures.set(key, tex);
    return tex;
  }

  _getFoamBadgeTexture() {
    if (this._foamBadgeTex) return this._foamBadgeTex;
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = "#ffe047";
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 56, 56);
    ctx.fillStyle = "#ffe047";
    ctx.font = "900 34px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("#1", 32, 34);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    this._foamBadgeTex = tex;
    return tex;
  }

  _getBallTexture(preset) {
    if (this._ballTextures.has(preset)) return this._ballTextures.get(preset);
    if (typeof document === "undefined") return null;

    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");

    if (preset === "ball_disco") {
      // Shimmering checkered disco mirror tiles
      const tile = 16;
      const shades = ["#f8fafc", "#cbd5e1", "#7dd3fc", "#f0abfc", "#fde047", "#94a3b8"];
      for (let y = 0; y < 128; y += tile) {
        for (let x = 0; x < 128; x += tile) {
          const idx = ((x / tile) * 3 + (y / tile) * 5) % shades.length;
          ctx.fillStyle = shades[idx];
          ctx.fillRect(x, y, tile - 1, tile - 1);
        }
      }
    } else if (preset === "celebration_confetti") {
      // Festive party stripes + bright multi-color confetti polka burst
      ctx.fillStyle = "#fffbeb";
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = "#ffe047";
      ctx.fillRect(0, 52, 128, 24);
      const confettiColors = ["#ef4444", "#00a8ff", "#22c55e", "#f472b6", "#a855f7", "#f97316"];
      for (let i = 0; i < 36; i += 1) {
        ctx.fillStyle = confettiColors[i % confettiColors.length];
        const cx = (i * 29 + 11) % 120;
        const cy = (i * 47 + 7) % 120;
        ctx.fillRect(cx, cy, 8, 5);
      }
    } else if (preset === "ball_sunburst_toon") {
      const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
      grad.addColorStop(0, "#fffbeb");
      grad.addColorStop(0.45, "#fde047");
      grad.addColorStop(1, "#f97316");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    } else {
      return null;
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    this._ballTextures.set(preset, tex);
    return tex;
  }

  _getSkyTexture() {
    if (this._skyTexture) return this._skyTexture;
    if (typeof document === "undefined") return null;

    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");

    // Rich sunlit Toybox stadium sky gradient (sapphire zenith -> azure -> warm cream horizon)
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, "#1565c0");
    grad.addColorStop(0.26, "#2998f2");
    grad.addColorStop(0.46, "#6fd2ff");
    grad.addColorStop(0.54, "#c8f0ff");
    grad.addColorStop(0.6, "#fff3c4");
    grad.addColorStop(0.7, "#6bc977");
    grad.addColorStop(1.0, "#1e8e44");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Warm radiant Toybox sun & soft glow halo in upper sky
    const sunX = 365;
    const sunY = 58;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 58);
    sunGlow.addColorStop(0, "rgba(255, 253, 210, 1)");
    sunGlow.addColorStop(0.28, "rgba(255, 232, 117, 0.85)");
    sunGlow.addColorStop(0.65, "rgba(255, 224, 71, 0.25)");
    sunGlow.addColorStop(1, "rgba(255, 224, 71, 0)");
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 58, 0, Math.PI * 2);
    ctx.fill();

    // Soft painted distant horizon cloud puffs
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    const puffs = [
      [42, 128, 22], [60, 124, 18], [78, 129, 15],
      [152, 126, 26], [176, 120, 20], [198, 127, 17],
      [278, 129, 20], [296, 124, 24], [318, 128, 16],
      [430, 126, 25], [454, 121, 19], [474, 128, 18],
    ];
    for (const [px, py, pr] of puffs) {
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    this._skyTexture = tex;
    return tex;
  }

  _getCastleBrickTexture() {
    if (this._castleBrickTex) return this._castleBrickTex;
    if (typeof document === "undefined") return null;

    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#1d4ed8";
    ctx.fillRect(0, 0, 128, 128);

    // Stylized Toybox Toon beveled stone blocks in varied heroic blues
    const tones = ["#2563eb", "#1e40af", "#3b82f6", "#2970f6"];
    const rowH = 16;
    const colW = 32;
    for (let r = 0; r < 8; r += 1) {
      const offset = (r % 2) * 16;
      for (let c = -1; c < 5; c += 1) {
        const bx = c * colW + offset;
        const by = r * rowH;
        ctx.fillStyle = tones[(r * 3 + c + 8) % tones.length];
        ctx.fillRect(bx + 2, by + 2, colW - 4, rowH - 4);
        ctx.fillStyle = "rgba(191, 219, 254, 0.28)";
        ctx.fillRect(bx + 2, by + 2, colW - 4, 3);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.needsUpdate = true;
    this._castleBrickTex = tex;
    return tex;
  }

  _getBlimpHullTexture() {
    if (this._blimpHullTex) return this._blimpHullTex;
    if (typeof document === "undefined") return null;

    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");

    // Fiery orange stadium dirigible with bold white & golden-yellow racing stripes & panel ribs
    ctx.fillStyle = "#ff6b1a";
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = "#ea580c";
    ctx.fillRect(0, 0, 256, 26);
    ctx.fillRect(0, 102, 256, 26);

    // Crisp racing stripes around the equator
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 44, 256, 40);
    ctx.fillStyle = "#ffe047";
    ctx.fillRect(0, 52, 256, 24);
    ctx.fillStyle = "#ff6b1a";
    ctx.fillRect(0, 60, 256, 8);

    // Subtle vertical airship panel seam lines
    ctx.strokeStyle = "rgba(124, 45, 18, 0.35)";
    ctx.lineWidth = 2;
    for (let x = 0; x < 256; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 128);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this._blimpHullTex = tex;
    return tex;
  }

  _ensureBlimpScoreTexture() {
    if (this._blimpScoreTex) return this._blimpScoreTex;
    if (typeof document === "undefined") return null;
    this._blimpScoreCanvas = document.createElement("canvas");
    this._blimpScoreCanvas.width = 256;
    this._blimpScoreCanvas.height = 112;
    this._blimpScoreTex = new THREE.CanvasTexture(this._blimpScoreCanvas);
    this.updateBlimpScoreboard(0, 0, "PEEWEE STARS!");
    return this._blimpScoreTex;
  }

  /**
   * Live-updates the giant Scoreboard Blimp's illuminated stadium jumbotron texture!
   */
  updateBlimpScoreboard(playerScore = 0, opponentScore = 0, bannerText = "PEEWEE STARS!") {
    const sig = `${playerScore}|${opponentScore}|${bannerText}`;
    if (sig === this._blimpScoreSig || !this._blimpScoreCanvas || !this._blimpScoreTex) return;
    this._blimpScoreSig = sig;
    const ctx = this._blimpScoreCanvas.getContext("2d");

    // Deep LED stadium screen backing + bright gold marquee border
    ctx.fillStyle = "#0b1120";
    ctx.fillRect(0, 0, 256, 112);
    ctx.strokeStyle = "#ffe047";
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 104);

    // Subtle LED pixel scanlines
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    for (let y = 10; y < 104; y += 6) {
      ctx.fillRect(8, y, 240, 2);
    }

    // Top marquee banner
    ctx.fillStyle = "#ffe047";
    ctx.font = "900 18px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(bannerText).slice(0, 18), 128, 25);

    // Team labels & live neon scores
    ctx.font = "900 22px sans-serif";
    ctx.fillStyle = "#38bdf8";
    ctx.fillText("YOU", 54, 58);
    ctx.fillStyle = "#ff8533";
    ctx.fillText("BOTS", 202, 58);

    ctx.font = "900 40px sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(`${playerScore} - ${opponentScore}`, 128, 74);

    // Marquee corner lights
    const bulbCols = ["#ffe047", "#38bdf8", "#ff6b1a", "#4ade80"];
    for (let i = 0; i < 12; i += 1) {
      ctx.fillStyle = bulbCols[i % bulbCols.length];
      ctx.beginPath();
      ctx.arc(18 + i * 20, 10, 3, 0, Math.PI * 2);
      ctx.arc(18 + i * 20, 102, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    this._blimpScoreTex.needsUpdate = true;
  }

  /**
   * Builds the Storybook Toybox Skybox Dome + drifting 3D fluffy cloud ring.
   */
  getSkyboxProps() {
    const skyGroup = new THREE.Group();
    skyGroup.name = "toybox_skybox";

    const skyTex = this._getSkyTexture();
    const domeMat = skyTex
      ? new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
      : new THREE.MeshBasicMaterial({ color: 0x6ecbff, side: THREE.BackSide, fog: false, depthWrite: false });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(310, 32, 20), domeMat);
    skyDome.position.set(50, 0, 50);
    skyDome.raycast = () => {};
    skyGroup.add(skyDome);

    // Drifting 3D Fluffy Toybox Clouds ringing the upper stadium sky
    const cloudsGroup = new THREE.Group();
    cloudsGroup.name = "sky_clouds";
    cloudsGroup.position.set(50, 0, 50);
    const cloudMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      gradientMap: this._gradientMap,
      fog: false,
    });
    const cloudUnderMat = new THREE.MeshToonMaterial({
      color: 0xe0f2fe,
      gradientMap: this._gradientMap,
      fog: false,
    });

    const puffGeoLarge = new THREE.SphereGeometry(7.2, 10, 8);
    const puffGeoMid = new THREE.SphereGeometry(5.5, 10, 8);
    const puffGeoSmall = new THREE.SphereGeometry(4.2, 8, 8);

    const cloudCount = 10;
    for (let i = 0; i < cloudCount; i += 1) {
      const angle = (i / cloudCount) * Math.PI * 2 + 0.18;
      const radius = 148 + (i % 3) * 24;
      const yPos = 54 + (i % 4) * 9;
      const cloud = new THREE.Group();

      const p0 = new THREE.Mesh(puffGeoLarge, cloudMat);
      const p1 = new THREE.Mesh(puffGeoMid, cloudMat);
      p1.position.set(-6.5, -0.8, 0.8);
      const p2 = new THREE.Mesh(puffGeoMid, cloudMat);
      p2.position.set(6.8, -0.6, -0.5);
      const p3 = new THREE.Mesh(puffGeoSmall, cloudUnderMat);
      p3.position.set(-2.2, -2.5, 2.2);
      const p4 = new THREE.Mesh(puffGeoSmall, cloudUnderMat);
      p4.position.set(3.4, -2.4, -2.0);

      cloud.add(p0, p1, p2, p3, p4);
      const sc = 0.85 + (i % 3) * 0.25;
      cloud.scale.set(sc * 1.25, sc * 0.72, sc);
      cloud.position.set(Math.cos(angle) * radius, yPos, Math.sin(angle) * radius);
      cloud.lookAt(50, yPos, 50);
      cloudsGroup.add(cloud);
    }

    skyGroup.add(cloudsGroup);
    skyGroup.userData = { cloudsGroup };
    return skyGroup;
  }

  /**
   * Builds a procedural Toybox Toon hover-bot rig with distinct role silhouettes:
   * - GOALIE: Large Armored Anchor Man
   * - DEFENDER_L / DEFENDER_R: Knights with Shields
   * - MIDFIELDER: Small Knight on a Tiny Pony
   * - FORWARD_L / FORWARD_R: Rogues in Cloaks
   */
  getBotMesh(team, role, cosmetics = {}) {
    const palette = TEAM_COLORS[team] || TEAM_COLORS[Team.PLAYER];
    const group = new THREE.Group();
    const bodyGroup = new THREE.Group();
    group.add(bodyGroup);

    const chassisItem = this._catalogMap.get(cosmetics.chassis);
    const trailItem = this._catalogMap.get(cosmetics.trail);
    const headgearItem = this._catalogMap.get(cosmetics.headgear);
    const cleatsItem = this._catalogMap.get(cosmetics.cleats);

    // Determine chassis accent color while keeping team color unmistakably prominent
    let stripeColor = palette.accent;
    if (chassisItem?.preset === "stripe_neon") stripeColor = 0x39ff14;
    else if (chassisItem?.preset === "stripe_gold") stripeColor = 0xffd700;
    else if (chassisItem?.preset === "swirl_galaxy") stripeColor = 0xa855f7;

    const thrusterColor =
      trailItem?.preset === "particles_rainbow"
        ? 0xff55dd
        : trailItem?.preset === "cubes_flame"
          ? 0xff5500
          : trailItem?.preset === "billboard_zoom" || trailItem?.preset === "particles_castle_stars"
            ? 0xffe047
            : palette.accent;

    const steelMat = this._makeToonMat(0xdbe4ee);
    const darkSteelMat = this._makeToonMat(0x334155);
    const goldMat = this._makeToonMat(0xfacc15);
    const leatherMat = this._makeToonMat(0x6b3e26);
    const darkClothMat = this._makeToonMat(0x1e293b);
    const whiteMat = this._makeToonMat(0xf8fafc);
    const chassisTex =
      chassisItem && !chassisItem.isDefault
        ? this._getChassisTexture(palette.hex, chassisItem.preset)
        : null;
    const primaryMat = chassisTex
      ? this._makeToonMat(0xffffff, { map: chassisTex })
      : this._makeToonMat(palette.primary);
    const accentMat = this._makeToonMat(stripeColor);
    const darkTeamMat = this._makeToonMat(palette.dark);

    // Subtle hover thruster ring beneath boots/hooves (sized cleanly to role)
    const thrusterRadius = role === BotRole.GOALIE ? 1.18 : role === BotRole.MIDFIELDER ? 1.05 : 0.78;
    const thruster = new THREE.Mesh(
      new THREE.TorusGeometry(thrusterRadius, 0.14, 8, 20),
      new THREE.MeshBasicMaterial({ color: thrusterColor })
    );
    thruster.rotation.x = Math.PI / 2;
    thruster.position.y = 0.24;
    bodyGroup.add(thruster);

    const visorMat = new THREE.MeshBasicMaterial({
      map: this._getVisorTexture("HAPPY", palette.hex),
    });

    let visor;
    let headgearY = 2.8;
    let headgearZ = 0.96;

    if (role === BotRole.GOALIE) {
      // =====================================================================
      // GOALIE: Large Armored Anchor Man (Heroic Heavy Guardian)
      // =====================================================================
      // Grounded heavy armored boots & greaves
      for (const side of [-1, 1]) {
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.98), darkSteelMat);
        boot.position.set(side * 0.56, 0.36, 0.14);
        const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 0.72, 10), steelMat);
        greave.position.set(side * 0.56, 0.82, 0.02);
        const knee = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), primaryMat);
        knee.position.set(side * 0.56, 1.08, 0.22);
        bodyGroup.add(boot, greave, knee);
      }

      // Broad armored torso + steel cuirass + gold-trimmed belt
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.18, 1.85, 16), primaryMat);
      torso.position.y = 1.92;
      const cuirass = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.22, 1.12, 16, 1, false, -Math.PI * 0.48, Math.PI * 0.96), steelMat);
      cuirass.position.y = 2.15;
      const gorget = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.18, 8, 16), goldMat);
      gorget.rotation.x = Math.PI / 2;
      gorget.position.y = 2.8;
      const belt = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.24, 0.34, 16), leatherMat);
      belt.position.y = 1.28;
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.36), goldMat);
      buckle.position.set(0, 1.28, 1.16);
      bodyGroup.add(torso, cuirass, gorget, belt, buckle);

      if (chassisItem && !chassisItem.isDefault) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.32, 0.32, 16), accentMat);
        band.position.y = 1.72;
        bodyGroup.add(band);
      }

      // Layered massive pauldrons, armored arms, & ready-stance white/gold goalie gauntlets
      for (const side of [-1, 1]) {
        const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.72, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), primaryMat);
        pauldron.position.set(side * 1.48, 2.52, 0.05);
        pauldron.rotation.z = side * -0.22;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.1, 8, 16), goldMat);
        rim.rotation.x = Math.PI / 2;
        rim.rotation.y = side * 0.22;
        rim.position.set(side * 1.48, 2.38, 0.05);
        const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.85, 10), steelMat);
        forearm.position.set(side * 1.54, 1.85, 0.32);
        forearm.rotation.x = 0.65;
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.36, 0.22, 10), primaryMat);
        cuff.position.set(side * 1.56, 1.68, 0.56);
        cuff.rotation.x = 0.65;
        const glove = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, 0.72), whiteMat);
        glove.position.set(side * 1.56, 1.65, 0.92);
        const glovePalm = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.45, 0.18), goldMat);
        glovePalm.position.set(side * 1.56, 1.65, 1.24);
        bodyGroup.add(pauldron, rim, forearm, cuff, glove, glovePalm);
      }

      // Heavy Anchor-Man Great Helm + gold brow + framed LED visor
      const helm = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.08, 1.12, 16), steelMat);
      helm.position.y = 3.4;
      const helmCap = new THREE.Mesh(new THREE.SphereGeometry(1.02, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), primaryMat);
      helmCap.position.y = 3.92;
      const crestRidge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.45, 1.55), goldMat);
      crestRidge.position.set(0, 4.35, -0.05);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.22, 0.42), darkSteelMat);
      brow.position.set(0, 3.78, 0.92);
      const faceRecess = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.68, 0.24), darkClothMat);
      faceRecess.position.set(0, 3.4, 0.98);
      bodyGroup.add(helm, helmCap, crestRidge, brow, faceRecess);

      visor = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.56), visorMat);
      visor.position.set(0, 3.4, 1.12);
      bodyGroup.add(visor);

      // Giant Metallic Anchor mounted boldly on his back + gold shoulder chain!
      const anchorGroup = new THREE.Group();
      const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 2.75, 10), darkSteelMat);
      const stock = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.26, 0.26), darkSteelMat);
      stock.position.y = 0.8;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.1, 8, 14), goldMat);
      ring.position.y = 1.55;
      const crown = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.17, 8, 18, Math.PI), darkSteelMat);
      crown.rotation.z = Math.PI;
      crown.position.y = -0.58;
      const flukeL = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.62, 6), steelMat);
      flukeL.position.set(-0.84, -0.4, 0);
      flukeL.rotation.z = 0.45;
      const flukeR = flukeL.clone();
      flukeR.position.x = 0.84;
      flukeR.rotation.z = -0.45;
      anchorGroup.add(shank, stock, ring, crown, flukeL, flukeR);
      anchorGroup.position.set(0, 2.6, -1.32);
      anchorGroup.rotation.z = -0.24;
      bodyGroup.add(anchorGroup);

      headgearY = 3.92;
      headgearZ = 1.12;
    } else if (role === BotRole.DEFENDER_L || role === BotRole.DEFENDER_R) {
      // =====================================================================
      // DEFENDER: Heraldic Shielded Knight with Pointed Heater Shield & Plume
      // =====================================================================
      // Armored legs & sabaton boots
      for (const side of [-1, 1]) {
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.78), darkSteelMat);
        boot.position.set(side * 0.42, 0.3, 0.12);
        const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.23, 0.76, 10), steelMat);
        greave.position.set(side * 0.42, 0.78, 0);
        const knee = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), primaryMat);
        knee.position.set(side * 0.42, 1.02, 0.16);
        bodyGroup.add(boot, greave, knee);
      }

      // Sculpted heraldic torso, gleaming cuirass, bold team surcoat, & leather belt
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.82, 1.62, 14), primaryMat);
      torso.position.y = 1.84;
      const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.02, 1.04), steelMat);
      chestPlate.position.set(0, 2.02, 0.08);
      const tabardFront = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.56, 1.1), primaryMat);
      tabardFront.position.set(0, 1.72, 0.1);
      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.9, 0.26, 14), leatherMat);
      belt.position.y = 1.24;
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.24), goldMat);
      buckle.position.set(0, 1.24, 0.84);
      bodyGroup.add(torso, chestPlate, tabardFront, belt, buckle);

      if (chassisItem && !chassisItem.isDefault) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.92, 0.3, 14), accentMat);
        band.position.y = 1.72;
        bodyGroup.add(band);
      }

      // Layered team-colored shoulder pauldrons with gold trim + armored arms
      for (const side of [-1, 1]) {
        const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), primaryMat);
        pauldron.position.set(side * 1.02, 2.38, 0);
        pauldron.rotation.z = side * -0.25;
        const trim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.07, 8, 14), goldMat);
        trim.rotation.x = Math.PI / 2;
        trim.position.set(side * 1.02, 2.26, 0);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.78, 10), steelMat);
        arm.position.set(side * 1.02, 1.82, 0.22);
        arm.rotation.x = 0.55;
        const gauntlet = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), darkSteelMat);
        gauntlet.position.set(side * 1.02, 1.62, 0.55);
        bodyGroup.add(pauldron, trim, arm, gauntlet);
      }

      // Sculpted Knight Helm + Sweeping 3-Segment Curved Feather Plume
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.88, 0.98, 14), steelMat);
      head.position.y = 3.1;
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.8, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), primaryMat);
      crown.position.y = 3.55;
      const browRim = new THREE.Mesh(new THREE.TorusGeometry(0.83, 0.08, 8, 16), goldMat);
      browRim.rotation.x = Math.PI / 2;
      browRim.position.y = 3.55;
      const faceRecess = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.58, 0.22), darkClothMat);
      faceRecess.position.set(0, 3.12, 0.76);
      // Curved multi-segment sweeping crest plume
      const plumeBase = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), goldMat);
      plumeBase.position.set(0, 4.32, 0.05);
      const plume1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 0.75), accentMat);
      plume1.position.set(0, 4.46, -0.22);
      plume1.rotation.x = -0.35;
      const plume2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.42, 0.78), primaryMat);
      plume2.position.set(0, 4.22, -0.78);
      plume2.rotation.x = -0.95;
      bodyGroup.add(head, crown, browRim, faceRecess, plumeBase, plume1, plume2);

      visor = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 0.48), visorMat);
      visor.position.set(0, 3.12, 0.89);
      bodyGroup.add(visor);

      // Pointed Heraldic Heater Shield held boldly on left arm!
      const shieldGroup = new THREE.Group();
      const shieldTopRim = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.24, 0.22), steelMat);
      shieldTopRim.position.y = 0.26;
      const shieldTipRim = new THREE.Mesh(new THREE.ConeGeometry(0.92, 0.96, 4), steelMat);
      shieldTipRim.rotation.y = Math.PI / 4;
      shieldTipRim.rotation.x = Math.PI;
      shieldTipRim.scale.set(1.0, 1.0, 0.25);
      shieldTipRim.position.y = -0.78;
      const shieldTopFace = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.08, 0.26), primaryMat);
      shieldTopFace.position.y = 0.26;
      const shieldTipFace = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.78, 4), primaryMat);
      shieldTipFace.rotation.y = Math.PI / 4;
      shieldTipFace.rotation.x = Math.PI;
      shieldTipFace.scale.set(1.0, 1.0, 0.28);
      shieldTipFace.position.y = -0.7;
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.48, 0.3), goldMat);
      crossV.position.y = -0.02;
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.3), goldMat);
      crossH.position.y = 0.3;
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), goldMat);
      boss.position.set(0, 0.3, 0.14);
      shieldGroup.add(shieldTopRim, shieldTipRim, shieldTopFace, shieldTipFace, crossV, crossH, boss);
      shieldGroup.position.set(-1.14, 1.8, 0.84);
      shieldGroup.rotation.y = 0.38;
      bodyGroup.add(shieldGroup);

      // Right-hand Knight Lance with team pennant!
      const lanceGroup = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.35, 8), leatherMat);
      const guard = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 10), goldMat);
      guard.position.y = -0.45;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.78, 8), steelMat);
      tip.position.y = 1.48;
      const pennant = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.85, 3), accentMat);
      pennant.rotation.z = -Math.PI / 2;
      pennant.position.set(0.42, 0.92, 0);
      lanceGroup.add(shaft, guard, tip, pennant);
      lanceGroup.position.set(1.12, 2.05, 0.65);
      lanceGroup.rotation.x = 0.42;
      bodyGroup.add(lanceGroup);

      headgearY = 3.55;
      headgearZ = 0.9;
    } else if (role === BotRole.MIDFIELDER) {
      // =====================================================================
      // MIDFIELDER: Storybook Small Knight Riding a Chunky Tiny Pony!
      // =====================================================================
      const ponyCoatMat = this._makeToonMat(team === Team.PLAYER ? 0xb45309 : 0x7c2d12);
      const muzzleMat = this._makeToonMat(team === Team.PLAYER ? 0xfde68a : 0xfed7aa);
      const maneMat = this._makeToonMat(team === Team.PLAYER ? 0xfef08a : 0xfbbf24);
      const hoofMat = darkClothMat;

      // Rounded chunky pony barrel body (cylinder + front/back domes so it's sculpted, not boxy!)
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 1.55, 14), ponyCoatMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 1.18, 0.05);
      const chestDome = new THREE.Mesh(new THREE.SphereGeometry(0.64, 12, 10), ponyCoatMat);
      chestDome.position.set(0, 1.18, 0.82);
      const rumpDome = new THREE.Mesh(new THREE.SphereGeometry(0.64, 12, 10), ponyCoatMat);
      rumpDome.position.set(0, 1.18, -0.72);
      // Team-colored draped caparison saddle blanket with gold trim (drapes cleanly over top & flanks, belly open)
      const saddleCloth = new THREE.Mesh(
        new THREE.CylinderGeometry(0.7, 0.7, 1.15, 14, 1, false, Math.PI * 0.3, Math.PI * 1.4),
        primaryMat
      );
      saddleCloth.rotation.x = Math.PI / 2;
      saddleCloth.position.set(0, 1.22, -0.02);
      const saddleSeat = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.24, 0.92), leatherMat);
      saddleSeat.position.set(0, 1.84, -0.05);
      const saddleGoldTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 1.18), goldMat);
      saddleGoldTrimL.position.set(-0.7, 0.96, -0.02);
      const saddleGoldTrimR = saddleGoldTrimL.clone();
      saddleGoldTrimR.position.x = 0.7;
      bodyGroup.add(barrel, chestDome, rumpDome, saddleCloth, saddleSeat, saddleGoldTrimL, saddleGoldTrimR);

      // 4 Lively Prancing Pony Legs with white fetlock socks & dark hooves
      const legOffsets = [
        { x: -0.38, z: 0.74, rotX: -0.2 },
        { x: 0.38, z: 0.74, rotX: 0.22 },
        { x: -0.38, z: -0.68, rotX: 0.18 },
        { x: 0.38, z: -0.68, rotX: -0.18 },
      ];
      for (const lg of legOffsets) {
        const legGroup = new THREE.Group();
        const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.56, 8), ponyCoatMat);
        upper.position.y = -0.28;
        const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.18, 8), whiteMat);
        sock.position.y = -0.62;
        const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.18, 8), hoofMat);
        hoof.position.y = -0.78;
        legGroup.add(upper, sock, hoof);
        legGroup.position.set(lg.x, 0.98, lg.z);
        legGroup.rotation.x = lg.rotX;
        bodyGroup.add(legGroup);
      }

      // Expressive Pony Neck, Head, Cute Muzzle, Eyes, Ears, Bridle, Spiky Mane & Fluffy Tail
      const ponyNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.96, 10), ponyCoatMat);
      ponyNeck.position.set(0, 1.76, 0.96);
      ponyNeck.rotation.x = 0.38;
      const ponyHead = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), ponyCoatMat);
      ponyHead.scale.set(0.86, 0.92, 1.2);
      ponyHead.position.set(0, 2.22, 1.32);
      const ponyMuzzle = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), muzzleMat);
      ponyMuzzle.scale.set(0.95, 0.85, 1.15);
      ponyMuzzle.position.set(0, 2.1, 1.72);
      const bridle = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 6, 12), goldMat);
      bridle.position.set(0, 2.12, 1.62);
      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), darkClothMat);
        eye.position.set(side * 0.28, 2.32, 1.54);
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 6), ponyCoatMat);
        ear.position.set(side * 0.2, 2.66, 1.18);
        ear.rotation.z = side * -0.18;
        bodyGroup.add(eye, ear);
      }
      // Layered spiky cartoon mane & multi-tuft tail
      for (let m = 0; m < 3; m += 1) {
        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.48, 6), maneMat);
        tuft.position.set(0, 2.42 - m * 0.26, 1.02 - m * 0.14);
        tuft.rotation.x = -0.85;
        bodyGroup.add(tuft);
      }
      const tail1 = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), maneMat);
      tail1.position.set(0, 1.32, -1.32);
      const tail2 = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 8), maneMat);
      tail2.position.set(0, 0.92, -1.52);
      tail2.rotation.x = -0.45;
      bodyGroup.add(ponyNeck, ponyHead, ponyMuzzle, bridle, tail1, tail2);

      // Small Knight Rider perched heroically in the saddle!
      const riderGroup = new THREE.Group();
      riderGroup.position.set(0, 1.86, -0.08);
      const riderTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.48, 0.98, 12), primaryMat);
      riderTorso.position.y = 0.52;
      const riderChest = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.62, 0.62), steelMat);
      riderChest.position.set(0, 0.58, 0.1);
      if (chassisItem && !chassisItem.isDefault) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.54, 0.24, 12), accentMat);
        band.position.y = 0.52;
        riderGroup.add(band);
      }
      // Rider mini pauldrons & boots gripping saddle
      for (const side of [-1, 1]) {
        const mp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), primaryMat);
        mp.position.set(side * 0.62, 0.84, 0);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.62, 8), darkSteelMat);
        leg.position.set(side * 0.54, -0.1, 0.14);
        leg.rotation.z = side * -0.25;
        riderGroup.add(mp, leg);
      }
      const riderHelm = new THREE.Mesh(new THREE.SphereGeometry(0.58, 14, 12), steelMat);
      riderHelm.position.y = 1.42;
      const riderCrown = new THREE.Mesh(new THREE.SphereGeometry(0.59, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.48), primaryMat);
      riderCrown.position.y = 1.45;
      const miniPlume1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.58), accentMat);
      miniPlume1.position.set(0, 2.08, -0.1);
      miniPlume1.rotation.x = -0.35;
      const miniPlume2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.32, 0.54), primaryMat);
      miniPlume2.position.set(0, 1.9, -0.5);
      miniPlume2.rotation.x = -0.95;
      const faceRecess = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.44, 0.18), darkClothMat);
      faceRecess.position.set(0, 1.42, 0.5);
      // Cavalry mini pennant banner on rider's right side!
      const bannerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.95, 8), goldMat);
      bannerPole.position.set(0.78, 1.15, 0.18);
      bannerPole.rotation.x = 0.18;
      const bannerFlag = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.82, 3), primaryMat);
      bannerFlag.rotation.z = -Math.PI / 2;
      bannerFlag.position.set(1.16, 1.88, 0.32);
      riderGroup.add(
        riderTorso,
        riderChest,
        riderHelm,
        riderCrown,
        miniPlume1,
        miniPlume2,
        faceRecess,
        bannerPole,
        bannerFlag
      );

      visor = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.38), visorMat);
      visor.position.set(0, 1.42, 0.61);
      riderGroup.add(visor);
      bodyGroup.add(riderGroup);

      headgearY = 3.45;
      headgearZ = 0.6;
    } else {
      // =====================================================================
      // STRIKER / FORWARD: Sleek Hooded Rogue with Flowing Open-Front Cloak & Twin Daggers!
      // =====================================================================
      // Agile crouched legs + cuffed leather rogue boots
      for (const side of [-1, 1]) {
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.34, 0.72), leatherMat);
        boot.position.set(side * 0.38, 0.28, 0.14);
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.24, 10), primaryMat);
        cuff.position.set(side * 0.38, 0.56, 0.04);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.66, 10), darkClothMat);
        leg.position.set(side * 0.38, 0.92, -0.02);
        leg.rotation.x = 0.14;
        bodyGroup.add(boot, cuff, leg);
      }

      // Sleek tapered dark rogue tunic + team vest + leather utility belt + diagonal gold bandolier
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.58, 1.45, 14), darkClothMat);
      torso.position.y = 1.88;
      const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.64, 1.1, 14), darkTeamMat);
      vest.position.y = 1.96;
      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.26, 14), leatherMat);
      belt.position.y = 1.32;
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.22), goldMat);
      buckle.position.set(0, 1.32, 0.66);
      // Twin leather belt pouches
      for (const side of [-1, 1]) {
        const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.26), leatherMat);
        pouch.position.set(side * 0.62, 1.28, 0.28);
        bodyGroup.add(pouch);
      }
      // Diagonal gold-studded bandolier strap across chest
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.38, 0.84), leatherMat);
      strap.position.set(0, 1.94, 0.06);
      strap.rotation.z = 0.52;
      const strapClasp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), goldMat);
      strapClasp.position.set(0, 2.38, 0.7);
      bodyGroup.add(torso, vest, belt, buckle, strap, strapClasp);

      if (chassisItem && !chassisItem.isDefault) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.72, 0.28, 14), accentMat);
        band.position.y = 1.85;
        bodyGroup.add(band);
      }

      // Layered Shoulder Mantle & Wind-Swept Split Back Cape (properly OPEN in front +Z, sweeping behind -Z!)
      const cloakMat = chassisTex
        ? this._makeToonMat(0xffffff, { map: chassisTex, side: THREE.DoubleSide })
        : this._makeToonMat(palette.primary, { side: THREE.DoubleSide });
      const liningMat = this._makeToonMat(palette.dark, { side: THREE.DoubleSide });

      // Draped mantle collar around shoulders
      const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 1.06, 0.56, 14, 1, false), primaryMat);
      mantle.position.set(0, 2.46, -0.06);
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.2, 8, 16), primaryMat);
      scarf.rotation.x = Math.PI / 2;
      scarf.position.set(0, 2.66, -0.02);

      // Sweeping 3-panel split cape flaring dynamically behind (-Z) — NEVER hides the front torso or visor!
      const capeCenter = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.92, 0.14), cloakMat);
      capeCenter.position.set(0, 1.56, -0.96);
      capeCenter.rotation.x = 0.26;
      const capeLining = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.82, 0.08), liningMat);
      capeLining.position.set(0, 1.56, -0.88);
      capeLining.rotation.x = 0.26;
      const capeTrimBottom = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.16, 0.16), goldMat);
      capeTrimBottom.position.set(0, 0.66, -1.2);
      capeTrimBottom.rotation.x = 0.26;

      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.78, 0.12), cloakMat);
        wing.position.set(side * 0.78, 1.62, -0.72);
        wing.rotation.y = side * -0.52;
        wing.rotation.x = 0.22;
        bodyGroup.add(wing);
      }
      bodyGroup.add(mantle, scarf, capeCenter, capeLining, capeTrimBottom);

      // Properly Oriented Open-Front Pointed Rogue Hood framing shadowy face + glowing LED visor!
      // SphereGeometry: z = r*sin(phi)*sin(theta), so phi = PI/2 is +Z (front face) and phi = 3*PI/2 is -Z (back).
      // phiStart = 0.85*PI, phiLength = 1.30*PI wraps cleanly around sides & back, leaving the +Z face wide open!
      const innerHead = new THREE.Mesh(new THREE.SphereGeometry(0.7, 14, 12), this._makeToonMat(0x0b1120));
      innerHead.position.set(0, 3.16, 0.02);

      const hoodCowl = new THREE.Mesh(
        new THREE.SphereGeometry(0.92, 16, 12, Math.PI * 0.85, Math.PI * 1.3, 0, Math.PI * 0.82),
        cloakMat
      );
      hoodCowl.position.set(0, 3.22, -0.04);

      // Arching front hood brow & sculpted pointed tail sweeping backward (-Z)
      const hoodBrow = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.16, 8, 16, Math.PI * 1.15), primaryMat);
      hoodBrow.position.set(0, 3.22, 0.42);
      hoodBrow.rotation.z = -Math.PI * 0.075;
      const hoodTail = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.25, 10), primaryMat);
      hoodTail.position.set(0, 3.42, -0.92);
      hoodTail.rotation.x = -1.28;
      bodyGroup.add(innerHead, hoodCowl, hoodBrow, hoodTail);

      // Expressive LED Visor framed crisply inside the open dark hood!
      visor = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.46), visorMat);
      visor.position.set(0, 3.16, 0.74);
      bodyGroup.add(visor);

      // Sculpted Agile Arms + Leather Bracers + Twin Reverse-Grip Glowing Rogue Daggers!
      for (const side of [-1, 1]) {
        const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), primaryMat);
        shoulder.position.set(side * 0.88, 2.38, 0.06);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.74, 8), darkClothMat);
        arm.position.set(side * 0.96, 1.92, 0.28);
        arm.rotation.x = 0.62;
        arm.rotation.z = side * -0.18;
        const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.34, 8), leatherMat);
        bracer.position.set(side * 1.02, 1.72, 0.52);
        bracer.rotation.x = 0.62;

        // Twin sleek daggers with gold crossguard & glowing blade!
        const daggerGroup = new THREE.Group();
        const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.36, 6), leatherMat);
        const crossguard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.1), goldMat);
        crossguard.position.y = 0.18;
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.96, 4), accentMat);
        blade.scale.set(1.0, 1.0, 0.42);
        blade.position.y = 0.68;
        daggerGroup.add(hilt, crossguard, blade);
        daggerGroup.position.set(side * 1.08, 1.62, 0.68);
        daggerGroup.rotation.x = 1.15;
        daggerGroup.rotation.z = side * -0.35;
        bodyGroup.add(shoulder, arm, bracer, daggerGroup);
      }

      headgearY = 3.4;
      headgearZ = 0.8;
    }

    // Role Emblem Badge on chest (placed cleanly on armor front for Goalie & Defender)
    if (role === BotRole.GOALIE || role === BotRole.DEFENDER_L || role === BotRole.DEFENDER_R) {
      const badge = new THREE.Mesh(
        new THREE.CircleGeometry(0.42, 16),
        new THREE.MeshBasicMaterial({
          map: this._getRoleBadgeTexture(role, palette.hex),
        })
      );
      badge.position.set(0, role === BotRole.GOALIE ? 2.12 : 1.98, role === BotRole.GOALIE ? 1.44 : 0.7);
      bodyGroup.add(badge);
    }

    // 3D Signature Chassis Flair (so every paid chassis feels like an awesome upgrade!)
    const chassisFlairGroup = new THREE.Group();
    if (chassisItem?.preset === "stripe_neon") {
      // Twin glowing cyber energy wing-fins on shoulders/back
      const neonMat = new THREE.MeshBasicMaterial({ color: 0x39ff14 });
      for (const side of [-1, 1]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 0.42), neonMat);
        fin.position.set(side * 1.15, 2.55, -0.55);
        fin.rotation.z = side * -0.42;
        fin.rotation.x = -0.25;
        const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), neonMat);
        tip.position.set(side * 1.48, 3.22, -0.72);
        chassisFlairGroup.add(fin, tip);
      }
    } else if (chassisItem?.preset === "stripe_gold") {
      // Cute golden bumblebee aero-wings + crown shoulder studs
      const wingMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      });
      const wingRimMat = this._makeToonMat(0x111827);
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.CircleGeometry(0.76, 12), wingMat);
        wing.scale.set(1.25, 0.7, 1);
        wing.position.set(side * 1.12, 2.45, -0.75);
        wing.rotation.y = side * 0.45;
        wing.rotation.z = side * -0.2;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 6, 14), wingRimMat);
        rim.scale.set(1.25, 0.7, 1);
        rim.position.copy(wing.position);
        rim.rotation.copy(wing.rotation);
        chassisFlairGroup.add(wing, rim);
      }
      chassisFlairGroup.userData.flutterWings = true;
    } else if (chassisItem?.preset === "swirl_galaxy") {
      // Tilted glowing Saturn cosmic halo ring + 4 orbiting mini stars!
      const saturnRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.72, 0.08, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0xf0abfc, transparent: true, opacity: 0.85 })
      );
      saturnRing.position.y = 2.1;
      saturnRing.rotation.x = Math.PI / 2 - 0.35;
      saturnRing.rotation.y = 0.25;
      chassisFlairGroup.add(saturnRing);
      const starColors = [0xfef08a, 0x38bdf8, 0xf472b6, 0xffffff];
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2;
        const star = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.18),
          new THREE.MeshBasicMaterial({ color: starColors[i] })
        );
        star.position.set(Math.cos(a) * 1.72, 2.1 + Math.sin(a) * 0.58, Math.sin(a) * 1.6);
        chassisFlairGroup.add(star);
      }
      chassisFlairGroup.userData.orbitGalaxy = true;
    }
    if (chassisFlairGroup.children.length > 0) {
      bodyGroup.add(chassisFlairGroup);
    }

    // Cosmetic Headgear (Sculpted Hero Accessories)
    const headgearGroup = new THREE.Group();
    if (headgearItem?.preset === "shades_dragon") {
      // Sculpted Emerald Dragon-Wing Sunglasses with golden aviator lenses & comic shine!
      const frameMat = this._makeToonMat(0x16a34a);
      const hornTipMat = this._makeToonMat(0xfacc15);
      const lensMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
      const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.18), frameMat);
      headgearGroup.add(bridge);
      for (const side of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.4, 0.16), frameMat);
        rim.position.set(side * 0.42, 0, 0);
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.28, 0.18), lensMat);
        lens.position.set(side * 0.42, 0, 0.03);
        const shine = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.2), shineMat);
        shine.position.set(side * 0.42 - 0.1, 0, 0.04);
        shine.rotation.z = -0.35;
        // Flaring spiky dragon brow wings!
        const wing1 = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.62, 4), frameMat);
        wing1.position.set(side * 0.84, 0.18, -0.05);
        wing1.rotation.z = side * -1.05;
        const wing2 = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.45, 4), hornTipMat);
        wing2.position.set(side * 0.78, -0.06, -0.04);
        wing2.rotation.z = side * -1.35;
        headgearGroup.add(rim, lens, shine, wing1, wing2);
      }
      headgearGroup.position.set(0, headgearY - 0.14, headgearZ + 0.12);
      bodyGroup.add(headgearGroup);
    } else if (headgearItem?.preset === "antenna_foam") {
      // Bouncy Spring Stem + Giant Sculpted Red/Gold "#1" Foam Finger Hand!
      const springMat = this._makeToonMat(0xe2e8f0);
      const foamMat = this._makeToonMat(0xef4444);
      const goldTrimMat = this._makeToonMat(0xffe047);
      for (let c = 0; c < 4; c += 1) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 6, 12), springMat);
        coil.rotation.x = Math.PI / 2;
        coil.position.y = 0.12 + c * 0.18;
        headgearGroup.add(coil);
      }
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.26), foamMat);
      palm.position.set(0, 1.14, 0);
      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.3), goldTrimMat);
      cuff.position.set(0, 0.8, 0);
      // Tall raised #1 index finger!
      const indexFinger = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.74, 10), foamMat);
      indexFinger.position.set(-0.18, 1.82, 0);
      const fingerTip = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), foamMat);
      fingerTip.position.set(-0.18, 2.18, 0);
      // Thumb + curled fingers
      const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.38, 0.24), foamMat);
      thumb.position.set(-0.44, 1.18, 0.04);
      thumb.rotation.z = 0.55;
      for (let f = 0; f < 3; f += 1) {
        const curled = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), foamMat);
        curled.position.set(0.06 + f * 0.16, 1.5, 0.04);
        headgearGroup.add(curled);
      }
      const foamBadgeTex = this._getFoamBadgeTexture();
      if (foamBadgeTex) {
        const badgeFront = new THREE.Mesh(
          new THREE.PlaneGeometry(0.46, 0.46),
          new THREE.MeshBasicMaterial({ map: foamBadgeTex })
        );
        badgeFront.position.set(0, 1.14, 0.15);
        const badgeBack = badgeFront.clone();
        badgeBack.position.z = -0.15;
        badgeBack.rotation.y = Math.PI;
        headgearGroup.add(badgeFront, badgeBack);
      }
      headgearGroup.add(palm, cuff, indexFinger, fingerTip, thumb);
      headgearGroup.position.set(0, headgearY + 0.52, 0);
      headgearGroup.userData.wobbleFoam = true;
      bodyGroup.add(headgearGroup);
    } else if (headgearItem?.preset === "helmet_viking") {
      // Heroic Brushed-Steel Viking Helm + Embossed Gold Band + Rivets + Curved 2-Segment Ivory Horns!
      const helmSteel = this._makeToonMat(0xcbd5e1);
      const hornIvory = this._makeToonMat(0xfef3c7);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.92, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        helmSteel
      );
      dome.position.y = 0.18;
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.1, 8, 20), goldMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.2;
      const noseGuard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.14), goldMat);
      noseGuard.position.set(0, 0.02, 0.92);
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 1.72), goldMat);
      ridge.position.set(0, 1.04, 0);
      headgearGroup.add(dome, band, noseGuard, ridge);
      for (const side of [-1, 1]) {
        const hornBaseRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.07, 8, 12), goldMat);
        hornBaseRing.position.set(side * 0.92, 0.45, 0);
        hornBaseRing.rotation.y = Math.PI / 2;
        const lowerHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.65, 10), hornIvory);
        lowerHorn.position.set(side * 1.18, 0.56, 0);
        lowerHorn.rotation.z = side * -1.25;
        const upperHorn = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 10), hornIvory);
        upperHorn.position.set(side * 1.52, 0.96, 0.08);
        upperHorn.rotation.z = side * -0.28;
        headgearGroup.add(hornBaseRing, lowerHorn, upperHorn);
      }
      headgearGroup.position.set(0, headgearY + 0.16, 0);
      bodyGroup.add(headgearGroup);
    } else if (headgearItem?.preset === "goggles_blimp") {
      // AI Pipeline Cosmetic: Scoreboard Blimp Pilot Goggles (procedural fallback + live .glb override)
      headgearGroup.position.set(0, headgearY + 0.08, headgearZ + 0.12);
      const rimMat = this._makeToonMat(0xfacc15);
      const lensMat = this._makeToonMat(0x00a8ff);
      for (const side of [-0.4, 0.4]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.08, 8, 16), rimMat);
        rim.position.set(side, 0, 0);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.22, 12), lensMat);
        lens.position.set(side, 0, 0.06);
        headgearGroup.add(rim, lens);
      }
      bodyGroup.add(headgearGroup);
      this._tryApplyGltfOverride(`headgear_${headgearItem.id}`, headgearGroup);
    }

    // Animated 3D Cosmetic Trails (visible & alive in both Locker Room AND live matches!)
    const trailGroup = new THREE.Group();
    trailGroup.userData.trailPreset = trailItem?.preset || "glow_blue";
    if (trailItem?.preset === "particles_rainbow") {
      // 6-color rainbow prism ring + 8 orbiting star crystals!
      const rainbowHex = [0xef4444, 0xf97316, 0xfacc15, 0x22c55e, 0x38bdf8, 0xa855f7];
      for (let i = 0; i < 8; i += 1) {
        const angle = (i / 8) * Math.PI * 2;
        const crystal = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.22),
          new THREE.MeshBasicMaterial({ color: rainbowHex[i % rainbowHex.length] })
        );
        crystal.position.set(
          Math.cos(angle) * (thrusterRadius + 0.48),
          0.42 + (i % 3) * 0.24,
          Math.sin(angle) * (thrusterRadius + 0.48)
        );
        trailGroup.add(crystal);
      }
      const prismRing = new THREE.Mesh(
        new THREE.TorusGeometry(thrusterRadius + 0.28, 0.09, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.82 })
      );
      prismRing.rotation.x = Math.PI / 2;
      prismRing.position.y = 0.28;
      trailGroup.add(prismRing);
      bodyGroup.add(trailGroup);
    } else if (trailItem?.preset === "billboard_zoom") {
      // Glossy cyan & yellow comic speed bubbles + floating "ZOOM!" pop-art badge!
      const bubbleColors = [0x38bdf8, 0xffe047, 0xffffff, 0x00a8ff, 0xfde047, 0x7dd3fc];
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const r = 0.16 + (i % 3) * 0.07;
        const bubble = new THREE.Mesh(
          new THREE.SphereGeometry(r, 10, 8),
          new THREE.MeshBasicMaterial({
            color: bubbleColors[i],
            transparent: true,
            opacity: 0.88,
          })
        );
        bubble.position.set(
          Math.cos(a) * (thrusterRadius + 0.45),
          0.4 + (i % 3) * 0.35,
          Math.sin(a) * (thrusterRadius + 0.45)
        );
        trailGroup.add(bubble);
      }
      if (typeof document !== "undefined") {
        if (!this._zoomBadgeTex) {
          this._zoomBadgeTex = this.createComicCallout("ZOOM!", "#FFE047").material.map;
        }
        const zoomBadge = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: this._zoomBadgeTex, transparent: true })
        );
        zoomBadge.scale.set(2.1, 0.9, 1);
        zoomBadge.position.set(0, 1.35, -1.65);
        trailGroup.add(zoomBadge);
      }
      bodyGroup.add(trailGroup);
    } else if (trailItem?.preset === "cubes_flame") {
      // Blazing 12-cube voxel pixel flame ring!
      const flameColors = [0xef4444, 0xf97316, 0xfacc15];
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2;
        const layer = i % 3;
        const size = layer === 0 ? 0.34 : layer === 1 ? 0.26 : 0.19;
        const cube = new THREE.Mesh(
          new THREE.BoxGeometry(size, size * 1.45, size),
          new THREE.MeshBasicMaterial({ color: flameColors[layer] })
        );
        cube.position.set(
          Math.cos(a) * (thrusterRadius + 0.25),
          0.32 + layer * 0.26,
          Math.sin(a) * (thrusterRadius + 0.25)
        );
        cube.userData.baseY = cube.position.y;
        cube.userData.phase = i * 0.9;
        trailGroup.add(cube);
      }
      bodyGroup.add(trailGroup);
    } else if (trailItem?.preset === "particles_castle_stars") {
      // AI Pipeline Trail Cosmetic (.glb override + procedural Toybox Toon orbiting castle stars)
      const goldStarMat = this._makeToonMat(0xffe047);
      const blueStarMat = this._makeToonMat(0x00a8ff);
      for (let i = 0; i < 6; i += 1) {
        const angle = (i / 6) * Math.PI * 2;
        const star = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.2),
          i % 2 === 0 ? goldStarMat : blueStarMat
        );
        star.position.set(Math.cos(angle) * 1.25, 0.42 + (i % 2) * 0.2, Math.sin(angle) * 1.25);
        trailGroup.add(star);
      }
      bodyGroup.add(trailGroup);
      this._tryApplyGltfOverride(`trail_${trailItem.id}`, trailGroup);
    }

    // Custom Sculpted Cleats (permanently visible when a paid cleat is equipped, plus super-flash on kicks!)
    const cleatsGroup = new THREE.Group();
    const hasCustomCleats = Boolean(cleatsItem && !cleatsItem.isDefault);
    cleatsGroup.userData.alwaysVisible = hasCustomCleats;
    cleatsGroup.userData.cleatPreset = cleatsItem?.preset || "holo_cyan";

    const buildSideCleat = (side) => {
      const foot = new THREE.Group();
      foot.position.set(side * 0.52, 0.22, 0.22);
      if (cleatsItem?.preset === "spring_boots") {
        // Giant Cartoon Spring-Boots: chunky hot-pink/yellow boot on 3 stacked chrome spring coils!
        const shoeMat = this._makeToonMat(0xff2e93);
        const toeMat = this._makeToonMat(0xffe047);
        const coilMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
        for (let c = 0; c < 3; c += 1) {
          const coil = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 6, 14), coilMat);
          coil.rotation.x = Math.PI / 2;
          coil.position.y = -0.14 + c * 0.12;
          foot.add(coil);
        }
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 1.02), shoeMat);
        shoe.position.set(0, 0.24, 0.06);
        const toe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), toeMat);
        toe.scale.set(0.95, 0.72, 1.0);
        toe.position.set(0, 0.24, 0.52);
        foot.add(shoe, toe);
      } else if (cleatsItem?.preset === "rocket_gold") {
        // Golden Rocket Cleats: gleaming gold jet-boot + side thruster pods + glowing flame cones!
        const bootGold = this._makeToonMat(0xfacc15);
        const podRed = this._makeToonMat(0xef4444);
        const flameMat = new THREE.MeshBasicMaterial({ color: 0xff6b00 });
        const coreFlameMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.36, 1.04), bootGold);
        shoe.position.set(0, 0.12, 0.04);
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.62, 10), podRed);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(side * 0.34, 0.16, -0.15);
        const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.68, 8), flameMat);
        flameOuter.rotation.x = -Math.PI / 2;
        flameOuter.position.set(side * 0.34, 0.16, -0.78);
        flameOuter.userData.isRocketFlame = true;
        const flameInner = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.42, 6), coreFlameMat);
        flameInner.rotation.x = -Math.PI / 2;
        flameInner.position.set(side * 0.34, 0.16, -0.68);
        flameInner.userData.isRocketFlame = true;
        foot.add(shoe, pod, flameOuter, flameInner);
      } else if (cleatsItem?.preset === "lightning_boots") {
        // Turbo Lightning Boots: electric blue winged boots + jagged golden thunderbolt fins!
        const bootBlue = this._makeToonMat(0x0284c7);
        const boltGold = new THREE.MeshBasicMaterial({ color: 0xffe047 });
        const trimCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 1.02), bootBlue);
        shoe.position.set(0, 0.1, 0.05);
        const sole = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 1.08), trimCyan);
        sole.position.set(0, -0.06, 0.05);
        // Jagged 2-part lightning bolt side wing
        const bolt1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 0.22), boltGold);
        bolt1.position.set(side * 0.36, 0.32, -0.06);
        bolt1.rotation.x = -0.45;
        bolt1.rotation.z = side * -0.25;
        const bolt2 = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.56, 4), boltGold);
        bolt2.position.set(side * 0.46, 0.62, -0.24);
        bolt2.rotation.x = -0.75;
        bolt2.rotation.z = side * -0.35;
        foot.add(shoe, sole, bolt1, bolt2);
      } else {
        // Default Holo-Cleats (flashes cyan during kicks)
        const cleatMat = new THREE.MeshBasicMaterial({
          color: 0x00ffff,
          transparent: true,
          opacity: 0.85,
        });
        const holo = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.3, 0.95), cleatMat);
        holo.userData.preserveTransparency = true;
        foot.add(holo);
      }
      return foot;
    };

    cleatsGroup.add(buildSideCleat(-1), buildSideCleat(1));
    cleatsGroup.visible = hasCustomCleats;
    bodyGroup.add(cleatsGroup);

    // Permanent Team-Colored Ground Ring under every bot for instant Sideline Blue vs. Orange readability (Audit #6 P5)
    const teamBaseRing = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.48, 24),
      new THREE.MeshBasicMaterial({
        color: palette.primary,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
      })
    );
    teamBaseRing.rotation.x = -Math.PI / 2;
    teamBaseRing.position.y = 0.06;
    teamBaseRing.raycast = () => {};
    group.add(teamBaseRing);

    // Ground selection ring
    const selectRing = new THREE.Mesh(
      new THREE.RingGeometry(1.5, 1.88, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffe047,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
      })
    );
    selectRing.rotation.x = -Math.PI / 2;
    selectRing.position.y = 0.08;
    selectRing.visible = false;
    selectRing.raycast = () => {};
    group.add(selectRing);

    // Ball-Carrier Possession Ring (makes active ball holder unmistakable from any angle!)
    const possessionRing = new THREE.Mesh(
      new THREE.RingGeometry(1.9, 2.28, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
      })
    );
    possessionRing.rotation.x = -Math.PI / 2;
    possessionRing.position.y = 0.1;
    possessionRing.visible = false;
    possessionRing.raycast = () => {};
    group.add(possessionRing);

    // 3D Vertical Highlight Beacon (for Coach's Tablet Map-Peek discovery)
    // CRITICAL: Disable raycast so this 24-unit cylinder NEVER blocks clicking bots behind it in Sideline/Drone view!
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.3, 24, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffe047,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beacon.position.y = 12;
    beacon.visible = false;
    beacon.raycast = () => {};
    group.add(beacon);

    // Dizzy orbiting stars group (for Opponent WHIFF)
    const dizzyGroup = new THREE.Group();
    for (let i = 0; i < 3; i += 1) {
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.28),
        new THREE.MeshBasicMaterial({ color: 0xffe047 })
      );
      const angle = (i / 3) * Math.PI * 2;
      star.position.set(Math.cos(angle) * 1.15, 4.4, Math.sin(angle) * 1.15);
      dizzyGroup.add(star);
    }
    dizzyGroup.visible = false;
    group.add(dizzyGroup);

    // Orient facing opponent goal (+X for Player -> yaw +PI/2; -X for Opponent -> yaw -PI/2)
    bodyGroup.rotation.y = team === Team.PLAYER ? Math.PI / 2 : -Math.PI / 2;

    group.userData = {
      team,
      role,
      paletteHex: palette.hex,
      bodyGroup,
      visor,
      cleatsGroup,
      trailGroup,
      headgearGroup,
      chassisFlairGroup,
      selectRing,
      possessionRing,
      beacon,
      dizzyGroup,
      thruster,
      expression: "HAPPY",
    };

    this._tryApplyGltfOverride(`bot_${team}_${role}`, bodyGroup);
    return group;
  }

  setBotExpression(botGroup, expression) {
    if (!botGroup?.userData?.visor) return;
    if (botGroup.userData.expression === expression) return;
    botGroup.userData.expression = expression;
    botGroup.userData.visor.material.map = this._getVisorTexture(
      expression,
      botGroup.userData.paletteHex
    );
    botGroup.userData.visor.material.needsUpdate = true;
  }

  setOpticalCamouflage(botGroup, enabled, reducedMotion = false) {
    if (!botGroup?.userData?.bodyGroup) return;
    botGroup.userData.bodyGroup.traverse((child) => {
      if (child.isMesh && child.material && !child.userData?.preserveTransparency) {
        if (enabled) {
          child.material.transparent = true;
          child.material.opacity = reducedMotion ? 0.6 : 0.58;
        } else {
          child.material.transparent = false;
          child.material.opacity = 1.0;
        }
      }
    });
  }

  getBallMesh(celebrationBallId = "ball_default") {
    const item = this._catalogMap.get(celebrationBallId);
    const preset = item?.preset || "ball_classic";
    const group = new THREE.Group();

    // Larger high-contrast soccer ball so it reads crisply from Sideline & Drone views (Audit #6 P5)
    let geo = new THREE.IcosahedronGeometry(1.04, 1);
    let mat;
    const ballTex = this._getBallTexture(preset);
    if (preset === "ball_disco") {
      geo = new THREE.IcosahedronGeometry(1.06, 1);
      mat = ballTex
        ? this._makeToonMat(0xffffff, { map: ballTex })
        : this._makeToonMat(0xe2e8f0);
    } else if (preset === "ball_retro_poly") {
      geo = new THREE.DodecahedronGeometry(1.06, 0);
      mat = this._makeToonMat(0x1e1b4b);
    } else if (preset === "celebration_confetti") {
      mat = ballTex
        ? this._makeToonMat(0xffffff, { map: ballTex })
        : this._makeToonMat(0xfff7ed);
    } else if (preset === "ball_sunburst_toon") {
      mat = ballTex
        ? this._makeToonMat(0xffffff, { map: ballTex })
        : this._makeToonMat(0xffe047);
    } else {
      mat = this._makeToonMat(0xffffff);
    }

    const ball = new THREE.Mesh(geo, mat);
    ball.position.y = 1.06;
    group.add(ball);

    const fxGroup = new THREE.Group();
    fxGroup.position.y = 1.06;

    if (preset === "ball_retro_poly") {
      // Glowing neon-cyan wireframe cage + magenta halo + 4 orbiting retro pixel voxels!
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.DodecahedronGeometry(1.11, 0)),
        new THREE.LineBasicMaterial({ color: 0x00ffff })
      );
      ball.add(edges);
      const retroRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.42, 0.06, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.85 })
      );
      retroRing.rotation.x = Math.PI / 2 - 0.35;
      fxGroup.add(retroRing);
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2;
        const voxel = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.22, 0.22),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x00ffff : 0xf472b6 })
        );
        voxel.position.set(Math.cos(a) * 1.48, Math.sin(a * 2) * 0.25, Math.sin(a) * 1.48);
        fxGroup.add(voxel);
      }
      group.add(fxGroup);
    } else if (preset === "ball_disco") {
      // Spinning rainbow disco light halo & sparkle gems!
      const discoRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.44, 0.07, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xf0abfc, transparent: true, opacity: 0.8 })
      );
      discoRing.rotation.x = Math.PI / 2 - 0.28;
      fxGroup.add(discoRing);
      const gemColors = [0x38bdf8, 0xfef08a, 0xf472b6, 0x4ade80, 0xa855f7, 0xffffff];
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.18),
          new THREE.MeshBasicMaterial({ color: gemColors[i] })
        );
        gem.position.set(Math.cos(a) * 1.46, (i % 2 === 0 ? 0.3 : -0.2), Math.sin(a) * 1.46);
        fxGroup.add(gem);
      }
      group.add(fxGroup);
    } else if (preset === "celebration_confetti") {
      // Festive gold star ring + orbiting multicolor confetti pieces!
      const goldBand = new THREE.Mesh(
        new THREE.TorusGeometry(1.06, 0.1, 6, 18),
        this._makeToonMat(0xfacc15)
      );
      ball.add(goldBand);
      const cColors = [0xef4444, 0x00a8ff, 0x22c55e, 0xfacc15, 0xf472b6, 0xa855f7];
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const chip = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.16, 0.06),
          new THREE.MeshBasicMaterial({ color: cColors[i] })
        );
        chip.position.set(Math.cos(a) * 1.42, (i % 3 - 1) * 0.25, Math.sin(a) * 1.42);
        chip.rotation.set(i, i * 0.7, 0);
        fxGroup.add(chip);
      }
      group.add(fxGroup);
    } else {
      // High-contrast crossed dark pentagon bands on Classic / Sunburst balls
      const bandMat = this._makeToonMat(preset === "ball_sunburst_toon" ? 0xb45309 : 0x0f172a);
      const band1 = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.14, 6, 12), bandMat);
      const band2 = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.14, 6, 12), bandMat);
      band2.rotation.y = Math.PI / 2;
      band2.rotation.x = Math.PI / 3;
      ball.add(band1, band2);
    }

    // Ground drop shadow ring
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1.22, 18),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.42,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    shadow.userData.keepWithGltf = true;
    group.add(shadow);

    group.userData = { ballMesh: ball, fxGroup, shadow, preset };
    this._tryApplyGltfOverride(`ball_${celebrationBallId}`, group);
    return group;
  }

  /**
   * Shared live animation helper for equipped bot trails, galaxy halo, foam finger wobble,
   * rocket cleat flames, and celebration ball orbiting VFX (used by both ThreeRenderer & LockerRoom).
   */
  animateCosmetics(botGroup, ballGroup, now, dt, reducedMotion = false) {
    if (reducedMotion) return;
    if (botGroup?.userData) {
      const { trailGroup, headgearGroup, chassisFlairGroup, cleatsGroup } = botGroup.userData;
      if (trailGroup && trailGroup.children.length > 0) {
        const preset = trailGroup.userData.trailPreset;
        if (preset === "cubes_flame") {
          trailGroup.rotation.y += dt * 1.6;
          for (const c of trailGroup.children) {
            if (c.userData?.baseY !== undefined) {
              const pulse = Math.sin(now * 0.014 + c.userData.phase);
              c.position.y = c.userData.baseY + pulse * 0.16;
              c.scale.y = 0.85 + Math.abs(pulse) * 0.55;
            }
          }
        } else {
          trailGroup.rotation.y += dt * 2.2;
        }
      }
      if (headgearGroup?.userData?.wobbleFoam) {
        headgearGroup.rotation.z = Math.sin(now * 0.009) * 0.16;
      }
      if (chassisFlairGroup?.userData?.orbitGalaxy) {
        chassisFlairGroup.rotation.y += dt * 1.4;
      }
      if (chassisFlairGroup?.userData?.flutterWings) {
        const flutter = 1 + Math.sin(now * 0.018) * 0.08;
        chassisFlairGroup.scale.x = flutter;
      }
      if (cleatsGroup?.visible && cleatsGroup.userData?.cleatPreset === "rocket_gold") {
        const jetPulse = 0.8 + Math.sin(now * 0.025) * 0.35;
        cleatsGroup.traverse((obj) => {
          if (obj.userData?.isRocketFlame) obj.scale.y = jetPulse;
        });
      }
    }
    if (ballGroup?.userData?.fxGroup && ballGroup.userData.fxGroup.children.length > 0) {
      ballGroup.userData.fxGroup.rotation.y += dt * 2.4;
    }
  }

  /**
   * Procedural 100x100 pitch, grid overlay, Neon Blue South Goal + Mascot Castle,
   * and Fiery Orange North Goal + Giant Scoreboard Blimp.
   */
  getStadiumProps(grid) {
    const stadium = new THREE.Group();
    const W = grid.worldLength ?? 100;
    const D = grid.worldWidth ?? 100;
    const cellX = W / grid.cols;
    const cellZ = D / grid.rows;

    // Alternating mowing turf bands (contrasting defensive/offensive halves)
    for (let x = 0; x < grid.cols; x += 1) {
      const isPlayerHalf = x < grid.cols / 2;
      const even = x % 2 === 0;
      const color = isPlayerHalf
        ? even ? 0x2ec45c : 0x26b252
        : even ? 0x35d464 : 0x2cc159;
      const strip = new THREE.Mesh(
        new THREE.PlaneGeometry(cellX, D),
        this._makeToonMat(color)
      );
      strip.rotation.x = -Math.PI / 2;
      strip.position.set((x + 0.5) * cellX, 0, D / 2);
      stadium.add(strip);
    }

    // Surrounding grass apron
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      this._makeToonMat(0x1e8e44)
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(50, -0.08, 50);
    stadium.add(apron);

    // Crisp Grid Lines
    const gridPoints = [];
    for (let x = 0; x <= grid.cols; x += 1) {
      gridPoints.push(new THREE.Vector3(x * cellX, 0.05, 0), new THREE.Vector3(x * cellX, 0.05, D));
    }
    for (let y = 0; y <= grid.rows; y += 1) {
      gridPoints.push(new THREE.Vector3(0, 0.05, y * cellZ), new THREE.Vector3(W, 0.05, y * cellZ));
    }
    const gridGeo = new THREE.BufferGeometry().setFromPoints(gridPoints);
    const gridLines = new THREE.LineSegments(
      gridGeo,
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 })
    );
    stadium.add(gridLines);

    // White Pitch Boundary, Halfway Line, Build-Out Lines, Goal Areas, Penalty Areas, Arcs & Corner Flags
    const addLineStrip = (x, z, lenX, lenZ, color = 0xffffff, yPos = 0.07, opacity = 1) => {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(lenX, lenZ),
        new THREE.MeshBasicMaterial({
          color,
          transparent: opacity < 1,
          opacity,
        })
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, yPos, z);
      stadium.add(mesh);
    };

    const addDashedLineZ = (xPos, zStart, zEnd, dashLen, gapLen, width, color, yPos = 0.08, opacity = 0.95) => {
      let z = zStart;
      while (z < zEnd) {
        const segLen = Math.min(dashLen, zEnd - z);
        addLineStrip(xPos, z + segLen / 2, width, segLen, color, yPos, opacity);
        z += dashLen + gapLen;
      }
    };

    // Outer touchlines & goal lines
    addLineStrip(50, 0, 100.8, 0.75);
    addLineStrip(50, 100, 100.8, 0.75);
    addLineStrip(0, 50, 0.75, 100.8);
    addLineStrip(100, 50, 0.75, 100.8);

    // Solid Pure White Halfway Line + Center Circle + Center Kickoff Spot
    // (Halfway is pure white so ONLY the two real dashed yellow Build-Out Lines carry cones!)
    addLineStrip(50, 50, 0.78, 100, 0xffffff, 0.078);
    const centerCircle = new THREE.Mesh(
      new THREE.RingGeometry(11.3, 12.1, 40),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
    );
    centerCircle.rotation.x = -Math.PI / 2;
    centerCircle.position.set(50, 0.078, 50);
    stadium.add(centerCircle);

    const centerSpot = new THREE.Mesh(
      new THREE.CircleGeometry(1.05, 18),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    centerSpot.rotation.x = -Math.PI / 2;
    centerSpot.position.set(50, 0.085, 50);
    stadium.add(centerSpot);

    // Classic Peewee Soccer Training Cone Helper (placed cleanly outside touchlines at the Build-Out Lines)
    const addBuildOutCone = (xPos, zPos, coneColor = 0xfacc15) => {
      const coneGroup = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.25, 1.4),
        this._makeToonMat(coneColor)
      );
      base.position.y = 0.12;
      const body = new THREE.Mesh(
        new THREE.ConeGeometry(0.55, 1.65, 10),
        this._makeToonMat(coneColor)
      );
      body.position.y = 0.98;
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.38, 0.34, 10),
        this._makeToonMat(0xffffff)
      );
      stripe.position.y = 1.05;
      coneGroup.add(base, body, stripe);
      coneGroup.position.set(xPos, 0, zPos);
      stadium.add(coneGroup);
    };

    // Goals geometry bounds
    const { min: gMin, max: gMax } = getGoalRowBounds(grid);
    const goalZStart = gMin * cellZ;
    const goalZEnd = (gMax + 1) * cellZ;
    const goalWidth = goalZEnd - goalZStart;
    const goalCenterZ = (goalZStart + goalZEnd) / 2;

    // Aligned Outer Penalty Area (= Exact 3x3 Logical Goalie Box), Nested Inner Goal Area (6-Yard Box),
    // and Exact Grid-Aligned U8 Dashed Yellow Build-Out Lines + Sideline Cones on BOTH halves!
    // (No Penalty Spot or Penalty Arc — penalty kicks are a v1 non-goal.)
    for (const team of [Team.PLAYER, Team.OPPONENT]) {
      const isSouth = team === Team.PLAYER;
      const box = getGoalieBox(grid, team);
      const bx0 = box.xMin * cellX;
      const bx1 = (box.xMax + 1) * cellX;
      const bz0 = box.yMin * cellZ;
      const bz1 = (box.yMax + 1) * cellZ;
      const col = TEAM_COLORS[team].primary;
      const penDepth = bx1 - bx0;
      const penFrontX = isSouth ? bx1 : bx0;

      // 1. Outer Penalty Area — bold crisp white rectangle aligned 1:1 with the logical 3x3 Goalie Box
      addLineStrip((bx0 + bx1) / 2, bz0, penDepth, 0.78, 0xffffff, 0.082);
      addLineStrip((bx0 + bx1) / 2, bz1, penDepth, 0.78, 0xffffff, 0.082);
      addLineStrip(penFrontX, (bz0 + bz1) / 2, 0.78, bz1 - bz0 + 0.78, 0xffffff, 0.082);

      // Crisp inner team-colored border inset just inside the Penalty Area so the Goalie Box is unmistakable
      const inset = 0.65;
      const inFrontX = isSouth ? bx1 - inset : bx0 + inset;
      const inLenX = Math.max(1, penDepth - inset);
      const inCenterX = isSouth ? bx0 + inLenX / 2 : bx1 - inLenX / 2;
      addLineStrip(inCenterX, bz0 + inset, inLenX, 0.42, col, 0.086, 0.92);
      addLineStrip(inCenterX, bz1 - inset, inLenX, 0.42, col, 0.086, 0.92);
      addLineStrip(inFrontX, (bz0 + bz1) / 2, 0.42, Math.max(1, bz1 - bz0 - inset * 2 + 0.42), col, 0.086, 0.92);

      // 2. Inner Goal Area (6-Yard White Box — 1 cell deep cleanly nested inside Penalty Area)
      const gaX0 = isSouth ? 0 : W - cellX;
      const gaX1 = isSouth ? cellX : W;
      const gaFrontX = isSouth ? gaX1 : gaX0;
      const gaPadZ = cellZ * 0.42;
      const gaZ0 = bz0 + gaPadZ;
      const gaZ1 = bz1 - gaPadZ;
      addLineStrip((gaX0 + gaX1) / 2, gaZ0, cellX, 0.56, 0xffffff, 0.082);
      addLineStrip((gaX0 + gaX1) / 2, gaZ1, cellX, 0.56, 0xffffff, 0.082);
      addLineStrip(gaFrontX, (gaZ0 + gaZ1) / 2, 0.56, gaZ1 - gaZ0 + 0.56, 0xffffff, 0.082);

      // 3. Exact Grid-Aligned U8 Dashed Yellow Build-Out Line + Sideline Training Cones
      const buildOutX = getBuildOutLineX(grid, team) * cellX;
      addDashedLineZ(buildOutX, 1.5, 98.5, 3.2, 2.6, 0.78, 0xfef08a, 0.084, 0.95);
      addBuildOutCone(buildOutX, -1.9, isSouth ? 0xfacc15 : 0xff6b1a);
      addBuildOutCone(buildOutX, 101.9, isSouth ? 0xfacc15 : 0xff6b1a);
    }

    // Corner Kick Quarter-Circle Arcs & Toybox Corner Flags at all 4 corners!
    // After rotation.x = -PI/2: x' = cos(theta), z' = -sin(theta)
    const corners = [
      { x: 0, z: 0, startAngle: -Math.PI / 2 },  // +X, +Z
      { x: 0, z: D, startAngle: 0 },             // +X, -Z
      { x: W, z: 0, startAngle: Math.PI },       // -X, +Z
      { x: W, z: D, startAngle: Math.PI / 2 },   // -X, -Z
    ];
    for (const c of corners) {
      const cornerArc = new THREE.Mesh(
        new THREE.RingGeometry(3.2, 3.85, 16, 1, c.startAngle, Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
      );
      cornerArc.rotation.x = -Math.PI / 2;
      cornerArc.position.set(c.x, 0.08, c.z);
      stadium.add(cornerArc);

      // Corner Flag Pole + Pennant
      const flagGroup = new THREE.Group();
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.16, 4.2, 8),
        this._makeToonMat(0xffffff)
      );
      pole.position.y = 2.1;
      const pennant = new THREE.Mesh(
        new THREE.ConeGeometry(0.75, 1.85, 3),
        this._makeToonMat(c.x === 0 ? 0x00a8ff : 0xff6b1a)
      );
      pennant.rotation.z = c.x === 0 ? -Math.PI / 2 : Math.PI / 2;
      pennant.position.set(c.x === 0 ? 0.9 : -0.9, 3.6, 0);
      flagGroup.add(pole, pennant);
      flagGroup.position.set(c.x, 0, c.z);
      stadium.add(flagGroup);
    }

    // Goals (South = Player Neon Blue at x < 0; North = Opponent Fiery Orange at x > 100)

    const buildGoal = (xPos, dirX, color) => {
      const g = new THREE.Group();
      const postMat = this._makeToonMat(color);
      const netMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        wireframe: true,
        transparent: true,
        opacity: 0.45,
      });
      const postH = 6.5;
      const depth = 5.5;
      const post1 = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, postH, 10), postMat);
      post1.position.set(xPos, postH / 2, goalZStart);
      const post2 = post1.clone();
      post2.position.z = goalZEnd;
      const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, goalWidth + 0.8, 10), postMat);
      crossbar.rotation.x = Math.PI / 2;
      crossbar.position.set(xPos, postH, goalCenterZ);
      const net = new THREE.Mesh(new THREE.BoxGeometry(depth, postH, goalWidth), netMat);
      net.position.set(xPos + dirX * (depth / 2), postH / 2, goalCenterZ);
      g.add(post1, post2, crossbar, net);
      return g;
    };

    stadium.add(buildGoal(0, -1, TEAM_COLORS[Team.PLAYER].primary));
    stadium.add(buildGoal(100, 1, TEAM_COLORS[Team.OPPONENT].primary));

    // =========================================================================
    // Rolling Storybook Green Hills & Stylized Toybox Pine Trees ringing the pitch apron
    // =========================================================================
    const hillLightMat = this._makeToonMat(0x28b458);
    const hillDeepMat = this._makeToonMat(0x1f9c4b);
    const hillSpecs = [
      { x: -55, z: -20, rx: 46, ry: 18, rz: 38, mat: hillDeepMat },
      { x: -60, z: 120, rx: 50, ry: 20, rz: 42, mat: hillLightMat },
      { x: 50, z: -64, rx: 68, ry: 17, rz: 36, mat: hillLightMat },
      { x: 12, z: -56, rx: 44, ry: 14, rz: 32, mat: hillDeepMat },
      { x: 96, z: -58, rx: 48, ry: 16, rz: 34, mat: hillDeepMat },
      { x: 50, z: 166, rx: 72, ry: 18, rz: 38, mat: hillDeepMat },
      { x: 10, z: 158, rx: 46, ry: 14, rz: 32, mat: hillLightMat },
      { x: 105, z: 160, rx: 48, ry: 16, rz: 34, mat: hillLightMat },
      { x: 164, z: -16, rx: 50, ry: 19, rz: 42, mat: hillLightMat },
      { x: 168, z: 118, rx: 52, ry: 21, rz: 44, mat: hillDeepMat },
    ];
    const hillGeo = new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    for (const h of hillSpecs) {
      const hill = new THREE.Mesh(hillGeo, h.mat);
      hill.scale.set(h.rx, h.ry, h.rz);
      hill.position.set(h.x, -1.5, h.z);
      stadium.add(hill);
    }

    // Stylized Toybox Pine Trees dotted along the far park perimeter (never obstructing camera!)
    const trunkMat = this._makeToonMat(0x7c4a26);
    const pineDarkMat = this._makeToonMat(0x15803d);
    const pineBrightMat = this._makeToonMat(0x22c55e);
    const treePositions = [
      [-18, -14], [18, -16], [82, -16], [118, -14],
      [-22, 16], [-22, 84], [120, 14], [120, 86],
      [-18, 114], [118, 114],
    ];
    for (let i = 0; i < treePositions.length; i += 1) {
      const [tx, tz] = treePositions[i];
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.9, 3.4, 8), trunkMat);
      trunk.position.y = 1.7;
      const tier1 = new THREE.Mesh(new THREE.ConeGeometry(3.2, 5.2, 8), pineDarkMat);
      tier1.position.y = 5.0;
      const tier2 = new THREE.Mesh(new THREE.ConeGeometry(2.4, 4.4, 8), pineBrightMat);
      tier2.position.y = 7.6;
      const tier3 = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.2, 8), pineBrightMat);
      tier3.position.y = 9.8;
      tree.add(trunk, tier1, tier2, tier3);
      const sc = 0.85 + (i % 3) * 0.16;
      tree.scale.setScalar(sc);
      tree.position.set(tx, 0, tz);
      stadium.add(tree);
    }

    // =========================================================================
    // South Landmark: Storybook Neon Blue Mascot Castle (x = -28, z = 50)
    // =========================================================================
    const castle = new THREE.Group();
    castle.name = "mascot_castle";
    const brickTex = this._getCastleBrickTexture();
    const castleStoneMat = brickTex
      ? this._makeToonMat(0xffffff, { map: brickTex })
      : this._makeToonMat(0x2563eb);
    const castleBrightBlueMat = this._makeToonMat(0x00a8ff);
    const castleDeepBlueMat = this._makeToonMat(0x1e3a8a);
    const castleGoldMat = this._makeToonMat(0xffe047);
    const castleRoofMat = this._makeToonMat(0xf59e0b);
    const castleTimberMat = this._makeToonMat(0x6b3e26);
    const castleIronMat = this._makeToonMat(0x1e293b);
    const castleWindowGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const castleTrimStoneMat = this._makeToonMat(0x93c5fd);

    // Beveled stone plinth base
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(19, 2.2, 36), castleDeepBlueMat);
    plinth.position.set(-29, 1.1, 50);
    castle.add(plinth);

    // Main stone curtain wall
    const castleWall = new THREE.Mesh(new THREE.BoxGeometry(14, 15, 30), castleStoneMat);
    castleWall.position.set(-28, 9.2, 50);
    castle.add(castleWall);

    // Parapet cornice trim & 7 crenellated battlements (merlons) across the top of the front wall!
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(15.2, 1.2, 31.2), castleTrimStoneMat);
    cornice.position.set(-28, 17.0, 50);
    castle.add(cornice);
    for (let m = 0; m < 7; m += 1) {
      const mz = 38 + m * 4.0;
      const merlonFront = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.4, 2.2), castleBrightBlueMat);
      merlonFront.position.set(-21.6, 18.8, mz);
      const merlonCap = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.45, 2.5), castleGoldMat);
      merlonCap.position.set(-21.6, 20.1, mz);
      castle.add(merlonFront, merlonCap);
    }

    // Grand Arched Gatehouse, Timber Drawbridge Doors, Iron Straps & Glowing Lantern Sconces!
    const gateFrame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 11.4, 10.6), castleTrimStoneMat);
    gateFrame.position.set(-20.4, 6.9, 50);
    const gateDoor = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9.2, 7.6), castleTimberMat);
    gateDoor.position.set(-19.5, 5.8, 50);
    const gateArch = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 3.8, 1.6, 14, 1, false, 0, Math.PI),
      castleTimberMat
    );
    gateArch.rotation.z = Math.PI / 2;
    gateArch.rotation.y = Math.PI / 2;
    gateArch.position.set(-19.5, 10.2, 50);
    // Iron gate crossbars & center seam
    const gateSeam = new THREE.Mesh(new THREE.BoxGeometry(0.4, 10.8, 0.35), castleIronMat);
    gateSeam.position.set(-18.75, 6.8, 50);
    for (const barY of [4.2, 7.6]) {
      const ironBar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 7.8), castleIronMat);
      ironBar.position.set(-18.75, barY, 50);
      castle.add(ironBar);
    }
    // Wooden drawbridge ramp leading toward the pitch
    const drawbridge = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.65, 8.0), castleTimberMat);
    drawbridge.position.set(-16.2, 0.5, 50);
    drawbridge.rotation.z = -0.06;
    castle.add(gateFrame, gateDoor, gateArch, gateSeam, drawbridge);

    // Glowing golden castle lanterns + hanging heraldic banners flanking the gate!
    for (const side of [-1, 1]) {
      const lanternPole = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.3, 0.3), castleIronMat);
      lanternPole.position.set(-19.2, 9.8, 50 + side * 6.0);
      const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.95), castleWindowGlowMat);
      lantern.position.set(-18.4, 9.0, 50 + side * 6.0);
      const bannerCloth = new THREE.Mesh(new THREE.BoxGeometry(0.35, 8.2, 2.8), castleBrightBlueMat);
      bannerCloth.position.set(-20.6, 11.2, 50 + side * 9.8);
      const bannerStripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 7.4, 0.9), castleGoldMat);
      bannerStripe.position.set(-20.55, 11.2, 50 + side * 9.8);
      const bannerTip = new THREE.Mesh(new THREE.ConeGeometry(1.42, 2.2, 4), castleGoldMat);
      bannerTip.rotation.x = Math.PI;
      bannerTip.rotation.y = Math.PI / 4;
      bannerTip.scale.set(0.25, 1, 1);
      bannerTip.position.set(-20.6, 6.2, 50 + side * 9.8);
      castle.add(lanternPole, lantern, bannerCloth, bannerStripe, bannerTip);
    }

    // Tall Royal Central Keep rising behind the curtain wall + Golden Star Emblem Shield!
    const keepBody = new THREE.Mesh(new THREE.BoxGeometry(12, 27, 14), castleStoneMat);
    keepBody.position.set(-34, 14.5, 50);
    const keepCollar = new THREE.Mesh(new THREE.BoxGeometry(13.4, 1.4, 15.4), castleGoldMat);
    keepCollar.position.set(-34, 28.0, 50);
    const keepRoof = new THREE.Mesh(new THREE.ConeGeometry(10.8, 12.5, 4), castleDeepBlueMat);
    keepRoof.rotation.y = Math.PI / 4;
    keepRoof.position.set(-34, 34.8, 50);
    const keepSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, 4.6, 8), castleGoldMat);
    keepSpire.position.set(-34, 42.6, 50);
    // Glowing rose window & giant golden Mascot Crest on the keep front!
    const roseWindowFrame = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.4, 8, 18), castleGoldMat);
    roseWindowFrame.rotation.y = Math.PI / 2;
    roseWindowFrame.position.set(-27.8, 23.2, 50);
    const roseWindowGlow = new THREE.Mesh(new THREE.CircleGeometry(2.1, 18), castleWindowGlowMat);
    roseWindowGlow.rotation.y = Math.PI / 2;
    roseWindowGlow.position.set(-27.7, 23.2, 50);
    const crestDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.7, 16), castleGoldMat);
    crestDisc.rotation.z = Math.PI / 2;
    crestDisc.position.set(-20.7, 14.6, 50);
    const crestStar = new THREE.Mesh(new THREE.OctahedronGeometry(1.55), castleBrightBlueMat);
    crestStar.scale.set(0.4, 1, 1);
    crestStar.position.set(-20.2, 14.6, 50);
    castle.add(keepBody, keepCollar, keepRoof, keepSpire, roseWindowFrame, roseWindowGlow, crestDisc, crestStar);

    // Animated Castle Flags container (gently waves in ThreeRenderer loop)
    const castleFlagsGroup = new THREE.Group();
    castleFlagsGroup.name = "castle_flags";
    const addCastleFlag = (x, y, z, scale = 1) => {
      const flagPivot = new THREE.Group();
      flagPivot.position.set(x, y, z);
      const cloth = new THREE.Mesh(
        new THREE.ConeGeometry(1.25 * scale, 4.4 * scale, 3),
        castleBrightBlueMat
      );
      cloth.rotation.z = -Math.PI / 2;
      cloth.position.x = 2.1 * scale;
      const trim = new THREE.Mesh(
        new THREE.ConeGeometry(0.65 * scale, 2.8 * scale, 3),
        castleGoldMat
      );
      trim.rotation.z = -Math.PI / 2;
      trim.position.x = 1.6 * scale;
      flagPivot.add(cloth, trim);
      flagPivot.userData.phase = x * 0.2 + z * 0.15;
      castleFlagsGroup.add(flagPivot);
    };
    addCastleFlag(-34, 44.0, 50, 1.35);

    // 4 Corner Turrets (2 grand front towers + 2 slightly taller back flank towers)
    const towerSpecs = [
      { x: -24, z: 34, h: 24, r: 4.3, roofH: 9.5 },
      { x: -24, z: 66, h: 24, r: 4.3, roofH: 9.5 },
      { x: -37, z: 35, h: 28, r: 3.8, roofH: 8.8 },
      { x: -37, z: 65, h: 28, r: 3.8, roofH: 8.8 },
    ];
    for (const t of towerSpecs) {
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(t.r, t.r + 0.5, t.h, 14),
        castleStoneMat
      );
      tower.position.set(t.x, t.h / 2 + 1.0, t.z);
      const crownRing = new THREE.Mesh(
        new THREE.CylinderGeometry(t.r + 0.75, t.r + 0.2, 2.4, 14),
        castleBrightBlueMat
      );
      crownRing.position.set(t.x, t.h + 1.0, t.z);
      const goldBand = new THREE.Mesh(
        new THREE.TorusGeometry(t.r + 0.72, 0.32, 8, 18),
        castleGoldMat
      );
      goldBand.rotation.x = Math.PI / 2;
      goldBand.position.set(t.x, t.h + 2.1, t.z);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(t.r + 1.4, t.roofH, 14),
        castleRoofMat
      );
      roof.position.set(t.x, t.h + 2.2 + t.roofH / 2, t.z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 3.8, 8), castleGoldMat);
      pole.position.set(t.x, t.h + 2.2 + t.roofH + 1.6, t.z);
      // Glowing arched tower window facing the pitch (+X)
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.4, 1.5), castleWindowGlowMat);
      win.position.set(t.x + t.r + 0.05, t.h * 0.68, t.z);
      const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.9, 2.0), castleGoldMat);
      winFrame.position.set(t.x + t.r - 0.05, t.h * 0.68, t.z);
      castle.add(tower, crownRing, goldBand, roof, pole, winFrame, win);
      addCastleFlag(t.x, t.h + 2.2 + t.roofH + 3.0, t.z, 1.0);
    }
    castle.add(castleFlagsGroup);
    stadium.add(castle);

    // =========================================================================
    // North Landmark: Fiery Orange Giant Scoreboard Blimp (x = 128, y = 30, z = 50)
    // =========================================================================
    const blimp = new THREE.Group();
    blimp.name = "scoreboard_blimp";
    blimp.position.set(128, 30, 50);

    const blimpHullTex = this._getBlimpHullTexture();
    const blimpHullMat = blimpHullTex
      ? this._makeToonMat(0xffffff, { map: blimpHullTex })
      : this._makeToonMat(0xff6b1a);
    const blimpOrangeMat = this._makeToonMat(0xff6b1a);
    const blimpGoldMat = this._makeToonMat(0xffe047);
    const blimpDarkMat = this._makeToonMat(0x1e293b);
    const blimpSteelMat = this._makeToonMat(0xe2e8f0);
    const blimpGlassMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    // Sleek striped airship envelope
    const hull = new THREE.Mesh(new THREE.SphereGeometry(12.2, 22, 16), blimpHullMat);
    hull.scale.set(0.78, 0.82, 2.35);
    blimp.add(hull);

    // Nose & Tail metallic caps + mooring spike
    const noseCap = new THREE.Mesh(new THREE.ConeGeometry(2.6, 4.4, 12), blimpGoldMat);
    noseCap.rotation.x = Math.PI / 2;
    noseCap.position.set(0, 0, 29.8);
    const tailCap = new THREE.Mesh(new THREE.ConeGeometry(2.4, 4.0, 12), blimpSteelMat);
    tailCap.rotation.x = -Math.PI / 2;
    tailCap.position.set(0, 0, -29.4);
    blimp.add(noseCap, tailCap);

    // 4-Fin Cruciform Tail Stabilizers (top, bottom, left, right) with golden leading trim!
    const topFin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 8.8, 9.2), blimpOrangeMat);
    topFin.position.set(0, 8.4, -22.2);
    const topFinTrim = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, 9.4), blimpGoldMat);
    topFinTrim.position.set(0, 12.2, -22.2);
    const botFin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7.2, 8.2), blimpOrangeMat);
    botFin.position.set(0, -7.8, -22.2);
    const sideFinL = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.1, 8.4), blimpGoldMat);
    sideFinL.position.set(-8.2, 0, -22.2);
    const sideFinR = sideFinL.clone();
    sideFinR.position.x = 8.2;
    blimp.add(topFin, topFinTrim, botFin, sideFinL, sideFinR);

    // Suspended Observation Gondola + Glowing Cockpit Windows + Support Struts
    const gondola = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.2, 13.5), blimpDarkMat);
    gondola.position.set(0, -11.4, 1.5);
    const gondolaBelly = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.0, 14.0), blimpGoldMat);
    gondolaBelly.position.set(0, -13.4, 1.5);
    const cockpitFront = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.0, 2.2), blimpGlassMat);
    cockpitFront.position.set(0, -10.8, 8.0);
    const cockpitSideL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.8, 9.5), blimpGlassMat);
    cockpitSideL.position.set(-2.65, -10.9, 1.5);
    const cockpitSideR = cockpitSideL.clone();
    cockpitSideR.position.x = 2.65;
    blimp.add(gondola, gondolaBelly, cockpitFront, cockpitSideL, cockpitSideR);

    for (const sx of [-2.1, 2.1]) {
      for (const sz of [-3.2, 6.2]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 3.6, 8), blimpSteelMat);
        strut.position.set(sx, -8.5, sz);
        blimp.add(strut);
      }
    }

    // Twin Engine Nacelles with Animated Spinning 3D Propellers!
    const blimpPropsGroup = new THREE.Group();
    blimpPropsGroup.name = "blimp_propellers";
    for (const side of [-1, 1]) {
      const boom = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.55, 1.2), blimpSteelMat);
      boom.position.set(side * 4.0, -11.4, -2.5);
      const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 3.8, 10), blimpOrangeMat);
      nacelle.rotation.x = Math.PI / 2;
      nacelle.position.set(side * 5.6, -11.4, -2.5);
      blimp.add(boom, nacelle);

      const propHub = new THREE.Group();
      propHub.position.set(side * 5.6, -11.4, -4.6);
      const spinner = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), blimpGoldMat);
      const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.2, 0.16), blimpSteelMat);
      const blade2 = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.55, 0.16), blimpSteelMat);
      propHub.add(spinner, blade1, blade2);
      blimpPropsGroup.add(propHub);
    }
    blimp.add(blimpPropsGroup);

    // LIVE Illuminated Stadium Jumbotron LED Screen facing the pitch (-X)!
    const scoreTex = this._ensureBlimpScoreTexture();
    const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9.4, 21.8), blimpDarkMat);
    screenFrame.position.set(-9.6, -0.4, 0);
    const screenBezel = new THREE.Mesh(new THREE.BoxGeometry(1.5, 10.2, 22.6), blimpGoldMat);
    screenBezel.position.set(-9.3, -0.4, 0);
    const screenFace = new THREE.Mesh(
      new THREE.PlaneGeometry(20.8, 8.6),
      scoreTex
        ? new THREE.MeshBasicMaterial({ map: scoreTex })
        : new THREE.MeshBasicMaterial({ color: 0x0b1120 })
    );
    screenFace.rotation.y = -Math.PI / 2;
    screenFace.position.set(-10.38, -0.4, 0);
    blimp.add(screenBezel, screenFrame, screenFace);

    blimp.userData = { baseY: 30, propellers: blimpPropsGroup };
    stadium.add(blimp);

    return stadium;
  }

  createComicCallout(text, colorHex = "#FFE047") {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = colorHex;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, 76, 20);
    ctx.fill();
    ctx.stroke();

    ctx.font = "900 42px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#0f172a";
    ctx.fillText(text, 128, 50);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(9.5, 3.6, 1);
    return sprite;
  }
}
