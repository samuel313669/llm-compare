import * as THREE from 'three';
import { addMesh, box, cyl, sph, cone, randRange } from './kit.js';
import { MAIN } from './island.js';

function dome(parent, mats, r, x, y, z, rib = true) {
  const drum = cyl(parent, mats.stone, r * 0.92, r * 0.96, r * 0.42, x, y, z, 20);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    box(parent, mats.windowDark, r * 0.18, r * 0.22, 0.1, x + Math.cos(a) * r * 0.93, y, z + Math.sin(a) * r * 0.93, -a, false);
  }
  const hemi = addMesh(parent, new THREE.SphereGeometry(r, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), mats.copper, [x, y + r * 0.2, z]);
  if (rib) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const ribMesh = addMesh(parent, new THREE.TorusGeometry(r * 0.98, 0.08, 6, 16, Math.PI / 2), mats.gold, [x, y + r * 0.2, z], [0, a, 0], null, false);
    }
  }
  cyl(parent, mats.gold, 0.18, 0.22, r * 0.35, x, y + r * 1.25, z, 8, false);
  sph(parent, mats.gold, 0.28, x, y + r * 1.48, z, 8, false);
  return hemi;
}

function flyingButtress(parent, mats, x, z, side) {
  const g = new THREE.Group();
  g.position.set(x, MAIN.templeY, z);
  box(g, mats.stone, 1.3, 10, 1.6, side * 2.2, 5, 0);
  const fly = box(g, mats.stoneWarm, 4.6, 0.55, 0.7, side * 0.2, 8.4, 0);
  fly.rotation.z = side * -0.55;
  cone(g, mats.copper, 0.55, 1.6, side * 2.2, 10.9, 0, 6);
  parent.add(g);
}

function statueFigure(parent, mats, x, y, z, variant) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  box(g, mats.stoneDark, 1.5, 1.6, 1.5, 0, 0.8, 0);
  cyl(g, mats.statue, 0.42, 0.5, 2.2, 0, 2.7, 0, 8);
  sph(g, mats.statue, 0.38, 0, 4.05, 0, 8);
  if (variant % 3 === 0) box(g, mats.statue, 1.6, 0.28, 0.28, 0, 3.2, 0);
  if (variant % 3 === 1) cyl(g, mats.statue, 0.08, 0.08, 2.4, 0.55, 3.1, 0, 6);
  if (variant % 3 === 2) box(g, mats.statue, 0.28, 1.3, 0.7, 0.5, 3.0, 0);
  parent.add(g);
}

export function buildTemple(scene, mats, anim) {
  const root = new THREE.Group();
  root.name = 'temple';
  const y0 = MAIN.templeY;

  const plat = cyl(root, mats.paving, 30.5, 31.2, 1.4, 0, y0 - 0.4, 0, 40);
  plat.receiveShadow = true;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(30.8, 32.2, y0 - MAIN.lowerY, 40, 1, true), mats.stone);
  wall.position.y = (y0 + MAIN.lowerY) / 2;
  wall.castShadow = true;
  root.add(wall);

  for (let i = 0; i < 22; i++) {
    const t = i / 21;
    const z = 46 - t * 16;
    const y = MAIN.lowerY + t * (y0 - MAIN.lowerY);
    box(root, mats.stone, 12, 0.32, 1.15, 0, y, z);
    if (i === 8 || i === 15) box(root, mats.paving, 14, 0.28, 3.4, 0, y + 0.05, z);
    box(root, mats.stoneDark, 0.22, 1.1, 1.15, -6.2, y + 0.6, z);
    box(root, mats.stoneDark, 0.22, 1.1, 1.15, 6.2, y + 0.6, z);
    if (i % 4 === 0) {
      cyl(root, mats.iron, 0.08, 0.1, 2.4, -6.6, y + 1.3, z, 6, false);
      sph(root, mats.lampGlow, 0.2, -6.6, y + 2.6, z, 8, false);
      cyl(root, mats.iron, 0.08, 0.1, 2.4, 6.6, y + 1.3, z, 6, false);
      sph(root, mats.lampGlow, 0.2, 6.6, y + 2.6, z, 8, false);
    }
  }

  cyl(root, mats.paving, 16, 16, 0.2, 0, y0 + 0.2, 16, 32);
  const star = addMesh(root, new THREE.CircleGeometry(3.2, 10), mats.gold, [0, y0 + 0.32, 16], [-Math.PI / 2, 0, 0], null, false);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    box(root, mats.stoneDark, 0.18, 0.04, 12, Math.cos(a) * 6, y0 + 0.3, 16 + Math.sin(a) * 6, -a, false);
  }
  for (let i = 0; i < 6; i++) {
    statueFigure(root, mats, -9.5, y0, 10 + i * 2.3, i);
    statueFigure(root, mats, 9.5, y0, 10 + i * 2.3, i + 2);
  }

  box(root, mats.stone, 22, 12, 28, 0, y0 + 6, -4);
  box(root, mats.stoneWarm, 18, 10, 8, 0, y0 + 5.2, 12);
  for (let k = 0; k < 4; k++) {
    const w = 7.2 - k * 1.1;
    const h = 8.4 - k * 0.7;
    const arch = addMesh(root, new THREE.TorusGeometry(w * 0.5, 0.28, 8, 16, Math.PI), mats.stone, [0, y0 + 1.2 + k * 0.15, 16.2 - k * 0.7], [0, 0, 0]);
    box(root, mats.stone, 0.7, h, 0.7, -w * 0.5, y0 + h * 0.5, 16.2 - k * 0.7);
    box(root, mats.stone, 0.7, h, 0.7, w * 0.5, y0 + h * 0.5, 16.2 - k * 0.7);
  }
  addMesh(root, new THREE.CircleGeometry(2.3, 20), mats.gold, [0, y0 + 9.4, 16.15], null, null, false);
  addMesh(root, new THREE.RingGeometry(1.5, 2.25, 16), mats.copper, [0, y0 + 9.4, 16.2], null, null, false);
  box(root, mats.interior, 3.2, 5.4, 0.2, 0, y0 + 2.8, 15.4, 0, false);
  box(root, mats.woodDark, 1.3, 5.2, 0.18, -1.15, y0 + 2.7, 16.05, 0.35);
  box(root, mats.woodDark, 1.3, 5.2, 0.18, 1.15, y0 + 2.7, 16.05, -0.35);
  statueFigure(root, mats, -8.4, y0, 15.2, 1);
  statueFigure(root, mats, 8.4, y0, 15.2, 4);

  dome(root, mats, 8.6, 0, y0 + 13.2, -4, true);
  dome(root, mats, 3.3, -8.4, y0 + 12.2, -10, false);
  dome(root, mats, 3.3, 8.4, y0 + 12.2, -10, false);
  dome(root, mats, 3.1, -8.2, y0 + 12.2, 2.5, false);
  dome(root, mats, 3.1, 8.2, y0 + 12.2, 2.5, false);

  for (const sx of [-12.4, 12.4]) {
    box(root, mats.stone, 4.4, 18, 4.4, sx, y0 + 9, 12);
    box(root, mats.stoneDark, 4.8, 0.35, 4.8, sx, y0 + 18.2, 12);
    box(root, mats.windowDark, 1.5, 2.6, 0.16, sx, y0 + 15.4, 14.25, 0, false);
    addMesh(root, new THREE.SphereGeometry(0.9, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65), mats.gold, [sx, y0 + 15.2, 12]);
    cone(root, mats.copper, 3.1, 4.6, sx, y0 + 20.6, 12, 8);
    sph(root, mats.gold, 0.22, sx, y0 + 23.1, 12, 8, false);
  }

  for (let i = 0; i < 5; i++) {
    flyingButtress(root, mats, -12.8, -12 + i * 4.2, -1);
    flyingButtress(root, mats, 12.8, -12 + i * 4.2, 1);
  }

  const spire = new THREE.Group();
  spire.position.set(0, y0 + 22.2, -4);
  for (let i = 0; i < 4; i++) {
    const r = 1.7 - i * 0.22;
    cyl(spire, mats.stone, r, r + 0.1, 3.1, 0, 1.6 + i * 3.1, 0, 10);
    box(spire, mats.windowDark, 0.45, 0.8, 0.1, 0, 1.8 + i * 3.1, r + 0.02, 0, false);
  }
  cone(spire, mats.copper, 1.15, 3.4, 0, 14.4, 0, 8);
  root.add(spire);

  const crystalY = y0 + 39.4;
  const ball = sph(root, mats.crystal, 2.35, 0, crystalY, -4, 24, false);
  const core = sph(root, mats.crystalCore, 0.85, 0, crystalY, -4, 12, false);
  anim.crystalBall = core;
  anim.crystalOrb = ball;

  anim.rings = [];
  const tilts = [
    [0.4, 0.1, 0.2],
    [1.1, 0.6, -0.3],
    [0.2, 1.2, 0.8],
  ];
  tilts.forEach((tilt, ri) => {
    const ring = new THREE.Group();
    ring.position.set(0, crystalY, -4);
    ring.rotation.set(tilt[0], tilt[1], tilt[2]);
    const n = 18;
    const R = 3.3 + ri * 0.35;
    const linkGeo = new THREE.TorusGeometry(0.28, 0.07, 6, 10);
    const inst = new THREE.InstancedMesh(linkGeo, mats.gold, n);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * R, 0, Math.sin(a) * R);
      dummy.rotation.set(i % 2 === 0 ? Math.PI / 2 : 0, -a, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    ring.add(inst);
    root.add(ring);
    anim.rings.push({ obj: ring, speed: 0.18 + ri * 0.07, dir: ri % 2 === 0 ? 1 : -1 });
  });

  const reservoir = new THREE.Group();
  reservoir.position.set(0, y0 + 0.4, -24);
  cyl(reservoir, mats.stone, 7.2, 7.6, 1.6, 0, 0.4, 0, 20);
  cyl(reservoir, mats.water, 6.5, 6.5, 0.3, 0, 1.15, 0, 20, false);
  root.add(reservoir);
  anim.reservoir = reservoir;

  scene.add(root);
  return { root, crystalY };
}
