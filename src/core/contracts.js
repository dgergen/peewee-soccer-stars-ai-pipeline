/**
 * Canonical Contracts — The Sporting Spirit! Peewee Soccer Stars!
 * Single source of truth derived from Peewee_Soccer_Stars_Master_Spec_v2.3.2.md
 * Owner: Sub-Agent 1 (Lead Systems & Contract Orchestrator)
 */

export const CONTRACT_VERSION = 1;
export const GAME_STATE_SCHEMA_VERSION = 1;
export const PGN_SCHEMA_VERSION = 1;
export const SAVE_SCHEMA_VERSION = 1;
export const SAVE_STORAGE_KEY = "sportingSpiritSave_v1";

export const Phase = Object.freeze({
  MATCH_START: "MATCH_START",
  COIN_TOSS: "COIN_TOSS",
  PRE_WHISTLE_SET_PIECE: "PRE_WHISTLE_SET_PIECE",
  PLANNING: "PLANNING",
  RESOLUTION_3A_BALL: "RESOLUTION_3A_BALL",
  RESOLUTION_3B_BOTS: "RESOLUTION_3B_BOTS",
  POST_TURN_FEEDBACK: "POST_TURN_FEEDBACK",
  HALF_TIME: "HALF_TIME",
  MATCH_END: "MATCH_END",
});

export const Action = Object.freeze({
  MOVE: "MOVE",
  PASS: "PASS",
  SHOOT: "SHOOT",
  HIGH_KICK: "HIGH_KICK",
  THROW_IN: "THROW_IN",
  STEAL: "STEAL",
  INTERCEPT: "INTERCEPT", // UI label: "CLAIM"
  BLOCK: "BLOCK",         // Goalie defensive-only inside 3x3 box
  WAIT: "WAIT",
});

export const SetPieceType = Object.freeze({
  KICKOFF: "KICKOFF",
  GOAL_KICK: "GOAL_KICK",
  CORNER_KICK: "CORNER_KICK",
  THROW_IN: "THROW_IN",
});

export const Team = Object.freeze({
  PLAYER: "PLAYER",
  OPPONENT: "OPPONENT",
});

export const BotRole = Object.freeze({
  GOALIE: "GOALIE",
  DEFENDER_L: "DEFENDER_L",
  DEFENDER_R: "DEFENDER_R",
  MIDFIELDER: "MIDFIELDER",
  FORWARD_L: "FORWARD_L",
  FORWARD_R: "FORWARD_R",
});

export const Difficulty = Object.freeze({
  ROOKIE: "ROOKIE",
  VARSITY: "VARSITY",
  ALL_STAR: "ALL_STAR",
});

export const GridDensity = Object.freeze({
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
});

export const CameraMode = Object.freeze({
  SIDELINE: "SIDELINE",
  FIRST_PERSON: "FIRST_PERSON",
  DRONE: "DRONE",
});

export const MistakeType = Object.freeze({
  OVERSHOOT: "OVERSHOOT",
  WHIFF: "WHIFF",
  DOUBLE_TOUCH: "DOUBLE_TOUCH",
});

export const SpiritPointReason = Object.freeze({
  PASSING_TRIANGLE: "PASSING_TRIANGLE",
  GOOD_POSITIONING: "GOOD_POSITIONING",
  QUIZ_FIRST_TRY: "QUIZ_FIRST_TRY",
  QUIZ_RETRY: "QUIZ_RETRY",
  MATCH_COMPLETION: "MATCH_COMPLETION",
  MATCH_WIN: "MATCH_WIN",
});

export const EventType = Object.freeze({
  // Presentation -> GameManager (ONLY legal state-mutation entrypoints)
  UI_SELECT_BOT: "UI_SELECT_BOT",
  UI_HIGHLIGHT_BOT_FROM_TABLET: "UI_HIGHLIGHT_BOT_FROM_TABLET",
  UI_SWITCH_VIEWPOINT: "UI_SWITCH_VIEWPOINT",
  UI_QUEUE_ACTION: "UI_QUEUE_ACTION",
  UI_EXECUTE_ROUND: "UI_EXECUTE_ROUND",
  UI_COIN_TOSS_CALL: "UI_COIN_TOSS_CALL",
  UI_QUIZ_ANSWERED: "UI_QUIZ_ANSWERED",
  UI_TOGGLE_CAMERA_MODE: "UI_TOGGLE_CAMERA_MODE",

  // GameManager -> Renderer / Audio / Tablet / PGN
  PHASE_CHANGED: "PHASE_CHANGED",
  ACTION_COMMITTED: "ACTION_COMMITTED",
  ACTION_REJECTED: "ACTION_REJECTED",
  BALL_RELEASED: "BALL_RELEASED",
  BALL_MOVED_CELL: "BALL_MOVED_CELL",
  BALL_INTERCEPTED: "BALL_INTERCEPTED",
  BALL_GOALIE_SAVED: "BALL_GOALIE_SAVED",
  BALL_SETTLED: "BALL_SETTLED",
  BOT_MOVED: "BOT_MOVED",
  BOT_COLLISION_FALLBACK: "BOT_COLLISION_FALLBACK",
  BALL_STOLEN: "BALL_STOLEN",
  BOT_CLAIMED_LOOSE: "BOT_CLAIMED_LOOSE",
  BOT_MISTAKE_TRIGGERED: "BOT_MISTAKE_TRIGGERED",
  GOAL_SCORED: "GOAL_SCORED",
  WHISTLE_BLOWN: "WHISTLE_BLOWN",
  SPIRIT_POINTS_AWARDED: "SPIRIT_POINTS_AWARDED",
  COACH_TRIGGER: "COACH_TRIGGER",
  QUIZ_TRIGGERED: "QUIZ_TRIGGERED",
  TURN_RESOLVED: "TURN_RESOLVED",
});

export const RNGNamespaces = Object.freeze([
  "interception",
  "goalie",
  "mistake",
  "initiative",
  "opponent_ai",
  "coach_assist",
  "coin_toss",
]);

export const DEFAULT_RULES = Object.freeze({
  offsideEnabled: false,
  foulsEnabled: false,
  ownGoalsEnabled: true,
  mercyRuleThreshold: 3,
  throwInCanScoreDirectly: false,
  allowDraws: true,
});

export const GRID_CONFIGS = Object.freeze({
  [GridDensity.LOW]: Object.freeze({
    cols: 14,
    rows: 9,
    centerRow: 4,
    goalRowMin: 3,
    goalRowMax: 5,
    playerBox: Object.freeze({ xMin: 0, xMax: 2, yMin: 3, yMax: 5 }),
    opponentBox: Object.freeze({ xMin: 11, xMax: 13, yMin: 3, yMax: 5 }),
    defaultTurnsPerHalf: 18,
    worldLength: 100,
    worldWidth: 100,
  }),
  [GridDensity.MEDIUM]: Object.freeze({
    cols: 18,
    rows: 11,
    centerRow: 5,
    goalRowMin: 4,
    goalRowMax: 6,
    playerBox: Object.freeze({ xMin: 0, xMax: 2, yMin: 4, yMax: 6 }),
    opponentBox: Object.freeze({ xMin: 15, xMax: 17, yMin: 4, yMax: 6 }),
    defaultTurnsPerHalf: 22,
    worldLength: 100,
    worldWidth: 100,
  }),
  [GridDensity.HIGH]: Object.freeze({
    cols: 22,
    rows: 13,
    centerRow: 6,
    goalRowMin: 5,
    goalRowMax: 7,
    playerBox: Object.freeze({ xMin: 0, xMax: 2, yMin: 5, yMax: 7 }),
    opponentBox: Object.freeze({ xMin: 19, xMax: 21, yMin: 5, yMax: 7 }),
    defaultTurnsPerHalf: 26,
    worldLength: 100,
    worldWidth: 100,
  }),
});

export const BASE_FORMATIONS = Object.freeze({
  [GridDensity.LOW]: Object.freeze({
    [BotRole.GOALIE]: Object.freeze({ x: 1, y: 4 }),
    [BotRole.DEFENDER_L]: Object.freeze({ x: 3, y: 2 }),
    [BotRole.DEFENDER_R]: Object.freeze({ x: 3, y: 6 }),
    [BotRole.MIDFIELDER]: Object.freeze({ x: 5, y: 4 }),
    [BotRole.FORWARD_L]: Object.freeze({ x: 6, y: 3 }),
    [BotRole.FORWARD_R]: Object.freeze({ x: 6, y: 5 }),
  }),
  [GridDensity.MEDIUM]: Object.freeze({
    [BotRole.GOALIE]: Object.freeze({ x: 1, y: 5 }),
    [BotRole.DEFENDER_L]: Object.freeze({ x: 4, y: 3 }),
    [BotRole.DEFENDER_R]: Object.freeze({ x: 4, y: 7 }),
    [BotRole.MIDFIELDER]: Object.freeze({ x: 6, y: 5 }),
    [BotRole.FORWARD_L]: Object.freeze({ x: 8, y: 4 }),
    [BotRole.FORWARD_R]: Object.freeze({ x: 8, y: 6 }),
  }),
  [GridDensity.HIGH]: Object.freeze({
    [BotRole.GOALIE]: Object.freeze({ x: 1, y: 6 }),
    [BotRole.DEFENDER_L]: Object.freeze({ x: 5, y: 4 }),
    [BotRole.DEFENDER_R]: Object.freeze({ x: 5, y: 8 }),
    [BotRole.MIDFIELDER]: Object.freeze({ x: 8, y: 6 }),
    [BotRole.FORWARD_L]: Object.freeze({ x: 10, y: 5 }),
    [BotRole.FORWARD_R]: Object.freeze({ x: 10, y: 7 }),
  }),
});

export const BOT_ROLE_ORDER = Object.freeze([
  BotRole.GOALIE,
  BotRole.DEFENDER_L,
  BotRole.DEFENDER_R,
  BotRole.MIDFIELDER,
  BotRole.FORWARD_L,
  BotRole.FORWARD_R,
]);

export const BOT_ID_SUFFIX = Object.freeze({
  [BotRole.GOALIE]: "GK",
  [BotRole.DEFENDER_L]: "DL",
  [BotRole.DEFENDER_R]: "DR",
  [BotRole.MIDFIELDER]: "MID",
  [BotRole.FORWARD_L]: "FL",
  [BotRole.FORWARD_R]: "FR",
});

export const DIFFICULTY_PARAMS = Object.freeze({
  [Difficulty.ROOKIE]: Object.freeze({
    groundInterceptRollThreshold: 700, // roll > 700 => 30%
    mistakeProb: 0.24,
    mercyMultiplier: 2.0,
    mercyCap: 0.44,
    shootAggression: 0.36,
    stealTendency: 0.2,
    goalieSaveOffset: 230, // Rookie opponent goalie saves 27% ground / 37% BLOCK
  }),
  [Difficulty.VARSITY]: Object.freeze({
    groundInterceptRollThreshold: 520, // roll > 520 => 48%
    mistakeProb: 0.15,
    mercyMultiplier: 1.5,
    mercyCap: 0.26,
    shootAggression: 0.62,
    stealTendency: 0.45,
    goalieSaveOffset: 90, // 41% ground / 51% BLOCK
  }),
  [Difficulty.ALL_STAR]: Object.freeze({
    groundInterceptRollThreshold: 380, // roll > 380 => 62%
    mistakeProb: 0.1,
    mercyMultiplier: 1.25,
    mercyCap: 0.16,
    shootAggression: 0.76,
    stealTendency: 0.62,
    goalieSaveOffset: 30, // 47% ground / 57% BLOCK
  }),
});

export const GOALIE_SAVE_THRESHOLDS = Object.freeze({
  GROUND_DEFAULT: 500, // roll > 500 => 50%
  GROUND_BLOCK: 400,   // roll > 400 => 60%
  AIR_DEFAULT: 600,    // roll > 600 => 40%
  AIR_BLOCK: 500,      // roll > 500 => 50%
});

export const PLAYER_OUTFIELD_INTERCEPT_THRESHOLD = 350; // roll > 350 => 65%

export const SP_CONFIG = Object.freeze({
  PASSING_TRIANGLE_AMOUNT: 10,
  PASSING_TRIANGLE_COOLDOWN: 4,
  PASSING_TRIANGLE_MAX_HALF: 3,
  GOOD_POSITIONING_AMOUNT: 15,
  GOOD_POSITIONING_COOLDOWN: 5,
  GOOD_POSITIONING_MAX_HALF: 2,
  QUIZ_FIRST_TRY_AMOUNT: 25,
  QUIZ_RETRY_AMOUNT: 10,
  MATCH_COMPLETION_AMOUNT: 50,
  MATCH_WIN_AMOUNT: 25,
  MATCH_HARD_CAP: 200,
});

export const COSMETICS_CATALOG = Object.freeze([
  // Chassis
  Object.freeze({ id: "chassis_default", category: "chassis", name: "Team Classic", cost: 0, preset: "solid_team", isDefault: true }),
  Object.freeze({ id: "chassis_neon_stripe", category: "chassis", name: "Neon Cyber-Stripe", cost: 50, preset: "stripe_neon", isDefault: false }),
  Object.freeze({ id: "chassis_bumblebee", category: "chassis", name: "Bumblebee Gold", cost: 75, preset: "stripe_gold", isDefault: false }),
  Object.freeze({ id: "chassis_galaxy", category: "chassis", name: "Galaxy Swirl", cost: 100, preset: "swirl_galaxy", isDefault: false }),
  // Trail
  Object.freeze({ id: "trail_default", category: "trail", name: "Standard Ion Glow", cost: 0, preset: "glow_blue", isDefault: true }),
  Object.freeze({ id: "trail_rainbow", category: "trail", name: "Rainbow Sparkles", cost: 75, preset: "particles_rainbow", isDefault: false }),
  Object.freeze({ id: "trail_zoom_bubbles", category: "trail", name: 'Comic "ZOOM!" Bubbles', cost: 100, preset: "billboard_zoom", isDefault: false }),
  Object.freeze({ id: "trail_pixel_flame", category: "trail", name: "Pixel Flame", cost: 125, preset: "cubes_flame", isDefault: false }),
  // Headgear
  Object.freeze({ id: "headgear_default", category: "headgear", name: "None", cost: 0, preset: "none", isDefault: true }),
  Object.freeze({ id: "headgear_dragon_shades", category: "headgear", name: "Dragon Mascot Sunglasses", cost: 100, preset: "shades_dragon", isDefault: false }),
  Object.freeze({ id: "headgear_foam_antenna", category: "headgear", name: "Foam Finger Antenna", cost: 125, preset: "antenna_foam", isDefault: false }),
  Object.freeze({ id: "headgear_viking", category: "headgear", name: "Viking Helmet", cost: 150, preset: "helmet_viking", isDefault: false }),
  // Cleats
  Object.freeze({ id: "cleats_default", category: "cleats", name: "Standard Holo-Cleats", cost: 0, preset: "holo_cyan", isDefault: true }),
  Object.freeze({ id: "cleats_spring_boots", category: "cleats", name: "Giant Cartoon Spring-Boots", cost: 125, preset: "spring_boots", isDefault: false }),
  Object.freeze({ id: "cleats_rocket_gold", category: "cleats", name: "Golden Rocket Cleats", cost: 150, preset: "rocket_gold", isDefault: false }),
  Object.freeze({ id: "cleats_turbo_lightning", category: "cleats", name: "Turbo Lightning Boots", cost: 175, preset: "lightning_boots", isDefault: false }),
  // Celebration Ball
  Object.freeze({ id: "ball_default", category: "celebrationBall", name: "Classic Peewee Ball", cost: 0, preset: "ball_classic", isDefault: true }),
  Object.freeze({ id: "ball_confetti_flip", category: "celebrationBall", name: "Confetti Cannon Flip", cost: 150, preset: "celebration_confetti", isDefault: false }),
  Object.freeze({ id: "ball_disco", category: "celebrationBall", name: "Disco Soccer Ball", cost: 175, preset: "ball_disco", isDefault: false }),
  Object.freeze({ id: "ball_retro_poly", category: "celebrationBall", name: "Classic Retro Polygon Ball", cost: 200, preset: "ball_retro_poly", isDefault: false }),
]);

/**
 * 14-Entry CoachVoiceCatalog
 * Priority: 1 (highest) GOAL_SCORED > 2 WHISTLE_BLOWN/Rule/Restart > 3 BOT_MISTAKE_TRIGGERED/BALL_STOLEN > 4 Passing Triangle SP > 5 Good Positioning SP
 */
export const COACH_VOICE_CATALOG = Object.freeze({
  COACH_WELCOME_SIDELINE: Object.freeze({
    id: "COACH_WELCOME_SIDELINE",
    priority: 2,
    script: "Welcome to the sideline, Coach! Tap a bot to plan your play!",
  }),
  COACH_WELCOME_FPS: Object.freeze({
    id: "COACH_WELCOME_FPS",
    priority: 2,
    script: "Time to hit the pitch! Tilt down to peek at your Coach Tablet!",
  }),
  COACH_RULE_BUILDOUT: Object.freeze({
    id: "COACH_RULE_BUILDOUT",
    priority: 2,
    script: "Goal kick! Everyone on defense waits behind the build-out line!",
  }),
  COACH_RULE_THROWIN: Object.freeze({
    id: "COACH_RULE_THROWIN",
    priority: 2,
    script: "Sideline throw-in! Keep it short and on the ground!",
  }),
  COACH_RULE_CORNER: Object.freeze({
    id: "COACH_RULE_CORNER",
    priority: 2,
    script: "Corner kick! Aim near the goal box for your teammates!",
  }),
  COACH_PRAISE_TRIANGLE: Object.freeze({
    id: "COACH_PRAISE_TRIANGLE",
    priority: 4,
    script: "Awesome passing triangle! That's real teamwork!",
  }),
  COACH_PRAISE_SPACING: Object.freeze({
    id: "COACH_PRAISE_SPACING",
    priority: 5,
    script: "Love that spacing! Way to spread out on the pitch!",
  }),
  COACH_COMEDY_WHIFF: Object.freeze({
    id: "COACH_COMEDY_WHIFF",
    priority: 3,
    script: "Whoa, they whiffed it! Now's your chance!",
  }),
  COACH_BALL_STOLEN: Object.freeze({
    id: "COACH_BALL_STOLEN",
    priority: 3,
    script: "Zip-zap! Awesome poke-check steal!",
  }),
  COACH_GOAL_PLAYER: Object.freeze({
    id: "COACH_GOAL_PLAYER",
    priority: 1,
    script: "GOOOAL! What a sporting spirit play!",
  }),
  COACH_MERCY_ENCOURAGE: Object.freeze({
    id: "COACH_MERCY_ENCOURAGE",
    priority: 3,
    script: "Keep your chin up, team! Focus on clean passes!",
  }),
  COACH_LOCKER_WELCOME: Object.freeze({
    id: "COACH_LOCKER_WELCOME",
    priority: 2,
    script: "Welcome to the locker room! Spend your Spirit Points!",
  }),
  COACH_RESTART_REMINDER: Object.freeze({
    id: "COACH_RESTART_REMINDER",
    priority: 2,
    script: "Tap your bot with the ball to restart play!",
  }),
  COACH_DRILL2_RETRY: Object.freeze({
    id: "COACH_DRILL2_RETRY",
    priority: 2,
    script: "Nice try! Let's reset the Goal Kick — try a shorter pass to a Defender!",
  }),
});

export const QUIZ_BANK = Object.freeze({
  [SetPieceType.GOAL_KICK]: Object.freeze({
    quizId: "quiz_buildout_line",
    question: "Goal Kick! Where must the defending team wait before the kick?",
    choices: Object.freeze([
      "Behind the dashed yellow Build-Out Line!",
      "Right inside the goalie's box!",
      "Off the field on the bench!",
    ]),
    correctIndex: 0,
  }),
  [SetPieceType.THROW_IN]: Object.freeze({
    quizId: "quiz_throw_in_rule",
    question: "Sideline Throw-In! Can a throw-in score a goal directly without touching anyone?",
    choices: Object.freeze([
      "Yes, it counts for double points!",
      "No! Another bot must touch it first, or it's a Goal Kick.",
      "Only if you throw it super high!",
    ]),
    correctIndex: 1,
  }),
  [SetPieceType.CORNER_KICK]: Object.freeze({
    quizId: "quiz_corner_kick",
    question: "Corner Kick! How far back must defenders stand from the corner ball?",
    choices: Object.freeze([
      "Right on top of the ball!",
      "At least 2 grid squares away!",
      "All the way at the opposite goal!",
    ]),
    correctIndex: 1,
  }),
  [SetPieceType.KICKOFF]: Object.freeze({
    quizId: "quiz_kickoff_rule",
    question: "Kickoff Time! After a goal is scored, which team takes the next kickoff?",
    choices: Object.freeze([
      "The team that just scored!",
      "Both teams kick at the same time!",
      "The team that was scored on!",
    ]),
    correctIndex: 2,
  }),
});

export const ONBOARDING_DRILLS = Object.freeze([
  Object.freeze({
    id: "drill_1_triangles",
    title: "Drill 1: Passing Triangles & Teamwork",
    description: "Connect passes between 3 different teammates or score a goal on the 14×9 pitch!",
    gridDensity: GridDensity.LOW,
    difficulty: Difficulty.ROOKIE,
    cameraMode: CameraMode.SIDELINE,
    turns: 8,
    objectiveText: "Complete a 3-bot Passing Triangle (+10 SP) or score a goal!",
  }),
  Object.freeze({
    id: "drill_2_buildout",
    title: "Drill 2: The Build-Out Line & Goal Kicks",
    description: "See how defenders retreat behind the dashed Build-Out Line on a Goal Kick and pass safely out from the back!",
    gridDensity: GridDensity.LOW,
    difficulty: Difficulty.ROOKIE,
    cameraMode: CameraMode.SIDELINE,
    turns: 8,
    objectiveText: "Take a clean Goal Kick pass to a teammate past your penalty area!",
  }),
  Object.freeze({
    id: "drill_3_highkick",
    title: "Drill 3: High Kicks, Goalie Saves, & Throw-Ins",
    description: "Take the sideline Throw-In, then lob a 2-turn High Kick over defenders on the 18×11 pitch!",
    gridDensity: GridDensity.MEDIUM,
    difficulty: Difficulty.ROOKIE,
    cameraMode: CameraMode.SIDELINE,
    turns: 10,
    objectiveText: "Take the Throw-In, then launch a 2-turn 🌈 HIGH KICK into the Orange half!",
  }),
]);

export const CAMPAIGN_MATCHES = Object.freeze([
  Object.freeze({
    matchNumber: 1,
    title: "Match 1: Rookie Park Kickoff",
    league: "Rookie League",
    gridDensity: GridDensity.LOW,
    difficulty: Difficulty.ROOKIE,
    cameraMode: CameraMode.SIDELINE,
    droneUnlocked: true,
    turnsPerHalf: 18,
  }),
  Object.freeze({
    matchNumber: 2,
    title: "Match 2: Sunny Side Scrimmage",
    league: "Rookie League",
    gridDensity: GridDensity.LOW,
    difficulty: Difficulty.ROOKIE,
    cameraMode: CameraMode.SIDELINE,
    droneUnlocked: true,
    turnsPerHalf: 18,
  }),
  Object.freeze({
    matchNumber: 3,
    title: "Match 3: Varsity Pitch Debut",
    league: "Varsity League",
    gridDensity: GridDensity.MEDIUM,
    difficulty: Difficulty.VARSITY,
    cameraMode: CameraMode.FIRST_PERSON,
    droneUnlocked: true,
    turnsPerHalf: 22,
  }),
  Object.freeze({
    matchNumber: 4,
    title: "Match 4: Blimp Stadium Cup",
    league: "Varsity League",
    gridDensity: GridDensity.MEDIUM,
    difficulty: Difficulty.VARSITY,
    cameraMode: CameraMode.FIRST_PERSON,
    droneUnlocked: true,
    turnsPerHalf: 22,
  }),
  Object.freeze({
    matchNumber: 5,
    title: "Match 5: The Sporting Spirit Championship",
    league: "Championship",
    gridDensity: GridDensity.HIGH,
    difficulty: Difficulty.ALL_STAR,
    cameraMode: CameraMode.FIRST_PERSON,
    droneUnlocked: true,
    turnsPerHalf: 26,
  }),
]);
