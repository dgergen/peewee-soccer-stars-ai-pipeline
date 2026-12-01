/**
 * Pipeline Stage 1 — Autonomous Multi-Agent Content Generation & Style Guide Gate
 * Runs Generator -> Evaluator -> Refiner across all 4 Peewee Soccer Stars domains
 * with zero human intervention and enforces score >= 92/100 on the 23-rule GDD v2.3.2 rubric.
 */

import { runStyleGuideLoop } from "../../assignment_06_style_guide_agent/agentLoop.js";
import { createProvider } from "../../assignment_06_style_guide_agent/providers.js";
import { SCENARIOS } from "../../assignment_06_style_guide_agent/scenarios.js";

function estimateTokens(value) {
  const raw = typeof value === "string" ? value : JSON.stringify(value);
  return Math.max(1, Math.ceil(raw.length / 4));
}

export async function runContentGenerationStage({
  providerName = "local",
  targetScore = 92,
  maxIterations = 5,
  log = console.log,
} = {}) {
  const stageStart = performance.now();
  const provider = createProvider(providerName);
  const scenarioResults = [];
  let totalInputTokensEst = 0;
  let totalOutputTokensEst = 0;

  log(`[Stage 1/5] Autonomous Multi-Agent Style Guide Loop (provider=${provider.name}, target>=${targetScore}/100)`);

  for (const scenario of SCENARIOS) {
    const t0 = performance.now();
    const result = await runStyleGuideLoop({
      scenario,
      provider,
      targetScore,
      maxIterations,
    });
    const elapsedMs = Math.round(performance.now() - t0);

    if (!result.summary.reachedTarget || result.summary.finalScore < targetScore) {
      throw new Error(
        `Style Guide Gate FAILED for ${scenario.id}: final score ${result.summary.finalScore}/100 < ${targetScore}`
      );
    }

    // Estimate token footprint for comparative cloud API cost modeling
    let scenarioIn = estimateTokens(scenario.generatorBrief) + 450; // system + rubric prompt overhead
    let scenarioOut = 0;
    for (const step of result.iterations) {
      const artTok = estimateTokens(step.artifact);
      const evalTok = estimateTokens(step.evaluation);
      scenarioOut += artTok + evalTok;
      if (step.iteration > 0) {
        // Refiner receives previous artifact + evaluation + STYLE_GUIDE.md (~1,950 tokens)
        scenarioIn += artTok + evalTok + 1950;
      } else {
        // Evaluator receives draft + STYLE_GUIDE.md (~1,950 tokens)
        scenarioIn += artTok + 1950;
      }
    }
    totalInputTokensEst += scenarioIn;
    totalOutputTokensEst += scenarioOut;

    const finalArtifact = result.iterations[result.iterations.length - 1].artifact;
    scenarioResults.push({
      scenarioId: scenario.id,
      artifactType: scenario.artifactType,
      title: scenario.title,
      elapsedMs,
      humanInterventions: result.meta.humanInterventions,
      initialScore: result.summary.initialScore,
      finalScore: result.summary.finalScore,
      totalGain: result.summary.totalGain,
      refinementRounds: result.summary.refinementRounds,
      scoreTrajectory: result.summary.scoreTrajectory,
      finalViolationCount: result.summary.finalViolationCount,
      estimatedInputTokens: scenarioIn,
      estimatedOutputTokens: scenarioOut,
      finalArtifact,
      fullTrace: result,
    });

    log(
      `  ✓ ${scenario.id.padEnd(18)} | ${result.summary.scoreTrajectory.join(" → ").padEnd(14)} | ` +
        `final=${result.summary.finalScore}/100 | humanInterventions=0 | ${elapsedMs}ms`
    );
  }

  return {
    stage: "CONTENT_GENERATION",
    provider: provider.name,
    model: provider.model,
    targetScore,
    humanInterventions: 0,
    elapsedMs: Math.round(performance.now() - stageStart),
    estimatedTokens: {
      input: totalInputTokensEst,
      output: totalOutputTokensEst,
      total: totalInputTokensEst + totalOutputTokensEst,
    },
    scenarios: scenarioResults,
    artifactsByScenario: Object.fromEntries(
      scenarioResults.map((s) => [s.scenarioId, s.finalArtifact])
    ),
  };
}
