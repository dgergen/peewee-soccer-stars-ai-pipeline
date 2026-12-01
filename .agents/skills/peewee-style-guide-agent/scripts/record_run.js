/* global console, process */
/**
 * Executable Skill Helper — Validates & Formats Autonomous Multi-Agent Run Transcripts
 * Called by Antigravity in Step 5 of the `peewee-style-guide-agent` skill.
 *
 * Enforces:
 *  - humanInterventions === 0
 *  - Non-binary numeric score (0-100) matching exact sum of 5 dimensionScores
 *  - Substantive textual reason on every iteration
 *
 * Usage:
 *   node .agents/skills/peewee-style-guide-agent/scripts/record_run.js --input=trace.json [--out=transcript.md]
 */

import fs from "node:fs";
import path from "node:path";
import { formatRunTranscriptMarkdown } from "../../../../assignment_06_style_guide_agent/agentLoop.js";

function parseArgs(argv) {
  const args = { input: null, out: null };
  for (const raw of argv) {
    if (!raw.startsWith("--")) continue;
    const eq = raw.indexOf("=");
    const key = eq === -1 ? raw.slice(2) : raw.slice(2, eq);
    const val = eq === -1 ? "true" : raw.slice(eq + 1);
    if (key === "input") args.input = val;
    else if (key === "out") args.out = val;
  }
  return args;
}

function validateRunTrace(trace) {
  if (!trace || !trace.meta || !Array.isArray(trace.iterations) || trace.iterations.length === 0) {
    throw new Error("Run trace must contain { meta, summary, iterations[] }.");
  }
  if (trace.meta.humanInterventions !== 0) {
    throw new Error(`Zero-intervention constraint failed: humanInterventions=${trace.meta.humanInterventions}`);
  }
  const requiredDims = [
    "visualAesthetic",
    "characterWorldFidelity",
    "u8RulesAccuracy",
    "toneErgonomics",
    "coppaScopeSafety",
  ];
  for (const step of trace.iterations) {
    const ev = step.evaluation;
    if (!ev || typeof ev.score !== "number" || ev.score < 0 || ev.score > 100) {
      throw new Error(`Iteration ${step.iteration}: missing valid numeric score (0-100).`);
    }
    if (typeof ev.reason !== "string" || ev.reason.trim().length < 20) {
      throw new Error(`Iteration ${step.iteration}: missing substantive Evaluator reason.`);
    }
    if (!ev.dimensionScores) {
      throw new Error(`Iteration ${step.iteration}: missing dimensionScores breakdown.`);
    }
    let dimSum = 0;
    for (const d of requiredDims) {
      const val = ev.dimensionScores[d];
      if (typeof val !== "number" || val < 0 || val > 20) {
        throw new Error(`Iteration ${step.iteration}: invalid dimension score ${d}=${val}.`);
      }
      dimSum += val;
    }
    if (dimSum !== ev.score) {
      throw new Error(`Iteration ${step.iteration}: score (${ev.score}) does not equal sum of 5 dimensions (${dimSum}).`);
    }
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.input) {
    throw new Error("Provide --input=<path-to-run-trace.json>");
  }
  const inputPath = path.resolve(args.input);
  const parsed = JSON.parse(fs.readFileSync(inputPath, "utf8"));
  const traces = Array.isArray(parsed) ? parsed : [parsed];

  for (const t of traces) {
    validateRunTrace(t);
  }

  const markdown = formatRunTranscriptMarkdown(traces);
  const outPath = args.out
    ? path.resolve(args.out)
    : inputPath.replace(/\.json$/i, ".md");
  fs.writeFileSync(outPath, markdown, "utf8");

  console.log(
    JSON.stringify(
      {
        status: "VALIDATED",
        runsValidated: traces.length,
        humanInterventions: 0,
        trajectories: traces.map((t) => ({
          scenarioId: t.meta.scenarioId,
          trajectory: t.iterations.map((i) => i.evaluation.score),
          finalScore: t.iterations[t.iterations.length - 1].evaluation.score,
        })),
        transcriptPath: outPath,
      },
      null,
      2
    )
  );
}

try {
  main();
} catch (err) {
  console.error("[record_run Error]", err.message || err);
  process.exitCode = 1;
}
