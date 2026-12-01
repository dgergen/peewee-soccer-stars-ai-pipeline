# Assignment #7: Complete AI Dev Pipeline — Turnkey Submission Package

Use the exact text below to paste into the **Team ELVTR Assignment #7** submission form after completing the two quick external upload steps (Itch.io ZIP upload + GitHub push + screen recording).

---

## Copy-Paste Submission Form (ELVTR)

### DELIVERABLE 1: PLAYABLE LINK
- **Playable Game Link:** `[PASTE YOUR ITCH.IO GAME URL HERE — e.g., https://yourname.itch.io/peewee-soccer-stars]`
- **Gate Criterion Verification:** Static Three.js WebGL HTML5 bundle (`dist-itch/peewee-soccer-stars-itch.zip`, `255.5 KB`). Zero login, zero installation, zero external network requests (100% COPPA offline). Loads in `< 2 seconds` and reaches live 3D turn-based soccer gameplay in 3 clicks (`< 15 seconds`). Includes an in-game **`✨ AI PIPELINE PACK`** inspector on the Title Screen and **`👁️ TRY`** live 3D `.glb` cosmetic previews in the Locker Room.

---

### DELIVERABLE 2: PIPELINE SOURCE CODE & ENGINE INTEGRATION
- **Pipeline Repository Link:** `[PASTE YOUR PUBLIC GITHUB REPOSITORY URL HERE]`
- **Pipeline Run Video Link:** `[PASTE YOUR UNLISTED YOUTUBE / LOOM / GOOGLE DRIVE VIDEO LINK HERE]`

#### INTEGRATION BREAKDOWN
- **Target Game Engine:** **Three.js `0.147.0` (WebGL) + Vite `6.2.0` Static HTML5 Engine** (deployed to Itch.io)
- **Automated Flow Description:**  
  Running a single zero-API-key command (`npm run pipeline:run`) executes a 5-stage deterministic pipeline with **zero human intervention (`humanInterventions === 0`) and zero manual reformatting**:
  1. **Multi-Agent Content & Style Guide Gate (`pipeline/stages/generateContent.js`):** Executes an autonomous `Generator → Evaluator → Refiner` loop against a 23-rule, 5-dimension non-binary 0–100 rubric synced live to `src/core/contracts.js` (`targetScore >= 92`, verified `100/100` across all 4 content domains and `37 → 98/100` in our isolated live 3-agent AI trial).
  2. **Automated Binary glTF 2.0 (`.glb`) 3D Compiler (`pipeline/stages/compileGlbAssets.js`):** Compiles 3 spec-compliant binary `.glb` meshes (`ball_sunburst_toon.glb`, `headgear_blimp_goggles.glb`, `trail_castle_stars.glb` — `41,432 B`, `1,376` triangles) directly into `public/assets/models/` and automatically writes `public/assetOverrides.json`. At runtime, `src/presentation/AssetRegistry.js` reads `assetOverrides.json` and mounts the compiled `.glb` meshes directly onto the Three.js scene via `GLTFLoader` with zero code edits.
  3. **Automated COPPA Offline Audio (`.wav`) Compiler (`pipeline/stages/compileAudioAssets.js`):** Synthesizes 3 22.05 kHz 16-bit PCM `.wav` Coach cues (`72,458 B`) directly into `public/assets/audio/` and writes `public/assets/audio/manifest.json`, which `src/presentation/AudioManager.js` ingests automatically for zero-cloud playback.
  4. **Runtime Content Pack Injection (`pipeline/stages/emitContentPack.js`):** Validates COPPA safety, SP economy bounds (`50–200 SP`), and readability caps (`<= 18` words), emitting `public/content/pipelineContent.json`. On boot, `src/presentation/PipelineContentLoader.js` registers the new cosmetics into `SaveManager` + `LockerRoom` (with instant 3D `"👁️ TRY"` previews), populates Match 4's Campaign briefing, wires Dead-Ball Quiz teach-back lines, and powers the live Title Screen **`✨ AI PIPELINE PACK`** inspector.
  5. **Automated 5-Gate QA, Vite Build & Itch.io Packaging (`pipeline/stages/runQualityGates.js`):** Runs ESLint pure-logic boundary checks, 26 Vitest unit tests, a 100-turn multi-grid soak & balance simulation, Vite production build, and a Headless Chrome WebGL smoke test (verifying HTTP 200 on all 10 local assets including `.glb` overrides and `0` console/404/external errors), then automatically zips `dist-itch/peewee-soccer-stars-itch.zip` (`255.5 KB`) ready for Itch.io.

---

### DELIVERABLE 3: PIPELINE AUDIT & COST ANALYSIS (>20 PAGES)
- **Attached PDF Report (32 Pages):** `assignment_07_complete_pipeline/PIPELINE_AUDIT_AND_COST_ANALYSIS.pdf`
- **Markdown Source:** `assignment_07_complete_pipeline/PIPELINE_AUDIT_AND_COST_ANALYSIS.md`
- **Highlights:**
  - **32 rendered Letter-size pages** with **6 inline vector SVG architecture & data charts** and **5 verbatim technical appendices**.
  - Full 5-stage engineering audit, byte-level `.glb`/`.wav` verification, 5-gate telemetry (`26.01 s` total wall time), longitudinal 10-audit Claude + Gemini defect burn-down (`2-turn pass completion: 6% → 97%`, `High Kick: 20% → 81%`, `receiver walk-offs: 197 → 0`), 7-provider comparative token/API cost matrix (`$0.00000` local offline vs. `$0.01058` Gemini 2.5 Flash vs. `$0.24156` Claude Sonnet 4 per 40,681-token run), full capstone lifecycle ledger (`$1,399.40` vs. `$13,650` manual baseline = **89.7% savings**), Indie-to-AA scaling economics (10 → 10,000 drops/yr), COPPA privacy audit, and 10-entry FMEA risk register.

---

## Step-by-Step Final Upload & Screen Recording Checklist (~10 Minutes Total)

### Step A — Upload Playable Game to Itch.io (~2 min)
1. Go to **https://itch.io/game/new** (sign in to your Itch.io account).
2. Set **Title:** `The Sporting Spirit! Peewee Soccer Stars!`
3. Set **Kind of project:** **`HTML`** (critical — lets strangers play in the browser with zero setup!).
4. Under **Uploads**, upload **`dist-itch/peewee-soccer-stars-itch.zip`** (already built and verified!).
5. Check **`This file will be played in the browser`**.
6. Under **Embed options**:
   - Viewport dimensions: **`1280 × 720`** (or check **Mobile friendly** + **Fullscreen button**).
   - Check **`Automatically start on page load`** (so strangers are playing within 5 seconds!).
7. Set **Visibility & access** to **`Public`** (or `Unlisted` if you prefer link-only), click **Save**, open the URL in an **Incognito window** to confirm it plays immediately, and paste that URL into Deliverable 1!

### Step B — Commit & Push Repository to GitHub (~2 min)
All 111 repository files are already initialized on branch `main` and staged (`git add .`). Run these 3 commands from `c:\Users\devin\OneDrive\Desktop\soccer_w_gemini` (replace `<YOUR-REPO-URL>` with your new empty GitHub repo URL):
```powershell
& "C:\Program Files\Git\cmd\git.exe" commit -m "Complete AI Dev Pipeline & Assignment #07 deliverables"
& "C:\Program Files\Git\cmd\git.exe" remote add origin https://github.com/<YOUR-USERNAME>/<YOUR-REPO>.git
& "C:\Program Files\Git\cmd\git.exe" push -u origin main
```

### Step C — Record the 60–90 Second Pipeline Run Video (~3 min)
Open **Windows Snipping Tool (Video)**, **Xbox Game Bar (`Win + Alt + R`)**, or **OBS Studio**, and record your screen in one continuous take:
1. **(0:00–0:35) Terminal:** Run `npm run pipeline:demo` — show Stages 1–5 executing live (4 Style Guide scenarios converging `20→100`, `28→100`, `6→100`, `42→100`; 3 `.glb` binaries compiling; 3 `.wav` clips synthesizing; `pipelineContent.json` emitting; all 5 QA gates passing; `dist-itch/peewee-soccer-stars-itch.zip` created!).
2. **(0:35–0:50) Live Browser Engine Preview:** Run `npm run preview` and open `http://localhost:4173` — click **`✨ AI PIPELINE PACK`** on the Title Screen, show the 3 `.glb` models & 3 `.wav` clips loaded automatically, and click **`🔊 PLAY`** on one Coach `.wav` clip!
3. **(0:50–1:15) 3D Locker Room & Gameplay:** Click **`👁️ 3D TRY`** next to *Scoreboard Blimp Pilot Goggles* and *Sporting Spirit Trophy Ball* to show the compiled `.glb` meshes rendering live on the rotating Three.js bot, then click **BACK → SEASON → Match 1 → HEADS** and execute 1 turn on the 3D pitch!
4. Upload the video to **Loom / YouTube (Unlisted) / Google Drive (Anyone with link)** and paste the URL into Deliverable 2!
