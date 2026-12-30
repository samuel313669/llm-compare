import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const templatePath = join(root, 'index.template.html');
const outPath = join(root, 'index.html');

const engine = readFileSync(join(root, 'src', 'engine.mjs'), 'utf8');
const ui = readFileSync(join(root, 'src', 'app.mjs'), 'utf8');

let html = readFileSync(templatePath, 'utf8');
const engineBlock = `<script id="engine-script">\n${engine}\n</script>\n`;
const uiBlock = `<script id="ui-script">\n${ui}\n</script>\n`;

if (!html.includes('<!-- INLINE_ENGINE -->') || !html.includes('<!-- INLINE_UI -->')) {
  throw new Error('index.template.html 缺少 INLINE_ENGINE / INLINE_UI 占位符');
}

// 使用函数作为 replacement，避免引擎代码中的 $' / $& 等被误解析
html = html.replace(/<!-- INLINE_ENGINE -->\r?\n?/, () => engineBlock);
html = html.replace(/<!-- INLINE_UI -->\r?\n?/, () => uiBlock);

writeFileSync(outPath, html, 'utf8');
console.log('Built index.html from src/engine.mjs + src/app.mjs');