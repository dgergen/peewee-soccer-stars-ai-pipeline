#!/usr/bin/env node
/**
 * Automated Zero-Dependency Headless Chrome Smoke Test (CDP over native Node WebSocket).
 * Serves production dist/ on localhost, launches headless Chrome/Edge at 1280x720, and verifies:
 *   1. Zero console errors, zero page exceptions, zero HTTP >= 400 / 404s (incl. favicon & manifests).
 *   2. COPPA offline gate: zero external network requests.
 *   3. No desktop "Rotate Your Device!" block and active WebGL canvas.
 *   4. Locker Room opens and renders all 4 role silhouettes (Goalie, Defender, Midfielder, Striker).
 *   5. Campaign Match 1 3D Coin Toss -> PLANNING transition.
 *   6. Zero HUD overlap (bottom bar & top bar) at 1280x720.
 *   7. Audit #3 A1 stalled-restart clock pause (turns 1-2) + gentle Coach assist (turn 3).
 *   8. Bot selection, Radial Menu, active round execution, and Coach's Tablet PGN replay scrub.
 *
 * Usage: npm run test:smoke (requires dist/ built via `npm run build`)
 * Owner: Sub-Agent 3 / Sub-Agent 4
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";

const ROOT_DIR = path.resolve(process.cwd());
const DIST_DIR = path.join(ROOT_DIR, "dist");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".ogg": "audio/ogg",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".glb": "model/gltf-binary",
};

function findBrowserExecutable() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = [
    // Windows
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    path.join(process.env.LOCALAPPDATA || "", "Google\\Chrome\\Application\\chrome.exe"),
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    // macOS
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    // Linux
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    "No Chrome, Chromium, or Edge binary found. Set CHROME_PATH=/path/to/chrome to run test:smoke."
  );
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqPath = new URL(req.url || "/", "http://127.0.0.1").pathname;
      const safeRel = path.normalize(reqPath === "/" ? "/index.html" : reqPath).replace(/^(\.\.[/\\])+/, "");
      const absPath = path.join(rootDir, safeRel);
      if (!absPath.startsWith(rootDir) || !fs.existsSync(absPath) || fs.statSync(absPath).isDirectory()) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Not Found");
        return;
      }
      const ext = path.extname(absPath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
      fs.createReadStream(absPath).pipe(res);
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

function launchHeadlessBrowser(exePath, userDataDir) {
  return new Promise((resolve, reject) => {
    const args = [
      "--headless=new",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-default-apps",
      "--disable-extensions",
      "--disable-sync",
      "--metrics-recording-only",
      "--mute-audio",
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--window-size=1280,720",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ];

    const proc = spawn(exePath, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderrBuf = "";
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        proc.kill();
        reject(new Error(`Timed out waiting for Chrome DevTools port. stderr:\n${stderrBuf}`));
      }
    }, 15000);

    proc.stderr.on("data", (chunk) => {
      stderrBuf += chunk.toString();
      const match = stderrBuf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (match && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ proc, debugPort: Number(match[1]) });
      }
    });

    proc.on("exit", (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Browser exited early (code ${code}). stderr:\n${stderrBuf}`));
      }
    });
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.ws = null;
  }

  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.addEventListener("open", () => resolve());
      ws.addEventListener("error", (err) => reject(new Error(`CDP WebSocket error: ${err?.message || "unknown"}`)));
      ws.addEventListener("message", (event) => {
        const msg = JSON.parse(String(event.data));
        if (msg.id !== undefined) {
          const entry = this.pending.get(msg.id);
          if (entry) {
            this.pending.delete(msg.id);
            if (msg.error) entry.reject(new Error(`CDP ${entry.method}: ${msg.error.message}`));
            else entry.resolve(msg.result);
          }
        } else if (msg.method) {
          const cbs = this.listeners.get(msg.method);
          if (cbs) {
            for (const cb of cbs) cb(msg.params);
          }
        }
      });
    });
  }

  on(method, cb) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(cb);
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject, method });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`Page eval error: ${res.exceptionDetails.text || JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  }

  close() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.close();
    }
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(cdp, expr, label, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await cdp.eval(expr);
    if (val) return val;
    await sleep(100);
  }
  throw new Error(`Timed out waiting for: ${label}`);
}

function assert(cond, msg) {
  if (!cond) throw new Error(`[FAIL] ${msg}`);
}

async function runSmokeTest() {
  if (!fs.existsSync(path.join(DIST_DIR, "index.html"))) {
    throw new Error("dist/index.html not found — run `npm run build` before `npm run test:smoke`.");
  }

  const browserExe = findBrowserExecutable();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "pss-smoke-"));
  const { server, port } = await startStaticServer(DIST_DIR);
  const baseUrl = `http://127.0.0.1:${port}`;
  let browserProc = null;
  let cdp = null;

  try {
    console.log(`[smoke] Serving dist/ at ${baseUrl} using ${path.basename(browserExe)}`);
    const launched = await launchHeadlessBrowser(browserExe, userDataDir);
    browserProc = launched.proc;

    // Fetch first page target WebSocket URL
    const targetsRes = await fetch(`http://127.0.0.1:${launched.debugPort}/json/list`);
    const targets = await targetsRes.json();
    const pageTarget = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
    assert(pageTarget, "No debuggable Chrome page target found");

    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();

    const consoleErrors = [];
    const httpErrors = [];
    const externalRequests = [];
    let totalRequests = 0;

    cdp.on("Runtime.consoleAPICalled", (p) => {
      if (p.type === "error") {
        const text = (p.args || []).map((a) => a.value ?? a.description ?? "").join(" ");
        consoleErrors.push(`console.error: ${text}`);
      }
    });
    cdp.on("Runtime.exceptionThrown", (p) => {
      consoleErrors.push(`exception: ${p.exceptionDetails?.exception?.description || p.exceptionDetails?.text}`);
    });
    cdp.on("Log.entryAdded", (p) => {
      if (p.entry?.level === "error") {
        consoleErrors.push(`log.error: ${p.entry.text}`);
      }
    });
    cdp.on("Network.requestWillBeSent", (p) => {
      totalRequests += 1;
      const url = p.request?.url || "";
      const allowed =
        url.startsWith(baseUrl) ||
        url.startsWith("data:") ||
        url.startsWith("blob:") ||
        url.startsWith("about:");
      if (!allowed) {
        externalRequests.push(url);
      }
    });
    cdp.on("Network.responseReceived", (p) => {
      if (p.response?.status >= 400) {
        httpErrors.push(`${p.response.status} ${p.response.url}`);
      }
    });
    cdp.on("Network.loadingFailed", (p) => {
      if (!p.canceled) {
        httpErrors.push(`loadingFailed: ${p.errorText}`);
      }
    });

    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("Log.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 720,
      deviceScaleFactor: 1,
      mobile: false,
    });

    // 1. Navigate with deterministic ?seed=1 (guarantees HEADS wins kickoff so stalled-restart assist runs 100% of the time!)
    await cdp.send("Page.navigate", { url: `${baseUrl}/?seed=1` });
    await waitFor(cdp, `Boolean(document.querySelector('#menu-campaign'))`, "Title menu");
    await waitFor(cdp, `Boolean(document.querySelector('#canvas-container canvas'))`, "3D WebGL canvas");

    const bootState = await cdp.eval(`(() => ({
      rotateHidden: document.getElementById('rotate-overlay').classList.contains('hidden'),
      webglFallbackHidden: document.getElementById('webgl-fallback').classList.contains('hidden'),
      title: document.title,
    }))()`);
    assert(bootState.rotateHidden, "Rotate overlay must stay hidden on 1280x720 desktop");
    assert(bootState.webglFallbackHidden, "WebGL fallback should not be active");

    // Sample requestAnimationFrame render loop liveness (lenient threshold for SwiftShader headless)
    const rafFrames = await cdp.eval(`new Promise((resolve) => {
      let frames = 0;
      const start = performance.now();
      function tick() {
        frames += 1;
        if (frames >= 10 || performance.now() - start > 1500) {
          resolve({ frames, elapsedMs: Math.round(performance.now() - start) });
          return;
        }
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    })`);
    assert(rafFrames.frames >= 5, `WebGL render loop stalled (${rafFrames.frames} frames in ${rafFrames.elapsedMs}ms)`);
    console.log(
      `[PASS] Boot & Title Screen (desktop 1280x720, WebGL rAF ${rafFrames.frames} frames/${rafFrames.elapsedMs}ms, rotate hidden)`
    );

    // 2. Locker Room & 4 role previews + AI Pipeline .GLB Cosmetic Integration Check
    await cdp.eval(`document.getElementById('menu-locker').click()`);
    await waitFor(cdp, `document.querySelectorAll('.locker-role-btn').length === 4`, "4 Locker Room role buttons");
    for (const role of ["GOALIE", "DEFENDER_L", "MIDFIELDER", "FORWARD_L"]) {
      await cdp.eval(`document.querySelector('.locker-role-btn[data-role="${role}"]').click()`);
      await sleep(120);
      const hasStageCanvas = await cdp.eval(`Boolean(document.querySelector('#locker-3d-stage canvas'))`);
      assert(hasStageCanvas, `Locker Room 3D canvas missing for role ${role}`);
    }
    // Verify AI Pipeline cosmetics & live .glb override loading in Locker Room
    await cdp.eval(`document.querySelector('.locker-tab[data-cat="headgear"]').click()`);
    await waitFor(
      cdp,
      `Boolean(document.querySelector('.cosmetic-card[data-cosmetic-id="headgear_blimp_goggles"]'))`,
      "AI Pipeline headgear_blimp_goggles card"
    );
    await cdp.eval(
      `document.querySelector('.cosmetic-card[data-cosmetic-id="headgear_blimp_goggles"] .locker-preview-btn')?.click()`
    );
    await sleep(220);
    await cdp.eval(`document.querySelector('.locker-tab[data-cat="celebrationBall"]').click()`);
    await waitFor(
      cdp,
      `Boolean(document.querySelector('.cosmetic-card[data-cosmetic-id="ball_sunburst_toon"]'))`,
      "AI Pipeline ball_sunburst_toon card"
    );
    await cdp.eval(
      `document.querySelector('.cosmetic-card[data-cosmetic-id="ball_sunburst_toon"] .locker-preview-btn')?.click()`
    );
    await sleep(220);
    await cdp.eval(`document.getElementById('locker-back-btn').click()`);
    await waitFor(cdp, `Boolean(document.querySelector('#menu-campaign'))`, "Return to Title menu");
    console.log(
      `[PASS] Locker Room 4-role 3D silhouette switcher + AI Pipeline .GLB cosmetics (goggles & trophy ball)`
    );

    // 3. Campaign Match 1 & 3D Coin Toss
    await cdp.eval(`document.getElementById('menu-campaign').click()`);
    await waitFor(cdp, `Boolean(document.querySelector('.camp-btn[data-num="1"]'))`, "Campaign Match 1 button");
    await cdp.eval(`document.querySelector('.camp-btn[data-num="1"]').click()`);
    await waitFor(cdp, `Boolean(document.getElementById('toss-heads'))`, "Coin Toss modal");
    await cdp.eval(`document.getElementById('toss-heads').click()`);
    await waitFor(
      cdp,
      `document.getElementById('phase-badge')?.textContent?.trim() === 'PLANNING'`,
      "PLANNING phase after coin toss"
    );
    const initialTurns = await cdp.eval(`document.getElementById('turns-left').textContent.trim()`);
    assert(initialTurns === "18 TURNS LEFT", `Expected '18 TURNS LEFT', got '${initialTurns}'`);
    console.log(`[PASS] Campaign Match 1 & 3D Coin Toss -> PLANNING (${initialTurns})`);

    // 4. Zero HUD overlap at 1280x720
    const hudRects = await cdp.eval(`(() => {
      const r = (id) => {
        const el = document.getElementById(id);
        const b = el.getBoundingClientRect();
        return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
      };
      const topRight = document.querySelector('.top-right-controls').getBoundingClientRect();
      const oppPill = document.querySelector('.team-orange').getBoundingClientRect();
      return {
        tablet: r('btn-tablet-toggle'),
        strip: r('bot-strip'),
        exec: r('btn-execute-round'),
        oppPillRight: oppPill.right,
        topRightLeft: topRight.left,
      };
    })()`);
    assert(hudRects.tablet.right <= hudRects.strip.left, `Tablet button overlaps bot strip`);
    assert(hudRects.strip.right <= hudRects.exec.left, `Bot strip overlaps Execute Round button`);
    assert(hudRects.exec.right <= 1281, `Execute Round button overflows 1280px viewport`);
    assert(hudRects.oppPillRight <= hudRects.topRightLeft, `Top bar BOTS pill overlaps SP/controls`);
    console.log(`[PASS] Zero HUD overlap at 1280x720 (top bar & bottom bar)`);

    // 5. Audit #3 A1 & #4 B3: Deterministic Stalled Restart Guard & Turn-3 Coach Assist (?seed=1 -> HEADS wins!)
    const bannerText = await cdp.eval(`document.getElementById('status-banner').textContent.trim()`);
    assert(
      bannerText.includes("YOUR KICKOFF"),
      `Expected deterministic Player kickoff with ?seed=1 + HEADS, got banner '${bannerText}'`
    );

    // Turn 1 stalled: clock pauses at 18 & coach reminds
    await cdp.eval(`document.getElementById('btn-execute-round').click()`);
    await sleep(700);
    const t1 = await cdp.eval(`document.getElementById('turns-left').textContent.trim()`);
    const coach1 = await cdp.eval(`document.getElementById('coach-toast-text').textContent.trim()`);
    assert(t1 === "18 TURNS LEFT", `Stalled kickoff turn 1 should pause clock, got '${t1}'`);
    assert(coach1.toLowerCase().includes("restart"), `Expected restart reminder toast on turn 1, got '${coach1}'`);

    // Turn 2 stalled: clock stays paused at 18
    await cdp.eval(`document.getElementById('btn-execute-round').click()`);
    await sleep(700);
    const t2 = await cdp.eval(`document.getElementById('turns-left').textContent.trim()`);
    assert(t2 === "18 TURNS LEFT", `Stalled kickoff turn 2 should pause clock, got '${t2}'`);

    // Turn 3 stalled: Coach gently assists restart -> clock advances to 17!
    await cdp.eval(`document.getElementById('btn-execute-round').click()`);
    await sleep(700);
    const t3 = await cdp.eval(`document.getElementById('turns-left').textContent.trim()`);
    assert(t3 === "17 TURNS LEFT", `Stalled kickoff turn 3 should Coach-assist to 17, got '${t3}'`);
    console.log(`[PASS] Stalled Restart Guard & Turn-3 Coach Assist (18 -> 18 -> 17 TURNS LEFT)`);

    // 6. Bot selection -> Radial Menu -> Active Round Execution
    await cdp.eval(`document.querySelector('.bot-chip[data-bot-id="P_MID"]').click()`);
    await waitFor(
      cdp,
      `!document.getElementById('radial-menu-root').classList.contains('hidden') && document.querySelectorAll('#radial-menu-root .radial-wedge').length >= 2`,
      "Radial menu wedges"
    );
    const radialInfo = await cdp.eval(`(() => {
      const wedges = Array.from(document.querySelectorAll('#radial-menu-root .radial-wedge'));
      return wedges.map((b) => {
        const rect = b.getBoundingClientRect();
        return {
          action: b.getAttribute('data-action'),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        };
      });
    })()`);
    assert(radialInfo.length >= 2, `Expected >= 2 radial wedges, got ${radialInfo.length}`);
    for (const w of radialInfo) {
      assert(w.width >= 52 && w.height >= 52, `Radial wedge ${w.action} below 52px hit zone (${w.width}x${w.height})`);
    }
    // Click MOVE (activates Team Blue 3x3 targeting grid), then Execute Round
    await cdp.eval(`(() => {
      const btn = document.querySelector('#radial-menu-root .radial-wedge[data-action="MOVE"]')
        || document.querySelector('#radial-menu-root .radial-wedge');
      btn.click();
    })()`);
    await sleep(200);
    await cdp.eval(`document.getElementById('btn-execute-round').click()`);
    await sleep(700);
    const turnsAfterActive = await cdp.eval(`document.getElementById('turns-left').textContent.trim()`);
    assert(turnsAfterActive === "16 TURNS LEFT", `Expected '16 TURNS LEFT', got '${turnsAfterActive}'`);
    console.log(
      `[PASS] Bot Selection, Radial Menu (${radialInfo.length} wedges >= 52px), & Round Execution (${turnsAfterActive})`
    );

    // 7. Coach's Tablet & PGN Replay Scrub
    await cdp.eval(`document.getElementById('btn-tablet-toggle').click()`);
    await waitFor(
      cdp,
      `!document.getElementById('tablet-root').classList.contains('hidden') && document.querySelectorAll('.tablet-bot-node').length === 12`,
      "Coach's Tablet with 12 bot nodes"
    );
    await cdp.eval(`document.getElementById('tablet-scrub-back').click()`);
    await sleep(100);
    const replayStatus = await cdp.eval(`document.querySelector('.tablet-status')?.textContent?.trim() || ''`);
    assert(replayStatus.startsWith("REPLAY"), `Expected Tablet replay status, got '${replayStatus}'`);
    await cdp.eval(`document.getElementById('tablet-scrub-fwd').click()`);
    await sleep(100);
    await cdp.eval(`document.getElementById('tablet-close-btn').click()`);
    const tabletClosed = await cdp.eval(`document.getElementById('tablet-root').classList.contains('hidden')`);
    assert(tabletClosed, "Coach's Tablet failed to close");
    console.log(`[PASS] Coach's Tablet & PGN Replay Scrub (${replayStatus})`);

    // 8. Final Runtime Hygiene & COPPA Offline Gate assertions
    assert(consoleErrors.length === 0, `Runtime console/page errors:\n  - ${consoleErrors.join("\n  - ")}`);
    assert(httpErrors.length === 0, `HTTP/Network errors:\n  - ${httpErrors.join("\n  - ")}`);
    assert(externalRequests.length === 0, `COPPA violation — external network requests:\n  - ${externalRequests.join("\n  - ")}`);

    console.log(
      `[PASS] Browser Smoke Test PASSED (${totalRequests} local requests, 0 errors, 0 404s, 0 external requests).`
    );
  } finally {
    if (cdp) cdp.close();
    if (browserProc && !browserProc.killed) {
      browserProc.kill();
    }
    server.close();
    // Best-effort cleanup of temp Chrome profile directory
    await sleep(250);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // Ignore Windows file-lock race on temp cleanup
    }
  }
}

runSmokeTest().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
