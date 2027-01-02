/**
 * LLM 语义阐释适配器（Module 3B）
 * 严格嵌入 docs/plan.md 原版 Lisp System Prompt（李继刚《汉语新解》v0.3），
 * 支持 OpenAI 兼容接口与 Anthropic Messages 接口，零外部依赖，可注入 fetchImpl 进行确定性测试，
 * 并在未配置 API Key 或远端调用异常时按需优雅回退至本地解释引擎。
 */

import { PLAN_SPEC, RAW_PLAN_LISP } from './spec.js';
import { VALID_MOTIFS } from './lexicon.js';
import { inferMotifFromText } from './lineArt.js';
import {
  classifyTermDomain,
  interpretTerm,
  translateTerm,
} from './interpreter.js';

const VALID_MOTIF_SET = new Set(VALID_MOTIFS);

const DEFAULT_TIMEOUT_MS = 25000;
const DEFAULT_TEMPERATURE = 0.7;
const DEFAULT_MAX_TOKENS = 512;

const PROVIDER_DEFAULTS = Object.freeze({
  openai: Object.freeze({
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  }),
  anthropic: Object.freeze({
    baseUrl: 'https://api.anthropic.com/v1',
    model: 'claude-sonnet-4-20250514',
  }),
});

function readEnv(key) {
  if (typeof process !== 'undefined' && process && process.env) {
    const raw = process.env[key];
    return typeof raw === 'string' && raw.trim() ? raw.trim() : '';
  }
  return '';
}

function cleanString(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.replace(/\r\n?/g, '\n').replace(/\s+/g, ' ').trim();
}

function stripTrailingSlashes(url) {
  return String(url ?? '').trim().replace(/\/+$/, '');
}

function resolveEndpoint(provider, baseUrl) {
  const cleanBase = stripTrailingSlashes(baseUrl);
  if (provider === 'anthropic') {
    return cleanBase.endsWith('/messages') ? cleanBase : `${cleanBase}/messages`;
  }
  return cleanBase.endsWith('/chat/completions')
    ? cleanBase
    : `${cleanBase}/chat/completions`;
}

/**
 * 构建完整的 LLM System Prompt：
 * 1. 逐字保留 docs/plan.md 中的完整 Lisp 设定（RAW_PLAN_LISP）
 * 2. 追加结构化 JSON 输出契约，用于直接驱动本地 SVG 卡片渲染引擎
 * @returns {string}
 */
export function buildLlmSystemPrompt() {
  const motifList = VALID_MOTIFS.map((id) => `"${id}"`).join(', ');
  const stages = PLAN_SPEC.pipeline.join(' -> ');

  return [
    RAW_PLAN_LISP,
    '',
    '---',
    '【结构化输出协议（Structured JSON Output Contract）】',
    `请严格以「${PLAN_SPEC.persona.name}」人设（风格：${PLAN_SPEC.persona.styles.join(' / ')}）执行思维链「${stages}」，并将最终结果严格输出为单个合法 JSON 对象（不要输出任何 Markdown 之外的解释或前缀）：`,
    '{',
    '  "word": "原始输入的汉语词汇",',
    '  "english": "简洁传神的英文对应词（1-4词）",',
    '  "japanese": "简洁自然的日语对应词",',
    '  "explanation": "一针见血、辛辣隐喻、精练克制的汉语新解（建议 16-55 字）",',
    '  "critiqueCore": "提炼出的批判内核短语（8-18 字，供线条图隐喻化）",',
    `  "motif": "必须从以下合法母题中精准选择一项：[${motifList}]",`,
    '  "summary": "呼应线条图与解释的极简总结（6-14 字）"',
    '}',
    '要求：',
    '1. 仅返回合法 JSON 对象，字段名必须严格一致。',
    '2. motif 必须是上述列表中的有效字符串之一。',
    '3. explanation 与 summary 须凝练犀利、拒绝说教与套话。',
  ].join('\n');
}

function buildUserPrompt(word) {
  return [
    `(汉语新解 "${word}")`,
    `请按照 System Prompt 中的「${PLAN_SPEC.persona.name}」设定与结构化 JSON 输出协议，对词汇「${word}」返回单个合法 JSON 对象。`,
  ].join('\n');
}

/**
 * 在可能包含说明文字的文本中扫描所有花括号平衡的 JSON 对象候选片段
 * @param {string} text
 * @returns {string[]}
 */
function extractBalancedJsonObjects(text) {
  const candidates = [];
  const length = text.length;

  for (let start = 0; start < length; start += 1) {
    if (text[start] !== '{') continue;

    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = start; i < length; i += 1) {
      const ch = text[i];

      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          candidates.push(text.slice(start, i + 1));
          break;
        }
      }
    }
  }

  return candidates;
}

function tryParseJsonObject(candidate) {
  if (typeof candidate !== 'string' || !candidate.trim()) {
    return null;
  }
  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function deriveCritiqueCore(word, explanation) {
  const plain = explanation.replace(/[“”"'「」『』]/g, '').trim();
  const firstClause = plain.split(/[，,。！？!?;；：:]/).map((s) => s.trim()).find(Boolean) || plain;
  if (firstClause.length >= 6 && firstClause.length <= 18) {
    return firstClause;
  }
  if (firstClause.length > 18) {
    return firstClause.slice(0, 18);
  }
  return `对「${word}」的现实反讽与本质拆解`;
}

function deriveSummary(explanation, critiqueCore) {
  const clauses = explanation
    .split(/[。！？!?；;]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const candidate = clauses[clauses.length - 1] || critiqueCore;
  const trimmed = candidate.length > 14 ? candidate.slice(0, 14) : candidate;
  return /[。！？!?]$/.test(trimmed) ? trimmed : `${trimmed}。`;
}

/**
 * 鲁棒解析 LLM 返回的原始文本（支持纯 JSON、```json 代码块及夹杂自然语言前后缀的文本），
 * 校验并规范化全部卡片字段。
 * @param {string} rawText
 * @param {string} [fallbackWord]
 * @returns {{
 *   word: string,
 *   english: string,
 *   japanese: string,
 *   explanation: string,
 *   critiqueCore: string,
 *   motif: string,
 *   summary: string
 * }}
 */
export function parseLlmJsonResponse(rawText, fallbackWord = '') {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('LLM 响应为空，无法解析有效的 JSON 新解。');
  }

  const normalizedText = rawText.replace(/^\uFEFF/, '').trim();
  let parsed = tryParseJsonObject(normalizedText);

  if (!parsed) {
    const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
    let match;
    while ((match = fenceRegex.exec(normalizedText)) !== null) {
      const inner = match[1].trim();
      parsed = tryParseJsonObject(inner);
      if (parsed) break;
    }
  }

  if (!parsed) {
    const candidates = extractBalancedJsonObjects(normalizedText);
    for (const candidate of candidates) {
      parsed = tryParseJsonObject(candidate);
      if (parsed) break;
    }
  }

  if (!parsed) {
    throw new Error('无法从 LLM 响应中提取合法的 JSON 对象。');
  }

  const word = cleanString(parsed.word) || cleanString(fallbackWord);
  if (!word) {
    throw new Error('LLM JSON 响应缺少有效的词汇字段 (word)。');
  }

  const explanation = cleanString(parsed.explanation);
  if (!explanation) {
    throw new Error('LLM JSON 响应缺少有效的解释字段 (explanation)。');
  }

  const domain = classifyTermDomain(word);
  let fallbackTranslation = null;
  const getFallbackTranslation = () => {
    if (!fallbackTranslation) {
      fallbackTranslation = translateTerm(word, domain);
    }
    return fallbackTranslation;
  };

  const english = cleanString(parsed.english) || getFallbackTranslation().english;
  const japanese = cleanString(parsed.japanese) || getFallbackTranslation().japanese;
  const critiqueCore =
    cleanString(parsed.critiqueCore) || deriveCritiqueCore(word, explanation);
  const summary =
    cleanString(parsed.summary) || deriveSummary(explanation, critiqueCore);

  const rawMotif = cleanString(parsed.motif).toLowerCase();
  const motif = VALID_MOTIF_SET.has(rawMotif)
    ? rawMotif
    : inferMotifFromText(word, explanation, critiqueCore);

  return {
    word,
    english,
    japanese,
    explanation,
    critiqueCore,
    motif,
    summary,
  };
}

/**
 * 解析 LLM 配置：安全读取 process.env 默认值并与显式 overrides 合并。
 * 支持 provider: 'openai'（默认）与 'anthropic'。
 * @param {object} [overrides]
 */
export function resolveLlmConfig(overrides = {}) {
  const opts = overrides && typeof overrides === 'object' ? overrides : {};

  const rawProvider =
    opts.provider !== undefined
      ? cleanString(String(opts.provider ?? ''))
      : readEnv('LLM_PROVIDER');
  const provider = (rawProvider || 'openai').toLowerCase();

  const defaults = PROVIDER_DEFAULTS[provider] || PROVIDER_DEFAULTS.openai;

  const apiKey =
    opts.apiKey !== undefined
      ? cleanString(String(opts.apiKey ?? ''))
      : readEnv('LLM_API_KEY');

  const rawBaseUrl =
    opts.baseUrl !== undefined
      ? cleanString(String(opts.baseUrl ?? ''))
      : readEnv('LLM_BASE_URL');
  const baseUrl = stripTrailingSlashes(rawBaseUrl || defaults.baseUrl);

  const rawModel =
    opts.model !== undefined
      ? cleanString(String(opts.model ?? ''))
      : readEnv('LLM_MODEL');
  const model = rawModel || defaults.model;

  const parsedTimeout = Number(opts.timeoutMs);
  const timeoutMs =
    Number.isFinite(parsedTimeout) && parsedTimeout > 0
      ? parsedTimeout
      : DEFAULT_TIMEOUT_MS;

  const hasTemp =
    opts.temperature !== undefined &&
    opts.temperature !== null &&
    opts.temperature !== '';
  const parsedTemp = hasTemp ? Number(opts.temperature) : Number.NaN;
  const temperature = Number.isFinite(parsedTemp)
    ? parsedTemp
    : DEFAULT_TEMPERATURE;

  const parsedMaxTokens = Number(opts.maxTokens);
  const maxTokens =
    Number.isFinite(parsedMaxTokens) && parsedMaxTokens > 0
      ? parsedMaxTokens
      : DEFAULT_MAX_TOKENS;

  return {
    provider,
    apiKey,
    baseUrl,
    endpoint: resolveEndpoint(provider, baseUrl),
    model,
    timeoutMs,
    temperature,
    maxTokens,
  };
}

function extractConfigOverrides(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const nested =
    opts.llm && typeof opts.llm === 'object'
      ? opts.llm
      : opts.llmConfig && typeof opts.llmConfig === 'object'
        ? opts.llmConfig
        : {};

  const merged = { ...nested };
  const keys = [
    'provider',
    'apiKey',
    'baseUrl',
    'model',
    'timeoutMs',
    'temperature',
    'maxTokens',
  ];

  for (const key of keys) {
    if (opts[key] !== undefined) {
      merged[key] = opts[key];
    }
  }

  return merged;
}

function buildLlmPipelineTrace({ word, critiqueCore, explanation, motif, summary }) {
  const stylesLabel = PLAN_SPEC.persona.styles.join(' × ');

  const noteByStage = {
    抓住本质: `经由大模型剥离「${word}」的修辞包装，锁定批判内核：${critiqueCore}。`,
    辛辣讽刺: `遵循 ${stylesLabel} 风格视角，反讽「${word}」背后的现实反差。`,
    一针见血: `直指「${word}」在日常语境中最常被掩饰的代价与算盘。`,
    隐喻: `匹配视觉母题「${motif}」，凝练隐喻表达：「${explanation}」`,
    精练表达: `收束冗余修辞，定格极简总结：「${summary}」`,
  };

  return PLAN_SPEC.pipeline.map((stage) => ({
    stage,
    note: noteByStage[stage] ?? `围绕「${word}」完成「${stage}」加工。`,
  }));
}

async function fetchWithTimeout(fetchFn, url, init, timeoutMs) {
  const controller =
    typeof AbortController === 'function' ? new AbortController() : null;
  let timerId = null;

  const fetchPromise = Promise.resolve().then(() =>
    fetchFn(url, controller ? { ...init, signal: controller.signal } : init)
  );

  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      const timeoutError = new Error(`LLM API 请求超时（>${timeoutMs}ms）`);
      timeoutError.code = 'LLM_TIMEOUT';
      if (controller) {
        try {
          controller.abort(timeoutError);
        } catch {
          // 忽略部分运行时 AbortController.abort 传参限制
        }
      }
      reject(timeoutError);
    }, timeoutMs);
  });

  try {
    return await Promise.race([fetchPromise, timeoutPromise]);
  } finally {
    if (timerId !== null) {
      clearTimeout(timerId);
    }
    fetchPromise.catch(() => {});
  }
}

function buildProviderRequest(config, word) {
  const systemPrompt = buildLlmSystemPrompt();
  const userPrompt = buildUserPrompt(word);

  if (config.provider === 'anthropic') {
    return {
      url: config.endpoint,
      init: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': config.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: config.model,
          max_tokens: config.maxTokens,
          temperature: config.temperature,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        }),
      },
    };
  }

  if (config.provider === 'openai') {
    return {
      url: config.endpoint,
      init: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: config.model,
          temperature: config.temperature,
          max_tokens: config.maxTokens,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      },
    };
  }

  throw new Error(
    `不支持的 LLM provider："${config.provider}"，请使用 "openai" 或 "anthropic"。`
  );
}

function extractRawContentFromPayload(provider, payload) {
  if (!payload || typeof payload !== 'object') {
    return '';
  }

  if (provider === 'anthropic') {
    const content = payload.content;
    if (typeof content === 'string') {
      return content;
    }
    if (Array.isArray(content)) {
      const textParts = content
        .filter((block) => block && typeof block.text === 'string')
        .map((block) => block.text);
      if (textParts.length > 0) {
        return textParts.join('\n');
      }
    }
    return '';
  }

  const messageContent = payload?.choices?.[0]?.message?.content;
  if (typeof messageContent === 'string') {
    return messageContent;
  }
  if (Array.isArray(messageContent)) {
    return messageContent
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part.text === 'string') return part.text;
        return '';
      })
      .filter(Boolean)
      .join('\n');
  }
  return '';
}

function fallbackToLocalEngine(word, options, reason) {
  const localResult = interpretTerm(word, options);
  return {
    ...localResult,
    llmFallbackReason: reason,
  };
}

/**
 * 调用远端 LLM（OpenAI 兼容 / Anthropic）生成汉语新解结构化结果。
 * 默认在缺失 apiKey 或发生网络/API/解析错误时优雅回退至本地解释引擎（可通过 fallbackToLocal: false 关闭）。
 * @param {string} word
 * @param {object} [options]
 * @returns {Promise<object>}
 */
export async function interpretWithLlm(word, options = {}) {
  if (typeof word !== 'string') {
    throw new Error('用户输入必须为非空字符串，例如 "委婉"、"内卷" 或 "画饼"。');
  }

  const cleanWord = word.trim();
  if (!cleanWord) {
    throw new Error('用户输入不能为空白字符，请输入一个汉语词汇。');
  }

  const opts = options && typeof options === 'object' ? options : {};
  const fallbackToLocal = opts.fallbackToLocal !== false;
  const config = resolveLlmConfig(extractConfigOverrides(opts));

  if (!config.apiKey) {
    if (fallbackToLocal) {
      return fallbackToLocalEngine(cleanWord, opts, 'missing-api-key');
    }
    throw new Error(
      '缺少 LLM API Key（请设置环境变量 LLM_API_KEY 或传入 options.apiKey）。'
    );
  }

  try {
    const fetchFn = opts.fetchImpl || globalThis.fetch;
    if (typeof fetchFn !== 'function') {
      throw new Error('当前运行环境不支持 fetch，请传入 options.fetchImpl。');
    }

    const { url, init } = buildProviderRequest(config, cleanWord);
    const response = await fetchWithTimeout(fetchFn, url, init, config.timeoutMs);

    if (!response || typeof response !== 'object') {
      throw new Error('LLM API 返回了无效的响应对象。');
    }

    if (!response.ok) {
      let detail = '';
      if (typeof response.text === 'function') {
        detail = (await response.text().catch(() => '')).trim().slice(0, 240);
      }
      throw new Error(
        `LLM API 请求失败（HTTP ${response.status ?? 'UNKNOWN'}）${detail ? `：${detail}` : ''}`
      );
    }

    const payload = await response.json();
    const rawContent = extractRawContentFromPayload(config.provider, payload);
    if (!rawContent || !rawContent.trim()) {
      throw new Error('LLM API 响应中未找到有效文本内容。');
    }

    const parsed = parseLlmJsonResponse(rawContent, cleanWord);

    return {
      ...parsed,
      source: 'llm',
      pipelineTrace: buildLlmPipelineTrace(parsed),
      persona: PLAN_SPEC.persona.name,
      llmMeta: {
        provider: config.provider,
        model: config.model,
      },
    };
  } catch (error) {
    if (fallbackToLocal) {
      const reason =
        error instanceof Error && error.message ? error.message : String(error);
      return fallbackToLocalEngine(cleanWord, opts, reason);
    }
    throw error;
  }
}
