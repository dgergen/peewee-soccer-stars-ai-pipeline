import { Action, CameraMode, EventType, Phase, Team } from "../core/contracts.js";
import {
  chebyshevDist,
  computeBallRangeCells,
  getGoalRowBounds,
  getValidActionsForBot,
  isCellLegalDuringSetPiece,
  isInBounds,
  isInGoalieBox,
  validateBallActionTarget,
} from "../core/RuleQueries.js";

/**
 * Dynamic Multi-Wedge Radial Menu (3-6 context-valid icon-first wedges, >= 52px hit zones, zero sub-menus).
 * Owner: Sub-Agent 3 (3D Spatial UI & Child Ergonomics Agent)
 */

const ACTION_META = {
  [Action.MOVE]: { label: "MOVE", icon: "🏃", color: "#22C55E", needsTarget: true },
  [Action.PASS]: { label: "PASS", icon: "🎯", color: "#00A8FF", needsTarget: true },
  [Action.SHOOT]: { label: "SHOOT", icon: "🔥", color: "#EF4444", needsTarget: true },
  [Action.HIGH_KICK]: { label: "HIGH", icon: "🌈", color: "#A855F7", needsTarget: true },
  [Action.THROW_IN]: { label: "THROW", icon: "🙌", color: "#06B6D4", needsTarget: true },
  [Action.INTERCEPT]: { label: "CLAIM", icon: "🧲", color: "#EAB308", needsTarget: true },
  [Action.STEAL]: { label: "STEAL", icon: "⚡", color: "#F97316", needsTarget: false },
  [Action.BLOCK]: { label: "BLOCK", icon: "🧤", color: "#3B82F6", needsTarget: false },
  [Action.WAIT]: { label: "WAIT", icon: "⏸️", color: "#64748B", needsTarget: false },
};

const GRID_COMPASS_RING = [
  { dx: 1, dy: 0 },   // 0: +X (default forward toward Orange Goal)
  { dx: 1, dy: 1 },   // 1: +X, +Z (forward-right)
  { dx: 0, dy: 1 },   // 2: +Z (right)
  { dx: -1, dy: 1 },  // 3: -X, +Z (back-right)
  { dx: -1, dy: 0 },  // 4: -X (back toward Blue Goal)
  { dx: -1, dy: -1 }, // 5: -X, -Z (back-left)
  { dx: 0, dy: -1 },  // 6: -Z (left)
  { dx: 1, dy: -1 },  // 7: +X, -Z (forward-left)
];

// 3x3 screen grid order: [NW, N, NE, W, CENTER, E, SW, S, SE] -> ring offsets relative to baseIdx (forward)
const COMPASS_SLOTS = [
  { ringOffset: 7, arrow: "↖", label: "Fwd-Left" },
  { ringOffset: 0, arrow: "↑", label: "Forward" },
  { ringOffset: 1, arrow: "↗", label: "Fwd-Right" },
  { ringOffset: 6, arrow: "←", label: "Left" },
  { ringOffset: null, arrow: "✖", label: "Cancel" },
  { ringOffset: 2, arrow: "→", label: "Right" },
  { ringOffset: 5, arrow: "↙", label: "Back-Left" },
  { ringOffset: 4, arrow: "↓", label: "Back" },
  { ringOffset: 3, arrow: "↘", label: "Back-Right" },
];

export class RadialMenu {
  constructor(rootEl, eventBus, options = {}) {
    this.rootEl = rootEl;
    this.eventBus = eventBus;
    this.onStateChange = options.onStateChange ?? null;
    this.onRequestTargeting = options.onRequestTargeting ?? null;
    this.onSound = options.onSound ?? null;
    this.getFpsYaw = options.getFpsYaw ?? (() => 0);

    this.isOpen = false;
    this.activeBotId = null;
    this.targetingAction = null;
    this._gameState = null;

    this._unsubs = [
      this.eventBus.on(EventType.PHASE_CHANGED, ({ next }) => {
        if (next !== Phase.PLANNING) {
          this.close();
        }
      }),
    ];
  }

  openForBot(gameState, botId, screenPos = { x: 480, y: 270 }) {
    if (!gameState || gameState.phase !== Phase.PLANNING) return;
    const bot = gameState.bots.find((b) => b.id === botId);
    if (!bot || bot.team !== Team.PLAYER) return;

    this._gameState = gameState;
    this.activeBotId = bot.id;
    this.targetingAction = null;
    this.isOpen = true;
    if (this.onRequestTargeting) this.onRequestTargeting([], null, []);
    if (this.onSound) this.onSound("radial_pop");

    const actions = getValidActionsForBot(gameState, bot).slice(0, 6);
    this._renderWedges(bot, actions, screenPos);
    this._notifyState();
  }

  close() {
    this.isOpen = false;
    this.activeBotId = null;
    this.targetingAction = null;
    if (this.rootEl) {
      this.rootEl.classList.remove("fps-pad-mode");
      this.rootEl.classList.add("hidden");
      this.rootEl.innerHTML = "";
    }
    if (this.onRequestTargeting) this.onRequestTargeting([], null, []);
    this._notifyState();
  }

  _notifyState() {
    if (this.onStateChange) {
      this.onStateChange({
        radialMenuOpen: this.isOpen,
        targetingActive: this.targetingAction !== null,
      });
    }
  }

  _renderWedges(bot, actions, screenPos) {
    if (!this.rootEl) return;
    const rawX = screenPos?.x ?? screenPos?.clientX;
    const rawY = screenPos?.y ?? screenPos?.clientY;
    const safeX = Number.isFinite(rawX) ? rawX : window.innerWidth / 2;
    const safeY = Number.isFinite(rawY) ? rawY : window.innerHeight / 2;
    const cx = Math.max(125, Math.min(window.innerWidth - 125, safeX));
    const cy = Math.max(135, Math.min(window.innerHeight - 135, safeY));
    const radius = 84;

    this.rootEl.classList.remove("fps-pad-mode");
    this.rootEl.classList.remove("hidden");
    this.rootEl.innerHTML = `
      <div class="radial-backdrop"></div>
      <div class="radial-ring" style="left:${cx}px;top:${cy}px">
        <div class="radial-center-badge">${bot.id.split("_")[1]}</div>
        ${actions
          .map((act, idx) => {
            const meta = ACTION_META[act] || { label: act, icon: "⚽", color: "#00A8FF" };
            const angle = (idx / actions.length) * Math.PI * 2 - Math.PI / 2;
            const wx = Math.cos(angle) * radius;
            const wy = Math.sin(angle) * radius;
            return `
              <button class="radial-wedge" data-action="${act}" type="button"
                style="transform:translate(${wx.toFixed(1)}px,${wy.toFixed(1)}px);background:${meta.color}">
                <span class="wedge-icon" aria-hidden="true">${meta.icon}</span>
                <span class="wedge-label">${meta.label}</span>
              </button>
            `;
          })
          .join("")}
      </div>
    `;

    this.rootEl.querySelector(".radial-backdrop")?.addEventListener("click", () => this.close());
    this.rootEl.querySelectorAll(".radial-wedge").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.getAttribute("data-action");
        this._handleActionChoice(bot, act);
      });
    });
  }

  _handleActionChoice(bot, action) {
    const meta = ACTION_META[action];
    if (!meta?.needsTarget) {
      const target = action === Action.STEAL ? this._gameState.ball.pos : bot.pos;
      this.eventBus.emit(EventType.UI_QUEUE_ACTION, {
        action: {
          botId: bot.id,
          action,
          target: { x: target.x, y: target.y },
          isExplicitPlayerInput: true,
        },
      });
      this.close();
      return;
    }

    // Enter target selection mode on the 3D pitch
    this.targetingAction = action;
    this.isOpen = false;
    const validCells = this.computeValidTargetCells(this._gameState, bot, action);
    const blockedCells = this.computeBlockedMoveCells(this._gameState, bot, action);

    // Audit #10 N4: In First-Person mode, neighboring MOVE / CLAIM squares beside or behind the inhabited bot
    // sit off-screen below eye level -> show a chunky 8-way camera-relative directional compass pad!
    const needsFpsCompassPad =
      this._gameState.cameraMode === CameraMode.FIRST_PERSON &&
      bot.id === this._gameState.viewpointBotId &&
      (action === Action.MOVE || action === Action.INTERCEPT);

    if (this.rootEl) {
      if (needsFpsCompassPad) {
        this._renderFpsDirectionPad(this._gameState, bot, action, validCells);
      } else {
        this.rootEl.classList.remove("fps-pad-mode");
        this.rootEl.classList.add("hidden");
        this.rootEl.innerHTML = "";
      }
    }
    if (this.onRequestTargeting) this.onRequestTargeting(validCells, action, blockedCells);
    this._notifyState();
  }

  _renderFpsDirectionPad(gameState, bot, action, validCells) {
    if (!this.rootEl) return;
    const yaw = Number.isFinite(this.getFpsYaw()) ? this.getFpsYaw() : 0;
    const baseIdx = ((Math.round(yaw / (Math.PI / 4)) % 8) + 8) % 8;
    const isClaim = action === Action.INTERCEPT;
    const actionLabel = isClaim ? "🧲 CLAIM STEP" : "🏃 STEP DIRECTION";
    const validSet = new Set(validCells.map((c) => `${c.x},${c.y}`));
    const canStayClaim = isClaim && validSet.has(`${bot.pos.x},${bot.pos.y}`);

    const cellsHtml = COMPASS_SLOTS.map((slot) => {
      if (slot.ringOffset === null) {
        if (canStayClaim) {
          return `<button class="fps-dir-btn fps-dir-center fps-dir-claim" data-x="${bot.pos.x}" data-y="${bot.pos.y}" title="Claim right here" type="button"><span class="fps-dir-arrow">🧲</span><span class="fps-dir-badge">HERE</span></button>`;
        }
        return `<button class="fps-dir-btn fps-dir-cancel" data-cancel="1" title="Cancel" type="button"><span class="fps-dir-arrow">✖</span></button>`;
      }

      const vec = GRID_COMPASS_RING[(baseIdx + slot.ringOffset) % 8];
      const tx = bot.pos.x + vec.dx;
      const ty = bot.pos.y + vec.dy;
      const isLegal = validSet.has(`${tx},${ty}`);

      let badge = "";
      if (isLegal) {
        const hasLooseBall =
          !gameState.ball.isPossessed &&
          !gameState.ball.inFlight &&
          gameState.ball.pos.x === tx &&
          gameState.ball.pos.y === ty;
        const occ = gameState.bots.find((b) => b.id !== bot.id && b.pos.x === tx && b.pos.y === ty);
        if (hasLooseBall) badge = "⚽";
        else if (occ) badge = occ.team === Team.PLAYER ? "🔵" : "🟠";
      }

      const kindClass = isClaim ? "fps-dir-claim" : "fps-dir-move";
      return `<button class="fps-dir-btn ${kindClass}" data-x="${tx}" data-y="${ty}" ${
        isLegal ? "" : "disabled"
      } title="${slot.label}" type="button"><span class="fps-dir-arrow">${slot.arrow}</span>${
        badge ? `<span class="fps-dir-badge" aria-hidden="true">${badge}</span>` : ""
      }</button>`;
    }).join("");

    this.rootEl.classList.add("fps-pad-mode");
    this.rootEl.classList.remove("hidden");
    this.rootEl.innerHTML = `
      <div class="fps-move-pad" role="group" aria-label="${actionLabel}">
        <div class="fps-move-pad-title">${actionLabel}</div>
        <div class="fps-move-grid">${cellsHtml}</div>
        ${
          canStayClaim
            ? `<button class="fps-pad-cancel-pill" data-cancel="1" type="button">✖ CANCEL</button>`
            : ""
        }
      </div>
    `;

    this.rootEl.querySelectorAll("[data-cancel='1']").forEach((btn) => {
      btn.addEventListener("click", () => this.close());
    });
    this.rootEl.querySelectorAll(".fps-dir-btn[data-x]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        const x = Number(btn.getAttribute("data-x"));
        const y = Number(btn.getAttribute("data-y"));
        this.handleCellPicked({ x, y });
      });
    });
  }

  handleCellPicked(cell) {
    if (!this.targetingAction || !this.activeBotId || !this._gameState) return false;
    this.eventBus.emit(EventType.UI_QUEUE_ACTION, {
      action: {
        botId: this.activeBotId,
        action: this.targetingAction,
        target: { x: cell.x, y: cell.y },
        isExplicitPlayerInput: true,
      },
    });
    if (this.onSound) this.onSound("radial_pop");
    this.close();
    return true;
  }

  computeValidTargetCells(gameState, bot, action) {
    const { grid } = gameState;
    const cells = [];

    if (action === Action.MOVE || action === Action.INTERCEPT) {
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          if (action === Action.MOVE && dx === 0 && dy === 0) continue;
          const c = { x: bot.pos.x + dx, y: bot.pos.y + dy };
          if (!isInBounds(grid, c)) continue;
          if (bot.isGoalie && !isInGoalieBox(grid, c, bot.team)) continue;
          if (gameState.setPiece && !isCellLegalDuringSetPiece(grid, bot, c, gameState.setPiece)) continue;
          cells.push(c);
        }
      }
      return cells;
    }

    // Ball-releasing actions
    const range = computeBallRangeCells(grid.cols, action);
    for (let x = 0; x < grid.cols; x += 1) {
      for (let y = 0; y < grid.rows; y += 1) {
        const c = { x, y };
        if (chebyshevDist(bot.pos, c) > range) continue;
        if (validateBallActionTarget(grid, bot.pos, c, action, bot.team).valid) {
          cells.push(c);
        }
      }
    }

    // Include projected opponent goal-line cells for SHOOT / HIGH_KICK
    if (action === Action.SHOOT || action === Action.HIGH_KICK) {
      const { min, max } = getGoalRowBounds(grid);
      for (let y = min; y <= max; y += 1) {
        const goalPt = { x: grid.cols, y };
        if (validateBallActionTarget(grid, bot.pos, goalPt, action, bot.team).valid) {
          cells.push(goalPt);
        }
      }
    }
    return cells;
  }

  /**
   * Returns in-bounds neighbor squares blocked by set-piece keep-out/build-out rules or Goalie box bounds
   * so ThreeRenderer can show faint red keep-out squares and the banner can explain why!
   */
  computeBlockedMoveCells(gameState, bot, action) {
    if (action !== Action.MOVE && action !== Action.INTERCEPT) return [];
    const { grid } = gameState;
    const blocked = [];
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        if (dx === 0 && dy === 0) continue;
        const c = { x: bot.pos.x + dx, y: bot.pos.y + dy };
        if (!isInBounds(grid, c)) continue;
        const goalieBlocked = bot.isGoalie && !isInGoalieBox(grid, c, bot.team);
        const setPieceBlocked = Boolean(
          gameState.setPiece && !isCellLegalDuringSetPiece(grid, bot, c, gameState.setPiece)
        );
        if (goalieBlocked || setPieceBlocked) {
          blocked.push(c);
        }
      }
    }
    return blocked;
  }

  dispose() {
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
  }
}
