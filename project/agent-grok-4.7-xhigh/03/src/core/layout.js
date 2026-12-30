/**
 * 卡片场景构建：把一条词条模型排成 400×600 的绘图指令。
 * 对应 docs/plan.md 的卡片元素顺序：
 *   居中标题“汉语新解” → 分隔线 → 中/英/日词头 → 解释
 *   → 批判内核线条图 → 极简总结 → 总结线条图。
 * 所有文字都在 20px 页边距内；自动缩放下限 16px。
 */

import { CARD_SPEC, FONT_STACKS, PALETTE } from './constants.js';
import { buildMondrian } from './mondrian.js';
import { MOTIF_BOX, buildMotifGroup, buildSummaryFlourish } from './motifs.js';
import { createRng, hashString } from './prng.js';
import { estimateTextWidth, fitParagraph, fitSingleLine } from './typography.js';

export const CARD_LAYOUT = Object.freeze({
  title: { x: 200, baseline: 66, maxWidth: 162, fontSize: 32, letterSpacing: 4 },
  divider: { y: 102, left: [40, 188], right: [212, 360], square: { x: 195, y: 97, size: 10 } },
  word: { x: 200, baseline: 168, maxWidth: 300, maxFontSize: 52, minFontSize: 24 },
  en: { x: 200, baseline: 198, maxWidth: 312, maxFontSize: 17, minFontSize: 16, letterSpacing: 1 },
  ja: { x: 200, baseline: 220, maxWidth: 312, maxFontSize: 17, minFontSize: 16, letterSpacing: 0.4 },
  explanation: {
    x: 58,
    top: 242,
    maxWidth: 294,
    maxHeight: 126,
    maxFontSize: 20,
    minFontSize: 16,
    lineHeightRatio: 1.55,
  },
  accent: { x: 42, squareSize: 7 },
  motif: MOTIF_BOX,
  summary: {
    x: 200,
    baseline: 516,
    maxWidth: 296,
    maxFontSize: 18,
    minFontSize: 16,
    letterSpacing: 0.3,
  },
});

function makeText(props) {
  return {
    type: 'text',
    x: props.x,
    y: props.y,
    text: props.text,
    fontFamily: props.fontFamily,
    fontSize: props.fontSize,
    fontWeight: props.fontWeight ?? 500,
    fill: props.fill,
    textAnchor: props.textAnchor ?? 'start',
    letterSpacing: props.letterSpacing ?? 0,
    ...(props.blockId ? { blockId: props.blockId } : {}),
  };
}

function rectPrim(x, y, w, h, fill, stroke = 'none', strokeWidth = 0) {
  return { type: 'rect', x, y, w, h, fill, stroke, strokeWidth };
}

function linePrim(x1, y1, x2, y2, stroke, strokeWidth = 1.5, dash) {
  return {
    type: 'line',
    x1,
    y1,
    x2,
    y2,
    stroke,
    strokeWidth,
    ...(dash ? { dash } : {}),
  };
}

function resolveLayoutSeed(model) {
  if (model && Number.isFinite(Number(model.layoutSeed))) return Number(model.layoutSeed) >>> 0;
  return hashString(`hn-layout::${String(model?.word ?? '')}::0`);
}

export function buildScene(model) {
  if (!model || typeof model !== 'object') {
    throw new Error('buildScene 需要词条模型');
  }

  const word = String(model.word ?? '').trim();
  const en = String(model.en ?? '').trim();
  const ja = String(model.ja ?? '').trim();
  const definition = String(model.definition ?? '').trim();
  const summary = String(model.summary ?? '').trim();
  const motifId = String(model.motif ?? 'arrowsLoop');
  const layoutSeed = resolveLayoutSeed(model);
  const seedNonce = Number.isFinite(Number(model.seedNonce)) ? Number(model.seedNonce) : 0;

  const rng = createRng(layoutSeed);
  const accentNames = ['red', 'blue', 'yellow'];
  const accentName = rng.pick(accentNames);
  const accentColor = PALETTE[accentName];

  const titleText = CARD_SPEC.title;
  const titleWidth = estimateTextWidth(titleText, CARD_LAYOUT.title.fontSize, CARD_LAYOUT.title.letterSpacing);
  const titlePrimitive = makeText({
    x: CARD_LAYOUT.title.x,
    y: CARD_LAYOUT.title.baseline,
    text: titleText,
    fontFamily: FONT_STACKS.brush,
    fontSize: CARD_LAYOUT.title.fontSize,
    fontWeight: 400,
    fill: PALETTE.ink,
    textAnchor: 'middle',
    letterSpacing: CARD_LAYOUT.title.letterSpacing,
  });

  const wordFit = fitSingleLine(word, CARD_LAYOUT.word.maxWidth, {
    maxFontSize: CARD_LAYOUT.word.maxFontSize,
    minFontSize: CARD_LAYOUT.word.minFontSize,
    letterSpacing: 0,
  });
  const wordPrimitive = makeText({
    x: CARD_LAYOUT.word.x,
    y: CARD_LAYOUT.word.baseline,
    text: wordFit.text,
    fontFamily: FONT_STACKS.serif,
    fontSize: wordFit.fontSize,
    fontWeight: 700,
    fill: PALETTE.ink,
    textAnchor: 'middle',
    letterSpacing: 0,
  });

  const enUpper = en.toUpperCase();
  const enFit = fitSingleLine(enUpper, CARD_LAYOUT.en.maxWidth, {
    maxFontSize: CARD_LAYOUT.en.maxFontSize,
    minFontSize: CARD_LAYOUT.en.minFontSize,
    letterSpacing: CARD_LAYOUT.en.letterSpacing,
  });
  const enPrimitive = makeText({
    x: CARD_LAYOUT.en.x,
    y: CARD_LAYOUT.en.baseline,
    text: enFit.text,
    fontFamily: FONT_STACKS.serif,
    fontSize: enFit.fontSize,
    fontWeight: 500,
    fill: PALETTE.chalk,
    textAnchor: 'middle',
    letterSpacing: CARD_LAYOUT.en.letterSpacing,
  });

  const jaFit = fitSingleLine(ja, CARD_LAYOUT.ja.maxWidth, {
    maxFontSize: CARD_LAYOUT.ja.maxFontSize,
    minFontSize: CARD_LAYOUT.ja.minFontSize,
    letterSpacing: CARD_LAYOUT.ja.letterSpacing,
  });
  const jaPrimitive = makeText({
    x: CARD_LAYOUT.ja.x,
    y: CARD_LAYOUT.ja.baseline,
    text: jaFit.text,
    fontFamily: FONT_STACKS.jp,
    fontSize: jaFit.fontSize,
    fontWeight: 500,
    fill: PALETTE.chalk,
    textAnchor: 'middle',
    letterSpacing: CARD_LAYOUT.ja.letterSpacing,
  });

  const para = fitParagraph(definition, {
    maxWidth: CARD_LAYOUT.explanation.maxWidth,
    maxHeight: CARD_LAYOUT.explanation.maxHeight,
    maxFontSize: CARD_LAYOUT.explanation.maxFontSize,
    minFontSize: CARD_LAYOUT.explanation.minFontSize,
    lineHeightRatio: CARD_LAYOUT.explanation.lineHeightRatio,
    letterSpacing: 0,
  });

  const explanationPrimitives = [];
  const accentTop = CARD_LAYOUT.explanation.top;
  const accentLineTop = accentTop + 10;
  const accentLineBottom = accentTop + Math.max(24, para.height - 4);
  explanationPrimitives.push(
    linePrim(CARD_LAYOUT.accent.x, accentLineTop, CARD_LAYOUT.accent.x, accentLineBottom, PALETTE.ink, 1.2),
    rectPrim(
      CARD_LAYOUT.accent.x - CARD_LAYOUT.accent.squareSize / 2,
      accentTop,
      CARD_LAYOUT.accent.squareSize,
      CARD_LAYOUT.accent.squareSize,
      accentColor,
    ),
  );

  const explanationLineBoxes = [];
  para.lines.forEach((line, index) => {
    const baseline = CARD_LAYOUT.explanation.top + para.fontSize + index * para.lineHeight;
    explanationPrimitives.push(
      makeText({
        x: CARD_LAYOUT.explanation.x,
        y: baseline,
        text: line,
        fontFamily: FONT_STACKS.serif,
        fontSize: para.fontSize,
        fontWeight: 500,
        fill: PALETTE.chalk,
        textAnchor: 'start',
        letterSpacing: 0,
        blockId: 'explanation',
      }),
    );
    const lineWidth = estimateTextWidth(line, para.fontSize, 0);
    explanationLineBoxes.push({
      text: line,
      x: CARD_LAYOUT.explanation.x,
      y: baseline - para.fontSize * 0.86,
      width: lineWidth,
      height: para.fontSize * 1.08,
      baseline,
    });
  });

  const motifGroup = buildMotifGroup(motifId);

  const summaryFit = fitSingleLine(summary, CARD_LAYOUT.summary.maxWidth, {
    maxFontSize: CARD_LAYOUT.summary.maxFontSize,
    minFontSize: CARD_LAYOUT.summary.minFontSize,
    letterSpacing: CARD_LAYOUT.summary.letterSpacing,
  });
  const summaryPrimitive = makeText({
    x: CARD_LAYOUT.summary.x,
    y: CARD_LAYOUT.summary.baseline,
    text: summaryFit.text,
    fontFamily: FONT_STACKS.serif,
    fontSize: summaryFit.fontSize,
    fontWeight: 500,
    fill: PALETTE.chalk,
    textAnchor: 'middle',
    letterSpacing: CARD_LAYOUT.summary.letterSpacing,
  });

  const dividerPrimitives = [
    linePrim(CARD_LAYOUT.divider.left[0], CARD_LAYOUT.divider.y, CARD_LAYOUT.divider.left[1], CARD_LAYOUT.divider.y, PALETTE.ink, 1.5),
    linePrim(CARD_LAYOUT.divider.right[0], CARD_LAYOUT.divider.y, CARD_LAYOUT.divider.right[1], CARD_LAYOUT.divider.y, PALETTE.ink, 1.5),
    {
      type: 'rect',
      x: CARD_LAYOUT.divider.square.x,
      y: CARD_LAYOUT.divider.square.y,
      w: CARD_LAYOUT.divider.square.size,
      h: CARD_LAYOUT.divider.square.size,
      fill: accentColor,
      stroke: PALETTE.ink,
      strokeWidth: 1.2,
    },
  ];

  const mondrian = buildMondrian(layoutSeed);
  const flourishPrimitives = buildSummaryFlourish(layoutSeed);

  const layers = [
    {
      id: 'background',
      label: '纸底',
      primitives: [rectPrim(0, 0, CARD_SPEC.width, CARD_SPEC.height, PALETTE.paper)],
    },
    { id: 'geometry', label: '蒙德里安几何', primitives: mondrian.shapes },
    { id: 'rules', label: '分隔线', primitives: dividerPrimitives },
    { id: 'title', label: '居中标题', primitives: [titlePrimitive] },
    { id: 'trilingual', label: '中英日词头', primitives: [wordPrimitive, enPrimitive, jaPrimitive] },
    { id: 'explanation', label: '解释', primitives: explanationPrimitives },
    { id: 'motif', label: '批判内核线条图', primitives: [motifGroup] },
    { id: 'summary', label: '极简总结', primitives: [summaryPrimitive] },
    { id: 'flourish', label: '总结线条', primitives: flourishPrimitives },
  ];

  const wordWidth = estimateTextWidth(wordFit.text, wordFit.fontSize, 0);
  const enWidth = estimateTextWidth(enFit.text, enFit.fontSize, CARD_LAYOUT.en.letterSpacing);
  const jaWidth = estimateTextWidth(jaFit.text, jaFit.fontSize, CARD_LAYOUT.ja.letterSpacing);
  const summaryWidth = estimateTextWidth(
    summaryFit.text,
    summaryFit.fontSize,
    CARD_LAYOUT.summary.letterSpacing,
  );

  const textBoxes = {
    title: {
      x: CARD_LAYOUT.title.x - titleWidth / 2,
      y: CARD_LAYOUT.title.baseline - CARD_LAYOUT.title.fontSize * 0.9,
      width: titleWidth,
      height: CARD_LAYOUT.title.fontSize * 1.08,
      baseline: CARD_LAYOUT.title.baseline,
      fontSize: CARD_LAYOUT.title.fontSize,
    },
    word: {
      x: CARD_LAYOUT.word.x - wordWidth / 2,
      y: CARD_LAYOUT.word.baseline - wordFit.fontSize * 0.86,
      width: wordWidth,
      height: wordFit.fontSize * 1.08,
      baseline: CARD_LAYOUT.word.baseline,
      fontSize: wordFit.fontSize,
    },
    en: {
      x: CARD_LAYOUT.en.x - enWidth / 2,
      y: CARD_LAYOUT.en.baseline - enFit.fontSize * 0.84,
      width: enWidth,
      height: enFit.fontSize * 1.08,
      baseline: CARD_LAYOUT.en.baseline,
      fontSize: enFit.fontSize,
    },
    ja: {
      x: CARD_LAYOUT.ja.x - jaWidth / 2,
      y: CARD_LAYOUT.ja.baseline - jaFit.fontSize * 0.86,
      width: jaWidth,
      height: jaFit.fontSize * 1.08,
      baseline: CARD_LAYOUT.ja.baseline,
      fontSize: jaFit.fontSize,
    },
    explanation: {
      x: CARD_LAYOUT.explanation.x,
      y: CARD_LAYOUT.explanation.top,
      width: CARD_LAYOUT.explanation.maxWidth,
      height: para.height,
      fontSize: para.fontSize,
      lineHeight: para.lineHeight,
      lines: explanationLineBoxes,
    },
    summary: {
      x: CARD_LAYOUT.summary.x - summaryWidth / 2,
      y: CARD_LAYOUT.summary.baseline - summaryFit.fontSize * 0.86,
      width: summaryWidth,
      height: summaryFit.fontSize * 1.08,
      baseline: CARD_LAYOUT.summary.baseline,
      fontSize: summaryFit.fontSize,
    },
  };

  return {
    kind: 'hanyu-xinjie-card',
    width: CARD_SPEC.width,
    height: CARD_SPEC.height,
    margin: CARD_SPEC.margin,
    viewBox: `0 0 ${CARD_SPEC.width} ${CARD_SPEC.height}`,
    seed: layoutSeed,
    seedNonce,
    accentName,
    accentColor,
    palette: PALETTE,
    fonts: FONT_STACKS,
    word,
    en,
    ja,
    definition,
    summary,
    motif: motifId,
    layoutSeed,
    model,
    layers,
    textBoxes,
    metrics: {
      mondrianTemplate: mondrian.template,
      wordFontSize: wordFit.fontSize,
      wordTruncated: wordFit.truncated,
      enFontSize: enFit.fontSize,
      enTruncated: enFit.truncated,
      jaFontSize: jaFit.fontSize,
      jaTruncated: jaFit.truncated,
      explanationFontSize: para.fontSize,
      explanationLineHeight: para.lineHeight,
      explanationLines: [...para.lines],
      explanationHeight: para.height,
      explanationTruncated: para.truncated,
      summaryFontSize: summaryFit.fontSize,
      summaryTruncated: summaryFit.truncated,
      motifId,
    },
    aria: {
      title: `汉语新解 · ${word}`,
      description: `${word}（${en} / ${ja}）：${definition} 极简总结：${summary}`,
    },
  };
}
