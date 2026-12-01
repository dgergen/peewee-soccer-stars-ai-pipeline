import {
  Action,
  BotRole,
  EventType,
  SetPieceType,
  Team,
} from "../core/contracts.js";
import {
  chebyshevDist,
  clampInBounds,
  getBuildOutLineX,
  getGoalRowBounds,
  getKickoffFormation,
  getMidfieldX,
  isInBounds,
  isInGoalieBox,
  oppositeTeam,
  posKey,
} from "./GridState.js";
import { FindEmptyAdjacentNode } from "./BotLogic.js";

/**
 * U8 Set-Piece Algorithms (Kickoff, Goal Kick Build-Out Retreat, Corner Kick, Throw-In).
 * No Offside, No Fouls, No Free Kicks, No Penalty Kicks.
 * Owner: Sub-Agent 2 (Grid Physics & U8 Heuristic Agent)
 */

export function getKickoffBallPos(grid, team) {
  const { centerRow } = getGoalRowBounds(grid);
  const midX = getMidfieldX(grid);
  return team === Team.PLAYER
    ? { x: midX - 1, y: centerRow }
    : { x: midX, y: centerRow };
}

/**
 * Enforces persistent U8 set-piece keep-out and build-out line rules on every non-taker MOVE
 * for as long as the set piece remains active (fixes Audit N1).
 */
export function isCellLegalDuringSetPiece(grid, bot, targetPos, setPiece) {
  if (!setPiece || bot.id === setPiece.takerBotId) return true;
  const defendingTeam = oppositeTeam(setPiece.team);
  if (bot.team !== defendingTeam) return true;

  const midX = getMidfieldX(grid);
  if (setPiece.type === SetPieceType.KICKOFF) {
    const inOwnHalf = defendingTeam === Team.PLAYER ? targetPos.x < midX : targetPos.x >= midX;
    return inOwnHalf && chebyshevDist(targetPos, setPiece.ballPos) >= 2;
  }
  if (setPiece.type === SetPieceType.GOAL_KICK) {
    const buildOutX = getBuildOutLineX(grid, setPiece.team);
    return setPiece.team === Team.PLAYER ? targetPos.x >= buildOutX : targetPos.x <= buildOutX - 1;
  }
  if (setPiece.type === SetPieceType.CORNER_KICK) {
    return chebyshevDist(targetPos, setPiece.ballPos) >= 2;
  }
  return true;
}

function findNearestBot(bots, team, targetPos, filterFn = () => true) {
  const candidates = bots
    .filter((b) => b.team === team && filterFn(b))
    .sort((a, b) => {
      const da = chebyshevDist(a.pos, targetPos);
      const db = chebyshevDist(b.pos, targetPos);
      if (da !== db) return da - db;
      return a.id < b.id ? -1 : 1;
    });
  return candidates[0] || null;
}

export function createSetPiece(type, team, restartPos, gameState) {
  const { grid, bots, gridDensity } = gameState;
  const { centerRow } = getGoalRowBounds(grid);
  const clampedRestart = clampInBounds(grid, restartPos ?? { x: Math.floor(grid.cols / 2), y: centerRow });

  let ballPos = clampedRestart;
  let taker = null;
  let validTakerActions = [Action.PASS, Action.WAIT];

  if (type === SetPieceType.KICKOFF) {
    ballPos = getKickoffBallPos(grid, team);
    taker = bots.find((b) => b.team === team && b.role === BotRole.MIDFIELDER);
    validTakerActions = [Action.PASS, Action.SHOOT, Action.HIGH_KICK, Action.MOVE, Action.WAIT];
  } else if (type === SetPieceType.GOAL_KICK) {
    const formation = getKickoffFormation(gridDensity, team);
    ballPos = { ...formation[BotRole.GOALIE] };
    taker = bots.find((b) => b.team === team && b.role === BotRole.GOALIE);
    validTakerActions = [Action.PASS, Action.HIGH_KICK, Action.WAIT];
  } else if (type === SetPieceType.CORNER_KICK) {
    ballPos = {
      x: team === Team.PLAYER ? grid.cols - 1 : 0,
      y: clampedRestart.y <= centerRow ? 0 : grid.rows - 1,
    };
    taker = findNearestBot(
      bots,
      team,
      ballPos,
      (b) => b.role === BotRole.FORWARD_L || b.role === BotRole.FORWARD_R
    );
    validTakerActions = [Action.PASS, Action.SHOOT, Action.HIGH_KICK, Action.WAIT];
  } else if (type === SetPieceType.THROW_IN) {
    const sideY = clampedRestart.y <= Math.floor(grid.rows / 2) ? 0 : grid.rows - 1;
    ballPos = {
      x: Math.max(0, Math.min(grid.cols - 1, clampedRestart.x)),
      y: restartPos && restartPos.y < 0 ? 0 : restartPos && restartPos.y >= grid.rows ? grid.rows - 1 : sideY,
    };
    taker = findNearestBot(bots, team, ballPos, (b) => !b.isGoalie);
    validTakerActions = [Action.THROW_IN, Action.WAIT];
  }

  return {
    type,
    team,
    restartPos: { ...ballPos },
    ballPos: { ...ballPos },
    takerBotId: taker ? taker.id : "",
    validTakerActions,
    validNonTakerActions: [Action.MOVE, Action.WAIT],
    positioningComplete: false,
  };
}

function findNearestLegalCell(grid, startPos, occupiedKeys, predicate) {
  let best = null;
  let bestScore = Infinity;

  for (let x = 0; x < grid.cols; x += 1) {
    for (let y = 0; y < grid.rows; y += 1) {
      const c = { x, y };
      if (occupiedKeys.has(posKey(c))) continue;
      if (!predicate(c)) continue;
      // Preserve y first (small penalty on |y - startPos.y| plus primary dist)
      const dist = chebyshevDist(startPos, c);
      const yDelta = Math.abs(y - startPos.y);
      const score = dist * 100 + yDelta * 10 + Math.abs(x - startPos.x);
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
  }
  return best;
}

/**
 * Deterministic U8 Set-Piece auto-positioning.
 * Enforces Center-Circle Keep-Out (Kickoff), 50% Build-Out Retreat (Goal Kick),
 * Corner Keep-Out (dist >= 2), and zero cell-stacking across all 12 bots.
 */
export function applySetPiecePositioning(gameState, eventBus = null) {
  const { setPiece, grid, bots, ball, gridDensity } = gameState;
  if (!setPiece || setPiece.positioningComplete) return;

  const midX = getMidfieldX(grid);
  const defendingTeam = oppositeTeam(setPiece.team);
  const previousPositions = new Map(bots.map((b) => [b.id, { ...b.pos }]));

  const occupied = new Set();

  if (setPiece.type === SetPieceType.KICKOFF) {
    // Reset all bots to base 1-2-1-2 formations first
    for (const team of [Team.PLAYER, Team.OPPONENT]) {
      const formation = getKickoffFormation(gridDensity, team);
      for (const bot of bots.filter((b) => b.team === team)) {
        bot.pos = { ...formation[bot.role] };
      }
    }

    // Place taker on kickoff ball cell
    const taker = bots.find((b) => b.id === setPiece.takerBotId);
    if (taker) {
      taker.pos = { ...setPiece.ballPos };
      occupied.add(posKey(taker.pos));
    }

    // Place remaining kicking team bots
    for (const bot of bots.filter((b) => b.team === setPiece.team && b.id !== setPiece.takerBotId)) {
      if (occupied.has(posKey(bot.pos))) {
        const alt = FindEmptyAdjacentNode(grid, bot.pos, occupied, bot.team, bot.isGoalie);
        if (alt) bot.pos = alt.pos;
      }
      occupied.add(posKey(bot.pos));
    }

    // Place defending team bots: must stay in own half AND dist >= 2 from kickoff ballPos
    const isDefendingHalf = (c) =>
      defendingTeam === Team.PLAYER ? c.x < midX : c.x >= midX;

    for (const bot of bots.filter((b) => b.team === defendingTeam)) {
      const legal =
        isInBounds(grid, bot.pos) &&
        isDefendingHalf(bot.pos) &&
        chebyshevDist(bot.pos, setPiece.ballPos) >= 2 &&
        !occupied.has(posKey(bot.pos)) &&
        (!bot.isGoalie || isInGoalieBox(grid, bot.pos, bot.team));

      if (!legal) {
        const target = findNearestLegalCell(
          grid,
          bot.pos,
          occupied,
          (c) =>
            isDefendingHalf(c) &&
            chebyshevDist(c, setPiece.ballPos) >= 2 &&
            (!bot.isGoalie || isInGoalieBox(grid, c, bot.team))
        );
        if (target) bot.pos = target;
      }
      occupied.add(posKey(bot.pos));
    }
  } else if (setPiece.type === SetPieceType.GOAL_KICK) {
    // Auto-position BOTH teams into clean Goal Kick build-out vs. Build-Out-Line defense shapes
    const { centerRow } = getGoalRowBounds(grid);
    const buildOutX = getBuildOutLineX(grid, setPiece.team);
    const kickingIsPlayer = setPiece.team === Team.PLAYER;

    const placeBotAt = (bot, desired, predicate) => {
      const clamped = clampInBounds(grid, desired);
      const legal =
        predicate(clamped) &&
        !occupied.has(posKey(clamped)) &&
        (!bot.isGoalie || isInGoalieBox(grid, clamped, bot.team));
      if (legal) {
        bot.pos = clamped;
      } else {
        const target = findNearestLegalCell(
          grid,
          clamped,
          occupied,
          (c) => predicate(c) && (!bot.isGoalie || isInGoalieBox(grid, c, bot.team))
        );
        if (target) bot.pos = target;
      }
      occupied.add(posKey(bot.pos));
    };

    // Place Goalie taker on ballPos
    const taker = bots.find((b) => b.id === setPiece.takerBotId);
    if (taker) {
      taker.pos = { ...setPiece.ballPos };
      occupied.add(posKey(taker.pos));
    }

    // Place kicking team teammates into ready build-out pass outlets (defenders just outside box, mid in center, forwards upfield)
    const defX = kickingIsPlayer ? 3 : grid.cols - 4;
    const midOutletX = kickingIsPlayer ? Math.max(4, buildOutX - 1) : Math.min(grid.cols - 5, buildOutX);
    const fwdOutletX = kickingIsPlayer ? midX - 1 : midX;
    const kickingTargets = {
      [BotRole.DEFENDER_L]: { x: defX, y: Math.max(1, centerRow - 2) },
      [BotRole.DEFENDER_R]: { x: defX, y: Math.min(grid.rows - 2, centerRow + 2) },
      [BotRole.MIDFIELDER]: { x: midOutletX, y: centerRow },
      [BotRole.FORWARD_L]: { x: fwdOutletX, y: Math.max(1, centerRow - 1) },
      [BotRole.FORWARD_R]: { x: fwdOutletX, y: Math.min(grid.rows - 2, centerRow + 1) },
    };
    for (const bot of bots.filter((b) => b.team === setPiece.team && b.id !== setPiece.takerBotId)) {
      const desired = kickingTargets[bot.role] ?? bot.pos;
      placeBotAt(bot, desired, () => true);
    }

    // Authentic U8 Build-Out Line Retreat for defending team (lined up cleanly behind dashed yellow Build-Out Line)
    const behindBuildOut = (c) =>
      kickingIsPlayer ? c.x >= buildOutX : c.x <= buildOutX - 1;
    const defFormation = getKickoffFormation(gridDensity, defendingTeam);
    const pressLineX = kickingIsPlayer ? buildOutX : buildOutX - 1;
    const midDefX = kickingIsPlayer ? Math.min(grid.cols - 4, buildOutX + 2) : Math.max(3, buildOutX - 3);
    const defTargets = {
      [BotRole.GOALIE]: defFormation[BotRole.GOALIE],
      [BotRole.FORWARD_L]: { x: pressLineX, y: Math.max(1, centerRow - 1) },
      [BotRole.FORWARD_R]: { x: pressLineX, y: Math.min(grid.rows - 2, centerRow + 1) },
      [BotRole.MIDFIELDER]: { x: midDefX, y: centerRow },
      [BotRole.DEFENDER_L]: defFormation[BotRole.DEFENDER_L],
      [BotRole.DEFENDER_R]: defFormation[BotRole.DEFENDER_R],
    };
    for (const bot of bots.filter((b) => b.team === defendingTeam)) {
      const desired = defTargets[bot.role] ?? bot.pos;
      placeBotAt(bot, desired, behindBuildOut);
    }
  } else if (setPiece.type === SetPieceType.CORNER_KICK) {
    // Auto-position BOTH teams into authentic Corner Kick attacking & defending box formations
    const { centerRow, min: goalMin, max: goalMax } = getGoalRowBounds(grid);
    const attackingIsPlayer = setPiece.team === Team.PLAYER;
    const isTopCorner = setPiece.ballPos.y <= centerRow;
    const nearPostY = isTopCorner ? goalMin : goalMax;
    const farPostY = isTopCorner ? goalMax : goalMin;

    const placeBotAt = (bot, desired, predicate) => {
      const clamped = clampInBounds(grid, desired);
      const legal =
        predicate(clamped) &&
        !occupied.has(posKey(clamped)) &&
        (!bot.isGoalie || isInGoalieBox(grid, clamped, bot.team));
      if (legal) {
        bot.pos = clamped;
      } else {
        const target = findNearestLegalCell(
          grid,
          clamped,
          occupied,
          (c) => predicate(c) && (!bot.isGoalie || isInGoalieBox(grid, c, bot.team))
        );
        if (target) bot.pos = target;
      }
      occupied.add(posKey(bot.pos));
    };

    const taker = bots.find((b) => b.id === setPiece.takerBotId);
    if (taker) {
      taker.pos = { ...setPiece.ballPos };
      occupied.add(posKey(taker.pos));
    }

    // Attacking team: other forward & midfielder attack the edge of the defending 3x3 box within PASS/HIGH_KICK range;
    // defenders push up to midfield cover; goalie guards home goal.
    const attFormation = getKickoffFormation(gridDensity, setPiece.team);
    const boxEdgeX = attackingIsPlayer ? grid.cols - 4 : 3;
    const supportBoxX = attackingIsPlayer ? grid.cols - 5 : 4;
    const coverX = attackingIsPlayer ? midX : midX - 1;
    const attTargets = {
      [BotRole.GOALIE]: attFormation[BotRole.GOALIE],
      [BotRole.FORWARD_L]: { x: boxEdgeX, y: nearPostY },
      [BotRole.FORWARD_R]: { x: boxEdgeX, y: farPostY },
      [BotRole.MIDFIELDER]: { x: supportBoxX, y: centerRow },
      [BotRole.DEFENDER_L]: { x: coverX, y: Math.max(1, centerRow - 2) },
      [BotRole.DEFENDER_R]: { x: coverX, y: Math.min(grid.rows - 2, centerRow + 2) },
    };
    for (const bot of bots.filter((b) => b.team === setPiece.team && b.id !== setPiece.takerBotId)) {
      placeBotAt(bot, attTargets[bot.role] ?? bot.pos, () => true);
    }

    // Defending team: Goalie & Defenders guard the box while strictly respecting dist >= 2 from corner ball!
    const keepOut = (c) => chebyshevDist(c, setPiece.ballPos) >= 2;
    const defGoalieX = attackingIsPlayer ? grid.cols - 2 : 1;
    const defLineX = attackingIsPlayer ? grid.cols - 3 : 2;
    const defMidX = attackingIsPlayer ? grid.cols - 5 : 4;
    const counterX = attackingIsPlayer ? midX - 1 : midX;
    const defTargets = {
      [BotRole.GOALIE]: { x: defGoalieX, y: nearPostY },
      [BotRole.DEFENDER_L]: { x: defLineX, y: nearPostY },
      [BotRole.DEFENDER_R]: { x: defLineX, y: farPostY },
      [BotRole.MIDFIELDER]: { x: defMidX, y: isTopCorner ? Math.max(1, centerRow - 1) : Math.min(grid.rows - 2, centerRow + 1) },
      [BotRole.FORWARD_L]: { x: counterX, y: Math.max(1, centerRow - 2) },
      [BotRole.FORWARD_R]: { x: counterX, y: Math.min(grid.rows - 2, centerRow + 2) },
    };
    for (const bot of bots.filter((b) => b.team === defendingTeam)) {
      placeBotAt(bot, defTargets[bot.role] ?? bot.pos, keepOut);
    }
  } else if (setPiece.type === SetPieceType.THROW_IN) {
    // Auto-position nearby teammates directly inside THROW_IN range (2-3 cells away) so player never wastes turns moving receivers!
    const { centerRow } = getGoalRowBounds(grid);
    const throwingIsPlayer = setPiece.team === Team.PLAYER;
    const isTopSide = setPiece.ballPos.y === 0;
    const inwardDir = isTopSide ? 1 : -1;
    const fwdDir = throwingIsPlayer ? 1 : -1;

    const placeBotAt = (bot, desired, predicate = () => true) => {
      const clamped = clampInBounds(grid, desired);
      const legal =
        predicate(clamped) &&
        !occupied.has(posKey(clamped)) &&
        (!bot.isGoalie || isInGoalieBox(grid, clamped, bot.team));
      if (legal) {
        bot.pos = clamped;
      } else {
        const target = findNearestLegalCell(
          grid,
          clamped,
          occupied,
          (c) => predicate(c) && (!bot.isGoalie || isInGoalieBox(grid, c, bot.team))
        );
        if (target) bot.pos = target;
      }
      occupied.add(posKey(bot.pos));
    };

    const taker = bots.find((b) => b.id === setPiece.takerBotId);
    if (taker) {
      taker.pos = { ...setPiece.ballPos };
      occupied.add(posKey(taker.pos));
    }

    // Place throwing team's 2 closest outfield teammates into prime open Throw-In passing lanes (dist = 2)
    const throwingOutfield = bots
      .filter((b) => b.team === setPiece.team && b.id !== setPiece.takerBotId && !b.isGoalie)
      .sort((a, b) => {
        const da = chebyshevDist(a.pos, setPiece.ballPos);
        const db = chebyshevDist(b.pos, setPiece.ballPos);
        if (da !== db) return da - db;
        return a.id < b.id ? -1 : 1;
      });

    const rxForward = Math.max(1, Math.min(grid.cols - 2, setPiece.ballPos.x + fwdDir * 2));
    const rxBack = Math.max(1, Math.min(grid.cols - 2, setPiece.ballPos.x - fwdDir * 1));
    const ryNear = Math.max(1, Math.min(grid.rows - 2, setPiece.ballPos.y + inwardDir * 2));
    const ryMid = Math.max(1, Math.min(grid.rows - 2, setPiece.ballPos.y + inwardDir * 3));

    if (throwingOutfield[0]) {
      placeBotAt(throwingOutfield[0], { x: rxForward, y: ryNear });
    }
    if (throwingOutfield[1]) {
      placeBotAt(throwingOutfield[1], { x: rxBack, y: ryNear });
    }
    for (let i = 2; i < throwingOutfield.length; i += 1) {
      const b = throwingOutfield[i];
      const desired = i === 2
        ? { x: Math.max(2, Math.min(grid.cols - 3, setPiece.ballPos.x + fwdDir * 3)), y: centerRow }
        : b.pos;
      placeBotAt(b, desired);
    }
    // Keep both Goalies in their boxes
    for (const gk of bots.filter((b) => b.isGoalie)) {
      placeBotAt(gk, gk.pos);
    }

    // Defending outfielders shift near the throw-in zone while staying dist >= 2 away
    const defOutfield = bots
      .filter((b) => b.team === defendingTeam && !b.isGoalie)
      .sort((a, b) => {
        const da = chebyshevDist(a.pos, setPiece.ballPos);
        const db = chebyshevDist(b.pos, setPiece.ballPos);
        if (da !== db) return da - db;
        return a.id < b.id ? -1 : 1;
      });
    const markPredicate = (c) => chebyshevDist(c, setPiece.ballPos) >= 2;
    if (defOutfield[0]) {
      placeBotAt(defOutfield[0], { x: rxForward, y: ryMid }, markPredicate);
    }
    if (defOutfield[1]) {
      placeBotAt(defOutfield[1], { x: Math.max(1, Math.min(grid.cols - 2, setPiece.ballPos.x)), y: ryMid }, markPredicate);
    }
    for (let i = 2; i < defOutfield.length; i += 1) {
      placeBotAt(defOutfield[i], defOutfield[i].pos);
    }
  }

  // Assign ball to taker cleanly
  ball.pos = { ...setPiece.ballPos };
  ball.altitude = 0;
  ball.ownerBotId = setPiece.takerBotId;
  ball.isPossessed = true;
  ball.lastTouchTeam = setPiece.team;
  ball.inFlight = false;
  ball.flightAction = null;
  ball.flightPath = [];
  ball.flightTurnsRemaining = 0;
  ball.isUntouchedThrowIn = false;
  ball.looseCoverBotId = null;
  ball.canBeStolen = true;
  ball.passChainBotIds = [setPiece.takerBotId];
  setPiece.positioningComplete = true;

  // Clear queued actions on set-piece positioning reset
  for (const bot of bots) {
    bot.queuedAction = null;
    bot.isInterceptPositioned = false;
    const prev = previousPositions.get(bot.id);
    if (eventBus && prev && (prev.x !== bot.pos.x || prev.y !== bot.pos.y)) {
      eventBus.emit(EventType.BOT_MOVED, {
        botId: bot.id,
        from: prev,
        to: { ...bot.pos },
        reason: "SET_PIECE",
      });
    }
  }
}
