import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFile(path.join(root, rel), 'utf8');

const [template, styles, core, app] = await Promise.all([
  read('src/index.template.html'),
  read('src/styles.css'),
  read('src/core.js'),
  read('src/app.js'),
]);

const parts = {
  '/*__STYLES__*/': styles,
  '/*__CORE__*/': core,
  '/*__APP__*/': app,
};

let html = template;
for (const [token, content] of Object.entries(parts)) {
  if (!template.includes(token)) {
    throw new Error(`模板缺少占位符 ${token}`);
  }
  if (/<\/script/i.test(content) && token !== '/*__STYLES__*/') {
    throw new Error(`内联脚本中包含 </script 序列（${token}）`);
  }
  html = html.split(token).join(content);
}

const forbidden = [
  /<script[^>]+\bsrc\s*=/i,
  /<link[^>]+\bhref\s*=\s*["']?https?:/i,
  /@import\s+(url\()?["']?https?:/i,
  /url\(\s*["']?https?:/i,
];
for (const re of forbidden) {
  if (re.test(html)) throw new Error(`构建产物包含外部依赖：${re}`);
}

await writeFile(path.join(root, 'index.html'), html, 'utf8');
console.log(`[build] index.html generated (${(Buffer.byteLength(html, 'utf8') / 1024).toFixed(1)} KB)`);
