import { probabilities } from './engine.js';

/** Mulberry32 PRNG for reproducible sampling */
export function createRng(seed = 0x9e3779b9) {
  let s = seed >>> 0;
  return function rng() {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleFromDistribution(probs, rng = Math.random) {
  let r = rng();
  for (let i = 0; i < probs.length; i++) {
    r -= probs[i];
    if (r <= 0) return i;
  }
  return probs.length - 1;
}

export function runMeasurements(probs, shots, rng = Math.random) {
  const counts = new Array(probs.length).fill(0);
  for (let s = 0; s < shots; s++) {
    counts[sampleFromDistribution(probs, rng)]++;
  }
  return counts;
}

/** Pearson chi-square vs theoretical probabilities */
export function chiSquareDeviation(counts, probs, shots) {
  let chi2 = 0;
  for (let i = 0; i < counts.length; i++) {
    const exp = probs[i] * shots;
    if (exp < 1e-12) continue;
    const diff = counts[i] - exp;
    chi2 += (diff * diff) / exp;
  }
  return chi2;
}

export function topOutcomes(counts, labels, limit = 5) {
  return counts
    .map((c, i) => ({ label: labels[i], count: c }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function measurementStats(state, shots, options = {}) {
  const { seed, rng = seed != null ? createRng(seed) : Math.random } = options;
  const probs = probabilities(state);
  const counts = runMeasurements(probs, shots, rng);
  const labels = state.map((_, i) => i);
  return {
    shots,
    counts,
    chi2: chiSquareDeviation(counts, probs, shots),
    top: topOutcomes(
      counts,
      labels.map((i) => i.toString(2).padStart(Math.log2(state.length), '0')),
    ),
  };
}