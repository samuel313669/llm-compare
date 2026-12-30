import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

async function main() {
  const template = fs.readFileSync(path.join(rootDir, 'src/template.html'), 'utf8');
  const css = fs.readFileSync(path.join(rootDir, 'src/styles.css'), 'utf8');
  const result = await esbuild.build({
    entryPoints: [path.join(rootDir, 'src/app.js')],
    bundle: true,
    format: 'esm',
    write: false,
    minify: true,
    target: ['es2020'],
  });
  const js = result.outputFiles[0].text;
  const html = template.replace('/*__STYLES__*/', css).replace('/*__BUNDLE__*/', js);
  fs.writeFileSync(path.join(rootDir, 'index.html'), html, 'utf8');
  fs.mkdirSync(path.join(rootDir, '.tmp', 'build'), { recursive: true });
  fs.writeFileSync(
    path.join(rootDir, '.tmp', 'build', 'build-meta.json'),
    JSON.stringify({ bytes: html.length, at: new Date().toISOString() }, null, 2),
    'utf8',
  );
  console.log('Wrote index.html', `(${(html.length / 1024).toFixed(1)} KB)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});