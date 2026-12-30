/**
 * Single-File Standalone HTML Bundler
 * Compiles src/template.html + CSS + JS modules into zero-dependency index.html
 * Run with: node scripts/build.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8');

const template = read('src/template.html');
const cssBase = read('src/styles.css');
const cssComponents = read('src/styles-components.css');
const engine = read('src/engine.js');
const arcs = read('src/components/arcs.js');
const panels = read('src/components/heatmap-and-pipeline.js');
const app = read('src/app.js');

const safeScript = (code) => code.replace(/<\/script/gi, '<\\/script');
const safeStyle = (css) => css.replace(/<\/style/gi, '<\\/style');

const combinedCss = `${cssBase}\n\n${cssComponents}`;

const output = template
  .replace('/*__INLINE_STYLES__*/', () => safeStyle(combinedCss))
  .replace('/*__INLINE_ENGINE__*/', () => safeScript(engine))
  .replace('/*__INLINE_ARCS__*/', () => safeScript(arcs))
  .replace('/*__INLINE_PANELS__*/', () => safeScript(panels))
  .replace('/*__INLINE_APP__*/', () => safeScript(app));

// Safety assertions: guarantee truly standalone zero-dependency single HTML file
assert.ok(!output.includes('/*__INLINE_'), 'Unreplaced inline placeholder remains in index.html');
assert.ok(!/<link\b/i.test(output), 'index.html must not contain external <link> tags');
assert.ok(!/<script[^>]+src=/i.test(output), 'index.html must not contain external <script src> tags');
assert.ok(!/@import\b/i.test(output), 'index.html must not contain CSS @import rules');

const httpRefs = [...output.matchAll(/https?:\/\/[^\s"'<>)]+/g)]
  .map((m) => m[0])
  .filter((u) => !u.startsWith('http://www.w3.org/2000/svg'));
assert.equal(httpRefs.length, 0, `Unexpected external HTTP references: ${httpRefs.join(', ')}`);

const outPath = path.join(rootDir, 'index.html');
fs.writeFileSync(outPath, output, 'utf8');

const bytes = Buffer.byteLength(output, 'utf8');
console.log(`✓ Built standalone index.html (${(bytes / 1024).toFixed(1)} KB, ${output.split('\n').length} lines)`);
console.log('✓ Verified: zero <link>, zero <script src>, zero @import, zero external URLs');
