/* global console */
/**
 * Generates a self-contained, file://-compatible Interactive HTML Report (`viewer.html`)
 * embedding both the Live Multi-Agent LLM Transcript and the 4-Scenario CLI Run traces.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const liveTracePath = path.join(__dirname, "runs", "live_ai_loop_transcript.json");
const cliTracePath = path.join(__dirname, "runs", "latest_run.json");
const outHtmlPath = path.join(__dirname, "viewer.html");

const liveTrace = JSON.parse(fs.readFileSync(liveTracePath, "utf8"));
const cliTraces = JSON.parse(fs.readFileSync(cliTracePath, "utf8"));

const embeddedData = JSON.stringify({ liveTrace, cliTraces }).replace(/</g, "\\u003c");

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Assignment #06 — Style Guide Agent | Peewee Soccer Stars!</title>
  <style>
    :root {
      --blue: #00A8FF;
      --blue-soft: #7CE0FF;
      --orange: #FF6B1A;
      --yellow: #FFE047;
      --sky: #6ECBFF;
      --bg: #0b1322;
      --panel: #131f36;
      --panel-2: #192947;
      --border: #2a3e66;
      --text: #eef6ff;
      --muted: #9eb4d6;
      --good: #34d399;
      --warn: #fbbf24;
      --bad: #f87171;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      background: radial-gradient(circle at top right, #16294a 0%, var(--bg) 60%);
      color: var(--text);
      line-height: 1.5;
    }
    .wrap { max-width: 1180px; margin: 0 auto; padding: 28px 20px 64px; }
    .hero {
      background: linear-gradient(135deg, rgba(0,168,255,0.18), rgba(255,107,26,0.16));
      border: 2px solid var(--border);
      border-radius: 18px;
      padding: 24px 28px;
      margin-bottom: 24px;
    }
    .badge-row { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
    .badge {
      font-size: 12px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase;
      padding: 4px 10px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.18);
      background: rgba(11,19,34,0.6); color: var(--yellow);
    }
    .badge.blue { color: var(--blue-soft); border-color: rgba(0,168,255,0.45); }
    .badge.orange { color: #ffb36b; border-color: rgba(255,107,26,0.45); }
    .badge.green { color: var(--good); border-color: rgba(52,211,153,0.45); }
    h1 { margin: 4px 0 8px; font-size: 28px; }
    .subtitle { margin: 0; color: var(--muted); max-width: 820px; }
    .pipeline {
      display: flex; flex-wrap: wrap; align-items: center; gap: 10px;
      margin-top: 16px; padding-top: 14px; border-top: 1px solid rgba(255,255,255,0.1);
      font-size: 13px; font-weight: 600;
    }
    .node { background: var(--panel-2); border: 1px solid var(--border); padding: 6px 12px; border-radius: 10px; }
    .arrow { color: var(--yellow); font-weight: 900; }

    .tabs { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 18px; }
    .tab-btn {
      cursor: pointer; background: var(--panel); color: var(--text);
      border: 2px solid var(--border); border-radius: 12px; padding: 10px 15px;
      font-weight: 700; font-size: 13px; transition: all 0.15s ease;
    }
    .tab-btn:hover { border-color: var(--blue); }
    .tab-btn.active {
      background: linear-gradient(135deg, rgba(0,168,255,0.25), rgba(0,168,255,0.08));
      border-color: var(--blue); color: #fff;
    }
    .tab-btn.live { border-color: rgba(255,224,71,0.55); }
    .tab-btn.live.active { border-color: var(--yellow); background: rgba(255,224,71,0.16); }

    .card {
      background: var(--panel); border: 1px solid var(--border);
      border-radius: 16px; padding: 20px 22px; margin-bottom: 18px;
    }
    .summary-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px;
      margin-bottom: 18px;
    }
    .stat {
      background: var(--panel-2); border: 1px solid var(--border);
      border-radius: 12px; padding: 12px 14px;
    }
    .stat-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); }
    .stat-val { font-size: 22px; font-weight: 800; margin-top: 2px; }

    .iter-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    .iter-btn {
      cursor: pointer; background: var(--panel-2); color: var(--text);
      border: 1px solid var(--border); border-radius: 10px; padding: 8px 14px;
      font-weight: 700; font-size: 13px;
    }
    .iter-btn.active { border-color: var(--yellow); background: rgba(255,224,71,0.16); color: var(--yellow); }

    .dims { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; margin: 14px 0; }
    .dim-box { background: rgba(11,19,34,0.6); border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; }
    .dim-head { display: flex; justify-content: space-between; font-size: 12px; font-weight: 700; margin-bottom: 6px; }
    .bar-bg { height: 8px; border-radius: 99px; background: #223252; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 99px; transition: width 0.25s ease; }

    .reason-box {
      background: rgba(0,168,255,0.09); border-left: 4px solid var(--blue);
      padding: 12px 14px; border-radius: 8px; margin: 12px 0; font-size: 14px;
    }
    .refiner-box {
      background: rgba(52,211,153,0.1); border-left: 4px solid var(--good);
      padding: 12px 14px; border-radius: 8px; margin: 12px 0; font-size: 14px;
    }
    .violation-list { display: grid; gap: 8px; margin: 12px 0; }
    .violation {
      background: rgba(248,113,113,0.08); border: 1px solid rgba(248,113,113,0.35);
      border-radius: 10px; padding: 10px 12px; font-size: 13px;
    }
    .violation.MINOR { background: rgba(251,191,36,0.08); border-color: rgba(251,191,36,0.35); }
    .v-head { display: flex; justify-content: space-between; gap: 8px; font-weight: 700; margin-bottom: 4px; }
    .v-fix { color: var(--blue-soft); margin-top: 4px; }
    pre {
      background: #080e1a; border: 1px solid var(--border); border-radius: 12px;
      padding: 14px; overflow-x: auto; font-size: 12.5px; line-height: 1.45; color: #dbeafe;
    }

    textarea {
      width: 100%; min-height: 110px; background: #080e1a; color: var(--text);
      border: 1px solid var(--border); border-radius: 10px; padding: 12px;
      font-family: inherit; font-size: 14px; resize: vertical;
    }
    .btn-primary {
      cursor: pointer; margin-top: 10px; background: var(--blue); color: #051226;
      border: none; border-radius: 10px; padding: 10px 18px; font-weight: 800; font-size: 14px;
    }
    .btn-primary:hover { background: var(--blue-soft); }
    .score-pill { font-weight: 800; padding: 2px 8px; border-radius: 999px; font-size: 12px; }
    .score-good { background: rgba(52,211,153,0.2); color: var(--good); }
    .score-mid { background: rgba(251,191,36,0.2); color: var(--warn); }
    .score-bad { background: rgba(248,113,113,0.2); color: var(--bad); }
  </style>
</head>
<body>
  <div class="wrap">
    <section class="hero">
      <div class="badge-row">
        <span class="badge">Assignment #06 — Style Guide Agent</span>
        <span class="badge blue">Neon Blue #00A8FF · Mascot Castle</span>
        <span class="badge orange">Fiery Orange #FF6B1A · Scoreboard Blimp</span>
        <span class="badge green">0 Human Interventions · Non-Binary 0–100 Rubric</span>
      </div>
      <h1>⚽ The Sporting Spirit! Peewee Soccer Stars! — Style Guide Agent</h1>
      <p class="subtitle">
        Automated self-correcting <strong>Generator → Evaluator → Refiner</strong> loop enforcing the 23 canonical aesthetic,
        Toybox Knights &amp; Rogues silhouette, U8 soccer rules, Ages 6–9 Coach tone, and COPPA privacy constraints pulled directly from
        <code>Peewee_Soccer_Stars_Master_Spec_v2.3.2.md</code> &amp; <code>src/core/contracts.js</code>.
      </p>
      <div class="pipeline">
        <span class="node">1. Generator (Draft v0)</span>
        <span class="arrow">→</span>
        <span class="node">2. Evaluator (0–100 Score + Violations + Reason)</span>
        <span class="arrow">→</span>
        <span class="node">3. Refiner (Autonomous Repair)</span>
        <span class="arrow">→</span>
        <span class="node">4. Re-Evaluate Until Score ≥ 92</span>
      </div>
    </section>

    <div id="scenario-tabs" class="tabs"></div>
    <section id="run-view" class="card"></section>

    <section class="card">
      <h2 style="margin-top:0">🧪 Live Browser Evaluator Sandbox (Try Breaking the Style Guide!)</h2>
      <p style="color:var(--muted); margin-top:4px; font-size:14px;">
        Paste any draft description, cosmetic, or Coach line below to run the non-binary 0–100 GDD Style Guide Evaluator right in your browser.
      </p>
      <textarea id="sandbox-input">A gritty rain-soaked match where red jerseys avoid offside and red cards! Tap INTERCEPT button and spend $4.99 IAP for +20% kick power on the online leaderboard!</textarea>
      <br />
      <button id="sandbox-run" class="btn-primary" type="button">Evaluate Draft (0–100 + Reason)</button>
      <div id="sandbox-output" style="margin-top:14px;"></div>
    </section>
  </div>

  <script>
    const DATA = ${embeddedData};
    const ALL_RUNS = [
      { key: "live", label: "✨ Live Multi-Agent AI Trial (37 → 98)", isLive: true, run: DATA.liveTrace },
      ...DATA.cliTraces.map((r) => ({
        key: r.meta.scenarioId,
        label: \`\${r.meta.scenarioId} (\${r.summary.scoreTrajectory.join(" → ")})\`,
        isLive: false,
        run: r,
      })),
    ];

    const DIM_META = [
      ["visualAesthetic", "Visual & Toybox Toon"],
      ["characterWorldFidelity", "Silhouettes & Specificity"],
      ["u8RulesAccuracy", "U8 Rules & Pipeline"],
      ["toneErgonomics", "Ages 6–9 Tone & UX"],
      ["coppaScopeSafety", "COPPA & v1 Scope"],
    ];

    let activeRunKey = "live";
    let activeIterIdx = 0;

    function scoreClass(score) {
      if (score >= 92) return "score-good";
      if (score >= 65) return "score-mid";
      return "score-bad";
    }

    function barColor(val) {
      if (val >= 18) return "var(--good)";
      if (val >= 12) return "var(--warn)";
      return "var(--bad)";
    }

    function escapeHtml(s) {
      return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    function renderTabs() {
      const el = document.getElementById("scenario-tabs");
      el.innerHTML = ALL_RUNS.map(
        (item) => \`<button class="tab-btn \${item.isLive ? "live" : ""} \${item.key === activeRunKey ? "active" : ""}" data-key="\${item.key}">\${escapeHtml(item.label)}</button>\`
      ).join("");
      el.querySelectorAll("button").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeRunKey = btn.dataset.key;
          activeIterIdx = 0;
          renderTabs();
          renderActiveRun();
        });
      });
    }

    function renderActiveRun() {
      const entry = ALL_RUNS.find((x) => x.key === activeRunKey) || ALL_RUNS[0];
      const run = entry.run;
      const step = run.iterations[activeIterIdx] || run.iterations[0];
      const ev = step.evaluation;

      const dimsHtml = DIM_META.map(([k, label]) => {
        const val = ev.dimensionScores?.[k] ?? 0;
        const pct = Math.round((val / 20) * 100);
        return \`
          <div class="dim-box">
            <div class="dim-head"><span>\${label}</span><span>\${val} / 20</span></div>
            <div class="bar-bg"><div class="bar-fill" style="width:\${pct}%; background:\${barColor(val)}"></div></div>
          </div>\`;
      }).join("");

      const violationsHtml = ev.violations.length
        ? \`<div class="violation-list">\${ev.violations
            .map(
              (v) => \`
            <div class="violation \${escapeHtml(v.severity)}">
              <div class="v-head">
                <span><code>\${escapeHtml(v.ruleId)}</code> · \${escapeHtml(v.severity)}</span>
                <span>-\${v.deduction} pts</span>
              </div>
              <div><strong>Evidence:</strong> \${escapeHtml(v.evidence)}</div>
              <div class="v-fix"><strong>Fix Guidance:</strong> \${escapeHtml(v.fixGuidance)}</div>
            </div>\`
            )
            .join("")}</div>\`
        : \`<div class="refiner-box"><strong>✅ 0 Style Guide Violations Remaining!</strong> All 5 rubric dimensions meet canonical GDD v2.3.2 standards.</div>\`;

      const iterButtons = run.iterations
        .map(
          (it, idx) =>
            \`<button class="iter-btn \${idx === activeIterIdx ? "active" : ""}" data-idx="\${idx}">Iter \${it.iteration}: \${it.evaluation.score}/100\${idx > 0 ? \` (+\${it.deltaScore})\` : ""}</button>\`
        )
        .join("");

      document.getElementById("run-view").innerHTML = \`
        <h2 style="margin-top:0">\${escapeHtml(run.meta.scenarioTitle)}</h2>
        <div class="summary-grid">
          <div class="stat"><div class="stat-label">Score Trajectory</div><div class="stat-val" style="color:var(--yellow)">\${run.summary.scoreTrajectory.join(" → ")}</div></div>
          <div class="stat"><div class="stat-label">Total Score Gain</div><div class="stat-val" style="color:var(--good)">+\${run.summary.totalGain} pts</div></div>
          <div class="stat"><div class="stat-label">Human Interventions</div><div class="stat-val" style="color:var(--blue-soft)">\${run.meta.humanInterventions}</div></div>
          <div class="stat"><div class="stat-label">Violations Fixed</div><div class="stat-val">\${run.summary.initialViolationCount} → \${run.summary.finalViolationCount}</div></div>
        </div>

        <div class="iter-tabs">\${iterButtons}</div>

        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:8px;">
          <strong>Iteration \${step.iteration} — \${escapeHtml(step.stage)}</strong>
          <span class="score-pill \${scoreClass(ev.score)}">SCORE: \${ev.score} / 100</span>
        </div>

        <div class="dims">\${dimsHtml}</div>
        <div class="reason-box"><strong>Evaluator Reason:</strong> \${escapeHtml(ev.reason)}</div>
        \${step.refinerSummary ? \`<div class="refiner-box"><strong>Autonomous Refiner Actions:</strong> \${escapeHtml(step.refinerSummary)}</div>\` : ""}

        <h3>Flagged Violations (\${ev.violations.length})</h3>
        \${violationsHtml}

        <h3>Artifact JSON (Iteration \${step.iteration})</h3>
        <pre>\${escapeHtml(JSON.stringify(step.artifact, null, 2))}</pre>
      \`;

      document.querySelectorAll(".iter-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeIterIdx = Number(btn.dataset.idx);
          renderActiveRun();
        });
      });
    }

    // Lightweight in-browser GDD rule evaluator for live interactive testing
    function evaluateSandboxText(text) {
      const scores = { visualAesthetic: 20, characterWorldFidelity: 20, u8RulesAccuracy: 20, toneErgonomics: 20, coppaScopeSafety: 20 };
      const violations = [];
      const checkUnnegated = (re) => {
        const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
        for (const m of text.matchAll(g)) {
          const pre = text.slice(Math.max(0, (m.index || 0) - 34), m.index || 0).split(/[.!?;:\\n]/).pop() || "";
          if (!/\\b(no|zero|without|never|not)\\b/i.test(pre)) return m[0];
        }
        return null;
      };
      const add = (ruleId, dim, sev, ded, ev, fix) => {
        violations.push({ ruleId, dimension: dim, severity: sev, deduction: ded, evidence: ev, fixGuidance: fix });
        scores[dim] = Math.max(0, scores[dim] - ded);
      };
      let m;
      if ((m = checkUnnegated(/\\b(gritty|photorealis\\w*|rain-soaked|muddy|grimdark)\\b/i))) add("VIS-01", "visualAesthetic", "MAJOR", 8, m, "Use bright 3-step cel-shaded Toybox Toon (#6ECBFF sky).");
      if ((m = checkUnnegated(/\\b(red jerseys?|purple team|crimson|black and red)\\b/i))) add("VIS-02", "visualAesthetic", "MAJOR", 7, m, "Use Neon Blue (#00A8FF, Mascot Castle) vs Fiery Orange (#FF6B1A, Scoreboard Blimp).");
      if (!/(anchor man|heater shield|tiny pony|hooded rogue|build-?out line|spirit points|mascot castle|scoreboard blimp|peewee soccer stars|sporting spirit|toybox toon|#00a8ff|#ff6b1a)/i.test(text)) {
        add("CHAR-01", "characterWorldFidelity", "CRITICAL", 14, "No unmistakable Peewee Soccer Stars universe anchors found", "Anchor in Anchor Man Goalie, Heater-Shield Knights, Tiny Pony Midfielder, Hooded Rogues, Mascot Castle, Scoreboard Blimp, or Build-Out Line.");
      }
      if ((m = checkUnnegated(/\\b(offside\\w*|red card\\w*|yellow card\\w*|foul\\w*|free kick\\w*|penalty kick\\w*|golden goal)\\b/i))) add("RULE-02", "u8RulesAccuracy", "CRITICAL", 12, m, "Strictly forbidden in U8 v1; use KICKOFF, GOAL_KICK, CORNER_KICK, THROW_IN.");
      if ((m = checkUnnegated(/\\b(tap|click|press|button|wedge)\\s+["']?INTERCEPT["']?/i))) add("RULE-03", "u8RulesAccuracy", "MAJOR", 6, m, 'Always label INTERCEPT as "CLAIM" in player-facing UI.');
      if ((m = checkUnnegated(/\\+\\d+%?\\s*(kick power|speed|accuracy|stamina)/i))) add("CHAR-04", "characterWorldFidelity", "CRITICAL", 12, m, "Locker Room cosmetics must be 100% cosmetic-only (zero stat boosts).");
      if ((m = checkUnnegated(/\\b(pathetic|loser|stupid|terrible play|destroy the enemy)\\b/i))) add("TONE-01", "toneErgonomics", "CRITICAL", 12, m, "Use warm, encouraging Ages 6–9 Coach tone.");
      if ((m = checkUnnegated(/(\\$\\d+(\\.\\d{2})?|\\b(IAP|loot\\s*box\\w*|battle pass|premium gems?)\\b)/i))) add("COPPA-02", "coppaScopeSafety", "CRITICAL", 15, m, "Zero IAP/monetization; use only free earned Spirit Points (SP).");
      if ((m = checkUnnegated(/\\b(create an account|sign in|login|leaderboard\\w*|voice chat|online multiplayer)\\b/i))) add("COPPA-01", "coppaScopeSafety", "CRITICAL", 15, m, "Strictly offline single-player (sportingSpiritSave_v1 only).");

      const score = Object.values(scores).reduce((a, b) => a + b, 0);
      const reason = violations.length
        ? \`Scored \${score}/100 with \${violations.length} violation(s): \${violations.map((v) => \`\${v.ruleId} (-\${v.deduction})\`).join(", ")}.\`
        : \`Scored \${score}/100! Unmistakably aligned with The Sporting Spirit! Peewee Soccer Stars! GDD v2.3.2.\`;
      return { score, dimensionScores: scores, violations, reason };
    }

    function runSandbox() {
      const text = document.getElementById("sandbox-input").value;
      const ev = evaluateSandboxText(text);
      document.getElementById("sandbox-output").innerHTML = \`
        <div style="margin-bottom:8px"><span class="score-pill \${scoreClass(ev.score)}">SANDBOX SCORE: \${ev.score} / 100</span></div>
        <div class="reason-box"><strong>Reason:</strong> \${escapeHtml(ev.reason)}</div>
        \${ev.violations.length ? \`<div class="violation-list">\${ev.violations.map((v) => \`<div class="violation \${v.severity}"><div class="v-head"><span><code>\${v.ruleId}</code> · \${v.severity}</span><span>-\${v.deduction} pts</span></div><div><strong>Evidence:</strong> \${escapeHtml(v.evidence)}</div><div class="v-fix"><strong>Fix:</strong> \${escapeHtml(v.fixGuidance)}</div></div>\`).join("")}</div>\` : ""}
      \`;
    }

    document.getElementById("sandbox-run").addEventListener("click", runSandbox);
    renderTabs();
    renderActiveRun();
    runSandbox();
  </script>
</body>
</html>
`;

fs.writeFileSync(outHtmlPath, html, "utf8");
console.log(`✅ Built self-contained interactive report: ${outHtmlPath}`);
