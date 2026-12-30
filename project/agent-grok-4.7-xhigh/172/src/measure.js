import { probabilities, basisBits, measureOnce } from './engine.js';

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
    counts[sampleFromDistribution(probs, rng)] += 1;
  }
  return counts;
}

/** Pearson chi-square vs theoretical probabilities. Zero-probability bins with counts add a penalty. */
export function chiSquareDeviation(counts, probs, shots) {
  let chi2 = 0;
  for (let i = 0; i < counts.length; i++) {
    const exp = probs[i] * shots;
    if (exp < 1e-12) {
      if (counts[i] > 0) chi2 += counts[i] * 1e6;
      continue;
    }
    const diff = counts[i] - exp;
    chi2 += (diff * diff) / exp;
  }
  return chi2;
}

export function chiSquareHint(chi2, dof) {
  const df = Math.max(1, dof);
  const ratio = chi2 / df;
  if (ratio < 1.6) return { level: 'ok', text: '与理论分布吻合良好' };
  if (ratio < 3.2) return { level: 'warn', text: '存在可察觉的统计涨落' };
  return { level: 'bad', text: '偏离理论分布较明显，可重采或增加样本' };
}

export function degreesOfFreedom(probs) {
  let k = 0;
  for (const p of probs) if (p > 1e-12) k += 1;
  return Math.max(1, k - 1);
}

export function topOutcomes(counts, numQubits, limit = 6) {
  return counts
    .map((c, i) => ({
      index: i,
      bits: basisBits(i, numQubits),
      label: `|${basisBits(i, numQubits)}⟩`,
      count: c,
    }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count || a.index - b.index)
    .slice(0, limit);
}

export function measurementStats(state, shots, options = {}) {
  const { seed, rng = seed != null ? createRng(seed) : Math.random } = options;
  const numQubits = Math.log2(state.length);
  const probs = probabilities(state);
  const counts = runMeasurements(probs, shots, rng);
  const chi2 = chiSquareDeviation(counts, probs, shots);
  const dof = degreesOfFreedom(probs);
  return {
    shots,
    counts,
    probs,
    chi2,
    dof,
    hint: chiSquareHint(chi2, dof),
    top: topOutcomes(counts, numQubits),
  };
}

export function collapseMeasurement(state, rng = Math.random) {
  return measureOnce(state, rng);
}

export function accumulateCounts(prev, outcome) {
  const next = prev ? prev.slice() : [];
  if (next.length === 0) return next;
  next[outcome] = (next[outcome] ?? 0) + 1;
  return next;
}

export function emptyCounts(dim) {
  return new Array(dim).fill(0);
}

export function totalShots(counts) {
  return counts.reduce((a, b) => a + b, 0);
}
