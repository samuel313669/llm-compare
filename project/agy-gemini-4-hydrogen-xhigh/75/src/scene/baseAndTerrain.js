import * as THREE from 'three';
import {
  createToonMaterial,
  getIshigakiTexture,
  getSoilStrataTexture,
  getKaresansuiTexture,
  getWoodTexture,
  mergeStaticMeshes,
  mulberry32,
} from './materials.js';

export const POND_CENTER = new THREE.Vector2(-0.3, 9.4);
export const POND_WATER_RADIUS = 3.55;
export const POND_CRUST_RADIUS = 4.05;
export const FRONT_CUT_Z = 12.0;

export function buildBaseAndTerrain(scene) {
  const group = new THREE.Group();
  group.name = 'BaseAndTerrain';
  const rng = mulberry32(1101);

  const dz = FRONT_CUT_Z - POND_CENTER.y; // 2.6
  const halfOuter = Math.sqrt(Math.max(0, POND_CRUST_RADIUS * POND_CRUST_RADIUS - dz * dz));
  const halfWater = Math.sqrt(Math.max(0, POND_WATER_RADIUS * POND_WATER_RADIUS - dz * dz));

  const mossMat = createToonMaterial({ color: 0x729848, rimStrength: 0.28, isCausticReceiver: true });
  const mossLightMat = createToonMaterial({ color: 0x85ac54, rimStrength: 0.30, isCausticReceiver: true });
  const soilMat = createToonMaterial({ map: getSoilStrataTexture(), color: 0xffffff, rimStrength: 0.14 });
  const darkEarthMat = createToonMaterial({ color: 0x3b2c26, rimStrength: 0.08 });
  const gravelMat = createToonMaterial({ color: 0xd3cbb8, rimStrength: 0.20 });
  const stoneMat = createToonMaterial({ color: 0x8d898c, rimStrength: 0.25 });
  const darkStoneMat = createToonMaterial({ color: 0x625f66, rimStrength: 0.25 });
  const ishigakiMat = createToonMaterial({ map: getIshigakiTexture(), color: 0xffffff, rimStrength: 0.24 });
  const rootMat = createToonMaterial({ color: 0x6e4f37, rimStrength: 0.25 });

  // 1. Courtyard Top Surface (Y = 0) with exact pond cutout at front edge
  const topShape = new THREE.Shape();
  // Shape in XY where shape.y maps to -worldZ (after rotateX(-PI/2))
  // Wait: if we rotateX(-PI/2), (sx, sy, 0) -> (sx, 0, -sy)!
  // Easier: map shape.y = -worldZ so worldZ = -sy!
  // Let's trace clockwise in (X, -Z):
  // Back-left (-12, +12) -> Back-right (+12, +12) -> Front-right (+12, -12)
  topShape.moveTo(-12, 12);
  topShape.lineTo(12, 12);
  topShape.lineTo(12, -12);
  topShape.lineTo(POND_CENTER.x + halfOuter, -12);
  // Arc around back of pond (worldZ < 12, so sy > -12)
  const startAngle = Math.atan2(-(FRONT_CUT_Z - POND_CENTER.y), halfOuter); // negative
  const endAngle = Math.atan2(-(FRONT_CUT_Z - POND_CENTER.y), -halfOuter); // -PI - startAngle
  // In shape coords, pond center is (POND_CENTER.x, -POND_CENTER.y)
  // From startAngle (right side) go counterclockwise up to +PI - startAngle (left side):
  const a0 = Math.atan2(-dz, halfOuter); // around -0.7
  const a1 = Math.PI - a0; // around +3.84 -> goes through +PI/2 (back of pond!)
  topShape.absarc(POND_CENTER.x, -POND_CENTER.y, POND_CRUST_RADIUS - 0.04, a0, a1, false);
  topShape.lineTo(-12, -12);
  topShape.closePath();

  const topGeo = new THREE.ShapeGeometry(topShape, 48);
  topGeo.rotateX(-Math.PI / 2);
  const topSurface = new THREE.Mesh(topGeo, mossMat);
  topSurface.position.y = 0;
  topSurface.receiveShadow = true;
  group.add(topSurface);

  // Bottom slab cap at Y = -3.4
  const bottomSlab = new THREE.Mesh(new THREE.BoxGeometry(24, 0.16, 24), darkEarthMat);
  bottomSlab.position.set(0, -3.48, 0);
  bottomSlab.receiveShadow = true;
  group.add(bottomSlab);

  // 2. Vertical Soil Cross-Section Walls (clean UVs, U-cutout under pond on Front Wall)
  function addStrataWall(w, h, x, y, z, rotY) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), soilMat);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    m.receiveShadow = true;
    m.castShadow = true;
    group.add(m);
  }
  // Left wall (X = -12), Back wall (Z = -12), Right wall (X = +12)
  addStrataWall(24, 3.4, -12, -1.7, 0, -Math.PI / 2);
  addStrataWall(24, 3.4, 0, -1.7, -12, Math.PI);
  addStrataWall(24, 3.4, 12, -1.7, 0, Math.PI / 2);

  // Front wall (Z = +12) custom Shape with U-shaped pond recess so water & crust cross-section show cleanly!
  const frontWallShape = new THREE.Shape();
  frontWallShape.moveTo(-12, -3.4);
  frontWallShape.lineTo(12, -3.4);
  frontWallShape.lineTo(12, 0);
  frontWallShape.lineTo(POND_CENTER.x + halfOuter, 0);
  // Trace under-tart crust curve across [pondX + halfOuter .. pondX - halfOuter]
  const steps = 32;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = POND_CENTER.x + halfOuter * (1 - 2 * t);
    const norm = (x - POND_CENTER.x) / halfOuter; // -1..1
    const bowl = Math.sqrt(Math.max(0, 1 - norm * norm));
    // Tart crust exterior bottom goes down to Y = -1.68
    const yProfile = -1.68 * Math.pow(bowl, 0.42);
    frontWallShape.lineTo(x, yProfile);
  }
  frontWallShape.lineTo(-12, 0);
  frontWallShape.closePath();

  const frontWallGeo = new THREE.ShapeGeometry(frontWallShape);
  // Map planar UVs so strata align seamlessly with side walls!
  const fPos = frontWallGeo.attributes.position;
  const fUv = frontWallGeo.attributes.uv;
  for (let i = 0; i < fPos.count; i++) {
    const px = fPos.getX(i);
    const py = fPos.getY(i);
    fUv.setXY(i, (px + 12) / 12, (py + 3.4) / 3.4);
  }
  fUv.needsUpdate = true;
  const frontWall = new THREE.Mesh(frontWallGeo, soilMat);
  frontWall.position.z = FRONT_CUT_Z;
  frontWall.receiveShadow = true;
  group.add(frontWall);

  // Subtle recessed dark interior soil lining around the pond outer rim edge so no gaps exist
  const baseTrimMat = createToonMaterial({ color: 0x322625, rimStrength: 0.1 });
  const trimRing = new THREE.Mesh(new THREE.BoxGeometry(24.08, 0.18, 24.08), baseTrimMat);
  trimRing.position.set(0, -3.45, 0);
  group.add(trimRing);

  // 3. Buried Artifacts in Soil Strata (pottery shards, ancient coins, embedded rocks)
  const shardMat = createToonMaterial({ color: 0xb95f3c, rimStrength: 0.25 });
  const coinMat = createToonMaterial({ color: 0x6c8a72, rimStrength: 0.35 });
  const artifacts = [
    { type: 'shard', x: -7.5, y: -1.45, z: 12.02, ry: 0, rz: 0.35 },
    { type: 'coin', x: -4.8, y: -2.15, z: 12.02, ry: 0, rz: 0.2 },
    { type: 'shard', x: 5.6, y: -1.55, z: 12.02, ry: 0, rz: -0.4 },
    { type: 'coin', x: 8.8, y: -2.05, z: 12.02, ry: 0, rz: -0.15 },
    { type: 'shard', x: -12.02, y: -1.75, z: 3.5, ry: -Math.PI / 2, rz: 0.25 },
    { type: 'coin', x: -12.02, y: -1.35, z: -3.2, ry: -Math.PI / 2, rz: 0.1 },
    { type: 'shard', x: 12.02, y: -1.85, z: 5.2, ry: Math.PI / 2, rz: -0.3 },
  ];
  for (const a of artifacts) {
    if (a.type === 'shard') {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.28, 0.22, 8, 1, true, 0, Math.PI * 0.7),
        shardMat
      );
      m.position.set(a.x, a.y, a.z);
      m.rotation.set(0.2, a.ry, a.rz);
      group.add(m);
    } else {
      const cGroup = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.16, 16), coinMat);
      const back = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 16), coinMat);
      back.rotation.x = Math.PI / 2;
      cGroup.add(ring, back);
      cGroup.position.set(a.x, a.y, a.z);
      cGroup.rotation.y = a.ry;
      cGroup.rotation.z = a.rz;
      group.add(cGroup);
    }
  }

  // Embedded rounded boulders sticking subtly out of lower bedrock strata
  for (let i = 0; i < 14; i++) {
    const side = i % 4;
    const r = 0.22 + rng() * 0.28;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), darkStoneMat);
    rock.scale.set(1.2, 0.75, 0.7);
    const y = -2.2 - rng() * 0.9;
    if (side === 0) {
      let rx = -10.5 + rng() * 21;
      if (Math.abs(rx - POND_CENTER.x) < halfOuter + 0.5) rx = rx < 0 ? -7.2 : 6.8;
      rock.position.set(rx, y, 11.98);
    } else if (side === 1) {
      rock.position.set(-11.98, y, -10 + rng() * 20);
    } else if (side === 2) {
      rock.position.set(11.98, y, -10 + rng() * 20);
    } else {
      rock.position.set(-10 + rng() * 20, y, -11.98);
    }
    rock.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    group.add(rock);
  }

  // 4. Undulating Moss Mounds & Little Mushrooms (C1 smooth bell profile so edges merge seamlessly into lawn)
  function createSmoothMossHill(radius, height) {
    const segsR = 7;
    const segsA = 18;
    const geo = new THREE.CircleGeometry(radius, segsA);
    // Replace flat circle with concentric rings so slope dy/dr -> 0 smoothly at r = radius
    const pos = [];
    const uvs = [];
    const idx = [];
    for (let ir = 0; ir <= segsR; ir++) {
      const f = ir / segsR;
      const r = f * radius;
      const c = Math.cos(f * Math.PI * 0.5);
      const y = height * c * c;
      for (let ia = 0; ia <= segsA; ia++) {
        const a = (ia / segsA) * Math.PI * 2;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        pos.push(x, y, z);
        uvs.push(0.5 + (x / radius) * 0.5, 0.5 + (z / radius) * 0.5);
      }
    }
    const stride = segsA + 1;
    for (let ir = 0; ir < segsR; ir++) {
      for (let ia = 0; ia < segsA; ia++) {
        const a = ir * stride + ia;
        const b = a + stride;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  const moundSpecs = [
    [-1.4, 0.4, 2.3, 0.16],
    [-2.8, 2.9, 2.5, 0.18],
    [2.7, 2.6, 2.2, 0.15],
    [2.5, -1.6, 2.1, 0.16],
    [-5.2, 1.8, 1.7, 0.13],
    [-10.2, 4.3, 1.9, 0.15],
    [4.4, 8.6, 1.9, 0.14],
    [10.4, 7.2, 1.8, 0.17],
    [10.6, -1.8, 1.8, 0.16],
  ];
  for (const [mx, mz, mr, mh] of moundSpecs) {
    const mound = new THREE.Mesh(createSmoothMossHill(mr, mh), mossLightMat);
    mound.scale.set(1.12, 1.0, 0.96);
    mound.position.set(mx, 0.002, mz);
    mound.receiveShadow = true;
    group.add(mound);
  }

  // Little mushrooms nestled in moss
  const mushStemMat = createToonMaterial({ color: 0xf4e9d3, rimStrength: 0.25 });
  const mushCapMats = [
    createToonMaterial({ color: 0xd9563f, rimStrength: 0.35 }),
    createToonMaterial({ color: 0xe69f48, rimStrength: 0.35 }),
  ];
  const mushCoords = [
    [-2.8, 2.6], [-2.55, 2.75], [-2.95, 2.85],
    [2.6, -1.5], [2.78, -1.35],
    [-5.3, 1.9], [-5.15, 2.05],
    [4.3, 8.4], [4.5, 8.55],
  ];
  mushCoords.forEach(([mx, mz], idx) => {
    const mg = new THREE.Group();
    const s = 0.7 + (idx % 3) * 0.22;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * s, 0.04 * s, 0.12 * s, 7), mushStemMat);
    stem.position.y = 0.06 * s;
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.085 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
      mushCapMats[idx % 2]
    );
    cap.position.y = 0.11 * s;
    mg.add(stem, cap);
    mg.position.set(mx, 0.08, mz);
    group.add(mg);
  });

  // 5. Ishigaki Stone Terrace (Back-Middle & Back-Right, Y = 0 to 3.2)
  // Left wing: X in [-2.2, +6.6], Z in [-12, -4.0]
  // Right wing: X in [+9.4, +12.0], Z in [-12, -4.0]
  // Back center behind stairs: X in [+6.6, +9.4], Z in [-12, -5.2]
  const terraceParts = [
    { x: 2.2, z: -8.0, w: 8.8, d: 8.0 },
    { x: 10.7, z: -8.0, w: 2.6, d: 8.0 },
    { x: 8.0, z: -8.6, w: 2.8, d: 6.8 },
  ];
  for (const tp of terraceParts) {
    const block = new THREE.Mesh(new THREE.BoxGeometry(tp.w, 3.2, tp.d), ishigakiMat);
    block.position.set(tp.x, 1.6, tp.z);
    block.castShadow = true;
    block.receiveShadow = true;
    group.add(block);
  }

  // Terrace stone & moss top floor (Y = 3.2)
  const terraceTopMat = createToonMaterial({ color: 0x7c9755, rimStrength: 0.25 });
  const terraceSlabMat = createToonMaterial({ color: 0xb7b1a6, rimStrength: 0.22 });
  for (const tp of terraceParts) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(tp.w + 0.06, 0.12, tp.d + 0.06), terraceTopMat);
    cap.position.set(tp.x, 3.2, tp.z);
    cap.receiveShadow = true;
    group.add(cap);
  }
  // Paved shrine plaza stone tiles on terrace
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.05, 5.4), terraceSlabMat);
  plaza.position.set(6.8, 3.27, -7.8);
  plaza.receiveShadow = true;
  group.add(plaza);

  // Protruding polygonal 3D masonry stones along Ishigaki front & corner + moss & ferns
  const stoneTones = [
    createToonMaterial({ color: 0x857f82, rimStrength: 0.22 }),
    createToonMaterial({ color: 0x978f89, rimStrength: 0.22 }),
    createToonMaterial({ color: 0x736f77, rimStrength: 0.22 }),
  ];
  const fernMat = createToonMaterial({ color: 0x5c8c42, rimStrength: 0.35, isFoliage: true, swayAmp: 0.03 });
  for (let row = 0; row < 5; row++) {
    const ry = 0.35 + row * 0.6;
    for (let sx = -2.0; sx <= 6.4; sx += 0.85) {
      const bw = 0.68 + rng() * 0.22;
      const bh = 0.48 + rng() * 0.12;
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), stoneTones[row % 3]);
      stone.scale.set(bw / 0.6, bh / 0.55, 0.42);
      stone.position.set(sx + (row % 2) * 0.32, ry, -3.96 + (rng() - 0.5) * 0.08);
      stone.rotation.set((rng() - 0.5) * 0.12, (rng() - 0.5) * 0.18, (rng() - 0.5) * 0.12);
      stone.castShadow = true;
      stone.receiveShadow = true;
      group.add(stone);
      if (rng() > 0.68) {
        const fern = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.28, 5), fernMat);
        fern.rotation.x = Math.PI * 0.42;
        fern.position.set(sx, ry + 0.18, -3.76);
        group.add(fern);
      }
    }
    // Left flank Ishigaki stones along X = -2.2
    for (let sz = -4.2; sz >= -11.4; sz -= 0.9) {
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), stoneTones[(row + 1) % 3]);
      stone.scale.set(0.42, 0.85, 1.05);
      stone.position.set(-2.24, ry, sz - (row % 2) * 0.28);
      stone.castShadow = true;
      stone.receiveShadow = true;
      group.add(stone);
    }
    // Right of stairs Ishigaki stones
    for (let sx = 9.6; sx <= 11.7; sx += 0.82) {
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4, 0), stoneTones[row % 3]);
      stone.scale.set(1.0, 0.85, 0.42);
      stone.position.set(sx, ry, -3.96);
      stone.castShadow = true;
      stone.receiveShadow = true;
      group.add(stone);
    }
  }

  // Ginkgo Roots sprawling down the Ishigaki corner (X = -2.1, Z = -4.4) and deep into soil cutaway!
  const rootCurves = [
    [
      new THREE.Vector3(-2.1, 3.3, -4.5),
      new THREE.Vector3(-2.45, 2.3, -3.9),
      new THREE.Vector3(-2.65, 1.1, -3.75),
      new THREE.Vector3(-2.95, 0.15, -3.55),
    ],
    [
      new THREE.Vector3(-1.95, 3.35, -4.5),
      new THREE.Vector3(-1.45, 2.2, -3.88),
      new THREE.Vector3(-1.2, 0.9, -3.78),
      new THREE.Vector3(-0.9, 0.12, -3.5),
    ],
    [
      new THREE.Vector3(-2.25, 3.25, -4.7),
      new THREE.Vector3(-2.42, 2.1, -5.3),
      new THREE.Vector3(-2.55, 0.8, -5.8),
      new THREE.Vector3(-2.9, 0.1, -6.2),
    ],
    // Subterranean root visible on left & back soil cutaway walls
    [
      new THREE.Vector3(-3.0, -0.35, -8.5),
      new THREE.Vector3(-7.0, -1.1, -10.4),
      new THREE.Vector3(-11.96, -1.75, -9.2),
    ],
    [
      new THREE.Vector3(-1.8, -0.45, -10.2),
      new THREE.Vector3(-2.2, -1.3, -11.4),
      new THREE.Vector3(-2.6, -2.0, -11.96),
    ],
  ];
  for (const pts of rootCurves) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.13, 7, false), rootMat);
    tube.castShadow = true;
    tube.receiveShadow = true;
    group.add(tube);
  }

  // 6. Shrine Approach Gravel & Flagstones (X = 8.0, Z = +11.8 -> +2.8) + Stone Stairs (Z = +2.8 -> -5.2)
  const approachBed = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.05, 9.2), gravelMat);
  approachBed.position.set(8.0, 0.025, 7.3);
  approachBed.receiveShadow = true;
  group.add(approachBed);

  // Curb stones along approach
  for (const cx of [6.35, 9.65]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 9.2), darkStoneMat);
    curb.position.set(cx, 0.06, 7.3);
    curb.receiveShadow = true;
    group.add(curb);
  }

  // Approach flagstones
  for (let z = 11.4; z >= 3.2; z -= 0.72) {
    const flag = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.07, 0.56), stoneMat);
    flag.position.set(8.0, 0.055, z);
    flag.receiveShadow = true;
    group.add(flag);
  }

  // Stone Staircase (14 worn steps climbing Z = +2.8 -> -5.2, Y = 0 -> 3.2)
  const stairSteps = 14;
  for (let i = 0; i < stairSteps; i++) {
    const t = i / (stairSteps - 1);
    const sy = 0.12 + t * 3.04;
    const sz = 2.7 - i * 0.56;
    // Left & right slightly higher cheeks + slightly dished middle block to convey foot wear
    const leftWing = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 0.58), stoneMat);
    leftWing.position.set(7.1, sy, sz);
    const midDip = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.20, 0.58), stoneMat);
    midDip.position.set(8.0, sy - 0.02, sz);
    const rightWing = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 0.58), stoneMat);
    rightWing.position.set(8.9, sy, sz);
    [leftWing, midDip, rightWing].forEach((m) => {
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    });
  }
  // Sloped stone staircase cheek stringer walls hugging the stair rise
  const cheekShape = new THREE.Shape();
  // Shape X maps to -worldZ after rotateY(-PI/2) -> let's map X from Z=+3.0 to Z=-5.2 (len=8.2)
  cheekShape.moveTo(-4.1, 0);
  cheekShape.lineTo(4.1, 0);
  cheekShape.lineTo(4.1, 3.35);
  cheekShape.lineTo(2.9, 3.35);
  cheekShape.lineTo(-4.1, 0.48);
  cheekShape.closePath();
  const cheekGeo = new THREE.ExtrudeGeometry(cheekShape, { depth: 0.30, bevelEnabled: false });
  cheekGeo.rotateY(Math.PI / 2);
  for (const cx of [6.42, 9.30]) {
    const cheek = new THREE.Mesh(cheekGeo, darkStoneMat);
    cheek.position.set(cx, 0, -1.1);
    cheek.castShadow = true;
    cheek.receiveShadow = true;
    group.add(cheek);
  }

  // 7. Courtyard Flagstone & Stepping Stone Paths (Gate -> Veranda & Branch -> Bridge -> Approach)
  // Gate flagstones (X = -8.8, Z = +11.4 -> +5.2)
  for (let z = 11.4; z >= 5.2; z -= 0.72) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.07, 0.56), stoneMat);
    slab.position.set(-8.8, 0.04, z);
    slab.receiveShadow = true;
    group.add(slab);
  }
  // Stepping stones curving from (-8.6, +4.5) to veranda steps (-7.4, -0.3)
  const verandaStones = [
    [-8.6, 4.4], [-8.3, 3.55], [-8.05, 2.75], [-7.8, 1.95], [-7.55, 1.15], [-7.4, 0.35],
  ];
  // Branch from (-7.8, 1.95) across arch bridge (0, 1.2) to shrine approach (6.5, 4.6)
  const bridgePathStones = [
    [-6.9, 1.9], [-5.9, 1.75], [-4.9, 1.55], [-3.9, 1.4], [-2.9, 1.3], [-1.9, 1.25],
    [1.85, 1.3], [2.75, 1.65], [3.6, 2.2], [4.4, 2.9], [5.15, 3.7], [5.9, 4.5],
  ];
  // Short spur to pond lime stepping stones (-4.1, 6.6)
  const pondSpurStones = [
    [-7.8, 5.1], [-6.9, 5.6], [-5.9, 6.1], [-4.9, 6.45],
  ];

  for (const [sx, sz] of [...verandaStones, ...bridgePathStones, ...pondSpurStones]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.40, 0.09, 7), stoneMat);
    st.scale.set(1.15, 1.0, 0.85);
    st.position.set(sx, 0.045, sz);
    st.rotation.y = rng() * Math.PI;
    st.receiveShadow = true;
    group.add(st);
  }

  // 8. Karesansui Zen Dry Garden (X in [-7.5, -4.4], Z in [4.2, 9.6])
  const zenGroup = new THREE.Group();
  const zenSandMat = createToonMaterial({ map: getKaresansuiTexture(), color: 0xffffff, rimStrength: 0.16 });
  const zenBorderMat = createToonMaterial({ color: 0x5d4430, rimStrength: 0.22 });
  const sandBed = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.08, 5.4), zenSandMat);
  sandBed.position.set(-5.95, 0.05, 6.9);
  sandBed.receiveShadow = true;
  zenGroup.add(sandBed);

  // Low dark timber border around Karesansui
  const borders = [
    [-5.95, 4.18, 3.24, 0.12],
    [-5.95, 9.62, 3.24, 0.12],
    [-7.52, 6.9, 0.12, 5.4],
    [-4.38, 6.9, 0.12, 5.4],
  ];
  for (const [bx, bz, bw, bd] of borders) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.16, bd), zenBorderMat);
    b.position.set(bx, 0.08, bz);
    b.castShadow = true;
    b.receiveShadow = true;
    zenGroup.add(b);
  }

  // Zen rocks with mossy collars
  const zenRocks = [
    [-6.35, 5.65, 0.42, 0.65],
    [-5.95, 5.95, 0.28, 0.38],
    [-5.4, 7.85, 0.48, 0.78],
    [-5.85, 8.2, 0.32, 0.44],
  ];
  for (const [rx, rz, rr, rh] of zenRocks) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(rr * 1.18, rr * 1.32, 0.08, 10), mossMat);
    collar.position.set(rx, 0.1, rz);
    const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(rr, 1), darkStoneMat);
    rk.scale.set(1.0, rh / rr, 0.85);
    rk.position.set(rx, 0.1 + rh * 0.45, rz);
    rk.castShadow = true;
    rk.receiveShadow = true;
    zenGroup.add(collar, rk);
  }

  // Bamboo rake leaning at edge of Karesansui
  const rakeWoodMat = createToonMaterial({ map: getWoodTexture('#bfa06a', '#8c6d3e', 3), color: 0xffffff });
  const rakeGroup = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.35, 6), rakeWoodMat);
  handle.position.y = 0.67;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.05), rakeWoodMat);
  head.position.y = 0.03;
  for (let t = -3; t <= 3; t++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.08, 0.02), rakeWoodMat);
    tooth.position.set(t * 0.06, -0.02, 0);
    rakeGroup.add(tooth);
  }
  rakeGroup.add(handle, head);
  rakeGroup.position.set(-7.36, 0.12, 9.2);
  rakeGroup.rotation.set(0.18, 0.4, -0.25);
  zenGroup.add(rakeGroup);
  group.add(zenGroup);

  // 9. Studio Platform Gravel Pad, Foundation Stones & Under-floor Stored Props (§3.1)
  const studioPad = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.04, 9.1), gravelMat);
  studioPad.position.set(-7.4, 0.02, -5.65);
  studioPad.receiveShadow = true;
  group.add(studioPad);

  // Stone plinth foundation pads (础石) supporting Y = 1.1 platform
  const plinthCoords = [
    [-11.0, -9.8], [-7.8, -9.8], [-4.8, -9.8], [-3.5, -9.8],
    [-11.0, -6.2], [-4.8, -6.2], [-3.5, -6.2],
    [-11.0, -2.8], [-7.8, -2.8], [-4.8, -2.8], [-3.5, -2.8],
    [-11.0, -1.4], [-7.8, -1.4], [-4.8, -1.4], [-3.5, -1.4],
  ];
  for (const [px, pz] of plinthCoords) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.24, 0.26, 8), darkStoneMat);
    pad.position.set(px, 0.13, pz);
    pad.castShadow = true;
    pad.receiveShadow = true;
    group.add(pad);
  }

  // Under-floor stored items visible under veranda & left cutaway (ceramic jars, wooden crates, old flowerpots)
  const jarMat = createToonMaterial({ color: 0x8c4e38, rimStrength: 0.30 });
  const crateMat = createToonMaterial({ map: getWoodTexture('#8c6542', '#644428', 4), color: 0xffffff });
  const potMat = createToonMaterial({ color: 0xb96844, rimStrength: 0.26 });

  for (const [jx, jz] of [[-10.4, -2.0], [-10.0, -2.35], [-10.5, -4.6]]) {
    const jar = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), jarMat);
    jar.scale.set(1, 1.35, 1);
    jar.position.set(jx, 0.32, jz);
    jar.castShadow = true;
    group.add(jar);
  }
  for (const [cx, cz, ry] of [[-9.2, -1.9, 0.15], [-6.2, -2.1, -0.2], [-10.6, -6.9, 0.08]]) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.44, 0.48), crateMat);
    crate.position.set(cx, 0.24, cz);
    crate.rotation.y = ry;
    crate.castShadow = true;
    group.add(crate);
  }
  for (const [px, pz] of [[-8.5, -1.8], [-8.25, -2.05], [-5.4, -2.0]]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.11, 0.24, 10), potMat);
    pot.position.set(px, 0.14, pz);
    pot.castShadow = true;
    group.add(pot);
  }

  mergeStaticMeshes(group);
  scene.add(group);
  return { group };
}
