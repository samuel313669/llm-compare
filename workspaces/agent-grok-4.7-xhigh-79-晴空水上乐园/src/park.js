import * as THREE from 'three';
import { C, VS } from './palette.js';
import { VoxelWorld, meshVoxelWorld, meshHeightmap } from './voxel.js';
import { generateTerrain, makeGrid, sampleHeight, WORLD } from './terrain.js';
import {
  fillBoxM, boxM, palm, bush, flowerBed, umbrella, lounge, railing,
  lifeguard, cabana, lamp, bench, signPost, bridgeFlat, bridgeArch,
  building, towerFrame, vx,
} from './shapes.js';
import { buildSlides } from './slides.js';
import { createVoxelMaterial } from './materials.js';

function scatterPalms(world, grid) {
  const spots = [];
  for (let x = -160; x <= 160; x += 10) {
    spots.push([x, 112], [x, -112]);
  }
  for (let z = -100; z <= 100; z += 12) {
    spots.push([-162, z], [162, z]);
  }
  for (let x = -50; x <= 50; x += 12) spots.push([x, 50]);
  for (let i = 0; i < 18; i++) spots.push([-70 + (i % 6) * 4, 46 + Math.floor(i / 6) * 3]);
  for (const [x, z] of spots) {
    const g = sampleHeight(grid, x, z);
    if (g < -0.2) continue;
    palm(world, x, z, Math.max(0, g), 6 + ((Math.abs(x + z) * 3) % 4));
  }
  for (let i = 0; i < 40; i++) {
    const x = -150 + (i * 17) % 300;
    const z = -100 + (i * 13) % 80;
    if (z > -30) continue;
    bush(world, x, z, sampleHeight(grid, x, z), i % 2 ? C.leaf : C.leafDark);
  }
  for (let i = 0; i < 70; i++) {
    const x = -140 + (i * 19) % 280;
    const z = -112 + (i * 11) % 70;
    const g = sampleHeight(grid, x, z);
    if (g < 3) continue;
    const h = 1.2 + (i % 4) * 0.5;
    fillBoxM(world, x, g, z, x + 1.5 + (i % 3) * 0.4, g + h, z + 1.4, i % 2 ? C.rock : C.rockWet);
  }
}

function buildGate(world, detail) {
  fillBoxM(world, -22, 2.4, 108, 22, 8.6, 114, C.white);
  fillBoxM(world, -24, 8.6, 107.2, 24, 10.2, 114.8, C.sky);
  fillBoxM(world, -6, 2.4, 107.6, 6, 7.4, 108.2, C.sky);
  fillBoxM(world, -3.2, 4.4, 107.4, 3.2, 7.0, 107.8, C.white);
  fillBoxM(world, -1.4, 5.0, 107.3, 1.4, 6.6, 107.6, C.yellow);
  fillBoxM(world, -28, 2.4, 109, -22, 5.6, 113, C.white);
  fillBoxM(world, 22, 2.4, 109, 28, 5.6, 113, C.white);
  for (let i = -4; i <= 4; i++) {
    fillBoxM(world, i * 2.2 - 0.3, 2.4, 110.5, i * 2.2 + 0.3, 3.6, 111.3, C.metal);
  }
  fillBoxM(world, -18, 10.2, 110, 18, 10.6, 111.2, C.yellow);
}

function buildPlaza(world, detail, grid) {
  const g = 2.4;
  fillBoxM(world, -8, g, 88, 8, g + 0.3, 96, C.tileWet);
  world.fillRing(vx(0), vx(92), vx(g + 0.3), 2 / VS, 10 / VS, C.sky);
  bench(world, -14, 90, g);
  bench(world, 12, 90, g);
  flowerBed(world, -20, 86, g, 4, 2);
  flowerBed(world, 16, 86, g, 4, 2);
  signPost(world, detail, 18, 98, g, C.sky);
  fillBoxM(world, 20, g, 84, 26, g + 3.4, 84.3, C.white);
  fillBoxM(world, 20.3, g + 0.4, 83.9, 25.7, g + 3.1, 84.05, C.sky);
  building(world, -52, 86, 1.0, 16, 12, 2, C.white, C.sky);
  building(world, 36, 86, 1.0, 16, 12, 2, C.white, C.yellow);
  fillBoxM(world, -50, 7.6, 90, -38, 8.4, 94, C.mint);
  fillBoxM(world, 38, 7.6, 90, 50, 8.4, 94, C.pink);
  for (let i = 0; i < 8; i++) stairsSafe(world, -10 + i * 0, 0.3, 78 - i * 0.0);
  for (let s = 0; s < 8; s++) {
    fillBoxM(world, -16, 0.3 + s * 0.25, 76 - s * 0.5, 16, 0.55 + s * 0.25, 76.5 - s * 0.5, C.white);
  }
}

function stairsSafe() {}

function buildWaveHouse(world) {
  fillBoxM(world, -14, 0.2, -22, 14, 10, -16.5, C.white);
  fillBoxM(world, -12, 2.5, -16.4, 12, 8.5, -16.1, C.sky);
  fillBoxM(world, -4, 4.2, -16.05, 4, 7.2, -15.9, C.screen);
  fillBoxM(world, -14.4, 10, -22.4, 14.4, 10.5, -16.2, C.yellow);
  for (let i = 0; i < 9; i++) {
    fillBoxM(world, -12 + i * 2.8, 10.5, -19, -11.2 + i * 2.8, 12.2, -18.6, C.rainbow[i % 6]);
  }
}

function buildKids(world, grid) {
  const g = 0.3;
  for (let lv = 0; lv < 5; lv++) {
    const y = g + lv * 1.6;
    const inset = lv * 0.6;
    fillBoxM(world, -132 + inset, y, 78 + inset, -108 - inset, y + 0.3, 98 - inset, lv % 2 ? C.yellow : C.sky);
    fillBoxM(world, -132 + inset, y, 78 + inset, -131.6 + inset, y + 1.6, 78.4 + inset, C.white);
    fillBoxM(world, -108.4 - inset, y, 97.6 - inset, -108 - inset, y + 1.6, 98 - inset, C.white);
  }
  fillBoxM(world, -122, 8.2, 86, -118, 10.6, 90, C.pink);
  fillBoxM(world, -123, 10.4, 85, -117, 11.0, 91, C.coral);
  for (let i = 0; i < 10; i++) {
    fillBoxM(world, -130, 1.2 + i * 0.35, 96 - i * 0.4, -128.5, 1.45 + i * 0.35, 96.4 - i * 0.4, C.mint);
  }
  fillBoxM(world, -140, g, 70, -136, g + 2.4, 74, C.yellow);
  fillBoxM(world, -100, g, 70, -96, g + 2.2, 74, C.pink);
  for (let i = 0; i < 6; i++) {
    const x = -146 + i * 4;
    fillBoxM(world, x, g, 104, x + 0.4, g + 2.2, 104.4, C.white);
    world.fillDisk(vx(x + 0.2), vx(104.2), vx(g + 2.2), 1.4 / VS, i % 2 ? C.pink : C.yellow);
  }
  fillBoxM(world, -150, g, 64, -146, g + 1.6, 68, C.mint);
  fillBoxM(world, -90, g, 100, -86, g + 1.8, 104, C.orange);
}

function buildActivity(world) {
  fillBoxM(world, -146, 0.2, -6, -144, 4.5, 8, C.rock);
  for (let i = 0; i < 12; i++) {
    fillBoxM(world, -145.8, 0.6 + (i % 6) * 0.6, -4 + i * 0.8, -144.2, 0.9 + (i % 6) * 0.6, -3.6 + i * 0.8, C.rainbow[i % 6]);
  }
  fillBoxM(world, -140, 1.4, 10, -138.5, 3.6, 11.2, C.white);
  fillBoxM(world, -100, 1.4, 22, -98.5, 3.6, 23.2, C.white);
  fillBoxM(world, -139.6, 3.2, 10.2, -138.9, 3.5, 11.0, C.orange);
  for (let i = 0; i < 8; i++) {
    const x = -140 + i * 6;
    world.fillDisk(vx(x), vx(16), vx(0.15), 1.3 / VS, C.mint);
  }
  fillBoxM(world, -142, 3.8, 8, -86, 4.0, 8.2, C.white);
  fillBoxM(world, -142, 3.8, 24, -86, 4.0, 24.2, C.white);
  for (let i = 0; i < 10; i++) {
    fillBoxM(world, -140 + i * 5.5, 2.2, 8, -139.8 + i * 5.5, 3.8, 24, C.yellow);
  }
}

function buildFood(world) {
  const shops = [
    { x: 78, c: C.pink, roof: C.white, prop: C.pink },
    { x: 90, c: C.sky, roof: C.yellow, prop: C.sky },
    { x: 102, c: C.yellow, roof: C.white, prop: C.orange },
    { x: 114, c: C.mint, roof: C.white, prop: C.mint },
    { x: 126, c: C.coral, roof: C.yellow, prop: C.coral },
    { x: 138, c: C.purple, roof: C.white, prop: C.purple },
  ];
  fillBoxM(world, 74, 0.3, 78, 154, 0.45, 96, C.tile);
  for (const s of shops) {
    fillBoxM(world, s.x, 0.45, 80, s.x + 10, 4.2, 88, C.white);
    fillBoxM(world, s.x, 4.2, 79.6, s.x + 10, 4.6, 88.4, s.roof);
    fillBoxM(world, s.x + 1, 1.2, 79.8, s.x + 9, 3.2, 80.1, C.glass);
    fillBoxM(world, s.x + 0.4, 3.4, 79.4, s.x + 9.6, 4.1, 80.0, s.c);
    fillBoxM(world, s.x + 3.5, 4.6, 83, s.x + 6.5, 7.4, 86, s.prop);
    fillBoxM(world, s.x - 0.4, 3.2, 78.6, s.x + 10.4, 3.5, 80.2, s.c);
  }
  for (let i = 0; i < 5; i++) {
    umbrella(world, 86 + i * 8, 70, 0.3, C.umbrellas[i % 5]);
    fillBoxM(world, 86.4 + i * 8, 0.7, 71.2, 88.2 + i * 8, 1.1, 72.6, C.wood);
  }
  fillBoxM(world, 150, 0.4, 90, 156, 2.4, 94, C.pink);
  fillBoxM(world, 150.4, 2.4, 90.4, 155.6, 3.4, 93.6, C.white);
  world.fillDisk(vx(151.2), vx(93.6), vx(0.4), 0.6 / VS, C.darkTube, vx(0.9));
  world.fillDisk(vx(154.8), vx(93.6), vx(0.4), 0.6 / VS, C.darkTube, vx(0.9));
}

function buildSurf(world) {
  fillBoxM(world, 76, 0.2, -8, 120, 0.5, -6.5, C.white);
  for (let i = 0; i < 6; i++) {
    fillBoxM(world, 78, 0.5 + i * 0.45, -10 - i * 0.6, 118, 0.85 + i * 0.45, -9.4 - i * 0.6, C.tile);
  }
  for (let i = 0; i < 8; i++) {
    fillBoxM(world, 80 + i * 4.2, 0.3, 29, 80.4 + i * 4.2, 2.4, 29.3, C.rainbow[i % 6]);
  }
}

function buildBridges(world) {
  bridgeFlat(world, -8, 58, 8, 66, 1.0, C.white);
  fillBoxM(world, -8, 1.4, 58, 8, 2.2, 58.3, C.sky);
  fillBoxM(world, -8, 1.4, 65.7, 8, 2.2, 66, C.sky);
  bridgeArch(world, -70, 12, 16, 0.8, false);
  for (let i = 0; i < 14; i++) {
    fillBoxM(world, 68, 0.7, 4 + i * 0.7, 76, 0.95, 4.6 + i * 0.7, C.wood);
  }
  fillBoxM(world, 68, 0.95, 4, 68.25, 1.8, 14, C.woodDark);
  fillBoxM(world, 75.75, 0.95, 4, 76, 1.8, 14, C.woodDark);
  fillBoxM(world, -20, 8.5, -36, 20, 9.0, -30, C.rock);
}

function buildTowers(world) {
  const summit = 14.2;
  towerFrame(world, -3, -89, summit, 32, C.white, C.sky);
  fillBoxM(world, -4, summit + 31.5, -90, 4, summit + 32.2, -82, C.white);
  world.fillRing(vx(0), vx(-86), vx(summit + 33.2), 1.2 / VS, 2.4 / VS, C.yellow);
  fillBoxM(world, 0, summit + 33.5, -86, 0.25, summit + 37, -85.75, C.white);
  fillBoxM(world, 0.25, summit + 36.2, -86.4, 1.6, summit + 36.8, -85.6, C.coral);

  towerFrame(world, -122, -96, 10.5, 18, C.white, C.pink);
  towerFrame(world, 112, -94, 9.2, 14, C.white, C.mint);

  fillBoxM(world, -5, summit + 18, -90, 5, summit + 18.4, -82, C.white);
  fillBoxM(world, -5, summit + 10, -90, 5, summit + 10.4, -82, C.white);
  fillBoxM(world, -5, summit, -90, 5, summit + 0.4, -82, C.white);
}

function buildRiverFeatures(world, grid) {
  for (let i = 0; i < 10; i++) {
    fillBoxM(world, -6 + i * 1.2, 3.5, -38, -5.2 + i * 1.2, 8.5, -37.2, C.glass);
  }
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI;
    const x = Math.cos(ang) * 5;
    const y = 2.2 + Math.sin(ang) * 4;
    fillBoxM(world, 40 + x, y, 58, 40.4 + x, y + 0.4, 60.5, C.white);
  }
  fillBoxM(world, -50, 0.3, 60, -48, 2.2, 62, C.sky);
  fillBoxM(world, 48, 0.3, -28, 50, 2.2, -26, C.yellow);
  for (let i = 0; i < 16; i++) {
    const x = -18 + (i % 4) * 0.5;
    const y = 1 + Math.floor(i / 4) * 0.6;
    world.set(vx(x), vx(y), vx(-34), i % 2 ? C.crystal : C.purple);
  }
  fillBoxM(world, -90, 0.2, 8, -86, 0.6, 14, C.wood);
  fillBoxM(world, 86, 0.2, 18, 90, 0.6, 24, C.wood);
}

function buildBeach(world) {
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 10; i++) {
      const x = -40 + i * 8;
      const z = 48 + row * 6;
      umbrella(world, x, z, 0.1, C.umbrellas[(i + row) % 5]);
      lounge(world, x + 1.4, z + 0.4, 0.1, 0);
    }
  }
  lifeguard(world, -58, 50, 0.1);
  lifeguard(world, 54, 50, 0.1);
  for (let i = 0; i < 5; i++) {
    cabana(world, -72, 8 + i * 8, 0.25, C.cabanas[i % 4]);
    cabana(world, 66, 8 + i * 8, 0.25, C.cabanas[(i + 1) % 4]);
  }
  for (let i = 0; i < 4; i++) cabana(world, -20 + i * 12, 40, 0.15, C.cabanas[i % 4]);
}

function buildOnsenDecor(world) {
  fillBoxM(world, -140, 0.2, -28, -90, 0.4, -8, C.wood);
  lounge(world, -136, -12, 0.4, 1);
  lounge(world, -104, -12, 0.4, 1);
  bush(world, -142, -26, 0.3);
  bush(world, -92, -26, 0.3);
}

function buildEnvironment(world) {
  for (let i = 0; i < 18; i++) {
    const x = 190 + (i % 6) * 6;
    const z = -190 - Math.floor(i / 6) * 8;
    const h = 10 + (i * 7) % 16;
    fillBoxM(world, x, 0, z, x + 4, h, z + 4, i % 2 ? C.city : C.cityBlue);
  }
  for (let i = 0; i < 22; i++) {
    palm(world, -190 + i * 3, 140, 0.2, 5);
    palm(world, -20 + (i % 8) * 5, 150 + Math.floor(i / 8) * 4, 0.3, 6);
  }
  for (let x = -168; x <= 168; x += 2) {
    fillBoxM(world, x, 0.3, 118.5, x + 1.6, 1.3, 118.8, C.fence);
    fillBoxM(world, x, 0.3, -118.8, x + 1.6, 1.3, -118.5, C.fence);
  }
}

function buildWaterfalls(world) {
  const falls = [
    { x: -30, z: -70, y0: 12, y1: 2 },
    { x: 24, z: -74, y0: 13, y1: 2 },
    { x: 0, z: -48, y0: 6, y1: 0.4 },
  ];
  return falls;
}

function conveyor(world, x, z, y0, y1) {
  fillBoxM(world, x, y0, z, x + 1.2, y0 + 0.3, z + 1.2, C.metal);
  const steps = Math.floor((y1 - y0) / 0.4);
  for (let i = 0; i < steps; i++) {
    fillBoxM(world, x + 0.2, y0 + i * 0.4, z + 1.2, x + 1.0, y0 + i * 0.4 + 0.15, z + 2.0, C.yellow);
  }
}

export function buildPark(shared) {
  const grid = makeGrid();
  generateTerrain(grid);
  const world = new VoxelWorld(VS);
  const detail = new VoxelWorld(0.125);

  buildGate(world, detail);
  buildPlaza(world, detail, grid);
  buildWaveHouse(world);
  buildKids(world, grid);
  buildActivity(world);
  buildFood(world);
  buildSurf(world);
  buildBridges(world);
  buildTowers(world);
  buildRiverFeatures(world, grid);
  buildBeach(world);
  buildOnsenDecor(world);
  buildEnvironment(world);
  scatterPalms(world, grid);

  conveyor(world, 8, -90, 14.2, 46);
  conveyor(world, -128, -98, 10.5, 28);
  conveyor(world, 108, -96, 9.2, 22);

  railing(detail, -16, 76, 16, 76, 2.4);
  railing(detail, -60, 46, 60, 46, 0.4);

  const rides = buildSlides(world, detail);
  const falls = buildWaterfalls(world);

  const origin = { x: 0, y: 0, z: 0 };
  const terrainGeo = meshHeightmap(grid.height, grid.mat, grid.nx, grid.nz, VS, grid.origin, grid.water);
  const structGeo = meshVoxelWorld(world, origin);
  const detailGeo = meshVoxelWorld(detail, origin);

  const mat = createVoxelMaterial(shared);
  const group = new THREE.Group();
  const terrainMesh = new THREE.Mesh(terrainGeo, mat);
  const structMesh = new THREE.Mesh(structGeo, mat);
  const detailMesh = new THREE.Mesh(detailGeo, mat);
  terrainMesh.frustumCulled = false;
  structMesh.frustumCulled = false;
  group.add(terrainMesh, structMesh, detailMesh);

  return { group, grid, world, detail, rides, falls, mat };
}
