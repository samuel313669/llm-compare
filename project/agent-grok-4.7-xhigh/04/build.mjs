import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

export const MODULE_ORDER = [
  'core/constants.js',
  'core/geometry.js',
  'core/time.js',
  'core/gears.js',
  'core/tourbillon.js',
  'ui/themes.js',
  'render/markup.js',
  'ui/app.js',
];

function stripModuleSyntax(source) {
  return String(source)
    .replace(/\r\n/g, '\n')
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^export\s+\{[\s\S]*?\};?\s*$/gm, '')
    .replace(/^export\s+/gm, '');
}

export function bundleJs() {
  const parts = MODULE_ORDER.map((id) => {
    const source = readFileSync(path.join(ROOT, 'src', id), 'utf8');
    return `/* ${id} */\n${stripModuleSyntax(source).trim()}\n`;
  });
  return `(function () {\n'use strict';\n${parts.join('\n')}\n})();\n`;
}

export function build() {
  const css = readFileSync(path.join(ROOT, 'src', 'styles.css'), 'utf8').replace(/\r\n/g, '\n');
  const js = bundleJs();
  const html = readFileSync(path.join(ROOT, 'src', 'index.template.html'), 'utf8')
    .replace(/\r\n/g, '\n')
    .replace('/* INJECT_CSS */', css.trim())
    .replace('/* INJECT_JS */', js.trim());
  const out = path.join(ROOT, 'index.html');
  writeFileSync(out, html);
  return { out, bytes: Buffer.byteLength(html), lines: html.split('\n').length };
}

if (process.argv[1] && path.normalize(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = build();
  console.log(`built ${result.out} (${result.bytes} bytes, ${result.lines} lines)`);
}
