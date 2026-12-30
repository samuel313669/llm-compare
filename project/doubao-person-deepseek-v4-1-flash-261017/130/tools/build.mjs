// Build script: bundles src/* into the single self-contained index.html
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = (p) => resolve(root, 'src', p);
const read = (p) => readFileSync(src(p), 'utf8');

const css = existsSync(src('styles.css')) ? read('styles.css') : '';
const body = existsSync(src('body.html')) ? read('body.html') : '<div id="app">TetriEvo AI</div>';

const scripts = [
  ['engine-js', 'engine.js'],
  ['ai-js', 'ai.js'],
  ['evolution-js', 'evolution.js'],
  ['ui-js', 'ui.js'],
].filter(([, f]) => existsSync(src(f)));

let scriptTags = '';
for (const [id, file] of scripts) {
  const code = read(file).replace(/<\/script/gi, '<\\/script');
  scriptTags += `\n<script id="${id}">\n${code}\n</script>`;
}

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>TetriEvo AI · 自动游玩俄罗斯方块 AI 与基因权重进化竞技场</title>
<style>
${css}
</style>
</head>
<body>
${body}${scriptTags}
</body>
</html>
`;

writeFileSync(resolve(root, 'index.html'), html, 'utf8');
console.log(`[build] index.html written: ${(html.length / 1024).toFixed(1)} KB, scripts: ${scripts.map(s => s[0]).join(', ')}`);