/** Pedagogical preset sentences with hand-tuned per-head logits. */

import { tokenize } from './attention-core.mjs';

function buildEnAnimal(suffix, wide) {
  const text = `The animal didn't cross the street because it was too ${suffix}.`;
  const tokens = tokenize(text);
  const idx = (w) => tokens.indexOf(w);
  const n = tokens.length;
  const blank = () => Array(n).fill(0);

  const coref = tokens.map(() => blank());
  const it = idx('it');
  if (it >= 0) {
    if (wide) {
      coref[it][idx('street')] = 3.2;
      coref[it][idx('wide.')] = 2.8;
      coref[it][idx('animal')] = 0.4;
      coref[it][idx('tired.')] = -1;
    } else {
      coref[it][idx('animal')] = 3.5;
      coref[it][idx('tired.')] = 2.6;
      coref[it][idx("didn't")] = 0.8;
      coref[it][idx('street')] = 0.2;
    }
  }

  const syntax = tokens.map(() => blank());
  syntax[idx('cross')][idx('street')] = 2.8;
  syntax[idx('cross')][idx('animal')] = 1.2;
  syntax[idx("didn't")][idx('cross')] = 2.5;

  const local = tokens.map((_, i) => {
    const row = blank();
    for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) {
      row[j] = 1.5 - Math.abs(i - j) * 0.4;
    }
    return row;
  });

  const global = tokens.map((_, i) => {
    const row = blank().map((_, j) => 0.3 + 0.1 * Math.cos((i - j) * 0.7));
    row[i] += 1.2;
    return row;
  });

  return { text, tokens, headLogits: { coref, syntax, local, global } };
}

function buildZh() {
  const text = '小明 给 朋友 寄了 一封 信 ， 他 非常 开心 。';
  const tokens = tokenize(text);
  const n = tokens.length;
  const blank = () => Array(n).fill(0);
  const idx = (w) => tokens.indexOf(w);

  const coref = tokens.map(() => blank());
  const he = idx('他');
  if (he >= 0) {
    coref[he][idx('小明')] = 3.0;
    coref[he][idx('开心')] = 2.2;
    coref[he][idx('朋友')] = 0.5;
  }

  const syntax = tokens.map(() => blank());
  syntax[idx('给')][idx('朋友')] = 2.5;
  syntax[idx('寄了')][idx('信')] = 3.0;
  syntax[idx('寄了')][idx('一封')] = 1.8;

  const local = tokens.map((_, i) => {
    const row = blank();
    for (let j = Math.max(0, i - 1); j <= Math.min(n - 1, i + 1); j++) {
      row[j] = 1.8 - Math.abs(i - j) * 0.5;
    }
    return row;
  });

  const global = tokens.map((_, i) => {
    const row = blank().map((_, j) => 0.25 + 0.15 * Math.sin((i + j) * 0.5));
    row[i] += 1;
    return row;
  });

  return { text, tokens, headLogits: { coref, syntax, local, global } };
}

export const HEADS = [
  { id: 'coref', label: 'Head 1 · 指代消歧', color: '#e45756' },
  { id: 'syntax', label: 'Head 2 · 动宾语法', color: '#4c9aff' },
  { id: 'local', label: 'Head 3 · 局部邻近', color: '#54b55d' },
  { id: 'global', label: 'Head 4 · 全局语义', color: '#c084fc' },
  { id: 'merge', label: '全部合并', color: '#3b6fd9' },
];

export const PRESETS = [
  { id: 'en-tired', label: '例句 1A · tired', ...buildEnAnimal('tired', false) },
  { id: 'en-wide', label: '例句 1B · wide', ...buildEnAnimal('wide', true) },
  { id: 'zh-letter', label: '例句 2 · 中文', ...buildZh() },
];

export function getPresetById(id) {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown preset: ${id}`);
  return p;
}

/** Fallback logits for custom token sequences (generic local + weak global). */
export function genericHeadLogits(tokens) {
  const n = tokens.length;
  const blank = () => Array(n).fill(0);
  const local = tokens.map((_, i) => {
    const row = blank();
    for (let j = 0; j < n; j++) row[j] = 1.2 - Math.abs(i - j) * 0.35;
    return row;
  });
  const coref = tokens.map((_, i) => {
    const row = blank().map(() => 0.1);
    row[i] = 1.5;
    return row;
  });
  const syntax = local.map((row) => row.map((v) => v * 0.9));
  const global = tokens.map((_, i) => blank().map((_, j) => 0.2 + (i === j ? 1 : 0)));
  return { coref, syntax, local, global };
}