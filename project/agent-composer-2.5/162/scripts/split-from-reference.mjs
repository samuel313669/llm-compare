import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ref = path.resolve(
  root,
  '..',
  'agy-gemini-helium-162-汉字演变六书字源与动态毛笔书法临摹台',
  'index.html'
);
if (!fs.existsSync(ref)) {
  console.error('Reference index.html not found:', ref);
  process.exit(1);
}
const raw = fs.readFileSync(ref, 'utf8');
const styleM = raw.match(/<style>([\s\S]*?)<\/style>/);
const bodyM = raw.match(/<body>([\s\S]*?)<script>/);
const scriptM = raw.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
if (!styleM || !bodyM || !scriptM) {
  console.error('Failed to parse reference HTML');
  process.exit(1);
}
const js = scriptM[1].replace(/^"use strict";\s*/m, '');
const splitRe = /\/\* ={5,}\r?\n \* 5\. AUDIO ENGINE/;
const splitM = splitRe.exec(js);
if (!splitM) {
  console.error('Split marker (audio section) not found');
  process.exit(1);
}
const splitIdx = splitM.index;

const engineFooter = `
/* ===== HANZI_ENGINE_START ===== */
globalThis.__HANZI_ENGINE_EXPORT__ = {
  CHAR_DB,
  ERAS,
  RESAMPLE_N,
  resamplePolyline,
  getResampledChar,
  getMorphedStrokes,
  buildRibbonPath,
  polyLength,
  clamp,
  lerp,
  smoothstep,
};
/* ===== HANZI_ENGINE_END ===== */
`;

const coreJs =
  '"use strict";\n\n' +
  js.slice(0, splitIdx).trimEnd() +
  '\n\n' +
  engineFooter;
const appJs = '"use strict";\n\n' + js.slice(splitIdx).trimEnd();

const head = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>汉字演变 · 六书字源与动态毛笔书法临摹台（HanziOrigin Studio）</title>
  <style>
/*__CSS__*/
  </style>
</head>
<body>
`;

const shell =
  head +
  bodyM[1].trim() +
  '\n<script>\n/*__CORE__*/\n/*__APP__*/\n</script>\n</body>\n</html>\n';

fs.mkdirSync(path.join(root, 'src'), { recursive: true });
fs.writeFileSync(path.join(root, 'src', 'app.css'), styleM[1].trim() + '\n', 'utf8');
fs.writeFileSync(path.join(root, 'src', 'shell.html'), shell, 'utf8');
fs.writeFileSync(path.join(root, 'src', 'core.js'), coreJs, 'utf8');
fs.writeFileSync(path.join(root, 'src', 'app.js'), appJs, 'utf8');
console.log('Split OK — core.js', (Buffer.byteLength(coreJs) / 1024).toFixed(1), 'KB, app.js', (Buffer.byteLength(appJs) / 1024).toFixed(1), 'KB');