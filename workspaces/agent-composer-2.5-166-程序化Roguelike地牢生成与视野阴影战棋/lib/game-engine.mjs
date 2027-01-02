import { generateDungeon, stringSeed } from "./dungeon-gen.mjs";
import { GEN_MODE, TILE, MAP_W, MAP_H, isWalkable } from "./tiles.mjs";
import { createRng } from "./rng.mjs";
import { computeFov, defaultBlocksLight, updateExplored } from "./fov.mjs";
import { findPath, nextStepToward } from "./pathfind.mjs";
import { createEnemy, planIntent, ENEMY_KIND } from "./enemies.mjs";
import {
  tickFireSpread,
  igniteCell,
  tickPoisonClouds,
  addPoisonCloud,
  CELL_FLAG,
} from "./elements.mjs";
import {
  applyKnockback,
  playerAttack,
  resolveEnemyIntent,
  environmentalTick,
} from "./combat.mjs";

export const ITEM = {
  POTION: "potion",
  FIRE_BOMB: "fireBomb",
  OIL_FLASK: "oilFlask",
  POISON_FLASK: "poisonFlask",
  REVEAL: "reveal",
  BLINK: "blink",
};

export function newGame(opts = {}) {
  const seed = opts.seed ?? (Math.random() * 1e9) | 0;
  const mode = opts.mode ?? GEN_MODE.HYBRID;
  const floor = opts.floor ?? 1;
  const dungeon = generateDungeon(mode, seed, { recordSteps: true });
  const rng = createRng(seed + floor * 999);
  const enemies = spawnEnemies(dungeon, rng, floor);
  const player = {
    x: dungeon.playerStart.x,
    y: dungeon.playerStart.y,
    hp: 24 + floor * 2,
    maxHp: 24 + floor * 2,
    xp: 0,
    weapon: { id: "hammer", dmg: 5, knock: 1 },
    hotbar: [ITEM.POTION, ITEM.FIRE_BOMB, ITEM.OIL_FLASK, ITEM.POISON_FLASK, ITEM.REVEAL, ITEM.BLINK],
    gold: 0,
  };
  const cellFlags = new Uint8Array(MAP_W * MAP_H);
  return {
    seed,
    mode,
    floor,
    dungeon,
    grid: dungeon.grid,
    player,
    enemies,
    clouds: [],
    cellFlags,
    explored: new Uint8Array(MAP_W * MAP_H),
    visible: new Uint8Array(MAP_W * MAP_H),
    turn: 1,
    logs: ["ShadowCrawl — 进入地牢"],
    gameOver: false,
    victory: false,
  };
}

export function bootstrapState(state) {
  planAllIntents(state);
  refreshVision(state);
  return state;
}

function spawnEnemies(dungeon, rng, floor) {
  const kinds = Object.values(ENEMY_KIND);
  const enemies = [];
  const start = dungeon.playerStart;
  for (let i = 0; i < 3 + floor; i++) {
    for (let t = 0; t < 80; t++) {
      const x = rng.int(1, dungeon.width - 2);
      const y = rng.int(1, dungeon.height - 2);
      if (!isWalkable(dungeon.grid[y][x])) continue;
      if (Math.abs(x - start.x) + Math.abs(y - start.y) < 10) continue;
      const kind = rng.pick(kinds);
      enemies.push(createEnemy(kind, x, y, floor));
      break;
    }
  }
  return enemies;
}

function occupied(state, ignoreId = null) {
  return (x, y) => {
    if (state.player.x === x && state.player.y === y) return true;
    return state.enemies.some((e) => e.hp > 0 && e.id !== ignoreId && e.x === x && e.y === y);
  };
}

export function refreshVision(state) {
  const blocks = defaultBlocksLight(state.grid);
  const radius = 9 + Math.min(3, state.floor);
  state.visible = computeFov(state.grid, state.player.x, state.player.y, radius, blocks);
  updateExplored(state.explored, state.visible);
}

export function planAllIntents(state) {
  const occ = occupied(state);
  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    planIntent(e, state.player, state.grid, occ);
  }
}

export function playerWait(state) {
  endPlayerTurn(state);
}

export function tryPlayerMove(state, dx, dy) {
  const nx = state.player.x + dx;
  const ny = state.player.y + dy;
  if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= state.grid.length) return false;
  if (!isWalkable(state.grid[ny][nx])) return false;
  const foe = state.enemies.find((e) => e.hp > 0 && e.x === nx && e.y === ny);
  if (foe) {
    const res = playerAttack(state.player, foe, {
      dmg: state.player.weapon.dmg,
      knockback: state.player.weapon.knock,
      fire: state.player.weapon.id === "flameBlade",
    });
    state.logs.push(`挥砍 ${foe.kind} -${res.dmg}`);
    if (res.kb) {
      applyKnockback(state.grid, foe, res.kb.dx, res.kb.dy, occupied(state, foe.id), (ent, d, reason) => {
        ent.hp -= d;
        state.logs.push(`${ent.kind} ${reason} -${d}`);
      });
    }
    if (res.dead) {
      state.player.xp += 5;
      state.player.gold += 3;
      state.logs.push(`${foe.kind} 倒下`);
    }
    endPlayerTurn(state);
    return true;
  }
  if (occupied(state)(nx, ny)) return false;
  state.player.x = nx;
  state.player.y = ny;
  if (state.grid[ny][nx] === TILE.CHEST) {
    state.grid[ny][nx] = TILE.FLOOR;
    state.player.gold += 8 + state.floor * 2;
    state.logs.push("宝箱：金币与补给");
    if (!state.player.hotbar.includes(null)) {
      state.player.hotbar[0] = ITEM.POTION;
    } else {
      const slot = state.player.hotbar.findIndex((h) => h === null);
      state.player.hotbar[slot] = ITEM.POTION;
    }
  }
  if (state.grid[ny][nx] === TILE.STAIRS) {
    descend(state);
    return true;
  }
  endPlayerTurn(state);
  return true;
}

export function tryPlayerPath(state, tx, ty) {
  const path = findPath(state.grid, state.player.x, state.player.y, tx, ty, occupied(state));
  if (!path || path.length === 0) return false;
  const step = path[0];
  const foe = state.enemies.find((e) => e.hp > 0 && e.x === step.x && e.y === step.y);
  if (foe) {
    return tryPlayerMove(state, step.x - state.player.x, step.y - state.player.y);
  }
  return tryPlayerMove(state, step.x - state.player.x, step.y - state.player.y);
}

export function useHotbar(state, index) {
  const item = state.player.hotbar[index];
  if (!item) return false;
  if (item === ITEM.POTION) {
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + 8);
    state.logs.push("治疗药水 +8");
    state.player.hotbar[index] = null;
    endPlayerTurn(state);
    return true;
  }
  if (item === ITEM.FIRE_BOMB) {
    igniteCell(state.grid, state.cellFlags, state.player.x, state.player.y);
    state.logs.push("燃烧瓶引燃脚下");
    state.player.hotbar[index] = null;
    endPlayerTurn(state);
    return true;
  }
  if (item === ITEM.OIL_FLASK) {
    state.grid[state.player.y][state.player.x] = TILE.OIL;
    state.logs.push("油壶泼洒");
    state.player.hotbar[index] = null;
    endPlayerTurn(state);
    return true;
  }
  if (item === ITEM.POISON_FLASK) {
    addPoisonCloud(state.clouds, state.player.x, state.player.y);
    state.logs.push("毒气瓶释放");
    state.player.hotbar[index] = null;
    endPlayerTurn(state);
    return true;
  }
  if (item === ITEM.REVEAL) {
    for (let y = 0; y < state.grid.length; y++) {
      for (let x = 0; x < MAP_W; x++) {
        if (isWalkable(state.grid[y][x])) state.explored[y * MAP_W + x] = 1;
      }
    }
    state.logs.push("显形卷轴照亮全层");
    state.player.hotbar[index] = null;
    endPlayerTurn(state);
    return true;
  }
  if (item === ITEM.BLINK) {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [0, 2]];
    const rng = createRng(state.seed + state.turn);
    for (const [dx, dy] of rng.shuffle(dirs)) {
      const nx = state.player.x + dx;
      const ny = state.player.y + dy;
      if (!isWalkable(state.grid[ny]?.[nx])) continue;
      if (occupied(state)(nx, ny)) continue;
      state.player.x = nx;
      state.player.y = ny;
      state.logs.push("闪烁卷轴");
      state.player.hotbar[index] = null;
      endPlayerTurn(state);
      return true;
    }
  }
  return false;
}

function descend(state) {
  state.floor += 1;
  state.logs.push(`踏入第 ${state.floor} 层`);
  const d = generateDungeon(state.mode, state.seed, { recordSteps: false });
  state.dungeon = d;
  state.grid = d.grid;
  state.player.x = d.playerStart.x;
  state.player.y = d.playerStart.y;
  state.enemies = spawnEnemies(d, createRng(state.seed + state.floor * 131), state.floor);
  state.cellFlags.fill(0);
  state.clouds = [];
  state.turn = 1;
}

function endPlayerTurn(state) {
  state.turn += 1;
  tickFireSpread(state.grid, state.cellFlags, state.clouds, state.turn);
  state.clouds = tickPoisonClouds(state.clouds);
  const log = (m) => state.logs.push(m);
  const occ = occupied(state);
  for (const e of state.enemies.filter((en) => en.hp > 0)) {
    resolveEnemyIntent(e, state.player, state.grid, state.cellFlags, state.clouds, occ, log);
    if (state.player.hp <= 0) break;
  }
  environmentalTick(state.player, state.grid, state.cellFlags, state.clouds);
  for (const e of state.enemies) {
    if (e.hp > 0) environmentalTick(e, state.grid, state.cellFlags, state.clouds);
  }
  state.enemies = state.enemies.filter((e) => e.hp > 0);
  planAllIntents(state);
  refreshVision(state);
  if (state.player.hp <= 0) state.gameOver = true;
}