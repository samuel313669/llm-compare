import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dataJs = fs.readFileSync(path.join(root, '_build/solar-terms-data.js'), 'utf8')
  .replace('const SOLAR_TERMS_DATA', 'const SOLAR_TERMS');
const appJs = fs.readFileSync(path.join(root, '_build/app.js'), 'utf8');

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>二十四节气 · 铜金星盘与水墨画卷 · Solar Terms Ink Pavilion</title>
  <style>
${fs.readFileSync(path.join(root, '_build/styles.css'), 'utf8')}
  </style>
</head>
<body>
${fs.readFileSync(path.join(root, '_build/markup.html'), 'utf8')}
  <script>
${dataJs}
${appJs}
  </script>
</body>
</html>
`;

fs.writeFileSync(path.join(root, 'index.html'), html, 'utf8');
console.log('Built index.html (' + html.length + ' bytes)');