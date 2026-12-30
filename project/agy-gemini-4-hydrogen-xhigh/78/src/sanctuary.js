import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAIN_ISLAND } from './config.js';

export function buildSanctuary(scene, mats) {
  const group = new THREE.Group();
  group.name = 'SanctuaryAndPlaza';

  const deckY = MAIN_ISLAND.sanctuaryDeckY; // 14.0

  // 1. Sanctuary Upper Terrace Platform (主殿台, solid white-stone podium down to Y = 0)
  const terraceBody = new THREE.Mesh(new THREE.BoxGeometry(41.0, deckY, 44.0), mats.warmStone);
  terraceBody.position.set(0, deckY * 0.5, -5.0);
  terraceBody.castShadow = true;
  terraceBody.receiveShadow = true;
  group.add(terraceBody);

  // Corner beveled buttress piers along Sanctuary terrace
  for (const sx of [-20.5, 20.5]) {
    for (const sz of [-27.0, -13.0, 2.0, 17.0]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, deckY + 0.6, 2.6), mats.whiteStone);
      pier.position.set(sx, deckY * 0.5 + 0.2, sz);
      pier.castShadow = true;
      group.add(pier);
    }
  }

  // Terrace cornice & perimeter balustrade (leave opening at front center for Grand Staircase)
  const topLip = new THREE.Mesh(new THREE.BoxGeometry(42.0, 0.7, 45.0), mats.whiteStone);
  topLip.position.set(0, deckY - 0.35, -5.0);
  topLip.receiveShadow = true;
  group.add(topLip);

  const railSpecs = [
    [-13.0, 17.1, 16.0, 0.45],
    [13.0, 17.1, 16.0, 0.45],
    [-20.6, -5.0, 0.45, 44.2],
    [20.6, -5.0, 0.45, 44.2],
    [0, -27.1, 41.2, 0.45],
  ];
  for (const [rx, rz, rw, rd] of railSpecs) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(rw, 1.0, rd), mats.whiteStone);
    rail.position.set(rx, deckY + 0.5, rz);
    rail.castShadow = true;
    group.add(rail);
  }

  // 2. Grand Ceremonial Staircase (大台阶: Y = 0..14 from Z = +31.5 to +17.0, 2 intermediate landings)
  const stairGroup = new THREE.Group();
  const totalSteps = 28;
  const startZ = 31.8;
  const endZ = 17.0;
  for (let i = 0; i < totalSteps; i++) {
    const f = i / (totalSteps - 1);
    // Pause slope slightly at two ceremonial rest landings (around f = 0.33 and f = 0.67)
    const stepY = (i + 1) * (deckY / totalSteps);
    const stepZ = THREE.MathUtils.lerp(startZ, endZ, f);
    const step = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.65, 0.95), mats.whiteStone);
    step.position.set(0, stepY - 0.3, stepZ);
    step.castShadow = true;
    step.receiveShadow = true;
    stairGroup.add(step);
  }
  // Solid substructure under staircase so there's no hollow underside
  const stairCore = new THREE.Mesh(new THREE.BoxGeometry(9.4, deckY * 0.52, 13.5), mats.warmStone);
  stairCore.position.set(0, deckY * 0.26, 23.6);
  stairCore.castShadow = true;
  stairCore.receiveShadow = true;
  stairGroup.add(stairCore);

  // Two distinct wider rest landings + flanking stepped cheek walls & lamp posts
  for (const [ly, lz] of [[4.7, 26.8], [9.4, 21.8]]) {
    const landing = new THREE.Mesh(new THREE.BoxGeometry(11.4, ly, 2.8), mats.whiteStone);
    landing.position.set(0, ly * 0.5, lz);
    landing.receiveShadow = true;
    stairGroup.add(landing);
  }
  for (const sx of [-5.2, 5.2]) {
    for (let k = 0; k < 4; k++) {
      const kf = k / 3;
      const py = kf * deckY;
      const pz = THREE.MathUtils.lerp(31.6, 17.2, kf);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.9), mats.whiteStone);
      post.position.set(sx, py + 0.9, pz);
      stairGroup.add(post);

      const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.8, 6), mats.iron);
      lampPole.position.set(sx, py + 2.6, pz);
      stairGroup.add(lampPole);
      const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), mats.lampGlow);
      lampBulb.position.set(sx, py + 3.55, pz);
      stairGroup.add(lampBulb);
    }
  }
  group.add(stairGroup);

  // 3. Ceremonial Plaza (礼仪广场: radial sunburst star paving + flanking statues on tall plinths)
  const plazaPad = new THREE.Mesh(new THREE.PlaneGeometry(24, 15.5), mats.plazaPaving);
  plazaPad.rotation.x = -Math.PI / 2;
  plazaPad.position.set(0, deckY + 0.04, 10.0);
  plazaPad.receiveShadow = true;
  group.add(plazaPad);

  const statueVariants = ['orb', 'scroll', 'sword', 'staff', 'lantern', 'wings'];
  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? -1 : 1;
    const rowIdx = i % 3;
    const sx = side * 9.8;
    const sz = 14.5 - rowIdx * 4.2;
    const st = buildPlazaStatue(mats, statueVariants[i], side);
    st.position.set(sx, deckY, sz);
    group.add(st);
  }

  // 4. Main Sanctuary (拜占庭 + 哥特主殿) centered around (0, 14, -10)
  const cath = new THREE.Group();
  cath.position.set(0, deckY, -10.0);

  // Main cruciform nave + crossing transept + apse
  const nave = new THREE.Mesh(new THREE.BoxGeometry(13.6, 17.5, 25.5), mats.whiteStone);
  nave.position.set(0, 8.75, 0);
  nave.castShadow = true;
  nave.receiveShadow = true;
  cath.add(nave);

  const naveRoof = new THREE.Mesh(new THREE.BoxGeometry(14.0, 1.4, 26.0), mats.copper);
  naveRoof.position.set(0, 18.1, 0);
  cath.add(naveRoof);

  const transept = new THREE.Mesh(new THREE.BoxGeometry(24.5, 16.5, 11.2), mats.whiteStone);
  transept.position.set(0, 8.25, -1.0);
  transept.castShadow = true;
  transept.receiveShadow = true;
  cath.add(transept);

  const transeptRoof = new THREE.Mesh(new THREE.BoxGeometry(25.0, 1.2, 11.6), mats.copper);
  transeptRoof.position.set(0, 17.0, -1.0);
  cath.add(transeptRoof);

  // Semicircular rear apse
  const apse = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.6, 14.5, 18), mats.whiteStone);
  apse.position.set(0, 7.25, -12.6);
  apse.castShadow = true;
  apse.receiveShadow = true;
  cath.add(apse);

  const apseDome = new THREE.Mesh(
    new THREE.SphereGeometry(6.4, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    mats.copper
  );
  apseDome.position.set(0, 14.5, -12.6);
  cath.add(apseDome);

  // Grand Front Portal (+Z face at Z = +12.75 relative to cath) with nested Gothic arches, Rose Window, half-open doors & warm inner glow
  const portal = new THREE.Group();
  portal.position.set(0, 0, 12.8);

  // Facade walls split cleanly around real open portal doorway (door opening: X in [-2.2, 2.2], Y in [0, 6.6])
  for (const sx of [-4.7, 4.7]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(5.0, 21.0, 2.2), mats.whiteStone);
    sideWall.position.set(sx, 10.5, 0);
    sideWall.castShadow = true;
    sideWall.receiveShadow = true;
    portal.add(sideWall);
  }
  const upperFacade = new THREE.Mesh(new THREE.BoxGeometry(4.6, 14.4, 2.2), mats.whiteStone);
  upperFacade.position.set(0, 13.8, 0);
  upperFacade.castShadow = true;
  upperFacade.receiveShadow = true;
  portal.add(upperFacade);

  // Dark recessed threshold ceiling & side reveals behind doorway
  const naveBack = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 7.2), mats.sanctuaryGlow);
  naveBack.position.set(0, 3.4, -2.4);
  portal.add(naveBack);
  for (const sx of [-2.4, 2.4]) {
    const reveal = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.8, 3.4), mats.warmStone);
    reveal.position.set(sx, 3.4, -0.8);
    portal.add(reveal);
  }

  // Gable pediment above Rose Window
  const gableGeo = new THREE.ConeGeometry(8.6, 6.4, 4);
  gableGeo.rotateY(Math.PI * 0.25);
  const gable = new THREE.Mesh(gableGeo, mats.whiteStone);
  gable.position.set(0, 24.0, 0);
  gable.scale.set(1.2, 1, 0.28);
  gable.castShadow = true;
  portal.add(gable);

  // Nested receding pointed arch frames
  for (let r = 0; r < 3; r++) {
    const scale = 1.0 - r * 0.16;
    const archMesh = new THREE.Mesh(
      new THREE.TorusGeometry(3.25 * scale, 0.44, 8, 18, Math.PI),
      r === 1 ? mats.gold : mats.warmStone
    );
    archMesh.position.set(0, 4.8, 1.15 - r * 0.22);
    portal.add(archMesh);
  }
  // Portal side jamb piers & flanking statues
  for (const sx of [-3.3, 3.3]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(1.3, 6.6, 1.8), mats.warmStone);
    jamb.position.set(sx, 3.3, 0.85);
    portal.add(jamb);

    const pStat = buildPlazaStatue(mats, sx < 0 ? 'scroll' : 'orb', sx < 0 ? -1 : 1);
    pStat.scale.setScalar(0.68);
    pStat.position.set(sx * 1.48, 0.0, 1.55);
    portal.add(pStat);
  }

  const portalLight = new THREE.PointLight(0xffb456, 30, 28, 1.5);
  portalLight.position.set(0, 3.5, 1.2);
  portal.add(portalLight);

  // Half-open massive carved oak & bronze double doors swung ajar into the open threshold
  for (const side of [-1, 1]) {
    const doorPivot = new THREE.Group();
    doorPivot.position.set(side * 2.15, 0, 0.95);
    doorPivot.rotation.y = side * 0.92; // Swung inward cleanly revealing glowing nave!
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(2.05, 6.2, 0.26), mats.woodDark);
    leaf.position.set(-side * 1.02, 3.1, 0);
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.22, 0.32), mats.gold);
    band.position.set(-side * 1.02, 3.2, 0);
    doorPivot.add(leaf, band);
    portal.add(doorPivot);
  }

  // Great Stained-Glass Rose Window above the portal
  const roseFrame = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.42, 10, 28), mats.warmStone);
  roseFrame.position.set(0, 14.2, 1.15);
  portal.add(roseFrame);

  const roseGlass = new THREE.Mesh(new THREE.CircleGeometry(3.3, 28), mats.roseWindow);
  roseGlass.position.set(0, 14.2, 1.18);
  portal.add(roseGlass);

  cath.add(portal);

  // Twin Stepped Portal Bell Towers flanking the facade (X = ±8.8, Z = +11.4)
  for (const sx of [-8.8, 8.8]) {
    const tGroup = new THREE.Group();
    tGroup.position.set(sx, 0, 11.4);

    const t1 = new THREE.Mesh(new THREE.BoxGeometry(4.4, 18.0, 4.4), mats.whiteStone);
    t1.position.y = 9.0;
    t1.castShadow = true;
    t1.receiveShadow = true;
    tGroup.add(t1);

    const t2 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 7.5, 3.6), mats.warmStone);
    t2.position.y = 21.75;
    t2.castShadow = true;
    tGroup.add(t2);

    // Open belfry tier with visible golden bell
    for (const cx of [-1.25, 1.25]) {
      for (const cz of [-1.25, 1.25]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.2, 0.55), mats.whiteStone);
        col.position.set(cx, 27.6, cz);
        tGroup.add(col);
      }
    }
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.78, 1.2, 10), mats.gold);
    bell.position.y = 27.8;
    tGroup.add(bell);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.65, 7.2, 4), mats.copper);
    spire.rotation.y = Math.PI * 0.25;
    spire.position.y = 33.2;
    spire.castShadow = true;
    tGroup.add(spire);

    const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 2.0, 6), mats.gold);
    fin.position.y = 37.6;
    tGroup.add(fin);

    cath.add(tGroup);
  }

  // Flying Buttresses & Pinnacles along both nave sides
  const buttressZs = [-9.5, -5.0, 3.5, 7.5];
  for (const bz of buttressZs) {
    for (const side of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.7, 15.5, 1.7), mats.whiteStone);
      pier.position.set(side * 10.6, 7.75, bz);
      pier.castShadow = true;
      cath.add(pier);

      // Pinnacle spire atop each buttress pier
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.85, 3.6, 4), mats.warmStone);
      pin.rotation.y = Math.PI * 0.25;
      pin.position.set(side * 10.6, 17.3, bz);
      pin.castShadow = true;
      cath.add(pin);

      // Two arched flying stone ribs bridging pier to nave clerestory wall
      for (const fy of [10.6, 14.2]) {
        const flyer = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.75, 0.65), mats.whiteStone);
        flyer.position.set(side * 8.4, fy, bz);
        flyer.rotation.z = side * -0.42;
        flyer.castShadow = true;
        cath.add(flyer);
      }
    }
  }

  // Central Windowed Drum + Main Ribbed Verdigris Dome with Golden Ribs
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.6, 7.8, 24), mats.whiteStone);
  drum.position.set(0, 22.0, -1.0);
  drum.castShadow = true;
  drum.receiveShadow = true;
  cath.add(drum);

  // Clerestory windows around drum
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.2, 0.25), mats.roseWindow);
    win.position.set(Math.sin(a) * 7.35, 22.2, -1.0 + Math.cos(a) * 7.35);
    win.rotation.y = a;
    cath.add(win);
  }

  const drumCornice = new THREE.Mesh(new THREE.CylinderGeometry(7.7, 7.35, 0.8, 24), mats.warmStone);
  drumCornice.position.set(0, 26.2, -1.0);
  cath.add(drumCornice);

  // Main Verdigris Dome
  const domeRadius = 7.45;
  const mainDome = new THREE.Mesh(
    new THREE.SphereGeometry(domeRadius, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
    mats.copper
  );
  mainDome.position.set(0, 26.3, -1.0);
  mainDome.castShadow = true;
  cath.add(mainDome);

  // 16 Raised Golden Ribs hugging the main dome
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(domeRadius + 0.08, 0.14, 6, 18, Math.PI * 0.48),
      mats.gold
    );
    rib.position.set(0, 26.3, -1.0);
    rib.rotation.y = a;
    cath.add(rib);
  }

  // 4 Smaller Cupola Domes clustered around the main dome (each with drum & small lantern)
  const cupolaOffsets = [
    [-6.6, -7.2],
    [6.6, -7.2],
    [-6.6, 5.2],
    [6.6, 5.2],
  ];
  for (const [cx, cz] of cupolaOffsets) {
    const cGroup = new THREE.Group();
    cGroup.position.set(cx, 18.2, cz);

    const cDrum = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.5, 4.2, 14), mats.whiteStone);
    cDrum.position.y = 2.1;
    cDrum.castShadow = true;
    cGroup.add(cDrum);

    const cDome = new THREE.Mesh(
      new THREE.SphereGeometry(2.45, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      mats.copper
    );
    cDome.position.y = 4.2;
    cDome.castShadow = true;
    cGroup.add(cDome);

    const cLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 1.4, 8), mats.whiteStone);
    cLantern.position.y = 7.0;
    cGroup.add(cLantern);

    const cCap = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.3, 8), mats.gold);
    cCap.position.y = 8.3;
    cGroup.add(cCap);

    cath.add(cGroup);
  }

  // Slender Central Spire rising from dome crown (Y_local = 33.4 -> 51.0 -> World Y = 65.0)
  const spireBase = new THREE.Group();
  spireBase.position.set(0, 33.4, -1.0);

  // Tier 1 open arcaded lantern pavilion
  const lanRing1 = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.85, 0.7, 12), mats.warmStone);
  spireBase.add(lanRing1);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 4.4, 6), mats.whiteStone);
    col.position.set(Math.sin(a) * 2.15, 2.5, Math.cos(a) * 2.15);
    spireBase.add(col);
  }
  const lanCap1 = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.6, 0.9, 12), mats.copper);
  lanCap1.position.y = 5.0;
  spireBase.add(lanCap1);

  // Tier 2 narrower lantern pavilion
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 3.6, 6), mats.whiteStone);
    col.position.set(Math.sin(a) * 1.45, 7.2, Math.cos(a) * 1.45);
    spireBase.add(col);
  }
  const spireNeedle = new THREE.Mesh(new THREE.ConeGeometry(1.75, 8.8, 8), mats.copper);
  spireNeedle.position.y = 13.4;
  spireNeedle.castShadow = true;
  spireBase.add(spireNeedle);

  const goldCradle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.48, 2.6, 8), mats.gold);
  goldCradle.position.y = 18.6;
  spireBase.add(goldCradle);

  // Four golden cradle prongs holding aloft the Crystal Orb
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.8, 0.22), mats.gold);
    prong.position.set(Math.sin(a) * 0.75, 20.1, Math.cos(a) * 0.75);
    prong.rotation.z = -Math.sin(a) * 0.45;
    prong.rotation.x = Math.cos(a) * 0.45;
    spireBase.add(prong);
  }

  // Levitating Radiant Crystal Orb & 4 Intersecting Chain-Link Golden Gyroscopic Rings
  const orbAssembly = new THREE.Group();
  orbAssembly.userData.dynamic = true;
  orbAssembly.position.set(0, 22.3, 0); // World Y = 14 + 33.4 + 22.3 = 69.7 (highest focal point!)

  const crystalOrb = new THREE.Mesh(new THREE.SphereGeometry(2.35, 32, 24), mats.orb);
  orbAssembly.add(crystalOrb);

  const innerHeart = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.15, 1),
    new THREE.MeshBasicMaterial({ color: 0xfff8e2 })
  );
  orbAssembly.add(innerHeart);

  const orbLight = new THREE.PointLight(0xaeeeff, 36, 55, 1.5);
  orbAssembly.add(orbLight);

  const orbHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: mats.textures.glowTex,
      color: 0xc2f2ff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  orbHalo.scale.set(14.5, 14.5, 1);
  orbAssembly.add(orbHalo);

  // 4 Tilted Interlocking-Link Golden Rings (each ring made of tangentially interlocked chain links)
  const ringConfigs = [
    { radius: 3.55, links: 32, tiltX: 0.42, tiltZ: 0.25, speedX: 0.35, speedY: 0.55 },
    { radius: 4.25, links: 38, tiltX: -0.68, tiltZ: 0.52, speedX: -0.28, speedY: 0.44 },
    { radius: 4.95, links: 44, tiltX: 1.05, tiltZ: -0.38, speedX: 0.22, speedY: -0.38 },
    { radius: 5.65, links: 50, tiltX: -0.28, tiltZ: 1.18, speedX: -0.18, speedY: 0.30 },
  ];
  const linkGeo = new THREE.TorusGeometry(0.42, 0.11, 7, 14);
  const gyroRings = [];
  const mat4 = new THREE.Matrix4();
  const posV = new THREE.Vector3();
  const qRing = new THREE.Quaternion();
  const qTwist = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const yAxis = new THREE.Vector3(0, 1, 0);
  const oneScale = new THREE.Vector3(1.15, 0.88, 1);

  for (const rc of ringConfigs) {
    const linkParts = [];
    for (let i = 0; i < rc.links; i++) {
      const a = (i / rc.links) * Math.PI * 2;
      posV.set(Math.cos(a) * rc.radius, Math.sin(a) * rc.radius, 0);
      // Local +Y aligns with ring tangent (-sin a, cos a, 0); twist around local +Y alternates 0 and 90deg!
      qRing.setFromAxisAngle(zAxis, a);
      qTwist.setFromAxisAngle(yAxis, i % 2 === 0 ? 0.2 : Math.PI * 0.5 + 0.2);
      qRing.multiply(qTwist);
      mat4.compose(posV, qRing, oneScale);
      const lg = linkGeo.clone();
      lg.applyMatrix4(mat4);
      linkParts.push(lg);
    }
    const mergedRingGeo = mergeGeometries(linkParts, false);
    for (const lp of linkParts) lp.dispose();
    const rMesh = new THREE.Mesh(mergedRingGeo, mats.gold);
    rMesh.rotation.set(rc.tiltX, 0, rc.tiltZ);
    orbAssembly.add(rMesh);
    gyroRings.push({ mesh: rMesh, rc });
  }

  spireBase.add(orbAssembly);
  cath.add(spireBase);
  group.add(cath);

  scene.add(group);

  function update(t) {
    // Interlocking golden rings rotate smoothly on tilted axes
    for (const gr of gyroRings) {
      gr.mesh.rotation.x = gr.rc.tiltX + t * gr.rc.speedX;
      gr.mesh.rotation.y = t * gr.rc.speedY;
      gr.mesh.rotation.z = gr.rc.tiltZ + Math.sin(t * 0.35) * 0.12;
    }

    // Crystal orb gentle levitation & harmonic radiance pulse
    orbAssembly.position.y = 22.3 + Math.sin(t * 1.4) * 0.25;
    innerHeart.rotation.y = t * 0.9;
    innerHeart.rotation.x = t * 0.5;
    const pulse = 1.65 + Math.sin(t * 1.8) * 0.35;
    mats.orb.emissiveIntensity = pulse;
    orbLight.intensity = 32 + Math.sin(t * 1.8) * 10;
  }

  return { group, update };
}

function buildPlazaStatue(mats, variant, side) {
  const g = new THREE.Group();

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.2, 1.55), mats.warmStone);
  plinth.position.y = 1.1;
  plinth.castShadow = true;
  g.add(plinth);

  const plinthCap = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.35, 1.85), mats.whiteStone);
  plinthCap.position.y = 2.35;
  g.add(plinthCap);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.65, 2.5, 8), mats.whiteStone);
  body.position.y = 3.75;
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 8), mats.whiteStone);
  head.position.y = 5.3;
  g.add(head);

  // Variant pose attribute
  if (variant === 'orb') {
    const o = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), mats.gold);
    o.position.set(0, 5.1, 0.65);
    g.add(o);
  } else if (variant === 'sword') {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.25), mats.gold);
    blade.position.set(side * -0.45, 4.4, 0.45);
    g.add(blade);
  } else if (variant === 'staff') {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 6), mats.gold);
    st.position.set(side * -0.55, 4.2, 0.4);
    g.add(st);
  } else if (variant === 'wings') {
    for (const wx of [-0.55, 0.55]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.6, 0.8), mats.whiteStone);
      wing.position.set(wx, 4.4, -0.35);
      wing.rotation.z = wx * -0.5;
      g.add(wing);
    }
  } else if (variant === 'lantern') {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.9, 0.6), mats.whiteStone);
    arm.position.set(0, 4.6, 0.55);
    g.add(arm);
    const lmp = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mats.lampGlow);
    lmp.position.set(0, 4.95, 0.82);
    g.add(lmp);
  } else {
    const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.75, 6), mats.warmStone);
    scroll.rotation.z = Math.PI / 2;
    scroll.position.set(0, 4.35, 0.55);
    g.add(scroll);
  }

  return g;
}
