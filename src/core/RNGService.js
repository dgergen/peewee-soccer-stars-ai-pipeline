import { RNGNamespaces } from "./contracts.js";

const VALID_NAMESPACES = new Set(RNGNamespaces);

/**
 * FNV-1a 32-bit hash returning unsigned 32-bit integer.
 */
export function fnv1a32(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministic mulberry32 step returning a uint32.
 */
function mulberry32Next(seed) {
  let t = (seed + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0);
}

/**
 * Salted deterministic PRNG.
 * Owner: Sub-Agent 1
 */
export class RNGService {
  constructor(masterSeed = 42) {
    this.masterSeed = Number.isFinite(masterSeed) ? (masterSeed | 0) : 42;
  }

  setMasterSeed(seed) {
    this.masterSeed = Number.isFinite(seed) ? (seed | 0) : 42;
  }

  _deriveUint32(namespace, half, turn, entityId, attemptIndex = 0) {
    if (!VALID_NAMESPACES.has(namespace)) {
      throw new Error(`RNGService: Unsupported namespace "${namespace}"`);
    }
    const key = `${this.masterSeed}|${namespace}|${half}|${turn}|${entityId}|${attemptIndex}`;
    const hashed = fnv1a32(key);
    return mulberry32Next(hashed);
  }

  /**
   * Deterministic integer in [min, max] inclusive.
   */
  rollInt(min, max, namespace, half, turn, entityId, attemptIndex = 0) {
    if (min > max) {
      throw new Error(`RNGService.rollInt: min (${min}) > max (${max})`);
    }
    if (min === max) return min;
    const span = max - min + 1;
    const raw = this._deriveUint32(namespace, half, turn, entityId, attemptIndex);
    return min + (raw % span);
  }

  /**
   * Deterministic float in [0, 1).
   */
  rollFloat(namespace, half, turn, entityId, attemptIndex = 0) {
    const raw = this._deriveUint32(namespace, half, turn, entityId, attemptIndex);
    return raw / 4294967296;
  }
}
