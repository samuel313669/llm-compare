'use strict';

function stripComments(source) {
  return String(source)
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/.*$/gm, ' ');
}

function isIntegerContext(before, after) {
  const left = before.replace(/\s+$/g, '');
  const right = after.replace(/^\s+/g, '');

  if (/#version\s*$/.test(left)) return true;
  if (/\b(int|uint)\s+[A-Za-z_]\w*\s*=\s*$/.test(left)) return true;
  if (/\bconst\s+(int|uint)\s+[A-Za-z_]\w*\s*=\s*$/.test(left)) return true;
  if (/\bfor\s*\(\s*(int|uint)\s+[A-Za-z_]\w*\s*=\s*$/.test(left)) return true;
  if (/[<>=!]=\s*$/.test(left) && /\b(i|j|k|n|octaves|scheme|MAX_STEPS|crossings)\b/.test(left + right)) {
    return true;
  }
  if (/\b(i|j|k|n|crossings|octaves)\s*[<>]=?\s*$/.test(left)) return true;
  if (/\[\s*$/.test(left) && /^\s*\]/.test(right)) return true;
  if (/\+\+\s*$/.test(left) || /^\s*\+\+/.test(right)) return true;
  if (/\b(int|uint)\s*\(\s*$/.test(left)) return true;
  return false;
}

function lintGlslFloatLiterals(source, label) {
  const text = stripComments(source);
  const issues = [];
  const re = /(?<![.\w])(\d+)(?!\.\d)(?![\w.])/g;
  let match;
  while ((match = re.exec(text))) {
    const value = match[1];
    const start = match.index;
    const end = start + value.length;
    const before = text.slice(Math.max(0, start - 48), start);
    const after = text.slice(end, Math.min(text.length, end + 24));
    if (isIntegerContext(before, after)) continue;
    const line = text.slice(0, start).split('\n').length;
    issues.push({
      label: label || 'glsl',
      line,
      literal: value,
      snippet: text.slice(Math.max(0, start - 24), Math.min(text.length, end + 24)).replace(/\s+/g, ' ').trim()
    });
  }
  return issues;
}

function assertGlslFloatLiterals(source, label) {
  const issues = lintGlslFloatLiterals(source, label);
  if (issues.length) {
    const detail = issues
      .slice(0, 12)
      .map((item) => `${item.label}:${item.line} '${item.literal}' :: ${item.snippet}`)
      .join('\n');
    throw new Error(`GLSL float literals must use decimals like 1.0:\n${detail}`);
  }
  return true;
}

const api = {
  stripComments,
  lintGlslFloatLiterals,
  assertGlslFloatLiterals
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = api;
}

if (typeof window !== 'undefined') {
  window.GargantuaGlslLint = api;
}
