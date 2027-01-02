/* ============================================================================
 * SliceFlow 3D — build.mjs
 * Bundles src/template.html + src/styles.css + src/js/*.js into a single
 * self-contained SliceFlow3D.html (Three.js r170 pinned via importmap CDN).
 * ========================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'SliceFlow3D.html');

const MODULES = [
  'js/geometry.js',
  'js/gcode.js',
  'js/slicer.js',
  'js/viewport.js',
  'js/app.js',
];

const THREE_CDN = 'https://fastly.jsdelivr.net/npm/three@0.170.0';

function stripModuleSyntax(code, name) {
  let out = code;
  // remove multi-line / single-line import statements
  out = out.replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?[ \t]*$/gm, '');
  // drop re-export / export list lines if any
  out = out.replace(/^export\s*\{[^}]*\};?[ \t]*$/gm, '');
  // strip the `export` keyword from declarations
  out = out.replace(/^export\s+(?=(const|let|var|function|class|async)\b)/gm, '');
  const leftovers = out.split('\n').filter(l => /^\s*(import|export)\b/.test(l));
  if (leftovers.length) {
    throw new Error(`[build] unstripped module syntax in ${name}:\n${leftovers.slice(0, 5).join('\n')}`);
  }
  return `/* ===== ${name} ===== */\n${out.trim()}\n`;
}

function build() {
  const template = fs.readFileSync(path.join(SRC, 'template.html'), 'utf8');
  const css = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');
  const parts = [];
  parts.push(`import * as THREE from 'three';\nimport { OrbitControls } from 'three/addons/controls/OrbitControls.js';\nimport { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';\n`);
  for (const mod of MODULES) {
    const src = fs.readFileSync(path.join(SRC, mod), 'utf8');
    parts.push(stripModuleSyntax(src, mod));
  }
  const js = parts.join('\n');
  if (js.includes('</script')) throw new Error('[build] inline JS contains </script sequence');
  if (js.includes('/*__INLINE_')) throw new Error('[build] placeholder survived in JS');

  let html = template;
  if (!html.includes('/*__INLINE_CSS__*/') || !html.includes('/*__INLINE_JS__*/')) {
    throw new Error('[build] template placeholders missing');
  }
  html = html.replace('/*__INLINE_CSS__*/', () => css);
  html = html.replace('/*__INLINE_JS__*/', () => js);

  const checks = [
    ['importmap', html.includes('<script type="importmap">')],
    ['three pinned r170', html.includes(`${THREE_CDN}/build/three.module.js`)],
    ['OrbitControls addon', html.includes('three/addons/controls/OrbitControls.js')],
    ['no TODO marker', !/\bTODO\b|\bFIXME\b/.test(html)],
    ['no placeholder marker', !/__INLINE_|占位符|placeholder/i.test(html)],
    ['no external model/wasm', !/\.(glb|gltf|stl|obj|wasm)\b/i.test(html)],
  ];
  for (const [label, ok] of checks) {
    if (!ok) throw new Error(`[build] check failed: ${label}`);
  }
  fs.writeFileSync(OUT, html, 'utf8');
  const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log(`[build] wrote ${path.basename(OUT)} (${kb} KB, ${html.split('\n').length} lines) — Three.js r170 via jsDelivr importmap`);
}

build();