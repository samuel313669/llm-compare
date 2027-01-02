import * as THREE from 'three';
import { addMesh, box, cyl, sph, cone, clockPos, rand, randRange } from './kit.js';
import { buildSatelliteRock } from './island.js';

export const SAT = {
  airship: { hour: 8, dist: 158, y: 0, r: 30, h: 22 },
  monastery: { hour: 10, dist: 150, y: -4.5, r: 28, h: 20 },
  waterwheel: { hour: 12, dist: 148, y: 32, r: 26, h: 18 },
  clock: { hour: 2, dist: 154, y: 0, r: 24, h: 20 },
  ruins: { hour: 4, dist: 162, y: -9, r: 28, h: 20 },
  lighthouse: { hour: 5, dist: 210, y: -18, r: 22, h: 18 },
};

export function satWorld(key) {
  const s = SAT[key];
  return clockPos(s.hour, s.dist, s.y);
}

function placeIsland(scene, mats, key) {
  const s = SAT[key];
  const p = satWorld(key);
  const g = new THREE.Group();
  g.position.copy(p);
  g.name = key;
  buildSatelliteRock(g, mats, s.r, s.h, 0);
  scene.add(g);
  return g;
}

function addAirship(parent, mats, anim) {
  const ship = new THREE.Group();
  ship.position.set(10, 16, 8);
  const bag = addMesh(ship, new THREE.SphereGeometry(5.2, 18, 12), mats.balloon, [0, 0, 0], null, [1.7, 0.72, 0.72]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addMesh(ship, new THREE.TorusGeometry(3.6, 0.06, 5, 16), mats.woodDark, [0, 0, 0], [0, a, Math.PI / 2], null, false);
  }
  box(ship, mats.balloonPatch, 2.2, 1.4, 0.08, 2.4, 0.6, 3.5);
  box(ship, mats.wood, 4.6, 1.5, 1.8, 0, -4.4, 0);
  for (let i = 0; i < 4; i++) box(ship, mats.glass, 0.45, 0.4, 0.08, -1.4 + i * 0.9, -4.3, 0.92, 0, false);
  const prop = addMesh(ship, new THREE.BoxGeometry(0.12, 2.2, 0.18), mats.woodDark, [-2.5, -4.4, 0]);
  addMesh(ship, new THREE.BoxGeometry(0.12, 0.18, 2.4), mats.copper, [3.6, -3.6, 0]);
  addMesh(ship, new THREE.BoxGeometry(1.6, 1.4, 0.1), mats.clothR, [4.2, -3.2, 0], null, null, false);
  parent.add(ship);
  anim.airship = ship;
  anim.propeller = prop;
}

export function buildSatellites(scene, mats, anim) {
  const islands = {};

  const air = placeIsland(scene, mats, 'airship');
  islands.airship = air;
  for (let i = 0; i < 10; i++) box(air, mats.wood, 2.2, 0.18, 3.4, 18 + i * 2.1, 0.4, 10);
  for (let i = 0; i < 6; i++) {
    cyl(air, mats.woodDark, 0.16, 0.18, 1.1, 18 + i * 3.2, 1.0, 8.4, 6);
    cyl(air, mats.wood, 0.35, 0.35, 0.4, 20 + i * 2.4, 0.7, 11.4, 8);
  }
  box(air, mats.wood, 1.2, 1.0, 1.2, 22, 1.0, 11.2);
  cyl(air, mats.woodDark, 0.45, 0.5, 0.9, 24.5, 0.95, 11, 8);
  box(air, mats.woodDark, 0.4, 8, 0.4, 14, 4.2, 4);
  const arm = box(air, mats.wood, 8, 0.35, 0.35, 17.5, 8.1, 4);
  const crate = box(air, mats.wood, 1.3, 1.3, 1.3, 21, 5.4, 4);
  anim.crane = { arm, crate, baseY: 5.4 };
  cyl(air, mats.stone, 1.6, 1.9, 12, 8, 6.2, 6, 10);
  addMesh(air, new THREE.TorusGeometry(1.5, 0.16, 8, 16), mats.iron, [8, 12.4, 6], [Math.PI / 2, 0, 0]);
  box(air, mats.stoneWarm, 8, 5, 6, -8, 2.6, -4);
  cone(air, mats.tileRed, 5.2, 2.2, -8, 6.1, -4, 4);
  for (let i = 0; i < 7; i++) {
    addMesh(air, new THREE.PlaneGeometry(1.1, 0.7), i % 2 ? mats.clothR : mats.clothG, [-6 + i * 2.1, 8.4, 8], null, null, false);
  }
  addAirship(air, mats, anim);

  const clock = placeIsland(scene, mats, 'clock');
  islands.clock = clock;
  box(clock, mats.stone, 6.4, 22, 6.4, 0, 11.2, 0);
  for (const [x, z, ry] of [[0, 3.25, 0], [0, -3.25, Math.PI], [3.25, 0, Math.PI / 2], [-3.25, 0, -Math.PI / 2]]) {
    cyl(clock, mats.gold, 1.7, 1.7, 0.12, x, 16.5, z, 20).rotation.set(Math.PI / 2, ry, 0);
    box(clock, mats.windowDark, 2.2, 3.2, 0.16, x * 1.02, 12.2, z * 1.02, ry, false);
  }
  const bell = addMesh(clock, new THREE.SphereGeometry(1.3, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.7), mats.gold, [0, 12.4, 0]);
  const hammer = box(clock, mats.iron, 0.18, 1.6, 0.18, 1.1, 13.2, 0);
  anim.clockBell = { bell, hammer };
  cone(clock, mats.copper, 4.4, 5.2, 0, 24.8, 0, 8);
  cyl(clock, mats.iron, 0.06, 0.06, 2.2, 0, 28.2, 0, 6, false);
  box(clock, mats.gold, 1.4, 0.12, 0.12, 0.5, 29.1, 0);
  box(clock, mats.stone, 4.2, 4.4, 3.4, 0, 2.3, 10);
  addMesh(clock, new THREE.TorusGeometry(1.3, 0.22, 6, 12, Math.PI), mats.stoneDark, [0, 3.4, 11.6]);

  const mon = placeIsland(scene, mats, 'monastery');
  islands.monastery = mon;
  box(mon, mats.stoneWarm, 8, 6, 10, 0, 3.2, -4);
  cone(mon, mats.copper, 5.4, 2.8, 0, 7.4, -4, 4);
  box(mon, mats.stone, 3.2, 9, 3.2, 5.4, 4.6, -8);
  cone(mon, mats.copper, 2.2, 2.4, 5.4, 10.3, -8, 6);
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2;
    for (let i = -2; i <= 2; i++) {
      cyl(mon, mats.stone, 0.22, 0.26, 2.8, Math.cos(a) * 8 + Math.sin(a) * i * 2.2, 1.6, 4 + Math.sin(a) * 8 - Math.cos(a) * i * 2.2, 8);
    }
  }
  cyl(mon, mats.stoneDark, 0.8, 1.0, 0.7, 0, 0.6, 4, 10);
  for (let row = 0; row < 5; row++) {
    const z = 8 + row * 2.4;
    const y = 0.3 - row * 0.35;
    box(mon, mats.dirt, 16, 0.25, 1.6, 0, y, z);
    for (let k = 0; k < 7; k++) {
      box(mon, mats.wood, 0.08, 1.3, 0.08, -6 + k * 2, y + 0.8, z);
      sph(mon, mats.foliageLite, 0.45, -6 + k * 2, y + 1.4, z, 6, false);
      sph(mon, mats.grape, 0.18, -5.6 + k * 2, y + 1.1, z + 0.2, 6, false);
    }
  }
  box(mon, mats.stoneWarm, 4.4, 3.2, 3.6, 8, 1.4, 16);
  anim.grapeLeaves = [];
  mon.traverse((o) => {
    if (o.isMesh && o.material === mats.foliageLite) anim.grapeLeaves.push(o);
  });

  const ww = placeIsland(scene, mats, 'waterwheel');
  islands.waterwheel = ww;
  const wheel = new THREE.Group();
  wheel.position.set(0, 7.5, 6);
  addMesh(wheel, new THREE.TorusGeometry(6.2, 0.28, 8, 24), mats.wood, [0, 0, 0], [0, Math.PI / 2, 0]);
  addMesh(wheel, new THREE.TorusGeometry(4.4, 0.18, 6, 20), mats.woodDark, [0, 0, 0], [0, Math.PI / 2, 0]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    box(wheel, mats.wood, 0.22, 11.6, 0.22, 0, 0, 0).rotation.x = a;
    box(wheel, mats.woodDark, 1.5, 0.9, 0.18, 0, Math.cos(a) * 6.1, Math.sin(a) * 6.1);
  }
  ww.add(wheel);
  anim.waterWheel = wheel;
  cyl(ww, mats.stone, 5.4, 5.8, 1.8, 0, 1.0, -6, 16);
  cyl(ww, mats.water, 4.8, 4.8, 0.25, 0, 1.85, -6, 16, false);
  box(ww, mats.stoneWarm, 4.2, 3.4, 3.6, 8, 1.8, -4);
  anim.wheelDrops = [];
  for (let i = 0; i < 10; i++) {
    const d = sph(ww, mats.water, 0.16, 0, 4, 8, 6, false);
    anim.wheelDrops.push({ mesh: d, phase: i / 10 });
  }

  const lh = placeIsland(scene, mats, 'lighthouse');
  islands.lighthouse = lh;
  for (let i = 0; i < 8; i++) {
    cyl(lh, i % 2 ? mats.stone : mats.clothR, 2.3 - i * 0.08, 2.45 - i * 0.08, 2.3, 0, 1.3 + i * 2.3, 0, 14);
  }
  cyl(lh, mats.glass, 2.0, 2.0, 2.2, 0, 20.2, 0, 12, false);
  sph(lh, mats.lampGlow, 0.7, 0, 20.2, 0, 10, false);
  cone(lh, mats.copper, 2.5, 1.8, 0, 22.2, 0, 10);
  const beam = addMesh(lh, new THREE.ConeGeometry(7, 28, 16, 1, true), mats.beam, [0, 20.2, 14], [Math.PI / 2, 0, 0], null, false);
  anim.lighthouseBeam = beam;
  anim.lighthouse = lh;
  box(lh, mats.plaster, 4.2, 3.0, 3.6, 6, 1.6, 4);
  cone(lh, mats.tileRed, 3.2, 1.5, 6, 3.8, 4, 4);
  box(lh, mats.clothW, 1.4, 0.9, 0.05, 6, 2.6, 6.0, 0, false);
  box(lh, mats.wood, 0.18, 3.4, 0.5, 8.3, 1.8, 3.2, 0.2);

  const ru = placeIsland(scene, mats, 'ruins');
  islands.ruins = ru;
  box(ru, mats.stoneDark, 14, 0.5, 10, 0, 0.4, 0);
  for (let i = 0; i < 6; i++) {
    const x = -6 + i * 2.4;
    if (i === 2 || i === 4) {
      cyl(ru, mats.statueOld, 0.45, 0.5, 1.2, x, 0.9, 4.2, 8);
      cyl(ru, mats.statueOld, 0.4, 0.45, 4.5, x + 1.4, 0.7, 5.5, 8).rotation.z = 1.2;
    } else {
      cyl(ru, mats.statueOld, 0.42, 0.48, 6.2, x, 3.4, 4.2, 8);
    }
  }
  box(ru, mats.statueOld, 12, 0.7, 1.4, 0, 6.7, 4.2);
  addMesh(ru, new THREE.ConeGeometry(5.5, 2.2, 3), mats.statueOld, [0, 8.0, 4.2], [0, Math.PI, 0]);
  box(ru, mats.statueOld, 2.2, 0.5, 1.4, 3.4, 0.6, 1.2, 0.4);
  sph(ru, mats.vine, 1.2, -4, 1.4, 2, 8, false);
  sph(ru, mats.foliage, 1.4, 5, 1.6, -2, 8, false);
  for (let i = 0; i < 4; i++) {
    box(ru, mats.wood, 0.18, 7, 0.18, 7, 3.6, -3 + i * 1.6);
    box(ru, mats.wood, 0.18, 7, 0.18, 9.2, 3.6, -3 + i * 1.6);
  }
  box(ru, mats.wood, 2.6, 0.16, 5.2, 8.1, 4.2, -0.6);
  box(ru, mats.wood, 2.6, 0.16, 5.2, 8.1, 6.6, -0.6);
  box(ru, mats.statueOld, 1.1, 0.7, 0.8, 8.1, 5.0, -0.4);
  box(ru, mats.iron, 0.8, 0.15, 0.15, 8.6, 4.4, 1.2);

  return islands;
}
