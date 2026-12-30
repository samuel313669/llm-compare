#!/usr/bin/env node
/* ==========================================================================
 * 国粹弈林 · 单文件构建脚本
 * 将 src/template.html 中的占位符替换为内联 CSS 与按依赖顺序拼接的 JS，
 * 产出完全自包含的根目录 index.html（无任何外部资源引用）。
 * ========================================================================== */
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const SRC = resolve(ROOT, 'src');

const JS_ORDER = ['engine.js', 'notation.js', 'game.js', 'ai.js', 'ui.js'];

function read(rel) {
  return readFileSync(resolve(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
}

const template = read('src/template.html');
const css = read('src/styles.css');

const scriptParts = JS_ORDER.map((name) => {
  const code = read('src/' + name);
  if (/<\/script/i.test(code)) {
    throw new Error('内联脚本 ' + name + ' 中包含 </script 序列，无法安全内联');
  }
  const banner = '/* ===== ' + name + ' ===== */';
  return banner + '\n' + code;
});

const scripts = [
  '/* 国粹弈林 · 单文件构建产物（由 scripts/build.mjs 生成，请修改 src/ 后重新构建） */',
  '(function () {',
  "'use strict';",
  'window.__XQ_BUILD__ = { time: ' + JSON.stringify(new Date().toISOString()) + ', version: "1.0.0" };',
  '})();',
  ...scriptParts
].join('\n');

if (!template.includes('/*__STYLES__*/') || !template.includes('/*__SCRIPTS__*/')) {
  throw new Error('模板缺少占位符 /*__STYLES__*/ 或 /*__SCRIPTS__*/');
}

const html = template
  .replace('/*__STYLES__*/', () => css)
  .replace('/*__SCRIPTS__*/', () => scripts);

const outPath = resolve(ROOT, 'index.html');
writeFileSync(outPath, html, 'utf8');
const kb = (statSync(outPath).size / 1024).toFixed(1);
console.log('构建完成：' + outPath);
console.log('文件大小：' + kb + ' KB（CSS ' + (css.length / 1024).toFixed(1) + ' KB，JS ' + (scripts.length / 1024).toFixed(1) + ' KB）');