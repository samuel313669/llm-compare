import { TAU, mulberry32, hexToRgb } from '../math.js';
import {
  makeCurvedRoofSlope,
  makeRoundWindowWall,
  makeTorus,
  makeSphere,
  makeCylinder,
  makeStarPrism,
} from '../geometry.js';
import { STUDIO_Y, GLOBE_POS } from './diorama.js';

/** Build Hero #1: Cutaway Japanese Stargazing Studio, Interior Furnishings, and Engawa Flower Stall. */
export function buildStudio(sb, waterMeshes, dynamicActors, lanternPositions, foliage) {
  const rng = mulberry32(501);
  const Y = STUDIO_Y;

  // Bounds of main house room
  const x0 = -8.1, x1 = -2.85;
  const z0 = -6.95, z1 = -1.05;
  const cx = (x0 + x1) * 0.5;
  const cz = (z0 + z1) * 0.5;
  const roomW = x1 - x0; // 5.25
  const roomD = z1 - z0; // 5.90
  const wallH = 2.65;

  // -------------------------------------------------------------------------
  // 1. Raised Timber Platform, Stone Footings (`礎石`), Under-floor Crawlspace Props
  // -------------------------------------------------------------------------
  const platX0 = -8.25, platX1 = -1.75;
  const platZ0 = -7.15, platZ1 = 0.72;
  const platW = platX1 - platX0;
  const platD = platZ1 - platZ0;
  const platCX = (platX0 + platX1) * 0.5;
  const platCZ = (platZ0 + platZ1) * 0.5;

  // Main deck slab & dark perimeter beam
  sb.box(platW, 0.16, platD, { pos: [platCX, Y - 0.08, platCZ], tex: 'wood', color: '#8a6242', outline: 0.015 });
  sb.box(platW + 0.12, 0.12, 0.16, { pos: [platCX, Y - 0.14, platZ1], color: '#593d28', outline: 0.014 });
  sb.box(0.16, 0.12, platD + 0.12, { pos: [platX1, Y - 0.14, platCZ], color: '#593d28', outline: 0.014 });

  // Support posts resting on round stone footings (`礎石`)
  const postXs = [-8.0, -6.4, -4.8, -3.2, -1.95];
  const postZs = [-6.8, -4.5, -2.2, 0.52];
  for (const px of postXs) {
    for (const pz of postZs) {
      const isEdge = px === -8.0 || px === -1.95 || pz === -6.8 || pz === 0.52;
      if (!isEdge) continue;
      sb.cyl(0.08, 0.08, Y - 0.22, 8, { pos: [px, (Y - 0.22) * 0.5 + 0.1, pz], color: '#553a26', outline: 0.01 });
      sb.rock(0.19, 0.11, 0.19, Math.abs(px * 13 + pz * 7), 4, 7, { pos: [px, 0.07, pz], color: '#979188', outline: 0.01 });
    }
  }
  // Under-floor crawlspace treasures: clay jars, wooden crates, old terracotta pots!
  sb.lathe([[0.12, 0], [0.22, 0.18], [0.2, 0.36], [0.11, 0.44], [0.14, 0.48]], 10, {
    pos: [-6.9, 0.02, 0.18], color: '#a86744', outline: 0.008,
  });
  sb.box(0.56, 0.36, 0.42, { pos: [-5.5, 0.20, 0.15], rot: [0, 0.15, 0], tex: 'wood', color: '#9e744e', outline: 0.009 });
  sb.cyl(0.14, 0.1, 0.24, 9, { pos: [-3.6, 0.14, 0.18], color: '#bf6840', outline: 0.008 });
  sb.cyl(0.11, 0.08, 0.18, 9, { pos: [-3.25, 0.11, 0.22], color: '#b45c38', outline: 0.008 });
  sb.box(0.45, 0.28, 0.38, { pos: [-2.35, 0.16, -3.1], rot: [0, -0.2, 0], tex: 'wood', color: '#8f6745', outline: 0.009 });

  // -------------------------------------------------------------------------
  // 2. Glossy L-Shaped Engawa Veranda (`檐廊`) & Front Wooden Steps + Slippers!
  // -------------------------------------------------------------------------
  // Front veranda strip
  sb.box(platW - 0.1, 0.06, 1.72, { pos: [platCX, Y + 0.02, -0.18], tex: 'engawa', uvScale: [3, 1], color: '#e6c08f', spec: 0.45, outline: 0.008 });
  // Right veranda strip
  sb.box(1.12, 0.06, roomD + 0.15, { pos: [-2.3, Y + 0.02, cz], tex: 'engawa', uvScale: [1, 3], color: '#e6c08f', spec: 0.45, outline: 0.008 });

  // Front wooden stairs (aligned with stepping stone `沓脱石` at x = -4.4)
  for (let i = 0; i < 3; i++) {
    const sy = Y - 0.18 - i * 0.22;
    const sz = 0.72 + i * 0.26;
    sb.box(1.18, 0.08, 0.28, { pos: [-4.4, sy, sz], tex: 'engawa', color: '#cf9e68', spec: 0.3, outline: 0.01 });
  }
  sb.box(0.08, 0.65, 0.85, { pos: [-5.0, 0.42, 0.92], color: '#5b3f29', outline: 0.01 });
  sb.box(0.08, 0.65, 0.85, { pos: [-3.8, 0.42, 0.92], color: '#5b3f29', outline: 0.01 });

  // Pair of neatly placed indoor slippers on the stepping stone (`沓脱石`)!
  [-4.54, -4.26].forEach((sx, i) => {
    sb.box(0.11, 0.04, 0.24, { pos: [sx, 0.16, 1.05], rot: [0, i === 0 ? 0.08 : -0.05, 0], color: '#8f5f42', outline: 0.006 });
    sb.box(0.10, 0.04, 0.09, { pos: [sx, 0.19, 1.00], rot: [0, i === 0 ? 0.08 : -0.05, 0], color: '#cf4c38', outline: 0.005 });
  });

  // Brass telescope on tripod on right-front corner of engawa!
  const telX = -2.28, telZ = 0.12;
  const telTopY = Y + 1.05;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.3;
    sb.tube([[telX, telTopY - 0.15, telZ], [telX + Math.cos(a) * 0.34, Y + 0.05, telZ + Math.sin(a) * 0.34]], 0.024, 6, false, { color: '#4c3424', outline: 0.007 });
  }
  sb.cyl(0.055, 0.042, 0.88, 12, {
    pos: [telX + 0.08, telTopY + 0.12, telZ + 0.08],
    rot: [-0.95, 0.45, 0.2],
    color: '#d9b15c',
    spec: 0.88,
    outline: 0.01,
  });
  sb.cyl(0.068, 0.062, 0.14, 12, {
    pos: [telX + 0.28, telTopY + 0.36, telZ + 0.24],
    rot: [-0.95, 0.45, 0.2],
    color: '#a87e34',
    spec: 0.85,
    outline: 0.01,
  });

  // Half-rolled bamboo blind (`すだれ`) at front-left veranda edge + leaning oil-paper umbrella + chestnut basket!
  sb.cyl(0.045, 0.045, 1.32, 10, { pos: [-7.1, Y + 2.38, 0.56], rot: [0, 0, Math.PI * 0.5], color: '#c4a464', outline: 0.008 });
  sb.box(1.3, 0.52, 0.02, { pos: [-7.1, Y + 2.12, 0.56], color: '#b89758', outline: 0.005 });
  // leaning oil-paper umbrella (`和傘`)
  sb.cyl(0.018, 0.018, 1.15, 6, { pos: [-7.95, Y + 0.56, 0.25], rot: [0.22, 0.2, 0.35], color: '#583824', outline: 0.006 });
  sb.cone(0.18, 0.65, 10, { pos: [-7.84, Y + 0.62, 0.32], rot: [0.22, 0.2, 0.35], color: '#c84232', outline: 0.008 });
  // Bamboo basket filled with chestnuts & pine cones
  sb.cyl(0.24, 0.17, 0.2, 12, { pos: [-2.35, Y + 0.14, -1.05], color: '#c29958', outline: 0.008 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    sb.sphere(0.055, 7, 6, { pos: [-2.35 + Math.cos(a) * 0.1, Y + 0.24, -1.05 + Math.sin(a) * 0.1], color: i % 2 ? '#6d3e24' : '#854e2c', outline: 0.005 });
  }

  // -------------------------------------------------------------------------
  // 3. Tatami Interior Floor & Cutaway Walls
  // -------------------------------------------------------------------------
  sb.box(roomW, 0.07, roomD, {
    pos: [cx, Y + 0.04, cz],
    tex: 'tatami',
    uvScale: [2.5, 2.5],
    color: '#efe7cc',
    outline: 0.0,
    spec: 0.04,
  });

  // Main corner structural timber posts
  const wallPosts = [
    [x0, z0], [x1, z0], [x1, z1], [x0, z1],
    [-6.15, z1], [-4.35, z1], // open shoji sliding door frame
    [x1, -4.95], [x1, -2.75], // flanking iconic round window
    [-6.25, z0], [-4.25, z0], // tokonoma alcove frame
  ];
  for (const [px, pz] of wallPosts) {
    sb.box(0.14, wallH, 0.14, { pos: [px, Y + wallH * 0.5, pz], color: '#4c3424', outline: 0.012 });
  }
  // Low cutaway left sill framing left side cleanly while keeping room wide open!
  sb.box(0.16, 0.28, roomD, { pos: [x0, Y + 0.18, cz], color: '#583b28', outline: 0.012 });

  // Rear wall (plaster + recessed tokonoma alcove with calligraphy scroll & ikebana!)
  sb.box(1.85, wallH, 0.14, { pos: [-7.18, Y + wallH * 0.5, z0], tex: 'plaster', color: '#f2eadc', outline: 0.01 });
  sb.box(1.42, wallH, 0.14, { pos: [-3.55, Y + wallH * 0.5, z0], tex: 'plaster', color: '#f2eadc', outline: 0.01 });
  sb.box(2.05, wallH, 0.14, { pos: [-5.25, Y + wallH * 0.5, z0 - 0.32], tex: 'plaster', color: '#e9dfd0', outline: 0.01 });
  sb.box(2.0, 0.14, 0.42, { pos: [-5.25, Y + 0.15, z0 - 0.14], color: '#593c28', outline: 0.01 });
  // Tokonoma hanging scroll (`観星秋庭`)
  sb.box(0.76, 1.48, 0.03, { pos: [-5.25, Y + 1.48, z0 - 0.22], tex: 'scroll', color: '#ffffff', outline: 0.008 });
  sb.cyl(0.025, 0.025, 0.88, 8, { pos: [-5.25, Y + 0.72, z0 - 0.20], rot: [0, 0, Math.PI * 0.5], color: '#513524', outline: 0.006 });
  // Tokonoma ikebana vase + autumn crimson maple twig
  sb.lathe([[0.08, 0], [0.13, 0.16], [0.06, 0.32], [0.08, 0.38]], 10, { pos: [-4.68, Y + 0.22, z0 - 0.12], color: '#3b4e5a', spec: 0.55, outline: 0.008 });
  sb.tube([[-4.68, Y + 0.52, z0 - 0.12], [-4.56, Y + 0.92, z0 - 0.05], [-4.76, Y + 1.16, z0 + 0.04]], 0.016, 5, false, { color: '#583b28', outline: 0.004 });
  foliage.maple.push({ pos: [-4.72, Y + 1.10, z0 + 0.04], scale: 0.34, rot: 0.8, col: hexToRgb('#d4442b') });

  // Right wall (`x = x1`) with RAZOR-CLEAN CIRCULAR WINDOW (`丸窓`) framing the sacred ginkgo!
  sb.box(0.14, wallH, 2.02, { pos: [x1, Y + wallH * 0.5, -5.96], tex: 'plaster', color: '#f3ebdd', outline: 0.01 });
  sb.box(0.14, wallH, 1.82, { pos: [x1, Y + wallH * 0.5, -1.94], tex: 'plaster', color: '#f3ebdd', outline: 0.01 });
  sb.push(makeRoundWindowWall(0.14, wallH * 0.5, 1.12, 0.80, 36), {
    pos: [x1, Y + wallH * 0.5, -3.88],
    tex: 'plaster',
    color: '#f3ebdd',
    outline: 0.008,
  });
  // Circular dark wood trim frame (`丸窓`) seated cleanly on opening rim
  sb.torus(0.81, 0.068, 32, 8, { pos: [x1, Y + wallH * 0.5, -3.88], rot: [0, 0, Math.PI * 0.5], color: '#563926', outline: 0.01 });

  // Front Facade (`z = z1`): Lattice glass shoji doors (`格子戸`), MIDDLE WIDE OPEN facing pond & torii!
  // Fine transom (`欄間`) running above doors
  sb.box(roomW, 0.10, 0.16, { pos: [cx, Y + 1.98, z1], color: '#4c3424', outline: 0.01 });
  sb.box(roomW, 0.12, 0.16, { pos: [cx, Y + wallH, z1], color: '#4c3424', outline: 0.01 });
  for (let i = 0; i < 24; i++) {
    const lx = x0 + 0.22 + i * 0.21;
    sb.box(0.03, 0.55, 0.04, { pos: [lx, Y + 2.30, z1], color: '#78563c', outline: 0.0 });
  }
  const addShojiPanel = (px, width, slidOffset = 0) => {
    const hx = px + slidOffset;
    sb.box(width, 0.42, 0.06, { pos: [hx, Y + 0.25, z1], color: '#6b4a32', outline: 0.008 });
    sb.box(width, 0.06, 0.06, { pos: [hx, Y + 1.90, z1], color: '#583b28', outline: 0.008 });
    sb.box(0.06, 1.90, 0.06, { pos: [hx - width * 0.5, Y + 0.98, z1], color: '#583b28', outline: 0.008 });
    sb.box(0.06, 1.90, 0.06, { pos: [hx + width * 0.5, Y + 0.98, z1], color: '#583b28', outline: 0.008 });
    for (let k = 1; k <= 3; k++) {
      sb.box(width, 0.025, 0.035, { pos: [hx, Y + 0.48 + k * 0.36, z1], color: '#6f4f36', outline: 0.0 });
    }
    for (let k = 1; k <= 2; k++) {
      sb.box(0.025, 1.48, 0.035, { pos: [hx - width * 0.5 + (width * k) / 3, Y + 1.18, z1], color: '#6f4f36', outline: 0.0 });
    }
    waterMeshes.push({
      mesh: {
        pos: [
          hx - width * 0.48, Y + 1.88, z1,
          hx + width * 0.48, Y + 1.88, z1,
          hx + width * 0.48, Y + 0.46, z1,
          hx - width * 0.48, Y + 0.46, z1,
        ],
        norm: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
        uv: [0, 0, 1, 0, 1, 1, 0, 1],
        col: [0.85, 0.92, 0.98, 0.85, 0.92, 0.98, 0.92, 0.88, 0.82, 0.92, 0.88, 0.82],
        idx: [0, 3, 1, 1, 3, 2],
      },
      alpha: 0.34,
      mode: 1,
      wave: false,
    });
  };
  addShojiPanel(-7.12, 1.82);
  addShojiPanel(-3.60, 1.42);

  // -------------------------------------------------------------------------
  // 4. Cutaway Kawara Roof, Exposed Trusses, Circular Skylight, Rain Chain & Hanging Persimmons
  // -------------------------------------------------------------------------
  const roofPeakY = Y + wallH + 1.45;
  const eaveY = Y + wallH - 0.14;
  sb.push(makeCurvedRoofSlope(roomW + 2.0, -4.3, -7.55, roofPeakY, eaveY, 0.28, 0.13, 14, 8), {
    pos: [cx + 0.35, 0, 0],
    tex: 'roof',
    color: '#6b7588',
    spec: 0.32,
    outline: 0.015,
  });
  const skyHole = (lx, lz) => {
    const wx = lx + (cx + 0.35);
    return Math.hypot(wx - GLOBE_POS[0], lz - GLOBE_POS[2]) < 0.68;
  };
  sb.push(makeCurvedRoofSlope(roomW + 2.0, -4.3, -2.55, roofPeakY, eaveY + 0.58, 0.16, 0.13, 32, 16, skyHole), {
    pos: [cx + 0.35, 0, 0],
    tex: 'roof',
    color: '#687386',
    spec: 0.32,
    outline: 0.015,
  });
  // Circular brass & wood skylight ring framing hole cleanly
  sb.torus(0.70, 0.085, 28, 10, {
    pos: [GLOBE_POS[0], roofPeakY - 0.15, GLOBE_POS[2] + 0.06],
    rot: [0.36, 0, 0],
    color: '#5a402c',
    outline: 0.01,
  });
  sb.torus(0.64, 0.032, 28, 8, {
    pos: [GLOBE_POS[0], roofPeakY - 0.12, GLOBE_POS[2] + 0.06],
    rot: [0.36, 0, 0],
    color: '#d4ab52',
    spec: 0.85,
    outline: 0.005,
  });
  // Heavy kawara ridge beam & round eave end tiles (`瓦当`)
  sb.box(roomW + 2.25, 0.26, 0.28, { pos: [cx + 0.35, roofPeakY + 0.08, -4.3], color: '#39404d', spec: 0.38, outline: 0.016 });
  for (let i = 0; i < 11; i++) {
    const tx = (cx - 2.75) + i * 0.62;
    sb.cyl(0.08, 0.08, 0.1, 8, { pos: [tx, eaveY + 0.56, -2.52], rot: [Math.PI * 0.5, 0, 0], color: '#5b6476', outline: 0.008 });
  }
  // Exposed dark timber trusses & rafters over open cutaway front zone!
  for (let i = 0; i < 5; i++) {
    const rx = x0 + 0.3 + i * 1.2;
    sb.box(0.11, 0.14, roomD + 0.2, { pos: [rx, Y + wallH + 0.04, cz], color: '#4d3525', outline: 0.01 });
  }
  sb.box(roomW + 1.2, 0.14, 0.14, { pos: [cx + 0.1, Y + wallH + 0.04, -2.3], color: '#493122', outline: 0.01 });
  // Lower front eave overhang lip shielding flower stall
  sb.box(platW + 0.4, 0.10, 0.95, { pos: [platCX, Y + wallH - 0.15, 0.42], rot: [0.18, 0, 0], tex: 'roof', color: '#5c6678', outline: 0.012 });

  // Scattered autumn leaves sitting on roof tiles
  for (let i = 0; i < 14; i++) {
    const rx = cx - 2.6 + rng() * 5.8;
    const rz = -7.0 + rng() * 4.2;
    sb.box(0.18, 0.02, 0.18, { pos: [rx, roofPeakY - Math.abs(rz + 4.3) * 0.42 + 0.08, rz], rot: [0.3, rng() * TAU, 0.1], color: i % 2 ? '#d9532f' : '#e6a834', outline: 0.0 });
  }

  // Rain chain (`雨链`) descending from front-right eave corner into water-filled stone basin!
  const rcX = -1.68, rcZ = 0.72;
  for (let i = 0; i < 9; i++) {
    const cy = Y + wallH - 0.35 - i * 0.26;
    sb.cyl(0.055, 0.032, 0.11, 8, { pos: [rcX, cy, rcZ], color: '#8f6b43', spec: 0.65, outline: 0.006 });
  }
  sb.cyl(0.28, 0.24, 0.28, 12, { pos: [rcX, 0.16, rcZ], color: '#8f8b83', outline: 0.012 });
  sb.cyl(0.22, 0.22, 0.04, 12, { pos: [rcX, 0.29, rcZ], color: '#4c9ec4', spec: 0.85, outline: 0.0 });

  // Dried persimmon strings (`干し柿`) hanging under front eaves!
  dynamicActors.persimmonStrings = [];
  for (let s = 0; s < 3; s++) {
    const px = -6.2 + s * 0.38;
    dynamicActors.persimmonStrings.push({ pos: [px, Y + wallH - 0.28, 0.76], phase: s * 1.1 });
  }
  // Glass wind chime (`風鈴`) hanging at front-right eave!
  dynamicActors.windChime = { pos: [-2.55, Y + wallH - 0.28, 0.78] };

  // -------------------------------------------------------------------------
  // 5. HERO CENTERPIECE: Stargazing Globe & Brass Armillary Sphere (§5.1)
  // -------------------------------------------------------------------------
  const [gx, gy, gz] = GLOBE_POS;
  // Carved octagonal dark wood & brass pedestal
  sb.cyl(0.56, 0.66, 0.24, 8, { pos: [gx, Y + 0.16, gz], color: '#422d20', outline: 0.013 });
  sb.cyl(0.38, 0.50, 0.54, 8, { pos: [gx, Y + 0.52, gz], color: '#513726', outline: 0.013 });
  sb.torus(0.46, 0.045, 20, 8, { pos: [gx, Y + 0.74, gz], color: '#d4ab52', spec: 0.85, outline: 0.008 });
  sb.cyl(0.52, 0.44, 0.12, 16, { pos: [gx, Y + 0.82, gz], color: '#3b281e', outline: 0.011 });
  // Brass cradle arms rising to armillary center
  sb.torus(0.68, 0.036, 24, 8, { pos: [gx, gy, gz], rot: [Math.PI * 0.5, 0, 0], arc: Math.PI, color: '#d4ab52', spec: 0.88, outline: 0.009 });
  // Register animated armillary rings + orbiting star bodies in dynamicActors!
  dynamicActors.globe = { pos: [gx, gy, gz] };

  // Observational instruments beside pedestal: astrolabe, hourglass, brass sextant!
  sb.cyl(0.14, 0.14, 0.03, 14, { pos: [gx + 0.72, Y + 0.09, gz + 0.35], color: '#d9b15c', spec: 0.85, outline: 0.006 });
  // Hourglass
  sb.cyl(0.08, 0.08, 0.025, 10, { pos: [gx - 0.68, Y + 0.09, gz + 0.48], color: '#5e4028', outline: 0.005 });
  sb.cyl(0.08, 0.08, 0.025, 10, { pos: [gx - 0.68, Y + 0.35, gz + 0.48], color: '#5e4028', outline: 0.005 });
  sb.cone(0.06, 0.12, 10, { pos: [gx - 0.68, Y + 0.15, gz + 0.48], color: '#e8c982', outline: 0.004 });
  sb.cone(0.06, 0.12, 10, { pos: [gx - 0.68, Y + 0.29, gz + 0.48], rot: [Math.PI, 0, 0], color: '#c4e4f2', outline: 0.004 });
  // Sextant resting on low stool beside globe
  sb.torus(0.14, 0.018, 12, 6, { pos: [gx + 0.68, Y + 0.16, gz - 0.42], rot: [0.2, 0.8, 0], arc: 1.4, color: '#d8b25a', spec: 0.85, outline: 0.005 });

  // -------------------------------------------------------------------------
  // 6. Painting Corner (§5.2, right beside open front sliding doors!)
  // -------------------------------------------------------------------------
  const ex = -6.75, ez = -2.35;
  // Wooden tripod easel facing slightly toward room / open view
  sb.cyl(0.026, 0.028, 1.55, 6, { pos: [ex - 0.22, Y + 0.72, ez + 0.08], rot: [-0.14, 0.55, -0.1], color: '#7d5636', outline: 0.008 });
  sb.cyl(0.026, 0.028, 1.55, 6, { pos: [ex + 0.22, Y + 0.72, ez - 0.12], rot: [-0.14, 0.55, 0.1], color: '#7d5636', outline: 0.008 });
  sb.cyl(0.026, 0.028, 1.48, 6, { pos: [ex - 0.15, Y + 0.68, ez - 0.34], rot: [0.34, 0.55, 0], color: '#6b472c', outline: 0.008 });
  // Unfinished painting canvas (courtyard, pond & vermilion torii!)
  sb.box(0.86, 0.64, 0.04, {
    pos: [ex + 0.02, Y + 0.96, ez + 0.02],
    rot: [-0.14, 0.55, 0],
    tex: 'easel',
    color: '#ffffff',
    outline: 0.009,
  });
  // Wooden paint box with colorful tubes, palette & cloudy water brush jar
  sb.box(0.46, 0.12, 0.32, { pos: [-6.12, Y + 0.13, -2.02], rot: [0, 0.25, 0], color: '#8f603c', outline: 0.008 });
  ['#c9402e', '#e6a834', '#3968a6', '#5c9e4e', '#f0e8dc'].forEach((tc, i) => {
    sb.cyl(0.018, 0.02, 0.14, 6, { pos: [-6.25 + i * 0.065, Y + 0.21, -2.04], rot: [0, 0.25, Math.PI * 0.5], color: tc, outline: 0.0 });
  });
  // Paint-stained palette
  sb.cyl(0.16, 0.16, 0.02, 12, { pos: [-5.68, Y + 0.09, -1.78], color: '#e6c89e', outline: 0.006 });
  sb.sphere(0.028, 6, 5, { pos: [-5.72, Y + 0.11, -1.74], color: '#d13e2e', outline: 0.0 });
  sb.sphere(0.028, 6, 5, { pos: [-5.64, Y + 0.11, -1.82], color: '#3973b5', outline: 0.0 });
  sb.sphere(0.028, 6, 5, { pos: [-5.64, Y + 0.11, -1.72], color: '#e8b836', outline: 0.0 });
  // Cloudy glass brush jar (`筆洗`) & brush holder
  sb.cyl(0.075, 0.07, 0.16, 10, { pos: [-5.88, Y + 0.15, -2.25], color: '#9ab4b8', spec: 0.85, outline: 0.006 });
  for (let b = 0; b < 4; b++) {
    sb.cyl(0.009, 0.009, 0.28 + b * 0.04, 5, {
      pos: [-5.88 + (b - 1.5) * 0.02, Y + 0.24, -2.25 + (b % 2) * 0.02],
      rot: [0.18 * (b - 1.5), 0, 0.15],
      color: '#5c3c24',
      outline: 0.0,
    });
  }
  // Scattered sketch sheets on tatami (one animates corner flutter on wind gust!)
  sb.box(0.38, 0.012, 0.28, { pos: [-5.95, Y + 0.082, -2.68], rot: [0, 0.35, 0], tex: 'sketchLeaf', color: '#fff8ea', outline: 0.0 });
  dynamicActors.liftedSketch = { pos: [-5.35, Y + 0.085, -2.42], rotY: -0.28 };
  // Wall-taped sketches + leaning frames + paint-splattered apron on peg
  sb.box(0.34, 0.34, 0.016, { pos: [-7.05, Y + 1.55, z0 + 0.1], tex: 'sketchLeaf', color: '#fff8ea', outline: 0.005 });
  sb.box(0.42, 0.56, 0.035, { pos: [-7.65, Y + 0.36, -6.58], rot: [-0.18, 0.22, 0], color: '#9e6f46', outline: 0.008 });
  sb.box(0.28, 0.62, 0.04, { pos: [-7.9, Y + 1.25, -6.82], color: '#d8ceb8', outline: 0.008 }); // apron

  // -------------------------------------------------------------------------
  // 7. Tea Table & Hibachi Corner (§5.3)
  // -------------------------------------------------------------------------
  const tx = -4.15, tz = -2.25;
  // Low chabudai wooden table
  sb.box(1.18, 0.06, 0.78, { pos: [tx, Y + 0.36, tz], tex: 'wood', color: '#7a4d30', spec: 0.35, outline: 0.011 });
  [[-0.46, -0.28], [0.46, -0.28], [-0.46, 0.28], [0.46, 0.28]].forEach(([ox, oz]) => {
    sb.box(0.07, 0.30, 0.07, { pos: [tx + ox, Y + 0.19, tz + oz], color: '#563621', outline: 0.008 });
  });
  // Zabuton floor cushions around table
  const cushions = [[tx - 0.85, tz, '#435b78'], [tx + 0.78, tz, '#c2513b'], [tx, tz - 0.68, '#5f7653']];
  for (const [qx, qz, col] of cushions) {
    sb.box(0.52, 0.09, 0.52, { pos: [qx, Y + 0.11, qz], rot: [0, rng() * 0.3, 0], color: col, outline: 0.009 });
  }
  // Teapot & steaming teacups + wagashi plate + tangerines + small slice of fruit tart!
  sb.sphere(0.095, 10, 8, { pos: [tx - 0.22, Y + 0.46, tz - 0.05], color: '#3b4b52', spec: 0.65, outline: 0.007 });
  sb.cyl(0.045, 0.036, 0.075, 8, { pos: [tx - 0.02, Y + 0.43, tz + 0.12], color: '#efe6d2', outline: 0.005 });
  sb.cyl(0.045, 0.036, 0.075, 8, { pos: [tx + 0.18, Y + 0.43, tz - 0.12], color: '#dce4df', outline: 0.005 });
  // Little fruit tart slice matching the pond!
  sb.cyl(0.11, 0.10, 0.02, 10, { pos: [tx + 0.28, Y + 0.40, tz + 0.14], color: '#f6f2e8', outline: 0.005 });
  sb.box(0.12, 0.06, 0.09, { pos: [tx + 0.28, Y + 0.44, tz + 0.14], color: '#e5a956', outline: 0.005 });
  sb.box(0.10, 0.025, 0.07, { pos: [tx + 0.28, Y + 0.475, tz + 0.14], color: '#46a3cf', outline: 0.004 });
  // Basket of bright orange mikan tangerines
  sb.cyl(0.14, 0.11, 0.07, 10, { pos: [tx - 0.34, Y + 0.42, tz + 0.2], color: '#b88b52', outline: 0.006 });
  [[0, 0], [0.05, 0.03], [-0.04, 0.04]].forEach(([ox, oz]) => {
    sb.sphere(0.048, 7, 6, { pos: [tx - 0.34 + ox, Y + 0.47, tz + 0.2 + oz], color: '#ee8829', outline: 0.005 });
  });
  // Half-open book weighted with glasses
  sb.box(0.28, 0.025, 0.20, { pos: [tx + 0.04, Y + 0.405, tz - 0.22], rot: [0, -0.25, 0], tex: 'notebook', color: '#fff9eb', outline: 0.005 });

  // Hibachi brazier + iron tetsubin kettle puffing steam!
  const hx = -3.32, hz = -3.12;
  sb.cyl(0.26, 0.23, 0.34, 14, { pos: [hx, Y + 0.24, hz], color: '#4f6272', spec: 0.48, outline: 0.011 });
  sb.sphere(0.12, 8, 5, { pos: [hx, Y + 0.40, hz], scale: [1.5, 0.3, 1.5], color: '#c44d2a', emissive: 0.55, outline: 0.0 });
  sb.sphere(0.13, 10, 8, { pos: [hx, Y + 0.52, hz], color: '#2b2a2d', spec: 0.55, outline: 0.009 });
  dynamicActors.steamSources = [
    [tx - 0.02, Y + 0.50, tz + 0.12],
    [hx, Y + 0.64, hz],
  ];

  // -------------------------------------------------------------------------
  // 8. Stargazing & Reading Desk (§5.4) + Star Map + Bookshelf + Pendulum Clock
  // -------------------------------------------------------------------------
  const dx = -3.55, dz = -5.55;
  sb.box(1.12, 0.06, 0.64, { pos: [dx, Y + 0.42, dz], tex: 'wood', color: '#6e492e', outline: 0.01 });
  sb.box(0.08, 0.36, 0.56, { pos: [dx - 0.48, Y + 0.22, dz], color: '#513521', outline: 0.008 });
  sb.box(0.08, 0.36, 0.56, { pos: [dx + 0.48, Y + 0.22, dz], color: '#513521', outline: 0.008 });
  // Open observation notebook, ink bottle, warm desk lamp
  sb.box(0.38, 0.025, 0.26, { pos: [dx - 0.06, Y + 0.465, dz + 0.05], rot: [0, 0.12, 0], tex: 'notebook', color: '#fff8ea', outline: 0.005 });
  sb.cyl(0.036, 0.04, 0.08, 8, { pos: [dx + 0.26, Y + 0.49, dz - 0.04], color: '#2a384e', spec: 0.7, outline: 0.005 });
  // Warm desk lamp
  sb.cyl(0.08, 0.09, 0.03, 10, { pos: [dx + 0.36, Y + 0.465, dz - 0.16], color: '#c49d4c', spec: 0.8 });
  sb.cyl(0.016, 0.016, 0.32, 6, { pos: [dx + 0.36, Y + 0.62, dz - 0.16], color: '#c49d4c' });
  sb.cone(0.14, 0.14, 12, { pos: [dx + 0.36, Y + 0.78, dz - 0.16], color: '#f9dfa2', emissive: 0.85, outline: 0.006 });
  lanternPositions.push([dx + 0.36, Y + 0.74, dz - 0.16]);

  // Star Map & Moon Phases wall charts on rear & right walls
  sb.box(1.18, 0.86, 0.03, { pos: [-3.55, Y + 1.56, z0 + 0.10], tex: 'starMap', color: '#ffffff', outline: 0.008 });
  sb.box(0.62, 0.92, 0.03, { pos: [x1 - 0.10, Y + 1.55, -5.85], rot: [0, Math.PI * 0.5, 0], tex: 'moonChart', color: '#ffffff', outline: 0.008 });

  // Bookshelf packed with books, scrolls & miniature globe on top!
  const bx = -7.35, bz = -5.65;
  sb.box(0.95, 1.55, 0.42, { pos: [bx, Y + 0.84, bz], color: '#5b3d28', outline: 0.011 });
  const spineColors = ['#9c3f34', '#395a7e', '#657c4b', '#c9963a', '#6d4e78', '#d8c5a0'];
  for (let shelf = 0; shelf < 3; shelf++) {
    const sy = Y + 0.34 + shelf * 0.42;
    for (let k = 0; k < 6; k++) {
      const h = 0.24 + ((k * 7 + shelf * 3) % 4) * 0.03;
      sb.box(0.11, h, 0.28, {
        pos: [bx - 0.32 + k * 0.13, sy + h * 0.5, bz + 0.08],
        color: spineColors[(k + shelf * 2) % spineColors.length],
        outline: 0.005,
      });
    }
  }
  // Mini globe on bookshelf top
  sb.cyl(0.08, 0.09, 0.05, 10, { pos: [bx + 0.18, Y + 1.64, bz], color: '#b48a46' });
  sb.sphere(0.16, 12, 10, { pos: [bx + 0.18, Y + 1.84, bz], color: '#4c86b5', spec: 0.45, outline: 0.007 });

  // Vintage pendulum wall clock on rear wall
  sb.box(0.32, 0.56, 0.12, { pos: [-6.68, Y + 1.72, z0 + 0.14], color: '#5a3a24', outline: 0.009 });
  sb.cyl(0.11, 0.11, 0.03, 14, { pos: [-6.68, Y + 1.84, z0 + 0.20], rot: [Math.PI * 0.5, 0, 0], color: '#f6edd4', outline: 0.005 });
  dynamicActors.pendulum = { pos: [-6.68, Y + 1.66, z0 + 0.20] };

  // -------------------------------------------------------------------------
  // 9. Washitsu Furnishings: Ceiling Fan, Lanterns, Andon, Sideboard, Plants & Sleeping Cat!
  // -------------------------------------------------------------------------
  dynamicActors.ceilingFan = { pos: [-4.55, Y + wallH - 0.18, -3.55] };
  dynamicActors.planetMobile = { pos: [-6.35, Y + wallH - 0.45, -3.95] };

  // Hanging paper lanterns (`提灯`) with warm amber glow & dark top/bottom wood rims
  [[-3.95, -2.55], [-6.25, -4.65]].forEach(([lx, lz]) => {
    const ly = Y + wallH - 0.55;
    sb.cyl(0.008, 0.008, 0.48, 5, { pos: [lx, ly + 0.34, lz], color: '#3b2b22', outline: 0.0 });
    sb.sphere(0.17, 14, 10, { pos: [lx, ly, lz], scale: [1, 1.24, 1], color: '#f7c97e', emissive: 0.58, outline: 0.008 });
    sb.cyl(0.08, 0.08, 0.04, 10, { pos: [lx, ly + 0.21, lz], color: '#3c2a20', outline: 0.004 });
    sb.cyl(0.075, 0.075, 0.035, 10, { pos: [lx, ly - 0.21, lz], color: '#3c2a20', outline: 0.004 });
    sb.torus(0.165, 0.008, 18, 5, { pos: [lx, ly + 0.07, lz], color: '#c48e48', outline: 0.0 });
    sb.torus(0.165, 0.008, 18, 5, { pos: [lx, ly - 0.07, lz], color: '#c48e48', outline: 0.0 });
    lanternPositions.push([lx, ly, lz]);
  });
  // Corner floor Andon (`行灯`)
  sb.box(0.28, 0.58, 0.28, { pos: [-7.55, Y + 0.36, -3.4], color: '#f7cd84', emissive: 0.56, outline: 0.008 });
  sb.box(0.32, 0.06, 0.32, { pos: [-7.55, Y + 0.66, -3.4], color: '#4d3322', outline: 0.006 });
  lanternPositions.push([-7.55, Y + 0.42, -3.4]);

  // Gold-accented Sideboard (`蒔絵边柜`) with vintage camera, retro radio & crimson maple vase
  sb.box(0.44, 0.62, 1.38, { pos: [x1 - 0.32, Y + 0.38, -2.0], color: '#3d2820', outline: 0.011 });
  sb.box(0.03, 0.34, 0.56, { pos: [x1 - 0.55, Y + 0.38, -2.0], color: '#c49b46', spec: 0.72, outline: 0.0 });
  sb.box(0.14, 0.11, 0.18, { pos: [x1 - 0.30, Y + 0.75, -1.72], color: '#2b282b', spec: 0.55, outline: 0.005 });
  sb.cyl(0.04, 0.04, 0.07, 8, { pos: [x1 - 0.38, Y + 0.75, -1.72], rot: [0, 0, Math.PI * 0.5], color: '#c8c8d0', spec: 0.9 });
  sb.box(0.18, 0.16, 0.28, { pos: [x1 - 0.30, Y + 0.77, -2.28], color: '#8f5936', outline: 0.006 });
  sb.lathe([[0.07, 0], [0.12, 0.14], [0.06, 0.28]], 10, { pos: [x1 - 0.35, Y + 0.08, -4.45], color: '#d8c5a2', outline: 0.007 });
  foliage.maple.push({ pos: [x1 - 0.32, Y + 0.72, -4.45], scale: 0.38, rot: 0.4, col: hexToRgb('#d4442a') });

  dynamicActors.cat = { cushion: [tx + 0.78, Y + 0.18, tz] };

  // -------------------------------------------------------------------------
  // 10. Engawa Flower Stall (§6, vivid botanical multi-petal bouquets!)
  // -------------------------------------------------------------------------
  const fx = -3.35, fz = 0.05;
  sb.box(1.52, 0.06, 0.62, { pos: [fx, Y + 0.62, fz], tex: 'wood', color: '#9c714c', outline: 0.01 });
  sb.box(1.42, 0.22, 0.54, { pos: [fx, Y + 0.48, fz], color: '#7d5738', outline: 0.008 });
  [-0.66, 0.66].forEach((ox) => {
    sb.box(0.08, 0.58, 0.54, { pos: [fx + ox, Y + 0.33, fz], color: '#61432b', outline: 0.009 });
  });
  [-0.36, 0.36].forEach((ox) => {
    sb.sphere(0.032, 7, 6, { pos: [fx + ox, Y + 0.48, fz + 0.29], color: '#c49d4c', spec: 0.8 });
  });

  const addFlowerHead = (px, py, pz, r, col, centerCol, tiltX, tiltZ, isSpike = false) => {
    if (isSpike) {
      for (let m = 0; m < 4; m++) {
        sb.sphere(r * (0.48 - m * 0.05), 6, 5, {
          pos: [px, py - 0.06 + m * 0.048, pz],
          scale: [0.9, 1.15, 0.9],
          color: col,
          sss: 0.7,
          outline: 0.003,
        });
      }
      return;
    }
    const petals = 6;
    for (let p = 0; p < petals; p++) {
      const a = (p / petals) * TAU;
      sb.sphere(r * 0.55, 6, 5, {
        pos: [px + Math.cos(a) * r * 0.68, py + Math.sin(tiltX) * Math.sin(a) * r * 0.3, pz + Math.sin(a) * r * 0.68],
        rot: [tiltX, a, tiltZ],
        scale: [1.05, 0.38, 0.72],
        color: col,
        sss: 0.75,
        outline: 0.003,
      });
    }
    sb.sphere(r * 0.36, 6, 5, { pos: [px, py + 0.015, pz], scale: [1, 0.65, 1], color: centerCol, outline: 0.0 });
  };

  const bucketDefs = [
    { pos: [fx - 0.52, Y + 0.77, fz - 0.05], h: 0.24, r: 0.13, flowers: ['#d83c34', '#f26548', '#b82c32'], center: '#f5cc42', spike: false },
    { pos: [fx - 0.16, Y + 0.80, fz + 0.04], h: 0.30, r: 0.14, flowers: ['#ee7d28', '#f5a938', '#d94d2e'], center: '#fce47c', spike: false },
    { pos: [fx + 0.22, Y + 0.78, fz - 0.04], h: 0.26, r: 0.13, flowers: ['#6a58b8', '#8a72cf', '#5678c9'], center: '#ebe2ff', spike: true },
    { pos: [fx + 0.56, Y + 0.75, fz + 0.05], h: 0.22, r: 0.12, flowers: ['#e65c84', '#f2a4b8', '#f4dc58'], center: '#f5b82e', spike: false },
    { pos: [fx - 0.92, Y + 0.22, fz + 0.18], h: 0.38, r: 0.16, flowers: ['#cb3834', '#f07834', '#d84e72'], center: '#fae06c', spike: false },
    { pos: [fx + 0.92, Y + 0.22, fz + 0.18], h: 0.38, r: 0.16, flowers: ['#5c6ac4', '#8b5cc4', '#f0c442'], center: '#fff0a6', spike: false },
  ];
  for (const b of bucketDefs) {
    sb.cyl(b.r, b.r * 0.82, b.h, 12, { pos: b.pos, color: '#a8b0ba', spec: 0.72, outline: 0.008 });
    sb.torus(b.r * 1.0, 0.012, 14, 5, { pos: [b.pos[0], b.pos[1] + b.h * 0.48, b.pos[2]], color: '#c4ccd6', spec: 0.85, outline: 0.0 });
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * TAU;
      const dist = b.r * 0.52 * (k % 2 ? 1.0 : 0.45);
      const sx = b.pos[0] + Math.cos(a) * dist;
      const sz = b.pos[2] + Math.sin(a) * dist;
      const topY = b.pos[1] + b.h * 0.5 + 0.16 + (k % 3) * 0.08;
      sb.cyl(0.01, 0.011, topY - b.pos[1], 4, { pos: [sx, (topY + b.pos[1]) * 0.5, sz], color: '#4c7e3b', outline: 0.0 });
      // tiny stem leaves
      sb.box(0.06, 0.015, 0.032, { pos: [sx + Math.cos(a) * 0.03, (topY + b.pos[1]) * 0.5 + 0.06, sz + Math.sin(a) * 0.03], rot: [0.3, -a, 0.25], color: '#588c42', outline: 0.0 });
      const fc = b.flowers[k % b.flowers.length];
      addFlowerHead(sx, topY, sz, 0.068 + (k % 2) * 0.014, fc, b.center, (rng() - 0.5) * 0.45, (rng() - 0.5) * 0.35, b.spike && k % 2 === 0);
    }
  }
  sb.box(0.42, 0.32, 0.04, { pos: [fx - 1.24, Y + 0.28, fz + 0.36], rot: [-0.22, 0.32, 0], tex: 'flowerSign', color: '#ffffff', outline: 0.008 });
  sb.box(0.04, 0.52, 0.04, { pos: [fx - 1.24, Y + 0.28, fz + 0.24], rot: [0.22, 0.32, 0], color: '#583d2a', outline: 0.006 });
  sb.cyl(0.07, 0.08, 0.14, 10, { pos: [fx + 0.74, Y + 0.72, fz - 0.18], color: '#5e8878', spec: 0.65, outline: 0.006 });
  sb.box(0.18, 0.02, 0.14, { pos: [fx - 0.02, Y + 0.66, fz + 0.18], rot: [0, 0.3, 0], color: '#cfa97a', outline: 0.0 });
  for (let p = 0; p < 8; p++) {
    sb.sphere(0.025, 5, 4, {
      pos: [fx + (rng() - 0.5) * 1.4, Y + 0.06, fz + 0.35 + rng() * 0.22],
      scale: [1, 0.3, 1],
      color: p % 2 ? '#e0584c' : '#ee9848',
      outline: 0.0,
    });
  }
  dynamicActors.driedFlowers = [
    [fx - 0.55, Y + wallH - 0.38, 0.62],
    [fx + 0.02, Y + wallH - 0.38, 0.62],
    [fx + 0.58, Y + wallH - 0.38, 0.62],
  ];
}
