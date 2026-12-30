import * as THREE from 'three';
import { mulberry32 } from '../scene/constants.js';

const JP_FONT = '"Noto Sans CJK JP", "IPAPGothic", "Noto Sans CJK SC", sans-serif';
const JP_SERIF = '"Noto Serif CJK JP", "Noto Serif CJK SC", serif';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(canvas, { repeatX = 1, repeatY = 1, srgb = true, wrap = THREE.RepeatWrapping } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createWetConcreteTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const rng = mulberry32(101);

  ctx.fillStyle = '#dde5e8';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle watercolor damp patches and salt stains
  for (let i = 0; i < 65; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 18 + rng() * 68;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const dark = rng() > 0.45;
    g.addColorStop(0, dark ? 'rgba(136, 158, 168, 0.24)' : 'rgba(244, 249, 250, 0.24)');
    g.addColorStop(1, 'rgba(200, 214, 220, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Concrete slab expansion joints
  ctx.strokeStyle = 'rgba(92, 114, 124, 0.34)';
  ctx.lineWidth = 2;
  for (let p = 128; p < 512; p += 128) {
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
  }

  // Fine mineral grain speckles
  for (let i = 0; i < 1600; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const v = 160 + Math.floor(rng() * 75);
    ctx.fillStyle = `rgba(${v}, ${v + 6}, ${v + 10}, 0.22)`;
    ctx.fillRect(x, y, 2, 2);
  }

  return finalizeTexture(c, { repeatX: 4, repeatY: 4 });
}

export function createSeawallBlockTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const rng = mulberry32(202);

  // Base vertical concrete gradient: sun-bleached top -> damp -> deep teal tidal waterline
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#d5dfe2');
  grad.addColorStop(0.32, '#bbc9ce');
  grad.addColorStop(0.46, '#87a1a8');
  grad.addColorStop(0.58, '#4e737b');
  grad.addColorStop(0.74, '#3e626a');
  grad.addColorStop(1.0, '#2e4e57');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Multi-course concrete masonry blocks
  const rows = 6;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const cols = 4;
    const colW = 512 / cols;
    const offset = (r % 2) * (colW * 0.5);

    for (let col = -1; col <= cols; col++) {
      const x = col * colW + offset;
      const shade = (rng() - 0.5) * 20;
      ctx.fillStyle = shade > 0 ? `rgba(255,255,255,${shade / 240})` : `rgba(40,65,75,${-shade / 180})`;
      ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
    }

    // Crisp mortar joint
    ctx.strokeStyle = 'rgba(42, 68, 78, 0.58)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();

    for (let col = 0; col <= cols; col++) {
      const x = ((col * colW + offset) % 512 + 512) % 512;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + rowH);
      ctx.stroke();
    }
  }

  // Wavy tidal scum & algae streaks around mid-low band
  for (let i = 0; i < 45; i++) {
    const x = rng() * 512;
    const y = 215 + rng() * 145;
    const w = 16 + rng() * 44;
    const h = 8 + rng() * 26;
    ctx.fillStyle = rng() > 0.35 ? 'rgba(54, 102, 86, 0.25)' : 'rgba(220, 232, 230, 0.14)';
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Vertical rain-drip stains from quay edge
  for (let i = 0; i < 28; i++) {
    const x = rng() * 512;
    const len = 60 + rng() * 180;
    const g = ctx.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, 'rgba(65, 92, 102, 0.28)');
    g.addColorStop(1, 'rgba(65, 92, 102, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 3 + rng() * 5, len);
  }

  return finalizeTexture(c, { repeatX: 3, repeatY: 1, wrap: THREE.RepeatWrapping });
}

export function createCutawayStrataTexture() {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');
  const rng = mulberry32(250);

  // Top concrete slab crust
  ctx.fillStyle = '#c5d1d5';
  ctx.fillRect(0, 0, 512, 42);
  ctx.fillStyle = '#8fa3aa';
  ctx.fillRect(0, 42, 512, 6);

  // Compacted sub-base & coastal earth strata
  const grad = ctx.createLinearGradient(0, 48, 0, 256);
  grad.addColorStop(0.0, '#9ba39e');
  grad.addColorStop(0.35, '#858b84');
  grad.addColorStop(0.75, '#6a7272');
  grad.addColorStop(1.0, '#515b5e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 48, 512, 208);

  for (let i = 0; i < 420; i++) {
    const x = rng() * 512;
    const y = 52 + rng() * 198;
    const r = 1.5 + rng() * 5.5;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(205, 212, 206, 0.22)' : 'rgba(42, 56, 62, 0.24)';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.4, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(c, { repeatX: 3, repeatY: 1, wrap: THREE.RepeatWrapping });
}

export function createHazardStripeTexture() {
  const c = makeCanvas(512, 128);
  const ctx = c.getContext('2d');
  const rng = mulberry32(303);

  ctx.fillStyle = '#efc544';
  ctx.fillRect(0, 0, 512, 128);

  ctx.fillStyle = '#253137';
  const step = 64;
  for (let x = -128; x < 640; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x + 96, 128);
    ctx.lineTo(x + 64, 128);
    ctx.closePath();
    ctx.fill();
  }

  // Paint wear & concrete chips showing underneath
  for (let i = 0; i < 95; i++) {
    const x = rng() * 512;
    const y = rng() * 128;
    const r = 2 + rng() * 11;
    ctx.fillStyle = rng() > 0.35 ? 'rgba(204, 214, 218, 0.52)' : 'rgba(130, 146, 152, 0.42)';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.55, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(c, { repeatX: 4, repeatY: 1 });
}

export function createSeabedTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const rng = mulberry32(404);

  ctx.fillStyle = '#7e9b9b';
  ctx.fillRect(0, 0, 512, 512);

  // Sand ripple bands
  for (let y = 0; y < 512; y += 14) {
    ctx.fillStyle = (y / 14) % 2 === 0 ? 'rgba(154, 184, 178, 0.18)' : 'rgba(84, 118, 120, 0.18)';
    ctx.fillRect(0, y, 512, 7);
  }

  // Seabed gravel & pebbles
  const colors = ['#9eb3b0', '#698386', '#b7c4bd', '#556c70', '#8fa39b'];
  for (let i = 0; i < 1400; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const rx = 2 + rng() * 6;
    const ry = 1.5 + rng() * 4.5;
    ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(c, { repeatX: 3, repeatY: 3 });
}

export function createCorrugatedTexture(baseHex = '#d5dfe1', stripeHex = '#c2ced2') {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const rng = mulberry32(505);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = stripeHex;
    ctx.fillRect(x, 0, 7, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(x + 7, 0, 3, 256);
  }

  // Subtle coastal rust weathering near bottom
  const rust = ctx.createLinearGradient(0, 170, 0, 256);
  rust.addColorStop(0, 'rgba(164, 96, 66, 0)');
  rust.addColorStop(1, 'rgba(164, 96, 66, 0.36)');
  ctx.fillStyle = rust;
  ctx.fillRect(0, 170, 256, 86);

  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = 'rgba(155, 86, 56, 0.22)';
    ctx.beginPath();
    ctx.arc(rng() * 256, 180 + rng() * 76, 2 + rng() * 8, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(c, { repeatX: 2, repeatY: 1 });
}

export function createRoofTileTexture(tileHex = '#4b6b7a') {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = tileHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 24) {
    ctx.strokeStyle = 'rgba(30, 50, 62, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(0, y + 2, 256, 6);
  }
  for (let x = 0; x < 256; x += 24) {
    ctx.strokeStyle = 'rgba(28, 45, 55, 0.38)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  return finalizeTexture(c, { repeatX: 2, repeatY: 2 });
}

export function createWoodPlankTexture(base = '#b88f64', grain = '#946b45') {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const rng = mulberry32(606);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, 256, 32);
    ctx.strokeStyle = 'rgba(72, 48, 28, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  ctx.strokeStyle = grain;
  ctx.globalAlpha = 0.25;
  for (let i = 0; i < 60; i++) {
    const y = rng() * 256;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + (rng() - 0.5) * 6, 170, y + (rng() - 0.5) * 6, 256, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return finalizeTexture(c, { repeatX: 1, repeatY: 1 });
}

export function createBoatHullTexture(regCode, boatName, stripeColor = '#3a6c88') {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');
  const rng = mulberry32(regCode.charCodeAt(0) * 13 + boatName.length * 37);

  // Clean anime white hull with subtle blue/red waterline stripe and light rust stains
  ctx.fillStyle = '#f3f7f8';
  ctx.fillRect(0, 0, 512, 256);

  // Gunwale blue trim band
  ctx.fillStyle = stripeColor;
  ctx.fillRect(0, 12, 512, 18);

  // Red/terracotta antifouling bottom band
  ctx.fillStyle = '#b95c48';
  ctx.fillRect(0, 194, 512, 62);
  ctx.fillStyle = '#2d4a5a';
  ctx.fillRect(0, 190, 512, 5);

  // Subtle rust streaks from scuppers & bolts
  for (let i = 0; i < 22; i++) {
    const x = 36 + rng() * 440;
    const y = 30 + rng() * 140;
    const len = 18 + rng() * 48;
    const g = ctx.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, 'rgba(176, 94, 58, 0.48)');
    g.addColorStop(1, 'rgba(176, 94, 58, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 3 + rng() * 4, len);
  }

  // Boat registration number & Japanese boat name
  ctx.fillStyle = '#243c4a';
  ctx.font = `700 28px ${JP_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(regCode, 44, 88);

  ctx.font = `700 34px ${JP_SERIF}`;
  ctx.fillText(boatName, 265, 92);

  return finalizeTexture(c, { repeatX: 1, repeatY: 1, wrap: THREE.ClampToEdgeWrapping });
}

export function createPortSignTexture() {
  const c = makeCanvas(512, 384);
  const ctx = c.getContext('2d');
  const rng = mulberry32(707);

  // Faded cream enamel signboard with teal border
  ctx.fillStyle = '#ecf0e8';
  ctx.fillRect(0, 0, 512, 384);

  ctx.strokeStyle = '#3c7182';
  ctx.lineWidth = 14;
  ctx.strokeRect(16, 16, 480, 352);

  // Header bar
  ctx.fillStyle = '#3c7182';
  ctx.fillRect(22, 22, 468, 86);

  ctx.fillStyle = '#f6faf9';
  ctx.font = `700 44px ${JP_SERIF}`;
  ctx.textAlign = 'center';
  ctx.fillText('汐見漁港', 256, 80);

  // Warning highlight box
  ctx.fillStyle = '#df6848';
  ctx.fillRect(58, 134, 396, 88);
  ctx.fillStyle = '#fffdf7';
  ctx.font = `900 50px ${JP_FONT}`;
  ctx.fillText('注意落水', 256, 195);

  // Sub-text
  ctx.fillStyle = '#2f4b57';
  ctx.font = `700 24px ${JP_FONT}`;
  ctx.fillText('岸壁付近・足元注意', 256, 272);
  ctx.font = `500 20px ${JP_FONT}`;
  ctx.fillText('汐見町漁業協同組合', 256, 322);

  // Weathering rust spots around corners & bolts
  const corners = [[34, 34], [478, 34], [34, 350], [478, 350]];
  for (const [cx, cy] of corners) {
    ctx.fillStyle = '#7e4a35';
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 45; i++) {
    ctx.fillStyle = rng() > 0.4 ? 'rgba(164, 100, 68, 0.18)' : 'rgba(232, 238, 232, 0.28)';
    ctx.beginPath();
    ctx.arc(rng() * 512, rng() * 384, 3 + rng() * 14, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(c, { wrap: THREE.ClampToEdgeWrapping });
}

export function createBlackboardTexture() {
  const c = makeCanvas(512, 320);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#244038';
  ctx.fillRect(0, 0, 512, 320);

  // Chalk smudges
  ctx.fillStyle = 'rgba(235, 245, 240, 0.06)';
  ctx.fillRect(24, 24, 464, 272);

  ctx.fillStyle = '#f3f7f2';
  ctx.font = `700 32px ${JP_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('本日のセリ相場', 256, 56);

  ctx.strokeStyle = 'rgba(240, 248, 242, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(42, 74);
  ctx.lineTo(470, 74);
  ctx.stroke();

  const rows = [
    ['真鯛 (マダイ)', '¥1,850 / kg'],
    ['真鯵 (マアジ)', '¥680 / kg'],
    ['剣先烏賊', '¥1,200 / kg'],
    ['ハマチ・鰤', '¥2,300 / kg'],
  ];

  ctx.textAlign = 'left';
  ctx.font = `500 25px ${JP_FONT}`;
  rows.forEach(([fish, price], idx) => {
    const y = 122 + idx * 46;
    ctx.fillStyle = '#eaf2eb';
    ctx.fillText(fish, 52, y);
    ctx.fillStyle = '#ffe59c';
    ctx.textAlign = 'right';
    ctx.fillText(price, 456, y);
    ctx.textAlign = 'left';
  });

  return finalizeTexture(c, { wrap: THREE.ClampToEdgeWrapping });
}

export function createTimetableTexture() {
  const c = makeCanvas(512, 384);
  const ctx = c.getContext('2d');

  // Faded paper poster
  ctx.fillStyle = '#ebe6d3';
  ctx.fillRect(0, 0, 512, 384);

  ctx.fillStyle = '#3f6d7d';
  ctx.fillRect(20, 20, 472, 62);
  ctx.fillStyle = '#f7f8f2';
  ctx.font = `700 30px ${JP_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('汐見港 定期連絡船 時刻表', 256, 62);

  // Table rows
  const times = [
    ['06:40', '本島港 行', '第一便'],
    ['09:15', '本島港 行', '通常便'],
    ['12:30', '本島港 行', '通常便'],
    ['15:45', '本島港 行', '放課後便'],
    ['18:10', '本島港 行', '最終便'],
  ];

  ctx.strokeStyle = 'rgba(60, 88, 96, 0.35)';
  ctx.lineWidth = 2;
  ctx.font = `600 24px ${JP_FONT}`;
  times.forEach(([tm, dest, note], i) => {
    const y = 128 + i * 48;
    ctx.strokeRect(32, y - 30, 448, 42);
    ctx.fillStyle = '#2c4149';
    ctx.textAlign = 'left';
    ctx.fillText(tm, 52, y);
    ctx.fillText(dest, 175, y);
    ctx.fillStyle = '#8b5742';
    ctx.textAlign = 'right';
    ctx.fillText(note, 460, y);
  });

  // Sun-faded yellowing corner
  const g = ctx.createRadialGradient(480, 360, 10, 480, 360, 180);
  g.addColorStop(0, 'rgba(186, 158, 102, 0.28)');
  g.addColorStop(1, 'rgba(186, 158, 102, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 384);

  return finalizeTexture(c, { wrap: THREE.ClampToEdgeWrapping });
}

export function createClockFaceTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f4f1e6';
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#384c54';
  ctx.lineWidth = 10;
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const x1 = 128 + Math.sin(ang) * 92;
    const y1 = 128 - Math.cos(ang) * 92;
    const x2 = 128 + Math.sin(ang) * 106;
    const y2 = 128 - Math.cos(ang) * 106;
    ctx.strokeStyle = '#2d4149';
    ctx.lineWidth = i % 3 === 0 ? 6 : 3;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Afternoon 16:25 hands ("after school" atmosphere)
  ctx.strokeStyle = '#23353d';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 + Math.sin(2.3) * 58, 128 - Math.cos(2.3) * 58);
  ctx.stroke();

  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 + Math.sin(2.6) * 86, 128 - Math.cos(2.6) * 86);
  ctx.stroke();

  return finalizeTexture(c, { wrap: THREE.ClampToEdgeWrapping });
}

export function createVendingDisplayTexture() {
  const c = makeCanvas(256, 384);
  const ctx = c.getContext('2d');

  // Glowing cool blue-white lightbox background
  ctx.fillStyle = '#e8f7fa';
  ctx.fillRect(0, 0, 256, 384);

  // Header
  ctx.fillStyle = '#2e7d9b';
  ctx.fillRect(10, 10, 236, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 22px ${JP_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('つめたいお飲物', 128, 41);

  // 3 rows of colorful anime drink cans/bottles
  const colors = ['#48a4c8', '#7ac478', '#e6884a', '#e8c448', '#4d72b8', '#d95b5b'];
  for (let row = 0; row < 3; row++) {
    const sy = 76 + row * 94;
    ctx.fillStyle = '#cfe4eb';
    ctx.fillRect(14, sy + 52, 228, 16);
    for (let col = 0; col < 5; col++) {
      const sx = 24 + col * 43;
      const colFill = colors[(row * 5 + col) % colors.length];
      ctx.fillStyle = colFill;
      ctx.fillRect(sx, sy, 28, 48);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(sx + 4, sy + 4, 6, 40);
      // Price tag
      ctx.fillStyle = '#263842';
      ctx.fillRect(sx, sy + 54, 28, 11);
    }
  }

  return finalizeTexture(c, { wrap: THREE.ClampToEdgeWrapping });
}

export function createBuoyNumberTexture(numStr = '01') {
  const c = makeCanvas(256, 128);
  const ctx = c.getContext('2d');
  const rng = mulberry32(parseInt(numStr, 10) * 91);

  ctx.fillStyle = '#e77a42';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#f2ede0';
  ctx.fillRect(0, 40, 256, 48);

  ctx.fillStyle = '#263b47';
  ctx.font = `900 42px ${JP_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(numStr, 128, 79);

  // Salt & paint wear
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = 'rgba(235, 240, 238, 0.25)';
    ctx.beginPath();
    ctx.arc(rng() * 256, rng() * 128, 2 + rng() * 6, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, { wrap: THREE.RepeatWrapping });
}

export function createChartAndTideTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');

  // Nautical chart & tide table clipped on wood board
  ctx.fillStyle = '#f2efe2';
  ctx.fillRect(0, 0, 256, 256);

  // Coastline contours in cyan-blue ink
  ctx.fillStyle = '#d3ecee';
  ctx.fillRect(14, 14, 142, 228);

  ctx.strokeStyle = '#3f7687';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(22, 40);
  ctx.quadraticCurveTo(85, 80, 74, 145);
  ctx.quadraticCurveTo(64, 195, 118, 225);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(63, 118, 135, 0.4)';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(30, 180);
  ctx.lineTo(145, 70);
  ctx.stroke();
  ctx.setLineDash([]);

  // Tide table strip on right side
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(162, 16, 80, 224);
  ctx.strokeStyle = '#385866';
  ctx.strokeRect(162, 16, 80, 224);
  ctx.fillStyle = '#2b4754';
  ctx.font = `700 15px ${JP_FONT}`;
  ctx.fillText('潮汐表', 178, 38);

  // Tide wave curve
  ctx.strokeStyle = '#d86e4c';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let x = 0; x <= 64; x += 4) {
    const y = 115 + Math.sin(x * 0.1) * 28;
    if (x === 0) ctx.moveTo(170 + x, y);
    else ctx.lineTo(170 + x, y);
  }
  ctx.stroke();

  ctx.fillStyle = '#3a5662';
  ctx.font = `500 13px ${JP_FONT}`;
  ctx.fillText('満潮 14:20', 168, 178);
  ctx.fillText('干潮 20:45', 168, 202);

  return finalizeTexture(c, { wrap: THREE.ClampToEdgeWrapping });
}

export function createRadarScreenTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0d262b';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#2f8c7a';
  ctx.lineWidth = 2;
  for (const r of [35, 70, 105]) {
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(128, 16);
  ctx.lineTo(128, 240);
  ctx.moveTo(16, 128);
  ctx.lineTo(240, 128);
  ctx.stroke();

  // Radar sweep wedge
  const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 110);
  g.addColorStop(0, 'rgba(110, 255, 190, 0.72)');
  g.addColorStop(1, 'rgba(65, 220, 165, 0.08)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.arc(128, 128, 110, -0.9, -0.2);
  ctx.closePath();
  ctx.fill();

  // Target blips
  ctx.fillStyle = '#b4ffe0';
  for (const [bx, by] of [[168, 86], [90, 160], [184, 152]]) {
    ctx.beginPath();
    ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(c, { wrap: THREE.ClampToEdgeWrapping });
}

export function createFishfinderTexture() {
  const c = makeCanvas(256, 192);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#102d44';
  ctx.fillRect(0, 0, 256, 192);

  // Seabed profile trace
  ctx.fillStyle = '#d9783e';
  ctx.beginPath();
  ctx.moveTo(0, 192);
  ctx.lineTo(0, 140);
  ctx.quadraticCurveTo(85, 125, 160, 146);
  ctx.quadraticCurveTo(210, 156, 256, 134);
  ctx.lineTo(256, 192);
  ctx.closePath();
  ctx.fill();

  // Fish arches
  ctx.strokeStyle = '#6cf2ff';
  ctx.lineWidth = 4;
  for (const [fx, fy] of [[72, 74], [126, 88], [164, 68], [198, 96]]) {
    ctx.beginPath();
    ctx.arc(fx, fy, 12, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }

  ctx.fillStyle = '#aef7ff';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('18.4m', 12, 26);

  return finalizeTexture(c, { wrap: THREE.ClampToEdgeWrapping });
}

export function createTalismanAndPhotoTexture() {
  const c = makeCanvas(256, 128);
  const ctx = c.getContext('2d');

  // Left half: red/gold omamori talisman; Right half: polaroid catch photo
  ctx.fillStyle = '#d45142';
  ctx.fillRect(8, 10, 92, 108);
  ctx.strokeStyle = '#f6d26e';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 16, 80, 96);
  ctx.fillStyle = '#fff5d4';
  ctx.font = `700 22px ${JP_SERIF}`;
  ctx.textAlign = 'center';
  ctx.fillText('大漁', 54, 54);
  ctx.fillText('祈願', 54, 86);

  // Polaroid photo
  ctx.fillStyle = '#f7f5ee';
  ctx.fillRect(128, 12, 118, 104);
  ctx.fillStyle = '#79c2cf';
  ctx.fillRect(136, 20, 102, 70);
  // Stylized red sea bream silhouette in photo
  ctx.fillStyle = '#e87e6c';
  ctx.beginPath();
  ctx.ellipse(187, 56, 28, 14, -0.15, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(c, { wrap: THREE.ClampToEdgeWrapping });
}

export function createScaleDialTexture() {
  const c = makeCanvas(192, 192);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f6f5ee';
  ctx.beginPath();
  ctx.arc(96, 96, 92, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#3b5863';
  ctx.lineWidth = 8;
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.strokeStyle = '#2d454f';
    ctx.lineWidth = i % 3 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(96 + Math.sin(a) * 66, 96 - Math.cos(a) * 66);
    ctx.lineTo(96 + Math.sin(a) * 80, 96 - Math.cos(a) * 80);
    ctx.stroke();
  }

  ctx.strokeStyle = '#dc5b48';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(96, 96);
  ctx.lineTo(138, 52);
  ctx.stroke();

  ctx.fillStyle = '#2d454f';
  ctx.beginPath();
  ctx.arc(96, 96, 8, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(c, { wrap: THREE.ClampToEdgeWrapping });
}
