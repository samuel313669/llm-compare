// Main island walls, bastions, main gate, cantilevered overlooks, lower town houses,
// workshops (blacksmith w/ smoke, bakery), market square w/ fountain, canal,
// academy cloister & lower clock tower, hanging gardens, cypress & olive trees

import { MeshBuilder } from './mesh.js';
import { WORLD } from './config.js';
import { MAT, TAU, createRng, lerp } from './math.js';

export function buildCity() {
  const mb = new MeshBuilder();
  const rng = createRng(7802);

  const whiteStone = [0.92, 0.89, 0.82];
  const creamStone = [0.89, 0.82, 0.70];
  const warmPlaster = [0.94, 0.88, 0.76];
  const copperGreen = [0.34, 0.60, 0.56];
  const terracotta = [0.74, 0.39, 0.28];
  const terracottaAlt = [0.68, 0.34, 0.24];
  const gold = [0.90, 0.74, 0.38];
  const woodDark = [0.40, 0.29, 0.20];
  const flagAzure = [0.22, 0.44, 0.70];
  const flagGold = [0.88, 0.68, 0.28];
  const flagCrimson = [0.70, 0.26, 0.24];

  const { rx, rz } = WORLD.mainIsland;
  const wallR = 30.8;

  // Lower town base terraces (outer ring y=1.5, inner academy ring y=6.4)
  mb.frustum(0, -0.5, 0, rx * 0.96, rx * 0.94, 2.0, 48, [0.82, 0.78, 0.70], MAT.STONE, { uvU: 8, uvV: 0.5, aoBot: 0.72 });
  // Inner retaining wall & academy terrace rising smoothly around cathedral
  mb.frustum(0, 1.5, -1.0, 21.8, 21.2, 4.9, 40, whiteStone, MAT.STONE, { uvU: 7, uvV: 1.4, aoBot: 0.68, aoTop: 0.98 });
  mb.frustum(0, 6.2, -1.0, 21.6, 21.6, 0.35, 40, [0.86, 0.82, 0.74], MAT.STONE, { uvU: 8, uvV: 0.2 });

  // Outer perimeter city walls with merlons, walkway, buttresses, round bastion towers
  const wallSegs = 28;
  const towerAngles = new Set([0, 3, 6, 9, 12, 16, 19, 22, 25]);
  for (let i = 0; i < wallSegs; i++) {
    const a0 = (i / wallSegs) * TAU;
    const a1 = ((i + 1) / wallSegs) * TAU;
    const aMid = (a0 + a1) * 0.5;
    // Leave clean opening at Main Gate (front +Z: ang ~ 0 / TAU)
    const isGate = Math.abs(Math.sin(aMid)) < 0.22 && Math.cos(aMid) > 0.88;
    // Leave clean bridge portal gaps at airship (8 o'clock ~ -1.05 rad), monastery (10 o'clock ~ -2.09), belltower (2 o'clock ~ 2.09), ruins (4 o'clock ~ 1.05)
    const x0 = Math.sin(a0) * wallR, z0 = Math.cos(a0) * (wallR * 0.94);
    const x1 = Math.sin(a1) * wallR, z1 = Math.cos(a1) * (wallR * 0.94);
    const xm = (x0 + x1) * 0.5, zm = (z0 + z1) * 0.5;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ry = Math.atan2(x1 - x0, z1 - z0) + Math.PI * 0.5;

    if (!isGate) {
      // Lower curtain wall + buttresses
      mb.boxBase(xm, 0.0, zm, 2.3, 6.6, len + 0.5, whiteStone, MAT.STONE, { ry, aoBot: 0.72, aoTop: 1.0 });
      // Parapet crenellations / merlons
      const merlons = 3;
      for (let m = 0; m < merlons; m++) {
        const t = (m + 0.5) / merlons;
        const mx = lerp(x0, x1, t) + Math.sin(aMid) * 0.72;
        const mz = lerp(z0, z1, t) + Math.cos(aMid) * 0.72;
        mb.boxBase(mx, 6.6, mz, 0.85, 1.05, 1.05, whiteStone, MAT.STONE, { ry });
      }
      // Exterior sloped stone buttress pier
      if (i % 2 === 0) {
        mb.boxBase(xm + Math.sin(aMid) * 1.45, -1.2, zm + Math.cos(aMid) * 1.45, 1.3, 6.2, 1.15, creamStone, MAT.STONE, { ry });
      }
    }

    // Round corner bastion towers with verdigris conical roofs & fluttering banners (§4)
    if (towerAngles.has(i) && !isGate && i !== 0) {
      const tx = Math.sin(a0) * (wallR + 0.65);
      const tz = Math.cos(a0) * (wallR * 0.94 + 0.65);
      mb.frustum(tx, -2.5, tz, 3.05, 2.85, 12.2, 14, whiteStone, MAT.STONE, { uvU: 3, uvV: 2.5, aoBot: 0.68 });
      // Machicolation crown ring
      mb.frustum(tx, 9.5, tz, 2.9, 3.35, 0.9, 14, creamStone, MAT.STONE);
      mb.frustum(tx, 10.4, tz, 3.35, 3.35, 1.3, 14, whiteStone, MAT.STONE);
      // Narrow glowing tower slit windows
      for (let w = 0; w < 3; w++) {
        const wa = a0 + (w - 1) * 0.6;
        mb.box(tx + Math.sin(wa) * 2.9, 6.4, tz + Math.cos(wa) * 2.9, 0.45, 1.3, 0.25, [1.0, 0.84, 0.52], MAT.WARM_GLOW, { ry: wa });
      }
      // Verdigris conical roof + gilded finial + banner
      mb.frustum(tx, 11.7, tz, 3.7, 0.14, 5.2, 14, copperGreen, MAT.COPPER, { uvU: 3, uvV: 2 });
      mb.sphere(tx, 17.0, tz, 0.28, 0.35, 0.28, 8, 6, gold, MAT.GOLD);
      mb.flag(tx, 17.0, tz, 3.1, 2.4, 1.05, i % 2 === 0 ? flagAzure : flagCrimson, a0 + 0.4);
    }
  }

  // Inner wall access stairs & horse ramp inside perimeter
  mb.stairs([10, 1.5, 26.8], [17, 6.4, 24.5], 2.2, 10, creamStone, MAT.STONE, { fillUnder: true });
  mb.stairs([-10, 1.5, -26.8], [-16, 6.4, -24.5], 2.2, 10, creamStone, MAT.STONE, { fillUnder: true });

  // Monumental Front Main Gate (+Z, ~6 o'clock!)
  const gateZ = 29.8;
  // Twin tall bastion gate towers
  for (const sgn of [-1, 1]) {
    const gx = sgn * 6.4;
    mb.frustum(gx, -1.8, gateZ + 0.6, 3.3, 3.0, 14.5, 16, whiteStone, MAT.STONE, { aoBot: 0.7 });
    mb.frustum(gx, 12.6, gateZ + 0.6, 3.05, 3.55, 0.9, 16, creamStone, MAT.STONE);
    mb.frustum(gx, 13.5, gateZ + 0.6, 3.55, 3.55, 1.5, 16, whiteStone, MAT.STONE);
    mb.frustum(gx, 15.0, gateZ + 0.6, 3.85, 0.14, 6.2, 16, copperGreen, MAT.COPPER);
    mb.sphere(gx, 21.3, gateZ + 0.6, 0.32, 0.42, 0.32, 8, 6, gold, MAT.GOLD);
    mb.flag(gx, 21.4, gateZ + 0.6, 3.6, 3.0, 1.3, flagAzure, 0.35 + sgn * 0.12);
    // Warm gate tower arrow windows
    mb.box(gx, 8.2, gateZ + 3.65, 0.55, 1.6, 0.3, [1.0, 0.85, 0.54], MAT.WARM_GLOW);
  }
  // Gatehouse bridge lintel & sculpted relief crest
  mb.boxBase(0, 7.6, gateZ + 0.4, 9.6, 4.4, 5.2, whiteStone, MAT.STONE);
  mb.boxBase(-3.9, 1.4, gateZ + 0.4, 2.2, 6.4, 5.4, creamStone, MAT.STONE);
  mb.boxBase(3.9, 1.4, gateZ + 0.4, 2.2, 6.4, 5.4, creamStone, MAT.STONE);
  mb.arch(0, 5.1, gateZ + 2.8, 2.8, 1.25, 1.8, 14, creamStone, MAT.STONE, { pointed: true, voussoirs: true });
  // Carved golden relief sun emblem above gate lintel
  mb.torus(0, 10.1, gateZ + 3.12, 1.1, 0.14, 16, 6, gold, MAT.GOLD, { rx: Math.PI * 0.5 });
  mb.sphere(0, 10.1, gateZ + 3.16, 0.42, 0.42, 0.2, 10, 6, gold, MAT.GOLD);
  mb.boxBase(0, 12.0, gateZ + 2.5, 10.4, 1.0, 1.0, whiteStone, MAT.STONE);
  // Half-open heavy oak/bronze gates inside tunnel
  mb.boxBase(-2.15, 1.5, gateZ + 0.8, 1.8, 5.6, 0.36, woodDark, MAT.WOOD, { ry: -0.78 });
  mb.boxBase(2.15, 1.5, gateZ + 0.8, 1.8, 5.6, 0.36, woodDark, MAT.WOOD, { ry: 0.72 });
  // Stepped forecourt terrace projecting past Main Gate
  mb.boxBase(0, -1.5, gateZ + 5.6, 9.8, 2.9, 6.2, whiteStone, MAT.STONE);
  mb.stairs([0, 1.4, gateZ + 2.4], [0, 0.2, gateZ + 8.8], 6.4, 6, creamStone, MAT.STONE, { fillUnder: true });
  mb.lampPost(-3.9, 1.4, gateZ + 7.6, 2.8);
  mb.lampPost(3.9, 1.4, gateZ + 7.6, 2.8);

  // Two cantilevered circular viewing balconies projecting from city wall (§4)
  const balconies = [
    { ang: 0.58, y: 5.4 },   // front-right overlook
    { ang: -0.52, y: 5.4 },  // front-left overlook
  ];
  for (const b of balconies) {
    const bx = Math.sin(b.ang) * (wallR + 3.2);
    const bz = Math.cos(b.ang) * (wallR * 0.94 + 3.2);
    // Inverted corbel stone cone supporting balcony
    mb.frustum(bx, b.y - 3.6, bz, 0.65, 3.6, 3.6, 12, creamStone, MAT.STONE, { aoBot: 0.62 });
    mb.frustum(bx, b.y, bz, 3.9, 3.9, 0.45, 16, whiteStone, MAT.STONE);
    // Circular railing posts
    for (let k = 0; k < 9; k++) {
      const a = b.ang - 1.15 + (k / 8) * 2.3;
      mb.frustum(bx + Math.sin(a) * 3.55, b.y + 0.45, bz + Math.cos(a) * 3.55, 0.14, 0.12, 0.95, 6, whiteStone, MAT.STONE);
    }
    mb.torus(bx, b.y + 1.42, bz, 3.55, 0.13, 16, 6, creamStone, MAT.STONE, { arc: 2.3, ry: -b.ang + Math.PI * 0.5 - 1.15 });
    // Stone bench inside overlook
    mb.boxBase(bx, b.y + 0.45, bz, 2.4, 0.48, 0.68, creamStone, MAT.STONE, { ry: b.ang });
  }

  // Helper to construct a charming 2-3 story Mediterranean/Citadel town house
  function addHouse(hx, hy, hz, w, d, h, ry, useCopper = false, opts = {}) {
    const wallC = rng() > 0.45 ? whiteStone : warmPlaster;
    const roofC = useCopper ? copperGreen : (rng() > 0.4 ? terracotta : terracottaAlt);
    const roofM = useCopper ? MAT.COPPER : MAT.TERRACOTTA;
    mb.boxBase(hx, hy, hz, w, h, d, wallC, MAT.STONE, { ry, aoBot: 0.68, aoTop: 1.0 });
    // Stone cornice band
    mb.boxBase(hx, hy + h - 0.16, hz, w + 0.36, 0.24, d + 0.36, creamStone, MAT.STONE, { ry });
    mb.gableRoof(hx, hy + h, hz, w, d, h * 0.42 + 0.55, roofC, roofM, { ry, overhang: 0.34, wallCol: wallC, wallMat: MAT.STONE });
    // Chimney
    const cx = hx + Math.cos(ry) * (w * 0.26);
    const cz = hz - Math.sin(ry) * (w * 0.26);
    mb.boxBase(cx, hy + h + 0.2, cz, 0.62, h * 0.45 + 1.15, 0.62, creamStone, MAT.STONE, { ry });
    // Dormer window on larger houses
    if (w > 3.8 && rng() > 0.25) {
      mb.boxBase(hx + Math.sin(ry) * (d * 0.3), hy + h + 0.25, hz + Math.cos(ry) * (d * 0.3), 1.15, 1.1, 1.25, wallC, MAT.STONE, { ry });
      mb.box(hx + Math.sin(ry) * (d * 0.3 + 0.63), hy + h + 0.78, hz + Math.cos(ry) * (d * 0.3 + 0.63), 0.55, 0.65, 0.12, [1.0, 0.85, 0.54], MAT.WARM_GLOW, { ry });
    }
    // Small front balcony & glowing windows
    const fx = Math.sin(ry), fz = Math.cos(ry);
    const rows = h > 4.2 ? 2 : 1;
    for (let r = 0; r < rows; r++) {
      const wy = hy + 1.65 + r * 2.15;
      mb.box(hx + fx * (d * 0.5 + 0.06), wy, hz + fz * (d * 0.5 + 0.06), Math.min(0.85, w * 0.22), 1.05, 0.14, [1.0, 0.82, 0.48], MAT.WARM_GLOW, { ry });
      if (r === 1 && opts.balcony !== false && rng() > 0.35) {
        mb.boxBase(hx + fx * (d * 0.5 + 0.42), wy - 0.68, hz + fz * (d * 0.5 + 0.42), 1.8, 0.2, 0.85, woodDark, MAT.WOOD, { ry });
        mb.boxBase(hx + fx * (d * 0.5 + 0.78), wy - 0.48, hz + fz * (d * 0.5 + 0.78), 1.8, 0.62, 0.12, woodDark, MAT.WOOD, { ry });
      }
    }
    return { chimneyTop: [cx, hy + h + h * 0.45 + 1.38, cz] };
  }

  // Lower Town Outer Ring: Houses lining curved street while leaving Market Square (-14, 19) & Grand Stair corridor clear!
  const smokePositions = [];
  const houseSpots = [
    // Front-left market border & avenue
    [-22.5, 1.5, 13.0, 4.2, 3.6, 5.2, 1.0, false],
    [-24.2, 1.5, 7.2, 3.8, 3.5, 4.4, 1.3, true],
    [-25.0, 1.5, 0.8, 4.5, 3.8, 5.6, 1.55, false],
    [-24.4, 1.5, -5.8, 4.1, 3.6, 4.8, 1.85, true],
    [-22.4, 1.5, -12.0, 4.0, 3.4, 5.2, 2.15, false],
    [-19.2, 1.5, -17.6, 4.4, 3.6, 5.0, 2.45, false],
    [-13.5, 1.5, -22.2, 3.8, 3.5, 4.6, 2.8, true],
    // Back-right & East quarter
    [12.5, 1.5, -22.0, 4.2, 3.6, 5.0, -2.75, false],
    [18.8, 1.5, -17.8, 4.4, 3.6, 5.4, -2.35, true],
    [22.6, 1.5, -11.5, 4.0, 3.5, 4.8, -2.05, false],
    [24.8, 1.5, -4.8, 4.5, 3.8, 5.8, -1.75, false],
    [24.8, 1.5, 2.2, 4.0, 3.5, 4.8, -1.5, true],
    [23.2, 1.5, 8.8, 4.3, 3.6, 5.2, -1.2, false],
    [20.2, 1.5, 15.2, 3.9, 3.6, 4.6, -0.88, false],
    [14.2, 1.5, 21.8, 4.4, 3.8, 5.5, -0.45, true],
    // Inner flank houses tucked carefully clear of Grand Stairs & Canal
    [-19.5, 1.5, 20.6, 3.8, 3.4, 4.5, 0.72, false],
    [-8.5, 1.5, 24.4, 3.4, 3.2, 4.2, 0.35, false],
    [8.6, 1.5, 24.2, 3.6, 3.2, 4.4, -0.35, false],
  ];
  for (let i = 0; i < houseSpots.length; i++) {
    const [hx, hy, hz, w, d, h, ry, useCu] = houseSpots[i];
    const info = addHouse(hx, hy, hz, w, d, h, ry, useCu);
    if (i === 1) {
      // Blacksmith Workshop! Porch, glowing forge hearth, hanging anvil sign, animated chimney smoke!
      smokePositions.push(info.chimneyTop);
      mb.boxBase(hx + 2.1, hy, hz + 1.0, 1.8, 2.1, 2.4, woodDark, MAT.WOOD, { ry });
      mb.boxBase(hx + 2.6, hy + 1.6, hz + 2.1, 0.9, 0.65, 0.14, [0.30, 0.30, 0.34], MAT.DARK_IRON, { ry });
      mb.box(hx + 1.95, hy + 0.85, hz + 1.0, 0.8, 0.75, 0.8, [1.0, 0.45, 0.16], MAT.WARM_GLOW);
    }
    if (i === 15) {
      // Bakery! Warm striped awning & bread baskets by front door
      mb.boxBase(hx + 0.9, hy + 2.2, hz + 2.0, 2.6, 0.16, 1.2, flagCrimson, MAT.FLAG, { ry: 0.72, rx: 0.25 });
      mb.frustum(hx + 1.4, hy, hz + 2.2, 0.42, 0.48, 0.48, 8, [0.76, 0.56, 0.34], MAT.WOOD);
      mb.frustum(hx + 0.6, hy, hz + 2.5, 0.36, 0.42, 0.42, 8, [0.82, 0.62, 0.32], MAT.WOOD);
    }
  }

  // Market Square (front-left Lower Town at (-14.2, 1.5, 19.2)): stalls, colorful awnings, fountain!
  const mx = -14.2, mz = 19.2;
  mb.frustum(mx, 1.5, mz, 5.4, 5.4, 0.18, 20, [0.88, 0.84, 0.76], MAT.STONE);
  // Central Fountain
  mb.frustum(mx, 1.65, mz, 1.85, 1.95, 0.68, 16, whiteStone, MAT.STONE);
  mb.frustum(mx, 1.65, mz, 0.38, 0.26, 2.15, 10, creamStone, MAT.STONE);
  mb.frustum(mx, 3.3, mz, 0.25, 0.95, 0.42, 12, whiteStone, MAT.STONE);
  // Market Stalls with colorful awnings, fruit/cloth/pottery wares
  const awningCols = [flagCrimson, flagAzure, flagGold, [0.28, 0.62, 0.56], [0.76, 0.46, 0.28]];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.35;
    const sx = mx + Math.cos(a) * 4.4;
    const sz = mz + Math.sin(a) * 4.4;
    const ry = -a + Math.PI * 0.5;
    mb.boxBase(sx, 1.65, sz, 2.4, 0.95, 1.15, woodDark, MAT.WOOD, { ry });
    for (const ps of [-1.05, 1.05]) {
      mb.frustum(sx + Math.cos(ry) * ps, 1.65, sz - Math.sin(ry) * ps, 0.08, 0.07, 2.35, 6, woodDark, MAT.WOOD);
    }
    mb.boxBase(sx, 3.85, sz, 2.65, 0.14, 1.65, awningCols[i], MAT.FLAG, { ry, rx: 0.22 });
    // Fruit, cloth bolts & clay pottery jars on stall counter
    mb.sphere(sx - 0.55, 2.75, sz, 0.28, 0.24, 0.28, 7, 5, i % 2 === 0 ? [0.92, 0.44, 0.18] : [0.86, 0.72, 0.22], MAT.STONE);
    mb.frustum(sx + 0.5, 2.6, sz, 0.22, 0.18, 0.48, 8, terracotta, MAT.TERRACOTTA);
  }
  mb.lampPost(mx + 3.2, 1.65, mz + 3.4, 2.8);
  mb.lampPost(mx - 3.6, 1.65, mz + 2.8, 2.8);

  // Small stone arch bridges crossing the curved Lower Town Canal (at R ≈ 22.6..24.4)
  for (const ang of [1.2, 2.3, -1.35, -2.35]) {
    const bx = Math.sin(ang) * 23.0;
    const bz = Math.cos(ang) * 22.2;
    mb.boxBase(bx, 1.5, bz, 3.6, 0.45, 2.4, creamStone, MAT.STONE, { ry: ang });
    mb.arch(bx, 0.9, bz, 1.35, 0.35, 2.2, 8, whiteStone, MAT.STONE, { ry: ang + Math.PI * 0.5 });
  }

  // Over-street archway spanning main street entering from front gate toward market
  mb.boxBase(-5.2, 1.5, 23.0, 1.2, 4.4, 1.2, whiteStone, MAT.STONE);
  mb.arch(-7.0, 4.4, 22.6, 1.85, 0.75, 1.4, 10, whiteStone, MAT.STONE, { ry: 0.25, pointed: true });

  // Inner Terrace (y=6.4): Academy Cloister & Lower Town Clock Tower (§5.2)
  // Academy Cloister at front-right (14.2, 6.4, 10.6)
  const acX = 14.2, acZ = 10.6;
  mb.boxBase(acX, 6.4, acZ, 8.8, 0.22, 8.8, [0.34, 0.52, 0.28], MAT.FOLIAGE); // lush courtyard lawn
  // Cloister arcade surrounding courtyard
  const sideOff = 4.4;
  for (let s = 0; s < 4; s++) {
    const ry = (s * Math.PI) / 2;
    const cx = acX + Math.sin(ry) * sideOff;
    const cz = acZ + Math.cos(ry) * sideOff;
    // Outer gallery roof & back wall
    mb.boxBase(cx, 6.4, cz, 8.8, 0.25, 2.0, creamStone, MAT.STONE, { ry });
    mb.boxBase(cx + Math.sin(ry) * 0.85, 6.4, cz + Math.cos(ry) * 0.85, 8.8, 3.6, 0.45, whiteStone, MAT.STONE, { ry });
    mb.boxBase(cx, 9.8, cz, 9.2, 0.45, 2.35, copperGreen, MAT.COPPER, { ry });
    // Columns along inner cloister face
    for (let k = -2; k <= 2; k++) {
      const lx = cx - Math.sin(ry) * 0.72 + Math.cos(ry) * (k * 1.65);
      const lz = cz - Math.cos(ry) * 0.72 - Math.sin(ry) * (k * 1.65);
      mb.frustum(lx, 6.6, lz, 0.19, 0.16, 3.15, 8, whiteStone, MAT.STONE);
    }
  }
  // Courtyard sundial & grand olive tree
  mb.frustum(acX - 1.4, 6.6, acZ + 1.4, 0.5, 0.35, 1.05, 8, whiteStone, MAT.STONE);
  mb.frustum(acX - 1.4, 7.65, acZ + 1.4, 0.58, 0.58, 0.12, 12, gold, MAT.GOLD);
  mb.oliveTree(acX + 1.3, 6.6, acZ - 0.8, 5.2, 2.4, 0.1, rng);

  // Lower Town Clock Tower (high landmark beside academy, rising to y=26.5!)
  const ctX = 19.2, ctZ = 4.2;
  mb.boxBase(ctX, 6.4, ctZ, 4.4, 13.0, 4.4, whiteStone, MAT.STONE, { aoBot: 0.72 });
  mb.boxBase(ctX, 14.0, ctZ, 4.8, 0.45, 4.8, creamStone, MAT.STONE);
  // Four ornate Roman-numeral clock faces (full [0..1] UV!)
  for (let f = 0; f < 4; f++) {
    const a = (f * Math.PI) / 2;
    mb.box(ctX + Math.sin(a) * 2.30, 16.4, ctZ + Math.cos(a) * 2.30, 2.2, 2.2, 0.16, [1, 1, 1], MAT.CLOCK, { ry: a, uvScale: 1 / 2.2 });
  }
  // Open belfry room with corner pillars & visible bronze bell
  mb.boxBase(ctX, 19.2, ctZ, 4.7, 0.45, 4.7, creamStone, MAT.STONE);
  for (const sx of [-1.7, 1.7]) {
    for (const sz of [-1.7, 1.7]) {
      mb.boxBase(ctX + sx, 19.65, ctZ + sz, 0.65, 3.6, 0.65, whiteStone, MAT.STONE);
    }
  }
  mb.frustum(ctX, 20.6, ctZ, 0.92, 0.34, 1.35, 12, [0.76, 0.58, 0.28], MAT.BRONZE);
  // Copper spire roof
  mb.boxBase(ctX, 23.25, ctZ, 4.8, 0.55, 4.8, creamStone, MAT.STONE);
  mb.frustum(ctX, 23.8, ctZ, 2.95, 0.12, 5.8, 8, copperGreen, MAT.COPPER, { phase: Math.PI / 8 });
  mb.sphere(ctX, 29.7, ctZ, 0.24, 0.32, 0.24, 8, 5, gold, MAT.GOLD);

  // Opposite inner terrace scholar hall (left side symmetrical massing!)
  addHouse(-14.6, 6.4, 9.6, 6.8, 5.0, 5.8, 0.42, true);
  addHouse(-15.8, 6.4, -2.5, 6.4, 4.6, 5.2, 1.45, false);
  addHouse(15.2, 6.4, -9.8, 6.2, 4.4, 5.4, -2.15, true);

  // Hanging Gardens draped along inner terrace retaining wall + flower clusters (§5.3)
  const flowerCols = [[0.86, 0.38, 0.44], [0.94, 0.72, 0.30], [0.64, 0.48, 0.84], [0.92, 0.86, 0.52]];
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * TAU;
    // Keep front Grand Stairs & back Reservoir open
    if (Math.abs(Math.sin(a)) < 0.25 && Math.cos(a) > 0.8) continue;
    if (Math.abs(Math.sin(a)) < 0.28 && Math.cos(a) < -0.8) continue;
    const gx = Math.sin(a) * 21.5;
    const gz = Math.cos(a) * 21.5 - 1.0;
    const vineLen = 2.2 + rng() * 3.2;
    mb.tube(
      [[gx, 6.4, gz], [gx * 1.02, 6.4 - vineLen * 0.5, gz * 1.02], [gx * 1.01, 6.4 - vineLen, gz * 1.01]],
      (t) => lerp(0.32, 0.14, t), 5, [0.22, 0.46, 0.22], MAT.FOLIAGE, { windFn: (t) => t * 0.6 }
    );
    mb.sphere(gx * 1.02, 6.25, gz * 1.02, 0.62, 0.45, 0.58, 6, 4, flowerCols[i % flowerCols.length], MAT.FOLIAGE, { wind: 0.25 });
  }

  // Rows of Mediterranean cypress trees & olive trees framing terraces (§5.3)
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU + 0.16;
    if (Math.abs(Math.sin(a)) < 0.26 && Math.cos(a) > 0.8) continue;
    if (Math.abs(Math.sin(a)) < 0.30 && Math.cos(a) < -0.8) continue;
    const tx = Math.sin(a) * 19.6;
    const tz = Math.cos(a) * 19.6 - 1.0;
    mb.cypress(tx, 6.4, tz, 4.6 + rng() * 2.0, 0.58 + rng() * 0.16, rng() - 0.5, i);
  }
  const oliveSpots = [
    [-21.2, 1.5, 17.5], [-10.0, 1.5, 14.5], [10.8, 1.5, 17.6],
    [22.4, 1.5, 13.5], [-21.5, 1.5, -2.5], [22.2, 1.5, -15.5],
    [-9.2, 6.4, -14.8], [10.6, 6.4, -14.2],
  ];
  for (const [ox, oy, oz] of oliveSpots) {
    mb.oliveTree(ox, oy, oz, 3.8 + rng() * 1.1, 1.7 + rng() * 0.4, rng() - 0.5, rng);
  }

  return { staticMesh: mb.build(), smokePositions };
}
