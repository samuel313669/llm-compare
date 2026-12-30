// Main island inverted-cone rock spire, Guardian Statue niche, ancient arch,
// anchor chains, coiling tree roots, crystal clusters, shards & distant silhouettes

import { MeshBuilder } from './mesh.js';
import { WORLD } from './config.js';
import { MAT, TAU, createRng, lerp, v3, m4 } from './math.js';

export function buildTerrain() {
  const mb = new MeshBuilder();
  const rng = createRng(7801);
  const { rx, rz, rockBottomY } = WORLD.mainIsland;
  const depth = Math.abs(rockBottomY);

  // Subtle organic perimeter shaping: flatten slightly at front (+Z) gate, jut slightly back (-Z) reservoir
  const rimWarp = (ang) => {
    const front = Math.max(0, Math.cos(ang));
    const back = Math.max(0, -Math.cos(ang));
    return 1.0 + 0.05 * Math.sin(ang * 3.0) + back * 0.08 - front * 0.02;
  };

  // 1. Main inverted-cone stratified rock body with carved Guardian Statue niche at front (+Z)
  mb.rockCone(0, 0.2, 0, rx, rz, depth, 54, 24, 101, {
    flatTop: true,
    grassCol: [0.43, 0.56, 0.31],
    rockCol: [0.49, 0.44, 0.40],
    mossCol: [0.33, 0.46, 0.27],
    taperPow: 0.72,
    strataAmp: 0.085,
    fissureAmp: 0.13,
    nicheAngle: 0,          // +Z front (facing 6 o'clock!)
    nicheYMin: -25.5,
    nicheYMax: -6.5,
    nicheWidth: 0.28,
    nicheDepth: 7.4,
    rimWarp,
  });

  // Dramatic protruding stratified shoulder boulders ringing upper cliff
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + (rng() - 0.5) * 0.2;
    if (Math.abs(Math.sin(a)) < 0.28 && Math.cos(a) > 0.7) continue; // Keep Guardian niche clear!
    const distR = lerp(0.84, 0.96, rng());
    const bx = Math.sin(a) * rx * distR * 0.92;
    const bz = Math.cos(a) * rz * distR * 0.92;
    const by = -4.0 - rng() * 11.0;
    const sx = 4.2 + rng() * 4.0;
    const sy = 3.2 + rng() * 4.5;
    const sz = 3.5 + rng() * 3.2;
    mb.sphere(bx, by, bz, sx, sy, sz, 7, 5, [0.46 + rng() * 0.07, 0.41 + rng() * 0.06, 0.38 + rng() * 0.05], MAT.ROCK, { aoBot: 0.52, aoTop: 0.9 });
  }

  // 2. Monumental Guardian Statue Niche (+Z front rock face!)
  const nicheZ = 25.0;
  const nicheBaseY = -24.5;
  const stoneWeathered = [0.76, 0.73, 0.67];
  const stoneTrim = [0.85, 0.81, 0.74];
  // Carved stepped plinth shelf projecting forward from cliff
  mb.boxBase(0, nicheBaseY - 2.6, nicheZ + 0.5, 10.6, 2.8, 7.6, [0.52, 0.48, 0.43], MAT.ROCK);
  mb.boxBase(0, nicheBaseY, nicheZ + 1.0, 8.8, 1.4, 6.2, stoneWeathered, MAT.STONE);
  // Deep framing Gothic stone pilasters + tall pointed arch
  mb.boxBase(-4.8, nicheBaseY + 1.0, nicheZ + 1.4, 1.8, 13.8, 4.4, stoneWeathered, MAT.STONE);
  mb.boxBase(4.8, nicheBaseY + 1.0, nicheZ + 1.4, 1.8, 13.8, 4.4, stoneWeathered, MAT.STONE);
  mb.boxBase(0, nicheBaseY + 1.0, nicheZ - 1.6, 9.0, 15.2, 1.4, [0.24, 0.25, 0.29], MAT.ROCK, { aoTop: 0.42, aoBot: 0.35 });
  mb.arch(0, nicheBaseY + 13.4, nicheZ + 1.6, 3.9, 1.75, 4.2, 14, stoneTrim, MAT.STONE, { pointed: true, voussoirs: true, ao: 0.82 });
  // Mossy ledge accents on niche frame
  mb.sphere(-4.6, nicheBaseY + 14.5, nicheZ + 2.8, 1.4, 0.8, 1.0, 6, 4, [0.30, 0.44, 0.26], MAT.FOLIAGE, { aoBot: 0.55 });
  mb.sphere(4.5, nicheBaseY + 11.2, nicheZ + 2.9, 1.2, 0.7, 0.9, 6, 4, [0.31, 0.45, 0.27], MAT.FOLIAGE, { aoBot: 0.55 });
  // Guardian Statue (hooded, massive, both hands resting on long gilded staff!)
  mb.statue(0, nicheBaseY + 1.4, nicheZ + 1.2, 4.05, 0, {
    col: stoneWeathered,
    pedestalH: 0.0,
    withPedestal: false,
    staff: true,
    mat: MAT.STONE,
  });

  // 3. Ancient mid-cliff Archway with deep receding colonnade (front-left cliff face!)
  const archAngle = -0.58; // ~7:15 o'clock facing outward
  const ax = Math.sin(archAngle) * 24.8;
  const az = Math.cos(archAngle) * 23.4;
  const ay = -19.5;
  const archMat = m4.fromTRS(m4.create(), ax, ay, az, 0, archAngle, 0);
  const archLocal = new MeshBuilder();
  archLocal.boxBase(0, -1.6, 0.4, 9.2, 1.6, 7.2, [0.64, 0.60, 0.54], MAT.STONE);
  archLocal.boxBase(0, 0, -4.6, 6.8, 7.8, 1.2, [0.10, 0.12, 0.16], MAT.DARK_IRON, { aoBot: 0.2, aoTop: 0.2 });
  // Outer carved piers & arch
  archLocal.boxBase(-3.6, 0, 1.2, 1.5, 5.4, 3.0, stoneWeathered, MAT.STONE);
  archLocal.boxBase(3.6, 0, 1.2, 1.5, 5.4, 3.0, stoneWeathered, MAT.STONE);
  archLocal.arch(0, 5.0, 1.2, 2.85, 1.35, 3.1, 12, stoneTrim, MAT.STONE, { pointed: false, voussoirs: true, ao: 0.78 });
  // Receding internal ruined colonnade pillars inside tunnel
  for (let k = 0; k < 3; k++) {
    const zOff = -0.3 - k * 1.45;
    archLocal.frustum(-2.05, 0, zOff, 0.36, 0.32, 4.8, 8, [0.68, 0.65, 0.59], MAT.STONE, { aoBot: 0.35, aoTop: 0.65 });
    archLocal.frustum(2.05, 0, zOff, 0.36, 0.32, 4.8, 8, [0.68, 0.65, 0.59], MAT.STONE, { aoBot: 0.35, aoTop: 0.65 });
  }
  // Subtle warm torchlight deep inside archway
  archLocal.sphere(0, 2.6, -2.5, 0.38, 0.52, 0.38, 6, 4, [1.0, 0.72, 0.36], MAT.WARM_GLOW);
  mb.merge(archLocal, archMat);

  // 4. Zigzag cliff-cut stone stairs & suspended wooden catwalk (front-right cliff!)
  const woodOld = [0.46, 0.34, 0.24];
  const ropeCol = [0.56, 0.46, 0.32];
  // Upper landing balcony under front-right wall
  mb.boxBase(17.5, -2.6, 26.8, 6.2, 0.9, 4.0, stoneWeathered, MAT.STONE, { ry: 0.52 });
  mb.stairs([17.5, -2.2, 26.8], [24.0, -8.5, 19.5], 2.0, 12, stoneWeathered, MAT.STONE, { fillUnder: false, parapet: 0.22, parapetH: 0.75 });
  // Mid stone landing
  mb.boxBase(24.0, -9.2, 19.5, 5.2, 1.4, 4.6, stoneWeathered, MAT.STONE, { ry: 0.9 });
  // Second zigzag stone flight toward front
  mb.stairs([23.6, -8.5, 19.5], [14.8, -14.8, 22.8], 1.9, 11, stoneWeathered, MAT.STONE, { fillUnder: false, parapet: 0.2, parapetH: 0.7 });
  // Suspended wooden catwalk wrapping across cliff ledge beneath Guardian niche toward ancient arch
  const catPts = [
    [14.8, -15.0, 22.8],
    [10.8, -17.0, 25.4],
    [6.8, -22.2, 27.6],
    [0.0, -24.4, 29.0],
    [-6.8, -22.6, 26.2],
    [-12.6, -19.8, 21.8],
  ];
  for (let i = 0; i < catPts.length - 1; i++) {
    const a = catPts[i], b = catPts[i + 1];
    const mid = v3.lerp(a, b, 0.5);
    const len = v3.dist(a, b);
    const ry = Math.atan2(b[0] - a[0], b[2] - a[2]);
    const slope = Math.atan2(-(b[1] - a[1]), Math.hypot(b[0] - a[0], b[2] - a[2]));
    // Plank deck
    mb.box(mid[0], mid[1], mid[2], 1.75, 0.26, len + 0.35, woodOld, MAT.WOOD, { ry, rx: slope });
    // Support strut back to rock cliff
    mb.box(mid[0] * 0.88, mid[1] - 1.3, mid[2] * 0.88, 0.34, 3.2, 0.34, woodOld, MAT.WOOD, { rx: 0.35, rz: mid[0] > 0 ? -0.25 : 0.25 });
    // Rope railings posts
    const pA = [a[0] * 1.03, a[1] + 0.1, a[2] * 1.03];
    mb.frustum(pA[0], pA[1], pA[2], 0.08, 0.08, 1.05, 5, woodOld, MAT.WOOD);
  }
  // Catwalk handrail rope
  mb.tube(catPts.map(p => [p[0] * 1.03, p[1] + 0.96, p[2] * 1.03]), 0.055, 5, ropeCol, MAT.WOOD);

  // 5. Giant bottom glowing pale-blue crystal cluster + rock wall fissure clusters (§3)
  const crysCol = [0.48, 0.84, 1.0];
  const crysCore = [0.72, 0.94, 1.0];
  // Main central downward spire cluster (hanging from rock bottom -45 down to -58!)
  const mainCrystals = [
    [[0, -41.5, 0], [0.02, -1, 0.01], 14.5, 2.65, crysCore],
    [[1.8, -40.8, 1.4], [0.22, -1, 0.16], 11.2, 1.85, crysCol],
    [[-2.0, -40.5, 1.2], [-0.26, -1, 0.14], 10.6, 1.75, crysCol],
    [[0.6, -40.2, -2.2], [0.08, -1, -0.25], 11.6, 1.9, crysCol],
    [[-1.6, -39.5, -1.5], [-0.22, -1, -0.22], 9.4, 1.5, crysCore],
    [[3.0, -39.0, -0.4], [0.38, -0.92, -0.08], 8.2, 1.3, crysCol],
    [[-3.1, -38.8, -0.2], [-0.42, -0.90, 0.05], 8.0, 1.25, crysCol],
    [[0.2, -38.5, 2.6], [0.05, -0.88, 0.42], 7.8, 1.2, crysCol],
  ];
  for (const [bPos, dir, len, r, c] of mainCrystals) {
    mb.crystal(bPos, dir, len, r, 6, c, MAT.CRYSTAL);
  }
  // Secondary fissure crystals poking out of mid/lower cliff walls
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * TAU + rng() * 0.25;
    const h = -22 - rng() * 17;
    const frac = Math.abs(h) / depth;
    const rad = rx * Math.pow(Math.max(0.15, 1 - frac), 0.72) * 0.90;
    const bx = Math.sin(ang) * rad;
    const bz = Math.cos(ang) * rad;
    const outDir = [Math.sin(ang) * 0.75, -0.62 - rng() * 0.25, Math.cos(ang) * 0.75];
    mb.crystal([bx, h, bz], outDir, 3.4 + rng() * 4.2, 0.55 + rng() * 0.55, 6, i % 2 === 0 ? crysCol : crysCore, MAT.CRYSTAL);
    mb.crystal([bx + 0.6, h + 0.4, bz - 0.5], [outDir[0] + 0.2, outDir[1] + 0.25, outDir[2]], 2.1 + rng() * 2.2, 0.35 + rng() * 0.25, 5, crysCol, MAT.CRYSTAL);
  }

  // 6. Two massive ancient anchor chains plunging into clouds + coiling tree roots (§3)
  const chainIron = [0.24, 0.23, 0.25];
  const rootCol = [0.36, 0.27, 0.19];
  const chainAnchors = [
    { start: [-19.5, -16.0, 14.5], drift: [-3.2, -3.6], sway: 1.6 },
    { start: [20.0, -15.5, 15.0], drift: [3.6, -2.8], sway: -1.4 },
  ];
  for (const ch of chainAnchors) {
    // Heavy stone/iron shackle bracket embedded in cliff
    mb.box(ch.start[0], ch.start[1], ch.start[2], 3.2, 3.0, 3.2, stoneWeathered, MAT.STONE, { ry: 0.4 });
    mb.torus(ch.start[0], ch.start[1] - 0.8, ch.start[2], 1.35, 0.38, 12, 7, chainIron, MAT.DARK_IRON, { rx: Math.PI * 0.5 });

    // Interlocking giant oval chain links disappearing past cloudBaseY - 12
    const links = 19;
    const linkPts = [];
    for (let i = 0; i < links; i++) {
      const t = i / (links - 1);
      const px = ch.start[0] + ch.drift[0] * t * t + Math.sin(t * 2.4) * ch.sway * 0.35;
      const py = ch.start[1] - 1.2 - i * 2.65;
      const pz = ch.start[2] + ch.drift[1] * t * t + Math.cos(t * 2.1) * 0.6;
      linkPts.push([px, py, pz]);
      const ry = (i % 2) * (Math.PI * 0.5) + i * 0.12;
      mb.torus(px, py, pz, 1.15, 0.34, 12, 6, chainIron, MAT.DARK_IRON, {
        rx: Math.PI * 0.5,
        ry,
        sx: 0.82,
        sy: 1.0,
        sz: 1.32,
      });
    }
    // Gnarled ancient tree roots bursting from rock fissures and coiling down the upper anchor chain
    for (let r = 0; r < 3; r++) {
      const pts = [];
      for (let k = 0; k < 14; k++) {
        const u = k / 13;
        const idx = Math.min(linkPts.length - 1, Math.floor(u * 8));
        const base = linkPts[idx];
        const spiral = u * TAU * 2.3 + r * (TAU / 3);
        const rad = lerp(2.2, 0.9, u);
        pts.push([
          base[0] + Math.cos(spiral) * rad * (1 - u * 0.2),
          base[1] + lerp(3.4, -4.0, u),
          base[2] + Math.sin(spiral) * rad * (1 - u * 0.2),
        ]);
      }
      mb.tube(pts, (t) => lerp(0.55, 0.14, t), 6, rootCol, MAT.WOOD, { ao: 0.72 });
    }
  }

  // Hanging moss vines draping along upper cliff rim
  for (let i = 0; i < 38; i++) {
    const a = (i / 38) * TAU + (rng() - 0.5) * 0.12;
    if (Math.abs(Math.sin(a)) < 0.24 && Math.cos(a) > 0.75) continue;
    const vx = Math.sin(a) * rx * 0.97;
    const vz = Math.cos(a) * rz * 0.97;
    const len = 4.5 + rng() * 11.5;
    const pts = [];
    for (let k = 0; k <= 5; k++) {
      const t = k / 5;
      pts.push([vx + Math.sin(a) * (0.4 + Math.sin(t * 4) * 0.22), -0.4 - t * len, vz + Math.cos(a) * (0.4 + Math.sin(t * 4) * 0.22)]);
    }
    mb.tube(pts, (t) => lerp(0.32, 0.08, t), 5, [0.24 + rng() * 0.08, 0.42 + rng() * 0.10, 0.22], MAT.FOLIAGE, {
      windFn: (t) => t * 0.75,
    });
  }

  // 7. Dynamic floating rock shards orbiting slowly around main spire (§3 & §14.1)
  const shards = [];
  for (let i = 0; i < 38; i++) {
    const sMesh = new MeshBuilder();
    const ang = (i / 38) * TAU + rng() * 0.35;
    const rad = lerp(24, 58, rng());
    const y = lerp(-40, 2, rng());
    const sx = 0.8 + rng() * 2.2;
    const sy = 1.0 + rng() * 3.0;
    const sz = 0.8 + rng() * 2.1;
    sMesh.rockCone(0, sy * 0.45, 0, sx, sz, sy, 7, 4, 500 + i, {
      flatTop: true,
      grassCol: [0.38, 0.50, 0.28],
      rockCol: [0.49, 0.44, 0.40],
      mossCol: [0.34, 0.45, 0.28],
      taperPow: 0.9,
      strataAmp: 0.1,
      fissureAmp: 0.22,
    });
    if (i % 5 === 0) {
      sMesh.crystal([0, -sy * 0.52, 0], [0, -1, 0], 1.6 + rng() * 1.4, 0.38, 5, crysCol, MAT.CRYSTAL);
    }
    shards.push({
      built: sMesh.build(),
      basePos: [Math.sin(ang) * rad, y, Math.cos(ang) * rad],
      bobAmp: 0.6 + rng() * 1.1,
      bobSpeed: 0.35 + rng() * 0.45,
      rotSpeed: (rng() > 0.5 ? 1 : -1) * (0.08 + rng() * 0.18),
      phase: rng() * TAU,
      tilt: (rng() - 0.5) * 0.28,
    });
  }

  // 8. Three distant silhouetted floating islands (§11 aerial perspective!)
  const distCol = [0.42, 0.48, 0.58];
  const distSpire = [0.50, 0.56, 0.66];
  for (let i = 0; i < WORLD.distantIslands.length; i++) {
    const di = WORLD.distantIslands[i];
    mb.rockCone(di.pos[0], di.pos[1], di.pos[2], di.r, di.r * 0.86, di.h, 14, 7, 900 + i, {
      flatTop: true,
      grassCol: distCol,
      rockCol: [0.38, 0.43, 0.54],
      mossCol: distCol,
      taperPow: 0.85,
      strataAmp: 0.1,
      fissureAmp: 0.18,
    });
    // Faint castle spire silhouettes atop distant islands
    mb.frustum(di.pos[0], di.pos[1], di.pos[2], di.r * 0.32, di.r * 0.22, 18, 8, distSpire, MAT.STONE);
    mb.frustum(di.pos[0], di.pos[1] + 18, di.pos[2], di.r * 0.22, 0.6, 26, 8, distSpire, MAT.COPPER);
    for (let s = 0; s < di.spires; s++) {
      const a = (s / di.spires) * TAU + i;
      const sx = di.pos[0] + Math.cos(a) * di.r * 0.55;
      const sz = di.pos[2] + Math.sin(a) * di.r * 0.52;
      const sh = 10 + (s % 3) * 8;
      mb.frustum(sx, di.pos[1], sz, 3.6, 2.8, sh, 6, distSpire, MAT.STONE);
      mb.frustum(sx, di.pos[1] + sh, sz, 3.1, 0.3, sh * 0.8, 6, distSpire, MAT.COPPER);
    }
  }

  return { staticMesh: mb.build(), shards };
}
