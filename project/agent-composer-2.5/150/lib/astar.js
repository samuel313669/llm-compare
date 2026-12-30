import { GW, GH, GSIZE, RES, worldToGrid } from "./constants.js";
import { MinHeap } from "./heap.js";

const DIRS_8 = [
  [1, 0, 1.0],
  [-1, 0, 1.0],
  [0, 1, 1.0],
  [0, -1, 1.0],
  [1, 1, 1.4142],
  [1, -1, 1.4142],
  [-1, 1, 1.4142],
  [-1, -1, 1.4142],
];

function findNearestClearCell(costGrid, logOdds, gx, gy, allowUnknown, maxRadius) {
  const isValid = (x, y) => {
    if (x < 0 || x >= GW || y < 0 || y >= GH) return false;
    const idx = y * GW + x;
    if (costGrid[idx] === 255) return false;
    if (!allowUnknown && logOdds[idx] > -0.15) return false;
    return true;
  };
  if (isValid(gx, gy)) return [gx, gy];
  for (let r = 1; r <= maxRadius; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        if (isValid(gx + dx, gy + dy)) return [gx + dx, gy + dy];
      }
    }
  }
  return null;
}

export function isSegmentClear(costGrid, logOdds, ax, ay, bx, by, allowUnknown) {
  const dist = Math.hypot(bx - ax, by - ay);
  const steps = Math.max(2, Math.ceil(dist / (RES * 0.6)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t;
    const [gx, gy] = worldToGrid(x, y);
    const idx = gy * GW + gx;
    if (costGrid[idx] === 255) return false;
    if (!allowUnknown && Math.abs(logOdds[idx]) <= 0.22) return false;
  }
  return true;
}

export function planAStar(logOdds, costGrid, startX, startY, goalX, goalY, opts = {}) {
  const { knownSafeOnly = false, allowGoalUnknown = true } = opts;
  let [sx, sy] = worldToGrid(startX, startY);
  let [gx, gy] = worldToGrid(goalX, goalY);

  const sClear = findNearestClearCell(costGrid, logOdds, sx, sy, true, 5);
  if (sClear) [sx, sy] = sClear;

  if (costGrid[gy * GW + gx] === 255) {
    const gClear = findNearestClearCell(
      costGrid,
      logOdds,
      gx,
      gy,
      !knownSafeOnly,
      6,
    );
    if (!gClear) return null;
    [gx, gy] = gClear;
  }

  const startIdx = sy * GW + sx;
  const goalIdx = gy * GW + gx;
  if (startIdx === goalIdx) return [{ x: goalX, y: goalY }];

  const gScore = new Float32Array(GSIZE);
  gScore.fill(1e9);
  const cameFrom = new Int32Array(GSIZE);
  cameFrom.fill(-1);
  const closed = new Uint8Array(GSIZE);

  const heap = new MinHeap();
  gScore[startIdx] = 0;
  heap.push(startIdx, Math.hypot(gx - sx, gy - sy));

  let found = false;

  while (heap.size > 0) {
    const cur = heap.pop();
    if (cur === goalIdx) {
      found = true;
      break;
    }
    if (closed[cur]) continue;
    closed[cur] = 1;

    const cx = cur % GW;
    const cy = (cur / GW) | 0;

    for (let d = 0; d < 8; d++) {
      const nx = cx + DIRS_8[d][0];
      const ny = cy + DIRS_8[d][1];
      if (nx < 0 || nx >= GW || ny < 0 || ny >= GH) continue;
      const nidx = ny * GW + nx;
      if (closed[nidx]) continue;

      if (d >= 4) {
        if (costGrid[cy * GW + nx] === 255 || costGrid[ny * GW + cx] === 255)
          continue;
      }

      const cval = costGrid[nidx];
      if (cval === 255 && nidx !== startIdx && nidx !== goalIdx) continue;

      const lval = logOdds[nidx];
      const isUnknown = Math.abs(lval) <= 0.22;
      if (knownSafeOnly && isUnknown && nidx !== goalIdx) continue;
      if (!allowGoalUnknown && isUnknown) continue;

      const stepCost =
        DIRS_8[d][2] * (1 + cval * 0.03 + (isUnknown ? 1.8 : 0));
      const tentative = gScore[cur] + stepCost;
      if (tentative < gScore[nidx]) {
        cameFrom[nidx] = cur;
        gScore[nidx] = tentative;
        const dx = Math.abs(gx - nx);
        const dy = Math.abs(gy - ny);
        const h = dx + dy + (1.4142 - 2) * Math.min(dx, dy);
        heap.push(nidx, tentative + h * 1.05);
      }
    }
  }

  if (!found) return null;

  const raw = [];
  let cur = goalIdx;
  while (cur !== -1 && cur !== startIdx) {
    const px = (cur % GW + 0.5) * RES;
    const py = (((cur / GW) | 0) + 0.5) * RES;
    raw.push({ x: px, y: py });
    cur = cameFrom[cur];
  }
  raw.reverse();
  if (raw.length === 0) return [{ x: goalX, y: goalY }];
  raw[raw.length - 1] = { x: (gx + 0.5) * RES, y: (gy + 0.5) * RES };

  const smooth = [];
  let anchor = { x: startX, y: startY };
  let i = 0;
  while (i < raw.length) {
    let furthest = i;
    for (let j = raw.length - 1; j > i; j--) {
      if (
        isSegmentClear(
          costGrid,
          logOdds,
          anchor.x,
          anchor.y,
          raw[j].x,
          raw[j].y,
          !knownSafeOnly,
        )
      ) {
        furthest = j;
        break;
      }
    }
    smooth.push(raw[furthest]);
    anchor = raw[furthest];
    i = furthest + 1;
  }
  return smooth;
}