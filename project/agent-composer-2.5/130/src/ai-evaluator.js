import { COLS, ROWS, AI } from "./constants.js";
import { canPlace, ghostY, spawnX, spawnY } from "./shapes.js";
import { simulateHardDrop } from "./tetris-engine.js";

export function columnHeights(board) {
  const h = Array(COLS).fill(0);
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (board[r][c] !== 0) {
        h[c] = ROWS - r;
        break;
      }
    }
  }
  return h;
}

export function aggregateHeight(heights) {
  return heights.reduce((s, v) => s + v, 0);
}

export function bumpiness(heights) {
  let sum = 0;
  for (let i = 0; i < heights.length - 1; i++) {
    sum += Math.abs(heights[i] - heights[i + 1]);
  }
  return sum;
}

export function countHoles(board) {
  let holes = 0;
  for (let c = 0; c < COLS; c++) {
    let blocked = false;
    for (let r = 0; r < ROWS; r++) {
      if (board[r][c] !== 0) blocked = true;
      else if (blocked) holes++;
    }
  }
  return holes;
}

export function boardFeatures(board) {
  const heights = columnHeights(board);
  return {
    height: aggregateHeight(heights),
    lines: 0,
    holes: countHoles(board),
    bumpiness: bumpiness(heights),
    heights,
  };
}

export function scoreFeatures(features, weights) {
  return (
    weights.height * features.height +
    weights.lines * features.lines +
    weights.holes * features.holes +
    weights.bumpiness * features.bumpiness
  );
}

export function featureContributions(features, weights) {
  return {
    height: weights.height * features.height,
    lines: weights.lines * features.lines,
    holes: weights.holes * features.holes,
    bumpiness: weights.bumpiness * features.bumpiness,
  };
}

export function enumeratePlacements(board, type) {
  const placements = [];
  const sx = spawnX(type);
  const sy = spawnY(type);
  for (let rot = 0; rot < 4; rot++) {
    for (let x = -2; x < COLS + 2; x++) {
      if (!canPlace(board, type, rot, x, sy)) continue;
      const sim = simulateHardDrop(board, type, rot, x, sy);
      if (!sim || sim.gameOver) continue;
      const feats = boardFeatures(sim.board);
      feats.lines = sim.cleared;
      placements.push({
        type,
        rot,
        x,
        y: sim.y,
        board: sim.board,
        features: feats,
        cleared: sim.cleared,
      });
    }
  }
  return placements;
}

export function chooseBestPlacement(board, type, weights) {
  const placements = enumeratePlacements(board, type);
  if (!placements.length) return null;
  let best = null;
  let bestScore = -Infinity;
  for (const p of placements) {
    const sc = scoreFeatures(p.features, weights);
    if (sc > bestScore) {
      bestScore = sc;
      best = { ...p, score: sc };
    }
  }
  return best;
}

export function rankPlacements(board, type, weights, topN = 3) {
  const placements = enumeratePlacements(board, type);
  const ranked = placements
    .map((p) => ({ ...p, score: scoreFeatures(p.features, weights) }))
    .sort((a, b) => b.score - a.score);
  return ranked.slice(0, topN);
}

export function decideMove(state, weights) {
  const { board, current, hold, holdUsed, queue } = state;
  const candidates = [];

  const playTypes = [{ type: current, usedHold: false }];
  if (!holdUsed) {
    if (hold === null) {
      const nextType = queue[0];
      if (nextType) playTypes.push({ type: nextType, usedHold: true });
    } else {
      playTypes.push({ type: hold, usedHold: true });
    }
  }

  for (const opt of playTypes) {
    const best = chooseBestPlacement(board, opt.type, weights);
    if (best) candidates.push({ ...best, usedHold: opt.usedHold, playType: opt.type });
  }

  if (!candidates.length) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0];
}

export function cloneWeights(w = AI.DEFAULT_WEIGHTS) {
  return { ...w };
}

export function randomWeights(rng = Math.random) {
  return {
    height: (rng() * 2 - 1) * 2,
    lines: rng() * 2,
    holes: (rng() * 2 - 1) * 2,
    bumpiness: (rng() * 2 - 1) * 2,
  };
}

export function normalizeWeightsForBar(weights) {
  return [
    { key: "height", label: "高度", value: weights.height },
    { key: "lines", label: "消行", value: weights.lines },
    { key: "holes", label: "空洞", value: weights.holes },
    { key: "bumpiness", label: "凹凸", value: weights.bumpiness },
  ];
}