/**
 * 《汉语新解》SVG 卡片生成器 — HTTP 服务器与 REST API（Module 4B）
 * 零外部依赖（node:http / node:fs / node:path / node:url），
 * 严格遵循 docs/plan.md 运行规则并提供静态画廊工作台与 JSON API。
 */

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PLAN_SPEC,
  RAW_PLAN_LISP,
  LINE_ART_MOTIFS,
  createSessionRuntime,
  generateCard,
  renderSvgCard,
  listCuratedWords,
  listThemes,
} from './index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_PUBLIC_DIR = path.resolve(__dirname, '../public');
const DEFAULT_MAX_BODY_BYTES = 256 * 1024; // 256 KB
const HARD_ABORT_BODY_BYTES = 2 * 1024 * 1024; // 2 MB hard socket guard

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
});

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  if (res.headersSent || res.writableEnded) return;
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body, 'utf8'),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}

function sendMethodNotAllowed(res, allowedMethods) {
  const allow = Array.isArray(allowedMethods)
    ? allowedMethods.join(', ')
    : String(allowedMethods);
  sendJson(
    res,
    405,
    { error: `Method Not Allowed. Allowed: ${allow}` },
    { Allow: allow }
  );
}

function readJsonBody(req, maxBodyBytes = DEFAULT_MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    const fail = (statusCode, message) => {
      if (settled) return;
      settled = true;
      const err = new Error(message);
      err.statusCode = statusCode;
      reject(err);
    };

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > HARD_ABORT_BODY_BYTES) {
        fail(
          413,
          `请求体超过最大限制（${Math.round(maxBodyBytes / 1024)} KB）。`
        );
        req.destroy();
        return;
      }
      if (settled) return;
      if (totalBytes > maxBodyBytes) {
        fail(
          413,
          `请求体超过最大限制（${Math.round(maxBodyBytes / 1024)} KB）。`
        );
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;

      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        const err = new Error('请求体不能为空，请发送合法 JSON 对象。');
        err.statusCode = 400;
        reject(err);
        return;
      }

      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          const err = new Error('请求体必须为 JSON 对象。');
          err.statusCode = 400;
          reject(err);
          return;
        }
        resolve(parsed);
      } catch {
        const err = new Error('请求体 JSON 格式无效。');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', () => {
      fail(400, '读取请求体失败。');
    });
  });
}

function isPathInsideRoot(rootDir, targetPath) {
  const normalizedRoot = path.resolve(rootDir);
  const normalizedTarget = path.resolve(targetPath);
  const rel = path.relative(normalizedRoot, normalizedTarget);

  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    return false;
  }

  const rootPrefix = normalizedRoot.endsWith(path.sep)
    ? normalizedRoot
    : `${normalizedRoot}${path.sep}`;

  if (process.platform === 'win32') {
    return normalizedTarget.toLowerCase().startsWith(rootPrefix.toLowerCase());
  }
  return normalizedTarget.startsWith(rootPrefix);
}

async function serveStaticFile(req, res, rawPathname, publicRoot) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendMethodNotAllowed(res, ['GET', 'HEAD']);
    return;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(rawPathname);
  } catch {
    sendJson(res, 400, { error: 'URL 编码无效。' });
    return;
  }

  if (decodedPath.includes('\0')) {
    sendJson(res, 400, { error: '非法路径字符。' });
    return;
  }

  const segments = decodedPath.split(/[\\/]+/).filter(Boolean);
  if (segments.some((seg) => seg === '..')) {
    sendJson(res, 403, { error: '禁止访问公共目录之外的路径。' });
    return;
  }

  const relativePath =
    decodedPath === '/' || decodedPath === ''
      ? 'index.html'
      : decodedPath.replace(/^\/+/, '');

  const candidatePath = path.resolve(publicRoot, relativePath);
  if (!isPathInsideRoot(publicRoot, candidatePath)) {
    sendJson(res, 403, { error: '禁止访问公共目录之外的路径。' });
    return;
  }

  let stat;
  try {
    stat = await fs.stat(candidatePath);
  } catch {
    sendJson(res, 404, { error: 'Not Found' });
    return;
  }

  if (!stat.isFile()) {
    sendJson(res, 404, { error: 'Not Found' });
    return;
  }

  const ext = path.extname(candidatePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  try {
    const content = await fs.readFile(candidatePath);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': content.length,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    res.end(content);
  } catch {
    sendJson(res, 500, { error: '读取静态资源失败。' });
  }
}

function normalizeApiPath(pathname) {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.replace(/\/+$/, '');
  }
  return pathname;
}

function buildEffectiveOverrides(motif, overrides) {
  const hasOverridesObj =
    overrides && typeof overrides === 'object' && !Array.isArray(overrides);
  const cleanMotif =
    typeof motif === 'string' &&
    motif.trim().length > 0 &&
    motif.trim().toLowerCase() !== 'auto'
      ? motif.trim()
      : null;

  if (!hasOverridesObj && !cleanMotif) {
    return undefined;
  }

  const merged = hasOverridesObj ? { ...overrides } : {};
  if (cleanMotif && !merged.motif) {
    merged.motif = cleanMotif;
  }
  return merged;
}

/**
 * 创建《汉语新解》HTTP 服务实例
 *
 * @param {object} [options]
 * @param {string} [options.publicDir] 静态资源目录（默认 public/）
 * @param {number} [options.maxBodyBytes] 最大 JSON 请求体字节数（默认 256 KB）
 * @param {object} [options.runtime] 可选自定义会话运行时
 * @param {Function} [options.fetchImpl] 可选自定义 fetch 实现（用于 LLM 测试）
 * @returns {http.Server}
 */
export function createAppServer(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const publicRoot = path.resolve(opts.publicDir || DEFAULT_PUBLIC_DIR);
  const maxBodyBytes =
    Number.isFinite(Number(opts.maxBodyBytes)) && Number(opts.maxBodyBytes) > 0
      ? Number(opts.maxBodyBytes)
      : DEFAULT_MAX_BODY_BYTES;

  const sessionRuntime = opts.runtime || createSessionRuntime();
  // 运行规则 1：启动时必须运行 (start) 函数
  sessionRuntime.start();

  const server = http.createServer(async (req, res) => {
    try {
      const rawUrl = req.url || '/';
      const rawPathOnly = rawUrl.split('?')[0] || '/';

      let parsedUrl;
      try {
        parsedUrl = new URL(rawUrl, 'http://127.0.0.1');
      } catch {
        sendJson(res, 400, { error: '请求 URL 格式无效。' });
        return;
      }

      const apiPath = normalizeApiPath(parsedUrl.pathname);

      // 1. GET /api/health
      if (apiPath === '/api/health') {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          sendMethodNotAllowed(res, ['GET', 'HEAD']);
          return;
        }
        const healthPayload = {
          ok: true,
          service: 'hanyu-xinjie-svg-card',
          version: PLAN_SPEC.meta.version,
        };
        if (req.method === 'HEAD') {
          const bodyLen = Buffer.byteLength(JSON.stringify(healthPayload), 'utf8');
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Length': bodyLen,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          });
          res.end();
          return;
        }
        sendJson(res, 200, healthPayload);
        return;
      }

      // 2. GET /api/start
      if (apiPath === '/api/start') {
        if (req.method !== 'GET') {
          sendMethodNotAllowed(res, ['GET']);
          return;
        }
        const bootPayload = sessionRuntime.start();
        sendJson(res, 200, {
          ...bootPayload,
          spec: PLAN_SPEC,
          rawPlanLisp: RAW_PLAN_LISP,
          curatedWords: listCuratedWords(),
          themes: listThemes(),
          motifs: LINE_ART_MOTIFS,
        });
        return;
      }

      // 3. POST /api/interpret
      if (apiPath === '/api/interpret') {
        if (req.method !== 'POST') {
          sendMethodNotAllowed(res, ['POST']);
          return;
        }

        let body;
        try {
          body = await readJsonBody(req, maxBodyBytes);
        } catch (err) {
          const status = err?.statusCode || 400;
          const headers = status === 413 ? { Connection: 'close' } : {};
          sendJson(res, status, { error: err?.message || '无效请求体。' }, headers);
          return;
        }

        const {
          word,
          theme,
          seed,
          motif,
          useLlm,
          llm,
          forceDynamic,
          overrides,
        } = body;

        if (typeof word !== 'string' || !word.trim()) {
          sendJson(res, 400, { error: '请提供非空的汉语词汇（word）。' });
          return;
        }

        const effectiveOverrides = buildEffectiveOverrides(motif, overrides);
        const result = await generateCard(word.trim(), {
          runtime: sessionRuntime,
          autoStart: true,
          theme,
          seed,
          motif,
          useLlm: Boolean(useLlm),
          llm: llm && typeof llm === 'object' ? llm : undefined,
          forceDynamic: Boolean(forceDynamic),
          overrides: effectiveOverrides,
          ...(typeof opts.fetchImpl === 'function'
            ? { fetchImpl: opts.fetchImpl }
            : {}),
        });

        sendJson(res, 200, {
          word: result.word,
          english: result.english,
          japanese: result.japanese,
          explanation: result.explanation,
          critiqueCore: result.critiqueCore,
          motif: result.lineArt?.motifId || result.motif,
          summary: result.summary,
          source: result.source,
          llmFallbackReason: result.llmFallbackReason ?? null,
          pipelineTrace: result.pipelineTrace,
          persona: result.persona,
          theme: result.theme,
          seed: result.geometry.seed,
          lineArt: result.lineArt
            ? {
                motifId: result.lineArt.motifId,
                label: result.lineArt.label,
              }
            : null,
          svg: result.svg,
          validation: result.validation,
          layout: result.layout,
        });
        return;
      }

      // 4. POST /api/render
      if (apiPath === '/api/render') {
        if (req.method !== 'POST') {
          sendMethodNotAllowed(res, ['POST']);
          return;
        }

        let body;
        try {
          body = await readJsonBody(req, maxBodyBytes);
        } catch (err) {
          const status = err?.statusCode || 400;
          const headers = status === 413 ? { Connection: 'close' } : {};
          sendJson(res, status, { error: err?.message || '无效请求体。' }, headers);
          return;
        }

        const {
          word,
          english,
          japanese,
          explanation,
          critiqueCore,
          motif,
          summary,
          theme,
          seed,
          title,
        } = body;

        if (typeof word !== 'string' || !word.trim()) {
          sendJson(res, 400, { error: '请提供非空的词汇字段（word）。' });
          return;
        }
        if (typeof explanation !== 'string' || !explanation.trim()) {
          sendJson(res, 400, { error: '请提供非空的解释字段（explanation）。' });
          return;
        }

        const cardData = {
          word: word.trim(),
          english: typeof english === 'string' ? english.trim() : '',
          japanese: typeof japanese === 'string' ? japanese.trim() : '',
          explanation: explanation.trim(),
          critiqueCore: typeof critiqueCore === 'string' ? critiqueCore.trim() : '',
          motif: typeof motif === 'string' ? motif.trim() : '',
          summary: typeof summary === 'string' ? summary.trim() : '',
        };

        const rendered = renderSvgCard(cardData, { theme, seed, title });

        sendJson(res, 200, {
          svg: rendered.svg,
          theme: rendered.theme,
          seed: rendered.geometry.seed,
          lineArt: {
            motifId: rendered.lineArt.motifId,
            label: rendered.lineArt.label,
          },
          validation: rendered.validation,
          layout: rendered.layout,
        });
        return;
      }

      // 未知 /api/* 端点
      if (apiPath === '/api' || apiPath.startsWith('/api/')) {
        sendJson(res, 404, { error: `API 端点不存在：${apiPath}` });
        return;
      }

      // 静态资源服务（含严格路径穿越防护）
      await serveStaticFile(req, res, rawPathOnly, publicRoot);
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : '服务器内部错误。';
      sendJson(res, 500, { error: message });
    }
  });

  server.sessionRuntime = sessionRuntime;
  return server;
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    const currentFile = path.resolve(fileURLToPath(import.meta.url));
    const invokedFile = path.resolve(process.argv[1]);
    if (process.platform === 'win32') {
      return currentFile.toLowerCase() === invokedFile.toLowerCase();
    }
    return currentFile === invokedFile;
  } catch {
    return false;
  }
}

if (isMainModule()) {
  const port = Number(process.env.PORT) || 3456;
  const host = '127.0.0.1';
  const server = createAppServer();
  const boot = server.sessionRuntime.start();

  server.listen(port, host, () => {
    const address = server.address();
    const listeningPort =
      address && typeof address === 'object' ? address.port : port;
    console.log(boot.greeting);
    console.log(
      `《汉语新解》Web Studio 已启动：http://${host}:${listeningPort}`
    );
  });
}
