"use strict";

const MedScanCore = (() => {
  const NX = 128;
  const NY = 128;
  const NZ = 96;

  const HU = {
    AIR: -1000,
    LUNG: -720,
    FAT: -80,
    WATER: 0,
    CSF: 8,
    SOFT: 40,
    MUSCLE: 42,
    BLOOD: 48,
    GRAY: 38,
    WHITE: 28,
    BONE: 820,
    DIPOLE: 380,
    CALC: 280,
    GGO: -480,
    NODULE: 42,
    HEMORRHAGE: 72,
    LACUNE: 18,
  };

  const WINDOWS = {
    lung: { ww: 1500, wl: -600, name: "肺窗" },
    mediastinum: { ww: 350, wl: 40, name: "纵隔窗" },
    bone: { ww: 2000, wl: 450, name: "骨窗" },
    brain: { ww: 80, wl: 40, name: "脑窗" },
  };

  function idx(x, y, z, nx = NX, ny = NY) {
    return x + nx * (y + ny * z);
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function dist3(ax, ay, az, bx, by, bz) {
    const dx = ax - bx;
    const dy = ay - by;
    const dz = az - bz;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function rand() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function gauss(rand, sigma) {
    let u = 0;
    let v = 0;
    while (u === 0) u = rand();
    while (v === 0) v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * sigma;
  }

  function hash3(x, y, z) {
    let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function valueNoise(x, y, z) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const z0 = Math.floor(z);
    const tx = smoothstep(0, 1, x - x0);
    const ty = smoothstep(0, 1, y - y0);
    const tz = smoothstep(0, 1, z - z0);
    const n000 = hash3(x0, y0, z0);
    const n100 = hash3(x0 + 1, y0, z0);
    const n010 = hash3(x0, y0 + 1, z0);
    const n110 = hash3(x0 + 1, y0 + 1, z0);
    const n001 = hash3(x0, y0, z0 + 1);
    const n101 = hash3(x0 + 1, y0, z0 + 1);
    const n011 = hash3(x0, y0 + 1, z0 + 1);
    const n111 = hash3(x0 + 1, y0 + 1, z0 + 1);
    const nx00 = lerp(n000, n100, tx);
    const nx10 = lerp(n010, n110, tx);
    const nx01 = lerp(n001, n101, tx);
    const nx11 = lerp(n011, n111, tx);
    return lerp(lerp(nx00, nx10, ty), lerp(nx01, nx11, ty), tz);
  }

  function fbm(x, y, z) {
    return (
      0.55 * valueNoise(x, y, z) +
      0.3 * valueNoise(x * 2.1, y * 2.1, z * 2.1) +
      0.15 * valueNoise(x * 4.3, y * 4.3, z * 4.3)
    );
  }

  function huToGray(hu, ww, wl) {
    const lo = wl - ww * 0.5;
    return clamp(((hu - lo) / ww) * 255, 0, 255);
  }

  function classifyHU(hu) {
    if (hu <= -900) return "空气";
    if (hu <= -400) return "肺组织";
    if (hu <= -30) return "脂肪";
    if (hu <= 18) return "水/脑脊液";
    if (hu <= 90) return "软组织";
    if (hu <= 300) return "血液/钙化";
    return "骨骼";
  }

  function yieldFrame() {
    return new Promise((resolve) => {
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => resolve());
      else setTimeout(resolve, 0);
    });
  }

  return {
    NX, NY, NZ, HU, WINDOWS,
    idx, clamp, lerp, smoothstep, dist3,
    mulberry32, gauss, hash3, valueNoise, fbm,
    huToGray, classifyHU, yieldFrame,
  };
})();
