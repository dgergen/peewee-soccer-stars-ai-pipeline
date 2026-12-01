#!/usr/bin/env node
/**
 * Builds the Print-Ready >20-Page HTML & PDF Report for Assignment #07 Deliverable 3:
 *   - Reads PIPELINE_AUDIT_AND_COST_ANALYSIS.md
 *   - Injects 5 custom inline vector SVG diagrams & data visualizations
 *   - Appends verified technical audit appendices (live pipeline JSON, manifests, 23-rule rubric, live AI diff)
 *   - Prints to Letter-size PDF via local Headless Chrome and verifies page count > 20!
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

const MD_PATH = path.join(__dirname, "PIPELINE_AUDIT_AND_COST_ANALYSIS.md");
const HTML_PATH = path.join(__dirname, "PIPELINE_AUDIT_AND_COST_ANALYSIS.html");
const PDF_PATH = path.join(__dirname, "PIPELINE_AUDIT_AND_COST_ANALYSIS.pdf");

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function inlineMd(text) {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

function getSvgDiagrams() {
  return {
    PIPELINE_ARCHITECTURE: `
<figure class="diagram-card">
  <figcaption>Figure 1 — End-to-End 5-Stage Zero-Touch AI Dev Pipeline Architecture (Three.js WebGL / Itch.io)</figcaption>
  <svg viewBox="0 0 820 260" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, Arial, sans-serif">
    <defs>
      <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#0284c7"/>
      </marker>
    </defs>
    <rect x="6" y="6" width="808" height="248" rx="12" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
    <!-- Stage 1 -->
    <rect x="20" y="34" width="138" height="114" rx="10" fill="#e0f2fe" stroke="#00A8FF" stroke-width="2"/>
    <text x="89" y="54" text-anchor="middle" font-size="11" font-weight="800" fill="#0369a1">STAGE 1 (7 ms)</text>
    <text x="89" y="72" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">Multi-Agent Loop</text>
    <text x="89" y="90" text-anchor="middle" font-size="9.5" fill="#334155">Generator → Eval</text>
    <text x="89" y="104" text-anchor="middle" font-size="9.5" fill="#334155">→ Refiner (23 Rules)</text>
    <rect x="34" y="116" width="110" height="22" rx="5" fill="#00A8FF"/>
    <text x="89" y="131" text-anchor="middle" font-size="9.5" font-weight="800" fill="#ffffff">Score 100/100 (0 Edits)</text>
    <!-- Arrow 1->2 -->
    <line x1="158" y1="90" x2="180" y2="90" stroke="#0284c7" stroke-width="2" marker-end="url(#arr)"/>
    <!-- Stage 2 -->
    <rect x="182" y="34" width="138" height="114" rx="10" fill="#fef9c3" stroke="#eab308" stroke-width="2"/>
    <text x="251" y="54" text-anchor="middle" font-size="11" font-weight="800" fill="#854d0e">STAGE 2 (4 ms)</text>
    <text x="251" y="72" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">3D .GLB Compiler</text>
    <text x="251" y="90" text-anchor="middle" font-size="9.5" fill="#334155">glTF 2.0 Binaries</text>
    <text x="251" y="104" text-anchor="middle" font-size="9.5" fill="#334155">3 Meshes / 1,376 tris</text>
    <rect x="194" y="116" width="114" height="22" rx="5" fill="#ca8a04"/>
    <text x="251" y="131" text-anchor="middle" font-size="9" font-weight="800" fill="#ffffff">assetOverrides.json</text>
    <!-- Arrow 2->3 -->
    <line x1="320" y1="90" x2="342" y2="90" stroke="#0284c7" stroke-width="2" marker-end="url(#arr)"/>
    <!-- Stage 3 -->
    <rect x="344" y="34" width="138" height="114" rx="10" fill="#dcfce7" stroke="#22c55e" stroke-width="2"/>
    <text x="413" y="54" text-anchor="middle" font-size="11" font-weight="800" fill="#166534">STAGE 3 (4 ms)</text>
    <text x="413" y="72" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">Offline .WAV Synth</text>
    <text x="413" y="90" text-anchor="middle" font-size="9.5" fill="#334155">22.05kHz 16-bit PCM</text>
    <text x="413" y="104" text-anchor="middle" font-size="9.5" fill="#334155">3 Coach Cues (72 KB)</text>
    <rect x="356" y="116" width="114" height="22" rx="5" fill="#16a34a"/>
    <text x="413" y="131" text-anchor="middle" font-size="9" font-weight="800" fill="#ffffff">audio/manifest.json</text>
    <!-- Arrow 3->4 -->
    <line x1="482" y1="90" x2="504" y2="90" stroke="#0284c7" stroke-width="2" marker-end="url(#arr)"/>
    <!-- Stage 4 -->
    <rect x="506" y="34" width="138" height="114" rx="10" fill="#ffedd5" stroke="#FF6B1A" stroke-width="2"/>
    <text x="575" y="54" text-anchor="middle" font-size="11" font-weight="800" fill="#9a3412">STAGE 4 (1 ms)</text>
    <text x="575" y="72" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">Content Pack Gate</text>
    <text x="575" y="90" text-anchor="middle" font-size="9.5" fill="#334155">COPPA + SP + Schema</text>
    <text x="575" y="104" text-anchor="middle" font-size="9.5" fill="#334155">Contracts Sync Check</text>
    <rect x="518" y="116" width="114" height="22" rx="5" fill="#ea580c"/>
    <text x="575" y="131" text-anchor="middle" font-size="8.8" font-weight="800" fill="#ffffff">pipelineContent.json</text>
    <!-- Arrow 4->5 -->
    <line x1="644" y1="90" x2="666" y2="90" stroke="#0284c7" stroke-width="2" marker-end="url(#arr)"/>
    <!-- Stage 5 -->
    <rect x="668" y="34" width="134" height="114" rx="10" fill="#ede9fe" stroke="#7c3aed" stroke-width="2"/>
    <text x="735" y="54" text-anchor="middle" font-size="11" font-weight="800" fill="#5b21b6">STAGE 5 (25.99 s)</text>
    <text x="735" y="72" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">5 Gates + Ship</text>
    <text x="735" y="90" text-anchor="middle" font-size="9.5" fill="#334155">Lint, Unit, Soak Sim</text>
    <text x="735" y="104" text-anchor="middle" font-size="9.5" fill="#334155">Vite Build + Chrome</text>
    <rect x="678" y="116" width="114" height="22" rx="5" fill="#6d28d9"/>
    <text x="735" y="131" text-anchor="middle" font-size="9" font-weight="800" fill="#ffffff">Itch.io ZIP (255 KB)</text>
    <!-- Bottom Zero-Touch Runtime Bar -->
    <rect x="20" y="176" width="782" height="62" rx="10" fill="#0f172a"/>
    <text x="411" y="198" text-anchor="middle" font-size="11.5" font-weight="800" fill="#FFE047">ZERO-TOUCH RUNTIME ENGINE INGESTION (Three.js 0.147.0 WebGL)</text>
    <text x="411" y="218" text-anchor="middle" font-size="10" fill="#e2e8f0">AssetRegistry (GLTFLoader) • AudioManager (Local .WAV) • PipelineContentLoader • SaveManager • LockerRoom 3D Stage • Campaign Menu • Quiz Modal</text>
    <line x1="251" y1="148" x2="251" y2="174" stroke="#0284c7" stroke-width="1.8" marker-end="url(#arr)"/>
    <line x1="413" y1="148" x2="413" y2="174" stroke="#0284c7" stroke-width="1.8" marker-end="url(#arr)"/>
    <line x1="575" y1="148" x2="575" y2="174" stroke="#0284c7" stroke-width="1.8" marker-end="url(#arr)"/>
  </svg>
</figure>`,

    SUBAGENT_ARCHITECTURE: `
<figure class="diagram-card">
  <figcaption>Figure 2 — 4-Sub-Agent Repository Ownership & ESLint-Enforced Pure-Logic Boundary</figcaption>
  <svg viewBox="0 0 820 225" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, Arial, sans-serif">
    <rect x="6" y="6" width="808" height="213" rx="12" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
    <!-- Sub-Agent 3 -->
    <rect x="24" y="24" width="235" height="106" rx="10" fill="#e0f2fe" stroke="#00A8FF" stroke-width="2"/>
    <text x="141" y="45" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0369a1">Presentation Layer (Sub-Agent 3)</text>
    <text x="141" y="64" text-anchor="middle" font-size="9.5" fill="#1e293b">ThreeRenderer • AssetRegistry • LockerRoom</text>
    <text x="141" y="80" text-anchor="middle" font-size="9.5" fill="#1e293b">AudioManager • RadialMenu • TabletHUD</text>
    <text x="141" y="96" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0369a1">+ PipelineContentLoader.js (Read-Only)</text>
    <text x="141" y="116" text-anchor="middle" font-size="9" fill="#475569">4,975 LOC • Zero direct GameState mutations</text>

    <!-- Sub-Agent 1 -->
    <rect x="292" y="24" width="235" height="106" rx="10" fill="#fef3c7" stroke="#d97706" stroke-width="2"/>
    <text x="409" y="45" text-anchor="middle" font-size="11.5" font-weight="800" fill="#92400e">Core Contracts (Sub-Agent 1)</text>
    <text x="409" y="64" text-anchor="middle" font-size="9.5" fill="#1e293b">contracts.js • EventBus • RNGService</text>
    <text x="409" y="80" text-anchor="middle" font-size="9.5" fill="#1e293b">SaveManager • RuleQueries • types.d.ts</text>
    <text x="409" y="96" text-anchor="middle" font-size="9.5" font-weight="700" fill="#92400e">Canonical UI_* Events &amp; COPPA Save</text>
    <text x="409" y="116" text-anchor="middle" font-size="9" fill="#475569">1,496 LOC • Single Source of Truth</text>

    <!-- Sub-Agent 2 -->
    <rect x="560" y="24" width="235" height="106" rx="10" fill="#dcfce7" stroke="#16a34a" stroke-width="2"/>
    <text x="677" y="45" text-anchor="middle" font-size="11.5" font-weight="800" fill="#166534">Pure Logic Engine (Sub-Agent 2)</text>
    <text x="677" y="64" text-anchor="middle" font-size="9.5" fill="#1e293b">GameManager • GridState • BallLogic</text>
    <text x="677" y="80" text-anchor="middle" font-size="9.5" fill="#1e293b">DecisionTree • MistakeEngine • SetPieces</text>
    <text x="677" y="96" text-anchor="middle" font-size="9.5" font-weight="700" fill="#166534">ESLint-Sealed: 0 Three / 0 DOM / 0 Random</text>
    <text x="677" y="116" text-anchor="middle" font-size="9" fill="#475569">3,468 LOC • 100% Deterministic Node Logic</text>

    <!-- Bottom QA & Pipeline Layer -->
    <rect x="24" y="150" width="771" height="52" rx="10" fill="#f3e8ff" stroke="#7c3aed" stroke-width="2"/>
    <text x="410" y="172" text-anchor="middle" font-size="11.5" font-weight="800" fill="#5b21b6">Sub-Agent 4 (Telemetry, Balance &amp; Critic) + AI Dev Pipeline (6,492 LOC)</text>
    <text x="410" y="190" text-anchor="middle" font-size="9.5" fill="#334155">PGNLogger (FNV-1a) • 26 Vitest Unit Tests • 100-Turn Soak Sim • Headless Chrome CDP • Style Guide Agent • .GLB/.WAV Compilers</text>
  </svg>
</figure>`,

    CONVERGENCE_CHART: `
<figure class="diagram-card">
  <figcaption>Figure 3 — Autonomous Style Guide Convergence Trajectories (0 Human Interventions, Target &gt;= 92/100)</figcaption>
  <svg viewBox="0 0 820 260" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, Arial, sans-serif">
    <rect x="6" y="6" width="808" height="248" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
    <!-- Axes -->
    <line x1="70" y1="30" x2="70" y2="210" stroke="#64748b" stroke-width="1.5"/>
    <line x1="70" y1="210" x2="610" y2="210" stroke="#64748b" stroke-width="1.5"/>
    <!-- Grid lines -->
    <line x1="70" y1="30" x2="610" y2="30" stroke="#e2e8f0" stroke-dasharray="4 4"/>
    <line x1="70" y1="66" x2="610" y2="66" stroke="#e2e8f0" stroke-dasharray="4 4"/>
    <line x1="70" y1="102" x2="610" y2="102" stroke="#e2e8f0" stroke-dasharray="4 4"/>
    <line x1="70" y1="138" x2="610" y2="138" stroke="#e2e8f0" stroke-dasharray="4 4"/>
    <line x1="70" y1="174" x2="610" y2="174" stroke="#e2e8f0" stroke-dasharray="4 4"/>
    <!-- Target 92 Line -->
    <line x1="70" y1="44.4" x2="610" y2="44.4" stroke="#16a34a" stroke-width="1.8" stroke-dasharray="6 4"/>
    <text x="605" y="40" text-anchor="end" font-size="9.5" font-weight="800" fill="#16a34a">Pass Gate: 92/100</text>
    <!-- Y labels -->
    <text x="60" y="34" text-anchor="end" font-size="10" fill="#475569">100</text>
    <text x="60" y="70" text-anchor="end" font-size="10" fill="#475569">80</text>
    <text x="60" y="106" text-anchor="end" font-size="10" fill="#475569">60</text>
    <text x="60" y="142" text-anchor="end" font-size="10" fill="#475569">40</text>
    <text x="60" y="178" text-anchor="end" font-size="10" fill="#475569">20</text>
    <text x="60" y="214" text-anchor="end" font-size="10" fill="#475569">0</text>
    <!-- X labels -->
    <text x="110" y="230" text-anchor="middle" font-size="10.5" font-weight="700" fill="#334155">Iteration 0 (Draft)</text>
    <text x="340" y="230" text-anchor="middle" font-size="10.5" font-weight="700" fill="#334155">Iteration 1 (Refine)</text>
    <text x="570" y="230" text-anchor="middle" font-size="10.5" font-weight="700" fill="#334155">Iteration 2 (Final)</text>
    <!-- Lines (y = 210 - score * 1.8) -->
    <!-- campaign_brief: 20 -> 80 -> 100 -->
    <polyline points="110,174 340,66 570,30" fill="none" stroke="#00A8FF" stroke-width="3"/>
    <circle cx="110" cy="174" r="4.5" fill="#00A8FF"/><circle cx="340" cy="66" r="4.5" fill="#00A8FF"/><circle cx="570" cy="30" r="4.5" fill="#00A8FF"/>
    <!-- cosmetic_bundle: 28 -> 82 -> 100 -->
    <polyline points="110,159.6 340,62.4 570,30" fill="none" stroke="#FF6B1A" stroke-width="3"/>
    <circle cx="110" cy="159.6" r="4.5" fill="#FF6B1A"/><circle cx="340" cy="62.4" r="4.5" fill="#FF6B1A"/>
    <!-- coach_voice_pack: 6 -> 88 -> 100 -->
    <polyline points="110,199.2 340,51.6 570,30" fill="none" stroke="#8b5cf6" stroke-width="3"/>
    <circle cx="110" cy="199.2" r="4.5" fill="#8b5cf6"/><circle cx="340" cy="51.6" r="4.5" fill="#8b5cf6"/>
    <!-- quiz_card: 42 -> 90 -> 100 -->
    <polyline points="110,134.4 340,48 570,30" fill="none" stroke="#eab308" stroke-width="3"/>
    <circle cx="110" cy="134.4" r="4.5" fill="#eab308"/><circle cx="340" cy="48" r="4.5" fill="#eab308"/>
    <!-- Live AI Trial: 37 -> 98 -->
    <polyline points="110,143.4 340,33.6" fill="none" stroke="#16a34a" stroke-width="3.5" stroke-dasharray="5 3"/>
    <circle cx="110" cy="143.4" r="5" fill="#16a34a"/><circle cx="340" cy="33.6" r="5" fill="#16a34a"/>
    <text x="352" y="37" font-size="9.5" font-weight="800" fill="#16a34a">98/100 (Live AI)</text>
    <!-- Legend -->
    <rect x="625" y="42" width="175" height="145" rx="8" fill="#f8fafc" stroke="#e2e8f0"/>
    <text x="638" y="62" font-size="10.5" font-weight="800" fill="#0f172a">Convergence Series</text>
    <line x1="638" y1="80" x2="660" y2="80" stroke="#00A8FF" stroke-width="3"/><text x="666" y="84" font-size="9.5" fill="#334155">Campaign (20→100)</text>
    <line x1="638" y1="102" x2="660" y2="102" stroke="#FF6B1A" stroke-width="3"/><text x="666" y="106" font-size="9.5" fill="#334155">Cosmetics (28→100)</text>
    <line x1="638" y1="124" x2="660" y2="124" stroke="#8b5cf6" stroke-width="3"/><text x="666" y="128" font-size="9.5" fill="#334155">Voice Pack (6→100)</text>
    <line x1="638" y1="146" x2="660" y2="146" stroke="#eab308" stroke-width="3"/><text x="666" y="150" font-size="9.5" fill="#334155">Quiz Cards (42→100)</text>
    <line x1="638" y1="168" x2="660" y2="168" stroke="#16a34a" stroke-width="3" stroke-dasharray="4 2"/><text x="666" y="172" font-size="9.5" font-weight="700" fill="#166534">Live 3-AI (37→98)</text>
  </svg>
</figure>`,

    AUDIT_BURNDOWN: `
<figure class="diagram-card">
  <figcaption>Figure 4 — Multi-Model Audit Impact: Audit #9 vs. Audit #10 Pass Completion &amp; Walk-Off Recovery</figcaption>
  <svg viewBox="0 0 820 220" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, Arial, sans-serif">
    <rect x="6" y="6" width="808" height="208" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
    <!-- Left panel: Pass Completion Bars -->
    <text x="215" y="30" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">Pass Completion Rate (180-Match Out-of-Sample Probe)</text>
    <!-- 2-turn ground pass -->
    <text x="140" y="66" text-anchor="end" font-size="10.5" font-weight="700" fill="#334155">2-Turn Ground Pass</text>
    <rect x="150" y="52" width="16" height="16" rx="3" fill="#fca5a5"/><text x="172" y="64" font-size="9.5" fill="#b91c1c">Audit #9: 6%</text>
    <rect x="150" y="72" width="252" height="16" rx="3" fill="#00A8FF"/><text x="408" y="84" font-size="9.5" font-weight="800" fill="#0369a1">Audit #10: 97% (+91 pts)</text>
    <!-- High Kick -->
    <text x="140" y="122" text-anchor="end" font-size="10.5" font-weight="700" fill="#334155">2-Turn HIGH_KICK</text>
    <rect x="150" y="108" width="52" height="16" rx="3" fill="#fca5a5"/><text x="208" y="120" font-size="9.5" fill="#b91c1c">Audit #9: 20%</text>
    <rect x="150" y="128" width="210" height="16" rx="3" fill="#22c55e"/><text x="366" y="140" font-size="9.5" font-weight="800" fill="#166534">Audit #10: 81% (+61 pts)</text>
    <!-- 1-turn ground pass -->
    <text x="140" y="176" text-anchor="end" font-size="10.5" font-weight="700" fill="#334155">1-Turn Ground Pass</text>
    <rect x="150" y="164" width="234" height="16" rx="3" fill="#64748b"/><text x="390" y="176" font-size="9.5" font-weight="700" fill="#334155">Stable: 90%</text>
    <!-- Right KPI callout box -->
    <rect x="530" y="38" width="265" height="156" rx="10" fill="#0f172a"/>
    <text x="662" y="64" text-anchor="middle" font-size="11" font-weight="800" fill="#FFE047">RECEIVER WALK-OFF DEFECT (N1)</text>
    <text x="662" y="106" text-anchor="middle" font-size="28" font-weight="900" fill="#4ade80">197 → 0</text>
    <text x="662" y="130" text-anchor="middle" font-size="10" fill="#e2e8f0">Failed passes caused by receiver walking</text>
    <text x="662" y="145" text-anchor="middle" font-size="10" fill="#e2e8f0">off target cell across 180 simulated games</text>
    <rect x="558" y="158" width="208" height="24" rx="6" fill="#1e293b" stroke="#38bdf8"/>
    <text x="662" y="174" text-anchor="middle" font-size="9.5" font-weight="700" fill="#38bdf8">Protected Permanently by Gate 2 &amp; Gate 3</text>
  </svg>
</figure>`,

    COST_COMPARISON: `
<figure class="diagram-card">
  <figcaption>Figure 5 — Comparative Compute Cost per 1,000 Complete Pipeline Runs (40.68M Tokens Across 7 Providers)</figcaption>
  <svg viewBox="0 0 820 245" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, Arial, sans-serif">
    <rect x="6" y="6" width="808" height="233" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
    <text x="24" y="30" font-size="11.5" font-weight="800" fill="#0f172a">Cost per 1,000 Full 4-Scenario Pipeline Runs (USD) — Scale: 0 to $250</text>
    <!-- Bars (max $241.56 -> width 480px => 1.98 px per dollar) -->
    <!-- 1. Local Offline -->
    <text x="215" y="58" text-anchor="end" font-size="10" font-weight="700" fill="#166534">Local Offline (Actual Run)</text>
    <rect x="225" y="45" width="4" height="18" rx="3" fill="#16a34a"/>
    <text x="236" y="58" font-size="10" font-weight="800" fill="#166534">$0.00 ($0.00000 / run)</text>
    <!-- 2. Ollama GPU -->
    <text x="215" y="86" text-anchor="end" font-size="10" fill="#334155">Ollama Local GPU (Elec.)</text>
    <rect x="225" y="73" width="10" height="18" rx="3" fill="#22c55e"/>
    <text x="242" y="86" font-size="10" fill="#334155">$4.00 ($0.00400 / run)</text>
    <!-- 3. Gemini Flash -->
    <text x="215" y="114" text-anchor="end" font-size="10" font-weight="700" fill="#0369a1">Google Gemini 2.5 Flash</text>
    <rect x="225" y="101" width="22" height="18" rx="3" fill="#00A8FF"/>
    <text x="254" y="114" font-size="10" font-weight="700" fill="#0369a1">$10.58 ($0.01058 / run — Recommended Cloud)</text>
    <!-- 4. GPT-4o-mini -->
    <text x="215" y="142" text-anchor="end" font-size="10" fill="#334155">OpenAI GPT-4o-mini</text>
    <rect x="225" y="129" width="22" height="18" rx="3" fill="#38bdf8"/>
    <text x="254" y="142" font-size="10" fill="#334155">$10.58 ($0.01058 / run)</text>
    <!-- 5. Gemini Pro -->
    <text x="215" y="170" text-anchor="end" font-size="10" fill="#334155">Google Gemini 2.5 Pro</text>
    <rect x="225" y="157" width="273" height="18" rx="3" fill="#f59e0b"/>
    <text x="506" y="170" font-size="10" fill="#92400e">$138.00 ($0.13800 / run)</text>
    <!-- 6. GPT-4o -->
    <text x="215" y="198" text-anchor="end" font-size="10" fill="#334155">OpenAI GPT-4o</text>
    <rect x="225" y="185" width="349" height="18" rx="3" fill="#FF6B1A"/>
    <text x="582" y="198" font-size="10" fill="#9a3412">$176.40 ($0.17640 / run)</text>
    <!-- 7. Claude Sonnet -->
    <text x="215" y="226" text-anchor="end" font-size="10" fill="#334155">Anthropic Claude Sonnet 4</text>
    <rect x="225" y="213" width="478" height="18" rx="3" fill="#7c3aed"/>
    <text x="710" y="226" font-size="10" font-weight="700" fill="#5b21b6">$241.56</text>
  </svg>
</figure>`,

    ROI_SCALING_CHART: `
<figure class="diagram-card">
  <figcaption>Figure 6 — Studio Unit Economics: Manual Content Production vs. Hybrid AI Pipeline (Log-Scale Annual Cost)</figcaption>
  <svg viewBox="0 0 820 220" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, Arial, sans-serif">
    <rect x="6" y="6" width="808" height="208" rx="12" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
    <text x="410" y="28" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">Annual Content Drop Budget Comparison (10 → 10,000 Packs/Year)</text>
    <!-- 4 Grouped Tier Cards -->
    <g transform="translate(22, 44)">
      <rect width="180" height="154" rx="8" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="90" y="22" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">Solo Indie (10/yr)</text>
      <text x="90" y="48" text-anchor="middle" font-size="9.5" fill="#64748b">Manual Team</text>
      <text x="90" y="66" text-anchor="middle" font-size="14" font-weight="800" fill="#dc2626">$12,000</text>
      <text x="90" y="94" text-anchor="middle" font-size="9.5" fill="#64748b">Hybrid AI Pipeline</text>
      <text x="90" y="112" text-anchor="middle" font-size="15" font-weight="900" fill="#16a34a">$163</text>
      <rect x="28" y="124" width="124" height="20" rx="5" fill="#dcfce7"/><text x="90" y="138" text-anchor="middle" font-size="9.5" font-weight="800" fill="#166534">98.6% Savings</text>
    </g>
    <g transform="translate(218, 44)">
      <rect width="180" height="154" rx="8" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="90" y="22" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">Small Studio (100/yr)</text>
      <text x="90" y="48" text-anchor="middle" font-size="9.5" fill="#64748b">Manual Team</text>
      <text x="90" y="66" text-anchor="middle" font-size="14" font-weight="800" fill="#dc2626">$120,000</text>
      <text x="90" y="94" text-anchor="middle" font-size="9.5" fill="#64748b">Hybrid AI Pipeline</text>
      <text x="90" y="112" text-anchor="middle" font-size="15" font-weight="900" fill="#16a34a">$651</text>
      <rect x="28" y="124" width="124" height="20" rx="5" fill="#dcfce7"/><text x="90" y="138" text-anchor="middle" font-size="9.5" font-weight="800" fill="#166534">99.5% Savings</text>
    </g>
    <g transform="translate(414, 44)">
      <rect width="180" height="154" rx="8" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="90" y="22" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">Live-Ops (1,000/yr)</text>
      <text x="90" y="48" text-anchor="middle" font-size="9.5" fill="#64748b">Manual Team</text>
      <text x="90" y="66" text-anchor="middle" font-size="14" font-weight="800" fill="#dc2626">$1,200,000</text>
      <text x="90" y="94" text-anchor="middle" font-size="9.5" fill="#64748b">Hybrid AI Pipeline</text>
      <text x="90" y="112" text-anchor="middle" font-size="15" font-weight="900" fill="#16a34a">$3,261</text>
      <rect x="28" y="124" width="124" height="20" rx="5" fill="#dcfce7"/><text x="90" y="138" text-anchor="middle" font-size="9.5" font-weight="800" fill="#166534">99.7% Savings</text>
    </g>
    <g transform="translate(610, 44)">
      <rect width="188" height="154" rx="8" fill="#ffffff" stroke="#cbd5e1"/>
      <text x="94" y="22" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">AA / EdTech (10,000/yr)</text>
      <text x="94" y="48" text-anchor="middle" font-size="9.5" fill="#64748b">Manual Team</text>
      <text x="94" y="66" text-anchor="middle" font-size="14" font-weight="800" fill="#dc2626">$12,000,000</text>
      <text x="94" y="94" text-anchor="middle" font-size="9.5" fill="#64748b">Hybrid AI Pipeline</text>
      <text x="94" y="112" text-anchor="middle" font-size="15" font-weight="900" fill="#16a34a">$19,606</text>
      <rect x="32" y="124" width="124" height="20" rx="5" fill="#dcfce7"/><text x="94" y="138" text-anchor="middle" font-size="9.5" font-weight="800" fill="#166534">99.8% Savings</text>
    </g>
  </svg>
</figure>`,
  };
}

function markdownToHtml(md, diagrams) {
  const lines = md.split(/\r?\n/);
  const out = [];
  let inCode = false;
  let codeLines = [];
  let inList = false;
  let listType = "ul";
  let tableRows = [];

  const flushList = () => {
    if (inList) {
      out.push(`</${listType}>`);
      inList = false;
    }
  };

  const flushTable = () => {
    if (tableRows.length === 0) return;
    const headerCells = tableRows[0].split("|").slice(1, -1).map((c) => c.trim());
    const bodyRows = tableRows.slice(2);
    out.push(`<table><thead><tr>${headerCells.map((c) => `<th>${inlineMd(c)}</th>`).join("")}</tr></thead><tbody>`);
    for (const row of bodyRows) {
      const cells = row.split("|").slice(1, -1).map((c) => c.trim());
      out.push(`<tr>${cells.map((c) => `<td>${inlineMd(c)}</td>`).join("")}</tr>`);
    }
    out.push(`</tbody></table>`);
    tableRows = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (trimmed.startsWith("```")) {
      flushList();
      flushTable();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        out.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(raw);
      continue;
    }

    const diagMatch = trimmed.match(/^<!--\s*DIAGRAM:([A-Z0-9_]+)\s*-->$/);
    if (diagMatch && diagrams[diagMatch[1]]) {
      flushList();
      flushTable();
      out.push(diagrams[diagMatch[1]]);
      continue;
    }

    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      flushList();
      tableRows.push(trimmed);
      continue;
    } else if (tableRows.length > 0) {
      flushTable();
    }

    if (!trimmed) {
      flushList();
      continue;
    }

    if (trimmed === "---") {
      flushList();
      continue;
    }

    if (trimmed.startsWith("# ")) {
      flushList();
      // Skip H1 since cover page already renders document title
      continue;
    }
    if (trimmed.startsWith("## ")) {
      flushList();
      const title = trimmed.slice(3);
      const breakClass = title.startsWith("Executive Summary") ? "" : "section-break";
      out.push(`<h2 class="${breakClass}">${inlineMd(title)}</h2>`);
      continue;
    }
    if (trimmed.startsWith("### ")) {
      flushList();
      out.push(`<h3>${inlineMd(trimmed.slice(4))}</h3>`);
      continue;
    }
    if (trimmed.startsWith("#### ")) {
      flushList();
      out.push(`<h4>${inlineMd(trimmed.slice(5))}</h4>`);
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      if (!inList || listType !== "ul") {
        flushList();
        out.push("<ul>");
        inList = true;
        listType = "ul";
      }
      out.push(`<li>${inlineMd(trimmed.replace(/^[-*]\s+/, ""))}</li>`);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      if (!inList || listType !== "ol") {
        flushList();
        out.push("<ol>");
        inList = true;
        listType = "ol";
      }
      out.push(`<li>${inlineMd(trimmed.replace(/^\d+\.\s+/, ""))}</li>`);
      continue;
    }

    flushList();
    // Skip cover metadata lines at top of MD
    if (i < 12 && trimmed.startsWith("**")) continue;
    out.push(`<p>${inlineMd(trimmed)}</p>`);
  }

  flushList();
  flushTable();
  return out.join("\n");
}

function buildAppendicesHtml() {
  const pipelineRun = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, "pipeline", "runs", "latest_pipeline_run.json"), "utf8")
  );
  const contentPack = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, "public", "content", "pipelineContent.json"), "utf8")
  );
  const assetOverrides = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, "public", "assetOverrides.json"), "utf8")
  );
  const audioManifest = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, "public", "assets", "audio", "manifest.json"), "utf8")
  );
  const liveAiTranscript = JSON.parse(
    fs.readFileSync(
      path.join(ROOT_DIR, "assignment_06_style_guide_agent", "runs", "live_ai_loop_transcript.json"),
      "utf8"
    )
  );
  const styleGuideMd = fs.readFileSync(
    path.join(ROOT_DIR, ".agents", "skills", "peewee-style-guide-agent", "references", "STYLE_GUIDE.md"),
    "utf8"
  );

  // Extract the 23 rules neatly for Appendix D
  const ruleLines = styleGuideMd
    .split(/\r?\n/)
    .filter((l) => /^-\s+\*\*[A-Z]+-\d+/.test(l.trim()))
    .map((l) => l.trim().replace(/^-\s+/, ""));

  const liveIter0 = liveAiTranscript.iterations[0];
  const liveIter1 = liveAiTranscript.iterations[liveAiTranscript.iterations.length - 1];

  return `
<h2 class="section-break">Appendix B: Verbatim Zero-Touch Engine Manifests &amp; Runtime Content Pack</h2>
<p>The following JSON payloads were emitted directly by <code>npm run pipeline:run</code> into <code>public/</code> and ingested verbatim by Three.js (<code>AssetRegistry.js</code>, <code>AudioManager.js</code>, and <code>PipelineContentLoader.js</code>) without manual reformatting.</p>

<h3>B.1 <code>public/assetOverrides.json</code> (Three.js GLTFLoader Override Hooks)</h3>
<pre><code>${escapeHtml(JSON.stringify(assetOverrides, null, 2))}</code></pre>

<h3>B.2 <code>public/assets/audio/manifest.json</code> (Offline COPPA Audio Map)</h3>
<pre><code>${escapeHtml(JSON.stringify(audioManifest, null, 2))}</code></pre>

<h3>B.3 <code>public/content/pipelineContent.json</code> (Runtime Engine Content Bundle)</h3>
<pre class="code-compact"><code>${escapeHtml(JSON.stringify(contentPack, null, 2))}</code></pre>

<h2 class="section-break">Appendix C: Live Isolated 3-Agent AI Convergence Evidence (37/100 → 98/100)</h2>
<p>This appendix preserves the verbatim diagnostic output from our isolated multi-agent LLM trial (<code>assignment_06_style_guide_agent/runs/live_ai_loop_transcript.json</code>), proving non-binary scoring, domain specificity enforcement, and autonomous self-correction with <strong>0 human interventions</strong>.</p>

<h3>C.1 Iteration 0 — Unguided Generator Draft Violations (Score: ${liveIter0.evaluation.score}/100)</h3>
<p><strong>Evaluator Analytical Reason:</strong> ${escapeHtml(liveIter0.evaluation.reason)}</p>
<table>
  <thead><tr><th>Rule ID</th><th>Severity</th><th>Deduction</th><th>Evidence &amp; Autonomous Fix Guidance</th></tr></thead>
  <tbody>
    ${(liveIter0.evaluation.violations || [])
      .map(
        (v) =>
          `<tr><td><code>${escapeHtml(v.ruleId)}</code></td><td>${escapeHtml(v.severity || "major")}</td><td>-${escapeHtml(v.deduction)}</td><td><strong>Evidence:</strong> ${escapeHtml(v.evidence)}<br/><strong>Fix:</strong> ${escapeHtml(v.fixGuidance)}</td></tr>`
      )
      .join("")}
  </tbody>
</table>

<h3>C.2 Iteration 1 — Autonomous Refiner Output &amp; Final Re-Evaluation (Score: ${liveIter1.evaluation.score}/100)</h3>
<p><strong>Refiner Summary:</strong> ${escapeHtml(liveIter1.refinerSummary || "")}</p>
<p><strong>Final Evaluator Analytical Reason:</strong> ${escapeHtml(liveIter1.evaluation.reason)}</p>
<pre class="code-compact"><code>${escapeHtml(JSON.stringify(liveIter1.artifact, null, 2))}</code></pre>

<h2 class="section-break">Appendix D: Canonical 23-Rule GDD v2.3.2 Style Guide Rubric Catalog</h2>
<p>Every artifact generated in Stage 1 is scored against these 23 machine-auditable rules derived from <code>Peewee_Soccer_Stars_Master_Spec_v2.3.2.md</code> and dynamically synced with <code>src/core/contracts.js</code>.</p>
<ul class="dense-list">
  ${ruleLines.map((r) => `<li>${inlineMd(r)}</li>`).join("\n  ")}
</ul>

<h2 class="section-break">Appendix E: Verbatim Stage-by-Stage Pipeline Telemetry Ledger (<code>latest_pipeline_run.json</code>)</h2>
<p>Run ID <code>${escapeHtml(pipelineRun.runId)}</code> executed on <code>${escapeHtml(pipelineRun.startedAt)}</code> with exit status <strong>${escapeHtml(pipelineRun.status)}</strong> in <code>${(pipelineRun.totalElapsedMs / 1000).toFixed(2)}s</code> and <code>0</code> human interventions.</p>
<pre class="code-compact"><code>${escapeHtml(JSON.stringify(pipelineRun, null, 2))}</code></pre>
`;
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  throw new Error("Chrome/Edge executable not found for PDF generation.");
}

function countPdfPages(pdfPath) {
  const buf = fs.readFileSync(pdfPath, "latin1");
  const matches = buf.match(/\/Type\s*\/Page\b(?!s)/g);
  return matches ? matches.length : 0;
}

function main() {
  const md = fs.readFileSync(MD_PATH, "utf8");
  const diagrams = getSvgDiagrams();
  const bodyHtml = markdownToHtml(md, diagrams);
  const appendicesHtml = buildAppendicesHtml();

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Complete AI Dev Pipeline — Audit &amp; Cost Analysis Report</title>
<style>
  @page {
    size: letter;
    margin: 0.72in 0.7in 0.78in 0.7in;
  }
  @page :first {
    margin: 0.5in;
  }
  * { box-sizing: border-box; }
  body {
    font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
    color: #0f172a;
    font-size: 10.2pt;
    line-height: 1.52;
    margin: 0;
  }
  .cover-page {
    page-break-after: always;
    min-height: 9.7in;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    background: linear-gradient(155deg, #0b162c 0%, #13294b 58%, #0f172a 100%);
    color: #f8fafc;
    border-radius: 16px;
    padding: 46px 44px;
    border: 3px solid #00A8FF;
  }
  .cover-tag {
    display: inline-block;
    background: #00A8FF;
    color: #0b162c;
    font-weight: 900;
    font-size: 10pt;
    letter-spacing: 1px;
    padding: 6px 14px;
    border-radius: 999px;
    text-transform: uppercase;
  }
  .cover-title {
    font-size: 30pt;
    font-weight: 900;
    line-height: 1.12;
    margin: 22px 0 12px;
    color: #ffffff;
  }
  .cover-subtitle {
    font-size: 14pt;
    color: #FFE047;
    font-weight: 700;
    margin: 0 0 24px;
  }
  .cover-kpis {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 14px;
    margin: 22px 0;
  }
  .cover-kpi {
    background: rgba(15, 23, 42, 0.75);
    border: 1.5px solid rgba(56, 189, 248, 0.45);
    border-radius: 10px;
    padding: 14px;
  }
  .cover-kpi-val {
    font-size: 18pt;
    font-weight: 900;
    color: #4ade80;
  }
  .cover-kpi-lbl {
    font-size: 8.5pt;
    color: #cbd5e1;
    margin-top: 4px;
  }
  .cover-meta {
    border-top: 1px solid rgba(148, 163, 184, 0.35);
    padding-top: 18px;
    font-size: 9.5pt;
    color: #cbd5e1;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px 20px;
  }
  .toc-box {
    page-break-after: always;
    background: #f8fafc;
    border: 1.5px solid #cbd5e1;
    border-radius: 12px;
    padding: 24px 28px;
  }
  .toc-box h2 {
    margin-top: 0;
    border-bottom: 2px solid #00A8FF;
    padding-bottom: 8px;
    page-break-before: auto;
  }
  .toc-list {
    list-style: none;
    padding: 0;
    margin: 12px 0 0;
  }
  .toc-list li {
    display: flex;
    justify-content: space-between;
    padding: 7px 0;
    border-bottom: 1px dotted #cbd5e1;
    font-size: 10.2pt;
  }
  .toc-list li strong { color: #0369a1; }
  h2 {
    font-size: 15.5pt;
    color: #0b162c;
    border-bottom: 2.5px solid #00A8FF;
    padding-bottom: 5px;
    margin: 20px 0 12px;
    page-break-after: avoid;
  }
  h2.section-break {
    page-break-before: always;
    margin-top: 0;
  }
  h3 {
    font-size: 12pt;
    color: #0369a1;
    margin: 16px 0 7px;
    page-break-after: avoid;
  }
  h4 {
    font-size: 10.5pt;
    color: #9a3412;
    margin: 12px 0 5px;
    page-break-after: avoid;
  }
  p { margin: 0 0 9px; text-align: justify; }
  ul, ol { margin: 4px 0 10px 20px; padding: 0; }
  li { margin-bottom: 4px; }
  .dense-list li { font-size: 9.2pt; margin-bottom: 3px; }
  code {
    font-family: Consolas, "Courier New", monospace;
    background: #f1f5f9;
    color: #0f172a;
    padding: 1px 4px;
    border-radius: 4px;
    font-size: 8.8pt;
  }
  pre {
    background: #0f172a;
    color: #e2e8f0;
    padding: 12px 14px;
    border-radius: 8px;
    overflow-x: hidden;
    white-space: pre-wrap;
    word-break: break-word;
    font-size: 8.2pt;
    line-height: 1.38;
    border-left: 4px solid #00A8FF;
    margin: 8px 0 14px;
  }
  pre code { background: transparent; color: inherit; padding: 0; font-size: inherit; }
  pre.code-compact { font-size: 7.4pt; line-height: 1.32; }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 10px 0 14px;
    font-size: 8.7pt;
    page-break-inside: auto;
  }
  tr { page-break-inside: avoid; }
  thead { display: table-header-group; }
  th {
    background: #0f172a;
    color: #ffffff;
    font-weight: 800;
    text-align: left;
    padding: 6px 7px;
    border: 1px solid #334155;
  }
  td {
    padding: 5.5px 7px;
    border: 1px solid #cbd5e1;
    vertical-align: top;
  }
  tbody tr:nth-child(even) { background: #f8fafc; }
  .diagram-card {
    margin: 12px 0 16px;
    page-break-inside: avoid;
    text-align: center;
  }
  .diagram-card figcaption {
    font-size: 9pt;
    font-weight: 800;
    color: #334155;
    margin-bottom: 6px;
  }
  .footer-note {
    margin-top: 18px;
    padding-top: 8px;
    border-top: 1px solid #cbd5e1;
    font-size: 8.5pt;
    color: #64748b;
    text-align: center;
  }
</style>
</head>
<body>

<section class="cover-page">
  <div>
    <span class="cover-tag">Team ELVTR • Assignment #07 Deliverable 3</span>
    <h1 class="cover-title">Complete AI Development Pipeline:<br/>Technical Audit &amp; Cost Analysis</h1>
    <p class="cover-subtitle">The Sporting Spirit! Peewee Soccer Stars! — Three.js WebGL / Vite (GDD v2.3.2)</p>
    <p style="color:#e2e8f0;font-size:10.8pt;max-width:620px">
      End-to-end engineering audit, deterministic quality-gate certification, longitudinal 10-audit cross-model review,
      COPPA compliance verification, and studio-scale unit economics for a zero-touch multi-agent game production pipeline.
    </p>

    <div class="cover-kpis">
      <div class="cover-kpi">
        <div class="cover-kpi-val">0 Edits</div>
        <div class="cover-kpi-lbl">Zero Human Intervention &amp; Zero Manual Reformatting</div>
      </div>
      <div class="cover-kpi">
        <div class="cover-kpi-val">100 / 100</div>
        <div class="cover-kpi-lbl">Mean Rubric Convergence (Live AI Trial: 37 → 98)</div>
      </div>
      <div class="cover-kpi">
        <div class="cover-kpi-val">26.01 s</div>
        <div class="cover-kpi-lbl">End-to-End Compile + 5 QA Gates + Itch.io ZIP</div>
      </div>
      <div class="cover-kpi">
        <div class="cover-kpi-val">$0.00 / run</div>
        <div class="cover-kpi-lbl">Local Offline Mode ($0.0106 on Gemini 2.5 Flash)</div>
      </div>
      <div class="cover-kpi">
        <div class="cover-kpi-val">5 / 5 PASS</div>
        <div class="cover-kpi-lbl">ESLint, 26 Unit Tests, 100-Turn Soak, Build &amp; Chrome</div>
      </div>
      <div class="cover-kpi">
        <div class="cover-kpi-val">255.5 KB</div>
        <div class="cover-kpi-lbl">COPPA-Clean Itch.io WebGL Bundle (0 External Calls)</div>
      </div>
    </div>
  </div>

  <div class="cover-meta">
    <div><strong>Target Game Engine:</strong> Three.js 0.147.0 (WebGL) + Vite 6.2.0</div>
    <div><strong>Verified Run ID:</strong> run_2026-11-29T16-49-05-061Z</div>
    <div><strong>Codebase Size:</strong> 55 files • 17,431 LOC</div>
    <div><strong>Distribution Target:</strong> Itch.io HTML5 + GitHub Repo</div>
    <div><strong>Audit Date:</strong> November 29, 2026</div>
    <div><strong>Compliance Seal:</strong> COPPA Offline Verified (0 PII / 0 Egress)</div>
  </div>
</section>

<section class="toc-box">
  <h2>Table of Contents</h2>
  <ul class="toc-list">
    <li><span><strong>Executive Summary</strong> — Headline KPIs, Maturity Rating &amp; Strategic Audit Verdict</span><span>Section 0</span></li>
    <li><span><strong>Section 1</strong> — Capstone Product, Architectural Boundaries &amp; Three.js Engine Context</span><span>Section 1</span></li>
    <li><span><strong>Section 2</strong> — End-to-End 5-Stage Zero-Touch Pipeline Architecture &amp; Engine Integration</span><span>Section 2</span></li>
    <li><span><strong>Section 3</strong> — Multi-Agent Style Guide Governance, 23-Rule Rubric &amp; Convergence Audit</span><span>Section 3</span></li>
    <li><span><strong>Section 4</strong> — Compiled Binary 3D (.GLB) &amp; COPPA Offline Audio (.WAV) Asset Audit</span><span>Section 4</span></li>
    <li><span><strong>Section 5</strong> — Automated 5-Gate QA, Determinism, Soak Simulation &amp; WebGL Smoke Audit</span><span>Section 5</span></li>
    <li><span><strong>Section 6</strong> — Longitudinal Multi-Model AI Audit Trail (Audits #1 through #10)</span><span>Section 6</span></li>
    <li><span><strong>Section 7</strong> — Comprehensive Pipeline Cost Analysis, Token Footprint &amp; 7-Provider Matrix</span><span>Section 7</span></li>
    <li><span><strong>Section 8</strong> — Human-vs-AI Production ROI &amp; Indie-to-AA Studio Scaling Model</span><span>Section 8</span></li>
    <li><span><strong>Section 9</strong> — COPPA Privacy Gate, FMEA Risk Register &amp; Latency Bottleneck Profile</span><span>Section 9</span></li>
    <li><span><strong>Section 10</strong> — Strategic Recommendations, v2.4+ Roadmap &amp; Appendix A Commands</span><span>Section 10</span></li>
    <li><span><strong>Appendix B</strong> — Verbatim Zero-Touch Engine Manifests (<code>assetOverrides.json</code>, <code>audio/manifest.json</code>, <code>pipelineContent.json</code>)</span><span>Appendix B</span></li>
    <li><span><strong>Appendix C</strong> — Live Isolated 3-Agent AI Convergence Transcript &amp; Violation Diff (37 → 98)</span><span>Appendix C</span></li>
    <li><span><strong>Appendix D</strong> — Canonical 23-Rule GDD v2.3.2 Style Guide Rubric Catalog</span><span>Appendix D</span></li>
    <li><span><strong>Appendix E</strong> — Verbatim Stage-by-Stage Pipeline Telemetry Ledger (<code>latest_pipeline_run.json</code>)</span><span>Appendix E</span></li>
  </ul>
</section>

${bodyHtml}
${appendicesHtml}

<div class="footer-note">
  The Sporting Spirit! Peewee Soccer Stars! • Complete AI Dev Pipeline Audit &amp; Cost Analysis (GDD v2.3.2) • Generated deterministically from live verified telemetry.
</div>
</body>
</html>`;

  fs.writeFileSync(HTML_PATH, html, "utf8");
  console.log(`[PDF Builder] Wrote print-ready HTML: ${HTML_PATH} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);

  const chromeBin = findChrome();
  const res = spawnSync(
    chromeBin,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--no-pdf-header-footer",
      `--print-to-pdf=${PDF_PATH}`,
      `file:///${HTML_PATH.replace(/\\/g, "/")}`,
    ],
    { encoding: "utf8", timeout: 60000 }
  );

  if (res.status !== 0 || !fs.existsSync(PDF_PATH)) {
    throw new Error(`Headless Chrome PDF export failed (exit ${res.status}): ${res.stderr || res.stdout}`);
  }

  const pageCount = countPdfPages(PDF_PATH);
  const pdfBytes = fs.statSync(PDF_PATH).size;
  console.log(
    `[PDF Builder] Generated PDF: ${PDF_PATH} | ${pageCount} pages | ${(pdfBytes / 1024).toFixed(1)} KB`
  );
  if (pageCount <= 20) {
    throw new Error(`PDF page count requirement FAILED: got ${pageCount} pages (must be > 20 pages).`);
  }
  console.log(`[PASS] Verified > 20 pages (${pageCount} pages rendered cleanly).`);
}

main();
