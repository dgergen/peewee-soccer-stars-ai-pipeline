import {
  Action,
  BotRole,
  CAMPAIGN_MATCHES,
  CameraMode,
  Difficulty,
  EventType,
  GridDensity,
  ONBOARDING_DRILLS,
  Phase,
  Team,
} from "./core/contracts.js";
import { EventBus } from "./core/EventBus.js";
import { SaveManager } from "./core/SaveManager.js";
import { GameManager } from "./logic/GameManager.js";
import { ThreeRenderer } from "./presentation/ThreeRenderer.js";
import { CoachTabletHUD } from "./presentation/CoachTabletHUD.js";
import { RadialMenu } from "./presentation/RadialMenu.js";
import { AudioManager } from "./presentation/AudioManager.js";
import { LockerRoom } from "./presentation/LockerRoom.js";
import {
  getPipelineCampaignBrief,
  getPipelineQuiz,
  loadPipelineContent,
} from "./presentation/PipelineContentLoader.js";

/**
 * Main Application Entrypoint — The Sporting Spirit! Peewee Soccer Stars!
 * Strictly enforces Humble Object Pattern: Presentation emits ONLY canonical UI_* events.
 * Owner: Sub-Agent 3 (3D Spatial UI & Child Ergonomics Agent)
 */

const eventBus = new EventBus();
const systemToastEl = document.getElementById("system-toast");
const coachToastEl = document.getElementById("coach-toast");
const coachToastText = document.getElementById("coach-toast-text");
const menuLayer = document.getElementById("menu-layer");
const hudLayer = document.getElementById("hud-layer");
const modalRoot = document.getElementById("modal-root");
const settingsModal = document.getElementById("settings-modal");
const rotateOverlay = document.getElementById("rotate-overlay");
const webglFallback = document.getElementById("webgl-fallback");
const webglFallbackMsg = document.getElementById("webgl-fallback-msg");
const statusBanner = document.getElementById("status-banner");

let coachToastTimer = null;
let systemToastTimer = null;

function showSystemToast(msg) {
  if (!systemToastEl) return;
  systemToastEl.textContent = msg;
  systemToastEl.classList.remove("hidden");
  clearTimeout(systemToastTimer);
  systemToastTimer = setTimeout(() => systemToastEl.classList.add("hidden"), 4200);
}

function showCoachSubtitle(text) {
  if (!coachToastEl || !coachToastText) return;
  coachToastText.textContent = text;
  coachToastEl.classList.remove("hidden");
  clearTimeout(coachToastTimer);
  coachToastTimer = setTimeout(() => coachToastEl.classList.add("hidden"), 4500);
}

const saveManager = new SaveManager({ onToast: showSystemToast });
const gameManager = new GameManager(eventBus);
const audioManager = new AudioManager(eventBus, saveManager, { onSubtitle: showCoachSubtitle });

let selectedBotId = null;
let droneAllowedInMatch = true;
let cameraModeBeforeDrone = CameraMode.SIDELINE;
let activeCampaignMatchNumber = null;
let activeDrillId = null;
let activeTargetingCells = [];
let activeBlockedMoveCells = [];
let activeTargetingAction = null;
let goalScoredThisTurn = false;
let quizDelayTimer = null;
let quizAutoCloseTimer = null;

const ROLE_CHIP_ICON = {
  [BotRole.GOALIE]: "⚓",
  [BotRole.DEFENDER_L]: "🛡️",
  [BotRole.DEFENDER_R]: "🛡️",
  [BotRole.MIDFIELDER]: "🐴",
  [BotRole.FORWARD_L]: "🗡️",
  [BotRole.FORWARD_R]: "🗡️",
};

const QUIZ_ILLUSTRATIONS = {
  quiz_buildout_line: "🧤 🚧 ⚽",
  quiz_throw_in_rule: "🙌 📏 ⚽",
  quiz_corner_kick: "🚩 📐 ⚽",
  quiz_kickoff_rule: "🪙 🏟️ ⚽",
};

const QUIZ_CHOICE_ICONS = {
  quiz_buildout_line: ["🚧", "🧤", "🪑"],
  quiz_throw_in_rule: ["2️⃣", "✋", "🚀"],
  quiz_corner_kick: ["🦶", "📏", "🏟️"],
  quiz_kickoff_rule: ["🏆", "💥", "🤝"],
};

const tabletHUD = new CoachTabletHUD(
  eventBus,
  gameManager.pgnLogger,
  document.getElementById("tablet-root")
);

const renderer = new ThreeRenderer(document.getElementById("canvas-container"), eventBus, {
  reducedMotion: saveManager.getState().settings.reducedMotion,
  onContextLost: (msg) => {
    webglFallbackMsg.textContent = msg;
    webglFallback.classList.remove("hidden");
  },
  onBotClicked: (botId, screenPos) => handleBotClickOnPitch(botId, screenPos),
  onCellClicked: (cell) => {
    radialMenu.handleCellPicked(cell);
    refreshHUD();
  },
});

const radialMenu = new RadialMenu(document.getElementById("radial-menu-root"), eventBus, {
  onStateChange: (locks) => tabletHUD.setInteractionLocks(locks),
  onRequestTargeting: (cells, action, blockedCells = []) => {
    activeTargetingCells = Array.isArray(cells) ? cells : [];
    activeBlockedMoveCells = Array.isArray(blockedCells) ? blockedCells : [];
    activeTargetingAction = action ?? null;
    renderer.setTargetingCells(activeTargetingCells, activeTargetingAction, activeBlockedMoveCells);
    refreshHUD();
  },
  onSound: (sfx) => audioManager.playSFX(sfx),
  getFpsYaw: () => renderer.cameraController?.fpsYaw ?? 0,
});

function handleBotClickOnPitch(botId, screenPos) {
  const state = gameManager.getState();
  if (!state || state.phase !== Phase.PLANNING) return;
  const bot = state.bots.find((b) => b.id === botId);
  if (!bot || bot.team !== Team.PLAYER) return;

  // Audit #8 A8-4: If pass/lob/throw targeting is active and user clicks an in-range teammate, target their cell directly
  const isPassTargeting =
    activeTargetingAction === Action.PASS ||
    activeTargetingAction === Action.HIGH_KICK ||
    activeTargetingAction === Action.THROW_IN;
  if (
    isPassTargeting &&
    bot.id !== selectedBotId &&
    activeTargetingCells.some((c) => c.x === bot.pos.x && c.y === bot.pos.y)
  ) {
    radialMenu.handleCellPicked({ x: bot.pos.x, y: bot.pos.y });
    refreshHUD();
    return;
  }

  if (state.cameraMode === CameraMode.FIRST_PERSON && state.viewpointBotId !== bot.id) {
    eventBus.emit(EventType.UI_SWITCH_VIEWPOINT, {
      botId: bot.id,
      cameraMode: CameraMode.FIRST_PERSON,
    });
    selectedBotId = bot.id;
    // Teleporting between bots in First-Person should NEVER pop up the movement/action menu
    radialMenu.close();
    refreshHUD();
    return;
  }

  selectedBotId = bot.id;
  eventBus.emit(EventType.UI_SELECT_BOT, { botId: bot.id });
  radialMenu.openForBot(state, bot.id, screenPos);
  refreshHUD();
}

function getUrlSeedOverride() {
  try {
    const raw = new URLSearchParams(window.location.search).get("seed");
    if (raw === null || raw.trim() === "") return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function clearActiveModal() {
  clearTimeout(quizDelayTimer);
  quizDelayTimer = null;
  clearTimeout(quizAutoCloseTimer);
  quizAutoCloseTimer = null;
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore TTS cancel errors
    }
  }
  modalRoot.classList.remove("coin-toss-overlay");
  modalRoot.classList.add("hidden");
  modalRoot.innerHTML = "";
}

function startConfiguredMatch(config) {
  clearActiveModal();
  activeCampaignMatchNumber = config.campaignMatchNumber ?? null;
  activeDrillId = config.drillId ?? null;
  droneAllowedInMatch = config.droneUnlocked !== undefined ? config.droneUnlocked : true;
  cameraModeBeforeDrone = config.cameraMode ?? CameraMode.SIDELINE;
  selectedBotId = null;

  const urlSeed = getUrlSeedOverride();
  const state = gameManager.startMatch({
    ...config,
    masterSeed: config.masterSeed ?? urlSeed ?? Math.floor(Date.now() % 100000),
  });

  menuLayer.classList.add("hidden");
  hudLayer.classList.remove("hidden");
  renderer.setReducedMotion(saveManager.getState().settings.reducedMotion);
  renderer.syncMatchScene(state, saveManager.getState().cosmetics.equipped);
  tabletHUD.setGameState(state);
  refreshHUD();

  if (state.phase === Phase.COIN_TOSS) {
    renderCoinTossModal();
  }
}

function refreshHUD() {
  const state = gameManager.getState();
  if (!state) return;

  document.getElementById("score-player").textContent = String(state.score.player);
  document.getElementById("score-opponent").textContent = String(state.score.opponent);
  document.getElementById("half-label").textContent =
    state.mode === "DRILL" ? "CHALKBOARD DRILL" : state.half === 1 ? "1ST HALF" : "2ND HALF";
  document.getElementById("turns-left").textContent = `${state.turnsLeft} TURNS LEFT`;
  document.getElementById("phase-badge").textContent = state.phase.replaceAll("_", " ");
  document.getElementById("sp-count").textContent = String(saveManager.getState().economy.spiritPoints);

  const isPassTargeting =
    activeTargetingAction === Action.PASS ||
    activeTargetingAction === Action.HIGH_KICK ||
    activeTargetingAction === Action.THROW_IN;
  const hasGlowingChip =
    isPassTargeting &&
    state.bots.some(
      (b) =>
        b.team === Team.PLAYER &&
        b.id !== selectedBotId &&
        activeTargetingCells.some((c) => c.x === b.pos.x && c.y === b.pos.y)
    );

  const isFpsMovePadActive =
    state.cameraMode === CameraMode.FIRST_PERSON &&
    radialMenu.activeBotId === state.viewpointBotId &&
    (activeTargetingAction === Action.MOVE || activeTargetingAction === Action.INTERCEPT);

  const isMoveOrClaimTargeting =
    activeTargetingAction === Action.MOVE || activeTargetingAction === Action.INTERCEPT;

  // Set-piece / Targeting / Drill banner (explains airborne High Kick & red keep-out squares!)
  if (
    activeTargetingAction === Action.INTERCEPT &&
    state.ball.inFlight &&
    state.ball.altitude === 1
  ) {
    statusBanner.textContent = "⏳ Ball is flying high in the air — it lands next turn!";
    statusBanner.classList.remove("hidden");
  } else if (isFpsMovePadActive && activeTargetingCells.length > 0) {
    statusBanner.textContent = "🧭 Pick any arrow on the direction pad (or tap a square ahead)!";
    statusBanner.classList.remove("hidden");
  } else if (isMoveOrClaimTargeting && activeBlockedMoveCells.length > 0) {
    const activeBot = state.bots.find((b) => b.id === radialMenu.activeBotId);
    if (activeBot?.isGoalie) {
      statusBanner.textContent = "🧤 Goalie stays inside the 3×3 Penalty Area (red squares are outside the box)!";
    } else if (state.setPiece?.type === "KICKOFF") {
      statusBanner.textContent = "🚧 Kickoff Keep-Out: stay on your half & outside the center circle until the kickoff!";
    } else if (state.setPiece?.type === "GOAL_KICK") {
      statusBanner.textContent = "🚧 Build-Out Line: stay behind the yellow dashed line until the Goal Kick!";
    } else if (state.setPiece?.type === "CORNER_KICK") {
      statusBanner.textContent = "🚧 Corner Keep-Out: stay 2 squares away from the corner ball!";
    } else {
      statusBanner.textContent = "🏃 Tap a blue square to move (red squares are keep-out zones)!";
    }
    statusBanner.classList.remove("hidden");
  } else if (isPassTargeting && activeTargetingCells.length > 0) {
    statusBanner.textContent = hasGlowingChip
      ? "🎯 Tap a glowing teammate chip below or any highlighted square!"
      : "🎯 Tap any highlighted square on the pitch!";
    statusBanner.classList.remove("hidden");
  } else if (state.setPiece) {
    const label = state.setPiece.type.replaceAll("_", " ");
    const teamLabel = state.setPiece.team === Team.PLAYER ? "YOUR" : "OPPONENT";
    statusBanner.textContent = `📣 ${teamLabel} ${label}!`;
    statusBanner.classList.remove("hidden");
  } else if (state.mode === "DRILL") {
    const drill = ONBOARDING_DRILLS.find((d) => d.id === state.modeId);
    statusBanner.textContent = `🎯 ${drill?.objectiveText ?? "Practice your U8 skills!"}`;
    statusBanner.classList.remove("hidden");
  } else {
    statusBanner.classList.add("hidden");
  }

  // Drone toggle visibility (available in Sideline AND First-Person views whenever Drone is enabled!)
  const droneBtn = document.getElementById("btn-drone-toggle");
  if (droneAllowedInMatch) {
    droneBtn.classList.remove("hidden");
    droneBtn.textContent =
      state.cameraMode === CameraMode.DRONE
        ? cameraModeBeforeDrone === CameraMode.SIDELINE
          ? "🎥 SIDELINE"
          : "👀 1ST-PERSON"
        : "🚁 DRONE";
  } else {
    droneBtn.classList.add("hidden");
  }

  const camBtn = document.getElementById("btn-camera-toggle");
  // Enforce Campaign perspective progression (free camera toggle only in FREE_PLAY)
  if (state.mode === "FREE_PLAY") {
    camBtn.classList.remove("hidden");
    const baseMode =
      state.cameraMode === CameraMode.DRONE ? cameraModeBeforeDrone : state.cameraMode;
    camBtn.textContent = baseMode === CameraMode.SIDELINE ? "🎥 1ST-PERSON" : "🎥 SIDELINE";
  } else {
    camBtn.classList.add("hidden");
  }

  const execBtn = document.getElementById("btn-execute-round");
  execBtn.disabled = state.phase !== Phase.PLANNING;

  // Bot quick-select strip with role icons (P5) & First-Person/Sideline direct teammate pass shortcut (P3)
  const botStrip = document.getElementById("bot-strip");
  botStrip.innerHTML = state.bots
    .filter((b) => b.team === Team.PLAYER)
    .map((b) => {
      const code = b.id.split("_")[1];
      const roleIcon = ROLE_CHIP_ICON[b.role] || "🤖";
      const hasBall = state.ball.ownerBotId === b.id ? "⚽" : "";
      const isQueued = b.queuedAction ? "queued" : "";
      const isActive =
        b.id === selectedBotId || (state.cameraMode === CameraMode.FIRST_PERSON && b.id === state.viewpointBotId)
          ? "active"
          : "";
      const canTargetChip =
        isPassTargeting &&
        b.id !== selectedBotId &&
        activeTargetingCells.some((c) => c.x === b.pos.x && c.y === b.pos.y);
      const targetClass = canTargetChip ? "pass-target" : "";
      const badge = canTargetChip ? "🎯" : hasBall;
      const title = canTargetChip ? `Tap to target ${code} directly!` : `Select ${code}`;
      return `<button class="bot-chip ${isActive} ${isQueued} ${targetClass}" data-bot-id="${b.id}" data-pass-target="${canTargetChip ? "1" : ""}" title="${title}" type="button"><span class="bot-chip-icon" aria-hidden="true">${roleIcon}</span><span>${code}${badge}</span></button>`;
    })
    .join("");

  botStrip.querySelectorAll(".bot-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const botId = chip.getAttribute("data-bot-id");
      // Audit #6 P3: While targeting a pass/high-kick/throw-in, tapping an in-range teammate chip targets them directly!
      if (chip.getAttribute("data-pass-target") === "1") {
        const targetBot = gameManager.getState()?.bots.find((b) => b.id === botId);
        if (targetBot) {
          radialMenu.handleCellPicked({ x: targetBot.pos.x, y: targetBot.pos.y });
          refreshHUD();
          return;
        }
      }
      const pos = renderer.getBotScreenPosition(botId);
      handleBotClickOnPitch(botId, pos);
    });
  });

  renderer.updateFromState(state, selectedBotId);
  tabletHUD.setGameState(state);
}

// =========================================================================
// Domain Event Subscriptions (Bank SP on MATCH_END, Action Rejection Feedback, & Modals)
// =========================================================================
eventBus.on(EventType.ACTION_REJECTED, ({ reason }) => {
  const friendly = {
    OUT_OF_RANGE: "Too far! Pick a closer highlighted square.",
    NOT_IN_PLANNING: "Wait for the Planning Phase to give orders!",
    GOALIE_OUTSIDE_BOX: "The Goalie must stay inside the 3×3 Goalie Box!",
    THROWIN_OWN_GOAL_MOUTH: "Can't throw directly into your own goal!",
    STEAL_NOT_ELIGIBLE: "Move right next to an opponent with the ball to Steal!",
    SET_PIECE_KEEP_OUT: "Stay behind the restart keep-out / build-out line until the ball is kicked!",
    ACTION_NOT_ALLOWED: "That action isn't available for this bot right now.",
  };
  showSystemToast(friendly[reason] || `Order couldn't be queued (${reason}).`);
  audioManager.playSFX("whiff");
});

eventBus.on(EventType.SPIRIT_POINTS_AWARDED, () => {
  refreshHUD();
});

eventBus.on(EventType.GOAL_SCORED, () => {
  goalScoredThisTurn = true;
});

eventBus.on(EventType.QUIZ_TRIGGERED, ({ quiz }) => {
  clearTimeout(quizDelayTimer);
  // Audit #6 P2: Never cover the "GOOOAL!" callout & confetti celebration with an instant quiz modal!
  const delayMs = goalScoredThisTurn
    ? saveManager.getState().settings.reducedMotion
      ? 700
      : 2200
    : 0;
  if (delayMs > 0) {
    quizDelayTimer = setTimeout(() => {
      quizDelayTimer = null;
      const st = gameManager.getState();
      if (st?.quiz?.active && st.phase === Phase.PLANNING && menuLayer.classList.contains("hidden")) {
        renderQuizModal(st.quiz);
      }
    }, delayMs);
  } else {
    renderQuizModal(quiz);
  }
});

eventBus.on(EventType.PHASE_CHANGED, ({ next }) => {
  if (next === Phase.HALF_TIME) {
    renderHalfTimeModal();
    refreshHUD();
  } else if (next === Phase.MATCH_END) {
    // Authoritative SP banking calculated in pure logic (GameManager.getBankableMatchSp)
    const spToBank = gameManager.getBankableMatchSp();

    if (activeCampaignMatchNumber) {
      saveManager.completeCampaignMatch(activeCampaignMatchNumber);
    }
    if (activeDrillId && gameManager.didMeetDrillObjective()) {
      saveManager.completeDrill(activeDrillId);
    }
    if (spToBank > 0) {
      saveManager.addSpiritPoints(spToBank);
    }
    renderMatchEndModal(spToBank);
    refreshHUD();
  } else if (next === Phase.PLANNING || next === Phase.COIN_TOSS) {
    refreshHUD();
  }
});

eventBus.on(EventType.ACTION_COMMITTED, () => {
  goalScoredThisTurn = false;
  const lockMs = saveManager.getState().settings.reducedMotion ? 250 : 550;
  tabletHUD.triggerVisualResolutionLock(lockMs);
});
eventBus.on(EventType.UI_QUEUE_ACTION, () => refreshHUD());
eventBus.on(EventType.UI_HIGHLIGHT_BOT_FROM_TABLET, () => refreshHUD());
eventBus.on(EventType.UI_SWITCH_VIEWPOINT, () => refreshHUD());
eventBus.on(EventType.UI_TOGGLE_CAMERA_MODE, () => refreshHUD());

// =========================================================================
// Modals: Coin Toss, Dead-Ball Quiz, Halftime, Match End, Settings
// =========================================================================
function renderCoinTossModal() {
  modalRoot.classList.remove("hidden");
  modalRoot.classList.add("coin-toss-overlay");
  modalRoot.innerHTML = `
    <div class="overlay-card" style="max-width:480px">
      <h2 style="margin:0 0 6px">🪙 Midfield Coin Toss!</h2>
      <p style="margin:0 0 12px">Watch the 3D coin spin above midfield — call it for Half 1 Kickoff!</p>
      <div class="row-flex">
        <button id="toss-heads" class="btn-chunky btn-blue" type="button">🤖 HEADS (Blue Bot)</button>
        <button id="toss-tails" class="btn-chunky btn-orange" type="button">⚽ TAILS (Orange Ball)</button>
      </div>
    </div>
  `;
  modalRoot.querySelector("#toss-heads")?.addEventListener("click", () => {
    modalRoot.classList.remove("coin-toss-overlay");
    modalRoot.classList.add("hidden");
    eventBus.emit(EventType.UI_COIN_TOSS_CALL, { call: "HEADS" });
    refreshHUD();
  });
  modalRoot.querySelector("#toss-tails")?.addEventListener("click", () => {
    modalRoot.classList.remove("coin-toss-overlay");
    modalRoot.classList.add("hidden");
    eventBus.emit(EventType.UI_COIN_TOSS_CALL, { call: "TAILS" });
    refreshHUD();
  });
}

function renderQuizModal(quiz) {
  clearTimeout(quizAutoCloseTimer);
  quizAutoCloseTimer = null;
  modalRoot.classList.remove("coin-toss-overlay");
  modalRoot.classList.remove("hidden");

  const illustration = QUIZ_ILLUSTRATIONS[quiz.quizId] || "🧠 ⚽";
  const choiceIcons = QUIZ_CHOICE_ICONS[quiz.quizId] || ["1️⃣", "2️⃣", "3️⃣"];
  const spokenScript = `${quiz.question} Choice 1: ${quiz.choices[0]} Choice 2: ${quiz.choices[1]} Choice 3: ${quiz.choices[2]}`;
  // Audit #6 P1 & #7 R3: Read quiz question + all 3 choices aloud for early readers via COPPA local-only Coach TTS
  audioManager.playCoachVoice(quiz.quizId, quiz.question, spokenScript);

  modalRoot.innerHTML = `
    <div class="overlay-card" style="max-width:560px">
      <div class="quiz-illustration" aria-hidden="true">${illustration}</div>
      <div class="quiz-header-row">
        <h2 style="margin:0">Coach's Rule Quiz!</h2>
        <button id="btn-quiz-read-aloud" class="btn-small btn-blue" type="button" title="Read question and choices aloud">🔊 READ</button>
      </div>
      <p style="font-size:18px;font-weight:800">${quiz.question}</p>
      <div id="quiz-feedback" style="min-height:26px;color:#FFE047;font-weight:800;margin-bottom:8px"></div>
      <div class="quiz-choices">
        ${quiz.choices
          .map(
            (choice, idx) =>
              `<button class="quiz-choice-btn" data-idx="${idx}" type="button"><span class="quiz-choice-icon" aria-hidden="true">${choiceIcons[idx] || "⚽"}</span><span>${idx + 1}. ${choice}</span></button>`
          )
          .join("")}
      </div>
      <div id="quiz-continue-wrap" class="hidden" style="margin-top:14px">
        <button id="btn-quiz-continue" class="btn-chunky btn-green" type="button">⚽ GOT IT!</button>
      </div>
    </div>
  `;

  modalRoot.querySelector("#btn-quiz-read-aloud")?.addEventListener("click", () => {
    audioManager.playCoachVoice(quiz.quizId, quiz.question, spokenScript);
  });

  const closeQuiz = () => {
    clearTimeout(quizAutoCloseTimer);
    quizAutoCloseTimer = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore TTS cancel errors
      }
    }
    modalRoot.classList.add("hidden");
    refreshHUD();
  };

  modalRoot.querySelector("#btn-quiz-continue")?.addEventListener("click", closeQuiz);

  // Audit #8 A8-1: Update only the icon span so flex alignment and label text stay intact
  const setChoiceStatusIcon = (el, icon) => {
    const iconEl = el?.querySelector(".quiz-choice-icon");
    if (iconEl) iconEl.textContent = icon;
  };

  const buttons = Array.from(modalRoot.querySelectorAll(".quiz-choice-btn"));
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      const idx = Number(btn.getAttribute("data-idx"));
      const prevAttempts = gameManager.getState()?.quiz?.attempts ?? 0;
      eventBus.emit(EventType.UI_QUIZ_ANSWERED, { quizId: quiz.quizId, choiceIndex: idx });
      const activeQuiz = gameManager.getState()?.quiz;
      const feedbackEl = modalRoot.querySelector("#quiz-feedback");
      const isCorrect = idx === quiz.correctIndex;

      if (isCorrect) {
        const spEarned = prevAttempts === 0 ? 25 : 10;
        const pipelineQuiz = getPipelineQuiz(gameManager.getState()?.setPiece?.type);
        const teachBack = pipelineQuiz?.teachBackLine ? ` ${pipelineQuiz.teachBackLine}` : "";
        btn.classList.add("quiz-correct");
        setChoiceStatusIcon(btn, "✅");
        buttons.forEach((b) => {
          b.disabled = true;
        });
        feedbackEl.textContent = `✅ Awesome job, Coach! +${spEarned} Spirit Points!${teachBack}`;
        feedbackEl.style.color = "#4ade80";
        audioManager.playSFX("sparkle");
        modalRoot.querySelector("#quiz-continue-wrap")?.classList.remove("hidden");
        quizAutoCloseTimer = setTimeout(closeQuiz, 2200);
      } else if (activeQuiz && activeQuiz.active) {
        btn.classList.add("quiz-wrong");
        setChoiceStatusIcon(btn, "❌");
        btn.disabled = true;
        feedbackEl.textContent = "❌ Almost! Give it 1 more try for +10 SP!";
        feedbackEl.style.color = "#FFE047";
        audioManager.playSFX("whiff");
      } else {
        // 2nd miss: reveal the true answer in bright green so the child actually learns the rule!
        btn.classList.add("quiz-wrong");
        setChoiceStatusIcon(btn, "❌");
        const correctBtn = modalRoot.querySelector(`.quiz-choice-btn[data-idx="${quiz.correctIndex}"]`);
        if (correctBtn) {
          correctBtn.classList.add("quiz-correct");
          setChoiceStatusIcon(correctBtn, "✅");
        }
        buttons.forEach((b) => {
          b.disabled = true;
        });
        feedbackEl.textContent = "💡 Good try! The right answer is highlighted in green!";
        feedbackEl.style.color = "#FFE047";
        audioManager.playSFX("whiff");
        modalRoot.querySelector("#quiz-continue-wrap")?.classList.remove("hidden");
        quizAutoCloseTimer = setTimeout(closeQuiz, 3200);
      }
      refreshHUD();
    });
  });
}

function renderHalfTimeModal() {
  const s = gameManager.getState();
  modalRoot.classList.remove("hidden");
  modalRoot.innerHTML = `
    <div class="overlay-card" style="max-width:480px">
      <div class="rotate-icon" aria-hidden="true">🍊🥤</div>
      <h2>Half Time!</h2>
      <p style="font-size:22px;font-weight:900">YOU ${s.score.player} — ${s.score.opponent} BOTS</p>
      <p>Grab some orange slices and get ready for Half 2!</p>
      <button id="btn-start-h2" class="btn-chunky btn-green" type="button">⚽ START 2ND HALF</button>
    </div>
  `;
  modalRoot.querySelector("#btn-start-h2")?.addEventListener("click", () => {
    modalRoot.classList.add("hidden");
    gameManager.startSecondHalf();
    refreshHUD();
  });
}

function renderMatchEndModal(bankedSp = null) {
  const s = gameManager.getState();
  const earnedDisplay = bankedSp !== null ? bankedSp : s.matchSpEarned;
  const drillPassed = s.mode !== "DRILL" || gameManager.didMeetDrillObjective();
  const title =
    s.mode === "DRILL"
      ? drillPassed
        ? "Drill Complete! 🌟"
        : "Time's Up — Try Again! 💪"
      : s.score.player > s.score.opponent
        ? "VICTORY! 🏆"
        : s.score.player === s.score.opponent
          ? "GREAT DRAW! 🤝"
          : "GOOD GAME! 💙";

  modalRoot.classList.remove("hidden");
  modalRoot.innerHTML = `
    <div class="overlay-card" style="max-width:500px">
      <div class="rotate-icon" aria-hidden="true">${drillPassed ? "🎉" : "📋"}</div>
      <h2>${title}</h2>
      <p style="font-size:24px;font-weight:900">YOU ${s.score.player} — ${s.score.opponent} BOTS</p>
      <p style="color:#4ade80;font-weight:900">Spirit Points Banked: +${earnedDisplay} SP ✨</p>
      <div class="row-flex" style="margin-top:16px">
        <button id="btn-end-locker" class="btn-chunky btn-purple" type="button">🏆 LOCKER ROOM</button>
        <button id="btn-end-menu" class="btn-chunky btn-blue" type="button">🏠 MAIN MENU</button>
      </div>
    </div>
  `;
  modalRoot.querySelector("#btn-end-menu")?.addEventListener("click", () => {
    modalRoot.classList.add("hidden");
    showMainMenu();
  });
  modalRoot.querySelector("#btn-end-locker")?.addEventListener("click", () => {
    modalRoot.classList.add("hidden");
    showLockerRoom();
  });
}

function renderSettingsModal() {
  const s = saveManager.getState().settings;
  settingsModal.classList.remove("hidden");
  settingsModal.innerHTML = `
    <div class="overlay-card" style="max-width:460px;text-align:left">
      <h2 style="margin-top:0;text-align:center">⚙️ Audio & Accessibility</h2>
      <div class="settings-row">
        <label for="set-music">🎵 Music Volume</label>
        <input id="set-music" type="range" min="0" max="1" step="0.05" value="${s.musicVolume}" />
      </div>
      <div class="settings-row">
        <label for="set-sfx">🔊 SFX Volume</label>
        <input id="set-sfx" type="range" min="0" max="1" step="0.05" value="${s.sfxVolume}" />
      </div>
      <div class="settings-row">
        <label for="set-voice">🧢 Coach Voice</label>
        <input id="set-voice" type="range" min="0" max="1" step="0.05" value="${s.voiceVolume}" />
      </div>
      <div class="settings-row">
        <label for="set-mute">🔇 Mute All</label>
        <input id="set-mute" type="checkbox" ${s.muteAll ? "checked" : ""} />
      </div>
      <div class="settings-row">
        <label for="set-motion">🧘 Reduced Motion</label>
        <input id="set-motion" type="checkbox" ${s.reducedMotion ? "checked" : ""} />
      </div>
      <div class="row-flex" style="margin-top:16px">
        <button id="btn-close-settings" class="btn-chunky btn-blue" type="button">DONE</button>
      </div>
    </div>
  `;

  const sync = () => {
    const updated = saveManager.updateSettings({
      musicVolume: Number(settingsModal.querySelector("#set-music").value),
      sfxVolume: Number(settingsModal.querySelector("#set-sfx").value),
      voiceVolume: Number(settingsModal.querySelector("#set-voice").value),
      muteAll: settingsModal.querySelector("#set-mute").checked,
      reducedMotion: settingsModal.querySelector("#set-motion").checked,
    });
    renderer.setReducedMotion(updated.reducedMotion);
  };

  settingsModal.querySelectorAll("input").forEach((inp) => inp.addEventListener("input", sync));
  settingsModal.querySelector("#btn-close-settings")?.addEventListener("click", () => {
    settingsModal.classList.add("hidden");
  });
}

// =========================================================================
// Top-Level Menu, Campaign, Drills, Free Play, & Locker Room
// =========================================================================
function showMainMenu() {
  hudLayer.classList.add("hidden");
  menuLayer.classList.remove("hidden");
  audioManager.setMusicMode("MENU");
  const save = saveManager.getState();

  menuLayer.innerHTML = `
    <div class="overlay-card">
      <h1 class="menu-title">⚽ The Sporting Spirit! Peewee Soccer Stars! <span class="beta-badge">(Beta)</span></h1>
      <p class="menu-subtitle">U8 6v6 Turn-Based 3D Tactical Soccer • ✨ ${save.economy.spiritPoints} SP</p>

      <div class="menu-grid">
        <div class="mode-card">
          <h3>📋 Coach's Sideline Chalkboard</h3>
          <p>3 friendly non-punitive drills teaching Passing Triangles, the Build-Out Line, and High Kicks.</p>
          <button id="menu-drills" class="btn-chunky btn-green" type="button">PLAY DRILLS (${save.progression.completedDrills.length}/3)</button>
        </div>

        <div class="mode-card">
          <h3>🏆 Peewee Season Campaign</h3>
          <p>5 progressive matches from Rookie Sideline View to the All-Star First-Person Championship!</p>
          <button id="menu-campaign" class="btn-chunky btn-blue" type="button">SEASON (${save.progression.completedCampaignMatches.length}/5)</button>
        </div>

        <div class="mode-card">
          <h3>🎮 Custom Free Play</h3>
          <p>Pick your own Grid Density, AI Difficulty, Half Length, and Camera Perspective.</p>
          <button id="menu-freeplay" class="btn-chunky btn-orange" type="button">FREE PLAY</button>
        </div>
      </div>

      <div class="row-flex">
        <button id="menu-locker" class="btn-chunky btn-purple" type="button">🤖 LOCKER ROOM (${save.economy.spiritPoints} SP)</button>
        <button id="menu-settings" class="btn-chunky btn-cam" type="button">⚙️ AUDIO & MOTION</button>
      </div>
    </div>
  `;

  menuLayer.querySelector("#menu-drills")?.addEventListener("click", showDrillsMenu);
  menuLayer.querySelector("#menu-campaign")?.addEventListener("click", showCampaignMenu);
  menuLayer.querySelector("#menu-freeplay")?.addEventListener("click", showFreePlayMenu);
  menuLayer.querySelector("#menu-locker")?.addEventListener("click", () => showLockerRoom());
  menuLayer.querySelector("#menu-settings")?.addEventListener("click", renderSettingsModal);
}

function showDrillsMenu() {
  const done = saveManager.getState().progression.completedDrills;
  menuLayer.innerHTML = `
    <div class="overlay-card">
      <h2 class="menu-title">📋 Coach's Sideline Chalkboard</h2>
      <div class="menu-grid">
        ${ONBOARDING_DRILLS.map(
          (d) => `
            <div class="mode-card">
              <h3>${done.includes(d.id) ? "✅ " : ""}${d.title}</h3>
              <p>${d.description}</p>
              <button class="btn-chunky btn-green drill-start-btn" data-id="${d.id}" type="button">START DRILL</button>
            </div>
          `
        ).join("")}
      </div>
      <button id="back-main" class="btn-chunky btn-cam" type="button">⬅ BACK</button>
    </div>
  `;
  menuLayer.querySelector("#back-main")?.addEventListener("click", showMainMenu);
  menuLayer.querySelectorAll(".drill-start-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const drill = ONBOARDING_DRILLS.find((d) => d.id === btn.getAttribute("data-id"));
      if (drill) {
        startConfiguredMatch({
          mode: "DRILL",
          modeId: drill.id,
          drillId: drill.id,
          isReplayDrill: saveManager.isDrillCompleted(drill.id),
          gridDensity: drill.gridDensity,
          difficulty: drill.difficulty,
          cameraMode: drill.cameraMode,
          droneUnlocked: true,
          maxTurnsPerHalf: drill.turns,
          skipCoinToss: true,
        });
      }
    });
  });
}

function showCampaignMenu() {
  const done = saveManager.getState().progression.completedCampaignMatches;
  menuLayer.innerHTML = `
    <div class="overlay-card">
      <h2 class="menu-title">🏆 Peewee Season Campaign</h2>
      <div class="menu-grid">
        ${CAMPAIGN_MATCHES.map((m) => {
          const unlocked = saveManager.isCampaignMatchUnlocked(m.matchNumber);
          const completed = done.includes(m.matchNumber);
          const pipelineBrief = getPipelineCampaignBrief(m.matchNumber);
          const briefSnippet = pipelineBrief
            ? `<p style="font-size:12px;color:#FFE047;margin:4px 0 8px">✨ ${pipelineBrief.rosterSpotlight}</p>`
            : "";
          return `
            <div class="mode-card">
              <h3>${completed ? "✅ " : unlocked ? "⚽ " : "🔒 "}${m.title}</h3>
              <p>${m.league} • ${m.gridDensity} Grid • ${m.difficulty} AI • ${m.cameraMode.replace("_", " ")}</p>
              ${briefSnippet}
              <button class="btn-chunky ${unlocked ? "btn-blue" : "btn-disabled"} camp-btn"
                data-num="${m.matchNumber}" ${unlocked ? "" : "disabled"} type="button">
                ${unlocked ? "KICK OFF!" : "LOCKED"}
              </button>
            </div>
          `;
        }).join("")}
      </div>
      <button id="back-main" class="btn-chunky btn-cam" type="button">⬅ BACK</button>
    </div>
  `;
  menuLayer.querySelector("#back-main")?.addEventListener("click", showMainMenu);
  menuLayer.querySelectorAll(".camp-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const num = Number(btn.getAttribute("data-num"));
      const m = CAMPAIGN_MATCHES.find((x) => x.matchNumber === num);
      if (m) {
        startConfiguredMatch({
          mode: "CAMPAIGN",
          modeId: `campaign_${m.matchNumber}`,
          campaignMatchNumber: m.matchNumber,
          gridDensity: m.gridDensity,
          difficulty: m.difficulty,
          cameraMode: m.cameraMode,
          droneUnlocked: m.droneUnlocked,
          maxTurnsPerHalf: m.turnsPerHalf,
        });
      }
    });
  });
}

function showFreePlayMenu() {
  const defaultDensity = saveManager.getState().settings.defaultGridDensity;
  menuLayer.innerHTML = `
    <div class="overlay-card" style="max-width:520px;text-align:left">
      <h2 class="menu-title" style="text-align:center">🎮 Custom Free Play</h2>
      <div class="settings-row">
        <label for="fp-density">Grid Density</label>
        <select id="fp-density">
          <option value="${GridDensity.LOW}" ${defaultDensity === GridDensity.LOW ? "selected" : ""}>LOW (14×9)</option>
          <option value="${GridDensity.MEDIUM}" ${defaultDensity === GridDensity.MEDIUM ? "selected" : ""}>MEDIUM (18×11)</option>
          <option value="${GridDensity.HIGH}" ${defaultDensity === GridDensity.HIGH ? "selected" : ""}>HIGH (22×13)</option>
        </select>
      </div>
      <div class="settings-row">
        <label for="fp-diff">Opponent AI Difficulty</label>
        <select id="fp-diff">
          <option value="${Difficulty.ROOKIE}">ROOKIE</option>
          <option value="${Difficulty.VARSITY}">VARSITY</option>
          <option value="${Difficulty.ALL_STAR}">ALL-STAR</option>
        </select>
      </div>
      <div class="settings-row">
        <label for="fp-turns">Match Length</label>
        <select id="fp-turns">
          <option value="10">Quick — 20 Turns (10 / half)</option>
          <option value="20" selected>Standard — 40 Turns (20 / half)</option>
          <option value="40">Long — 80 Turns (40 / half)</option>
        </select>
      </div>
      <div class="settings-row">
        <label for="fp-cam">Starting Camera</label>
        <select id="fp-cam">
          <option value="${CameraMode.SIDELINE}">Sideline 3D Chessboard</option>
          <option value="${CameraMode.FIRST_PERSON}">First-Person On-Pitch</option>
        </select>
      </div>
      <div class="row-flex" style="margin-top:18px">
        <button id="back-main" class="btn-chunky btn-cam" type="button">⬅ BACK</button>
        <button id="fp-start" class="btn-chunky btn-green" type="button">⚽ PLAY MATCH!</button>
      </div>
    </div>
  `;
  menuLayer.querySelector("#back-main")?.addEventListener("click", showMainMenu);
  menuLayer.querySelector("#fp-start")?.addEventListener("click", () => {
    const gridDensity = menuLayer.querySelector("#fp-density").value;
    saveManager.updateSettings({ defaultGridDensity: gridDensity });
    startConfiguredMatch({
      mode: "FREE_PLAY",
      modeId: "free_play",
      gridDensity,
      difficulty: menuLayer.querySelector("#fp-diff").value,
      maxTurnsPerHalf: Number(menuLayer.querySelector("#fp-turns").value),
      cameraMode: menuLayer.querySelector("#fp-cam").value,
      droneUnlocked: true,
    });
  });
}

function showLockerRoom(initialCategory = null) {
  hudLayer.classList.add("hidden");
  menuLayer.classList.remove("hidden");
  const locker = new LockerRoom(saveManager, audioManager, () => showMainMenu());
  locker.mount(menuLayer, initialCategory);
}

// =========================================================================
// Persistent HUD Button & Keyboard Shortcuts
// =========================================================================
document.getElementById("btn-execute-round")?.addEventListener("click", () => {
  radialMenu.close();
  eventBus.emit(EventType.UI_EXECUTE_ROUND, {});
});

document.getElementById("btn-tablet-toggle")?.addEventListener("click", () => {
  audioManager.playSFX("radial_pop");
  tabletHUD.toggle();
});

function toggleDroneView(state) {
  if (!state || !droneAllowedInMatch || state.phase !== Phase.PLANNING) return;
  if (state.cameraMode === CameraMode.DRONE) {
    eventBus.emit(EventType.UI_TOGGLE_CAMERA_MODE, {
      cameraMode: cameraModeBeforeDrone || CameraMode.SIDELINE,
    });
  } else {
    cameraModeBeforeDrone = state.cameraMode;
    eventBus.emit(EventType.UI_TOGGLE_CAMERA_MODE, { cameraMode: CameraMode.DRONE });
  }
}

document.getElementById("btn-drone-toggle")?.addEventListener("click", () => {
  toggleDroneView(gameManager.getState());
});

document.getElementById("btn-camera-toggle")?.addEventListener("click", () => {
  const s = gameManager.getState();
  if (!s) return;
  const baseMode = s.cameraMode === CameraMode.DRONE ? cameraModeBeforeDrone : s.cameraMode;
  const next = baseMode === CameraMode.SIDELINE ? CameraMode.FIRST_PERSON : CameraMode.SIDELINE;
  cameraModeBeforeDrone = next;
  eventBus.emit(EventType.UI_TOGGLE_CAMERA_MODE, { cameraMode: next });
});

document.getElementById("btn-audio-settings")?.addEventListener("click", renderSettingsModal);
document.getElementById("btn-exit-match")?.addEventListener("click", () => {
  clearActiveModal();
  radialMenu.close();
  tabletHUD.close();
  showMainMenu();
});

document.getElementById("btn-webgl-retry")?.addEventListener("click", () => {
  if (renderer.reinitialize()) {
    webglFallback.classList.add("hidden");
    const s = gameManager.getState();
    if (s) {
      renderer.syncMatchScene(s, saveManager.getState().cosmetics.equipped);
      refreshHUD();
    }
  }
});

window.addEventListener("keydown", (e) => {
  // Escape always cancels settings drawer, active radial menu / targeting mode / FPS move pad, or Coach's Tablet
  if (e.key === "Escape") {
    const lockerCancelBtn = document.getElementById("locker-confirm-no");
    if (lockerCancelBtn) {
      e.preventDefault();
      lockerCancelBtn.click();
      return;
    }
    if (!settingsModal.classList.contains("hidden")) {
      e.preventDefault();
      settingsModal.classList.add("hidden");
      return;
    }
    if (radialMenu.isOpen || radialMenu.targetingAction !== null) {
      e.preventDefault();
      radialMenu.close();
      refreshHUD();
      return;
    }
    if (tabletHUD.isOpen) {
      e.preventDefault();
      tabletHUD.close();
      return;
    }
  }

  const s = gameManager.getState();
  if (!s || !menuLayer.classList.contains("hidden")) return;

  const modalOpen =
    !modalRoot.classList.contains("hidden") ||
    !settingsModal.classList.contains("hidden") ||
    Boolean(s.quiz?.active);

  // Never intercept Space or Tab when a modal/quiz/settings dialog is open (preserves accessibility & prevents skipping quiz)
  if (modalOpen) return;

  if (e.code === "Space" && s.phase === Phase.PLANNING) {
    e.preventDefault();
    radialMenu.close();
    eventBus.emit(EventType.UI_EXECUTE_ROUND, {});
  } else if (e.code === "Tab" || e.key === "m" || e.key === "M") {
    e.preventDefault();
    tabletHUD.toggle();
  } else if ((e.key === "v" || e.key === "V") && droneAllowedInMatch && s.phase === Phase.PLANNING) {
    toggleDroneView(s);
  }
});

// =========================================================================
// Landscape-Locked Mobile Orientation Check (Touch/Mobile Only) & Auto-Save Lifecycle
// =========================================================================
let rotateOverlayDismissed = false;

function updateOrientationOverlay() {
  const isTouchMobile =
    Boolean(window.matchMedia?.("(pointer: coarse)")?.matches) ||
    (navigator.maxTouchPoints > 0 && /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
  const isPortrait = window.innerHeight > window.innerWidth && window.innerWidth < 900;
  rotateOverlay.classList.toggle("hidden", rotateOverlayDismissed || !(isTouchMobile && isPortrait));
}
document.getElementById("btn-rotate-dismiss")?.addEventListener("click", () => {
  rotateOverlayDismissed = true;
  rotateOverlay.classList.add("hidden");
});
window.addEventListener("resize", updateOrientationOverlay);
window.addEventListener("orientationchange", updateOrientationOverlay);
updateOrientationOverlay();

if (screen?.orientation?.lock) {
  screen.orientation.lock("landscape").catch(() => {});
}

saveManager.bindLifecycleHooks(() => {
  radialMenu.close();
});

// Render Loop + Minecraft-Map Tilt-to-Peek Driver
renderer.startLoop((dt) => {
  const s = gameManager.getState();
  if (s && s.cameraMode === CameraMode.FIRST_PERSON) {
    tabletHUD.updateTilt(renderer.cameraController.getPitchDegrees(), dt * 1000, s);
  }
});

// Zero-touch load of AI Dev Pipeline runtime content pack (cosmetics, Match 4 brief, Coach clips, Quizzes)
loadPipelineContent().then((pack) => {
  if (pack?.cosmetics?.length) {
    saveManager.registerExternalCosmetics(pack.cosmetics);
    renderer.assets.registerExternalCosmetics(pack.cosmetics);
  }
});

showMainMenu();
