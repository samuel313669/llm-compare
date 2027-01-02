/**
 * SVG 自动缩放与排版布局引擎（Module 3A - Layout Engine）
 *
 * 严格遵循 docs/plan.md 美学与排版规范：
 * - design-rule: "合理使用负空间，整体排版要有呼吸感"
 * - design-principles: '(干净 简洁 典雅)
 * - 画布规格: 400 × 600，边距 20
 * - 自动缩放硬底线: 最小字号 16（任何文字元素绝不小于 16px）
 * - 支持中英日混排宽度估算、中文避头尾（Kinsoku）断行与动态呼吸空间分配
 */

import { PLAN_SPEC } from './spec.js';
import { LINE_ART_BOUNDS } from './lineArt.js';

export const MIN_FONT_SIZE = PLAN_SPEC.svgCard.autoScale.minFontSize;

const NARROW_LATIN_CHARS = new Set(Array.from("iljtfrI1.,;:'\"!|"));
const WIDE_LATIN_CHARS = new Set(Array.from('mwMW@%'));
const COMPACT_ASCII_PUNCT = new Set(Array.from('()[]{}-/\\~`'));

/**
 * 中文与日文避头尾字符集（Kinsoku Shori）
 * - NO_START: 禁止出现在行首的闭合/停顿标点
 * - NO_END: 尽量避免孤悬于行尾的开启标点
 */
const KINSOKU_NO_START = new Set(
  Array.from('，。！？、；：）》」』】〉》”’…—·・.,!?;:)]}%‰℃')
);
const KINSOKU_NO_END = new Set(Array.from('（《「『【〈“‘([{￥$¥'));

function round2(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  const rounded = Math.round(num * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function isCjkIdeographOrKana(cp) {
  return (
    (cp >= 0x4e00 && cp <= 0x9fff) || // CJK Unified Ideographs
    (cp >= 0x3400 && cp <= 0x4dbf) || // CJK Unified Ideographs Extension A
    (cp >= 0xf900 && cp <= 0xfaff) || // CJK Compatibility Ideographs
    (cp >= 0x20000 && cp <= 0x2fa1f) || // CJK Extensions B–F & Compat Supp
    (cp >= 0x3040 && cp <= 0x309f) || // Hiragana
    (cp >= 0x30a0 && cp <= 0x30ff) || // Katakana
    (cp >= 0x31f0 && cp <= 0x31ff) || // Katakana Phonetic Extensions
    (cp >= 0xac00 && cp <= 0xd7af) || // Hangul Syllables
    (cp >= 0x3100 && cp <= 0x312f) // Bopomofo
  );
}

function isFullwidthPunctuation(cp) {
  return (
    (cp >= 0x3001 && cp <= 0x303f) || // CJK Symbols and Punctuation
    (cp >= 0xff01 && cp <= 0xff60) || // Fullwidth ASCII & Punctuation
    (cp >= 0xffe0 && cp <= 0xffe6) || // Fullwidth Currency & Symbols
    cp === 0x2018 || // ‘
    cp === 0x2019 || // ’
    cp === 0x201c || // “
    cp === 0x201d // ”
  );
}

function isLatinWordChar(ch) {
  if (!ch) return false;
  const cp = ch.codePointAt(0);
  if (cp === undefined) return false;
  return (
    (cp >= 0x41 && cp <= 0x5a) || // A-Z
    (cp >= 0x61 && cp <= 0x7a) || // a-z
    (cp >= 0x30 && cp <= 0x39) || // 0-9
    (cp >= 0xc0 && cp <= 0x024f) || // Latin Extended
    ch === '_'
  );
}

function isDigitChar(ch) {
  if (!ch) return false;
  const cp = ch.codePointAt(0);
  return cp !== undefined && cp >= 0x30 && cp <= 0x39;
}

/**
 * 估算单个 Unicode 字符在指定字号下的渲染宽度（略偏保守，确保浏览器/SVG 阅读器绝不向右溢出）
 *
 * @param {string} ch 单个字符
 * @param {number} fontSize 字号（px）
 * @returns {number}
 */
export function estimateCharWidth(ch, fontSize) {
  if (ch === undefined || ch === null || ch === '') return 0;
  const size = Number(fontSize);
  if (!Number.isFinite(size) || size <= 0) return 0;

  const str = String(ch);
  const cp = str.codePointAt(0);
  if (cp === undefined) return 0;
  const char = String.fromCodePoint(cp);

  // 零宽与组合附标字符
  if (
    cp === 0x200b ||
    cp === 0x200c ||
    cp === 0x200d ||
    cp === 0xfeff ||
    (cp >= 0x0300 && cp <= 0x036f) ||
    (cp >= 0xfe00 && cp <= 0xfe0f)
  ) {
    return 0;
  }

  // 空格类
  if (cp === 0x3000) return size * 1.0; // 全角空格
  if (char === ' ' || char === '\u00a0') return size * 0.32;
  if (char === '\t') return size * 0.64;

  // 间隔号与破折号/省略号
  if (cp === 0x00b7) return size * 0.42; // ·
  if (cp === 0x30fb) return size * 0.72; // ・
  if (cp === 0x2014 || cp === 0x2026) return size * 1.0; // — …

  // 中日韩表意文字与假名
  if (isCjkIdeographOrKana(cp)) return size * 1.0;

  // 全角标点与中文引号
  if (isFullwidthPunctuation(cp)) return size * 0.95;

  // 半角片假名
  if (cp >= 0xff61 && cp <= 0xff9f) return size * 0.56;

  // Emoji 与高位象形符号
  if (cp >= 0x1f000) return size * 1.05;

  // 窄拉丁字符与窄标点
  if (NARROW_LATIN_CHARS.has(char)) return size * 0.34;

  // 宽拉丁字符与宽符号
  if (WIDE_LATIN_CHARS.has(char)) return size * 0.82;

  // 数字
  if (cp >= 0x30 && cp <= 0x39) return size * 0.58;

  // 大写拉丁字母
  if (cp >= 0x41 && cp <= 0x5a) return size * 0.66;

  // 小写拉丁字母
  if (cp >= 0x61 && cp <= 0x7a) return size * 0.56;

  // 较紧凑的 ASCII 括号与斜线
  if (COMPACT_ASCII_PUNCT.has(char)) return size * 0.44;

  // 其余 ASCII 符号与拉丁扩展字符
  return size * 0.62;
}

/**
 * 估算整段单行文本在指定字号与字距下的总宽度
 *
 * @param {string} text
 * @param {number} fontSize
 * @param {number} [letterSpacing=0]
 * @returns {number}
 */
export function estimateTextWidth(text, fontSize, letterSpacing = 0) {
  const str = String(text ?? '');
  const size = Number(fontSize);
  if (!str || !Number.isFinite(size) || size <= 0) return 0;

  const ls = Number.isFinite(Number(letterSpacing)) ? Number(letterSpacing) : 0;
  const chars = Array.from(str);
  if (chars.length === 0) return 0;

  let width = 0;
  for (const ch of chars) {
    width += estimateCharWidth(ch, size);
  }
  if (chars.length > 1 && ls !== 0) {
    width += (chars.length - 1) * ls;
  }

  return Math.max(0, round2(width));
}

function tokenizeParagraph(paragraph) {
  const chars = Array.from(paragraph);
  const tokens = [];
  let i = 0;

  while (i < chars.length) {
    const ch = chars[i];

    // 合并连续 ASCII 空白为单个空格 token
    if (ch === ' ' || ch === '\t' || ch === '\u00a0') {
      while (
        i < chars.length &&
        (chars[i] === ' ' || chars[i] === '\t' || chars[i] === '\u00a0')
      ) {
        i += 1;
      }
      tokens.push({ type: 'space', text: ' ' });
      continue;
    }

    // 拉丁单词 / 数字词组（保留词内连字符、撇号与版本号小数点）
    if (isLatinWordChar(ch)) {
      let word = ch;
      i += 1;
      while (i < chars.length) {
        const cur = chars[i];
        const next = chars[i + 1];
        if (isLatinWordChar(cur)) {
          word += cur;
          i += 1;
        } else if (
          (cur === '-' || cur === "'" || cur === '’') &&
          isLatinWordChar(next)
        ) {
          word += cur;
          i += 1;
        } else if (
          cur === '.' &&
          isDigitChar(chars[i - 1]) &&
          isDigitChar(next)
        ) {
          word += cur;
          i += 1;
        } else {
          break;
        }
      }
      tokens.push({ type: 'latin', text: word });
      continue;
    }

    tokens.push({ type: 'char', text: ch });
    i += 1;
  }

  return tokens;
}

function tokensToString(tokens) {
  let out = '';
  for (const token of tokens) {
    out += token.text;
  }
  return out;
}

function trimTrailingSpaces(tokens) {
  while (tokens.length > 0 && tokens[tokens.length - 1].type === 'space') {
    tokens.pop();
  }
}

function trimLeadingSpaces(tokens) {
  while (tokens.length > 0 && tokens[0].type === 'space') {
    tokens.shift();
  }
}

function hasNonSpaceToken(tokens) {
  return tokens.some((t) => t.type !== 'space');
}

function hardBreakText(text, maxWidth, fontSize, letterSpacing) {
  const chars = Array.from(text);
  const chunks = [];
  let buf = '';

  for (const ch of chars) {
    const candidate = buf + ch;
    if (buf.length > 0 && estimateTextWidth(candidate, fontSize, letterSpacing) > maxWidth) {
      chunks.push(buf);
      buf = ch;
    } else {
      buf = candidate;
    }
  }

  if (buf.length > 0) {
    chunks.push(buf);
  }
  return chunks;
}

/**
 * 智能多行断行引擎：
 * - 支持显式换行符 `\n`
 * - 拉丁词尽量在词边界换行，超长词安全硬断行
 * - 中日文按字符流换行并严格应用避头尾（Kinsoku）规则，确保任何一行均不超过 maxWidth
 *
 * @param {string} text
 * @param {number} maxWidth
 * @param {number} fontSize
 * @param {number} [letterSpacing=0]
 * @returns {string[]}
 */
function splitIntoClauses(paragraph) {
  const parts = [];
  let buf = '';
  const chars = Array.from(paragraph);
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    buf += ch;
    if (/[，：；。！？,;:!?]/.test(ch)) {
      while (i + 1 < chars.length && /[”’）》」』】)\]]/.test(chars[i + 1])) {
        i += 1;
        buf += chars[i];
      }
      while (i + 1 < chars.length && chars[i + 1] === ' ') {
        i += 1;
        buf += chars[i];
      }
      if (buf.trim()) {
        parts.push(buf.trim());
      }
      buf = '';
    }
  }
  if (buf.trim()) {
    parts.push(buf.trim());
  }
  return parts;
}

function wrapParagraphGreedy(para, widthLimit, size, ls) {
  const measure = (str) => estimateTextWidth(str, size, ls);
  const lines = [];
  const tokens = tokenizeParagraph(para);
  let currentTokens = [];
  let pendingSpace = null;

  const startNewLineWith = (seedTokens) => {
    const queue = [...seedTokens];
    trimLeadingSpaces(queue);
    currentTokens = [];
    pendingSpace = null;

    for (const tok of queue) {
      if (tok.type === 'space') {
        if (currentTokens.length > 0) {
          pendingSpace = tok;
        }
        continue;
      }

      const candidate =
        tokensToString(currentTokens) +
        (pendingSpace ? pendingSpace.text : '') +
        tok.text;

      if (measure(candidate) <= widthLimit) {
        if (pendingSpace) {
          currentTokens.push(pendingSpace);
          pendingSpace = null;
        }
        currentTokens.push(tok);
      } else {
        if (currentTokens.length > 0) {
          trimTrailingSpaces(currentTokens);
          if (currentTokens.length > 0) {
            lines.push(tokensToString(currentTokens));
          }
          currentTokens = [];
          pendingSpace = null;
        }

        if (measure(tok.text) <= widthLimit) {
          currentTokens = [tok];
        } else {
          const chunks = hardBreakText(tok.text, widthLimit, size, ls);
          for (let c = 0; c < chunks.length - 1; c += 1) {
            lines.push(chunks[c]);
          }
          const tail = chunks[chunks.length - 1];
          currentTokens = tail ? [{ type: 'char', text: tail }] : [];
        }
      }
    }
  };

  for (const token of tokens) {
    if (token.type === 'space') {
      if (currentTokens.length > 0) {
        pendingSpace = token;
      }
      continue;
    }

    const candidate =
      tokensToString(currentTokens) +
      (pendingSpace ? pendingSpace.text : '') +
      token.text;

    if (measure(candidate) <= widthLimit) {
      if (pendingSpace) {
        currentTokens.push(pendingSpace);
        pendingSpace = null;
      }
      currentTokens.push(token);
      continue;
    }

    // 单一超长 token 无法放入空行：安全硬断行
    if (currentTokens.length === 0) {
      startNewLineWith([token]);
      continue;
    }

    const pulled = [];

    // 避头（KINSOKU_NO_START）：禁止以闭合/停顿标点开启新行
    if (token.type === 'char' && KINSOKU_NO_START.has(token.text)) {
      trimTrailingSpaces(currentTokens);
      let pullIdx = currentTokens.length - 1;

      // 连续闭合标点（如 。”）一并回溯到其前一个正文 token
      while (
        pullIdx > 0 &&
        currentTokens[pullIdx].type === 'char' &&
        KINSOKU_NO_START.has(currentTokens[pullIdx].text)
      ) {
        pullIdx -= 1;
      }

      // 若该正文 token 前紧贴开启标点（如 「词 + 」），尽量一并带到下行
      while (
        pullIdx > 0 &&
        currentTokens[pullIdx - 1].type === 'char' &&
        KINSOKU_NO_END.has(currentTokens[pullIdx - 1].text)
      ) {
        pullIdx -= 1;
      }

      const remainingPrefix = currentTokens.slice(0, pullIdx);
      const candidatePull = currentTokens.slice(pullIdx);
      const nextLinePreview = tokensToString(candidatePull) + token.text;

      if (
        pullIdx > 0 &&
        hasNonSpaceToken(remainingPrefix) &&
        measure(nextLinePreview) <= widthLimit
      ) {
        pulled.push(...currentTokens.splice(pullIdx));
        trimTrailingSpaces(currentTokens);
      }
    }

    // 避尾（KINSOKU_NO_END）：避免开启标点孤悬于行尾
    while (currentTokens.length > 1) {
      const tail = currentTokens[currentTokens.length - 1];
      if (tail.type === 'char' && KINSOKU_NO_END.has(tail.text)) {
        const rest = currentTokens.slice(0, -1);
        if (!hasNonSpaceToken(rest)) break;
        pulled.unshift(currentTokens.pop());
        trimTrailingSpaces(currentTokens);
      } else {
        break;
      }
    }

    trimTrailingSpaces(currentTokens);
    if (currentTokens.length > 0) {
      lines.push(tokensToString(currentTokens));
    }

    startNewLineWith([...pulled, token]);
  }

  trimTrailingSpaces(currentTokens);
  if (currentTokens.length > 0) {
    lines.push(tokensToString(currentTokens));
  }
  return lines;
}

function tryClauseBalancedWrap(para, greedyLines, widthLimit, size, ls) {
  if (greedyLines.length < 2) return greedyLines;
  const clauses = splitIntoClauses(para);
  if (clauses.length < 2) return greedyLines;

  const measure = (str) => estimateTextWidth(str, size, ls);
  const clauseLines = [];
  let current = '';

  for (const clause of clauses) {
    const joiner = current && /[,;:!?]$/.test(current) ? ' ' : '';
    const combined = current ? `${current}${joiner}${clause}` : clause;

    if (measure(combined) <= widthLimit) {
      current = combined;
      continue;
    }

    if (current) {
      clauseLines.push(current);
      current = '';
    }

    if (measure(clause) <= widthLimit) {
      current = clause;
    } else {
      const wrapped = wrapParagraphGreedy(clause, widthLimit, size, ls);
      for (let i = 0; i < wrapped.length - 1; i += 1) {
        clauseLines.push(wrapped[i]);
      }
      current = wrapped[wrapped.length - 1] || '';
    }
  }
  if (current) {
    clauseLines.push(current);
  }

  // 仅在不增加总行数且严格满足行宽与避头规范时采用语意分句断行
  if (
    clauseLines.length > 0 &&
    clauseLines.length <= greedyLines.length &&
    clauseLines.every(
      (line) =>
        measure(line) <= widthLimit &&
        !KINSOKU_NO_START.has(Array.from(line)[0])
    )
  ) {
    return clauseLines;
  }
  return greedyLines;
}

export function wrapTextLines(text, maxWidth, fontSize, letterSpacing = 0) {
  const normalized = String(text ?? '').replace(/\r\n?/g, '\n');
  if (!normalized.trim()) return [];

  const size = Number(fontSize);
  const widthLimit = Number(maxWidth);
  const ls = Number.isFinite(Number(letterSpacing)) ? Number(letterSpacing) : 0;

  const paragraphs = normalized
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (!Number.isFinite(widthLimit) || widthLimit <= 0 || !Number.isFinite(size) || size <= 0) {
    return paragraphs;
  }

  const lines = [];

  for (const para of paragraphs) {
    const greedy = wrapParagraphGreedy(para, widthLimit, size, ls);
    const balanced = tryClauseBalancedWrap(para, greedy, widthLimit, size, ls);
    lines.push(...balanced);
  }

  return lines;
}

function truncateLineWithEllipsis(line, maxWidth, fontSize, letterSpacing) {
  const ellipsis = '…';
  const chars = Array.from(String(line ?? ''));

  while (chars.length > 0) {
    while (
      chars.length > 0 &&
      (chars[chars.length - 1] === ' ' ||
        KINSOKU_NO_END.has(chars[chars.length - 1]))
    ) {
      chars.pop();
    }
    const candidate = `${chars.join('')}${ellipsis}`;
    if (estimateTextWidth(candidate, fontSize, letterSpacing) <= maxWidth) {
      return candidate;
    }
    chars.pop();
  }

  return ellipsis;
}

function computeMaxLineWidth(lines, fontSize, letterSpacing) {
  let maxW = 0;
  for (const line of lines) {
    const w = estimateTextWidth(line, fontSize, letterSpacing);
    if (w > maxW) maxW = w;
  }
  return round2(maxW);
}

/**
 * 文本块自动缩放适配引擎：
 * - 严格守住最小字号底线（NEVER < 16px）
 * - 优先从 preferredFontSize 每次递减 1px 寻找最舒适字号
 * - 若到达最小字号仍超高度，温和压缩行高至 minLineHeightRatio
 * - 极端超长文本在最后一行优雅截断并追加 `…`，绝对不与相邻卡片元素碰撞
 *
 * @param {string} text
 * @param {object} options
 * @returns {{ fontSize: number, lineHeight: number, lines: string[], totalHeight: number, maxLineWidth: number, truncated: boolean }}
 */
export function fitTextBlock(text, options = {}) {
  const {
    maxWidth = 308,
    maxHeight = 148,
    preferredFontSize = 20,
    minFontSize = MIN_FONT_SIZE,
    lineHeightRatio = 1.65,
    minLineHeightRatio = 1.42,
    letterSpacing = 0,
    maxLines = 6,
  } = options || {};

  const effectiveMin = Math.max(
    MIN_FONT_SIZE,
    Number.isFinite(Number(minFontSize)) ? Math.ceil(Number(minFontSize)) : MIN_FONT_SIZE
  );
  const startSize = Math.max(
    effectiveMin,
    Number.isFinite(Number(preferredFontSize))
      ? Math.floor(Number(preferredFontSize))
      : effectiveMin
  );
  const safeMaxLines = Math.max(1, Math.floor(Number(maxLines) || 1));
  const safeLineRatio = Math.max(1.1, Number(lineHeightRatio) || 1.65);
  const safeMinRatio = Math.min(
    safeLineRatio,
    Math.max(1.05, Number(minLineHeightRatio) || 1.42)
  );
  const ls = Number.isFinite(Number(letterSpacing)) ? Number(letterSpacing) : 0;

  const cleanText = String(text ?? '').trim();
  if (!cleanText) {
    return {
      fontSize: startSize,
      lineHeight: round2(startSize * safeLineRatio),
      lines: [],
      totalHeight: 0,
      maxLineWidth: 0,
      truncated: false,
    };
  }

  // 第一阶段：按 1px 步进从 preferredFontSize 降至 effectiveMin
  for (let fontSize = startSize; fontSize >= effectiveMin; fontSize -= 1) {
    const lines = wrapTextLines(cleanText, maxWidth, fontSize, ls);
    const lineHeight = round2(fontSize * safeLineRatio);
    const totalHeight = round2(lines.length * lineHeight);

    if (lines.length <= safeMaxLines && totalHeight <= maxHeight) {
      return {
        fontSize,
        lineHeight,
        lines,
        totalHeight,
        maxLineWidth: computeMaxLineWidth(lines, fontSize, ls),
        truncated: false,
      };
    }
  }

  // 第二阶段：保持 effectiveMin (>= 16)，温和下调行高比例直至 minLineHeightRatio
  const minSizeLines = wrapTextLines(cleanText, maxWidth, effectiveMin, ls);
  if (minSizeLines.length <= safeMaxLines) {
    for (
      let ratio = round2(safeLineRatio - 0.02);
      ratio >= safeMinRatio;
      ratio = round2(ratio - 0.02)
    ) {
      const lineHeight = round2(effectiveMin * ratio);
      const totalHeight = round2(minSizeLines.length * lineHeight);
      if (totalHeight <= maxHeight) {
        return {
          fontSize: effectiveMin,
          lineHeight,
          lines: minSizeLines,
          totalHeight,
          maxLineWidth: computeMaxLineWidth(minSizeLines, effectiveMin, ls),
          truncated: false,
        };
      }
    }

    const minLineHeight = round2(effectiveMin * safeMinRatio);
    const minTotalHeight = round2(minSizeLines.length * minLineHeight);
    if (minTotalHeight <= maxHeight) {
      return {
        fontSize: effectiveMin,
        lineHeight: minLineHeight,
        lines: minSizeLines,
        totalHeight: minTotalHeight,
        maxLineWidth: computeMaxLineWidth(minSizeLines, effectiveMin, ls),
        truncated: false,
      };
    }
  }

  // 第三阶段：安全截断至允许行数，以省略号 `…` 收尾，永不越界碰撞
  const minLineHeight = round2(effectiveMin * safeMinRatio);
  const maxLinesByHeight = Math.max(1, Math.floor(maxHeight / minLineHeight));
  const allowedLines = Math.max(1, Math.min(safeMaxLines, maxLinesByHeight));

  const kept = minSizeLines.slice(0, allowedLines);
  if (kept.length > 0) {
    kept[kept.length - 1] = truncateLineWithEllipsis(
      kept[kept.length - 1],
      maxWidth,
      effectiveMin,
      ls
    );
  }

  // 在允许行数内尽量选用较舒展的行高比例（向下取整至两位小数，严格不超出 maxHeight）
  const rawIdealRatio = Math.min(
    safeLineRatio,
    Math.max(safeMinRatio, maxHeight / (kept.length * effectiveMin))
  );
  const flooredRatio = Math.max(
    safeMinRatio,
    Math.floor(rawIdealRatio * 100) / 100
  );
  const finalLineHeight = round2(effectiveMin * flooredRatio);
  const finalTotalHeight = round2(kept.length * finalLineHeight);

  return {
    fontSize: effectiveMin,
    lineHeight: finalLineHeight,
    lines: kept,
    totalHeight: finalTotalHeight,
    maxLineWidth: computeMaxLineWidth(kept, effectiveMin, ls),
    truncated: true,
  };
}

function buildLineBaselines(topY, lineCount, fontSize, lineHeight) {
  const baselines = [];
  const ascentOffset = round2(fontSize * 0.84);
  for (let i = 0; i < lineCount; i += 1) {
    baselines.push(round2(topY + ascentOffset + i * lineHeight));
  }
  return baselines;
}

function fitSingleLineAtMinFont(text, maxWidth, letterSpacing = 0.2) {
  const clean = String(text ?? '').trim();
  if (!clean) {
    return { text: '', width: 0, truncated: false };
  }
  const width = estimateTextWidth(clean, MIN_FONT_SIZE, letterSpacing);
  if (width <= maxWidth) {
    return { text: clean, width, truncated: false };
  }
  const truncatedText = truncateLineWithEllipsis(
    clean,
    maxWidth,
    MIN_FONT_SIZE,
    letterSpacing
  );
  return {
    text: truncatedText,
    width: estimateTextWidth(truncatedText, MIN_FONT_SIZE, letterSpacing),
    truncated: true,
  };
}

/**
 * 计算 400×600 汉语新解 SVG 卡片的馆藏级垂直韵律与全部 6 大卡片元素包围盒
 *
 * 严格保证单调垂直序不变量：
 * title.bottomY < divider.y < term.topY < bilingual.topY < explanation.topY < lineArt.y < summary.topY
 * 且 summary.bottomY <= 544（完全落于 CONTENT_SAFE_ZONE 之内，避开底部几何装饰）
 *
 * @param {object} cardData
 * @param {object} [canvas=PLAN_SPEC.svgCard.canvas]
 */
export function computeCardLayout(cardData = {}, canvas = PLAN_SPEC.svgCard.canvas) {
  const defaultCanvas = PLAN_SPEC.svgCard.canvas;
  const width = Number.isFinite(Number(canvas?.width))
    ? Number(canvas.width)
    : defaultCanvas.width;
  const height = Number.isFinite(Number(canvas?.height))
    ? Number(canvas.height)
    : defaultCanvas.height;
  const margin = Number.isFinite(Number(canvas?.margin))
    ? Number(canvas.margin)
    : defaultCanvas.margin;

  const corridorInset = margin + 26; // 400×600 下为 46
  const corridorLeft = corridorInset;
  const corridorRight = width - corridorInset; // 354
  const contentWidth = Math.max(120, corridorRight - corridorLeft); // 308
  const centerX = round2(width / 2); // 200
  const safeBottom = height - margin - 36; // 544

  const data = cardData && typeof cardData === 'object' ? cardData : {};
  const titleText =
    String(data.title ?? PLAN_SPEC.svgCard.titleText).trim() ||
    PLAN_SPEC.svgCard.titleText;
  const wordText = String(data.word ?? '').trim() || PLAN_SPEC.svgCard.titleText;
  const englishText = String(data.english ?? '').trim();
  const japaneseText = String(data.japanese ?? '').trim();
  const explanationText = String(data.explanation ?? '').trim();
  const summaryText = String(data.summary ?? '').trim();

  // 1. 居中标题 "汉语新解"（位于顶部左右几何装饰之间的洁净中轴走廊）
  const titleFontSize = 28;
  const titleLetterSpacing = 4;
  const titleBaselineY = 56;
  const titleWidth = estimateTextWidth(titleText, titleFontSize, titleLetterSpacing);
  const title = {
    text: titleText,
    x: centerX,
    baselineY: titleBaselineY,
    topY: round2(titleBaselineY - Math.round(titleFontSize * 0.85)),
    bottomY: round2(titleBaselineY + Math.round(titleFontSize * 0.22)),
    fontSize: titleFontSize,
    letterSpacing: titleLetterSpacing,
    anchor: 'middle',
    width: titleWidth,
  };

  // 2. 分隔线（编辑级水平细线 + 蒙德里安朱红微色条）
  const dividerY = 74;
  const divider = {
    y: dividerY,
    x1: corridorLeft,
    x2: corridorRight,
    accentX1: corridorLeft,
    accentX2: Math.min(corridorRight, corridorLeft + 36), // 82
    topY: dividerY - 1,
    bottomY: dividerY + 1,
  };

  // 3. 排版输出 — 主词条（用户输入）
  const termTopY = 92;
  const termLetterSpacing = 0.5;
  const termFit = fitTextBlock(wordText, {
    maxWidth: contentWidth,
    maxHeight: 72,
    preferredFontSize: 32,
    minFontSize: MIN_FONT_SIZE,
    lineHeightRatio: 1.24,
    minLineHeightRatio: 1.16,
    letterSpacing: termLetterSpacing,
    maxLines: 2,
  });
  const termBottomY = round2(termTopY + termFit.totalHeight);
  const term = {
    text: wordText,
    x: corridorLeft,
    topY: termTopY,
    bottomY: termBottomY,
    fontSize: termFit.fontSize,
    lineHeight: termFit.lineHeight,
    letterSpacing: termLetterSpacing,
    anchor: 'start',
    lines: termFit.lines,
    lineBaselines: buildLineBaselines(
      termTopY,
      termFit.lines.length,
      termFit.fontSize,
      termFit.lineHeight
    ),
    totalHeight: termFit.totalHeight,
    maxLineWidth: termFit.maxLineWidth,
    truncated: termFit.truncated,
  };

  // 3b. 排版输出 — 英文 & 日语（绝不低于 16px；单行不下则优雅拆为两行）
  const bilingualGap = 10;
  const bilingualTopY = round2(termBottomY + bilingualGap);
  const bilingualFontSize = MIN_FONT_SIZE; // 16
  const bilingualLineHeight = 22;
  const bilingualLetterSpacing = 0.2;
  const separator = '  ·  ';

  let bilingualMode = 'none';
  let bilingualLines = [];
  let bilingualMaxWidth = 0;
  let bilingualTruncated = false;

  if (englishText && japaneseText) {
    const combined = `${englishText}${separator}${japaneseText}`;
    const combinedWidth = estimateTextWidth(
      combined,
      bilingualFontSize,
      bilingualLetterSpacing
    );
    if (combinedWidth <= contentWidth) {
      bilingualMode = 'single';
      bilingualLines = [combined];
      bilingualMaxWidth = combinedWidth;
    } else {
      const fittedEn = fitSingleLineAtMinFont(
        englishText,
        contentWidth,
        bilingualLetterSpacing
      );
      const fittedJa = fitSingleLineAtMinFont(
        japaneseText,
        contentWidth,
        bilingualLetterSpacing
      );
      bilingualMode = 'stacked';
      bilingualLines = [fittedEn.text, fittedJa.text];
      bilingualMaxWidth = round2(Math.max(fittedEn.width, fittedJa.width));
      bilingualTruncated = fittedEn.truncated || fittedJa.truncated;
    }
  } else if (englishText || japaneseText) {
    const single = fitSingleLineAtMinFont(
      englishText || japaneseText,
      contentWidth,
      bilingualLetterSpacing
    );
    bilingualMode = 'single';
    bilingualLines = [single.text];
    bilingualMaxWidth = single.width;
    bilingualTruncated = single.truncated;
  }

  const bilingualTotalHeight = round2(bilingualLines.length * bilingualLineHeight);
  const bilingualBottomY = round2(bilingualTopY + bilingualTotalHeight);
  const bilingual = {
    english: englishText,
    japanese: japaneseText,
    separator,
    mode: bilingualMode,
    x: corridorLeft,
    topY: bilingualTopY,
    bottomY: bilingualBottomY,
    fontSize: bilingualFontSize,
    lineHeight: bilingualLineHeight,
    letterSpacing: bilingualLetterSpacing,
    anchor: 'start',
    lines: bilingualLines,
    lineBaselines: buildLineBaselines(
      bilingualTopY,
      bilingualLines.length,
      bilingualFontSize,
      bilingualLineHeight
    ),
    totalHeight: bilingualTotalHeight,
    maxLineWidth: bilingualMaxWidth,
    truncated: bilingualTruncated,
  };

  const trilingual = {
    x: corridorLeft,
    topY: term.topY,
    bottomY: bilingual.bottomY,
    width: contentWidth,
    height: round2(bilingual.bottomY - term.topY),
  };

  // 6. 极简总结（先确定底部稳固锚区 y = 488..538，严格位于 CONTENT_SAFE_ZONE y <= 544 内）
  const summarySlotBottom = safeBottom - 6; // 538
  const summarySlotTop = summarySlotBottom - 50; // 488
  const summarySlotHeight = summarySlotBottom - summarySlotTop; // 50
  const summaryLetterSpacing = 0.6;
  const summaryMaxWidth = Math.min(300, contentWidth);

  const summaryFit = fitTextBlock(summaryText, {
    maxWidth: summaryMaxWidth,
    maxHeight: 48,
    preferredFontSize: 18,
    minFontSize: MIN_FONT_SIZE,
    lineHeightRatio: 1.44,
    minLineHeightRatio: 1.36,
    letterSpacing: summaryLetterSpacing,
    maxLines: 2,
  });

  const summaryTopY = round2(
    summarySlotTop + Math.max(0, (summarySlotHeight - summaryFit.totalHeight) / 2)
  );
  const summaryBottomY = round2(summaryTopY + summaryFit.totalHeight);
  const summaryOrnamentY = round2(summaryTopY - 10);

  const summary = {
    text: summaryText,
    x: centerX,
    ornamentY: summaryOrnamentY,
    topY: summaryTopY,
    bottomY: summaryBottomY,
    fontSize: summaryFit.fontSize,
    lineHeight: summaryFit.lineHeight,
    letterSpacing: summaryLetterSpacing,
    anchor: 'middle',
    lines: summaryFit.lines,
    lineBaselines: buildLineBaselines(
      summaryTopY,
      summaryFit.lines.length,
      summaryFit.fontSize,
      summaryFit.lineHeight
    ),
    totalHeight: summaryFit.totalHeight,
    maxLineWidth: summaryFit.maxLineWidth,
    truncated: summaryFit.truncated,
  };

  // 4. 解释正文（置于双语下方 22px 呼吸间距处，并根据剩余画布空间动态兜底上限避免极端碰撞）
  const explanationGap = 22;
  const explanationTopY = round2(bilingual.bottomY + explanationGap);
  const lineArtWidth = LINE_ART_BOUNDS.width; // 280
  const lineArtHeight = LINE_ART_BOUNDS.height; // 112
  const minGapAboveLineArt = 18;
  const minGapBelowLineArt = 22;

  const lineArtLowerLimit = round2(summary.topY - minGapBelowLineArt);
  const maxAllowedExplanationBottom = round2(
    lineArtLowerLimit - lineArtHeight - minGapAboveLineArt
  );
  const explanationMaxHeight = Math.max(
    Math.ceil(MIN_FONT_SIZE * 1.42 * 2),
    Math.min(148, round2(maxAllowedExplanationBottom - explanationTopY))
  );

  const explanationLetterSpacing = 0.3;
  const explanationFit = fitTextBlock(explanationText, {
    maxWidth: contentWidth,
    maxHeight: explanationMaxHeight,
    preferredFontSize: 20,
    minFontSize: MIN_FONT_SIZE,
    lineHeightRatio: 1.68,
    minLineHeightRatio: 1.42,
    letterSpacing: explanationLetterSpacing,
    maxLines: 5,
  });

  const explanationBottomY = round2(explanationTopY + explanationFit.totalHeight);
  const explanation = {
    text: explanationText,
    x: corridorLeft,
    topY: explanationTopY,
    bottomY: explanationBottomY,
    fontSize: explanationFit.fontSize,
    lineHeight: explanationFit.lineHeight,
    letterSpacing: explanationLetterSpacing,
    anchor: 'start',
    lines: explanationFit.lines,
    lineBaselines: buildLineBaselines(
      explanationTopY,
      explanationFit.lines.length,
      explanationFit.fontSize,
      explanationFit.lineHeight
    ),
    totalHeight: explanationFit.totalHeight,
    maxLineWidth: explanationFit.maxLineWidth,
    truncated: explanationFit.truncated,
  };

  // 5. 批判内核线条图（在解释正文底部与极简总结顶部之间的负空间走廊中居中呼吸）
  const lineArtUpperLimit = round2(explanation.bottomY + minGapAboveLineArt);
  const availableLineArtBand = round2(lineArtLowerLimit - lineArtUpperLimit);
  const lineArtX = Math.round((width - lineArtWidth) / 2); // 60

  let lineArtY;
  if (availableLineArtBand >= lineArtHeight) {
    lineArtY = round2(
      lineArtUpperLimit + (availableLineArtBand - lineArtHeight) / 2
    );
  } else {
    lineArtY = round2(
      Math.max(
        explanation.bottomY + 8,
        summary.ornamentY - 8 - lineArtHeight
      )
    );
  }

  const lineArtBottomY = round2(lineArtY + lineArtHeight);
  const lineArt = {
    x: lineArtX,
    y: lineArtY,
    width: lineArtWidth,
    height: lineArtHeight,
    bottomY: lineArtBottomY,
    centerX: round2(lineArtX + lineArtWidth / 2),
    centerY: round2(lineArtY + lineArtHeight / 2),
  };

  const aboveLineArt = round2(lineArt.y - explanation.bottomY);
  const belowLineArt = round2(summary.topY - lineArt.bottomY);

  return {
    canvas: {
      width,
      height,
      margin,
      innerWidth: width - margin * 2,
      innerHeight: height - margin * 2,
    },
    corridor: {
      left: corridorLeft,
      right: corridorRight,
      width: contentWidth,
      centerX,
      safeBottom,
    },
    title,
    divider,
    term,
    bilingual,
    trilingual,
    explanation,
    lineArt,
    summary,
    negativeSpace: {
      aboveLineArt,
      belowLineArt,
      totalVerticalAir: round2(aboveLineArt + belowLineArt),
    },
  };
}
