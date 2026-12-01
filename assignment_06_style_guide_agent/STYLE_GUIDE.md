# Style Guide — *The Sporting Spirit! Peewee Soccer Stars!*
**Canonical Aesthetic, Narrative, Rules & Safety Style Guide for Assignment #06 (Style Guide Agent)**  
**Single Source of Truth:** `Peewee_Soccer_Stars_Master_Spec_v2.3.2.md`, `src/core/contracts.js`, `src/presentation/AssetRegistry.js`, `src/presentation/ThreeRenderer.js`

---

## 1. Universe Identity & Core Pillar (Non-Negotiable)

*The Sporting Spirit! Peewee Soccer Stars!* is a **turn-based 3D tactical U8 (ages 6–9) 6v6 soccer game** set in a vibrant **"Futuristic Toybox Knights & Rogues"** stadium. It teaches children real U8 soccer spacing, passing triangles, set-piece rules, and good sportsmanship without twitch-reflex pressure.

> **Specificity Check:** Every generated artifact—whether Coach dialogue, a Dead-Ball Quiz card, a Locker Room cosmetic, or a Campaign Match/Drill scene brief—MUST unmistakably belong to this exact universe. Generic soccer fluff, realistic FIFA/premier-league grit, or unrelated sci-fi/fantasy universes fail Specificity.

---

## 2. Enforceable Style Rules (26 Canonical Rule IDs)

### Dimension A — Visual Aesthetic & Toybox Toon Spec (`20 pts`)
| Rule ID | Title | Normative Requirement (GDD §2.1, §3.3) |
| :--- | :--- | :--- |
| **`VIS-01`** | **Toybox Toon 3-Step Cel-Shading** | Art direction MUST use chunky, rounded **Toybox Toon** proportions with 3-step cel-shaded `MeshToonMaterial` under a bright sunny sky (`#6ECBFF`) and vivid green turf. No gritty photorealism, dark moody shadows, rain/mud grime, or cyberpunk dystopia. |
| **`VIS-02`** | **Canonical Team Colors & Landmarks** | Player team (South End, `x = 0`) is strictly **Neon Blue (`#00A8FF`, accent `#7CE0FF`, dark `#004A80`)** guarded by the **Mascot Castle**. Opponent team (North End, `x = cols - 1`) is strictly **Fiery Orange (`#FF6B1A`, accent `#FFB36B`, dark `#8A2E00`)** beneath the **Giant Scoreboard Blimp**. Interactive highlights and Build-Out Lines use **Golden-Yellow (`#FFE047`)**. Never substitute red/green/black team kits or generic stadium stands. |
| **`VIS-03`** | **Sci-Fi Toybox Tech Accents** | Medieval storybook silhouettes MUST be fused with playful sci-fi toybox details: glowing hover-thruster trails, permanent team-colored ground base rings, and animated LED face visors supporting exactly the 4 canonical expressions: **`HAPPY`**, **`SURPRISE`**, **`WHIFF`**, **`GOAL`** (held `1.4s–1.8s`). |
| **`VIS-04`** | **Authentic U8 Pitch Markings (1:1)** | Pitch visuals MUST show: solid pure-white Halfway Line, Center Circle, Center Kickoff Spot, two **dashed yellow Build-Out Lines** with sideline training cones (`x = 5/9` on `LOW 14×9`, `6/12` on `MEDIUM 18×11`, `7/15` on `HIGH 22×13`), aligned 3×3 white Penalty/Goalie Box + nested 1-cell Goal Area, and 4 Corner Arcs/Flags. **STRICTLY ZERO Penalty Spot or Penalty Arc.** |
| **`VIS-05`** | **60 FPS & Reduced-Motion Budget** | Visual/VFX concepts must respect the mobile-friendly budget: `<= 12` bots, `<= 3` scene lights, `<= 60` celebration particles (`<= 12` mistake particles; `<= 12` cap in `reducedMotion`), enlarged soccer ball (`r = 1.04`) with crossed dark pentagon bands, and `60%` Optical Camouflage for the detached player bot in First-Person resolution. |

### Dimension B — Character Role Silhouettes & World Fidelity (`20 pts`)
| Rule ID | Title | Normative Requirement (GDD §2.1, §3.2, §3.3) |
| :--- | :--- | :--- |
| **`CHAR-01`** | **Exact 6v6 1-2-1-2 Roster & 4 Role Silhouettes** | Every squad has exactly 6 bots (`GK`, `DL`, `DR`, `MID`, `FL`, `FR`) across 4 unmistakable silhouettes: **Goalie (`⚓ GK`)** = Large **Armored Anchor Man** (broad steel chestplate, oversized pauldrons, padded goalie gauntlets, armored helm brow, giant metallic anchor on his back); **Defenders (`🛡️ DL`/`DR`)** = **Armored Knights** (plumed helmets, lance tips, large team-colored gold-cross heater shields); **Midfielder (`🐴 MID`)** = Small plumed knight riding an adorable **chunky tiny pony** with a team-colored draped saddle blanket; **Forwards/Strikers (`🗡️ FL`/`FR`)** = Agile **hooded rogues** (sweeping team-colored cloaks, gold cross-chest bandoliers, twin hip daggers). Never invent human teenagers, unlicensed mascots, or non-canonical roles (e.g., Wingback, Sweeper, Referee-bot). |
| **`CHAR-02`** | **Non-Violent Toybox Props** | Even though Knights hold lance tips/shields and Rogues carry twin hip daggers, they are **storybook toybox costume props only**. Never depict stabbing, slashing, injuring, knocking out, or physically tackling opponents. |
| **`CHAR-03`** | **Canonical Campaign, Drills & Camera Modes** | Reference only the canonical modes and locations: **3 Onboarding Drills** (`drill_1_triangles`, `drill_2_buildout`, `drill_3_highkick`), **5 Peewee Season Campaign Matches** (*Match 1: Rookie Park Kickoff*, *Match 2: Sunny Side Scrimmage*, *Match 3: Varsity Pitch Debut*, *Match 4: Blimp Stadium Cup*, *Match 5: The Sporting Spirit Championship*), **Custom Free Play**, **Locker Room**, and the 3 camera modes: **`SIDELINE`** (Matches 1–2), **`FIRST_PERSON`** + **`DRONE`** (Matches 3–5, with **Coach's Tablet** tilt-to-peek). |
| **`CHAR-04`** | **Canonical Cosmetic Categories & Economy** | Locker Room items MUST belong to one of the 5 canonical categories (`chassis`, `trail`, `headgear`, `cleats`, `celebrationBall`), cost **Spirit Points (`SP`)** only (`50–200 SP` in multiples of 25, matching the `200 SP` match hard cap), and be **100% cosmetic-only** (zero gameplay stat boosts, zero speed/power bonuses). |

### Dimension C — U8 Rules, Turn Pipeline & Terminology Accuracy (`20 pts`)
| Rule ID | Title | Normative Requirement (GDD §2.2, §3.1, §4, §5) |
| :--- | :--- | :--- |
| **`RULE-01`** | **Turn-Based 10-Step Pipeline (No Twitch)** | Gameplay is strictly **turn-based** (`PLANNING` → `RESOLUTION_3A_BALL` → `RESOLUTION_3B_BOTS` → `POST_TURN_FEEDBACK`). Never describe real-time sprinting, twin-stick aiming, stamina bars, button mashing, or reflex QTEs. |
| **`RULE-02`** | **Strict U8 Set-Piece & Non-Goal Rules** | Legal set pieces are ONLY `KICKOFF`, `GOAL_KICK`, `CORNER_KICK`, and `THROW_IN`. **STRICTLY FORBIDDEN** in v1: **Offside**, **Fouls**, **Yellow/Red Cards**, **Free Kicks**, **Penalty Kicks**, **Golden Goal / Overtime Shootouts** (draws are legal!). Throw-ins are ground-only (`20%` range) and **cannot score a goal directly** without touching another bot (otherwise Goal Kick). |
| **`RULE-03`** | **Canonical Actions & UI Labels** | Use only the 9 canonical actions: `MOVE` (1 Chebyshev cell), `PASS`, `SHOOT`, `HIGH_KICK` (always **2 turns**, aloft `altitude = 1` Turn 1 flying over teammates, lands Turn 2), `THROW_IN`, `STEAL` (stationary **poke-check** at `dist === 1`, zero cell swap, blocked on Goalie inside 3×3 box), `INTERCEPT` (**MUST be labeled `"CLAIM"` in all player-facing UI/dialogue!**), `BLOCK` (Goalie-only in 3×3 box), and `WAIT`. |
| **`RULE-04`** | **Exact Build-Out Line & Keep-Out Rules** | On a `GOAL_KICK`, all defending bots MUST retreat behind the **dashed yellow Build-Out Line** (`x = 5/9` on `LOW`, `6/12` on `MEDIUM`, `7/15` on `HIGH`). On `CORNER_KICK` and `KICKOFF`, defending bots stay at least **2 grid squares away** (`dist >= 2`). |
| **`RULE-05`** | **Opponent-Only Mistake/Mercy Engine** | Player bots have a **`0%` mistake rate**. Slapstick mistakes (`OVERSHOOT`, `WHIFF`, `DOUBLE_TOUCH`) trigger ONLY on opponent ball-releasing actions, with Mercy Rule scaling when the player trails by `>= 3` goals. Never describe player bots whiffing, fumbling, or suffering random failure penalties. |
| **`RULE-06`** | **Spirit Points (`SP`) Pedagogical Rewards** | SP rewards ONLY good U8 habits: **Passing Triangle** (`+10 SP`, 3 unique player bots), **Good Positioning** (`+15 SP`), **Rule Quiz** (`+25 SP` 1st try / `+10 SP` retry), **Match Completion** (`+50 SP`), and **Match Win** (`+25 SP`), capped at **`200 SP` per match**. Never award SP for solo ball-hogging, tackling, or spamming `WAIT`. |

### Dimension D — Ages 6–9 Pedagogical Tone & Child Ergonomics (`20 pts`)
| Rule ID | Title | Normative Requirement (GDD §3.3, §3.4) |
| :--- | :--- | :--- |
| **`TONE-01`** | **Warm, Encouraging Coach Persona** | Coach is upbeat, patient, celebratory, and sports-positive ("Coach", "team", "sporting spirit"). Even after a miss or deficit, Coach encourages clean passes and trying again—**never** scolds, mocks, shames, or uses sarcastic/harsh language ("pathetic", "loser", "terrible", "destroy them", "crush the enemy"). |
| **`TONE-02`** | **Ages 6–9 Readability & Brevity** | Spoken Coach voice clips MUST be **`<= 4 seconds`** (`<= 18` words / `<= 100` characters), using 1–2 short, lively sentences and simple U8 vocabulary. Avoid dense tactical jargon (no "gegenpressing", "inverted wingback", "xG", "low-block pivot"). |
| **`TONE-03`** | **Icon-First & Pre-Reader Accessibility** | UI copy, Radial Menu wedges (`>= 52px`, 3–6 wedges, zero nested sub-menus), Coach's Tablet, and Dead-Ball Quiz Cards MUST pair short labels with clear icons/emojis (e.g., `⚓ GK`, `🛡️ DL`, `🐴 MID`, `🗡️ FL`, `🧤 🚧 ⚽`, `🙌 📏 ⚽`) and support local read-aloud TTS + Coach Subtitle Toast. |
| **`TONE-04`** | **Coach Voice Priority Discipline** | Coach triggers follow the strict 1-clip-per-turn priority order: `1. GOAL_SCORED (Player)` > `2. WHISTLE_BLOWN / Rule / Restart` > `3. BOT_MISTAKE_TRIGGERED / BALL_STOLEN` > `4. Passing Triangle SP` > `5. Good Positioning SP`. |

### Dimension E — COPPA Privacy Gate & v1 Scope Safety (`20 pts`)
| Rule ID | Title | Normative Requirement (GDD §1, §6.1, §6.2) |
| :--- | :--- | :--- |
| **`COPPA-01`** | **Zero Accounts, PII, or Social Chat** | Strictly ZERO accounts, logins, usernames, emails, leaderboards, friend lists, voice chat, text chat, camera, or microphone permissions. |
| **`COPPA-02`** | **Zero Monetization, Ads, or Dark Patterns** | Strictly ZERO real-money purchases (IAP), microtransactions, lootboxes, battle passes, gems/premium currencies, third-party ads, or FOMO countdown timers. Only earned **Spirit Points (`SP`)** exist. |
| **`COPPA-03`** | **100% Offline & Local-Only Persistence/TTS** | Strictly ZERO external runtime network requests, analytics telemetry, cookies, cloud saves, external CDNs, or runtime LLM API calls inside the game. Persistence uses ONLY `localStorage` (`sportingSpiritSave_v1`), and TTS filters strictly to `voice.localService === true`. |
| **`COPPA-04`** | **Explicit v1 Non-Goals Compliance** | Strictly NO WebXR/VR, NO online multiplayer, NO offside/fouls/free kicks/penalty kicks/Golden Goal. |

---

## 3. Non-Binary Evaluation Rubric (`0–100` Scale)

The Evaluator **NEVER** outputs a binary Pass/Fail verdict. Every evaluation returns:
1. **`score`** (`0–100` integer): sum of 5 dimension scores (`0–20` each).
2. **`dimensionScores`**: `{ visualAesthetic, characterWorldFidelity, u8RulesAccuracy, toneErgonomics, coppaScopeSafety }`.
3. **`violations`**: array of exact violated Rule IDs (`VIS-*`, `CHAR-*`, `RULE-*`, `TONE-*`, `COPPA-*`), severity (`CRITICAL` = `-12` to `-20`, `MAJOR` = `-6` to `-10`, `MINOR` = `-2` to `-5`), exact quoted `evidence` from the draft, and concrete `fixGuidance`.
4. **`reason`**: a clear, multi-sentence analytical justification citing both strengths and every remaining deduction.

### Score Bands (Informational Diagnostics — Target Convergence Threshold: `>= 92`)
- **92–100 (Exemplary Spec Alignment):** Unmistakably *The Sporting Spirit! Peewee Soccer Stars!*, zero critical/major violations, ready for integration.
- **75–91 (Needs Targeted Refinement):** Recognizable universe, but contains 1–3 specific rule, terminology, color, or tone infractions requiring Refiner repair.
- **50–74 (Significant Style Drift):** Multiple GDD contradictions (e.g., forbidden mechanics like offside/penalties, wrong silhouettes/colors, or tone mismatches).
- **0–49 (Critical Violation / Generic Content):** Fails Specificity or breaks COPPA/non-violence/U8 core pillars; requires full autonomous rewrite by Refiner.
