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

const files = [
  'math.js',
  'physics.js',
  'fruits.js',
  'merge.js',
  'effects.js',
  'audio.js',
  'render.js',
  'gameover.js',
  'game.js',
];

const bundle = files
  .filter((f) => fs.existsSync(path.join(root, 'src', f)))
  .map((f) => stripModuleSyntax(read(f)))
  .join('\n');

const boot = `
document.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('c');
  if (canvas) SuikaGame.create(canvas);
});
`;

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<title>合成大西瓜 — Suika Merge</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%;background:linear-gradient(180deg,#1a1035 0%,#2d1b4e 45%,#1f1538 100%);overflow:hidden;font-family:"Segoe UI",system-ui,sans-serif;color:#fff}
#shell{display:flex;height:100%;align-items:stretch;justify-content:center;gap:12px;padding:8px}
#main{position:relative;display:flex;flex-direction:column;align-items:center}
canvas{display:block;border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.45)}
#sidebar{width:min(120px,22vw);display:flex;flex-direction:column;gap:6px;padding:8px 4px;overflow-y:auto}
.ency-item{display:flex;align-items:center;gap:6px;font-size:11px;opacity:.45;transition:.2s}
.ency-item.unlocked{opacity:1}
.ency-dot{width:28px;height:28px;border-radius:50%;flex-shrink:0;border:2px solid rgba(255,255,255,.25)}
#overlay{position:fixed;inset:0;background:rgba(10,5,20,.72);display:none;align-items:center;justify-content:center;z-index:10}
#overlay.show{display:flex}
#modal{background:linear-gradient(145deg,#2a1a4a,#1a0f30);border:2px solid rgba(255,182,193,.35);border-radius:16px;padding:24px 28px;max-width:90vw;text-align:center;box-shadow:0 0 60px rgba(255,105,180,.25)}
#modal h2{margin-bottom:12px;font-size:22px;color:#ffb6c1}
#modal p{margin:6px 0;color:#ddd;font-size:14px}
#modal button{margin-top:16px;padding:10px 28px;border:none;border-radius:999px;background:linear-gradient(90deg,#ff6b9d,#ffc371);color:#2a1030;font-weight:700;cursor:pointer;font-size:15px}
#hint{position:fixed;bottom:6px;left:0;right:0;text-align:center;font-size:11px;color:rgba(255,255,255,.35);pointer-events:none}
</style>
</head>
<body>
<div id="shell">
  <div id="main"><canvas id="c" width="400" height="640"></canvas></div>
  <aside id="sidebar" aria-label="水果图鉴"></aside>
</div>
<div id="overlay"><div id="modal"></div></div>
<div id="hint">移动瞄准 · 点击投放 · 相同水果合成更大！</div>
<script>
${bundle}
${boot}
</script>
</body>
</html>`;

fs.writeFileSync(path.join(root, 'index.html'), html);
console.log('Built index.html (' + (html.length / 1024).toFixed(1) + ' KB)');