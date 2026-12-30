/**
 * 文本排版：宽度估算、中文禁则换行、单行缩放、段落自动缩放。
 * 约束来自 docs/plan.md：画布 400×600、边距 20、最小字号 16。
 */

const CJK_RE = /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u303F]/;
const LATIN_WORD_CHAR_RE = /[A-Za-z0-9]/;
const LATIN_WORD_INNER_RE = /[A-Za-z0-9'’_-]/;
const ELLIPSIS = '…';
const WIDTH_EPS = 0.01;

const NO_LINE_START = new Set(Array.from('，。、；：？！）》」』】〉”’…·,.!?;:)]}％%'));
const NO_LINE_END = new Set(Array.from('（《「『【〈“‘([{'));

function toChars(text) {
  return Array.from(String(text ?? ''));
}

function firstChar(text) {
  return toChars(text)[0] ?? '';
}

function lastChar(text) {
  const chars = toChars(text);
  return chars[chars.length - 1] ?? '';
}

function charWidthFactor(ch) {
  if (!ch) return 0;
  if (CJK_RE.test(ch)) return 1;
  if (ch === ELLIPSIS || ch === '—' || ch === '–') return 1;
  if (ch === ' ' || ch === '\u00a0') return 0.33;
  if (ch === '\t') return 1.32;
  if (ch === '\n' || ch === '\r') return 0;
  if (ch === '·' || ch === '•') return 0.5;
  if (/[A-Z]/.test(ch)) return /[MW]/.test(ch) ? 0.88 : 0.72;
  if (/[a-z]/.test(ch)) {
    if (/[mw]/.test(ch)) return 0.82;
    if (/[iljtf]/.test(ch)) return 0.36;
    return 0.56;
  }
  if (/[0-9]/.test(ch)) return 0.62;
  if (/[.,:;'!|]/.test(ch)) return 0.34;
  if (/[-()[\]{}]/.test(ch)) return 0.42;
  const code = ch.codePointAt(0) ?? 0;
  if (code > 0xffff) return 1;
  return 0.62;
}

function toFiniteNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function estimateTextWidth(text, fontSize, letterSpacing = 0) {
  const chars = toChars(text);
  if (chars.length === 0) return 0;
  const size = toFiniteNumber(fontSize, 0);
  const spacing = toFiniteNumber(letterSpacing, 0);
  let width = 0;
  for (const ch of chars) width += charWidthFactor(ch) * size;
  width += spacing * Math.max(0, chars.length - 1);
  return width;
}

function fitsWidth(text, maxWidth, fontSize, letterSpacing) {
  const chars = toChars(text);
  if (chars.length <= 1) return true;
  return estimateTextWidth(text, fontSize, letterSpacing) <= maxWidth + WIDTH_EPS;
}

function isLatinWordChar(ch) {
  return LATIN_WORD_CHAR_RE.test(ch);
}

function tokenize(text, maxWidth, fontSize, letterSpacing) {
  const chars = toChars(text);
  const tokens = [];
  let i = 0;

  while (i < chars.length) {
    const ch = chars[i];
    if (isLatinWordChar(ch)) {
      let j = i + 1;
      while (j < chars.length && LATIN_WORD_INNER_RE.test(chars[j])) j += 1;
      const word = chars.slice(i, j).join('');
      if (estimateTextWidth(word, fontSize, letterSpacing) > maxWidth + WIDTH_EPS) {
        for (const part of chars.slice(i, j)) tokens.push(part);
      } else {
        tokens.push(word);
      }
      i = j;
      continue;
    }
    tokens.push(ch);
    i += 1;
  }

  return tokens;
}

function lineStartsForbidden(text) {
  return NO_LINE_START.has(firstChar(text));
}

function lineEndsForbidden(text) {
  return NO_LINE_END.has(lastChar(text));
}

function popChar(text) {
  const chars = toChars(text);
  if (chars.length === 0) return { head: '', tail: '' };
  const tail = chars.pop();
  return { head: chars.join(''), tail };
}

function wrapTokens(tokens, maxWidth, fontSize, letterSpacing) {
  const lines = [];
  let current = '';

  const emit = () => {
    if (current !== '') {
      lines.push(current);
      current = '';
    }
  };

  const startNewLine = (seed) => {
    current = seed;
  };

  for (const token of tokens) {
    if (current === '') {
      startNewLine(token);
      continue;
    }

    const candidate = current + token;
    if (fitsWidth(candidate, maxWidth, fontSize, letterSpacing)) {
      current = candidate;
      continue;
    }

    let carry = token;

    while (toChars(current).length > 1 && lineEndsForbidden(current)) {
      const moved = popChar(current);
      current = moved.head;
      carry = moved.tail + carry;
    }

    while (toChars(current).length > 1 && lineStartsForbidden(carry)) {
      const moved = popChar(current);
      current = moved.head;
      carry = moved.tail + carry;
    }

    emit();
    startNewLine(carry);
  }

  emit();
  return lines;
}

function splitOverflowLine(line, maxWidth, fontSize, letterSpacing) {
  const chars = toChars(line);
  if (chars.length <= 1) return [line];
  if (estimateTextWidth(line, fontSize, letterSpacing) <= maxWidth + WIDTH_EPS) return [line];

  const pieces = [];
  let buf = '';
  for (const ch of chars) {
    const next = buf + ch;
    if (buf !== '' && !fitsWidth(next, maxWidth, fontSize, letterSpacing)) {
      pieces.push(buf);
      buf = ch;
    } else {
      buf = next;
    }
  }
  if (buf !== '') pieces.push(buf);
  return pieces;
}

function repairLines(lines, maxWidth, fontSize, letterSpacing) {
  let current = lines.filter((line) => line !== '');
  let guard = 0;

  while (guard < 200) {
    guard += 1;
    let changed = false;

    const split = [];
    for (const line of current) {
      const parts = splitOverflowLine(line, maxWidth, fontSize, letterSpacing);
      if (parts.length !== 1 || parts[0] !== line) changed = true;
      split.push(...parts);
    }
    current = split;

    for (let i = 1; i < current.length; i += 1) {
      while (
        lineStartsForbidden(current[i]) &&
        toChars(current[i - 1]).length > 1
      ) {
        const moved = popChar(current[i - 1]);
        current[i - 1] = moved.head;
        current[i] = moved.tail + current[i];
        changed = true;
      }
    }

    for (let i = 0; i < current.length - 1; i += 1) {
      while (
        lineEndsForbidden(current[i]) &&
        toChars(current[i]).length > 1
      ) {
        const moved = popChar(current[i]);
        current[i] = moved.head;
        current[i + 1] = moved.tail + current[i + 1];
        changed = true;
      }
    }

    current = current.filter((line) => line !== '');
    if (!changed) break;
  }

  return current;
}

function keepLatinWordsIntact(lines, maxWidth, fontSize, letterSpacing) {
  if (lines.length < 2) return lines;
  const next = [...lines];

  for (let i = 0; i < next.length - 1; i += 1) {
    const left = toChars(next[i]);
    const right = toChars(next[i + 1]);
    if (left.length === 0 || right.length === 0) continue;
    if (!isLatinWordChar(left[left.length - 1]) || !isLatinWordChar(right[0])) continue;

    let leftStart = left.length;
    while (leftStart > 0 && isLatinWordChar(left[leftStart - 1])) leftStart -= 1;
    let rightEnd = 0;
    while (rightEnd < right.length && isLatinWordChar(right[rightEnd])) rightEnd += 1;

    const word = left.slice(leftStart).join('') + right.slice(0, rightEnd).join('');
    if (estimateTextWidth(word, fontSize, letterSpacing) > maxWidth + WIDTH_EPS) continue;

    const remainLeft = left.slice(0, leftStart).join('');
    const remainRight = right.slice(rightEnd).join('');
    if (remainLeft !== '') {
      next[i] = remainLeft;
      next[i + 1] = word + remainRight;
    } else if (estimateTextWidth(next[i] + right.slice(0, rightEnd).join(''), fontSize, letterSpacing) <= maxWidth + WIDTH_EPS) {
      next[i] = next[i] + right.slice(0, rightEnd).join('');
      next[i + 1] = remainRight;
    }
  }

  return next.filter((line) => line !== '');
}

export function wrapText(text, maxWidth, fontSize, letterSpacing = 0) {
  const source = String(text ?? '');
  if (source === '') return [];

  const width = toFiniteNumber(maxWidth, 0);
  const size = toFiniteNumber(fontSize, 0);
  const spacing = toFiniteNumber(letterSpacing, 0);
  const tokens = tokenize(source, width, size, spacing);
  let finalized = wrapTokens(tokens, width, size, spacing);
  for (let i = 0; i < 3; i += 1) {
    finalized = repairLines(finalized, width, size, spacing);
    finalized = keepLatinWordsIntact(finalized, width, size, spacing);
  }
  finalized = repairLines(finalized, width, size, spacing);

  if (finalized.join('') !== source) {
    return repairLines(wrapTokens(toChars(source), width, size, spacing), width, size, spacing);
  }
  return finalized;
}

function longestPrefixWithEllipsis(text, maxWidth, fontSize, letterSpacing) {
  const chars = toChars(text);
  let lo = 0;
  let hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = chars.slice(0, mid).join('') + ELLIPSIS;
    if (estimateTextWidth(candidate, fontSize, letterSpacing) <= maxWidth + WIDTH_EPS) lo = mid;
    else hi = mid - 1;
  }
  return chars.slice(0, lo).join('') + ELLIPSIS;
}

export function truncateTextToWidth(text, maxWidth, fontSize, letterSpacing = 0) {
  const source = String(text ?? '');
  const width = toFiniteNumber(maxWidth, 0);
  const size = toFiniteNumber(fontSize, 0);
  const spacing = toFiniteNumber(letterSpacing, 0);

  if (estimateTextWidth(source, size, spacing) <= width + WIDTH_EPS) {
    return { text: source, truncated: false };
  }

  return {
    text: longestPrefixWithEllipsis(source, width, size, spacing),
    truncated: true,
  };
}

function forceEllipsisWithinWidth(text, maxWidth, fontSize, letterSpacing) {
  return longestPrefixWithEllipsis(text, maxWidth, fontSize, letterSpacing);
}

export function fitSingleLine(text, maxWidth, options = {}) {
  const source = String(text ?? '');
  const maxFontSize = Math.round(toFiniteNumber(options.maxFontSize, 20));
  const minFontSize = Math.round(toFiniteNumber(options.minFontSize, 16));
  const letterSpacing = toFiniteNumber(options.letterSpacing, 0);
  const width = toFiniteNumber(maxWidth, 0);
  const hi = Math.max(maxFontSize, minFontSize);
  const lo = Math.min(maxFontSize, minFontSize);

  for (let size = hi; size >= lo; size -= 1) {
    if (estimateTextWidth(source, size, letterSpacing) <= width + WIDTH_EPS) {
      return { text: source, fontSize: size, truncated: false };
    }
  }

  const clipped = truncateTextToWidth(source, width, lo, letterSpacing);
  return {
    text: clipped.text,
    fontSize: lo,
    truncated: true,
  };
}

function paragraphHeight(lineCount, fontSize, lineHeight) {
  if (lineCount <= 0) return 0;
  return fontSize + (lineCount - 1) * lineHeight;
}

function maxLinesForHeight(maxHeight, fontSize, lineHeight) {
  if (paragraphHeight(1, fontSize, lineHeight) > maxHeight + WIDTH_EPS) return 1;
  let lines = 1;
  while (paragraphHeight(lines + 1, fontSize, lineHeight) <= maxHeight + WIDTH_EPS) {
    lines += 1;
  }
  return lines;
}

export function fitParagraph(text, options = {}) {
  const source = String(text ?? '');
  const maxWidth = toFiniteNumber(options.maxWidth, 294);
  const maxHeight = toFiniteNumber(options.maxHeight, 126);
  const maxFontSize = Math.round(toFiniteNumber(options.maxFontSize, 20));
  const minFontSize = Math.round(toFiniteNumber(options.minFontSize, 16));
  const lineHeightRatio = toFiniteNumber(options.lineHeightRatio, 1.55);
  const letterSpacing = toFiniteNumber(options.letterSpacing, 0);
  const hi = Math.max(maxFontSize, minFontSize);
  const lo = Math.min(maxFontSize, minFontSize);

  if (source === '') {
    const lineHeight = hi * lineHeightRatio;
    return { lines: [], fontSize: hi, lineHeight, height: 0, truncated: false };
  }

  for (let size = hi; size >= lo; size -= 1) {
    const lineHeight = size * lineHeightRatio;
    const lines = wrapText(source, maxWidth, size, letterSpacing);
    const height = paragraphHeight(lines.length, size, lineHeight);
    if (height <= maxHeight + WIDTH_EPS) {
      return { lines, fontSize: size, lineHeight, height, truncated: false };
    }
  }

  const size = lo;
  const lineHeight = size * lineHeightRatio;
  const wrapped = wrapText(source, maxWidth, size, letterSpacing);
  const maxLines = Math.max(1, maxLinesForHeight(maxHeight, size, lineHeight));
  let lines = wrapped.slice(0, maxLines);
  let truncated = wrapped.length > maxLines;

  if (lines.length === 0) lines = [''];

  if (truncated) {
    lines[lines.length - 1] = forceEllipsisWithinWidth(
      lines[lines.length - 1],
      maxWidth,
      size,
      letterSpacing,
    );
  } else {
    const last = lines[lines.length - 1] ?? '';
    if (estimateTextWidth(last, size, letterSpacing) > maxWidth + WIDTH_EPS && toChars(last).length > 1) {
      const clipped = truncateTextToWidth(last, maxWidth, size, letterSpacing);
      lines[lines.length - 1] = clipped.text;
      truncated = clipped.truncated;
    }
  }

  let height = paragraphHeight(lines.length, size, lineHeight);
  while (lines.length > 1 && height > maxHeight + WIDTH_EPS) {
    truncated = true;
    lines = lines.slice(0, -1);
    lines[lines.length - 1] = forceEllipsisWithinWidth(
      lines[lines.length - 1],
      maxWidth,
      size,
      letterSpacing,
    );
    height = paragraphHeight(lines.length, size, lineHeight);
  }

  if (truncated && lines.length > 0 && !String(lines[lines.length - 1]).endsWith(ELLIPSIS)) {
    lines[lines.length - 1] = forceEllipsisWithinWidth(
      lines[lines.length - 1],
      maxWidth,
      size,
      letterSpacing,
    );
  }

  height = paragraphHeight(lines.length, size, lineHeight);
  return { lines, fontSize: size, lineHeight, height, truncated };
}
