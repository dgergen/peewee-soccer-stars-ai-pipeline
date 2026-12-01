# Assignment #06 — Style Guide Agent Submission
**Capstone Game:** *The Sporting Spirit! Peewee Soccer Stars!* (Master Spec `v2.3.2`)  
**Antigravity Workspace Skill:** `.agents/skills/peewee-style-guide-agent/SKILL.md` (`name: peewee-style-guide-agent`)  
**Standalone CLI & Visual Report:** `assignment_06_style_guide_agent/`  
**Submission Status:** Complete, Verified, and Executable (Native Antigravity Skill + Standalone CLI)

---

## 0. Running Directly as an Antigravity Skill

This Style Guide Agent is packaged as a discoverable **Antigravity Workspace Skill** at `.agents/skills/peewee-style-guide-agent/`. Whenever you open this project in Antigravity, Antigravity automatically discovers `peewee-style-guide-agent` and runs the entire **zero-intervention** `Generator → Evaluator → Refiner` loop natively using isolated Antigravity subagents (`peewee-style-generator`, `peewee-style-evaluator`, `peewee-style-refiner`) paired with deterministic GDD verification (`scripts/audit_draft.js`):

- **Invoke in Antigravity chat:**
  - *"Use `peewee-style-guide-agent` to create a new Locker Room cosmetic bundle."*
  - *"Run the `peewee-style-guide-agent` skill on the `coach_voice_pack` scenario."*
  - *"Audit and refine this Match 4 intro with `peewee-style-guide-agent`."*
- **Skill Package Layout (`.agents/skills/peewee-style-guide-agent/`):**
  - `SKILL.md` — YAML frontmatter + step-by-step autonomous multi-agent runbook.
  - `references/STYLE_GUIDE.md` & `references/RUBRIC_SCHEMA.json` — Canonical 23-rule GDD Style Guide & strict non-binary JSON schemas.
  - `scripts/audit_draft.js` — Executable deterministic GDD contract & COPPA auditor synced live with `src/core/contracts.js`.
  - `scripts/record_run.js` — Validates `humanInterventions === 0`, non-binary score sums, and generates Markdown transcripts.
  - `scripts/verify_skill.js` — Self-verification test suite for the skill.
  - `examples/live_ai_loop_transcript.json` & `examples/scenarios.json` — Verified Antigravity live run (`37/100 → 98/100`) & test scenarios.

---

## 1. Compliance Matrix — Critical Constraints ("The Do Nots")

| Critical Constraint | How This Submission Satisfies It | Verification Evidence |
| :--- | :--- | :--- |
| **DO NOT invent a new universe.** | Every rule, color hex, role silhouette, U8 set piece, Coach clip constraint, cosmetic category, and COPPA boundary is extracted directly from `Peewee_Soccer_Stars_Master_Spec_v2.3.2.md` and dynamically imports canonical catalogs from `src/core/contracts.js` (`COSMETICS_CATALOG`, `COACH_VOICE_CATALOG`, `QUIZ_BANK`, `CAMPAIGN_MATCHES`, `ONBOARDING_DRILLS`, `SP_CONFIG`). | `STYLE_GUIDE.md`, `styleGuideRules.js` (lines 7–24) |
| **DO NOT use generic content.** | Enforces unmistakable *Peewee Soccer Stars* markers: **Futuristic Toybox Knights & Rogues** (3-step cel-shaded `MeshToonMaterial`), **Neon Blue (`#00A8FF`) South Mascot Castle** vs. **Fiery Orange (`#FF6B1A`) North Giant Scoreboard Blimp**, 4 exact 6v6 role silhouettes (**Armored Anchor Man Goalie `⚓ GK`**, **Plumed Heater-Shield Knights `🛡️ DL/DR`**, **Chunky Tiny Pony Midfielder `🐴 MID`**, **Hooded Twin-Dagger Rogues `🗡️ FL/FR`**), **LED Face Visors (`HAPPY`/`SURPRISE`/`WHIFF`/`GOAL`)**, **dashed yellow (`#FFE047`) Build-Out Lines**, UI **`"CLAIM"`** label for `INTERCEPT`, `0%` player mistakes, and COPPA offline `sportingSpiritSave_v1`. Generic drafts are penalized (`CHAR-01`, `-14 pts`). | `verify.js` Test 1 & Live AI Iter 0 (`37/100`) |
| **DO NOT use binary pass/fail grading.** | The Evaluator outputs a strictly numeric **`score` (`0–100`)** summed across **5 weighted dimensions (`0–20` pts each)**, an itemized **`violations[]`** array (`ruleId`, `severity`, `deduction`, `evidence`, `fixGuidance`), and a multi-sentence analytical **`reason`**. `agentLoop.js` enforces `assertNonBinaryEvaluation()` on every turn. | `agentLoop.js`, `styleGuideRules.js`, `runs/live_ai_loop_transcript.json` |
| **DO NOT intervene in the loop.** | `runStyleGuideLoop()` runs `Generator → Evaluator → Refiner → Evaluator` completely autonomously (`humanInterventions: 0`) until `score >= targetScore` (`92/100`) or `maxIterations` (`5`). In our live isolated multi-agent AI trial, the unguided Generator draft (`37/100`) was evaluated and autonomously refined to **`98/100`** with zero human edits. | `agentLoop.js`, `runs/live_ai_loop_transcript.json`, `runs/latest_transcript.md` |

---

## 2. System Architecture (Generator → Evaluator → Refiner)

```mermaid
flowchart LR
    A["Creative Scenario Brief\n(Campaign / Cosmetic / Voice / Quiz)"] --> B["Generator Agent\n(Draft v0)"]
    B --> C["Evaluator Agent\n(5-Dimension 0–100 Rubric\n+ GDD Contract Auditor)"]
    C --> D{"Score >= 92\nor Max Iters?"}
    D -- "No (Autonomous Feedback:\nScore + Violations + Reason)" --> E["Refiner Agent\n(Reads Draft + Violations\n+ STYLE_GUIDE.md)"]
    E --> C
    D -- "Yes (0 Human Interventions)" --> F["Verified Canonical Artifact\n+ JSON & Markdown Transcript"]
```

### Hybrid Enforcement Design
- **Live LLM Support (`providers.js`):** Zero-dependency `fetch` adapters for **Google Gemini** (`GEMINI_API_KEY`), **OpenAI** (`OPENAI_API_KEY`), **Anthropic** (`ANTHROPIC_API_KEY`), and local **Ollama** (`OLLAMA_HOST`).
- **Deterministic GDD Contract Guard (`styleGuideRules.js`):** In live LLM mode, the deterministic auditor cross-checks every draft against hard GDD invariants (forbidden U8 mechanics like offside/penalties/Golden Goal, COPPA/IAP violations, `"CLAIM"` vs `"INTERCEPT"` UI labeling, Coach clip `<= 18` word / `<= 105` char cap, and `50–200 SP` cosmetic pricing) so critical breaches can never slip past unpenalized.
- **Zero-Key Offline Mode (`--provider=local`):** Allows instructors to execute and verify the full multi-iteration autonomous convergence loop immediately without configuring any paid API keys.

### 5-Dimension Non-Binary Scoring Rubric (`100` Points Total)
1. **Visual Aesthetic & Toybox Toon Spec (`0–20 pts`)** — `VIS-01`..`VIS-05`
2. **Character Silhouettes & World Specificity (`0–20 pts`)** — `CHAR-01`..`CHAR-04`
3. **U8 Rules, Turn Pipeline & Terminology (`0–20 pts`)** — `RULE-01`..`RULE-06`
4. **Ages 6–9 Pedagogical Tone & Ergonomics (`0–20 pts`)** — `TONE-01`..`TONE-04`
5. **COPPA Privacy Gate & v1 Scope Safety (`0–20 pts`)** — `COPPA-01`..`COPPA-04`

---

## 3. Evidence #1 — Live Isolated Multi-Agent AI Trial (`37/100 → 98/100`)

Three isolated AI agents (`style-generator`, `style-evaluator`, `style-refiner`) executed the loop end-to-end with **zero human intervention** on a fresh prompt for the final championship match content bundle (`runs/live_ai_loop_transcript.json`).

### Convergence Trajectory
| Iteration | Stage | Total Score | Visual | Character / World | U8 Rules | Tone / Ergonomics | COPPA / Scope | Violations |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **0** | Unguided Generator AI | **37 / 100** | 2 / 20 | 0 / 20 | 8 / 20 | 7 / 20 | 20 / 20 | 13 |
| **1** | Autonomous Refiner AI → Evaluator AI | **98 / 100** (`+61`) | 20 / 20 | 20 / 20 | 18 / 20 | 20 / 20 | 20 / 20 | 1 (Minor) |

### What Happened Without Human Intervention
1. **Iteration 0 (Unguided Generator AI — Scored `37/100`):**  
   Without seeing `STYLE_GUIDE.md`, the Generator invented a plausible but generic kids' soccer finale: *"The Golden Juice-Box Cup: Sunny Meadow Championship!"* with *"purple-and-gold Comet Cruisers"*, *"golden-hour wooden bleachers"*, generic human roles (*"Captain Striker"*, *"Wing Sprinter"*), invented actions (*"Dribble"*, *"Hustle Block"*), `"category": "FOOTWEAR"` priced at `250`, and overly long Coach scripts (25 and 19 words) using Priority `1` on kickoff.
2. **Evaluator AI Diagnosis (Non-Binary Score + Reasons):**  
   The Evaluator scored `37/100`, awarding `20/20` on COPPA safety (no accounts/IAP/violence) while deducting `-63` points across 13 cited rule IDs (`CHAR-01` `-12`, `VIS-02` `-7`, `RULE-03` `-7`, `VIS-03` `-6`, `CHAR-04` `-6`, `TONE-02` `-6`, `TONE-04` `-4`, `VIS-04` `-3`, `RULE-01` `-3`, `TONE-03` `-3`, `VIS-01` `-2`, `CHAR-03` `-2`, `RULE-06` `-2`).
3. **Iteration 1 (Autonomous Refiner AI → Re-Scored `98/100`):**  
   Reading ONLY Draft v0 + the Evaluator's JSON + `STYLE_GUIDE.md`, the Refiner independently rewrote the bundle into **Match 5: The Sporting Spirit Championship** under a bright `#6ECBFF` Toybox Toon sky, restored the **Neon Blue (`#00A8FF`) South Mascot Castle** vs. **Fiery Orange (`#FF6B1A`) North Giant Scoreboard Blimp**, restored all 4 exact 6v6 **Toybox Knights & Rogues silhouettes** (`⚓ GK`, `🛡️ DL/DR`, `🐴 MID`, `🗡️ FL/FR`), enforced the 10-step turn pipeline + `"CLAIM"` UI label + dashed `#FFE047` Build-Out Lines, fixed the cosmetic to `"category": "cleats"` at `150 SP` (100% cosmetic-only), and tightened both Coach clips to `<= 14` words with strict Priority `1` (`GOAL_SCORED`) and Priority `2` (`WHISTLE_BLOWN`).  
   The Evaluator honestly scored **`98/100`** (above the `92/100` threshold), catching a final 2-point minor nuance (`RULE-04`: `KICKOFF` shares the `dist >= 2` defending keep-out rule with `CORNER_KICK`) rather than rubber-stamping 100.

---

## 4. Evidence #2 — Automated 4-Scenario CLI Batch Run (`0` Human Interventions)

Running `node assignment_06_style_guide_agent/run.js --scenario=all --provider=local` verifies full multi-iteration convergence across all 4 core content domains (`runs/latest_transcript.md` & `runs/latest_run.json`):

| Scenario ID | Content Domain | Score Trajectory | Total Gain | Refinement Rounds | Final Violations |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `campaign_brief` | Match 4: Blimp Stadium Cup Story & Visual Brief | **`20 → 80 → 100`** | `+80` | 2 | 0 |
| `cosmetic_bundle` | 3-Item Locker Room Cosmetic Pack | **`28 → 82 → 100`** | `+72` | 2 | 0 |
| `coach_voice_pack` | 3-Clip Sideline Coach Voice Pack | **`6 → 88 → 100`** | `+94` | 2 | 0 |
| `quiz_card` | 2 Illustrated Dead-Ball Rule Quiz Cards | **`42 → 90 → 100`** | `+58` | 2 | 0 |

---

## 5. How to Run & Inspect

```bash
# 1. Run all 4 autonomous scenarios offline (zero API keys needed)
node assignment_06_style_guide_agent/run.js --scenario=all --provider=local

# 2. Run automated verification assertions (specificity, non-binary grading, convergence)
node assignment_06_style_guide_agent/verify.js

# 3. Run with a live Gemini or OpenAI API key on any scenario or custom prompt
GEMINI_API_KEY="your-key" node assignment_06_style_guide_agent/run.js --provider=gemini --scenario=campaign_brief
OPENAI_API_KEY="your-key" node assignment_06_style_guide_agent/run.js --provider=openai --prompt="Write a Drill 2 intro" --type=CAMPAIGN_BRIEF

# 4. Open the interactive visual report in any browser
#    assignment_06_style_guide_agent/viewer.html
```

---

## 6. File Manifest (`assignment_06_style_guide_agent/`)
- `ASSIGNMENT_06_SUBMISSION.md` — This turnkey submission report.
- `STYLE_GUIDE.md` — Canonical 23-rule Style Guide & 100-point rubric pulled from `Peewee_Soccer_Stars_Master_Spec_v2.3.2.md`.
- `styleGuideRules.js` — Machine-readable rules, live `src/core/contracts.js` sync, and deterministic GDD rubric auditor.
- `providers.js` — Multi-provider LLM adapters (`gemini`, `openai`, `anthropic`, `ollama`, `local`).
- `agentLoop.js` — Zero-intervention `Generator → Evaluator → Refiner` orchestrator & transcript formatter.
- `scenarios.js` — 4 capstone content scenarios (`campaign_brief`, `cosmetic_bundle`, `coach_voice_pack`, `quiz_card`).
- `run.js` — Command-line runner writing JSON + Markdown execution traces.
- `verify.js` — Automated assertion test suite verifying every assignment constraint.
- `viewer.html` — Self-contained interactive HTML report & live Style Guide Tester.
- `runs/live_ai_loop_transcript.json` — Verbatim live isolated multi-agent AI loop trace (`37/100 → 98/100`).
- `runs/latest_run.json` & `runs/latest_transcript.md` — Full 4-scenario CLI convergence traces.
