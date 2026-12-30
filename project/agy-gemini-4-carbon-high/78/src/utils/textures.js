import * as THREE from 'three';
import { mulberry32 } from './math.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(canvas, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures() {
  const rng = mulberry32(7801);

  // 1. Warm Alabaster / White Ashlar Stone + Bump
  const stoneCanvas = makeCanvas(512, 512);
  const sctx = stoneCanvas.getContext('2d');
  sctx.fillStyle = '#efe6d5';
  sctx.fillRect(0, 0, 512, 512);

  const bumpCanvas = makeCanvas(512, 512);
  const bctx = bumpCanvas.getContext('2d');
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = 512 / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const v = Math.floor((rng() - 0.5) * 16);
      const cr = Math.min(255, Math.max(0, 238 + v));
      const cg = Math.min(255, Math.max(0, 229 + v));
      const cb = Math.min(255, Math.max(0, 210 + v - 3));
      sctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      sctx.fillRect(x + 2, y + 2, colW - 3, rowH - 3);

      const bv = Math.floor(132 + (rng() - 0.5) * 28);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x + 2, y + 2, colW - 3, rowH - 3);
    }
  }
  // Fine weathering & moss flecks
  for (let i = 0; i < 2200; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const sz = 1 + rng() * 2.5;
    if (rng() < 0.14) {
      sctx.fillStyle = `rgba(112, 126, 94, ${0.06 + rng() * 0.12})`;
    } else {
      sctx.fillStyle =
        rng() < 0.5
          ? `rgba(255, 250, 240, ${0.08 + rng() * 0.12})`
          : `rgba(155, 140, 118, ${0.07 + rng() * 0.11})`;
    }
    sctx.fillRect(x, y, sz, sz);
  }
  bctx.strokeStyle = '#484848';
  bctx.lineWidth = 2;
  for (let r = 0; r <= rows; r++) {
    bctx.beginPath();
    bctx.moveTo(0, r * rowH);
    bctx.lineTo(512, r * rowH);
    bctx.stroke();
  }

  // 2. Verdigris Copper Roof Tiles (铜瓦：铜绿色，脊和边缘处露出铜色和金色高光)
  const copperCanvas = makeCanvas(512, 512);
  const cctx = copperCanvas.getContext('2d');
  cctx.fillStyle = '#3b7e72';
  cctx.fillRect(0, 0, 512, 512);
  const tileRows = 12;
  const tileCols = 10;
  const tw = 512 / tileCols;
  const th = 512 / tileRows;
  for (let r = 0; r < tileRows; r++) {
    for (let c = 0; c < tileCols; c++) {
      const x = c * tw;
      const y = r * th;
      const shift = (rng() - 0.5) * 18;
      const g = Math.floor(126 + shift);
      const b = Math.floor(114 + shift * 0.8);
      cctx.fillStyle = `rgb(${Math.floor(54 + shift * 0.5)},${g},${b})`;
      cctx.fillRect(x + 1, y + 1, tw - 2, th - 2);
      // Warm bronze/gold edge patina highlight
      cctx.fillStyle = 'rgba(205, 168, 96, 0.24)';
      cctx.fillRect(x + 1, y + th - 3, tw - 2, 2);
      cctx.fillStyle = 'rgba(28, 66, 60, 0.35)';
      cctx.fillRect(x, y, 2, th);
    }
  }

  // 3. Mediterranean Terracotta Roof Tiles (陶红色屋顶)
  const terraCanvas = makeCanvas(256, 256);
  const tctx = terraCanvas.getContext('2d');
  tctx.fillStyle = '#b4583c';
  tctx.fillRect(0, 0, 256, 256);
  for (let c = 0; c < 16; c++) {
    const x = c * 16;
    const grad = tctx.createLinearGradient(x, 0, x + 16, 0);
    grad.addColorStop(0, '#8d3f28');
    grad.addColorStop(0.45, '#cc6c4c');
    grad.addColorStop(1, '#7c3520');
    tctx.fillStyle = grad;
    tctx.fillRect(x, 0, 16, 256);
  }
  for (let r = 0; r < 8; r++) {
    tctx.fillStyle = 'rgba(55, 22, 12, 0.28)';
    tctx.fillRect(0, r * 32, 256, 3);
  }

  // 4. Stratified Cliff Rock (岩石：灰褐色，层理和裂隙分明)
  const rockCanvas = makeCanvas(512, 512);
  const rctx = rockCanvas.getContext('2d');
  rctx.fillStyle = '#6f655c';
  rctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 4) {
    const band = Math.sin(y * 0.085) * 14 + Math.cos(y * 0.031) * 12 + (rng() - 0.5) * 12;
    const rr = clampByte(112 + band);
    const gg = clampByte(101 + band * 0.92);
    const bb = clampByte(91 + band * 0.85);
    rctx.fillStyle = `rgb(${rr},${gg},${bb})`;
    rctx.fillRect(0, y, 512, 4);
  }
  rctx.strokeStyle = 'rgba(38, 33, 30, 0.45)';
  for (let i = 0; i < 48; i++) {
    rctx.lineWidth = 1 + rng() * 2.5;
    rctx.beginPath();
    let cx = rng() * 512;
    let cy = rng() * 512;
    rctx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (rng() - 0.5) * 34;
      cy += 14 + rng() * 24;
      rctx.lineTo(cx, cy);
    }
    rctx.stroke();
  }

  // 5. Weathered Old Timber (旧木)
  const woodCanvas = makeCanvas(256, 256);
  const wctx = woodCanvas.getContext('2d');
  wctx.fillStyle = '#7d6249';
  wctx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 8; p++) {
    const y = p * 32;
    const shade = (rng() - 0.5) * 18;
    wctx.fillStyle = `rgb(${clampByte(126 + shade)},${clampByte(98 + shade * 0.8)},${clampByte(72 + shade * 0.7)})`;
    wctx.fillRect(0, y + 1, 256, 30);
    wctx.fillStyle = 'rgba(42, 28, 18, 0.5)';
    wctx.fillRect(0, y, 256, 2);
    for (let g = 0; g < 18; g++) {
      wctx.fillStyle = `rgba(58, 40, 26, ${0.12 + rng() * 0.14})`;
      wctx.fillRect(rng() * 256, y + 3 + rng() * 24, 24 + rng() * 60, 1.5);
    }
  }

  // 6. Ceremonial Plaza Radial Pavement + Central 8-Pointed Star Medallion (6.1)
  const plazaCanvas = makeCanvas(1024, 1024);
  const pctx = plazaCanvas.getContext('2d');
  pctx.fillStyle = '#ece2cf';
  pctx.fillRect(0, 0, 1024, 1024);
  pctx.save();
  pctx.translate(512, 512);
  // Concentric stone rings
  const ringColors = ['#e8decb', '#dfd2ba', '#f3ead9', '#cbbba0', '#efe6d4'];
  for (let rad = 500; rad >= 50; rad -= 36) {
    pctx.beginPath();
    pctx.arc(0, 0, rad, 0, Math.PI * 2);
    pctx.fillStyle = ringColors[(rad / 36) | 0 % ringColors.length] || '#ece2cf';
    pctx.fill();
    pctx.lineWidth = 3;
    pctx.strokeStyle = '#b9a585';
    pctx.stroke();
  }
  // Radial spokes
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    pctx.beginPath();
    pctx.moveTo(Math.cos(a) * 68, Math.sin(a) * 68);
    pctx.lineTo(Math.cos(a) * 500, Math.sin(a) * 500);
    pctx.lineWidth = i % 4 === 0 ? 5 : 2;
    pctx.strokeStyle = i % 4 === 0 ? '#c59c4d' : '#c0ae90';
    pctx.stroke();
  }
  // Outer azure-and-gold medallion disc
  pctx.beginPath();
  pctx.arc(0, 0, 148, 0, Math.PI * 2);
  pctx.fillStyle = '#2d536c';
  pctx.fill();
  pctx.lineWidth = 8;
  pctx.strokeStyle = '#d9ac4a';
  pctx.stroke();
  // 8-pointed golden star inlay
  for (let layer = 0; layer < 2; layer++) {
    pctx.save();
    pctx.rotate((layer * Math.PI) / 8);
    pctx.beginPath();
    const pts = 8;
    for (let i = 0; i < pts * 2; i++) {
      const r = i % 2 === 0 ? (layer === 0 ? 138 : 106) : layer === 0 ? 52 : 40;
      const a = (i / (pts * 2)) * Math.PI * 2;
      if (i === 0) pctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else pctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    pctx.closePath();
    pctx.fillStyle = layer === 0 ? '#e3b857' : '#f7df94';
    pctx.fill();
    pctx.lineWidth = 3;
    pctx.strokeStyle = '#8e6822';
    pctx.stroke();
    pctx.restore();
  }
  pctx.beginPath();
  pctx.arc(0, 0, 26, 0, Math.PI * 2);
  pctx.fillStyle = '#6ec6e6';
  pctx.fill();
  pctx.restore();

  // 7. Stained-Glass Rose Window (主殿大玫瑰窗)
  const roseCanvas = makeCanvas(512, 512);
  const roctx = roseCanvas.getContext('2d');
  roctx.fillStyle = '#1d1a27';
  roctx.fillRect(0, 0, 512, 512);
  roctx.save();
  roctx.translate(256, 256);
  const petals = 16;
  const jewelCols = ['#d94f4f', '#3d85c6', '#e8a838', '#46a094'];
  for (let i = 0; i < petals; i++) {
    const a0 = (i / petals) * Math.PI * 2;
    const a1 = ((i + 1) / petals) * Math.PI * 2;
    roctx.beginPath();
    roctx.moveTo(0, 0);
    roctx.arc(0, 0, 236, a0, a1);
    roctx.closePath();
    roctx.fillStyle = jewelCols[i % jewelCols.length];
    roctx.fill();
    roctx.lineWidth = 7;
    roctx.strokeStyle = '#d9c69e';
    roctx.stroke();

    const am = (a0 + a1) * 0.5;
    roctx.beginPath();
    roctx.arc(Math.cos(am) * 168, Math.sin(am) * 168, 28, 0, Math.PI * 2);
    roctx.fillStyle = '#ffe596';
    roctx.fill();
    roctx.stroke();
  }
  roctx.beginPath();
  roctx.arc(0, 0, 74, 0, Math.PI * 2);
  roctx.fillStyle = '#5ab8e8';
  roctx.fill();
  roctx.lineWidth = 9;
  roctx.strokeStyle = '#e5c16c';
  roctx.stroke();
  roctx.restore();

  // 8. Ornate Clock Dial (钟面)
  const clockCanvas = makeCanvas(256, 256);
  const clctx = clockCanvas.getContext('2d');
  clctx.fillStyle = '#f5eedc';
  clctx.beginPath();
  clctx.arc(128, 128, 122, 0, Math.PI * 2);
  clctx.fill();
  clctx.lineWidth = 10;
  clctx.strokeStyle = '#cfa349';
  clctx.stroke();
  clctx.save();
  clctx.translate(128, 128);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    clctx.save();
    clctx.rotate(a);
    clctx.fillStyle = '#2d2926';
    clctx.fillRect(-3, -104, 6, 20);
    clctx.restore();
  }
  // Hands
  clctx.strokeStyle = '#b9892c';
  clctx.lineWidth = 7;
  clctx.beginPath();
  clctx.moveTo(0, 0);
  clctx.lineTo(-42, -52);
  clctx.stroke();
  clctx.lineWidth = 5;
  clctx.beginPath();
  clctx.moveTo(0, 0);
  clctx.lineTo(66, -24);
  clctx.stroke();
  clctx.restore();

  // 9. Lighthouse Banded Stone (灯塔条带纹样)
  const lhCanvas = makeCanvas(256, 256);
  const lctx = lhCanvas.getContext('2d');
  for (let b = 0; b < 8; b++) {
    lctx.fillStyle = b % 2 === 0 ? '#f2ead9' : '#c46446';
    lctx.fillRect(0, b * 32, 256, 32);
    lctx.fillStyle = 'rgba(80,55,40,0.18)';
    lctx.fillRect(0, b * 32, 256, 2);
  }

  // 10. Airship Envelope Fabric with Ribs & Patches (飞艇气囊骨架肋和补丁)
  const blimpCanvas = makeCanvas(512, 256);
  const blctx = blimpCanvas.getContext('2d');
  blctx.fillStyle = '#e7dac2';
  blctx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 16; i++) {
    const x = i * 32;
    blctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,232,0.3)' : 'rgba(180,155,120,0.22)';
    blctx.fillRect(x, 0, 32, 256);
    blctx.fillStyle = '#8b6e4e';
    blctx.fillRect(x, 0, 3, 256);
  }
  // Stitched repair patches
  const patches = [
    { x: 96, y: 66, w: 46, h: 34, col: '#ccb48f' },
    { x: 268, y: 142, w: 54, h: 38, col: '#bfa27a' },
    { x: 390, y: 78, w: 40, h: 30, col: '#d5c1a0' },
  ];
  for (const p of patches) {
    blctx.fillStyle = p.col;
    blctx.fillRect(p.x, p.y, p.w, p.h);
    blctx.setLineDash([4, 4]);
    blctx.strokeStyle = '#5a4430';
    blctx.lineWidth = 2;
    blctx.strokeRect(p.x + 2, p.y + 2, p.w - 4, p.h - 4);
    blctx.setLineDash([]);
  }

  // 11. Flowing Water & Foam Streaks
  const waterCanvas = makeCanvas(256, 256);
  const wactx = waterCanvas.getContext('2d');
  wactx.fillStyle = '#48a9c5';
  wactx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const h = 18 + rng() * 58;
    const w = 2 + rng() * 5;
    wactx.fillStyle =
      rng() < 0.55
        ? `rgba(235, 252, 255, ${0.22 + rng() * 0.36})`
        : `rgba(42, 132, 165, ${0.25 + rng() * 0.25})`;
    wactx.fillRect(x, y, w, h);
    if (y + h > 256) wactx.fillRect(x, y - 256, w, h);
  }

  return {
    stone: toTexture(stoneCanvas, { repeatX: 3, repeatY: 3 }),
    stoneBump: toTexture(bumpCanvas, { repeatX: 3, repeatY: 3, srgb: false }),
    copper: toTexture(copperCanvas, { repeatX: 2, repeatY: 2 }),
    terracotta: toTexture(terraCanvas, { repeatX: 2, repeatY: 2 }),
    rock: toTexture(rockCanvas, { repeatX: 3, repeatY: 3 }),
    wood: toTexture(woodCanvas, { repeatX: 2, repeatY: 2 }),
    plaza: toTexture(plazaCanvas, { repeatX: 1, repeatY: 1 }),
    roseWindow: toTexture(roseCanvas, { repeatX: 1, repeatY: 1 }),
    clockDial: toTexture(clockCanvas, { repeatX: 1, repeatY: 1 }),
    lighthouseBand: toTexture(lhCanvas, { repeatX: 1, repeatY: 2 }),
    airshipSkin: toTexture(blimpCanvas, { repeatX: 1, repeatY: 1 }),
    waterFlow: toTexture(waterCanvas, { repeatX: 1, repeatY: 3 }),
  };
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}
