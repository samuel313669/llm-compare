import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  SATELLITE_ISLANDS,
  TINY_ISLETS,
  PALETTE,
  createRng,
  fbm2D,
} from './config.js';
import { buildCypressTree, buildOliveTree } from './lowerCity.js';

export function buildSatelliteIslands(scene, mats) {
  const group = new THREE.Group();
  group.name = 'SatelliteIslands';
  const rng = createRng(78509);

  const animTargets = {
    waterwheelGroup: null,
    waterDroplets: [],
    airshipGroup: null,
    propellers: [],
    mooringLines: [],
    craneBoom: null,
    craneCable: null,
    craneCrate: null,
    bellTowerBell: null,
    lighthouseBeamGroup: null,
    clothesItems: [],
    flags: [],
    foliage: [],
    tinyIslets: [],
  };

  // 1. Airship Port Island (飞艇港岛 - 8 o'clock, Y=0)
  {
    const info = SATELLITE_ISLANDS.airship;
    const island = buildIslandRockBase(mats, info.deckRadius, info.rockDepth, 7851, true);
    island.position.copy(info.pos);

    const inwardYaw = Math.atan2(-info.pos.x, -info.pos.z);

    // Warehouse with pitched verdigris roof & cargo crates outside
    const warehouse = new THREE.Group();
    warehouse.position.set(2.5, 0, -6.5);
    warehouse.rotation.y = inwardYaw + 0.35;
    const wBody = new THREE.Mesh(new THREE.BoxGeometry(9.2, 4.6, 6.0), mats.warmStone);
    wBody.position.y = 2.3;
    wBody.castShadow = true;
    wBody.receiveShadow = true;
    warehouse.add(wBody);
    const wRoofGeo = new THREE.ConeGeometry(6.6, 2.4, 4);
    wRoofGeo.rotateY(Math.PI * 0.25);
    const wRoof = new THREE.Mesh(wRoofGeo, mats.copper);
    wRoof.position.y = 5.8;
    wRoof.scale.set(1.3, 1, 0.85);
    wRoof.castShadow = true;
    warehouse.add(wRoof);
    const wDoor = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.0, 0.2), mats.woodDark);
    wDoor.position.set(0, 1.5, 3.05);
    warehouse.add(wDoor);
    island.add(warehouse);

    // Wooden Pier jutting out over the clouds (-X / +Z outward)
    const pierGroup = new THREE.Group();
    pierGroup.position.set(-10.0, 0.2, 5.5);
    pierGroup.rotation.y = inwardYaw + Math.PI; // Outward over cloud sea

    const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.45, 16.5), mats.wood);
    pierDeck.position.set(0, 0.25, 6.2);
    pierDeck.castShadow = true;
    pierDeck.receiveShadow = true;
    pierGroup.add(pierDeck);

    // Timber pilings & cross braces under pier
    for (const px of [-2.8, 2.8]) {
      for (const pz of [2.5, 7.5, 12.5]) {
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 5.2, 7), mats.woodDark);
        pile.position.set(px, -2.2, pz);
        pierGroup.add(pile);
      }
    }

    // Mooring bollards, rope coils, wooden barrels & cargo crates on pier
    for (const [bx, bz] of [[-2.9, 5.5], [2.9, 5.5], [-2.9, 12.0], [2.9, 12.0]]) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.9, 8), mats.iron);
      bollard.position.set(bx, 0.9, bz);
      pierGroup.add(bollard);
      const ropeCoil = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.14, 6, 12), mats.wood);
      ropeCoil.rotation.x = Math.PI / 2;
      ropeCoil.position.set(bx + (bx < 0 ? 0.65 : -0.65), 0.56, bz - 0.5);
      pierGroup.add(ropeCoil);
    }
    for (const [cx, cz, s] of [[-1.4, 3.2, 1.1], [1.6, 8.8, 1.25], [1.2, 10.3, 0.9]]) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), mats.wood);
      crate.position.set(cx, 0.48 + s * 0.5, cz);
      crate.castShadow = true;
      pierGroup.add(crate);
    }
    for (const [bx, bz] of [[2.1, 3.4], [2.0, 4.3], [-1.8, 9.6]]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.05, 10), mats.woodDark);
      barrel.position.set(bx, 0.98, bz);
      pierGroup.add(barrel);
    }

    // Animated Dock Crane hoisting & lowering a cargo crate
    const craneBase = new THREE.Group();
    craneBase.position.set(-2.4, 0.45, 11.2);
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.7, 6.2, 0.7), mats.woodDark);
    mast.position.y = 3.1;
    mast.castShadow = true;
    craneBase.add(mast);

    const craneBoom = new THREE.Group();
    craneBoom.userData.dynamic = true;
    craneBoom.position.set(0, 5.8, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 6.8), mats.wood);
    arm.position.set(0, 1.2, 2.8);
    arm.rotation.x = -0.35;
    arm.castShadow = true;
    craneBoom.add(arm);

    const craneCable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 5), mats.iron);
    craneCable.position.set(0, 2.3, 5.6);
    craneBoom.add(craneCable);

    const craneCrate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), mats.wood);
    craneCrate.castShadow = true;
    craneBoom.add(craneCrate);

    craneBase.add(craneBoom);
    pierGroup.add(craneBase);
    animTargets.craneBoom = craneBoom;
    animTargets.craneCable = craneCable;
    animTargets.craneCrate = craneCrate;

    // String of Signal Flags overhead
    const flagCols = [mats.bannerRed, mats.bannerGold, mats.bannerBlue, mats.copper];
    for (let f = 0; f < 6; f++) {
      const sFlag = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.85, 3), flagCols[f % flagCols.length]);
      sFlag.rotation.x = Math.PI;
      sFlag.position.set(-3.2 + f * 1.25, 5.8 - Math.sin((f / 5) * Math.PI) * 0.8, 2.2);
      pierGroup.add(sFlag);
    }

    // Mooring Tower with top mooring ring
    const mTower = new THREE.Group();
    mTower.position.set(0, 0.45, 13.8);
    const mBody = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.8, 9.2, 10), mats.whiteStone);
    mBody.position.y = 4.6;
    mBody.castShadow = true;
    mTower.add(mBody);
    const mCap = new THREE.Mesh(new THREE.ConeGeometry(1.75, 2.4, 10), mats.copper);
    mCap.position.y = 10.4;
    mTower.add(mCap);
    const mRing = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.14, 7, 14), mats.gold);
    mRing.position.set(0, 9.4, 1.6);
    mTower.add(mRing);
    pierGroup.add(mTower);

    // Tethered Swaying Airship docked next to Mooring Tower
    const airship = buildAirship(mats);
    airship.group.userData.dynamic = true;
    airship.group.position.set(-3.8, 9.5, 22.8);
    airship.group.rotation.y = 0.55;
    pierGroup.add(airship.group);
    animTargets.airshipGroup = airship.group;
    animTargets.propellers.push(...airship.propellers);

    // Dynamic mooring cables connecting tower ring to airship bow & stern
    for (const attachZ of [-6.5, 2.5]) {
      const ropeGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.0, 5);
      const rope = new THREE.Mesh(ropeGeo, mats.iron);
      rope.userData.dynamic = true;
      pierGroup.add(rope);
      animTargets.mooringLines.push({
        mesh: rope,
        anchorLocal: new THREE.Vector3(0, 9.4, 15.2),
        shipLocalOffset: new THREE.Vector3(0, -1.8, attachZ),
      });
    }

    island.add(pierGroup);
    group.add(island);
  }

  // 2. Monastery Island (修道院岛 - 10 o'clock, Y=-6)
  {
    const info = SATELLITE_ISLANDS.monastery;
    const island = buildIslandRockBase(mats, info.deckRadius, info.rockDepth, 7852, true);
    island.position.copy(info.pos);

    // Small enclosed cloister + chapel + bell turret + courtyard well
    const monGroup = new THREE.Group();
    monGroup.position.set(-4.2, 0, -3.2);
    monGroup.rotation.y = 0.55;
    monGroup.scale.setScalar(0.86);

    // Chapel on north wing
    const chapel = new THREE.Mesh(new THREE.BoxGeometry(8.4, 5.4, 5.2), mats.whiteStone);
    chapel.position.set(0, 2.7, -4.5);
    chapel.castShadow = true;
    chapel.receiveShadow = true;
    monGroup.add(chapel);

    const cRoofGeo = new THREE.ConeGeometry(5.6, 2.6, 4);
    cRoofGeo.rotateY(Math.PI * 0.25);
    const cRoof = new THREE.Mesh(cRoofGeo, mats.copper);
    cRoof.position.set(0, 6.7, -4.5);
    cRoof.scale.set(1.35, 1, 0.78);
    monGroup.add(cRoof);

    // Bell turret atop chapel
    const turret = new THREE.Mesh(new THREE.BoxGeometry(2.0, 4.0, 2.0), mats.whiteStone);
    turret.position.set(2.8, 7.2, -4.5);
    monGroup.add(turret);
    const tCap = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.4, 4), mats.copper);
    tCap.rotation.y = Math.PI * 0.25;
    tCap.position.set(2.8, 10.4, -4.5);
    monGroup.add(tCap);

    // Cloister wings & courtyard well
    for (const [wx, wz, ww, wd] of [[-4.4, 1.5, 2.0, 7.2], [4.4, 1.5, 2.0, 7.2], [0, 5.2, 10.8, 2.0]]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(ww, 3.2, wd), mats.warmStone);
      wing.position.set(wx, 1.6, wz);
      wing.castShadow = true;
      monGroup.add(wing);
      const rGeo = new THREE.ConeGeometry(Math.max(ww, wd) * 0.72, 1.3, 4);
      rGeo.rotateY(Math.PI * 0.25);
      const wr = new THREE.Mesh(rGeo, mats.terracotta);
      wr.position.set(wx, 3.85, wz);
      wr.scale.set(ww / Math.max(ww, wd), 1, wd / Math.max(ww, wd));
      monGroup.add(wr);
    }

    // Courtyard lawn & stone well
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.16, 6.2), mats.moss);
    lawn.position.set(0, 0.08, 1.2);
    monGroup.add(lawn);
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.95, 12), mats.whiteStone);
    well.position.set(0, 0.55, 1.2);
    monGroup.add(well);
    const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.9, 6), mats.wood);
    wellRoof.position.set(0, 2.35, 1.2);
    monGroup.add(wellRoof);
    for (const sx of [-0.65, 0.65]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.4, 5), mats.woodDark);
      post.position.set(sx, 1.4, 1.2);
      monGroup.add(post);
    }

    island.add(monGroup);

    // Terraced Hillside Vineyards rising cleanly above the east/south deck slope + Wine Press House
    const vineSlope = new THREE.Group();
    vineSlope.position.set(7.4, 0.0, 4.8);
    vineSlope.rotation.y = 0.45;
    vineSlope.scale.setScalar(0.88);
    for (let tier = 0; tier < 3; tier++) {
      const ty = tier * 0.95;
      const tz = -tier * 2.3;
      const terrace = new THREE.Mesh(new THREE.BoxGeometry(8.4, ty + 0.95, 2.4), mats.warmStone);
      terrace.position.set(0, (ty + 0.95) * 0.5, tz);
      terrace.receiveShadow = true;
      terrace.castShadow = true;
      vineSlope.add(terrace);

      // Rows of wooden trellises with swaying grapevine leaves
      for (let row = -3; row <= 3; row += 1.5) {
        const trellis = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.15, 1.8), mats.woodDark);
        trellis.position.set(row, ty + 1.45, tz);
        vineSlope.add(trellis);
        const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 0), mats.olive);
        foliage.scale.set(0.75, 0.8, 1.65);
        foliage.position.set(row, ty + 1.85, tz);
        foliage.userData = { dynamic: true, baseRotZ: 0, phase: rng() * Math.PI * 2 };
        vineSlope.add(foliage);
        animTargets.foliage.push(foliage);
      }
    }
    // Wine press house at foot of vineyard slope
    const pressHouse = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.8, 3.6), mats.warmStone);
    pressHouse.position.set(0.5, 1.4, 3.5);
    pressHouse.castShadow = true;
    vineSlope.add(pressHouse);
    const pRoof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.4, 4), mats.terracotta);
    pRoof.rotation.y = Math.PI * 0.25;
    pRoof.position.set(0.5, 3.5, 3.5);
    vineSlope.add(pRoof);

    island.add(vineSlope);
    group.add(island);
  }

  // 3. Waterwheel Island (水车岛 - 12 o'clock, Y=+22, highest satellite island!)
  {
    const info = SATELLITE_ISLANDS.waterwheel;
    const island = buildIslandRockBase(mats, info.deckRadius, info.rockDepth, 7853, true);
    island.position.copy(info.pos);

    // Circular stone masonry cistern (head of the aqueduct!)
    const cistern = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.2, 3.2, 18), mats.whiteStone);
    cistern.position.set(1.5, 1.6, 5.2);
    cistern.castShadow = true;
    cistern.receiveShadow = true;
    island.add(cistern);

    const cisternWater = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 0.25, 18), mats.water);
    cisternWater.position.set(1.5, 3.05, 5.2);
    island.add(cisternWater);

    // Small pump house beside the wheel
    const pumpHouse = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.4, 5.2), mats.warmStone);
    pumpHouse.position.set(-4.2, 2.2, -2.5);
    pumpHouse.castShadow = true;
    island.add(pumpHouse);
    const phRoof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 2.0, 4), mats.copper);
    phRoof.rotation.y = Math.PI * 0.25;
    phRoof.position.set(-4.2, 5.4, -2.5);
    island.add(phRoof);

    // Giant Turning Wooden Waterwheel
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(2.2, 6.2, -2.4);

    // Timber axle & stone support piers
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 4.2, 10), mats.woodDark);
    axle.rotation.z = Math.PI / 2;
    wheelGroup.add(axle);

    const wheelPier = new THREE.Mesh(new THREE.BoxGeometry(1.4, 6.8, 2.2), mats.whiteStone);
    wheelPier.position.set(-1.9, -3.2, 0);
    wheelPier.castShadow = true;
    wheelGroup.add(wheelPier);

    const wheelRotor = new THREE.Group();
    wheelRotor.userData.dynamic = true;
    const wheelR = 6.2;
    const wheelWoodParts = [];
    const wheelDarkParts = [];
    const m4 = new THREE.Matrix4();
    const eul = new THREE.Euler();
    const qRot = new THREE.Quaternion();
    const pVec = new THREE.Vector3();
    const sOne = new THREE.Vector3(1, 1, 1);

    for (const sx of [-1.0, 1.0]) {
      const rimGeo = new THREE.TorusGeometry(wheelR, 0.3, 8, 24);
      eul.set(0, Math.PI / 2, 0);
      qRot.setFromEuler(eul);
      pVec.set(sx, 0, 0);
      m4.compose(pVec, qRot, sOne);
      rimGeo.applyMatrix4(m4);
      wheelWoodParts.push(rimGeo);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const spokeGeo = new THREE.BoxGeometry(0.26, wheelR * 2, 0.26);
      eul.set(a, 0, 0);
      qRot.setFromEuler(eul);
      pVec.set(0, 0, 0);
      m4.compose(pVec, qRot, sOne);
      spokeGeo.applyMatrix4(m4);
      wheelDarkParts.push(spokeGeo);

      const paddleGeo = new THREE.BoxGeometry(2.3, 0.24, 0.85);
      pVec.set(0, Math.cos(a) * wheelR, Math.sin(a) * wheelR);
      m4.compose(pVec, qRot, sOne);
      paddleGeo.applyMatrix4(m4);
      wheelWoodParts.push(paddleGeo);
    }
    const rotorWoodMesh = new THREE.Mesh(mergeGeometries(wheelWoodParts, false), mats.wood);
    rotorWoodMesh.castShadow = true;
    const rotorDarkMesh = new THREE.Mesh(mergeGeometries(wheelDarkParts, false), mats.woodDark);
    for (const g of [...wheelWoodParts, ...wheelDarkParts]) g.dispose();
    wheelRotor.add(rotorWoodMesh, rotorDarkMesh);
    wheelGroup.add(wheelRotor);
    island.add(wheelGroup);
    animTargets.waterwheelGroup = wheelRotor;

    // Animated spilling water droplets falling from the rising/descending paddles
    for (let i = 0; i < 12; i++) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6), mats.water);
      drop.userData = {
        dynamic: true,
        phase: i / 12,
        angleOffset: (i % 4) * 0.4,
        baseX: 2.2 + (rng() - 0.5) * 1.4,
        baseZ: -2.4,
      };
      island.add(drop);
      animTargets.waterDroplets.push(drop);
    }

    // Elevated aqueduct head trough from wheel cistern out toward Main Island
    const trough = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 7.5), mats.whiteStone);
    trough.position.set(1.5, 2.2, 9.5);
    island.add(trough);

    group.add(island);
  }

  // 4. Bell Tower Island (钟塔岛 - 2 o'clock, Y=0, tall slender bell tower)
  {
    const info = SATELLITE_ISLANDS.bellTower;
    const island = buildIslandRockBase(mats, info.deckRadius, info.rockDepth, 7854, true);
    island.position.copy(info.pos);

    const inwardYaw = Math.atan2(-info.pos.x, -info.pos.z);

    // Tall slender square Bell Tower (spire top around Y = +23.5, near Sanctuary eaves/platform height!)
    const tower = new THREE.Group();
    tower.rotation.y = inwardYaw;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.6, 2.2, 6.6), mats.warmStone);
    plinth.position.y = 1.1;
    plinth.castShadow = true;
    tower.add(plinth);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(5.2, 11.5, 5.2), mats.whiteStone);
    shaft.position.y = 7.95;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    tower.add(shaft);

    // 4 Great Clock Faces
    const dialGeo = new THREE.CylinderGeometry(1.45, 1.45, 0.2, 18);
    dialGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const dial = new THREE.Mesh(dialGeo, mats.clockDial);
      dial.position.set(Math.sin(a) * 2.65, 11.4, Math.cos(a) * 2.65);
      dial.rotation.y = a;
      tower.add(dial);
    }

    // Open pointed-arch Belfry with visible swinging bronze bell
    for (const sx of [-1.95, 1.95]) {
      for (const sz of [-1.95, 1.95]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.75, 4.6, 0.75), mats.whiteStone);
        col.position.set(sx, 16.0, sz);
        col.castShadow = true;
        tower.add(col);
      }
    }
    const bellPivot = new THREE.Group();
    bellPivot.userData.dynamic = true;
    bellPivot.position.set(0, 17.6, 0);
    const mainBell = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.15, 1.85, 14), mats.gold);
    mainBell.position.y = -1.1;
    bellPivot.add(mainBell);
    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), mats.iron);
    clapper.position.y = -2.1;
    bellPivot.add(clapper);
    tower.add(bellPivot);
    animTargets.bellTowerBell = bellPivot;

    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.8, 7.2, 4), mats.copper);
    spire.rotation.y = Math.PI * 0.25;
    spire.position.y = 21.8;
    spire.castShadow = true;
    tower.add(spire);

    // Weathervane at spire summit
    const vanePole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 2.2, 6), mats.gold);
    vanePole.position.y = 26.2;
    tower.add(vanePole);
    const vaneFin = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.35, 0.08), mats.gold);
    vaneFin.position.set(0.45, 26.9, 0);
    tower.add(vaneFin);

    // Small Gatehouse at foot facing Suspension Bridge landing
    const gateHouse = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.6, 3.6), mats.warmStone);
    gateHouse.position.set(0, 1.8, 7.5);
    gateHouse.castShadow = true;
    tower.add(gateHouse);
    const ghRoof = new THREE.Mesh(new THREE.ConeGeometry(3.0, 1.6, 4), mats.copper);
    ghRoof.rotation.y = Math.PI * 0.25;
    ghRoof.position.set(0, 4.4, 7.5);
    tower.add(ghRoof);

    island.add(tower);
    group.add(island);
  }

  // 5. Ruins Island (废墟岛 - 4 o'clock, Y=-9)
  {
    const info = SATELLITE_ISLANDS.ruins;
    const island = buildIslandRockBase(mats, info.deckRadius, info.rockDepth, 7855, true);
    island.position.copy(info.pos);

    const temple = new THREE.Group();
    temple.rotation.y = -0.7;

    // Stepped ancient temple stylobate base
    const base1 = new THREE.Mesh(new THREE.BoxGeometry(13.0, 1.0, 10.0), mats.weatheredStone);
    base1.position.y = 0.5;
    base1.receiveShadow = true;
    temple.add(base1);

    // Standing fluted columns + intact partial architrave/pediment on left side
    const standingPositions = [
      [-4.8, -3.5, 5.4], [-1.6, -3.5, 5.4], [1.6, -3.5, 5.4], [4.8, -3.5, 3.2],
      [-4.8, 3.5, 5.4], [-1.6, 3.5, 4.1],
      [-4.8, 0.0, 5.4],
    ];
    for (const [cx, cz, ch] of standingPositions) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, ch, 10), mats.weatheredStone);
      col.position.set(cx, 1.0 + ch * 0.5, cz);
      col.castShadow = true;
      temple.add(col);
      if (ch > 5.0) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.45, 1.25), mats.weatheredStone);
        cap.position.set(cx, 1.0 + ch + 0.2, cz);
        temple.add(cap);
      }
    }

    // Surviving partial stone lintel beam & half broken pediment
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.9, 1.4), mats.weatheredStone);
    lintel.position.set(-1.8, 7.0, -3.5);
    lintel.castShadow = true;
    temple.add(lintel);

    const brokenPediment = new THREE.Mesh(new THREE.ConeGeometry(3.2, 2.2, 3), mats.weatheredStone);
    brokenPediment.position.set(-3.0, 8.2, -3.5);
    brokenPediment.scale.set(1.4, 0.85, 0.5);
    brokenPediment.rotation.z = 0.08;
    temple.add(brokenPediment);

    // Fallen columns & broken stone blocks scattered in the grass
    for (const [fx, fz, fyRot] of [[3.2, 2.2, 0.45], [5.8, -0.8, 1.2], [1.4, 6.2, -0.35]]) {
      const fallen = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 3.6, 10), mats.weatheredStone);
      fallen.rotation.set(Math.PI / 2, fyRot, 0.08);
      fallen.position.set(fx, 0.65, fz);
      fallen.castShadow = true;
      temple.add(fallen);
    }

    // Saplings & wild vines growing out of the cracks
    const sapling = buildOliveTree(mats, 0.82);
    sapling.position.set(1.2, 1.0, 1.5);
    temple.add(sapling);

    // Wooden repair scaffolding on one side with tools & hoisted stone block
    const scaff = new THREE.Group();
    scaff.position.set(3.2, 1.0, 3.2);
    for (const sx of [-1.8, 1.8]) {
      for (const sz of [-1.0, 1.0]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 6.2, 6), mats.wood);
        pole.position.set(sx, 3.1, sz);
        pole.castShadow = true;
        scaff.add(pole);
      }
    }
    for (const py of [2.4, 4.8]) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.2, 2.4), mats.wood);
      plank.position.y = py;
      scaff.add(plank);
    }
    // Hoisted cut stone block & carpenter tools
    const hoistedBlock = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.0, 1.1), mats.whiteStone);
    hoistedBlock.position.set(0.2, 3.6, 0.1);
    scaff.add(hoistedBlock);
    const pulleyRope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 5), mats.iron);
    pulleyRope.position.set(0.2, 4.9, 0.1);
    scaff.add(pulleyRope);

    temple.add(scaff);
    island.add(temple);
    group.add(island);
  }

  // 6. Lighthouse Island (灯塔岛 - 5 o'clock outer, Y=-16, NO bridge to Main Island!)
  {
    const info = SATELLITE_ISLANDS.lighthouse;
    const island = buildIslandRockBase(mats, info.deckRadius, info.rockDepth, 7856, true);
    island.position.copy(info.pos);

    // Tall Striped Lighthouse
    const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.8, 2.4, 14), mats.warmStone);
    lhBase.position.y = 1.2;
    lhBase.castShadow = true;
    island.add(lhBase);

    const lhTower = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 3.0, 21.0, 16), mats.lighthouse);
    lhTower.position.y = 12.9;
    lhTower.castShadow = true;
    lhTower.receiveShadow = true;
    island.add(lhTower);

    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.2, 0.8, 16), mats.whiteStone);
    gallery.position.y = 23.6;
    island.add(gallery);

    // Glass lantern room + copper dome + radiant light core
    const lanternGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.55, 2.8, 14),
      new THREE.MeshPhysicalMaterial({
        color: 0xe6f8ff,
        emissive: 0xffe49a,
        emissiveIntensity: 0.7,
        transparent: true,
        opacity: 0.65,
        roughness: 0.1,
      })
    );
    lanternGlass.position.y = 25.4;
    island.add(lanternGlass);

    const lhLampCore = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 12), mats.lampGlow);
    lhLampCore.position.y = 25.4;
    island.add(lhLampCore);

    const lhHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: mats.textures.glowTex,
        color: 0xffe49a,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    lhHalo.position.y = 25.4;
    lhHalo.scale.set(10.5, 10.5, 1);
    island.add(lhHalo);

    const lhDome = new THREE.Mesh(new THREE.SphereGeometry(1.75, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), mats.copper);
    lhDome.position.y = 26.8;
    island.add(lhDome);

    // Sweeping Volumetric Lighthouse Beam rotating slowly over the cloud sea
    const beamPivot = new THREE.Group();
    beamPivot.userData.dynamic = true;
    beamPivot.position.set(0, 25.4, 0);

    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(0xffe49c) } },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          vNormalV = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewPos;
        void main() {
          vec3 n = normalize(vNormalV);
          vec3 v = normalize(vViewPos);
          float rimFade = pow(abs(dot(n, v)), 1.6);
          // On ConeGeometry, vUv.y = 1.0 at apex (lantern) and 0.0 at far open rim
          float distFade = pow(smoothstep(0.0, 0.92, vUv.y), 1.35) * (1.0 - smoothstep(0.95, 1.0, vUv.y));
          gl_FragColor = vec4(uColor, rimFade * distFade * 0.42);
        }
      `,
    });
    const beamGeo = new THREE.ConeGeometry(15.0, 120.0, 20, 1, true);
    beamGeo.translate(0, -60.0, 0);
    beamGeo.rotateX(Math.PI * 0.52);
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamPivot.add(beamMesh);

    // Counter-beam for realism
    const beamBack = beamMesh.clone();
    beamBack.rotation.y = Math.PI;
    beamBack.scale.set(0.55, 0.55, 0.55);
    beamPivot.add(beamBack);

    island.add(beamPivot);
    animTargets.lighthouseBeamGroup = beamPivot;

    // Keeper's Cottage at foot of lighthouse + Clothesline + Leaning Ladder
    const cottage = new THREE.Group();
    cottage.position.set(-5.2, 0, 2.8);
    cottage.rotation.y = 0.45;
    const cotBody = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.8, 3.8), mats.whiteStone);
    cotBody.position.y = 1.4;
    cotBody.castShadow = true;
    cottage.add(cotBody);
    const cotRoof = new THREE.Mesh(new THREE.ConeGeometry(3.5, 1.6, 4), mats.terracotta);
    cotRoof.rotation.y = Math.PI * 0.25;
    cotRoof.position.y = 3.6;
    cottage.add(cotRoof);

    // Leaning wooden ladder against cottage wall
    const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.7, 3.2, 0.14), mats.wood);
    ladder.position.set(1.6, 1.5, 2.25);
    ladder.rotation.x = -0.35;
    cottage.add(ladder);

    // Clothesline with swaying laundry outside cottage door
    for (const px of [-2.4, 0.8]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.9, 5), mats.woodDark);
      pole.position.set(px, 0.95, 3.2);
      cottage.add(pole);
    }
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 3.2, 4), mats.iron);
    line.rotation.z = Math.PI / 2;
    line.position.set(-0.8, 1.75, 3.2);
    cottage.add(line);
    const clothColors = [mats.whiteStone, mats.bannerBlue, mats.bannerRed];
    for (let c = 0; c < 3; c++) {
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.68), clothColors[c]);
      cloth.position.set(-1.7 + c * 0.9, 1.38, 3.2);
      cloth.userData = { dynamic: true, phase: c * 1.4 };
      cottage.add(cloth);
      animTargets.clothesItems.push(cloth);
    }

    island.add(cottage);
    group.add(island);
  }

  // 7. Four Tiny Floating Rock Islets scattered outside (each with a tree or small pavilion)
  for (let i = 0; i < TINY_ISLETS.length; i++) {
    const ti = TINY_ISLETS[i];
    const islet = buildIslandRockBase(mats, ti.radius, ti.depth, 7900 + i, false);
    islet.position.copy(ti.pos);
    if (ti.kind === 'gazebo') {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 0.4, 8), mats.whiteStone);
      pad.position.y = 0.2;
      islet.add(pad);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.4, 6), mats.whiteStone);
        col.position.set(Math.cos(a) * 1.5, 1.4, Math.sin(a) * 1.5);
        islet.add(col);
      }
      const dome = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.6, 8), mats.copper);
      dome.position.y = 3.3;
      islet.add(dome);
    } else {
      const tree = i % 2 === 0 ? buildOliveTree(mats, 1.15) : buildCypressTree(mats, 5.4);
      islet.add(tree);
    }
    islet.userData = { dynamic: true, baseY: ti.pos.y, phase: i * 1.7 };
    group.add(islet);
    animTargets.tinyIslets.push(islet);
  }

  scene.add(group);

  function update(t, events = { bellSwing: 0, craneDrop: 0, windWave: 0 }) {
    // Waterwheel continuous turn + dripping water droplets
    if (animTargets.waterwheelGroup) {
      animTargets.waterwheelGroup.rotation.x = t * 0.65;
    }
    for (const d of animTargets.waterDroplets) {
      const fall = ((t * 0.72 + d.userData.phase) % 1.0);
      const a = d.userData.angleOffset + fall * 0.6;
      d.position.set(
        d.userData.baseX,
        6.2 - Math.cos(a) * 3.8 - fall * 4.5,
        d.userData.baseZ + Math.sin(a) * 5.6
      );
      d.scale.setScalar(1.0 - fall * 0.55);
    }

    // Airship gentle floating sway + propellers + mooring cable tracking
    if (animTargets.airshipGroup) {
      const swayY = Math.sin(t * 0.75) * 0.65;
      const rollZ = Math.sin(t * 0.62) * 0.045;
      const pitchX = Math.cos(t * 0.52) * 0.028;
      animTargets.airshipGroup.position.set(-3.8 + Math.sin(t * 0.35) * 0.45, 9.5 + swayY, 22.8);
      animTargets.airshipGroup.rotation.set(pitchX, 0.55 + Math.sin(t * 0.25) * 0.04, rollZ);

      for (const prop of animTargets.propellers) {
        prop.rotation.z = t * 14.0;
      }

      animTargets.airshipGroup.updateMatrixWorld(true);
      for (const ml of animTargets.mooringLines) {
        const shipPt = ml.shipLocalOffset.clone().applyMatrix4(animTargets.airshipGroup.matrix);
        // Since both are in pierGroup local space:
        const start = ml.anchorLocal;
        const delta = new THREE.Vector3().subVectors(shipPt, start);
        const len = delta.length();
        ml.mesh.position.copy(start).addScaledVector(delta, 0.5);
        ml.mesh.scale.set(1, len, 1);
        ml.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
      }
    }

    // Dock crane hoisting/lowering crate (occasional event)
    if (animTargets.craneBoom) {
      const drop = events.craneDrop; // 0 (raised) -> 1 (lowered)
      animTargets.craneBoom.rotation.y = Math.sin(drop * Math.PI) * 0.48;
      const cableLen = 1.6 + drop * 3.8;
      animTargets.craneCable.scale.set(1, cableLen, 1);
      animTargets.craneCable.position.set(0, 2.35 - cableLen * 0.5, 5.6);
      animTargets.craneCrate.position.set(0, 2.35 - cableLen - 0.75, 5.6);
    }

    // Bell Tower bell swing (gentle ambient + strong chime during bell event)
    if (animTargets.bellTowerBell) {
      const swing = Math.sin(t * 4.5) * (0.04 + events.bellSwing * 0.55);
      animTargets.bellTowerBell.rotation.z = swing;
    }

    // Lighthouse volumetric beam rotation sweeping across cloud sea
    if (animTargets.lighthouseBeamGroup) {
      animTargets.lighthouseBeamGroup.rotation.y = t * 0.38;
    }

    // Clothesline & foliage wind sway
    for (const c of animTargets.clothesItems) {
      c.rotation.x = 0.15 + Math.sin(t * 2.8 + c.userData.phase) * (0.14 + events.windWave * 0.25);
    }
    for (const f of animTargets.foliage) {
      f.rotation.z = Math.sin(t * 1.4 + f.userData.phase) * (0.05 + events.windWave * 0.08);
    }

    // Tiny floating islets slow bobbing
    for (const isl of animTargets.tinyIslets) {
      isl.position.y = isl.userData.baseY + Math.sin(t * 0.48 + isl.userData.phase) * 0.9;
      isl.rotation.y = Math.sin(t * 0.12 + isl.userData.phase) * 0.1;
    }
  }

  return { group, update };
}

function buildIslandRockBase(mats, radius, depth, seed, hasCrystals) {
  const g = new THREE.Group();
  const rng = createRng(seed);

  // Deck rim top
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.98, 1.4, 24), mats.warmStone);
  topCap.position.y = -0.7;
  topCap.receiveShadow = true;
  topCap.castShadow = true;
  g.add(topCap);

  // Inverted stratified craggy cone
  const coneGeo = new THREE.CylinderGeometry(radius * 0.98, 0.45, depth, 24, 12, false);
  coneGeo.translate(0, -depth * 0.5 - 1.2, 0);
  const pos = coneGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cTop = new THREE.Color(PALETTE.rockTop);
  const cBot = new THREE.Color(PALETTE.rockBase);
  const cMoss = new THREE.Color(PALETTE.moss);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const d = Math.min(Math.max((-vy - 1.2) / depth, 0), 1);
    const n = fbm2D(vx * 0.12 + seed * 0.01, vz * 0.12 + vy * 0.1, 3) - 0.5;
    const strata = Math.sin(vy * 0.65) * 0.5;
    const mult = 1.0 + (n * 0.34 + strata * 0.08) * Math.sin(d * Math.PI);
    pos.setX(i, vx * mult);
    pos.setZ(i, vz * mult);

    tmp.copy(cTop).lerp(cBot, d);
    tmp.lerp(cMoss, Math.max(0, 1 - d * 2.4) * 0.48);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  coneGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  coneGeo.computeVertexNormals();

  const cone = new THREE.Mesh(coneGeo, mats.rock);
  cone.castShadow = true;
  cone.receiveShadow = true;
  g.add(cone);

  // Hanging vines around rim & root tendrils/small crystals at bottom tip
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rng() * 0.3;
    const len = 2.5 + rng() * 4.5;
    const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.04, len, 5), mats.olive);
    vine.position.set(Math.sin(a) * (radius * 0.94), -1.5 - len * 0.5, Math.cos(a) * (radius * 0.94));
    g.add(vine);
  }

  if (hasCrystals) {
    for (let k = 0; k < 3; k++) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.45 + rng() * 0.3, 2.8 + rng() * 2.2, 6), mats.crystal);
      shard.rotation.x = Math.PI + (rng() - 0.5) * 0.45;
      shard.rotation.z = (rng() - 0.5) * 0.45;
      shard.position.set((rng() - 0.5) * 1.4, -depth - 1.8, (rng() - 0.5) * 1.4);
      g.add(shard);
    }
  } else {
    const root = new THREE.Mesh(new THREE.ConeGeometry(0.55, 4.2, 6), mats.woodDark);
    root.rotation.x = Math.PI + 0.15;
    root.position.y = -depth - 2.0;
    g.add(root);
  }

  return g;
}

function buildAirship(mats) {
  const g = new THREE.Group();

  // Ribbed patched gas envelope (stretched ellipsoid with longitudinal ribs)
  const hullGeo = new THREE.SphereGeometry(4.2, 24, 16);
  hullGeo.scale(0.95, 0.92, 2.45);
  const hull = new THREE.Mesh(hullGeo, mats.envelope);
  hull.castShadow = true;
  g.add(hull);

  // External skeleton rib rings around gas bag
  for (const rz of [-6.0, -3.0, 0, 3.0, 6.0]) {
    const scaleR = Math.sqrt(Math.max(0.1, 1 - (rz / 10.2) ** 2)) * 4.05;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(scaleR, 0.12, 6, 20), mats.woodDark);
    rib.position.z = rz;
    g.add(rib);
  }

  // Tail stabilizer fins & rudder
  const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.6, 3.2), mats.bannerRed);
  vFin.position.set(0, 1.1, -9.2);
  g.add(vFin);
  const hFin = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 2.8), mats.bannerBlue);
  hFin.position.set(0, 0, -9.2);
  g.add(hFin);

  // Gondola suspended beneath with rigging cables, portholes, and twin spinning propellers
  const gondola = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.1, 7.6), mats.wood);
  gondola.position.set(0, -4.6, 0.5);
  gondola.castShadow = true;
  g.add(gondola);

  const keel = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.6, 8.2), mats.woodDark);
  keel.position.set(0, -5.7, 0.5);
  g.add(keel);

  // Glowing portholes along gondola flanks
  for (const pz of [-1.8, 0.5, 2.8]) {
    for (const px of [-1.34, 1.34]) {
      const port = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 10), mats.lampGlow);
      port.rotation.z = Math.PI / 2;
      port.position.set(px, -4.5, pz);
      g.add(port);
    }
  }

  // Suspension cables from envelope to gondola
  for (const px of [-1.1, 1.1]) {
    for (const pz of [-2.4, 0.5, 3.4]) {
      const sling = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 5), mats.iron);
      sling.position.set(px * 1.4, -2.9, pz);
      sling.rotation.z = px * 0.25;
      g.add(sling);
    }
  }

  // Twin side propellers
  const propellers = [];
  for (const px of [-1.85, 1.85]) {
    const outrigger = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.24, 0.24), mats.iron);
    outrigger.position.set(px * 0.78, -4.5, -1.2);
    g.add(outrigger);

    const propPivot = new THREE.Group();
    propPivot.position.set(px, -4.5, -1.5);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.9, 0.06), mats.woodDark);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 0.06), mats.woodDark);
    propPivot.add(blade1, blade2);
    g.add(propPivot);
    propellers.push(propPivot);
  }

  return { group: g, propellers };
}
