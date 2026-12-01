import {
  BASE_FORMATIONS,
  BOT_ID_SUFFIX,
  BOT_ROLE_ORDER,
  BotRole,
  GRID_CONFIGS,
  GridDensity,
  Team,
} from "../core/contracts.js";

/**
 * Multi-Density Grid Geometry & Coordinate Conversions (100% Pure Logic).
 * Owner: Sub-Agent 2 (Grid Physics & U8 Heuristic Agent)
 */

export function getGridConfig(density = GridDensity.MEDIUM) {
  const cfg = GRID_CONFIGS[density];
  if (!cfg) {
    throw new Error(`GridState: Unknown grid density "${density}"`);
  }
  return cfg;
}

export function chebyshevDist(a, b) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

export function isInBounds(grid, pos) {
  return (
    Number.isInteger(pos.x) &&
    Number.isInteger(pos.y) &&
    pos.x >= 0 &&
    pos.x < grid.cols &&
    pos.y >= 0 &&
    pos.y < grid.rows
  );
}

export function clampInBounds(grid, pos) {
  return {
    x: Math.max(0, Math.min(grid.cols - 1, Math.trunc(pos.x))),
    y: Math.max(0, Math.min(grid.rows - 1, Math.trunc(pos.y))),
  };
}

export function getGoalRowBounds(grid) {
  const centerRow = Math.floor(grid.rows / 2);
  return {
    centerRow,
    min: centerRow - 1,
    max: centerRow + 1,
  };
}

export function isGoalApertureRow(grid, y) {
  const { min, max } = getGoalRowBounds(grid);
  return y >= min && y <= max;
}

export function getGoalieBox(grid, team) {
  const { min, max } = getGoalRowBounds(grid);
  if (team === Team.PLAYER) {
    return { xMin: 0, xMax: 2, yMin: min, yMax: max };
  }
  return { xMin: grid.cols - 3, xMax: grid.cols - 1, yMin: min, yMax: max };
}

export function isInGoalieBox(grid, pos, team) {
  const box = getGoalieBox(grid, team);
  return pos.x >= box.xMin && pos.x <= box.xMax && pos.y >= box.yMin && pos.y <= box.yMax;
}

export function isProjectedGoalPoint(grid, pos, attackingTeam = null) {
  if (!isGoalApertureRow(grid, pos.y)) return false;
  if (attackingTeam === Team.PLAYER) return pos.x === grid.cols;
  if (attackingTeam === Team.OPPONENT) return pos.x === -1;
  return pos.x === -1 || pos.x === grid.cols;
}

export function getMidfieldX(grid) {
  return grid.cols / 2;
}

/**
 * Authentic U8 Peewee Build-Out Line X-index (exact integer grid column boundary
 * equidistant between the kicking team's 3x3 Penalty Area edge and the Halfway Line):
 *   LOW (14 cols):    Player = 5, Opponent = 9
 *   MEDIUM (18 cols): Player = 6, Opponent = 12
 *   HIGH (22 cols):   Player = 7, Opponent = 15
 * On Player Goal Kick, defending Opponents must stay at x >= buildOutX.
 * On Opponent Goal Kick, defending Players must stay at x <= buildOutX - 1.
 */
export function getBuildOutLineX(grid, kickingTeam) {
  const midX = getMidfieldX(grid);
  if (kickingTeam === Team.PLAYER) {
    return Math.round((3 + midX) / 2);
  }
  return Math.round((grid.cols - 3 + midX) / 2);
}

export function gridToWorld(grid, cell, altitude = 0) {
  const worldLength = grid.worldLength ?? 100;
  const worldWidth = grid.worldWidth ?? 100;
  const cellSizeX = worldLength / grid.cols;
  const cellSizeZ = worldWidth / grid.rows;
  return {
    worldX: (cell.x + 0.5) * cellSizeX,
    worldY: altitude === 1 ? 3.5 : 0.0,
    worldZ: (cell.y + 0.5) * cellSizeZ,
  };
}

export function worldToGrid(grid, worldX, worldZ) {
  const worldLength = grid.worldLength ?? 100;
  const worldWidth = grid.worldWidth ?? 100;
  const cellSizeX = worldLength / grid.cols;
  const cellSizeZ = worldWidth / grid.rows;
  const x = Math.floor(worldX / cellSizeX);
  const y = Math.floor(worldZ / cellSizeZ);
  return clampInBounds(grid, { x, y });
}

export function mirrorPosition(grid, pos) {
  return {
    x: grid.cols - 1 - pos.x,
    y: grid.rows - 1 - pos.y,
  };
}

export function getKickoffFormation(density, team) {
  const cfg = getGridConfig(density);
  const base = BASE_FORMATIONS[density];
  const result = {};
  for (const role of BOT_ROLE_ORDER) {
    const p = base[role];
    result[role] = team === Team.PLAYER ? { x: p.x, y: p.y } : mirrorPosition(cfg, p);
  }
  return result;
}

export function createInitialBots(density) {
  const bots = [];
  for (const team of [Team.PLAYER, Team.OPPONENT]) {
    const prefix = team === Team.PLAYER ? "P" : "O";
    const formation = getKickoffFormation(density, team);
    for (const role of BOT_ROLE_ORDER) {
      bots.push({
        id: `${prefix}_${BOT_ID_SUFFIX[role]}`,
        team,
        role,
        pos: { ...formation[role] },
        isGoalie: role === BotRole.GOALIE,
        isPlayerControlled: team === Team.PLAYER,
        isInterceptPositioned: false,
        queuedAction: null,
        defaultIntent: null,
      });
    }
  }
  return bots;
}

export function posKey(pos) {
  return `${pos.x},${pos.y}`;
}

export function oppositeTeam(team) {
  return team === Team.PLAYER ? Team.OPPONENT : Team.PLAYER;
}

export function isBotInRoleZone(grid, bot) {
  const midX = getMidfieldX(grid);
  if (bot.role === BotRole.GOALIE) {
    return isInGoalieBox(grid, bot.pos, bot.team);
  }
  if (bot.role === BotRole.MIDFIELDER) {
    return Math.abs(bot.pos.x - midX) <= 2;
  }
  if (bot.team === Team.PLAYER) {
    if (bot.role === BotRole.DEFENDER_L || bot.role === BotRole.DEFENDER_R) {
      return bot.pos.x < midX;
    }
    return bot.pos.x >= midX;
  }
  // Opponent mirrored
  if (bot.role === BotRole.DEFENDER_L || bot.role === BotRole.DEFENDER_R) {
    return bot.pos.x >= midX;
  }
  return bot.pos.x < midX;
}
