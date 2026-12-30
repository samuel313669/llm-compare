// MiniCAD 3D build script: bundles src/* into a single self-contained HTML file.
// Usage: node build.mjs
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, 'src');
const OUT = join(ROOT, 'minicad3d.html');

const MODULES = ['csg.js', 'stl.js', 'geom.js', 'scene.js', 'store.js', 'ui.js', 'main.js'];

function transformModule(src, name) {
  let s = src.replace(/\r\n/g, '\n');
  // Drop ES import lines (three.js imports are declared once in the template header).
  s = s.replace(/^\s*import\s[^\n]*?from\s+['"][^'"]+['"];?\s*$/gm, '');
  // Drop export keywords so everything shares one module scope.
  s = s.replace(/^export\s+(?=(async\s+)?(function|class|const|let|var)\b)/gm, '');
  s = s.replace(/^export\s*\{[^}]*\}\s*;?\s*$/gm, '');
  s = s.replace(/^export\s+default\s+/gm, '');
  if (/^\s*(import|export)\s/m.test(s)) {
    const m = s.match(/^\s*(import|export)\s.*$/m);
    throw new Error(`[build] unresolved module syntax in ${name}: ${m && m[0]}`);
  }
  return `// ======================== ${name} ========================\n${s.trim()}\n`;
}

const template = readFileSync(join(SRC, 'index.template.html'), 'utf8');
const css = readFileSync(join(SRC, 'style.css'), 'utf8');

const parts = [];
const used = [];
for (const name of MODULES) {
  const p = join(SRC, name);
  if (!existsSync(p)) {
    console.warn(`[build] skip missing module ${name}`);
    continue;
  }
  parts.push(transformModule(readFileSync(p, 'utf8'), name));
  used.push(name);
}
const bundle = parts.join('\n');

let html = template;
if (!html.includes('/*__STYLE__*/') || !html.includes('/*__MODULES__*/')) {
  throw new Error('[build] template placeholders missing');
}
html = html.replace('/*__STYLE__*/', () => css);
html = html.replace('/*__MODULES__*/', () => bundle);

// Guard against accidental leftovers that would break the single-file contract.
const forbidden = [/TODO/, /PLACEHOLDER/, /__STYLE__/, /__MODULES__/];
for (const re of forbidden) {
  if (re.test(html)) throw new Error(`[build] forbidden token found in output: ${re}`);
}
const closeCount = (html.match(/<\/script>/g) || []).length;
const tplCloseCount = (template.match(/<\/script>/g) || []).length;
if (closeCount !== tplCloseCount) {
  throw new Error(`[build] bundle must not contain closing script tags (${closeCount} vs ${tplCloseCount})`);
}
writeFileSync(OUT, html, 'utf8');
const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`[build] ${OUT}  ${kb} KB  modules: ${used.join(', ')}  css: ${(css.length / 1024).toFixed(1)} KB  js: ${(bundle.length / 1024).toFixed(1)} KB`);