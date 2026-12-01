/**
 * Read-Only Rule Query Bridge for Presentation Layer (Humble Object Boundary).
 * Presentation modules import pure read-only queries here instead of importing src/logic/ directly.
 * Owner: Sub-Agent 1 (Lead Systems & Contract Orchestrator)
 */

export {
  chebyshevDist,
  getBuildOutLineX,
  getGoalRowBounds,
  getGoalieBox,
  gridToWorld,
  isInBounds,
  isInGoalieBox,
} from "../logic/GridState.js";
export {
  computeBallRangeCells,
  validateBallActionTarget,
} from "../logic/BallLogic.js";
export { getValidActionsForBot } from "../logic/BotLogic.js";
export { isCellLegalDuringSetPiece } from "../logic/SetPieceLogic.js";
