import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const template = read('src/template.html');
const css = read('src/styles.css');
const engine = fs.existsSync(path.join(root, 'src/engine.js')) ? read('src/engine.js') : '';
const app = read(fs.existsSync(path.join(root, 'src/app.js')) ? 'src/app.js' : 'src/app-full.js');

let out = template.replace('/*__CSS__*/', () => css);
out = out.replace('/*__ENGINE__*/', () => engine);
out = out.replace('/*__APP__*/', () => app);

const target = path.join(root, 'index.html');
fs.writeFileSync(target, out, 'utf8');
const bytes = Buffer.byteLength(out, 'utf8');
console.log(`[build] index.html generated: ${bytes} bytes (${(bytes / 1024).toFixed(1)} KiB)`);