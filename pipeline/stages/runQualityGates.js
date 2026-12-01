/**
 * Pipeline Stage 5 — Automated 5-Gate Verification, Production Build & Itch.io ZIP Packager
 * Runs all 5 mandatory AGENTS.md merge gates and builds a deploy-ready Itch.io HTML5 ZIP archive.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

function resolveNodeBin() {
  const candidates = [
    process.execPath,
    "C:\\Program Files\\nodejs\\node.exe",
    "/usr/local/bin/node",
    "/usr/bin/node",
  ];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return "node";
}

function runSubprocess(label, command, args, cwd, envExtra = {}) {
  const t0 = performance.now();
  const res = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...envExtra },
    shell: false,
    maxBuffer: 10 * 1024 * 1024,
  });
  const elapsedMs = Math.round(performance.now() - t0);
  const combined = `${res.stdout || ""}\n${res.stderr || ""}`.trim();
  const tailLines = combined
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(-5);

  return {
    label,
    exitCode: res.status ?? 1,
    passed: res.status === 0,
    elapsedMs,
    tailLines,
    error: res.error ? res.error.message : null,
  };
}

export function packageItchZip(rootDir) {
  const distDir = path.join(rootDir, "dist");
  const itchDir = path.join(rootDir, "dist-itch");
  fs.mkdirSync(itchDir, { recursive: true });
  const zipPath = path.join(itchDir, "peewee-soccer-stars-itch.zip");
  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);

  const topEntries = fs.readdirSync(distDir);
  if (!topEntries.includes("index.html")) {
    throw new Error(`dist/ is missing index.html; run npm run build first.`);
  }

  const t0 = performance.now();
  if (process.platform === "win32") {
    // Audit #11 B1: Use Windows bsdtar (-a auto-selects .zip) instead of PS 5.1 Compress-Archive
    // so all ZIP entry paths use POSIX forward slashes ('assets/...') required by itch.io's HTML5 unzipper.
    const res = spawnSync("tar", ["-a", "-c", "-f", zipPath, "-C", distDir, ...topEntries], {
      cwd: rootDir,
      encoding: "utf8",
    });
    if (res.status !== 0 || !fs.existsSync(zipPath)) {
      throw new Error(`Failed to package Itch.io ZIP via tar: ${res.stderr || res.stdout}`);
    }
  } else {
    const res = spawnSync("zip", ["-r", zipPath, ...topEntries], {
      cwd: distDir,
      encoding: "utf8",
    });
    if (res.status !== 0 || !fs.existsSync(zipPath)) {
      throw new Error(`Failed to package Itch.io ZIP: ${res.stderr || res.stdout}`);
    }
  }

  // Verify ZIP entries: zero backslashes, root index.html, and every ./assets/... ref in index.html present
  const listRes = spawnSync("tar", ["-t", "-f", zipPath], { cwd: rootDir, encoding: "utf8" });
  if (listRes.status !== 0) {
    throw new Error(`Failed to verify Itch.io ZIP entries: ${listRes.stderr || listRes.stdout}`);
  }
  const zipEntries = listRes.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const badSlashes = zipEntries.filter((e) => e.includes("\\"));
  if (badSlashes.length > 0) {
    throw new Error(`Itch.io ZIP contains Windows backslash paths: ${badSlashes.join(", ")}`);
  }
  const entrySet = new Set(zipEntries);
  if (!entrySet.has("index.html")) {
    throw new Error(`Itch.io ZIP missing root index.html (entries: ${zipEntries.join(", ")})`);
  }
  const indexHtml = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
  const assetRefs = [...indexHtml.matchAll(/(?:src|href)="\.\/([^"]+)"/g)].map((m) => m[1]);
  for (const ref of assetRefs) {
    if (!entrySet.has(ref)) {
      throw new Error(`Itch.io ZIP missing asset referenced by index.html: ${ref}`);
    }
  }

  const buf = fs.readFileSync(zipPath);
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 16);
  return {
    file: "dist-itch/peewee-soccer-stars-itch.zip",
    bytes: buf.length,
    entries: zipEntries,
    sha256,
    elapsedMs: Math.round(performance.now() - t0),
  };
}

export function runQualityGatesStage({ rootDir, skipGates = false, log = console.log }) {
  const stageStart = performance.now();
  const nodeBin = resolveNodeBin();
  const nodeDir = path.dirname(nodeBin);
  const pathEnv = process.env.PATH ? `${nodeDir}${path.delimiter}${process.env.PATH}` : nodeDir;

  if (skipGates) {
    log(`[Stage 5/5] Quality Gates SKIPPED (--skip-gates)`);
    return {
      stage: "QUALITY_GATES_AND_PACKAGE",
      skipped: true,
      elapsedMs: 0,
      allPassed: true,
      gates: [],
      itchPackage: null,
    };
  }

  log(`[Stage 5/5] Automated 5-Gate Verification, Production Build & Itch.io Packaging`);

  const gateDefs = [
    {
      id: "lint",
      label: "Gate 1: ESLint Pure-Logic & Boundary Check",
      cmd: nodeBin,
      args: [path.join(rootDir, "node_modules", "eslint", "bin", "eslint.js"), "."],
    },
    {
      id: "test:unit",
      label: "Gate 2: Vitest Unit Matrix (26+ Spec Tests)",
      cmd: nodeBin,
      args: [path.join(rootDir, "node_modules", "vitest", "vitest.mjs"), "run"],
    },
    {
      id: "sim:headless",
      label: "Gate 3: 100-Turn Headless Soak & Balance Gate",
      cmd: nodeBin,
      args: [
        path.join(rootDir, "tests", "simRunner.js"),
        "--density=LOW,MEDIUM,HIGH",
        "--turns=100",
        "--seed=42",
      ],
    },
    {
      id: "build",
      label: "Gate 4: Vite Production WebGL Bundle",
      cmd: nodeBin,
      args: [path.join(rootDir, "node_modules", "vite", "bin", "vite.js"), "build"],
    },
    {
      id: "test:smoke",
      label: "Gate 5: Headless Chrome WebGL + Pipeline Asset Smoke Test",
      cmd: nodeBin,
      args: [path.join(rootDir, "tests", "browserSmoke.js")],
    },
  ];

  const gates = [];
  for (const g of gateDefs) {
    const res = runSubprocess(g.label, g.cmd, g.args, rootDir, { PATH: pathEnv });
    gates.push({ id: g.id, ...res });
    const statusIcon = res.passed ? "✓ PASS" : "✗ FAIL";
    log(`  ${statusIcon} | ${g.label} (${(res.elapsedMs / 1000).toFixed(2)}s)`);
    if (!res.passed) {
      throw new Error(
        `${g.label} failed (exit ${res.exitCode}):\n${res.tailLines.join("\n")}`
      );
    }
  }

  const itchPackage = packageItchZip(rootDir);
  log(
    `  ✓ PACK | ${itchPackage.file} | ${(itchPackage.bytes / 1024).toFixed(1)} KB | sha256:${itchPackage.sha256}`
  );

  return {
    stage: "QUALITY_GATES_AND_PACKAGE",
    skipped: false,
    elapsedMs: Math.round(performance.now() - stageStart),
    allPassed: gates.every((g) => g.passed),
    gates,
    itchPackage,
  };
}
