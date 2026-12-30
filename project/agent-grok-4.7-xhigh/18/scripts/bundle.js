'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const phase = process.argv[2] || 'full';

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

const shaderFile = phase === 'phase1' ? 'src/shaders-phase1.js' : 'src/shaders.js';
const styles = read('src/styles.css');
const ui = read('src/ui.html');
const scripts = [
  'src/constants.js',
  'src/camera.js',
  shaderFile,
  'src/renderer.js',
  'src/app.js'
].map((rel) => `(function(){\n${read(rel)}\n})();`).join('\n');

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>卡冈图雅 · 星际穿越黑洞光线追踪</title>
  <style>
${styles}
  </style>
</head>
<body>
${ui}
  <script>
${scripts}
  </script>
</body>
</html>
`;

fs.writeFileSync(path.join(root, 'index.html'), html, 'utf8');
console.log('bundled index.html from', shaderFile);
