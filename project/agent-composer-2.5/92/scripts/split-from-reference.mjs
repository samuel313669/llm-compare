/**
 * One-time splitter: extracts JS from reference monolithic HTML into src/*.js
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const refPath = process.argv[2];
if (!refPath || !fs.existsSync(refPath)) {
  console.error('Usage: node scripts/split-from-reference.mjs <path-to-reference-index.html>');
  process.exit(1);
}

const html = fs.readFileSync(refPath, 'utf8');
const scriptOpen = html.indexOf('<script>');
const scriptClose = html.lastIndexOf('</script>');
const scriptBlock = html.slice(scriptOpen, scriptClose);
const iifeStart = scriptBlock.indexOf('(() => {');
const iifeEnd = scriptBlock.lastIndexOf('})();');
if (iifeStart < 0 || iifeEnd < 0) {
  console.error('Could not find script IIFE');
  process.exit(1);
}

let inner = scriptBlock.slice(iifeStart + '(() => {'.length, iifeEnd);
inner = inner.replace(/^\s*"use strict";\s*/m, '');
// Normalize 6-space indent used in reference file
let body = inner
  .split(/\r?\n/)
  .map((line) => (line.startsWith('      ') ? line.slice(6) : line))
  .join('\n')
  .trimEnd();

const markers = [
  { name: 'data-constants.js', start: '/* ======================================================================\n * 1. ENGINEERING', end: '/* ======================================================================\n * 2. PROCEDURAL' },
  { name: 'audio.js', start: '/* ======================================================================\n * 2. PROCEDURAL', end: '/* ======================================================================\n * 3. CORE FINITE' },
  { name: 'physics.js', start: '/* ======================================================================\n * 3. CORE FINITE', end: '/* ======================================================================\n * 4. APPLICATION' },
  { name: 'app.js', start: '/* ======================================================================\n * 4. APPLICATION', end: '/* ======================================================================\n * 6. GEOMETRY' },
  { name: 'math.js', start: '/* ======================================================================\n * 6. GEOMETRY', end: '// Initialize App' },
];

const srcDir = path.join(root, 'src');
fs.mkdirSync(srcDir, { recursive: true });

for (const { name, start: s, end: e } of markers) {
  const i = body.indexOf(s);
  const j = body.indexOf(e);
  if (i < 0 || j < 0) {
    console.error('Marker miss', name, i, j);
    process.exit(1);
  }
  let chunk = body.slice(i, j).trim();
  fs.writeFileSync(path.join(srcDir, name), chunk + '\n', 'utf8');
  console.log('Wrote', name, chunk.length);
}

// Parse constants file into modules
const constants = fs.readFileSync(path.join(srcDir, 'data-constants.js'), 'utf8');
const subMatch = constants.match(/const SUBSTEPS_PER_FRAME = (\d+);/);
const gravMatch = constants.match(/const GRAVITY = ([\d.]+);/);
const materialsMatch = constants.match(/const MATERIALS = ([\s\S]*?);\n\n\s*const VEHICLE_SPECS/);
const vehiclesMatch = constants.match(/const VEHICLE_SPECS = ([\s\S]*?);\n\n\s*const LEVELS/);
const levelsMatch = constants.match(/const LEVELS = ([\s\S]*?);\n/);

if (!subMatch || !materialsMatch || !levelsMatch) {
  console.error('Failed to parse constants');
  process.exit(1);
}

fs.writeFileSync(
  path.join(srcDir, 'config.js'),
  `export const SUBSTEPS_PER_FRAME = ${subMatch[1]};\nexport const FIXED_SUB_DT = 1 / (60 * SUBSTEPS_PER_FRAME);\nexport const GRAVITY = ${gravMatch[1]};\n`,
  'utf8',
);

fs.writeFileSync(
  path.join(srcDir, 'materials.js'),
  `export const MATERIALS = ${materialsMatch[1]};\n`,
  'utf8',
);

fs.writeFileSync(
  path.join(srcDir, 'vehicles.js'),
  `export const VEHICLE_SPECS = ${vehiclesMatch[1]};\n`,
  'utf8',
);

fs.writeFileSync(
  path.join(srcDir, 'levels.js'),
  `export const LEVELS = ${levelsMatch[1]};\n`,
  'utf8',
);

fs.unlinkSync(path.join(srcDir, 'data-constants.js'));

// Patch physics.js
let phys = fs.readFileSync(path.join(srcDir, 'physics.js'), 'utf8');
phys = phys.replace(/^class PhysicsWorld/gm, 'export class PhysicsWorld');
phys = `import { GRAVITY, SUBSTEPS_PER_FRAME, FIXED_SUB_DT } from './config.js';\nimport { MATERIALS } from './materials.js';\nimport { VEHICLE_SPECS } from './vehicles.js';\nimport { wrapAngle } from './math.js';\n\n` + phys;
// Remove duplicate constants from physics chunk if any remained
phys = phys.replace(/const SUBSTEPS_PER_FRAME[\s\S]*?const GRAVITY = [\d.]+;\n\n/, '');
fs.writeFileSync(path.join(srcDir, 'physics.js'), phys, 'utf8');

let audio = fs.readFileSync(path.join(srcDir, 'audio.js'), 'utf8');
audio = audio.replace(/^class SoundEngine/gm, 'export class SoundEngine');
fs.writeFileSync(path.join(srcDir, 'audio.js'), audio, 'utf8');

let math = fs.readFileSync(path.join(srcDir, 'math.js'), 'utf8');
math = math.replace(/^function wrapAngle/gm, 'export function wrapAngle');
math = math.replace(/^function pointToSegmentDist/gm, 'export function pointToSegmentDist');
math = math.replace(/^function lerpColor/gm, 'export function lerpColor');
fs.writeFileSync(path.join(srcDir, 'math.js'), math, 'utf8');

let app = fs.readFileSync(path.join(srcDir, 'app.js'), 'utf8');
app = app.replace(/^class BridgeLabApp/gm, 'export class BridgeLabApp');
app = `import { SUBSTEPS_PER_FRAME, FIXED_SUB_DT, GRAVITY } from './config.js';\nimport { MATERIALS } from './materials.js';\nimport { LEVELS } from './levels.js';\nimport { VEHICLE_SPECS } from './vehicles.js';\nimport { SoundEngine } from './audio.js';\nimport { PhysicsWorld } from './physics.js';\nimport { wrapAngle, pointToSegmentDist, lerpColor } from './math.js';\n\n` + app;
fs.writeFileSync(path.join(srcDir, 'app.js'), app, 'utf8');

console.log('Split complete');