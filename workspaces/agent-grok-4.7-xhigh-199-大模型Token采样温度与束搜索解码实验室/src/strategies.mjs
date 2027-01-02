import { decodePipeline, greedyPick, samplePick } from './decode-math.mjs';
import { getStepCandidates } from './presets.mjs';
import { detectRepeatSpans, repeatedTokenCount } from './engine.mjs';

export const STRATEGY_DEFS = [
  {
    id: 'greedy',
    label: '贪婪解码 Greedy',
    blurb: '每步取最大概率，低温下易陷入复读',
    greedy: true,
    temperature: 1,
    topK: 24,
    topP: 1,
    repetitionPenalty: 1,
  },
  {
    id: 'cold',
    label: '低温精准采样 T=0.3',
    blurb: '分布尖锐，输出稳定但多样性低',
    temperature: 0.3,
    topK: 24,
    topP: 1,
    repetitionPenalty: 1.05,
  },
  {
    id: 'nucleus',
    label: '均衡核采样 T=0.8 / P=0.9',
    blurb: '截断长尾后按核池抽样，流畅与变化兼顾',
    temperature: 0.8,
    topK: 24,
    topP: 0.9,
    repetitionPenalty: 1.1,
  },
  {
    id: 'hot',
    label: '高温发散采样 T=1.75',
    blurb: '分布趋于平坦，联想跳脱、风险更高',
    temperature: 1.75,
    topK: 24,
    topP: 0.95,
    repetitionPenalty: 1,
  },
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed) {
  if (typeof seed === 'function') return seed;
  if (typeof seed === 'number') return mulberry32(seed);
  return Math.random;
}

function stepOnce(preset, tokens, def, rng) {
  const cands = getStepCandidates(preset, tokens);
  const pipe = decodePipeline(cands, {
    temperature: def.temperature,
    topK: def.topK,
    topP: def.topP,
    repetitionPenalty: def.repetitionPenalty,
    historyTokens: tokens,
  });
  const pick = def.greedy ? greedyPick(cands, pipe) : samplePick(cands, pipe, rng);
  return {
    token: pick.token,
    prob: pick.prob,
    logP: pick.logProb,
    entropy: pipe.finalEntropy,
    pipeline: pipe,
  };
}

export function rolloutStrategy(preset, def, options = {}) {
  const maxSteps = options.maxSteps ?? preset.steps.length;
  const rng = makeRng(options.rng ?? options.seed ?? Math.random);
  const tokens = [];
  const picks = [];
  let sumLog = 0;
  const entropies = [];
  for (let i = 0; i < maxSteps; i++) {
    const s = stepOnce(preset, tokens, def, rng);
    tokens.push(s.token);
    picks.push(s);
    sumLog += s.logP;
    entropies.push(s.entropy);
  }
  const repeats = detectRepeatSpans(tokens);
  return {
    id: def.id,
    tokens,
    picks,
    sumLog,
    meanEntropy: entropies.reduce((a, b) => a + b, 0) / Math.max(1, entropies.length),
    entropies,
    repeats,
    duplicateCount: repeatedTokenCount(tokens),
    text: preset.prompt + tokens.join(''),
  };
}

export function rolloutAllStrategies(preset, options = {}) {
  return STRATEGY_DEFS.map((def, i) =>
    rolloutStrategy(preset, def, {
      ...options,
      seed: typeof options.seed === 'number' ? options.seed + i * 17 : options.seed,
      rng: options.rng,
    }),
  );
}

export function repeatTokenCount(tokens) {
  return repeatedTokenCount(tokens);
}

export function markedRepeatHtml(tokens, repeats) {
  const flags = tokens.map(() => false);
  for (const span of repeats) {
    for (let i = span.start; i < span.end; i++) flags[i] = true;
  }
  return tokens.map((tok, i) => ({ token: tok, loop: flags[i] }));
}
