import { describe, expect, it } from "vitest";
import {
  Action,
  Difficulty,
  GridDensity,
  Phase,
  SetPieceType,
  Team,
} from "../../src/core/contracts.js";
import { EventBus } from "../../src/core/EventBus.js";
import { RNGService } from "../../src/core/RNGService.js";
import { GameManager } from "../../src/logic/GameManager.js";
import { chebyshevDist, getBuildOutLineX, getMidfieldX, posKey } from "../../src/logic/GridState.js";
import { canBotSteal, getBotById } from "../../src/logic/BotLogic.js";
import { resolveTurnSteps } from "../../src/logic/ResolutionMath.js";
import { applySetPiecePositioning, createSetPiece } from "../../src/logic/SetPieceLogic.js";

describe("BotLogic & SetPieceLogic Verification (STEAL-01, COLL-01, SET-01, SET-02)", () => {
  it("STEAL-01: STEAL valid only vs enemy ground carrier at dist === 1, forbidden vs Goalie in 3x3 box & loose balls; zero cell swap; cooldown through next turn", () => {
    const bus = new EventBus();
    const gm = new GameManager(bus, { masterSeed: 42 });
    const state = gm.startMatch({ gridDensity: GridDensity.LOW, skipCoinToss: true });
    state.setPiece = null;
    state.turn = 3;

    const stealer = getBotById(state.bots, "P_MID");
    const victim = getBotById(state.bots, "O_MID");
    const oppGk = getBotById(state.bots, "O_GK");

    // 1. Forbidden vs loose ball
    stealer.pos = { x: 4, y: 3 };
    victim.pos = { x: 5, y: 3 };
    state.ball.pos = { x: 5, y: 3 };
    state.ball.isPossessed = false;
    state.ball.ownerBotId = null;
    expect(canBotSteal(state, stealer)).toBe(false);

    // 2. Forbidden vs Goalie inside 3x3 box (LOW = 14x9 -> Opponent 3x3 box 11..13, 3..5)
    stealer.pos = { x: 10, y: 4 };
    oppGk.pos = { x: 11, y: 4 };
    state.ball.pos = { x: 11, y: 4 };
    state.ball.isPossessed = true;
    state.ball.ownerBotId = oppGk.id;
    state.ball.lastTouchTeam = Team.OPPONENT;
    expect(canBotSteal(state, stealer)).toBe(false);

    // 3. Valid stationary poke-check vs outfield enemy ground carrier at dist === 1
    stealer.pos = { x: 4, y: 3 };
    victim.pos = { x: 5, y: 4 }; // diagonal Chebyshev dist === 1
    state.ball.pos = { x: 5, y: 4 };
    state.ball.ownerBotId = victim.id;
    state.ball.isPossessed = true;
    state.ball.altitude = 0;
    state.ball.canBeStolen = true;
    state.ball.stealCooldownUntilTurn = 0;
    expect(canBotSteal(state, stealer)).toBe(true);

    resolveTurnSteps(
      state,
      [{ botId: stealer.id, action: Action.STEAL, target: { ...victim.pos }, isExplicitPlayerInput: true }],
      new RNGService(42),
      bus
    );

    // Zero cell swap!
    expect(stealer.pos).toEqual({ x: 4, y: 3 });
    expect(victim.pos).toEqual({ x: 5, y: 4 });
    expect(state.ball.ownerBotId).toBe(stealer.id);
    expect(state.ball.canBeStolen).toBe(false);
    expect(state.ball.stealCooldownUntilTurn).toBe(5); // turn (3) + 2 -> cooldown through turn 4

    // Counter-steal blocked during PLANNING for turn 4 (state.turn = 3, effectiveTurn = 4 < 5)
    state.turn = 3;
    state.phase = Phase.PLANNING;
    expect(canBotSteal(state, victim)).toBe(false);

    // Execute turn 4 -> _enterPlanning() prepares PLANNING for turn 5 and unlocks canBeStolen symmetrically!
    victim.pos = { x: 5, y: 4 }; // keep adjacent at dist === 1
    gm.executeRound(); // executes turn 4, then enters PLANNING for turn 5
    expect(state.turn).toBe(4);
    expect(state.phase).toBe(Phase.PLANNING);
    expect(state.ball.canBeStolen).toBe(true);
    // Symmetric check (Audit N3): BOTH Player & Opponent can legally queue/execute STEAL for turn 5!
    const opponentNextToCarrier = state.bots.find(
      (b) => b.team === Team.OPPONENT && chebyshevDist(b.pos, state.ball.pos) === 1
    );
    if (opponentNextToCarrier && state.ball.ownerBotId?.startsWith("P_")) {
      expect(canBotSteal(state, opponentNextToCarrier)).toBe(true);
    }
  });

  it("COLL-01: Simultaneous target claims resolve by closest-player-to-ball initiative; loser takes 2-Ring BFS cell or WAIT", () => {
    const bus = new EventBus();
    const gm = new GameManager(bus, { masterSeed: 77 });
    const state = gm.startMatch({ gridDensity: GridDensity.LOW, skipCoinToss: true });
    state.setPiece = null;
    state.turn = 2;

    const pBot = getBotById(state.bots, "P_FL");
    const oBot = getBotById(state.bots, "O_DL");
    // Place both equidistant from contested target (5,3), ball near (5,3) -> Player wins initiative
    pBot.pos = { x: 4, y: 3 };
    oBot.pos = { x: 6, y: 3 };
    state.ball.pos = { x: 5, y: 3 };
    state.ball.isPossessed = false;
    state.ball.ownerBotId = null;

    // Move other bots away from (5,3)
    for (const b of state.bots) {
      if (b.id !== pBot.id && b.id !== oBot.id) {
        b.pos = { x: b.team === Team.PLAYER ? 0 : 9, y: (state.bots.indexOf(b) % 6) };
      }
    }

    resolveTurnSteps(
      state,
      [
        { botId: pBot.id, action: Action.MOVE, target: { x: 5, y: 3 }, isExplicitPlayerInput: true },
        { botId: oBot.id, action: Action.MOVE, target: { x: 5, y: 3 }, isExplicitPlayerInput: false },
      ],
      new RNGService(77),
      bus
    );

    // Closest PLAYER bot wins contested cell (5,3); opponent takes Ring-1 BFS fallback without stacking
    expect(pBot.pos).toEqual({ x: 5, y: 3 });
    expect(oBot.pos).not.toEqual({ x: 5, y: 3 });
    expect(chebyshevDist({ x: 5, y: 3 }, oBot.pos)).toBe(1);
  });

  it("SET-01: Kickoff keep-out (dist >= 2), Goal Kick build-out retreat, Corner Kick, Throw-In; no offside/fouls", () => {
    const bus = new EventBus();
    const gm = new GameManager(bus, { masterSeed: 12 });
    const state = gm.startMatch({ gridDensity: GridDensity.MEDIUM, skipCoinToss: true });

    expect(state.rules.offsideEnabled).toBe(false);
    expect(state.rules.foulsEnabled).toBe(false);

    // 1. Kickoff: all defending bots dist >= 2 from kickoff ball
    const kickoffBall = state.setPiece.ballPos;
    for (const b of state.bots.filter((x) => x.team === Team.OPPONENT)) {
      expect(chebyshevDist(b.pos, kickoffBall)).toBeGreaterThanOrEqual(2);
    }

    // 2. Goal Kick Build-Out Retreat: place opponent deep in player's half -> must retreat behind Build-Out Line (x >= 6 on MEDIUM 18x11)
    const oppFwd = getBotById(state.bots, "O_FL");
    oppFwd.pos = { x: 2, y: 5 };
    state.setPiece = createSetPiece(SetPieceType.GOAL_KICK, Team.PLAYER, null, state);
    applySetPiecePositioning(state, bus);
    const buildOutX = getBuildOutLineX(state.grid, Team.PLAYER);
    expect(buildOutX).toBe(6);
    for (const b of state.bots.filter((x) => x.team === Team.OPPONENT)) {
      expect(b.pos.x).toBeGreaterThanOrEqual(buildOutX);
    }

    // 3. Corner Kick: defenders dist >= 2 AND attacking teammates auto-positioned into attacking box shape!
    state.setPiece = createSetPiece(SetPieceType.CORNER_KICK, Team.PLAYER, { x: 17, y: 0 }, state);
    applySetPiecePositioning(state, bus);
    for (const b of state.bots.filter((x) => x.team === Team.OPPONENT)) {
      expect(chebyshevDist(b.pos, state.setPiece.ballPos)).toBeGreaterThanOrEqual(2);
    }
    const attackingBoxMates = state.bots.filter(
      (b) => b.team === Team.PLAYER && b.id !== state.setPiece.takerBotId && !b.isGoalie && b.pos.x >= 13
    );
    expect(attackingBoxMates.length).toBeGreaterThanOrEqual(2);

    // 4. Throw-In: zero stacking, taker on clamped sideline, AND >= 2 teammates auto-positioned within THROW_IN range (<= 4)!
    state.setPiece = createSetPiece(SetPieceType.THROW_IN, Team.PLAYER, { x: 6, y: 0 }, state);
    applySetPiecePositioning(state, bus);
    expect(state.setPiece.ballPos).toEqual({ x: 6, y: 0 });
    expect(new Set(state.bots.map((b) => posKey(b.pos))).size).toBe(12);
    const nearbyThrowTargets = state.bots.filter(
      (b) =>
        b.team === Team.PLAYER &&
        b.id !== state.setPiece.takerBotId &&
        !b.isGoalie &&
        chebyshevDist(b.pos, state.setPiece.ballPos) <= 4
    );
    expect(nearbyThrowTargets.length).toBeGreaterThanOrEqual(2);
  });

  it("SET-02: Exact kickoff ball cell, takerBotId, valid taker/non-taker actions, and conceded-team kickoff across all 3 densities", () => {
    const expected = [
      { density: GridDensity.LOW, pBall: { x: 6, y: 4 }, oBall: { x: 7, y: 4 } },
      { density: GridDensity.MEDIUM, pBall: { x: 8, y: 5 }, oBall: { x: 9, y: 5 } },
      { density: GridDensity.HIGH, pBall: { x: 10, y: 6 }, oBall: { x: 11, y: 6 } },
    ];

    for (const cfg of expected) {
      const bus = new EventBus();
      const gm = new GameManager(bus, { masterSeed: 1 });
      const st = gm.startMatch({
        gridDensity: cfg.density,
        difficulty: Difficulty.ROOKIE,
        skipCoinToss: true,
        kickoffTeam: Team.PLAYER,
      });

      expect(st.setPiece.type).toBe(SetPieceType.KICKOFF);
      expect(st.setPiece.ballPos).toEqual(cfg.pBall);
      expect(st.setPiece.takerBotId).toBe("P_MID");
      expect(st.setPiece.validTakerActions).toEqual([
        Action.PASS,
        Action.SHOOT,
        Action.HIGH_KICK,
        Action.MOVE,
        Action.WAIT,
      ]);
      expect(st.setPiece.validNonTakerActions).toEqual([Action.MOVE, Action.WAIT]);

      // Opponent kickoff (e.g. after Player scores)
      const oppSp = createSetPiece(SetPieceType.KICKOFF, Team.OPPONENT, null, st);
      expect(oppSp.ballPos).toEqual(cfg.oBall);
      expect(oppSp.takerBotId).toBe("O_MID");
    }
  });

  it("REGRESSION (Audit N1 & A1): Stalled player set piece pauses turnsLeft & enforces keep-out on turns 1-2, then Coach gently assists restart on turn 3", () => {
    const bus = new EventBus();
    const gm = new GameManager(bus, { masterSeed: 42 });
    const state = gm.startMatch({
      gridDensity: GridDensity.LOW,
      difficulty: Difficulty.ROOKIE,
      skipCoinToss: true,
      kickoffTeam: Team.PLAYER,
    });

    const initialTurnsLeft = state.turnsLeft;
    const kickoffBall = { ...state.setPiece.ballPos };
    const midX = getMidfieldX(state.grid);

    // Turns 1 & 2 stalled: clock stays paused & every opponent respects kickoff keep-out!
    for (let i = 0; i < 2; i += 1) {
      gm.executeRound();
      expect(state.turnsLeft).toBe(initialTurnsLeft);
      for (const opp of state.bots.filter((b) => b.team === Team.OPPONENT)) {
        expect(opp.pos.x).toBeGreaterThanOrEqual(midX);
        expect(chebyshevDist(opp.pos, kickoffBall)).toBeGreaterThanOrEqual(2);
      }
    }

    // Turn 3 stalled in non-drill match: Coach gently assists the restart so a match never hangs forever!
    gm.executeRound();
    expect(state.setPiece).toBeNull();
    expect(state.turnsLeft).toBe(initialTurnsLeft - 1);
  });
});
