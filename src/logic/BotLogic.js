import { Action, SetPieceType, Team } from "../core/contracts.js";
import {
  chebyshevDist,
  isInBounds,
  isInGoalieBox,
  posKey,
} from "./GridState.js";
import {
  computeBallRangeCells,
  isBallReleasingAction,
  validateBallActionTarget,
} from "./BallLogic.js";
import { isCellLegalDuringSetPiece } from "./SetPieceLogic.js";

/**
 * Bot Actions, Possession Locks, Poke-Check Steals, Initiative, & 2-Ring BFS Collision Fallback.
 * Owner: Sub-Agent 2 (Grid Physics & U8 Heuristic Agent)
 */

// Clockwise starting East (+x, toward Opponent goal for PLAYER)
const RING_1_PLAYER = [
  { dx: 1, dy: 0 },
  { dx: 1, dy: 1 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: -1, dy: -1 },
  { dx: 0, dy: -1 },
  { dx: 1, dy: -1 },
];

// Clockwise starting West (-x, toward Player goal for OPPONENT)
const RING_1_OPPONENT = [
  { dx: -1, dy: 0 },
  { dx: -1, dy: -1 },
  { dx: 0, dy: -1 },
  { dx: 1, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 1, dy: 1 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 1 },
];

const RING_2_PLAYER = [
  { dx: 2, dy: 0 },
  { dx: 2, dy: 1 },
  { dx: 2, dy: 2 },
  { dx: 1, dy: 2 },
  { dx: 0, dy: 2 },
  { dx: -1, dy: 2 },
  { dx: -2, dy: 2 },
  { dx: -2, dy: 1 },
  { dx: -2, dy: 0 },
  { dx: -2, dy: -1 },
  { dx: -2, dy: -2 },
  { dx: -1, dy: -2 },
  { dx: 0, dy: -2 },
  { dx: 1, dy: -2 },
  { dx: 2, dy: -2 },
  { dx: 2, dy: -1 },
];

const RING_2_OPPONENT = [
  { dx: -2, dy: 0 },
  { dx: -2, dy: -1 },
  { dx: -2, dy: -2 },
  { dx: -1, dy: -2 },
  { dx: 0, dy: -2 },
  { dx: 1, dy: -2 },
  { dx: 2, dy: -2 },
  { dx: 2, dy: -1 },
  { dx: 2, dy: 0 },
  { dx: 2, dy: 1 },
  { dx: 2, dy: 2 },
  { dx: 1, dy: 2 },
  { dx: 0, dy: 2 },
  { dx: -1, dy: 2 },
  { dx: -2, dy: 2 },
  { dx: -2, dy: 1 },
];

/**
 * 2-Ring BFS Collision Fallback (`FindEmptyAdjacentNode`).
 * Searches Ring 1 (8 cells) then Ring 2 (16 cells) clockwise starting toward opponent goal.
 * Respects grid bounds and Goalie 3x3 box bounds. Returns null if all 24 cells occupied.
 */
export function FindEmptyAdjacentNode(grid, intendedPos, occupiedKeys, team, isGoalie = false, setPiece = null) {
  const dummyBot = { team, isGoalie, id: "" };
  const ring1 = team === Team.PLAYER ? RING_1_PLAYER : RING_1_OPPONENT;
  for (const offset of ring1) {
    const candidate = { x: intendedPos.x + offset.dx, y: intendedPos.y + offset.dy };
    if (!isInBounds(grid, candidate)) continue;
    if (isGoalie && !isInGoalieBox(grid, candidate, team)) continue;
    if (setPiece && !isCellLegalDuringSetPiece(grid, dummyBot, candidate, setPiece)) continue;
    if (!occupiedKeys.has(posKey(candidate))) {
      return { pos: candidate, ring: 1 };
    }
  }

  const ring2 = team === Team.PLAYER ? RING_2_PLAYER : RING_2_OPPONENT;
  for (const offset of ring2) {
    const candidate = { x: intendedPos.x + offset.dx, y: intendedPos.y + offset.dy };
    if (!isInBounds(grid, candidate)) continue;
    if (isGoalie && !isInGoalieBox(grid, candidate, team)) continue;
    if (setPiece && !isCellLegalDuringSetPiece(grid, dummyBot, candidate, setPiece)) continue;
    if (!occupiedKeys.has(posKey(candidate))) {
      return { pos: candidate, ring: 2 };
    }
  }

  return null;
}

export function getBotById(bots, botId) {
  if (!botId) return null;
  return bots.find((b) => b.id === botId) || null;
}

export function getBotAtPos(bots, pos, excludeBotId = null) {
  return (
    bots.find(
      (b) => b.id !== excludeBotId && b.pos.x === pos.x && b.pos.y === pos.y
    ) || null
  );
}

/**
 * Stationary Poke-Check STEAL eligibility check.
 * Valid ONLY vs. enemy ground carrier at Chebyshev dist === 1, ball.canBeStolen === true,
 * cooldown elapsed, and target NOT a GOALIE inside its own 3x3 box.
 */
export function canBotSteal(gameState, stealerBot) {
  const { ball, bots, grid } = gameState;
  if (!ball.isPossessed || !ball.ownerBotId) return false;
  if (ball.ownerBotId === stealerBot.id) return false;
  if (ball.altitude !== 0) return false;
  // Single symmetric source of truth: ball.canBeStolen is cleared on steal and re-enabled in _enterPlanning() for turn T + 2
  if (!ball.canBeStolen) return false;

  const carrier = getBotById(bots, ball.ownerBotId);
  if (!carrier || carrier.team === stealerBot.team) return false;
  if (chebyshevDist(stealerBot.pos, carrier.pos) !== 1) return false;
  if (carrier.isGoalie && isInGoalieBox(grid, carrier.pos, carrier.team)) {
    return false;
  }
  return true;
}

/**
 * Deterministic initiative sort per Spec §6.1 Step 8:
 * #1 closest PLAYER bot to ball.pos, then all remaining bots ascending by Chebyshev distance.
 * Ties: PLAYER > lower bot.id > salted RNG ("initiative").
 */
export function sortBotsByInitiative(bots, ballPos, rng, half, turn) {
  const compareBase = (a, b) => {
    const da = chebyshevDist(a.pos, ballPos);
    const db = chebyshevDist(b.pos, ballPos);
    if (da !== db) return da - db;
    if (a.team !== b.team) return a.team === Team.PLAYER ? -1 : 1;
    if (a.id !== b.id) return a.id < b.id ? -1 : 1;
    if (rng) {
      const ra = rng.rollInt(0, 1000, "initiative", half, turn, a.id, 0);
      const rb = rng.rollInt(0, 1000, "initiative", half, turn, b.id, 0);
      return ra - rb;
    }
    return 0;
  };

  const playerBots = bots.filter((b) => b.team === Team.PLAYER).sort(compareBase);
  const firstPlayer = playerBots.length > 0 ? playerBots[0] : null;
  const remaining = bots
    .filter((b) => !firstPlayer || b.id !== firstPlayer.id)
    .sort(compareBase);

  return firstPlayer ? [firstPlayer, ...remaining] : remaining;
}

/**
 * Context-valid actions for a bot (drives both validation and Dynamic Multi-Wedge Radial Menu).
 */
export function getValidActionsForBot(gameState, bot) {
  const { ball, grid, setPiece } = gameState;

  if (setPiece) {
    if (setPiece.takerBotId === bot.id) {
      return [...setPiece.validTakerActions];
    }
    const actions = [...setPiece.validNonTakerActions]; // [MOVE, WAIT]
    // On Corner Kicks, defending Goalie can BLOCK and defenders can CLAIM (INTERCEPT)
    if (setPiece.type === SetPieceType.CORNER_KICK && bot.team !== setPiece.team) {
      if (bot.isGoalie && isInGoalieBox(grid, bot.pos, bot.team)) {
        actions.push(Action.BLOCK);
      } else {
        actions.push(Action.INTERCEPT);
      }
    }
    return actions;
  }

  const isCarrier = ball.isPossessed && ball.ownerBotId === bot.id;

  if (isCarrier) {
    // Carrier cannot queue STEAL, INTERCEPT, or BLOCK
    const actions = [Action.MOVE, Action.PASS, Action.SHOOT, Action.HIGH_KICK, Action.WAIT];
    return actions;
  }

  const actions = [Action.MOVE];

  if (canBotSteal(gameState, bot)) {
    actions.push(Action.STEAL);
  }

  // INTERCEPT ("CLAIM"): valid when ball is loose/in-flight/possessed nearby (pre-pos within dist <= 1)
  if (!ball.isPossessed || ball.inFlight || chebyshevDist(bot.pos, ball.pos) <= computeBallRangeCells(grid.cols, Action.PASS) + 1) {
    actions.push(Action.INTERCEPT);
  }

  // BLOCK: Goalie defensive-only inside own 3x3 box
  if (bot.isGoalie && isInGoalieBox(grid, bot.pos, bot.team)) {
    actions.push(Action.BLOCK);
  }

  actions.push(Action.WAIT);
  return actions;
}

export function validateQueuedAction(gameState, queuedAction) {
  if (!queuedAction || !queuedAction.botId || !queuedAction.action) {
    return { valid: false, reason: "MALFORMED_ACTION" };
  }
  const bot = getBotById(gameState.bots, queuedAction.botId);
  if (!bot) return { valid: false, reason: "UNKNOWN_BOT" };

  const validActions = getValidActionsForBot(gameState, bot);
  if (!validActions.includes(queuedAction.action)) {
    return { valid: false, reason: "ACTION_NOT_ALLOWED" };
  }

  const { action, target } = queuedAction;
  const { grid, ball } = gameState;

  if (action === Action.WAIT || action === Action.BLOCK) {
    return { valid: true };
  }

  if (action === Action.STEAL) {
    return canBotSteal(gameState, bot)
      ? { valid: true }
      : { valid: false, reason: "STEAL_NOT_ELIGIBLE" };
  }

  if (action === Action.MOVE) {
    if (!target || !isInBounds(grid, target)) {
      return { valid: false, reason: "MOVE_OOB" };
    }
    const dist = chebyshevDist(bot.pos, target);
    if (dist !== 1) {
      return { valid: false, reason: "MOVE_DIST_INVALID" };
    }
    if (bot.isGoalie && !isInGoalieBox(grid, target, bot.team)) {
      return { valid: false, reason: "GOALIE_OUTSIDE_BOX" };
    }
    if (gameState.setPiece && !isCellLegalDuringSetPiece(grid, bot, target, gameState.setPiece)) {
      return { valid: false, reason: "SET_PIECE_KEEP_OUT" };
    }
    return { valid: true };
  }

  if (action === Action.INTERCEPT) {
    if (!target || !isInBounds(grid, target)) {
      return { valid: false, reason: "INTERCEPT_OOB" };
    }
    if (chebyshevDist(bot.pos, target) > 1) {
      return { valid: false, reason: "INTERCEPT_TOO_FAR" };
    }
    if (bot.isGoalie && !isInGoalieBox(grid, target, bot.team)) {
      return { valid: false, reason: "GOALIE_OUTSIDE_BOX" };
    }
    if (gameState.setPiece && !isCellLegalDuringSetPiece(grid, bot, target, gameState.setPiece)) {
      return { valid: false, reason: "SET_PIECE_KEEP_OUT" };
    }
    return { valid: true };
  }

  if (isBallReleasingAction(action)) {
    if (!ball.isPossessed || ball.ownerBotId !== bot.id) {
      return { valid: false, reason: "NOT_BALL_CARRIER" };
    }
    return validateBallActionTarget(grid, bot.pos, target, action, bot.team);
  }

  return { valid: false, reason: "UNKNOWN_ACTION" };
}
