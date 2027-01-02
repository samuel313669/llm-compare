import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = join(root, 'index.html');
const appUi = join(root, 'src', 'app-ui.mjs');

if (!existsSync(appUi)) {
  console.log('index.html is already self-contained; src/app-ui.mjs not present — skip inline.');
  process.exit(0);
}

const modules = ['nn-core.mjs', 'preprocess.mjs', 'train-utils.mjs', 'data-synth.mjs', 'viz.mjs', 'app-ui.mjs'].map(
  (f) => readFileSync(join(root, 'src', f), 'utf8'),
);

const bundle = modules
  .map((code) =>
    code
      .replace(/^export function /gm, 'function ')
      .replace(/^export class /gm, 'class ')
      .replace(/^export const /gm, 'const ')
      .replace(/^export \{[^}]+\};?\n?/gm, '')
      .replace(/import .+ from .+;\n?/g, ''),
  )
  .join('\n');

let html = readFileSync(htmlPath, 'utf8');
const marker = '<script type="module">';
const end = '</script>\n</body>';
const startIdx = html.indexOf(marker);
const endIdx = html.lastIndexOf(end);
if (startIdx < 0 || endIdx < 0) {
  console.log('No module script markers — keeping inlined classic script in index.html');
  process.exit(0);
}

html = html.slice(0, startIdx) + `${marker}\n${bundle}\ninitApp();\n${end}`;
writeFileSync(htmlPath, html, 'utf8');
console.log('Inlined app into index.html');