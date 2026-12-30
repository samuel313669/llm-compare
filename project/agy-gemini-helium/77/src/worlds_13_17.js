// Worlds 13–17:
// 13 Chinese Ink Painting | 14 Ukiyo-e | 15 Paper Cut
// 16 Impressionism        | 17 Pop Art

import {
  FONTS, STAGE_W, STAGE_H, clamp, lerp, invLerp, smoothstep,
  easeOutCubic, easeInOutCubic, easeOutBack, stepped, integratePhase, mulberry32,
} from './constants.js';
import { g, path, rect, circle, ellipse, line, polyline, polygon, text } from './svg_util.js';
import {
  drawSpokedWheel, drawEnvelope, drawTitleCard, drawPostmark, drawPaperAirplane,
} from './pelican_rig.js';

// ============================================================================
// WORLD 13: 水墨国风 (Chinese Ink Painting)
// Tall vertical landscape scroll mounted on silk border; pan down to pavilion & scholar!
// ============================================================================
export function renderInk(layer, t, world) {
  const stopSpeed = (s) => (s > 1.8 && s < 4.1 ? 0 : 0.72);
  const phase = integratePhase(t, stopSpeed);

  // Dark gallery wall behind mounted vertical hanging scroll
  rect(0, 0, STAGE_W, STAGE_H, { fill: '#2B2520' }, layer);
  // Silk mounting brocade borders & wooden scroll rollers
  rect(420, 0, 1080, 1080, { fill: '#CFC2A6', stroke: '#8E7D60', 'stroke-width': 6 }, layer);
  rect(470, 0, 980, 1080, { fill: 'url(#gradXuanPaper)' }, layer);

  // Subtle camera pan DOWN the tall vertical landscape scroll
  const panY = lerp(180, -90, easeInOutCubic(invLerp(0, 3.0, t)));
  const scrollG = g({ transform: `translate(0,${panY})` }, layer);

  // Layered shan-shui ink mountains fading into mist
  path('M 470 280 Q 720 60 980 180 T 1450 90 L 1450 420 L 470 420 Z', { fill: '#4E4C47', opacity: 0.25 }, scrollG);
  path('M 470 430 Q 680 180 940 340 Q 1180 200 1450 380 L 1450 580 L 470 580 Z', { fill: '#3B3934', opacity: 0.42 }, scrollG);
  path('M 470 560 Q 760 400 1090 540 Q 1280 460 1450 520 L 1450 740 L 470 740 Z', { fill: '#23211E', opacity: 0.58 }, scrollG);

  // Drifting ink mist bands across waist of mountain
  ellipse(860 + t * 24, 490, 360, 58, { fill: '#F3EBD8', opacity: 0.72 }, scrollG);
  ellipse(1140 - t * 18, 630, 320, 44, { fill: '#F3EBD8', opacity: 0.62 }, scrollG);

  // Subtle Easter egg: cross-style paper airplane gliding in upper misty peaks!
  drawPaperAirplane(scrollG, lerp(520, 1410, invLerp(0.6, 5.2, t)), 165 + Math.sin(t * 2) * 18, 0.66, -6, '#F4ECDB', '#B63228');

  // Bamboo grove left
  for (let i = 0; i < 4; i++) {
    const bx = 540 + i * 28;
    line(bx, 980, bx + (i - 1) * 8, 520 + i * 24, { stroke: '#22201D', 'stroke-width': 6 - i * 0.7, opacity: 0.78 }, scrollG);
    for (let k = 0; k < 4; k++) {
      line(bx - 12, 640 + k * 70, bx + 26, 628 + k * 70, { stroke: '#22201D', 'stroke-width': 3.2 }, scrollG);
    }
  }

  // Stone arch bridge over mountain stream & winding trail
  path('M 470 860 Q 780 800 940 770 Q 1120 740 1450 780', { fill: 'none', stroke: '#D8CEB6', 'stroke-width': 48 }, scrollG);
  path('M 660 830 Q 780 760 900 818', { fill: 'none', stroke: '#3B3934', 'stroke-width': 16 }, scrollG);
  // Flowing water ink lines
  path('M 480 910 Q 760 940 940 900 T 1440 940', { fill: 'none', stroke: '#6E6B64', 'stroke-width': 3, opacity: 0.55 }, scrollG);

  // Scholar's Pavilion right
  const pav = g({ transform: 'translate(1200,665)' }, scrollG);
  line(-86, 14, -86, 128, { stroke: '#2B241E', 'stroke-width': 8 }, pav);
  line(86, 14, 86, 128, { stroke: '#2B241E', 'stroke-width': 8 }, pav);
  path('M -134 18 Q 0 -64 134 18 Q 84 6 0 -10 Q -84 6 -134 18 Z', { fill: '#22201D', filter: 'url(#fltInkSpread)' }, pav);
  // Scholar painting at easel/desk
  circle(-18, 62, 16, { fill: '#1E1D1B' }, pav);
  rect(-34, 78, 32, 48, { rx: 10, fill: '#4A463F' }, pav);
  rect(26, 72, 62, 48, { fill: '#F7EFE0', stroke: '#3B3630', 'stroke-width': 2.5 }, pav);
  // Tiny pelican already painted inside scholar's painting! (meta twist!)
  if (t > 3.1) {
    circle(48, 102, 7, { fill: 'none', stroke: '#1E1D1B', 'stroke-width': 1.8 }, pav);
    circle(66, 102, 7, { fill: 'none', stroke: '#1E1D1B', 'stroke-width': 1.8 }, pav);
    path('M 50 88 Q 58 76 68 86', { fill: 'none', stroke: '#1E1D1B', 'stroke-width': 2 }, pav);
  }
  // Inscription calligraphy floating onto envelope!
  if (t > 2.4 && t < 4.5) {
    line(-30, 74, -68 + Math.sin(t * 10) * 14, 86, { stroke: '#1E1D1B', 'stroke-width': 4 }, pav);
    text(960, 440, '万里风邮，画中相逢。', {
      fill: '#1E1D1B', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 42, 'font-weight': 700,
      opacity: smoothstep(2.4, 3.1, t),
    }, scrollG);
  }

  // Ink-wash Pelican: Enso one-stroke wheels & feibai dry-brush wing!
  const px = t < 1.8 ? lerp(580, 1030, easeOutCubic(t / 1.8)) : t > 4.1 ? lerp(1030, 1410, easeInOutCubic((t - 4.1) / 1.9)) : 1030;
  const inkP = g({ transform: `translate(${px},746) scale(0.92)`, filter: 'url(#fltInkSpread)' }, scrollG);
  // Enso one-stroke brush circles
  circle(-54, 0, 38, { fill: 'none', stroke: '#1E1D1B', 'stroke-width': 5.5, 'stroke-dasharray': '224,14', transform: `rotate(${phase * 720} -54 0)` }, inkP);
  circle(54, 0, 38, { fill: 'none', stroke: '#1E1D1B', 'stroke-width': 5.5, 'stroke-dasharray': '224,14', transform: `rotate(${phase * 720} 54 0)` }, inkP);
  polyline('-54,0 -6,0 42,-44 -26,-44 -54,0', { fill: 'none', stroke: '#2A2825', 'stroke-width': 4 }, inkP);
  path('M -56 -72 Q -10 -106 30 -64 Q -12 -46 -56 -72 Z', { fill: '#1E1D1B', opacity: 0.85 }, inkP);
  path('M -46 -76 Q 0 -92 38 -74', { fill: 'none', stroke: '#F4ECDB', 'stroke-width': 4, 'stroke-dasharray': '12,6' }, inkP); // feibai dry brush
  path('M 14 -72 Q 26 -108 18 -134', { fill: 'none', stroke: '#1E1D1B', 'stroke-width': 12, 'stroke-linecap': 'round' }, inkP);
  circle(20, -138, 16, { fill: '#1E1D1B' }, inkP);
  path('M 30 -142 L 88 -130 Q 68 -106 30 -126 Z', { fill: '#7D766B', stroke: '#1E1D1B', 'stroke-width': 3 }, inkP);
  drawEnvelope(inkP, 62, -52, 0.56, -8, { fill: '#FAF3E3', stroke: '#B63228', accentColor: '#B63228' });

  // Vertical poem & red seal stamp (朱文印)
  if (t > 3.1) {
    drawPostmark('ink', layer, 1340, 300, 1.55 * easeOutBack(invLerp(3.1, 3.6, t)), -4);
  }
  // Vertical hanging scroll title cartouche
  drawTitleCard(layer, world, { x: 164, y: 112, style: 'cartouche' });
}

// ============================================================================
// WORLD 14: 浮世绘 (Ukiyo-e)
// Horizontal woodblock print riding RIGHT -> LEFT under towering Great Wave!
// ============================================================================
export function renderUkiyoe(layer, t, world) {
  const phase = integratePhase(t, () => 1.05);

  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#gradUkiyoSky)' }, layer);
  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#patWoodgrain)' }, layer);

  // Mt. Fuji in background distance
  polygon('920,660 1160,360 1240,360 1480,660', { fill: '#355E8C', stroke: '#1D4270', 'stroke-width': 3 }, layer);
  polygon('1100,435 1160,360 1240,360 1300,435 1255,418 1220,446 1185,412 1140,442', { fill: '#F7EFE0', stroke: '#1D4270', 'stroke-width': 2.5 }, layer);

  // Stylized Ukiyo-e horizontal layered clouds
  [[320, 210], [820, 160], [1560, 230]].forEach(([cx, cy]) => {
    path(`M ${cx - 120} ${cy} H ${cx + 120} Q ${cx + 146} ${cy + 14} ${cx + 116} ${cy + 28} H ${cx - 116} Q ${cx - 146} ${cy + 14} ${cx - 120} ${cy} Z`, {
      fill: '#F7EFE0', stroke: '#A88E68', 'stroke-width': 2.5,
    }, layer);
  });

  // Stylized deep indigo sea swells behind the Great Wave
  rect(0, 610, STAGE_W, 130, { fill: '#1D4270' }, layer);
  path('M 0 650 Q 240 610 480 648 T 960 642 T 1440 652 T 1920 634 L 1920 740 L 0 740 Z', {
    fill: '#2D6DA3', stroke: '#231F1D', 'stroke-width': 2.5,
  }, layer);

  // Towering GREAT WAVE arching dramatically BEHIND the coastal road so riders pass cleanly in front!
  const surge = Math.sin(invLerp(0.4, 5.2, t) * Math.PI);
  const wScale = 0.72 + surge * 0.28;
  const wG = g({ transform: `translate(${lerp(-180, -30, surge)},${lerp(720, 640, surge)}) scale(${wScale})` }, layer);
  path('M -200 220 L -200 -240 C 120 -560 640 -610 890 -370 C 760 -400 570 -350 470 -200 C 370 -50 420 120 560 220 Z', {
    fill: '#1D4270', stroke: '#231F1D', 'stroke-width': 5,
  }, wG);
  path('M -120 200 C 110 -10 290 -300 710 -350 C 540 -255 390 -110 350 70', { fill: 'none', stroke: '#5C90BE', 'stroke-width': 20 }, wG);
  path('M -60 200 C 150 20 310 -240 620 -290', { fill: 'none', stroke: '#A4C5DC', 'stroke-width': 8, opacity: 0.75 }, wG);
  // Iconic clawing foam fingers curving cleanly overhead
  for (let i = 0; i < 10; i++) {
    const fx = 550 + i * 38;
    const fy = -395 + Math.sin(i * 0.75) * 32;
    path(`M ${fx} ${fy} Q ${fx + 46} ${fy - 34} ${fx + 66} ${fy + 22}`, {
      fill: '#F7EFE0', stroke: '#231F1D', 'stroke-width': 3.5, 'stroke-linecap': 'round',
    }, wG);
    circle(fx + 54, fy + 38, 6 + (i % 3) * 2.5, { fill: '#F7EFE0', stroke: '#231F1D', 'stroke-width': 2 }, wG);
  }

  // Drifting woodblock sakura blossoms right side
  [[1460, 220], [1560, 310], [1640, 440], [1390, 360], [1520, 490]].forEach(([sx, sy], i) => {
    const bx = sx - t * (16 + i * 3);
    const by = sy + Math.sin(t * 2 + i) * 14;
    ellipse(bx, by, 10, 6, { fill: '#E89BA5', stroke: '#8C3B3B', 'stroke-width': 1.2, transform: `rotate(${i * 38 + t * 22} ${bx} ${by})` }, layer);
  });

  // Seaside Edo highway foreground (pelican & courier ride completely unobstructed R -> L!)
  polygon('0,730 1920,690 1920,1080 0,1080', { fill: '#D5B98E', stroke: '#231F1D', 'stroke-width': 4 }, layer);
  path('M 0 760 Q 480 738 960 755 T 1920 730', { fill: 'none', stroke: '#B08F63', 'stroke-width': 4, 'stroke-dasharray': '28,22' }, layer);

  // Pelican riding R -> L alongside Edo Hikyaku courier!
  const px = lerp(1640, 340, easeInOutCubic(invLerp(0, 6, t)));
  const py = 788;

  // Running Edo Hikyaku courier carrying wooden mail box
  const hx = px + 210 + Math.sin(t * 7) * 24;
  const hG = g({ transform: `translate(${hx},${py - Math.abs(Math.sin(t * 14)) * 22})` }, layer);
  const legS = Math.sin(t * 16) * 26;
  line(0, -10, legS, 42, { stroke: '#231F1D', 'stroke-width': 9, 'stroke-linecap': 'round' }, hG);
  line(0, -10, -legS, 42, { stroke: '#231F1D', 'stroke-width': 9, 'stroke-linecap': 'round' }, hG);
  polygon('-24,-74 24,-74 32,-10 -32,-10', { fill: '#C85038', stroke: '#231F1D', 'stroke-width': 3 }, hG);
  circle(0, -96, 20, { fill: '#EED6B5', stroke: '#231F1D', 'stroke-width': 3 }, hG);
  rect(-18, -112, 36, 9, { fill: '#F7EFE0', stroke: '#231F1D', 'stroke-width': 2 }, hG); // headband
  // Pole & wooden mail box on shoulder
  line(-64, -74, 56, -86, { stroke: '#5C3B1E', 'stroke-width': 7 }, hG);
  rect(-82, -114, 48, 36, { fill: '#8C5B32', stroke: '#231F1D', 'stroke-width': 3 }, hG);

  // Ukiyo-e Indigo-blue Pelican riding R -> L (facing -1), clearly crisp in front!
  const pG = g({ transform: `translate(${px},${py}) scale(-1.26,1.26)` }, layer);
  drawSpokedWheel(g({ transform: 'translate(-66,0)' }, pG), 46, phase * Math.PI * 4, { rimColor: '#1D4270', tireWidth: 6, spokeColor: '#2D6DA3', spokes: 8 });
  drawSpokedWheel(g({ transform: 'translate(66,0)' }, pG), 46, phase * Math.PI * 4, { rimColor: '#1D4270', tireWidth: 6, spokeColor: '#2D6DA3', spokes: 8 });
  polyline('-66,0 -6,0 48,-54 -30,-54 -66,0', { fill: 'none', stroke: '#231F1D', 'stroke-width': 5 }, pG);
  ellipse(-12, -84, 46, 29, { fill: '#EFE2C2', stroke: '#1D4270', 'stroke-width': 4 }, pG);
  path('M -52 -82 Q -10 -106 30 -74', { fill: 'none', stroke: '#2D6DA3', 'stroke-width': 9, 'stroke-linecap': 'round' }, pG);
  circle(20, -142, 22, { fill: '#EFE2C2', stroke: '#1D4270', 'stroke-width': 4 }, pG);
  path('M 36 -146 L 106 -136 Q 86 -108 36 -128 Z', { fill: '#C85038', stroke: '#231F1D', 'stroke-width': 3.5 }, pG);
  drawEnvelope(pG, 72, -62, 0.62, -10, { fill: '#F7EFE0', stroke: '#1D4270', accentColor: '#C85038' });

  // Border frame & woodblock post-station seal
  rect(20, 20, STAGE_W - 40, STAGE_H - 40, { fill: 'none', stroke: '#231F1D', 'stroke-width': 10 }, layer);
  if (t > 3.6) {
    drawPostmark('ukiyoe', layer, 1590, 240, 1.55 * easeOutBack(invLerp(3.6, 4.1, t)), 4);
  }

  drawTitleCard(layer, world, { x: 1730, y: 64, style: 'cartouche' });
}

// ============================================================================
// WORLD 15: 剪纸艺术 (Paper Cut)
// Multi-layer diorama shadow box! White cut-paper pelican flips flat showing blank back!
// ============================================================================
export function renderPapercut(layer, t, world) {
  const phase = integratePhase(t, () => 0.95);
  const camX = -Math.sin(invLerp(0, 6, t) * Math.PI) * 58;

  // Deep shadow box interior wall + moon glow
  rect(0, 0, STAGE_W, STAGE_H, { fill: '#223342' }, layer);
  circle(980 + camX * 0.2, 270, 118, { fill: '#FAF3E3', filter: 'url(#fltPaperShadow)' }, layer);

  // Layer 1 (far forest hills)
  path(`M ${-100 + camX * 0.3} 620 Q ${420 + camX * 0.3} 420 ${960 + camX * 0.3} 570 T ${2100 + camX * 0.3} 520 L 2100 1080 L -100 1080 Z`, {
    fill: '#3B5668', filter: 'url(#fltPaperShadow)',
  }, layer);

  // Layer 2 (mid teal trees & fairy cottage)
  const l2 = g({ transform: `translate(${camX * 0.55},0)`, filter: 'url(#fltPaperShadow)' }, layer);
  path('M -100 720 Q 520 560 1120 680 T 2100 620 L 2100 1080 L -100 1080 Z', { fill: '#4E707D' }, l2);
  // Cut-paper cottage
  rect(1340, 510, 180, 140, { rx: 8, fill: '#E8CFA6' }, l2);
  polygon('1310,520 1430,400 1550,520', { fill: '#D97A5E' }, l2);
  rect(1410, 570, 42, 80, { rx: 18, fill: '#223342' }, l2);
  circle(1375, 560, 18, { fill: '#FFE29B' }, l2);

  // Paper fox peeking out, stealing letter (t = 1.6–4.0s), amused & returning it!
  const foxActive = t > 1.3 && t < 4.5;
  if (foxActive) {
    const fx = lerp(1160, 1340, smoothstep(1.8, 3.0, t)) - lerp(0, 180, smoothstep(3.6, 4.3, t));
    const fy = 688 - Math.sin(invLerp(1.3, 4.5, t) * Math.PI) * 32;
    const foxG = g({ transform: `translate(${fx},${fy})`, filter: 'url(#fltPaperShadow)' }, layer);
    ellipse(0, 16, 42, 22, { fill: '#D97A5E' }, foxG);
    polygon('-28,-2 0,-36 28,-2', { fill: '#D97A5E' }, foxG);
    polygon('-24,-18 -18,-54 -4,-26', { fill: '#FAF3E3' }, foxG);
    polygon('4,-26 18,-54 24,-18', { fill: '#FAF3E3' }, foxG);
    path('M -32 20 Q -76 28 -86 -8 Q -58 2 -32 10 Z', { fill: '#D97A5E' }, foxG);
    if (t > 1.75 && t < 4.1) {
      drawEnvelope(foxG, 36, -6, 0.56, 12, { fill: '#FAF3E3', stroke: '#D97A5E', accentColor: '#D97A5E' });
    }
  }

  // White cut-paper Pelican flipping thin side-on (scaleX -> -1 blank paper back!)
  const flipPhase = t > 2.6 && t < 3.65 ? Math.cos(invLerp(2.6, 3.65, t) * Math.PI * 2) : 1;
  const px = lerp(240, 1680, easeInOutCubic(invLerp(0, 6, t)));
  const pG = g({ transform: `translate(${px},746) scale(${flipPhase * 1.25},1.25)`, filter: 'url(#fltPaperShadow)' }, layer);
  const blankBack = flipPhase < 0;
  drawSpokedWheel(g({ transform: 'translate(-66,0)' }, pG), 46, phase * Math.PI * 4, { rimColor: '#FFFFFF', tireWidth: 7, spokeColor: '#D9CFC0', spokes: 6 });
  drawSpokedWheel(g({ transform: 'translate(66,0)' }, pG), 46, phase * Math.PI * 4, { rimColor: '#FFFFFF', tireWidth: 7, spokeColor: '#D9CFC0', spokes: 6 });
  polyline('-66,0 -6,0 48,-54 -30,-54 -66,0', { fill: 'none', stroke: '#FFFFFF', 'stroke-width': 6 }, pG);
  ellipse(-12, -84, 48, 30, { fill: '#FFFFFF', stroke: '#E0D6C4', 'stroke-width': 2 }, pG);
  circle(20, -142, 22, { fill: '#FFFFFF' }, pG);
  path('M 36 -146 L 106 -136 Q 86 -108 36 -128 Z', { fill: blankBack ? '#FFFFFF' : '#E8CFA6' }, pG);
  if (!blankBack) circle(26, -144, 4, { fill: '#223342' }, pG);
  if (t < 1.75 || t > 4.1) {
    drawEnvelope(pG, 72, -62, 0.56, -8, { fill: '#FFFFFF', stroke: '#D97A5E', accentColor: '#D97A5E' });
  }

  // Layer 3 (foreground framing mushrooms & cutout bushes)
  const l3 = g({ transform: `translate(${camX * 1.1},0)`, filter: 'url(#fltPaperShadow)' }, layer);
  path('M -120 880 Q 320 760 660 920 T 1340 940 T 2120 840 L 2120 1080 L -120 1080 Z', { fill: '#D97A5E' }, l3);
  [[240, 820, 1.0], [1640, 790, 1.15]].forEach(([mx, my, ms]) => {
    const mg = g({ transform: `translate(${mx},${my}) scale(${ms})` }, l3);
    rect(-14, 0, 28, 68, { rx: 8, fill: '#FAF3E3' }, mg);
    path('M -56 4 Q 0 -76 56 4 Z', { fill: '#E65A4F' }, mg);
    circle(-22, -24, 8, { fill: '#FAF3E3' }, mg);
    circle(18, -14, 6, { fill: '#FAF3E3' }, mg);
  });

  // Outer shadow-box wooden frame!
  rect(0, 0, STAGE_W, STAGE_H, { fill: 'none', stroke: '#E8CFA6', 'stroke-width': 44 }, layer);
  rect(22, 22, STAGE_W - 44, STAGE_H - 44, { fill: 'none', stroke: '#9E7B4F', 'stroke-width': 6 }, layer);

  if (t > 4.15) {
    drawPostmark('papercut', layer, 1580, 260, 1.55 * easeOutBack(invLerp(4.15, 4.65, t)), 8);
  }

  drawTitleCard(layer, world, {
    x: 68, y: 60, bg: '#FAF3E3', fg: '#2A3E4C', accent: '#D97A5E', border: '#2A3E4C', radius: 6,
  });
}

// ============================================================================
// WORLD 16: 印象派 (Impressionism)
// Oil painting resting on studio easel -> camera zooms into dappled Monet waterlily bridge!
// ============================================================================
export function renderImpression(layer, t, world) {
  const stopSpeed = (s) => (s > 1.8 && s < 3.4 ? 0 : 0.85);
  const phase = integratePhase(t, stopSpeed);

  // Zoom from easel frame into full canvas during first 1.2s
  const zoom = easeInOutCubic(invLerp(0, 1.15, t));
  rect(0, 0, STAGE_W, STAGE_H, { fill: '#4A4035' }, layer); // warm studio wall
  // Easel legs visible at start
  if (zoom < 0.99) {
    line(540, 140, 320, 1080, { stroke: '#7A5432', 'stroke-width': 28 }, layer);
    line(1380, 140, 1600, 1080, { stroke: '#7A5432', 'stroke-width': 28 }, layer);
    rect(180, 860, 1560, 36, { fill: '#8C6239' }, layer);
  }

  const canvasScale = lerp(0.76, 1.0, zoom);
  const cG = g({ transform: `translate(${960 * (1 - canvasScale)},${540 * (1 - canvasScale)}) scale(${canvasScale})` }, layer);

  // Canvas base
  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#gradImpSky)', stroke: '#C8B48C', 'stroke-width': zoom < 0.98 ? 18 : 0 }, cG);

  // Hundreds of deterministic short impressionist brush dabs!
  const rng = mulberry32(202616);
  // Waterlily pond lower half
  rect(0, 590, STAGE_W, 490, { fill: 'url(#gradImpWater)' }, cG);
  for (let i = 0; i < 120; i++) {
    const dx = rng() * 1920;
    const dy = rng() * 590;
    const col = dy < 320
      ? ['#A4D0E6', '#EBF2D8', '#F4DFB0', '#87B8D4'][i % 4]
      : ['#6C9D78', '#8BB578', '#4F8268', '#C9B37E', '#C984A0'][i % 5];
    ellipse(dx, dy, 26 + rng() * 22, 8 + rng() * 6, { fill: col, opacity: 0.65, transform: `rotate(${-15 + rng() * 30} ${dx} ${dy})` }, cG);
  }

  // Subtle Easter egg: cross-style paper airplane dabbed in soft pastel tones
  drawPaperAirplane(cG, lerp(-60, 1980, invLerp(1.0, 5.6, t)), 215 + Math.sin(t * 2) * 20, 0.72, -10, '#FAF3E3', '#C984A0');

  // Monet Japanese arch bridge spanning river garden
  path('M 760 610 Q 1120 420 1480 610', { fill: 'none', stroke: '#7CA892', 'stroke-width': 44 }, cG);
  path('M 760 568 Q 1120 378 1480 568', { fill: 'none', stroke: '#A2C9B4', 'stroke-width': 10 }, cG);
  for (let i = 0; i < 7; i++) {
    const bx = 840 + i * 94;
    const by = 528 - Math.sin((i / 6) * Math.PI) * 76;
    line(bx, by, bx, by + 44, { stroke: '#6A9480', 'stroke-width': 7 }, cG);
  }

  // Dappled water reflections & waterlilies
  for (let i = 0; i < 65; i++) {
    const wx = rng() * 1920 + Math.sin(t * 1.8 + i) * 8;
    const wy = 620 + rng() * 440;
    const col = ['#89B5B5', '#D6B882', '#64928D', '#E8A5B8'][i % 4];
    ellipse(wx, wy, 28 + rng() * 34, 6 + rng() * 4, { fill: col, opacity: 0.62 }, cG);
  }
  [[540, 880], [660, 910], [1160, 890], [1340, 840]].forEach(([lx, ly], i) => {
    ellipse(lx, ly, 44, 14, { fill: '#6C9D78', opacity: 0.85 }, cG);
    circle(lx + (i % 2 ? 12 : -8), ly - 4, 9, { fill: '#F0B6C8' }, cG);
  });

  // Painter on riverbank with easel painting the pelican!
  const pnt = g({ transform: 'translate(340,680)' }, cG);
  rect(44, -90, 84, 108, { fill: '#F2E8D0', stroke: '#8C6842', 'stroke-width': 4 }, pnt);
  if (t > 2.0) {
    // Tiny painted pelican + letter dabbed onto painter's canvas!
    circle(76, -24, 10, { fill: 'none', stroke: '#3F6575', 'stroke-width': 2.5 }, pnt);
    circle(102, -24, 10, { fill: 'none', stroke: '#3F6575', 'stroke-width': 2.5 }, pnt);
    ellipse(84, -46, 16, 10, { fill: '#F2D27E' }, pnt);
    if (t > 2.9) rect(98, -56, 14, 10, { fill: '#FFFFFF', stroke: '#C95A6E', 'stroke-width': 1.5 }, pnt);
  }
  ellipse(0, 12, 26, 48, { fill: '#5C4B3B' }, pnt);
  circle(0, -52, 22, { fill: '#E8C5A0' }, pnt);
  ellipse(0, -68, 38, 9, { fill: '#E5C67E' }, pnt); // straw hat!

  // Pelican riding diagonally toward & across arch bridge
  const px = lerp(580, 1340, easeInOutCubic(invLerp(0, 6, t)));
  const py = t < 2.2 ? lerp(735, 620, invLerp(0, 2.2, t)) : 610 - Math.sin(invLerp(2.2, 5.8, t) * Math.PI) * 95;
  // Lagging reflection in waterlily pond (0.45s behind!)
  const rx = lerp(580, 1340, easeInOutCubic(invLerp(0, 6, Math.max(0, t - 0.55))));
  const rf = g({ transform: `translate(${rx},835) scale(0.95,-0.55)`, opacity: 0.42 }, cG);
  ellipse(-12, -46, 46, 30, { fill: '#F5E4B8' }, rf);
  circle(20, -104, 22, { fill: '#F5E4B8' }, rf);
  circle(-54, 0, 38, { fill: 'none', stroke: '#3F6575', 'stroke-width': 6 }, rf);
  circle(54, 0, 38, { fill: 'none', stroke: '#3F6575', 'stroke-width': 6 }, rf);

  // Actual painterly dappled pelican
  const pel = g({ transform: `translate(${px},${py}) scale(1.05)` }, cG);
  drawSpokedWheel(g({ transform: 'translate(-56,0)' }, pel), 40, phase * Math.PI * 4, { rimColor: '#3F6575', spokeColor: '#F2D27E', tireWidth: 5, spokes: 6 });
  drawSpokedWheel(g({ transform: 'translate(56,0)' }, pel), 40, phase * Math.PI * 4, { rimColor: '#3F6575', spokeColor: '#F2D27E', tireWidth: 5, spokes: 6 });
  polyline('-56,0 -6,0 42,-46 -26,-46 -56,0', { fill: 'none', stroke: '#4A6E78', 'stroke-width': 4.5 }, pel);
  ellipse(-10, -74, 46, 28, { fill: '#F7EAC4', stroke: '#C9B282', 'stroke-width': 3 }, pel);
  ellipse(-24, -76, 18, 10, { fill: '#C984A0', opacity: 0.45 }, pel);
  circle(22, -130, 22, { fill: '#FFF4D8', stroke: '#C9B282', 'stroke-width': 2.5 }, pel);
  path('M 36 -134 L 98 -124 Q 78 -100 36 -116 Z', { fill: '#F2B86B' }, pel);
  drawEnvelope(pel, 66, -54, 0.56, -8, { fill: '#FFF7E8', stroke: '#C95A6E', accentColor: '#C95A6E' });

  if (t > 4.0) {
    drawPostmark('impression', cG, 1590, 240, 1.8 * easeOutBack(invLerp(4.0, 4.5, t)), -8);
  }

  drawTitleCard(layer, world, {
    x: 62, y: 50, bg: 'rgba(247,239,224,0.88)', fg: '#3B4236', accent: '#C984A0', border: '#6C9D78', font: FONTS.serif, radius: 10,
  });
}

// ============================================================================
// WORLD 17: 波普艺术 (Pop Art)
// Multi-panel comic page -> Bell DING! -> 2×2 Andy Warhol silkscreen grid!
// ============================================================================
export function renderPopArt(layer, t, world) {
  const phase = integratePhase(t, () => 1.15);
  const gridMode = t >= 2.85;

  rect(0, 0, STAGE_W, STAGE_H, { fill: '#FFFFFF' }, layer);

  if (!gridMode) {
    // Panel 1 (left top): Bell closeup
    rect(26, 26, 620, 460, { fill: '#0057FF', stroke: '#111111', 'stroke-width': 10 }, layer);
    rect(26, 26, 620, 460, { fill: 'url(#patHalftoneYellow)', opacity: 0.48 }, layer);
    circle(336, 265, 118, { fill: '#FFEA00', stroke: '#111111', 'stroke-width': 9 }, layer);
    path('M 230 220 Q 336 100 442 220', { fill: 'none', stroke: '#E52222', 'stroke-width': 14, opacity: t > 1.2 ? 1 : 0.2 }, layer);
    if (t > 1.1) {
      text(336, 396, '叮!', { fill: '#E52222', stroke: '#111111', 'stroke-width': 5, 'paint-order': 'stroke', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 126, 'font-weight': 900 }, layer);
    }

    // Panel 2 (left bottom): Comic hero yelling speech bubble
    rect(26, 512, 620, 542, { fill: '#FFEA00', stroke: '#111111', 'stroke-width': 10 }, layer);
    rect(26, 512, 620, 542, { fill: 'url(#patHalftoneRed)', opacity: 0.35 }, layer);
    circle(185, 860, 88, { fill: '#FFE2CC', stroke: '#111111', 'stroke-width': 8 }, layer);
    rect(140, 770, 90, 42, { fill: '#0057FF', stroke: '#111111', 'stroke-width': 6 }, layer);
    ellipse(430, 680, 178, 92, { fill: '#FFFFFF', stroke: '#111111', 'stroke-width': 7 }, layer);
    text(430, 672, '等等！那是', { fill: '#111111', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 34, 'font-weight': 900 }, layer);
    text(430, 718, '我的信吗？', { fill: '#E52222', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 38, 'font-weight': 900 }, layer);

    // Panel 3 (right large): Action ride ignoring hero!
    rect(672, 26, 1222, 1028, { fill: '#E52222', stroke: '#111111', 'stroke-width': 10 }, layer);
    rect(672, 26, 1222, 1028, { fill: 'url(#patHalftoneBlue)', opacity: 0.4 }, layer);
    const px = lerp(820, 1660, easeInOutCubic(invLerp(0, 2.8, t)));
    const pG = g({ transform: `translate(${px},700) scale(1.8)` }, layer);
    drawSpokedWheel(g({ transform: 'translate(-66,0)' }, pG), 46, phase * Math.PI * 4, { rimColor: '#111111', fill: '#FFEA00', tireWidth: 7, spokeColor: '#111111', spokes: 6 });
    drawSpokedWheel(g({ transform: 'translate(66,0)' }, pG), 46, phase * Math.PI * 4, { rimColor: '#111111', fill: '#FFEA00', tireWidth: 7, spokeColor: '#111111', spokes: 6 });
    polyline('-66,0 -6,0 48,-54 -30,-54 -66,0', { fill: 'none', stroke: '#111111', 'stroke-width': 6 }, pG);
    ellipse(-12, -84, 48, 30, { fill: '#FFFFFF', stroke: '#111111', 'stroke-width': 5 }, pG);
    circle(20, -142, 22, { fill: '#FFFFFF', stroke: '#111111', 'stroke-width': 5 }, pG);
    path('M 36 -146 L 106 -136 Q 86 -108 36 -128 Z', { fill: '#FFEA00', stroke: '#111111', 'stroke-width': 4.5 }, pG);
    drawEnvelope(pG, 72, -62, 0.62, -10, { fill: '#FFFFFF', stroke: '#111111', accentColor: '#0057FF' });
  } else {
    // 2×2 Andy Warhol Four-Color Silkscreen Grid! Last cell rides BACKWARDS!
    const cells = [
      { x: 24, y: 24, bg: '#FFEA00', pel: '#E52222', bk: '#0057FF', dir: 1 },
      { x: 972, y: 24, bg: '#0057FF', pel: '#FFEA00', bk: '#FF3CA6', dir: 1 },
      { x: 24, y: 552, bg: '#FF3CA6', pel: '#00E5FF', bk: '#FFEA00', dir: 1 },
      { x: 972, y: 552, bg: '#E52222', pel: '#FFFFFF', bk: '#00E5FF', dir: -1 },
    ];
    cells.forEach((c, i) => {
      const cg = g({ transform: `translate(${c.x},${c.y})` }, layer);
      rect(0, 0, 924, 504, { fill: c.bg, stroke: '#111111', 'stroke-width': 12 }, cg);
      rect(0, 0, 924, 504, { fill: 'url(#patHalftoneBlack)', opacity: 0.25 }, cg);
      const pg = g({ transform: `translate(462,330) scale(${1.35 * c.dir},1.35)` }, cg);
      drawSpokedWheel(g({ transform: 'translate(-66,0)' }, pg), 46, phase * Math.PI * 4 * c.dir, { rimColor: '#111111', fill: c.bk, tireWidth: 7, spokeColor: '#111111', spokes: 6 });
      drawSpokedWheel(g({ transform: 'translate(66,0)' }, pg), 46, phase * Math.PI * 4 * c.dir, { rimColor: '#111111', fill: c.bk, tireWidth: 7, spokeColor: '#111111', spokes: 6 });
      polyline('-66,0 -6,0 48,-54 -30,-54 -66,0', { fill: 'none', stroke: '#111111', 'stroke-width': 6 }, pg);
      ellipse(-12, -84, 48, 30, { fill: c.pel, stroke: '#111111', 'stroke-width': 5 }, pg);
      circle(20, -142, 22, { fill: c.pel, stroke: '#111111', 'stroke-width': 5 }, pg);
      path('M 36 -146 L 106 -136 Q 86 -108 36 -128 Z', { fill: c.bk, stroke: '#111111', 'stroke-width': 4.5 }, pg);
      if (Math.floor((t - 2.85) * 2) % 4 === i) {
        drawEnvelope(pg, 72, -62, 0.72, -12, { fill: '#FFFFFF', stroke: '#111111', accentColor: '#E52222' });
      }
      if (i === 3) {
        rect(40, 32, 200, 54, { rx: 10, fill: '#FFEA00', stroke: '#111111', 'stroke-width': 5 }, cg);
        text(140, 70, '← 骑反啦!', { fill: '#111111', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 30, 'font-weight': 900 }, cg);
      }
    });
    drawPostmark('popart', layer, 960, 540, 1.85 * easeOutBack(invLerp(3.6, 4.15, t)), -8);
  }

  drawTitleCard(layer, world, {
    x: 52, y: 48, bg: '#FFEA00', fg: '#111111', accent: '#E52222', border: '#111111', radius: 0,
  });
}
