import * as THREE from 'three';
import { MAIN_ISLAND, createRng } from './config.js';

export function buildLowerCity(scene, mats) {
  const group = new THREE.Group();
  group.name = 'LowerCity';
  const rng = createRng(78304);

  const animated = {
    smokePuffs: [],
    fountainSpray: null,
    lowerBellPivot: null,
    foliage: [],
    trees: [],
  };

  // 1. Mid-Level Inner Terrace (Y = 4.0) on the Left & Rear-Left supporting the Academy & Bell Tower
  const terraceGeo = new THREE.CylinderGeometry(33.5, 34.5, 4.0, 28, 1, false, Math.PI * 0.88, Math.PI * 0.92);
  // Build clean solid stepped platform arc via custom stacked arcs/boxes for exact zero-gap geometry
  const midTerrace = new THREE.Mesh(
    new THREE.CylinderGeometry(36.8, 37.5, 4.0, 32, 1, false, -Math.PI * 0.95, Math.PI * 0.88),
    mats.warmStone
  );
  midTerrace.position.set(0, 2.0, 0);
  midTerrace.receiveShadow = true;
  midTerrace.castShadow = true;
  group.add(midTerrace);

  // Curved access stairs from Y = 0 up to Y = 4.0 mid terrace (front-left & back-left)
  for (const [sx, sz, rotY] of [[-17.5, 22.8, 0.2], [-28.5, -19.5, 2.4]]) {
    const stairGroup = new THREE.Group();
    stairGroup.position.set(sx, 0, sz);
    stairGroup.rotation.y = rotY;
    for (let i = 0; i < 10; i++) {
      const f = i / 9;
      const step = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.44, 0.95), mats.whiteStone);
      step.position.set(0, 0.22 + f * 3.7, 4.0 - f * 8.0);
      step.receiveShadow = true;
      stairGroup.add(step);
    }
    group.add(stairGroup);
  }

  // 2. Academy (学院: arched cloister around courtyard with lawn, sundial & great tree) at (-28.5, 4.0, -3.5)
  const academy = buildAcademy(mats);
  academy.position.set(-28.5, 4.0, -3.5);
  academy.rotation.y = 0.2;
  group.add(academy);

  // 3. Lower City Bell Tower (下城钟楼: tall slender square tower with clock faces & visible bell) at (-26.2, 4.0, 14.5)
  const lowerBell = buildLowerBellTower(mats);
  lowerBell.group.position.set(-26.2, 4.0, 14.5);
  lowerBell.group.rotation.y = 0.16;
  group.add(lowerBell.group);
  animated.lowerBellPivot = lowerBell.bellPivot;

  // 4. Market Plaza (集市广场) on Front-Left Y = 0 at (-18.5, 0, 33.5)
  const market = buildMarketPlaza(mats, rng);
  market.group.position.set(-18.5, 0.0, 33.5);
  group.add(market.group);
  animated.fountainSpray = market.spray;

  // 5. Workshops (铁匠铺 with rising smoke + 面包坊 with bread baskets) on Front-Right Y = 0
  const blacksmith = buildBlacksmith(mats);
  blacksmith.group.position.set(16.5, 0, 34.5);
  blacksmith.group.rotation.y = -0.35;
  group.add(blacksmith.group);
  animated.smokePuffs.push(...blacksmith.smokePuffs);

  const bakery = buildBakery(mats);
  bakery.position.set(29.5, 0, 23.0);
  bakery.rotation.y = -0.82;
  group.add(bakery);

  // 6. Townhouses (2-3 story houses with dormers, chimneys, balconies & street arches)
  const houseSpots = [
    // Left outer ring
    [-39.5, 0, 18.0, 0.45, 2, true],
    [-42.0, 0, 8.5, 0.22, 3, false],
    [-41.5, 0, -2.5, 0.05, 2, true],
    [-39.5, 0, -13.0, -0.25, 3, false],
    [-36.0, 0, -22.5, -0.55, 2, true],
    // Back outer ring
    [-25.0, 0, -37.5, -0.45, 2, false],
    [-16.0, 0, -39.5, -0.2, 3, true],
    [13.5, 0, -38.5, 0.22, 2, false],
    [22.5, 0, -35.5, 0.45, 3, true],
    // Right outer & mid ring (leaving canal clear around x=22..27)
    [34.5, 0, -25.0, 0.72, 2, false],
    [39.5, 0, -14.5, 0.35, 3, true],
    [40.5, 0, -4.0, 0.08, 2, false],
    [39.0, 0, 7.0, -0.22, 3, true],
    [35.5, 0, 15.5, -0.45, 2, false],
    // Mid-terrace & front corners (all seated cleanly on flat deck!)
    [-30.5, 4.0, -17.5, 0.55, 2, true],
    [-31.5, 0, 22.0, 0.45, 2, false],
    [-32.5, 0, 28.5, 0.58, 2, true],
    [-28.5, 0, 35.5, 0.42, 3, false],
    [11.5, 0, 41.5, -0.18, 2, true],
    [-11.5, 0, 41.5, 0.18, 2, false],
    // Inner right block (behind workshops)
    [27.0, 0, -14.0, 0.15, 3, false],
    [29.0, 0, -3.5, -0.1, 2, true],
    [15.0, 0, -28.0, 0.4, 2, false],
    [-15.5, 4.0, -23.0, -0.4, 2, true],
  ];

  for (let i = 0; i < houseSpots.length; i++) {
    const [hx, hy, hz, hRot, stories, useCopper] = houseSpots[i];
    const w = 4.4 + rng() * 1.8;
    const d = 4.0 + rng() * 1.6;
    const house = buildTownhouse(mats, w, d, stories, useCopper, rng);
    house.position.set(hx, hy, hz);
    house.rotation.y = hRot;
    group.add(house);
  }

  // Two Over-street Arch Bridge Houses (过街楼) spanning side alleys
  for (const [ax, ay, az, rotY] of [[-36.0, 0, 22.5, 0.45], [33.5, 0, 19.0, -0.65]]) {
    const overHouse = buildOverStreetArchHouse(mats);
    overHouse.position.set(ax, ay, az);
    overHouse.rotation.y = rotY;
    group.add(overHouse);
  }

  // 7. Three Small Stone Arch Footbridges crossing the Lower City Canal
  const canalBridges = [
    [25.2, 0.0, 11.5, 0.28],
    [22.0, 0.0, 22.8, 0.55],
    [19.2, 0.0, 31.8, -0.25],
  ];
  for (const [bx, by, bz, brot] of canalBridges) {
    const fb = buildCanalFootbridge(mats);
    fb.position.set(bx, by, bz);
    fb.rotation.y = brot;
    group.add(fb);
  }

  // 8. Hanging Gardens flush on Terrace Retaining Walls (planters, shrubs, flowers & multi-strand trailing vines)
  const flowerPinkMat = new THREE.MeshStandardMaterial({ color: 0xd9768a, roughness: 0.8 });
  const flowerGoldMat = new THREE.MeshStandardMaterial({ color: 0xeab652, roughness: 0.8 });
  const gardenArcs = [
    { kind: 'arc', r: 36.6, y: 4.0, startAz: -Math.PI * 0.88, endAz: -Math.PI * 0.08, count: 18 },
    { kind: 'wall', x: -20.5, y: 14.0, zStart: -22, zEnd: 13, count: 9, normalX: -1 },
    { kind: 'wall', x: 20.5, y: 14.0, zStart: -22, zEnd: 13, count: 9, normalX: 1 },
  ];
  for (const ga of gardenArcs) {
    for (let i = 0; i < ga.count; i++) {
      const f = i / Math.max(ga.count - 1, 1);
      let gx, gz, rotY, nx, nz;
      if (ga.kind === 'arc') {
        const az = THREE.MathUtils.lerp(ga.startAz, ga.endAz, f);
        gx = Math.sin(az) * ga.r;
        gz = Math.cos(az) * ga.r;
        rotY = az;
        nx = Math.sin(az);
        nz = Math.cos(az);
      } else {
        gx = ga.x + ga.normalX * 0.25;
        gz = THREE.MathUtils.lerp(ga.zStart, ga.zEnd, f);
        rotY = ga.normalX > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        nx = ga.normalX;
        nz = 0;
      }

      const planter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.72, 1.0), mats.whiteStone);
      planter.position.set(gx, ga.y - 0.15, gz);
      planter.rotation.y = rotY;
      group.add(planter);

      // Lush shrub cushion on top of planter
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), mats.olive);
      bush.scale.set(1.55, 0.62, 0.95);
      bush.position.set(gx + nx * 0.12, ga.y + 0.34, gz + nz * 0.12);
      bush.rotation.y = rotY;
      group.add(bush);

      // Colorful flower blooms nestled in foliage
      const fl = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.32, 0),
        i % 2 === 0 ? flowerPinkMat : flowerGoldMat
      );
      fl.position.set(gx + nx * 0.35, ga.y + 0.45, gz + nz * 0.35);
      group.add(fl);

      // Two trailing vine strands draping softly down the stone retaining wall
      for (const sOff of [-0.55, 0.55]) {
        const vineLen = 1.8 + rng() * 2.1;
        const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.05, vineLen, 5), mats.olive);
        vine.position.set(
          gx + nx * 0.52 - nz * sOff,
          ga.y - 0.35 - vineLen * 0.5,
          gz + nz * 0.52 + nx * sOff
        );
        vine.userData = { dynamic: true, baseRotZ: 0, phase: rng() * Math.PI * 2 };
        group.add(vine);
        animated.foliage.push(vine);
      }
    }
  }

  // 9. Rows of Cypress Trees safely inside Terrace Rims & Olive Trees in Courtyards/Corners
  const cypressCoords = [
    [-18.6, 14.0, 14.5], [-18.6, 14.0, 5.5], [-18.6, 14.0, -5.5], [-18.6, 14.0, -15.5],
    [18.6, 14.0, 14.5], [18.6, 14.0, 5.5], [18.6, 14.0, -5.5], [18.6, 14.0, -15.5],
    [-34.2, 4.0, 13.0], [-34.6, 4.0, 3.0], [-34.4, 4.0, -7.0], [-33.0, 4.0, -15.0],
    [-46, 0, 12], [-46, 0, -12], [46, 0, 12], [46, 0, -12],
    [-8, 0, 44], [8, 0, 44], [-10, 0, 32], [10, 0, 32],
  ];
  for (const [tx, ty, tz] of cypressCoords) {
    const cy = buildCypressTree(mats, 4.2 + rng() * 1.4);
    cy.position.set(tx, ty, tz);
    cy.userData = { dynamic: true, phase: rng() * Math.PI * 2 };
    group.add(cy);
    animated.trees.push(cy);
  }

  const oliveCoords = [
    [-11, 0, 25], [-26, 0, 29], [23, 0, 35], [33, 0, 31],
    [-29, 0, -31], [30, 0, -30], [16, 0, 18], [-15, 4.0, 6],
  ];
  for (const [ox, oy, oz] of oliveCoords) {
    const ol = buildOliveTree(mats, 1.0 + rng() * 0.28);
    ol.position.set(ox, oy, oz);
    ol.userData = { dynamic: true, phase: rng() * Math.PI * 2 };
    group.add(ol);
    animated.trees.push(ol);
  }

  scene.add(group);

  function update(t, windWave = 0) {
    // Blacksmith rising smoke puffs
    for (const puff of animated.smokePuffs) {
      const cycle = ((t * 0.42 + puff.userData.offset) % 1.0);
      puff.position.y = puff.userData.baseY + cycle * 6.5;
      puff.position.x = puff.userData.baseX + Math.sin(t * 1.2 + puff.userData.offset * 6) * 0.45 + cycle * 1.1;
      const sc = 0.35 + cycle * 1.15;
      puff.scale.setScalar(sc);
      puff.material.opacity = Math.sin(cycle * Math.PI) * 0.48;
    }

    // Market fountain water spray bob
    if (animated.fountainSpray) {
      animated.fountainSpray.position.y = 2.05 + Math.sin(t * 5.2) * 0.14;
      animated.fountainSpray.scale.y = 0.9 + Math.sin(t * 6.5) * 0.15;
    }

    // Lower Bell Tower subtle periodic chime sway
    if (animated.lowerBellPivot) {
      animated.lowerBellPivot.rotation.z = Math.sin(t * 1.8) * 0.08;
    }

    // Hanging vines & cypress tips gentle wind sway
    for (const v of animated.foliage) {
      v.rotation.z = Math.sin(t * 1.3 + v.userData.phase) * (0.045 + windWave * 0.06);
    }
    for (const tr of animated.trees) {
      tr.rotation.z = Math.sin(t * 1.05 + tr.userData.phase) * (0.02 + windWave * 0.035);
    }
  }

  return { group, update };
}

function buildTownhouse(mats, w, d, stories, useCopper, rng) {
  const g = new THREE.Group();
  const h = stories * 2.55;
  const wallMat = rng() > 0.45 ? mats.whiteStone : mats.warmStone;
  const roofMat = useCopper ? mats.copper : mats.terracotta;

  // Stone plinth + main body
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.y = h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.55, d + 0.16), mats.weatheredStone);
  plinth.position.y = 0.275;
  g.add(plinth);

  // Pitched gable roof (prism built with 4-sided cone rotated)
  const roofH = 1.9 + rng() * 0.7;
  const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.78, roofH, 4);
  roofGeo.rotateY(Math.PI * 0.25);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = h + roofH * 0.5;
  roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Chimney
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.6, 0.55), mats.weatheredStone);
  chim.position.set(w * 0.26, h + roofH * 0.65, -d * 0.18);
  g.add(chim);

  // Dormer window
  const dormer = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), wallMat);
  dormer.position.set(-w * 0.16, h + roofH * 0.35, d * 0.24);
  g.add(dormer);

  // Windows & balcony
  const winMat = mats.iron;
  for (let s = 0; s < stories; s++) {
    const wy = 1.2 + s * 2.35;
    for (const wx of [-w * 0.24, w * 0.24]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.95, 0.12), winMat);
      win.position.set(wx, wy, d * 0.5 + 0.04);
      g.add(win);
    }
  }
  if (stories >= 2) {
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(w * 0.54, 0.22, 0.85), mats.wood);
    balcony.position.set(0, 2.75, d * 0.5 + 0.42);
    g.add(balcony);
  }
  // Doorway
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.75, 0.15), mats.woodDark);
  door.position.set(0, 0.875, d * 0.5 + 0.05);
  g.add(door);

  return g;
}

function buildOverStreetArchHouse(mats) {
  const g = new THREE.Group();
  for (const sx of [-2.4, 2.4]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.5, 4.2, 3.8), mats.whiteStone);
    pier.position.set(sx, 2.1, 0);
    pier.castShadow = true;
    g.add(pier);
  }
  const upper = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.6, 3.8), mats.warmStone);
  upper.position.set(0, 5.2, 0);
  upper.castShadow = true;
  g.add(upper);

  const roofGeo = new THREE.ConeGeometry(4.4, 1.9, 4);
  roofGeo.rotateY(Math.PI * 0.25);
  const roof = new THREE.Mesh(roofGeo, mats.terracotta);
  roof.position.set(0, 7.45, 0);
  roof.scale.set(1.15, 1, 0.72);
  g.add(roof);
  return g;
}

function buildBlacksmith(mats) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.2, 5.2), mats.weatheredStone);
  base.position.y = 2.1;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const roofGeo = new THREE.ConeGeometry(4.8, 2.2, 4);
  roofGeo.rotateY(Math.PI * 0.25);
  const roof = new THREE.Mesh(roofGeo, mats.terracotta);
  roof.position.y = 5.3;
  roof.scale.set(1.05, 1, 0.9);
  g.add(roof);

  // Forge chimney + glowing furnace doorway + anvil outside + hanging sign
  const chim = new THREE.Mesh(new THREE.BoxGeometry(1.3, 4.5, 1.3), mats.darkStone);
  chim.position.set(1.9, 5.6, -1.2);
  g.add(chim);

  const forgeDoor = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, 0.2), new THREE.MeshBasicMaterial({ color: 0xff8a30 }));
  forgeDoor.position.set(0, 1.1, 2.62);
  g.add(forgeDoor);

  const signArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.2), mats.iron);
  signArm.position.set(-1.9, 3.0, 3.1);
  g.add(signArm);
  const signPlate = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 0.85), mats.iron);
  signPlate.position.set(-1.9, 2.45, 3.45);
  g.add(signPlate);

  const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.65, 0.45), mats.iron);
  anvil.position.set(1.8, 0.45, 3.3);
  g.add(anvil);

  // Chimney smoke puff pool
  const smokePuffs = [];
  for (let i = 0; i < 6; i++) {
    const smMat = new THREE.MeshBasicMaterial({
      color: 0xd8dce8,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 1), smMat);
    puff.userData = { dynamic: true, baseX: 1.9, baseY: 8.0, offset: i / 6 };
    puff.position.set(1.9, 8.0, -1.2);
    g.add(puff);
    smokePuffs.push(puff);
  }
  return { group: g, smokePuffs };
}

function buildBakery(mats) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.0, 4.6), mats.whiteStone);
  base.position.y = 2.0;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const roofGeo = new THREE.ConeGeometry(4.3, 2.0, 4);
  roofGeo.rotateY(Math.PI * 0.25);
  const roof = new THREE.Mesh(roofGeo, mats.copper);
  roof.position.y = 5.0;
  g.add(roof);

  // Timber front awning + bread baskets
  const awning = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 1.4), mats.bannerRed);
  awning.position.set(0, 2.45, 2.95);
  awning.rotation.x = 0.26;
  g.add(awning);

  const signPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 12), mats.gold);
  signPlate.rotation.z = Math.PI / 2;
  signPlate.position.set(-2.1, 2.75, 2.7);
  g.add(signPlate);

  for (const bx of [-1.2, 1.2]) {
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 0.55, 10), mats.wood);
    basket.position.set(bx, 0.28, 2.85);
    g.add(basket);
    const bread = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 6), new THREE.MeshStandardMaterial({ color: 0xd99b43, roughness: 0.85 }));
    bread.scale.set(1.1, 0.65, 1.1);
    bread.position.set(bx, 0.62, 2.85);
    g.add(bread);
  }
  return g;
}

function buildMarketPlaza(mats, rng) {
  const g = new THREE.Group();

  // Stone plaza apron
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.7, 0.18, 24), mats.warmStone);
  pad.position.y = 0.09;
  pad.receiveShadow = true;
  g.add(pad);

  // Central small tiered fountain
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.35, 0.65, 16), mats.whiteStone);
  basin.position.y = 0.42;
  basin.castShadow = true;
  g.add(basin);
  const waterDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.12, 16), mats.water);
  waterDisc.position.y = 0.72;
  g.add(waterDisc);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 1.6, 10), mats.whiteStone);
  pillar.position.y = 1.1;
  g.add(pillar);
  const spray = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 8), mats.water);
  spray.position.y = 2.05;
  g.add(spray);

  // 5 colorful fabric canopy market stalls arranged around the fountain
  const awningMats = [mats.bannerRed, mats.bannerBlue, mats.bannerGold, mats.terracotta, mats.copper];
  const stallAngles = [0.25, 1.35, 2.45, 3.65, 5.05];
  const fruitColors = [0xd64840, 0xe8a832, 0x6ca644, 0x9b579c];

  for (let i = 0; i < stallAngles.length; i++) {
    const a = stallAngles[i];
    const st = new THREE.Group();
    st.position.set(Math.cos(a) * 5.6, 0.18, Math.sin(a) * 5.6);
    st.rotation.y = -a + Math.PI / 2;

    const table = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.9, 1.45), mats.wood);
    table.position.y = 0.45;
    table.castShadow = true;
    st.add(table);

    for (const px of [-1.3, 1.3]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 6), mats.woodDark);
      post.position.set(px, 1.2, -0.55);
      st.add(post);
    }

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 2.1), awningMats[i]);
    canopy.position.set(0, 2.35, 0.1);
    canopy.rotation.x = 0.22;
    canopy.castShadow = true;
    st.add(canopy);

    // Goods on table: fruit piles, cloth bolts, clay amphorae
    for (let k = 0; k < 3; k++) {
      if (k === 0) {
        const fruitMat = new THREE.MeshStandardMaterial({ color: fruitColors[Math.floor(rng() * fruitColors.length)], roughness: 0.7 });
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.35, 0.7), mats.woodDark);
        crate.position.set(-0.9, 1.05, 0);
        st.add(crate);
        const mound = new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 6), fruitMat);
        mound.position.set(-0.9, 1.28, 0);
        st.add(mound);
      } else if (k === 1) {
        const cloth = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.85, 8), awningMats[(i + 2) % awningMats.length]);
        cloth.rotation.z = Math.PI / 2;
        cloth.position.set(0, 1.08, 0.1);
        st.add(cloth);
      } else {
        const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.62, 8), mats.terracotta);
        jar.position.set(0.95, 1.2, -0.1);
        st.add(jar);
      }
    }

    g.add(st);
  }

  return { group: g, spray };
}

function buildAcademy(mats) {
  const g = new THREE.Group();

  // Courtyard lawn & outer paved cloister walkway
  const lawn = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.18, 9.6), mats.moss);
  lawn.position.y = 0.09;
  lawn.receiveShadow = true;
  g.add(lawn);

  // Sundial in the center of the courtyard
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 1.2, 8), mats.whiteStone);
  plinth.position.set(0, 0.6, 0);
  plinth.castShadow = true;
  g.add(plinth);
  const dialPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.12, 12), mats.gold);
  dialPlate.position.set(0, 1.24, 0);
  g.add(dialPlate);
  const gnomon = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.65, 4), mats.gold);
  gnomon.position.set(0, 1.5, 0);
  gnomon.rotation.x = 0.4;
  g.add(gnomon);

  // Great ancient courtyard olive tree
  const tree = buildOliveTree(mats, 1.45);
  tree.position.set(-2.4, 0.18, -2.6);
  g.add(tree);

  // Four enclosing cloister arcade wings (front wing has entrance arch gap)
  const wings = [
    { x: 0, z: -6.2, w: 14.4, d: 2.8, h: 4.8, archAxis: 'x' },
    { x: -5.8, z: 0, w: 2.8, d: 14.4, h: 4.8, archAxis: 'z' },
    { x: 5.8, z: 0, w: 2.8, d: 14.4, h: 4.8, archAxis: 'z' },
    { x: -3.9, z: 6.2, w: 5.6, d: 2.6, h: 4.6, archAxis: 'x' },
    { x: 3.9, z: 6.2, w: 5.6, d: 2.6, h: 4.6, archAxis: 'x' },
  ];
  for (const w of wings) {
    const block = new THREE.Mesh(new THREE.BoxGeometry(w.w, w.h, w.d), mats.whiteStone);
    block.position.set(w.x, w.h * 0.5, w.z);
    block.castShadow = true;
    block.receiveShadow = true;
    g.add(block);

    const roofGeo = new THREE.ConeGeometry(Math.max(w.w, w.d) * 0.72, 1.8, 4);
    roofGeo.rotateY(Math.PI * 0.25);
    const roof = new THREE.Mesh(roofGeo, mats.copper);
    roof.position.set(w.x, w.h + 0.9, w.z);
    roof.scale.set(w.w / Math.max(w.w, w.d), 1, w.d / Math.max(w.w, w.d));
    roof.castShadow = true;
    g.add(roof);
  }

  // Cloister arcade pillars facing the courtyard
  for (let i = -2; i <= 2; i++) {
    for (const sx of [-4.25, 4.25]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 3.6, 8), mats.warmStone);
      col.position.set(sx, 1.8, i * 2.1);
      g.add(col);
    }
  }

  return g;
}

function buildLowerBellTower(mats) {
  const g = new THREE.Group();

  const base = new THREE.Mesh(new THREE.BoxGeometry(4.4, 11.5, 4.4), mats.whiteStone);
  base.position.y = 5.75;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const cornice = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.6, 4.9), mats.warmStone);
  cornice.position.y = 11.6;
  g.add(cornice);

  // 4 Clock dials on shaft upper section
  const dialGeo = new THREE.CylinderGeometry(1.15, 1.15, 0.16, 16);
  dialGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const dial = new THREE.Mesh(dialGeo, mats.clockDial);
    dial.position.set(Math.sin(a) * 2.24, 9.6, Math.cos(a) * 2.24);
    dial.rotation.y = a;
    g.add(dial);
  }

  // Open belfry chamber (4 corner columns + hanging bronze bell inside)
  for (const sx of [-1.65, 1.65]) {
    for (const sz of [-1.65, 1.65]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.2, 0.65), mats.whiteStone);
      col.position.set(sx, 13.8, sz);
      col.castShadow = true;
      g.add(col);
    }
  }

  const bellPivot = new THREE.Group();
  bellPivot.userData.dynamic = true;
  bellPivot.position.set(0, 15.2, 0);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.95, 1.5, 12), mats.gold);
  bell.position.y = -0.95;
  bellPivot.add(bell);
  g.add(bellPivot);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(3.2, 5.8, 4), mats.copper);
  spire.rotation.y = Math.PI * 0.25;
  spire.position.y = 18.8;
  spire.castShadow = true;
  g.add(spire);

  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 1.8, 6), mats.gold);
  finial.position.y = 22.3;
  g.add(finial);

  return { group: g, bellPivot };
}

function buildCanalFootbridge(mats) {
  const g = new THREE.Group();
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(2.2, 0.38, 6, 12, Math.PI),
    mats.whiteStone
  );
  arch.position.y = 0.05;
  arch.scale.set(1, 0.62, 2.2);
  g.add(arch);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.35, 2.1), mats.warmStone);
  deck.position.y = 1.45;
  deck.castShadow = true;
  g.add(deck);

  for (const sz of [-0.92, 0.92]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.6, 0.2), mats.whiteStone);
    rail.position.set(0, 1.88, sz);
    g.add(rail);
  }
  return g;
}

export function buildCypressTree(mats, height = 5.0) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.25, height * 0.28, 6), mats.woodDark);
  trunk.position.y = height * 0.14;
  g.add(trunk);

  const foliage = new THREE.Mesh(new THREE.ConeGeometry(height * 0.18, height * 0.82, 8), mats.cypress);
  foliage.position.y = height * 0.58;
  foliage.castShadow = true;
  g.add(foliage);
  return g;
}

export function buildOliveTree(mats, scale = 1.0) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 1.8, 7), mats.woodDark);
  trunk.position.y = 0.9;
  trunk.rotation.z = 0.08;
  trunk.castShadow = true;
  g.add(trunk);

  const puffs = [
    [0, 2.35, 0, 1.35],
    [-0.75, 2.05, 0.4, 0.95],
    [0.75, 2.15, -0.35, 0.9],
  ];
  for (const [px, py, pz, pr] of puffs) {
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(pr, 1), mats.olive);
    crown.position.set(px, py, pz);
    crown.scale.y = 0.72;
    crown.castShadow = true;
    g.add(crown);
  }
  g.scale.setScalar(scale);
  return g;
}
