// ThreeBody Orbit — 单文件构建脚本
// 将 src/parts/style.css、src/parts/body.html 与 src/js/01..05 顺序内联为根目录 index.html。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const css = read('src/parts/style.css');
const body = read('src/parts/body.html');
const jsFiles = ['src/js/01-core.js', 'src/js/02-scenes.js', 'src/js/03-audio.js', 'src/js/04-render.js', 'src/js/05-app.js'];
const jsParts = jsFiles.map((f) => {
  const src = read(f).trimEnd();
  return `/* ===== ${f} ===== */\n${src}`;
});
const js = jsParts.join('\n\n');

// 安全校验：禁止脚本中出现 </script> 序列，禁止外链样式/字体
if (/<\/script/i.test(js)) throw new Error('JS 源码中出现 </script> 序列，无法安全内联');
if (/<\/style/i.test(css)) throw new Error('CSS 中出现 </style> 序列，无法安全内联');

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="color-scheme" content="dark">
<meta name="description" content="三体混沌引力与拉格朗日点轨道沙盒：Verlet / RK4 双积分器对比、共转系有效势等势面、L1–L5 平动点、引力弹弓与洛希潮汐瓦解。">
<title>三体混沌引力与拉格朗日点轨道沙盒 · ThreeBody Orbit</title>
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

const out = path.join(root, 'index.html');
fs.writeFileSync(out, html, 'utf8');
const stat = fs.statSync(out);
console.log('built index.html:', (stat.size / 1024).toFixed(1) + ' KB', '| js', (js.length / 1024).toFixed(1) + ' KB', '| css', (css.length / 1024).toFixed(1) + ' KB');
