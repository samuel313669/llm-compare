#!/usr/bin/env node
/**
 * 构建脚本：把 src/ 下的模板、样式、引擎、关卡、布局与交互脚本内联，
 * 在项目根目录生成完全自包含的单文件 HTML（零外部依赖）。
 *
 * 用法：node scripts/build.mjs
 */
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const SRC = join(ROOT, 'src');
const OUT = join(ROOT, 'gitgraph-playground.html');

const read = (name) => readFileSync(join(SRC, name), 'utf8');

const template = read('index.template.html');
const css = read('styles.css');
const scripts = ['engine.js', 'levels.js', 'layout.js', 'app.js']
  .map((name) => `/* ===== src/${name} ===== */\n${read(name)}`)
  .join('\n\n');

// 防止内联脚本中出现字面量 </script> 提前闭合标签
const safeScripts = scripts.replace(/<\/script/gi, '<\\/script');
const safeCss = css.replace(/<\/style/gi, '<\\/style');

if (!template.includes('/*__INLINE_CSS__*/')) throw new Error('模板缺少 /*__INLINE_CSS__*/ 占位符');
if (!template.includes('/*__INLINE_JS__*/')) throw new Error('模板缺少 /*__INLINE_JS__*/ 占位符');

let html = template
  .replace('/*__INLINE_CSS__*/', () => safeCss)
  .replace('/*__INLINE_JS__*/', () => safeScripts);

const stamp = new Date().toISOString();
html = html.replace('__BUILD_STAMP__', stamp);

writeFileSync(OUT, html, 'utf8');

const kb = (statSync(OUT).size / 1024).toFixed(1);
console.log(`✓ 已生成 ${OUT}`);
console.log(`  大小：${kb} KB（CSS ${(safeCss.length / 1024).toFixed(1)} KB，JS ${(safeScripts.length / 1024).toFixed(1)} KB）`);
console.log(`  时间：${stamp}`);