import * as THREE from 'three';
import { CFG } from './config.js';
import { addMesh, box, cyl, dome } from './utils.js';

export function createMainIsland(scene, mats) {
  const root = new THREE.Group();
  root.name = 'mainIsland';

  const rockH = 42;
  const rock = addMesh(root, cyl(38, 14, rockH, 10), mats.rock, 0, rockH / 2 - 18, 0);
  rock.name = 'rock';

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const cry = addMesh(
      root,
      cyl(0.4 + Math.random() * 0.6, 0.1, 3 + Math.random() * 4, 5),
      mats.crystal,
      Math.cos(a) * 8,
      -rockH + 8 + Math.random() * 6,
      Math.sin(a) * 8,
    );
    cry.userData.crystal = true;
  }
  const mainCrystal = addMesh(root, cyl(2.5, 0.5, 8, 8), mats.crystal, 0, -rockH + 10, 0);
  mainCrystal.userData.crystal = true;

  for (const side of [-1, 1]) {
    const chain = new THREE.Group();
    for (let j = 0; j < 14; j++) {
      addMesh(chain, new THREE.TorusGeometry(1.2, 0.35, 6, 8), mats.gold, 0, -j * 2.2, 0, Math.PI / 2);
    }
    chain.position.set(side * 6, -8, 4);
    root.add(chain);
    chain.userData.chain = true;
  }

  addMesh(root, box(6, 10, 3), mats.stoneDark, -8, -12, 10, 0, 0.2, 0);
  const idol = addMesh(root, box(5, 14, 4), mats.stone, 0, -10, 14);
  idol.scale.set(1.2, 1, 0.8);

  const wallY = 4;
  addMesh(root, cyl(34, 34, 4, 24), mats.stone, 0, wallY, 0);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    addMesh(root, cyl(3, 3.5, 8, 8), mats.stone, Math.cos(a) * 30, wallY + 6, Math.sin(a) * 30);
    addMesh(root, cyl(0, 3.2, 3, 8), mats.copper, Math.cos(a) * 30, wallY + 11, Math.sin(a) * 30);
  }
  addMesh(root, box(10, 12, 6), mats.stone, 0, wallY + 4, 28);
  addMesh(root, box(14, 2, 8), mats.stoneDark, 0, wallY, 32);

  const lower = new THREE.Group();
  lower.position.y = wallY + 2;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 6; col++) {
      const h = 3 + (row % 3);
      addMesh(
        lower,
        box(4, h, 4),
        row % 2 ? mats.stone : mats.stoneDark,
        (col - 2.5) * 6,
        h / 2,
        -8 - row * 5,
      );
      if (row === 2 && col === 2) {
        addMesh(lower, cyl(0, 2, 2, 8), mats.copper, (col - 2.5) * 6, h + 1, -8 - row * 5);
      }
    }
  }
  addMesh(lower, box(16, 0.4, 12), mats.stoneDark, 0, 0.2, -18);
  addMesh(lower, box(22, 6, 14), mats.stone, -14, 4, -10);
  addMesh(lower, cyl(0, 2.5, 8, 8), mats.copper, -14, 10, -10);
  root.add(lower);

  const upperY = 14;
  const terrace = addMesh(root, cyl(22, 22, 2, 20), mats.stone, 0, upperY, -4);
  terrace.receiveShadow = true;

  const temple = new THREE.Group();
  temple.position.set(0, upperY, -8);
  addMesh(temple, box(28, 8, 20), mats.stone, 0, 4, 0);
  addMesh(temple, dome(10, 20), mats.copper, 0, 10, 0);
  for (const sx of [-1, 1]) {
    addMesh(temple, box(3, 22, 3), mats.stone, sx * 14, 12, 0);
    addMesh(temple, cyl(0, 2, 6, 6), mats.gold, sx * 14, 24, 0);
  }
  addMesh(temple, box(16, 10, 2), mats.stoneDark, 0, 5, 10);
  const rose = addMesh(temple, box(8, 8, 0.4), mats.glassWarm, 0, 8, 10.2);
  rose.userData.glow = true;

  const spire = addMesh(temple, cyl(1.2, 2.5, 18, 8), mats.stone, 0, 22, 0);
  const orb = addMesh(temple, new THREE.SphereGeometry(2.2, 16, 16), mats.crystal, 0, 34, 0);
  orb.userData.orb = true;
  const ringA = addMesh(temple, new THREE.TorusGeometry(3.5, 0.15, 6, 24), mats.gold, 0, 34, 0);
  ringA.userData.ring = true;
  const ringB = ringA.clone();
  ringB.rotation.x = Math.PI / 3;
  ringB.userData.ring = true;
  temple.add(ringB);

  addMesh(temple, box(24, 1.5, 16), mats.stoneDark, 0, 0.5, 12);
  for (const sx of [-1, 1]) {
    addMesh(temple, box(2, 8, 2), mats.stone, sx * 8, 4.5, 14);
  }
  root.add(temple);

  const pool = addMesh(root, cyl(8, 8, 1.5, 16), mats.water, 0, upperY + 0.5, -22);
  pool.position.y = upperY + 0.5;

  for (let i = 0; i < 5; i++) {
    const fall = addMesh(
      root,
      box(2, 14, 1),
      mats.water,
      (i - 2) * 4,
      upperY - 6,
      24 + i * 2,
    );
    fall.userData.waterfall = true;
  }

  const flags = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const pole = addMesh(root, cyl(0.08, 0.08, 4, 4), mats.wood, Math.cos(a) * 28, wallY + 10, Math.sin(a) * 28);
    const flag = addMesh(root, box(2.5, 1.5, 0.05), mats.flag, Math.cos(a) * 28 + 1.2, wallY + 11.5, Math.sin(a) * 28);
    flag.userData.flag = true;
    flag.userData.phase = i * 0.7;
    flags.push(flag);
  }

  scene.add(root);

  const anim = {
    orb,
    ringA,
    ringB,
    flags,
    crystals: root.children.filter((c) => c.userData?.crystal),
    update(t, wind) {
      const p = t * 0.4;
      orb.material.emissiveIntensity = 0.5 + Math.sin(p) * 0.15;
      ringA.rotation.y = p * 0.5;
      ringB.rotation.z = p * 0.35;
      flags.forEach((f) => {
        f.rotation.y = Math.sin(t * 2 + f.userData.phase) * 0.35 * wind;
        f.position.z += Math.sin(t + f.userData.phase) * 0.002;
      });
      root.children.forEach((c) => {
        if (c.userData?.crystal) {
          c.material.emissiveIntensity = 0.4 + Math.sin(t * 0.8 + c.position.x) * 0.2;
        }
      });
    },
  };
  return { root, anim, temple, pool, wallY, upperY };
}