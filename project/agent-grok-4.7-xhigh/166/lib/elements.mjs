import { MAP_W, MAP_H, TILE, DIRS4, isWalkable } from "./tiles.mjs";

export const CELL_FLAG = {
  NONE: 0,
  BURNING_GROUND: 1,
  SMOKE: 2,
  OIL_FILM: 4,
};

export function igniteCell(grid, flags, x, y) {
  const w = grid[0].length;
  const h = grid.length;
  if (x < 0 || y < 0 || x >= w || y >= h) return false;
  const t = grid[y][x];
  const i = y * w + x;
  if (t === TILE.OIL || t === TILE.BARREL) {
    grid[y][x] = TILE.FLOOR;
    flags[i] |= CELL_FLAG.BURNING_GROUND | CELL_FLAG.SMOKE;
    return true;
  }
  if (t === TILE.FLOOR || t === TILE.SPIKES || t === TILE.STAIRS || t === TILE.GOLD) {
    flags[i] |= CELL_FLAG.BURNING_GROUND | CELL_FLAG.SMOKE;
    return true;
  }
  return false;
}

export function tickFireSpread(grid, flags, actors, turn) {
  const h = grid.length;
  const w = grid[0].length;
  const ignite = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!(flags[i] & CELL_FLAG.BURNING_GROUND)) continue;
      for (const [dx, dy] of DIRS4) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (grid[ny][nx] === TILE.OIL || grid[ny][nx] === TILE.BARREL) {
          ignite.push({ x: nx, y: ny });
        }
      }
    }
  }
  for (const c of ignite) igniteCell(grid, flags, c.x, c.y);

  const burnLifeKey = flags._burnAge;
  void burnLifeKey;
  void turn;

  if (actors) {
    for (const a of actors) {
      if (!a || a.hp <= 0) continue;
      const i = a.y * w + a.x;
      if (flags[i] & CELL_FLAG.BURNING_GROUND) {
        a.hp -= a.burnResist ? 1 : 2;
        a.burning = 2;
      }
    }
  }

  for (let i = 0; i < flags.length; i++) {
    if (!(flags[i] & CELL_FLAG.BURNING_GROUND)) continue;
    const age = (flags[i] >> 4) & 0x0f;
    const nextAge = age + 1;
    if (nextAge >= 4) {
      flags[i] &= ~(CELL_FLAG.BURNING_GROUND);
      flags[i] |= CELL_FLAG.SMOKE;
      flags[i] &= 0x0f;
    } else {
      flags[i] = (flags[i] & 0x0f) | (nextAge << 4);
    }
  }
}

export function addPoisonCloud(clouds, x, y, radius, potency, ttl = 5) {
  clouds.push({
    x,
    y,
    radius,
    potency,
    ttl,
    maxTtl: ttl,
  });
}

export function poisonAt(clouds, x, y) {
  let p = 0;
  for (const c of clouds) {
    if (c.ttl <= 0 || c.potency <= 0) continue;
    const d = Math.hypot(x - c.x, y - c.y);
    if (d < c.radius) p = Math.max(p, c.potency);
  }
  return p;
}

export function tickPoison(clouds, actors) {
  for (const c of clouds) {
    c.ttl -= 1;
    if (c.ttl <= Math.floor(c.maxTtl / 2)) {
      c.potency = Math.max(0, c.potency - 1);
      c.radius = Math.max(1, c.radius - 0.35);
    }
  }
  for (let i = clouds.length - 1; i >= 0; i--) {
    if (clouds[i].ttl <= 0 || clouds[i].potency <= 0) clouds.splice(i, 1);
  }
  if (!actors) return;
  for (const a of actors) {
    if (!a || a.hp <= 0) continue;
    const p = poisonAt(clouds, a.x, a.y);
    if (p > 0) {
      a.hp -= p;
      a.poisoned = 2;
    }
  }
}

export function pourOil(grid, x, y) {
  if (y < 0 || x < 0 || y >= grid.length || x >= grid[0].length) return false;
  if (!isWalkable(grid[y][x])) return false;
  if (grid[y][x] === TILE.STAIRS || grid[y][x] === TILE.CHEST) return false;
  grid[y][x] = TILE.OIL;
  return true;
}

export function createFlagGrid(w = MAP_W, h = MAP_H) {
  return new Uint8Array(w * h);
}
