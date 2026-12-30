import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const libDir = path.join(root, 'lib');

const BUNDLE_ORDER = [
  'sorters.mjs',
  'distributions.mjs',
  'visual.mjs',
  'pseudocode.mjs',
  'audio.mjs',
  'engine.mjs',
  'race.mjs',
  'app.mjs',
];

function stripModuleSyntax(code) {
  return code
    .replace(/import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*/g, '')
    .replace(/^export\s*\{[^}]+\};?\s*$/gm, '')
    .replace(/^export\s+/gm, '')
;
}

function bundle() {
  let body = "'use strict';\nconst SortArena = {};\n";
  for (const file of BUNDLE_ORDER) {
    const raw = fs.readFileSync(path.join(libDir, file), 'utf8');
    let code = stripModuleSyntax(raw);
    body += `\n/* --- ${file} --- */\n${code}\n`;
  }
  body += 'SortArena.mount = mountSortArena;\n';
  return body;
}

function build() {
  const template = fs.readFileSync(path.join(root, 'assets', 'template.html'), 'utf8');
  const script = bundle();
  const html = template.replace('/*__SORTARENA_BUNDLE__*/', script);
  const out = path.join(root, 'sortarena-studio.html');
  fs.writeFileSync(out, html, 'utf8');
  console.log('Wrote', out, `(${html.length} bytes)`);
}

build();