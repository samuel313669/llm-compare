#!/usr/bin/env node
/**
 * Build script: inlines CSS / data / core / app into one self-contained HTML file.
 * Usage: node tools/build.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');

const template = read('src/index.template.html');
const css = read('src/styles.css');
const data = read('src/data.js');
const core = read('src/core.js');
const app = read('src/app.js');

function inject(html, marker, content) {
  const token = `/* ${marker} */`;
  if (!html.includes(token)) throw new Error(`Template marker missing: ${token}`);
  return html.replace(token, () => content);
}

let out = template;
out = inject(out, '@@STYLES@@', css);
out = inject(out, '@@DATA@@', data);
out = inject(out, '@@CORE@@', core);
out = inject(out, '@@APP@@', app);

if (/\/\* @@[A-Z]+@@ \*\//.test(out)) throw new Error('Unresolved template marker remains');

const outPath = resolve(root, 'bar-chart-race-studio.html');
writeFileSync(outPath, out, 'utf8');
console.log(`Built ${outPath} (${(Buffer.byteLength(out, 'utf8') / 1024).toFixed(1)} KB)`);