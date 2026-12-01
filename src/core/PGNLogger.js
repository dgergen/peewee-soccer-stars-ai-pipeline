import { CONTRACT_VERSION, PGN_SCHEMA_VERSION } from "./contracts.js";
import { fnv1a32 } from "./RNGService.js";

/**
 * Canonical sorted-key JSON serializer (integers normalized, keys sorted lexicographically).
 */
export function canonicalStringify(value) {
  if (value === null) return "null";
  const type = typeof value;
  if (type === "boolean") return value ? "true" : "false";
  if (type === "number") {
    if (!Number.isFinite(value)) return "0";
    return String(Math.trunc(value));
  }
  if (type === "string") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(",")}]`;
  }
  if (type === "object") {
    const keys = Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort();
    const entries = keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`);
    return `{${entries.join(",")}}`;
  }
  return "null";
}

export function fnv1a32Hex(str) {
  return fnv1a32(str).toString(16).padStart(8, "0");
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

/**
 * Canonical Portable Game Notation (PGN) Logger & Immutable Replay Snapshot Provider.
 * Owner: Sub-Agent 4 (Telemetry & Balance Critic Agent)
 */
export class PGNLogger {
  constructor(headerConfig = {}) {
    this.header = {
      contractsVersion: CONTRACT_VERSION,
      pgnSchemaVersion: PGN_SCHEMA_VERSION,
      gridDensity: headerConfig.gridDensity ?? "MEDIUM",
      difficulty: headerConfig.difficulty ?? "ROOKIE",
      masterSeed: Number.isFinite(headerConfig.masterSeed) ? Math.trunc(headerConfig.masterSeed) : 42,
    };
    /** @type {Array<import("./types.d.ts").PGNRecord>} */
    this.records = [];
    this._currentTurnEvents = [];
    this._unsubscribe = null;
  }

  reset(headerConfig = {}) {
    this.header = {
      contractsVersion: CONTRACT_VERSION,
      pgnSchemaVersion: PGN_SCHEMA_VERSION,
      gridDensity: headerConfig.gridDensity ?? this.header.gridDensity,
      difficulty: headerConfig.difficulty ?? this.header.difficulty,
      masterSeed: Number.isFinite(headerConfig.masterSeed)
        ? Math.trunc(headerConfig.masterSeed)
        : this.header.masterSeed,
    };
    this.records = [];
    this._currentTurnEvents = [];
  }

  attachToBus(eventBus) {
    this.detachFromBus();
    this._unsubscribe = eventBus.onAny((type, payload) => {
      if (type.startsWith("UI_")) return;
      this._currentTurnEvents.push({
        type,
        payload: deepClone(payload),
      });
    });
  }

  detachFromBus() {
    if (this._unsubscribe) {
      this._unsubscribe();
      this._unsubscribe = null;
    }
  }

  beginTurnCapture() {
    // Preserve between-turn domain events (e.g. set-piece repositioning, quiz awards) until recordTurn flushes
  }

  recordTurn(gameState, committedActions = [], explicitEvents = null) {
    const events = explicitEvents ? deepClone(explicitEvents) : deepClone(this._currentTurnEvents);
    const sortedBots = [...gameState.bots]
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map((bot) => ({
        id: bot.id,
        team: bot.team,
        role: bot.role,
        pos: { x: Math.trunc(bot.pos.x), y: Math.trunc(bot.pos.y) },
      }));

    const sortedActions = [...committedActions]
      .sort((a, b) => (a.botId < b.botId ? -1 : a.botId > b.botId ? 1 : 0))
      .map((act) => ({
        botId: act.botId,
        action: act.action,
        target: { x: Math.trunc(act.target.x), y: Math.trunc(act.target.y) },
        isExplicitPlayerInput: Boolean(act.isExplicitPlayerInput),
      }));

    const record = {
      turn: Math.trunc(gameState.turn),
      half: gameState.half,
      committedActions: sortedActions,
      events,
      snapshotAfter: {
        ball: {
          pos: { x: Math.trunc(gameState.ball.pos.x), y: Math.trunc(gameState.ball.pos.y) },
          altitude: gameState.ball.altitude === 1 ? 1 : 0,
          ownerBotId: gameState.ball.ownerBotId ?? null,
        },
        bots: sortedBots,
        score: {
          player: Math.trunc(gameState.score.player),
          opponent: Math.trunc(gameState.score.opponent),
        },
      },
    };

    this.records.push(record);
    this._currentTurnEvents = [];
    return deepClone(record);
  }

  getRecordCount() {
    return this.records.length;
  }

  /**
   * Returns a deeply cloned, immutable PreviewState for CoachTabletHUD scrubbing.
   * Never mutates live GameState.
   */
  getPreviewState(recordIndex) {
    if (recordIndex < 0 || recordIndex >= this.records.length) {
      return null;
    }
    const rec = this.records[recordIndex];
    return Object.freeze({
      recordIndex,
      totalRecords: this.records.length,
      turn: rec.turn,
      half: rec.half,
      committedActions: deepClone(rec.committedActions),
      events: deepClone(rec.events),
      ball: deepClone(rec.snapshotAfter.ball),
      bots: deepClone(rec.snapshotAfter.bots),
      score: deepClone(rec.snapshotAfter.score),
    });
  }

  /**
   * Produces canonical PGNFile with deterministic FNV-1a 32-bit hex hash.
   */
  getPGNFile() {
    const payload = {
      header: deepClone(this.header),
      records: deepClone(this.records),
    };
    const canonical = canonicalStringify(payload);
    const hash = fnv1a32Hex(canonical);
    return {
      header: payload.header,
      records: payload.records,
      hash,
    };
  }

  serializeCanonical() {
    const file = this.getPGNFile();
    return canonicalStringify(file);
  }
}
