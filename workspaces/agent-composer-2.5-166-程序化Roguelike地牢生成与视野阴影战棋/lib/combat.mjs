import { MAP_W, MAP_H, TILE, isWalkable } from "./tiles.mjs";
import { igniteCell, CELL_FLAG, poisonAt } from "./elements.mjs";

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function applyKnockback(grid, entity, dx, dy, occupied, damageFn) {
  let { x, y } = entity;
  const nx = x + dx;
  const ny = y + dy;
  if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) {
    damageFn(entity, 2, "撞墙");
    return { x, y, stunned: true };
  }
  if (!isWalkable(grid[ny][nx]) || occupied(nx, ny)) {
    damageFn(entity, 2, "撞墙");
    return { x, y, stunned: true };
  }
  x = nx;
  y = ny;
  entity.x = x;
  entity.y = y;
  if (grid[y][x] === TILE.SPIKES) {
    damageFn(entity, 3, "尖刺");
  }
  return { x, y, stunned: false };
}

export function playerAttack(attacker, target, opts = {}) {
  const knock = opts.knockback || 0;
  let dmg = opts.dmg ?? 4;
  if (opts.fire) dmg += 1;
  target.hp -= dmg;
  let kb = null;
  if (knock > 0 && target.x !== undefined) {
    const dx = Math.sign(target.x - attacker.x) || 1;
    const dy = Math.sign(target.y - attacker.y) || 0;
    kb = { dx: dx * knock, dy: dy * knock };
  }
  return { dmg, kb, dead: target.hp <= 0 };
}

export function resolveEnemyIntent(enemy, player, grid, cellFlags, clouds, occupied, log) {
  const intent = enemy.intent;
  if (!intent) return;
  if (intent.type === "move") {
    if (!occupied(intent.tx, intent.ty)) {
      enemy.x = intent.tx;
      enemy.y = intent.ty;
    }
    return;
  }
  if (intent.type === "charge") {
    const dx = intent.arrow.dx;
    const dy = intent.arrow.dy;
    const nx = enemy.x + dx * 2;
    const ny = enemy.y + dy * 2;
    if (isWalkable(grid[ny]?.[nx]) && !occupied(nx, ny)) {
      enemy.x = nx;
      enemy.y = ny;
    }
    if (enemy.x === player.x && enemy.y === player.y) {
      player.hp -= enemy.dmg + 2;
      log(`守卫冲锋命中 -${enemy.dmg + 2}`);
    }
    return;
  }
  if (intent.type === "spore") {
    clouds.push({ x: intent.tx, y: intent.ty, turns: 3, dmg: 2, r: 1 });
    log("毒孢法师喷吐毒雾");
    return;
  }
  if (intent.type === "melee" || intent.type === "stab") {
    if (enemy.x === player.x && enemy.y === player.y) return;
    const adj =
      Math.abs(enemy.x - player.x) + Math.abs(enemy.y - player.y) === 1;
    if (adj) {
      player.hp -= enemy.dmg;
      log(`${enemy.kind} 命中 -${enemy.dmg}`);
      if (enemy.burn) igniteCell(grid, cellFlags, player.x, player.y);
    }
  }
}

export function environmentalTick(entity, grid, cellFlags, clouds) {
  const id = entity.y * MAP_W + entity.x;
  if (cellFlags[id] & CELL_FLAG.BURNING_GROUND) {
    entity.hp -= 2;
    return 2;
  }
  const pd = poisonAt(clouds, entity.x, entity.y);
  if (pd) {
    entity.hp -= pd;
    return pd;
  }
  if (grid[entity.y][entity.x] === TILE.SPIKES) {
    entity.hp -= 1;
    return 1;
  }
  return 0;
}