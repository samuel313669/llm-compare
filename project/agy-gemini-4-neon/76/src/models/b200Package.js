/**
 * 模型集 1：NVIDIA B200 完整芯片封装与微尺度计算生态
 * 包含：
 * - 5 层可垂直拆解的实体封装（BGA 焊球阵 / 有机基板 + 144 颗贴片电容 / CoWoS-L 中介层与 LSI 硅桥 / 双晶粒 + 8 座叠层 HBM3e / 精密拉丝钛金属加强框）
 * - 双晶粒 NV-HBI 跨缝流光桥
 * - HBM → 中介层 → L2 缓存 → SM 计算阵列真实路径三维数据光河（第 3 章）
 * - 1600 枚并行微片群体计算阵列与任务棱柱拆解（第 2 章）
 * - 自计算单元内部展开的三维张量经纬织机与多层 Transformer 推理光塔（第 5 章）
 */
import * as THREE from 'three';
import { createSiliconDieMaterial, createSculpturalMaterial, createFlowLineMaterial } from '../shaders.js';
import { clamp, lerp, smoothstep } from '../config.js';

export function createB200Package({ textures, clipUniforms }) {
  const root = new THREE.Group();
  root.name = 'B200PackageRoot';

  const dieMatLeft = createSiliconDieMaterial(textures.dieFloorplan, false);
  const dieMatRight = createSiliconDieMaterial(textures.dieFloorplan, true);

  const substrateMat = createSculpturalMaterial({
    color: 0xffffff,
    map: textures.substrate,
    roughness: 0.42,
    metalness: 0.35,
    clipUniforms,
  });

  const interposerMat = createSculpturalMaterial({
    color: 0xffffff,
    map: textures.interposer,
    roughness: 0.28,
    metalness: 0.65,
    clipUniforms,
  });

  const titaniumMat = createSculpturalMaterial({
    color: 0xa2aeb7,
    map: textures.brushedMetal,
    roughness: 0.26,
    metalness: 0.88,
    clipUniforms,
  });

  const darkSiliconSideMat = createSculpturalMaterial({
    color: 0x10171d,
    roughness: 0.2,
    metalness: 0.85,
    clipUniforms,
  });

  const goldMat = createSculpturalMaterial({
    color: 0xd9a25f,
    roughness: 0.24,
    metalness: 0.92,
    emissive: 0x3b240b,
    emissiveIntensity: 0.25,
    clipUniforms,
  });

  const hbmWaferMat = createSculpturalMaterial({
    color: 0x182129,
    roughness: 0.22,
    metalness: 0.84,
    clipUniforms,
  });

  const hbmTopMat = createSculpturalMaterial({
    color: 0x222d37,
    map: textures.brushedMetal,
    roughness: 0.28,
    metalness: 0.82,
    clipUniforms,
  });

  // ------------------------------------------------------------------
  // 层次 0：BGA 底部微焊球矩阵（拆解时隐现于基板下方）
  // ------------------------------------------------------------------
  const layerBga = new THREE.Group();
  const bgaCount = 12 * 12;
  const bgaGeo = new THREE.SphereGeometry(0.065, 8, 8);
  const bgaMesh = new THREE.InstancedMesh(bgaGeo, goldMat, bgaCount);
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let gx = 0; gx < 12; gx++) {
    for (let gz = 0; gz < 12; gz++) {
      dummy.position.set((gx - 5.5) * 0.56, -0.22, (gz - 5.5) * 0.56);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      bgaMesh.setMatrixAt(idx++, dummy.matrix);
    }
  }
  bgaMesh.instanceMatrix.needsUpdate = true;
  layerBga.add(bgaMesh);
  root.add(layerBga);

  // ------------------------------------------------------------------
  // 层次 1：BGA 有机基板 + 144 颗环绕金铜 MLCC 去耦电容
  // ------------------------------------------------------------------
  const layerSubstrate = new THREE.Group();
  const subGeo = new THREE.BoxGeometry(7.4, 0.24, 7.4);
  const subMesh = new THREE.Mesh(subGeo, [
    darkSiliconSideMat,
    darkSiliconSideMat,
    substrateMat,
    darkSiliconSideMat,
    darkSiliconSideMat,
    darkSiliconSideMat,
  ]);
  subMesh.position.y = 0;
  layerSubstrate.add(subMesh);

  // 周边精密贴片电容阵（InstancedMesh）
  const capBodyGeo = new THREE.BoxGeometry(0.16, 0.08, 0.085);
  const capPositions = [];
  for (let i = -15; i <= 15; i++) {
    if (Math.abs(i) <= 14) {
      capPositions.push([i * 0.22, 0.16, -3.28, 0]);
      capPositions.push([i * 0.22, 0.16, 3.28, 0]);
    }
    if (Math.abs(i) <= 13) {
      capPositions.push([-3.28, 0.16, i * 0.22, Math.PI * 0.5]);
      capPositions.push([3.28, 0.16, i * 0.22, Math.PI * 0.5]);
    }
  }
  const capInst = new THREE.InstancedMesh(capBodyGeo, goldMat, capPositions.length);
  capPositions.forEach(([cx, cy, cz, rotY], i) => {
    dummy.position.set(cx, cy, cz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    capInst.setMatrixAt(i, dummy.matrix);
  });
  capInst.instanceMatrix.needsUpdate = true;
  layerSubstrate.add(capInst);
  root.add(layerSubstrate);

  // ------------------------------------------------------------------
  // 层次 2：CoWoS-L 硅中介层 + 嵌入式 LSI 硅桥（NV-HBI 与 HBM 桥接块）
  // ------------------------------------------------------------------
  const layerInterposer = new THREE.Group();
  const interpGeo = new THREE.BoxGeometry(5.9, 0.12, 5.2);
  const interpMesh = new THREE.Mesh(interpGeo, [
    goldMat,
    goldMat,
    interposerMat,
    darkSiliconSideMat,
    goldMat,
    goldMat,
  ]);
  interpMesh.position.y = 0.2;
  layerInterposer.add(interpMesh);

  // 中央 3 座 LSI 高速硅桥（嵌于两枚计算晶粒接缝下方）
  for (let b = -1; b <= 1; b++) {
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 1.15), goldMat);
    bridge.position.set(0, 0.275, b * 1.42);
    layerInterposer.add(bridge);
  }
  // 两侧 8 座 HBM LSI 硅桥
  for (let side of [-1, 1]) {
    for (let s = 0; s < 4; s++) {
      const bz = (s - 1.5) * 1.08;
      const hb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.72), goldMat);
      hb.position.set(side * 2.18, 0.27, bz);
      layerInterposer.add(hb);
    }
  }
  root.add(layerInterposer);

  // ------------------------------------------------------------------
  // 层次 3：两枚全光罩 Blackwell 计算晶粒 + 8 座叠层 HBM3e 显存高塔
  // ------------------------------------------------------------------
  const layerSilicon = new THREE.Group();

  // 双晶粒：左 (-1.07), 右 (+1.07)，中央留出清晰可辨的 0.08 接缝
  const dieW = 2.06;
  const dieH = 0.19;
  const dieD = 4.24;
  const dieGeo = new THREE.BoxGeometry(dieW, dieH, dieD);

  const dieLeft = new THREE.Mesh(dieGeo, [
    darkSiliconSideMat,
    darkSiliconSideMat,
    dieMatLeft,
    darkSiliconSideMat,
    darkSiliconSideMat,
    darkSiliconSideMat,
  ]);
  dieLeft.position.set(-1.07, 0.37, 0);
  layerSilicon.add(dieLeft);

  const dieRight = new THREE.Mesh(dieGeo, [
    darkSiliconSideMat,
    darkSiliconSideMat,
    dieMatRight,
    darkSiliconSideMat,
    darkSiliconSideMat,
    darkSiliconSideMat,
  ]);
  dieRight.position.set(1.07, 0.37, 0);
  layerSilicon.add(dieRight);

  // 接缝深处的 NV-HBI 发光流丝（横跨左右晶粒）
  const seamGroup = new THREE.Group();
  const seamFlowMat = createFlowLineMaterial({
    colorA: 0x76e649,
    colorB: 0xf6d5a3,
    speed: 2.2,
    density: 3.0,
    opacity: 0.95,
    additive: true,
  });
  for (let i = 0; i < 18; i++) {
    const z = lerp(-1.88, 1.88, i / 17);
    const dir = i % 2 === 0 ? 1 : -1;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.42 * dir, 0.465, z),
      new THREE.Vector3(0, 0.515 + (i % 3) * 0.012, z),
      new THREE.Vector3(0.42 * dir, 0.465, z),
    ]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.012, 6, false), seamFlowMat);
    seamGroup.add(tube);
  }
  layerSilicon.add(seamGroup);

  // 8 座叠层 HBM3e 显存高塔（左 4 右 4，每座可见 5 层微晶片叠层 + 垂直 TSV 光柱）
  const hbmGroup = new THREE.Group();
  const hbmAnchors = [];
  const tsvGlowMat = createFlowLineMaterial({
    colorA: 0x76e649,
    colorB: 0x48b8d8,
    speed: 1.8,
    density: 2.5,
    opacity: 0.85,
    additive: true,
  });

  for (const side of [-1, 1]) {
    for (let s = 0; s < 4; s++) {
      const hx = side * 2.54;
      const hz = (s - 1.5) * 1.07;
      const stack = new THREE.Group();
      stack.position.set(hx, 0.28, hz);

      // 5 层精密硅片叠层（层次分明，斜视可见微缝）
      for (let layer = 0; layer < 5; layer++) {
        const slice = new THREE.Mesh(
          new THREE.BoxGeometry(0.62 - layer * 0.008, 0.036, 0.86 - layer * 0.008),
          layer === 4 ? hbmTopMat : hbmWaferMat,
        );
        slice.position.y = 0.024 + layer * 0.044;
        stack.add(slice);
      }

      // 面向计算晶粒侧的发光 TSV 微柱条
      const tsvCurve = new THREE.LineCurve3(
        new THREE.Vector3(-side * 0.315, 0.0, 0),
        new THREE.Vector3(-side * 0.315, 0.23, 0),
      );
      const tsvStrip = new THREE.Mesh(new THREE.TubeGeometry(tsvCurve, 8, 0.016, 6, false), tsvGlowMat);
      stack.add(tsvStrip);

      // 顶面装饰金边细线
      const capTrim = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.008, 0.78), goldMat);
      capTrim.position.y = 0.225;
      stack.add(capTrim);

      hbmGroup.add(stack);
      hbmAnchors.push(new THREE.Vector3(hx, 0.5, hz));
    }
  }
  layerSilicon.add(hbmGroup);
  root.add(layerSilicon);

  // ------------------------------------------------------------------
  // 层次 4：精密拉丝钛金属加强框（镂空画框式散热外环，可向上悬升拆解）
  // ------------------------------------------------------------------
  const layerFrame = new THREE.Group();
  const barThickness = 0.56;
  const barH = 0.22;
  const outerW = 7.12;
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(outerW, barH, barThickness), titaniumMat);
  topBar.position.set(0, 0.44, -(outerW - barThickness) * 0.5);
  const botBar = topBar.clone();
  botBar.position.z = (outerW - barThickness) * 0.5;
  const leftBar = new THREE.Mesh(new THREE.BoxGeometry(barThickness, barH, outerW - barThickness * 2), titaniumMat);
  leftBar.position.set(-(outerW - barThickness) * 0.5, 0.44, 0);
  const rightBar = leftBar.clone();
  rightBar.position.x = (outerW - barThickness) * 0.5;
  layerFrame.add(topBar, botBar, leftBar, rightBar);

  // 四角精密内六角钛金锁钉
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 6), goldMat);
      bolt.position.set(sx * 3.24, 0.56, sz * 3.24);
      layerFrame.add(bolt);
    }
  }
  root.add(layerFrame);

  // ------------------------------------------------------------------
  // 第 3 章：HBM3e → 中介层 → L2 缓存 → SM 计算单元真实结构数据光河
  // ------------------------------------------------------------------
  const dataFlowGroup = new THREE.Group();
  const outboundFlowMat = createFlowLineMaterial({
    colorA: 0x76e649,
    colorB: 0xd9a25f,
    speed: 1.6,
    density: 3.5,
    opacity: 0.92,
    additive: true,
  });
  const returnFlowMat = createFlowLineMaterial({
    colorA: 0xf6d5a3,
    colorB: 0x48b8d8,
    speed: -1.45,
    density: 3.0,
    opacity: 0.78,
    additive: true,
  });

  // 为 8 座 HBM 分别构建“HBM 垂直涌出 -> 中介层潜行 -> 爬升入晶粒 L2 脊柱 -> 分支至 SM 阵列”的真实三维管路
  for (const side of [-1, 1]) {
    for (let s = 0; s < 4; s++) {
      const hz = (s - 1.5) * 1.07;
      for (let lane = -1; lane <= 1; lane++) {
        const zOff = hz + lane * 0.22;
        const smTargetZ = zOff * 0.85 + (lane === 0 ? 0 : Math.sign(zOff) * 0.28);
        const smTargetX = side * (0.55 + Math.abs(lane) * 0.42);
        const pts = [
          new THREE.Vector3(side * 2.54, 0.52, zOff),
          new THREE.Vector3(side * 2.28, 0.50, zOff),
          new THREE.Vector3(side * 2.20, 0.29, zOff), // 落入 CoWoS-L 中介层通道
          new THREE.Vector3(side * 1.98, 0.29, zOff),
          new THREE.Vector3(side * 1.88, 0.49, zOff * 0.7), // 汇入晶粒外缘内存控制器
          new THREE.Vector3(side * 1.25, 0.51, zOff * 0.16), // 汇聚至中央 L2 缓存总干道
          new THREE.Vector3(smTargetX, 0.52, smTargetZ), // 分发至具体 SM 计算街区
        ];
        const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.18);
        const mat = lane === 0 ? outboundFlowMat : returnFlowMat;
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, lane === 0 ? 0.018 : 0.012, 6, false), mat);
        dataFlowGroup.add(tube);
      }
    }
  }
  layerSilicon.add(dataFlowGroup);

  // ------------------------------------------------------------------
  // 第 2 章：尺度坠入 · 1600 枚并行微片群体计算阵列 + 任务棱柱拆解
  // ------------------------------------------------------------------
  const swarmGroup = new THREE.Group();
  // 锚定在左晶粒上方一个完整 GPC/SM 大区（使尺度推近时平滑承接实体晶粒表面）
  const SWARM_CENTER = new THREE.Vector3(-1.07, 0.49, -0.82);
  swarmGroup.position.copy(SWARM_CENTER);

  // 完整输入任务水晶棱柱（推近时到达晶粒上方并裂解成千百微片）
  const taskPrismMat = new THREE.MeshStandardMaterial({
    color: 0xb6ff88,
    emissive: 0x76e649,
    emissiveIntensity: 0.9,
    roughness: 0.12,
    metalness: 0.6,
    transparent: true,
    opacity: 0.85,
  });
  const taskPrism = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), taskPrismMat);
  taskPrism.position.set(0, 0.55, 0);
  swarmGroup.add(taskPrism);

  // 40 × 40 = 1600 枚实例化计算微片
  const GRID_N = 40;
  const SWARM_COUNT = GRID_N * GRID_N;
  const shardGeo = new THREE.BoxGeometry(0.026, 0.014, 0.026);
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0xd9a25f,
    emissive: 0x76e649,
    emissiveIntensity: 0.8,
    roughness: 0.25,
    metalness: 0.72,
    transparent: true,
    opacity: 0.95,
  });
  const swarmMesh = new THREE.InstancedMesh(shardGeo, shardMat, SWARM_COUNT);
  const shardCoords = [];
  const baseColor = new THREE.Color();
  for (let i = 0; i < SWARM_COUNT; i++) {
    const gx = i % GRID_N;
    const gz = Math.floor(i / GRID_N);
    // 按 4x4 SM 街区留出微小街道间隔，贴合晶粒物理版图
    const bx = (gx - GRID_N * 0.5 + 0.5) * 0.036 + Math.floor(gx / 8 - 2) * 0.022;
    const bz = (gz - GRID_N * 0.5 + 0.5) * 0.036 + Math.floor(gz / 8 - 2) * 0.022;
    const dist = Math.hypot(bx, bz);
    const angle = Math.atan2(bz, bx);
    shardCoords.push({ bx, bz, dist, angle, phase: (gx * 0.37 + gz * 0.53) });
    baseColor.setHSL(0.27 + (gx / GRID_N) * 0.06, 0.75, 0.52);
    swarmMesh.setColorAt(i, baseColor);
  }
  if (swarmMesh.instanceColor) swarmMesh.instanceColor.needsUpdate = true;
  swarmGroup.add(swarmMesh);
  layerSilicon.add(swarmGroup);

  // ------------------------------------------------------------------
  // 第 5 章：自计算核心展开的三维张量经纬织机 + 多层 AI 推理光塔
  // ------------------------------------------------------------------
  const tensorGroup = new THREE.Group();
  const TENSOR_CENTER = new THREE.Vector3(-1.07, 0.48, 0.84);
  tensorGroup.position.copy(TENSOR_CENTER);

  // 经纬线织机（12 根翡翠经线 + 12 根熔金纬线 + 144 个交点干涉火花）
  const loomGroup = new THREE.Group();
  const warpMat = createFlowLineMaterial({
    colorA: 0x76e649,
    colorB: 0xb6ff88,
    speed: 2.0,
    density: 3.0,
    opacity: 0.9,
    additive: true,
  });
  const weftMat = createFlowLineMaterial({
    colorA: 0xd9a25f,
    colorB: 0xf6d5a3,
    speed: 1.75,
    density: 3.0,
    opacity: 0.9,
    additive: true,
  });

  const LOOM_N = 12;
  const LOOM_SPAN = 1.48;
  const warpLines = [];
  const weftLines = [];
  for (let i = 0; i < LOOM_N; i++) {
    const off = lerp(-LOOM_SPAN * 0.5, LOOM_SPAN * 0.5, i / (LOOM_N - 1));
    const wCurve = new THREE.LineCurve3(
      new THREE.Vector3(-LOOM_SPAN * 0.56, 0, off),
      new THREE.Vector3(LOOM_SPAN * 0.56, 0, off),
    );
    const wMesh = new THREE.Mesh(new THREE.TubeGeometry(wCurve, 12, 0.0065, 5, false), warpMat);
    loomGroup.add(wMesh);
    warpLines.push({ mesh: wMesh, off, i });

    const fCurve = new THREE.LineCurve3(
      new THREE.Vector3(off, 0, -LOOM_SPAN * 0.56),
      new THREE.Vector3(off, 0, LOOM_SPAN * 0.56),
    );
    const fMesh = new THREE.Mesh(new THREE.TubeGeometry(fCurve, 12, 0.0065, 5, false), weftMat);
    loomGroup.add(fMesh);
    weftLines.push({ mesh: fMesh, off, i });
  }

  // 144 个矩阵乘加交汇点（InstancedMesh）
  const nodeGeo = new THREE.OctahedronGeometry(0.022, 0);
  const nodeMat = new THREE.MeshBasicMaterial({
    color: 0xf3f9e8,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const loomNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, LOOM_N * LOOM_N);
  loomGroup.add(loomNodes);
  tensorGroup.add(loomGroup);

  // 多层 Transformer 推理光塔（6 层半透明运算平台 + 层间注意力连线 + 上行词元光梭）
  const inferGroup = new THREE.Group();
  const LAYER_COUNT = 6;
  const layerDecks = [];
  const deckEdgeMat = new THREE.LineBasicMaterial({
    color: 0xd9a25f,
    transparent: true,
    opacity: 0.55,
  });
  const deckFillMat = new THREE.MeshBasicMaterial({
    color: 0x10221c,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (let l = 0; l < LAYER_COUNT; l++) {
    const deck = new THREE.Group();
    const size = 1.12 - l * 0.06;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(size, size), deckFillMat);
    plane.rotation.x = -Math.PI * 0.5;
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(size, 0.012, size)),
      deckEdgeMat,
    );
    deck.add(plane, edges);
    deck.position.y = 0.28 + l * 0.28;
    inferGroup.add(deck);
    layerDecks.push(deck);
  }

  // 层间自注意力星座弧线
  const attnFlowMat = createFlowLineMaterial({
    colorA: 0x76e649,
    colorB: 0xf6d5a3,
    speed: 2.3,
    density: 2.0,
    opacity: 0.85,
    additive: true,
  });
  for (let l = 0; l < LAYER_COUNT - 1; l++) {
    const y0 = 0.28 + l * 0.28;
    const y1 = y0 + 0.28;
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * Math.PI * 2 + l * 0.45;
      const a1 = ((k + 2) / 6) * Math.PI * 2 + l * 0.45;
      const r0 = 0.42 - l * 0.025;
      const r1 = 0.40 - l * 0.025;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(Math.cos(a0) * r0, y0, Math.sin(a0) * r0),
        new THREE.Vector3(Math.cos((a0 + a1) * 0.5) * (r0 * 0.45), (y0 + y1) * 0.5, Math.sin((a0 + a1) * 0.5) * (r0 * 0.45)),
        new THREE.Vector3(Math.cos(a1) * r1, y1, Math.sin(a1) * r1),
      );
      const arc = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.006, 5, false), attnFlowMat);
      inferGroup.add(arc);
    }
  }

  // 8 枚立体词元光棱，沿推理塔向上穿行运算
  const tokenMeshes = [];
  const tokenGeo = new THREE.OctahedronGeometry(0.036, 0);
  for (let t = 0; t < 8; t++) {
    const tm = new THREE.Mesh(
      tokenGeo,
      new THREE.MeshBasicMaterial({
        color: t % 2 === 0 ? 0xa6ff68 : 0xf6d5a3,
        transparent: true,
        opacity: 0.95,
      }),
    );
    inferGroup.add(tm);
    tokenMeshes.push(tm);
  }
  tensorGroup.add(inferGroup);
  layerSilicon.add(tensorGroup);

  // ------------------------------------------------------------------
  // 帧更新方法：全部严格由确定性 (state, time) 驱动
  // ------------------------------------------------------------------
  function update({
    time,
    explode = 0,
    nightCity = 0,
    saturation = 0.85,
    seamPulse = 0.55,
    swarmProgress = 0,
    swarmVisible = 0,
    dataFlowVisible = 0,
    loomUnfold = 0,
    inferProgress = 0,
    inferSeedHue = 0,
    viewMode = 0,
    clipActive = 0,
    clipX = 12,
    cursorWorld = null,
    cursorActive = 0,
    opacity = 1,
  }) {
    root.visible = opacity > 0.01;
    if (!root.visible) return;

    // 1) 五层垂直拆解动画（每层高度按真实物理次序优雅展开）
    const ex = clamp(explode, 0, 1);
    layerBga.position.y = -0.68 * ex;
    layerBga.visible = ex > 0.02;
    layerSubstrate.position.y = -0.26 * ex;
    layerInterposer.position.y = 0.36 * ex;
    layerSilicon.position.y = 1.04 * ex;
    layerFrame.position.y = 1.88 * ex;

    // 2) 更新双晶粒薄膜干涉与夜城/饥渴/剖切着色器
    for (const mat of [dieMatLeft, dieMatRight]) {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uNightCity.value = nightCity;
      mat.uniforms.uSaturation.value = saturation;
      mat.uniforms.uSeamPulse.value = seamPulse;
      mat.uniforms.uSwarmEnergy.value = swarmVisible;
      mat.uniforms.uViewMode.value = viewMode;
      mat.uniforms.uClipActive.value = clipActive;
      mat.uniforms.uClipX.value = clipX;
      mat.uniforms.uOpacity.value = opacity;
      mat.uniforms.uCursorActive.value = cursorActive;
      if (cursorWorld) mat.uniforms.uCursorWorld.value.copy(cursorWorld);
    }

    // 3) 接缝 NV-HBI 与 HBM TSV 流光
    seamFlowMat.uniforms.uTime.value = time;
    seamFlowMat.uniforms.uIntensity.value = (0.35 + seamPulse * 1.15) * opacity;
    tsvGlowMat.uniforms.uTime.value = time;
    tsvGlowMat.uniforms.uIntensity.value = (0.25 + saturation * 0.95) * opacity;

    // 4) 第 3 章数据光河（速度与光强直接反映饥渴 vs 满载状态）
    dataFlowGroup.visible = dataFlowVisible > 0.01;
    if (dataFlowGroup.visible) {
      outboundFlowMat.uniforms.uTime.value = time * (0.35 + saturation * 1.15);
      outboundFlowMat.uniforms.uIntensity.value = dataFlowVisible * (0.14 + saturation * 1.25) * opacity;
      returnFlowMat.uniforms.uTime.value = time * (0.35 + saturation * 1.05);
      returnFlowMat.uniforms.uIntensity.value = dataFlowVisible * (0.08 + saturation * 1.1) * opacity;
    }

    // 5) 第 2 章千核织群：完整棱柱裂解为 1600 枚微片奔赴阵列并行运算
    swarmGroup.visible = swarmVisible > 0.01;
    if (swarmGroup.visible) {
      const split = smoothstep(0.08, 0.42, swarmProgress);
      const computeWave = smoothstep(0.32, 0.88, swarmProgress);
      const regroup = smoothstep(0.84, 1.0, swarmProgress);

      // 棱柱在裂解前清晰悬停旋转，裂解时迅速收束消隐
      const prismScale = (1.0 - split * 0.95) * swarmVisible;
      taskPrism.visible = prismScale > 0.02;
      taskPrism.scale.setScalar(Math.max(0.001, prismScale));
      taskPrism.position.y = lerp(0.58, 0.08, split);
      taskPrism.rotation.set(time * 0.7, time * 1.1, time * 0.4);

      const cxLocal = cursorWorld ? cursorWorld.x - SWARM_CENTER.x : 0;
      const czLocal = cursorWorld ? cursorWorld.z - SWARM_CENTER.z : 0;

      for (let i = 0; i < SWARM_COUNT; i++) {
        const sc = shardCoords[i];
        // 从中心棱柱向外呈波阵面放射部署至各 SM 坐标
        const delay = clamp((sc.dist / 1.05) * 0.35, 0, 0.35);
        const deploy = smoothstep(delay, delay + 0.35, split) * (1.0 - regroup * 0.65);

        const px = sc.bx * deploy;
        const pz = sc.bz * deploy;
        const arcY = Math.sin(deploy * Math.PI) * (0.28 + sc.dist * 0.22);
        const ripple = Math.sin(sc.dist * 14.0 - time * 5.2 + sc.phase) * 0.042 * computeWave;

        // 光标经过时唤起微片磁吸起伏
        let cursorLift = 0;
        if (cursorActive > 0.05) {
          const cd = Math.hypot(px - cxLocal, pz - czLocal);
          cursorLift = Math.exp(-cd * cd * 14.0) * 0.16 * cursorActive;
        }

        dummy.position.set(px, 0.02 + arcY + ripple + cursorLift, pz);
        const spin = computeWave * (time * 2.2 + sc.phase);
        dummy.rotation.set(spin * 0.4, spin, 0);
        const s = (0.35 + 0.85 * deploy) * swarmVisible * (0.85 + 0.35 * Math.sin(time * 4.0 + sc.phase));
        dummy.scale.set(s, s * (1.0 + Math.abs(ripple) * 14.0), s);
        dummy.updateMatrix();
        swarmMesh.setMatrixAt(i, dummy.matrix);
      }
      swarmMesh.instanceMatrix.needsUpdate = true;
      shardMat.opacity = clamp(swarmVisible * 0.95, 0, 1);
    }

    // 6) 第 5 章张量经纬织机与 AI 推理光塔
    tensorGroup.visible = loomUnfold > 0.01;
    if (tensorGroup.visible) {
      const unfold = smoothstep(0.0, 0.35, loomUnfold);
      const foldBack = 1.0 - smoothstep(0.86, 1.0, loomUnfold);
      const activeScale = unfold * foldBack;

      loomGroup.position.y = 0.05 + activeScale * 0.16;
      loomGroup.scale.setScalar(Math.max(0.001, activeScale));

      warpMat.uniforms.uTime.value = time;
      warpMat.uniforms.uIntensity.value = activeScale * 1.15 * opacity;
      weftMat.uniforms.uTime.value = time * 1.1;
      weftMat.uniforms.uIntensity.value = activeScale * 1.15 * opacity;

      // 动态更新经纬线起伏波浪与 144 个矩阵乘加交汇火花
      const hueColor = new THREE.Color().setHSL(0.28 + inferSeedHue, 0.82, 0.68);
      nodeMat.color.copy(hueColor);
      nodeMat.opacity = activeScale * 0.92 * opacity;

      let nIdx = 0;
      for (let ix = 0; ix < LOOM_N; ix++) {
        const wx = lerp(-LOOM_SPAN * 0.5, LOOM_SPAN * 0.5, ix / (LOOM_N - 1));
        warpLines[ix].mesh.position.y = Math.sin(time * 2.4 + ix * 0.55) * 0.032 * activeScale;
        weftLines[ix].mesh.position.y = Math.cos(time * 2.1 + ix * 0.55) * 0.032 * activeScale;

        for (let iz = 0; iz < LOOM_N; iz++) {
          const wz = lerp(-LOOM_SPAN * 0.5, LOOM_SPAN * 0.5, iz / (LOOM_N - 1));
          const wave = Math.sin(wx * 4.2 - time * 3.1) * Math.cos(wz * 4.2 - time * 2.6);
          const spark = smoothstep(-0.2, 0.95, wave);
          dummy.position.set(wx, wave * 0.085 * activeScale, wz);
          dummy.rotation.set(time + ix * 0.2, time * 1.2 + iz * 0.2, 0);
          dummy.scale.setScalar((0.35 + spark * 1.35) * activeScale);
          dummy.updateMatrix();
          loomNodes.setMatrixAt(nIdx++, dummy.matrix);
        }
      }
      loomNodes.instanceMatrix.needsUpdate = true;

      // Transformer 多层推理光塔随 inferProgress 逐层点亮
      const inferVis = smoothstep(0.05, 0.22, inferProgress) * foldBack;
      inferGroup.visible = inferVis > 0.01;
      if (inferGroup.visible) {
        deckEdgeMat.opacity = inferVis * 0.58;
        deckFillMat.opacity = inferVis * 0.22;
        attnFlowMat.uniforms.uTime.value = time;
        attnFlowMat.uniforms.uIntensity.value = inferVis * 1.15 * opacity;

        for (let l = 0; l < LAYER_COUNT; l++) {
          const lRise = smoothstep(l * 0.08, l * 0.08 + 0.26, inferProgress);
          layerDecks[l].scale.setScalar(Math.max(0.001, lRise * foldBack));
          layerDecks[l].rotation.y = time * 0.14 * (l % 2 === 0 ? 1 : -1);
        }

        // 8 枚词元棱柱自底向上穿过 6 层注意力网络并在顶端汇聚成光冠
        for (let t = 0; t < tokenMeshes.length; t++) {
          const phase = clamp((inferProgress - 0.08 - t * 0.025) / 0.65, 0, 1);
          const angle = (t / tokenMeshes.length) * Math.PI * 2 + phase * Math.PI * 2.4 + time * 0.6;
          const radius = lerp(0.56, 0.18, smoothstep(0.0, 0.9, phase));
          const y = lerp(0.12, 1.88, phase);
          tokenMeshes[t].position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
          tokenMeshes[t].rotation.set(time * 1.8, time * 2.2, 0);
          tokenMeshes[t].scale.setScalar(Math.max(0.001, inferVis * (0.7 + 0.5 * Math.sin(phase * Math.PI))));
        }
      }
    }
  }

  /**
   * 导出关键三维锚点，供 SVG 测绘平面层实时投影对齐
   */
  function getAnchors() {
    root.updateMatrixWorld(true);
    const toWorld = (x, y, z, targetGroup = root) =>
      new THREE.Vector3(x, y, z).applyMatrix4(targetGroup.matrixWorld);

    return {
      corners: [
        toWorld(-3.7, 0.35, -3.7, layerSubstrate),
        toWorld(3.7, 0.35, -3.7, layerSubstrate),
        toWorld(3.7, 0.35, 3.7, layerSubstrate),
        toWorld(-3.7, 0.35, 3.7, layerSubstrate),
      ],
      seamTop: toWorld(0, 0.48, -2.12, layerSilicon),
      seamBottom: toWorld(0, 0.48, 2.12, layerSilicon),
      dieLeftCenter: toWorld(-1.07, 0.48, 0, layerSilicon),
      dieRightCenter: toWorld(1.07, 0.48, 0, layerSilicon),
      layers: [
        toWorld(3.7, 0.44, 0, layerFrame),
        toWorld(2.9, 0.42, 0, layerSilicon),
        toWorld(2.95, 0.2, 0, layerInterposer),
        toWorld(3.7, 0.0, 0, layerSubstrate),
      ],
      hbmLeft: toWorld(-2.54, 0.5, 0, layerSilicon),
      hbmRight: toWorld(2.54, 0.5, 0, layerSilicon),
      swarmCenter: toWorld(SWARM_CENTER.x, SWARM_CENTER.y, SWARM_CENTER.z, layerSilicon),
      tensorBase: toWorld(TENSOR_CENTER.x, TENSOR_CENTER.y + 0.1, TENSOR_CENTER.z, layerSilicon),
      tensorCrown: toWorld(TENSOR_CENTER.x, TENSOR_CENTER.y + 1.95, TENSOR_CENTER.z, layerSilicon),
    };
  }

  return { root, update, getAnchors };
}
