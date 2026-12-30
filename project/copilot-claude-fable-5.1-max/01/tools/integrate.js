// Assemble the single-file HTML from the template + SVG/CSS fragments in src/.
//
//   node tools/integrate.js --preview out.png [--guides] [--t 1.2] [--size 1200x700] [src/a.svg ...]
//        -> builds a temporary HTML (template + given fragments) and screenshots it
//   node tools/integrate.js --write [src/a.svg ...]
//        -> replaces the placeholders inside pelican-bike.html in place (final integration)
//
// Fragment placement is decided by file name:
//   background.svg -> @@BACKGROUND      bike-back.svg -> @@BIKE_BACK      bike-main.svg -> @@BIKE_MAIN
//   pelican-back.svg -> @@PELICAN_BACK  pelican-front.svg -> @@PELICAN_FRONT   *.css -> @@STYLE_MODULES
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { SCENE, BIKE, PELICAN, pedalAt, solveLeg } from '../tests/spec.js';

const TEMPLATE = path.resolve('pelican-bike.html');
const SLOTS = {
  'background.svg': '<!-- @@BACKGROUND -->',
  'bike-back.svg': '<!-- @@BIKE_BACK -->',
  'pelican-back.svg': '<!-- @@PELICAN_BACK -->',
  'bike-main.svg': '<!-- @@BIKE_MAIN -->',
  'pelican-front.svg': '<!-- @@PELICAN_FRONT -->',
};

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? (args.splice(i, 1), true) : false; };
const opt = (name, def) => { const i = args.indexOf(name); if (i < 0) return def; const v = args[i + 1]; args.splice(i, 2); return v; };

const previewOut = opt('--preview', null);
const write = flag('--write');
const guides = flag('--guides');
const time = opt('--t', '0');
const [w, h] = opt('--size', '1200x700').split('x');
const files = args.length ? args : ['background', 'bike-back', 'pelican-back', 'bike-main', 'pelican-front']
  .map((n) => `src/${n}.svg`).concat(['src/background.css', 'src/bike.css', 'src/pelican.css']).filter(existsSync);

let doc = readFileSync(TEMPLATE, 'utf8');
const css = [];
for (const f of files) {
  const base = path.basename(f);
  const content = readFileSync(f, 'utf8').trim();
  if (base.endsWith('.css')) { css.push(`/* ---- ${base} ---- */\n${content}`); continue; }
  const slot = SLOTS[base];
  if (!slot) throw new Error(`Unknown fragment ${f}; expected one of ${Object.keys(SLOTS).join(', ')}`);
  if (!doc.includes(slot)) throw new Error(`Template has no slot ${slot}`);
  doc = doc.replace(slot, write ? content : `${content}\n  ${slot}`);
}
if (css.length) doc = doc.replace('/* @@STYLE_MODULES */', css.join('\n') + (write ? '' : '\n  /* @@STYLE_MODULES */'));

if (guides) doc = doc.replace('</svg>', guideLayer() + '\n</svg>');

if (write) {
  writeFileSync(TEMPLATE, doc);
  console.log(`Integrated ${files.length} fragment(s) into ${TEMPLATE}`);
} else if (previewOut) {
  const tmpDir = path.resolve('tests/__screenshots__');
  mkdirSync(tmpDir, { recursive: true });
  const tmpHtml = path.join(tmpDir, `_preview-${path.basename(previewOut, path.extname(previewOut))}.html`);
  writeFileSync(tmpHtml, doc);
  const r = spawnSync(process.execPath, ['tools/render.js', tmpHtml, previewOut, w, h, time], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
} else {
  console.log(doc);
}

/** Magenta dashed guide overlay drawn from the spec, so fragments can be checked for alignment. */
function guideLayer() {
  const c = (p, r, extra = '') => `<circle cx="${p[0]}" cy="${p[1]}" r="${r}" ${extra}/>`;
  const dot = (p, label) => `${c(p, 3, 'fill="#ff00aa" stroke="none"')}<text x="${p[0] + 5}" y="${p[1] - 4}" font-size="10" fill="#ff00aa" stroke="none">${label}</text>`;
  const seg = (a, b) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`;
  const nearPedal = pedalAt(BIKE.crankPhase0Deg);
  const farPedal = pedalAt(BIKE.crankPhase0Deg + 180);
  const ankle = (p) => [p[0] + PELICAN.ankleOffset[0], p[1] + PELICAN.ankleOffset[1]];
  const legN = solveLeg(PELICAN.hip, ankle(nearPedal));
  const legF = solveLeg(PELICAN.hip, ankle(farPedal));
  const out = [];
  out.push(`<g id="guides" fill="none" stroke="#ff00aa" stroke-width="1" stroke-dasharray="4 3" opacity="0.9" font-family="monospace">`);
  out.push(`<line x1="0" y1="${SCENE.groundY}" x2="1200" y2="${SCENE.groundY}"/>`);
  for (const y of [SCENE.horizonY, SCENE.seaBottomY, SCENE.roadTopY, SCENE.roadBottomY, SCENE.dashY]) out.push(`<line x1="0" y1="${y}" x2="1200" y2="${y}" opacity="0.4"/>`);
  out.push(c(BIKE.rearHub, BIKE.wheelR), c(BIKE.frontHub, BIKE.wheelR), c(BIKE.rearHub, BIKE.rimR), c(BIKE.frontHub, BIKE.rimR));
  out.push(c(BIKE.bb, BIKE.crankLen), c(BIKE.bb, BIKE.chainringR), c(BIKE.rearHub, BIKE.cogR));
  out.push(seg(BIKE.bb, BIKE.seatCluster), seg(BIKE.seatCluster, BIKE.headTubeTop), seg(BIKE.headTubeTop, BIKE.headTubeBottom), seg(BIKE.bb, BIKE.headTubeBottom),
    seg(BIKE.bb, BIKE.rearHub), seg(BIKE.seatCluster, BIKE.rearHub), seg(BIKE.headTubeBottom, BIKE.frontHub), seg(BIKE.seatCluster, BIKE.seatPostTop),
    seg(BIKE.headTubeTop, BIKE.steererTop), seg(BIKE.steererTop, BIKE.barClamp), seg(BIKE.barClamp, BIKE.grip), seg(BIKE.bb, nearPedal), seg(BIKE.bb, farPedal));
  out.push(seg(PELICAN.hip, legN.knee), seg(legN.knee, ankle(nearPedal)), seg(PELICAN.hip, legF.knee), seg(legF.knee, ankle(farPedal)));
  out.push(`<ellipse cx="${PELICAN.bodyCenter[0]}" cy="${PELICAN.bodyCenter[1]}" rx="${PELICAN.bodyRx}" ry="${PELICAN.bodyRy}"/>`);
  out.push(c(PELICAN.headCenter, PELICAN.headR), c(PELICAN.eye, PELICAN.eyeR));
  out.push(seg(PELICAN.beakBase, PELICAN.beakTip), seg(PELICAN.neckBase, PELICAN.headCenter), seg(PELICAN.shoulder, BIKE.grip));
  const labels = { RH: BIKE.rearHub, FH: BIKE.frontHub, BB: BIKE.bb, SC: BIKE.seatCluster, SP: BIKE.seatPostTop, ST: BIKE.saddleTop, HTT: BIKE.headTubeTop, HTB: BIKE.headTubeBottom,
    HB: BIKE.barClamp, G: BIKE.grip, HIP: PELICAN.hip, HEAD: PELICAN.headCenter, EYE: PELICAN.eye, BEAK: PELICAN.beakTip, POUCH: PELICAN.pouchBottom, TAIL: PELICAN.tailTip,
    NECK: PELICAN.neckBase, SHOULDER: PELICAN.shoulder, PEDAL_N: nearPedal, PEDAL_F: farPedal, KNEE_N: legN.knee, KNEE_F: legF.knee };
  for (const [k, p] of Object.entries(labels)) out.push(dot(p, k));
  out.push('</g>');
  return out.join('\n  ');
}
