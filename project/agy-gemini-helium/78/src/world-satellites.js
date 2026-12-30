// All 6 distinct satellite islands + 4 floating crag islets with tree/gazebo/shrine

import { MeshBuilder } from './mesh.js';
import { WORLD } from './config.js';
import { MAT, TAU, createRng, lerp } from './math.js';

function addSatelliteRock(mb, pos, radius, depth, seed, rng) {
  mb.rockCone(pos[0], pos[1], pos[2], radius, radius * 0.94, depth, 24, 12, seed, {
    flatTop: true,
    grassCol: [0.42, 0.56, 0.30],
    rockCol: [0.49, 0.44, 0.40],
    mossCol: [0.34, 0.47, 0.27],
    taperPow: 0.78,
    strataAmp: 0.09,
    fissureAmp: 0.16,
  });
  // Small glowing bottom crystal cluster or hanging roots
  const crys = [0.48, 0.84, 1.0];
  mb.crystal([pos[0], pos[1] - depth + 2.5, pos[2]], [0.05, -1, 0.04], 5.6 + rng() * 2.5, 1.05, 6, crys, MAT.CRYSTAL);
  mb.crystal([pos[0] + 1.1, pos[1] - depth + 3.8, pos[2] - 0.6], [0.28, -0.94, -0.18], 3.8, 0.7, 5, crys, MAT.CRYSTAL);
  mb.crystal([pos[0] - 1.0, pos[1] - depth + 4.0, pos[2] + 0.8], [-0.26, -0.95, 0.22], 3.4, 0.65, 5, crys, MAT.CRYSTAL);
  // Hanging vines around rim
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + rng() * 0.3;
    const vx = pos[0] + Math.sin(a) * radius * 0.94;
    const vz = pos[2] + Math.cos(a) * radius * 0.90;
    const len = 3.2 + rng() * 4.5;
    mb.tube(
      [[vx, pos[1] - 0.2, vz], [vx, pos[1] - len * 0.5, vz], [vx + Math.sin(a) * 0.35, pos[1] - len, vz + Math.cos(a) * 0.35]],
      (t) => lerp(0.22, 0.07, t), 5, [0.25, 0.44, 0.22], MAT.FOLIAGE, { windFn: (t) => t * 0.65 }
    );
  }
}

export function buildSatellites() {
  const mb = new MeshBuilder();
  const rng = createRng(7804);

  const whiteStone = [0.92, 0.89, 0.82];
  const cream = [0.89, 0.82, 0.70];
  const copper = [0.33, 0.61, 0.56];
  const terracotta = [0.74, 0.39, 0.28];
  const gold = [0.92, 0.76, 0.38];
  const wood = [0.46, 0.33, 0.23];
  const woodLight = [0.60, 0.45, 0.30];
  const iron = [0.26, 0.26, 0.29];
  const flagCols = [[0.72, 0.26, 0.24], [0.24, 0.46, 0.72], [0.88, 0.68, 0.28], [0.28, 0.62, 0.56]];

  // =========================================================================
  // 1. 飞艇港岛 (Airship Port, 8 o'clock: [-66, 3.0, 38])
  // =========================================================================
  const ap = WORLD.satellites.airship;
  addSatelliteRock(mb, ap.pos, ap.radius, ap.depth, 201, rng);
  const [ax, ay, az] = ap.pos;
  // Stone wharf apron
  mb.frustum(ax, ay - 0.1, az, ap.radius * 0.88, ap.radius * 0.88, 0.42, 20, [0.84, 0.80, 0.73], MAT.STONE);
  // Wooden pier dock extending toward outer cloud sea (-X, +Z)
  const dockDirX = -0.82, dockDirZ = 0.57;
  const dockRy = Math.atan2(dockDirX, dockDirZ);
  mb.boxBase(ax + dockDirX * 14.2, ay + 0.15, az + dockDirZ * 14.2, 6.2, 0.42, 13.5, wood, MAT.WOOD, { ry: dockRy });
  // Pier trestle struts under dock back to cliff
  for (const s of [-2.2, 2.2]) {
    const px = ax + dockDirX * 15.5 + Math.cos(dockRy) * s;
    const pz = az + dockDirZ * 15.5 - Math.sin(dockRy) * s;
    mb.box(px, ay - 2.6, pz, 0.42, 6.2, 0.42, wood, MAT.WOOD, { rx: 0.48, ry: dockRy });
  }
  // Bollards, rope coils, wooden crates & barrels along pier
  for (const d of [9.5, 13.5, 18.0]) {
    for (const s of [-2.4, 2.4]) {
      const bx = ax + dockDirX * d + Math.cos(dockRy) * s;
      const bz = az + dockDirZ * d - Math.sin(dockRy) * s;
      mb.frustum(bx, ay + 0.55, bz, 0.24, 0.26, 0.78, 7, iron, MAT.DARK_IRON);
    }
  }
  mb.boxBase(ax + dockDirX * 11.2 + 1.4, ay + 0.56, az + dockDirZ * 11.2 + 0.9, 1.35, 1.25, 1.35, woodLight, MAT.WOOD, { ry: 0.3 });
  mb.boxBase(ax + dockDirX * 12.6 + 1.8, ay + 0.56, az + dockDirZ * 12.6 + 0.4, 1.0, 0.95, 1.0, woodLight, MAT.WOOD, { ry: 0.8 });
  mb.frustum(ax + dockDirX * 11.5 - 1.5, ay + 0.56, az + dockDirZ * 11.5 - 1.0, 0.42, 0.42, 0.95, 8, wood, MAT.WOOD);
  mb.frustum(ax + dockDirX * 12.4 - 1.3, ay + 0.56, az + dockDirZ * 12.4 - 1.4, 0.42, 0.42, 0.95, 8, wood, MAT.WOOD);

  // Port Warehouse
  mb.boxBase(ax + 4.8, ay + 0.3, az - 4.2, 8.2, 5.2, 6.2, cream, MAT.STONE, { ry: 0.45 });
  mb.gableRoof(ax + 4.8, ay + 5.5, az - 4.2, 8.4, 6.4, 2.7, copper, MAT.COPPER, { ry: 0.45, wallCol: cream, wallMat: MAT.STONE });
  mb.box(ax + 2.8, ay + 2.2, az - 1.5, 2.4, 3.0, 0.25, wood, MAT.WOOD, { ry: 0.45 });
  // Mooring Tower with brass mooring ring
  const mtX = ax - 7.8, mtZ = az + 6.4;
  mb.frustum(mtX, ay + 0.2, mtZ, 2.55, 1.45, 13.5, 10, whiteStone, MAT.STONE);
  mb.frustum(mtX, ay + 13.7, mtZ, 1.6, 2.05, 0.65, 10, cream, MAT.STONE);
  mb.frustum(mtX, ay + 14.35, mtZ, 2.15, 0.16, 3.6, 10, copper, MAT.COPPER);
  mb.torus(mtX + dockDirX * 1.9, ay + 12.6, mtZ + dockDirZ * 1.9, 0.65, 0.14, 12, 6, gold, MAT.GOLD, { rx: Math.PI * 0.5, ry: dockRy });
  // Signal flag line stretching from warehouse roof to mooring tower
  const lineA = [ax + 2.2, ay + 7.2, az - 2.0];
  const lineB = [mtX, ay + 13.8, mtZ];
  const lPts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const p = [lerp(lineA[0], lineB[0], t), lerp(lineA[1], lineB[1], t) - Math.sin(t * Math.PI) * 1.2, lerp(lineA[2], lineB[2], t)];
    lPts.push(p);
    if (i > 0 && i < 8) {
      mb.flag(p[0], p[1] - 0.8, p[2], 0.85, 0.72, 0.65, flagCols[i % flagCols.length], dockRy + 0.4, { withPole: false });
    }
  }
  mb.tube(lPts, 0.045, 4, iron, MAT.DARK_IRON);

  // Crane Base (static pylon) + Dynamic Crane Jib + Hoisted Crate!
  const crX = ax - 2.2, crZ = az + 8.6;
  mb.boxBase(crX, ay + 0.2, crZ, 2.2, 1.2, 2.2, cream, MAT.STONE);
  mb.frustum(crX, ay + 1.4, crZ, 0.48, 0.35, 6.2, 8, wood, MAT.WOOD);
  const craneJibMB = new MeshBuilder();
  craneJibMB.box(3.4, 0.8, 0, 7.6, 0.42, 0.42, wood, MAT.WOOD, { rz: 0.25 });
  craneJibMB.tube([[0, 0.2, 0], [0.2, 2.2, 0], [6.6, 1.8, 0]], 0.06, 4, iron, MAT.DARK_IRON);
  const craneCrateMB = new MeshBuilder();
  craneCrateMB.tube([[0, 0, 0], [0, -3.6, 0]], 0.055, 4, iron, MAT.DARK_IRON);
  craneCrateMB.boxBase(0, -5.0, 0, 1.55, 1.4, 1.55, woodLight, MAT.WOOD);

  // Dynamic Moored Airship (centered relative to local origin, placed beside mooring tower!)
  const shipMB = new MeshBuilder();
  // Gas envelope with ribbed canvas + sewn patch!
  shipMB.sphere(0, 4.2, 0, 3.8, 3.65, 9.8, 22, 14, [0.92, 0.86, 0.72], MAT.AIRSHIP_HULL, { uvScaleU: 4, uvScaleV: 3 });
  // Stitched ochre/terracotta canvas patch
  shipMB.sphere(2.75, 5.1, 1.5, 1.15, 0.9, 1.8, 8, 6, [0.76, 0.48, 0.32], MAT.FLAG);
  // Brass nose cone ring & keel spine
  shipMB.frustum(0, 4.2, 9.3, 1.1, 0.08, 1.6, 12, gold, MAT.GOLD, { rx: Math.PI * 0.5 });
  shipMB.box(0, 0.4, 0, 0.65, 0.8, 11.2, wood, MAT.WOOD);
  // Tail rudder fins
  shipMB.box(0, 4.2, -9.2, 0.24, 5.4, 3.2, [0.72, 0.28, 0.24], MAT.FLAG);
  shipMB.box(0, 4.2, -9.2, 6.2, 0.24, 2.8, [0.24, 0.46, 0.70], MAT.FLAG);
  // Gondola cabin underneath with glowing portholes & rigging cables
  shipMB.box(0, -2.0, 0.5, 2.5, 1.9, 5.8, wood, MAT.WOOD);
  shipMB.box(0, -1.9, 0.5, 2.66, 0.52, 0.52, [1.0, 0.86, 0.52], MAT.WARM_GLOW);
  shipMB.box(0, -1.9, -1.2, 2.66, 0.52, 0.52, [1.0, 0.86, 0.52], MAT.WARM_GLOW);
  shipMB.box(0, -1.9, 2.1, 2.66, 0.52, 0.52, [1.0, 0.86, 0.52], MAT.WARM_GLOW);
  for (const [cx, cz] of [[-1.1, 2.4], [1.1, 2.4], [-1.1, -1.4], [1.1, -1.4]]) {
    shipMB.tube([[cx, -1.0, cz], [cx * 2.1, 2.4, cz]], 0.06, 4, iron, MAT.DARK_IRON);
  }
  // Propeller blades at stern of gondola (dynamic spinning optional separate mesh!)
  const propMB = new MeshBuilder();
  propMB.box(0, 0, 0, 2.6, 0.26, 0.14, gold, MAT.GOLD);
  propMB.box(0, 0, 0, 0.26, 2.6, 0.14, gold, MAT.GOLD);
  const airshipPos = [mtX + dockDirX * 12.0, ay + 8.6, mtZ + dockDirZ * 12.0];

  // =========================================================================
  // 2. 钟塔岛 (Bell Tower Island, 2 o'clock: [66, 3.0, -38])
  // =========================================================================
  const bt = WORLD.satellites.belltower;
  addSatelliteRock(mb, bt.pos, bt.radius, bt.depth, 202, rng);
  const [bx, by, bz] = bt.pos;
  mb.frustum(bx, by - 0.1, bz, bt.radius * 0.84, bt.radius * 0.84, 0.4, 18, cream, MAT.STONE);
  // Tall square bell tower (height ~23.5 -> tip near y=26.5 matching cathedral terrace shoulder!)
  mb.boxBase(bx, by + 0.3, bz, 6.2, 13.5, 6.2, whiteStone, MAT.STONE);
  mb.boxBase(bx, by + 6.8, bz, 6.65, 0.45, 6.65, cream, MAT.STONE);
  // 4 huge clock faces (full [0..1] UV!)
  for (let f = 0; f < 4; f++) {
    const a = (f * Math.PI) / 2;
    mb.box(bx + Math.sin(a) * 3.20, by + 10.6, bz + Math.cos(a) * 3.20, 2.9, 2.9, 0.18, [1, 1, 1], MAT.CLOCK, { ry: a, uvScale: 1 / 2.9 });
  }
  mb.boxBase(bx, by + 13.8, bz, 6.6, 0.5, 6.6, cream, MAT.STONE);
  // Open pointed-arch belfry chamber
  for (const sx of [-2.35, 2.35]) {
    for (const sz of [-2.35, 2.35]) {
      mb.boxBase(bx + sx, by + 14.3, bz + sz, 0.85, 4.6, 0.85, whiteStone, MAT.STONE);
    }
  }
  mb.arch(bx, by + 16.5, bz + 2.35, 1.5, 0.5, 0.8, 10, cream, MAT.STONE, { pointed: true });
  mb.arch(bx, by + 16.5, bz - 2.35, 1.5, 0.5, 0.8, 10, cream, MAT.STONE, { pointed: true });
  mb.arch(bx + 2.35, by + 16.5, bz, 1.5, 0.5, 0.8, 10, cream, MAT.STONE, { ry: Math.PI * 0.5, pointed: true });
  mb.arch(bx - 2.35, by + 16.5, bz, 1.5, 0.5, 0.8, 10, cream, MAT.STONE, { ry: Math.PI * 0.5, pointed: true });
  mb.boxBase(bx, by + 18.9, bz, 6.5, 0.6, 6.5, cream, MAT.STONE);
  mb.frustum(bx, by + 19.5, bz, 3.85, 0.14, 7.6, 8, copper, MAT.COPPER, { phase: Math.PI / 8 });
  // Weathervane finial
  mb.frustum(bx, by + 27.1, bz, 0.08, 0.05, 1.9, 6, gold, MAT.GOLD);
  mb.box(bx + 0.55, by + 28.4, bz, 1.4, 0.35, 0.08, gold, MAT.GOLD);
  // Small gatehouse facing suspension bridge toward main island
  mb.boxBase(bx - 7.8, by + 0.2, bz + 4.4, 4.2, 4.2, 3.8, whiteStone, MAT.STONE, { ry: 2.09 });
  mb.gableRoof(bx - 7.8, by + 4.4, bz + 4.4, 4.4, 4.0, 1.8, copper, MAT.COPPER, { ry: 2.09, wallCol: whiteStone, wallMat: MAT.STONE });
  // Dynamic swinging bronze bell + clapper inside belfry!
  const bellMB = new MeshBuilder();
  bellMB.frustum(0, -1.9, 0, 1.25, 0.48, 1.85, 14, [0.78, 0.60, 0.28], MAT.BRONZE);
  bellMB.sphere(0, -2.05, 0, 0.22, 0.22, 0.22, 8, 6, iron, MAT.DARK_IRON);
  const bellPivot = [bx, by + 18.2, bz];

  // =========================================================================
  // 3. 修道院岛 (Monastery Island, 10 o'clock: [-68, -0.5, -39])
  // =========================================================================
  const mn = WORLD.satellites.monastery;
  addSatelliteRock(mb, mn.pos, mn.radius, mn.depth, 203, rng);
  const [mx, my, mz] = mn.pos;
  // Cloister courtyard + monastery chapel + small bell turret
  mb.boxBase(mx - 2.0, my, mz - 2.0, 10.6, 0.25, 10.6, [0.36, 0.54, 0.28], MAT.FOLIAGE);
  for (let s = 0; s < 4; s++) {
    const a = (s * Math.PI) / 2;
    const cx = mx - 2.0 + Math.sin(a) * 5.0;
    const cz = mz - 2.0 + Math.cos(a) * 5.0;
    mb.boxBase(cx, my, cz, 10.2, 3.6, 1.8, whiteStone, MAT.STONE, { ry: a });
    mb.gableRoof(cx, my + 3.6, cz, 10.4, 2.0, 1.2, terracotta, MAT.TERRACOTTA, { ry: a, wallCol: whiteStone, wallMat: MAT.STONE });
  }
  // Courtyard well
  mb.frustum(mx - 2.0, my + 0.25, mz - 2.0, 1.05, 1.05, 0.85, 10, cream, MAT.STONE);
  mb.frustum(mx - 2.0, my + 2.1, mz - 2.0, 1.35, 0.14, 1.0, 8, terracotta, MAT.TERRACOTTA);
  // Small chapel rising on north side
  mb.boxBase(mx - 2.5, my, mz - 7.6, 8.2, 6.2, 4.6, whiteStone, MAT.STONE);
  mb.gableRoof(mx - 2.5, my + 6.2, mz - 7.6, 8.4, 4.8, 2.4, terracotta, MAT.TERRACOTTA, { wallCol: whiteStone, wallMat: MAT.STONE });
  mb.boxBase(mx + 1.8, my, mz - 7.6, 2.6, 10.8, 2.6, whiteStone, MAT.STONE);
  mb.frustum(mx + 1.8, my + 10.8, mz - 7.6, 1.75, 0.1, 3.6, 6, copper, MAT.COPPER);
  // Stepped contour terraced vineyards sloping on east/south edge + press house!
  for (let tier = 0; tier < 3; tier++) {
    const ty = my - tier * 1.15;
    const rad = 7.4 + tier * 2.1;
    for (let k = 0; k < 5; k++) {
      const a = 0.2 + k * 0.34;
      const vx = mx + Math.sin(a) * rad + 2.0;
      const vz = mz + Math.cos(a) * rad + 2.0;
      mb.boxBase(vx, ty - 0.8, vz, 2.5, 0.9, 1.3, cream, MAT.STONE, { ry: a });
      // Vineyard trellis wooden frame & swaying green grape leaves
      mb.boxBase(vx, ty + 0.1, vz, 2.3, 1.15, 0.14, wood, MAT.WOOD, { ry: a });
      mb.boxBase(vx, ty + 0.9, vz, 2.5, 0.65, 0.95, [0.28, 0.50, 0.24], MAT.FOLIAGE, { ry: a, wind: 0.45 });
    }
  }
  // Small wine press house below vineyard
  mb.boxBase(mx + 8.6, my - 2.4, mz + 5.2, 4.0, 2.8, 3.4, cream, MAT.STONE, { ry: 0.5 });
  mb.gableRoof(mx + 8.6, my + 0.4, mz + 5.2, 4.2, 3.6, 1.5, terracotta, MAT.TERRACOTTA, { ry: 0.5 });
  mb.cypress(mx - 8.2, my, mz + 4.8, 5.2, 0.65, 0.1, 3);
  mb.oliveTree(mx - 6.8, my, mz + 7.2, 3.8, 1.6, 0.0, rng);

  // =========================================================================
  // 4. 水车岛 (Waterwheel Island, 12 o'clock: [0, 22.0, -76], HIGHEST!)
  // =========================================================================
  const ww = WORLD.satellites.waterwheel;
  addSatelliteRock(mb, ww.pos, ww.radius, ww.depth, 204, rng);
  const [wx, wy, wz] = ww.pos;
  // Circular stone water cistern (y = 21.8..24.4)
  mb.frustum(wx, wy - 0.2, wz, 5.8, 5.8, 2.6, 22, whiteStone, MAT.STONE);
  // Hollow rim cap illusion via outer ring wall
  mb.torus(wx, wy + 2.45, wz, 5.35, 0.55, 24, 6, cream, MAT.STONE);
  // Stone pump house beside cistern
  mb.boxBase(wx - 7.0, wy, wz - 1.2, 4.8, 5.2, 4.8, whiteStone, MAT.STONE);
  mb.gableRoof(wx - 7.0, wy + 5.2, wz - 1.2, 5.0, 5.0, 2.2, copper, MAT.COPPER, { wallCol: whiteStone, wallMat: MAT.STONE });
  // Aqueduct intake head box pointing South (+Z) toward Main Island Cathedral reservoir!
  mb.boxBase(wx, wy - 0.2, wz + 7.8, 4.6, 3.0, 6.2, whiteStone, MAT.STONE);
  // Heavy wooden axle trestle & overhead sluice flume feeding the giant Waterwheel on +X flank!
  mb.boxBase(wx + 7.4, wy - 1.2, wz - 1.4, 0.9, 9.2, 1.2, wood, MAT.WOOD);
  mb.boxBase(wx + 7.4, wy - 1.2, wz + 1.4, 0.9, 9.2, 1.2, wood, MAT.WOOD);
  mb.boxBase(wx + 7.4, wy + 7.4, wz, 3.2, 0.9, 4.2, wood, MAT.WOOD);
  // Overhead wooden flume channel from pump house across wheel rim
  mb.boxBase(wx + 2.2, wy + 8.3, wz, 10.6, 0.35, 1.8, wood, MAT.WOOD);
  mb.boxBase(wx + 2.2, wy + 8.65, wz - 0.85, 10.6, 0.65, 0.22, wood, MAT.WOOD);
  mb.boxBase(wx + 2.2, wy + 8.65, wz + 0.85, 10.6, 0.65, 0.22, wood, MAT.WOOD);
  mb.boxBase(wx + 2.2, wy + 8.65, wz, 10.2, 0.2, 1.45, [0.22, 0.72, 0.92], MAT.CRYSTAL);
  // Dynamic Giant Wooden Waterwheel (spins smoothly around Z or X axis!)
  const wheelMB = new MeshBuilder();
  wheelMB.torus(0, 0, -1.1, 6.2, 0.36, 24, 7, wood, MAT.WOOD, { rx: Math.PI * 0.5 });
  wheelMB.torus(0, 0, 1.1, 6.2, 0.36, 24, 7, wood, MAT.WOOD, { rx: Math.PI * 0.5 });
  wheelMB.frustum(0, -1.4, 0, 0.65, 0.65, 2.8, 10, iron, MAT.DARK_IRON, { rx: Math.PI * 0.5 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const sx = Math.cos(a) * 6.2, sy = Math.sin(a) * 6.2;
    // Wooden spoke
    wheelMB.box(sx * 0.5, sy * 0.5, -1.1, 6.2, 0.28, 0.24, wood, MAT.WOOD, { rz: a });
    wheelMB.box(sx * 0.5, sy * 0.5, 1.1, 6.2, 0.28, 0.24, wood, MAT.WOOD, { rz: a });
    // Scoop paddle bucket holding gleaming water hint
    wheelMB.box(sx, sy, 0, 0.32, 1.25, 2.45, woodLight, MAT.WOOD, { rz: a + 0.3 });
    wheelMB.box(sx * 0.96, sy * 0.96, 0, 0.22, 0.65, 2.1, [0.45, 0.85, 0.96], MAT.CRYSTAL, { rz: a + 0.3 });
  }
  const wheelPos = [wx + 7.4, wy + 2.4, wz];

  // =========================================================================
  // 5. 灯塔岛 (Lighthouse Island, 5 o'clock: [48, -9.0, 86], LOWEST & FARTHEST!)
  // =========================================================================
  const lh = WORLD.satellites.lighthouse;
  addSatelliteRock(mb, lh.pos, lh.radius, lh.depth, 205, rng);
  const [lx, ly, lz] = lh.pos;
  // Tall striped lighthouse tower
  const stripes = 5;
  const sh = 3.2;
  for (let i = 0; i < stripes; i++) {
    const r0 = lerp(3.4, 2.0, i / stripes);
    const r1 = lerp(3.4, 2.0, (i + 1) / stripes);
    const c = i % 2 === 0 ? whiteStone : terracotta;
    mb.frustum(lx, ly + i * sh, lz, r0, r1, sh + 0.05, 18, c, i % 2 === 0 ? MAT.STONE : MAT.TERRACOTTA);
  }
  // Gallery platform + glass glowing lantern chamber + copper dome
  const lanY = ly + stripes * sh;
  mb.frustum(lx, lanY, lz, 2.1, 2.65, 0.55, 18, cream, MAT.STONE);
  mb.frustum(lx, lanY + 0.55, lz, 1.75, 1.75, 2.6, 14, [1.0, 0.92, 0.62], MAT.WARM_GLOW);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU;
    mb.frustum(lx + Math.sin(a) * 1.85, lanY + 0.55, lz + Math.cos(a) * 1.85, 0.08, 0.08, 2.65, 5, iron, MAT.DARK_IRON);
  }
  mb.sphere(lx, lanY + 3.15, lz, 2.1, 2.15, 2.1, 16, 8, copper, MAT.COPPER, { thetaStart: 0, thetaEnd: Math.PI * 0.5 });
  mb.sphere(lx, lanY + 5.45, lz, 0.25, 0.35, 0.25, 8, 5, gold, MAT.GOLD);
  // Keeper's cottage + wooden ladder + swaying laundry line!
  mb.boxBase(lx - 4.6, ly, lz + 2.8, 4.2, 2.8, 3.6, whiteStone, MAT.STONE, { ry: 0.4 });
  mb.gableRoof(lx - 4.6, ly + 2.8, lz + 2.8, 4.4, 3.8, 1.6, terracotta, MAT.TERRACOTTA, { ry: 0.4 });
  // Leaning wooden ladder against cottage wall
  mb.box(lx - 2.4, ly + 1.5, lz + 2.2, 0.14, 3.3, 0.65, wood, MAT.WOOD, { rz: 0.28, ry: 0.4 });
  // Laundry line with fluttering clothes
  const ldA = [lx - 4.2, ly + 2.2, lz + 5.2];
  const ldB = [lx - 0.8, ly + 2.1, lz + 6.8];
  mb.frustum(ldA[0], ly, ldA[2], 0.06, 0.06, 2.25, 5, wood, MAT.WOOD);
  mb.frustum(ldB[0], ly, ldB[2], 0.06, 0.06, 2.15, 5, wood, MAT.WOOD);
  mb.tube([ldA, [lerp(ldA[0], ldB[0], 0.5), ly + 1.85, lerp(ldA[2], ldB[2], 0.5)], ldB], 0.03, 4, cream, MAT.STONE);
  for (let c = 0; c < 3; c++) {
    const t = 0.25 + c * 0.25;
    mb.flag(lerp(ldA[0], ldB[0], t), lerp(ldA[1], ldB[1], t) - 0.9, lerp(ldA[2], ldB[2], t), 0.72, 0.65, 0.68, flagCols[c], 0.5, { withPole: false });
  }
  const beaconOrigin = [lx, lanY + 1.85, lz];

  // =========================================================================
  // 6. 废墟岛 (Ruins Island, 4 o'clock: [68, -3.0, 36])
  // =========================================================================
  const rn = WORLD.satellites.ruins;
  addSatelliteRock(mb, rn.pos, rn.radius, rn.depth, 206, rng);
  const [rx, ry, rz] = rn.pos;
  const ruinsStone = [0.76, 0.73, 0.66];
  // Stepped broken temple stylobate
  mb.boxBase(rx, ry, rz, 12.4, 0.7, 9.8, ruinsStone, MAT.STONE, { ry: -0.3 });
  mb.boxBase(rx, ry + 0.7, rz, 10.8, 0.6, 8.2, [0.80, 0.76, 0.69], MAT.STONE, { ry: -0.3 });
  // Standing ancient temple colonnade (partial intact front & side columns + architrave)
  const colHeights = [5.8, 5.8, 5.8, 3.6, 5.8, 2.2, 5.8, 4.4];
  const colPos = [
    [-4.2, -2.8], [-1.4, -2.8], [1.4, -2.8], [4.2, -2.8],
    [-4.2, 2.6], [-1.4, 2.6], [1.4, 2.6], [4.2, 2.6],
  ];
  for (let i = 0; i < colPos.length; i++) {
    const cx = rx + colPos[i][0], cz = rz + colPos[i][1];
    mb.frustum(cx, ry + 1.3, cz, 0.48, 0.42, colHeights[i], 10, ruinsStone, MAT.STONE);
    if (colHeights[i] > 5.2) {
      mb.boxBase(cx, ry + 1.3 + colHeights[i], cz, 1.25, 0.35, 1.25, ruinsStone, MAT.STONE);
    }
  }
  // Intact partial entablature & broken pediment triangle over west end
  mb.boxBase(rx - 2.8, ry + 7.4, rz - 2.8, 5.8, 0.85, 1.3, ruinsStone, MAT.STONE);
  mb.boxBase(rx - 4.2, ry + 7.4, rz - 0.1, 1.25, 0.85, 6.2, ruinsStone, MAT.STONE);
  mb.flatTri(
    [rx - 4.2, ry + 8.25, rz + 3.2], [rx - 4.2, ry + 8.25, rz - 3.2], [rx - 4.2, ry + 10.6, rz - 0.4],
    [0, 0], [1, 0], [0.5, 1], ruinsStone, 0.9, MAT.STONE
  );
  // Fallen broken column drums, cracked capital & broken pediment scattered in grass!
  mb.frustum(rx + 6.4, ry + 0.5, rz + 3.8, 0.48, 0.46, 3.6, 10, ruinsStone, MAT.STONE, { rx: 1.48, ry: 0.6 });
  mb.frustum(rx + 2.8, ry + 0.5, rz + 6.2, 0.45, 0.45, 2.2, 10, ruinsStone, MAT.STONE, { rz: 1.5, ry: -0.4 });
  mb.boxBase(rx + 4.8, ry + 0.1, rz + 5.0, 1.2, 0.6, 1.2, ruinsStone, MAT.STONE, { ry: 0.7 });
  // Trees & vines reclaiming ruins
  mb.oliveTree(rx - 6.8, ry, rz + 4.2, 3.9, 1.7, 0.05, rng);
  mb.cypress(rx + 7.2, ry, rz - 3.8, 4.8, 0.6, -0.1, 7);
  // Timber repair scaffolding on north-east ruin corner holding tools & hoisted cut stone block!
  const scX = rx + 4.8, scZ = rz - 2.6;
  for (const dx of [-1.4, 1.4]) {
    for (const dz of [-1.4, 1.4]) {
      mb.frustum(scX + dx, ry, scZ + dz, 0.12, 0.12, 7.6, 6, wood, MAT.WOOD);
    }
  }
  for (const hy of [2.6, 5.2, 7.2]) {
    mb.boxBase(scX, ry + hy, scZ, 3.2, 0.18, 3.2, woodLight, MAT.WOOD);
  }
  mb.boxBase(scX - 0.6, ry + 5.4, scZ + 0.4, 0.85, 0.6, 0.85, woodLight, MAT.WOOD); // toolbox
  mb.tube([[scX + 1.1, ry + 7.6, scZ - 0.6], [scX + 2.2, ry + 4.2, scZ - 1.2]], 0.05, 4, iron, MAT.DARK_IRON);
  mb.boxBase(scX + 2.2, ry + 3.0, scZ - 1.2, 1.25, 1.15, 1.25, whiteStone, MAT.STONE); // hoisted block

  // =========================================================================
  // 4 Floating Crag Islets with single tree or pavilion (§2.3)
  // =========================================================================
  for (let i = 0; i < WORLD.miniIslets.length; i++) {
    const mi = WORLD.miniIslets[i];
    const [ix, iy, iz] = mi.pos;
    mb.rockCone(ix, iy, iz, mi.radius, mi.radius * 0.9, mi.depth, 12, 6, 300 + i, {
      flatTop: true,
      grassCol: [0.41, 0.56, 0.29],
      rockCol: [0.49, 0.44, 0.40],
      mossCol: [0.33, 0.46, 0.26],
      taperPow: 0.82,
    });
    if (mi.kind === 'tree') {
      if (i % 2 === 0) mb.oliveTree(ix, iy, iz, 4.4, 1.9, 0.08, rng);
      else mb.cypress(ix, iy, iz, 5.8, 0.72, -0.05, i);
    } else {
      // Domed white-stone gazebo pavilion or small shrine
      mb.frustum(ix, iy, iz, 2.25, 2.25, 0.35, 12, cream, MAT.STONE);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU;
        mb.frustum(ix + Math.sin(a) * 1.75, iy + 0.35, iz + Math.cos(a) * 1.75, 0.16, 0.14, 2.8, 7, whiteStone, MAT.STONE);
      }
      mb.sphere(ix, iy + 3.15, iz, 2.15, 2.1, 2.15, 14, 8, copper, MAT.COPPER, { thetaStart: 0, thetaEnd: Math.PI * 0.5 });
      mb.sphere(ix, iy + 5.3, iz, 0.18, 0.24, 0.18, 6, 4, gold, MAT.GOLD);
    }
  }

  return {
    staticMesh: mb.build(),
    airship: { mesh: shipMB.build(), propMesh: propMB.build(), pos: airshipPos, yaw: dockRy },
    crane: { jibMesh: craneJibMB.build(), crateMesh: craneCrateMB.build(), pivot: [crX, ay + 7.2, crZ] },
    bellTower: { bellMesh: bellMB.build(), pivot: bellPivot },
    waterwheel: { wheelMesh: wheelMB.build(), pos: wheelPos },
    beaconOrigin,
  };
}
