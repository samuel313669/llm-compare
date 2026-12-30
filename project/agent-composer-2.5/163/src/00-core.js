"use strict";

const MedScanCore = (() => {
  const NX = 128;
  const NY = 128;
  const NZ = 96;
  const SPACING = 0.8;

  const HU = {
    AIR: -1000,
    LUNG: -700,
    FAT: -80,
    WATER: 0,
    SOFT: 40,
    BLOOD: 50,
    BONE: 800,
    CALC: 250,
  };

  const WINDOWS = {
    lung: { ww: 1500, wl: -600 },
    mediastinum: { ww: 350, wl: 40 },
    bone: { ww: 2000, wl: 450 },
    brain: { ww: 80, wl: 40 },
  };

  function idx(x, y, z) {
    return x + NX * (y + NY * z);
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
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

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function dist3(ax, ay, az, bx, by, bz) {
    const dx = ax - bx;
    const dy = ay - by;
    const dz = az - bz;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  return {
    NX,
    NY,
    NZ,
    SPACING,
    HU,
    WINDOWS,
    idx,
    clamp,
    mulberry32,
    gauss,
    lerp,
    smoothstep,
    dist3,
  };
})();