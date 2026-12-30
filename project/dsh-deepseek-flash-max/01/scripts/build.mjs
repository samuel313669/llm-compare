#!/usr/bin/env node
// Assemble the standalone single-file index.html from src/.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFile(path.join(ROOT, rel), 'utf8');

const PART_NAMES = ['backdrop', 'legs-far', 'bike', 'pelican', 'legs-near'];

let template;
let styles;
let app;
let parts;
try {
  [template, styles, app, ...parts] = await Promise.all([
    read('src/index.template.html'),
    read('src/styles.css'),
    read('src/app.js'),
    ...PART_NAMES.map((name) => read(`src/parts/${name}.svg`)),
  ]);
} catch (err) {
  console.error(`[build] failed to read source file: ${err.message}`);
  process.exit(1);
}

if (/<\/script/i.test(app)) {
  console.error('[build] src/app.js must not contain a closing script tag');
  process.exit(1);
}
if (/<\/style/i.test(styles)) {
  console.error('[build] src/styles.css must not contain a closing style tag');
  process.exit(1);
}

let html = template;
if (!html.includes('/*__INLINE_STYLES__*/')) throw new Error('template missing /*__INLINE_STYLES__*/ token');
if (!html.includes('/*__INLINE_APP__*/')) throw new Error('template missing /*__INLINE_APP__*/ token');
html = html.replace('/*__INLINE_STYLES__*/', () => styles.trim());
html = html.replace('/*__INLINE_APP__*/', () => app.trim());

PART_NAMES.forEach((name, index) => {
  const token = `<!-- INLINE:${name} -->`;
  if (!html.includes(token)) throw new Error(`template missing ${token}`);
  const content = parts[index].trim();
  if (!content) throw new Error(`src/parts/${name}.svg is empty`);
  html = html.replace(token, () => `<!-- part:${name} -->\n${content}`);
});

const leftover = html.match(/__INLINE_[A-Z_]+__|<!--\s*INLINE:[^>]+-->/);
if (leftover) throw new Error(`Unreplaced template token: ${leftover[0]}`);

// Standalone guarantee: the only allowed URL-like strings are internal fragment refs (#id).
const externalMatches = html.match(/https?:\/\/[^\s"'<>)]+/gi);
if (externalMatches) {
  throw new Error(`External URL found in built HTML: ${externalMatches.join(', ')}`);
}
for (const pattern of [/<link\b/i, /<img\b/i, /@import\b/i, /\bsrc\s*=/i, /url\(\s*['"]?(?!\s*#)/i]) {
  const match = html.match(pattern);
  if (match) throw new Error(`External resource pattern found in built HTML: ${match[0]}`);
}
if (!/^<!doctype html>/i.test(html.trimStart())) throw new Error('Built HTML must start with <!doctype html>');
if (!/<\/html>\s*$/i.test(html.trimEnd())) throw new Error('Built HTML must end with </html>');

const outPath = path.join(ROOT, 'index.html');
await writeFile(outPath, html, 'utf8');
const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`[build] index.html written (${kb} KB, ${html.split('\n').length} lines)`);
