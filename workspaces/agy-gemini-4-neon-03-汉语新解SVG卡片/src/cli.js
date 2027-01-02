#!/usr/bin/env node
/**
 * 《汉语新解》交互式与单次命令行工具（Module 4A - Interactive & One-Shot CLI）
 *
 * 严格遵循 docs/plan.md（李继刚 v0.3）运行规则：
 * 1. 启动时必须运行 (start) 函数，输出开场白 "说吧, 他们又用哪个词来忽悠你了?"
 * 2. 之后调用主函数 (汉语新解 用户输入)（或 --llm 模式下调用 generateCard）
 *
 * 纯 Node.js 内置模块，零外部依赖。
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

import {
  PLAN_SPEC,
  CURATED_LEXICON,
  VALID_MOTIFS,
  LINE_ART_MOTIFS,
  MONDRIAN_THEMES,
  createSessionRuntime,
  listCuratedWords,
  listThemes,
  getTheme,
  renderSvgCard,
  汉语新解,
  generateCard,
} from './index.js';

const VALID_THEME_IDS = Object.freeze(Object.keys(MONDRIAN_THEMES));
const VALID_THEME_SET = new Set(VALID_THEME_IDS);
const VALID_MOTIF_SET = new Set(VALID_MOTIFS);

const VALUE_FLAGS = new Set([
  '--word',
  '-w',
  '--out',
  '-o',
  '--theme',
  '-t',
  '--seed',
  '--motif',
]);

const KNOWN_FLAGS = new Set([
  ...VALUE_FLAGS,
  '--print-svg',
  '--json',
  '--validate',
  '--list',
  '--llm',
  '--quiet',
  '-q',
  '--help',
  '-h',
]);

const WINDOWS_RESERVED_BASENAMES = new Set([
  'con',
  'prn',
  'aux',
  'nul',
  'com1',
  'com2',
  'com3',
  'com4',
  'com5',
  'com6',
  'com7',
  'com8',
  'com9',
  'lpt1',
  'lpt2',
  'lpt3',
  'lpt4',
  'lpt5',
  'lpt6',
  'lpt7',
  'lpt8',
  'lpt9',
]);

/**
 * 将词汇清洗为跨平台安全文件名（兼容 Windows / macOS / Linux）
 *
 * @param {string} word
 * @returns {string}
 */
export function sanitizeFilename(word) {
  const raw = String(word ?? '').trim();
  let safe = raw
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 64);

  if (!safe) {
    safe = 'card';
  }
  if (WINDOWS_RESERVED_BASENAMES.has(safe.toLowerCase())) {
    safe = `${safe}-card`;
  }
  return safe;
}

/**
 * 解析命令行参数，支持 --flag value、--flag=value、短参数及位置参数。
 *
 * @param {string[]} [argv=[]]
 * @returns {object}
 */
export function parseCliArgs(argv = []) {
  const tokens = Array.isArray(argv) ? argv.map((item) => String(item)) : [];
  const parsed = {
    word: null,
    wordProvided: false,
    out: null,
    theme: 'classic',
    seed: undefined,
    motif: undefined,
    printSvg: false,
    json: false,
    validate: false,
    list: false,
    llm: false,
    quiet: false,
    help: false,
    positionals: [],
    errors: [],
  };

  let afterDoubleDash = false;

  const takeValue = (flag, inlineValue, index) => {
    if (inlineValue !== null) {
      return { value: inlineValue, nextIndex: index };
    }
    const nextToken = tokens[index + 1];
    if (nextToken === undefined) {
      parsed.errors.push(`选项 ${flag} 缺少参数值。`);
      return { value: null, nextIndex: index };
    }
    // 允许 --seed 接受负数（如 -42），其余值参数若紧跟已知选项则判为缺值
    const nextFlagName = nextToken.includes('=')
      ? nextToken.slice(0, nextToken.indexOf('='))
      : nextToken;
    if (flag !== '--seed' && KNOWN_FLAGS.has(nextFlagName)) {
      parsed.errors.push(`选项 ${flag} 缺少参数值（遇到了 ${nextToken}）。`);
      return { value: null, nextIndex: index };
    }
    return { value: nextToken, nextIndex: index + 1 };
  };

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];

    if (afterDoubleDash) {
      parsed.positionals.push(token);
      continue;
    }

    if (token === '--') {
      afterDoubleDash = true;
      continue;
    }

    if (token.startsWith('-') && token.length > 1) {
      const eqIndex = token.indexOf('=');
      const flag = eqIndex >= 0 ? token.slice(0, eqIndex) : token;
      const inlineValue = eqIndex >= 0 ? token.slice(eqIndex + 1) : null;

      switch (flag) {
        case '--word':
        case '-w': {
          const { value, nextIndex } = takeValue(flag, inlineValue, i);
          i = nextIndex;
          parsed.wordProvided = true;
          if (value !== null) {
            parsed.word = value;
          }
          break;
        }
        case '--out':
        case '-o': {
          const { value, nextIndex } = takeValue(flag, inlineValue, i);
          i = nextIndex;
          if (value !== null) {
            parsed.out = value;
          }
          break;
        }
        case '--theme':
        case '-t': {
          const { value, nextIndex } = takeValue(flag, inlineValue, i);
          i = nextIndex;
          if (value !== null) {
            parsed.theme = value.trim().toLowerCase();
          }
          break;
        }
        case '--seed': {
          const { value, nextIndex } = takeValue(flag, inlineValue, i);
          i = nextIndex;
          if (value !== null) {
            parsed.seed = value;
          }
          break;
        }
        case '--motif': {
          const { value, nextIndex } = takeValue(flag, inlineValue, i);
          i = nextIndex;
          if (value !== null) {
            parsed.motif = value.trim().toLowerCase();
          }
          break;
        }
        case '--print-svg': {
          if (inlineValue !== null) {
            parsed.errors.push(`布尔选项 ${flag} 不接受等号参数。`);
          }
          parsed.printSvg = true;
          break;
        }
        case '--json': {
          if (inlineValue !== null) {
            parsed.errors.push(`布尔选项 ${flag} 不接受等号参数。`);
          }
          parsed.json = true;
          break;
        }
        case '--validate': {
          if (inlineValue !== null) {
            parsed.errors.push(`布尔选项 ${flag} 不接受等号参数。`);
          }
          parsed.validate = true;
          break;
        }
        case '--list': {
          if (inlineValue !== null) {
            parsed.errors.push(`布尔选项 ${flag} 不接受等号参数。`);
          }
          parsed.list = true;
          break;
        }
        case '--llm': {
          if (inlineValue !== null) {
            parsed.errors.push(`布尔选项 ${flag} 不接受等号参数。`);
          }
          parsed.llm = true;
          break;
        }
        case '--quiet':
        case '-q': {
          if (inlineValue !== null) {
            parsed.errors.push(`布尔选项 ${flag} 不接受等号参数。`);
          }
          parsed.quiet = true;
          break;
        }
        case '--help':
        case '-h': {
          if (inlineValue !== null) {
            parsed.errors.push(`布尔选项 ${flag} 不接受等号参数。`);
          }
          parsed.help = true;
          break;
        }
        default: {
          parsed.errors.push(`未知选项：${flag}。请使用 --help 查看支持的命令参数。`);
          break;
        }
      }
      continue;
    }

    parsed.positionals.push(token);
  }

  if (!parsed.wordProvided && parsed.positionals.length > 0) {
    parsed.word = parsed.positionals[0];
  }

  return parsed;
}

/**
 * 格式化中英双语帮助说明
 *
 * @returns {string}
 */
export function formatHelpText() {
  const version = PLAN_SPEC.meta.version;
  return [
    `汉语新解 SVG 卡片生成器 (Hanyu Xinjie SVG Card CLI) v${version}`,
    `严格遵循 docs/plan.md（作者：${PLAN_SPEC.meta.author}）新汉语老师规范`,
    '',
    '用法 / Usage:',
    '  node src/cli.js [词汇] [选项]',
    '  node src/cli.js --word <词> [选项]',
    '  node src/cli.js                     进入交互式 REPL 模式 / Start interactive REPL',
    '',
    '选项 / Options:',
    '  -w, --word <词>                     指定词汇（单次模式，亦可直接作为首个位置参数）',
    '                                      Word to explain (one-shot mode; or 1st positional arg)',
    '  -o, --out <文件路径>                导出 SVG 文件（自动创建父目录）',
    '                                      Write SVG card to file (creates parent dirs automatically)',
    `  -t, --theme <id>                    蒙德里安主题：${VALID_THEME_IDS.join(' | ')}（默认 classic）`,
    `                                      Mondrian theme: ${VALID_THEME_IDS.join(' | ')} (default: classic)`,
    '      --seed <字符串>                 自定义随机几何装饰种子 / Custom seed for geometry',
    '      --motif <motifId>               指定批判线条图母题 / Override line-art motif ID',
    '      --print-svg                     将原始 SVG 源码输出到 stdout / Print raw SVG to stdout',
    '      --json                          输出纯净结构化 JSON（不含额外说明文本）',
    '                                      Print clean machine-parseable JSON to stdout',
    '      --validate                      输出详细 SVG 规范校验指标（400×600、minFontSize 等）',
    '                                      Print detailed SVG spec validation summary',
    '      --list                          列出精选词库、主题与线条图母题',
    '                                      List all curated words, themes, and line-art motifs',
    '      --llm                           启用远端 LLM 阐释模式（无 Key 时自动优雅回退本地引擎）',
    '                                      Enable live LLM mode via generateCard (graceful local fallback)',
    '  -q, --quiet                         静默开场白与辅助提示 / Suppress greeting and banner prose',
    '  -h, --help                          显示本帮助信息 / Show this help message',
    '',
    '交互式 REPL 命令 / Interactive REPL Commands:',
    '  <任意词汇>                          解释词汇、展示三语与校验状态并保存至 output/<词>.svg',
    '  :list                               列出全部精选词汇与可用主题',
    '  :theme <classic|chalkboard|minimal> 切换当前蒙德里安主题',
    '  :save <文件路径>                    将最近一张卡片另存为指定 SVG 路径',
    '  :motif <motifId|auto>               覆盖或重置线条图母题',
    '  :seed <字符串|clear>                设置或清除随机几何种子',
    '  :validate                           查看最近一张卡片的详细规范校验指标',
    '  :help                               查看交互命令帮助',
    '  :quit / exit / q                    退出交互模式',
    '',
    '环境变量（仅 --llm 模式） / Environment Variables (for --llm):',
    '  LLM_PROVIDER                        openai（默认）或 anthropic',
    '  LLM_API_KEY                         API 密钥（缺省则自动回退本地阐释引擎）',
    '  LLM_BASE_URL                        自定义接口地址（可选）',
    '  LLM_MODEL                           自定义模型名（可选）',
    '',
    '示例 / Examples:',
    '  node src/cli.js 委婉 --out output/weiwan.svg --validate',
    '  node src/cli.js --word 内卷 --theme chalkboard --json',
    '  node src/cli.js --word 画饼 --print-svg --quiet > output/huabing.svg',
    '  node src/cli.js --list',
  ].join('\n');
}

/**
 * 格式化精选词库、主题与母题清单
 *
 * @returns {string}
 */
export function formatListText() {
  const words = listCuratedWords();
  const themes = listThemes();
  const lines = [];

  lines.push(`精选词库（Curated Lexicon，共 ${words.length} 词）：`);
  const columns = 4;
  for (let i = 0; i < CURATED_LEXICON.length; i += columns) {
    const slice = CURATED_LEXICON.slice(i, i + columns);
    const row = slice
      .map((entry) => {
        const marker = entry.isFewShot ? '★' : '·';
        return `${marker} ${entry.word} (${entry.english})`;
      })
      .join('   ');
    lines.push(`  ${row}`);
  }

  lines.push('');
  lines.push(`蒙德里安主题（Mondrian Themes，共 ${themes.length} 套）：`);
  for (const theme of themes) {
    lines.push(`  - ${theme.id.padEnd(11, ' ')} ${theme.name} — ${theme.description}`);
  }

  lines.push('');
  lines.push(`批判线条图母题（Line-Art Motifs，共 ${LINE_ART_MOTIFS.length} 种）：`);
  for (const motif of LINE_ART_MOTIFS) {
    lines.push(`  - ${motif.id.padEnd(18, ' ')} ${motif.label}：${motif.description}`);
  }

  return lines.join('\n');
}

/**
 * 格式化交互式 REPL 命令帮助
 *
 * @returns {string}
 */
function formatReplHelpText() {
  return [
    '交互式 REPL 命令 / Interactive Commands:',
    '  <词汇>                              输入任意汉语词汇，生成新解与 SVG 卡片',
    '  :list                               列出所有精选词库与蒙德里安主题',
    `  :theme <${VALID_THEME_IDS.join('|')}> 切换配色主题（不带参数查看当前主题）`,
    '  :save <文件路径>                    将上一张生成的 SVG 卡片保存到指定路径',
    '  :motif <motifId|auto>               覆盖或重置线条图母题',
    '  :seed <字符串|clear>                设置或重置随机几何种子',
    '  :validate                           输出上一张卡片的详细规范校验指标',
    '  :help                               显示此帮助信息',
    '  :quit / exit / q                    退出交互会话',
  ].join('\n');
}

/**
 * 格式化详细的 SVG 规范校验摘要（用于 --validate 与 :validate）
 *
 * @param {object} validation
 * @returns {string}
 */
export function formatValidationSummary(validation) {
  const v = validation || { valid: false, errors: [], warnings: [], metrics: {} };
  const m = v.metrics || {};
  const width = m.width ?? PLAN_SPEC.svgCard.canvas.width;
  const height = m.height ?? PLAN_SPEC.svgCard.canvas.height;
  const elements = Array.isArray(m.elementsFound) ? m.elementsFound : [];
  const minFont = m.minFontSize ?? 'N/A';
  const maxFont = m.maxFontSize ?? 'N/A';

  const lines = [
    '[规范校验 Validation]',
    `  valid: ${Boolean(v.valid)} (${v.valid ? 'PASS' : 'FAIL'})`,
    `  canvas: ${width}×${height} (viewBox: ${m.viewBox ?? `0 0 ${width} ${height}`})`,
    `  minFontSize: ${minFont} (maxFontSize: ${maxFont}, textCount: ${m.textCount ?? 0})`,
    `  elements: ${elements.length}/6 [${elements.join(', ')}]`,
    `  layers: backdrop=${Boolean(m.hasBackdropLayer)}, geometry=${Boolean(m.hasGeometryLayer)} | fonts: title=${Boolean(m.hasTitleFont)}, body=${Boolean(m.hasBodyFont)}`,
  ];

  if (Array.isArray(v.errors) && v.errors.length > 0) {
    lines.push('  errors:');
    for (const err of v.errors) {
      lines.push(`    - ${err}`);
    }
  }
  if (Array.isArray(v.warnings) && v.warnings.length > 0) {
    lines.push('  warnings:');
    for (const warn of v.warnings) {
      lines.push(`    - ${warn}`);
    }
  }

  return lines.join('\n');
}

/**
 * 格式化人类可读的终端卡片输出
 *
 * @param {object} result
 * @param {object} [options]
 * @returns {string}
 */
export function formatCardOutput(result, options = {}) {
  const themeId = result.theme?.id ?? 'classic';
  const themeName = result.theme?.name ?? themeId;
  const motifId = result.lineArt?.motifId ?? result.motif;
  const motifLabel = result.lineArt?.label ?? motifId;
  const valid = Boolean(result.validation?.valid);
  const m = result.validation?.metrics || {};
  const elemCount = Array.isArray(m.elementsFound) ? m.elementsFound.length : 0;

  const lines = [
    '────────────────────────────────────────',
    `【${PLAN_SPEC.svgCard.titleText}】 ${result.word} · ${result.english} · ${result.japanese}`,
    `  解：${result.explanation}`,
    `  结：${result.summary}`,
    `  图：${motifLabel} (${motifId}) | 主题：${themeName} (${themeId}) | 来源：${result.source}`,
  ];

  if (result.llmFallbackReason) {
    lines.push(`  注：LLM 未启用或不可用（${result.llmFallbackReason}），已优雅回退至本地解释引擎。`);
  }

  if (options.validate) {
    lines.push(formatValidationSummary(result.validation));
  } else {
    lines.push(
      `  校验：${valid ? 'PASS' : 'FAIL'} (${m.width ?? 400}×${m.height ?? 600}, minFontSize=${m.minFontSize ?? 'N/A'}, elements=${elemCount}/6, valid=${valid})`
    );
  }

  if (options.savedPath) {
    lines.push(`  保存：${options.savedPath}`);
  }

  lines.push('────────────────────────────────────────');
  return lines.join('\n');
}

function buildJsonPayload(greeting, result, savedPath = null) {
  const payload = {
    greeting,
    word: result.word,
    english: result.english,
    japanese: result.japanese,
    explanation: result.explanation,
    summary: result.summary,
    critiqueCore: result.critiqueCore,
    motif: result.lineArt?.motifId || result.motif,
    theme: result.theme?.id || 'classic',
    source: result.source,
    validation: result.validation,
    svg: result.svg,
  };
  if (result.llmFallbackReason) {
    payload.llmFallbackReason = result.llmFallbackReason;
  }
  if (savedPath) {
    payload.out = savedPath;
  }
  return payload;
}

function writeSvgToDisk(targetPath, svg, cwd) {
  const resolved = path.isAbsolute(targetPath)
    ? targetPath
    : path.resolve(cwd, targetPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, svg, 'utf8');
  return resolved;
}

function normalizeStdinStream(stdin) {
  if (!stdin) {
    return process.stdin;
  }
  if (typeof stdin === 'string') {
    return Readable.from([stdin]);
  }
  if (Array.isArray(stdin)) {
    return Readable.from(stdin.map((line) => (String(line).endsWith('\n') ? String(line) : `${line}\n`)));
  }
  return stdin;
}

async function generateCardForTerm(word, context) {
  const { runtime, theme, seed, motif, llm, fetchImpl, llmConfig } = context;
  const hasMotifOverride = Boolean(motif && motif !== 'auto');
  const cardOptions = {
    runtime,
    theme,
    ...(seed !== undefined ? { seed } : {}),
    ...(hasMotifOverride ? { overrides: { motif } } : {}),
  };

  if (llm) {
    const result = await generateCard(word, {
      ...cardOptions,
      useLlm: true,
      fallbackToLocal: true,
      ...(fetchImpl ? { fetchImpl } : {}),
      ...(llmConfig ? { llm: llmConfig } : {}),
    });

    // 若远端 LLM 返回了不同母题，而用户显式指定了 --motif，则以显式母题重绘 SVG 保持一致
    if (hasMotifOverride && (result.lineArt?.motifId || result.motif) !== motif) {
      const rerendered = renderSvgCard(
        { ...result, motif },
        {
          theme,
          ...(seed !== undefined ? { seed } : {}),
        }
      );
      return {
        ...result,
        motif,
        svg: rerendered.svg,
        layout: rerendered.layout,
        theme: rerendered.theme,
        geometry: rerendered.geometry,
        lineArt: rerendered.lineArt,
        validation: rerendered.validation,
      };
    }
    return result;
  }

  return 汉语新解(word, cardOptions);
}

/**
 * 执行 CLI 主流程，支持注入 io = { stdout, stderr, stdin, cwd, runtime, fetchImpl, llm } 便于测试。
 *
 * @param {string[]} [argv=[]]
 * @param {object} [io={}]
 * @returns {Promise<{
 *   exitCode: number,
 *   greeting: string,
 *   mode: string,
 *   result: object | null,
 *   results: object[],
 *   outPath: string | null,
 *   stdout: string,
 *   stderr: string,
 *   runtime: object
 * }>}
 */
export async function runCli(argv = [], io = {}) {
  const stdoutStream = io.stdout ?? process.stdout;
  const stderrStream = io.stderr ?? process.stderr;
  const stdinStream = normalizeStdinStream(io.stdin);
  const cwd = io.cwd ? path.resolve(io.cwd) : process.cwd();
  const runtime = io.runtime ?? createSessionRuntime();

  let capturedStdout = '';
  let capturedStderr = '';

  const writeOut = (text) => {
    const str = String(text);
    capturedStdout += str;
    if (stdoutStream && typeof stdoutStream.write === 'function') {
      stdoutStream.write(str);
    }
  };

  const writeOutLine = (text = '') => {
    writeOut(`${text}\n`);
  };

  const writeErr = (text) => {
    const str = String(text);
    capturedStderr += str;
    if (stderrStream && typeof stderrStream.write === 'function') {
      stderrStream.write(str);
    }
  };

  const writeErrLine = (text = '') => {
    writeErr(`${text}\n`);
  };

  const args = parseCliArgs(argv);

  const hasInvalidTheme =
    !args.help && !args.list && !VALID_THEME_SET.has(args.theme);
  const hasInvalidMotif =
    !args.help &&
    !args.list &&
    args.motif !== undefined &&
    args.motif !== 'auto' &&
    !VALID_MOTIF_SET.has(args.motif);
  const hasEmptyWord =
    !args.help &&
    !args.list &&
    args.wordProvided &&
    (!args.word || !args.word.trim());
  const hasCliError =
    args.errors.length > 0 ||
    hasInvalidTheme ||
    hasInvalidMotif ||
    hasEmptyWord;

  // 严格遵守运行规则 1：启动时运行 (start) 函数
  const suppressGreeting = args.json || args.quiet || hasCliError;
  const startup = runtime.start(
    suppressGreeting
      ? {}
      : {
          onPrint: (msg) => writeOutLine(msg),
        }
  );
  const greeting = startup.greeting;

  const makeReturn = (exitCode, mode, result = null, results = [], outPath = null) => ({
    exitCode,
    greeting,
    mode,
    result,
    results,
    outPath,
    stdout: capturedStdout,
    stderr: capturedStderr,
    runtime,
  });

  // 校验 CLI 解析错误
  if (args.errors.length > 0) {
    for (const err of args.errors) {
      writeErrLine(`参数错误：${err}`);
    }
    return makeReturn(1, 'error');
  }

  // 帮助模式
  if (args.help) {
    writeOutLine(formatHelpText());
    return makeReturn(0, 'help');
  }

  // 清单模式
  if (args.list) {
    if (args.json) {
      const listPayload = {
        greeting,
        words: listCuratedWords(),
        themes: listThemes().map((t) => ({
          id: t.id,
          name: t.name,
          description: t.description,
        })),
        motifs: LINE_ART_MOTIFS.map((m) => ({
          id: m.id,
          label: m.label,
          description: m.description,
        })),
      };
      writeOutLine(JSON.stringify(listPayload, null, 2));
    } else {
      writeOutLine(formatListText());
    }
    return makeReturn(0, 'list');
  }

  // 校验 --theme 与 --motif 合法性
  if (!VALID_THEME_SET.has(args.theme)) {
    writeErrLine(
      `无效主题 "${args.theme}"。可选主题：${VALID_THEME_IDS.join(', ')}。`
    );
    return makeReturn(1, 'error');
  }

  if (
    args.motif !== undefined &&
    args.motif !== 'auto' &&
    !VALID_MOTIF_SET.has(args.motif)
  ) {
    writeErrLine(
      `无效线条图母题 "${args.motif}"。可选母题：${VALID_MOTIFS.join(', ')}。`
    );
    return makeReturn(1, 'error');
  }

  if (args.wordProvided && (!args.word || !args.word.trim())) {
    writeErrLine('词汇不能为空，请输入一个有效的汉语词汇。');
    return makeReturn(1, 'error');
  }

  // 单次模式（One-Shot Mode）
  if (args.word !== null && args.word.trim().length > 0) {
    try {
      const result = await generateCardForTerm(args.word.trim(), {
        runtime,
        theme: args.theme,
        seed: args.seed,
        motif: args.motif,
        llm: args.llm,
        fetchImpl: io.fetchImpl,
        llmConfig: io.llm,
      });

      let savedPath = null;
      if (args.out) {
        savedPath = writeSvgToDisk(args.out, result.svg, cwd);
      }

      if (args.json) {
        writeOutLine(
          JSON.stringify(buildJsonPayload(greeting, result, savedPath), null, 2)
        );
      } else if (args.printSvg) {
        if (args.validate) {
          writeOutLine(formatValidationSummary(result.validation));
        }
        writeOutLine(result.svg);
      } else {
        writeOutLine(
          formatCardOutput(result, {
            validate: args.validate,
            savedPath,
          })
        );
      }

      return makeReturn(0, 'one-shot', result, [result], savedPath);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      writeErrLine(`生成失败：${message}`);
      return makeReturn(1, 'error');
    }
  }

  // 交互式 REPL 模式（Interactive Mode）
  let currentTheme = args.theme;
  let currentSeed = args.seed;
  let currentMotif = args.motif;
  let lastResult = null;
  let lastSavedPath = null;
  const results = [];

  const isTty = Boolean(stdinStream?.isTTY && stdoutStream?.isTTY);

  if (!args.quiet && !args.json) {
    const activeTheme = getTheme(currentTheme);
    writeOutLine(
      `（交互模式 · 主题：${activeTheme.id} | 输入词汇生成卡片，:help 查看命令，:quit 退出）`
    );
  }

  const rl = readline.createInterface({
    input: stdinStream,
    output: isTty ? stdoutStream : undefined,
    terminal: isTty,
  });

  const showPrompt = () => {
    if (isTty && !args.json) {
      writeOut('新解> ');
    }
  };

  try {
    showPrompt();
    for await (const rawLine of rl) {
      const line = String(rawLine ?? '').trim();
      if (!line) {
        showPrompt();
        continue;
      }

      const lower = line.toLowerCase();

      // 退出命令
      if (
        lower === ':quit' ||
        lower === ':exit' ||
        lower === ':q' ||
        lower === 'exit' ||
        lower === 'quit' ||
        lower === 'q'
      ) {
        if (!args.quiet && !args.json) {
          writeOutLine('下课。记住，别被下一个新词忽悠了。');
        }
        break;
      }

      // 内置冒号命令
      if (line.startsWith(':')) {
        const cmdMatch = line.match(/^(\S+)(?:\s+([\s\S]*))?$/);
        const cmd = (cmdMatch ? cmdMatch[1] : line).toLowerCase();
        const arg = cmdMatch && cmdMatch[2] ? cmdMatch[2].trim() : '';

        if (cmd === ':help' || cmd === ':h') {
          writeOutLine(formatReplHelpText());
        } else if (cmd === ':list') {
          writeOutLine(formatListText());
        } else if (cmd === ':theme') {
          if (!arg) {
            const t = getTheme(currentTheme);
            writeOutLine(
              `当前主题：${t.id}（${t.name}）| 可选：${VALID_THEME_IDS.join(', ')}`
            );
          } else {
            const candidate = arg.toLowerCase();
            if (!VALID_THEME_SET.has(candidate)) {
              writeErrLine(
                `无效主题 "${arg}"。可选主题：${VALID_THEME_IDS.join(', ')}。`
              );
            } else {
              currentTheme = candidate;
              const t = getTheme(currentTheme);
              writeOutLine(`已切换主题：${t.id}（${t.name}）`);
            }
          }
        } else if (cmd === ':save') {
          if (!lastResult) {
            writeErrLine('尚未生成任何卡片，请先输入一个词汇。');
          } else {
            const targetPath =
              arg || path.join('output', `${sanitizeFilename(lastResult.word)}.svg`);
            try {
              lastSavedPath = writeSvgToDisk(targetPath, lastResult.svg, cwd);
              writeOutLine(`已保存 SVG 卡片至：${lastSavedPath}`);
            } catch (err) {
              writeErrLine(
                `保存失败：${err instanceof Error ? err.message : String(err)}`
              );
            }
          }
        } else if (cmd === ':motif') {
          if (!arg) {
            writeOutLine(
              `当前母题覆盖：${currentMotif ?? 'auto'} | 可选：auto, ${VALID_MOTIFS.join(', ')}`
            );
          } else {
            const candidate = arg.toLowerCase();
            if (candidate === 'auto' || candidate === 'clear' || candidate === 'reset') {
              currentMotif = undefined;
              writeOutLine('已重置母题覆盖为自动推断（auto）。');
            } else if (!VALID_MOTIF_SET.has(candidate)) {
              writeErrLine(
                `无效线条图母题 "${arg}"。可选母题：${VALID_MOTIFS.join(', ')}。`
              );
            } else {
              currentMotif = candidate;
              writeOutLine(`已设定线条图母题：${currentMotif}`);
            }
          }
        } else if (cmd === ':seed') {
          if (!arg) {
            writeOutLine(`当前随机几何种子：${currentSeed ?? '（随词汇自动生成）'}`);
          } else if (arg.toLowerCase() === 'clear' || arg.toLowerCase() === 'reset') {
            currentSeed = undefined;
            writeOutLine('已重置随机几何种子为随词汇自动生成。');
          } else {
            currentSeed = arg;
            writeOutLine(`已设定随机几何种子：${currentSeed}`);
          }
        } else if (cmd === ':validate') {
          if (!lastResult) {
            writeErrLine('尚未生成任何卡片，请先输入一个词汇。');
          } else {
            writeOutLine(formatValidationSummary(lastResult.validation));
          }
        } else {
          writeErrLine(`未知命令：${cmd}。输入 :help 查看支持的交互命令。`);
        }

        showPrompt();
        continue;
      }

      // 常规词汇解释与 SVG 卡片生成
      try {
        const result = await generateCardForTerm(line, {
          runtime,
          theme: currentTheme,
          seed: currentSeed,
          motif: currentMotif,
          llm: args.llm,
          fetchImpl: io.fetchImpl,
          llmConfig: io.llm,
        });

        const defaultOutPath = path.join(
          'output',
          `${sanitizeFilename(result.word)}.svg`
        );
        const savedPath = writeSvgToDisk(defaultOutPath, result.svg, cwd);

        lastResult = result;
        lastSavedPath = savedPath;
        results.push(result);

        if (args.json) {
          writeOutLine(
            JSON.stringify(buildJsonPayload(greeting, result, savedPath))
          );
        } else {
          writeOutLine(
            formatCardOutput(result, {
              validate: args.validate,
              savedPath,
            })
          );
          if (args.printSvg) {
            writeOutLine(result.svg);
          }
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        writeErrLine(`生成失败：${message}`);
      }

      showPrompt();
    }
  } finally {
    rl.close();
  }

  return makeReturn(0, 'repl', lastResult, results, lastSavedPath);
}

/**
 * 判断当前模块是否为直接通过 Node 执行的入口脚本（避免测试导入时自动运行 main）
 *
 * @param {string} [metaUrl]
 * @param {string} [entryArg]
 * @returns {boolean}
 */
export function isMainModule(
  metaUrl = import.meta.url,
  entryArg = process.argv[1]
) {
  if (!entryArg) {
    return false;
  }
  const resolveReal = (target) => {
    const resolved = path.resolve(target);
    try {
      return fs.realpathSync(resolved);
    } catch {
      return resolved;
    }
  };
  const modulePath = resolveReal(fileURLToPath(metaUrl));
  const invokedPath = resolveReal(entryArg);
  if (process.platform === 'win32') {
    return modulePath.toLowerCase() === invokedPath.toLowerCase();
  }
  return modulePath === invokedPath;
}

async function main() {
  try {
    const outcome = await runCli(process.argv.slice(2));
    if (outcome.exitCode !== 0) {
      process.exitCode = outcome.exitCode;
    }
  } catch (error) {
    const message = error instanceof Error ? error.stack || error.message : String(error);
    process.stderr.write(`CLI 发生未预期错误：${message}\n`);
    process.exitCode = 1;
  }
}

if (isMainModule()) {
  main();
}
