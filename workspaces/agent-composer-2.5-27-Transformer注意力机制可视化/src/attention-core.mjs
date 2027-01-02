/** Pedagogical attention primitives (also imported by node tests). */

export function tokenize(text) {
  const t = text.trim();
  if (!t) return [];
  const hasCjk = /[\u4e00-\u9fff]/.test(t);
  if (hasCjk) {
    return t
      .replace(/([，。！？、；：])/g, ' $1 ')
      .split(/\s+/)
      .filter(Boolean);
  }
  return t.match(/[^\s]+/g) ?? [];
}

export function softmax(logits, temperature = 1) {
  const T = Math.max(temperature, 1e-6);
  const scaled = logits.map((x) => x / T);
  const max = Math.max(...scaled);
  const exps = scaled.map((x) => Math.exp(x - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

export function applyCausalMask(weights) {
  const n = weights.length;
  return weights.map((row, i) =>
    row.map((w, j) => (j > i ? 0 : w)),
  );
}

export function normalizeRows(matrix) {
  return matrix.map((row) => {
    const sum = row.reduce((a, b) => a + b, 0);
    if (sum <= 0) return row.map(() => 0);
    return row.map((v) => v / sum);
  });
}

export function scaleLogits(matrix, temperature) {
  const T = Math.max(temperature, 1e-6);
  return matrix.map((row) => row.map((v) => (v === -Infinity ? -Infinity : v / T)));
}

export function maskedSoftmaxRows(logits, temperature, causal) {
  const n = logits.length;
  return logits.map((row, i) => {
    const masked = row.map((v, j) => {
      if (v === -Infinity) return -Infinity;
      if (causal && j > i) return -Infinity;
      return v;
    });
    const finite = masked.filter((v) => v !== -Infinity);
    if (finite.length === 0) return masked.map(() => 0);
    const probs = softmax(
      masked.map((v) => (v === -Infinity ? -1e9 : v)),
      temperature,
    );
    if (causal) {
      return probs.map((p, j) => (j > i ? 0 : p));
    }
    return probs;
  });
}

export function mergeHeads(headMatrices, weights) {
  const n = headMatrices[0].length;
  const out = Array.from({ length: n }, () => Array(n).fill(0));
  headMatrices.forEach((mat, h) => {
    const w = weights[h] ?? 1 / headMatrices.length;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        out[i][j] += w * mat[i][j];
      }
    }
  });
  return normalizeRows(out);
}