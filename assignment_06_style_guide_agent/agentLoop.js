/**
 * Automated, Self-Correcting Style Guide Agent Loop
 * Pipeline: Generator -> Evaluator (Numeric Score + Reason) -> Refiner -> Evaluator ...
 * Zero human intervention inside the loop.
 * Assignment #06 — The Sporting Spirit! Peewee Soccer Stars!
 */

import { GAME_TITLE, GDD_VERSION } from "./styleGuideRules.js";

/**
 * Runs a completely autonomous Generator -> Evaluator -> Refiner convergence loop.
 *
 * @param {object} options
 * @param {object} options.scenario - { id, artifactType, title, generatorBrief }
 * @param {object} options.provider - Provider with async generate(), evaluate(), refine()
 * @param {number} [options.targetScore=92] - Minimum 0-100 rubric score to stop refining
 * @param {number} [options.maxIterations=5] - Hard cap on autonomous refinement iterations
 * @param {function} [options.onStep] - Optional read-only logger callback (never alters state)
 */
export async function runStyleGuideLoop({
  scenario,
  provider,
  targetScore = 92,
  maxIterations = 5,
  onStep = null,
}) {
  if (!scenario || !provider) {
    throw new Error("Both scenario and provider are required.");
  }

  const startedAt = new Date().toISOString();
  const iterations = [];

  // Step 1: Autonomous Generation (Iteration 0)
  let currentArtifact = await provider.generate(scenario);
  let currentEvaluation = await provider.evaluate(currentArtifact, scenario);

  // Enforce non-binary grading contract: numeric score + non-empty reason
  assertNonBinaryEvaluation(currentEvaluation);

  const initialRecord = {
    iteration: 0,
    stage: "GENERATOR_INITIAL_DRAFT",
    artifact: deepClone(currentArtifact),
    evaluation: deepClone(currentEvaluation),
    refinerSummary: null,
    deltaScore: 0,
    timestamp: new Date().toISOString(),
  };
  iterations.push(initialRecord);
  if (onStep) onStep(initialRecord);

  // Step 2: Autonomous Evaluator -> Refiner Self-Correction Loop (ZERO human intervention)
  let iter = 0;
  while (currentEvaluation.score < targetScore && iter < maxIterations) {
    iter += 1;
    const prevScore = currentEvaluation.score;

    const refined = await provider.refine(currentArtifact, currentEvaluation, scenario, iter);
    currentArtifact = refined.revisedArtifact;
    currentEvaluation = await provider.evaluate(currentArtifact, scenario);

    assertNonBinaryEvaluation(currentEvaluation);

    const record = {
      iteration: iter,
      stage: "REFINER_SELF_CORRECTION",
      artifact: deepClone(currentArtifact),
      evaluation: deepClone(currentEvaluation),
      refinerSummary: refined.refinerSummary,
      deltaScore: currentEvaluation.score - prevScore,
      timestamp: new Date().toISOString(),
    };
    iterations.push(record);
    if (onStep) onStep(record);
  }

  const initialScore = iterations[0].evaluation.score;
  const finalScore = iterations[iterations.length - 1].evaluation.score;

  return {
    meta: {
      gameTitle: GAME_TITLE,
      gddVersion: GDD_VERSION,
      provider: provider.name,
      model: provider.model,
      scenarioId: scenario.id,
      scenarioTitle: scenario.title,
      artifactType: scenario.artifactType,
      targetScore,
      maxIterations,
      humanInterventions: 0,
      startedAt,
      completedAt: new Date().toISOString(),
    },
    summary: {
      initialScore,
      finalScore,
      totalGain: finalScore - initialScore,
      refinementRounds: iterations.length - 1,
      reachedTarget: finalScore >= targetScore,
      initialViolationCount: iterations[0].evaluation.violations.length,
      finalViolationCount: iterations[iterations.length - 1].evaluation.violations.length,
      scoreTrajectory: iterations.map((r) => r.evaluation.score),
    },
    iterations,
  };
}

function assertNonBinaryEvaluation(evaluation) {
  if (!evaluation || typeof evaluation.score !== "number" || Number.isNaN(evaluation.score)) {
    throw new Error("Evaluator violated non-binary constraint: missing numeric score (0-100).");
  }
  if (evaluation.score < 0 || evaluation.score > 100) {
    throw new Error(`Evaluator score out of bounds [0..100]: ${evaluation.score}`);
  }
  if (typeof evaluation.reason !== "string" || evaluation.reason.trim().length < 10) {
    throw new Error("Evaluator violated non-binary constraint: missing substantive textual reason.");
  }
  if (!Array.isArray(evaluation.violations)) {
    throw new Error("Evaluator must return a violations array.");
  }
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

/**
 * Formats a multi-scenario run report into a readable Markdown transcript.
 */
export function formatRunTranscriptMarkdown(results) {
  const lines = [
    `# Automated Style Guide Agent — Execution Transcript`,
    `**Game:** *${GAME_TITLE}* (GDD ${GDD_VERSION})  `,
    `**Provider:** \`${results[0]?.meta?.provider || "unknown"}\` (\`${results[0]?.meta?.model || "unknown"}\`)  `,
    `**Human Interventions:** \`0\` (100% Autonomous Loop)  `,
    `**Generated At:** \`${new Date().toISOString()}\``,
    ``,
    `## Score Convergence Summary`,
    `| Scenario | Type | Initial Score | Final Score | Gain | Rounds | Trajectory | Remaining Violations |`,
    `| :--- | :--- | :---: | :---: | :---: | :---: | :--- | :---: |`,
  ];

  for (const r of results) {
    lines.push(
      `| ${r.meta.scenarioTitle} | \`${r.meta.artifactType}\` | **${r.summary.initialScore}/100** | **${r.summary.finalScore}/100** | +${r.summary.totalGain} | ${r.summary.refinementRounds} | \`${r.summary.scoreTrajectory.join(" → ")}\` | ${r.summary.finalViolationCount} |`
    );
  }

  for (const r of results) {
    lines.push(``, `---`, ``, `## Scenario: ${r.meta.scenarioTitle} (\`${r.meta.scenarioId}\`)`);
    for (const step of r.iterations) {
      const ev = step.evaluation;
      const dims = ev.dimensionScores || {};
      lines.push(
        ``,
        `### Iteration ${step.iteration} — ${step.stage} (**Score: ${ev.score}/100**${step.iteration > 0 ? `, Δ ${step.deltaScore >= 0 ? "+" : ""}${step.deltaScore}` : ""})`,
        `- **Dimension Breakdown (0–20 each):** Visual \`${dims.visualAesthetic}\` | Character/World \`${dims.characterWorldFidelity}\` | U8 Rules \`${dims.u8RulesAccuracy}\` | Tone/Ergonomics \`${dims.toneErgonomics}\` | COPPA/Scope \`${dims.coppaScopeSafety}\``,
        `- **Evaluator Reason:** ${ev.reason}`
      );
      if (step.refinerSummary) {
        lines.push(`- **Autonomous Refiner Actions:** ${step.refinerSummary}`);
      }
      if (ev.violations.length > 0) {
        lines.push(`- **Violations Flagged (${ev.violations.length}):**`);
        for (const v of ev.violations) {
          lines.push(`  - \`${v.ruleId}\` (${v.severity}, -${v.deduction} pts): ${v.evidence} — *Fix:* ${v.fixGuidance}`);
        }
      } else {
        lines.push(`- **Violations Flagged:** None (0 violations)`);
      }
      lines.push(``, `\`\`\`json`, JSON.stringify(step.artifact, null, 2), `\`\`\``);
    }
  }

  return lines.join("\n");
}
