import * as THREE from 'three';
import { CFG } from './config.js';
import { MAT } from './materials.js';
import { sph, box, hash } from './utils.js';

function makeGull() {
  const g = new THREE.Group();
  const body = sph(g, MAT.gull, 0.13, 0, 0, 0, 8);
  body.scale.set(1.4, 0.8, 0.9);
  const head = sph(g, MAT.gull, 0.08, 0.16, 0.05, 0, 8);
  box(g, MAT.orange, 0.08, 0.025, 0.025, 0.24, 0.04, 0);
  const wingL = box(g, MAT.gullWing, 0.1, 0.02, 0.38, 0, 0.02, 0.22);
  const wingR = box(g, MAT.gullWing, 0.1, 0.02, 0.38, 0, 0.02, -0.22);
  g.userData.wings = [wingL, wingR];
  g.userData.noOutline = true;
  return g;
}

function makeCat() {
  const g = new THREE.Group();
  const body = sph(g, MAT.cat, 0.16, 0, 0.12, 0, 10);
  body.scale.set(1.3, 0.8, 0.8);
  sph(g, MAT.cat, 0.11, 0.18, 0.18, 0, 10);
  const earL = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.08, 6), MAT.catDark);
  earL.position.set(0.2, 0.28, 0.05);
  g.add(earL);
  const earR = earL.clone();
  earR.position.z = -0.05;
  g.add(earR);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.28, 6), MAT.catDark);
  tail.position.set(-0.22, 0.16, 0);
  tail.rotation.z = 0.9;
  g.add(tail);
  g.userData.tail = tail;
  g.userData.head = g.children[1];
  return g;
}

function makeFish(color) {
  const g = new THREE.Group();
  const body = sph(g, new THREE.MeshToonMaterial({ color }), 0.07, 0, 0, 0, 8);
  body.scale.set(1.6, 0.7, 0.6);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.1, 6), new THREE.MeshToonMaterial({ color }));
  tail.rotation.z = Math.PI / 2;
  tail.position.x = -0.12;
  g.add(tail);
  return g;
}

export function createLife(scene) {
  const root = new THREE.Group();
  const gulls = [];
  const perch = [
    new THREE.Vector3(CFG.armInnerX - 0.55, CFG.quayTop + 0.52, 2.05),
    new THREE.Vector3(2.8, CFG.quayTop + 0.52, CFG.frontInnerZ + 0.55),
    new THREE.Vector3(2.6, 0.85, CFG.frontInnerZ - 0.85),
    new THREE.Vector3(1.4, CFG.waterY + 0.12, 1.2),
  ];

  for (let i = 0; i < 7; i++) {
    const gull = makeGull();
    gull.userData.i = i;
    gull.userData.mode = 'fly';
    gull.userData.perch = i % perch.length;
    root.add(gull);
    gulls.push(gull);
  }

  const cat = makeCat();
  cat.position.set(8.5, CFG.quayTop + 0.02, 7.55);
  root.add(cat);

  const fish = [];
  for (let i = 0; i < 12; i++) {
    const f = makeFish(i % 2 ? 0xf0c070 : 0x70b0c8);
    f.userData.i = i;
    root.add(f);
    fish.push(f);
  }

  scene.add(root);

  let lookTimer = 0;
  let scatter = 0;
  let lastDist = 20;

  return {
    root,
    gulls,
    cat,
    fish,
    notifyZoom(dist) {
      if (dist < lastDist - 0.35 && dist < 11) {
        gulls.forEach((g) => {
          if (g.userData.mode !== 'fly') {
            g.userData.mode = 'fly';
            g.userData.flee = 1.6;
          }
        });
        lookTimer = 1.8;
        scatter = 2.4;
      }
      lastDist = dist;
    },
    update(t, rain, wind) {
      gulls.forEach((g, i) => {
        const flap = Math.sin(t * 10 + i) * 0.6;
        g.userData.wings[0].rotation.x = flap;
        g.userData.wings[1].rotation.x = -flap;
        if (g.userData.flee > 0) g.userData.flee -= 0.016;

        const landWindow = (t + i * 1.7) % 14;
        if (i === 0 && t > 10.5 && t < 15.5) {
          g.userData.mode = 'land';
          g.userData.perch = 0;
        } else if (g.userData.mode === 'fly' && landWindow > 10 && landWindow < 12.5 && !(g.userData.flee > 0)) {
          g.userData.mode = 'land';
        }
        if (!(i === 0 && t > 10.5 && t < 15.5) && g.userData.mode === 'land' && (landWindow >= 12.5 || g.userData.flee > 0)) {
          g.userData.mode = 'fly';
        }

        if (g.userData.mode === 'land') {
          const p = perch[g.userData.perch];
          g.position.lerp(p, 0.35);
          if (g.position.distanceTo(p) < 0.08) g.position.copy(p);
          g.rotation.y = 0.4;
          g.userData.wings[0].rotation.x = 1.1;
          g.userData.wings[1].rotation.x = -1.1;
        } else {
          const a = t * (0.35 + i * 0.03) + i;
          const r = 4.5 + (i % 3) * 1.1;
          g.position.set(Math.cos(a) * r - 1, 3.2 + Math.sin(t * 0.8 + i) * 0.4 + (i % 2) * 0.5, Math.sin(a * 0.9) * r * 0.7 + 1);
          g.rotation.y = -a + Math.PI / 2;
        }
      });

      const rainDense = rain > 0.55;
      const hide = new THREE.Vector3(8.5, CFG.quayTop + 0.02, 7.55);
      if (t > 19.5 && t < 24.5) {
        cat.position.copy(hide);
        cat.rotation.y = 0.9;
      } else if (rainDense) {
        cat.position.lerp(hide, 0.06);
        cat.rotation.y = 0.4;
      } else {
        const trip = Math.floor(t / 9);
        const u = (t % 9) / 9;
        const path = [
          hide,
          new THREE.Vector3(6.2, CFG.quayTop + 0.02, 8.4),
          new THREE.Vector3(2.0 + hash(trip) * 2, CFG.quayTop + 0.02, 9.2),
          new THREE.Vector3(-2.4, CFG.quayTop + 0.02, 8.0),
          new THREE.Vector3(-4.5, CFG.quayTop + 0.02, 6.4),
          hide,
        ];
        const idx = Math.min(path.length - 2, Math.floor(u * (path.length - 1)));
        const local = u * (path.length - 1) - idx;
        cat.position.lerpVectors(path[idx], path[idx + 1], local);
        const dir = path[idx + 1].clone().sub(path[idx]);
        cat.rotation.y = Math.atan2(dir.x, dir.z);
      }
      cat.userData.tail.rotation.y = Math.sin(t * 3) * 0.4;
      if (lookTimer > 0) {
        lookTimer -= 0.016;
        cat.userData.head.rotation.y = 0.6;
      } else {
        cat.userData.head.rotation.y = 0;
      }

      if (scatter > 0) scatter -= 0.016;
      fish.forEach((f, i) => {
        const a = t * (0.6 + (i % 4) * 0.08) + i;
        const spread = scatter > 0 ? 1.8 : 1;
        f.position.set(
          Math.cos(a) * 2.2 * spread + 1.5,
          CFG.seabedY + 0.7 + Math.sin(t + i) * 0.15,
          Math.sin(a * 1.1) * 2.0 * spread - 0.5
        );
        f.rotation.y = -a;
      });
    },
  };
}
