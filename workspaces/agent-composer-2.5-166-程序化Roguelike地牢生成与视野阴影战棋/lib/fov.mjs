import { MAP_W, MAP_H, TILE } from "./tiles.mjs";

/** @typedef {(x: number, y: number) => boolean} BlocksLightFn */

const idx = (x, y) => y * MAP_W + x;
const inBounds = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;

/**
 * Eight-octant symmetric recursive shadowcasting (exact rational slopes).
 * @param {Uint8Array[]} grid
 * @param {number} ox
 * @param {number} oy
 * @param {number} radius
 * @param {BlocksLightFn} blocksLight
 */
export function computeFov(grid, ox, oy, radius, blocksLight) {
  const vis = new Uint8Array(MAP_W * MAP_H);
  if (!inBounds(ox, oy)) return vis;
  vis[idx(ox, oy)] = 1;
  if (radius <= 0) return vis;

  const rLimitSq = (radius + 0.45) * (radius + 0.45);
  const isOpaque = (wx, wy) => !inBounds(wx, wy) || blocksLight(wx, wy);

  const roundTiesUp = (depth, sn, sd) => Math.floor((2 * depth * sn + sd) / (2 * sd));
  const roundTiesDown = (depth, sn, sd) => Math.ceil((2 * depth * sn - sd) / (2 * sd));
  const isSymmetric = (depth, col, sn1, sd1, sn2, sd2) =>
    col * sd1 >= depth * sn1 && col * sd2 <= depth * sn2;

  const octants = [
    { qx: 0, qy: -1, cx: 1, cy: 0, sn1: -1, sd1: 1, sn2: 0, sd2: 1 },
    { qx: 0, qy: -1, cx: 1, cy: 0, sn1: 0, sd1: 1, sn2: 1, sd2: 1 },
    { qx: 1, qy: 0, cx: 0, cy: 1, sn1: -1, sd1: 1, sn2: 0, sd2: 1 },
    { qx: 1, qy: 0, cx: 0, cy: 1, sn1: 0, sd1: 1, sn2: 1, sd2: 1 },
    { qx: 0, qy: 1, cx: 1, cy: 0, sn1: -1, sd1: 1, sn2: 0, sd2: 1 },
    { qx: 0, qy: 1, cx: 1, cy: 0, sn1: 0, sd1: 1, sn2: 1, sd2: 1 },
    { qx: -1, qy: 0, cx: 0, cy: 1, sn1: -1, sd1: 1, sn2: 0, sd2: 1 },
    { qx: -1, qy: 0, cx: 0, cy: 1, sn1: 0, sd1: 1, sn2: 1, sd2: 1 },
  ];

  function scanOctant(oct, depth, snStart, sdStart, snEnd, sdEnd) {
    if (depth > radius) return;
    if (snStart * sdEnd > snEnd * sdStart) return;

    const minCol = roundTiesUp(depth, snStart, sdStart);
    const maxCol = roundTiesDown(depth, snEnd, sdEnd);
    let curSnStart = snStart;
    let curSdStart = sdStart;
    let prevWall = null;

    for (let col = minCol; col <= maxCol; col++) {
      const wx = ox + oct.qx * depth + oct.cx * col;
      const wy = oy + oct.qy * depth + oct.cy * col;
      const wall = isOpaque(wx, wy);
      const distSq = depth * depth + col * col;

      if (
        (wall || isSymmetric(depth, col, curSnStart, curSdStart, snEnd, sdEnd)) &&
        distSq <= rLimitSq
      ) {
        if (inBounds(wx, wy)) vis[idx(wx, wy)] = 1;
      }

      if (prevWall !== null) {
        if (prevWall && !wall) {
          curSnStart = 2 * col - 1;
          curSdStart = 2 * depth;
        }
        if (!prevWall && wall) {
          const nextEndSn = 2 * col - 1;
          const nextEndSd = 2 * depth;
          scanOctant(oct, depth + 1, curSnStart, curSdStart, nextEndSn, nextEndSd);
        }
      }
      prevWall = wall;
    }

    if (prevWall === false) {
      scanOctant(oct, depth + 1, curSnStart, curSdStart, snEnd, sdEnd);
    }
  }

  for (const oct of octants) {
    scanOctant(oct, 1, oct.sn1, oct.sd1, oct.sn2, oct.sd2);
  }
  return vis;
}

export function defaultBlocksLight(grid) {
  return (x, y) => grid[y][x] === TILE.WALL;
}

export function updateExplored(explored, visible) {
  for (let i = 0; i < explored.length; i++) {
    if (visible[i]) explored[i] = 1;
  }
}

export const FOG = {
  HIDDEN: 0,
  MEMORY: 1,
  VISIBLE: 2,
};

export function fogState(explored, visible, x, y) {
  const id = y * MAP_W + x;
  if (visible[id]) return FOG.VISIBLE;
  if (explored[id]) return FOG.MEMORY;
  return FOG.HIDDEN;
}

export function hasLineOfSight(grid, x0, y0, x1, y1, blocksLight) {
  const vis = computeFov(
    grid,
    x0,
    y0,
    Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) + 1,
    blocksLight,
  );
  return !!vis[y1 * MAP_W + x1];
}

export function mutuallyVisible(grid, ax, ay, bx, by, radius, blocksLight) {
  const va = computeFov(grid, ax, ay, radius, blocksLight);
  const vb = computeFov(grid, bx, by, radius, blocksLight);
  const aSeesB = !!va[by * MAP_W + bx];
  const bSeesA = !!vb[ay * MAP_W + ax];
  return aSeesB === bSeesA;
}