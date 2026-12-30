// Procedural Canvas2D texture generators (zero external images!)

import { createRng, fbm2D, TAU } from './math.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function uploadTex(gl, canvas, repeat = true, mipmap = true) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  if (mipmap) {
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  } else {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

// 1. Ashlar limestone blocks with warm grain, subtle weathering & moss hint
function genStoneCanvas(size = 256) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rng = createRng(42);
  ctx.fillStyle = '#ede6d8';
  ctx.fillRect(0, 0, size, size);
  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const w = size / cols;
    const offset = (r % 2) * (w * 0.5);
    for (let k = -1; k <= cols; k++) {
      const x = k * w + offset;
      const y = r * rowH;
      const tone = 224 + Math.floor((rng() - 0.5) * 20);
      const gTone = tone - 7 + Math.floor((rng() - 0.5) * 6);
      const bTone = tone - 18 + Math.floor((rng() - 0.5) * 6);
      ctx.fillStyle = `rgb(${tone},${gTone},${bTone})`;
      ctx.fillRect(x + 1.5, y + 1.5, w - 3, rowH - 3);
      // Soft inner bevel highlight
      ctx.fillStyle = 'rgba(255,250,240,0.22)';
      ctx.fillRect(x + 2, y + 2, w - 4, 2);
      // Subtle mortar shadow
      ctx.strokeStyle = 'rgba(128,116,100,0.42)';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(x + 0.8, y + 0.8, w - 1.6, rowH - 1.6);
    }
  }
  // Fine mineral grain speckles
  for (let i = 0; i < 2400; i++) {
    const x = rng() * size, y = rng() * size;
    const a = 0.04 + rng() * 0.06;
    ctx.fillStyle = rng() > 0.5 ? `rgba(110,98,84,${a})` : `rgba(255,252,245,${a})`;
    ctx.fillRect(x, y, 2, 2);
  }
  return c;
}

// 2. Verdigris copper shingle tiles with warm patina veins
function genCopperCanvas(size = 256) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rng = createRng(77);
  ctx.fillStyle = '#477e78';
  ctx.fillRect(0, 0, size, size);
  const rows = 10, cols = 8;
  const rh = size / rows, cw = size / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * cw * 0.5;
    for (let k = -1; k <= cols; k++) {
      const x = k * cw + off;
      const y = r * rh;
      const v = rng();
      const rr = Math.floor(62 + v * 36);
      const gg = Math.floor(126 + v * 34);
      const bb = Math.floor(118 + v * 28);
      ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
      ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2);
      // Horizontal shingle overlap shadow
      ctx.fillStyle = 'rgba(20,52,48,0.42)';
      ctx.fillRect(x, y + rh - 2.5, cw, 2.5);
      // Bronze/gold oxidized edge glint
      ctx.fillStyle = 'rgba(182,162,110,0.22)';
      ctx.fillRect(x + 1, y + 1, cw - 2, 1.5);
    }
  }
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = rng() > 0.35 ? 'rgba(98,178,165,0.12)' : 'rgba(180,145,86,0.12)';
    ctx.fillRect(rng() * size, rng() * size, 3 + rng() * 5, 2 + rng() * 4);
  }
  return c;
}

// 3. Stratified weathered cliff rock with horizontal seams & fissures
function genRockCanvas(size = 256) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const ny = y / size;
    const strata = Math.sin(ny * TAU * 7.0) * 0.5 + Math.sin(ny * TAU * 15.0 + 1.4) * 0.28;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const n1 = fbm2D(nx * 6.0, ny * 12.0, 4, 211);
      const n2 = fbm2D(nx * 18.0 + 3.1, ny * 6.0, 3, 307);
      const crack = Math.abs(n2 - 0.5) < 0.045 ? -0.22 : 0.0;
      const v = 0.72 + strata * 0.14 + (n1 - 0.5) * 0.34 + crack;
      const idx = (y * size + x) * 4;
      img.data[idx + 0] = Math.min(255, Math.max(0, Math.floor(v * 212)));
      img.data[idx + 1] = Math.min(255, Math.max(0, Math.floor(v * 198)));
      img.data[idx + 2] = Math.min(255, Math.max(0, Math.floor(v * 184)));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// 4. Weathered timber planks
function genWoodCanvas(size = 256) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rng = createRng(99);
  const planks = 6;
  const pw = size / planks;
  for (let i = 0; i < planks; i++) {
    const x = i * pw;
    const base = 148 + Math.floor((rng() - 0.5) * 28);
    ctx.fillStyle = `rgb(${base + 14},${base - 6},${base - 30})`;
    ctx.fillRect(x, 0, pw, size);
    // Grain streaks
    for (let g = 0; g < 18; g++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(65,42,24,0.16)' : 'rgba(218,190,152,0.14)';
      ctx.fillRect(x + rng() * pw, 0, 1 + rng() * 2.5, size);
    }
    ctx.fillStyle = 'rgba(42,28,16,0.55)';
    ctx.fillRect(x, 0, 2, size);
  }
  return c;
}

// 5. Ceremonial Plaza radial star mosaic
function genPlazaCanvas(size = 512) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const half = size * 0.5;
  ctx.fillStyle = '#ece3d2';
  ctx.fillRect(0, 0, size, size);

  // Concentric marble rings
  const rings = [
    [0.98, '#dfd4be'],
    [0.90, '#c8b691'],
    [0.86, '#efe7d8'],
    [0.72, '#5a8384'],
    [0.67, '#efe7d8'],
    [0.50, '#d8ccb6'],
    [0.45, '#b6975d'],
    [0.41, '#efe7d8'],
  ];
  for (const [r, col] of rings) {
    ctx.beginPath();
    ctx.arc(half, half, half * r, 0, TAU);
    ctx.fillStyle = col;
    ctx.fill();
  }
  // Radial spokes
  ctx.save();
  ctx.translate(half, half);
  for (let i = 0; i < 16; i++) {
    ctx.rotate(TAU / 16);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(half * 0.88, -3);
    ctx.lineTo(half * 0.88, 3);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(182,151,93,0.68)' : 'rgba(75,115,118,0.42)';
    ctx.fill();
  }
  // Central 8-pointed gilded compass star
  for (let layer = 0; layer < 2; layer++) {
    const rot = layer * (Math.PI / 8);
    const outer = layer === 0 ? half * 0.36 : half * 0.25;
    const inner = layer === 0 ? half * 0.13 : half * 0.10;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = rot + (i / 16) * TAU;
      const r = i % 2 === 0 ? outer : inner;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = layer === 0 ? '#c9a054' : '#f2da9a';
    ctx.fill();
    ctx.strokeStyle = '#7e602e';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, half * 0.065, 0, TAU);
  ctx.fillStyle = '#5eb6d6';
  ctx.fill();
  ctx.restore();
  return c;
}

// 6. Gothic stained glass rose window texture
function genRoseWindowCanvas(size = 512) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const h = size * 0.5;
  ctx.fillStyle = '#241f1c';
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(h, h, h * 0.05, h, h, h * 0.94);
  grad.addColorStop(0.0, '#fff2b2');
  grad.addColorStop(0.28, '#ffbe58');
  grad.addColorStop(0.55, '#d65d4f');
  grad.addColorStop(0.78, '#3f76c4');
  grad.addColorStop(1.0, '#2a4d7d');
  ctx.beginPath();
  ctx.arc(h, h, h * 0.94, 0, TAU);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.save();
  ctx.translate(h, h);
  // Stained glass petals
  for (let i = 0; i < 12; i++) {
    ctx.rotate(TAU / 12);
    ctx.beginPath();
    ctx.arc(h * 0.56, 0, h * 0.16, 0, TAU);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,214,112,0.88)' : 'rgba(92,192,232,0.86)';
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#3c3630';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(h * 0.94, 0);
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#2d2824';
    ctx.stroke();
  }
  // Concentric stone tracery rings
  for (const r of [0.24, 0.42, 0.72, 0.90, 0.96]) {
    ctx.beginPath();
    ctx.arc(0, 0, h * r, 0, TAU);
    ctx.lineWidth = r > 0.85 ? 16 : 9;
    ctx.strokeStyle = '#3a342e';
    ctx.stroke();
  }
  ctx.restore();
  return c;
}

// 7. Ornate brass-and-ivory clock face
function genClockCanvas(size = 256) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const h = size * 0.5;
  ctx.fillStyle = '#25354f';
  ctx.fillRect(0, 0, size, size);

  ctx.beginPath();
  ctx.arc(h, h, h * 0.92, 0, TAU);
  ctx.fillStyle = '#f3ead4';
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#b98f4a';
  ctx.stroke();

  ctx.save();
  ctx.translate(h, h);
  ctx.beginPath();
  ctx.arc(0, 0, h * 0.68, 0, TAU);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#3a4a63';
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * h * 0.68, Math.sin(a) * h * 0.68);
    ctx.lineTo(Math.cos(a) * h * 0.84, Math.sin(a) * h * 0.84);
    ctx.lineWidth = i % 3 === 0 ? 7 : 3.5;
    ctx.strokeStyle = '#273142';
    ctx.stroke();
  }
  // Clock hands (~4:10 late afternoon!)
  ctx.strokeStyle = '#2b2620';
  ctx.lineCap = 'round';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(0.35) * h * 0.44, Math.sin(0.35) * h * 0.44);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(-0.62) * h * 0.62, Math.sin(-0.62) * h * 0.62);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, TAU);
  ctx.fillStyle = '#c49648';
  ctx.fill();
  ctx.restore();
  return c;
}

// 8. Soft radial cloud/mist puff sprite
function genPuffCanvas(size = 128) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const h = size * 0.5;
  const g = ctx.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.82)');
  g.addColorStop(0.68, 'rgba(255,255,255,0.28)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

export function createTextures(gl) {
  return {
    stone: uploadTex(gl, genStoneCanvas(256), true, true),
    copper: uploadTex(gl, genCopperCanvas(256), true, true),
    rock: uploadTex(gl, genRockCanvas(256), true, true),
    wood: uploadTex(gl, genWoodCanvas(256), true, true),
    plaza: uploadTex(gl, genPlazaCanvas(512), false, true),
    rose: uploadTex(gl, genRoseWindowCanvas(512), false, true),
    clock: uploadTex(gl, genClockCanvas(256), false, true),
    puff: uploadTex(gl, genPuffCanvas(128), false, false),
  };
}
