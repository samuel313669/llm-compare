import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const modules = [
  'src/chess/constants.js',
  'src/chess/state.js',
  'src/chess/attacks.js',
  'src/chess/moves.js',
  'src/chess/game.js',
  'src/ai/evaluate.js',
  'src/ai/search.js',
  'src/ui/app.js',
];

function stripImportsExports(code, isLast) {
  let out = code
    .replace(/import\s+\{[\s\S]*?\}\s*from\s+['"][^'"]+['"];?/g, '')
    .replace(/import\s+[\w$*\s{},]+\s+from\s+['"][^'"]+['"];?/g, '')
    .replace(/export\s+\*\s+from\s+['"][^'"]+['"];?/g, '')
    .replace(/^export\s+\{[^}]*\}\s*;?\s*$/gm, '')
    .replace(/^export\s+(?=(async\s+)?function|class|const|let|var)/gm, '');
  if (!isLast) {
    out = out.replace(/^export\s+/gm, '');
  }
  return out;
}

const bundled = modules
  .map((rel, i) => {
    const code = fs.readFileSync(path.join(root, rel), 'utf8');
    return `// === ${rel} ===\n${stripImportsExports(code, i === modules.length - 1)}`;
  })
  .join('\n\n');

const template = fs.readFileSync(path.join(root, 'index.template.html'), 'utf8');
const html = template.replace('/*__BUNDLE__*/', bundled);
fs.writeFileSync(path.join(root, 'index.html'), html, 'utf8');
console.log('Wrote index.html (' + Math.round(html.length / 1024) + ' KB)');