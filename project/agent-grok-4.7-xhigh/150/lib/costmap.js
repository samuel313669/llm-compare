import {
  GW,
  GH,
  GSIZE,
  HARD_OFFSETS,
  SOFT_OFFSETS,
  INFLATE_HARD_R,
  INFLATE_SOFT_R,
} from "./constants.js";

export function rebuildCostGrid(logOdds, costGrid, occThreshold = 0.35) {
  costGrid.fill(0);
  for (let gy = 0; gy < GH; gy++) {
    for (let gx = 0; gx < GW; gx++) {
      const idx = gy * GW + gx;
      if (logOdds[idx] > occThreshold) {
        for (let k = 0; k < SOFT_OFFSETS.length; k++) {
          const o = SOFT_OFFSETS[k];
          const nx = gx + o.dx;
          const ny = gy + o.dy;
          if (nx < 0 || nx >= GW || ny < 0 || ny >= GH) continue;
          const nidx = ny * GW + nx;
          if (o.d <= INFLATE_HARD_R) {
            costGrid[nidx] = 255;
          } else if (costGrid[nidx] < 255) {
            const sc = Math.round(
              ((INFLATE_SOFT_R - o.d) / (INFLATE_SOFT_R - INFLATE_HARD_R)) * 140,
            );
            if (sc > costGrid[nidx]) costGrid[nidx] = sc;
          }
        }
      }
    }
  }
  return costGrid;
}

export function createCostGrid() {
  return new Uint8Array(GSIZE);
}

export { HARD_OFFSETS };
