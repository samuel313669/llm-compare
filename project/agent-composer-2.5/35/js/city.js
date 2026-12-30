import * as THREE from 'three';
import { GRID, BLOCK, ROAD, CELL, HALF, WORLD } from './config.js';

const BUILDING_PALETTE = [
  0x5b8fd9, 0x6bc5c8, 0xe87c7c, 0xf0b35a, 0x9b7bd4, 0x7bc96f, 0xd4a574,
];
const NEON = [0xff66aa, 0x44ffcc, 0xffcc44, 0xaa66ff];

function seeded(i, j, k = 0) {
  return ((i * 73856093) ^ (j * 19349663) ^ (k * 83492791)) >>> 0;
}

function rand01(i, j, k = 0) {
  return (seeded(i, j, k) % 10000) / 10000;
}

export function buildCity(scene) {
  const colliders = [];
  const windowMeshes = [];
  const neonMeshes = [];

  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x3d5a45,
    roughness: 0.95,
  });
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD + 80, WORLD + 80),
    groundMat,
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const asphalt = new THREE.MeshStandardMaterial({
    color: 0x2a2e34,
    roughness: 0.88,
  });
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf2f4f8 });

  for (let gx = 0; gx < GRID; gx++) {
    for (let gz = 0; gz < GRID; gz++) {
      const cx = gx * CELL + BLOCK / 2 + ROAD / 2 - HALF;
      const cz = gz * CELL + BLOCK / 2 + ROAD / 2 - HALF;
      const isPark = gx === Math.floor(GRID / 2) - 1 && gz === Math.floor(GRID / 2) - 1;

      if (isPark) {
        buildPark(scene, cx, cz, colliders);
        continue;
      }

      const lot = new THREE.Mesh(
        new THREE.BoxGeometry(BLOCK, 0.15, BLOCK),
        asphalt,
      );
      lot.position.set(cx, 0.08, cz);
      lot.receiveShadow = true;
      scene.add(lot);

      const h = 8 + rand01(gx, gz) * 28;
      const w = BLOCK * (0.55 + rand01(gx, gz, 1) * 0.35);
      const d = BLOCK * (0.55 + rand01(gx, gz, 2) * 0.35);
      const color = BUILDING_PALETTE[seeded(gx, gz) % BUILDING_PALETTE.length];
      const isShop = rand01(gx, gz, 3) > 0.65;

      const building = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({
          color,
          roughness: 0.65,
          metalness: 0.1,
        }),
      );
      body.castShadow = true;
      body.receiveShadow = true;
      body.position.y = h / 2;
      building.add(body);

      addWindows(building, w, h, d, windowMeshes, gx, gz);
      if (isShop || rand01(gx, gz, 4) > 0.5) {
        addNeonSign(building, w, h, d, neonMeshes, gx, gz);
      }

      building.position.set(cx, 0, cz);
      scene.add(building);

      colliders.push({
        minX: cx - w / 2 - 0.3,
        maxX: cx + w / 2 + 0.3,
        minZ: cz - d / 2 - 0.3,
        maxZ: cz + d / 2 + 0.3,
      });
    }
  }

  buildRoadNetwork(scene, asphalt, lineMat);
  scatterStreetProps(scene, colliders);

  return {
    colliders,
    windowMeshes,
    neonMeshes,
    bounds: { min: -HALF, max: HALF, world: WORLD },
  };
}

function addWindows(group, w, h, d, list, gx, gz) {
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c8,
    emissive: 0xffcc66,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  const rows = Math.floor(h / 3.5);
  const cols = Math.floor(w / 2.8);
  for (let r = 1; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (rand01(gx, gz, r * 10 + c) < 0.25) continue;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.6), winMat);
      win.position.set(
        -w / 2 + 1.4 + c * 2.6,
        -h / 2 + 2 + r * 3.2,
        d / 2 + 0.02,
      );
      group.add(win);
      list.push(win);
    }
  }
}

function addNeonSign(group, w, h, d, list, gx, gz) {
  const col = NEON[seeded(gx, gz, 7) % NEON.length];
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.5, 1.2, 0.2),
    new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 0.9,
    }),
  );
  sign.position.set(0, h / 2 - 1.5, d / 2 + 0.25);
  group.add(sign);
  list.push(sign);
}

function buildPark(scene, cx, cz, colliders) {
  const grass = new THREE.Mesh(
    new THREE.BoxGeometry(BLOCK, 0.12, BLOCK),
    new THREE.MeshStandardMaterial({ color: 0x4caf6a, roughness: 0.9 }),
  );
  grass.position.set(cx, 0.06, cz);
  grass.receiveShadow = true;
  scene.add(grass);

  const fountain = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(3.5, 4, 1.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x8aa0b0, roughness: 0.5 }),
  );
  base.position.y = 0.6;
  base.castShadow = true;
  fountain.add(base);
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(2.8, 2.8, 0.4, 16),
    new THREE.MeshStandardMaterial({
      color: 0x66cfff,
      transparent: true,
      opacity: 0.75,
      metalness: 0.6,
      roughness: 0.15,
    }),
  );
  water.position.y = 1.2;
  fountain.add(water);
  fountain.position.set(cx, 0, cz);
  scene.add(fountain);

  colliders.push({
    minX: cx - 3.8,
    maxX: cx + 3.8,
    minZ: cz - 3.8,
    maxZ: cz + 3.8,
  });

  for (let t = 0; t < 8; t++) {
    const tree = makeTree();
    const ang = (t / 8) * Math.PI * 2;
    tree.position.set(cx + Math.cos(ang) * 10, 0, cz + Math.sin(ang) * 10);
    scene.add(tree);
  }
}

function makeTree() {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.5, 2.2, 6),
    new THREE.MeshStandardMaterial({ color: 0x6d4c33 }),
  );
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  g.add(trunk);
  const foliage = new THREE.Mesh(
    new THREE.ConeGeometry(1.8, 3.5, 7),
    new THREE.MeshStandardMaterial({ color: 0x3d9b5a, flatShading: true }),
  );
  foliage.position.y = 3.2;
  foliage.castShadow = true;
  g.add(foliage);
  return g;
}

function buildRoadNetwork(scene, asphalt, lineMat) {
  for (let i = 0; i <= GRID; i++) {
    const offset = i * CELL - HALF;
    const hRoad = new THREE.Mesh(
      new THREE.BoxGeometry(WORLD, 0.14, ROAD),
      asphalt,
    );
    hRoad.position.set(0, 0.1, offset - ROAD / 2);
    hRoad.receiveShadow = true;
    scene.add(hRoad);

    const vRoad = new THREE.Mesh(
      new THREE.BoxGeometry(ROAD, 0.14, WORLD),
      asphalt,
    );
    vRoad.position.set(offset - ROAD / 2, 0.1, 0);
    vRoad.receiveShadow = true;
    scene.add(vRoad);
  }

  const dashGeo = new THREE.BoxGeometry(1.8, 0.02, 0.25);
  for (let gx = 0; gx < GRID; gx++) {
    for (let gz = 0; gz < GRID; gz++) {
      const cx = gx * CELL + BLOCK + ROAD / 2 - HALF;
      const cz = gz * CELL + BLOCK + ROAD / 2 - HALF;
      for (let d = -BLOCK / 2; d < BLOCK / 2; d += 4) {
        const dash = new THREE.Mesh(dashGeo, lineMat);
        dash.position.set(cx + d, 0.16, cz);
        scene.add(dash);
        const dash2 = dash.clone();
        dash2.position.set(cx, 0.16, cz + d);
        scene.add(dash2);
      }
      addCrosswalk(scene, lineMat, cx - ROAD / 2, cz - ROAD / 2);
    }
  }
}

function addCrosswalk(scene, mat, x, z) {
  for (let i = 0; i < 5; i++) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.02, ROAD * 0.7),
      mat,
    );
    stripe.position.set(x, 0.17, z - ROAD * 0.35 + i * (ROAD * 0.7) / 4);
    scene.add(stripe);
  }
}

function scatterStreetProps(scene, colliders) {
  for (let i = 0; i < GRID * 4; i++) {
    const lamp = makeLamp();
    const gx = (i % GRID) * CELL + rand01(i, 0) * BLOCK - HALF + ROAD;
    const gz = Math.floor(i / GRID) * CELL + rand01(i, 1) * BLOCK - HALF;
    lamp.position.set(gx, 0, gz);
    scene.add(lamp);
  }
}

function makeLamp() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.16, 5.5, 6),
    new THREE.MeshStandardMaterial({ color: 0x555d68 }),
  );
  pole.position.y = 2.75;
  pole.castShadow = true;
  g.add(pole);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.35, 8, 8),
    new THREE.MeshStandardMaterial({
      color: 0xfff4d0,
      emissive: 0xffe4a8,
      emissiveIntensity: 0.6,
    }),
  );
  bulb.position.y = 5.6;
  g.add(bulb);
  return g;
}

export function spawnCones(scene, count = 18) {
  const cones = [];
  const mat = new THREE.MeshStandardMaterial({
    color: 0xff7a1a,
    roughness: 0.6,
  });
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.2, 6), mat);
    mesh.castShadow = true;
    const angle = rand01(i, 5) * Math.PI * 2;
    const rad = HALF * 0.35 + rand01(i, 6) * HALF * 0.45;
    mesh.position.set(Math.cos(angle) * rad, 0.6, Math.sin(angle) * rad);
    mesh.userData.vel = new THREE.Vector3();
    mesh.userData.angVel = new THREE.Vector3(
      rand01(i, 8) - 0.5,
      rand01(i, 9) - 0.5,
      rand01(i, 10) - 0.5,
    );
    scene.add(mesh);
    cones.push(mesh);
  }
  return cones;
}

export function spawnCoins(scene, count = 24) {
  const coins = [];
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffd54a,
    emissive: 0xffaa00,
    emissiveIntensity: 0.45,
    metalness: 0.85,
    roughness: 0.25,
  });
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 0.12, 12),
      mat,
    );
    mesh.rotation.x = Math.PI / 2;
    const gx = Math.floor(rand01(i, 11) * GRID);
    const gz = Math.floor(rand01(i, 12) * GRID);
    const cx = gx * CELL + rand01(i, 13) * CELL - HALF;
    const cz = gz * CELL + rand01(i, 14) * CELL - HALF;
    mesh.position.set(cx, 1.2 + Math.sin(i) * 0.3, cz);
    mesh.userData.phase = rand01(i, 15) * Math.PI * 2;
    mesh.userData.collected = false;
    scene.add(mesh);
    coins.push(mesh);
  }
  return coins;
}