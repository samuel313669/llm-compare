'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const ref = path.join(
  root,
  '..',
  'agent-grok-4.7-xhigh-127-核反应堆压水堆热工水力控制仿真',
  'index.html'
);
const html = fs.readFileSync(ref, 'utf8');
const styleM = html.match(/<style>([\s\S]*?)<\/style>/);
const bodyM = html.match(/<body>([\s\S]*?)<script>/);
const scriptM = html.match(/<script>([\s\S]*?)<\/script>/);
if (!styleM || !bodyM || !scriptM) throw new Error('parse fail');

fs.mkdirSync(path.join(root, 'src'), { recursive: true });
fs.mkdirSync(path.join(root, '.tmp'), { recursive: true });
fs.writeFileSync(path.join(root, 'src', 'styles.css'), styleM[1]);

const head = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>CoreGuard PWR · 压水堆热工水力与紧急停堆控制仿真</title>
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='4' fill='%2311161b'/><circle cx='16' cy='16' r='8' fill='%23ff6a2a'/><rect x='14' y='4' width='4' height='10' fill='%23c9a227'/></svg>">
<style>
/*__STYLE__*/
</style>
</head>
<body>
`;
const foot = `
<script>
/*__PHYSICS__*/
/*__APP__*/
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(root, 'src', 'template.html'), head + bodyM[1].trim() + foot);

let app = scriptM[1];
app = app.replace(/^\(function \(\) \{\s*"use strict";\s*/, '').replace(/\}\)\(\);\s*$/, '');
fs.writeFileSync(path.join(root, '.tmp', 'extracted-app.js'), app);
console.log('extracted app', app.length, 'bytes');