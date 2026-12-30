/** @typedef {'random'|'reversed'|'nearlySorted'|'sawtooth'} DistributionId */

/**
 * @param {number} n
 * @param {DistributionId} kind
 * @param {() => number} rng
 */
export function generateDistribution(n, kind, rng = Math.random) {
  const size = Math.max(2, Math.min(200, n | 0));
  let base;
  switch (kind) {
    case 'reversed':
      base = Array.from({ length: size }, (_, i) => size - i);
      break;
    case 'nearlySorted': {
      base = Array.from({ length: size }, (_, i) => i + 1);
      const swaps = Math.max(1, Math.floor(size * 0.05));
      for (let s = 0; s < swaps; s++) {
        const i = Math.floor(rng() * size);
        const j = Math.floor(rng() * size);
        [base[i], base[j]] = [base[j], base[i]];
      }
      break;
    }
    case 'sawtooth': {
      base = [];
      const teeth = Math.max(2, Math.floor(size / 8));
      for (let i = 0; i < size; i++) {
        const period = Math.floor(size / teeth);
        const pos = i % (period || 1);
        base.push((pos % 3) + 1);
      }
      break;
    }
    case 'random':
    default:
      base = Array.from({ length: size }, () => 1 + Math.floor(rng() * size));
      break;
  }
  return base;
}

export const DISTRIBUTIONS = [
  { id: 'random', label: '完全随机' },
  { id: 'reversed', label: '完全逆序' },
  { id: 'nearlySorted', label: '近乎有序' },
  { id: 'sawtooth', label: '大量重复（锯齿）' },
];