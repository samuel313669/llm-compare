import * as THREE from 'three';
import { DIORAMA, PALETTE, createRNG, getCourtyardHeight } from './config.js';
import { createToonMaterial, createToonMesh } from './toonMaterials.js';

/**
 * Builds the complete miniature cutaway square base:
 * - Stratified soil cutaway side walls (humus, brown loam, gravel, bedrock)
 * - Front wall cleanly notched around the Fruit Tart Pond cutaway chord
 * - Buried relics (terracotta pottery shards & ancient bronze coins)
 * - Sculpted gnarled ginkgo roots threading down through the soil & bursting out of stone masonry
 * - Undulating mossy courtyard terrain (with cutout for the pond & sunken stream bed)
 * - High Shrine Stone Masonry Terrace (石垣高台) with mossy crevices & ferns
 * - Under-Atelier foundation stones (础石), gravel bed, earthenware jars, wooden crates & old pots
 */
export function buildDioramaBase(scene, textures) {
  const rng = createRNG(30175);
  const root = new THREE.Group();
  root.name = 'dioramaBase';

  const H = DIORAMA.HALF; // 12
  const botY = DIORAMA.BASE_BOTTOM_Y; // -3.4
  const wallH = -botY; // 3.4

  const soilMat = createToonMaterial({
    map: textures.soilStrata,
    rimStrength: 0.14,
    shadowTintStrength: 0.45,
  });

  // 1. Cutaway Soil Side Walls (Left, Right, Back, and Notched Front)
  // Bottom underside cap + sleek dark diorama base frame rim
  const underCap = createToonMesh(
    new THREE.BoxGeometry(DIORAMA.SIZE + 0.08, 0.22, DIORAMA.SIZE + 0.08),
    createToonMaterial({ color: 0x2f262d, rimStrength: 0.12 }),
    { name: 'dioramaPlinthFrame', castShadow: false, receiveShadow: false }
  );
  underCap.position.set(0, botY - 0.11, 0);
  root.add(underCap);

  // Compute exact pond intersection chord with front edge Z = +12.0
  const dz = H - DIORAMA.POND_CENTER_Z; // 3.35
  const chordHalf = Math.sqrt(Math.max(0, DIORAMA.POND_RADIUS * DIORAMA.POND_RADIUS - dz * dz)); // ~2.00
  const pondCutMinX = DIORAMA.POND_CENTER_X - chordHalf + 0.04; // ~ -2.31
  const pondCutMaxX = DIORAMA.POND_CENTER_X + chordHalf - 0.04; // ~ +1.61
  const pondCutBotY = DIORAMA.POND_FLOOR_Y - 0.16; // -1.81 (below tart crust)

  // Left wall (X = -12)
  const leftWall = createToonMesh(
    new THREE.PlaneGeometry(DIORAMA.SIZE, wallH),
    soilMat,
    { name: 'soilWallLeft', castShadow: false, receiveShadow: true }
  );
  leftWall.rotation.y = -Math.PI / 2;
  leftWall.position.set(-H, botY + wallH / 2, 0);
  root.add(leftWall);

  // Right wall (X = +12): courtyard side (Z from -4 to +12, height 3.4) + high terrace side (Z from -12 to -4, height 3.4 + 3.2)
  const rightCourtyardLen = 16;
  const rightWallLow = createToonMesh(
    new THREE.PlaneGeometry(rightCourtyardLen, wallH),
    soilMat,
    { name: 'soilWallRightLow', castShadow: false, receiveShadow: true }
  );
  rightWallLow.rotation.y = Math.PI / 2;
  rightWallLow.position.set(H, botY + wallH / 2, 4.0);
  root.add(rightWallLow);

  const rightTerraceLen = 8;
  const rightWallHighH = wallH + DIORAMA.TERRACE_Y;
  const rightWallHigh = createToonMesh(
    new THREE.PlaneGeometry(rightTerraceLen, rightWallHighH),
    soilMat,
    { name: 'soilWallRightHigh', castShadow: false, receiveShadow: true }
  );
  rightWallHigh.rotation.y = Math.PI / 2;
  rightWallHigh.position.set(H, botY + rightWallHighH / 2, -8.0);
  root.add(rightWallHigh);

  // Back wall (Z = -12): left portion (X from -12 to -2.2, height 3.4) + right terrace portion (X from -2.2 to +12, height 6.6)
  const backLeftW = DIORAMA.TERRACE_MIN_X - (-H); // 9.8
  const backWallLeft = createToonMesh(
    new THREE.PlaneGeometry(backLeftW, wallH),
    soilMat,
    { name: 'soilWallBackLeft', castShadow: false, receiveShadow: true }
  );
  backWallLeft.rotation.y = Math.PI;
  backWallLeft.position.set(-H + backLeftW / 2, botY + wallH / 2, -H);
  root.add(backWallLeft);

  const backRightW = H - DIORAMA.TERRACE_MIN_X; // 14.2
  const backWallRight = createToonMesh(
    new THREE.PlaneGeometry(backRightW, rightWallHighH),
    soilMat,
    { name: 'soilWallBackRight', castShadow: false, receiveShadow: true }
  );
  backWallRight.rotation.y = Math.PI;
  backWallRight.position.set(DIORAMA.TERRACE_MIN_X + backRightW / 2, botY + rightWallHighH / 2, -H);
  root.add(backWallRight);

  // Front cutaway wall (Z = +12) split cleanly into Left, Right, and Below-Pond-Crust sections
  const frontLeftW = pondCutMinX - (-H);
  const frontWallLeft = createToonMesh(
    new THREE.PlaneGeometry(frontLeftW, wallH),
    soilMat,
    { name: 'soilWallFrontLeft', castShadow: false, receiveShadow: true }
  );
  frontWallLeft.position.set(-H + frontLeftW / 2, botY + wallH / 2, H);
  root.add(frontWallLeft);

  const frontRightW = H - pondCutMaxX;
  const frontWallRight = createToonMesh(
    new THREE.PlaneGeometry(frontRightW, wallH),
    soilMat,
    { name: 'soilWallFrontRight', castShadow: false, receiveShadow: true }
  );
  frontWallRight.position.set(pondCutMaxX + frontRightW / 2, botY + wallH / 2, H);
  root.add(frontWallRight);

  const frontMidW = pondCutMaxX - pondCutMinX + 0.12;
  const frontMidH = pondCutBotY - botY;
  const frontWallUnderPond = createToonMesh(
    new THREE.PlaneGeometry(frontMidW, frontMidH),
    soilMat,
    { name: 'soilWallUnderPond', castShadow: false, receiveShadow: true }
  );
  frontWallUnderPond.position.set((pondCutMinX + pondCutMaxX) / 2, botY + frontMidH / 2, H);
  root.add(frontWallUnderPond);

  // 2. Protruding 3D Rocks, Buried Pottery Shards & Ancient Coins on the Cutaway Soil Walls
  const rockMat = createToonMaterial({ color: PALETTE.stoneDark, rimStrength: 0.16 });
  const shardMat = createToonMaterial({ color: 0xb66041, rimStrength: 0.2 });
  const coinMat = createToonMaterial({ color: 0x628c74, specStrength: 0.35, rimStrength: 0.25 }); // Verdigris ancient bronze coins!
  const rootMat = createToonMaterial({ color: 0x7c5a37, rimStrength: 0.22 });

  // Embedded rocks along front & side cutaway walls
  const rockGeo = new THREE.DodecahedronGeometry(0.32, 0);
  const rockSpots = [
    [-9.8, -2.1, H + 0.04, 1.3], [-6.4, -2.55, H + 0.05, 1.6], [-4.2, -1.75, H + 0.03, 0.9],
    [-0.9, -2.65, H + 0.04, 1.4], [1.1, -2.4, H + 0.03, 1.1], [4.5, -2.2, H + 0.04, 1.5],
    [8.2, -2.7, H + 0.05, 1.8], [10.6, -1.9, H + 0.03, 1.0],
    [-H - 0.04, -2.3, 6.2, 1.4], [-H - 0.04, -1.9, -2.4, 1.2], [-H - 0.04, -2.6, -8.5, 1.5],
    [H + 0.04, -2.4, 7.0, 1.3], [H + 0.04, -1.8, -1.2, 1.2], [H + 0.04, 0.8, -6.5, 1.5],
  ];
  for (const [rx, ry, rz, rs] of rockSpots) {
    const r = createToonMesh(rockGeo, rockMat, { outline: 0.014, castShadow: false });
    r.position.set(rx, ry, rz);
    r.scale.set(rs * 1.15, rs * 0.68, rs * 0.55);
    r.rotation.set(rng(), rng(), rng());
    root.add(r);
  }

  // Buried old terracotta pottery shards & ancient square-hole bronze coins in front cutaway!
  const shardPositions = [
    [-7.6, -1.15, H + 0.05, 0.35],
    [-5.1, -0.82, H + 0.05, -0.45],
    [3.6, -1.35, H + 0.05, 0.25],
    [6.1, -0.95, H + 0.05, -0.6],
    [-H - 0.05, -1.2, 3.8, 0.5],
  ];
  for (const [sx, sy, sz, rot] of shardPositions) {
    const shard = createToonMesh(
      new THREE.CylinderGeometry(0.28, 0.32, 0.06, 8, 1, false, 0, Math.PI * 0.65),
      shardMat,
      { outline: 0.01, castShadow: false }
    );
    shard.position.set(sx, sy, sz);
    shard.rotation.set(Math.PI * 0.45, rot, 0.4);
    root.add(shard);
  }

  // Ancient bronze coins (round disk with tiny square hole detail)
  const coinGeo = new THREE.TorusGeometry(0.14, 0.045, 6, 12);
  const coinSpots = [
    [-6.9, -0.92, H + 0.045],
    [-6.65, -1.04, H + 0.045],
    [5.25, -1.12, H + 0.045],
    [5.48, -1.22, H + 0.045],
    [0.2, -2.18, H + 0.045],
  ];
  for (const [cx, cy, cz] of coinSpots) {
    const coin = createToonMesh(coinGeo, coinMat, { outline: 0.008, castShadow: false });
    coin.position.set(cx, cy, cz);
    coin.rotation.set(0.15, (rng() - 0.5) * 0.4, rng());
    root.add(coin);
  }

  // Sculpted underground roots emerging subtly along front & right cutaway walls
  const addCutawayRoot = (pts, radius = 0.075) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = createToonMesh(
      new THREE.TubeGeometry(curve, 14, radius, 6, false),
      rootMat,
      { outline: 0.01, castShadow: false }
    );
    root.add(tube);
  };
  addCutawayRoot([
    new THREE.Vector3(-4.8, -0.1, H + 0.03),
    new THREE.Vector3(-4.5, -0.8, H + 0.06),
    new THREE.Vector3(-3.9, -1.45, H + 0.04),
    new THREE.Vector3(-3.3, -2.0, H + 0.02),
  ], 0.075);
  addCutawayRoot([
    new THREE.Vector3(3.1, -0.15, H + 0.03),
    new THREE.Vector3(3.5, -0.9, H + 0.06),
    new THREE.Vector3(4.2, -1.55, H + 0.04),
  ], 0.065);
  addCutawayRoot([
    new THREE.Vector3(H + 0.04, 2.8, -6.2),
    new THREE.Vector3(H + 0.08, 1.4, -5.8),
    new THREE.Vector3(H + 0.05, -0.2, -6.4),
    new THREE.Vector3(H + 0.04, -1.7, -5.9),
  ], 0.095);

  // 3. Undulating Courtyard Moss Terrain Mesh (with clean cutout hole for Fruit Tart Pond!)
  const segX = 72;
  const segZ = 72;
  const groundGeo = new THREE.PlaneGeometry(DIORAMA.SIZE, DIORAMA.SIZE, segX, segZ);
  groundGeo.rotateX(-Math.PI / 2);

  const posAttr = groundGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cMossHi = new THREE.Color(PALETTE.mossLight);
  const cMossMid = new THREE.Color(PALETTE.mossMid);
  const cMossDeep = new THREE.Color(PALETTE.mossDeep);
  const cGravel = new THREE.Color(PALETTE.gravelWarm);
  const cStreamBed = new THREE.Color(0x55645e);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    let y = getCourtyardHeight(x, z);

    // Elevate slightly beneath the stone terrace so there is no underside gap
    if (x > DIORAMA.TERRACE_MIN_X + 0.3 && z < DIORAMA.TERRACE_MAX_Z - 0.3) {
      y = 0.0;
    }
    posAttr.setY(i, y);

    // Vertex color partitioning for ground zones (moss hills, gravel around atelier/sando, stream pebble bed)
    const pd = Math.hypot(x - DIORAMA.POND_CENTER_X, z - DIORAMA.POND_CENTER_Z);
    if (y < -0.12 && pd > DIORAMA.POND_RADIUS) {
      tmpColor.copy(cStreamBed);
    } else if ((x > 5.5 && x < 10.2 && z > 3.6) || (x < -2.9 && z < 1.3)) {
      tmpColor.copy(cGravel);
    } else {
      const hNorm = THREE.MathUtils.clamp((y - 0.02) / 0.22, 0, 1);
      tmpColor.copy(cMossDeep).lerp(cMossMid, 0.45 + 0.4 * hNorm).lerp(cMossHi, hNorm * 0.65);
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  // Filter out triangles inside the Fruit Tart Pond interior so the water cutaway & interior are crystal clear!
  const idx = groundGeo.index;
  const keptIndices = [];
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i);
    const b = idx.getX(i + 1);
    const c = idx.getX(i + 2);
    const cx = (posAttr.getX(a) + posAttr.getX(b) + posAttr.getX(c)) / 3;
    const cz = (posAttr.getZ(a) + posAttr.getZ(b) + posAttr.getZ(c)) / 3;
    const pd = Math.hypot(cx - DIORAMA.POND_CENTER_X, cz - DIORAMA.POND_CENTER_Z);
    if (pd < DIORAMA.POND_RADIUS - 0.14) continue;
    keptIndices.push(a, b, c);
  }
  groundGeo.setIndex(keptIndices);
  groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  groundGeo.computeVertexNormals();

  const groundMat = createToonMaterial({
    vertexColors: true,
    rimStrength: 0.16,
    komorebi: 0.72,
    shadowTintStrength: 0.42,
  });
  const groundMesh = createToonMesh(groundGeo, groundMat, {
    name: 'courtyardTerrain',
    castShadow: false,
    receiveShadow: true,
  });
  root.add(groundMesh);

  // 4. Elevated Shrine Stone Masonry Terrace (石垣高台, X in [-2.2, 12.0], Z in [-12.0, -4.0], Y = 3.2)
  const terraceGroup = new THREE.Group();
  terraceGroup.name = 'stoneTerrace';
  const terrW = DIORAMA.TERRACE_MAX_X - DIORAMA.TERRACE_MIN_X; // 14.2
  const terrD = DIORAMA.TERRACE_MAX_Z - DIORAMA.TERRACE_MIN_Z; // 8.0
  const terrH = DIORAMA.TERRACE_Y; // 3.2
  const terrCX = (DIORAMA.TERRACE_MIN_X + DIORAMA.TERRACE_MAX_X) / 2;
  const terrCZ = (DIORAMA.TERRACE_MIN_Z + DIORAMA.TERRACE_MAX_Z) / 2;

  // Inner dark stone mortar core (recessed slightly behind individual ashlar stones)
  const coreMat = createToonMaterial({ color: 0x4f4e52, rimStrength: 0.12 });
  const terraceCore = createToonMesh(
    new THREE.BoxGeometry(terrW - 0.16, terrH, terrD - 0.16),
    coreMat,
    { name: 'terraceCore', castShadow: true, receiveShadow: true }
  );
  terraceCore.position.set(terrCX, terrH / 2 - 0.04, terrCZ);
  terraceGroup.add(terraceCore);

  // Terrace top surface: warm flagstone + lush moss edges
  const terrTopMat = createToonMaterial({
    color: PALETTE.mossMid,
    rimStrength: 0.18,
    komorebi: 0.65,
  });
  const terrTop = createToonMesh(
    new THREE.BoxGeometry(terrW + 0.04, 0.14, terrD + 0.04),
    terrTopMat,
    { name: 'terraceTopMoss', castShadow: false, receiveShadow: true }
  );
  terrTop.position.set(terrCX, terrH - 0.03, terrCZ);
  terraceGroup.add(terrTop);

  // Flagstone paved plaza on the high terrace around the shrine & chozuya
  const flagstoneMat = createToonMaterial({ color: PALETTE.stoneLight, rimStrength: 0.16, komorebi: 0.55 });
  const plaza = createToonMesh(
    new THREE.BoxGeometry(7.2, 0.08, 4.9),
    flagstoneMat,
    { name: 'shrinePlaza', castShadow: false, receiveShadow: true }
  );
  plaza.position.set(6.7, terrH + 0.04, -6.5);
  terraceGroup.add(plaza);

  // Instanced battered ashlar stone blocks along front face (Z = -4.0) & left face (X = -2.2) of the Stone Wall!
  const stoneGeo = new THREE.BoxGeometry(1, 1, 1);
  // Subtle organic bevel via scaling varied blocks
  const stoneMat = createToonMaterial({ color: 0xffffff, rimStrength: 0.18 });
  const blockData = [];
  const rows = 7;
  const rowH = terrH / rows;
  const stoneShades = [0x8b867d, 0x7b7873, 0x979287, 0x6c6966, 0xa29c90];

  // Front face of stone wall (Z = -4.0), leaving an opening where the stone stairs ascend (X in [6.3, 9.3])
  for (let r = 0; r < rows; r++) {
    const y = (r + 0.5) * rowH;
    const batter = (1 - r / rows) * 0.28; // Authentic Japanese ishigaki outward slope at base!
    let x = DIORAMA.TERRACE_MIN_X + (r % 2) * 0.28;
    while (x < DIORAMA.TERRACE_MAX_X - 0.1) {
      const bw = 0.62 + rng() * 0.44;
      const cx = x + bw / 2;
      if (cx > 6.35 && cx < 9.25) {
        x += bw;
        continue; // Stairway intersects here
      }
      if (x + bw > DIORAMA.TERRACE_MAX_X) break;
      blockData.push({
        pos: [cx, y, DIORAMA.TERRACE_MAX_Z - 0.08 + batter],
        scale: [bw - 0.05, rowH - 0.04, 0.34 + rng() * 0.09],
        rotY: (rng() - 0.5) * 0.06,
        color: stoneShades[Math.floor(rng() * stoneShades.length)],
      });
      x += bw;
    }
  }
  // Left face of stone wall (X = -2.2, facing toward Atelier & courtyard)
  for (let r = 0; r < rows; r++) {
    const y = (r + 0.5) * rowH;
    const batter = (1 - r / rows) * 0.26;
    let z = DIORAMA.TERRACE_MIN_Z + 0.2 + (r % 2) * 0.28;
    while (z < DIORAMA.TERRACE_MAX_Z - 0.1) {
      const bd = 0.65 + rng() * 0.45;
      const cz = z + bd / 2;
      if (z + bd > DIORAMA.TERRACE_MAX_Z + 0.15) break;
      blockData.push({
        pos: [DIORAMA.TERRACE_MIN_X + 0.08 - batter, y, cz],
        scale: [0.34 + rng() * 0.09, rowH - 0.04, bd - 0.05],
        rotY: (rng() - 0.5) * 0.06,
        color: stoneShades[Math.floor(rng() * stoneShades.length)],
      });
      z += bd;
    }
  }

  const stoneInst = new THREE.InstancedMesh(stoneGeo, stoneMat, blockData.length);
  stoneInst.castShadow = true;
  stoneInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  blockData.forEach((b, i) => {
    dummy.position.set(b.pos[0], b.pos[1], b.pos[2]);
    dummy.rotation.set(0, b.rotY, 0);
    dummy.scale.set(b.scale[0], b.scale[1], b.scale[2]);
    dummy.updateMatrix();
    stoneInst.setMatrixAt(i, dummy.matrix);
    cTmp.setHex(b.color);
    stoneInst.setColorAt(i, cTmp);
  });
  stoneInst.instanceMatrix.needsUpdate = true;
  if (stoneInst.instanceColor) stoneInst.instanceColor.needsUpdate = true;
  terraceGroup.add(stoneInst);

  // Moss cushions & tiny fern tufts sprouting from the stone-wall crevices!
  const mossCreviceMat = createToonMaterial({ color: PALETTE.mossLight, rimStrength: 0.22 });
  const fernMat = createToonMaterial({ color: 0x4b7d39, side: THREE.DoubleSide, translucency: 0.25 });
  const mossSphere = new THREE.SphereGeometry(0.18, 7, 5);
  const fernBlade = new THREE.ConeGeometry(0.08, 0.42, 4);
  for (let i = 0; i < 34; i++) {
    const onFront = i < 24;
    const my = 0.4 + rng() * (terrH - 0.6);
    const batter = (1 - my / terrH) * 0.28;
    let mx, mz;
    if (onFront) {
      mx = DIORAMA.TERRACE_MIN_X + 0.3 + rng() * (terrW - 0.6);
      if (mx > 6.1 && mx < 9.5) continue;
      mz = DIORAMA.TERRACE_MAX_Z + 0.1 + batter;
    } else {
      mx = DIORAMA.TERRACE_MIN_X - 0.1 - batter;
      mz = DIORAMA.TERRACE_MIN_Z + 0.5 + rng() * (terrD - 1.0);
    }
    const tuft = createToonMesh(mossSphere, mossCreviceMat, { castShadow: false });
    tuft.position.set(mx, my, mz);
    tuft.scale.set(1.2 + rng() * 0.9, 0.5 + rng() * 0.3, 0.6);
    terraceGroup.add(tuft);
    if (rng() > 0.45) {
      for (let f = 0; f < 3; f++) {
        const frond = createToonMesh(fernBlade, fernMat, { castShadow: false });
        frond.position.set(mx, my + 0.05, mz + (onFront ? 0.08 : 0));
        frond.rotation.set(onFront ? 0.95 + rng() * 0.4 : 0.4, (f - 1) * 0.55, onFront ? 0 : 1.05);
        terraceGroup.add(frond);
      }
    }
  }

  // Giant Ginkgo roots bursting out of the stone masonry corner & clasping down to the courtyard!
  const ginkgoRootPaths = [
    [
      new THREE.Vector3(-0.9, 3.35, -5.0),
      new THREE.Vector3(-1.35, 2.85, -4.25),
      new THREE.Vector3(-1.62, 1.85, -3.72),
      new THREE.Vector3(-1.85, 0.65, -3.55),
      new THREE.Vector3(-2.15, 0.05, -3.2),
    ],
    [
      new THREE.Vector3(-0.4, 3.3, -4.9),
      new THREE.Vector3(-0.32, 2.55, -3.88),
      new THREE.Vector3(-0.15, 1.5, -3.62),
      new THREE.Vector3(0.1, 0.45, -3.55),
      new THREE.Vector3(0.35, 0.04, -3.3),
    ],
    [
      new THREE.Vector3(-1.35, 3.25, -5.8),
      new THREE.Vector3(-2.22, 2.6, -5.6),
      new THREE.Vector3(-2.46, 1.45, -5.25),
      new THREE.Vector3(-2.55, 0.3, -4.95),
    ],
    [
      new THREE.Vector3(-1.05, 3.3, -4.6),
      new THREE.Vector3(-2.1, 2.95, -4.05),
      new THREE.Vector3(-2.48, 2.1, -3.82),
      new THREE.Vector3(-2.65, 0.85, -3.65),
      new THREE.Vector3(-2.9, 0.04, -3.35),
    ],
  ];
  const ginkgoRootMat = createToonMaterial({ color: 0x6f553c, rimStrength: 0.22 });
  for (const pts of ginkgoRootPaths) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = createToonMesh(
      new THREE.TubeGeometry(curve, 18, 0.145, 7, false),
      ginkgoRootMat,
      { outline: 0.014 }
    );
    terraceGroup.add(tube);
  }

  root.add(terraceGroup);

  // 5. Under-Atelier Gravel Pad, Foundation Stones (础石), Wooden Stilts & Crawlspace Props
  const underGroup = new THREE.Group();
  underGroup.name = 'underAtelier';

  // Crisp gravel pad framing the Atelier platform
  const gravelMat = createToonMaterial({ color: PALETTE.gravelWarm, rimStrength: 0.12, komorebi: 0.4 });
  const gravelPad = createToonMesh(
    new THREE.BoxGeometry(8.6, 0.07, 10.1),
    gravelMat,
    { name: 'atelierGravelPad', castShadow: false, receiveShadow: true }
  );
  gravelPad.position.set(-7.15, 0.035, -3.75);
  underGroup.add(gravelPad);

  // Low stone edging separating the gravel pad from the courtyard moss
  const curbMat = createToonMaterial({ color: PALETTE.stoneMid, rimStrength: 0.16 });
  const curbFront = createToonMesh(new THREE.BoxGeometry(8.7, 0.14, 0.16), curbMat, { outline: 0.012 });
  curbFront.position.set(-7.15, 0.08, 1.32);
  underGroup.add(curbFront);
  const curbRight = createToonMesh(new THREE.BoxGeometry(0.16, 0.14, 10.1), curbMat, { outline: 0.012 });
  curbRight.position.set(-2.82, 0.08, -3.75);
  underGroup.add(curbRight);

  // Foundation stones (础石) + dark wooden stilts supporting the Atelier floor (Y = 0..1.35)
  const stiltMat = createToonMaterial({ color: PALETTE.woodDark, rimStrength: 0.16 });
  const plinthStoneGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.24, 7);
  const stiltGeo = new THREE.BoxGeometry(0.18, DIORAMA.ATELIER_FLOOR_Y - 0.18, 0.18);
  const stiltXs = [-11.0, -8.8, -6.6, -4.6, -3.25];
  const stiltZs = [-8.2, -5.8, -3.4, -1.2, 0.45];

  for (const sx of stiltXs) {
    for (const sz of stiltZs) {
      // Skip corner outside L-shaped engawa (right engawa starts from Z=-8.2 to +0.45, all valid!)
      const stone = createToonMesh(plinthStoneGeo, curbMat, { outline: 0.012 });
      stone.position.set(sx, 0.12, sz);
      underGroup.add(stone);

      const post = createToonMesh(stiltGeo, stiltMat, { outline: 0.012 });
      post.position.set(sx, 0.22 + (DIORAMA.ATELIER_FLOOR_Y - 0.18) / 2, sz);
      underGroup.add(post);
    }
  }

  // Horizontal wooden cross-bracing beams under the platform
  const braceH = new THREE.BoxGeometry(8.1, 0.14, 0.16);
  for (const bz of [-8.2, -4.6, -1.2, 0.45]) {
    const b = createToonMesh(braceH, stiltMat, { castShadow: false });
    b.position.set(-7.1, 0.72, bz);
    underGroup.add(b);
  }

  // Stored items tucked under the Atelier floor: earthenware jars (陶罐), wooden crates (木箱), old flowerpots (旧花盆)
  const jarMat = createToonMaterial({ color: 0x8f553c, specStrength: 0.22, rimStrength: 0.18 });
  const crateMat = createToonMaterial({ color: 0x9b7048, rimStrength: 0.16 });
  const potMat = createToonMaterial({ color: 0xba6542, rimStrength: 0.18 });

  // Earthenware jars
  const jarProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.2, 0.0),
    new THREE.Vector2(0.32, 0.24),
    new THREE.Vector2(0.3, 0.52),
    new THREE.Vector2(0.18, 0.66),
    new THREE.Vector2(0.22, 0.74),
  ];
  const jarGeo = new THREE.LatheGeometry(jarProfile, 12);
  for (const [jx, jz, sc] of [[-5.6, -0.35, 1.0], [-4.9, -0.55, 0.82], [-3.85, -3.9, 0.92]]) {
    const jar = createToonMesh(jarGeo, jarMat, { outline: 0.014 });
    jar.position.set(jx, 0.06, jz);
    jar.scale.setScalar(sc);
    underGroup.add(jar);
  }

  // Wooden crates
  for (const [cx, cz, ry] of [[-9.6, -0.25, 0.14], [-8.85, -0.42, -0.18], [-3.95, -2.15, 0.22]]) {
    const crate = createToonMesh(new THREE.BoxGeometry(0.68, 0.46, 0.52), crateMat, { outline: 0.014 });
    crate.position.set(cx, 0.3, cz);
    crate.rotation.y = ry;
    underGroup.add(crate);
  }

  // Old stacked terracotta flowerpots
  const potGeo = new THREE.CylinderGeometry(0.17, 0.11, 0.22, 10);
  for (const [px, py, pz, rx] of [
    [-6.35, 0.18, -0.1, 0],
    [-6.35, 0.36, -0.1, 0.08],
    [-6.05, 0.16, 0.1, 1.48], // Tipped pot
    [-4.1, 0.18, -0.5, 0],
    [-4.1, 0.36, -0.5, -0.06],
  ]) {
    const pot = createToonMesh(potGeo, potMat, { outline: 0.01 });
    pot.position.set(px, py, pz);
    pot.rotation.x = rx;
    underGroup.add(pot);
  }

  root.add(underGroup);
  scene.add(root);

  return {
    root,
    pondCutMinX,
    pondCutMaxX,
  };
}
