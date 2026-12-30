import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

export const TAU = Math.PI * 2;

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function smootherstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function easeInOutCubic(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Deterministic PRNG (Mulberry32) so procedural placement and tours never vary across runs.
 */
export function createRng(seed = 73019) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2D(ix, iy) {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function valueNoise2D(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy);
  const b = hash2D(ix + 1, iy);
  const c = hash2D(ix, iy + 1);
  const d = hash2D(ix + 1, iy + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

export function fbm2D(x, y, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum;
}

/**
 * Safely merges an array of BufferGeometries by normalizing non-indexed layout and ensuring UVs exist.
 */
export function safeMergeGeometries(geometries) {
  if (!geometries || geometries.length === 0) return new THREE.BufferGeometry();
  const prepared = geometries.map((g) => {
    const geom = g.index ? g.toNonIndexed() : g.clone();
    if (!geom.attributes.normal) {
      geom.computeVertexNormals();
    }
    const count = geom.attributes.position.count;
    if (!geom.attributes.uv) {
      geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    // Strip extra attributes like tangent/color unless universally shared
    for (const key of Object.keys(geom.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        geom.deleteAttribute(key);
      }
    }
    return geom;
  });
  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  return merged;
}

/**
 * Generates catenary points between p0 and p1 with vertical sag.
 */
export function sampleCatenary(p0, p1, sag = 0.45, segments = 16, out = []) {
  out.length = 0;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const parabola = 4 * t * (1 - t);
    out.push(
      new THREE.Vector3(
        lerp(p0.x, p1.x, t),
        lerp(p0.y, p1.y, t) - sag * parabola,
        lerp(p0.z, p1.z, t)
      )
    );
  }
  return out;
}

/**
 * Seabed elevation function across the 36x36 square diorama base.
 */
export function getSeabedY(x, z) {
  // Slipway zone slopes gently from +0.2 down to -2.1
  if (z > 8.2 && z < 15.2 && x > -11.5 && x < -1.0) {
    const t = clamp((x - -10.8) / 8.5, 0, 1);
    return lerp(0.35, -2.35, t);
  }
  // General harbor basin slopes deeper toward northeast outer sea
  const nx = clamp((x + 5) / 23, 0, 1);
  const nz = clamp((8 - z) / 26, 0, 1);
  const undulation = (fbm2D(x * 0.22 + 11.3, z * 0.22 + 4.7, 3) - 0.5) * 0.42;
  return clamp(-2.15 - nx * 0.85 - nz * 0.75 + undulation, -3.85, -1.75);
}

/**
 * Evaluates harbor surface wave height at (x, z, t) including gentle swell, sea gust ripples, and boat wake.
 */
export function evaluateWaterHeight(x, z, t, gustState, boatWakeState) {
  let h =
    Math.sin(x * 0.52 + t * 1.15) * 0.038 +
    Math.cos(z * 0.64 - t * 0.92) * 0.032 +
    Math.sin((x - z) * 0.85 + t * 1.65) * 0.018;

  if (gustState && gustState.active > 0.001) {
    const proj = -(x - 16) * 0.78 + (z + 16) * 0.62;
    const waveFront = gustState.frontDist;
    const band = Math.exp(-Math.pow((proj - waveFront) * 0.14, 2)) * gustState.active;
    h += Math.sin(proj * 3.4 - t * 7.5) * 0.025 * band;
  }

  if (boatWakeState && boatWakeState.speed > 0.05) {
    const dx = x - boatWakeState.x;
    const dz = z - boatWakeState.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 14.0) {
      const wakeEnv = Math.exp(-dist * 0.24) * smoothstep(0.2, 2.2, dist) * boatWakeState.speed;
      h += Math.sin(dist * 2.9 - t * 5.8) * 0.055 * wakeEnv;
    }
  }
  return h;
}
