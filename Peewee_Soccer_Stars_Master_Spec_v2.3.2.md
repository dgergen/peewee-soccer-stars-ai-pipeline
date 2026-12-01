# The Sporting Spirit! Peewee Soccer Stars!
## Unified Master Game Design & Executable Contract Specification (v2.3.2 — Complete Post-Audit Normative Spec)

| Field | Value |
| :--- | :--- |
| **Project Title** | The Sporting Spirit! Peewee Soccer Stars! |
| **Document Version** | v2.3.2 (Complete Standalone Normative Baseline — Supersedes v2.3.1; resolves Audits #1, #2, & #3) |
| **Target Platforms** | Desktop & Mobile Browsers (Landscape-Locked on Touch/Mobile; 3D Sideline Chessboard & 1st-Person) |
| **Target Audience** | U8 Peewee Soccer Players (Ages 6–9) & Youth Coaches |
| **Tech Stack** | Vite (with dedicated `three` manual chunk split), Vanilla ES6 JavaScript, Three.js (`0.147.0`), Hybrid `AudioManager.js` (Web Audio API + Local Audio Manifest + Local-Only `window.speechSynthesis`), Vitest, ESLint |
| **Asset Strategy** | 100% Procedural Toybox Toon Three.js & Web Audio for v1, routed through `AssetRegistry.js` (`GLTFLoader` + `public/assetOverrides.json`) and `AudioManager.js` (`public/assets/audio/manifest.json`) for zero-code drop-in upgrades with zero 404 console errors (including inline SVG favicon) |

---

## 1. Executive Summary & Humble Object Architecture

*The Sporting Spirit! Peewee Soccer Stars!* is a turn-based 3D tactical sports game teaching 6-to-9-year-old players the rules, spacing, and teamwork of U8 6v6 soccer without twitch-reflex pressure. Players start in **Sideline 3D Chessboard Mode** (Campaign Matches 1–2) and graduate to **First-Person On-Pitch Mode** with a 1-button **Coach's Drone View Toggle** (Campaign Matches 3–5).

The codebase enforces a strict **Humble Object Pattern**:
- **Core Contracts & Read-Only Queries (`src/core/`):** Single source of truth for schemas (`contracts.js`, `types.d.ts`), `EventBus.js`, salted `RNGService.js`, `SaveManager.js`, `PGNLogger.js`, and `RuleQueries.js` (pure read-only query bridge so Presentation never imports `src/logic/` directly—enforced by ESLint).
- **Pure Logic Layer (`src/logic/`):** 100% deterministic headless rules engine with zero `three`, `window`, `document`, `navigator`, `localStorage`, or `Math.random()` references (enforced by ESLint).
- **Presentation Layer (`src/presentation/`, `src/main.js`):** Reads `GameState` / `PreviewState` and `RuleQueries.js`, subscribes to `EventBus`, and emits ONLY canonical `UI_*` events.
- **Runtime Heuristic Subsystems:** Three local deterministic subsystems (Tactical Possession AI, Opponent-Only Mistake/Mercy Engine, Pedagogical Coach/Referee) running at 60 FPS with **\$0.00 API cost** and **zero COPPA data collection**.

---

## 2. Field Geometry, Multi-Density Grids, & Ball Physics

### 2.1 Field Geometry & Coordinate System
- Physical pitch is constant `100 × 100` Three.js world units (`worldLength = 100` along World X, `worldWidth = 100` along World Z, vertical altitude along World Y).
- Logical 0-indexed 2D matrix:
  - `x ∈ [0, cols - 1]` along Pitch Length (`x = 0` is Player's defended South endline; `x = cols - 1` is Opponent's defended North endline).
  - `y ∈ [0, rows - 1]` along Pitch Width (`y = 0` is Left Sideline; `y = rows - 1` is Right Sideline).
  - `midfieldX = cols / 2` (Player defensive half: `x < midfieldX`; attacking half: `x >= midfieldX`).
  - `cellSizeX = 100 / cols`, `cellSizeZ = 100 / rows`.
  - `gridToWorld(cell, altitude)`: `worldX = (cell.x + 0.5) * cellSizeX`, `worldZ = (cell.y + 0.5) * cellSizeZ`, `worldY = altitude === 1 ? 3.5 : 0.0` (High Kick visual arc peaks at `y = 4.5`).
- **Directional Landmarks:**
  - South End (`worldX < 0`, logical `x = -1`): Player's **Neon Blue Goal** (`#00A8FF`) + **Mascot Castle**.
  - North End (`worldX > 100`, logical `x = cols`): Opponent's **Fiery Orange Goal** (`#FF6B1A`) + **Giant Scoreboard Blimp**.

| Grid Density | `cols × rows` | `centerRow` | Goal Aperture (`centerRow ± 1`) | Player 3×3 Penalty / Goalie Box | Opponent 3×3 Penalty / Goalie Box | Build-Out Lines (`P / O`) | Default Turns / Half |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`LOW`** | `14 × 9` | `4` | `3, 4, 5` | `x: 0..2, y: 3..5` | `x: 11..13, y: 3..5` | `x = 5 / x = 9` | `18` |
| **`MEDIUM`** *(Default)* | `18 × 11` | `5` | `4, 5, 6` | `x: 0..2, y: 4..6` | `x: 15..17, y: 4..6` | `x = 6 / x = 12` | `22` |
| **`HIGH`** | `22 × 13` | `6` | `5, 6, 7` | `x: 0..2, y: 5..7` | `x: 19..21, y: 5..7` | `x = 7 / x = 15` | `26` |

*(Custom Free Play additionally allows `10`, `20`, or `30` turns per half. Every grid size places both U8 Build-Out Lines on exact integer grid lines equidistant between each 3×3 Penalty Area edge and the Halfway Line: `getBuildOutLineX(grid, PLAYER) = (3 + cols/2) / 2`, `OPPONENT = (cols - 3 + cols/2) / 2`.)*

#### Base Kickoff 1-2-1-2 Formations (Player; Opponent mirrored via `(cols - 1 - x, rows - 1 - y)`)
| Bot Role | `LOW` (`14×9`) | `MEDIUM` (`18×11`) | `HIGH` (`22×13`) |
| :--- | :--- | :--- | :--- |
| `GOALIE` | `(1, 4)` | `(1, 5)` | `(1, 6)` |
| `DEFENDER_L` | `(3, 2)` | `(4, 3)` | `(5, 4)` |
| `DEFENDER_R` | `(3, 6)` | `(4, 7)` | `(5, 8)` |
| `MIDFIELDER` | `(5, 4)` | `(6, 5)` | `(8, 6)` |
| `FORWARD_L` | `(6, 3)` | `(8, 4)` | `(10, 5)` |
| `FORWARD_R` | `(6, 5)` | `(8, 6)` | `(10, 7)` |

### 2.2 Bot Movement & Percentage-Based Ball Physics
- **Distance Metric:** Chebyshev `max(|x2 - x1|, |y2 - y1|)`. `MOVE` = 1 Chebyshev cell/turn across all densities.
- **Range & Speed Formula:** `cells = Math.max(1, Math.round(percentage * cols))`; 2D integer Bresenham line from `source` (exclusive) to `target` (inclusive).

| Action | Max Range | Speed / Turn | `LOW` (`14`) | `MED` (`18`) | `HIGH` (`22`) | Altitude | Turns | Direct Goal? |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `PASS` / `SHOOT` | `40%` | `25%` | `6 / 4` | `7 / 5` | `9 / 6` | `0` | 1–2 | Yes |
| `HIGH_KICK` | `30%` | `15%` | `4 / 2` | `5 / 3` | `7 / 3` | T1: `1`, T2: `0` | Always 2* | Yes |
| `THROW_IN` | `20%` | Full | `3 / 3` | `4 / 4` | `4 / 4` | `0` | Always 1 | **No** (untouched → Goal Kick) |

*\*`HIGH_KICK` splits across 2 turns: Turn 1 advances `Math.ceil(path.length / 2)` cells at `altitude = 1` (or arcs aloft in place when `path.length === 1`); Turn 2 advances the remainder and lands at `altitude = 0`.*
- **In-Bounds Invariant:** `BallState.pos` MUST always remain strictly in-bounds (`0 <= x < cols, 0 <= y < rows`). Goal projections (`x = -1` or `x = cols`) exist only as `PitchPoint` targets / `crossPoint` payloads.

---

## 3. Game Modes, Economy, Art Direction, UI/UX, & Audio

### 3.1 Game Modes & Campaign Perspective Progression
- **Mode 1 — Coach's Sideline Chalkboard (3 Onboarding Drills — Sideline View):**
  - *Drill 1 (`drill_1_triangles`, `14×9`, 8 turns):* Objective = complete a 3-bot Passing Triangle (`+10 SP`) or score a player goal.
  - *Drill 2 (`drill_2_buildout`, `14×9`, 8 turns):* Objective = complete the **Goal Kick itself** out of the penalty area (`x >= 3`, tracked via `_activeGoalKickFlight`, including Step 8e lead passes) while defenders retreat behind the dashed yellow Build-Out Line (`x = 5`). If a Goal Kick attempt lands without reaching a teammate and turns remain, Drill 2 automatically resets a fresh Player `GOAL_KICK` with `COACH_DRILL2_RETRY` (*"Nice try! Let's reset the Goal Kick — try a shorter pass to a Defender!"*) so kids can keep practicing until they succeed.
  - *Drill 3 (`drill_3_highkick`, `18×11`, 10 turns):* Objective = take the opening Throw-In, then execute an **explicit player-queued** 2-turn `HIGH_KICK` landing in-bounds in the opponent half (tracked across its 2-turn flight until landing, rejecting OOB kicks), or score a player goal.
  - **Drill Completion & Anti-Farming Rule (Pure Logic):** A drill completes ONLY when its objective is met (clock expiry without meeting the objective yields `0 SP` and does not mark the drill complete). Replaying an already-completed drill yields `0` bankable SP (`GameManager.getBankableMatchSp()`). Drills never trigger the 3-turn Coach auto-restart fallback.
- **Mode 2 — Peewee Season Campaign (5 Matches):**
  - Matches 1–2 (`LOW` `14×9`, `ROOKIE`, `18 turns/half`): Locked to **Sideline 3D Chessboard Mode** (free camera toggle hidden).
  - Matches 3–4 (`MEDIUM` `18×11`, `VARSITY`, `22 turns/half`): **First-Person On-Pitch Mode** + **Coach's Drone View Toggle** unlocked during `PLANNING`.
  - Match 5 (`HIGH` `22×13`, `ALL_STAR`, `26 turns/half`): **First-Person On-Pitch Mode** + **Drone View Toggle**.
  - Completing a match unlocks the next; draws are legal (`allowDraws: true`); winning adds `+25 SP`.
- **Mode 3 — Custom Free Play:** Configurable density (`LOW`/`MEDIUM`/`HIGH`), difficulty (`ROOKIE`/`VARSITY`/`ALL_STAR`), match length (`Quick 20` / `Standard 40` [default] / `Long 80` total turns = `10` / `20` / `40` per half), and free camera switching (`SIDELINE`/`FIRST_PERSON`/`DRONE`).

### 3.2 Spirit Points Economy, Anti-Farming, & 20-Item `COSMETICS_CATALOG`
- **Earning Rules (Max `200 SP` per match; banked via `GameManager.getBankableMatchSp()` strictly at `MATCH_END`):**
  - **Active Order Definition:** Only **valid, explicit, non-`WAIT`** player orders (`v.valid && action !== Action.WAIT`) count toward `_explicitPlayerActionsThisMatch` and `_lastExplicitActionTurn`. Queuing `WAIT` alone cannot farm SP.
  - **Passing Triangle:** `+10 SP`, 4-turn cooldown, max `3`/half (`ball.passChainBotIds` reaches 3 unique player bots via `PASS` or `HIGH_KICK`, including teammate lead-pass reception).
  - **Good Positioning:** `+15 SP`, 5-turn cooldown, max `2`/half (`>= 3` on `LOW` or `>= 4` on `MED`/`HIGH` outfield player bots in role zone with pairwise `Chebyshev dist >= 2`, **only if the player issued an explicit active non-`WAIT` order within the last 2 turns**).
  - **Rule Quiz (1st Try / Retry):** `+25 SP` / `+10 SP` (1 retry allowed).
  - **Match Completion / Win:** `+50 SP` / `+25 SP` bonus (**requires `>= 3` explicit active non-`WAIT` player orders in non-drill matches** — an intentional kid-friendly participation reward for ages 6–9 that blocks zero-input and `WAIT`-spam farming).

| Category | ID | Display Name | Cost (SP) | Procedural Preset |
| :--- | :--- | :--- | :--- | :--- |
| `chassis` | `chassis_default` | Team Classic *(Default)* | `0` | `solid_team` |
| `chassis` | `chassis_neon_stripe` | Neon Cyber-Stripe | `50` | `stripe_neon` |
| `chassis` | `chassis_bumblebee` | Bumblebee Gold | `75` | `stripe_gold` |
| `chassis` | `chassis_galaxy` | Galaxy Swirl | `100` | `swirl_galaxy` |
| `trail` | `trail_default` | Standard Ion Glow *(Default)* | `0` | `glow_blue` |
| `trail` | `trail_rainbow` | Rainbow Sparkles | `75` | `particles_rainbow` |
| `trail` | `trail_zoom_bubbles` | Comic "ZOOM!" Bubbles | `100` | `billboard_zoom` |
| `trail` | `trail_pixel_flame` | Pixel Flame | `125` | `cubes_flame` |
| `headgear` | `headgear_default` | None *(Default)* | `0` | `none` |
| `headgear` | `headgear_dragon_shades` | Dragon Mascot Sunglasses | `100` | `shades_dragon` |
| `headgear` | `headgear_foam_antenna` | Foam Finger Antenna | `125` | `antenna_foam` |
| `headgear` | `headgear_viking` | Viking Helmet | `150` | `helmet_viking` |
| `cleats` | `cleats_default` | Standard Holo-Cleats *(Default)* | `0` | `holo_cyan` |
| `cleats` | `cleats_spring_boots` | Giant Cartoon Spring-Boots | `125` | `spring_boots` |
| `cleats` | `cleats_rocket_gold` | Golden Rocket Cleats | `150` | `rocket_gold` |
| `cleats` | `cleats_turbo_lightning` | Turbo Lightning Boots | `175` | `lightning_boots` |
| `celebrationBall` | `ball_default` | Classic Peewee Ball *(Default)* | `0` | `ball_classic` |
| `celebrationBall` | `ball_confetti_flip` | Confetti Cannon Flip | `150` | `celebration_confetti` |
| `celebrationBall` | `ball_disco` | Disco Soccer Ball | `175` | `ball_disco` |
| `celebrationBall` | `ball_retro_poly` | Classic Retro Polygon Ball | `200` | `ball_retro_poly` |

### 3.3 Visual Style, Futuristic Toybox Knights & Rogues Silhouettes, & Presentation Ergonomics
- **Intentional "Futuristic Toybox Knights & Rogues" Theme (`ThreeRenderer.js` & `AssetRegistry.js`):** Blends unmistakable medieval-fantasy storybook role silhouettes with playful sci-fi toybox details (glowing hover-thruster trails, expressive animated LED face visors `HAPPY`/`SURPRISE`/`WHIFF`/`GOAL` held `1.4s–1.8s`, and cyber/cartoon Locker Room cosmetics). Three.js `0.147.0`, `MeshToonMaterial` (3-step cel-shading), Neon Blue (`#00A8FF`, South + Mascot Castle) vs. Fiery Orange (`#FF6B1A`, North + Scoreboard Blimp), 60 FPS budget (`<= 12` bots, `<= 3` lights, `<= 60` celebration / `<= 12` mistake particles).
- **Distinct Role Silhouettes:**
  - **Goalie (`GOALIE`):** Large Armored Anchor Man (broad steel chestplate, oversized pauldrons, padded goalie gauntlets, armored helm brow, and a giant metallic anchor mounted on his back).
  - **Defenders (`DEFENDER_L`, `DEFENDER_R`):** Armored Knights with plumed helmets, lance tips, and large team-colored gold-cross heater shields held out front.
  - **Midfielder (`MIDFIELDER`):** Small plumed knight riding an adorable chunky tiny pony with a team-colored draped saddle blanket.
  - **Strikers / Forwards (`FORWARD_L`, `FORWARD_R`):** Agile hooded rogues in sweeping team-colored cloaks, gold cross-chest bandoliers, and twin hip daggers.
  - Locker Room provides a 4-role preview switcher (`Goalie`, `Defender`, `Midfielder`, `Striker`) on the rotating 3D pedestal.
- **Authentic U8 Peewee Soccer Pitch Markings (3D Pitch & 2D Coach's Tablet — 1:1 with Rules):**
  - **Solid Pure White Halfway Line** + **Center Circle** + **Center Kickoff Spot**.
  - **Two Dashed Yellow Build-Out Lines + Sideline Training Cones** placed on exact integer grid lines (`getBuildOutLineX`: `5/9` on `14×9`, `6/12` on `18×11`, `7/15` on `22×13`) matching the Goal Kick retreat rule 1:1.
  - **Aligned Outer White Penalty Area (= Exact 3×3 Logical Goalie Box)** with crisp inner team-colored accent border, plus a nested 1-cell white **Goal Area (6-yard box)** in front of each goal mouth. Zero Penalty Spot or Penalty Arc (no penalty kicks in v1).
  - **Corner Kick Arcs & Corner Flags** at all 4 pitch corners.
- **Possessed Ball Clarity & Sideline Readability:** Every bot displays a permanent **team-colored ground base ring** (`#00A8FF` Blue / `#FF6B1A` Orange) and bold team-colored armor/tabard accents; the soccer ball renders enlarged (`r = 1.04`) with crossed dark pentagon bands and a crisp ground shadow so it reads cleanly from Sideline view. When a bot holds the ball, `ThreeRenderer.js` renders the soccer ball **offset clearly in front of where the carrier is facing** (`+X` for Player, `-X` for Opponent) plus a glowing white **possession ring** under the carrier (logical `BallState.pos` remains on the grid cell). The 2D Coach's Tablet also offsets the ball dot slightly in front of the carrier (clamped inside SVG bounds) so the carrier's role label (`MID`, etc.) stays unobstructed.
- **Selectable Grid, Hover Feedback, & First-Person Teammate-Chip Targeting:** `MOVE` tiles render in translucent **Team Neon Blue (`#00A8FF`)** with crisp `EdgesGeometry` borders; hovering any selectable tile highlights it in bright golden-yellow (`#FFE047`) with a live trajectory preview arrow. While targeting a `PASS`, `HIGH_KICK`, or `THROW_IN`, every in-range teammate's chip in `#bot-strip` glows golden (`🎯`) so tapping a teammate's chip targets their grid cell directly—allowing effortless First-Person passing even to teammates beside or behind the camera. Every bot chip displays a clear role icon (`⚓ GK`, `🛡️ DL`, `🛡️ DR`, `🐴 MID`, `🗡️ FL`, `🗡️ FR`) for early readers.
- **Staged 3A → 3B Visual Playback & 3D Coin Toss:** Ball flight plays cell-by-cell through `BALL_MOVED_CELL` waypoints with `SAVE!`/`PICKED!` callouts, staging 3B bot movement glides briefly after 3A (`0.24s` delay; `0s` in `reducedMotion`). During `COIN_TOSS`, a spinning 3D coin is hero-framed above midfield above a transparent bottom-docked call prompt.
- **Camera, HUD, & Accessibility (`CameraController.js`, `CoachTabletHUD.js`, `RadialMenu.js`):**
  - `SIDELINE`, `FIRST_PERSON` (occupied `viewpointBotId` bot is completely invisible while inhabited so it never obstructs view and reappears immediately when teleporting to another ally or toggling `DRONE`/`SIDELINE`; tapping a different teammate who owns the ball or is the set-piece taker teleports into them **and** immediately opens the Radial Menu on the first tap; during visual resolution, stationary camera reveals the detached bot with `60%` Optical Camouflage only when it moves away), `DRONE` (planning-only overview toggle).
  - `CoachTabletHUD`: `1.3x` scaled (max `70%` viewport), toggled via button/`Tab`/`M` or First-Person downward tilt (`pitch < -25°` held `200ms` raises; `pitch > -12°` held `200ms` lowers; disabled during radial/targeting). Clicking bot sets `highlightedBotId` (3D vertical beacon) without moving camera. `⏪`/`⏩` (`>= 56px`) scrubs immutable `PreviewState`. Auto-lowers & locks during resolution.
  - `RadialMenu`: 3–6 context-valid icon-first wedges (`>= 52px`), zero nested sub-menus, `INTERCEPT` labeled `"CLAIM"`. When targeting `MOVE` or `CLAIM` (`INTERCEPT`) for the inhabited `viewpointBotId` bot in `FIRST_PERSON` mode (where side/rear squares sit off-screen beneath eye level), `RadialMenu` renders a non-blocking, camera-yaw-aligned **8-way directional compass pad** (`↖ ↑ ↗ / ← ✖ → / ↙ ↓ ↘`, `58×58px` touch targets, with `⚽`/`🔵`/`🟠` occupancy badges and a center `🧲 HERE` option for `CLAIM`).
  - Unified responsive bottom HUD bar (zero overlap at `1280×720`); portrait `"Rotate Your Device!"` overlay triggers **only on touch/mobile portrait devices** (with a `"Play Anyway"` dismiss button).
  - `reducedMotion = true`: disables shake/orbits/shimmer (flat `60%` camo), caps particles `<= 12`, shortens Lerps to `0.2s`.
  - Keyboard: `Space` executes round (blocked while Quiz/Coin Toss/Settings modals are open); `Tab` never hijacks focus inside modals.

### 3.4 Hybrid Audio, 14-Entry `CoachVoiceCatalog`, & Exact 4-Card `QUIZ_BANK`
- Procedural Web Audio dynamic soundtrack (Planning groove → `1.4s` Resolution swell → stingers) + slapstick foley + optional local `./assets/audio/manifest.json` `.ogg`/`.mp3` override + COPPA local-only `speechSynthesis` (`voice.localService === true` ONLY) + default-enabled Coach Subtitle Toast.
- **Priority Order (Max 1 Clip/Turn):** `1. GOAL_SCORED (Player)` > `2. WHISTLE_BLOWN / Rule / Restart Reminder` > `3. BOT_MISTAKE_TRIGGERED / BALL_STOLEN` > `4. Passing Triangle SP` > `5. Good Positioning SP`.

| ID | Priority | Script (`<= 4s`) |
| :--- | :--- | :--- |
| `COACH_WELCOME_SIDELINE` | `2` | *"Welcome to the sideline, Coach! Tap a bot to plan your play!"* |
| `COACH_WELCOME_FPS` | `2` | *"Time to hit the pitch! Tilt down to peek at your Coach Tablet!"* |
| `COACH_RULE_BUILDOUT` | `2` | *"Goal kick! Everyone on defense waits behind the build-out line!"* |
| `COACH_RULE_THROWIN` | `2` | *"Sideline throw-in! Keep it short and on the ground!"* |
| `COACH_RULE_CORNER` | `2` | *"Corner kick! Aim near the goal box for your teammates!"* |
| `COACH_RESTART_REMINDER` | `2` | *"Tap your bot with the ball to restart play!"* |
| `COACH_DRILL2_RETRY` | `2` | *"Nice try! Let's reset the Goal Kick — try a shorter pass to a Defender!"* |
| `COACH_PRAISE_TRIANGLE` | `4` | *"Awesome passing triangle! That's real teamwork!"* |
| `COACH_PRAISE_SPACING` | `5` | *"Love that spacing! Way to spread out on the pitch!"* |
| `COACH_COMEDY_WHIFF` | `3` | *"Whoa, they whiffed it! Now's your chance!"* |
| `COACH_BALL_STOLEN` | `3` | *"Zip-zap! Awesome poke-check steal!"* |
| `COACH_GOAL_PLAYER` | `1` | *"GOOOAL! What a sporting spirit play!"* |
| `COACH_MERCY_ENCOURAGE` | `3` | *"Keep your chin up, team! Focus on clean passes!"* |
| `COACH_LOCKER_WELCOME` | `2` | *"Welcome to the locker room! Spend your Spirit Points!"* |

#### Exact 4-Card Dead-Ball `QUIZ_BANK` (Illustrated, Read-Aloud, & Post-Goal Delayed)
- Each card displays a visual illustration header (`🧤 🚧 ⚽`, `🙌 📏 ⚽`, `🚩 📐 ⚽`, `🪙 🏟️ ⚽`) AND per-choice icons for pre-readers, reads both the question and all 3 numbered choices aloud via COPPA local-only Coach TTS (with a `"🔊 READ"` replay button), provides explicit ✅/❌ feedback + highlights the true correct choice in green (including after 2 misses so kids always learn the rule), and delays `2.2s` (`0.7s` in `reducedMotion`) after a goal so it never covers the `"GOOOAL!"` celebration.
| Trigger `SetPieceType` | `quizId` | Question | Choices (`0`, `1`, `2`) | `correctIndex` |
| :--- | :--- | :--- | :--- | :--- |
| `GOAL_KICK` | `quiz_buildout_line` | *"Goal Kick! Where must the defending team wait before the kick?"* | `0`: `"Behind the dashed yellow Build-Out Line!"` / `1`: `"Right inside the goalie's box!"` / `2`: `"Off the field on the bench!"` | `0` |
| `THROW_IN` | `quiz_throw_in_rule` | *"Sideline Throw-In! Can a throw-in score a goal directly without touching anyone?"* | `0`: `"Yes, it counts for double points!"` / `1`: `"No! Another bot must touch it first, or it's a Goal Kick."` / `2`: `"Only if you throw it super high!"` | `1` |
| `CORNER_KICK` | `quiz_corner_kick` | *"Corner Kick! How far back must defenders stand from the corner ball?"* | `0`: `"Right on top of the ball!"` / `1`: `"At least 2 grid squares away!"` / `2`: `"All the way at the opposite goal!"` | `1` |
| `KICKOFF` | `quiz_kickoff_rule` | *"Kickoff Time! After a goal is scored, which team takes the next kickoff?"* | `0`: `"The team that just scored!"` / `1`: `"Both teams kick at the same time!"` / `2`: `"The team that was scored on!"` | `2` |

---

## 4. Canonical Contracts (`src/core/contracts.js` & `src/core/types.d.ts`)

```ts
export const CONTRACT_VERSION = 1;
export const GAME_STATE_SCHEMA_VERSION = 1;
export const PGN_SCHEMA_VERSION = 1;
export const SAVE_SCHEMA_VERSION = 1;
export const SAVE_STORAGE_KEY = "sportingSpiritSave_v1";

export enum Phase {
  MATCH_START = "MATCH_START", COIN_TOSS = "COIN_TOSS", PRE_WHISTLE_SET_PIECE = "PRE_WHISTLE_SET_PIECE",
  PLANNING = "PLANNING", RESOLUTION_3A_BALL = "RESOLUTION_3A_BALL", RESOLUTION_3B_BOTS = "RESOLUTION_3B_BOTS",
  POST_TURN_FEEDBACK = "POST_TURN_FEEDBACK", HALF_TIME = "HALF_TIME", MATCH_END = "MATCH_END",
}
export enum Action {
  MOVE = "MOVE", PASS = "PASS", SHOOT = "SHOOT", HIGH_KICK = "HIGH_KICK", THROW_IN = "THROW_IN",
  STEAL = "STEAL", INTERCEPT = "INTERCEPT", BLOCK = "BLOCK", WAIT = "WAIT",
}
export enum SetPieceType { KICKOFF = "KICKOFF", GOAL_KICK = "GOAL_KICK", CORNER_KICK = "CORNER_KICK", THROW_IN = "THROW_IN" }
export enum Team { PLAYER = "PLAYER", OPPONENT = "OPPONENT" }
export enum BotRole { GOALIE = "GOALIE", DEFENDER_L = "DEFENDER_L", DEFENDER_R = "DEFENDER_R", MIDFIELDER = "MIDFIELDER", FORWARD_L = "FORWARD_L", FORWARD_R = "FORWARD_R" }
export enum Difficulty { ROOKIE = "ROOKIE", VARSITY = "VARSITY", ALL_STAR = "ALL_STAR" }
export enum GridDensity { LOW = "LOW", MEDIUM = "MEDIUM", HIGH = "HIGH" }
export enum CameraMode { SIDELINE = "SIDELINE", FIRST_PERSON = "FIRST_PERSON", DRONE = "DRONE" }
export enum MistakeType { OVERSHOOT = "OVERSHOOT", WHIFF = "WHIFF", DOUBLE_TOUCH = "DOUBLE_TOUCH" }
export enum SpiritPointReason {
  PASSING_TRIANGLE = "PASSING_TRIANGLE", GOOD_POSITIONING = "GOOD_POSITIONING",
  QUIZ_FIRST_TRY = "QUIZ_FIRST_TRY", QUIZ_RETRY = "QUIZ_RETRY",
  MATCH_COMPLETION = "MATCH_COMPLETION", MATCH_WIN = "MATCH_WIN",
}

export interface GridCoord { x: number; y: number; } // Strictly 0 <= x < cols, 0 <= y < rows
export interface PitchPoint { x: number; y: number; } // Allows projected goal line x = -1 or cols
export interface QueuedAction { botId: string; action: Action; target: PitchPoint; isExplicitPlayerInput: boolean; }
export interface BotState {
  id: string; team: Team; role: BotRole; pos: GridCoord; isGoalie: boolean;
  isPlayerControlled: boolean; isInterceptPositioned: boolean;
  queuedAction: QueuedAction | null; defaultIntent: QueuedAction | null;
}
export interface BallState {
  pos: GridCoord; altitude: 0 | 1; ownerBotId: string | null; lastTouchTeam: Team | null;
  isPossessed: boolean; isUntouchedThrowIn: boolean; looseCoverBotId: string | null;
  canBeStolen: boolean; stealCooldownUntilTurn: number; inFlight: boolean;
  flightAction: Action.PASS | Action.SHOOT | Action.HIGH_KICK | Action.THROW_IN | null;
  flightPath: PitchPoint[]; flightSpeedCells: number; flightTurnsRemaining: number;
  lastVector: { dx: number; dy: number }; passChainBotIds: string[];
}
export interface SetPieceState {
  type: SetPieceType; team: Team; restartPos: GridCoord; ballPos: GridCoord;
  takerBotId: string; validTakerActions: Action[]; validNonTakerActions: Action[];
  positioningComplete: boolean;
}
export interface QuizState {
  active: boolean; quizId: string; question: string; choices: [string, string, string];
  correctIndex: 0 | 1 | 2; attempts: number;
}
export interface GameState {
  schemaVersion: number; matchId: string; masterSeed: number;
  mode: "DRILL" | "CAMPAIGN" | "FREE_PLAY"; modeId: string;
  gridDensity: GridDensity; difficulty: Difficulty;
  phase: Phase; half: 1 | 2; turn: number; turnsLeft: number; maxTurnsPerHalf: number; kickoffTeamHalf1: Team;
  score: { player: number; opponent: number }; matchSpEarned: number;
  spCaps: { lastTriangleTurn: number; trianglesThisHalf: number; lastPositioningTurn: number; positioningThisHalf: number; };
  setPiece: SetPieceState | null; quiz: QuizState | null;
  cameraMode: CameraMode; viewpointBotId: string | null; highlightedBotId: string | null;
  grid: { cols: number; rows: number; worldLength: 100; worldWidth: 100 };
  ball: BallState; bots: BotState[];
  rules: { offsideEnabled: false; foulsEnabled: false; ownGoalsEnabled: true; mercyRuleThreshold: 3; throwInCanScoreDirectly: false; allowDraws: true; };
}

export interface EventMap {
  // Presentation -> GameManager (ONLY legal state-mutation entrypoints)
  UI_SELECT_BOT: { botId: string | null };
  UI_HIGHLIGHT_BOT_FROM_TABLET: { botId: string | null };
  UI_SWITCH_VIEWPOINT: { botId: string | null; cameraMode: CameraMode };
  UI_QUEUE_ACTION: { action: QueuedAction };
  UI_EXECUTE_ROUND: Record<string, never>;
  UI_COIN_TOSS_CALL: { call: "HEADS" | "TAILS" };
  UI_QUIZ_ANSWERED: { quizId: string; choiceIndex: 0 | 1 | 2 };
  UI_TOGGLE_CAMERA_MODE: { cameraMode: CameraMode };

  // GameManager -> Presentation / Audio / Tablet / PGN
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
  contractsVersion: number; pgnSchemaVersion: number;
  gridDensity: GridDensity; difficulty: Difficulty; masterSeed: number;
}
export interface PGNRecord {
  turn: number; half: 1 | 2; committedActions: QueuedAction[];
  events: Array<{ type: keyof EventMap; payload: unknown }>;
  snapshotAfter: {
    ball: { pos: GridCoord; altitude: 0 | 1; ownerBotId: string | null };
    bots: Array<{ id: string; team: Team; role: BotRole; pos: GridCoord }>;
    score: { player: number; opponent: number };
  };
}
export interface PGNFile { header: PGNHeader; records: PGNRecord[]; hash: string; } // Deterministic 32-bit FNV-1a hex hash over sorted-key integer JSON

export interface SaveState {
  schemaVersion: number;
  progression: { completedDrills: string[]; completedCampaignMatches: number[] };
  economy: { spiritPoints: number; totalEarned: number };
  cosmetics: {
    ownedIds: string[];
    equipped: { chassis: string; trail: string; headgear: string; cleats: string; celebrationBall: string; };
  };
  settings: {
    musicVolume: number; sfxVolume: number; voiceVolume: number;
    muteAll: boolean; reducedMotion: boolean; defaultGridDensity: GridDensity;
  };
}
```

---

## 5. Deterministic Rules Engine, Turn Pipeline, & Balance

### 5.1 10-Step Deterministic Turn Pipeline
1. **`BEGIN_TURN` / `_enterPlanning` Prep:** Reset `bot.isInterceptPositioned = false`, `ball.looseCoverBotId = null`. Steal cooldown unlocks symmetrically in `_enterPlanning()` for `upcomingTurn = turn + 1 >= stealCooldownUntilTurn`, so BOTH Player and Opponent AI check `ball.canBeStolen` cleanly (blocked on `T + 1`, unlocked on `T + 2`).
2. **`SET_PIECE_SYNC`:** Auto-position bots if `setPiece && !positioningComplete`.
3. **`PLANNING`:** Compute role-based `defaultIntent` for unprogrammed allies; accept `UI_QUEUE_ACTION` overrides (emitting `ACTION_REJECTED` on invalid input).
4. **`COMMIT_ACTIONS`:** Lock explicit player actions (counting ONLY valid non-`WAIT` orders as active player inputs); fill unprogrammed allies (`defaultIntent`) and opponents (`DecisionTree.js`).
   - **Multi-Turn Pass / High Kick Receiver Hold:** Unprogrammed teammates standing on an explicit player pass target cell (on launch turn) OR on the final landing cell (`flightPath.at(-1)`) of an active in-flight team `PASS` or `HIGH_KICK` automatically hold (`WAIT`) across all flight turns so 2-turn passes and High Kicks connect cleanly. Other off-ball teammates do not chase mid-flight own-team passes (only the closest outfielder runs toward `landingCell` when nobody is standing there, supporting lead passes into space).
   - **Gentle 3-Turn Coach Restart Assist (Non-Drill Matches Only):** If a player set-piece taker `WAIT`s for `3` consecutive turns in `CAMPAIGN` or `FREE_PLAY`, Coach gently assists the restart (`decideAttackingCarrierAction(..., 0.0, "coach_assist")`, `isExplicitPlayerInput: false`, dedicated `"coach_assist"` RNG stream) so an idle child or zero-input match never hangs indefinitely. Skipped in `DRILL` mode so drills never self-complete.
5. **`MISTAKE_ENGINE`:** Opponent ball-releasing actions ONLY (`0%` on player bots). When triggered, rolls uniformly (`1/3` each) among three slapstick effects:
   - `OVERSHOOT`: shifts target proportionally along `lastVector` (`+2` cells on `LOW`, `+3` on `MEDIUM`, `+4` on `HIGH`; on straight `MEDIUM`/`HIGH` kicks with `dy === 0`, slices laterally toward the nearest sideline) so natural OOB restarts scale across all 3 grid sizes.
   - `WHIFF`: converts action to `WAIT` while keeping possession.
   - `DOUBLE_TOUCH`: converts action to `WAIT`, drops ball loose on current cell, AND **clears any active `gameState.setPiece = null`** (prevents softlock).
6. **`INTERCEPT_PREPOS`:** Resolve `INTERCEPT` bots in initiative order before 3A (`dist <= 1`, in-bounds, respecting Goalie 3×3 box and set-piece keep-out; 2-Ring BFS if contested; `isInterceptPositioned = true`).
7. **`SUB-PHASE 3A BALL`:** Release ball, walk Bresenham cells, enforce strict precedence at every cell & `+1` momentum cell:
   - **Priority 1 — Goal:** `y ∈ [goalRowMin, goalRowMax]` crossing `x < 0` or `x >= cols` (own goals enabled; untouched `THROW_IN` → `GOAL_KICK`).
   - **Priority 2 — Endline OOB** (beats Sideline on diagonal corner exits) → `GOAL_KICK` / `CORNER_KICK`.
   - **Priority 3 — Sideline OOB** → `THROW_IN` at clamped sideline cell.
   - **Goalie 3×3 Box Save (Resolved by which team's 3×3 box the cell enters, protecting against own-goal shots through own goalie):**
     - Exact cell = `100%` automatic save (`EXACT`).
     - Non-exact box save (opponent shot, max 1 roll per flight via `WeakMap` tracker, `1–1000`, `"goalie"`): base ground `50%` (`> 500`, `60%` w/ `BLOCK`), base air `40%` (`> 600`, `50%` w/ `BLOCK`), clamped `[100, 900]` after applying opponent difficulty `goalieSaveOffset` (`ROOKIE +230`, `VARSITY +90`, `ALL_STAR +30`).
     - **Goalie Diving Parry → Corner Kick:** On a non-exact saved `SHOOT` with a top-band roll (`roll >= 880`), the goalie tips/parries the shot past the post out over the defending endline (`lastTouchTeam = boxTeam`), awarding an attacking **`CORNER_KICK`**.
   - **Teammate Reception:** Ground (`alt === 0`) intermediate `INTERCEPT` = `100%`; final ground target occupied by non-`MOVE`-away teammate = `100%`. Airborne Turn-1 `HIGH_KICK` (`alt === 1`) flies OVER teammates.
   - **Outfield Interception:** Opponent ground intercept `ROOKIE 30%` (`> 700`), `VARSITY 48%` (`> 520`), `ALL_STAR 62%` (`> 380`); Player outfield ground intercept `65%` (`> 350`); explicit ground `INTERCEPT` = `100%`; airborne (`alt === 1`) = `20%` (`> 800`).
     - **Flank Lunge Deflection → Throw-In:** On a non-explicit ground interception outside the central goal corridor (`!isGoalApertureRow`) with `roll >= 820`, the defender lunges and deflects the ball over the nearest touchline (`lastTouchTeam = occupant.team`), awarding an attacking **`THROW_IN`**.
   - **Lead Pass Into Space & `+1` Momentum:** If a ground `PASS`/`HIGH_KICK` finishes unpossessed at `ball.pos` AND a teammate is queued to `MOVE` *into* `ball.pos` this turn, suppress `+1` overshoot so the runner catches the lead pass cleanly in Step 8e! Otherwise advance `+1` cell along `lastVector` with full Goal/OOB & occupancy checks.
8. **`SUB-PHASE 3B BOTS`:** Initiative sort (`#1` closest Player bot to `ball.pos`, then remaining ascending Chebyshev distance; ties: `PLAYER` > lower `bot.id` > salted RNG):
   - **8a. `STEAL`:** Stationary poke-check vs. enemy ground carrier at `dist === 1`, `canBeStolen === true`, target not Goalie in own 3×3 box. Zero cell swap; sets `canBeStolen = false`, `stealCooldownUntilTurn = turn + 2`.
   - **8b. `MOVE`:** Skip `isInterceptPositioned`; enforce set-piece keep-out/build-out rules; 2-Ring BFS `FindEmptyAdjacentNode` (8 Ring-1 then 16 Ring-2 clockwise starting toward opponent goal, else `WAIT`); moving onto loose ball sets `ball.looseCoverBotId = bot.id`.
   - **8c. Defending Goalie 3×3 Box Loose-Ball Auto-Claim.**
   - **8d. Priority Loose-Ball `INTERCEPT` Claims** (initiative order).
   - **8e. Uncontested `MOVE` Loose-Ball Claim:** If ball is still loose at `ball.looseCoverBotId`'s cell, `looseCoverBotId` claims possession cleanly (extending `passChainBotIds` on team lead passes).
9. **`POST_RESOLUTION`:** Set-piece transitions, evaluate SP & Quizzes (with explicit active-input anti-farming guards), emit at most 1 highest-priority Coach voice clip.
10. **`PGN_AND_CLOCK`:** On stalled player restarts (turns 1–2, or indefinitely in `DRILL` mode), pause `turnsLeft` decrement and emit `COACH_RESTART_REMINDER` on odd stalled turns (`% 2 === 1`); otherwise decrement `turnsLeft`. Award match-end SP (when eligible) BEFORE recording final `PGNRecord`, then transition to `HALF_TIME` or `MATCH_END` once any in-flight ball completes.

### 5.2 U8 Set Pieces (`SetPieceLogic.js`)
*No Offside, No Fouls, No Free Kicks, No Penalty Kicks.*
- `KICKOFF`: `taker = MIDFIELDER`; valid `[PASS, SHOOT, HIGH_KICK, MOVE, WAIT]`; ball at `PLAYER: (cols/2 - 1, centerRow)` / `OPPONENT: (cols/2, centerRow)`; conceded team kicks off; defending bots remain in own half AND `dist >= 2` from kickoff ball **every turn until the restart is played**.
- `GOAL_KICK`: `taker = GOALIE`; valid `[PASS, HIGH_KICK, WAIT]`; defending bots remain behind the dashed yellow Build-Out Line (`getBuildOutLineX`: `x >= 5 / 6 / 7` on Player Goal Kick, `x <= 8 / 11 / 14` on Opponent Goal Kick) **every turn until the restart is played**.
- `CORNER_KICK`: `taker = nearest of [FORWARD_L, FORWARD_R]`; valid `[PASS, SHOOT, HIGH_KICK, WAIT]`; defending bots remain `dist >= 2` from corner ball; defending Goalie may `BLOCK` and defending outfielders may `INTERCEPT` (`CLAIM`).
- `THROW_IN`: `taker = nearest non-GOALIE` at clamped sideline cell; valid `[THROW_IN, WAIT]`; `dist <= 20% L`; cannot target own goal mouth.

### 5.3 Salted RNG, Difficulty Table, & Decision Trees (`DecisionTree.js`)
- Salted `mulberry32` via `rollInt(min, max, namespace, half, turn, entityId, attemptIndex = 0)` (`"interception"`, `"goalie"`, `"mistake"`, `"initiative"`, `"opponent_ai"`, `"coach_assist"`, `"coin_toss"`).
- **Opponent Difficulty & Mercy Table (Exact 1:1 with `DIFFICULTY_PARAMS` in `src/core/contracts.js`):**

| Parameter | `ROOKIE` | `VARSITY` | `ALL_STAR` |
| :--- | :--- | :--- | :--- |
| `opponent_ground_intercept` | `30%` (`> 700`) | `48%` (`> 520`) | `62%` (`> 380`) |
| `opponent_goalie_save_ground` (`offset`) | `27%` / `37%` BLOCK (`+230`) | `41%` / `51%` BLOCK (`+90`) | `47%` / `57%` BLOCK (`+30`) |
| `opponent_mistake_prob` | `0.24` | `0.15` | `0.10` |
| `mercy_rule_multiplier` (deficit `>= 3`) | `2.0x` (cap `0.44`) | `1.5x` (cap `0.26`) | `1.25x` (cap `0.16`) |
| `opponent_shoot_aggression` | `0.36` | `0.62` | `0.76` |
| `opponent_steal_tendency` | `0.20` | `0.45` | `0.62` |

- **Opponent Carrier Priority Tree (`decideAttackingCarrierAction`):**
  - *Set Piece Taker:* `THROW_IN` → open teammate (else safe inward cell); otherwise `SHOOT` (gated by `shootAggression`) > open `PASS` > `HIGH_KICK` > `MOVE` > `WAIT`.
  - *Goalie Carrier:* Distribute safely out via open `PASS` > `HIGH_KICK` to teammate > `HIGH_KICK` clearance toward center channel.
  - *Open Play Outfield Carrier:*
    1. `SHOOT` at goal aperture corner farthest from enemy goalie if within 1-turn strike speed OR closely marked (`dist <= 1`), gated by `shootAggression`.
    2. Open forward `PASS` (lane clear of enemies, weighted by forward progress + space minus `-4` ping-pong penalty).
    3. Forward `HIGH_KICK` over traffic.
    4. Dribble (`MOVE`) toward enemy goal center.
    5. Lateral/safety `PASS` if dribble blocked; else `WAIT`.
- **Symmetric Off-Ball Priority Tree (`decideOffBallPositioning` — shared by Opponents & Unprogrammed Allies):**
  - *Active Set Piece:* Defending Goalie queues `BLOCK` on `CORNER_KICK`; all other off-ball bots step toward dynamic role anchors while strictly respecting set-piece keep-out/build-out rules.
  - *Open Play:*
    1. Stationary `STEAL` if adjacent & eligible (Opponent AI only, gated by `stealTendency`; unprogrammed allies skip auto-steal).
    2. `INTERCEPT` (`CLAIM`) nearby loose ground ball (`dist <= 1`, outside opposing 3×3 box).
    3. `GOALIE`: track `ball.y` inside 3×3 box; queue `BLOCK` when ball is in defensive half.
    4. Closest outfielder on defending team presses ball carrier / chases loose ball.
    5. Remaining off-ball bots step toward symmetric dynamic role anchors (`FORWARD_L`/`FORWARD_R` hold just outside opposing 3×3 box at `cols - 4` vs. `3`; defenders track ball depth; midfielder links central channel).
  - *Unprogrammed Ally Ball Carriers & Set-Piece Takers:* Always default to `WAIT` so the child actively directs every pass, shot, and restart.

---

## 6. COPPA Gate, Browser Fallbacks, & Mandatory Verification Gates

### 6.1 COPPA & Runtime Failure Fallbacks
- **COPPA Gate:** Zero accounts, PII, analytics, cookies, ads, IAP, mic/camera/chat, or external runtime network requests; `speechSynthesis` strictly filtered to `voice.localService === true`; `localStorage` (`sportingSpiritSave_v1`) only.
- **Fallbacks:** Blocked/corrupt `localStorage` → session-only/clean reset + toast; WebGL unavailable/lost → illustrated fallback + re-init; Web Audio locked → unlock on first `pointerdown`/`keydown`; no local TTS voice → Subtitle Toast; touch portrait orientation → `"Rotate Your Device!"` overlay with `"Play Anyway"` option.

### 6.2 Mandatory Merge Gates & Full 20-Test Verification Matrix
All 5 commands MUST exit `0` (with `test:smoke` requiring a local Chrome, Chromium, or Edge binary, or `CHROME_PATH`):
1. `npm run lint` (zero warnings/errors; enforces pure-logic boundary & `RuleQueries.js` presentation boundary).
2. `npm run test:unit` (all 20 canonical spec tests below + audit regression tests):

| Test ID | Verification Target & Pass Criteria |
| :--- | :--- |
| `GRID-01` | Exact `LOW`/`MEDIUM`/`HIGH` dimensions, goal apertures, 3×3 boxes, `gridToWorld` round-trip, Chebyshev metric, mirrored 1-2-1-2 formations. |
| `BALL-01` | Exact range/speed table across all 3 grid densities (`PASS`/`SHOOT` 40%/25%, `HIGH_KICK` 30%/15%, `THROW_IN` 20%/Full) and 2D Bresenham path. |
| `BALL-02` | Goalie exact-cell = 100% automatic save; non-exact 3×3 box save rolls at most ONCE per flight (`WeakMap` tracker) and respects base/`BLOCK`/difficulty offsets. |
| `BALL-03` | Opponent ground intercept matches `30%/48%/62%` (`ROOKIE`/`VARSITY`/`ALL_STAR`); airborne `HIGH_KICK` intercept = `20%` (`> 800`) across all difficulties. |
| `BALL-04` | `HIGH_KICK` always takes 2 turns: Turn 1 aloft (`altitude = 1`) over teammates; Turn 2 lands (`altitude = 0`). |
| `BALL-05` | Strict OOB precedence (`Goal > Endline > Sideline`, including diagonal corner exits) and exact `GOAL_KICK`/`CORNER_KICK`/`THROW_IN` team attribution. |
| `BALL-06` | `BallState.pos` strictly remains in-bounds (`0 <= x < cols, 0 <= y < rows`) across every possible goal/OOB exit. |
| `INTER-01` | `INTERCEPT` pre-positions in Step 6 before 3A ball flight, cuts off ground passes (including teammates), and skips 3B `MOVE`. |
| `LOOSE-01` | Teammate `MOVE`-away lets pass overshoot `+1`; uncontested `MOVE` onto loose ball claims in Step 8e; defending Goalie auto-claims loose balls in own 3×3 box. |
| `STEAL-01` | Stationary poke-check at `dist === 1` with zero cell swap; blocked on Goalie in own 3×3 box; symmetric `T+1` cooldown / `T+2` unlock for both teams. |
| `COLL-01` | 2-Ring BFS `FindEmptyAdjacentNode` resolves contested moves clockwise without cell-stacking or OOB; falls back to `WAIT` if both rings full. |
| `GOAL-01` | Own goals award opposing team; untouched `THROW_IN` crossing goal line triggers `GOAL_KICK` (no goal); post-touch clears `isUntouchedThrowIn`. |
| `SET-01` | `GOAL_KICK` enforces exact grid-aligned U8 Build-Out Line (`getBuildOutLineX`) on defenders; `CORNER_KICK` enforces `dist >= 2` keep-out while allowing defending Goalie `BLOCK` & defender `CLAIM`. |
| `SET-02` | `THROW_IN` enforces `dist <= 20% L`, ground-only, and rejects targeting own goal mouth; `KICKOFF` keeps defenders in own half & `dist >= 2`. |
| `AI-01` | Player bots have `0%` mistake rate; opponent mistakes apply ONLY to ball-releasing actions; Mercy Rule scales mistake prob at `-3` goal deficit. |
| `AI-02` | Identical seed + state produces identical opponent AI actions; AI never overrides explicit player orders. |
| `SP-01` | Passing Triangle (`+10`, 4-turn cooldown, max 3/half), Good Positioning (`+15`, 5-turn cooldown, max 2/half, active-order guard), and `200 SP` match hard cap. |
| `PGN-01` | Repeat run with same seed produces byte-identical canonical `PGNFile` + 32-bit FNV-1a hex hash; `PreviewState` scrubbing never mutates live `GameState`. |
| `UI-01` | FPS downward tilt (`< -25°` for `200ms`) raises Tablet; clicking bot sets `highlightedBotId` without moving camera; resolution lowers & locks Tablet. |
| `SAVE-01` | `COSMETICS_CATALOG` has 20 items; SP, progression, cosmetics, and settings persist under `sportingSpiritSave_v1`; corrupt/blocked `localStorage` recovers safely. |

*(Plus audit regression tests covering `DOUBLE_TOUCH` set-piece clear, lead pass into space, Step 8e loose-ball `MOVE` claim, stalled set-piece clock pause + keep-out + Turn-3 Coach assist, non-vacuous `ZERO_INPUT` & `WAIT_SPAM` `0 SP` anti-farming, replay drill `0 SP`, and `ACTION_REJECTED`.)*

3. `npm run sim:headless -- --density=LOW,MEDIUM,HIGH --turns=100 --seed=42` — enforces:
   - Zero softlocks (`>= 10` frozen turns), zero bot stacking, zero OOB `BallState.pos`, byte-identical FNV-1a PGN hashes;
   - Drill 3 zero-input non-self-completion;
   - Non-vacuous `ZERO_INPUT` and `WAIT_SPAM` Free Play matches reaching `Phase.MATCH_END` with `0` bankable SP;
   - Multi-seed Campaign matrix (`>= 100` seeds default): strict monotonic curve `M1 >= M3 >= M5`, `M1 >= 50% W`, `M5 >= 28% W`, and `<= 35%` 0–0 draw rate on every tier; **multi-turn pass-completion non-regression gate** (`>= 60%` 2-turn ground `PASS`, `>= 50%` 2-turn `HIGH_KICK`); plus same-grid tier separation across **all 3 grid sizes (`LOW`, `MEDIUM`, `HIGH`)** on an independent seed range (`1001–1100`: `ROOKIE >= VARSITY + 8%` and `VARSITY >= ALL_STAR + 8%`).
4. `npm run build` (clean Vite production bundle with dedicated `three` chunk and zero chunk-size warnings).
5. `npm run test:smoke` (`tests/browserSmoke.js` — zero-dependency deterministic headless Chrome CDP smoke test against `dist/?seed=1` at `1280×720`, enforcing active WebGL `requestAnimationFrame` render-loop liveness, zero console/page errors, zero HTTP 404s including `/favicon.ico`, zero external COPPA network requests, Locker Room 4-role 3D previews, deterministic Coin Toss → Player kickoff, zero HUD overlap, stalled-restart Turn-3 Coach assist, Radial Menu `>= 52px` wedges, and Coach's Tablet replay scrub).

### Explicit v1 Non-Goals
No WebXR/VR, no real-time twitch physics, no offside/fouls/free kicks/penalty kicks, no Golden Goal, no online multiplayer/backend/runtime LLM/analytics/ads/IAP/external CDNs.
