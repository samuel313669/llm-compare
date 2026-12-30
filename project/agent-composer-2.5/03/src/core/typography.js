/**
 * 文本排版工具：估算宽度、中文禁则换行、单行缩放、段落自动缩放。
 * 核心约束来自 docs/plan.md：
 *   - 画布 400×600，边距 20，正文最大宽度约 300；
 *   - 自动缩放，最小字号 16，任何情况下不得越过边界。
 */

const CJK_RE = /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u303F]/;
const ASCII_WORD_RE = /[A-Za-z0-9_'-]/;

const NO_LINE_START = new Set(Array.from('，。、；：？！）》」』】〉”’…·,.!?;:)]}％%'));
const NO_LINE_END = new Set(Array.from('（《「『【〈“‘([{'));

function charWidthFactor(ch) {
  if (ch === ' ') return 0.3;
  if (ch === '\t') return 1.2;
  if (ch === '·' || ch === '•') return 0.5;
  if (ch === '—' || ch === '…') return 1;
  if (CJK_RE.test(ch)) return 1;
  if (/[A-Z]/.test(ch)) return /[MW]/.test(ch) ? 0.88 : 0.72;
  if (/[a-z]/.test(ch)) return /[mw]/.test(ch) ? 0.82 : /[iljtfI]/.test(ch) ? 0.36 : 0.56;
  if (/[0-9]/.test(ch)) return 0.62;
  if (/[.,:;'!|]/.test(ch)) return 0.34;
  if (/[-()[\]{}]/.test(ch)) return 0.42;
  return 0.62;
}

export function estimateTextWidth(text, fontSize, letterSpacing = 0) {
  const chars = Array.from(String(text ?? ''));
  if (chars.length === 0) return 0;
  let width = 0;
  for (const ch of chars) width += charWidthFactor(ch) * fontSize;
  width += letterSpacing * Math.max(0, chars.length - 1);
  return width;
}

export function tokenizeForWrap(text, maxWidth, fontSize, letterSpacing = 0) {
  const chars = Array.from(String(text ?? ''));
  const tokens = [];
  let buffer = '';

  const flush = () => {
    if (!buffer) return;
    // 超长英文单词若单独一行也放不下，就拆成字，避免溢出。
    if (estimateTextWidth(buffer, fontSize, letterSpacing) > maxWidth) {
      for (const ch of buffer) tokens.push(ch);
    } else {
      tokens.push(buffer);
    }
    buffer = '';
  };

  for (const ch of chars) {
    if (ASCII_WORD_RE.test(ch)) {
      buffer += ch;
    } else {
      flush();
      tokens.push(ch);
    }
  }
  flush();
  return tokens;
}

function visibleLast(tokens) {
  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    if (tokens[i] !== ' ') return tokens[i];
  }
  return '';
}

function finalizeLine(tokens) {
  let start = 0;
  let end = tokens.length;
  while (start < end && tokens[start] === ' ') start += 1;
  while (end > start && tokens[end - 1] === ' ') end -= 1;
  return tokens.slice(start, end).join('');
}

function popLastVisible(tokens) {
  while (tokens.length > 0 && tokens[tokens.length - 1] === ' ') tokens.pop();
  return tokens.pop();
}

export function wrapText(text, maxWidth, fontSize, options = {}) {
  const letterSpacing = options.letterSpacing || 0;
  const raw = String(text ?? '').replace(/\r/g, '');
  if (!raw.trim()) return [];

  const paragraphs = raw.split('\n');
  const lines = [];

  for (const paragraph of paragraphs) {
    const tokens = tokenizeForWrap(paragraph, maxWidth, fontSize, letterSpacing);
    if (tokens.length === 0) continue;

    let current = [];
    const pushLine = () => {
      const line = finalizeLine(current);
      if (line) lines.push(line);
      current = [];
    };
    const lineText = (extra = '') => finalizeLine(current) + extra;
    const fits = (candidate) =>
      estimateTextWidth(candidate, fontSize, letterSpacing) <= maxWidth + 0.01;

    for (const token of tokens) {
      if (token === ' ') {
        if (current.length > 0) current.push(token);
        continue;
      }

      const candidate = lineText(token);
      if (fits(candidate) || current.every((t) => t === ' ')) {
        current.push(token);
        continue;
      }

      // 行首禁则：标点不能落到下一行行首，把上一行最后一个字符一起带下去。
      if (NO_LINE_START.has(token) && current.length > 1) {
        const moved = popLastVisible(current);
        pushLine();
        current = moved ? [moved, token] : [token];
        continue;
      }

      // 行尾禁则：开引号/开括号不能吊在行尾。
      if (NO_LINE_END.has(visibleLast(current)) && current.length > 1) {
        const moved = popLastVisible(current);
        pushLine();
        current = moved ? [moved, token] : [token];
        continue;
      }

      pushLine();
      current = [token];
    }
    pushLine();
  }

  return lines;
}

export function truncateTextToWidth(text, maxWidth, fontSize, letterSpacing = 0, ellipsis = '…') {
  const chars = Array.from(String(text ?? ''));
  if (estimateTextWidth(chars.join(''), fontSize, letterSpacing) <= maxWidth) {
    return { text: chars.join(''), truncated: false };
  }
  const ellipsisWidth = estimateTextWidth(ellipsis, fontSize, letterSpacing);
  if (maxWidth < ellipsisWidth) {
    return { text: ellipsis, truncated: true };
  }

  let lo = 0;
  let hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = chars.slice(0, mid).join('') + ellipsis;
    if (estimateTextWidth(candidate, fontSize, letterSpacing) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return {
    text: chars.slice(0, Math.max(1, lo)).join('') + ellipsis,
    truncated: true,
  };
}

function forceEllipsisWithinWidth(text, maxWidth, fontSize, letterSpacing, ellipsis = '…') {
  const chars = Array.from(String(text ?? ''));
  const withEllipsis = chars.join('') + ellipsis;
  if (estimateTextWidth(withEllipsis, fontSize, letterSpacing) <= maxWidth + 0.01) {
    return withEllipsis;
  }
  let lo = 0;
  let hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = chars.slice(0, mid).join('') + ellipsis;
    if (estimateTextWidth(candidate, fontSize, letterSpacing) <= maxWidth + 0.01) lo = mid;
    else hi = mid - 1;
  }
  return chars.slice(0, lo).join('') + ellipsis;
}

export function fitSingleLine(text, maxWidth, options = {}) {
  const maxFontSize = Math.round(options.maxFontSize ?? 20);
  const minFontSize = Math.max(16, Math.round(options.minFontSize ?? 16));
  const letterSpacing = options.letterSpacing || 0;
  const source = String(text ?? '');

  for (let size = maxFontSize; size >= minFontSize; size -= 1) {
    const width = estimateTextWidth(source, size, letterSpacing);
    if (width <= maxWidth + 0.01) {
      return { text: source, fontSize: size, truncated: false, width };
    }
  }

  const result = truncateTextToWidth(source, maxWidth, minFontSize, letterSpacing);
  return {
    text: result.text,
    fontSize: minFontSize,
    truncated: result.truncated,
    width: estimateTextWidth(result.text, minFontSize, letterSpacing),
  };
}

export function fitParagraph(text, options = {}) {
  const maxWidth = options.maxWidth ?? 300;
  const maxHeight = options.maxHeight ?? 126;
  const maxFontSize = Math.round(options.maxFontSize ?? 20);
  const minFontSize = Math.max(16, Math.round(options.minFontSize ?? 16));
  const lineHeightRatio = options.lineHeightRatio ?? 1.55;
  const letterSpacing = options.letterSpacing || 0;
  const source = String(text ?? '').replace(/\s+/g, ' ').trim();

  if (!source) {
    return {
      fontSize: maxFontSize,
      lineHeight: Math.round(maxFontSize * lineHeightRatio),
      lines: [],
      height: 0,
      truncated: false,
    };
  }

  for (let size = maxFontSize; size >= minFontSize; size -= 1) {
    const lineHeight = Math.round(size * lineHeightRatio);
    const lines = wrapText(source, maxWidth, size, { letterSpacing });
    const height = lines.length * lineHeight;
    if (height <= maxHeight + 0.01) {
      return { fontSize: size, lineHeight, lines, height, truncated: false };
    }
  }

  const size = minFontSize;
  const lineHeight = Math.round(size * lineHeightRatio);
  const maxLines = Math.max(1, Math.floor(maxHeight / lineHeight));
  const wrapped = wrapText(source, maxWidth, size, { letterSpacing });
  const lines = wrapped.slice(0, maxLines);
  const last = lines[lines.length - 1] || '';
  const overflowed = wrapped.length > maxLines;
  const short = overflowed
    ? { text: forceEllipsisWithinWidth(last, maxWidth, size, letterSpacing), truncated: true }
    : truncateTextToWidth(last, maxWidth, size, letterSpacing);
  lines[lines.length - 1] = short.text;

  return {
    fontSize: size,
    lineHeight,
    lines,
    height: lines.length * lineHeight,
    truncated: overflowed || short.truncated,
  };
}