/* global console, process */
/**
 * Self-Verification Suite for the Antigravity Workspace Skill: `peewee-style-guide-agent`
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CANONICAL_CONTEXT, evaluateArtifactDeterministic } from "../../../../assignment_06_style_guide_agent/styleGuideRules.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const skillRoot = path.resolve(__dirname, "..");

function main() {
  // 1. Validate Antigravity SKILL.md discovery requirements & YAML frontmatter
  const skillMdPath = path.join(skillRoot, "SKILL.md");
  assert.ok(fs.existsSync(skillMdPath), "SKILL.md must exist");
  const skillMd = fs.readFileSync(skillMdPath, "utf8");
  assert.ok(skillMd.startsWith("---"), "SKILL.md must start with YAML frontmatter");
  assert.ok(/name:\s*peewee-style-guide-agent/.test(skillMd), "Frontmatter must declare name: peewee-style-guide-agent");
  assert.ok(/description:\s*>/.test(skillMd), "Frontmatter must declare description");

  // 2. Validate required reference, schema, script, and example files exist
  const requiredFiles = [
    "references/STYLE_GUIDE.md",
    "references/RUBRIC_SCHEMA.json",
    "scripts/audit_draft.js",
    "scripts/record_run.js",
    "scripts/verify_skill.js",
    "examples/live_ai_loop_transcript.json",
    "examples/scenarios.json",
  ];
  for (const rel of requiredFiles) {
    assert.ok(fs.existsSync(path.join(skillRoot, rel)), `Missing required skill file: ${rel}`);
  }

  // 3. Validate live reference transcript integrity (37 -> 98, 0 human interventions)
  const exampleTrace = JSON.parse(
    fs.readFileSync(path.join(skillRoot, "examples", "live_ai_loop_transcript.json"), "utf8")
  );
  assert.equal(exampleTrace.meta.humanInterventions, 0);
  assert.equal(exampleTrace.summary.initialScore, 37);
  assert.equal(exampleTrace.summary.finalScore, 98);
  assert.equal(exampleTrace.summary.reachedTarget, true);

  // 4. Validate deterministic GDD contract auditor synced with src/core/contracts.js
  assert.equal(CANONICAL_CONTEXT.existingCosmeticIds.length, 20);
  assert.equal(CANONICAL_CONTEXT.existingVoiceIds.length, 14);
  const bad = evaluateArtifactDeterministic(
    "Red jerseys avoid offside and buy $2.99 loot boxes on the online leaderboard!",
    "CAMPAIGN_BRIEF"
  );
  assert.ok(bad.score < 50, `Expected low score for violating draft, got ${bad.score}`);
  assert.ok(bad.reason.length > 25, "Evaluator must return substantive reason");

  console.log("✅ Antigravity skill `peewee-style-guide-agent` verified successfully (4/4 checks passed)!");
}

try {
  main();
} catch (err) {
  console.error("❌ Skill verification failed:", err);
  process.exitCode = 1;
}
