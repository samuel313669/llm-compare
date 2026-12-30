import * as THREE from 'three';
import {
  DIORAMA,
  PALETTE,
  SHARED_UNIFORMS,
  clamp,
  lerp,
  smoothstep,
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
 * Creates a sculpted Japanese coastal fishing boat hull geometry.
 * Local coordinates: bow along +X, stern along -X, keel at Y=-0.38, gunwale at Y=+0.45.
 */
function createBoatHullGeometry(length, beam, depth) {
  const segL = 18;
  const segW = 10;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segL; i++) {
    const u = i / segL; // 0 = stern (-L/2), 1 = bow (+L/2)
    const x = (u - 0.5) * length;
    // Classic flared Japanese coastal fishing boat planform: wide stern, pinched flared bow
    const bw = u < 0.55 ? 0.88 + 0.12 * Math.sin((u / 0.55) * Math.PI * 0.5) : Math.pow(Math.cos(((u - 0.55) / 0.45) * Math.PI * 0.5), 0.72);
    const halfB = Math.max(0.02, bw * beam * 0.5);
    // Graceful upward sheer curve rising toward the bow!
    const sheer = Math.pow(u, 2.2) * 0.28 + Math.pow(1 - u, 2.5) * 0.06;

    for (let j = 0; j <= segW; j++) {
      const v = j / segW; // 0 = port gunwale, 0.5 = keel bottom, 1 = starboard gunwale
      const s = (v - 0.5) * 2.0; // -1 .. +1
      const absS = Math.abs(s);
      // Slight chine flare for clean anime hull silhouette
      const z = Math.sign(s) * Math.pow(absS, 0.78) * halfB;
      const y = -depth * 0.44 * Math.pow(1 - absS, 1.35) + (depth * 0.56 + sheer) * Math.pow(absS, 1.65);
      positions.push(x, y, z);
      uvs.push(u, absS);
    }
  }

  for (let i = 0; i < segL; i++) {
    for (let j = 0; j < segW; j++) {
      const a = i * (segW + 1) + j;
      const b = a + (segW + 1);
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Creates a crisp orange-and-white marine lifebuoy ring.
 */
function createLifebuoy() {
  const g = new THREE.Group();
  const orangeMat = createAnimeMaterial({ color: PALETTE.lifebuoyOrange, wetness: 0.42, rimStrength: 0.28 });
  const whiteMat = createAnimeMaterial({ color: 0xf9fcfc, wetness: 0.42 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.055, 8, 16), orangeMat);
  addHullOutline(ring, 0.008);
  g.add(ring);

  // 4 reflective white quadrant bands
  const bandGeom = new THREE.TorusGeometry(0.18, 0.058, 7, 6, Math.PI * 0.18);
  for (let k = 0; k < 4; k++) {
    const b = new THREE.Mesh(bandGeom, whiteMat);
    b.rotation.z = k * Math.PI * 0.5 - Math.PI * 0.09;
    g.add(b);
  }
  return g;
}

/**
 * Builds the richly detailed visible cockpit interior required by Section 5.2:
 * - Helm wheel (船舵)
 * - Softly glowing radar screen (with animated sweep!) & fishfinder sonar (雷达屏与鱼探仪)
 * - Clipped nautical chart & tide table (海图与潮汐表)
 * - Stainless thermos & blue-rim enamel mug (保温壶与搪瓷杯)
 * - Bright yellow raincoat hanging on wall hook (挂在钩上的黄色雨衣)
 * - Window omamori charm & polaroid fish catch photos (护身符与渔获照片)
 */
function buildCockpitInterior(textures, { compact = false } = {}) {
  const interior = new THREE.Group();
  const dashMat = createAnimeMaterial({ color: 0xdce6e8, shadowLift: 0.52 });
  const woodMat = createAnimeMaterial({ color: PALETTE.woodWarm, shadowLift: 0.45 });
  const metalMat = createAnimeMaterial({ color: 0xc8d8de, wetness: 0.35, shadowLift: 0.48 });

  // Steering console & dashboard shelf at forward end of cabin (x = +0.42)
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, compact ? 0.82 : 1.04), dashMat);
  consoleBox.position.set(0.36, 0.28, 0);
  addEdgeOutline(consoleBox, 32, PALETTE.inkSoft, 0.5);
  interior.add(consoleBox);

  // 1. Ship's Helm Wheel (船舵) with wooden spokes & hub
  const helmGroup = new THREE.Group();
  helmGroup.position.set(0.11, 0.52, -0.18);
  helmGroup.rotation.y = Math.PI / 2;
  helmGroup.rotation.x = -0.32;
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 7, 16), woodMat);
  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 8), metalMat);
  wheelHub.rotation.x = Math.PI / 2;
  helmGroup.add(wheelRim, wheelHub);
  for (let s = 0; s < 6; s++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.38, 5), woodMat);
    spoke.rotation.z = (s / 6) * Math.PI;
    helmGroup.add(spoke);
  }
  interior.add(helmGroup);

  // Throttle control lever beside wheel
  const throttle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), metalMat);
  throttle.position.set(0.19, 0.62, -0.02);
  throttle.rotation.z = -0.3;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 7, 6), createAnimeMaterial({ color: 0xd94d3f }));
  knob.position.set(0.22, 0.69, -0.02);
  interior.add(throttle, knob);

  // 2. Softly Glowing Marine Radar Screen (微光雷达屏) + Animated Sweep Hand!
  const bezelMat = createAnimeMaterial({ color: 0x33444c });
  const radarBox = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.26), bezelMat);
  radarBox.position.set(0.35, 0.68, -0.24);
  radarBox.rotation.y = -0.18;
  const radarScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.21, 0.19),
    new THREE.MeshBasicMaterial({ map: textures.radarScreen })
  );
  radarScreen.rotation.y = -Math.PI / 2;
  radarScreen.position.set(-0.064, 0, 0);
  radarBox.add(radarScreen);

  // Animated bright phosphor radar sweep arm
  const radarSweepPivot = new THREE.Group();
  radarSweepPivot.position.set(-0.068, 0, 0);
  const sweepBar = new THREE.Mesh(
    new THREE.PlaneGeometry(0.008, 0.085),
    new THREE.MeshBasicMaterial({ color: 0xaaffdf, side: THREE.DoubleSide })
  );
  sweepBar.rotation.y = -Math.PI / 2;
  sweepBar.position.y = 0.04;
  radarSweepPivot.add(sweepBar);
  radarBox.add(radarSweepPivot);
  interior.add(radarBox);

  // 3. Softly Glowing Fishfinder Sonar Display (鱼探仪)
  const finderBox = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.21, 0.25), bezelMat);
  finderBox.position.set(0.36, 0.67, 0.06);
  finderBox.rotation.y = 0.16;
  const finderScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.21, 0.16),
    new THREE.MeshBasicMaterial({ map: textures.fishfinderScreen })
  );
  finderScreen.rotation.y = -Math.PI / 2;
  finderScreen.position.set(-0.06, 0, 0);
  finderBox.add(finderScreen);
  interior.add(finderBox);

  // 4. Clipped Nautical Chart & Tide Table on Clipboard (海图与潮汐表)
  const chartGroup = new THREE.Group();
  chartGroup.position.set(0.34, 0.585, 0.34);
  chartGroup.rotation.set(0.0, -0.25, 0.16);
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.018, 0.36), woodMat);
  const chartPaper = new THREE.Mesh(
    new THREE.PlaneGeometry(0.25, 0.33),
    createAnimeMaterial({ color: 0xffffff, map: textures.nauticalChart, shadowLift: 0.65 })
  );
  chartPaper.rotation.x = -Math.PI / 2;
  chartPaper.rotation.z = Math.PI / 2;
  chartPaper.position.y = 0.012;
  const clip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.025, 0.10), metalMat);
  clip.position.set(0.11, 0.02, 0);
  chartGroup.add(board, chartPaper, clip);
  interior.add(chartGroup);

  // 5. Brushed Stainless Thermos & White Blue-Rim Enamel Mug (保温壶与搪瓷杯)
  const thermos = new THREE.Group();
  thermos.position.set(0.24, 0.56, 0.44);
  const tCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.046, 0.22, 10), metalMat);
  tCyl.position.y = 0.11;
  const tCap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.055, 10), createAnimeMaterial({ color: 0x3b6878 }));
  tCap.position.y = 0.24;
  thermos.add(tCyl, tCap);
  interior.add(thermos);

  const mug = new THREE.Group();
  mug.position.set(0.21, 0.56, 0.32);
  const mugCup = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.035, 0.085, 10), createAnimeMaterial({ color: 0xf9fbfa, shadowLift: 0.6 }));
  mugCup.position.y = 0.042;
  const mugRim = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.006, 6, 12), createAnimeMaterial({ color: 0x326a88 }));
  mugRim.rotation.x = Math.PI / 2;
  mugRim.position.y = 0.084;
  const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.006, 5, 10, Math.PI), createAnimeMaterial({ color: 0xf9fbfa }));
  mugHandle.rotation.z = -Math.PI / 2;
  mugHandle.position.set(-0.036, 0.042, 0);
  mug.add(mugCup, mugRim, mugHandle);
  interior.add(mug);

  if (!compact) {
    // Captain's swivel seat
    const seat = new THREE.Group();
    seat.position.set(-0.22, 0, -0.18);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.36, 8), bezelMat);
    ped.position.y = 0.18;
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.34), createAnimeMaterial({ color: 0x456b7a }));
    cushion.position.y = 0.39;
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.32, 0.32), createAnimeMaterial({ color: 0x456b7a }));
    backrest.position.set(-0.14, 0.56, 0);
    seat.add(ped, cushion, backrest);
    interior.add(seat);
  }

  // 6. Bright Yellow Raincoat Hanging on Cabin Side Hook (挂在钩上的黄色雨衣)
  const coatGroup = new THREE.Group();
  coatGroup.position.set(-0.34, 0.62, compact ? 0.42 : 0.52);
  const coatMat = createAnimeMaterial({ color: PALETTE.raincoatYellow, wetness: 0.48, rimStrength: 0.25, shadowLift: 0.5 });
  const coatTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, 0.56, 8), coatMat);
  coatTorso.scale.set(0.65, 1, 1.0);
  coatTorso.position.y = -0.18;
  const coatHood = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), coatMat);
  coatHood.position.set(0, 0.12, -0.02);
  const coatSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.34, 7), coatMat);
  coatSleeve.position.set(0.09, -0.12, -0.02);
  coatSleeve.rotation.z = 0.18;
  addHullOutline(coatTorso, 0.009);
  coatGroup.add(coatTorso, coatHood, coatSleeve);
  interior.add(coatGroup);

  // 7. Omamori Charm (护身符) & Taped Polaroid Fish Catch Photos (渔获照片) right by the window!
  const omamori = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.13, 0.08),
    createAnimeMaterial({ color: 0xffffff, map: textures.omamoriCharm, shadowLift: 0.65 })
  );
  omamori.position.set(0.46, 0.96, 0.45);
  omamori.rotation.y = 0.35;
  interior.add(omamori);

  for (let p = 0; p < 2; p++) {
    const photo = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 0.16),
      createAnimeMaterial({ color: 0xffffff, map: textures.catchPhoto, shadowLift: 0.65, side: THREE.DoubleSide })
    );
    photo.position.set(0.28 - p * 0.16, 0.88 - p * 0.04, compact ? -0.44 : -0.54);
    photo.rotation.z = (p === 0 ? 0.12 : -0.09);
    interior.add(photo);
  }

  return { interior, radarSweepPivot };
}

/**
 * Builds one complete Japanese coastal fishing / sport boat with crisp white hull,
 * localized rust streaks, tire fenders, lifebuoys, radar dome, awning frame, and visible cockpit interior!
 */
function createFishingBoat(textures, spec) {
  const {
    name,
    code,
    length = 4.3,
    beam = 1.55,
    depth = 0.82,
    bottomColor = PALETTE.boatHullRed,
    fullCabin = true,
    fenderSide = 1, // +1 = starboard (+Z), -1 = port (-Z)
  } = spec;

  const boatRoot = new THREE.Group();
  boatRoot.name = `boat_${name}`;

  const whiteHullMat = createAnimeMaterial({
    color: PALETTE.boatWhite,
    map: textures.boatHullWhite,
    wetness: 0.46,
    rimStrength: 0.30,
    side: THREE.DoubleSide,
  });
  const cabinWhiteMat = createAnimeMaterial({
    color: 0xf7fbfc,
    wetness: 0.42,
    rimStrength: 0.28,
    shadowLift: 0.4,
  });
  const cabinCeilMat = createAnimeMaterial({
    color: 0xeaf3f5,
    caustics: 0.82, // Shimmering water caustics reflected on interior cabin roof & overhang!
    shadowLift: 0.5,
    side: THREE.DoubleSide,
  });
  const bottomHullMat = createAnimeMaterial({
    color: bottomColor,
    wetness: 0.5,
    submergeTint: 0.75,
  });
  const deckMat = createAnimeMaterial({
    color: 0xcfe2e4,
    wetness: 0.55,
    rimStrength: 0.18,
  });
  const frameMat = createAnimeMaterial({ color: 0x4b6a78, wetness: 0.35 });
  const rustPipeMat = createAnimeMaterial({ color: 0x7e6456, wetness: 0.35 });
  const tireMat = createAnimeMaterial({ color: 0x263136, wetness: 0.5 });
  const glassMat = createAnimeGlassMaterial({ tint: 0xdff6f8, opacity: 0.18, streakOpacity: 0.25 });

  // 1. Sculpted White Hull + Anti-Fouling Lower Hull Strip + Interior Deck Floor
  const hullGeom = createBoatHullGeometry(length, beam, depth);
  const hull = new THREE.Mesh(hullGeom, whiteHullMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  addHullOutline(hull, 0.016);
  boatRoot.add(hull);

  // Subtle lower anti-fouling red/teal keel boot stripe
  const lowerHull = new THREE.Mesh(hullGeom, bottomHullMat);
  lowerHull.scale.set(0.992, 0.54, 0.992);
  lowerHull.position.y = -0.17;
  boatRoot.add(lowerHull);

  // Flat aft/mid working deck inside gunwales
  const deck = new THREE.Mesh(new THREE.BoxGeometry(length * 0.84, 0.08, beam * 0.84), deckMat);
  deck.position.set(-length * 0.04, 0.16, 0);
  deck.receiveShadow = true;
  boatRoot.add(deck);

  // Stern transom plate
  const transom = new THREE.Mesh(new THREE.BoxGeometry(0.10, depth * 0.78, beam * 0.86), whiteHullMat);
  transom.position.set(-length * 0.48, 0.18, 0);
  addEdgeOutline(transom, 32);
  boatRoot.add(transom);

  // Gunwale dark rubber rub-rail along port & starboard
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(length * 0.88, 0.055, 0.06), frameMat);
    rail.position.set(-0.02, 0.46, s * beam * 0.46);
    boatRoot.add(rail);
  }

  // Japanese boat name plates on both bow sides
  const nameTex = textures.makeBoatNamePlate(name, code);
  const plateMat = createAnimeMaterial({ color: 0xffffff, map: nameTex, wetness: 0.4 });
  for (const s of [-1, 1]) {
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.19), plateMat);
    plate.position.set(length * 0.18, 0.30, s * (beam * 0.46 + 0.01));
    plate.rotation.y = s > 0 ? 0 : Math.PI;
    boatRoot.add(plate);
  }

  // 2. Wheelhouse / Cockpit Structure with CLEAR GLASS & OPEN AFT DOOR + FULL INTERIOR!
  const cabinGroup = new THREE.Group();
  cabinGroup.position.set(fullCabin ? 0.18 : 0.10, 0.20, 0);
  boatRoot.add(cabinGroup);

  const cabL = fullCabin ? 1.56 : 1.05;
  const cabW = beam * (fullCabin ? 0.76 : 0.66);
  const cabH = fullCabin ? 1.18 : 0.98;
  const waistH = 0.44;

  // Lower solid white cabin skirt (port, starboard, forward)
  const frontSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, waistH, cabW), cabinWhiteMat);
  frontSkirt.position.set(cabL * 0.5, waistH * 0.5, 0);
  frontSkirt.castShadow = true;
  addEdgeOutline(frontSkirt, 32);
  cabinGroup.add(frontSkirt);

  for (const s of [-1, 1]) {
    const sideSkirt = new THREE.Mesh(new THREE.BoxGeometry(cabL, waistH, 0.07), cabinWhiteMat);
    sideSkirt.position.set(0, waistH * 0.5, s * (cabW * 0.5 - 0.035));
    sideSkirt.castShadow = true;
    addEdgeOutline(sideSkirt, 32);
    cabinGroup.add(sideSkirt);
  }

  // Slim window pillars (leaving massive transparent window openings so cockpit interior shines through!)
  const winH = cabH - waistH - 0.08;
  const pillarPositions = [
    [cabL * 0.5, cabW * 0.5 - 0.03],
    [cabL * 0.5, -cabW * 0.5 + 0.03],
    [0.05, cabW * 0.5 - 0.03],
    [0.05, -cabW * 0.5 + 0.03],
    [-cabL * 0.5, cabW * 0.5 - 0.03],
    [-cabL * 0.5, -cabW * 0.5 + 0.03],
  ];
  for (const [px, pz] of pillarPositions) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.065, winH, 0.065), cabinWhiteMat);
    p.position.set(px, waistH + winH * 0.5, pz);
    p.castShadow = true;
    cabinGroup.add(p);
  }

  // Crystal-clear anime cockpit glass (forward angled windshield + port/starboard side windows; aft door left OPEN!)
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(cabW - 0.12, winH), glassMat);
  frontGlass.rotation.y = Math.PI / 2;
  frontGlass.position.set(cabL * 0.5, waistH + winH * 0.5, 0);
  frontGlass.renderOrder = 5;
  cabinGroup.add(frontGlass);

  for (const s of [-1, 1]) {
    const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(cabL - 0.12, winH), glassMat);
    sideGlass.position.set(0, waistH + winH * 0.5, s * (cabW * 0.5 - 0.03));
    sideGlass.renderOrder = 5;
    cabinGroup.add(sideGlass);
  }

  // Cabin roof slab + overhanging visor + interior caustic-lit underside!
  const roof = new THREE.Mesh(new THREE.BoxGeometry(cabL + 0.34, 0.09, cabW + 0.14), cabinWhiteMat);
  roof.position.set(0.04, cabH, 0);
  roof.castShadow = true;
  roof.receiveShadow = true;
  addEdgeOutline(roof, 30);
  cabinGroup.add(roof);

  const roofUnderside = new THREE.Mesh(new THREE.PlaneGeometry(cabL + 0.24, cabW + 0.06), cabinCeilMat);
  roofUnderside.rotation.x = Math.PI / 2;
  roofUnderside.position.set(0.04, cabH - 0.052, 0);
  cabinGroup.add(roofUnderside);

  // Build and mount FULL VISIBLE COCKPIT INTERIOR!
  const { interior, radarSweepPivot } = buildCockpitInterior(textures, { compact: !fullCabin });
  if (!fullCabin) interior.scale.set(0.84, 0.86, 0.84);
  cabinGroup.add(interior);

  // 3. Cabin Roof Equipment: Mast, Whip Antennas, Radome, Metal Sun-Awning Frame & Navigation Lights!
  const mastH = fullCabin ? 1.12 : 0.78;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, mastH, 7), frameMat);
  mast.position.set(0.08, cabH + mastH * 0.5, 0);
  mast.castShadow = true;
  cabinGroup.add(mast);

  // Cross-yard spreader bar + masthead light
  const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.68, 6), frameMat);
  yard.rotation.x = Math.PI / 2;
  yard.position.set(0.08, cabH + mastH * 0.72, 0);
  cabinGroup.add(yard);

  // White marine radome (雷达罩) perched on cabin roof
  if (fullCabin) {
    const radomePed = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.14, 8), frameMat);
    radomePed.position.set(0.35, cabH + 0.11, 0);
    const radome = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 14), cabinWhiteMat);
    radome.position.set(0.35, cabH + 0.22, 0);
    addHullOutline(radome, 0.01);
    cabinGroup.add(radomePed, radome);
  }

  // Slender whip VHF antennas tilting gracefully aft
  for (const az of [-0.36, 0.36]) {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.010, 1.15, 5), frameMat);
    ant.position.set(-0.22, cabH + 0.56, az);
    ant.rotation.z = 0.22;
    cabinGroup.add(ant);
  }

  // Port (red) and Starboard (green) navigation lamps
  const portLight = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.06), createAnimeMaterial({ color: 0xe64c3c, emissive: 0xe64c3c, emissiveIntensity: 0.3 }));
  portLight.position.set(0.22, cabH + 0.08, -cabW * 0.52);
  const stbdLight = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.06), createAnimeMaterial({ color: 0x3ec47c, emissive: 0x3ec47c, emissiveIntensity: 0.3 }));
  stbdLight.position.set(0.22, cabH + 0.08, cabW * 0.52);
  cabinGroup.add(portLight, stbdLight);

  // Aft Metal Sun-Awning / Bimini Pipe Frame (遮阳铁架) + translucent/canvas shade strip with ceiling caustics!
  const awnL = fullCabin ? 1.25 : 0.92;
  const awnX = -cabL * 0.5 - awnL * 0.5;
  const pipeGeomV = new THREE.CylinderGeometry(0.018, 0.018, cabH + 0.06, 6);
  for (const az of [-cabW * 0.48, cabW * 0.48]) {
    const post = new THREE.Mesh(pipeGeomV, rustPipeMat);
    post.position.set(-cabL * 0.5 - awnL + 0.05, cabH * 0.5, az);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, awnL, 6), rustPipeMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(awnX, cabH - 0.02, az);
    cabinGroup.add(post, bar);
  }
  const crossPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, cabW * 0.96, 6), rustPipeMat);
  crossPipe.rotation.x = Math.PI / 2;
  crossPipe.position.set(-cabL * 0.5 - awnL + 0.05, cabH - 0.02, 0);
  cabinGroup.add(crossPipe);

  // Sun-awning canvas top (catching water caustics underneath!)
  const awningCanopy = new THREE.Mesh(
    new THREE.PlaneGeometry(awnL - 0.06, cabW * 0.96),
    createAnimeMaterial({
      color: fullCabin ? 0x6296a6 : 0xeaf2f0,
      wetness: 0.45,
      caustics: 0.65,
      side: THREE.DoubleSide,
    })
  );
  awningCanopy.rotation.x = Math.PI / 2;
  awningCanopy.position.set(awnX, cabH - 0.01, 0);
  cabinGroup.add(awningCanopy);

  // 4. Exterior Gunwale Details: Orange-White Lifebuoy, Hanging Old Tire Fenders & Aft Fish Crates!
  const lifebuoy = createLifebuoy();
  lifebuoy.position.set(-0.15, 0.72, -fenderSide * (cabW * 0.52 + 0.04));
  lifebuoy.rotation.y = fenderSide > 0 ? Math.PI : 0;
  cabinGroup.add(lifebuoy);

  // 2–3 Old Tire Fenders hung along the quay-facing gunwale (kissing seawall when bobbing!)
  const fenderGeom = new THREE.TorusGeometry(0.145, 0.055, 7, 14);
  const fenderXs = [-length * 0.25, 0.05, length * 0.25];
  const fenders = [];
  for (const fx of fenderXs) {
    const fg = new THREE.Group();
    fg.position.set(fx, 0.22, fenderSide * (beam * 0.5 + 0.04));
    const tire = new THREE.Mesh(fenderGeom, tireMat);
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.28, 5), rustPipeMat);
    strap.position.y = 0.20;
    fg.add(tire, strap);
    boatRoot.add(fg);
    fenders.push(fg);
  }

  // Stacked bait/fish crate & coiled rope on aft deck
  const deckCrate = createFishCrate(0x4e96b8, { withIce: false });
  deckCrate.position.set(-length * 0.30, 0.20, -fenderSide * 0.20);
  deckCrate.rotation.y = 0.14;
  boatRoot.add(deckCrate);

  // Bow & Stern mooring cleats
  const bowCleatLocal = new THREE.Vector3(length * 0.36, 0.54, fenderSide * (beam * 0.28));
  const sternCleatLocal = new THREE.Vector3(-length * 0.38, 0.44, fenderSide * (beam * 0.36));
  const cleatGeom = new THREE.BoxGeometry(0.16, 0.04, 0.05);
  for (const cl of [bowCleatLocal, sternCleatLocal]) {
    const cm = new THREE.Mesh(cleatGeom, frameMat);
    cm.position.copy(cl);
    boatRoot.add(cm);
  }

  return {
    root: boatRoot,
    radarSweepPivot,
    fenders,
    bowCleatLocal,
    sternCleatLocal,
    length,
    beam,
  };
}

/**
 * Dynamic mooring rope that connects a quay bollard (with multiple neat coils!)
 * down to a moving boat cleat, dipping slightly toward water with darker wet lower color!
 */
function createDynamicMooringRope(bollardPos, boat, cleatLocal, ropeTex, dipExtra = 0.58) {
  const segs = 12;
  const radial = 5;
  const rad = 0.028;

  const vertCount = (segs + 1) * (radial + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      uvs[idx * 2] = j / radial;
      uvs[idx * 2 + 1] = i / segs;
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + (radial + 1);
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const normAttr = new THREE.BufferAttribute(normals, 3);
  const colAttr = new THREE.BufferAttribute(colors, 3);
  geom.setAttribute('position', posAttr);
  geom.setAttribute('normal', normAttr);
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setAttribute('color', colAttr);
  geom.setIndex(indices);

  const mat = createAnimeMaterial({
    color: 0xffffff,
    map: ropeTex,
    vertexColors: true,
    wetness: 0.45,
    rimStrength: 0.18,
  });

  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  mesh.frustumCulled = false;

  // 3 permanent coarse rope turns coiled tightly around the cast-iron bollard!
  const coilGroup = new THREE.Group();
  coilGroup.position.copy(bollardPos);
  const coilMat = createAnimeMaterial({ color: PALETTE.ropeOrange, map: ropeTex, wetness: 0.42 });
  for (let c = 0; c < 3; c++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.026, 6, 14), coilMat);
    coil.rotation.x = Math.PI / 2 + (c - 1) * 0.06;
    coil.position.y = 0.09 + c * 0.048;
    coilGroup.add(coil);
  }

  const p0 = new THREE.Vector3(bollardPos.x, bollardPos.y + 0.16, bollardPos.z);
  const p2 = new THREE.Vector3();
  const pMid = new THREE.Vector3();
  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const upRef = new THREE.Vector3(0, 1, 0);
  const sideA = new THREE.Vector3();
  const sideB = new THREE.Vector3();
  const dryCol = new THREE.Color(PALETTE.ropeOrange);
  const wetCol = new THREE.Color(PALETTE.ropeWet);
  const tmpCol = new THREE.Color();

  function updateRope(slackFactor = 1.0, visible = true) {
    mesh.visible = visible;
    if (!visible) return;
    p2.copy(cleatLocal);
    boat.root.localToWorld(p2);

    pMid.lerpVectors(p0, p2, 0.52);
    const dist = p0.distanceTo(p2);
    const sag = clamp(dipExtra * slackFactor + Math.max(0, 1.8 - dist) * 0.25, 0.22, 1.25);
    pMid.y = Math.min(p0.y, p2.y) - sag;

    // Evaluate quadratic Bezier p0 -> pMid -> p2 in-place (zero object allocations!)
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const omt = 1 - u;
      pt.set(
        omt * omt * p0.x + 2 * omt * u * pMid.x + u * u * p2.x,
        omt * omt * p0.y + 2 * omt * u * pMid.y + u * u * p2.y,
        omt * omt * p0.z + 2 * omt * u * pMid.z + u * u * p2.z
      );
      tan.set(
        2 * omt * (pMid.x - p0.x) + 2 * u * (p2.x - pMid.x),
        2 * omt * (pMid.y - p0.y) + 2 * u * (p2.y - pMid.y),
        2 * omt * (pMid.z - p0.z) + 2 * u * (p2.z - pMid.z)
      ).normalize();

      sideA.crossVectors(tan, upRef);
      if (sideA.lengthSq() < 1e-4) sideA.set(1, 0, 0);
      else sideA.normalize();
      sideB.crossVectors(sideA, tan).normalize();

      const wetAmt = 1.0 - smoothstep(-0.08, 0.45, pt.y);
      tmpCol.copy(dryCol).lerp(wetCol, wetAmt);

      for (let j = 0; j <= radial; j++) {
        const ang = (j / radial) * Math.PI * 2;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const nx = sideA.x * ca + sideB.x * sa;
        const ny = sideA.y * ca + sideB.y * sa;
        const nz = sideA.z * ca + sideB.z * sa;
        const idx = (i * (radial + 1) + j) * 3;
        positions[idx] = pt.x + nx * rad;
        positions[idx + 1] = pt.y + ny * rad;
        positions[idx + 2] = pt.z + nz * rad;
        normals[idx] = nx;
        normals[idx + 1] = ny;
        normals[idx + 2] = nz;
        colors[idx] = tmpCol.r;
        colors[idx + 1] = tmpCol.g;
        colors[idx + 2] = tmpCol.b;
      }
    }
    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  return { mesh, coilGroup, updateRope };
}

/**
 * Builds the 4 detailed harbor boats, dynamic mooring lines, and the cruising white fishing boat's
 * unmooring -> breakwater loop -> re-mooring choreography + cel-shaded white V-wake!
 */
export function buildHarborBoats(scene, textures) {
  const root = new THREE.Group();
  root.name = 'harbor_boats';
  scene.add(root);

  const QY = DIORAMA.QUAY_Y;

  // Define the 4 moored harbor boats (exact zero-collision berths from layout!)
  const boatSpecs = [
    {
      // Boat 1: Featured Cabin Sport/Fishing Boat along South Quay (Shot 7 cockpit close-up!)
      name: '第3潮見丸',
      code: 'SM-103',
      length: 4.35,
      beam: 1.56,
      depth: 0.82,
      bottomColor: PALETTE.boatHullRed,
      fullCabin: true,
      fenderSide: 1, // +Z kisses South Quay (Z = +5.4)
      homeX: 3.80,
      homeZ: 4.28,
      homeYaw: 0.0, // bow pointing +X
      bobFreq: 1.28,
      bobPhase: 0.3,
      bollards: [
        { pos: new THREE.Vector3(5.65, QY, 5.72), cleat: 'bow' },
        { pos: new THREE.Vector3(2.35, QY, 5.72), cleat: 'stern' },
      ],
    },
    {
      // Boat 2: Compact White Small Open/Half-Cabin Fishing Boat at West Quay L-corner
      name: '小波丸',
      code: 'SM-042',
      length: 3.55,
      beam: 1.36,
      depth: 0.72,
      bottomColor: PALETTE.boatHullTeal,
      fullCabin: false,
      fenderSide: -1, // with yaw = +PI/2 (bow -Z), local -Z is world -X (kisses West Quay X = -2.4!)
      homeX: -1.52,
      homeZ: 3.05,
      homeYaw: Math.PI / 2,
      bobFreq: 1.52,
      bobPhase: 1.9,
      bollards: [
        { pos: new THREE.Vector3(-2.72, QY, 1.55), cleat: 'bow' },
        { pos: new THREE.Vector3(-2.72, QY, 4.45), cleat: 'stern' },
      ],
    },
    {
      // Boat 3: Cabin Fishing Boat along West Quay North Berth
      name: '海星丸',
      code: 'SM-208',
      length: 3.95,
      beam: 1.46,
      depth: 0.78,
      bottomColor: PALETTE.boatHullRed,
      fullCabin: true,
      fenderSide: -1, // kisses West Quay X = -2.4!
      homeX: -1.48,
      homeZ: -1.15,
      homeYaw: Math.PI / 2,
      bobFreq: 1.18,
      bobPhase: 3.5,
      bollards: [
        { pos: new THREE.Vector3(-2.72, QY, -2.85), cleat: 'bow' },
        { pos: new THREE.Vector3(-2.72, QY, 0.45), cleat: 'stern' },
      ],
    },
    {
      // Boat 4: Outer-Berth White Cabin Fishing Boat (THE CRUISING BOAT! Moored at Short Breakwater inner face)
      name: '潮風丸',
      code: 'SM-315',
      length: 3.85,
      beam: 1.44,
      depth: 0.78,
      bottomColor: PALETTE.boatHullTeal,
      fullCabin: true,
      fenderSide: -1, // with yaw = 0 (bow +X), local -Z kisses Breakwater inner wall Z = -5.6!
      homeX: 2.15,
      homeZ: -4.68,
      homeYaw: 0.0,
      bobFreq: 1.38,
      bobPhase: 5.1,
      cruiser: true,
      bollards: [
        { pos: new THREE.Vector3(3.85, DIORAMA.BREAKWATER_Y, -5.92), cleat: 'bow' },
        { pos: new THREE.Vector3(0.45, DIORAMA.BREAKWATER_Y, -5.92), cleat: 'stern' },
      ],
    },
  ];

  const boats = [];
  const ropes = [];

  for (const spec of boatSpecs) {
    const boat = createFishingBoat(textures, spec);
    boat.spec = spec;
    boat.root.position.set(spec.homeX, 0, spec.homeZ);
    boat.root.rotation.y = spec.homeYaw;
    root.add(boat.root);
    boats.push(boat);

    boat.ropes = [];
    for (const bp of spec.bollards) {
      const cleat = bp.cleat === 'bow' ? boat.bowCleatLocal : boat.sternCleatLocal;
      const rope = createDynamicMooringRope(bp.pos, boat, cleat, textures.mooringRope, spec.cruiser ? 0.48 : 0.62);
      root.add(rope.mesh, rope.coilGroup);
      ropes.push(rope);
      boat.ropes.push(rope);
    }
  }

  // =========================================================================
  // CRUISING BOAT 4 BREAKWATER LOOP PATH & CEL-SHADED WHITE V-WAKE!
  // Smooth convex maritime excursion staying 100% over diorama harbor water,
  // passing the lighthouse & tetrapods, curving around the outer harbor mouth
  // & buoys, and returning neatly into its outer berth with >= 1.5u clearance!
  // =========================================================================
  const cruisePath = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(2.15, 0, -4.68),
      new THREE.Vector3(5.35, 0, -4.52),
      new THREE.Vector3(8.85, 0, -5.25),
      new THREE.Vector3(9.95, 0, -2.20),
      new THREE.Vector3(8.45, 0, 1.05),
      new THREE.Vector3(4.65, 0, 1.20),
      new THREE.Vector3(1.65, 0, -0.95),
      new THREE.Vector3(0.82, 0, -3.55),
    ],
    true,
    'catmullrom',
    0.48
  );

  // Build crisp cel-shaded white V-Wake mesh attached behind Boat 4!
  const wakeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: SHARED_UNIFORMS.uTime,
      uOpacity: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        // vUv.x = 0 at stern, 1 at trailing tail; vUv.y = 0..1 across V-width
        float along = vUv.x;
        float across = abs(vUv.y - 0.5) * 2.0;
        // Expanding Kelvin V-wake arms + foaming center propwash
        float vEdge = 0.22 + along * 0.72;
        float arm = (1.0 - smoothstep(0.02, 0.16, abs(across - vEdge))) * (1.0 - along * 0.82);
        float centerFoam = (1.0 - smoothstep(0.10, 0.34, across)) * (1.0 - along * 0.92) * 0.65;
        // Crisp anime bubbly breakup along wake
        float chop = step(0.15, sin(along * 26.0 - uTime * 9.0 + across * 7.0) + (1.0 - along) * 0.85);
        float mask = clamp((arm * 0.95 + centerFoam) * (0.45 + 0.55 * chop), 0.0, 1.0);
        float fadeTail = (1.0 - smoothstep(0.15, 1.0, along)) * smoothstep(0.0, 0.06, along);
        float alpha = mask * fadeTail * uOpacity * 0.88;
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(0.95, 0.99, 0.99, alpha);
      }
    `,
  });
  const wakeMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 2.9, 18, 6), wakeMat);
  wakeMesh.rotation.x = -Math.PI / 2;
  wakeMesh.position.set(-4.35, 0.055, 0);
  wakeMesh.renderOrder = 6;
  boats[3].root.add(wakeMesh);

  // =========================================================================
  // DETERMINISTIC UPDATE FUNCTION (Bobbing, Mooring Lines, Cruise Loop & Sequential Wake Waves!)
  // =========================================================================
  const cruiseCycle = 76.0;
  const departStart = 52.8; // Depart right ahead of Tour Shot 12 (t = 55..60s)!
  const cruiseDur = 21.0;   // Smooth ~21s full harbor cruise loop, returning cleanly by t = 73.8s

  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const boatPosExport = boats.map((b) => ({ x: b.spec.homeX, z: b.spec.homeZ, radius: b.length * 0.34, active: true }));

  function update(t) {
    // 1. Evaluate Boat 4 cruising state deterministically
    const c = t % cruiseCycle;
    let isCruising = false;
    let cruiseProgress = 0;
    let wakeStrength = 0;
    let wakeElapsed = 0;

    if (c >= departStart && c <= departStart + cruiseDur) {
      isCruising = true;
      const rawU = (c - departStart) / cruiseDur;
      // Smooth ease-out departure & smooth ease-in docking!
      cruiseProgress = smoothstep(0.0, 1.0, rawU) * 0.25 + rawU * 0.75;
      const speedEnv = smoothstep(0.0, 0.12, rawU) * (1.0 - smoothstep(0.86, 1.0, rawU));
      wakeStrength = speedEnv;
      wakeElapsed = c - departStart;
    }

    // Update Boat 4 position & wake uniforms
    const cruiser = boats[3];
    if (isCruising) {
      cruisePath.getPointAt(cruiseProgress % 1.0, tmpPos);
      cruisePath.getTangentAt(cruiseProgress % 1.0, tmpTan);
      const waveY = evalWaveHeight(tmpPos.x, tmpPos.z, t);
      cruiser.root.position.set(tmpPos.x, waveY + 0.04, tmpPos.z);
      const targetYaw = Math.atan2(-tmpTan.z, tmpTan.x);
      cruiser.root.rotation.y = targetYaw;
      // Slight dynamic bow rise & banking into turn
      cruiser.root.rotation.z = 0.035 * wakeStrength + Math.sin(t * 2.1) * 0.015;
      cruiser.root.rotation.x = Math.sin(t * 1.8) * 0.028;

      wakeMat.uniforms.uOpacity.value = wakeStrength;
      SHARED_UNIFORMS.uWakeCenter.value.set(tmpPos.x, tmpPos.z);
      SHARED_UNIFORMS.uWakeStrength.value = wakeStrength;
      SHARED_UNIFORMS.uWakeTime.value = (wakeElapsed % 4.5);
    } else {
      const waveY = evalWaveHeight(cruiser.spec.homeX, cruiser.spec.homeZ, t);
      cruiser.root.position.set(cruiser.spec.homeX, waveY, cruiser.spec.homeZ);
      cruiser.root.rotation.y = cruiser.spec.homeYaw + Math.sin(t * 0.55 + cruiser.spec.bobPhase) * 0.015;
      cruiser.root.rotation.x = Math.sin(t * cruiser.spec.bobFreq + cruiser.spec.bobPhase) * 0.024;
      cruiser.root.rotation.z = Math.cos(t * (cruiser.spec.bobFreq * 0.8) + cruiser.spec.bobPhase) * 0.018;
      wakeMat.uniforms.uOpacity.value = 0.0;
      SHARED_UNIFORMS.uWakeStrength.value = 0.0;
    }

    // Compute sequential wake wave ripple arrival at any world (x, z) from Boat 4's cruise!
    const evalWakeRockAt = (wx, wz) => {
      if (!isCruising || wakeStrength < 0.05) return 0;
      const dist = Math.hypot(wx - cruiser.root.position.x, wz - cruiser.root.position.z);
      // Phase-delayed wave packet radiating outward at 2.4 u/s
      const travelDelay = dist / 2.4;
      if (wakeElapsed < travelDelay) return 0;
      const age = wakeElapsed - travelDelay;
      const pulse = Math.exp(-Math.pow((age % 5.0) - 1.2, 2) / 1.8) * (1.0 - smoothstep(2.0, 14.5, dist));
      return pulse * wakeStrength * Math.sin((t - travelDelay) * 4.2);
    };

    // 2. Update Boats 1, 2, 3 with independent bobbing rhythms, fender quay bumps & sequential wake rocking!
    for (let i = 0; i < 3; i++) {
      const b = boats[i];
      const sp = b.spec;
      const wakeRock = evalWakeRockAt(sp.homeX, sp.homeZ);
      const waveY = evalWaveHeight(sp.homeX, sp.homeZ, t) + wakeRock * 0.055;
      // Subtle lateral drift so tire fenders occasionally nudge the masonry seawall softly
      const surge = Math.sin(t * (sp.bobFreq * 0.62) + sp.bobPhase) * 0.045;
      const sway = Math.cos(t * (sp.bobFreq * 0.48) + sp.bobPhase * 1.3) * 0.04;

      b.root.position.set(
        sp.homeX + Math.cos(sp.homeYaw) * surge - Math.sin(sp.homeYaw) * sway,
        waveY,
        sp.homeZ - Math.sin(sp.homeYaw) * surge - Math.cos(sp.homeYaw) * sway
      );
      b.root.rotation.y = sp.homeYaw + Math.sin(t * 0.52 + sp.bobPhase) * 0.018 + wakeRock * 0.03;
      b.root.rotation.x = Math.sin(t * sp.bobFreq + sp.bobPhase) * 0.028 + wakeRock * 0.075;
      b.root.rotation.z = Math.cos(t * (sp.bobFreq * 0.85) + sp.bobPhase) * 0.020 + wakeRock * 0.045;

      // Subtle fender sway
      for (let f = 0; f < b.fenders.length; f++) {
        b.fenders[f].rotation.x = Math.sin(t * 1.8 + sp.bobPhase + f) * 0.07;
      }
    }

    // 3. Spin glowing radar sweeps inside EVERY boat cockpit & flex dynamic mooring ropes taut/slack!
    for (let i = 0; i < boats.length; i++) {
      const b = boats[i];
      b.radarSweepPivot.rotation.x = -t * 2.2 - i * 1.4;
      b.root.updateMatrixWorld(true);
      const showRopes = !(b.spec.cruiser && isCruising);
      const slack = 0.82 + 0.34 * Math.sin(t * (b.spec.bobFreq * 0.72) + b.spec.bobPhase);
      for (const r of b.ropes) {
        r.updateRope(slack, showRopes);
      }
      boatPosExport[i].x = b.root.position.x;
      boatPosExport[i].z = b.root.position.z;
    }

    // Compute wake foam boost hitting tetrapods at breakwater tip (6.95, -6.55)
    const tetrapodWakeBoost = Math.abs(evalWakeRockAt(6.95, -6.55)) * 1.35;

    return {
      boatPositions: boatPosExport,
      cruiserPos: cruiser.root.position,
      isCruising,
      evalWakeRockAt,
      tetrapodWakeBoost,
    };
  }

  return {
    root,
    boats,
    update,
  };
}
