/**
 * Pipeline Stage 4 — Schema-Validated Runtime Content Pack Compiler
 * Compiles all 4 Style-Guide-approved AI artifacts into public/content/pipelineContent.json
 * so the Three.js WebGL engine ingests cosmetics, campaign briefings, Coach clips, and
 * illustrated Dead-Ball Quiz cards directly without manual reformatting.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { COSMETICS_CATALOG, SetPieceType, SP_CONFIG } from "../../src/core/contracts.js";

const VALID_CATEGORIES = new Set(["chassis", "trail", "headgear", "cleats", "celebrationBall"]);
const VALID_SET_PIECES = new Set(Object.values(SetPieceType));
const CORE_COSMETIC_IDS = new Set(COSMETICS_CATALOG.map((c) => c.id));

function assertCoppaSafePayload(obj) {
  const raw = JSON.stringify(obj);
  if (/https?:\/\//i.test(raw)) {
    throw new Error("COPPA Gate FAILED: External HTTP(S) URL detected inside pipeline content pack.");
  }
  if (/\b(in-app purchase|loot box|microtransaction|analytics|tracking cookie|voice chat)\b/i.test(raw)) {
    // Allow negative mentions like "zero ads, accounts, or IAP" while blocking affirmative ones
    if (!/\b(zero|no)\s+(ads|accounts|iap|in-app|analytics|cookies|chat)/i.test(raw)) {
      throw new Error("COPPA Gate FAILED: Forbidden monetization or telemetry term detected.");
    }
  }
}

export function emitContentPackStage({
  rootDir,
  contentStage,
  glbStage,
  audioStage,
  log = console.log,
}) {
  const stageStart = performance.now();
  const artifacts = contentStage.artifactsByScenario;

  log(`[Stage 4/5] Schema Validation & Zero-Touch Engine Pack -> public/content/pipelineContent.json`);

  // 1. Validate & normalize cosmetics for direct LockerRoom + SaveManager + AssetRegistry consumption
  const rawCosmetics = artifacts.cosmetic_bundle?.items || [];
  const cosmetics = rawCosmetics.map((item) => {
    if (!item.id || typeof item.id !== "string") {
      throw new Error(`Invalid cosmetic item id: ${JSON.stringify(item)}`);
    }
    if (CORE_COSMETIC_IDS.has(item.id)) {
      throw new Error(`Pipeline cosmetic id '${item.id}' collides with core COSMETICS_CATALOG.`);
    }
    if (!VALID_CATEGORIES.has(item.category)) {
      throw new Error(`Invalid cosmetic category '${item.category}' for ${item.id}.`);
    }
    const cost = Number(item.costSp ?? item.cost);
    if (!Number.isInteger(cost) || cost < 50 || cost > SP_CONFIG.MATCH_HARD_CAP) {
      throw new Error(`Cosmetic '${item.id}' cost ${cost} SP outside legal [50..${SP_CONFIG.MATCH_HARD_CAP}] range.`);
    }
    const glbAsset = glbStage.assets.find((a) => a.cosmeticId === item.id) || null;
    return {
      id: item.id,
      category: item.category,
      name: item.name,
      cost,
      preset: item.proceduralPreset,
      isDefault: false,
      source: "AI_PIPELINE",
      description: item.description,
      unlockNote: item.unlockNote,
      glbOverrideKey: glbAsset ? glbAsset.overrideKey : null,
      glbPath: glbAsset ? `./assets/models/${path.basename(glbAsset.file)}` : null,
    };
  });

  // 2. Validate & normalize Campaign Brief (Match 4: Blimp Stadium Cup)
  const rawBrief = artifacts.campaign_brief;
  const campaignBriefs = rawBrief
    ? {
        4: {
          matchNumber: 4,
          matchTitle: rawBrief.matchTitle,
          visualDirection: rawBrief.visualDirection,
          rosterSpotlight: rawBrief.rosterSpotlight,
          cameraAndControls: rawBrief.cameraAndControls,
          featureCallout: rawBrief.featureCallout,
          rubricScore:
            contentStage.scenarios.find((s) => s.scenarioId === "campaign_brief")?.finalScore ?? 100,
        },
      }
    : {};

  // 3. Validate & normalize Coach Voice Clips
  const rawClips = artifacts.coach_voice_pack?.clips || [];
  const coachVoiceClips = {};
  for (const clip of rawClips) {
    const words = clip.script.trim().split(/\s+/).length;
    if (words > 18 || clip.script.length > 105) {
      throw new Error(`Coach clip '${clip.id}' exceeds readability cap (${words} words, ${clip.script.length} chars).`);
    }
    const compiledAudio = audioStage.clips.find((c) => c.voiceId === clip.id) || null;
    coachVoiceClips[clip.id] = {
      id: clip.id,
      triggerEvent: clip.triggerEvent,
      priority: clip.priority,
      script: clip.script,
      visualCue: clip.visualCue,
      audioFile: compiledAudio ? `./assets/audio/${path.basename(compiledAudio.file)}` : null,
    };
  }

  // 4. Validate & normalize Illustrated Dead-Ball Quiz Cards
  const rawCards = artifacts.quiz_card?.cards || [];
  const bonusQuizzes = {};
  for (const card of rawCards) {
    if (!VALID_SET_PIECES.has(card.setPieceType)) {
      throw new Error(`Invalid quiz setPieceType '${card.setPieceType}' for ${card.quizId}.`);
    }
    if (!Array.isArray(card.choices) || card.choices.length !== 3) {
      throw new Error(`Quiz '${card.quizId}' must contain exactly 3 choices.`);
    }
    if (!Number.isInteger(card.correctIndex) || card.correctIndex < 0 || card.correctIndex > 2) {
      throw new Error(`Quiz '${card.quizId}' has invalid correctIndex: ${card.correctIndex}.`);
    }
    bonusQuizzes[card.setPieceType] = {
      quizId: card.quizId,
      setPieceType: card.setPieceType,
      illustrationHeader: card.illustrationHeader,
      question: card.question,
      choices: card.choices,
      correctIndex: card.correctIndex,
      teachBackLine: card.teachBackLine,
    };
  }

  const contentPack = {
    schemaVersion: 1,
    gddVersion: "2.3.2",
    generatedBy: "PeeweeSoccerStars-AI-Dev-Pipeline",
    provider: contentStage.provider,
    model: contentStage.model,
    humanInterventions: contentStage.humanInterventions,
    generatedAt: new Date().toISOString(),
    rubricSummary: Object.fromEntries(
      contentStage.scenarios.map((s) => [
        s.scenarioId,
        {
          initialScore: s.initialScore,
          finalScore: s.finalScore,
          rounds: s.refinementRounds,
          trajectory: s.scoreTrajectory,
        },
      ])
    ),
    cosmeticsBundleName: artifacts.cosmetic_bundle?.bundleName || "AI Pipeline Spirit Pack",
    cosmetics,
    campaignBriefs,
    coachVoicePackTitle: artifacts.coach_voice_pack?.packTitle || "AI Pipeline Coach Pack",
    coachVoiceClips,
    bonusQuizzes,
    assetsManifest: {
      glbOverridesFile: "./assetOverrides.json",
      audioManifestFile: "./assets/audio/manifest.json",
      glbCount: glbStage.assets.length,
      wavCount: audioStage.clips.length,
    },
  };

  assertCoppaSafePayload(contentPack);

  const outDir = path.join(rootDir, "public", "content");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "pipelineContent.json");
  const serialized = JSON.stringify(contentPack, null, 2) + "\n";
  fs.writeFileSync(outPath, serialized, "utf8");

  const sha256 = crypto.createHash("sha256").update(serialized).digest("hex").slice(0, 16);
  log(
    `  ✓ public/content/pipelineContent.json | ${Buffer.byteLength(serialized)} bytes | ` +
      `${cosmetics.length} cosmetics, ${Object.keys(campaignBriefs).length} brief, ` +
      `${Object.keys(coachVoiceClips).length} voice clips, ${Object.keys(bonusQuizzes).length} quizzes | sha256:${sha256}`
  );

  return {
    stage: "EMIT_CONTENT_PACK",
    elapsedMs: Math.round(performance.now() - stageStart),
    outputFile: "public/content/pipelineContent.json",
    bytes: Buffer.byteLength(serialized),
    sha256,
    counts: {
      cosmetics: cosmetics.length,
      campaignBriefs: Object.keys(campaignBriefs).length,
      coachVoiceClips: Object.keys(coachVoiceClips).length,
      bonusQuizzes: Object.keys(bonusQuizzes).length,
    },
  };
}
