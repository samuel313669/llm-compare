#!/usr/bin/env node
/**
 * Kinematics Lab 单文件构建脚本
 * 将 src/template.html + src/styles.css + src/js/*.js 拼装为项目根目录下的 kinematics-lab.html。
 * 用法：node tools/build.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const templatePath = path.join(root, 'src', 'template.html');
const cssPath = path.join(root, 'src', 'styles.css');
const jsDir = path.join(root, 'src', 'js');
const outPath = path.join(root, 'kinematics-lab.html');

const template = fs.readFileSync(templatePath, 'utf8');
const css = fs.readFileSync(cssPath, 'utf8');
const files = fs.existsSync(jsDir)
  ? fs.readdirSync(jsDir).filter((f) => f.endsWith('.js')).sort()
  : [];

if (files.length === 0) {
  console.error('[build] no module files found in src/js');
  process.exit(1);
}

const js = files
  .map((file) => {
    const code = fs.readFileSync(path.join(jsDir, file), 'utf8').replace(/\r\n/g, '\n').trimEnd();
    return `\n/* ==================== ${file} ==================== */\n${code}`;
  })
  .join('\n');

let html = template.replace('/*__STYLES__*/', () => css).replace('/*__MODULES__*/', () => js);

const leftover = html.match(/\/\*__[A-Z_]+__\*\//);
if (leftover) {
  console.error(`[build] unresolved placeholder token: ${leftover[0]}`);
  process.exit(1);
}

for (const token of [/\bTODO\b/, /\bFIXME\b/, /\bTBD\b/]) {
  if (token.test(html)) {
    console.error(`[build] forbidden placeholder token found in output: ${token}`);
    process.exit(1);
  }
}

fs.writeFileSync(outPath, html, 'utf8');
const bytes = Buffer.byteLength(html, 'utf8');
console.log(
  JSON.stringify({
    ok: true,
    out: 'kinematics-lab.html',
    modules: files,
    bytes,
    kb: Math.round(bytes / 102.4) / 10,
    lines: html.split('\n').length,
  })
);