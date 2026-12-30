'use strict';
/* Build a single, fully self-contained index.html from src/ (no external assets, fonts, scripts or images). */
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

let html = read('src/template.html');
const css = read('src/styles.css');
const engine = read('src/engine.js');
const app = read('src/app.js');

const safe = s => s.replace(/<\/script/gi, '<\\/script');
html = html.replace('/*__STYLE__*/', () => css);
html = html.replace('/*__ENGINE__*/', () => safe(engine));
html = html.replace('/*__APP__*/', () => safe(app));

// Guard: forbid external network references (the page must be completely offline & self-contained).
const external = [];
const re = /(?:src|href)\s*=\s*["'](https?:)?\/\//gi;
let m;
while ((m = re.exec(html))) external.push(m[0]);
const urlRe = /url\(\s*["']?(https?:)?\/\//gi;
while ((m = urlRe.exec(html))) external.push(m[0]);
if (external.length) {
  console.error('External references found:', external);
  process.exit(1);
}
if (/__STYLE__|__ENGINE__|__APP__/.test(html)) {
  console.error('Unresolved build placeholder found');
  process.exit(1);
}

const outPath = path.join(root, 'index.html');
fs.writeFileSync(outPath, html, 'utf8');
const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Built index.html (${kb} KB) — self-contained: CSS ${css.length} B, engine ${engine.length} B, app ${app.length} B, zero external references.`);