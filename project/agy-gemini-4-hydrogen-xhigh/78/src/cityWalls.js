import * as THREE from 'three';
import { MAIN_ISLAND, createRng } from './config.js';

export function buildCityWalls(scene, mats) {
  const group = new THREE.Group();
  group.name = 'CityWalls';
  const rng = createRng(78201);

  const wallR = MAIN_ISLAND.wallRadius; // 50.2
  const wallH = MAIN_ISLAND.wallHeight; // 5.4

  // Base city deck slab at Y = 0 (covering top of rock cone cleanly)
  const deckGeo = new THREE.CylinderGeometry(52.2, 52.5, 1.4, 64);
  deckGeo.translate(0, -0.7, 0);
  const deck = new THREE.Mesh(deckGeo, mats.warmStone);
  deck.receiveShadow = true;
  group.add(deck);

  // Outer perimeter ring wall (leave clean front Main Gate opening around az = 0)
  const segments = 48;
  const flags = [];

  for (let i = 0; i < segments; i++) {
    const az0 = (i / segments) * Math.PI * 2;
    const az1 = ((i + 1) / segments) * Math.PI * 2;
    const azMid = (az0 + az1) * 0.5;
    const normAz = Math.atan2(Math.sin(azMid), Math.cos(azMid));

    // Main Gate gap directly at front (+Z, normAz near 0)
    if (Math.abs(normAz) < 0.14) continue;

    const segLen = 2 * wallR * Math.sin(Math.PI / segments) + 0.35;
    const wallSeg = new THREE.Mesh(new THREE.BoxGeometry(segLen, wallH, 2.2), mats.whiteStone);
    wallSeg.position.set(Math.sin(azMid) * wallR, wallH * 0.5, Math.cos(azMid) * wallR);
    wallSeg.rotation.y = azMid;
    wallSeg.castShadow = true;
    wallSeg.receiveShadow = true;
    group.add(wallSeg);

    // Wall cornice & exterior buttress every segment
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.1, 0.45, 2.65), mats.warmStone);
    cornice.position.set(Math.sin(azMid) * wallR, wallH + 0.1, Math.cos(azMid) * wallR);
    cornice.rotation.y = azMid;
    group.add(cornice);

    const buttress = new THREE.Mesh(new THREE.BoxGeometry(1.1, wallH * 0.92, 1.3), mats.weatheredStone);
    buttress.position.set(Math.sin(azMid) * (wallR + 1.45), wallH * 0.46, Math.cos(azMid) * (wallR + 1.45));
    buttress.rotation.y = azMid;
    buttress.castShadow = true;
    group.add(buttress);

    // Crenellation merlons along parapet
    for (const offset of [-segLen * 0.25, segLen * 0.25]) {
      const mx = Math.sin(azMid) * (wallR + 0.78) + Math.cos(azMid) * offset;
      const mz = Math.cos(azMid) * (wallR + 0.78) - Math.sin(azMid) * offset;
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.95, 0.65), mats.whiteStone);
      merlon.position.set(mx, wallH + 0.65, mz);
      merlon.rotation.y = azMid;
      merlon.castShadow = true;
      group.add(merlon);
    }

    // Inner stone stairways / ramps climbing onto patrol walkway at 3 locations
    if (i === 10 || i === 24 || i === 38) {
      const rampGroup = new THREE.Group();
      rampGroup.position.set(Math.sin(azMid) * (wallR - 3.0), 0, Math.cos(azMid) * (wallR - 3.0));
      rampGroup.rotation.y = azMid;
      for (let st = 0; st < 12; st++) {
        const f = st / 11;
        const step = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 0.9), mats.warmStone);
        step.position.set(-4.0 + f * 8.0, 0.25 + f * (wallH - 0.6), 1.4);
        step.castShadow = true;
        step.receiveShadow = true;
        rampGroup.add(step);
      }
      group.add(rampGroup);
    }
  }

  // Round Wall Towers with Verdigris Conical Roofs & Fluttering Banners
  const towerCount = 10;
  for (let i = 0; i < towerCount; i++) {
    const az = (i / towerCount) * Math.PI * 2;
    const normAz = Math.atan2(Math.sin(az), Math.cos(az));
    // Skip front gate area (Main Gate has twin taller gate towers)
    if (Math.abs(normAz) < 0.36) continue;

    const tower = buildRoundTower(mats, 2.75, 9.6, 5.2, i % 2 === 0 ? mats.bannerBlue : mats.bannerRed);
    tower.group.position.set(Math.sin(az) * (wallR + 0.2), 0, Math.cos(az) * (wallR + 0.2));
    group.add(tower.group);
    if (tower.flag) {
      flags.push({ mesh: tower.flag, worldX: tower.group.position.x, worldZ: tower.group.position.z, phase: rng() * Math.PI * 2 });
    }
  }

  // Grand Front Main Gate (+Z, az = 0)
  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0, wallR);

  // Twin Gatehouse Towers flanking deep arch opening
  for (const sx of [-5.2, 5.2]) {
    const gTower = buildRoundTower(mats, 3.1, 12.2, 6.2, mats.bannerBlue);
    gTower.group.position.set(sx, 0, 0.6);
    gateGroup.add(gTower.group);
    if (gTower.flag) {
      flags.push({
        mesh: gTower.flag,
        worldX: sx,
        worldZ: wallR + 0.6,
        phase: rng() * Math.PI * 2,
      });
    }
  }

  // Deep Arch Gate Frame & Sculpted Lintel Relief
  for (const sx of [-3.4, 3.4]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.4, 9.4, 5.2), mats.whiteStone);
    pier.position.set(sx, 4.7, 0);
    pier.castShadow = true;
    pier.receiveShadow = true;
    gateGroup.add(pier);
  }
  const gateCrown = new THREE.Mesh(new THREE.BoxGeometry(10.0, 2.8, 5.4), mats.whiteStone);
  gateCrown.position.set(0, 8.8, 0);
  gateCrown.castShadow = true;
  gateGroup.add(gateCrown);

  const gateArch = new THREE.Mesh(
    new THREE.TorusGeometry(2.5, 0.62, 8, 18, Math.PI),
    mats.warmStone
  );
  gateArch.position.set(0, 4.8, 2.55);
  gateGroup.add(gateArch);

  // Carved golden relief medallion & pediment crest over gate lintel
  const reliefBand = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.9, 0.45), mats.gold);
  reliefBand.position.set(0, 8.3, 2.75);
  gateGroup.add(reliefBand);
  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), mats.gold);
  crest.position.set(0, 10.6, 2.5);
  gateGroup.add(crest);

  // Outer stone landing & descending gate stairs (connecting to cliff platform above Guardian Niche)
  const outerLanding = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.2, 5.8), mats.warmStone);
  outerLanding.position.set(0, -1.5, 6.2);
  outerLanding.castShadow = true;
  outerLanding.receiveShadow = true;
  gateGroup.add(outerLanding);

  for (let s = 0; s < 5; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.36, 0.95), mats.whiteStone);
    step.position.set(0, -0.18 - s * 0.28, 2.6 + s * 0.72);
    step.receiveShadow = true;
    gateGroup.add(step);
  }

  for (const sx of [-4.0, 4.0]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.1, 5.8), mats.whiteStone);
    rail.position.set(sx, -0.45, 6.2);
    gateGroup.add(rail);
  }

  group.add(gateGroup);

  // Two Cantilevered Circular Viewing Balconies outside the City Wall
  const balconyAngles = [-0.82, 0.76];
  for (const az of balconyAngles) {
    const bGroup = new THREE.Group();
    bGroup.position.set(Math.sin(az) * (wallR + 1.1), wallH * 0.65, Math.cos(az) * (wallR + 1.1));
    bGroup.rotation.y = az;

    // Balcony floor disc
    const platform = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.4, 0.7, 16), mats.warmStone);
    platform.position.set(0, 0, 2.2);
    platform.castShadow = true;
    platform.receiveShadow = true;
    bGroup.add(platform);

    // Three carved stone corbel brackets supporting underneath
    for (const bx of [-1.8, 0, 1.8]) {
      const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.6, 2.8), mats.weatheredStone);
      corbel.position.set(bx, -1.3, 1.2);
      corbel.rotation.x = 0.45;
      bGroup.add(corbel);
    }

    // Perimeter balustrade & stone benches
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI * 0.45 + (k / 9) * Math.PI * 0.9;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.05, 6), mats.whiteStone);
      post.position.set(Math.sin(a) * 3.45, 0.85, 2.2 + Math.cos(a) * 3.45);
      bGroup.add(post);
    }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.45, 0.85), mats.wood);
    bench.position.set(0, 0.58, 3.3);
    bGroup.add(bench);

    // Arched stone portal frame connecting patrol walkway onto the balcony
    const doorArch = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.8, 0.6), mats.darkStone);
    doorArch.position.set(0, 1.4, -0.3);
    bGroup.add(doorArch);
    const doorFrame = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.25, 6, 12, Math.PI), mats.whiteStone);
    doorFrame.position.set(0, 2.6, 0.05);
    bGroup.add(doorFrame);

    group.add(bGroup);
  }

  scene.add(group);

  return { group, flags };
}

function buildRoundTower(mats, radius, bodyH, roofH, bannerMat) {
  const g = new THREE.Group();

  const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.05, bodyH, 16), mats.whiteStone);
  body.position.y = bodyH * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.15, radius * 1.06, 0.85, 16), mats.warmStone);
  collar.position.y = bodyH + 0.35;
  g.add(collar);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(radius * 1.24, roofH, 16), mats.copper);
  roof.position.y = bodyH + 0.75 + roofH * 0.5;
  roof.castShadow = true;
  g.add(roof);

  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 2.4, 6), mats.gold);
  finial.position.y = bodyH + roofH + 1.7;
  g.add(finial);

  // Fluttering banner flag
  const flagGeo = new THREE.PlaneGeometry(2.4, 1.05, 8, 2);
  flagGeo.translate(1.2, 0, 0);
  const flag = new THREE.Mesh(flagGeo, bannerMat);
  flag.position.set(0, bodyH + roofH + 2.25, 0);
  flag.userData.dynamic = true;
  flag.userData.basePositions = new Float32Array(flagGeo.attributes.position.array);
  g.add(flag);

  return { group: g, flag };
}
