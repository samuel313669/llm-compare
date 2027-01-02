export function canWinAt(map, x, y, enemiesAlive) {
  const mx = Math.floor(x);
  const my = Math.floor(y);
  return mx === 14 && my === 7 && map[7][14] === 3 && !enemiesAlive;
}

export function pickTargetInCrosshair(enemies, px, py, dirX, dirY, maxDist = 8, maxAngle = 0.12) {
  let best = null;
  let bestDist = Infinity;
  const playerAng = Math.atan2(dirY, dirX);
  for (const s of enemies) {
    if (!s.alive) continue;
    const dx = s.x - px;
    const dy = s.y - py;
    const dist = Math.hypot(dx, dy);
    if (dist > maxDist) continue;
    let rel = Math.atan2(dy, dx) - playerAng;
    while (rel < -Math.PI) rel += Math.PI * 2;
    while (rel > Math.PI) rel -= Math.PI * 2;
    if (Math.abs(rel) < maxAngle && dist < bestDist) {
      best = s;
      bestDist = dist;
    }
  }
  return best;
}

export function applyPickup(type, health, ammo) {
  if (type === "health") return { health: Math.min(100, health + 35), ammo };
  if (type === "ammo") return { health, ammo: ammo + 15 };
  return { health, ammo };
}