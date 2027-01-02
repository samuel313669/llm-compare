import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outJs = path.join(root, 'dist', 'app.bundle.js');
const outHtml = path.join(root, 'index.html');
const templateHtml = path.join(root, 'index.dev.html');

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });

const esbuild = spawnSync(
  'npx',
  ['esbuild', 'app/main.js', '--bundle', '--format=esm', `--outfile=${outJs}`],
  { cwd: root, shell: true, encoding: 'utf8' },
);

if (esbuild.status !== 0) {
  console.error(esbuild.stderr || esbuild.stdout);
  process.exit(1);
}

const bundle = fs.readFileSync(outJs, 'utf8');
let html = fs.existsSync(templateHtml)
  ? fs.readFileSync(templateHtml, 'utf8')
  : fs.readFileSync(outHtml, 'utf8');

html = html.replace(
  /<script type="module" src="app\/main\.js"><\/script>/,
  `<script type="module">\n${bundle}\n</script>`,
);

if (!html.includes('<script type="module">')) {
  html = html.replace('</body>', `<script type="module">\n${bundle}\n</script>\n</body>`);
}

fs.writeFileSync(outHtml, html, 'utf8');
console.log('Wrote single-file index.html with inlined bundle');