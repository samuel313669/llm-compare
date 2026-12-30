import { TAU, mulberry32, hexToRgb } from '../math.js';
import { makeCurvedRoofSlope, makeArchDeck } from '../geometry.js';
import { getGroundY, getStreamX, BASE_HALF, TERRACE_Y, POND_X, POND_Z, POND_R } from './diorama.js';

/** Build all courtyard props, gate, stream, bridges, shishi-odoshi, bench, pinwheels, trees & foliage framing. */
export function buildGarden(sb, waterMeshes, dynamicActors, foliage) {
  const rng = mulberry32(801);

  // -------------------------------------------------------------------------
  // 1. Garden Gate (`庭門`), Bamboo Fence, Red Postbox, Bicycle & Stone Well (`石井`)
  // -------------------------------------------------------------------------
  const gx = -6.1, gz = 8.2;
  // Wooden roofed garden gate posts
  sb.box(0.18, 2.05, 0.18, { pos: [gx - 0.72, 1.02, gz], color: '#583b27', outline: 0.013 });
  sb.box(0.18, 2.05, 0.18, { pos: [gx + 0.72, 1.02, gz], color: '#583b27', outline: 0.013 });
  sb.box(1.72, 0.14, 0.18, { pos: [gx, 1.98, gz], color: '#4d3322', outline: 0.011 });
  // Low open slatted wood gate doors swung inward
  sb.box(0.56, 1.15, 0.06, { pos: [gx - 0.56, 0.65, gz - 0.25], rot: [0, 0.65, 0], color: '#7d5636', outline: 0.008 });
  sb.box(0.56, 1.15, 0.06, { pos: [gx + 0.56, 0.65, gz - 0.25], rot: [0, -0.65, 0], color: '#7d5636', outline: 0.008 });
  // Cute pitched kawara gate roof
  sb.push(makeCurvedRoofSlope(2.18, -0.62, 0.0, 2.48, 1.98, 0.12, 0.08, 6, 4), { pos: [gx, 0, gz], tex: 'roof', color: '#566072', outline: 0.012 });
  sb.push(makeCurvedRoofSlope(2.18, 0.0, 0.62, 2.48, 1.98, 0.12, 0.08, 6, 4), { pos: [gx, 0, gz], tex: 'roof', color: '#566072', outline: 0.012 });
  sb.box(2.26, 0.12, 0.14, { pos: [gx, 2.52, gz], color: '#39404d', outline: 0.01 });

  // Bamboo fences flanking garden gate
  const addFence = (x0, x1, z) => {
    const w = Math.abs(x1 - x0);
    const mid = (x0 + x1) * 0.5;
    sb.box(w, 0.06, 0.07, { pos: [mid, 1.05, z], color: '#9c864e', outline: 0.008 });
    sb.box(w, 0.06, 0.07, { pos: [mid, 0.35, z], color: '#9c864e', outline: 0.008 });
    const count = Math.floor(w / 0.16);
    for (let i = 0; i <= count; i++) {
      const fx = x0 + (x1 - x0) * (i / count);
      sb.cyl(0.036, 0.04, 1.18, 6, { pos: [fx, 0.59, z], color: i % 2 ? '#b89f62' : '#9c844c', outline: 0.006 });
    }
  };
  addFence(-8.75, -6.92, gz);
  addFence(-5.28, -3.55, gz);

  // Vintage Red Cylindrical Postbox (`邮筒`) beside gate!
  const pbx = -7.32, pbz = 8.42;
  sb.cyl(0.22, 0.24, 0.96, 12, { pos: [pbx, 0.48, pbz], color: '#cc3728', spec: 0.55, outline: 0.012 });
  sb.sphere(0.22, 12, 8, { pos: [pbx, 0.96, pbz], scale: [1, 0.72, 1], color: '#cc3728', spec: 0.55, outline: 0.01 });
  sb.box(0.26, 0.06, 0.16, { pos: [pbx, 0.86, pbz + 0.18], color: '#2b2424', outline: 0.006 });

  // Classic Bicycle leaning against bamboo fence with wrapped flower bouquet in basket!
  const bx = -4.38, bz = 7.82;
  sb.torus(0.32, 0.028, 18, 6, { pos: [bx - 0.45, 0.34, bz], rot: [Math.PI * 0.5, 0, 0.1], color: '#2b2c32', outline: 0.006 });
  sb.torus(0.32, 0.028, 18, 6, { pos: [bx + 0.45, 0.34, bz], rot: [Math.PI * 0.5, 0, 0.1], color: '#2b2c32', outline: 0.006 });
  sb.tube([[bx - 0.45, 0.34, bz], [bx - 0.05, 0.72, bz + 0.03], [bx + 0.32, 0.74, bz + 0.03], [bx + 0.45, 0.34, bz]], 0.024, 6, false, { color: '#4c7b78', outline: 0.006 });
  sb.box(0.16, 0.05, 0.12, { pos: [bx - 0.08, 0.86, bz + 0.04], color: '#5c3c28' }); // saddle
  sb.cyl(0.016, 0.016, 0.38, 6, { pos: [bx + 0.32, 0.96, bz + 0.03], rot: [Math.PI * 0.5, 0, 0], color: '#484852' }); // handlebar
  // Front wire basket + wrapped autumn flowers!
  sb.box(0.24, 0.22, 0.26, { pos: [bx + 0.46, 0.88, bz + 0.06], color: '#a89f8e', outline: 0.006 });
  sb.sphere(0.09, 7, 6, { pos: [bx + 0.46, 1.04, bz + 0.06], color: '#e65848', outline: 0.0 });
  sb.sphere(0.075, 7, 6, { pos: [bx + 0.52, 1.06, bz + 0.11], color: '#f2bd3e', outline: 0.0 });
  sb.sphere(0.065, 7, 6, { pos: [bx + 0.40, 1.05, bz + 0.02], color: '#7a68c4', outline: 0.0 });

  // Stone Well (`石井`) with split wooden cover, pulley (`轆轳`) & bucket inside gate!
  const wx = -7.55, wz = 5.45;
  sb.cyl(0.56, 0.58, 0.72, 12, { pos: [wx, 0.36, wz], color: '#8f8b82', outline: 0.013 });
  sb.box(1.06, 0.07, 0.52, { pos: [wx, 0.74, wz - 0.18], color: '#8b6344', outline: 0.008 });
  sb.cyl(0.045, 0.045, 1.38, 6, { pos: [wx - 0.52, 1.15, wz], color: '#5c3f2b', outline: 0.008 });
  sb.cyl(0.045, 0.045, 1.38, 6, { pos: [wx + 0.52, 1.15, wz], color: '#5c3f2b', outline: 0.008 });
  sb.box(1.22, 0.10, 0.12, { pos: [wx, 1.82, wz], color: '#4d3322', outline: 0.009 });
  sb.cyl(0.09, 0.09, 0.12, 10, { pos: [wx, 1.65, wz], rot: [Math.PI * 0.5, 0, 0], color: '#6b482e', outline: 0.006 });
  sb.cyl(0.01, 0.01, 0.85, 5, { pos: [wx, 1.24, wz], color: '#b59a62', outline: 0.0 });
  sb.cyl(0.16, 0.13, 0.24, 10, { pos: [wx + 0.68, 0.14, wz + 0.32], color: '#9c7048', outline: 0.008 });

  // -------------------------------------------------------------------------
  // 2. Bonsai Tiered Rack (`盆景架`), Chrysanthemums (`菊花台`) & Goldfish Vat (`大陶缸`)
  // -------------------------------------------------------------------------
  const brX = -3.15, brZ = 1.65;
  // 2-tier wooden bonsai shelf
  for (let tier = 0; tier < 2; tier++) {
    const ty = 0.28 + tier * 0.38;
    const tz = brZ - tier * 0.30;
    sb.box(1.42, 0.06, 0.38, { pos: [brX, ty, tz], tex: 'wood', color: '#8f6542', outline: 0.009 });
  }
  [-0.64, 0.64].forEach((ox) => {
    sb.box(0.06, 0.72, 0.66, { pos: [brX + ox, 0.36, brZ - 0.14], color: '#5c3f2b', outline: 0.008 });
  });
  // Mini bonsai pine, maple & moss balls (`苔玉`) on shelf
  sb.box(0.28, 0.10, 0.20, { pos: [brX - 0.42, 0.72, brZ - 0.30], color: '#4c5c6b', outline: 0.006 });
  sb.tube([[brX - 0.42, 0.76, brZ - 0.30], [brX - 0.32, 0.94, brZ - 0.26], [brX - 0.46, 1.06, brZ - 0.28]], 0.032, 5, false, { color: '#5c3f2b', outline: 0.005 });
  foliage.needles.push({ pos: [brX - 0.44, 1.08, brZ - 0.26], scale: 0.32, rot: 0.4, col: hexToRgb('#3d6d3b') });

  sb.box(0.26, 0.10, 0.20, { pos: [brX + 0.38, 0.72, brZ - 0.30], color: '#8d5136', outline: 0.006 });
  sb.cyl(0.02, 0.028, 0.28, 5, { pos: [brX + 0.38, 0.90, brZ - 0.30], color: '#583b28', outline: 0.0 });
  foliage.maple.push({ pos: [brX + 0.38, 1.08, brZ - 0.30], scale: 0.30, rot: 1.2, col: hexToRgb('#d4482e') });
  // Kokedama moss ball
  sb.sphere(0.11, 8, 7, { pos: [brX, 0.38, brZ], color: '#587c3e', outline: 0.006 });
  // Rows of potted large autumn Chrysanthemums (`菊花`: yellow, white, purple!)
  const mumCols = ['#f2be34', '#f7f2e8', '#985cb8', '#e8a82e', '#f0ecf2', '#7e48a4'];
  for (let i = 0; i < 6; i++) {
    const mx = -2.25 + (i % 3) * 0.36;
    const mz = 1.48 + Math.floor(i / 3) * 0.36;
    sb.cyl(0.13, 0.10, 0.20, 9, { pos: [mx, 0.12, mz], color: '#b4623c', outline: 0.007 });
    sb.sphere(0.13, 8, 6, { pos: [mx, 0.34, mz], scale: [1, 0.82, 1], color: '#467438', outline: 0.006 });
    sb.sphere(0.11, 9, 7, { pos: [mx, 0.48, mz], scale: [1.1, 0.72, 1.1], color: mumCols[i], sss: 0.65, outline: 0.006 });
  }
  // Large glazed ceramic Goldfish Vat (`大陶缸`)!
  const vx = -4.25, vz = 2.02;
  sb.lathe([[0.28, 0], [0.42, 0.22], [0.44, 0.46], [0.40, 0.56]], 14, {
    pos: [vx, 0.02, vz], color: '#395a6e', spec: 0.65, outline: 0.012,
  });
  sb.cyl(0.38, 0.38, 0.04, 14, { pos: [vx, 0.52, vz], color: '#4da3c9', spec: 0.88, outline: 0.0 });
  dynamicActors.goldfishVat = { pos: [vx, 0.54, vz], r: 0.24 };

  // -------------------------------------------------------------------------
  // 3. Stream Water Ribbon, Shishi-odoshi, Tsukubai, Red Arched Bridge & Plank Bridge
  // -------------------------------------------------------------------------
  const sPos = [], sNorm = [], sUV = [], sCol = [], sIdx = [];
  const sSegs = 22;
  for (let i = 0; i <= sSegs; i++) {
    const t = i / sSegs;
    const z = -2.25 + t * 6.45;
    const sx = getStreamX(z);
    const hw = 0.48 + t * 0.14;
    const wy = -0.14;
    sPos.push(sx - hw, wy, z, sx + hw, wy, z);
    sNorm.push(0, 1, 0, 0, 1, 0);
    sUV.push(0, t * 4, 1, t * 4);
    sCol.push(0.28, 0.72, 0.90, 0.28, 0.72, 0.90);
  }
  for (let i = 0; i < sSegs; i++) {
    const k = i * 2;
    sIdx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  }
  waterMeshes.push({ mesh: { pos: sPos, norm: sNorm, uv: sUV, col: sCol, idx: sIdx }, alpha: 0.72, mode: 0, wave: true });

  // Animated Shishi-odoshi (`竹筒水器`) right beside the brook!
  const shX = getStreamX(-1.1) + 0.56, shZ = -1.1;
  sb.cyl(0.036, 0.04, 0.56, 7, { pos: [shX - 0.18, 0.22, shZ], color: '#7ea056', outline: 0.006 });
  sb.cyl(0.036, 0.04, 0.56, 7, { pos: [shX + 0.18, 0.22, shZ], color: '#7ea056', outline: 0.006 });
  sb.rock(0.18, 0.11, 0.16, 811, 4, 6, { pos: [shX, 0.02, shZ + 0.34], color: '#78746c', outline: 0.008 });
  dynamicActors.shishiOdoshi = { pivot: [shX, 0.36, shZ] };

  // Stone Tsukubai basin beside brook
  sb.cyl(0.32, 0.28, 0.36, 10, { pos: [getStreamX(0.35) - 0.78, 0.14, 0.35], color: '#8a867e', outline: 0.01 });
  sb.cyl(0.24, 0.24, 0.04, 10, { pos: [getStreamX(0.35) - 0.78, 0.31, 0.35], color: '#4c9ec4', spec: 0.85, outline: 0.0 });
  sb.cyl(0.012, 0.012, 0.56, 5, { pos: [getStreamX(0.35) - 0.78, 0.34, 0.35], rot: [0, 0.4, Math.PI * 0.5], color: '#c4a464', outline: 0.0 });

  // Vermilion Arched Bridge (`小拱桥`) connecting courtyard path across brook to sandou!
  const abX = getStreamX(2.85), abZ = 2.85;
  sb.push(makeArchDeck(2.35, 1.02, 0.52, 0.12, 16), { pos: [abX, 0.08, abZ], rot: [0, -0.1, 0], tex: 'wood', color: '#a8784e', outline: 0.012 });
  // Curved vermilion railings & brass giboshi caps
  [-0.48, 0.48].forEach((oz) => {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const x = abX + (t - 0.5) * 2.28;
      const y = 0.08 + Math.sin(t * Math.PI) * 0.52 + 0.44;
      pts.push([x, y, abZ + oz]);
    }
    sb.tube(pts, 0.042, 7, false, { color: '#cc3d2d', outline: 0.009 });
    [0, 0.5, 1].forEach((t) => {
      const px = abX + (t - 0.5) * 2.28;
      const py = 0.08 + Math.sin(t * Math.PI) * 0.52;
      sb.box(0.08, 0.48, 0.08, { pos: [px, py + 0.24, abZ + oz], color: '#cc3d2d', outline: 0.008 });
      sb.sphere(0.065, 8, 6, { pos: [px, py + 0.52, abZ + oz], color: '#dfb458', spec: 0.85, outline: 0.006 });
    });
  });

  // Low zig-zag wooden plank bridge (`八つ橋`) crossing downstream near pond bank!
  const zbX = getStreamX(3.85), zbZ = 3.85;
  sb.box(1.18, 0.07, 0.36, { pos: [zbX - 0.12, 0.06, zbZ - 0.08], rot: [0, 0.28, 0], tex: 'wood', color: '#b48758', outline: 0.009 });
  sb.box(1.12, 0.07, 0.36, { pos: [zbX + 0.36, 0.06, zbZ + 0.18], rot: [0, -0.35, 0], tex: 'wood', color: '#a87a4d', outline: 0.009 });

  // -------------------------------------------------------------------------
  // 4. Red-Felt Bench & Large Vermilion Wagasa Umbrella (`红毡长凳与大伞`) + Roasted Leaf Pile!
  // -------------------------------------------------------------------------
  const bnx = -0.35, bnz = -1.48;
  sb.box(1.56, 0.08, 0.56, { pos: [bnx, 0.44, bnz], color: '#5c3d28', outline: 0.01 });
  sb.box(1.52, 0.06, 0.58, { pos: [bnx, 0.48, bnz], color: '#cc3528', outline: 0.009 }); // rich red felt cloth!
  [-0.64, 0.64].forEach((ox) => {
    sb.box(0.09, 0.42, 0.48, { pos: [bnx + ox, 0.21, bnz], color: '#4c3222', outline: 0.009 });
  });
  // Plate of dango skewers & 2 teacups on bench
  sb.cyl(0.14, 0.12, 0.025, 10, { pos: [bnx - 0.25, 0.53, bnz], color: '#f4efe2', outline: 0.005 });
  ['#f28aa0', '#f6f2e8', '#7fa858'].forEach((dc, i) => {
    sb.sphere(0.045, 7, 6, { pos: [bnx - 0.32 + i * 0.07, 0.57, bnz], color: dc, outline: 0.004 });
  });
  sb.cyl(0.045, 0.036, 0.08, 8, { pos: [bnx + 0.22, 0.55, bnz + 0.04], color: '#e6dcc6', outline: 0.004 });
  sb.cyl(0.045, 0.036, 0.08, 8, { pos: [bnx + 0.38, 0.55, bnz - 0.06], color: '#d8e0da', outline: 0.004 });

  // Large iconic Vermilion Wagasa Oil-Paper Umbrella (`大伞`) tilted overhead!
  sb.cyl(0.045, 0.052, 2.55, 8, { pos: [bnx + 0.85, 1.25, bnz - 0.25], rot: [0.08, 0, -0.14], color: '#4c3120', outline: 0.01 });
  sb.cone(1.38, 0.46, 16, { pos: [bnx + 0.66, 2.38, bnz - 0.14], rot: [0.08, 0, -0.14], color: '#d13d2e', spec: 0.28, outline: 0.014 });
  sb.cyl(0.14, 0.14, 0.08, 10, { pos: [bnx + 0.63, 2.61, bnz - 0.12], rot: [0.08, 0, -0.14], color: '#3b2820', outline: 0.008 });

  // Raked pile of autumn leaves roasting sweet potatoes + leaning bamboo broom + cel-smoke!
  const lpx = -1.65, lpz = -0.65;
  sb.sphere(0.46, 10, 7, { pos: [lpx, 0.08, lpz], scale: [1.3, 0.52, 1.2], color: '#d8762c', outline: 0.011 });
  sb.sphere(0.28, 8, 6, { pos: [lpx + 0.18, 0.22, lpz - 0.08], scale: [1.2, 0.55, 1.1], color: '#e6a834', outline: 0.008 });
  // Roasting purple sweet potatoes peeking out
  sb.sphere(0.08, 7, 5, { pos: [lpx + 0.08, 0.14, lpz + 0.22], scale: [1.8, 0.85, 0.9], color: '#7a3c56', outline: 0.006 });
  // Bamboo broom leaning beside stone wall
  sb.cyl(0.018, 0.02, 1.52, 6, { pos: [lpx - 0.65, 0.72, lpz - 0.42], rot: [0.22, 0.2, -0.2], color: '#a88a50', outline: 0.007 });
  sb.cone(0.22, 0.44, 8, { pos: [lpx - 0.52, 0.18, lpz - 0.28], rot: [0.22, 0.2, -0.2], color: '#c49d56', outline: 0.008 });
  dynamicActors.smokeSource = [lpx, 0.34, lpz];

  // -------------------------------------------------------------------------
  // 5. Pinwheel Rack (`风车架`) & Row of Jizo Stone Statues (`地蔵`)
  // -------------------------------------------------------------------------
  const pwx = 3.55, pwz = 4.35;
  sb.box(0.08, 1.18, 0.08, { pos: [pwx - 0.58, 0.58, pwz], color: '#6b4a30', outline: 0.008 });
  sb.box(0.08, 1.18, 0.08, { pos: [pwx + 0.58, 0.58, pwz], color: '#6b4a30', outline: 0.008 });
  sb.box(1.36, 0.08, 0.12, { pos: [pwx, 0.78, pwz], color: '#7d5636', outline: 0.008 });
  sb.box(1.36, 0.08, 0.12, { pos: [pwx, 1.08, pwz], color: '#7d5636', outline: 0.008 });
  dynamicActors.pinwheels = [];
  const pwColors = ['#d83c2c', '#f0822a', '#f2c63e', '#f8f5ec'];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      dynamicActors.pinwheels.push({
        pos: [pwx - 0.42 + col * 0.28, 1.08 - row * 0.30, pwz + 0.12],
        color: pwColors[(col + row) % 4],
        phase: col * 0.35 + row * 0.15,
        index: col + row * 4,
      });
    }
  }
  // Row of 3 tiny Jizo stone statues wearing red knitted hats & bibs!
  for (let i = 0; i < 3; i++) {
    const jx = 4.25 + i * 0.38, jz = 5.15 - i * 0.08;
    const s = 0.85 + (i === 1 ? 0.18 : 0);
    sb.cyl(0.11 * s, 0.14 * s, 0.32 * s, 8, { pos: [jx, 0.16 * s, jz], color: '#9c978e', outline: 0.009 });
    sb.box(0.18 * s, 0.14 * s, 0.18 * s, { pos: [jx, 0.24 * s, jz + 0.04 * s], color: '#d43c2c', outline: 0.005 }); // red bib
    sb.sphere(0.11 * s, 9, 7, { pos: [jx, 0.40 * s, jz], color: '#aba59a', outline: 0.009 });
    sb.cone(0.13 * s, 0.16 * s, 8, { pos: [jx, 0.52 * s, jz], color: '#cc3b2b', outline: 0.007 }); // red knitted hat
  }
  // tiny orange offering by Jizo
  sb.sphere(0.048, 7, 5, { pos: [4.62, 0.06, 5.25], color: '#ee8829', outline: 0.0 });

  // -------------------------------------------------------------------------
  // 6. Trees & Flora Framing (Maples, Leaning Pine, Bamboo, Cedars, Persimmon, Spider Lilies)
  // -------------------------------------------------------------------------
  // Helper: Sculpted Japanese Maple (`紅葉`) with crimson/scarlet/amber canopy!
  const addMaple = (mx, my, mz, scale, palette) => {
    const trunkPts = [
      [mx, my - 0.05, mz],
      [mx + 0.08 * scale, my + 0.9 * scale, mz - 0.06 * scale],
      [mx - 0.1 * scale, my + 1.9 * scale, mz + 0.08 * scale],
      [mx + 0.04 * scale, my + 2.55 * scale, mz - 0.04 * scale],
    ];
    sb.tube(trunkPts, (t) => 0.18 * scale * (1 - t * 0.62), 7, false, { color: '#5b4032', outline: 0.011 });
    for (let i = 0; i < 20; i++) {
      const a = rng() * TAU;
      const r = (0.45 + rng() * 0.95) * scale;
      const cy = my + (2.0 + rng() * 1.35) * scale;
      foliage.maple.push({
        pos: [mx + Math.cos(a) * r, cy, mz + Math.sin(a) * r],
        scale: (0.78 + rng() * 0.36) * scale,
        rot: rng() * TAU,
        col: palette[i % palette.length],
      });
    }
  };
  const mapleRed = [hexToRgb('#cf3828'), hexToRgb('#e05a2b'), hexToRgb('#b62c28'), hexToRgb('#f08232')];
  const mapleOrange = [hexToRgb('#e86828'), hexToRgb('#f29c34'), hexToRgb('#d4482a')];
  // Outer corners & scenic framing (never hiding torii, gate, or pond!)
  addMaple(-7.9, 0.0, 4.0, 1.05, mapleRed);
  addMaple(7.9, 0.0, 3.8, 0.95, mapleOrange);
  addMaple(3.8, TERRACE_Y, -3.4, 0.78, mapleRed);
  addMaple(-2.2, 0.0, -7.8, 1.1, mapleOrange);
  addMaple(7.8, 0.0, 7.6, 0.72, mapleRed);

  // Gnarled Black Pine (`黒松`) leaning dramatically over the Fruit Tart Pond!
  const pinePts = [
    [-3.1, -0.05, 3.65],
    [-2.75, 0.85, 4.15],
    [-2.15, 1.72, 4.75],
    [-1.45, 2.28, 5.15],
    [-0.95, 2.52, 5.38],
  ];
  sb.tube(pinePts, (t) => 0.22 * (1 - t * 0.65), 8, false, { color: '#4d3a30', outline: 0.012 });
  [[ -1.0, 2.68, 5.45, 0.85], [-1.75, 2.18, 4.88, 0.76], [-2.55, 1.48, 4.25, 0.65]].forEach(([px, py, pz, s]) => {
    for (let k = 0; k < 5; k++) {
      foliage.needles.push({
        pos: [px + (rng() - 0.5) * 0.65, py + (rng() - 0.5) * 0.22, pz + (rng() - 0.5) * 0.65],
        scale: s * (0.78 + rng() * 0.25),
        rot: rng() * TAU,
        col: k % 2 ? hexToRgb('#2d5e3a') : hexToRgb('#3d7444'),
      });
    }
  });

  // Persimmon Tree (`柿子树`) behind/right of studio with bare twisting twigs hung with bright orange persimmons!
  const pmX = -2.2, pmZ = -6.0;
  sb.tube([[pmX, -0.05, pmZ], [pmX + 0.15, 1.4, pmZ + 0.1], [pmX - 0.1, 2.8, pmZ - 0.1], [pmX + 0.25, 3.85, pmZ + 0.18]], (t) => 0.18 * (1 - t * 0.68), 7, false, { color: '#584134', outline: 0.01 });
  for (let i = 0; i < 12; i++) {
    const a = rng() * TAU;
    const rr = 0.35 + rng() * 0.75;
    const py = 2.85 + rng() * 1.15;
    sb.sphere(0.11, 8, 6, { pos: [pmX + Math.cos(a) * rr, py, pmZ + Math.sin(a) * rr], scale: [1.1, 0.85, 1.1], color: '#ef7624', sss: 0.6, outline: 0.006 });
  }

  // Bamboo Grove (`竹林`) single back row behind studio!
  for (let i = 0; i < 12; i++) {
    const bx2 = -8.4 + i * 0.52 + (rng() - 0.5) * 0.18;
    const bz2 = -8.15 - (rng() * 0.55);
    const bh = 4.2 + rng() * 2.1;
    sb.cyl(0.06, 0.08, bh, 7, { pos: [bx2, bh * 0.5, bz2], rot: [(rng() - 0.5) * 0.08, 0, (rng() - 0.5) * 0.08], color: i % 2 ? '#618244' : '#73944c', outline: 0.007 });
    foliage.needles.push({ pos: [bx2, bh - 0.2, bz2], scale: 0.88, rot: rng() * TAU, col: hexToRgb('#5f8a42') });
    foliage.needles.push({ pos: [bx2 + 0.18, bh - 0.9, bz2], scale: 0.72, rot: rng() * TAU, col: hexToRgb('#739c4c') });
  }

  // Cedar Trees (`杉林`) single back row behind shrine (shorter than sacred ginkgo crown!)
  for (let i = 0; i < 8; i++) {
    const cx2 = -0.8 + i * 1.32 + (rng() - 0.5) * 0.2;
    const cz2 = -8.45 + (rng() - 0.5) * 0.35;
    const h = 3.8 + rng() * 1.4;
    sb.cyl(0.11, 0.20, h * 0.75, 7, { pos: [cx2, TERRACE_Y + h * 0.36, cz2], color: '#583d30', outline: 0.009 });
    for (let layer = 0; layer < 4; layer++) {
      const ly = TERRACE_Y + h * (0.38 + layer * 0.19);
      const r = (1.02 - layer * 0.18) * (0.92 + rng() * 0.16);
      sb.cone(r, 1.35, 8, { pos: [cx2, ly, cz2], rot: [0, layer * 0.4 + i, 0], color: layer % 2 ? '#2c4f3a' : '#355c42', outline: 0.008 });
      // organic wispy foliage puffs softening geometric cone silhouette
      for (let k = 0; k < 2; k++) {
        const a = rng() * TAU;
        foliage.needles.push({
          pos: [cx2 + Math.cos(a) * r * 0.52, ly - 0.25, cz2 + Math.sin(a) * r * 0.52],
          scale: 0.65 - layer * 0.08,
          rot: rng() * TAU,
          col: layer % 2 ? hexToRgb('#2d563c') : hexToRgb('#3d6a45'),
        });
      }
    }
  }

  // Crimson Spider Lilies (`彼岸花`) flanking stone steps & stream banks!
  const lilySpots = [
    [4.15, 0.0, 2.05], [4.08, 0.0, 1.55], [7.25, 0.0, 2.05], [7.32, 0.0, 1.35],
    [2.15, 0.0, 0.85], [1.12, 0.0, 1.15], [2.45, 0.0, 2.1],
  ];
  for (const [lx, ly, lz] of lilySpots) {
    for (let k = 0; k < 4; k++) {
      const ox = (rng() - 0.5) * 0.42;
      const oz = (rng() - 0.5) * 0.42;
      sb.cyl(0.012, 0.015, 0.38, 4, { pos: [lx + ox, ly + 0.19, lz + oz], color: '#4c7838', outline: 0.0 });
      sb.sphere(0.09, 7, 5, { pos: [lx + ox, ly + 0.40, lz + oz], scale: [1.3, 0.6, 1.3], color: '#e62d32', sss: 0.8, outline: 0.005 });
    }
  }
  // Camellia (pink flowers) & Nandina (red berries) beside bamboo fence
  foliage.needles.push({ pos: [-8.0, 0.85, 7.65], scale: 0.72, rot: 0.3, col: hexToRgb('#3d6a3d') });
  sb.sphere(0.075, 7, 6, { pos: [-7.85, 1.05, 7.82], color: '#ea7e9c', outline: 0.0 });
  sb.sphere(0.075, 7, 6, { pos: [-8.18, 0.96, 7.76], color: '#f094ae', outline: 0.0 });
  foliage.needles.push({ pos: [-3.95, 0.78, 7.55], scale: 0.65, rot: 1.1, col: hexToRgb('#4f7b3e') });
  sb.sphere(0.055, 6, 5, { pos: [-3.95, 0.98, 7.62], color: '#d43828', outline: 0.0 });

  // Living birds: sparrows perched on torii, lantern & chozuya + soaring autumn crow!
  dynamicActors.sparrows = [
    { perch: [5.0, 3.65, 6.7], alt: [4.15, 1.48, 2.55] },
    { perch: [6.4, 3.65, 6.7], alt: [2.05, TERRACE_Y + 0.68, -3.55] },
    { perch: [2.55, TERRACE_Y + 0.68, -3.95], alt: [7.25, 1.48, 2.55] },
  ];
}
