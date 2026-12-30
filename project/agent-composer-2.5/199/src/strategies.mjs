import { decodePipeline, greedyPick, samplePick } from './decode-math.mjs';
import { getStepCandidates } from './presets.mjs';
import { detectRepeatSpans } from './engine.mjs';

export const STRATEGY_DEFS = [
  {
    id: 'greedy',
    label: 'Greedy 贪婪',
    greedy: true,
    temperature: 1,
    topK: 24,
    topP: 1,
    repetitionPenalty: 1,
  },
  {
    id: 'cold',
    label: '低温 0.3',
    temperature: 0.3,
    topK: 24,
    topP: 1,
    repetitionPenalty: 1.05,
  },
  {
    id: 'nucleus',
    label: '核采样 0.8 / P0.9',
    temperature: 0.8,
    topK: 24,
    topP: 0.9,
    repetitionPenalty: 1.1,
  },
  {
    id: 'hot',
    label: '高温 1.7',
    temperature: 1.7,
    topK: 24,
    topP: 0.95,
    repetitionPenalty: 1,
  },
];

function stepOnce(preset, tokens, def, rng) {
  const cands = getStepCandidates(preset, tokens);
  const pipe = decodePipeline(cands, {
    temperature: def.temperature,
    topK: def.topK,
    topP: def.topP,
    repetitionPenalty: def.repetitionPenalty,
    historyTokens: tokens,
  });
  const pick = def.greedy
    ? greedyPick(cands, pipe)
    : samplePick(cands, pipe, rng);
  const logP = Math.log(Math.max(pick.prob, 1e-12));
  return {
    token: pick.token,
    prob: pick.prob,
    logP,
    entropy: pipe.finalEntropy,
  };
}

export function rolloutStrategy(preset, def, options = {}) {
  const maxSteps = options.maxSteps ?? 8;
  const rng = options.rng || Math.random;
  const tokens = [];
  let sumLog = 0;
  const entropies = [];
  for (let i = 0; i < maxSteps; i++) {
    const s = stepOnce(preset, tokens, def, rng);
    tokens.push(s.token);
    sumLog += s.logP;
    entropies.push(s.entropy);
  }
  const repeats = detectRepeatSpans(tokens);
  return { tokens, sumLog, entropies, repeats };
}

export function repeatTokenCount(tokens) {
  const seen = new Set();
  let dup = 0;
  for (const t of tokens) {
    if (seen.has(t)) dup += 1;
    seen.add(t);
  }
  return dup;
}