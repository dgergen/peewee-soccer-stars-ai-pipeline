> **SUPERSEDED:** This v2.3.1 document has been superseded by [Peewee_Soccer_Stars_Master_Spec_v2.3.2.md](./Peewee_Soccer_Stars_Master_Spec_v2.3.2.md), which is the complete single source of truth.

# The Sporting Spirit! Peewee Soccer Stars!
## Unified Master Game Design & Executable Contract Specification (v2.3.1 — Contract Locked)

| Field | Value |
| :--- | :--- |
| **Project Title** | The Sporting Spirit! Peewee Soccer Stars! |
| **Document Version** | v2.3.1 (Unified Master Baseline + Executable Contract Lock) |
| **Target Platforms** | Desktop & Mobile Browsers (Landscape-Locked on Mobile; 3D Sideline Chessboard & 1st-Person) |
| **Target Audience** | U8 Peewee Soccer Players (Ages 6–9) & Youth Coaches |
| **Tech Stack** | Vite, Vanilla ES6 JavaScript, Three.js (`0.147.1`), Hybrid `AudioManager.js` (Web Audio API + Pre-Generated Audio Queue + Local-Only `window.speechSynthesis` Fallback), Vitest, ESLint |
| **Asset Strategy** | 100% Procedural Three.js & Web Audio for v1, routed through `AssetRegistry.js` / `AudioManager.js` for zero-code drop-in `.glb` & `.ogg`/`.mp3` upgrades |

---

## 1. Executive Summary

*The Sporting Spirit! Peewee Soccer Stars!* is a turn-based 3D tactical sports game for desktop and mobile browsers designed to teach 6-to-9-year-old children the rules, spatial positioning, and teamwork of U8 6v6 soccer without the physical intimidation or cognitive overload of real-time twitch simulation. Players command a team of futuristic, hovering cartoon soccer robots across a configurable grid overlaid on a regulation-proportioned U8 pitch. To build spatial confidence gradually, players begin in **Sideline 3D Chessboard Mode** (viewing the pitch from the coach's sideline perspective) before transitioning into **First-Person On-Pitch Mode**, where they switch viewpoints between robot teammates inside a 1-2-1-2 formation to experience field geometry and passing lanes from a real player's eye level.

During each paused Planning Phase, players aim a team-colored cursor (mouse pointer or touch target) and open a **Dynamic Multi-Wedge Radial Menu** to queue actions (`MOVE`, `PASS`, `SHOOT`, `HIGH_KICK`, `THROW_IN`, `STEAL`, `INTERCEPT` [labeled `"CLAIM"`], `BLOCK`, `WAIT`). Players can also raise a **1.3x child-scaled Coach's Tablet HUD**—via a dedicated toggle button or by tilting the First-Person camera downward like reading a *Minecraft* map—to view a top-down tactical overview of the field, click/tap teammates to light up a 3D highlight beacon on the pitch, and scrub chalkboard replays driven by a backend Portable Game Notation (`PGNLogger.js`) engine. Clicking or tapping **"EXECUTE ROUND!"** triggers a deterministic simultaneous Resolution Phase governed by a **Turns Left Counter**, while hovering bots use comedic slapstick animations to simulate kicks and footwork.

To build, verify, and balance this 3D browser experience via an automated Multi-Agent System (MAS) + human-in-the-loop iteration without scene-graph race conditions or Node.js DOM crashes, the project enforces a strict **Humble Object Pattern**:
- **Build-Time Development MAS (4 Specialized Agents):** Lead Systems & Contract Orchestrator, 3D Spatial UI & Child Ergonomics Agent, Grid Physics & U8 Heuristic Agent, and Telemetry & Balance Critic Agent. Pure ES6 game math (`GridState.js`, `BotLogic.js`, `BallLogic.js`, `ResolutionMath.js`, `SetPieceLogic.js`, `GameManager.js`) contains zero Three.js or DOM imports, enabling 100-turn deterministic headless Node.js simulations.
- **Runtime Heuristic Agents (Zero-Latency In-Game AI):** Three lightweight, deterministic client-side agents (Tactical Possession AI, Opponent-Only Peewee Mistake & Mercy Engine, and Pedagogical Coach/Referee Agent) execute 100% locally in the browser at 60 FPS with **\$0.00 runtime API costs** and **zero COPPA personal data collection**.

---

## 2. Game Mechanics & Core Gameplay Loop

### 2.1 Field Geometry, Coordinate System, & Multi-Density Grid Formulas

- **Decoupled Grid Density vs. AI Difficulty:** The physical soccer pitch remains constant at `100 × 100` Three.js world units (`worldLength = 100` along World X, `worldWidth = 100` along World Z, vertical altitude along World Y). `GridState.js` overlays a configurable 0-indexed 2D matrix (`LOW`, `MEDIUM`, `HIGH`). Opponent AI difficulty (`ROOKIE`, `VARSITY`, `ALL_STAR`) scales independently of grid density.
- **Logical Grid (0-Indexed) ↔ World Space Conversion:**
  - `x ∈ [0, cols - 1]` = Pitch Length (`x = 0` is Player's defended endline; `x = cols - 1` is Opponent's defended endline).
  - `y ∈ [0, rows - 1]` = Pitch Width (`y = 0` is Left Sideline facing opponent goal; `y = rows - 1` is Right Sideline).
  - `midfieldX = cols / 2` (Player defensive half: `x < midfieldX`; attacking half: `x >= midfieldX`).
  - `cellSizeX = 100 / cols`, `cellSizeZ = 100 / rows`.
  - `gridToWorld(cell, altitude)`:
    - `worldX = (cell.x + 0.5) * cellSizeX`
    - `worldZ = (cell.y + 0.5) * cellSizeZ`
    - `worldY = altitude === 1 ? 3.5 : 0.0` (High Kick visual Lerp follows a parabolic arc peaking at `y = 4.5`).
  - **Directional Landmarks Alignment:**
    - South End (`x < 0`): Player's **Neon Blue Goal** (`#00A8FF`) + **Mascot Castle** on the horizon.
    - North End (`x > 100`): Opponent's **Fiery Orange Goal** (`#FF6B1A`) + **Giant Scoreboard Blimp** on the horizon.

#### Multi-Density Grid Table (Exact 0-Indexed Coordinates)

| Grid Density | `cols × rows` | `centerRow` (`Math.floor(rows/2)`) | Goal Aperture Rows (`centerRow ± 1`) | Player 3×3 Goalie Box | Opponent 3×3 Goalie Box | Default Turns / Half |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`LOW`** | `10 × 7` | `3` | `2, 3, 4` | `x: 0..2, y: 2..4` | `x: 7..9, y: 2..4` | `15` |
| **`MEDIUM`** *(Default)* | `14 × 9` | `4` | `3, 4, 5` | `x: 0..2, y: 3..5` | `x: 11..13, y: 3..5` | `20` |
| **`HIGH`** | `18 × 11` | `5` | `4, 5, 6` | `x: 0..2, y: 4..6` | `x: 15..17, y: 4..6` | `25` |

*(Custom Free Play additionally allows `10`, `20`, or `30` turns per half.)*

#### Base Kickoff 1-2-1-2 Formations (0-Indexed)
Player positions are listed below; Opponent positions mirror via `(cols - 1 - x, rows - 1 - y)`.

| Bot Role | `LOW` (`10×7`) | `MEDIUM` (`14×9`) | `HIGH` (`18×11`) |
| :--- | :--- | :--- | :--- |
| `GOALIE` | `(0, 3)` | `(1, 4)` | `(1, 5)` |
| `DEFENDER_L` | `(2, 2)` | `(3, 2)` | `(4, 3)` |
| `DEFENDER_R` | `(2, 4)` | `(3, 6)` | `(4, 7)` |
| `MIDFIELDER` | `(3, 3)` | `(5, 4)` | `(6, 5)` |
| `FORWARD_L` | `(4, 2)` | `(6, 3)` | `(8, 4)` |
| `FORWARD_R` | `(4, 4)` | `(6, 5)` | `(8, 6)` |

### 2.2 Bot Movement & Percentage-Based Ball Physics

- **Distance Metric:** Both bot movement and ball range use **Chebyshev distance**: $\max(\vert x_2 - x_1\vert, \vert y_2 - y_1\vert)$ (diagonal step cost = 1).
- **Bot Movement (`MOVE`):** Bots always move 1 grid cell orthogonally or diagonally per turn regardless of grid density.
- **Ball Range & Speed Formula:** `cells = Math.max(1, Math.round(percentage * cols))`. Ball paths step cell-by-cell using 2D Bresenham line stepping from `source` (exclusive) to `target` (inclusive).

| Action | Max Range (`pct * cols`) | Speed / Turn | `LOW` Max / Speed | `MED` Max / Speed | `HIGH` Max / Speed | Altitude | Turns to Complete | Can Score Directly? |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `PASS` | `40%` | `25%` | `4` / `3` | `6` / `4` | `7` / `5` | `0` | 1–2 turns | Yes |
| `SHOOT` | `40%` | `25%` | `4` / `3` | `6` / `4` | `7` / `5` | `0` | 1–2 turns | Yes |
| `HIGH_KICK` | `30%` | `15%` | `3` / `2` | `4` / `2` | `5` / `3` | Turn 1: `1`<br>Turn 2: `0` | Always 2 turns* | Yes (`altitude <= 1`) |
| `THROW_IN` | `20%` | Full range | `2` / `2` | `3` / `3` | `4` / `4` | `0` | Always 1 turn | **No** (untouched → Goal Kick) |

*\*For `HIGH_KICK`, the flight splits across 2 turns: Turn 1 advances `Math.ceil(path.length / 2)` cells while `altitude = 1`, and Turn 2 advances the remainder and lands at `altitude = 0`. If `path.length === 1`, the ball arcs aloft on Turn 1 (`altitude = 1`) and lands on the target cell on Turn 2 (`altitude = 0`).*

### 2.3 The 4-Stage Core Gameplay Loop

```text
[Stage 1: Pre-Whistle Set Piece] ──> Bots Lerp (0.5s) to legal U8 spots (Turns Left Counter Paused)
       │
       ▼
[Stage 2: Planning Phase]        ──> Sideline or 1st-Person Bot Switch; Coach's Tablet Map; Radial Menu (Paused)
       │
       ▼
[Stage 3: Simultaneous Resolution]─> Intercept Pre-Pos ──> Sub-Phase 3A (Ball) ──> Sub-Phase 3B (Bots/Steals)
       │
       ▼
[Stage 4: Visual Replay & Coach] ──> Turns Left Counter -1; Hidden PGN updates Coach's Tablet; Coach Audio/Quiz
```

1. **Stage 1 — Pre-Whistle Positioning (`COIN_TOSS` / `PRE_WHISTLE_SET_PIECE`):**
   - Matches open with an interactive 3D Coin Toss at midfield (`HEADS` = Blue Bot, `TAILS` = Ball). Winner gets Half 1 Kickoff; loser gets Half 2 Kickoff.
   - Before any Kickoff, Goal Kick, Corner Kick, or Throw-In, all 12 bots smoothly Lerp (`0.5s`) to deterministic legal U8 positions (enforcing Center-Circle Keep-Out on Kickoffs and the 50% Build-Out Line on Goal Kicks).
2. **Stage 2 — Planning Phase (`PLANNING`):**
   - Governed by the **Turns Left Counter** (no real-time countdown pressure).
   - **Sideline 3D Chessboard Mode:** Elevated coach's viewpoint; click/tap bots to plan actions.
   - **First-Person On-Pitch Mode:** Switch viewpoints between any of the 6 ally bots. Faint dotted chalk arrows preview unprogrammed ally AI default intent; bold solid arrows show explicit player-queued actions.
   - **Map-Peek Bot Highlighting:** Raise the **Coach's Tablet HUD** (toggle button or tilt First-Person camera down) to view a top-down map of the pitch, click/tap any bot icon to trigger a bright 3D highlight beacon on that bot, look back up to locate it in 3D space, lower the tablet, and click/tap the bot to switch into its viewpoint.
   - **Dynamic Multi-Wedge Radial Menu:** Displays only the 3 to 6 context-valid actions for the selected bot/target (zero nested sub-menus).
3. **Stage 3 — Simultaneous Resolution (`RESOLUTION_3A_BALL` & `RESOLUTION_3B_BOTS`):**
   - Clicking/tapping **"EXECUTE ROUND!"** locks planning inputs, lowers the Coach's Tablet, blows the Referee Whistle, and resolves the 10-step deterministic turn pipeline (§7.1).
   - **Camera Comfort & Synchronized Optical Camouflage:** In First-Person Mode, the camera stays stationary during resolution while the occupied bot detaches, glides via a `0.5s` Lerp, and activates Optical Camouflage (`60%` translucency) until the next `PLANNING` phase begins.
4. **Stage 4 — Post-Turn Feedback, Replay Scrubber, & Quizzes (`POST_TURN_FEEDBACK`):**
   - Every turn appends an immutable record to `PGNLogger.js` (never shown as raw notation to the child).
   - The **Coach's Tablet HUD** renders color-coded icons and arrows that kids scrub backward (`⏪`) and forward (`⏩`) without mutating live `GameState`.
   - Clean plays trigger **"Spirit Sparkle"** bursts, award Spirit Points, fire at most 1 prioritized human Coach voice clip, and trigger Dead-Ball Rule Quizzes on key U8 restarts.

### 2.4 Spatial Orientation & Camera Ergonomics

- **Environmental Orientation Landmarks:** High-contrast team-colored goals (Neon Blue South Goal vs. Fiery Orange North Goal), contrasting offensive/defensive turf mowing bands, and an asymmetric 360° skybox (Mascot Castle behind South Goal, Giant Scoreboard Blimp behind North Goal).
- **Coach's Drone View Toggle:** Campaign Matches 3–5 default to First-Person On-Pitch Mode at kickoff, with a 1-button **Coach's Drone View Toggle** unlocked during `PLANNING` for an elevated top-down-angled overview whenever a child feels disoriented.

---

## 3. Progression, Game Modes, & The "Sporting Spirit" Economy

### 3.1 The "Sporting Spirit" Theme & Comedy Presentation
In *Peewee Soccer Stars!*, "Spirit" represents tactical curiosity, sportsmanship, and spatial awareness. Hovering cartoon robots express soccer footwork through slapstick comedy: holographic cleats materializing beneath thrusters during kicks, spinning cartoon magnet rays during poke-check steals, and dizzy cartoon stars when an opponent bot commits a "Whiff" mistake.

### 3.2 Structured Game Modes & Onboarding Flow
- **Mode 1: Coach's Sideline Chalkboard (3 Non-Punitive Onboarding Drills — Sideline View):**
  - *Drill 1:* Passing Triangles & Loose Balls (`10×7` Low Density).
  - *Drill 2:* The Build-Out Line & Goal Kicks (`10×7` Low Density).
  - *Drill 3:* High Kicks, Goalie Saves, & Throw-Ins (`14×9` Medium Density).
- **Mode 2: Peewee Season Campaign (5 Matches — Progressive Perspective & Density):**
  - *Matches 1–2 (Rookie League):* `10×7` grid (`15 turns/half`), starting in Sideline 3D Chessboard Mode, `ROOKIE` AI.
  - *Matches 3–4 (Varsity League):* `14×9` grid (`20 turns/half`), First-Person On-Pitch Mode (Drone View toggle unlocked), `VARSITY` AI.
  - *Match 5 (The Sporting Spirit Championship):* `18×11` grid (`25 turns/half`), First-Person On-Pitch Mode, `ALL_STAR` AI.
  - *Progression Rule:* Completing a match unlocks the next match so young players are never permanently stuck; winning awards a `+25 SP` bonus. Standard U8 Draws (`allowDraws = true`) apply across all v1 matches.
- **Mode 3: Custom Free Play & Coach's Sandbox:** Configure Grid Density (`10×7`, `14×9`, `18×11`), AI Difficulty (`ROOKIE`, `VARSITY`, `ALL_STAR`), Half Length (`10`, `20`, `30` turns), and Camera Perspective.

### 3.3 Spirit Points (SP) Economy & Locker Room Cosmetics

#### Earning Spirit Points (With Anti-Farming Caps)

| Source | Reward | Cooldown / Cap | Exact Trigger Condition |
| :--- | :--- | :--- | :--- |
| **Passing Triangle** | `+10 SP` | 4-turn cooldown; max `3`/half | `ball.passChainBotIds` reaches 3 distinct player bots via completed `PASS` or `HIGH_KICK` (excludes `THROW_IN` and loose-ball scrambles). |
| **Good Positioning** | `+15 SP` | 5-turn cooldown; max `2`/half | At turn end, `>= 3` (`LOW`) or `>= 4` (`MEDIUM`/`HIGH`) outfield player bots stand inside their role zone (`DEFENDER: x < midfieldX`, `MIDFIELDER: |x - midfieldX| <= 2`, `FORWARD: x >= midfieldX`) with pairwise `Chebyshev dist >= 2`. |
| **Rule Quiz (1st Try / Retry)** | `+25 SP` / `+10 SP` | 1 retry allowed per quiz | Answering Dead-Ball Rule Quizzes during `POST_TURN_FEEDBACK`. |
| **Match Completion / Win** | `+50 SP` / `+25 SP` bonus | Once per match | Reaching `MATCH_END`. |
| **Match SP Hard Cap** | Max `200 SP` per match | — | Prevents infinite SP farming in a single match. |

#### Locker Room Store Rules & 20-Item Procedural `COSMETICS_CATALOG`
- **Rules:** 1 free default per category (pre-owned & equipped on fresh save); 1 active item equipped per category; purchases are immediate, permanent, and non-refundable; team color accent always remains clearly visible on `chassis` skins; 3D Locker Room preview rotates the player's bot in front view.

| Category | ID | Display Name | Cost (SP) | Procedural Preset (`AssetRegistry.js`) |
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

---

## 4. Art & Audio

### 4.1 Visual Style ("Toybox Toon" — Procedural Cel-Shaded 3D)
- **Rendering (`ThreeRenderer.js` & `AssetRegistry.js`):** Bright, saturated, Nintendo-inspired "toybox" aesthetic using Three.js `MeshToonMaterial` (3-step cel-shading gradient maps), subtle rim highlights, and chunky rounded silhouettes readable at both Sideline distance and First-Person eye level.
- **Hovering Soccer Bots & Expressive LED Visors:** Rounded toy-like chassis with hover thrusters and animated canvas-texture **LED face visors** (happy/focused during `PLANNING`, wide-eyed surprise on `BALL_STOLEN`, spiral eyes + orbiting stars on `WHIFF`, starry eyes on `GOAL_SCORED`). High-contrast palettes (`#00A8FF` Electric Neon Blue vs. `#FF6B1A` Fiery Orange) paired with role emblems (Gloves = Goalie, Shield = Defender, Star = Midfielder, Lightning = Forward) ensure colorblind-safe clarity.
- **Slapstick & Tactical VFX:** Holographic cleats on kicks, spinning magnet beams on `STEAL`, floating comic callouts (`"ZOOM!"`, `"ZAP!"`, `"WHIFF!"`), bursty Spirit Sparkle particles, translucent `60%` Optical Camouflage shader during First-Person Resolution, glowing 3D vertical **highlight beacons** for bots selected on the Coach's Tablet, and distinct arrow styles (dotted chalk = AI default intent; bold solid = player-queued action).
- **Procedural-First Swap Architecture (`AssetRegistry.js`):**
  - `AssetRegistry.getBotMesh(team, role, cosmetics)` builds procedural toon rigs in v1 and checks an optional `assetOverrides.json` manifest to load `.glb` replacements seamlessly later.
  - `AssetRegistry.getStadiumProps()` builds the procedural turf, goals, Mascot Castle, and Scoreboard Blimp (swappable via `.glb` later).
- **Performance Budget:** 60 FPS target on mid-range mobile and school Chromebooks; max `12` bot rigs; `<= 3` scene lights; `<= 60` celebration particles (`<= 12` mistake particles); zero external physics engine; zero high-res external textures.

### 4.2 UI/UX Design (Desktop Mouse & Landscape-Locked Mobile Touch, Ages 6–9)
- **Landscape-Locked Mobile Layout:** Mobile browsers request Landscape orientation via the Screen Orientation API where supported, backed by a friendly illustrated **"Rotate Your Device"** overlay whenever `window.innerHeight > window.innerWidth`. Safe-area CSS insets keep controls clear of notches and gesture bars.
- **Map-Style Pop-Up Coach's Tablet HUD (`CoachTabletHUD.js`):**
  - **Dual Activation (Button + *Minecraft*-Map Tilt-to-Peek):**
    - Dedicated **Tablet Toggle button** (or `Tab`/`M` on desktop) raises/lowers the **1.3x child-scaled Coach's Tablet** (max 70% viewport width/height, centered) in both `SIDELINE` and `FIRST_PERSON` modes.
    - In `FIRST_PERSON` `PLANNING` (when not inside `RADIAL_MENU_OPEN` or `TARGETING`), tilting the camera downward (`pitch < -25°` held `200ms`) smoothly raises the top-down Coach's Tablet; tilting back up (`pitch > -12°` held `200ms`) lowers it out of view (hysteresis prevents flicker).
  - **Select-to-Highlight Spatial Discovery:** Clicking/tapping any bot icon on the top-down Tablet emits `UI_HIGHLIGHT_BOT_FROM_TABLET`—lighting up that bot with a bright 3D highlight beacon **without moving the camera**—so the player can look up, locate their teammate in 3D space, put the tablet away, and click/tap the bot to switch viewpoints.
  - **PGN Replay Scrubber:** Oversized `⏪` / `⏩` buttons (`>= 56px`) step through non-mutating `PreviewState` snapshots from `PGNLogger.js`. Automatically lowers and locks during `RESOLUTION_3A_BALL` and `RESOLUTION_3B_BOTS`.
- **Dynamic Multi-Wedge Radial Menu (`RadialMenu.js`):** Opens at the selected bot/cell with 3 to 6 context-valid **icon-first wedges**, short 1–2 word labels (`MOVE`, `PASS`, `SHOOT`, `HIGH`, `CLAIM`, `STEAL`, `BLOCK`, `WAIT`), `>= 48–56px` touch hit zones, and zero nested sub-menus.
- **Camera & Input Semantics (`CameraController.js`):**
  - `SIDELINE`: Click/tap bot selects it for action planning (does not change camera); drag pans/orbits; pinch zooms.
  - `FIRST_PERSON`: `viewpointBotId` is the active camera bot; drag rotates/tilts camera; click/tap a teammate on the 3D field switches `viewpointBotId` (or opens radial menu on active bot).
  - `DRONE`: Elevated top-down-angled overview centered on midfield during `PLANNING` (quick-peek toggle from `FIRST_PERSON`).
  - **Persistent HUD:** Minimal top bar (Score + Turns Left Counter), chunky bottom-right **"EXECUTE ROUND!"** button (`Space`), and corner **Coach's Tablet** (`Tab`/`M`) + **Drone View** (`V`) toggles.
- **Accessibility (`reducedMotion` & Early Readers):** Icon + voice-first flow (default-enabled Coach subtitles; big 3-option illustrated Quiz cards). `reducedMotion = true` disables camera shake, dizzy-star orbits, Optical Camouflage shimmer (flat 60% opacity), caps particles at `<= 12`, and shortens Lerps to `0.2s`.

### 4.3 Sound Design & Music (Web Audio API & Hybrid `AudioManager.js`)
- **Dynamic Arcade-Sports Soundtrack (Procedural Web Audio Synth, Swappable to `.ogg`/`.mp3`):**
  - *Planning Phase:* Cheerful, curious mid-tempo groove (marimba/synth plucks, warm bassline, light percussion)—calm and non-fatiguing.
  - *Resolution Phase:* Smoothly swells into upbeat arcade-sports brass/synth energy during Sub-Phases 3A & 3B, firing celebratory stingers on goals or passing triangles before crossfading back.
  - *Menus & Set Pieces:* Playful Locker Room / Title theme + snappy drumroll on the opening 3D Coin Toss.
- **Slapstick Cartoon & Soccer Foley SFX:** Referee whistle, kick *thwack* + hover-cleat *boing*, parabolic High Kick *whoosh*, net *swish*, cheerful youth-stadium cheers, subtle Lerp hover hum, magnetic *wub-zap* on `STEAL`, cartoon slide-whistle + *bonk* + chirping stars on opponent `WHIFF`, Spirit Sparkle chimes, toy-click Radial Menu pops, tablet slide/whoosh, highlight beacon ping, and chalk-tick replay scrub sounds.
- **Human Youth-Coach Voice (`CoachVoiceCatalog`) & COPPA Local-Only TTS Rule:**
  - Warm, friendly, encouraging **human youth-coach voice** in punchy `<= 4s` clips, routed through `AudioManager.js` (prefers local files in `assets/audio/` when added; falls back to `window.speechSynthesis`).
  - **COPPA Local-Only TTS Guardrail:** `AudioManager.js` filters `speechSynthesis.getVoices()` to `voice.localService === true` only (preventing external cloud TTS network calls). If no local OS voice exists, TTS is skipped cleanly and the default-enabled **Coach Subtitle Toast** communicates the line.
  - Independent **Music / SFX / Coach Voice** volume sliders + one-tap Mute toggle (persisted in `SaveManager.js`); Web Audio unlocks cleanly on the first `pointerdown`/`keydown`.

#### 11-Entry `CoachVoiceCatalog` (Max 1 Voice Clip Per Turn)
**Priority Order:** `1. GOAL_SCORED` > `2. WHISTLE_BLOWN / Rule` > `3. BOT_MISTAKE_TRIGGERED / BALL_STOLEN` > `4. Passing Triangle SP` > `5. Good Positioning SP`. *(Rule Quizzes use a dedicated UI overlay channel so they never clobber Coach praise audio.)*

| ID | Trigger | Script (`<= 4s`, Audio + Subtitle + Local TTS Fallback) |
| :--- | :--- | :--- |
| `COACH_WELCOME_SIDELINE` | First Sideline match | *"Welcome to the sideline, Coach! Tap a bot to plan your play!"* |
| `COACH_WELCOME_FPS` | First First-Person match | *"Time to hit the pitch! Tilt down to peek at your Coach Tablet!"* |
| `COACH_RULE_BUILDOUT` | Goal Kick restart | *"Goal kick! Everyone on defense waits behind the build-out line!"* |
| `COACH_RULE_THROWIN` | Throw-In restart | *"Sideline throw-in! Keep it short and on the ground!"* |
| `COACH_RULE_CORNER` | Corner Kick restart | *"Corner kick! Aim near the goal box for your teammates!"* |
| `COACH_PRAISE_TRIANGLE` | Passing Triangle SP | *"Awesome passing triangle! That's real teamwork!"* |
| `COACH_PRAISE_SPACING` | Good Positioning SP | *"Love that spacing! Way to spread out on the pitch!"* |
| `COACH_COMEDY_WHIFF` | Opponent Whiff/Mistake | *"Whoa, they whiffed it! Now's your chance!"* |
| `COACH_GOAL_PLAYER` | Player scores | *"GOOOAL! What a sporting spirit play!"* |
| `COACH_MERCY_ENCOURAGE` | Mercy Rule activates | *"Keep your chin up, team! Focus on clean passes!"* |
| `COACH_LOCKER_WELCOME` | Locker Room opened | *"Welcome to the locker room! Spend your Spirit Points!"* |

---

## 5. Canonical Contracts (`contracts.js` & `types.d.ts`)

All modules MUST import enums, constants, and schemas exclusively from `contracts.js` / `types.d.ts`.

```ts
export const CONTRACT_VERSION = 1;
export const GAME_STATE_SCHEMA_VERSION = 1;
export const PGN_SCHEMA_VERSION = 1;
export const SAVE_SCHEMA_VERSION = 1;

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
  INTERCEPT = "INTERCEPT", // UI label: "CLAIM"
  BLOCK = "BLOCK",         // Goalie defensive-only inside 3x3 box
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

// Strictly in-bounds: 0 <= x < cols, 0 <= y < rows
export interface GridCoord { x: number; y: number; }

// Allows projected goal-line x = -1 or x = cols (y in goalRowMin..goalRowMax) for SHOOT / HIGH_KICK & crossPoint
export interface PitchPoint { x: number; y: number; }

export interface QueuedAction {
  botId: string;
  action: Action;
  target: PitchPoint; // Must be GridCoord except SHOOT / HIGH_KICK goal-line projection
  isExplicitPlayerInput: boolean;
}

export interface BotState {
  id: string; // e.g. "P_GK", "P_DL", "P_DR", "P_MID", "P_FL", "P_FR", "O_GK"...
  team: Team;
  role: BotRole;
  pos: GridCoord;
  isGoalie: boolean;
  isPlayerControlled: boolean;
  isInterceptPositioned: boolean; // Reset each turn; true if pre-positioned in Step 6
  queuedAction: QueuedAction | null;
  defaultIntent: QueuedAction | null;
}

export interface BallState {
  pos: GridCoord; // INVARIANT: Always strictly in-bounds
  altitude: 0 | 1;
  ownerBotId: string | null;
  lastTouchTeam: Team | null;
  isPossessed: boolean;
  isUntouchedThrowIn: boolean;
  looseCoverBotId: string | null; // Bot standing on loose ball via MOVE without claiming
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
  validNonTakerActions: Action[]; // Always [Action.MOVE, Action.WAIT]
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
```

### Canonical `EventMap` Payloads (`EventBus.js`)

```ts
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

  // GameManager -> Renderer / Audio / Tablet / PGN
  PHASE_CHANGED: { previous: Phase; next: Phase; setPiece: SetPieceState | null };
  ACTION_COMMITTED: { turn: number; actions: QueuedAction[] };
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
```

### Canonical `PGNFile` & `SaveState` Schemas

```ts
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
  hash: string; // Deterministic FNV-1a 32-bit hex over canonical sorted-key JSON (integers only)
}

export interface SaveState {
  schemaVersion: number; // localStorage key: "sportingSpiritSave_v1"
  progression: { completedDrills: string[]; completedCampaignMatches: number[] };
  economy: { spiritPoints: number; totalEarned: number };
  cosmetics: {
    ownedIds: string[];
    equipped: { chassis: string; trail: string; headgear: string; cleats: string; celebrationBall: string };
  };
  settings: {
    musicVolume: number; sfxVolume: number; voiceVolume: number; muteAll: boolean;
    reducedMotion: boolean; defaultGridDensity: GridDensity;
  };
}
```

---

## 6. Deterministic Rules Engine, Turn Pipeline, & AI Spec

### 6.1 10-Step Deterministic Turn Pipeline

```text
1. BEGIN_TURN        → Reset transient flags (bot.isInterceptPositioned = false, ball.looseCoverBotId = null).
2. SET_PIECE_SYNC    → If active setPiece && !positioningComplete, run SetPieceLogic auto-positioning.
3. PLANNING          → Compute defaultIntent for unprogrammed allies; accept UI_QUEUE_ACTION overrides.
4. COMMIT_ACTIONS    → Lock player explicit actions; run DecisionTree AI for unprogrammed allies & opponents.
5. MISTAKE_ENGINE    → Opponent ball-releasing actions ONLY (PASS, SHOOT, HIGH_KICK, THROW_IN). Never player bots.
6. INTERCEPT_PREPOS  → Resolve INTERCEPT bots (sorted by initiative) BEFORE 3A ball flight:
                       - Target: current cell or Chebyshev dist === 1, in-bounds, on loose ball or projected path.
                       - Move bot to target (2-Ring BFS fallback if contested); set bot.isInterceptPositioned = true.
                       - Goalie may INTERCEPT inside its 3×3 box before 3A.
7. SUB-PHASE 3A BALL → Ball release, Bresenham walk, Goal/OOB checks, Goalie Box Save, Teammate/Opponent
                       interception, and +1 loose-ball momentum.
8. SUB-PHASE 3B BOTS → Initiative sort (#1 closest Player bot to ball.pos, then all remaining bots ascending
                       by Chebyshev distance to ball.pos; ties: Player > lower bot.id > salted RNG):
                       - STEAL (invalid vs. GOALIE in own 3×3 box; invalid on loose/airborne balls).
                       - MOVE (skip isInterceptPositioned bots; ball follows carrier + BFS fallback; MOVE onto
                         loose ball sets looseCoverBotId without claiming).
                       - Loose-ball INTERCEPT claims (first qualifying bot in initiative order claims).
                       - Goalie Box loose-ball rule (defending goalie in 3×3 box auto-claims loose balls inside box).
9. POST_RESOLUTION   → Set-piece transitions, tick steal cooldowns, evaluate SP & Quizzes, pick 1 Coach voice.
10. PGN_AND_CLOCK    → Append canonical PGNRecord, decrement turnsLeft. If turnsLeft === 0 (once any in-flight
                       ball completes): transition to HALF_TIME (Half 1) or MATCH_END (Half 2).
```

### 6.2 Action Validation & Possession Rules
- **Possession Locks:** A bot holding the ball CANNOT queue `STEAL`, `INTERCEPT`, or `BLOCK` (`BLOCK` is defensive-only when the goalie does not hold the ball).
- **2-Ring BFS Collision Fallback (`FindEmptyAdjacentNode`):** When two bots target the same cell in Step 6 or Step 8, the higher-initiative bot claims it. The losing bot searches Ring 1 (8 adjacent cells) then Ring 2 (16 outer cells) in deterministic clockwise order starting toward the opponent's goal, clamped in-bounds and respecting Goalie 3×3 box bounds. If all 24 cells are occupied, the bot falls back to `WAIT` in its current cell.
- **Stationary Poke-Check `STEAL`:** Valid ONLY against an enemy ground carrier (`altitude === 0`) at `Chebyshev dist === 1` (orthogonal or diagonal), when `ball.canBeStolen === true`, and the target is NOT a `GOALIE` inside its own 3×3 box. Flips possession with zero cell swap and sets `canBeStolen = false`, `stealCooldownUntilTurn = turn + 2`.

### 6.3 Sub-Phase 3A Exact Precedence, Saves, & Loose-Ball Rules
1. **Out-of-Bounds & Goal Precedence (Checked at Every Entered Cell & `+1` Momentum Cell):**
   - **Priority 1 — Goal (`rules.ownGoalsEnabled = true`):** `y ∈ [goalRowMin, goalRowMax]`, `altitude <= 1`, and (`x < 0` → `OPPONENT` scores; `x >= cols` → `PLAYER` scores). `BallState.pos` stays at the last valid in-bounds cell. If `ball.isUntouchedThrowIn === true`, NO goal is awarded → triggers `GOAL_KICK` for the defending team.
   - **Priority 2 — Endline OOB (Beats Sideline on Diagonal Corner Exits):** `x >= cols` outside goal rows (`lastTouchTeam === PLAYER` → `GOAL_KICK` `OPPONENT`; else `CORNER_KICK` `PLAYER`). `x < 0` outside goal rows (`lastTouchTeam === OPPONENT` → `GOAL_KICK` `PLAYER`; else `CORNER_KICK` `OPPONENT`).
   - **Priority 3 — Sideline OOB:** `y < 0` or `y >= rows` (with `0 <= x < cols`) → `THROW_IN` for `oppositeOf(lastTouchTeam)` at clamped sideline cell `(clamp(lastX, 0, cols - 1), y < 0 ? 0 : rows - 1)`.
2. **Goalie 3×3 Box Save (Max 1 Save Roll Per Flight):**
   - If the ball path intersects `goalie.pos` while the goalie is inside its 3×3 box → **100% automatic save** (`EXACT`), regardless of altitude.
   - Otherwise, at the **first** entered non-goalie cell inside the defending 3×3 box, roll once (`1–1000`, `"goalie"` namespace):
     - Ground (`alt === 0`): save on `roll > 300` (`70%`), or `roll > 200` (`80%`) if Goalie queued `BLOCK`.
     - Airborne (`alt === 1`): save on `roll > 400` (`60%`), or `roll > 300` (`70%`) if Goalie queued `BLOCK`.
     - If failed, goalie does NOT roll again during this flight.
3. **Teammate Reception & Intentional Interception:**
   - Intermediate cell occupied by a teammate who queued `INTERCEPT`: teammate claims cleanly (`100%`), clearing `isUntouchedThrowIn`.
   - Final target cell (`altitude === 0`) occupied by a teammate NOT queued to `MOVE` away: teammate receives cleanly (`100%`). A teammate queued to `MOVE` away lets the ball pass through.
4. **Opponent Outfield Interception (Difficulty-Scaled):**
   - Ground (`alt === 0`): `ROOKIE = 60%` (`roll > 400`), `VARSITY = 70%` (`roll > 300`), `ALL_STAR = 80%` (`roll > 200`).
   - Airborne (`alt === 1`): `20%` (`roll > 800`) across all difficulties.
   - Checked sequentially cell-by-cell; first successful roll claims possession and clears `isUntouchedThrowIn`.
5. **Loose-Ball `+1` Momentum:** If flight finishes at `altitude === 0` with `isPossessed === false`, advance 1 cell along `lastVector`. Run Goal/OOB check; if in-bounds and occupied by a bot not moving away, that bot claims (teammate `100%`, opponent interception roll); else ball settles there as loose.

### 6.4 U8 Set-Piece Algorithms (`SetPieceLogic.js`)
*Disabled per U8 youth soccer simplifications: **No Offside, No Fouls, No Free Kicks, No Penalty Kicks.***
- **Takers & Allowed Actions:**
  - `KICKOFF`: `taker = MIDFIELDER`; valid `[PASS, SHOOT, HIGH_KICK, MOVE, WAIT]`. Ball at `PLAYER: (cols/2 - 1, centerRow)` or `OPPONENT: (cols/2, centerRow)`. After `GOAL_SCORED`, conceded team kicks off. Defending bots within `Chebyshev dist <= 1` of kickoff ball reposition clockwise in their own half to nearest unoccupied cell with `dist >= 2`.
  - `GOAL_KICK`: `taker = GOALIE` inside 3×3 box; valid `[PASS, HIGH_KICK, WAIT]`. **Build-Out Retreat:** On Player Goal Kick, all Opponent bots with `x < cols/2` reposition to nearest unoccupied cell with `x >= cols/2` (preserving `y` first). Mirrored for Opponent Goal Kick (`x <= cols/2 - 1`).
  - `CORNER_KICK`: `taker = nearest of [FORWARD_L, FORWARD_R]` at corner cell; valid `[PASS, SHOOT, HIGH_KICK, WAIT]`; defenders at `dist >= 2`.
  - `THROW_IN`: `taker = nearest non-GOALIE` at clamped sideline cell; valid `[THROW_IN, WAIT]`; target must be in-bounds, `target !== thrower.pos`, `dist <= 20% L`, cannot target own goal mouth.
  - **Non-Takers (all set pieces):** Valid `[MOVE, WAIT]` only.

### 6.5 Salted Seeded RNG (`RNGService.js`), `DecisionTree.js`, & `MistakeEngine.js`
- **Salted PRNG:** `Math.random()` is banned in `src/logic/`. `rollInt(min, max, namespace, half, turn, entityId, attemptIndex = 0)` derives a deterministic `mulberry32` seed from `(masterSeed, namespace, half, turn, entityId, attemptIndex)`. Namespaces: `"interception"`, `"goalie"`, `"mistake"`, `"initiative"`, `"opponent_ai"`, `"coin_toss"`.
- **Difficulty Constants & Opponent-Only Mistakes:**

| Parameter | `ROOKIE` | `VARSITY` | `ALL_STAR` |
| :--- | :--- | :--- | :--- |
| `opponent_ground_intercept` | `60%` (`> 400`) | `70%` (`> 300`) | `80%` (`> 200`) |
| `opponent_mistake_prob` *(Opponent AI only)* | `0.15` | `0.08` | `0.03` |
| `mercy_rule_multiplier` *(Player trails ≥ 3)* | `2.0x` (cap `0.35`) | `1.5x` (cap `0.20`) | `1.0x` (off) |
| `opponent_shoot_aggression` | `0.50` | `0.75` | `0.95` |
| `opponent_steal_tendency` | `0.40` | `0.70` | `0.90` |

- **Opponent Mistake Effects (`PASS`, `SHOOT`, `HIGH_KICK`, `THROW_IN` ONLY; 0% on Player Bots):**
  - `OVERSHOOT`: Shifts target `+1` cell along `lastVector` (normal Goal/OOB rules apply).
  - `WHIFF`: Converts action to `WAIT`; bot keeps ball and spins with dizzy stars.
  - `DOUBLE_TOUCH`: Converts action to `WAIT`; ball drops loose on the carrier's current cell.
- **`DecisionTree.js` Deterministic Priority:**
  - *Opponent Carrier:* `SHOOT` (if in range & `< opponent_shoot_aggression`, aiming farthest goal-mouth row from goalie) → open `PASS` (no opponent on path/target, outside opposing goalie box, maximizing `progress * 2 + openness`) → `HIGH_KICK` (if pass lane blocked) → `MOVE` toward Player goal → `WAIT`.
  - *Opponent Non-Carrier:* `STEAL` (if valid & `< opponent_steal_tendency`) → `INTERCEPT` loose ball (if `dist <= 1` and outside Player goalie box) → Goalie tracks `clamp(ball.y, goalRowMin, goalRowMax)` or `BLOCK` → closest defender/midfielder pressures ball; others hold role zone.
  - *Unprogrammed Ally Default Intent:* Carrier under enemy pressure (`dist === 1`) → safe open `PASS`; else `MOVE` forward if open; else `WAIT`. Non-carrier holds role zone spacing (`Chebyshev dist >= 2` from teammates); closest ally moves toward loose ball.

---

## 7. Multi-Agent Build Governance, Safety, & Verification

### 7.1 Agent Ownership & Strict Pure-Logic Dependency Boundary

| Build-Time Agent | Owned Modules | Strict Boundary Rules |
| :--- | :--- | :--- |
| **1. Lead Systems & Contract Orchestrator** | `contracts.js` *(sole editor + human review)*, `types.d.ts`, `EventBus.js`, `RNGService.js`, `SaveManager.js` | Locks immutable schemas, versions, `COSMETICS_CATALOG`, `CoachVoiceCatalog`, and local persistence (`visibilitychange` / `pagehide` auto-pause). |
| **2. Grid Physics & U8 Heuristic Agent** | `GridState.js`, `SetPieceLogic.js`, `BallLogic.js`, `BotLogic.js`, `ResolutionMath.js`, `DecisionTree.js`, `MistakeEngine.js`, `GameManager.js` | **Pure Logic Layer:** ZERO `three`, `window`, `document`, `navigator`, `localStorage`, or `Math.random()` calls (enforced by ESLint). |
| **3. 3D Spatial UI & Child Ergonomics Agent** | `main.js`, `AssetRegistry.js`, `ThreeRenderer.js`, `CameraController.js`, `RadialMenu.js`, `CoachTabletHUD.js`, `AudioManager.js`, `LockerRoom.js` | **Presentation Layer:** Reads `GameState` / `PreviewState` and `EventBus` only; NEVER mutates `GameState` directly—must emit `UI_*` events. |
| **4. Telemetry & Balance Critic Agent** | `PGNLogger.js`, `tests/unit/*.test.js`, `tests/simRunner.js` | Runs 100-turn deterministic headless Node.js soak simulations across `LOW`/`MEDIUM`/`HIGH` and validates every gate below. |

### 7.2 COPPA Gate & Browser Fallback Matrix
- **Enforceable COPPA Gate:** Zero accounts, zero names/emails, zero analytics/telemetry uploads, zero cookies, zero external runtime network calls (no remote fonts/CDNs/cloud TTS), zero ads/IAP, zero microphone/camera/chat, `localStorage` only.
- **Runtime Failure Fallbacks:**
  - `localStorage` blocked or corrupt JSON → automatic session-only fallback / clean schema reset with non-blocking toast.
  - WebGL unavailable / context lost → friendly illustrated notice + re-init handler.
  - Web Audio locked → unlock cleanly on first `pointerdown`/`keydown`.
  - No local `speechSynthesis` voice → skip TTS, display Coach Subtitle Toast.
  - Orientation lock unsupported (e.g., iOS Safari) → portrait "Rotate Your Device" overlay.

### 7.3 Build-Time Validation Gates & 20-Test Headless Verification Matrix
Required passing commands before any phase merges:
1. `npm run lint` (enforces pure-logic forbidden imports & bans `Math.random()` in `src/logic/`).
2. `npm run test:unit` (all 20 required tests below).
3. `npm run sim:headless -- --density=LOW,MEDIUM,HIGH --turns=100 --seed=42` (zero crashes, zero cell-stacking, byte-identical PGN hash on repeated seed).
4. `npm run build` (clean Vite bundle).

| Test ID | System | Pass Criteria |
| :--- | :--- | :--- |
| `GRID-01` | `GridState` | Exact goal mouth (`centerRow ± 1`), 3×3 goalie boxes, and world center `(50, 50)` across `10×7`, `14×9`, `18×11` |
| `BALL-01` | `BallLogic` | Chebyshev range enforced; `THROW_IN` completes in 1 turn; ground `PASS`/`SHOOT` completes in 1–2 turns |
| `BALL-02` | `ResolutionMath` | Goalie exact cell = 100% save; max 1 save roll per flight in 3×3 box (`70%` ground / `60%` air, `+10%` on `BLOCK`) |
| `BALL-03` | `ResolutionMath` | Difficulty-scaled opponent ground intercept (`60%`/`70%`/`80%`) and `20%` airborne intercept |
| `BALL-04` | `BallLogic` | `PitchPoint` goal projection (`x = -1` / `cols`) never persists out-of-bounds `BallState.pos` |
| `BALL-05` | `ResolutionMath` | OOB precedence (`Goal > Endline > Sideline`) and exact Goal Kick / Corner Kick / Throw-In attribution |
| `BALL-06` | `BallLogic` | `HIGH_KICK` with `dist === 1` still resolves over 2 turns (`alt 1 → alt 0`) |
| `INTER-01` | `ResolutionMath` | `INTERCEPT` pre-positions in Step 6 before 3A ball flight, cuts off passes (incl. teammate), and skips 3B `MOVE` |
| `LOOSE-01` | `ResolutionMath` | `+1` momentum occupancy claims, `MOVE`-away pass-through, `MOVE` loose cover (`looseCoverBotId`), and Goalie Box loose-ball protection |
| `STEAL-01` | `BotLogic` | `STEAL` valid only vs. enemy ground carrier at `dist === 1`, forbidden vs. Goalie in 3×3 box & loose balls; zero cell swap; cooldown through next turn |
| `COLL-01` | `BotLogic` | Simultaneous target claims resolve by closest-player-to-ball initiative; loser takes 2-Ring BFS cell or `WAIT` |
| `GOAL-01` | `ResolutionMath` | Own goals score for defending side's opponent; untouched `THROW_IN` crossing goal → `GOAL_KICK`; post-touch clears restriction |
| `SET-01` | `SetPieceLogic` | Kickoff center-circle keep-out (`dist >= 2`), Goal Kick build-out retreat, Corner Kick, Throw-In; no offside/fouls |
| `SET-02` | `SetPieceLogic` | Exact kickoff ball cell, `takerBotId`, valid taker/non-taker actions, and conceded-team kickoff across all 3 densities |
| `AI-01` | `MistakeEngine` | Player bots have `0%` mistake rate; opponent mistakes apply only to ball-releasing actions; Mercy Rule doubles rate at `-3` |
| `AI-02` | `DecisionTree` | Identical seed + state yields identical AI actions; never overrides explicit player actions |
| `SP-01` | `GameManager` | Passing Triangle (`3` unique bots, cooldown/cap), Good Positioning zones/caps, and `200 SP` match cap enforced |
| `PGN-01` | `PGNLogger` | Repeat run with same seed produces byte-identical canonical `PGNFile` + `FNV-1a` hash; scrubbing never mutates `GameState` |
| `UI-01` | `CoachTabletHUD` | Tilt `< -25°` raises tablet in FPS `PLANNING`; clicking bot sets `highlightedBotId` without moving camera; resolution locks inputs & lowers tablet |
| `SAVE-01` | `SaveManager` | SP, progression, settings, and `COSMETICS_CATALOG` purchases persist; corrupt JSON or blocked `localStorage` recovers safely |

### 7.4 Explicit Non-Goals (Scope Guardrails for Agents)
- No WebXR/VR dependencies in v1 *(keep clean camera/HUD boundaries for potential future VR re-addition)*.
- No real-time twitch physics, no offside/fouls/free kicks/penalty kicks, no Golden Goal phase in v1 (defer to v1.1).
- No online multiplayer, no server backend, no runtime LLM/API calls, no user accounts, no analytics, no ads/IAP, no external CDN fonts/scripts.
