import * as THREE from 'three';
import { LAYOUT, PALETTE, clamp, lerp, smoothstep } from '../scene/constants.js';
import { addOutline, createAnimeMaterial, createSmoothOutline, globalToonUniforms } from '../materials/toonMaterials.js';
import {
  createBoatHullTexture,
  createChartAndTideTexture,
  createFishfinderTexture,
  createRadarScreenTexture,
  createTalismanAndPhotoTexture,
  createWoodPlankTexture,
} from '../textures/proceduralTextures.js';
import { getWaterWaveHeight } from './waterAndPuddles.js';

function createHullGeometry(length, beam, depth) {
  // Tapered Japanese coastal fishing boat hull profile along Z (bow at +length/2, stern at -length/2)
  const geo = new THREE.BoxGeometry(beam, depth, length, 8, 4, 16);
  const pos = geo.getAttribute('position');
  const halfL = length * 0.5;
  const halfB = beam * 0.5;
  const halfD = depth * 0.5;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    const nz = z / halfL; // -1 stern .. +1 bow
    const ny = clamp((y + halfD) / depth, 0, 1); // 0 keel .. 1 sheer

    // Bow taper & flare
    let widthFactor = 1.0;
    if (nz > 0.25) {
      const bt = clamp((nz - 0.25) / 0.75, 0, 1);
      widthFactor = Math.max(0.08, 1.0 - Math.pow(bt, 1.45) * 0.92);
      // Slight sheer rise at bow
      y += Math.pow(bt, 1.6) * 0.22 * ny;
    } else if (nz < -0.6) {
      const st = clamp((-0.6 - nz) / 0.4, 0, 1);
      widthFactor = 1.0 - st * 0.14;
    }

    // V-keel taper near bottom
    const keelTaper = lerp(0.45, 1.0, Math.pow(ny, 0.55));
    x *= widthFactor * keelTaper;
    // Slight stern transom tilt
    const zOut = z + (nz > 0.5 ? ny * 0.14 : 0);

    pos.setXYZ(i, x, y, zOut);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildCockpitInterior(textures, beam) {
  const g = new THREE.Group();
  const cabW = beam * 0.76;

  // Floor & console desk (at front +Z side of cabin)
  const deckMat = createAnimeMaterial({ color: 0xcfdadd, wetness: 0.15 });
  const dashMat = createAnimeMaterial({ color: 0x45606b, wetness: 0.2 });
  const helmMat = createAnimeMaterial({ color: 0x2c3b42, wetness: 0.2 });
  const brassMat = createAnimeMaterial({ color: 0xd9a84e, wetness: 0.35 });

  // Console dashboard at forward end of cabin
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(cabW * 0.88, 0.56, 0.44), dashMat);
  consoleBox.position.set(0, 0.32, 0.48);
  g.add(consoleBox);

  // 1. Ship's Wheel (船舵)
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(-0.14, 0.68, 0.26);
  wheelGroup.rotation.x = -0.35;
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 8, 16), helmMat);
  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.05, 8), brassMat);
  wheelHub.rotation.x = Math.PI * 0.5;
  wheelGroup.add(wheelRim, wheelHub);
  for (let i = 0; i < 5; i++) {
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.28, 6), brassMat);
    sp.rotation.z = (i / 5) * Math.PI;
    wheelGroup.add(sp);
  }
  g.add(wheelGroup);

  // Throttle lever
  const throttle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 6), brassMat);
  throttle.position.set(0.06, 0.64, 0.44);
  throttle.rotation.x = 0.35;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), createAnimeMaterial({ color: 0xd85545 }));
  knob.position.set(0.06, 0.71, 0.47);
  g.add(throttle, knob);

  // 2. Softly Glowing Radar Screen & Fishfinder (雷达屏 & 鱼探仪)
  const radarHousing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.21, 0.12), helmMat);
  radarHousing.position.set(0.24, 0.73, 0.46);
  radarHousing.rotation.y = 0.25;
  const radarScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.19, 0.16),
    new THREE.MeshBasicMaterial({ map: textures.radarTex })
  );
  radarScreen.position.set(0.222, 0.73, 0.396);
  radarScreen.rotation.y = Math.PI + 0.25;
  g.add(radarHousing, radarScreen);

  const sonarHousing = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.16, 0.11), helmMat);
  sonarHousing.position.set(-0.36, 0.71, 0.46);
  sonarHousing.rotation.y = 0.32;
  const sonarScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.17, 0.12),
    new THREE.MeshBasicMaterial({ map: textures.fishfinderTex })
  );
  sonarScreen.position.set(-0.34, 0.71, 0.398);
  sonarScreen.rotation.y = Math.PI + 0.32;
  g.add(sonarHousing, sonarScreen);

  // Subtle green-cyan instrument glow inside cabin
  const instGlow = new THREE.PointLight(0x7effd4, 0.55, 1.8, 2);
  instGlow.position.set(0, 0.8, 0.32);
  g.add(instGlow);

  // 3. Clipped Nautical Chart & Tide Table (海图与潮汐表)
  const clipBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.025, 0.24),
    createAnimeMaterial({ color: 0x8f6542 })
  );
  clipBoard.position.set(0.02, 0.62, 0.52);
  clipBoard.rotation.x = 0.22;
  const chartSheet = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.21),
    createAnimeMaterial({ color: 0xffffff, map: textures.chartTex, emissive: 0x222222, emissiveIntensity: 0.15 })
  );
  chartSheet.rotation.x = -Math.PI * 0.5 + 0.22;
  chartSheet.position.set(0.02, 0.635, 0.52);
  g.add(clipBoard, chartSheet);

  // 4. Thermos Flask & Enamel Mug (保温壶与搪瓷杯)
  const thermosBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.052, 0.22, 10),
    createAnimeMaterial({ color: 0x528c9c, wetness: 0.35 })
  );
  thermosBody.position.set(-0.36, 0.71, 0.58);
  const thermosCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.055, 10),
    createAnimeMaterial({ color: 0xe6ebec })
  );
  thermosCap.position.set(-0.36, 0.845, 0.58);
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.035, 0.075, 10),
    createAnimeMaterial({ color: 0xf4f7f7 })
  );
  mug.position.set(-0.23, 0.64, 0.59);
  const mugRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.038, 0.006, 6, 12),
    createAnimeMaterial({ color: 0x356888 })
  );
  mugRim.rotation.x = Math.PI * 0.5;
  mugRim.position.set(-0.23, 0.678, 0.59);
  g.add(thermosBody, thermosCap, mug, mugRim);

  // 5. Yellow Raincoat hanging on interior rear-left hook (挂在钩上的黄色雨衣)
  const coatGroup = new THREE.Group();
  coatGroup.position.set(-cabW * 0.42, 0.88, -0.35);
  const coatMat = createAnimeMaterial({ color: 0xf2c641, wetness: 0.38, side: THREE.DoubleSide });
  const coatBody = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 0.52, 10), coatMat);
  coatBody.scale.set(0.55, 1, 1.15);
  coatBody.position.y = -0.26;
  const coatHood = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), coatMat);
  coatHood.position.y = 0.03;
  const coatHook = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), brassMat);
  coatHook.position.set(-0.04, 0.1, 0);
  coatGroup.add(coatBody, coatHood, coatHook);
  g.add(coatGroup);

  // 6. Taped Omamori Talisman & Catch Photo near Windshield/Pillar (护身符与渔获照片)
  const talismanPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.13),
    createAnimeMaterial({ color: 0xffffff, map: textures.talismanTex, side: THREE.DoubleSide })
  );
  talismanPlate.position.set(-cabW * 0.34, 0.96, 0.72);
  talismanPlate.rotation.y = Math.PI * 0.78;
  g.add(talismanPlate);

  // Pilot chair behind console
  const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.32), helmMat);
  chairSeat.position.set(-0.14, 0.42, -0.14);
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.06), helmMat);
  chairBack.position.set(-0.14, 0.62, -0.28);
  const chairPost = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.42, 8), deckMat);
  chairPost.position.set(-0.14, 0.21, -0.14);
  g.add(chairSeat, chairBack, chairPost);

  // Interior Ceiling Swaying Water Caustics (10.1)
  const cabCausticsMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: globalToonUniforms.uTime,
      uSunStrength: globalToonUniforms.uSunStrength,
      uCloudDim: globalToonUniforms.uCloudDim,
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSunStrength;
      uniform float uCloudDim;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 4.5;
        float w = sin(p.x * 2.4 + uTime * 1.6) + cos(p.y * 2.8 - uTime * 1.3);
        float c = smoothstep(0.2, 0.9, 0.5 + 0.25 * w);
        float alpha = c * 0.35 * uSunStrength * (1.0 - uCloudDim * 0.55);
        gl_FragColor = vec4(0.75, 0.98, 0.96, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const ceilingCaustics = new THREE.Mesh(new THREE.PlaneGeometry(cabW * 0.85, 1.2), cabCausticsMat);
  ceilingCaustics.rotation.x = Math.PI * 0.5;
  ceilingCaustics.position.set(0, 1.26, 0.05);
  g.add(ceilingCaustics);

  return { group: g, radarScreen };
}

function buildFishingBoat({
  name,
  regCode,
  boatTitle,
  length = 5.2,
  beam = 1.82,
  hasCabin = true,
  stripeColor = '#3a6c88',
  textures,
}) {
  const root = new THREE.Group();
  root.name = name;

  const hullTex = createBoatHullTexture(regCode, boatTitle, stripeColor);
  const hullMat = createAnimeMaterial({
    color: 0xffffff,
    map: hullTex,
    wetness: 0.35,
    rimStrength: 0.24,
  });
  const deckMat = createAnimeMaterial({ color: 0xdae4e6, wetness: 0.28 });
  const gunwaleMat = createAnimeMaterial({ color: 0xf4f8f9, wetness: 0.3 });
  const metalMat = createAnimeMaterial({ color: 0x99aeb6, wetness: 0.4 });
  const orangeMat = createAnimeMaterial({ color: PALETTE.LIFEBUOY_ORANGE, wetness: 0.32 });
  const tireMat = createAnimeMaterial({ color: 0x2a343a, wetness: 0.3 });
  const woodMat = createAnimeMaterial({ color: 0xffffff, map: textures.woodTex, wetness: 0.18 });

  const hullDepth = 0.86;
  const hullGeo = createHullGeometry(length, beam, hullDepth);
  const hullMesh = new THREE.Mesh(hullGeo, [
    hullMat,
    hullMat,
    gunwaleMat,
    hullMat,
    hullMat,
    hullMat,
  ]);
  hullMesh.position.y = 0.1;
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  addOutline(hullMesh, 0.016, PALETTE.OUTLINE_INK, 0.68);
  root.add(hullMesh);

  // Inner deck & gunwale cap
  const deckMesh = new THREE.Mesh(
    new THREE.BoxGeometry(beam * 0.84, 0.08, length * 0.82),
    deckMat
  );
  deckMesh.position.set(0, 0.48, -0.15);
  deckMesh.receiveShadow = true;
  root.add(deckMesh);

  // Orange-white lifebuoys hung on hull sides (5.1)
  const addLifebuoy = (lx, ly, lz, rotY) => {
    const bg = new THREE.Group();
    bg.position.set(lx, ly, lz);
    bg.rotation.y = rotY;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.052, 8, 16), orangeMat);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.055, 8, 8, Math.PI * 0.32), gunwaleMat);
    const band2 = band.clone();
    band2.rotation.z = Math.PI;
    bg.add(ring, band, band2);
    addOutline(ring, 0.01);
    root.add(bg);
  };

  addLifebuoy(beam * 0.51, 0.42, -length * 0.22, Math.PI * 0.5);
  addLifebuoy(-beam * 0.51, 0.42, -length * 0.18, -Math.PI * 0.5);

  // Old Tire Fenders hanging along port & starboard gunwales (5.1)
  const fenderGeo = new THREE.TorusGeometry(0.14, 0.055, 8, 14);
  const fenderZOffsets = [-length * 0.28, 0.0, length * 0.22];
  for (const fz of fenderZOffsets) {
    for (const side of [-1, 1]) {
      const fender = new THREE.Mesh(fenderGeo, tireMat);
      fender.position.set(side * (beam * 0.51), 0.16, fz);
      fender.rotation.y = Math.PI * 0.5;
      root.add(fender);
    }
  }

  let radarScreen = null;

  if (!hasCabin) {
    // Open small fishing boat details: wooden thwarts, hatch, net basket, bamboo gaff pole
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(beam * 0.46, 0.16, 0.95), woodMat);
    hatch.position.set(0, 0.58, 0.45);
    createSmoothOutline(hatch, 0.01);
    root.add(hatch);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(beam * 0.78, 0.06, 0.28), woodMat);
    bench.position.set(0, 0.56, -0.55);
    root.add(bench);

    const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.52, 0.34), gunwaleMat);
    consoleBox.position.set(0, 0.76, -0.15);
    const smallWheel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 12), tireMat);
    smallWheel.position.set(0, 0.98, -0.32);
    smallWheel.rotation.x = 0.4;
    root.add(consoleBox, smallWheel);

    // Outboard engine at stern
    const eng = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.42, 0.36),
      createAnimeMaterial({ color: 0x3b4d58 })
    );
    eng.position.set(0, 0.55, -length * 0.49);
    root.add(eng);

    // Gaff pole & crate
    const gaff = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 2.2, 6), woodMat);
    gaff.rotation.x = Math.PI * 0.5;
    gaff.position.set(beam * 0.28, 0.62, 0.1);
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.22, 0.32),
      createAnimeMaterial({ color: 0x4890b6, wetness: 0.35 })
    );
    crate.position.set(-0.22, 0.6, -1.05);
    root.add(gaff, crate);
  } else {
    // Full Detailed Cabined Boat (5.1 & 5.2)
    const cabW = beam * 0.78;
    const cabL = 1.56;
    const cabH = 1.32;
    const cabGroup = new THREE.Group();
    cabGroup.position.set(0, 0.52, 0.22);
    root.add(cabGroup);

    // Lower cabin walls (0 .. 0.62m) leaving wide upper windows & open rear doorway!
    const sideWallGeo = new THREE.BoxGeometry(0.08, 0.64, cabL);
    const sideL = new THREE.Mesh(sideWallGeo, gunwaleMat);
    sideL.position.set(-cabW * 0.5 + 0.04, 0.32, 0);
    const sideR = new THREE.Mesh(sideWallGeo, gunwaleMat);
    sideR.position.set(cabW * 0.5 - 0.04, 0.32, 0);
    const frontApron = new THREE.Mesh(new THREE.BoxGeometry(cabW, 0.64, 0.08), gunwaleMat);
    frontApron.position.set(0, 0.32, cabL * 0.5 - 0.04);
    frontApron.rotation.x = -0.14;
    cabGroup.add(sideL, sideR, frontApron);

    // Slender window corner pillars
    const pillarGeo = new THREE.BoxGeometry(0.075, cabH - 0.62, 0.075);
    const pCoords = [
      [-cabW * 0.5 + 0.04, cabL * 0.5 - 0.08],
      [cabW * 0.5 - 0.04, cabL * 0.5 - 0.08],
      [-cabW * 0.5 + 0.04, -cabL * 0.5 + 0.04],
      [cabW * 0.5 - 0.04, -cabL * 0.5 + 0.04],
      [-cabW * 0.5 + 0.04, 0],
      [cabW * 0.5 - 0.04, 0],
    ];
    for (const [px, pz] of pCoords) {
      const p = new THREE.Mesh(pillarGeo, gunwaleMat);
      p.position.set(px, 0.62 + (cabH - 0.62) * 0.5, pz);
      cabGroup.add(p);
    }

    // Rear bulkhead partial wall with OPEN DOORWAY on the right half so interior is unobstructed!
    const rearWallL = new THREE.Mesh(new THREE.BoxGeometry(cabW * 0.42, cabH, 0.07), gunwaleMat);
    rearWallL.position.set(-cabW * 0.29, cabH * 0.5, -cabL * 0.5 + 0.04);
    cabGroup.add(rearWallL);
    // Swung-open cabin door panel
    const openDoor = new THREE.Mesh(new THREE.BoxGeometry(0.46, cabH - 0.08, 0.05), gunwaleMat);
    openDoor.position.set(cabW * 0.48, cabH * 0.5, -cabL * 0.5 - 0.18);
    openDoor.rotation.y = -1.15;
    cabGroup.add(openDoor);

    // Clear transparent cabin windshield & side windows
    const cabGlassMat = new THREE.MeshPhongMaterial({
      color: 0xdff6fa,
      transparent: true,
      opacity: 0.18,
      shininess: 95,
      specular: 0xffffff,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(cabW - 0.12, 0.64), cabGlassMat);
    frontGlass.position.set(0, 0.96, cabL * 0.5 - 0.06);
    frontGlass.rotation.x = -0.14;
    const sideGlassL = new THREE.Mesh(new THREE.PlaneGeometry(cabL - 0.14, 0.64), cabGlassMat);
    sideGlassL.position.set(-cabW * 0.5 + 0.04, 0.96, 0);
    sideGlassL.rotation.y = Math.PI * 0.5;
    const sideGlassR = sideGlassL.clone();
    sideGlassR.position.x = cabW * 0.5 - 0.04;
    cabGroup.add(frontGlass, sideGlassL, sideGlassR);

    // Cabin Roof + Visor overhang
    const roof = new THREE.Mesh(new THREE.BoxGeometry(cabW + 0.16, 0.09, cabL + 0.32), gunwaleMat);
    roof.position.set(0, cabH + 0.03, -0.02);
    roof.castShadow = true;
    roof.receiveShadow = true;
    createSmoothOutline(roof, 0.014);
    cabGroup.add(roof);

    // Cabin Roof Mast, VHF Antennas, White Radome & Stainless Sunshade Frame (5.1)
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.95, 8), metalMat);
    mast.position.set(0, cabH + 0.52, 0.1);
    const crossArm = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.68, 6), metalMat);
    crossArm.rotation.z = Math.PI * 0.5;
    crossArm.position.set(0, cabH + 0.78, 0.1);
    const navLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff0b2 })
    );
    navLight.position.set(0, cabH + 1.0, 0.1);
    cabGroup.add(mast, crossArm, navLight);

    // Radome (雷达罩)
    const radome = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.19, 0.14, 14),
      gunwaleMat
    );
    radome.position.set(0, cabH + 0.18, 0.35);
    const radomeCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      gunwaleMat
    );
    radomeCap.scale.y = 0.5;
    radomeCap.position.set(0, cabH + 0.25, 0.35);
    cabGroup.add(radome, radomeCap);

    // Whip Antennas
    for (const ax of [-0.32, 0.34]) {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.85, 6), metalMat);
      ant.position.set(ax, cabH + 0.45, -0.2);
      ant.rotation.x = -0.18;
      cabGroup.add(ant);
    }

    // Rear Sunshade Iron Frame (遮阳铁架) extending over aft working deck
    const frameRearZ = -1.65;
    for (const fx of [-cabW * 0.46, cabW * 0.46]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.26, 6), metalMat);
      post.position.set(fx, 0.63, frameRearZ);
      const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.05, 6), metalMat);
      topBar.rotation.x = Math.PI * 0.5;
      topBar.position.set(fx, 1.26, -1.16);
      cabGroup.add(post, topBar);
    }
    const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, cabW * 0.92, 6), metalMat);
    crossBar.rotation.z = Math.PI * 0.5;
    crossBar.position.set(0, 1.26, frameRearZ);
    const awning = new THREE.Mesh(
      new THREE.PlaneGeometry(cabW * 0.94, 0.98),
      createAnimeMaterial({ color: 0x5c96a8, side: THREE.DoubleSide, wetness: 0.3 })
    );
    awning.rotation.x = -Math.PI * 0.5;
    awning.position.set(0, 1.27, -1.16);
    cabGroup.add(crossBar, awning);

    // Full Cockpit Interior (5.2)
    const interior = buildCockpitInterior(textures, beam);
    cabGroup.add(interior.group);
    radarScreen = interior.radarScreen;

    // Aft deck working gear (crates, coiled hose, cleats)
    const aftCrate = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.24, 0.36),
      createAnimeMaterial({ color: 0xeaf2f4, wetness: 0.35 })
    );
    aftCrate.position.set(0.28, 0.62, -1.45);
    root.add(aftCrate);
  }

  return { group: root, radarScreen };
}

function createDynamicRope(scene) {
  const segs = 12;
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array((segs + 1) * 2 * 3);
  const colors = new Float32Array((segs + 1) * 2 * 3);
  const indices = [];
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = createAnimeMaterial({
    color: 0xffffff,
    vertexColors: true,
    side: THREE.DoubleSide,
    wetness: 0.25,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  scene.add(mesh);

  const dryCol = new THREE.Color(PALETTE.ROPE_ORANGE_RED);
  const wetCol = new THREE.Color(0x6e311d);

  function updateEndpoints(p0, p1, sag) {
    const pos = geo.getAttribute('position');
    const col = geo.getAttribute('color');
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const x = lerp(p0.x, p1.x, f);
      const z = lerp(p0.z, p1.z, f);
      const dip = Math.sin(f * Math.PI) * sag;
      const y = lerp(p0.y, p1.y, f) - dip;

      const wetFactor = smoothstep(LAYOUT.WATER_Y + 0.35, LAYOUT.WATER_Y - 0.1, y);
      const c = dryCol.clone().lerp(wetCol, wetFactor);

      // Ribbon thickness
      pos.setXYZ(i * 2, x, y + 0.025, z);
      pos.setXYZ(i * 2 + 1, x, y - 0.025, z);
      col.setXYZ(i * 2, c.r, c.g, c.b);
      col.setXYZ(i * 2 + 1, c.r, c.g, c.b);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    geo.computeVertexNormals();
  }

  return { mesh, updateEndpoints };
}

export function createBoats(scene) {
  const root = new THREE.Group();
  root.name = 'HarborBoats';
  scene.add(root);

  const sharedTextures = {
    radarTex: createRadarScreenTexture(),
    fishfinderTex: createFishfinderTexture(),
    chartTex: createChartAndTideTexture(),
    talismanTex: createTalismanAndPhotoTexture(),
    woodTex: createWoodPlankTexture('#b68b61', '#8e6540'),
  };

  // Boat 1: Small open coastal white fishing boat near steps/boarding platform
  const boat1 = buildFishingBoat({
    name: 'Boat1_Open',
    regCode: '汐-214',
    boatTitle: '汐見丸',
    length: 4.15,
    beam: 1.52,
    hasCabin: false,
    stripeColor: '#3a6c88',
    textures: sharedTextures,
  });
  boat1.group.position.set(-0.78, LAYOUT.WATER_Y - 0.02, 6.45);
  boat1.group.rotation.y = Math.PI;
  root.add(boat1.group);

  // Boat 2: Star Sport-Fishing Boat near L-corner (cockpit open & angled toward camera!)
  const boat2 = buildFishingBoat({
    name: 'Boat2_SportFisher',
    regCode: '汐-408',
    boatTitle: 'はまかぜ',
    length: 5.05,
    beam: 1.82,
    hasCabin: true,
    stripeColor: '#2e6f7e',
    textures: sharedTextures,
  });
  boat2.group.position.set(-0.36, LAYOUT.WATER_Y - 0.04, 1.15);
  boat2.group.rotation.y = -0.22;
  root.add(boat2.group);

  // Boat 3: Upper quay mid berth cabined fishing boat
  const boat3 = buildFishingBoat({
    name: 'Boat3_Trawler',
    regCode: '汐-317',
    boatTitle: '第三潮風',
    length: 5.0,
    beam: 1.78,
    hasCabin: true,
    stripeColor: '#3b6782',
    textures: sharedTextures,
  });
  boat3.group.position.set(4.55, LAYOUT.WATER_Y - 0.04, -2.85);
  boat3.group.rotation.y = Math.PI * 0.5;
  root.add(boat3.group);

  // Boat 4: Outer berth departing/returning cabined fishing boat (10.5)
  const boat4 = buildFishingBoat({
    name: 'Boat4_Departing',
    regCode: '汐-509',
    boatTitle: 'あかね丸',
    length: 5.05,
    beam: 1.8,
    hasCabin: true,
    stripeColor: '#3f767c',
    textures: sharedTextures,
  });
  boat4.group.position.set(9.85, LAYOUT.WATER_Y - 0.04, -2.95);
  boat4.group.rotation.y = Math.PI * 0.5;
  root.add(boat4.group);

  // Dynamic catenary mooring ropes from bollards to boats
  const mooringLines = [
    { boat: boat1.group, localOffset: new THREE.Vector3(-0.3, 0.55, 1.8), bollardPos: new THREE.Vector3(-2.65, 1.72, 2.6), baseSag: 0.75 },
    { boat: boat1.group, localOffset: new THREE.Vector3(-0.4, 0.55, -1.7), bollardPos: new THREE.Vector3(-2.65, 1.72, 8.5), baseSag: 0.85 },
    { boat: boat2.group, localOffset: new THREE.Vector3(-0.4, 0.55, -2.1), bollardPos: new THREE.Vector3(-2.65, 1.72, -2.8), baseSag: 0.7 },
    { boat: boat2.group, localOffset: new THREE.Vector3(-0.4, 0.55, 2.1), bollardPos: new THREE.Vector3(-2.65, 1.72, 2.6), baseSag: 0.65 },
    { boat: boat3.group, localOffset: new THREE.Vector3(-0.4, 0.55, -2.0), bollardPos: new THREE.Vector3(0.5, 1.72, -5.15), baseSag: 0.72 },
    { boat: boat3.group, localOffset: new THREE.Vector3(-0.4, 0.55, 2.0), bollardPos: new THREE.Vector3(4.8, 1.72, -5.15), baseSag: 0.68 },
    { boat: boat4.group, localOffset: new THREE.Vector3(-0.4, 0.55, -2.0), bollardPos: new THREE.Vector3(4.8, 1.72, -5.15), baseSag: 0.82, isBoat4: true },
    { boat: boat4.group, localOffset: new THREE.Vector3(-0.4, 0.55, 2.0), bollardPos: new THREE.Vector3(9.2, 1.48, -4.95), baseSag: 0.65, isBoat4: true },
  ].map((spec) => ({
    ...spec,
    rope: createDynamicRope(root),
  }));

  // Departure & return spline for Boat 4 (10.5)
  const departCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(9.85, LAYOUT.WATER_Y - 0.04, -2.95),
    new THREE.Vector3(12.4, LAYOUT.WATER_Y - 0.04, -2.75),
    new THREE.Vector3(14.5, LAYOUT.WATER_Y - 0.04, -3.55),
    new THREE.Vector3(14.85, LAYOUT.WATER_Y - 0.04, -6.55),
    new THREE.Vector3(13.85, LAYOUT.WATER_Y - 0.04, -10.8),
    new THREE.Vector3(11.6, LAYOUT.WATER_Y - 0.04, -13.4),
  ]);

  const returnCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(11.6, LAYOUT.WATER_Y - 0.04, -13.4),
    new THREE.Vector3(9.8, LAYOUT.WATER_Y - 0.04, -11.5),
    new THREE.Vector3(13.2, LAYOUT.WATER_Y - 0.04, -8.8),
    new THREE.Vector3(14.7, LAYOUT.WATER_Y - 0.04, -5.2),
    new THREE.Vector3(13.6, LAYOUT.WATER_Y - 0.04, -2.8),
    new THREE.Vector3(9.85, LAYOUT.WATER_Y - 0.04, -2.95),
  ]);

  const tmpVec = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();

  function getBoat4State(t, isExportMode) {
    // In tour (0..60s), Boat 4 stays moored 0..44.5s, casts off smoothly 44.5..60s.
    // In continuous free view (90s cycle), returns to berth 60..78s and rests 78..90s!
    const period = isExportMode ? 60.0 : 90.0;
    const cyc = ((t % period) + period) % period;

    if (cyc < 44.5) {
      return {
        moored: true,
        pos: new THREE.Vector3(9.85, LAYOUT.WATER_Y - 0.04, -2.95),
        yaw: Math.PI * 0.5,
        wakeStrength: 0,
        trail: null,
      };
    } else if (cyc <= 60.0) {
      const u = smoothstep(44.5, 60.0, cyc);
      departCurve.getPointAt(u, tmpVec);
      departCurve.getTangentAt(u, tmpTan);
      const yaw = Math.atan2(tmpTan.x, tmpTan.z);
      const trail = [];
      for (let k = 0; k < 18; k++) {
        const age = k / 17;
        const backU = clamp(u - age * 0.19, 0, 1);
        const pt = departCurve.getPointAt(backU);
        const spread = (k % 2 === 0 ? 1 : -1) * age * 0.55;
        trail.push({
          x: pt.x + spread * 0.65,
          z: pt.z + spread * 0.65,
          age,
        });
      }
      return {
        moored: false,
        pos: tmpVec.clone(),
        yaw,
        wakeStrength: smoothstep(44.5, 47.0, cyc),
        trail,
        departProgress: u,
      };
    } else if (cyc <= 79.0) {
      const u = smoothstep(60.0, 79.0, cyc);
      returnCurve.getPointAt(u, tmpVec);
      returnCurve.getTangentAt(u, tmpTan);
      const yaw = Math.atan2(tmpTan.x, tmpTan.z);
      const trail = [];
      for (let k = 0; k < 18; k++) {
        const age = k / 17;
        const backU = clamp(u - age * 0.15, 0, 1);
        const pt = returnCurve.getPointAt(backU);
        trail.push({ x: pt.x, z: pt.z, age });
      }
      return {
        moored: false,
        pos: tmpVec.clone(),
        yaw,
        wakeStrength: (1.0 - smoothstep(75.5, 79.0, cyc)) * 0.65,
        trail,
        departProgress: 1.0,
      };
    }
    return {
      moored: true,
      pos: new THREE.Vector3(9.85, LAYOUT.WATER_Y - 0.04, -2.95),
      yaw: Math.PI * 0.5,
      wakeStrength: 0,
      trail: null,
    };
  }

  function update(t, env, isExportMode) {
    const b4State = getBoat4State(t, isExportMode);
    const wakeAge = b4State.wakeStrength > 0 ? (t - 45.0) : -1;

    const applyMooredMotion = (boatGroup, baseX, baseZ, baseYaw, phase, periodMul) => {
      const wy = getWaterWaveHeight(baseX, baseZ, t, env.gustStrength, env.gustFrontX);
      // Wake wave from departing Boat 4 reaches moored boats sequentially (10.5)
      let wakeBump = 0;
      if (!b4State.moored && b4State.departProgress !== undefined) {
        const distFromChannel = Math.hypot(baseX - 11.5, baseZ - (-2.8));
        const arrival = distFromChannel * 0.48;
        if (wakeAge > arrival) {
          const dt = wakeAge - arrival;
          wakeBump = Math.sin(dt * 4.5) * Math.exp(-dt * 0.45) * 0.095;
        }
      }
      const roll = Math.sin(t * 1.15 * periodMul + phase) * 0.042 + wakeBump * 0.9;
      const pitch = Math.cos(t * 0.92 * periodMul + phase * 1.3) * 0.025 + wakeBump * 0.4;

      boatGroup.position.set(
        baseX + Math.sin(t * 0.6 + phase) * 0.035,
        LAYOUT.WATER_Y - 0.03 + wy + wakeBump * 0.45,
        baseZ + Math.cos(t * 0.55 + phase) * 0.035
      );
      boatGroup.rotation.set(pitch, baseYaw + Math.sin(t * 0.4 + phase) * 0.015, roll);
      return { roll, pitch };
    };

    const m1 = applyMooredMotion(boat1.group, -0.78, 6.45, Math.PI, 0.2, 1.05);
    const m2 = applyMooredMotion(boat2.group, -0.36, 1.15, -0.22, 1.7, 0.92);
    const m3 = applyMooredMotion(boat3.group, 4.55, -2.85, Math.PI * 0.5, 3.1, 0.98);

    if (b4State.moored) {
      applyMooredMotion(boat4.group, 9.85, -2.95, Math.PI * 0.5, 4.4, 0.95);
    } else {
      const wy = getWaterWaveHeight(b4State.pos.x, b4State.pos.z, t, env.gustStrength, env.gustFrontX);
      boat4.group.position.set(b4State.pos.x, LAYOUT.WATER_Y - 0.02 + wy, b4State.pos.z);
      boat4.group.rotation.set(
        -0.025 * b4State.wakeStrength,
        b4State.yaw,
        Math.sin(t * 1.7) * 0.03
      );
    }

    // Update dynamic mooring lines (slacken & tighten as boats rock)
    boat1.group.updateMatrixWorld();
    boat2.group.updateMatrixWorld();
    boat3.group.updateMatrixWorld();
    boat4.group.updateMatrixWorld();

    const rollMap = new Map([
      [boat1.group, m1.roll],
      [boat2.group, m2.roll],
      [boat3.group, m3.roll],
      [boat4.group, 0],
    ]);

    for (const line of mooringLines) {
      if (line.isBoat4 && !b4State.moored) {
        line.rope.mesh.visible = false;
        continue;
      }
      line.rope.mesh.visible = true;
      const startW = line.localOffset.clone().applyMatrix4(line.boat.matrixWorld);
      const r = rollMap.get(line.boat) || 0;
      const dynamicSag = clamp(line.baseSag - r * 2.2, 0.22, 1.15);
      line.rope.updateEndpoints(startW, line.bollardPos, dynamicSag);
    }

    return {
      boat2WorldPos: boat2.group.position.clone(),
      boat4WorldPos: boat4.group.position.clone(),
      wakeInfo: {
        x: b4State.pos.x,
        z: b4State.pos.z,
        strength: b4State.wakeStrength,
        trail: b4State.trail,
      },
    };
  }

  return {
    group: root,
    boat2: boat2.group,
    boat4: boat4.group,
    update,
  };
}
