import * as THREE from 'three';
import { addMesh, box, cyl, sph } from './kit.js';
import { satWorld, SAT } from './satellites.js';

function basisAlong(from, to) {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length();
  dir.normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  return { dir, len, quat };
}

function addViaduct(scene, mats, from, to) {
  const g = new THREE.Group();
  const { len, quat } = basisAlong(from, to);
  g.position.copy(from);
  g.quaternion.copy(quat);
  const segs = Math.max(6, Math.round(len / 10));
  for (let i = 0; i <= segs; i++) {
    const z = (i / segs) * len;
    const y = Math.sin((i / segs) * Math.PI) * 1.2;
    box(g, mats.stone, 5.2, 0.4, len / segs + 0.2, 0, y, z);
    box(g, mats.stoneDark, 0.18, 0.9, len / segs, -2.5, y + 0.6, z);
    box(g, mats.stoneDark, 0.18, 0.9, len / segs, 2.5, y + 0.6, z);
    if (i % 2 === 0) {
      cyl(g, mats.iron, 0.07, 0.08, 2.2, -2.3, y + 1.4, z, 6, false);
      sph(g, mats.lampGlow, 0.16, -2.3, y + 2.6, z, 8, false);
    }
    if (i > 0 && i < segs) {
      const pierH = 10 + (i % 3) * 3;
      cyl(g, mats.stone, 0.7, 1.5, pierH, 0, y - pierH / 2, z, 8);
      coneTip(g, mats.stone, 1.5, 2.4, 0, y - pierH - 0.8, z);
      addMesh(g, new THREE.TorusGeometry(3.4, 0.38, 6, 12, Math.PI), mats.stoneWarm, [0, y - 3.4, z - len / segs / 2], [0, Math.PI / 2, 0]);
      addMesh(g, new THREE.TorusGeometry(2.4, 0.3, 6, 12, Math.PI), mats.stone, [0, y - 7.2, z - len / segs / 2], [0, Math.PI / 2, 0]);
    }
    if (i === (segs / 2) | 0) {
      box(g, mats.stone, 3.2, 0.3, 3.2, 4.0, y, z);
      box(g, mats.stoneDark, 3.2, 0.7, 0.16, 4.0, y + 0.5, z + 1.5);
    }
  }
  scene.add(g);
}

function coneTip(g, mat, r, h, x, y, z) {
  addMesh(g, new THREE.ConeGeometry(r, h, 8), mat, [x, y, z], [Math.PI, 0, 0]);
}

function addArchBridge(scene, mats, from, to) {
  const g = new THREE.Group();
  const { len, quat } = basisAlong(from, to);
  g.position.copy(from);
  g.quaternion.copy(quat);
  const arch = addMesh(g, new THREE.TorusGeometry(len * 0.42, 0.7, 8, 24, Math.PI), mats.stone, [0, -len * 0.08, len * 0.5], [0, Math.PI / 2, 0]);
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const z = t * len;
    const y = Math.sin(t * Math.PI) * (len * 0.16);
    box(g, mats.stone, 3.2, 0.32, len / 16 + 0.1, 0, y + 1.4, z);
    box(g, mats.stoneDark, 0.14, 0.55, 0.4, -1.5, y + 1.8, z);
    box(g, mats.stoneDark, 0.14, 0.55, 0.4, 1.5, y + 1.8, z);
  }
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    const z = t * len;
    const y = Math.sin(t * Math.PI) * (len * 0.16);
    box(g, mats.stoneDark, 0.2, 1.2, 0.35, 0, y + 0.6, z);
  }
  scene.add(g);
}

function addSuspension(scene, mats, from, to) {
  const g = new THREE.Group();
  const { len, quat } = basisAlong(from, to);
  g.position.copy(from);
  g.quaternion.copy(quat);
  for (const z of [2, len - 2]) {
    box(g, mats.stone, 1.4, 12, 1.4, -2.4, 6, z);
    box(g, mats.stone, 1.4, 12, 1.4, 2.4, 6, z);
    box(g, mats.stoneDark, 6.2, 0.5, 1.6, 0, 12.1, z);
  }
  const curveL = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-2.4, 12, 2),
    new THREE.Vector3(-2.4, 3.2, len * 0.5),
    new THREE.Vector3(-2.4, 12, len - 2),
  );
  const curveR = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(2.4, 12, 2),
    new THREE.Vector3(2.4, 3.2, len * 0.5),
    new THREE.Vector3(2.4, 12, len - 2),
  );
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curveL, 32, 0.1, 6, false), mats.iron));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curveR, 32, 0.1, 6, false), mats.iron));
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const z = 2 + t * (len - 4);
    const sag = Math.sin(t * Math.PI);
    const y = 4.4 - sag * 0.4;
    box(g, mats.wood, 4.4, 0.16, (len - 4) / 18 + 0.05, 0, y, z);
    const cableY = 12 - sag * 8.6;
    cyl(g, mats.iron, 0.04, 0.04, Math.max(0.4, cableY - y), -2.2, (cableY + y) / 2, z, 5, false);
    cyl(g, mats.iron, 0.04, 0.04, Math.max(0.4, cableY - y), 2.2, (cableY + y) / 2, z, 5, false);
    box(g, mats.woodDark, 0.06, 0.9, 0.06, -2.2, y + 0.5, z);
    box(g, mats.woodDark, 0.06, 0.9, 0.06, 2.2, y + 0.5, z);
  }
  scene.add(g);
}

function addAqueduct(scene, mats, from, to, anim) {
  const g = new THREE.Group();
  const { len, quat } = basisAlong(from, to);
  g.position.copy(from);
  g.quaternion.copy(quat);
  const segs = Math.max(5, Math.round(len / 9));
  for (let i = 0; i <= segs; i++) {
    const z = (i / segs) * len;
    box(g, mats.stone, 3.4, 0.7, len / segs + 0.15, 0, 0, z);
    box(g, mats.water, 2.4, 0.18, len / segs, 0, 0.4, z, 0, false);
    if (i > 0 && i < segs) {
      cyl(g, mats.stone, 0.8, 1.1, 12, 0, -6.2, z, 8);
      addMesh(g, new THREE.TorusGeometry(3.2, 0.4, 6, 12, Math.PI), mats.stoneWarm, [0, -3.2, z - len / segs / 2], [0, Math.PI / 2, 0]);
    }
    if (i % 3 === 0) box(g, mats.stoneDark, 1.6, 0.2, 1.6, 2.4, 0.2, z);
  }
  scene.add(g);
  anim.aqueduct = g;
}

function addBrokenBridge(scene, mats, from, to) {
  const g = new THREE.Group();
  const { len, quat } = basisAlong(from, to);
  g.position.copy(from);
  g.quaternion.copy(quat);
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    if (t > 0.42 && t < 0.58) continue;
    const z = t * len;
    const y = Math.sin(t * Math.PI) * 2.2;
    box(g, mats.stoneDark, 3.6, 0.4, len / 14, 0, y, z);
    if (i % 2 === 0 && (t < 0.4 || t > 0.6)) {
      box(g, mats.stone, 0.2, 0.7, 0.3, -1.7, y + 0.5, z);
    }
  }
  addMesh(g, new THREE.TorusGeometry(len * 0.22, 0.55, 6, 14, Math.PI * 0.7), mats.stoneDark, [0, -2, len * 0.28], [0, Math.PI / 2, 0.2]);
  for (let i = 0; i < 6; i++) {
    box(g, mats.wood, 3.2, 0.12, 1.1, 0, 1.3, len * 0.42 + i * 1.15);
  }
  cyl(g, mats.woodDark, 0.05, 0.05, 8, -1.5, 2.2, len * 0.5, 5, false).rotation.x = 1.2;
  box(g, mats.stoneDark, 1.2, 0.8, 1.0, 0.4, -3.5, len * 0.5);
  box(g, mats.stone, 0.9, 0.6, 0.8, -0.6, -5.2, len * 0.52);
  scene.add(g);
}

function addRingSegment(scene, mats, from, to, ruined = false) {
  const g = new THREE.Group();
  const midY = (from.y + to.y) / 2;
  const a = from.clone();
  const b = to.clone();
  const { len, quat } = basisAlong(a, b);
  g.position.copy(a);
  g.quaternion.copy(quat);
  const segs = Math.max(5, Math.round(len / 8));
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const z = t * len;
    const y = Math.sin(t * Math.PI) * 1.4 + (b.y - a.y) * t;
    const mat = ruined && i % 3 === 0 ? mats.stoneDark : mats.stone;
    box(g, mat, 4.4, 0.32, len / segs + 0.12, 0, y, z);
    if (!(ruined && i % 4 === 0)) {
      box(g, mats.stoneDark, 0.14, 0.75, len / segs * 0.8, -2.1, y + 0.5, z);
      box(g, mats.stoneDark, 0.14, 0.75, len / segs * 0.8, 2.1, y + 0.5, z);
    }
    if (i % 2 === 0) {
      cyl(g, mats.iron, 0.06, 0.07, 2.0, -1.9, y + 1.3, z, 6, false);
      sph(g, mats.lampGlow, 0.14, -1.9, y + 2.4, z, 8, false);
    }
    if (i > 0 && i < segs) {
      addMesh(g, new THREE.TorusGeometry(2.8, 0.32, 6, 12, Math.PI), mats.stoneWarm, [0, y - 2.8, z - len / segs / 2], [0, Math.PI / 2, 0]);
      cyl(g, mats.stone, 0.55, 0.8, 7, 0, y - 4.2, z, 8);
    }
    if (i === (segs / 2) | 0) box(g, mats.stone, 2.4, 0.24, 2.4, 3.2, y, z);
  }
  scene.add(g);
}

function addGatehouse(scene, mats, pos, look) {
  const g = new THREE.Group();
  g.position.copy(pos);
  g.lookAt(look);
  box(g, mats.stone, 4.4, 4.6, 3.2, 0, 2.4, 0);
  addMesh(g, new THREE.TorusGeometry(1.3, 0.22, 6, 12, Math.PI), mats.stoneDark, [0, 2.6, 1.5]);
  cyl(g, mats.copper, 1.8, 1.8, 0.3, 0, 4.9, 0, 10);
  sph(g, mats.copper, 1.5, 0, 5.3, 0, 10);
  scene.add(g);
}

export function buildBridges(scene, mats, anim) {
  const mainEdge = (hour, y = 2) => {
    const p = satWorldDummy(hour, 70, y);
    return p;
  };
  function satWorldDummy(hour, dist, y) {
    const th = (hour / 12) * Math.PI * 2;
    return new THREE.Vector3(Math.sin(th) * dist, y, -Math.cos(th) * dist);
  }

  const air = satWorld('airship');
  const mon = satWorld('monastery');
  const ww = satWorld('waterwheel');
  const ck = satWorld('clock');
  const ru = satWorld('ruins');
  const lh = satWorld('lighthouse');

  addViaduct(scene, mats, air.clone().setY(air.y + 1.2), satWorldDummy(8, 70, 2));
  addArchBridge(scene, mats, mon.clone().setY(mon.y + 1.2), satWorldDummy(10, 70, 1.4));
  addAqueduct(scene, mats, ww.clone().add(new THREE.Vector3(0, 3.2, 8)), new THREE.Vector3(0, 26.2, -24), anim);
  addSuspension(scene, mats, ck.clone().add(new THREE.Vector3(0, 1.4, 10)), satWorldDummy(2, 70, 2));
  addBrokenBridge(scene, mats, ru.clone().setY(ru.y + 1.1), satWorldDummy(4, 70, 1.2));

  const ring = [
    ['airship', air],
    ['monastery', mon],
    ['waterwheel', ww],
    ['clock', ck],
    ['ruins', ru],
    ['lighthouse', lh],
  ];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i][1].clone();
    const b = ring[(i + 1) % ring.length][1].clone();
    a.y += 1.0;
    b.y += 1.0;
    const dir = new THREE.Vector3().subVectors(b, a).normalize();
    const a2 = a.clone().add(dir.clone().multiplyScalar(SAT[ring[i][0]].r - 2));
    const b2 = b.clone().add(dir.clone().multiplyScalar(-(SAT[ring[(i + 1) % ring.length][0]].r - 2)));
    addRingSegment(scene, mats, a2, b2, ring[i][0] === 'ruins' || ring[(i + 1) % 6][0] === 'ruins');
    addGatehouse(scene, mats, a.clone().add(dir.clone().multiplyScalar(SAT[ring[i][0]].r - 4)).setY(a.y + 0.2), b);
  }
}
