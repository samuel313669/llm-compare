import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'src');

const order = ['geom.js', 'dispersion.js', 'optics.js', 'elements.js', 'tracer.js'];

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

const cssMatch = readFileSync(join(srcDir, 'template.html'), 'utf8').match(/<style>([\s\S]*?)<\/style>/);
const bodyMatch = readFileSync(join(srcDir, 'template.html'), 'utf8').match(/<body>([\s\S]*?)<\/body>/);
const title = 'RayOptics Lab — 2D 光学射线追踪与三棱镜色散实验台';

const bodyInner = bodyMatch[1].replace('<script type="module" src="./bundle.js"></script>', '');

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

writeFileSync(join(root, 'RayOpticsLab.html'), html, 'utf8');
console.log('Wrote RayOpticsLab.html (' + Math.round(html.length / 1024) + ' KB)');