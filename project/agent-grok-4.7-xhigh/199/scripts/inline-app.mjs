import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = join(root, 'index.html');

const files = [
  'decode-math.mjs',
  'presets.mjs',
  'engine.mjs',
  'pipeline-viz.mjs',
  'strategies.mjs',
  'beam-search.mjs',
  'beam-viz.mjs',
  'app-ui.mjs',
];

function stripModuleSyntax(code) {
  return code
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*export\s+\{[^}]*\}\s*;?\s*$/gm, '')
    .replace(/^export\s+async\s+function\s+/gm, 'async function ')
    .replace(/^export\s+function\s+/gm, 'function ')
    .replace(/^export\s+const\s+/gm, 'const ')
    .replace(/^export\s+let\s+/gm, 'let ')
    .replace(/^export\s+class\s+/gm, 'class ')
    .replace(/^export\s+default\s+/gm, '');
}

const bundle = files
  .map((f) => `/* ${f} */\n${stripModuleSyntax(readFileSync(join(root, 'src', f), 'utf8'))}`)
  .join('\n\n');

let html = readFileSync(htmlPath, 'utf8');
const startTag = '<script>';
const endTag = '</script>';
const startIdx = html.lastIndexOf(startTag);
const endIdx = html.lastIndexOf(endTag);
if (startIdx < 0 || endIdx < 0 || endIdx < startIdx) {
  throw new Error('script markers not found in index.html');
}

const script = `${startTag}\n${bundle}\ninitApp();\n${endTag}`;
html = html.slice(0, startIdx) + script + html.slice(endIdx + endTag.length);
writeFileSync(htmlPath, html, 'utf8');
console.log('Inlined app into index.html');
