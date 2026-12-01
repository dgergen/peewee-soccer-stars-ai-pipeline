import {
  Action,
  COACH_VOICE_CATALOG,
  CameraMode,
  DEFAULT_RULES,
  Difficulty,
  EventType,
  GAME_STATE_SCHEMA_VERSION,
  GridDensity,
  Phase,
  QUIZ_BANK,
  SP_CONFIG,
  SetPieceType,
  SpiritPointReason,
  Team,
} from "../core/contracts.js";
import { RNGService } from "../core/RNGService.js";
import { PGNLogger } from "../core/PGNLogger.js";
import {
  chebyshevDist,
  createInitialBots,
  getGridConfig,
  isBotInRoleZone,
  oppositeTeam,
} from "./GridState.js";
import { createInitialBallState } from "./BallLogic.js";
import { getBotById, validateQueuedAction } from "./BotLogic.js";
import { applySetPiecePositioning, createSetPiece, getKickoffBallPos } from "./SetPieceLogic.js";
import { computeAllyDefaultIntent, decideAttackingCarrierAction, decideOpponentAction } from "./DecisionTree.js";
import { resolveTurnSteps } from "./ResolutionMath.js";
import { getEffectiveMistakeProbability } from "./MistakeEngine.js";

/**
 * Pure Deterministic GameManager (10-Step Turn Pipeline, Modes, SP Economy, Quizzes, Coach Priority).
 * ZERO Three.js, DOM, or Math.random() references.
 * Owner: Sub-Agent 2 (Grid Physics & U8 Heuristic Agent)
 */
export class GameManager {
  constructor(eventBus, options = {}) {
    this.eventBus = eventBus;
    this.rng = options.rng ?? new RNGService(options.masterSeed ?? 42);
    this.pgnLogger = options.pgnLogger ?? new PGNLogger();
    this.pgnLogger.attachToBus(this.eventBus);
    this.state = null;
    this._askedQuizIds = new Set();
    this._mercyAnnounced = false;
    this._selectedBotId = null;
    this._unsubs = [];
    this._bindUIEvents();
  }

  _bindUIEvents() {
    this._unsubs.push(
      this.eventBus.on(EventType.UI_SELECT_BOT, ({ botId }) => {
        if (!this.state || this.state.phase !== Phase.PLANNING) return;
        this._selectedBotId = botId ?? null;
      }),
      this.eventBus.on(EventType.UI_HIGHLIGHT_BOT_FROM_TABLET, ({ botId }) => {
        if (!this.state) return;
        // Highlights bot without changing cameraMode or viewpointBotId
        this.state.highlightedBotId = botId ?? null;
      }),
      this.eventBus.on(EventType.UI_SWITCH_VIEWPOINT, ({ botId, cameraMode }) => {
        if (!this.state) return;
        if (cameraMode && Object.values(CameraMode).includes(cameraMode)) {
          this.state.cameraMode = cameraMode;
        }
        if (botId !== undefined) {
          this.state.viewpointBotId = botId;
        }
      }),
      this.eventBus.on(EventType.UI_TOGGLE_CAMERA_MODE, ({ cameraMode }) => {
        if (!this.state || !cameraMode) return;
        if (Object.values(CameraMode).includes(cameraMode)) {
          this.state.cameraMode = cameraMode;
          if (cameraMode === CameraMode.FIRST_PERSON && !this.state.viewpointBotId) {
            this.state.viewpointBotId = "P_MID";
          }
        }
      }),
      this.eventBus.on(EventType.UI_QUEUE_ACTION, ({ action }) => {
        this.queueAction(action);
      }),
      this.eventBus.on(EventType.UI_EXECUTE_ROUND, () => {
        this.executeRound();
      }),
      this.eventBus.on(EventType.UI_COIN_TOSS_CALL, ({ call }) => {
        this.resolveCoinToss(call);
      }),
      this.eventBus.on(EventType.UI_QUIZ_ANSWERED, ({ quizId, choiceIndex }) => {
        this.answerQuiz(quizId, choiceIndex);
      })
    );
  }

  dispose() {
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
    this.pgnLogger.detachFromBus();
  }

  getState() {
    return this.state;
  }

  _setPhase(nextPhase) {
    const previous = this.state.phase;
    this.state.phase = nextPhase;
    this.eventBus.emit(EventType.PHASE_CHANGED, {
      previous,
      next: nextPhase,
      setPiece: this.state.setPiece,
    });
  }

  /**
   * Starts a match (DRILL, CAMPAIGN, or FREE_PLAY).
   */
  startMatch(config = {}) {
    const gridDensity = config.gridDensity ?? GridDensity.MEDIUM;
    const difficulty = config.difficulty ?? Difficulty.ROOKIE;
    const gridCfg = getGridConfig(gridDensity);
    const masterSeed = Number.isFinite(config.masterSeed) ? Math.trunc(config.masterSeed) : 42;
    const maxTurnsPerHalf = Number.isInteger(config.maxTurnsPerHalf)
      ? config.maxTurnsPerHalf
      : gridCfg.defaultTurnsPerHalf;
    const mode = config.mode ?? "FREE_PLAY";
    const modeId = config.modeId ?? "custom";
    const cameraMode = config.cameraMode ?? CameraMode.SIDELINE;

    this.rng.setMasterSeed(masterSeed);
    this._askedQuizIds.clear();
    this._mercyAnnounced = false;
    this._selectedBotId = null;
    this._drillObjectiveMet = false;
    this._pendingExplicitHighKick = false;
    this._activeGoalKickFlight = false;
    this._isReplayDrill = Boolean(config.isReplayDrill);
    this._explicitPlayerActionsThisMatch = 0;
    this._lastExplicitActionTurn = -10;
    this._stalledRestartTurns = 0;

    const bots = createInitialBots(gridDensity);
    const grid = {
      cols: gridCfg.cols,
      rows: gridCfg.rows,
      worldLength: 100,
      worldWidth: 100,
    };
    const kickoffBallPos = getKickoffBallPos(grid, Team.PLAYER);
    const ball = createInitialBallState(kickoffBallPos, "P_MID", Team.PLAYER);

    this.state = {
      schemaVersion: GAME_STATE_SCHEMA_VERSION,
      matchId: config.matchId ?? `match_${masterSeed}_${modeId}`,
      masterSeed,
      mode,
      modeId,
      gridDensity,
      difficulty,

      phase: Phase.MATCH_START,
      half: 1,
      turn: 0,
      turnsLeft: maxTurnsPerHalf,
      maxTurnsPerHalf,
      kickoffTeamHalf1: Team.PLAYER,

      score: { player: 0, opponent: 0 },
      matchSpEarned: 0,
      spCaps: {
        lastTriangleTurn: -10,
        trianglesThisHalf: 0,
        lastPositioningTurn: -10,
        positioningThisHalf: 0,
      },
      setPiece: null,
      quiz: null,

      cameraMode,
      viewpointBotId: "P_MID",
      highlightedBotId: null,

      grid,
      ball,
      bots,
      rules: { ...DEFAULT_RULES },
    };

    this.pgnLogger.reset({
      gridDensity,
      difficulty,
      masterSeed,
    });

    if (config.skipCoinToss || mode === "DRILL") {
      const kickoffTeam = config.kickoffTeam ?? Team.PLAYER;
      this.state.kickoffTeamHalf1 = kickoffTeam;
      if (mode === "DRILL") {
        this._setupDrillState(modeId);
      } else {
        this.state.setPiece = createSetPiece(SetPieceType.KICKOFF, kickoffTeam, null, this.state);
        this._enterPreWhistleAndPlanning();
      }
    } else {
      this._setPhase(Phase.COIN_TOSS);
    }

    return this.state;
  }

  _setupDrillState(drillId) {
    if (drillId === "drill_2_buildout") {
      // Drill 2: Goal Kick & Build-Out Line
      // Place an opponent forward deep in player's half before positioning so kid sees build-out retreat
      const oppFwd = getBotById(this.state.bots, "O_FL");
      if (oppFwd) oppFwd.pos = { x: 2, y: 2 };
      this.state.setPiece = createSetPiece(SetPieceType.GOAL_KICK, Team.PLAYER, null, this.state);
      this._enterPreWhistleAndPlanning();
      this._emitCoachVoice("COACH_RULE_BUILDOUT");
      return;
    }

    if (drillId === "drill_3_highkick") {
      // Drill 3: Throw-In & High Kick on Medium grid
      this.state.setPiece = createSetPiece(
        SetPieceType.THROW_IN,
        Team.PLAYER,
        { x: Math.floor(this.state.grid.cols / 2), y: 0 },
        this.state
      );
      this._enterPreWhistleAndPlanning();
      this._emitCoachVoice("COACH_RULE_THROWIN");
      return;
    }

    // Default Drill 1: Passing Triangles & Loose Balls
    this.state.setPiece = createSetPiece(SetPieceType.KICKOFF, Team.PLAYER, null, this.state);
    this._enterPreWhistleAndPlanning();
    this._emitCoachVoice("COACH_WELCOME_SIDELINE");
  }

  resolveCoinToss(call = "HEADS") {
    if (!this.state || this.state.phase !== Phase.COIN_TOSS) return null;
    const roll = this.rng.rollInt(0, 1, "coin_toss", 1, 0, "COIN", 0);
    const result = roll === 0 ? "HEADS" : "TAILS";
    const winner = result === call ? Team.PLAYER : Team.OPPONENT;
    this.state.kickoffTeamHalf1 = winner;
    this.state.setPiece = createSetPiece(SetPieceType.KICKOFF, winner, null, this.state);
    this._enterPreWhistleAndPlanning();

    const welcomeId =
      this.state.cameraMode === CameraMode.FIRST_PERSON
        ? "COACH_WELCOME_FPS"
        : "COACH_WELCOME_SIDELINE";
    this._emitCoachVoice(welcomeId);
    return { call, result, winner };
  }

  _enterPreWhistleAndPlanning() {
    if (this.state.setPiece && !this.state.setPiece.positioningComplete) {
      this._setPhase(Phase.PRE_WHISTLE_SET_PIECE);
      applySetPiecePositioning(this.state, this.eventBus);
    }
    this._enterPlanning();
  }

  _enterPlanning() {
    // Step 1 prep: Reset transient flags & tick steal cooldown symmetrically for upcoming turn (turn + 1)
    // so both Player (during PLANNING) and Opponent AI (during Step 4) unlock STEAL on turn T + 2 (Audit N3)
    const upcomingTurn = this.state.turn + 1;
    if (!this.state.ball.canBeStolen && upcomingTurn >= this.state.ball.stealCooldownUntilTurn) {
      this.state.ball.canBeStolen = true;
    }
    this.state.ball.looseCoverBotId = null;
    for (const bot of this.state.bots) {
      bot.isInterceptPositioned = false;
      bot.queuedAction = null;
      if (bot.team === Team.PLAYER) {
        bot.defaultIntent = computeAllyDefaultIntent(this.state, bot);
      } else {
        bot.defaultIntent = null;
      }
    }
    this._setPhase(Phase.PLANNING);
  }

  queueAction(queuedAction) {
    const reject = (reason) => {
      this.eventBus.emit(EventType.ACTION_REJECTED, {
        botId: queuedAction?.botId ?? "",
        action: queuedAction?.action ?? Action.WAIT,
        reason,
      });
      return { valid: false, reason };
    };

    if (!this.state || this.state.phase !== Phase.PLANNING) {
      return reject("NOT_IN_PLANNING");
    }
    const bot = getBotById(this.state.bots, queuedAction?.botId);
    if (!bot || bot.team !== Team.PLAYER) {
      return reject("NOT_PLAYER_BOT");
    }
    const check = validateQueuedAction(this.state, queuedAction);
    if (!check.valid) return reject(check.reason);

    bot.queuedAction = {
      botId: bot.id,
      action: queuedAction.action,
      target: { x: Math.trunc(queuedAction.target.x), y: Math.trunc(queuedAction.target.y) },
      isExplicitPlayerInput: true,
    };
    return { valid: true };
  }

  didMeetDrillObjective() {
    return this._drillObjectiveMet;
  }

  /**
   * Authoritative bankable SP for SaveManager at MATCH_END (Audit N5: lives in pure logic, not main.js).
   */
  getBankableMatchSp() {
    if (!this.state || this.state.phase !== Phase.MATCH_END) return 0;
    if (this.state.mode === "DRILL") {
      if (!this._drillObjectiveMet || this._isReplayDrill) return 0;
      return this.state.matchSpEarned;
    }
    return this.state.matchSpEarned;
  }

  /**
   * Executes the full 10-Step Deterministic Turn Pipeline.
   */
  executeRound() {
    if (!this.state || this.state.phase !== Phase.PLANNING) return null;

    this.pgnLogger.beginTurnCapture();

    // STEP 1 & 2: Begin turn / tick steal cooldown / ensure set-piece positioning sync
    this.state.turn += 1;
    this.state.ball.looseCoverBotId = null;
    if (!this.state.ball.canBeStolen && this.state.turn >= this.state.ball.stealCooldownUntilTurn) {
      this.state.ball.canBeStolen = true;
    }
    for (const bot of this.state.bots) {
      bot.isInterceptPositioned = false;
    }
    if (this.state.setPiece && !this.state.setPiece.positioningComplete) {
      applySetPiecePositioning(this.state, this.eventBus);
    }

    const activeSetPieceBefore = this.state.setPiece;

    // Collect cells targeted by explicit player passes/throws/lobs (including active multi-turn flights — Audit #9 N1)
    // so unprogrammed teammates standing on those cells hold position to receive the pass instead of jogging away!
    const playerPassTargetKeys = new Set();
    for (const bot of this.state.bots) {
      if (
        bot.team === Team.PLAYER &&
        bot.queuedAction &&
        bot.queuedAction.isExplicitPlayerInput &&
        (bot.queuedAction.action === Action.PASS ||
          bot.queuedAction.action === Action.THROW_IN ||
          bot.queuedAction.action === Action.HIGH_KICK)
      ) {
        playerPassTargetKeys.add(`${bot.queuedAction.target.x},${bot.queuedAction.target.y}`);
      }
    }
    if (
      this.state.ball.inFlight &&
      this.state.ball.lastTouchTeam === Team.PLAYER &&
      this.state.ball.flightPath.length > 0 &&
      (this.state.ball.flightAction === Action.PASS ||
        this.state.ball.flightAction === Action.HIGH_KICK)
    ) {
      const landing = this.state.ball.flightPath[this.state.ball.flightPath.length - 1];
      playerPassTargetKeys.add(`${landing.x},${landing.y}`);
    }

    // STEP 4: COMMIT_ACTIONS — Lock explicit player inputs, fill unprogrammed allies & opponents
    const committedActions = [];
    let hadExplicitActiveOrderThisTurn = false;
    for (const bot of this.state.bots) {
      if (bot.team === Team.PLAYER) {
        if (bot.queuedAction && bot.queuedAction.isExplicitPlayerInput) {
          // Validate once more before commit
          const v = validateQueuedAction(this.state, bot.queuedAction);
          const finalAct = v.valid
            ? { ...bot.queuedAction, target: { ...bot.queuedAction.target } }
            : { botId: bot.id, action: Action.WAIT, target: { ...bot.pos }, isExplicitPlayerInput: true };
          committedActions.push(finalAct);
          // Audit A2: Count ONLY active non-WAIT orders as tactical participation (prevents WAIT-spam SP farming!)
          if (v.valid && finalAct.action !== Action.WAIT) {
            this._explicitPlayerActionsThisMatch += 1;
            hadExplicitActiveOrderThisTurn = true;
          }
        } else if (playerPassTargetKeys.has(`${bot.pos.x},${bot.pos.y}`)) {
          // Unprogrammed teammate is the explicit target of a player's pass -> hold to receive cleanly!
          committedActions.push({
            botId: bot.id,
            action: Action.WAIT,
            target: { ...bot.pos },
            isExplicitPlayerInput: false,
          });
        } else {
          const intent = bot.defaultIntent ?? computeAllyDefaultIntent(this.state, bot);
          const v = validateQueuedAction(this.state, intent);
          committedActions.push(
            v.valid
              ? { ...intent, isExplicitPlayerInput: false }
              : { botId: bot.id, action: Action.WAIT, target: { ...bot.pos }, isExplicitPlayerInput: false }
          );
        }
      } else {
        const oppAct = decideOpponentAction(this.state, bot, this.rng);
        const v = validateQueuedAction(this.state, oppAct);
        committedActions.push(
          v.valid
            ? oppAct
            : { botId: bot.id, action: Action.WAIT, target: { ...bot.pos }, isExplicitPlayerInput: false }
        );
      }
    }
    if (hadExplicitActiveOrderThisTurn) {
      this._lastExplicitActionTurn = this.state.turn;
    }

    // Audit A1: Track stalled player set-piece restarts; after 3 consecutive idle turns, Coach gently assists restart
    // (skip in DRILL mode so Drill 3 never auto-completes without explicit player input!)
    let playerStalledSetPiece = Boolean(
      activeSetPieceBefore &&
        activeSetPieceBefore.team === Team.PLAYER &&
        committedActions.find((a) => a.botId === activeSetPieceBefore.takerBotId)?.action === Action.WAIT
    );

    if (playerStalledSetPiece) {
      this._stalledRestartTurns += 1;
      if (this.state.mode !== "DRILL" && this._stalledRestartTurns >= 3) {
        const takerBot = getBotById(this.state.bots, activeSetPieceBefore.takerBotId);
        if (takerBot) {
          const assistAct = decideAttackingCarrierAction(this.state, takerBot, this.rng, 0.0, "coach_assist");
          const vAssist = validateQueuedAction(this.state, assistAct);
          if (vAssist.valid && assistAct.action !== Action.WAIT) {
            const idx = committedActions.findIndex((a) => a.botId === takerBot.id);
            if (idx >= 0) committedActions[idx] = { ...assistAct, isExplicitPlayerInput: false };
            playerStalledSetPiece = false;
            this._stalledRestartTurns = 0;
          }
        }
      }
    } else {
      this._stalledRestartTurns = 0;
    }

    this.eventBus.emit(EventType.ACTION_COMMITTED, {
      turn: this.state.turn,
      actions: committedActions.map((a) => ({ ...a, target: { ...a.target } })),
    });

    // Track explicit player HIGH_KICK across its 2-turn flight (Drill 3) & Goal Kick release (Drill 2)
    if (
      committedActions.some(
        (a) => a.isExplicitPlayerInput && a.botId.startsWith("P_") && a.action === Action.HIGH_KICK
      )
    ) {
      this._pendingExplicitHighKick = true;
    }
    if (
      activeSetPieceBefore?.type === SetPieceType.GOAL_KICK &&
      activeSetPieceBefore.team === Team.PLAYER &&
      committedActions.some(
        (a) =>
          a.botId === activeSetPieceBefore.takerBotId &&
          a.isExplicitPlayerInput &&
          (a.action === Action.PASS || a.action === Action.HIGH_KICK)
      )
    ) {
      this._activeGoalKickFlight = true;
    }

    // STEPS 5–8: Mistake Engine -> Intercept Pre-Pos -> 3A Ball -> 3B Bots
    const res = resolveTurnSteps(this.state, committedActions, this.rng, this.eventBus);

    // STEP 9: POST_RESOLUTION — Set-piece transitions, SP, Quizzes, 1 Coach voice
    this._setPhase(Phase.POST_TURN_FEEDBACK);

    const coachCandidates = [];

    if (res.goalScored && res.scoringTeam === Team.PLAYER) {
      coachCandidates.push(COACH_VOICE_CATALOG.COACH_GOAL_PLAYER);
    }

    if (res.triggeredSetPiece) {
      this.state.setPiece = res.triggeredSetPiece;
      if (res.triggeredSetPiece.type === SetPieceType.GOAL_KICK) {
        coachCandidates.push(COACH_VOICE_CATALOG.COACH_RULE_BUILDOUT);
      } else if (res.triggeredSetPiece.type === SetPieceType.THROW_IN) {
        coachCandidates.push(COACH_VOICE_CATALOG.COACH_RULE_THROWIN);
      } else if (res.triggeredSetPiece.type === SetPieceType.CORNER_KICK) {
        coachCandidates.push(COACH_VOICE_CATALOG.COACH_RULE_CORNER);
      }
    }

    if (res.mistakeOccurred) {
      coachCandidates.push(COACH_VOICE_CATALOG.COACH_COMEDY_WHIFF);
    }

    if (res.stealOccurred && res.stealTeam === Team.PLAYER) {
      coachCandidates.push(COACH_VOICE_CATALOG.COACH_BALL_STOLEN);
    }

    const { mercyActive } = getEffectiveMistakeProbability(this.state);
    if (mercyActive && !this._mercyAnnounced) {
      this._mercyAnnounced = true;
      coachCandidates.push(COACH_VOICE_CATALOG.COACH_MERCY_ENCOURAGE);
    }

    // Fire restart reminder on the 1st stalled turn (and every 2nd turn thereafter) to avoid repetitive spam
    if (playerStalledSetPiece && this.state.setPiece && this._stalledRestartTurns % 2 === 1) {
      coachCandidates.push(COACH_VOICE_CATALOG.COACH_RESTART_REMINDER);
    }

    // Evaluate Spirit Points (Passing Triangle + Good Positioning)
    const earnedTriangle = this._evaluatePassingTriangleSP();
    if (earnedTriangle) {
      coachCandidates.push(COACH_VOICE_CATALOG.COACH_PRAISE_TRIANGLE);
    }
    if (this._evaluateGoodPositioningSP()) {
      coachCandidates.push(COACH_VOICE_CATALOG.COACH_PRAISE_SPACING);
    }

    const nextTurnsLeft =
      playerStalledSetPiece && this.state.setPiece
        ? this.state.turnsLeft
        : Math.max(0, this.state.turnsLeft - 1);

    // Audit #7 R1 & #8 A8-3: Evaluate Drill objective & Drill 2 Goal Kick retry BEFORE Coach emission
    // so strictly at most 1 COACH_TRIGGER clip emits per turn (replacing any conflicting OOB rule clip).
    let drillCompleteNow = false;
    let drill2ResetNow = false;
    if (this.state.mode === "DRILL" && !this.state.ball.inFlight) {
      const wasGoalKickAttempt = this._activeGoalKickFlight;
      drillCompleteNow = this._isDrillObjectiveMet(res, earnedTriangle);
      this._pendingExplicitHighKick = false;
      this._activeGoalKickFlight = false;
      if (
        !drillCompleteNow &&
        this.state.modeId === "drill_2_buildout" &&
        wasGoalKickAttempt &&
        nextTurnsLeft > 0
      ) {
        this.state.setPiece = createSetPiece(SetPieceType.GOAL_KICK, Team.PLAYER, null, this.state);
        drill2ResetNow = true;
        for (let i = coachCandidates.length - 1; i >= 0; i -= 1) {
          if (coachCandidates[i].id.startsWith("COACH_RULE_")) {
            coachCandidates.splice(i, 1);
          }
        }
        coachCandidates.push(COACH_VOICE_CATALOG.COACH_DRILL2_RETRY);
      }
    } else if (!this.state.ball.inFlight) {
      this._pendingExplicitHighKick = false;
      this._activeGoalKickFlight = false;
    }

    // Emit at most 1 highest-priority (lowest priority number) Coach voice clip per turn
    if (coachCandidates.length > 0) {
      coachCandidates.sort((a, b) => a.priority - b.priority);
      this._emitCoachVoice(coachCandidates[0].id);
    }

    // STEP 10: PGN_AND_CLOCK (Audit N1: pause turnsLeft while player set-piece restart is waiting!)
    this.state.turnsLeft = nextTurnsLeft;
    this.eventBus.emit(EventType.TURN_RESOLVED, {
      turn: this.state.turn,
      half: this.state.half,
      turnsLeft: this.state.turnsLeft,
    });

    // Complete Onboarding Drill immediately when its explicit objective is met
    if (drillCompleteNow) {
      this._drillObjectiveMet = true;
      this.state.quiz = null;
      this._awardMatchEndSP();
      this._setPhase(Phase.MATCH_END);
      return this.pgnLogger.recordTurn(this.state, committedActions);
    }

    // Half-time / Match-end transitions (award match-end SP before recording final PGN turn)
    if (this.state.turnsLeft === 0 && !this.state.ball.inFlight) {
      this.state.quiz = null; // Clear any transient quiz state before half/match modal (Audit High #2)
      if (this.state.mode === "DRILL") {
        // Clock expired without meeting drill objective -> end without awarding completion bonus
        this._setPhase(Phase.MATCH_END);
      } else if (this.state.half === 2) {
        this._awardMatchEndSP();
        this._setPhase(Phase.MATCH_END);
      } else {
        this._setPhase(Phase.HALF_TIME);
      }
      return this.pgnLogger.recordTurn(this.state, committedActions);
    }

    // Trigger dead-ball rule quiz ONLY when the match/drill continues past this turn (fixes Audit High #2 & L-1)
    if (res.triggeredSetPiece && !drill2ResetNow) {
      this._maybeTriggerRuleQuiz(res.triggeredSetPiece.type);
    }

    const pgnRecord = this.pgnLogger.recordTurn(this.state, committedActions);

    // Prepare next turn (positioning any triggered set piece before returning to PLANNING)
    this._enterPreWhistleAndPlanning();
    return pgnRecord;
  }

  startSecondHalf() {
    if (!this.state || this.state.phase !== Phase.HALF_TIME) return;
    this.state.half = 2;
    this.state.turnsLeft = this.state.maxTurnsPerHalf;
    this.state.quiz = null;
    this.state.spCaps.trianglesThisHalf = 0;
    this.state.spCaps.positioningThisHalf = 0;
    const half2KickoffTeam = oppositeTeam(this.state.kickoffTeamHalf1);
    this.state.setPiece = createSetPiece(SetPieceType.KICKOFF, half2KickoffTeam, null, this.state);
    this._enterPreWhistleAndPlanning();
  }

  _awardSP(rawAmount, reason) {
    const remainingCap = Math.max(0, SP_CONFIG.MATCH_HARD_CAP - this.state.matchSpEarned);
    const awarded = Math.min(rawAmount, remainingCap);
    if (awarded <= 0) return 0;
    this.state.matchSpEarned += awarded;
    this.eventBus.emit(EventType.SPIRIT_POINTS_AWARDED, {
      amount: awarded,
      reason,
      totalMatchSp: this.state.matchSpEarned,
    });
    return awarded;
  }

  _evaluatePassingTriangleSP() {
    const { ball, spCaps, turn } = this.state;
    if (
      ball.isPossessed &&
      ball.lastTouchTeam === Team.PLAYER &&
      ball.passChainBotIds.length >= 3 &&
      spCaps.trianglesThisHalf < SP_CONFIG.PASSING_TRIANGLE_MAX_HALF &&
      turn - spCaps.lastTriangleTurn >= SP_CONFIG.PASSING_TRIANGLE_COOLDOWN
    ) {
      spCaps.lastTriangleTurn = turn;
      spCaps.trianglesThisHalf += 1;
      ball.passChainBotIds = ball.ownerBotId ? [ball.ownerBotId] : [];
      return this._awardSP(SP_CONFIG.PASSING_TRIANGLE_AMOUNT, SpiritPointReason.PASSING_TRIANGLE) > 0;
    }
    return false;
  }

  _evaluateGoodPositioningSP() {
    const { bots, grid, gridDensity, spCaps, turn } = this.state;
    // Audit N4: Do not award Good Positioning SP or praise spacing unless the player actively directed bots recently
    if (turn - this._lastExplicitActionTurn > 2) {
      return false;
    }
    if (
      spCaps.positioningThisHalf >= SP_CONFIG.GOOD_POSITIONING_MAX_HALF ||
      turn - spCaps.lastPositioningTurn < SP_CONFIG.GOOD_POSITIONING_COOLDOWN
    ) {
      return false;
    }

    const outfieldPlayers = bots.filter((b) => b.team === Team.PLAYER && !b.isGoalie);
    const inZone = outfieldPlayers.filter((b) => isBotInRoleZone(grid, b));
    const minRequired = gridDensity === GridDensity.LOW ? 3 : 4;
    if (inZone.length < minRequired) return false;

    // Pairwise Chebyshev dist >= 2 among in-zone bots
    for (let i = 0; i < inZone.length; i += 1) {
      for (let j = i + 1; j < inZone.length; j += 1) {
        if (chebyshevDist(inZone[i].pos, inZone[j].pos) < 2) {
          return false;
        }
      }
    }

    spCaps.lastPositioningTurn = turn;
    spCaps.positioningThisHalf += 1;
    return this._awardSP(SP_CONFIG.GOOD_POSITIONING_AMOUNT, SpiritPointReason.GOOD_POSITIONING) > 0;
  }

  _awardMatchEndSP() {
    if (this.state.mode === "DRILL") {
      // Audit N5: Replay drills award 0 SP completion bonus (handled in pure logic, not main.js)
      if (!this._drillObjectiveMet || this._isReplayDrill) return;
      this._awardSP(SP_CONFIG.MATCH_COMPLETION_AMOUNT, SpiritPointReason.MATCH_COMPLETION);
      return;
    }
    // Audit N4: Zero-input matches (mashing Space with < 3 explicit player orders) earn 0 completion SP
    if (this._explicitPlayerActionsThisMatch < 3) return;
    this._awardSP(SP_CONFIG.MATCH_COMPLETION_AMOUNT, SpiritPointReason.MATCH_COMPLETION);
    if (this.state.score.player > this.state.score.opponent) {
      this._awardSP(SP_CONFIG.MATCH_WIN_AMOUNT, SpiritPointReason.MATCH_WIN);
    }
  }

  _maybeTriggerRuleQuiz(setPieceType) {
    if (this.state.quiz?.active) return;
    const template = QUIZ_BANK[setPieceType];
    if (!template || this._askedQuizIds.has(template.quizId)) return;

    this._askedQuizIds.add(template.quizId);
    this.state.quiz = {
      active: true,
      quizId: template.quizId,
      question: template.question,
      choices: [...template.choices],
      correctIndex: template.correctIndex,
      attempts: 0,
    };
    this.eventBus.emit(EventType.QUIZ_TRIGGERED, { quiz: { ...this.state.quiz } });
  }

  answerQuiz(quizId, choiceIndex) {
    if (!this.state || !this.state.quiz || !this.state.quiz.active) {
      return { correct: false, closed: true, spAwarded: 0 };
    }
    if (this.state.quiz.quizId !== quizId) {
      return { correct: false, closed: false, spAwarded: 0 };
    }

    this.state.quiz.attempts += 1;
    const isCorrect = choiceIndex === this.state.quiz.correctIndex;
    if (isCorrect) {
      const isFirstTry = this.state.quiz.attempts === 1;
      const spAwarded = this._awardSP(
        isFirstTry ? SP_CONFIG.QUIZ_FIRST_TRY_AMOUNT : SP_CONFIG.QUIZ_RETRY_AMOUNT,
        isFirstTry ? SpiritPointReason.QUIZ_FIRST_TRY : SpiritPointReason.QUIZ_RETRY
      );
      this.state.quiz.active = false;
      return { correct: true, closed: true, spAwarded };
    }

    // 1 retry allowed per quiz (max 2 attempts total)
    if (this.state.quiz.attempts >= 2) {
      this.state.quiz.active = false;
      return { correct: false, closed: true, spAwarded: 0 };
    }
    return { correct: false, closed: false, spAwarded: 0 };
  }

  _isDrillObjectiveMet(res, earnedTriangle) {
    const id = this.state.modeId;
    if (id === "drill_1_triangles") {
      return earnedTriangle || (res.goalScored && res.scoringTeam === Team.PLAYER);
    }
    if (id === "drill_2_buildout") {
      // Audit #6 P4: Must complete from the Goal Kick itself reaching an outfield teammate past penalty box (x >= 3)
      const owner = getBotById(this.state.bots, this.state.ball.ownerBotId);
      return Boolean(
        this._activeGoalKickFlight &&
          owner &&
          owner.team === Team.PLAYER &&
          !owner.isGoalie &&
          owner.pos.x >= 3 &&
          (res.passCompletedAction === Action.PASS || res.passCompletedAction === Action.HIGH_KICK)
      );
    }
    if (id === "drill_3_highkick") {
      // Audit #6 P4: Must execute an actual 2-turn explicit player HIGH_KICK landing in-bounds in opponent half (or score)
      return (
        (res.goalScored && res.scoringTeam === Team.PLAYER) ||
        (this._pendingExplicitHighKick &&
          !res.triggeredSetPiece &&
          this.state.ball.lastTouchTeam === Team.PLAYER &&
          this.state.ball.pos.x >= Math.floor(this.state.grid.cols / 2))
      );
    }
    return false;
  }

  _emitCoachVoice(voiceId) {
    const entry = COACH_VOICE_CATALOG[voiceId];
    if (!entry) return;
    this.eventBus.emit(EventType.COACH_TRIGGER, {
      voiceId: entry.id,
      priority: entry.priority,
      subtitle: entry.script,
    });
  }
}
