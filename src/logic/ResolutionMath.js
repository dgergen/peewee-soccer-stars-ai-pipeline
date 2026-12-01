import {
  Action,
  DIFFICULTY_PARAMS,
  EventType,
  GOALIE_SAVE_THRESHOLDS,
  PLAYER_OUTFIELD_INTERCEPT_THRESHOLD,
  Phase,
  SetPieceType,
  Team,
} from "../core/contracts.js";
import {
  chebyshevDist,
  clampInBounds,
  getGoalRowBounds,
  isGoalApertureRow,
  isInBounds,
  isInGoalieBox,
  oppositeTeam,
  posKey,
} from "./GridState.js";
import {
  assertBallInBounds,
  hasGoalieSaveRolled,
  initiateBallFlight,
  isBallReleasingAction,
  markGoalieSaveRolled,
  resetGoalieSaveRolled,
  takeFlightStepSlice,
} from "./BallLogic.js";
import {
  FindEmptyAdjacentNode,
  canBotSteal,
  getBotAtPos,
  getBotById,
  sortBotsByInitiative,
} from "./BotLogic.js";
import { createSetPiece, isCellLegalDuringSetPiece } from "./SetPieceLogic.js";
import { evaluateMistake } from "./MistakeEngine.js";

/**
 * Deterministic Turn Resolution Pipeline (Steps 5–8: Mistake Engine, Intercept Pre-Pos,
 * Sub-Phase 3A Ball Flight + Precedence + Momentum, Sub-Phase 3B Bots + Steals + Goalie Box).
 * Owner: Sub-Agent 2 (Grid Physics & U8 Heuristic Agent)
 */

function isBotMovingAway(actionMap, bot) {
  const act = actionMap.get(bot.id);
  if (!act || act.action !== Action.MOVE) return false;
  return act.target.x !== bot.pos.x || act.target.y !== bot.pos.y;
}

function updatePassChain(ball, receiverBot, flightAction) {
  if (
    receiverBot.team === Team.PLAYER &&
    (flightAction === Action.PASS || flightAction === Action.HIGH_KICK)
  ) {
    if (!ball.passChainBotIds.includes(receiverBot.id)) {
      ball.passChainBotIds.push(receiverBot.id);
    }
  } else {
    ball.passChainBotIds = [receiverBot.id];
  }
}

function assignPossession(ball, bot, clearUntouched = true) {
  ball.isPossessed = true;
  ball.ownerBotId = bot.id;
  ball.pos = { x: bot.pos.x, y: bot.pos.y };
  ball.altitude = 0;
  ball.lastTouchTeam = bot.team;
  ball.inFlight = false;
  ball.flightAction = null;
  ball.flightPath = [];
  ball.flightTurnsRemaining = 0;
  ball.looseCoverBotId = null;
  resetGoalieSaveRolled(ball);
  if (clearUntouched) {
    ball.isUntouchedThrowIn = false;
  }
}

/**
 * Checks Goal / Endline OOB / Sideline OOB in strict Spec §6.3 precedence.
 * Returns { stopped: boolean, nextSetPiece: SetPieceState | null, goalScored: boolean }.
 */
function checkBoundaryPrecedence(gameState, nextCell, eventBus) {
  const { grid, ball, score, rules } = gameState;
  const lastTeam = ball.lastTouchTeam ?? Team.PLAYER;

  // Priority 1 — Goal (y in goal aperture, altitude <= 1, x < 0 or x >= cols)
  if ((nextCell.x < 0 || nextCell.x >= grid.cols) && isGoalApertureRow(grid, nextCell.y) && ball.altitude <= 1) {
    ball.inFlight = false;
    ball.flightAction = null;
    ball.flightPath = [];
    ball.flightTurnsRemaining = 0;
    ball.isPossessed = false;
    ball.ownerBotId = null;
    resetGoalieSaveRolled(ball);
    // Keep ball.pos strictly in-bounds
    ball.pos = clampInBounds(grid, ball.pos);

    const defendingTeam = nextCell.x < 0 ? Team.PLAYER : Team.OPPONENT;

    // Untouched THROW_IN crossing goal -> GOAL_KICK (cannot score directly)
    if (ball.isUntouchedThrowIn && !rules.throwInCanScoreDirectly) {
      ball.isUntouchedThrowIn = false;
      const sp = createSetPiece(SetPieceType.GOAL_KICK, defendingTeam, nextCell, gameState);
      if (eventBus) {
        eventBus.emit(EventType.WHISTLE_BLOWN, {
          setPiece: sp,
          crossPoint: { x: nextCell.x, y: nextCell.y },
        });
      }
      return { stopped: true, nextSetPiece: sp, goalScored: false, scoringTeam: null };
    }

    // Award Goal (ownGoalsEnabled === true)
    const scoringTeam = nextCell.x >= grid.cols ? Team.PLAYER : Team.OPPONENT;
    const ownGoal = lastTeam !== scoringTeam;
    if (scoringTeam === Team.PLAYER) {
      score.player += 1;
    } else {
      score.opponent += 1;
    }

    if (eventBus) {
      eventBus.emit(EventType.GOAL_SCORED, {
        scoringTeam,
        crossPoint: { x: nextCell.x, y: nextCell.y },
        ownGoal,
        score: { ...score },
      });
    }

    const kickoffTeam = oppositeTeam(scoringTeam);
    const sp = createSetPiece(SetPieceType.KICKOFF, kickoffTeam, null, gameState);
    return { stopped: true, nextSetPiece: sp, goalScored: true, scoringTeam };
  }

  // Priority 2 — Endline OOB (Beats Sideline on diagonal corner exits)
  if (nextCell.x < 0 || nextCell.x >= grid.cols) {
    ball.inFlight = false;
    ball.flightAction = null;
    ball.flightPath = [];
    ball.flightTurnsRemaining = 0;
    ball.isPossessed = false;
    ball.ownerBotId = null;
    ball.isUntouchedThrowIn = false;
    resetGoalieSaveRolled(ball);
    ball.pos = clampInBounds(grid, ball.pos);

    let spType;
    let spTeam;
    if (nextCell.x >= grid.cols) {
      // Opponent's defended endline
      if (lastTeam === Team.PLAYER) {
        spType = SetPieceType.GOAL_KICK;
        spTeam = Team.OPPONENT;
      } else {
        spType = SetPieceType.CORNER_KICK;
        spTeam = Team.PLAYER;
      }
    } else {
      // Player's defended endline (x < 0)
      if (lastTeam === Team.OPPONENT) {
        spType = SetPieceType.GOAL_KICK;
        spTeam = Team.PLAYER;
      } else {
        spType = SetPieceType.CORNER_KICK;
        spTeam = Team.OPPONENT;
      }
    }

    const sp = createSetPiece(spType, spTeam, nextCell, gameState);
    if (eventBus) {
      eventBus.emit(EventType.WHISTLE_BLOWN, {
        setPiece: sp,
        crossPoint: { x: nextCell.x, y: nextCell.y },
      });
    }
    return { stopped: true, nextSetPiece: sp, goalScored: false, scoringTeam: null };
  }

  // Priority 3 — Sideline OOB (0 <= x < cols, y < 0 or y >= rows)
  if (nextCell.y < 0 || nextCell.y >= grid.rows) {
    ball.inFlight = false;
    ball.flightAction = null;
    ball.flightPath = [];
    ball.flightTurnsRemaining = 0;
    ball.isPossessed = false;
    ball.ownerBotId = null;
    ball.isUntouchedThrowIn = false;
    resetGoalieSaveRolled(ball);
    ball.pos = clampInBounds(grid, ball.pos);

    const throwTeam = oppositeTeam(lastTeam);
    const clampedSideline = {
      x: Math.max(0, Math.min(grid.cols - 1, ball.pos.x)),
      y: nextCell.y < 0 ? 0 : grid.rows - 1,
    };
    const sp = createSetPiece(SetPieceType.THROW_IN, throwTeam, clampedSideline, gameState);
    if (eventBus) {
      eventBus.emit(EventType.WHISTLE_BLOWN, {
        setPiece: sp,
        crossPoint: { x: nextCell.x, y: nextCell.y },
      });
    }
    return { stopped: true, nextSetPiece: sp, goalScored: false, scoringTeam: null };
  }

  return { stopped: false, nextSetPiece: null, goalScored: false, scoringTeam: null };
}

/**
 * Resolves Steps 5, 6, 7 (Sub-Phase 3A), and 8 (Sub-Phase 3B) deterministically.
 */
export function resolveTurnSteps(gameState, committedActions, rng, eventBus = null) {
  const { grid, bots, ball, half, turn, difficulty } = gameState;
  const actionMap = new Map();
  for (const act of committedActions) {
    actionMap.set(act.botId, { ...act, target: { ...act.target } });
  }

  let triggeredSetPiece = null;
  let goalScored = false;
  let scoringTeam = null;
  let mistakeOccurred = false;
  let stealOccurred = false;
  let stealTeam = null;
  let passCompletedAction = null;

  // =========================================================================
  // STEP 5: MISTAKE ENGINE (Opponent ball-releasing actions ONLY)
  // =========================================================================
  for (const bot of bots) {
    const act = actionMap.get(bot.id);
    if (!act) continue;
    const res = evaluateMistake(gameState, bot, act, rng);
    if (res.triggered) {
      mistakeOccurred = true;
      actionMap.set(bot.id, res.action);
      if (res.dropLoose && ball.ownerBotId === bot.id) {
        ball.isPossessed = false;
        ball.ownerBotId = null;
        ball.altitude = 0;
        ball.passChainBotIds = [];
        // Critical softlock fix: if a set-piece taker drops the ball loose, clear active setPiece so play resumes
        if (gameState.setPiece && gameState.setPiece.takerBotId === bot.id) {
          gameState.setPiece = null;
        }
      }
      if (eventBus) {
        eventBus.emit(EventType.BOT_MISTAKE_TRIGGERED, {
          botId: bot.id,
          mistake: res.mistakeType,
          pos: { ...bot.pos },
        });
      }
    }
  }

  // =========================================================================
  // STEP 6: INTERCEPT PRE-POSITIONING (Before Sub-Phase 3A Ball Flight)
  // =========================================================================
  // Prioritize explicit player CLAIM orders ahead of unprogrammed teammate default intents
  const interceptOrder = sortBotsByInitiative(bots, ball.pos, rng, half, turn).sort((a, b) => {
    const aExp = Boolean(actionMap.get(a.id)?.isExplicitPlayerInput && actionMap.get(a.id)?.action === Action.INTERCEPT);
    const bExp = Boolean(actionMap.get(b.id)?.isExplicitPlayerInput && actionMap.get(b.id)?.action === Action.INTERCEPT);
    if (aExp !== bExp) return aExp ? -1 : 1;
    return 0;
  });
  for (const bot of interceptOrder) {
    const act = actionMap.get(bot.id);
    if (!act || act.action !== Action.INTERCEPT) continue;
    const target = act.target;
    if (!isInBounds(grid, target)) continue;
    if (chebyshevDist(bot.pos, target) > 1) continue;
    if (bot.isGoalie && !isInGoalieBox(grid, target, bot.team)) continue;

    const occupiedKeys = new Set(bots.filter((b) => b.id !== bot.id).map((b) => posKey(b.pos)));
    const from = { ...bot.pos };
    let dest = target;

    if (occupiedKeys.has(posKey(target))) {
      const fb = FindEmptyAdjacentNode(grid, target, occupiedKeys, bot.team, bot.isGoalie, gameState.setPiece);
      if (fb) {
        dest = fb.pos;
        if (eventBus) {
          eventBus.emit(EventType.BOT_COLLISION_FALLBACK, {
            botId: bot.id,
            intended: { ...target },
            actual: { ...dest },
            fallbackRing: fb.ring,
          });
        }
      } else {
        dest = from;
        if (eventBus) {
          eventBus.emit(EventType.BOT_COLLISION_FALLBACK, {
            botId: bot.id,
            intended: { ...target },
            actual: { ...from },
            fallbackRing: 0,
          });
        }
      }
    }

    bot.pos = { ...dest };
    bot.isInterceptPositioned = true;
    if (eventBus && (from.x !== dest.x || from.y !== dest.y)) {
      eventBus.emit(EventType.BOT_MOVED, {
        botId: bot.id,
        from,
        to: { ...dest },
        reason: "INTERCEPT_PREPOS",
      });
    }
  }

  // =========================================================================
  // STEP 7: SUB-PHASE 3A — BALL RESOLUTION
  // =========================================================================
  const prevPhaseFor3A = gameState.phase;
  gameState.phase = Phase.RESOLUTION_3A_BALL;
  if (eventBus) {
    eventBus.emit(EventType.PHASE_CHANGED, {
      previous: prevPhaseFor3A,
      next: Phase.RESOLUTION_3A_BALL,
      setPiece: gameState.setPiece,
    });
  }

  // Track whether the ball was ALREADY mid-flight before this turn's kick launch
  const wasAlreadyInFlight = ball.inFlight;

  // Launch ball if carrier queued a ball-releasing action
  if (ball.isPossessed && ball.ownerBotId) {
    const carrier = getBotById(bots, ball.ownerBotId);
    const carrierAct = carrier ? actionMap.get(carrier.id) : null;
    if (carrier && carrierAct && isBallReleasingAction(carrierAct.action)) {
      // Set piece completes once taker executes its restart kick/throw
      if (gameState.setPiece && gameState.setPiece.takerBotId === carrier.id) {
        gameState.setPiece = null;
      }
      initiateBallFlight(ball, carrier, carrierAct.action, carrierAct.target, grid);
      if (eventBus) {
        eventBus.emit(EventType.BALL_RELEASED, {
          sourceBotId: carrier.id,
          action: carrierAct.action,
          source: { ...carrier.pos },
          target: { ...carrierAct.target },
          altitude: ball.altitude,
        });
      }
    } else if (carrier && carrierAct && gameState.setPiece && gameState.setPiece.takerBotId === carrier.id && carrierAct.action === Action.MOVE) {
      // Kickoff taker dribbling clears kickoff set piece
      gameState.setPiece = null;
    }
  }

  // Walk active ball flight
  if (ball.inFlight) {
    const currentFlightAction = ball.flightAction;
    const flightStartPos = { ...ball.pos };
    const { cells, landingAltitude } = takeFlightStepSlice(ball);
    let stopped = false;

    // Fix: If the ball was ALREADY mid-pass at flightStartPos and a bot stepped directly onto flightStartPos
    // via CLAIM (Action.INTERCEPT) in Step 6, let them intercept/claim it cleanly before the ball flies off!
    if (wasAlreadyInFlight && landingAltitude === 0) {
      const startClaimer = getBotAtPos(bots, flightStartPos);
      if (startClaimer && startClaimer.isInterceptPositioned) {
        const enemyTeam = oppositeTeam(startClaimer.team);
        const enemyGoalie = bots.find((g) => g.team === enemyTeam && g.isGoalie);
        const blockedByEnemyBox =
          enemyGoalie &&
          isInGoalieBox(grid, flightStartPos, enemyTeam) &&
          isInGoalieBox(grid, enemyGoalie.pos, enemyTeam);

        if (!blockedByEnemyBox) {
          if (startClaimer.team === ball.lastTouchTeam) {
            updatePassChain(ball, startClaimer, currentFlightAction);
            passCompletedAction = currentFlightAction;
          } else {
            ball.passChainBotIds = [startClaimer.id];
          }
          assignPossession(ball, startClaimer, true);
          if (eventBus) {
            eventBus.emit(EventType.BALL_INTERCEPTED, {
              botId: startClaimer.id,
              pos: { ...startClaimer.pos },
              roll: 1000,
            });
            eventBus.emit(EventType.BALL_SETTLED, {
              pos: { ...ball.pos },
              isLoose: false,
              ownerBotId: startClaimer.id,
            });
          }
          stopped = true;
        }
      }
    }

    for (let i = 0; !stopped && i < cells.length; i += 1) {
      const nextCell = cells[i];
      const isFinalStepOfFlight = i === cells.length - 1 && ball.flightPath.length === 0 && ball.flightTurnsRemaining === 0;

      // Strict Boundary Precedence: Goal > Endline OOB > Sideline OOB
      const boundary = checkBoundaryPrecedence(gameState, nextCell, eventBus);
      if (boundary.stopped) {
        stopped = true;
        triggeredSetPiece = boundary.nextSetPiece;
        goalScored = boundary.goalScored;
        scoringTeam = boundary.scoringTeam;
        break;
      }

      // Move ball to nextCell (strictly in-bounds)
      const prevBallPos = { ...ball.pos };
      ball.pos = { x: nextCell.x, y: nextCell.y };
      if (eventBus) {
        eventBus.emit(EventType.BALL_MOVED_CELL, {
          from: prevBallPos,
          to: { ...ball.pos },
          altitude: ball.altitude,
        });
      }

      // 1. Defending Goalie 3x3 Box Save Check (resolved by which team's 3x3 box nextCell enters, incl. own-goal protection)
      const boxTeam = isInGoalieBox(grid, nextCell, Team.PLAYER)
        ? Team.PLAYER
        : isInGoalieBox(grid, nextCell, Team.OPPONENT)
          ? Team.OPPONENT
          : null;
      const defGoalie = boxTeam ? bots.find((b) => b.team === boxTeam && b.isGoalie) : null;
      if (defGoalie && isInGoalieBox(grid, defGoalie.pos, boxTeam)) {
        const isOwnTeamKick = ball.lastTouchTeam === boxTeam;
        if (defGoalie.pos.x === nextCell.x && defGoalie.pos.y === nextCell.y) {
          // Exact cell = 100% automatic save regardless of altitude (including stopping accidental own-goal shots)
          assignPossession(ball, defGoalie, true);
          ball.passChainBotIds = [defGoalie.id];
          if (eventBus) {
            eventBus.emit(EventType.BALL_GOALIE_SAVED, {
              goalieBotId: defGoalie.id,
              pos: { ...defGoalie.pos },
              roll: 1000,
              saveType: "EXACT",
            });
            eventBus.emit(EventType.BALL_SETTLED, {
              pos: { ...ball.pos },
              isLoose: false,
              ownerBotId: defGoalie.id,
            });
          }
          stopped = true;
          break;
        } else if (!isOwnTeamKick && !hasGoalieSaveRolled(ball)) {
          markGoalieSaveRolled(ball);
          const goalieAct = actionMap.get(defGoalie.id);
          const isBlocking = goalieAct?.action === Action.BLOCK;
          const roll = rng.rollInt(1, 1000, "goalie", half, turn, defGoalie.id, 0);
          const baseThreshold =
            ball.altitude === 0
              ? isBlocking
                ? GOALIE_SAVE_THRESHOLDS.GROUND_BLOCK
                : GOALIE_SAVE_THRESHOLDS.GROUND_DEFAULT
              : isBlocking
                ? GOALIE_SAVE_THRESHOLDS.AIR_BLOCK
                : GOALIE_SAVE_THRESHOLDS.AIR_DEFAULT;
          const diffOffset =
            defGoalie.team === Team.OPPONENT
              ? (DIFFICULTY_PARAMS[difficulty]?.goalieSaveOffset ?? 0)
              : 0;
          const threshold = Math.max(100, Math.min(900, baseThreshold + diffOffset));

          if (roll > threshold) {
            const saveType = ball.altitude === 0 ? "BOX_GROUND" : "BOX_AIRBORNE";
            // Audit #7 R2: Diving tip-over parry on a hard shot (top roll band >= 880) deflects past post for a Corner Kick!
            if (currentFlightAction === Action.SHOOT && roll >= 880) {
              ball.lastTouchTeam = boxTeam;
              const { min: goalMin, max: goalMax, centerRow } = getGoalRowBounds(grid);
              const parryTarget = {
                x: boxTeam === Team.OPPONENT ? grid.cols : -1,
                y: nextCell.y <= centerRow ? Math.max(0, goalMin - 1) : Math.min(grid.rows - 1, goalMax + 1),
              };
              if (eventBus) {
                eventBus.emit(EventType.BALL_GOALIE_SAVED, {
                  goalieBotId: defGoalie.id,
                  pos: { ...defGoalie.pos },
                  roll,
                  saveType,
                });
              }
              const parryBoundary = checkBoundaryPrecedence(gameState, parryTarget, eventBus);
              triggeredSetPiece = parryBoundary.nextSetPiece;
              stopped = true;
              break;
            }
            assignPossession(ball, defGoalie, true);
            ball.passChainBotIds = [defGoalie.id];
            if (eventBus) {
              eventBus.emit(EventType.BALL_GOALIE_SAVED, {
                goalieBotId: defGoalie.id,
                pos: { ...defGoalie.pos },
                roll,
                saveType,
              });
              eventBus.emit(EventType.BALL_SETTLED, {
                pos: { ...ball.pos },
                isLoose: false,
                ownerBotId: defGoalie.id,
              });
            }
            stopped = true;
            break;
          }
        }
      }

      // 2. Cell Occupant Check (Teammate Reception / Intentional Intercept / Opponent Outfield Intercept)
      const occupant = getBotAtPos(bots, nextCell);
      if (occupant) {
        const isTeammate = occupant.team === ball.lastTouchTeam;
        const occupantAct = actionMap.get(occupant.id);

        if (isTeammate) {
          // Ground intermediate cell occupied by teammate queued for INTERCEPT => 100% clean claim
          if (
            ball.altitude === 0 &&
            (occupant.isInterceptPositioned || occupantAct?.action === Action.INTERCEPT)
          ) {
            updatePassChain(ball, occupant, currentFlightAction);
            assignPossession(ball, occupant, true);
            passCompletedAction = currentFlightAction;
            if (eventBus) {
              eventBus.emit(EventType.BALL_INTERCEPTED, {
                botId: occupant.id,
                pos: { ...occupant.pos },
              });
              eventBus.emit(EventType.BALL_SETTLED, {
                pos: { ...ball.pos },
                isLoose: false,
                ownerBotId: occupant.id,
              });
            }
            stopped = true;
            break;
          }
          // Final ground target occupied by non-MOVE-away teammate => 100% clean reception
          if (isFinalStepOfFlight && ball.altitude === 0 && !isBotMovingAway(actionMap, occupant)) {
            updatePassChain(ball, occupant, currentFlightAction);
            assignPossession(ball, occupant, true);
            passCompletedAction = currentFlightAction;
            if (eventBus) {
              eventBus.emit(EventType.BALL_SETTLED, {
                pos: { ...ball.pos },
                isLoose: false,
                ownerBotId: occupant.id,
              });
            }
            stopped = true;
            break;
          }
        } else {
          // Opponent outfield interception (difficulty-scaled ground; 20% air)
          // Note: if defender explicitly pre-positioned via INTERCEPT on ground ball, guaranteed cut-off
          if (ball.altitude === 0 && occupant.isInterceptPositioned) {
            assignPossession(ball, occupant, true);
            ball.passChainBotIds = [occupant.id];
            if (eventBus) {
              eventBus.emit(EventType.BALL_INTERCEPTED, {
                botId: occupant.id,
                pos: { ...occupant.pos },
                roll: 1000,
              });
              eventBus.emit(EventType.BALL_SETTLED, {
                pos: { ...ball.pos },
                isLoose: false,
                ownerBotId: occupant.id,
              });
            }
            stopped = true;
            break;
          }

          const roll = rng.rollInt(1, 1000, "interception", half, turn, occupant.id, i);
          let threshold;
          if (ball.altitude === 1) {
            threshold = 800; // 20% airborne across all difficulties
          } else if (occupant.team === Team.OPPONENT) {
            threshold = DIFFICULTY_PARAMS[difficulty].groundInterceptRollThreshold;
          } else {
            threshold = PLAYER_OUTFIELD_INTERCEPT_THRESHOLD; // 65% player outfield ground intercept
          }

          if (roll > threshold) {
            // Audit #7 R2 & #9 N2: Flank lunge deflection (outside central goal corridor, roll >= 820) knocks ball out over nearest touchline for a Throw-In!
            const onFlank = !isGoalApertureRow(grid, nextCell.y);
            if (ball.altitude === 0 && onFlank && roll >= 820) {
              ball.lastTouchTeam = occupant.team;
              const { centerRow } = getGoalRowBounds(grid);
              const deflectTarget = {
                x: nextCell.x,
                y: nextCell.y < centerRow ? -1 : grid.rows,
              };
              if (eventBus) {
                eventBus.emit(EventType.BALL_INTERCEPTED, {
                  botId: occupant.id,
                  pos: { ...occupant.pos },
                  roll,
                });
              }
              const deflectBoundary = checkBoundaryPrecedence(gameState, deflectTarget, eventBus);
              triggeredSetPiece = deflectBoundary.nextSetPiece;
              stopped = true;
              break;
            }
            assignPossession(ball, occupant, true);
            ball.passChainBotIds = [occupant.id];
            if (eventBus) {
              eventBus.emit(EventType.BALL_INTERCEPTED, {
                botId: occupant.id,
                pos: { ...occupant.pos },
                roll,
              });
              eventBus.emit(EventType.BALL_SETTLED, {
                pos: { ...ball.pos },
                isLoose: false,
                ownerBotId: occupant.id,
              });
            }
            stopped = true;
            break;
          }
        }
      }
    }

    // 3. Flight Completion, Lead-Pass Reception Into Space, & +1 Loose-Ball Momentum
    if (!stopped && ball.flightPath.length === 0 && ball.flightTurnsRemaining === 0) {
      ball.inFlight = false;
      ball.flightAction = null;
      resetGoalieSaveRolled(ball);

      if (ball.altitude === 0 && !ball.isPossessed) {
        // Lead Pass into Space (Audit 7b) & Active CLAIM Hold:
        // If a teammate is queued to MOVE directly into ball.pos OR an INTERCEPT ("CLAIM") bot is waiting within
        // dist <= 1 of ball.pos, hold the ball at ball.pos (no +1 overshoot) so Step 8d/8e claims it cleanly!
        const leadRunnerIncoming =
          (currentFlightAction === Action.PASS || currentFlightAction === Action.HIGH_KICK) &&
          bots.some((b) => {
            if (b.team !== ball.lastTouchTeam) return false;
            const act = actionMap.get(b.id);
            return (
              act?.action === Action.MOVE &&
              act.target.x === ball.pos.x &&
              act.target.y === ball.pos.y
            );
          });

        const claimerWaitingNearby = bots.some((b) => {
          if (!b.isInterceptPositioned) return false;
          if (chebyshevDist(b.pos, ball.pos) > 1) return false;
          const enemyTeam = oppositeTeam(b.team);
          const enemyGoalie = bots.find((g) => g.team === enemyTeam && g.isGoalie);
          return !(
            enemyGoalie &&
            isInGoalieBox(grid, ball.pos, enemyTeam) &&
            isInGoalieBox(grid, enemyGoalie.pos, enemyTeam)
          );
        });

        if (leadRunnerIncoming || claimerWaitingNearby) {
          if (eventBus) {
            eventBus.emit(EventType.BALL_SETTLED, {
              pos: { ...ball.pos },
              isLoose: true,
              ownerBotId: null,
            });
          }
        } else {
          const momCell = {
            x: ball.pos.x + ball.lastVector.dx,
            y: ball.pos.y + ball.lastVector.dy,
          };

          if (ball.lastVector.dx !== 0 || ball.lastVector.dy !== 0) {
            const momBoundary = checkBoundaryPrecedence(gameState, momCell, eventBus);
            if (momBoundary.stopped) {
              triggeredSetPiece = momBoundary.nextSetPiece;
              goalScored = momBoundary.goalScored;
              scoringTeam = momBoundary.scoringTeam;
              stopped = true;
            } else {
              const prevPos = { ...ball.pos };
              ball.pos = { x: momCell.x, y: momCell.y };
              if (eventBus) {
                eventBus.emit(EventType.BALL_MOVED_CELL, {
                  from: prevPos,
                  to: { ...ball.pos },
                  altitude: 0,
                });
              }

              // Check momentum cell occupancy (ignoring bots queued to MOVE away)
              const momOcc = getBotAtPos(bots, momCell);
              if (momOcc && !isBotMovingAway(actionMap, momOcc)) {
                const isTeammate = momOcc.team === ball.lastTouchTeam;
                if (isTeammate) {
                  // Loose-ball momentum claim does not count as clean passing triangle
                  assignPossession(ball, momOcc, true);
                  ball.passChainBotIds = [momOcc.id];
                  if (eventBus) {
                    eventBus.emit(EventType.BALL_SETTLED, {
                      pos: { ...ball.pos },
                      isLoose: false,
                      ownerBotId: momOcc.id,
                    });
                  }
                } else {
                  const isDefGoalieExact =
                    momOcc.isGoalie && isInGoalieBox(grid, momOcc.pos, momOcc.team);
                  const roll = isDefGoalieExact
                    ? 1000
                    : rng.rollInt(1, 1000, "interception", half, turn, momOcc.id, 99);
                  const threshold =
                    momOcc.team === Team.OPPONENT
                      ? DIFFICULTY_PARAMS[difficulty].groundInterceptRollThreshold
                      : PLAYER_OUTFIELD_INTERCEPT_THRESHOLD;
                  if (isDefGoalieExact || momOcc.isInterceptPositioned || roll > threshold) {
                    assignPossession(ball, momOcc, true);
                    ball.passChainBotIds = [momOcc.id];
                    if (eventBus) {
                      eventBus.emit(EventType.BALL_INTERCEPTED, {
                        botId: momOcc.id,
                        pos: { ...momOcc.pos },
                        roll,
                      });
                      eventBus.emit(EventType.BALL_SETTLED, {
                        pos: { ...ball.pos },
                        isLoose: false,
                        ownerBotId: momOcc.id,
                      });
                    }
                  } else if (eventBus) {
                    eventBus.emit(EventType.BALL_SETTLED, {
                      pos: { ...ball.pos },
                      isLoose: true,
                      ownerBotId: null,
                    });
                  }
                }
              } else if (eventBus) {
                eventBus.emit(EventType.BALL_SETTLED, {
                  pos: { ...ball.pos },
                  isLoose: true,
                  ownerBotId: null,
                });
              }
            }
          } else if (eventBus) {
            eventBus.emit(EventType.BALL_SETTLED, {
              pos: { ...ball.pos },
              isLoose: true,
              ownerBotId: null,
            });
          }
        }
      }
    }
  }

  assertBallInBounds(grid, ball);

  // If Goal or OOB Whistle stopped play in 3A, skip 3B bot movement
  if (triggeredSetPiece) {
    return {
      triggeredSetPiece,
      goalScored,
      scoringTeam,
      mistakeOccurred,
      stealOccurred,
      stealTeam,
      passCompletedAction,
    };
  }

  // =========================================================================
  // STEP 8: SUB-PHASE 3B — BOT MOVEMENT, STEALS, & LOOSE BALL CLAIMS
  // =========================================================================
  gameState.phase = Phase.RESOLUTION_3B_BOTS;
  if (eventBus) {
    eventBus.emit(EventType.PHASE_CHANGED, {
      previous: Phase.RESOLUTION_3A_BALL,
      next: Phase.RESOLUTION_3B_BOTS,
      setPiece: gameState.setPiece,
    });
  }

  const initiativeOrder = sortBotsByInitiative(bots, ball.pos, rng, half, turn);

  // 8a. STEAL resolution (stationary poke-check, zero cell swap)
  for (const bot of initiativeOrder) {
    const act = actionMap.get(bot.id);
    if (!act || act.action !== Action.STEAL) continue;
    if (!canBotSteal(gameState, bot)) continue;

    const victimId = ball.ownerBotId;
    assignPossession(ball, bot, true);
    ball.canBeStolen = false;
    ball.stealCooldownUntilTurn = turn + 2;
    ball.passChainBotIds = [bot.id];
    stealOccurred = true;
    stealTeam = bot.team;

    if (eventBus) {
      eventBus.emit(EventType.BALL_STOLEN, {
        stealerBotId: bot.id,
        victimBotId: victimId,
        pos: { ...bot.pos },
      });
    }
  }

  // 8b. MOVE resolution (skip bots pre-positioned in Step 6)
  for (const bot of initiativeOrder) {
    if (bot.isInterceptPositioned) continue;
    const act = actionMap.get(bot.id);
    if (!act || act.action !== Action.MOVE) continue;

    const intended = act.target;
    if (!isInBounds(grid, intended) || chebyshevDist(bot.pos, intended) !== 1) continue;
    if (bot.isGoalie && !isInGoalieBox(grid, intended, bot.team)) continue;
    if (gameState.setPiece && !isCellLegalDuringSetPiece(grid, bot, intended, gameState.setPiece)) continue;

    const occupiedKeys = new Set(bots.filter((b) => b.id !== bot.id).map((b) => posKey(b.pos)));
    const from = { ...bot.pos };
    let dest = intended;
    let reason = "MOVE";

    if (occupiedKeys.has(posKey(intended))) {
      const fb = FindEmptyAdjacentNode(grid, intended, occupiedKeys, bot.team, bot.isGoalie, gameState.setPiece);
      if (fb) {
        dest = fb.pos;
        reason = "COLLISION_FALLBACK";
        if (eventBus) {
          eventBus.emit(EventType.BOT_COLLISION_FALLBACK, {
            botId: bot.id,
            intended: { ...intended },
            actual: { ...dest },
            fallbackRing: fb.ring,
          });
        }
      } else {
        dest = from;
        if (eventBus) {
          eventBus.emit(EventType.BOT_COLLISION_FALLBACK, {
            botId: bot.id,
            intended: { ...intended },
            actual: { ...from },
            fallbackRing: 0,
          });
        }
      }
    }

    bot.pos = { ...dest };
    if (eventBus && (from.x !== dest.x || from.y !== dest.y)) {
      eventBus.emit(EventType.BOT_MOVED, {
        botId: bot.id,
        from,
        to: { ...dest },
        reason,
      });
    }

    // Ball follows carrier
    if (ball.isPossessed && ball.ownerBotId === bot.id) {
      ball.pos = { ...bot.pos };
    } else if (
      !ball.isPossessed &&
      !ball.inFlight &&
      ball.altitude === 0 &&
      bot.pos.x === ball.pos.x &&
      bot.pos.y === ball.pos.y
    ) {
      // Spec §6.1 Step 8: MOVE onto loose ball sets looseCoverBotId WITHOUT claiming
      ball.looseCoverBotId = bot.id;
    }
  }

  // 8c. Defending Goalie 3x3 Box Loose-Ball Auto-Claim (protects box loose balls)
  if (!ball.isPossessed && !ball.inFlight && ball.altitude === 0) {
    for (const team of [Team.PLAYER, Team.OPPONENT]) {
      const goalie = bots.find((b) => b.team === team && b.isGoalie);
      if (
        goalie &&
        isInGoalieBox(grid, ball.pos, team) &&
        isInGoalieBox(grid, goalie.pos, team)
      ) {
        assignPossession(ball, goalie, true);
        ball.passChainBotIds = [goalie.id];
        if (eventBus) {
          eventBus.emit(EventType.BOT_CLAIMED_LOOSE, {
            botId: goalie.id,
            pos: { ...goalie.pos },
          });
          eventBus.emit(EventType.BALL_SETTLED, {
            pos: { ...ball.pos },
            isLoose: false,
            ownerBotId: goalie.id,
          });
        }
        break;
      }
    }
  }

  // 8d. Loose-Ball INTERCEPT Claims (initiative order, prioritizing explicit player CLAIM orders)
  if (!ball.isPossessed && !ball.inFlight && ball.altitude === 0) {
    const claimOrder = [...initiativeOrder].sort((a, b) => {
      const aExp = Boolean(actionMap.get(a.id)?.isExplicitPlayerInput && actionMap.get(a.id)?.action === Action.INTERCEPT);
      const bExp = Boolean(actionMap.get(b.id)?.isExplicitPlayerInput && actionMap.get(b.id)?.action === Action.INTERCEPT);
      if (aExp !== bExp) return aExp ? -1 : 1;
      return 0;
    });
    for (const bot of claimOrder) {
      const act = actionMap.get(bot.id);
      if (!act || act.action !== Action.INTERCEPT) continue;
      if (chebyshevDist(bot.pos, ball.pos) <= 1) {
        // Cannot claim if ball is protected in opposing goalie's box (already handled above if goalie inside)
        const enemyTeam = oppositeTeam(bot.team);
        const enemyGoalie = bots.find((b) => b.team === enemyTeam && b.isGoalie);
        if (
          enemyGoalie &&
          isInGoalieBox(grid, ball.pos, enemyTeam) &&
          isInGoalieBox(grid, enemyGoalie.pos, enemyTeam)
        ) {
          continue;
        }
        assignPossession(ball, bot, true);
        ball.passChainBotIds = [bot.id];
        if (eventBus) {
          eventBus.emit(EventType.BOT_CLAIMED_LOOSE, {
            botId: bot.id,
            pos: { ...bot.pos },
          });
          eventBus.emit(EventType.BALL_SETTLED, {
            pos: { ...ball.pos },
            isLoose: false,
            ownerBotId: bot.id,
          });
        }
        break;
      }
    }
  }

  // 8e. Uncontested MOVE Loose-Ball Claim (GDD v2.3.2: MOVE onto loose ball claims if uncontested by Goalie Box / INTERCEPT)
  if (!ball.isPossessed && !ball.inFlight && ball.altitude === 0 && ball.looseCoverBotId) {
    const coverBot = getBotById(bots, ball.looseCoverBotId);
    if (coverBot && coverBot.pos.x === ball.pos.x && coverBot.pos.y === ball.pos.y) {
      const enemyTeam = oppositeTeam(coverBot.team);
      const enemyGoalie = bots.find((b) => b.team === enemyTeam && b.isGoalie);
      const blockedByEnemyBox =
        enemyGoalie &&
        isInGoalieBox(grid, ball.pos, enemyTeam) &&
        isInGoalieBox(grid, enemyGoalie.pos, enemyTeam);

      if (!blockedByEnemyBox) {
        const prevTeam = ball.lastTouchTeam;
        const wasTeamLeadPass = prevTeam === coverBot.team && ball.passChainBotIds.length > 0;
        assignPossession(ball, coverBot, true);
        if (wasTeamLeadPass) {
          if (!ball.passChainBotIds.includes(coverBot.id)) {
            ball.passChainBotIds.push(coverBot.id);
          }
          if (!passCompletedAction) {
            passCompletedAction = Action.PASS;
          }
        } else {
          ball.passChainBotIds = [coverBot.id];
        }
        if (eventBus) {
          eventBus.emit(EventType.BOT_CLAIMED_LOOSE, {
            botId: coverBot.id,
            pos: { ...coverBot.pos },
          });
          eventBus.emit(EventType.BALL_SETTLED, {
            pos: { ...ball.pos },
            isLoose: false,
            ownerBotId: coverBot.id,
          });
        }
      }
    }
  }

  assertBallInBounds(grid, ball);

  return {
    triggeredSetPiece,
    goalScored,
    scoringTeam,
    mistakeOccurred,
    stealOccurred,
    stealTeam,
    passCompletedAction,
  };
}
