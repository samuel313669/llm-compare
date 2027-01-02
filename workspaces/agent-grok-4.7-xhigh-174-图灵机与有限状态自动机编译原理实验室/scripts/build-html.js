const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const css = read('src/studio.css');
const body = read('src/studio-body.html');
const automata = read('src/automata-engine.js');
const automataPresets = read('src/automata-presets.js');
const turing = read('src/turing-engine.js');
const turingPresets = read('src/turing-presets.js');
const ui = read('src/studio-ui.js');

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>图灵机与有限状态自动机编译原理实验室 · Automata Studio</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect x='2' y='2' width='28' height='28' rx='7' fill='%23102033' stroke='%2338bdf8' stroke-width='1.4'/%3E%3Ccircle cx='11' cy='16' r='4.2' fill='none' stroke='%237dd3fc' stroke-width='1.6'/%3E%3Ccircle cx='21' cy='16' r='4.2' fill='none' stroke='%2334d399' stroke-width='1.6'/%3E%3C/svg%3E">
<style>
${css}
</style>
</head>
<body>
${body}
<script>
${automata}
${automataPresets}
${turing}
${turingPresets}
${ui}
</script>
</body>
</html>
`;

fs.writeFileSync(path.join(root, 'index.html'), html);
console.log('built index.html', html.length, 'chars');
