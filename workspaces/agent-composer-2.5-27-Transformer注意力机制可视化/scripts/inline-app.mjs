import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = join(root, 'index.html');

const modules = [
  'attention-core.mjs',
  'presets.mjs',
  'viz-utils.mjs',
  'app-ui.mjs',
].map((f) => readFileSync(join(root, 'src', f), 'utf8'));

const bundle = modules
  .map((code) =>
    code
      .replace(/^export function /gm, 'function ')
      .replace(/^export const /gm, 'const ')
      .replace(/import .+ from .+;\n?/g, ''),
  )
  .join('\n');

let html = readFileSync(htmlPath, 'utf8');
const marker = '<script type="module">';
const end = '</script>\n</body>';
const startIdx = html.indexOf(marker);
const endIdx = html.lastIndexOf(end);
if (startIdx < 0 || endIdx < 0) throw new Error('script markers not found');

const script = `${marker}\n${bundle}\ninitApp();\n${end}`;
html = html.slice(0, startIdx) + script;
writeFileSync(htmlPath, html, 'utf8');
console.log('Inlined app into index.html');