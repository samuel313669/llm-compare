// Build script: bundles src/index.template.html + src/style.css + src/js/*.js
// into a single self-contained HTML file (no external dependencies).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const templatePath = join(root, 'src', 'index.template.html');
const cssPath = join(root, 'src', 'style.css');
const jsFiles = [
  'core.js',
  'demo.js',
  'render.js',
  'overlay.js',
  'commands.js',
  'engine.js',
  'ui.js',
  'main.js'
];
const outPath = join(root, 'minifigma.html');

const template = readFileSync(templatePath, 'utf8');
const css = readFileSync(cssPath, 'utf8');
const js = jsFiles.map(f => {
  const p = join(root, 'src', 'js', f);
  if (!existsSync(p)) throw new Error('Missing JS module: ' + f);
  return `/* ===== ${f} ===== */\n` + readFileSync(p, 'utf8');
}).join('\n\n');

const bundleJs = `(() => {\n'use strict';\n${js}\n})();`;
const html = template
  .replace('/*__CSS__*/', () => css)
  .replace('/*__JS__*/', () => bundleJs);

if (!existsSync(join(root, 'docs'))) { /* nothing */ }
writeFileSync(outPath, html, 'utf8');
console.log(`Built ${outPath} (${(html.length / 1024).toFixed(1)} KB) — css ${(css.length / 1024).toFixed(1)} KB, js ${(bundleJs.length / 1024).toFixed(1)} KB`);