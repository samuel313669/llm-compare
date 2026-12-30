// Worlds 07–12:
// 07 Idol Rhythm Game | 08 Rubber Hose Cartoon | 09 Modern Digital Anime
// 10 Retro Occult     | 11 Industrial Tech     | 12 Blueprint

import {
  FONTS, STAGE_W, STAGE_H, clamp, lerp, invLerp, smoothstep,
  easeOutCubic, easeInCubic, easeInOutCubic, easeOutBack, easeOutBounce,
  integratePhase, mulberry32,
} from './constants.js';
import { g, path, rect, circle, ellipse, line, polyline, polygon, text } from './svg_util.js';
import {
  drawSpokedWheel, drawEnvelope, drawTitleCard, drawPostmark, drawPaperAirplane,
} from './pelican_rig.js';

// ============================================================================
// WORLD 07: 偶像音游风 (Idol Rhythm Game)
// Dramatic front-perspective note highway leading to judge line & concert idol!
// ============================================================================
export function renderIdol(layer, t, world) {
  const phase = integratePhase(t, () => 1.0);
  const beatPulse = Math.pow(Math.max(0, 1 - ((t * 2) % 1) * 1.8), 2);
  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#gradIdolStage)' }, layer);

  // Sweeping spotlights & glowing backdrop rings
  [-320, 0, 320].forEach((dx, i) => {
    const sw = Math.sin(t * 2.1 + i * 2) * 160;
    polygon(`${960 + dx},0 ${840 + dx + sw},960 ${1080 + dx + sw},960`, {
      fill: i === 1 ? '#FFE84A' : i === 0 ? '#FF3CA6' : '#38E8FF', opacity: 0.12 + beatPulse * 0.08,
    }, layer);
  });
  circle(960, 290, 220 + beatPulse * 24, { fill: 'none', stroke: '#FF3CA6', 'stroke-width': 4, opacity: 0.55 }, layer);
  circle(960, 290, 260 + beatPulse * 30, { fill: 'none', stroke: '#38E8FF', 'stroke-width': 2.5, opacity: 0.45 }, layer);

  // Sea of lightsticks shifting to unified golden-cyan once idol reads address (t > 3.2s)!
  const unified = t > 3.2;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 24; col++) {
      const lx = col * 84 + (row % 2 ? 24 : 0) - 30;
      if (lx > 520 && lx < 1400 && row < 3) continue; // clear highway lane
      const ly = 560 + row * 125 + Math.sin(t * 12.56 + col) * 14;
      const colr = unified ? (col % 2 ? '#FFE84A' : '#38E8FF') : ['#FF3CA6', '#38E8FF', '#FFE84A', '#B56CFF'][(col + row) % 4];
      line(lx, ly, lx + Math.sin(t * 6.28 + col) * 18, ly - 52, {
        stroke: colr, 'stroke-width': 9, 'stroke-linecap': 'round', opacity: 0.82,
      }, layer);
    }
  }

  // Stage Idol singing address into microphone
  const idG = g({ transform: `translate(960,${290 - beatPulse * 12})` }, layer);
  polygon('-72,110 72,110 42,-28 -42,-28', { fill: '#FF3CA6', stroke: '#FFE84A', 'stroke-width': 3 }, idG);
  polygon('-62,48 62,48 92,132 -92,132', { fill: '#FFFFFF', stroke: '#38E8FF', 'stroke-width': 3 }, idG);
  circle(0, -68, 34, { fill: '#FFE5D8', stroke: '#3B2834', 'stroke-width': 2.5 }, idG);
  path('M -38 -72 Q 0 -116 38 -72 Q 20 -88 0 -86 Q -22 -88 -38 -72 Z', { fill: '#FF5CB8' }, idG);
  line(28, -2, 62, -26, { stroke: '#FFE5D8', 'stroke-width': 10, 'stroke-linecap': 'round' }, idG);
  circle(66, -34, 10, { fill: '#FFE84A', stroke: '#222', 'stroke-width': 2 }, idG); // microphone
  if (t > 2.6 && t < 4.5) {
    drawEnvelope(idG, -68, -6, 0.72, -16, { fill: '#FFF0FA', stroke: '#FF3CA6', accentColor: '#FFE84A' });
  }

  // Perspective Rhythm Highway
  polygon('810,415 1110,415 1530,960 390,960', { fill: 'rgba(18,8,48,0.88)', stroke: '#38E8FF', 'stroke-width': 4 }, layer);
  [0.25, 0.5, 0.75].forEach((f) => {
    line(lerp(810, 1110, f), 415, lerp(390, 1530, f), 960, { stroke: '#FF3CA6', 'stroke-width': 2, opacity: 0.45 }, layer);
  });
  // Glowing Judgement Line
  line(370, 862, 1550, 862, { stroke: '#FFE84A', 'stroke-width': 10, filter: 'url(#fltGlowGold)' }, layer);

  // Scrolling Rhythm Notes hitting the judge line on every half-second beat!
  for (let i = 0; i < 12; i++) {
    const noteT = i * 0.5;
    const prog = (t - (noteT - 1.6)) / 1.6;
    if (prog < 0 || prog > 1.05) continue;
    const p2 = prog * prog;
    const lane = i % 4;
    const nx1 = lerp(lerp(810, 1110, lane / 4), lerp(390, 1530, lane / 4), p2);
    const nx2 = lerp(lerp(810, 1110, (lane + 1) / 4), lerp(390, 1530, (lane + 1) / 4), p2);
    const ny = lerp(415, 862, p2);
    line(nx1 + 10, ny, nx2 - 10, ny, {
      stroke: i === 9 ? '#FF4252' : lane % 2 === 0 ? '#38E8FF' : '#FF3CA6',
      'stroke-width': 8 + p2 * 14, 'stroke-linecap': 'round',
    }, layer);
  }

  // Pelican riding on the rhythm highway facing stage-out / front-back!
  const pX = 960 + Math.sin(phase * Math.PI * 2) * 32;
  const pY = 820 - beatPulse * 24;
  const pel = g({ transform: `translate(${pX},${pY}) scale(${1.0 + beatPulse * 0.06})` }, layer);
  ellipse(0, 72, 62, 16, { fill: '#38E8FF', opacity: 0.4 }, pel);
  rect(-10, 6, 20, 70, { rx: 8, fill: '#1B1040', stroke: '#FFE84A', 'stroke-width': 3 }, pel);
  line(-72, -16, 72, -16, { stroke: '#38E8FF', 'stroke-width': 8, 'stroke-linecap': 'round' }, pel);
  // Idol stage vest on pelican
  ellipse(0, -52, 48, 52, { fill: '#FFFFFF', stroke: '#FF3CA6', 'stroke-width': 4 }, pel);
  polygon('-24,-10 24,-10 0,-36', { fill: '#FFE84A' }, pel);
  circle(0, -112, 32, { fill: '#FFFFFF', stroke: '#FF3CA6', 'stroke-width': 3.5 }, pel);
  polygon('-26,-132 0,-152 26,-132', { fill: '#FF3CA6', stroke: '#FFE84A', 'stroke-width': 2 }, pel); // bow
  polygon('-18,-102 18,-102 0,-80', { fill: '#FFB357', stroke: '#FF3CA6', 'stroke-width': 2.5 }, pel);
  circle(-12, -116, 4.5, { fill: '#1B1040' }, pel);
  circle(12, -116, 4.5, { fill: '#1B1040' }, pel);

  // PERFECT × combo popups, then cheeky MISS at t ≈ 4.75s!
  const combo = Math.min(24, Math.floor(invLerp(0.4, 4.5, t) * 26));
  const isMiss = t > 4.65 && t < 5.45;
  text(960, 695 - beatPulse * 14, isMiss ? 'MISS' : (t > 0.4 ? 'PERFECT!' : ''), {
    fill: isMiss ? '#FF5566' : '#FFE84A', stroke: '#1B1040', 'stroke-width': 4, 'paint-order': 'stroke',
    'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': isMiss ? 72 : 66, 'font-weight': 900,
  }, layer);

  // Fictional game HUD: Score & Combo
  const hudL = g({ transform: 'translate(1480,62)' }, layer);
  rect(0, 0, 378, 128, { rx: 16, fill: 'rgba(18,8,48,0.84)', stroke: '#38E8FF', 'stroke-width': 3 }, hudL);
  text(28, 44, `SCORE ${String(combo * 12450).padStart(7, '0')}`, { fill: '#FFFFFF', 'font-family': FONTS.mono, 'font-size': 26, 'font-weight': 900 }, hudL);
  text(28, 92, `COMBO ${isMiss ? 0 : combo}`, { fill: isMiss ? '#FF5566' : '#FFE84A', 'font-family': FONTS.mono, 'font-size': 32, 'font-weight': 900 }, hudL);

  if (t > 3.6) {
    drawPostmark('idol', layer, 230, 560, 1.45 * easeOutBack(invLerp(3.6, 4.1, t)), -10);
  }

  drawTitleCard(layer, world, {
    x: 62, y: 50, bg: 'rgba(27,16,64,0.88)', fg: '#FFF0FA', accent: '#FF3CA6', border: '#38E8FF', radius: 14,
  });
}

// ============================================================================
// WORLD 08: 1930 年代黑白橡皮管卡通 (Rubber Hose Cartoon)
// 4:3 old film reel, iris in/out, jitter/scratches, pie-cut eyes, postman cat & intertitle!
// ============================================================================
export function renderRubberHose(layer, t, world) {
  const phase = integratePhase(t, () => 1.0);
  const beat = Math.sin(t * Math.PI * 4);
  const jitterX = Math.sin(t * 97) * 2.5;
  const jitterY = Math.cos(t * 73) * 2.0;

  rect(0, 0, STAGE_W, STAGE_H, { fill: '#0A0A0A' }, layer);

  const filmG = g({ 'clip-path': 'url(#clipFilm43)', transform: `translate(${jitterX},${jitterY})` }, layer);
  rect(240, 0, 1440, 1080, { fill: '#E8E3D5' }, filmG);

  // Bouncing 1930s black-and-white street loop
  const scroll = -(phase * 280) % 360;
  for (let i = -1; i < 6; i++) {
    const bx = 240 + i * 360 + scroll;
    const bounce = Math.abs(beat) * 18;
    // Bouncing cartoon building
    rect(bx + 20, 440 - bounce, 210, 320 + bounce, { fill: i % 2 ? '#C5C0B2' : '#9B968A', stroke: '#181818', 'stroke-width': 6 }, filmG);
    rect(bx + 48, 490 - bounce, 56, 68, { rx: 18, fill: '#181818' }, filmG);
    rect(bx + 144, 490 - bounce, 56, 68, { rx: 18, fill: '#181818' }, filmG);
    // Swaying rubber-hose lamp post
    const sway = beat * 20;
    path(`M ${bx + 286} 760 Q ${bx + 286 + sway} 610 ${bx + 286} 460`, { fill: 'none', stroke: '#181818', 'stroke-width': 12 }, filmG);
    circle(bx + 286, 448, 22, { fill: '#FAF7ED', stroke: '#181818', 'stroke-width': 6 }, filmG);
  }
  rect(240, 760, 1440, 320, { fill: '#4A4A4A', stroke: '#181818', 'stroke-width': 6 }, filmG);
  line(240, 845, 1680, 845, { stroke: '#E8E3D5', 'stroke-width': 8, 'stroke-dasharray': '48,48', 'stroke-dashoffset': -scroll }, filmG);

  // Squash-and-stretch rubber-hose pelican!
  const squash = 1 + Math.sin(t * Math.PI * 4) * 0.12;
  const px = lerp(520, 920, smoothstep(0, 1.5, t)) + lerp(0, 360, smoothstep(4.2, 5.8, t));
  const pG = g({ transform: `translate(${px},708) scale(${2 - squash},${squash})` }, filmG);
  drawSpokedWheel(g({ transform: 'translate(-66,22)' }, pG), 46, phase * Math.PI * 4, { rimColor: '#181818', tireWidth: 10, spokeColor: '#181818', spokes: 6 });
  drawSpokedWheel(g({ transform: 'translate(66,22)' }, pG), 46, phase * Math.PI * 4, { rimColor: '#181818', tireWidth: 10, spokeColor: '#181818', spokes: 6 });
  // Hose frame
  path('M -66 22 Q 0 -30 66 22 M -30 -58 Q 10 -46 54 -64', { fill: 'none', stroke: '#181818', 'stroke-width': 9 }, pG);
  // Rubber hose pelican body
  ellipse(-10, -86, 48, 38, { fill: '#181818' }, pG);
  ellipse(-4, -84, 30, 22, { fill: '#EFEAD9' }, pG);
  // Noodle neck & pie-cut head
  path('M 14 -106 Q 36 -136 16 -166', { fill: 'none', stroke: '#181818', 'stroke-width': 20, 'stroke-linecap': 'round' }, pG);
  circle(16, -168, 28, { fill: '#181818' }, pG);
  ellipse(22, -168, 13, 18, { fill: '#EFEAD9' }, pG);
  path('M 25 -170 m -7 0 a 7 7 0 1 0 14 0 a 7 7 0 1 0 -14 0 M 25 -170 L 31 -175', { fill: '#181818', stroke: '#EFEAD9', 'stroke-width': 1.5 }, pG); // pie-cut eye!
  // Big floppy beak
  path('M 34 -176 L 118 -164 Q 102 -128 32 -152 Z', { fill: '#EFEAD9', stroke: '#181818', 'stroke-width': 5 }, pG);
  // White cartoon gloves on handlebar!
  circle(56, -74, 15, { fill: '#FFFFFF', stroke: '#181818', 'stroke-width': 4 }, pG);
  if (t < 3.5 || t > 4.1) {
    drawEnvelope(pG, 82, -88, 0.72, -12, { fill: '#FFFFFF', stroke: '#181818', accentColor: '#181818' });
  }

  // Rubber-hose postman cat rival (bounced sky-high by its own mailbag at t=3.2s!)
  const launch = smoothstep(2.9, 3.6, t);
  const cx = lerp(1280, 1080, smoothstep(0.6, 2.8, t)) + launch * 380;
  const cy = 695 - Math.abs(beat) * 20 - launch * 620;
  const cG = g({ transform: `translate(${cx},${cy}) rotate(${launch * 340})` }, filmG);
  ellipse(0, 0, 34, 42, { fill: '#181818' }, cG);
  circle(0, -56, 28, { fill: '#181818' }, cG);
  polygon('-22,-74 -16,-102 -4,-78', { fill: '#181818' }, cG);
  polygon('22,-74 16,-102 4,-78', { fill: '#181818' }, cG);
  ellipse(0, -58, 16, 12, { fill: '#EFEAD9' }, cG);
  // Giant bouncing mailbag
  rect(-48, -10, 48, 60, { rx: 14, fill: '#9B968A', stroke: '#181818', 'stroke-width': 5 }, cG);
  // White gloves
  circle(32, -16, 14, { fill: '#FFFFFF', stroke: '#181818', 'stroke-width': 4 }, cG);

  // Raining letters sky-burst when cat flips!
  if (t > 3.1 && t < 4.5) {
    for (let i = 0; i < 16; i++) {
      const lx = 380 + i * 82 + Math.sin(t * 7 + i) * 32;
      const ly = ((t - 3.1) * 420 + (i % 4) * 140) % 900;
      drawEnvelope(filmG, lx, ly, 0.56, (t * 140 + i * 45) % 360, { fill: '#FFFFFF', stroke: '#181818', accentColor: '#181818' });
    }
  }

  // Classic Silent Film Intertitle Card: 「好家伙！」 (t = 3.55–4.25s)
  if (t > 3.5 && t < 4.25) {
    rect(240, 0, 1440, 1080, { fill: '#141414' }, filmG);
    rect(360, 160, 1200, 760, { rx: 18, fill: 'none', stroke: '#EFEAD9', 'stroke-width': 12 }, filmG);
    rect(390, 190, 1140, 700, { rx: 10, fill: 'none', stroke: '#EFEAD9', 'stroke-width': 4 }, filmG);
    text(960, 565, '好家伙！', { fill: '#EFEAD9', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 132, 'font-weight': 900 }, filmG);
    text(960, 680, 'BY GOLLY! — 1931', { fill: '#CFC8B8', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 34 }, filmG);
  }

  // Vertical film scratches & grain flicker
  for (let i = 0; i < 3; i++) {
    const sx = 320 + (((Math.floor(t * 12) * 347 + i * 421) % 1280));
    line(sx, 0, sx, 1080, { stroke: '#FFFFFF', 'stroke-width': 1.5, opacity: 0.25 }, filmG);
  }
  rect(240, 0, 1440, 1080, { fill: 'url(#gradIrisMask)' }, filmG);

  // Opening / closing iris circle wipe inside 4:3 frame
  if (t < 0.55 || t > 5.45) {
    const open = t < 0.55 ? easeOutCubic(t / 0.55) : easeOutCubic((6 - t) / 0.55);
    const r = Math.max(20, open * 980);
    path(`M 240 0 H 1680 V 1080 H 240 Z M ${960 - r} 540 a ${r} ${r} 0 1 0 ${r * 2} 0 a ${r} ${r} 0 1 0 ${-r * 2} 0 Z`, {
      fill: '#0A0A0A', 'fill-rule': 'evenodd',
    }, filmG);
  }

  if (t > 4.25) {
    drawPostmark('rubberhose', layer, 1490, 220, 1.4 * easeOutBack(invLerp(4.25, 4.7, t)), -5);
  }

  drawTitleCard(layer, world, {
    x: 268, y: 46, bg: 'rgba(18,18,18,0.9)', fg: '#EFEAD9', accent: '#EFEAD9', border: '#EFEAD9', font: FONTS.serif, radius: 4,
  });
}

// ============================================================================
// WORLD 09: 现代数码动画 (Modern Digital Anime) — EMOTIONAL CLIMAX!
// Cinemascope 2.39:1 letterbox, low-angle backlit sky, train crossing, soaring letter catch!
// ============================================================================
export function renderAnime(layer, t, world) {
  const stopSpeed = (s) => (s > 1.2 && s < 4.5 ? 0 : 0.9);
  const phase = integratePhase(t, stopSpeed);

  rect(0, 0, STAGE_W, STAGE_H, { fill: '#0A0A0C' }, layer);
  const sc = g({ 'clip-path': 'url(#clipCinemascope)' }, layer);

  // Vivid blue sky with dramatic sunlit cumulonimbus clouds & lens flare!
  rect(0, 128, STAGE_W, 824, { fill: 'url(#gradAnimeSky)' }, sc);
  circle(1190, 390, 440, { fill: 'url(#gradAnimeSun)' }, sc);
  // Luminous sculpted anime cumulonimbus cloud bank
  path('M 140 740 Q 120 620 240 580 Q 260 460 400 470 Q 480 340 650 380 Q 750 280 880 370 Q 980 390 1010 490 Q 1120 450 1220 510 Q 1320 350 1480 370 Q 1600 320 1700 440 Q 1840 460 1860 610 L 1880 742 Z', {
    fill: '#B6D0EC',
  }, sc);
  path('M 180 740 Q 170 600 280 568 Q 310 445 435 462 Q 515 335 670 378 Q 765 288 890 382 Q 975 402 1005 510 Q 1120 470 1230 520 Q 1335 370 1490 385 Q 1600 340 1690 452 Q 1800 472 1830 600 L 1830 742 Z', {
    fill: '#F7FBFF',
  }, sc);
  path('M 280 620 Q 450 560 620 600 Q 820 530 1040 595 Q 1280 545 1480 590 Q 1660 555 1820 620 L 1830 742 L 180 742 Z', {
    fill: '#89AFDC', opacity: 0.42,
  }, sc);
  // Warm golden rim along cloud crests
  path('M 435 462 Q 515 335 670 378 Q 765 288 890 382', {
    fill: 'none', stroke: '#FFF4CE', 'stroke-width': 8, opacity: 0.78, 'stroke-linecap': 'round',
  }, sc);
  path('M 1335 370 Q 1490 385 1600 340 Q 1670 385 1690 452', {
    fill: 'none', stroke: '#FFF4CE', 'stroke-width': 7, opacity: 0.72, 'stroke-linecap': 'round',
  }, sc);

  // Subtle Easter egg: cross-style paper airplane gliding high across sunset clouds!
  drawPaperAirplane(sc, lerp(-80, 1990, invLerp(0.8, 5.6, t)), 260 - Math.sin(t) * 28, 0.72, -14, '#FFFFFF', '#FFB673');

  // Overhead catenary power lines silhouette
  [210, 265, 315].forEach((py, i) => {
    path(`M 0 ${py} Q 960 ${py + 45 + i * 8} 1920 ${py - 18}`, { fill: 'none', stroke: '#1E2538', 'stroke-width': 2.2, opacity: 0.65 }, sc);
  });

  // Railroad crossing road silhouette
  rect(0, 740, STAGE_W, 212, { fill: '#22283A' }, sc);
  rect(0, 740, STAGE_W, 12, { fill: '#FFCD85', opacity: 0.55 }, sc);

  // Foreground speeding commuter train (t = 1.65s -> 3.05s) whooshing straight across!
  const trainProg = invLerp(1.65, 3.05, t);
  if (trainProg > 0 && trainProg < 1) {
    const tx = lerp(2200, -3400, trainProg);
    const tg = g({ transform: `translate(${tx},435)` }, sc);
    rect(0, 0, 2900, 345, { fill: '#1B2438', stroke: '#FFD89E', 'stroke-width': 4 }, tg);
    rect(0, 168, 2900, 28, { fill: '#3E84DE' }, tg);
    for (let i = 0; i < 14; i++) {
      rect(60 + i * 204, 66, 138, 86, { rx: 10, fill: '#FFF4C8', opacity: 0.85 }, tg);
    }
    // Wind streaks
    for (let i = 0; i < 12; i++) {
      line(-120 + i * 260, 40 + (i % 4) * 80, 180 + i * 260, 40 + (i % 4) * 80, { stroke: '#FFFFFF', 'stroke-width': 5, opacity: 0.45 }, tg);
    }
  }

  // Crossing barrier arm & flashing lights
  const barDown = t > 0.7 && t < 3.4 ? smoothstep(0.7, 1.1, t) * (1 - smoothstep(3.0, 3.4, t)) : 0;
  rect(390, 460, 16, 300, { fill: '#1E2538' }, sc);
  line(398, 610, 398 + Math.cos(barDown * 1.48 - 1.48) * 520, 610 + Math.sin(barDown * 1.48 - 1.48) * 520, { stroke: 'url(#patHazard)', 'stroke-width': 16, 'stroke-linecap': 'round' }, sc);
  circle(380, 520, 12, { fill: Math.sin(t * 10) > 0 && barDown > 0.2 ? '#FF3A3A' : '#402020' }, sc);
  circle(416, 520, 12, { fill: Math.sin(t * 10) <= 0 && barDown > 0.2 ? '#FF3A3A' : '#402020' }, sc);

  // Backlit Pelican: waits -> LEAPS INTO THE SUNLIT SKY to catch drifting letter -> lands cleanly!
  const jumpArc = t > 3.1 && t < 4.55 ? Math.sin(invLerp(3.1, 4.55, t) * Math.PI) : 0;
  const px = t < 1.2 ? lerp(420, 860, easeOutCubic(t / 1.2)) : t > 4.6 ? lerp(1040, 1780, easeInOutCubic((t - 4.6) / 1.4)) : lerp(860, 1040, invLerp(3.1, 4.55, t));
  const bikeY = 742;
  const pelY = bikeY - jumpArc * 235;

  // Backlit bike on ground
  const bk = g({ transform: `translate(${t < 3.1 ? px : t > 4.55 ? px : 910},${bikeY})` }, sc);
  drawSpokedWheel(g({ transform: 'translate(-76,12)' }, bk), 56, phase * Math.PI * 4, { rimColor: '#161C2E', tireWidth: 6, spokeColor: '#FFCD85', spokes: 8 });
  drawSpokedWheel(g({ transform: 'translate(76,12)' }, bk), 56, phase * Math.PI * 4, { rimColor: '#161C2E', tireWidth: 6, spokeColor: '#FFCD85', spokes: 8 });
  polyline('-76,12 -10,12 58,-58 -36,-58 -76,12', { fill: 'none', stroke: '#161C2E', 'stroke-width': 6 }, bk);
  line(58, -58, 76, 12, { stroke: '#FFCD85', 'stroke-width': 4 }, bk);

  // Rim-lit leaping pelican figure
  const pG = g({ transform: `translate(${px},${pelY - 92}) rotate(${jumpArc * -18})` }, sc);
  // Sweeping backlit wings spread wide in midair!
  if (jumpArc > 0.1) {
    path(`M -18 -20 Q -140 ${-110 * jumpArc} -220 ${-30 * jumpArc} Q -120 12 -18 0 Z`, { fill: '#283656', stroke: '#FFE6A8', 'stroke-width': 4 }, pG);
    path(`M 18 -20 Q 130 ${-100 * jumpArc} 200 ${-18 * jumpArc} Q 100 18 18 0 Z`, { fill: '#283656', stroke: '#FFE6A8', 'stroke-width': 4 }, pG);
  }
  ellipse(0, 0, 52, 34, { fill: '#1E2A45', stroke: '#FFD99B', 'stroke-width': 3.5 }, pG);
  circle(34, -56, 26, { fill: '#1E2A45', stroke: '#FFE9B8', 'stroke-width': 4 }, pG);
  path('M 54 -60 L 128 -48 Q 102 -20 52 -42 Z', { fill: '#E8A44F', stroke: '#FFF4C8', 'stroke-width': 3 }, pG);

  // Soaring backlit letter sucked skyward by passing train (caught at peak!)
  const caught = t >= 3.85;
  if (!caught) {
    const lx = t < 2.2 ? 975 : lerp(975, 1100, invLerp(2.2, 3.85, t)) + Math.sin(t * 7) * 28;
    const ly = t < 2.2 ? 684 : lerp(684, 380, easeOutCubic(invLerp(2.2, 3.85, t)));
    drawEnvelope(sc, lx, ly, 0.85, t > 2.2 ? Math.sin(t * 9) * 32 : -8, {
      fill: '#FFFBF0', stroke: '#FFB673', glowFilter: 'url(#fltGlowGold)',
    });
  } else {
    drawEnvelope(pG, 98, -32, 0.72, -16, { fill: '#FFFBF0', stroke: '#FFB673' });
  }

  // Soft diagonal lens flare bokeh orbs
  [[1040, 480, 26], [880, 560, 42], [720, 640, 18], [560, 720, 56]].forEach(([fx, fy, fr]) => {
    circle(fx, fy, fr, { fill: '#FFE7B3', opacity: 0.14 }, sc);
  });

  if (t > 4.6) {
    drawPostmark('anime', sc, 1620, 320, 1.45 * easeOutBack(invLerp(4.6, 5.1, t)), -8);
  }

  drawTitleCard(sc, world, {
    x: 64, y: 162, bg: 'rgba(20,28,48,0.72)', fg: '#F8FAFF', accent: '#FFCD85', border: 'rgba(255,205,133,0.65)', font: FONTS.serif,
  });
}

// ============================================================================
// WORLD 10: 复古神秘学印刷风 (Retro Occult Print)
// Top-down broadsheet newspaper front page; pelican rides between columns & photos!
// ============================================================================
export function renderOccult(layer, t, world) {
  const phase = integratePhase(t, () => 0.92);
  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#gradNewsprint)' }, layer);
  rect(0, 0, STAGE_W, STAGE_H, { fill: 'none', stroke: '#8C7A5B', 'stroke-width': 24 }, layer);

  // Crease folds & subtle ink halftone texture
  line(0, 540, STAGE_W, 540, { stroke: '#7A684A', 'stroke-width': 3, opacity: 0.28 }, layer);
  line(960, 0, 960, STAGE_H, { stroke: '#7A684A', 'stroke-width': 2, opacity: 0.22 }, layer);

  // Masthead
  text(960, 118, '神 秘 邮 报  ·  THE ARCANA CHRONICLE', {
    fill: '#2B231A', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 56, 'font-weight': 900, 'letter-spacing': 4,
  }, layer);
  line(80, 146, 1840, 146, { stroke: '#2B231A', 'stroke-width': 5 }, layer);
  line(80, 156, 1840, 156, { stroke: '#2B231A', 'stroke-width': 2 }, layer);

  // Headline typesetting letter-by-letter!
  const headline = '神秘信使穿越画风';
  const showN = Math.min(headline.length, Math.floor(invLerp(0.4, 2.2, t) * (headline.length + 1)));
  text(960, 266, headline.slice(0, showN), {
    fill: '#2B231A', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 92, 'font-weight': 900, 'letter-spacing': 12,
  }, layer);
  line(80, 304, 1840, 304, { stroke: '#8C3B2B', 'stroke-width': 3 }, layer);

  // 3 Newspaper columns with divider rules & authentic engraved editorial copy
  line(660, 326, 660, 748, { stroke: '#2B231A', 'stroke-width': 2.5 }, layer);
  line(1260, 326, 1260, 748, { stroke: '#2B231A', 'stroke-width': 2.5 }, layer);
  line(80, 760, 1840, 760, { stroke: '#8C3B2B', 'stroke-width': 3 }, layer);
  line(80, 768, 1840, 768, { stroke: '#2B231A', 'stroke-width': 1.5 }, layer);

  // Subtle decorative newspaper metadata line beneath masthead
  text(96, 174, '第 Ⅹ 卷 · 第 22 期   1926 年冬刊', { fill: '#5C4A34', 'font-family': FONTS.serif, 'font-size': 15 }, layer);
  text(1824, 174, '号外 · 铜版特印  售价：一枚邮票', { fill: '#5C4A34', 'text-anchor': 'end', 'font-family': FONTS.serif, 'font-size': 15 }, layer);

  // Developing photo frame (top-left column): cleanly ends at y=676 above lower riding lane
  const dev = smoothstep(1.0, 2.8, t);
  rect(100, 336, 520, 336, { fill: '#3A2E20', stroke: '#2B231A', 'stroke-width': 6 }, layer);
  const ph = g({ opacity: dev }, layer);
  rect(112, 348, 496, 312, { fill: '#C8B894' }, ph);
  rect(112, 348, 496, 312, { fill: 'url(#patSepiaDots)' }, ph);
  // Misregistered vintage halftone photo of pelican on bike!
  const phBike = g({ transform: 'translate(356,528) scale(1.12)' }, ph);
  circle(-54, 8, 34, { fill: 'none', stroke: '#8C3B2B', 'stroke-width': 4, opacity: 0.32, transform: 'translate(-5,3)' }, phBike);
  circle(-54, 8, 34, { fill: 'none', stroke: '#2B231A', 'stroke-width': 4.5 }, phBike);
  circle(54, 8, 34, { fill: 'none', stroke: '#2B231A', 'stroke-width': 4.5 }, phBike);
  polyline('-54,8 -4,8 40,-38 -28,-38 -54,8', { fill: 'none', stroke: '#2B231A', 'stroke-width': 4 }, phBike);
  ellipse(-10, -58, 34, 20, { fill: '#2B231A' }, phBike);
  path('M 10 -66 Q 22 -94 18 -110', { fill: 'none', stroke: '#2B231A', 'stroke-width': 11, 'stroke-linecap': 'round' }, phBike);
  circle(20, -112, 16, { fill: '#2B231A' }, phBike);
  path('M 32 -114 L 84 -104 Q 68 -82 32 -98 Z', { fill: '#8C3B2B', stroke: '#2B231A', 'stroke-width': 2.5 }, phBike);
  text(360, 712, 'Fig.1 — 显影中的信使（木版错套影）', {
    fill: '#2B231A', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 21, 'font-weight': 700,
  }, layer);

  // Middle column: real engraved newspaper article copy + occult ornament!
  text(960, 366, '【本报特稿】目击者称白羽单车横越城廓', {
    fill: '#8C3B2B', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 23, 'font-weight': 800,
  }, layer);
  line(700, 384, 1220, 384, { stroke: '#8C3B2B', 'stroke-width': 1.5, 'stroke-dasharray': '6,4' }, layer);
  const articleLines = [
    '据本城天文台昨夜值班员口述，子时二刻',
    '有一骑行鹈鹕掠过铅字排印车间上空，车',
    '筐内所携信封隐隐透出朱红火漆与星芒。',
    '排字工人紧急加印此号外，墨迹未干之际，',
    '信使已穿过栏线与插图，直抵星盘专栏。',
    '占星师观其羽翼风向，断定此信寄往「画',
    '风尽头」，非寻常邮驿所能拦阻。诸君若',
    '见双轮划过纸面，请勿惊扰，静待邮戳落',
    '印，记下今夜奇闻。—— 编者按 · 120BPM',
  ];
  articleLines.forEach((ln, idx) => {
    text(696, 424 + idx * 33, ln, {
      fill: '#2B231A', 'font-family': FONTS.serif, 'font-size': 21, 'letter-spacing': 0.8,
    }, layer);
  });
  text(960, 728, '✦  ✧  ✦  ARCHIVUM · XXII  ✦  ✧  ✦', {
    fill: '#8C3B2B', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 15, 'font-weight': 700,
  }, layer);

  // Astrology Column (right column): rotating mystic astrolabe & caption + reaching hand!
  const astG = g({ transform: 'translate(1555,506)' }, layer);
  circle(0, 0, 152, { fill: '#E4D5B5', stroke: '#2B231A', 'stroke-width': 4 }, astG);
  circle(0, 0, 130, { fill: 'none', stroke: '#8C3B2B', 'stroke-width': 2.5, 'stroke-dasharray': '10,6' }, astG);
  const spin = g({ transform: `rotate(${t * 24})` }, astG);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    line(Math.cos(a) * 52, Math.sin(a) * 52, Math.cos(a) * 128, Math.sin(a) * 128, { stroke: '#2B231A', 'stroke-width': 1.5 }, spin);
  }
  polygon('0,-82 70,40 -70,40', { fill: 'none', stroke: '#8C3B2B', 'stroke-width': 3 }, spin);
  polygon('0,82 70,-40 -70,-40', { fill: 'none', stroke: '#2B231A', 'stroke-width': 2 }, spin);
  circle(0, 0, 14, { fill: '#8C3B2B' }, astG);
  text(1555, 694, '占星专栏 · 子午星盘', { fill: '#2B231A', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 21, 'font-weight': 700 }, layer);
  text(1555, 726, '「见信如晤，星轨已启」', { fill: '#5C4A34', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 18 }, layer);

  // Astrologer hand reaching down toward the lower riding lane during climax (t = 2.6–4.0s)
  const reach = smoothstep(2.6, 3.2, t) * (1 - smoothstep(4.2, 4.7, t));
  if (reach > 0.02) {
    path(`M 0 110 Q ${-110 * reach} ${180 * reach} ${-195 * reach} ${260 * reach}`, { fill: 'none', stroke: '#2B231A', 'stroke-width': 13, 'stroke-linecap': 'round' }, astG);
    circle(-200 * reach, 265 * reach, 20, { fill: '#E8DCC2', stroke: '#8C3B2B', 'stroke-width': 4 }, astG);
  }

  // Dedicated lower newsprint riding strip (zero collision with Fig.1, article columns, or caption!)
  line(80, 988, 1840, 988, { stroke: '#2B231A', 'stroke-width': 3 }, layer);
  line(80, 996, 1840, 996, { stroke: '#8C3B2B', 'stroke-width': 1.5, 'stroke-dasharray': '12,8' }, layer);
  text(96, 1028, '▼ 通栏快讯 · 骑行路径  DISPATCH ROUTE 10', { fill: '#5C4A34', 'font-family': FONTS.mono, 'font-size': 15, 'font-weight': 700 }, layer);

  // Pelican riding cleanly along lower newsprint lane!
  const px = lerp(180, 1740, easeInOutCubic(invLerp(0, 6, t)));
  const py = 938;
  const eng = g({ transform: `translate(${px},${py}) scale(0.94)` }, layer);
  // Offset misregister silhouette
  const off = g({ transform: 'translate(-6,4)', opacity: 0.35 }, eng);
  circle(-60, 0, 42, { fill: 'none', stroke: '#8C3B2B', 'stroke-width': 6 }, off);
  circle(60, 0, 42, { fill: 'none', stroke: '#8C3B2B', 'stroke-width': 6 }, off);
  drawSpokedWheel(g({ transform: 'translate(-60,0)' }, eng), 42, phase * Math.PI * 4, { rimColor: '#2B231A', tireWidth: 5, spokeColor: '#4A3F32', spokes: 8 });
  drawSpokedWheel(g({ transform: 'translate(60,0)' }, eng), 42, phase * Math.PI * 4, { rimColor: '#2B231A', tireWidth: 5, spokeColor: '#4A3F32', spokes: 8 });
  polyline('-60,0 -4,0 44,-52 -28,-52 -60,0', { fill: 'none', stroke: '#2B231A', 'stroke-width': 4.5 }, eng);
  ellipse(-10, -76, 44, 28, { fill: '#D7C59F', stroke: '#2B231A', 'stroke-width': 3.5 }, eng);
  ellipse(-10, -76, 44, 28, { fill: 'url(#patSepiaDots)' }, eng);
  circle(22, -138, 22, { fill: '#D7C59F', stroke: '#2B231A', 'stroke-width': 3.5 }, eng);
  path('M 38 -144 L 106 -132 Q 86 -104 38 -126 Z', { fill: '#8C3B2B', stroke: '#2B231A', 'stroke-width': 3 }, eng);
  drawEnvelope(eng, 72, -62, 0.62, -10, { fill: '#EFE4CC', stroke: '#2B231A', accentColor: '#8C3B2B' });

  if (t > 3.25) {
    drawPostmark('occult', layer, 1340, 880, 1.38 * easeOutBack(invLerp(3.25, 3.75, t)), -10);
  }

  drawTitleCard(layer, world, {
    x: 92, y: 184, bg: '#2B231A', fg: '#E8DCC2', accent: '#8C3B2B', border: '#8C3B2B', font: FONTS.serif, radius: 0,
  });
}

// ============================================================================
// WORLD 11: 工业机能风 (Industrial Tech)
// High-angle CCTV monitor overlay, robotic scanner arm, x-ray envelope & helmet gear!
// ============================================================================
export function renderIndustrial(layer, t, world) {
  const stopped = t > 1.7 && t < 3.95;
  const phase = integratePhase(t, (s) => (s > 1.7 && s < 3.95 ? 0 : 1.0));
  const cleared = t >= 3.85;

  rect(0, 0, STAGE_W, STAGE_H, { fill: '#252A2E' }, layer);
  // Concrete factory floor tilted high-cam perspective
  polygon('0,240 1920,160 1920,1080 0,1080', { fill: '#353C42' }, layer);
  polygon('0,690 1920,560 1920,760 0,890', { fill: '#22272B' }, layer);
  // Exposed rusted steel beams & pipes
  rect(0, 100, STAGE_W, 56, { fill: '#573F33', stroke: '#1C1E21', 'stroke-width': 4 }, layer);
  rect(0, 170, STAGE_W, 34, { fill: '#546068', stroke: '#1C1E21', 'stroke-width': 3 }, layer);
  rect(0, 680, STAGE_W, 20, { fill: 'url(#patHazard)' }, layer);

  // Security Gate Gantry with warning siren light (amber -> green!)
  const gateG = g({ transform: 'translate(920,250)' }, layer);
  rect(-24, 0, 56, 480, { fill: '#4A5259', stroke: '#1A1D20', 'stroke-width': 4 }, gateG);
  rect(190, 0, 56, 480, { fill: '#4A5259', stroke: '#1A1D20', 'stroke-width': 4 }, gateG);
  rect(-44, -44, 310, 66, { fill: '#2A3035', stroke: '#F2C200', 'stroke-width': 4 }, gateG);
  circle(110, -68, 22, { fill: cleared ? '#39FF88' : '#F2C200', filter: cleared ? 'url(#fltGlowCyan)' : 'url(#fltGlowGold)' }, gateG);
  text(110, -4, cleared ? 'PASS · 放行' : 'CHECK · 安检', { fill: cleared ? '#39FF88' : '#F2C200', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 22, 'font-weight': 900 }, gateG);

  // Pelican riding past high-cam security lane
  const px = t < 1.7 ? lerp(200, 815, easeOutCubic(t / 1.7)) : t < 3.95 ? 815 : lerp(815, 1760, easeInCubic((t - 3.95) / 2.05));
  const py = 690 - (px - 815) * 0.05;
  const equipped = t > 3.65;
  const pG = g({ transform: `translate(${px},${py}) scale(1.25)` }, layer);
  drawSpokedWheel(g({ transform: 'translate(-66,0)' }, pG), 46, phase * Math.PI * 4, { rimColor: '#1A1D20', tireWidth: 7, spokeColor: '#F2C200', spokes: 8 });
  drawSpokedWheel(g({ transform: 'translate(66,0)' }, pG), 46, phase * Math.PI * 4, { rimColor: '#1A1D20', tireWidth: 7, spokeColor: '#F2C200', spokes: 8 });
  polyline('-66,0 -8,0 46,-54 -30,-54 -66,0', { fill: 'none', stroke: '#F2C200', 'stroke-width': 5.5 }, pG);
  text(-18, -22, 'UNIT-77', { fill: '#F2C200', 'font-family': FONTS.mono, 'font-size': 11, 'font-weight': 900 }, pG);
  ellipse(-12, -84, 46, 30, { fill: '#CFD4D8', stroke: '#1A1D20', 'stroke-width': 3.5 }, pG);
  // Modular tactical vest
  rect(-34, -104, 44, 34, { rx: 4, fill: '#3A4248', stroke: '#F2C200', 'stroke-width': 2.5 }, pG);
  if (equipped) rect(-30, -90, 36, 8, { fill: '#39FF88' }, pG); // reflective safety strip!
  circle(20, -142, 22, { fill: '#CFD4D8', stroke: '#1A1D20', 'stroke-width': 3.5 }, pG);
  if (equipped) {
    // Hardhat helmet & goggles attached by arms!
    path('M -2 -148 A 24 22 0 0 1 44 -148 Z', { fill: '#F2C200', stroke: '#1A1D20', 'stroke-width': 3 }, pG);
    rect(16, -150, 22, 12, { rx: 3, fill: '#39FF88', stroke: '#1A1D20', 'stroke-width': 2 }, pG);
  }
  path('M 36 -146 L 106 -136 Q 86 -110 36 -128 Z', { fill: '#F2C200', stroke: '#1A1D20', 'stroke-width': 3 }, pG);
  if (!stopped) drawEnvelope(pG, 72, -62, 0.58, -8, { fill: '#F2C200', stroke: '#1A1D20', accentColor: '#1A1D20' });

  // Robotic arm grabbing letter onto X-RAY scanner (t = 1.9–3.7s)
  if (stopped) {
    const scanProg = invLerp(2.1, 3.5, t);
    path('M 1180 200 L 1120 390 L 1280 510', { fill: 'none', stroke: '#F2C200', 'stroke-width': 18, 'stroke-linejoin': 'round' }, layer);
    circle(1120, 390, 18, { fill: '#1A1D20', stroke: '#F2C200', 'stroke-width': 4 }, layer);
    // X-ray scanner box showing miniature pelican inside letter!
    rect(1210, 340, 440, 270, { fill: '#0A1C16', stroke: '#39FF88', 'stroke-width': 4 }, layer);
    line(1210, 360 + scanProg * 230, 1650, 360 + scanProg * 230, { stroke: '#39FF88', 'stroke-width': 4 }, layer);
    ellipse(1420, 480, 74, 46, { fill: 'none', stroke: '#39FF88', 'stroke-width': 3.5, 'stroke-dasharray': '6,4' }, layer);
    circle(1470, 424, 30, { fill: 'none', stroke: '#39FF88', 'stroke-width': 3.5 }, layer);
    path('M 1495 422 L 1570 434 Q 1540 462 1494 440 Z', { fill: 'none', stroke: '#39FF88', 'stroke-width': 3 }, layer);
    text(1232, 372, 'X-RAY SCAN // CONTENTS: PELICAN', { fill: '#39FF88', 'font-family': FONTS.mono, 'font-size': 16 }, layer);
  }

  // Surveillance HUD corner reticles, scanlines & telemetry
  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#patScanlines)', opacity: 0.45 }, layer);
  [[44, 44, 1, 1], [STAGE_W - 44, 44, -1, 1], [44, STAGE_H - 44, 1, -1], [STAGE_W - 44, STAGE_H - 44, -1, -1]].forEach(([x, y, sx, sy]) => {
    polyline(`${x},${y + 42 * sy} ${x},${y} ${x + 42 * sx},${y}`, { fill: 'none', stroke: '#F2C200', 'stroke-width': 4 }, layer);
  });
  circle(1720, 82, 9, { fill: Math.sin(t * 6) > 0 ? '#FF3A3A' : '#551111' }, layer);
  text(1742, 89, 'REC · CAM-11', { fill: '#F2F4F5', 'font-family': FONTS.mono, 'font-size': 20, 'font-weight': 700 }, layer);

  if (t > 3.7) {
    drawPostmark('industrial', layer, 1480, 740, 1.45 * easeOutBack(invLerp(3.7, 4.15, t)), -4);
  }

  drawTitleCard(layer, world, {
    x: 68, y: 66, bg: 'rgba(26,30,34,0.9)', fg: '#F2F4F5', accent: '#F2C200', border: '#F2C200', font: FONTS.mono, radius: 0,
  });
}

// ============================================================================
// WORLD 12: 蓝图工程绘图 (Blueprint)
// Orthogonal CAD drafting sheet, 3-view drawings, compass & T-square, BOM table!
// ============================================================================
export function renderBlueprint(layer, t, world) {
  const phase = integratePhase(t, (s) => (s > 1.8 && s < 3.6 ? 0.08 : 1.0));
  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#gradBlueprint)' }, layer);
  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#patBlueprintGrid)' }, layer);
  rect(40, 40, STAGE_W - 80, STAGE_H - 80, { fill: 'none', stroke: '#E6F3FF', 'stroke-width': 3.5 }, layer);
  rect(52, 52, STAGE_W - 104, STAGE_H - 104, { fill: 'none', stroke: '#7FD1FF', 'stroke-width': 1.2 }, layer);

  // Top-left Front View & Top-center Top View (3-view orthogonal blueprint!)
  const tvG = g({ transform: 'translate(240,250)', stroke: '#BFE6FF', 'stroke-width': 2.2, fill: 'none' }, layer);
  rect(-120, -90, 240, 180, { 'stroke-dasharray': '6,4', opacity: 0.45 }, tvG);
  line(-80, 0, 80, 0, {}, tvG);
  rect(-14, -64, 28, 128, { rx: 6 }, tvG);
  ellipse(0, 0, 32, 46, {}, tvG);
  text(0, 114, 'PLAN VIEW · 俯视图', { fill: '#9DD7FF', stroke: 'none', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 15 }, tvG);

  const fvG = g({ transform: 'translate(610,250)', stroke: '#BFE6FF', 'stroke-width': 2.2, fill: 'none' }, layer);
  rect(-110, -90, 220, 180, { 'stroke-dasharray': '6,4', opacity: 0.45 }, fvG);
  line(-42, -32, 42, -32, {}, fvG);
  rect(-6, -24, 12, 84, {}, fvG);
  circle(0, -50, 22, {}, fvG);
  polygon('-10,-46 10,-46 0,-28', {}, fvG);
  text(0, 114, 'FRONT VIEW · 正视图', { fill: '#9DD7FF', stroke: 'none', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 15 }, fvG);

  // Dynamic dimension lines measuring moving pelican along CAD axis!
  const px = lerp(220, 1160, easeInOutCubic(invLerp(0, 6, t)));
  const py = 720;
  line(120, 836, px + 110, 836, { stroke: '#7FD1FF', 'stroke-width': 2 }, layer);
  line(120, 816, 120, 856, { stroke: '#7FD1FF', 'stroke-width': 2 }, layer);
  line(px + 110, 816, px + 110, 856, { stroke: '#7FD1FF', 'stroke-width': 2 }, layer);
  text((120 + px + 110) / 2, 868, `${Math.round(px * 1.42)} mm`, { fill: '#FFFFFF', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 20 }, layer);

  // CAD Wireframe Pelican & Exploded-part callouts
  const bpG = g({ transform: `translate(${px},${py}) scale(1.22)`, stroke: '#E6F3FF', 'stroke-width': 2.6, fill: 'none' }, layer);
  drawSpokedWheel(g({ transform: 'translate(-72,0)' }, bpG), 50, phase * Math.PI * 4, { rimColor: '#E6F3FF', spokeColor: '#7FD1FF', tireWidth: 3, spokes: 8 });
  drawSpokedWheel(g({ transform: 'translate(72,0)' }, bpG), 50, phase * Math.PI * 4, { rimColor: '#E6F3FF', spokeColor: '#7FD1FF', tireWidth: 3, spokes: 8 });
  polyline('-72,0 -8,0 50,-58 -34,-58 -72,0', {}, bpG);
  ellipse(-12, -88, 48, 30, {}, bpG);
  circle(20, -148, 22, {}, bpG);
  path('M 38 -152 L 116 -140 Q 94 -110 38 -134 Z', {}, bpG);
  line(0, -148, 0, -198, { stroke: '#7FD1FF', 'stroke-dasharray': '4,3', 'stroke-width': 1.5 }, bpG);
  // Floating letter vector box
  rect(58, -88, 44, 30, { stroke: '#FFE680', 'stroke-width': 2.5 }, bpG);

  // Draftsman's Compass & T-Square entering canvas to measure (t = 1.6–3.6s)
  const toolIn = smoothstep(1.5, 2.2, t) * (1 - smoothstep(3.6, 4.3, t));
  if (toolIn > 0.02) {
    const cg = g({ transform: `translate(${px + 10},${lerp(-180, 440, toolIn)})` }, layer);
    line(0, 0, -56, 170, { stroke: '#FFE680', 'stroke-width': 5 }, cg);
    line(0, 0, 56, 170, { stroke: '#FFE680', 'stroke-width': 5 }, cg);
    circle(0, 0, 14, { fill: '#0F4C81', stroke: '#FFE680', 'stroke-width': 4 }, cg);
    // Question mark drawn by draftsman at t > 2.8s
    if (t > 2.8) {
      text(155, 195, '?', { fill: '#FFE680', 'font-family': FONTS.serif, 'font-size': 124, 'font-weight': 900 }, layer);
    }
  }

  // Bill of Materials (BOM) Table on right!
  const bom = g({ transform: 'translate(1280,200)' }, layer);
  rect(0, 0, 560, 460, { fill: 'rgba(11,59,102,0.86)', stroke: '#E6F3FF', 'stroke-width': 2.5 }, bom);
  rect(0, 0, 560, 52, { fill: '#1B66A6', stroke: '#E6F3FF', 'stroke-width': 2 }, bom);
  text(280, 35, 'PARTS LIST · 零件明细表', { fill: '#FFFFFF', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 22, 'font-weight': 700 }, bom);
  const rows = [
    ['01', '车架 Frame', '1', '铝合金'],
    ['02', '链条 Chain', '1', '碳钢'],
    ['03', '车铃 Bell', '1', '黄铜'],
    ['04', '急信 Letter', '1', '纸质'],
    ['05', '鹈鹕 Pelican', '1', '不详 ???'],
  ];
  rows.forEach((r, i) => {
    const show = t > 0.7 + i * 0.45;
    if (!show) return;
    const ry = 52 + i * 68;
    line(0, ry + 68, 560, ry + 68, { stroke: '#7FD1FF', 'stroke-width': 1.2 }, bom);
    text(28, ry + 42, r[0], { fill: i === 4 ? '#FFE680' : '#7FD1FF', 'font-family': FONTS.mono, 'font-size': 20 }, bom);
    text(90, ry + 42, r[1], { fill: i === 4 ? '#FFE680' : '#FFFFFF', 'font-family': FONTS.sans, 'font-size': 21, 'font-weight': i === 4 ? 800 : 500 }, bom);
    text(350, ry + 42, r[2], { fill: '#FFFFFF', 'font-family': FONTS.mono, 'font-size': 20 }, bom);
    text(415, ry + 42, r[3], { fill: i === 4 ? '#FFE680' : '#BFE6FF', 'font-family': FONTS.sans, 'font-size': 20 }, bom);
  });

  if (t > 3.65) {
    drawPostmark('blueprint', layer, 1560, 815, 1.65 * easeOutBack(invLerp(3.65, 4.15, t)), 0);
  }

  drawTitleCard(layer, world, { x: 76, y: 68, style: 'blueprint' });
}
