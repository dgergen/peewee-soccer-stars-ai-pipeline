import {
  decideAttackingCarrierAction,
  decideOffBallPositioning,
} from "../src/logic/DecisionTree.js";

/**
 * Test-only simulated active-player policy for tests/simRunner.js.
 * Kept strictly under tests/ so test-only AI never ships in the production bundle.
 * Owner: Sub-Agent 4 (Telemetry & Balance Critic Agent)
 */
export function decideSimulatedPlayerAction(gameState, bot, rng) {
  const { ball, setPiece } = gameState;
  if (setPiece && setPiece.takerBotId === bot.id) {
    const act = decideAttackingCarrierAction(gameState, bot, rng, 0.85);
    return { ...act, isExplicitPlayerInput: true };
  }
  if (ball.isPossessed && ball.ownerBotId === bot.id) {
    const act = decideAttackingCarrierAction(gameState, bot, rng, 0.85);
    return { ...act, isExplicitPlayerInput: true };
  }
  const act = decideOffBallPositioning(gameState, bot, rng, true, 0.65);
  return { ...act, isExplicitPlayerInput: true };
}
