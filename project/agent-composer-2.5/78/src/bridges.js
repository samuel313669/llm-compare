import * as THREE from 'three';
import { SAT, RING_ORDER } from './config.js';
import { addMesh, box, cyl } from './utils.js';

function archBridge(parent, mats, from, to, arches = 5, style = 'stone') {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len = Math.hypot(dx, dz);
  const midX = (from.x + to.x) / 2;
  const midZ = (from.z + to.z) / 2;
  const rotY = Math.atan2(dx, dz);
  const g = new THREE.Group();
  g.position.set(midX, (from.y + to.y) / 2 + 6, midZ);
  g.rotation.y = rotY;
  const seg = len / arches;
  for (let i = 0; i < arches; i++) {
    const x = -len / 2 + seg * (i + 0.5);
    addMesh(g, new THREE.TorusGeometry(seg * 0.4, 0.45, 6, 12, Math.PI), mats.stone, x, -0.5, 0, Math.PI / 2);
    addMesh(g, box(seg * 0.9, 0.8, 4), mats.stoneDark, x, 1.5, 0);
    addMesh(g, box(seg * 0.9, 1.2, 0.2), mats.stone, x, 2.8, 1.8);
    addMesh(g, box(seg * 0.9, 1.2, 0.2), mats.stone, x, 2.8, -1.8);
  }
  if (style === 'broken') {
    const broken = addMesh(g, box(len * 0.2, 0.6, 4), mats.wood, len * 0.15, 1.8, 0);
    broken.rotation.z = 0.15;
  }
  if (style === 'cable') {
    for (const sx of [-1, 1]) {
      addMesh(g, cyl(0.08, 0.08, len * 1.05, 4), mats.wood, sx * 2, 6, 0, 0, 0, Math.PI / 2);
    }
  }
  if (style === 'aqueduct') {
    addMesh(g, box(len, 1.2, 2.5), mats.water, 0, 3.5, 0);
  }
  parent.add(g);
}

function ringSegment(parent, mats, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  const steps = Math.max(3, Math.floor(len / 18));
  const rotY = Math.atan2(dx, dz);
  const g = new THREE.Group();
  g.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + 8, (a.z + b.z) / 2);
  g.rotation.y = rotY;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps - 0.5;
    addMesh(
      g,
      new THREE.TorusGeometry(len / steps * 0.38, 0.35, 6, 10, Math.PI),
      mats.stone,
      t * len,
      0,
      0,
      Math.PI / 2,
    );
    addMesh(g, box(len / steps, 0.6, 3), mats.stoneDark, t * len, 1.8, 0);
    if (i % 2 === 0) {
      addMesh(g, cyl(0.12, 0.12, 5, 6), mats.stone, t * len, 3.5, 1.5);
    }
  }
  parent.add(g);
  addMesh(parent, domePavilion(mats), (a.x + b.x) / 2, Math.max(a.y, b.y) + 10, (a.z + b.z) / 2);
}

function domePavilion(mats) {
  const g = new THREE.Group();
  addMesh(g, box(4, 5, 1), mats.stone, 0, 2.5, 0);
  addMesh(g, new THREE.SphereGeometry(2.5, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), mats.copper, 0, 5.5, 0);
  return g;
}

export function createBridges(scene, mats) {
  const root = new THREE.Group();
  const wallY = 6;
  const mainEdge = { x: 0, y: wallY, z: 22 };

  archBridge(root, mats, mainEdge, { x: SAT.airship.x, y: SAT.airship.h + 2, z: SAT.airship.z }, 6, 'stone');
  archBridge(root, mats, { x: -20, y: wallY, z: -5 }, { x: SAT.abbey.x, y: SAT.abbey.h + 2, z: SAT.abbey.z }, 1, 'stone');
  archBridge(root, mats, { x: 0, y: 14, z: -22 }, { x: SAT.waterwheel.x, y: SAT.waterwheel.h + 4, z: SAT.waterwheel.z }, 4, 'aqueduct');
  archBridge(root, mats, { x: 18, y: wallY, z: -8 }, { x: SAT.bell.x, y: SAT.bell.h + 2, z: SAT.bell.z }, 1, 'cable');
  archBridge(root, mats, { x: 24, y: wallY, z: 5 }, { x: SAT.ruins.x, y: SAT.ruins.h + 2, z: SAT.ruins.z }, 3, 'broken');

  for (let i = 0; i < RING_ORDER.length; i++) {
    const idA = RING_ORDER[i];
    const idB = RING_ORDER[(i + 1) % RING_ORDER.length];
    const a = SAT[idA];
    const b = SAT[idB];
    ringSegment(root, mats, a, b);
  }

  for (let i = 0; i < 5; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 130 + Math.random() * 40;
    const rock = addMesh(
      root,
      cyl(1.5 + Math.random(), 1, 3, 6),
      mats.rock,
      Math.cos(a) * r,
      -5 + Math.random() * 8,
      Math.sin(a) * r,
    );
    rock.userData.float = { phase: Math.random() * 10, base: rock.position.y };
    addMesh(root, cyl(0, 0.8, 2, 6), mats.leaf, rock.position.x, rock.position.y + 2, rock.position.z);
  }

  scene.add(root);

  return {
    root,
    update(t) {
      root.children.forEach((c) => {
        if (c.userData?.float) {
          c.position.y = c.userData.float.base + Math.sin(t * 0.5 + c.userData.float.phase) * 0.8;
          c.rotation.y = t * 0.1;
        }
      });
    },
  };
}