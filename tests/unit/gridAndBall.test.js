import { describe, expect, it } from "vitest";
import {
  Action,
  BotRole,
  GridDensity,
  Team,
} from "../../src/core/contracts.js";
import {
  getBuildOutLineX,
  getGoalRowBounds,
  getGoalieBox,
  getGridConfig,
  gridToWorld,
  isInBounds,
} from "../../src/logic/GridState.js";
import {
  assertBallInBounds,
  computeBallRangeCells,
  createInitialBallState,
  initiateBallFlight,
  takeFlightStepSlice,
  validateBallActionTarget,
} from "../../src/logic/BallLogic.js";
import { EventBus } from "../../src/core/EventBus.js";
import { GameManager } from "../../src/logic/GameManager.js";

describe("GridState & BallLogic Verification (GRID-01, BALL-01, BALL-04, BALL-06)", () => {
  it("GRID-01: Exact goal mouth (centerRow ± 1), 3x3 goalie boxes, grid-aligned build-out lines, and world center (50, 50) across 14x9, 18x11, 22x13", () => {
    const cases = [
      { density: GridDensity.LOW, cols: 14, rows: 9, centerRow: 4, pBox: [0, 2, 3, 5], oBox: [11, 13, 3, 5], pBuild: 5, oBuild: 9 },
      { density: GridDensity.MEDIUM, cols: 18, rows: 11, centerRow: 5, pBox: [0, 2, 4, 6], oBox: [15, 17, 4, 6], pBuild: 6, oBuild: 12 },
      { density: GridDensity.HIGH, cols: 22, rows: 13, centerRow: 6, pBox: [0, 2, 5, 7], oBox: [19, 21, 5, 7], pBuild: 7, oBuild: 15 },
    ];

    for (const c of cases) {
      const cfg = getGridConfig(c.density);
      expect(cfg.cols).toBe(c.cols);
      expect(cfg.rows).toBe(c.rows);

      const mouth = getGoalRowBounds(cfg);
      expect(mouth.centerRow).toBe(c.centerRow);
      expect(mouth.min).toBe(c.centerRow - 1);
      expect(mouth.max).toBe(c.centerRow + 1);

      const pBox = getGoalieBox(cfg, Team.PLAYER);
      expect([pBox.xMin, pBox.xMax, pBox.yMin, pBox.yMax]).toEqual(c.pBox);
      expect(pBox.xMax - pBox.xMin + 1).toBe(3);
      expect(pBox.yMax - pBox.yMin + 1).toBe(3);

      const oBox = getGoalieBox(cfg, Team.OPPONENT);
      expect([oBox.xMin, oBox.xMax, oBox.yMin, oBox.yMax]).toEqual(c.oBox);
      expect(oBox.xMax - oBox.xMin + 1).toBe(3);
      expect(oBox.yMax - oBox.yMin + 1).toBe(3);

      expect(getBuildOutLineX(cfg, Team.PLAYER)).toBe(c.pBuild);
      expect(getBuildOutLineX(cfg, Team.OPPONENT)).toBe(c.oBuild);

      // Exact geometric center of pitch maps to (50, 50)
      const centerWorld = gridToWorld(cfg, { x: (c.cols - 1) / 2, y: (c.rows - 1) / 2 }, 0);
      expect(centerWorld.worldX).toBeCloseTo(50, 5);
      expect(centerWorld.worldZ).toBeCloseTo(50, 5);
    }
  });

  it("BALL-01: Chebyshev range enforced; THROW_IN completes in 1 turn; ground PASS/SHOOT completes in 1-2 turns", () => {
    const grid = getGridConfig(GridDensity.MEDIUM); // 18x11
    expect(computeBallRangeCells(grid.cols, Action.PASS)).toBe(7);
    expect(computeBallRangeCells(grid.cols, Action.SHOOT)).toBe(7);
    expect(computeBallRangeCells(grid.cols, Action.HIGH_KICK)).toBe(5);
    expect(computeBallRangeCells(grid.cols, Action.THROW_IN)).toBe(4);

    // Out of Chebyshev range rejected (dist 8 > 7)
    expect(validateBallActionTarget(grid, { x: 2, y: 5 }, { x: 10, y: 5 }, Action.PASS, Team.PLAYER).valid).toBe(false);
    // Diagonal Chebyshev dist === 7 accepted
    expect(validateBallActionTarget(grid, { x: 2, y: 2 }, { x: 9, y: 9 }, Action.PASS, Team.PLAYER).valid).toBe(true);

    // THROW_IN always completes in 1 turn
    const thrower = { id: "P_FL", team: Team.PLAYER, pos: { x: 5, y: 0 } };
    const throwBall = createInitialBallState(thrower.pos, thrower.id, Team.PLAYER);
    initiateBallFlight(throwBall, thrower, Action.THROW_IN, { x: 9, y: 4 }, grid);
    expect(throwBall.flightTurnsRemaining).toBe(1);
    const tSlice = takeFlightStepSlice(throwBall);
    expect(tSlice.cells.length).toBe(4);
    expect(throwBall.flightTurnsRemaining).toBe(0);

    // Ground PASS at max range (7 cells, speed 5) completes in 2 turns
    const passer = { id: "P_MID", team: Team.PLAYER, pos: { x: 4, y: 5 } };
    const passBall = createInitialBallState(passer.pos, passer.id, Team.PLAYER);
    initiateBallFlight(passBall, passer, Action.PASS, { x: 11, y: 5 }, grid);
    expect(passBall.flightTurnsRemaining).toBe(2);
    expect(takeFlightStepSlice(passBall).cells.length).toBe(5);
    expect(passBall.flightTurnsRemaining).toBe(1);
    expect(takeFlightStepSlice(passBall).cells.length).toBe(2);
    expect(passBall.flightTurnsRemaining).toBe(0);
  });

  it("BALL-06: PitchPoint goal projection (x = -1 / cols) never persists out-of-bounds BallState.pos", () => {
    const bus = new EventBus();
    const gm = new GameManager(bus, { masterSeed: 101 });
    const state = gm.startMatch({
      gridDensity: GridDensity.LOW,
      skipCoinToss: true,
      kickoffTeam: Team.PLAYER,
    });

    // Place player forward right in front of opponent goal, clear opponent goalie away (LOW = 14x9, centerRow = 4)
    state.setPiece = null;
    const fwd = state.bots.find((b) => b.id === "P_FL");
    const oppGk = state.bots.find((b) => b.id === "O_GK");
    fwd.pos = { x: 12, y: 4 };
    oppGk.pos = { x: 13, y: 3 };
    for (const b of state.bots) {
      if (b.id !== fwd.id && b.id !== oppGk.id && b.pos.x >= 11) {
        b.pos = { x: 6, y: 0 };
      }
    }
    state.ball.pos = { x: 12, y: 4 };
    state.ball.ownerBotId = fwd.id;
    state.ball.isPossessed = true;
    state.ball.lastTouchTeam = Team.PLAYER;

    // Target projected goal point x = cols (14), y = 4
    const q = gm.queueAction({
      botId: fwd.id,
      action: Action.SHOOT,
      target: { x: state.grid.cols, y: 4 },
      isExplicitPlayerInput: true,
    });
    expect(q.valid).toBe(true);

    gm.executeRound();
    expect(isInBounds(state.grid, state.ball.pos)).toBe(true);
    expect(() => assertBallInBounds(state.grid, state.ball)).not.toThrow();
  });

  it("BALL-04: HIGH_KICK with dist === 1 still resolves over 2 turns (alt 1 -> alt 0)", () => {
    const grid = getGridConfig(GridDensity.MEDIUM);
    const kicker = { id: "P_MID", team: Team.PLAYER, pos: { x: 6, y: 4 }, role: BotRole.MIDFIELDER };
    const ball = createInitialBallState(kicker.pos, kicker.id, Team.PLAYER);

    initiateBallFlight(ball, kicker, Action.HIGH_KICK, { x: 7, y: 4 }, grid);
    expect(ball.flightTurnsRemaining).toBe(2);
    expect(ball.altitude).toBe(1);

    // Turn 1: arcs aloft at altitude = 1, still 1 turn remaining
    const turn1 = takeFlightStepSlice(ball);
    expect(turn1.landingAltitude).toBe(1);
    expect(ball.altitude).toBe(1);
    expect(ball.flightTurnsRemaining).toBe(1);
    expect(ball.flightPath.length).toBe(1);

    // Turn 2: lands at target cell with altitude = 0
    const turn2 = takeFlightStepSlice(ball);
    expect(turn2.landingAltitude).toBe(0);
    expect(ball.altitude).toBe(0);
    expect(ball.flightTurnsRemaining).toBe(0);
    expect(turn2.cells).toEqual([{ x: 7, y: 4 }]);
  });
});
