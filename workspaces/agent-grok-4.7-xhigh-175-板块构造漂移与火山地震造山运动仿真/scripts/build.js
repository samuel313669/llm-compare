import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const modules = [
  'src/math.js',
  'src/geo.js',
  'src/mantle.js',
  'src/boundary.js',
  'src/seismo.js',
  'src/audio.js',
  'src/render-map.js',
  'src/render-section.js',
  'src/render-seismo.js',
  'src/app.js',
];

const css = read('src/styles.css');
const body = read('src/body.html');
const js = modules.map((rel) => `/* ${rel} */\n${read(rel)}`).join('\n\n');

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>TectonicSim Earth — 板块构造漂移与火山地震造山运动仿真</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%23110d0b'/%3E%3Ccircle cx='16' cy='16' r='10' fill='none' stroke='%23e8a04a' stroke-width='1.6'/%3E%3Cpath d='M8 18c3-6 13-6 16 0' fill='none' stroke='%233d6fb5' stroke-width='1.4'/%3E%3C/svg%3E">
<style>
${css}
</style>
</head>
<body>
${body}
<script>
${js}
</script>
</body>
</html>
`;

if (/TODO|FIXME|placeholder|lorem ipsum/i.test(html)) {
  throw new Error('Build output still contains placeholder markers');
}

fs.writeFileSync(path.join(root, 'index.html'), html, 'utf8');
fs.mkdirSync(path.join(root, '.tmp', 'build'), { recursive: true });
fs.writeFileSync(
  path.join(root, '.tmp', 'build', 'build-meta.json'),
  JSON.stringify({ bytes: html.length, at: new Date().toISOString() }, null, 2),
  'utf8',
);
console.log('Wrote index.html', `(${(html.length / 1024).toFixed(1)} KB)`);
