import * as THREE from 'three';
import { createRng } from './prng.js';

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
  tex.anisotropy = 8;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Warm ivory limestone ashlar blocks with subtle grain, mortar joints,
 * lower moss tints, and weathered water streaks.
 */
function createStoneTextures() {
  const size = 512;
  const col = makeCanvas(size, size);
  const ctx = col.getContext('2d');
  const bump = makeCanvas(size, size);
  const bctx = bump.getContext('2d');
  const rng = createRng(101);

  ctx.fillStyle = '#ede5d5';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#c8c8c8';
  bctx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4 + (r % 2);
    const offset = (r % 2) * (size / cols) * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * (size / cols) + offset;
      const y = r * rowH;
      const w = size / cols;
      const tone = 228 + Math.floor((rng() - 0.5) * 18);
      const warm = Math.floor(rng() * 8);
      ctx.fillStyle = `rgb(${tone + warm}, ${tone - 3}, ${tone - 16})`;
      ctx.fillRect(x + 2, y + 2, w - 4, rowH - 4);

      const bv = 175 + Math.floor((rng() - 0.5) * 35);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x + 2, y + 2, w - 4, rowH - 4);

      // Subtle bevel highlight & mortar seam
      ctx.strokeStyle = 'rgba(130, 116, 98, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x + 1, y + 1, w - 2, rowH - 2);

      bctx.strokeStyle = '#505050';
      bctx.lineWidth = 3;
      bctx.strokeRect(x + 1, y + 1, w - 2, rowH - 2);
    }
  }

  // Fine mineral grain & weathering spots
  for (let i = 0; i < 4200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 0.8 + rng() * 2.2;
    const dark = rng() > 0.5;
    ctx.fillStyle = dark ? 'rgba(128,118,100,0.08)' : 'rgba(255,252,244,0.11)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Faint vertical rain stains and lower mossy tint
  for (let i = 0; i < 24; i++) {
    const x = rng() * size;
    const w = 6 + rng() * 18;
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, 'rgba(110, 104, 88, 0.08)');
    g.addColorStop(0.55, 'rgba(110, 104, 88, 0.02)');
    g.addColorStop(1, 'rgba(92, 114, 78, 0.14)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w, size);
  }

  return {
    map: finalizeTexture(col, { repeatX: 2, repeatY: 2, srgb: true }),
    bumpMap: finalizeTexture(bump, { repeatX: 2, repeatY: 2, srgb: false }),
  };
}

/**
 * Verdigris patinated copper shingles with warm bronze/golden edge gleam.
 */
function createCopperRoofTextures() {
  const size = 512;
  const col = makeCanvas(size, size);
  const ctx = col.getContext('2d');
  const bump = makeCanvas(size, size);
  const bctx = bump.getContext('2d');
  const rng = createRng(202);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#3e8c82');
  grad.addColorStop(0.5, '#2f7870');
  grad.addColorStop(1, '#26615c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, size, size);

  const rows = 14;
  const cols = 10;
  const rh = size / rows;
  const cw = size / cols;

  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + shift;
      const y = r * rh;
      const hShift = (rng() - 0.5) * 14;
      const cr = Math.round(48 + hShift * 0.6);
      const cg = Math.round(132 + hShift);
      const cb = Math.round(122 + hShift * 0.8);

      ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2);

      // Subtle oxidized bronze glint on shingle edge
      ctx.fillStyle = rng() > 0.68 ? 'rgba(196, 152, 84, 0.24)' : 'rgba(135, 206, 194, 0.18)';
      ctx.fillRect(x + 1, y + rh - 4, cw - 2, 2.5);

      ctx.strokeStyle = 'rgba(20, 52, 48, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.5, y + 0.5, cw - 1, rh - 1);

      const bv = 150 + Math.floor(rng() * 55);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x + 1, y + 1, cw - 2, rh - 3);
      bctx.fillStyle = '#383838';
      bctx.fillRect(x, y + rh - 2, cw, 2);
    }
  }

  return {
    map: finalizeTexture(col, { repeatX: 2, repeatY: 2, srgb: true }),
    bumpMap: finalizeTexture(bump, { repeatX: 2, repeatY: 2, srgb: false }),
  };
}

/**
 * Warm Mediterranean terracotta roof tiles.
 */
function createTerracottaTextures() {
  const size = 256;
  const col = makeCanvas(size, size);
  const ctx = col.getContext('2d');
  const rng = createRng(303);

  ctx.fillStyle = '#b95b3e';
  ctx.fillRect(0, 0, size, size);

  const rows = 10;
  const cols = 12;
  const rh = size / rows;
  const cw = size / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw;
      const y = r * rh;
      const d = (rng() - 0.5) * 28;
      ctx.fillStyle = `rgb(${Math.round(186 + d)}, ${Math.round(92 + d * 0.5)}, ${Math.round(62 + d * 0.4)})`;
      ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2);
      ctx.fillStyle = 'rgba(255, 212, 174, 0.16)';
      ctx.fillRect(x + 2, y + 2, cw * 0.35, rh - 4);
      ctx.fillStyle = 'rgba(65, 26, 18, 0.32)';
      ctx.fillRect(x, y + rh - 2, cw, 2);
    }
  }
  return { map: finalizeTexture(col, { repeatX: 2, repeatY: 2, srgb: true }) };
}

/**
 * Stratified grey-brown cliff rock texture with horizontal sedimentary seams and fissures.
 */
function createRockTextures() {
  const size = 512;
  const col = makeCanvas(size, size);
  const ctx = col.getContext('2d');
  const bump = makeCanvas(size, size);
  const bctx = bump.getContext('2d');
  const rng = createRng(404);

  ctx.fillStyle = '#73685e';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Horizontal stratified rock bands
  for (let y = 0; y < size; y += 6) {
    const h = 4 + rng() * 14;
    const v = 94 + Math.floor((rng() - 0.5) * 34);
    ctx.fillStyle = `rgb(${v + 12}, ${v + 4}, ${v - 4})`;
    ctx.fillRect(0, y, size, h);

    const bv = 90 + Math.floor(rng() * 110);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(0, y, size, h);
  }

  // Dark crag cracks & horizontal ledges
  for (let i = 0; i < 65; i++) {
    const y = rng() * size;
    ctx.strokeStyle = `rgba(38, 34, 32, ${0.22 + rng() * 0.3})`;
    ctx.lineWidth = 1 + rng() * 2.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 32; x <= size; x += 32) {
      ctx.lineTo(x, y + (rng() - 0.5) * 8);
    }
    ctx.stroke();

    bctx.strokeStyle = '#242424';
    bctx.lineWidth = 2.5;
    bctx.stroke();
  }

  // Vertical weathering & mineral speckles
  for (let i = 0; i < 3000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() * 3;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(42,38,34,0.12)' : 'rgba(180,168,150,0.09)';
    ctx.fillRect(x, y, r, r * 1.6);
  }

  return {
    map: finalizeTexture(col, { repeatX: 3, repeatY: 3, srgb: true }),
    bumpMap: finalizeTexture(bump, { repeatX: 3, repeatY: 3, srgb: false }),
  };
}

/**
 * Sun-bleached weathered timber planks for docks, scaffolding, walkways, waterwheel.
 */
function createWoodTextures() {
  const size = 256;
  const col = makeCanvas(size, size);
  const ctx = col.getContext('2d');
  const rng = createRng(505);

  ctx.fillStyle = '#8b6a4b';
  ctx.fillRect(0, 0, size, size);

  const planks = 8;
  const ph = size / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * ph;
    const shade = (rng() - 0.5) * 26;
    ctx.fillStyle = `rgb(${Math.round(138 + shade)}, ${Math.round(104 + shade * 0.78)}, ${Math.round(74 + shade * 0.6)})`;
    ctx.fillRect(0, y + 1, size, ph - 2);

    // Wood grain streaks
    for (let g = 0; g < 18; g++) {
      const gy = y + 2 + rng() * (ph - 4);
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(60, 42, 28, 0.18)' : 'rgba(200, 174, 140, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(size, gy + (rng() - 0.5) * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(42, 28, 18, 0.45)';
    ctx.fillRect(0, y, size, 1.5);
  }

  return { map: finalizeTexture(col, { repeatX: 2, repeatY: 2, srgb: true }) };
}

/**
 * Cobblestone street paving for lower city & bridges.
 */
function createCobbleTextures() {
  const size = 256;
  const col = makeCanvas(size, size);
  const ctx = col.getContext('2d');
  const rng = createRng(606);

  ctx.fillStyle = '#aba192';
  ctx.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 10;
  const rh = size / rows;
  const cw = size / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * cw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + off;
      const y = r * rh;
      const t = 195 + Math.floor((rng() - 0.5) * 32);
      ctx.fillStyle = `rgb(${t + 8}, ${t + 2}, ${t - 10})`;
      ctx.beginPath();
      ctx.roundRect(x + 1.5, y + 1.5, cw - 3, rh - 3, 4);
      ctx.fill();
    }
  }
  return { map: finalizeTexture(col, { repeatX: 6, repeatY: 6, srgb: true }) };
}

/**
 * Ceremonial Plaza radial mosaic pavement with central golden 8-pointed star inlay.
 */
function createPlazaMosaicTexture() {
  const size = 1024;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  // Base warm marble
  ctx.fillStyle = '#ece3d2';
  ctx.fillRect(0, 0, size, size);

  // Radial alternating marble segments
  const rays = 32;
  for (let i = 0; i < rays; i++) {
    const a0 = (i / rays) * Math.PI * 2;
    const a1 = ((i + 1) / rays) * Math.PI * 2;
    ctx.fillStyle = i % 2 === 0 ? '#efe7d8' : '#dfd4be';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, size * 0.49, a0, a1);
    ctx.closePath();
    ctx.fill();
  }

  // Concentric decorative stone & verdigris rings
  const ringSpecs = [
    { r: 465, w: 14, col: '#cbb896' },
    { r: 430, w: 8, col: '#3a7a72' },
    { r: 345, w: 12, col: '#d4be92' },
    { r: 245, w: 10, col: '#3a7a72' },
    { r: 228, w: 6, col: '#d4a64a' },
    { r: 148, w: 8, col: '#cbb896' },
  ];
  for (const rs of ringSpecs) {
    ctx.strokeStyle = rs.col;
    ctx.lineWidth = rs.w;
    ctx.beginPath();
    ctx.arc(cx, cy, rs.r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Central dark teal medallion disc
  ctx.fillStyle = '#255a56';
  ctx.beginPath();
  ctx.arc(cx, cy, 138, 0, Math.PI * 2);
  ctx.fill();

  // Golden 8-pointed celestial star inlay
  const drawStar = (points, outerR, innerR, fill, stroke) => {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  };

  drawStar(16, 132, 76, '#c7973e', null);
  drawStar(8, 128, 42, '#f1cd78', '#fff0be');

  ctx.fillStyle = '#fff5d6';
  ctx.beginPath();
  ctx.arc(cx, cy, 22, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(c, { repeatX: 1, repeatY: 1, srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/**
 * Stained-glass Gothic Rose Window with intricate radial stone tracery and glowing jewel glass.
 */
function createRoseWindowTexture() {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#1d1b22';
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 240);
  grad.addColorStop(0, '#fff4c4');
  grad.addColorStop(0.28, '#f7b944');
  grad.addColorStop(0.55, '#3b9cd8');
  grad.addColorStop(0.82, '#c8425e');
  grad.addColorStop(1, '#2a346e');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 238, 0, Math.PI * 2);
  ctx.fill();

  const petals = 12;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    const x1 = cx + Math.cos(a) * 142;
    const y1 = cy + Math.sin(a) * 142;
    ctx.fillStyle = i % 2 === 0 ? '#ffd86b' : '#58d4dc';
    ctx.beginPath();
    ctx.arc(x1, y1, 30, 0, Math.PI * 2);
    ctx.fill();

    const x2 = cx + Math.cos(a + Math.PI / petals) * 204;
    const y2 = cy + Math.sin(a + Math.PI / petals) * 204;
    ctx.fillStyle = i % 3 === 0 ? '#ff6a6a' : i % 3 === 1 ? '#57b8ff' : '#ffd257';
    ctx.beginPath();
    ctx.arc(x2, y2, 18, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stone mullion / lead tracery
  ctx.strokeStyle = '#332c28';
  ctx.lineWidth = 8;
  for (const r of [52, 108, 174, 236]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.lineWidth = 6;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
    ctx.lineTo(cx + Math.cos(a) * 236, cy + Math.sin(a) * 236);
    ctx.stroke();
  }

  ctx.fillStyle = '#fff5cf';
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(c, { repeatX: 1, repeatY: 1, srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/**
 * Ornate celestial clock face with gold Roman numerals and filigree ring.
 */
function createClockFaceTexture() {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#f6eedc';
  ctx.beginPath();
  ctx.arc(cx, cy, 124, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#b98934';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#2d635d';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, Math.PI * 2);
  ctx.stroke();

  const romans = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  ctx.fillStyle = '#2b241d';
  ctx.font = 'bold 18px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.fillText(romans[i], cx + Math.cos(a) * 102, cy + Math.sin(a) * 102);
  }

  // Decorative inner sun rays
  ctx.strokeStyle = 'rgba(195, 146, 52, 0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14);
    ctx.lineTo(cx + Math.cos(a) * 62, cy + Math.sin(a) * 62);
    ctx.stroke();
  }

  // Clock hands (late afternoon ~4:35)
  ctx.strokeStyle = '#1e1915';
  ctx.lineCap = 'round';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(Math.PI * 0.28) * 56, cy + Math.sin(Math.PI * 0.28) * 56);
  ctx.stroke();

  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(Math.PI * 0.68) * 82, cy + Math.sin(Math.PI * 0.68) * 82);
  ctx.stroke();

  ctx.fillStyle = '#d4a141';
  ctx.beginPath();
  ctx.arc(cx, cy, 9, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(c, { repeatX: 1, repeatY: 1, srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/**
 * Lighthouse alternating ivory & warm terracotta-red banded masonry texture.
 */
function createLighthouseStripeTexture() {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const bands = 6;
  const bh = size / bands;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f0e7d6' : '#b74a38';
    ctx.fillRect(0, i * bh, size, bh);
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, i * bh, size, 3);
  }
  return finalizeTexture(c, { repeatX: 1, repeatY: 1, srgb: true });
}

/**
 * Airship stitched canvas envelope with structural seam ribs & visible cloth patches.
 */
function createAirshipCanvasTexture() {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rng = createRng(808);

  ctx.fillStyle = '#e6d8be';
  ctx.fillRect(0, 0, size, size);

  // Longitudinal & ring seams
  ctx.strokeStyle = 'rgba(116, 92, 66, 0.35)';
  ctx.lineWidth = 3;
  for (let x = 0; x <= size; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }
  for (let y = 0; y <= size; y += 42) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  // Painted heraldic verdigris & gold belly stripe
  ctx.fillStyle = '#2f6e68';
  ctx.fillRect(0, size * 0.44, size, size * 0.12);
  ctx.fillStyle = '#cfa048';
  ctx.fillRect(0, size * 0.43, size, 6);
  ctx.fillRect(0, size * 0.56, size, 6);

  // Stitched canvas repair patches!
  const patchColors = ['#d8c5a2', '#cbb48c', '#c39e74', '#dfd1b6'];
  for (let i = 0; i < 18; i++) {
    const px = rng() * (size - 50);
    const py = rng() * (size - 40);
    const pw = 24 + rng() * 34;
    const ph = 18 + rng() * 24;
    ctx.fillStyle = patchColors[i % patchColors.length];
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = 'rgba(72, 54, 38, 0.55)';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 2, py + 2, pw - 4, ph - 4);
    ctx.setLineDash([]);
  }

  return finalizeTexture(c, { repeatX: 1, repeatY: 1, srgb: true });
}

/**
 * Soft radial cloud / mist / glow sprite texture.
 */
function createSoftPuffTexture() {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, size * 0.48);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.35, 'rgba(255, 252, 248, 0.72)');
  g.addColorStop(0.7, 'rgba(240, 236, 245, 0.22)');
  g.addColorStop(1.0, 'rgba(240, 236, 245, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return finalizeTexture(c, { repeatX: 1, repeatY: 1, srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

export function createTextureLibrary() {
  const stone = createStoneTextures();
  const copper = createCopperRoofTextures();
  const terracotta = createTerracottaTextures();
  const rock = createRockTextures();
  const wood = createWoodTextures();
  const cobble = createCobbleTextures();

  return {
    stoneMap: stone.map,
    stoneBump: stone.bumpMap,
    copperMap: copper.map,
    copperBump: copper.bumpMap,
    terracottaMap: terracotta.map,
    rockMap: rock.map,
    rockBump: rock.bumpMap,
    woodMap: wood.map,
    cobbleMap: cobble.map,
    plazaMosaic: createPlazaMosaicTexture(),
    roseWindow: createRoseWindowTexture(),
    clockFace: createClockFaceTexture(),
    lighthouseStripe: createLighthouseStripeTexture(),
    airshipCanvas: createAirshipCanvasTexture(),
    softPuff: createSoftPuffTexture(),
  };
}
