import { describe, expect, it } from "vitest";
import {
  Action,
  Difficulty,
  EventType,
  GridDensity,
  SetPieceType,
  Team,
} from "../../src/core/contracts.js";
import { EventBus } from "../../src/core/EventBus.js";
import { RNGService } from "../../src/core/RNGService.js";
import { GameManager } from "../../src/logic/GameManager.js";
import { resolveTurnSteps } from "../../src/logic/ResolutionMath.js";
import { getBotById } from "../../src/logic/BotLogic.js";

function makeCleanState(density = GridDensity.LOW, difficulty = Difficulty.ROOKIE) {
  const bus = new EventBus();
  const gm = new GameManager(bus, { masterSeed: 123 });
  const state = gm.startMatch({ gridDensity: density, difficulty, skipCoinToss: true });
  state.setPiece = null;
  state.turn = 1;
  // Park all bots out of the way in top/bottom corners by default (LOW = 14x9)
  const parkSpots = [
    { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }, { x: 4, y: 0 }, { x: 5, y: 0 },
    { x: 13, y: 8 }, { x: 12, y: 8 }, { x: 11, y: 8 }, { x: 10, y: 8 }, { x: 9, y: 8 }, { x: 8, y: 8 },
  ];
  state.bots.forEach((b, idx) => {
    b.pos = { ...parkSpots[idx] };
    b.queuedAction = null;
    b.isInterceptPositioned = false;
  });
  return { bus, gm, state };
}

describe("ResolutionMath Verification (BALL-02, BALL-03, BALL-05, INTER-01, LOOSE-01, GOAL-01)", () => {
  it("BALL-02: Goalie exact cell = 100% save; max 1 save roll per flight in 3x3 box (50% ground / 40% air, +10% on BLOCK)", () => {
    // 1. Exact cell save = 100% even with RNG forcing roll = 1 (LOW = 14x9, oppBox = 11..13, 3..5)
    const { bus, state } = makeCleanState(GridDensity.LOW);
    const shooter = getBotById(state.bots, "P_FL");
    const oppGk = getBotById(state.bots, "O_GK");
    shooter.pos = { x: 10, y: 4 };
    oppGk.pos = { x: 12, y: 4 };
    state.ball.pos = { x: 10, y: 4 };
    state.ball.ownerBotId = shooter.id;
    state.ball.isPossessed = true;
    state.ball.lastTouchTeam = Team.PLAYER;

    const events = [];
    bus.on(EventType.BALL_GOALIE_SAVED, (e) => events.push(e));

    const lowRollRng = { rollInt: () => 1 };
    resolveTurnSteps(
      state,
      [{ botId: shooter.id, action: Action.SHOOT, target: { x: 14, y: 4 }, isExplicitPlayerInput: true }],
      lowRollRng,
      bus
    );
    expect(events.length).toBe(1);
    expect(events[0].saveType).toBe("EXACT");
    expect(state.ball.ownerBotId).toBe("O_GK");

    // 2. Non-exact 3x3 box save rolls at most ONCE per flight & respects VARSITY 41% (>590) / 51% BLOCK (>490) thresholds
    let goalieRolls = 0;
    const countingRng = {
      rollInt: (min, max, ns) => {
        if (ns === "goalie") {
          goalieRolls += 1;
          return 540; // fails default ground (>590), succeeds BLOCK ground (>490)
        }
        return 1;
      },
    };

    // Without BLOCK (roll 540 <= 590 -> no save, crosses for goal; rolled only ONCE across 3 box cells x=11,12,13)
    const c2 = makeCleanState(GridDensity.LOW, Difficulty.VARSITY);
    const s2 = getBotById(c2.state.bots, "P_FL");
    const gk2 = getBotById(c2.state.bots, "O_GK");
    s2.pos = { x: 10, y: 4 };
    gk2.pos = { x: 13, y: 3 }; // in box (11..13, 3..5), off y=4 line
    c2.state.ball.pos = { x: 10, y: 4 };
    c2.state.ball.ownerBotId = s2.id;
    c2.state.ball.isPossessed = true;
    c2.state.ball.lastTouchTeam = Team.PLAYER;

    resolveTurnSteps(
      c2.state,
      [{ botId: s2.id, action: Action.SHOOT, target: { x: 14, y: 4 }, isExplicitPlayerInput: true }],
      countingRng,
      c2.bus
    );
    expect(goalieRolls).toBe(1);
    expect(c2.state.ball.ownerBotId).not.toBe("O_GK");

    // With BLOCK (roll 540 > 490 -> saved!)
    goalieRolls = 0;
    const c3 = makeCleanState(GridDensity.LOW, Difficulty.VARSITY);
    const s3 = getBotById(c3.state.bots, "P_FL");
    const gk3 = getBotById(c3.state.bots, "O_GK");
    s3.pos = { x: 10, y: 4 };
    gk3.pos = { x: 13, y: 3 };
    c3.state.ball.pos = { x: 10, y: 4 };
    c3.state.ball.ownerBotId = s3.id;
    c3.state.ball.isPossessed = true;
    c3.state.ball.lastTouchTeam = Team.PLAYER;

    resolveTurnSteps(
      c3.state,
      [
        { botId: s3.id, action: Action.SHOOT, target: { x: 14, y: 4 }, isExplicitPlayerInput: true },
        { botId: gk3.id, action: Action.BLOCK, target: { ...gk3.pos }, isExplicitPlayerInput: false },
      ],
      countingRng,
      c3.bus
    );
    expect(goalieRolls).toBe(1);
    expect(c3.state.ball.ownerBotId).toBe("O_GK");
  });

  it("BALL-03: Difficulty-scaled opponent ground intercept (30%/48%/62%) and 20% airborne intercept", () => {
    const runGroundTest = (difficulty, forcedRoll) => {
      const { bus, state } = makeCleanState(GridDensity.LOW, difficulty);
      const passer = getBotById(state.bots, "P_MID");
      const opp = getBotById(state.bots, "O_MID");
      passer.pos = { x: 3, y: 4 };
      opp.pos = { x: 5, y: 4 };
      state.ball.pos = { x: 3, y: 4 };
      state.ball.ownerBotId = passer.id;
      state.ball.isPossessed = true;
      state.ball.lastTouchTeam = Team.PLAYER;

      const rng = { rollInt: () => forcedRoll };
      resolveTurnSteps(
        state,
        [{ botId: passer.id, action: Action.PASS, target: { x: 7, y: 4 }, isExplicitPlayerInput: true }],
        rng,
        bus
      );
      return state.ball.ownerBotId === opp.id;
    };

    // Roll = 600: ROOKIE (>700 false), VARSITY (>520 true); Roll = 450: ALL_STAR (>380 true), VARSITY (>520 false)
    expect(runGroundTest(Difficulty.ROOKIE, 600)).toBe(false);
    expect(runGroundTest(Difficulty.VARSITY, 600)).toBe(true);
    expect(runGroundTest(Difficulty.ALL_STAR, 450)).toBe(true);
    expect(runGroundTest(Difficulty.VARSITY, 450)).toBe(false);

    // Airborne HIGH_KICK: 20% (>800) across all difficulties
    const runAirTest = (forcedRoll) => {
      const { bus, state } = makeCleanState(GridDensity.LOW, Difficulty.ALL_STAR);
      const kicker = getBotById(state.bots, "P_MID");
      const opp = getBotById(state.bots, "O_MID");
      kicker.pos = { x: 2, y: 3 };
      opp.pos = { x: 3, y: 3 };
      state.ball.pos = { x: 2, y: 3 };
      state.ball.ownerBotId = kicker.id;
      state.ball.isPossessed = true;
      state.ball.lastTouchTeam = Team.PLAYER;
      resolveTurnSteps(
        state,
        [{ botId: kicker.id, action: Action.HIGH_KICK, target: { x: 5, y: 3 }, isExplicitPlayerInput: true }],
        { rollInt: () => forcedRoll },
        bus
      );
      return state.ball.ownerBotId === opp.id;
    };
    expect(runAirTest(800)).toBe(false);
    expect(runAirTest(801)).toBe(true);
  });

  it("BALL-05: OOB precedence (Goal > Endline > Sideline) and exact Goal Kick / Corner Kick / Throw-In attribution", () => {
    const rng = new RNGService(7);

    // 1. Diagonal corner exit (x >= cols AND y < 0) -> Endline OOB beats Sideline -> GOAL_KICK for Opponent (player touched last)
    const c1 = makeCleanState(GridDensity.LOW);
    const p1 = getBotById(c1.state.bots, "P_FL");
    p1.pos = { x: 13, y: 0 };
    c1.state.ball.pos = { x: 13, y: 0 };
    c1.state.ball.ownerBotId = p1.id;
    c1.state.ball.isPossessed = true;
    c1.state.ball.lastTouchTeam = Team.PLAYER;
    const r1 = resolveTurnSteps(
      c1.state,
      [{ botId: p1.id, action: Action.SHOOT, target: { x: 14, y: -1 }, isExplicitPlayerInput: true }],
      rng,
      c1.bus
    );
    expect(r1.triggeredSetPiece.type).toBe(SetPieceType.GOAL_KICK);
    expect(r1.triggeredSetPiece.team).toBe(Team.OPPONENT);

    // 2. Endline OOB by Opponent on Opponent's endline -> CORNER_KICK for Player
    const c2 = makeCleanState(GridDensity.LOW);
    const o2 = getBotById(c2.state.bots, "O_DL");
    o2.pos = { x: 13, y: 1 };
    c2.state.ball.pos = { x: 13, y: 1 };
    c2.state.ball.ownerBotId = o2.id;
    c2.state.ball.isPossessed = true;
    c2.state.ball.lastTouchTeam = Team.OPPONENT;
    const r2 = resolveTurnSteps(
      c2.state,
      [{ botId: o2.id, action: Action.SHOOT, target: { x: 14, y: 1 }, isExplicitPlayerInput: false }],
      { rollInt: () => 999 }, // no mistake
      c2.bus
    );
    expect(r2.triggeredSetPiece.type).toBe(SetPieceType.CORNER_KICK);
    expect(r2.triggeredSetPiece.team).toBe(Team.PLAYER);

    // 3. Sideline OOB (0 <= x < cols, y < 0) -> THROW_IN for opposite team
    const c3 = makeCleanState(GridDensity.LOW);
    const p3 = getBotById(c3.state.bots, "P_MID");
    p3.pos = { x: 5, y: 0 };
    c3.state.ball.pos = { x: 5, y: 0 };
    c3.state.ball.ownerBotId = p3.id;
    c3.state.ball.isPossessed = true;
    c3.state.ball.lastTouchTeam = Team.PLAYER;
    const r3 = resolveTurnSteps(
      c3.state,
      [{ botId: p3.id, action: Action.PASS, target: { x: 5, y: -1 }, isExplicitPlayerInput: true }],
      rng,
      c3.bus
    );
    expect(r3.triggeredSetPiece.type).toBe(SetPieceType.THROW_IN);
    expect(r3.triggeredSetPiece.team).toBe(Team.OPPONENT);
  });

  it("INTER-01: INTERCEPT pre-positions in Step 6 before 3A ball flight, cuts off passes (incl. teammate), and skips 3B MOVE", () => {
    const { bus, state } = makeCleanState(GridDensity.LOW);
    const passer = getBotById(state.bots, "P_DL");
    const cutter = getBotById(state.bots, "P_MID");
    const intended = getBotById(state.bots, "P_FL");

    passer.pos = { x: 2, y: 3 };
    cutter.pos = { x: 4, y: 2 }; // dist 1 from intermediate cell (4,3)
    intended.pos = { x: 5, y: 3 };

    state.ball.pos = { x: 2, y: 3 };
    state.ball.ownerBotId = passer.id;
    state.ball.isPossessed = true;
    state.ball.lastTouchTeam = Team.PLAYER;

    resolveTurnSteps(
      state,
      [
        { botId: passer.id, action: Action.PASS, target: { x: 5, y: 3 }, isExplicitPlayerInput: true },
        { botId: cutter.id, action: Action.INTERCEPT, target: { x: 4, y: 3 }, isExplicitPlayerInput: true },
      ],
      new RNGService(5),
      bus
    );

    expect(cutter.isInterceptPositioned).toBe(true);
    expect(cutter.pos).toEqual({ x: 4, y: 3 });
    expect(state.ball.ownerBotId).toBe(cutter.id);
  });

  it("LOOSE-01: +1 momentum occupancy claims, MOVE-away pass-through, MOVE loose cover, and Goalie Box loose-ball protection", () => {
    const rng = new RNGService(9);

    // 1. Teammate queued to MOVE away lets pass pass-through into +1 momentum cell
    const c1 = makeCleanState(GridDensity.LOW);
    const passer = getBotById(c1.state.bots, "P_DL");
    const movingMate = getBotById(c1.state.bots, "P_MID");
    passer.pos = { x: 2, y: 3 };
    movingMate.pos = { x: 4, y: 3 };
    c1.state.ball.pos = { x: 2, y: 3 };
    c1.state.ball.ownerBotId = passer.id;
    c1.state.ball.isPossessed = true;
    c1.state.ball.lastTouchTeam = Team.PLAYER;

    resolveTurnSteps(
      c1.state,
      [
        { botId: passer.id, action: Action.PASS, target: { x: 4, y: 3 }, isExplicitPlayerInput: true },
        { botId: movingMate.id, action: Action.MOVE, target: { x: 4, y: 2 }, isExplicitPlayerInput: true },
      ],
      rng,
      c1.bus
    );
    expect(c1.state.ball.isPossessed).toBe(false);
    expect(c1.state.ball.pos).toEqual({ x: 5, y: 3 }); // +1 momentum along (+1, 0)

    // 2. Uncontested MOVE onto loose ball claims it cleanly (GDD v2.3.2); INTERCEPT retains priority when contested
    const c2 = makeCleanState(GridDensity.LOW);
    const runner = getBotById(c2.state.bots, "P_MID");
    runner.pos = { x: 4, y: 3 };
    c2.state.ball.pos = { x: 5, y: 3 };
    c2.state.ball.isPossessed = false;
    c2.state.ball.ownerBotId = null;

    resolveTurnSteps(
      c2.state,
      [{ botId: runner.id, action: Action.MOVE, target: { x: 5, y: 3 }, isExplicitPlayerInput: true }],
      rng,
      c2.bus
    );
    expect(c2.state.ball.isPossessed).toBe(true);
    expect(c2.state.ball.ownerBotId).toBe(runner.id);

    // 3. Defending Goalie auto-claims loose ball inside own 3x3 box (LOW = 14x9 -> Player box 0..2, 3..5)
    const c3 = makeCleanState(GridDensity.LOW);
    const pGk = getBotById(c3.state.bots, "P_GK");
    pGk.pos = { x: 0, y: 4 };
    c3.state.ball.pos = { x: 2, y: 5 };
    c3.state.ball.isPossessed = false;
    c3.state.ball.ownerBotId = null;

    resolveTurnSteps(c3.state, [], rng, c3.bus);
    expect(c3.state.ball.isPossessed).toBe(true);
    expect(c3.state.ball.ownerBotId).toBe("P_GK");
  });

  it("GOAL-01: Own goals score for opponent; untouched THROW_IN crossing goal -> GOAL_KICK; post-touch clears restriction", () => {
    const rng = new RNGService(15);

    // 1. Own goal: Player kicks into own South Goal (x = -1, y = 4) -> OPPONENT scores
    const c1 = makeCleanState(GridDensity.LOW);
    const pDef = getBotById(c1.state.bots, "P_DL");
    pDef.pos = { x: 1, y: 4 };
    c1.state.ball.pos = { x: 1, y: 4 };
    c1.state.ball.ownerBotId = pDef.id;
    c1.state.ball.isPossessed = true;
    c1.state.ball.lastTouchTeam = Team.PLAYER;

    const r1 = resolveTurnSteps(
      c1.state,
      [{ botId: pDef.id, action: Action.SHOOT, target: { x: -1, y: 4 }, isExplicitPlayerInput: true }],
      rng,
      c1.bus
    );
    expect(r1.goalScored).toBe(true);
    expect(c1.state.score.opponent).toBe(1);
    expect(r1.triggeredSetPiece.type).toBe(SetPieceType.KICKOFF);
    expect(r1.triggeredSetPiece.team).toBe(Team.PLAYER);

    // 2. Untouched THROW_IN crossing goal line -> GOAL_KICK (no goal awarded)
    const c2 = makeCleanState(GridDensity.LOW);
    const thrower = getBotById(c2.state.bots, "P_FL");
    thrower.pos = { x: 12, y: 2 };
    c2.state.ball.pos = { x: 12, y: 2 };
    c2.state.ball.ownerBotId = thrower.id;
    c2.state.ball.isPossessed = true;
    c2.state.ball.lastTouchTeam = Team.PLAYER;

    const r2 = resolveTurnSteps(
      c2.state,
      [{ botId: thrower.id, action: Action.THROW_IN, target: { x: 13, y: 3 }, isExplicitPlayerInput: true }],
      rng,
      c2.bus
    );
    // +1 momentum moves untouched throw-in from (13,3) -> (14,4) inside goal mouth!
    expect(r2.goalScored).toBe(false);
    expect(c2.state.score.player).toBe(0);
    expect(r2.triggeredSetPiece.type).toBe(SetPieceType.GOAL_KICK);
    expect(r2.triggeredSetPiece.team).toBe(Team.OPPONENT);

    // 3. Post-touch clears isUntouchedThrowIn restriction
    const c3 = makeCleanState(GridDensity.LOW);
    const th3 = getBotById(c3.state.bots, "P_FL");
    const recv = getBotById(c3.state.bots, "P_FR");
    th3.pos = { x: 7, y: 0 };
    recv.pos = { x: 8, y: 2 };
    c3.state.ball.pos = { x: 7, y: 0 };
    c3.state.ball.ownerBotId = th3.id;
    c3.state.ball.isPossessed = true;
    c3.state.ball.lastTouchTeam = Team.PLAYER;

    resolveTurnSteps(
      c3.state,
      [{ botId: th3.id, action: Action.THROW_IN, target: { x: 8, y: 2 }, isExplicitPlayerInput: true }],
      rng,
      c3.bus
    );
    expect(c3.state.ball.ownerBotId).toBe(recv.id);
    expect(c3.state.ball.isUntouchedThrowIn).toBe(false);
  });

  it("REGRESSION: Teammate INTERCEPT does not snatch airborne Turn-1 HIGH_KICK; own goalie saves own-goal shot; BallState stays schema-pure", () => {
    const rng = new RNGService(21);

    // 1. Airborne Turn-1 HIGH_KICK flies OVER a teammate queued for INTERCEPT at altitude = 1
    const c1 = makeCleanState(GridDensity.LOW);
    const kicker = getBotById(c1.state.bots, "P_DL");
    const cutter = getBotById(c1.state.bots, "P_MID");
    kicker.pos = { x: 2, y: 3 };
    cutter.pos = { x: 3, y: 3 };
    c1.state.ball.pos = { x: 2, y: 3 };
    c1.state.ball.ownerBotId = kicker.id;
    c1.state.ball.isPossessed = true;
    c1.state.ball.lastTouchTeam = Team.PLAYER;

    resolveTurnSteps(
      c1.state,
      [
        { botId: kicker.id, action: Action.HIGH_KICK, target: { x: 5, y: 3 }, isExplicitPlayerInput: true },
        { botId: cutter.id, action: Action.INTERCEPT, target: { x: 3, y: 3 }, isExplicitPlayerInput: true },
      ],
      rng,
      c1.bus
    );
    expect(c1.state.ball.inFlight).toBe(true);
    expect(c1.state.ball.altitude).toBe(1);
    expect(c1.state.ball.ownerBotId).toBeNull();
    // Schema purity: no private _goalieSaveRolled field attached to BallState
    expect("_goalieSaveRolled" in c1.state.ball).toBe(false);

    // 2. Own-goal shot straight through own Goalie is saved by own Goalie (LOW = 14x9, centerRow = 4)
    const c2 = makeCleanState(GridDensity.LOW);
    const pDef = getBotById(c2.state.bots, "P_DL");
    const pGk = getBotById(c2.state.bots, "P_GK");
    pDef.pos = { x: 2, y: 4 };
    pGk.pos = { x: 0, y: 4 };
    c2.state.ball.pos = { x: 2, y: 4 };
    c2.state.ball.ownerBotId = pDef.id;
    c2.state.ball.isPossessed = true;
    c2.state.ball.lastTouchTeam = Team.PLAYER;

    const r2 = resolveTurnSteps(
      c2.state,
      [{ botId: pDef.id, action: Action.SHOOT, target: { x: -1, y: 4 }, isExplicitPlayerInput: true }],
      rng,
      c2.bus
    );
    expect(r2.goalScored).toBe(false);
    expect(c2.state.ball.ownerBotId).toBe("P_GK");
    expect(c2.state.score.opponent).toBe(0);

    // 3. Audit #1 Softlock Fix: Opponent DOUBLE_TOUCH during active set piece clears setPiece so play resumes!
    const c3 = makeCleanState(GridDensity.LOW);
    const oppTaker = getBotById(c3.state.bots, "O_FL");
    oppTaker.pos = { x: 5, y: 0 };
    c3.state.ball.pos = { x: 5, y: 0 };
    c3.state.ball.ownerBotId = oppTaker.id;
    c3.state.ball.isPossessed = true;
    c3.state.ball.lastTouchTeam = Team.OPPONENT;
    c3.state.setPiece = {
      type: SetPieceType.THROW_IN,
      team: Team.OPPONENT,
      restartPos: { x: 5, y: 0 },
      ballPos: { x: 5, y: 0 },
      takerBotId: oppTaker.id,
      validTakerActions: [Action.THROW_IN, Action.WAIT],
      validNonTakerActions: [Action.MOVE, Action.WAIT],
      positioningComplete: true,
    };
    // Force DOUBLE_TOUCH: roll 0 => 1 (triggers mistake), roll 1 => 2 (DOUBLE_TOUCH)
    const doubleTouchRng = {
      rollInt: (min, max, ns, h, t, id, attempt) => (ns === "mistake" ? (attempt === 0 ? 1 : 2) : 500),
    };
    resolveTurnSteps(
      c3.state,
      [{ botId: oppTaker.id, action: Action.THROW_IN, target: { x: 4, y: 2 }, isExplicitPlayerInput: false }],
      doubleTouchRng,
      c3.bus
    );
    expect(c3.state.ball.isPossessed).toBe(false);
    expect(c3.state.setPiece).toBeNull();

    // 4. Audit 7b: Lead Pass Into Space — runner MOVEing into ground PASS target catches it without +1 overshoot!
    const c4 = makeCleanState(GridDensity.MEDIUM);
    const passer = getBotById(c4.state.bots, "P_MID");
    const runner = getBotById(c4.state.bots, "P_FL");
    passer.pos = { x: 5, y: 4 };
    runner.pos = { x: 7, y: 3 }; // 1 step away from target (7,4)
    c4.state.ball.pos = { x: 5, y: 4 };
    c4.state.ball.ownerBotId = passer.id;
    c4.state.ball.isPossessed = true;
    c4.state.ball.lastTouchTeam = Team.PLAYER;

    resolveTurnSteps(
      c4.state,
      [
        { botId: passer.id, action: Action.PASS, target: { x: 7, y: 4 }, isExplicitPlayerInput: true },
        { botId: runner.id, action: Action.MOVE, target: { x: 7, y: 4 }, isExplicitPlayerInput: true },
      ],
      rng,
      c4.bus
    );
    expect(runner.pos).toEqual({ x: 7, y: 4 });
    expect(c4.state.ball.pos).toEqual({ x: 7, y: 4 });
    expect(c4.state.ball.isPossessed).toBe(true);
    expect(c4.state.ball.ownerBotId).toBe(runner.id);

    // 5. Audit #7 R2: Goalie diving parry on SHOOT (roll >= 880) deflects for attacking CORNER_KICK; flank lunge (roll >= 900) yields THROW_IN
    const c5 = makeCleanState(GridDensity.LOW, Difficulty.VARSITY);
    const shooter5 = getBotById(c5.state.bots, "P_FL");
    const oppGk5 = getBotById(c5.state.bots, "O_GK");
    shooter5.pos = { x: 10, y: 4 };
    oppGk5.pos = { x: 13, y: 3 }; // inside opponent box (11..13, 3..5), off y=4 shot line
    c5.state.ball.pos = { x: 10, y: 4 };
    c5.state.ball.ownerBotId = shooter5.id;
    c5.state.ball.isPossessed = true;
    c5.state.ball.lastTouchTeam = Team.PLAYER;
    const saved5 = [];
    c5.bus.on(EventType.BALL_GOALIE_SAVED, (e) => saved5.push(e));
    const r5 = resolveTurnSteps(
      c5.state,
      [{ botId: shooter5.id, action: Action.SHOOT, target: { x: 14, y: 4 }, isExplicitPlayerInput: true }],
      { rollInt: () => 920 },
      c5.bus
    );
    expect(saved5.length).toBe(1);
    expect(r5.triggeredSetPiece?.type).toBe(SetPieceType.CORNER_KICK);
    expect(r5.triggeredSetPiece?.team).toBe(Team.PLAYER);
    expect(c5.state.ball.pos.x).toBeGreaterThanOrEqual(0);
    expect(c5.state.ball.pos.x).toBeLessThan(c5.state.grid.cols);

    const c6 = makeCleanState(GridDensity.LOW, Difficulty.VARSITY);
    const passer6 = getBotById(c6.state.bots, "P_DL");
    const oppDef6 = getBotById(c6.state.bots, "O_FL");
    passer6.pos = { x: 3, y: 1 };
    oppDef6.pos = { x: 5, y: 1 }; // flank row (outside goal aperture 3..5)
    c6.state.ball.pos = { x: 3, y: 1 };
    c6.state.ball.ownerBotId = passer6.id;
    c6.state.ball.isPossessed = true;
    c6.state.ball.lastTouchTeam = Team.PLAYER;
    const r6 = resolveTurnSteps(
      c6.state,
      [{ botId: passer6.id, action: Action.PASS, target: { x: 7, y: 1 }, isExplicitPlayerInput: true }],
      { rollInt: () => 950 },
      c6.bus
    );
    expect(r6.triggeredSetPiece?.type).toBe(SetPieceType.THROW_IN);
    expect(r6.triggeredSetPiece?.team).toBe(Team.PLAYER);

    // 6. Mid-pass CLAIM onto ball.pos (already in-flight ground pass) & adjacent CLAIM suppressing +1 momentum
    const c7 = makeCleanState(GridDensity.LOW, Difficulty.ROOKIE);
    const claimer7 = getBotById(c7.state.bots, "P_MID");
    claimer7.pos = { x: 5, y: 3 };
    c7.state.ball.pos = { x: 5, y: 4 };
    c7.state.ball.isPossessed = false;
    c7.state.ball.ownerBotId = null;
    c7.state.ball.lastTouchTeam = Team.OPPONENT;
    c7.state.ball.inFlight = true;
    c7.state.ball.altitude = 0;
    c7.state.ball.flightAction = Action.PASS;
    c7.state.ball.flightPath = [{ x: 4, y: 4 }, { x: 3, y: 4 }];
    c7.state.ball.flightSpeedCells = 4;
    c7.state.ball.flightTurnsRemaining = 1;
    c7.state.ball.lastVector = { dx: -1, dy: 0 };

    resolveTurnSteps(
      c7.state,
      [{ botId: claimer7.id, action: Action.INTERCEPT, target: { x: 5, y: 4 }, isExplicitPlayerInput: true }],
      rng,
      c7.bus
    );
    expect(claimer7.pos).toEqual({ x: 5, y: 4 });
    expect(c7.state.ball.inFlight).toBe(false);
    expect(c7.state.ball.isPossessed).toBe(true);
    expect(c7.state.ball.ownerBotId).toBe(claimer7.id);

    // Pass landing loose 1 square away from a CLAIM bot does not overshoot +1 momentum past them
    const c8 = makeCleanState(GridDensity.LOW, Difficulty.ROOKIE);
    const passer8 = getBotById(c8.state.bots, "O_MID");
    const claimer8 = getBotById(c8.state.bots, "P_FL");
    passer8.pos = { x: 8, y: 4 };
    claimer8.pos = { x: 5, y: 3 };
    c8.state.ball.pos = { x: 8, y: 4 };
    c8.state.ball.ownerBotId = passer8.id;
    c8.state.ball.isPossessed = true;
    c8.state.ball.lastTouchTeam = Team.OPPONENT;

    resolveTurnSteps(
      c8.state,
      [
        { botId: passer8.id, action: Action.PASS, target: { x: 5, y: 4 }, isExplicitPlayerInput: false },
        { botId: claimer8.id, action: Action.INTERCEPT, target: { x: 5, y: 3 }, isExplicitPlayerInput: true },
      ],
      { rollInt: () => 999 }, // no opponent mistake
      c8.bus
    );
    expect(c8.state.ball.isPossessed).toBe(true);
    expect(c8.state.ball.ownerBotId).toBe(claimer8.id);
  });
});
