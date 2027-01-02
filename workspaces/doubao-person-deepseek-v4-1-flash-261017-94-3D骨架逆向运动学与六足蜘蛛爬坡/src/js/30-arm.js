/* ==================== 30-arm.js · 模式二：6 关节工业机械臂 IK 目标追踪 ==================== */
const ARM_BASE_Y = 0.46;
const ARM_SHOULDER = new THREE.Vector3(0, 0.68, 0);
const ARM_MAX_REACH = 2.1;
const ARM_MIN_Y = 0.12;
const ARM_MIN_R = 0.46; // 基座立柱禁区半径：目标球不进入底座轴线附近（真实机械臂的基座盲区）
const ARM_TARGET_HOME = new THREE.Vector3(1.1, 1.65, 1.2);
const ARM_HOME_POSE = { y: -0.75, z2: 0.85, z3: -1.25, x4: 0, z5: 0.6, x6: 0 };

/* 6 个关节定义（局部 +X 为机械臂延伸方向；J1 绕 Y，J2/J3/J5 绕 Z 俯仰，J4/J6 绕 X 自转） */
const ARM_JOINT_DEFS = [
  { name: 'J1 底座回转', axis: 'y', min: -Math.PI, max: Math.PI },
  { name: 'J2 肩部俯仰', axis: 'z', min: -0.7, max: 2.42 },
  { name: 'J3 肘部俯仰', axis: 'z', min: -2.65, max: 0.65 },
  // J4 / J6 为绕小臂 / 工具自转轴的回转关节，末端点位于其转轴上，对末端位置无梯度，不参与 CCD 位置求解
  { name: 'J4 腕部自转', axis: 'x', min: -2.8, max: 2.8, passive: true },
  { name: 'J5 腕部俯仰', axis: 'z', min: -2.25, max: 2.25 },
  { name: 'J6 末端自转', axis: 'x', min: -2.9, max: 2.9, passive: true },
];

/* 轨迹定义 */
const ARM_PICK_A = new THREE.Vector3(0.95, 0, 0.55); // 抓取点（台面上的货箱）
const ARM_PICK_B = new THREE.Vector3(-0.62, 0, 0.72); // 投放点
const ARM_PICK_SEGS = [
  { p: [0.8, 1.6, 0.6], grip: 1, dur: 0.65, action: 'resetCargo' },
  { p: [0.95, 0.66, 0.55], grip: 1, dur: 0.6 },
  { p: [0.95, 0.115, 0.55], grip: 1, dur: 0.5 },
  { p: [0.95, 0.115, 0.55], grip: 0, dur: 0.4, action: 'grab' },
  { p: [0.95, 1.25, 0.55], grip: 0, dur: 0.55 },
  { p: [-0.62, 1.28, 0.72], grip: 0, dur: 0.85 },
  { p: [-0.62, 0.115, 0.72], grip: 0, dur: 0.55 },
  { p: [-0.62, 0.115, 0.72], grip: 1, dur: 0.4, action: 'drop' },
  { p: [-0.62, 1.05, 0.72], grip: 1, dur: 0.5 },
  { p: [0.8, 1.6, 0.6], grip: 1, dur: 0.7 },
];

const ARM = {
  root: null,
  stage: null,
  joints: [], // 6 个 Group
  tip: null,
  fingerL: null,
  fingerR: null,
  targetGroup: null,
  targetHit: null,
  trailLine: null,
  trailPos: null,
  trailCol: null,
  trailPts: [],
  trailMax: 240,
  debug: null,
  // 状态
  target: ARM_TARGET_HOME.clone(),
  targetGoal: ARM_TARGET_HOME.clone(),
  tipWorld: new THREE.Vector3(),
  err: 0,
  iters: 0,
  traj: 'drag',
  speed: 1.0,
  time: 0,
  gripOpen: 1,
  gripGoal: 1,
  cargo: null,
  cargoState: 'padA',
  pickIdx: 0,
  pickT: 0,
  dragging: false,
  dragOffset: new THREE.Vector3(),
  dragPlane: new THREE.Plane(),
  focus: new THREE.Vector3(0.2, 1.3, 0.25),
  lastSync: { x: 999, y: 999, z: 999 },
};

const _armV1 = new THREE.Vector3();
const _armV2 = new THREE.Vector3();
const _armV3 = new THREE.Vector3();
const _armTip = new THREE.Vector3();
const _armJ = new THREE.Vector3();
const _armAxis = new THREE.Vector3();
const _armCross = new THREE.Vector3();
const _armQ = new THREE.Quaternion();
const _armQ2 = new THREE.Quaternion();
const _armNdc = new THREE.Vector2();
const _armRay = new THREE.Raycaster();
const _armPlaneN = new THREE.Vector3();
const _armClampV = new THREE.Vector3();
const _armDragV = new THREE.Vector3();
const _armDBG = {
  dots: [],
  line: null,
  reticle: null,
  dropLine: null,
};

/* ---------- 阶段舞台（平台 / 网格 / 基座 / 抓取工位） ---------- */
function buildArmStage() {
  const g = new THREE.Group();
  g.name = 'armStage';
  // 深色底面 + 空间网格
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x050b14, roughness: 0.95, metalness: 0.04 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(70, 64), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  floor.receiveShadow = true;
  g.add(floor);

  const grid = new THREE.GridHelper(140, 70, 0x3f86b8, 0x1b415c);
  grid.position.y = -0.008;
  grid.material.transparent = true;
  grid.material.opacity = 0.24;
  grid.material.depthWrite = false;
  g.add(grid);

  // 主圆台（低金属度、较高粗糙度，避免大面积高光）
  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(4.3, 4.46, 0.16, 64),
    new THREE.MeshStandardMaterial({ color: 0x14212e, metalness: 0.06, roughness: 0.86 })
  );
  platform.position.y = -0.08;
  platform.receiveShadow = true;
  platform.castShadow = true;
  g.add(platform);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(4.32, 0.022, 8, 96),
    new THREE.MeshBasicMaterial({ color: 0x3fdcff, transparent: true, opacity: 0.55 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.012;
  g.add(rim);

  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(2.55, 2.585, 80),
    new THREE.MeshBasicMaterial({ color: 0x3fdcff, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.008;
  g.add(innerRing);

  const pgrid = new THREE.GridHelper(8.4, 14, 0x3c7ba8, 0x224660);
  pgrid.position.y = 0.006;
  pgrid.material.transparent = true;
  pgrid.material.opacity = 0.3;
  pgrid.material.depthWrite = false;
  g.add(pgrid);

  // 机械臂固定基座
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.66, 0.34, 36), new THREE.MeshStandardMaterial({ color: 0x263441, metalness: 0.18, roughness: 0.62 }));
  ped.position.y = 0.17;
  ped.castShadow = true;
  ped.receiveShadow = true;
  g.add(ped);
  const pedTop = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.46, 0.12, 36), MAT.robotGray);
  pedTop.position.y = 0.4;
  pedTop.castShadow = true;
  g.add(pedTop);
  const pedRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.02, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.7 }));
  pedRing.rotation.x = Math.PI / 2;
  pedRing.position.y = 0.015;
  g.add(pedRing);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 6), MAT.steel);
    bolt.position.set(Math.cos(a) * 0.56, 0.025, Math.sin(a) * 0.56);
    g.add(bolt);
  }

  // 抓取工位标记（A=青色，B=琥珀色）
  const padMatA = new THREE.MeshBasicMaterial({ color: 0x3fdcff, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
  const padA = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.25, 40), padMatA);
  padA.rotation.x = -Math.PI / 2;
  padA.position.set(ARM_PICK_A.x, 0.012, ARM_PICK_A.z);
  g.add(padA);
  const padMatB = new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
  const padB = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.25, 40), padMatB);
  padB.rotation.x = -Math.PI / 2;
  padB.position.set(ARM_PICK_B.x, 0.012, ARM_PICK_B.z);
  g.add(padB);

  // 模式二专属补光：冷色正面补光 + 跟随目标球的青色点光（仅 stage 可见时生效）
  const fill = new THREE.DirectionalLight(0xbdd8ff, 0.95);
  fill.position.set(-5.5, 4.5, 6.5);
  g.add(fill);
  g.add(fill.target);
  const tgtLight = new THREE.PointLight(0x46e0ff, 5.5, 6.0, 2);
  tgtLight.position.set(ARM_TARGET_HOME.x, ARM_TARGET_HOME.y, ARM_TARGET_HOME.z);
  g.add(tgtLight);
  ARM.targetLight = tgtLight;

  // 工位标签光柱
  for (const [pt, col] of [
    [ARM_PICK_A, 0x3fdcff],
    [ARM_PICK_B, 0xffb020],
  ]) {
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.9, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    beam.position.set(pt.x, 0.46, pt.z);
    g.add(beam);
  }
  return g;
}

/* ---------- 6 轴机械臂几何建模 ---------- */
function buildArmModel(root) {
  // J1 底座回转
  const j1 = new THREE.Group();
  j1.position.set(0, ARM_BASE_Y, 0);
  j1.name = 'armJ1';
  root.add(j1);
  addMesh(j1, new THREE.CylinderGeometry(0.3, 0.35, 0.16, 32), MAT.robotGray, { pos: [0, 0.03, 0] });
  addMesh(j1, new THREE.CylinderGeometry(0.325, 0.325, 0.055, 32), MAT.robotYellow, { pos: [0, 0.115, 0] });
  addMesh(j1, new THREE.TorusGeometry(0.33, 0.016, 8, 36), MAT.cyanGlow, { pos: [0, 0.145, 0], rot: [Math.PI / 2, 0, 0], cast: false });
  for (const side of [-1, 1]) {
    addMesh(j1, rbox(0.38, 0.27, 0.08, 0.04, 3), MAT.robotGray, { pos: [-0.02, 0.21, side * 0.17] });
    addMesh(j1, new THREE.CylinderGeometry(0.088, 0.088, 0.035, 18), MAT.robotYellow, { pos: [0, 0.22, side * 0.218], rot: [Math.PI / 2, 0, 0] });
  }
  // 尾部配重
  addMesh(j1, rbox(0.28, 0.2, 0.24, 0.055, 3), MAT.robotGray, { pos: [-0.34, 0.15, 0] });
  addMesh(j1, rbox(0.09, 0.075, 0.25, 0.025, 2), MAT.robotYellow, { pos: [-0.465, 0.15, 0] });
  addMesh(j1, rbox(0.012, 0.05, 0.12, 0.004, 1), MAT.cyanGlow, { pos: [-0.515, 0.15, 0], cast: false });

  // J2 肩部俯仰
  const j2 = new THREE.Group();
  j2.position.set(0, 0.22, 0);
  j2.name = 'armJ2';
  j1.add(j2);
  addMesh(j2, new THREE.CylinderGeometry(0.145, 0.145, 0.29, 26), MAT.robotGray, { rot: [Math.PI / 2, 0, 0] });
  for (const side of [-1, 1]) {
    addMesh(j2, new THREE.TorusGeometry(0.118, 0.02, 8, 26), MAT.robotYellow, { pos: [0, 0, side * 0.15] });
  }
  // 大臂（明黄主臂 + 灰色嵌条 + 液压缸）
  addMesh(j2, rbox(0.88, 0.195, 0.165, 0.058, 4), MAT.robotYellow, { pos: [0.5, 0, 0] });
  addMesh(j2, rbox(0.58, 0.08, 0.175, 0.032, 3), MAT.robotGray, { pos: [0.5, 0.095, 0] });
  addMesh(j2, rbox(0.09, 0.1, 0.178, 0.03, 2), MAT.robotGray, { pos: [0.2, 0.04, 0] });
  addMesh(j2, rbox(0.09, 0.1, 0.178, 0.03, 2), MAT.robotGray, { pos: [0.8, 0.04, 0] });
  addMesh(j2, rbox(0.25, 0.05, 0.14, 0.02, 2), MAT.robotGray, { pos: [0.5, -0.105, 0] });
  addMesh(j2, new THREE.CylinderGeometry(0.042, 0.042, 0.34, 14), MAT.robotGrayLight, { pos: [0.35, -0.155, 0], rot: [0, 0, Math.PI / 2] });
  addMesh(j2, new THREE.CylinderGeometry(0.022, 0.022, 0.34, 10), MAT.steel, { pos: [0.68, -0.155, 0], rot: [0, 0, Math.PI / 2] });
  addMesh(j2, new THREE.SphereGeometry(0.052, 12, 8), MAT.robotGray, { pos: [0.5, -0.155, 0] });

  // J3 肘部俯仰
  const j3 = new THREE.Group();
  j3.position.set(0.95, 0, 0);
  j3.name = 'armJ3';
  j2.add(j3);
  addMesh(j3, new THREE.CylinderGeometry(0.125, 0.125, 0.26, 24), MAT.robotGray, { rot: [Math.PI / 2, 0, 0] });
  for (const side of [-1, 1]) {
    addMesh(j3, new THREE.TorusGeometry(0.1, 0.018, 8, 24), MAT.robotYellow, { pos: [0, 0, side * 0.135] });
  }
  // 小臂（工业灰 + 明黄护板）
  addMesh(j3, rbox(0.76, 0.15, 0.135, 0.048, 4), MAT.robotGrayLight, { pos: [0.42, 0, 0] });
  addMesh(j3, rbox(0.46, 0.06, 0.145, 0.024, 2), MAT.robotYellow, { pos: [0.38, 0.088, 0] });
  addMesh(j3, rbox(0.14, 0.11, 0.148, 0.035, 2), MAT.robotGray, { pos: [0.72, 0, 0] });
  addMesh(j3, rbox(0.36, 0.04, 0.1, 0.016, 2), MAT.robotGray, { pos: [0.36, -0.088, 0] });
  addMesh(j3, new THREE.CylinderGeometry(0.078, 0.094, 0.12, 18), MAT.robotGray, { pos: [0.78, 0, 0], rot: [0, 0, Math.PI / 2] });

  // J4 腕部自转（绕 X）
  const j4 = new THREE.Group();
  j4.position.set(0.85, 0, 0);
  j4.name = 'armJ4';
  j3.add(j4);
  addMesh(j4, new THREE.CylinderGeometry(0.074, 0.074, 0.135, 20), MAT.robotYellow, { pos: [0.045, 0, 0], rot: [0, 0, Math.PI / 2] });
  addMesh(j4, new THREE.TorusGeometry(0.072, 0.015, 8, 22), MAT.robotGray, { pos: [0.105, 0, 0], rot: [0, Math.PI / 2, 0] });
  addMesh(j4, rbox(0.05, 0.03, 0.12, 0.012, 2), MAT.robotGray, { pos: [0.045, 0.078, 0] });

  // J5 腕部俯仰
  const j5 = new THREE.Group();
  j5.position.set(0.12, 0, 0);
  j5.name = 'armJ5';
  j4.add(j5);
  addMesh(j5, new THREE.CylinderGeometry(0.066, 0.066, 0.15, 20), MAT.robotGray, { rot: [Math.PI / 2, 0, 0] });
  for (const side of [-1, 1]) {
    addMesh(j5, rbox(0.1, 0.15, 0.036, 0.016, 2), MAT.robotGrayLight, { pos: [0.048, 0, side * 0.064] });
    addMesh(j5, new THREE.CylinderGeometry(0.036, 0.036, 0.032, 12), MAT.robotYellow, { pos: [0, 0, side * 0.09], rot: [Math.PI / 2, 0, 0] });
  }

  // J6 末端自转（绕 X）+ 夹爪
  const j6 = new THREE.Group();
  j6.position.set(0.09, 0, 0);
  j6.name = 'armJ6';
  j5.add(j6);
  addMesh(j6, new THREE.CylinderGeometry(0.058, 0.058, 0.06, 18), MAT.robotYellow, { pos: [0.022, 0, 0], rot: [0, 0, Math.PI / 2] });
  addMesh(j6, rbox(0.09, 0.2, 0.118, 0.032, 3), MAT.robotGray, { pos: [0.088, 0, 0] });
  addMesh(j6, rbox(0.02, 0.13, 0.075, 0.01, 2), MAT.cyanGlow, { pos: [0.137, 0, 0], cast: false });
  const mkFinger = (side) => {
    const fg = new THREE.Group();
    fg.position.set(0.125, side * 0.06, 0);
    j6.add(fg);
    addMesh(fg, rbox(0.15, 0.036, 0.088, 0.015, 2), MAT.robotGrayLight, { pos: [0.075, 0, 0] });
    addMesh(fg, rbox(0.05, 0.036, 0.09, 0.008, 2), MAT.robotYellow, { pos: [0.03, 0, 0] });
    addMesh(fg, rbox(0.055, 0.04, 0.092, 0.012, 2), MAT.rubber, { pos: [0.145, 0, 0] });
    return fg;
  };
  const fingerL = mkFinger(1);
  const fingerR = mkFinger(-1);

  // 末端工具中心点 TCP（两指之间、指尖稍前）
  const tip = new THREE.Object3D();
  tip.position.set(0.262, 0, 0);
  tip.name = 'armTip';
  j6.add(tip);

  ARM.joints = [j1, j2, j3, j4, j5, j6];
  ARM.tip = tip;
  ARM.fingerL = fingerL;
  ARM.fingerR = fingerR;
}

/* ---------- 目标球 / 拖尾 / 调试层 ---------- */
function buildArmTargetAndTrail(root) {
  const tg = new THREE.Group();
  tg.name = 'armTargetGroup';
  root.add(tg);
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x0b3b46, emissive: 0x2fd2f6, emissiveIntensity: 1.35, roughness: 0.3, metalness: 0.1 });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.062, 24, 16), coreMat);
  tg.add(core);
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 8), new THREE.MeshBasicMaterial({ color: 0xd6f8ff }));
  tg.add(spark);
  const shellMat = new THREE.MeshBasicMaterial({ color: 0x46e6ff, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.15, 22, 14), shellMat);
  tg.add(shell);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.008, 8, 40), new THREE.MeshBasicMaterial({ color: 0x7feaff, transparent: true, opacity: 0.75 }));
  ring.rotation.x = Math.PI / 2;
  tg.add(ring);
  const ring2 = ring.clone();
  ring2.rotation.set(0, 0, Math.PI / 2);
  tg.add(ring2);
  const glow = makeGlowSprite('63,220,255', 0.5, 0.5);
  tg.add(glow);
  // 拾取用大号不可见碰撞球（扩大鼠标拖拽命中区域）
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8), hitMat);
  tg.add(hit);
  ARM.targetGroup = tg;
  ARM.targetHit = hit;
  ARM.targetRingA = ring;
  ARM.targetRingB = ring2;
  ARM.targetCore = core;

  // 淡蓝发光拖尾（顶点色沿时间衰减，加色混合）
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(ARM.trailMax * 3);
  const col = new Float32Array(ARM.trailMax * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setDrawRange(0, 0);
  const mat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;
  line.renderOrder = 6;
  root.add(line);
  ARM.trailLine = line;
  ARM.trailPos = pos;
  ARM.trailCol = col;

  // 抓取往返使用的货箱（发光棱边小方块）
  const cargo = new THREE.Group();
  cargo.name = 'armCargo';
  const box = new THREE.Mesh(rbox(0.16, 0.16, 0.16, 0.03, 3), MAT.robotGrayLight);
  box.castShadow = true;
  cargo.add(box);
  const edge = new THREE.Mesh(rbox(0.165, 0.03, 0.165, 0.01, 2), MAT.cyanGlow);
  edge.position.y = 0;
  cargo.add(edge);
  const edge2 = new THREE.Mesh(rbox(0.03, 0.165, 0.165, 0.01, 2), MAT.cyanGlow);
  cargo.add(edge2);
  cargo.position.set(ARM_PICK_A.x, 0.085, ARM_PICK_A.z);
  root.add(cargo);
  ARM.cargo = cargo;
}

function buildArmDebug(scene) {
  const group = new THREE.Group();
  group.name = 'armDebugOverlay';
  group.visible = false;
  const lineMat = new THREE.LineBasicMaterial({ color: 0x74e8ff, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(7 * 3), 3));
  const line = new THREE.Line(lineGeo, lineMat);
  line.frustumCulled = false;
  line.renderOrder = 30;
  group.add(line);
  _armDBG.line = line;

  const dotMats = [0xffb020, 0x3fdcff, 0x3fdcff, 0x9ceeff, 0x9ceeff, 0x9ceeff, 0xff3b55].map(
    (c) => new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: 0.95 })
  );
  for (let i = 0; i < 7; i++) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(i === 6 ? 0.04 : 0.052, 12, 8), dotMats[i]);
    dot.renderOrder = 32;
    group.add(dot);
    _armDBG.dots.push(dot);
  }

  // 目标红圈准星（三正交圆环）+ 垂直落线
  const reticle = new THREE.Group();
  const rMat = new THREE.MeshBasicMaterial({ color: 0xff3b55, depthTest: false, transparent: true, opacity: 0.95, side: THREE.DoubleSide });
  const t1 = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.009, 6, 40), rMat);
  const t2 = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.009, 6, 40), rMat);
  t2.rotation.x = Math.PI / 2;
  const t3 = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.009, 6, 40), rMat);
  t3.rotation.y = Math.PI / 2;
  reticle.add(t1, t2, t3);
  reticle.traverse((o) => {
    if (o.isMesh) o.renderOrder = 31;
  });
  group.add(reticle);
  _armDBG.reticle = reticle;

  const dropGeo = new THREE.BufferGeometry();
  dropGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const dropLine = new THREE.Line(dropGeo, new THREE.LineBasicMaterial({ color: 0xff3b55, transparent: true, opacity: 0.5, depthTest: false }));
  dropLine.frustumCulled = false;
  dropLine.renderOrder = 30;
  group.add(dropLine);
  _armDBG.dropLine = dropLine;

  scene.add(group);
  return group;
}

/* ---------- 目标点约束：台面上方 + 肩部可达球内 + 基座立柱禁区外 ---------- */
function armClampTarget(p) {
  for (let i = 0; i < 5; i++) {
    if (p.y < ARM_MIN_Y) p.y = ARM_MIN_Y;
    // 基座立柱禁区：水平半径不得小于 ARM_MIN_R
    const rr = Math.hypot(p.x, p.z);
    if (rr < ARM_MIN_R) {
      if (rr < 1e-5) {
        p.x = ARM_MIN_R;
        p.z = 0;
      } else {
        const k = ARM_MIN_R / rr;
        p.x *= k;
        p.z *= k;
      }
    }
    // 肩部可达球
    _armClampV.copy(p).sub(ARM_SHOULDER);
    const d = _armClampV.length();
    if (d > ARM_MAX_REACH) {
      _armClampV.multiplyScalar(ARM_MAX_REACH / d);
      p.copy(ARM_SHOULDER).add(_armClampV);
    } else if (d < 0.5) {
      _armClampV.normalize().multiplyScalar(0.5);
      p.copy(ARM_SHOULDER).add(_armClampV);
    }
  }
  if (p.y < ARM_MIN_Y) p.y = ARM_MIN_Y;
  return p;
}

const ARM_L1 = 0.95; // 大臂长（J2→J3）
const ARM_L2 = 0.97; // 小臂长（J3→J5，含 J4 偏移 0.85 + J5 偏移 0.12）
const ARM_L3 = 0.352; // 腕部到工具中心点（J5→TCP）
let ARM_PHI = 0.9; // 当前夹爪平面朝向（rad，相对大臂平面水平轴），用于解析回退与朝向缓动

/* 解析平面 2 连杆求解：给定目标点 (r,h) 与夹爪朝向 phi，返回 J2/J3/J5（带真实关节限位） */
function armPlanarSolve(r, h, phi, out) {
  const a1 = ARM_L1;
  const a2 = ARM_L2;
  const a3 = ARM_L3;
  const wr = r - a3 * Math.cos(phi);
  const wh = h - a3 * Math.sin(phi);
  const d = Math.hypot(wr, wh);
  out.ok = false;
  if (d > a1 + a2 - 0.004 || d < Math.abs(a1 - a2) + 0.004) return out;
  const cosB = clamp((d * d - a1 * a1 - a2 * a2) / (2 * a1 * a2), -1, 1);
  const beta = Math.acos(cosB);
  const q3 = -beta;
  const q2 = Math.atan2(wh, wr) + Math.atan2(a2 * Math.sin(beta), a1 + a2 * Math.cos(beta));
  const q5 = phi - q2 - q3;
  const d2 = ARM_JOINT_DEFS[1];
  const d3 = ARM_JOINT_DEFS[2];
  const d5 = ARM_JOINT_DEFS[4];
  out.ok = q2 >= d2.min && q2 <= d2.max && q3 >= d3.min && q3 <= d3.max && q5 >= d5.min && q5 <= d5.max && q5 >= -Math.PI && q5 <= Math.PI;
  out.q2 = q2;
  out.q3 = q3;
  out.q5 = q5;
  out.phi = phi;
  return out;
}
const _armSolA = { ok: false, q2: 0, q3: 0, q5: 0, phi: 0 };
const _armSolB = { ok: false, q2: 0, q3: 0, q5: 0, phi: 0 };

/** 解析初解（全局收敛，杜绝 CCD 局部极小）：J1 方位回转 + 平面 2 连杆肘上解 + 腕部姿态 */
function armSolveAnalytic(target, dt, phiRef) {
  const r = Math.hypot(target.x, target.z);
  const h = target.y - ARM_SHOULDER.y;
  if (r > 1e-4) ARM.joints[0].rotation.y = clamp(Math.atan2(-target.z, target.x), -Math.PI, Math.PI);
  const phiTry = ARM_PHI + angleDelta(ARM_PHI, phiRef) * dampFactor(6.0, dt);
  let sol = armPlanarSolve(r, h, phiTry, _armSolA);
  if (!sol.ok) sol = armPlanarSolve(r, h, ARM_PHI, _armSolA);
  if (!sol.ok) {
    // 以当前夹爪朝向为中心向两侧扫描，找最近的可行朝向
    for (let k = 1; k <= 96 && !sol.ok; k++) {
      const step = (k * Math.PI) / 48;
      for (let dirIdx = 0; dirIdx < 2 && !sol.ok; dirIdx++) {
        const cand = wrapAngle(ARM_PHI + (dirIdx === 0 ? step : -step));
        const s2 = armPlanarSolve(r, h, cand, _armSolB);
        if (s2.ok) {
          sol = { ok: true, q2: s2.q2, q3: s2.q3, q5: s2.q5, phi: cand };
        }
      }
    }
  }
  if (sol.ok) {
    ARM_PHI = sol.phi;
    ARM.joints[1].rotation.z = sol.q2;
    ARM.joints[2].rotation.z = sol.q3;
    ARM.joints[3].rotation.x = 0;
    ARM.joints[4].rotation.z = sol.q5;
    ARM.joints[5].rotation.x = 0;
  }
  ARM.root.updateMatrixWorld(true);
  ARM.tip.getWorldPosition(ARM.tipWorld);
  return ARM.tipWorld.distanceTo(target);
}

/* ---------- 多迭代 CCD 逆向运动学（带关节限位与单步转角上限） ---------- */
function armSolveCCD(target, maxIter = 10) {
  const root = ARM.root;
  const tip = ARM.tip;
  const joints = ARM.joints;
  let iter = 0;
  for (; iter < maxIter; iter++) {
    tip.getWorldPosition(_armTip);
    if (_armTip.distanceToSquared(target) < 4e-10) break; // < 0.02 mm 即收敛
    for (let j = joints.length - 1; j >= 0; j--) {
      const def = ARM_JOINT_DEFS[j];
      if (def.passive) continue; // 同轴回转关节不改变末端位置，跳过
      const obj = joints[j];
      obj.getWorldPosition(_armJ);
      tip.getWorldPosition(_armTip);
      _armV1.copy(_armTip).sub(_armJ);
      _armV2.copy(target).sub(_armJ);
      const l1 = _armV1.length();
      const l2 = _armV2.length();
      if (l1 < 1e-6 || l2 < 1e-6) continue;
      _armV1.multiplyScalar(1 / l1);
      _armV2.multiplyScalar(1 / l2);
      const dot = clamp(_armV1.dot(_armV2), -1, 1);
      const angle = Math.acos(dot);
      if (angle < 1e-5) continue;
      // 关节旋转轴的世界方向（父级姿态决定）
      obj.parent.getWorldQuaternion(_armQ);
      _armAxis.set(def.axis === 'x' ? 1 : 0, def.axis === 'y' ? 1 : 0, def.axis === 'z' ? 1 : 0).applyQuaternion(_armQ);
      _armCross.crossVectors(_armV1, _armV2);
      const sign = _armCross.dot(_armAxis) >= 0 ? 1 : -1;
      const delta = clamp(angle * sign, -0.5, 0.5);
      const cur = obj.rotation[def.axis];
      const next = clamp(cur + delta, def.min, def.max);
      if (Math.abs(next - cur) > 1e-6) {
        obj.rotation[def.axis] = next;
        root.updateMatrixWorld(true);
      }
    }
  }
  root.updateMatrixWorld(true);
  tip.getWorldPosition(ARM.tipWorld);
  return { err: ARM.tipWorld.distanceTo(target), iters: Math.max(1, iter) };
}

/**
 * 混合 IK 求解：先以增量 CCD（多迭代、带限位）从当前姿态连续追踪；
 * 若陷入关节限位局部极小 / 目标大跨度跳变（误差 > 0.25mm），则由解析几何初解接管，
 * 再用少量 CCD 迭代精修，确保任意可达目标都能精确收敛。
 */
function armSolveIK(target, dt = 1 / 60) {
  const s = smoothstep01((0.95 - target.y) / 0.75);
  const phiRef = lerp(0.55, -1.5, s);
  let res = armSolveCCD(target, 10);
  let extra = 0;
  if (res.err > 0.00025) {
    const eAna = armSolveAnalytic(target, Math.max(dt, 0.0001), phiRef);
    extra = 1;
    // 解析解已精确时无需再迭代；若仍留残差（边界点）再用 CCD 精修
    if (eAna > 0.00002) {
      const r2 = armSolveCCD(target, 4);
      res = { err: r2.err, iters: r2.iters };
    } else {
      res = { err: eAna, iters: 1 };
    }
  } else {
    // CCD 成功：让夹爪朝向状态跟随实际姿态，保证后续回退无缝
    const actualPhi = ARM.joints[1].rotation.z + ARM.joints[2].rotation.z + ARM.joints[4].rotation.z;
    ARM_PHI += angleDelta(ARM_PHI, actualPhi) * dampFactor(8, dt);
  }
  ARM.err = res.err;
  ARM.iters = Math.max(1, res.iters + extra);
}

/* ---------- 目标轨迹计算 ---------- */
function armTrajectoryPoint(out) {
  const t = ARM.time;
  if (ARM.traj === 'lissajous') {
    const u = t * 1.15;
    out.set(0.3 + 1.0 * Math.sin(u), 1.55 + 0.45 * Math.sin(2 * u), 0.5 + 0.42 * Math.cos(u));
  } else if (ARM.traj === 'helix') {
    const u = t * 1.25;
    const R = 1.02;
    out.set(R * Math.cos(u), 1.32 + 0.56 * Math.sin(u), R * Math.sin(u));
  } else {
    out.copy(ARM.targetGoal);
  }
  return armClampTarget(out);
}

function armPickEnterSeg(idx) {
  const seg = ARM_PICK_SEGS[idx];
  ARM.gripGoal = seg.grip;
  if (seg.action === 'resetCargo') {
    ARM.cargoState = 'padA';
    ARM.cargo.position.set(ARM_PICK_A.x, 0.085, ARM_PICK_A.z);
    ARM.cargo.quaternion.identity();
  } else if (seg.action === 'grab') {
    ARM.cargoState = 'held';
  } else if (seg.action === 'drop') {
    ARM.cargoState = 'padB';
    ARM.cargo.position.set(ARM_PICK_B.x, 0.085, ARM_PICK_B.z);
    ARM.cargo.quaternion.identity();
  }
}

/* ---------- 拖尾 ---------- */
const _armTrailColor = new THREE.Color();
function armTrailPush(p) {
  const pts = ARM.trailPts;
  if (pts.length) {
    const last = pts[pts.length - 1];
    if (last.distanceToSquared(p) < 0.0004) return; // 0.02m 阈值
  }
  pts.push(p.clone());
  if (pts.length > ARM.trailMax) pts.shift();
  armTrailRecompute();
}

function armTrailRecompute() {
  const pts = ARM.trailPts;
  const n = pts.length;
  const pos = ARM.trailPos;
  const col = ARM.trailCol;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    pos[i * 3] = p.x;
    pos[i * 3 + 1] = p.y;
    pos[i * 3 + 2] = p.z;
    const k = i / Math.max(1, n - 1);
    const f = 0.16 + 0.84 * Math.pow(k, 1.35);
    _armTrailColor.setRGB(0.16 * f, 0.68 * f, 1.0 * f);
    col[i * 3] = _armTrailColor.r;
    col[i * 3 + 1] = _armTrailColor.g;
    col[i * 3 + 2] = _armTrailColor.b;
  }
  ARM.trailLine.geometry.setDrawRange(0, n);
  ARM.trailLine.geometry.attributes.position.needsUpdate = true;
  ARM.trailLine.geometry.attributes.color.needsUpdate = true;
}

/* ---------- 复位 ---------- */
function resetArmState(keepTraj = false) {
  const [j1, j2, j3, j4, j5, j6] = ARM.joints;
  j1.rotation.set(0, ARM_HOME_POSE.y, 0);
  j2.rotation.set(0, 0, ARM_HOME_POSE.z2);
  j3.rotation.set(0, 0, ARM_HOME_POSE.z3);
  j4.rotation.set(ARM_HOME_POSE.x4, 0, 0);
  j5.rotation.set(0, 0, ARM_HOME_POSE.z5);
  j6.rotation.set(ARM_HOME_POSE.x6, 0, 0);
  ARM.root.updateMatrixWorld(true);
  ARM.target.copy(ARM_TARGET_HOME);
  ARM.targetGoal.copy(ARM_TARGET_HOME);
  ARM.time = 0;
  ARM.pickIdx = 0;
  ARM.pickT = 0;
  ARM.gripOpen = 1;
  ARM.gripGoal = 1;
  ARM.cargoState = 'padA';
  ARM.cargo.position.set(ARM_PICK_A.x, 0.085, ARM_PICK_A.z);
  ARM.cargo.quaternion.identity();
  ARM.trailPts.length = 0;
  armTrailRecompute();
  if (!keepTraj) ARM.traj = 'drag';
  ARM.dragging = false;
  ARM_PHI = 0.9;
  armSolveIK(ARM.target, 1.0);
  ARM.lastSync = { x: 999, y: 999, z: 999 };
  if (typeof UI !== 'undefined' && UI.setTrajUI) UI.setTrajUI(ARM.traj);
  if (typeof UI !== 'undefined' && UI.syncArmTarget) UI.syncArmTarget(ARM.target.x, ARM.target.y, ARM.target.z);
  ARM.lastSync = { x: ARM.target.x, y: ARM.target.y, z: ARM.target.z };
}

/* ---------- 指针交互：拖拽目标球（沿面向相机的参考平面） ---------- */
function armRayFromEvent(e, camera) {
  const rect = renderer.domElement.getBoundingClientRect();
  _armNdc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  _armRay.setFromCamera(_armNdc, camera);
}

function armHitTarget(e, camera) {
  armRayFromEvent(e, camera);
  const hits = _armRay.intersectObject(ARM.targetHit, false);
  return hits.length > 0;
}

/* ---------- 每帧更新 ---------- */
function updateArm(dt) {
  dt = Math.min(dt, 0.05);
  if (dt <= 0) return;

  // 1) 轨迹推进
  if (ARM.traj === 'lissajous' || ARM.traj === 'helix') {
    ARM.time += dt * ARM.speed;
    armTrajectoryPoint(ARM.target);
    ARM.targetGoal.copy(ARM.target);
  } else if (ARM.traj === 'pick') {
    let remain = dt * ARM.speed;
    let guard = 0;
    while (remain > 0 && guard++ < 8) {
      const seg = ARM_PICK_SEGS[ARM.pickIdx];
      const left = (1 - ARM.pickT) * seg.dur;
      if (remain < left) {
        ARM.pickT += remain / seg.dur;
        remain = 0;
      } else {
        remain -= left;
        ARM.pickT = 1;
        // 进入下一段
        ARM.pickIdx = (ARM.pickIdx + 1) % ARM_PICK_SEGS.length;
        ARM.pickT = 0;
        armPickEnterSeg(ARM.pickIdx);
      }
    }
    const seg = ARM_PICK_SEGS[ARM.pickIdx];
    const prev = ARM_PICK_SEGS[(ARM.pickIdx + ARM_PICK_SEGS.length - 1) % ARM_PICK_SEGS.length];
    const s = smoothstep01(ARM.pickT);
    ARM.target.set(lerp(prev.p[0], seg.p[0], s), lerp(prev.p[1], seg.p[1], s), lerp(prev.p[2], seg.p[2], s));
    armClampTarget(ARM.target);
    ARM.targetGoal.copy(ARM.target);
  }

  // 2) 夹爪开合动画
  ARM.gripOpen = damp(ARM.gripOpen, ARM.gripGoal, 11, dt);
  const yOff = lerp(0.046, 0.1, ARM.gripOpen);
  ARM.fingerL.position.y = yOff;
  ARM.fingerR.position.y = -yOff;

  // 3) 目标球 & 货箱跟随
  ARM.targetGroup.position.copy(ARM.target);
  if (ARM.targetLight) ARM.targetLight.position.copy(ARM.target);
  ARM.targetRingA.rotation.z += dt * 1.9;
  ARM.targetRingB.rotation.x += dt * 1.3;
  if (ARM.traj === 'pick' && ARM.cargoState === 'held') {
    ARM.joints[5].updateWorldMatrix(true, false);
    _armV1.set(0.19, 0, 0).applyMatrix4(ARM.joints[5].matrixWorld);
    ARM.cargo.position.copy(_armV1);
    ARM.joints[5].getWorldQuaternion(_armQ2);
    ARM.cargo.quaternion.copy(_armQ2);
  }

  // 4) 混合 IK 求解（多迭代 CCD 连续追踪 + 解析初解兜底）
  armSolveIK(ARM.target, dt);

  // 5) 拖尾采样
  armTrailPush(ARM.tipWorld);
  if (ARM.trailPts.length >= 2) armTrailRecompute();

  // 6) 聚焦点（基座与目标之间，供跟拍与阴影使用）
  _armV2.set(0.12, 1.15, 0.18).lerp(ARM.target, 0.3);
  ARM.focus.lerp(_armV2, dampFactor(3.2, dt));

  // 7) 调试层
  updateArmDebug();

  // 8) 面板滑块实时同步（节流）
  if (
    Math.abs(ARM.target.x - ARM.lastSync.x) > 0.02 ||
    Math.abs(ARM.target.y - ARM.lastSync.y) > 0.02 ||
    Math.abs(ARM.target.z - ARM.lastSync.z) > 0.02
  ) {
    if (typeof UI !== 'undefined' && UI.syncArmTarget) UI.syncArmTarget(ARM.target.x, ARM.target.y, ARM.target.z);
    ARM.lastSync = { x: ARM.target.x, y: ARM.target.y, z: ARM.target.z };
  }
}

function updateArmDebug() {
  const d = ARM.debug;
  if (!d || !d.visible) return;
  _armV3.set(0, ARM_BASE_Y, 0);
  const tmp = [_armV3.clone()];
  for (let i = 0; i < 6; i++) tmp.push(ARM.joints[i].getWorldPosition(new THREE.Vector3()));
  tmp.push(ARM.tipWorld.clone());
  const arr = _armDBG.line.geometry.attributes.position.array;
  for (let i = 0; i < 7; i++) {
    arr[i * 3] = tmp[i].x;
    arr[i * 3 + 1] = tmp[i].y;
    arr[i * 3 + 2] = tmp[i].z;
    _armDBG.dots[i].position.copy(tmp[i]);
  }
  _armDBG.line.geometry.attributes.position.needsUpdate = true;
  _armDBG.reticle.position.copy(ARM.target);
  const darr = _armDBG.dropLine.geometry.attributes.position.array;
  darr[0] = ARM.target.x;
  darr[1] = ARM.target.y;
  darr[2] = ARM.target.z;
  darr[3] = ARM.target.x;
  darr[4] = 0.01;
  darr[5] = ARM.target.z;
  _armDBG.dropLine.geometry.attributes.position.needsUpdate = true;
}

/* ---------- 面板控件绑定（由 UI.bindArmControls 调用） ---------- */
HUD.onBindArmControls = function bindArmControls() {
  UI.makeSlider('rngArmSpeed', 'valArmSpeed', (v) => `${v.toFixed(2)}×`, (v) => ModeArm.setSpeed(v));
  UI.makeSlider('rngTgtX', 'valTgtX', (v) => `${v.toFixed(2)} m`, (v) => ModeArm.setTargetAxis('x', v));
  UI.makeSlider('rngTgtY', 'valTgtY', (v) => `${v.toFixed(2)} m`, (v) => ModeArm.setTargetAxis('y', v));
  UI.makeSlider('rngTgtZ', 'valTgtZ', (v) => `${v.toFixed(2)} m`, (v) => ModeArm.setTargetAxis('z', v));
  document.querySelectorAll('#trajButtons .traj-btn').forEach((btn) => {
    btn.addEventListener('click', () => ModeArm.setTrajectory(btn.dataset.traj));
  });
  const btnReset = document.getElementById('btnArmReset');
  if (btnReset) btnReset.addEventListener('click', () => ModeArm.reset());
  const btnClear = document.getElementById('btnTrailClear');
  if (btnClear) btnClear.addEventListener('click', () => ModeArm.clearTrail());
};

/* ---------- 模式二接口对象 ---------- */
const ModeArm = {
  id: 1,
  name: '机械臂 IK',
  root: new THREE.Group(),
  camera: { position: [-0.55, 2.2, 4.65], target: [0.24, 1.3, 0.3] },

  init(scene) {
    ARM.root = this.root;
    this.root.name = 'mode2_arm';
    ARM.stage = buildArmStage();
    ARM.stage.visible = false;
    scene.add(ARM.stage);
    buildArmModel(this.root);
    buildArmTargetAndTrail(this.root);
    ARM.debug = buildArmDebug(scene);
    resetArmState(false);
    window.__DBG_ARM = ARM;
    return this.root;
  },

  onEnter() {
    if (ARM.stage) ARM.stage.visible = true;
    ARM.dragging = false;
    renderer.domElement.style.cursor = '';
    if (typeof UI !== 'undefined' && UI.setTrajUI) UI.setTrajUI(ARM.traj);
  },

  onExit() {
    ARM.dragging = false;
    renderer.domElement.style.cursor = '';
    if (ARM.stage) ARM.stage.visible = false;
  },

  update(dt) {
    updateArm(dt);
  },

  setDebug(v) {
    if (ARM.debug) ARM.debug.visible = !!v;
    if (v) updateArmDebug();
  },

  getFocus(out) {
    return out.copy(ARM.focus);
  },

  reset() {
    resetArmState(false);
  },

  clearTrail() {
    ARM.trailPts.length = 0;
    armTrailRecompute();
  },

  setSpeed(v) {
    ARM.speed = v;
  },

  setTrajectory(name) {
    if (name !== 'drag' && name !== 'lissajous' && name !== 'helix' && name !== 'pick') return;
    const prev = ARM.traj;
    ARM.traj = name;
    ARM.time = 0;
    if (name === 'drag') {
      ARM.targetGoal.copy(ARM.target);
    } else if (name === 'pick') {
      ARM.pickIdx = 0;
      ARM.pickT = 0;
      armPickEnterSeg(0);
    } else if (prev === 'pick') {
      ARM.cargoState = 'padA';
      ARM.cargo.position.set(ARM_PICK_A.x, 0.085, ARM_PICK_A.z);
      ARM.cargo.quaternion.identity();
    }
    if (typeof UI !== 'undefined' && UI.setTrajUI) UI.setTrajUI(name);
  },

  /** 滑块精确定位目标球（自动切到手动拖拽模式） */
  setTargetAxis(axis, value) {
    this.setTarget(
      axis === 'x' ? value : ARM.targetGoal.x,
      axis === 'y' ? value : ARM.targetGoal.y,
      axis === 'z' ? value : ARM.targetGoal.z
    );
  },

  setTarget(x, y, z) {
    if (ARM.traj !== 'drag') {
      ARM.traj = 'drag';
      ARM.cargoState = 'padA';
      ARM.cargo.position.set(ARM_PICK_A.x, 0.085, ARM_PICK_A.z);
      ARM.cargo.quaternion.identity();
      if (typeof UI !== 'undefined' && UI.setTrajUI) UI.setTrajUI('drag');
    }
    ARM.targetGoal.set(x, y, z);
    armClampTarget(ARM.targetGoal);
    ARM.target.copy(ARM.targetGoal);
    ARM.lastSync = { x: 999, y: 999, z: 999 };
  },

  /* ---------- 指针事件（由主循环转发） ---------- */
  onPointerDown(e, camera) {
    if (e.button !== undefined && e.button !== 0) return false;
    if (!armHitTarget(e, camera)) return false;
    ARM.dragging = true;
    camera.getWorldDirection(_armPlaneN);
    ARM.dragPlane.setFromNormalAndCoplanarPoint(_armPlaneN, ARM.target);
    _armRay.ray.intersectPlane(ARM.dragPlane, _armDragV);
    if (_armDragV) ARM.dragOffset.copy(ARM.target).sub(_armDragV);
    else ARM.dragOffset.set(0, 0, 0);
    if (ARM.traj !== 'drag') {
      ARM.traj = 'drag';
      ARM.cargoState = 'padA';
      ARM.cargo.position.set(ARM_PICK_A.x, 0.085, ARM_PICK_A.z);
      ARM.cargo.quaternion.identity();
      if (typeof UI !== 'undefined' && UI.setTrajUI) UI.setTrajUI('drag');
    }
    renderer.domElement.style.cursor = 'grabbing';
    return true;
  },

  onPointerMove(e, camera) {
    if (ARM.dragging) {
      armRayFromEvent(e, camera);
      if (_armRay.ray.intersectPlane(ARM.dragPlane, _armDragV)) {
        _armDragV.add(ARM.dragOffset);
        armClampTarget(_armDragV);
        ARM.target.copy(_armDragV);
        ARM.targetGoal.copy(_armDragV);
        ARM.lastSync = { x: 999, y: 999, z: 999 };
        if (typeof UI !== 'undefined' && UI.syncArmTarget) UI.syncArmTarget(ARM.target.x, ARM.target.y, ARM.target.z);
      }
      return;
    }
    if (e.target === renderer.domElement) {
      renderer.domElement.style.cursor = armHitTarget(e, camera) ? 'grab' : '';
    }
  },

  onPointerUp() {
    if (!ARM.dragging) return false;
    ARM.dragging = false;
    renderer.domElement.style.cursor = '';
    return true;
  },

  getStats() {
    const dist = ARM.target.distanceTo(ARM_SHOULDER);
    return {
      st2: { label: '末端误差', value: fmt(ARM.err * 1000, 2), unit: 'mm' },
      st3: { label: '目标距肩', value: fmt(dist, 2), unit: 'm' },
      st4: { label: 'CCD 迭代', value: String(ARM.iters), unit: '次' },
    };
  },

  getState() {
    return {
      target: { x: ARM.target.x, y: ARM.target.y, z: ARM.target.z },
      targetGoal: { x: ARM.targetGoal.x, y: ARM.targetGoal.y, z: ARM.targetGoal.z },
      tip: { x: ARM.tipWorld.x, y: ARM.tipWorld.y, z: ARM.tipWorld.z },
      errorMm: ARM.err * 1000,
      iterations: ARM.iters,
      joints: ARM.joints.map((obj, i) => ({
        name: ARM_JOINT_DEFS[i].name,
        axis: ARM_JOINT_DEFS[i].axis,
        angle: obj.rotation[ARM_JOINT_DEFS[i].axis],
        min: ARM_JOINT_DEFS[i].min,
        max: ARM_JOINT_DEFS[i].max,
      })),
      trajectory: ARM.traj,
      speed: ARM.speed,
      gripOpen: ARM.gripOpen,
      cargoState: ARM.cargoState,
      cargo: { x: ARM.cargo.position.x, y: ARM.cargo.position.y, z: ARM.cargo.position.z },
      trailCount: ARM.trailPts.length,
      dragging: ARM.dragging,
      debugVisible: ARM.debug ? ARM.debug.visible : false,
      reach: ARM.tipWorld.distanceTo(ARM_SHOULDER),
      targetDist: ARM.target.distanceTo(ARM_SHOULDER),
      shoulder: { x: ARM_SHOULDER.x, y: ARM_SHOULDER.y, z: ARM_SHOULDER.z },
      phi: ARM_PHI,
    };
  },
};