import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');
const shell = fs.readFileSync(path.join(src, 'shell.html'), 'utf8');
const css = fs.readFileSync(path.join(src, 'app.css'), 'utf8');
const core = fs.readFileSync(path.join(src, 'core.js'), 'utf8');
const app = fs.readFileSync(path.join(src, 'app.js'), 'utf8');
const out = shell
  .replace('/*__CSS__*/', () => css)
  .replace('/*__CORE__*/', () => core)
  .replace('/*__APP__*/', () => app);
if (out.includes('/*__CSS__*/') || out.includes('/*__CORE__*/') || out.includes('/*__APP__*/')) {
  throw new Error('build placeholders were not fully replaced');
}
const dest = path.join(root, 'index.html');
fs.writeFileSync(dest, out, 'utf8');
console.log(`Built ${path.relative(root, dest)} (${(Buffer.byteLength(out) / 1024).toFixed(1)} KB)`);
