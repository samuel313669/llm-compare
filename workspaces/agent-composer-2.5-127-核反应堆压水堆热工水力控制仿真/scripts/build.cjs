'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const root = path.join(__dirname, '..');
execSync('node scripts/make-physics.cjs', { cwd: root, stdio: 'inherit' });
if (fs.existsSync(path.join(root, '.tmp', 'extracted-app.js'))) {
  execSync('node scripts/make-app.cjs', { cwd: root, stdio: 'inherit' });
}

const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let html = read('src/template.html');
const css = read('src/styles.css');
const physics = read('src/physics.js');
const app = read('src/app.js');

const safe = (s) => s.replace(/<\/script/gi, '<\\/script');
html = html.replace('/*__STYLE__*/', () => css);
html = html.replace('/*__PHYSICS__*/', () => safe(physics));
html = html.replace('/*__APP__*/', () => safe(app));

const external = [];
const re = /(?:src|href)\s*=\s*["'](https?:)?\/\//gi;
let m;
while ((m = re.exec(html))) external.push(m[0]);
if (external.length) {
  console.error('External references:', external);
  process.exit(1);
}
if (/__STYLE__|__PHYSICS__|__APP__/.test(html)) {
  console.error('Unresolved placeholders');
  process.exit(1);
}

const out = path.join(root, 'index.html');
fs.writeFileSync(out, html, 'utf8');
const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Built index.html (${kb} KB) — self-contained, zero external references.`);