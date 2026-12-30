import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'src');

const order = [
  'elements-data.js',
  'layout.js',
  'phase-heatmap.js',
  'electron.js',
  'compare.js',
];

function stripImportsExports(code) {
  return code
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^export\s+(const|function|class)/gm, '$1')
    .replace(/^export\s+\{[\s\S]*?\};?\s*$/gm, '')
    .replace(/^export\s+default\s+/gm, '');
}

const bundles = order.map((f) => stripImportsExports(readFileSync(join(srcDir, f), 'utf8'))).join('\n');

let appCode = stripImportsExports(readFileSync(join(srcDir, 'app.js'), 'utf8'));
appCode = appCode.replace(/^export\s+\{[\s\S]*?\};?\s*$/gm, '');

const tpl = readFileSync(join(srcDir, 'template.html'), 'utf8');
const cssMatch = tpl.match(/<style>([\s\S]*?)<\/style>/);
const bodyMatch = tpl.match(/<body>([\s\S]*?)<\/body>/);
const title = '交互式化学元素周期表与原子结构实验室';

const bodyInner = bodyMatch[1].replace('<script type="module" src="./app.js"></script>', '');

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <style>${cssMatch[1]}</style>
</head>
<body>
${bodyInner}
<script>
${bundles}
${appCode}
</script>
</body>
</html>
`;

writeFileSync(join(root, 'PeriodicTableLab.html'), html, 'utf8');
console.log('Wrote PeriodicTableLab.html (' + Math.round(html.length / 1024) + ' KB)');