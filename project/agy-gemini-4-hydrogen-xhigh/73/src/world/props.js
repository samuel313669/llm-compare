import * as THREE from 'three';
import {
  LAYOUT,
  PALETTE,
  getSlipwaySurfaceY,
  lerp,
  mulberry32,
} from '../scene/constants.js';
import {
  addOutline,
  createAnimeMaterial,
  createSmoothOutline,
} from '../materials/toonMaterials.js';
import {
  createBuoyNumberTexture,
  createPortSignTexture,
  createVendingDisplayTexture,
  createWoodPlankTexture,
} from '../textures/proceduralTextures.js';
import { getWaterWaveHeight } from './waterAndPuddles.js';

function createCatenaryWire(p0, p1, sag, radius = 0.012, mat) {
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const f = i / 14;
    pts.push(
      new THREE.Vector3(
        lerp(p0.x, p1.x, f),
        lerp(p0.y, p1.y, f) - Math.sin(f * Math.PI) * sag,
        lerp(p0.z, p1.z, f)
      )
    );
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 14, radius, 5, false);
  return new THREE.Mesh(geo, mat);
}

function createNetClothTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = '#3f6f74';
  ctx.lineWidth = 3;
  for (let i = -128; i < 256; i += 14) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + 128, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHarborProps(scene) {
  const root = new THREE.Group();
  root.name = 'HarborProps';
  scene.add(root);

  const woodTex = createWoodPlankTexture('#b68b61', '#885f3b');
  const castIronMat = createAnimeMaterial({
    color: PALETTE.CAST_IRON,
    wetness: 0.14,
    rimStrength: 0.15,
  });
  const rustMat = createAnimeMaterial({
    color: PALETTE.RUST_METAL,
    wetness: 0.22,
    rimStrength: 0.16,
  });
  const steelMat = createAnimeMaterial({ color: 0x8ea2aa, wetness: 0.35 });
  const silverCaseMat = createAnimeMaterial({
    color: 0xcbd5da,
    wetness: 0.42,
    rimStrength: 0.28,
  });
  const whiteCrateMat = createAnimeMaterial({ color: 0xf1f5f6, wetness: 0.38 });
  const blueCrateMat = createAnimeMaterial({ color: 0x458fb8, wetness: 0.38 });

  // =========================================================================
  // 1. Two Silver-Gray Instrument Hard Cases (两只银灰色乐器硬箱, Section 4.3)
  // =========================================================================
  const buildHardCase = (w, h, d, stickerColor) => {
    const cg = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), silverCaseMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    createSmoothOutline(body, 0.01, PALETTE.OUTLINE_INK, 0.7);
    cg.add(body);

    // Molded aluminum rim strip & protective corner bumpers
    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.02, h * 0.22, d + 0.02),
      createAnimeMaterial({ color: 0x8e9ea6, wetness: 0.35 })
    );
    rim.position.y = h * 0.52;
    cg.add(rim);

    const bumperMat = createAnimeMaterial({ color: 0x2e3b42 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, h + 0.015, 0.06), bumperMat);
        b.position.set(sx * (w * 0.5 - 0.02), h * 0.5, sz * (d * 0.5 - 0.02));
        cg.add(b);
      }
    }

    // Latches & carry handle
    for (const lx of [-w * 0.26, w * 0.26]) {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.03), bumperMat);
      latch.position.set(lx, h * 0.52, d * 0.5 + 0.015);
      cg.add(latch);
    }
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.016, 6, 12, Math.PI), bumperMat);
    handle.rotation.z = Math.PI;
    handle.rotation.x = Math.PI * 0.5;
    handle.position.set(0, h * 0.52, d * 0.5 + 0.025);
    cg.add(handle);

    // Small school/band sticker decal on top lid
    const sticker = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, 0.075),
      createAnimeMaterial({ color: stickerColor, wetness: 0.2 })
    );
    sticker.rotation.x = -Math.PI * 0.5;
    sticker.rotation.z = 0.22;
    sticker.position.set(w * 0.16, h + 0.006, 0.03);
    cg.add(sticker);
    return cg;
  };

  const case1 = buildHardCase(1.04, 0.16, 0.42, 0x5bb2c7);
  case1.position.set(-4.75, LAYOUT.QUAY_Y, 7.15);
  case1.rotation.y = 0.24;
  root.add(case1);

  const case2 = buildHardCase(0.84, 0.21, 0.38, 0xf0aa48);
  case2.position.set(-4.22, LAYOUT.QUAY_Y, 7.62);
  case2.rotation.y = 0.36;
  root.add(case2);

  // =========================================================================
  // 2. Leaning Clear Vinyl Umbrella with Raindrops & Dripping Edge (4.3 & 10.1)
  // =========================================================================
  const umbGroup = new THREE.Group();
  umbGroup.position.set(-3.36, LAYOUT.QUAY_Y, 4.92);
  umbGroup.rotation.z = -0.36;
  umbGroup.rotation.x = 0.15;
  root.add(umbGroup);

  const shaftMat = createAnimeMaterial({ color: 0xadbcc2, wetness: 0.3 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.92, 8), shaftMat);
  shaft.position.y = 0.46;
  umbGroup.add(shaft);

  // White/ivory J-handle near top (handle resting against steps, canopy pointing down/outward or tip down)
  // Leaning umbrella with canopy slightly tilted up so drops drip off low rim!
  const handleMat = createAnimeMaterial({ color: 0xf2f4ef, wetness: 0.25 });
  const jHook = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 8, 12, Math.PI), handleMat);
  jHook.position.set(0.06, 0.05, 0);
  jHook.rotation.z = Math.PI;
  umbGroup.add(jHook);

  const canopyGeo = new THREE.ConeGeometry(0.52, 0.28, 12, 1, true);
  const canopyMat = new THREE.MeshPhongMaterial({
    color: 0xe6f7fa,
    transparent: true,
    opacity: 0.34,
    shininess: 100,
    specular: 0xffffff,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.y = 0.78;
  canopy.renderOrder = 6;
  umbGroup.add(canopy);

  // Umbrella metal ribs visible inside clear canopy
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.56, 4), shaftMat);
    rib.position.set(Math.cos(ang) * 0.25, 0.77, Math.sin(ang) * 0.25);
    rib.rotation.z = Math.cos(ang) * 1.05;
    rib.rotation.x = -Math.sin(ang) * 1.05;
    umbGroup.add(rib);
  }

  // Glistening rain beads clinging on umbrella canopy (伞面挂着雨珠)
  const dropMat = new THREE.MeshBasicMaterial({ color: 0xfff5d4, transparent: true, opacity: 0.88 });
  const dropGeo = new THREE.SphereGeometry(0.013, 6, 6);
  const umbRng = mulberry32(552);
  for (let i = 0; i < 24; i++) {
    const a = umbRng() * Math.PI * 2;
    const r = 0.12 + umbRng() * 0.37;
    const y = 0.91 - (r / 0.52) * 0.26;
    const bead = new THREE.Mesh(dropGeo, dropMat);
    bead.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    umbGroup.add(bead);
  }

  // Rim drip beads animated in update() (伞沿偶尔滴水)
  const dripDrops = [];
  const dripPositions = [
    [-3.18, LAYOUT.QUAY_Y + 0.72, 4.98], // Umbrella rim
    [-6.3, LAYOUT.QUAY_Y + 2.95, 8.5],   // Lamp 1 shade
    [-6.5, LAYOUT.QUAY_Y + 2.95, -2.35], // Lamp 2 shade
    [-0.1, LAYOUT.WATER_Y + 0.82, 1.4],  // Boat gunwale
  ];
  for (let i = 0; i < dripPositions.length; i++) {
    const [dx, dy, dz] = dripPositions[i];
    const dm = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), dropMat);
    dm.scale.set(0.75, 1.4, 0.75);
    root.add(dm);
    dripDrops.push({ mesh: dm, x: dx, topY: dy, botY: dy - 0.85, phase: i * 0.31 });
  }

  // =========================================================================
  // 3. Cast-Iron Bollards (黑色铸铁系船柱, Section 4.2)
  // =========================================================================
  const bollardCoords = [
    [-2.65, LAYOUT.QUAY_Y, 14.0],
    [-2.65, LAYOUT.QUAY_Y, 8.5], // Hero gull perch!
    [-2.65, LAYOUT.QUAY_Y, 2.6],
    [-2.65, LAYOUT.QUAY_Y, -2.8],
    [0.5, LAYOUT.QUAY_Y, -5.15],
    [4.8, LAYOUT.QUAY_Y, -5.15],
    [9.2, LAYOUT.BREAKWATER_Y, -4.95],
  ];
  for (const [bx, by, bz] of bollardCoords) {
    const bg = new THREE.Group();
    bg.position.set(bx, by, bz);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.08, 12), castIronMat);
    base.position.y = 0.04;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.38, 12), castIronMat);
    stem.position.y = 0.25;
    stem.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.12, 0.08, 12), castIronMat);
    cap.position.y = 0.45;
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.32, 8), castIronMat);
    cross.rotation.z = Math.PI * 0.5;
    cross.position.y = 0.36;
    bg.add(base, stem, cap, cross);
    addOutline(stem, 0.012);
    root.add(bg);
  }

  // =========================================================================
  // 4. Pier Lamp Posts with Circular Ring Shades & Overhead Wires (4.2 & 6)
  // =========================================================================
  const lampTops = [];
  const buildLampPost = (lx, lz, armYaw) => {
    const lg = new THREE.Group();
    lg.position.set(lx, LAYOUT.QUAY_Y, lz);
    lg.rotation.y = armYaw;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 3.25, 10), castIronMat);
    pole.position.y = 1.625;
    pole.castShadow = true;
    lg.add(pole);

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.88, 8), castIronMat);
    arm.rotation.z = -1.15;
    arm.position.set(0.36, 3.35, 0);
    lg.add(arm);

    // Circular ring shade (圆环形灯罩)
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.34, 0.14, 16, 1, true),
      createAnimeMaterial({ color: 0x3f6473, side: THREE.DoubleSide, wetness: 0.4 })
    );
    shade.position.set(0.72, 3.45, 0);
    const ringRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.022, 6, 16),
      createAnimeMaterial({ color: 0xe6eef0, wetness: 0.4 })
    );
    ringRim.rotation.x = Math.PI * 0.5;
    ringRim.position.set(0.72, 3.38, 0);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe8a6 })
    );
    bulb.position.set(0.72, 3.36, 0);
    lg.add(shade, ringRim, bulb);
    root.add(lg);
    lampTops.push(new THREE.Vector3(lx, LAYOUT.QUAY_Y + 3.05, lz));
  };

  buildLampPost(-6.8, 8.5, 0.15);
  buildLampPost(-6.8, -2.35, 0.05);
  buildLampPost(3.2, -5.35, -Math.PI * 0.5);

  // Utility pole near hillside & warehouse eaves
  const hillPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.5, 8), castIronMat);
  hillPole.position.set(-8.5, LAYOUT.QUAY_Y + 1.75, -8.3);
  hillPole.castShadow = true;
  root.add(hillPole);
  const hillPoleTop = new THREE.Vector3(-8.5, LAYOUT.QUAY_Y + 3.35, -8.3);

  // Slender diagonal overhead wires across the sky (4.2)
  const wireMat = createAnimeMaterial({ color: 0x263842 });
  root.add(createCatenaryWire(lampTops[0], lampTops[1], 0.42, 0.011, wireMat));
  root.add(createCatenaryWire(lampTops[1], lampTops[2], 0.48, 0.011, wireMat));
  root.add(createCatenaryWire(lampTops[1], hillPoleTop, 0.35, 0.011, wireMat));
  root.add(createCatenaryWire(hillPoleTop, lampTops[2], 0.52, 0.011, wireMat));
  root.add(createCatenaryWire(lampTops[0], new THREE.Vector3(-8.4, LAYOUT.QUAY_Y + 3.1, 4.8), 0.28, 0.01, wireMat));

  // =========================================================================
  // 5. Stacked Wet White Fish Crates & Blue Turnover Baskets (Section 6)
  // =========================================================================
  const addQuayCrateStack = (x, z, layers, yaw) => {
    for (let i = 0; i < layers; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.26, 0.46),
        i % 2 === 0 ? whiteCrateMat : blueCrateMat
      );
      m.position.set(x, LAYOUT.QUAY_Y + 0.13 + i * 0.265, z);
      m.rotation.y = yaw + (i % 2 === 0 ? 0.05 : -0.04);
      m.castShadow = true;
      m.receiveShadow = true;
      createSmoothOutline(m, 0.01);
      root.add(m);
    }
  };
  addQuayCrateStack(-6.9, 3.25, 3, 0.12);
  addQuayCrateStack(-6.2, 3.45, 2, -0.2);
  addQuayCrateStack(-7.2, -0.35, 3, 0.08);
  addQuayCrateStack(0.45, -6.1, 2, 0.3);

  // =========================================================================
  // 6. Drying Fishing Net on Iron Rack & Rope Garlands with Floats (6 & 10.2)
  // =========================================================================
  const netRackGroup = new THREE.Group();
  netRackGroup.position.set(2.3, LAYOUT.QUAY_Y, -7.8);
  root.add(netRackGroup);

  const rackTopY = 1.68;
  const rackW = 2.6;
  for (const rx of [-rackW * 0.5, rackW * 0.5]) {
    const legA = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.75, 6), rustMat);
    legA.position.set(rx, 0.85, -0.22);
    legA.rotation.x = 0.16;
    const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.75, 6), rustMat);
    legB.position.set(rx, 0.85, 0.22);
    legB.rotation.x = -0.16;
    netRackGroup.add(legA, legB);
  }
  const rackBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, rackW + 0.3, 8), rustMat);
  rackBar.rotation.z = Math.PI * 0.5;
  rackBar.position.y = rackTopY;
  netRackGroup.add(rackBar);

  // Animated Drying Net Mesh (vertex sway in wind & gusts)
  const netGeo = new THREE.PlaneGeometry(rackW - 0.15, 1.45, 10, 8);
  netGeo.translate(0, -0.725, 0);
  const netBasePos = netGeo.getAttribute('position').array.slice();
  const netMat = createAnimeMaterial({
    color: 0x62989e,
    map: createNetClothTexture(),
    transparent: true,
    alphaTest: 0.25,
    side: THREE.DoubleSide,
    wetness: 0.3,
  });
  const netMesh = new THREE.Mesh(netGeo, netMat);
  netMesh.position.set(0, rackTopY, 0.05);
  netRackGroup.add(netMesh);

  // Rope garland studded with colorful buoy floats (缀满浮球的绳串)
  const garlandGroup = new THREE.Group();
  garlandGroup.position.set(2.3, LAYOUT.QUAY_Y + 1.15, -7.45);
  root.add(garlandGroup);
  const floatColors = [0xec6d3a, 0xf2c94c, 0x4ca6b5, 0xe8f2f4];
  const floatMeshes = [];
  for (let i = 0; i < 9; i++) {
    const f = i / 8;
    const fx = lerp(-1.25, 1.25, f);
    const fy = -Math.sin(f * Math.PI) * 0.42;
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 8),
      createAnimeMaterial({ color: floatColors[i % floatColors.length], wetness: 0.35 })
    );
    sphere.position.set(fx, fy, 0);
    addOutline(sphere, 0.01);
    garlandGroup.add(sphere);
    floatMeshes.push({ mesh: sphere, baseY: fy, xWorld: 2.3 + fx, phase: i * 0.6 });
  }

  // =========================================================================
  // 7. Rusted Hand-Crank Winch & Small Derrick Crane (Section 6)
  // =========================================================================
  const winchGroup = new THREE.Group();
  winchGroup.position.set(-3.15, LAYOUT.QUAY_Y, -3.55);
  winchGroup.rotation.y = 0.55;
  root.add(winchGroup);

  const wBase = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.65), rustMat);
  wBase.position.y = 0.07;
  const wPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.72, 10), rustMat);
  wPedestal.position.y = 0.46;
  const wDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.36, 10), castIronMat);
  wDrum.rotation.z = Math.PI * 0.5;
  wDrum.position.set(0, 0.66, -0.15);
  const wCrank = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.04), steelMat);
  wCrank.position.set(0.22, 0.68, -0.15);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 2.25, 8), rustMat);
  boom.position.set(0, 1.55, 0.65);
  boom.rotation.x = 0.65;
  boom.castShadow = true;
  const hoistCable = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.15, 5), castIronMat);
  hoistCable.position.set(0, 1.75, 1.32);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 6, 10, Math.PI * 1.4), steelMat);
  hook.position.set(0, 1.14, 1.32);
  winchGroup.add(wBase, wPedestal, wDrum, wCrank, boom, hoistCable, hook);

  // =========================================================================
  // 8. Numbered Mooring Buoys ("01", "02", "03") (Section 6 & 10.5)
  // =========================================================================
  const buoySpecs = [
    { num: '01', x: 3.6, z: 5.2 },
    { num: '02', x: 6.8, z: 2.4 },
    { num: '03', x: 10.2, z: 1.4 },
  ];
  const buoys = [];
  for (const bs of buoySpecs) {
    const bg = new THREE.Group();
    const bMat = createAnimeMaterial({
      color: 0xffffff,
      map: createBuoyNumberTexture(bs.num),
      wetness: 0.42,
      rimStrength: 0.22,
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), bMat);
    body.castShadow = true;
    addOutline(body, 0.012);
    const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 6, 12), rustMat);
    topRing.position.y = 0.34;
    bg.add(body, topRing);
    bg.position.set(bs.x, LAYOUT.WATER_Y + 0.02, bs.z);
    root.add(bg);
    buoys.push({ group: bg, x: bs.x, z: bs.z, phase: bs.x * 0.6 });
  }

  // =========================================================================
  // 9. Long-Handled Landing Net & Blue Bucket against Warehouse Wall (Section 6)
  // =========================================================================
  const netPoleGroup = new THREE.Group();
  netPoleGroup.position.set(-8.22, LAYOUT.QUAY_Y, 4.4);
  netPoleGroup.rotation.z = 0.16;
  root.add(netPoleGroup);

  const handlePole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.025, 1.85, 6),
    createAnimeMaterial({ color: 0x99734e })
  );
  handlePole.position.y = 0.92;
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.018, 6, 14), steelMat);
  hoop.rotation.x = Math.PI * 0.5;
  hoop.position.y = 1.92;
  const bag = new THREE.Mesh(
    new THREE.ConeGeometry(0.21, 0.34, 10),
    createAnimeMaterial({ color: 0x4f7e85, transparent: true, opacity: 0.78 })
  );
  bag.rotation.x = Math.PI;
  bag.position.y = 1.75;
  netPoleGroup.add(handlePole, hoop, bag);

  const bucket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.14, 0.28, 12),
    blueCrateMat
  );
  bucket.position.set(-7.9, LAYOUT.QUAY_Y + 0.14, 4.8);
  createSmoothOutline(bucket, 0.008);
  root.add(bucket);

  // =========================================================================
  // 10. Vending Machine with Rusted Awning & Glowing Lightbox (Section 6)
  // =========================================================================
  const vmGroup = new THREE.Group();
  vmGroup.position.set(-8.0, LAYOUT.QUAY_Y, -2.55);
  vmGroup.rotation.y = Math.PI * 0.5;
  root.add(vmGroup);

  const vmBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 1.82, 0.66),
    createAnimeMaterial({ color: 0xd8ecf2, wetness: 0.28 })
  );
  vmBody.position.y = 0.91;
  vmBody.castShadow = true;
  createSmoothOutline(vmBody, 0.014);
  vmGroup.add(vmBody);

  const vmDisplay = new THREE.Mesh(
    new THREE.PlaneGeometry(0.78, 1.05),
    new THREE.MeshBasicMaterial({ map: createVendingDisplayTexture() })
  );
  vmDisplay.position.set(0, 1.14, 0.335);
  vmGroup.add(vmDisplay);

  const vmSlot = new THREE.Mesh(
    new THREE.BoxGeometry(0.64, 0.22, 0.04),
    castIronMat
  );
  vmSlot.position.set(0, 0.36, 0.335);
  vmGroup.add(vmSlot);

  // Rusted rain awning over vending machine
  const vmAwning = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.06, 0.48), rustMat);
  vmAwning.position.set(0, 1.88, 0.22);
  vmAwning.rotation.x = 0.24;
  vmAwning.castShadow = true;
  vmGroup.add(vmAwning);

  const vmLight = new THREE.PointLight(0xd9f6ff, 0.75, 4.0, 2);
  vmLight.position.set(0, 1.2, 0.65);
  vmGroup.add(vmLight);

  // =========================================================================
  // 11. Half-Hauled Overturned Wooden Sampan on Slipway (Section 6)
  // =========================================================================
  const sampanGroup = new THREE.Group();
  const sx = -4.45;
  const sy = getSlipwaySurfaceY(sx);
  sampanGroup.position.set(sx, sy + 0.06, 11.55);
  sampanGroup.rotation.z = -Math.atan2(2.3, 4.8);
  sampanGroup.rotation.y = 0.14;
  root.add(sampanGroup);

  const sampanWoodMat = createAnimeMaterial({
    color: 0xffffff,
    map: woodTex,
    wetness: 0.26,
    rimStrength: 0.2,
  });
  const sampanGeo = new THREE.BoxGeometry(2.55, 0.52, 1.12, 10, 4, 6);
  const sPos = sampanGeo.getAttribute('position');
  for (let i = 0; i < sPos.count; i++) {
    const x = sPos.getX(i);
    const y = sPos.getY(i);
    let z = sPos.getZ(i);
    const nx = x / 1.275;
    const ny = Math.max(0, Math.min(1, (y + 0.26) / 0.52)); // 0 rim .. 1 hull keel top
    const taper = 1.0 - Math.pow(Math.min(1, Math.abs(nx)), 1.65) * 0.82;
    const keelRound = lerp(1.0, 0.58, Math.pow(ny, 0.9));
    z *= taper * keelRound;
    sPos.setXYZ(i, x, y + ny * 0.08, z);
  }
  sampanGeo.computeVertexNormals();
  const sampanMesh = new THREE.Mesh(sampanGeo, sampanWoodMat);
  // Lift slightly on one gunwale block so there is a cozy visible shelter cavity underneath for the harbor cat!
  sampanMesh.position.y = 0.34;
  sampanMesh.rotation.x = 0.09;
  sampanMesh.castShadow = true;
  sampanMesh.receiveShadow = true;
  addOutline(sampanMesh, 0.014);
  sampanGroup.add(sampanMesh);

  // =========================================================================
  // 12. Faded Port & Safety Signboard ("汐見漁港 / 注意落水", Section 6)
  // =========================================================================
  const signGroup = new THREE.Group();
  signGroup.position.set(-3.15, LAYOUT.QUAY_Y, 8.95);
  signGroup.rotation.y = 0.45;
  root.add(signGroup);

  for (const px of [-0.34, 0.34]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 1.38, 6), rustMat);
    post.position.set(px, 0.69, 0);
    post.castShadow = true;
    signGroup.add(post);
  }
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.72, 0.05),
    createAnimeMaterial({ color: 0xdfe5de, wetness: 0.2 })
  );
  signBoard.position.y = 1.12;
  signBoard.castShadow = true;
  createSmoothOutline(signBoard, 0.01);
  const signFront = new THREE.Mesh(
    new THREE.PlaneGeometry(0.91, 0.68),
    createAnimeMaterial({ color: 0xffffff, map: createPortSignTexture(), wetness: 0.16 })
  );
  signFront.position.set(0, 1.12, 0.028);
  signGroup.add(signBoard, signFront);

  // =========================================================================
  // 13. Windsock & Small Port Flags (Section 6 & 10.2)
  // =========================================================================
  const wsGroup = new THREE.Group();
  wsGroup.position.set(7.65, LAYOUT.QUAY_Y, -5.25);
  root.add(wsGroup);

  const wsMast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.038, 2.55, 8), steelMat);
  wsMast.position.y = 1.275;
  wsMast.castShadow = true;
  wsGroup.add(wsMast);

  const wsPivot = new THREE.Group();
  wsPivot.position.y = 2.48;
  wsGroup.add(wsPivot);

  const sockGeo = new THREE.ConeGeometry(0.16, 0.85, 10, 8, true);
  sockGeo.rotateZ(-Math.PI * 0.5);
  sockGeo.translate(-0.425, 0, 0);
  // Striped orange/white vertex colors on windsock
  const sPosArr = sockGeo.getAttribute('position');
  const sColArr = new Float32Array(sPosArr.count * 3);
  for (let i = 0; i < sPosArr.count; i++) {
    const x = sPosArr.getX(i);
    const band = Math.floor((-x / 0.85) * 4) % 2 === 0;
    const c = band ? new THREE.Color(0xeb6c3c) : new THREE.Color(0xf6fafb);
    sColArr[i * 3] = c.r;
    sColArr[i * 3 + 1] = c.g;
    sColArr[i * 3 + 2] = c.b;
  }
  sockGeo.setAttribute('color', new THREE.BufferAttribute(sColArr, 3));
  const sockBasePos = sPosArr.array.slice();
  const windsockMesh = new THREE.Mesh(
    sockGeo,
    createAnimeMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide })
  );
  wsPivot.add(windsockMesh);

  // Small harbor flags on upper quay corner
  const flags = [];
  const flagCoords = [
    [-2.55, LAYOUT.QUAY_Y, -4.65, 0x3b8ea5],
    [7.45, LAYOUT.QUAY_Y, -6.2, 0xe87b48],
  ];
  for (const [fx, fy, fz, fcol] of flagCoords) {
    const fg = new THREE.Group();
    fg.position.set(fx, fy, fz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.85, 6), steelMat);
    pole.position.y = 0.925;
    fg.add(pole);

    const fGeo = new THREE.PlaneGeometry(0.62, 0.36, 8, 2);
    fGeo.translate(-0.31, 0, 0);
    const fBase = fGeo.getAttribute('position').array.slice();
    const flagMesh = new THREE.Mesh(
      fGeo,
      createAnimeMaterial({ color: fcol, side: THREE.DoubleSide, wetness: 0.2 })
    );
    flagMesh.position.y = 1.66;
    fg.add(flagMesh);
    root.add(fg);
    flags.push({ mesh: flagMesh, basePos: fBase, x: fx, phase: fx * 0.7 });
  }

  function update(t, env, boatWakeInfo) {
    // 1. Dripping beads from umbrella rim, lamp shades & boat gunwale (10.1)
    for (const d of dripDrops) {
      const cyc = ((t * 0.55 + d.phase) % 1.0);
      if (cyc < 0.22) {
        d.mesh.visible = true;
        d.mesh.position.set(d.x, d.topY, dripPositions[dripDrops.indexOf(d)][2]);
        const swell = 0.6 + (cyc / 0.22) * 0.65;
        d.mesh.scale.set(0.75 * swell, 1.2 * swell, 0.75 * swell);
      } else if (cyc < 0.52) {
        const fall = (cyc - 0.22) / 0.3;
        d.mesh.visible = true;
        d.mesh.position.set(
          d.x,
          lerp(d.topY, d.botY, fall * fall),
          dripPositions[dripDrops.indexOf(d)][2]
        );
        d.mesh.scale.set(0.65, 1.5, 0.65);
      } else {
        d.mesh.visible = false;
      }
    }

    // 2. Drying fishing net & float garlands blowing sequentially in wind/gusts (10.2)
    const netGust = env.gustStrength * Math.exp(-Math.pow((2.3 - env.gustFrontX) / 4.8, 2));
    const nPos = netMesh.geometry.getAttribute('position');
    for (let i = 0; i < nPos.count; i++) {
      const bx = netBasePos[i * 3];
      const by = netBasePos[i * 3 + 1];
      const bz = netBasePos[i * 3 + 2];
      const hang = Math.max(0, -by / 1.45);
      const sway =
        (0.06 + netGust * 0.36) * hang * Math.sin(t * (2.4 + netGust * 3.5) + bx * 1.4 + by * 2.1) -
        netGust * 0.32 * hang;
      nPos.setXYZ(i, bx, by, bz + sway);
    }
    nPos.needsUpdate = true;

    for (const fl of floatMeshes) {
      const gHit = env.gustStrength * Math.exp(-Math.pow((fl.xWorld - env.gustFrontX) / 4.5, 2));
      fl.mesh.position.z = Math.sin(t * 2.5 + fl.phase) * (0.04 + gHit * 0.16) - gHit * 0.14;
      fl.mesh.position.y = fl.baseY + Math.abs(Math.sin(t * 2.2 + fl.phase)) * gHit * 0.06;
    }

    // 3. Windsock & small flags fluttering sequentially (10.2)
    const wsGust = env.gustStrength * Math.exp(-Math.pow((7.65 - env.gustFrontX) / 4.8, 2));
    const wsLift = 0.25 + env.windBase * 0.4 + wsGust * 0.95;
    wsPivot.rotation.z = lerp(-0.68, 0.08, Math.min(1, wsLift));
    const wsPos = windsockMesh.geometry.getAttribute('position');
    for (let i = 0; i < wsPos.count; i++) {
      const bx = sockBasePos[i * 3];
      const by = sockBasePos[i * 3 + 1];
      const bz = sockBasePos[i * 3 + 2];
      const dist = Math.max(0, -bx / 0.85);
      const wave = Math.sin(t * (5.5 + wsGust * 6.5) + bx * 6.5) * (0.04 + wsGust * 0.11) * dist;
      wsPos.setXYZ(i, bx, by + wave * 0.6, bz + wave);
    }
    wsPos.needsUpdate = true;

    for (const fl of flags) {
      const fGust = env.gustStrength * Math.exp(-Math.pow((fl.x - env.gustFrontX) / 4.8, 2));
      const fPos = fl.mesh.geometry.getAttribute('position');
      for (let i = 0; i < fPos.count; i++) {
        const bx = fl.basePos[i * 3];
        const by = fl.basePos[i * 3 + 1];
        const bz = fl.basePos[i * 3 + 2];
        const d = Math.max(0, -bx / 0.62);
        const ripple = Math.sin(t * (5.0 + fGust * 7.0) + bx * 8.0 + fl.phase) * (0.03 + fGust * 0.1) * d;
        const droop = -(1.0 - Math.min(1, 0.35 + fGust * 0.8)) * 0.12 * d;
        fPos.setXYZ(i, bx, by + droop, bz + ripple);
      }
      fPos.needsUpdate = true;
    }

    // 4. Numbered mooring buoys bobbing + reacting sequentially to Boat 4 wake (10.5)
    for (const b of buoys) {
      const wy = getWaterWaveHeight(b.x, b.z, t, env.gustStrength, env.gustFrontX);
      let wakeTilt = 0;
      if (boatWakeInfo && boatWakeInfo.strength > 0.02) {
        const dist = Math.hypot(b.x - boatWakeInfo.x, b.z - boatWakeInfo.z);
        wakeTilt = Math.exp(-dist * 0.22) * Math.sin(dist * 3.0 - t * 6.0) * 0.28 * boatWakeInfo.strength;
      }
      b.group.position.y = LAYOUT.WATER_Y + 0.02 + wy + wakeTilt * 0.25;
      b.group.rotation.z = Math.sin(t * 1.6 + b.phase) * 0.12 + wakeTilt;
      b.group.rotation.x = Math.cos(t * 1.3 + b.phase) * 0.1;
    }
  }

  return { group: root, update };
}
