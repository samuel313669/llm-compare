import { TAU, hexToRgb, mulberry32 } from '../math.js';
import { makeCurvedRoofSlope, makeTube } from '../geometry.js';
import { TORII_X, TORII_Z, TERRACE_Y } from './diorama.js';

/** Build Hero #2: Shrine Complex (Torii, Steps, Lanterns, Chozuya + Waterfall, Honden, Komainu, Ema, Sake Barrels, Inari Sub-Shrine, Sacred Ginkgo). */
export function buildShrine(sb, waterMeshes, dynamicActors, lanternPositions, foliage) {
  const rng = mulberry32(601);

  // -------------------------------------------------------------------------
  // 1. Grand Vermilion Torii (`鳥居`) & Shrine Name Pillar (`社名石柱`)
  // -------------------------------------------------------------------------
  const addTorii = (tx, ty, tz, scale = 1.0, hasPlaque = true, hasShimenawa = true) => {
    const h = 3.55 * scale;
    const span = 2.48 * scale;
    const pr = 0.145 * scale;
    const baseH = 0.56 * scale;
    const verm = '#c93a2b';
    const dark = '#262124';

    // Two weathered pillars with black bases (`根巻`)
    [-span * 0.5, span * 0.5].forEach((ox) => {
      sb.cyl(pr * 0.92, pr * 1.06, baseH, 12, { pos: [tx + ox, ty + baseH * 0.5, tz], color: dark, spec: 0.25, outline: 0.014 });
      sb.cyl(pr * 0.85, pr * 0.92, h - baseH, 12, { pos: [tx + ox, ty + baseH + (h - baseH) * 0.5, tz], color: verm, spec: 0.22, outline: 0.015 });
    });
    // Lower tie beam (`貫`)
    sb.box(span + 1.15 * scale, 0.18 * scale, 0.16 * scale, { pos: [tx, ty + h * 0.78, tz], color: verm, spec: 0.22, outline: 0.014 });
    // Upper double beam (`島木` + curved `笠木` cap)
    sb.box(span + 1.55 * scale, 0.20 * scale, 0.26 * scale, { pos: [tx, ty + h, tz], color: verm, spec: 0.25, outline: 0.015 });
    // Curved dark slate cap across top
    const capPts = [];
    for (let i = -5; i <= 5; i++) {
      const u = i / 5;
      capPts.push([tx + u * (span * 0.5 + 0.95 * scale), ty + h + 0.14 * scale + u * u * 0.22 * scale, tz]);
    }
    sb.tube(capPts, 0.11 * scale, 8, false, { color: dark, spec: 0.35, outline: 0.012 });

    // Framed plaque (`秋星社`)
    if (hasPlaque) {
      sb.box(0.46 * scale, 0.62 * scale, 0.08 * scale, {
        pos: [tx, ty + h * 0.88, tz + 0.04 * scale],
        tex: 'toriiPlaque',
        color: '#ffffff',
        outline: 0.01,
      });
    }
    // Twisted straw shimenawa rope + fluttering white shide streamers
    if (hasShimenawa) {
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const u = i / 10;
        const x = tx - span * 0.45 + u * span * 0.9;
        const y = ty + h * 0.73 - Math.sin(u * Math.PI) * 0.18 * scale;
        pts.push([x, y, tz + 0.12 * scale]);
      }
      sb.tube(pts, (t) => (0.045 + Math.sin(t * Math.PI) * 0.032) * scale, 8, false, { color: '#cfab62', outline: 0.008 });
      for (let k = 0; k < 4; k++) {
        const sx = tx - span * 0.30 + (k / 3) * span * 0.60;
        dynamicActors.shide.push({ pos: [sx, ty + h * 0.66, tz + 0.14 * scale], scale, phase: k * 0.7 });
      }
    }
  };

  addTorii(TORII_X, 0.02, TORII_Z, 1.0, true, true);

  // Carved stone shrine-name pillar (`星見神社`) beside torii
  sb.box(0.36, 1.56, 0.36, { pos: [TORII_X - 1.95, 0.80, TORII_Z + 0.12], tex: 'pillarText', color: '#dcd7ce', outline: 0.013 });
  sb.box(0.46, 0.18, 0.46, { pos: [TORII_X - 1.95, 0.09, TORII_Z + 0.12], color: '#8f8b82', outline: 0.011 });

  // -------------------------------------------------------------------------
  // 2. Stone Steps (`石阶`), Flanking Stone Lanterns (`石灯籠`) & Paper Chochin String
  // -------------------------------------------------------------------------
  const stepCount = 11;
  const stepZStart = 1.65;
  const stepZEnd = -2.45;
  for (let i = 0; i < stepCount; i++) {
    const t = i / (stepCount - 1);
    const sy = t * TERRACE_Y;
    const sz = stepZStart + (stepZEnd - stepZStart) * t;
    sb.box(2.1, sy + 0.22, 0.44, {
      pos: [TORII_X, (sy + 0.22) * 0.5 - 0.11, sz],
      color: i % 2 ? '#b4afa4' : '#a8a296',
      outline: 0.011,
      spec: 0.05,
    });
    // scattered leaves resting on step edges
    if (i % 2 === 0) {
      sb.box(0.16, 0.015, 0.14, { pos: [TORII_X + (i % 4 ? -0.78 : 0.72), sy + 0.12, sz], rot: [0, i * 0.8, 0], color: i % 3 ? '#cf482c' : '#e6a834', outline: 0.0 });
    }
  }
  // Low stone cheek walls flanking stairs
  [TORII_X - 1.15, TORII_X + 1.15].forEach((wx) => {
    sb.box(0.24, 2.3, 4.4, { pos: [wx, 0.92, -0.4], rot: [0.46, 0, 0], tex: 'ishigaki', color: '#cfc9be', outline: 0.013 });
  });

  // Helper to place classic Japanese stone lantern (`灯籠`)
  const addStoneLantern = (lx, ly, lz, scale = 1.0, addLight = false) => {
    sb.box(0.56 * scale, 0.14 * scale, 0.56 * scale, { pos: [lx, ly + 0.07 * scale, lz], color: '#8f8b83', outline: 0.011 });
    sb.cyl(0.14 * scale, 0.17 * scale, 0.72 * scale, 8, { pos: [lx, ly + 0.48 * scale, lz], color: '#9c978e', outline: 0.011 });
    sb.cyl(0.28 * scale, 0.2 * scale, 0.14 * scale, 6, { pos: [lx, ly + 0.88 * scale, lz], color: '#a5a096', outline: 0.01 });
    // warm glowing firebox window
    sb.box(0.28 * scale, 0.28 * scale, 0.28 * scale, { pos: [lx, ly + 1.08 * scale, lz], color: '#ffcb74', emissive: 0.88, outline: 0.008 });
    sb.cone(0.46 * scale, 0.28 * scale, 6, { pos: [lx, ly + 1.36 * scale, lz], color: '#8a867e', outline: 0.012 });
    // little mossy cap spot on top
    sb.sphere(0.10 * scale, 6, 5, { pos: [lx + 0.08 * scale, ly + 1.38 * scale, lz], scale: [1.5, 0.35, 1.3], color: '#618442', outline: 0.0 });
    if (addLight) lanternPositions.push([lx, ly + 1.08 * scale, lz]);
  };
  addStoneLantern(TORII_X - 1.55, 0.0, 2.55, 1.0, true);
  addStoneLantern(TORII_X + 1.55, 0.0, 2.55, 1.0, true);
  addStoneLantern(TORII_X - 1.55, TERRACE_Y, -2.95, 0.95, false);
  addStoneLantern(TORII_X + 1.55, TERRACE_Y, -2.95, 0.95, false);

  // Overhead string of paper chochin lanterns swaying across Sandou!
  const chRopePts = [];
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    chRopePts.push([TORII_X - 1.65 + u * 3.3, 3.05 - Math.sin(u * Math.PI) * 0.28, 3.65]);
  }
  sb.tube(chRopePts, 0.016, 5, false, { color: '#3b2c26', outline: 0.0 });
  dynamicActors.chochins = [];
  for (let i = 0; i < 5; i++) {
    const u = (i + 1) / 6;
    const cx = TORII_X - 1.65 + u * 3.3;
    const cy = 2.86 - Math.sin(u * Math.PI) * 0.28;
    dynamicActors.chochins.push({ pos: [cx, cy, 3.65], phase: i * 0.45, color: i % 2 ? '#ffead0' : '#f05f46' });
  }

  // -------------------------------------------------------------------------
  // 3. Chozuya (`手水舍`) on high terrace + Waterfall spilling over stone wall!
  // -------------------------------------------------------------------------
  const chX = 2.05, chZ = -3.75;
  const chY = TERRACE_Y;
  // 4 timber posts on stones
  [[-0.75, -0.58], [0.75, -0.58], [-0.75, 0.58], [0.75, 0.58]].forEach(([ox, oz]) => {
    sb.box(0.11, 1.85, 0.11, { pos: [chX + ox, chY + 0.92, chZ + oz], color: '#5c3f2b', outline: 0.01 });
  });
  // Curved dark tiled gable roof
  sb.push(makeCurvedRoofSlope(2.35, -0.95, 0.0, chY + 2.38, chY + 1.72, 0.16, 0.09, 8, 5), {
    pos: [chX, 0, chZ], tex: 'roof', color: '#555f70', outline: 0.012,
  });
  sb.push(makeCurvedRoofSlope(2.35, 0.0, 0.95, chY + 2.38, chY + 1.72, 0.16, 0.09, 8, 5), {
    pos: [chX, 0, chZ], tex: 'roof', color: '#555f70', outline: 0.012,
  });
  sb.box(2.45, 0.14, 0.16, { pos: [chX, chY + 2.42, chZ], color: '#39404d', outline: 0.011 });
  // Carved stone water basin filled with floating flowers & maple leaves
  sb.box(1.12, 0.54, 0.68, { pos: [chX, chY + 0.27, chZ], color: '#8d8880', outline: 0.012 });
  sb.box(0.92, 0.04, 0.48, { pos: [chX, chY + 0.54, chZ], color: '#4c9ec4', spec: 0.85, outline: 0.0 });
  // Floating blossoms & leaves in basin
  ['#e86452', '#f2a4b8', '#f0c64c', '#cf482c'].forEach((fc, i) => {
    sb.sphere(0.055, 6, 5, { pos: [chX - 0.28 + i * 0.18, chY + 0.57, chZ + (i % 2 ? 0.08 : -0.07)], scale: [1, 0.4, 1], color: fc, outline: 0.0 });
  });
  // Bamboo water spout & row of wooden ladles (`柄杓`)
  sb.cyl(0.04, 0.04, 0.72, 8, { pos: [chX - 0.55, chY + 0.78, chZ], rot: [0, 0, Math.PI * 0.5], color: '#7fa056', outline: 0.007 });
  sb.box(0.03, 0.03, 0.65, { pos: [chX + 0.32, chY + 0.57, chZ], color: '#b49456', outline: 0.0 });
  for (let i = 0; i < 3; i++) {
    sb.cyl(0.035, 0.035, 0.06, 8, { pos: [chX + 0.32, chY + 0.59, chZ - 0.2 + i * 0.2], color: '#d4b378', outline: 0.004 });
    sb.cyl(0.009, 0.009, 0.34, 5, { pos: [chX + 0.32, chY + 0.60, chZ - 0.2 + i * 0.2], rot: [0, 0, Math.PI * 0.5], color: '#c4a464', outline: 0.0 });
  }
  // Pouring bamboo spout jet + overflowing thin waterfall down stone retaining wall into stream!
  waterMeshes.push({
    mesh: {
      pos: [chX - 0.22, chY + 0.76, chZ - 0.03, chX - 0.22, chY + 0.76, chZ + 0.03, chX - 0.16, chY + 0.55, chZ + 0.03, chX - 0.16, chY + 0.55, chZ - 0.03],
      norm: [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0],
      uv: [0, 0, 1, 0, 1, 1, 0, 1],
      col: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      idx: [0, 1, 2, 0, 2, 3],
    },
    alpha: 0.85,
    mode: 2,
    wave: false,
  });
  // Thin cascading waterfall ribbon down front of retaining wall (`z = -2.22`)
  waterMeshes.push({
    mesh: {
      pos: [
        1.48, TERRACE_Y + 0.04, -2.26,
        1.88, TERRACE_Y + 0.04, -2.26,
        1.94, -0.18, -2.14,
        1.42, -0.18, -2.14,
      ],
      norm: [0, 0.06, 0.99, 0, 0.06, 0.99, 0, 0.06, 0.99, 0, 0.06, 0.99],
      uv: [0, 0, 1, 0, 1, 2, 0, 2],
      col: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      idx: [0, 3, 1, 1, 3, 2],
    },
    alpha: 0.88,
    mode: 2,
    wave: false,
  });

  // -------------------------------------------------------------------------
  // 4. Honden (`社殿`): Compact Traditional Shrine Hall with Chigi, Bell Rope, Sacred Mirror!
  // -------------------------------------------------------------------------
  const hx = TORII_X, hz = -5.75, hy = TERRACE_Y;
  // Raised wooden veranda foundation
  sb.box(3.1, 0.36, 2.35, { pos: [hx, hy + 0.18, hz], color: '#583b28', outline: 0.014 });
  // Wooden front stairs
  for (let i = 0; i < 3; i++) {
    sb.box(1.18, 0.12, 0.24, { pos: [hx, hy + 0.08 + i * 0.11, hz + 1.56 - i * 0.22], color: '#785236', outline: 0.009 });
  }
  // Body walls (dark warm hinoki wood + half-open front lattice revealing mirror inside!)
  sb.box(2.55, 1.48, 0.14, { pos: [hx, hy + 1.1, hz - 0.85], color: '#6b452d', outline: 0.012 });
  sb.box(0.14, 1.48, 1.8, { pos: [hx - 1.24, hy + 1.1, hz], color: '#6b452d', outline: 0.012 });
  sb.box(0.14, 1.48, 1.8, { pos: [hx + 1.24, hy + 1.1, hz], color: '#6b452d', outline: 0.012 });
  // Half-open front lattice doors (center opening reveals golden sacred mirror `神鏡`!)
  sb.box(0.76, 1.42, 0.10, { pos: [hx - 0.84, hy + 1.07, hz + 0.84], color: '#c43e2e', outline: 0.01 });
  sb.box(0.76, 1.42, 0.10, { pos: [hx + 0.84, hy + 1.07, hz + 0.84], color: '#c43e2e', outline: 0.01 });
  // Dark interior sanctuary recess + glowing Sacred Mirror (`神鏡`) + gohei
  sb.box(1.05, 1.4, 0.08, { pos: [hx, hy + 1.07, hz - 0.55], color: '#2b1e1a', outline: 0.0 });
  sb.cyl(0.24, 0.24, 0.04, 16, { pos: [hx, hy + 1.22, hz - 0.35], rot: [Math.PI * 0.5, 0, 0], color: '#f2e4b0', emissive: 0.65, spec: 0.95, outline: 0.008 });
  sb.box(0.08, 0.32, 0.04, { pos: [hx - 0.34, hy + 0.88, hz - 0.2], color: '#f6f2e8', outline: 0.005 });
  sb.box(0.08, 0.32, 0.04, { pos: [hx + 0.34, hy + 0.88, hz - 0.2], color: '#f6f2e8', outline: 0.005 });
  // Saisen-bako offertory box (`賽銭箱`)
  sb.box(0.92, 0.42, 0.44, { pos: [hx, hy + 0.56, hz + 1.08], color: '#704b30', outline: 0.01 });
  // Stout braided shimenawa rope + brass suzu bell + red-white bell rope
  sb.tube([[hx - 0.95, hy + 1.66, hz + 1.05], [hx, hy + 1.54, hz + 1.12], [hx + 0.95, hy + 1.66, hz + 1.05]], (t) => 0.055 + Math.sin(t * Math.PI) * 0.05, 8, false, { color: '#cfab62', outline: 0.008 });
  sb.sphere(0.11, 10, 8, { pos: [hx, hy + 1.44, hz + 1.14], color: '#e6be56', spec: 0.9, outline: 0.008 });
  sb.cyl(0.045, 0.035, 0.82, 8, { pos: [hx, hy + 0.98, hz + 1.14], color: '#d85848', outline: 0.007 });

  // Gracefully curved dark copper/kawara Honden roof with crossed CHIGI beams & katsuogi billets!
  sb.push(makeCurvedRoofSlope(3.75, -1.65, 0.0, hy + 3.05, hy + 1.72, 0.24, 0.14, 10, 6), {
    pos: [hx, 0, hz], tex: 'roof', color: '#464f5e', spec: 0.35, outline: 0.015,
  });
  sb.push(makeCurvedRoofSlope(3.75, 0.0, 1.65, hy + 3.05, hy + 1.72, 0.24, 0.14, 10, 6), {
    pos: [hx, 0, hz], tex: 'roof', color: '#464f5e', spec: 0.35, outline: 0.015,
  });
  sb.box(3.9, 0.22, 0.22, { pos: [hx, hy + 3.12, hz], color: '#d4ab52', spec: 0.72, outline: 0.012 });
  // Crossed chigi gable horns
  [-1.65, 1.65].forEach((ox) => {
    sb.box(0.09, 0.95, 0.14, { pos: [hx + ox, hy + 3.32, hz + 0.14], rot: [0.55, 0, 0], color: '#d4ab52', spec: 0.7, outline: 0.009 });
    sb.box(0.09, 0.95, 0.14, { pos: [hx + ox, hy + 3.32, hz - 0.14], rot: [-0.55, 0, 0], color: '#d4ab52', spec: 0.7, outline: 0.009 });
  });
  // Katsuogi ridge billets
  [-0.95, 0, 0.95].forEach((ox) => {
    sb.cyl(0.09, 0.09, 0.56, 8, { pos: [hx + ox, hy + 3.28, hz], rot: [Math.PI * 0.5, 0, 0], color: '#c49d4c', spec: 0.7, outline: 0.008 });
  });

  // -------------------------------------------------------------------------
  // 5. Komainu, Ema Rack, Omikuji Rack & Stacked Sake Barrels (`酒樽`)
  // -------------------------------------------------------------------------
  const addKomainu = (kx, kz, flip) => {
    sb.box(0.56, 0.34, 0.64, { pos: [kx, hy + 0.17, kz], color: '#8f8b82', outline: 0.011 });
    // stylized seated lion-dog silhouette
    sb.box(0.28, 0.36, 0.38, { pos: [kx, hy + 0.52, kz], color: '#aba59a', outline: 0.011 });
    sb.sphere(0.16, 10, 8, { pos: [kx, hy + 0.78, kz + 0.14], color: '#b4aea2', outline: 0.011 });
    sb.sphere(0.06, 6, 5, { pos: [kx - 0.1 * flip, hy + 0.90, kz + 0.12], color: '#9c968b', outline: 0.006 });
    sb.sphere(0.06, 6, 5, { pos: [kx + 0.1 * flip, hy + 0.90, kz + 0.12], color: '#9c968b', outline: 0.006 });
  };
  addKomainu(hx - 1.55, -3.72, 1);
  addKomainu(hx + 1.55, -3.72, -1);

  // Ema wooden rack (`絵馬掛け`) filled with star-painted plaques!
  const ex = 3.25, ez = -5.75;
  sb.box(0.1, 1.55, 0.1, { pos: [ex - 0.68, hy + 0.77, ez], color: '#5c3f2b', outline: 0.009 });
  sb.box(0.1, 1.55, 0.1, { pos: [ex + 0.68, hy + 0.77, ez], color: '#5c3f2b', outline: 0.009 });
  sb.box(1.62, 0.12, 0.42, { pos: [ex, hy + 1.56, ez], color: '#4c5464', outline: 0.01 });
  dynamicActors.emas = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 5; col++) {
      dynamicActors.emas.push({
        pos: [ex - 0.48 + col * 0.24, hy + 1.18 - row * 0.34, ez + 0.04],
        phase: row * 1.4 + col * 0.6,
      });
    }
  }
  // Omikuji fortune-tying frame
  sb.box(0.08, 1.25, 0.08, { pos: [3.65, hy + 0.62, -7.2], color: '#61432c', outline: 0.008 });
  sb.box(0.08, 1.25, 0.08, { pos: [4.55, hy + 0.62, -7.2], color: '#61432c', outline: 0.008 });
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < 8; i++) {
      sb.box(0.06, 0.18, 0.04, {
        pos: [3.74 + i * 0.10, hy + 0.96 - r * 0.32, -7.2],
        rot: [0, 0, (rng() - 0.5) * 0.45],
        color: '#f8f5ec',
        outline: 0.0,
      });
    }
  }
  // Stacked decorative sake barrels (`酒樽`)!
  for (let row = 0; row < 2; row++) {
    const count = row === 0 ? 3 : 2;
    for (let k = 0; k < count; k++) {
      const bz = -4.25 - k * 0.48 - row * 0.24;
      sb.cyl(0.22, 0.22, 0.38, 14, {
        pos: [8.05, hy + 0.24 + row * 0.44, bz],
        rot: [Math.PI, Math.PI * 0.5, Math.PI * 0.5],
        tex: 'sake',
        color: '#ffffff',
        outline: 0.009,
      });
    }
  }

  // -------------------------------------------------------------------------
  // 6. Inari Sub-Shrine (`稲荷小祠`) with Mini Senbon Torii, Flags & White Fox!
  // -------------------------------------------------------------------------
  const inX = 7.95, inZ = -7.85;
  // Row of 4 mini vermilion torii leading toward rear-right corner
  for (let i = 0; i < 4; i++) {
    addTorii(7.05 + i * 0.24, hy, -6.15 - i * 0.42, 0.38, false, false);
    // Tiny fluttering red nobori flags
    sb.cyl(0.014, 0.014, 0.92, 5, { pos: [6.65 + i * 0.24, hy + 0.46, -6.15 - i * 0.42], color: '#5c3f2b', outline: 0.0 });
    sb.box(0.22, 0.44, 0.016, { pos: [6.76 + i * 0.24, hy + 0.68, -6.15 - i * 0.42], tex: 'inariFlag', color: '#ffffff', outline: 0.005 });
  }
  // Small wooden Inari hokora shrine
  sb.box(0.86, 0.88, 0.72, { pos: [inX, hy + 0.46, inZ], color: '#c43e2d', outline: 0.01 });
  sb.cone(0.76, 0.48, 4, { pos: [inX, hy + 1.12, inZ], rot: [0, Math.PI * 0.25, 0], color: '#3b4352', outline: 0.011 });
  // Pair of small white fox figurines with red bibs!
  [[inX - 0.56, inZ + 0.45], [inX + 0.32, inZ + 0.56]].forEach(([fx, fz]) => {
    sb.box(0.14, 0.26, 0.14, { pos: [fx, hy + 0.13, fz], color: '#f6f2e8', outline: 0.006 });
    sb.sphere(0.08, 7, 6, { pos: [fx, hy + 0.30, fz + 0.02], color: '#f8f5ec', outline: 0.005 });
    sb.box(0.15, 0.06, 0.15, { pos: [fx, hy + 0.22, fz + 0.01], color: '#d43c2c', outline: 0.0 });
  });
  // Animated living white fox appearing beneath the mini torii!
  dynamicActors.whiteFox = { home: [7.45, hy + 0.02, -6.85], hidePos: [7.0, hy + 0.02, -7.85] };

  // -------------------------------------------------------------------------
  // 7. Sacred Ginkgo Tree (`御神木`) — Highest Focal Point on Terrace Corner!
  // -------------------------------------------------------------------------
  const gx = -0.35, gz = -3.35, gy = TERRACE_Y;
  // Gnarled massive trunk tapering gently upward
  const trunkPts = [
    [gx, gy - 0.1, gz],
    [gx - 0.08, gy + 1.2, gz + 0.06],
    [gx + 0.12, gy + 2.5, gz - 0.08],
    [gx - 0.05, gy + 3.9, gz + 0.04],
    [gx + 0.04, gy + 5.1, gz - 0.05],
  ];
  sb.tube(trunkPts, (t) => 0.72 * (1 - t * 0.58), 12, false, { color: '#6b5342', outline: 0.016 });

  // Thick grasping surface roots curling DOWN OVER the stone retaining wall!
  const rootSpecs = [
    [[gx - 0.3, gy + 0.35, gz + 0.35], [gx - 0.45, gy + 0.08, -2.35], [gx - 0.52, 1.15, -2.08], [gx - 0.58, 0.08, -1.96]],
    [[gx + 0.25, gy + 0.35, gz + 0.45], [gx + 0.35, gy + 0.08, -2.35], [gx + 0.45, 1.0, -2.10], [gx + 0.50, 0.02, -1.92]],
    [[gx - 0.55, gy + 0.35, gz - 0.1], [-1.52, gy + 0.08, -3.5], [-1.85, 1.05, -3.55], [-1.92, 0.12, -3.6]],
  ];
  for (const rpts of rootSpecs) {
    sb.tube(rpts, (t) => 0.17 * (1 - t * 0.52), 8, false, { color: '#785e49', outline: 0.01 });
  }
  // Shimenawa rope wrapped around sacred trunk + paper shide!
  sb.torus(0.56, 0.068, 22, 8, { pos: [gx - 0.05, gy + 1.55, gz + 0.02], rot: [0.06, 0, -0.04], color: '#cfab62', outline: 0.008 });
  dynamicActors.shide.push({ pos: [gx, gy + 1.38, gz + 0.62], scale: 0.85, phase: 2.1 });
  dynamicActors.shide.push({ pos: [gx - 0.45, gy + 1.38, gz + 0.36], scale: 0.85, phase: 2.7 });

  // Stone Hokora mini shrine tucked at ginkgo roots!
  sb.box(0.46, 0.52, 0.42, { pos: [gx - 0.92, gy + 0.26, gz + 0.28], color: '#9c968b', outline: 0.01 });
  sb.cone(0.42, 0.28, 4, { pos: [gx - 0.92, gy + 0.64, gz + 0.28], rot: [0, Math.PI * 0.25, 0], color: '#837e76', outline: 0.01 });

  // Radiant golden ginkgo canopy clusters (width <= 1/3 base = ~6 units!)
  const ginkgoCols = [hexToRgb('#f5c638'), hexToRgb('#e9ab2c'), hexToRgb('#fbd952'), hexToRgb('#d89624')];
  for (let i = 0; i < 68; i++) {
    const a = rng() * TAU;
    const elev = Math.pow(rng(), 0.72);
    const rr = (1 - elev * 0.48) * (1.2 + rng() * 1.65);
    const cx = gx + Math.cos(a) * rr * 0.95;
    const cz = gz + Math.sin(a) * rr * 0.92;
    const cy = gy + 4.35 + elev * 3.0 + (rng() - 0.5) * 0.45;
    foliage.ginkgo.push({
      pos: [cx, cy, cz],
      scale: 1.05 + rng() * 0.58,
      rot: rng() * TAU,
      col: ginkgoCols[Math.floor(rng() * ginkgoCols.length)],
    });
  }
  // Golden leaf carpet beneath tree on high terrace & lower bench area
  for (let i = 0; i < 20; i++) {
    const a = rng() * TAU;
    const rr = 0.55 + rng() * 1.6;
    foliage.ginkgo.push({
      pos: [gx + Math.cos(a) * rr, gy + 0.05, gz + Math.sin(a) * rr],
      scale: 0.34 + rng() * 0.14,
      rot: rng() * TAU,
      col: ginkgoCols[i % ginkgoCols.length],
    });
  }
}
