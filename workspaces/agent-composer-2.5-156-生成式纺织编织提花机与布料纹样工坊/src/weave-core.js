import { makeEmptyMatrix } from "./matrix.js";

/**
 * Drawdown[r,c] = OR_s (liftedShafts[r,s] AND Threading[s,c])
 * liftedShafts from treadling row r + tie-up columns.
 */
export function computeDrawdown(draft) {
  const {
    warpCount: W,
    weftCount: H,
    shafts: S,
    treadles: T,
    threading,
    tieUp,
    treadling,
  } = draft;

  const dd = makeEmptyMatrix(H, W, 0);
  let warpUpCount = 0;

  for (let r = 0; r < H; r++) {
    const lifted = new Uint8Array(S);
    for (let t = 0; t < T; t++) {
      if (treadling[r][t]) {
        for (let s = 0; s < S; s++) {
          if (tieUp[s][t]) lifted[s] = 1;
        }
      }
    }
    for (let c = 0; c < W; c++) {
      let up = 0;
      for (let s = 0; s < S; s++) {
        if (lifted[s] && threading[s][c]) {
          up = 1;
          break;
        }
      }
      dd[r][c] = up;
      warpUpCount += up;
    }
  }

  const warpUpRatio = W * H > 0 ? warpUpCount / (W * H) : 0.5;
  return { drawdown: dd, warpUpRatio };
}

export function analyzeFloats(drawdown, floatThreshold = 4) {
  const H = drawdown.length;
  const W = drawdown[0]?.length ?? 0;
  const hazard = makeEmptyMatrix(H, W, 0);
  let maxWarp = 0;
  let maxWeft = 0;

  for (let c = 0; c < W; c++) {
    let allOne = true;
    let firstZero = -1;
    for (let r = 0; r < H; r++) {
      if (drawdown[r][c] === 0) {
        allOne = false;
        firstZero = r;
        break;
      }
    }
    if (allOne) {
      maxWarp = Math.max(maxWarp, H);
      if (H > floatThreshold) {
        for (let r = 0; r < H; r++) hazard[r][c] = 1;
      }
      continue;
    }
    let run = 0;
    for (let step = 1; step <= H; step++) {
      const r = (firstZero + step) % H;
      if (drawdown[r][c] === 1) {
        run++;
      } else {
        if (run > 0) {
          if (run > maxWarp) maxWarp = run;
          if (run > floatThreshold) {
            for (let k = 1; k <= run; k++) {
              hazard[(r - k + H) % H][c] = 1;
            }
          }
          run = 0;
        }
      }
    }
  }

  for (let r = 0; r < H; r++) {
    let allZero = true;
    let firstOne = -1;
    for (let c = 0; c < W; c++) {
      if (drawdown[r][c] === 1) {
        allZero = false;
        firstOne = c;
        break;
      }
    }
    if (allZero) {
      maxWeft = Math.max(maxWeft, W);
      if (W > floatThreshold) {
        for (let c = 0; c < W; c++) hazard[r][c] = 1;
      }
      continue;
    }
    let run = 0;
    for (let step = 1; step <= W; step++) {
      const c = (firstOne + step) % W;
      if (drawdown[r][c] === 0) {
        run++;
      } else {
        if (run > 0) {
          if (run > maxWeft) maxWeft = run;
          if (run > floatThreshold) {
            for (let k = 1; k <= run; k++) {
              hazard[r][(c - k + W) % W] = 1;
            }
          }
          run = 0;
        }
      }
    }
  }

  let hazardCellCount = 0;
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      hazardCellCount += hazard[r][c];
    }
  }

  return { hazard, maxWarpFloat: maxWarp, maxWeftFloat: maxWeft, hazardCellCount };
}

export function recomputeDraftMetrics(draft, floatThreshold = 4) {
  const { drawdown, warpUpRatio } = computeDrawdown(draft);
  const floats = analyzeFloats(drawdown, floatThreshold);
  return { drawdown, warpUpRatio, ...floats };
}