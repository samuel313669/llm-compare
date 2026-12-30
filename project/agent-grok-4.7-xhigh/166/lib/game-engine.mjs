import { createRng, normalizeSeed } from "./rng.mjs";
import { generateDungeon } from "./dungeon-gen.mjs";
import {
  MAP_W,
  MAP_H,
  TILE,
  GEN_MODE,
  isWalkable,
  cloneGrid,
} from "./tiles.mjs";
import { computeFov, defaultBlocksLight, updateExplored, fogState, FOG } from "./fov.mjs";
import { findPath } from "./pathfind.mjs";
import {
  createEnemy,
  planIntent,
  pickKindForFloor,
  resetEnemyIds,
  ENEMY_KIND,
} from "./enemies.mjs";
import {
  createFlagGrid,
  igniteCell,
  tickFireSpread,
  addPoisonCloud,
  tickPoison,
  pourOil,
  poisonAt,
  CELL_FLAG,
} from "./elements.mjs";
import { playerAttack, enemyAt, dealDamage, applyKnockback, maybeLevelUp } from "./combat.mjs";
import { startingHotbar, lootForFloor, weaponById, CONSUMABLES } from "./items.mjs";

const PLAYER_FOV = 9;

function emptyLogs() {
  return [];
}

export function newGame(opts = {}) {
  resetEnemyIds();
  const seed = normalizeSeed(opts.seed ?? 20261227);
  const mode = opts.mode || GEN_MODE.HYBRID;
  const floor = opts.floor || 1;
  return {
    seed,
    mode,
    floor,
    turn: 0,
    over: false,
    victory: false,
    logs: emptyLogs(),
    dungeon: null,
    grid: null,
    player: null,
    enemies: [],
    flags: null,
    clouds: [],
    visible: null,
    explored: null,
    hover: null,
    pendingAim: null,
    revealAll: 0,
    stats: { kills: 0, gold: 0, deepest: floor, turns: 0 },
  };
}

function logPushFactory(game) {
  return (msg) => {
    game.logs.unshift({ turn: game.turn, text: msg });
    if (game.logs.length > 80) game.logs.pop();
  };
}

function spawnEnemies(game, dungeon, rng) {
  const kindsNeeded = [ENEMY_KIND.SKELETON, ENEMY_KIND.GOBLIN, ENEMY_KIND.SPORE, ENEMY_KIND.GUARD];
  const enemies = [];
  const slots = dungeon.enemySlots.slice();
  for (let i = 0; i < kindsNeeded.length && i < slots.length; i++) {
    enemies.push(createEnemy(kindsNeeded[i], slots[i].x, slots[i].y, game.floor));
  }
  for (let i = kindsNeeded.length; i < slots.length; i++) {
    const kind = pickKindForFloor(rng, game.floor);
    enemies.push(createEnemy(kind, slots[i].x, slots[i].y, game.floor));
  }
  if (enemies.length < 4) {
    const fallback = [
      [dungeon.playerStart.x + 3, dungeon.playerStart.y],
      [dungeon.playerStart.x, dungeon.playerStart.y + 3],
      [dungeon.playerStart.x - 3, dungeon.playerStart.y],
      [dungeon.playerStart.x, dungeon.playerStart.y - 3],
    ];
    for (let i = enemies.length; i < 4; i++) {
      const [x, y] = fallback[i];
      if (y > 0 && x > 0 && y < MAP_H && x < MAP_W && isWalkable(dungeon.grid[y][x])) {
        enemies.push(createEnemy(kindsNeeded[i], x, y, game.floor));
      }
    }
  }
  return enemies;
}

export function loadFloor(game, floor) {
  const rng = createRng((game.seed + floor * 7919) >>> 0);
  const dungeon = generateDungeon(game.mode, game.seed, { floor, recordSteps: true });
  game.floor = floor;
  game.dungeon = dungeon;
  game.grid = dungeon.grid;
  game.flags = createFlagGrid(MAP_W, MAP_H);
  game.clouds = [];
  game.explored = new Uint8Array(MAP_W * MAP_H);
  game.visible = new Uint8Array(MAP_W * MAP_H);
  game.revealAll = 0;
  if (!game.player) {
    game.player = {
      name: "潜行者",
      x: dungeon.playerStart.x,
      y: dungeon.playerStart.y,
      hp: 28,
      maxHp: 28,
      xp: 0,
      level: 1,
      gold: 0,
      kills: 0,
      weapon: "sword",
      weapons: ["sword"],
      hotbar: startingHotbar(),
      torchRadius: 9,
      stun: 0,
      burning: 0,
      poisoned: 0,
    };
  } else {
    game.player.x = dungeon.playerStart.x;
    game.player.y = dungeon.playerStart.y;
  }
  game.enemies = spawnEnemies(game, dungeon, rng);
  game.logPush = logPushFactory(game);
  game.logPush(`进入第 ${floor} 层 · 种子 ${game.seed} · ${modeLabel(game.mode)}`);
  refreshVision(game);
  planAllIntents(game);
  pickupHere(game);
  return game;
}

export function bootstrapState(game) {
  if (!game.grid) loadFloor(game, game.floor || 1);
  if (!game.logPush) game.logPush = logPushFactory(game);
  refreshVision(game);
  planAllIntents(game);
  return game;
}

export function modeLabel(mode) {
  if (mode === GEN_MODE.CA) return "有机溶洞";
  if (mode === GEN_MODE.BSP) return "BSP 厅堂";
  return "混合遗迹";
}

export function refreshVision(game) {
  const radius = game.player.torchRadius + Math.min(3, game.floor - 1);
  const blocks = defaultBlocksLight(game.grid);
  if (game.revealAll > 0) {
    game.visible.fill(1);
  } else {
    game.visible = computeFov(game.grid, game.player.x, game.player.y, radius, blocks);
    for (const t of game.dungeon.torches) {
      const local = computeFov(game.grid, t.x, t.y, 5, blocks);
      const distP = Math.hypot(t.x - game.player.x, t.y - game.player.y);
      if (distP <= radius + 5) {
        for (let i = 0; i < local.length; i++) {
          if (local[i] && game.visible[game.player.y * MAP_W + game.player.x]) {
            const x = i % MAP_W;
            const y = (i / MAP_W) | 0;
            if (game.visible[y * MAP_W + x] || Math.hypot(x - game.player.x, y - game.player.y) <= radius) {
              game.visible[i] = 1;
            }
          }
        }
      }
    }
  }
  updateExplored(game.explored, game.visible);
}

export function planAllIntents(game) {
  for (const e of game.enemies) {
    if (e.hp > 0) planIntent(e, game);
  }
}

function occupied(game, x, y, ignore) {
  if (game.player.x === x && game.player.y === y && ignore !== game.player) return true;
  return game.enemies.some((e) => e.hp > 0 && e !== ignore && e.x === x && e.y === y);
}

function pickupHere(game) {
  const t = game.grid[game.player.y][game.player.x];
  if (t === TILE.GOLD) {
    const amount = 6 + game.floor * 3;
    game.player.gold += amount;
    game.stats.gold = game.player.gold;
    game.grid[game.player.y][game.player.x] = TILE.FLOOR;
    game.logPush(`拾取金币 +${amount}`);
  }
}

function openChest(game, x, y) {
  if (game.grid[y][x] !== TILE.CHEST) return false;
  const rng = createRng((game.seed + game.turn * 13 + x * 7 + y) >>> 0);
  const loot = lootForFloor(rng, game.floor);
  game.grid[y][x] = TILE.FLOOR;
  if (loot === "hammer" || loot === "flame") {
    if (!game.player.weapons.includes(loot)) game.player.weapons.push(loot);
    game.player.weapon = loot;
    game.logPush(`宝箱打开：获得${weaponById(loot).name}`);
  } else {
    const slot = game.player.hotbar.findIndex((s) => !s);
    if (slot >= 0) game.player.hotbar[slot] = loot;
    else {
      const empty = game.player.hotbar.indexOf(null);
      if (empty >= 0) game.player.hotbar[empty] = loot;
      else game.player.hotbar[rng.int(0, 5)] = loot;
    }
    game.logPush(`宝箱打开：获得${CONSUMABLES[loot]?.name || loot}`);
  }
  const gold = 10 + game.floor * 4;
  game.player.gold += gold;
  game.logPush(`宝箱金币 +${gold}`);
  return true;
}

function applyTileHazards(game, unit) {
  const t = game.grid[unit.y][unit.x];
  if (t === TILE.SPIKES) {
    dealDamage(unit, unit === game.player ? 3 : 4, game.logPush, "尖刺");
  }
  const i = unit.y * MAP_W + unit.x;
  if (game.flags[i] & CELL_FLAG.BURNING_GROUND) {
    dealDamage(unit, 2, game.logPush, "灼烧地面");
  }
  const p = poisonAt(game.clouds, unit.x, unit.y);
  if (p > 0) dealDamage(unit, p, game.logPush, "毒雾");
}

function checkDeath(game) {
  if (game.player.hp <= 0) {
    game.player.hp = 0;
    game.over = true;
    game.stats.kills = game.player.kills;
    game.stats.gold = game.player.gold;
    game.stats.deepest = Math.max(game.stats.deepest, game.floor);
    game.stats.turns = game.turn;
    game.logPush("你倒在了黑暗中……");
  }
}

function descendIfStairs(game) {
  if (game.grid[game.player.y][game.player.x] === TILE.STAIRS) {
    const next = game.floor + 1;
    game.logPush("你踏上下行阶梯，更深的寒意涌来");
    loadFloor(game, next);
    game.stats.deepest = Math.max(game.stats.deepest, next);
    return true;
  }
  return false;
}

function executeEnemy(game, enemy) {
  if (enemy.hp <= 0) return;
  if (enemy.stun > 0) {
    enemy.stun -= 1;
    return;
  }
  const intent = enemy.intent || planIntent(enemy, game);
  const p = game.player;
  if (intent.type === "move") {
    const nx = enemy.x + (intent.dx || 0);
    const ny = enemy.y + (intent.dy || 0);
    if (isWalkable(game.grid[ny]?.[nx]) && !occupied(game, nx, ny, enemy)) {
      enemy.x = nx;
      enemy.y = ny;
      applyTileHazards(game, enemy);
    }
  } else if (intent.type === "melee" || intent.type === "spear") {
    if (Math.abs(p.x - enemy.x) + Math.abs(p.y - enemy.y) <= (intent.type === "spear" ? 2 : 1)) {
      dealDamage(p, enemy.atk + (intent.type === "spear" ? 1 : 0), game.logPush, intent.label);
    }
  } else if (intent.type === "bash") {
    dealDamage(p, enemy.atk + 1, game.logPush, "盾击");
    const dx = Math.sign(p.x - enemy.x);
    const dy = Math.sign(p.y - enemy.y);
    applyKnockback(
      game.grid,
      p,
      dx,
      dy,
      (x, y) => occupied(game, x, y, p),
      (ent, d, reason) => dealDamage(ent, d, game.logPush, reason),
      1,
    );
  } else if (intent.type === "charge") {
    const dx = intent.dx || 0;
    const dy = intent.dy || 0;
    for (let i = 0; i < 5; i++) {
      const nx = enemy.x + dx;
      const ny = enemy.y + dy;
      if (!isWalkable(game.grid[ny]?.[nx])) break;
      if (p.x === nx && p.y === ny) {
        dealDamage(p, enemy.atk + 2, game.logPush, "冲锋撞击");
        applyKnockback(
          game.grid,
          p,
          dx,
          dy,
          (x, y) => occupied(game, x, y, p),
          (ent, d, reason) => dealDamage(ent, d, game.logPush, reason),
          1,
        );
        break;
      }
      if (occupied(game, nx, ny, enemy)) break;
      enemy.x = nx;
      enemy.y = ny;
    }
    applyTileHazards(game, enemy);
  } else if (intent.type === "ignite") {
    const t = intent.targets[0];
    if (t) {
      igniteCell(game.grid, game.flags, t.x, t.y);
      game.logPush(`${enemy.name} 点燃了油污`);
    }
  } else if (intent.type === "firebolt") {
    dealDamage(p, enemy.atk + 1, game.logPush, "火弹");
    igniteCell(game.grid, game.flags, p.x, p.y);
    const dirs = [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dy] of dirs) {
      const x = p.x + dx;
      const y = p.y + dy;
      if (game.grid[y]?.[x] === TILE.OIL || game.grid[y]?.[x] === TILE.BARREL) {
        igniteCell(game.grid, game.flags, x, y);
      }
    }
  } else if (intent.type === "spore") {
    addPoisonCloud(game.clouds, p.x, p.y, 2.4, 2, 4);
    dealDamage(p, 1, game.logPush, "孢子");
    game.logPush(`${enemy.name} 喷吐毒雾`);
  }
}

function endTurn(game) {
  if (game.over) return;
  const actors = [game.player, ...game.enemies.filter((e) => e.hp > 0)];
  tickFireSpread(game.grid, game.flags, actors, game.turn);
  tickPoison(game.clouds, actors);
  if (game.revealAll > 0) game.revealAll -= 1;
  game.turn += 1;
  game.stats.turns = game.turn;
  checkDeath(game);
  if (game.over) return;
  refreshVision(game);
  planAllIntents(game);
}

export function tryPlayerMove(game, dx, dy) {
  if (game.over || game.player.stun > 0) {
    if (game.player.stun > 0) {
      game.player.stun -= 1;
      endTurn(game);
    }
    return false;
  }
  const nx = game.player.x + dx;
  const ny = game.player.y + dy;
  if (ny < 0 || nx < 0 || ny >= MAP_H || nx >= MAP_W) return false;

  const foe = enemyAt(game, nx, ny);
  if (foe) {
    playerAttack(game, foe);
    for (const e of game.enemies) {
      if (e.hp > 0) executeEnemy(game, e);
    }
    endTurn(game);
    return true;
  }

  if (game.grid[ny][nx] === TILE.CHEST) {
    openChest(game, nx, ny);
    game.player.x = nx;
    game.player.y = ny;
    pickupHere(game);
    for (const e of game.enemies) {
      if (e.hp > 0) executeEnemy(game, e);
    }
    endTurn(game);
    return true;
  }

  if (!isWalkable(game.grid[ny][nx])) return false;
  if (occupied(game, nx, ny, game.player)) return false;

  game.player.x = nx;
  game.player.y = ny;
  pickupHere(game);
  applyTileHazards(game, game.player);
  checkDeath(game);
  if (game.over) return true;
  if (descendIfStairs(game)) return true;

  for (const e of game.enemies) {
    if (e.hp > 0) executeEnemy(game, e);
  }
  endTurn(game);
  return true;
}

export function tryPlayerWait(game) {
  if (game.over) return false;
  game.logPush("你凝神戒备，跳过一回合");
  for (const e of game.enemies) {
    if (e.hp > 0) executeEnemy(game, e);
  }
  endTurn(game);
  return true;
}

export function clickTile(game, x, y) {
  if (game.over) return false;
  if (x === game.player.x && y === game.player.y) return tryPlayerWait(game);
  const foe = enemyAt(game, x, y);
  if (foe && Math.abs(foe.x - game.player.x) + Math.abs(foe.y - game.player.y) === 1) {
    return tryPlayerMove(game, foe.x - game.player.x, foe.y - game.player.y);
  }
  if (game.pendingAim) {
    return resolveAim(game, x, y);
  }
  const path = findPath(game.grid, game.player.x, game.player.y, x, y, (px, py) =>
    occupied(game, px, py, game.player),
  );
  if (!path || !path.length) return false;
  const step = path[0];
  return tryPlayerMove(game, step.x - game.player.x, step.y - game.player.y);
}

function consumeSlot(game, index) {
  game.player.hotbar[index] = null;
}

function resolveAim(game, x, y) {
  const aim = game.pendingAim;
  game.pendingAim = null;
  if (!aim) return false;
  const dist = Math.abs(x - game.player.x) + Math.abs(y - game.player.y);
  if (dist > 6) {
    game.logPush("目标太远");
    return false;
  }
  if (aim.item === "firebomb") {
    igniteCell(game.grid, game.flags, x, y);
    const foe = enemyAt(game, x, y);
    if (foe) dealDamage(foe, 5, game.logPush, "燃烧瓶");
    game.logPush("燃烧瓶炸裂，火舌舔过石面");
  } else if (aim.item === "poison") {
    addPoisonCloud(game.clouds, x, y, 2.8, 3, 5);
    game.logPush("毒气瓶碎裂，绿雾弥漫");
  } else if (aim.item === "oilflask") {
    pourOil(game.grid, x, y);
    game.logPush("油壶泼洒，地面变得湿滑易燃");
  }
  consumeSlot(game, aim.slot);
  for (const e of game.enemies) {
    if (e.hp > 0) executeEnemy(game, e);
  }
  endTurn(game);
  return true;
}

export function useHotbar(game, index) {
  if (game.over) return false;
  const item = game.player.hotbar[index];
  if (!item) {
    game.logPush("快捷栏是空的");
    return false;
  }
  if (item === "potion") {
    game.player.hp = Math.min(game.player.maxHp, game.player.hp + 10);
    game.logPush("治疗药水入喉，伤口迅速收口");
    consumeSlot(game, index);
  } else if (item === "reveal") {
    game.revealAll = 8;
    for (let i = 0; i < game.explored.length; i++) game.explored[i] = 1;
    game.logPush("显形卷轴展开，岩层轮廓尽收眼底");
    consumeSlot(game, index);
  } else if (item === "blink") {
    const rng = createRng((game.seed + game.turn * 31) >>> 0);
    const options = [];
    for (let y = 1; y < MAP_H - 1; y++) {
      for (let x = 1; x < MAP_W - 1; x++) {
        if (!isWalkable(game.grid[y][x])) continue;
        if (occupied(game, x, y, game.player)) continue;
        const d = Math.abs(x - game.player.x) + Math.abs(y - game.player.y);
        if (d >= 3 && d <= 8) options.push({ x, y });
      }
    }
    if (options.length) {
      const dest = rng.pick(options);
      game.player.x = dest.x;
      game.player.y = dest.y;
      game.logPush("闪烁卷轴撕开一道裂隙");
    }
    consumeSlot(game, index);
  } else if (item === "oilflask") {
    pourOil(game.grid, game.player.x, game.player.y);
    game.logPush("你把油泼在脚下");
    consumeSlot(game, index);
  } else if (item === "firebomb" || item === "poison") {
    game.pendingAim = { item, slot: index };
    game.logPush(`选择${CONSUMABLES[item].name}的落点`);
    return true;
  } else {
    return false;
  }
  for (const e of game.enemies) {
    if (e.hp > 0) executeEnemy(game, e);
  }
  endTurn(game);
  return true;
}

export function cycleWeapon(game) {
  const list = game.player.weapons;
  const i = list.indexOf(game.player.weapon);
  game.player.weapon = list[(i + 1) % list.length];
  game.logPush(`切换武器：${weaponById(game.player.weapon).name}`);
}

export function inspectTile(game, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return null;
  const fog = fogState(game.explored, game.visible, x, y);
  const tile = game.grid[y][x];
  const vis = fog === FOG.VISIBLE;
  const foe = vis ? enemyAt(game, x, y) : null;
  return {
    x,
    y,
    fog,
    tile,
    enemy: foe,
    burning: !!(game.flags[y * MAP_W + x] & CELL_FLAG.BURNING_GROUND),
    poison: vis ? poisonAt(game.clouds, x, y) : 0,
    memoryOnly: fog === FOG.MEMORY,
  };
}

export function restartGame(opts = {}) {
  const g = newGame(opts);
  return bootstrapState(g);
}

export {
  PLAYER_FOV,
  FOG,
  cloneGrid,
  maybeLevelUp,
};
