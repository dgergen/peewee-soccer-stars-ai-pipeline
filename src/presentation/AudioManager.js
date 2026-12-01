import { EventType, Phase } from "../core/contracts.js";

/**
 * Hybrid AudioManager (Procedural Web Audio Synth + Local Drop-In Audio + COPPA Local-Only TTS).
 * COPPA Guardrail: window.speechSynthesis MUST filter strictly to voice.localService === true ONLY.
 * If no local voice exists, skips TTS cleanly and relies on Coach Subtitle Toast.
 * Owner: Sub-Agent 3 (3D Spatial UI & Child Ergonomics Agent)
 */
export class AudioManager {
  constructor(eventBus, saveManager, options = {}) {
    this.eventBus = eventBus;
    this.saveManager = saveManager;
    this.onSubtitle = options.onSubtitle ?? null;

    this.ctx = null;
    this._unlocked = false;
    this._musicTimer = null;
    this._resolutionMusicTimer = null;
    this._musicMode = "MENU"; // MENU | PLANNING | RESOLUTION
    this._stepIdx = 0;
    this._localAudioManifest = null;
    this._unsubs = [];

    this._bindUnlock();
    this._bindDomainAudioEvents();
    this._loadLocalAudioManifest();
  }

  async _loadLocalAudioManifest() {
    if (typeof fetch === "undefined") return;
    try {
      const resp = await fetch("./assets/audio/manifest.json", { cache: "no-store" });
      const contentType = resp.headers?.get("content-type") || "";
      if (resp.ok && contentType.includes("application/json")) {
        this._localAudioManifest = await resp.json();
      }
    } catch {
      this._localAudioManifest = null;
    }
  }

  _getSettings() {
    return (
      this.saveManager?.getState()?.settings ?? {
        musicVolume: 0.55,
        sfxVolume: 0.85,
        voiceVolume: 0.9,
        muteAll: false,
      }
    );
  }

  _bindUnlock() {
    if (typeof window === "undefined") return;
    const unlock = () => {
      if (this._unlocked) return;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
          if (this.ctx.state === "suspended") {
            this.ctx.resume().catch(() => {});
          }
          this._unlocked = true;
          this.startMusicLoop();
        }
      } catch {
        // Audio unavailable
      }
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
  }

  _bindDomainAudioEvents() {
    this._unsubs.push(
      this.eventBus.on(EventType.PHASE_CHANGED, ({ next }) => {
        if (next === Phase.RESOLUTION_3A_BALL || next === Phase.RESOLUTION_3B_BOTS) {
          this._musicMode = "RESOLUTION";
          clearTimeout(this._resolutionMusicTimer);
          this._resolutionMusicTimer = setTimeout(() => {
            if (this._musicMode === "RESOLUTION") this._musicMode = "PLANNING";
            this._resolutionMusicTimer = null;
          }, 1400);
          if (next === Phase.RESOLUTION_3A_BALL) this.playSFX("whistle");
        } else if (next === Phase.PLANNING) {
          if (!this._resolutionMusicTimer) {
            this._musicMode = "PLANNING";
          }
        } else if (next === Phase.COIN_TOSS) {
          clearTimeout(this._resolutionMusicTimer);
          this._resolutionMusicTimer = null;
          this._musicMode = "MENU";
          this.playSFX("drumroll");
        }
      }),
      this.eventBus.on(EventType.BALL_RELEASED, ({ action }) => {
        this.playSFX(action === "HIGH_KICK" ? "high_kick" : "kick");
      }),
      this.eventBus.on(EventType.BALL_STOLEN, () => this.playSFX("steal")),
      this.eventBus.on(EventType.BOT_MISTAKE_TRIGGERED, () => this.playSFX("whiff")),
      this.eventBus.on(EventType.GOAL_SCORED, () => this.playSFX("goal")),
      this.eventBus.on(EventType.WHISTLE_BLOWN, () => this.playSFX("whistle")),
      this.eventBus.on(EventType.SPIRIT_POINTS_AWARDED, () => this.playSFX("sparkle")),
      this.eventBus.on(EventType.UI_HIGHLIGHT_BOT_FROM_TABLET, () => this.playSFX("beacon")),
      this.eventBus.on(EventType.COACH_TRIGGER, ({ voiceId, subtitle }) => {
        this.playCoachVoice(voiceId, subtitle);
      })
    );
  }

  setMusicMode(mode) {
    this._musicMode = mode;
  }

  startMusicLoop() {
    if (this._musicTimer) return;
    const planningNotes = [261.63, 329.63, 392.0, 329.63, 293.66, 349.23, 440.0, 392.0];
    const resolutionNotes = [392.0, 440.0, 523.25, 587.33, 523.25, 440.0, 523.25, 659.25];
    const menuNotes = [261.63, 293.66, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66];

    this._musicTimer = setInterval(() => {
      const s = this._getSettings();
      if (!this.ctx || s.muteAll || s.musicVolume <= 0.01) return;
      if (this.ctx.state === "suspended") return;

      const scale =
        this._musicMode === "RESOLUTION"
          ? resolutionNotes
          : this._musicMode === "PLANNING"
            ? planningNotes
            : menuNotes;

      const freq = scale[this._stepIdx % scale.length];
      this._stepIdx += 1;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = this._musicMode === "RESOLUTION" ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

      const peak = s.musicVolume * (this._musicMode === "RESOLUTION" ? 0.09 : 0.055);
      gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(peak, this.ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.24);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.26);
    }, 320);
  }

  _tone(freqStart, freqEnd, duration, type = "sine", volScale = 0.2, delay = 0) {
    const s = this._getSettings();
    if (!this.ctx || s.muteAll || s.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    const peak = Math.max(0.001, s.sfxVolume * volScale);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playSFX(name) {
    if (!this.ctx) return;
    switch (name) {
      case "whistle":
        this._tone(2750, 2950, 0.14, "sine", 0.16, 0);
        this._tone(2850, 2650, 0.18, "sine", 0.16, 0.15);
        break;
      case "kick":
        this._tone(180, 65, 0.12, "triangle", 0.3, 0);
        this._tone(320, 480, 0.09, "sine", 0.14, 0.04);
        break;
      case "high_kick":
        this._tone(240, 880, 0.28, "sine", 0.2, 0);
        break;
      case "steal":
        this._tone(620, 210, 0.18, "sawtooth", 0.16, 0);
        this._tone(280, 740, 0.14, "square", 0.12, 0.1);
        break;
      case "whiff":
        this._tone(880, 220, 0.28, "sine", 0.2, 0);
        this._tone(160, 110, 0.12, "triangle", 0.22, 0.28);
        break;
      case "goal":
        this._tone(523.25, 523.25, 0.14, "triangle", 0.24, 0);
        this._tone(659.25, 659.25, 0.14, "triangle", 0.24, 0.13);
        this._tone(783.99, 783.99, 0.16, "triangle", 0.24, 0.26);
        this._tone(1046.5, 1046.5, 0.35, "triangle", 0.28, 0.4);
        break;
      case "sparkle":
        this._tone(880, 1320, 0.15, "sine", 0.18, 0);
        this._tone(1320, 1760, 0.18, "sine", 0.16, 0.1);
        break;
      case "radial_pop":
        this._tone(520, 760, 0.06, "sine", 0.16, 0);
        break;
      case "beacon":
        this._tone(740, 1100, 0.14, "sine", 0.16, 0);
        break;
      case "drumroll":
        for (let i = 0; i < 6; i += 1) {
          this._tone(140, 90, 0.05, "triangle", 0.16, i * 0.07);
        }
        break;
      default:
        this._tone(440, 520, 0.08, "sine", 0.12, 0);
    }
  }

  /**
   * Plays Coach clip (always triggers default-enabled Coach Subtitle Toast).
   * Strictly enforces COPPA Local-Only TTS: voice.localService === true ONLY.
   * Optional spokenText allows reading extended text (e.g., quiz choices) aloud while keeping the toast concise.
   */
  playCoachVoice(voiceId, subtitle, spokenText = null) {
    if (this.onSubtitle && subtitle) {
      this.onSubtitle(subtitle);
    }
    const s = this._getSettings();
    if (s.muteAll || s.voiceVolume <= 0.01) return;

    // 1. Prefer local drop-in audio file in assets/audio/ when listed in local manifest
    const localFile = this._localAudioManifest?.[voiceId];
    if (localFile && typeof Audio !== "undefined") {
      try {
        const clip = new Audio(`./assets/audio/${localFile}`);
        clip.volume = s.voiceVolume;
        clip.play().catch(() => {});
        return;
      } catch {
        // Fall through to local-only SpeechSynthesis
      }
    }

    // 2. Fallback to Local-Only OS SpeechSynthesis (zero cloud TTS calls)
    const toSpeak = spokenText || subtitle;
    if (typeof window !== "undefined" && "speechSynthesis" in window && toSpeak) {
      try {
        const voices = window.speechSynthesis.getVoices() || [];
        const localVoices = voices.filter((v) => v.localService === true);
        if (localVoices.length === 0) {
          // COPPA Guardrail: No local OS voice available -> skip TTS cleanly
          return;
        }
        const preferred =
          localVoices.find((v) => v.lang?.toLowerCase().startsWith("en")) || localVoices[0];
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(toSpeak);
        utter.voice = preferred;
        utter.volume = s.voiceVolume;
        utter.rate = 1.02;
        utter.pitch = 1.05;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore TTS failure cleanly; subtitle toast is already shown
      }
    }
  }

  dispose() {
    if (this._musicTimer) clearInterval(this._musicTimer);
    if (this._resolutionMusicTimer) clearTimeout(this._resolutionMusicTimer);
    for (const unsub of this._unsubs) unsub();
    if (this.ctx && this.ctx.close) {
      this.ctx.close().catch(() => {});
    }
  }
}
