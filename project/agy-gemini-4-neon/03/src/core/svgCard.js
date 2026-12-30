/**
 * 汉语新解 SVG 卡片渲染与规范校验引擎（Module 3A - SVG-Card Renderer & Spec Validator）
 *
 * 严格对应 docs/plan.md 中的 `(defun SVG-Card (解释) ...)`：
 * - 画布 400 × 600，边距 20，合理使用负空间与呼吸感
 * - 图层 1：蒙德里安建筑感背景与克制色块（mondrian-backdrop）
 * - 图层 2：安全区外围随机几何装饰（mondrian-geometry）
 * - 图层 3：严格按序渲染 6 大卡片元素：
 *   1. title（居中标题 "汉语新解"，毛笔楷体）
 *   2. divider（编辑级水平分隔线 + 蒙德里安朱红微色条）
 *   3. trilingual（用户输入 + 英文 + 日语，汇文明朝体 + 粉笔灰）
 *   4. explanation（多行自动缩放解释正文，字号严格 >= 16）
 *   5. line-art（批判内核矢量线条图）
 *   6. summary（极简总结与居中微饰）
 */

import { PLAN_SPEC } from './spec.js';
import {
  FONT_STACKS,
  getTheme,
  renderMondrianBackdrop,
  renderRandomGeometry,
} from './mondrian.js';
import { renderLineArt, inferMotifFromText } from './lineArt.js';
import { computeCardLayout, MIN_FONT_SIZE } from './layout.js';

const REQUIRED_ELEMENTS = Object.freeze([
  'title',
  'divider',
  'trilingual',
  'explanation',
  'line-art',
  'summary',
]);

const NUMERIC_AND_GEOM_ATTRS = new Set([
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'dx',
  'dy',
  'width',
  'height',
  'd',
  'points',
  'transform',
  'viewBox',
  'font-size',
  'stroke-width',
  'opacity',
  'fill-opacity',
  'stroke-opacity',
  'letter-spacing',
  'data-y',
  'fill',
  'stroke',
]);

/**
 * XML 1.0 安全转义（转义 & < > " ' 并过滤非法控制字符）
 *
 * @param {unknown} value
 * @returns {string}
 */
export function escapeXml(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatFontFamilyAttr(stack) {
  return String(stack ?? '')
    .replace(/"/g, "'")
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function fmt(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  const rounded = Math.round(num * 100) / 100;
  return rounded === 0 ? '0' : String(rounded);
}

function indentBlock(fragment, spaces = 2) {
  const pad = ' '.repeat(spaces);
  return String(fragment ?? '')
    .split('\n')
    .map((line) => (line.length > 0 ? `${pad}${line}` : line))
    .join('\n');
}

function normalizeCardData(cardData) {
  if (typeof cardData === 'string') {
    return {
      word: PLAN_SPEC.svgCard.titleText,
      english: '',
      japanese: '',
      explanation: cardData.trim(),
      summary: '',
      motif: '',
      critiqueCore: '',
    };
  }
  const src = cardData && typeof cardData === 'object' ? cardData : {};
  return {
    word: String(src.word ?? '').trim() || PLAN_SPEC.svgCard.titleText,
    english: String(src.english ?? '').trim(),
    japanese: String(src.japanese ?? '').trim(),
    explanation: String(src.explanation ?? '').trim(),
    summary: String(src.summary ?? '').trim(),
    motif: String(src.motif ?? '').trim(),
    critiqueCore: String(src.critiqueCore ?? '').trim(),
  };
}

function renderTitleElement(layout, themeObj, titleFontAttr) {
  const { title } = layout;
  return [
    `<g data-element="title" data-y="${fmt(title.baselineY)}">`,
    `  <text x="${fmt(title.x)}" y="${fmt(title.baselineY)}" text-anchor="${title.anchor}" font-family="${titleFontAttr}" font-size="${fmt(title.fontSize)}" letter-spacing="${fmt(title.letterSpacing)}" fill="${escapeXml(themeObj.ink)}">${escapeXml(title.text)}</text>`,
    `</g>`,
  ].join('\n');
}

function renderDividerElement(layout, themeObj) {
  const { divider } = layout;
  const lineOpacity = themeObj.isDark ? '0.62' : '0.42';
  const dotX = divider.x2 - 4;
  const dotY = divider.y - 2;
  return [
    `<g data-element="divider" data-y="${fmt(divider.y)}">`,
    `  <line x1="${fmt(divider.x1)}" y1="${fmt(divider.y)}" x2="${fmt(divider.x2)}" y2="${fmt(divider.y)}" stroke="${escapeXml(themeObj.divider)}" stroke-width="1" stroke-opacity="${lineOpacity}" />`,
    `  <line x1="${fmt(divider.accentX1)}" y1="${fmt(divider.y)}" x2="${fmt(divider.accentX2)}" y2="${fmt(divider.y)}" stroke="${escapeXml(themeObj.accentPrimary)}" stroke-width="2.5" stroke-linecap="butt" />`,
    `  <rect x="${fmt(dotX)}" y="${fmt(dotY)}" width="4" height="4" fill="${escapeXml(themeObj.accentSecondary)}" fill-opacity="0.82" />`,
    `</g>`,
  ].join('\n');
}

function renderTrilingualElement(layout, themeObj, bodyFontAttr, latinFontAttr) {
  const { term, bilingual } = layout;
  const parts = [`<g data-element="trilingual" data-y="${fmt(term.topY)}">`];

  // 主词条（用户输入）
  if (term.lines.length === 1) {
    parts.push(
      `  <text x="${fmt(term.x)}" y="${fmt(term.lineBaselines[0])}" font-family="${bodyFontAttr}" font-size="${fmt(term.fontSize)}" font-weight="600" letter-spacing="${fmt(term.letterSpacing)}" fill="${escapeXml(themeObj.ink)}" data-role="word">${escapeXml(term.lines[0])}</text>`
    );
  } else if (term.lines.length > 1) {
    const tspans = term.lines
      .map(
        (line, idx) =>
          `    <tspan x="${fmt(term.x)}" y="${fmt(term.lineBaselines[idx])}">${escapeXml(line)}</tspan>`
      )
      .join('\n');
    parts.push(
      `  <text x="${fmt(term.x)}" y="${fmt(term.lineBaselines[0])}" font-family="${bodyFontAttr}" font-size="${fmt(term.fontSize)}" font-weight="600" letter-spacing="${fmt(term.letterSpacing)}" fill="${escapeXml(themeObj.ink)}" data-role="word">`,
      tspans,
      `  </text>`
    );
  }

  // 英文 & 日语（严格守住 font-size >= 16）
  if (bilingual.lines.length > 0) {
    if (bilingual.mode === 'single' && bilingual.english && bilingual.japanese) {
      parts.push(
        `  <text x="${fmt(bilingual.x)}" y="${fmt(bilingual.lineBaselines[0])}" font-family="${latinFontAttr}" font-size="${fmt(bilingual.fontSize)}" letter-spacing="${fmt(bilingual.letterSpacing)}" fill="${escapeXml(themeObj.inkSecondary)}" data-role="bilingual"><tspan data-lang="en">${escapeXml(bilingual.english)}</tspan><tspan fill="${escapeXml(themeObj.muted)}" dx="3"> · </tspan><tspan data-lang="ja" dx="3" font-family="${bodyFontAttr}">${escapeXml(bilingual.japanese)}</tspan></text>`
      );
    } else if (bilingual.mode === 'stacked' && bilingual.lines.length >= 2) {
      parts.push(
        `  <text x="${fmt(bilingual.x)}" y="${fmt(bilingual.lineBaselines[0])}" font-family="${latinFontAttr}" font-size="${fmt(bilingual.fontSize)}" letter-spacing="${fmt(bilingual.letterSpacing)}" fill="${escapeXml(themeObj.inkSecondary)}" data-role="bilingual">`,
        `    <tspan x="${fmt(bilingual.x)}" y="${fmt(bilingual.lineBaselines[0])}" data-lang="en">${escapeXml(bilingual.lines[0])}</tspan>`,
        `    <tspan x="${fmt(bilingual.x)}" y="${fmt(bilingual.lineBaselines[1])}" data-lang="ja" font-family="${bodyFontAttr}">${escapeXml(bilingual.lines[1])}</tspan>`,
        `  </text>`
      );
    } else {
      const langAttr = bilingual.english ? 'en' : 'ja';
      const fontAttr = bilingual.english ? latinFontAttr : bodyFontAttr;
      parts.push(
        `  <text x="${fmt(bilingual.x)}" y="${fmt(bilingual.lineBaselines[0])}" font-family="${fontAttr}" font-size="${fmt(bilingual.fontSize)}" letter-spacing="${fmt(bilingual.letterSpacing)}" fill="${escapeXml(themeObj.inkSecondary)}" data-role="bilingual" data-lang="${langAttr}">${escapeXml(bilingual.lines[0])}</text>`
      );
    }
  }

  parts.push(`</g>`);
  return parts.join('\n');
}

function renderExplanationElement(layout, themeObj, bodyFontAttr) {
  const { explanation } = layout;
  const parts = [
    `<g data-element="explanation" data-y="${fmt(explanation.topY)}">`,
  ];

  if (explanation.lines.length > 0) {
    const tspans = explanation.lines
      .map(
        (line, idx) =>
          `    <tspan x="${fmt(explanation.x)}" y="${fmt(explanation.lineBaselines[idx])}">${escapeXml(line)}</tspan>`
      )
      .join('\n');
    parts.push(
      `  <text x="${fmt(explanation.x)}" y="${fmt(explanation.lineBaselines[0])}" font-family="${bodyFontAttr}" font-size="${fmt(explanation.fontSize)}" letter-spacing="${fmt(explanation.letterSpacing)}" fill="${escapeXml(themeObj.ink)}" data-role="explanation">`,
      tspans,
      `  </text>`
    );
  }

  parts.push(`</g>`);
  return parts.join('\n');
}

function renderLineArtElement(layout, lineArt) {
  const { lineArt: box } = layout;
  return [
    `<g data-element="line-art" data-motif="${escapeXml(lineArt.motifId)}" data-label="${escapeXml(lineArt.label)}" data-y="${fmt(box.y)}" transform="translate(${fmt(box.x)}, ${fmt(box.y)})">`,
    indentBlock(lineArt.svgFragment, 2),
    `</g>`,
  ].join('\n');
}

function renderSummaryElement(layout, themeObj, bodyFontAttr) {
  const { summary } = layout;
  const ornY = summary.ornamentY;
  const cx = summary.x;
  const ruleOpacity = themeObj.isDark ? '0.45' : '0.32';

  const parts = [
    `<g data-element="summary" data-y="${fmt(summary.topY)}">`,
    `  <line x1="${fmt(cx - 44)}" y1="${fmt(ornY)}" x2="${fmt(cx - 8)}" y2="${fmt(ornY)}" stroke="${escapeXml(themeObj.divider)}" stroke-width="0.9" stroke-opacity="${ruleOpacity}" />`,
    `  <circle cx="${fmt(cx)}" cy="${fmt(ornY)}" r="2" fill="${escapeXml(themeObj.accentPrimary)}" fill-opacity="0.85" />`,
    `  <line x1="${fmt(cx + 8)}" y1="${fmt(ornY)}" x2="${fmt(cx + 44)}" y2="${fmt(ornY)}" stroke="${escapeXml(themeObj.divider)}" stroke-width="0.9" stroke-opacity="${ruleOpacity}" />`,
  ];

  if (summary.lines.length === 1) {
    parts.push(
      `  <text x="${fmt(summary.x)}" y="${fmt(summary.lineBaselines[0])}" text-anchor="${summary.anchor}" font-family="${bodyFontAttr}" font-size="${fmt(summary.fontSize)}" font-weight="500" letter-spacing="${fmt(summary.letterSpacing)}" fill="${escapeXml(themeObj.ink)}" data-role="summary">${escapeXml(summary.lines[0])}</text>`
    );
  } else if (summary.lines.length > 1) {
    const tspans = summary.lines
      .map(
        (line, idx) =>
          `    <tspan x="${fmt(summary.x)}" y="${fmt(summary.lineBaselines[idx])}">${escapeXml(line)}</tspan>`
      )
      .join('\n');
    parts.push(
      `  <text x="${fmt(summary.x)}" y="${fmt(summary.lineBaselines[0])}" text-anchor="${summary.anchor}" font-family="${bodyFontAttr}" font-size="${fmt(summary.fontSize)}" font-weight="500" letter-spacing="${fmt(summary.letterSpacing)}" fill="${escapeXml(themeObj.ink)}" data-role="summary">`,
      tspans,
      `  </text>`
    );
  }

  parts.push(`</g>`);
  return parts.join('\n');
}

/**
 * 渲染完整的《汉语新解》SVG 卡片，并自动运行规范校验器
 *
 * @param {object|string} cardData 卡片语义数据 { word, english, japanese, explanation, summary, motif, critiqueCore }
 * @param {object} [options] { theme = 'classic', seed, title = PLAN_SPEC.svgCard.titleText, canvas }
 * @returns {{ svg: string, layout: object, theme: object, geometry: object, lineArt: object, validation: object }}
 */
export function renderSvgCard(cardData, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const data = normalizeCardData(cardData);
  const themeObj = getTheme(opts.theme ?? 'classic');
  const titleText =
    String(opts.title ?? PLAN_SPEC.svgCard.titleText).trim() ||
    PLAN_SPEC.svgCard.titleText;
  const effectiveSeed =
    opts.seed !== undefined && opts.seed !== null && opts.seed !== ''
      ? opts.seed
      : data.word;

  const canvas = opts.canvas ?? PLAN_SPEC.svgCard.canvas;
  const layout = computeCardLayout({ ...data, title: titleText }, canvas);

  // 图层 1：蒙德里安背景与建筑感网格
  const backdrop = renderMondrianBackdrop(themeObj, layout.canvas);

  // 图层 2：安全区外围随机几何装饰
  const geometry = renderRandomGeometry(effectiveSeed, themeObj, layout.canvas);

  // 线条图调色板映射：lineArt 的 accentSecondary 为暖金（光环/画饼/硬币），accentTertiary 为钴蓝（水滴/支点）
  const lineArtPalette = {
    ink: themeObj.ink,
    muted: themeObj.muted,
    accentPrimary: themeObj.accentPrimary,
    accentSecondary: themeObj.accentTertiary,
    accentTertiary: themeObj.accentSecondary,
  };

  const resolvedMotif =
    data.motif && data.motif !== 'auto'
      ? data.motif
      : inferMotifFromText(data.word, data.explanation, data.critiqueCore);

  const lineArt = renderLineArt(resolvedMotif, lineArtPalette, {
    seed: effectiveSeed,
    word: data.word,
    explanation: data.explanation,
    critiqueCore: data.critiqueCore,
  });

  const titleFontAttr = formatFontFamilyAttr(FONT_STACKS.title);
  const bodyFontAttr = formatFontFamilyAttr(FONT_STACKS.body);
  const latinFontAttr = formatFontFamilyAttr(FONT_STACKS.latin);

  const ariaLabel = `${titleText}：${data.word}`;
  const descParts = [data.word, data.explanation, data.summary].filter(Boolean);
  const descText = descParts.join(' — ');

  const { width, height } = layout.canvas;

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(width)}" height="${fmt(height)}" viewBox="0 0 ${fmt(width)} ${fmt(height)}" role="img" aria-label="${escapeXml(ariaLabel)}">`,
    `  <title>${escapeXml(`${titleText} · ${data.word}`)}</title>`,
    `  <desc>${escapeXml(descText)}</desc>`,
    indentBlock(backdrop.svgFragment, 2),
    indentBlock(geometry.svgFragment, 2),
    indentBlock(renderTitleElement(layout, themeObj, titleFontAttr), 2),
    indentBlock(renderDividerElement(layout, themeObj), 2),
    indentBlock(
      renderTrilingualElement(layout, themeObj, bodyFontAttr, latinFontAttr),
      2
    ),
    indentBlock(renderExplanationElement(layout, themeObj, bodyFontAttr), 2),
    indentBlock(renderLineArtElement(layout, lineArt), 2),
    indentBlock(renderSummaryElement(layout, themeObj, bodyFontAttr), 2),
    `</svg>`,
  ].join('\n');

  const validation = validateSvgCard(svg);

  return {
    svg,
    layout,
    theme: themeObj,
    geometry,
    lineArt,
    validation,
  };
}

/**
 * 严格对应 docs/plan.md 中的 Lisp 函数 `(SVG-Card 解释)`，直接返回完整 SVG 文档字符串
 *
 * @param {object|string} cardData
 * @param {object} [options]
 * @returns {string}
 */
export function SVGCard(cardData, options = {}) {
  return renderSvgCard(cardData, options).svg;
}

/* ============================================================================
 * SVG 规范校验器（Spec Validator）
 * ============================================================================ */

function parseTagAttributes(tagText) {
  const attrs = new Map();
  const attrRegex = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match;
  while ((match = attrRegex.exec(tagText)) !== null) {
    const name = match[1];
    const value = match[2] !== undefined ? match[2] : match[3];
    attrs.set(name, value);
  }
  return attrs;
}

function unescapeBasicEntities(value) {
  return String(value ?? '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function parseFontSize(rawValue) {
  if (rawValue === undefined || rawValue === null) return Number.NaN;
  const trimmed = String(rawValue).trim();
  const match = trimmed.match(/^([+-]?\d+(?:\.\d+)?)(?:px)?$/i);
  if (!match) return Number.NaN;
  return Number(match[1]);
}

function parseTranslateY(transformValue) {
  if (!transformValue) return Number.NaN;
  const match = String(transformValue).match(
    /translate\(\s*([+-]?\d+(?:\.\d+)?)(?:[\s,]+([+-]?\d+(?:\.\d+)?))?\s*\)/i
  );
  if (!match) return Number.NaN;
  return match[2] !== undefined ? Number(match[2]) : 0;
}

function extractElementBlocks(svg, elementName) {
  const escaped = elementName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const startRegex = new RegExp(
    `<g\\b[^>]*\\bdata-element\\s*=\\s*(?:"${escaped}"|'${escaped}')[^>]*>`,
    'g'
  );
  const blocks = [];
  let startMatch;

  while ((startMatch = startRegex.exec(svg)) !== null) {
    const startIndex = startMatch.index;
    const openTag = startMatch[0];

    if (openTag.endsWith('/>')) {
      blocks.push({
        openTag,
        inner: '',
        full: openTag,
        startIndex,
        endIndex: startIndex + openTag.length,
        unclosed: false,
      });
      continue;
    }

    const tokenRegex = /<\/?g\b[^>]*>/g;
    tokenRegex.lastIndex = startIndex + openTag.length;
    let depth = 1;
    let endIndex = -1;
    let closeStart = -1;
    let token;

    while ((token = tokenRegex.exec(svg)) !== null) {
      const str = token[0];
      if (str.startsWith('</g')) {
        depth -= 1;
        if (depth === 0) {
          closeStart = token.index;
          endIndex = token.index + str.length;
          break;
        }
      } else if (!str.endsWith('/>')) {
        depth += 1;
      }
    }

    if (endIndex !== -1) {
      blocks.push({
        openTag,
        inner: svg.slice(startIndex + openTag.length, closeStart),
        full: svg.slice(startIndex, endIndex),
        startIndex,
        endIndex,
        unclosed: false,
      });
    } else {
      blocks.push({
        openTag,
        inner: svg.slice(startIndex + openTag.length),
        full: svg.slice(startIndex),
        startIndex,
        endIndex: svg.length,
        unclosed: true,
      });
    }
  }

  return blocks;
}

function extractBlockY(elementName, block) {
  if (!block) return Number.NaN;
  const groupAttrs = parseTagAttributes(block.openTag);

  if (elementName === 'line-art') {
    const ty = parseTranslateY(groupAttrs.get('transform'));
    if (Number.isFinite(ty)) return ty;
    const dataY = Number(groupAttrs.get('data-y'));
    if (Number.isFinite(dataY)) return dataY;
  }

  if (elementName === 'divider') {
    const lineMatch = block.inner.match(/<line\b[^>]*>/i);
    if (lineMatch) {
      const y1 = Number(parseTagAttributes(lineMatch[0]).get('y1'));
      if (Number.isFinite(y1)) return y1;
    }
    const rectMatch = block.inner.match(/<rect\b[^>]*>/i);
    if (rectMatch) {
      const y = Number(parseTagAttributes(rectMatch[0]).get('y'));
      if (Number.isFinite(y)) return y;
    }
  }

  // 文本类元素优先解析实际渲染的 <text y="..."> 或 <tspan y="..."> 坐标
  const textMatch = block.inner.match(/<text\b[^>]*>/i);
  if (textMatch) {
    const y = Number(parseTagAttributes(textMatch[0]).get('y'));
    if (Number.isFinite(y)) return y;
  }
  const tspanMatch = block.inner.match(/<tspan\b[^>]*>/i);
  if (tspanMatch) {
    const y = Number(parseTagAttributes(tspanMatch[0]).get('y'));
    if (Number.isFinite(y)) return y;
  }

  // 兜底：装饰线或组级 transform / data-y
  const shapeMatch = block.inner.match(/<(?:line|circle|rect)\b[^>]*>/i);
  if (shapeMatch) {
    const attrs = parseTagAttributes(shapeMatch[0]);
    const yCandidate = Number(attrs.get('y') ?? attrs.get('y1') ?? attrs.get('cy'));
    if (Number.isFinite(yCandidate)) return yCandidate;
  }

  const pathMatch = block.inner.match(/<path\b[^>]*>/i);
  if (pathMatch) {
    const d = parseTagAttributes(pathMatch[0]).get('d') ?? '';
    const moveMatch = d.match(/[Mm]\s*[+-]?\d+(?:\.\d+)?[\s,]+([+-]?\d+(?:\.\d+)?)/);
    if (moveMatch) {
      const py = Number(moveMatch[1]);
      if (Number.isFinite(py)) return py;
    }
  }

  const ty = parseTranslateY(groupAttrs.get('transform'));
  if (Number.isFinite(ty)) return ty;

  const dataY = Number(groupAttrs.get('data-y'));
  if (Number.isFinite(dataY)) return dataY;

  return Number.NaN;
}

/**
 * 程序化审计 SVG 卡片是否严格符合 docs/plan.md 全部视觉、字号、结构与安全规范
 *
 * @param {string} svgString
 * @returns {{ valid: boolean, errors: string[], warnings: string[], metrics: object }}
 */
export function validateSvgCard(svgString) {
  const errors = [];
  const warnings = [];
  const metrics = {
    width: null,
    height: null,
    viewBox: null,
    textCount: 0,
    minFontSize: null,
    maxFontSize: null,
    fontSizes: [],
    elementsFound: [],
    elementY: {},
    hasBackdropLayer: false,
    hasGeometryLayer: false,
    hasTitleFont: false,
    hasBodyFont: false,
    byteLength: 0,
  };

  if (typeof svgString !== 'string' || !svgString.trim()) {
    errors.push('SVG 输出必须为非空字符串。');
    return { valid: false, errors, warnings, metrics };
  }

  const trimmed = svgString.trim();
  metrics.byteLength = trimmed.length;

  // 剥离 XML 注释用于标签平衡与属性扫描（原始文本仍执行脚本安全检测）
  const noComments = trimmed.replace(/<!--[\s\S]*?-->/g, '');

  // 1. 根 <svg> 校验
  const rootMatch = noComments.match(/<svg\b[^>]*>/i);
  if (!rootMatch) {
    errors.push('缺少根 <svg> 标签。');
  } else {
    const rootAttrs = parseTagAttributes(rootMatch[0]);
    const xmlns = rootAttrs.get('xmlns');
    const width = rootAttrs.get('width');
    const height = rootAttrs.get('height');
    const viewBox = rootAttrs.get('viewBox');

    metrics.width = width !== undefined && Number.isFinite(Number(width)) ? Number(width) : (width ?? null);
    metrics.height = height !== undefined && Number.isFinite(Number(height)) ? Number(height) : (height ?? null);
    metrics.viewBox = viewBox ?? null;

    if (xmlns !== 'http://www.w3.org/2000/svg') {
      errors.push(
        `根 <svg> 缺少规范命名空间 xmlns="http://www.w3.org/2000/svg"（实际：${xmlns ?? '无'}）。`
      );
    }
    if (width !== String(PLAN_SPEC.svgCard.canvas.width)) {
      errors.push(
        `根 <svg> 宽度必须为 "${PLAN_SPEC.svgCard.canvas.width}"（实际：${width ?? '无'}）。`
      );
    }
    if (height !== String(PLAN_SPEC.svgCard.canvas.height)) {
      errors.push(
        `根 <svg> 高度必须为 "${PLAN_SPEC.svgCard.canvas.height}"（实际：${height ?? '无'}）。`
      );
    }
    const expectedViewBox = `0 0 ${PLAN_SPEC.svgCard.canvas.width} ${PLAN_SPEC.svgCard.canvas.height}`;
    if (viewBox !== expectedViewBox) {
      errors.push(
        `根 <svg> viewBox 必须为 "${expectedViewBox}"（实际：${viewBox ?? '无'}）。`
      );
    }
  }

  // 2. 标签平衡、XML 实体卫生与注入安全校验
  const svgOpenCount = (noComments.match(/<svg(?=[\s/>])/gi) || []).length;
  const svgCloseCount = (noComments.match(/<\/svg\s*>/gi) || []).length;
  if (svgOpenCount !== 1 || svgCloseCount !== 1) {
    errors.push(
      `<svg> 与 </svg> 标签不平衡（开标签 ${svgOpenCount} 个，闭标签 ${svgCloseCount} 个）。`
    );
  }
  if (!/<\/svg\s*>$/i.test(noComments.trim())) {
    errors.push('SVG 文档未以 </svg> 正确闭合。');
  }

  const gOpenCount = (noComments.match(/<g(?=[\s>])(?![^>]*\/>)/gi) || []).length;
  const gCloseCount = (noComments.match(/<\/g\s*>/gi) || []).length;
  if (gOpenCount !== gCloseCount) {
    errors.push(
      `<g> 与 </g> 分组标签不平衡（开标签 ${gOpenCount} 个，闭标签 ${gCloseCount} 个）。`
    );
  }

  const textOpenCount = (noComments.match(/<text(?=[\s>])(?![^>]*\/>)/gi) || []).length;
  const textCloseCount = (noComments.match(/<\/text\s*>/gi) || []).length;
  if (textOpenCount !== textCloseCount) {
    errors.push(
      `<text> 与 </text> 标签不平衡（开标签 ${textOpenCount} 个，闭标签 ${textCloseCount} 个）。`
    );
  }

  if (/<script\b/i.test(trimmed)) {
    errors.push('检测到非法 <script> 标签，违反 SVG 安全规范。');
  }

  const badEntityMatch = noComments.match(
    /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/
  );
  if (badEntityMatch) {
    errors.push('检测到未转义的裸露 "&" 字符，破坏 XML 合法性。');
  }

  // 扫描全部标签属性：检测非法事件处理器、javascript: URI 及 NaN/undefined/Infinity
  const allTagsRegex = /<([a-zA-Z][\w:-]*)\b([^>]*)>/g;
  let tagMatch;
  while ((tagMatch = allTagsRegex.exec(noComments)) !== null) {
    const tagName = tagMatch[1];
    const attrs = parseTagAttributes(tagMatch[0]);
    for (const [attrName, attrVal] of attrs.entries()) {
      if (/^on[a-z]+$/i.test(attrName)) {
        errors.push(`检测到非法内联事件属性 ${tagName}[${attrName}]。`);
      }
      if (/javascript\s*:/i.test(attrVal)) {
        errors.push(`检测到非法 javascript: URI 于 ${tagName}[${attrName}]。`);
      }
      if (
        NUMERIC_AND_GEOM_ATTRS.has(attrName) &&
        /\b(?:NaN|undefined|Infinity)\b/.test(attrVal)
      ) {
        errors.push(
          `属性 ${tagName}[${attrName}] 包含无效数值标记："${attrVal}"。`
        );
      }
    }
  }

  // 3. 6 大必需卡片元素存在性与严格顺序校验
  const elementBlocks = new Map();
  let lastStartIndex = -1;
  let hasOrderViolation = false;

  for (const elemName of REQUIRED_ELEMENTS) {
    const blocks = extractElementBlocks(noComments, elemName);
    if (blocks.length === 0) {
      errors.push(`缺少必需卡片元素 data-element="${elemName}"。`);
      continue;
    }
    if (blocks.length > 1) {
      warnings.push(
        `卡片元素 data-element="${elemName}" 出现了 ${blocks.length} 次，预期为 1 次。`
      );
    }
    const block = blocks[0];
    if (block.unclosed) {
      errors.push(`卡片元素 data-element="${elemName}" 的 <g> 标签未正确闭合。`);
    }
    elementBlocks.set(elemName, block);
    metrics.elementsFound.push(elemName);

    if (block.startIndex <= lastStartIndex) {
      hasOrderViolation = true;
    }
    lastStartIndex = block.startIndex;
  }

  if (hasOrderViolation) {
    errors.push(
      `卡片元素顺序不符，必须严格按 ${REQUIRED_ELEMENTS.join(' -> ')} 排列。`
    );
  }

  // 4. 所有 <text> 与指定字号的 <tspan> 严格校验 font-size >= 16
  const textTagMatches = noComments.match(/<text\b[^>]*>/gi) || [];
  metrics.textCount = textTagMatches.length;

  if (textTagMatches.length === 0) {
    errors.push('SVG 中未找到任何 <text> 元素。');
  }

  for (let i = 0; i < textTagMatches.length; i += 1) {
    const attrs = parseTagAttributes(textTagMatches[i]);
    const rawSize = attrs.get('font-size');
    const parsed = parseFontSize(rawSize);
    if (!Number.isFinite(parsed)) {
      errors.push(
        `第 ${i + 1} 个 <text> 元素缺少合法的数值 font-size（实际：${rawSize ?? '无'}）。`
      );
    } else {
      metrics.fontSizes.push(parsed);
      if (parsed < MIN_FONT_SIZE) {
        errors.push(
          `第 ${i + 1} 个 <text> 元素的 font-size=${parsed} 小于最小字号硬底线 ${MIN_FONT_SIZE}。`
        );
      }
    }
  }

  const tspanTagMatches = noComments.match(/<tspan\b[^>]*>/gi) || [];
  for (let i = 0; i < tspanTagMatches.length; i += 1) {
    const attrs = parseTagAttributes(tspanTagMatches[i]);
    if (attrs.has('font-size')) {
      const rawSize = attrs.get('font-size');
      const parsed = parseFontSize(rawSize);
      if (!Number.isFinite(parsed) || parsed < MIN_FONT_SIZE) {
        errors.push(
          `第 ${i + 1} 个 <tspan> 元素的 font-size="${rawSize}" 违反最小字号 >= ${MIN_FONT_SIZE} 规范。`
        );
      }
    }
  }

  if (metrics.fontSizes.length > 0) {
    metrics.minFontSize = Math.min(...metrics.fontSizes);
    metrics.maxFontSize = Math.max(...metrics.fontSizes);
  }

  // 5. 标题字体（毛笔楷体 / KaiTi）与正文字体（汇文明朝体 / Huiwen-mincho）校验
  const titleBlock = elementBlocks.get('title');
  if (titleBlock) {
    const titleTexts = titleBlock.inner.match(/<text\b[^>]*>/gi) || [];
    if (titleTexts.length === 0) {
      errors.push('卡片元素 data-element="title" 中缺少 <text> 标题节点。');
    } else {
      let allTitleFontsValid = true;
      for (const tag of titleTexts) {
        const family = unescapeBasicEntities(
          parseTagAttributes(tag).get('font-family') ?? ''
        );
        if (!/(?:毛笔楷体|kaiti)/i.test(family)) {
          allTitleFontsValid = false;
          errors.push(
            `标题字体未使用毛笔楷体 / KaiTi 字体栈（实际：${family || '无'}）。`
          );
        }
      }
      metrics.hasTitleFont = allTitleFontsValid;
    }
  }

  let bodyTextCount = 0;
  let allBodyFontsValid = true;
  for (const bodySection of ['trilingual', 'explanation', 'summary']) {
    const block = elementBlocks.get(bodySection);
    if (!block) continue;
    const sectionTexts = block.inner.match(/<text\b[^>]*>/gi) || [];
    for (const tag of sectionTexts) {
      bodyTextCount += 1;
      const family = unescapeBasicEntities(
        parseTagAttributes(tag).get('font-family') ?? ''
      );
      if (!/(?:汇文明朝体|huiwen-mincho)/i.test(family)) {
        allBodyFontsValid = false;
        errors.push(
          `卡片元素 data-element="${bodySection}" 未采用汇文明朝体 / Huiwen-mincho 字体栈（实际：${family || '无'}）。`
        );
      }
    }
  }
  metrics.hasBodyFont = bodyTextCount > 0 && allBodyFontsValid;

  // 6. 蒙德里安背景图层与随机几何装饰图层校验
  metrics.hasBackdropLayer =
    /data-layer\s*=\s*(?:"mondrian-backdrop"|'mondrian-backdrop')/.test(
      noComments
    );
  metrics.hasGeometryLayer =
    /data-layer\s*=\s*(?:"mondrian-geometry"|'mondrian-geometry')/.test(
      noComments
    );

  if (!metrics.hasBackdropLayer) {
    errors.push('缺少蒙德里安背景图层 data-layer="mondrian-backdrop"。');
  }
  if (!metrics.hasGeometryLayer) {
    errors.push('缺少随机几何装饰图层 data-layer="mondrian-geometry"。');
  }

  // 7. 6 大元素垂直 Y 坐标严格单调递增校验
  let prevName = null;
  let prevY = Number.NEGATIVE_INFINITY;

  for (const elemName of REQUIRED_ELEMENTS) {
    const block = elementBlocks.get(elemName);
    if (!block) continue;
    const y = extractBlockY(elemName, block);
    metrics.elementY[elemName] = Number.isFinite(y) ? y : null;

    if (!Number.isFinite(y)) {
      errors.push(`无法解析卡片元素 data-element="${elemName}" 的有效垂直坐标 Y。`);
    } else {
      if (prevName !== null && y <= prevY) {
        errors.push(
          `卡片元素垂直顺序逆转或重叠：${prevName} (y=${prevY}) 应严格位于 ${elemName} (y=${y}) 之上。`
        );
      }
      prevName = elemName;
      prevY = y;
    }
  }

  if (
    Number.isFinite(metrics.elementY.summary) &&
    metrics.elementY.summary > 544
  ) {
    warnings.push(
      `极简总结基线 y=${metrics.elementY.summary} 超出安全底界 544，可能接近底部装饰图形。`
    );
  }

  if (!/<title\b[^>]*>[\s\S]*?<\/title>/i.test(noComments)) {
    warnings.push('建议包含 <title> 语义元数据标签以提升可访问性。');
  }
  if (!/<desc\b[^>]*>[\s\S]*?<\/desc>/i.test(noComments)) {
    warnings.push('建议包含 <desc> 语义描述标签以提升可访问性。');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    metrics,
  };
}
