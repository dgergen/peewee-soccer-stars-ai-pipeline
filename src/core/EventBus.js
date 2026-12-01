import { EventType } from "./contracts.js";

const VALID_EVENTS = new Set(Object.values(EventType));

/**
 * Canonical EventBus strictly enforcing EventMap contract names.
 * Owner: Sub-Agent 1
 */
export class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this._listeners = new Map();
    /** @type {Set<Function>} */
    this._anyListeners = new Set();
  }

  _assertValidEvent(eventType) {
    if (!VALID_EVENTS.has(eventType)) {
      throw new Error(`EventBus: Unknown non-contract event "${eventType}"`);
    }
  }

  on(eventType, handler) {
    this._assertValidEvent(eventType);
    if (!this._listeners.has(eventType)) {
      this._listeners.set(eventType, new Set());
    }
    this._listeners.get(eventType).add(handler);
    return () => this.off(eventType, handler);
  }

  once(eventType, handler) {
    const off = this.on(eventType, (payload) => {
      off();
      handler(payload);
    });
    return off;
  }

  off(eventType, handler) {
    const set = this._listeners.get(eventType);
    if (set) {
      set.delete(handler);
    }
  }

  onAny(handler) {
    this._anyListeners.add(handler);
    return () => this._anyListeners.delete(handler);
  }

  emit(eventType, payload = {}) {
    this._assertValidEvent(eventType);
    const set = this._listeners.get(eventType);
    if (set) {
      for (const handler of [...set]) {
        handler(payload);
      }
    }
    for (const anyHandler of [...this._anyListeners]) {
      anyHandler(eventType, payload);
    }
  }

  clear() {
    this._listeners.clear();
    this._anyListeners.clear();
  }
}
