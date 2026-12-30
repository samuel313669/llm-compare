"use strict";

const MedScanVolume = (() => {
  const { NX, NY, NZ, SPACING, HU, idx, clamp, mulberry32, gauss, smoothstep, dist3 } =
    MedScanCore;

  function blendHU(current, target, t, noise, sigma) {
    const n = noise ? gauss(noise, sigma || 18) : 0;
    return Math.round(lerpHU(current, target, t) + n);
  }

  function lerpHU(a, b, t) {
    return a + (b - a) * t;
  }

  function ellipsoidDensity(x, y, z, cx, cy, cz, rx, ry, rz) {
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    const dz = (z - cz) / rz;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  function cylinderDensity(x, y, z, cx, cy, cz, axis, radius, halfLen) {
    let along, pa, pb;
    if (axis === "z") {
      along = z - cz;
      pa = x - cx;
      pb = y - cy;
    } else if (axis === "y") {
      along = y - cy;
      pa = x - cx;
      pb = z - cz;
    } else {
      along = x - cx;
      pa = y - cy;
      pb = z - cz;
    }
    if (Math.abs(along) > halfLen) return Infinity;
    return Math.sqrt(pa * pa + pb * pb) / radius;
  }

  function addSphereLesion(data, lesion, rand) {
    const { x: cx, y: cy, z: cz, r, hu, type } = lesion;
    const r2 = r * r;
    for (let z = Math.max(0, Math.floor(cz - r - 1)); z <= Math.min(NZ - 1, Math.ceil(cz + r + 1)); z++) {
      for (let y = Math.max(0, Math.floor(cy - r - 1)); y <= Math.min(NY - 1, Math.ceil(cy + r + 1)); y++) {
        for (let x = Math.max(0, Math.floor(cx - r - 1)); x <= Math.min(NX - 1, Math.ceil(cx + r + 1)); x++) {
          const d = dist3(x, y, z, cx, cy, cz);
          if (d > r) continue;
          const t = smoothstep(r, r * 0.35, d);
          const i = idx(x, y, z);
          const base = data[i];
          let target = hu;
          if (type === "ggo") {
            target = lerpHU(base, hu, 0.55);
          }
          data[i] = blendHU(base, target, t, rand, type === "calc" ? 8 : 22);
        }
      }
    }
  }

  function generateLesionsChest(rand, data) {
    const lesions = [];
    const types = [
      { type: "solid_nodule", hu: 35, rMin: 2.2, rMax: 4.5, label: "实性肺结节" },
      { type: "ggo", hu: -520, rMin: 3, rMax: 6, label: "磨玻璃结节 GGO" },
      { type: "calc", hu: HU.CALC, rMin: 1.2, rMax: 2.2, label: "微小钙化灶" },
      { type: "solid_nodule", hu: 55, rMin: 1.8, rMax: 3.5, label: "实性肺结节" },
    ];
    for (let i = 0; i < types.length; i++) {
      const spec = types[i];
      let placed = false;
      for (let attempt = 0; attempt < 80; attempt++) {
        const x = 28 + rand() * 72;
        const y = 22 + rand() * 84;
        const z = 28 + rand() * 48;
        const d = ellipsoidDensity(x, y, z, 64, 64, 52, 46, 38, 34);
        if (d > 0.92 || d < 0.45) continue;
        const i0 = idx(Math.floor(x), Math.floor(y), Math.floor(z));
        if (data[i0] > -550) continue;
        const r = spec.rMin + rand() * (spec.rMax - spec.rMin);
        const lesion = {
          type: spec.type,
          label: spec.label,
          x,
          y,
          z,
          r,
          hu: spec.hu + (rand() - 0.5) * 12,
        };
        lesions.push(lesion);
        addSphereLesion(data, lesion, rand);
        placed = true;
        break;
      }
      if (!placed) {
        const lesion = {
          type: spec.type,
          label: spec.label,
          x: 50 + i * 8,
          y: 40 + i * 6,
          z: 40 + i * 4,
          r: spec.rMin + 0.5,
          hu: spec.hu,
        };
        lesions.push(lesion);
        addSphereLesion(data, lesion, rand);
      }
    }
    return lesions;
  }

  function generateLesionsBrain(rand, data) {
    const lesions = [];
    const pool = [
      { type: "hemorrhage", hu: 62, rMin: 2, rMax: 3.5, label: "高密度出血点" },
      { type: "lacune", hu: 18, rMin: 2.5, rMax: 4, label: "低密度腔隙灶" },
      { type: "calc_choroid", hu: HU.CALC, rMin: 1.5, rMax: 2.5, label: "脉络丛钙化" },
    ];
    let idxSpec = 0;
    for (const spec of pool) {
      let placed = false;
      for (let attempt = 0; attempt < 60; attempt++) {
        const x = 40 + rand() * 48;
        const y = 36 + rand() * 56;
        const z = 30 + rand() * 36;
        const skullD = ellipsoidDensity(x, y, z, 64, 64, 52, 52, 48, 44);
        if (skullD < 0.68 || skullD > 0.94) continue;
        const i0 = idx(Math.floor(x), Math.floor(y), Math.floor(z));
        const h = data[i0];
        if (spec.type === "hemorrhage" && (h < 10 || h > 70)) continue;
        if (spec.type === "lacune" && (h < 18 || h > 55)) continue;
        const r = spec.rMin + rand() * (spec.rMax - spec.rMin);
        const lesion = {
          type: spec.type,
          label: spec.label,
          x,
          y,
          z,
          r,
          hu: spec.hu,
        };
        lesions.push(lesion);
        addSphereLesion(data, lesion, rand);
        placed = true;
        break;
      }
      if (!placed) {
        const lesion = {
          type: spec.type,
          label: spec.label,
          x: 58 + idxSpec * 5,
          y: 50 + idxSpec * 4,
          z: 42 + idxSpec * 3,
          r: spec.rMin + 0.6,
          hu: spec.hu,
        };
        lesions.push(lesion);
        addSphereLesion(data, lesion, rand);
      }
      idxSpec++;
    }
    return lesions;
  }

  function buildChest(rand) {
    const data = new Int16Array(NX * NY * NZ);
    for (let z = 0; z < NZ; z++) {
      for (let y = 0; y < NY; y++) {
        for (let x = 0; x < NX; x++) {
          const i = idx(x, y, z);
          data[i] = HU.AIR;
        }
      }
    }

    for (let z = 0; z < NZ; z++) {
      for (let y = 0; y < NY; y++) {
        for (let x = 0; x < NX; x++) {
          let hu = HU.AIR;
          const torso = ellipsoidDensity(x, y, z, 64, 64, 50, 54, 46, 38);
          if (torso < 1.05) {
            const t = smoothstep(1.05, 0.82, torso);
            hu = blendHU(hu, HU.SOFT, t, rand, 14);
          }

          const fatShell = ellipsoidDensity(x, y, z, 64, 64, 50, 56, 48, 40);
          if (fatShell > 0.88 && fatShell < 1.02) {
            hu = blendHU(hu, HU.FAT, smoothstep(1.02, 0.9, fatShell), rand, 10);
          }

          const lungL = ellipsoidDensity(x, y, z, 46, 58, 52, 22, 28, 24);
          const lungR = ellipsoidDensity(x, y, z, 82, 58, 52, 22, 28, 24);
          const lungD = Math.min(lungL, lungR);
          if (lungD < 0.98) {
            const vessel = Math.sin(x * 0.35) * Math.cos(y * 0.28) * Math.sin(z * 0.22);
            const tex = vessel * 35;
            hu = blendHU(hu, HU.LUNG + tex, smoothstep(0.98, 0.55, lungD), rand, 20);
          }

          const med = ellipsoidDensity(x, y, z, 64, 56, 52, 14, 18, 20);
          if (med < 0.95) {
            hu = blendHU(hu, HU.BLOOD, smoothstep(0.95, 0.5, med), rand, 12);
          }

          const trachea = cylinderDensity(x, y, z, 64, 46, 58, "z", 4.5, 28);
          if (trachea < 1) {
            hu = blendHU(hu, HU.AIR, smoothstep(1, 0.4, trachea), rand, 8);
          }
          const bronchL = cylinderDensity(x, y, z, 52, 54, 48, "z", 3, 12);
          const bronchR = cylinderDensity(x, y, z, 76, 54, 48, "z", 3, 12);
          const bronchD = Math.min(bronchL, bronchR);
          if (bronchD < 1) {
            hu = blendHU(hu, HU.AIR - 40, smoothstep(1, 0.35, bronchD), rand, 6);
          }

          const spine = cylinderDensity(x, y, z, 64, 78, 50, "z", 6, 36);
          if (spine < 1.1) {
            const canal = cylinderDensity(x, y, z, 64, 78, 50, "z", 2.8, 36);
            if (canal < 0.85) hu = blendHU(hu, HU.WATER, smoothstep(0.85, 0.2, canal), rand, 6);
            else hu = blendHU(hu, HU.BONE, smoothstep(1.1, 0.45, spine), rand, 15);
          }

          for (let rib = 0; rib < 10; rib++) {
            const ang = (rib / 10) * Math.PI * 1.15 + 0.2;
            const rcx = 64 + Math.cos(ang) * 38;
            const rcy = 44 + rib * 3.2;
            const rcz = 50;
            const ribD = ellipsoidDensity(x, y, z, rcx, rcy, rcz, 10, 3.5, 2.2);
            if (ribD < 0.8) {
              hu = blendHU(hu, HU.BONE, smoothstep(0.8, 0.35, ribD), rand, 12);
            }
            const rcx2 = 64 - Math.cos(ang) * 38;
            const ribD2 = ellipsoidDensity(x, y, z, rcx2, rcy, rcz, 10, 3.5, 2.2);
            if (ribD2 < 0.8) {
              hu = blendHU(hu, HU.BONE, smoothstep(0.8, 0.35, ribD2), rand, 12);
            }
          }

          data[idx(x, y, z)] = clamp(Math.round(hu), -1024, 3071);
        }
      }
    }

    const lesions = generateLesionsChest(rand, data);
    return { data, lesions };
  }

  function buildBrain(rand) {
    const data = new Int16Array(NX * NY * NZ);
    for (let i = 0; i < data.length; i++) data[i] = HU.AIR;

    for (let z = 0; z < NZ; z++) {
      for (let y = 0; y < NY; y++) {
        for (let x = 0; x < NX; x++) {
          let hu = HU.AIR;
          const skullD = ellipsoidDensity(x, y, z, 64, 64, 52, 54, 50, 46);
          if (skullD < 1.02) {
            if (skullD > 0.88) {
              hu = blendHU(hu, HU.BONE, smoothstep(1.02, 0.9, skullD), rand, 10);
            } else if (skullD > 0.82) {
              hu = blendHU(hu, HU.FAT, smoothstep(0.88, 0.82, skullD), rand, 8);
            } else {
              const gm = 38 + Math.sin(x * 0.11 + z * 0.09) * 6;
              const wm = 28 + Math.cos(y * 0.13) * 4;
              const brainMix = smoothstep(0.82, 0.35, skullD);
              const gray = (x + y + z) % 7 < 3;
              const tissue = gray ? gm : wm;
              hu = blendHU(hu, tissue, brainMix, rand, 14);

              const ventLat = ellipsoidDensity(x, y, z, 54, 58, 54, 5, 12, 8);
              const ventMid = ellipsoidDensity(x, y, z, 64, 52, 50, 3, 6, 10);
              const vent = Math.min(ventLat, ventMid);
              if (vent < 0.85) {
                hu = blendHU(hu, HU.WATER, smoothstep(0.85, 0.25, vent), rand, 5);
              }

              const choroid = ellipsoidDensity(x, y, z, 58, 54, 48, 4, 3, 2.5);
              if (choroid < 0.75) {
                hu = blendHU(hu, HU.CALC, smoothstep(0.75, 0.3, choroid) * 0.55, rand, 6);
              }
            }
          }
          data[idx(x, y, z)] = clamp(Math.round(hu), -1024, 3071);
        }
      }
    }

    const lesions = generateLesionsBrain(rand, data);
    return { data, lesions };
  }

  async function buildVolume(preset, seed, onProgress) {
    const rand = mulberry32(seed);
    if (onProgress) onProgress(0.05);
    await new Promise((r) => requestAnimationFrame(r));
    const fullBuilder = preset === "brain" ? buildBrain : buildChest;
    const built = fullBuilder(rand);
    if (onProgress) onProgress(0.85);
    await new Promise((r) => requestAnimationFrame(r));
    if (onProgress) onProgress(1);

    return {
      data: built.data,
      nx: NX,
      ny: NY,
      nz: NZ,
      spacingMm: SPACING,
      lesions: built.lesions,
    };
  }

  function sampleHU(data, x, y, z) {
    const xi = clamp(Math.floor(x), 0, NX - 1);
    const yi = clamp(Math.floor(y), 0, NY - 1);
    const zi = clamp(Math.floor(z), 0, NZ - 1);
    return data[idx(xi, yi, zi)];
  }

  function roiStats(data, x, y, z) {
    const cx = clamp(Math.floor(x), 1, NX - 2);
    const cy = clamp(Math.floor(y), 1, NY - 2);
    const cz = clamp(Math.floor(z), 1, NZ - 2);
    let sum = 0;
    let sum2 = 0;
    let n = 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const v = data[idx(cx + dx, cy + dy, cz + dz)];
          sum += v;
          sum2 += v * v;
          n++;
        }
      }
    }
    const mean = sum / n;
    const variance = sum2 / n - mean * mean;
    return { mean: Math.round(mean), std: Math.round(Math.sqrt(Math.max(0, variance)) * 10) / 10 };
  }

  function classifyHU(hu) {
    if (hu < -900) return "空气";
    if (hu < -500) return "肺组织";
    if (hu < -120) return "脂肪";
    if (hu < 80) return "水样 / 脑脊液";
    if (hu < 180) return "软组织";
    return "骨骼 / 钙化";
  }

  return {
    buildVolume,
    sampleHU,
    roiStats,
    classifyHU,
  };
})();