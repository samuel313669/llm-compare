/**
 * Procedural Canvas 2D texture engine for the 3D Solar System Explorer.
 * Zero external images, zero top-level imports, mathematically seamless
 * unit-sphere equirectangular synthesis for every planetary map.
 *
 * All internal top-level symbols are prefixed with `tex` to avoid collisions
 * when `build.py` concatenates modules into a single inline script.
 */

const TEX_SPECS = {
  sun:           { w: 1024, h: 512, srgb: true,  kind: 'equirect' },
  sunCorona:     { w: 512,  h: 512, srgb: true,  kind: 'sprite' },
  sunFlare:      { w: 512,  h: 512, srgb: true,  kind: 'sprite' },
  mercury:       { w: 512,  h: 256, srgb: true,  kind: 'equirect' },
  mercuryBump:   { w: 512,  h: 256, srgb: false, kind: 'equirect' },
  venus:         { w: 512,  h: 256, srgb: true,  kind: 'equirect' },
  earth:         { w: 1024, h: 512, srgb: true,  kind: 'equirect' },
  earthBump:     { w: 1024, h: 512, srgb: false, kind: 'equirect' },
  earthSpecular: { w: 1024, h: 512, srgb: false, kind: 'equirect' },
  earthClouds:   { w: 1024, h: 512, srgb: true,  kind: 'equirect' },
  moon:          { w: 512,  h: 256, srgb: true,  kind: 'equirect' },
  moonBump:      { w: 512,  h: 256, srgb: false, kind: 'equirect' },
  mars:          { w: 512,  h: 256, srgb: true,  kind: 'equirect' },
  marsBump:      { w: 512,  h: 256, srgb: false, kind: 'equirect' },
  jupiter:       { w: 1024, h: 512, srgb: true,  kind: 'equirect' },
  saturn:        { w: 1024, h: 512, srgb: true,  kind: 'equirect' },
  saturnRing:    { w: 1024, h: 64,  srgb: true,  kind: 'ring' },
  uranus:        { w: 512,  h: 256, srgb: true,  kind: 'equirect' },
  uranusRing:    { w: 512,  h: 32,  srgb: true,  kind: 'ring' },
  neptune:       { w: 512,  h: 256, srgb: true,  kind: 'equirect' },
  neptuneRing:   { w: 512,  h: 32,  srgb: true,  kind: 'ring' },
  starSprite:    { w: 128,  h: 128, srgb: true,  kind: 'sprite' },
};

const TEX_KEYS = Object.keys(TEX_SPECS);

const TEX_CRATER_CACHE = new Map();
let texEphemeralCache = null;

function texClamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function texLerp(a, b, t) {
  return a + (b - a) * t;
}

function texSmoothstep(edge0, edge1, x) {
  const t = texClamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function texCreateRng(seed) {
  let a = seed >>> 0;
  return function texNextRand() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function texCreateCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

// Fast seeded permutation table for C2-continuous 3D gradient (Perlin) noise.
const TEX_PERM = (function texInitPerm() {
  const base = new Uint8Array(256);
  for (let i = 0; i < 256; i++) base[i] = i;
  const rng = texCreateRng(0x51a7c93e);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = base[i];
    base[i] = base[j];
    base[j] = tmp;
  }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = base[i & 255];
  return perm;
})();

// Precomputed lattice jitter vectors for fast 2x2x2 Worley cellular granulation.
const TEX_CELL_JITTER = (function texInitCellJitter() {
  const rng = texCreateRng(0x2a7d11b3);
  const arr = new Float32Array(256 * 3);
  for (let i = 0; i < 256 * 3; i++) arr[i] = 0.12 + rng() * 0.76;
  return arr;
})();

function texGrad3(hash, x, y, z) {
  const h = hash & 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

/**
 * Seamless 3D Perlin gradient noise returning roughly [-1, 1].
 */
function texNoise3D(x, y, z) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);

  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;

  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);

  const X = ix & 255;
  const Y = iy & 255;
  const Z = iz & 255;

  const p = TEX_PERM;
  const A = p[X] + Y;
  const AA = p[A] + Z;
  const AB = p[A + 1] + Z;
  const B = p[X + 1] + Y;
  const BA = p[B] + Z;
  const BB = p[B + 1] + Z;

  const x1 = fx - 1;
  const y1 = fy - 1;
  const z1 = fz - 1;

  const n000 = texGrad3(p[AA], fx, fy, fz);
  const n100 = texGrad3(p[BA], x1, fy, fz);
  const n010 = texGrad3(p[AB], fx, y1, fz);
  const n110 = texGrad3(p[BB], x1, y1, fz);
  const n001 = texGrad3(p[AA + 1], fx, fy, z1);
  const n101 = texGrad3(p[BA + 1], x1, fy, z1);
  const n011 = texGrad3(p[AB + 1], fx, y1, z1);
  const n111 = texGrad3(p[BB + 1], x1, y1, z1);

  const nx00 = n000 + u * (n100 - n000);
  const nx10 = n010 + u * (n110 - n010);
  const nx01 = n001 + u * (n101 - n001);
  const nx11 = n011 + u * (n111 - n011);

  const nxy0 = nx00 + v * (nx10 - nx00);
  const nxy1 = nx01 + v * (nx11 - nx01);

  return nxy0 + w * (nxy1 - nxy0);
}

/**
 * Normalized 3D fractional Brownian motion returning roughly [-1, 1].
 */
function texFbm3D(x, y, z, octaves, lacunarity = 2.04, gain = 0.5) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let fx = x;
  let fy = y;
  let fz = z;
  for (let i = 0; i < octaves; i++) {
    sum += amp * texNoise3D(fx, fy, fz);
    norm += amp;
    amp *= gain;
    fx = fx * lacunarity + 17.3;
    fy = fy * lacunarity - 9.7;
    fz = fz * lacunarity + 23.1;
  }
  return sum / norm;
}

/**
 * Ridged multifractal 3D noise returning [0, 1] with crisp crest networks.
 */
function texRidged3D(x, y, z, octaves, lacunarity = 2.12, gain = 0.5) {
  let sum = 0;
  let amp = 1;
  let weight = 1;
  let norm = 0;
  let fx = x;
  let fy = y;
  let fz = z;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(texNoise3D(fx, fy, fz));
    n = n * n * weight;
    weight = texClamp(n * 1.8, 0.25, 1.0);
    sum += n * amp;
    norm += amp;
    amp *= gain;
    fx = fx * lacunarity - 11.4;
    fy = fy * lacunarity + 15.8;
    fz = fz * lacunarity - 7.2;
  }
  return texClamp(sum / norm, 0, 1);
}

/**
 * Fast biased 2x2x2 3D cellular noise returning F2 - F1 edge metric [0..1]
 * and nearest F1 distance, ideal for seamless solar convection granules.
 */
function texWorleyGranules3D(x, y, z) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;

  const ox = fx < 0.5 ? -1 : 0;
  const oy = fy < 0.5 ? -1 : 0;
  const oz = fz < 0.5 ? -1 : 0;

  let d1 = 9;
  let d2 = 9;
  const p = TEX_PERM;
  const jit = TEX_CELL_JITTER;

  for (let dx = 0; dx <= 1; dx++) {
    const cx = ix + ox + dx;
    const px = p[cx & 255];
    const relX = ox + dx - fx;
    for (let dy = 0; dy <= 1; dy++) {
      const cy = iy + oy + dy;
      const pxy = p[px + (cy & 255)];
      const relY = oy + dy - fy;
      for (let dz = 0; dz <= 1; dz++) {
        const cz = iz + oz + dz;
        const h = p[pxy + (cz & 255)] * 3;
        const rx = relX + jit[h];
        const ry = relY + jit[h + 1];
        const rz = oz + dz - fz + jit[h + 2];
        const distSq = rx * rx + ry * ry + rz * rz;
        if (distSq < d1) {
          d2 = d1;
          d1 = distSq;
        } else if (distSq < d2) {
          d2 = distSq;
        }
      }
    }
  }
  return texClamp((Math.sqrt(d2) - Math.sqrt(d1)) * 1.45, 0, 1);
}

/**
 * Sample a piecewise-linear RGB stop palette [{ t, r, g, b }] into `out`.
 */
function texSampleStops(stops, t, out) {
  const n = stops.length;
  if (t <= stops[0].t) {
    out[0] = stops[0].r;
    out[1] = stops[0].g;
    out[2] = stops[0].b;
    return;
  }
  if (t >= stops[n - 1].t) {
    out[0] = stops[n - 1].r;
    out[1] = stops[n - 1].g;
    out[2] = stops[n - 1].b;
    return;
  }
  for (let i = 0; i < n - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (t >= a.t && t <= b.t) {
      const f = (t - a.t) / (b.t - a.t);
      out[0] = a.r + (b.r - a.r) * f;
      out[1] = a.g + (b.g - a.g) * f;
      out[2] = a.b + (b.b - a.b) * f;
      return;
    }
  }
}

/**
 * Precompute trigonometric longitude arrays for an equirectangular map
 * matching phi = (u - 0.5) * 2 * PI with texel-center u = (x + 0.5) / w.
 */
function texLonTables(w) {
  const cosPhi = new Float32Array(w);
  const sinPhi = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const u = (x + 0.5) / w;
    const phi = (u - 0.5) * Math.PI * 2;
    cosPhi[x] = Math.cos(phi);
    sinPhi[x] = Math.sin(phi);
  }
  return { cosPhi, sinPhi };
}

/**
 * Build an orthonormal tangent frame (east/north style) around unit vector (cx, cy, cz).
 */
function texTangentBasis(cx, cy, cz) {
  let ax = 0;
  let ay = 1;
  let az = 0;
  if (Math.abs(cy) > 0.92) {
    ax = 1;
    ay = 0;
    az = 0;
  }
  // t = normalize(a × c)
  let tx = ay * cz - az * cy;
  let ty = az * cx - ax * cz;
  let tz = ax * cy - ay * cx;
  const tLen = Math.hypot(tx, ty, tz) || 1;
  tx /= tLen;
  ty /= tLen;
  tz /= tLen;
  // b = c × t
  const bx = cy * tz - cz * ty;
  const by = cz * tx - cx * tz;
  const bz = cx * ty - cy * tx;
  return { tx, ty, tz, bx, by, bz };
}

/**
 * Build deterministic uniformly distributed unit-sphere impact craters.
 */
function texGetCraters(cacheKey, seed, tiers) {
  if (TEX_CRATER_CACHE.has(cacheKey)) return TEX_CRATER_CACHE.get(cacheKey);
  const rng = texCreateRng(seed);
  const list = [];

  for (let t = 0; t < tiers.length; t++) {
    const tier = tiers[t];
    for (let i = 0; i < tier.count; i++) {
      // Uniform distribution on unit sphere (Archimedes' hat-box theorem).
      const cy = rng() * 2 - 1;
      const phi = rng() * Math.PI * 2;
      const xz = Math.sqrt(Math.max(0, 1 - cy * cy));
      const cx = xz * Math.cos(phi);
      const cz = xz * Math.sin(phi);
      const r = tier.rMin + Math.pow(rng(), tier.pow || 1.6) * (tier.rMax - tier.rMin);
      const hasRays = rng() < (tier.rayProb || 0);
      const rOut = r * (hasRays ? 3.8 : 2.25);
      const basis = hasRays ? texTangentBasis(cx, cy, cz) : null;
      list.push({
        cx,
        cy,
        cz,
        xz,
        r,
        rOut,
        cosOut: Math.cos(Math.min(Math.PI, rOut)),
        depth: tier.depth * (0.75 + rng() * 0.5),
        rim: tier.rim * (0.78 + rng() * 0.44),
        bright: tier.bright * (0.6 + rng() * 0.8),
        floorTint: tier.floorTint || 0,
        centralPeak: r > 0.085 && rng() < 0.65,
        flatFloor: r > 0.075,
        hasRays,
        rayCount: 5 + Math.floor(rng() * 8),
        rayPhase: rng() * Math.PI * 2,
        rayStrength: (0.14 + rng() * 0.24) * (tier.rayStrength || 1),
        basis,
      });
    }
  }

  TEX_CRATER_CACHE.set(cacheKey, list);
  return list;
}

/**
 * Exact latitude-band crater culling for row (sinT, cosT).
 */
function texCullCratersForRow(craters, sinT, cosT, out) {
  out.length = 0;
  for (let i = 0; i < craters.length; i++) {
    const c = craters[i];
    if (cosT * c.cy + sinT * c.xz >= c.cosOut) {
      out.push(c);
    }
  }
}

/**
 * Evaluate organic noise-perturbed crater height, soft rim highlight, irregular
 * ejecta rays, and basin floor albedo at unit point (sx, sy, sz).
 */
function texEvalCraters(sx, sy, sz, rowCraters, microN, out) {
  let height = 0;
  let rimLight = 0;
  let ejecta = 0;
  let floorTint = 0;

  for (let i = 0; i < rowCraters.length; i++) {
    const c = rowCraters[i];
    const dot = sx * c.cx + sy * c.cy + sz * c.cz;
    if (dot < c.cosOut) continue;

    const ang = Math.acos(texClamp(dot, -1, 1));
    // Gentle rim wobble breaks artificial perfect-circle geometry.
    const q = (ang / c.r) * (1.0 + microN * 0.085);

    if (q < 1.0) {
      let bowl;
      if (c.flatFloor) {
        const wall = texSmoothstep(0.56, 1.0, q);
        bowl = -(1 - wall * wall);
        if (c.centralPeak && q < 0.25) {
          const pk = 1 - q / 0.25;
          bowl += pk * pk * 0.56;
        }
      } else {
        bowl = -(1 - q * q);
      }
      height += bowl * c.depth;
      floorTint += c.floorTint * (1 - q * q * 0.85);
      // Softly shaded bowl transitioning to a broad realistic sunlit lip.
      if (q > 0.72) {
        rimLight += c.bright * 0.36 * texSmoothstep(0.72, 1.0, q);
      } else {
        rimLight -= c.bright * 0.34 * (1 - q * 0.82);
      }
    } else if (q < 2.15) {
      // Broad sloped outer rim & ejecta apron (no harsh thin hoop).
      const flank = 1 - (q - 1.0) / 1.15;
      const ridge = flank * flank * (0.7 + 0.3 * flank);
      height += ridge * c.rim;
      rimLight += ridge * c.bright * 0.68;
    }

    if (c.hasRays && q >= 0.94 && q < 3.8) {
      const b = c.basis;
      const dt = sx * b.tx + sy * b.ty + sz * b.tz;
      const db = sx * b.bx + sy * b.by + sz * b.bz;
      const az = Math.atan2(db, dt);
      // Blend mismatched harmonic frequencies + regolith noise for irregular feathery rays.
      const sA = Math.pow(0.5 + 0.5 * Math.cos(az * c.rayCount + c.rayPhase + microN * 0.4), 6);
      const sB = Math.pow(0.5 + 0.5 * Math.cos(az * (c.rayCount + 3) - c.rayPhase * 1.9), 8);
      const sC = Math.pow(0.5 + 0.5 * Math.sin(az * (c.rayCount * 2 - 2) + c.rayPhase * 0.7), 9);
      const rayNoise = texClamp(0.55 + microN * 0.75, 0.15, 1.25);
      const falloff = Math.pow(1 - (q - 0.94) / 2.86, 2.25);
      ejecta += (sA * 0.55 + sB * 0.42 + sC * 0.30) * falloff * c.rayStrength * rayNoise;
    }
  }

  out[0] = height;
  out[1] = rimLight;
  out[2] = ejecta;
  out[3] = floorTint;
}

// =========================================================================
// 1. SUN, CORONA, AND FLARE
// =========================================================================

const TEX_SUN_STOPS = [
  { t: 0.00, r: 92,  g: 18,  b: 2 },
  { t: 0.18, r: 178, g: 46,  b: 4 },
  { t: 0.40, r: 236, g: 102, b: 8 },
  { t: 0.64, r: 255, g: 168, b: 32 },
  { t: 0.84, r: 255, g: 222, b: 96 },
  { t: 1.00, r: 255, g: 250, b: 218 },
];

function texRenderSun(w, h) {
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const { cosPhi, sinPhi } = texLonTables(w);
  const rgb = [0, 0, 0];

  // Realistic active-belt sunspot clusters.
  const rng = texCreateRng(0x9f12a4d5);
  const spots = [];
  for (let i = 0; i < 9; i++) {
    const hemi = i % 2 === 0 ? 1 : -1;
    const sy = hemi * (0.14 + rng() * 0.30);
    const phi = rng() * Math.PI * 2;
    const xz = Math.sqrt(1 - sy * sy);
    spots.push({
      cx: xz * Math.cos(phi),
      cy: sy,
      cz: xz * Math.sin(phi),
      r: 0.042 + rng() * 0.046,
      cosOut: Math.cos(0.24),
    });
  }

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const rowOff = y * w * 4;

    for (let x = 0; x < w; x++) {
      const sx = sinT * cosPhi[x];
      const sy = cosT;
      const sz = sinT * sinPhi[x];

      // Domain-warped convective filament swirls.
      const wx = texNoise3D(sx * 3.1 + 4.1, sy * 3.1 - 2.3, sz * 3.1 + 1.7) * 0.55;
      const wy = texNoise3D(sx * 3.1 - 6.2, sy * 3.1 + 5.1, sz * 3.1 - 3.4) * 0.55;
      const wz = texNoise3D(sx * 3.1 + 1.9, sy * 3.1 + 3.6, sz * 3.1 - 5.2) * 0.55;

      const superGran = texFbm3D(sx * 4.5 + wx, sy * 4.5 + wy, sz * 4.5 + wz, 2, 2.1, 0.52) * 0.5 + 0.5;
      const filaments = texRidged3D(sx * 7.2 - wx * 0.9, sy * 7.2 + wy * 0.8, sz * 7.2 - wz * 0.9, 2, 2.08, 0.5);
      // Fast 2x2x2 Worley granulation cells: dark intergranular lanes, bright plasma tops.
      const granA = texWorleyGranules3D(sx * 16.0 + wx * 0.65, sy * 16.0 + wy * 0.65, sz * 16.0 + wz * 0.65);
      const granB = texNoise3D(sx * 30.0 + wy * 0.5, sy * 30.0 - wz * 0.5, sz * 30.0 + wx * 0.5) * 0.5 + 0.5;

      let heat = 0.24 + superGran * 0.26 + granA * 0.24 + filaments * 0.18 + granB * 0.10;

      // Subtle bright magnetic faculae concentrated near active latitudes.
      const activeLat = Math.exp(-Math.pow((Math.abs(sy) - 0.28) / 0.22, 2));
      const faculae = Math.max(0, texNoise3D(sx * 9.0 + wx, sy * 9.0, sz * 9.0 + wz) - 0.25);
      heat += faculae * activeLat * 0.34;

      // Sunspots with dark umbra, warm penumbra, and slight surrounding bright ring.
      let spotMul = 1.0;
      for (let i = 0; i < spots.length; i++) {
        const sp = spots[i];
        const dot = sx * sp.cx + sy * sp.cy + sz * sp.cz;
        if (dot < sp.cosOut) continue;
        const ang = Math.acos(texClamp(dot, -1, 1));
        const wobble = 1 + texNoise3D(sx * 24, sy * 24, sz * 24) * 0.22;
        const q = (ang * wobble) / sp.r;
        if (q < 1.9) {
          if (q < 1.15) {
            const umbra = texSmoothstep(0.32, 1.15, q);
            spotMul = Math.min(spotMul, 0.14 + umbra * 0.62);
          } else {
            // Subtle bright facular moat around sunspot group.
            heat += (1 - texSmoothstep(1.15, 1.9, q)) * 0.16;
          }
        }
      }

      const val = texClamp(heat * spotMul, 0, 1);
      texSampleStops(TEX_SUN_STOPS, val, rgb);

      const p = rowOff + x * 4;
      data[p] = rgb[0];
      data[p + 1] = rgb[1];
      data[p + 2] = rgb[2];
      data[p + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

function texRenderSunCorona(w, h) {
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const stops = [
    { t: 0.00, r: 255, g: 252, b: 234 },
    { t: 0.16, r: 255, g: 222, b: 132 },
    { t: 0.36, r: 255, g: 152, b: 48 },
    { t: 0.62, r: 224, g: 68,  b: 14 },
    { t: 0.85, r: 120, g: 18,  b: 2 },
    { t: 1.00, r: 0,   g: 0,   b: 0 },
  ];
  const rgb = [0, 0, 0];

  for (let y = 0; y < h; y++) {
    const dy = (y + 0.5) / h * 2 - 1;
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5) / w * 2 - 1;
      const r = Math.hypot(dx, dy);
      if (r >= 1.0) {
        const p = rowOff + x * 4;
        data[p + 3] = 0;
        continue;
      }

      const ang = Math.atan2(dy, dx);
      // Very soft coronal streamer modulation without harsh spokes.
      const streamer = 1.0
        + 0.055 * Math.sin(ang * 5 + 0.4)
        + 0.038 * Math.cos(ang * 9 - 1.1)
        + 0.025 * Math.sin(ang * 14 + 2.2);

      // Smooth power-law + gaussian core fading cleanly to zero before edge.
      const core = Math.exp(-r * r * 14.5);
      const mid = Math.pow(Math.max(0, 1 - r), 2.8) * 0.72 * streamer;
      const edgeFade = 1 - texSmoothstep(0.68, 0.99, r);
      const alpha = texClamp((core * 0.92 + mid) * edgeFade, 0, 1);

      texSampleStops(stops, texClamp(r * 1.08, 0, 1), rgb);
      const p = rowOff + x * 4;
      data[p] = rgb[0] * (0.4 + alpha * 0.6);
      data[p + 1] = rgb[1] * (0.4 + alpha * 0.6);
      data[p + 2] = rgb[2] * (0.4 + alpha * 0.6);
      data[p + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

function texRenderSunFlare(w, h) {
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let y = 0; y < h; y++) {
    const dy = (y + 0.5) / h * 2 - 1;
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5) / w * 2 - 1;
      const r = Math.hypot(dx, dy);
      if (r >= 0.99) {
        data[rowOff + x * 4 + 3] = 0;
        continue;
      }

      const edgeFade = 1 - texSmoothstep(0.62, 0.98, r);
      const radFade = Math.pow(Math.max(0, 1 - r), 1.9);

      // Primary crisp-soft cross-axis diffraction rays.
      const hRay = Math.exp(-Math.abs(dy) * (24 + r * 36)) * radFade;
      const vRay = Math.exp(-Math.abs(dx) * (24 + r * 36)) * radFade;

      // Subtler 45-degree diagonal rays.
      const d1 = Math.abs(dx - dy) * Math.SQRT1_2;
      const d2 = Math.abs(dx + dy) * Math.SQRT1_2;
      const diagFalloff = Math.pow(Math.max(0, 1 - r * 1.18), 2.4);
      const diagRay = (
        Math.exp(-d1 * (42 + r * 48)) +
        Math.exp(-d2 * (42 + r * 48))
      ) * diagFalloff * 0.42;

      const bloom = Math.exp(-r * r * 26) * 0.72;
      const intensity = texClamp(((hRay + vRay) * 0.62 + diagRay + bloom) * edgeFade, 0, 1);

      // Warm white core tapering into golden-amber rays.
      const warmth = texClamp(r * 1.25, 0, 1);
      const p = rowOff + x * 4;
      data[p] = Math.round(texLerp(255, 255, warmth));
      data[p + 1] = Math.round(texLerp(250, 178, warmth));
      data[p + 2] = Math.round(texLerp(226, 86, warmth));
      data[p + 3] = Math.round(intensity * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

// =========================================================================
// 2. MERCURY & MERCURY BUMP
// =========================================================================

function texBuildMercuryField(w, h) {
  const key = `mercuryField:${w}x${h}`;
  if (texEphemeralCache && texEphemeralCache.has(key)) return texEphemeralCache.get(key);

  const count = w * h;
  const albedo = new Float32Array(count);
  const bump = new Float32Array(count);
  const ejecta = new Float32Array(count);

  const craters = texGetCraters('mercury', 0x4128e7a1, [
    { count: 14,  rMin: 0.095, rMax: 0.21,  pow: 1.5, depth: 0.28, rim: 0.17, bright: 0.11, floorTint: 0.03,  rayProb: 0.30, rayStrength: 0.68 },
    { count: 72,  rMin: 0.036, rMax: 0.092, pow: 1.6, depth: 0.24, rim: 0.14, bright: 0.13, floorTint: -0.06, rayProb: 0.14, rayStrength: 0.72 },
    { count: 250, rMin: 0.014, rMax: 0.035, pow: 1.5, depth: 0.16, rim: 0.10, bright: 0.09, floorTint: -0.04, rayProb: 0.02, rayStrength: 0.55 },
  ]);

  const { cosPhi, sinPhi } = texLonTables(w);
  const rowCraters = [];
  const cOut = [0, 0, 0, 0];

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    texCullCratersForRow(craters, sinT, cosT, rowCraters);
    const rowIdx = y * w;

    for (let x = 0; x < w; x++) {
      const sx = sinT * cosPhi[x];
      const sy = cosT;
      const sz = sinT * sinPhi[x];

      const broad = texFbm3D(sx * 2.6 + 2.1, sy * 2.6 - 1.4, sz * 2.6 + 3.2, 4, 2.08, 0.52);
      const fine = texNoise3D(sx * 16.5, sy * 16.5, sz * 16.5) * 0.55 + texNoise3D(sx * 34.0 + 4.3, sy * 34.0, sz * 34.0) * 0.35;
      texEvalCraters(sx, sy, sz, rowCraters, fine, cOut);

      const idx = rowIdx + x;
      // Subtle Caloris-like bright dusty plain patch.
      const calorisDot = sx * 0.62 + sy * 0.42 + sz * 0.66;
      const caloris = texSmoothstep(0.84, 0.96, calorisDot) * 0.10;

      albedo[idx] = texClamp(0.46 + broad * 0.18 + fine * 0.085 + cOut[1] + cOut[3] + caloris, 0, 1);
      bump[idx] = texClamp(0.50 + broad * 0.16 + fine * 0.11 + cOut[0], 0, 1);
      ejecta[idx] = texClamp(cOut[2], 0, 0.36);
    }
  }

  const res = { albedo, bump, ejecta };
  if (texEphemeralCache) texEphemeralCache.set(key, res);
  return res;
}

function texRenderMercury(w, h) {
  const { albedo, ejecta } = texBuildMercuryField(w, h);
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const stops = [
    { t: 0.00, r: 62,  g: 57,  b: 53 },
    { t: 0.30, r: 108, g: 100, b: 93 },
    { t: 0.58, r: 146, g: 138, b: 129 },
    { t: 0.82, r: 178, g: 170, b: 161 },
    { t: 1.00, r: 212, g: 206, b: 199 },
  ];
  const rgb = [0, 0, 0];

  for (let i = 0; i < w * h; i++) {
    texSampleStops(stops, albedo[i], rgb);
    const ray = ejecta[i];
    const p = i * 4;
    data[p] = Math.round(texClamp(rgb[0] + ray * 115, 0, 255));
    data[p + 1] = Math.round(texClamp(rgb[1] + ray * 112, 0, 255));
    data[p + 2] = Math.round(texClamp(rgb[2] + ray * 106, 0, 255));
    data[p + 3] = 255;
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

function texRenderGrayscale(w, h, field) {
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;
  for (let i = 0; i < w * h; i++) {
    const v = Math.round(texClamp(field[i], 0, 1) * 255);
    const p = i * 4;
    data[p] = v;
    data[p + 1] = v;
    data[p + 2] = v;
    data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// =========================================================================
// 3. VENUS
// =========================================================================

const TEX_VENUS_STOPS = [
  { t: 0.00, r: 162, g: 118, b: 64 },
  { t: 0.25, r: 198, g: 158, b: 96 },
  { t: 0.50, r: 224, g: 192, b: 132 },
  { t: 0.78, r: 241, g: 221, b: 174 },
  { t: 1.00, r: 250, g: 240, b: 210 },
];

function texRenderVenus(w, h) {
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const { cosPhi, sinPhi } = texLonTables(w);
  const rgb = [0, 0, 0];

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const absY = Math.abs(cosT);
    const rowOff = y * w * 4;

    // Chevron super-rotation longitudinal twist around the equator.
    const chevron = absY * absY * 1.45;
    const cosC = Math.cos(chevron);
    const sinC = Math.sin(chevron);

    for (let x = 0; x < w; x++) {
      const rx = sinT * cosPhi[x];
      const ry = cosT;
      const rz = sinT * sinPhi[x];

      // Rotate around Y-axis by chevron angle (strictly seamless!).
      const sx = rx * cosC - rz * sinC;
      const sz = rx * sinC + rz * cosC;

      const wx = texNoise3D(sx * 2.2 + 3.1, ry * 4.5, sz * 2.2 - 1.8) * 0.48;
      const wz = texNoise3D(sx * 2.2 - 4.7, ry * 4.5 + 2.3, sz * 2.2 + 5.1) * 0.48;
      const wy = texNoise3D(sx * 3.0, ry * 5.5 - 3.2, sz * 3.0) * 0.22;

      const swirl = texFbm3D(sx * 1.8 + wx, ry * 6.8 + wy, sz * 1.8 + wz, 4, 2.05, 0.52);
      const streak = texNoise3D(sx * 3.2 - wz * 0.7, ry * 14.5 + wy * 0.6, sz * 3.2 + wx * 0.7);

      const band = Math.sin(ry * 13.5 + swirl * 2.6) * 0.14;
      const polarBright = texSmoothstep(0.68, 0.98, absY) * 0.22;
      const shade = texClamp(0.54 + swirl * 0.28 + band + streak * 0.08 + polarBright, 0, 1);

      texSampleStops(TEX_VENUS_STOPS, shade, rgb);
      const p = rowOff + x * 4;
      data[p] = rgb[0];
      data[p + 1] = rgb[1];
      data[p + 2] = rgb[2];
      data[p + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

// =========================================================================
// 4. EARTH (DIFFUSE, BUMP, SPECULAR, CLOUDS)
// =========================================================================

function texBuildEarthField(w, h) {
  const key = `earthField:${w}x${h}`;
  if (texEphemeralCache && texEphemeralCache.has(key)) return texEphemeralCache.get(key);

  const count = w * h;
  const elev = new Float32Array(count);
  const moist = new Float32Array(count);
  const ridge = new Float32Array(count);
  const detail = new Float32Array(count);

  const { cosPhi, sinPhi } = texLonTables(w);

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const rowIdx = y * w;

    // Antarctica southern continent bias; keep Arctic polar region mostly open sea ice.
    const antarcticBias = texSmoothstep(-0.84, -0.95, cosT) * 0.52;
    const arcticOceanBias = texSmoothstep(0.88, 0.97, cosT) * 0.22;

    for (let x = 0; x < w; x++) {
      const sx = sinT * cosPhi[x];
      const sy = cosT;
      const sz = sinT * sinPhi[x];

      // Domain warp produces organic curved coastlines and tectonic continents.
      const wx = texNoise3D(sx * 1.9 + 5.2, sy * 1.9 - 3.1, sz * 1.9 + 1.4) * 0.42;
      const wy = texNoise3D(sx * 1.9 - 2.7, sy * 1.9 + 4.4, sz * 1.9 - 6.1) * 0.38;
      const wz = texNoise3D(sx * 1.9 + 3.8, sy * 1.9 + 1.9, sz * 1.9 - 2.5) * 0.42;

      const cont = texFbm3D(sx * 2.15 + wx, sy * 2.15 + wy, sz * 2.15 + wz, 4, 2.08, 0.51);
      const rg = texRidged3D(sx * 5.2 + wx * 0.7, sy * 5.2 + wy * 0.7, sz * 5.2 + wz * 0.7, 2, 2.15, 0.5);
      const m = texFbm3D(sx * 2.4 - 11.4 + wz * 0.35, sy * 2.4 + 7.2, sz * 2.4 + 5.9 + wx * 0.35, 2, 2.05, 0.5);
      const dt = texNoise3D(sx * 18.0 + 1.2, sy * 18.0 - 2.4, sz * 18.0 + 3.7);

      const idx = rowIdx + x;
      // Offset threshold so ~70% of globe is ocean and ~30% is rich continental land.
      let hVal = cont - 0.06 + antarcticBias - arcticOceanBias;
      if (hVal > 0) {
        hVal += rg * 0.22 * texSmoothstep(0.0, 0.22, hVal);
      }
      elev[idx] = hVal;
      moist[idx] = texClamp(m * 0.78 + 0.5, 0, 1);
      ridge[idx] = rg;
      detail[idx] = dt;
    }
  }

  const res = { elev, moist, ridge, detail };
  if (texEphemeralCache) texEphemeralCache.set(key, res);
  return res;
}

function texRenderEarth(w, h) {
  const { elev, moist, detail } = texBuildEarthField(w, h);
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const oceanStops = [
    { t: -0.55, r: 6,  g: 22,  b: 56 },
    { t: -0.26, r: 10, g: 48,  b: 102 },
    { t: -0.09, r: 18, g: 88,  b: 148 },
    { t: -0.024, r: 30, g: 146, b: 170 },
    { t: 0.00,  r: 68, g: 194, b: 188 },
  ];
  const rgb = [0, 0, 0];

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const sy = Math.cos(v * Math.PI);
    const absY = Math.abs(sy);
    const rowIdx = y * w;

    // Subtropical desert belt peaked near ~22° latitude (sin 22° ≈ 0.37).
    const desertBelt = Math.exp(-Math.pow((absY - 0.37) / 0.24, 2));

    for (let x = 0; x < w; x++) {
      const idx = rowIdx + x;
      const e = elev[idx];
      const m = moist[idx];
      const dt = detail[idx];

      // Realistic polar ice caps: Arctic pack (>69°N) and Antarctica (>64°S).
      const arcticIce = sy > 0.934 + dt * 0.042;
      const antarcticIce = sy < -0.902 + dt * 0.046;

      let r;
      let g;
      let b;

      if (arcticIce || antarcticIce) {
        const glacial = texClamp(0.88 + dt * 0.07 + (e > 0 ? e * 0.15 : 0), 0.78, 1);
        r = 218 + glacial * 32;
        g = 230 + glacial * 22;
        b = 242 + glacial * 13;
      } else if (e < 0) {
        texSampleStops(oceanStops, e, rgb);
        const shimmer = dt * 4.5;
        r = rgb[0] + shimmer * 0.6;
        g = rgb[1] + shimmer * 0.9;
        b = rgb[2] + shimmer * 1.1;
      } else {
        // Base vegetation transitioning from lush tropical emerald to temperate olive & boreal tundra.
        const trop = 1 - texSmoothstep(0.18, 0.48, absY);
        const boreal = texSmoothstep(0.64, 0.86, absY);

        // Lowland lush forest / grassland blend.
        let lr = texLerp(56, 26, trop);
        let lg = texLerp(108, 94, trop);
        let lb = texLerp(52, 42, trop);

        // Drier grasslands / savanna.
        const grassMix = texSmoothstep(0.64, 0.32, m);
        lr = texLerp(lr, 134, grassMix * 0.78);
        lg = texLerp(lg, 140, grassMix * 0.70);
        lb = texLerp(lb, 68, grassMix * 0.68);

        // Subtropical deserts (Sahara, Arabia, Outback).
        const aridity = texSmoothstep(0.72, 0.30, m) * desertBelt;
        const desertR = 212 + dt * 16;
        const desertG = 174 + dt * 14;
        const desertB = 112 + dt * 12;
        lr = texLerp(lr, desertR, aridity * 0.98);
        lg = texLerp(lg, desertG, aridity * 0.98);
        lb = texLerp(lb, desertB, aridity * 0.98);

        // Boreal tundra / cool slate-moss near high latitudes.
        lr = texLerp(lr, 108, boreal * 0.65);
        lg = texLerp(lg, 110, boreal * 0.60);
        lb = texLerp(lb, 88, boreal * 0.62);

        // Warm sandy coastline fringe on dry/low shores.
        const beach = (1 - texSmoothstep(0.0, 0.022, e)) * (0.25 + aridity * 0.75);
        lr = texLerp(lr, 206, beach * 0.72);
        lg = texLerp(lg, 188, beach * 0.72);
        lb = texLerp(lb, 144, beach * 0.72);

        // Alpine rock highlands.
        const alpine = texSmoothstep(0.24, 0.44, e);
        lr = texLerp(lr, 126 + dt * 14, alpine * 0.85);
        lg = texLerp(lg, 118 + dt * 12, alpine * 0.85);
        lb = texLerp(lb, 110 + dt * 12, alpine * 0.85);

        // Crisp snow-capped peaks (avoid huge solid white blobs in subpolar lowlands).
        const snowThresh = texLerp(0.49, 0.34, boreal);
        const snow = texSmoothstep(snowThresh - 0.05, snowThresh + 0.06, e + dt * 0.025);
        lr = texLerp(lr, 238, snow);
        lg = texLerp(lg, 242, snow);
        lb = texLerp(lb, 248, snow);

        // Micro relief shading variation for crisp continental texture.
        const micro = 1 + dt * 0.085;
        r = lr * micro;
        g = lg * micro;
        b = lb * micro;
      }

      const p = idx * 4;
      data[p] = Math.round(texClamp(r, 0, 255));
      data[p + 1] = Math.round(texClamp(g, 0, 255));
      data[p + 2] = Math.round(texClamp(b, 0, 255));
      data[p + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

function texRenderEarthBump(w, h) {
  const { elev, detail } = texBuildEarthField(w, h);
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let i = 0; i < w * h; i++) {
    const e = elev[i];
    let val;
    if (e < 0) {
      val = 0.02;
    } else {
      val = 0.18 + texClamp(e * 1.48, 0, 0.80) + detail[i] * 0.04;
    }
    const g = Math.round(texClamp(val, 0, 1) * 255);
    const p = i * 4;
    data[p] = g;
    data[p + 1] = g;
    data[p + 2] = g;
    data[p + 3] = 255;
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

function texRenderEarthSpecular(w, h) {
  const { elev, detail } = texBuildEarthField(w, h);
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const sy = Math.cos(v * Math.PI);
    const rowIdx = y * w;
    for (let x = 0; x < w; x++) {
      const idx = rowIdx + x;
      const e = elev[idx];
      const dt = detail[idx];
      const isIce = sy > 0.934 + dt * 0.042 || sy < -0.902 + dt * 0.046;

      let s;
      if (isIce) {
        s = 46;
      } else if (e < 0) {
        // Bright gleaming open oceans, slightly softer on shallow shelves.
        s = texLerp(192, 242, texSmoothstep(-0.005, -0.06, e));
      } else {
        s = 18;
      }
      const p = idx * 4;
      data[p] = s;
      data[p + 1] = s;
      data[p + 2] = s;
      data[p + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

function texRenderEarthClouds(w, h) {
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const { cosPhi, sinPhi } = texLonTables(w);

  // Cyclonic spiral storm systems distributed across mid-latitudes and tropics.
  const rng = texCreateRng(0x3a67b92c);
  const storms = [];
  for (let i = 0; i < 6; i++) {
    const hemi = i % 2 === 0 ? 1 : -1;
    const sy = hemi * (0.22 + rng() * 0.44);
    const phi = rng() * Math.PI * 2;
    const xz = Math.sqrt(1 - sy * sy);
    const cx = xz * Math.cos(phi);
    const cz = xz * Math.sin(phi);
    storms.push({
      cx,
      cy: sy,
      cz,
      xz,
      r: 0.22 + rng() * 0.12,
      cosOut: Math.cos(0.36),
      twist: hemi * (1.85 + rng() * 0.85),
      basis: texTangentBasis(cx, sy, cz),
    });
  }

  const rowStorms = [];

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    texCullCratersForRow(storms, sinT, cosT, rowStorms);
    const rowOff = y * w * 4;

    // Gentle ITCZ equatorial + mid-latitude storm track bias.
    const absY = Math.abs(cosT);
    const itcz = Math.exp(-Math.pow(absY / 0.16, 2)) * 0.08;
    const midTrack = Math.exp(-Math.pow((absY - 0.60) / 0.18, 2)) * 0.08;

    for (let x = 0; x < w; x++) {
      let sx = sinT * cosPhi[x];
      let sy = cosT;
      let sz = sinT * sinPhi[x];

      // Apply natural gentle cyclonic shear deflection (no harsh pinwheel eye holes).
      let stormBoost = 0;
      for (let i = 0; i < rowStorms.length; i++) {
        const st = rowStorms[i];
        const dot = sx * st.cx + sy * st.cy + sz * st.cz;
        if (dot < st.cosOut) continue;
        const ang = Math.acos(texClamp(dot, -1, 1));
        if (ang >= st.r) continue;
        const b = st.basis;
        const q = ang / st.r;
        const k = 1 - q;
        const sw = st.twist * k * k;
        const cS = Math.cos(sw);
        const sS = Math.sin(sw);
        const dt = sx * b.tx + sy * b.ty + sz * b.tz;
        const db = sx * b.bx + sy * b.by + sz * b.bz;
        const rdt = dt * cS - db * sS;
        const rdb = dt * sS + db * cS;
        sx = st.cx * dot + b.tx * rdt + b.bx * rdb;
        sy = st.cy * dot + b.ty * rdt + b.by * rdb;
        sz = st.cz * dot + b.tz * rdt + b.bz * rdb;
        const softEye = texSmoothstep(0.0, 0.12, q);
        stormBoost = Math.max(stormBoost, k * k * 0.19 * (0.55 + 0.45 * softEye));
      }

      const wx = texNoise3D(sx * 2.8 + 7.1, sy * 2.8 - 4.3, sz * 2.8 + 2.2) * 0.45;
      const wy = texNoise3D(sx * 2.8 - 3.6, sy * 2.8 + 6.2, sz * 2.8 - 1.9) * 0.35;
      const wz = texNoise3D(sx * 2.8 + 1.4, sy * 2.8 + 2.9, sz * 2.8 - 5.4) * 0.45;

      const base = texFbm3D(sx * 3.1 + wx, sy * 4.5 + wy, sz * 3.1 + wz, 3, 2.12, 0.52) * 0.5 + 0.5;
      const wisp = texNoise3D(sx * 10.5 - wz * 0.5, sy * 13.0 + wy * 0.5, sz * 10.5 + wx * 0.5) * 0.14;
      const raw = base + wisp + itcz + midTrack + stormBoost;

      // Clear skies stay truly alpha = 0 so oceans/continents gleam cleanly underneath.
      const alpha = texSmoothstep(0.54, 0.85, raw);
      const thickness = texSmoothstep(0.66, 0.94, raw);
      const lum = Math.round(texLerp(255, 226, thickness * 0.45));

      const p = rowOff + x * 4;
      data[p] = lum;
      data[p + 1] = Math.round(texLerp(255, 232, thickness * 0.45));
      data[p + 2] = Math.round(texLerp(255, 240, thickness * 0.35));
      data[p + 3] = Math.round(alpha * 234);
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

// =========================================================================
// 5. MOON & MOON BUMP
// =========================================================================

function texBuildMoonField(w, h) {
  const key = `moonField:${w}x${h}`;
  if (texEphemeralCache && texEphemeralCache.has(key)) return texEphemeralCache.get(key);

  const count = w * h;
  const albedo = new Float32Array(count);
  const bump = new Float32Array(count);
  const ejecta = new Float32Array(count);

  const craters = texGetCraters('moon', 0x77b43c19, [
    { count: 10,  rMin: 0.095, rMax: 0.20,  pow: 1.5, depth: 0.25, rim: 0.14, bright: 0.11, floorTint: -0.07, rayProb: 0.35, rayStrength: 0.72 },
    { count: 58,  rMin: 0.038, rMax: 0.090, pow: 1.5, depth: 0.23, rim: 0.14, bright: 0.14, floorTint: -0.05, rayProb: 0.12, rayStrength: 0.70 },
    { count: 190, rMin: 0.015, rMax: 0.036, pow: 1.5, depth: 0.16, rim: 0.10, bright: 0.10, floorTint: -0.04, rayProb: 0.02, rayStrength: 0.50 },
  ]);

  // Add iconic Tycho-like bright south mid-latitude ray crater.
  const tychoKey = 'moonTychoAdded';
  if (!TEX_CRATER_CACHE.has(tychoKey)) {
    const cy = -0.66;
    const xz = Math.sqrt(1 - cy * cy);
    const cx = xz * 0.85;
    const cz = xz * 0.52;
    craters.unshift({
      cx, cy, cz, xz,
      r: 0.056, rOut: 0.52, cosOut: Math.cos(0.52),
      depth: 0.28, rim: 0.20, bright: 0.20, floorTint: 0.02,
      centralPeak: true, flatFloor: true,
      hasRays: true, rayCount: 8, rayPhase: 0.7, rayStrength: 0.28,
      basis: texTangentBasis(cx, cy, cz),
    });
    TEX_CRATER_CACHE.set(tychoKey, true);
  }

  const { cosPhi, sinPhi } = texLonTables(w);
  const rowCraters = [];
  const cOut = [0, 0, 0, 0];

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    texCullCratersForRow(craters, sinT, cosT, rowCraters);
    const rowIdx = y * w;

    for (let x = 0; x < w; x++) {
      const sx = sinT * cosPhi[x];
      const sy = cosT;
      const sz = sinT * sinPhi[x];

      // Dark basalt maria patches weighted toward one hemisphere like Earth's nearside.
      const wx = texNoise3D(sx * 1.9 + 1.2, sy * 1.9, sz * 1.9 - 2.3) * 0.42;
      const wz = texNoise3D(sx * 1.9 - 3.1, sy * 1.9 + 2.4, sz * 1.9) * 0.42;
      const mariaNoise = texFbm3D(sx * 1.85 + wx, sy * 1.85, sz * 1.85 + wz, 3, 2.05, 0.5);
      const nearSideBias = texSmoothstep(-0.35, 0.65, sx * 0.72 + sz * 0.52 + sy * 0.25) * 0.24;
      const mariaMask = texSmoothstep(0.05, 0.34, mariaNoise + nearSideBias - 0.14);

      const highland = texFbm3D(sx * 6.5, sy * 6.5, sz * 6.5, 3, 2.1, 0.5);
      const micro = texNoise3D(sx * 24.0, sy * 24.0, sz * 24.0) * 0.65 + texNoise3D(sx * 44.0 + 3.1, sy * 44.0, sz * 44.0) * 0.35;
      texEvalCraters(sx, sy, sz, rowCraters, micro, cOut);

      const baseAlbedo = texLerp(0.67, 0.28, mariaMask);
      const craterScale = texLerp(1.0, 0.58, mariaMask);
      const idx = rowIdx + x;

      albedo[idx] = texClamp(baseAlbedo + highland * 0.10 + micro * 0.068 + cOut[1] + cOut[3], 0, 1);
      bump[idx] = texClamp(0.56 - mariaMask * 0.18 + highland * 0.13 * craterScale + micro * 0.095 + cOut[0] * craterScale, 0, 1);
      ejecta[idx] = texClamp(cOut[2], 0, 0.38);
    }
  }

  const res = { albedo, bump, ejecta };
  if (texEphemeralCache) texEphemeralCache.set(key, res);
  return res;
}

function texRenderMoon(w, h) {
  const { albedo, ejecta } = texBuildMoonField(w, h);
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const stops = [
    { t: 0.00, r: 58,  g: 60,  b: 65 },
    { t: 0.32, r: 94,  g: 96,  b: 100 },
    { t: 0.62, r: 158, g: 158, b: 155 },
    { t: 0.86, r: 194, g: 193, b: 189 },
    { t: 1.00, r: 224, g: 224, b: 220 },
  ];
  const rgb = [0, 0, 0];

  for (let i = 0; i < w * h; i++) {
    texSampleStops(stops, albedo[i], rgb);
    const ray = ejecta[i];
    const p = i * 4;
    data[p] = Math.round(texClamp(rgb[0] + ray * 112, 0, 255));
    data[p + 1] = Math.round(texClamp(rgb[1] + ray * 112, 0, 255));
    data[p + 2] = Math.round(texClamp(rgb[2] + ray * 110, 0, 255));
    data[p + 3] = 255;
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

// =========================================================================
// 6. MARS & MARS BUMP
// =========================================================================

function texBuildMarsField(w, h) {
  const key = `marsField:${w}x${h}`;
  if (texEphemeralCache && texEphemeralCache.has(key)) return texEphemeralCache.get(key);

  const count = w * h;
  const albedo = new Float32Array(count);
  const bump = new Float32Array(count);
  const canyon = new Float32Array(count);
  const ice = new Float32Array(count);

  const craters = texGetCraters('mars', 0x6c24f8d3, [
    { count: 10,  rMin: 0.085, rMax: 0.16,  pow: 1.5, depth: 0.16, rim: 0.11, bright: 0.06, floorTint: -0.05 },
    { count: 44,  rMin: 0.036, rMax: 0.082, pow: 1.6, depth: 0.13, rim: 0.09, bright: 0.06, floorTint: -0.04 },
    { count: 92,  rMin: 0.016, rMax: 0.034, pow: 1.4, depth: 0.09, rim: 0.06, bright: 0.04, floorTint: -0.02 },
  ]);

  const { cosPhi, sinPhi } = texLonTables(w);
  const rowCraters = [];
  const cOut = [0, 0, 0, 0];

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    texCullCratersForRow(craters, sinT, cosT, rowCraters);
    const rowIdx = y * w;

    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const sx = sinT * cosPhi[x];
      const sy = cosT;
      const sz = sinT * sinPhi[x];

      const wx = texNoise3D(sx * 2.1 + 3.2, sy * 2.1 - 1.5, sz * 2.1 + 4.4) * 0.4;
      const wz = texNoise3D(sx * 2.1 - 2.6, sy * 2.1 + 3.7, sz * 2.1 - 1.8) * 0.4;
      const base = texFbm3D(sx * 2.7 + wx, sy * 2.7, sz * 2.7 + wz, 3, 2.08, 0.52);
      const basalt = texFbm3D(sx * 2.1 - 6.4, sy * 2.1 + 2.8, sz * 2.1 + 5.1, 3, 2.05, 0.5);
      const fine = texNoise3D(sx * 18.0, sy * 18.0, sz * 18.0) * 0.65 + texNoise3D(sx * 36.0 + 2.1, sy * 36.0, sz * 36.0) * 0.35;

      texEvalCraters(sx, sy, sz, rowCraters, fine, cOut);

      // Iconic Valles Marineris branching canyon rift (around u ≈ 0.46, seamless).
      let valles = 0;
      const dLon = (u - 0.46) * Math.PI * 2;
      if (Math.abs(dLon) < 0.78 && Math.abs(sy + 0.14) < 0.18) {
        const arc = Math.cos((dLon / 0.78) * Math.PI * 0.5);
        const warpV = texFbm3D(sx * 11, sy * 11, sz * 11, 2) * 0.042;
        const yCurveA = -0.14 + Math.sin(dLon * 2.1) * 0.024 + warpV;
        const yCurveB = yCurveA + 0.036 * Math.sin(dLon * 3.4 + 0.8);
        const distA = Math.abs(sy - yCurveA);
        const distB = Math.abs(sy - yCurveB);
        const halfA = (0.022 + 0.012 * Math.max(0, Math.cos(dLon * 4.2))) * arc + 0.005;
        const riftA = (1 - texSmoothstep(halfA * 0.32, halfA * 1.45, distA)) * arc;
        const riftB = (1 - texSmoothstep(0.004, 0.018 * arc + 0.004, distB)) * arc * 0.55;
        valles = texClamp(Math.max(riftA, riftB), 0, 1);
      }

      // Subtle Olympus Mons-like shield volcano dome.
      const olympusDot = sx * (-0.52) + sy * 0.31 + sz * (-0.79);
      const olympus = texSmoothstep(0.986, 0.999, olympusDot) * 0.24;

      // Crisp realistic polar ice caps (~70°N and ~71°S) with spiral trough breakup.
      const spiralNoise = texNoise3D(sx * 12, sy * 12, sz * 12) * 0.026;
      const northCap = texSmoothstep(0.935 + spiralNoise, 0.962 + spiralNoise, sy);
      const southCap = texSmoothstep(-0.942 + spiralNoise, -0.966 + spiralNoise, sy);
      const capVal = Math.max(northCap, southCap);

      const idx = rowIdx + x;
      // Dark basaltic regions (Syrtis Major / Acidalia) lower albedo cleanly.
      const darkPatch = texSmoothstep(0.06, 0.34, basalt) * 0.32;

      albedo[idx] = texClamp(0.58 + base * 0.22 - darkPatch + fine * 0.072 + cOut[1] + cOut[3] + olympus * 0.18, 0, 1);
      bump[idx] = texClamp(0.52 + base * 0.18 + fine * 0.095 + cOut[0] + olympus - valles * 0.42, 0, 1);
      canyon[idx] = valles;
      ice[idx] = capVal;
    }
  }

  const res = { albedo, bump, canyon, ice };
  if (texEphemeralCache) texEphemeralCache.set(key, res);
  return res;
}

function texRenderMars(w, h) {
  const { albedo, canyon, ice } = texBuildMarsField(w, h);
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const stops = [
    { t: 0.00, r: 74,  g: 46,  b: 35 },
    { t: 0.26, r: 126, g: 64,  b: 40 },
    { t: 0.50, r: 178, g: 92,  b: 52 },
    { t: 0.74, r: 210, g: 128, b: 78 },
    { t: 1.00, r: 230, g: 164, b: 112 },
  ];
  const rgb = [0, 0, 0];

  for (let i = 0; i < w * h; i++) {
    texSampleStops(stops, albedo[i], rgb);
    const v = canyon[i];
    const cap = ice[i];

    // Deepen rust-brown shadow along Valles Marineris floor.
    let r = texLerp(rgb[0], 82, v * 0.78);
    let g = texLerp(rgb[1], 40, v * 0.80);
    let b = texLerp(rgb[2], 26, v * 0.78);

    // Blend pale rose-white CO2/water polar ice caps.
    r = texLerp(r, 244, cap);
    g = texLerp(g, 232, cap);
    b = texLerp(b, 224, cap);

    const p = i * 4;
    data[p] = Math.round(texClamp(r, 0, 255));
    data[p + 1] = Math.round(texClamp(g, 0, 255));
    data[p + 2] = Math.round(texClamp(b, 0, 255));
    data[p + 3] = 255;
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

// =========================================================================
// 7. JUPITER (WITH GREAT RED SPOT)
// =========================================================================

// Curated north-to-south zonal band stops indexed by v (0 = North Pole, 1 = South Pole).
const TEX_JUPITER_BANDS = [
  { t: 0.00, r: 102, g: 96,  b: 92 },  // North Polar Hood
  { t: 0.09, r: 132, g: 118, b: 102 },
  { t: 0.16, r: 186, g: 162, b: 130 }, // N.N. Temp Zone
  { t: 0.22, r: 158, g: 112, b: 78 },  // N. Temp Belt
  { t: 0.28, r: 224, g: 208, b: 182 }, // N. Trop Zone
  { t: 0.35, r: 158, g: 92,  b: 58 },  // N. Equatorial Belt (rich sienna)
  { t: 0.40, r: 182, g: 118, b: 78 },
  { t: 0.45, r: 234, g: 220, b: 194 }, // Equatorial Zone (warm cream)
  { t: 0.51, r: 226, g: 206, b: 176 },
  { t: 0.56, r: 172, g: 96,  b: 58 },  // S. Equatorial Belt north edge
  { t: 0.61, r: 154, g: 76,  b: 46 },  // S. Equatorial Belt core (hosts GRS)
  { t: 0.65, r: 196, g: 134, b: 92 },
  { t: 0.70, r: 232, g: 218, b: 192 }, // S. Tropical Zone
  { t: 0.76, r: 164, g: 118, b: 84 },  // S. Temperate Belt
  { t: 0.82, r: 214, g: 198, b: 172 }, // S. Temperate Zone
  { t: 0.89, r: 144, g: 122, b: 102 },
  { t: 1.00, r: 96,  g: 92,  b: 90 },  // South Polar Hood
];

function texRenderJupiter(w, h) {
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const { cosPhi, sinPhi } = texLonTables(w);
  const rgb = [0, 0, 0];

  // Great Red Spot centered around latitude ~-22°S (v ≈ 0.62) and u ≈ 0.45.
  const grsV = 0.62;
  const grsU = 0.45;
  const grsTheta = grsV * Math.PI;
  const grsPhi = (grsU - 0.5) * Math.PI * 2;
  const grsCx = Math.sin(grsTheta) * Math.cos(grsPhi);
  const grsCy = Math.cos(grsTheta);
  const grsCz = Math.sin(grsTheta) * Math.sin(grsPhi);
  const grsBasis = texTangentBasis(grsCx, grsCy, grsCz);
  const grsRx = 0.245; // Angular semi-major axis (longitudinal)
  const grsRy = 0.118; // Angular semi-minor axis (latitudinal)
  const grsOuterDot = Math.cos(0.45);

  // Small iconic white ovals in the southern temperate belt.
  const ovals = [
    { u: 0.22, v: 0.74, rx: 0.068, ry: 0.036 },
    { u: 0.73, v: 0.75, rx: 0.056, ry: 0.032 },
    { u: 0.86, v: 0.71, rx: 0.044, ry: 0.026 },
  ].map((o) => {
    const t = o.v * Math.PI;
    const p = (o.u - 0.5) * Math.PI * 2;
    const cx = Math.sin(t) * Math.cos(p);
    const cy = Math.cos(t);
    const cz = Math.sin(t) * Math.sin(p);
    return {
      cx, cy, cz, rx: o.rx, ry: o.ry, cosOut: Math.cos(o.rx * 1.4),
      basis: texTangentBasis(cx, cy, cz),
    };
  });

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const rowOff = y * w * 4;

    // Amplify Kelvin-Helmholtz eddies near belt shear interfaces.
    const shear = 0.6 + 0.4 * Math.abs(Math.sin(v * Math.PI * 10.0));
    const festoonBand = Math.exp(-Math.pow((v - 0.415) / 0.028, 2));

    for (let x = 0; x < w; x++) {
      const sx = sinT * cosPhi[x];
      const sy = cosT;
      const sz = sinT * sinPhi[x];

      // Stretch noise along longitude (smaller X/Z scale, higher Y scale) while keeping 3D symmetry.
      const wx = texNoise3D(sx * 2.6 + 4.1, sy * 9.5 - 1.3, sz * 2.6 + 2.7) * 0.42;
      const wz = texNoise3D(sx * 2.6 - 3.3, sy * 9.5 + 2.5, sz * 2.6 - 4.1) * 0.42;
      const eddy = texFbm3D(sx * 3.4 + wx, sy * 15.0, sz * 3.4 + wz, 3, 2.08, 0.52);
      const streak = texNoise3D(sx * 5.2 - wz * 0.8, sy * 28.0, sz * 5.2 + wx * 0.8);

      // Deflect zonal belts smoothly around the Great Red Spot hollow.
      let vWarp = v + (eddy * 0.032 + streak * 0.010) * shear;
      let grsAlpha = 0;
      let grsR = 0;
      let grsG = 0;
      let grsB = 0;

      const dotG = sx * grsCx + sy * grsCy + sz * grsCz;
      if (dotG > grsOuterDot) {
        const dt = sx * grsBasis.tx + sy * grsBasis.ty + sz * grsBasis.tz;
        const db = sx * grsBasis.bx + sy * grsBasis.by + sz * grsBasis.bz;
        // Align oval axes neatly with planet's east-west / north-south tangent.
        const nx = dt / grsRx;
        const ny = db / grsRy;
        const ell = Math.hypot(nx, ny);

        // White collar deflection sweeping outward around the spot.
        if (ell < 1.65) {
          const push = (1 - texSmoothstep(0.65, 1.65, ell));
          const northSide = db >= 0 ? 1 : -1;
          vWarp -= northSide * push * 0.028;
        }

        if (ell < 1.08) {
          const ang = Math.atan2(ny, nx);
          const swirlAng = ang + Math.pow(Math.max(0, 1 - ell), 1.45) * 5.2;
          const swNoise = texNoise3D(
            Math.cos(swirlAng) * ell * 3.6 + 5.1,
            Math.sin(swirlAng) * ell * 3.6 - 2.3,
            ell * 4.5 + 1.8
          );
          const bands = Math.sin(ell * 14.0 + swNoise * 2.4) * 0.5 + 0.5;
          const collar = texSmoothstep(0.84, 1.06, ell);
          const core = 1 - texSmoothstep(0.0, 0.42, ell);

          // Rich terracotta / crimson / coral-salmon vortex eye softly integrated with collar.
          grsR = texLerp(196 + bands * 32, 142, core);
          grsG = texLerp(72 + bands * 38, 42, core);
          grsB = texLerp(42 + bands * 24, 26, core);
          grsR = texLerp(grsR, 232, collar * 0.65);
          grsG = texLerp(grsG, 214, collar * 0.65);
          grsB = texLerp(grsB, 188, collar * 0.65);
          grsAlpha = 1 - texSmoothstep(0.84, 1.08, ell);
        }
      }

      texSampleStops(TEX_JUPITER_BANDS, texClamp(vWarp, 0, 1), rgb);

      // Subtle bluish-slate equatorial festoons dripping southward from NEB.
      const festoonWave = Math.max(0, texNoise3D(sx * 9.5 + 2.0, sy * 10.0, sz * 9.5 - 1.5) - 0.12);
      const festoon = festoonWave * festoonBand * 1.45;
      let r = texLerp(rgb[0], 112, festoon * 0.65);
      let g = texLerp(rgb[1], 124, festoon * 0.55);
      let b = texLerp(rgb[2], 142, festoon * 0.50);

      // Subtle micro-contrast across turbulent cloud tops.
      const mod = 1 + eddy * 0.08 + streak * 0.06;
      r *= mod;
      g *= mod;
      b *= mod;

      // Subtle white ovals in southern temperate region.
      for (let i = 0; i < ovals.length; i++) {
        const ov = ovals[i];
        if (sx * ov.cx + sy * ov.cy + sz * ov.cz < ov.cosOut) continue;
        const dt = sx * ov.basis.tx + sy * ov.basis.ty + sz * ov.basis.tz;
        const db = sx * ov.basis.bx + sy * ov.basis.by + sz * ov.basis.bz;
        const ell = Math.hypot(dt / ov.rx, db / ov.ry);
        if (ell < 1.0) {
          const oa = 1 - texSmoothstep(0.35, 1.0, ell);
          r = texLerp(r, 236, oa * 0.78);
          g = texLerp(g, 224, oa * 0.78);
          b = texLerp(b, 202, oa * 0.78);
        }
      }

      if (grsAlpha > 0) {
        r = texLerp(r, grsR, grsAlpha);
        g = texLerp(g, grsG, grsAlpha);
        b = texLerp(b, grsB, grsAlpha);
      }

      const p = rowOff + x * 4;
      data[p] = Math.round(texClamp(r, 0, 255));
      data[p + 1] = Math.round(texClamp(g, 0, 255));
      data[p + 2] = Math.round(texClamp(b, 0, 255));
      data[p + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

// =========================================================================
// 8. SATURN & SATURN RING
// =========================================================================

const TEX_SATURN_BANDS = [
  { t: 0.00, r: 122, g: 124, b: 108 }, // Olive-grey North Polar hexagon tint
  { t: 0.11, r: 158, g: 146, b: 118 },
  { t: 0.20, r: 204, g: 184, b: 138 },
  { t: 0.29, r: 192, g: 168, b: 120 },
  { t: 0.37, r: 224, g: 202, b: 152 },
  { t: 0.44, r: 238, g: 222, b: 178 }, // Creamy bright Equatorial Zone
  { t: 0.52, r: 232, g: 214, b: 168 },
  { t: 0.59, r: 208, g: 182, b: 130 }, // Warm butterscotch
  { t: 0.68, r: 222, g: 200, b: 150 },
  { t: 0.77, r: 196, g: 174, b: 128 },
  { t: 0.87, r: 164, g: 150, b: 118 },
  { t: 1.00, r: 118, g: 118, b: 106 }, // Olive-grey South Pole
];

function texRenderSaturn(w, h) {
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const { cosPhi, sinPhi } = texLonTables(w);
  const rgb = [0, 0, 0];

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const rowOff = y * w * 4;
    const northHex = texSmoothstep(0.76, 0.96, cosT);

    for (let x = 0; x < w; x++) {
      const sx = sinT * cosPhi[x];
      const sy = cosT;
      const sz = sinT * sinPhi[x];

      // Silky gentle turbulence preserving Saturn's serene golden aesthetic.
      const n = texFbm3D(sx * 2.2 + 1.8, sy * 12.0, sz * 2.2 - 3.4, 3, 2.04, 0.48);
      const streak = texNoise3D(sx * 3.8, sy * 32.0, sz * 3.8) * 0.032;

      // Subtle 6-sided polar hexagon shading cue in the far north.
      let hexMod = 0;
      if (northHex > 0) {
        const phi = Math.atan2(sz, sx);
        hexMod = Math.cos(phi * 6.0) * 0.015 * northHex;
      }

      const vEff = texClamp(v + n * 0.011 + hexMod, 0, 1);
      texSampleStops(TEX_SATURN_BANDS, vEff, rgb);

      const micro = 1 + n * 0.035 + streak;
      const p = rowOff + x * 4;
      data[p] = Math.round(texClamp(rgb[0] * micro, 0, 255));
      data[p + 1] = Math.round(texClamp(rgb[1] * micro, 0, 255));
      data[p + 2] = Math.round(texClamp(rgb[2] * micro, 0, 255));
      data[p + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

function texRenderSaturnRing(w, h) {
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  // Deterministic radial ringlet profile (u = 0 inner, u = 1 outer).
  const rng = texCreateRng(0x883b5d21);
  const fineNoise = new Float32Array(w);
  let acc = 0.5;
  for (let x = 0; x < w; x++) {
    acc = texLerp(acc, rng(), 0.34);
    fineNoise[x] = acc;
  }

  for (let x = 0; x < w; x++) {
    const u = x / (w - 1);
    const fn = fineNoise[x];
    const ringlets =
      Math.sin(u * 190.0) * 0.25 +
      Math.sin(u * 420.0 + 1.3) * 0.20 +
      Math.sin(u * 860.0 + 0.7) * 0.14 +
      (fn - 0.5) * 0.85;

    let r = 200;
    let g = 180;
    let b = 148;
    let a = 0;

    if (u < 0.16) {
      // C Ring (dusky translucent inner crepe ring).
      const fadeIn = texSmoothstep(0.005, 0.032, u);
      const density = texLerp(0.11, 0.28, texClamp(0.5 + ringlets * 0.48, 0, 1));
      r = 148 + ringlets * 18;
      g = 136 + ringlets * 16;
      b = 122 + ringlets * 14;
      a = density * fadeIn;
    } else if (u < 0.57) {
      // B Ring (bright, rich cream/honey-gold dense ringlets).
      const edgeL = texSmoothstep(0.155, 0.185, u);
      const edgeR = 1 - texSmoothstep(0.558, 0.572, u);
      const innerTone = texSmoothstep(0.16, 0.54, u);
      const bandTone = 0.5 + ringlets * 0.44 + Math.sin(u * 54.0) * 0.18;
      r = texLerp(206, 246, texClamp(bandTone * 0.8 + innerTone * 0.2, 0, 1));
      g = texLerp(180, 232, texClamp(bandTone * 0.8 + innerTone * 0.18, 0, 1));
      b = texLerp(136, 198, texClamp(bandTone * 0.8 + innerTone * 0.14, 0, 1));
      a = texLerp(0.68, 0.96, texClamp(bandTone, 0, 1)) * (0.45 + 0.55 * edgeL) * edgeR;
      // Add ultra-bright Cassini inner shoulder.
      if (u > 0.53 && u < 0.562) {
        r = Math.min(255, r + 8);
        g = Math.min(255, g + 8);
        b = Math.min(255, b + 6);
      }
    } else if (u < 0.65) {
      // Cassini Division (crisp dark/nearly-transparent iconic gap).
      const wallL = 1 - texSmoothstep(0.568, 0.578, u);
      const wallR = texSmoothstep(0.642, 0.652, u);
      r = 92;
      g = 82;
      b = 68;
      a = 0.03 + 0.03 * texClamp(0.5 + ringlets * 0.5, 0, 1) + Math.max(wallL, wallR) * 0.22;
    } else if (u < 0.92) {
      // A Ring (smooth medium tan-ivory with crisp Encke gap).
      const edgeL = texSmoothstep(0.648, 0.660, u);
      const edgeR = 1 - texSmoothstep(0.908, 0.922, u);
      const bandTone = 0.5 + ringlets * 0.34;
      r = texLerp(178, 224, texClamp(bandTone, 0, 1));
      g = texLerp(162, 210, texClamp(bandTone, 0, 1));
      b = texLerp(138, 184, texClamp(bandTone, 0, 1));
      a = texLerp(0.42, 0.74, texClamp(bandTone, 0, 1)) * edgeL * edgeR;

      // Encke Gap carved cleanly at u: 0.855–0.875.
      if (u > 0.852 && u < 0.878) {
        const inEncke = texSmoothstep(0.852, 0.857, u) * (1 - texSmoothstep(0.873, 0.878, u));
        a = texLerp(a, 0.04, inEncke);
      }
    } else if (u >= 0.96 && u <= 0.985) {
      // Delicate narrow F Ring thread.
      const profile = Math.exp(-Math.pow((u - 0.9725) / 0.0046, 2));
      r = 228;
      g = 220;
      b = 204;
      a = profile * (0.36 + 0.14 * fn);
    } else {
      // Sparse clear space between A/F and outer fade.
      r = 140;
      g = 132;
      b = 118;
      a = u < 0.96 ? 0.015 : 0;
    }

    const rC = Math.round(texClamp(r, 0, 255));
    const gC = Math.round(texClamp(g, 0, 255));
    const bC = Math.round(texClamp(b, 0, 255));
    const baseA = texClamp(a, 0, 1);

    for (let y = 0; y < h; y++) {
      // Periodic micro-shimmer along v so wrapped ring edges stay seamless.
      const vAng = (y / h) * Math.PI * 2;
      const shimmer = 1 + 0.028 * Math.sin(vAng * 3 + u * 28.0) + 0.016 * Math.cos(vAng * 7 - u * 45.0);
      const p = (y * w + x) * 4;
      data[p] = rC;
      data[p + 1] = gC;
      data[p + 2] = bC;
      data[p + 3] = Math.round(texClamp(baseA * shimmer, 0, 1) * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

// =========================================================================
// 9. URANUS & URANUS RING
// =========================================================================

const TEX_URANUS_BANDS = [
  { t: 0.00, r: 196, g: 236, b: 239 }, // Subtle bright frosty north polar hood
  { t: 0.18, r: 162, g: 220, b: 227 },
  { t: 0.34, r: 132, g: 204, b: 214 },
  { t: 0.49, r: 146, g: 214, b: 222 },
  { t: 0.65, r: 126, g: 200, b: 211 },
  { t: 0.82, r: 158, g: 218, b: 226 },
  { t: 1.00, r: 192, g: 234, b: 238 }, // South polar haze
];

function texRenderUranus(w, h) {
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const { cosPhi, sinPhi } = texLonTables(w);
  const rgb = [0, 0, 0];

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const rowOff = y * w * 4;
    const polarHood = texSmoothstep(0.68, 0.98, Math.abs(cosT)) * 0.14;

    for (let x = 0; x < w; x++) {
      const sx = sinT * cosPhi[x];
      const sy = cosT;
      const sz = sinT * sinPhi[x];

      const haze = texFbm3D(sx * 2.0 + 3.4, sy * 8.0, sz * 2.0 - 2.1, 3, 2.02, 0.45);
      const vEff = texClamp(v + haze * 0.015, 0, 1);
      texSampleStops(TEX_URANUS_BANDS, vEff, rgb);

      const mod = 1 + haze * 0.032;
      const p = rowOff + x * 4;
      data[p] = Math.round(texClamp(texLerp(rgb[0] * mod, 212, polarHood), 0, 255));
      data[p + 1] = Math.round(texClamp(texLerp(rgb[1] * mod, 244, polarHood), 0, 255));
      data[p + 2] = Math.round(texClamp(texLerp(rgb[2] * mod, 247, polarHood), 0, 255));
      data[p + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

function texRenderUranusRing(w, h) {
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  // Thin crisp silver-cyan ice rings separated by wide transparent gaps.
  const ringlets = [
    { u: 0.12, width: 0.006, alpha: 0.18 },
    { u: 0.21, width: 0.007, alpha: 0.22 },
    { u: 0.29, width: 0.006, alpha: 0.20 },
    { u: 0.41, width: 0.009, alpha: 0.30 },
    { u: 0.50, width: 0.007, alpha: 0.24 },
    { u: 0.58, width: 0.006, alpha: 0.22 },
    { u: 0.67, width: 0.008, alpha: 0.28 },
    { u: 0.77, width: 0.007, alpha: 0.25 },
    { u: 0.88, width: 0.017, alpha: 0.46 }, // Brighter outer Epsilon-like ring
  ];

  for (let x = 0; x < w; x++) {
    const u = x / (w - 1);
    let a = 0;
    for (let i = 0; i < ringlets.length; i++) {
      const rg = ringlets[i];
      const d = (u - rg.u) / rg.width;
      a += Math.exp(-d * d) * rg.alpha;
    }
    a = texClamp(a, 0, 0.58);

    const baseA = Math.round(a * 255);
    for (let y = 0; y < h; y++) {
      const p = (y * w + x) * 4;
      data[p] = 186;
      data[p + 1] = 220;
      data[p + 2] = 232;
      data[p + 3] = baseA;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

// =========================================================================
// 10. NEPTUNE & NEPTUNE RING
// =========================================================================

const TEX_NEPTUNE_BANDS = [
  { t: 0.00, r: 30, g: 64,  b: 162 },
  { t: 0.18, r: 36, g: 82,  b: 192 },
  { t: 0.34, r: 46, g: 112, b: 222 },
  { t: 0.48, r: 28, g: 68,  b: 176 },
  { t: 0.62, r: 40, g: 98,  b: 212 },
  { t: 0.78, r: 52, g: 122, b: 228 },
  { t: 1.00, r: 28, g: 60,  b: 158 },
];

function texRenderNeptune(w, h) {
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const { cosPhi, sinPhi } = texLonTables(w);
  const rgb = [0, 0, 0];

  // Great Dark Spot centered around latitude ~-20°S.
  const gdsV = 0.61;
  const gdsU = 0.56;
  const gdsT = gdsV * Math.PI;
  const gdsP = (gdsU - 0.5) * Math.PI * 2;
  const gdsCx = Math.sin(gdsT) * Math.cos(gdsP);
  const gdsCy = Math.cos(gdsT);
  const gdsCz = Math.sin(gdsT) * Math.sin(gdsP);
  const gdsBasis = texTangentBasis(gdsCx, gdsCy, gdsCz);
  const gdsRx = 0.21;
  const gdsRy = 0.105;
  const gdsCosOut = Math.cos(0.32);

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const rowOff = y * w * 4;

    for (let x = 0; x < w; x++) {
      const sx = sinT * cosPhi[x];
      const sy = cosT;
      const sz = sinT * sinPhi[x];

      const wx = texNoise3D(sx * 2.5 + 4.1, sy * 10.0, sz * 2.5 - 3.2) * 0.34;
      const wz = texNoise3D(sx * 2.5 - 2.9, sy * 10.0, sz * 2.5 + 5.1) * 0.34;
      const bands = texFbm3D(sx * 2.4 + wx, sy * 12.0, sz * 2.4 + wz, 3, 2.06, 0.5);
      const streak = texNoise3D(sx * 4.2 - wz * 0.6, sy * 22.0, sz * 4.2 + wx * 0.6);

      texSampleStops(TEX_NEPTUNE_BANDS, texClamp(v + bands * 0.032, 0, 1), rgb);
      const mod = 1 + bands * 0.10 + streak * 0.05;
      let r = rgb[0] * mod;
      let g = rgb[1] * mod;
      let b = rgb[2] * mod;

      // Subtle high-altitude wispy pale methane cirrus filaments.
      const cirrusA = texNoise3D(sx * 1.9 + wx * 1.3, sy * 28.0 + 3.2, sz * 1.9 + wz * 1.3);
      const cirrusB = texNoise3D(sx * 3.8 - wz, sy * 16.0 - 1.4, sz * 3.8 + wx);
      const cirrusMod = texSmoothstep(0.10, 0.36, Math.abs(sy) - 0.08);
      const cirrus = texSmoothstep(0.42, 0.76, cirrusA * 0.75 + cirrusB * 0.35) * (0.35 + 0.65 * cirrusMod);
      r = texLerp(r, 214, cirrus * 0.52);
      g = texLerp(g, 234, cirrus * 0.56);
      b = texLerp(b, 255, cirrus * 0.60);

      // Great Dark Spot oval with subtle hazy companion streak along its southern rim.
      if (sx * gdsCx + sy * gdsCy + sz * gdsCz > gdsCosOut) {
        const dt = sx * gdsBasis.tx + sy * gdsBasis.ty + sz * gdsBasis.tz;
        const db = sx * gdsBasis.bx + sy * gdsBasis.by + sz * gdsBasis.bz;
        const ell = Math.hypot(dt / gdsRx, db / gdsRy);
        if (ell < 1.08) {
          const spotMask = 1 - texSmoothstep(0.28, 1.04, ell);
          r = texLerp(r, 16, spotMask * 0.68);
          g = texLerp(g, 34, spotMask * 0.68);
          b = texLerp(b, 102, spotMask * 0.62);
        }
        // Wispy methane "companion" cloud hovering beside the dark spot rim.
        const comp = Math.hypot((dt - 0.035) / 0.16, (db + 0.105) / 0.028);
        if (comp < 1.0) {
          const ca = (1 - texSmoothstep(0.18, 1.0, comp)) * 0.48;
          r = texLerp(r, 224, ca);
          g = texLerp(g, 240, ca);
          b = texLerp(b, 255, ca);
        }
      }

      const p = rowOff + x * 4;
      data[p] = Math.round(texClamp(r, 0, 255));
      data[p + 1] = Math.round(texClamp(g, 0, 255));
      data[p + 2] = Math.round(texClamp(b, 0, 255));
      data[p + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

function texRenderNeptuneRing(w, h) {
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  // Very faint whisper-thin blue-silver rings with subtle Adams-like outer arc modulation.
  const rings = [
    { u: 0.24, width: 0.012, alpha: 0.10, arc: false },
    { u: 0.56, width: 0.015, alpha: 0.14, arc: false },
    { u: 0.78, width: 0.008, alpha: 0.12, arc: false },
    { u: 0.89, width: 0.014, alpha: 0.26, arc: true },
  ];

  for (let x = 0; x < w; x++) {
    const u = x / (w - 1);
    for (let y = 0; y < h; y++) {
      const ang = (y / h) * Math.PI * 2;
      let a = 0;
      for (let i = 0; i < rings.length; i++) {
        const rg = rings[i];
        const d = (u - rg.u) / rg.width;
        let mod = 1.0;
        if (rg.arc) {
          mod = 0.55 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(ang * 3 + 0.6), 3);
        }
        a += Math.exp(-d * d) * rg.alpha * mod;
      }
      const p = (y * w + x) * 4;
      data[p] = 152;
      data[p + 1] = 186;
      data[p + 2] = 240;
      data[p + 3] = Math.round(texClamp(a, 0, 0.34) * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

// =========================================================================
// 11. STAR SPRITE
// =========================================================================

function texRenderStarSprite(w, h) {
  const canvas = texCreateCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let y = 0; y < h; y++) {
    const dy = (y + 0.5) / h * 2 - 1;
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5) / w * 2 - 1;
      const r = Math.hypot(dx, dy);
      if (r >= 0.99) {
        data[rowOff + x * 4 + 3] = 0;
        continue;
      }

      const core = Math.exp(-r * r * 36.0);
      const halo = Math.pow(Math.max(0, 1 - r), 2.8) * 0.44;
      const cross = (Math.exp(-Math.abs(dx) * 32) + Math.exp(-Math.abs(dy) * 32))
        * Math.pow(Math.max(0, 1 - r), 4.2) * 0.14;
      const edgeFade = 1 - texSmoothstep(0.75, 0.98, r);
      const alpha = texClamp((core + halo + cross) * edgeFade, 0, 1);

      const p = rowOff + x * 4;
      data[p] = 255;
      data[p + 1] = Math.round(texLerp(248, 255, core));
      data[p + 2] = 255;
      data[p + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

// =========================================================================
// PUBLIC API
// =========================================================================

/**
 * Generate a raw HTMLCanvasElement for any supported Solar System texture kind.
 */
export function generateRawTextureCanvas(kind) {
  const spec = TEX_SPECS[kind];
  if (!spec) {
    throw new Error(`Unknown procedural texture kind: ${kind}`);
  }
  const { w, h } = spec;

  switch (kind) {
    case 'sun':           return texRenderSun(w, h);
    case 'sunCorona':     return texRenderSunCorona(w, h);
    case 'sunFlare':      return texRenderSunFlare(w, h);
    case 'mercury':       return texRenderMercury(w, h);
    case 'mercuryBump':   return texRenderGrayscale(w, h, texBuildMercuryField(w, h).bump);
    case 'venus':         return texRenderVenus(w, h);
    case 'earth':         return texRenderEarth(w, h);
    case 'earthBump':     return texRenderEarthBump(w, h);
    case 'earthSpecular': return texRenderEarthSpecular(w, h);
    case 'earthClouds':   return texRenderEarthClouds(w, h);
    case 'moon':          return texRenderMoon(w, h);
    case 'moonBump':      return texRenderGrayscale(w, h, texBuildMoonField(w, h).bump);
    case 'mars':          return texRenderMars(w, h);
    case 'marsBump':      return texRenderGrayscale(w, h, texBuildMarsField(w, h).bump);
    case 'jupiter':       return texRenderJupiter(w, h);
    case 'saturn':        return texRenderSaturn(w, h);
    case 'saturnRing':    return texRenderSaturnRing(w, h);
    case 'uranus':        return texRenderUranus(w, h);
    case 'uranusRing':    return texRenderUranusRing(w, h);
    case 'neptune':       return texRenderNeptune(w, h);
    case 'neptuneRing':   return texRenderNeptuneRing(w, h);
    case 'starSprite':    return texRenderStarSprite(w, h);
    default:              throw new Error(`Unhandled procedural texture kind: ${kind}`);
  }
}

/**
 * Generate all 22 Three.js CanvasTextures with proper color spaces & wrapping.
 * Accepts the `THREE` namespace so this module carries zero top-level imports.
 */
export function generateAllTextures(THREE) {
  const result = {};
  const created = [];

  texEphemeralCache = new Map();
  try {
    for (let i = 0; i < TEX_KEYS.length; i++) {
      const key = TEX_KEYS[i];
      const spec = TEX_SPECS[key];
      const canvas = generateRawTextureCanvas(key);
      const tex = new THREE.CanvasTexture(canvas);

      if (spec.srgb && THREE.SRGBColorSpace !== undefined) {
        tex.colorSpace = THREE.SRGBColorSpace;
      } else if (!spec.srgb && THREE.NoColorSpace !== undefined) {
        tex.colorSpace = THREE.NoColorSpace;
      }

      if (spec.kind === 'equirect') {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
      } else {
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
      }

      tex.needsUpdate = true;
      result[key] = tex;
      created.push(tex);
    }
  } finally {
    texEphemeralCache = null;
  }

  result.dispose = function disposeTextures() {
    for (let i = 0; i < created.length; i++) {
      created[i].dispose();
    }
  };

  return result;
}
