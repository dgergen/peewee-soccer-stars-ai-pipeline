/**
 * Pipeline Stage 3 — Automated COPPA-Compliant Offline Audio (.wav) & Manifest Compiler
 * Synthesizes local PCM WAV stinger clips directly from AI-approved coach_voice_pack clips
 * and updates public/assets/audio/manifest.json so AudioManager.js loads them with zero cloud TTS.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const SAMPLE_RATE = 22050;

const CLIP_MOTIFS = {
  COACH_GOALKICK_TIP: [
    { freq: 523.25, dur: 0.11, gap: 0.02, wave: "triangle" },
    { freq: 659.25, dur: 0.11, gap: 0.02, wave: "triangle" },
    { freq: 783.99, dur: 0.18, gap: 0.03, wave: "sine" },
  ],
  COACH_STEAL_PRAISE: [
    { freq: 587.33, dur: 0.08, gap: 0.015, wave: "sine" },
    { freq: 880.0, dur: 0.09, gap: 0.015, wave: "triangle" },
    { freq: 1174.66, dur: 0.16, gap: 0.02, wave: "sine" },
  ],
  COACH_TRAIL_SPEECH: [
    { freq: 392.0, dur: 0.12, gap: 0.02, wave: "sine" },
    { freq: 493.88, dur: 0.12, gap: 0.02, wave: "sine" },
    { freq: 587.33, dur: 0.12, gap: 0.02, wave: "triangle" },
    { freq: 659.25, dur: 0.22, gap: 0.03, wave: "sine" },
  ],
};

function sampleWave(phase, wave) {
  if (wave === "triangle") {
    return (2 / Math.PI) * Math.asin(Math.sin(phase));
  }
  return Math.sin(phase);
}

function synthesizeWavBuffer(notes) {
  const totalSec = notes.reduce((sum, n) => sum + n.dur + n.gap, 0.04);
  const numSamples = Math.ceil(totalSec * SAMPLE_RATE);
  const pcm = new Int16Array(numSamples);

  let cursor = 0;
  for (const note of notes) {
    const noteSamples = Math.floor(note.dur * SAMPLE_RATE);
    const gapSamples = Math.floor(note.gap * SAMPLE_RATE);
    const attack = Math.max(1, Math.floor(noteSamples * 0.08));
    const release = Math.max(1, Math.floor(noteSamples * 0.25));

    for (let i = 0; i < noteSamples && cursor + i < numSamples; i += 1) {
      let env = 1.0;
      if (i < attack) env = i / attack;
      else if (i > noteSamples - release) env = Math.max(0, (noteSamples - i) / release);

      const t = i / SAMPLE_RATE;
      const fundamental = sampleWave(2 * Math.PI * note.freq * t, note.wave);
      const harmonic = 0.22 * Math.sin(2 * Math.PI * note.freq * 2 * t);
      const val = Math.max(-1, Math.min(1, (fundamental + harmonic) * env * 0.42));
      pcm[cursor + i] = Math.round(val * 32767);
    }
    cursor += noteSamples + gapSamples;
  }

  const dataByteLength = pcm.length * 2;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + dataByteLength, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16); // PCM fmt chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(1, 22); // Mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28); // Byte rate
  header.writeUInt16LE(2, 32); // Block align
  header.writeUInt16LE(16, 34); // Bits per sample
  header.write("data", 36, "ascii");
  header.writeUInt32LE(dataByteLength, 40);

  const dataBuf = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  return {
    wav: Buffer.concat([header, dataBuf]),
    durationMs: Math.round((numSamples / SAMPLE_RATE) * 1000),
    samples: numSamples,
  };
}

export function compileAudioAssetsStage({ rootDir, contentArtifacts, log = console.log }) {
  const stageStart = performance.now();
  const audioDir = path.join(rootDir, "public", "assets", "audio");
  fs.mkdirSync(audioDir, { recursive: true });

  const clips = contentArtifacts?.coach_voice_pack?.clips || [];
  const manifest = {};
  const compiledClips = [];

  log(`[Stage 3/5] Automated Offline Audio (.wav) Compiler -> public/assets/audio/`);

  for (const clip of clips) {
    const safeId = clip.id.toLowerCase().replace(/[^a-z0-9_]/g, "_");
    const fileName = `${safeId}.wav`;
    const motif = CLIP_MOTIFS[clip.id] || CLIP_MOTIFS.COACH_GOALKICK_TIP;
    const { wav, durationMs, samples } = synthesizeWavBuffer(motif);
    const absPath = path.join(audioDir, fileName);
    fs.writeFileSync(absPath, wav);

    const sha256 = crypto.createHash("sha256").update(wav).digest("hex").slice(0, 16);
    manifest[clip.id] = fileName;
    compiledClips.push({
      voiceId: clip.id,
      triggerEvent: clip.triggerEvent,
      priority: clip.priority,
      script: clip.script,
      file: `public/assets/audio/${fileName}`,
      bytes: wav.length,
      durationMs,
      samples,
      sha256,
    });
    log(`  ✓ ${fileName.padEnd(28)} | ${wav.length} bytes | ${durationMs}ms | sha256:${sha256}`);
  }

  const manifestPath = path.join(audioDir, "manifest.json");
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  log(`  ✓ Updated public/assets/audio/manifest.json (${Object.keys(manifest).length} offline audio clips)`);

  return {
    stage: "COMPILE_AUDIO_ASSETS",
    elapsedMs: Math.round(performance.now() - stageStart),
    audioManifest: "public/assets/audio/manifest.json",
    clips: compiledClips,
    totalBytes: compiledClips.reduce((sum, c) => sum + c.bytes, 0),
  };
}
