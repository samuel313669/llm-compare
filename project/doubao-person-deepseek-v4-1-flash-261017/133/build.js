const fs = require('fs');
const path = require('path');

const root = __dirname;
const css = fs.readFileSync(path.join(root, 'src', 'styles.css'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'shell.html'), 'utf8');
const jsDir = path.join(root, 'src', 'js');
const files = fs.readdirSync(jsDir).filter((f) => f.endsWith('.js')).sort();
const js = files.map((f) => `\n/* ===== ${f} ===== */\n${fs.readFileSync(path.join(jsDir, f), 'utf8')}`).join('\n');

const html = `<!DOCTYPE html>
<html lang="zh-CN" data-theme="light">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light dark">
<title>DataDeck BI · 交互式商业分析仪表盘</title>
<style>
${css}
</style>
</head>
<body>
${shell}
<script>
(function () {
'use strict';
${js}
})();
</script>
</body>
</html>
`;

if (js.includes('</script>')) throw new Error('JS contains a literal closing script tag');
fs.writeFileSync(path.join(root, 'index.html'), html, 'utf8');
console.log(`Built index.html (${(Buffer.byteLength(html, 'utf8') / 1024).toFixed(1)} KB) from ${files.length} JS modules`);