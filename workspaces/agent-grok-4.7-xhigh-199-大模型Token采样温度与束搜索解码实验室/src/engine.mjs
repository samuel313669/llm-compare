import { getStepCandidates, maxGenerationSteps } from './presets.mjs';

export { getStepCandidates, maxGenerationSteps };

export function fullContext(prompt, tokens) {
  return prompt + tokens.join('');
}

export function canContinue(preset, generatedTokens) {
  return generatedTokens.length < maxGenerationSteps(preset);
}

export function detectRepeatSpans(tokens) {
  const spans = [];
  for (let len = 1; len <= Math.floor(tokens.length / 2); len++) {
    for (let i = 0; i <= tokens.length - 2 * len; i++) {
      const a = tokens.slice(i, i + len).join('\u0001');
      const b = tokens.slice(i + len, i + 2 * len).join('\u0001');
      if (a === b) spans.push({ start: i, end: i + 2 * len, len });
    }
  }
  return spans;
}

export function repeatedTokenCount(tokens) {
  const seen = new Set();
  let dup = 0;
  for (const t of tokens) {
    if (seen.has(t)) dup += 1;
    seen.add(t);
  }
  return dup;
}

export function historySet(tokens) {
  return new Set(tokens);
}
