import * as THREE from 'three';
import { SATELLITES, SATELLITE_LIST, ROCK_ISLETS } from '../config/layout.js';
import { createRng } from '../core/prng.js';
import {
  buildInvertedRockGeometry,
  buildCrystalCluster,
  buildCypressTree,
  buildOliveTree,
  buildFlag,
  buildLampPost,
  buildPointedArchMesh,
} from '../core/geometryHelpers.js';

/**
 * Shared floating-island rock base + mossy turf top + hanging vines + underside crystals or roots.
 */
function buildSatelliteBase(sat, materials, rng, { hasCrystal = true, grassTop = true } = {}) {
  const g = new THREE.Group();
  g.position.copy(sat.position);

  const rockGeo = buildInvertedRockGeometry({
    topRadius: sat.radius,
    depth: sat.rockDepth,
    radialSegments: 40,
    heightSegments: 16,
    seedOffset: 15 + sat.hour * 3.7,
    flatTopRim: true,
  });
  const rock = new THREE.Mesh(rockGeo, materials.rock);
  rock.castShadow = true;
  rock.receiveShadow = true;
  g.add(rock);

  // Subtle paved/turf upper rim cap
  const topCap = new THREE.Mesh(
    new THREE.CylinderGeometry(sat.radius - 0.6, sat.radius - 0.3, 0.5, 32),
    grassTop ? materials.grass : materials.cobble
  );
  topCap.position.y = 0.15;
  topCap.receiveShadow = true;
  g.add(topCap);

  // Hanging moss/vine strips around rim
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + rng() * 0.25;
    const len = 3.0 + rng() * 5.2;
    const vine = new THREE.Mesh(new THREE.PlaneGeometry(0.75, len), materials.vineLeaf);
    vine.position.set(Math.cos(a) * (sat.radius - 0.2), -len * 0.5, Math.sin(a) * (sat.radius - 0.2));
    vine.lookAt(Math.cos(a) * (sat.radius + 10), -len * 0.5, Math.sin(a) * (sat.radius + 10));
    g.add(vine);
  }

  // Underside glowing crystal cluster OR gnarled hanging roots
  if (hasCrystal) {
    const cl = buildCrystalCluster(materials, {
      count: 6,
      maxLen: 7.2,
      radius: 0.9,
      seed: Math.round(sat.hour * 100),
    });
    cl.position.y = -sat.rockDepth + 1.5;
    cl.rotation.x = Math.PI;
    g.add(cl);
  } else {
    for (let r = 0; r < 5; r++) {
      const a = (r / 5) * Math.PI * 2;
      const rc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 2.2, -sat.rockDepth * 0.68, Math.sin(a) * 2.2),
        new THREE.Vector3(Math.cos(a + 0.4) * 1.4, -sat.rockDepth * 0.92, Math.sin(a + 0.4) * 1.4),
        new THREE.Vector3(Math.cos(a - 0.2) * 0.6, -sat.rockDepth - 5.5, Math.sin(a - 0.2) * 0.6),
      ]);
      const root = new THREE.Mesh(new THREE.TubeGeometry(rc, 12, 0.26, 5, false), materials.darkWood);
      g.add(root);
    }
  }

  return g;
}

function buildGableRoof(width, height, length, material) {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.5, 0);
  shape.lineTo(width * 0.5, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
  geo.translate(0, 0, -length * 0.5);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * 8.1 Airship Port Island (飞艇港岛): wooden pier, bollards, ropes, crates, barrels,
 * animated jib crane hoisting a crate, mooring tower, moored ribbed/patched airship
 * with flexing mooring cable & spinning propellers, warehouse, and signal flags!
 */
function buildAirshipPort(sat, materials, rng) {
  const g = buildSatelliteBase(sat, materials, rng, { hasCrystal: true, grassTop: false });

  // Orient local +Z outward toward open cloud sea (away from main island)
  const portContent = new THREE.Group();
  const outYaw = Math.atan2(-sat.dirToMain.x, -sat.dirToMain.z);
  portContent.rotation.y = outYaw;
  g.add(portContent);

  // Cantilevered wooden pier extending outward over the cloud sea
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.6, 17.5), materials.wood);
  pierDeck.position.set(0, 0.75, 13.5);
  pierDeck.castShadow = true;
  pierDeck.receiveShadow = true;
  portContent.add(pierDeck);

  // Diagonal timber support pilings bracing the cantilevered pier into the cliff
  for (const sx of [-3.5, 0, 3.5]) {
    for (const pz of [9.5, 16.0]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.45, 9.5, 0.45), materials.darkWood);
      strut.position.set(sx, -3.2, pz - 2.5);
      strut.rotation.x = 0.62;
      portContent.add(strut);
    }
  }

  // Mooring bollards (缆桩), coiled ropes (绳卷), wooden cargo crates (货箱) & oak barrels (木桶)
  for (const [bx, bz] of [[-3.7, 9.5], [3.7, 9.5], [-3.7, 15.5], [3.7, 15.5], [-3.7, 21.0], [3.7, 21.0]]) {
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.85, 8), materials.darkIron);
    bollard.position.set(bx, 1.45, bz);
    portContent.add(bollard);
  }
  for (const [rx, rz] of [[-2.6, 12.2], [2.8, 17.6], [-2.5, 19.5]]) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.14, 6, 14), materials.rope);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(rx, 1.18, rz);
    portContent.add(coil);
  }
  for (const [cx, cz, s] of [[-2.4, 8.2, 1.25], [-1.0, 8.6, 1.0], [2.4, 11.2, 1.35], [2.8, 9.5, 0.95]]) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), materials.wood);
    crate.position.set(cx, 1.05 + s * 0.5, cz);
    crate.rotation.y = rng() * 0.5;
    crate.castShadow = true;
    portContent.add(crate);
  }
  for (const [bx, bz] of [[2.2, 13.4], [2.9, 14.0], [-2.8, 15.0]]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 1.05, 10), materials.darkWood);
    barrel.position.set(bx, 1.55, bz);
    barrel.castShadow = true;
    portContent.add(barrel);
  }

  // Pivoting Wooden Cargo Crane Boom (起重吊臂) with animated hoisting crate!
  const cranePivot = new THREE.Group();
  cranePivot.position.set(-2.5, 1.05, 17.5);
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.65, 6.2, 0.65), materials.darkWood);
  mast.position.y = 3.1;
  mast.castShadow = true;
  cranePivot.add(mast);

  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.45, 6.8), materials.wood);
  boom.position.set(0, 5.8, 2.2);
  boom.rotation.x = -0.45;
  boom.castShadow = true;
  cranePivot.add(boom);

  const cableMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6), materials.rope);
  cranePivot.add(cableMesh);

  const hangingCrate = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.35, 1.45), materials.wood);
  hangingCrate.castShadow = true;
  cranePivot.add(hangingCrate);
  portContent.add(cranePivot);

  // Stone & Timber Harbor Warehouse (仓库) with crisp extruded gable roof
  const wh = new THREE.Group();
  wh.position.set(-6.5, 0.4, -2.5);
  const whBody = new THREE.Mesh(new THREE.BoxGeometry(9.2, 5.2, 7.6), materials.creamStone);
  whBody.position.y = 2.6;
  whBody.castShadow = true;
  whBody.receiveShadow = true;
  wh.add(whBody);
  const whRoof = buildGableRoof(8.4, 3.2, 9.8, materials.copperRoof);
  whRoof.rotation.y = Math.PI / 2;
  whRoof.position.y = 5.2;
  wh.add(whRoof);
  const whDoor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, 0.3), materials.darkWood);
  whDoor.position.set(0, 1.8, 3.82);
  wh.add(whDoor);
  portContent.add(wh);

  // Tall Stone Mooring Tower (系泊塔) with brass mooring ring at top
  const tower = new THREE.Group();
  tower.position.set(6.2, 0.4, 8.2);
  const tShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 2.35, 15.5, 12), materials.whiteStone);
  tShaft.position.y = 7.75;
  tShaft.castShadow = true;
  tShaft.receiveShadow = true;
  tower.add(tShaft);
  const tDeck = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.1, 1.0, 12), materials.creamStone);
  tDeck.position.y = 15.6;
  tower.add(tDeck);
  const tCap = new THREE.Mesh(new THREE.ConeGeometry(2.3, 3.2, 12), materials.copperRoof);
  tCap.position.y = 17.7;
  tower.add(tCap);
  const mooringRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.14, 8, 16), materials.gold);
  mooringRing.position.set(1.6, 14.8, 1.4);
  mooringRing.rotation.y = Math.PI / 4;
  tower.add(mooringRing);
  portContent.add(tower);

  // Festive Signal Flags Line strung above the pier (码头上方信号旗)
  const flagLineCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-4.2, 7.6, 2.5),
    new THREE.Vector3(0.8, 8.8, 8.5),
    new THREE.Vector3(5.8, 14.2, 8.2)
  );
  const flagLineRope = new THREE.Mesh(new THREE.TubeGeometry(flagLineCurve, 14, 0.05, 5, false), materials.rope);
  portContent.add(flagLineRope);
  const sigMats = [materials.flagCrimson, materials.flagGold, materials.flagTeal, materials.flagCream, materials.flagBlue];
  for (let i = 1; i <= 7; i++) {
    const pt = flagLineCurve.getPointAt(i / 8);
    const pen = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.65, 3, 2), sigMats[i % sigMats.length]);
    pen.position.copy(pt).add(new THREE.Vector3(0, -0.38, 0));
    portContent.add(pen);
  }

  // MOORED AIRSHIP (飞艇 — ribbed patched envelope, gondola with portholes & spinning propellers, tail rudder)
  const airshipBasePos = new THREE.Vector3(16.5, 14.5, 19.2);
  const airshipGroup = new THREE.Group();
  airshipGroup.position.copy(airshipBasePos);
  airshipGroup.rotation.y = -0.68; // Nose angled cleanly toward mooring tower

  // Elongated hull envelope (nose at -Z, tail at +Z)
  const hull = new THREE.Mesh(new THREE.SphereGeometry(5.2, 24, 18), materials.airshipCanvas);
  hull.scale.set(0.88, 0.92, 2.35);
  hull.castShadow = true;
  hull.receiveShadow = true;
  airshipGroup.add(hull);

  // External structural skeleton ribs & longitudinal spines (骨架肋)!
  for (let r = -3; r <= 3; r++) {
    const z = r * 2.85;
    const radAtZ = Math.sqrt(Math.max(0.05, 1 - (z / 12.2) ** 2)) * 5.2;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(radAtZ * 0.91, 0.11, 6, 20), materials.bronze);
    rib.position.z = z;
    airshipGroup.add(rib);
  }

  // Brass nose cone & mooring eye
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.1, 10), materials.bronze);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -12.4;
  airshipGroup.add(nose);

  // Cruciform tail stabilizer fins & rudder (尾舵)
  const finMat = materials.flagTeal;
  const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 6.2, 4.2), finMat);
  vFin.position.set(0, 0.6, 10.6);
  airshipGroup.add(vFin);
  const hFin = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.18, 3.6), finMat);
  hFin.position.set(0, 0, 10.4);
  airshipGroup.add(hFin);

  // Suspended wooden-and-brass Gondola (吊舱) with glowing portholes & rotating propellers!
  const gondola = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.1, 7.6), materials.darkWood);
  gondola.position.set(0, -5.8, -0.6);
  gondola.castShadow = true;
  airshipGroup.add(gondola);

  // Suspension cables between hull & gondola
  for (const gx of [-1.2, 1.2]) {
    for (const gz of [-3.4, 0, 2.4]) {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 5), materials.rope);
      cable.position.set(gx * 1.15, -4.1, gz);
      cable.rotation.z = gx > 0 ? 0.28 : -0.28;
      airshipGroup.add(cable);
    }
  }

  // Glowing round portholes along gondola sides (舷窗)
  for (const sx of [-1.34, 1.34]) {
    for (const pz of [-2.4, -0.6, 1.2]) {
      const port = new THREE.Mesh(new THREE.CircleGeometry(0.36, 10), materials.windowWarm);
      port.position.set(sx, -5.65, pz);
      port.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      airshipGroup.add(port);
    }
  }

  // Side-mounted rotating wooden/brass Propellers (螺旋桨)
  const propellers = [];
  for (const sx of [-2.15, 2.15]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 0.22), materials.bronze);
    strut.position.set(sx * 0.72, -5.7, 1.6);
    airshipGroup.add(strut);

    const prop = new THREE.Group();
    prop.position.set(sx, -5.7, 1.85);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.45, 8), materials.gold);
    hub.rotation.x = Math.PI / 2;
    prop.add(hub);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.45, 0.06), materials.wood);
      blade.rotation.z = (b / 3) * Math.PI * 2;
      blade.position.set(Math.sin(-blade.rotation.z) * 0.72, Math.cos(blade.rotation.z) * 0.72, 0.1);
      prop.add(blade);
    }
    airshipGroup.add(prop);
    propellers.push(prop);
  }
  portContent.add(airshipGroup);

  // Dynamic Mooring Cable (系泊缆 — redrawn cleanly as a Line/Tube between tower ring & airship nose!)
  const mooringCableGeo = new THREE.BufferGeometry();
  const cableSegments = 16;
  const cablePositions = new Float32Array((cableSegments + 1) * 3);
  mooringCableGeo.setAttribute('position', new THREE.BufferAttribute(cablePositions, 3));
  const mooringCableLine = new THREE.Line(
    mooringCableGeo,
    new THREE.LineBasicMaterial({ color: 0x4b3b2b })
  );
  portContent.add(mooringCableLine);
  const towerAnchorLocal = new THREE.Vector3(7.8, 15.2, 9.6);

  return {
    group: g,
    airshipRig: {
      portContent,
      airshipGroup,
      airshipBasePos,
      propellers,
      mooringCableGeo,
      towerAnchorLocal,
      cableSegments,
    },
    craneRig: {
      cranePivot,
      cableMesh,
      hangingCrate,
    },
  };
}

/**
 * 8.2 Bell Tower Island (钟塔岛): monumental square stone bell tower with 4 clock faces,
 * open pointed-arch belfry with large swinging bronze bell, verdigris spire & weathervane,
 * plus small gatehouse where the Suspension Bridge anchors!
 */
function buildBellTowerIsland(sat, materials, rng) {
  const g = buildSatelliteBase(sat, materials, rng, { hasCrystal: true, grassTop: true });

  const towardMainYaw = Math.atan2(sat.dirToMain.x, sat.dirToMain.z);
  const content = new THREE.Group();
  content.rotation.y = towardMainYaw;
  g.add(content);

  // Monumental Square Stone Bell Tower (height ~30m, matching Cathedral Terrace level!)
  const tower = new THREE.Group();
  tower.position.set(0, 0.3, -2.2);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.8, 4.8, 8.8), materials.creamStone);
  plinth.position.y = 2.4;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  tower.add(plinth);

  const shaft = new THREE.Mesh(new THREE.BoxGeometry(7.2, 14.5, 7.2), materials.whiteStone);
  shaft.position.y = 4.8 + 7.25;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  tower.add(shaft);

  // Corner pilasters & horizontal stringcourses
  for (const px of [-3.55, 3.55]) {
    for (const pz of [-3.55, 3.55]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.85, 14.8, 0.85), materials.creamStone);
      pil.position.set(px, 12.1, pz);
      tower.add(pil);
    }
  }
  const midBand = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.65, 7.8), materials.creamStone);
  midBand.position.y = 12.0;
  tower.add(midBand);

  // 4 Grand Clock Faces (四面大钟面)
  const clockGeo = new THREE.CircleGeometry(2.25, 24);
  for (const [cx, cz, ry] of [
    [0, 3.68, 0],
    [0, -3.68, Math.PI],
    [3.68, 0, Math.PI / 2],
    [-3.68, 0, -Math.PI / 2],
  ]) {
    const face = new THREE.Mesh(clockGeo, materials.clockFace);
    face.position.set(cx, 15.8, cz);
    face.rotation.y = ry;
    tower.add(face);
  }

  // Open Pointed-Arch Belfry Chamber (钟室开尖拱窗) with visible swinging Bronze Bell!
  const belfryY = 19.3;
  const bFloor = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.85, 8.2), materials.creamStone);
  bFloor.position.y = belfryY;
  tower.add(bFloor);

  for (const [ax, az, ry] of [
    [0, 3.1, 0],
    [0, -3.1, Math.PI],
    [3.1, 0, Math.PI / 2],
    [-3.1, 0, -Math.PI / 2],
  ]) {
    const arch = buildPointedArchMesh({
      width: 4.1,
      height: 5.5,
      thickness: 0.95,
      depth: 0.95,
      material: materials.whiteStone,
    });
    arch.position.set(ax, belfryY + 0.4, az);
    arch.rotation.y = ry;
    tower.add(arch);
  }

  const bRoofBase = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.85, 8.0), materials.creamStone);
  bRoofBase.position.y = belfryY + 6.45;
  tower.add(bRoofBase);

  // Swinging Bronze Bell Pivot inside belfry!
  const bellPivot = new THREE.Group();
  bellPivot.position.set(0, belfryY + 5.6, 0);
  const yoke = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.45, 0.45), materials.darkWood);
  bellPivot.add(yoke);
  const bellBody = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.55, 2.4, 16), materials.bronze);
  bellBody.position.y = -1.65;
  bellBody.castShadow = true;
  bellPivot.add(bellBody);
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), materials.gold);
  clapper.position.y = -2.85;
  bellPivot.add(clapper);
  tower.add(bellPivot);

  // Subtle acoustic golden shimmer ring visible when bell tolls!
  const chimeRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.2, 0.14, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0xffe296, transparent: true, opacity: 0.0 })
  );
  chimeRing.rotation.x = Math.PI / 2;
  chimeRing.position.y = belfryY + 3.2;
  tower.add(chimeRing);

  // Verdigris Spire + Spinning Iron Weathervane (铜绿尖顶与风向标)
  const spire = new THREE.Mesh(new THREE.ConeGeometry(4.8, 9.8, 4), materials.copperRoof);
  spire.rotation.y = Math.PI / 4;
  spire.position.y = belfryY + 6.8 + 4.9;
  spire.castShadow = true;
  tower.add(spire);

  const weathervane = new THREE.Group();
  weathervane.position.y = belfryY + 16.8;
  const vPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.0, 6), materials.gold);
  vPole.position.y = 1.4;
  weathervane.add(vPole);
  const vArrow = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 0.08), materials.gold);
  vArrow.position.y = 2.4;
  weathervane.add(vArrow);
  tower.add(weathervane);

  content.add(tower);

  // Small Stone Gatehouse at tower foot where the Suspension Bridge begins!
  const gatehouse = new THREE.Group();
  gatehouse.position.set(0, 0.3, 9.8);
  const ghArch = buildPointedArchMesh({
    width: 3.6,
    height: 4.5,
    thickness: 0.8,
    depth: 2.8,
    material: materials.whiteStone,
  });
  gatehouse.add(ghArch);
  const ghRoof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 2.2, 4), materials.copperRoof);
  ghRoof.rotation.y = Math.PI / 4;
  ghRoof.position.y = 6.5;
  gatehouse.add(ghRoof);
  content.add(gatehouse);

  // Flanking cypress trees
  for (const [tx, tz] of [[-7.2, 4.5], [7.2, 4.5], [-6.8, -6.5], [6.8, -6.5]]) {
    const cyp = buildCypressTree(materials, 5.2, rng);
    cyp.position.set(tx, 0.3, tz);
    content.add(cyp);
  }

  return {
    group: g,
    bellRig: { bellPivot, weathervane, chimeRing },
  };
}

/**
 * 8.3 Monastery Island (修道院岛): small chapel, miniature bell tower, enclosed cloister courtyard
 * with stone well, terraced contour vineyards with grape trellises, and lower wine press house!
 */
function buildMonasteryIsland(sat, materials, rng) {
  const g = buildSatelliteBase(sat, materials, rng, { hasCrystal: false, grassTop: true });
  const swayVines = [];

  // Monastery Complex on the upper half (-Z local)
  const mon = new THREE.Group();
  mon.position.set(-2.5, 0.35, -3.2);

  // Enclosed Cloister Courtyard & Stone Well (回廊院与水井)
  const yard = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.35, 9.6), materials.creamStone);
  yard.receiveShadow = true;
  mon.add(yard);
  const lawn = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.42, 5.6), materials.grass);
  mon.add(lawn);

  // 4 low arched cloister walls around courtyard
  for (const [cx, cz, w, d] of [
    [0, -4.1, 9.4, 1.5],
    [0, 4.1, 9.4, 1.5],
    [-4.1, 0, 1.5, 7.2],
    [4.1, 0, 1.5, 7.2],
  ]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 2.8, d), materials.whiteStone);
    wall.position.set(cx, 1.4, cz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    mon.add(wall);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.65, d + 0.3), materials.terracottaRoof);
    roof.position.set(cx, 3.05, cz);
    mon.add(roof);
  }

  // Central Stone Well with wooden bucket gantry (院中水井)
  const well = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.92, 1.05, 12), materials.whiteStone);
  well.position.y = 0.6;
  mon.add(well);
  const wellWater = new THREE.Mesh(new THREE.CircleGeometry(0.66, 12), materials.waterCalm);
  wellWater.rotation.x = -Math.PI / 2;
  wellWater.position.y = 1.0;
  mon.add(wellWater);
  for (const px of [-0.72, 0.72]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.6, 0.14), materials.darkWood);
    p.position.set(px, 1.7, 0);
    mon.add(p);
  }
  const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.85, 4), materials.terracottaRoof);
  wellRoof.rotation.y = Math.PI / 4;
  wellRoof.position.y = 2.8;
  mon.add(wellRoof);

  // Small Chapel (小礼拜堂) + Monastery Bell Tower
  const chapel = new THREE.Mesh(new THREE.BoxGeometry(5.8, 5.4, 9.8), materials.whiteStone);
  chapel.position.set(-6.5, 2.7, -0.4);
  chapel.castShadow = true;
  chapel.receiveShadow = true;
  mon.add(chapel);
  const chRoof = buildGableRoof(6.5, 3.1, 10.4, materials.copperRoof);
  chRoof.position.set(-6.5, 5.4, -0.4);
  mon.add(chRoof);

  const mTower = new THREE.Mesh(new THREE.BoxGeometry(2.8, 10.6, 2.8), materials.whiteStone);
  mTower.position.set(-6.5, 5.3, -5.6);
  mTower.castShadow = true;
  mon.add(mTower);
  const mSpire = new THREE.Mesh(new THREE.ConeGeometry(2.1, 4.4, 4), materials.copperRoof);
  mSpire.rotation.y = Math.PI / 4;
  mSpire.position.set(-6.5, 12.8, -5.6);
  mon.add(mSpire);

  g.add(mon);

  // Terraced Hillside Vineyards (阶梯式葡萄园) with contour rows of wooden trellises & grapes!
  const grapeMat = new THREE.MeshPhongMaterial({ color: 0x5c2f74, shininess: 20 });
  for (let tier = 0; tier < 3; tier++) {
    const ty = 0.2 - tier * 1.15;
    const tr = 11.0 + tier * 2.2;
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(tr, tr + 0.3, 1.25, 18, 1, false, -0.35, Math.PI * 0.72),
      materials.creamStone
    );
    wall.position.set(1.5, ty - 0.5, 2.5);
    g.add(wall);

    // Rows of vineyard trellises following contour arc
    const vinesOnTier = 5 + tier * 2;
    for (let v = 0; v < vinesOnTier; v++) {
      const a = -0.22 + (v / (vinesOnTier - 1)) * (Math.PI * 0.62);
      const vx = 1.5 + Math.sin(a) * (tr - 1.1);
      const vz = 2.5 + Math.cos(a) * (tr - 1.1);
      const trellis = new THREE.Group();
      trellis.position.set(vx, ty + 0.2, vz);
      trellis.rotation.y = a;

      for (const sx of [-0.9, 0.9]) {
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 5), materials.darkWood);
        stake.position.set(sx, 0.75, 0);
        trellis.add(stake);
      }
      const foliage = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.95, 0.45), materials.vineLeaf);
      foliage.position.y = 1.15;
      foliage.castShadow = true;
      trellis.add(foliage);

      // Tiny hanging purple grape clusters
      for (const gx of [-0.55, 0.15, 0.65]) {
        const grape = new THREE.Mesh(new THREE.SphereGeometry(0.14, 5, 5), grapeMat);
        grape.position.set(gx, 0.78, 0.24);
        trellis.add(grape);
      }

      g.add(trellis);
      swayVines.push({ group: foliage, phase: rng() * 6.28 });
    }
  }

  // Rustic Stone Wine Press House at bottom of vineyard slope (坡下压榨房)
  const press = new THREE.Group();
  press.position.set(9.5, -1.5, 6.2);
  press.rotation.y = 0.6;
  const pBody = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.2, 3.8), materials.creamStone);
  pBody.position.y = 1.6;
  pBody.castShadow = true;
  press.add(pBody);
  const pRoof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.8, 4), materials.terracottaRoof);
  pRoof.rotation.y = Math.PI / 4;
  pRoof.position.y = 4.1;
  press.add(pRoof);
  // Oak wine barrels stacked outside press house
  for (const bx of [-1.4, -0.5, 0.4]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.9, 8), materials.darkWood);
    bar.position.set(bx, 0.45, 2.3);
    press.add(bar);
  }
  g.add(press);

  // Cypress trees framing the monastery
  for (const [cx, cz] of [[-11.2, -5.5], [-10.5, 3.5], [2.5, -10.5]]) {
    const cyp = buildCypressTree(materials, 5.5, rng);
    cyp.position.set(cx, 0.3, cz);
    g.add(cyp);
  }

  return { group: g, swayVines };
}

/**
 * 8.4 Waterwheel Island (水车岛 — HIGHEST satellite island at Y = 23):
 * Giant rotating wooden waterwheel spilling animated water droplets from its bucket paddles,
 * circular stone reservoir, small stone/timber pump house, feeding straight into the Aqueduct!
 */
function buildWaterwheelIsland(sat, materials, rng) {
  const g = buildSatelliteBase(sat, materials, rng, { hasCrystal: true, grassTop: true });

  const towardMainYaw = Math.atan2(sat.dirToMain.x, sat.dirToMain.z);
  const content = new THREE.Group();
  content.rotation.y = towardMainYaw;
  g.add(content);

  // Elevated Circular Stone Reservoir (圆形石砌蓄水池) at local (0, 2.5, 4.5) -> aqueduct headworks!
  const resR = 5.6;
  const resH = 3.2;
  const resWall = new THREE.Mesh(new THREE.CylinderGeometry(resR, resR + 0.5, resH, 24), materials.whiteStone);
  resWall.position.set(0, resH * 0.5, 4.2);
  resWall.castShadow = true;
  resWall.receiveShadow = true;
  content.add(resWall);

  const resCoping = new THREE.Mesh(new THREE.TorusGeometry(resR, 0.36, 8, 24), materials.creamStone);
  resCoping.rotation.x = Math.PI / 2;
  resCoping.position.set(0, resH + 0.1, 4.2);
  content.add(resCoping);

  const resWater = new THREE.Mesh(new THREE.CircleGeometry(resR - 0.35, 24), materials.waterCalm);
  resWater.rotation.x = -Math.PI / 2;
  resWater.position.set(0, resH - 0.12, 4.2);
  content.add(resWater);

  // Stone & Timber Pump House (小泵房) flanking the reservoir & wheel
  const ph = new THREE.Group();
  ph.position.set(-7.2, 0.3, -1.8);
  const phBody = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.8, 6.2), materials.creamStone);
  phBody.position.y = 2.4;
  phBody.castShadow = true;
  phBody.receiveShadow = true;
  ph.add(phBody);
  const phRoof = buildGableRoof(6.3, 2.8, 6.8, materials.copperRoof);
  phRoof.position.y = 4.8;
  ph.add(phRoof);
  const phPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 6.8, 8), materials.bronze);
  phPipe.rotation.z = Math.PI / 2;
  phPipe.position.set(4.2, 3.2, 2.2);
  ph.add(phPipe);
  content.add(ph);

  // Timber aqueduct feeder chute catching water poured from the crest of the Giant Waterwheel!
  const chute = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.75, 7.2), materials.wood);
  chute.position.set(4.0, 4.6, 1.2);
  chute.rotation.x = 0.22;
  chute.rotation.y = -0.35;
  content.add(chute);
  const chuteWater = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 7.0), materials.waterFast);
  chuteWater.rotation.x = -Math.PI / 2 + 0.22;
  chuteWater.rotation.z = 0.35;
  chuteWater.position.set(4.0, 5.02, 1.2);
  content.add(chuteWater);

  // GIANT ROTATING WOODEN WATERWHEEL (大水车: wooden spokes, outer rims, water bucket paddles!)
  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(6.2, 5.8, -2.5);

  const wheelR = 6.8;
  // Twin wooden circular rims
  for (const wx of [-1.15, 1.15]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(wheelR, 0.32, 8, 28), materials.wood);
    rim.rotation.y = Math.PI / 2;
    rim.position.x = wx;
    rim.castShadow = true;
    wheelPivot.add(rim);

    const innerRim = new THREE.Mesh(new THREE.TorusGeometry(wheelR * 0.56, 0.22, 6, 20), materials.darkWood);
    innerRim.rotation.y = Math.PI / 2;
    innerRim.position.x = wx;
    wheelPivot.add(innerRim);
  }

  // Heavy central iron-banded axle hub & wooden support trestles
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 5.2, 12), materials.darkIron);
  axle.rotation.z = Math.PI / 2;
  wheelPivot.add(axle);

  // Radial timber spokes + 16 angled water-scooping bucket paddles (斗板)
  const paddleCount = 16;
  for (let i = 0; i < paddleCount; i++) {
    const a = (i / paddleCount) * Math.PI * 2;
    if (i % 2 === 0) {
      for (const wx of [-1.05, 1.05]) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.24, wheelR * 2, 0.32), materials.darkWood);
        spoke.position.x = wx;
        spoke.rotation.x = a;
        wheelPivot.add(spoke);
      }
    }
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.24, 1.25), materials.wood);
    paddle.position.set(0, Math.sin(a) * wheelR, Math.cos(a) * wheelR);
    paddle.rotation.x = -a + 0.45;
    paddle.castShadow = true;
    wheelPivot.add(paddle);
  }
  content.add(wheelPivot);

  // Stone A-frame axle piers supporting the giant waterwheel
  for (const wx of [3.9, 8.5]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7.6, 2.6), materials.whiteStone);
    pier.position.set(wx, 3.4, -2.5);
    pier.castShadow = true;
    content.add(pier);
  }

  // Lower spring basin directly under waterwheel
  const lowerPool = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 0.8, 16), materials.waterCalm);
  lowerPool.position.set(6.2, -0.2, -2.5);
  content.add(lowerPool);

  // Animated water droplets spilling from the rising/cresting bucket paddles!
  const dropGeo = new THREE.SphereGeometry(0.18, 5, 5);
  const dropMat = new THREE.MeshBasicMaterial({ color: 0xe3f7ff, transparent: true, opacity: 0.82 });
  const wheelDrops = [];
  for (let d = 0; d < 28; d++) {
    const dm = new THREE.Mesh(dropGeo, dropMat);
    content.add(dm);
    wheelDrops.push({
      mesh: dm,
      slot: d % paddleCount,
      fallPhase: (d / 28),
      xOff: (rng() - 0.5) * 1.9,
    });
  }

  return {
    group: g,
    waterwheelRig: {
      wheelPivot,
      wheelR,
      wheelDrops,
      wheelCenter: new THREE.Vector3(6.2, 5.8, -2.5),
    },
  };
}

/**
 * 8.5 Lighthouse Island (灯塔岛 — LOWEST & FARTHEST):
 * Slender tall banded lighthouse with glass lantern room, copper dome, sweeping golden volumetric
 * light beam across the cloud sea, keeper's cottage, leaning wooden ladder, and fluttering laundry!
 */
function buildLighthouseIsland(sat, materials, textures, rng) {
  const g = buildSatelliteBase(sat, materials, rng, { hasCrystal: true, grassTop: true });

  // Tall Slender Banded Lighthouse Tower (height ~28.5m)
  const lh = new THREE.Group();
  lh.position.set(1.5, 0.3, 1.5);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.3, 3.6, 20), materials.whiteStone);
  base.position.y = 1.8;
  base.castShadow = true;
  base.receiveShadow = true;
  lh.add(base);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 3.45, 20.5, 20), materials.lighthouseStripe);
  shaft.position.y = 3.6 + 10.25;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  lh.add(shaft);

  // Cantilevered Observation Gallery + Iron Railing
  const galleryY = 24.2;
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 2.35, 1.0, 20), materials.creamStone);
  gallery.position.y = galleryY;
  lh.add(gallery);

  const rail = new THREE.Mesh(new THREE.TorusGeometry(3.0, 0.08, 6, 20), materials.darkIron);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = galleryY + 1.25;
  lh.add(rail);

  // Crystal Glass Lantern Room (玻璃灯室) + Glowing Beacon Core + Copper Dome
  const glassRoom = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 3.4, 16), materials.glassClear);
  glassRoom.position.y = galleryY + 2.1;
  lh.add(glassRoom);

  const beaconCore = new THREE.Mesh(new THREE.SphereGeometry(1.05, 16, 12), materials.lampGlow);
  beaconCore.position.y = galleryY + 2.1;
  lh.add(beaconCore);

  const beaconHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.softPuff,
      color: 0xffe49a,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  beaconHalo.position.y = galleryY + 2.1;
  beaconHalo.scale.set(16, 16, 1);
  lh.add(beaconHalo);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(2.25, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    materials.copperRoof
  );
  dome.position.y = galleryY + 3.75;
  dome.castShadow = true;
  lh.add(dome);

  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.18, 2.2, 6), materials.gold);
  finial.position.y = galleryY + 6.4;
  lh.add(finial);

  // Rotating Volumetric Lighthouse Light Beam sweeping across the cloud sea!
  const beamPivot = new THREE.Group();
  beamPivot.position.y = galleryY + 2.1;

  const beamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        float soft = pow(abs(dot(normalize(vNormalW), V)), 1.35);
        float fade = smoothstep(0.0, 0.14, 1.0 - vUv.y) * smoothstep(0.0, 0.85, vUv.y);
        vec3 col = vec3(1.0, 0.88, 0.52);
        gl_FragColor = vec4(col, soft * fade * 0.52);
      }
    `,
  });

  // Twin opposing volumetric cones (primary long sweeping beam + secondary back beam)
  const beamLen = 96;
  const beamGeo = new THREE.CylinderGeometry(1.2, 13.5, beamLen, 24, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  beamGeo.translate(0, 0, beamLen * 0.5);
  const beam1 = new THREE.Mesh(beamGeo, beamMat);
  beam1.rotation.x = 0.12; // Slightly angled downward toward the cloud sea
  beam1.renderOrder = 6;
  beamPivot.add(beam1);

  const beam2 = beam1.clone();
  beam2.rotation.y = Math.PI;
  beamPivot.add(beam2);

  lh.add(beamPivot);
  g.add(lh);

  // Keeper's Cottage (守塔人小屋) + Leaning Ladder (墙边靠着梯子) + Fluttering Laundry Line (门前晾着衣物)!
  const cot = new THREE.Group();
  cot.position.set(-5.2, 0.35, 4.4);
  cot.rotation.y = 0.38;

  const cBody = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.4, 4.2), materials.warmPlaster);
  cBody.position.y = 1.7;
  cBody.castShadow = true;
  cBody.receiveShadow = true;
  cot.add(cBody);

  const cRoof = new THREE.Mesh(new THREE.ConeGeometry(4.0, 2.2, 4), materials.terracottaRoof);
  cRoof.rotation.y = Math.PI / 4;
  cRoof.scale.set(1.15, 1.0, 0.92);
  cRoof.position.y = 4.4;
  cRoof.castShadow = true;
  cot.add(cRoof);

  const cWin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.0, 0.15), materials.windowWarm);
  cWin.position.set(1.1, 1.8, 2.15);
  cot.add(cWin);
  const cDoor = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.9, 0.15), materials.darkWood);
  cDoor.position.set(-0.8, 0.95, 2.15);
  cot.add(cDoor);

  // Wooden ladder leaning against cottage side wall!
  const ladder = new THREE.Group();
  ladder.position.set(2.95, 0, 0.3);
  ladder.rotation.z = 0.24;
  for (const lz of [-0.36, 0.36]) {
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 4.0, 0.1), materials.wood);
    railL.position.set(0, 2.0, lz);
    ladder.add(railL);
  }
  for (let r = 0; r < 7; r++) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.72), materials.wood);
    rung.position.set(0, 0.45 + r * 0.52, 0);
    ladder.add(rung);
  }
  cot.add(ladder);

  // Clothesline in front of cottage with fluttering hanging garments!
  for (const px of [-2.4, 2.4]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.4, 6), materials.darkWood);
    post.position.set(px, 1.2, 4.4);
    cot.add(post);
  }
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 4.8, 5), materials.rope);
  line.rotation.z = Math.PI / 2;
  line.position.set(0, 2.2, 4.4);
  cot.add(line);

  const clothMats = [materials.flagCream, materials.flagBlue, materials.flagCrimson, materials.flagGold];
  for (let c = 0; c < 4; c++) {
    const shirt = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.95, 4, 3), clothMats[c]);
    shirt.position.set(-1.5 + c * 1.0, 1.72, 4.4);
    cot.add(shirt);
  }

  g.add(cot);

  return {
    group: g,
    lighthouseRig: { beamPivot },
  };
}

/**
 * 8.6 Ruins Island (废墟岛): half-collapsed ancient temple with standing colonnade,
 * toppled column drums, fractured pediment & capitals in grass, wild trees/vines growing from cracks,
 * and wooden restoration scaffolding with tools & hoisted stone block!
 */
function buildRuinsIsland(sat, materials, rng) {
  const g = buildSatelliteBase(sat, materials, rng, { hasCrystal: false, grassTop: true });

  const temple = new THREE.Group();
  temple.position.set(0, 0.35, 0);
  temple.rotation.y = 0.42;

  // Stepped weathered stone stylobate platform
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(16.8 - s * 1.1, 0.55, 13.6 - s * 1.1),
      materials.weatheredStatue
    );
    step.position.y = s * 0.55 + 0.28;
    step.castShadow = true;
    step.receiveShadow = true;
    temple.add(step);
  }

  const floorY = 1.65;
  // Standing half of ancient colonnade (left & back side intact with architrave)
  const colPositions = [
    [-6.2, -4.5, 7.6], [-3.1, -4.5, 7.6], [0, -4.5, 7.6], [3.1, -4.5, 5.4], [6.2, -4.5, 2.2],
    [-6.2, -1.5, 7.6], [-6.2, 1.5, 7.6], [-6.2, 4.5, 7.6],
    [-3.1, 4.5, 6.2], [0, 4.5, 3.0], [6.2, 1.5, 1.8],
  ];
  for (const [cx, cz, ch] of colPositions) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.64, ch, 12), materials.weatheredStatue);
    col.position.set(cx, floorY + ch * 0.5, cz);
    col.castShadow = true;
    col.receiveShadow = true;
    temple.add(col);
    if (ch > 7.0) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.48, 1.5), materials.weatheredStatue);
      cap.position.set(cx, floorY + ch + 0.24, cz);
      temple.add(cap);
    }
  }

  // Remaining broken architrave beams spanning the intact standing columns
  const beamL = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.15, 10.6), materials.weatheredStatue);
  beamL.position.set(-6.2, floorY + 8.3, 0);
  beamL.castShadow = true;
  temple.add(beamL);
  const beamB = new THREE.Mesh(new THREE.BoxGeometry(7.8, 1.15, 1.65), materials.weatheredStatue);
  beamB.position.set(-3.1, floorY + 8.3, -4.5);
  beamB.castShadow = true;
  temple.add(beamB);

  // Toppled broken column drums, fractured pediment triangle & fallen capitals scattered on grass!
  for (const [fx, fz, rx, ry] of [[3.2, 3.5, Math.PI / 2, 0.45], [5.4, 5.2, Math.PI / 2, 1.2], [8.6, 2.8, Math.PI / 2, 2.1], [2.2, 7.8, Math.PI / 2, 0.8]]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 2.4, 12), materials.weatheredStatue);
    drum.position.set(fx, 0.9, fz);
    drum.rotation.set(rx, ry, 0.1);
    drum.castShadow = true;
    temple.add(drum);
  }
  // Fractured pediment slab lying tilted in grass
  const pedSlab = new THREE.Mesh(new THREE.ConeGeometry(3.4, 2.1, 3), materials.weatheredStatue);
  pedSlab.position.set(5.5, 1.0, -0.5);
  pedSlab.rotation.set(0.35, 0.8, 0.65);
  pedSlab.scale.set(1.2, 1.0, 0.32);
  pedSlab.castShadow = true;
  temple.add(pedSlab);

  // Wild olive trees & creeping vines sprouting right out of temple cracks!
  const ruinTree = buildOliveTree(materials, 1.15, rng);
  ruinTree.position.set(1.5, floorY, -1.2);
  temple.add(ruinTree);
  const ruinTree2 = buildOliveTree(materials, 0.85, rng);
  ruinTree2.position.set(-3.4, floorY, 1.8);
  temple.add(ruinTree2);

  // WOODEN RESTORATION SCAFFOLDING (修复用木脚手架) + Tools + Hoisted Carved Stone Block!
  const scaf = new THREE.Group();
  scaf.position.set(-8.6, 0.3, -0.5);

  for (const sx of [-1.2, 1.2]) {
    for (const sz of [-4.2, -1.4, 1.4, 4.2]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 9.6, 6), materials.wood);
      pole.position.set(sx, 4.8, sz);
      pole.castShadow = true;
      scaf.add(pole);
    }
  }
  // Multi-level wooden work walkways & diagonal cross-braces
  for (const ly of [3.2, 6.2, 8.8]) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 9.0), materials.wood);
    deck.position.set(0, ly, 0);
    deck.castShadow = true;
    scaf.add(deck);
  }
  // Mason's tool crate & wooden A-frame hoist lifting a carved stone block!
  const toolBox = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 0.7), materials.darkWood);
  toolBox.position.set(0, 6.65, 2.2);
  scaf.add(toolBox);

  const hoistBeam = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.26, 0.26), materials.darkWood);
  hoistBeam.position.set(1.0, 9.8, -1.4);
  scaf.add(hoistBeam);
  const hoistRope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 5), materials.rope);
  hoistRope.position.set(2.2, 8.2, -1.4);
  scaf.add(hoistRope);
  const hoistedStone = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.05, 1.25), materials.whiteStone);
  hoistedStone.position.set(2.2, 6.3, -1.4);
  hoistedStone.castShadow = true;
  scaf.add(hoistedStone);

  temple.add(scaf);
  g.add(temple);

  return { group: g };
}

/**
 * Builds the 4 scattered Floating Rock Islets (碎石小岛 — each with 1 tree or 1 small pavilion).
 */
function buildFloatingIslets(materials, rng) {
  const islets = [];
  const group = new THREE.Group();

  ROCK_ISLETS.forEach((it, idx) => {
    const ig = new THREE.Group();
    ig.position.copy(it.position);

    const rock = new THREE.Mesh(
      buildInvertedRockGeometry({
        topRadius: it.radius,
        depth: it.depth,
        radialSegments: 22,
        heightSegments: 10,
        seedOffset: 90 + idx * 13,
      }),
      materials.rock
    );
    rock.castShadow = true;
    rock.receiveShadow = true;
    ig.add(rock);

    const grassCap = new THREE.Mesh(new THREE.CylinderGeometry(it.radius - 0.3, it.radius - 0.1, 0.4, 18), materials.grass);
    grassCap.position.y = 0.15;
    ig.add(grassCap);

    if (it.feature === 'tree') {
      const tree = buildOliveTree(materials, 1.35, rng);
      tree.position.y = 0.3;
      ig.add(tree);
    } else {
      // Miniature Domed White-Stone Gazebo Pavilion (小亭)
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.6, 8), materials.whiteStone);
      base.position.y = 0.5;
      ig.add(base);
      for (let c = 0; c < 6; c++) {
        const a = (c / 6) * Math.PI * 2;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.2, 6), materials.whiteStone);
        col.position.set(Math.cos(a) * 2.0, 2.3, Math.sin(a) * 2.0);
        ig.add(col);
      }
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(2.25, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
        materials.copperRoof
      );
      dome.position.y = 3.85;
      ig.add(dome);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.1, 6), materials.gold);
      tip.position.y = 6.5;
      ig.add(tip);
    }

    group.add(ig);
    islets.push({
      mesh: ig,
      baseY: it.position.y,
      phase: idx * 1.65,
      bobAmp: 1.0 + (idx % 2) * 0.45,
      rotSpeed: (idx % 2 === 0 ? 1 : -1) * 0.032,
    });
  });

  return { group, islets };
}

export function buildSatelliteIslands(materials, textures) {
  const group = new THREE.Group();
  const rng = createRng(8081);

  const airship = buildAirshipPort(SATELLITES.airship, materials, rng);
  const bell = buildBellTowerIsland(SATELLITES.belltower, materials, rng);
  const monastery = buildMonasteryIsland(SATELLITES.monastery, materials, rng);
  const waterwheel = buildWaterwheelIsland(SATELLITES.waterwheel, materials, rng);
  const lighthouse = buildLighthouseIsland(SATELLITES.lighthouse, materials, textures, rng);
  const ruins = buildRuinsIsland(SATELLITES.ruins, materials, rng);
  const floatingIslets = buildFloatingIslets(materials, rng);

  group.add(
    airship.group,
    bell.group,
    monastery.group,
    waterwheel.group,
    lighthouse.group,
    ruins.group,
    floatingIslets.group
  );

  return {
    group,
    airshipRig: airship.airshipRig,
    craneRig: airship.craneRig,
    bellRig: bell.bellRig,
    waterwheelRig: waterwheel.waterwheelRig,
    lighthouseRig: lighthouse.lighthouseRig,
    swayVines: monastery.swayVines,
    islets: floatingIslets.islets,
  };
}
