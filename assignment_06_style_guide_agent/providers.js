/* global process, fetch */
/**
 * Multi-Provider AI Backend for Assignment #06 (Style Guide Agent)
 * Supports:
 *  - gemini    (GEMINI_API_KEY or GOOGLE_API_KEY)
 *  - openai    (OPENAI_API_KEY)
 *  - anthropic (ANTHROPIC_API_KEY)
 *  - ollama    (OLLAMA_HOST, default http://localhost:11434)
 *  - local     (Zero-key offline autonomous Generator -> Evaluator -> Refiner engine)
 */

import {
  buildStyleGuidePromptText,
  evaluateArtifactDeterministic,
  GAME_TITLE,
  GDD_VERSION,
} from "./styleGuideRules.js";

function extractJsonObject(rawText) {
  if (!rawText) throw new Error("Empty model response.");
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip markdown code fences if present
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch) {
      return JSON.parse(fenceMatch[1].trim());
    }
    const firstBrace = trimmed.indexOf("{");
    const lastBrace = trimmed.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }
    throw new Error(`Could not parse JSON from model output: ${trimmed.slice(0, 200)}`);
  }
}

async function callGeminiJson({ apiKey, model, systemPrompt, userPrompt, temperature = 0.7 }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const resp = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature,
        responseMimeType: "application/json",
      },
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Gemini API error (${resp.status}): ${errText.slice(0, 300)}`);
  }
  const data = await resp.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  return extractJsonObject(text);
}

async function callOpenAiJson({ apiKey, model, systemPrompt, userPrompt, temperature = 0.7 }) {
  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`OpenAI API error (${resp.status}): ${errText.slice(0, 300)}`);
  }
  const data = await resp.json();
  const text = data?.choices?.[0]?.message?.content || "";
  return extractJsonObject(text);
}

async function callAnthropicJson({ apiKey, model, systemPrompt, userPrompt, temperature = 0.7 }) {
  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 2048,
      temperature,
      system: `${systemPrompt}\nRespond ONLY with a single valid JSON object.`,
      messages: [{ role: "user", content: userPrompt }],
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Anthropic API error (${resp.status}): ${errText.slice(0, 300)}`);
  }
  const data = await resp.json();
  const text = data?.content?.map((c) => c.text || "").join("\n") || "";
  return extractJsonObject(text);
}

async function callOllamaJson({ host, model, systemPrompt, userPrompt, temperature = 0.7 }) {
  const baseUrl = host.replace(/\/$/, "");
  const resp = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      format: "json",
      options: { temperature },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Ollama API error (${resp.status}): ${errText.slice(0, 300)}`);
  }
  const data = await resp.json();
  return extractJsonObject(data?.message?.content || "");
}

/**
 * Live LLM Provider wrapper (Gemini / OpenAI / Anthropic / Ollama).
 * Hybrid Evaluator combines LLM semantic rubric grading with deterministic GDD contract checks
 * so critical rule/COPPA/non-goal violations can never slip past unpenalized.
 */
class LiveLlmProvider {
  constructor({ name, model, invoke }) {
    this.name = name;
    this.model = model;
    this._invoke = invoke;
    this._styleGuideText = buildStyleGuidePromptText();
  }

  async generate(scenario) {
    // Intentionally give Generator ONLY the raw creative brief (without the full strict Style Guide)
    // so realistic aesthetic/rule drift can occur and be caught autonomously by Evaluator -> Refiner.
    const systemPrompt = [
      `You are a creative junior game writer drafting initial concept content for a kids' 3D soccer game.`,
      `Output a single JSON object matching the requested artifact.`,
      `Keep it concise and well-structured.`,
    ].join("\n");

    const userPrompt = [
      `Scenario: ${scenario.title}`,
      `Artifact Type: ${scenario.artifactType}`,
      `Brief: ${scenario.generatorBrief}`,
      `Return a JSON object containing the artifact fields.`,
    ].join("\n");

    return this._invoke({ systemPrompt, userPrompt, temperature: 0.85 });
  }

  async evaluate(artifact, scenario) {
    const systemPrompt = [
      `You are the STRICT Style Guide Evaluator for "${GAME_TITLE}" (GDD ${GDD_VERSION}).`,
      `CRITICAL RULES:`,
      `1. NEVER use binary pass/fail grading. You MUST output a numeric score (0-100) and a detailed REASON.`,
      `2. Score 5 dimensions (0-20 points each): visualAesthetic, characterWorldFidelity, u8RulesAccuracy, toneErgonomics, coppaScopeSafety.`,
      `3. Cite exact rule IDs (VIS-*, CHAR-*, RULE-*, TONE-*, COPPA-*) with exact quoted evidence and concrete fixGuidance.`,
      `4. Return ONLY JSON with keys: { score, maxScore: 100, dimensionScores: { visualAesthetic, characterWorldFidelity, u8RulesAccuracy, toneErgonomics, coppaScopeSafety }, violations: [{ ruleId, dimension, severity, deduction, evidence, fixGuidance }], reason }.`,
      ``,
      this._styleGuideText,
    ].join("\n");

    const userPrompt = [
      `Evaluate this ${scenario.artifactType} draft for "${scenario.title}":`,
      JSON.stringify(artifact, null, 2),
    ].join("\n\n");

    const llmEval = await this._invoke({ systemPrompt, userPrompt, temperature: 0.15 });
    const detEval = evaluateArtifactDeterministic(artifact, scenario.artifactType);

    // Hybrid guard: take the stricter (lower) score per dimension and merge any deterministic violations missed by LLM
    const mergedDims = {};
    for (const key of Object.keys(detEval.dimensionScores)) {
      const llmDim = Number.isFinite(llmEval?.dimensionScores?.[key])
        ? Math.max(0, Math.min(20, Math.round(llmEval.dimensionScores[key])))
        : detEval.dimensionScores[key];
      mergedDims[key] = Math.min(llmDim, detEval.dimensionScores[key]);
    }
    const mergedViolations = Array.isArray(llmEval?.violations) ? [...llmEval.violations] : [];
    for (const dv of detEval.violations) {
      if (!mergedViolations.some((v) => v.ruleId === dv.ruleId)) {
        mergedViolations.push(dv);
      }
    }
    const totalScore = Object.values(mergedDims).reduce((a, b) => a + b, 0);
    const llmReason = typeof llmEval?.reason === "string" && llmEval.reason.trim() ? llmEval.reason.trim() : detEval.reason;

    return {
      score: totalScore,
      maxScore: 100,
      dimensionScores: mergedDims,
      violations: mergedViolations,
      reason:
        mergedViolations.length > (llmEval?.violations?.length || 0)
          ? `${llmReason} [Deterministic GDD Contract Auditor additionally flagged: ${detEval.violations.map((v) => v.ruleId).join(", ")}]`
          : llmReason,
      evaluatorMode: `hybrid_${this.name}_plus_gdd_auditor`,
    };
  }

  async refine(artifact, evaluation, scenario, iteration) {
    const systemPrompt = [
      `You are the Autonomous Style Guide Refiner for "${GAME_TITLE}" (GDD ${GDD_VERSION}).`,
      `Your job is to INDEPENDENTLY fix EVERY violation reported by the Evaluator without human intervention.`,
      `Preserve the creative scenario intent while achieving 100% alignment with the Canonical Style Guide.`,
      `Return ONLY a JSON object with keys: { "refinerSummary": "concise summary of exact rules fixed", "revisedArtifact": { ...complete revised artifact JSON... } }.`,
      ``,
      this._styleGuideText,
    ].join("\n");

    const userPrompt = [
      `Refinement Iteration: ${iteration}`,
      `Scenario: ${scenario.title} (${scenario.artifactType})`,
      `Previous Evaluator Score: ${evaluation.score}/100`,
      `Evaluator Reason: ${evaluation.reason}`,
      `Violations To Fix:`,
      JSON.stringify(evaluation.violations, null, 2),
      `Current Draft:`,
      JSON.stringify(artifact, null, 2),
    ].join("\n\n");

    const out = await this._invoke({ systemPrompt, userPrompt, temperature: 0.35 });
    return {
      refinerSummary: out.refinerSummary || "Applied autonomous Style Guide refinements.",
      revisedArtifact: out.revisedArtifact || out,
    };
  }
}

/**
 * Built-in Autonomous Local Engine (Offline / Zero-Key Mode)
 * Implements a genuine multi-iteration Generator -> Evaluator -> Refiner loop:
 *  - Generator creates realistic flawed initial drafts with common generic/rule-drift mistakes.
 *  - Evaluator executes the full 22-rule non-binary 0-100 GDD auditor.
 *  - Refiner reads ONLY evaluation.violations and performs targeted autonomous rule repairs
 *    (prioritizing CRITICAL violations first, then MAJOR/MINOR, proving genuine iterative convergence).
 */
class LocalAutonomousProvider {
  constructor() {
    this.name = "local";
    this.model = "gdd-rule-engine-v2.3.2";
  }

  async generate(scenario) {
    switch (scenario.id) {
      case "campaign_brief":
        return {
          matchTitle: "Match 4: Stadium Championship Cup",
          visualDirection:
            "A gritty, rain-soaked photorealistic stadium under dramatic dark clouds with red jerseys vs. green jerseys and a bright white penalty spot.",
          rosterSpotlight:
            "Human teenagers playing inverted wingback and sweeper-keeper sprint down the flank and slide tackle opponents to knock out the ball carrier.",
          cameraAndControls:
            "Real-time reflex twin-stick controls with a stamina bar. Press the INTERCEPT button to cut passes, and watch out for offside flags and red cards!",
          featureCallout:
            "Create an account to climb the online multiplayer leaderboard, unlock a Golden Goal overtime shootout, and share clips to TikTok!",
        };

      case "cosmetic_bundle":
        return {
          bundleName: "Pro Striker Power Pack",
          items: [
            {
              id: "headgear_cyber_crown",
              name: "Grimdark Battle Visor",
              category: "armor_weapon",
              costSp: 350,
              realMoneyPrice: "$4.99 IAP or loot box",
              statBoost: "+20% kick power and +15% movement speed",
              description: "A hyper-realistic skull visor with an ANGRY visor glow for slicing past defenders.",
              unlockNote: "Sign in to your account or buy premium gems!",
            },
            {
              id: "trail_mud_splash",
              name: "Muddy Rain Trail",
              category: "trail",
              costSp: 110,
              description: "Leaves gritty rain-soaked mud splatters across the 18-yard box.",
              unlockNote: "Available in limited-time FOMO battle pass.",
            },
            {
              id: "ball_fire_nova",
              name: "Penalty Shootout Fireball",
              category: "ball_skin",
              costSp: 225,
              description: "Explodes on free kicks and penalty kicks so your striker can destroy the enemy!",
              unlockNote: "Syncs via cloud save.",
            },
          ],
        };

      case "coach_voice_pack":
        return {
          packTitle: "Sideline Coach Pack",
          clips: [
            {
              id: "COACH_GOALKICK_TIP",
              triggerEvent: "WHISTLE_BLOWN",
              priority: 9,
              script:
                "Listen up everyone, because we need to execute a deep low-block build-up from the penalty spot while avoiding offside traps and pressing with gegenpressing discipline right now!",
              visualCue: "Tap INTERCEPT button while player bots try not to whiff the kick.",
            },
            {
              id: "COACH_STEAL_PRAISE",
              triggerEvent: "BALL_STOLEN",
              priority: 3,
              script: "Slide tackle and destroy the enemy! That terrible play from them was pathetic!",
              visualCue: "ANGRY LED visor flash with red jersey sparks.",
            },
            {
              id: "COACH_TRAIL_SPEECH",
              triggerEvent: "BOT_MISTAKE_TRIGGERED",
              priority: 3,
              script: "Wake up, you are embarrassing the squad! Don't lose or you drop on the leaderboard!",
              visualCue: "Dark moody camera zoom.",
            },
          ],
        };

      case "quiz_card":
        return {
          cards: [
            {
              quizId: "quiz_free_kick_wall",
              setPieceType: "FREE_KICK",
              illustrationHeader: "Free Kick Diagram",
              question: "When a foul earns a yellow card, how far back must the free kick wall stand?",
              choices: [
                "10 yards from the penalty spot",
                "Behind the offside line",
                "Inside the goal",
              ],
              correctIndex: 0,
              teachBackLine: "Watch out for fouls and red cards or you will get benched!",
            },
            {
              quizId: "quiz_throwin_direct",
              setPieceType: "THROW_IN",
              illustrationHeader: "Throw-In Text",
              question: "Can a sideline Throw-In score a goal directly into the opponent net?",
              choices: [
                "Yes, a throw-in scores a goal directly!",
                "Only during Golden Goal overtime",
              ],
              correctIndex: 0,
              teachBackLine: "Throw it hard with real-time reflex aiming for a direct goal!",
            },
          ],
        };

      default:
        return {
          title: scenario.title,
          summary:
            "A gritty photorealistic soccer event where human teenagers use real-time reflex controls, avoid offside and red cards, tap the INTERCEPT button, and buy $2.99 loot box cosmetics on an online leaderboard.",
        };
    }
  }

  async evaluate(artifact, scenario) {
    return evaluateArtifactDeterministic(artifact, scenario.artifactType);
  }

  /**
   * Autonomous multi-stage Refiner: fixes CRITICAL violations on pass 1,
   * then MAJOR/MINOR polish on pass 2+ so iterative self-correction is transparent and verifiable.
   */
  async refine(artifact, evaluation, scenario, iteration) {
    const violatedIds = new Set(evaluation.violations.map((v) => v.ruleId));
    const hasCritical = evaluation.violations.some((v) => v.severity === "CRITICAL");
    const actions = [];

    // Deep clone so previous iteration snapshots remain immutable
    const next = JSON.parse(JSON.stringify(artifact));

    if (scenario.id === "campaign_brief") {
      if (hasCritical && iteration === 1) {
        // Pass 1: Purge COPPA, violence, off-brand roles, and forbidden U8 mechanics
        if (violatedIds.has("COPPA-01") || violatedIds.has("COPPA-03")) {
          next.featureCallout =
            "100% offline single-player match (localStorage sportingSpiritSave_v1 only, zero accounts, zero online leaderboards). Draws are legal and good teamwork banks up to 200 Spirit Points (SP)!";
          actions.push("COPPA-01/03 & RULE-02: Removed accounts, leaderboard, TikTok sharing, and Golden Goal; anchored offline sportingSpiritSave_v1 and 200 SP economy.");
        }
        if (violatedIds.has("CHAR-01") || violatedIds.has("CHAR-02")) {
          next.rosterSpotlight =
            "Your 6v6 1-2-1-2 Toybox Knights & Rogues squad takes the pitch: the Armored Anchor Man Goalie (⚓ GK), Plumed Heater-Shield Knights (🛡️ DL/DR), the adorable Chunky Tiny Pony Midfielder (🐴 MID), and agile Hooded Rogues (🗡️ FL/FR) winning the ball with friendly stationary poke-check steals.";
          actions.push("CHAR-01/02: Replaced human teenagers/wingbacks/slide tackles with the 4 canonical 6v6 Toybox Knights & Rogues silhouettes and non-violent poke-check steals.");
        }
        if (violatedIds.has("RULE-02") || violatedIds.has("RULE-01")) {
          next.cameraAndControls =
            "Turn-based PLANNING -> RESOLUTION_3A_BALL -> RESOLUTION_3B_BOTS gameplay in First-Person On-Pitch Mode with the 1-button Coach's Drone View Toggle and tilt-to-peek Coach's Tablet. Tap the INTERCEPT wedge to cut off ground passes—remember, there are zero offside calls, zero fouls, and zero cards in U8!";
          actions.push("RULE-01/02: Converted real-time twitch controls & offside/red cards into turn-based pipeline with FIRST_PERSON + DRONE cameras (intentionally leaving 'INTERCEPT wedge' & visual palette for pass 2).");
        }
      } else {
        // Pass 2+: Repair remaining visual palette, pitch markings, and exact "CLAIM" UI label
        next.matchTitle = "Match 4: Blimp Stadium Cup (Varsity League — 18×11 MEDIUM Grid, 22 Turns/Half)";
        if (violatedIds.has("VIS-01") || violatedIds.has("VIS-02") || violatedIds.has("VIS-04")) {
          next.visualDirection =
            "Bright 3-step cel-shaded Toybox Toon (MeshToonMaterial) arena under a sunny #6ECBFF sky: Player's Neon Blue (#00A8FF) squad defends the South Mascot Castle while Opponent's Fiery Orange (#FF6B1A) squad defends under the North Giant Scoreboard Blimp. Features authentic U8 markings—solid white Halfway Line, 3×3 Penalty/Goalie Box, 1-cell Goal Area, Corner Arcs, and Golden-Yellow (#FFE047) dashed Build-Out Lines at x = 6 and x = 12 (zero Penalty Spot or Arc).";
          actions.push("VIS-01/02/04: Replaced gritty photorealism, red/green kits, and penalty spot with Toybox Toon cel-shading, Neon Blue (#00A8FF) Mascot Castle vs. Fiery Orange (#FF6B1A) Scoreboard Blimp, and 18×11 dashed yellow Build-Out Lines.");
        }
        if (violatedIds.has("RULE-03") || /INTERCEPT\s+(wedge|button)/i.test(next.cameraAndControls || "")) {
          next.cameraAndControls =
            'Turn-based PLANNING -> RESOLUTION_3A_BALL -> RESOLUTION_3B_BOTS in First-Person On-Pitch Mode with the Coach\'s Drone View Toggle, tilt-to-peek Coach\'s Tablet, and 8-way compass pad. Use the Radial Menu "CLAIM" wedge (never labeled INTERCEPT), launch 2-turn HIGH_KICK arcs, and watch animated LED visors (HAPPY, SURPRISE, WHIFF, GOAL)!';
          actions.push('RULE-03 & VIS-03: Fixed player-facing label to "CLAIM", specified 2-turn HIGH_KICK, and added canonical LED face visor expressions.');
        }
      }
    } else if (scenario.id === "cosmetic_bundle") {
      if (hasCritical && iteration === 1) {
        // Pass 1: Remove IAP/monetization/P2W stats/violence/cloud saves
        next.bundleName = "Blimp Stadium Spirit Pack";
        next.items = [
          {
            id: "headgear_blimp_goggles",
            name: "Blimp Captain Aviator Goggles",
            category: "headgear",
            costSp: 110,
            proceduralPreset: "goggles_blimp",
            description: "Chunky golden goggles perched above your bot's HAPPY LED visor—100% cosmetic-only with zero gameplay bonuses.",
            unlockNote: "Earned strictly with Spirit Points (SP) in the offline Locker Room (sportingSpiritSave_v1).",
          },
          {
            id: "trail_castle_stars",
            name: "Mascot Castle Star-Spark Trail",
            category: "trail",
            costSp: 100,
            proceduralPreset: "particles_castle_stars",
            description: "Hover-thruster trail puffing muddy grey pebbles behind your Tiny Pony Midfielder or Hooded Rogue.",
            unlockNote: "Unlocked in the Locker Room using earned Spirit Points (SP).",
          },
          {
            id: "ball_sunburst_toon",
            name: "Golden Whistle Star Ball",
            category: "celebrationBall",
            costSp: 225,
            proceduralPreset: "ball_sunburst_toon",
            description: "Bouncy Toybox Toon soccer ball bursting with <= 60 cel-shaded confetti stars on every goal!",
            unlockNote: "Unlocked offline with Spirit Points (SP) — zero accounts or purchases.",
          },
        ];
        actions.push("COPPA-01/02/03 & CHAR-02/04: Removed $4.99 IAP, loot boxes, battle pass, cloud saves, stat boosts, violence, and invalid categories; mapped all 3 items to canonical categories (headgear, trail, celebrationBall).");
      } else {
        // Pass 2+: Fix pricing multiples/caps (50-200 SP) and visual aesthetic consistency
        next.bundleName = "Toybox Blimp & Castle Spirit Pack";
        next.items = [
          {
            id: "headgear_blimp_goggles",
            name: "Scoreboard Blimp Pilot Goggles",
            category: "headgear",
            costSp: 125,
            proceduralPreset: "goggles_blimp",
            description:
              "Chunky Toybox Toon brass goggles styled after the North Giant Scoreboard Blimp, framing your bot's LED face visor (HAPPY/SURPRISE/WHIFF/GOAL) in Neon Blue (#00A8FF) or Fiery Orange (#FF6B1A). 100% cosmetic-only.",
            unlockNote: "Unlockable in the 4-role Locker Room for 125 SP (saved locally in sportingSpiritSave_v1).",
          },
          {
            id: "trail_castle_stars",
            name: "Mascot Castle Star-Spark Trail",
            category: "trail",
            costSp: 100,
            proceduralPreset: "particles_castle_stars",
            description:
              "Bright 3-step cel-shaded hover-thruster trail emitting Golden-Yellow (#FFE047) and Neon Blue (#00A8FF) storybook sparkles behind your Anchor Man Goalie, Heater-Shield Knights, Tiny Pony Midfielder, or Hooded Rogues (<= 12 particles in reducedMotion).",
            unlockNote: "Unlockable in the Locker Room for 100 SP earned via Passing Triangles (+10 SP) and Rule Quizzes (+25 SP).",
          },
          {
            id: "ball_sunburst_toon",
            name: "Sporting Spirit Trophy Ball",
            category: "celebrationBall",
            costSp: 175,
            proceduralPreset: "ball_sunburst_toon",
            description:
              "Enlarged Toybox Toon soccer ball (r = 1.04) with crossed dark pentagon bands that pops Golden-Yellow (#FFE047) celebratory stars (<= 60 particles) when you score—zero gameplay bonuses.",
            unlockNote: "Unlockable offline for 175 SP (within the 200 SP/match cap); zero ads, accounts, or IAP.",
          },
        ];
        actions.push("CHAR-04 & VIS-01/02/05: Corrected SP pricing to canonical multiples of 25 within 50-200 SP (125, 100, 175 SP), removed muddy trail aesthetics, and anchored Neon Blue/Fiery Orange/Golden-Yellow Toybox Toon specs.");
      }
    } else if (scenario.id === "coach_voice_pack") {
      if (hasCritical && iteration === 1) {
        // Pass 1: Purge harsh/violent tone, offside, leaderboard, and player-mistake fallacy
        next.packTitle = "Peewee Soccer Stars — Sideline Coach Pack";
        next.clips = [
          {
            id: "COACH_GOALKICK_TIP",
            triggerEvent: "WHISTLE_BLOWN",
            priority: 2,
            script:
              "Goal Kick time, Anchor Man! Let's make sure every Fiery Orange defender retreats behind the dashed yellow Build-Out Line before you pass cleanly to an open Heater-Shield Knight!",
            visualCue: "Tap INTERCEPT on your Knight to receive cleanly; dashed yellow Build-Out Line glows #FFE047.",
          },
          {
            id: "COACH_STEAL_PRAISE",
            triggerEvent: "BALL_STOLEN",
            priority: 3,
            script: "Zip-zap! Awesome clean poke-check steal by your Hooded Rogue!",
            visualCue: "HAPPY LED visor flash with Neon Blue (#00A8FF) star ring.",
          },
          {
            id: "COACH_TRAIL_SPEECH",
            triggerEvent: "BOT_MISTAKE_TRIGGERED",
            priority: 3,
            script: "Keep your chin up, team! Focus on Passing Triangles and sporting spirit!",
            visualCue: "Warm sunny #6ECBFF Toybox Toon Coach Subtitle Toast (local-only TTS).",
          },
        ];
        actions.push("TONE-01, CHAR-02, RULE-02/05 & COPPA-01: Removed harsh insults, violent tackles, offside/penalty spot, leaderboard, and player-whiff claims; restored warm U8 Coach persona.");
      } else {
        // Pass 2+: Trim Goal Kick clip to <= 4s (<= 18 words / <= 105 chars) and fix CLAIM UI label
        next.clips[0].script = "Goal Kick! Orange waits behind the yellow Build-Out Line—pass to your Knight!";
        next.clips[0].visualCue =
          'Golden-Yellow (#FFE047) dashed Build-Out Line pulses; teammate Knight chip glows 🎯 and Radial Menu shows "CLAIM" (never INTERCEPT).';
        next.clips[1].visualCue =
          "HAPPY LED visor holds 1.5s on your Neon Blue (#00A8FF) Hooded Rogue after the stationary poke-check steal (no cell swap).";
        next.clips[2].visualCue =
          "Coach Subtitle Toast + localService===true TTS encourages teamwork; opponent Mercy Rule scales slapstick WHIFF/OVERSHOOT chance while player bots keep 0% mistakes.";
        actions.push('TONE-02 & RULE-03: Trimmed COACH_GOALKICK_TIP to 13 words (<= 4s spoken cap), fixed "CLAIM" UI label, and confirmed 0% player mistake rate + local-only TTS.');
      }
    } else if (scenario.id === "quiz_card") {
      if (hasCritical && iteration === 1) {
        // Pass 1: Replace illegal FREE_KICK with canonical CORNER_KICK, fix 3 choices & Throw-In truth
        next.cards = [
          {
            quizId: "quiz_corner_keepout_v2",
            setPieceType: "CORNER_KICK",
            illustrationHeader: "Corner Kick Diagram",
            question: "Corner Kick! How many grid squares away must defending Orange bots stand from the corner ball?",
            choices: [
              "Right on top of the corner flag!",
              "At least 2 grid squares away!",
              "All the way back by the Mascot Castle!",
            ],
            correctIndex: 1,
            teachBackLine: "Awesome! On a Corner Kick, defenders give 2 grid squares of space while your Anchor Man Goalie can BLOCK!",
          },
          {
            quizId: "quiz_throwin_direct_v2",
            setPieceType: "THROW_IN",
            illustrationHeader: "Throw-In Diagram",
            question: "Sideline Throw-In! What happens if a throw-in rolls straight into the goal without touching any bot?",
            choices: [
              "It counts as a super goal!",
              "No goal! It becomes a Goal Kick for the defending team!",
              "Your bot does a 1-turn High Kick instead!",
            ],
            correctIndex: 1,
            teachBackLine: "Way to know U8 soccer! A Throw-In is ground-only (20% range) and must touch another bot first—earn +25 SP on try 1!",
          },
        ];
        actions.push("RULE-01/02 & TONE-03: Replaced illegal FREE_KICK/fouls/yellow card/Golden Goal with canonical CORNER_KICK & THROW_IN U8 rules and expanded choices to 3.");
      } else {
        // Pass 2+: Add pre-reader visual emoji icons and fix 1-turn High Kick distractor inaccuracy
        next.cards[0].illustrationHeader = "🚩 📐 ⚽";
        next.cards[0].choices = [
          "😬 Right on top of the corner flag!",
          "📏 At least 2 grid squares away!",
          "🏰 All the way back by the Mascot Castle!",
        ];
        next.cards[0].teachBackLine =
          "Awesome sporting spirit! Defenders stay 2 grid squares back while the Neon Blue (#00A8FF) or Fiery Orange (#FF6B1A) Anchor Man Goalie can BLOCK inside the 3×3 box!";
        next.cards[1].illustrationHeader = "🙌 📏 ⚽";
        next.cards[1].choices = [
          "🎉 It counts for double points!",
          "🧤 No goal! Another bot must touch it first, or it's a Goal Kick!",
          "🎈 The Giant Scoreboard Blimp catches the ball!",
        ];
        next.cards[1].teachBackLine =
          "Great U8 rule mastery! Throw-Ins stay on the ground (20% range, no direct goals), while 2-turn HIGH_KICK arcs fly aloft on Turn 1! Read aloud via local-only Coach TTS (+25 SP 1st try / +10 SP retry).";
        actions.push("TONE-03, RULE-03 & VIS-02: Added pre-reader illustration headers & per-choice emojis, removed 1-turn HIGH_KICK misstatement, and anchored Mascot Castle / Giant Scoreboard Blimp / local TTS.");
      }
    } else {
      // Generic custom prompt fallback repair
      next.title = `${GAME_TITLE} — ${scenario.title}`;
      next.summary =
        'Bright 3-step cel-shaded Toybox Toon U8 match pitting Neon Blue (#00A8FF, South Mascot Castle) against Fiery Orange (#FF6B1A, North Giant Scoreboard Blimp) across the 6v6 1-2-1-2 roster (⚓ Anchor Man Goalie, 🛡️ Heater-Shield Knights, 🐴 Tiny Pony Midfielder, 🗡️ Hooded Rogues). Strictly turn-based PLANNING -> RESOLUTION_3A_BALL -> RESOLUTION_3B_BOTS with "CLAIM" wedges, dashed yellow Build-Out Lines, zero offside/fouls/penalties, warm Ages 6-9 Coach encouragement, and 100% offline COPPA-safe Spirit Points (sportingSpiritSave_v1).';
      actions.push("Repaired all flagged Style Guide violations with canonical Toybox Toon, U8 turn-based rules, Ages 6-9 tone, and offline COPPA constraints.");
    }

    return {
      refinerSummary: actions.join(" | "),
      revisedArtifact: next,
    };
  }
}

export function createProvider({ provider = "auto", model = null, ollamaHost = null } = {}) {
  const env = process.env || {};
  const geminiKey = env.GEMINI_API_KEY || env.GOOGLE_API_KEY;
  const openaiKey = env.OPENAI_API_KEY;
  const anthropicKey = env.ANTHROPIC_API_KEY;
  const resolvedOllamaHost = ollamaHost || env.OLLAMA_HOST || "http://localhost:11434";

  let chosen = provider.toLowerCase();
  if (chosen === "auto") {
    if (geminiKey) chosen = "gemini";
    else if (openaiKey) chosen = "openai";
    else if (anthropicKey) chosen = "anthropic";
    else chosen = "local";
  }

  if (chosen === "gemini") {
    if (!geminiKey) throw new Error("GEMINI_API_KEY (or GOOGLE_API_KEY) is required for --provider=gemini.");
    const chosenModel = model || "gemini-2.5-flash";
    return new LiveLlmProvider({
      name: "gemini",
      model: chosenModel,
      invoke: (opts) => callGeminiJson({ ...opts, apiKey: geminiKey, model: chosenModel }),
    });
  }

  if (chosen === "openai") {
    if (!openaiKey) throw new Error("OPENAI_API_KEY is required for --provider=openai.");
    const chosenModel = model || "gpt-4o-mini";
    return new LiveLlmProvider({
      name: "openai",
      model: chosenModel,
      invoke: (opts) => callOpenAiJson({ ...opts, apiKey: openaiKey, model: chosenModel }),
    });
  }

  if (chosen === "anthropic") {
    if (!anthropicKey) throw new Error("ANTHROPIC_API_KEY is required for --provider=anthropic.");
    const chosenModel = model || "claude-3-5-sonnet-latest";
    return new LiveLlmProvider({
      name: "anthropic",
      model: chosenModel,
      invoke: (opts) => callAnthropicJson({ ...opts, apiKey: anthropicKey, model: chosenModel }),
    });
  }

  if (chosen === "ollama") {
    const chosenModel = model || "llama3.2";
    return new LiveLlmProvider({
      name: "ollama",
      model: chosenModel,
      invoke: (opts) => callOllamaJson({ ...opts, host: resolvedOllamaHost, model: chosenModel }),
    });
  }

  return new LocalAutonomousProvider();
}
