import * as THREE from 'three';
import { CFG } from './config.js';
import { MAT, mappedToon } from './materials.js';
import { box, cyl, sph, outlineTree } from './utils.js';
import { chalkboardTex, timetableTex } from './textures.js';

function crateStack(parent, x, y, z, n, mat) {
  for (let i = 0; i < n; i++) {
    box(parent, mat, 0.42, 0.22, 0.32, x + (i % 2) * 0.08, y + 0.12 + i * 0.23, z);
  }
}

export function createBuildings(scene) {
  const root = new THREE.Group();
  const TOP = CFG.quayTop;

  const warehouse = new THREE.Group();
  warehouse.position.set(-9.1, TOP, -2.2);
  warehouse.rotation.y = Math.PI / 2;
  box(warehouse, MAT.plaster, 4.4, 2.5, 0.12, 0, 1.25, -1.74);
  box(warehouse, MAT.plaster, 0.12, 2.5, 3.6, -2.14, 1.25, 0);
  box(warehouse, MAT.plaster, 0.12, 2.5, 3.6, 2.14, 1.25, 0);
  box(warehouse, MAT.plaster, 1.05, 2.5, 0.12, -1.67, 1.25, 1.74);
  box(warehouse, MAT.plaster, 1.05, 2.5, 0.12, 1.67, 1.25, 1.74);
  box(warehouse, MAT.plaster, 2.3, 0.45, 0.12, 0, 2.27, 1.74);
  box(warehouse, MAT.tile, 4.7, 0.16, 3.9, 0, 2.58, 0);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.1, 0.7, 4), MAT.tile);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 2.95;
  roof.scale.set(1.05, 1, 0.85);
  warehouse.add(roof);

  box(warehouse, MAT.iron, 2.3, 0.1, 0.08, 0, 2.08, 1.82);
  const shutter = box(warehouse, MAT.ironDark, 2.15, 0.72, 0.06, 0, 1.82, 1.86);
  shutter.userData.shutter = true;

  box(warehouse, MAT.wood, 4.1, 0.06, 3.3, 0, 0.04, 0);
  crateStack(warehouse, -1.3, 0.06, -0.8, 3, MAT.whitePlastic);
  crateStack(warehouse, -0.7, 0.06, -0.8, 2, MAT.blueCrate);
  crateStack(warehouse, -1.2, 0.06, 0.2, 4, MAT.whitePlastic);
  box(warehouse, MAT.whitePlastic, 0.9, 0.85, 0.7, 1.3, 0.48, -1.1);
  box(warehouse, MAT.iron, 0.7, 0.08, 0.55, 0.3, 0.55, 0.9);
  cyl(warehouse, MAT.iron, 0.04, 0.04, 0.5, 0.3, 0.3, 0.9, 8);
  box(warehouse, MAT.enamel, 0.28, 0.04, 0.28, 0.3, 0.62, 0.9);

  for (let i = 0; i < 4; i++) {
    box(warehouse, MAT.rubber, 0.12, 0.38, 0.18, -1.9, 0.7 + (i % 2) * 0.15, -1.4 + i * 0.28);
  }

  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.85), mappedToon(chalkboardTex()));
  board.position.set(-0.2, 1.45, -1.76);
  warehouse.add(board);

  for (let i = 0; i < 10; i++) {
    box(warehouse, MAT.ice, 0.12, 0.05, 0.1, -0.4 + (i % 5) * 0.22, 0.08, 0.6 + Math.floor(i / 5) * 0.2);
  }
  const wet = new THREE.Mesh(
    new THREE.CircleGeometry(0.7, 16),
    new THREE.MeshBasicMaterial({ color: 0xa8c8c8, transparent: true, opacity: 0.35, depthWrite: false })
  );
  wet.rotation.x = -Math.PI / 2;
  wet.position.set(0.4, 0.07, 0.3);
  warehouse.add(wet);

  const highWin = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.38), MAT.glassClear);
  highWin.position.set(-2.21, 1.9, 0.2);
  highWin.rotation.y = Math.PI / 2;
  warehouse.add(highWin);
  const highWin2 = highWin.clone();
  highWin2.position.set(-2.21, 1.9, -0.8);
  warehouse.add(highWin2);

  const beam1 = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.2, 12, 1, true), MAT.lightBeam);
  beam1.position.set(-1.3, 1.3, 0.2);
  beam1.rotation.z = 0.7;
  beam1.rotation.x = 0.2;
  warehouse.add(beam1);
  const beam2 = beam1.clone();
  beam2.position.set(-1.3, 1.3, -0.8);
  warehouse.add(beam2);

  const ceilGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 3.0),
    new THREE.MeshBasicMaterial({ color: 0xd8f0e8, transparent: true, opacity: 0.18, depthWrite: false })
  );
  ceilGlow.rotation.x = Math.PI / 2;
  ceilGlow.position.set(0, 2.42, 0);
  warehouse.add(ceilGlow);
  warehouse.userData.ceilGlow = ceilGlow;
  warehouse.userData.beams = [beam1, beam2];
  const whLight = new THREE.PointLight(0xffe6b0, 1.1, 6);
  whLight.position.set(0.4, 1.4, 0.6);
  warehouse.add(whLight);

  const wait = new THREE.Group();
  wait.position.set(-8.4, TOP, 3.05);
  wait.rotation.y = Math.PI / 2;
  box(wait, MAT.plaster, 3.3, 2.15, 0.1, 0, 1.08, -1.2);
  box(wait, MAT.plaster, 0.1, 2.15, 2.5, -1.6, 1.08, 0);
  box(wait, MAT.plaster, 0.1, 2.15, 2.5, 1.6, 1.08, 0);
  box(wait, MAT.plaster, 3.3, 0.28, 0.1, 0, 2.01, 1.2);
  box(wait, MAT.tile, 3.55, 0.14, 2.75, 0, 2.22, 0);
  const wroof = new THREE.Mesh(new THREE.ConeGeometry(2.3, 0.55, 4), MAT.tile);
  wroof.rotation.y = Math.PI / 4;
  wroof.position.y = 2.52;
  wroof.scale.set(1.05, 1, 0.82);
  wait.add(wroof);

  const glassFront = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.7), MAT.glassClear);
  glassFront.position.set(0, 1.05, 1.26);
  glassFront.userData.noOutline = true;
  wait.add(glassFront);
  box(wait, MAT.woodDark, 3.0, 0.06, 0.06, 0, 1.9, 1.26);
  box(wait, MAT.woodDark, 3.0, 0.06, 0.06, 0, 0.22, 1.26);
  box(wait, MAT.woodDark, 0.06, 1.7, 0.06, -1.45, 1.05, 1.26);
  box(wait, MAT.woodDark, 0.06, 1.7, 0.06, 1.45, 1.05, 1.26);
  box(wait, MAT.woodDark, 0.06, 1.7, 0.06, 0, 1.05, 1.26);

  box(wait, MAT.wood, 3.0, 0.05, 2.2, 0, 0.04, 0);
  box(wait, MAT.woodDark, 1.8, 0.08, 0.42, -0.2, 0.38, -0.2);
  box(wait, MAT.wood, 1.8, 0.06, 0.42, -0.2, 0.48, -0.2);
  box(wait, MAT.woodDark, 0.08, 0.38, 0.08, -1.0, 0.22, -0.2);
  box(wait, MAT.woodDark, 0.08, 0.38, 0.08, 0.6, 0.22, -0.2);

  const table = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.95), mappedToon(timetableTex()));
  table.position.set(-1.55, 1.2, -0.3);
  table.rotation.y = Math.PI / 2;
  wait.add(table);

  box(wait, MAT.woodDark, 0.38, 0.28, 0.22, 0.9, 0.55, -0.7);
  cyl(wait, MAT.gold, 0.04, 0.04, 0.08, 0.9, 0.72, -0.7, 8);
  box(wait, MAT.iron, 0.12, 0.12, 0.04, 0.9, 0.55, -0.58);

  cyl(wait, MAT.enamel, 0.1, 0.12, 0.22, 1.15, 0.2, 0.6, 10);
  sph(wait, MAT.leaf, 0.16, -1.15, 0.28, 0.7, 8);
  cyl(wait, MAT.rust, 0.1, 0.08, 0.16, -1.15, 0.1, 0.7, 8);

  const clock = new THREE.Group();
  clock.position.set(0.2, 1.7, -1.2);
  const face = cyl(clock, MAT.enamel, 0.18, 0.18, 0.04, 0, 0, 0, 16, Math.PI / 2, 0, 0);
  box(clock, MAT.iron, 0.015, 0.12, 0.02, 0, 0.03, 0.03);
  box(clock, MAT.iron, 0.09, 0.015, 0.02, 0.03, 0, 0.03);
  clock.rotation.z = 0.18;
  wait.add(clock);
  wait.userData.clock = clock;
  const waitLight = new THREE.PointLight(0xfff0d0, 0.9, 5);
  waitLight.position.set(0, 1.3, 0.2);
  wait.add(waitLight);

  outlineTree(warehouse, 1.015);
  outlineTree(wait, 1.015);
  root.add(warehouse);
  root.add(wait);
  scene.add(root);

  return {
    root,
    warehouse,
    wait,
    update(t, cloud) {
      const glow = warehouse.userData.ceilGlow;
      glow.material.opacity = 0.1 + (0.1 + Math.sin(t * 1.6) * 0.06) * cloud;
      warehouse.userData.beams.forEach((b, i) => {
        b.material.opacity = (0.08 + Math.sin(t * 0.7 + i) * 0.03) * cloud;
      });
    },
  };
}
