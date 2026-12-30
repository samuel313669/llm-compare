export const HEATMAP_WEEKS = 16;
export const HEATMAP_DAYS = 7;

/** GitHub-like contribution level 0–4 */
export function contributionLevel(count) {
  if (count <= 0) return 0;
  if (count <= 2) return 1;
  if (count <= 5) return 2;
  if (count <= 9) return 3;
  return 4;
}

/**
 * Deterministic pseudo-random grid for demo heatmap.
 * @param {number} seed
 * @returns {number[][]} weeks × days commit counts
 */
export function generateContributionGrid(seed = 42) {
  let s = seed >>> 0;
  const next = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };

  const grid = [];
  for (let w = 0; w < HEATMAP_WEEKS; w++) {
    const week = [];
    for (let d = 0; d < HEATMAP_DAYS; d++) {
      const r = next();
      let count = 0;
      if (r > 0.35) count = Math.floor(r * 12);
      week.push(count);
    }
    grid.push(week);
  }
  return grid;
}