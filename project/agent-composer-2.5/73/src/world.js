import * as THREE from 'three';
import { CFG, PAL } from './config.js';
import { MAT } from './materials.js';
import { box, cyl, sph, hash, outlineTree } from './utils.js';
import { signTex } from './textures.js';
import { mappedToon } from './materials.js';

const H = CFG.half;
const TOP = CFG.quayTop;
const BOT = CFG.baseBottom;
const FZ = CFG.frontInnerZ;
const AX = CFG.armInnerX;
const BZ = CFG.breakwaterZ;

function tetrapodGeo() {
  const g = new THREE.Group();
  const mat = MAT.concrete;
  const core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), mat);
  g.add(core);
  const dirs = [
    [0.55, 0.55, 0.55],
    [-0.55, 0.55, -0.55],
    [-0.55, -0.15, 0.55],
    [0.55, -0.15, -0.55],
  ];
  dirs.forEach((d) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.85, 7), mat);
    const v = new THREE.Vector3(...d).normalize();
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
    leg.position.copy(v.multiplyScalar(0.38));
    g.add(leg);
  });
  return g;
}

function stackedWall(parent, x, z, w, d, face) {
  const wallH = TOP - BOT;
  const mesh = box(parent, MAT.seawall, w, wallH, d, x, (TOP + BOT) / 2, z);
  mesh.receiveShadow = true;
  return mesh;
}

function barnaclesAndWeeds(parent, positions) {
  positions.forEach((p, i) => {
    const n = 5 + (i % 4);
    for (let k = 0; k < n; k++) {
      const s = 0.04 + hash(i * 9 + k) * 0.05;
      sph(parent, MAT.barnacle, s, p[0] + (hash(k + i) - 0.5) * 0.5, CFG.waterY - 0.15 - hash(k) * 0.7, p[2] + (hash(k + 3) - 0.5) * 0.4, 6);
    }
    for (let k = 0; k < 3; k++) {
      const weed = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.55 + hash(k + i) * 0.4), MAT.waterPlant);
      weed.position.set(p[0] + (hash(k + 2) - 0.5) * 0.4, CFG.waterY - 0.55, p[2]);
      weed.userData.sway = { phase: hash(i + k) * 6, amp: 0.18 };
      weed.userData.noOutline = true;
      parent.add(weed);
      parent.userData.weeds = parent.userData.weeds || [];
      parent.userData.weeds.push(weed);
    }
  });
}

function ironLadder(parent, x, z, faceZ) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  cyl(g, MAT.iron, 0.025, 0.025, TOP - CFG.waterY + 1.4, -0.16, (TOP + CFG.waterY - 1.4) / 2, 0, 6);
  cyl(g, MAT.iron, 0.025, 0.025, TOP - CFG.waterY + 1.4, 0.16, (TOP + CFG.waterY - 1.4) / 2, 0, 6);
  for (let i = 0; i < 8; i++) {
    box(g, MAT.iron, 0.34, 0.03, 0.03, 0, TOP - 0.15 - i * 0.28, 0);
  }
  if (faceZ) g.rotation.y = Math.PI / 2;
  parent.add(g);
}

function mooringRing(parent, x, y, z, ry = 0) {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 14), MAT.iron);
  ring.position.set(x, y, z);
  ring.rotation.y = ry;
  ring.castShadow = true;
  parent.add(ring);
}

function makeHill(parent) {
  const hill = new THREE.Group();
  const geo = new THREE.SphereGeometry(4.6, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const mesh = new THREE.Mesh(geo, MAT.hill);
  mesh.scale.set(1.05, 0.48, 0.95);
  mesh.position.set(10.3, TOP - 0.05, -10.1);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  hill.add(mesh);

  const slope = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.4, 1.3, 16), MAT.dirt);
  slope.position.set(10.3, TOP + 0.2, -10.1);
  hill.add(slope);

  for (let i = 0; i < 14; i++) {
    const tx = 8.0 + hash(i) * 4.4;
    const tz = -11.4 + hash(i + 4) * 4.8;
    const th = 0.9 + hash(i + 2) * 0.8;
    cyl(hill, MAT.trunk, 0.06, 0.09, th, tx, TOP + 1.1 + th / 2, tz, 6);
    const crown = sph(hill, i % 2 ? MAT.leaf : MAT.leafDark, 0.42 + hash(i) * 0.22, tx, TOP + 1.1 + th + 0.2, tz, 8);
    crown.userData.tree = true;
    crown.userData.phase = hash(i) * 6;
    hill.userData.trees = hill.userData.trees || [];
    hill.userData.trees.push(crown);
  }

  const houses = [
    [8.9, -8.0, 0.35],
    [10.8, -8.8, -0.15],
    [12.1, -7.6, 0.55],
  ];
  houses.forEach(([x, z, ry], i) => {
    const h = new THREE.Group();
    h.position.set(x, TOP + 0.85, z);
    h.rotation.y = ry;
    box(h, MAT.plaster, 1.15, 0.72, 0.9, 0, 0.36, 0);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.48, 4), MAT.tile);
    roof.position.y = 0.92;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    h.add(roof);
    box(h, MAT.woodDark, 0.22, 0.38, 0.04, 0, 0.22, 0.46);
    box(h, MAT.glass, 0.22, 0.18, 0.03, -0.32, 0.42, 0.46);
    hill.add(h);
  });

  parent.add(hill);
  return hill;
}

function distantBreakwater(parent) {
  const g = new THREE.Group();
  box(g, MAT.concrete, 9.5, 0.55, 0.7, -2.5, CFG.waterY + 0.22, -16.8);
  box(g, MAT.seawall, 9.5, 1.1, 0.18, -2.5, CFG.waterY - 0.3, -16.45);
  parent.add(g);
}

export function createWorld(scene) {
  const root = new THREE.Group();
  root.name = 'world';
  root.userData.weeds = [];

  const base = box(root, MAT.concrete, CFG.size, 0.18, CFG.size, 0, BOT - 0.09, 0);
  base.receiveShadow = true;

  const frontW = CFG.size;
  const frontD = H - FZ;
  box(root, MAT.concreteWet, frontW, TOP - BOT, frontD, 0, (TOP + BOT) / 2, (H + FZ) / 2);

  const armW = AX - (-H);
  const armD = FZ - BZ;
  box(root, MAT.concreteWet, armW, TOP - BOT, armD, (-H + AX) / 2, (TOP + BOT) / 2, (FZ + BZ) / 2);

  const bwLen = 9.4;
  box(root, MAT.concrete, bwLen, TOP - BOT + 0.08, 1.55, AX + bwLen / 2 - 0.1, (TOP + BOT) / 2 + 0.04, BZ - 0.15);
  box(root, MAT.concrete, 1.7, TOP - BOT + 0.2, 1.7, AX + bwLen + 0.3, (TOP + BOT) / 2 + 0.1, BZ - 0.15);

  stackedWall(root, 0, H - 0.02, CFG.size, 0.08, 'front');
  stackedWall(root, -H + 0.02, (H + BZ) / 2, 0.08, H - BZ, 'left');

  const curbH = 0.1;
  box(root, MAT.warn, frontW - 0.3, curbH, 0.14, 0, TOP + curbH / 2, FZ + 0.06);
  box(root, MAT.warn, 0.14, curbH, armD - 0.2, AX - 0.06, TOP + curbH / 2, (FZ + BZ) / 2);
  box(root, MAT.warn, bwLen, curbH, 0.12, AX + bwLen / 2 - 0.1, TOP + 0.1, BZ + 0.62);

  box(root, MAT.concrete, 1.5, 0.18, 0.7, -1.6, TOP - 0.28, FZ + 0.42);
  box(root, MAT.concrete, 1.5, 0.18, 0.7, -1.6, TOP - 0.5, FZ + 0.95);
  box(root, MAT.concrete, 1.5, 0.18, 0.7, -1.6, TOP - 0.72, FZ + 1.48);
  box(root, MAT.concreteWet, 2.1, 0.12, 1.3, 0.4, TOP - 0.78, FZ + 0.7);

  const slope = box(root, MAT.concrete, 2.4, 0.12, 3.2, 8.6, TOP - 0.55, FZ + 1.5, -0.32, 0, 0);

  ironLadder(root, AX + 0.02, 1.4, false);
  ironLadder(root, AX + 0.02, -3.2, false);
  ironLadder(root, 3.4, FZ - 0.02, true);

  mooringRing(root, AX + 0.03, 0.55, 0.6, Math.PI / 2);
  mooringRing(root, AX + 0.03, 0.2, 0.6, Math.PI / 2);
  mooringRing(root, 2.2, 0.55, FZ - 0.03, 0);
  mooringRing(root, 2.2, 0.22, FZ - 0.03, 0);

  barnaclesAndWeeds(root, [
    [AX + 0.05, 0, 2.2],
    [AX + 0.05, 0, -1.5],
    [AX + 0.05, 0, -5.0],
    [1.0, 0, FZ - 0.05],
    [4.5, 0, FZ - 0.05],
    [-1.2, 0, FZ - 0.05],
  ]);

  const tetra = tetrapodGeo();
  const tetraPos = [
    [12.1, CFG.waterY + 0.15, 4.4, 0.3],
    [12.4, CFG.waterY + 0.05, 3.2, 1.1],
    [11.5, CFG.waterY + 0.2, 2.3, 2.0],
    [12.2, CFG.waterY + 0.1, -6.8, 0.7],
    [6.6, CFG.waterY + 0.18, BZ - 1.15, 1.4],
    [5.2, CFG.waterY + 0.1, BZ - 1.35, 2.2],
  ];
  tetraPos.forEach((p, i) => {
    const t = tetra.clone(true);
    t.position.set(p[0], p[1], p[2]);
    t.rotation.set(0.2, p[3], 0.15);
    t.scale.setScalar(0.95 + hash(i) * 0.2);
    root.add(t);
  });

  const foamBits = [];
  tetraPos.forEach((p, i) => {
    for (let k = 0; k < 4; k++) {
      const f = sph(root, MAT.foam, 0.08 + hash(i + k) * 0.06, p[0] + (hash(k) - 0.5) * 0.7, CFG.waterY + 0.08, p[2] + (hash(k + 2) - 0.5) * 0.7, 6);
      f.userData.noOutline = true;
      f.castShadow = false;
      foamBits.push(f);
    }
  });

  const hill = makeHill(root);
  distantBreakwater(root);

  const signMap = signTex([
    { text: '陽雨漁港', size: 64 },
    { text: '注意落水', size: 48 },
  ]);
  const sign = box(root, mappedToon(signMap), 1.35, 0.85, 0.06, -8.6, TOP + 0.85, 8.4);
  box(root, MAT.woodDark, 0.08, 1.3, 0.08, -9.15, TOP + 0.55, 8.4);
  box(root, MAT.woodDark, 0.08, 1.3, 0.08, -8.05, TOP + 0.55, 8.4);

  outlineTree(root, 1.012);

  scene.add(root);
  return {
    root,
    hill,
    foamBits,
    update(t, wind) {
      (root.userData.weeds || []).forEach((w) => {
        w.rotation.z = Math.sin(t * 1.3 + w.userData.sway.phase) * w.userData.sway.amp;
        w.rotation.x = Math.cos(t * 1.1 + w.userData.sway.phase) * 0.08;
      });
      foamBits.forEach((f, i) => {
        const s = 0.85 + Math.sin(t * 2.2 + i) * 0.18 + wind * 0.15;
        f.scale.setScalar(s);
        f.position.y = CFG.waterY + 0.06 + Math.sin(t * 2.6 + i * 0.7) * 0.04;
      });
      (hill.userData.trees || []).forEach((tr) => {
        tr.rotation.z = Math.sin(t * 1.4 + tr.userData.phase) * (0.04 + wind * 0.12);
      });
    },
  };
}
