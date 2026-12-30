import * as THREE from '../vendor/three.module.min.js';
import { createCelMaterial, addInkEdges, addSilhouetteOutline } from '../materials/toonShader.js';
import { seededRng, createMossyRock, createMapleLeafGeometry } from '../utils/geomHelpers.js';

export const POND_CENTER = new THREE.Vector2(-0.2, 9.4);
export const POND_OUTER_R = 4.0;
export const POND_WATER_R = 3.62;

// Stream centerline helper shared with dynamics & bridges
export function getStreamPoint(t) {
  // t in [0, 1]: from high-wall waterfall basin (2.8, -3.85) down into rear of pond (0.75, 5.62)
  const z = -3.85 + t * 9.47;
  const x = 2.8 - t * 2.05 + Math.sin(t * Math.PI * 1.65) * 0.42;
  return new THREE.Vector2(x, z);
}

export function getDistanceToStream(x, z) {
  if (z < -4.2 || z > 6.0) return 99.0;
  const t = THREE.MathUtils.clamp((z + 3.85) / 9.47, 0.0, 1.0);
  const pt = getStreamPoint(t);
  return Math.hypot(x - pt.x, z - pt.y);
}

export function buildBaseAndTerrain(textures, sharedMats) {
  const rng = seededRng(7501);
  const group = new THREE.Group();
  group.name = 'BaseAndTerrain';

  const soilMat = createCelMaterial({
    map: textures.soilStrata,
    color: 0xd8c3b0,
    rimStrength: 0.12
  });
  const bottomFrameMat = createCelMaterial({
    color: 0x362b29,
    rimStrength: 0.08
  });
  const stoneWallMat = createCelMaterial({
    map: textures.stoneWall,
    color: 0xbac0c8,
    rimStrength: 0.22
  });
  const mossMat = sharedMats.moss;
  const stoneMat = sharedMats.stone;
  const gravelMat = createCelMaterial({ color: 0xc9c5bc, rimStrength: 0.1 });

  // 1. Diorama Bottom Plate (24 x 24 at Y = -2.6)
  const bottomPlate = new THREE.Mesh(new THREE.BoxGeometry(24.06, 0.16, 24.06), bottomFrameMat);
  bottomPlate.position.set(0, -2.62, 0);
  addInkEdges(bottomPlate, { opacity: 0.45 });
  group.add(bottomPlate);

  // 2. Four Diorama Cross-Section Walls (with Front Pond Cutout Notch at Z = +12.0!)
  // Pond slice chord at Z = 12.0 (dz = 2.6 from Z = 9.4): half-chord for R = 3.98 is sqrt(3.98^2 - 2.6^2) = 3.013
  const notchLeft = POND_CENTER.x - 3.02;  // -3.22
  const notchRight = POND_CENTER.x + 3.02; // +2.82
  const notchBottom = -1.16;

  // Front cross-section shape (XY plane placed at Z = +12.0)
  const frontShape = new THREE.Shape();
  frontShape.moveTo(-12.0, -2.55);
  frontShape.lineTo(12.0, -2.55);
  frontShape.lineTo(12.0, 0.02);
  frontShape.lineTo(notchRight, 0.02);
  frontShape.lineTo(notchRight - 0.18, notchBottom);
  frontShape.lineTo(notchLeft + 0.18, notchBottom);
  frontShape.lineTo(notchLeft, 0.02);
  frontShape.lineTo(-12.0, 0.02);
  frontShape.closePath();

  const frontGeom = new THREE.ShapeGeometry(frontShape, 8);
  // Normalize UVs to [0..1] across 24w x 2.6h so soilStrata maps cleanly
  const fPos = frontGeom.attributes.position;
  const fUv = frontGeom.attributes.uv;
  for (let i = 0; i < fPos.count; i++) {
    fUv.setXY(i, (fPos.getX(i) + 12.0) / 24.0, (fPos.getY(i) + 2.55) / 2.6);
  }
  const frontWall = new THREE.Mesh(frontGeom, soilMat);
  frontWall.position.z = 12.0;
  frontWall.receiveShadow = true;
  group.add(frontWall);

  // Left cut wall (X = -12.0, Z in [-12, +12], Y in [-2.55, 0.02])
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(24.0, 2.57), soilMat);
  leftWall.rotation.y = -Math.PI / 2;
  leftWall.position.set(-12.0, -1.265, 0);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  // Right cut wall (X = +12.0): soil below Y = 0, plus Ishigaki stone foundation rising to Y = 2.65 in Rear-Right!
  const rightSoil = new THREE.Mesh(new THREE.PlaneGeometry(24.0, 2.57), soilMat);
  rightSoil.rotation.y = Math.PI / 2;
  rightSoil.position.set(12.0, -1.265, 0);
  rightSoil.receiveShadow = true;
  group.add(rightSoil);

  // Rear cut wall (Z = -12.0): soil below Y = 0 across full 24w
  const rearSoil = new THREE.Mesh(new THREE.PlaneGeometry(24.0, 2.57), soilMat);
  rearSoil.rotation.y = Math.PI;
  rearSoil.position.set(0, -1.265, -12.0);
  rearSoil.receiveShadow = true;
  group.add(rearSoil);

  // 3. Embedded Bedrock Stones, Pottery Shards & Square-Hole Ancient Coins on Cut Walls (3.1)
  const terracottaShardMat = createCelMaterial({ color: 0xb96845, rimStrength: 0.2 });
  const bronzeCoinMat = createCelMaterial({ color: 0x7c8e69, specularStrength: 0.45 });

  // Protruding bedrock boulders along front & left lower cross-section
  for (let i = 0; i < 18; i++) {
    const onFront = i < 11;
    const bx = onFront ? -11.2 + i * 2.15 : -12.0;
    const bz = onFront ? 12.0 : -10.5 + (i - 11) * 3.1;
    const by = -2.32 + (rng() - 0.3) * 0.45;
    if (onFront && bx > notchLeft - 0.3 && bx < notchRight + 0.3 && by > -1.35) continue;
    const rock = createMossyRock({
      rx: 0.22 + rng() * 0.24,
      ry: 0.14 + rng() * 0.16,
      rz: 0.12 + rng() * 0.1,
      seed: 300 + i,
      rockMat: stoneMat,
      mossMat: null,
      outline: false
    });
    rock.position.set(bx, by, bz);
    group.add(rock);
  }

  // Buried pottery shards (旧陶片) & ancient square-hole coins (古钱)
  const relicCoords = [
    { x: -7.8, y: -0.72, z: 12.02, type: 'shard', rot: 0.4 },
    { x: -5.1, y: -1.18, z: 12.02, type: 'coin', rot: -0.25 },
    { x: 4.6, y: -0.84, z: 12.02, type: 'shard', rot: -0.5 },
    { x: 8.4, y: -0.62, z: 12.02, type: 'coin', rot: 0.3 },
    { x: -12.02, y: -0.78, z: 3.4, type: 'shard', rot: 0.6, side: 'left' }
  ];
  for (const rc of relicCoords) {
    if (rc.type === 'shard') {
      const shard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.22, 0.14, 8, 1, true, 0, Math.PI * 0.85),
        terracottaShardMat
      );
      shard.position.set(rc.x, rc.y, rc.z);
      shard.rotation.set(rc.rot, rc.side === 'left' ? -Math.PI / 2 : 0, rc.rot * 0.7);
      addSilhouetteOutline(shard, { thickness: 0.009 });
      group.add(shard);
    } else {
      const coinGroup = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.11, 16), bronzeCoinMat);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.014, 6, 16), bronzeCoinMat);
      coinGroup.add(ring, rim);
      coinGroup.position.set(rc.x, rc.y, rc.z);
      coinGroup.rotation.z = rc.rot;
      group.add(coinGroup);
    }
  }

  // 4. Undulating Courtyard Moss Ground Mesh (24 x 24 subdivided, depressed for Stream & Pond)
  const groundGeom = new THREE.PlaneGeometry(24.0, 24.0, 96, 96);
  groundGeom.rotateX(-Math.PI / 2);
  const gPos = groundGeom.attributes.position;
  const gColors = new Float32Array(gPos.count * 3);

  const cMossBright = new THREE.Color(0x7ca653);
  const cMossDeep = new THREE.Color(0x557e3c);
  const cStreamBed = new THREE.Color(0x5b5852);
  const cGravel = new THREE.Color(0xbdb9ae);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < gPos.count; i++) {
    const x = gPos.getX(i);
    const z = gPos.getZ(i);

    // Gentle rolling moss hills
    let y =
      0.04 +
      Math.sin(x * 0.48) * Math.cos(z * 0.45) * 0.075 +
      Math.sin(x * 1.15 + z * 0.9) * 0.028;

    // Flatten around studio gravel apron (X in [-12, -3.9], Z in [-10.0, -0.9])
    const inStudioApron = x < -3.85 && z < -0.85 && z > -10.2;
    if (inStudioApron) {
      y = 0.015;
    }

    // Flatten along flat Sando (X in [6.3, 9.3], Z in [2.8, 12.0])
    const inSando = x > 6.2 && x < 9.4 && z > 2.6;
    if (inSando) {
      y = 0.015;
    }

    // Flatten around garden gate path & karesansui
    if (x > -9.6 && x < -3.7 && z > 5.8 && z < 11.9) {
      y = 0.02;
    }

    // Carve stream channel
    const dStream = getDistanceToStream(x, z);
    if (dStream < 0.72) {
      const carve = Math.cos((dStream / 0.72) * Math.PI * 0.5);
      y = THREE.MathUtils.lerp(y, -0.18, carve);
    }

    // Excavate pond bowl cleanly below tart floor so courtyard mesh never clips through pond!
    const dPond = Math.hypot(x - POND_CENTER.x, z - POND_CENTER.y);
    if (dPond < POND_OUTER_R + 0.15) {
      const tP = THREE.MathUtils.clamp((POND_OUTER_R + 0.15 - dPond) / 0.55, 0.0, 1.0);
      y = THREE.MathUtils.lerp(y, -1.28, tP * tP);
    }

    // Clamp outer border neatly to Y = 0.01 at diorama rim so soil cut meets cleanly
    const rimDist = Math.min(12.0 - Math.abs(x), 12.0 - Math.abs(z));
    if (rimDist < 0.4 && dPond >= POND_OUTER_R - 0.05) {
      y *= rimDist / 0.4;
    }

    gPos.setY(i, y);

    // Vertex color variation for rich lush anime moss vs gravel/stream bed
    if (dStream < 0.46) {
      tmpCol.copy(cStreamBed);
    } else if (inStudioApron || inSando) {
      tmpCol.copy(cGravel);
    } else {
      const mossMix = THREE.MathUtils.clamp(0.45 + Math.sin(x * 0.7 - z * 0.6) * 0.35 + y * 2.2, 0, 1);
      tmpCol.copy(cMossDeep).lerp(cMossBright, mossMix);
    }
    gColors[i * 3] = tmpCol.r;
    gColors[i * 3 + 1] = tmpCol.g;
    gColors[i * 3 + 2] = tmpCol.b;
  }
  groundGeom.setAttribute('color', new THREE.BufferAttribute(gColors, 3));
  groundGeom.computeVertexNormals();

  const groundMesh = new THREE.Mesh(
    groundGeom,
    createCelMaterial({
      color: 0xffffff,
      vertexColors: true,
      rimStrength: 0.18
    })
  );
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // Tiny courtyard mushrooms on moss hills (8.5 苔上长着几朵小蘑菇)
  const shroomCapMat = createCelMaterial({ color: 0xd87448, rimStrength: 0.3 });
  const shroomStemMat = createCelMaterial({ color: 0xf4ead5 });
  const shroomSpots = [
    [-3.1, 3.6],
    [-2.8, 3.8],
    [3.8, 1.8],
    [4.1, 2.0],
    [-7.1, 3.2],
    [5.2, 8.6]
  ];
  for (const [sx, sz] of shroomSpots) {
    const sg = new THREE.Group();
    const s = 0.7 + rng() * 0.6;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * s, 0.024 * s, 0.08 * s, 6), shroomStemMat);
    stem.position.y = 0.04 * s;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.055 * s, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), shroomCapMat);
    cap.position.y = 0.075 * s;
    sg.add(stem, cap);
    sg.position.set(sx, 0.07, sz);
    group.add(sg);
  }

  // 5. Tier 3: Battered Ishigaki Stone Retaining Wall & High Shrine Terrace (2.3, 3.1)
  // Covers X in [-3.4, +12.0], Z in [-12.0, -4.2], Y = 2.65
  // Split into Left Terrace Block [-3.4 .. +6.35] and Right Terrace Block [+9.25 .. +12.0] + Rear Block behind stairs
  const terraceH = 2.65;
  const makeBatteredBlock = (x0, x1, z0, z1, yBottom = -0.35, yTop = terraceH) => {
    const w = x1 - x0;
    const d = z1 - z0;
    const h = yTop - yBottom;
    const geom = new THREE.BoxGeometry(w, h, d, 4, 3, 4);
    const pos = geom.attributes.position;
    // Slight inward castle-wall batter at top front & left faces
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i);
      const tTop = THREE.MathUtils.clamp((py + h * 0.5) / h, 0, 1);
      const px = pos.getX(i);
      const pz = pos.getZ(i);
      if (pz > d * 0.45 && z1 > -4.5) {
        pos.setZ(i, pz - tTop * 0.34);
      }
      if (px < -w * 0.45 && x0 < -3.0) {
        pos.setX(i, px + tTop * 0.30);
      }
    }
    geom.computeVertexNormals();
    const mesh = new THREE.Mesh(geom, stoneWallMat);
    mesh.position.set((x0 + x1) * 0.5, (yBottom + yTop) * 0.5, (z0 + z1) * 0.5);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    addInkEdges(mesh, { threshold: 38, opacity: 0.3 });
    return mesh;
  };

  group.add(makeBatteredBlock(-3.4, 6.45, -12.0, -4.15));
  group.add(makeBatteredBlock(9.15, 12.0, -12.0, -4.15));
  group.add(makeBatteredBlock(6.40, 9.20, -12.0, -4.45));

  // Visible deep stone foundation blocks in Right Cut Wall below Y = 0 (3.1 神社下方是层层砌筑的石垣)
  const deepRightStone = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 1.55), stoneWallMat);
  deepRightStone.rotation.y = Math.PI / 2;
  deepRightStone.position.set(12.01, -0.78, -8.1);
  group.add(deepRightStone);

  // High Terrace Moss & Stone Paving Top Surface (Y = 2.66)
  const highTopMoss = new THREE.Mesh(new THREE.BoxGeometry(15.1, 0.06, 7.6), mossMat);
  highTopMoss.position.set(4.35, terraceH + 0.01, -8.15);
  highTopMoss.receiveShadow = true;
  group.add(highTopMoss);

  // Dressed Shrine Plaza Flagstones on High Terrace along X = 7.8
  for (let row = 0; row < 8; row++) {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(2.35 + (row % 2) * 0.15, 0.07, 0.56),
      stoneMat
    );
    slab.position.set(7.8, terraceH + 0.035, -4.65 - row * 0.62);
    slab.receiveShadow = true;
    addInkEdges(slab, { opacity: 0.28 });
    group.add(slab);
  }

  // Individual sculptural corner & crevice stones, moss pads & ferns on the Ishigaki wall (3.1 石缝里长着苔和蕨)
  const fernMat = createCelMaterial({
    color: 0x52883b,
    translucency: 0.45,
    side: THREE.DoubleSide,
    windSway: 0.6
  });
  for (let i = 0; i < 24; i++) {
    const alongFront = i < 16;
    const fx = alongFront ? -3.1 + i * 0.92 : -3.32;
    const fz = alongFront ? -4.18 : -4.6 - (i - 16) * 0.88;
    if (alongFront && fx > 6.2 && fx < 9.4) continue;
    const fy = 0.35 + rng() * 1.95;

    // Crevice moss cushion
    const mossPuff = new THREE.Mesh(new THREE.SphereGeometry(0.18 + rng() * 0.12, 7, 5), mossMat);
    mossPuff.scale.set(1.4, 0.45, 0.6);
    mossPuff.position.set(fx, fy, fz + (alongFront ? 0.06 : 0));
    group.add(mossPuff);

    // Fern frond cluster every second spot
    if (i % 2 === 0) {
      const fernGroup = new THREE.Group();
      for (let f = 0; f < 5; f++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 4), fernMat);
        frond.scale.z = 0.2;
        frond.position.y = 0.15;
        const piv = new THREE.Group();
        piv.rotation.set(0.55 + rng() * 0.4, (f - 2) * 0.42, 0);
        piv.add(frond);
        fernGroup.add(piv);
      }
      fernGroup.position.set(fx, fy + 0.02, fz + (alongFront ? 0.08 : -0.08));
      if (!alongFront) fernGroup.rotation.y = -Math.PI / 2;
      group.add(fernGroup);
    }
  }

  // 6. Sacred Ginkgo Roots Gripping Stone Wall & Snaking into Soil Cross-Section (3.1 & 9.5)
  const rootMat = createCelMaterial({ color: 0x5c422f, rimStrength: 0.22 });
  const rootPaths = [
    // Over front stone wall crest
    [
      [-2.2, 2.75, -5.0],
      [-2.0, 2.68, -4.15],
      [-1.75, 1.85, -4.02],
      [-1.55, 0.85, -3.95],
      [-1.35, 0.0, -3.72]
    ],
    [
      [-2.4, 2.72, -5.1],
      [-2.85, 2.64, -4.2],
      [-3.05, 1.55, -4.04],
      [-2.9, 0.55, -3.95],
      [-2.75, -0.1, -3.75]
    ],
    // Over left retaining wall corner
    [
      [-2.35, 2.75, -5.3],
      [-3.32, 2.55, -5.1],
      [-3.45, 1.4, -4.95],
      [-3.52, 0.2, -4.75]
    ],
    // Emerging from stone crevice mid-wall
    [
      [-0.75, 1.55, -4.18],
      [-0.55, 1.12, -3.98],
      [-0.68, 0.45, -3.94],
      [-0.52, -0.05, -3.75]
    ],
    // Deep underground roots visible on front & rear diorama soil cross-sections!
    [
      [-3.9, -0.18, 12.01],
      [-4.45, -0.68, 12.02],
      [-5.15, -1.15, 12.01],
      [-5.85, -1.62, 12.01]
    ],
    [
      [3.35, -0.22, 12.01],
      [3.85, -0.78, 12.02],
      [4.55, -1.35, 12.01]
    ],
    [
      [-2.2, -0.15, -12.01],
      [-2.65, -0.85, -12.02],
      [-3.25, -1.55, -12.01]
    ]
  ];
  for (const pts of rootPaths) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const rGeom = new THREE.TubeGeometry(curve, 20, 0.11, 7, false);
    const rPos = rGeom.attributes.position;
    for (let i = 0; i < rPos.count; i++) {
      const ringIdx = Math.floor(i / 8) / 20;
      const taper = 1.0 - ringIdx * 0.65;
      const center = curve.getPoint(THREE.MathUtils.clamp(ringIdx, 0, 1));
      rPos.setXYZ(
        i,
        center.x + (rPos.getX(i) - center.x) * taper,
        center.y + (rPos.getY(i) - center.y) * taper,
        center.z + (rPos.getZ(i) - center.z) * taper
      );
    }
    rGeom.computeVertexNormals();
    const rMesh = new THREE.Mesh(rGeom, rootMat);
    rMesh.castShadow = true;
    addSilhouetteOutline(rMesh, { thickness: 0.011 });
    group.add(rMesh);
  }

  // 7. Studio Foundation Stones (础石) & Crawlspace Props (3.1 陶罐、木箱和旧花盆)
  const darkWoodMat = sharedMats.darkWood;
  const pierXs = [-11.6, -9.6, -7.6, -5.6, -4.4];
  const pierZs = [-9.1, -7.0, -4.9, -2.8, -1.5];
  for (const px of pierXs) {
    for (const pz of pierZs) {
      if (px > -5.0 && pz < -9.0) continue;
      const pierRock = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.23, 0.28, 7), stoneMat);
      pierRock.position.set(px, 0.14, pz);
      pierRock.castShadow = true;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.58, 0.15), darkWoodMat);
      post.position.set(px, 0.55, pz);
      post.castShadow = true;
      group.add(pierRock, post);
    }
  }

  // Under-floor crawlspace objects clearly visible along left cutaway & front engawa
  const ceramicJarMat = createCelMaterial({ color: 0x6f4d38, specularStrength: 0.45, shininess: 42 });
  const crateMat = createCelMaterial({ color: 0x9b7650 });
  const potMat = createCelMaterial({ color: 0xb56542 });

  const jarPositions = [
    [-11.2, -5.8, 0.22],
    [-10.7, -6.2, 0.17],
    [-8.8, -2.1, 0.20],
    [-6.4, -2.0, 0.18]
  ];
  for (const [jx, jz, jr] of jarPositions) {
    const jar = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(jr * 0.75, 0.02),
      new THREE.Vector2(jr, jr * 1.1),
      new THREE.Vector2(jr * 0.62, jr * 1.85),
      new THREE.Vector2(jr * 0.76, jr * 2.05)
    ], 12), ceramicJarMat);
    jar.position.set(jx, 0.02, jz);
    jar.castShadow = true;
    addSilhouetteOutline(jar, { thickness: 0.01 });
    group.add(jar);
  }

  const crates = [
    [-11.1, -3.8, 0.55, 0.36, 0.44, 0.18],
    [-10.5, -8.0, 0.48, 0.32, 0.40, -0.25],
    [-5.1, -3.9, 0.45, 0.30, 0.38, 0.1]
  ];
  for (const [cx, cz, cw, ch, cd, rot] of crates) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), crateMat);
    crate.position.set(cx, 0.02 + ch * 0.5, cz);
    crate.rotation.y = rot;
    addInkEdges(crate, { opacity: 0.36 });
    group.add(crate);
  }

  // Stacked old flowerpots under floor
  for (let p = 0; p < 4; p++) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.09, 0.18, 10), potMat);
    pot.position.set(-9.9 + (p > 2 ? 0.28 : 0), 0.11 + (p % 3) * 0.11, -2.2);
    if (p === 3) pot.rotation.z = 1.35;
    group.add(pot);
  }

  // Gravel curb around studio apron
  const curb1 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.10, 0.12), stoneMat);
  curb1.position.set(-7.9, 0.05, -0.82);
  const curb2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 9.4), stoneMat);
  curb2.position.set(-3.82, 0.05, -5.5);
  group.add(curb1, curb2);

  // 8. Karesansui Dry Landscape Garden (8.5 枯山水: 白砂同心波纹、苔石、红叶、竹耙)
  const kareGroup = new THREE.Group();
  kareGroup.position.set(-5.35, 0.03, 8.45);

  const sandPlane = new THREE.Mesh(
    new THREE.BoxGeometry(2.7, 0.06, 3.6),
    createCelMaterial({ map: textures.karesansui, color: 0xf4f0e8, rimStrength: 0.08 })
  );
  sandPlane.position.y = 0.03;
  sandPlane.receiveShadow = true;
  kareGroup.add(sandPlane);

  // Stone border around karesansui
  const borderSpecs = [
    [0, -1.83, 2.82, 0.12],
    [0, 1.83, 2.82, 0.12],
    [-1.38, 0, 0.12, 3.6],
    [1.38, 0, 0.12, 3.6]
  ];
  for (const [bx, bz, bw, bd] of borderSpecs) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.11, bd), stoneMat);
    b.position.set(bx, 0.055, bz);
    addInkEdges(b, { opacity: 0.3 });
    kareGroup.add(b);
  }

  // 4 Zen Stones with mossy collars
  const zenRocks = [
    [-0.36, -0.32, 0.36, 0.48, 0.30],
    [-0.12, -0.52, 0.22, 0.24, 0.20],
    [0.42, 0.56, 0.32, 0.36, 0.26],
    [0.62, 0.38, 0.18, 0.19, 0.17]
  ];
  zenRocks.forEach(([rx, rz, sx, sy, sz], idx) => {
    const mossBase = new THREE.Mesh(new THREE.CylinderGeometry(sx * 1.15, sx * 1.3, 0.06, 10), mossMat);
    mossBase.position.set(rx, 0.065, rz);
    kareGroup.add(mossBase);
    const zr = createMossyRock({
      rx: sx,
      ry: sy,
      rz: sz,
      seed: 850 + idx,
      rockMat: stoneMat,
      mossMat
    });
    zr.position.set(rx, 0.08 + sy * 0.45, rz);
    kareGroup.add(zr);
  });

  // Fallen crimson maple leaves resting on the white raked sand
  const sandLeafGeom = createMapleLeafGeometry(0.42);
  const sandLeafMat = createCelMaterial({ color: 0xd84327, side: THREE.DoubleSide });
  [
    [-0.75, 0.45, 0.5],
    [0.15, -0.95, 1.9],
    [-0.45, 1.18, 2.7],
    [0.78, -0.25, 1.1]
  ].forEach(([lx, lz, lr]) => {
    const lf = new THREE.Mesh(sandLeafGeom, sandLeafMat);
    lf.rotation.set(-Math.PI / 2, 0, lr);
    lf.position.set(lx, 0.072, lz);
    kareGroup.add(lf);
  });

  // Bamboo Rake leaning at edge of Karesansui (8.5 旁边靠着一把竹耙)
  const bambooYellowMat = createCelMaterial({ color: 0xc5a862, rimStrength: 0.2 });
  const rake = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.35, 6), bambooYellowMat);
  handle.position.y = 0.68;
  const headBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.035, 0.035), bambooYellowMat);
  headBar.position.y = 0.06;
  rake.add(handle, headBar);
  for (let t = -3; t <= 3; t++) {
    const tine = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.09, 0.014), bambooYellowMat);
    tine.position.set(t * 0.056, 0.015, 0.02);
    rake.add(tine);
  }
  rake.position.set(1.28, 0.06, -1.25);
  rake.rotation.set(0.18, -0.35, -0.24);
  kareGroup.add(rake);
  group.add(kareGroup);

  // 9. Paths: Flat Sandō Flagstones + Garden Gate Stone Slab Walk + Connecting Stepping Stones (2.4)
  // Flat Sandō (X = 7.8, Z from +3.4 to +11.7)
  const gravelBed = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.035, 8.6), gravelMat);
  gravelBed.position.set(7.8, 0.02, 7.55);
  gravelBed.receiveShadow = true;
  group.add(gravelBed);

  for (let i = 0; i < 12; i++) {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(1.55 + (i % 2) * 0.08, 0.055, 0.56),
      stoneMat
    );
    slab.position.set(7.8 + ((i % 3) - 1) * 0.03, 0.045, 11.45 - i * 0.70);
    slab.receiveShadow = true;
    addInkEdges(slab, { opacity: 0.26 });
    group.add(slab);
  }

  // Garden Gate oblong flagstones (X = -8.35, Z from +11.4 inward to +5.8)
  for (let i = 0; i < 8; i++) {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(0.76 + (i % 2) * 0.12, 0.055, 0.54),
      stoneMat
    );
    slab.position.set(-8.35 + Math.sin(i * 0.7) * 0.08, 0.05, 11.35 - i * 0.72);
    slab.receiveShadow = true;
    addInkEdges(slab, { opacity: 0.28 });
    group.add(slab);
  }

  // Organic Stepping Stones (飞石):
  // Branch A: from (-8.2, 5.5) -> Studio Engawa front steps (-7.8, -0.5)
  // Branch B: from (-7.7, 3.6) -> behind Dessert Pond -> Arched Bridge (1.6, 3.2) -> Sando (7.1, 5.6)
  // Branch C: connecting shore to Lime-Slice Stepping Stones across the Dessert Pond!
  const steppingCoords = [
    // Branch A to Engawa
    [-8.25, 5.5],
    [-8.05, 4.7],
    [-8.15, 3.9],
    [-7.92, 3.1],
    [-8.02, 2.3],
    [-7.85, 1.5],
    [-7.90, 0.7],
    [-7.80, -0.05],
    // Branch B across Courtyard & Arched Bridge to Sando
    [-7.25, 3.65],
    [-6.45, 3.95],
    [-5.60, 4.15],
    [-4.75, 4.30],
    [-3.85, 4.45],
    [-2.95, 4.45],
    [-2.05, 4.25],
    [-1.15, 3.95],
    [-0.30, 3.62],
    [0.45, 3.38],
    // (Arched bridge spans X = 0.85 .. 2.35 at Z = 3.2)
    [2.75, 3.42],
    [3.55, 3.85],
    [4.30, 4.35],
    [5.05, 4.88],
    [5.85, 5.30],
    [6.65, 5.55],
    // Branch C linking shore to Pond's Lime Stepping Stones
    [-3.35, 6.25],
    [-2.95, 6.80],
    [2.65, 6.55],
    [3.15, 5.95]
  ];

  steppingCoords.forEach(([sx, sz], idx) => {
    const r = 0.22 + (idx % 3) * 0.04;
    const st = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, 0.07, 8), stoneMat);
    st.scale.set(1.18, 1.0, 0.88);
    st.rotation.y = (idx * 0.9) % Math.PI;
    st.position.set(sx, 0.08, sz);
    st.receiveShadow = true;
    addSilhouetteOutline(st, { thickness: 0.01 });
    group.add(st);
  });

  // Stream Bed Pebbles (8.4 溪底是卵石)
  for (let i = 0; i < 68; i++) {
    const t = i / 68;
    const sp = getStreamPoint(t);
    const side = ((i % 5) - 2) * 0.16 + (rng() - 0.5) * 0.14;
    const peb = new THREE.Mesh(
      new THREE.SphereGeometry(0.065 + rng() * 0.06, 7, 5),
      i % 3 === 0 ? gravelMat : stoneMat
    );
    peb.scale.y = 0.5;
    peb.position.set(sp.x + side, -0.13 + Math.abs(side) * 0.12, sp.y + (rng() - 0.5) * 0.15);
    group.add(peb);
  }

  return group;
}
