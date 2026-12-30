import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const libOrder = [
  'constants.js',
  'moves.js',
  'rules.js',
  'eval.js',
  'notation.js',
  'game.js',
  'ai.js',
];

function stripModuleSyntax(src) {
  return src
    .replace(/import\s+[\s\S]*?from\s+['"][^'"]+['"];\s*/g, '')
    .replace(/import\(['"][^'"]+['"]\)\./g, '')
    .replace(/^export\s+/gm, '');
}

const core = libOrder
  .map((f) => stripModuleSyntax(readFileSync(join(root, 'lib', f), 'utf8')))
  .join('\n');

const ui = readFileSync(join(root, 'app', 'ui.js'), 'utf8')
  .replace(/^import\s.+from\s+['"].+['"];\s*$/gm, '');

const styles = readFileSync(join(root, 'app', 'styles.css'), 'utf8');
const html = readFileSync(join(root, 'app', 'template.html'), 'utf8');
const cssBlock = `:root {\n  --wood-light: #e8c890;\n  --wood-mid: #c9a56a;\n  --wood-dark: #8b5e2a;\n  --ink: #2b2118;\n  --red-piece: #b22222;\n  --black-piece: #1a1a1a;\n  --panel: rgba(42, 32, 24, 0.92);\n  --gold: #d4af37;\n}\n${styles}`;
const out = html
  .replace('/*__STYLES__*/', cssBlock)
  .replace('/*__CORE__*/', core)
  .replace('/*__UI__*/', ui);

writeFileSync(join(root, 'index.html'), out, 'utf8');
console.log('Wrote index.html', out.length, 'bytes');