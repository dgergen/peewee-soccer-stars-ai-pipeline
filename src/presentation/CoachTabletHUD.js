import { CameraMode, EventType, Phase, Team } from "../core/contracts.js";
import { getBuildOutLineX, getGoalieBox } from "../core/RuleQueries.js";

/**
 * Map-Style Pop-Up Coach's Tablet HUD & PGN Replay Scrubber.
 * - Dual Activation: Toggle button (Tab/M) + Minecraft-map downward tilt in FPS PLANNING
 *   (pitch < -25 deg held 200ms raises; pitch > -12 deg held 200ms lowers; disabled during radial/targeting).
 * - Map-Peek Highlighting: clicking bot emits UI_HIGHLIGHT_BOT_FROM_TABLET without moving camera.
 * - Replay Scrubber: renders immutable PreviewState from PGNLogger (never mutates GameState).
 * - Auto-lowers & locks inputs during RESOLUTION_3A_BALL and RESOLUTION_3B_BOTS.
 * Owner: Sub-Agent 3 (3D Spatial UI & Child Ergonomics Agent)
 */
export class CoachTabletHUD {
  constructor(eventBus, pgnLogger, containerEl = null) {
    this.eventBus = eventBus;
    this.pgnLogger = pgnLogger;
    this.containerEl = containerEl;

    this.isOpen = false;
    this.isLocked = false;
    this._visualLockTimer = null;
    this.radialMenuOpen = false;
    this.targetingActive = false;

    // Tilt hysteresis timers (ms)
    this._tiltDownHeldMs = 0;
    this._tiltUpHeldMs = 0;
    this._openedByTilt = false;
    this._tiltDismissed = false; // Prevents instant re-open when closed via X / Escape while FPS camera stays tilted down

    // Replay scrubbing index (null = LIVE view)
    this.replayIndex = null;
    this._gameState = null;

    this._unsubs = [
      this.eventBus.on(EventType.PHASE_CHANGED, ({ next }) => {
        const resolution =
          next === Phase.RESOLUTION_3A_BALL || next === Phase.RESOLUTION_3B_BOTS;
        if (resolution) {
          this.isLocked = true;
          this.isOpen = false;
          this.replayIndex = null;
          this._tiltDownHeldMs = 0;
          this._tiltUpHeldMs = 0;
          this.render();
        } else {
          if (!this._visualLockTimer) this.isLocked = false;
          if (next === Phase.PLANNING) {
            this.replayIndex = null;
          }
          this.render();
        }
      }),
    ];
  }

  setGameState(gameState) {
    this._gameState = gameState;
    if (gameState) {
      const resolution =
        gameState.phase === Phase.RESOLUTION_3A_BALL ||
        gameState.phase === Phase.RESOLUTION_3B_BOTS;
      this.isLocked = resolution || Boolean(this._visualLockTimer);
      if (resolution && this.isOpen) {
        this.isOpen = false;
      }
    }
    this.render();
  }

  setInteractionLocks({ radialMenuOpen = false, targetingActive = false } = {}) {
    this.radialMenuOpen = Boolean(radialMenuOpen);
    this.targetingActive = Boolean(targetingActive);
  }

  toggle() {
    if (this.isLocked) return false;
    this.isOpen = !this.isOpen;
    this._openedByTilt = false;
    this._tiltDownHeldMs = 0;
    this._tiltUpHeldMs = 0;
    if (!this.isOpen) {
      this._tiltDismissed = true;
      this.replayIndex = null;
    } else {
      this._tiltDismissed = false;
    }
    this.render();
    return this.isOpen;
  }

  /**
   * Keeps the tablet lowered & locked in the browser across the visual resolution glide window.
   */
  triggerVisualResolutionLock(durationMs = 550) {
    this.isLocked = true;
    this.isOpen = false;
    this.replayIndex = null;
    this._tiltDownHeldMs = 0;
    this._tiltUpHeldMs = 0;
    this.render();
    clearTimeout(this._visualLockTimer);
    this._visualLockTimer = setTimeout(() => {
      this._visualLockTimer = null;
      if (
        this._gameState &&
        this._gameState.phase !== Phase.RESOLUTION_3A_BALL &&
        this._gameState.phase !== Phase.RESOLUTION_3B_BOTS
      ) {
        if (!this._visualLockTimer) this.isLocked = false;
        this.render();
      }
    }, durationMs);
  }

  close() {
    this.isOpen = false;
    this._openedByTilt = false;
    this._tiltDownHeldMs = 0;
    this._tiltUpHeldMs = 0;
    this._tiltDismissed = true;
    this.replayIndex = null;
    this.render();
  }

  /**
   * Minecraft-map tilt-to-peek hysteresis update (called every frame or directly in unit tests).
   * @param {number} pitchDeg - Camera pitch in degrees (negative = looking down)
   * @param {number} dtMs - Elapsed milliseconds since last sample
   * @param {import("../core/types.d.ts").GameState} gameState
   */
  updateTilt(pitchDeg, dtMs, gameState = this._gameState) {
    if (!gameState) return this.isOpen;
    this._gameState = gameState;

    const isResolution =
      gameState.phase === Phase.RESOLUTION_3A_BALL ||
      gameState.phase === Phase.RESOLUTION_3B_BOTS;

    if (isResolution) {
      this.isLocked = true;
      this.isOpen = false;
      this._tiltDownHeldMs = 0;
      this._tiltUpHeldMs = 0;
      this.render();
      return false;
    }

    if (!this._visualLockTimer) this.isLocked = false;

    const canTilt =
      !this.isLocked &&
      gameState.cameraMode === CameraMode.FIRST_PERSON &&
      gameState.phase === Phase.PLANNING &&
      !this.radialMenuOpen &&
      !this.targetingActive;

    if (!canTilt) {
      this._tiltDownHeldMs = 0;
      this._tiltUpHeldMs = 0;
      return this.isOpen;
    }

    if (pitchDeg < -25) {
      if (this._tiltDismissed) {
        // Stay closed until the player tilts back up (> -12 deg) so X / Escape never snaps back open!
        this._tiltDownHeldMs = 0;
        this._tiltUpHeldMs = 0;
        return this.isOpen;
      }
      this._tiltDownHeldMs += dtMs;
      this._tiltUpHeldMs = 0;
      if (!this.isOpen && this._tiltDownHeldMs >= 200) {
        this.isOpen = true;
        this._openedByTilt = true;
        this.render();
      }
    } else if (pitchDeg > -12) {
      this._tiltDismissed = false;
      this._tiltUpHeldMs += dtMs;
      this._tiltDownHeldMs = 0;
      if (this.isOpen && this._openedByTilt && this._tiltUpHeldMs >= 200) {
        this.isOpen = false;
        this._openedByTilt = false;
        this.replayIndex = null;
        this.render();
      }
    } else {
      // Hysteresis deadzone (-25 .. -12 deg) prevents flicker
      this._tiltDownHeldMs = 0;
      this._tiltUpHeldMs = 0;
    }

    return this.isOpen;
  }

  /**
   * Clicking/tapping a bot icon on the Coach's Tablet emits UI_HIGHLIGHT_BOT_FROM_TABLET
   * without moving the camera.
   */
  selectBotToHighlight(botId) {
    if (this.isLocked) return false;
    this.eventBus.emit(EventType.UI_HIGHLIGHT_BOT_FROM_TABLET, { botId });
    this.render();
    return true;
  }

  /**
   * Non-mutating PGN Replay Scrubbing (step = -1 for back, +1 for forward).
   */
  scrubReplay(step) {
    if (this.isLocked || !this.pgnLogger) return null;
    const count = this.pgnLogger.getRecordCount();
    if (count === 0) return null;

    if (this.replayIndex === null) {
      this.replayIndex = step < 0 ? count - 1 : count - 1;
    } else {
      const next = this.replayIndex + step;
      if (next >= count) {
        this.replayIndex = null; // Back to LIVE
      } else {
        this.replayIndex = Math.max(0, next);
      }
    }
    this.render();
    return this.getActiveDisplaySnapshot();
  }

  getActiveDisplaySnapshot() {
    if (this.replayIndex !== null && this.pgnLogger) {
      return this.pgnLogger.getPreviewState(this.replayIndex);
    }
    if (!this._gameState) return null;
    return {
      isLive: true,
      turn: this._gameState.turn,
      half: this._gameState.half,
      ball: this._gameState.ball,
      bots: this._gameState.bots,
      score: this._gameState.score,
      committedActions: [],
    };
  }

  render() {
    if (!this.containerEl) return;
    if (!this.isOpen || !this._gameState) {
      this.containerEl.classList.add("hidden");
      return;
    }

    this.containerEl.classList.remove("hidden");
    const snap = this.getActiveDisplaySnapshot();
    const grid = this._gameState.grid;
    const isLive = this.replayIndex === null;
    const totalRecords = this.pgnLogger ? this.pgnLogger.getRecordCount() : 0;

    const statusText = isLive
      ? `LIVE • Turn ${this._gameState.turn} (${this._gameState.turnsLeft} left)`
      : `REPLAY • Turn ${snap.turn} (Half ${snap.half}) [${this.replayIndex + 1}/${totalRecords}]`;

    // Build interactive 2D Chalkboard SVG pitch (1.3x child-scaled, max 70% viewport)
    const svgW = 560;
    const svgH = 340;
    const cellW = svgW / grid.cols;
    const cellH = svgH / grid.rows;

    let botNodesHtml = "";
    for (const bot of snap.bots) {
      const cx = (bot.pos.x + 0.5) * cellW;
      const cy = (bot.pos.y + 0.5) * cellH;
      const isPlayer = bot.team === Team.PLAYER;
      const fill = isPlayer ? "#00A8FF" : "#FF6B1A";
      const isHighlighted = this._gameState.highlightedBotId === bot.id;
      const stroke = isHighlighted ? "#FFE047" : "#ffffff";
      const strokeW = isHighlighted ? 4.5 : 2.5;
      const label = bot.id.split("_")[1] || bot.id;

      botNodesHtml += `
        <g class="tablet-bot-node" data-bot-id="${bot.id}" style="cursor:pointer">
          <circle cx="${cx}" cy="${cy}" r="${Math.max(12, Math.min(18, cellW * 0.36))}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" />
          <text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800">${label}</text>
        </g>
      `;
    }

    // Offset ball marker slightly in front of carrier so it never covers the carrier's role label (Audit #5)
    let bx = (snap.ball.pos.x + 0.5) * cellW;
    const by = (snap.ball.pos.y + 0.5) * cellH;
    if (snap.ball.ownerBotId) {
      const owner = snap.bots.find((b) => b.id === snap.ball.ownerBotId);
      if (owner) {
        bx = Math.max(9, Math.min(svgW - 9, bx + (owner.team === Team.PLAYER ? 15 : -15)));
      }
    }

    // Exact aligned 3x3 Penalty Area (= Goalie Box), 1-cell Goal Area, and real Build-Out Lines
    const pBox = getGoalieBox(grid, Team.PLAYER);
    const boxY = pBox.yMin * cellH;
    const boxH = (pBox.yMax - pBox.yMin + 1) * cellH;
    const boxW = 3 * cellW;
    const gaY = boxY + cellH * 0.4;
    const gaH = boxH - cellH * 0.8;
    const southBuildX = getBuildOutLineX(grid, Team.PLAYER) * cellW;
    const northBuildX = getBuildOutLineX(grid, Team.OPPONENT) * cellW;

    // Replay arrows when viewing a PGN record
    let arrowHtml = "";
    if (!isLive && Array.isArray(snap.committedActions)) {
      for (const act of snap.committedActions) {
        const b = snap.bots.find((x) => x.id === act.botId);
        if (!b || act.action === "WAIT" || act.action === "BLOCK") continue;
        const tx = Math.max(0, Math.min(grid.cols - 1, act.target.x));
        const ty = Math.max(0, Math.min(grid.rows - 1, act.target.y));
        const x1 = (b.pos.x + 0.5) * cellW;
        const y1 = (b.pos.y + 0.5) * cellH;
        const x2 = (tx + 0.5) * cellW;
        const y2 = (ty + 0.5) * cellH;
        arrowHtml += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#FFE047" stroke-width="3" stroke-dasharray="5,4" />`;
      }
    }

    this.containerEl.innerHTML = `
      <div class="tablet-frame">
        <div class="tablet-header">
          <span class="tablet-title">📋 COACH'S TABLET</span>
          <span class="tablet-status">${statusText}</span>
          <button id="tablet-close-btn" class="btn-icon" type="button" aria-label="Close Tablet">✖</button>
        </div>
        <div class="tablet-pitch-wrap">
          <svg viewBox="0 0 ${svgW} ${svgH}" class="tablet-svg" role="img" aria-label="Top-Down Pitch Map">
            <rect x="0" y="0" width="${svgW}" height="${svgH}" rx="12" fill="#1e8e44" stroke="#ffffff" stroke-width="4" />
            <!-- Penalty Areas (aligned 1:1 to 3x3 Goalie Boxes) & Nested Goal Areas (6-yard) -->
            <rect x="0" y="${boxY}" width="${boxW}" height="${boxH}" fill="rgba(0,168,255,0.12)" stroke="#ffffff" stroke-width="2.4" />
            <rect x="0" y="${gaY}" width="${cellW}" height="${gaH}" fill="none" stroke="rgba(255,255,255,0.8)" stroke-width="1.6" />
            <rect x="${svgW - boxW}" y="${boxY}" width="${boxW}" height="${boxH}" fill="rgba(255,107,26,0.12)" stroke="#ffffff" stroke-width="2.4" />
            <rect x="${svgW - cellW}" y="${gaY}" width="${cellW}" height="${gaH}" fill="none" stroke="rgba(255,255,255,0.8)" stroke-width="1.6" />
            <!-- Exact Grid-Aligned Dashed Yellow Build-Out Lines & Solid White Halfway Line -->
            <line x1="${southBuildX}" y1="0" x2="${southBuildX}" y2="${svgH}" stroke="#fef08a" stroke-width="2.5" stroke-dasharray="7,6" />
            <line x1="${northBuildX}" y1="0" x2="${northBuildX}" y2="${svgH}" stroke="#fef08a" stroke-width="2.5" stroke-dasharray="7,6" />
            <line x1="${svgW / 2}" y1="0" x2="${svgW / 2}" y2="${svgH}" stroke="#ffffff" stroke-width="2.6" />
            <circle cx="${svgW / 2}" cy="${svgH / 2}" r="42" fill="none" stroke="rgba(255,255,255,0.8)" stroke-width="2.5" />
            <circle cx="${svgW / 2}" cy="${svgH / 2}" r="4" fill="#ffffff" />
            <rect x="0" y="${boxY}" width="8" height="${boxH}" fill="#00A8FF" />
            <rect x="${svgW - 8}" y="${boxY}" width="8" height="${boxH}" fill="#FF6B1A" />
            ${arrowHtml}
            ${botNodesHtml}
            <circle cx="${bx}" cy="${by}" r="7.5" fill="#ffffff" stroke="#0f172a" stroke-width="2.5" />
          </svg>
        </div>
        <div class="tablet-footer">
          <div class="tablet-hint">Tap any bot to light up its 3D Beacon!</div>
          <div class="tablet-scrubber">
            <button id="tablet-scrub-back" class="btn-scrub" type="button" ${totalRecords === 0 ? "disabled" : ""} aria-label="Previous Turn">⏪</button>
            <button id="tablet-scrub-live" class="btn-chunky btn-blue" type="button">${isLive ? "LIVE" : "GO LIVE"}</button>
            <button id="tablet-scrub-fwd" class="btn-scrub" type="button" ${isLive ? "disabled" : ""} aria-label="Next Turn">⏩</button>
          </div>
        </div>
      </div>
    `;

    this.containerEl.querySelector("#tablet-close-btn")?.addEventListener("click", () => this.close());
    this.containerEl.onclick = (e) => {
      if (e.target === this.containerEl) this.close();
    };
    this.containerEl.querySelector("#tablet-scrub-back")?.addEventListener("click", () => this.scrubReplay(-1));
    this.containerEl.querySelector("#tablet-scrub-fwd")?.addEventListener("click", () => this.scrubReplay(1));
    this.containerEl.querySelector("#tablet-scrub-live")?.addEventListener("click", () => {
      this.replayIndex = null;
      this.render();
    });

    this.containerEl.querySelectorAll(".tablet-bot-node").forEach((node) => {
      node.addEventListener("click", () => {
        const botId = node.getAttribute("data-bot-id");
        this.selectBotToHighlight(botId);
      });
    });
  }

  dispose() {
    clearTimeout(this._visualLockTimer);
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
  }
}
