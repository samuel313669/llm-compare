/* ==================== 20-spider.js · 模式一：六足蜘蛛机器人自主地形攀爬 ==================== */
const SPIDER_COXA = 0.22;
const SPIDER_FEMUR = 0.62;
const SPIDER_TIBIA = 0.94;

/* 6 条腿：A 组 = LF / RM / LR，B 组 = RF / LM / RR（围绕躯干交替三角步态） */
const SPIDER_LEG_SPECS = [
  { id: 'LF', group: 0, mount: [-0.36, -0.04, 0.34], rest: [-0.94, 0.88] },
  { id: 'RF', group: 1, mount: [0.36, -0.04, 0.34], rest: [0.94, 0.88] },
  { id: 'RM', group: 0, mount: [0.42, -0.04, 0.0], rest: [1.08, 0.02] },
  { id: 'LM', group: 1, mount: [-0.42, -0.04, 0.0], rest: [-1.08, -0.02] },
  { id: 'LR', group: 0, mount: [-0.36, -0.04, -0.34], rest: [-0.94, -0.86] },
  { id: 'RR', group: 1, mount: [0.36, -0.04, -0.34], rest: [0.94, -0.86] },
];

/* 自动巡航探索航点：穿越石阶 → 石台 → 丘陵 → 低洼 → 石块平台 → 回到起点 */
const SPIDER_WAYPOINTS = [
  [5.2, 0.3],
  [9.1, 0.15],
  [12.9, 0.4],
  [16.8, 0.9],
  [15.2, 6.6],
  [9.0, 11.2],
  [1.2, 11.8],
  [-6.4, 7.1],
  [-14.6, 5.8],
  [-15.6, -3.2],
  [-9.2, -6.2],
  [-2.4, -11.6],
  [5.4, -9.2],
  [3.2, -3.2],
  [1.4, 1.4],
];

const SP = {
  root: null,
  legs: [],
  pos: new THREE.Vector3(0, 1, 0),
  yaw: 1.5,
  yawRate: 0,
  speedCur: 0,
  vel: new THREE.Vector3(),
  quat: new THREE.Quaternion(),
  normal: new THREE.Vector3(0, 1, 0),
  groundAvg: 0,
  bodyClearance: 0.72,
  tiltDeg: 0,
  maxErrorMm: 0,
  maxReach: 0,
  swingGroup: -1,
  cooldown: 0,
  groupSwingCount: 0,
  swingT: 0.2,
  strideThreshold: 0.24,
  autoCruise: true,
  waypointIndex: 0,
  status: 'cruise',
  params: { speed: 1.0, stepHeight: 0.28, clearance: 0.72 },
  debug: null,
  focus: new THREE.Vector3(0, 1.2, 0),
};

const _spV1 = new THREE.Vector3();
const _spV2 = new THREE.Vector3();
const _spN = new THREE.Vector3();
const _spM4 = new THREE.Matrix4();
const _spPose = {
  y: 0,
  groundAvg: 0,
  tiltDeg: 0,
  normal: new THREE.Vector3(0, 1, 0),
  quat: new THREE.Quaternion(),
  ideal: Array.from({ length: 6 }, () => new THREE.Vector3()),
};
const _spPred = {
  y: 0,
  groundAvg: 0,
  tiltDeg: 0,
  normal: new THREE.Vector3(0, 1, 0),
  quat: new THREE.Quaternion(),
  ideal: Array.from({ length: 6 }, () => new THREE.Vector3()),
};
const _spQInv = new THREE.Quaternion();
const _spPrevQuat = new THREE.Quaternion();
const _spPrevNormal = new THREE.Vector3(0, 1, 0);
const _spV3 = new THREE.Vector3();
const SPIDER_REACH_SAFE = 1.26; // 摆动规划时的安全可达半径（留出抬腿余量）
const SPIDER_REACH_MAX = 1.38; // 支撑腿达到该伸展量时立即触发换步（IK 有效极限约 1.552）
const SPIDER_REACH_HARD = 1.5; // IK 求解前对足端目标的硬夹紧半径（最大腿长 1.78，余弦限位后有效 1.552）

/** 计算足端世界点在指定躯干位姿下的原始伸展量（需要事先把 _spQInv 设为该躯干姿态四元数的逆） */
function spiderLegReachAt(leg, wx, wy, wz, px, py, pz) {
  _spV3.set(wx - px, wy - py, wz - pz).applyQuaternion(_spQInv);
  const dx = _spV3.x - leg.mountX;
  const dy = _spV3.y - leg.mountY;
  const dz = _spV3.z - leg.mountZ;
  const radial = Math.hypot(dx, dz) - SPIDER_COXA;
  const r = Math.abs(radial) < 0.02 ? (radial >= 0 ? 0.02 : -0.02) : radial;
  return { raw: Math.hypot(r, dy), dy, radial };
}

/** 在指定躯干位姿下沿“目标 → 髋”线段扫描，选出最远且满足可达半径的贴地落脚点并写回 target（调用前需把 _spQInv 设为该姿态四元数的逆） */
function settleReachableFoot(leg, target, px, py, pz, yaw, maxRaw) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const hipX = px + leg.mountX * c + leg.mountZ * s;
  const hipZ = pz - leg.mountX * s + leg.mountZ * c;
  const baseX = target.x;
  const baseZ = target.z;
  let bestK = 1.0;
  let bestRaw = Infinity;
  let bestY = target.y;
  for (let k = 1.0; k >= 0.26; k -= 0.06) {
    const x = hipX + (baseX - hipX) * k;
    const z = hipZ + (baseZ - hipZ) * k;
    // 避免落脚点贴到髋轴正下方（3 自由度腿的奇点区域）
    if (k < 0.999 && Math.hypot(x - hipX, z - hipZ) < 0.46) continue;
    const y = terrainHeight(x, z);
    const raw = spiderLegReachAt(leg, x, y, z, px, py, pz).raw;
    if (raw <= maxRaw) {
      target.x = x;
      target.z = z;
      target.y = y;
      return raw;
    }
    if (raw < bestRaw) {
      bestRaw = raw;
      bestK = k;
      bestY = y;
    }
  }
  target.x = hipX + (baseX - hipX) * bestK;
  target.z = hipZ + (baseZ - hipZ) * bestK;
  target.y = bestY;
  return bestRaw;
}

/** 把足端目标向髋部水平收拢，使其落入 IK 可达域（硬保护，主要用于摆动弧线与临时姿态变化） */
function clampFootTargetReach(leg, target, maxRaw = SPIDER_REACH_HARD) {
  _spQInv.copy(SP.quat).invert();
  const c = Math.cos(SP.yaw);
  const s = Math.sin(SP.yaw);
  const hipX = SP.pos.x + leg.mountX * c + leg.mountZ * s;
  const hipZ = SP.pos.z - leg.mountX * s + leg.mountZ * c;
  for (let iter = 0; iter < 4; iter++) {
    const info = spiderLegReachAt(leg, target.x, target.y, target.z, SP.pos.x, SP.pos.y, SP.pos.z);
    if (info.raw <= maxRaw) break;
    const dx = target.x - hipX;
    const dz = target.z - hipZ;
    const horiz = Math.max(Math.hypot(dx, dz), 1e-4);
    const maxRadial = Math.sqrt(Math.max(0.04, maxRaw * maxRaw - info.dy * info.dy));
    const targetHoriz = Math.min(horiz, SPIDER_COXA + maxRadial);
    const k = clamp(targetHoriz / horiz, 0.55, 0.92);
    target.x = hipX + dx * k;
    target.z = hipZ + dz * k;
  }
}

/* ---------- 六足蜘蛛几何建模（全部由 Three.js 基础几何拼装） ---------- */
function buildSpiderLeg(spec, root, index) {
  const hipGroup = new THREE.Group();
  hipGroup.position.set(spec.mount[0], spec.mount[1], spec.mount[2]);
  hipGroup.name = 'hip_' + spec.id;
  root.add(hipGroup);

  // 髋关节偏航座（Y 轴旋转）
  addMesh(hipGroup, new THREE.CylinderGeometry(0.082, 0.092, 0.1, 14), MAT.titaniumDark, { pos: [0, 0, 0] });
  addMesh(hipGroup, new THREE.TorusGeometry(0.076, 0.014, 8, 20), MAT.orange, { pos: [0, 0.05, 0], rot: [Math.PI / 2, 0, 0], cast: false });
  // 基节连杆
  addMesh(hipGroup, rbox(SPIDER_COXA, 0.085, 0.108, 0.03, 2), MAT.armor, { pos: [SPIDER_COXA * 0.5 + 0.02, 0, 0] });

  // 大腿俯仰关节（Z 轴旋转）
  const femurGroup = new THREE.Group();
  femurGroup.position.set(SPIDER_COXA, 0, 0);
  femurGroup.name = 'femur_' + spec.id;
  hipGroup.add(femurGroup);
  addMesh(femurGroup, new THREE.SphereGeometry(0.076, 12, 10), MAT.titaniumDark, { pos: [0, 0, 0] });
  addMesh(femurGroup, new THREE.CylinderGeometry(0.044, 0.044, 0.158, 12), MAT.orange, { pos: [0, 0, 0], rot: [Math.PI / 2, 0, 0], cast: false });
  addMesh(femurGroup, rbox(SPIDER_FEMUR, 0.105, 0.092, 0.035, 2), MAT.armor, { pos: [SPIDER_FEMUR * 0.5, 0, 0] });
  addMesh(femurGroup, rbox(SPIDER_FEMUR * 0.62, 0.04, 0.108, 0.018, 2), MAT.orangePlate, { pos: [SPIDER_FEMUR * 0.4, 0.066, 0] });
  addMesh(femurGroup, new THREE.CylinderGeometry(0.016, 0.016, SPIDER_FEMUR * 0.54, 8), MAT.steel, {
    pos: [SPIDER_FEMUR * 0.36, -0.072, 0],
    rot: [0, 0, Math.PI / 2],
    cast: false,
  });

  // 小腿弯曲关节（Z 轴旋转）
  const kneeGroup = new THREE.Group();
  kneeGroup.position.set(SPIDER_FEMUR, 0, 0);
  kneeGroup.name = 'tibia_' + spec.id;
  femurGroup.add(kneeGroup);
  addMesh(kneeGroup, new THREE.SphereGeometry(0.072, 12, 10), MAT.titaniumDark, { pos: [0, 0, 0] });
  addMesh(kneeGroup, new THREE.CylinderGeometry(0.04, 0.04, 0.152, 12), MAT.orange, { pos: [0, 0, 0], rot: [Math.PI / 2, 0, 0], cast: false });
  addMesh(kneeGroup, rbox(SPIDER_TIBIA, 0.084, 0.074, 0.032, 2), MAT.titanium, { pos: [SPIDER_TIBIA * 0.5, 0, 0] });
  addMesh(kneeGroup, rbox(SPIDER_TIBIA * 0.52, 0.03, 0.08, 0.014, 2), MAT.armorLight, { pos: [SPIDER_TIBIA * 0.4, 0.056, 0] });
  addMesh(kneeGroup, rbox(0.165, 0.097, 0.09, 0.03, 2), MAT.orange, { pos: [SPIDER_TIBIA - 0.145, 0, 0] });

  // 足端防滑垫：精确 IK 末端 footTip 位于小腿末端 TIBIA 处
  const footTip = new THREE.Object3D();
  footTip.position.set(SPIDER_TIBIA, 0, 0);
  footTip.name = 'footTip_' + spec.id;
  kneeGroup.add(footTip);
  addMesh(footTip, new THREE.SphereGeometry(0.062, 14, 10), MAT.rubber, { pos: [0, 0.042, 0], scale: [1.16, 0.74, 1.16] });
  addMesh(footTip, new THREE.TorusGeometry(0.06, 0.013, 8, 20), MAT.orange, { pos: [0, 0.018, 0], rot: [Math.PI / 2, 0, 0], cast: false });

  return {
    i: index,
    id: spec.id,
    group: spec.group,
    mountX: spec.mount[0],
    mountY: spec.mount[1],
    mountZ: spec.mount[2],
    restX: spec.rest[0],
    restZ: spec.rest[1],
    hipGroup,
    femurGroup,
    kneeGroup,
    footTip,
    planted: new THREE.Vector3(),
    footTarget: new THREE.Vector3(),
    from: new THREE.Vector3(),
    to: new THREE.Vector3(),
    tipWorld: new THREE.Vector3(),
    state: 'stance',
    t: 1,
    swingDur: 0.2,
    lift: 0.28,
    hipAngle: 0,
    femurAngle: 0,
    tibiaAngle: 0,
    errorMm: 0,
    reach: 0,
  };
}

function buildSpiderBody(root) {
  // 腹下底盘
  addMesh(root, rbox(0.92, 0.24, 1.18, 0.11, 4), MAT.titaniumDark, { pos: [0, -0.1, -0.02] });
  // 主躯干钛灰椭球装甲
  addMesh(root, new THREE.SphereGeometry(1, 28, 18), MAT.titanium, { pos: [0, 0.03, -0.02], scale: [0.6, 0.3, 0.72] });
  // 背部三片叠层装甲甲板
  addMesh(root, rbox(0.82, 0.11, 0.44, 0.055, 4), MAT.armor, { pos: [0, 0.22, 0.3], rot: [0.2, 0, 0] });
  addMesh(root, rbox(0.95, 0.13, 0.5, 0.06, 4), MAT.armorLight, { pos: [0, 0.29, -0.02], rot: [0.02, 0, 0] });
  addMesh(root, rbox(0.78, 0.11, 0.42, 0.055, 4), MAT.armor, { pos: [0, 0.23, -0.36], rot: [-0.18, 0, 0] });
  // 琥珀橙能量脊与背部高亮条
  addMesh(root, rbox(0.16, 0.048, 0.74, 0.022, 3), MAT.orange, { pos: [0, 0.365, -0.02], cast: false });
  addMesh(root, rbox(0.36, 0.032, 0.1, 0.015, 2), MAT.orange, { pos: [0, 0.3, 0.42], rot: [0.2, 0, 0], cast: false });
  addMesh(root, rbox(0.22, 0.036, 0.08, 0.015, 2), MAT.orange, { pos: [0, 0.295, -0.34], rot: [-0.18, 0, 0], cast: false });
  // 两侧装甲裙板 + 发光散热槽
  for (const side of [-1, 1]) {
    addMesh(root, rbox(0.085, 0.16, 0.86, 0.04, 3), MAT.armorLight, { pos: [side * 0.585, 0.02, -0.02] });
    for (let k = -1; k <= 1; k++) {
      addMesh(root, rbox(0.03, 0.05, 0.16, 0.014, 2), MAT.orange, { pos: [side * 0.632, 0.02, k * 0.25], cast: false });
    }
  }
  // 头部传感器舱
  addMesh(root, rbox(0.48, 0.2, 0.27, 0.07, 4), MAT.titaniumDark, { pos: [0, 0.02, 0.68] });
  addMesh(root, rbox(0.36, 0.055, 0.075, 0.025, 2), MAT.orangePlate, { pos: [0, 0.128, 0.63] });
  addMesh(root, rbox(0.26, 0.05, 0.06, 0.02, 2), MAT.titaniumDark, { pos: [0, -0.065, 0.8] });

  // 发光光学复眼：2 大主眼 + 6 颗辅助单眼
  const eyeDefs = [
    [-0.15, 0.055, 0.806, 0.052],
    [0.15, 0.055, 0.806, 0.052],
    [-0.065, 0.07, 0.812, 0.03],
    [0.065, 0.07, 0.812, 0.03],
    [-0.205, -0.02, 0.796, 0.03],
    [0.205, -0.02, 0.796, 0.03],
    [-0.1, -0.04, 0.808, 0.026],
    [0.1, -0.04, 0.808, 0.026],
  ];
  eyeDefs.forEach(([x, y, z, r], idx) => {
    addMesh(root, new THREE.SphereGeometry(r, 14, 10), MAT.eye, { pos: [x, y, z], cast: false });
    addMesh(root, new THREE.SphereGeometry(r * 0.4, 8, 6), MAT.eyeCore, { pos: [x * 1.02, y + r * 0.15, z + r * 0.8], cast: false });
    if (idx < 2) {
      const glow = makeGlowSprite('255,158,56', r * 10, 0.8);
      glow.position.set(x, y, z + 0.05);
      root.add(glow);
    }
  });

  // 触角天线（末端带发光信标）
  for (const side of [-1, 1]) {
    const ant = addMesh(root, new THREE.CylinderGeometry(0.013, 0.007, 0.42, 8), MAT.steel, {
      pos: [side * 0.17, 0.27, 0.57],
      rot: [-0.62, 0, side * 0.24],
    });
    ant.updateMatrix();
    const tipLocal = new THREE.Vector3(0, 0.21, 0).applyMatrix4(ant.matrix);
    const tip = addMesh(root, new THREE.SphereGeometry(0.026, 10, 8), MAT.eye, { pos: [tipLocal.x, tipLocal.y, tipLocal.z], cast: false });
    const glow = makeGlowSprite('255,170,70', 0.28, 0.7);
    glow.position.copy(tip.position);
    root.add(glow);
  }

  // 顶部传感器转塔（青色扫描环）
  addMesh(root, new THREE.CylinderGeometry(0.11, 0.13, 0.085, 16), MAT.titaniumDark, { pos: [0, 0.385, 0.14] });
  addMesh(root, new THREE.CylinderGeometry(0.062, 0.062, 0.036, 16), MAT.cyanGlow, { pos: [0, 0.435, 0.14], cast: false });
  const scanGlow = makeGlowSprite('63,220,255', 0.34, 0.5);
  scanGlow.position.set(0, 0.46, 0.14);
  root.add(scanGlow);

  // 尾部推进器
  addMesh(root, new THREE.CylinderGeometry(0.13, 0.17, 0.2, 14), MAT.titaniumDark, { pos: [0, 0.02, -0.74], rot: [Math.PI / 2, 0, 0] });
  addMesh(root, new THREE.CylinderGeometry(0.096, 0.096, 0.032, 14), MAT.eye, { pos: [0, 0.02, -0.85], rot: [Math.PI / 2, 0, 0], cast: false });
  const rearGlow = makeGlowSprite('255,140,50', 0.72, 0.55);
  rearGlow.position.set(0, 0.02, -0.9);
  root.add(rearGlow);
}

/* ---------- 调试透视层：红圈理想落脚点 + A/B 组彩色足环 + 骨架线 ---------- */
function buildSpiderDebug(scene) {
  const group = new THREE.Group();
  group.name = 'spiderDebugOverlay';
  group.visible = false;
  const RED = 0xff3b55;
  const A_COLOR = 0xffb020;
  const B_COLOR = 0x3fdcff;
  const targetMat = new THREE.MeshBasicMaterial({
    color: RED,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.95,
    depthTest: false,
    depthWrite: false,
    fog: false,
  });
  const ringGeoA = new THREE.RingGeometry(0.115, 0.155, 36);
  const ringGeoB = new THREE.RingGeometry(0.168, 0.18, 36);
  const dotGeo = new THREE.CircleGeometry(0.032, 20);
  const footGeo = new THREE.RingGeometry(0.07, 0.108, 28);
  const out = { group, targetRings: [], targetDots: [], footRings: [], lines: [] };
  for (let i = 0; i < 6; i++) {
    const color = SPIDER_LEG_SPECS[i].group === 0 ? A_COLOR : B_COLOR;
    const tg = new THREE.Group();
    const r1 = new THREE.Mesh(ringGeoA, targetMat);
    r1.renderOrder = 14;
    const r2 = new THREE.Mesh(ringGeoB, targetMat);
    r2.renderOrder = 14;
    tg.add(r1, r2);
    group.add(tg);
    const td = new THREE.Mesh(dotGeo, targetMat);
    td.renderOrder = 15;
    group.add(td);
    const footMat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
      depthWrite: false,
      fog: false,
    });
    const fr = new THREE.Mesh(footGeo, footMat);
    fr.renderOrder = 13;
    group.add(fr);
    const line = makeLine(3, color);
    group.add(line);
    out.targetRings.push(tg);
    out.targetDots.push(td);
    out.footRings.push(fr);
    out.lines.push(line);
  }
  scene.add(group);
  return out;
}

function updateSpiderDebug(idealPts) {
  const d = SP.debug;
  if (!d || !d.group.visible) return;
  for (const leg of SP.legs) {
    const ip = idealPts[leg.i];
    terrainNormal(ip.x, ip.z, _spN);
    const tr = d.targetRings[leg.i];
    tr.position.set(ip.x + _spN.x * 0.045, ip.y + _spN.y * 0.045, ip.z + _spN.z * 0.045);
    tr.quaternion.setFromUnitVectors(_UP, _spN);
    tr.rotateX(-Math.PI / 2);

    const td = d.targetDots[leg.i];
    td.position.copy(tr.position);
    td.quaternion.copy(tr.quaternion);
    td.translateZ(0.002);

    const ft = leg.footTarget;
    terrainNormal(ft.x, ft.z, _spN);
    const fr = d.footRings[leg.i];
    fr.position.set(ft.x + _spN.x * 0.065, ft.y + _spN.y * 0.065 + 0.006, ft.z + _spN.z * 0.065);
    fr.quaternion.setFromUnitVectors(_UP, _spN);
    fr.rotateX(-Math.PI / 2);

    const line = d.lines[leg.i];
    leg.hipGroup.getWorldPosition(_spV1);
    setLinePoint(line, 0, _spV1);
    leg.kneeGroup.getWorldPosition(_spV1);
    setLinePoint(line, 1, _spV1);
    leg.footTip.getWorldPosition(_spV1);
    setLinePoint(line, 2, _spV1);
    commitLine(line);
  }
}

/* ---------- 解析几何：落脚点 / 躯干姿态拟合 / 3-DOF IK ---------- */
function legIdealPoint(leg, px, pz, yaw, out) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const x = clamp(px + leg.restX * c + leg.restZ * s, -26.4, 26.4);
  const z = clamp(pz - leg.restX * s + leg.restZ * c, -26.4, 26.4);
  return out.set(x, terrainHeight(x, z), z);
}

/** 由 6 条腿理想落点的地面高度做最小二乘平面拟合，得到平均脚高、法向量与俯仰/侧倾姿态 */
function computeSpiderTargetPose(px, pz, yaw, out) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  let sx = 0;
  let sz = 0;
  let sh = 0;
  for (let i = 0; i < 6; i++) {
    const leg = SP.legs[i];
    const x = clamp(px + leg.restX * c + leg.restZ * s, -26.4, 26.4);
    const z = clamp(pz - leg.restX * s + leg.restZ * c, -26.4, 26.4);
    const h = terrainHeight(x, z);
    out.ideal[i].set(x, h, z);
    sx += x;
    sz += z;
    sh += h;
  }
  const mx = sx / 6;
  const mz = sz / 6;
  const mh = sh / 6;
  let Sxx = 0;
  let Szz = 0;
  let Sxz = 0;
  let Sxh = 0;
  let Szh = 0;
  for (let i = 0; i < 6; i++) {
    const dx = out.ideal[i].x - mx;
    const dz = out.ideal[i].z - mz;
    const dh = out.ideal[i].y - mh;
    Sxx += dx * dx;
    Szz += dz * dz;
    Sxz += dx * dz;
    Sxh += dx * dh;
    Szh += dz * dh;
  }
  const det = Sxx * Szz - Sxz * Sxz;
  let a = 0;
  let b = 0;
  if (Math.abs(det) > 1e-6) {
    a = (Sxh * Szz - Szh * Sxz) / det;
    b = (Szh * Sxx - Sxh * Sxz) / det;
  }
  // 限制最大拟合坡度 34°，避免断崖处姿态过激
  const maxSlope = Math.tan((34 * Math.PI) / 180);
  let hx = -a;
  let hz = -b;
  const hm = Math.hypot(hx, hz);
  if (hm > maxSlope) {
    hx *= maxSlope / hm;
    hz *= maxSlope / hm;
  }
  out.normal.set(hx, 1, hz).normalize();
  out.groundAvg = mh;
  out.y = mh + SP.params.clearance;
  out.tiltDeg = (Math.acos(clamp(out.normal.y, -1, 1)) * 180) / Math.PI;

  const f = _spV1.set(Math.sin(yaw), 0, Math.cos(yaw));
  f.addScaledVector(out.normal, -f.dot(out.normal));
  if (f.lengthSq() < 1e-6) f.set(Math.sin(yaw), 0, Math.cos(yaw));
  f.normalize();
  const r = _spV2.crossVectors(out.normal, f).normalize();
  _spM4.makeBasis(r, out.normal, f);
  out.quat.setFromRotationMatrix(_spM4);
  return out;
}

/** 每条腿的三自由度解析 IK：髋偏航（Y）+ 大腿俯仰（Z）+ 小腿弯曲（Z） */
function solveSpiderIK() {
  SP.root.updateMatrixWorld(true);
  let maxErr = 0;
  let maxReach = 0;
  for (const leg of SP.legs) {
    _spV1.copy(leg.footTarget);
    SP.root.worldToLocal(_spV1);
    const dx = _spV1.x - leg.mountX;
    const dy = _spV1.y - leg.mountY;
    const dz = _spV1.z - leg.mountZ;
    const hipYaw = Math.atan2(-dz, dx);
    // 带符号径向距离：足端落在股节基座后方（水平距髋轴 < 基节长度 0.22m）时大腿反折仍可精确命中，仅在 r≈0 奇点处夹紧
    const radial = Math.hypot(dx, dz) - SPIDER_COXA;
    const r = Math.abs(radial) < 0.02 ? (radial >= 0 ? 0.02 : -0.02) : radial;
    const rawD = Math.hypot(r, dy);
    const d = clamp(rawD, Math.abs(SPIDER_FEMUR - SPIDER_TIBIA) + 0.02, SPIDER_FEMUR + SPIDER_TIBIA - 0.008);
    const cosKnee = clamp(
      (SPIDER_FEMUR * SPIDER_FEMUR + SPIDER_TIBIA * SPIDER_TIBIA - d * d) / (2 * SPIDER_FEMUR * SPIDER_TIBIA),
      -1,
      1
    );
    const kneeInner = Math.acos(cosKnee);
    const alpha = Math.atan2(dy, r);
    const cosBeta = clamp(
      (SPIDER_FEMUR * SPIDER_FEMUR + d * d - SPIDER_TIBIA * SPIDER_TIBIA) / (2 * SPIDER_FEMUR * d),
      -1,
      1
    );
    const beta = Math.acos(cosBeta);
    leg.hipAngle = hipYaw;
    leg.femurAngle = alpha + beta;
    leg.tibiaAngle = -(Math.PI - kneeInner);
    leg.hipGroup.rotation.y = leg.hipAngle;
    leg.femurGroup.rotation.z = leg.femurAngle;
    leg.kneeGroup.rotation.z = leg.tibiaAngle;
    leg.reach = rawD;
    if (rawD > maxReach) maxReach = rawD;
  }
  SP.root.updateMatrixWorld(true);
  for (const leg of SP.legs) {
    leg.footTip.getWorldPosition(leg.tipWorld);
    leg.errorMm = leg.tipWorld.distanceTo(leg.footTarget) * 1000;
    if (leg.errorMm > maxErr) maxErr = leg.errorMm;
  }
  SP.maxErrorMm = maxErr;
  SP.maxReach = maxReach;
}

/* ---------- 三角步态状态机 ---------- */
function startSpiderSwing(groupId, swingT) {
  SP.swingGroup = groupId;
  const lead = swingT * 0.95;
  const predYaw = wrapAngle(SP.yaw + SP.yawRate * lead);
  const predX = clamp(SP.pos.x + SP.vel.x * lead, -25.0, 25.0);
  const predZ = clamp(SP.pos.z + SP.vel.z * lead, -25.0, 25.0);
  // 预测摆动结束时的躯干位姿，用其评估落脚点是否落在 IK 可达域内
  computeSpiderTargetPose(predX, predZ, predYaw, _spPred);
  const predY = lerp(SP.pos.y, _spPred.y, 0.72);
  _spQInv.copy(SP.quat).slerp(_spPred.quat, 0.72).invert();
  const c = Math.cos(predYaw);
  const s = Math.sin(predYaw);
  for (const leg of SP.legs) {
    if (leg.group !== groupId) continue;
    leg.from.copy(leg.planted);
    const to = leg.to;
    legIdealPoint(leg, predX, predZ, predYaw, to);
    const hipX = predX + leg.mountX * c + leg.mountZ * s;
    const hipZ = predZ - leg.mountX * s + leg.mountZ * c;
    // 1) 水平安全夹紧：限制落脚点相对髋关节的水平距离
    const dx0 = to.x - hipX;
    const dz0 = to.z - hipZ;
    const horiz0 = Math.hypot(dx0, dz0);
    const maxHoriz = 1.24;
    if (horiz0 > maxHoriz) {
      const k = maxHoriz / horiz0;
      to.x = hipX + dx0 * k;
      to.z = hipZ + dz0 * k;
      to.y = terrainHeight(to.x, to.z);
    }
    // 2) 三维可达域夹紧：预测姿态下若超出安全腿长，沿“目标→髋”线段扫描最远可达贴地点（避免在断崖/台阶侧面落脚过远或过近）
    settleReachableFoot(leg, to, predX, predY, predZ, predYaw, SPIDER_REACH_SAFE);
    leg.t = 0;
    leg.swingDur = swingT;
    leg.lift = SP.params.stepHeight * (0.9 + (0.06 * ((leg.i * 5) % 3)) / 2);
    leg.state = 'swing';
  }
}

function updateSpiderGait(dt) {
  const speedParam = SP.params.speed;
  const swingT = clamp(0.26 - 0.055 * speedParam, 0.155, 0.245);
  SP.swingT = swingT;

  if (SP.swingGroup >= 0) {
    const g = SP.swingGroup;
    // 若对侧支撑腿伸展吃紧，则加速完成当前摆动，尽快轮到其换步（防止支撑腿被拉出可达域）
    _spQInv.copy(SP.quat).invert();
    let urgency = 0;
    for (const leg of SP.legs) {
      if (leg.group === g || leg.state !== 'stance') continue;
      const raw = spiderLegReachAt(leg, leg.planted.x, leg.planted.y, leg.planted.z, SP.pos.x, SP.pos.y, SP.pos.z).raw;
      urgency = Math.max(urgency, clamp((raw - 1.26) / 0.14, 0, 1));
    }
    const rate = ((1 + urgency * 2.2) * dt);
    let allDone = true;
    for (const leg of SP.legs) {
      if (leg.group !== g) continue;
      leg.t = Math.min(1, leg.t + rate / leg.swingDur);
      const tt = leg.t;
      const s = tt * tt * (3 - 2 * tt);
      leg.footTarget.x = lerp(leg.from.x, leg.to.x, s);
      leg.footTarget.z = lerp(leg.from.z, leg.to.z, s);
      const groundY = lerp(leg.from.y, leg.to.y, s);
      leg.footTarget.y = groundY + leg.lift * 4 * tt * (1 - tt);
      // 抬腿弧线硬保护：任何时刻都不允许足端目标飞出 IK 有效可达域
      clampFootTargetReach(leg, leg.footTarget);
      if (tt >= 1) {
        // 落地前按当前真实姿态再校验一次可达性（预测姿态与真实姿态可能有偏差）：超出则沿线段回扫最远可达贴地点
        _spQInv.copy(SP.quat).invert();
        const landInfo = spiderLegReachAt(leg, leg.to.x, leg.to.y, leg.to.z, SP.pos.x, SP.pos.y, SP.pos.z);
        if (landInfo.raw > 1.44) {
          settleReachableFoot(leg, leg.to, SP.pos.x, SP.pos.y, SP.pos.z, SP.yaw, 1.42);
        }
        leg.planted.copy(leg.to);
        leg.footTarget.copy(leg.to);
        leg.state = 'stance';
      } else {
        leg.state = 'swing';
        allDone = false;
      }
    }
    if (allDone) {
      SP.swingGroup = -1;
      SP.cooldown = 0.028 * (1 - Math.min(1, urgency));
      SP.groupSwingCount += 1;
    }
    return;
  }

  for (const leg of SP.legs) {
    if (leg.state === 'stance') leg.footTarget.copy(leg.planted);
  }
  SP.cooldown -= dt;
  if (SP.cooldown > 0) return;

  // 可达域保护：任一支撑腿接近伸展极限时立刻换步（优先级高于步幅阈值，保证足尖始终钉地）
  _spQInv.copy(SP.quat).invert();
  let strainGroup = -1;
  let strainWorst = SPIDER_REACH_MAX;
  for (const leg of SP.legs) {
    if (leg.state !== 'stance') continue;
    const raw = spiderLegReachAt(leg, leg.planted.x, leg.planted.y, leg.planted.z, SP.pos.x, SP.pos.y, SP.pos.z).raw;
    if (raw > strainWorst) {
      strainWorst = raw;
      strainGroup = leg.group;
    }
  }
  if (strainGroup >= 0) {
    startSpiderSwing(strainGroup, swingT);
    return;
  }

  // 动态步幅阈值：与足端移动速度、摆动时长匹配，保证高速下仍不超出腿长可达域
  const vFoot = Math.hypot(SP.vel.x, SP.vel.z) + Math.abs(SP.yawRate) * 1.0;
  const threshold = clamp(1.12 * vFoot * swingT + 0.06, 0.15, 0.54);
  SP.strideThreshold = threshold;

  let bestGroup = -1;
  let bestDev = 0;
  for (let g = 0; g < 2; g++) {
    let maxDev = 0;
    for (const leg of SP.legs) {
      if (leg.group !== g) continue;
      const ip = _spPose.ideal[leg.i];
      const dev = Math.hypot(leg.planted.x - ip.x, leg.planted.z - ip.z);
      if (dev > maxDev) maxDev = dev;
    }
    if (maxDev > threshold && maxDev > bestDev) {
      bestDev = maxDev;
      bestGroup = g;
    }
  }
  // 仅当对组完全着地（swingGroup === -1 即所有腿均为支撑态）且偏离超阈值时，触发整组摆动
  if (bestGroup >= 0) startSpiderSwing(bestGroup, swingT);
}

/* ---------- 重置 / 重贴地形 ---------- */
function resetSpider(px = 0, pz = 0, yaw = null) {
  SP.pos.x = px;
  SP.pos.z = pz;
  if (yaw === null) {
    const wp = SPIDER_WAYPOINTS[0];
    SP.yaw = Math.atan2(wp[0] - px, wp[1] - pz);
  } else {
    SP.yaw = wrapAngle(yaw);
  }
  SP.yawRate = 0;
  SP.speedCur = 0;
  SP.vel.set(0, 0, 0);
  SP.swingGroup = -1;
  SP.cooldown = 0;
  SP.waypointIndex = 0;
  SP.status = SP.autoCruise ? 'cruise' : 'idle';
  computeSpiderTargetPose(SP.pos.x, SP.pos.z, SP.yaw, _spPose);
  SP.pos.y = _spPose.y;
  SP.quat.copy(_spPose.quat);
  SP.normal.copy(_spPose.normal);
  SP.groundAvg = _spPose.groundAvg;
  SP.bodyClearance = SP.params.clearance;
  SP.tiltDeg = _spPose.tiltDeg;
  SP.root.position.copy(SP.pos);
  SP.root.quaternion.copy(SP.quat);
  SP.root.updateMatrixWorld(true);
  for (const leg of SP.legs) {
    legIdealPoint(leg, SP.pos.x, SP.pos.z, SP.yaw, _spV1);
    leg.planted.copy(_spV1);
    leg.footTarget.copy(_spV1);
    leg.from.copy(_spV1);
    leg.to.copy(_spV1);
    leg.state = 'stance';
    leg.t = 1;
    leg.swingDur = SP.swingT;
    leg.lift = SP.params.stepHeight;
  }
  solveSpiderIK();
  SP.focus.set(SP.pos.x, SP.pos.y + 0.1, SP.pos.z);
  updateSpiderDebug(_spPose.ideal);
}

function resnapSpiderToTerrain() {
  SP.swingGroup = -1;
  SP.cooldown = 0;
  SP.yawRate = 0;
  SP.speedCur = 0;
  SP.vel.set(0, 0, 0);
  computeSpiderTargetPose(SP.pos.x, SP.pos.z, SP.yaw, _spPose);
  SP.pos.y = _spPose.y;
  SP.quat.copy(_spPose.quat);
  SP.normal.copy(_spPose.normal);
  SP.groundAvg = _spPose.groundAvg;
  SP.bodyClearance = SP.params.clearance;
  SP.tiltDeg = _spPose.tiltDeg;
  SP.root.position.copy(SP.pos);
  SP.root.quaternion.copy(SP.quat);
  SP.root.updateMatrixWorld(true);
  for (const leg of SP.legs) {
    legIdealPoint(leg, SP.pos.x, SP.pos.z, SP.yaw, _spV1);
    leg.planted.copy(_spV1);
    leg.footTarget.copy(_spV1);
    leg.state = 'stance';
    leg.t = 1;
  }
  solveSpiderIK();
  SP.focus.set(SP.pos.x, SP.pos.y + 0.1, SP.pos.z);
  updateSpiderDebug(_spPose.ideal);
}

function setSpiderAutoCruise(v, silent = false) {
  SP.autoCruise = !!v;
  SP.status = SP.autoCruise ? 'cruise' : 'idle';
  if (!SP.autoCruise) {
    // 退出手动巡航后，重新从最近航点继续
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < SPIDER_WAYPOINTS.length; i++) {
      const d = Math.hypot(SPIDER_WAYPOINTS[i][0] - SP.pos.x, SPIDER_WAYPOINTS[i][1] - SP.pos.z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    SP.waypointIndex = best;
  }
  if (!silent && typeof HUD.onAutoCruiseChange === 'function') HUD.onAutoCruiseChange(SP.autoCruise);
}

/* ---------- 每帧更新 ---------- */
function updateSpider(dt) {
  dt = Math.min(dt, 0.05);
  if (dt <= 0) return;

  // 1) 驾驶输入 / 自动巡航
  const manualF = (Input.down('KeyW', 'ArrowUp') ? 1 : 0) - (Input.down('KeyS', 'ArrowDown') ? 1 : 0);
  const manualT = (Input.down('KeyD', 'ArrowRight') ? 1 : 0) - (Input.down('KeyA', 'ArrowLeft') ? 1 : 0);
  if ((manualF !== 0 || manualT !== 0) && SP.autoCruise) {
    setSpiderAutoCruise(false, false);
  }
  const sm = SP.params.speed;
  let targetSpeed = 0;
  let turnInput = 0;
  if (SP.autoCruise) {
    let wp = SPIDER_WAYPOINTS[SP.waypointIndex];
    let dx = wp[0] - SP.pos.x;
    let dz = wp[1] - SP.pos.z;
    let dist = Math.hypot(dx, dz);
    if (dist < 1.9) {
      SP.waypointIndex = (SP.waypointIndex + 1) % SPIDER_WAYPOINTS.length;
      wp = SPIDER_WAYPOINTS[SP.waypointIndex];
      dx = wp[0] - SP.pos.x;
      dz = wp[1] - SP.pos.z;
      dist = Math.hypot(dx, dz);
    }
    const desiredYaw = Math.atan2(dx, dz);
    const diff = angleDelta(SP.yaw, desiredYaw);
    turnInput = clamp(diff * 2.1, -1, 1);
    targetSpeed = 1.12 * sm * (Math.abs(diff) > 0.95 ? 0.42 : 1.0);
    // 前方明显上坡 / 上台阶时主动降速
    const ah = terrainHeight(SP.pos.x + Math.sin(SP.yaw) * 0.95, SP.pos.z + Math.cos(SP.yaw) * 0.95);
    const ch = terrainHeight(SP.pos.x, SP.pos.z);
    if (ah - ch > 0.42) targetSpeed *= 0.68;
    SP.status = 'cruise';
  } else {
    targetSpeed = manualF * 1.38 * sm * (manualF < 0 ? 0.62 : 1);
    turnInput = manualT;
    if (manualF === 0 && manualT === 0) SP.status = SP.swingGroup >= 0 ? 'stepping' : 'idle';
    else SP.status = 'manual';
  }

  const maxTurnRate = 1.32;
  const prevX = SP.pos.x;
  const prevZ = SP.pos.z;
  const prevY = SP.pos.y;
  const prevYaw = SP.yaw;
  const prevYawRate = SP.yawRate;
  _spPrevQuat.copy(SP.quat);
  _spPrevNormal.copy(SP.normal);
  SP.yawRate = damp(SP.yawRate, turnInput * maxTurnRate, 9, dt);
  SP.yaw = wrapAngle(SP.yaw + SP.yawRate * dt);
  SP.speedCur = damp(SP.speedCur, targetSpeed, 7, dt);
  const fwdX = Math.sin(SP.yaw);
  const fwdZ = Math.cos(SP.yaw);
  SP.vel.x = damp(SP.vel.x, fwdX * SP.speedCur, 10, dt);
  SP.vel.z = damp(SP.vel.z, fwdZ * SP.speedCur, 10, dt);
  SP.pos.x = clamp(SP.pos.x + SP.vel.x * dt, -25.2, 25.2);
  SP.pos.z = clamp(SP.pos.z + SP.vel.z * dt, -25.2, 25.2);

  // 2) 躯干目标位姿：6 足平均高度 + 拟合地面法向量 → 平滑调平
  computeSpiderTargetPose(SP.pos.x, SP.pos.z, SP.yaw, _spPose);
  SP.groundAvg = _spPose.groundAvg;
  SP.tiltDeg = _spPose.tiltDeg;
  SP.normal.copy(_spPose.normal);
  SP.pos.y = damp(SP.pos.y, _spPose.y, 11, dt);
  SP.quat.slerp(_spPose.quat, dampFactor(7.5, dt));

  // 2.5) 可达域安全闸：若本帧躯干位移/转向/下降会把任一支撑腿拉出 IK 可达域，则冻结本帧躯干运动等待换步
  _spQInv.copy(SP.quat).invert();
  let overreach = false;
  for (const leg of SP.legs) {
    if (leg.state !== 'stance') continue;
    const raw = spiderLegReachAt(leg, leg.planted.x, leg.planted.y, leg.planted.z, SP.pos.x, SP.pos.y, SP.pos.z).raw;
    if (raw > SPIDER_REACH_HARD) {
      overreach = true;
      break;
    }
  }
  if (overreach) {
    SP.pos.x = prevX;
    SP.pos.z = prevZ;
    SP.pos.y = prevY;
    SP.yaw = prevYaw;
    SP.yawRate = prevYawRate * 0.6;
    SP.speedCur *= 0.6;
    SP.vel.set(0, 0, 0);
    SP.quat.copy(_spPrevQuat);
    SP.normal.copy(_spPrevNormal);
    computeSpiderTargetPose(SP.pos.x, SP.pos.z, SP.yaw, _spPose);
    SP.groundAvg = _spPose.groundAvg;
    SP.tiltDeg = Math.acos(clamp(SP.normal.y, -1, 1)) * (180 / Math.PI);
  }
  SP.root.position.copy(SP.pos);
  SP.root.quaternion.copy(SP.quat);
  SP.root.updateMatrixWorld(true);

  // 3) 三角步态状态机 + 4) 解析 IK 反解
  updateSpiderGait(dt);
  solveSpiderIK();

  // 5) 调试透视与统计
  updateSpiderDebug(_spPose.ideal);
  SP.focus.set(SP.pos.x, SP.pos.y + 0.1, SP.pos.z);
  SP.bodyClearance = SP.pos.y - SP.groundAvg;
}

/* ---------- 模式一接口对象 ---------- */
const ModeSpider = {
  id: 0,
  name: '六足蜘蛛爬坡',
  root: new THREE.Group(),
  camera: { position: [6.9, 4.6, 7.9], target: [0.1, 1.32, 0.12] },

  init(scene) {
    SP.root = this.root;
    this.root.name = 'mode1_spider';
    // 注意：地形必须挂在 scene 上（世界坐标静止），不能挂到会被 SP.pos/quat 驱动的蜘蛛 root 上
    const terrainGroup = Terrain.init();
    SP.terrainGroup = terrainGroup;
    terrainGroup.visible = false;
    scene.add(terrainGroup);
    buildSpiderBody(this.root);
    SP.legs = SPIDER_LEG_SPECS.map((spec, i) => buildSpiderLeg(spec, this.root, i));
    SP.debug = buildSpiderDebug(scene);
    Terrain.onRebuild = () => resnapSpiderToTerrain();
    resetSpider(0, 0, null);
    return this.root;
  },

  onEnter() {
    if (SP.terrainGroup) SP.terrainGroup.visible = true;
  },
  onExit() {
    Input.clear();
    if (SP.terrainGroup) SP.terrainGroup.visible = false;
  },

  update(dt) {
    updateSpider(dt);
  },

  setDebug(v) {
    if (SP.debug) SP.debug.group.visible = !!v;
    if (v) updateSpiderDebug(_spPose.ideal);
  },

  getFocus(out) {
    return out.copy(SP.focus);
  },

  reset() {
    resetSpider(0, 0, null);
  },

  setAutoCruise(v, silent = false) {
    setSpiderAutoCruise(v, silent);
  },

  setSpeed(v) {
    SP.params.speed = v;
  },
  setStepHeight(v) {
    SP.params.stepHeight = v;
  },
  setClearance(v) {
    SP.params.clearance = v;
  },
  setSteepness(v) {
    Terrain.setSteepness(v);
  },

  getStats() {
    return {
      st2: { label: '最大末端误差', value: fmt(SP.maxErrorMm, 2), unit: 'mm' },
      st3: { label: '躯干离地', value: fmt(SP.bodyClearance, 2), unit: 'm' },
      st4: { label: '地形坡度', value: fmt(SP.tiltDeg, 1), unit: '°' },
      swingGroup: SP.swingGroup,
      autoCruise: SP.autoCruise,
    };
  },

  getState() {
    return {
      pos: { x: SP.pos.x, y: SP.pos.y, z: SP.pos.z },
      yaw: SP.yaw,
      yawRate: SP.yawRate,
      speed: SP.speedCur,
      autoCruise: SP.autoCruise,
      status: SP.status,
      waypointIndex: SP.waypointIndex,
      swingGroup: SP.swingGroup,
      groupSwingCount: SP.groupSwingCount,
      swingT: SP.swingT,
      strideThreshold: SP.strideThreshold,
      maxErrorMm: SP.maxErrorMm,
      maxReach: SP.maxReach,
      bodyClearance: SP.bodyClearance,
      groundAvg: SP.groundAvg,
      tiltDeg: SP.tiltDeg,
      debugVisible: SP.debug ? SP.debug.group.visible : false,
      params: { ...SP.params, steepness: Terrain.steepness },
      legs: SP.legs.map((leg) => ({
        id: leg.id,
        group: leg.group,
        state: leg.state,
        planted: { x: leg.planted.x, y: leg.planted.y, z: leg.planted.z },
        target: { x: leg.footTarget.x, y: leg.footTarget.y, z: leg.footTarget.z },
        tip: { x: leg.tipWorld.x, y: leg.tipWorld.y, z: leg.tipWorld.z },
        errorMm: leg.errorMm,
        reach: leg.reach,
        groundY: terrainHeight(leg.planted.x, leg.planted.z),
      })),
    };
  },
};