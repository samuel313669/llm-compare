import * as THREE from 'three';
import { SAT } from './config.js';
import { addMesh, box, cyl, dome } from './utils.js';

function islandBase(g, mats, w, h, d, y) {
  addMesh(g, cyl(w, w * 0.7, h, 10), mats.rock, 0, y - h / 2, 0);
  addMesh(g, cyl(w * 0.85, w * 0.85, 2, 16), mats.stone, 0, y, 0);
}

export function createSatellites(scene, mats) {
  const group = new THREE.Group();
  const anims = [];

  function airship() {
    const g = new THREE.Group();
    const s = SAT.airship;
    g.position.set(s.x, s.y, s.z);
    islandBase(g, mats, 14, 10, 14, 2);
    addMesh(g, box(20, 1, 28), mats.wood, 0, 3, 0);
    addMesh(g, cyl(0, 3, 8, 8), mats.wood, -8, 6, 0);
    addMesh(g, box(4, 4, 4), mats.stoneDark, 8, 5, -6);
    const ship = addMesh(g, new THREE.CapsuleGeometry(2, 12, 4, 8), mats.stone, 0, 8, 6);
    ship.rotation.x = Math.PI / 2;
    ship.userData.airship = true;
    addMesh(g, cyl(0.15, 0.15, 10, 6), mats.wood, 0, 12, 6);
    group.add(g);
    anims.push({
      update(t) {
        ship.rotation.z = Math.sin(t * 0.8) * 0.06;
        ship.position.y = 8 + Math.sin(t * 1.2) * 0.3;
      },
    });
    return g;
  }

  function abbey() {
    const g = new THREE.Group();
    const s = SAT.abbey;
    g.position.set(s.x, s.y, s.z);
    islandBase(g, mats, 12, 8, 12, 1);
    addMesh(g, box(18, 6, 14), mats.stone, 0, 5, 0);
    addMesh(g, dome(6, 14), mats.copper, 0, 9, 0);
    for (let row = 0; row < 4; row++) {
      addMesh(g, box(10, 0.4, 3), mats.stoneDark, 0, 4 + row * 1.2, 6 - row * 2);
    }
    const vine = addMesh(g, box(8, 3, 0.2), mats.leaf, 0, 5, 7);
    vine.userData.vine = true;
    group.add(g);
    anims.push({
      update(t) {
        vine.rotation.z = Math.sin(t) * 0.05;
      },
    });
    return g;
  }

  function waterwheel() {
    const g = new THREE.Group();
    const s = SAT.waterwheel;
    g.position.set(s.x, s.y, s.z);
    islandBase(g, mats, 16, 12, 16, 3);
    const wheel = addMesh(g, cyl(0.4, 0.4, 10, 6), mats.wood, 0, 8, 0, 0, 0, Math.PI / 2);
    wheel.userData.wheel = true;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addMesh(g, box(0.6, 3, 0.3), mats.wood, Math.cos(a) * 5, 8 + Math.sin(a) * 5, 0);
    }
    addMesh(g, box(30, 2, 3), mats.stoneDark, 0, 10, 12);
    group.add(g);
    anims.push({
      update(t) {
        wheel.rotation.x = t * 0.35;
      },
    });
    return g;
  }

  function bell() {
    const g = new THREE.Group();
    const s = SAT.bell;
    g.position.set(s.x, s.y, s.z);
    islandBase(g, mats, 11, 9, 11, 2);
    addMesh(g, cyl(2.5, 3, 22, 10), mats.stone, 0, 12, 0);
    addMesh(g, cyl(0, 4, 5, 8), mats.copper, 0, 24, 0);
    const hammer = addMesh(g, box(0.5, 3, 0.5), mats.wood, 1.5, 18, 0);
    hammer.userData.hammer = true;
    group.add(g);
    anims.push({
      update(t) {
        const beat = Math.floor(t / 12) % 4 === 0 && (t % 12) < 0.5;
        hammer.rotation.z = beat ? -0.4 : Math.sin(t * 2) * 0.05;
      },
    });
    return g;
  }

  function ruins() {
    const g = new THREE.Group();
    const s = SAT.ruins;
    g.position.set(s.x, s.y, s.z);
    islandBase(g, mats, 13, 7, 13, 0);
    addMesh(g, box(12, 8, 8), mats.stoneDark, 0, 5, 0);
    addMesh(g, box(12, 6, 2), mats.stone, 0, 9, -2);
    addMesh(g, box(8, 0.4, 3), mats.wood, 0, 4, 8);
    group.add(g);
    return g;
  }

  function lighthouse() {
    const g = new THREE.Group();
    const s = SAT.lighthouse;
    g.position.set(s.x, s.y, s.z);
    islandBase(g, mats, 8, 6, 8, -2);
    addMesh(g, cyl(2, 3, 16, 10), mats.stone, 0, 8, 0);
    addMesh(g, cyl(0, 2.5, 4, 8), mats.stoneDark, 0, 18, 0);
    const lamp = addMesh(g, new THREE.SphereGeometry(1.2, 12, 12), mats.glassWarm, 0, 19, 0);
    lamp.userData.lamp = true;
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(25, 80, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfff8d0,
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beam.position.y = 18;
    beam.rotation.x = -Math.PI / 2 + 0.2;
    beam.userData.beam = true;
    g.add(beam);
    group.add(g);
    anims.push({
      update(t) {
        beam.rotation.y = t * 0.25;
      },
    });
    return g;
  }

  airship();
  abbey();
  waterwheel();
  bell();
  ruins();
  lighthouse();

  scene.add(group);

  return {
    group,
    update(t, wind) {
      anims.forEach((a) => a.update(t, wind));
    },
  };
}