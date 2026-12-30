import { TILE, isWalkable } from "./tiles.mjs";
import { weaponById } from "./items.mjs";
import { igniteCell } from "./elements.mjs";

export function applyKnockback(grid, entity, dx, dy, occupied, damageFn, steps = 1) {
  const h = grid.length;
  const w = grid[0].length;
  let hitWall = false;
  for (let i = 0; i < steps; i++) {
    const nx = entity.x + dx;
    const ny = entity.y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h || !isWalkable(grid[ny][nx])) {
      hitWall = true;
      damageFn(entity, 3, "撞击眩晕");
      entity.stun = Math.max(entity.stun || 0, 1);
      break;
    }
    if (occupied && occupied(nx, ny)) {
      hitWall = true;
      damageFn(entity, 2, "碰撞");
      break;
    }
    entity.x = nx;
    entity.y = ny;
    if (grid[ny][nx] === TILE.SPIKES) {
      damageFn(entity, 4, "尖刺穿刺");
      entity.bleed = 2;
    }
  }
  return hitWall;
}

export function dealDamage(target, amount, log, reason) {
  if (!target || target.hp <= 0) return 0;
  const dmg = Math.max(0, amount | 0);
  target.hp -= dmg;
  if (log) log(`${target.name || "单位"} 受到 ${dmg} 点伤害${reason ? `（${reason}）` : ""}`);
  return dmg;
}

export function playerAttack(game, enemy) {
  const weapon = weaponById(game.player.weapon);
  const dmg = weapon.dmg + Math.floor((game.player.level - 1) * 0.5);
  dealDamage(enemy, dmg, game.logPush, weapon.name);
  if (weapon.fire) {
    igniteCell(game.grid, game.flags, enemy.x, enemy.y);
    if (game.grid[enemy.y][enemy.x] === TILE.OIL) {
      igniteCell(game.grid, game.flags, enemy.x, enemy.y);
    }
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dy] of dirs) {
      const x = enemy.x + dx;
      const y = enemy.y + dy;
      if (y < 0 || x < 0 || y >= game.grid.length || x >= game.grid[0].length) continue;
      if (game.grid[y][x] === TILE.OIL || game.grid[y][x] === TILE.BARREL) {
        igniteCell(game.grid, game.flags, x, y);
      }
    }
  }
  if (weapon.knockback > 0 && enemy.hp > 0) {
    const dx = Math.sign(enemy.x - game.player.x);
    const dy = Math.sign(enemy.y - game.player.y);
    applyKnockback(
      game.grid,
      enemy,
      dx,
      dy,
      (x, y) => game.enemies.some((e) => e.hp > 0 && e !== enemy && e.x === x && e.y === y) || (game.player.x === x && game.player.y === y),
      (ent, d, reason) => dealDamage(ent, d, game.logPush, reason),
      weapon.knockback,
    );
  }
  if (enemy.hp <= 0) {
    game.player.xp += enemy.xp;
    game.player.kills += 1;
    game.logPush(`${enemy.name} 倒下，获得 ${enemy.xp} 经验`);
    maybeLevelUp(game);
  }
  return dmg;
}

export function maybeLevelUp(game) {
  const need = game.player.level * 20;
  while (game.player.xp >= need) {
    game.player.xp -= game.player.level * 20;
    game.player.level += 1;
    game.player.maxHp += 4;
    game.player.hp = Math.min(game.player.maxHp, game.player.hp + 4);
    game.logPush(`升至 ${game.player.level} 级，生命上限提升`);
  }
}

export function enemyAt(game, x, y) {
  return game.enemies.find((e) => e.hp > 0 && e.x === x && e.y === y) || null;
}
