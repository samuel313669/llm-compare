import * as THREE from 'three';
import {
  DIORAMA,
  PALETTE,
  createRng,
  evalLocalWind,
  evalWaveHeight,
} from '../config.js';
import {
  createAnimeMaterial,
  addHullOutline,
  addEdgeOutline,
  createAnimeGlassMaterial,
} from '../materials/animeMaterial.js';
import { createFishCrate } from './buildings.js';

/**
 * Builds one matte-black cast-iron mooring bollard (黑色铸铁系船柱).
 */
function createBollard(ironMat) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.06, 10), ironMat);
  base.position.y = 0.03;
  base.castShadow = true;
  base.receiveShadow = true;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.30, 10), ironMat);
  stem.position.y = 0.20;
  stem.castShadow = true;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.105, 0.08, 10), ironMat);
  cap.position.y = 0.36;
  cap.castShadow = true;
  const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.30, 8), ironMat);
  horn.rotation.z = Math.PI / 2;
  horn.position.y = 0.30;
  addHullOutline(stem, 0.009);
  addHullOutline(cap, 0.009);
  g.add(base, stem, cap, horn);
  return g;
}

/**
 * Builds one harbor lamp post with classic circular ring shade (圆环形灯罩码头灯柱).
 */
function createHarborLampPost() {
  const g = new THREE.Group();
  const poleMat = createAnimeMaterial({ color: 0x76919c, wetness: 0.42, rimStrength: 0.22 });
  const shadeMat = createAnimeMaterial({ color: 0xe6eff0, wetness: 0.55, rimStrength: 0.35, side: THREE.DoubleSide });
  const darkCap = createAnimeMaterial({ color: 0x45606c, wetness: 0.4 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff8de });

  const baseFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.24, 8), darkCap);
  baseFlange.position.y = 0.12;
  baseFlange.castShadow = true;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.072, 4.15, 9), poleMat);
  pole.position.y = 2.15;
  pole.castShadow = true;
  addHullOutline(pole, 0.01);

  // Curved swan-neck bracket arm extending +X
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 4.15, 0),
    new THREE.Vector3(0.28, 4.48, 0),
    new THREE.Vector3(0.72, 4.52, 0),
    new THREE.Vector3(0.86, 4.35, 0),
  ]);
  const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 12, 0.028, 7, false), poleMat);
  arm.castShadow = true;

  // Classic circular ring lamp shade (圆环形灯罩) + glass globe!
  const lampHead = new THREE.Group();
  lampHead.position.set(0.86, 4.24, 0);
  const topCap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.12, 12), darkCap);
  topCap.position.y = 0.11;
  // Wide signature circular ring shade
  const ringShade = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.048, 8, 20), shadeMat);
  ringShade.rotation.x = Math.PI / 2;
  ringShade.scale.set(1, 1, 0.45);
  addHullOutline(ringShade, 0.008);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), bulbMat);
  globe.position.y = -0.02;
  lampHead.add(topCap, ringShade, globe);

  // Crossbar insulator near pole top for overhead power lines
  const crossArm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.48), darkCap);
  crossArm.position.set(0, 3.85, 0);
  g.add(baseFlange, pole, arm, lampHead, crossArm);

  return { group: g, wireAnchorLocal: new THREE.Vector3(0, 3.88, 0), dripLocal: new THREE.Vector3(0.86, 4.18, 0) };
}

/**
 * Builds two side-by-side silver-grey metallic hard instrument cases (两只银灰色乐器硬箱)
 * capturing the quiet "band students just stepped away after school" detail!
 */
function createInstrumentCases() {
  const g = new THREE.Group();
  const silverMat = createAnimeMaterial({ color: 0xd0dce0, wetness: 0.65, rimStrength: 0.42 });
  const trimMat = createAnimeMaterial({ color: 0x3b4d57, wetness: 0.4 });
  const chromeMat = createAnimeMaterial({ color: 0xf4fafc, wetness: 0.85, rimStrength: 0.5 });

  const makeCase = (w, h, d, tagCol) => {
    const c = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), silverMat);
    body.position.y = h * 0.5 + 0.02;
    body.castShadow = true;
    body.receiveShadow = true;
    addEdgeOutline(body, 30, PALETTE.inkOutline, 0.62);
    c.add(body);

    // Sculpted aluminum ribs across top lid
    for (let r = -1; r <= 1; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(w - 0.10, 0.015, 0.032), chromeMat);
      rib.position.set(0, h + 0.024, r * (d * 0.28));
      c.add(rib);
    }

    // Center aluminum valence seal & dark protective corner bumpers
    const valence = new THREE.Mesh(new THREE.BoxGeometry(w + 0.015, 0.028, d + 0.015), trimMat);
    valence.position.y = h * 0.58;
    c.add(valence);

    for (const sx of [-w * 0.49, w * 0.49]) {
      for (const sz of [-d * 0.49, d * 0.49]) {
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.06, h + 0.02, 0.06), trimMat);
        bumper.position.set(sx, h * 0.5 + 0.02, sz);
        c.add(bumper);
      }
    }

    // Twin chrome latches & molded carrying handle on front face
    for (const lx of [-w * 0.28, w * 0.28]) {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.055, 0.028), chromeMat);
      latch.position.set(lx, h * 0.58, d * 0.5 + 0.014);
      c.add(latch);
    }
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 6, 12, Math.PI), trimMat);
    handle.rotation.x = Math.PI * 0.5;
    handle.position.set(0, h * 0.55, d * 0.5 + 0.012);
    c.add(handle);

    // Subtle school brass-band pastel luggage tag tied to handle
    const tag = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.012, 0.045),
      createAnimeMaterial({ color: tagCol, wetness: 0.4 })
    );
    tag.position.set(0.11, h * 0.35, d * 0.5 + 0.04);
    tag.rotation.set(0.2, 0.3, 0.15);
    c.add(tag);

    return c;
  };

  // Case 1: Euphonium / Saxophone hard flight case
  const case1 = makeCase(0.84, 0.25, 0.40, 0xf2c85b);
  case1.position.set(-0.28, 0, 0.05);
  case1.rotation.y = 0.22;
  g.add(case1);

  // Case 2: Slightly sleeker Trumpet / Clarinet hard silver flight case placed neatly beside it!
  const case2 = makeCase(0.68, 0.20, 0.32, 0x7bc7d4);
  case2.position.set(0.32, 0, 0.18);
  case2.rotation.y = -0.14;
  g.add(case2);

  return g;
}

/**
 * Builds the transparent vinyl umbrella (透明雨伞) leaning casually against the concrete steps,
 * complete with glistening warm-gold beaded raindrops on the dome!
 */
function createTransparentUmbrella() {
  const g = new THREE.Group();
  const shaftMat = createAnimeMaterial({ color: 0xdbe6ea, wetness: 0.6 });
  const handleMat = createAnimeMaterial({ color: 0xf6f9f9, wetness: 0.45 });
  const ribMat = createAnimeMaterial({ color: 0x8ea4ae, wetness: 0.5 });
  const vinylMat = createAnimeGlassMaterial({
    tint: 0xe6f9fb,
    opacity: 0.26,
    streakOpacity: 0.36,
    side: THREE.DoubleSide,
  });

  // Central metal shaft & ferrule tip
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.96, 8), shaftMat);
  shaft.position.y = 0.48;
  g.add(shaft);

  // Curved white J-handle at base
  const jHook = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.015, 7, 14, Math.PI), handleMat);
  jHook.position.set(0.068, 0.0, 0);
  jHook.rotation.z = Math.PI;
  addHullOutline(jHook, 0.006);
  g.add(jHook);

  // Curved translucent clear vinyl canopy dome (8-sided classic Japanese convenience store vinyl umbrella!)
  const canopyRadius = 0.56;
  const canopyGeom = new THREE.SphereGeometry(canopyRadius, 8, 8, 0, Math.PI * 2, 0, Math.PI * 0.40);
  const canopy = new THREE.Mesh(canopyGeom, vinylMat);
  canopy.position.y = 0.42;
  canopy.renderOrder = 6;
  g.add(canopy);

  // White piping rim & 8 slender internal umbrella ribs
  const rim = new THREE.Mesh(new THREE.TorusGeometry(canopyRadius * Math.sin(Math.PI * 0.40), 0.009, 6, 8), handleMat);
  rim.rotation.x = Math.PI / 2;
  rim.rotation.z = Math.PI / 8;
  rim.position.y = 0.42 + canopyRadius * Math.cos(Math.PI * 0.40);
  g.add(rim);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ribCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.42 + canopyRadius, 0),
      new THREE.Vector3(Math.cos(a) * canopyRadius * 0.58, 0.42 + canopyRadius * 0.80, Math.sin(a) * canopyRadius * 0.58),
      new THREE.Vector3(Math.cos(a) * canopyRadius * Math.sin(Math.PI * 0.40), 0.42 + canopyRadius * Math.cos(Math.PI * 0.40), Math.sin(a) * canopyRadius * Math.sin(Math.PI * 0.40)),
    ]);
    const rib = new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 8, 0.0055, 4, false), ribMat);
    g.add(rib);
  }

  // Sparkling beaded warm-gold raindrops perched across the transparent canopy!
  const dropMat = new THREE.MeshBasicMaterial({ color: 0xfff4c8 });
  const dropGeom = new THREE.SphereGeometry(0.014, 6, 5);
  const rng = createRng(73444);
  for (let d = 0; d < 28; d++) {
    const theta = rng() * Math.PI * 2;
    const phi = 0.14 + rng() * (Math.PI * 0.36);
    const r = canopyRadius + 0.006;
    const bead = new THREE.Mesh(dropGeom, dropMat);
    bead.position.set(Math.sin(phi) * Math.cos(theta) * r, 0.42 + Math.cos(phi) * r, Math.sin(phi) * Math.sin(theta) * r);
    bead.scale.set(1.0, 0.65, 1.35);
    g.add(bead);
  }

  return g;
}

/**
 * Builds the Japanese beverage vending machine with rusted rain canopy & glowing backlit display!
 */
function createVendingMachine(textures) {
  const g = new THREE.Group();
  const bodyMat = createAnimeMaterial({ color: 0xeef5f4, wetness: 0.42, rimStrength: 0.25 });
  const accentMat = createAnimeMaterial({ color: 0x4b93a8, wetness: 0.4 });
  const rustAwningMat = createAnimeMaterial({
    color: 0xa6674c,
    map: textures.corrugatedShutter,
    wetness: 0.48,
    rimStrength: 0.22,
  });

  // Main machine cabinet
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.88, 1.08), bodyMat);
  body.position.y = 0.94;
  body.castShadow = true;
  body.receiveShadow = true;
  addEdgeOutline(body, 32);
  g.add(body);

  // Side accent stripe
  const sideBar = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.24, 1.10), accentMat);
  sideBar.position.y = 0.16;
  g.add(sideBar);

  // Softly glowing illuminated beverage display window (灯箱微微发亮!)
  const dispMat = new THREE.MeshBasicMaterial({ map: textures.vendingDisplay });
  const display = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 1.06), dispMat);
  display.rotation.y = Math.PI / 2;
  display.position.set(0.388, 1.24, 0);
  g.add(display);

  // Pickup chute flap & coin slot plate
  const chute = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.72), createAnimeMaterial({ color: 0x3b5059 }));
  chute.position.set(0.37, 0.44, -0.06);
  const coinPlate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.16), createAnimeMaterial({ color: 0xc2d4da }));
  coinPlate.position.set(0.38, 0.56, 0.38);
  g.add(chute, coinPlate);

  // Rusted corrugated tin rain canopy overhanging the vending machine (带锈蚀遮雨檐!)
  const awning = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 1.34), rustAwningMat);
  awning.position.set(0.18, 2.04, 0);
  awning.rotation.z = -0.22;
  awning.castShadow = true;
  addEdgeOutline(awning, 30);
  g.add(awning);

  // Twin rusted steel brackets supporting the awning
  const brkMat = createAnimeMaterial({ color: 0x7a4b38 });
  for (const bz of [-0.52, 0.52]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.035, 0.035), brkMat);
    strut.position.set(0.34, 1.88, bz);
    strut.rotation.z = 0.45;
    g.add(strut);
  }

  // Subtle warm localized glow casting onto the wet concrete right in front of the vending machine
  const glowLight = new THREE.PointLight(0xfff4d6, 0.9, 3.6, 1.8);
  glowLight.position.set(0.85, 1.28, 0);
  g.add(glowLight);

  return g;
}

/**
 * Builds the rusty hand-crank winch & small angled davit crane (锈迹斑斑的手摇绞盘与小型吊杆).
 */
function createWinchAndDavit() {
  const g = new THREE.Group();
  const rustSteel = createAnimeMaterial({ color: 0x7f5240, wetness: 0.42, rimStrength: 0.22 });
  const paintTealRust = createAnimeMaterial({ color: 0x5c7c82, wetness: 0.38, rimStrength: 0.2 });
  const ironDark = createAnimeMaterial({ color: 0x384850, wetness: 0.4 });

  // Bolted pedestal base plate
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.54), rustSteel);
  base.position.y = 0.07;
  base.castShadow = true;
  addEdgeOutline(base, 30);
  g.add(base);

  // Main crane mast post
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 1.95, 10), paintTealRust);
  mast.position.y = 1.05;
  mast.castShadow = true;
  addHullOutline(mast, 0.01);
  g.add(mast);

  // Angled davit boom arm & diagonal gusset strut extending toward harbor (+X)
  const boom = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.11, 0.10), rustSteel);
  boom.position.set(0.66, 2.26, 0);
  boom.rotation.z = 0.34;
  boom.castShadow = true;
  addEdgeOutline(boom, 30);
  const strut = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.07), rustSteel);
  strut.position.set(0.36, 1.72, 0);
  strut.rotation.z = 0.72;
  g.add(boom, strut);

  // Rusty hand-crank winch gearbox, wound drum & S-crank handle mounted on mast
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 12), ironDark);
  drum.rotation.x = Math.PI / 2;
  drum.position.set(-0.14, 0.92, 0);
  const flangeA = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.025, 12), rustSteel);
  flangeA.rotation.x = Math.PI / 2;
  flangeA.position.set(-0.14, 0.92, 0.12);
  const flangeB = flangeA.clone();
  flangeB.position.z = -0.12;
  const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.24, 0.03), rustSteel);
  crankArm.position.set(-0.14, 1.02, 0.17);
  const crankGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 7), ironDark);
  crankGrip.rotation.x = Math.PI / 2;
  crankGrip.position.set(-0.14, 1.12, 0.23);
  g.add(drum, flangeA, flangeB, crankArm, crankGrip);

  // Pulley sheave & hanging hoist cable + iron hook (sways gently in breeze!)
  const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 12), ironDark);
  pulley.rotation.x = Math.PI / 2;
  pulley.position.set(1.36, 2.48, 0);
  g.add(pulley);

  const hoistPivot = new THREE.Group();
  hoistPivot.position.set(1.36, 2.42, 0);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.05, 5), ironDark);
  cable.position.y = -0.52;
  const hookWeight = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), rustSteel);
  hookWeight.position.y = -1.04;
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.018, 6, 10, Math.PI * 1.35), ironDark);
  hook.position.set(0, -1.16, 0);
  hook.rotation.z = Math.PI * 0.75;
  hoistPivot.add(cable, hookWeight, hook);
  g.add(hoistPivot);

  return { group: g, hoistPivot };
}

/**
 * Builds the drying fishing net on iron rack + garlands of colorful float balls
 * rigged to flutter sequentially in wind gusts!
 */
function createNetRackAndFloats(textures) {
  const g = new THREE.Group();
  const pipeMat = createAnimeMaterial({ color: 0x6c655e, wetness: 0.4 });
  const netMat = createAnimeMaterial({
    color: 0xffffff,
    map: textures.fishingNet,
    transparent: true,
    alphaTest: 0.12,
    side: THREE.DoubleSide,
    wetness: 0.35,
  });

  // Iron A-frame drying rack (length 2.4u along Z, height 1.75u)
  const rackL = 2.35;
  const rackH = 1.68;
  for (const rz of [-rackL * 0.5, rackL * 0.5]) {
    const legA = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, rackH + 0.1, 6), pipeMat);
    legA.position.set(-0.22, rackH * 0.5, rz);
    legA.rotation.z = -0.14;
    const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, rackH + 0.1, 6), pipeMat);
    legB.position.set(0.22, rackH * 0.5, rz);
    legB.rotation.z = 0.14;
    g.add(legA, legB);
  }
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, rackL + 0.32, 7), pipeMat);
  topBar.rotation.x = Math.PI / 2;
  topBar.position.y = rackH;
  topBar.castShadow = true;
  g.add(topBar);

  // Deformable hanging fishing net curtain draped from top bar!
  const netGeom = new THREE.PlaneGeometry(rackL - 0.15, 1.32, 10, 8);
  netGeom.rotateY(Math.PI / 2);
  netGeom.translate(0, -0.66, 0);
  const netMesh = new THREE.Mesh(netGeom, netMat);
  netMesh.position.set(0.06, rackH - 0.02, 0);
  netMesh.userData.basePos = netGeom.attributes.position.array.slice();
  g.add(netMesh);

  // Twin garlands of hanging buoy float balls (缀满浮球的绳串) swaying in gusts!
  const floatColors = [0xec7848, 0xf2c94c, 0x6ac4c4, 0xe8eff0, 0xdf6442, 0x7bc2a8];
  const floatStrings = [];
  for (let s = 0; s < 2; s++) {
    const strGroup = new THREE.Group();
    strGroup.position.set(s === 0 ? 0.16 : -0.14, rackH - 0.05, s === 0 ? 0.15 : -0.35);
    const balls = 6;
    const ballMeshes = [];
    for (let b = 0; b < balls; b++) {
      const f = b / (balls - 1);
      const sz = -0.85 + f * 1.7;
      const sy = -Math.sin(f * Math.PI) * 0.48 - 0.12;
      const bMat = createAnimeMaterial({ color: floatColors[(b + s * 3) % floatColors.length], wetness: 0.55, rimStrength: 0.35 });
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.078, 9, 7), bMat);
      ball.position.set(0, sy, sz);
      ball.userData.baseY = sy;
      ball.userData.baseZ = sz;
      ball.userData.sag = Math.sin(f * Math.PI);
      addHullOutline(ball, 0.007);
      strGroup.add(ball);
      ballMeshes.push(ball);
    }
    g.add(strGroup);
    floatStrings.push({ group: strGroup, balls: ballMeshes, phase: s * 1.4 });
  }

  return { group: g, netMesh, floatStrings };
}

/**
 * Builds a wind-tilted orange-white striped windsock (风向袋) on a coastal pole.
 */
function createWindsock() {
  const g = new THREE.Group();
  const poleMat = createAnimeMaterial({ color: 0xbacbd0, wetness: 0.35 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.038, 3.15, 7), poleMat);
  pole.position.y = 1.575;
  pole.castShadow = true;
  g.add(pole);

  const pivot = new THREE.Group();
  pivot.position.y = 3.08;
  g.add(pivot);

  // Articulated 5-ring orange-white striped windsock cone pointing downwind (-X)
  const segments = [];
  const orangeMat = createAnimeMaterial({ color: 0xef6c3e, wetness: 0.42, rimStrength: 0.28, side: THREE.DoubleSide });
  const whiteMat = createAnimeMaterial({ color: 0xf9fcfc, wetness: 0.42, rimStrength: 0.25, side: THREE.DoubleSide });
  let parentNode = pivot;
  for (let i = 0; i < 5; i++) {
    const segNode = new THREE.Group();
    segNode.position.set(i === 0 ? -0.08 : -0.22, 0, 0);
    const r0 = 0.14 - i * 0.017;
    const r1 = 0.14 - (i + 1) * 0.017;
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(r1, r0, 0.23, 10, 1, true),
      i % 2 === 0 ? orangeMat : whiteMat
    );
    cyl.rotation.z = Math.PI / 2;
    cyl.position.x = -0.11;
    cyl.castShadow = true;
    segNode.add(cyl);
    parentNode.add(segNode);
    segments.push(segNode);
    parentNode = segNode;
  }

  return { group: g, pivot, segments };
}

/**
 * Builds a small coastal harbor cloth pennant flag (小旗) rigged for wave flutter.
 */
function createHarborFlag(colorHex = 0xe86c48, poleH = 2.45) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.028, poleH, 6),
    createAnimeMaterial({ color: 0xc2d2d6 })
  );
  pole.position.y = poleH * 0.5;
  pole.castShadow = true;
  g.add(pole);

  const flagGeom = new THREE.PlaneGeometry(0.82, 0.42, 8, 2);
  flagGeom.translate(-0.41, 0, 0); // Extends downwind (-X) from pole
  const flagMat = createAnimeMaterial({ color: colorHex, side: THREE.DoubleSide, wetness: 0.35, rimStrength: 0.25 });
  const flag = new THREE.Mesh(flagGeom, flagMat);
  flag.position.set(0, poleH - 0.24, 0);
  flag.userData.basePos = flagGeom.attributes.position.array.slice();
  flag.castShadow = true;
  g.add(flag);

  return { group: g, flag };
}

/**
 * Builds ALL harbor props, street corner furnishings, mooring bollards, overhead power lines,
 * floating numbered buoys, vending machine, notice signboard, davit crane, drying nets,
 * windsock, flags, AND the two silver instrument cases & clear umbrella!
 */
export function buildHarborProps(scene, textures) {
  const rng = createRng(73300);
  const root = new THREE.Group();
  root.name = 'harbor_props';
  scene.add(root);

  const QY = DIORAMA.QUAY_Y;

  // =========================================================================
  // 1. MATTE-BLACK CAST-IRON BOLLARDS (黑色铸铁系船柱)
  // =========================================================================
  const castIronMat = createAnimeMaterial({
    color: PALETTE.castIron,
    wetness: 0.14, // Matte cast iron contrasting against glossy wet ropes!
    rimStrength: 0.16,
  });
  const bollardSpots = [
    [5.65, QY, 5.72],
    [3.85, QY, 5.72], // Hero bollard for Shot 3 perched seagull!
    [2.35, QY, 5.72],
    [-2.72, QY, 4.45],
    [-2.72, QY, 1.55],
    [-2.72, QY, 0.45],
    [-2.72, QY, -2.85],
    [3.85, DIORAMA.BREAKWATER_Y, -5.92],
    [0.45, DIORAMA.BREAKWATER_Y, -5.92],
  ];
  for (const [bx, by, bz] of bollardSpots) {
    const b = createBollard(castIronMat);
    b.position.set(bx, by, bz);
    root.add(b);
  }

  // =========================================================================
  // 2. TRACES OF RECENT DEPARTURE: TWO SILVER INSTRUMENT CASES + CLEAR UMBRELLA
  // =========================================================================
  const cases = createInstrumentCases();
  cases.position.set(2.85, QY, 6.45);
  cases.rotation.y = -0.35;
  root.add(cases);

  // Transparent vinyl umbrella leaning against the concrete step cheek right beside the puddle!
  const umbrella = createTransparentUmbrella();
  umbrella.position.set(1.78, QY + 0.04, 6.18);
  umbrella.rotation.set(-0.42, 0.55, 0.36);
  root.add(umbrella);

  // =========================================================================
  // 3. HARBOR LAMP POSTS WITH CIRCULAR RING SHADES & OVERHEAD POWER LINES
  // =========================================================================
  const lampSpecs = [
    { x: 4.95, y: QY, z: 10.65, ry: Math.PI * 0.72 },
    { x: -3.05, y: QY, z: 5.95, ry: -Math.PI * 0.25 },
    { x: -3.05, y: QY, z: -0.25, ry: 0.0 },
    { x: -3.05, y: QY, z: -6.15, ry: 0.12 },
  ];
  const wireAnchors = [];
  const lampDripPoints = [];
  for (const ls of lampSpecs) {
    const lp = createHarborLampPost();
    lp.group.position.set(ls.x, ls.y, ls.z);
    lp.group.rotation.y = ls.ry;
    lp.group.updateMatrixWorld(true);
    root.add(lp.group);
    wireAnchors.push(lp.wireAnchorLocal.clone().applyMatrix4(lp.group.matrixWorld));
    lampDripPoints.push(lp.dripLocal.clone().applyMatrix4(lp.group.matrixWorld));
  }

  // Hillside wooden coastal utility pole anchoring power lines across the sky!
  const utilPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.095, 5.4, 8),
    createAnimeMaterial({ color: 0x6f5542, wetness: 0.25 })
  );
  utilPole.position.set(-5.35, QY + 3.45, -7.25);
  utilPole.castShadow = true;
  const utilBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.1), createAnimeMaterial({ color: 0x5c4637 }));
  utilBar.position.set(-5.35, QY + 5.75, -7.25);
  root.add(utilPole, utilBar);

  // Slender overhead power lines slanting diagonally across the bright cyan-white sky!
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x2c4a58 });
  const wirePairs = [
    [new THREE.Vector3(-5.35, QY + 5.75, -7.6), wireAnchors[3]],
    [new THREE.Vector3(-5.35, QY + 5.75, -6.9), wireAnchors[2]],
    [wireAnchors[3], wireAnchors[2]],
    [wireAnchors[2], wireAnchors[1]],
    [wireAnchors[1], wireAnchors[0]],
    // Slanted service drops to warehouse & waiting room roof brackets
    [wireAnchors[2], new THREE.Vector3(-5.8, QY + 3.4, -0.6)],
    [wireAnchors[1], new THREE.Vector3(-5.8, QY + 2.85, 4.7)],
  ];
  for (const [a, b] of wirePairs) {
    for (const zOff of [-0.08, 0.08]) {
      const p0 = a.clone().add(new THREE.Vector3(0, 0, zOff));
      const p2 = b.clone().add(new THREE.Vector3(0, 0, zOff));
      const p1 = p0.clone().lerp(p2, 0.5);
      p1.y -= p0.distanceTo(p2) * 0.068; // Graceful natural cable sag
      const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
      const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.011, 4, false), wireMat);
      root.add(wire);
    }
  }

  // =========================================================================
  // 4. VENDING MACHINE, NOTICE SIGNBOARD, DAVIT CRANE & HAND WINCH
  // =========================================================================
  // Glowing Vending Machine tucked between Warehouse & Waiting Room facing +X
  const vending = createVendingMachine(textures);
  vending.position.set(-6.12, QY, 2.18);
  root.add(vending);

  // Faded Port Notice Signboard ("潮見漁港 / 注意落水") positioned cleanly clear of Boat 1!
  const signGroup = new THREE.Group();
  signGroup.position.set(4.55, QY, 7.65);
  signGroup.rotation.y = 0.55;
  const rustPostMat = createAnimeMaterial({ color: 0x6f5345, wetness: 0.4 });
  for (const sx of [-0.38, 0.38]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 1.38, 7), rustPostMat);
    post.position.set(sx, 0.69, 0);
    post.castShadow = true;
    signGroup.add(post);
  }
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.12, 0.74, 0.045),
    createAnimeMaterial({ color: 0xffffff, map: textures.noticeSign, wetness: 0.42, rimStrength: 0.2 })
  );
  signBoard.position.set(0, 1.08, 0);
  signBoard.castShadow = true;
  addEdgeOutline(signBoard, 30);
  signGroup.add(signBoard);
  root.add(signGroup);

  // Rusty Hand-Crank Winch & Small Davit Crane on SE quay corner
  const davit = createWinchAndDavit();
  davit.group.position.set(5.68, QY, 9.75);
  davit.group.rotation.y = -0.35;
  root.add(davit.group);

  // =========================================================================
  // 4B. BROAD FOREGROUND-LEFT QUAY STORYTELLING DETAILS (Japanese small harbor character)
  // =========================================================================
  // Faded white painted quay loading-zone markings & drainage grate channel on the wet concrete
  const roadLineMat = createAnimeMaterial({
    color: 0xeef5f4,
    transparent: true,
    opacity: 0.62,
    wetness: 0.55,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const laneLine1 = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 0.14), roadLineMat);
  laneLine1.rotation.x = -Math.PI / 2;
  laneLine1.position.set(-4.2, QY + 0.006, 8.35);
  const laneLine2 = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 4.2), roadLineMat);
  laneLine2.rotation.x = -Math.PI / 2;
  laneLine2.position.set(-3.35, QY + 0.006, 9.65);
  root.add(laneLine1, laneLine2);

  // Rusted iron storm drainage grate strip along the broad quay apron
  const grateMat = createAnimeMaterial({ color: 0x52646d, wetness: 0.5 });
  for (let gi = 0; gi < 4; gi++) {
    const grate = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.015, 0.28), grateMat);
    grate.position.set(-9.4 + gi * 1.45, QY + 0.004, 7.62);
    addEdgeOutline(grate, 35, PALETTE.inkOutline, 0.45);
    root.add(grate);
  }

  // Weathered timber cargo pallets + folded blue tarp weighted with neat crates on far SW apron
  const palletWoodMat = createAnimeMaterial({ color: 0xb88f64, map: textures.woodPlank, wetness: 0.45 });
  const tarpMat = createAnimeMaterial({ color: 0x4585ad, wetness: 0.62, rimStrength: 0.3 });
  for (let p = 0; p < 2; p++) {
    const pal = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.11, 0.95), palletWoodMat);
    pal.position.set(-10.15, QY + 0.055 + p * 0.115, 9.85);
    pal.rotation.y = p * 0.08 - 0.04;
    pal.castShadow = true;
    pal.receiveShadow = true;
    addEdgeOutline(pal, 32);
    root.add(pal);
  }
  const tarpStack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.46, 0.82), tarpMat);
  tarpStack.position.set(-10.15, QY + 0.46, 9.85);
  tarpStack.castShadow = true;
  addHullOutline(tarpStack, 0.012);
  root.add(tarpStack);

  // Two tidy coastal recycling/trash bins + small steel utility box beside Waiting Room SW wall
  const binCols = [0x4c8e78, 0x56849e];
  binCols.forEach((col, i) => {
    const bin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.42), createAnimeMaterial({ color: col, wetness: 0.46 }));
    bin.position.set(-10.45 + i * 0.56, QY + 0.36, 7.18);
    bin.castShadow = true;
    addEdgeOutline(bin, 30);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.08, 0.46), createAnimeMaterial({ color: 0x3b5864, wetness: 0.45 }));
    lid.position.set(-10.45 + i * 0.56, QY + 0.76, 7.18);
    root.add(bin, lid);
  });

  // Coiled spare orange-hemp mooring line resting on the foreground concrete near the corner
  const spareRopeMat = createAnimeMaterial({ color: PALETTE.ropeOrange, map: textures.mooringRope, wetness: 0.5 });
  for (let c = 0; c < 3; c++) {
    const rCoil = new THREE.Mesh(new THREE.TorusGeometry(0.26 - c * 0.045, 0.032, 6, 16), spareRopeMat);
    rCoil.rotation.x = Math.PI / 2;
    rCoil.position.set(-1.35, QY + 0.032 + c * 0.045, 9.65);
    rCoil.castShadow = true;
    root.add(rCoil);
  }

  // Painted steel coastal safety bollards & chain bar near the Waiting Room entrance apron
  const postYellow = createAnimeMaterial({ color: 0x4b7888, wetness: 0.45 });
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.72, 8), postYellow);
    sp.position.set(-8.6 + i * 1.4, QY + 0.36, 11.15);
    sp.castShadow = true;
    addHullOutline(sp, 0.008);
    root.add(sp);
  }
  const railBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.85, 6), postYellow);
  railBar.rotation.z = Math.PI / 2;
  railBar.position.set(-7.2, QY + 0.62, 11.15);
  root.add(railBar);

  // =========================================================================
  // 5. DRYING FISHING NET RACK, FLOAT STRINGS, WINDSOCK & HARBOR PENNANT FLAGS
  // =========================================================================
  const netRack = createNetRackAndFloats(textures);
  netRack.group.position.set(-3.92, QY, -2.18);
  netRack.group.rotation.y = 0.14;
  root.add(netRack.group);

  const windsock = createWindsock();
  windsock.group.position.set(-2.78, QY, -6.08);
  root.add(windsock.group);

  const flagBreakwater = createHarborFlag(0xea6a44, 2.35);
  flagBreakwater.group.position.set(2.95, DIORAMA.BREAKWATER_Y, -7.12);
  root.add(flagBreakwater.group);

  const flagQuay = createHarborFlag(0x52a8b8, 2.15);
  flagQuay.group.position.set(-3.55, QY, -3.45);
  root.add(flagQuay.group);

  // =========================================================================
  // 6. WET STACKED FISH CRATES, LONG-HANDLED LANDING NETS & BUCKETS
  // =========================================================================
  const exteriorStacks = [
    [-5.12, -2.68, 3, [0xf3f8fa, 0x4e96b8, 0xf3f8fa], true],
    [-5.12, -2.02, 2, [0x4e96b8, 0xf3f8fa], false],
    [-5.18, 1.38, 3, [0xf3f8fa, 0xf3f8fa, 0x4e96b8], true],
    [5.35, 9.85, 2, [0x4e96b8, 0xf3f8fa], false],
    [-4.35, 6.25, 2, [0xf3f8fa, 0x4e96b8], false],
  ];
  for (const [cx, cz, cnt, cols, topIce] of exteriorStacks) {
    for (let k = 0; k < cnt; k++) {
      const cr = createFishCrate(cols[k % cols.length], { withIce: topIce && k === cnt - 1 });
      cr.position.set(cx + (rng() - 0.5) * 0.04, QY + k * 0.245, cz + (rng() - 0.5) * 0.04);
      cr.rotation.y = (rng() - 0.5) * 0.28;
      root.add(cr);
    }
  }

  // Long-handled landing nets & plastic buckets leaning against Warehouse & Waiting Room walls!
  const makeLandingNet = () => {
    const n = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.018, 1.65, 6),
      createAnimeMaterial({ color: 0xb08b5e, wetness: 0.35 })
    );
    pole.position.y = 0.82;
    const hoop = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.014, 6, 14),
      createAnimeMaterial({ color: 0x4d6c78 })
    );
    hoop.position.set(0, 1.82, 0);
    const bag = new THREE.Mesh(
      new THREE.ConeGeometry(0.21, 0.38, 10, 1, true),
      createAnimeMaterial({ color: 0x6ba6a2, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    bag.rotation.x = Math.PI / 2;
    bag.position.set(0, 1.82, -0.18);
    n.add(pole, hoop, bag);
    return n;
  };

  const makeBucket = (colHex) => {
    const b = new THREE.Group();
    const pail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.12, 0.28, 12),
      createAnimeMaterial({ color: colHex, wetness: 0.55, rimStrength: 0.28 })
    );
    pail.position.y = 0.14;
    pail.castShadow = true;
    addHullOutline(pail, 0.008);
    const bail = new THREE.Mesh(
      new THREE.TorusGeometry(0.15, 0.007, 5, 12, Math.PI),
      createAnimeMaterial({ color: 0xb8c6cc })
    );
    bail.position.y = 0.26;
    bail.rotation.x = 0.4;
    b.add(pail, bail);
    return b;
  };

  const net1 = makeLandingNet();
  net1.position.set(-5.58, QY, 1.56);
  net1.rotation.set(0.15, 0.4, 0.24);
  const net2 = makeLandingNet();
  net2.position.set(-5.58, QY, 1.32);
  net2.rotation.set(-0.1, 0.2, 0.21);
  root.add(net1, net2);

  const b1 = makeBucket(0x4b9bc0);
  b1.position.set(-5.42, QY, 1.05);
  const b2 = makeBucket(0xe8eff0);
  b2.position.set(-5.52, QY, 2.86);
  const b3 = makeBucket(0xeb9b46);
  b3.position.set(5.12, QY, 9.25);
  root.add(b1, b2, b3);

  // =========================================================================
  // 7. FLOATING NUMBERED MOORING BUOYS (涂有褪色编号的系船浮标: 02, 05, 08)
  // =========================================================================
  const buoySpecs = [
    { num: '02', x: 6.85, z: -2.15, accent: '#e87246', phase: 0.4 },
    { num: '05', x: 5.25, z: 1.48, accent: '#de8b40', phase: 2.1 },
    { num: '08', x: 1.52, z: -2.15, accent: '#e26c48', phase: 3.9 },
  ];
  const buoys = [];
  for (const bs of buoySpecs) {
    const bg = new THREE.Group();
    const tex = textures.makeBuoyTexture(bs.num, bs.accent);
    const mat = createAnimeMaterial({ color: 0xffffff, map: tex, wetness: 0.58, rimStrength: 0.3 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.54, 14), mat);
    body.castShadow = true;
    addHullOutline(body, 0.012);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.31, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.5), mat);
    cap.position.y = 0.26;
    const topRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.085, 0.022, 6, 12),
      createAnimeMaterial({ color: 0x6c4c3d, wetness: 0.4 })
    );
    topRing.position.y = 0.58;
    // Underwater mooring chain descending toward seabed!
    const chain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 2.55, 5),
      createAnimeMaterial({ color: 0x52453d, submergeTint: 0.9 })
    );
    chain.position.y = -1.45;

    bg.add(body, cap, topRing, chain);
    bg.position.set(bs.x, 0, bs.z);
    root.add(bg);
    buoys.push({ group: bg, spec: bs });
  }

  // =========================================================================
  // DETERMINISTIC UPDATE FUNCTION (Sequential Sea Gusts + Wake Buoy Rocking!)
  // =========================================================================
  const animateFlag = (flagObj, wx, wz, t, phase) => {
    const wind = evalLocalWind(wx, wz, t);
    const pos = flagObj.flag.geometry.attributes.position;
    const base = flagObj.flag.userData.basePos;
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3]; // 0 at pole, -0.82 at tip
      const by = base[i * 3 + 1];
      const frac = Math.abs(bx) / 0.82;
      const wave = Math.sin(t * (5.2 + wind * 5.0) - frac * 5.2 + phase) * (0.04 + wind * 0.09) * frac;
      const droop = -(1.0 - Math.min(1, wind * 1.15)) * 0.16 * frac * frac;
      pos.setXYZ(i, bx, by + droop, wave);
    }
    pos.needsUpdate = true;
  };

  function update(t, evalWakeRockAt = null) {
    // 1. Breakwater & quay pennant flags waving sequentially with propagating sea gust!
    animateFlag(flagBreakwater, 2.95, -7.12, t, 0.5);
    animateFlag(flagQuay, -3.55, -3.45, t, 2.1);

    // 2. Windsock tilting & rippling with local sea wind strength!
    const wsWind = evalLocalWind(-2.78, -6.08, t);
    // Low wind droops gently downward (-0.42 rad); strong sea gust lifts it nearly horizontal!
    const liftAngle = -0.46 + Math.min(1.0, wsWind * 0.82) * 0.44;
    windsock.pivot.rotation.y = Math.sin(t * 0.9) * 0.12 - 0.18;
    for (let i = 0; i < windsock.segments.length; i++) {
      const seg = windsock.segments[i];
      const flutter = Math.sin(t * (4.5 + wsWind * 4.2) - i * 0.9) * (0.04 + wsWind * 0.08);
      seg.rotation.z = i === 0 ? liftAngle : flutter * 0.7 - 0.03;
      seg.rotation.y = flutter;
    }

    // 3. Drying fishing net & hanging float ball strings billowing sequentially as wind gust passes!
    const netWind = evalLocalWind(-3.92, -2.18, t);
    const nPos = netRack.netMesh.geometry.attributes.position;
    const nBase = netRack.netMesh.userData.basePos;
    for (let i = 0; i < nPos.count; i++) {
      const bx = nBase[i * 3];
      const by = nBase[i * 3 + 1]; // 0 at top bar .. -1.32 at bottom
      const bz = nBase[i * 3 + 2];
      const frac = Math.abs(by) / 1.32;
      const push = -(0.04 + netWind * 0.24) * frac * frac;
      const ripple = Math.sin(t * (3.2 + netWind * 3.8) + bz * 2.2 - frac * 3.0) * (0.025 + netWind * 0.065) * frac;
      nPos.setXYZ(i, bx + push + ripple, by + Math.abs(push) * 0.22, bz);
    }
    nPos.needsUpdate = true;

    for (const fs of netRack.floatStrings) {
      for (let b = 0; b < fs.balls.length; b++) {
        const ball = fs.balls[b];
        const swing = -(0.03 + netWind * 0.16) * ball.userData.sag + Math.sin(t * 2.9 + b * 0.7 + fs.phase) * 0.035 * netWind * ball.userData.sag;
        ball.position.x = swing;
      }
    }

    // 4. Davit crane hanging hook gently pendulum-swaying in sea breeze
    const davitWind = evalLocalWind(5.68, 8.92, t);
    davit.hoistPivot.rotation.z = Math.sin(t * 1.45) * (0.025 + davitWind * 0.045) - davitWind * 0.04;

    // 5. Floating numbered buoys bobbing & rocking sequentially when Boat 4's wake wave arrives!
    for (const b of buoys) {
      const wake = evalWakeRockAt ? evalWakeRockAt(b.spec.x, b.spec.z) : 0;
      const wy = evalWaveHeight(b.spec.x, b.spec.z, t) + wake * 0.085;
      b.group.position.y = wy + 0.02;
      b.group.rotation.z = Math.sin(t * 1.65 + b.spec.phase) * 0.09 + wake * 0.28;
      b.group.rotation.x = Math.cos(t * 1.38 + b.spec.phase) * 0.08 + wake * 0.22;
      b.group.rotation.y = Math.sin(t * 0.45 + b.spec.phase) * 0.25;
    }
  }

  return {
    root,
    umbrella,
    lampDripPoints,
    bollardGullSpot: new THREE.Vector3(3.85, QY + 0.42, 5.72),
    update,
  };
}
