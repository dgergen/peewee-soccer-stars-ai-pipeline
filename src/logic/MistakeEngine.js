import {
  Action,
  DIFFICULTY_PARAMS,
  MistakeType,
  Team,
} from "../core/contracts.js";
import { computeUnitVector, isBallReleasingAction } from "./BallLogic.js";

/**
 * Opponent-Only Peewee Mistake & Mercy Rule Engine (100% Pure Logic).
 * Player bots ALWAYS have 0% mistake rate.
 * Owner: Sub-Agent 2 (Grid Physics & U8 Heuristic Agent)
 */

export function getEffectiveMistakeProbability(gameState) {
  const params = DIFFICULTY_PARAMS[gameState.difficulty];
  if (!params) return { prob: 0, mercyActive: false };

  const playerTrailsBy = gameState.score.opponent - gameState.score.player;
  const mercyActive = playerTrailsBy >= gameState.rules.mercyRuleThreshold;

  if (!mercyActive) {
    return { prob: params.mistakeProb, mercyActive: false };
  }

  const boosted = Math.min(params.mercyCap, params.mistakeProb * params.mercyMultiplier);
  return { prob: boosted, mercyActive: params.mercyMultiplier > 1.0 };
}

/**
 * Evaluates a single queued action for opponent-only slapstick mistakes.
 * Only applies to OPPONENT bots performing PASS, SHOOT, HIGH_KICK, or THROW_IN.
 */
export function evaluateMistake(gameState, bot, queuedAction, rng) {
  if (!queuedAction || bot.team !== Team.OPPONENT) {
    return { triggered: false, action: queuedAction, mistakeType: null, dropLoose: false };
  }
  if (!isBallReleasingAction(queuedAction.action)) {
    return { triggered: false, action: queuedAction, mistakeType: null, dropLoose: false };
  }

  const { prob } = getEffectiveMistakeProbability(gameState);
  const threshold = Math.round(prob * 1000);
  const roll = rng.rollInt(1, 1000, "mistake", gameState.half, gameState.turn, bot.id, 0);

  if (roll > threshold) {
    return { triggered: false, action: queuedAction, mistakeType: null, dropLoose: false };
  }

  const typeRoll = rng.rollInt(0, 2, "mistake", gameState.half, gameState.turn, bot.id, 1);

  if (typeRoll === 0) {
    // OVERSHOOT: shift target proportionally along lastVector (+2 LOW, +3 MEDIUM, +4 HIGH),
    // with a natural lateral slice toward the nearest sideline on straight MEDIUM/HIGH kicks (Audit #10 N2).
    const vec = computeUnitVector(bot.pos, queuedAction.target);
    const rows = gameState.grid?.rows ?? 9;
    const shift = rows >= 13 ? 4 : rows >= 11 ? 3 : 2;
    const sliceDy =
      vec.dy !== 0
        ? vec.dy
        : rows >= 11
          ? bot.pos.y < Math.floor(rows / 2)
            ? -1
            : 1
          : 0;
    return {
      triggered: true,
      mistakeType: MistakeType.OVERSHOOT,
      dropLoose: false,
      action: {
        ...queuedAction,
        target: {
          x: queuedAction.target.x + vec.dx * shift,
          y: queuedAction.target.y + sliceDy * shift,
        },
      },
    };
  }

  if (typeRoll === 1) {
    // WHIFF: convert action to WAIT, keep ball
    return {
      triggered: true,
      mistakeType: MistakeType.WHIFF,
      dropLoose: false,
      action: {
        ...queuedAction,
        action: Action.WAIT,
        target: { ...bot.pos },
      },
    };
  }

  // DOUBLE_TOUCH: convert action to WAIT, drop ball loose on current cell
  return {
    triggered: true,
    mistakeType: MistakeType.DOUBLE_TOUCH,
    dropLoose: true,
    action: {
      ...queuedAction,
      action: Action.WAIT,
      target: { ...bot.pos },
    },
  };
}
