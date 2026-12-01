# ⚽ The Sporting Spirit! Peewee Soccer Stars! — Complete AI Dev Pipeline

A COPPA-compliant, 100% offline **U8 6v6 Turn-Based 3D Tactical Soccer** web game built with **Three.js `0.147.0` (WebGL)** and **Vite `6.2.0`**, powered by an end-to-end, **zero-touch 5-Stage AI Development Pipeline** (`pipeline/runPipeline.js`).

> **Master Design Spec:** [Peewee_Soccer_Stars_Master_Spec_v2.3.2.md](./Peewee_Soccer_Stars_Master_Spec_v2.3.2.md)  
> **32-Page Pipeline Audit & Cost Analysis (Deliverable 3):** [PIPELINE_AUDIT_AND_COST_ANALYSIS.pdf](./assignment_07_complete_pipeline/PIPELINE_AUDIT_AND_COST_ANALYSIS.pdf)  
> **Turnkey Assignment #07 Submission Guide:** [ASSIGNMENT_07_SUBMISSION.md](./assignment_07_complete_pipeline/ASSIGNMENT_07_SUBMISSION.md)

---

## Quick Start (Zero API Keys Required)

```bash
# Install dependencies
npm install

# Run the complete 5-stage zero-touch AI Dev Pipeline
# (Style Guide Loop -> .GLB 3D Compiler -> .WAV Audio Compiler -> Engine JSON Pack -> 5 QA Gates + Itch.io ZIP)
npm run pipeline:run

# Run paced visual demo mode (ideal for live screen recording)
npm run pipeline:demo

# Launch the live WebGL game locally
npm run preview
```

---

## Automated 5-Stage Zero-Touch Pipeline (`pipeline/runPipeline.js`)

| Stage | Module | Automated Output (Zero Manual Reformatting) | Verified Metric |
| :--- | :--- | :--- | :--- |
| **1. Multi-Agent Style Guide Loop** | `pipeline/stages/generateContent.js` | Runs `Generator → Evaluator → Refiner` (`targetScore >= 92`, 23-rule GDD v2.3.2 rubric, `0` human edits) across Campaign Brief, Cosmetic Bundle, Coach Voice Pack, and Dead-Ball Quizzes | `4/4` converged to **`100/100`** (`0` human edits) |
| **2. Binary 3D `.GLB` Compiler** | `pipeline/stages/compileGlbAssets.js` | Compiles spec-compliant glTF 2.0 binary meshes directly to `public/assets/models/*.glb` and updates `public/assetOverrides.json` for `GLTFLoader` | `3` `.glb` meshes (`41.4 KB`, `1,376` tris) |
| **3. Offline COPPA `.WAV` Compiler** | `pipeline/stages/compileAudioAssets.js` | Synthesizes 22.05 kHz 16-bit PCM cues directly to `public/assets/audio/*.wav` and updates `public/assets/audio/manifest.json` | `3` `.wav` clips (`72.5 KB`, `0` cloud TTS calls) |
| **4. Runtime Content Pack Gate** | `pipeline/stages/emitContentPack.js` | Validates COPPA safety, SP economy (`50–200 SP`), readability caps (`<= 18` words), and emits `public/content/pipelineContent.json` | `7.8 KB` schema-v1 bundle (`PipelineContentLoader.js`) |
| **5. 5-Gate QA, Build & Itch.io Ship** | `pipeline/stages/runQualityGates.js` | Executes ESLint, 26 Vitest unit tests, 100-turn soak/balance sim, Vite WebGL build, Headless Chrome WebGL smoke test, and builds `dist-itch/peewee-soccer-stars-itch.zip` | **5/5 Gates PASS** • **`255.5 KB` Itch.io ZIP** |

---

## Engine Integration Highlights (Three.js WebGL)

Without touching a single file by hand, running `npm run pipeline:run` updates the live Three.js game scene immediately:
- **3D Locker Room (`src/presentation/LockerRoom.js` + `AssetRegistry.js`):** Automatically registers the 3 AI-generated cosmetics (*Scoreboard Blimp Pilot Goggles*, *Mascot Castle Star-Spark Trail*, *Sporting Spirit Trophy Ball*) and loads their compiled `.glb` meshes via `GLTFLoader` on all 4 bot silhouettes (`⚓ GK`, `🛡️ DL/DR`, `🐴 MID`, `🗡️ FL/FR`) via the `"👁️ TRY"` preview or SP unlock.
- **Title Screen AI Pipeline Pack Inspector (`src/main.js`):** Click **`✨ AI PIPELINE PACK`** on the Main Menu to inspect live loaded assets, trigger the compiled offline `.wav` clips via `AudioManager.js`, and jump straight into 3D Locker Room previews.
- **Campaign Menu & Dead-Ball Quizzes (`src/main.js`):** Match 4 (*Blimp Stadium Cup*) displays the AI-generated roster spotlight, and matching U8 Dead-Ball Quizzes surface AI-generated teach-back lines.

---

## Mandatory Merge Gates (`AGENTS.md`)

```bash
npm run lint
npm run test:unit
npm run sim:headless -- --density=LOW,MEDIUM,HIGH --turns=100 --seed=42
npm run build
npm run test:smoke
```
