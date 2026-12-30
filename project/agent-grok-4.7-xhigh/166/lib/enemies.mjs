import { TILE, isWalkable } from "./tiles.mjs";
import { findPath, hasLos, lineCells } from "./pathfind.mjs";

export const ENEMY_KIND = {
  SKELETON: "skeleton",
  GOBLIN: "goblin",
  SPORE: "spore",
  GUARD: "guard",
};

const STATS = {
  skeleton: { name: "持矛骷髅", hp: 10, atk: 3, xp: 8, color: "#d9d3c5", glyph: "S" },
  goblin: { name: "纵火哥布林", hp: 8, atk: 2, xp: 9, color: "#e07a3d", glyph: "G" },
  spore: { name: "毒孢法师", hp: 9, atk: 2, xp: 11, color: "#7dce6a", glyph: "P" },
  guard: { name: "重甲守卫", hp: 18, atk: 4, xp: 14, color: "#8aa0b8", glyph: "A" },
};

let nextId = 1;

export function createEnemy(kind, x, y, floor = 1) {
  const spec = STATS[kind] || STATS.skeleton;
  const scale = 1 + (floor - 1) * 0.18;
  return {
    id: nextId++,
    kind,
    name: spec.name,
    x,
    y,
    hp: Math.round(spec.hp * scale),
    maxHp: Math.round(spec.hp * scale),
    atk: Math.round(spec.atk * scale),
    xp: spec.xp + floor,
    color: spec.color,
    glyph: spec.glyph,
    stun: 0,
    burning: 0,
    poisoned: 0,
    intent: null,
  };
}

export function resetEnemyIds() {
  nextId = 1;
}

function occupiedSet(enemies, ignoreId) {
  const set = new Set();
  for (const e of enemies) {
    if (e.hp <= 0 || e.id === ignoreId) continue;
    set.add(`${e.x},${e.y}`);
  }
  return set;
}

function blockedFn(player, enemies, selfId) {
  const occ = occupiedSet(enemies, selfId);
  occ.add(`${player.x},${player.y}`);
  return (x, y) => occ.has(`${x},${y}`);
}

function dirToward(ax, ay, bx, by) {
  const dx = Math.sign(bx - ax);
  const dy = Math.sign(by - ay);
  if (Math.abs(bx - ax) >= Math.abs(by - ay)) return { dx, dy: 0 };
  return { dx: 0, dy };
}

function chebyshev(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

function aligned(ax, ay, bx, by) {
  return ax === bx || ay === by;
}

export function planIntent(enemy, game) {
  const { grid, player, enemies } = game;
  if (enemy.hp <= 0) {
    enemy.intent = { type: "dead", arrow: null, targets: [] };
    return enemy.intent;
  }
  if (enemy.stun > 0) {
    enemy.intent = {
      type: "stun",
      arrow: { x0: enemy.x, y0: enemy.y, x1: enemy.x, y1: enemy.y },
      targets: [],
      label: "眩晕",
    };
    return enemy.intent;
  }

  const dist = manhattan(enemy.x, enemy.y, player.x, player.y);
  const blocked = blockedFn(player, enemies, enemy.id);

  if (enemy.kind === ENEMY_KIND.SKELETON) {
    if (aligned(enemy.x, enemy.y, player.x, player.y) && dist <= 2 && dist >= 1) {
      const step = dirToward(enemy.x, enemy.y, player.x, player.y);
      const tx = enemy.x + step.dx * dist;
      const ty = enemy.y + step.dy * dist;
      enemy.intent = {
        type: dist === 1 ? "melee" : "spear",
        arrow: { x0: enemy.x, y0: enemy.y, x1: player.x, y1: player.y },
        targets: [{ x: player.x, y: player.y }],
        dx: step.dx,
        dy: step.dy,
        label: dist === 1 ? "突刺" : "长矛突刺",
      };
      void tx;
      void ty;
      return enemy.intent;
    }
  }

  if (enemy.kind === ENEMY_KIND.GOBLIN) {
    for (let oy = -2; oy <= 2; oy++) {
      for (let ox = -2; ox <= 2; ox++) {
        const x = enemy.x + ox;
        const y = enemy.y + oy;
        if (y < 0 || x < 0 || y >= grid.length || x >= grid[0].length) continue;
        if (grid[y][x] === TILE.OIL || grid[y][x] === TILE.BARREL) {
          enemy.intent = {
            type: "ignite",
            arrow: { x0: enemy.x, y0: enemy.y, x1: x, y1: y },
            targets: [{ x, y }],
            label: "纵火",
          };
          return enemy.intent;
        }
      }
    }
    if (dist <= 4 && hasLos(grid, enemy.x, enemy.y, player.x, player.y)) {
      enemy.intent = {
        type: "firebolt",
        arrow: { x0: enemy.x, y0: enemy.y, x1: player.x, y1: player.y },
        targets: [{ x: player.x, y: player.y }],
        label: "火弹",
      };
      return enemy.intent;
    }
  }

  if (enemy.kind === ENEMY_KIND.SPORE) {
    if (dist <= 3) {
      const targets = [];
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          targets.push({ x: player.x + ox, y: player.y + oy });
        }
      }
      enemy.intent = {
        type: "spore",
        arrow: { x0: enemy.x, y0: enemy.y, x1: player.x, y1: player.y },
        targets,
        label: "孢子喷吐",
      };
      return enemy.intent;
    }
  }

  if (enemy.kind === ENEMY_KIND.GUARD) {
    if (aligned(enemy.x, enemy.y, player.x, player.y) && dist >= 2 && dist <= 5) {
      const step = dirToward(enemy.x, enemy.y, player.x, player.y);
      let clear = true;
      const path = [];
      for (let i = 1; i <= dist; i++) {
        const x = enemy.x + step.dx * i;
        const y = enemy.y + step.dy * i;
        if (!isWalkable(grid[y][x])) {
          clear = false;
          break;
        }
        path.push({ x, y });
      }
      if (clear) {
        enemy.intent = {
          type: "charge",
          arrow: { x0: enemy.x, y0: enemy.y, x1: player.x, y1: player.y },
          targets: path,
          dx: step.dx,
          dy: step.dy,
          label: "直线冲锋",
        };
        return enemy.intent;
      }
    }
    if (dist === 1) {
      const step = dirToward(enemy.x, enemy.y, player.x, player.y);
      enemy.intent = {
        type: "bash",
        arrow: { x0: enemy.x, y0: enemy.y, x1: player.x, y1: player.y },
        targets: [{ x: player.x, y: player.y }],
        dx: step.dx,
        dy: step.dy,
        label: "盾击",
      };
      return enemy.intent;
    }
  }

  if (dist === 1) {
    enemy.intent = {
      type: "melee",
      arrow: { x0: enemy.x, y0: enemy.y, x1: player.x, y1: player.y },
      targets: [{ x: player.x, y: player.y }],
      label: "近战",
    };
    return enemy.intent;
  }

  const path = findPath(grid, enemy.x, enemy.y, player.x, player.y, blocked);
  if (path && path.length) {
    const step = path[0];
    if (step.x === player.x && step.y === player.y) {
      enemy.intent = {
        type: "melee",
        arrow: { x0: enemy.x, y0: enemy.y, x1: player.x, y1: player.y },
        targets: [{ x: player.x, y: player.y }],
        label: "近战",
      };
    } else {
      enemy.intent = {
        type: "move",
        arrow: { x0: enemy.x, y0: enemy.y, x1: step.x, y1: step.y },
        targets: [{ x: step.x, y: step.y }],
        dx: step.x - enemy.x,
        dy: step.y - enemy.y,
        label: "逼近",
      };
    }
    return enemy.intent;
  }

  enemy.intent = {
    type: "wait",
    arrow: { x0: enemy.x, y0: enemy.y, x1: enemy.x, y1: enemy.y },
    targets: [],
    label: "警戒",
  };
  void chebyshev;
  void lineCells;
  return enemy.intent;
}

export function pickKindForFloor(rng, floor) {
  const pool = [ENEMY_KIND.SKELETON, ENEMY_KIND.GOBLIN];
  if (floor >= 2) pool.push(ENEMY_KIND.SPORE);
  if (floor >= 2) pool.push(ENEMY_KIND.GUARD);
  if (floor >= 4) pool.push(ENEMY_KIND.GUARD, ENEMY_KIND.SPORE);
  return rng.pick(pool);
}

export { STATS as ENEMY_STATS };
