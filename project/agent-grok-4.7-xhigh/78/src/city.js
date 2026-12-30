import * as THREE from 'three';
import { addMesh, box, cyl, sph, cone, dummy, rand, randRange, pick } from './kit.js';
import { MAIN } from './island.js';

function merlonRing(parent, mats, radius, y, count) {
  const geo = new THREE.BoxGeometry(1.15, 1.35, 0.7);
  const inst = new THREE.InstancedMesh(geo, mats.stone, count);
  inst.castShadow = true;
  inst.receiveShadow = true;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * radius, y, Math.sin(a) * radius);
    dummy.rotation.set(0, -a, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  parent.add(inst);
}

function addTower(parent, mats, anim, a, radius) {
  const g = new THREE.Group();
  const x = Math.cos(a) * radius;
  const z = Math.sin(a) * radius;
  g.position.set(x, 0, z);
  cyl(g, mats.stone, 3.3, 3.6, 11, 0, 5.5, 0, 14);
  cyl(g, mats.stoneDark, 3.7, 3.7, 0.45, 0, 11.1, 0, 14);
  cone(g, mats.copper, 3.9, 4.2, 0, 13.4, 0, 12);
  sph(g, mats.gold, 0.22, 0, 15.7, 0, 8, false);
  const pole = cyl(g, mats.iron, 0.06, 0.06, 2.4, 0, 16.6, 0, 6, false);
  const flag = addMesh(g, new THREE.PlaneGeometry(1.8, 1.05), pick([mats.clothR, mats.clothG, mats.clothB]), [0.95, 17.1, 0], null, null, false);
  anim.flags.push({ mesh: flag, phase: a * 3 });
  for (let i = 0; i < 4; i++) {
    const aa = (i / 4) * Math.PI * 2;
    box(g, mats.windowDark, 0.7, 1.3, 0.12, Math.cos(aa) * 3.25, 7.2, Math.sin(aa) * 3.25, -aa, false);
  }
  parent.add(g);
}

function addGate(parent, mats, anim) {
  const g = new THREE.Group();
  g.position.set(0, 0, 70);
  box(g, mats.stone, 16, 12, 6, 0, 6, 0);
  const hole = addMesh(g, new THREE.CylinderGeometry(3.4, 3.4, 6.4, 16, 1, false, 0, Math.PI), mats.stoneDark, [0, 3.4, 0.2], [Math.PI / 2, 0, 0]);
  hole.rotation.z = Math.PI;
  box(g, mats.interior, 5.2, 6.2, 0.2, 0, 3.2, -2.6, 0, false);
  box(g, mats.gold, 8.4, 0.7, 0.4, 0, 7.3, 3.1);
  cyl(g, mats.stone, 3.6, 3.9, 14, -9.2, 7, 0, 12);
  cyl(g, mats.stone, 3.6, 3.9, 14, 9.2, 7, 0, 12);
  cone(g, mats.copper, 4.2, 4.4, -9.2, 16.2, 0, 12);
  cone(g, mats.copper, 4.2, 4.4, 9.2, 16.2, 0, 12);
  for (let i = 0; i < 8; i++) {
    box(g, mats.stoneDark, 3.6, 0.32, 1.4, 0, 0.2 + i * 0.32, 5.2 + i * 0.7);
  }
  const flagL = addMesh(g, new THREE.PlaneGeometry(1.6, 0.95), mats.clothR, [-9.2, 19.2, 0], null, null, false);
  const flagR = addMesh(g, new THREE.PlaneGeometry(1.6, 0.95), mats.clothG, [9.2, 19.2, 0], null, null, false);
  anim.flags.push({ mesh: flagL, phase: 0.4 }, { mesh: flagR, phase: 1.1 });
  parent.add(g);
}

function addLookout(parent, mats, a) {
  const g = new THREE.Group();
  const r = 74;
  g.position.set(Math.cos(a) * r, 8.4, Math.sin(a) * r);
  g.rotation.y = -a + Math.PI / 2;
  box(g, mats.stone, 6.4, 0.4, 5.2, 0, 0, 2.2);
  box(g, mats.stoneDark, 0.5, 2.2, 0.5, -2.6, -1.1, 0.4);
  box(g, mats.stoneDark, 0.5, 2.2, 0.5, 2.6, -1.1, 0.4);
  box(g, mats.stone, 6.4, 0.7, 0.18, 0, 0.55, 4.7);
  box(g, mats.wood, 2.2, 0.18, 0.55, 0, 0.4, 2.4);
  parent.add(g);
}

function addLamp(parent, mats, x, y, z) {
  cyl(parent, mats.iron, 0.08, 0.1, 2.6, x, y + 1.3, z, 6, false);
  sph(parent, mats.lampGlow, 0.22, x, y + 2.7, z, 8, false);
}

function addHouse(parent, mats, anim, x, y, z, w, d, h, ry, roofMat) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  box(g, pick([mats.plaster, mats.plasterBeige]), w, h, d, 0, h / 2, 0);
  const roof = addMesh(g, new THREE.ConeGeometry(Math.max(w, d) * 0.72, 2.1 + h * 0.08, 4), roofMat, [0, h + 0.9, 0], [0, Math.PI / 4, 0]);
  roof.scale.set(1, 1, d / w);
  box(g, mats.windowDark, 0.55, 0.7, 0.08, -w * 0.22, h * 0.55, d / 2 + 0.02, 0, false);
  box(g, mats.windowDark, 0.55, 0.7, 0.08, w * 0.22, h * 0.55, d / 2 + 0.02, 0, false);
  if (h > 6) {
    box(g, mats.windowDark, 0.5, 0.65, 0.08, 0, h * 0.82, d / 2 + 0.02, 0, false);
    box(g, mats.wood, 1.4, 0.12, 0.7, 0, h * 0.62, d / 2 + 0.4);
  }
  if (rand() > 0.55) box(g, mats.stoneDark, 0.45, 1.3, 0.45, w * 0.28, h + 1.5, -d * 0.15);
  if (rand() > 0.7) {
    const dormer = box(g, mats.plaster, 0.9, 0.8, 0.8, 0, h + 0.7, d * 0.18);
    cone(g, roofMat, 0.7, 0.6, 0, h + 1.3, d * 0.18, 4);
  }
  parent.add(g);
  return g;
}

function addTreeCypress(inst, i, x, y, z, s = 1) {
  dummy.position.set(x, y, z);
  dummy.rotation.set(0, rand() * 6, 0);
  dummy.scale.set(s, s, s);
  dummy.updateMatrix();
  inst.setMatrixAt(i, dummy.matrix);
}

function addAcademy(parent, mats) {
  const g = new THREE.Group();
  g.position.set(-22, MAIN.lowerY + 2.4, -10);
  box(g, mats.paving, 22, 0.3, 22, 0, 0.1, 0);
  box(g, mats.grass, 10, 0.2, 10, 0, 0.28, 0);
  cyl(g, mats.stoneDark, 0.7, 0.9, 0.5, 0, 0.55, 0, 10);
  cyl(g, mats.gold, 0.08, 0.08, 1.4, 0, 1.3, 0, 6, false);
  cyl(g, mats.woodDark, 0.35, 0.5, 4.2, 3.2, 2.3, 2.4, 8);
  sph(g, mats.foliage, 2.6, 3.2, 5.2, 2.4, 10);
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2;
    for (let i = -3; i <= 3; i++) {
      const x = Math.cos(a) * 10 + Math.sin(a) * i * 2.4;
      const z = Math.sin(a) * 10 - Math.cos(a) * i * 2.4;
      cyl(g, mats.stone, 0.32, 0.36, 3.6, x, 2.0, z, 8);
    }
    box(g, mats.stone, 20, 0.4, 2.2, Math.cos(a) * 10, 4.0, Math.sin(a) * 10, a);
  }
  box(g, mats.stoneWarm, 8, 5.5, 6, 0, 3.0, -12);
  cone(g, mats.copper, 5.2, 2.6, 0, 6.8, -12, 4);
  parent.add(g);
}

function addCityBellTower(parent, mats, anim) {
  const g = new THREE.Group();
  g.position.set(-8, MAIN.lowerY + 2.4, -22);
  box(g, mats.stone, 5.2, 16, 5.2, 0, 8, 0);
  box(g, mats.stoneDark, 5.8, 0.4, 5.8, 0, 16.2, 0);
  for (const s of [-1, 1]) {
    cyl(g, mats.gold, 1.15, 1.15, 0.12, s * 2.65, 12.4, 0, 16).rotation.z = Math.PI / 2;
    box(g, mats.windowDark, 1.6, 2.4, 0.2, 0, 13.6, s * 2.65, 0, false);
  }
  const bell = addMesh(g, new THREE.SphereGeometry(0.85, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.7), mats.gold, [0, 13.5, 0]);
  anim.cityBell = bell;
  cone(g, mats.copper, 3.6, 3.8, 0, 18.3, 0, 8);
  parent.add(g);
}

function addMarket(parent, mats, anim) {
  const g = new THREE.Group();
  g.position.set(34, MAIN.lowerY + 1.6, 30);
  cyl(g, mats.paving, 13, 13, 0.25, 0, 0.1, 0, 20);
  cyl(g, mats.stoneDark, 2.1, 2.4, 1.1, 0, 0.7, 0, 12);
  cyl(g, mats.water, 1.6, 1.6, 0.22, 0, 1.3, 0, 12, false);
  cyl(g, mats.water, 0.16, 0.22, 1.8, 0, 2.2, 0, 8, false);
  const colors = [mats.clothR, mats.clothG, mats.clothB, mats.clothW];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = Math.cos(a) * 7.6;
    const z = Math.sin(a) * 7.6;
    box(g, mats.plasterBeige, 3.0, 1.5, 1.8, x, 1.0, z, -a);
    const awn = box(g, colors[i % 4], 3.5, 0.16, 2.6, x, 2.55, z, -a);
    awn.rotation.x = -0.28;
    anim.awnings = anim.awnings || [];
    anim.awnings.push({ mesh: awn, phase: i });
    sph(g, pick([mats.flower, mats.grape, mats.gold]), 0.28, x, 1.4, z, 6, false);
    cyl(g, mats.woodDark, 0.08, 0.08, 2.2, x + Math.cos(a) * 1.4, 1.2, z + Math.sin(a) * 1.4, 6, false);
  }
  parent.add(g);
}

function addCanal(parent, mats) {
  const g = new THREE.Group();
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const x = THREE.MathUtils.lerp(-8, 30, t);
    const z = THREE.MathUtils.lerp(-28, 18, t);
    const y = MAIN.lowerY + 0.15 + Math.sin(t * 3) * 0.2;
    box(g, mats.water, 3.2, 0.18, 4.4, x, y, z, 0.6, false);
  }
  for (const t of [0.25, 0.55, 0.8]) {
    const x = THREE.MathUtils.lerp(-8, 30, t);
    const z = THREE.MathUtils.lerp(-28, 18, t);
    const arch = addMesh(g, new THREE.TorusGeometry(2.1, 0.28, 6, 12, Math.PI), mats.stone, [x, MAIN.lowerY + 0.4, z], [0, 0.6, 0]);
    box(g, mats.stone, 4.6, 0.28, 2.2, x, MAIN.lowerY + 2.3, z, 0.6);
  }
  parent.add(g);
}

export function buildCity(scene, mats, anim) {
  const root = new THREE.Group();
  root.name = 'city';
  anim.flags = anim.flags || [];

  const wallR = 68.5;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(wallR + 1.6, wallR + 2.2, 9.2, 64, 1, true), mats.stone);
  wall.position.y = 4.6;
  wall.castShadow = true;
  wall.receiveShadow = true;
  root.add(wall);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(wallR - 0.4, wallR - 0.2, 9.2, 64, 1, true), mats.stoneWarm);
  inner.position.y = 4.6;
  inner.material.side = THREE.BackSide;
  root.add(inner);
  cyl(root, mats.stoneDark, wallR + 1.8, wallR + 1.8, 0.45, 0, 9.3, 0, 64);
  merlonRing(root, mats, wallR + 1.5, 10.15, 96);

  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.18;
    if (Math.abs(((a + Math.PI * 2) % (Math.PI * 2)) - Math.PI / 2) < 0.28) continue;
    addTower(root, mats, anim, a, wallR + 0.4);
    box(root, mats.stoneDark, 1.3, 8.4, 2.2, Math.cos(a + 0.16) * (wallR + 1.8), 4.2, Math.sin(a + 0.16) * (wallR + 1.8), -a);
  }
  addGate(root, mats, anim);
  addLookout(root, mats, 0.35);
  addLookout(root, mats, 2.5);

  for (let i = 0; i < 8; i++) {
    const a = 0.4 + i * 0.18;
    box(root, mats.stoneDark, 2.4, 0.28, 1.1, Math.cos(a) * 64, 1.2 + i * 0.85, Math.sin(a) * 64, -a);
  }

  const lower = cyl(root, mats.paving, 64, 65, 1.1, 0, MAIN.lowerY - 0.4, 0, 48);
  lower.receiveShadow = true;
  const terraceWall = new THREE.Mesh(new THREE.CylinderGeometry(64.5, 66, 6.4, 48, 1, true), mats.stoneWarm);
  terraceWall.position.y = 3.6;
  terraceWall.castShadow = true;
  root.add(terraceWall);

  const roofA = mats.copper;
  const roofB = mats.tileRed;
  let nHouse = 0;
  for (let ring = 0; ring < 3; ring++) {
    const r = 40 + ring * 8.2;
    const count = 16 + ring * 4;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ring * 0.11;
      if (a > 1.15 && a < 1.95) continue;
      if (Math.hypot(Math.cos(a) * r + 22, Math.sin(a) * r + 10) < 14) continue;
      if (Math.hypot(Math.cos(a) * r - 34, Math.sin(a) * r - 30) < 18) continue;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = randRange(5.2, 8.4);
      addHouse(root, mats, anim, x, MAIN.lowerY, z, randRange(3.6, 5.2), randRange(3.4, 4.8), h, -a + Math.PI / 2, rand() > 0.45 ? roofA : roofB);
      nHouse++;
    }
  }

  box(root, mats.stoneWarm, 7, 5.4, 6, 34, MAIN.lowerY + 2.7, 8, -0.4);
  box(root, mats.woodDark, 2.4, 2.8, 0.2, 34, MAIN.lowerY + 1.5, 11.1, -0.4);
  box(root, mats.clothR, 1.6, 0.5, 0.08, 34, MAIN.lowerY + 3.6, 11.2, -0.4, false);
  sph(root, mats.mist, 0.6, 35.4, MAIN.lowerY + 6.2, 7.2, 8, false);

  box(root, mats.plasterBeige, 6.4, 4.8, 5.4, 18, MAIN.lowerY + 2.4, 36, 0.3);
  box(root, mats.wood, 1.8, 2.4, 0.16, 18, MAIN.lowerY + 1.3, 38.8, 0.3);
  box(root, mats.wood, 0.8, 0.45, 0.6, 16.6, MAIN.lowerY + 0.4, 39.2);
  box(root, mats.wood, 0.8, 0.45, 0.6, 19.2, MAIN.lowerY + 0.4, 39.4);

  addMarket(root, mats, anim);
  addAcademy(root, mats);
  addCityBellTower(root, mats, anim);
  addCanal(root, mats);

  box(root, mats.stone, 4.2, 5.5, 3.2, 8, MAIN.lowerY + 2.8, 32);
  box(root, mats.stone, 10, 3.4, 4.2, 8, MAIN.lowerY + 6.6, 32);

  const cyCount = 48;
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.22, 2.2, 6), mats.woodDark, cyCount);
  const crown = new THREE.InstancedMesh(new THREE.ConeGeometry(0.85, 5.4, 7), mats.foliage, cyCount);
  trunk.castShadow = crown.castShadow = true;
  for (let i = 0; i < cyCount; i++) {
    const a = (i / cyCount) * Math.PI * 2;
    const r = 62.2;
    dummy.position.set(Math.cos(a) * r, MAIN.lowerY + 1.1, Math.sin(a) * r);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    trunk.setMatrixAt(i, dummy.matrix);
    dummy.position.y = MAIN.lowerY + 4.6;
    dummy.updateMatrix();
    crown.setMatrixAt(i, dummy.matrix);
  }
  root.add(trunk, crown);
  anim.cypress = crown;

  for (let i = 0; i < 14; i++) {
    const a = rand() * Math.PI * 2;
    const r = randRange(36, 58);
    const tx = Math.cos(a) * r;
    const tz = Math.sin(a) * r;
    if (Math.hypot(tx - 34, tz - 30) < 16) continue;
    if (Math.hypot(tx + 22, tz + 10) < 14) continue;
    cyl(root, mats.woodDark, 0.18, 0.26, 2.4, tx, MAIN.lowerY + 1.2, tz, 6);
    sph(root, mats.foliageLite, 1.7, tx, MAIN.lowerY + 3.2, tz, 8);
  }

  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    sph(root, mats.vine, 1.1, Math.cos(a) * 64.8, MAIN.lowerY - 0.4, Math.sin(a) * 64.8, 7, false);
    if (i % 2 === 0) sph(root, mats.flower, 0.45, Math.cos(a) * 65.2, MAIN.lowerY - 1.1, Math.sin(a) * 65.2, 6, false);
  }

  for (let i = 0; i < 10; i++) addLamp(root, mats, Math.cos(i) * 34, MAIN.lowerY, Math.sin(i * 1.7) * 34);

  scene.add(root);
  return root;
}
