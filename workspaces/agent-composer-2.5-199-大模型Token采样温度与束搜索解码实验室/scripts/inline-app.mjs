import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = join(root, 'index.html');

const modules = [
  'decode-math.mjs',
  'presets.mjs',
  'engine.mjs',
  'pipeline-viz.mjs',
  'strategies.mjs',
  'beam-search.mjs',
  'beam-viz.mjs',
  'app-ui.mjs',
].map((f) => readFileSync(join(root, 'src', f), 'utf8'));

const stripModuleSyntax = (code) =>
  code
    .replace(/^export function /gm, 'function ')
    .replace(/^export const /gm, 'const ')
    .replace(/^export\s+\{[^}]*\}\s+from\s+['"][^'"]+['"];?\s*/gm, '')
    .replace(/import[\s\S]*?from\s+['"][^'"]+['"];?\s*/g, '');

const bundle = stripModuleSyntax(modules.map(stripModuleSyntax).join('\n'));

let html = readFileSync(htmlPath, 'utf8');
const marker = '<script>';
const altMarker = '<script type="module">';
const end = '</script>\n</body>';
let startIdx = html.indexOf(marker);
if (startIdx < 0) startIdx = html.indexOf(altMarker);
const openTag = startIdx >= 0 && html.slice(startIdx, startIdx + 30).includes('module')
  ? '<script type="module">'
  : '<script>';
const endIdx = html.lastIndexOf(end);
if (startIdx < 0 || endIdx < 0) throw new Error('script markers not found');

const script = `<script>\n${bundle}\ninitApp();\n${end}`;
html = html.slice(0, startIdx) + script;
writeFileSync(htmlPath, html, 'utf8');
console.log('Inlined app into index.html');