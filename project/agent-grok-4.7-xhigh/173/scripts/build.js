import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const MODULES = [
  'src/sha256.js',
  'src/merkle.js',
  'src/ledger.js',
  'src/chain.js',
  'src/app.js',
];

function stripModuleSyntax(src) {
  return src
    .replace(/import\s+[\s\S]*?from\s+['"][^'"]+['"];?/g, '')
    .replace(/export\s+\{[\s\S]*?\}\s+from\s+['"][^'"]+['"];?/g, '')
    .replace(/export\s+\{[\s\S]*?\};?/g, '')
    .replace(/export\s+default\s+/g, '')
    .replace(/export\s+/g, '');
}

function main() {
  const template = fs.readFileSync(path.join(rootDir, 'src/template.html'), 'utf8');
  const css = fs.readFileSync(path.join(rootDir, 'src/styles.css'), 'utf8');
  const js = MODULES.map((rel) => {
    const raw = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    return `/* ---- ${rel} ---- */\n${stripModuleSyntax(raw)}`;
  }).join('\n');
  const wrapped = `(function(){\n'use strict';\n${js}\n})();`;
  const html = template.replace('/*__STYLES__*/', css).replace('/*__BUNDLE__*/', wrapped);
  if (html.includes('/*__STYLES__*/') || html.includes('/*__BUNDLE__*/')) {
    throw new Error('Template placeholders were not replaced');
  }
  if (/https?:\/\//i.test(html.replace(/http:\/\/www.w3.org\/2000\/svg/g, ''))) {
    throw new Error('Built HTML must not reference external URLs');
  }
  fs.writeFileSync(path.join(rootDir, 'index.html'), html, 'utf8');
  console.log(`Wrote index.html (${(html.length / 1024).toFixed(1)} KB)`);
}

main();
