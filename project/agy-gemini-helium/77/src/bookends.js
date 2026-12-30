// Intro (片头：一封信, 0–5s), Outro (片尾：送达, 137–149s),
// Unified Envelope-Fold Downbeat Transition, and subtle Passport Stamp corner counter.

import {
  FONTS, STAGE_W, STAGE_H, WORLDS, WORLD_COUNT, clamp, lerp, invLerp,
  smoothstep, easeOutCubic, easeInCubic, easeInOutCubic, easeOutBack,
  integratePhase,
} from './constants.js';
import { g, path, rect, circle, ellipse, line, polyline, polygon, text } from './svg_util.js';
import {
  drawNaivePelican, drawEnvelope, drawPostmark, drawMiniPelican, drawPaperAirplane,
} from './pelican_rig.js';

// ============================================================================
// INTRO: 片头：一封信 (5.0 seconds = 2.5 bars @ 120 BPM)
// ============================================================================
export function renderIntro(layer, t) {
  // Clean warm blank drawing canvas
  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#gradPaperWarm)' }, layer);
  rect(0, 0, STAGE_W, STAGE_H, { fill: 'none', stroke: '#E0D6C2', 'stroke-width': 28 }, layer);

  // Faint drafting guide ticks to evoke blank sketchbook page
  [[96, 96], [1824, 96], [96, 984], [1824, 984]].forEach(([cx, cy]) => {
    line(cx - 18, cy, cx + 18, cy, { stroke: '#C8BDA8', 'stroke-width': 2 }, layer);
    line(cx, cy - 18, cx, cy + 18, { stroke: '#C8BDA8', 'stroke-width': 2 }, layer);
  });

  // Ground line appears right as bike wheels finish drawing
  const lineProg = easeOutCubic(invLerp(0.8, 1.8, t));
  if (lineProg > 0.01) {
    line(200, 742, 200 + lineProg * 1520, 742, { stroke: '#C5B89E', 'stroke-width': 3, 'stroke-linecap': 'round' }, layer);
  }

  // First typed prompt line (0.0 – 1.7s): 「画一只骑自行车的鹈鹕。」
  const line1 = '画一只骑自行车的鹈鹕。';
  const show1 = Math.min(line1.length, Math.floor(invLerp(0.1, 1.55, t) * (line1.length + 1)));
  text(960, 210, line1.slice(0, show1), {
    fill: '#1E1D1B', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 58, 'font-weight': 700, 'letter-spacing': 3,
  }, layer);
  // Subtle typing cursor blink
  if (t < 3.9 && Math.floor(t * 4) % 2 === 0) {
    const cx = 960 + (show1 * 30.5) + 12;
    line(Math.min(1380, cx), 160, Math.min(1380, cx), 224, { stroke: '#C83B32', 'stroke-width': 4 }, layer);
  }

  // Simple naive pelican sketches itself on canvas (0.55 – 2.2s), pedals away on beat 8 (4.0s)!
  const drawProg = easeInOutCubic(invLerp(0.55, 2.25, t));
  const rideSpeed = (s) => (s >= 4.0 ? smoothstep(4.0, 4.35, s) * 1.45 : 0);
  const phase = integratePhase(t, rideSpeed, 32);
  const rideX = 960 + (t >= 4.0 ? easeInCubic(invLerp(4.0, 5.0, t)) * 680 : 0);
  const letterFall = invLerp(2.1, 3.35, t);
  const letterInBasket = letterFall >= 0.99;

  drawNaivePelican(layer, rideX, 668, 1.62, phase, {
    drawProgress: drawProg,
    hasLetter: letterInBasket,
    showBellPing: t > 4.0 && t < 4.7 ? invLerp(4.0, 4.7, t) : 0,
  });

  // Envelope floating gracefully down from above into the front basket (2.1 – 3.35s)
  if (letterFall > 0 && !letterInBasket) {
    const ey = lerp(-80, 548, easeOutCubic(letterFall));
    const ex = 960 + 121 + Math.sin(letterFall * Math.PI * 3) * 56 * (1 - letterFall);
    const erot = Math.sin(letterFall * Math.PI * 3) * 22 * (1 - letterFall) - 10;
    drawEnvelope(layer, ex, ey, 0.92, erot, { stroke: '#1C1B19', foldedRecipient: true, showStamp: true });
  }

  // Second line snaps in on DOWNBEAT at t = 4.0s (Bar 2 downbeat)!
  if (t >= 3.95) {
    const pop = easeOutBack(invLerp(3.95, 4.28, t));
    text(960, 312, '把这封信送到画风的尽头。', {
      fill: '#C83B32', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 48, 'font-weight': 800,
      opacity: clamp(invLerp(3.95, 4.15, t)),
      transform: `translate(960,312) scale(${0.88 + pop * 0.12}) translate(-960,-312)`,
    }, layer);
  }
}

// ============================================================================
// OUTRO: 片尾：送达 (12.0 seconds = 6 bars @ 120 BPM, localT 0..12)
// ============================================================================
export function renderOutro(layer, t) {
  rect(0, 0, STAGE_W, STAGE_H, { fill: 'url(#gradPaperWarm)' }, layer);
  rect(0, 0, STAGE_W, STAGE_H, { fill: 'none', stroke: '#E0D6C2', 'stroke-width': 24 }, layer);

  // Subtle ground rule
  line(120, 818, 1800, 818, { stroke: '#C8BDA8', 'stroke-width': 3 }, layer);

  // Beat phases inside Outro:
  // 0.0–2.0: Pelican rides out of Glitch back into naive sketch center
  // 2.0–5.0: Zoom into envelope; ALL 22 postmarks light up in sequence!
  // 5.0–7.0: Pelican hands envelope toward camera; folded recipient tab opens -> 「你」
  // 7.0–9.0: Letter paper unfolds -> 「一只鹈鹕，二十二种画法。」
  // 9.0–12.0: All 22 distinct art-style mini pelicans ride in around main pelican! Final bell chime at 11.0s!

  const showEnvelopeZoom = t >= 1.85 && t < 5.35;
  const showLetterSheet = t >= 6.6;
  const groupIn = invLerp(8.4, 10.6, t);
  const bellRing = t >= 10.95 ? invLerp(10.95, 11.95, t) : 0;

  // All 22 pelicans gathering behind the naive hero pelican (cleanly clear of center beak!)
  if (groupIn > 0.01) {
    const spots = [];
    // Back arc row: 6 on far-left, 6 on far-right (clear central gap around hero head!)
    for (let i = 0; i < 6; i++) {
      spots.push({ x: lerp(120, 740, i / 5), y: 650 - Math.sin((i / 5) * Math.PI) * 34, s: 0.72 });
    }
    for (let i = 0; i < 6; i++) {
      spots.push({ x: lerp(1180, 1800, i / 5), y: 650 - Math.sin((i / 5) * Math.PI) * 34, s: 0.72 });
    }
    // Front flanking wings (5 left, 5 right, staying well outside center 780..1140)
    for (let i = 0; i < 5; i++) {
      spots.push({ x: 145 + i * 140, y: 794 + (i % 2 ? 12 : -4), s: 0.8 });
      spots.push({ x: 1775 - i * 140, y: 794 + (i % 2 ? 12 : -4), s: 0.8 });
    }
    WORLDS.forEach((w, idx) => {
      const sp = spots[idx];
      const delay = (idx % 6) * 0.14;
      const e = easeOutBack(invLerp(delay, delay + 0.9, groupIn * 1.9));
      if (e <= 0.01) return;
      const enterX = sp.x < 960 ? lerp(-180, sp.x, clamp(e)) : lerp(2100, sp.x, clamp(e));
      drawMiniPelican(w.id, layer, enterX, sp.y, sp.s, t * 0.95 + idx * 0.12, bellRing > 0 ? Math.sin(bellRing * Math.PI) : 0);
    });
    // Cross-style paper airplane lands softly in top-left of the group portrait!
    const plE = easeOutCubic(invLerp(9.2, 10.6, t));
    drawPaperAirplane(layer, lerp(-120, 290, plE), lerp(120, 260, plE), 1.0, lerp(-22, -6, plE), '#FAF3E3', '#C83B32');
  }

  // Main naive pelican returns to center (0–2.0s) and rings bell at finale!
  if (!showEnvelopeZoom) {
    const rideX = t < 2.0 ? lerp(180, 960, easeOutCubic(t / 2.0)) : 960;
    const speed = (s) => (s < 1.9 ? 1.0 : 0);
    const phase = integratePhase(Math.min(2.0, t), speed, 24);
    const sc = showLetterSheet ? 1.15 : 1.48;
    const py = showLetterSheet ? 792 : 708;
    drawNaivePelican(layer, rideX, py, sc, phase, {
      drawProgress: 1,
      hasLetter: t < 5.0,
      showBellPing: bellRing,
      headTurn: t > 5.0 ? Math.sin((t - 5) * 2) * 3 : 0,
    });
  }

  // Stage 1 (1.85 – 5.35s): Giant Envelope Zoom displaying ALL 22 authentic postmarks lighting up!
  if (showEnvelopeZoom) {
    const zIn = easeOutCubic(invLerp(1.85, 2.55, t));
    const zOut = 1 - easeInCubic(invLerp(4.85, 5.35, t));
    const sc = lerp(0.55, 1.0, zIn) * lerp(0.88, 1.0, zOut);
    const eG = g({ transform: `translate(960,520) scale(${sc})`, opacity: clamp(zOut * 1.4) }, layer);
    rect(-710, -365, 1420, 730, { rx: 14, fill: '#FBF6E8', stroke: '#23201C', 'stroke-width': 6, filter: 'url(#fltSoftShadow)' }, eG);
    rect(-692, -347, 1384, 694, { rx: 10, fill: 'none', stroke: 'url(#patAirmailBorder)', 'stroke-width': 16 }, eG);
    text(0, -276, '邮戳地图 · 22 个世界的印记', {
      fill: '#2B231A', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 36, 'font-weight': 800,
    }, eG);

    const shortLabels = [
      '红黑拼贴', '星际列车', '奇幻冒险', '蓝白校园', 'Galgame', '萌系Q版',
      '偶像音游', '橡皮管卡通', '现代数码', '神秘印刷', '工业机能', '蓝图绘图',
      '水墨国风', '浮世绘', '剪纸艺术', '印象派', '波普艺术', '街头涂鸦',
      '像素艺术', '赛博朋克', '蒸汽波', '故障艺术',
    ];
    // 22 Postmarks arranged in spacious 6 × 4 stamp map well clear of borders!
    WORLDS.forEach((w, idx) => {
      const col = idx % 6;
      const row = Math.floor(idx / 6);
      const sx = -490 + col * 196 + (row === 3 ? 196 : 0);
      const sy = -168 + row * 140;
      const lit = t >= 2.2 + idx * 0.11;
      const pop = lit ? easeOutBack(invLerp(2.2 + idx * 0.11, 2.45 + idx * 0.11, t)) : 0.7;
      const sg = g({ opacity: lit ? 1 : 0.16 }, eG);
      drawPostmark(w.id, sg, sx, sy, 0.96 * pop, (idx % 3 - 1) * 4);
      text(sx, sy + 58, `${String(w.num).padStart(2, '0')} ${shortLabels[idx]}`, {
        fill: '#4A3F32', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 15.5, 'font-weight': 700,
      }, sg);
    });
  }

  // Stage 2 (5.0 – 6.8s): Recipient tab unfolds revealing 「你」!
  if (t >= 5.0 && t < 6.85) {
    const open = easeOutBack(invLerp(5.15, 5.95, t));
    const eG = g({ transform: `translate(960,440) scale(${0.8 + open * 0.2})` }, layer);
    rect(-420, -220, 840, 440, { rx: 12, fill: '#FBF6E8', stroke: '#23201C', 'stroke-width': 6, filter: 'url(#fltSoftShadow)' }, eG);
    polygon('-420,-220 420,-220 0,-36', { fill: '#EFE4CC', stroke: '#23201C', 'stroke-width': 5 }, eG);
    rect(-250, 26, 500, 128, { rx: 8, fill: '#FFF9EC', stroke: '#C83B32', 'stroke-width': 4, 'stroke-dasharray': '10,6' }, eG);
    text(-210, 74, '收件人：', { fill: '#5C5040', 'font-family': FONTS.serif, 'font-size': 32, 'font-weight': 700 }, eG);
    text(68, 118, '你', {
      fill: '#C83B32', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 92, 'font-weight': 900,
      opacity: clamp(invLerp(5.35, 5.75, t)),
    }, eG);
  }

  // Stage 3 (6.6 – 12.0s): Unfolded Letter Sheet floating above the grand 22-pelican group photo!
  if (showLetterSheet) {
    const unfold = easeOutCubic(invLerp(6.6, 7.35, t));
    const lY = lerp(340, 232, smoothstep(8.2, 9.2, t));
    const lW = lerp(420, 1220, unfold);
    const lH = lerp(160, 250, unfold);
    const lg = g({ transform: `translate(960,${lY})` }, layer);
    rect(-lW / 2, -lH / 2, lW, lH, { rx: 10, fill: '#FFFDF7', stroke: '#C8B99D', 'stroke-width': 4, filter: 'url(#fltSoftShadow)' }, lg);
    if (unfold > 0.6) {
      const a = clamp(invLerp(0.6, 1.0, unfold));
      text(0, 12, '一只鹈鹕，二十二种画法。', {
        fill: '#1E1D1B', 'text-anchor': 'middle', 'font-family': FONTS.serif, 'font-size': 62, 'font-weight': 800, 'letter-spacing': 4, opacity: a,
      }, lg);
      // Creative Expansion #3: handwritten postscript appearing at finale bell chime!
      if (t > 10.6) {
        text(0, 82, '寄自画风的尽头 · 120 BPM · 22/22 邮戳齐集', {
          fill: '#9C3A2B', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 21, 'font-weight': 700,
          opacity: clamp(invLerp(10.6, 11.2, t)),
        }, lg);
      }
    }
  }

  // Final unison bell shimmer lines!
  if (bellRing > 0) {
    circle(960, 560, 120 + bellRing * 760, {
      fill: 'none', stroke: '#E0A83A', 'stroke-width': Math.max(1, 12 * (1 - bellRing)), opacity: (1 - bellRing) * 0.65,
    }, layer);
  }
}

// ============================================================================
// UNIFIED ENVELOPE-FOLD DOWNBEAT TRANSITION (Centered on every 6.0s boundary!)
// Creative Expansion #2: Stamp shutter carries world serial # and odometer km!
// ============================================================================
export function drawTransition(layer, info) {
  if (!info.active) return;
  const p = info.progress; // 0 -> 1, 0.5 = exact downbeat closed!
  // Smooth symmetric wipe: 0 -> 1 at 0.5 -> 0 at 1.0
  const cover = p <= 0.5 ? easeInOutCubic(p * 2) : easeInOutCubic((1 - p) * 2);
  const wIdx = Math.min(WORLD_COUNT - 1, Math.max(0, info.boundaryIndex));
  const w = WORLDS[wIdx];
  const isFinal = info.boundaryIndex >= WORLD_COUNT;

  const tg = g({}, layer);
  // Twin kraft-airmail envelope flaps closing vertically/horizontally
  const topY = lerp(-STAGE_H * 0.62, 0, cover);
  const botY = lerp(STAGE_H, STAGE_H * 0.5, cover);

  // Top flap (triangle + bar)
  polygon(`0,${topY} ${STAGE_W},${topY} ${STAGE_W},${topY + STAGE_H * 0.5} ${STAGE_W / 2},${topY + STAGE_H * 0.62} 0,${topY + STAGE_H * 0.5}`, {
    fill: '#F5EDE0', stroke: '#23201C', 'stroke-width': 8,
  }, tg);
  // Subtle airmail border strip along top
  rect(0, topY + STAGE_H * 0.47, STAGE_W, 20, { fill: 'url(#patAirmailBorder)', opacity: 0.9 }, tg);

  // Bottom flap
  rect(0, botY, STAGE_W, STAGE_H * 0.55, {
    fill: '#EAE0CC', stroke: '#23201C', 'stroke-width': 8,
  }, tg);

  // Downbeat circular postmark shutter seal!
  if (cover > 0.35) {
    const s = lerp(0.5, 1.08, invLerp(0.35, 1.0, cover));
    const sg = g({ transform: `translate(960,540) scale(${s})`, opacity: clamp(invLerp(0.35, 0.75, cover)) }, tg);
    circle(0, 0, 128, { fill: '#FBF6E8', stroke: '#C83B32', 'stroke-width': 8 }, sg);
    circle(0, 0, 108, { fill: 'none', stroke: '#C83B32', 'stroke-width': 3, 'stroke-dasharray': '10,6' }, sg);
    text(0, -14, isFinal ? '送达' : `${String(w.num).padStart(2, '0')} / 22`, {
      fill: '#C83B32', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 42, 'font-weight': 900,
    }, sg);
    text(0, 32, isFinal ? '0 km · 你' : w.km, {
      fill: '#2B231A', 'text-anchor': 'middle', 'font-family': FONTS.mono, 'font-size': 22, 'font-weight': 700,
    }, sg);
    text(0, 66, isFinal ? 'FINALE' : w.cn, {
      fill: '#5C5040', 'text-anchor': 'middle', 'font-family': FONTS.sans, 'font-size': 18, 'font-weight': 700,
    }, sg);
  }
}

// ============================================================================
// Subtle Passport Progress Corner Dots (Creative Expansion #1)
// Discreet tiny airmail dot tracker in top-right during worlds 1..22
// ============================================================================
export function drawPassportBadge(layer, worldIdx) {
  if (worldIdx < 0 || worldIdx >= WORLD_COUNT) return;
  const bg = g({ transform: 'translate(1748,22)', opacity: 0.85 }, layer);
  rect(0, 0, 148, 34, { rx: 17, fill: 'rgba(14,16,22,0.68)', stroke: 'rgba(255,248,234,0.3)', 'stroke-width': 1.5 }, bg);
  text(14, 22, `${String(worldIdx + 1).padStart(2, '0')}/22`, {
    fill: '#F6EFE2', 'font-family': FONTS.mono, 'font-size': 14, 'font-weight': 700,
  }, bg);
  // Mini progress bar of tiny stamps collected
  rect(68, 12, 66, 10, { rx: 5, fill: 'rgba(255,255,255,0.2)' }, bg);
  rect(68, 12, Math.max(4, ((worldIdx + 1) / WORLD_COUNT) * 66), 10, { rx: 5, fill: WORLDS[worldIdx].accent }, bg);
}
