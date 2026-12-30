import { clamp, smoothstep, fbm2, mulberry32, hexToRgb, TAU } from '../math.js';
import {
  makeBox,
  makePlane,
  makeCylinder,
  makeTerrainPatch,
  makeRock,
  makeTube,
} from '../geometry.js';

export const BASE_HALF = 9.0;
export const BASE_BOTTOM_Y = -2.25;
export const STUDIO_Y = 0.85;
export const TERRACE_Y = 2.15;

export const POND_X = -0.15;
export const POND_Z = 6.75;
export const POND_R = 2.95;
export const POND_WATER_Y = -0.06;
export const POND_FLOOR_Y = -1.18;

export const TORII_X = 5.7;
export const TORII_Z = 6.7;

export const GLOBE_POS = [-5.25, STUDIO_Y + 1.18, -4.05];

/** Centerline X of the brook as a function of Z (-2.3 .. 4.3). */
export function getStreamX(z) {
  const t = clamp((z - (-2.3)) / 6.6, 0, 1);
  return 1.68 + Math.sin(t * Math.PI * 1.45) * 0.42 - t * 0.85;
}

export function isInsidePond(x, z, pad = 0) {
  const dx = x - POND_X;
  const dz = z - POND_Z;
  return dx * dx + dz * dz < (POND_R + pad) * (POND_R + pad);
}

/** Courtyard terrain height (valid across courtyard zone). */
export function getGroundY(x, z) {
  // Shrine high terrace footprint
  if (x > -1.55 && z < -2.55) {
    return TERRACE_Y;
  }
  // Cut pond basin
  const pd = Math.hypot(x - POND_X, z - POND_Z);
  if (pd < POND_R - 0.12) {
    return POND_FLOOR_Y;
  }
  // Base gentle mossy undulations
  let y = 0.0;
  y += (fbm2(x * 0.25 + 3.1, z * 0.25 + 1.7, 3) - 0.5) * 0.22;

  // Flatten pond bank edge
  if (pd < POND_R + 0.9) {
    const k = smoothstep(POND_R + 0.9, POND_R, pd);
    y = y * (1 - k) + 0.04 * k;
  }

  // Flatten under studio platform so crawlspace is neat
  if (x < -1.6 && z < 1.1 && z > -7.8) {
    y = -0.02;
  }

  // Flatten sandou axis & torii zone
  if (Math.abs(x - TORII_X) < 1.9 && z > 1.5 && z < 8.8) {
    y *= 0.2;
  }

  // Flatten garden gate & karesansui
  if (x > -5.1 && x < -3.0 && z > 3.6 && z < 7.0) {
    y = 0.02;
  }
  if (Math.abs(x + 6.1) < 1.0 && z > 2.2) {
    y *= 0.25;
  }

  // Carve shallow brook channel from waterfall down to pond
  if (z > -2.5 && z < 4.55) {
    const sx = getStreamX(z);
    const d = Math.abs(x - sx);
    if (d < 0.78) {
      const k = smoothstep(0.78, 0.28, d);
      y = y * (1 - k) + (-0.34) * k;
    }
  }

  return y;
}

export function buildDioramaBase(sb, foliage) {
  const rng = mulberry32(42);

  // 1. Main Courtyard undulating mossy ground with hole cut for pond!
  const mossMesh = makeTerrainPatch(
    -BASE_HALF, BASE_HALF, -BASE_HALF, BASE_HALF,
    60, 60,
    (x, z) => getGroundY(x, z),
    (x, z, y) => {
      // Richer sunlit moss variation + dirt around sandou/paths
      if (x > -1.55 && z < -2.55) {
        return hexToRgb('#879d62');
      }
      if (Math.abs(x - TORII_X) < 1.18 && z > 1.4 && z < 8.9) {
        return hexToRgb('#d8cfc0');
      }
      // Subtle pebble bed inside stream
      if (z > -2.5 && z < 4.55 && Math.abs(x - getStreamX(z)) < 0.45) {
        return hexToRgb('#8c887d');
      }
      // Leaf-litter golden halo beneath ginkgo
      const dg = Math.hypot(x + 0.5, z + 2.1);
      if (dg < 2.2) {
        const k = smoothstep(2.2, 0.6, dg);
        const c1 = hexToRgb('#8ea660');
        const c2 = hexToRgb('#e2b243');
        return [c1[0] + (c2[0] - c1[0]) * k * 0.65, c1[1] + (c2[1] - c1[1]) * k * 0.65, c1[2] + (c2[2] - c1[2]) * k * 0.65];
      }
      const n = fbm2(x * 0.45, z * 0.45, 2);
      return [0.85 + n * 0.25, 0.90 + n * 0.18, 0.78 + n * 0.16];
    },
    (x, z) => {
      // Exclude pond interior AND high terrace wall vertical jump
      if (isInsidePond(x, z, -0.18)) return true;
      if (x > -1.55 && z < -2.55) return true;
      return false;
    }
  );
  sb.push(mossMesh, { tex: 'moss', outline: 0.0, spec: 0.03 });

  // 2. High Terrace top surface (stone & moss courtyard for shrine)
  const terraceMesh = makeTerrainPatch(
    -1.6, BASE_HALF, -BASE_HALF, -2.5,
    24, 18,
    (x, z) => {
      const m = (fbm2(x * 0.35 + 9, z * 0.35 + 5, 2) - 0.5) * 0.06;
      return TERRACE_Y + m;
    },
    (x, z) => {
      if (Math.abs(x - TORII_X) < 1.25 && z > -6.0) return hexToRgb('#d7cfc2');
      const dg = Math.hypot(x + 0.4, z + 3.4);
      if (dg < 2.2) return hexToRgb('#e4b94b');
      return hexToRgb('#9cb274');
    }
  );
  sb.push(terraceMesh, { tex: 'moss', outline: 0.0, spec: 0.03 });

  // 3. Stone Retaining Wall (`石垣`) facing courtyard + left return edge
  const addWallSeg = (x0, z0, x1, z1, yBot, yTop) => {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const h = yTop - yBot;
    const ang = Math.atan2(dx, dz);
    sb.box(0.5, h, len, {
      pos: [(x0 + x1) * 0.5, (yBot + yTop) * 0.5, (z0 + z1) * 0.5],
      rot: [0, ang, 0],
      tex: 'ishigaki',
      uvScale: [1, h * 0.45],
      uvBox: true,
      color: '#dfd8cd',
      outline: 0.015,
      spec: 0.06,
    });
  };
  // Front wall split around the Sandou stone stairs (x=4.6..6.8)
  addWallSeg(-1.6, -2.5, 4.6, -2.5, -0.35, TERRACE_Y + 0.06);
  addWallSeg(6.8, -2.5, BASE_HALF, -2.5, -0.35, TERRACE_Y + 0.06);
  // Left return side wall of high terrace
  addWallSeg(-1.6, -2.5, -1.6, -BASE_HALF, -0.35, TERRACE_Y + 0.06);

  // Coping stone cap along top edge of retaining wall
  sb.box(6.25, 0.14, 0.62, { pos: [1.5, TERRACE_Y + 0.04, -2.5], tex: 'gravel', color: '#aca69b', outline: 0.014 });
  sb.box(2.25, 0.14, 0.62, { pos: [7.9, TERRACE_Y + 0.04, -2.5], tex: 'gravel', color: '#aca69b', outline: 0.014 });
  sb.box(0.62, 0.14, 6.55, { pos: [-1.6, TERRACE_Y + 0.04, -5.75], tex: 'gravel', color: '#aca69b', outline: 0.014 });

  // Sculpted protruding stone blocks along the stone wall for rich cel silhouette!
  for (let i = 0; i < 20; i++) {
    const wx = -1.3 + i * 0.29 + (rng() - 0.5) * 0.12;
    const wy = 0.25 + rng() * 1.55;
    if (wx > 4.45) continue;
    sb.rock(0.28 + rng() * 0.14, 0.2 + rng() * 0.12, 0.16, i + 10, 5, 7, {
      pos: [wx, wy, -2.26],
      color: rng() > 0.5 ? '#9c978d' : '#8a867e',
      outline: 0.012,
    });
  }
  // Moss & fern tufts in retaining wall crevices
  for (let i = 0; i < 16; i++) {
    const mx = -1.35 + rng() * 5.6;
    const my = 0.25 + rng() * 1.65;
    foliage.needles.push({
      pos: [mx, my, -2.18],
      scale: 0.28 + rng() * 0.18,
      rot: rng() * TAU,
      col: rng() > 0.4 ? hexToRgb('#4f7b3b') : hexToRgb('#6c9347'),
    });
  }

  // 4. Diorama Cutaway Side Walls (4 outer faces down to BASE_BOTTOM_Y!)
  // Front wall (+Z = +9.0): SPLIT around pond cutaway chord!
  const dzCut = BASE_HALF - POND_Z; // 2.25
  const chordHalf = Math.sqrt(Math.max(0, POND_R * POND_R - dzCut * dzCut)); // ~1.91
  const cutLeft = POND_X - chordHalf;  // ~-2.06
  const cutRight = POND_X + chordHalf; // ~+1.76

  const addSoilWall = (x0, z0, x1, z1, yTopLeft, yTopRight) => {
    const segs = 12;
    const dx = (x1 - x0) / segs;
    const dz = (z1 - z0) / segs;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const nx = -(z1 - z0) / (len || 1);
    const nz = (x1 - x0) / (len || 1);

    const pos = [], norm = [], uv = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = x0 + dx * i;
      const z = z0 + dz * i;
      const yTop = (yTopLeft !== null && yTopRight !== null)
        ? (yTopLeft + (yTopRight - yTopLeft) * t)
        : Math.max(getGroundY(x, z), -0.1);
      pos.push(x, yTop, z, x, BASE_BOTTOM_Y, z);
      norm.push(nx, 0, nz, nx, 0, nz);
      uv.push(t * len * 0.14, 0, t * len * 0.14, 1);
    }
    for (let i = 0; i < segs; i++) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    sb.push({ pos, norm, uv, idx }, { tex: 'soil', color: '#f3e8d8', outline: 0.0, spec: 0.02 });
  };

  // Front edge left of pond & right of pond & under pond floor
  addSoilWall(-BASE_HALF, BASE_HALF, cutLeft, BASE_HALF, 0.02, 0.05);
  addSoilWall(cutRight, BASE_HALF, BASE_HALF, BASE_HALF, 0.05, 0.02);
  addSoilWall(cutLeft - 0.18, BASE_HALF, cutRight + 0.18, BASE_HALF, POND_FLOOR_Y - 0.12, POND_FLOOR_Y - 0.12);

  // Right wall (+X = +9.0), Back wall (-Z = -9.0), Left wall (-X = -9.0)
  // Carefully step up behind the terrace!
  addSoilWall(BASE_HALF, BASE_HALF, BASE_HALF, -2.5, 0.02, 0.05);
  addSoilWall(BASE_HALF, -2.5, BASE_HALF, -BASE_HALF, TERRACE_Y, TERRACE_Y);
  addSoilWall(BASE_HALF, -BASE_HALF, -1.6, -BASE_HALF, TERRACE_Y, TERRACE_Y);
  addSoilWall(-1.6, -BASE_HALF, -BASE_HALF, -BASE_HALF, 0.02, 0.02);
  addSoilWall(-BASE_HALF, -BASE_HALF, -BASE_HALF, BASE_HALF, 0.02, 0.02);

  // Dark slate bottom tray slab so the diorama sits like an exquisite display base!
  sb.box(BASE_HALF * 2 + 0.24, 0.28, BASE_HALF * 2 + 0.24, {
    pos: [0, BASE_BOTTOM_Y - 0.14, 0],
    color: '#342d2f',
    outline: 0.022,
    spec: 0.18,
  });
  // Thin brass corner trim brackets on base tray
  const corners = [
    [-BASE_HALF - 0.08, BASE_HALF + 0.08],
    [BASE_HALF + 0.08, BASE_HALF + 0.08],
    [BASE_HALF + 0.08, -BASE_HALF - 0.08],
    [-BASE_HALF - 0.08, -BASE_HALF - 0.08],
  ];
  for (const [cx, cz] of corners) {
    sb.box(0.32, 0.34, 0.32, { pos: [cx, BASE_BOTTOM_Y - 0.14, cz], color: '#b48a46', spec: 0.65, outline: 0.012 });
  }

  // Embedded 3D geological bedrock rocks & roots poking out of cutaway soil walls!
  for (let i = 0; i < 14; i++) {
    const side = i % 3;
    let rx, ry, rz;
    if (side === 0) {
      rx = -8.4 + rng() * 5.8; ry = -1.6 + rng() * 0.9; rz = BASE_HALF + 0.02;
    } else if (side === 1) {
      rx = 2.6 + rng() * 5.8; ry = -1.6 + rng() * 0.9; rz = BASE_HALF + 0.02;
    } else {
      rx = -BASE_HALF - 0.02; ry = -1.6 + rng() * 1.1; rz = -6 + rng() * 12;
    }
    sb.rock(0.34 + rng() * 0.32, 0.22 + rng() * 0.16, 0.14, i + 77, 5, 7, {
      pos: [rx, ry, rz],
      color: rng() > 0.5 ? '#6d625d' : '#584e4c',
      outline: 0.012,
    });
  }
  // Cutaway antique buried ceramic shard & bronze coin relief on front-left & right walls
  sb.cyl(0.14, 0.14, 0.05, 12, { pos: [-5.1, -0.95, BASE_HALF + 0.05], rot: [Math.PI * 0.5, 0, 0], color: '#7ea88e', spec: 0.4 });
  sb.box(0.28, 0.14, 0.06, { pos: [4.8, -0.78, BASE_HALF + 0.04], rot: [0, 0, 0.3], color: '#c97b52', outline: 0.01 });
  sb.cyl(0.13, 0.13, 0.05, 12, { pos: [-BASE_HALF - 0.05, -0.85, 2.2], rot: [0, 0, Math.PI * 0.5], color: '#83ad93', spec: 0.4 });

  // 5. Karesansui dry rock garden (front-left beside stone path & pond!)
  const ksX = -4.05, ksZ = 5.55;
  sb.box(1.9, 0.08, 2.6, {
    pos: [ksX, 0.05, ksZ],
    tex: 'sand',
    color: '#faf4e8',
    outline: 0.008,
    spec: 0.02,
  });
  // Stone curb border around karesansui
  sb.box(2.04, 0.16, 0.14, { pos: [ksX, 0.08, ksZ - 1.32], color: '#8e8a80', outline: 0.012 });
  sb.box(2.04, 0.16, 0.14, { pos: [ksX, 0.08, ksZ + 1.32], color: '#8e8a80', outline: 0.012 });
  sb.box(0.14, 0.16, 2.74, { pos: [ksX - 0.96, 0.08, ksZ], color: '#8e8a80', outline: 0.012 });
  sb.box(0.14, 0.16, 2.74, { pos: [ksX + 0.96, 0.08, ksZ], color: '#8e8a80', outline: 0.012 });

  // 4 sculpted standing mossy zen boulders inside karesansui
  const ksRocks = [
    [-4.35, 5.05, 0.28, 0.46, 0.24, 11],
    [-3.95, 4.92, 0.20, 0.28, 0.18, 12],
    [-3.72, 6.02, 0.24, 0.36, 0.22, 13],
    [-4.22, 6.28, 0.16, 0.18, 0.16, 14],
  ];
  for (const [rx, rz, sx, sy, sz, seed] of ksRocks) {
    sb.rock(sx, sy, sz, seed, 6, 8, { pos: [rx, sy * 0.42 + 0.05, rz], color: '#7a7670', outline: 0.014 });
    sb.rock(sx * 0.85, 0.055, sz * 0.85, seed + 40, 4, 6, { pos: [rx, 0.095, rz], color: '#61823e', outline: 0.0 });
  }
  // Fallen crimson maple leaves on raked white sand
  [[-4.55, 5.58], [-3.65, 5.45], [-4.05, 6.45]].forEach(([lx, lz], idx) => {
    sb.box(0.14, 0.015, 0.14, { pos: [lx, 0.10, lz], rot: [0, idx * 1.1, 0], color: idx % 2 ? '#d4482a' : '#e67d30', outline: 0.0 });
  });
  // Bamboo rake leaning beside karesansui
  sb.cyl(0.022, 0.022, 1.35, 6, { pos: [-4.95, 0.65, 4.45], rot: [0.18, 0.3, -0.22], color: '#bfa268', outline: 0.008 });
  sb.box(0.42, 0.04, 0.06, { pos: [-4.81, 0.12, 4.34], rot: [0, 0.3, 0], color: '#aa8b52', outline: 0.008 });
  for (let i = -3; i <= 3; i++) {
    sb.box(0.022, 0.12, 0.022, { pos: [-4.81 + i * 0.055, 0.06, 4.34 + i * 0.018], color: '#8f7240', outline: 0.0 });
  }

  // 6. Continuous Courtyard Paths (`庭院小径` & `参道`)
  // (a) Flat flagstones entering front-left garden gate
  for (let i = 0; i < 6; i++) {
    const z = 8.4 - i * 0.88;
    const x = -6.1 + Math.sin(i * 0.5) * 0.12;
    const gy = getGroundY(x, z);
    sb.box(0.92 - (i % 2) * 0.1, 0.09, 0.62, {
      pos: [x, gy + 0.03, z],
      rot: [0, (i % 2 ? 0.06 : -0.05), 0],
      tex: 'gravel',
      color: i % 2 ? '#c4beb2' : '#b7b0a4',
      outline: 0.01,
    });
  }
  // (b) Stepping stones (`飛石`) from gate path -> engawa steps -> along pond back shore -> arched bridge -> sandou!
  const stepping = [
    [-5.5, 3.05], [-4.8, 2.35], [-4.15, 1.55], // up to studio engawa steps
    [-3.15, 2.05], [-2.15, 2.55], [-1.05, 2.85], [0.15, 2.9], // pond back shore
    [3.05, 3.05], [3.85, 3.25], [4.65, 3.55], // after arched bridge into sandou
  ];
  for (let i = 0; i < stepping.length; i++) {
    const [sx, sz] = stepping[i];
    const gy = getGroundY(sx, sz);
    sb.rock(0.36 + (i % 3) * 0.05, 0.11, 0.28 + (i % 2) * 0.04, i + 300, 5, 9, {
      pos: [sx, gy + 0.03, sz],
      color: i % 2 ? '#afa99e' : '#9c968b',
      outline: 0.011,
    });
  }
  // Wide flat shoe-off stepping stone (`沓脱石`) directly beneath engawa front steps!
  sb.rock(0.68, 0.16, 0.42, 321, 5, 10, { pos: [-4.4, 0.06, 1.05], color: '#9d988f', outline: 0.014 });

  // (c) Straight Sandou paving from front edge through Torii up to steps
  sb.box(2.15, 0.07, 7.2, {
    pos: [TORII_X, 0.02, 5.2],
    tex: 'gravel',
    uvScale: [2, 5],
    color: '#d8d0c3',
    outline: 0.008,
  });
  // Center flagstones along sandou
  for (let i = 0; i < 8; i++) {
    const z = 8.4 - i * 0.85;
    sb.box(1.15, 0.09, 0.56, {
      pos: [TORII_X, 0.04, z],
      tex: 'gravel',
      color: i % 2 ? '#b8b2a6' : '#aca69b',
      outline: 0.01,
    });
  }
  // Upper terrace path from top of stairs to Honden
  sb.box(1.9, 0.07, 3.0, {
    pos: [TORII_X, TERRACE_Y + 0.01, -3.95],
    tex: 'gravel',
    uvScale: [2, 3],
    color: '#d4ccc0',
    outline: 0.006,
  });
  // Gravel border strip hugging front & right edge of studio platform
  sb.box(6.8, 0.04, 8.6, {
    pos: [-5.1, 0.0, -3.1],
    tex: 'gravel',
    uvScale: [4, 4],
    color: '#c9c2b5',
    outline: 0.0,
  });

  // 7. Pebble banks along stream & cute tiny mushrooms on mossy mounds!
  for (let i = 0; i < 24; i++) {
    const z = -2.2 + rng() * 6.2;
    const side = rng() > 0.5 ? 1 : -1;
    const sx = getStreamX(z) + side * (0.48 + rng() * 0.25);
    if (isInsidePond(sx, z, 0.2)) continue;
    const gy = getGroundY(sx, z);
    sb.rock(0.16 + rng() * 0.14, 0.11 + rng() * 0.08, 0.14 + rng() * 0.1, i + 410, 4, 7, {
      pos: [sx, gy + 0.05, z],
      color: rng() > 0.5 ? '#8f8b82' : '#7a7770',
      outline: 0.009,
    });
  }
  // Tiny autumn mushrooms
  const mushPos = [[-2.1, -0.25], [-0.4, 0.75], [3.3, 1.3], [7.7, 2.2]];
  for (const [mx, mz] of mushPos) {
    const gy = getGroundY(mx, mz);
    for (let k = 0; k < 2; k++) {
      const ox = (k - 0.5) * 0.14;
      const h = 0.11 + k * 0.04;
      sb.cyl(0.022, 0.028, h, 6, { pos: [mx + ox, gy + h * 0.5, mz], color: '#f4ead2', outline: 0.006 });
      sb.sphere(0.068 + k * 0.015, 8, 6, {
        pos: [mx + ox, gy + h, mz],
        scale: [1, 0.55, 1],
        color: k === 0 ? '#d86644' : '#e6a345',
        outline: 0.008,
      });
    }
  }
}
