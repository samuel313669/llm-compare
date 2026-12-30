/**
 * 《汉语新解》SVG 卡片生成器 — 统一公共 ESM 入口（Module 3B）
 * 严格遵循 docs/plan.md（李继刚 v0.3）规范：
 * 1. 启动时必须运行 (start) 函数
 * 2. 之后调用主函数 (汉语新解 用户输入)
 */

import { PLAN_SPEC, RAW_PLAN_LISP, parsePlanMarkdown } from './core/spec.js';
import {
  新汉语老师,
  createTeacherPersona,
  start,
  createSessionRuntime,
  defaultRuntime,
  createSeededRandom,
  hashString,
} from './core/runtime.js';
import {
  CURATED_LEXICON,
  VALID_MOTIFS,
  listCuratedWords,
  lookupLexicon,
} from './core/lexicon.js';
import { interpretTerm } from './core/interpreter.js';
import {
  FONT_STACKS,
  MONDRIAN_THEMES,
  CONTENT_SAFE_ZONE,
  getTheme,
  listThemes,
  renderMondrianBackdrop,
  renderRandomGeometry,
} from './core/mondrian.js';
import {
  LINE_ART_BOUNDS,
  LINE_ART_MOTIFS,
  inferMotifFromText,
  renderLineArt,
} from './core/lineArt.js';
import {
  MIN_FONT_SIZE,
  estimateTextWidth,
  wrapTextLines,
  fitTextBlock,
  computeCardLayout,
} from './core/layout.js';
import {
  escapeXml,
  renderSvgCard,
  SVGCard,
  validateSvgCard,
} from './core/svgCard.js';
import {
  buildLlmSystemPrompt,
  parseLlmJsonResponse,
  resolveLlmConfig,
  interpretWithLlm,
} from './core/llmAdapter.js';

export {
  // Spec & Runtime
  PLAN_SPEC,
  RAW_PLAN_LISP,
  parsePlanMarkdown,
  新汉语老师,
  createTeacherPersona,
  start,
  createSessionRuntime,
  defaultRuntime,
  createSeededRandom,
  hashString,
  // Lexicon & Interpreter
  CURATED_LEXICON,
  VALID_MOTIFS,
  listCuratedWords,
  lookupLexicon,
  interpretTerm,
  // Visual & Layout
  FONT_STACKS,
  MONDRIAN_THEMES,
  CONTENT_SAFE_ZONE,
  getTheme,
  listThemes,
  renderMondrianBackdrop,
  renderRandomGeometry,
  LINE_ART_BOUNDS,
  LINE_ART_MOTIFS,
  inferMotifFromText,
  renderLineArt,
  MIN_FONT_SIZE,
  estimateTextWidth,
  wrapTextLines,
  fitTextBlock,
  computeCardLayout,
  escapeXml,
  renderSvgCard,
  SVGCard,
  validateSvgCard,
  // LLM Adapter
  buildLlmSystemPrompt,
  parseLlmJsonResponse,
  resolveLlmConfig,
  interpretWithLlm,
};

function resolveAndGuardRuntime(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const runtime = opts.runtime || defaultRuntime;

  if (opts.autoStart === true && !runtime.isStarted()) {
    runtime.start(
      typeof opts.onPrint === 'function' ? { onPrint: opts.onPrint } : {}
    );
  }

  if (opts.strictStartup !== false) {
    runtime.assertStarted();
  }

  return runtime;
}

function assembleCardResult(interpretation, rendered) {
  return {
    ...interpretation,
    svg: rendered.svg,
    layout: rendered.layout,
    theme: rendered.theme,
    geometry: rendered.geometry,
    lineArt: rendered.lineArt,
    validation: rendered.validation,
  };
}

/**
 * (defun 汉语新解 (用户输入) ...)
 * 规范主函数：校验运行规则 1（必须先调用 start()），执行五步阐释并生成 400×600 蒙德里安 SVG 卡片。
 *
 * @param {string} 用户输入
 * @param {object} [options]
 * @returns {object}
 */
export function 汉语新解(用户输入, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const runtime = resolveAndGuardRuntime(opts);

  const interpretation = interpretTerm(用户输入, opts);
  const rendered = renderSvgCard(interpretation, opts);
  const result = assembleCardResult(interpretation, rendered);

  runtime.recordEntry({
    ...result,
    recordedAt: new Date().toISOString(),
  });

  return result;
}

export const explainTerm = 汉语新解;

/**
 * 异步卡片生成入口：支持本地解释引擎与可选远端大模型（options.useLlm === true），
 * 严格遵循启动规则 1（除非显式设置 autoStart: true 或 strictStartup: false）。
 *
 * @param {string} input
 * @param {object} [options]
 * @returns {Promise<object>}
 */
export async function generateCard(input, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const runtime = resolveAndGuardRuntime(opts);

  const llmOpts =
    opts.llm && typeof opts.llm === 'object' ? { ...opts, ...opts.llm } : opts;
  const interpretation =
    opts.useLlm === true
      ? await interpretWithLlm(input, llmOpts)
      : interpretTerm(input, opts);
  const rendered = renderSvgCard(interpretation, opts);
  const result = assembleCardResult(interpretation, rendered);

  runtime.recordEntry({
    ...result,
    recordedAt: new Date().toISOString(),
  });

  return result;
}
