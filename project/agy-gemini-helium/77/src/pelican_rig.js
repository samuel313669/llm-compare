// Shared kinematic bike-pelican math, naive bookend pelican, all 22 authentic postmarks,
// all 22 distinct mini-pelican caricatures for the Outro group photo, and title card helpers.

import { FONTS, WORLDS } from './constants.js';
import { g, path, rect, circle, ellipse, line, polyline, polygon, text } from './svg_util.js';

/**
 * 2-bone inverse kinematics for a leg from hip (hx, hy) to pedal (px, py).
 * Returns knee position (kx, ky).
 */
export function solveKneeIK(hx, hy, px, py, l1 = 38, l2 = 38, bendSign = 1) {
  const dx = px - hx;
  const dy = py - hy;
  const d = Math.max(0.001, Math.min(l1 + l2 - 0.5, Math.hypot(dx, dy)));
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const mx = hx + (a * dx) / d;
  const my = hy + (a * dy) / d;
  return {
    x: mx + (h * dy * bendSign) / d,
    y: my - (h * dx * bendSign) / d,
  };
}

/**
 * Draws a clean spoked bicycle wheel centered at (0,0) rotated by `angleRad`.
 */
export function drawSpokedWheel(parent, r, angleRad, opts = {}) {
  const {
    rimColor = '#1e1e1e',
    tireWidth = 4.5,
    spokeColor = '#3a3a3a',
    spokeWidth = 1.6,
    spokes = 8,
    hubColor = rimColor,
    fill = 'none',
    filter = null,
    strokeDasharray = null,
  } = opts;
  const wg = g({ transform: `rotate(${(angleRad * 180) / Math.PI})`, filter }, parent);
  circle(0, 0, r, {
    fill,
    stroke: rimColor,
    'stroke-width': tireWidth,
    'stroke-dasharray': strokeDasharray,
  }, wg);
  for (let i = 0; i < spokes; i++) {
    const a = (i * Math.PI * 2) / spokes;
    line(0, 0, Math.cos(a) * (r - 2), Math.sin(a) * (r - 2), {
      stroke: spokeColor,
      'stroke-width': spokeWidth,
    }, wg);
  }
  circle(0, 0, Math.max(3, r * 0.14), { fill: hubColor }, wg);
  // Subtle valve marker so rotation is unmistakable
  circle(r * 0.82, 0, Math.max(2, r * 0.08), { fill: opts.markerColor || rimColor }, wg);
  return wg;
}

/**
 * Draws a charming envelope prop at (x, y).
 */
export function drawEnvelope(parent, x, y, scale = 1, rotDeg = 0, opts = {}) {
  const {
    fill = '#FBF6E8',
    stroke = '#23201C',
    strokeWidth = 2.6,
    flapOpen = 0, // 0 closed, 1 open
    showStamp = true,
    biteCorner = false,
    foldedRecipient = true,
    accentColor = '#C83B32',
    showStampsCount = 0,
    glowFilter = null,
    textColor = '#2A2520',
  } = opts;

  const eg = g({
    transform: `translate(${x},${y}) rotate(${rotDeg}) scale(${scale})`,
    filter: glowFilter,
  }, parent);

  const w = 68, h = 44;
  let bodyPath = `M ${-w / 2} ${-h / 2} H ${w / 2} V ${h / 2} H ${-w / 2} Z`;
  if (biteCorner) {
    // Round tooth-bite mark on top-right (Chibi world!)
    bodyPath = `M ${-w / 2} ${-h / 2} H 18 A 12 12 0 0 0 34 -4 V ${h / 2} H ${-w / 2} Z`;
  }
  path(bodyPath, { fill, stroke, 'stroke-width': strokeWidth, 'stroke-linejoin': 'round' }, eg);

  // Inner crease lines
  polyline(`${-w / 2},${h / 2} 0,-2 ${w / 2},${h / 2}`, {
    fill: 'none', stroke, 'stroke-width': strokeWidth * 0.65, opacity: 0.45,
  }, eg);

  // Top triangular flap
  const flapTipY = flapOpen > 0 ? -h / 2 - flapOpen * 30 : 4;
  polygon(`${-w / 2},${-h / 2} ${w / 2},${-h / 2} 0,${flapTipY}`, {
    fill: flapOpen > 0 ? '#EFE5CC' : fill,
    stroke,
    'stroke-width': strokeWidth * 0.85,
    'stroke-linejoin': 'round',
  }, eg);

  // Postage stamp top-right
  if (showStamp && !biteCorner) {
    rect(14, -17, 14, 16, { fill: '#FFFDF8', stroke: accentColor, 'stroke-width': 1.5, rx: 1 }, eg);
    rect(16.5, -14.5, 9, 11, { fill: accentColor, opacity: 0.85 }, eg);
  }

  // Folded recipient tab (bottom-left)
  if (foldedRecipient) {
    rect(-25, 4, 26, 9, { fill: '#E5DAC0', stroke, 'stroke-width': 1.1, rx: 1 }, eg);
    line(-22, 8.5, -3, 8.5, { stroke: textColor, 'stroke-width': 1.2, 'stroke-dasharray': '3,2' }, eg);
  } else {
    text(-22, 12, '致：你', {
      fill: accentColor, 'font-family': FONTS.serif, 'font-size': 9.5, 'font-weight': 700,
    }, eg);
  }

  // Tiny stamp dots hinting progress across worlds
  for (let i = 0; i < Math.min(showStampsCount, 6); i++) {
    const sx = -24 + (i % 3) * 8;
    const sy = -12 + Math.floor(i / 3) * 7;
    circle(sx, sy, 2.3, { fill: WORLDS[i * 3]?.accent || accentColor, opacity: 0.78 }, eg);
  }

  return eg;
}

/**
 * Draws the naive Intro / Outro line-art pelican riding a simple straight-line bicycle.
 * Supports progressive drawing via `drawProgress` (0..1) and real pedal kinematics.
 */
export function drawNaivePelican(parent, x, y, scale, pedalPhase, opts = {}) {
  const {
    drawProgress = 1,
    hasLetter = true,
    letterLift = 0,
    facing = 1,
    stroke = '#1C1B19',
    beakColor = '#E7A33A',
    wheelAngle = pedalPhase * 2, // 1 pedal rev -> 2 wheel turns
    headTurn = 0,
    showBellPing = 0,
  } = opts;

  const root = g({ transform: `translate(${x},${y}) scale(${scale * facing},${scale})` }, parent);
  const pWheels = Math.min(1, drawProgress / 0.35);
  const pFrame = Math.max(0, Math.min(1, (drawProgress - 0.25) / 0.25));
  const pBody = Math.max(0, Math.min(1, (drawProgress - 0.45) / 0.3));
  const pBeak = Math.max(0, Math.min(1, (drawProgress - 0.7) / 0.3));

  const wR = 46;
  const rx = -66, fx = 66, wy = 0;
  const bbX = -6, bbY = 2;
  const seatX = -32, seatY = -58;
  const headTubeX = 48, headTubeY = -58;

  // Ground shadow
  if (pWheels > 0.2) {
    ellipse(0, wR + 4, 108 * pWheels, 7, { fill: '#1C1B19', opacity: 0.09 }, root);
  }

  // Wheels (2 simple circles drawn in)
  if (pWheels > 0) {
    const dash = 2 * Math.PI * wR;
    const off = dash * (1 - pWheels);
    if (pWheels < 0.99) {
      circle(rx, wy, wR, {
        fill: 'none', stroke, 'stroke-width': 3.6,
        'stroke-dasharray': dash, 'stroke-dashoffset': off,
      }, root);
      circle(fx, wy, wR, {
        fill: 'none', stroke, 'stroke-width': 3.6,
        'stroke-dasharray': dash, 'stroke-dashoffset': off,
      }, root);
    } else {
      drawSpokedWheel(root, wR, wheelAngle, { rimColor: stroke, tireWidth: 3.6, spokeColor: stroke, spokeWidth: 1.2, spokes: 6, markerColor: '#C83B32' });
      const wg2 = g({ transform: `translate(${fx},${wy})` }, root);
      drawSpokedWheel(wg2, wR, wheelAngle, { rimColor: stroke, tireWidth: 3.6, spokeColor: stroke, spokeWidth: 1.2, spokes: 6, markerColor: '#C83B32' });
      // move rear wheel to rx
      root.removeChild(root.childNodes[root.childNodes.length - 2]);
      const wg1 = g({ transform: `translate(${rx},${wy})` }, root);
      drawSpokedWheel(wg1, wR, wheelAngle, { rimColor: stroke, tireWidth: 3.6, spokeColor: stroke, spokeWidth: 1.2, spokes: 6, markerColor: '#C83B32' });
    }
  }

  // Straight-line naive frame
  if (pFrame > 0) {
    const frameLines = [
      [rx, wy, bbX, bbY],
      [bbX, bbY, seatX, seatY],
      [rx, wy, seatX, seatY],
      [seatX, seatY, headTubeX, headTubeY],
      [bbX, bbY, headTubeX, headTubeY],
      [fx, wy, headTubeX, headTubeY],
      [headTubeX, headTubeY, 44, -84],
      [44, -84, 62, -82], // handlebar
      [seatX - 14, seatY, seatX + 12, seatY], // seat
    ];
    for (const [x1, y1, x2, y2] of frameLines) {
      line(x1, y1, x1 + (x2 - x1) * pFrame, y1 + (y2 - y1) * pFrame, {
        stroke, 'stroke-width': 3.4, 'stroke-linecap': 'round',
      }, root);
    }
    // Front basket
    if (pFrame > 0.65) {
      polyline('58,-76 92,-76 86,-42 60,-42 58,-76', {
        fill: '#EFE9D9', stroke, 'stroke-width': 2.5, 'stroke-linejoin': 'round',
      }, root);
      line(62, -64, 89, -64, { stroke, 'stroke-width': 1.2, opacity: 0.55 }, root);
      line(61, -53, 87, -53, { stroke, 'stroke-width': 1.2, opacity: 0.55 }, root);
    }
    // Tiny bicycle bell
    if (pFrame > 0.85) {
      circle(50, -88, 6, { fill: '#E0A83A', stroke, 'stroke-width': 1.8 }, root);
      if (showBellPing > 0) {
        for (let i = 0; i < 3; i++) {
          const rad = 12 + i * 10 + showBellPing * 18;
          path(`M ${50 - rad * 0.6} ${-88 - rad * 0.8} Q ${50} ${-88 - rad * 1.15} ${50 + rad * 0.6} ${-88 - rad * 0.8}`, {
            fill: 'none', stroke: '#D9432F', 'stroke-width': 2.5, opacity: Math.max(0, 1 - showBellPing - i * 0.2),
          }, root);
        }
      }
    }
  }

  // Letter sitting in basket
  if (hasLetter && pFrame > 0.85) {
    drawEnvelope(root, 75, -74 - letterLift, 0.56, -12 + letterLift * 0.2, {
      stroke, strokeWidth: 2.2, foldedRecipient: true,
    });
  }

  // Crank & pedals (real kinematics)
  const crankR = 20;
  const pAng = pedalPhase * Math.PI * 2;
  const p1x = bbX + Math.cos(pAng) * crankR;
  const p1y = bbY + Math.sin(pAng) * crankR;
  const p2x = bbX + Math.cos(pAng + Math.PI) * crankR;
  const p2y = bbY + Math.sin(pAng + Math.PI) * crankR;

  const hipX = seatX + 4, hipY = seatY - 12;

  if (pBody > 0) {
    // Back leg
    const kneeBack = solveKneeIK(hipX, hipY, p2x, p2y, 40, 38, -1);
    polyline(`${hipX},${hipY} ${kneeBack.x},${kneeBack.y} ${p2x},${p2y}`, {
      fill: 'none', stroke: '#C8782B', 'stroke-width': 4.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.72,
    }, root);
    line(bbX, bbY, p2x, p2y, { stroke, 'stroke-width': 2.5, opacity: 0.7 }, root);
    line(p2x - 7, p2y, p2x + 7, p2y, { stroke, 'stroke-width': 4, 'stroke-linecap': 'round' }, root);

    // Oval naive body with slight bounce synced to pedaling
    const bob = Math.sin(pAng * 2) * 3.2;
    const bg = g({ transform: `translate(0,${bob})`, opacity: Math.min(1, pBody * 1.4) }, root);

    // Tail feathers
    polygon('-54,-82 -78,-94 -64,-72', { fill: '#FAF7F0', stroke, 'stroke-width': 3, 'stroke-linejoin': 'round' }, bg);

    // Simple oval body
    ellipse(-14, -84, 46, 30, { fill: '#FAF7F0', stroke, 'stroke-width': 3.5, transform: 'rotate(-16 -14 -84)' }, bg);

    // Wing reaching forward toward handlebar
    path('M -18 -86 Q 18 -96 46 -80 Q 12 -64 -18 -78 Z', {
      fill: '#EFEAE0', stroke, 'stroke-width': 3, 'stroke-linejoin': 'round',
    }, bg);

    // Neck & head
    const hg = g({ transform: `translate(18,-108) rotate(${headTurn})` }, bg);
    path('M -12 8 Q -2 -26 6 -48', {
      fill: 'none', stroke: '#FAF7F0', 'stroke-width': 22, 'stroke-linecap': 'round',
    }, hg);
    path('M -22 8 Q -12 -26 -2 -48 M -2 8 Q 8 -26 14 -48', {
      fill: 'none', stroke, 'stroke-width': 3.2, 'stroke-linecap': 'round',
    }, hg);
    circle(8, -56, 20, { fill: '#FAF7F0', stroke, 'stroke-width': 3.4 }, hg);
    // Cute tuft
    polyline('0,-74 -8,-84 4,-76 0,-86 10,-75', {
      fill: 'none', stroke, 'stroke-width': 2.6, 'stroke-linecap': 'round',
    }, hg);

    // Slightly crooked naive pelican beak & pouch!
    if (pBeak > 0) {
      const bScale = Math.min(1, pBeak * 1.15);
      const bkg = g({ transform: `scale(${bScale})` }, hg);
      // Lower floppy pouch (slightly lopsided charm)
      path('M 22 -52 Q 52 -16 86 -43 Q 66 -46 25 -52 Z', {
        fill: '#F2B84B', stroke, 'stroke-width': 3, 'stroke-linejoin': 'round',
      }, bkg);
      // Upper slightly crooked beak
      path('M 22 -60 L 92 -52 Q 96 -46 86 -43 L 24 -52 Z', {
        fill: beakColor, stroke, 'stroke-width': 3.2, 'stroke-linejoin': 'round',
      }, bkg);
      // Eye
      circle(15, -59, 4.2, { fill: stroke }, bkg);
      circle(16.2, -60.5, 1.4, { fill: '#FFFFFF' }, bkg);
    }

    // Front leg
    const kneeFront = solveKneeIK(hipX, hipY, p1x, p1y, 40, 38, -1);
    polyline(`${hipX},${hipY + bob * 0.4} ${kneeFront.x},${kneeFront.y} ${p1x},${p1y}`, {
      fill: 'none', stroke: '#D98630', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    }, root);
    circle(bbX, bbY, 8, { fill: '#EFE9D9', stroke, 'stroke-width': 2.5 }, root);
    line(bbX, bbY, p1x, p1y, { stroke, 'stroke-width': 2.8 }, root);
    line(p1x - 8, p1y, p1x + 8, p1y, { stroke, 'stroke-width': 4.5, 'stroke-linecap': 'round' }, root);
  }
  return root;
}

/**
 * Draws a crisp, authentic medium-specific title card for each world.
 */
export function drawTitleCard(parent, world, opts = {}) {
  const {
    x = 64,
    y = 54,
    bg = 'rgba(20,20,24,0.82)',
    fg = '#FFFFFF',
    accent = world.accent,
    border = accent,
    font = FONTS.sans,
    radius = 8,
    skew = 0,
    style = 'tag', // 'tag' | 'banner' | 'cartouche' | 'hud' | 'window' | 'newspaper' | 'blueprint'
    opacity = 1,
    align = 'left',
  } = opts;

  const w = 360, h = 76;
  const tx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
  const tg = g({
    transform: `translate(${tx},${y}) skewX(${skew})`,
    opacity,
  }, parent);

  if (style === 'window') {
    rect(0, 0, w, h + 14, { fill: '#D4D0C8', stroke: '#FFFFFF', 'stroke-width': 2 }, tg);
    rect(2, 2, w - 4, 24, { fill: '#000080' }, tg);
    text(10, 19, `${String(world.num).padStart(2, '0')} · ${world.en}`, {
      fill: '#FFF', 'font-family': FONTS.mono, 'font-size': 13, 'font-weight': 700,
    }, tg);
    text(14, 58, world.cn, {
      fill: '#111', 'font-family': font, 'font-size': 28, 'font-weight': 700,
    }, tg);
    return tg;
  }

  if (style === 'cartouche') {
    rect(0, 0, 146, 286, { fill: '#F3E5C8', stroke: '#8F2D24', 'stroke-width': 4, rx: 3 }, tg);
    rect(6, 6, 134, 274, { fill: 'none', stroke: '#1E1D1B', 'stroke-width': 1.5 }, tg);
    text(73, 38, `${String(world.num).padStart(2, '0')}`, {
      fill: '#B63228', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 18, 'font-weight': 700,
    }, tg);
    const chars = [...world.cn];
    chars.forEach((ch, i) => {
      text(73, 80 + i * 38, ch, {
        fill: '#1E1D1B', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 30, 'font-weight': 700,
      }, tg);
    });
    text(73, 260, world.en.split(' ')[0], {
      fill: '#5E5346', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 13,
    }, tg);
    return tg;
  }

  if (style === 'blueprint') {
    rect(0, 0, w + 24, h + 6, { fill: 'rgba(9,52,92,0.9)', stroke: '#BFE6FF', 'stroke-width': 2 }, tg);
    line(0, 32, w + 24, 32, { stroke: '#7FD1FF', 'stroke-width': 1 }, tg);
    line(58, 0, 58, h + 6, { stroke: '#7FD1FF', 'stroke-width': 1 }, tg);
    text(29, 22, 'FIG', { fill: '#7FD1FF', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 13 }, tg);
    text(29, 62, String(world.num).padStart(2, '0'), { fill: '#FFF', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 26, 'font-weight': 700 }, tg);
    text(72, 23, `${world.en.toUpperCase()}  |  SCALE 1:100`, { fill: '#9DD7FF', 'font-family': FONTS.mono, 'font-size': 13 }, tg);
    text(72, 65, world.cn, { fill: '#FFFFFF', 'font-family': FONTS.sans, 'font-size': 28, 'font-weight': 700 }, tg);
    return tg;
  }

  rect(0, 0, w, h, {
    rx: radius, fill: bg, stroke: border, 'stroke-width': style === 'hud' ? 2.5 : 3,
  }, tg);
  rect(0, 0, 10, h, { fill: accent, rx: Math.min(radius, 3) }, tg);
  text(24, 34, `${String(world.num).padStart(2, '0')} · ${world.cn}`, {
    fill: fg, 'font-family': font, 'font-size': 26, 'font-weight': 800,
  }, tg);
  text(24, 60, world.en, {
    fill: fg, 'font-family': FONTS.mono, 'font-size': 14.5, opacity: 0.85,
  }, tg);
  return tg;
}

/**
 * Draws the subtle cross-world Easter-egg paper airplane.
 */
export function drawPaperAirplane(parent, x, y, scale = 1, rotDeg = -12, color = '#FAF3E3', accent = '#D9432F') {
  const pg = g({ transform: `translate(${x},${y}) rotate(${rotDeg}) scale(${scale})` }, parent);
  polygon('-24,-2 26,0 -18,14', { fill: color, stroke: accent, 'stroke-width': 1.4, 'stroke-linejoin': 'round' }, pg);
  polygon('-18,14 26,0 -6,18', { fill: '#E2D8C3', stroke: accent, 'stroke-width': 1.1, 'stroke-linejoin': 'round' }, pg);
  line(-24, -2, 26, 0, { stroke: accent, 'stroke-width': 1.2 }, pg);
  return pg;
}

/**
 * Draws ANY of the 22 authentic postmarks in its exact native art style!
 * Used inside each world's climax/stamp beat, in the atlas drawer, and on the Outro envelope!
 */
export function drawPostmark(styleId, parent, cx, cy, scale = 1, rotDeg = 0) {
  const pg = g({ transform: `translate(${cx},${cy}) rotate(${rotDeg}) scale(${scale})` }, parent);

  switch (styleId) {
    case 'collage': {
      // Sawtooth jagged red-black square stamp 「急件」
      let d = '';
      const s = 34;
      for (let i = 0; i < 6; i++) d += `${i === 0 ? 'M' : 'L'} ${-s + i * 11.3} ${-s + (i % 2 ? 4 : -3)} `;
      for (let i = 0; i < 6; i++) d += `L ${s + (i % 2 ? -4 : 3)} ${-s + i * 11.3} `;
      for (let i = 0; i < 6; i++) d += `L ${s - i * 11.3} ${s + (i % 2 ? -4 : 3)} `;
      for (let i = 0; i < 6; i++) d += `L ${-s + (i % 2 ? 4 : -3)} ${s - i * 11.3} `;
      path(d + 'Z', { fill: '#D91E26', stroke: '#111111', 'stroke-width': 3.2 }, pg);
      rect(-24, -22, 48, 44, { fill: 'none', stroke: '#FAF7F0', 'stroke-width': 2.2 }, pg);
      text(0, 10, '急件', { fill: '#FAF7F0', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 22, 'font-weight': 900 }, pg);
      break;
    }
    case 'starrail': {
      // Punched star ticket hole with golden rim
      circle(0, 0, 31, { fill: '#0C1738', stroke: '#F4C869', 'stroke-width': 3 }, pg);
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? 22 : 9.5;
        pts.push(`${Math.cos(a) * r},${Math.sin(a) * r}`);
      }
      polygon(pts.join(' '), { fill: '#04060E', stroke: '#FFE6A8', 'stroke-width': 2.5 }, pg);
      circle(0, 0, 26, { fill: 'none', stroke: '#F4C869', 'stroke-width': 1.2, 'stroke-dasharray': '3,3' }, pg);
      break;
    }
    case 'fantasy': {
      // Gold heraldic wax seal with ribbons
      polygon('-12,20 -18,42 -6,34 0,40 0,20', { fill: '#B63228', stroke: '#7A1B14', 'stroke-width': 1.5 }, pg);
      polygon('12,20 18,42 6,34 0,40 0,20', { fill: '#B63228', stroke: '#7A1B14', 'stroke-width': 1.5 }, pg);
      circle(0, 0, 30, { fill: '#D8A845', stroke: '#875F18', 'stroke-width': 3 }, pg);
      circle(0, 0, 22, { fill: 'none', stroke: '#FFF0B8', 'stroke-width': 1.8 }, pg);
      path('M -11 6 L -14 -8 L -5 -1 L 0 -13 L 5 -1 L 14 -8 L 11 6 Z', { fill: '#FFF0B8', stroke: '#875F18', 'stroke-width': 1.2 }, pg);
      break;
    }
    case 'campus': {
      // Rounded pale-blue visitor pass stamp
      rect(-34, -22, 68, 44, { rx: 12, fill: '#EBF5FF', stroke: '#3E9BFF', 'stroke-width': 3.5 }, pg);
      rect(-29, -17, 58, 34, { rx: 8, fill: 'none', stroke: '#6AB8FF', 'stroke-width': 1.4, 'stroke-dasharray': '4,2' }, pg);
      text(0, -1, '访客', { fill: '#1E6FD9', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 16, 'font-weight': 800 }, pg);
      text(0, 14, 'VISITOR', { fill: '#3E9BFF', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 9.5, 'font-weight': 700 }, pg);
      break;
    }
    case 'galgame': {
      // Heart-shaped sakura sticker seal
      path('M 0 26 C -34 2 -36 -26 -14 -26 C -4 -26 0 -16 0 -10 C 0 -16 4 -26 14 -26 C 36 -26 34 2 0 26 Z', {
        fill: '#FF9BB8', stroke: '#FFFFFF', 'stroke-width': 3.2,
      }, pg);
      path('M 0 20 C -26 2 -27 -19 -11 -19 C -3 -19 0 -11 0 -6 C 0 -11 3 -19 11 -19 C 27 -19 26 2 0 20 Z', {
        fill: 'none', stroke: '#F05688', 'stroke-width': 1.4,
      }, pg);
      circle(0, -1, 5.5, { fill: '#FFE4EE' }, pg);
      break;
    }
    case 'chibi': {
      // Cute candy sticker stamp
      circle(-28, 0, 10, { fill: '#FF85A1', stroke: '#5C3A2E', 'stroke-width': 2.5 }, pg);
      circle(28, 0, 10, { fill: '#FF85A1', stroke: '#5C3A2E', 'stroke-width': 2.5 }, pg);
      ellipse(0, 0, 26, 22, { fill: '#FFE066', stroke: '#5C3A2E', 'stroke-width': 3 }, pg);
      line(-12, -18, -6, 19, { stroke: '#FF85A1', 'stroke-width': 5, opacity: 0.85 }, pg);
      line(6, -19, 12, 18, { stroke: '#8CE0CF', 'stroke-width': 5, opacity: 0.85 }, pg);
      text(0, 6, '甜', { fill: '#5C3A2E', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 16, 'font-weight': 900 }, pg);
      break;
    }
    case 'idol': {
      // Star rating PERFECT stamp
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? 36 : 19;
        pts.push(`${Math.cos(a) * r},${Math.sin(a) * r}`);
      }
      polygon(pts.join(' '), { fill: '#FF3CA6', stroke: '#FFE84A', 'stroke-width': 3 }, pg);
      text(0, 4, 'PERFECT', { fill: '#FFFFFF', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 9.5, 'font-weight': 900 }, pg);
      break;
    }
    case 'rubberhose': {
      // 1930s silent intertitle ornate border stamp
      rect(-38, -24, 76, 48, { fill: '#181818', stroke: '#EFEAD9', 'stroke-width': 3, rx: 4 }, pg);
      rect(-33, -19, 66, 38, { fill: 'none', stroke: '#EFEAD9', 'stroke-width': 1.5, rx: 2 }, pg);
      [[-33, -19], [33, -19], [-33, 19], [33, 19]].forEach(([x, y]) => {
        circle(x, y, 4.5, { fill: '#EFEAD9' }, pg);
      });
      text(0, 7, '好家伙!', { fill: '#EFEAD9', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 15.5, 'font-weight': 900 }, pg);
      break;
    }
    case 'anime': {
      // Commemorative railway station circle stamp
      circle(0, 0, 32, { fill: '#F8FAFF', stroke: '#2B5BA8', 'stroke-width': 3.5 }, pg);
      circle(0, 0, 26, { fill: 'none', stroke: '#2B5BA8', 'stroke-width': 1.2 }, pg);
      path('M -20 6 Q 0 -10 20 6', { fill: 'none', stroke: '#E07A3C', 'stroke-width': 2.5 }, pg);
      text(0, -10, '道口纪念', { fill: '#2B5BA8', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 10.5, 'font-weight': 700 }, pg);
      text(0, 19, '2026·12', { fill: '#2B5BA8', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 9.5, 'font-weight': 700 }, pg);
      break;
    }
    case 'occult': {
      // Astrolabe occult circular seal
      circle(0, 0, 32, { fill: '#E8DCC2', stroke: '#5C2618', 'stroke-width': 3 }, pg);
      circle(0, 0, 24, { fill: 'none', stroke: '#8C3B2B', 'stroke-width': 1.6, 'stroke-dasharray': '4,2' }, pg);
      circle(0, 0, 14, { fill: 'none', stroke: '#5C2618', 'stroke-width': 1.5 }, pg);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        line(Math.cos(a) * 14, Math.sin(a) * 14, Math.cos(a) * 31, Math.sin(a) * 31, { stroke: '#8C3B2B', 'stroke-width': 1.3 }, pg);
      }
      polygon('0,-12 10,8 -10,8', { fill: 'none', stroke: '#5C2618', 'stroke-width': 1.8 }, pg);
      circle(0, 1, 3.2, { fill: '#8C3B2B' }, pg);
      break;
    }
    case 'industrial': {
      // Barcode inspection sticker 「已检」
      rect(-38, -22, 76, 44, { fill: '#F2C200', stroke: '#1A1D20', 'stroke-width': 3 }, pg);
      const bars = [-30, -25, -22, -16, -12, -6, -3, 2, 7, 10];
      bars.forEach((bx, i) => {
        rect(bx, -15, i % 2 === 0 ? 3 : 1.5, 16, { fill: '#1A1D20' }, pg);
      });
      rect(14, -15, 20, 16, { fill: '#1A1D20' }, pg);
      text(24, -3, 'OK', { fill: '#39FF88', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 10, 'font-weight': 900 }, pg);
      text(0, 16, '已检 · VERIFIED', { fill: '#1A1D20', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 9, 'font-weight': 900 }, pg);
      break;
    }
    case 'blueprint': {
      // Engineering approval title-block stamp
      rect(-38, -22, 76, 44, { fill: '#0F4C81', stroke: '#E6F3FF', 'stroke-width': 2.5 }, pg);
      line(-38, -4, 38, -4, { stroke: '#7FD1FF', 'stroke-width': 1.2 }, pg);
      line(0, -22, 0, -4, { stroke: '#7FD1FF', 'stroke-width': 1.2 }, pg);
      text(-19, -9, 'APRV', { fill: '#7FD1FF', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 8.5 }, pg);
      text(19, -9, '#12', { fill: '#FFF', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 9 }, pg);
      text(0, 14, '审核签章', { fill: '#E6F3FF', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 13, 'font-weight': 700 }, pg);
      break;
    }
    case 'ink': {
      // Square vermilion Chinese seal (朱文印)
      rect(-26, -26, 52, 52, { fill: '#FAF2E1', stroke: '#B63228', 'stroke-width': 4.5, rx: 3 }, pg);
      rect(-20, -20, 40, 40, { fill: 'none', stroke: '#B63228', 'stroke-width': 1.5 }, pg);
      text(0, 10, '信', { fill: '#B63228', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 30, 'font-weight': 900 }, pg);
      break;
    }
    case 'ukiyoe': {
      // Post-station vertical woodblock cartouche seal
      rect(-19, -32, 38, 64, { fill: '#C85038', stroke: '#231F1D', 'stroke-width': 3 }, pg);
      rect(-14, -27, 28, 54, { fill: '#F3E5C8', stroke: '#231F1D', 'stroke-width': 1.5 }, pg);
      text(0, -6, '驿', { fill: '#C85038', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 22, 'font-weight': 900 }, pg);
      text(0, 20, '印', { fill: '#1D4270', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 20, 'font-weight': 900 }, pg);
      break;
    }
    case 'papercut': {
      // Circular window-lattice paper cut (窗花)
      circle(0, 0, 30, { fill: '#D9432F', stroke: '#FAF3E3', 'stroke-width': 2.5 }, pg);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ellipse(Math.cos(a) * 16, Math.sin(a) * 16, 8, 3.8, {
          fill: '#FAF3E3', transform: `rotate(${(a * 180) / Math.PI} ${Math.cos(a) * 16} ${Math.sin(a) * 16})`,
        }, pg);
      }
      circle(0, 0, 7, { fill: '#FAF3E3' }, pg);
      break;
    }
    case 'impression': {
      // Painter impasto signature stroke
      ellipse(0, 2, 36, 18, { fill: '#F2D27E', opacity: 0.72, transform: 'rotate(-8)' }, pg);
      path('M -28 8 Q -14 -14 0 4 T 28 -8', { fill: 'none', stroke: '#2A4E6C', 'stroke-width': 5.5, 'stroke-linecap': 'round' }, pg);
      path('M -22 14 Q 0 2 24 10', { fill: 'none', stroke: '#C95A6E', 'stroke-width': 3.5, 'stroke-linecap': 'round' }, pg);
      text(0, -10, 'P.M.', { fill: '#22364A', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 12, 'font-style': 'italic', 'font-weight': 700 }, pg);
      break;
    }
    case 'popart': {
      // Comic halftone burst POW!
      const pts = [];
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        const r = i % 2 === 0 ? 37 : 22;
        pts.push(`${Math.cos(a) * r},${Math.sin(a) * r * 0.78}`);
      }
      polygon(pts.join(' '), { fill: '#FFEA00', stroke: '#111111', 'stroke-width': 3 }, pg);
      polygon(pts.join(' '), { fill: 'url(#patHalftoneRed)', opacity: 0.7 }, pg);
      text(0, 8, 'POW!', { fill: '#E52222', stroke: '#111111', 'stroke-width': 1.2, 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 19, 'font-weight': 900 }, pg);
      break;
    }
    case 'graffiti': {
      // Spray stencil badge
      rect(-34, -22, 68, 44, { rx: 6, fill: '#201B20', stroke: '#B7FF00', 'stroke-width': 3.5 }, pg);
      text(0, 4, 'TAG-18', { fill: '#FF3E9B', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 15, 'font-weight': 900 }, pg);
      circle(-22, 16, 3, { fill: '#B7FF00' }, pg);
      rect(-23.5, 16, 3, 11, { fill: '#B7FF00', rx: 1.5 }, pg);
      break;
    }
    case 'pixel': {
      // Crisp pixel CLEAR stamp
      rect(-40, -18, 80, 36, { fill: '#141A30', stroke: '#F8D820', 'stroke-width': 4, 'shape-rendering': 'crispEdges' }, pg);
      text(0, 2, 'STAGE', { fill: '#F8D820', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 11, 'font-weight': 900 }, pg);
      text(0, 14, 'CLEAR', { fill: '#48F07A', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 12, 'font-weight': 900 }, pg);
      break;
    }
    case 'cyberpunk': {
      // Glowing QR code stamp
      rect(-28, -28, 56, 56, { fill: '#0B071E', stroke: '#00F0FF', 'stroke-width': 3 }, pg);
      const grid = [
        [1, 1, 1, 0, 1, 1, 1],
        [1, 0, 1, 1, 1, 0, 1],
        [1, 1, 1, 0, 1, 1, 1],
        [0, 1, 0, 1, 0, 1, 0],
        [1, 1, 1, 1, 0, 1, 1],
        [1, 0, 1, 0, 1, 0, 1],
        [1, 1, 1, 1, 1, 1, 1],
      ];
      grid.forEach((row, r) => row.forEach((c, col) => {
        if (c) rect(-21 + col * 6, -21 + r * 6, 5.2, 5.2, { fill: (r + col) % 3 === 0 ? '#FF29A8' : '#00F0FF' }, pg);
      }));
      break;
    }
    case 'vaporwave': {
      // Retro Win95 dialog stamp 「邮件已发送」
      rect(-38, -24, 76, 48, { fill: '#C8C8D4', stroke: '#FFFFFF', 'stroke-width': 2 }, pg);
      rect(-36, -22, 72, 14, { fill: '#8824B8' }, pg);
      text(-32, -11, 'MAIL.EXE', { fill: '#FFFFFF', 'font-family': FONTS.mono, 'font-size': 8.5, 'font-weight': 700 }, pg);
      text(0, 11, '邮件已发送', { fill: '#1B1040', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 11.5, 'font-weight': 800 }, pg);
      break;
    }
    case 'glitch':
    default: {
      // Corrupted RGB-split warning icon stamp
      polygon('0,-26 30,22 -30,22', { fill: 'none', stroke: '#FF0055', 'stroke-width': 4, transform: 'translate(-5,0)' }, pg);
      polygon('0,-26 30,22 -30,22', { fill: 'none', stroke: '#00FFEE', 'stroke-width': 4, transform: 'translate(5,0)' }, pg);
      polygon('0,-26 30,22 -30,22', { fill: '#111118', stroke: '#FFFFFF', 'stroke-width': 2.5 }, pg);
      text(0, 13, '!', { fill: '#FFFFFF', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 26, 'font-weight': 900 }, pg);
      break;
    }
  }
  return pg;
}

/**
 * Draws a charming compact pelican caricature in each of the 22 distinct art styles
 * for the Outro group photo where ALL 22 pelicans ride in together!
 */
export function drawMiniPelican(styleId, parent, cx, cy, scale = 1, phase = 0, cheer = 0) {
  const world = WORLDS.find((w) => w.id === styleId) || WORLDS[0];
  const mg = g({ transform: `translate(${cx},${cy}) scale(${scale})` }, parent);
  const hop = Math.sin(phase * Math.PI * 2) * (styleId === 'rubberhose' ? 8 : 3.5);
  const body = g({ transform: `translate(0,${hop})` }, mg);

  const wAngle = phase * Math.PI * 4;
  // Tiny style-authentic wheel pair
  const wheelStyle = (() => {
    if (styleId === 'collage') return { rim: '#111', fill: '#D91E26', dash: null };
    if (styleId === 'starrail') return { rim: '#F4C869', fill: '#0C1738', dash: '4,2' };
    if (styleId === 'blueprint') return { rim: '#0F4C81', fill: '#1B66A6', dash: '4,2' };
    if (styleId === 'cyberpunk') return { rim: '#00F0FF', fill: '#0B071E', dash: null };
    if (styleId === 'vaporwave') return { rim: '#8824B8', fill: '#FFE2F4', dash: '3,2' };
    if (styleId === 'ink') return { rim: '#1E1D1B', fill: 'none', dash: null };
    if (styleId === 'pixel') return { rim: '#111', fill: '#F8D820', dash: null };
    if (styleId === 'popart') return { rim: '#111', fill: '#FFEA00', dash: null };
    if (styleId === 'papercut') return { rim: '#2A3E4C', fill: '#FFFFFF', dash: null };
    if (styleId === 'fantasy') return { rim: '#875F18', fill: '#FFF0B8', dash: null };
    if (styleId === 'campus') return { rim: '#1E6FD9', fill: '#EBF5FF', dash: null };
    if (styleId === 'industrial') return { rim: '#22262A', fill: '#F2C200', dash: null };
    return { rim: world.ink === '#FFFFFF' || world.ink === '#FFF5DA' || world.ink === '#E6F3FF' || world.ink === '#F8FAFF' ? '#2A2520' : world.ink, fill: 'none', dash: null };
  })();

  if (styleId === 'pixel') {
    rect(-34, -8, 22, 22, { fill: wheelStyle.fill, stroke: wheelStyle.rim, 'stroke-width': 3, 'shape-rendering': 'crispEdges' }, body);
    rect(12, -8, 22, 22, { fill: wheelStyle.fill, stroke: wheelStyle.rim, 'stroke-width': 3, 'shape-rendering': 'crispEdges' }, body);
    rect(-20, -40, 36, 26, { fill: '#FFFFFF', stroke: '#111', 'stroke-width': 3, 'shape-rendering': 'crispEdges' }, body);
    rect(10, -56, 20, 20, { fill: '#FFFFFF', stroke: '#111', 'stroke-width': 3, 'shape-rendering': 'crispEdges' }, body);
    rect(26, -50, 28, 12, { fill: '#F8A820', stroke: '#111', 'stroke-width': 2.5, 'shape-rendering': 'crispEdges' }, body);
    rect(20, -52, 5, 5, { fill: '#111', 'shape-rendering': 'crispEdges' }, body);
    if (cheer > 0) text(0, -68, '+1UP', { fill: '#28C840', stroke: '#111', 'stroke-width': 1, 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 15, 'font-weight': 900 }, body);
    return mg;
  }

  // Wheels
  const rW = styleId === 'chibi' ? 12 : 16;
  drawSpokedWheel(g({ transform: `translate(${-24},2)` }, body), rW, wAngle, {
    rimColor: wheelStyle.rim, fill: wheelStyle.fill, tireWidth: 3.2, spokeColor: wheelStyle.rim, spokeWidth: 1, spokes: 4, strokeDasharray: wheelStyle.dash,
  });
  drawSpokedWheel(g({ transform: `translate(${24},2)` }, body), rW, wAngle, {
    rimColor: wheelStyle.rim, fill: wheelStyle.fill, tireWidth: 3.2, spokeColor: wheelStyle.rim, spokeWidth: 1, spokes: 4, strokeDasharray: wheelStyle.dash,
  });
  line(-24, 2, 24, 2, { stroke: wheelStyle.rim, 'stroke-width': 2.6 }, body);

  // Distinct body color & outline per style
  const bodyColors = {
    collage: ['#111111', '#D91E26', '#FAF7F0'],
    starrail: ['#0E1C44', '#F4C869', '#FFE6A8'],
    fantasy: ['#FFF9EC', '#D8A845', '#D9432F'],
    campus: ['#FFFFFF', '#3E9BFF', '#FFAD60'],
    galgame: ['#FFF3F7', '#F28FB0', '#FFCB6B'],
    chibi: ['#FFFDF6', '#5C3A2E', '#FF85A1'],
    idol: ['#FFFFFF', '#FF3CA6', '#FFE84A'],
    rubberhose: ['#EFEAD9', '#111111', '#111111'],
    anime: ['#F8FAFF', '#2B5BA8', '#FFCD85'],
    occult: ['#E5D6B6', '#3A281A', '#8C3B2B'],
    industrial: ['#CFD4D8', '#1C1E21', '#F2C200'],
    blueprint: ['#0F4C81', '#E6F3FF', '#7FD1FF'],
    ink: ['#F4ECDB', '#1E1D1B', '#B63228'],
    ukiyoe: ['#E9E2CE', '#1D4270', '#C85038'],
    papercut: ['#FFFFFF', '#2A3E4C', '#D97A5E'],
    impression: ['#F5E4B8', '#3F6575', '#C984A0'],
    popart: ['#FFEA00', '#111111', '#E52222'],
    graffiti: ['#FFFFFF', '#FF3E9B', '#B7FF00'],
    cyberpunk: ['#160B36', '#00F0FF', '#FF29A8'],
    vaporwave: ['#E6DDF5', '#FF77C8', '#47E4FF'],
    glitch: ['#FFFFFF', '#FF0055', '#00FFEE'],
  };
  const [fill, stroke, accent] = bodyColors[styleId] || ['#FAF7F0', '#1E1E1E', '#E7A33A'];

  const headR = styleId === 'chibi' ? 18 : 11;
  const bodyRx = styleId === 'chibi' ? 15 : 22;
  const bodyRy = styleId === 'chibi' ? 12 : 14;
  const filt = styleId === 'glitch' ? 'url(#fltRgbSplit)' : styleId === 'ink' ? 'url(#fltInkSpread)' : null;
  const sg = g({ filter: filt }, body);

  // Body & neck
  if (styleId === 'fantasy') {
    polygon('-28,-22 -4,-28 -18,-6', { fill: '#D9432F', stroke, 'stroke-width': 1.8 }, sg);
  }
  ellipse(-2, -26, bodyRx, bodyRy, { fill, stroke, 'stroke-width': styleId === 'popart' ? 3.5 : 2.5 }, sg);
  path('M 8 -32 Q 16 -46 14 -54', { fill: 'none', stroke, 'stroke-width': styleId === 'chibi' ? 12 : 9, 'stroke-linecap': 'round' }, sg);
  path('M 8 -32 Q 16 -46 14 -54', { fill: 'none', stroke: fill, 'stroke-width': styleId === 'chibi' ? 8 : 5.5, 'stroke-linecap': 'round' }, sg);
  circle(14, -54, headR, { fill, stroke, 'stroke-width': styleId === 'popart' ? 3.5 : 2.5 }, sg);

  // Beak
  path(`M ${14 + headR * 0.7} -55 L ${42 + headR * 0.4} -50 Q 34 -37 ${14 + headR * 0.6} -48 Z`, {
    fill: accent, stroke, 'stroke-width': 2, 'stroke-linejoin': 'round',
  }, sg);

  // Eyes / accessories per style
  if (styleId === 'campus') {
    ellipse(14, -74, 13, 3.5, { fill: 'none', stroke: '#3E9BFF', 'stroke-width': 2.5 }, sg);
  } else if (styleId === 'industrial' || styleId === 'cyberpunk') {
    rect(12, -59, 13, 7, { rx: 2, fill: styleId === 'cyberpunk' ? '#00F0FF' : '#F2C200', stroke }, sg);
  } else if (styleId === 'rubberhose') {
    // Pie-cut eye
    path('M 19 -56 m -5 0 a 5 5 0 1 0 10 0 a 5 5 0 1 0 -10 0 M 19 -56 L 23 -59', { fill: stroke }, sg);
  } else {
    circle(19, -56, 2.6, { fill: stroke }, sg);
  }

  // Cheer reactions at the final bell chime!
  if (cheer > 0) {
    if (styleId === 'popart') text(0, -76, 'DING!', { fill: '#E52222', stroke: '#111', 'stroke-width': 0.9, 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 15, 'font-weight': 900 }, body);
    else if (styleId === 'ink') circle(34, -72 - cheer * 8, 5, { fill: '#1E1D1B', opacity: 0.7 }, body);
    else if (styleId === 'vaporwave') line(-32, -62 + cheer * 8, 36, -62 + cheer * 8, { stroke: '#47E4FF', 'stroke-width': 2.2 }, body);
    else if (styleId === 'idol' || styleId === 'galgame') text(22, -74 - cheer * 5, '♪', { fill: accent, 'font-size': 19, 'font-weight': 900 }, body);
  }
  return mg;
}
