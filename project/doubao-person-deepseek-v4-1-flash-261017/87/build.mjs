import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(root, 'src');
const jsDir = path.join(srcDir, 'js');

const template = fs.readFileSync(path.join(srcDir, 'index.template.html'), 'utf8');
const css = fs.readFileSync(path.join(srcDir, 'style.css'), 'utf8');
const jsFiles = fs.readdirSync(jsDir).filter((f) => f.endsWith('.js')).sort();
if (!jsFiles.length) throw new Error('src/js 下没有找到 JS 模块');

const jsParts = jsFiles.map((f) => `/* ---- ${f} ---- */\n${fs.readFileSync(path.join(jsDir, f), 'utf8').trimEnd()}`);
const script = `(function () {\n"use strict";\n${jsParts.join('\n\n')}\n})();`;

if (script.includes('</script>')) {
  throw new Error('脚本中出现 </script>，会破坏内联单文件结构');
}

let html = template.replace('/*__STYLE__*/', () => css).replace('/*__SCRIPT__*/', () => script);

// 静态守卫：禁止外链脚本/样式/图片与占位符
const forbidden = [
  { re: /<script[^>]+\bsrc\s*=/i, msg: '出现外链 <script src>' },
  { re: /<link[^>]+\bhref\s*=/i, msg: '出现外链 <link href>' },
  { re: /\bTODO\b|\bPLACEHOLDER\b|占位符|待实现|待补全/, msg: '出现占位符或 TODO 文本' },
];
for (const f of forbidden) {
  if (f.re.test(html)) throw new Error('单文件自包含检查失败：' + f.msg);
}

const outPath = path.join(root, 'index.html');
fs.writeFileSync(outPath, html, 'utf8');
const bytes = Buffer.byteLength(html, 'utf8');
const kb = (bytes / 1024).toFixed(1);
console.log(`已生成 index.html：${jsFiles.length} 个 JS 模块（${jsFiles.join(', ')}），${kb} KB`);