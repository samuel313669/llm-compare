import { getStepCandidates as rawStep } from './presets.mjs';

export function getGeneratedTokens(prompt, tokens) {
  return tokens;
}

export function fullContext(prompt, tokens) {
  return prompt + tokens.join('');
}

export { getStepCandidates } from './presets.mjs';

export function canContinue(preset, generatedTokens, maxExtra = 12) {
  return generatedTokens.length < Math.min(preset.steps.length, maxExtra);
}

export function detectRepeatSpans(tokens) {
  const spans = [];
  for (let len = 1; len <= Math.floor(tokens.length / 2); len++) {
    for (let i = 0; i <= tokens.length - 2 * len; i++) {
      const a = tokens.slice(i, i + len).join('|');
      const b = tokens.slice(i + len, i + 2 * len).join('|');
      if (a === b) spans.push({ start: i, end: i + 2 * len, len });
    }
  }
  return spans;
}