// 将 src/ 下的模块片段拼装为单文件 index.html
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(resolve(root, p), 'utf8').trim();

// 从鹈鹕片段中拆出远侧腿 / 身体 / 近侧腿，便于按图层顺序穿插自行车曲柄
function splitPelican(svg) {
  const open = (id) => svg.indexOf(`<g id="${id}"`);
  const iFar = open('pl-leg-far');
  const iBody = open('pl-body');
  const iNear = open('pl-leg-near');
  if (iFar < 0 || iBody < 0 || iNear < 0 || !(iFar < iBody && iBody < iNear)) {
    throw new Error('pelican.svg 必须依次包含 #pl-leg-far, #pl-body, #pl-leg-near');
  }
  const head = svg.slice(0, iFar); // <g id="pelican"> + defs
  const tailIdx = svg.lastIndexOf('</g>');
  const legFar = svg.slice(iFar, iBody);
  const body = svg.slice(iBody, iNear);
  const legNear = svg.slice(iNear, tailIdx);
  const defs = head.replace(/^<g id="pelican"[^>]*>/, '');
  return { defs, legFar, body, legNear };
}

// 从自行车片段中拆出远侧曲柄 / 主体 / 近侧曲柄
function splitBicycle(svg) {
  const open = (id) => svg.indexOf(`<g id="${id}"`);
  const iFar = open('bk-crank-far');
  const iRear = open('bk-wheel-rear');
  const iNear = open('bk-crank-near');
  if (iFar < 0 || iRear < 0 || iNear < 0 || !(iFar < iRear && iRear < iNear)) {
    throw new Error('bicycle.svg 必须依次包含 #bk-crank-far, #bk-wheel-rear, ..., #bk-crank-near');
  }
  const head = svg.slice(0, iFar);
  const tailIdx = svg.lastIndexOf('</g>');
  const defs = head.replace(/^<g id="bicycle"[^>]*>/, '');
  return {
    defs,
    crankFar: svg.slice(iFar, iRear),
    main: svg.slice(iRear, iNear),
    crankNear: svg.slice(iNear, tailIdx),
  };
}

const background = read('src/parts/background.svg');
const bgCss = read('src/parts/background.css');
const pl = splitPelican(read('src/parts/pelican.svg'));
const bk = splitBicycle(read('src/parts/bicycle.svg'));
const pageCss = read('src/page.css');
const js = read('src/animation.js');

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>海边公路骑行的鹈鹕 · Pelican on a Bicycle</title>
<style>
${pageCss}

/* ---- background animations ---- */
${bgCss}
</style>
</head>
<body>
<main class="stage">
<svg id="scene" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 700" role="img"
     aria-label="一只鹈鹕正在海边公路上骑自行车">
<title>海边公路骑行的鹈鹕</title>
<desc>纯手写 SVG：鹈鹕坐在自行车上，翅膀扶着车把，脚蹼踩着脚踏；车轮旋转，云朵海浪和公路虚线持续移动。</desc>
${pl.defs}
${bk.defs}
${background}
<g id="rider">
  <g id="pelican">
    ${pl.legFar}
  </g>
  <g id="bicycle">
    ${bk.crankFar}
    ${bk.main}
  </g>
  <g id="pelican-body-layer">
    ${pl.body}
  </g>
  <g id="bicycle-front-layer">
    ${bk.crankNear}
  </g>
  <g id="pelican-near-layer">
    ${pl.legNear}
  </g>
</g>
</svg>
</main>
<script>
${js}
</script>
</body>
</html>
`;

writeFileSync(resolve(root, 'index.html'), html, 'utf8');
console.log(`built index.html (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
