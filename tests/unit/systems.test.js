import { describe, expect, it } from "vitest";
import {
  Action,
  CameraMode,
  COSMETICS_CATALOG,
  Difficulty,
  EventType,
  GridDensity,
  Phase,
  SAVE_STORAGE_KEY,
  Team,
} from "../../src/core/contracts.js";
import { EventBus } from "../../src/core/EventBus.js";
import { RNGService } from "../../src/core/RNGService.js";
import { SaveManager } from "../../src/core/SaveManager.js";
import { GameManager } from "../../src/logic/GameManager.js";
import { evaluateMistake, getEffectiveMistakeProbability } from "../../src/logic/MistakeEngine.js";
import { decideOpponentAction } from "../../src/logic/DecisionTree.js";
import { CoachTabletHUD } from "../../src/presentation/CoachTabletHUD.js";
import { RadialMenu } from "../../src/presentation/RadialMenu.js";
import { getBotById } from "../../src/logic/BotLogic.js";

describe("AI, Spirit Points, PGN, Tablet UI, & Persistence (AI-01, AI-02, SP-01, PGN-01, UI-01, SAVE-01)", () => {
  it("AI-01: Player bots have 0% mistake rate; opponent mistakes apply only to ball-releasing actions; Mercy Rule doubles rate at -3", () => {
    const bus = new EventBus();
    const gm = new GameManager(bus, { masterSeed: 55 });
    const state = gm.startMatch({
      gridDensity: GridDensity.MEDIUM,
      difficulty: Difficulty.ROOKIE,
      skipCoinToss: true,
    });

    const forceTriggerRng = { rollInt: () => 1 }; // Always <= threshold
    const pBot = getBotById(state.bots, "P_MID");
    const oBot = getBotById(state.bots, "O_MID");

    // Player bot NEVER triggers mistake
    const pRes = evaluateMistake(
      state,
      pBot,
      { botId: pBot.id, action: Action.PASS, target: { x: 8, y: 4 }, isExplicitPlayerInput: true },
      forceTriggerRng
    );
    expect(pRes.triggered).toBe(false);

    // Opponent non-ball-releasing action (MOVE) NEVER triggers mistake
    const oMoveRes = evaluateMistake(
      state,
      oBot,
      { botId: oBot.id, action: Action.MOVE, target: { x: 7, y: 4 }, isExplicitPlayerInput: false },
      forceTriggerRng
    );
    expect(oMoveRes.triggered).toBe(false);

    // Opponent ball-releasing action CAN trigger mistake
    const oPassRes = evaluateMistake(
      state,
      oBot,
      { botId: oBot.id, action: Action.PASS, target: { x: 5, y: 4 }, isExplicitPlayerInput: false },
      forceTriggerRng
    );
    expect(oPassRes.triggered).toBe(true);

    // Mercy Rule doubles ROOKIE rate (0.24 -> capped at 0.44) when player trails by >= 3
    expect(getEffectiveMistakeProbability(state).prob).toBeCloseTo(0.24, 5);
    state.score = { player: 0, opponent: 3 };
    const mercy = getEffectiveMistakeProbability(state);
    expect(mercy.mercyActive).toBe(true);
    expect(mercy.prob).toBeCloseTo(0.44, 5);
  });

  it("AI-02: Identical seed + state yields identical AI actions; never overrides explicit player actions", () => {
    const run1 = new GameManager(new EventBus(), { masterSeed: 888 });
    const s1 = run1.startMatch({ gridDensity: GridDensity.MEDIUM, difficulty: Difficulty.VARSITY, skipCoinToss: true });
    const run2 = new GameManager(new EventBus(), { masterSeed: 888 });
    const s2 = run2.startMatch({ gridDensity: GridDensity.MEDIUM, difficulty: Difficulty.VARSITY, skipCoinToss: true });

    const a1 = decideOpponentAction(s1, getBotById(s1.bots, "O_MID"), new RNGService(888));
    const a2 = decideOpponentAction(s2, getBotById(s2.bots, "O_MID"), new RNGService(888));
    expect(a1).toEqual(a2);

    // Explicit player action is NEVER overridden by defaultIntent / AI
    const committed = [];
    const bus3 = new EventBus();
    bus3.on(EventType.ACTION_COMMITTED, (e) => committed.push(...e.actions));
    const gm3 = new GameManager(bus3, { masterSeed: 888 });
    const s3 = gm3.startMatch({ gridDensity: GridDensity.LOW, skipCoinToss: true });
    const mid = getBotById(s3.bots, "P_MID");
    gm3.queueAction({
      botId: mid.id,
      action: Action.WAIT,
      target: { ...mid.pos },
      isExplicitPlayerInput: true,
    });
    gm3.executeRound();
    const midCommitted = committed.find((a) => a.botId === "P_MID");
    expect(midCommitted.action).toBe(Action.WAIT);
    expect(midCommitted.isExplicitPlayerInput).toBe(true);
  });

  it("SP-01: Passing Triangle (3 unique bots, cooldown/cap), Good Positioning zones/caps, and 200 SP match cap enforced", () => {
    const bus = new EventBus();
    const gm = new GameManager(bus, { masterSeed: 33 });
    const state = gm.startMatch({ gridDensity: GridDensity.LOW, skipCoinToss: true });

    // Place 4 player outfield bots cleanly in role zones with pairwise dist >= 2 (LOW = 14x9, midX = 7)
    getBotById(state.bots, "P_DL").pos = { x: 2, y: 1 };
    getBotById(state.bots, "P_DR").pos = { x: 3, y: 7 };
    getBotById(state.bots, "P_MID").pos = { x: 6, y: 4 };
    getBotById(state.bots, "P_FL").pos = { x: 8, y: 2 };
    getBotById(state.bots, "P_FR").pos = { x: 9, y: 6 };
    state.setPiece = null;
    state.ball.ownerBotId = "P_MID";
    state.ball.pos = { x: 6, y: 4 };
    state.ball.isPossessed = true;
    state.ball.lastTouchTeam = Team.PLAYER;
    state.ball.passChainBotIds = ["P_DL", "P_DR", "P_MID"]; // 3 unique player bots!

    // Queue an active BLOCK on P_GK (counts as active player order) and WAIT on outfielders so spacing holds cleanly
    for (const b of state.bots.filter((x) => x.team === Team.PLAYER)) {
      gm.queueAction({
        botId: b.id,
        action: b.isGoalie ? Action.BLOCK : Action.WAIT,
        target: { ...b.pos },
        isExplicitPlayerInput: true,
      });
    }
    gm.executeRound();

    // +10 (Passing Triangle) + 15 (Good Positioning) = 25 SP
    expect(state.matchSpEarned).toBe(25);
    expect(state.spCaps.trianglesThisHalf).toBe(1);
    expect(state.spCaps.positioningThisHalf).toBe(1);

    // Next turn immediately blocked by cooldowns (4-turn & 5-turn)
    state.ball.passChainBotIds = ["P_DL", "P_DR", "P_MID"];
    for (const b of state.bots.filter((x) => x.team === Team.PLAYER)) {
      gm.queueAction({ botId: b.id, action: Action.WAIT, target: { ...b.pos }, isExplicitPlayerInput: true });
    }
    gm.executeRound();
    expect(state.matchSpEarned).toBe(25);

    // 200 SP match hard cap strictly enforced
    state.matchSpEarned = 195;
    const awarded = gm._awardSP(50, "MATCH_COMPLETION");
    expect(awarded).toBe(5);
    expect(state.matchSpEarned).toBe(200);
  });

  it("PGN-01: Repeat run with same seed produces byte-identical canonical PGNFile + FNV-1a hash; scrubbing never mutates GameState", () => {
    const runMatch = (seed) => {
      const bus = new EventBus();
      const gm = new GameManager(bus, { masterSeed: seed });
      gm.startMatch({ gridDensity: GridDensity.LOW, difficulty: Difficulty.ROOKIE, skipCoinToss: true });
      for (let i = 0; i < 6; i += 1) {
        if (gm.getState().phase === Phase.PLANNING) gm.executeRound();
      }
      return { gm, pgnFile: gm.pgnLogger.getPGNFile(), raw: gm.pgnLogger.serializeCanonical() };
    };

    const r1 = runMatch(42);
    const r2 = runMatch(42);
    expect(r1.pgnFile.hash).toMatch(/^[0-9a-f]{8}$/);
    expect(r1.pgnFile.hash).toBe(r2.pgnFile.hash);
    expect(r1.raw).toBe(r2.raw);

    // Scrubbing PreviewState never mutates live GameState
    const liveBefore = JSON.stringify(r1.gm.getState());
    const preview = r1.gm.pgnLogger.getPreviewState(0);
    preview.ball.pos.x = 999;
    preview.bots[0].pos.y = 999;
    expect(JSON.stringify(r1.gm.getState())).toBe(liveBefore);
  });

  it("UI-01: Tilt < -25 deg raises tablet in FPS PLANNING; clicking bot sets highlightedBotId without moving camera; resolution locks inputs & lowers tablet", () => {
    const bus = new EventBus();
    const gm = new GameManager(bus, { masterSeed: 99 });
    const state = gm.startMatch({
      gridDensity: GridDensity.MEDIUM,
      cameraMode: CameraMode.FIRST_PERSON,
      skipCoinToss: true,
    });
    const tablet = new CoachTabletHUD(bus, gm.pgnLogger, null);
    tablet.setGameState(state);

    // Tilt < -25 deg held 100ms (not yet 200ms) -> stays closed
    expect(tablet.updateTilt(-30, 100, state)).toBe(false);
    // Held another 120ms (>= 200ms total) -> raises tablet!
    expect(tablet.updateTilt(-30, 120, state)).toBe(true);
    expect(tablet.isOpen).toBe(true);

    // Manually closing via X / Escape while camera stays tilted down MUST keep tablet closed until tilting back up!
    tablet.close();
    expect(tablet.isOpen).toBe(false);
    expect(tablet.updateTilt(-30, 400, state)).toBe(false);
    expect(tablet.isOpen).toBe(false);
    // Looking back up resets latch, allowing tilt-to-peek again
    tablet.updateTilt(0, 250, state);
    expect(tablet.updateTilt(-30, 250, state)).toBe(true);
    expect(tablet.isOpen).toBe(true);

    // Clicking a bot on tablet sets highlightedBotId WITHOUT changing cameraMode or viewpointBotId
    const prevCamMode = state.cameraMode;
    const prevViewBot = state.viewpointBotId;
    tablet.selectBotToHighlight("P_FL");
    expect(state.highlightedBotId).toBe("P_FL");
    expect(state.cameraMode).toBe(prevCamMode);
    expect(state.viewpointBotId).toBe(prevViewBot);

    // Entering RESOLUTION_3A_BALL auto-lowers tablet and locks inputs
    bus.emit(EventType.PHASE_CHANGED, {
      previous: Phase.PLANNING,
      next: Phase.RESOLUTION_3A_BALL,
      setPiece: null,
    });
    expect(tablet.isOpen).toBe(false);
    expect(tablet.isLocked).toBe(true);
    expect(tablet.toggle()).toBe(false);
    tablet.dispose();
  });

  it("SAVE-01: SP, progression, settings, and COSMETICS_CATALOG purchases persist; corrupt JSON or blocked localStorage recovers safely", () => {
    expect(COSMETICS_CATALOG.length).toBe(20);

    // Mock localStorage
    const store = new Map();
    const mockStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    };

    const sm1 = new SaveManager({ storage: mockStorage });
    sm1.addSpiritPoints(150);
    sm1.completeDrill("drill_1_triangles");
    sm1.completeCampaignMatch(1);
    sm1.updateSettings({ reducedMotion: true, musicVolume: 0.35 });
    const buy = sm1.purchaseCosmetic("chassis_neon_stripe"); // 50 SP
    expect(buy.ok).toBe(true);
    expect(sm1.getState().economy.spiritPoints).toBe(100);

    // Reload from same storage -> full persistence
    const sm2 = new SaveManager({ storage: mockStorage });
    expect(sm2.getState().economy.spiritPoints).toBe(100);
    expect(sm2.getState().cosmetics.ownedIds).toContain("chassis_neon_stripe");
    expect(sm2.getState().cosmetics.equipped.chassis).toBe("chassis_neon_stripe");
    expect(sm2.getState().progression.completedDrills).toContain("drill_1_triangles");
    expect(sm2.getState().progression.completedCampaignMatches).toEqual([1]);
    expect(sm2.getState().settings.reducedMotion).toBe(true);

    // Corrupt JSON recovery
    const toasts = [];
    store.set(SAVE_STORAGE_KEY, "{not valid json!!!");
    const smCorrupt = new SaveManager({ storage: mockStorage, onToast: (m) => toasts.push(m) });
    expect(smCorrupt.getState().economy.spiritPoints).toBe(0);
    expect(toasts.length).toBeGreaterThan(0);

    // Blocked localStorage recovery (session-only fallback)
    const blockedStorage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
    };
    const smBlocked = new SaveManager({ storage: blockedStorage });
    expect(smBlocked.sessionOnly).toBe(true);
    smBlocked.addSpiritPoints(25);
    expect(smBlocked.getState().economy.spiritPoints).toBe(25);
  });

  it("REGRESSION (B3): External/pipeline cosmetics survive load, save, and reload even if catalog fails to register", () => {
    const store = new Map();
    const mockStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    };

    // Session 1: register external cosmetic, buy & equip it
    const sm1 = new SaveManager({ storage: mockStorage });
    sm1.registerExternalCosmetics([
      { id: "headgear_blimp_goggles", category: "headgear", name: "Blimp Goggles", cost: 40 },
    ]);
    sm1.addSpiritPoints(100);
    const buy = sm1.purchaseCosmetic("headgear_blimp_goggles");
    expect(buy.ok).toBe(true);
    expect(sm1.getState().cosmetics.ownedIds).toContain("headgear_blimp_goggles");
    expect(sm1.getState().cosmetics.equipped.headgear).toBe("headgear_blimp_goggles");

    // Session 2: reload WITHOUT registering external cosmetics, trigger a save (e.g. volume change / SP award)
    const sm2 = new SaveManager({ storage: mockStorage });
    expect(sm2.getState().cosmetics.ownedIds).toContain("headgear_blimp_goggles");
    expect(sm2.getState().cosmetics.equipped.headgear).toBe("headgear_blimp_goggles");
    sm2.addSpiritPoints(15); // triggers save() before pipelineContent.json ever loads!

    // Session 3: reload again -> external cosmetic AND new SP both survived intact
    const sm3 = new SaveManager({ storage: mockStorage });
    expect(sm3.getState().economy.spiritPoints).toBe(75);
    expect(sm3.getState().cosmetics.ownedIds).toContain("headgear_blimp_goggles");
    expect(sm3.getState().cosmetics.equipped.headgear).toBe("headgear_blimp_goggles");
  });

  it("REGRESSION: Opponent goal does not fire COACH_GOAL_PLAYER even when player already has score > 0", () => {
    const bus = new EventBus();
    const coachEvents = [];
    bus.on(EventType.COACH_TRIGGER, (e) => coachEvents.push(e));

    const gm = new GameManager(bus, { masterSeed: 42 });
    const state = gm.startMatch({ gridDensity: GridDensity.LOW, skipCoinToss: true });
    state.setPiece = null;
    state.score = { player: 1, opponent: 0 };

    // Player bot kicks accidental own goal (x = -1, y = 4) with own goalie moved out of path (LOW = 14x9)
    const pDef = getBotById(state.bots, "P_DL");
    const pGk = getBotById(state.bots, "P_GK");
    pGk.pos = { x: 0, y: 3 };
    pDef.pos = { x: 1, y: 4 };
    for (const b of state.bots) {
      if (b.id !== pDef.id && b.id !== pGk.id && b.pos.x <= 2) {
        b.pos = { x: 6, y: 0 };
      }
    }
    state.ball.pos = { x: 1, y: 4 };
    state.ball.ownerBotId = pDef.id;
    state.ball.isPossessed = true;
    state.ball.lastTouchTeam = Team.PLAYER;

    gm.queueAction({
      botId: pDef.id,
      action: Action.SHOOT,
      target: { x: -1, y: 4 },
      isExplicitPlayerInput: true,
    });
    gm.executeRound();

    expect(state.score.opponent).toBe(1);
    expect(coachEvents.some((e) => e.voiceId === "COACH_GOAL_PLAYER")).toBe(false);
  });

  it("REGRESSION: Audit fixes — ACTION_REJECTED event, MistakeEngine return shape, Drill 3 non-self-completion, & between-turn PGN capture", () => {
    const bus = new EventBus();
    const rejected = [];
    bus.on(EventType.ACTION_REJECTED, (e) => rejected.push(e));

    const gm = new GameManager(bus, { masterSeed: 42 });
    const state = gm.startMatch({
      mode: "DRILL",
      modeId: "drill_3_highkick",
      gridDensity: GridDensity.MEDIUM,
      difficulty: Difficulty.ROOKIE,
      maxTurnsPerHalf: 3,
      skipCoinToss: true,
    });

    // 1. Invalid order emits ACTION_REJECTED instead of dropping silently
    const bad = gm.queueAction({
      botId: "P_GK",
      action: Action.MOVE,
      target: { x: 10, y: 4 }, // way out of goalie box
      isExplicitPlayerInput: true,
    });
    expect(bad.valid).toBe(false);
    expect(rejected.length).toBe(1);
    expect(rejected[0].botId).toBe("P_GK");

    // 2. MistakeEngine consistent return shape on invalid difficulty
    expect(getEffectiveMistakeProbability({ difficulty: "UNKNOWN", score: { player: 0, opponent: 0 }, rules: { mercyRuleThreshold: 3 } })).toEqual({
      prob: 0,
      mercyActive: false,
    });

    // 3. Drill 3 with ZERO player input does NOT auto-complete itself or award SP!
    // (And clock stays paused on player's Throw-In until the player orders the throw!)
    gm.executeRound();
    expect(state.phase).toBe(Phase.PLANNING);
    expect(gm.didMeetDrillObjective()).toBe(false);
    expect(state.turnsLeft).toBe(3);

    // 4. Audit A1, A2, N4: Zero-input AND WAIT-spam Free Play matches MUST reach MATCH_END and bank 0 SP!
    for (const spamWait of [false, true]) {
      const fpGm = new GameManager(new EventBus(), { masterSeed: 77 });
      fpGm.startMatch({
        mode: "FREE_PLAY",
        gridDensity: GridDensity.LOW,
        difficulty: Difficulty.ROOKIE,
        maxTurnsPerHalf: 5,
        skipCoinToss: true,
        kickoffTeam: Team.OPPONENT,
      });
      let guard = 0;
      while (fpGm.getState().phase !== Phase.MATCH_END && guard++ < 60) {
        const s = fpGm.getState();
        if (s.phase === Phase.HALF_TIME) fpGm.startSecondHalf();
        else if (s.phase === Phase.PLANNING) {
          if (spamWait) {
            const pDl = getBotById(s.bots, "P_DL");
            fpGm.queueAction({ botId: pDl.id, action: Action.WAIT, target: { ...pDl.pos }, isExplicitPlayerInput: true });
          }
          fpGm.executeRound();
        }
      }
      expect(fpGm.getState().phase).toBe(Phase.MATCH_END);
      expect(fpGm.getBankableMatchSp()).toBe(0);
    }

    // 5. Audit N5 & #6 P4: Replay drill awards 0 bankable SP cleanly in GameManager (Drill 2 Goal Kick completion!)
    const replayGm = new GameManager(new EventBus(), { masterSeed: 42 });
    const rs = replayGm.startMatch({
      mode: "DRILL",
      modeId: "drill_2_buildout",
      isReplayDrill: true,
      gridDensity: GridDensity.LOW,
      maxTurnsPerHalf: 6,
      skipCoinToss: true,
    });
    const gkTaker = getBotById(rs.bots, "P_GK");
    const dlMate = getBotById(rs.bots, "P_DL");
    replayGm.queueAction({
      botId: gkTaker.id,
      action: Action.PASS,
      target: { ...dlMate.pos },
      isExplicitPlayerInput: true,
    });
    replayGm.queueAction({
      botId: dlMate.id,
      action: Action.WAIT,
      target: { ...dlMate.pos },
      isExplicitPlayerInput: true,
    });
    replayGm.executeRound();
    expect(replayGm.didMeetDrillObjective()).toBe(true);
    expect(replayGm.getBankableMatchSp()).toBe(0);

    // 6. Audit High #1: Drill 3 completes cleanly when player executes a 2-turn HIGH_KICK into opponent half!
    const d3Gm = new GameManager(new EventBus(), { masterSeed: 42 });
    const d3 = d3Gm.startMatch({
      mode: "DRILL",
      modeId: "drill_3_highkick",
      gridDensity: GridDensity.MEDIUM,
      difficulty: Difficulty.ROOKIE,
      maxTurnsPerHalf: 8,
      skipCoinToss: true,
    });
    d3.setPiece = null;
    const kicker = getBotById(d3.bots, "P_MID");
    const recv = getBotById(d3.bots, "P_FL");
    kicker.pos = { x: 7, y: 5 };
    recv.pos = { x: 11, y: 5 };
    for (const opp of d3.bots.filter((b) => b.team === Team.OPPONENT && !b.isGoalie)) {
      opp.pos = { x: 14, y: 0 };
    }
    d3.ball.pos = { x: 7, y: 5 };
    d3.ball.ownerBotId = kicker.id;
    d3.ball.isPossessed = true;
    d3.ball.lastTouchTeam = Team.PLAYER;

    d3Gm.queueAction({ botId: kicker.id, action: Action.HIGH_KICK, target: { x: 11, y: 5 }, isExplicitPlayerInput: true });
    d3Gm.queueAction({ botId: recv.id, action: Action.WAIT, target: { ...recv.pos }, isExplicitPlayerInput: true });
    d3Gm.executeRound(); // Turn 1: aloft in flight
    expect(d3.ball.inFlight).toBe(true);
    d3Gm.queueAction({ botId: recv.id, action: Action.WAIT, target: { ...recv.pos }, isExplicitPlayerInput: true });
    d3Gm.executeRound(); // Turn 2: lands at (11,5) in opponent half -> Drill 3 completes!
    expect(d3.ball.inFlight).toBe(false);
    expect(d3Gm.didMeetDrillObjective()).toBe(true);
    expect(d3.phase).toBe(Phase.MATCH_END);

    // 7. Audit High #2: Last turn of Half 1 triggering a set piece does NOT leak active quiz into Half 2!
    const qGm = new GameManager(new EventBus(), { masterSeed: 42 });
    const qs = qGm.startMatch({
      mode: "FREE_PLAY",
      gridDensity: GridDensity.LOW,
      difficulty: Difficulty.ROOKIE,
      maxTurnsPerHalf: 1,
      skipCoinToss: true,
    });
    qs.setPiece = null;
    const pMid = getBotById(qs.bots, "P_MID");
    pMid.pos = { x: 12, y: 4 };
    qs.ball.pos = { x: 12, y: 4 };
    qs.ball.ownerBotId = pMid.id;
    qs.ball.isPossessed = true;
    qs.ball.lastTouchTeam = Team.PLAYER;
    for (const b of qs.bots) {
      if (b.id !== pMid.id && b.pos.x >= 11) b.pos = { x: 13, y: 8 };
    }
    qGm.queueAction({ botId: pMid.id, action: Action.SHOOT, target: { x: 14, y: 4 }, isExplicitPlayerInput: true });
    qGm.executeRound();
    expect(qs.phase).toBe(Phase.HALF_TIME);
    expect(qs.quiz).toBeNull();
    qGm.startSecondHalf();
    expect(qs.quiz).toBeNull();

    // 8. Code Review M-1: Out-of-bounds HIGH_KICK in opponent half does NOT falsely complete Drill 3!
    const oobGm = new GameManager(new EventBus(), { masterSeed: 42 });
    const oob = oobGm.startMatch({
      mode: "DRILL",
      modeId: "drill_3_highkick",
      gridDensity: GridDensity.MEDIUM,
      difficulty: Difficulty.ROOKIE,
      maxTurnsPerHalf: 6,
      skipCoinToss: true,
    });
    oob.setPiece = null;
    const oobKicker = getBotById(oob.bots, "P_FL");
    oobKicker.pos = { x: 14, y: 1 };
    for (const b of oob.bots) {
      if (b.id !== oobKicker.id) b.pos = { x: b.team === Team.PLAYER ? 1 : 16, y: 5 };
    }
    oob.ball.pos = { x: 14, y: 1 };
    oob.ball.ownerBotId = oobKicker.id;
    oob.ball.isPossessed = true;
    oob.ball.lastTouchTeam = Team.PLAYER;
    // Lob to (15, 0) -> +1 momentum along (+1, -1) exits sideline at (16, -1) -> Opponent THROW_IN!
    oobGm.queueAction({ botId: oobKicker.id, action: Action.HIGH_KICK, target: { x: 15, y: 0 }, isExplicitPlayerInput: true });
    oobGm.executeRound(); // Turn 1 aloft
    oobGm.executeRound(); // Turn 2 lands at (15,0) and rolls OOB
    expect(oob.ball.inFlight).toBe(false);
    expect(oobGm.didMeetDrillObjective()).toBe(false);
    expect(oob.phase).toBe(Phase.PLANNING);
  });

  it("REGRESSION: Audit #7 R1 — Drill 2 failed Goal Kick auto-resets fresh Goal Kick with Coach hint so child can retry and complete", () => {
    const bus = new EventBus();
    const coachVoices = [];
    bus.on(EventType.COACH_TRIGGER, (e) => coachVoices.push(e.voiceId));

    const gm = new GameManager(bus, { masterSeed: 42 });
    const s = gm.startMatch({
      mode: "DRILL",
      modeId: "drill_2_buildout",
      gridDensity: GridDensity.LOW,
      difficulty: Difficulty.ROOKIE,
      maxTurnsPerHalf: 8,
      skipCoinToss: true,
    });

    // Attempt 1: kick into empty midfield square (6, 4) — misses teammate, 2-turn flight
    const gk = getBotById(s.bots, "P_GK");
    const mid = getBotById(s.bots, "P_MID");
    mid.pos = { x: 5, y: 1 }; // move midfielder away from (6, 4)
    coachVoices.length = 0;
    gm.queueAction({ botId: gk.id, action: Action.PASS, target: { x: 6, y: 4 }, isExplicitPlayerInput: true });
    gm.executeRound(); // Turn 1: ball still in flight
    coachVoices.length = 0;
    if (s.ball.inFlight) {
      gm.executeRound(); // Turn 2: ball lands loose without reaching a teammate
    }

    // Must NOT leave the child stranded: resets a fresh Player GOAL_KICK with strictly 1 COACH_TRIGGER (COACH_DRILL2_RETRY)!
    expect(gm.didMeetDrillObjective()).toBe(false);
    expect(s.phase).toBe(Phase.PLANNING);
    expect(s.setPiece?.type).toBe("GOAL_KICK");
    expect(s.setPiece?.team).toBe(Team.PLAYER);
    expect(s.ball.ownerBotId).toBe("P_GK");
    expect(coachVoices).toEqual(["COACH_DRILL2_RETRY"]);
    // Opponents retreated behind Build-Out Line (x >= 5 on LOW 14x9)
    for (const opp of s.bots.filter((b) => b.team === Team.OPPONENT)) {
      expect(opp.pos.x).toBeGreaterThanOrEqual(5);
    }

    // Attempt 2: short pass to Defender P_DL completes Drill 2 cleanly!
    const dl = getBotById(s.bots, "P_DL");
    dl.pos = { x: 3, y: 2 };
    gm.queueAction({ botId: gk.id, action: Action.PASS, target: { ...dl.pos }, isExplicitPlayerInput: true });
    gm.queueAction({ botId: dl.id, action: Action.WAIT, target: { ...dl.pos }, isExplicitPlayerInput: true });
    gm.executeRound();
    expect(gm.didMeetDrillObjective()).toBe(true);
    expect(s.phase).toBe(Phase.MATCH_END);
    expect(gm.getBankableMatchSp()).toBeGreaterThan(0);
  });

  it("REGRESSION: Audit #9 N1 — Unprogrammed receiver holds across 2-turn PASS, 2-turn HIGH_KICK, and Drill 2 long Goal Kick", () => {
    // 1. 2-turn ground PASS to an unprogrammed teammate (LOW 14x9: speed = 4, dist 5 takes 2 turns)
    const gm1 = new GameManager(new EventBus(), { masterSeed: 1 });
    const s1 = gm1.startMatch({
      mode: "DRILL",
      modeId: "drill_2_buildout",
      gridDensity: GridDensity.LOW,
      difficulty: Difficulty.ROOKIE,
      maxTurnsPerHalf: 8,
      skipCoinToss: true,
    });
    const gk1 = getBotById(s1.bots, "P_GK");
    const fr1 = getBotById(s1.bots, "P_FR"); // Starts at (6, 5), dist 5 from GK (1, 4) -> 2-turn Goal Kick!
    // Clear opponents from exact path so test isolates receiver holding behavior
    for (const opp of s1.bots.filter((b) => b.team === Team.OPPONENT && !b.isGoalie)) {
      opp.pos = { x: 9, y: 0 };
    }
    gm1.queueAction({ botId: gk1.id, action: Action.PASS, target: { ...fr1.pos }, isExplicitPlayerInput: true });
    gm1.executeRound(); // Turn 1: ball mid-flight, FR is unprogrammed and holds at (6, 5)
    expect(s1.ball.inFlight).toBe(true);
    expect(fr1.pos).toEqual({ x: 6, y: 5 });
    expect(fr1.defaultIntent?.action).toBe(Action.WAIT);

    gm1.executeRound(); // Turn 2: FR STILL holds (does NOT chase mid-flight ball) and receives cleanly -> Drill 2 completes!
    expect(s1.ball.inFlight).toBe(false);
    expect(s1.ball.ownerBotId).toBe("P_FR");
    expect(gm1.didMeetDrillObjective()).toBe(true);
    expect(s1.phase).toBe(Phase.MATCH_END);

    // 2. 2-turn HIGH_KICK to an unprogrammed teammate (MEDIUM 18x11)
    const gm2 = new GameManager(new EventBus(), { masterSeed: 7 });
    const s2 = gm2.startMatch({
      mode: "FREE_PLAY",
      gridDensity: GridDensity.MEDIUM,
      difficulty: Difficulty.ROOKIE,
      maxTurnsPerHalf: 10,
      skipCoinToss: true,
    });
    s2.setPiece = null;
    const passer2 = getBotById(s2.bots, "P_MID");
    const recv2 = getBotById(s2.bots, "P_FL");
    passer2.pos = { x: 6, y: 5 };
    recv2.pos = { x: 10, y: 4 };
    for (const opp of s2.bots.filter((b) => b.team === Team.OPPONENT && !b.isGoalie)) {
      opp.pos = { x: 14, y: 0 };
    }
    s2.ball.pos = { x: 6, y: 5 };
    s2.ball.ownerBotId = passer2.id;
    s2.ball.isPossessed = true;
    s2.ball.lastTouchTeam = Team.PLAYER;

    // Queue ONLY the kicker's HIGH_KICK — receiver P_FL is completely unprogrammed!
    gm2.queueAction({ botId: passer2.id, action: Action.HIGH_KICK, target: { x: 10, y: 4 }, isExplicitPlayerInput: true });
    gm2.executeRound(); // Turn 1 aloft
    expect(s2.ball.inFlight).toBe(true);
    expect(recv2.pos).toEqual({ x: 10, y: 4 });
    expect(recv2.defaultIntent?.action).toBe(Action.WAIT);

    gm2.executeRound(); // Turn 2 lands on unprogrammed P_FL
    expect(s2.ball.inFlight).toBe(false);
    expect(s2.ball.isPossessed).toBe(true);
    expect(s2.ball.ownerBotId).toBe("P_FL");
  });

  it("REGRESSION: Audit #10 N4 — First-Person 8-way Move/Claim directional pad maps all 8 directions accurately across camera yaw", () => {
    const bus = new EventBus();
    const gm = new GameManager(bus, { masterSeed: 42 });
    const state = gm.startMatch({
      mode: "FREE_PLAY",
      gridDensity: GridDensity.MEDIUM,
      cameraMode: CameraMode.FIRST_PERSON,
      skipCoinToss: true,
    });
    state.setPiece = null;
    const mid = getBotById(state.bots, "P_MID");
    mid.pos = { x: 8, y: 5 };
    state.viewpointBotId = mid.id;

    // Minimal mock DOM container to verify rendered data-x / data-y compass buttons
    const classes = new Set(["hidden"]);
    const mockRoot = {
      innerHTML: "",
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        contains: (c) => classes.has(c),
      },
      querySelectorAll: () => [],
      querySelector: () => null,
    };

    let yaw = 0; // Looking along +X (Forward = +1,0; Right = 0,+1; Back = -1,0; Left = 0,-1)
    const rm = new RadialMenu(mockRoot, bus, { getFpsYaw: () => yaw });
    rm._gameState = state;
    rm.activeBotId = mid.id;
    rm._handleActionChoice(mid, Action.MOVE);

    expect(classes.has("fps-pad-mode")).toBe(true);
    expect(classes.has("hidden")).toBe(false);
    expect(mockRoot.innerHTML).toContain('data-x="9" data-y="5"  title="Forward"');
    expect(mockRoot.innerHTML).toContain('data-x="8" data-y="6"  title="Right"');
    expect(mockRoot.innerHTML).toContain('data-x="7" data-y="5"  title="Back"');
    expect(mockRoot.innerHTML).toContain('data-x="8" data-y="4"  title="Left"');

    // Rotate camera 90 deg clockwise toward +Z (+y): Forward should now be (8, 6), Right should be (7, 5)
    yaw = Math.PI / 2;
    rm._handleActionChoice(mid, Action.MOVE);
    expect(mockRoot.innerHTML).toContain('data-x="8" data-y="6"  title="Forward"');
    expect(mockRoot.innerHTML).toContain('data-x="7" data-y="5"  title="Right"');
    rm.dispose();
  });
});
