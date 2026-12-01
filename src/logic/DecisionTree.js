import {
  Action,
  BotRole,
  DIFFICULTY_PARAMS,
  SetPieceType,
  Team,
} from "../core/contracts.js";
import {
  chebyshevDist,
  getGoalRowBounds,
  getGoalieBox,
  getMidfieldX,
  isInBounds,
  isInGoalieBox,
  oppositeTeam,
} from "./GridState.js";
import {
  computeBallRangeCells,
  computeBallSpeedCells,
  computeBresenhamPath,
  validateBallActionTarget,
} from "./BallLogic.js";
import { canBotSteal, getBotAtPos } from "./BotLogic.js";
import { isCellLegalDuringSetPiece } from "./SetPieceLogic.js";

/**
 * Deterministic Tactical Possession AI & Role-Based Unprogrammed Ally Positioning (GDD v2.3.2).
 * - Off-the-ball unprogrammed allies mirror enemy role movement & positioning (Goalie, Defender, Midfielder, Forward).
 * - Forward anchors stay symmetrically just outside opposing 3x3 goalie boxes across all 3 grid sizes.
 * - Unprogrammed ally ball carriers & set-piece takers NEVER auto-shoot or auto-kick.
 * Owner: Sub-Agent 2 (Grid Physics & U8 Heuristic Agent)
 */

export function stepToward(grid, bot, targetPos, occupiedBots, setPiece = null) {
  const dx = Math.sign(targetPos.x - bot.pos.x);
  const dy = Math.sign(targetPos.y - bot.pos.y);

  const candidates = [];
  if (dx !== 0 || dy !== 0) {
    candidates.push({ x: bot.pos.x + dx, y: bot.pos.y + dy });
  }
  if (dx !== 0) candidates.push({ x: bot.pos.x + dx, y: bot.pos.y });
  if (dy !== 0) candidates.push({ x: bot.pos.x, y: bot.pos.y + dy });
  if (dx !== 0) {
    candidates.push({ x: bot.pos.x + dx, y: bot.pos.y + 1 });
    candidates.push({ x: bot.pos.x + dx, y: bot.pos.y - 1 });
  }
  if (dy !== 0) {
    candidates.push({ x: bot.pos.x + 1, y: bot.pos.y + dy });
    candidates.push({ x: bot.pos.x - 1, y: bot.pos.y + dy });
  }
  if (dx !== 0 && dy === 0) {
    candidates.push({ x: bot.pos.x, y: bot.pos.y + 1 });
    candidates.push({ x: bot.pos.x, y: bot.pos.y - 1 });
  }

  for (const c of candidates) {
    if (!isInBounds(grid, c)) continue;
    if (chebyshevDist(bot.pos, c) !== 1) continue;
    if (bot.isGoalie && !isInGoalieBox(grid, c, bot.team)) continue;
    if (setPiece && !isCellLegalDuringSetPiece(grid, bot, c, setPiece)) continue;
    const occ = getBotAtPos(occupiedBots, c, bot.id);
    if (!occ) return c;
  }
  return null;
}

/**
 * Symmetric role-based target anchor shared by PLAYER and OPPONENT teams.
 * Attacking forward anchors stay just OUTSIDE the opposing 3x3 goalie box (cols - 4 vs 3)
 * so passing lanes and difficulty scale symmetrically across LOW, MEDIUM, and HIGH grids!
 */
export function getDynamicRoleAnchor(grid, bot, ball) {
  const { centerRow } = getGoalRowBounds(grid);
  const midX = getMidfieldX(grid);
  const isPlayer = bot.team === Team.PLAYER;
  const teamHasBall = ball.lastTouchTeam === bot.team && ball.isPossessed;
  const enemyHasBall = ball.isPossessed && ball.lastTouchTeam !== bot.team;
  const ballMovingBackward = isPlayer ? (ball.lastVector?.dx ?? 0) < 0 : (ball.lastVector?.dx ?? 0) > 0;
  const defendingPressure = enemyHasBall || ballMovingBackward;
  const ballX = ball.pos.x;
  const ballY = ball.pos.y;

  // Symmetric attacking pocket just outside opposing 3x3 goalie box (0..2 vs cols-3..cols-1)
  const playerAttackX = Math.max(midX, grid.cols - 4);
  const opponentAttackX = Math.min(midX - 1, 3);

  switch (bot.role) {
    case BotRole.GOALIE:
      return {
        x: isPlayer ? 1 : grid.cols - 2,
        y: Math.max(centerRow - 1, Math.min(centerRow + 1, ballY)),
      };
    case BotRole.DEFENDER_L: {
      // Push up to midfield behind the attack when ball is forward; drop cleanly into cover when ball moves back (keep wing width so goal mouth stays open!)
      const defX = defendingPressure
        ? isPlayer
          ? Math.max(2, Math.min(midX - 1, Math.round((ballX + 2) / 2)))
          : Math.min(grid.cols - 3, Math.max(midX, Math.round((ballX + grid.cols - 3) / 2)))
        : isPlayer
          ? Math.max(2, Math.min(midX, Math.round((ballX + 3) / 2)))
          : Math.min(grid.cols - 3, Math.max(midX - 1, Math.round((ballX + grid.cols - 4) / 2)));
      return { x: defX, y: Math.max(1, centerRow - 2) };
    }
    case BotRole.DEFENDER_R: {
      const defX = defendingPressure
        ? isPlayer
          ? Math.max(2, Math.min(midX - 1, Math.round((ballX + 2) / 2)))
          : Math.min(grid.cols - 3, Math.max(midX, Math.round((ballX + grid.cols - 3) / 2)))
        : isPlayer
          ? Math.max(2, Math.min(midX, Math.round((ballX + 3) / 2)))
          : Math.min(grid.cols - 3, Math.max(midX - 1, Math.round((ballX + grid.cols - 4) / 2)));
      return { x: defX, y: Math.min(grid.rows - 2, centerRow + 2) };
    }
    case BotRole.MIDFIELDER: {
      const midTargetX = isPlayer
        ? Math.max(midX - 2, Math.min(midX + 2, teamHasBall ? ballX + 1 : ballX - 1))
        : Math.max(midX - 2, Math.min(midX + 2, teamHasBall ? ballX - 1 : ballX + 1));
      const midTargetY = Math.max(1, Math.min(grid.rows - 2, Math.round((centerRow + ballY) / 2)));
      return { x: midTargetX, y: midTargetY };
    }
    case BotRole.FORWARD_L: {
      const fwdX = isPlayer
        ? teamHasBall ? playerAttackX : Math.min(playerAttackX, midX + 1)
        : teamHasBall ? opponentAttackX : Math.max(opponentAttackX, midX - 2);
      return { x: fwdX, y: Math.max(1, centerRow - 1) };
    }
    case BotRole.FORWARD_R:
    default: {
      const fwdX = isPlayer
        ? teamHasBall ? playerAttackX : Math.min(playerAttackX, midX + 1)
        : teamHasBall ? opponentAttackX : Math.max(opponentAttackX, midX - 2);
      return { x: fwdX, y: Math.min(grid.rows - 2, centerRow + 1) };
    }
  }
}

function isLaneClearOfEnemies(path, enemies) {
  for (const cell of path) {
    if (enemies.some((e) => e.pos.x === cell.x && e.pos.y === cell.y)) {
      return false;
    }
  }
  return true;
}

export function chooseBestPassTarget(gameState, carrier, action = Action.PASS) {
  const { grid, bots } = gameState;
  const enemyTeam = oppositeTeam(carrier.team);
  const enemies = bots.filter((b) => b.team === enemyTeam);
  const mates = bots.filter((b) => b.team === carrier.team && b.id !== carrier.id);
  const range = computeBallRangeCells(grid.cols, action);

  let bestMate = null;
  let bestScore = -Infinity;

  const prevPasserId =
    gameState.ball.passChainBotIds.length >= 2
      ? gameState.ball.passChainBotIds[gameState.ball.passChainBotIds.length - 2]
      : null;

  for (const mate of mates) {
    if (mate.isGoalie && action !== Action.THROW_IN) continue;
    if (isInGoalieBox(grid, mate.pos, enemyTeam)) continue;
    const dist = chebyshevDist(carrier.pos, mate.pos);
    if (dist < 1 || dist > range) continue;

    const validation = validateBallActionTarget(grid, carrier.pos, mate.pos, action, carrier.team);
    if (!validation.valid) continue;

    const path = computeBresenhamPath(carrier.pos, mate.pos);
    if (action !== Action.HIGH_KICK && !isLaneClearOfEnemies(path, enemies)) {
      continue;
    }

    const progress =
      carrier.team === Team.PLAYER
        ? mate.pos.x - carrier.pos.x
        : carrier.pos.x - mate.pos.x;

    let minEnemyDist = 99;
    for (const e of enemies) {
      minEnemyDist = Math.min(minEnemyDist, chebyshevDist(mate.pos, e.pos));
    }

    const pingPongPenalty = mate.id === prevPasserId ? -4 : 0;
    const score = progress * 2 + minEnemyDist + pingPongPenalty;
    if (score > bestScore) {
      bestScore = score;
      bestMate = mate;
    }
  }

  return bestMate;
}

export function chooseBestShotPoint(gameState, carrier) {
  const { grid, bots } = gameState;
  const { min, max } = getGoalRowBounds(grid);
  const enemyTeam = oppositeTeam(carrier.team);
  const enemyGoalie = bots.find((b) => b.team === enemyTeam && b.isGoalie);
  const goalX = carrier.team === Team.PLAYER ? grid.cols : -1;
  const range = computeBallRangeCells(grid.cols, Action.SHOOT);

  let bestTarget = null;
  let bestDistFromGoalie = -1;

  for (let y = min; y <= max; y += 1) {
    const pt = { x: goalX, y };
    if (chebyshevDist(carrier.pos, pt) <= range) {
      const dGoalie = enemyGoalie ? Math.abs(enemyGoalie.pos.y - y) : 0;
      if (dGoalie > bestDistFromGoalie) {
        bestDistFromGoalie = dGoalie;
        bestTarget = pt;
      }
    }
  }
  return bestTarget;
}

/**
 * Shared symmetric off-ball movement & positioning logic (Goalie, Defender, Midfielder, Forward).
 */
export function decideOffBallPositioning(
  gameState,
  bot,
  rng,
  allowDefensiveSteal = true,
  stealChanceOverride = null
) {
  const { grid, bots, ball, setPiece, difficulty, half, turn } = gameState;
  const params = DIFFICULTY_PARAMS[difficulty];
  const stealChance = stealChanceOverride !== null ? stealChanceOverride : params.stealTendency;
  const enemyTeam = oppositeTeam(bot.team);
  const makeAction = (action, target) => ({
    botId: bot.id,
    action,
    target: { x: target.x, y: target.y },
    isExplicitPlayerInput: false,
  });

  // Corner kick defending support: goalie BLOCKs, defenders may keep-out or INTERCEPT
  if (setPiece) {
    if (setPiece.type === SetPieceType.CORNER_KICK && bot.team !== setPiece.team && bot.isGoalie) {
      if (isInGoalieBox(grid, bot.pos, bot.team)) {
        return makeAction(Action.BLOCK, bot.pos);
      }
    }
    const anchor = getDynamicRoleAnchor(grid, bot, ball);
    if (chebyshevDist(bot.pos, anchor) >= 1) {
      const step = stepToward(grid, bot, anchor, bots, setPiece);
      if (step) return makeAction(Action.MOVE, step);
    }
    return makeAction(Action.WAIT, bot.pos);
  }

  // 1. Stationary poke-check steal when eligible
  if (allowDefensiveSteal && canBotSteal(gameState, bot)) {
    const roll = rng ? rng.rollFloat("opponent_ai", half, turn, bot.id, 1) : 0.5;
    if (roll < stealChance) {
      return makeAction(Action.STEAL, ball.pos);
    }
  }

  // 2. Claim nearby loose ball if within dist <= 1 and outside opposing goalie box
  if (
    !ball.isPossessed &&
    !ball.inFlight &&
    ball.altitude === 0 &&
    chebyshevDist(bot.pos, ball.pos) <= 1 &&
    !isInGoalieBox(grid, ball.pos, enemyTeam) &&
    (!bot.isGoalie || isInGoalieBox(grid, ball.pos, bot.team))
  ) {
    return makeAction(Action.INTERCEPT, ball.pos);
  }

  // 3. Goalie tracks ball.y inside 3x3 box and queues BLOCK when ball is in defensive half
  if (bot.isGoalie) {
    const { min, max } = getGoalRowBounds(grid);
    const box = getGoalieBox(grid, bot.team);
    const desiredY = Math.max(min, Math.min(max, ball.pos.y));
    const desiredX = bot.team === Team.PLAYER ? box.xMin + 1 : box.xMax - 1;
    if (bot.pos.y !== desiredY) {
      const step = stepToward(grid, bot, { x: desiredX, y: desiredY }, bots);
      if (step) return makeAction(Action.MOVE, step);
    }
    const ballInDefensiveHalf =
      bot.team === Team.PLAYER ? ball.pos.x < getMidfieldX(grid) : ball.pos.x >= getMidfieldX(grid);
    if (ballInDefensiveHalf) {
      return makeAction(Action.BLOCK, bot.pos);
    }
    return makeAction(Action.WAIT, bot.pos);
  }

  // 3b. Audit #9 N1: Multi-turn team flight awareness!
  // If our own team has a PASS or HIGH_KICK in flight toward a landing cell:
  // - Any unprogrammed teammate standing on that landing cell HOLDS (WAIT) to receive it cleanly!
  // - Other teammates do NOT chase the mid-flight ball.pos (only the closest outfielder moves toward
  //   landingCell if nobody is already waiting there, e.g. for a lead pass into space).
  const ownTeamFlightLanding =
    ball.inFlight &&
    ball.lastTouchTeam === bot.team &&
    ball.flightPath.length > 0 &&
    (ball.flightAction === Action.PASS || ball.flightAction === Action.HIGH_KICK)
      ? ball.flightPath[ball.flightPath.length - 1]
      : null;

  if (ownTeamFlightLanding) {
    if (bot.pos.x === ownTeamFlightLanding.x && bot.pos.y === ownTeamFlightLanding.y) {
      return makeAction(Action.WAIT, bot.pos);
    }
    const receiverOnTarget = bots.some(
      (b) =>
        b.team === bot.team &&
        !b.isGoalie &&
        b.pos.x === ownTeamFlightLanding.x &&
        b.pos.y === ownTeamFlightLanding.y
    );
    if (
      !receiverOnTarget &&
      isInBounds(grid, ownTeamFlightLanding) &&
      !isInGoalieBox(grid, ownTeamFlightLanding, enemyTeam)
    ) {
      const lastPasserId =
        ball.passChainBotIds.length > 0
          ? ball.passChainBotIds[ball.passChainBotIds.length - 1]
          : null;
      const byLanding = bots
        .filter((b) => b.team === bot.team && !b.isGoalie && b.id !== lastPasserId)
        .sort((a, b) => {
          const da = chebyshevDist(a.pos, ownTeamFlightLanding);
          const db = chebyshevDist(b.pos, ownTeamFlightLanding);
          if (da !== db) return da - db;
          return a.id < b.id ? -1 : 1;
        });
      if (byLanding[0]?.id === bot.id) {
        const step = stepToward(grid, bot, ownTeamFlightLanding, bots);
        if (step) return makeAction(Action.MOVE, step);
        return makeAction(Action.WAIT, bot.pos);
      }
    }
  }

  // 3c. Defenders actively step into the passing/shooting lane to INTERCEPT enemy ground balls moving toward our goal!
  // Both teams react with balanced probability (Player defenders stay responsive without shutting out Varsity/All-Star AI).
  if (
    (bot.role === BotRole.DEFENDER_L || bot.role === BotRole.DEFENDER_R) &&
    ball.inFlight &&
    ball.lastTouchTeam !== bot.team &&
    ball.altitude === 0 &&
    ball.flightPath.length > 0
  ) {
    const laneJumpProb =
      bot.team === Team.PLAYER ? 0.55 : Math.min(0.75, params.stealTendency * 0.75);
    const canJumpLane = rng
      ? rng.rollFloat(
          bot.team === Team.PLAYER ? "coach_assist" : "opponent_ai",
          half,
          turn,
          bot.id,
          2
        ) < laneJumpProb
      : bot.team === Team.PLAYER;
    if (canJumpLane) {
      for (const cell of ball.flightPath) {
        if (
          isInBounds(grid, cell) &&
          chebyshevDist(bot.pos, cell) <= 1 &&
          !isInGoalieBox(grid, cell, enemyTeam) &&
          !getBotAtPos(bots, cell, bot.id)
        ) {
          return makeAction(Action.INTERCEPT, cell);
        }
      }
    }
  }

  // 4. Closest outfield defender/midfielder pressures ball (or chases loose ball)
  const fieldMates = bots
    .filter((b) => b.team === bot.team && !b.isGoalie)
    .sort((a, b) => {
      const da = chebyshevDist(a.pos, ball.pos);
      const db = chebyshevDist(b.pos, ball.pos);
      if (da !== db) return da - db;
      return a.id < b.id ? -1 : 1;
    });

  const teamHasBall =
    (ball.isPossessed && ball.lastTouchTeam === bot.team) || Boolean(ownTeamFlightLanding);
  if (!teamHasBall && fieldMates[0]?.id === bot.id) {
    const step = stepToward(grid, bot, ball.pos, bots);
    if (step) return makeAction(Action.MOVE, step);
    return makeAction(Action.WAIT, bot.pos);
  }

  // 5. Role-based positional movement
  const anchor = getDynamicRoleAnchor(grid, bot, ball);
  if (chebyshevDist(bot.pos, anchor) >= 1) {
    const step = stepToward(grid, bot, anchor, bots);
    if (step) return makeAction(Action.MOVE, step);
  }
  return makeAction(Action.WAIT, bot.pos);
}

/**
 * Opponent attacking carrier priority tree (GDD v2.3.2 §5.2).
 */
export function decideAttackingCarrierAction(
  gameState,
  bot,
  rng,
  shootAggression = 0.72,
  rngNamespace = "opponent_ai"
) {
  const { grid, bots, setPiece, half, turn } = gameState;
  const isPlayer = bot.team === Team.PLAYER;
  const goalTargetX = isPlayer ? grid.cols - 1 : 0;
  const makeAction = (action, target) => ({
    botId: bot.id,
    action,
    target: { x: target.x, y: target.y },
    isExplicitPlayerInput: false,
  });

  if (setPiece && setPiece.takerBotId === bot.id) {
    if (setPiece.validTakerActions.includes(Action.THROW_IN)) {
      const mate = chooseBestPassTarget(gameState, bot, Action.THROW_IN);
      if (mate) return makeAction(Action.THROW_IN, mate.pos);
      const safeY = bot.pos.y === 0 ? 1 : grid.rows - 2;
      const safeX = isPlayer
        ? Math.min(grid.cols - 2, bot.pos.x + 1)
        : Math.max(1, bot.pos.x - 1);
      const fallback = { x: safeX, y: safeY };
      if (validateBallActionTarget(grid, bot.pos, fallback, Action.THROW_IN, bot.team).valid) {
        return makeAction(Action.THROW_IN, fallback);
      }
      return makeAction(Action.WAIT, bot.pos);
    }

    if (setPiece.validTakerActions.includes(Action.SHOOT)) {
      const shot = chooseBestShotPoint(gameState, bot);
      if (shot) {
        const roll = rng ? rng.rollFloat(rngNamespace, half, turn, bot.id, 0) : 0;
        if (roll < shootAggression) return makeAction(Action.SHOOT, shot);
      }
    }
    if (setPiece.validTakerActions.includes(Action.PASS)) {
      const mate = chooseBestPassTarget(gameState, bot, Action.PASS);
      if (mate) return makeAction(Action.PASS, mate.pos);
    }
    if (setPiece.validTakerActions.includes(Action.HIGH_KICK)) {
      const mate = chooseBestPassTarget(gameState, bot, Action.HIGH_KICK);
      if (mate) return makeAction(Action.HIGH_KICK, mate.pos);
    }
    if (setPiece.validTakerActions.includes(Action.MOVE)) {
      const step = stepToward(grid, bot, { x: goalTargetX, y: bot.pos.y }, bots);
      if (step) return makeAction(Action.MOVE, step);
    }
    return makeAction(Action.WAIT, bot.pos);
  }

  // Goalie holding ball inside box distributes safely out
  if (bot.isGoalie) {
    const clearPass = chooseBestPassTarget(gameState, bot, Action.PASS);
    if (clearPass) return makeAction(Action.PASS, clearPass.pos);
    const clearLob = chooseBestPassTarget(gameState, bot, Action.HIGH_KICK);
    if (clearLob) return makeAction(Action.HIGH_KICK, clearLob.pos);
    const { centerRow } = getGoalRowBounds(grid);
    const range = computeBallRangeCells(grid.cols, Action.HIGH_KICK);
    const clearX = isPlayer
      ? Math.min(grid.cols - 1, bot.pos.x + range)
      : Math.max(0, bot.pos.x - range);
    const clearTarget = { x: clearX, y: centerRow };
    if (validateBallActionTarget(grid, bot.pos, clearTarget, Action.HIGH_KICK, bot.team).valid) {
      return makeAction(Action.HIGH_KICK, clearTarget);
    }
  }

  // 1. SHOOT if in 1-turn strike range (or at max range when closely marked)
  const shotTarget = chooseBestShotPoint(gameState, bot);
  if (shotTarget) {
    const shotDist = chebyshevDist(bot.pos, shotTarget);
    const oneTurnSpeed = computeBallSpeedCells(grid.cols, Action.SHOOT);
    const enemyTeam = oppositeTeam(bot.team);
    const closelyMarked = bots.some(
      (e) => e.team === enemyTeam && chebyshevDist(bot.pos, e.pos) <= 1
    );
    if (shotDist <= oneTurnSpeed || closelyMarked) {
      const roll = rng ? rng.rollFloat(rngNamespace, half, turn, bot.id, 0) : 0;
      if (roll < shootAggression) {
        return makeAction(Action.SHOOT, shotTarget);
      }
    }
  }

  // 2. Open forward PASS
  const openPassMate = chooseBestPassTarget(gameState, bot, Action.PASS);
  const advancesBall = (mate) => (isPlayer ? mate.pos.x > bot.pos.x : mate.pos.x < bot.pos.x);
  if (openPassMate && advancesBall(openPassMate)) {
    return makeAction(Action.PASS, openPassMate.pos);
  }

  // 3. Forward HIGH_KICK over traffic
  const lobMate = chooseBestPassTarget(gameState, bot, Action.HIGH_KICK);
  if (lobMate && advancesBall(lobMate)) {
    return makeAction(Action.HIGH_KICK, lobMate.pos);
  }

  // 4. Dribble toward enemy goal
  const { centerRow } = getGoalRowBounds(grid);
  const step = stepToward(grid, bot, { x: goalTargetX, y: centerRow }, bots);
  if (step) return makeAction(Action.MOVE, step);

  // 5. Lateral/safety pass if dribble blocked
  if (openPassMate) {
    return makeAction(Action.PASS, openPassMate.pos);
  }

  return makeAction(Action.WAIT, bot.pos);
}

/**
 * Deterministic Opponent AI Decision Tree (GDD v2.3.2 §5.2).
 */
export function decideOpponentAction(gameState, bot, rng) {
  const { ball, setPiece, difficulty } = gameState;
  const params = DIFFICULTY_PARAMS[difficulty];

  if (setPiece && setPiece.takerBotId === bot.id) {
    return decideAttackingCarrierAction(gameState, bot, rng, params.shootAggression);
  }

  const isCarrier = ball.isPossessed && ball.ownerBotId === bot.id;
  if (isCarrier) {
    return decideAttackingCarrierAction(gameState, bot, rng, params.shootAggression);
  }

  return decideOffBallPositioning(gameState, bot, rng, true);
}

/**
 * Unprogrammed Ally Default Intent (GDD v2.3.2 §5.2):
 * - Off-the-ball bots mirror enemy role-based movement & positioning.
 * - Ball carrier & set-piece taker hold (WAIT) so the child actively directs passes, shots, and restarts.
 */
export function computeAllyDefaultIntent(gameState, bot) {
  const { ball, setPiece } = gameState;
  const hold = () => ({
    botId: bot.id,
    action: Action.WAIT,
    target: { x: bot.pos.x, y: bot.pos.y },
    isExplicitPlayerInput: false,
  });

  if (setPiece && setPiece.takerBotId === bot.id) {
    return hold();
  }

  const isCarrier = ball.isPossessed && ball.ownerBotId === bot.id;
  if (isCarrier) {
    return hold();
  }

  return decideOffBallPositioning(gameState, bot, null, false);
}
