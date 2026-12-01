#!/usr/bin/env node
/**
 * Deterministic Headless Soak & Multi-Seed Balance Critic Runner (GDD v2.3.2).
 * CLI: npm run sim:headless -- --density=LOW,MEDIUM,HIGH --turns=100 --seed=42
 * Enforces:
 *   1. Zero crashes, zero bot cell-stacking, zero OOB ball/bots, SP <= 200 cap.
 *   2. Liveness Gate: zero softlocks (ball + owner + setPiece never frozen >= 10 turns).
 *   3. Determinism Gate: byte-identical canonical PGNFile + FNV-1a 32-bit hex hash.
 *   4. Multi-Seed Campaign & Difficulty Monotonicity Gate (ROOKIE win rate >= VARSITY >= ALL_STAR).
 *   5. Zero-Input Anti-Farming & Drill 3 Non-Self-Playing Gate.
 * Owner: Sub-Agent 4 (Telemetry & Balance Critic Agent)
 */

import {
  Action,
  Difficulty,
  EventType,
  GridDensity,
  Phase,
  SP_CONFIG,
  Team,
} from "../src/core/contracts.js";
import { EventBus } from "../src/core/EventBus.js";
import { RNGService } from "../src/core/RNGService.js";
import { GameManager } from "../src/logic/GameManager.js";
import { computeBallSpeedCells, computeBresenhamPath } from "../src/logic/BallLogic.js";
import { isInBounds, posKey } from "../src/logic/GridState.js";
import { decideSimulatedPlayerAction } from "./simPlayerPolicy.js";

function parseArgs(argv) {
  const opts = {
    densities: [GridDensity.LOW, GridDensity.MEDIUM, GridDensity.HIGH],
    turns: 100,
    seed: 42,
    difficulty: Difficulty.VARSITY,
    matrixSeeds: 100,
  };
  for (const arg of argv) {
    if (arg.startsWith("--density=")) {
      opts.densities = arg
        .slice("--density=".length)
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
    } else if (arg.startsWith("--turns=")) {
      opts.turns = Math.max(1, Number.parseInt(arg.slice("--turns=".length), 10) || 100);
    } else if (arg.startsWith("--seed=")) {
      opts.seed = Number.parseInt(arg.slice("--seed=".length), 10) || 42;
    } else if (arg.startsWith("--difficulty=")) {
      opts.difficulty = arg.slice("--difficulty=".length).trim().toUpperCase();
    } else if (arg.startsWith("--matrix-seeds=")) {
      opts.matrixSeeds = Math.max(10, Number.parseInt(arg.slice("--matrix-seeds=".length), 10) || 40);
    }
  }
  return opts;
}

function runSingleSimulation(density, totalTurns, seed, difficulty) {
  const bus = new EventBus();
  const simPlayerRng = new RNGService(seed + 7919);
  const telemetry = {
    goalsPlayer: 0,
    goalsOpponent: 0,
    steals: 0,
    mistakes: 0,
    goalieSaves: 0,
    whistles: 0,
    spAwarded: 0,
    maxFrozenStreak: 0,
    pass1Total: 0,
    pass1Complete: 0,
    pass2Total: 0,
    pass2Complete: 0,
    highKickTotal: 0,
    highKickComplete: 0,
  };

  bus.on(EventType.GOAL_SCORED, ({ scoringTeam }) => {
    if (scoringTeam === Team.PLAYER) telemetry.goalsPlayer += 1;
    else telemetry.goalsOpponent += 1;
  });
  bus.on(EventType.BALL_STOLEN, () => {
    telemetry.steals += 1;
  });
  bus.on(EventType.BOT_MISTAKE_TRIGGERED, () => {
    telemetry.mistakes += 1;
  });
  bus.on(EventType.BALL_GOALIE_SAVED, () => {
    telemetry.goalieSaves += 1;
  });
  bus.on(EventType.WHISTLE_BLOWN, () => {
    telemetry.whistles += 1;
  });
  bus.on(EventType.SPIRIT_POINTS_AWARDED, ({ amount }) => {
    telemetry.spAwarded += amount;
  });

  const gm = new GameManager(bus, { masterSeed: seed });
  const halfLength = Math.ceil(totalTurns / 2);
  gm.startMatch({
    gridDensity: density,
    difficulty,
    masterSeed: seed,
    maxTurnsPerHalf: halfLength,
    skipCoinToss: false,
  });

  gm.resolveCoinToss("HEADS");

  let executed = 0;
  let guard = 0;
  let prevSignature = "";
  let frozenStreak = 0;
  let pendingPass = null;

  while (executed < totalTurns && guard < totalTurns * 3) {
    guard += 1;
    const state = gm.getState();

    if (state.phase === Phase.HALF_TIME) {
      gm.startSecondHalf();
      frozenStreak = 0;
      prevSignature = "";
      pendingPass = null;
      continue;
    }
    if (state.phase === Phase.MATCH_END) {
      break;
    }
    if (state.quiz?.active) {
      gm.answerQuiz(state.quiz.quizId, state.quiz.correctIndex);
    }
    if (state.phase === Phase.PLANNING) {
      for (const bot of state.bots.filter((b) => b.team === Team.PLAYER)) {
        const needsOrder =
          (state.setPiece && state.setPiece.takerBotId === bot.id) ||
          (state.ball.isPossessed && state.ball.ownerBotId === bot.id);
        if (needsOrder) {
          const act = decideSimulatedPlayerAction(state, bot, simPlayerRng);
          if (act.action === Action.PASS || act.action === Action.HIGH_KICK) {
            const targetMate = state.bots.find(
              (m) => m.team === Team.PLAYER && m.id !== bot.id && m.pos.x === act.target.x && m.pos.y === act.target.y
            );
            if (targetMate) {
              const pathLen = computeBresenhamPath(bot.pos, act.target).length;
              const spd = computeBallSpeedCells(state.grid.cols, act.action);
              const kind =
                act.action === Action.HIGH_KICK ? "highKick" : Math.ceil(pathLen / spd) <= 1 ? "pass1" : "pass2";
              pendingPass = { kind, receiverId: targetMate.id };
              telemetry[`${kind}Total`] += 1;
            }
          }
          gm.queueAction(act);
        }
      }

      gm.executeRound();
      executed += 1;

      const s = gm.getState();
      if (pendingPass && !s.ball.inFlight) {
        if (s.ball.isPossessed && s.ball.ownerBotId === pendingPass.receiverId) {
          telemetry[`${pendingPass.kind}Complete`] += 1;
        }
        pendingPass = null;
      }

      const occupied = new Set(s.bots.map((b) => posKey(b.pos)));
      if (occupied.size !== s.bots.length) {
        throw new Error(`[${density}] Cell-stacking detected at turn ${s.turn}!`);
      }

      for (const b of s.bots) {
        if (!isInBounds(s.grid, b.pos)) {
          throw new Error(`[${density}] Bot ${b.id} out of bounds at (${b.pos.x}, ${b.pos.y})!`);
        }
      }

      if (!isInBounds(s.grid, s.ball.pos)) {
        throw new Error(`[${density}] Ball out of bounds at (${s.ball.pos.x}, ${s.ball.pos.y})!`);
      }

      if (s.matchSpEarned > SP_CONFIG.MATCH_HARD_CAP) {
        throw new Error(`[${density}] Match SP exceeded hard cap (${s.matchSpEarned})!`);
      }

      const sig = `${s.ball.pos.x},${s.ball.pos.y}|${s.ball.ownerBotId}|${s.setPiece?.type ?? "NONE"}|${s.ball.inFlight}`;
      if (sig === prevSignature) {
        frozenStreak += 1;
        telemetry.maxFrozenStreak = Math.max(telemetry.maxFrozenStreak, frozenStreak);
        if (frozenStreak >= 10) {
          throw new Error(`[${density}] Liveness softlock detected at turn ${s.turn} (sig=${sig})!`);
        }
      } else {
        frozenStreak = 0;
        prevSignature = sig;
      }
    }
  }

  const pgnFile = gm.pgnLogger.getPGNFile();
  const canonical = gm.pgnLogger.serializeCanonical();
  return {
    density,
    turnsSimulated: executed,
    finalScore: gm.getState().score,
    matchSpEarned: gm.getState().matchSpEarned,
    pgnHash: pgnFile.hash,
    canonical,
    telemetry,
  };
}

function verifyZeroInputAndDrill3Gates() {
  // 1. Drill 3 with zero input must NOT auto-complete or decrement clock while waiting on player Throw-In
  const bus = new EventBus();
  const gm = new GameManager(bus, { masterSeed: 42 });
  gm.startMatch({
    mode: "DRILL",
    modeId: "drill_3_highkick",
    gridDensity: GridDensity.MEDIUM,
    difficulty: Difficulty.ROOKIE,
    maxTurnsPerHalf: 5,
    skipCoinToss: true,
  });
  gm.executeRound();
  if (gm.didMeetDrillObjective() || gm.getState().turnsLeft !== 5) {
    throw new Error("[FAIL] Drill 3 zero-input check failed (self-completed or decremented clock on stalled restart)!");
  }

  // 2. Audit A4: Zero-input AND WAIT-spam Free Play matches MUST genuinely reach MATCH_END (non-vacuous!) and bank 0 SP
  for (const label of ["ZERO_INPUT", "WAIT_SPAM"]) {
    const fp = new GameManager(new EventBus(), { masterSeed: 42 });
    fp.startMatch({
      mode: "FREE_PLAY",
      gridDensity: GridDensity.LOW,
      difficulty: Difficulty.ROOKIE,
      maxTurnsPerHalf: 6,
      skipCoinToss: true,
      kickoffTeam: Team.PLAYER,
    });
    let guard = 0;
    while (fp.getState().phase !== Phase.MATCH_END && guard++ < 80) {
      const s = fp.getState();
      if (s.phase === Phase.HALF_TIME) fp.startSecondHalf();
      else if (s.phase === Phase.PLANNING) {
        if (label === "WAIT_SPAM") {
          const pBot = s.bots.find((b) => b.id === "P_DL");
          fp.queueAction({ botId: pBot.id, action: Action.WAIT, target: { ...pBot.pos }, isExplicitPlayerInput: true });
        }
        fp.executeRound();
      }
    }
    if (fp.getState().phase !== Phase.MATCH_END) {
      throw new Error(`[FAIL] ${label} Free Play match never reached MATCH_END (stuck in ${fp.getState().phase})!`);
    }
    if (fp.getBankableMatchSp() !== 0) {
      throw new Error(`[FAIL] ${label} Free Play banked ${fp.getBankableMatchSp()} SP (expected 0)!`);
    }
  }
}

function verifyCampaignBalanceMatrix(seedCount) {
  const tiers = [
    { name: "M1-2 LOW/ROOKIE", density: GridDensity.LOW, difficulty: Difficulty.ROOKIE, turns: 36 },
    { name: "M3-4 MED/VARSITY", density: GridDensity.MEDIUM, difficulty: Difficulty.VARSITY, turns: 44 },
    { name: "M5   HIGH/ALL_STAR", density: GridDensity.HIGH, difficulty: Difficulty.ALL_STAR, turns: 52 },
  ];

  const stats = [];
  const passAgg = { pass1T: 0, pass1C: 0, pass2T: 0, pass2C: 0, highT: 0, highC: 0 };
  for (const tier of tiers) {
    let wins = 0;
    let draws = 0;
    let losses = 0;
    let zeroZero = 0;
    let goalsP = 0;
    let goalsO = 0;

    for (let s = 1; s <= seedCount; s += 1) {
      const r = runSingleSimulation(tier.density, tier.turns, s, tier.difficulty);
      goalsP += r.finalScore.player;
      goalsO += r.finalScore.opponent;
      passAgg.pass1T += r.telemetry.pass1Total;
      passAgg.pass1C += r.telemetry.pass1Complete;
      passAgg.pass2T += r.telemetry.pass2Total;
      passAgg.pass2C += r.telemetry.pass2Complete;
      passAgg.highT += r.telemetry.highKickTotal;
      passAgg.highC += r.telemetry.highKickComplete;
      if (r.finalScore.player > r.finalScore.opponent) wins += 1;
      else if (r.finalScore.player < r.finalScore.opponent) losses += 1;
      else draws += 1;
      if (r.finalScore.player === 0 && r.finalScore.opponent === 0) zeroZero += 1;
    }

    const winRate = wins / seedCount;
    const zzRate = zeroZero / seedCount;
    stats.push({ ...tier, wins, draws, losses, winRate, zzRate, avgP: goalsP / seedCount, avgO: goalsO / seedCount });
    console.log(
      `[CRITIC] ${tier.name} (${seedCount} seeds) | W/D/L=${wins}/${draws}/${losses} (${(winRate * 100).toFixed(0)}% W) | 0-0=${(zzRate * 100).toFixed(0)}% | Goals P/O=${(goalsP / seedCount).toFixed(2)}/${(goalsO / seedCount).toFixed(2)}`
    );
  }

  // Audit #9 N1: Pass completion telemetry & non-regression guard across flight lengths
  const p1Rate = passAgg.pass1T ? passAgg.pass1C / passAgg.pass1T : 1;
  const p2Rate = passAgg.pass2T ? passAgg.pass2C / passAgg.pass2T : 1;
  const hkRate = passAgg.highT ? passAgg.highC / passAgg.highT : 1;
  console.log(
    `[CRITIC] Pass Completion | 1-turn PASS=${(p1Rate * 100).toFixed(1)}% (${passAgg.pass1C}/${passAgg.pass1T}) | 2-turn PASS=${(p2Rate * 100).toFixed(1)}% (${passAgg.pass2C}/${passAgg.pass2T}) | 2-turn HIGH_KICK=${(hkRate * 100).toFixed(1)}% (${passAgg.highC}/${passAgg.highT})`
  );
  if (passAgg.pass2T >= 10 && p2Rate < 0.6) {
    throw new Error(`[FAIL] 2-turn PASS completion regressed to ${(p2Rate * 100).toFixed(1)}% (< 60%)!`);
  }
  if (passAgg.highT >= 10 && hkRate < 0.5) {
    throw new Error(`[FAIL] 2-turn HIGH_KICK completion regressed to ${(hkRate * 100).toFixed(1)}% (< 50%)!`);
  }

  // Critic Pass/Fail Thresholds (Audit A4 & GDD v2.3.2 §6):
  // 1. Strict monotonic campaign progression: M1-2 >= M3-4 >= M5
  if (!(stats[0].winRate >= stats[1].winRate && stats[1].winRate >= stats[2].winRate)) {
    throw new Error(
      `[FAIL] Non-monotonic campaign difficulty curve: M1=${(stats[0].winRate * 100).toFixed(1)}%, M3=${(stats[1].winRate * 100).toFixed(1)}%, M5=${(stats[2].winRate * 100).toFixed(1)}% (expected M1 >= M3 >= M5)!`
    );
  }
  // 2. Rookie must be welcoming (50%..85% W), Mid-Season must be competitive (<= 75% W, >= 8% L, >= 8 pts below M1),
  //    and Championship must be winnable (>= 28% W, no frustrating wall)
  if (stats[0].winRate < 0.5 || stats[0].winRate > 0.85) {
    throw new Error(
      `[FAIL] M1-2 LOW/ROOKIE win rate out of band [50%..85%]: ${(stats[0].winRate * 100).toFixed(1)}%`
    );
  }
  if (stats[1].winRate > 0.75) {
    throw new Error(
      `[FAIL] M3-4 MED/VARSITY win rate too easy (> 75% ceiling): ${(stats[1].winRate * 100).toFixed(1)}%`
    );
  }
  if (stats[1].losses / seedCount < 0.08) {
    throw new Error(
      `[FAIL] M3-4 MED/VARSITY loss rate too low (< 8%): ${((stats[1].losses / seedCount) * 100).toFixed(1)}%`
    );
  }
  if (stats[0].winRate - stats[1].winRate < 0.08) {
    throw new Error(
      `[FAIL] M1-to-M3 campaign progression gap too flat: M1=${(stats[0].winRate * 100).toFixed(1)}%, M3=${(stats[1].winRate * 100).toFixed(1)}% (need >= 8 pts)`
    );
  }
  if (stats[2].winRate < 0.28) {
    throw new Error(`[FAIL] M5 HIGH/ALL_STAR win rate too punishing: ${(stats[2].winRate * 100).toFixed(1)}% (< 28%)`);
  }
  // 3. No tier may have excessive 0-0 deadlock (> 35%)
  for (const st of stats) {
    if (st.zzRate > 0.35) {
      throw new Error(`[FAIL] Excessive 0-0 deadlock on ${st.name}: ${(st.zzRate * 100).toFixed(1)}%`);
    }
  }

  // 4. Audit #5 C2: Same-grid difficulty tier separation across ALL 3 grid sizes on an INDEPENDENT seed range (1001..1000+seedCount)
  // Requires meaningful >= 8 percentage-point separation between ROOKIE, VARSITY, and ALL_STAR on every pitch!
  const sameGridConfigs = [
    { density: GridDensity.LOW, turns: 36 },
    { density: GridDensity.MEDIUM, turns: 44 },
    { density: GridDensity.HIGH, turns: 52 },
  ];
  const seedOffset = 1000;
  for (const cfg of sameGridConfigs) {
    const rates = {};
    for (const diff of [Difficulty.ROOKIE, Difficulty.VARSITY, Difficulty.ALL_STAR]) {
      let wins = 0;
      for (let s = 1; s <= seedCount; s += 1) {
        const r = runSingleSimulation(cfg.density, cfg.turns, seedOffset + s, diff);
        if (r.finalScore.player > r.finalScore.opponent) wins += 1;
      }
      rates[diff] = wins / seedCount;
    }
    console.log(
      `[CRITIC] Same-Grid ${cfg.density.padEnd(6)} (seeds ${seedOffset + 1}-${seedOffset + seedCount}) | ROOKIE=${(rates.ROOKIE * 100).toFixed(0)}% | VARSITY=${(rates.VARSITY * 100).toFixed(0)}% | ALL_STAR=${(rates.ALL_STAR * 100).toFixed(0)}%`
    );
    const gapRV = rates.ROOKIE - rates.VARSITY;
    const gapVA = rates.VARSITY - rates.ALL_STAR;
    if (gapRV < 0.08 || gapVA < 0.08) {
      throw new Error(
        `[FAIL] Insufficient same-grid difficulty separation on ${cfg.density}: ROOKIE=${(rates.ROOKIE * 100).toFixed(1)}%, VARSITY=${(rates.VARSITY * 100).toFixed(1)}%, ALL_STAR=${(rates.ALL_STAR * 100).toFixed(1)}% (need >= 8 pts between adjacent tiers)!`
      );
    }
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  console.log(
    `[simRunner] Running deterministic soak: densities=${opts.densities.join(",")} turns=${opts.turns} seed=${opts.seed} difficulty=${opts.difficulty}`
  );

  verifyZeroInputAndDrill3Gates();

  for (const density of opts.densities) {
    const runA = runSingleSimulation(density, opts.turns, opts.seed, opts.difficulty);
    const runB = runSingleSimulation(density, opts.turns, opts.seed, opts.difficulty);

    if (runA.pgnHash !== runB.pgnHash || runA.canonical !== runB.canonical) {
      console.error(
        `[FAIL] Non-deterministic PGN output on ${density}! hashA=${runA.pgnHash} hashB=${runB.pgnHash}`
      );
      process.exit(1);
    }

    const totalGoals = runA.finalScore.player + runA.finalScore.opponent;
    if (opts.turns >= 50 && totalGoals < 1) {
      console.error(
        `[FAIL] Balance deadlock on ${density}: 0-0 across ${runA.turnsSimulated} active turns!`
      );
      process.exit(1);
    }

    console.log(
      `[PASS] ${density.padEnd(6)} | turns=${runA.turnsSimulated} | score=${runA.finalScore.player}-${runA.finalScore.opponent} | saves=${runA.telemetry.goalieSaves} | steals=${runA.telemetry.steals} | mistakes=${runA.telemetry.mistakes} | whistles=${runA.telemetry.whistles} | maxFreeze=${runA.telemetry.maxFrozenStreak} | SP=${runA.matchSpEarned} | hash=${runA.pgnHash}`
    );
  }

  verifyCampaignBalanceMatrix(opts.matrixSeeds);

  console.log("[simRunner] All soak, determinism, liveness, non-self-playing, anti-farming, and campaign balance gates PASSED.");
}

main();
