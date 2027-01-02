import { readFileSync, writeFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const libDir = join(root, 'lib');

const order = [
  'constants.js',
  'geometry.js',
  'intersection-draw.js',
  'signals.js',
  'idm.js',
  'vehicle.js',
  'spawner.js',
  'metrics.js',
  'simulation.js',
  'ui.js',
  'main.js',
];

const parts = order.map((f) => readFileSync(join(libDir, f), 'utf8'));
const existing = readdirSync(libDir);
for (const f of existing) {
  if (!order.includes(f)) throw new Error(`未在 build 顺序中登记: ${f}`);
}

const template = readFileSync(join(root, 'templates', 'index.template.html'), 'utf8');
const html = template.replace('/*__APP_BUNDLE__*/', parts.join('\n\n'));
writeFileSync(join(root, 'index.html'), html, 'utf8');
console.log('built index.html');