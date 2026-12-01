/* global console, process */
/**
 * Executable Skill Helper — Deterministic GDD Contract & Style Guide Auditor
 * Called by Antigravity during Step 3 of the `peewee-style-guide-agent` skill.
 *
 * Usage:
 *   node .agents/skills/peewee-style-guide-agent/scripts/audit_draft.js --file=draft.json --type=CAMPAIGN_BRIEF
 *   node .agents/skills/peewee-style-guide-agent/scripts/audit_draft.js --text="..." --type=COACH_VOICE_PACK
 */

import fs from "node:fs";
import path from "node:path";
import { evaluateArtifactDeterministic } from "../../../../assignment_06_style_guide_agent/styleGuideRules.js";

function parseArgs(argv) {
  const args = { file: null, text: null, type: "CAMPAIGN_BRIEF" };
  for (const raw of argv) {
    if (!raw.startsWith("--")) continue;
    const eq = raw.indexOf("=");
    const key = eq === -1 ? raw.slice(2) : raw.slice(2, eq);
    const val = eq === -1 ? "true" : raw.slice(eq + 1);
    if (key === "file") args.file = val;
    else if (key === "text") args.text = val;
    else if (key === "type") args.type = val;
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  let artifact = null;

  if (args.file) {
    const resolved = path.resolve(args.file);
    const content = fs.readFileSync(resolved, "utf8");
    try {
      artifact = JSON.parse(content);
    } catch {
      artifact = content;
    }
  } else if (args.text !== null) {
    try {
      artifact = JSON.parse(args.text);
    } catch {
      artifact = args.text;
    }
  } else {
    throw new Error("Provide either --file=<path> or --text=<content>.");
  }

  const evaluation = evaluateArtifactDeterministic(artifact, args.type);
  console.log(JSON.stringify(evaluation, null, 2));
}

try {
  main();
} catch (err) {
  console.error("[audit_draft Error]", err.message || err);
  process.exitCode = 1;
}
