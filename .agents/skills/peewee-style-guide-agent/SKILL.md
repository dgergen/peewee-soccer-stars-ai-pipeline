---
name: peewee-style-guide-agent
description: >-
  Runs an automated, self-correcting multi-agent AI loop (Generator -> Evaluator -> Refiner)
  inside Antigravity that enforces the exact aesthetic, silhouette, U8 soccer rules, Ages 6-9
  Coach tone, and COPPA privacy rules of "The Sporting Spirit! Peewee Soccer Stars!" (GDD v2.3.2).
  Use this skill whenever generating, auditing, or refining game content (campaign briefs,
  Locker Room cosmetics, Coach voice clips, or Dead-Ball Quiz cards) or demonstrating
  Assignment #06 (Style Guide Agent).
---

# Peewee Soccer Stars — Autonomous Style Guide Agent Skill

This skill orchestrates a **zero-intervention** `Generator → Evaluator → Refiner` loop natively inside Antigravity using isolated subagents plus a deterministic GDD contract auditor synced with `src/core/contracts.js`.

## Non-Negotiable Constraints

1. **Same Universe Only:** Every rule comes strictly from [STYLE_GUIDE.md](./references/STYLE_GUIDE.md) (derived from `Peewee_Soccer_Stars_Master_Spec_v2.3.2.md` and `src/core/contracts.js`). Never invent alternate teams, colors, roles, or mechanics.
2. **High Specificity:** Generic youth-soccer copy fails `CHAR-01` and `VIS-02`. Artifacts must unmistakably belong to *The Sporting Spirit! Peewee Soccer Stars!* (Futuristic Toybox Knights & Rogues, `#00A8FF` Mascot Castle vs. `#FF6B1A` Giant Scoreboard Blimp, 4 canonical 6v6 silhouettes, LED visors, dashed `#FFE047` Build-Out Lines, `"CLAIM"` UI label, Spirit Points `SP`, and offline COPPA `sportingSpiritSave_v1`).
3. **Non-Binary Grading Only:** The Evaluator MUST ALWAYS output a numeric **`score` (`0–100`)** summed across 5 weighted dimensions (`0–20` each), itemized **`violations[]`**, and a substantive **`reason`** matching [RUBRIC_SCHEMA.json](./references/RUBRIC_SCHEMA.json). Never use binary Pass/Fail.
4. **Zero Human Intervention:** Once started, do NOT pause to ask the user to edit or approve intermediate drafts. Run `Evaluator → Refiner → Evaluator` autonomously until `score >= targetScore` (default `92`) or `maxIterations` (default `5`).

---

## Inputs & Defaults

Extract these parameters from the user's request (or use defaults):
- **`prompt` / `scenario`:** Either a custom content brief from the user OR one of the built-in scenarios in [scenarios.json](./examples/scenarios.json) (`campaign_brief`, `cosmetic_bundle`, `coach_voice_pack`, `quiz_card`).
- **`artifactType`:** One of `CAMPAIGN_BRIEF`, `COSMETIC_ITEM`, `COACH_VOICE_PACK`, `QUIZ_CARD`.
- **`targetScore`:** Default `92` (integer `0–100`).
- **`maxIterations`:** Default `5`.

---

## Autonomous Execution Procedure

### Step 1 — Define 3 Isolated Subagent Roles
Call `define_subagent` for these three specialized agents (all with `EnableWriteTools: false` so separation of duties is strict):

1. **`peewee-style-generator`**
   - *SystemPrompt:* Draft creative JSON game content from the user's brief ONLY. Do **not** read `STYLE_GUIDE.md` or GDD files during Iteration 0 so realistic aesthetic/rule drift can be tested and caught by the loop. Return ONLY valid JSON.
2. **`peewee-style-evaluator`**
   - *SystemPrompt:* Always read `.agents/skills/peewee-style-guide-agent/references/STYLE_GUIDE.md` and `.agents/skills/peewee-style-guide-agent/references/RUBRIC_SCHEMA.json` first. Score any draft from `0–100` across the 5 weighted dimensions (`visualAesthetic`, `characterWorldFidelity`, `u8RulesAccuracy`, `toneErgonomics`, `coppaScopeSafety`, `0–20` each). Never use binary pass/fail. Return ONLY valid JSON matching `RUBRIC_SCHEMA.json` (`score`, `maxScore`, `dimensionScores`, `violations`, `reason`).
3. **`peewee-style-refiner`**
   - *SystemPrompt:* Always read `.agents/skills/peewee-style-guide-agent/references/STYLE_GUIDE.md` first. Given a draft artifact and the Evaluator's JSON report (`score`, `violations`, `reason`), independently repair EVERY violation without human intervention while preserving creative flair. Return ONLY valid JSON `{ "refinerSummary": "...", "revisedArtifact": { ... } }`.

### Step 2 — Generate Initial Draft (Iteration 0)
Invoke `peewee-style-generator` with the scenario/user brief and desired JSON fields. Wait for its JSON artifact (`draft_v0`).

### Step 3 — Evaluate Draft (Hybrid LLM + Deterministic GDD Auditor)
1. Invoke `peewee-style-evaluator` (or reuse the existing evaluator subagent via `send_message` on Iterations `1..N`) with the current draft JSON. Wait for its structured evaluation JSON (`llmEval`).
2. Save the current draft to a temporary scratch JSON file and run the deterministic GDD contract auditor to cross-check hard invariants against `src/core/contracts.js`:
   ```bash
   node .agents/skills/peewee-style-guide-agent/scripts/audit_draft.js --file="<draft.json>" --type="<artifactType>"
   ```
3. Merge `llmEval` and the deterministic auditor output conservatively:
   - For each of the 5 dimensions, take `Math.min(llmEval.dimensionScores[dim], detEval.dimensionScores[dim])`.
   - Recompute `score` as the exact sum of the 5 merged dimension scores.
   - Append any deterministic violations not already cited by `llmEval`, and note them in `reason`.

### Step 4 — Autonomous Self-Correction Loop (Zero Human Intervention)
Repeat while `score < targetScore` and `iteration < maxIterations`:
1. Increment `iteration` (`1, 2, ...`).
2. Invoke `peewee-style-refiner` (or reuse via `send_message`) passing ONLY:
   - Current draft JSON
   - Current merged evaluation JSON (`score`, `dimensionScores`, `violations`, `reason`)
   - Instruction to fix every violation using `references/STYLE_GUIDE.md`
3. Take `revisedArtifact` from the Refiner and repeat **Step 3 (Evaluate Draft)** automatically.

### Step 5 — Record Transcript & Validate
1. Write the full run object (`{ meta, summary, iterations }`) to a JSON trace file and run the validator/formatter:
   ```bash
   node .agents/skills/peewee-style-guide-agent/scripts/record_run.js --input="<run_trace.json>"
   ```
   This verifies `humanInterventions === 0`, validates non-binary numeric `score` + substantive `reason` on every iteration, writes a clean Markdown transcript, and confirms convergence.
2. Present a concise final report to the user showing:
   - **Score Trajectory** (e.g., `37/100 → 98/100`) and 5-dimension table
   - **Key Violations Caught & Fixed Autonomously** (by Rule ID)
   - **Final Approved Artifact JSON**
   - Clickable link to the saved transcript

---

## Validation & Self-Check
To verify the skill's rule engine, `src/core/contracts.js` sync, and non-binary scoring checks at any time, run:
```bash
node .agents/skills/peewee-style-guide-agent/scripts/verify_skill.js
```

## Reference Files
- [STYLE_GUIDE.md](./references/STYLE_GUIDE.md) — Canonical 23-rule Style Guide & 100-point rubric.
- [RUBRIC_SCHEMA.json](./references/RUBRIC_SCHEMA.json) — Strict JSON schemas for Evaluator and Refiner responses.
- [audit_draft.js](./scripts/audit_draft.js) — Deterministic GDD contract & COPPA auditor CLI.
- [record_run.js](./scripts/record_run.js) — Trace validator & Markdown transcript generator.
- [verify_skill.js](./scripts/verify_skill.js) — Automated verification suite.
- [live_ai_loop_transcript.json](./examples/live_ai_loop_transcript.json) — Verified reference run (`37/100 → 98/100`).
- [scenarios.json](./examples/scenarios.json) — Built-in Peewee Soccer Stars test scenarios.
