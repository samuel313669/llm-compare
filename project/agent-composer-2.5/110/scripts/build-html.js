import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'src');

const order = ['geom.js', 'materials.js', 'presets.js', 'metrics.js', 'audio.js', 'tracer.js'];

function stripImportsExports(code) {
  return code
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^export\s+(const|function|class|async function)/gm, '$1')
    .replace(/^export\s+\{[\s\S]*?\};?\s*$/gm, '')
    .replace(/^export\s+default\s+/gm, '');
}

const bundles = order.map((f) => stripImportsExports(readFileSync(join(srcDir, f), 'utf8'))).join('\n');

let appCode = stripImportsExports(readFileSync(join(srcDir, 'app.js'), 'utf8'));
appCode = appCode.replace(/^export\s+\{[\s\S]*?\};?\s*$/gm, '');

const template = readFileSync(join(srcDir, 'template.html'), 'utf8');
const cssMatch = template.match(/<style>([\s\S]*?)<\/style>/);
const bodyMatch = template.match(/<body>([\s\S]*?)<\/body>/);
const title = 'AcoustiLab — 音乐厅建筑声学射线追踪与混响试听';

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

writeFileSync(join(root, 'AcoustiLab.html'), html, 'utf8');
console.log('Wrote AcoustiLab.html (' + Math.round(html.length / 1024) + ' KB)');