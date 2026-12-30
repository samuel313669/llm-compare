import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function read(file) {
  return fs.readFileSync(path.join(root, 'src', file), 'utf8');
}

function stripModuleSyntax(code) {
  return code
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*export\s+(const|function|class)\s+/gm, '$1 ')
    .replace(/^\s*export\s+\{[^}]+\};?\s*$/gm, '');
}

const bundleOrder = [
  'config.js',
  'materials.js',
  'vehicles.js',
  'levels.js',
  'math.js',
  'audio.js',
  'physics.js',
  'app.js',
];

const bundle = bundleOrder
  .filter((f) => fs.existsSync(path.join(root, 'src', f)))
  .map((f) => stripModuleSyntax(read(f)))
  .join('\n');

const boot = `
document.addEventListener('DOMContentLoaded', () => {
  window.__bridgeLab = new BridgeLabApp();
});
`;

const shellPath = path.join(root, 'scripts', 'page-shell.html');
const htmlHead = fs.readFileSync(shellPath, 'utf8');

const html = `${htmlHead}
  <script>
(() => {
  "use strict";
${bundle}
${boot}
})();
  </script>
</body>
</html>
`;

fs.writeFileSync(path.join(root, 'index.html'), html, 'utf8');
console.log('Built index.html', (html.length / 1024).toFixed(1), 'KB');