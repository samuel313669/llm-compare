import * as THREE from 'three';
import { addMesh, box, cyl, sph, cone, fbm, rand, randRange, clockPos } from './kit.js';

export const MAIN = {
  topR: 74,
  wallY: 0,
  rockBottom: -54,
  lowerY: 7.2,
  templeY: 24.5,
};

function islandRockGeometry(topR, topY, botY, segs, rings, jagged = 1) {
  const pos = [];
  const col = [];
  const uv = [];
  const idx = [];
  const cMoss = new THREE.Color(0x5d7a42);
  const cRock = new THREE.Color(0x9a8168);
  const cDeep = new THREE.Color(0x7a6858);
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    const y = THREE.MathUtils.lerp(topY, botY, t);
    const taper = Math.pow(1 - t, 0.78);
    const baseR = THREE.MathUtils.lerp(4.2, topR, taper);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const n = fbm(Math.cos(a) * 2.4 + 3.1, Math.sin(a) * 2.4 + t * 5.2);
      const n2 = fbm(a * 1.7, t * 8.0 + 2.2, 4);
      const r = baseR * (0.9 + n * 0.16 * jagged) + (n2 - 0.5) * 2.4 * jagged * (0.4 + t);
      const yy = y + (n2 - 0.5) * 1.6 * jagged * t;
      pos.push(Math.cos(a) * r, yy, Math.sin(a) * r);
      uv.push(i / segs, t);
      const mossAmt = THREE.MathUtils.clamp(1 - t * 1.55, 0, 1) * (0.45 + n * 0.55);
      const c = cDeep.clone().lerp(cRock, 0.45 + t * 0.2).lerp(cMoss, mossAmt);
      if (n2 > 0.62) c.offsetHSL(0, 0, -0.06);
      col.push(c.r, c.g, c.b);
    }
  }
  const stride = segs + 1;
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < segs; i++) {
      const a = j * stride + i;
      const b = a + stride;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function addCrystalCluster(parent, mats, x, y, z, scale, count) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  for (let i = 0; i < count; i++) {
    const h = randRange(1.6, 4.8) * (i === 0 ? 1.5 : 1);
    const r = randRange(0.28, 0.85);
    const m = addMesh(g, new THREE.ConeGeometry(r, h, 6), mats.crystal, [
      randRange(-1.4, 1.4), -h * 0.35, randRange(-1.4, 1.4),
    ], [randRange(-0.35, 0.35), rand() * 6, randRange(-0.35, 0.35)]);
    m.castShadow = false;
  }
  const core = sph(g, mats.crystalCore, 0.7, 0, -0.4, 0, 10, false);
  core.castShadow = false;
  parent.add(g);
  return g;
}

function addChain(parent, mats, x, z, length) {
  const g = new THREE.Group();
  const links = Math.floor(length / 1.45);
  for (let i = 0; i < links; i++) {
    const link = addMesh(g, new THREE.TorusGeometry(1.05, 0.32, 8, 14), mats.chain, [0, -i * 1.45, 0], [
      i % 2 === 0 ? Math.PI / 2 : 0, 0, i % 2 === 0 ? 0 : Math.PI / 2,
    ]);
    link.castShadow = true;
  }
  g.position.set(x, -8, z);
  parent.add(g);
  return g;
}

function addGuardian(parent, mats) {
  const g = new THREE.Group();
  g.position.set(0, -18, 58);
  const niche = addMesh(g, new THREE.CylinderGeometry(9.5, 10.5, 22, 18, 1, true, Math.PI * 0.15, Math.PI * 0.7), mats.rockPlain, [0, 8, -2], [0, Math.PI, 0]);
  niche.material = mats.rockPlain;
  box(g, mats.stoneDark, 16, 1.2, 4, 0, -2.4, 1.2);
  const body = cyl(g, mats.statueOld, 2.6, 3.2, 10.5, 0, 4.6, 1.6, 10);
  sph(g, mats.statueOld, 2.05, 0, 11.4, 1.6, 12);
  box(g, mats.statueOld, 1.5, 7.2, 1.5, -3.6, 5.6, 2.0, 0.15);
  box(g, mats.statueOld, 1.5, 7.2, 1.5, 3.6, 5.6, 2.0, -0.15);
  cyl(g, mats.statueOld, 0.34, 0.42, 16, 0, 6.2, 3.6, 8);
  box(g, mats.statueOld, 2.2, 1.1, 1.4, 0, 8.6, 2.4);
  sph(g, mats.moss, 0.7, -1.4, 2.2, 2.4, 8, false);
  sph(g, mats.moss, 0.5, 1.6, 7.4, 2.2, 8, false);
  parent.add(g);
  return g;
}

function addAncientArch(parent, mats) {
  const g = new THREE.Group();
  g.position.set(-38, -16, 28);
  g.rotation.y = 0.7;
  const arch = addMesh(g, new THREE.TorusGeometry(5.2, 1.15, 8, 18, Math.PI), mats.stoneDark, [0, 4.2, 0], [0, 0, 0]);
  box(g, mats.stoneDark, 2.2, 8.4, 2.2, -5.2, 0, 0);
  box(g, mats.stoneDark, 2.2, 8.4, 2.2, 5.2, 0, 0);
  for (let i = 0; i < 4; i++) {
    cyl(g, mats.stoneDark, 0.45, 0.5, 5.5, -3 + i * 2, 1.2, -4.5, 8);
  }
  box(g, mats.stoneDark, 9, 0.5, 3.2, 0, 4.1, -4.5);
  parent.add(g);
}

function addCliffStairs(parent, mats) {
  const g = new THREE.Group();
  for (let i = 0; i < 18; i++) {
    const t = i / 17;
    const a = 0.9 + t * 1.4;
    const r = 62 - t * 10;
    const y = -2 - t * 22;
    box(g, mats.stoneDark, 3.4, 0.35, 1.5, Math.cos(a) * r, y, Math.sin(a) * r, a);
  }
  for (let i = 0; i < 8; i++) {
    box(g, mats.wood, 1.1, 0.18, 4.6, 48, -18, 18 - i * 1.3, 0.2);
  }
  box(g, mats.wood, 5.2, 0.22, 5.2, 50, -18.1, 8);
  for (let i = 0; i < 6; i++) {
    cyl(g, mats.woodDark, 0.12, 0.12, 1.4, 47.6, -17.3, 6 + i * 0.9, 6);
  }
  parent.add(g);
}

function addVines(parent, mats, anim) {
  const vines = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + 0.2;
    const r = 70 + randRange(-2, 3);
    const h = randRange(6, 16);
    const v = cyl(parent, mats.vine, 0.08, 0.18, h, Math.cos(a) * r, -h * 0.45, Math.sin(a) * r, 5, false);
    v.rotation.z = randRange(-0.15, 0.15);
    vines.push({ mesh: v, phase: rand() * 6, base: v.rotation.z });
  }
  anim.vines = vines;
}

export function buildMainIsland(scene, mats, anim) {
  const root = new THREE.Group();
  root.name = 'mainIsland';

  const rock = new THREE.Mesh(islandRockGeometry(MAIN.topR, 1.2, MAIN.rockBottom, 80, 32, 1), mats.rock);
  rock.castShadow = true;
  rock.receiveShadow = true;
  root.add(rock);

  const cap = cyl(root, mats.dirt, MAIN.topR - 1.5, MAIN.topR - 0.4, 1.6, 0, 0.4, 0, 48);
  cap.receiveShadow = true;

  addCrystalCluster(root, mats, 0, MAIN.rockBottom + 2.2, 0, 3.6, 18);
  addCrystalCluster(root, mats, 18, -28, 22, 1.1, 6);
  addCrystalCluster(root, mats, -22, -32, -10, 0.9, 5);
  addCrystalCluster(root, mats, 8, -36, -26, 1.0, 6);
  anim.crystals = [];
  root.traverse((o) => {
    if (o.isMesh && o.material === mats.crystalCore) anim.crystals.push(o);
  });

  addChain(root, mats, 16, 20, 38);
  addChain(root, mats, -18, 14, 34);
  for (let i = 0; i < 10; i++) {
    const a = 0.6 + i * 0.18;
    cyl(root, mats.woodDark, 0.18, 0.28, randRange(6, 11), 16 + Math.cos(a) * 3, -10 - i * 0.4, 20 + Math.sin(a) * 3, 6);
  }

  addGuardian(root, mats);
  addAncientArch(root, mats);
  addCliffStairs(root, mats);
  addVines(root, mats, anim);

  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const r = 58 + (i % 3) * 4;
    sph(root, mats.moss, randRange(1.4, 2.6), Math.cos(a) * r, -1.2 - (i % 4), Math.sin(a) * r, 8, false);
  }

  scene.add(root);
  return root;
}

export function buildSatelliteRock(parent, mats, radius, height, yTop) {
  const rock = new THREE.Mesh(islandRockGeometry(radius, yTop + 0.6, yTop - height, 36, 16, 0.85), mats.rock);
  rock.castShadow = true;
  rock.receiveShadow = true;
  parent.add(rock);
  cyl(parent, mats.grass, radius - 1.2, radius - 0.4, 0.7, 0, yTop + 0.15, 0, 28);
  addCrystalCluster(parent, mats, 0, yTop - height + 0.6, 0, 0.7, 5);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    cyl(parent, mats.vine, 0.06, 0.12, randRange(3, 7), Math.cos(a) * (radius - 1), yTop - 2.4, Math.sin(a) * (radius - 1), 5, false);
  }
  return rock;
}

export function buildDebris(scene, mats, anim) {
  anim.debris = [];
  const spots = [
    [110, -8, 40, 7],
    [-120, -12, -30, 6],
    [40, -20, -150, 5.5],
    [-70, -16, 150, 6.5],
    [170, -22, -80, 5],
    [-180, -10, 70, 4.5],
  ];
  spots.forEach((s, i) => {
    const g = new THREE.Group();
    g.position.set(s[0], s[1], s[2]);
    const rock = new THREE.Mesh(islandRockGeometry(s[3], 0.4, -s[3] * 1.3, 18, 10, 1.1), mats.rock);
    rock.castShadow = true;
    g.add(rock);
    if (i % 2 === 0) {
      cyl(g, mats.woodDark, 0.18, 0.28, 3.2, 0, 1.8, 0, 6);
      cone(g, mats.foliage, 1.6, 3.4, 0, 4.2, 0, 8);
    } else {
      cyl(g, mats.stone, 1.4, 1.6, 0.4, 0, 0.5, 0, 8);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2;
        cyl(g, mats.stone, 0.16, 0.18, 2.2, Math.cos(a) * 1.1, 1.6, Math.sin(a) * 1.1, 6);
      }
      cone(g, mats.copper, 1.8, 1.1, 0, 3.1, 0, 8);
    }
    scene.add(g);
    anim.debris.push({ obj: g, phase: i * 0.9, baseY: s[1], spin: 0.04 + i * 0.01 });
  });

  anim.floaters = [];
  for (let i = 0; i < 22; i++) {
    const a = rand() * Math.PI * 2;
    const r = randRange(50, 130);
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(randRange(0.8, 2.6), 0), mats.rockPlain);
    mesh.position.set(Math.cos(a) * r, randRange(-40, -8), Math.sin(a) * r);
    mesh.castShadow = true;
    scene.add(mesh);
    anim.floaters.push({ obj: mesh, phase: rand() * 8, baseY: mesh.position.y, spin: randRange(0.05, 0.18) });
  }
}

export { islandRockGeometry };
