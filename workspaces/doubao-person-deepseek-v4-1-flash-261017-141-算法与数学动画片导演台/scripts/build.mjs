import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'src');
const jsDir = path.join(srcDir, 'js');

const css = fs.readFileSync(path.join(srcDir, 'styles.css'), 'utf8');
const markup = fs.readFileSync(path.join(srcDir, 'markup.html'), 'utf8').trim();
const files = fs.readdirSync(jsDir).filter((f) => f.endsWith('.js')).sort();
const jsParts = files.map((f) => `/* ===== ${f} ===== */\n${fs.readFileSync(path.join(jsDir, f), 'utf8')}`);
const js = jsParts.join('\n\n');

if (js.includes('</script')) throw new Error('JS contains </script sequence');

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>MathAnim Studio · 算法与数学动画片导演台</title>
<style>
${css}
</style>
</head>
<body>
${markup}
<script>
(function () {
'use strict';
${js}
})();
</script>
</body>
</html>
`;

const outPath = path.join(root, 'index.html');
fs.writeFileSync(outPath, html, 'utf8');
const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`[build] index.html written: ${kb} KB, ${files.length} js modules, ${html.split('\n').length} lines`);
console.log(`[build] modules: ${files.join(', ')}`);