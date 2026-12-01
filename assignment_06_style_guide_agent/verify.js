/* global console, process */
/**
 * Automated Verification Test Suite for Assignment #06 (Style Guide Agent)
 * Verifies every Assignment #06 Critical Constraint:
 *  1. Universe Specificity (anchored to src/core/contracts.js & GDD v2.3.2)
 *  2. Non-Binary Grading (numeric 0-100 score + dimensionScores + substantive reason)
 *  3. Violation Detection across all 5 dimensions (Visual, Character, U8 Rules, Tone, COPPA)
 *  4. Zero-Intervention Autonomous Convergence across all 4 capstone scenarios
 */

import assert from "node:assert/strict";
import { runStyleGuideLoop } from "./agentLoop.js";
import { createProvider } from "./providers.js";
import { SCENARIOS } from "./scenarios.js";
import { CANONICAL_CONTEXT, evaluateArtifactDeterministic } from "./styleGuideRules.js";

async function runTests() {
  let passed = 0;

  // Test 1: Specificity check — generic soccer draft gets penalized heavily and outputs numeric score + reason
  {
    const genericDraft = {
      title: "Youth Soccer Championship",
      description: "Kids play soccer on a sunny field and try to score goals to win the cup!",
    };
    const ev = evaluateArtifactDeterministic(genericDraft, "CAMPAIGN_BRIEF");
    assert.equal(typeof ev.score, "number", "Score must be numeric (not binary pass/fail)");
    assert.ok(ev.score < 85, `Generic draft should lose Specificity points, got ${ev.score}`);
    assert.ok(ev.reason.length > 25, "Evaluator must provide a substantive reason");
    assert.ok(
      ev.violations.some((v) => v.ruleId === "CHAR-01"),
      "Generic content must trigger CHAR-01 Specificity violation"
    );
    passed += 1;
  }

  // Test 2: Catches forbidden U8 mechanics, wrong UI label, player mistakes, and COPPA violations
  {
    const badDraft = {
      text: "Avoid offside and red cards! Tap INTERCEPT button while your player bot whiffs! Buy $4.99 IAP gems or sign in to your account for the online leaderboard!",
    };
    const ev = evaluateArtifactDeterministic(badDraft, "CAMPAIGN_BRIEF");
    const ids = new Set(ev.violations.map((v) => v.ruleId));
    assert.ok(ids.has("RULE-02"), "Must flag offside / red cards (RULE-02)");
    assert.ok(ids.has("RULE-03"), "Must flag player-facing 'Tap INTERCEPT' instead of 'CLAIM' (RULE-03)");
    assert.ok(ids.has("RULE-05"), "Must flag player bot whiffing (RULE-05)");
    assert.ok(ids.has("COPPA-01"), "Must flag account/leaderboard (COPPA-01)");
    assert.ok(ids.has("COPPA-02"), "Must flag $4.99 IAP/gems (COPPA-02)");
    assert.ok(ev.score < 50, `Severely violating draft should score < 50, got ${ev.score}`);
    passed += 1;
  }

  // Test 3: Linked directly to canonical src/core/contracts.js catalogs
  {
    assert.equal(CANONICAL_CONTEXT.existingCosmeticIds.length, 20, "Must sync all 20 canonical cosmetics");
    assert.equal(CANONICAL_CONTEXT.existingVoiceIds.length, 14, "Must sync all 14 canonical Coach clips");
    assert.equal(CANONICAL_CONTEXT.existingQuizIds.length, 4, "Must sync all 4 canonical Quiz cards");
    assert.equal(CANONICAL_CONTEXT.saveStorageKey, "sportingSpiritSave_v1");
    passed += 1;
  }

  // Test 4: Autonomous zero-intervention loop converges to >= 92/100 on all 4 scenarios
  {
    const provider = createProvider({ provider: "local" });
    for (const scenario of SCENARIOS) {
      const result = await runStyleGuideLoop({
        scenario,
        provider,
        targetScore: 92,
        maxIterations: 5,
      });
      assert.equal(result.meta.humanInterventions, 0, "Must require 0 human interventions");
      assert.ok(
        result.summary.initialScore < 60,
        `${scenario.id} initial draft should expose realistic violations (< 60), got ${result.summary.initialScore}`
      );
      assert.ok(
        result.summary.finalScore >= 92,
        `${scenario.id} must autonomously converge to >= 92, got ${result.summary.finalScore}`
      );
      assert.ok(
        result.summary.refinementRounds >= 2,
        `${scenario.id} should prove multi-iteration self-correction (>= 2 rounds), got ${result.summary.refinementRounds}`
      );
      assert.equal(result.summary.finalViolationCount, 0, `${scenario.id} should resolve all violations`);
    }
    passed += 1;
  }

  console.log(`✅ All ${passed}/${passed} Assignment #06 Style Guide Agent verification tests passed!`);
}

runTests().catch((err) => {
  console.error("❌ Style Guide Agent test failed:", err);
  process.exitCode = 1;
});
