import { COSMETICS_CATALOG } from "../core/contracts.js";

/**
 * Zero-Touch Runtime Loader for AI Dev Pipeline Output (public/content/pipelineContent.json).
 * Strictly Presentation Layer: read-only fetch, zero GameState mutation, 100% offline/COPPA safe.
 */

let _cachedPack = null;
let _loadPromise = null;

export async function loadPipelineContent() {
  if (_cachedPack) return _cachedPack;
  if (_loadPromise) return _loadPromise;
  if (typeof fetch === "undefined") return null;

  _loadPromise = (async () => {
    try {
      const resp = await fetch("./content/pipelineContent.json", { cache: "no-store" });
      const contentType = resp.headers?.get("content-type") || "";
      if (resp.ok && contentType.includes("application/json")) {
        const data = await resp.json();
        if (data && data.schemaVersion === 1) {
          _cachedPack = data;
        }
      }
    } catch {
      _cachedPack = null;
    }
    return _cachedPack;
  })();

  return _loadPromise;
}

export function getPipelineContent() {
  return _cachedPack;
}

export function getExtendedCosmeticsCatalog() {
  const extra = Array.isArray(_cachedPack?.cosmetics) ? _cachedPack.cosmetics : [];
  const seen = new Set(COSMETICS_CATALOG.map((c) => c.id));
  const merged = [...COSMETICS_CATALOG];
  for (const item of extra) {
    if (item && item.id && !seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

export function getPipelineCampaignBrief(matchNumber) {
  return _cachedPack?.campaignBriefs?.[String(matchNumber)] ?? null;
}

export function getPipelineQuiz(setPieceType) {
  return _cachedPack?.bonusQuizzes?.[setPieceType] ?? null;
}

export function getPipelineVoiceClips() {
  return _cachedPack?.coachVoiceClips ?? {};
}
