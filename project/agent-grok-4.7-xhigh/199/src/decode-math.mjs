/** @typedef {{ token: string; logit: number }} Candidate */

const EPS = 1e-12;

export function clamp(x, lo, hi) {
  return Math.min(hi, Math.max(lo, x));
}

export function softmaxFromLogits(logits, temperature = 1) {
  const t = Math.max(Number(temperature) || 1, 1e-6);
  const scaled = logits.map((l) => l / t);
  let max = -Infinity;
  for (const v of scaled) if (v > max) max = v;
  const exps = scaled.map((v) => (Number.isFinite(v) ? Math.exp(v - max) : 0));
  const sum = exps.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) return logits.map(() => 1 / Math.max(1, logits.length));
  return exps.map((e) => e / sum);
}

export function shannonEntropy(probs) {
  let h = 0;
  for (const p of probs) {
    if (p > 1e-15) h -= p * Math.log2(p);
  }
  return h;
}

export function perplexityFromEntropy(entropy) {
  return Math.pow(2, entropy);
}

export function perplexityFromProbs(probs) {
  return perplexityFromEntropy(shannonEntropy(probs));
}

export function logProbsFromProbs(probs) {
  return probs.map((p) => (p > EPS ? Math.log(p) : -Infinity));
}

/**
 * HuggingFace-style repetition penalty on logits:
 * positive scores are divided, negative scores are multiplied.
 * Repeated occurrences compound the penalty.
 */
export function applyRepetitionPenaltyToLogits(logits, tokens, historyTokens, penalty) {
  const p = Number(penalty);
  if (!(p > 1) || !historyTokens?.length) return logits.slice();
  const freq = new Map();
  for (const t of historyTokens) freq.set(t, (freq.get(t) || 0) + 1);
  return logits.map((logit, i) => {
    const n = freq.get(tokens[i]) || 0;
    if (!n || !Number.isFinite(logit)) return logit;
    const factor = Math.pow(p, n);
    return logit > 0 ? logit / factor : logit * factor;
  });
}

export function argsortDesc(values) {
  return values
    .map((v, i) => ({ v, i }))
    .sort((a, b) => b.v - a.v || a.i - b.i)
    .map((x) => x.i);
}

export function renormalizeMasked(probs, mask) {
  const kept = probs.map((p, i) => (mask[i] ? p : 0));
  const sum = kept.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) {
    const n = mask.filter(Boolean).length || probs.length;
    return probs.map((_, i) => (mask[i] || n === probs.length ? 1 / n : 0));
  }
  return kept.map((p) => p / sum);
}

export function filterTopK(probs, k) {
  const n = probs.length;
  const kk = clamp(Math.round(k) || n, 1, n);
  const order = argsortDesc(probs);
  const mask = probs.map(() => false);
  for (let j = 0; j < kk; j++) mask[order[j]] = true;
  const massBefore = probs.reduce((s, p, i) => s + (mask[i] ? p : 0), 0);
  return {
    mask,
    probs: renormalizeMasked(probs, mask),
    keptCount: kk,
    massBefore,
  };
}

export function filterTopP(probs, pThreshold) {
  const n = probs.length;
  const pCut = clamp(Number(pThreshold) || 1, 0, 1);
  const order = argsortDesc(probs);
  const mask = probs.map(() => false);
  let cum = 0;
  let keptCount = 0;
  for (let j = 0; j < n; j++) {
    const i = order[j];
    if (probs[i] <= 0 && keptCount > 0) break;
    mask[i] = true;
    cum += probs[i];
    keptCount += 1;
    if (cum >= pCut) break;
  }
  if (keptCount === 0 && n) {
    mask[order[0]] = true;
    keptCount = 1;
    cum = probs[order[0]];
  }
  return {
    mask,
    probs: renormalizeMasked(probs, mask),
    keptCount,
    massBefore: cum,
  };
}

export function combineNucleus(probs, topK, topP) {
  const kRes = filterTopK(probs, topK);
  const pRes = filterTopP(kRes.probs, topP);
  const mask = probs.map((_, i) => kRes.mask[i] && pRes.mask[i]);
  const keptCount = mask.filter(Boolean).length;
  const massBefore = probs.reduce((s, p, i) => s + (mask[i] ? p : 0), 0);
  return {
    mask,
    probs: renormalizeMasked(probs, mask),
    keptCount,
    massBefore,
    afterK: kRes,
    afterP: pRes,
  };
}

/**
 * Five-stage decode pipeline matching the observatory:
 * raw logits → temperature softmax → top-k/top-p nucleus → repetition penalty → sample dist.
 */
export function decodePipeline(candidates, options = {}) {
  const temperature = options.temperature ?? 1;
  const topK = options.topK ?? candidates.length;
  const topP = options.topP ?? 1;
  const repetitionPenalty = options.repetitionPenalty ?? 1;
  const historyTokens = options.historyTokens ?? [];

  const tokens = candidates.map((c) => c.token);
  const rawLogits = candidates.map((c) => c.logit);
  const scaledLogits = rawLogits.map((z) => z / Math.max(temperature, 1e-6));
  const tempProbs = softmaxFromLogits(rawLogits, temperature);
  const entropy = shannonEntropy(tempProbs);
  const perplexity = perplexityFromEntropy(entropy);

  const nucleus = combineNucleus(tempProbs, topK, topP);
  const nucleusLogits = logProbsFromProbs(nucleus.probs);
  const historyMask = tokens.map((tok) => historyTokens.includes(tok));
  const penalizedLogits = applyRepetitionPenaltyToLogits(
    nucleusLogits,
    tokens,
    historyTokens,
    repetitionPenalty,
  );
  const finalProbs = softmaxFromLogits(
    penalizedLogits.map((z, i) => (nucleus.mask[i] ? z : -Infinity)),
    1,
  );
  const keptFinal = finalProbs.filter((_, i) => nucleus.mask[i]);
  const finalEntropy = shannonEntropy(keptFinal);
  const finalPpl = perplexityFromEntropy(finalEntropy);

  return {
    tokens,
    rawLogits,
    scaledLogits,
    tempProbs,
    entropy,
    perplexity,
    nucleusMask: nucleus.mask,
    nucleusProbs: nucleus.probs,
    keptCount: nucleus.keptCount,
    nucleusMass: nucleus.massBefore,
    historyMask,
    penalizedLogits,
    finalProbs,
    finalEntropy,
    finalPpl,
    temperature,
    topK,
    topP,
    repetitionPenalty,
  };
}

export function greedyPick(candidates, pipeline) {
  let best = 0;
  let bestP = -1;
  pipeline.finalProbs.forEach((p, i) => {
    if (p > bestP) {
      bestP = p;
      best = i;
    }
  });
  return {
    index: best,
    token: candidates[best].token,
    prob: pipeline.finalProbs[best],
    logProb: Math.log(Math.max(pipeline.finalProbs[best], EPS)),
  };
}

export function samplePick(candidates, pipeline, rng = Math.random) {
  const probs = pipeline.finalProbs;
  const r = clamp(rng(), 0, 0.999999999);
  let cum = 0;
  for (let i = 0; i < probs.length; i++) {
    cum += probs[i];
    if (r <= cum) {
      return {
        index: i,
        token: candidates[i].token,
        prob: probs[i],
        logProb: Math.log(Math.max(probs[i], EPS)),
        roll: r,
        cdf: cum,
      };
    }
  }
  for (let i = probs.length - 1; i >= 0; i--) {
    if (probs[i] > 0) {
      return {
        index: i,
        token: candidates[i].token,
        prob: probs[i],
        logProb: Math.log(Math.max(probs[i], EPS)),
        roll: r,
        cdf: 1,
      };
    }
  }
  return {
    index: 0,
    token: candidates[0].token,
    prob: probs[0],
    logProb: Math.log(Math.max(probs[0], EPS)),
    roll: r,
    cdf: 1,
  };
}

export function cumulativeDistribution(probs) {
  const cdf = [];
  let cum = 0;
  for (const p of probs) {
    cum += p;
    cdf.push(cum);
  }
  if (cdf.length) cdf[cdf.length - 1] = 1;
  return cdf;
}

/** GNMT length penalty: score = sumLogProb / ((5+len)/6)^alpha */
export function lengthNormalizedScore(sumLogProb, length, alpha) {
  const len = Math.max(1, length);
  const a = Number(alpha) || 0;
  const penalty = Math.pow((5 + len) / 6, a);
  return sumLogProb / penalty;
}

export function pickByToken(candidates, pipeline, token) {
  const index = candidates.findIndex((c) => c.token === token);
  if (index < 0) return null;
  const prob = pipeline.finalProbs[index] || pipeline.tempProbs[index] || 0;
  return {
    index,
    token,
    prob,
    logProb: Math.log(Math.max(prob, EPS)),
    forced: true,
  };
}
