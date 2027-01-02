/**
 * Procedural 3D-Noise Planet & Ring Texture Generator
 * Pure offscreen Canvas 2D synthesis — zero external assets, zero Three.js import coupling.
 * All equirectangular maps sample 3D noise on the unit sphere (sin(phi)cos(theta), cos(phi), sin(phi)sin(theta))
 * for mathematically seamless longitude wrapping and polar-artifact-free rendering.
 */

// ============================================================================
// Core Deterministic PRNG, Fast 3D Quintic Noise & Color Utilities
// ============================================================================

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds a deterministic 512-entry Uint8Array permutation table paired with
 * a cache-hot Float32Array lattice value table in [-1, 1] for fast C2-smooth 3D noise.
 */
function createNoiseTable(seed) {
  const rand = mulberry32(seed);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = (rand() * (i + 1)) | 0;
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  const perm = new Uint8Array(512);
  const val = new Float32Array(512);
  for (let i = 0; i < 512; i++) {
    const v = p[i & 255];
    perm[i] = v;
    val[i] = v / 127.5 - 1.0;
  }
  return { perm, val };
}

/**
 * Fast C2-continuous 3D quintic lattice noise in [-1, 1].
 */
function noise3D(table, x, y, z) {
  const perm = table.perm;
  const val = table.val;

  const xi = x >= 0 ? x | 0 : (x | 0) - (x !== (x | 0) ? 1 : 0);
  const yi = y >= 0 ? y | 0 : (y | 0) - (y !== (y | 0) ? 1 : 0);
  const zi = z >= 0 ? z | 0 : (z | 0) - (z !== (z | 0) ? 1 : 0);

  const X = xi & 255;
  const Y = yi & 255;
  const Z = zi & 255;

  const xf = x - xi;
  const yf = y - yi;
  const zf = z - zi;

  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
  const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const w = zf * zf * zf * (zf * (zf * 6 - 15) + 10);

  const A = perm[X] + Y;
  const AA = perm[A] + Z;
  const AB = perm[A + 1] + Z;
  const B = perm[X + 1] + Y;
  const BA = perm[B] + Z;
  const BB = perm[B + 1] + Z;

  const x1 = val[AA];
  const x2 = val[BA];
  const y1 = x1 + u * (x2 - x1);

  const x3 = val[AB];
  const x4 = val[BB];
  const y2 = x3 + u * (x4 - x3);

  const z1 = y1 + v * (y2 - y1);

  const x5 = val[AA + 1];
  const x6 = val[BA + 1];
  const y3 = x5 + u * (x6 - x5);

  const x7 = val[AB + 1];
  const x8 = val[BB + 1];
  const y4 = x7 + u * (x8 - x7);

  const z2 = y3 + v * (y4 - y3);

  return z1 + w * (z2 - z1);
}

/**
 * Normalized multi-octave 3D fractional Brownian motion with inter-octave
 * 3D orthonormal rotation to guarantee full isotropy (zero grid alignment).
 */
function fbm3D(table, x, y, z, octaves = 4, lacunarity = 2.07, gain = 0.5) {
  let sum = 0;
  let amp = 1.0;
  let norm = 0;
  let px = x;
  let py = y;
  let pz = z;

  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3D(table, px, py, pz);
    norm += amp;
    // Rotate & scale for next octave (orthonormal rotation eliminates axis bias)
    const nx = (0.8 * px - 0.48 * py + 0.36 * pz) * lacunarity + 17.3;
    const ny = (0.6 * px + 0.64 * py - 0.48 * pz) * lacunarity - 11.7;
    const nz = (0.0 * px + 0.6 * py + 0.8 * pz) * lacunarity + 23.1;
    px = nx;
    py = ny;
    pz = nz;
    amp *= gain;
  }
  return sum / norm;
}

/**
 * Ridged multifractal 3D noise in [0, 1] for mountain ranges, solar filaments, and scarps.
 */
function ridged3D(table, x, y, z, octaves = 3, lacunarity = 2.12, gain = 0.5) {
  let sum = 0;
  let amp = 0.5;
  let weight = 1.0;
  let norm = 0;
  let px = x;
  let py = y;
  let pz = z;

  for (let i = 0; i < octaves; i++) {
    let n = 1.0 - Math.abs(noise3D(table, px, py, pz));
    n *= n;
    n *= weight;
    weight = n < 0 ? 0 : n > 1 ? 1 : n;
    sum += n * amp;
    norm += amp;
    const nx = (0.8 * px - 0.48 * py + 0.36 * pz) * lacunarity + 13.7;
    const ny = (0.6 * px + 0.64 * py - 0.48 * pz) * lacunarity + 7.1;
    const nz = (0.0 * px + 0.6 * py + 0.8 * pz) * lacunarity - 19.3;
    px = nx;
    py = ny;
    pz = nz;
    amp *= gain;
  }
  return sum / norm;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : (v + 0.5) | 0;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function createCanvas(width, height) {
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height);
  }
  throw new Error('Canvas environment is not available.');
}

function hexToRgb(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/**
 * Builds a 256-entry RGB lookup table (Uint8Array of length 768) from sorted stops.
 */
function buildColorLUT(stops) {
  const parsed = stops.map(([pos, hex]) => [pos, hexToRgb(hex)]);
  const lut = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let s0 = parsed[0];
    let s1 = parsed[parsed.length - 1];
    for (let k = 0; k < parsed.length - 1; k++) {
      if (t >= parsed[k][0] && t <= parsed[k + 1][0]) {
        s0 = parsed[k];
        s1 = parsed[k + 1];
        break;
      }
    }
    const span = s1[0] - s0[0];
    const f = span > 1e-6 ? clamp01((t - s0[0]) / span) : 0;
    const o = i * 3;
    lut[o] = clamp255(lerp(s0[1][0], s1[1][0], f));
    lut[o + 1] = clamp255(lerp(s0[1][1], s1[1][1], f));
    lut[o + 2] = clamp255(lerp(s0[1][2], s1[1][2], f));
  }
  return lut;
}

/**
 * Precomputes longitude trigonometry for fast inner-loop unit sphere traversal.
 */
function buildLonTrig(width) {
  const cosTheta = new Float32Array(width);
  const sinTheta = new Float32Array(width);
  const thetaArr = new Float32Array(width);
  const twoPi = Math.PI * 2;
  for (let x = 0; x < width; x++) {
    const theta = ((x + 0.5) / width) * twoPi;
    thetaArr[x] = theta;
    cosTheta[x] = Math.cos(theta);
    sinTheta[x] = Math.sin(theta);
  }
  return { cosTheta, sinTheta, thetaArr };
}

/**
 * Generates deterministic spherical craters with precomputed orthonormal tangent frames
 * for rayed ejecta and scanline-bucket culling (zero polar distortion, zero seam).
 */
function createSphericalCraters(seed, count, opts = {}) {
  const rand = mulberry32(seed);
  const minR = opts.minR ?? 0.018;
  const maxR = opts.maxR ?? 0.21;
  const power = opts.power ?? 3.1;
  const rayCount = opts.rayedCount ?? 7;
  const craters = [];

  for (let i = 0; i < count; i++) {
    const cy = rand() * 2 - 1;
    const sinPhi = Math.sqrt(Math.max(0, 1 - cy * cy));
    const theta = rand() * Math.PI * 2;
    const cx = sinPhi * Math.cos(theta);
    const cz = sinPhi * Math.sin(theta);
    const phi = Math.acos(cy);

    const isHero = i < 4;
    const rad = isHero
      ? lerp(maxR * 0.62, maxR, rand())
      : minR + Math.pow(rand(), power) * (maxR - minR);

    const hasRays = i < rayCount && rad > minR * 1.45;
    const ejectaMult = hasRays ? lerp(2.6, 3.9, rand()) : 1.38;
    const maxChord = rad * ejectaMult;
    const maxPhiSpan = Math.min(Math.PI, maxChord * 1.12);

    let ux = 0, uy = 1, uz = 0;
    if (Math.abs(cy) > 0.9) {
      ux = 1; uy = 0; uz = 0;
    }
    let tx = uy * cz - uz * cy;
    let ty = uz * cx - ux * cz;
    let tz = ux * cy - uy * cx;
    const tLen = Math.hypot(tx, ty, tz) || 1;
    tx /= tLen; ty /= tLen; tz /= tLen;

    const bx = cy * tz - cz * ty;
    const by = cz * tx - cx * tz;
    const bz = cx * ty - cy * tx;

    craters.push({
      cx, cy, cz,
      phi,
      rad,
      invRad: 1 / rad,
      maxChordSq: maxChord * maxChord,
      maxPhiSpan,
      depth: lerp(0.58, 1.0, rand()) * (0.48 + Math.min(1, rad * 4.5) * 0.52),
      rimHeight: lerp(0.35, 0.62, rand()),
      hasPeak: rad > 0.085 && rand() > 0.25,
      hasRays,
      rayFreq: 5 + ((rand() * 7) | 0),
      rayPhase: rand() * Math.PI * 2,
      rayStrength: hasRays ? lerp(0.45, 0.82, rand()) : 0,
      tx, ty, tz,
      bx, by, bz,
      age: rand(),
    });
  }
  return craters;
}

/**
 * Evaluates all scanline-active craters at unit normal (nx, ny, nz).
 */
function evalCratersAt(activeCraters, nx, ny, nz, out) {
  let heightDelta = 0;
  let colorDelta = 0;
  let ejectaBright = 0;

  for (let i = 0; i < activeCraters.length; i++) {
    const c = activeCraters[i];
    const dx = nx - c.cx;
    const dy = ny - c.cy;
    const dz = nz - c.cz;
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq >= c.maxChordSq) continue;

    const u = Math.sqrt(dSq) * c.invRad;
    const freshness = 1.0 - c.age * 0.42;

    if (u < 0.82) {
      const b = u / 0.82;
      const bowl = -(1.0 - b * b) * c.depth;
      heightDelta += bowl;
      colorDelta += bowl * 0.3 * freshness;
      if (c.hasPeak && u < 0.24) {
        const p = 1.0 - u / 0.24;
        const peak = p * p * c.depth * 0.44;
        heightDelta += peak;
        colorDelta += peak * 0.38;
      }
    }

    if (u >= 0.72 && u < 1.38) {
      const dr = (u - 0.96) / 0.17;
      const rim = Math.exp(-dr * dr) * c.rimHeight;
      heightDelta += rim;
      colorDelta += rim * 0.55 * freshness;
    }

    if (c.hasRays && u >= 0.85) {
      const dot = nx * c.cx + ny * c.cy + nz * c.cz;
      const vx = nx - c.cx * dot;
      const vy = ny - c.cy * dot;
      const vz = nz - c.cz * dot;
      const ang = Math.atan2(
        vx * c.bx + vy * c.by + vz * c.bz,
        vx * c.tx + vy * c.ty + vz * c.tz
      );
      const r1 = 0.5 + 0.5 * Math.sin(ang * c.rayFreq + c.rayPhase);
      const r2 = 0.5 + 0.5 * Math.cos(ang * (c.rayFreq * 2 - 3) - c.rayPhase * 1.3);
      const rayPat = Math.pow(r1 * 0.65 + r2 * 0.35, 3.0);
      const falloff = Math.exp(-(u - 0.9) * 0.88);
      ejectaBright += rayPat * falloff * c.rayStrength;
    }
  }

  out.heightDelta = heightDelta;
  out.colorDelta = colorDelta;
  out.ejectaBright = ejectaBright;
}

// ============================================================================
// 1. SUN — Photosphere & Radial Corona Glow Sprite
// ============================================================================

export function generateSunCanvas() {
  const width = 640;
  const height = 320;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(width, height);
  const data = img.data;

  const noiseA = createNoiseTable(1001);
  const noiseB = createNoiseTable(1009);
  const noiseSpot = createNoiseTable(1021);
  const { cosTheta, sinTheta } = buildLonTrig(width);

  const lut = buildColorLUT([
    [0.0, '#3a0a00'],
    [0.12, '#8b2100'],
    [0.26, '#b83200'],
    [0.48, '#f56a00'],
    [0.72, '#ffae1a'],
    [0.88, '#ffe074'],
    [1.0, '#fff4c4'],
  ]);

  let idx = 0;
  for (let y = 0; y < height; y++) {
    const phi = ((y + 0.5) / height) * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const absLat = Math.abs(cosPhi);
    const spotBelt =
      smoothstep(0.1, 0.24, absLat) * (1.0 - smoothstep(0.46, 0.66, absLat));

    for (let x = 0; x < width; x++) {
      const nx = sinPhi * cosTheta[x];
      const ny = cosPhi;
      const nz = sinPhi * sinTheta[x];

      // Domain warp for fierce churning plasma convection
      const wx = fbm3D(noiseA, nx * 3.4, ny * 3.4, nz * 3.4, 2) * 0.38;
      const wy = fbm3D(noiseA, nx * 3.4 + 5.2, ny * 3.4 + 1.3, nz * 3.4, 2) * 0.38;
      const wz = fbm3D(noiseA, nx * 3.4 - 2.4, ny * 3.4, nz * 3.4 + 4.7, 2) * 0.38;

      const sx = nx + wx;
      const sy = ny + wy;
      const sz = nz + wz;

      // Boiling solar granulation + incandescent magnetic filaments
      const plasma = fbm3D(noiseB, sx * 6.0, sy * 6.0, sz * 6.0, 4, 2.08, 0.55);
      const granules = ridged3D(noiseA, sx * 13.0, sy * 13.0, sz * 13.0, 2, 2.15, 0.5);

      let heat = 0.52 + plasma * 0.44 + (granules - 0.42) * 0.42;
      heat += Math.pow(clamp01(granules), 3.0) * 0.22;

      // Sunspot umbra/penumbra clusters + bright surrounding active faculae
      if (spotBelt > 0.01) {
        const sn = fbm3D(
          noiseSpot,
          nx * 4.8 + wx * 0.7,
          ny * 4.8 + wy * 0.7,
          nz * 4.8 + wz * 0.7,
          2
        );
        const spotSignal = sn * spotBelt;
        if (spotSignal > 0.36) {
          const penumbra = smoothstep(0.36, 0.47, spotSignal);
          const umbra = smoothstep(0.48, 0.62, spotSignal);
          heat -= penumbra * 0.36 + umbra * 0.34;
        } else if (spotSignal > 0.2) {
          heat += smoothstep(0.2, 0.35, spotSignal) * 0.22;
        }
      }

      const ci = clamp255(clamp01(heat) * 255) * 3;
      data[idx++] = lut[ci];
      data[idx++] = lut[ci + 1];
      data[idx++] = lut[ci + 2];
      data[idx++] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function generateSunGlowCanvas() {
  const size = 512;
  const half = size * 0.5;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  // Smooth multi-stop radial corona fading cleanly to rgba(255, 130, 20, 0) before border
  const outer = ctx.createRadialGradient(half, half, 0, half, half, half - 4);
  outer.addColorStop(0.0, 'rgba(255, 253, 236, 1.0)');
  outer.addColorStop(0.09, 'rgba(255, 242, 192, 0.96)');
  outer.addColorStop(0.19, 'rgba(255, 206, 102, 0.76)');
  outer.addColorStop(0.32, 'rgba(255, 152, 38, 0.44)');
  outer.addColorStop(0.49, 'rgba(244, 108, 20, 0.19)');
  outer.addColorStop(0.68, 'rgba(235, 92, 16, 0.065)');
  outer.addColorStop(0.84, 'rgba(255, 130, 20, 0.015)');
  outer.addColorStop(0.95, 'rgba(255, 130, 20, 0.002)');
  outer.addColorStop(1.0, 'rgba(255, 130, 20, 0.0)');

  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, size, size);

  // Subtle organic solar corona streamers fading well inside edge
  const rand = mulberry32(1087);
  ctx.save();
  ctx.translate(half, half);
  ctx.globalCompositeOperation = 'lighter';
  const rayCount = 20;
  for (let i = 0; i < rayCount; i++) {
    const angle = (i / rayCount) * Math.PI * 2 + (rand() - 0.5) * 0.22;
    const len = lerp(half * 0.58, half * 0.91, rand());
    const spread = lerp(0.06, 0.16, rand());
    const alpha = lerp(0.025, 0.065, rand());

    ctx.save();
    ctx.rotate(angle);
    const rayGrad = ctx.createRadialGradient(0, 0, half * 0.08, 0, 0, len);
    rayGrad.addColorStop(0.0, `rgba(255, 224, 136, ${alpha * 1.4})`);
    rayGrad.addColorStop(0.42, `rgba(255, 162, 48, ${alpha})`);
    rayGrad.addColorStop(0.8, `rgba(255, 130, 20, ${alpha * 0.2})`);
    rayGrad.addColorStop(1.0, 'rgba(255, 130, 20, 0)');

    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, len, -spread, spread);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Hot white-gold inner photosphere bloom
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, half * 0.36);
  core.addColorStop(0.0, 'rgba(255, 255, 245, 0.85)');
  core.addColorStop(0.35, 'rgba(255, 232, 154, 0.42)');
  core.addColorStop(0.75, 'rgba(255, 178, 64, 0.1)');
  core.addColorStop(1.0, 'rgba(255, 130, 20, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, half * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  return canvas;
}

// ============================================================================
// 2. MERCURY — Cratered Silicate Regolith + Bump Map
// ============================================================================

export function generateMercuryCanvas() {
  const width = 512;
  const height = 256;
  const mapCanvas = createCanvas(width, height);
  const bumpCanvas = createCanvas(width, height);
  const mapCtx = mapCanvas.getContext('2d');
  const bumpCtx = bumpCanvas.getContext('2d');
  const mapImg = mapCtx.createImageData(width, height);
  const bumpImg = bumpCtx.createImageData(width, height);
  const mData = mapImg.data;
  const bData = bumpImg.data;

  const noiseA = createNoiseTable(2003);
  const noiseB = createNoiseTable(2017);
  const craters = createSphericalCraters(2029, 108, {
    minR: 0.017,
    maxR: 0.21,
    power: 3.1,
    rayedCount: 8,
  });

  const lut = buildColorLUT([
    [0.0, '#44403c'],
    [0.2, '#5f5a55'],
    [0.48, '#7e7871'],
    [0.74, '#a0988e'],
    [0.9, '#b9b1a7'],
    [1.0, '#d4cdc3'],
  ]);

  const { cosTheta, sinTheta } = buildLonTrig(width);
  const craterOut = { heightDelta: 0, colorDelta: 0, ejectaBright: 0 };
  const rowCraters = [];

  let idx = 0;
  for (let y = 0; y < height; y++) {
    const phi = ((y + 0.5) / height) * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    rowCraters.length = 0;
    for (let i = 0; i < craters.length; i++) {
      if (Math.abs(phi - craters[i].phi) <= craters[i].maxPhiSpan) {
        rowCraters.push(craters[i]);
      }
    }

    for (let x = 0; x < width; x++) {
      const nx = sinPhi * cosTheta[x];
      const ny = cosPhi;
      const nz = sinPhi * sinTheta[x];

      const broad = fbm3D(noiseA, nx * 3.1, ny * 3.1, nz * 3.1, 4, 2.08, 0.54);
      const grit = fbm3D(noiseB, nx * 14.0, ny * 14.0, nz * 14.0, 2);
      const scarps = ridged3D(noiseB, nx * 5.6, ny * 5.6, nz * 5.6, 2);

      evalCratersAt(rowCraters, nx, ny, nz, craterOut);

      const albedo = clamp01(
        0.48 +
          broad * 0.42 +
          grit * 0.11 +
          (scarps - 0.44) * 0.14 +
          craterOut.colorDelta * 0.82 +
          craterOut.ejectaBright * 0.52
      );
      const ci = clamp255(albedo * 255) * 3;
      mData[idx] = lut[ci];
      mData[idx + 1] = lut[ci + 1];
      mData[idx + 2] = lut[ci + 2];
      mData[idx + 3] = 255;

      const bump = clamp255(
        (0.5 +
          broad * 0.18 +
          grit * 0.08 +
          (scarps - 0.44) * 0.14 +
          craterOut.heightDelta * 0.48) *
          255
      );
      bData[idx] = bump;
      bData[idx + 1] = bump;
      bData[idx + 2] = bump;
      bData[idx + 3] = 255;
      idx += 4;
    }
  }

  mapCtx.putImageData(mapImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);
  return { map: mapCanvas, bumpMap: bumpCanvas };
}

// ============================================================================
// 3. VENUS — Dense Sulfuric Chevron Cloud Bands + Soft Bump Map
// ============================================================================

export function generateVenusCanvas() {
  const width = 640;
  const height = 320;
  const mapCanvas = createCanvas(width, height);
  const bumpCanvas = createCanvas(width, height);
  const mapCtx = mapCanvas.getContext('2d');
  const bumpCtx = bumpCanvas.getContext('2d');
  const mapImg = mapCtx.createImageData(width, height);
  const bumpImg = bumpCtx.createImageData(width, height);
  const mData = mapImg.data;
  const bData = bumpImg.data;

  const noiseA = createNoiseTable(3001);
  const noiseB = createNoiseTable(3019);
  const { cosTheta, sinTheta } = buildLonTrig(width);

  const lut = buildColorLUT([
    [0.0, '#9c6c2d'],
    [0.2, '#b5823d'],
    [0.46, '#c99c52'],
    [0.72, '#e2c07a'],
    [0.89, '#f3deb0'],
    [1.0, '#fbf1d7'],
  ]);

  let idx = 0;
  for (let y = 0; y < height; y++) {
    const phi = ((y + 0.5) / height) * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const absLat = Math.abs(cosPhi);

    // Super-rotating equatorial V/Y chevron shear angle (seamless around Y axis)
    const chevronAngle = 0.88 * absLat * absLat;
    const cosC = Math.cos(chevronAngle);
    const sinC = Math.sin(chevronAngle);
    const polarCollar = smoothstep(0.68, 0.94, absLat);
    const bandWave = Math.sin(cosPhi * 11.0) * 0.1 + Math.cos(cosPhi * 5.2) * 0.08;

    for (let x = 0; x < width; x++) {
      const nx = sinPhi * cosTheta[x];
      const ny = cosPhi;
      const nz = sinPhi * sinTheta[x];

      const rx = nx * cosC - nz * sinC;
      const rz = nx * sinC + nz * cosC;

      const wx = fbm3D(noiseA, rx * 2.4, ny * 3.8, rz * 2.4, 2) * 0.52;
      const wy = fbm3D(noiseA, rx * 2.4 + 4.1, ny * 3.8 - 1.7, rz * 2.4, 2) * 0.34;
      const wz = fbm3D(noiseA, rx * 2.4 - 3.3, ny * 3.8 + 2.9, rz * 2.4, 2) * 0.52;

      const cloudMain = fbm3D(
        noiseB,
        (rx + wx) * 1.6,
        (ny + wy) * 5.4,
        (rz + wz) * 1.6,
        4,
        2.08,
        0.54
      );
      const wisps = fbm3D(
        noiseA,
        (rx - wx * 0.5) * 3.6,
        (ny + wy * 0.4) * 11.2,
        (rz - wz * 0.5) * 3.6,
        2
      );

      const v = clamp01(
        0.52 +
          cloudMain * 0.48 +
          wisps * 0.14 +
          bandWave +
          polarCollar * 0.18
      );

      const ci = clamp255(v * 255) * 3;
      mData[idx] = lut[ci];
      mData[idx + 1] = lut[ci + 1];
      mData[idx + 2] = lut[ci + 2];
      mData[idx + 3] = 255;

      const bump = clamp255((0.46 + (v - 0.5) * 0.58) * 255);
      bData[idx] = bump;
      bData[idx + 1] = bump;
      bData[idx + 2] = bump;
      bData[idx + 3] = 255;
      idx += 4;
    }
  }

  mapCtx.putImageData(mapImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);
  return { map: mapCanvas, bumpMap: bumpCanvas };
}

// ============================================================================
// 4. EARTH — Continents, Oceans, Biomes, Ice Caps, Roughness, Bump & Clouds
// ============================================================================

export function generateEarthCanvases() {
  const width = 768;
  const height = 384;
  const mapCanvas = createCanvas(width, height);
  const bumpCanvas = createCanvas(width, height);
  const roughCanvas = createCanvas(width, height);
  const cloudsCanvas = createCanvas(width, height);

  const mapCtx = mapCanvas.getContext('2d');
  const bumpCtx = bumpCanvas.getContext('2d');
  const roughCtx = roughCanvas.getContext('2d');
  const cloudsCtx = cloudsCanvas.getContext('2d');

  const mapImg = mapCtx.createImageData(width, height);
  const bumpImg = bumpCtx.createImageData(width, height);
  const roughImg = roughCtx.createImageData(width, height);
  const cloudsImg = cloudsCtx.createImageData(width, height);

  const mData = mapImg.data;
  const bData = bumpImg.data;
  const rData = roughImg.data;
  const cData = cloudsImg.data;

  const noiseCont = createNoiseTable(4001);
  const noiseWarp = createNoiseTable(4013);
  const noiseMtn = createNoiseTable(4027);
  const noiseMoist = createNoiseTable(4049);
  const noiseCloud = createNoiseTable(4073);

  const oceanLut = buildColorLUT([
    [0.0, '#279cc4'], // shallow coastal turquoise
    [0.14, '#1f7fb0'], // continental shelf
    [0.36, '#14589a'], // mid marine
    [0.64, '#114b8a'], // deep ocean
    [1.0, '#092552'], // abyssal ocean
  ]);

  // Cyclonic spiral storm systems for Earth's cloud deck
  const cycRand = mulberry32(4099);
  const cyclones = [];
  for (let i = 0; i < 6; i++) {
    const hemi = i % 2 === 0 ? 1 : -1;
    const lat = hemi * lerp(0.32, 0.85, cycRand());
    const lon = (i / 6) * Math.PI * 2 + lerp(-0.35, 0.35, cycRand());
    const cosL = Math.cos(lat);
    const cy = Math.sin(lat);
    const cx = cosL * Math.cos(lon);
    const cz = cosL * Math.sin(lon);
    const tx = -Math.sin(lon), ty = 0, tz = Math.cos(lon);
    const bx = cy * tz - cz * ty;
    const by = cz * tx - cx * tz;
    const bz = cx * ty - cy * tx;
    cyclones.push({
      cx, cy, cz,
      tx, ty, tz,
      bx, by, bz,
      rad: lerp(0.22, 0.36, cycRand()),
      swirl: hemi * lerp(1.75, 2.75, cycRand()),
    });
  }

  const { cosTheta, sinTheta } = buildLonTrig(width);
  const seaLevel = 0.095; // ~66% deep ocean, ~29% broad continents & islands, ~5% polar ice

  let idx = 0;
  for (let y = 0; y < height; y++) {
    const phi = ((y + 0.5) / height) * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const absLat = Math.abs(cosPhi);
    const nearPole = absLat > 0.90;
    const desertBelt = Math.exp(-Math.pow((absLat - 0.38) / 0.22, 2));
    const cloudBelt =
      0.06 * Math.exp(-Math.pow(absLat / 0.16, 2)) +
      0.1 * Math.exp(-Math.pow((absLat - 0.68) / 0.22, 2));

    for (let x = 0; x < width; x++) {
      const nx = sinPhi * cosTheta[x];
      const ny = cosPhi;
      const nz = sinPhi * sinTheta[x];

      // Balanced tectonic domain warp + broad natural 5-octave continents
      const wx = fbm3D(noiseWarp, nx * 1.55, ny * 1.55, nz * 1.55, 2) * 0.27;
      const wy = fbm3D(noiseWarp, nx * 1.55 + 6.3, ny * 1.55 - 2.1, nz * 1.55, 2) * 0.27;
      const wz = fbm3D(noiseWarp, nx * 1.55 - 3.7, ny * 1.55 + 4.8, nz * 1.55, 2) * 0.27;

      const elev = fbm3D(
        noiseCont,
        (nx + wx) * 1.42,
        (ny + wy) * 1.42,
        (nz + wz) * 1.42,
        5,
        2.12,
        0.54
      );

      // Authentic high-latitude polar ice caps (~74°N Arctic pack, ~71°S Antarctica)
      let isPolarIce = false;
      let isSouthIce = false;
      if (nearPole) {
        const iceNoise = fbm3D(noiseMoist, nx * 5.2, ny * 5.2, nz * 5.2, 2) * 0.024;
        const isNorthIce = ny > 0.962 + iceNoise;
        isSouthIce = ny < -0.946 + iceNoise;
        isPolarIce = isNorthIce || isSouthIce;
      }

      let r, g, b, roughVal, bumpVal;

      if (isPolarIce) {
        const iceShade = 0.94 + elev * 0.12;
        r = clamp255(235 * iceShade);
        g = clamp255(245 * iceShade);
        b = clamp255(255 * iceShade);
        roughVal = 118; // polar ice medium (~0.46)
        bumpVal = isSouthIce ? 132 : 86;
      } else if (elev < seaLevel) {
        const depth = clamp01((seaLevel - elev) / 0.46);
        const ci = clamp255(clamp01(depth + wx * 0.12) * 255) * 3;
        r = oceanLut[ci];
        g = oceanLut[ci + 1];
        b = oceanLut[ci + 2];
        // Smooth glossy oceans (~0.25 -> ~64), slightly rougher coastal shelves
        roughVal = clamp255(lerp(80, 60, smoothstep(0.0, 0.16, depth)));
        bumpVal = 38;
      } else {
        const landRaw = clamp01((elev - seaLevel) / 0.42);
        let mtnFactor = 0;
        if (landRaw > 0.12) {
          const ridge = ridged3D(
            noiseMtn,
            (nx + wx * 0.5) * 4.6,
            (ny + wy * 0.5) * 4.6,
            (nz + wz * 0.5) * 4.6,
            3
          );
          mtnFactor = smoothstep(0.12, 0.56, landRaw) * ridge;
        }
        const landH = clamp01(landRaw * 0.7 + mtnFactor * 0.65);

        const moistNoise = fbm3D(noiseMoist, nx * 2.8 + 3.4, ny * 2.8, nz * 2.8 - 2.1, 3) * 0.5 + 0.5;
        const moisture = clamp01(moistNoise - desertBelt * 0.45 + (1.0 - absLat) * 0.12);

        if (moisture < 0.35) {
          // Sandy deserts & dry plains (#c9b17b)
          const ar = clamp01(moisture / 0.35);
          r = lerp(208, 178, ar);
          g = lerp(180, 158, ar);
          b = lerp(124, 108, ar);
        } else if (moisture < 0.62) {
          // Temperate grasslands & forests (#3f853e)
          const gr = (moisture - 0.35) / 0.27;
          r = lerp(148, 63, gr);
          g = lerp(146, 133, gr);
          b = lerp(92, 62, gr);
        } else {
          // Lush deep forests (#2b6e35)
          const fr = (moisture - 0.62) / 0.38;
          r = lerp(63, 35, fr);
          g = lerp(133, 98, fr);
          b = lerp(62, 48, fr);
        }

        // Sandy coastal edge
        const beach = 1.0 - smoothstep(0.0, 0.055, landRaw);
        if (beach > 0.01) {
          r = lerp(r, 201, beach * 0.55);
          g = lerp(g, 177, beach * 0.55);
          b = lerp(b, 123, beach * 0.55);
        }

        // Boreal tundra & subpolar snow
        const tundra = smoothstep(0.76, 0.93, absLat);
        if (tundra > 0.01) {
          r = lerp(r, 186, tundra * 0.62);
          g = lerp(g, 194, tundra * 0.6);
          b = lerp(b, 192, tundra * 0.58);
        }

        // Highlands olive/brown (#7a6847)
        const highland = smoothstep(0.36, 0.65, landH);
        if (highland > 0.01) {
          r = lerp(r, 122, highland * 0.72);
          g = lerp(g, 104, highland * 0.72);
          b = lerp(b, 71, highland * 0.72);
        }

        // Snow-capped mountain peaks (#eef6ff) on highest alpine ridges
        const snowPeak = smoothstep(0.75, 0.9, landH + tundra * 0.18);
        if (snowPeak > 0.01) {
          r = lerp(r, 238, snowPeak);
          g = lerp(g, 246, snowPeak);
          b = lerp(b, 255, snowPeak);
        }

        r = clamp255(r);
        g = clamp255(g);
        b = clamp255(b);
        // Matte continents (~0.82 -> ~210)
        roughVal = clamp255(lerp(212, 138, snowPeak));
        bumpVal = clamp255(72 + landH * 178);
      }

      mData[idx] = r;
      mData[idx + 1] = g;
      mData[idx + 2] = b;
      mData[idx + 3] = 255;

      bData[idx] = bumpVal;
      bData[idx + 1] = bumpVal;
      bData[idx + 2] = bumpVal;
      bData[idx + 3] = 255;

      rData[idx] = roughVal;
      rData[idx + 1] = roughVal;
      rData[idx + 2] = roughVal;
      rData[idx + 3] = 255;

      // ---- Procedural Cyclonic Cloud Layer (transparent alpha canvas) ----
      let cxp = nx;
      let cyp = ny;
      let czp = nz;
      let cycloneBoost = 0;

      for (let k = 0; k < cyclones.length; k++) {
        const cyc = cyclones[k];
        const dx = nx - cyc.cx;
        const dy = ny - cyc.cy;
        const dz = nz - cyc.cz;
        const dSq = dx * dx + dy * dy + dz * dz;
        const rSq = cyc.rad * cyc.rad;
        if (dSq < rSq * 1.45) {
          const w = Math.exp(-dSq / (rSq * 0.42));
          const ang = cyc.swirl * w;
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          const u = dx * cyc.tx + dy * cyc.ty + dz * cyc.tz;
          const v = dx * cyc.bx + dy * cyc.by + dz * cyc.bz;
          const ru = u * ca - v * sa;
          const rv = u * sa + v * ca;
          cxp = cyc.cx + ru * cyc.tx + rv * cyc.bx;
          cyp = cyc.cy + ru * cyc.ty + rv * cyc.by;
          czp = cyc.cz + ru * cyc.tz + rv * cyc.bz;
          cycloneBoost = Math.max(cycloneBoost, w * 0.17);
        }
      }

      const cwx = fbm3D(noiseCloud, cxp * 3.1, cyp * 3.8, czp * 3.1, 2) * 0.34;
      const cwz = fbm3D(noiseCloud, cxp * 3.1 + 4.2, cyp * 3.8, czp * 3.1 - 1.8, 2) * 0.34;
      const cMain = fbm3D(
        noiseCloud,
        (cxp + cwx) * 3.8,
        cyp * 5.2,
        (czp + cwz) * 3.8,
        4,
        2.16,
        0.54
      );

      const cloudDensity = smoothstep(0.07, 0.46, cMain + cloudBelt + cycloneBoost);
      const cloudAlpha = clamp255(cloudDensity * 240);
      const cloudTone = clamp255(lerp(244, 255, cloudDensity));
      cData[idx] = cloudTone;
      cData[idx + 1] = clamp255(lerp(248, 255, cloudDensity));
      cData[idx + 2] = 255;
      cData[idx + 3] = cloudAlpha;

      idx += 4;
    }
  }

  mapCtx.putImageData(mapImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  cloudsCtx.putImageData(cloudsImg, 0, 0);

  return {
    map: mapCanvas,
    bumpMap: bumpCanvas,
    roughnessMap: roughCanvas,
    cloudsMap: cloudsCanvas,
  };
}

// ============================================================================
// 5. MOON — Lunar Highlands, Dark Basaltic Maria & Rayed Impact Craters
// ============================================================================

export function generateMoonCanvas() {
  const width = 512;
  const height = 256;
  const mapCanvas = createCanvas(width, height);
  const bumpCanvas = createCanvas(width, height);
  const mapCtx = mapCanvas.getContext('2d');
  const bumpCtx = bumpCanvas.getContext('2d');
  const mapImg = mapCtx.createImageData(width, height);
  const bumpImg = bumpCtx.createImageData(width, height);
  const mData = mapImg.data;
  const bData = bumpImg.data;

  const noiseA = createNoiseTable(5003);
  const noiseB = createNoiseTable(5021);
  const craters = createSphericalCraters(5039, 128, {
    minR: 0.016,
    maxR: 0.2,
    power: 3.2,
    rayedCount: 6,
  });

  // Broad basaltic maria basins
  const mariaRand = mulberry32(5051);
  const maria = [];
  for (let i = 0; i < 6; i++) {
    const lat = lerp(-0.55, 0.72, mariaRand());
    const lon = lerp(-1.1, 2.2, mariaRand());
    const cl = Math.cos(lat);
    maria.push({
      cx: cl * Math.cos(lon),
      cy: Math.sin(lat),
      cz: cl * Math.sin(lon),
      rad: lerp(0.32, 0.56, mariaRand()),
    });
  }

  const lut = buildColorLUT([
    [0.0, '#46484f'],
    [0.24, '#66686e'], // dark basaltic maria
    [0.5, '#8f9090'],
    [0.74, '#b9b9b4'], // bright lunar highlands
    [0.9, '#d1d1cb'],
    [1.0, '#ecece6'], // bright Tycho-like rayed ejecta
  ]);

  const { cosTheta, sinTheta } = buildLonTrig(width);
  const craterOut = { heightDelta: 0, colorDelta: 0, ejectaBright: 0 };
  const rowCraters = [];

  let idx = 0;
  for (let y = 0; y < height; y++) {
    const phi = ((y + 0.5) / height) * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    rowCraters.length = 0;
    for (let i = 0; i < craters.length; i++) {
      if (Math.abs(phi - craters[i].phi) <= craters[i].maxPhiSpan) {
        rowCraters.push(craters[i]);
      }
    }

    for (let x = 0; x < width; x++) {
      const nx = sinPhi * cosTheta[x];
      const ny = cosPhi;
      const nz = sinPhi * sinTheta[x];

      const baseNoise = fbm3D(noiseA, nx * 2.3, ny * 2.3, nz * 2.3, 4, 2.05, 0.52);
      const fine = fbm3D(noiseB, nx * 13.5, ny * 13.5, nz * 13.5, 2);

      let mareDepth = 0;
      for (let k = 0; k < maria.length; k++) {
        const m = maria[k];
        const d = Math.hypot(nx - m.cx, ny - m.cy, nz - m.cz);
        if (d < m.rad * 1.2) {
          const edge = 1.0 - smoothstep(m.rad * 0.42, m.rad * 1.15, d + baseNoise * 0.16);
          if (edge > mareDepth) mareDepth = edge;
        }
      }
      const mareMask = clamp01(mareDepth + smoothstep(-0.14, -0.44, baseNoise) * 0.5);

      evalCratersAt(rowCraters, nx, ny, nz, craterOut);
      const craterScale = lerp(1.0, 0.56, mareMask);

      const highlandBase = 0.74 + baseNoise * 0.18 + fine * 0.09;
      const mareBase = 0.2 + fine * 0.06;
      const albedo = clamp01(
        lerp(highlandBase, mareBase, mareMask) +
          craterOut.colorDelta * 0.66 * craterScale +
          craterOut.ejectaBright * 0.52
      );

      const ci = clamp255(albedo * 255) * 3;
      mData[idx] = lut[ci];
      mData[idx + 1] = lut[ci + 1];
      mData[idx + 2] = lut[ci + 2];
      mData[idx + 3] = 255;

      const bump = clamp255(
        (lerp(0.62, 0.34, mareMask) +
          baseNoise * 0.12 +
          fine * 0.07 +
          craterOut.heightDelta * 0.48 * craterScale) *
          255
      );
      bData[idx] = bump;
      bData[idx + 1] = bump;
      bData[idx + 2] = bump;
      bData[idx + 3] = 255;
      idx += 4;
    }
  }

  mapCtx.putImageData(mapImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);
  return { map: mapCanvas, bumpMap: bumpCanvas };
}

// ============================================================================
// 6. MARS — Rusty Iron-Oxide Landscape, Dark Basalt, Valles Rift & Polar Caps
// ============================================================================

export function generateMarsCanvas() {
  const width = 640;
  const height = 320;
  const mapCanvas = createCanvas(width, height);
  const bumpCanvas = createCanvas(width, height);
  const mapCtx = mapCanvas.getContext('2d');
  const bumpCtx = bumpCanvas.getContext('2d');
  const mapImg = mapCtx.createImageData(width, height);
  const bumpImg = bumpCtx.createImageData(width, height);
  const mData = mapImg.data;
  const bData = bumpImg.data;

  const noiseA = createNoiseTable(6007);
  const noiseB = createNoiseTable(6029);
  const noiseDark = createNoiseTable(6047);
  const craters = createSphericalCraters(6067, 78, {
    minR: 0.017,
    maxR: 0.16,
    power: 3.0,
    rayedCount: 0,
  });

  const lut = buildColorLUT([
    [0.0, '#4a2015'], // canyon floor / deepest basalt
    [0.18, '#5e2b1c'], // dark basaltic albedo (Syrtis Major look)
    [0.42, '#923d21'], // deep iron oxide
    [0.64, '#b84d27'], // terracotta red
    [0.84, '#d97843'], // bright ochre dust plains
    [1.0, '#ea9f68'], // dusty highland highlights
  ]);

  const { cosTheta, sinTheta, thetaArr } = buildLonTrig(width);
  const craterOut = { heightDelta: 0, colorDelta: 0, ejectaBright: 0 };
  const rowCraters = [];

  let idx = 0;
  for (let y = 0; y < height; y++) {
    const phi = ((y + 0.5) / height) * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const absLat = Math.abs(cosPhi);
    const nearCap = absLat > 0.91;

    rowCraters.length = 0;
    for (let i = 0; i < craters.length; i++) {
      if (Math.abs(phi - craters[i].phi) <= craters[i].maxPhiSpan) {
        rowCraters.push(craters[i]);
      }
    }

    for (let x = 0; x < width; x++) {
      const nx = sinPhi * cosTheta[x];
      const ny = cosPhi;
      const nz = sinPhi * sinTheta[x];
      const theta = thetaArr[x];

      const wx = fbm3D(noiseB, nx * 2.4, ny * 2.4, nz * 2.4, 2) * 0.3;
      const wz = fbm3D(noiseB, nx * 2.4 + 3.9, ny * 2.4, nz * 2.4 - 2.4, 2) * 0.3;
      const terrain = fbm3D(noiseA, (nx + wx) * 2.9, ny * 2.9, (nz + wz) * 2.9, 4, 2.08, 0.54);
      const ridge = ridged3D(noiseB, nx * 6.8, ny * 6.8, nz * 6.8, 2);
      const darkProv = fbm3D(noiseDark, (nx + wx * 0.8) * 2.1, ny * 2.1, (nz + wz * 0.8) * 2.1, 3);

      // Valles Marineris-inspired equatorial tectonic rift canyon
      const dLon = Math.atan2(Math.sin(theta - 2.15), Math.cos(theta - 2.15));
      let canyon = 0;
      if (Math.abs(dLon) < 0.62 && Math.abs(ny + 0.16) < 0.18) {
        const riftLat = -0.16 + Math.sin(dLon * 3.4) * 0.032 + wx * 0.06;
        const lonEnv = 1.0 - smoothstep(0.32, 0.58, Math.abs(dLon));
        const latDist = Math.abs(ny - riftLat);
        canyon = (1.0 - smoothstep(0.012, 0.045, latDist)) * lonEnv;
      }

      evalCratersAt(rowCraters, nx, ny, nz, craterOut);

      const darkMask = smoothstep(0.05, 0.45, darkProv) * (1.0 - smoothstep(0.75, 0.92, absLat));

      const tone = clamp01(
        0.67 +
          terrain * 0.32 +
          (ridge - 0.44) * 0.18 -
          darkMask * 0.46 -
          canyon * 0.48 +
          craterOut.colorDelta * 0.42
      );

      const ci = clamp255(tone * 255) * 3;
      let r = lut[ci];
      let g = lut[ci + 1];
      let b = lut[ci + 2];

      let bump =
        0.52 +
        terrain * 0.2 +
        (ridge - 0.44) * 0.16 -
        canyon * 0.44 +
        craterOut.heightDelta * 0.38;

      // Crisp North & South polar ice caps (|lat| > ~76°) with organic spiral edges
      if (nearCap) {
        const capEdgeNoise = fbm3D(noiseDark, nx * 6.2, ny * 6.2, nz * 6.2, 2) * 0.022;
        const spiralTrough = Math.sin(theta * 3.0 + (1.0 - absLat) * 48.0) * 0.0045;
        const capThreshold = ny > 0 ? 0.962 : 0.969;
        const capMix = smoothstep(
          capThreshold - 0.011,
          capThreshold + 0.008,
          absLat + capEdgeNoise + spiralTrough
        );

        if (capMix > 0.005) {
          const frost = smoothstep(0.0, 0.45, capMix);
          const iceBright = 0.95 + ridge * 0.06;
          r = clamp255(lerp(r, 244 * iceBright, frost));
          g = clamp255(lerp(g, 246 * iceBright, frost));
          b = clamp255(lerp(b, 250 * iceBright, frost));
          bump += capMix * 0.08;
        }
      }

      mData[idx] = r;
      mData[idx + 1] = g;
      mData[idx + 2] = b;
      mData[idx + 3] = 255;

      const bumpByte = clamp255(clamp01(bump) * 255);
      bData[idx] = bumpByte;
      bData[idx + 1] = bumpByte;
      bData[idx + 2] = bumpByte;
      bData[idx + 3] = 255;
      idx += 4;
    }
  }

  mapCtx.putImageData(mapImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);
  return { map: mapCanvas, bumpMap: bumpCanvas };
}

// ============================================================================
// 7. JUPITER — Multicolored Zonal Jet Bands, Festoons & Swirling Great Red Spot
// ============================================================================

export function generateJupiterCanvas() {
  const width = 768;
  const height = 384;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(width, height);
  const data = img.data;

  const noiseA = createNoiseTable(7001);
  const noiseB = createNoiseTable(7019);
  const noiseSpot = createNoiseTable(7039);
  const { cosTheta, sinTheta, thetaArr } = buildLonTrig(width);

  const bandLut = buildColorLUT([
    [0.0, '#6c655e'],  // South Polar Region
    [0.08, '#877c70'],
    [0.14, '#c7a477'], // South Temperate Zone
    [0.19, '#9d623c'], // South Temperate Belt
    [0.24, '#ebd9be'], // South Tropical Zone
    [0.30, '#f1e6d2'], // bright cream zone south of SEB
    [0.34, '#ba5b31'], // South Equatorial Belt (SEB)
    [0.39, '#8c4223'], // deep rust core of SEB
    [0.42, '#d99a62'], // SEB inner ochre filament
    [0.45, '#b85c32'], // northern SEB edge
    [0.50, '#efe4cf'], // bright creamy Equatorial Zone (EZ)
    [0.55, '#e8d4b2'], // warm ivory EZ
    [0.59, '#7a3f24'], // North Equatorial Belt (NEB) — bold deep umber
    [0.64, '#b85c32'], // rust-orange NEB
    [0.69, '#efe4cf'], // North Tropical Zone
    [0.74, '#d4a068'], // warm ochre North Temperate Belt
    [0.79, '#9e5832'],
    [0.84, '#e2d1b5'],
    [0.91, '#9a8c7b'],
    [1.0, '#6e6863'],  // North Polar Region
  ]);

  // Great Red Spot parameters (~22°S -> lat = -0.384 rad)
  const grsLat = -0.384;
  const grsLon = 1.65;
  const grsALon = 0.28;
  const grsALat = 0.132;

  const ovals = [
    { lat: -0.57, lon: 0.42, aLon: 0.085, aLat: 0.044 },
    { lat: -0.58, lon: 3.65, aLon: 0.072, aLat: 0.038 },
    { lat: 0.42, lon: 4.95, aLon: 0.078, aLat: 0.036 },
  ];

  let idx = 0;
  for (let y = 0; y < height; y++) {
    const phi = ((y + 0.5) / height) * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const lat = Math.PI * 0.5 - phi;
    const polarCalm = 1.0 - smoothstep(0.76, 0.96, Math.abs(cosPhi)) * 0.55;
    const inGrsLatBand = Math.abs(lat - grsLat) < grsALat * 2.0;

    for (let x = 0; x < width; x++) {
      const nx = sinPhi * cosTheta[x];
      const ny = cosPhi;
      const nz = sinPhi * sinTheta[x];
      const theta = thetaArr[x];

      let uGrs = 0, vGrs = 0, rGrsSq = 99;
      let flowDeflect = 0;
      if (inGrsLatBand) {
        const dLonGrs = Math.atan2(Math.sin(theta - grsLon), Math.cos(theta - grsLon));
        uGrs = dLonGrs / grsALon;
        vGrs = (lat - grsLat) / grsALat;
        rGrsSq = uGrs * uGrs + vGrs * vGrs;
        if (rGrsSq < 3.6) {
          flowDeflect = (vGrs >= 0 ? 1 : -1) * Math.exp(-rGrsSq * 0.9) * 0.068;
        }
      }

      // Kelvin-Helmholtz wavy jet turbulence & longitudinal shear
      const shearWarp = fbm3D(noiseA, nx * 2.8, ny * 9.0, nz * 2.8, 2);
      const khWaves =
        Math.sin(theta * 11.0 + shearWarp * 4.5) * 0.012 +
        fbm3D(noiseB, nx * 4.0 + shearWarp * 0.4, ny * 16.0, nz * 4.0 - shearWarp * 0.4, 3, 2.05, 0.52) *
          0.045;

      const bandCoord = clamp01((ny + flowDeflect + khWaves * polarCalm + 1.0) * 0.5);
      const bi = clamp255(bandCoord * 255) * 3;

      let r = bandLut[bi];
      let g = bandLut[bi + 1];
      let b = bandLut[bi + 2];

      // Fine longitudinal cloud brushwork streaks
      const streak = fbm3D(noiseA, nx * 2.0, ny * 28.0 + shearWarp * 1.8, nz * 2.0, 2);
      const lumMod = 1.0 + streak * 0.11;
      r *= lumMod;
      g *= lumMod;
      b *= lumMod;

      // Pale slate-blue equatorial festoons (#8b96a6) along southern NEB edge
      if (ny > 0.04 && ny < 0.25) {
        const festLat = Math.exp(-Math.pow((ny - 0.145 + khWaves * 0.45) / 0.048, 2));
        const festPlume = smoothstep(
          0.14,
          0.48,
          Math.sin(theta * 9.0 + shearWarp * 3.2) * 0.5 + streak * 0.65
        );
        const festMix = festLat * festPlume * 0.78;
        if (festMix > 0.01) {
          r = lerp(r, 128, festMix);
          g = lerp(g, 146, festMix);
          b = lerp(b, 170, festMix);
        }
      }

      // Secondary creamy white anticyclonic ovals
      for (let k = 0; k < ovals.length; k++) {
        const ov = ovals[k];
        const dla = (lat - ov.lat) / ov.aLat;
        if (Math.abs(dla) > 1.2) continue;
        const dlo = Math.atan2(Math.sin(theta - ov.lon), Math.cos(theta - ov.lon)) / ov.aLon;
        const d2 = dlo * dlo + dla * dla;
        if (d2 < 1.35) {
          const w = 1.0 - smoothstep(0.55, 1.15, Math.sqrt(d2));
          r = lerp(r, 240, w * 0.82);
          g = lerp(g, 232, w * 0.82);
          b = lerp(b, 214, w * 0.82);
        }
      }

      // Iconic Swirling Great Red Spot (大红斑) + pale collar
      if (rGrsSq < 1.85) {
        const rGrs = Math.sqrt(rGrsSq);
        if (rGrs >= 0.82 && rGrs < 1.32) {
          const collar = Math.exp(-Math.pow((rGrs - 1.04) / 0.16, 2)) * 0.6;
          r = lerp(r, 242, collar);
          g = lerp(g, 232, collar);
          b = lerp(b, 214, collar);
        }

        if (rGrs < 1.04) {
          const spotMask = 1.0 - smoothstep(0.84, 1.03, rGrs);
          const swirlNoise = fbm3D(noiseSpot, nx * 13.0, ny * 13.0, nz * 13.0, 2);
          const swirlAngle = 4.9 * Math.pow(Math.max(0, 1.0 - rGrs), 1.32) + swirlNoise * 0.65;
          const cs = Math.cos(swirlAngle);
          const ss = Math.sin(swirlAngle);
          const su = uGrs * cs - vGrs * ss;
          const sv = uGrs * ss + vGrs * cs;

          const spiralBands =
            0.5 +
            0.5 * Math.sin(Math.atan2(sv, su) * 2.0 + rGrs * 12.5 + swirlNoise * 2.6);
          const vortexDetail = fbm3D(noiseSpot, su * 4.5 + 2.1, sv * 4.5 - 1.3, rGrs * 3.0, 2);

          let sr, sg, sb;
          if (rGrs < 0.28) {
            const t = rGrs / 0.28;
            sr = lerp(224, 186, t);
            sg = lerp(114, 58, t);
            sb = lerp(70, 34, t);
          } else if (rGrs < 0.78) {
            const t = (rGrs - 0.28) / 0.5;
            sr = lerp(182, 208, t);
            sg = lerp(52, 82, t);
            sb = lerp(28, 44, t);
          } else {
            const t = (rGrs - 0.78) / 0.26;
            sr = lerp(208, 236, t);
            sg = lerp(82, 166, t);
            sb = lerp(44, 122, t);
          }

          const fil = clamp01(spiralBands * 0.62 + vortexDetail * 0.34);
          sr = lerp(sr * 0.78, Math.min(250, sr + 48), fil);
          sg = lerp(sg * 0.74, Math.min(220, sg + 52), fil);
          sb = lerp(sb * 0.72, Math.min(194, sb + 46), fil);

          r = lerp(r, sr, spotMask);
          g = lerp(g, sg, spotMask);
          b = lerp(b, sb, spotMask);
        }
      }

      data[idx++] = clamp255(r);
      data[idx++] = clamp255(g);
      data[idx++] = clamp255(b);
      data[idx++] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return { map: canvas };
}

// ============================================================================
// 8. SATURN — Silky Pale-Gold Champagne Bands & Subtle Northern Polar Hexagon
// ============================================================================

export function generateSaturnCanvas() {
  const width = 640;
  const height = 320;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(width, height);
  const data = img.data;

  const noiseA = createNoiseTable(8009);
  const noiseB = createNoiseTable(8017);
  const { cosTheta, sinTheta, thetaArr } = buildLonTrig(width);

  const bandLut = buildColorLUT([
    [0.0, '#8f846b'],
    [0.10, '#a78752'],
    [0.18, '#c5a467'],
    [0.26, '#dcc38a'],
    [0.34, '#c7a76c'],
    [0.42, '#e6d3a3'],
    [0.50, '#f2e6c4'],
    [0.57, '#efe2be'],
    [0.64, '#d9bf86'],
    [0.72, '#c5a467'],
    [0.80, '#b5965e'],
    [0.87, '#a78d62'],
    [0.94, '#929699'],
    [1.0, '#78848e'],
  ]);

  let idx = 0;
  for (let y = 0; y < height; y++) {
    const phi = ((y + 0.5) / height) * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    for (let x = 0; x < width; x++) {
      const nx = sinPhi * cosTheta[x];
      const ny = cosPhi;
      const nz = sinPhi * sinTheta[x];
      const theta = thetaArr[x];

      const gentleTurb = fbm3D(noiseA, nx * 2.2, ny * 12.0, nz * 2.2, 3) * 0.022;
      const fineBands =
        Math.sin((ny + gentleTurb) * 42.0) * 0.017 +
        fbm3D(noiseB, nx * 1.5, ny * 23.0, nz * 1.5, 2) * 0.024;

      const v = clamp01((ny + gentleTurb + fineBands + 1.0) * 0.5);
      const bi = clamp255(v * 255) * 3;
      let r = bandLut[bi];
      let g = bandLut[bi + 1];
      let b = bandLut[bi + 2];

      const sheen = 1.0 + gentleTurb * 1.7;
      r *= sheen;
      g *= sheen;
      b *= sheen;

      // Subtle bluish-grey northern polar hexagon wave (#8a9299)
      if (ny > 0.78) {
        const hexWave = Math.cos(6.0 * theta + 0.4) * 0.018;
        const hexMask = smoothstep(0.83, 0.94, ny + hexWave);
        const hexRim = Math.exp(-Math.pow((ny + hexWave - 0.895) / 0.016, 2)) * 0.25;
        r = lerp(r, 128, hexMask * 0.65) - hexRim * 22;
        g = lerp(g, 141, hexMask * 0.65) - hexRim * 16;
        b = lerp(b, 152, hexMask * 0.65) - hexRim * 10;
      }

      data[idx++] = clamp255(r);
      data[idx++] = clamp255(g);
      data[idx++] = clamp255(b);
      data[idx++] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return { map: canvas };
}

// ============================================================================
// 9. PLANETARY RINGS — 1024×32 Radial Translucent Ring Texture
// ============================================================================

export function generateRingCanvas(planetId = 'saturn') {
  const width = 1024;
  const height = 32;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(width, height);
  const data = img.data;

  const id = String(planetId || 'saturn').toLowerCase();
  const rand = mulberry32(id === 'saturn' ? 9001 : id === 'neptune' ? 9043 : 9019);

  const micro = new Float32Array(width);
  const fineNoise = new Float32Array(width);
  let acc = 0;
  for (let x = 0; x < width; x++) {
    acc = acc * 0.78 + (rand() - 0.5) * 0.44;
    micro[x] = acc;
    fineNoise[x] = rand() - 0.5;
  }

  const radR = new Float32Array(width);
  const radG = new Float32Array(width);
  const radB = new Float32Array(width);
  const radA = new Float32Array(width);

  for (let x = 0; x < width; x++) {
    const t = x / (width - 1);
    let r = 210, g = 195, b = 170, a = 0;

    if (id === 'saturn') {
      const ringlets =
        Math.sin(t * 260.0) * 0.08 +
        Math.sin(t * 620.0 + 1.3) * 0.055 +
        Math.cos(t * 1150.0) * 0.035 +
        micro[x] * 0.34;

      if (t < 0.22) {
        // C Ring (faint dusty translucent crepe ring)
        const cEnv = smoothstep(0.015, 0.08, t) * (1.0 - smoothstep(0.205, 0.222, t) * 0.15);
        r = 158 + ringlets * 34;
        g = 144 + ringlets * 30;
        b = 122 + ringlets * 24;
        a = cEnv * clamp01(0.14 + (t / 0.22) * 0.12 + ringlets * 0.22);
      } else if (t < 0.58) {
        // B Ring (bright creamy-gold dense ring with fine ringlets)
        const bPos = (t - 0.22) / 0.36;
        const bRise = smoothstep(0.215, 0.245, t);
        const bFall = 1.0 - smoothstep(0.568, 0.582, t);
        const shade = 0.88 + Math.sin(bPos * Math.PI) * 0.14 + ringlets * 0.28;
        r = 236 * shade;
        g = 217 * shade;
        b = 178 * shade;
        a = bRise * bFall * clamp01(0.76 + Math.sin(bPos * Math.PI * 1.1) * 0.14 + ringlets * 0.32);
      } else if (t < 0.65) {
        // Cassini Division (crisp dark/transparent gap + ultra-faint Huygens ringlet)
        const huygens = Math.exp(-Math.pow((t - 0.592) / 0.0032, 2)) * 0.16;
        r = 128;
        g = 118;
        b = 104;
        a = 0.03 + huygens + Math.max(0, ringlets * 0.035);
      } else if (t < 0.91) {
        // A Ring (medium-bright warm taupe) with Encke Gap (0.84 - 0.855) & Keeler Gap
        const aRise = smoothstep(0.646, 0.662, t);
        const aFall = 1.0 - smoothstep(0.902, 0.914, t);
        const encke = 1.0 - smoothstep(0.838, 0.842, t) * (1.0 - smoothstep(0.853, 0.857, t)) * 0.96;
        const keeler = 1.0 - Math.exp(-Math.pow((t - 0.901) / 0.0022, 2)) * 0.82;
        const shade = 0.84 + ringlets * 0.24;
        r = 208 * shade;
        g = 191 * shade;
        b = 160 * shade;
        a = aRise * aFall * encke * keeler * clamp01(0.54 + ringlets * 0.24);
      } else if (t >= 0.945 && t <= 0.985) {
        // Delicate outer F Ring
        const fCore = Math.exp(-Math.pow((t - 0.965) / 0.008, 2));
        r = 228;
        g = 214;
        b = 186;
        a = fCore * 0.38;
      } else {
        a = 0;
      }

      const edgeFade = smoothstep(0.006, 0.025, t) * (1.0 - smoothstep(0.982, 0.995, t));
      a *= edgeFade;
    } else if (id === 'neptune') {
      // Very faint dusty cobalt-blue gossamer arcs/ringlets (alpha 0.05 - 0.32)
      const galle = smoothstep(0.1, 0.16, t) * (1.0 - smoothstep(0.25, 0.33, t)) * 0.085;
      const leverrier = Math.exp(-Math.pow((t - 0.49) / 0.011, 2)) * 0.22;
      const lassell = smoothstep(0.5, 0.56, t) * (1.0 - smoothstep(0.69, 0.76, t)) * 0.095;
      const arago = Math.exp(-Math.pow((t - 0.745) / 0.008, 2)) * 0.14;
      const adams = Math.exp(-Math.pow((t - 0.865) / 0.012, 2)) * 0.3;

      const shimmer = 1.0 + micro[x] * 0.3;
      r = 104 * shimmer;
      g = 152 * shimmer;
      b = 234 * shimmer;
      a = clamp01((galle + leverrier + lassell + arago + adams) * (0.9 + micro[x] * 0.25));
      a *= smoothstep(0.01, 0.04, t) * (1.0 - smoothstep(0.96, 0.994, t));
    } else {
      // Uranus: delicate icy pale-cyan/silver faint narrow ringlets (alpha 0.08 - 0.45)
      const sheet = smoothstep(0.06, 0.16, t) * (1.0 - smoothstep(0.32, 0.42, t)) * 0.09;
      const ringCenters = [0.22, 0.29, 0.37, 0.45, 0.53, 0.6, 0.67, 0.74];
      const ringAlphas = [0.16, 0.19, 0.22, 0.27, 0.24, 0.31, 0.28, 0.25];
      let narrow = 0;
      for (let k = 0; k < ringCenters.length; k++) {
        narrow += Math.exp(-Math.pow((t - ringCenters[k]) / 0.009, 2)) * ringAlphas[k];
      }
      const epsilon = Math.exp(-Math.pow((t - 0.875) / 0.018, 2)) * 0.44;
      const shimmer = 0.94 + micro[x] * 0.24;

      r = (162 + epsilon * 110) * shimmer;
      g = (224 + epsilon * 55) * shimmer;
      b = (242 + epsilon * 28) * shimmer;
      a = clamp01(sheet + narrow + epsilon);
      a *= smoothstep(0.01, 0.04, t) * (1.0 - smoothstep(0.96, 0.994, t));
    }

    if (x < 4 || x > width - 5) a = 0;

    radR[x] = r;
    radG[x] = g;
    radB[x] = b;
    radA[x] = a;
  }

  let idx = 0;
  for (let y = 0; y < height; y++) {
    const azAngle = (y / height) * Math.PI * 2;
    const azWave1 = Math.sin(azAngle);
    const azWave2 = Math.cos(azAngle * 2.0 + 0.7);
    const azArc =
      id === 'neptune'
        ? 0.78 + 0.32 * Math.pow(0.5 + 0.5 * Math.sin(azAngle - 0.6), 2.5)
        : 1.0;

    for (let x = 0; x < width; x++) {
      const sparkle = 1.0 + (azWave1 * 0.025 + azWave2 * 0.015) * (0.5 + fineNoise[x]);
      const alphaScale = id === 'neptune' && x > width * 0.8 ? azArc : 1.0;

      data[idx++] = clamp255(radR[x] * sparkle);
      data[idx++] = clamp255(radG[x] * sparkle);
      data[idx++] = clamp255(radB[x] * sparkle);
      data[idx++] = clamp255(clamp01(radA[x] * alphaScale) * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

// ============================================================================
// 10. URANUS — Pale Cyan-Aquamarine Ice Giant & Soft Misty Polar Hood
// ============================================================================

export function generateUranusCanvas() {
  const width = 512;
  const height = 256;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(width, height);
  const data = img.data;

  const noiseA = createNoiseTable(9103);
  const noiseB = createNoiseTable(9127);
  const { cosTheta, sinTheta } = buildLonTrig(width);

  const lut = buildColorLUT([
    [0.0, '#4eaec9'],
    [0.18, '#57b8d4'],
    [0.42, '#6fd0e3'],
    [0.65, '#83dfee'],
    [0.82, '#8ee6f2'],
    [0.92, '#aeeff8'],
    [1.0, '#c7f5fb'],
  ]);

  let idx = 0;
  for (let y = 0; y < height; y++) {
    const phi = ((y + 0.5) / height) * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const softBands = Math.sin(cosPhi * 14.0) * 0.03 + Math.cos(cosPhi * 6.5) * 0.022;
    const midMask = 1.0 - smoothstep(0.7, 0.92, Math.abs(cosPhi));

    for (let x = 0; x < width; x++) {
      const nx = sinPhi * cosTheta[x];
      const ny = cosPhi;
      const nz = sinPhi * sinTheta[x];

      const haze = fbm3D(noiseA, nx * 2.4, ny * 8.4, nz * 2.4, 3) * 0.05;
      const fine = fbm3D(noiseB, nx * 4.8, ny * 14.5, nz * 4.8, 2);
      const brightWisp = smoothstep(0.56, 0.8, fine) * midMask;

      const t = clamp01((ny + 1.0) * 0.5 + softBands + haze);
      const ci = clamp255(t * 255) * 3;
      let r = lut[ci];
      let g = lut[ci + 1];
      let b = lut[ci + 2];

      if (brightWisp > 0.01) {
        r = lerp(r, 214, brightWisp * 0.28);
        g = lerp(g, 246, brightWisp * 0.28);
        b = lerp(b, 255, brightWisp * 0.3);
      }

      data[idx++] = clamp255(r);
      data[idx++] = clamp255(g);
      data[idx++] = clamp255(b);
      data[idx++] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return { map: canvas };
}

// ============================================================================
// 11. NEPTUNE — Deep Azure-Cobalt, Wispy Methane Streaks & Great Dark Spot
// ============================================================================

export function generateNeptuneCanvas() {
  const width = 512;
  const height = 256;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(width, height);
  const data = img.data;

  const noiseA = createNoiseTable(9203);
  const noiseB = createNoiseTable(9221);
  const { cosTheta, sinTheta, thetaArr } = buildLonTrig(width);

  const lut = buildColorLUT([
    [0.0, '#2a5ad4'],
    [0.14, '#1b40a8'],
    [0.28, '#2b60db'],
    [0.42, '#1f48b8'],
    [0.54, '#3674ea'],
    [0.66, '#234fc4'],
    [0.78, '#3c7df2'],
    [0.90, '#1c42ad'],
    [1.0, '#2d5fd6'],
  ]);

  const gdsLat = -0.35;
  const gdsLon = 2.05;
  const gdsALon = 0.29;
  const gdsALat = 0.13;

  let idx = 0;
  for (let y = 0; y < height; y++) {
    const phi = ((y + 0.5) / height) * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const lat = Math.PI * 0.5 - phi;
    const midMask = 1.0 - smoothstep(0.76, 0.94, Math.abs(cosPhi));
    const inGdsBand = Math.abs(lat - gdsLat) < gdsALat * 1.75;

    for (let x = 0; x < width; x++) {
      const nx = sinPhi * cosTheta[x];
      const ny = cosPhi;
      const nz = sinPhi * sinTheta[x];
      const theta = thetaArr[x];

      const turb = fbm3D(noiseA, nx * 2.6, ny * 10.0, nz * 2.6, 3) * 0.044;
      const bandT = clamp01((ny + 1.0) * 0.5 + turb + Math.sin(ny * 18.0) * 0.028);
      const bi = clamp255(bandT * 255) * 3;
      let r = lut[bi];
      let g = lut[bi + 1];
      let b = lut[bi + 2];

      const streakRaw = fbm3D(noiseB, nx * 1.55, ny * 19.0 + turb * 4.5, nz * 1.55, 3, 2.1, 0.54);
      const mod = 1.0 + streakRaw * 0.13;
      r *= mod;
      g *= mod;
      b *= mod;

      // High-altitude bright cyan-white wispy methane cloud streaks (#a8d8ff)
      const streakMask = smoothstep(0.26, 0.56, streakRaw) * midMask;
      if (streakMask > 0.01) {
        r = lerp(r, 178, streakMask * 0.85);
        g = lerp(g, 222, streakMask * 0.88);
        b = lerp(b, 255, streakMask * 0.92);
      }

      // Great Dark Spot oval storm + companion bright methane clouds
      if (inGdsBand) {
        const dLon = Math.atan2(Math.sin(theta - gdsLon), Math.cos(theta - gdsLon));
        const u = dLon / gdsALon;
        const v = (lat - gdsLat) / gdsALat;
        const dSq = u * u + v * v;

        if (dSq < 2.2) {
          const d = Math.sqrt(dSq);
          if (d < 1.08) {
            const spotMask = 1.0 - smoothstep(0.45, 1.05, d + streakRaw * 0.14);
            r = lerp(r, 14, spotMask * 0.82);
            g = lerp(g, 34, spotMask * 0.82);
            b = lerp(b, 108, spotMask * 0.78);
          }
          const cu = (u - 0.25) / 0.85;
          const cv = (v + 0.88) / 0.34;
          const cDist = cu * cu + cv * cv;
          if (cDist < 1.4) {
            const comp =
              (1.0 - smoothstep(0.25, 1.15, Math.sqrt(cDist))) *
              smoothstep(-0.1, 0.35, streakRaw + 0.22);
            r = lerp(r, 206, comp * 0.88);
            g = lerp(g, 236, comp * 0.92);
            b = lerp(b, 255, comp * 0.95);
          }
        }
      }

      data[idx++] = clamp255(r);
      data[idx++] = clamp255(g);
      data[idx++] = clamp255(b);
      data[idx++] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return { map: canvas };
}

// ============================================================================
// 12. Three.js Texture Bundle Factory (No direct `three` import)
// ============================================================================

export function createPlanetTextureBundle(THREE) {
  function wrapTexture(canvas, isSRGB, isRing = false) {
    const texture = new THREE.CanvasTexture(canvas);
    if (isSRGB && 'colorSpace' in texture && THREE.SRGBColorSpace) {
      texture.colorSpace = THREE.SRGBColorSpace;
    }
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = isRing ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  }

  const sunMapCanvas = generateSunCanvas();
  const sunGlowCanvas = generateSunGlowCanvas();
  const mercury = generateMercuryCanvas();
  const venus = generateVenusCanvas();
  const earth = generateEarthCanvases();
  const moon = generateMoonCanvas();
  const mars = generateMarsCanvas();
  const jupiter = generateJupiterCanvas();
  const saturn = generateSaturnCanvas();
  const uranus = generateUranusCanvas();
  const neptune = generateNeptuneCanvas();

  return {
    sun: {
      map: wrapTexture(sunMapCanvas, true),
      glowMap: wrapTexture(sunGlowCanvas, true),
    },
    mercury: {
      map: wrapTexture(mercury.map, true),
      bumpMap: wrapTexture(mercury.bumpMap, false),
    },
    venus: {
      map: wrapTexture(venus.map, true),
      bumpMap: wrapTexture(venus.bumpMap, false),
    },
    earth: {
      map: wrapTexture(earth.map, true),
      bumpMap: wrapTexture(earth.bumpMap, false),
      roughnessMap: wrapTexture(earth.roughnessMap, false),
      cloudsMap: wrapTexture(earth.cloudsMap, true),
    },
    moon: {
      map: wrapTexture(moon.map, true),
      bumpMap: wrapTexture(moon.bumpMap, false),
    },
    mars: {
      map: wrapTexture(mars.map, true),
      bumpMap: wrapTexture(mars.bumpMap, false),
    },
    jupiter: {
      map: wrapTexture(jupiter.map, true),
    },
    saturn: {
      map: wrapTexture(saturn.map, true),
      ringMap: wrapTexture(generateRingCanvas('saturn'), true, true),
    },
    uranus: {
      map: wrapTexture(uranus.map, true),
      ringMap: wrapTexture(generateRingCanvas('uranus'), true, true),
    },
    neptune: {
      map: wrapTexture(neptune.map, true),
      ringMap: wrapTexture(generateRingCanvas('neptune'), true, true),
    },
  };
}
