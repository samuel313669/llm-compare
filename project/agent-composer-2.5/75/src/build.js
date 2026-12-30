import * as THREE from 'three';
import {
  BASE, HALF, H_STUDIO, H_TERRACE, POND, M, box, cyl, sph, cone, mesh, add,
  outlineObject, rand, tex, toon,
} from './lib.js';
import {
  stoneLantern, komainu, jizo, mapleTree, ginkgoTree, bambooCluster, cedar,
  persimmonTree, pine, flowerBunch, pinwheel, hanging, mapleGeo, ginkgoGeo,
} from './props.js';

function markNoOutline(obj) {
  obj.traverse((o) => {
    if (o.isMesh) o.userData.noOutline = true;
  });
}

export function buildWorld(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const anim = {
    sway: [],
    spins: [],
    papers: [],
    flags: [],
    pinwheels: [],
    ema: [],
    persimmons: [],
    dried: [],
    chimes: [],
    lanterns: [],
    globeRings: [],
    planets: [],
    sparks: null,
    koi: [],
    goldfish: [],
    steam: [],
    smoke: null,
    dust: null,
    caustics: [],
    waterfall: null,
    stream: null,
    shishi: null,
    fan: null,
    clock: null,
    mobile: null,
    cat: null,
    fox: null,
    birds: [],
    crow: null,
    turtle: null,
    dragonfly: null,
    sketches: [],
    notebook: null,
    bouquet: null,
    susuki: [],
    leavesFall: null,
    pondLeaves: [],
    limePads: [],
    cakeSlice: null,
    telescope: null,
    starDots: null,
    globeCore: null,
    globeGlow: null,
  };

  buildSky(scene);
  buildBase(root);
  buildTerrain(root, anim);
  buildStudio(root, anim);
  buildShrine(root, anim);
  buildGarden(root, anim);
  buildPond(root, anim);
  buildFlora(root, anim);
  buildActors(root, anim);
  collectSway(root, anim);

  outlineObject(root, 0.014);
  return { root, anim };
}

function buildSky(scene) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(80, 24, 16), M.sky);
  sky.userData.noOutline = true;
  scene.add(sky);
  const cloudMat = M.white.clone();
  cloudMat.transparent = true;
  cloudMat.opacity = 0.55;
  cloudMat.depthWrite = false;
  for (let i = 0; i < 5; i++) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(2.4 + i * 0.3, 10, 8), cloudMat);
    c.scale.set(2.6, 0.28, 1.1);
    c.position.set(-18 + i * 8, 16 + (i % 2), -22 - i);
    c.userData.noOutline = true;
    c.userData.cloud = true;
    scene.add(c);
  }
}

function buildBase(root) {
  const soil = box(root, M.soil, BASE, 2.4, BASE, 0, -1.2, 0);
  soil.userData.noOutline = true;
  const layerCols = [0x6a4328, 0x8d5c36, 0x6f5340, 0x7a746c];
  const layerH = [0.22, 0.55, 0.7, 0.85];
  let ly = -0.05;
  layerH.forEach((h, i) => {
    ly -= h / 2;
    const band = box(root, toon(layerCols[i]), BASE + 0.02, h, 0.04, 0, ly, HALF + 0.01);
    band.userData.noOutline = true;
    ly -= h / 2;
  });
  const top = box(root, M.moss, BASE - 0.04, 0.12, BASE - 0.04, 0, 0.02, 0);
  top.receiveShadow = true;

  const wall = box(root, M.stone, 13.4, H_TERRACE, 7.6, 5.1, H_TERRACE / 2, -8.2);
  wall.receiveShadow = true;
  const terraceTop = box(root, M.moss, 13.2, 0.08, 7.4, 5.1, H_TERRACE + 0.02, -8.2);
  terraceTop.receiveShadow = true;
  for (let i = 0; i < 8; i++) box(root, M.stone, 1.1, 0.05, 0.7, 7.2 + (i % 2) * 1.3, H_TERRACE + 0.08, -5.2 - Math.floor(i / 2) * 0.85);
  const wallFace = box(root, M.stone, 13.6, H_TERRACE + 0.05, 0.38, 5.1, H_TERRACE / 2, -4.05);
  for (let i = 0; i < 18; i++) {
    const fern = sph(root, M.leafGreen, 0.08, -1.2 + (i % 9) * 1.4, 0.4 + (i % 3) * 0.45, -3.82, 6);
    fern.scale.set(1.4, 0.5, 0.4);
    fern.userData.noOutline = true;
  }

  const buried = [
    [ -6.2, -2.15, 11.7, 0.12, 0.04, 0.1 ],
    [ 2.4, -2.18, 11.72, 0.08, 0.03, 0.08 ],
    [ 7.1, -1.9, 11.7, 0.1, 0.02, 0.1 ],
  ];
  buried.forEach(([x, y, z, w, h, d], i) => {
    const bit = box(root, i === 1 ? M.gold : M.copper, w, h, d, x, y, z);
    bit.userData.noOutline = true;
  });

  for (let i = 0; i < 8; i++) {
    const r = cyl(root, M.woodDark, 0.04, 0.07, 1.4, -0.6 + i * 0.18, -0.7, -5.4, 6);
    r.rotation.z = 0.6 + i * 0.08;
    r.rotation.x = 0.3;
  }
}

function buildTerrain(root, anim) {
  const sand = mesh(new THREE.CircleGeometry(1.7, 28), M.sand, root, -4.7, 0.09, 7.3);
  sand.rotation.x = -Math.PI / 2;
  sand.receiveShadow = true;
  for (let i = 0; i < 5; i++) {
    const rock = sph(root, M.stone, 0.16 + i * 0.03, -5.1 + i * 0.22, 0.22, 7.15 + (i % 2) * 0.2, 8);
    rock.scale.y = 0.7;
    sph(root, M.moss, 0.08, rock.position.x, 0.14, rock.position.z, 6);
  }
  const rake = box(root, M.wood, 0.06, 0.04, 0.9, -3.5, 0.12, 7.8);
  rake.rotation.y = 0.6;
  for (let i = 0; i < 4; i++) {
    const lf = mesh(mapleGeo, M.leafMaple, root, -4.4 + i * 0.18, 0.11, 7.5);
    lf.scale.setScalar(0.22);
    lf.userData.noOutline = true;
  }

  for (let i = 0; i < 28; i++) {
    const x = -11 + rand() * 22;
    const z = -3.2 + rand() * 14;
    if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 0.3) continue;
    if (x > 6.6 && x < 9.4 && z > -4) continue;
    const mound = cyl(root, M.moss, 0.32 + rand() * 0.28, 0.4 + rand() * 0.3, 0.08, x, 0.1, z, 8);
    mound.receiveShadow = true;
    mound.userData.noOutline = true;
  }
  for (let i = 0; i < 16; i++) {
    const mush = new THREE.Group();
    cyl(mush, M.cream, 0.02, 0.025, 0.08, 0, 0.04, 0, 6);
    sph(mush, i % 2 ? M.petalRed : M.cream, 0.05, 0, 0.09, 0, 6);
    add(root, mush, -10 + rand() * 8, 0.08, 1 + rand() * 8);
  }

  const pathPts = [
    [-8.2, 10.4], [-8.1, 8.6], [-8.0, 6.4], [-7.8, 4.2], [-7.6, 2.2], [-7.4, 0.4],
  ];
  pathPts.forEach(([x, z], i) => {
    if (i < 3) box(root, M.stone, 0.7, 0.06, 1.1, x, 0.08, z);
    else {
      const s = cyl(root, M.stone, 0.28, 0.32, 0.06, x, 0.08, z, 7);
      s.userData.noOutline = true;
    }
  });
  const fly = [
    [-6.6, 0.2], [-5.2, 1.4], [-3.6, 2.6], [-2.0, 3.6], [-0.4, 4.3],
    [1.4, 4.6], [3.2, 4.8], [5.0, 5.4], [6.6, 6.4], [7.6, 7.6],
  ];
  fly.forEach(([x, z]) => {
    const s = cyl(root, M.stone, 0.26, 0.3, 0.06, x, 0.08, z, 7);
    s.userData.noOutline = true;
  });

  const approach = box(root, M.stone, 1.5, 0.06, 6.4, 8.0, 0.08, 6.6);
  approach.receiveShadow = true;
  for (let i = 0; i < 10; i++) {
    box(root, M.stone, 1.7, 0.16, 0.42, 8.0, 0.16 + i * 0.2, 2.9 - i * 0.68);
  }
}

function buildStudio(root, anim) {
  const g = new THREE.Group();
  add(root, g, -8.0, 0, -4.5);

  for (const [x, z] of [[-2.8, -2.6], [2.8, -2.6], [-2.8, 2.6], [2.8, 2.6], [0, -2.6], [0, 2.6]]) {
    cyl(g, M.stone, 0.16, 0.2, 0.28, x, 0.14, z, 8);
  }
  box(g, M.woodDark, 6.5, 0.12, 6.3, 0, H_STUDIO, 0);
  box(g, M.tatami, 6.1, 0.05, 5.9, 0.1, H_STUDIO + 0.08, 0);

  box(g, M.wood, 0.12, 2.3, 6.3, 3.2, H_STUDIO + 1.2, 0);
  box(g, M.plaster, 6.4, 2.3, 0.12, 0, H_STUDIO + 1.2, -3.1);
  box(g, M.wood, 0.12, 2.3, 1.4, -3.2, H_STUDIO + 1.2, -2.4);
  box(g, M.wood, 0.12, 2.3, 1.4, -3.2, H_STUDIO + 1.2, 2.4);
  box(g, M.woodDark, 6.5, 0.12, 0.12, 0, H_STUDIO + 2.4, 3.15);
  box(g, M.woodDark, 6.5, 0.12, 0.12, 0, H_STUDIO + 2.4, -3.15);

  const doorFrame = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const x = -2.4 + i * 1.2;
    if (i === 2) continue;
    const door = box(doorFrame, M.glass, 1.1, 1.7, 0.04, x, H_STUDIO + 1.05, 3.12);
    door.userData.noOutline = true;
    door.castShadow = false;
  }
  box(doorFrame, M.wood, 1.15, 1.7, 0.05, -0.7, H_STUDIO + 1.05, 3.2).rotation.y = 0.7;
  add(g, doorFrame, 0, 0, 0);
  box(g, M.wood, 6.2, 0.28, 0.08, 0, H_STUDIO + 2.15, 3.12);

  const round = mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 20), M.wood, g, 3.22, H_STUDIO + 1.4, -0.4);
  round.rotation.y = Math.PI / 2;
  const roundGlass = mesh(new THREE.CircleGeometry(0.4, 20), M.glass, g, 3.24, H_STUDIO + 1.4, -0.4);
  roundGlass.rotation.y = Math.PI / 2;
  roundGlass.userData.noOutline = true;

  box(g, M.woodDark, 1.4, 1.5, 0.08, 0.2, H_STUDIO + 1.3, -3.02);
  const scroll = box(g, M.paper, 0.5, 0.9, 0.02, 0.2, H_STUDIO + 1.45, -2.96);
  box(g, M.cream, 0.18, 0.22, 0.18, 0.2, H_STUDIO + 0.28, -2.85);
  cyl(g, M.leafMaple, 0.02, 0.02, 0.4, 0.2, H_STUDIO + 0.55, -2.85, 5);

  const roofBack = box(g, M.tile, 7.3, 0.16, 3.6, 0, H_STUDIO + 2.85, -1.7);
  roofBack.rotation.x = 0.18;
  box(g, M.tile, 7.4, 0.18, 0.28, 0, H_STUDIO + 3.15, -3.35);
  const ridge = box(g, M.tile, 7.5, 0.16, 0.22, 0, H_STUDIO + 3.28, -0.15);
  const skyWin = mesh(new THREE.TorusGeometry(0.38, 0.05, 8, 18), M.wood, g, 0.1, H_STUDIO + 2.95, -1.5);
  skyWin.rotation.x = Math.PI / 2;
  const skyGlass = mesh(new THREE.CircleGeometry(0.36, 18), M.glass, g, 0.1, H_STUDIO + 2.96, -1.5);
  skyGlass.rotation.x = -Math.PI / 2;
  skyGlass.userData.noOutline = true;

  for (let i = 0; i < 6; i++) {
    box(g, M.woodDark, 0.1, 0.1, 3.4, -2.6 + i * 1.05, H_STUDIO + 2.45, 1.4);
  }
  box(g, M.woodDark, 6.6, 0.1, 0.1, 0, H_STUDIO + 2.55, 0.2);
  for (let i = 0; i < 8; i++) {
    const lf = mesh(mapleGeo, i % 2 ? M.leafMaple : M.leafGinkgo, g, -3 + rand() * 6, H_STUDIO + 3.05, -2.4 + rand() * 1.6);
    lf.scale.setScalar(0.22);
    lf.userData.noOutline = true;
  }

  const chain = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const cup = cyl(chain, M.copper, 0.04, 0.05, 0.06, 0, -i * 0.12, 0, 6);
    cup.userData.sway = true;
  }
  add(g, chain, 3.4, H_STUDIO + 2.5, 3.3);
  cyl(g, M.stone, 0.22, 0.26, 0.16, 3.4, 0.2, 3.55, 10);
  const basin = mesh(new THREE.CircleGeometry(0.18, 12), M.water, g, 3.4, 0.29, 3.55);
  basin.rotation.x = -Math.PI / 2;
  basin.userData.noOutline = true;

  for (let i = 0; i < 5; i++) {
    const str = new THREE.Group();
    cyl(str, M.wood, 0.01, 0.01, 0.5, 0, -0.25, 0, 4);
    for (let k = 0; k < 3; k++) sph(str, M.petalOrange, 0.07, 0, -0.15 - k * 0.14, 0, 8);
    add(g, str, -2.2 + i * 0.7, H_STUDIO + 2.35, 3.35);
    anim.persimmons.push(str);
  }
  const chime = new THREE.Group();
  sph(chime, M.brass, 0.06, 0, 0, 0, 8);
  box(chime, M.paper, 0.08, 0.18, 0.01, 0, -0.16, 0);
  add(g, chime, 2.6, H_STUDIO + 2.3, 3.4);
  anim.chimes.push(chime);

  box(g, M.engawa, 6.8, 0.08, 1.3, 0, H_STUDIO + 0.04, 3.85);
  box(g, M.engawa, 1.3, 0.08, 5.2, 3.9, H_STUDIO + 0.04, 0.6);
  box(g, M.wood, 1.3, 0.1, 0.4, 0, H_STUDIO - 0.08, 4.55);
  box(g, M.wood, 1.3, 0.1, 0.4, 0, H_STUDIO - 0.22, 4.85);
  box(g, M.stone, 0.7, 0.08, 0.45, 0, 0.1, 5.2);
  box(g, M.vermilionDeep, 0.18, 0.06, 0.28, -0.12, 0.16, 5.2);
  box(g, M.vermilionDeep, 0.18, 0.06, 0.28, 0.12, 0.16, 5.2);

  const tele = new THREE.Group();
  cyl(tele, M.brass, 0.05, 0.06, 0.7, 0, 0.55, 0, 8).rotation.x = 0.9;
  cyl(tele, M.wood, 0.03, 0.03, 0.7, 0.12, 0.3, 0.1, 5).rotation.z = 0.4;
  cyl(tele, M.wood, 0.03, 0.03, 0.7, -0.12, 0.3, 0.1, 5).rotation.z = -0.4;
  cyl(tele, M.wood, 0.03, 0.03, 0.7, 0, 0.3, -0.14, 5).rotation.x = 0.4;
  add(g, tele, 2.4, H_STUDIO + 0.08, 3.9);
  anim.telescope = tele;

  const blind = cyl(g, M.bamboo, 0.12, 0.12, 0.7, -2.8, H_STUDIO + 0.2, 3.7, 8);
  blind.rotation.z = Math.PI / 2;
  const umbrella = new THREE.Group();
  cyl(umbrella, M.wood, 0.015, 0.015, 0.9, 0, 0.45, 0, 5);
  cone(umbrella, M.vermilion, 0.28, 0.18, 0, 0.85, 0, 10);
  add(g, umbrella, 3.5, H_STUDIO + 0.08, 2.6);
  umbrella.rotation.z = 0.25;
  const basket = cyl(g, M.wood, 0.16, 0.14, 0.16, 3.3, H_STUDIO + 0.16, 3.5, 8);
  sph(g, M.wood, 0.05, 3.25, H_STUDIO + 0.26, 3.5, 6);
  sph(g, M.woodDark, 0.04, 3.36, H_STUDIO + 0.26, 3.46, 6);

  box(g, M.wood, 0.08, 0.7, 0.08, -3.0, H_STUDIO + 1.5, 2.8);
  hanging(g, M.felt, 0.18, 0.5, -2.92, H_STUDIO + 1.25, 2.8);

  buildInterior(g, anim);
  buildFlowerStall(g, anim);

  box(root, M.wood, 0.7, 0.08, 0.7, -11.3, 0.2, -6.6);
  box(root, M.copper, 0.22, 0.16, 0.22, -11.2, 0.18, -5.4);
  box(root, M.woodDark, 0.3, 0.18, 0.22, -11.15, 0.2, -4.4);
}

function buildInterior(g, anim) {
  const globe = new THREE.Group();
  cyl(globe, M.woodDark, 0.28, 0.36, 0.18, 0, 0.09, 0, 10);
  cyl(globe, M.brass, 0.08, 0.1, 0.35, 0, 0.34, 0, 8);
  const rings = [];
  for (let i = 0; i < 4; i++) {
    const ring = mesh(new THREE.TorusGeometry(0.42 + i * 0.05, 0.018, 8, 32), M.brass, globe, 0, 0.85, 0);
    ring.rotation.x = 0.4 + i * 0.5;
    ring.rotation.y = i * 0.4;
    rings.push(ring);
  }
  const core = sph(globe, M.glowBlue, 0.2, 0, 0.85, 0, 16);
  core.userData.noOutline = true;
  const glow = sph(globe, M.glowGold, 0.32, 0, 0.85, 0, 12);
  glow.userData.noOutline = true;
  glow.castShadow = false;
  const planets = [];
  for (let i = 0; i < 4; i++) {
    const p = sph(globe, i % 2 ? M.gold : M.glowBlue, 0.04, 0.55, 0.85, 0, 8);
    p.userData.orbit = { r: 0.5 + i * 0.08, s: 0.4 + i * 0.15, p: i };
    planets.push(p);
  }
  add(g, globe, 0.1, H_STUDIO + 0.1, 0.1);
  anim.globeRings = rings;
  anim.planets = planets;
  anim.globeCore = core;
  anim.globeGlow = glow;

  const sparkGeo = new THREE.BufferGeometry();
  const sparkPos = new Float32Array(80 * 3);
  for (let i = 0; i < 80; i++) {
    sparkPos[i * 3] = (rand() - 0.5) * 1.4;
    sparkPos[i * 3 + 1] = 0.5 + rand() * 0.9;
    sparkPos[i * 3 + 2] = (rand() - 0.5) * 1.4;
  }
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: 0xbfe4ff, size: 0.035, transparent: true, opacity: 0.85 }));
  sparks.position.set(0.1, H_STUDIO + 0.1, 0.1);
  g.add(sparks);
  anim.sparks = sparks;

  const dots = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 3).map(() => (rand() - 0.5) * 4), 3)),
    new THREE.PointsMaterial({ color: 0x9fd4ff, size: 0.04, transparent: true, opacity: 0.0 }),
  );
  dots.position.set(0.1, H_STUDIO + 2.2, 0);
  g.add(dots);
  anim.starDots = dots;

  box(g, M.brass, 0.16, 0.03, 0.16, 0.55, H_STUDIO + 0.14, 0.45);
  cyl(g, M.cream, 0.05, 0.06, 0.16, -0.4, H_STUDIO + 0.2, 0.5, 8);
  box(g, M.brass, 0.18, 0.04, 0.08, -0.55, H_STUDIO + 0.14, 0.2);

  const easel = new THREE.Group();
  box(easel, M.wood, 0.06, 1.3, 0.06, -0.25, 0.65, 0);
  box(easel, M.wood, 0.06, 1.3, 0.06, 0.25, 0.65, 0);
  box(easel, M.wood, 0.06, 1.1, 0.06, 0, 0.55, -0.2);
  box(easel, M.painting, 0.7, 0.55, 0.03, 0, 0.85, 0.04);
  add(g, easel, -1.8, H_STUDIO + 0.1, 2.2);
  easel.rotation.y = 0.2;

  box(g, M.wood, 0.4, 0.16, 0.28, -2.3, H_STUDIO + 0.18, 2.0);
  box(g, M.cream, 0.22, 0.04, 0.16, -1.9, H_STUDIO + 0.14, 2.3);
  cyl(g, M.tin, 0.08, 0.08, 0.04, -1.55, H_STUDIO + 0.13, 2.15, 10);
  cyl(g, M.wood, 0.06, 0.07, 0.14, -1.4, H_STUDIO + 0.18, 1.9, 8);
  for (let i = 0; i < 5; i++) cyl(g, i % 2 ? M.wood : M.brass, 0.008, 0.008, 0.22, -1.42 + i * 0.02, H_STUDIO + 0.32, 1.9, 4);
  for (let i = 0; i < 6; i++) {
    const paper = box(g, M.paper, 0.22, 0.01, 0.28, -1.2 + (i % 3) * 0.28, H_STUDIO + 0.12, 1.4 + Math.floor(i / 3) * 0.3);
    paper.rotation.y = rand();
    anim.sketches.push(paper);
  }
  box(g, M.paper, 0.18, 0.22, 0.01, -2.9, H_STUDIO + 1.3, 0.4);
  box(g, M.paper, 0.18, 0.22, 0.01, -2.9, H_STUDIO + 1.3, 0.8);
  box(g, M.paper, 0.18, 0.22, 0.01, 2.9, H_STUDIO + 1.35, 1.2);
  box(g, M.wood, 0.08, 0.5, 0.4, 2.9, H_STUDIO + 0.35, -1.8);
  cyl(g, M.paper, 0.06, 0.06, 0.4, 2.7, H_STUDIO + 0.16, -1.5, 8).rotation.z = Math.PI / 2;
  hanging(g, M.felt, 0.22, 0.4, 2.95, H_STUDIO + 1.2, -0.8);

  box(g, M.wood, 1.1, 0.08, 0.7, 1.5, H_STUDIO + 0.28, 1.3);
  box(g, M.wood, 0.08, 0.22, 0.08, 1.1, H_STUDIO + 0.14, 1.05);
  box(g, M.wood, 0.08, 0.22, 0.08, 1.9, H_STUDIO + 0.14, 1.55);
  cyl(g, M.cream, 0.08, 0.1, 0.12, 1.35, H_STUDIO + 0.38, 1.25, 8);
  cyl(g, M.cream, 0.04, 0.045, 0.06, 1.55, H_STUDIO + 0.35, 1.4, 8);
  cyl(g, M.cream, 0.04, 0.045, 0.06, 1.7, H_STUDIO + 0.35, 1.22, 8);
  box(g, M.petalWhite, 0.16, 0.04, 0.1, 1.85, H_STUDIO + 0.34, 1.4);
  sph(g, M.petalOrange, 0.05, 1.2, H_STUDIO + 0.36, 1.5, 6);
  box(g, M.tart, 0.12, 0.04, 0.1, 1.95, H_STUDIO + 0.34, 1.18);
  box(g, M.paper, 0.18, 0.02, 0.24, 1.15, H_STUDIO + 0.34, 1.15);
  box(g, M.black, 0.1, 0.01, 0.04, 1.15, H_STUDIO + 0.36, 1.15);
  for (const [x, z] of [[1.1, 0.85], [1.9, 0.85], [1.1, 1.75], [1.9, 1.75]]) {
    cyl(g, M.felt, 0.16, 0.16, 0.06, x, H_STUDIO + 0.13, z, 10);
  }
  const hibachi = cyl(g, M.copper, 0.16, 0.18, 0.16, 2.3, H_STUDIO + 0.18, 1.5, 10);
  const kettle = sph(g, M.black, 0.1, 2.3, H_STUDIO + 0.34, 1.5, 8);
  anim.steam.push({ x: 1.55, y: H_STUDIO + 0.42, z: 1.4, parent: g });
  anim.steam.push({ x: 2.3, y: H_STUDIO + 0.46, z: 1.5, parent: g });

  box(g, M.wood, 0.9, 0.08, 0.55, -1.6, H_STUDIO + 0.28, -1.8);
  const note = box(g, M.paper, 0.28, 0.02, 0.36, -1.6, H_STUDIO + 0.34, -1.8);
  anim.notebook = note;
  cyl(g, M.black, 0.03, 0.03, 0.06, -1.3, H_STUDIO + 0.35, -1.7, 6);
  box(g, M.brass, 0.12, 0.01, 0.02, -1.85, H_STUDIO + 0.34, -1.65);
  sph(g, M.glass, 0.05, -1.4, H_STUDIO + 0.36, -1.95, 8);
  cyl(g, M.cream, 0.04, 0.05, 0.16, -1.9, H_STUDIO + 0.4, -1.95, 8);

  box(g, M.starMap, 0.4, 0.5, 0.02, -2.9, H_STUDIO + 1.5, -1.6);
  box(g, M.starMap, 0.35, 0.28, 0.02, 0.8, H_STUDIO + 1.6, -3.02);
  box(g, M.wood, 1.3, 1.4, 0.28, -2.4, H_STUDIO + 0.8, -2.7);
  for (let i = 0; i < 8; i++) box(g, i % 2 ? M.vermilion : M.cream, 0.12, 0.22, 0.16, -2.85 + (i % 4) * 0.28, H_STUDIO + 0.4 + Math.floor(i / 4) * 0.4, -2.6);
  sph(g, M.glowBlue, 0.1, -2.4, H_STUDIO + 1.6, -2.7, 8);

  const mobile = new THREE.Group();
  [0.08, 0.06, 0.05, 0.04].forEach((r, i) => {
    sph(mobile, i % 2 ? M.gold : M.vermilion, r, Math.cos(i) * 0.3, -0.2 - i * 0.05, Math.sin(i) * 0.3, 8);
  });
  add(g, mobile, 0.8, H_STUDIO + 2.15, -1.2);
  anim.mobile = mobile;

  const clock = new THREE.Group();
  cyl(clock, M.wood, 0.16, 0.16, 0.05, 0, 0, 0, 12).rotation.x = Math.PI / 2;
  const pend = box(clock, M.brass, 0.03, 0.28, 0.02, 0, -0.28, 0.02);
  add(g, clock, 2.95, H_STUDIO + 1.6, -2.2);
  anim.clock = pend;

  const fan = new THREE.Group();
  cyl(fan, M.wood, 0.04, 0.04, 0.2, 0, 0, 0, 6);
  for (let i = 0; i < 4; i++) {
    const blade = box(fan, M.wood, 0.7, 0.02, 0.12, 0.35, 0, 0);
    blade.rotation.y = (i * Math.PI) / 2;
  }
  add(g, fan, 0.1, H_STUDIO + 2.25, 0.1);
  anim.fan = fan;

  hanging(g, M.washi, 0.18, 0.28, -0.8, H_STUDIO + 1.9, -0.6);
  hanging(g, M.washi, 0.18, 0.28, 1.0, H_STUDIO + 1.9, 0.8);
  anim.lanterns.push(g.children[g.children.length - 1], g.children[g.children.length - 2]);
  box(g, M.washi, 0.16, 0.28, 0.16, -2.7, H_STUDIO + 0.28, 2.5);

  box(g, M.woodDark, 1.1, 0.55, 0.38, 2.5, H_STUDIO + 0.38, -2.6);
  cyl(g, M.cream, 0.04, 0.05, 0.16, 2.2, H_STUDIO + 0.74, -2.6, 8);
  box(g, M.black, 0.16, 0.1, 0.1, 2.5, H_STUDIO + 0.72, -2.6);
  cyl(g, M.cream, 0.05, 0.06, 0.14, 2.8, H_STUDIO + 0.74, -2.55, 8);
  box(g, M.wood, 0.22, 0.12, 0.12, 2.95, H_STUDIO + 0.72, -2.6);

  sph(g, M.leafGreen, 0.12, 2.7, H_STUDIO + 0.22, 2.4, 8);
  sph(g, M.leafGreen, 0.1, 2.9, H_STUDIO + 0.2, 2.1, 8);
  cyl(g, M.cream, 0.05, 0.06, 0.16, -2.6, H_STUDIO + 0.2, -0.4, 8);
  const branch = mesh(mapleGeo, M.leafMaple, g, -2.6, H_STUDIO + 0.55, -0.4);
  branch.scale.setScalar(0.4);

  const cat = makeCat();
  add(g, cat, 1.9, H_STUDIO + 0.16, 0.85);
  anim.cat = cat;
}

function makeCat() {
  const g = new THREE.Group();
  sph(g, M.cat, 0.16, 0, 0.1, 0, 8);
  sph(g, M.cat, 0.11, 0.12, 0.16, 0.04, 8);
  cone(g, M.cat, 0.04, 0.08, 0.08, 0.26, 0.0, 5);
  cone(g, M.cat, 0.04, 0.08, 0.16, 0.26, 0.08, 5);
  const tail = cyl(g, M.cat, 0.025, 0.03, 0.28, -0.16, 0.12, 0, 6);
  tail.rotation.z = 1.1;
  g.userData.tail = tail;
  g.userData.head = g.children[1];
  return g;
}

function buildFlowerStall(g, anim) {
  const stall = new THREE.Group();
  box(stall, M.wood, 1.5, 0.08, 0.7, 0, 0.55, 0);
  box(stall, M.wood, 1.5, 0.5, 0.08, 0, 0.28, -0.3);
  box(stall, M.wood, 0.4, 0.12, 0.5, -0.4, 0.42, 0);
  const kinds = ['rose', 'ranunculus', 'anemone', 'dahlia', 'cosmos', 'mum', 'lavender'];
  kinds.forEach((k, i) => {
    cyl(stall, M.tin, 0.08, 0.09, 0.22 + (i % 3) * 0.06, -0.6 + i * 0.2, 0.7, 0.05, 8);
    flowerBunch(stall, -0.6 + i * 0.2, 0.78, 0.05, k);
    flowerBunch(stall, -0.55 + i * 0.2, 0.78, -0.08, kinds[(i + 2) % kinds.length]);
  });
  cyl(stall, M.tin, 0.07, 0.08, 0.12, 0.55, 0.64, 0.22, 8);
  box(stall, M.wood, 0.16, 0.02, 0.04, 0.35, 0.62, 0.22);
  cyl(stall, M.cream, 0.03, 0.03, 0.2, -0.7, 0.66, 0.22, 6);
  box(stall, M.cream, 0.2, 0.01, 0.16, 0.1, 0.6, 0.24);
  box(stall, M.wood, 0.28, 0.22, 0.03, 0, 0.2, 0.4);
  for (let i = 0; i < 4; i++) hanging(stall, i % 2 ? M.petalPurple : M.petalOrange, 0.08, 0.22, -0.4 + i * 0.25, 1.15, 0);
  add(g, stall, -0.2, H_STUDIO + 0.08, 3.55);
  anim.bouquet = stall;
  anim.dried = stall.children.filter((c) => c.userData && c.userData.sway);
}

function buildShrine(root, anim) {
  const t = new THREE.Group();
  add(root, t, 0, 0, 0);

  const torii = new THREE.Group();
  cyl(torii, M.black, 0.12, 0.14, 0.4, -0.85, 0.2, 0, 8);
  cyl(torii, M.black, 0.12, 0.14, 0.4, 0.85, 0.2, 0, 8);
  cyl(torii, M.vermilion, 0.11, 0.13, 2.5, -0.85, 1.55, 0, 8);
  cyl(torii, M.vermilion, 0.11, 0.13, 2.5, 0.85, 1.55, 0, 8);
  box(torii, M.vermilion, 2.3, 0.14, 0.18, 0, 2.55, 0);
  box(torii, M.vermilion, 2.7, 0.18, 0.28, 0, 2.85, 0);
  box(torii, M.black, 2.8, 0.08, 0.32, 0, 2.98, 0);
  const rope = mesh(new THREE.TorusGeometry(0.55, 0.04, 6, 16, Math.PI), M.cream, torii, 0, 2.4, 0);
  rope.rotation.x = Math.PI;
  box(torii, M.wood, 0.4, 0.22, 0.04, 0, 2.35, 0.08);
  add(root, torii, 8.0, 0, 10.15);

  box(root, M.stone, 0.22, 1.3, 0.22, 9.3, 0.65, 10.15);
  box(root, M.stone, 0.28, 0.08, 0.28, 9.3, 1.34, 10.15);

  for (let i = 0; i < 6; i++) {
    stoneLantern(root, 6.7, 0.2 + i * 0.32, 2.6 - i * 0.85, 0.85);
    stoneLantern(root, 9.3, 0.2 + i * 0.32, 2.6 - i * 0.85, 0.85);
  }
  for (let i = 0; i < 8; i++) {
    hanging(root, M.washi, 0.16, 0.22, 7.2 + (i % 2) * 1.6, 2.4 + i * 0.12, 1.6 - i * 0.7);
    anim.lanterns.push(root.children[root.children.length - 1]);
  }

  const temizu = new THREE.Group();
  for (const [x, z] of [[-0.55, -0.45], [0.55, -0.45], [-0.55, 0.45], [0.55, 0.45]]) {
    cyl(temizu, M.wood, 0.06, 0.07, 1.3, x, 0.65, z, 6);
  }
  box(temizu, M.tile, 1.5, 0.1, 1.3, 0, 1.4, 0);
  box(temizu, M.stone, 0.9, 0.28, 0.6, 0, 0.3, 0);
  const water = mesh(new THREE.CircleGeometry(0.28, 12), M.water, temizu, 0, 0.45, 0);
  water.rotation.x = -Math.PI / 2;
  water.userData.noOutline = true;
  cyl(temizu, M.bamboo, 0.03, 0.03, 0.4, 0, 0.7, -0.2, 6).rotation.x = 0.8;
  for (let i = 0; i < 4; i++) cyl(temizu, M.wood, 0.015, 0.02, 0.18, -0.24 + i * 0.16, 0.48, 0.28, 5).rotation.x = 1.2;
  for (let i = 0; i < 8; i++) {
    const fl = mesh(mapleGeo, i % 2 ? M.leafMaple : M.petalWhite, temizu, (rand() - 0.5) * 0.4, 0.46, (rand() - 0.5) * 0.25);
    fl.scale.setScalar(0.12);
    fl.userData.noOutline = true;
  }
  add(root, temizu, 5.35, H_TERRACE, -4.55);

  const fall = mesh(new THREE.PlaneGeometry(0.18, 1.6), M.water, root, 5.35, H_TERRACE - 0.7, -3.85);
  fall.userData.noOutline = true;
  anim.waterfall = fall;

  const hall = new THREE.Group();
  box(hall, M.wood, 3.2, 0.16, 2.6, 0, 0.08, 0);
  box(hall, M.wood, 0.12, 1.8, 2.5, -1.5, 1.0, 0);
  box(hall, M.wood, 0.12, 1.8, 2.5, 1.5, 1.0, 0);
  box(hall, M.plaster, 3.0, 1.8, 0.12, 0, 1.0, -1.2);
  box(hall, M.wood, 1.1, 1.4, 0.06, -0.7, 0.9, 1.22).rotation.y = 0.5;
  box(hall, M.wood, 1.1, 1.4, 0.06, 0.7, 0.9, 1.22).rotation.y = -0.15;
  const roof = box(hall, M.tile, 3.8, 0.16, 3.2, 0, 2.15, 0);
  roof.rotation.x = 0.08;
  box(hall, M.tile, 4.0, 0.14, 0.22, 0, 2.4, 0);
  box(hall, M.woodDark, 0.08, 0.7, 0.08, -0.35, 2.7, 0).rotation.z = 0.5;
  box(hall, M.woodDark, 0.08, 0.7, 0.08, 0.35, 2.7, 0).rotation.z = -0.5;
  const shimenawa = mesh(new THREE.TorusGeometry(0.7, 0.07, 8, 18, Math.PI), M.cream, hall, 0, 1.7, 1.28);
  shimenawa.rotation.x = Math.PI;
  for (let i = 0; i < 5; i++) hanging(hall, M.paper, 0.08, 0.22, -0.4 + i * 0.2, 1.5, 1.3);
  sph(hall, M.gold, 0.08, 0, 1.45, 1.32, 8);
  hanging(hall, M.vermilion, 0.04, 0.5, 0.12, 1.25, 1.32);
  box(hall, M.wood, 0.7, 0.28, 0.4, 0, 0.3, 1.5);
  sph(hall, M.gold, 0.1, 0, 1.1, -0.4, 8);
  box(hall, M.paper, 0.08, 0.4, 0.02, 0.25, 1.05, -0.4);
  box(hall, M.cream, 0.3, 0.08, 0.16, 0, 0.4, -0.5);
  add(root, hall, 8.0, H_TERRACE, -7.5);

  komainu(root, 6.7, H_TERRACE, -6.3, 1);
  komainu(root, 9.3, H_TERRACE, -6.3, 1);

  const ema = new THREE.Group();
  box(ema, M.wood, 1.4, 0.08, 0.08, 0, 1.3, 0);
  box(ema, M.wood, 0.08, 1.3, 0.08, -0.65, 0.65, 0);
  box(ema, M.wood, 0.08, 1.3, 0.08, 0.65, 0.65, 0);
  for (let i = 0; i < 10; i++) {
    const e = box(ema, M.wood, 0.16, 0.14, 0.02, -0.5 + (i % 5) * 0.25, 1.1 - Math.floor(i / 5) * 0.22, 0.04);
    hanging(ema, M.wood, 0.16, 0.14, e.position.x, e.position.y, 0.05);
    anim.ema.push(ema.children[ema.children.length - 1]);
  }
  add(root, ema, 5.6, H_TERRACE, -7.2);

  for (let i = 0; i < 8; i++) hanging(root, M.paper, 0.06, 0.16, 10.3, H_TERRACE + 1.3, -6.6 - i * 0.12);

  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 4; i++) {
      const barrel = cyl(root, M.cream, 0.16, 0.16, 0.28, 10.4, H_TERRACE + 0.16 + r * 0.3, -8.4 + i * 0.34, 10);
      barrel.rotation.z = Math.PI / 2;
      const band = mesh(new THREE.TorusGeometry(0.16, 0.015, 6, 12), r % 2 ? M.vermilion : M.gold, root, 10.4, H_TERRACE + 0.16 + r * 0.3, -8.4 + i * 0.34);
      band.rotation.y = Math.PI / 2;
    }
  }

  for (let i = 0; i < 6; i++) {
    const mini = new THREE.Group();
    cyl(mini, M.vermilion, 0.04, 0.045, 0.7, -0.22, 0.35, 0, 6);
    cyl(mini, M.vermilion, 0.04, 0.045, 0.7, 0.22, 0.35, 0, 6);
    box(mini, M.vermilion, 0.6, 0.06, 0.08, 0, 0.74, 0);
    add(root, mini, 10.5, H_TERRACE, -9.3 - i * 0.28);
    hanging(root, M.vermilion, 0.08, 0.22, 10.15, H_TERRACE + 0.5, -9.3 - i * 0.28);
    anim.flags.push(root.children[root.children.length - 1]);
  }
  const inari = new THREE.Group();
  box(inari, M.vermilion, 0.8, 0.7, 0.7, 0, 0.45, 0);
  box(inari, M.tile, 1.0, 0.1, 0.9, 0, 0.9, 0);
  add(root, inari, 10.6, H_TERRACE, -11.0);
  foxStatue(root, 10.2, H_TERRACE, -10.5);
  foxStatue(root, 11.0, H_TERRACE, -10.5);
  for (let i = 0; i < 7; i++) sph(root, M.white, 0.05, 10.3 + (i % 4) * 0.16, H_TERRACE + 0.12, -10.7 - Math.floor(i / 4) * 0.12, 6);

  const ginkgo = ginkgoTree(root, -0.35, H_TERRACE - 0.1, -5.5);
  anim.ginkgo = ginkgo;
  box(root, M.stone, 0.4, 0.5, 0.35, -1.3, H_TERRACE + 0.15, -5.1);
  box(root, M.tile, 0.5, 0.08, 0.45, -1.3, H_TERRACE + 0.44, -5.1);
  for (let i = 0; i < 30; i++) {
    const lf = mesh(ginkgoGeo, M.leafGinkgo, root, -1.6 + rand() * 2.6, H_TERRACE + 0.04, -6.6 + rand() * 2.2);
    lf.scale.setScalar(0.2);
    lf.userData.noOutline = true;
  }
}

function foxStatue(parent, x, y, z) {
  const g = new THREE.Group();
  sph(g, M.stone, 0.12, 0, 0.16, 0, 8);
  sph(g, M.stone, 0.09, 0, 0.3, 0.08, 8);
  cone(g, M.stone, 0.03, 0.08, -0.04, 0.4, 0.08, 5);
  cone(g, M.stone, 0.03, 0.08, 0.04, 0.4, 0.08, 5);
  box(g, M.vermilion, 0.12, 0.08, 0.04, 0, 0.2, 0.1);
  add(parent, g, x, y, z);
}

function buildGarden(root, anim) {
  const gate = new THREE.Group();
  box(gate, M.wood, 0.12, 1.6, 0.12, -0.7, 0.8, 0);
  box(gate, M.wood, 0.12, 1.6, 0.12, 0.7, 0.8, 0);
  box(gate, M.tile, 1.8, 0.1, 0.7, 0, 1.7, 0);
  box(gate, M.wood, 1.5, 0.08, 0.08, 0, 1.45, 0);
  add(root, gate, -8.2, 0, 11.15);
  for (let i = 0; i < 10; i++) {
    cyl(root, M.bamboo, 0.03, 0.03, 0.7, -11.2 + i * 0.28, 0.35, 11.5, 5);
    cyl(root, M.bamboo, 0.03, 0.03, 0.7, -6.6 + i * 0.22, 0.35, 11.5, 5);
  }
  box(root, M.bamboo, 2.4, 0.04, 0.04, -10.0, 0.55, 11.5);
  cyl(root, M.vermilion, 0.12, 0.12, 0.55, -9.3, 0.4, 10.7, 8);
  sph(root, M.vermilion, 0.12, -9.3, 0.7, 10.7, 8);

  const bike = new THREE.Group();
  mesh(new THREE.TorusGeometry(0.22, 0.02, 6, 14), M.black, bike, -0.28, 0.22, 0);
  mesh(new THREE.TorusGeometry(0.22, 0.02, 6, 14), M.black, bike, 0.28, 0.22, 0);
  box(bike, M.woodDark, 0.5, 0.03, 0.03, 0, 0.38, 0);
  box(bike, M.wood, 0.16, 0.1, 0.12, 0.22, 0.42, 0);
  flowerBunch(bike, 0.22, 0.48, 0, 'rose');
  add(root, bike, -6.7, 0, 10.9);

  const well = new THREE.Group();
  cyl(well, M.stone, 0.38, 0.42, 0.4, 0, 0.2, 0, 10);
  cyl(well, M.wood, 0.4, 0.4, 0.04, 0, 0.42, 0, 10);
  box(well, M.wood, 0.08, 0.7, 0.08, -0.4, 0.7, 0);
  box(well, M.wood, 0.08, 0.7, 0.08, 0.4, 0.7, 0);
  cyl(well, M.wood, 0.05, 0.05, 0.8, 0, 1.05, 0, 6).rotation.z = Math.PI / 2;
  add(root, well, -9.6, 0, 9.4);
  cyl(root, M.wood, 0.12, 0.1, 0.16, -9.1, 0.12, 9.2, 8);

  const rack = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    box(rack, M.wood, 1.4, 0.06, 0.4, 0, 0.25 + i * 0.28, 0);
    for (let k = 0; k < 3; k++) {
      cyl(rack, M.stone, 0.1, 0.12, 0.1, -0.45 + k * 0.45, 0.34 + i * 0.28, 0, 8);
      sph(rack, k === 1 ? M.leafMaple : M.leafGreen, 0.12, -0.45 + k * 0.45, 0.48 + i * 0.28, 0, 7);
    }
  }
  add(root, rack, -6.3, 0, 1.3);

  const cols = [M.petalYellow, M.petalWhite, M.petalPurple];
  cols.forEach((mat, c) => {
    for (let i = 0; i < 4; i++) {
      cyl(root, M.stone, 0.08, 0.09, 0.12, -5.0, 0.12, 0.4 + c * 0.35, 8);
      sph(root, mat, 0.1, -5.0, 0.28, 0.4 + c * 0.35, 8);
    }
  });
  const vat = cyl(root, M.copper, 0.32, 0.28, 0.36, -5.0, 0.2, 2.0, 12);
  const vatW = mesh(new THREE.CircleGeometry(0.28, 12), M.water, root, -5.0, 0.38, 2.0);
  vatW.rotation.x = -Math.PI / 2;
  vatW.userData.noOutline = true;
  for (let i = 0; i < 3; i++) {
    const gf = sph(root, i ? M.petalOrange : M.koiWhite, 0.05, -5.0, 0.32, 2.0, 6);
    gf.scale.set(1.6, 0.6, 0.8);
    anim.goldfish.push(gf);
  }

  const stream = mesh(new THREE.PlaneGeometry(0.55, 8.2), M.water, root, 3.3, 0.1, 0.5);
  stream.rotation.x = -Math.PI / 2;
  stream.rotation.z = 0.18;
  stream.userData.noOutline = true;
  anim.stream = stream;
  for (let i = 0; i < 16; i++) sph(root, M.stone, 0.05, 3.1 + rand() * 0.4, 0.08, -3.2 + i * 0.5, 5);

  const shishi = new THREE.Group();
  cyl(shishi, M.bamboo, 0.05, 0.06, 0.7, 0, 0.2, 0, 6).rotation.z = 0.6;
  add(root, shishi, 3.5, 0.2, -0.4);
  anim.shishi = shishi;
  cyl(root, M.stone, 0.16, 0.18, 0.14, 2.7, 0.14, 0.6, 8);
  cyl(root, M.bamboo, 0.015, 0.015, 0.28, 2.7, 0.28, 0.6, 5).rotation.z = 1.1;

  const bridge = new THREE.Group();
  const arch = mesh(new THREE.TorusGeometry(0.7, 0.06, 6, 16, Math.PI), M.vermilion, bridge, 0, 0, 0);
  arch.rotation.y = Math.PI / 2;
  box(bridge, M.vermilion, 0.5, 0.06, 1.5, 0, 0.35, 0);
  add(root, bridge, 3.3, 0.15, 2.3);
  box(root, M.wood, 0.4, 0.04, 1.6, 2.6, 0.12, 3.6).rotation.y = 0.5;

  const bench = new THREE.Group();
  box(bench, M.wood, 1.4, 0.08, 0.4, 0, 0.32, 0);
  box(bench, M.felt, 1.35, 0.04, 0.36, 0, 0.38, 0);
  box(bench, M.wood, 0.08, 0.32, 0.08, -0.6, 0.16, 0.12);
  box(bench, M.wood, 0.08, 0.32, 0.08, 0.6, 0.16, 0.12);
  cyl(bench, M.cream, 0.05, 0.05, 0.04, -0.2, 0.42, 0, 8);
  cyl(bench, M.cream, 0.04, 0.04, 0.05, 0.15, 0.43, 0.05, 8);
  cyl(bench, M.cream, 0.04, 0.04, 0.05, 0.3, 0.43, -0.05, 8);
  add(root, bench, -0.3, 0, -2.7);
  const parasol = new THREE.Group();
  cyl(parasol, M.wood, 0.03, 0.03, 1.6, 0, 0.8, 0, 6);
  cone(parasol, M.vermilion, 0.9, 0.28, 0, 1.6, 0, 12);
  add(root, parasol, 0.7, 0, -2.5);

  const pile = sph(root, M.leafMaple, 0.45, -1.8, 0.2, -2.2, 8);
  pile.scale.y = 0.4;
  box(root, M.bamboo, 0.04, 0.04, 0.9, -2.3, 0.3, -2.0).rotation.z = 0.8;
  sph(root, M.petalOrange, 0.08, -1.7, 0.22, -2.15, 6);
  anim.steam.push({ x: -1.8, y: 0.4, z: -2.2, parent: root, smoke: true });

  const rackW = new THREE.Group();
  box(rackW, M.wood, 1.6, 0.06, 0.08, 0, 1.1, 0);
  box(rackW, M.wood, 0.06, 1.1, 0.06, -0.75, 0.55, 0);
  box(rackW, M.wood, 0.06, 1.1, 0.06, 0.75, 0.55, 0);
  const colors = [M.vermilion, M.petalOrange, M.petalYellow, M.white];
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 6; i++) {
      const pw = pinwheel(rackW, -0.6 + i * 0.24, 0.35 + r * 0.28, 0.05, colors[(i + r) % 4]);
      anim.pinwheels.push(pw);
    }
  }
  add(root, rackW, 6.3, 0, 6.6);
  for (let i = 0; i < 5; i++) jizo(root, 5.5, 0, 5.6 + i * 0.28, 0xc43a2e);

  stoneLantern(root, -6.8, 0, 5.4, 1);
  stoneLantern(root, -2.4, 0, 4.8, 0.8);
  stoneLantern(root, 1.8, 0, 5.6, 0.7);
  stoneLantern(root, 4.6, 0, 7.4, 0.75);
}

function buildPond(root, anim) {
  const crust = mesh(new THREE.TorusGeometry(POND.r, 0.48, 10, 40), M.tart, root, POND.x, 0.18, POND.z);
  crust.rotation.x = Math.PI / 2;
  const wave = mesh(new THREE.TorusGeometry(POND.r + 0.28, 0.14, 8, 48), M.tart, root, POND.x, 0.32, POND.z);
  wave.rotation.x = Math.PI / 2;
  const water = mesh(new THREE.CircleGeometry(POND.r - 0.15, 40), M.water, root, POND.x, POND.waterY, POND.z);
  water.rotation.x = -Math.PI / 2;
  water.userData.noOutline = true;
  const bottom = mesh(new THREE.CircleGeometry(POND.r - 0.1, 24), M.tart, root, POND.x, 0.02, POND.z);
  bottom.rotation.x = -Math.PI / 2;

  const cut = new THREE.Group();
  const waterSlice = box(cut, M.water, POND.r * 1.55, 0.28, 0.06, 0, 0.16, 0.04);
  waterSlice.userData.noOutline = true;
  box(cut, M.tart, POND.r * 1.7, 0.1, 0.1, 0, -0.04, 0.04);
  for (let i = 0; i < 5; i++) {
    const slice = cyl(cut, i % 2 ? M.lime : M.petalYellow, 0.1, 0.1, 0.02, -1.2 + i * 0.55, 0.08 + (i % 3) * 0.06, 0.08, 10);
    slice.rotation.x = Math.PI / 2;
    slice.userData.noOutline = true;
  }
  add(root, cut, POND.x, 0.02, HALF + 0.02);
  markNoOutline(cut);

  for (let i = 0; i < 9; i++) {
    const a = rand() * Math.PI * 2;
    const r = rand() * (POND.r - 0.8);
    const pad = cyl(root, M.lime, 0.22 + rand() * 0.12, 0.22, 0.03, POND.x + Math.cos(a) * r, POND.waterY + 0.02, POND.z + Math.sin(a) * r, 12);
    pad.userData.noOutline = true;
    pad.userData.float = true;
    pad.userData.phase = rand() * 10;
    anim.limePads.push(pad);
    anim.pondLeaves.push(pad);
  }
  for (let i = 0; i < 5; i++) {
    const star = mesh(mapleGeo, M.petalYellow, root, POND.x - 1 + i * 0.4, POND.waterY + 0.03, POND.z - 0.6);
    star.scale.setScalar(0.18);
    star.userData.noOutline = true;
  }
  for (let i = 0; i < 6; i++) sph(root, M.petalBlue, 0.04, POND.x + (rand() - 0.5) * 3, POND.waterY - 0.04, POND.z + (rand() - 0.5) * 2, 6);

  for (let i = 0; i < 5; i++) {
    const step = cyl(root, M.lime, 0.2, 0.2, 0.03, POND.x - 1.6 + i * 0.55, POND.waterY + 0.03, POND.z + 0.2, 10);
    step.userData.noOutline = true;
  }

  const slice = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.16, 12, 1, false, 0, Math.PI / 2.4), M.tart, slice, 0, 0, 0);
  add(root, slice, POND.x + 2.6, 0.28, POND.z + 2.4);
  anim.cakeSlice = slice;
  const server = box(root, M.tin, 0.18, 0.02, 1.3, POND.x + 2.2, 0.22, POND.z + 1.5);
  server.rotation.y = 0.6;

  for (let i = 0; i < 6; i++) {
    const koi = new THREE.Group();
    const body = sph(koi, i % 3 === 0 ? M.koiRed : i % 3 === 1 ? M.koiWhite : M.koiGold, 0.1, 0, 0, 0, 8);
    body.scale.set(1.8, 0.6, 0.8);
    sph(koi, M.vermilion, 0.04, 0.16, 0, 0, 6);
    koi.userData.phase = i;
    koi.userData.r = 1.2 + (i % 3) * 0.5;
    add(root, koi, POND.x, 0.08, POND.z);
    anim.koi.push(koi);
  }

  const turtle = new THREE.Group();
  sph(turtle, M.leafGreen, 0.1, 0, 0.04, 0, 8).scale.set(1.2, 0.5, 1);
  sph(turtle, M.leafGreen, 0.05, 0.1, 0.05, 0, 6);
  add(root, turtle, POND.x - 0.8, POND.waterY + 0.04, POND.z - 0.4);
  anim.turtle = turtle;

  const fly = new THREE.Group();
  sph(fly, M.vermilion, 0.03, 0, 0, 0, 6);
  box(fly, M.glass, 0.12, 0.005, 0.04, 0.04, 0.01, 0);
  add(root, fly, POND.x, 0.5, POND.z);
  anim.dragonfly = fly;

  stoneLantern(root, POND.x - 3.3, 0, POND.z - 1.4, 0.65);
  sph(root, M.stone, 0.18, POND.x - 3.0, 0.16, POND.z + 1.6, 7);
  for (let i = 0; i < 5; i++) {
    const grass = cone(root, M.cream, 0.04, 0.7, POND.x + 3.4, 0.4, POND.z - 1.5 + i * 0.2, 5);
    grass.userData.sway = true;
    anim.susuki.push(grass);
  }
  const stool = new THREE.Group();
  box(stool, M.wood, 0.28, 0.04, 0.22, 0, 0.22, 0);
  box(stool, M.paper, 0.2, 0.01, 0.16, 0, 0.25, 0);
  add(root, stool, POND.x - 2.6, 0, POND.z + 2.4);

  const caustic = mesh(new THREE.CircleGeometry(1.6, 16), new THREE.MeshBasicMaterial({
    color: 0x9fd4ff, transparent: true, opacity: 0.18, depthWrite: false,
  }), root, POND.x, 0.3, POND.z - 0.2);
  caustic.rotation.x = -Math.PI / 2;
  caustic.userData.noOutline = true;
  anim.caustics.push(caustic);
}

function buildFlora(root, anim) {
  mapleTree(root, -11.2, 0, 11.2, 3.0, 0);
  mapleTree(root, 11.2, 0, 11.0, 3.1, 1);
  mapleTree(root, -11.3, 0, -11.0, 3.3, 0.2);
  mapleTree(root, 11.1, H_TERRACE, -11.2, 2.8, 1);
  mapleTree(root, -4.6, 0, 4.6, 2.6, 0.4);
  mapleTree(root, 4.8, 0, 4.2, 2.5, 0.8);
  pine(root, -3.4, 0, 6.2);
  persimmonTree(root, -4.4, 0, -8.6);
  bambooCluster(root, -8.6, 0, -11.15, 11);
  bambooCluster(root, -10.8, 0, -11.05, 7);
  for (let i = 0; i < 8; i++) cedar(root, 3.2 + i * 1.05, H_TERRACE, -11.2, 4.6 + (i % 3) * 0.4);

  for (let i = 0; i < 10; i++) {
    const h = cone(root, M.petalRed, 0.05, 0.45, 6.6, 0.28, 2.4 - i * 0.5, 5);
    cone(root, M.petalRed, 0.05, 0.45, 9.4, 0.28, 2.4 - i * 0.5, 5);
    h.userData.sway = true;
  }
  sph(root, M.petalWhite, 0.12, -10.6, 0.3, 10.4, 7);
  sph(root, M.petalRed, 0.08, -10.4, 0.28, 9.8, 6);

  const mist = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 3),
    new THREE.MeshBasicMaterial({ color: 0xdde6ee, transparent: true, opacity: 0.18, depthWrite: false }),
  );
  mist.position.set(0, 2.2, -11.4);
  mist.userData.noOutline = true;
  root.add(mist);

  const rayMat = new THREE.MeshBasicMaterial({
    color: 0xffe0a0, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide,
  });
  for (let i = 0; i < 3; i++) {
    const ray = mesh(new THREE.ConeGeometry(0.7 + i * 0.15, 7, 10, 1, true), rayMat, root, -0.2 + i * 0.5, 4.2, -2.2);
    ray.rotation.x = 0.7;
    ray.rotation.z = -0.2;
    ray.userData.noOutline = true;
    ray.castShadow = false;
    anim.rays = anim.rays || [];
    anim.rays.push(ray);
  }
}

function buildActors(root, anim) {
  const fox = new THREE.Group();
  sph(fox, M.fox, 0.12, 0, 0.14, 0, 8);
  sph(fox, M.fox, 0.09, 0, 0.28, 0.08, 8);
  cone(fox, M.fox, 0.03, 0.1, -0.04, 0.4, 0.08, 5);
  cone(fox, M.fox, 0.03, 0.1, 0.04, 0.4, 0.08, 5);
  fox.visible = false;
  add(root, fox, 10.5, H_TERRACE, -9.8);
  anim.fox = fox;

  for (let i = 0; i < 4; i++) {
    const b = new THREE.Group();
    sph(b, M.wood, 0.05, 0, 0, 0, 6);
    sph(b, M.cream, 0.035, 0.04, 0.02, 0, 6);
    add(root, b, 8.0, 1.2, 9.5);
    anim.birds.push(b);
  }
  const crow = new THREE.Group();
  sph(crow, M.black, 0.08, 0, 0, 0, 6);
  box(crow, M.black, 0.22, 0.02, 0.08, 0, 0, 0);
  crow.visible = false;
  add(root, crow, 0, 8, 0);
  anim.crow = crow;

  const leafCount = 90;
  const fall = new THREE.InstancedMesh(mapleGeo, M.leafMaple, leafCount);
  fall.userData.noOutline = true;
  fall.castShadow = false;
  root.add(fall);
  anim.leavesFall = fall;
  anim.leafState = Array.from({ length: leafCount }, (_, i) => ({
    x: -10 + rand() * 20,
    y: 2 + rand() * 8,
    z: -10 + rand() * 20,
    s: 0.18 + rand() * 0.16,
    kind: i % 3 === 0 ? 1 : 0,
    ph: rand() * 10,
  }));

  const dustGeo = new THREE.BufferGeometry();
  const dust = new Float32Array(120 * 3);
  for (let i = 0; i < 120; i++) {
    dust[i * 3] = -1 + rand() * 3;
    dust[i * 3 + 1] = 1 + rand() * 5;
    dust[i * 3 + 2] = -4 + rand() * 6;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dust, 3));
  anim.dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffe6b0, size: 0.04, transparent: true, opacity: 0.55 }));
  root.add(anim.dust);
}

function collectSway(root, anim) {
  root.traverse((o) => {
    if (o.userData && o.userData.sway) anim.sway.push(o);
  });
}
