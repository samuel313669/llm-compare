import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function read(file) {
  return fs.readFileSync(path.join(root, 'src', file), 'utf8');
}

function stripModuleSyntax(code) {
  return code
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*export\s+(const|function|class)\s+/gm, '$1 ')
    .replace(/^\s*export\s+\{[^}]+\};?\s*$/gm, '');
}

const files = ['math.js', 'physics.js', 'table.js', 'launcher.js', 'gameplay.js', 'audio.js', 'game.js'];
const bundle = files.map((f) => stripModuleSyntax(read(f))).join('\n');

const boot = `
document.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('c');
  if (canvas) PinballGame.create(canvas);
});
`;

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<title>CyberPinball — 赛博霓虹物理弹球机</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%;background:#050508;overflow:hidden;font-family:system-ui,sans-serif}
#wrap{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%}
canvas{display:block;max-height:100vh;max-width:100vw;box-shadow:0 0 40px rgba(0,255,255,.35)}
#hud{position:fixed;top:8px;left:0;right:0;text-align:center;color:#aef;pointer-events:none;text-shadow:0 0 8px #0ff;font-size:14px}
#hint{position:fixed;bottom:8px;left:8px;right:8px;font-size:11px;color:#789;text-align:center;line-height:1.4}
</style>
</head>
<body>
<div id="wrap"><canvas id="c" width="480" height="800"></canvas></div>
<div id="hud"></div>
<div id="hint"></div>
<script>
${bundle}
${boot}
</script>
</body>
</html>`;

fs.writeFileSync(path.join(root, 'index.html'), html);
console.log('Built index.html (' + (html.length / 1024).toFixed(1) + ' KB)');