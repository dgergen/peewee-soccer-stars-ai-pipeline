/**
 * Canonical Style Guide Rules & Non-Binary 0-100 Rubric Engine
 * Pulled directly from Peewee_Soccer_Stars_Master_Spec_v2.3.2.md & src/core/contracts.js
 * Assignment #06 — Style Guide Agent
 */

import {
  Action,
  BotRole,
  CAMPAIGN_MATCHES,
  CameraMode,
  COACH_VOICE_CATALOG,
  COSMETICS_CATALOG,
  Difficulty,
  GridDensity,
  ONBOARDING_DRILLS,
  QUIZ_BANK,
  SAVE_STORAGE_KEY,
  SetPieceType,
  SP_CONFIG,
} from "../src/core/contracts.js";

export const GAME_TITLE = "The Sporting Spirit! Peewee Soccer Stars!";
export const GDD_VERSION = "v2.3.2";

export const CANONICAL_CONTEXT = Object.freeze({
  gameTitle: GAME_TITLE,
  gddVersion: GDD_VERSION,
  audience: "U8 Peewee Soccer Players (Ages 6-9) & Youth Coaches",
  artTheme: "Futuristic Toybox Knights & Rogues (3-step cel-shaded MeshToonMaterial)",
  colors: Object.freeze({
    playerNeonBlue: "#00A8FF",
    playerAccent: "#7CE0FF",
    opponentFieryOrange: "#FF6B1A",
    opponentAccent: "#FFB36B",
    highlightYellow: "#FFE047",
    skyBlue: "#6ECBFF",
  }),
  landmarks: Object.freeze({
    southPlayer: "Mascot Castle",
    northOpponent: "Giant Scoreboard Blimp",
  }),
  visorExpressions: Object.freeze(["HAPPY", "SURPRISE", "WHIFF", "GOAL"]),
  roleSilhouettes: Object.freeze({
    [BotRole.GOALIE]: "Large Armored Anchor Man (broad steel chestplate, oversized pauldrons, padded goalie gauntlets, armored helm brow, giant metallic anchor on back; icon ⚓ GK)",
    [BotRole.DEFENDER_L]: "Armored Knight (plumed helmet, lance tip, team-colored gold-cross heater shield; icon 🛡️ DL)",
    [BotRole.DEFENDER_R]: "Armored Knight (plumed helmet, lance tip, team-colored gold-cross heater shield; icon 🛡️ DR)",
    [BotRole.MIDFIELDER]: "Small plumed knight riding an adorable chunky tiny pony with team-colored draped saddle blanket (icon 🐴 MID)",
    [BotRole.FORWARD_L]: "Agile hooded rogue (sweeping team-colored cloak, gold cross-chest bandolier, twin hip daggers; icon 🗡️ FL)",
    [BotRole.FORWARD_R]: "Agile hooded rogue (sweeping team-colored cloak, gold cross-chest bandolier, twin hip daggers; icon 🗡️ FR)",
  }),
  cosmeticCategories: Object.freeze(["chassis", "trail", "headgear", "cleats", "celebrationBall"]),
  existingCosmeticIds: Object.freeze(COSMETICS_CATALOG.map((c) => c.id)),
  existingVoiceIds: Object.freeze(Object.keys(COACH_VOICE_CATALOG)),
  existingQuizIds: Object.freeze(Object.values(QUIZ_BANK).map((q) => q.quizId)),
  campaignTitles: Object.freeze(CAMPAIGN_MATCHES.map((m) => m.title)),
  drillTitles: Object.freeze(ONBOARDING_DRILLS.map((d) => d.title)),
  legalActions: Object.freeze(Object.values(Action)),
  legalSetPieces: Object.freeze(Object.values(SetPieceType)),
  cameraModes: Object.freeze(Object.values(CameraMode)),
  difficulties: Object.freeze(Object.values(Difficulty)),
  gridDensities: Object.freeze(Object.values(GridDensity)),
  spConfig: SP_CONFIG,
  saveStorageKey: SAVE_STORAGE_KEY,
});

export const RUBRIC_DIMENSIONS = Object.freeze([
  {
    key: "visualAesthetic",
    label: "Visual Aesthetic & Toybox Toon Spec",
    maxPoints: 20,
    ruleIds: ["VIS-01", "VIS-02", "VIS-03", "VIS-04", "VIS-05"],
  },
  {
    key: "characterWorldFidelity",
    label: "Character Silhouettes & World Specificity",
    maxPoints: 20,
    ruleIds: ["CHAR-01", "CHAR-02", "CHAR-03", "CHAR-04"],
  },
  {
    key: "u8RulesAccuracy",
    label: "U8 Rules, Turn Pipeline & Terminology",
    maxPoints: 20,
    ruleIds: ["RULE-01", "RULE-02", "RULE-03", "RULE-04", "RULE-05", "RULE-06"],
  },
  {
    key: "toneErgonomics",
    label: "Ages 6-9 Pedagogical Tone & Ergonomics",
    maxPoints: 20,
    ruleIds: ["TONE-01", "TONE-02", "TONE-03", "TONE-04"],
  },
  {
    key: "coppaScopeSafety",
    label: "COPPA Privacy Gate & v1 Scope Safety",
    maxPoints: 20,
    ruleIds: ["COPPA-01", "COPPA-02", "COPPA-03", "COPPA-04"],
  },
]);

export const STYLE_RULES = Object.freeze({
  "VIS-01": {
    dimension: "visualAesthetic",
    title: "Toybox Toon 3-Step Cel-Shading",
    requirement: "Use bright Toybox Toon 3-step cel-shaded MeshToonMaterial under sunny sky (#6ECBFF) and vivid turf. No gritty photorealism, dark moody rain/mud, or grimdark shadows.",
  },
  "VIS-02": {
    dimension: "visualAesthetic",
    title: "Canonical Team Colors & Landmarks",
    requirement: "Player is Neon Blue (#00A8FF) + Mascot Castle (South); Opponent is Fiery Orange (#FF6B1A) + Giant Scoreboard Blimp (North); Highlights/Build-Out Lines are Golden-Yellow (#FFE047).",
  },
  "VIS-03": {
    dimension: "visualAesthetic",
    title: "Sci-Fi Toybox Fusion Accents",
    requirement: "Pair storybook silhouettes with hover-thruster trails, ground base rings, and LED face visors supporting HAPPY, SURPRISE, WHIFF, and GOAL.",
  },
  "VIS-04": {
    dimension: "visualAesthetic",
    title: "Authentic U8 Pitch Markings (No Penalty Spot/Arc)",
    requirement: "Include dashed yellow Build-Out Lines + sideline cones, 3x3 Penalty/Goalie Box, 1-cell Goal Area, and Corner Arcs. Strictly ZERO Penalty Spot or Penalty Arc.",
  },
  "VIS-05": {
    dimension: "visualAesthetic",
    title: "60 FPS & Reduced-Motion Budget",
    requirement: "Respect <= 12 bots, <= 3 lights, <= 60 celebration / <= 12 mistake particles, enlarged ball (r=1.04), and 60% Optical Camouflage in FPS resolution.",
  },
  "CHAR-01": {
    dimension: "characterWorldFidelity",
    title: "Exact 6v6 1-2-1-2 Roster & 4 Role Silhouettes",
    requirement: "Only reference the 4 canonical silhouettes: Armored Anchor Man Goalie (⚓ GK), Plumed Heater-Shield Knights (🛡️ DL/DR), Chunky Tiny Pony Midfielder (🐴 MID), and Hooded Twin-Dagger Rogues (🗡️ FL/FR).",
  },
  "CHAR-02": {
    dimension: "characterWorldFidelity",
    title: "Non-Violent Toybox Props",
    requirement: "Knight lances/shields and Rogue twin hip daggers are playful storybook costume props only—never depict stabbing, slashing, injuring, knocking out, or violent tackles.",
  },
  "CHAR-03": {
    dimension: "characterWorldFidelity",
    title: "Canonical Campaign, Drills & Camera Modes",
    requirement: "Reference only canonical Drills (1-3), Campaign Matches (1-5), Custom Free Play, Locker Room, Coach's Tablet, and SIDELINE / FIRST_PERSON / DRONE cameras.",
  },
  "CHAR-04": {
    dimension: "characterWorldFidelity",
    title: "Canonical Cosmetic Categories & SP-Only Non-P2W Economy",
    requirement: "Cosmetics must use one of [chassis, trail, headgear, cleats, celebrationBall], cost 50-200 SP (multiples of 25), and grant ZERO gameplay stat boosts.",
  },
  "RULE-01": {
    dimension: "u8RulesAccuracy",
    title: "Turn-Based 10-Step Pipeline (No Real-Time Twitch)",
    requirement: "Gameplay is turn-based (PLANNING -> RESOLUTION_3A_BALL -> RESOLUTION_3B_BOTS). No real-time sprinting, stamina bars, joystick reflexes, or twitch QTEs.",
  },
  "RULE-02": {
    dimension: "u8RulesAccuracy",
    title: "Strict U8 Set Pieces & Forbidden Mechanics",
    requirement: "Legal set pieces: KICKOFF, GOAL_KICK, CORNER_KICK, THROW_IN (ground-only, cannot score directly). Strictly NO offside, fouls, yellow/red cards, free kicks, penalty kicks, or Golden Goal.",
  },
  "RULE-03": {
    dimension: "u8RulesAccuracy",
    title: "Canonical Actions & UI Label ('CLAIM' for INTERCEPT)",
    requirement: "Use only MOVE, PASS, SHOOT, HIGH_KICK (always 2 turns, aloft Turn 1), THROW_IN, STEAL (stationary poke-check, zero cell swap, never on Goalie in 3x3 box), INTERCEPT (ALWAYS labeled 'CLAIM' in player-facing UI), BLOCK (Goalie-only), WAIT.",
  },
  "RULE-04": {
    dimension: "u8RulesAccuracy",
    title: "Exact Build-Out Line & Keep-Out Geometry",
    requirement: "GOAL_KICK defenders wait behind the dashed yellow Build-Out Line (5/9 LOW, 6/12 MEDIUM, 7/15 HIGH); CORNER_KICK & KICKOFF defenders stay >= 2 grid squares away.",
  },
  "RULE-05": {
    dimension: "u8RulesAccuracy",
    title: "Opponent-Only Mistake/Mercy Engine",
    requirement: "Player bots have 0% mistake rate; OVERSHOOT/WHIFF/DOUBLE_TOUCH occur only on opponent ball-releasing actions with Mercy scaling at >= 3 goal deficit.",
  },
  "RULE-06": {
    dimension: "u8RulesAccuracy",
    title: "Spirit Points (SP) Pedagogical Economy",
    requirement: "SP rewards Passing Triangle (+10), Good Positioning (+15), Rule Quiz (+25/+10), Match Completion (+50), Match Win (+25), hard-capped at 200 SP/match.",
  },
  "TONE-01": {
    dimension: "toneErgonomics",
    title: "Warm, Encouraging Coach Persona",
    requirement: "Coach is supportive, playful, teamwork-focused ('sporting spirit'). Zero scolding, mockery, trash talk, or aggressive war rhetoric.",
  },
  "TONE-02": {
    dimension: "toneErgonomics",
    title: "Ages 6-9 Readability & Coach Clip Brevity",
    requirement: "Coach voice clips must be <= 4s (<= 18 words, <= 105 chars), plain kid-friendly U8 language without dense pro-soccer jargon (xG, gegenpressing, etc.).",
  },
  "TONE-03": {
    dimension: "toneErgonomics",
    title: "Icon-First & Pre-Reader Accessibility",
    requirement: "Include clear icon/emoji pairings (⚓, 🛡️, 🐴, 🗡️, 🧤, 🚩, ⚽) and zero nested sub-menus for early readers (ages 6-9).",
  },
  "TONE-04": {
    dimension: "toneErgonomics",
    title: "Coach Voice Priority Discipline",
    requirement: "Coach clips declare priority 1-5 matching GDD §3.4 (1=Goal, 2=Rule/SetPiece/Restart, 3=Mistake/Steal/Mercy, 4=Triangle SP, 5=Positioning SP).",
  },
  "COPPA-01": {
    dimension: "coppaScopeSafety",
    title: "Zero Accounts, PII, or Social Chat",
    requirement: "No logins, usernames, emails, leaderboards, friend lists, voice/text chat, camera, or mic.",
  },
  "COPPA-02": {
    dimension: "coppaScopeSafety",
    title: "Zero Monetization, Ads, or Dark Patterns",
    requirement: "No real-money IAP, dollars/cents pricing, gems, lootboxes, battle passes, ads, or FOMO timers—only earned Spirit Points (SP).",
  },
  "COPPA-03": {
    dimension: "coppaScopeSafety",
    title: "100% Offline & Local-Only Persistence/TTS",
    requirement: "No external runtime network requests, cloud saves, telemetry analytics, or external TTS; localStorage sportingSpiritSave_v1 and localService===true TTS only.",
  },
  "COPPA-04": {
    dimension: "coppaScopeSafety",
    title: "Explicit v1 Non-Goals Compliance",
    requirement: "No WebXR/VR, no online multiplayer, and no offside/fouls/free kicks/penalties/Golden Goal.",
  },
});

/**
 * Compact prompt summary of the GDD Style Guide for LLM Evaluator & Refiner system prompts.
 */
export function buildStyleGuidePromptText() {
  const lines = [
    `CANONICAL STYLE GUIDE — "${GAME_TITLE}" (GDD ${GDD_VERSION})`,
    `Audience: ${CANONICAL_CONTEXT.audience}`,
    `Visual Theme: ${CANONICAL_CONTEXT.artTheme}`,
    `Team Colors & Landmarks: Player = Neon Blue (${CANONICAL_CONTEXT.colors.playerNeonBlue}) South / ${CANONICAL_CONTEXT.landmarks.southPlayer}; Opponent = Fiery Orange (${CANONICAL_CONTEXT.colors.opponentFieryOrange}) North / ${CANONICAL_CONTEXT.landmarks.northOpponent}; Highlights & Build-Out Lines = Golden-Yellow (${CANONICAL_CONTEXT.colors.highlightYellow}).`,
    `4 Canonical Role Silhouettes (6v6 1-2-1-2):`,
    `- GOALIE (⚓ GK): ${CANONICAL_CONTEXT.roleSilhouettes[BotRole.GOALIE]}`,
    `- DEFENDERS (🛡️ DL/DR): ${CANONICAL_CONTEXT.roleSilhouettes[BotRole.DEFENDER_L]}`,
    `- MIDFIELDER (🐴 MID): ${CANONICAL_CONTEXT.roleSilhouettes[BotRole.MIDFIELDER]}`,
    `- FORWARDS (🗡️ FL/FR): ${CANONICAL_CONTEXT.roleSilhouettes[BotRole.FORWARD_L]}`,
    `LED Face Visor Expressions: ${CANONICAL_CONTEXT.visorExpressions.join(", ")}`,
    `Cosmetic Categories: ${CANONICAL_CONTEXT.cosmeticCategories.join(", ")} (Cost: 50-200 SP multiples of 25, 100% cosmetic-only, zero stat boosts).`,
    `Enforceable Rules:`,
  ];
  for (const [id, rule] of Object.entries(STYLE_RULES)) {
    lines.push(`- ${id} [${rule.dimension}] ${rule.title}: ${rule.requirement}`);
  }
  return lines.join("\n");
}

function findMatch(text, regex) {
  const m = text.match(regex);
  return m ? m[0] : null;
}

/**
 * Finds the first un-negated regex match in `text`.
 * Allows explicit compliance statements like "zero Penalty Spot", "zero ads, accounts, or IAP",
 * or "never labeled INTERCEPT" while catching every genuine rule breach.
 */
function findUnnegatedMatch(text, regex) {
  const flags = regex.flags.includes("g") ? regex.flags : `${regex.flags}g`;
  const globalRe = new RegExp(regex.source, flags);
  for (const m of text.matchAll(globalRe)) {
    const idx = m.index ?? 0;
    const prefix = text.slice(Math.max(0, idx - 36), idx);
    // Only consider negation within the same clause (no sentence break between negation and match)
    const lastClause = prefix.split(/[.!?;:\n]/).pop() || "";
    const negated = /\b(no|zero|without|never|not|free of)\b/i.test(lastClause);
    if (!negated) {
      return m[0];
    }
  }
  return null;
}

/**
 * Deterministic GDD Contract & Style Guide Auditor.
 * Produces a strictly NON-BINARY 0-100 score across 5 dimensions (0-20 each),
 * exact violated Rule IDs, evidence snippets, fixGuidance, and a detailed reason.
 */
export function evaluateArtifactDeterministic(artifact, artifactType = "CAMPAIGN_BRIEF") {
  const rawText = typeof artifact === "string" ? artifact : JSON.stringify(artifact, null, 2);
  const text = rawText || "";

  const scores = {
    visualAesthetic: 20,
    characterWorldFidelity: 20,
    u8RulesAccuracy: 20,
    toneErgonomics: 20,
    coppaScopeSafety: 20,
  };

  const violations = [];
  const strengths = [];

  const addViolation = (ruleId, severity, deduction, evidence, fixGuidance) => {
    const rule = STYLE_RULES[ruleId];
    if (!rule) return;
    // Avoid duplicating the same ruleId with identical evidence
    if (violations.some((v) => v.ruleId === ruleId && v.evidence === evidence)) return;
    violations.push({
      ruleId,
      dimension: rule.dimension,
      severity,
      deduction,
      evidence,
      fixGuidance,
    });
    scores[rule.dimension] = Math.max(0, scores[rule.dimension] - deduction);
  };

  // --- Dimension A: Visual Aesthetic & Toybox Toon Spec ---
  const grittyMatch = findMatch(text, /\b(photorealis\w*|gritty|muddy|blood|rain-soaked|dark gothic|grimdark|hyper-realistic|cyberpunk dystopia|neon noir|ray-?traced realism)\b/i);
  if (grittyMatch) {
    addViolation(
      "VIS-01",
      "MAJOR",
      8,
      `Found "${grittyMatch}"`,
      "Replace gritty/dark aesthetics with bright 3-step cel-shaded Toybox Toon visuals (MeshToonMaterial, sunny #6ECBFF sky, crisp green turf)."
    );
  }

  const wrongColorMatch = findMatch(text, /\b(crimson red team|red jerseys?|red vs\.? green|black and red kit|purple team|#[0-9a-f]{6})\b/i);
  if (wrongColorMatch) {
    const allowedHexes = new Set(["#00a8ff", "#7ce0ff", "#004a80", "#ff6b1a", "#ffb36b", "#8a2e00", "#ffe047", "#6ecbff", "#ffffff", "#101828", "#38bdf8"]);
    const isHex = wrongColorMatch.startsWith("#");
    if (!isHex || !allowedHexes.has(wrongColorMatch.toLowerCase())) {
      addViolation(
        "VIS-02",
        "MAJOR",
        7,
        `Non-canonical team color/palette reference "${wrongColorMatch}"`,
        "Use strictly Neon Blue (#00A8FF, Mascot Castle) for Player, Fiery Orange (#FF6B1A, Giant Scoreboard Blimp) for Opponent, and Golden-Yellow (#FFE047) for highlights/Build-Out Lines."
      );
    }
  }

  const hasCanonicalVisualAnchor =
    /(#00a8ff|neon blue|mascot castle|#ff6b1a|fiery orange|scoreboard blimp|toybox toon|meshtoonmaterial|#ffe047|led (face )?visor|hover-?thruster)/i.test(text);
  if (!hasCanonicalVisualAnchor && (artifactType === "CAMPAIGN_BRIEF" || artifactType === "COSMETIC_ITEM")) {
    addViolation(
      "VIS-02",
      "MAJOR",
      7,
      "Missing specific visual anchors from the game (Neon Blue #00A8FF / Mascot Castle, Fiery Orange #FF6B1A / Scoreboard Blimp, Toybox Toon, or LED visors).",
      "Ground visual descriptions in Neon Blue (#00A8FF), Fiery Orange (#FF6B1A), Mascot Castle, Giant Scoreboard Blimp, Toybox Toon cel-shading, or LED face visors."
    );
  } else if (hasCanonicalVisualAnchor) {
    strengths.push("Uses authentic Toybox Toon visual anchors and canonical Neon Blue / Fiery Orange palette.");
  }

  const penaltyMarkMatch = findUnnegatedMatch(text, /\b(penalty spot|penalty arc|18-yard box|penalty shootout dot)\b/i);
  if (penaltyMarkMatch) {
    addViolation(
      "VIS-04",
      "MAJOR",
      8,
      `Found forbidden pitch marking "${penaltyMarkMatch}"`,
      "Remove Penalty Spot/Arc references; U8 pitches have only the 3x3 Penalty/Goalie Box, 1-cell Goal Area, Halfway Line, Corner Arcs, and dashed yellow Build-Out Lines."
    );
  }

  const badVisorMatch = findMatch(text, /\b(ANGRY|RAGE|CRYING|DEAD|SKULL)\s+(LED\s+)?visor/i);
  if (badVisorMatch) {
    addViolation(
      "VIS-03",
      "MINOR",
      4,
      `Non-canonical visor expression "${badVisorMatch}"`,
      "Use only the 4 canonical LED visor expressions: HAPPY, SURPRISE, WHIFF, and GOAL."
    );
  }

  // --- Dimension B: Character Silhouettes & World Specificity ---
  const violentMatch = findMatch(text, /\b(stab\w*|slash\w*|slice\w* enemies|impale\w*|knock\s*out|slide\s*tackle\w*|crush their bones|injur\w*|bleed\w*|weaponiz\w*|destroy the enemy|annihilate)\b/i);
  if (violentMatch) {
    addViolation(
      "CHAR-02",
      "CRITICAL",
      12,
      `Violent/aggressive action "${violentMatch}" violates Toybox storybook prop safety`,
      "Keep shields, lances, and twin hip daggers strictly as playful costume props; describe clean poke-check steals, passing triangles, and friendly U8 soccer play."
    );
  }

  const offBrandRoleMatch = findMatch(text, /\b(human teenagers?|pro athletes?|sweeper-keeper|inverted wingback|referee-?bot|cyber-?assassin|space marines?|goblins?|orcs?|zombies?)\b/i);
  if (offBrandRoleMatch) {
    addViolation(
      "CHAR-01",
      "MAJOR",
      8,
      `Off-universe character/role "${offBrandRoleMatch}"`,
      "Use only the 4 canonical 6v6 role silhouettes: Armored Anchor Man Goalie (⚓ GK), Plumed Heater-Shield Knights (🛡️ DL/DR), Chunky Tiny Pony Midfielder (🐴 MID), and Hooded Twin-Dagger Rogues (🗡️ FL/FR)."
    );
  }

  const hasUniverseSpecificity =
    /(anchor man|heater shield|tiny pony|chunky.*pony|hooded rogue|twin hip dagger|build-?out line|spirit points|\bSP\b|mascot castle|scoreboard blimp|coach'?s tablet|passing triangle|peewee soccer stars|sporting spirit|poke-check)/i.test(text);
  if (!hasUniverseSpecificity) {
    addViolation(
      "CHAR-01",
      "CRITICAL",
      14,
      "Generic soccer content — lacks unmistakable Peewee Soccer Stars universe anchors.",
      "Anchor the artifact specifically in Peewee Soccer Stars (Anchor Man Goalie, Heater-Shield Knights, Tiny Pony Midfielder, Hooded Rogues, Mascot Castle, Scoreboard Blimp, Build-Out Line, Coach's Tablet, or Spirit Points)."
    );
  } else {
    strengths.push("Clearly specific to The Sporting Spirit! Peewee Soccer Stars! universe.");
  }

  // Cosmetic-specific checks
  if (artifactType === "COSMETIC_ITEM" && artifact && typeof artifact === "object") {
    const items = Array.isArray(artifact.items) ? artifact.items : [artifact];
    for (const item of items) {
      if (item.category && !CANONICAL_CONTEXT.cosmeticCategories.includes(item.category)) {
        addViolation(
          "CHAR-04",
          "MAJOR",
          8,
          `Invalid cosmetic category "${item.category}"`,
          `Use only one of the 5 canonical categories: ${CANONICAL_CONTEXT.cosmeticCategories.join(", ")}.`
        );
      }
      if (typeof item.costSp === "number") {
        if (item.costSp < 50 || item.costSp > 200 || item.costSp % 25 !== 0) {
          addViolation(
            "CHAR-04",
            "MINOR",
            5,
            `Cosmetic cost ${item.costSp} SP violates Locker Room pricing bounds`,
            "Price unlockable Locker Room cosmetics between 50 and 200 SP in multiples of 25 (respecting the 200 SP match cap)."
          );
        }
      }
      if (item.statBoost || item.gameplayBonus || /\+\d+%?\s*(speed|power|kick|shot|accuracy|range|defense|stamina)/i.test(JSON.stringify(item))) {
        addViolation(
          "CHAR-04",
          "CRITICAL",
          12,
          `Pay-to-win / gameplay stat boost detected in cosmetic "${item.name || item.id || "item"}"`,
          "Remove all gameplay stat boosts; Locker Room cosmetics MUST be 100% visual/celebration cosmetic-only."
        );
      }
    }
  } else {
    const statBoostMatch = findMatch(text, /\+\d+%?\s*(kick power|shot speed|movement speed|interception|accuracy|stamina)/i);
    if (statBoostMatch) {
      addViolation(
        "CHAR-04",
        "MAJOR",
        8,
        `Gameplay stat boost "${statBoostMatch}" found`,
        "Keep cosmetics and unlocks 100% cosmetic-only with zero gameplay stat modifiers."
      );
    }
  }

  // --- Dimension C: U8 Rules, Turn Pipeline & Terminology ---
  const forbiddenU8Match = findUnnegatedMatch(text, /\b(offside\w*|red card\w*|yellow card\w*|foul\w*|free kick\w*|penalty kick\w*|golden goal|overtime shootout|sudden death|handball)\b/i);
  if (forbiddenU8Match) {
    addViolation(
      "RULE-02",
      "CRITICAL",
      12,
      `Forbidden non-U8/v1 mechanic "${forbiddenU8Match}" included as active gameplay`,
      "Remove offside, fouls, cards, free kicks, penalty kicks, and Golden Goal (GDD §5.2 & §6 Explicit v1 Non-Goals). Use only KICKOFF, GOAL_KICK, CORNER_KICK, and THROW_IN; draws are legal."
    );
  }

  const twitchMatch = findUnnegatedMatch(text, /\b(real-?time reflex\w*|button-?mash\w*|twin-?stick|stamina bar|sprint trigger|quick-?time event|QTE|live-?action physics)\b/i);
  if (twitchMatch) {
    addViolation(
      "RULE-01",
      "MAJOR",
      8,
      `Real-time twitch mechanic "${twitchMatch}" contradicts turn-based pipeline`,
      "Describe turn-based PLANNING -> RESOLUTION_3A_BALL -> RESOLUTION_3B_BOTS play with 1-cell Chebyshev MOVE and Execute Round."
    );
  }

  // Check UI label "INTERCEPT" instead of "CLAIM"
  const interceptUiMatch = findUnnegatedMatch(text, /\b(tap|click|press|choose|select|button|wedge|label(?:ed)?)\s+["'`]?INTERCEPT["'`]?/i);
  if (interceptUiMatch) {
    addViolation(
      "RULE-03",
      "MAJOR",
      6,
      `Player-facing UI refers to "${interceptUiMatch}" instead of canonical "CLAIM" label`,
      'Always label the INTERCEPT action as "CLAIM" in player-facing Radial Menu copy, Coach tips, and tutorials (GDD §3.3).'
    );
  }

  // Check throw-in scoring directly fallacy
  if (/throw-?in.{0,45}(score(s|d)?\s+(a\s+)?goal\s+directly|direct goal)/i.test(text) && !/(cannot|can't|no!|never|without touching|not score)/i.test(text)) {
    addViolation(
      "RULE-02",
      "MAJOR",
      8,
      "Claims a Throw-In can score a goal directly",
      "Enforce GDD §2.2 & §5.2: a THROW_IN is ground-only (20% range) and CANNOT score directly without touching another bot (otherwise Goal Kick)."
    );
  }

  // Check player bot mistakes fallacy
  if (/(your|player'?s?)\s+(bots?|midfielder|striker|defender|goalie).{0,35}(whiff|overshoot|double-?touch|fumble|trip|random mistake)/i.test(text) && !/(0%|zero|never)/i.test(text)) {
    addViolation(
      "RULE-05",
      "MAJOR",
      8,
      "Describes player bots suffering random mistakes/whiffs",
      "GDD §5.1 Step 5: Mistake/Mercy Engine applies ONLY to opponent ball-releasing actions (0% mistake rate on player bots)."
    );
  }

  // Check High Kick 1-turn fallacy
  if (/high\s*kick.{0,35}(1-?turn|single-?turn|lands immediately|instant)/i.test(text)) {
    addViolation(
      "RULE-03",
      "MINOR",
      5,
      "Misstates HIGH_KICK duration as 1 turn",
      "HIGH_KICK ALWAYS takes 2 turns: Turn 1 aloft (altitude=1) flying over teammates, Turn 2 landing at altitude=0."
    );
  }

  // --- Dimension D: Ages 6-9 Pedagogical Tone & Ergonomics ---
  const harshToneMatch = findMatch(text, /\b(pathetic|loser\w*|terrible play|stupid mistake|wake up|shameful|humiliat\w*|trash talk|git gud|you suck|embarrassing|hopeless)\b/i);
  if (harshToneMatch) {
    addViolation(
      "TONE-01",
      "CRITICAL",
      12,
      `Harsh/discouraging phrasing "${harshToneMatch}" breaks Ages 6-9 Coach persona`,
      "Use warm, encouraging, sports-positive U8 coaching language ('Keep your chin up, team!', 'Nice try!', 'Awesome teamwork!')."
    );
  }

  const jargonMatch = findMatch(text, /\b(gegenpress\w*|tiki-?taka pivot|expected goals|\bxG\b|low-?block|half-?space overload|false nine|catenaccio|double pivot)\b/i);
  if (jargonMatch) {
    addViolation(
      "TONE-02",
      "MAJOR",
      6,
      `Pro-tactical jargon "${jargonMatch}" is too advanced for ages 6-9`,
      "Translate into simple, friendly U8 concepts (passing triangles, spacing, Build-Out Line, open teammate, clean pass)."
    );
  }

  // Coach Voice Pack specific checks
  if (artifactType === "COACH_VOICE_PACK" && artifact && typeof artifact === "object" && Array.isArray(artifact.clips)) {
    for (const clip of artifact.clips) {
      const script = String(clip.script || "");
      const wordCount = script.trim() ? script.trim().split(/\s+/).length : 0;
      if (wordCount > 18 || script.length > 105) {
        addViolation(
          "TONE-02",
          "MAJOR",
          6,
          `Coach clip "${clip.id || "clip"}" is ${wordCount} words (${script.length} chars), exceeding the <= 4s spoken cap (<= 18 words / <= 105 chars)`,
          "Trim Coach spoken scripts to 1-2 punchy sentences (<= 18 words, <= 105 chars) so voice playback fits inside 4 seconds."
        );
      }
      if (typeof clip.priority !== "number" || clip.priority < 1 || clip.priority > 5) {
        addViolation(
          "TONE-04",
          "MINOR",
          4,
          `Coach clip "${clip.id || "clip"}" missing valid priority 1-5`,
          "Assign canonical Coach priority 1-5 (1=Goal, 2=Rule/SetPiece, 3=Mistake/Steal/Mercy, 4=Triangle SP, 5=Positioning SP)."
        );
      }
    }
  }

  // Quiz Card specific checks
  if (artifactType === "QUIZ_CARD" && artifact && typeof artifact === "object") {
    const cards = Array.isArray(artifact.cards) ? artifact.cards : [artifact];
    for (const card of cards) {
      if (card.setPieceType && !CANONICAL_CONTEXT.legalSetPieces.includes(card.setPieceType)) {
        addViolation(
          "RULE-02",
          "CRITICAL",
          12,
          `Quiz triggers on illegal set piece "${card.setPieceType}"`,
          `Bind Dead-Ball Quiz cards only to canonical U8 SetPieceType values: ${CANONICAL_CONTEXT.legalSetPieces.join(", ")}.`
        );
      }
      if (!Array.isArray(card.choices) || card.choices.length !== 3) {
        addViolation(
          "TONE-03",
          "MAJOR",
          6,
          `Quiz "${card.quizId || "card"}" does not have exactly 3 choices`,
          "Provide exactly 3 short choices (indices 0, 1, 2) with pre-reader emoji icons and a valid correctIndex."
        );
      }
      const hasIcons = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(JSON.stringify(card));
      if (!hasIcons) {
        addViolation(
          "TONE-03",
          "MINOR",
          5,
          `Quiz "${card.quizId || "card"}" lacks visual illustration header / pre-reader icons`,
          "Add visual illustration header icons (e.g., 🚩 📐 ⚽ or 🙌 📏 ⚽) and per-choice icons for ages 6-9 early readers."
        );
      }
    }
  }

  // --- Dimension E: COPPA Privacy Gate & v1 Scope Safety ---
  const coppaPiiMatch = findUnnegatedMatch(text, /\b(create an account|sign in|login|email address|leaderboard\w*|voice chat|text chat|add friends|webcam|microphone|social feed|share to tiktok|user profile)\b/i);
  if (coppaPiiMatch) {
    addViolation(
      "COPPA-01",
      "CRITICAL",
      15,
      `COPPA violation "${coppaPiiMatch}" introduces accounts/PII/social features`,
      "Remove all accounts, logins, leaderboards, chat, and PII. The game is strictly offline single-player for ages 6-9."
    );
  }

  const monetizationMatch = findUnnegatedMatch(text, /(\$\d+(\.\d{2})?|\b(in-?app purchase|IAP|microtransaction\w*|loot\s*box\w*|battle pass|premium gems?|buy coins|sponsored ad\w*|limited-?time FOMO|season pass \$)\b)/i);
  if (monetizationMatch) {
    addViolation(
      "COPPA-02",
      "CRITICAL",
      15,
      `Monetization/ad dark pattern "${monetizationMatch}" breaks COPPA Gate`,
      "Use ONLY free, earned Spirit Points (SP) banked from good U8 play; zero real-money pricing, ads, gems, or lootboxes."
    );
  }

  const networkMatch = findUnnegatedMatch(text, /\b(cloud save|analytics tracker|google analytics|telemetry server|cloud TTS|external CDN|online multiplayer|matchmaking|WebXR|VR headset)\b/i);
  if (networkMatch) {
    addViolation(
      "COPPA-03",
      "CRITICAL",
      12,
      `Offline/v1-scope breach "${networkMatch}"`,
      `Keep 100% offline: localStorage (${SAVE_STORAGE_KEY}) only, local-only speechSynthesis (voice.localService === true), zero online multiplayer/VR/telemetry.`
    );
  }

  // Final score summation (strictly numeric 0-100)
  const totalScore =
    scores.visualAesthetic +
    scores.characterWorldFidelity +
    scores.u8RulesAccuracy +
    scores.toneErgonomics +
    scores.coppaScopeSafety;

  if (violations.length === 0) {
    strengths.push("Zero GDD style, U8 rule, pedagogical tone, or COPPA violations detected.");
  }

  const topDeductions = violations
    .slice(0, 4)
    .map((v) => `${v.ruleId} (-${v.deduction}: ${v.evidence})`)
    .join("; ");

  const reason =
    violations.length === 0
      ? `Scored ${totalScore}/100 across all 5 Peewee Soccer Stars rubric dimensions. ${strengths.join(" ")} All aesthetic, silhouette, U8 rule, Ages 6-9 tone, and COPPA constraints are fully satisfied.`
      : `Scored ${totalScore}/100 (${violations.length} style violation${violations.length === 1 ? "" : "s"} detected across ${new Set(violations.map((v) => v.dimension)).size} rubric dimension${new Set(violations.map((v) => v.dimension)).size === 1 ? "" : "s"}). Key deductions: ${topDeductions}.${strengths.length ? " Strengths retained: " + strengths.join(" ") : ""}`;

  return {
    score: totalScore,
    maxScore: 100,
    dimensionScores: scores,
    violations,
    reason,
    evaluatorMode: "deterministic_gdd_auditor",
  };
}
