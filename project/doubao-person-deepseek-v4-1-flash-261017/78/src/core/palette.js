// Palette: procedural canvas textures + shared PBR materials for the whole city.
import * as THREE from 'three';
import { mulberry32, noise2, clamp } from './noise.js';

function canvas2d(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

export function makeGrainTexture() {
  const size = 128;
  const [c, ctx] = canvas2d(size, size);
  const img = ctx.createImageData(size, size);
  const rnd = mulberry32(771);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // tileable value noise + grain
      const n = noise2(x * 0.09, y * 0.09) * 0.55 + rnd() * 0.45;
      const v = Math.floor(118 + n * 74);
      const i = (y * size + x) * 4;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

export function makeGlowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const [c, ctx] = canvas2d(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.25, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Soft cumulus puff with baked top-light / bottom-shade, RGBA with soft alpha.
export function makePuffTexture(seed = 1, cluster = 11) {
  const size = 256;
  const [c, ctx] = canvas2d(size, size);
  const rnd = mulberry32(seed * 977 + 13);
  ctx.clearRect(0, 0, size, size);
  // cluster of blobs: wider at bottom, billowing at top
  for (let i = 0; i < cluster; i++) {
    const t = i / (cluster - 1);
    const cx = size * (0.5 + (rnd() - 0.5) * 0.56 * (0.55 + t * 0.5));
    const cy = size * (0.62 - t * 0.28 + (rnd() - 0.5) * 0.16);
    const r = size * (0.15 + rnd() * 0.16) * (1.05 - t * 0.3);
    const g = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
    g.addColorStop(0, 'rgba(255,255,255,0.62)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.32)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // baked shading clipped to existing alpha
  ctx.globalCompositeOperation = 'source-atop';
  const sg = ctx.createLinearGradient(0, size * 0.16, 0, size * 0.95);
  sg.addColorStop(0, 'rgba(255,251,240,0.72)');
  sg.addColorStop(0.48, 'rgba(250,243,232,0.22)');
  sg.addColorStop(0.78, 'rgba(176,186,226,0.42)');
  sg.addColorStop(1, 'rgba(140,152,205,0.72)');
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeRoseWindowTexture() {
  const size = 512;
  const [c, ctx] = canvas2d(size, size);
  const cx = size / 2;
  const cy = size / 2;
  ctx.fillStyle = '#231f29';
  ctx.fillRect(0, 0, size, size);
  const colors = ['#ffd98a', '#ff9a6c', '#7fd8ff', '#c4a0ff', '#8fe6a6', '#ffe27a', '#ff8fb0', '#8fb8ff'];
  // outer stained ring segments
  for (let i = 0; i < 24; i++) {
    const a0 = (i / 24) * Math.PI * 2;
    const a1 = ((i + 1) / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * 232, cy + Math.sin(a0) * 232);
    ctx.arc(cx, cy, 232, a0, a1);
    ctx.lineTo(cx + Math.cos(a1) * 196, cy + Math.sin(a1) * 196);
    ctx.arc(cx, cy, 196, a1, a0, true);
    ctx.closePath();
    ctx.fillStyle = colors[i % colors.length];
    ctx.globalAlpha = 0.95;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#231f29';
    ctx.lineWidth = 7;
    ctx.stroke();
  }
  // 12 petals
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const a0 = a - Math.PI / 12 + 0.03;
    const a1 = a + Math.PI / 12 - 0.03;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * 70, cy + Math.sin(a0) * 70);
    ctx.arc(cx, cy, 188, a0, a1);
    ctx.arc(cx, cy, 70, a1, a0, true);
    ctx.closePath();
    const grd = ctx.createRadialGradient(cx, cy, 60, cx, cy, 190);
    grd.addColorStop(0, '#fff3c4');
    grd.addColorStop(0.55, colors[(i * 2 + 1) % colors.length]);
    grd.addColorStop(1, colors[(i * 2 + 3) % colors.length]);
    ctx.fillStyle = grd;
    ctx.fill();
    ctx.strokeStyle = '#231f29';
    ctx.lineWidth = 9;
    ctx.stroke();
    // lobe circle at petal head
    const hx = cx + Math.cos(a) * 208;
    const hy = cy + Math.sin(a) * 208;
    ctx.beginPath();
    ctx.arc(hx, hy, 22, 0, Math.PI * 2);
    ctx.fillStyle = colors[(i + 2) % colors.length];
    ctx.fill();
    ctx.strokeStyle = '#231f29';
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  // center rosette
  const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 72);
  cg.addColorStop(0, '#fffbe6');
  cg.addColorStop(0.6, '#ffd77a');
  cg.addColorStop(1, '#ff9d5c');
  ctx.beginPath();
  ctx.arc(cx, cy, 70, 0, Math.PI * 2);
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.strokeStyle = '#231f29';
  ctx.lineWidth = 10;
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function makeClockFaceTexture() {
  const size = 512;
  const [c, ctx] = canvas2d(size, size);
  const cx = size / 2;
  const cy = size / 2;
  ctx.fillStyle = '#f3e8cf';
  ctx.beginPath();
  ctx.arc(cx, cy, 248, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4a3b2c';
  ctx.lineWidth = 14;
  ctx.stroke();
  ctx.strokeStyle = '#7a6446';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 214, 0, Math.PI * 2);
  ctx.stroke();
  // ticks
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const major = i % 5 === 0;
    ctx.strokeStyle = '#3d3024';
    ctx.lineWidth = major ? 8 : 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (major ? 196 : 208), cy + Math.sin(a) * (major ? 196 : 208));
    ctx.lineTo(cx + Math.cos(a) * 232, cy + Math.sin(a) * 232);
    ctx.stroke();
  }
  // roman numerals
  const romans = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  ctx.fillStyle = '#3a2c20';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 54px Georgia, "Times New Roman", serif';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * 152, cy + Math.sin(a) * 152);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(romans[i], 0, 0);
    ctx.restore();
  }
  // center boss
  const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 34);
  g.addColorStop(0, '#ffe29a');
  g.addColorStop(1, '#b98a3a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4a3b2c';
  ctx.lineWidth = 6;
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function makeRainbowTexture() {
  const size = 512;
  const [c, ctx] = canvas2d(size, size);
  const cx = size / 2;
  const cy = size * 0.95;
  const bands = [
    ['rgba(255,90,90,0.55)', 228],
    ['rgba(255,170,80,0.5)', 220],
    ['rgba(255,235,120,0.48)', 212],
    ['rgba(140,230,140,0.46)', 204],
    ['rgba(110,200,255,0.46)', 196],
    ['rgba(150,140,255,0.42)', 188],
  ];
  ctx.lineCap = 'round';
  for (const [col, r] of bands) {
    ctx.strokeStyle = col;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPalette() {
  const rnd = mulberry32(20261221);
  const grain = makeGrainTexture();

  const std = (hex, opts = {}) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.86,
      metalness: 0.0,
      vertexColors: true,
      ...opts,
    });

  const stoneOpts = { bumpMap: grain, bumpScale: 0.22 };
  const M = {};

  // stones
  M.stoneLight = std(0xf4ecdc, stoneOpts);
  M.stoneCream = std(0xe8dcc3, stoneOpts);
  M.stoneWarm = std(0xd9c7a5, stoneOpts);
  M.stoneShade = std(0xb7a587, stoneOpts);
  M.stoneDark = std(0x8d7d68, stoneOpts);
  M.paveLight = std(0xdcd0b8, { ...stoneOpts, roughness: 0.9 });
  M.paveWarm = std(0xc9b592, { ...stoneOpts, roughness: 0.92 });
  M.paveDark = std(0x9b8a70, { ...stoneOpts, roughness: 0.93 });

  // copper / metal
  M.roofCopper = std(0x3f9484, { roughness: 0.55, metalness: 0.35 });
  M.roofCopperDark = std(0x2f7268, { roughness: 0.58, metalness: 0.35 });
  M.roofCopperLight = std(0x66b8a4, { roughness: 0.5, metalness: 0.32 });
  M.gold = std(0xe8b552, { roughness: 0.26, metalness: 0.92 });
  M.goldSoft = std(0xf0cd80, { roughness: 0.45, metalness: 0.65 });
  M.bronze = std(0x9a7048, { roughness: 0.42, metalness: 0.7 });
  M.iron = std(0x4b4a55, { roughness: 0.55, metalness: 0.62 });

  // terracotta & wood
  M.terracotta = std(0xb85f42, { roughness: 0.78 });
  M.terracottaDark = std(0x94462f, { roughness: 0.8 });
  M.terracottaLight = std(0xd07b55, { roughness: 0.76 });
  M.wood = std(0x9a6c45, { roughness: 0.88 });
  M.woodDark = std(0x6c4b30, { roughness: 0.9 });
  M.woodLight = std(0xc59c6c, { roughness: 0.85 });
  M.woodPale = std(0xdcbf94, { roughness: 0.85 });

  // windows / emissive
  M.windowLit = std(0xffd590, {
    emissive: 0xffb65e,
    emissiveIntensity: 1.35,
    roughness: 0.5,
  });
  M.windowDim = std(0xd7a66e, {
    emissive: 0xc98a4a,
    emissiveIntensity: 0.55,
    roughness: 0.5,
  });
  M.windowDark = std(0x2c3242, { roughness: 0.35, metalness: 0.25 });
  M.darkVoid = std(0x1a1820, { roughness: 1.0 });

  // foliage & flowers
  M.leafCypress = std(0x3f6947, { roughness: 0.9 });
  M.leafOlive = std(0x7e9062, { roughness: 0.88 });
  M.leafVine = std(0x598849, { roughness: 0.9 });
  M.leafBright = std(0x77a55b, { roughness: 0.88 });
  M.grassMoss = std(0x7c9a5a, { roughness: 0.95 });
  M.flowerPink = std(0xe48ca8, { roughness: 0.8, emissive: 0x5a2030, emissiveIntensity: 0.15 });
  M.flowerYellow = std(0xf1cf6c, { roughness: 0.8 });
  M.flowerWhite = std(0xf6f0e4, { roughness: 0.8 });
  M.flowerRed = std(0xc9545a, { roughness: 0.8 });
  M.grape = std(0x6a4a84, { roughness: 0.7 });

  // cloth
  M.clothRed = std(0xb43a40, { roughness: 0.85, side: THREE.DoubleSide });
  M.clothTeal = std(0x2f8c8c, { roughness: 0.85, side: THREE.DoubleSide });
  M.clothYellow = std(0xe2b33f, { roughness: 0.85, side: THREE.DoubleSide });
  M.clothBlue = std(0x3e5d9c, { roughness: 0.85, side: THREE.DoubleSide });
  M.clothCream = std(0xf2e6cc, { roughness: 0.85, side: THREE.DoubleSide });
  M.clothPurple = std(0x7a4f96, { roughness: 0.85, side: THREE.DoubleSide });

  // water simple (pools) & crystal fallback
  M.waterSimple = new THREE.MeshStandardMaterial({
    color: 0x63c3d6,
    roughness: 0.12,
    metalness: 0.05,
    transparent: true,
    opacity: 0.82,
  });
  M.iceBlue = new THREE.MeshStandardMaterial({
    color: 0xa8dcff,
    emissive: 0x4f9fe0,
    emissiveIntensity: 0.7,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.86,
  });
  M.emberWarm = std(0xffd28a, { emissive: 0xffa94a, emissiveIntensity: 1.6, roughness: 0.6 });

  // texture set
  const textures = {
    grain,
    rose: makeRoseWindowTexture(),
    clock: makeClockFaceTexture(),
    glow: makeGlowTexture(),
    glowWarm: makeGlowTexture('rgba(255,236,190,1)', 'rgba(255,200,120,0)'),
    glowBlue: makeGlowTexture('rgba(210,240,255,1)', 'rgba(120,190,255,0)'),
    puffs: [makePuffTexture(1, 11), makePuffTexture(2, 9), makePuffTexture(3, 13)],
    rainbow: makeRainbowTexture(),
  };

  // rose window material using texture
  M.rose = new THREE.MeshStandardMaterial({
    map: textures.rose,
    emissiveMap: textures.rose,
    emissive: 0xffffff,
    emissiveIntensity: 0.95,
    roughness: 0.4,
    metalness: 0.0,
  });
  M.rose.userData.noVertexColor = true;

  // mark non shadow casting materials
  for (const k of ['windowLit', 'windowDim', 'rose', 'emberWarm']) M[k].userData.noCast = true;

  return { M, textures, rnd };
}

export function tint(v, warm = 0) {
  // v = luminance multiplier, warm shifts red/blue
  return [clamp(v + warm * 0.04, 0, 1.4), clamp(v, 0, 1.4), clamp(v - warm * 0.04, 0, 1.4)];
}