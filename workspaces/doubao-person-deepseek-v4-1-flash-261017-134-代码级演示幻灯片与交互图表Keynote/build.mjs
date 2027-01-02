/* SlideCraft Studio build: concatenate src/css + src/js into one self-contained HTML */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const tplPath = path.join(root, 'src', 'index.template.html');
const outPath = path.join(root, 'slidecraft-studio.html');

const readDir = (dir, ext) => {
  const full = path.join(root, dir);
  return fs.readdirSync(full).filter((f) => f.endsWith(ext)).sort().map((f) => ({
    name: f,
    text: fs.readFileSync(path.join(full, f), 'utf8')
  }));
};

const cssFiles = readDir('src/css', '.css');
const jsFiles = readDir('src/js', '.js');

const css = cssFiles.map((f) => `/* ===== ${f.name} ===== */\n${f.text}`).join('\n');
const js = jsFiles.map((f) => `/* ===== ${f.name} ===== */\n${f.text}`).join('\n\n');

let html = fs.readFileSync(tplPath, 'utf8');
html = html.replace('/*__CSS__*/', () => css);
html = html.replace('/*__JS__*/', () => '(() => {\n' + js + '\n})();');

fs.writeFileSync(outPath, html, 'utf8');

const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`[build] ${outPath}`);
console.log(`[build] css files: ${cssFiles.length}, js files: ${jsFiles.length}, total: ${kb} KB`);