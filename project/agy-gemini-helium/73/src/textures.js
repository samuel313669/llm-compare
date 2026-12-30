// High-resolution procedural canvas textures with local CJK fonts and painterly NPR detailing.

import { createRng, fbm2 } from './math.js';

const FONT_SC = '"Noto Sans CJK SC", "WenQuanYi Zen Hei", sans-serif';
const FONT_JP = '"Noto Sans CJK JP", "Noto Sans CJK SC", sans-serif';
const FONT_SERIF_JP = '"Noto Serif CJK JP", "Noto Serif CJK SC", serif';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { canvas: c, ctx: c.getContext('2d') };
}

function uploadTexture(gl, canvas, { repeat = false, mipmap = true, filter = null } = {}) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  if (filter) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  } else if (mipmap) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
  } else {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }
  gl.bindTexture(gl.TEXTURE_2D, null);
  return tex;
}

function drawWetConcrete(w = 512, h = 512) {
  const { canvas, ctx } = makeCanvas(w, h);
  const rng = createRng(401);
  ctx.fillStyle = '#dce4e3';
  ctx.fillRect(0, 0, w, h);

  // Broad painterly damp blotches (anime watercolor wash)
  for (let i = 0; i < 42; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 35 + rng() * 110;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    const cool = rng() > 0.35;
    g.addColorStop(0, cool ? 'rgba(170, 194, 200, 0.28)' : 'rgba(242, 247, 245, 0.32)');
    g.addColorStop(1, 'rgba(190, 208, 212, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Expansion joint grid lines (subtle slate-teal seams)
  ctx.strokeStyle = 'rgba(72, 98, 112, 0.26)';
  ctx.lineWidth = 2;
  const step = w / 4;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(w, i * step); ctx.stroke();
  }
  // Fine surface wear & speckles
  for (let i = 0; i < 2400; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const a = 0.04 + rng() * 0.1;
    ctx.fillStyle = rng() > 0.45 ? `rgba(105, 130, 140, ${a})` : `rgba(250, 253, 252, ${a})`;
    ctx.fillRect(x, y, 1 + rng() * 2.5, 1 + rng() * 2.5);
  }
  // Hairline cracks
  ctx.strokeStyle = 'rgba(84, 108, 120, 0.22)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 8; i++) {
    let x = rng() * w, y = rng() * h;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rng() - 0.5) * 44;
      y += (rng() - 0.5) * 44;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  return canvas;
}

function drawSeawall(w = 512, h = 512) {
  const { canvas, ctx } = makeCanvas(w, h);
  const rng = createRng(502);
  ctx.fillStyle = '#d3dcda';
  ctx.fillRect(0, 0, w, h);

  // Stacked ashlar concrete blocks
  const rows = 6;
  const rowH = h / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = w / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const shade = 205 + Math.floor((rng() - 0.5) * 26);
      const t = r / (rows - 1);
      // Darker damp hue near bottom
      const rr = Math.floor(shade * (1 - 0.34 * t));
      const gg = Math.floor((shade + 5) * (1 - 0.20 * t));
      const bb = Math.floor((shade + 8) * (1 - 0.14 * t));
      ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
      ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);

      // Subtle bevel highlight
      ctx.fillStyle = 'rgba(244, 250, 249, 0.22)';
      ctx.fillRect(x + 3, y + 3, colW - 6, 4);
      // Mortar shadow
      ctx.strokeStyle = 'rgba(54, 80, 94, 0.48)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1, y + 1, colW - 2, rowH - 2);
    }
  }

  // Distinct tidal waterline bands (y=0 top of wall, y=h seabed)
  const gTide = ctx.createLinearGradient(0, h * 0.24, 0, h);
  gTide.addColorStop(0.0, 'rgba(64, 102, 114, 0)');
  gTide.addColorStop(0.18, 'rgba(62, 104, 114, 0.28)');
  gTide.addColorStop(0.45, 'rgba(42, 86, 94, 0.52)');
  gTide.addColorStop(0.75, 'rgba(38, 92, 86, 0.62)');
  gTide.addColorStop(1.0, 'rgba(30, 68, 72, 0.72)');
  ctx.fillStyle = gTide;
  ctx.fillRect(0, h * 0.24, w, h * 0.76);

  // Drip streaks down concrete from deck edge
  for (let i = 0; i < 36; i++) {
    const x = rng() * w;
    const len = 60 + rng() * 180;
    const g = ctx.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, 'rgba(66, 96, 108, 0.26)');
    g.addColorStop(1, 'rgba(66, 96, 108, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 3 + rng() * 9, len);
  }

  // Pale barnacle / algae cluster stipples along tide band
  for (let i = 0; i < 480; i++) {
    const x = rng() * w;
    const y = h * (0.34 + rng() * 0.58);
    if (rng() > 0.45) {
      ctx.fillStyle = `rgba(222, 232, 224, ${0.28 + rng() * 0.4})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.5 + rng() * 3.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(62, 128, 110, ${0.32 + rng() * 0.35})`;
      ctx.beginPath();
      ctx.ellipse(x, y, 3 + rng() * 8, 2 + rng() * 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvas;
}

function drawHazardCurb(w = 512, h = 128) {
  const { canvas, ctx } = makeCanvas(w, h);
  const rng = createRng(603);
  ctx.fillStyle = '#efc139';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#2c3840';
  const stripe = 64;
  for (let x = -h; x < w + h; x += stripe * 2) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + stripe, h);
    ctx.lineTo(x + stripe + h * 0.9, 0);
    ctx.lineTo(x + h * 0.9, 0);
    ctx.closePath();
    ctx.fill();
  }
  // Weathered rain scuffs and concrete chip marks
  for (let i = 0; i < 320; i++) {
    const x = rng() * w, y = rng() * h;
    ctx.fillStyle = rng() > 0.5 ? `rgba(218, 226, 224, ${0.14 + rng() * 0.35})` : `rgba(80, 96, 104, ${0.12 + rng() * 0.25})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 2 + rng() * 14, 1 + rng() * 6, rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function drawCorrugated(w = 256, h = 256, base = '#d2e0df', rib = '#a8bec2', rustAmt = 0.3) {
  const { canvas, ctx } = makeCanvas(w, h);
  const rng = createRng(704 + base.charCodeAt(1));
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  const ribs = 16;
  const rw = w / ribs;
  for (let i = 0; i < ribs; i++) {
    const g = ctx.createLinearGradient(i * rw, 0, (i + 1) * rw, 0);
    g.addColorStop(0, rib);
    g.addColorStop(0.28, 'rgba(255,255,255,0.28)');
    g.addColorStop(0.65, base);
    g.addColorStop(1, rib);
    ctx.fillStyle = g;
    ctx.fillRect(i * rw, 0, rw, h);
  }
  // Bottom weathering / subtle rust streaks
  const rustCount = Math.floor(40 * rustAmt);
  for (let i = 0; i < rustCount; i++) {
    const x = rng() * w;
    const y = h * (0.45 + rng() * 0.52);
    const g = ctx.createRadialGradient(x, y, 2, x, y, 14 + rng() * 24);
    g.addColorStop(0, 'rgba(176, 108, 72, 0.34)');
    g.addColorStop(1, 'rgba(176, 108, 72, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 40, y - 40, 80, 80);
  }
  return canvas;
}

function drawRollerShutter(w = 256, h = 256) {
  const { canvas, ctx } = makeCanvas(w, h);
  const rng = createRng(711);
  ctx.fillStyle = '#c5d4d6';
  ctx.fillRect(0, 0, w, h);
  const slats = 18;
  const sh = h / slats;
  for (let i = 0; i < slats; i++) {
    const y = i * sh;
    ctx.fillStyle = i % 2 === 0 ? '#cddbdc' : '#b7cacd';
    ctx.fillRect(0, y, w, sh);
    ctx.fillStyle = 'rgba(248,252,252,0.45)';
    ctx.fillRect(0, y + 1, w, 2);
    ctx.fillStyle = 'rgba(54,82,96,0.38)';
    ctx.fillRect(0, y + sh - 2, w, 2);
  }
  // Painted small blue stripe & handle bar
  ctx.fillStyle = '#4e8397';
  ctx.fillRect(0, h - sh * 2.1, w, sh * 0.8);
  ctx.fillStyle = '#465863';
  ctx.fillRect(w * 0.38, h - sh * 1.1, w * 0.24, 5);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = 'rgba(164,102,68,0.16)';
    ctx.fillRect(rng() * w, h * (0.7 + rng() * 0.3), 4 + rng() * 14, 3 + rng() * 12);
  }
  return canvas;
}

function drawRoofTiles(w = 256, h = 256, tint = '#4b6c84', hi = '#7395ad') {
  const { canvas, ctx } = makeCanvas(w, h);
  const rng = createRng(808 + tint.charCodeAt(2));
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, w, h);
  const rows = 8, cols = 8;
  const rh = h / rows, cw = w / cols;
  for (let r = 0; r < rows; r++) {
    const ox = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + ox, y = r * rh;
      const g = ctx.createLinearGradient(x, y, x + cw, y);
      g.addColorStop(0, '#2e4a5e');
      g.addColorStop(0.35, hi);
      g.addColorStop(0.75, tint);
      g.addColorStop(1, '#2a4356');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cw, rh - 2);
      // Curved bottom lip shadow
      ctx.fillStyle = 'rgba(24, 42, 56, 0.45)';
      ctx.beginPath();
      ctx.arc(x + cw * 0.5, y + rh - 2, cw * 0.48, 0, Math.PI);
      ctx.fill();
    }
  }
  // Rain sheen variation
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(218, 240, 246, 0.08)' : 'rgba(34, 58, 72, 0.09)';
    ctx.fillRect(rng() * w, rng() * h, 18 + rng() * 34, 6 + rng() * 14);
  }
  return canvas;
}

function drawWoodPlanks(w = 256, h = 256, base = '#b58d67') {
  const { canvas, ctx } = makeCanvas(w, h);
  const rng = createRng(909);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  const planks = 6;
  const ph = h / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * ph;
    const tone = (rng() - 0.5) * 18;
    ctx.fillStyle = `rgb(${176 + tone},${136 + tone},${98 + tone})`;
    ctx.fillRect(0, y + 1, w, ph - 2);
    for (let g = 0; g < 18; g++) {
      ctx.strokeStyle = `rgba(92, 62, 38, ${0.12 + rng() * 0.14})`;
      ctx.lineWidth = 1 + rng() * 1.5;
      ctx.beginPath();
      const gy = y + rng() * ph;
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(w * 0.3, gy + (rng() - 0.5) * 8, w * 0.7, gy + (rng() - 0.5) * 8, w, gy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(58, 38, 24, 0.52)';
    ctx.fillRect(0, y + ph - 2, w, 2);
  }
  return canvas;
}

function drawSeabed(w = 512, h = 512) {
  const { canvas, ctx } = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm2((x / w) * 8, (y / h) * 8, 4, 29);
      const n2 = fbm2((x / w) * 26, (y / h) * 26, 2, 71);
      const idx = (y * w + x) * 4;
      img.data[idx] = Math.floor(110 + n * 48 + n2 * 24);
      img.data[idx + 1] = Math.floor(148 + n * 44 + n2 * 20);
      img.data[idx + 2] = Math.floor(144 + n * 38 + n2 * 20);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const rng = createRng(991);
  for (let i = 0; i < 650; i++) {
    const x = rng() * w, y = rng() * h;
    const r = 1.5 + rng() * 5.5;
    ctx.fillStyle = rng() > 0.4 ? `rgba(176, 198, 190, ${0.42 + rng() * 0.3})` : `rgba(74, 108, 110, ${0.4 + rng() * 0.3})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.72, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function drawRopeTexture(w = 128, h = 128) {
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = '#cf6d49';
  ctx.fillRect(0, 0, w, h);
  for (let i = -h; i < w + h; i += 14) {
    ctx.strokeStyle = '#9a432a';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.stroke();
    ctx.strokeStyle = '#e7956d';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(i + 4, 0); ctx.lineTo(i + h + 4, h); ctx.stroke();
  }
  return canvas;
}

function drawAuctionBoard(w = 512, h = 320) {
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = '#2c4842';
  ctx.fillRect(0, 0, w, h);
  // Soft chalk smudge wash
  const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, 280);
  g.addColorStop(0, 'rgba(218, 236, 228, 0.14)');
  g.addColorStop(1, 'rgba(24, 42, 38, 0.25)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Wooden frame edge
  ctx.strokeStyle = '#9c7852';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, w - 14, h - 14);

  ctx.fillStyle = '#f2f7f0';
  ctx.font = `bold 34px ${FONT_JP}`;
  ctx.fillText('本日の競り値', 34, 62);
  ctx.fillStyle = '#f4d378';
  ctx.font = `bold 20px ${FONT_JP}`;
  ctx.fillText('6/18 朝競り', 340, 58);

  ctx.strokeStyle = 'rgba(240, 246, 238, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(28, 78); ctx.lineTo(w - 28, 78); ctx.stroke();

  const rows = [
    ['アジ (真鯵)', '¥680 / kg', '#f0f7f2'],
    ['サバ (丸鯖)', '¥520 / kg', '#f0f7f2'],
    ['タイ (真鯛)', '¥1,850 / kg', '#ffe3a3'],
    ['イカ (剣先)', '¥940 / kg', '#f0f7f2'],
    ['カワハギ', '¥1,120 / kg', '#bfeaf0'],
    ['タチウオ', '¥1,380 / kg', '#f0f7f2'],
  ];
  rows.forEach((r, i) => {
    const y = 118 + i * 32;
    ctx.fillStyle = r[2];
    ctx.font = `bold 23px ${FONT_JP}`;
    ctx.fillText(r[0], 36, y);
    ctx.textAlign = 'right';
    ctx.fillText(r[1], w - 36, y);
    ctx.textAlign = 'left';
  });
  return canvas;
}

function drawTimetable(w = 512, h = 384) {
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = '#eef4f1';
  ctx.fillRect(0, 0, w, h);
  // Subtle yellowed fade
  ctx.fillStyle = 'rgba(220, 206, 172, 0.22)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#2d627d';
  ctx.fillRect(0, 0, w, 66);
  ctx.fillStyle = '#f8fbf9';
  ctx.font = `bold 32px ${FONT_JP}`;
  ctx.textAlign = 'center';
  ctx.fillText('潮見港 定期船 時刻表', w * 0.5, 44);
  ctx.textAlign = 'left';

  const cols = ['行先', '始発', '昼便', '夕便', '最終'];
  const xs = [26, 165, 250, 335, 420];
  ctx.fillStyle = '#dce8ec';
  ctx.fillRect(16, 78, w - 32, 38);
  ctx.fillStyle = '#254254';
  ctx.font = `bold 20px ${FONT_JP}`;
  cols.forEach((c, i) => ctx.fillText(c, xs[i], 104));

  const lines = [
    ['蒼島', '06:40', '11:20', '15:30', '18:10'],
    ['岬町', '07:15', '12:05', '16:15', '18:50'],
    ['白浜', '08:00', '13:10', '17:00', '19:20'],
    ['灯台沖', '09:30', '14:00', '16:45', '—'],
  ];
  lines.forEach((row, r) => {
    const y = 152 + r * 48;
    ctx.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.65)' : 'rgba(202,222,228,0.35)';
    ctx.fillRect(16, y - 30, w - 32, 46);
    ctx.fillStyle = '#263e4d';
    ctx.font = `bold 21px ${FONT_JP}`;
    row.forEach((cell, i) => ctx.fillText(cell, xs[i], y));
  });
  ctx.fillStyle = '#b4533c';
  ctx.font = `18px ${FONT_JP}`;
  ctx.fillText('※ 雨天・強風時は欠航する場合があります。', 26, 356);
  ctx.strokeStyle = '#6c8d9e';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);
  return canvas;
}

function drawHarborSign(w = 384, h = 512) {
  const { canvas, ctx } = makeCanvas(w, h);
  const rng = createRng(1203);
  ctx.fillStyle = '#f2f6f4';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#33627a';
  ctx.lineWidth = 14;
  ctx.strokeRect(12, 12, w - 24, h - 24);

  // Header band
  ctx.fillStyle = '#2e6780';
  ctx.fillRect(18, 18, w - 36, 98);
  ctx.fillStyle = '#f7fbfa';
  ctx.textAlign = 'center';
  ctx.font = `bold 44px ${FONT_JP}`;
  ctx.fillText('潮見漁港', w / 2, 74);
  ctx.font = `18px ${FONT_JP}`;
  ctx.fillText('SHIOMI FISHING PORT', w / 2, 102);

  // Warning band
  ctx.fillStyle = '#e7b932';
  ctx.fillRect(42, 148, w - 84, 78);
  ctx.strokeStyle = '#29353c';
  ctx.lineWidth = 4;
  ctx.strokeRect(42, 148, w - 84, 78);
  ctx.fillStyle = '#222d34';
  ctx.font = `bold 44px ${FONT_SC}`;
  ctx.fillText('注意落水', w / 2, 204);

  ctx.fillStyle = '#c44c3c';
  ctx.font = `bold 28px ${FONT_SC}`;
  ctx.fillText('岸壁湿滑・小心脚步', w / 2, 286);

  ctx.fillStyle = '#2d4b5e';
  ctx.font = `22px ${FONT_JP}`;
  ctx.fillText('関係者以外立入注意', w / 2, 344);
  ctx.fillText('係留船舶付近 徐行', w / 2, 386);

  // Little wave icon
  ctx.strokeStyle = '#3e8a9c';
  ctx.lineWidth = 6;
  for (let row = 0; row < 2; row++) {
    ctx.beginPath();
    const y = 432 + row * 24;
    for (let x = 72; x <= w - 72; x += 24) {
      ctx.quadraticCurveTo(x + 12, y - 10, x + 24, y);
    }
    ctx.stroke();
  }
  // Rust spots around bolts
  const bolts = [[34, 34], [w - 34, 34], [34, h - 34], [w - 34, h - 34]];
  bolts.forEach(([bx, by]) => {
    const g = ctx.createRadialGradient(bx, by, 2, bx, by, 28);
    g.addColorStop(0, 'rgba(156, 84, 48, 0.72)');
    g.addColorStop(1, 'rgba(156, 84, 48, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(bx - 30, by - 30, 60, 60);
    ctx.fillStyle = '#475966';
    ctx.beginPath(); ctx.arc(bx, by, 6, 0, Math.PI * 2); ctx.fill();
  });
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = 'rgba(170, 128, 96, 0.12)';
    ctx.fillRect(rng() * w, rng() * h, 4 + rng() * 14, 2 + rng() * 8);
  }
  return canvas;
}

function drawVendingMachine(w = 256, h = 512) {
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = '#dfeef0';
  ctx.fillRect(0, 0, w, h);
  // Top glowing panel
  ctx.fillStyle = '#388ea6';
  ctx.fillRect(10, 12, w - 20, 66);
  ctx.fillStyle = '#f8fdfc';
  ctx.textAlign = 'center';
  ctx.font = `bold 32px ${FONT_JP}`;
  ctx.fillText('SEA DRINK', w / 2, 54);
  ctx.textAlign = 'left';

  // Display showcase window (warmly lit inside!)
  const gx = 18, gy = 92, gw = w - 36, gh = 220;
  ctx.fillStyle = '#f6fbf9';
  ctx.fillRect(gx, gy, gw, gh);
  ctx.strokeStyle = '#6c95a3';
  ctx.lineWidth = 4;
  ctx.strokeRect(gx, gy, gw, gh);

  const colors = ['#4bb2c9', '#ef9349', '#6ab57e', '#e8675c', '#f4d168', '#5c84c9', '#8ed4dc', '#d48ab5'];
  for (let row = 0; row < 3; row++) {
    const sy = gy + 16 + row * 68;
    // shelf bar
    ctx.fillStyle = '#b4c9ce';
    ctx.fillRect(gx + 6, sy + 44, gw - 12, 8);
    for (let col = 0; col < 5; col++) {
      const cx = gx + 14 + col * 39;
      ctx.fillStyle = colors[(row * 5 + col) % colors.length];
      ctx.fillRect(cx, sy + 6, 26, 38);
      ctx.fillStyle = 'rgba(255,255,255,0.48)';
      ctx.fillRect(cx + 4, sy + 10, 6, 30);
      // glowing price button
      ctx.fillStyle = row === 2 ? '#e67856' : '#58a8c7';
      ctx.fillRect(cx + 2, sy + 53, 22, 9);
    }
  }

  // Coin slot / LCD panel
  ctx.fillStyle = '#657d8a';
  ctx.fillRect(w - 72, 326, 52, 72);
  ctx.fillStyle = '#bfeef5';
  ctx.fillRect(w - 64, 336, 36, 18);
  ctx.fillStyle = '#e7edf0';
  ctx.fillRect(w - 64, 364, 16, 24);

  // Lower logo band
  ctx.fillStyle = '#3a8499';
  ctx.fillRect(18, 328, 134, 70);
  ctx.fillStyle = '#e9f6f8';
  ctx.font = `bold 20px ${FONT_JP}`;
  ctx.fillText('つめたい〜', 32, 370);

  // Pickup flap
  ctx.fillStyle = '#344c59';
  ctx.fillRect(24, 420, w - 48, 66);
  ctx.fillStyle = '#506a78';
  ctx.fillRect(30, 426, w - 60, 26);
  return canvas;
}

function drawRadarScreen(w = 256, h = 256) {
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = '#0d2b30';
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2, r = w * 0.42;
  ctx.strokeStyle = 'rgba(110, 240, 200, 0.42)';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath(); ctx.arc(cx, cy, (r * i) / 4, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
  ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
  ctx.stroke();

  // Sweep cone
  const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
  g.addColorStop(0, 'rgba(120, 255, 206, 0.65)');
  g.addColorStop(1, 'rgba(70, 230, 175, 0.14)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r, -0.9, -0.2);
  ctx.closePath();
  ctx.fill();

  // Echo blips
  ctx.fillStyle = '#c4ff6e';
  [[cx + 38, cy - 42, 7], [cx - 56, cy - 22, 5], [cx + 22, cy + 54, 6]].forEach(([bx, by, br]) => {
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
  });
  ctx.fillStyle = '#9ef8de';
  ctx.font = `bold 18px monospace`;
  ctx.fillText('1.2nm', 14, 24);
  ctx.fillText('HDG 048', 152, 24);
  ctx.fillText('DEPTH 4.8m', 14, h - 14);
  return canvas;
}

function drawFishFinder(w = 256, h = 192) {
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = '#0e2845';
  ctx.fillRect(0, 0, w, h);
  // Seabed sonar contour
  const g = ctx.createLinearGradient(0, 90, 0, h);
  g.addColorStop(0, '#f2cc4b');
  g.addColorStop(0.35, '#e8683a');
  g.addColorStop(1, '#7e2a20');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 12) {
    const y = 118 + Math.sin(x * 0.045) * 14 + Math.cos(x * 0.11) * 6;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  // Fish school arches
  ctx.strokeStyle = '#6cf6ff';
  ctx.lineWidth = 4;
  [[60, 74], [92, 68], [138, 82], [176, 62], [202, 76]].forEach(([x, y]) => {
    ctx.beginPath(); ctx.arc(x, y, 10, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  });
  ctx.fillStyle = '#f2fbff';
  ctx.font = `bold 24px monospace`;
  ctx.fillText('6.2m', 12, 30);
  ctx.fillStyle = '#8ef0c0';
  ctx.font = `16px monospace`;
  ctx.fillText('18.4°C', 178, 28);
  return canvas;
}

function drawNauticalChart(w = 320, h = 240) {
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = '#efe8d4';
  ctx.fillRect(0, 0, w, h);
  // Sea tint & contour
  ctx.fillStyle = '#cfe6e8';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(w, 0); ctx.lineTo(w, h * 0.65);
  ctx.quadraticCurveTo(w * 0.5, h * 0.35, 0, h * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#4e8094';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, h * 0.72); ctx.quadraticCurveTo(w * 0.5, h * 0.35, w, h * 0.65); ctx.stroke();

  // Lat/lon grid + compass rose
  ctx.strokeStyle = 'rgba(72, 102, 114, 0.25)';
  ctx.lineWidth = 1;
  for (let x = 40; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 40; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

  ctx.strokeStyle = '#c45b42';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(248, 70, 26, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#2c4857';
  ctx.font = `bold 20px ${FONT_JP}`;
  ctx.fillText('潮見表', 18, 222);
  ctx.font = `14px monospace`;
  ctx.fillText('HW 10:42  LW 16:58', 112, 222);
  return canvas;
}

function drawAmuletAndPhoto(w = 256, h = 160) {
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = '#eef4f1';
  ctx.fillRect(0, 0, w, h);
  // Left: Red/gold Omamori amulet
  ctx.fillStyle = '#d84e43';
  ctx.fillRect(14, 14, 88, 132);
  ctx.strokeStyle = '#f4d36e';
  ctx.lineWidth = 5;
  ctx.strokeRect(20, 20, 76, 120);
  ctx.fillStyle = '#fff5df';
  ctx.font = `bold 24px ${FONT_SERIF_JP}`;
  ctx.textAlign = 'center';
  ['海', '上', '安', '全'].forEach((ch, i) => ctx.fillText(ch, 58, 52 + i * 24));
  // Right: Polaroid catch photo
  ctx.fillStyle = '#fcfcf8';
  ctx.fillRect(122, 16, 118, 128);
  ctx.fillStyle = '#73bac8';
  ctx.fillRect(130, 24, 102, 86);
  // Stylized silver fish in photo
  ctx.fillStyle = '#eef5f7';
  ctx.beginPath(); ctx.ellipse(180, 68, 30, 11, -0.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#48798e';
  ctx.beginPath(); ctx.moveTo(150, 72); ctx.lineTo(138, 60); ctx.lineTo(138, 82); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#334d5c';
  ctx.font = `12px ${FONT_JP}`;
  ctx.fillText('真鯛 52cm!', 180, 128);
  return canvas;
}

function drawHullDecal(text, accent = '#3a6f8a') {
  const { canvas, ctx } = makeCanvas(512, 128);
  ctx.fillStyle = '#f5f8f6';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 88, 512, 22);
  ctx.fillStyle = '#243c4c';
  ctx.font = `bold 50px ${FONT_JP}`;
  ctx.textAlign = 'center';
  ctx.fillText(text, 256, 68);
  // Subtle rust streak near bottom
  const rng = createRng(text.length * 73 + 5);
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = 'rgba(176, 98, 62, 0.22)';
    ctx.fillRect(rng() * 512, 92 + rng() * 34, 8 + rng() * 24, 16);
  }
  return canvas;
}

function drawBuoyTexture(label = '01') {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#ef7b4b';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#f5f7f3';
  ctx.fillRect(0, 84, 256, 88);
  ctx.fillStyle = '#2b404e';
  ctx.font = `bold 64px monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(label, 128, 150);
  // Salt scuffs
  const rng = createRng(parseInt(label, 10) * 31 + 9);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = 'rgba(220, 232, 228, 0.22)';
    ctx.fillRect(rng() * 256, rng() * 256, 6 + rng() * 18, 3 + rng() * 10);
  }
  return canvas;
}

function drawClockFace(w = 256, h = 256) {
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = '#f7f8f3';
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2, r = w * 0.44;
  ctx.strokeStyle = '#334d5d';
  ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.lineWidth = i % 3 === 0 ? 7 : 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * (r * 0.78), cy - Math.cos(a) * (r * 0.78));
    ctx.lineTo(cx + Math.sin(a) * (r * 0.92), cy - Math.cos(a) * (r * 0.92));
    ctx.stroke();
  }
  // 15:40 after-school afternoon
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#253946';
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 52, cy + 16); ctx.stroke();
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - 64, cy + 36); ctx.stroke();
  ctx.fillStyle = '#c85846';
  ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.fill();
  return canvas;
}

function drawScaleDial(w = 256, h = 256) {
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = '#f7f8f3';
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2, r = w * 0.44;
  ctx.strokeStyle = '#385464';
  ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    ctx.lineWidth = i % 5 === 0 ? 6 : 2.5;
    ctx.strokeStyle = i % 5 === 0 ? '#c45040' : '#385464';
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * (r * 0.74), cy - Math.cos(a) * (r * 0.74));
    ctx.lineTo(cx + Math.sin(a) * (r * 0.90), cy - Math.cos(a) * (r * 0.90));
    ctx.stroke();
  }
  ctx.fillStyle = '#2d4554';
  ctx.font = `bold 24px monospace`;
  ctx.textAlign = 'center';
  ctx.fillText('kg', cx, cy + 54);
  ctx.strokeStyle = '#c84a3b';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 46, cy - 38); ctx.stroke();
  ctx.fillStyle = '#2c3d47';
  ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.fill();
  return canvas;
}

function drawFishingNet(w = 256, h = 256) {
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(54, 108, 104, 0.92)';
  ctx.lineWidth = 4;
  const step = 22;
  for (let i = -h; i < w + h; i += step) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i + h, 0); ctx.lineTo(i, h); ctx.stroke();
  }
  // Darker top rope binding & bottom lead edge
  ctx.fillStyle = 'rgba(42, 86, 86, 0.95)';
  ctx.fillRect(0, 0, w, 10);
  ctx.fillRect(0, h - 10, w, 10);
  return canvas;
}

export function createTextureBank(gl) {
  const whiteCanvas = makeCanvas(4, 4);
  whiteCanvas.ctx.fillStyle = '#ffffff';
  whiteCanvas.ctx.fillRect(0, 0, 4, 4);

  return {
    white: uploadTexture(gl, whiteCanvas.canvas, { repeat: true, mipmap: false }),
    concrete: uploadTexture(gl, drawWetConcrete(), { repeat: true }),
    seawall: uploadTexture(gl, drawSeawall(), { repeat: true }),
    hazard: uploadTexture(gl, drawHazardCurb(), { repeat: true }),
    corrugatedSage: uploadTexture(gl, drawCorrugated(256, 256, '#d4e1df', '#adc2c4', 0.35), { repeat: true }),
    corrugatedCream: uploadTexture(gl, drawCorrugated(256, 256, '#eae6d9', '#c9c5b8', 0.15), { repeat: true }),
    shutter: uploadTexture(gl, drawRollerShutter(), { repeat: false }),
    roofBlue: uploadTexture(gl, drawRoofTiles(256, 256, '#4b6c84', '#7294ac'), { repeat: true }),
    roofTerracotta: uploadTexture(gl, drawRoofTiles(256, 256, '#9c5a4a', '#be7c6a'), { repeat: true }),
    roofSlate: uploadTexture(gl, drawRoofTiles(256, 256, '#50646e', '#788e99'), { repeat: true }),
    wood: uploadTexture(gl, drawWoodPlanks(), { repeat: true }),
    seabed: uploadTexture(gl, drawSeabed(), { repeat: true }),
    rope: uploadTexture(gl, drawRopeTexture(), { repeat: true }),
    auction: uploadTexture(gl, drawAuctionBoard(), { repeat: false }),
    timetable: uploadTexture(gl, drawTimetable(), { repeat: false }),
    sign: uploadTexture(gl, drawHarborSign(), { repeat: false }),
    vending: uploadTexture(gl, drawVendingMachine(), { repeat: false }),
    radar: uploadTexture(gl, drawRadarScreen(), { repeat: false }),
    fishFinder: uploadTexture(gl, drawFishFinder(), { repeat: false }),
    chart: uploadTexture(gl, drawNauticalChart(), { repeat: false }),
    amulet: uploadTexture(gl, drawAmuletAndPhoto(), { repeat: false }),
    clock: uploadTexture(gl, drawClockFace(), { repeat: false }),
    scaleDial: uploadTexture(gl, drawScaleDial(), { repeat: false }),
    fishingNet: uploadTexture(gl, drawFishingNet(), { repeat: true }),
    hull0: uploadTexture(gl, drawHullDecal('海音丸', '#347490'), { repeat: false }),
    hull1: uploadTexture(gl, drawHullDecal('潮風-302', '#d46b48'), { repeat: false }),
    hull2: uploadTexture(gl, drawHullDecal('さざ波', '#3f8488'), { repeat: false }),
    hull3: uploadTexture(gl, drawHullDecal('みなと-18', '#527898'), { repeat: false }),
    buoy1: uploadTexture(gl, drawBuoyTexture('01'), { repeat: false }),
    buoy2: uploadTexture(gl, drawBuoyTexture('02'), { repeat: false }),
    buoy3: uploadTexture(gl, drawBuoyTexture('03'), { repeat: false }),
  };
}
