import * as THREE from '../vendor/three.module.min.js';
import {
  createToonMaterial,
  createClearGlassMaterial,
} from '../materials/toonMaterials.js';
import {
  createHarborSignTexture,
  createVendingMachineTexture,
  createBuoyTexture,
} from '../textures/proceduralTextures.js';
import { createFishCrateMesh } from './buildBuildings.js';
import { sampleCatenary, lerp } from '../utils/math.js';

/**
 * Creates a vertex-colored TubeGeometry along a 3D curve where rope segments below water (y < 0.12)
 * darken naturally into wet deep crimson-brown (粗缆绳浸水部分颜色变深).
 */
function buildWetDryRopeGeometry(points, radius = 0.036, tubularSegments = 18) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geom = new THREE.TubeGeometry(curve, tubularSegments, radius, 7, false);
  const pos = geom.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const dryCol = new THREE.Color(0xd9653b);
  const wetCol = new THREE.Color(0x5e2618);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const wetT = 1.0 - THREE.MathUtils.smoothstep(y, -0.08, 0.22);
    tmp.copy(dryCol).lerp(wetCol, wetT);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geom;
}

/**
 * Builds all quay street props, bollards & mooring lines, lamp posts & overhead wires,
 * human-just-left traces (two silver-grey instrument hard cases & leaning transparent rain-beaded umbrella),
 * drying net rack & float garlands, rusted winch & davit, numbered buoys, leaning net & bucket,
 * glowing vending machine with rusted awning, faded harbor warning sign, windsock & flags,
 * and the red-and-white breakwater lighthouse.
 */
export function buildProps(scene) {
  const root = new THREE.Group();
  root.name = 'HarborProps';
  const DECK_Y = 1.35;

  // Shared prop materials
  const matCastIron = createToonMaterial({
    color: 0x22292e, // Matte black cast-iron bollards (哑光黑色铸铁系船柱)
    wetness: 0.08,
    warmRim: 0.08,
  });
  const matRope = createToonMaterial({
    color: 0xffffff,
    wetness: 0.35,
    warmRim: 0.12,
  });
  matRope.vertexColors = true;

  const matLampMetal = createToonMaterial({ color: 0x4b646e, wetness: 0.4, warmRim: 0.2 });
  const matRust = createToonMaterial({ color: 0x7c4e3a, wetness: 0.3, warmRim: 0.14 });
  const matSilverCase = createToonMaterial({ color: 0xc2cdd1, wetness: 0.55, warmRim: 0.34 });
  const matSilverCase2 = createToonMaterial({ color: 0xb3c0c5, wetness: 0.55, warmRim: 0.34 });
  const matChrome = createToonMaterial({ color: 0xeef4f6, warmRim: 0.4 });
  const matWhiteBox = createToonMaterial({ color: 0xf4f8f8, wetness: 0.45, warmRim: 0.18 });
  const matBlueCrate = createToonMaterial({ color: 0x2f7eb0, wetness: 0.45, warmRim: 0.18 });
  const matWood = createToonMaterial({ color: 0x916948, warmRim: 0.14 });
  const matRedLighthouse = createToonMaterial({ color: 0xd64838, wetness: 0.4, warmRim: 0.22 });
  const matWhiteLighthouse = createToonMaterial({ color: 0xf5f9f9, wetness: 0.4, warmRim: 0.22 });

  // =========================================================================
  // 1. Red-and-White Striped Breakwater Lighthouse (小型红白相间灯塔, x=4.8, z=-9.7)
  // =========================================================================
  let lighthouseBeaconMat = null;
  let lighthouseBeamMesh = null;
  let lighthousePointLight = null;
  {
    const lh = new THREE.Group();
    lh.name = 'BreakwaterLighthouse';
    lh.position.set(4.8, 1.30, -9.7);

    // 5 alternating red & white tapered cylindrical bands
    const bandH = 0.72;
    for (let b = 0; b < 5; b++) {
      const rBot = lerp(0.66, 0.44, b / 5);
      const rTop = lerp(0.66, 0.44, (b + 1) / 5);
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop, rBot, bandH, 18),
        b % 2 === 0 ? matWhiteLighthouse : matRedLighthouse
      );
      seg.position.y = b * bandH + bandH * 0.5;
      seg.castShadow = true;
      seg.receiveShadow = true;
      lh.add(seg);
    }

    // Gallery platform & circular black railing
    const galleryY = 5 * bandH;
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.48, 0.14, 18), matWhiteLighthouse);
    gallery.position.y = galleryY + 0.05;
    lh.add(gallery);

    const railRing = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.018, 6, 20), matCastIron);
    railRing.rotation.x = Math.PI / 2;
    railRing.position.y = galleryY + 0.36;
    lh.add(railRing);
    for (let p = 0; p < 8; p++) {
      const a = (p / 8) * Math.PI * 2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.32, 6), matCastIron);
      post.position.set(Math.cos(a) * 0.58, galleryY + 0.20, Math.sin(a) * 0.58);
      lh.add(post);
    }

    // Clear glass lantern room + glowing Fresnel beacon (lights up during rare cloudy darkening!)
    const lanternGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.56, 14, 1, true),
      createClearGlassMaterial({ tint: 0xe4f7f9, opacity: 0.24 })
    );
    lanternGlass.position.y = galleryY + 0.38;
    lh.add(lanternGlass);

    lighthouseBeaconMat = new THREE.MeshBasicMaterial({ color: 0xffe494 });
    const beaconBulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), lighthouseBeaconMat);
    beaconBulb.position.y = galleryY + 0.36;
    lh.add(beaconBulb);

    lighthousePointLight = new THREE.PointLight(0xffdf85, 0.0, 14.0, 1.5);
    lighthousePointLight.position.set(0, galleryY + 0.38, 0);
    lh.add(lighthousePointLight);

    // Volumetric cel-shaded daytime beacon cone (invisible until cloud darkening triggers it!)
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe99e,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const beamGeom = new THREE.ConeGeometry(1.6, 7.5, 16, 1, true);
    beamGeom.translate(0, -3.75, 0);
    beamGeom.rotateZ(Math.PI / 2);
    lighthouseBeamMesh = new THREE.Mesh(beamGeom, beamMat);
    lighthouseBeamMesh.position.y = galleryY + 0.36;
    lighthouseBeamMesh.renderOrder = 6;
    lh.add(lighthouseBeamMesh);

    // Red conical cupola & finial
    const cupola = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.42, 16), matRedLighthouse);
    cupola.position.y = galleryY + 0.86;
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.35, 6), matCastIron);
    finial.position.y = galleryY + 1.18;
    lh.add(cupola, finial);

    root.add(lh);
  }

  // =========================================================================
  // 2. Matte-Black Cast-Iron Bollards & Coiled Wet/Dry Mooring Ropes (Section 4.2)
  // =========================================================================
  const bollards = [];
  const dynamicBoatRopes = [];

  const createBollardAt = (bx, bz) => {
    const bg = new THREE.Group();
    bg.position.set(bx, DECK_Y, bz);

    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.38), matCastIron);
    basePlate.position.y = 0.025;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.135, 0.38, 12), matCastIron);
    trunk.position.y = 0.21;
    trunk.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.12, 0.08, 12), matCastIron);
    cap.position.y = 0.41;
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.36, 8), matCastIron);
    horn.rotation.z = Math.PI / 2;
    horn.position.y = 0.31;
    bg.add(basePlate, trunk, cap, horn);

    // 3 tight rope coils wrapped around bollard trunk
    for (let c = 0; c < 3; c++) {
      const coil = new THREE.Mesh(
        new THREE.TorusGeometry(0.126, 0.032, 7, 14),
        createToonMaterial({ color: 0xd9653b, wetness: 0.3 })
      );
      coil.rotation.x = Math.PI / 2 + (c - 1) * 0.06;
      coil.position.y = 0.13 + c * 0.055;
      bg.add(coil);
    }

    root.add(bg);
    bollards.push(bg);
    return bg;
  };

  // West quay berth bollards (tied dynamically to Boats 1..4)
  const westBollardCoords = [
    { x: -5.55, z: 4.9 }, // Boat 1
    { x: -5.55, z: 1.5 }, // Boat 2 (Gull perch bollard!)
    { x: -5.55, z: -2.3 }, // Boat 3
    { x: -5.55, z: -6.8 }, // Boat 4
  ];
  westBollardCoords.forEach((bc, idx) => {
    createBollardAt(bc.x, bc.z);
    const ropeMesh = new THREE.Mesh(new THREE.BufferGeometry(), matRope);
    ropeMesh.castShadow = true;
    root.add(ropeMesh);
    dynamicBoatRopes.push({
      mesh: ropeMesh,
      anchor: new THREE.Vector3(bc.x + 0.12, DECK_Y + 0.22, bc.z),
      boatIndex: idx,
    });
  });

  // South foreground quay bollards with ropes trailing down into the water (垂入水中，浸水部分颜色变深)
  const southBollardCoords = [
    { x: -3.2, z: 7.55, dipX: -3.0, dipZ: 6.85 },
    { x: -0.7, z: 7.55, dipX: -0.6, dipZ: 6.82 }, // Foreground Hero Bollard for Close-Up Seagull!
    { x: 1.4, z: 7.55, dipX: 1.5, dipZ: 6.84 },
    { x: 9.5, z: 7.55, dipX: 9.6, dipZ: 6.82 },
  ];
  southBollardCoords.forEach((sb) => {
    createBollardAt(sb.x, sb.z);
    const pts = [
      new THREE.Vector3(sb.x, DECK_Y + 0.20, sb.z - 0.10),
      new THREE.Vector3(lerp(sb.x, sb.dipX, 0.4), DECK_Y + 0.08, 7.16),
      new THREE.Vector3(lerp(sb.x, sb.dipX, 0.7), 0.55, 7.02),
      new THREE.Vector3(sb.dipX, -0.05, sb.dipZ),
      new THREE.Vector3(sb.dipX + 0.12, -0.62, sb.dipZ - 0.18),
    ];
    const ropeMesh = new THREE.Mesh(buildWetDryRopeGeometry(pts, 0.036, 18), matRope);
    root.add(ropeMesh);
  });

  // =========================================================================
  // 3. Ring-Hooded Harbor Lamp Posts & Diagonal Overhead Power Lines (Section 4.2 & 6)
  // =========================================================================
  const lampDripPoints = [];
  const lampTops = [];
  {
    const lampCoords = [
      { x: -6.3, z: 6.8, ry: 0.4 },
      { x: -6.3, z: -0.8, ry: 0.0 },
      { x: -6.3, z: -8.0, ry: -0.2 },
      { x: 1.1, z: 8.1, ry: Math.PI },
      { x: 8.9, z: 8.1, ry: Math.PI },
    ];
    const matBulb = createToonMaterial({
      color: 0xfff8df,
      emissive: 0xffe49c,
      emissiveIntensity: 0.55,
    });

    for (const lc of lampCoords) {
      const lg = new THREE.Group();
      lg.position.set(lc.x, DECK_Y, lc.z);
      lg.rotation.y = lc.ry;

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.45, 10), matLampMetal);
      base.position.y = 0.225;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 3.85, 10), matLampMetal);
      pole.position.y = 2.12;
      pole.castShadow = true;

      // Curved bracket arm extending toward water/street
      const arm = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.032, 7, 14, Math.PI * 0.85), matLampMetal);
      arm.position.set(0.42, 3.92, 0);

      // Circular ring-shaped lampshade (顶端带圆环形灯罩的码头灯柱)
      const hoodCone = new THREE.Mesh(new THREE.ConeGeometry(0.30, 0.16, 16), matLampMetal);
      hoodCone.position.set(0.82, 3.88, 0);
      const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.022, 7, 20), matLampMetal);
      outerRing.rotation.x = Math.PI / 2;
      outerRing.position.set(0.82, 3.79, 0);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.10, 10, 8), matBulb);
      bulb.position.set(0.82, 3.74, 0);

      lg.add(base, pole, arm, hoodCone, outerRing, bulb);
      root.add(lg);

      // World position of lamp ring edge for occasional raindrop drips
      const worldRim = new THREE.Vector3(0.82, 3.78, 0.34).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        lc.ry
      );
      lampDripPoints.push(new THREE.Vector3(lc.x + worldRim.x, DECK_Y + worldRim.y, lc.z + worldRim.z));
      lampTops.push(new THREE.Vector3(lc.x, DECK_Y + 3.88, lc.z));
    }

    // Wooden utility pole near south-west alley so thin wires cut diagonally across the sky
    const utilPole = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, 6.4, 10), matWood);
    utilPole.position.set(-15.8, DECK_Y + 3.2, 11.4);
    utilPole.castShadow = true;
    const crossArm = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 1.35), matWood);
    crossArm.position.set(-15.8, DECK_Y + 6.0, 11.4);
    root.add(utilPole, crossArm);

    const poleTopA = new THREE.Vector3(-15.8, DECK_Y + 6.0, 11.0);
    const poleTopB = new THREE.Vector3(-15.8, DECK_Y + 6.0, 11.8);
    const whAnchor = new THREE.Vector3(-9.4, DECK_Y + 4.5, 6.5);

    const wireMat = new THREE.LineBasicMaterial({ color: 0x263840, transparent: true, opacity: 0.72 });
    const wirePairs = [
      [poleTopA, lampTops[0], 0.42],
      [poleTopB, whAnchor, 0.35],
      [lampTops[0], lampTops[3], 0.45],
      [lampTops[3], lampTops[4], 0.48],
      [lampTops[0], lampTops[1], 0.44],
      [lampTops[1], lampTops[2], 0.42],
    ];
    for (const [p0, p1, sag] of wirePairs) {
      const pts = sampleCatenary(p0, p1, sag, 18);
      const wireGeom = new THREE.BufferGeometry().setFromPoints(pts);
      root.add(new THREE.Line(wireGeom, wireMat));
    }
  }

  // =========================================================================
  // 4. Traces of People Who Just Left: Two Silver-Grey Hard Instrument Cases &
  //    Transparent Rain-Beaded Umbrella Leaning by the Steps (Section 4.3)
  // =========================================================================
  const umbrellaDripPoint = new THREE.Vector3(3.15, DECK_Y + 0.24, 6.86);
  {
    // Two silver-grey hard instrument cases side-by-side (堤岸上并排放置两只银灰色乐器硬箱)
    // Placed right near the steps & foreground reflective puddle!
    const casesGroup = new THREE.Group();
    casesGroup.name = 'InstrumentHardCases';
    casesGroup.position.set(1.95, DECK_Y, 8.35);
    casesGroup.rotation.y = 0.22;

    // Case 1: Contoured silver-grey electric guitar / bass hard-shell flight case lying flat
    const case1 = new THREE.Group();
    const c1Body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.62), matSilverCase);
    c1Body.position.set(0, 0.085, 0.26);
    c1Body.castShadow = true;
    const c1Bout = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 16), matSilverCase);
    c1Bout.position.set(0, 0.085, 0.48);
    c1Bout.castShadow = true;
    const c1Neck = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.68), matSilverCase);
    c1Neck.position.set(0, 0.08, -0.26);
    c1Neck.castShadow = true;
    const c1Trim = new THREE.Mesh(new THREE.BoxGeometry(0.475, 0.02, 0.63), matCastIron);
    c1Trim.position.set(0, 0.085, 0.26);
    const c1Handle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.015, 6, 10, Math.PI), matCastIron);
    c1Handle.rotation.y = Math.PI / 2;
    c1Handle.position.set(0.23, 0.085, 0.08);
    for (const lz of [-0.42, 0.08, 0.48]) {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.045, 0.035), matChrome);
      latch.position.set(0.235, 0.085, lz);
      case1.add(latch);
    }
    case1.add(c1Body, c1Bout, c1Neck, c1Trim, c1Handle);
    casesGroup.add(case1);

    // Case 2: Molded brushed silver-grey wind/trumpet/violin hard case placed parallel right beside Case 1
    const case2 = new THREE.Group();
    case2.position.set(0.50, 0, 0.08);
    case2.rotation.y = -0.09;
    const c2Main = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.21, 0.86), matSilverCase2);
    c2Main.position.y = 0.11;
    c2Main.castShadow = true;
    const c2Seam = new THREE.Mesh(new THREE.BoxGeometry(0.352, 0.022, 0.872), matCastIron);
    c2Seam.position.y = 0.11;
    const c2Handle = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 6, 10, Math.PI), matCastIron);
    c2Handle.rotation.y = Math.PI / 2;
    c2Handle.position.set(0.17, 0.11, 0.0);
    for (const lz of [-0.26, 0.26]) {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.035), matChrome);
      latch.position.set(0.175, 0.11, lz);
      case2.add(latch);
    }
    case2.add(c2Main, c2Seam, c2Handle);
    casesGroup.add(case2);

    root.add(casesGroup);

    // Transparent Vinyl Umbrella leaning diagonally against the step edge (一把透明雨伞斜靠在台阶边，伞面挂着雨珠)
    const umb = new THREE.Group();
    umb.name = 'TransparentUmbrella';
    umb.position.set(2.92, DECK_Y + 0.12, 7.25);
    umb.rotation.x = -0.82;
    umb.rotation.z = -0.24;

    const umbGlass = createClearGlassMaterial({
      tint: 0xe6f8fa,
      opacity: 0.24,
      rainBeads: true, // Procedural glistening raindrops across canopy!
    });
    const canopyGeom = new THREE.SphereGeometry(0.62, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.44);
    const canopy = new THREE.Mesh(canopyGeom, umbGlass);
    canopy.position.y = 0.18;
    canopy.renderOrder = 8;
    umb.add(canopy);

    // Thin white vinyl hem & 8 metal ribs
    const hem = new THREE.Mesh(
      new THREE.TorusGeometry(0.61, 0.008, 6, 24),
      createToonMaterial({ color: 0xf4f9fa })
    );
    hem.rotation.x = Math.PI / 2;
    hem.position.y = 0.29;
    umb.add(hem);

    for (let r = 0; r < 8; r++) {
      const a = (r / 8) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.64, 5), matChrome);
      rib.position.set(Math.cos(a) * 0.30, 0.54, Math.sin(a) * 0.30);
      rib.rotation.y = -a;
      rib.rotation.z = 1.02;
      umb.add(rib);
    }

    // Central shaft, ferrule tip & curved white J-handle
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.92, 8), matChrome);
    shaft.position.y = 0.44;
    const handleStraight = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.14, 8),
      matWhiteLighthouse
    );
    handleStraight.position.y = -0.02;
    const handleHook = new THREE.Mesh(
      new THREE.TorusGeometry(0.055, 0.016, 7, 12, Math.PI),
      matWhiteLighthouse
    );
    handleHook.rotation.x = Math.PI;
    handleHook.position.set(0.055, -0.09, 0);
    umb.add(shaft, handleStraight, handleHook);

    root.add(umb);
  }

  // =========================================================================
  // 5. Harbor Street & Berth Props (Section 6)
  // =========================================================================

  // (a) Rain-Wet Stacked White Plastic Fish Boxes & Blue Turnover Crates outdoors
  {
    const outdoorStacks = [
      { x: -8.6, z: 0.4, n: 3, blues: [false, true, false], ry: 0.12 },
      { x: -8.5, z: 1.0, n: 2, blues: [true, false], ry: -0.08 },
      { x: -8.7, z: 7.4, n: 4, blues: [false, false, true, true], ry: 0.18 },
      { x: -6.1, z: 2.3, n: 2, blues: [true, true], ry: 0.32 },
      { x: 6.4, z: 6.4, y: 0.55, n: 2, blues: [false, true], ry: -0.15 }, // On lower boarding platform!
    ];
    for (const st of outdoorStacks) {
      const baseY = st.y !== undefined ? st.y : DECK_Y;
      for (let i = 0; i < st.n; i++) {
        const cr = createFishCrateMesh(matWhiteBox, matBlueCrate, st.blues[i], false, null);
        cr.position.set(st.x + (i % 2) * 0.02, baseY + i * 0.30, st.z);
        cr.rotation.y = st.ry + i * 0.04;
        root.add(cr);
      }
    }
  }

  // (b) Iron Drying Rack with Draped Fishing Nets & Float-Ball Garlands (晒在铁架上的渔网及缀满浮球的绳串)
  const netSwayPivots = [];
  {
    const rack = new THREE.Group();
    rack.name = 'FishingNetRack';
    rack.position.set(-7.1, DECK_Y, -3.7);
    rack.rotation.y = 0.06;

    const rackLen = 3.2;
    const rackH = 2.05;
    for (const sz of [-rackLen * 0.5, rackLen * 0.5]) {
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, rackH + 0.1, 8), matRust);
        leg.position.set(side * 0.38, rackH * 0.5, sz);
        leg.rotation.z = side * 0.18;
        leg.castShadow = true;
        rack.add(leg);
      }
    }
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, rackLen + 0.3, 8), matRust);
    topBar.rotation.x = Math.PI / 2;
    topBar.position.y = rackH;
    topBar.castShadow = true;
    rack.add(topBar);

    // Draped fishing net panels hanging from top bar (pivoted at top so sea gusts blow them!)
    const netCanvas = document.createElement('canvas');
    netCanvas.width = 128;
    netCanvas.height = 128;
    const nctx = netCanvas.getContext('2d');
    nctx.clearRect(0, 0, 128, 128);
    nctx.strokeStyle = 'rgba(54, 108, 98, 0.85)';
    nctx.lineWidth = 2.2;
    for (let k = -128; k < 256; k += 14) {
      nctx.beginPath();
      nctx.moveTo(k, 0);
      nctx.lineTo(k + 128, 128);
      nctx.stroke();
      nctx.beginPath();
      nctx.moveTo(k + 128, 0);
      nctx.lineTo(k, 128);
      nctx.stroke();
    }
    const netTex = new THREE.CanvasTexture(netCanvas);
    netTex.wrapS = THREE.RepeatWrapping;
    netTex.wrapT = THREE.RepeatWrapping;
    netTex.repeat.set(4, 3);
    const matNet = createToonMaterial({
      map: netTex,
      transparent: true,
      alphaTest: 0.18,
      side: THREE.DoubleSide,
    });

    for (let p = 0; p < 2; p++) {
      const pivot = new THREE.Group();
      pivot.position.set(0, rackH, -0.72 + p * 1.44);
      const netSheet = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 1.55, 4, 6), matNet);
      netSheet.rotation.y = Math.PI / 2 + (p === 0 ? 0.05 : -0.04);
      netSheet.position.y = -0.78;
      netSheet.castShadow = true;
      pivot.add(netSheet);

      // Float-ball garland draped across this rack section (缀满浮球的绳串)
      const floatColors = [0xe56b3d, 0x4ca8a1, 0xf2f6f5, 0xe8b53a];
      const p0 = new THREE.Vector3(0.05, 0, -0.66);
      const p1 = new THREE.Vector3(0.05, -0.1, 0.66);
      const cordPts = sampleCatenary(p0, p1, 0.42, 12);
      const cord = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cordPts), 12, 0.014, 5, false),
        createToonMaterial({ color: 0xc27a4f })
      );
      pivot.add(cord);

      for (let f = 1; f < cordPts.length - 1; f += 2) {
        const ball = new THREE.Mesh(
          new THREE.SphereGeometry(0.072, 10, 8),
          createToonMaterial({ color: floatColors[f % floatColors.length], warmRim: 0.28 })
        );
        ball.position.copy(cordPts[f]);
        pivot.add(ball);
      }

      rack.add(pivot);
      netSwayPivots.push({ pivot, x: -7.1, z: -3.7 + (-0.72 + p * 1.44), phase: p * 1.1 });
    }

    root.add(rack);
  }

  // (c) Rusted Hand-Crank Winch & Small Davit Crane (锈迹斑斑的手摇绞盘与小型吊杆)
  {
    const winch = new THREE.Group();
    winch.position.set(-5.75, DECK_Y, 6.05);

    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.52, 0.06), matRust);
    frameL.position.set(0, 0.26, -0.22);
    const frameR = frameL.clone();
    frameR.position.z = 0.22;
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.38, 12),
      createToonMaterial({ color: 0x9c5a3c })
    );
    drum.rotation.x = Math.PI / 2;
    drum.position.y = 0.30;
    const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 14), matRust);
    gear.rotation.x = Math.PI / 2;
    gear.position.set(0, 0.30, 0.26);
    const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.03), matCastIron);
    crankArm.position.set(0, 0.41, 0.30);
    const crankGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 7), matWood);
    crankGrip.rotation.x = Math.PI / 2;
    crankGrip.position.set(0, 0.52, 0.37);
    winch.add(frameL, frameR, drum, gear, crankArm, crankGrip);
    root.add(winch);

    // Small Davit Crane right beside winch
    const davit = new THREE.Group();
    davit.position.set(-5.48, DECK_Y, 5.45);
    davit.rotation.y = -0.35;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 1.85, 10), matRust);
    mast.position.y = 0.925;
    mast.castShadow = true;
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.06, 1.25, 9), matRust);
    boom.position.set(0.45, 2.05, 0);
    boom.rotation.z = -1.05;
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.72, 5), matCastIron);
    cable.position.set(0.95, 1.85, 0);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.018, 6, 10, Math.PI * 1.35), matRust);
    hook.position.set(0.95, 1.45, 0);
    davit.add(mast, boom, cable, hook);
    root.add(davit);
  }

  // (d) Moored Buoys Painted with Faded Numbers (涂有褪色编号的系船浮标)
  const harborBuoys = [];
  {
    const buoySpecs = [
      { x: 2.4, z: 2.1, label: '03', col: '#e36b42' },
      { x: 3.3, z: -2.2, label: '07', col: '#489399' },
      { x: 5.1, z: -5.9, label: '12', col: '#df9a3c' },
    ];
    buoySpecs.forEach((bs, idx) => {
      const bg = new THREE.Group();
      bg.position.set(bs.x, 0.0, bs.z);
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 16, 12),
        createToonMaterial({ map: createBuoyTexture(bs.label, bs.col), wetness: 0.65, warmRim: 0.24 })
      );
      body.scale.set(1.0, 1.18, 1.0);
      body.castShadow = true;
      const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.02, 6, 12), matRust);
      topRing.position.y = 0.42;
      bg.add(body, topRing);
      root.add(bg);
      harborBuoys.push({ group: bg, x: bs.x, z: bs.z, phase: idx * 1.7 });
    });
  }

  // (e) Long-Handled Landing Net & Bucket Leaning Against Warehouse Wall (靠在墙边的长柄网兜和水桶)
  {
    const wallProps = new THREE.Group();
    wallProps.position.set(-9.08, DECK_Y, 7.25);

    // Leaning bamboo/aluminum long-handled net (长柄网兜)
    const netPole = new THREE.Group();
    netPole.rotation.z = 0.22;
    netPole.rotation.x = -0.08;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.026, 2.35, 8),
      createToonMaterial({ color: 0xc29e63 })
    );
    pole.position.y = 1.16;
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.018, 6, 16), matLampMetal);
    hoop.position.set(0, 2.58, 0);
    hoop.rotation.y = Math.PI / 2;
    const meshBag = new THREE.Mesh(
      new THREE.ConeGeometry(0.27, 0.46, 12, 1, true),
      createToonMaterial({
        color: 0x4b9488,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      })
    );
    meshBag.rotation.z = Math.PI / 2;
    meshBag.position.set(-0.22, 2.58, 0);
    netPole.add(pole, hoop, meshBag);
    wallProps.add(netPole);

    // Coastal blue/galvanized bucket right beside it (水桶)
    const bucket = new THREE.Group();
    bucket.position.set(0.26, 0, -0.35);
    const bMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.145, 0.34, 14),
      createToonMaterial({ color: 0x4989ab, wetness: 0.5 })
    );
    bMesh.position.y = 0.17;
    bMesh.castShadow = true;
    const bail = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.010, 6, 14, Math.PI), matChrome);
    bail.position.y = 0.32;
    bail.rotation.x = 0.9;
    bucket.add(bMesh, bail);
    wallProps.add(bucket);

    root.add(wallProps);
  }

  // (f) Drink Vending Machine with Rusted Rain Awning & Glowing Lightbox (带锈蚀遮雨檐的自动贩卖机，灯箱微微发亮)
  {
    const vm = new THREE.Group();
    vm.name = 'HarborVendingMachine';
    vm.position.set(-9.25, DECK_Y, -1.05);

    const vmTex = createVendingMachineTexture();
    const matVmSide = createToonMaterial({ color: 0xe6eff0, wetness: 0.3 });
    const matVmFront = createToonMaterial({
      map: vmTex,
      emissive: 0xfff3d1,
      emissiveMap: vmTex,
      emissiveIntensity: 0.48, // Softly glowing display lightbox!
      warmRim: 0.12,
    });
    const vmBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 1.88, 1.08),
      [matVmFront, matVmSide, matVmSide, matVmSide, matVmSide, matVmSide]
    );
    vmBody.position.y = 0.94;
    vmBody.castShadow = true;
    vm.add(vmBody);

    // Rusted corrugated sheet-metal rain awning overhanging above vending machine
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 1.32), matRust);
    awning.position.set(0.16, 2.04, 0);
    awning.rotation.z = -0.18;
    awning.castShadow = true;
    for (const sz of [-0.56, 0.56]) {
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.55, 6), matRust);
      brace.position.set(0.32, 1.84, sz);
      brace.rotation.z = 0.72;
      vm.add(brace);
    }
    vm.add(awning);

    // Subtle warm glow on wet pavement in front of vending machine
    const vmGlow = new THREE.PointLight(0xfff1c9, 0.55, 3.2, 1.6);
    vmGlow.position.set(0.65, 1.1, 0);
    vm.add(vmGlow);

    root.add(vm);
  }

  // (g) Faded Port Warning Signboard ("汐見漁港" & "注意落水", Section 6)
  {
    const signG = new THREE.Group();
    signG.position.set(-4.35, DECK_Y, 8.15);
    signG.rotation.y = 0.36;

    for (const sx of [-0.62, 0.62]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 1.58, 8), matRust);
      post.position.set(sx, 0.79, 0);
      post.castShadow = true;
      signG.add(post);
    }
    const boardMat = createToonMaterial({ map: createHarborSignTexture(), warmRim: 0.12 });
    const backingMat = createToonMaterial({ color: 0x8fa1a6 });
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.52, 0.96, 0.05),
      [backingMat, backingMat, backingMat, backingMat, boardMat, boardMat]
    );
    board.position.y = 1.18;
    board.castShadow = true;
    signG.add(board);

    root.add(signG);
  }

  // (h) Windsock & Small Harbor Flags Blown Askew by Sea Breeze (被海风吹得歪斜的风向袋与小旗)
  const windDrivenProps = {
    windsockRings: [],
    windsockPivot: null,
    flags: [],
  };
  {
    // Windsock mast at quay-breakwater corner (x=-4.7, z=-8.85)
    const wsGroup = new THREE.Group();
    wsGroup.position.set(-4.7, DECK_Y - 0.15, -8.85);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 3.6, 8), matLampMetal);
    mast.position.y = 1.8;
    mast.castShadow = true;
    wsGroup.add(mast);

    const sockPivot = new THREE.Group();
    sockPivot.position.y = 3.52;
    sockPivot.rotation.y = 2.45; // Blown inland toward southwest by sea breeze
    wsGroup.add(sockPivot);
    windDrivenProps.windsockPivot = sockPivot;

    // 5 articulated orange-and-white tapered sock segments
    let parentNode = sockPivot;
    for (let s = 0; s < 5; s++) {
      const segPivot = new THREE.Group();
      segPivot.position.x = s === 0 ? 0.10 : 0.24;
      const r0 = lerp(0.18, 0.07, s / 5);
      const r1 = lerp(0.18, 0.07, (s + 1) / 5);
      const cone = new THREE.Mesh(
        new THREE.CylinderGeometry(r1, r0, 0.25, 12, 1, true),
        createToonMaterial({
          color: s % 2 === 0 ? 0xe86538 : 0xf5f9f9,
          side: THREE.DoubleSide,
          warmRim: 0.22,
        })
      );
      cone.rotation.z = -Math.PI / 2;
      cone.position.x = 0.125;
      segPivot.add(cone);
      parentNode.add(segPivot);
      windDrivenProps.windsockRings.push(segPivot);
      parentNode = segPivot;
    }
    root.add(wsGroup);

    // Small colorful harbor pennant flags on twin poles near outer berth (x=-5.75, z=-5.5.. -7.6)
    const flagColors = [0xe55d3d, 0xf0c238, 0x3b8fa8, 0xf5f8f8];
    for (let f = 0; f < 4; f++) {
      const fg = new THREE.Group();
      const fz = -5.1 - f * 0.72;
      fg.position.set(-5.78, DECK_Y, fz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 2.05, 6), matWood);
      pole.position.y = 1.02;
      pole.rotation.z = 0.06; // Slightly leaned by sea wind!
      fg.add(pole);

      const clothPivot = new THREE.Group();
      clothPivot.position.set(-0.05, 1.82, 0);
      clothPivot.rotation.y = 2.4;
      const cloth = new THREE.Mesh(
        new THREE.PlaneGeometry(0.56, 0.34, 4, 2),
        createToonMaterial({
          color: flagColors[f],
          side: THREE.DoubleSide,
          warmRim: 0.2,
        })
      );
      cloth.position.x = 0.28;
      clothPivot.add(cloth);
      fg.add(clothPivot);
      root.add(fg);

      windDrivenProps.flags.push({
        pivot: clothPivot,
        mesh: cloth,
        x: -5.78,
        z: fz,
        phase: f * 0.9,
      });
    }
  }

  scene.add(root);

  return {
    root,
    lighthouseBeaconMat,
    lighthouseBeamMesh,
    lighthousePointLight,
    dynamicBoatRopes,
    buildWetDryRopeGeometry,
    lampDripPoints,
    umbrellaDripPoint,
    netSwayPivots,
    harborBuoys,
    windDrivenProps,
    heroGullBollardPos: new THREE.Vector3(-0.7, DECK_Y + 0.46, 7.55),
  };
}
