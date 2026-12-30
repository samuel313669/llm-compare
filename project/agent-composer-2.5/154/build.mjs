// Bundles src/index.template.html + style.css + src/js/*.js → glyphforge.html
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const templatePath = join(root, 'src', 'index.template.html');
const cssPath = join(root, 'src', 'style.css');
const bodyPath = join(root, 'src', 'body.fragment.html');
const jsDir = join(root, 'src', 'js');
const outPath = join(root, 'glyphforge.html');

const template = readFileSync(templatePath, 'utf8');
const css = readFileSync(cssPath, 'utf8');
const body = readFileSync(bodyPath, 'utf8');
const jsFiles = readdirSync(jsDir)
  .filter((f) => f.endsWith('.js'))
  .sort();

const jsParts = jsFiles.map((f) => {
  const p = join(jsDir, f);
  if (!existsSync(p)) throw new Error('Missing ' + f);
  return readFileSync(p, 'utf8');
});

const bundleJs = `(() => {\n${jsParts.join('\n')}\n})();`;
let html = template.replace('/*__CSS__*/', css).replace('/*__BODY__*/', body).replace('/*__JS__*/', bundleJs);

writeFileSync(outPath, html, 'utf8');
const kb = (html.length / 1024).toFixed(1);
console.log(`Built ${outPath} (${kb} KB) — ${jsFiles.length} js modules`);