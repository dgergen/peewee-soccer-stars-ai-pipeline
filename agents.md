# AGENTS.md — *The Sporting Spirit! Peewee Soccer Stars!*

> **Design Source of Truth:** [Peewee_Soccer_Stars_Master_Spec_v2.3.2.md](./Peewee_Soccer_Stars_Master_Spec_v2.3.2.md)
> Do **not** duplicate game formulas, tables, or catalogs here—reference the GDD sections directly so there is only one source of truth.

---

## 1. Architecture & Universal Guardrails

```text
Presentation (Sub-Agent 3)  ── emits ONLY UI_* events ──▶  EventBus (Sub-Agent 1)
       ▲                                                          │
       │ reads GameState, PreviewState & RuleQueries.js           ▼
       └─────────────────  Pure Logic Engine (Sub-Agent 2)  ◀─────┘
                                    │
                                    ▼
                        PGN, Tests, & Critic (Sub-Agent 4)
```

1. **Single Contract Source:** Import all enums, constants, and catalogs from `src/core/contracts.js` / `src/core/types.d.ts` (GDD §4).
2. **Pure-Logic Boundary (ESLint-Enforced):** `src/logic/**/*.js` MUST contain zero `three`, `window`, `document`, `navigator`, `localStorage`, or `Math.random()` references.
3. **Presentation Boundary:** Presentation modules NEVER mutate `GameState` directly. Read-only rule queries go through `src/core/RuleQueries.js`; all state mutations emit canonical `UI_*` events via `EventBus.js`.
4. **COPPA Offline Gate:** Zero accounts, PII, analytics, cookies, ads, IAP, mic/camera/chat, or external runtime network requests. `speechSynthesis` strictly filters to `voice.localService === true`; persistence is `localStorage` (`sportingSpiritSave_v1`) only.
5. **Scope Guardrails:** Follow GDD §6 Explicit v1 Non-Goals (no WebXR, offside, fouls, free kicks, penalties, Golden Goal, or online multiplayer).

---

## 2. Build-Time Sub-Agent Roster & Complete File Ownership

Every file in the repository has exactly **one** owning sub-agent.

| Sub-Agent | Owned Files | Scope & Key GDD References |
| :--- | :--- | :--- |
| **1. Lead Systems & Contract Orchestrator** | `package.json`, `vite.config.js`, `eslint.config.js`, `src/core/contracts.js`, `src/core/types.d.ts`, `src/core/EventBus.js`, `src/core/RNGService.js`, `src/core/SaveManager.js`, `src/core/RuleQueries.js` | Locks schemas/catalogs (GDD §3.2, §4), salted `mulberry32` PRNG, local persistence & lifecycle hooks, read-only UI query bridge, ESLint pure-logic enforcement, and phase-gate sign-off. |
| **2. Grid Physics & U8 Heuristic Agent** | `src/logic/GridState.js`, `src/logic/BallLogic.js`, `src/logic/BotLogic.js`, `src/logic/SetPieceLogic.js`, `src/logic/ResolutionMath.js`, `src/logic/MistakeEngine.js`, `src/logic/DecisionTree.js`, `src/logic/GameManager.js` | Pure headless U8 rules engine (GDD §2, §5), 10-step deterministic pipeline, set pieces, SP economy & drill objectives (GDD §3.1–3.2), opponent AI, and role-based off-ball ally AI. |
| **3. 3D Spatial UI & Child Ergonomics Agent** | `index.html`, `src/styles.css`, `src/main.js`, `src/presentation/AssetRegistry.js`, `src/presentation/ThreeRenderer.js`, `src/presentation/CameraController.js`, `src/presentation/RadialMenu.js`, `src/presentation/CoachTabletHUD.js`, `src/presentation/AudioManager.js`, `src/presentation/LockerRoom.js` | Toybox Toon Three.js (`0.147.0`), `GLTFLoader` override hook, step-by-step visual resolution playback, 3D Coin Toss, Coach's Tablet & tilt-to-peek, Radial Menu, hybrid audio + local-only TTS, Locker Room, mobile landscape overlay, and browser E2E smoke checks (GDD §3.3). |
| **4. Telemetry & Balance Critic Agent** | `src/core/PGNLogger.js`, `tests/unit/*.test.js`, `tests/simRunner.js`, `tests/browserSmoke.js` | Sole owner of the unit test suite (`tests/unit/*.test.js`), canonical PGN + FNV-1a hashing, non-mutating `PreviewState` replay snapshots, 100-turn headless soak runner, automated headless Chrome smoke harness, and **pass/fail authority** over liveness, determinism, and balance gates (GDD §6). |

*(Note: The 3 runtime in-game heuristic subsystems—Tactical Possession AI, Mistake/Mercy Engine, and Pedagogical Coach/Referee—are implemented in code by Sub-Agent 2 and surfaced visually/aurally by Sub-Agent 3; they are not build-time agents.)*

---

## 3. Contract Change Protocol & Handoff Workflow

1. **Contract-Change Requests:** Only **Sub-Agent 1** may edit `src/core/contracts.js` or `src/core/types.d.ts`. Any other agent proposing a new enum, event, catalog item, or schema field MUST document the rationale and receive **human review** + a GDD version bump before Sub-Agent 1 applies it.
2. **Build Sequence:**
   - **Phase 1 (Sub-Agent 1):** Lock `contracts.js`, `types.d.ts`, `EventBus.js`, `RNGService.js`, `SaveManager.js`, `RuleQueries.js`, and ESLint boundary rules.
   - **Phase 2 (Parallel — Sub-Agents 2, 3, 4):** Build pure logic, 3D presentation/HUD, and PGN/tests/soak runner independently against `src/core/`.
   - **Phase 3 (Critic & Sign-Off — Sub-Agent 4 + Sub-Agent 1):** Run all 4 merge gates + browser smoke verification. Sub-Agent 4 blocks merge if any unit test, determinism check, liveness gate, or balance threshold fails.

---

## 4. Definition of Done (Mandatory Merge Gates)

All 5 commands must exit `0` before any phase merges (`test:smoke` requires a local Chrome, Chromium, or Edge binary, or `CHROME_PATH`):

```bash
npm run lint
npm run test:unit
npm run sim:headless -- --density=LOW,MEDIUM,HIGH --turns=100 --seed=42
npm run build
npm run test:smoke
```

- **Unit Matrix Ownership (Sub-Agent 4):** Maintains all 20 required spec tests (`GRID-01`, `BALL-01`..`06`, `INTER-01`, `LOOSE-01`, `STEAL-01`, `COLL-01`, `GOAL-01`, `SET-01`, `SET-02`, `AI-01`, `AI-02`, `SP-01`, `PGN-01`, `UI-01`, `SAVE-01`) plus regression tests for audited bugs.
- **Liveness & Balance Authority (Sub-Agent 4):** `simRunner.js` MUST fail on any softlock (`>= 10` frozen turns), any bot stacking or OOB `BallState.pos`, any non-deterministic PGN hash, any Drill 3 zero-input auto-completion, any non-vacuous `ZERO_INPUT` or `WAIT_SPAM` Free Play match failing to reach `MATCH_END` or banking `> 0 SP`, a non-monotonic or flattened campaign difficulty curve (`M1 >= M3 >= M5`, `50% <= M1 <= 85% W`, `M3 <= 75% W` with `>= 8%` losses and `M1 - M3 >= 8 pts`, `M5 >= 28% W` across `>= 100`-seed probes), multi-turn pass-completion regression (`< 60%` 2-turn `PASS` or `< 50%` 2-turn `HIGH_KICK`), insufficient same-grid tier separation across **all 3 grid sizes (`LOW`, `MEDIUM`, `HIGH`)** on an independent seed range (`1001–1100`, `>= 8` pts between `ROOKIE`, `VARSITY`, and `ALL_STAR`), or `> 35%` 0–0 deadlock on any campaign tier.
- **Browser UX Verification (Sub-Agent 3 / Automated `npm run test:smoke`):** `tests/browserSmoke.js` launches headless Chrome against `dist/?seed=1` at `1280×720` to verify active WebGL `requestAnimationFrame` render-loop liveness, 4 Locker Room role silhouettes, deterministic 3D Coin Toss → Player kickoff, stalled-restart Turn-3 Coach assist, Radial Menu (`>= 52px` wedges) & round execution, Coach's Tablet PGN replay scrub, zero HUD overlap at `1280×720`, and **zero runtime console/404/external network errors** (including `/favicon.ico`).
