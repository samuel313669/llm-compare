import * as THREE from 'three';
import { PALETTE, hash2D } from './config.js';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function finalizeTexture(canvas, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createStoneTexture({ base = '#efe8d8', mortar = '#d2c7b1', weathered = false } = {}) {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + offset;
      const y = r * rowH;
      const tone = (hash2D(col + 13, r + 7) - 0.5) * 16;
      ctx.fillStyle = `rgba(${tone > 0 ? 255 : 95}, ${tone > 0 ? 248 : 88}, ${tone > 0 ? 235 : 75}, ${Math.abs(tone) / 140})`;
      ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
      ctx.strokeStyle = mortar;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, colW - 2, rowH - 2);
    }
  }

  // Subtle mineral speckles
  for (let i = 0; i < 3200; i++) {
    const px = hash2D(i, 1.3) * size;
    const py = hash2D(i, 4.9) * size;
    const dark = hash2D(i, 8.1) > 0.45;
    ctx.fillStyle = dark ? 'rgba(90, 78, 64, 0.08)' : 'rgba(255, 252, 244, 0.14)';
    ctx.fillRect(px, py, 2, 2);
  }

  if (weathered) {
    const grad = ctx.createLinearGradient(0, size * 0.45, 0, size);
    grad.addColorStop(0, 'rgba(72, 102, 62, 0)');
    grad.addColorStop(0.75, 'rgba(72, 102, 62, 0.22)');
    grad.addColorStop(1, 'rgba(54, 76, 48, 0.42)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  return finalizeTexture(c, { repeatX: 2, repeatY: 2, srgb: true });
}

function createCopperTexture() {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4c9084';
  ctx.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 10;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (colW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + shift;
      const y = r * rowH;
      const v = hash2D(col * 3.1, r * 5.7);
      const gShift = Math.floor(v * 26 - 13);
      ctx.fillStyle = `rgb(${70 + gShift}, ${142 + gShift}, ${130 + gShift})`;
      ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);

      // Subtle bronze/gold top highlight rim
      ctx.fillStyle = v > 0.72 ? 'rgba(215, 178, 98, 0.28)' : 'rgba(255, 255, 240, 0.1)';
      ctx.fillRect(x + 1, y + 1, colW - 2, 3);
      ctx.fillStyle = 'rgba(22, 48, 46, 0.22)';
      ctx.fillRect(x + 1, y + rowH - 3, colW - 2, 2);
    }
  }
  return finalizeTexture(c, { repeatX: 3, repeatY: 3, srgb: true });
}

function createTerracottaTexture() {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b9654b';
  ctx.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 12;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (colW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + shift;
      const y = r * rowH;
      const v = hash2D(col * 7.3, r * 2.9);
      const delta = Math.floor(v * 28 - 14);
      ctx.fillStyle = `rgb(${186 + delta}, ${103 + Math.floor(delta * 0.7)}, ${76 + Math.floor(delta * 0.5)})`;
      ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);
      ctx.fillStyle = 'rgba(255, 224, 185, 0.15)';
      ctx.fillRect(x + 1, y + 1, colW - 2, 3);
      ctx.fillStyle = 'rgba(65, 28, 18, 0.24)';
      ctx.fillRect(x + 1, y + rowH - 3, colW - 2, 2);
    }
  }
  return finalizeTexture(c, { repeatX: 2, repeatY: 2, srgb: true });
}

function createRockTexture() {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8bfb6';
  ctx.fillRect(0, 0, size, size);

  // Horizontal sedimentary rock strata
  for (let y = 0; y < size; y += 6) {
    const v = hash2D(y * 0.13, 2.7);
    const shade = Math.floor(v * 40 - 20);
    ctx.fillStyle = `rgb(${196 + shade}, ${186 + shade}, ${176 + Math.floor(shade * 0.85)})`;
    ctx.fillRect(0, y, size, 6 + (v > 0.6 ? 2 : 0));
  }

  // Cracks and dark crevices
  ctx.strokeStyle = 'rgba(72, 62, 56, 0.34)';
  for (let i = 0; i < 42; i++) {
    ctx.lineWidth = 1 + hash2D(i, 9.2) * 2.2;
    ctx.beginPath();
    let cx = hash2D(i, 1.1) * size;
    let cy = hash2D(i, 2.2) * size;
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (hash2D(i * 7 + s, 3.4) - 0.5) * 44;
      cy += 14 + hash2D(i * 7 + s, 5.1) * 22;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  return finalizeTexture(c, { repeatX: 3, repeatY: 3, srgb: true });
}

function createWoodTexture() {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7e634a';
  ctx.fillRect(0, 0, size, size);

  const planks = 6;
  const pw = size / planks;
  for (let p = 0; p < planks; p++) {
    const x = p * pw;
    const tone = Math.floor((hash2D(p, 4.1) - 0.5) * 22);
    ctx.fillStyle = `rgb(${124 + tone}, ${98 + Math.floor(tone * 0.8)}, ${73 + Math.floor(tone * 0.6)})`;
    ctx.fillRect(x + 1, 0, pw - 2, size);
    ctx.fillStyle = 'rgba(42, 28, 18, 0.36)';
    ctx.fillRect(x, 0, 2, size);

    for (let g = 0; g < 18; g++) {
      const gx = x + 4 + hash2D(p * 11 + g, 1.9) * (pw - 8);
      ctx.fillStyle = 'rgba(55, 38, 24, 0.16)';
      ctx.fillRect(gx, 0, 1.5, size);
    }
  }
  return finalizeTexture(c, { repeatX: 2, repeatY: 2, srgb: true });
}

function createPlazaPavingTexture() {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#ece3d0';
  ctx.fillRect(0, 0, size, size);

  // Concentric rings
  for (let r = 240; r >= 40; r -= 32) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = r === 112 || r === 208 ? '#c79e4f' : '#c9bca3';
    ctx.lineWidth = r === 112 ? 5 : 2.5;
    ctx.stroke();
  }

  // Radial stone lines
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44);
    ctx.lineTo(cx + Math.cos(a) * 250, cy + Math.sin(a) * 250);
    ctx.strokeStyle = i % 3 === 0 ? '#c99f4d' : 'rgba(176, 163, 140, 0.65)';
    ctx.lineWidth = i % 3 === 0 ? 3 : 1.5;
    ctx.stroke();
  }

  // Central 8-point celestial star inlay
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#d9ac53';
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rad = i % 2 === 0 ? 78 : 26;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fillStyle = '#f6eedb';
  ctx.fill();
  ctx.strokeStyle = '#c59234';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  return finalizeTexture(c, { repeatX: 1, repeatY: 1, srgb: true });
}

function createRoseWindowTexture() {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#241c1a';
  ctx.fillRect(0, 0, size, size);

  const colors = ['#59c8ff', '#ffbe55', '#e4626c', '#74e2ca', '#ffd97a'];
  for (let ring = 3; ring >= 1; ring--) {
    const outerR = ring * 74;
    const petals = ring === 1 ? 8 : ring === 2 ? 12 : 16;
    for (let i = 0; i < petals; i++) {
      const a0 = (i / petals) * Math.PI * 2;
      const a1 = ((i + 0.85) / petals) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, outerR, a0, a1);
      ctx.closePath();
      ctx.fillStyle = colors[(i + ring) % colors.length];
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#2b2421';
      ctx.stroke();
    }
  }

  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe99d';
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#d4aa54';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#332b27';
  ctx.stroke();

  return finalizeTexture(c, { repeatX: 1, repeatY: 1, srgb: true });
}

function createClockDialTexture() {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#f3ebd8';
  ctx.fillRect(0, 0, size, size);

  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.fillStyle = '#f7f1e3';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#b98e3d';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#73654e';
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 90, cy + Math.sin(a) * 90);
    ctx.lineTo(cx + Math.cos(a) * 106, cy + Math.sin(a) * 106);
    ctx.lineWidth = i % 3 === 0 ? 5 : 3;
    ctx.strokeStyle = '#3d362c';
    ctx.stroke();
  }

  // Sunburst center & hands
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + 48, cy - 42);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#2d2924';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx - 18, cy - 72);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#2d2924';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#d3a244';
  ctx.fill();

  return finalizeTexture(c, { repeatX: 1, repeatY: 1, srgb: true });
}

function createAirshipEnvelopeTexture() {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e7dbc3';
  ctx.fillRect(0, 0, size, size);

  // Longitudinal rib panels & stitched patches
  for (let y = 0; y < size; y += 64) {
    ctx.fillStyle = (y / 64) % 2 === 0 ? 'rgba(198, 178, 146, 0.25)' : 'rgba(255, 249, 236, 0.2)';
    ctx.fillRect(0, y, size, 64);
    ctx.fillStyle = 'rgba(112, 92, 68, 0.35)';
    ctx.fillRect(0, y, size, 3);
  }
  for (let x = 0; x < size; x += 64) {
    ctx.fillStyle = 'rgba(104, 86, 65, 0.22)';
    ctx.fillRect(x, 0, 2, size);
  }

  // Decorative blue/gold stripe band & visible cloth patches
  ctx.fillStyle = '#335d8a';
  ctx.fillRect(0, size * 0.44, size, 36);
  ctx.fillStyle = '#d6a94e';
  ctx.fillRect(0, size * 0.44, size, 6);
  ctx.fillRect(0, size * 0.44 + 30, size, 6);

  const patches = [
    [92, 110, 44, 34, '#ccb898'],
    [320, 170, 52, 38, '#d4c3a4'],
    [195, 340, 48, 32, '#c5b192'],
    [390, 310, 40, 30, '#d8c9ac'],
  ];
  for (const [px, py, pw, ph, col] of patches) {
    ctx.fillStyle = col;
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = 'rgba(92, 74, 52, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);
  }

  return finalizeTexture(c, { repeatX: 1, repeatY: 1, srgb: true });
}

function createLighthouseStripeTexture() {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const bands = 6;
  const bh = size / bands;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f2ece0' : '#b25848';
    ctx.fillRect(0, i * bh, size, bh);
    ctx.fillStyle = 'rgba(80, 55, 45, 0.12)';
    ctx.fillRect(0, (i + 1) * bh - 2, size, 2);
  }
  return finalizeTexture(c, { repeatX: 1, repeatY: 1, srgb: true });
}

function createCloudPuffTexture() {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const blobs = [
    [128, 128, 92, 0.88],
    [88, 134, 62, 0.72],
    [168, 132, 64, 0.74],
    [124, 92, 66, 0.72],
    [130, 158, 58, 0.6],
  ];
  for (const [bx, by, br, alpha] of blobs) {
    const g = ctx.createRadialGradient(bx, by - br * 0.15, br * 0.1, bx, by, br);
    g.addColorStop(0, `rgba(255, 250, 242, ${alpha})`);
    g.addColorStop(0.55, `rgba(232, 229, 238, ${alpha * 0.65})`);
    g.addColorStop(1, 'rgba(182, 188, 222, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, { repeatX: 1, repeatY: 1, srgb: true });
}

function createWaterFlowTexture() {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5bb5d8';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 65; i++) {
    const x = hash2D(i, 1.7) * size;
    const y = hash2D(i, 3.3) * size;
    const h = 24 + hash2D(i, 6.2) * 58;
    const w = 3 + hash2D(i, 8.9) * 5;
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, 'rgba(242, 252, 255, 0)');
    grad.addColorStop(0.5, 'rgba(242, 252, 255, 0.55)');
    grad.addColorStop(1, 'rgba(242, 252, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    ctx.fillRect(x, y - size, w, h);
  }
  return finalizeTexture(c, { repeatX: 1, repeatY: 2, srgb: true });
}

function createGlowHaloTexture() {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const g = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.22, 'rgba(220, 245, 255, 0.72)');
  g.addColorStop(0.55, 'rgba(155, 225, 255, 0.22)');
  g.addColorStop(1.0, 'rgba(120, 200, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return finalizeTexture(c, { repeatX: 1, repeatY: 1, srgb: true });
}

export function createMaterialLibrary() {
  const whiteStoneTex = createStoneTexture({ base: '#f0e9d8', mortar: '#d5cab2', weathered: false });
  const warmStoneTex = createStoneTexture({ base: '#e2d6bd', mortar: '#c4b69a', weathered: false });
  const weatheredStoneTex = createStoneTexture({ base: '#cfc6b3', mortar: '#a49a85', weathered: true });
  const copperTex = createCopperTexture();
  const terracottaTex = createTerracottaTexture();
  const rockTex = createRockTexture();
  const woodTex = createWoodTexture();
  const plazaPavingTex = createPlazaPavingTexture();
  const roseWindowTex = createRoseWindowTexture();
  const clockDialTex = createClockDialTexture();
  const envelopeTex = createAirshipEnvelopeTexture();
  const lighthouseTex = createLighthouseStripeTexture();
  const cloudTex = createCloudPuffTexture();
  const waterTex = createWaterFlowTexture();
  const glowTex = createGlowHaloTexture();

  const mats = {
    textures: {
      cloudTex,
      waterTex,
      glowTex,
    },
    whiteStone: new THREE.MeshStandardMaterial({
      map: whiteStoneTex,
      roughness: 0.82,
      metalness: 0.04,
    }),
    warmStone: new THREE.MeshStandardMaterial({
      map: warmStoneTex,
      roughness: 0.86,
      metalness: 0.04,
    }),
    weatheredStone: new THREE.MeshStandardMaterial({
      map: weatheredStoneTex,
      roughness: 0.9,
      metalness: 0.03,
    }),
    darkStone: new THREE.MeshStandardMaterial({
      color: PALETTE.darkStone,
      map: weatheredStoneTex,
      roughness: 0.92,
      metalness: 0.05,
    }),
    copper: new THREE.MeshStandardMaterial({
      map: copperTex,
      roughness: 0.48,
      metalness: 0.35,
    }),
    terracotta: new THREE.MeshStandardMaterial({
      map: terracottaTex,
      roughness: 0.78,
      metalness: 0.06,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: PALETTE.gold,
      emissive: 0x452d08,
      emissiveIntensity: 0.25,
      roughness: 0.26,
      metalness: 0.86,
    }),
    rock: new THREE.MeshStandardMaterial({
      map: rockTex,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true,
    }),
    wood: new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.88,
      metalness: 0.04,
    }),
    woodDark: new THREE.MeshStandardMaterial({
      color: PALETTE.woodDark,
      map: woodTex,
      roughness: 0.9,
      metalness: 0.04,
    }),
    iron: new THREE.MeshStandardMaterial({
      color: PALETTE.ironDark,
      roughness: 0.52,
      metalness: 0.72,
    }),
    moss: new THREE.MeshStandardMaterial({
      color: PALETTE.moss,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    }),
    cypress: new THREE.MeshStandardMaterial({
      color: PALETTE.cypress,
      roughness: 0.88,
      metalness: 0.02,
      flatShading: true,
    }),
    olive: new THREE.MeshStandardMaterial({
      color: PALETTE.olive,
      roughness: 0.88,
      metalness: 0.02,
      flatShading: true,
    }),
    plazaPaving: new THREE.MeshStandardMaterial({
      map: plazaPavingTex,
      roughness: 0.78,
      metalness: 0.08,
    }),
    roseWindow: new THREE.MeshStandardMaterial({
      map: roseWindowTex,
      emissiveMap: roseWindowTex,
      emissive: new THREE.Color(0xffdfa0),
      emissiveIntensity: 1.05,
      roughness: 0.25,
      metalness: 0.1,
    }),
    clockDial: new THREE.MeshStandardMaterial({
      map: clockDialTex,
      roughness: 0.55,
      metalness: 0.12,
    }),
    envelope: new THREE.MeshStandardMaterial({
      map: envelopeTex,
      roughness: 0.74,
      metalness: 0.05,
    }),
    lighthouse: new THREE.MeshStandardMaterial({
      map: lighthouseTex,
      roughness: 0.75,
      metalness: 0.06,
    }),
    crystal: new THREE.MeshPhysicalMaterial({
      color: PALETTE.crystalCyan,
      emissive: PALETTE.crystalEmissive,
      emissiveIntensity: 1.45,
      roughness: 0.14,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.88,
    }),
    orb: new THREE.MeshPhysicalMaterial({
      color: PALETTE.orbCore,
      emissive: 0x9de6ff,
      emissiveIntensity: 1.85,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.92,
    }),
    water: new THREE.MeshStandardMaterial({
      map: waterTex,
      color: PALETTE.water,
      emissive: 0x255c78,
      emissiveIntensity: 0.22,
      roughness: 0.18,
      metalness: 0.12,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    }),
    sanctuaryGlow: new THREE.MeshBasicMaterial({
      color: 0xffc977,
    }),
    lampGlow: new THREE.MeshBasicMaterial({
      color: 0xffe49e,
    }),
    bannerBlue: new THREE.MeshStandardMaterial({
      color: PALETTE.bannerBlue,
      roughness: 0.75,
      side: THREE.DoubleSide,
    }),
    bannerRed: new THREE.MeshStandardMaterial({
      color: PALETTE.bannerRed,
      roughness: 0.75,
      side: THREE.DoubleSide,
    }),
    bannerGold: new THREE.MeshStandardMaterial({
      color: PALETTE.bannerGold,
      roughness: 0.6,
      side: THREE.DoubleSide,
    }),
  };

  return mats;
}
