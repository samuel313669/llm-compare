"use strict";

const MedScanVolume = (() => {
  const C = MedScanCore;
  const { NX, NY, NZ, HU, idx, clamp, lerp, smoothstep, dist3, gauss, fbm } = C;

  function spacingFor(preset) {
    return preset === "brain" ? [0.55, 0.55, 0.7] : [0.78, 0.78, 1.15];
  }

  function paintBall(data, cx, cy, cz, r, hu, softness) {
    const rOut = r + (softness || 1.1);
    const x0 = Math.max(0, Math.floor(cx - rOut));
    const x1 = Math.min(NX - 1, Math.ceil(cx + rOut));
    const y0 = Math.max(0, Math.floor(cy - rOut));
    const y1 = Math.min(NY - 1, Math.ceil(cy + rOut));
    const z0 = Math.max(0, Math.floor(cz - rOut));
    const z1 = Math.min(NZ - 1, Math.ceil(cz + rOut));
    for (let z = z0; z <= z1; z++) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const d = dist3(x, y, z, cx, cy, cz);
          if (d > rOut) continue;
          const t = 1 - smoothstep(r, rOut, d);
          const i = idx(x, y, z);
          data[i] = Math.round(lerp(data[i], hu, t));
        }
      }
    }
  }

  function paintTube(data, ax, ay, az, bx, by, bz, r, hu) {
    const len = dist3(ax, ay, az, bx, by, bz);
    const steps = Math.max(2, Math.ceil(len * 1.6));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      paintBall(data, lerp(ax, bx, t), lerp(ay, by, t), lerp(az, bz, t), r, hu, 0.9);
    }
  }

  function torsoRadius(z) {
    const zn = clamp((z - 6) / 84, 0, 1);
    const apex = smoothstep(0.0, 0.24, zn);
    const base = 1 - 0.34 * smoothstep(0.70, 1.0, zn);
    const belly = (0.72 + 0.28 * apex) * base;
    const shoulder = 1 + 0.08 * Math.exp(-((zn - 0.82) ** 2) / 0.012);
    return { rx: 49 * belly * shoulder, ry: 36.5 * belly, cy: 63.5 };
  }

  function inEllipse(x, y, cx, cy, rx, ry) {
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function lungField(x, y, z, left) {
    const cx = left ? 85.5 : 42.5;
    const cy = 56.5;
    const cz = 49.5;
    const rx = left ? 18.6 : 20.8;
    const ry = left ? 23.4 : 24.8;
    const rz = left ? 29.0 : 31.0;
    let dx = (x - cx) / rx;
    let dy = (y - cy) / ry;
    const dz = (z - cz) / rz;
    if (left && x < 78 && y < 58 && z < 52) {
      dx += 0.18 * (78 - x) / 18;
    }
    const bean = 0.08 * Math.sin((z - 30) * 0.11) + 0.05 * Math.cos((y - 60) * 0.09);
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - bean;
  }

  function generateChestAnatomy(data, rand) {
    for (let z = 0; z < NZ; z++) {
      const { rx, ry, cy } = torsoRadius(z);
      const inChest = z >= 6 && z <= 91;
      for (let y = 0; y < NY; y++) {
        for (let x = 0; x < NX; x++) {
          const i = idx(x, y, z);
          if (!inChest || rx < 8) {
            data[i] = HU.AIR;
            continue;
          }
          const d = inEllipse(x, y, 64, cy, rx, ry);
          if (d > 1.045) {
            data[i] = HU.AIR;
            continue;
          }
          if (d > 0.988) {
            data[i] = Math.round(lerp(HU.AIR, 18, (1.045 - d) / 0.057));
            continue;
          }
          if (d > 0.935) {
            data[i] = HU.FAT + Math.round((fbm(x * 0.08, y * 0.08, z * 0.08) - 0.5) * 16);
            continue;
          }
          data[i] = HU.MUSCLE + Math.round((fbm(x * 0.07, y * 0.07, z * 0.06) - 0.5) * 14);
        }
      }
    }

    for (let z = 10; z <= 88; z++) {
      const taper = 1 - 0.08 * Math.abs((z - 50) / 40);
      paintBall(data, 64, 99, z, 6.4 * taper, 980, 1.15);
      paintBall(data, 64, 99, z, 2.3, 32, 0.7);
      if (z % 6 === 3) {
        paintBall(data, 64, 99, z, 7.6, 900, 0.9);
        paintBall(data, 58, 96, z, 2.1, 860, 0.7);
        paintBall(data, 70, 96, z, 2.1, 860, 0.7);
      }
    }

    for (let k = 0; k < 11; k++) {
      const zBase = 18 + k * 5.8;
      const span = 0.94 - k * 0.01;
      for (const side of [-1, 1]) {
        for (let t = 0; t <= 1; t += 0.014) {
          const ang = 0.22 + t * 2.42 * span;
          const rx = 43.5 - k * 0.28;
          const ry = 32.8;
          const x = 64 + side * rx * Math.sin(ang);
          const y = 77.5 - ry * Math.cos(ang) * 0.94;
          const z = zBase - 7.6 * t + 1.6 * Math.sin(t * Math.PI);
          paintBall(data, x, y, z, 1.72, 940, 0.75);
        }
      }
    }

    paintTube(data, 64, 29, 26, 64, 29, 54, 2.6, 960);
    paintTube(data, 44, 33, 80, 84, 33, 80, 2.0, 920);
    paintBall(data, 28, 78, 70, 4.2, 880, 1.0);
    paintBall(data, 100, 78, 70, 4.2, 880, 1.0);

    for (let z = 0; z < NZ; z++) {
      for (let y = 0; y < NY; y++) {
        for (let x = 0; x < NX; x++) {
          const d = Math.min(lungField(x, y, z, false), lungField(x, y, z, true));
          if (d < 1) {
            const i = idx(x, y, z);
            const edge = smoothstep(0.84, 1.0, d);
            const tex = (fbm(x * 0.14, y * 0.14, z * 0.11) - 0.5) * 86;
            const fissure = Math.abs(((z - 46) - 0.18 * (y - 60))) < 0.7 ? 55 : 0;
            const lungHu = HU.LUNG + tex - 28 * (1 - d) + fissure;
            data[i] = Math.round(lerp(lungHu, data[i], edge));
          }
        }
      }
    }

    paintTube(data, 64, 49, 91, 64, 50, 58, 3.5, HU.AIR);
    paintTube(data, 64, 50, 58, 49, 56, 46, 2.6, HU.AIR);
    paintTube(data, 64, 50, 58, 80, 56, 46, 2.5, HU.AIR);
    paintTube(data, 49, 56, 46, 40, 48, 34, 1.9, HU.AIR);
    paintTube(data, 49, 56, 46, 44, 68, 36, 1.8, HU.AIR);
    paintTube(data, 49, 56, 46, 46, 54, 62, 1.6, HU.AIR);
    paintTube(data, 80, 56, 46, 90, 48, 34, 1.8, HU.AIR);
    paintTube(data, 80, 56, 46, 86, 68, 36, 1.7, HU.AIR);
    paintTube(data, 80, 56, 46, 84, 54, 62, 1.5, HU.AIR);

    for (let z = 26; z <= 58; z++) {
      const hz = (z - 42) / 16;
      const hx = 73 + 1.6 * hz;
      const hy = 49 + 2.4 * Math.abs(hz);
      const hr = 12.2 - 2.4 * Math.abs(hz);
      for (let y = 0; y < NY; y++) {
        for (let x = 0; x < NX; x++) {
          const d = Math.sqrt(((x - hx) / hr) ** 2 + ((y - hy) / (hr * 0.9)) ** 2);
          if (d < 1) {
            const i = idx(x, y, z);
            data[i] = Math.round(lerp(58, 36, d));
          }
        }
      }
    }
    paintTube(data, 70, 45, 56, 67, 43, 82, 3.3, 62);
    paintTube(data, 76, 50, 54, 64, 48, 70, 2.8, 56);
    paintTube(data, 78, 52, 52, 92, 58, 48, 2.6, 54);
    paintTube(data, 66, 52, 52, 46, 58, 48, 2.7, 54);
    paintTube(data, 72, 42, 50, 74, 40, 30, 2.4, 60);

    const vesselTubes = [];
    function growVessels(x, y, z, dx, dy, dz, r, depth) {
      if (depth <= 0 || r < 0.48) return;
      const nrm = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      dx /= nrm; dy /= nrm; dz /= nrm;
      const len = 4.2 + rand() * 5.5;
      const nx = x + dx * len;
      const ny = y + dy * len;
      const nz = z + dz * len;
      if (lungField(nx, ny, nz, nx > 64) > 0.98 && lungField(nx, ny, nz, nx <= 64) > 0.98) return;
      const hu = 42 + rand() * 18;
      paintTube(data, x, y, z, nx, ny, nz, r, hu);
      vesselTubes.push([x, y, z, nx, ny, nz, r, hu]);
      const j = () => (rand() - 0.5) * 0.85;
      growVessels(nx, ny, nz, dx + j(), dy + j(), dz + j() * 0.55, r * 0.74, depth - 1);
      if (rand() > 0.28) {
        growVessels(nx, ny, nz, dx * 0.25 + j(), dy + 0.55 * (rand() - 0.45), dz + j(), r * 0.64, depth - 1);
      }
    }
    growVessels(49, 56, 48, -0.75, -0.12, -0.4, 1.9, 6);
    growVessels(49, 56, 48, -0.5, 0.5, -0.18, 1.7, 6);
    growVessels(49, 56, 48, -0.35, -0.08, 0.55, 1.55, 5);
    growVessels(49, 56, 48, -0.55, 0.15, 0.15, 1.4, 5);
    growVessels(80, 56, 48, 0.75, -0.12, -0.4, 1.8, 6);
    growVessels(80, 56, 48, 0.5, 0.5, -0.18, 1.6, 6);
    growVessels(80, 56, 48, 0.35, -0.08, 0.55, 1.5, 5);
    growVessels(80, 56, 48, 0.55, 0.15, 0.15, 1.35, 5);

    for (let z = 18; z <= 28; z++) {
      for (let y = 40; y <= 86; y++) {
        for (let x = 22; x <= 106; x++) {
          const d = inEllipse(x, y, 64, 62, 46, 30);
          if (d < 0.98 && data[idx(x, y, z)] > -200) {
            data[idx(x, y, z)] = Math.round(lerp(data[idx(x, y, z)], 48, 0.35));
          }
        }
      }
    }

    for (let i = 0; i < data.length; i++) {
      if (data[i] > -980) data[i] = Math.round(data[i] + gauss(rand, data[i] < -400 ? 12 : 8));
      data[i] = clamp(data[i], -1024, 3071);
    }
    data._vesselTubes = vesselTubes;
  }

  function recarveChestDetails(data) {
    paintTube(data, 64, 49, 91, 64, 50, 58, 3.4, HU.AIR);
    paintTube(data, 64, 50, 58, 49, 56, 46, 2.5, HU.AIR);
    paintTube(data, 64, 50, 58, 80, 56, 46, 2.4, HU.AIR);
    paintTube(data, 49, 56, 46, 40, 48, 34, 1.8, HU.AIR);
    paintTube(data, 49, 56, 46, 44, 68, 36, 1.7, HU.AIR);
    paintTube(data, 80, 56, 46, 90, 48, 34, 1.7, HU.AIR);
    paintTube(data, 80, 56, 46, 86, 68, 36, 1.6, HU.AIR);
    const tubes = data._vesselTubes || [];
    for (let i = 0; i < tubes.length; i++) {
      const t = tubes[i];
      paintTube(data, t[0], t[1], t[2], t[3], t[4], t[5], t[6], t[7]);
    }
  }

  function generateBrainAnatomy(data, rand) {
    const cx = 64, cy = 64, cz = 50;
    for (let z = 0; z < NZ; z++) {
      for (let y = 0; y < NY; y++) {
        for (let x = 0; x < NX; x++) {
          const i = idx(x, y, z);
          const d = Math.sqrt(((x - cx) / 46) ** 2 + ((y - cy) / 52) ** 2 + ((z - cz) / 40) ** 2);
          if (d > 1.05) {
            data[i] = HU.AIR;
            continue;
          }
          if (d > 0.99) {
            data[i] = Math.round(lerp(HU.AIR, 30, (1.05 - d) / 0.06));
            continue;
          }
          if (d > 0.93) {
            data[i] = HU.FAT + Math.round((fbm(x * 0.09, y * 0.09, z * 0.09) - 0.5) * 14);
            continue;
          }
          if (d > 0.86) {
            const boneT = (0.93 - d) / 0.07;
            const table = boneT < 0.28 || boneT > 0.74 ? 1080 : 420;
            data[i] = table + Math.round((fbm(x * 0.2, y * 0.2, z * 0.2) - 0.5) * 36);
            continue;
          }
          if (d > 0.82) {
            data[i] = HU.CSF;
            continue;
          }
          const cortex = smoothstep(0.70, 0.82, d);
          const base = lerp(HU.WHITE, HU.GRAY, cortex);
          data[i] = Math.round(base + (fbm(x * 0.13, y * 0.13, z * 0.12) - 0.5) * 8);
        }
      }
    }

    function ventricle(vx, vy, vz, rx, ry, rz) {
      for (let z = Math.floor(vz - rz - 1); z <= Math.ceil(vz + rz + 1); z++) {
        if (z < 0 || z >= NZ) continue;
        for (let y = Math.floor(vy - ry - 1); y <= Math.ceil(vy + ry + 1); y++) {
          if (y < 0 || y >= NY) continue;
          for (let x = Math.floor(vx - rx - 1); x <= Math.ceil(vx + rx + 1); x++) {
            if (x < 0 || x >= NX) continue;
            const d = Math.sqrt(((x - vx) / rx) ** 2 + ((y - vy) / ry) ** 2 + ((z - vz) / rz) ** 2);
            if (d < 1) data[idx(x, y, z)] = Math.round(lerp(HU.CSF, HU.WHITE, smoothstep(0.72, 1, d)));
          }
        }
      }
    }
    ventricle(54, 62, 52, 6.5, 14, 7);
    ventricle(74, 62, 52, 6.5, 14, 7);
    ventricle(64, 64, 48, 2.4, 8, 6);
    ventricle(64, 78, 40, 3.2, 4.5, 4);

    paintTube(data, 64, 40, 36, 64, 88, 70, 0.8, 48);
    paintBall(data, 54, 70, 50, 1.6, HU.CALC, 0.7);
    paintBall(data, 74, 70, 50, 1.6, HU.CALC, 0.7);
    paintBall(data, 64, 80, 40, 1.3, HU.CALC, 0.6);

    for (let i = 0; i < data.length; i++) {
      if (data[i] > -980) data[i] = Math.round(data[i] + gauss(rand, 6));
      data[i] = clamp(data[i], -1024, 3071);
    }
  }

  function sampleHU(data, x, y, z) {
    const xi = clamp(Math.round(x), 0, NX - 1);
    const yi = clamp(Math.round(y), 0, NY - 1);
    const zi = clamp(Math.round(z), 0, NZ - 1);
    return data[idx(xi, yi, zi)];
  }

  function placeLesion(data, lesion, rand) {
    const { x: cx, y: cy, z: cz, r, hu, type } = lesion;
    const rOut = r + 1.15;
    for (let z = Math.max(0, Math.floor(cz - rOut)); z <= Math.min(NZ - 1, Math.ceil(cz + rOut)); z++) {
      for (let y = Math.max(0, Math.floor(cy - rOut)); y <= Math.min(NY - 1, Math.ceil(cy + rOut)); y++) {
        for (let x = Math.max(0, Math.floor(cx - rOut)); x <= Math.min(NX - 1, Math.ceil(cx + rOut)); x++) {
          const d = dist3(x, y, z, cx, cy, cz);
          if (d > rOut) continue;
          const t = 1 - smoothstep(r * 0.35, rOut, d);
          const i = idx(x, y, z);
          let target = hu;
          if (type === "ggo") target = lerp(data[i], hu, 0.62);
          if (type === "lacune") target = lerp(data[i], hu, 0.8);
          data[i] = Math.round(lerp(data[i], target, t) + gauss(rand, type === "calc" ? 6 : 10));
        }
      }
    }
  }

  function tryPlace(data, rand, spec, regionTest) {
    for (let attempt = 0; attempt < 120; attempt++) {
      const x = spec.x0 + rand() * (spec.x1 - spec.x0);
      const y = spec.y0 + rand() * (spec.y1 - spec.y0);
      const z = spec.z0 + rand() * (spec.z1 - spec.z0);
      if (!regionTest(x, y, z, data)) continue;
      const r = spec.rMin + rand() * (spec.rMax - spec.rMin);
      return {
        type: spec.type,
        label: spec.label,
        x, y, z, r,
        hu: spec.hu + (rand() - 0.5) * spec.huJitter,
        diameterMm: 0,
      };
    }
    return {
      type: spec.type,
      label: spec.label,
      x: spec.fx, y: spec.fy, z: spec.fz,
      r: (spec.rMin + spec.rMax) * 0.5,
      hu: spec.hu,
      diameterMm: 0,
    };
  }

  function generateChestLesions(data, rand, spacing) {
    const lungOk = (x, y, z, vol) => {
      const hu = sampleHU(vol, x, y, z);
      return hu < -480 && hu > -980;
    };
    const specs = [
      { type: "solid_nodule", label: "实性肺结节", hu: HU.NODULE, huJitter: 14, rMin: 2.3, rMax: 4.4, x0: 26, x1: 104, y0: 36, y1: 84, z0: 28, z1: 72, fx: 40, fy: 58, fz: 50 },
      { type: "ggo", label: "磨玻璃结节 GGO", hu: HU.GGO, huJitter: 30, rMin: 3.2, rMax: 6.2, x0: 26, x1: 104, y0: 36, y1: 84, z0: 28, z1: 72, fx: 88, fy: 56, fz: 48 },
      { type: "calc", label: "微小钙化灶", hu: HU.CALC, huJitter: 20, rMin: 1.2, rMax: 2.1, x0: 26, x1: 104, y0: 36, y1: 84, z0: 28, z1: 72, fx: 38, fy: 64, fz: 44 },
      { type: "solid_nodule", label: "实性肺结节", hu: 50, huJitter: 12, rMin: 1.8, rMax: 3.4, x0: 26, x1: 104, y0: 36, y1: 84, z0: 28, z1: 72, fx: 90, fy: 62, fz: 54 },
    ];
    const lesions = [];
    for (const spec of specs) {
      const lesion = tryPlace(data, rand, spec, lungOk);
      lesion.diameterMm = lesion.r * 2 * spacing[0];
      lesions.push(lesion);
      placeLesion(data, lesion, rand);
    }
    return lesions;
  }

  function generateBrainLesions(data, rand, spacing) {
    const brainOk = (x, y, z, vol) => {
      const hu = sampleHU(vol, x, y, z);
      return hu > 16 && hu < 55;
    };
    const specs = [
      { type: "hemorrhage", label: "高密度出血点", hu: HU.HEMORRHAGE, huJitter: 8, rMin: 2.0, rMax: 3.6, x0: 42, x1: 86, y0: 42, y1: 86, z0: 36, z1: 64, fx: 52, fy: 58, fz: 50 },
      { type: "lacune", label: "低密度腔隙灶", hu: HU.LACUNE, huJitter: 4, rMin: 2.2, rMax: 3.8, x0: 42, x1: 86, y0: 42, y1: 86, z0: 36, z1: 64, fx: 76, fy: 60, fz: 48 },
      { type: "calc", label: "微小钙化灶", hu: HU.CALC, huJitter: 16, rMin: 1.1, rMax: 1.9, x0: 42, x1: 86, y0: 42, y1: 86, z0: 36, z1: 64, fx: 64, fy: 54, fz: 56 },
    ];
    const lesions = [];
    for (const spec of specs) {
      const lesion = tryPlace(data, rand, spec, brainOk);
      lesion.diameterMm = lesion.r * 2 * spacing[0];
      lesions.push(lesion);
      placeLesion(data, lesion, rand);
    }
    return lesions;
  }

  function partialVolumeBlur(src) {
    const dst = new Int16Array(src.length);
    for (let z = 0; z < NZ; z++) {
      for (let y = 0; y < NY; y++) {
        for (let x = 0; x < NX; x++) {
          let sum = 0;
          let wsum = 0;
          for (let dz = -1; dz <= 1; dz++) {
            const zz = z + dz;
            if (zz < 0 || zz >= NZ) continue;
            for (let dy = -1; dy <= 1; dy++) {
              const yy = y + dy;
              if (yy < 0 || yy >= NY) continue;
              for (let dx = -1; dx <= 1; dx++) {
                const xx = x + dx;
                if (xx < 0 || xx >= NX) continue;
                const w = dx === 0 && dy === 0 && dz === 0 ? 10 : 1;
                sum += src[idx(xx, yy, zz)] * w;
                wsum += w;
              }
            }
          }
          dst[idx(x, y, z)] = Math.round(sum / wsum);
        }
      }
    }
    return dst;
  }

  async function build(preset, seed, onProgress) {
    const rand = C.mulberry32(seed >>> 0);
    const data = new Int16Array(NX * NY * NZ);
    data.fill(HU.AIR);
    if (onProgress) onProgress(0.05, "分配 Int16 HU 体素场");
    await C.yieldFrame();

    if (preset === "brain") {
      generateBrainAnatomy(data, rand);
    } else {
      generateChestAnatomy(data, rand);
    }
    if (onProgress) onProgress(0.62, preset === "brain" ? "重建颅脑解剖结构" : "重建胸部解剖结构");
    await C.yieldFrame();

    const spacing = spacingFor(preset);
    const lesions = preset === "brain"
      ? generateBrainLesions(data, rand, spacing)
      : generateChestLesions(data, rand, spacing);
    if (onProgress) onProgress(0.78, "植入模拟病灶");
    await C.yieldFrame();

    const vesselTubes = data._vesselTubes || [];
    const blurred = partialVolumeBlur(data);
    blurred._vesselTubes = vesselTubes;
    if (preset !== "brain") recarveChestDetails(blurred);
    if (onProgress) onProgress(0.92, "部分容积平滑");
    await C.yieldFrame();

    return {
      nx: NX,
      ny: NY,
      nz: NZ,
      data: blurred,
      spacingMm: spacing,
      preset,
      seed,
      lesions,
    };
  }

  function stats(volume) {
    const d = volume.data;
    let min = 32767;
    let max = -32768;
    let sum = 0;
    for (let i = 0; i < d.length; i += 3) {
      const h = d[i];
      if (h < min) min = h;
      if (h > max) max = h;
      sum += h;
    }
    return { min, max, mean: sum / Math.ceil(d.length / 3) };
  }

  return { build, stats, spacingFor, sampleHU };
})();
