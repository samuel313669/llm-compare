import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const templatePath = path.join(root, 'src', 'template.html');
const outPath = path.join(root, 'PulseBeat4K.html');

const bundle = await esbuild.build({
  entryPoints: [path.join(root, 'src', 'main.js')],
  bundle: true,
  format: 'iife',
  write: false,
  minify: true,
  target: ['es2020'],
});

const js = bundle.outputFiles[0].text;
let html = fs.readFileSync(templatePath, 'utf8');
html = html.replace('<!--INLINE_SCRIPT-->', `<script>\n${js}\n</script>`);
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Wrote ${outPath} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);