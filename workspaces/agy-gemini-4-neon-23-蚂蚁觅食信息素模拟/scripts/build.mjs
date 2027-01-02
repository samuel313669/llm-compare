/**
 * Zero-dependency build script that assembles the standalone single-file `index.html`
 * from modular pure-JS sources in `src/`.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.cwd());
const TEMPLATE_PATH = path.join(ROOT, 'src', 'template.html');
const CSS_PATH = path.join(ROOT, 'src', 'styles.css');
const JS_MODULES = [
  'src/world.js',
  'src/maps.js',
  'src/ants.js',
  'src/renderer.js',
  'src/app.js',
];
const OUTPUT_PATH = path.join(ROOT, 'index.html');

function stripCommonJSExport(source) {
  return source.replace(
    /\n*if\s*\(\s*typeof\s+module\s*!==\s*['"]undefined['"]\s*&&\s*module\.exports\s*\)\s*\{[\s\S]*?\}\s*$/,
    '\n'
  );
}

function build() {
  const template = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  const css = fs.readFileSync(CSS_PATH, 'utf8').trim();

  const jsParts = JS_MODULES.map((relPath) => {
    const absPath = path.join(ROOT, relPath);
    const raw = fs.readFileSync(absPath, 'utf8');
    const clean = stripCommonJSExport(raw).trim();
    return `  // =========================================================================\n  // Module: ${relPath}\n  // =========================================================================\n${clean}`;
  });

  const combinedJs = jsParts.join('\n\n');

  // Validate combined JS inside strict IIFE before writing output
  new Function(`'use strict';\n${combinedJs}`);

  if (!template.includes('/*__INLINE_CSS__*/')) {
    throw new Error('template.html is missing /*__INLINE_CSS__*/ placeholder');
  }
  if (!template.includes('/*__INLINE_JS__*/')) {
    throw new Error('template.html is missing /*__INLINE_JS__*/ placeholder');
  }

  // Use function replacer so `$` characters in JS/CSS are never treated as regex backreferences
  let html = template.replace('/*__INLINE_CSS__*/', () => css);
  html = html.replace('/*__INLINE_JS__*/', () => combinedJs);

  fs.writeFileSync(OUTPUT_PATH, html, 'utf8');
  const stats = fs.statSync(OUTPUT_PATH);
  console.log(`Built ${OUTPUT_PATH} (${(stats.size / 1024).toFixed(1)} KB)`);
}

build();
