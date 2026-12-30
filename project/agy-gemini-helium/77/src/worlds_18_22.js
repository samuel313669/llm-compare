// Worlds 18–22:
// 18 Graffiti  | 19 Pixel Art | 20 Cyberpunk
// 21 Vaporwave | 22 Glitch Art

import {
  FONTS, STAGE_W, STAGE_H, clamp, lerp, invLerp, smoothstep,
  easeOutCubic, easeInCubic, easeInOutCubic, easeOutBack, easeOutBounce,
  stepped, integratePhase, mulberry32,
} from './constants.js';
import { g, path, rect, circle, ellipse, line, polyline, polygon, text } from './svg_util.js';
import {
  drawSpokedWheel, drawEnvelope, drawTitleCard, drawPostmark, drawPaperAirplane,
} from './pelican_rig.js';

// ============================================================================
// WORLD 18: 街头涂鸦 (Graffiti)
// Continuous urban brick wall lateral tracking shot; live graffiti character chases with spray can!
// ============================================================================
export function renderGraffiti(layer, t, world) {
  const phase = integratePhase(t, () => 1.1);
  const pan = -phase * 260;

  // Brick wall + roll-up shutter doors + dripping paint
  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#patBrickWall)' }, layer);
  const wallG = g({ transform: `translate(${pan},0)` }, layer);
  for (let i = 0; i < 6; i++) {
    const sx = i * 680 + 120;
    if (i % 2 === 1) {
      // Corrugated steel shutter door
      rect(sx, 360, 420, 560, { fill: '#4A5056', stroke: '#1E2022', 'stroke-width': 5 }, wallG);
      for (let ry = 385; ry < 900; ry += 36) {
        line(sx + 8, ry, sx + 412, ry, { stroke: '#2F3338', 'stroke-width': 5 }, wallG);
      }
    }
    // Layered neon graffiti throw-ups
    text(sx + 20, 320 + (i % 2) * 80, ['WILD', 'MAIL', 'FAST', 'PIPE', 'P-22', 'BOOM'][i], {
      fill: ['#FF3E9B', '#B7FF00', '#00E5FF', '#FFAD00'][i % 4],
      stroke: '#111111', 'stroke-width': 8, 'paint-order': 'stroke',
      'font-family': FONTS.sans, 'font-size': 126, 'font-weight': 900, opacity: 0.72,
      transform: `rotate(${i % 2 ? -6 : 5} ${sx + 80} 320)`,
    }, wallG);
    // Drips hanging down
    [35, 95, 160].forEach((dx, k) => {
      rect(sx + dx, 320 + (i % 2) * 80, 9, 46 + k * 28, { rx: 4.5, fill: ['#FF3E9B', '#B7FF00', '#00E5FF'][k % 3], opacity: 0.8 }, wallG);
    });
  }

  // Asphalt street base
  rect(0, 860, STAGE_W, 220, { fill: '#222024' }, layer);
  line(0, 860, STAGE_W, 860, { stroke: '#B7FF00', 'stroke-width': 5 }, layer);

  // Pelican spraying its own name (crooked last stroke -> draws arrow pointing to itself!)
  const px = lerp(540, 1280, easeInOutCubic(invLerp(0, 6, t)));
  const sprayText = 'PELICAN';
  const showChars = Math.floor(invLerp(1.8, 4.2, t) * (sprayText.length + 1));
  if (showChars > 0) {
    text(460, 560, sprayText.slice(0, showChars), {
      fill: '#00E5FF', stroke: '#111111', 'stroke-width': 7, 'paint-order': 'stroke',
      'font-family': FONTS.sans, 'font-size': 92, 'font-weight': 900,
      filter: 'url(#fltSprayEdge)',
    }, layer);
    if (t > 4.25) {
      // Crooked arrow pointing at pelican!
      path('M 1015 530 Q 1090 520 1120 620', { fill: 'none', stroke: '#B7FF00', 'stroke-width': 10, 'stroke-linecap': 'round' }, layer);
      polygon('1100,602 1122,634 1142,600', { fill: '#B7FF00', stroke: '#111', 'stroke-width': 3 }, layer);
    }
  }

  // Chasing graffiti mascot character holding spray can
  const rx = px - 360;
  const rg = g({ transform: `translate(${rx},${775 - Math.abs(Math.sin(t * 12)) * 24})` }, layer);
  circle(0, -68, 46, { fill: '#FF3E9B', stroke: '#111111', 'stroke-width': 6 }, rg);
  rect(-18, -78, 12, 20, { fill: '#FFFFFF', stroke: '#111', 'stroke-width': 3 }, rg);
  rect(8, -78, 12, 20, { fill: '#FFFFFF', stroke: '#111', 'stroke-width': 3 }, rg);
  // Spray can arm pointing at letter
  rect(42, -72, 22, 40, { rx: 4, fill: '#B7FF00', stroke: '#111', 'stroke-width': 4 }, rg);
  if (t > 1.8 && t < 3.4) {
    polygon('64,-62 190,-106 190,-22', { fill: '#B7FF00', opacity: 0.25 }, rg);
  }

  // Spray-outlined Pelican on bike
  const pG = g({ transform: `translate(${px},798) scale(1.32)`, filter: 'url(#fltSprayEdge)' }, layer);
  drawSpokedWheel(g({ transform: 'translate(-66,0)' }, pG), 46, phase * Math.PI * 4, { rimColor: '#B7FF00', tireWidth: 7, spokeColor: '#FF3E9B', spokes: 6 });
  drawSpokedWheel(g({ transform: 'translate(66,0)' }, pG), 46, phase * Math.PI * 4, { rimColor: '#B7FF00', tireWidth: 7, spokeColor: '#FF3E9B', spokes: 6 });
  polyline('-66,0 -6,0 48,-54 -30,-54 -66,0', { fill: 'none', stroke: '#00E5FF', 'stroke-width': 6 }, pG);
  ellipse(-12, -84, 48, 30, { fill: '#FFFFFF', stroke: '#FF3E9B', 'stroke-width': 5 }, pG);
  circle(20, -142, 22, { fill: '#FFFFFF', stroke: '#FF3E9B', 'stroke-width': 5 }, pG);
  path('M 36 -146 L 106 -136 Q 86 -108 36 -128 Z', { fill: '#B7FF00', stroke: '#111111', 'stroke-width': 4 }, pG);
  drawEnvelope(pG, 72, -62, 0.62, -10, { fill: '#FFFFFF', stroke: '#FF3E9B', accentColor: '#B7FF00' });

  if (t > 3.1) {
    drawPostmark('graffiti', layer, 1520, 260, 1.5 * easeOutBack(invLerp(3.1, 3.6, t)), -10);
  }

  drawTitleCard(layer, world, {
    x: 62, y: 50, bg: '#1D181C', fg: '#FFFFFF', accent: '#B7FF00', border: '#FF3E9B', skew: -6, radius: 4,
  });
}

// ============================================================================
// WORLD 19: 像素艺术 (Pixel Art)
// True crisp-edge 16-bit side-scrolling platformer! Pit jump, enemy stomp, 1UP!
// ============================================================================
export function renderPixel(layer, t, world) {
  const stepT = stepped(t, 8); // Classic chunky game animation cadence
  const phase = integratePhase(stepT, () => 1.0);
  const crisp = { 'shape-rendering': 'crispEdges' };

  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#gradPixelSky)', ...crisp }, layer);

  // Pixel clouds & green hills parallax
  const scroll = Math.floor(phase * 160 / 16) * 16;
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 420 - scroll * 0.5) % 2520 + 2520) % 2520 - 180;
    rect(cx, 160 + (i % 2) * 56, 128, 32, { fill: '#FFFFFF', ...crisp }, layer);
    rect(cx + 32, 128 + (i % 2) * 56, 64, 32, { fill: '#FFFFFF', ...crisp }, layer);
  }
  for (let i = 0; i < 5; i++) {
    const hx = ((i * 520 - scroll * 0.8) % 2600 + 2600) % 2600 - 200;
    rect(hx, 672, 288, 160, { fill: '#289838', ...crisp }, layer);
    rect(hx + 64, 608, 160, 64, { fill: '#38B848', ...crisp }, layer);
  }

  // Ground platforms with bottomless pit gap!
  rect(0, 800, 720, 280, { fill: '#D85828', ...crisp }, layer);
  rect(0, 784, 720, 32, { fill: '#38B848', ...crisp }, layer);
  rect(960, 800, 960, 280, { fill: '#D85828', ...crisp }, layer);
  rect(960, 784, 960, 32, { fill: '#38B848', ...crisp }, layer);
  for (let x = 0; x < 1920; x += 64) {
    if (x >= 704 && x < 960) continue;
    line(x, 816, x, 1080, { stroke: '#7A2810', 'stroke-width': 4, ...crisp }, layer);
  }

  // Floating ? brick block + spinning pixel coins
  const blockBump = t > 3.6 && t < 3.95 ? Math.sin(invLerp(3.6, 3.95, t) * Math.PI) * -28 : 0;
  rect(1120, 480 + blockBump, 80, 80, { fill: '#F8D820', stroke: '#111111', 'stroke-width': 6, ...crisp }, layer);
  text(1160, 540 + blockBump, '?', { fill: '#111111', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 48, 'font-weight': 900 }, layer);
  [480, 580, 1280, 1380].forEach((cx, i) => {
    const cy = i < 2 ? 640 : 620;
    const cw = Math.abs(Math.sin(stepT * 6 + i)) * 24 + 8;
    rect(cx - cw / 2, cy, cw, 38, { fill: '#F8D820', stroke: '#8C6200', 'stroke-width': 4, ...crisp }, layer);
  });

  // Pixel monster carrying letter across right ledge until stomped at t=2.85s!
  const stomped = t >= 2.85;
  const mx = stomped ? 1080 : lerp(1420, 1080, invLerp(0, 2.85, t));
  const mg = g({ transform: `translate(${mx},784)` }, layer);
  if (!stomped) {
    rect(-32, -48, 64, 40, { fill: '#9E389E', stroke: '#111', 'stroke-width': 4, ...crisp }, mg);
    rect(-20, -34, 12, 12, { fill: '#FFFFFF', ...crisp }, mg);
    rect(8, -34, 12, 12, { fill: '#FFFFFF', ...crisp }, mg);
    rect(-24, -8, 16, 8, { fill: '#111', ...crisp }, mg);
    rect(8, -8, 16, 8, { fill: '#111', ...crisp }, mg);
    drawEnvelope(mg, 0, -72, 0.72, 0, { fill: '#FFFFFF', stroke: '#111', accentColor: '#F8D820' });
  } else {
    rect(-36, -16, 72, 16, { fill: '#9E389E', stroke: '#111', 'stroke-width': 4, ...crisp }, mg);
  }

  // Pixel Pelican jumping over pit -> stomping monster -> headbutting block to catch letter!
  const jump1 = t > 1.45 && t < 2.9 ? Math.sin(invLerp(1.45, 2.9, t) * Math.PI) * 210 : 0;
  const jump2 = t > 2.9 && t < 4.1 ? Math.sin(invLerp(2.9, 4.1, t) * Math.PI) * 235 : 0;
  const px = lerp(220, 1660, easeInOutCubic(invLerp(0, 6, t)));
  const py = 740 - jump1 - jump2;
  const pG = g({ transform: `translate(${Math.round(px / 4) * 4},${Math.round(py / 4) * 4})` }, layer);
  const wFrame = Math.floor(stepT * 8) % 2;
  rect(-56, 0, 40, 40, { fill: wFrame ? '#F8D820' : '#FFFFFF', stroke: '#111', 'stroke-width': 6, ...crisp }, pG);
  rect(16, 0, 40, 40, { fill: wFrame ? '#FFFFFF' : '#F8D820', stroke: '#111', 'stroke-width': 6, ...crisp }, pG);
  rect(-40, -64, 72, 52, { fill: '#FFFFFF', stroke: '#111', 'stroke-width': 6, ...crisp }, pG);
  rect(8, -112, 44, 48, { fill: '#FFFFFF', stroke: '#111', 'stroke-width': 6, ...crisp }, pG);
  rect(44, -96, 56, 24, { fill: '#F8A820', stroke: '#111', 'stroke-width': 5, ...crisp }, pG);
  rect(32, -102, 10, 10, { fill: '#111', ...crisp }, pG);
  if (t >= 3.8) {
    drawEnvelope(pG, 64, -52, 0.72, 0, { fill: '#FFFFFF', stroke: '#111', accentColor: '#F8D820' });
  } else if (stomped) {
    const lt = invLerp(2.85, 3.8, t);
    drawEnvelope(layer, lerp(1080, px + 60, lt), 640 - Math.sin(lt * Math.PI) * 190, 0.76, lt * 360, { fill: '#FFFFFF', stroke: '#111' });
  }

  // 1UP popup!
  const got1up = t >= 3.7;
  if (got1up) {
    text(1160, 420 - invLerp(3.7, 5.2, t) * 70, '1UP!', {
      fill: '#48F07A', stroke: '#111111', 'stroke-width': 4, 'paint-order': 'stroke',
      'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 48, 'font-weight': 900,
    }, layer);
  }

  // 16-bit Game HUD (Lives increment 02 -> 03!)
  rect(0, 0, STAGE_W, 92, { fill: '#141A30', ...crisp }, layer);
  text(460, 58, `SCORE ${String(stomped ? 12400 : 11200).padStart(6, '0')}`, { fill: '#FFFFFF', 'font-family': FONTS.mono, 'font-size': 30, 'font-weight': 900 }, layer);
  text(1020, 58, 'WORLD 1-9', { fill: '#F8D820', 'font-family': FONTS.mono, 'font-size': 30, 'font-weight': 900 }, layer);
  text(1460, 58, `LIVES x0${got1up ? 3 : 2}`, { fill: got1up ? '#48F07A' : '#FFFFFF', 'font-family': FONTS.mono, 'font-size': 30, 'font-weight': 900 }, layer);

  if (t > 4.2) {
    drawPostmark('pixel', layer, 1620, 260, 1.5 * easeOutBack(invLerp(4.2, 4.65, t)), 0);
  }

  drawTitleCard(layer, world, {
    x: 42, y: 108, bg: '#141A30', fg: '#F8D820', accent: '#48F07A', border: '#FFFFFF', font: FONTS.mono, radius: 0,
  });
}

// ============================================================================
// WORLD 20: 赛博朋克 (Cyberpunk)
// Rainy neon street diving down to wet puddle reflection; drone scan -> giant holo billboard!
// ============================================================================
export function renderCyberpunk(layer, t, world) {
  const stopSpeed = (s) => (s > 1.9 && s < 4.1 ? 0.04 : 1.0);
  const phase = integratePhase(t, stopSpeed);
  const authed = t >= 3.85;

  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#gradCyberSky)' }, layer);

  // Towering megacity skyline + elevated monorail
  [[40, 120, 220], [280, 240, 180], [490, 90, 240], [1220, 140, 260], [1510, 220, 200], [1740, 80, 180]].forEach(([bx, by, bw], i) => {
    rect(bx, by, bw, 620 - by, { fill: '#0F0A26', stroke: i % 2 ? '#00F0FF' : '#FF29A8', 'stroke-width': 2 }, layer);
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 4; c++) {
        rect(bx + 22 + c * 42, by + 34 + r * 54, 24, 18, { fill: (r + c + i) % 3 === 0 ? '#FF29A8' : '#00F0FF', opacity: 0.45 }, layer);
      }
    }
  });

  // Subtle Easter egg: cross-style paper airplane glowing past holographic towers!
  drawPaperAirplane(layer, lerp(-80, 2020, invLerp(0.5, 5.4, t)), 180 + Math.sin(t * 2) * 18, 0.72, -10, '#160B36', '#00F0FF');

  // Giant Holographic Billboard showing LIVE PELICAN CAMERA! (cuts in at t = 2.9s!)
  const holo = g({ transform: 'translate(690,82)' }, layer);
  rect(0, 0, 440, 290, { rx: 10, fill: 'rgba(0,240,255,0.12)', stroke: authed ? '#39FF88' : '#FF29A8', 'stroke-width': 4, filter: 'url(#fltGlowCyan)' }, holo);
  if (t > 2.85) {
    text(220, 46, '● LIVE FEED // 鹈鹕本人', { fill: '#00F0FF', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 20, 'font-weight': 900 }, holo);
    circle(220, 152, 52, { fill: '#160B36', stroke: '#00F0FF', 'stroke-width': 4 }, holo);
    rect(218, 138, 44, 18, { rx: 6, fill: '#FF29A8' }, holo);
    path('M 262 150 L 340 164 Q 306 202 254 176 Z', { fill: '#00F0FF', stroke: '#FFFFFF', 'stroke-width': 3 }, holo);
    text(220, 260, authed ? 'ACCESS GRANTED' : 'SCANNING...', { fill: authed ? '#39FF88' : '#FFE14D', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 24, 'font-weight': 900 }, holo);
  } else {
    text(220, 158, 'NEON MAIL 2077', { fill: '#FF29A8', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 36, 'font-weight': 900 }, holo);
  }

  // Wet street horizon & glossy mirror reflection filling bottom half!
  rect(0, 636, STAGE_W, 444, { fill: '#090617' }, layer);
  line(0, 636, STAGE_W, 636, { stroke: '#00F0FF', 'stroke-width': 4, filter: 'url(#fltGlowCyan)' }, layer);
  // Neon puddle reflection streaks
  for (let i = 0; i < 16; i++) {
    rect(i * 128 + 20, 668 + (i % 5) * 68, 86, 10, { rx: 5, fill: i % 2 ? '#FF29A8' : '#00F0FF', opacity: 0.25 }, layer);
  }

  // Pelican riding down street + glowing puddle reflection
  const px = t < 1.9 ? lerp(280, 900, easeOutCubic(t / 1.9)) : t < 4.1 ? 900 : lerp(900, 1760, easeInCubic((t - 4.1) / 1.9));
  const drawCyberPel = (parent, y, flipY, alpha) => {
    const cg = g({ transform: `translate(${px},${y}) scale(1.22,${flipY * 1.22})`, opacity: alpha }, parent);
    drawSpokedWheel(g({ transform: 'translate(-66,0)' }, cg), 46, phase * Math.PI * 4, { rimColor: '#00F0FF', spokeColor: '#FF29A8', tireWidth: 6, spokes: 6, filter: 'url(#fltGlowCyan)' });
    drawSpokedWheel(g({ transform: 'translate(66,0)' }, cg), 46, phase * Math.PI * 4, { rimColor: '#00F0FF', spokeColor: '#FF29A8', tireWidth: 6, spokes: 6, filter: 'url(#fltGlowCyan)' });
    polyline('-66,0 -6,0 48,-54 -30,-54 -66,0', { fill: 'none', stroke: '#FF29A8', 'stroke-width': 5 }, cg);
    ellipse(-12, -84, 46, 30, { fill: '#160B36', stroke: '#00F0FF', 'stroke-width': 4 }, cg);
    circle(20, -142, 22, { fill: '#160B36', stroke: '#00F0FF', 'stroke-width': 4 }, cg);
    rect(16, -150, 26, 11, { rx: 3, fill: '#FF29A8', filter: 'url(#fltGlowPink)' }, cg); // glowing visor
    path('M 36 -144 L 108 -134 Q 86 -108 36 -128 Z', { fill: '#160B36', stroke: '#FFE14D', 'stroke-width': 3.5 }, cg);
    drawEnvelope(cg, 72, -62, 0.62, -10, { fill: '#160B36', stroke: '#00F0FF', accentColor: '#FF29A8', glowFilter: 'url(#fltGlowCyan)' });
  };
  drawCyberPel(layer, 712, -0.68, 0.34); // wet puddle reflection!
  drawCyberPel(layer, 594, 1, 1);

  // Patrol Drone scanning address clear on the right!
  const droneIn = smoothstep(1.5, 2.2, t) * (1 - smoothstep(4.6, 5.2, t));
  if (droneIn > 0.02) {
    const dx = lerp(1960, 1340, droneIn);
    const dy = 454 + Math.sin(t * 5) * 10;
    const dg = g({ transform: `translate(${dx},${dy})` }, layer);
    ellipse(0, 0, 56, 20, { fill: '#1B1C28', stroke: authed ? '#39FF88' : '#FF2955', 'stroke-width': 4 }, dg);
    polygon('-28,16 -248,145 -80,145', { fill: authed ? '#39FF88' : '#FF2955', opacity: 0.2 }, dg);
    rect(-128, -98, 256, 48, { rx: 6, fill: 'rgba(11,7,30,0.9)', stroke: authed ? '#39FF88' : '#FF2955', 'stroke-width': 3 }, dg);
    text(0, -67, authed ? '已授权 ✓' : '地址不存在 ✕', { fill: authed ? '#39FF88' : '#FF2955', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 24, 'font-weight': 900 }, dg);
  }

  // Neon rain streaks
  const rng = mulberry32(202620);
  for (let i = 0; i < 64; i++) {
    const rx = (rng() * 2040 - t * 240) % 2040;
    const ry = ((rng() * 1160 + t * 920) % 1160);
    line(rx, ry, rx - 14, ry + 54, { stroke: i % 3 === 0 ? '#FF29A8' : '#00F0FF', 'stroke-width': 2, opacity: 0.45 }, layer);
  }

  if (t > 3.9) {
    drawPostmark('cyberpunk', layer, 1590, 260, 1.55 * easeOutBack(invLerp(3.9, 4.4, t)), 0);
  }

  drawTitleCard(layer, world, {
    x: 62, y: 50, bg: 'rgba(11,7,30,0.88)', fg: '#00F0FF', accent: '#FF29A8', border: '#00F0FF', font: FONTS.mono, radius: 4,
  });
}

// ============================================================================
// WORLD 21: 蒸汽波 (Vaporwave)
// Retro Win95 OS desktop, stacked windows, marble bust nodding on 3× tape stutter!
// ============================================================================
export function renderVaporwave(layer, t, world) {
  // Record-skip / tape-stutter climax between t = 3.0s and 4.3s!
  let effT = t;
  if (t > 3.0 && t < 4.3) {
    const stutter = (t - 3.0) % 0.34;
    effT = 3.0 + stutter * 0.65;
  }
  const phase = integratePhase(effT, () => 0.65);

  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#gradVaporSky)' }, layer);

  // Perspective sunset horizon grid + striped vaporwave sun
  circle(960, 415, 220, { fill: 'url(#gradVaporSun)' }, layer);
  for (let i = 0; i < 6; i++) {
    rect(720, 390 + i * 38, 480, 10 + i * 3, { fill: '#A8329D' }, layer);
  }
  rect(0, 560, STAGE_W, 520, { fill: '#220B45' }, layer);
  for (let i = -8; i <= 8; i++) {
    line(960 + i * 48, 560, 960 + i * 240, 1080, { stroke: '#FF77C8', 'stroke-width': 2.5 }, layer);
  }
  for (let i = 0; i < 10; i++) {
    const p = ((i / 10) + (phase * 0.45)) % 1;
    const gy = 560 + p * p * 520;
    line(0, gy, STAGE_W, gy, { stroke: '#47E4FF', 'stroke-width': 2.5 }, layer);
  }

  // Retro Windows 95 Main Viewport Window (Pelican riding into vanishing point!)
  const wMain = g({ transform: 'translate(220,145)' }, layer);
  rect(0, 0, 980, 660, { fill: '#D0D0D8', stroke: '#FFFFFF', 'stroke-width': 5, filter: 'url(#fltSoftShadow)' }, wMain);
  rect(6, 6, 968, 46, { fill: '#8824B8' }, wMain);
  text(24, 38, 'PELICAN_95.EXE — 蒸汽波漫游', { fill: '#FFFFFF', 'font-family': FONTS.mono, 'font-size': 22, 'font-weight': 700 }, wMain);
  rect(22, 70, 936, 566, { fill: 'url(#gradVaporSky)', stroke: '#333344', 'stroke-width': 3 }, wMain);
  // Perspective grid inside window
  rect(22, 360, 936, 276, { fill: '#1C0A3A' }, wMain);
  for (let i = -5; i <= 5; i++) line(490 + i * 28, 360, 490 + i * 160, 636, { stroke: '#47E4FF', 'stroke-width': 2 }, wMain);
  // Low-poly palm tree inside window
  rect(140, 260, 22, 160, { fill: '#FF77C8' }, wMain);
  polygon('150,260 60,290 110,230', { fill: '#47E4FF' }, wMain);
  polygon('150,260 250,285 190,225', { fill: '#47E4FF' }, wMain);

  // Wireframe / Marble Pelican riding OUT of window to rescue file from Recycle Bin!
  const rescue = smoothstep(2.0, 2.7, effT);
  const px = rescue > 0 ? lerp(700, 1460, smoothstep(2.0, 3.0, effT)) : lerp(490, 680, invLerp(0, 2.0, effT));
  const py = rescue > 0 ? lerp(590, 680, smoothstep(2.0, 3.0, effT)) : 560;
  const pG = g({ transform: `translate(${px},${py}) scale(1.15)` }, layer);
  drawSpokedWheel(g({ transform: 'translate(-56,0)' }, pG), 40, phase * Math.PI * 4, { rimColor: '#FF77C8', spokeColor: '#47E4FF', tireWidth: 5, spokes: 6 });
  drawSpokedWheel(g({ transform: 'translate(56,0)' }, pG), 40, phase * Math.PI * 4, { rimColor: '#FF77C8', spokeColor: '#47E4FF', tireWidth: 5, spokes: 6 });
  polyline('-56,0 -6,0 44,-48 -28,-48 -56,0', { fill: 'none', stroke: '#47E4FF', 'stroke-width': 5 }, pG);
  ellipse(-10, -76, 44, 28, { fill: '#EFEAF5', stroke: '#FF77C8', 'stroke-width': 3.5 }, pG);
  circle(20, -132, 21, { fill: '#EFEAF5', stroke: '#47E4FF', 'stroke-width': 3.5 }, pG);
  path('M 36 -136 L 98 -126 Q 78 -100 36 -118 Z', { fill: '#FF77C8', stroke: '#FFFFFF', 'stroke-width': 2 }, pG);

  // Classical Marble Bust nodding during tape stutter!
  const nod = (t > 3.0 && t < 4.3) ? Math.sin((t - 3.0) * 18) * 14 : Math.sin(t * 2) * 3;
  const bust = g({ transform: `translate(1360,360) rotate(${nod})` }, layer);
  ellipse(0, 120, 96, 42, { fill: '#EAE6F0', stroke: '#FFFFFF', 'stroke-width': 3 }, bust);
  rect(-40, 16, 80, 98, { rx: 20, fill: '#E0DAE8' }, bust);
  ellipse(0, -40, 62, 76, { fill: '#F3F0F7', stroke: '#B8AAC8', 'stroke-width': 3 }, bust);
  rect(-26, -54, 52, 8, { fill: '#47E4FF' }, bust);

  // Desktop Recycle Bin + dragged file icon 「LETTER.TXT」!
  const binG = g({ transform: 'translate(1540,680)' }, layer);
  polygon('-48,-40 48,-40 38,56 -38,56', { fill: '#D0D0D8', stroke: '#333344', 'stroke-width': 4 }, binG);
  rect(-56, -52, 112, 16, { fill: '#B8B8C6', stroke: '#333344', 'stroke-width': 4 }, binG);
  text(0, 88, '回收站', { fill: '#FFFFFF', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 22, 'font-weight': 700 }, binG);
  // File icon pulled back out of bin!
  const fx = t < 2.2 ? lerp(1180, 1540, invLerp(0.8, 2.2, t)) : lerp(1540, 1380, smoothstep(2.6, 3.6, t));
  const fy = t < 2.2 ? lerp(460, 660, invLerp(0.8, 2.2, t)) : lerp(660, 560, smoothstep(2.6, 3.6, t));
  rect(fx - 34, fy - 42, 68, 84, { fill: '#FFFFFF', stroke: '#1B1040', 'stroke-width': 3 }, layer);
  text(fx, fy + 6, '信', { fill: '#8824B8', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 32, 'font-weight': 900 }, layer);

  // Retro Taskbar
  rect(0, 1020, STAGE_W, 60, { fill: '#C8C8D4', stroke: '#FFFFFF', 'stroke-width': 3 }, layer);
  rect(14, 1030, 118, 40, { fill: '#D8D8E4', stroke: '#333344', 'stroke-width': 2 }, layer);
  text(73, 1058, '开始', { fill: '#111111', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 22, 'font-weight': 800 }, layer);

  if (t > 4.2) {
    drawPostmark('vaporwave', layer, 1460, 220, 1.8 * easeOutBack(invLerp(4.2, 4.7, t)), 0);
  }
  if (t > 3.0 && t < 4.3) {
    rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#patScanlines)', opacity: 0.65 }, layer);
  }

  drawTitleCard(layer, world, { x: 62, y: 48, style: 'window' });
}

// ============================================================================
// WORLD 22: 故障艺术 (Glitch Art)
// Broken media player tearing into strips; pelican bursts out of error dialog restoring address!
// ============================================================================
export function renderGlitch(layer, t, world) {
  const fixed = t >= 4.05;
  const tearAmt = fixed ? 0.08 : (t > 1.8 && t < 3.6 ? 1.0 : 0.45);
  const stepT = stepped(t, 12);
  const phase = integratePhase(t, () => (t > 1.8 && t < 3.0 ? 0.1 : 1.05));
  const rng = mulberry32(Math.floor(stepT * 100) + 22);

  rect(0, 0, STAGE_W, STAGE_H, { fill: '#0B0B10' }, layer);

  // Horizontal tearing corruption bars
  for (let i = 0; i < 20; i++) {
    const by = i * 54;
    if (rng() < 0.35 + tearAmt * 0.4) {
      const ox = (rng() - 0.5) * 260 * tearAmt;
      rect(ox, by, STAGE_W, 18 + rng() * 32, {
        fill: i % 3 === 0 ? '#FF0055' : i % 3 === 1 ? '#00FFEE' : '#262638',
        opacity: fixed ? 0.1 : 0.32 + rng() * 0.25,
      }, layer);
    }
  }

  // Corrupted Media Player Frame
  rect(80, 90, 1760, 860, { fill: 'rgba(18,18,28,0.68)', stroke: fixed ? '#48F07A' : '#FF0055', 'stroke-width': 4 }, layer);
  // Broken fake playback scrubber bar inside player
  rect(130, 890, 1660, 14, { fill: '#2D2D3D' }, layer);
  rect(130, 890, fixed ? 1660 : 940 + (rng() - 0.5) * 140, 14, { fill: fixed ? '#48F07A' : '#FF0055' }, layer);
  text(130, 868, fixed ? 'STREAM RECOVERED // 02:17' : 'ERR_BUFFER_CORRUPT // 02:??', {
    fill: fixed ? '#48F07A' : '#00FFEE', 'font-family': FONTS.mono, 'font-size': 22, 'font-weight': 700,
  }, layer);

  // Giant Error Dialog Box 「信件无法投递」 positioned clearly above the bursting pelican
  const pop = smoothstep(1.4, 2.0, t);
  if (pop > 0.02) {
    const dlg = g({ transform: `translate(640,175) scale(${pop})`, filter: fixed ? null : 'url(#fltRgbSplit)' }, layer);
    rect(0, 0, 640, 310, { fill: '#171722', stroke: fixed ? '#48F07A' : '#FF0055', 'stroke-width': 6 }, dlg);
    rect(0, 0, 640, 56, { fill: fixed ? '#216E3C' : '#FF0055' }, dlg);
    text(28, 38, fixed ? 'OK · 投递恢复' : 'FATAL ERROR 0x22', { fill: '#FFFFFF', 'font-family': FONTS.mono, 'font-size': 26, 'font-weight': 900 }, dlg);
    text(320, 172, fixed ? '信件已就绪' : '信件无法投递', { fill: '#FFFFFF', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 56, 'font-weight': 900 }, dlg);
    // Garbled -> Unscrambled destination text!
    const target = '收件人：画风尽头的你';
    const garble = '▓▒░ERR#?※@$&*';
    const out = fixed
      ? target
      : [...target].map((ch, idx) => (t > 3.2 && idx < invLerp(3.2, 4.05, t) * target.length ? ch : garble[Math.floor(rng() * garble.length)])).join('');
    text(320, 246, out, { fill: fixed ? '#48F07A' : '#00FFEE', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 28, 'font-weight': 700 }, dlg);
  }

  // RGB-Split Pixelated Pelican bursting cleanly out from beneath the error dialog!
  const px = t < 2.9 ? lerp(280, 960, smoothstep(0, 2.0, t)) : lerp(960, 1740, easeInCubic(invLerp(2.9, 6.0, t)));
  const py = t < 2.9 ? 760 : lerp(635, 760, easeOutBounce(invLerp(2.9, 4.0, t)));
  const pG = g({ transform: `translate(${px + (rng() - 0.5) * 24 * tearAmt},${py}) scale(1.28)`, filter: fixed ? null : 'url(#fltRgbSplit)' }, layer);
  drawSpokedWheel(g({ transform: 'translate(-66,0)' }, pG), 46, phase * Math.PI * 4, { rimColor: '#00FFEE', spokeColor: '#FF0055', tireWidth: 6, spokes: 6 });
  drawSpokedWheel(g({ transform: 'translate(66,0)' }, pG), 46, phase * Math.PI * 4, { rimColor: '#FF0055', spokeColor: '#00FFEE', tireWidth: 6, spokes: 6 });
  polyline('-66,0 -6,0 48,-54 -30,-54 -66,0', { fill: 'none', stroke: '#FFFFFF', 'stroke-width': 6 }, pG);
  rect(-56, -112, 92, 58, { fill: '#FFFFFF', stroke: '#00FFEE', 'stroke-width': 4 }, pG);
  rect(10, -158, 46, 46, { fill: '#FFFFFF', stroke: '#FF0055', 'stroke-width': 4 }, pG);
  path('M 48 -144 L 116 -132 Q 94 -108 48 -126 Z', { fill: '#FF0055', stroke: '#FFFFFF', 'stroke-width': 3 }, pG);
  drawEnvelope(pG, 76, -62, 0.68, -8, { fill: '#FFFFFF', stroke: '#00FFEE', accentColor: '#FF0055' });

  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#patScanlines)', opacity: 0.5 }, layer);

  if (t > 4.25) {
    drawPostmark('glitch', layer, 1600, 270, 1.65 * easeOutBack(invLerp(4.25, 4.7, t)), -8);
  }

  drawTitleCard(layer, world, {
    x: 96, y: 112, bg: 'rgba(11,11,16,0.92)', fg: '#FFFFFF', accent: '#FF0055', border: '#00FFEE', font: FONTS.mono, radius: 0,
  });
}
