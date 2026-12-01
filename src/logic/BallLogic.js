import { Action, Team } from "../core/contracts.js";
import {
  chebyshevDist,
  isGoalApertureRow,
  isInBounds,
  isProjectedGoalPoint,
} from "./GridState.js";

/**
 * Percentage-Based Ball Physics & 2D Bresenham Line Stepping (100% Pure Logic).
 * Owner: Sub-Agent 2 (Grid Physics & U8 Heuristic Agent)
 */

// Transient per-flight goalie save roll tracker kept off BallState to preserve contract schema purity
const _goalieSaveRolledMap = new WeakMap();

export function resetGoalieSaveRolled(ball) {
  _goalieSaveRolledMap.set(ball, false);
}

export function hasGoalieSaveRolled(ball) {
  return Boolean(_goalieSaveRolledMap.get(ball));
}

export function markGoalieSaveRolled(ball) {
  _goalieSaveRolledMap.set(ball, true);
}

export function computeBallRangeCells(cols, action) {
  switch (action) {
    case Action.PASS:
    case Action.SHOOT:
      return Math.max(1, Math.round(0.4 * cols));
    case Action.HIGH_KICK:
      return Math.max(1, Math.round(0.3 * cols));
    case Action.THROW_IN:
      return Math.max(1, Math.round(0.2 * cols));
    default:
      return 0;
  }
}

export function computeBallSpeedCells(cols, action) {
  switch (action) {
    case Action.PASS:
    case Action.SHOOT:
      return Math.max(1, Math.round(0.25 * cols));
    case Action.HIGH_KICK:
      return Math.max(1, Math.round(0.15 * cols));
    case Action.THROW_IN:
      return computeBallRangeCells(cols, Action.THROW_IN);
    default:
      return 0;
  }
}

/**
 * 2D integer Bresenham line from source (exclusive) to target (inclusive).
 */
export function computeBresenhamPath(source, target) {
  const x0 = Math.trunc(source.x);
  const y0 = Math.trunc(source.y);
  const x1 = Math.trunc(target.x);
  const y1 = Math.trunc(target.y);
  if (x0 === x1 && y0 === y1) return [];

  const path = [];
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  let cx = x0;
  let cy = y0;
  while (cx !== x1 || cy !== y1) {
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
    path.push({ x: cx, y: cy });
  }
  return path;
}

export function computeUnitVector(from, to) {
  return {
    dx: Math.sign(to.x - from.x),
    dy: Math.sign(to.y - from.y),
  };
}

export function isBallReleasingAction(action) {
  return (
    action === Action.PASS ||
    action === Action.SHOOT ||
    action === Action.HIGH_KICK ||
    action === Action.THROW_IN
  );
}

export function isOwnGoalMouthCell(grid, pos, team) {
  if (!isGoalApertureRow(grid, pos.y)) return false;
  if (team === Team.PLAYER) return pos.x <= 0;
  return pos.x >= grid.cols - 1;
}

export function validateBallActionTarget(grid, source, target, action, team) {
  if (!target || !Number.isInteger(target.x) || !Number.isInteger(target.y)) {
    return { valid: false, reason: "INVALID_TARGET_COORD" };
  }
  const dist = chebyshevDist(source, target);
  if (dist < 1) {
    return { valid: false, reason: "TARGET_IS_SOURCE" };
  }
  const maxRange = computeBallRangeCells(grid.cols, action);
  if (dist > maxRange) {
    return { valid: false, reason: "OUT_OF_RANGE" };
  }

  if (action === Action.PASS) {
    if (!isInBounds(grid, target)) {
      return { valid: false, reason: "PASS_TARGET_OOB" };
    }
    return { valid: true };
  }

  if (action === Action.THROW_IN) {
    if (!isInBounds(grid, target)) {
      return { valid: false, reason: "THROWIN_TARGET_OOB" };
    }
    if (isOwnGoalMouthCell(grid, target, team)) {
      return { valid: false, reason: "THROWIN_OWN_GOAL_MOUTH" };
    }
    return { valid: true };
  }

  if (action === Action.SHOOT || action === Action.HIGH_KICK) {
    if (isInBounds(grid, target) || isProjectedGoalPoint(grid, target)) {
      return { valid: true };
    }
    return { valid: false, reason: "SHOT_TARGET_OOB" };
  }

  return { valid: false, reason: "NOT_BALL_ACTION" };
}

export function createInitialBallState(startPos, ownerBotId = null, lastTouchTeam = null) {
  return {
    pos: { x: startPos.x, y: startPos.y },
    altitude: 0,
    ownerBotId,
    lastTouchTeam,
    isPossessed: ownerBotId !== null,
    isUntouchedThrowIn: false,
    looseCoverBotId: null,
    canBeStolen: true,
    stealCooldownUntilTurn: 0,
    inFlight: false,
    flightAction: null,
    flightPath: [],
    flightSpeedCells: 0,
    flightTurnsRemaining: 0,
    lastVector: { dx: 0, dy: 0 },
    passChainBotIds: ownerBotId ? [ownerBotId] : [],
  };
}

/**
 * Starts a ball flight from a carrier bot to target PitchPoint.
 * Enforces HIGH_KICK 2-turn invariant (including dist === 1) and THROW_IN 1-turn invariant.
 */
export function initiateBallFlight(ball, sourceBot, action, target, grid) {
  const path = computeBresenhamPath(sourceBot.pos, target);
  const vector = computeUnitVector(sourceBot.pos, target);

  ball.inFlight = true;
  ball.isPossessed = false;
  ball.ownerBotId = null;
  ball.lastTouchTeam = sourceBot.team;
  ball.looseCoverBotId = null;
  ball.flightAction = action;
  ball.flightPath = path;
  ball.lastVector = vector;
  resetGoalieSaveRolled(ball);

  if (action === Action.THROW_IN) {
    ball.altitude = 0;
    ball.flightSpeedCells = Math.max(1, path.length);
    ball.flightTurnsRemaining = 1;
    ball.isUntouchedThrowIn = true;
    ball.passChainBotIds = [];
  } else if (action === Action.HIGH_KICK) {
    ball.altitude = 1;
    ball.flightSpeedCells = Math.max(1, Math.ceil(path.length / 2));
    ball.flightTurnsRemaining = 2;
    ball.isUntouchedThrowIn = false;
    if (ball.passChainBotIds.length === 0 || ball.passChainBotIds[ball.passChainBotIds.length - 1] !== sourceBot.id) {
      ball.passChainBotIds = [sourceBot.id];
    }
  } else {
    // PASS or SHOOT
    const speed = computeBallSpeedCells(grid.cols, action);
    ball.altitude = 0;
    ball.flightSpeedCells = speed;
    ball.flightTurnsRemaining = Math.max(1, Math.ceil(path.length / speed));
    ball.isUntouchedThrowIn = false;
    if (action === Action.PASS) {
      if (ball.passChainBotIds.length === 0 || ball.passChainBotIds[ball.passChainBotIds.length - 1] !== sourceBot.id) {
        ball.passChainBotIds = [sourceBot.id];
      }
    } else {
      ball.passChainBotIds = [];
    }
  }

  return { path, vector };
}

/**
 * Returns cells to advance for the current turn of an active flight.
 */
export function takeFlightStepSlice(ball) {
  if (!ball.inFlight) return { cells: [], landingAltitude: 0 };

  if (ball.flightAction === Action.HIGH_KICK) {
    if (ball.flightTurnsRemaining === 2) {
      ball.flightTurnsRemaining = 1;
      if (ball.flightPath.length === 1) {
        // Spec §2.2: dist === 1 arcs aloft Turn 1 (alt = 1) and lands Turn 2 (alt = 0)
        ball.altitude = 1;
        return { cells: [], landingAltitude: 1 };
      }
      const count = Math.ceil(ball.flightPath.length / 2);
      const cells = ball.flightPath.splice(0, count);
      ball.altitude = 1;
      return { cells, landingAltitude: 1 };
    }
    // Turn 2 of HIGH_KICK: lands at altitude 0
    ball.flightTurnsRemaining = 0;
    const cells = ball.flightPath.splice(0, ball.flightPath.length);
    ball.altitude = 0;
    return { cells, landingAltitude: 0 };
  }

  // Ground PASS / SHOOT / THROW_IN
  const count = Math.min(ball.flightSpeedCells, ball.flightPath.length);
  const cells = ball.flightPath.splice(0, count);
  ball.flightTurnsRemaining = Math.max(0, ball.flightTurnsRemaining - 1);
  ball.altitude = 0;
  return { cells, landingAltitude: 0 };
}

/**
 * Evaluates whether a BallState strictly respects the in-bounds invariant.
 */
export function assertBallInBounds(grid, ball) {
  if (!isInBounds(grid, ball.pos)) {
    throw new Error(
      `BallState.pos invariant violated: (${ball.pos.x}, ${ball.pos.y}) outside ${grid.cols}x${grid.rows}`
    );
  }
}
