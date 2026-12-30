// Worlds 01–06:
// 01 Red-Black Collage | 02 Interstellar Railway | 03 Fantasy Adventure
// 04 Bright Campus     | 05 Galgame Art         | 06 Chibi

import {
  FONTS, STAGE_W, STAGE_H, clamp, lerp, invLerp, smoothstep,
  easeOutCubic, easeInCubic, easeInOutCubic, easeOutBack, easeOutBounce,
  stepped, integratePhase, mulberry32,
} from './constants.js';
import { g, path, rect, circle, ellipse, line, polyline, polygon, text } from './svg_util.js';
import {
  solveKneeIK, drawSpokedWheel, drawEnvelope, drawTitleCard,
  drawPostmark, drawPaperAirplane,
} from './pelican_rig.js';

// Helper for crisp cutout/styled side pelican riding a bike with custom rig styling
function drawStyledBikePelican(parent, x, y, scale, pedalPhase, opts = {}) {
  const {
    bodyFill = '#FAF7F0', stroke = '#111111', strokeW = 3,
    beakFill = '#E7A33A', pouchFill = '#F2B84B', legColor = '#D98630',
    rimColor = stroke, spokeColor = stroke, tireW = 5, wheelFill = 'none',
    headRatio = 1, cape = false, lantern = false, halo = false,
    glider = 0, facing = 1, hasEnvelope = true, envOpts = {},
    rimHighlight = null, starDust = false, wheelFilter = null,
    pelicanFilter = null, legWiggle = false, scarf = false,
    frameColor = stroke, frameW = 4.5, seatColor = stroke,
    headAngle = 0, bodyLean = 0,
  } = opts;

  const root = g({ transform: `translate(${x},${y}) scale(${scale * facing},${scale})`, filter: pelicanFilter }, parent);
  const wR = 46;
  const rx = -68, fx = 68;
  const wheelAng = pedalPhase * Math.PI * 4;
  const crankAng = pedalPhase * Math.PI * 2;
  const bbX = -6, bbY = 4;
  const seatX = -32, seatY = -56;
  const headTubeX = 50, headTubeY = -58;

  // Stardust trail behind rear wheel
  if (starDust) {
    for (let i = 0; i < 10; i++) {
      const dx = -88 - i * 26 - Math.sin(pedalPhase * 12 + i) * 8;
      const dy = wR - 6 - (i % 3) * 10 - Math.cos(pedalPhase * 9 + i) * 6;
      circle(dx, dy, Math.max(1.4, 5 - i * 0.4), {
        fill: i % 2 === 0 ? '#FFE6A8' : '#7FD6FF', opacity: Math.max(0.1, 0.9 - i * 0.08),
      }, root);
    }
  }

  // Glider wings deployed (Fantasy cliff jump!)
  if (glider > 0.02) {
    const gl = g({ transform: `translate(-8,-128) scale(${glider},${glider})`, opacity: Math.min(1, glider * 1.4) }, root);
    path('M -150 -10 Q -60 -66 0 -54 Q 60 -66 150 -10 Q 95 -2 48 -14 Q 0 2 -48 -14 Q -95 -2 -150 -10 Z', {
      fill: '#FFF3D1', stroke: '#9A6C1F', 'stroke-width': 3.5,
    }, gl);
    path('M -128 -12 L 0 -54 L 128 -12 M -64 -26 L 0 -54 L 64 -26', {
      fill: 'none', stroke: '#D8A845', 'stroke-width': 2.5,
    }, gl);
    line(-16, -24, -10, 56, { stroke: '#7A5418', 'stroke-width': 2.6 }, gl);
    line(16, -24, 24, 56, { stroke: '#7A5418', 'stroke-width': 2.6 }, gl);
  }

  // Wheels
  drawSpokedWheel(g({ transform: `translate(${rx},0)` }, root), wR, wheelAng, {
    rimColor, tireWidth: tireW, spokeColor, spokeWidth: 1.8, spokes: 8, fill: wheelFill, filter: wheelFilter,
    markerColor: rimHighlight || beakFill,
  });
  drawSpokedWheel(g({ transform: `translate(${fx},0)` }, root), wR, wheelAng, {
    rimColor, tireWidth: tireW, spokeColor, spokeWidth: 1.8, spokes: 8, fill: wheelFill, filter: wheelFilter,
    markerColor: rimHighlight || beakFill,
  });

  // Frame
  const framePts = [
    [rx, 0, bbX, bbY], [bbX, bbY, seatX, seatY], [rx, 0, seatX, seatY],
    [seatX, seatY, headTubeX, headTubeY], [bbX, bbY, headTubeX, headTubeY],
    [fx, 0, headTubeX, headTubeY], [headTubeX, headTubeY, 44, -84], [44, -84, 62, -80],
  ];
  for (const [x1, y1, x2, y2] of framePts) {
    line(x1, y1, x2, y2, { stroke: frameColor, 'stroke-width': frameW, 'stroke-linecap': 'round' }, root);
    if (rimHighlight) {
      line(x1, y1 - 2, x2, y2 - 2, { stroke: rimHighlight, 'stroke-width': 1.8, opacity: 0.9 }, root);
    }
  }
  ellipse(seatX - 2, seatY - 3, 18, 5, { fill: seatColor, stroke, 'stroke-width': 1.8 }, root);

  // Basket
  polygon('56,-76 92,-76 86,-42 58,-42', { fill: wheelFill === 'none' ? '#EFE8D8' : wheelFill, stroke: frameColor, 'stroke-width': 2.6, 'stroke-linejoin': 'round' }, root);

  if (lantern) {
    const swing = Math.sin(pedalPhase * 8) * 6;
    const lg = g({ transform: `translate(90,-68) rotate(${swing})` }, root);
    line(0, 0, 0, 12, { stroke: '#9A6C1F', 'stroke-width': 2 }, lg);
    circle(0, 22, 18, { fill: '#FFE680', opacity: 0.32, filter: 'url(#fltGlowGold)' }, lg);
    rect(-7, 12, 14, 18, { rx: 4, fill: '#FFF3B0', stroke: '#9A6C1F', 'stroke-width': 2.2 }, lg);
  }

  if (hasEnvelope) {
    drawEnvelope(root, 73, -72, 0.56, -10, envOpts);
  }

  // Legs + Cranks
  const cR = 20;
  const p1x = bbX + Math.cos(crankAng) * cR;
  const p1y = bbY + Math.sin(crankAng) * cR;
  const p2x = bbX + Math.cos(crankAng + Math.PI) * cR;
  const p2y = bbY + Math.sin(crankAng + Math.PI) * cR;
  const hipX = seatX + 4, hipY = seatY - 12;

  if (!legWiggle) {
    const kBack = solveKneeIK(hipX, hipY, p2x, p2y, 40, 38, -1);
    polyline(`${hipX},${hipY} ${kBack.x},${kBack.y} ${p2x},${p2y}`, {
      fill: 'none', stroke: legColor, 'stroke-width': 5.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.72,
    }, root);
  }
  line(bbX, bbY, p2x, p2y, { stroke: frameColor, 'stroke-width': 3, opacity: 0.75 }, root);

  const bob = Math.sin(crankAng * 2) * 4;
  const bg = g({ transform: `translate(0,${bob}) rotate(${bodyLean} -14 -82)` }, root);

  // Adventurer cape / scarf
  if (cape) {
    const wave = Math.sin(pedalPhase * 12) * 14;
    path(`M -2 -102 Q -56 ${-96 + wave * 0.5} -112 ${-72 + wave} Q -84 ${-48 + wave * 0.6} -24 -64 Z`, {
      fill: '#C83B32', stroke: '#6E1914', 'stroke-width': 2.6, 'stroke-linejoin': 'round',
    }, bg);
  }
  if (scarf) {
    const wave = Math.sin(pedalPhase * 14) * 10;
    path(`M 14 -116 Q -34 ${-112 + wave} -76 ${-98 - wave * 0.6}`, {
      fill: 'none', stroke: rimHighlight || '#D91E26', 'stroke-width': 10, 'stroke-linecap': 'round',
    }, bg);
  }

  // Tail
  polygon('-52,-82 -82,-96 -66,-68', { fill: bodyFill, stroke, 'stroke-width': strokeW, 'stroke-linejoin': 'round' }, bg);

  // Torso
  ellipse(-14, -84, 46, 30, { fill: bodyFill, stroke, 'stroke-width': strokeW, transform: 'rotate(-14 -14 -84)' }, bg);
  if (rimHighlight) {
    path('M -52 -96 Q -12 -118 24 -94', { fill: 'none', stroke: rimHighlight, 'stroke-width': 3.5, 'stroke-linecap': 'round' }, bg);
  }

  // Wing
  path('M -18 -86 Q 18 -96 48 -80 Q 12 -64 -18 -78 Z', {
    fill: bodyFill, stroke, 'stroke-width': strokeW * 0.9, 'stroke-linejoin': 'round',
  }, bg);

  // Neck + Head
  const hg = g({ transform: `translate(18,-108) rotate(${headAngle})` }, bg);
  path('M -10 8 Q -2 -26 6 -48', {
    fill: 'none', stroke: bodyFill, 'stroke-width': 22, 'stroke-linecap': 'round',
  }, hg);
  path('M -20 8 Q -12 -26 -2 -48 M 0 8 Q 8 -26 14 -48', {
    fill: 'none', stroke, 'stroke-width': strokeW, 'stroke-linecap': 'round',
  }, hg);
  circle(8, -56, 20 * headRatio, { fill: bodyFill, stroke, 'stroke-width': strokeW }, hg);
  if (rimHighlight) {
    path(`M ${-10 * headRatio} ${-62 * headRatio} A ${20 * headRatio} ${20 * headRatio} 0 0 1 ${22 * headRatio} ${-70 * headRatio}`, {
      fill: 'none', stroke: rimHighlight, 'stroke-width': 3, 'stroke-linecap': 'round',
    }, hg);
  }

  // Halo (Campus world!)
  if (halo) {
    ellipse(8, -89, 26, 7.5, { fill: 'none', stroke: '#7CC6FF', 'stroke-width': 4.5, filter: 'url(#fltGlowCyan)' }, hg);
    ellipse(8, -89, 26, 7.5, { fill: 'none', stroke: '#FFFFFF', 'stroke-width': 1.8 }, hg);
  }

  // Beak & pouch
  const bs = headRatio;
  path(`M ${22 * bs} -52 Q ${54 * bs} -18 ${88 * bs} -44 Q ${68 * bs} -47 ${25 * bs} -52 Z`, {
    fill: pouchFill, stroke, 'stroke-width': strokeW * 0.9, 'stroke-linejoin': 'round',
  }, hg);
  path(`M ${22 * bs} -60 L ${94 * bs} -53 Q ${97 * bs} -47 ${88 * bs} -44 L ${24 * bs} -52 Z`, {
    fill: beakFill, stroke, 'stroke-width': strokeW, 'stroke-linejoin': 'round',
  }, hg);
  circle(15, -59, 4.2 * bs, { fill: stroke === '#FAF7F0' ? '#FAF7F0' : stroke }, hg);
  circle(16.2, -60.5, 1.6 * bs, { fill: rimHighlight || '#FFFFFF' }, hg);

  // Front leg
  if (!legWiggle) {
    const kFront = solveKneeIK(hipX, hipY, p1x, p1y, 40, 38, -1);
    polyline(`${hipX},${hipY + bob * 0.4} ${kFront.x},${kFront.y} ${p1x},${p1y}`, {
      fill: 'none', stroke: legColor, 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    }, root);
  } else {
    // Chibi stubby legs dangling and wiggling above pedals!
    const wig = Math.sin(crankAng * 3) * 14;
    line(hipX, hipY + 12, hipX + wig, hipY + 34, { stroke: legColor, 'stroke-width': 7, 'stroke-linecap': 'round' }, root);
    line(hipX + 10, hipY + 12, hipX + 10 - wig, hipY + 34, { stroke: legColor, 'stroke-width': 7, 'stroke-linecap': 'round' }, root);
  }
  circle(bbX, bbY, 8, { fill: bodyFill, stroke: frameColor, 'stroke-width': 2.5 }, root);
  line(bbX, bbY, p1x, p1y, { stroke: frameColor, 'stroke-width': 3.2 }, root);
  return root;
}

// ============================================================================
// WORLD 01: 红黑拼贴风 (Red-Black Collage)
// Strictly Red (#D91E26), Black (#111111), White (#FAF7F0). Dutch angle -11 deg.
// ============================================================================
export function renderCollage(layer, t, world) {
  const stepT = stepped(t, 6); // Stop-motion poster feel
  const speed = (s) => (s > 3.1 && s < 4.15 ? 0.12 : 1.05);
  const phase = integratePhase(stepT, speed);

  rect(0, 0, STAGE_W, STAGE_H, { fill: '#111111' }, layer);

  // Diagonal burst rays (red/black/white only!)
  const rayG = g({ transform: 'translate(960,540)' }, layer);
  for (let i = 0; i < 18; i++) {
    const a1 = (i * 20 - 11 + stepT * 4) * (Math.PI / 180);
    const a2 = a1 + (9 * Math.PI) / 180;
    polygon(`0,0 ${Math.cos(a1) * 1400},${Math.sin(a1) * 1400} ${Math.cos(a2) * 1400},${Math.sin(a2) * 1400}`, {
      fill: i % 3 === 0 ? '#D91E26' : i % 3 === 1 ? '#111111' : '#FAF7F0',
      opacity: i % 3 === 2 ? 0.14 : 0.92,
    }, rayG);
  }

  // Torn white poster diagonal slab
  polygon('-80,260 2020,20 2060,420 -80,690', { fill: '#FAF7F0', stroke: '#111111', 'stroke-width': 5 }, layer);
  polygon('-40,680 1980,360 1980,1140 -40,1140', { fill: '#D91E26' }, layer);

  // Sharp cutout city rooftops along diagonal axis
  const cityG = g({ transform: 'rotate(-11 960 540)' }, layer);
  const roofScroll = -(phase * 220) % 480;
  for (let k = -1; k < 6; k++) {
    const bx = k * 480 + roofScroll;
    polygon(
      `${bx},760 ${bx},540 ${bx + 70},540 ${bx + 90},460 ${bx + 170},460 ${bx + 170},580 ${bx + 240},510 ${bx + 320},510 ${bx + 320},610 ${bx + 390},430 ${bx + 440},430 ${bx + 480},570 ${bx + 480},760`,
      { fill: '#111111' }, cityG,
    );
    rect(bx + 108, 490, 26, 36, { fill: '#FAF7F0' }, cityG);
    rect(bx + 402, 462, 22, 48, { fill: '#D91E26' }, cityG);
  }

  // Crowd holding blank/slogan placards parting for pelican
  for (let i = 0; i < 8; i++) {
    const cx = 140 + i * 225 + (stepT % 0.5) * 8 * (i % 2 ? 1 : -1);
    const cy = 780 + Math.sin(i * 1.9) * 18;
    const tilt = (i % 2 ? -9 : 9) + Math.sin(stepT * 7 + i) * 4;
    const pg = g({ transform: `translate(${cx},${cy}) rotate(${tilt})` }, cityG);
    circle(0, -86, 22, { fill: '#111111', stroke: '#FAF7F0', 'stroke-width': 3 }, pg);
    polygon('-28,-58 28,-58 38,90 -38,90', { fill: i % 2 ? '#111111' : '#FAF7F0', stroke: '#111111', 'stroke-width': 4 }, pg);
    // Placard stick & board
    line(22, -45, 42, -135, { stroke: '#111111', 'stroke-width': 6 }, pg);
    const board = g({ transform: `translate(44,-146) rotate(${i % 2 ? -8 : 7})` }, pg);
    rect(-44, -26, 88, 52, { fill: i % 3 === 0 ? '#FAF7F0' : '#D91E26', stroke: '#111111', 'stroke-width': 4 }, board);
    if (t < 1.8) {
      text(0, 8, ['让道!', '急!', '冲!', '快!', '信!', '送!', '速!', '冲!'][i], {
        fill: i % 3 === 0 ? '#111111' : '#FAF7F0', 'text-anchor': 'middle',
        'font-family': FONTS.sans, 'font-size': 26, 'font-weight': 900,
      }, board);
    }
  }

  // Diagonal road strip + pelican sprinting bottom-left -> top-right
  const roadG = g({ transform: 'rotate(-11 960 540)' }, layer);
  rect(-260, 742, 2480, 120, { fill: '#111111', stroke: '#FAF7F0', 'stroke-width': 6 }, roadG);
  for (let i = -2; i < 14; i++) {
    rect(i * 210 + (-(phase * 260) % 210), 795, 110, 14, { fill: '#FAF7F0' }, roadG);
  }

  // Stepped cutaway close-up panel tucked cleanly lower-right clear of headline!
  const panelIn = smoothstep(0.6, 1.0, t) * (1 - smoothstep(4.9, 5.4, t));
  if (panelIn > 0.01) {
    const pg = g({ transform: `translate(${1625 + (1 - panelIn) * 260},490) rotate(7) scale(0.84)`, opacity: panelIn }, layer);
    polygon('-210,-120 220,-150 180,140 -230,110', { fill: '#FAF7F0', stroke: '#111111', 'stroke-width': 7 }, pg);
    polygon('-195,-105 205,-135 168,124 -212,96', { fill: '#D91E26' }, pg);
    circle(-25, 10, 62, { fill: '#111111', stroke: '#FAF7F0', 'stroke-width': 4 }, pg);
    path('M 24 -8 L 152 -20 Q 130 34 24 22 Z', { fill: '#FAF7F0', stroke: '#111111', 'stroke-width': 5 }, pg);
    circle(8, -2, 11, { fill: '#D91E26' }, pg);
    text(-170, -68, 'CLOSE UP // 急件', { fill: '#FAF7F0', 'font-family': FONTS.mono, 'font-size': 16, 'font-weight': 900 }, pg);
  }

  // Main diagonal pelican sprint
  const rideX = lerp(280, 1680, easeInOutCubic(invLerp(0, 6, t)));
  drawStyledBikePelican(roadG, rideX, 696, 1.55, phase, {
    bodyFill: '#111111', stroke: '#FAF7F0', strokeW: 3.5, beakFill: '#D91E26', pouchFill: '#FAF7F0',
    legColor: '#FAF7F0', rimColor: '#FAF7F0', spokeColor: '#D91E26', tireW: 7, wheelFill: '#111111',
    frameColor: '#FAF7F0', frameW: 6, rimHighlight: '#D91E26', scarf: true,
    envOpts: { fill: '#FAF7F0', stroke: '#111111', accentColor: '#D91E26', strokeWidth: 3 },
  });

  // Event (Bar 2): Wind scatters cutout letters assembling into 「急件·鹈鹕」
  const chars = ['急', '件', '·', '鹈', '鹕'];
  const targets = [580, 740, 880, 1030, 1190];
  const assemble = easeOutBack(invLerp(1.85, 3.1, t));
  if (t > 1.75) {
    const headlineG = g({ transform: 'rotate(-10 900 280)' }, layer);
    chars.forEach((ch, i) => {
      const startX = [120, 1780, 960, 220, 1840][i];
      const startY = [60, 880, -80, 920, 120][i];
      const cx = lerp(startX, targets[i], clamp(assemble));
      const cy = lerp(startY, 278 + (i % 2 ? 12 : -8), clamp(assemble));
      const rot = lerp((i % 2 ? 140 : -160), (i % 2 ? 6 : -7), clamp(assemble));
      const cg = g({ transform: `translate(${cx},${cy}) rotate(${rot})` }, headlineG);
      rect(-62, -62, 124, 124, { fill: i % 2 === 0 ? '#FAF7F0' : '#111111', stroke: '#111111', 'stroke-width': 6 }, cg);
      text(0, 28, ch, {
        fill: i % 2 === 0 ? '#D91E26' : '#FAF7F0', 'text-anchor': 'middle',
        'font-family': FONTS.sans, 'font-size': 82, 'font-weight': 900,
      }, cg);
    });
  }

  // Huge red stamp slamming down onto envelope at t = 3.25s!
  if (t > 3.15) {
    const slam = easeOutBounce(invLerp(3.15, 3.55, t));
    const sy = lerp(-240, 565, slam);
    const sx = lerp(1100, 1030, slam);
    // Impact shockwave ring
    if (t > 3.35 && t < 4.2) {
      const ring = invLerp(3.35, 4.2, t);
      circle(1030, 575, 40 + ring * 260, {
        fill: 'none', stroke: '#FAF7F0', 'stroke-width': Math.max(1, 16 * (1 - ring)), opacity: 1 - ring,
      }, layer);
    }
    const stampG = g({ opacity: clamp(invLerp(3.15, 3.25, t)) }, layer);
    if (t < 4.55) {
      // Stamp plunger descending from offscreen
      rect(sx - 44, sy - 420, 88, 370, { fill: '#111111', stroke: '#FAF7F0', 'stroke-width': 4 }, stampG);
    }
    drawPostmark('collage', stampG, sx, sy, t > 4.5 ? 1.45 : 2.3, -12);
  }

  // Jagged red star cutouts
  [[190, 220, 42], [1740, 820, 54], [1560, 140, 36]].forEach(([sx, sy, sr], idx) => {
    const pts = [];
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI) / 7 + stepT * (idx % 2 ? 0.5 : -0.5);
      const r = i % 2 === 0 ? sr : sr * 0.45;
      pts.push(`${sx + Math.cos(a) * r},${sy + Math.sin(a) * r}`);
    }
    polygon(pts.join(' '), { fill: idx === 1 ? '#FAF7F0' : '#D91E26', stroke: '#111111', 'stroke-width': 3 }, layer);
  });

  drawTitleCard(layer, world, {
    x: 62, y: 50, bg: '#111111', fg: '#FAF7F0', accent: '#D91E26', border: '#FAF7F0', skew: -10, radius: 0,
  });
}

// ============================================================================
// WORLD 02: 星际列车风 (Interstellar Railway)
// Star chart & glowing track spanning cosmic sea. Wide parallel tracking shot.
// ============================================================================
export function renderStarRail(layer, t, world) {
  const phase = integratePhase(t, () => 1.0);
  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#gradSpaceSky)' }, layer);

  // Parallax starfield + golden constellation lines
  const rng = mulberry32(202602);
  for (let i = 0; i < 110; i++) {
    const depth = (i % 3) + 1;
    const bx = ((rng() * 2400 - phase * depth * 55) % 2400 + 2400) % 2400 - 200;
    const by = rng() * 980;
    const r = depth * 0.9 + rng() * 1.4;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 2.2 + i));
    circle(bx, by, r, { fill: i % 5 === 0 ? '#FFE6A8' : '#CFE6FF', opacity: tw }, layer);
  }

  // Constellation arcs & star chart reticle
  const constG = g({ stroke: '#F4C869', 'stroke-width': 1.2, fill: 'none', opacity: 0.42 }, layer);
  circle(960, 540, 490, { 'stroke-dasharray': '6,10' }, constG);
  circle(960, 540, 340, { opacity: 0.25 }, constG);
  polyline('210,190 360,130 510,210 640,145 780,220', {}, constG);
  [[210, 190], [360, 130], [510, 210], [640, 145], [780, 220]].forEach(([cx, cy]) => {
    circle(cx, cy, 4.5, { fill: '#FFE6A8', stroke: 'none' }, constG);
  });

  // Ringed planet background
  const pl = g({ transform: `translate(${1560 - phase * 18},270)` }, layer);
  circle(0, 0, 128, { fill: '#1D2C59', stroke: '#F4C869', 'stroke-width': 2 }, pl);
  path('M -110 -20 Q 0 25 110 -20', { fill: 'none', stroke: '#4A6FA5', 'stroke-width': 16, opacity: 0.4 }, pl);
  ellipse(0, 0, 210, 38, { fill: 'none', stroke: '#F4C869', 'stroke-width': 5, opacity: 0.72, transform: 'rotate(-16)' }, pl);

  // Subtle Easter egg: cross-style paper airplane gliding in upper starfield!
  const planeX = lerp(-120, 2040, invLerp(0.4, 5.4, t));
  drawPaperAirplane(layer, planeX, 170 + Math.sin(t * 2.5) * 24, 0.85, -8, '#FAF7F0', '#D91E26');

  // Glowing horizontal orbital tracks
  line(0, 622, STAGE_W, 622, { stroke: 'url(#gradStarTrack)', 'stroke-width': 8, filter: 'url(#fltGlowGold)' }, layer);
  line(0, 636, STAGE_W, 636, { stroke: '#7FD6FF', 'stroke-width': 2.5, opacity: 0.75 }, layer);
  line(0, 818, STAGE_W, 818, { stroke: '#F4C869', 'stroke-width': 5, filter: 'url(#fltGlowGold)' }, layer);
  for (let i = 0; i < 24; i++) {
    const sx = ((i * 110 - phase * 320) % 2400 + 2400) % 2400 - 200;
    line(sx, 622, sx - 24, 652, { stroke: '#F4C869', 'stroke-width': 2, opacity: 0.4 }, layer);
  }

  // Interstellar Train running parallel
  const trainX = lerp(-960, 240, easeOutCubic(invLerp(0, 2.2, t))) + (t > 4.4 ? (t - 4.4) * 260 : 0);
  const trG = g({ transform: `translate(${trainX},418)` }, layer);
  for (let car = 0; car < 3; car++) {
    const cx = car * 420;
    rect(cx, 0, 396, 186, { rx: car === 2 ? 48 : 16, fill: '#0F1B3D', stroke: '#F4C869', 'stroke-width': 3 }, trG);
    rect(cx + 12, 16, 372, 14, { fill: '#1C2E66' }, trG);
    // Warm lit windows with passenger silhouettes turning to look at pelican!
    for (let w = 0; w < 5; w++) {
      const wx = cx + 32 + w * 68;
      rect(wx, 52, 48, 68, { rx: 8, fill: '#FFE29B', stroke: '#F4C869', 'stroke-width': 2 }, trG);
      // Passenger appears & leans closer during climax
      const lean = smoothstep(1.6, 2.4, t);
      circle(wx + 24, 92 + lean * 8, 12, { fill: '#22335C' }, trG);
      rect(wx + 12, 104 + lean * 4, 24, 16, { rx: 4, fill: '#22335C' }, trG);
    }
    line(cx + 16, 152, cx + 380, 152, { stroke: '#F4C869', 'stroke-width': 2.5 }, trG);
    if (car < 2) rect(cx + 396, 98, 24, 28, { fill: '#F4C869', opacity: 0.7 }, trG);
  }
  // Golden headlight beam
  polygon('1235,510 1760,420 1760,620', { fill: '#FFE6A8', opacity: 0.16 }, layer);

  // Conductor leaning out with ticket punch (2.2s–4.2s)
  const leanOut = smoothstep(2.0, 2.6, t) * (1 - smoothstep(4.2, 4.7, t));
  if (leanOut > 0.02) {
    const condX = trainX + 780;
    const condY = 532 + leanOut * 90;
    const cg = g({ transform: `translate(${condX},${condY})` }, layer);
    circle(0, -14, 18, { fill: '#12224A', stroke: '#F4C869', 'stroke-width': 2.5 }, cg);
    rect(-18, -32, 36, 11, { rx: 3, fill: '#F4C869' }, cg); // conductor cap
    line(0, 6, 40, 88 * leanOut, { stroke: '#F4C869', 'stroke-width': 6, 'stroke-linecap': 'round' }, cg);
    // Silver star ticket puncher clipping down
    const snip = Math.abs(Math.sin(invLerp(2.8, 3.2, t) * Math.PI));
    circle(42, 92 * leanOut, 14 + snip * 8, { fill: 'none', stroke: '#FFE6A8', 'stroke-width': 3.5 }, cg);
  }

  // Pelican riding parallel on glowing lower orbital track
  const px = lerp(240, 1080, easeInOutCubic(invLerp(0, 3.2, t))) + lerp(0, 640, easeInOutCubic(invLerp(4.2, 6, t)));
  drawStyledBikePelican(layer, px, 768, 1.38, phase, {
    bodyFill: '#0B1633', stroke: '#F4C869', strokeW: 3, beakFill: '#F4C869', pouchFill: '#1B2D5C',
    legColor: '#F4C869', rimColor: '#FFE6A8', spokeColor: '#7FD6FF', tireW: 4.5, wheelFill: 'none',
    frameColor: '#F4C869', frameW: 3.8, rimHighlight: '#FFE6A8', starDust: true,
    wheelFilter: 'url(#fltGlowGold)',
    envOpts: { fill: '#10214D', stroke: '#F4C869', accentColor: '#7FD6FF', glowFilter: 'url(#fltGlowGold)' },
  });

  // Ticket emerging with star-punched hole!
  if (t > 2.9) {
    const pop = easeOutBack(invLerp(2.9, 3.55, t));
    const tg = g({ transform: `translate(${lerp(940, 1420, smoothstep(3.1, 4.6, t))},${lerp(660, 270, clamp(pop))}) rotate(${lerp(-18, -5, pop)}) scale(${0.5 + pop * 0.72})` }, layer);
    rect(-180, -64, 360, 128, { rx: 10, fill: '#F9EBD0', stroke: '#F4C869', 'stroke-width': 4, filter: 'url(#fltSoftShadow)' }, tg);
    line(-120, -48, -120, 48, { stroke: '#9B7531', 'stroke-width': 2, 'stroke-dasharray': '5,5' }, tg);
    text(20, -14, '星际特快 · 车票', { fill: '#1D2C59', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 20, 'font-weight': 700 }, tg);
    text(20, 26, '终点站：下一种画法', { fill: '#B63228', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 24, 'font-weight': 800 }, tg);
    drawPostmark('starrail', tg, -148, 0, 0.78, 0);
  }

  // Station sign board
  const sSign = g({ transform: 'translate(1480,880)' }, layer);
  rect(0, 0, 350, 74, { rx: 8, fill: '#0C1738', stroke: '#F4C869', 'stroke-width': 2.5 }, sSign);
  text(175, 32, '下一站 · 奇幻山崖', { fill: '#FFE6A8', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 22, 'font-weight': 700 }, sSign);
  text(175, 58, 'PLATFORM 02 · 120 BPM', { fill: '#7FD6FF', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 13 }, sSign);

  drawTitleCard(layer, world, {
    x: 64, y: 52, bg: 'rgba(9,15,36,0.88)', fg: '#FFE6A8', accent: '#F4C869', border: '#F4C869', font: FONTS.serif,
  });
}

// ============================================================================
// WORLD 03: 奇幻冒险金饰风 (Fantasy Adventure)
// Gold filigree border banner. Aerial meadow vista -> cliffside knight -> gliding over lake!
// ============================================================================
export function renderFantasy(layer, t, world) {
  const glideT = invLerp(3.35, 6.0, t);
  const stopSpeed = (s) => (s > 1.8 && s < 2.95 ? 0.08 : 1.0);
  const phase = integratePhase(t, stopSpeed);

  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#gradFantasySky)' }, layer);

  // Soft sunlit clouds & distant mountain castle
  [[320, 190, 1.2], [920, 150, 0.95], [1560, 210, 1.1]].forEach(([cx, cy, cs]) => {
    const cg = g({ transform: `translate(${cx - t * 14},${cy}) scale(${cs})` }, layer);
    ellipse(0, 0, 96, 30, { fill: '#FFFFFF', opacity: 0.88 }, cg);
    ellipse(-42, -16, 48, 28, { fill: '#FFFFFF', opacity: 0.92 }, cg);
    ellipse(38, -20, 56, 30, { fill: '#FFFFFF', opacity: 0.92 }, cg);
  });

  // Distant floating peaks & storybook castle
  polygon('0,620 260,360 520,560 760,320 1060,590 1320,390 1620,610 1920,420 1920,1080 0,1080', { fill: '#79AAD0', opacity: 0.65 }, layer);
  const castle = g({ transform: 'translate(1320,310)' }, layer);
  rect(-75, 40, 150, 120, { fill: '#F7EED6', stroke: '#9A6C1F', 'stroke-width': 2.5 }, castle);
  rect(-95, -20, 38, 180, { fill: '#EFE3C2', stroke: '#9A6C1F', 'stroke-width': 2.5 }, castle);
  rect(57, -20, 38, 180, { fill: '#EFE3C2', stroke: '#9A6C1F', 'stroke-width': 2.5 }, castle);
  rect(-26, -64, 52, 120, { fill: '#FFF7E3', stroke: '#9A6C1F', 'stroke-width': 2.5 }, castle);
  polygon('-106,-20 -76,-84 -46,-20', { fill: '#3B72BD', stroke: '#234473', 'stroke-width': 2.5 }, castle);
  polygon('46,-20 76,-84 106,-20', { fill: '#3B72BD', stroke: '#234473', 'stroke-width': 2.5 }, castle);
  polygon('-38,-64 0,-138 38,-64', { fill: '#D9432F', stroke: '#7A1B14', 'stroke-width': 2.5 }, castle);

  // Rolling emerald meadow & sparkling lake below cliff
  path('M 0 640 Q 480 560 980 650 L 980 1080 L 0 1080 Z', { fill: 'url(#gradFantasyMeadow)' }, layer);
  // Shimmering lake on the right for the gliding vista
  path('M 900 780 Q 1380 730 1920 790 L 1920 1080 L 900 1080 Z', { fill: '#2B87C2' }, layer);
  for (let i = 0; i < 8; i++) {
    rect(1010 + i * 105 + Math.sin(t * 3 + i) * 14, 830 + (i % 3) * 48, 72, 6, { rx: 3, fill: '#A8E4FF', opacity: 0.65 }, layer);
  }

  // Winding golden cliff path
  path('M 0 760 Q 320 670 610 680 Q 820 685 950 648 L 980 1080 L 0 1080 Z', { fill: '#6C563E' }, layer);
  path('M 0 742 Q 330 652 620 660 Q 815 666 955 636', { fill: 'none', stroke: '#E9CFA0', 'stroke-width': 54, 'stroke-linecap': 'round' }, layer);
  path('M 0 742 Q 330 652 620 660 Q 815 666 955 636', { fill: 'none', stroke: '#876335', 'stroke-width': 3, 'stroke-dasharray': '14,18' }, layer);

  // Cliffside Knight (raises lance -> kneels when pelican shows envelope!)
  const kneel = smoothstep(2.55, 3.05, t);
  const kG = g({ transform: `translate(868,${612 + kneel * 24})` }, layer);
  // Shield & armor
  polygon('-22,22 22,22 28,62 -28,62', { fill: '#B8C4D4', stroke: '#3B4859', 'stroke-width': 3 }, kG);
  circle(0, -14, 22, { fill: '#D9E2EC', stroke: '#3B4859', 'stroke-width': 3 }, kG);
  rect(-14, -22, 28, 7, { fill: '#2B3647' }, kG); // visor slit
  path('M -2 -36 Q -18 -64 -42 -48', { fill: '#D9432F', stroke: '#7A1B14', 'stroke-width': 2.5 }, kG); // plume
  // Lance lowers horizontally when pelican shows letter, raises to block early
  const lanceAng = lerp(-8, -82, kneel);
  const lanceG = g({ transform: `translate(-24,6) rotate(${lanceAng})` }, kG);
  line(0, 0, 0, -148, { stroke: '#6E4B23', 'stroke-width': 6 }, lanceG);
  polygon('-10,-148 0,-184 10,-148', { fill: '#E8F0F8', stroke: '#3B4859', 'stroke-width': 2.5 }, lanceG);
  // Speech emblem badge
  if (t > 1.2 && t < 2.65) {
    rect(-68, -108, 136, 40, { rx: 12, fill: '#FFF7E3', stroke: '#D8A845', 'stroke-width': 3 }, kG);
    text(0, -82, '出示通行证!', { fill: '#6E4B23', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 18, 'font-weight': 700 }, kG);
  }

  // Pelican rides winding path -> stops at cliff -> launches with glider across lake!
  const onPath = t < 3.35;
  const px = onPath ? lerp(170, 745, easeInOutCubic(invLerp(0, 3.2, t))) : lerp(745, 1690, easeOutCubic(glideT));
  const py = onPath
    ? lerp(705, 616, easeInOutCubic(invLerp(0, 3.2, t)))
    : lerp(616, 375, glideT) - Math.sin(glideT * Math.PI) * 165;
  const ps = onPath ? lerp(0.82, 1.15, invLerp(0, 2.5, t)) : lerp(1.15, 1.32, glideT);

  drawStyledBikePelican(layer, px, py, ps, phase, {
    bodyFill: '#FFF9EC', stroke: '#4A3821', strokeW: 3, beakFill: '#F29F3D', pouchFill: '#F7C968',
    rimColor: '#6E4B23', spokeColor: '#D8A845', frameColor: '#B8842E', frameW: 5,
    cape: true, lantern: true, glider: glideT > 0 ? easeOutBack(clamp(glideT * 2.2)) : 0,
    envOpts: { fill: '#FFF3D1', stroke: '#9A6C1F', accentColor: '#D8A845' },
  });

  // Escorting V-formation birds when gliding
  if (glideT > 0.05) {
    for (let i = 0; i < 6; i++) {
      const bx = px - 140 - i * 44;
      const by = py - 50 + (i % 2 ? 1 : -1) * (32 + Math.floor(i / 2) * 34) + Math.sin(t * 7 + i) * 10;
      const wing = Math.sin(t * 14 + i) * 12;
      path(`M ${bx - 18} ${by - wing} Q ${bx - 6} ${by - 12} ${bx} ${by} Q ${bx + 6} ${by - 12} ${bx + 18} ${by - wing}`, {
        fill: 'none', stroke: '#FFF7E3', 'stroke-width': 3.5, 'stroke-linecap': 'round',
      }, layer);
    }
  }

  // Wax seal stamp pops in center-top
  if (t > 2.6) {
    const sp = easeOutBack(invLerp(2.6, 3.2, t));
    drawPostmark('fantasy', layer, lerp(780, 1460, smoothstep(3.6, 5.2, t)), lerp(480, 260, smoothstep(3.6, 5.2, t)), 1.35 * sp, -8);
  }

  // Ornate golden filigree frame wrapping entire banner!
  rect(18, 18, STAGE_W - 36, STAGE_H - 36, { fill: 'none', stroke: 'url(#gradGoldFrame)', 'stroke-width': 24, rx: 14 }, layer);
  rect(38, 38, STAGE_W - 76, STAGE_H - 76, { fill: 'none', stroke: '#FFF0B8', 'stroke-width': 2.5, rx: 10 }, layer);
  // Corner elemental medallions (Fire / Water / Wind / Earth)
  const corners = [[54, 54, '#D9432F', '火'], [STAGE_W - 54, 54, '#3B8FD2', '水'], [54, STAGE_H - 54, '#5CA843', '风'], [STAGE_W - 54, STAGE_H - 54, '#D8A845', '土']];
  corners.forEach(([cx, cy, col, sym]) => {
    circle(cx, cy, 32, { fill: '#2B2014', stroke: '#F4CE71', 'stroke-width': 4 }, layer);
    circle(cx, cy, 22, { fill: col }, layer);
    text(cx, cy + 8, sym, { fill: '#FFF7E3', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 22, 'font-weight': 800 }, layer);
  });

  drawTitleCard(layer, world, {
    x: 112, y: 58, bg: 'rgba(46,32,16,0.9)', fg: '#FFF5DA', accent: '#D8A845', border: '#F4CE71', font: FONTS.serif,
  });
}

// ============================================================================
// WORLD 04: 清爽蓝白校园风 (Bright Campus)
// Rounded translucent UI panels. Front slightly-high angle riding toward camera!
// ============================================================================
export function renderCampus(layer, t, world) {
  const stopSpeed = (s) => (s > 1.9 && s < 3.4 ? 0.05 : 1.0);
  const phase = integratePhase(t, stopSpeed);
  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#gradCampusSky)' }, layer);

  // Elevated light rail viaduct & sky bridge across clean academy city
  rect(0, 290, STAGE_W, 24, { fill: '#FFFFFF', opacity: 0.9 }, layer);
  const railX = lerp(-400, 1980, invLerp(0, 6, t));
  rect(railX, 244, 380, 44, { rx: 14, fill: '#FFFFFF', stroke: '#3E9BFF', 'stroke-width': 3 }, layer);
  for (let i = 0; i < 6; i++) rect(railX + 24 + i * 56, 256, 38, 18, { rx: 4, fill: '#8CC8FF' }, layer);

  // Crisp white campus buildings flanking left & right
  rect(0, 350, 540, 360, { fill: '#F7FBFF', stroke: '#C8E1FA', 'stroke-width': 3 }, layer);
  rect(1380, 350, 540, 360, { fill: '#F7FBFF', stroke: '#C8E1FA', 'stroke-width': 3 }, layer);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      rect(46 + c * 114, 396 + r * 86, 80, 48, { rx: 6, fill: '#B6DCFF' }, layer);
      rect(1426 + c * 114, 396 + r * 86, 80, 48, { rx: 6, fill: '#B6DCFF' }, layer);
    }
  }
  // School gate pillars + clock arch
  rect(560, 420, 82, 260, { rx: 10, fill: '#FFFFFF', stroke: '#89C0F5', 'stroke-width': 3 }, layer);
  rect(1278, 420, 82, 260, { rx: 10, fill: '#FFFFFF', stroke: '#89C0F5', 'stroke-width': 3 }, layer);
  circle(960, 440, 44, { fill: '#FFFFFF', stroke: '#3E9BFF', 'stroke-width': 5 }, layer);
  line(960, 440, 960, 412, { stroke: '#1E3A5F', 'stroke-width': 4, 'stroke-linecap': 'round' }, layer);
  line(960, 440, 982, 448, { stroke: '#FF9F68', 'stroke-width': 3.5, 'stroke-linecap': 'round' }, layer);

  // Perspective courtyard ground coming straight toward viewer
  polygon('560,680 1360,680 1920,1080 0,1080', { fill: '#F0F7FF' }, layer);
  polygon('690,680 1230,680 1560,1080 360,1080', { fill: '#DCEBFF' }, layer);
  for (let i = 0; i < 6; i++) {
    const p = ((i / 6) + phase * 0.25) % 1;
    const y = lerp(690, 1080, p * p);
    const x1 = lerp(690, 360, p * p);
    const x2 = lerp(1230, 1560, p * p);
    line(x1, y, x2, y, { stroke: '#FFFFFF', 'stroke-width': 3 + p * 6, opacity: 0.7 }, layer);
  }

  // Crowd of cheerful students pouring out holding up smartphones (after t=3.2s)
  const crowdPop = easeOutBack(invLerp(3.1, 4.0, t));
  if (crowdPop > 0.02) {
    [[430, 740], [520, 790], [630, 760], [1310, 760], [1420, 795], [1520, 745]].forEach(([sx, sy], i) => {
      const sg = g({ transform: `translate(${sx},${sy + (1 - crowdPop) * 80})`, opacity: clamp(crowdPop) }, layer);
      circle(0, -56, 20, { fill: '#FFE2CC', stroke: '#2F4D73', 'stroke-width': 2.5 }, sg);
      polygon('-26,-32 26,-32 34,54 -34,54', { fill: i % 2 ? '#FFFFFF' : '#3E9BFF', stroke: '#2F4D73', 'stroke-width': 2.5 }, sg);
      // Raised smartphone taking photos
      rect(i < 3 ? 22 : -36, -68, 16, 26, { rx: 3, fill: '#22334C', stroke: '#8CC8FF', 'stroke-width': 2 }, sg);
      if (Math.sin(t * 9 + i * 2) > 0.7) {
        circle(i < 3 ? 30 : -28, -60, 12, { fill: '#FFFFFF', opacity: 0.75 }, sg);
      }
    });
  }

  // On-duty hall monitor student raising hand to stop bike (1.6–3.4s)
  const mG = g({ transform: 'translate(1200,726)' }, layer);
  circle(0, -76, 24, { fill: '#FFE2CC', stroke: '#264469', 'stroke-width': 3 }, mG);
  ellipse(0, -108, 22, 6, { fill: 'none', stroke: '#FF9F68', 'stroke-width': 3 }, mG);
  polygon('-30,-48 30,-48 38,68 -38,68', { fill: '#1E3A5F', stroke: '#FFFFFF', 'stroke-width': 2.5 }, mG);
  rect(-36, -18, 20, 12, { rx: 3, fill: '#FF9F68' }, mG); // duty armband
  const armWave = smoothstep(3.2, 3.8, t) * 40;
  line(-26, -34, -92, -62 - armWave, { stroke: '#1E3A5F', 'stroke-width': 12, 'stroke-linecap': 'round' }, mG);

  // FRONT-VIEW pelican riding straight toward camera (completely distinct angle!)
  const approach = easeInOutCubic(invLerp(0, 2.2, t));
  const leave = easeInCubic(invLerp(3.7, 6.0, t));
  const py = lerp(635, 795, approach) + leave * 170;
  const ps = lerp(0.55, 1.38, approach) + leave * 0.52;
  const bob = Math.sin(phase * Math.PI * 4) * 7;

  const fp = g({ transform: `translate(940,${py + bob}) scale(${ps})` }, layer);
  // Shadow
  ellipse(0, 118, 68, 14, { fill: '#2B5B8E', opacity: 0.22 }, fp);
  // Front tire edge-on + fork
  rect(-10, 12, 20, 108, { rx: 10, fill: '#2F4D73', stroke: '#1E3A5F', 'stroke-width': 3 }, fp);
  line(-34, -18, -12, 56, { stroke: '#3E9BFF', 'stroke-width': 8, 'stroke-linecap': 'round' }, fp);
  line(34, -18, 12, 56, { stroke: '#3E9BFF', 'stroke-width': 8, 'stroke-linecap': 'round' }, fp);
  // Handlebar
  line(-86, -26, 86, -26, { stroke: '#1E3A5F', 'stroke-width': 9, 'stroke-linecap': 'round' }, fp);
  // Basket carrying letter
  rect(-44, -22, 88, 52, { rx: 8, fill: '#FFFFFF', stroke: '#3E9BFF', 'stroke-width': 4 }, fp);
  drawEnvelope(fp, 0, -24, 0.72, 2, { fill: '#FFFFFF', stroke: '#3E9BFF', accentColor: '#FF9F68' });
  // Pelican torso & wings facing camera
  ellipse(0, -68, 56, 62, { fill: '#FFFFFF', stroke: '#3E9BFF', 'stroke-width': 4 }, fp);
  ellipse(-56, -48, 22, 42, { fill: '#EAF4FF', stroke: '#3E9BFF', 'stroke-width': 3.5, transform: 'rotate(24 -56 -48)' }, fp);
  ellipse(56, -48, 22, 42, { fill: '#EAF4FF', stroke: '#3E9BFF', 'stroke-width': 3.5, transform: 'rotate(-24 56 -48)' }, fp);
  // Head + bright blue halo!
  circle(0, -138, 38, { fill: '#FFFFFF', stroke: '#3E9BFF', 'stroke-width': 4 }, fp);
  ellipse(0, -196, 46, 12, { fill: 'none', stroke: '#6EC0FF', 'stroke-width': 7, filter: 'url(#fltGlowCyan)' }, fp);
  ellipse(0, -196, 46, 12, { fill: 'none', stroke: '#FFFFFF', 'stroke-width': 2.5 }, fp);
  circle(-15, -144, 6, { fill: '#1E3A5F' }, fp);
  circle(15, -144, 6, { fill: '#1E3A5F' }, fp);
  // Front-view wide golden pouch beak
  path('M -22 -128 Q 0 -70 22 -128 Z', { fill: '#FFD07A', stroke: '#C8782B', 'stroke-width': 3 }, fp);
  polygon('-24,-130 24,-130 0,-112', { fill: '#FFAD52', stroke: '#C8782B', 'stroke-width': 3 }, fp);
  // Pedaling feet pumping left/right
  const footL = Math.sin(phase * Math.PI * 2) * 20;
  ellipse(-36, 48 + footL, 14, 9, { fill: '#FFAD52', stroke: '#9E5A14', 'stroke-width': 2.5 }, fp);
  ellipse(36, 48 - footL, 14, 9, { fill: '#FFAD52', stroke: '#9E5A14', 'stroke-width': 2.5 }, fp);

  // Visitor stamp
  if (t > 2.8) {
    drawPostmark('campus', layer, lerp(1100, 1560, smoothstep(3.4, 4.5, t)), lerp(610, 410, smoothstep(3.4, 4.5, t)), 1.3 * easeOutBack(invLerp(2.8, 3.3, t)), -6);
  }

  // Rounded translucent social notification toast in corner
  if (t > 3.6) {
    const nt = easeOutBack(invLerp(3.6, 4.1, t));
    const nG = g({ transform: `translate(${1920 - 460 * nt},880)` }, layer);
    rect(0, 0, 420, 108, { rx: 24, fill: 'rgba(255,255,255,0.92)', stroke: '#3E9BFF', 'stroke-width': 3, filter: 'url(#fltSoftShadow)' }, nG);
    circle(52, 54, 28, { fill: '#3E9BFF' }, nG);
    text(52, 62, '校', { fill: '#FFFFFF', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 24, 'font-weight': 800 }, nG);
    text(98, 44, '学园快讯 · 刚刚', { fill: '#3E9BFF', 'font-family': FONTS.sans, 'font-size': 15, 'font-weight': 700 }, nG);
    text(98, 76, '「鹈鹕骑车来送信了」', { fill: '#1E3A5F', 'font-family': FONTS.sans, 'font-size': 22, 'font-weight': 800 }, nG);
  }

  drawTitleCard(layer, world, {
    x: 62, y: 50, bg: 'rgba(255,255,255,0.88)', fg: '#1E3A5F', accent: '#3E9BFF', border: '#89C0F5', radius: 18,
  });
}

// ============================================================================
// WORLD 05: Galgame 美术风 (Galgame Art)
// Visual novel dialog interface, sakura hill background pan, bust-up sprites & choice box!
// ============================================================================
export function renderGalgame(layer, t, world) {
  const phase = integratePhase(t, (s) => (s > 1.8 && s < 4.5 ? 0.35 : 0.9));

  // Soft sakura hillside background slowly panning
  const bgX = -t * 28;
  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#gradGalgameSky)' }, layer);
  path(`M ${bgX - 60} 760 Q ${bgX + 520} 440 ${bgX + 1240} 590 T ${bgX + 2200} 500 L 2200 1080 L -200 1080 Z`, { fill: '#8FC78E' }, layer);
  path(`M ${bgX - 40} 820 Q ${bgX + 600} 620 ${bgX + 1400} 640 L 2200 1080 L -200 1080 Z`, { fill: '#F3E5D8' }, layer);

  // Blooming sakura trees flanking slope
  [[210, 420], [1690, 390]].forEach(([tx, ty]) => {
    rect(tx - 24 + bgX * 0.4, ty, 48, 420, { fill: '#7B544E' }, layer);
    [[0, -60, 180], [-110, 20, 130], [110, 10, 140]].forEach(([dx, dy, r]) => {
      circle(tx + dx + bgX * 0.4, ty + dy, r, { fill: '#FFC5D6', opacity: 0.92 }, layer);
      circle(tx + dx - 18 + bgX * 0.4, ty + dy - 22, r * 0.65, { fill: '#FFE5EE', opacity: 0.85 }, layer);
    });
  });

  // Left Bust-Up Sprite: PELICAN (visual novel sprite bobbing gently!)
  const pelBob = Math.sin(phase * Math.PI * 2) * 8;
  const pelIn = easeOutCubic(invLerp(0, 0.7, t));
  const pG = g({ transform: `translate(${lerp(-180, 490, pelIn)},${590 + pelBob})` }, layer);
  ellipse(0, 96, 150, 200, { fill: '#FFF7FA', stroke: '#D292A8', 'stroke-width': 4 }, pG);
  // Galgame glossy feather highlight arc
  path('M -100 10 Q -20 -60 72 8', { fill: 'none', stroke: '#FFFFFF', 'stroke-width': 12, opacity: 0.8, 'stroke-linecap': 'round' }, pG);
  // Neat school collar ribbon + envelope held up
  polygon('-56,22 56,22 22,102 -22,102', { fill: '#5F8FD9', stroke: '#FFFFFF', 'stroke-width': 3 }, pG);
  circle(0, -142, 92, { fill: '#FFFFFF', stroke: '#C98FA4', 'stroke-width': 4 }, pG);
  // Shiny VN anime eye
  ellipse(30, -152, 16, 22, { fill: '#2B366B' }, pG);
  circle(25, -162, 6, { fill: '#FFFFFF' }, pG);
  circle(36, -140, 3.5, { fill: '#FFE6A8' }, pG);
  // Refined beak
  path('M 76 -138 Q 160 -58 242 -118 Q 166 -122 80 -142 Z', { fill: '#FFCC7A', stroke: '#C98744', 'stroke-width': 3.5 }, pG);
  path('M 76 -156 L 252 -136 Q 254 -120 242 -118 L 76 -138 Z', { fill: '#FFB357', stroke: '#C98744', 'stroke-width': 3.5 }, pG);
  // Small rosy blush + letter corner
  ellipse(18, -116, 20, 9, { fill: '#FF9AB8', opacity: 0.5 }, pG);
  drawEnvelope(pG, 145, 75, 1.35, -12, { fill: '#FFF9FB', stroke: '#F28FB0', accentColor: '#F05688' });

  // Right Bust-Up Sprite: HEROINE (puffs cheeks after choice!)
  const heroIn = easeOutCubic(invLerp(0.8, 1.5, t));
  const puffed = t > 3.7;
  const hG = g({ transform: `translate(${lerp(2120, 1430, heroIn)},${595 + (puffed ? -6 : 0)})` }, layer);
  // Back hair
  path('M -112 -230 Q -156 12 -118 220 L 122 220 Q 156 12 112 -230 Z', { fill: '#61425B', stroke: '#3B2834', 'stroke-width': 3.5 }, hG);
  // Uniform shoulders
  polygon('-108,32 108,32 150,240 -150,240', { fill: '#FFFFFF', stroke: '#6E9EFF', 'stroke-width': 4 }, hG);
  polygon('-54,32 54,32 0,136', { fill: '#6E9EFF' }, hG);
  polygon('-22,82 22,82 0,118', { fill: '#FF6B99' }, hG);
  // Face
  circle(0, -118, 92, { fill: '#FFEAD9', stroke: '#C8927E', 'stroke-width': 3.5 }, hG);
  // Bangs
  path('M -98 -144 Q -62 -224 0 -224 Q 76 -224 98 -144 Q 62 -176 32 -140 Q 0 -174 -30 -142 Q -62 -172 -98 -144 Z', { fill: '#754F6D', stroke: '#3B2834', 'stroke-width': 3 }, hG);
  // Eyes
  ellipse(-34, -118, 14, 18, { fill: '#5B3E8C' }, hG);
  ellipse(34, -118, 14, 18, { fill: '#5B3E8C' }, hG);
  circle(-38, -126, 5, { fill: '#FFFFFF' }, hG);
  circle(30, -126, 5, { fill: '#FFFFFF' }, hG);
  if (puffed) {
    // Puffed angry cheeks + anime anger vein!
    ellipse(-54, -90, 26, 18, { fill: '#FF9DB8', opacity: 0.72 }, hG);
    ellipse(54, -90, 26, 18, { fill: '#FF9DB8', opacity: 0.72 }, hG);
    line(-16, -78, 16, -78, { stroke: '#A1465C', 'stroke-width': 4, 'stroke-linecap': 'round' }, hG);
    text(84, -206, '💢', { 'font-size': 42 }, hG);
  } else {
    path('M -12 -80 Q 0 -68 12 -80', { fill: 'none', stroke: '#B86475', 'stroke-width': 3.5, 'stroke-linecap': 'round' }, hG);
  }

  // Drifting sakura petals foreground
  const rng = mulberry32(202605);
  for (let i = 0; i < 24; i++) {
    const px = ((rng() * 2100 - t * (55 + rng() * 60)) % 2100 + 2100) % 2100 - 100;
    const py = ((rng() * 1100 + t * (45 + rng() * 40)) % 1100 + 1100) % 1100 - 50;
    ellipse(px, py, 10, 5.5, { fill: i % 2 ? '#FFB6CC' : '#FFE3EC', opacity: 0.85, transform: `rotate(${(t * 90 + i * 35) % 360} ${px} ${py})` }, layer);
  }

  // Choice overlay (2.3s–3.8s): Cursor picks 「不是，借过」!
  if (t > 2.2 && t < 4.4) {
    const chosen = t > 3.35;
    [[0, '是的', false], [1, '不是，借过', chosen]].forEach(([idx, label, hi]) => {
      const cy = 382 + idx * 96;
      rect(690, cy, 540, 74, {
        rx: 37,
        fill: hi ? '#FF8CB2' : 'rgba(255,255,255,0.92)',
        stroke: hi ? '#FFFFFF' : '#F28FB0', 'stroke-width': 4, filter: 'url(#fltSoftShadow)',
      }, layer);
      text(960, cy + 46, label, {
        fill: hi ? '#FFFFFF' : '#4C2A3B', 'text-anchor': 'middle',
        'font-family': FONTS.sans, 'font-size': 28, 'font-weight': 700,
      }, layer);
    });
    // Animated cursor moving onto option 2
    const curY = lerp(390, 514, easeInOutCubic(invLerp(2.5, 3.25, t)));
    polygon(`1180,${curY} 1180,${curY + 34} 1206,${curY + 24}`, { fill: '#FFFFFF', stroke: '#3B2834', 'stroke-width': 2.5 }, layer);
  }

  // Translucent Galgame dialogue box
  rect(110, 756, 1700, 248, { rx: 24, fill: 'rgba(255,250,252,0.88)', stroke: '#F28FB0', 'stroke-width': 4, filter: 'url(#fltSoftShadow)' }, layer);
  rect(152, 718, 250, 54, { rx: 16, fill: '#F28FB0', stroke: '#FFFFFF', 'stroke-width': 3 }, layer);
  text(277, 754, puffed ? '鼓脸颊的女主角' : '学姐', { fill: '#FFFFFF', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 26, 'font-weight': 800 }, layer);

  const lineFull = puffed ? '「……哼！骑车不许超速啦！」' : '「……那个，这封信是给我的吗？」';
  const charCount = puffed ? Math.floor(invLerp(3.75, 4.9, t) * lineFull.length) : Math.floor(invLerp(1.2, 2.5, t) * lineFull.length);
  text(182, 846, lineFull.slice(0, charCount), {
    fill: '#3B2834', 'font-family': FONTS.serif, 'font-size': 38, 'font-weight': 600,
  }, layer);
  // Save/Load/Auto VN micro-UI
  text(1730, 976, 'AUTO   SKIP   LOG   SAVE   LOAD', {
    fill: '#D17C9B', 'text-anchor': 'end', 'font-family': FONTS.mono, 'font-size': 16, 'font-weight': 700,
  }, layer);

  if (t > 4.2) {
    drawPostmark('galgame', layer, 1520, 885, 1.35 * easeOutBack(invLerp(4.2, 4.7, t)), 12);
  }

  drawTitleCard(layer, world, {
    x: 62, y: 48, bg: 'rgba(255,250,252,0.9)', fg: '#3B2834', accent: '#F28FB0', border: '#FFFFFF', radius: 16,
  });
}

// ============================================================================
// WORLD 06: 萌系 Q 版 (Chibi)
// Isometric candy-town map, 2-head chibi pelican chased around bakery by dango!
// ============================================================================
export function renderChibi(layer, t, world) {
  const phase = integratePhase(t, () => 1.15);
  rect(0, 0, STAGE_W, STAGE_H, { fill: '#FFF0D6' }, layer);

  // Soft marshmallow clouds floating in pastel border
  [[240, 140], [820, 95], [1480, 120], [1760, 260]].forEach(([cx, cy], i) => {
    ellipse(cx + Math.sin(t * 1.4 + i) * 18, cy, 108, 46, { fill: '#FFFFFF', stroke: '#FFD4E2', 'stroke-width': 4 }, layer);
  });

  // Isometric candy town ground map + curving road loop around bakery
  const mapG = g({ transform: `translate(${-Math.sin(invLerp(0, 6, t) * Math.PI) * 50},20)` }, layer);
  ellipse(960, 600, 780, 380, { fill: '#B6EBDD', stroke: '#FFFFFF', 'stroke-width': 12 }, mapG);
  // Winding biscuit road
  path('M 140 710 C 460 880 760 840 960 660 C 1180 460 1440 460 1760 620 C 1540 310 1120 260 760 350 C 420 430 300 600 460 730', {
    fill: 'none', stroke: '#FFF7E8', 'stroke-width': 98, 'stroke-linecap': 'round',
  }, mapG);
  path('M 140 710 C 460 880 760 840 960 660 C 1180 460 1440 460 1760 620', {
    fill: 'none', stroke: '#FFD19C', 'stroke-width': 6, 'stroke-dasharray': '16,18',
  }, mapG);

  // Round candy houses & central bakery shop!
  [[460, 380, '#FF94B2'], [1480, 360, '#8CE0CF'], [340, 740, '#FFE066'], [1530, 780, '#FFA3C4']].forEach(([hx, hy, col]) => {
    const hg = g({ transform: `translate(${hx},${hy})` }, mapG);
    ellipse(0, 48, 86, 24, { fill: '#5C3A2E', opacity: 0.14 }, hg);
    rect(-68, -22, 136, 70, { rx: 28, fill: '#FFFDF7', stroke: '#5C3A2E', 'stroke-width': 4 }, hg);
    path('M -82 -14 Q 0 -98 82 -14 Z', { fill: col, stroke: '#5C3A2E', 'stroke-width': 4, 'stroke-linejoin': 'round' }, hg);
    circle(0, -56, 14, { fill: '#FFFFFF', stroke: '#5C3A2E', 'stroke-width': 3 }, hg);
    rect(-18, 6, 36, 42, { rx: 14, fill: '#FFD19C', stroke: '#5C3A2E', 'stroke-width': 3 }, hg);
  });

  // Central Dessert / Bakery Shop
  const bk = g({ transform: 'translate(960,470)' }, mapG);
  ellipse(0, 96, 148, 38, { fill: '#5C3A2E', opacity: 0.16 }, bk);
  rect(-116, -24, 232, 118, { rx: 34, fill: '#FFF8F0', stroke: '#5C3A2E', 'stroke-width': 5 }, bk);
  path('M -134 -10 Q 0 -138 134 -10 Z', { fill: '#FF85A1', stroke: '#5C3A2E', 'stroke-width': 5 }, bk);
  // Awning stripes
  for (let i = 0; i < 6; i++) {
    rect(-114 + i * 38, -14, 38, 28, { rx: 10, fill: i % 2 ? '#FFFFFF' : '#FF5C8A', stroke: '#5C3A2E', 'stroke-width': 3 }, bk);
  }
  text(0, 56, '甜点店', { fill: '#5C3A2E', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 28, 'font-weight': 900 }, bk);

  // Orbit position around bakery for the comedic chase!
  const loopAng = t < 1.5 ? lerp(Math.PI, Math.PI * 0.78, t / 1.5) : t < 4.5 ? lerp(Math.PI * 0.78, Math.PI * 2.85, (t - 1.5) / 3.0) : lerp(Math.PI * 2.85, Math.PI * 3.1, (t - 4.5) / 1.5);
  const px = t < 1.4 ? lerp(180, 620, invLerp(0, 1.4, t)) : t > 4.6 ? lerp(1260, 1800, invLerp(4.6, 6.0, t)) : 960 + Math.cos(loopAng) * 320;
  const py = t < 1.4 ? lerp(730, 650, invLerp(0, 1.4, t)) : t > 4.6 ? lerp(630, 600, invLerp(4.6, 6.0, t)) : 560 + Math.sin(loopAng) * 185;
  const dangoLead = t > 1.7 && t < 4.2;
  const dx = dangoLead ? 960 + Math.cos(loopAng + 0.55) * 330 : 720;
  const dy = dangoLead ? 560 + Math.sin(loopAng + 0.55) * 190 : 620 + Math.sin(t * 6) * 10;

  // Dango town resident (bites letter thinking it's a cookie!)
  const dg = g({ transform: `translate(${dx},${dy + Math.abs(Math.sin(t * 10)) * -14})` }, mapG);
  ellipse(0, 24, 34, 10, { fill: '#5C3A2E', opacity: 0.16 }, dg);
  ellipse(0, 0, 36, 30, { fill: '#FFF4FA', stroke: '#5C3A2E', 'stroke-width': 4 }, dg);
  circle(-12, -2, 4.5, { fill: '#5C3A2E' }, dg);
  circle(12, -2, 4.5, { fill: '#5C3A2E' }, dg);
  ellipse(-20, 6, 7, 4, { fill: '#FF94B2' }, dg);
  ellipse(20, 6, 7, 4, { fill: '#FF94B2' }, dg);
  if (dangoLead) {
    drawEnvelope(dg, 26, -12, 0.55, 16, { biteCorner: true, stroke: '#5C3A2E' });
    text(0, -40, '啊呜!', { fill: '#FF5C8A', stroke: '#FFFFFF', 'stroke-width': 1.2, 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 22, 'font-weight': 900 }, dg);
  }

  // Cute 2-head chibi pelican with stubby wiggling legs & sweatdrop!
  const facing = t > 1.8 && t < 3.6 && Math.sin(loopAng) < 0 ? -1 : 1;
  const chG = drawStyledBikePelican(mapG, px, py, 1.05, phase, {
    bodyFill: '#FFFFFF', stroke: '#5C3A2E', strokeW: 4, beakFill: '#FFB74D', pouchFill: '#FFE082',
    rimColor: '#FF85A1', spokeColor: '#FFE066', frameColor: '#8CE0CF', frameW: 6,
    headRatio: 1.65, legWiggle: true, facing,
    hasEnvelope: !dangoLead,
    envOpts: { biteCorner: t >= 4.2, stroke: '#5C3A2E', accentColor: '#FF85A1' },
  });
  if (dangoLead) {
    // Comic blue sweatdrop
    path('M 42 -152 Q 58 -126 42 -118 Q 26 -126 42 -152 Z', { fill: '#6CCEFF', stroke: '#5C3A2E', 'stroke-width': 2.5 }, chG);
  }

  if (t > 4.25) {
    drawPostmark('chibi', layer, 1480, 260, 1.45 * easeOutBack(invLerp(4.25, 4.7, t)), -10);
  }

  drawTitleCard(layer, world, {
    x: 62, y: 50, bg: '#FFFFFF', fg: '#5C3A2E', accent: '#FF85A1', border: '#5C3A2E', radius: 22,
  });
}
