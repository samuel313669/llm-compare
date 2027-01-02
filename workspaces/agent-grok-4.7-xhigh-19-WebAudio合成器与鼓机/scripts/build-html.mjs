import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function readSrc(file) {
  const full = path.join(root, 'src', file);
  return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : '';
}

const jsFiles = [
  'audio-core.js',
  'drums.js',
  'synth.js',
  'engine.js',
  'sequencer.js',
  'presets.js',
  'keyboard.js',
  'scope.js',
  'knobs.js',
  'ui.js',
  'app.js',
];

const css = readSrc('styles.css');
const markup = readSrc('markup.html');
const bundle = jsFiles.map(readSrc).filter(Boolean).join('\n');

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<link rel="icon" href="data:image/svg+xml,<svg viewBox='0 0 32 32'><rect width='32' height='32' rx='6' fill='%23121416'/><circle cx='16' cy='16' r='7' fill='%23ff5a2a'/></svg>" />
<title>TR-808 鼓机与模拟合成器工作站</title>
<style>
${css}
</style>
</head>
<body>
${markup}
<script>
${bundle}
</script>
</body>
</html>
`;

fs.writeFileSync(path.join(root, 'index.html'), html);
console.log('Built index.html (' + (html.length / 1024).toFixed(1) + ' KB)');
