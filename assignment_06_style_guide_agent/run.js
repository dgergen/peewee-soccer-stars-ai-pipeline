/* global process, console */
/**
 * CLI Runner for Assignment #06 — Style Guide Agent
 *
 * Usage:
 *   node assignment_06_style_guide_agent/run.js
 *   node assignment_06_style_guide_agent/run.js --scenario=campaign_brief --provider=local
 *   GEMINI_API_KEY=... node assignment_06_style_guide_agent/run.js --provider=gemini --scenario=all
 *   node assignment_06_style_guide_agent/run.js --prompt="Write a drill intro" --type=CAMPAIGN_BRIEF
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { formatRunTranscriptMarkdown, runStyleGuideLoop } from "./agentLoop.js";
import { createProvider } from "./providers.js";
import { getScenarioById, SCENARIOS } from "./scenarios.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseArgs(argv) {
  const args = {
    scenario: "all",
    provider: "auto",
    model: null,
    target: 92,
    maxIter: 5,
    prompt: null,
    type: "CAMPAIGN_BRIEF",
    outDir: path.join(__dirname, "runs"),
    jsonOnly: false,
  };
  for (const raw of argv) {
    if (!raw.startsWith("--")) continue;
    const eqIdx = raw.indexOf("=");
    const key = eqIdx === -1 ? raw.slice(2) : raw.slice(2, eqIdx);
    const val = eqIdx === -1 ? "true" : raw.slice(eqIdx + 1);
    if (key === "scenario") args.scenario = val;
    else if (key === "provider") args.provider = val;
    else if (key === "model") args.model = val;
    else if (key === "target") args.target = Number(val);
    else if (key === "max-iter") args.maxIter = Number(val);
    else if (key === "prompt") args.prompt = val;
    else if (key === "type") args.type = val;
    else if (key === "out-dir") args.outDir = path.resolve(val);
    else if (key === "json-only") args.jsonOnly = val !== "false";
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const provider = createProvider({ provider: args.provider, model: args.model });

  let selectedScenarios = [];
  if (args.prompt) {
    selectedScenarios = [
      {
        id: "custom_prompt",
        artifactType: args.type,
        title: `Custom Prompt (${args.type})`,
        generatorBrief: args.prompt,
      },
    ];
  } else if (args.scenario === "all") {
    selectedScenarios = [...SCENARIOS];
  } else {
    const found = getScenarioById(args.scenario);
    if (!found) {
      throw new Error(
        `Unknown scenario "${args.scenario}". Valid IDs: ${SCENARIOS.map((s) => s.id).join(", ")}, or "all".`
      );
    }
    selectedScenarios = [found];
  }

  if (!args.jsonOnly) {
    console.log("======================================================================");
    console.log("  STYLE GUIDE AGENT — The Sporting Spirit! Peewee Soccer Stars!");
    console.log(`  Provider: ${provider.name} (${provider.model}) | Target: >= ${args.target}/100 | Max Iters: ${args.maxIter}`);
    console.log("======================================================================");
  }

  const results = [];
  for (const scenario of selectedScenarios) {
    if (!args.jsonOnly) {
      console.log(`\n▶ Scenario [${scenario.id}]: ${scenario.title}`);
    }
    const result = await runStyleGuideLoop({
      scenario,
      provider,
      targetScore: args.target,
      maxIterations: args.maxIter,
      onStep: (step) => {
        if (args.jsonOnly) return;
        const deltaStr = step.iteration === 0 ? "" : ` (Δ ${step.deltaScore >= 0 ? "+" : ""}${step.deltaScore})`;
        console.log(
          `   [Iter ${step.iteration}] ${step.stage} -> Score: ${step.evaluation.score}/100${deltaStr} | Violations: ${step.evaluation.violations.length}`
        );
        console.log(`       Reason: ${step.evaluation.reason}`);
        if (step.refinerSummary) {
          console.log(`       Refiner: ${step.refinerSummary}`);
        }
      },
    });
    results.push(result);
  }

  fs.mkdirSync(args.outDir, { recursive: true });
  const jsonPath = path.join(args.outDir, "latest_run.json");
  const mdPath = path.join(args.outDir, "latest_transcript.md");

  fs.writeFileSync(jsonPath, JSON.stringify(results, null, 2), "utf8");
  fs.writeFileSync(mdPath, formatRunTranscriptMarkdown(results), "utf8");

  if (args.jsonOnly) {
    console.log(JSON.stringify(results, null, 2));
  } else {
    console.log("\n======================================================================");
    console.log("  AUTONOMOUS CONVERGENCE SUMMARY (0 Human Interventions)");
    console.log("======================================================================");
    for (const r of results) {
      console.log(
        `  • ${r.meta.scenarioId.padEnd(18)} | ${r.summary.scoreTrajectory.join(" -> ").padEnd(16)} | Final: ${r.summary.finalScore}/100 | Target Met: ${r.summary.reachedTarget ? "YES" : "NO"}`
      );
    }
    console.log(`\nSaved JSON trace: ${jsonPath}`);
    console.log(`Saved Markdown transcript: ${mdPath}`);
  }

  const allMet = results.every((r) => r.summary.reachedTarget);
  if (!allMet) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("[StyleGuideAgent Error]", err.message || err);
  process.exitCode = 1;
});
