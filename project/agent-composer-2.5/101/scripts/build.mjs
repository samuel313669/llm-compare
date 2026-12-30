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
  .replace('/*__CORE__*/', () => `/* RaftLab engine */\n${core}`)
  .replace('/*__APP__*/', () => `/* RaftLab UI */\n${app}`);
const dest = path.join(root, 'index.html');
fs.writeFileSync(dest, out, 'utf8');
console.log(`Built ${path.relative(root, dest)} (${(Buffer.byteLength(out) / 1024).toFixed(1)} KB)`);