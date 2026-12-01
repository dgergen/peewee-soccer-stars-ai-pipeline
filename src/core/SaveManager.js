import {
  COSMETICS_CATALOG,
  GridDensity,
  SAVE_SCHEMA_VERSION,
  SAVE_STORAGE_KEY,
} from "./contracts.js";

const VALID_DENSITIES = new Set(Object.values(GridDensity));
const CATALOG_BY_ID = new Map(COSMETICS_CATALOG.map((item) => [item.id, item]));
const DEFAULT_EQUIPPED = Object.freeze({
  chassis: "chassis_default",
  trail: "trail_default",
  headgear: "headgear_default",
  cleats: "cleats_default",
  celebrationBall: "ball_default",
});
const DEFAULT_OWNED_IDS = Object.freeze(Object.values(DEFAULT_EQUIPPED));

export function createDefaultSaveState() {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    progression: {
      completedDrills: [],
      completedCampaignMatches: [],
    },
    economy: {
      spiritPoints: 0,
      totalEarned: 0,
    },
    cosmetics: {
      ownedIds: [...DEFAULT_OWNED_IDS],
      equipped: { ...DEFAULT_EQUIPPED },
    },
    settings: {
      musicVolume: 0.55,
      sfxVolume: 0.85,
      voiceVolume: 0.9,
      muteAll: false,
      reducedMotion: false,
      defaultGridDensity: GridDensity.MEDIUM,
    },
  };
}

function clamp01(val, fallback) {
  return typeof val === "number" && Number.isFinite(val)
    ? Math.max(0, Math.min(1, val))
    : fallback;
}

function isSafeCosmeticId(id) {
  return typeof id === "string" && /^[a-z0-9_-]{1,64}$/i.test(id);
}

function sanitizeSaveState(parsed, catalogById = CATALOG_BY_ID) {
  if (!parsed || typeof parsed !== "object" || parsed.schemaVersion !== SAVE_SCHEMA_VERSION) {
    return null;
  }
  const base = createDefaultSaveState();

  if (parsed.progression && typeof parsed.progression === "object") {
    if (Array.isArray(parsed.progression.completedDrills)) {
      base.progression.completedDrills = [
        ...new Set(parsed.progression.completedDrills.filter((x) => typeof x === "string")),
      ];
    }
    if (Array.isArray(parsed.progression.completedCampaignMatches)) {
      base.progression.completedCampaignMatches = [
        ...new Set(
          parsed.progression.completedCampaignMatches.filter(
            (x) => Number.isInteger(x) && x >= 1 && x <= 5
          )
        ),
      ].sort((a, b) => a - b);
    }
  }

  if (parsed.economy && typeof parsed.economy === "object") {
    if (Number.isFinite(parsed.economy.spiritPoints) && parsed.economy.spiritPoints >= 0) {
      base.economy.spiritPoints = Math.floor(parsed.economy.spiritPoints);
    }
    if (Number.isFinite(parsed.economy.totalEarned) && parsed.economy.totalEarned >= 0) {
      base.economy.totalEarned = Math.floor(parsed.economy.totalEarned);
    }
  }

  if (parsed.cosmetics && typeof parsed.cosmetics === "object") {
    const ownedSet = new Set(DEFAULT_OWNED_IDS);
    if (Array.isArray(parsed.cosmetics.ownedIds)) {
      for (const id of parsed.cosmetics.ownedIds) {
        // Audit #11 B3: Preserve valid unknown external/pipeline cosmetic IDs even if pipelineContent.json hasn't loaded yet
        if (catalogById.has(id) || isSafeCosmeticId(id)) {
          ownedSet.add(id);
        }
      }
    }
    base.cosmetics.ownedIds = [...ownedSet];

    if (parsed.cosmetics.equipped && typeof parsed.cosmetics.equipped === "object") {
      for (const category of Object.keys(DEFAULT_EQUIPPED)) {
        const candidateId = parsed.cosmetics.equipped[category];
        if (!ownedSet.has(candidateId)) continue;
        const item = catalogById.get(candidateId);
        if (item) {
          if (item.category === category) {
            base.cosmetics.equipped[category] = candidateId;
          }
        } else if (isSafeCosmeticId(candidateId)) {
          // Unknown external/pipeline cosmetic ID — preserve until catalog loads & verifies category
          base.cosmetics.equipped[category] = candidateId;
        }
      }
    }
  }

  if (parsed.settings && typeof parsed.settings === "object") {
    base.settings.musicVolume = clamp01(parsed.settings.musicVolume, base.settings.musicVolume);
    base.settings.sfxVolume = clamp01(parsed.settings.sfxVolume, base.settings.sfxVolume);
    base.settings.voiceVolume = clamp01(parsed.settings.voiceVolume, base.settings.voiceVolume);
    base.settings.muteAll = Boolean(parsed.settings.muteAll);
    base.settings.reducedMotion = Boolean(parsed.settings.reducedMotion);
    if (VALID_DENSITIES.has(parsed.settings.defaultGridDensity)) {
      base.settings.defaultGridDensity = parsed.settings.defaultGridDensity;
    }
  }

  return base;
}

/**
 * Local-only COPPA-compliant SaveManager.
 * Persists strictly to localStorage under "sportingSpiritSave_v1" with graceful fallback.
 * Owner: Sub-Agent 1
 */
export class SaveManager {
  constructor(options = {}) {
    this._storage = options.storage !== undefined ? options.storage : this._detectStorage();
    this._onToast = typeof options.onToast === "function" ? options.onToast : null;
    this._catalogById = new Map(CATALOG_BY_ID);
    this.sessionOnly = false;
    this.lastNotice = null;
    this.state = this.load();
    this._cleanupHooks = [];
  }

  /**
   * Registers validated runtime cosmetics emitted by the AI Dev Pipeline without mutating core contracts.
   */
  registerExternalCosmetics(items) {
    if (!Array.isArray(items) || items.length === 0) return;
    let added = 0;
    for (const item of items) {
      if (
        item &&
        typeof item.id === "string" &&
        typeof item.category === "string" &&
        Object.prototype.hasOwnProperty.call(DEFAULT_EQUIPPED, item.category) &&
        Number.isInteger(item.cost) &&
        item.cost >= 0 &&
        !this._catalogById.has(item.id)
      ) {
        this._catalogById.set(item.id, item);
        added += 1;
      }
    }
    // Re-validate in-memory equipped categories against the expanded catalog without clobbering unsaved SP
    if (added > 0) {
      const validated = sanitizeSaveState(this.state, this._catalogById);
      if (validated) this.state = validated;
    }
  }

  _detectStorage() {
    try {
      if (typeof globalThis !== "undefined" && globalThis.localStorage) {
        return globalThis.localStorage;
      }
    } catch {
      // Blocked storage
    }
    return null;
  }

  _notify(message) {
    this.lastNotice = message;
    if (this._onToast) {
      this._onToast(message);
    }
  }

  load() {
    if (!this._storage) {
      this.sessionOnly = true;
      this._notify("Playing in session-only mode (browser storage unavailable).");
      return createDefaultSaveState();
    }

    try {
      const raw = this._storage.getItem(SAVE_STORAGE_KEY);
      if (raw == null) {
        const fresh = createDefaultSaveState();
        this._writeRaw(fresh);
        return fresh;
      }
      const parsed = JSON.parse(raw);
      const sanitized = sanitizeSaveState(parsed, this._catalogById);
      if (!sanitized) {
        const fresh = createDefaultSaveState();
        this._writeRaw(fresh);
        this._notify("Save data was updated to a fresh locker room profile!");
        return fresh;
      }
      return sanitized;
    } catch {
      const fresh = createDefaultSaveState();
      const persisted = this._writeRaw(fresh);
      if (!persisted) {
        this.sessionOnly = true;
        this._notify("Storage is locked — progress will be saved for this session only.");
      } else {
        this._notify("Corrupt save detected — reset cleanly to a fresh profile!");
      }
      return fresh;
    }
  }

  _writeRaw(stateObj) {
    if (!this._storage) return false;
    try {
      this._storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(stateObj));
      return true;
    } catch {
      this.sessionOnly = true;
      this._notify("Browser storage blocked — continuing in session-only mode.");
      return false;
    }
  }

  save() {
    return this._writeRaw(this.state);
  }

  getState() {
    return this.state;
  }

  addSpiritPoints(amount) {
    const safeAmount = Math.max(0, Math.floor(amount || 0));
    if (safeAmount <= 0) return this.state.economy.spiritPoints;
    this.state.economy.spiritPoints += safeAmount;
    this.state.economy.totalEarned += safeAmount;
    this.save();
    return this.state.economy.spiritPoints;
  }

  purchaseCosmetic(itemId) {
    const item = this._catalogById.get(itemId);
    if (!item) return { ok: false, reason: "UNKNOWN_ITEM" };
    if (this.state.cosmetics.ownedIds.includes(itemId)) {
      return { ok: false, reason: "ALREADY_OWNED" };
    }
    if (this.state.economy.spiritPoints < item.cost) {
      return { ok: false, reason: "INSUFFICIENT_SP" };
    }
    this.state.economy.spiritPoints -= item.cost;
    this.state.cosmetics.ownedIds.push(itemId);
    this.state.cosmetics.equipped[item.category] = itemId;
    this.save();
    return { ok: true, item, remainingSp: this.state.economy.spiritPoints };
  }

  equipCosmetic(itemId) {
    const item = this._catalogById.get(itemId);
    if (!item) return { ok: false, reason: "UNKNOWN_ITEM" };
    if (!this.state.cosmetics.ownedIds.includes(itemId)) {
      return { ok: false, reason: "NOT_OWNED" };
    }
    this.state.cosmetics.equipped[item.category] = itemId;
    this.save();
    return { ok: true, item };
  }

  completeDrill(drillId) {
    if (typeof drillId === "string" && !this.state.progression.completedDrills.includes(drillId)) {
      this.state.progression.completedDrills.push(drillId);
      this.save();
      return true;
    }
    return false;
  }

  isDrillCompleted(drillId) {
    return this.state.progression.completedDrills.includes(drillId);
  }

  completeCampaignMatch(matchNumber) {
    if (
      Number.isInteger(matchNumber) &&
      matchNumber >= 1 &&
      matchNumber <= 5 &&
      !this.state.progression.completedCampaignMatches.includes(matchNumber)
    ) {
      this.state.progression.completedCampaignMatches.push(matchNumber);
      this.state.progression.completedCampaignMatches.sort((a, b) => a - b);
      this.save();
    }
  }

  isCampaignMatchUnlocked(matchNumber) {
    if (matchNumber <= 1) return true;
    return this.state.progression.completedCampaignMatches.includes(matchNumber - 1);
  }

  updateSettings(partial) {
    if (!partial || typeof partial !== "object") return this.state.settings;
    const s = this.state.settings;
    if ("musicVolume" in partial) s.musicVolume = clamp01(partial.musicVolume, s.musicVolume);
    if ("sfxVolume" in partial) s.sfxVolume = clamp01(partial.sfxVolume, s.sfxVolume);
    if ("voiceVolume" in partial) s.voiceVolume = clamp01(partial.voiceVolume, s.voiceVolume);
    if ("muteAll" in partial) s.muteAll = Boolean(partial.muteAll);
    if ("reducedMotion" in partial) s.reducedMotion = Boolean(partial.reducedMotion);
    if ("defaultGridDensity" in partial && VALID_DENSITIES.has(partial.defaultGridDensity)) {
      s.defaultGridDensity = partial.defaultGridDensity;
    }
    this.save();
    return s;
  }

  bindLifecycleHooks(onAutoPause) {
    if (typeof document === "undefined" || typeof window === "undefined") {
      return () => {};
    }
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        this.save();
        if (typeof onAutoPause === "function") onAutoPause();
      }
    };
    const handlePageHide = () => {
      this.save();
      if (typeof onAutoPause === "function") onAutoPause();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", handlePageHide);
    const cleanup = () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", handlePageHide);
    };
    this._cleanupHooks.push(cleanup);
    return cleanup;
  }

  dispose() {
    for (const fn of this._cleanupHooks) fn();
    this._cleanupHooks = [];
  }
}
