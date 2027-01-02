/** @typedef {{ token: string; logit: number }} Candidate */

export function softmaxFromLogits(logits, temperature = 1) {
  const t = Math.max(temperature, 1e-6);
  const scaled = logits.map((l) => l / t);
  const max = Math.max(...scaled);
  const exps = scaled.map((l) => Math.exp(l - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

export function shannonEntropy(probs) {
  let h = 0;
  for (const p of probs) {
    if (p > 1e-15) h -= p * Math.log2(p);
  }
  return h;
}

export function perplexityFromProbs(probs) {
  const h = shannonEntropy(probs);
  return Math.pow(2, h);
}

export function applyRepetitionPenaltyToLogits(candidates, historyTokens, penalty) {
  if (penalty <= 1 || !historyTokens.length) {
    return candidates.map((c) => c.logit);
  }
  const hist = new Map();
  for (const t of historyTokens) hist.set(t, (hist.get(t) || 0) + 1);
  return candidates.map((c) => {
    const n = hist.get(c.token);
    if (!n) return c.logit;
    return c.logit / Math.pow(penalty, n);
  });
}

export function filterTopK(candidates, probs, k) {
  const n = Math.min(k, candidates.length);
  const idx = probs
    .map((p, i) => ({ p, i }))
    .sort((a, b) => b.p - a.p)
    .slice(0, n)
    .map((x) => x.i);
  const mask = candidates.map((_, i) => idx.includes(i));
  const keptProbs = probs.map((p, i) => (mask[i] ? p : 0));
  const sum = keptProbs.reduce((a, b) => a + b, 0);
  const normed =
    sum > 0 ? keptProbs.map((p) => p / sum) : keptProbs.map(() => 0);
  return { mask, probs: normed, keptCount: n };
}

export function filterTopP(candidates, probs, pThreshold) {
  const order = probs
    .map((p, i) => ({ p, i }))
    .sort((a, b) => b.p - a.p);
  let cum = 0;
  const keep = new Set();
  for (let j = 0; j < order.length; j++) {
    keep.add(order[j].i);
    cum += order[j].p;
    if (cum >= pThreshold && j > 0) break;
  }
  if (keep.size === 0 && order.length) keep.add(order[0].i);
  const mask = candidates.map((_, i) => keep.has(i));
  const keptProbs = probs.map((p, i) => (mask[i] ? p : 0));
  const sum = keptProbs.reduce((a, b) => a + b, 0);
  const massBefore = cum;
  const normed =
    sum > 0 ? keptProbs.map((p) => p / sum) : keptProbs.map(() => 0);
  return { mask, probs: normed, keptCount: keep.size, massBefore };
}

export function combineFilters(candidates, baseProbs, topK, topP) {
  const kRes = filterTopK(candidates, baseProbs, topK);
  const afterK = kRes.probs;
  const pRes = filterTopP(candidates, afterK, topP);
  return {
    mask: pRes.mask,
    probs: pRes.probs,
    keptCount: pRes.keptCount,
    massBefore: pRes.massBefore,
  };
}

/**
 * Full decode pipeline from raw candidates to final sampling distribution.
 */
export function decodePipeline(candidates, options) {
  const {
    temperature = 1,
    topK = 40,
    topP = 1,
    repetitionPenalty = 1,
    historyTokens = [],
  } = options;

  const rawLogits = candidates.map((c) => c.logit);
  const penalizedLogits = applyRepetitionPenaltyToLogits(
    candidates,
    historyTokens,
    repetitionPenalty,
  );
  const tempProbs = softmaxFromLogits(penalizedLogits, temperature);
  const afterTempEntropy = shannonEntropy(tempProbs);
  const afterTempPpl = perplexityFromProbs(tempProbs);

  const nucleus = combineFilters(candidates, tempProbs, topK, topP);
  const finalProbs = nucleus.probs;
  const finalEntropy = shannonEntropy(finalProbs.filter((p, i) => nucleus.mask[i]));
  const finalPpl = perplexityFromProbs(finalProbs);

  return {
    rawLogits,
    penalizedLogits,
    tempProbs,
    finalProbs,
    nucleusMask: nucleus.mask,
    keptCount: nucleus.keptCount,
    nucleusMass: nucleus.massBefore,
    entropy: afterTempEntropy,
    perplexity: afterTempPpl,
    finalEntropy,
    finalPpl,
  };
}

export function greedyPick(candidates, pipeline) {
  let best = -1;
  let bestP = -1;
  pipeline.finalProbs.forEach((p, i) => {
    if (p > bestP) {
      bestP = p;
      best = i;
    }
  });
  if (best < 0) best = 0;
  return { index: best, token: candidates[best].token, prob: bestP };
}

export function samplePick(candidates, pipeline, rng = Math.random) {
  const probs = pipeline.finalProbs;
  const r = rng();
  let cum = 0;
  for (let i = 0; i < probs.length; i++) {
    cum += probs[i];
    if (r <= cum) {
      return { index: i, token: candidates[i].token, prob: probs[i], roll: r };
    }
  }
  const last = probs.length - 1;
  return {
    index: last,
    token: candidates[last].token,
    prob: probs[last],
    roll: r,
  };
}

export function lengthNormalizedScore(sumLogProb, length, alpha) {
  const len = Math.max(1, length);
  const penalty = Math.pow((5 + len) / 6, alpha);
  return sumLogProb / penalty;
}