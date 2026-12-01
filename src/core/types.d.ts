/**
 * Canonical TypeScript Declaration File — The Sporting Spirit! Peewee Soccer Stars!
 * Derived from Peewee_Soccer_Stars_Master_Spec_v2.3.2.md §4
 */

export const CONTRACT_VERSION: 1;
export const GAME_STATE_SCHEMA_VERSION: 1;
export const PGN_SCHEMA_VERSION: 1;
export const SAVE_SCHEMA_VERSION: 1;
export const SAVE_STORAGE_KEY: "sportingSpiritSave_v1";

export enum Phase {
  MATCH_START = "MATCH_START",
  COIN_TOSS = "COIN_TOSS",
  PRE_WHISTLE_SET_PIECE = "PRE_WHISTLE_SET_PIECE",
  PLANNING = "PLANNING",
  RESOLUTION_3A_BALL = "RESOLUTION_3A_BALL",
  RESOLUTION_3B_BOTS = "RESOLUTION_3B_BOTS",
  POST_TURN_FEEDBACK = "POST_TURN_FEEDBACK",
  HALF_TIME = "HALF_TIME",
  MATCH_END = "MATCH_END",
}

export enum Action {
  MOVE = "MOVE",
  PASS = "PASS",
  SHOOT = "SHOOT",
  HIGH_KICK = "HIGH_KICK",
  THROW_IN = "THROW_IN",
  STEAL = "STEAL",
  INTERCEPT = "INTERCEPT",
  BLOCK = "BLOCK",
  WAIT = "WAIT",
}

export enum SetPieceType {
  KICKOFF = "KICKOFF",
  GOAL_KICK = "GOAL_KICK",
  CORNER_KICK = "CORNER_KICK",
  THROW_IN = "THROW_IN",
}

export enum Team {
  PLAYER = "PLAYER",
  OPPONENT = "OPPONENT",
}

export enum BotRole {
  GOALIE = "GOALIE",
  DEFENDER_L = "DEFENDER_L",
  DEFENDER_R = "DEFENDER_R",
  MIDFIELDER = "MIDFIELDER",
  FORWARD_L = "FORWARD_L",
  FORWARD_R = "FORWARD_R",
}

export enum Difficulty {
  ROOKIE = "ROOKIE",
  VARSITY = "VARSITY",
  ALL_STAR = "ALL_STAR",
}

export enum GridDensity {
  LOW = "LOW",
  MEDIUM = "MEDIUM",
  HIGH = "HIGH",
}

export enum CameraMode {
  SIDELINE = "SIDELINE",
  FIRST_PERSON = "FIRST_PERSON",
  DRONE = "DRONE",
}

export enum MistakeType {
  OVERSHOOT = "OVERSHOOT",
  WHIFF = "WHIFF",
  DOUBLE_TOUCH = "DOUBLE_TOUCH",
}

export enum SpiritPointReason {
  PASSING_TRIANGLE = "PASSING_TRIANGLE",
  GOOD_POSITIONING = "GOOD_POSITIONING",
  QUIZ_FIRST_TRY = "QUIZ_FIRST_TRY",
  QUIZ_RETRY = "QUIZ_RETRY",
  MATCH_COMPLETION = "MATCH_COMPLETION",
  MATCH_WIN = "MATCH_WIN",
}

export interface GridCoord {
  x: number;
  y: number;
}

export interface PitchPoint {
  x: number;
  y: number;
}

export interface QueuedAction {
  botId: string;
  action: Action;
  target: PitchPoint;
  isExplicitPlayerInput: boolean;
}

export interface BotState {
  id: string;
  team: Team;
  role: BotRole;
  pos: GridCoord;
  isGoalie: boolean;
  isPlayerControlled: boolean;
  isInterceptPositioned: boolean;
  queuedAction: QueuedAction | null;
  defaultIntent: QueuedAction | null;
}

export interface BallState {
  pos: GridCoord;
  altitude: 0 | 1;
  ownerBotId: string | null;
  lastTouchTeam: Team | null;
  isPossessed: boolean;
  isUntouchedThrowIn: boolean;
  looseCoverBotId: string | null;
  canBeStolen: boolean;
  stealCooldownUntilTurn: number;
  inFlight: boolean;
  flightAction: Action.PASS | Action.SHOOT | Action.HIGH_KICK | Action.THROW_IN | null;
  flightPath: PitchPoint[];
  flightSpeedCells: number;
  flightTurnsRemaining: number;
  lastVector: { dx: number; dy: number };
  passChainBotIds: string[];
}

export interface SetPieceState {
  type: SetPieceType;
  team: Team;
  restartPos: GridCoord;
  ballPos: GridCoord;
  takerBotId: string;
  validTakerActions: Action[];
  validNonTakerActions: Action[];
  positioningComplete: boolean;
}

export interface QuizState {
  active: boolean;
  quizId: string;
  question: string;
  choices: [string, string, string];
  correctIndex: 0 | 1 | 2;
  attempts: number;
}

export interface GameState {
  schemaVersion: number;
  matchId: string;
  masterSeed: number;
  mode: "DRILL" | "CAMPAIGN" | "FREE_PLAY";
  modeId: string;
  gridDensity: GridDensity;
  difficulty: Difficulty;

  phase: Phase;
  half: 1 | 2;
  turn: number;
  turnsLeft: number;
  maxTurnsPerHalf: number;
  kickoffTeamHalf1: Team;

  score: { player: number; opponent: number };
  matchSpEarned: number;
  spCaps: {
    lastTriangleTurn: number;
    trianglesThisHalf: number;
    lastPositioningTurn: number;
    positioningThisHalf: number;
  };
  setPiece: SetPieceState | null;
  quiz: QuizState | null;

  cameraMode: CameraMode;
  viewpointBotId: string | null;
  highlightedBotId: string | null;

  grid: { cols: number; rows: number; worldLength: 100; worldWidth: 100 };
  ball: BallState;
  bots: BotState[];

  rules: {
    offsideEnabled: false;
    foulsEnabled: false;
    ownGoalsEnabled: true;
    mercyRuleThreshold: 3;
    throwInCanScoreDirectly: false;
    allowDraws: true;
  };
}

export interface EventMap {
  UI_SELECT_BOT: { botId: string | null };
  UI_HIGHLIGHT_BOT_FROM_TABLET: { botId: string | null };
  UI_SWITCH_VIEWPOINT: { botId: string | null; cameraMode: CameraMode };
  UI_QUEUE_ACTION: { action: QueuedAction };
  UI_EXECUTE_ROUND: Record<string, never>;
  UI_COIN_TOSS_CALL: { call: "HEADS" | "TAILS" };
  UI_QUIZ_ANSWERED: { quizId: string; choiceIndex: 0 | 1 | 2 };
  UI_TOGGLE_CAMERA_MODE: { cameraMode: CameraMode };

  PHASE_CHANGED: { previous: Phase; next: Phase; setPiece: SetPieceState | null };
  ACTION_COMMITTED: { turn: number; actions: QueuedAction[] };
  ACTION_REJECTED: { botId: string; action: Action; reason: string };
  BALL_RELEASED: { sourceBotId: string; action: Action; source: GridCoord; target: PitchPoint; altitude: 0 | 1 };
  BALL_MOVED_CELL: { from: GridCoord; to: GridCoord; altitude: 0 | 1 };
  BALL_INTERCEPTED: { botId: string; pos: GridCoord; roll?: number };
  BALL_GOALIE_SAVED: { goalieBotId: string; pos: GridCoord; roll: number; saveType: "EXACT" | "BOX_GROUND" | "BOX_AIRBORNE" };
  BALL_SETTLED: { pos: GridCoord; isLoose: boolean; ownerBotId: string | null };
  BOT_MOVED: { botId: string; from: GridCoord; to: GridCoord; reason: "MOVE" | "INTERCEPT_PREPOS" | "COLLISION_FALLBACK" | "SET_PIECE" };
  BOT_COLLISION_FALLBACK: { botId: string; intended: GridCoord; actual: GridCoord; fallbackRing: 0 | 1 | 2 };
  BALL_STOLEN: { stealerBotId: string; victimBotId: string; pos: GridCoord };
  BOT_CLAIMED_LOOSE: { botId: string; pos: GridCoord };
  BOT_MISTAKE_TRIGGERED: { botId: string; mistake: MistakeType; pos: GridCoord };
  GOAL_SCORED: { scoringTeam: Team; crossPoint: PitchPoint; ownGoal: boolean; score: { player: number; opponent: number } };
  WHISTLE_BLOWN: { setPiece: SetPieceState; crossPoint: PitchPoint };
  SPIRIT_POINTS_AWARDED: { amount: number; reason: SpiritPointReason; totalMatchSp: number };
  COACH_TRIGGER: { voiceId: string; priority: number; subtitle: string };
  QUIZ_TRIGGERED: { quiz: QuizState };
  TURN_RESOLVED: { turn: number; half: 1 | 2; turnsLeft: number };
}

export interface PGNHeader {
  contractsVersion: number;
  pgnSchemaVersion: number;
  gridDensity: GridDensity;
  difficulty: Difficulty;
  masterSeed: number;
}

export interface PGNRecord {
  turn: number;
  half: 1 | 2;
  committedActions: QueuedAction[];
  events: Array<{ type: keyof EventMap; payload: unknown }>;
  snapshotAfter: {
    ball: { pos: GridCoord; altitude: 0 | 1; ownerBotId: string | null };
    bots: Array<{ id: string; team: Team; role: BotRole; pos: GridCoord }>;
    score: { player: number; opponent: number };
  };
}

export interface PGNFile {
  header: PGNHeader;
  records: PGNRecord[];
  hash: string;
}

export interface SaveState {
  schemaVersion: number;
  progression: { completedDrills: string[]; completedCampaignMatches: number[] };
  economy: { spiritPoints: number; totalEarned: number };
  cosmetics: {
    ownedIds: string[];
    equipped: {
      chassis: string;
      trail: string;
      headgear: string;
      cleats: string;
      celebrationBall: string;
    };
  };
  settings: {
    musicVolume: number;
    sfxVolume: number;
    voiceVolume: number;
    muteAll: boolean;
    reducedMotion: boolean;
    defaultGridDensity: GridDensity;
  };
}
