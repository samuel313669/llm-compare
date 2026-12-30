import * as THREE from 'three';
import {
  M, box, cyl, sph, cone, mesh, add, mapleLeafGeometry, ginkgoLeafGeometry, rand,
} from './lib.js';

const mapleGeo = mapleLeafGeometry();
const ginkgoGeo = ginkgoLeafGeometry();
const leafDummy = new THREE.Object3D();

export function stoneLantern(parent, x, y, z, scale = 1, lit = true) {
  const g = new THREE.Group();
  cyl(g, M.stone, 0.16 * scale, 0.2 * scale, 0.12 * scale, 0, 0.06 * scale, 0, 8);
  cyl(g, M.stone, 0.07 * scale, 0.09 * scale, 0.42 * scale, 0, 0.32 * scale, 0, 8);
  box(g, M.stone, 0.28 * scale, 0.22 * scale, 0.28 * scale, 0, 0.62 * scale, 0);
  if (lit) {
    const glow = sph(g, M.washi, 0.07 * scale, 0, 0.62 * scale, 0, 8);
    glow.userData.noOutline = true;
    glow.castShadow = false;
  }
  mesh(new THREE.ConeGeometry(0.24 * scale, 0.16 * scale, 4), M.stone, g, 0, 0.82 * scale, 0).rotation.y = Math.PI / 4;
  sph(g, M.moss, 0.05 * scale, 0.04 * scale, 0.9 * scale, 0.02 * scale, 6);
  add(parent, g, x, y, z);
  return g;
}

export function komainu(parent, x, y, z, face = 1) {
  const g = new THREE.Group();
  box(g, M.stone, 0.42, 0.18, 0.5, 0, 0.09, 0);
  sph(g, M.stone, 0.2, 0, 0.38, 0.04, 10);
  sph(g, M.stone, 0.16, 0, 0.58, 0.16, 10);
  cone(g, M.stone, 0.05, 0.12, -0.08, 0.72, 0.16, 6);
  cone(g, M.stone, 0.05, 0.12, 0.08, 0.72, 0.16, 6);
  box(g, M.stone, 0.1, 0.22, 0.1, -0.1, 0.2, 0.16);
  box(g, M.stone, 0.1, 0.22, 0.1, 0.1, 0.2, 0.16);
  g.rotation.y = face > 0 ? 0 : Math.PI;
  add(parent, g, x, y, z);
  return g;
}

export function jizo(parent, x, y, z, hat = 0xc43a2e) {
  const g = new THREE.Group();
  cyl(g, M.stone, 0.1, 0.12, 0.28, 0, 0.14, 0, 8);
  sph(g, M.stone, 0.11, 0, 0.36, 0, 8);
  const bib = box(g, toonBib(hat), 0.16, 0.1, 0.04, 0, 0.24, 0.1);
  bib.userData.noOutline = true;
  sph(g, toonBib(hat), 0.12, 0, 0.46, 0, 8);
  add(parent, g, x, y, z);
  return g;
}

function toonBib(color) {
  return color === 0xc43a2e ? M.vermilion : M.felt;
}

export function mapleTree(parent, x, y, z, h = 3.2, hue = 0) {
  const g = new THREE.Group();
  cyl(g, M.woodDark, 0.08, 0.14, h * 0.55, 0, h * 0.27, 0, 7);
  const mat = hue > 0.5 ? M.leafMaple2 : M.leafMaple;
  const count = 70;
  const inst = new THREE.InstancedMesh(mapleGeo, mat, count);
  inst.castShadow = false;
  inst.userData.noOutline = true;
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const r = 0.3 + rand() * 1.15;
    leafDummy.position.set(Math.cos(a) * r, h * 0.45 + rand() * h * 0.5, Math.sin(a) * r);
    leafDummy.rotation.set(rand() * 0.8, rand() * 6, rand() * 0.8);
    const s = 0.2 + rand() * 0.16;
    leafDummy.scale.setScalar(s);
    leafDummy.updateMatrix();
    inst.setMatrixAt(i, leafDummy.matrix);
  }
  g.add(inst);
  add(parent, g, x, y, z);
  return g;
}

export function ginkgoTree(parent, x, y, z) {
  const g = new THREE.Group();
  cyl(g, M.wood, 0.48, 0.78, 3.6, 0, 1.8, 0, 12);
  cyl(g, M.wood, 0.28, 0.42, 2.8, 0.12, 4.6, 0.06, 10);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const root = cyl(g, M.woodDark, 0.08, 0.16, 1.6, Math.cos(a) * 0.7, 0.2, Math.sin(a) * 0.7, 6);
    root.rotation.z = Math.cos(a) * 0.9;
    root.rotation.x = Math.sin(a) * 0.9;
  }
  const rope = mesh(new THREE.TorusGeometry(0.58, 0.05, 8, 20), M.cream, g, 0, 1.5, 0);
  rope.rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i++) {
    const p = box(g, M.paper, 0.08, 0.28, 0.02, Math.cos(i) * 0.5, 1.28, Math.sin(i) * 0.5);
    p.userData.sway = true;
    p.userData.phase = i;
  }
  const count = 420;
  const inst = new THREE.InstancedMesh(ginkgoGeo, M.leafGinkgo, count);
  inst.castShadow = false;
  inst.userData.noOutline = true;
  inst.userData.canopy = true;
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const r = 0.25 + rand() * 2.7;
    leafDummy.position.set(Math.cos(a) * r, 4.6 + rand() * 3.6, Math.sin(a) * r * 0.9);
    leafDummy.rotation.set(rand() * 0.8, rand() * 6, rand() * 0.8);
    leafDummy.scale.setScalar(0.42 + rand() * 0.34);
    leafDummy.updateMatrix();
    inst.setMatrixAt(i, leafDummy.matrix);
  }
  g.add(inst);
  add(parent, g, x, y, z);
  return { group: g, canopy: inst };
}

export function bambooCluster(parent, x, y, z, n = 10) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const px = (rand() - 0.5) * 2.2;
    const pz = (rand() - 0.5) * 1.1;
    const h = 3.4 + rand() * 1.1;
    const stalk = cyl(g, M.bamboo, 0.045, 0.055, h, px, h / 2, pz, 6);
    stalk.userData.sway = true;
    stalk.userData.phase = i;
    for (let k = 0; k < 4; k++) {
      const lf = mesh(mapleGeo, M.leafGreen, g, px + 0.12, h * 0.55 + k * 0.28, pz);
      lf.scale.setScalar(0.35);
      lf.userData.noOutline = true;
      lf.castShadow = false;
    }
  }
  add(parent, g, x, y, z);
  return g;
}

export function cedar(parent, x, y, z, h = 5.2) {
  const g = new THREE.Group();
  cyl(g, M.woodDark, 0.08, 0.12, h * 0.35, 0, h * 0.17, 0, 6);
  cone(g, M.cedar, 0.7, h * 0.45, 0, h * 0.5, 0, 7);
  cone(g, M.cedar, 0.52, h * 0.38, 0, h * 0.72, 0, 7);
  cone(g, M.cedar, 0.32, h * 0.28, 0, h * 0.9, 0, 7);
  add(parent, g, x, y, z);
  return g;
}

export function persimmonTree(parent, x, y, z) {
  const g = new THREE.Group();
  cyl(g, M.woodDark, 0.1, 0.16, 2.4, 0, 1.2, 0, 7);
  for (let i = 0; i < 14; i++) {
    const a = rand() * Math.PI * 2;
    const r = 0.3 + rand() * 0.9;
    sph(g, M.petalOrange, 0.09, Math.cos(a) * r, 1.8 + rand() * 1.1, Math.sin(a) * r, 8);
  }
  add(parent, g, x, y, z);
  return g;
}

export function pine(parent, x, y, z) {
  const g = new THREE.Group();
  const trunk = cyl(g, M.woodDark, 0.1, 0.16, 2.2, 0, 1.0, 0, 7);
  trunk.rotation.z = 0.45;
  for (let i = 0; i < 8; i++) {
    const puff = sph(g, M.leafGreen, 0.26 + rand() * 0.08, 0.45 + i * 0.14, 1.55 + (i % 3) * 0.12, (rand() - 0.5) * 0.3, 8);
    puff.scale.y = 0.55;
  }
  add(parent, g, x, y, z);
  return g;
}

export function flowerBunch(parent, x, y, z, kind) {
  const g = new THREE.Group();
  const palette = {
    rose: M.petalRed,
    ranunculus: M.petalOrange,
    anemone: M.petalWhite,
    dahlia: M.petalRed,
    cosmos: M.petalOrange,
    mum: M.petalYellow,
    lavender: M.petalBlue,
  };
  const mat = palette[kind] || M.petalRed;
  cyl(g, M.leafGreen, 0.01, 0.012, 0.28, 0, 0.14, 0, 5);
  if (kind === 'lavender') {
    for (let i = 0; i < 7; i++) sph(g, mat, 0.025, 0, 0.22 + i * 0.03, 0, 6);
  } else if (kind === 'cosmos') {
    for (let i = 0; i < 8; i++) {
      const p = mesh(mapleGeo, mat, g, 0, 0.3, 0);
      p.scale.set(0.08, 0.08, 0.18);
      p.rotation.y = (i / 8) * Math.PI * 2;
      p.userData.noOutline = true;
    }
    sph(g, M.petalYellow, 0.03, 0, 0.3, 0, 6);
  } else if (kind === 'mum') {
    for (let r = 0; r < 3; r++) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        sph(g, mat, 0.035, Math.cos(a) * (0.04 + r * 0.03), 0.3, Math.sin(a) * (0.04 + r * 0.03), 6);
      }
    }
  } else if (kind === 'dahlia') {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const p = sph(g, mat, 0.045, Math.cos(a) * 0.07, 0.3, Math.sin(a) * 0.07, 6);
      p.scale.set(1.4, 0.5, 0.7);
    }
  } else if (kind === 'anemone') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      sph(g, mat, 0.05, Math.cos(a) * 0.05, 0.3, Math.sin(a) * 0.05, 6);
    }
    sph(g, M.black, 0.03, 0, 0.32, 0, 6);
  } else {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      sph(g, mat, 0.045, Math.cos(a) * 0.04, 0.3, Math.sin(a) * 0.04, 6);
    }
    sph(g, mat, 0.04, 0, 0.33, 0, 6);
  }
  add(parent, g, x, y, z);
  return g;
}

export function pinwheel(parent, x, y, z, color) {
  const g = new THREE.Group();
  cyl(g, M.wood, 0.012, 0.012, 0.7, 0, 0.35, 0, 5);
  const head = new THREE.Group();
  const mat = color;
  for (let i = 0; i < 4; i++) {
    const blade = box(head, mat, 0.16, 0.16, 0.01, 0.08, 0.08, 0);
    blade.rotation.z = (i * Math.PI) / 2;
  }
  head.position.y = 0.7;
  g.add(head);
  add(parent, g, x, y, z);
  g.userData.spin = head;
  return g;
}

export function hanging(parent, mat, w, h, x, y, z) {
  const m = box(parent, mat, w, h, 0.02, x, y, z);
  m.userData.sway = true;
  m.userData.phase = rand() * 10;
  m.castShadow = false;
  return m;
}

export { mapleGeo, ginkgoGeo };
