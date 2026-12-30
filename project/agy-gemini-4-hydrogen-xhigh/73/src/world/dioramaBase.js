import * as THREE from 'three';
import {
  LAYOUT,
  PALETTE,
  clamp,
  getSeabedHeight,
  getSlipwaySurfaceY,
  lerp,
  mulberry32,
  smoothstep,
} from '../scene/constants.js';
import { addOutline, createAnimeMaterial, createSmoothOutline } from '../materials/toonMaterials.js';
import {
  createCutawayStrataTexture,
  createRoofTileTexture,
  createSeabedTexture,
  createSeawallBlockTexture,
  createWetConcreteTexture,
  createHazardStripeTexture,
  createWoodPlankTexture,
} from '../textures/proceduralTextures.js';

function createTetrapodGeometry(scale = 0.62) {
  // Authentic 4-legged tetrahedral concrete armor unit
  const dirs = [
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0.9428, -0.3333, 0),
    new THREE.Vector3(-0.4714, -0.3333, 0.8165),
    new THREE.Vector3(-0.4714, -0.3333, -0.8165),
  ];
  const legGeo = new THREE.CylinderGeometry(0.18 * scale, 0.34 * scale, 0.92 * scale, 8);
  legGeo.translate(0, 0.42 * scale, 0);

  const positions = [];
  const normals = [];
  const uvs = [];
  const up = new THREE.Vector3(0, 1, 0);
  const nonIndexed = legGeo.toNonIndexed();
  const posAttr = nonIndexed.getAttribute('position');
  const normAttr = nonIndexed.getAttribute('normal');
  const uvAttr = nonIndexed.getAttribute('uv');

  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (const dir of dirs) {
    q.setFromUnitVectors(up, dir.clone().normalize());
    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i).applyQuaternion(q);
      n.fromBufferAttribute(normAttr, i).applyQuaternion(q).normalize();
      positions.push(v.x, v.y, v.z);
      normals.push(n.x, n.y, n.z);
      uvs.push(uvAttr.getX(i), uvAttr.getY(i));
    }
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return merged;
}

function buildCutawaySkirtStrip(pointsXZ, bottomY, heightFn, material, flipWinding = false) {
  // Creates a vertical ribbon mesh along pointsXZ from bottomY up to heightFn(x,z)
  const segs = pointsXZ.length - 1;
  const positions = new Float32Array(segs * 6 * 3);
  const normals = new Float32Array(segs * 6 * 3);
  const uvs = new Float32Array(segs * 6 * 2);

  let ptrP = 0;
  let ptrU = 0;
  let totalLen = 0;
  const cumLen = [0];
  for (let i = 0; i < segs; i++) {
    totalLen += Math.hypot(pointsXZ[i + 1][0] - pointsXZ[i][0], pointsXZ[i + 1][1] - pointsXZ[i][1]);
    cumLen.push(totalLen);
  }

  for (let i = 0; i < segs; i++) {
    const [x0, z0] = pointsXZ[i];
    const [x1, z1] = pointsXZ[i + 1];
    const y0Top = heightFn(x0, z0);
    const y1Top = heightFn(x1, z1);

    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz) || 1;
    let nx = dz / len;
    let nz = -dx / len;
    if (flipWinding) {
      nx = -nx;
      nz = -nz;
    }

    const u0 = cumLen[i] * 0.25;
    const u1 = cumLen[i + 1] * 0.25;

    const verts = flipWinding
      ? [
          [x0, bottomY, z0, u0, 0],
          [x1, y1Top, z1, u1, 1],
          [x1, bottomY, z1, u1, 0],
          [x0, bottomY, z0, u0, 0],
          [x0, y0Top, z0, u0, 1],
          [x1, y1Top, z1, u1, 1],
        ]
      : [
          [x0, bottomY, z0, u0, 0],
          [x1, bottomY, z1, u1, 0],
          [x1, y1Top, z1, u1, 1],
          [x0, bottomY, z0, u0, 0],
          [x1, y1Top, z1, u1, 1],
          [x0, y0Top, z0, u0, 1],
        ];

    for (const [vx, vy, vz, uu, vv] of verts) {
      positions[ptrP] = vx;
      positions[ptrP + 1] = vy;
      positions[ptrP + 2] = vz;
      normals[ptrP] = nx;
      normals[ptrP + 1] = 0;
      normals[ptrP + 2] = nz;
      ptrP += 3;
      uvs[ptrU] = uu;
      uvs[ptrU + 1] = vv;
      ptrU += 2;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

export function createDioramaBase(scene) {
  const root = new THREE.Group();
  root.name = 'DioramaBase';
  scene.add(root);

  const concreteTex = createWetConcreteTexture();
  const seawallTex = createSeawallBlockTexture();
  const hazardTex = createHazardStripeTexture();
  const seabedTex = createSeabedTexture();
  const tileTexDark = createRoofTileTexture('#4d6b7a');
  const tileTexTerracotta = createRoofTileTexture('#b8684e');
  const woodTex = createWoodPlankTexture('#b68b61', '#8e6540');

  const concreteMat = createAnimeMaterial({
    color: 0xffffff,
    map: concreteTex,
    wetness: 0.42,
    rimStrength: 0.16,
  });

  const seawallMat = createAnimeMaterial({
    color: 0xffffff,
    map: seawallTex,
    wetness: 0.32,
    rimStrength: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });

  const strataTex = createCutawayStrataTexture();
  const strataMat = createAnimeMaterial({
    color: 0xffffff,
    map: strataTex,
    wetness: 0.08,
    rimStrength: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });

  const hazardMat = createAnimeMaterial({
    color: 0xffffff,
    map: hazardTex,
    wetness: 0.3,
  });

  const plinthMat = createAnimeMaterial({
    color: 0x31454e,
    wetness: 0.08,
    rimStrength: 0.14,
    shadowCyan: 0.15,
  });

  const earthCutMat = createAnimeMaterial({
    color: 0x7c7465,
    wetness: 0.08,
    rimStrength: 0.08,
  });

  // 1. Museum Plinth Frame at bottom of square diorama (32 x 32)
  const plinthGeo = new THREE.BoxGeometry(32.5, 0.38, 32.5);
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.set(0, -4.04, 0);
  plinth.receiveShadow = true;
  root.add(plinth);

  const plinthSubGeo = new THREE.BoxGeometry(32.02, 0.25, 32.02);
  const plinthSub = new THREE.Mesh(
    plinthSubGeo,
    createAnimeMaterial({ color: 0x4b5c63, wetness: 0.05 })
  );
  plinthSub.position.set(0, -3.76, 0);
  root.add(plinthSub);

  // 2. Concrete Quay Slabs (carefully segmented so Steps & Slipway recess cleanly without Z-fighting)
  const addQuayBlock = (x0, x1, z0, z1, yTop = LAYOUT.QUAY_Y, yBot = -3.75, mat = concreteMat) => {
    const w = x1 - x0;
    const d = z1 - z0;
    const h = yTop - yBot;
    const geo = new THREE.BoxGeometry(w, h, d);
    // Adjust side UVs to avoid vertical concrete stretching on side cutaway
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((x0 + x1) * 0.5, (yTop + yBot) * 0.5, (z0 + z1) * 0.5);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };

  // Back-left main land slab
  addQuayBlock(-16.0, -7.0, -16.0, 16.0);
  // Mid quay north of slipway
  addQuayBlock(-7.0, -3.4, -16.0, 9.6);
  // Mid quay south of slipway
  addQuayBlock(-7.0, -3.4, 13.4, 16.0);
  // Edge quay north of steps
  addQuayBlock(-3.4, -2.2, -16.0, 3.8);
  // Edge quay between platform and slipway
  addQuayBlock(-3.4, -2.2, 7.6, 9.6);
  // Edge quay south of slipway
  addQuayBlock(-3.4, -2.2, 13.4, 16.0);
  // Upper quay wing
  addQuayBlock(-2.2, 8.2, -16.0, -4.5);

  // Under-slipway solid foundation below the ramp slope
  addQuayBlock(-7.0, -2.2, 9.6, 13.4, -0.92, -3.75, earthCutMat);

  // 3. Lower Boarding Platform & Concrete Steps (X in [-3.4, -2.2], Z in [3.8, 7.6])
  addQuayBlock(-3.4, -2.2, 3.8, 7.6, LAYOUT.PLATFORM_Y, -3.75, concreteMat);
  // 3 concrete steps descending from Z = 3.8 (Y=1.40) to Z = 4.75 (Y=0.45)
  const stepHeights = [1.16, 0.92, 0.68];
  stepHeights.forEach((sy, idx) => {
    addQuayBlock(
      -3.38,
      -2.22,
      3.8 + idx * 0.32,
      3.8 + (idx + 1) * 0.32,
      sy,
      LAYOUT.PLATFORM_Y - 0.05,
      concreteMat
    );
  });

  // 4. Sloped Slipway Ramp (スロープ) (X in [-7.0, -2.2], Z in [9.6, 13.4])
  const slipShape = new THREE.Shape();
  slipShape.moveTo(-7.0, -0.92);
  slipShape.lineTo(-2.2, -0.92);
  slipShape.lineTo(-2.2, getSlipwaySurfaceY(-2.2));
  slipShape.lineTo(-7.0, getSlipwaySurfaceY(-7.0));
  slipShape.closePath();
  const slipGeo = new THREE.ExtrudeGeometry(slipShape, {
    depth: 3.8,
    bevelEnabled: false,
  });
  // ExtrudeGeometry extrudes along +Z; rotate/translate cleanly so Z spans [9.6, 13.4]
  const slipMesh = new THREE.Mesh(slipGeo, concreteMat);
  slipMesh.position.set(0, 0, 9.6);
  slipMesh.castShadow = true;
  slipMesh.receiveShadow = true;
  root.add(slipMesh);

  // Slipway traction grooves
  const grooveMat = createAnimeMaterial({ color: 0x7b9099, wetness: 0.4 });
  for (let gx = -6.6; gx <= -2.5; gx += 0.35) {
    const gy = getSlipwaySurfaceY(gx);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 3.65), grooveMat);
    bar.position.set(gx, gy + 0.01, 11.5);
    bar.rotation.z = -Math.atan2(2.3, 4.8);
    bar.receiveShadow = true;
    root.add(bar);
  }

  // 5. Harbor-Facing Layered Concrete Seawall Facades with Tidal Lines
  const addSeawallPanel = (x, z, w, h, rotY) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const panel = new THREE.Mesh(geo, seawallMat);
    panel.position.set(x, LAYOUT.QUAY_Y - h * 0.5, z);
    panel.rotation.y = rotY;
    panel.receiveShadow = true;
    root.add(panel);
    return panel;
  };

  // Inner quay X = -2.19 facing +X
  addSeawallPanel(-2.19, -0.35, 8.3, 4.85, Math.PI * 0.5); // Z = -4.5 .. 3.8
  addSeawallPanel(-2.19, 8.6, 2.0, 4.85, Math.PI * 0.5);   // Z = 7.6 .. 9.6
  addSeawallPanel(-2.19, 14.7, 2.6, 4.85, Math.PI * 0.5);  // Z = 13.4 .. 16.0
  // Lower platform seawall facing +X
  const platWall = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.9), seawallMat);
  platWall.position.set(-2.19, LAYOUT.PLATFORM_Y - 1.95, 5.7);
  platWall.rotation.y = Math.PI * 0.5;
  platWall.receiveShadow = true;
  root.add(platWall);

  // Upper quay Z = -4.49 facing +Z (X = -2.2 .. 8.2)
  addSeawallPanel(3.0, -4.49, 10.4, 4.85, 0);
  // Upper quay east side X = 8.21 facing +X (Z = -16 .. -6.5)
  addSeawallPanel(8.21, -11.25, 9.5, 4.85, Math.PI * 0.5);

  // Outer diorama cutaway walls: clean earth/concrete strata on dry edges
  const addStrataPanel = (x, z, w, h, rotY) => {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), strataMat);
    panel.position.set(x, LAYOUT.QUAY_Y - h * 0.5, z);
    panel.rotation.y = rotY;
    panel.receiveShadow = true;
    root.add(panel);
  };
  addStrataPanel(-9.1, 16.01, 13.8, 5.15, 0); // Front land cutaway Z=+16
  addStrataPanel(-16.01, 0, 32.0, 5.15, -Math.PI * 0.5); // West cutaway X=-16
  addStrataPanel(-3.9, -16.01, 24.2, 5.15, Math.PI); // North dry cutaway Z=-16

  // Seabed cutaway skirts along the water outer boundaries (Z=+16, X=+16, Z=-16)
  const sampleLine = (x0, z0, x1, z1, steps) => {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      pts.push([lerp(x0, x1, f), lerp(z0, z1, f)]);
    }
    return pts;
  };
  const seabedCutMat = createAnimeMaterial({
    color: 0xffffff,
    map: seabedTex,
    wetness: 0.12,
  });
  // Front Z=+16 seabed slice (X=-2.2 to +16)
  root.add(
    buildCutawaySkirtStrip(
      sampleLine(-2.2, 15.99, 15.99, 15.99, 32),
      -3.75,
      getSeabedHeight,
      seabedCutMat,
      false
    )
  );
  // Right X=+16 seabed slice (Z=+16 down to Z=-16)
  root.add(
    buildCutawaySkirtStrip(
      sampleLine(15.99, 15.99, 15.99, -15.99, 48),
      -3.75,
      getSeabedHeight,
      seabedCutMat,
      false
    )
  );
  // Back Z=-16 outer sea seabed slice (X=+16 down to +8.2)
  root.add(
    buildCutawaySkirtStrip(
      sampleLine(15.99, -15.99, 8.2, -15.99, 20),
      -3.75,
      getSeabedHeight,
      seabedCutMat,
      false
    )
  );

  // 6. Yellow-Black Hazard Wheel Guard Curbs (护轮坎)
  const addCurb = (x0, x1, z0, z1) => {
    const w = x1 - x0;
    const d = z1 - z0;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, LAYOUT.CURB_HEIGHT, d),
      hazardMat
    );
    mesh.position.set((x0 + x1) * 0.5, LAYOUT.QUAY_Y + LAYOUT.CURB_HEIGHT * 0.5, (z0 + z1) * 0.5);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    createSmoothOutline(mesh, 0.012, PALETTE.OUTLINE_INK, 0.65);
    root.add(mesh);
  };
  addCurb(-2.48, -2.2, -4.5, 3.8);
  addCurb(-2.48, -2.2, 7.6, 9.6);
  addCurb(-2.48, -2.2, 13.4, 15.8);
  addCurb(-2.48, 8.1, -4.78, -4.5);

  // 7. Rusted Iron Mooring Ladders & Seawall Mooring Rings
  const rustIronMat = createAnimeMaterial({
    color: PALETTE.RUST_METAL,
    wetness: 0.25,
    rimStrength: 0.16,
  });
  const addLadder = (x, z, topY, botY, rotY) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const h = topY - botY;
    const railGeo = new THREE.CylinderGeometry(0.032, 0.032, h, 8);
    for (const side of [-0.22, 0.22]) {
      const r = new THREE.Mesh(railGeo, rustIronMat);
      r.position.set(side, (topY + botY) * 0.5, 0.07);
      r.castShadow = true;
      g.add(r);
    }
    const rungGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.44, 6);
    rungGeo.rotateZ(Math.PI * 0.5);
    for (let ry = botY + 0.2; ry <= topY - 0.15; ry += 0.34) {
      const rung = new THREE.Mesh(rungGeo, rustIronMat);
      rung.position.set(0, ry, 0.07);
      g.add(rung);
    }
    root.add(g);
  };
  addLadder(-2.18, 6.2, LAYOUT.PLATFORM_Y + 0.1, -2.15, Math.PI * 0.5);
  addLadder(3.1, -4.48, LAYOUT.QUAY_Y + 0.12, -2.35, 0);

  // Mooring rings embedded along seawall
  const ringGeo = new THREE.TorusGeometry(0.11, 0.026, 8, 16);
  const ringCoords = [
    [-2.17, 0.45, -1.5, Math.PI * 0.5],
    [-2.17, 0.35, 2.2, Math.PI * 0.5],
    [-2.17, 0.35, 8.5, Math.PI * 0.5],
    [0.8, 0.45, -4.47, 0],
    [5.4, 0.45, -4.47, 0],
  ];
  for (const [rx, ry, rz, rot] of ringCoords) {
    const ring = new THREE.Mesh(ringGeo, rustIronMat);
    ring.position.set(rx, ry, rz);
    ring.rotation.y = rot;
    ring.rotation.x = 0.25;
    root.add(ring);
  }

  // 8. Barnacles, Oyster Shells & Swaying Seawall Seaweed (3.1)
  const rng = mulberry32(812);
  const barnacleGeo = new THREE.ConeGeometry(0.065, 0.09, 6);
  const barnacleMat = createAnimeMaterial({ color: 0xd3d8cf, wetness: 0.4, rimStrength: 0.1 });
  const barnaclePositions = [];
  for (let i = 0; i < 160; i++) {
    const onXWall = rng() < 0.55;
    if (onXWall) {
      const z = -4.2 + rng() * 19.6;
      if (z > 9.4 && z < 13.6) continue;
      const y = -1.65 + rng() * 1.45;
      barnaclePositions.push([-2.16, y, z, Math.PI * 0.5]);
    } else {
      const x = -1.8 + rng() * 9.8;
      const y = -1.65 + rng() * 1.45;
      barnaclePositions.push([x, y, -4.46, 0]);
    }
  }
  const barnacleInst = new THREE.InstancedMesh(barnacleGeo, barnacleMat, barnaclePositions.length);
  const dummy = new THREE.Object3D();
  barnaclePositions.forEach(([bx, by, bz, ry], idx) => {
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(Math.PI * 0.5, 0, ry === 0 ? 0 : -Math.PI * 0.5);
    const s = 0.6 + rng() * 0.9;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    barnacleInst.setMatrixAt(idx, dummy.matrix);
  });
  root.add(barnacleInst);

  // Oyster shell clusters along tidal zone
  const oysterGeo = new THREE.DodecahedronGeometry(0.09, 0);
  oysterGeo.scale(1.2, 0.55, 1.45);
  const oysterMat = createAnimeMaterial({ color: 0x627370, wetness: 0.35 });
  const oysterInst = new THREE.InstancedMesh(oysterGeo, oysterMat, 70);
  for (let i = 0; i < 70; i++) {
    const onX = rng() < 0.55;
    const x = onX ? -2.14 : -1.8 + rng() * 9.6;
    const z = onX ? -4.1 + rng() * 13.2 : -4.44;
    const y = -1.45 + rng() * 1.15;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rng() * 1.2, rng() * Math.PI, rng() * 0.6);
    const s = 0.7 + rng() * 0.85;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    oysterInst.setMatrixAt(i, dummy.matrix);
  }
  root.add(oysterInst);

  // Swaying Seaweed Ribbons attached to lower seawall & submerged blocks
  const seaweedMat = createAnimeMaterial({
    color: 0x3b8a6b,
    side: THREE.DoubleSide,
    wetness: 0.25,
    rimStrength: 0.12,
  });
  const seaweedGeo = new THREE.PlaneGeometry(0.16, 0.85, 1, 6);
  seaweedGeo.translate(0, 0.425, 0);
  const seaweedBlades = [];
  for (let i = 0; i < 48; i++) {
    const onX = i < 28;
    const bx = onX ? -2.08 : -1.6 + rng() * 9.4;
    const bz = onX ? -4.1 + rng() * 13.2 : -4.38;
    const by = -2.2 + rng() * 1.05;
    const blade = new THREE.Mesh(seaweedGeo, seaweedMat);
    blade.position.set(bx, by, bz);
    blade.rotation.y = rng() * Math.PI;
    const sc = 0.75 + rng() * 0.7;
    blade.scale.set(sc, sc, sc);
    root.add(blade);
    seaweedBlades.push({ mesh: blade, baseRotZ: (rng() - 0.5) * 0.3, phase: rng() * Math.PI * 2 });
  }

  // 9. Short Breakwater + Red-White Lighthouse + Tetrapods
  const bwWidth = LAYOUT.BREAKWATER_X_END - LAYOUT.BREAKWATER_X_START;
  const bwHeight = LAYOUT.BREAKWATER_Y - (-3.75);
  const bwMain = new THREE.Mesh(
    new THREE.BoxGeometry(bwWidth, bwHeight, LAYOUT.BREAKWATER_HALF_W * 2),
    seawallMat
  );
  bwMain.position.set(
    (LAYOUT.BREAKWATER_X_START + LAYOUT.BREAKWATER_X_END) * 0.5,
    (LAYOUT.BREAKWATER_Y + (-3.75)) * 0.5,
    LAYOUT.BREAKWATER_Z
  );
  bwMain.castShadow = true;
  bwMain.receiveShadow = true;
  root.add(bwMain);

  // Breakwater concrete top deck & outer parapet wall
  const bwDeck = new THREE.Mesh(
    new THREE.BoxGeometry(bwWidth + 0.1, 0.16, LAYOUT.BREAKWATER_HALF_W * 2 + 0.1),
    concreteMat
  );
  bwDeck.position.set(
    (LAYOUT.BREAKWATER_X_START + LAYOUT.BREAKWATER_X_END) * 0.5,
    LAYOUT.BREAKWATER_Y - 0.06,
    LAYOUT.BREAKWATER_Z
  );
  bwDeck.receiveShadow = true;
  root.add(bwDeck);

  const parapet = new THREE.Mesh(
    new THREE.BoxGeometry(bwWidth - 0.5, 0.42, 0.28),
    concreteMat
  );
  parapet.position.set(
    (LAYOUT.BREAKWATER_X_START + LAYOUT.BREAKWATER_X_END) * 0.5 - 0.2,
    LAYOUT.BREAKWATER_Y + 0.21,
    LAYOUT.BREAKWATER_Z - LAYOUT.BREAKWATER_HALF_W + 0.14
  );
  parapet.castShadow = true;
  parapet.receiveShadow = true;
  createSmoothOutline(parapet, 0.015);
  root.add(parapet);

  // Red-and-White Miniature Lighthouse (红白相间灯塔)
  const lhGroup = new THREE.Group();
  lhGroup.position.set(...LAYOUT.LIGHTHOUSE_POS);
  root.add(lhGroup);

  const lhWhiteMat = createAnimeMaterial({ color: 0xf5f8f9, wetness: 0.28, rimStrength: 0.25 });
  const lhRedMat = createAnimeMaterial({ color: 0xd94f43, wetness: 0.28, rimStrength: 0.24 });
  const lhDarkMat = createAnimeMaterial({ color: 0x2c424d, wetness: 0.2 });

  const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.85, 0.5, 16), concreteMat);
  lhBase.position.y = 0.25;
  lhBase.castShadow = true;
  addOutline(lhBase, 0.015);
  lhGroup.add(lhBase);

  const lhBands = [
    { y0: 0.5, h: 1.05, r0: 0.62, r1: 0.55, mat: lhWhiteMat },
    { y0: 1.55, h: 1.05, r0: 0.55, r1: 0.49, mat: lhRedMat },
    { y0: 2.6, h: 1.05, r0: 0.49, r1: 0.44, mat: lhWhiteMat },
  ];
  for (const band of lhBands) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(band.r1, band.r0, band.h, 16), band.mat);
    m.position.y = band.y0 + band.h * 0.5;
    m.castShadow = true;
    m.receiveShadow = true;
    addOutline(m, 0.016);
    lhGroup.add(m);
  }

  // Lighthouse gallery deck & railing
  const lhGallery = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.54, 0.16, 16), lhRedMat);
  lhGallery.position.y = 3.72;
  lhGallery.castShadow = true;
  addOutline(lhGallery, 0.014);
  lhGroup.add(lhGallery);

  const lhRail = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.024, 8, 20), lhWhiteMat);
  lhRail.rotation.x = Math.PI * 0.5;
  lhRail.position.y = 4.02;
  lhGroup.add(lhRail);
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 6), lhWhiteMat);
    post.position.set(Math.cos(ang) * 0.58, 3.88, Math.sin(ang) * 0.58);
    lhGroup.add(post);
  }

  // Lighthouse lantern glass & glowing beacon core
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffebb0 });
  const beaconLens = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.42, 12), beaconMat);
  beaconLens.position.y = 4.06;
  lhGroup.add(beaconLens);

  const lanternGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.36, 0.52, 12),
    new THREE.MeshPhongMaterial({
      color: 0xdff6fa,
      transparent: true,
      opacity: 0.36,
      shininess: 90,
      specular: 0xffffff,
      depthWrite: false,
    })
  );
  lanternGlass.position.y = 4.06;
  lhGroup.add(lanternGlass);

  const lhCap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.46, 16), lhRedMat);
  lhCap.position.y = 4.54;
  addOutline(lhCap, 0.015);
  lhGroup.add(lhCap);

  const lhDoor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, 0.12), lhDarkMat);
  lhDoor.position.set(-0.56, 0.82, 0);
  lhDoor.rotation.y = Math.PI * 0.5;
  lhGroup.add(lhDoor);

  const beaconLight = new THREE.PointLight(0xffdf8d, 0, 9.5, 1.5);
  beaconLight.position.set(0, 4.08, 0);
  lhGroup.add(beaconLight);

  // Subtle volumetric beacon beam cone visible during daytime cloud-dim flash
  const beaconBeamMat = new THREE.MeshBasicMaterial({
    color: 0xffe99d,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beaconBeamGeo = new THREE.ConeGeometry(0.95, 5.2, 16, 1, true);
  beaconBeamGeo.translate(0, -2.6, 0);
  beaconBeamGeo.rotateX(Math.PI * 0.5);
  const beaconBeam = new THREE.Mesh(beaconBeamGeo, beaconBeamMat);
  beaconBeam.position.set(0, 4.08, 0);
  lhGroup.add(beaconBeam);

  // 10. Tetrapods (消波块 テトラポッド) piled around breakwater tip & sea corners
  const tetraGeo = createTetrapodGeometry(0.66);
  const tetraMat = createAnimeMaterial({
    color: 0xd5dfe2,
    wetness: 0.36,
    rimStrength: 0.2,
  });
  const tetraPlacements = [
    [13.6, 0.05, -6.55, 0.3, 0.4, 0.1],
    [14.25, -0.25, -5.65, -0.2, 1.1, 0.4],
    [13.7, -0.1, -4.5, 0.45, -0.6, -0.2],
    [12.85, -0.35, -7.1, 0.1, 0.9, 0.3],
    [12.0, -0.2, -7.05, -0.4, 0.2, -0.3],
    [11.1, -0.32, -6.95, 0.25, 1.5, 0.2],
    [10.2, -0.22, -6.88, -0.15, 0.7, 0.5],
    [13.25, 0.52, -6.2, 0.2, 2.1, -0.2],
    [12.45, 0.42, -6.75, -0.3, 1.4, 0.4],
    [13.85, 0.38, -5.1, 0.15, 0.5, -0.3],
    [12.9, -0.25, -3.95, 0.4, 1.9, 0.1],
    [12.1, -0.35, -4.05, -0.2, 0.3, 0.3],
    [14.65, -0.45, -6.2, 0.3, 2.5, -0.1],
    [14.55, -0.42, -4.75, -0.35, 1.1, 0.25],
  ];
  for (const [tx, ty, tz, rx, ry, rz] of tetraPlacements) {
    const tMesh = new THREE.Mesh(tetraGeo, tetraMat);
    tMesh.position.set(tx, ty, tz);
    tMesh.rotation.set(rx, ry, rz);
    tMesh.castShadow = true;
    tMesh.receiveShadow = true;
    addOutline(tMesh, 0.014, PALETTE.OUTLINE_INK, 0.62);
    root.add(tMesh);
  }

  // 11. Green Hillside, Retaining Wall & Japanese Tiled-Roof Houses (far-left corner)
  const hillGroup = new THREE.Group();
  root.add(hillGroup);

  const grassMat = createAnimeMaterial({
    color: PALETTE.HILL_GRASS,
    wetness: 0.2,
    rimStrength: 0.18,
  });

  // Retaining wall framing the hillside above the waiting room & upper quay
  const retainWallA = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.35, 0.4), concreteMat);
  retainWallA.position.set(-10.2, LAYOUT.QUAY_Y + 0.67, -8.35);
  retainWallA.castShadow = true;
  retainWallA.receiveShadow = true;
  hillGroup.add(retainWallA);

  const retainWallB = new THREE.Mesh(new THREE.BoxGeometry(11.4, 1.35, 0.4), concreteMat);
  retainWallB.position.set(1.2, LAYOUT.QUAY_Y + 0.67, -10.8);
  retainWallB.castShadow = true;
  retainWallB.receiveShadow = true;
  hillGroup.add(retainWallB);

  // Layered grassy hillside terraces rising in the back-left corner
  const hillTerrace1 = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.4, 7.6), grassMat);
  hillTerrace1.position.set(-10.2, LAYOUT.QUAY_Y + 0.7, -12.2);
  hillTerrace1.receiveShadow = true;
  hillGroup.add(hillTerrace1);

  const hillTerrace2 = new THREE.Mesh(new THREE.BoxGeometry(11.2, 1.4, 5.2), grassMat);
  hillTerrace2.position.set(1.2, LAYOUT.QUAY_Y + 0.7, -13.4);
  hillTerrace2.receiveShadow = true;
  hillGroup.add(hillTerrace2);

  // Soft organic green hill mounds
  const moundConfigs = [
    [-13.5, 2.75, -13.6, 4.4, 2.4, 3.6],
    [-9.2, 2.8, -14.1, 4.2, 2.6, 3.4],
    [-4.8, 2.45, -14.2, 3.8, 2.1, 3.2],
    [1.6, 2.35, -14.2, 4.6, 1.9, 3.0],
    [5.4, 2.1, -13.8, 2.6, 1.5, 2.4],
  ];
  for (const [mx, my, mz, sx, sy, sz] of moundConfigs) {
    const mGeo = new THREE.SphereGeometry(1, 16, 12);
    mGeo.scale(sx, sy, sz);
    const mound = new THREE.Mesh(mGeo, grassMat);
    mound.position.set(mx, my, mz);
    mound.castShadow = true;
    mound.receiveShadow = true;
    hillGroup.add(mound);
  }

  // Stone stairway leading up hillside
  for (let s = 0; s < 6; s++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.24, 0.34), concreteMat);
    st.position.set(-5.8, LAYOUT.QUAY_Y + 0.12 + s * 0.24, -8.3 - s * 0.32);
    st.receiveShadow = true;
    hillGroup.add(st);
  }

  // 3 Japanese Tiled-Roof Houses (瓦顶民家) nestled on the hillside
  const wallCreamMat = createAnimeMaterial({ color: 0xf0ece0, wetness: 0.18 });
  const roofDarkMat = createAnimeMaterial({ color: 0xffffff, map: tileTexDark, wetness: 0.42, rimStrength: 0.2 });
  const roofTerraMat = createAnimeMaterial({ color: 0xffffff, map: tileTexTerracotta, wetness: 0.42, rimStrength: 0.2 });
  const houseWoodMat = createAnimeMaterial({ color: 0xffffff, map: woodTex, wetness: 0.2 });
  const winGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe8b0 });

  const buildHillHouse = (x, y, z, w, h, d, rotY, rMat) => {
    const hg = new THREE.Group();
    hg.position.set(x, y, z);
    hg.rotation.y = rotY;

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallCreamMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    createSmoothOutline(body, 0.015);
    hg.add(body);

    // Timber wainscot lower trim
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, h * 0.36, d + 0.04), houseWoodMat);
    trim.position.y = h * 0.18;
    hg.add(trim);

    // Pitched Japanese kawara gable roof
    const roofShape = new THREE.Shape();
    const rw = w * 0.62;
    const rh = h * 0.52;
    roofShape.moveTo(-rw, 0);
    roofShape.lineTo(0, rh);
    roofShape.lineTo(rw, 0);
    roofShape.lineTo(rw * 0.9, -0.1);
    roofShape.lineTo(0, rh - 0.12);
    roofShape.lineTo(-rw * 0.9, -0.1);
    roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
      depth: d * 1.18,
      bevelEnabled: false,
    });
    roofGeo.translate(0, 0, -d * 0.59);
    const roof = new THREE.Mesh(roofGeo, rMat);
    roof.position.y = h - 0.04;
    roof.castShadow = true;
    roof.receiveShadow = true;
    addOutline(roof, 0.014);
    hg.add(roof);

    // Warm sunlit/cozy windows
    const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.44, h * 0.32, 0.08), winGlowMat);
    win.position.set(0, h * 0.56, d * 0.5 + 0.01);
    hg.add(win);

    hillGroup.add(hg);
  };

  buildHillHouse(-13.2, 2.75, -10.8, 2.6, 1.55, 2.1, 0.12, roofDarkMat);
  buildHillHouse(-9.5, 2.85, -11.4, 2.9, 1.75, 2.2, -0.08, roofTerraMat);
  buildHillHouse(-1.4, 2.75, -12.6, 2.5, 1.45, 2.0, 0.18, roofDarkMat);

  // Lush Green Trees on Hillside (wind-animated canopies)
  const trunkMat = createAnimeMaterial({ color: 0x6f5443, wetness: 0.15 });
  const leafMats = [
    createAnimeMaterial({ color: PALETTE.TREE_GREEN_A, wetness: 0.25, rimStrength: 0.22 }),
    createAnimeMaterial({ color: PALETTE.TREE_GREEN_B, wetness: 0.25, rimStrength: 0.22 }),
    createAnimeMaterial({ color: 0x62a874, wetness: 0.25, rimStrength: 0.22 }),
  ];
  const treeCanopies = [];
  const treeCoords = [
    [-15.0, 2.8, -12.8, 1.15],
    [-14.3, 2.8, -9.6, 0.95],
    [-11.4, 3.0, -13.8, 1.25],
    [-7.3, 2.9, -10.4, 1.05],
    [-6.2, 3.0, -13.5, 1.2],
    [-3.7, 2.85, -12.2, 1.0],
    [0.8, 2.8, -13.6, 1.15],
    [3.2, 2.75, -12.8, 1.05],
    [5.2, 2.65, -13.4, 0.95],
    [-11.6, 2.8, -9.4, 0.82],
    [2.1, 2.7, -11.8, 0.85],
  ];

  treeCoords.forEach(([tx, ty, tz, sc], idx) => {
    const tg = new THREE.Group();
    tg.position.set(tx, ty, tz);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * sc, 0.13 * sc, 1.1 * sc, 7),
      trunkMat
    );
    trunk.position.y = 0.55 * sc;
    trunk.castShadow = true;
    tg.add(trunk);

    const crownPivot = new THREE.Group();
    crownPivot.position.y = 0.9 * sc;
    const mat = leafMats[idx % leafMats.length];
    const blobs = [
      [0, 0.35 * sc, 0, 0.68 * sc],
      [-0.36 * sc, 0.15 * sc, 0.22 * sc, 0.48 * sc],
      [0.34 * sc, 0.18 * sc, -0.18 * sc, 0.5 * sc],
      [0.05 * sc, 0.65 * sc, 0.12 * sc, 0.44 * sc],
    ];
    blobs.forEach(([bx, by, bz, br], bIdx) => {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(br, 1), mat);
      puff.position.set(bx, by, bz);
      puff.castShadow = bIdx === 0;
      puff.receiveShadow = true;
      addOutline(puff, 0.014, PALETTE.OUTLINE_INK, 0.52);
      crownPivot.add(puff);
    });
    tg.add(crownPivot);
    hillGroup.add(tg);
    treeCanopies.push({ pivot: crownPivot, x: tx, phase: idx * 0.85 });
  });

  // 12. Distant Horizon Sea & Distant Long Breakwater + Passing Silhouette Ship (2.2 & 10.5)
  const horizonGroup = new THREE.Group();
  root.add(horizonGroup);

  const farSeaMat = new THREE.ShaderMaterial({
    uniforms: {
      uColorInner: { value: new THREE.Color(0x9ad8dc) },
      uColorOuter: { value: new THREE.Color(PALETTE.SKY_HORIZON) },
    },
    vertexShader: `
      varying vec2 vWorldXZ;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldXZ = wp.xz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uColorInner;
      uniform vec3 uColorOuter;
      varying vec2 vWorldXZ;
      void main() {
        float dist = length(vWorldXZ);
        // Keep central square diorama crystal-clean; fade distant sea horizon gently outside radius 26
        float innerMask = smoothstep(23.5, 32.0, dist);
        float outerMask = 1.0 - smoothstep(56.0, 92.0, dist);
        float alpha = innerMask * outerMask * 0.48;
        if (alpha < 0.01) discard;
        vec3 col = mix(uColorInner, uColorOuter, smoothstep(32.0, 82.0, dist));
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  const farSea = new THREE.Mesh(new THREE.RingGeometry(22, 95, 64), farSeaMat);
  farSea.rotation.x = -Math.PI * 0.5;
  farSea.position.y = LAYOUT.WATER_Y - 0.15;
  horizonGroup.add(farSea);

  // Distant Long Breakwater silhouette in pale mist (NE/NW far horizon)
  const farBwMat = new THREE.MeshBasicMaterial({
    color: 0xb7d5de,
    transparent: true,
    opacity: 0.34,
    fog: true,
  });
  const farBw = new THREE.Mesh(new THREE.BoxGeometry(46, 1.05, 1.4), farBwMat);
  farBw.position.set(14, LAYOUT.WATER_Y + 0.32, -48);
  farBw.rotation.y = 0.22;
  horizonGroup.add(farBw);

  const farBeacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.32, 2.1, 8),
    new THREE.MeshBasicMaterial({ color: 0xd0e5ea, transparent: true, opacity: 0.38, fog: true })
  );
  farBeacon.position.set(-8.0, LAYOUT.WATER_Y + 1.35, -43.2);
  horizonGroup.add(farBeacon);

  // Distant passing trawler silhouette outside distant breakwater (10.5)
  const farShip = new THREE.Group();
  const farShipMat = new THREE.MeshBasicMaterial({
    color: 0x769fab,
    transparent: true,
    opacity: 0.56,
  });
  const farHull = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.65, 1.1), farShipMat);
  farHull.position.y = 0.2;
  const farCab = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.75, 0.85), farShipMat);
  farCab.position.set(0.5, 0.85, 0);
  const farMast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.1, 6), farShipMat);
  farMast.position.set(0.4, 1.6, 0);
  farShip.add(farHull, farCab, farMast);
  farShip.position.set(-20, LAYOUT.WATER_Y, -34);
  horizonGroup.add(farShip);

  function update(t, env) {
    // Animate swaying underwater seaweed
    for (const blade of seaweedBlades) {
      blade.mesh.rotation.z =
        blade.baseRotZ + Math.sin(t * 1.4 + blade.phase) * 0.24;
      blade.mesh.rotation.x = Math.cos(t * 1.1 + blade.phase) * 0.14;
    }

    // Animate hillside tree canopies with base breeze + passing gust front (10.2)
    for (const tree of treeCanopies) {
      const gustHit =
        env.gustStrength *
        Math.exp(-Math.pow((tree.x - env.gustFrontX) / 5.5, 2));
      const amp = 0.025 + gustHit * 0.11;
      tree.pivot.rotation.z =
        Math.sin(t * 1.8 + tree.phase) * amp + gustHit * 0.12;
      tree.pivot.rotation.x = Math.cos(t * 1.4 + tree.phase) * amp * 0.6;
    }

    // Lighthouse daytime occasional blink when thin cloud dims sky (10.3)
    const pulse = env.beaconPulse;
    beaconLight.intensity = pulse * 3.8;
    beaconMat.color.setHex(pulse > 0.05 ? 0xfff3b8 : 0xdde8eb);
    beaconBeamMat.opacity = pulse * 0.32;
    beaconBeam.rotation.y = t * 1.4;

    // Distant passing ship cruising smoothly outside breakwater
    const shipProg = ((t % 60.0) / 60.0);
    farShip.position.x = lerp(-24, 34, shipProg);
    farShip.position.z = -35.5 + Math.sin(shipProg * Math.PI * 2) * 1.5;
    farShip.position.y = LAYOUT.WATER_Y + Math.sin(t * 1.2) * 0.04;
    farShip.rotation.z = Math.sin(t * 1.35) * 0.03;
  }

  return { group: root, update };
}
