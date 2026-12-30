import { MAP_W, MAP_H, isOpaque, inBounds } from "./tiles.mjs";

export const FOG = {
  HIDDEN: 0,
  MEMORY: 1,
  VISIBLE: 2,
};

/** Octant transforms: xx, xy, yx, yy */
const OCTANTS = [
  [1, 0, 0, 1],
  [0, 1, 1, 0],
  [0, -1, 1, 0],
  [-1, 0, 0, 1],
  [-1, 0, 0, -1],
  [0, -1, -1, 0],
  [0, 1, -1, 0],
  [1, 0, 0, -1],
];

export function defaultBlocksLight(grid) {
  const h = grid.length;
  const w = grid[0].length;
  return (x, y) => {
    if (!inBounds(x, y, w, h)) return true;
    return isOpaque(grid[y][x]);
  };
}

function setVis(visible, w, h, x, y) {
  if (x < 0 || y < 0 || x >= w || y >= h) return;
  visible[y * w + x] = 1;
}

/**
 * Classic recursive shadowcasting over one octant.
 * Slopes follow the RogueBasin formulation so wall corners occlude correctly.
 */
function castLight(cx, cy, row, startSlope, endSlope, radius, xx, xy, yx, yy, blocks, visible, w, h) {
  if (startSlope < endSlope) return;
  const radiusSq = radius * radius;
  let nextStart = startSlope;
  for (let dist = row; dist <= radius; dist++) {
    let blocked = false;
    let dy = -dist;
    for (let dx = -dist; dx <= 0; dx++) {
      const mapX = cx + dx * xx + dy * xy;
      const mapY = cy + dx * yx + dy * yy;
      const leftSlope = (dx - 0.5) / (dy + 0.5);
      const rightSlope = (dx + 0.5) / (dy - 0.5);
      if (startSlope < rightSlope) continue;
      if (endSlope > leftSlope) break;

      const distSq = dx * dx + dy * dy;
      if (distSq <= radiusSq) {
        setVis(visible, w, h, mapX, mapY);
      }

      const wall = blocks(mapX, mapY);
      if (blocked) {
        if (wall) {
          nextStart = rightSlope;
          continue;
        }
        blocked = false;
        startSlope = nextStart;
      } else if (wall && dist < radius) {
        blocked = true;
        castLight(
          cx,
          cy,
          dist + 1,
          startSlope,
          leftSlope,
          radius,
          xx,
          xy,
          yx,
          yy,
          blocks,
          visible,
          w,
          h,
        );
        nextStart = rightSlope;
      }
    }
    if (blocked) break;
  }
}

/**
 * Eight-octant recursive shadowcasting FOV.
 * Returns a Uint8Array of length w*h, 1 = currently visible.
 */
export function computeFov(grid, ox, oy, radius, blocksLight) {
  const h = grid.length;
  const w = grid[0].length;
  const visible = new Uint8Array(w * h);
  const blocks = blocksLight || defaultBlocksLight(grid);
  setVis(visible, w, h, ox, oy);
  for (let i = 0; i < 8; i++) {
    const [xx, xy, yx, yy] = OCTANTS[i];
    castLight(ox, oy, 1, 1, 0, radius, xx, xy, yx, yy, blocks, visible, w, h);
  }
  return visible;
}

export function isVisible(visible, x, y, w = MAP_W) {
  if (x < 0 || y < 0) return false;
  return visible[y * w + x] === 1;
}

export function updateExplored(explored, visible) {
  const n = Math.min(explored.length, visible.length);
  for (let i = 0; i < n; i++) {
    if (visible[i]) explored[i] = 1;
  }
}

export function fogState(explored, visible, x, y, w = MAP_W) {
  const i = y * w + x;
  if (visible[i]) return FOG.VISIBLE;
  if (explored[i]) return FOG.MEMORY;
  return FOG.HIDDEN;
}

/**
 * Mutual visibility using the same shadowcasting from both ends.
 * A wall cell is treated as seeable if either neighbour-open LOS exists.
 */
export function mutuallyVisible(grid, ax, ay, bx, by, radius, blocksLight) {
  const blocks = blocksLight || defaultBlocksLight(grid);
  const dist = Math.hypot(ax - bx, ay - by);
  if (dist > radius + 0.01) return true;
  const fromA = computeFov(grid, ax, ay, radius, blocks);
  const fromB = computeFov(grid, bx, by, radius, blocks);
  const w = grid[0].length;
  const aSeesB = fromA[by * w + bx] === 1;
  const bSeesA = fromB[ay * w + ax] === 1;
  return aSeesB === bSeesA;
}

export function revealRadius(grid, ox, oy, radius) {
  return computeFov(grid, ox, oy, radius, defaultBlocksLight(grid));
}

export { MAP_W, MAP_H };
