#!/usr/bin/env node
/**
 * CHIP-8 Forge build script.
 * Inlines styles.css, core.js, programs.js and app.js into template.html and
 * writes a single, fully self-contained HTML file at the project root.
 */
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(scriptDir, '..');
const srcDir = join(root, 'src');
const outPath = join(root, 'CHIP-8 Forge.html');

const read = (name) => readFileSync(join(srcDir, name), 'utf8');

const template = read('template.html');
const styles = read('styles.css');
const core = read('core.js');
const programs = read('programs.js');
const app = read('app.js');

const placeholders = [
  ['/*__STYLES__*/', styles, 'style', /<\/style/i],
  ['/*__CORE__*/', core, 'script', /<\/script/i],
  ['/*__PROGRAMS__*/', programs, 'script', /<\/script/i],
  ['/*__APP__*/', app, 'script', /<\/script/i]
];

let output = template;
for (const [placeholder, content, context, forbidden] of placeholders) {
  if (!output.includes(placeholder)) {
    throw new Error(`模板缺少占位符：${placeholder}`);
  }
  if (forbidden.test(content)) {
    throw new Error(`内联 ${context} 内容包含非法的闭合标签字面量（${forbidden}）`);
  }
  output = output.replace(placeholder, () => content);
}

if (/\/\*__(?:STYLES|CORE|PROGRAMS|APP)__\*\//.test(output)) {
  throw new Error('构建结果中仍残留模板占位符');
}

const externalPatterns = [
  /<script[^>]+\bsrc\s*=/i,
  /<link[^>]+\bhref\s*=/i,
  /@import\s+/i,
  /url\(\s*['"]?https?:/i,
  /https?:\/\//i,
  /data:image\//i
];
for (const pattern of externalPatterns) {
  if (pattern.test(output)) {
    throw new Error(`静态审计失败：构建结果匹配到外部资源或内嵌图片模式 ${pattern}`);
  }
}

const todoPattern = /\b(?:TODO|FIXME|PLACEHOLDER|TBD)\b|待实现|待补充|占位符/;
if (todoPattern.test(output)) {
  throw new Error('静态审计失败：构建结果包含 TODO / 占位符文字');
}

writeFileSync(outPath, output, 'utf8');
const sizeKb = (statSync(outPath).size / 1024).toFixed(1);
console.log(`[build] 已生成单文件：${outPath}`);
console.log(`[build] 大小：${sizeKb} KB（CSS ${styles.length} 字符 / JS ${(core.length + programs.length + app.length).toLocaleString('en-US')} 字符）`);
console.log('[build] 静态审计通过：无外部资源、无内嵌图片、无占位符。');