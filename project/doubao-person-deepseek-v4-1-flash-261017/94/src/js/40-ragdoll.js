/* ==================== 40-ragdoll.js · 模式三：多关节刚体布娃娃 Verlet 物理坠落沙盒 ==================== */

/* ---------- 沙盒地形常量：塔台 → 7 级石阶 → 缓冲平台 → 下坡 → 地面 ---------- */
const RAG_STAGE = {
  halfW: 1.25, // 台阶 / 平台 z 方向半宽
  tower: { x0: -4.45, x1: -2.6, top: 3.3 },
  steps: { x0: -2.6, run: 0.62, rise: 0.38, count: 7 }, // 末级顶面高度 3.3 - 7*0.38 = 0.64
  landing: { x0: 1.74, x1: 3.05, top: 0.64 },
  slope: { x0: 3.05, x1: 5.85, top0: 0.64, top1: 0.0 },
  startX: -2.86,
  startZ: 0.0,
};
const RAG_START_Y = RAG_STAGE.tower.top;
const RAG_REST = 0.3; // 碰撞恢复系数
const RAG_FRIC = 0.975; // 接触面切向摩擦保留系数（每子步）
const RAG_AIR = 0.9996; // 空气阻尼（每子步）
const RAG_SUBSTEP = 1 / 120; // 目标子步长

/** 解析高度场：台阶 / 塔台 / 平台为实心方块，斜坡为线性坡面，其余为地面 0 */
function ragHeight(x, z) {
  if (z < -RAG_STAGE.halfW || z > RAG_STAGE.halfW) return 0;
  if (x < RAG_STAGE.tower.x0 || x > RAG_STAGE.slope.x1) return 0;
  if (x <= RAG_STAGE.tower.x1) return RAG_STAGE.tower.top;
  if (x < RAG_STAGE.landing.x0) {
    const s = RAG_STAGE.steps;
    const i = Math.min(s.count - 1, Math.max(0, Math.floor((x - s.x0) / s.run)));
    return RAG_STAGE.tower.top - (i + 1) * s.rise;
  }
  if (x <= RAG_STAGE.landing.x1) return RAG_STAGE.landing.top;
  const sl = RAG_STAGE.slope;
  const t = (x - sl.x0) / (sl.x1 - sl.x0);
  return Math.max(0, sl.top0 * (1 - t));
}

/* ---------- 站姿骨架定义（相对脚底基准的局部坐标 / 碰撞半径 / 逆质量权重） ---------- */
const RAG_POSE_DEF = [
  ['head', 0.02, 1.58, 0.0, 0.112, 0.72],
  ['chest', 0.0, 1.28, 0.0, 0.13, 0.55],
  ['pelvis', 0.0, 0.92, 0.0, 0.112, 0.55],
  ['shoulderL', 0.0, 1.38, 0.25, 0.07, 0.9],
  ['shoulderR', 0.0, 1.38, -0.25, 0.07, 0.9],
  ['elbowL', 0.0, 1.1, 0.31, 0.06, 1.0],
  ['elbowR', 0.0, 1.1, -0.31, 0.06, 1.0],
  ['handL', 0.05, 0.84, 0.34, 0.055, 1.0],
  ['handR', 0.05, 0.84, -0.34, 0.055, 1.0],
  ['hipL', 0.0, 0.9, 0.14, 0.075, 0.9],
  ['hipR', 0.0, 0.9, -0.14, 0.075, 0.9],
  ['kneeL', 0.06, 0.49, 0.14, 0.065, 1.0],
  ['kneeR', 0.06, 0.49, -0.14, 0.065, 1.0],
  ['footL', 0.0, 0.07, 0.14, 0.06, 1.0],
  ['footR', 0.0, 0.07, -0.14, 0.06, 1.0],
];

/* 刚体骨段（距离约束） */
const RAG_BONE_DEFS = [
  ['head', 'chest'],
  ['chest', 'pelvis'],
  ['chest', 'shoulderL'],
  ['chest', 'shoulderR'],
  ['shoulderL', 'shoulderR'],
  ['shoulderL', 'pelvis'],
  ['shoulderR', 'pelvis'],
  ['shoulderL', 'elbowL'],
  ['elbowL', 'handL'],
  ['shoulderR', 'elbowR'],
  ['elbowR', 'handR'],
  ['pelvis', 'hipL'],
  ['pelvis', 'hipR'],
  ['hipL', 'hipR'],
  ['hipL', 'kneeL'],
  ['kneeL', 'footL'],
  ['hipR', 'kneeR'],
  ['kneeR', 'footR'],
];

/* 基础角度限位（两段肢体末端最小距离，防止肘 / 膝 / 颈过度折叠） */
const RAG_LIMIT_DEFS = [
  ['shoulderL', 'handL', 0.62],
  ['shoulderR', 'handR', 0.62],
  ['hipL', 'footL', 0.62],
  ['hipR', 'footR', 0.62],
  ['head', 'shoulderL', 0.58],
  ['head', 'shoulderR', 0.58],
];

/* 可视化骨段（胶囊 / 自定义部件） */
const RAG = {
  root: null,
  stage: null,
  debug: null,
  ps: [], // 粒子数组 {name,x,y,z,px,py,pz,r,w,contact}
  pmap: {},
  bones: [], // {a,b,rest}
  limits: [], // {a,b,min}
  parts: [], // {name, kind, mesh, group, ...}
  hitMeshes: [],
  state: 'stand', // 'stand' | 'fall'
  time: 0,
  gravity: 11.5,
  iterations: 6,
  substeps: 2,
  lastH: RAG_SUBSTEP,
  settled: false,
  calmT: 0,
  impactCount: 0,
  lastImpulse: null,
  com: new THREE.Vector3(),
  comVel: new THREE.Vector3(),
  comSpeed: 0,
  maxSpeed: 0,
  maxStretch: 0,
  maxLimitViolation: 0,
  minClearance: 0,
  contacts: 0,
  focus: new THREE.Vector3(0.7, 1.3, 0.0),
  dragging: false,
};

const _ragRay = new THREE.Raycaster();
const _ragNdc = new THREE.Vector2();
const _ragV1 = new THREE.Vector3();
const _ragV2 = new THREE.Vector3();
const _ragY = new THREE.Vector3();
const _ragZ = new THREE.Vector3();
const _ragX = new THREE.Vector3();
const _ragM = new THREE.Matrix4();
const _ragSA = new THREE.Vector3();
const _ragHA = new THREE.Vector3();
const _ragDBG = {};

/** 线段集合（每对点独立成段） */
function ragLineSegs(pairCount, color, opacity = 1) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pairCount * 6), 3));
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false });
  const line = new THREE.LineSegments(geo, mat);
  line.frustumCulled = false;
  line.renderOrder = 30;
  return line;
}

/* ---------- 高度场可视化舞台 ---------- */
function buildRagStage() {
  const g = new THREE.Group();
  g.name = 'ragStage';
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x050b14, roughness: 0.95, metalness: 0.04 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(70, 64), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  floor.receiveShadow = true;
  g.add(floor);
  const grid = new THREE.GridHelper(140, 70, 0x3f86b8, 0x1b415c);
  grid.position.y = -0.008;
  grid.material.transparent = true;
  grid.material.opacity = 0.22;
  grid.material.depthWrite = false;
  g.add(grid);

  const S = RAG_STAGE;
  const concrete = new THREE.MeshStandardMaterial({ color: 0x39485a, roughness: 0.84, metalness: 0.1 });
  const concreteDark = new THREE.MeshStandardMaterial({ color: 0x25303d, roughness: 0.86, metalness: 0.12 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x44566a, roughness: 0.78, metalness: 0.12 });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0xff9a2a, emissive: 0xff6a00, emissiveIntensity: 0.55, roughness: 0.4, metalness: 0.2 });
  const cyanMat = new THREE.MeshStandardMaterial({ color: 0x0b3b46, emissive: 0x38e2ff, emissiveIntensity: 1.6, roughness: 0.3 });

  const depth = S.halfW * 2;
  const addBox = (w, h, d, mat, x, y, z, rotZ) => {
    const m = addMesh(g, rbox(w, h, d, 0.035, 2), mat, { pos: [x, y, z], rot: rotZ ? [0, 0, rotZ] : null });
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // 塔台（布娃娃站立的起始平台）
  const tw = S.tower.x1 - S.tower.x0;
  addBox(tw, S.tower.top, depth, concreteDark, (S.tower.x0 + S.tower.x1) / 2, S.tower.top / 2, 0);
  // 塔台顶部甲板 + 警示边 + 青色灯带
  addBox(tw + 0.04, 0.07, depth + 0.04, deckMat, (S.tower.x0 + S.tower.x1) / 2, S.tower.top - 0.035, 0);
  addBox(0.05, 0.075, depth + 0.05, amberMat, S.tower.x1 - 0.03, S.tower.top - 0.008, 0);
  addBox(0.04, 0.06, depth - 0.3, cyanMat, S.tower.x0 + 0.03, S.tower.top - 0.09, 0);
  // 塔台竖向装饰肋条
  for (const sx of [-4.15, -3.55]) {
    addBox(0.12, S.tower.top - 0.2, 0.12, deckMat, sx, (S.tower.top - 0.2) / 2, S.halfW + 0.02);
    addBox(0.12, S.tower.top - 0.2, 0.12, deckMat, sx, (S.tower.top - 0.2) / 2, -S.halfW - 0.02);
  }

  // 7 级石阶（实心方柱）
  for (let i = 0; i < S.steps.count; i++) {
    const top = S.tower.top - (i + 1) * S.steps.rise;
    const x0 = S.steps.x0 + i * S.steps.run;
    const xc = x0 + S.steps.run / 2;
    addBox(S.steps.run, top, depth, concrete, xc, top / 2, 0);
    // 踏面前缘警示条（琥珀色）+ 台阶顶面浅色防滑条
    addBox(0.045, 0.03, depth - 0.08, amberMat, x0 + S.steps.run - 0.035, top - 0.005, 0);
    addBox(S.steps.run - 0.12, 0.018, 0.5, deckMat, xc - 0.03, top + 0.004, S.halfW - 0.38);
    addBox(S.steps.run - 0.12, 0.018, 0.5, deckMat, xc - 0.03, top + 0.004, -S.halfW + 0.38);
  }

  // 缓冲平台
  const landW = S.landing.x1 - S.landing.x0;
  addBox(landW, S.landing.top, depth, concrete, (S.landing.x0 + S.landing.x1) / 2, S.landing.top / 2, 0);
  addBox(landW - 0.1, 0.05, depth - 0.1, deckMat, (S.landing.x0 + S.landing.x1) / 2, S.landing.top - 0.02, 0);
  addBox(0.045, 0.03, depth - 0.08, amberMat, S.landing.x1 - 0.035, S.landing.top - 0.005, 0);

  // 下坡斜面
  const sl = S.slope;
  const runX = sl.x1 - sl.x0;
  const dropY = sl.top0 - sl.top1;
  const slopeLen = Math.hypot(runX, dropY);
  const ang = Math.atan2(dropY, runX);
  const nx = Math.sin(ang);
  const ny = Math.cos(ang);
  const midX = (sl.x0 + sl.x1) / 2;
  const midY = (sl.top0 + sl.top1) / 2;
  const ramp = addBox(slopeLen, 0.12, depth, concrete, midX - nx * 0.06, midY - ny * 0.06, 0, -ang);
  ramp.receiveShadow = true;
  // 坡面浅色防滑条 + 坡底青色落点环
  const rampTop = addBox(slopeLen - 0.2, 0.02, 0.55, deckMat, midX - nx * 0.005, midY + ny * 0.004, S.halfW - 0.4, -ang);
  rampTop.castShadow = false;
  const rampTop2 = addBox(slopeLen - 0.2, 0.02, 0.55, deckMat, midX - nx * 0.005, midY + ny * 0.004, -S.halfW + 0.4, -ang);
  rampTop2.castShadow = false;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.52, 0.6, 48),
    new THREE.MeshBasicMaterial({ color: 0x3fdcff, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(6.85, 0.012, 0);
  g.add(ring);
  const ring2 = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.24, 32),
    new THREE.MeshBasicMaterial({ color: 0x3fdcff, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
  );
  ring2.rotation.x = -Math.PI / 2;
  ring2.position.set(6.85, 0.012, 0);
  g.add(ring2);

  // 侧向边界灯带（沿楼梯两侧的细装饰，不参与碰撞）
  for (const side of [-1, 1]) {
    const rail = addBox(tw - 0.2, 0.05, 0.06, cyanMat, (S.tower.x0 + S.tower.x1) / 2, S.tower.top + 0.03, side * (S.halfW - 0.05));
    rail.castShadow = false;
  }

  // 模式三补光（正面偏左，照亮台阶立面与布娃娃）
  const fill = new THREE.DirectionalLight(0xcfe2ff, 1.0);
  fill.position.set(3.0, 6.5, 10.5);
  g.add(fill);
  g.add(fill.target);
  return g;
}

/* ---------- 粒子与约束初始化 ---------- */
function initRagParticles() {
  RAG.ps.length = 0;
  RAG.pmap = {};
  RAG.bones.length = 0;
  RAG.limits.length = 0;
  for (const [name, x, y, z, r, w] of RAG_POSE_DEF) {
    const p = { name, x, y, z, px: x, py: y, pz: z, restX: x, restY: y, restZ: z, r, w, contact: false };
    RAG.ps.push(p);
    RAG.pmap[name] = p;
  }
  for (const [a, b] of RAG_BONE_DEFS) {
    const pa = RAG.pmap[a];
    const pb = RAG.pmap[b];
    const rest = Math.hypot(pa.restX - pb.restX, pa.restY - pb.restY, pa.restZ - pb.restZ);
    RAG.bones.push({ a: pa, b: pb, rest });
  }
  for (const [a, b, k] of RAG_LIMIT_DEFS) {
    const pa = RAG.pmap[a];
    const pb = RAG.pmap[b];
    const rest = Math.hypot(pa.restX - pb.restX, pa.restY - pb.restY, pa.restZ - pb.restZ);
    RAG.limits.push({ a: pa, b: pb, min: rest * k });
  }
}

/* ---------- 布娃娃外观建模（头 / 胸 / 腹 / 双上臂 / 双前臂 / 双大腿 / 双小腿） ---------- */
function buildRagModel(root) {
  RAG.parts.length = 0;
  RAG.hitMeshes.length = 0;
  const P = RAG.pmap;
  const restLen = (a, b) => Math.hypot(P[a].restX - P[b].restX, P[a].restY - P[b].restY, P[a].restZ - P[b].restZ);

  const registerHit = (part, a, b, offset, radius) => {
    const hit = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
    hit.userData = { part, a, b, ox: offset ? offset[0] : 0, oy: offset ? offset[1] : 0, oz: offset ? offset[2] : 0, mid: !!(offset && offset[3]) };
    root.add(hit);
    RAG.hitMeshes.push(hit);
    return hit;
  };
  void registerHit;

  /* 1) 躯干（胸—腹） */
  const torsoLen = restLen('chest', 'pelvis');
  const torso = new THREE.Group();
  torso.name = 'ragTorso';
  root.add(torso);
  addMesh(torso, rbox(0.25, torsoLen + 0.1, 0.36, 0.085, 3), MAT.dummyWhite, { pos: [0, 0, 0], receive: true });
  // 胸甲 / 反应堆核心 / 背包 / 腹甲
  addMesh(torso, rbox(0.05, 0.16, 0.24, 0.02, 2), MAT.dummyDark, { pos: [-0.13, 0.06, 0] });
  addMesh(torso, rbox(0.022, 0.05, 0.15, 0.008, 1), MAT.dummyGlow, { pos: [0.126, 0.1, 0], cast: false });
  addMesh(torso, rbox(0.022, 0.03, 0.1, 0.006, 1), MAT.dummyAmber, { pos: [0.126, -0.08, 0], cast: false });
  addMesh(torso, rbox(0.02, 0.05, 0.2, 0.008, 1), MAT.dummyDark, { pos: [0.125, -0.02, 0] });
  addMesh(torso, new THREE.CylinderGeometry(0.05, 0.06, 0.05, 16), MAT.dummyDark, { pos: [0, torsoLen / 2 + 0.02, 0] });
  addMesh(torso, new THREE.CylinderGeometry(0.11, 0.12, 0.06, 16), MAT.dummyDark, { pos: [0, -torsoLen / 2 - 0.01, 0] });
  RAG.torso = torso;

  /* 2) 头（球 + 发光目镜 + 耳罩） */
  const head = new THREE.Group();
  head.name = 'ragHead';
  root.add(head);
  addMesh(head, new THREE.SphereGeometry(0.128, 24, 18), MAT.dummyLight, { receive: true });
  addMesh(head, rbox(0.07, 0.085, 0.2, 0.028, 2), MAT.dummyDark, { pos: [0.095, 0.005, 0] });
  addMesh(head, rbox(0.022, 0.036, 0.155, 0.008, 1), MAT.dummyGlow, { pos: [0.128, 0.005, 0], cast: false });
  for (const side of [-1, 1]) {
    addMesh(head, new THREE.CylinderGeometry(0.05, 0.05, 0.035, 14), MAT.dummyAmber, { pos: [0, 0.01, side * 0.12], rot: [Math.PI / 2, 0, 0] });
  }
  addMesh(head, rbox(0.12, 0.035, 0.16, 0.014, 2), MAT.dummyAmber, { pos: [-0.02, 0.118, 0] });
  RAG.head = head;
  // 颈部（胸—头 胶囊）
  const neck = addMesh(root, new THREE.CapsuleGeometry(0.048, 0.2, 4, 12), MAT.dummyDark, {});
  neck.castShadow = true;

  /* 3) 骨盆 */
  const pelvis = new THREE.Group();
  pelvis.name = 'ragPelvis';
  root.add(pelvis);
  addMesh(pelvis, rbox(0.25, 0.2, 0.35, 0.07, 3), MAT.dummyWhite, { receive: true });
  addMesh(pelvis, rbox(0.26, 0.06, 0.36, 0.025, 2), MAT.dummyDark, { pos: [0, 0.055, 0] });
  addMesh(pelvis, rbox(0.03, 0.055, 0.09, 0.012, 1), MAT.dummyAmber, { pos: [0.13, 0.055, 0], cast: false });
  RAG.pelvis = pelvis;

  /* 4) 四肢胶囊（骨段 a→b） */
  const limb = (name, a, b, radius, mat, pad) => {
    const len = restLen(a, b);
    const mesh = addMesh(root, new THREE.CapsuleGeometry(radius, Math.max(0.04, len - 2 * radius * 0.75 + (pad || 0)), 5, 14), mat, {});
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    RAG.parts.push({ name, kind: 'segment', a: P[a], b: P[b], mesh });
    return mesh;
  };
  limb('upperArmL', 'shoulderL', 'elbowL', 0.062, MAT.dummyWhite);
  limb('upperArmR', 'shoulderR', 'elbowR', 0.062, MAT.dummyWhite);
  limb('forearmL', 'elbowL', 'handL', 0.052, MAT.dummyLight);
  limb('forearmR', 'elbowR', 'handR', 0.052, MAT.dummyLight);
  limb('thighL', 'hipL', 'kneeL', 0.085, MAT.dummyWhite, 0.02);
  limb('thighR', 'hipR', 'kneeR', 0.085, MAT.dummyWhite, 0.02);
  limb('shinL', 'kneeL', 'footL', 0.065, MAT.dummyLight, 0.01);
  limb('shinR', 'kneeR', 'footR', 0.065, MAT.dummyLight, 0.01);

  /* 5) 手、脚（独立朝向部件） */
  const handMat = MAT.dummyDark;
  for (const side of ['L', 'R']) {
    const hand = new THREE.Group();
    hand.name = 'ragHand' + side;
    root.add(hand);
    addMesh(hand, new THREE.SphereGeometry(0.064, 14, 10), handMat, {});
    addMesh(hand, new THREE.TorusGeometry(0.055, 0.014, 6, 16), MAT.dummyAmber, { pos: [-0.02, 0, 0], rot: [0, Math.PI / 2, 0], cast: false });
    RAG['hand' + side] = hand;
    const foot = new THREE.Group();
    foot.name = 'ragFoot' + side;
    root.add(foot);
    addMesh(foot, rbox(0.25, 0.08, 0.12, 0.03, 2), MAT.dummyDark, { pos: [0.055, 0, 0], receive: true });
    addMesh(foot, rbox(0.21, 0.022, 0.11, 0.01, 1), MAT.dummyAmber, { pos: [0.055, -0.042, 0], cast: false });
    RAG['foot' + side] = foot;
  }

  /* 6) 关节球（肘 / 膝 / 肩 / 髋） */
  const jointDefs = [
    ['elbowL', 0.06, MAT.dummyAmber],
    ['elbowR', 0.06, MAT.dummyAmber],
    ['kneeL', 0.064, MAT.dummyAmber],
    ['kneeR', 0.064, MAT.dummyAmber],
    ['shoulderL', 0.068, MAT.dummyDark],
    ['shoulderR', 0.068, MAT.dummyDark],
    ['hipL', 0.072, MAT.dummyDark],
    ['hipR', 0.072, MAT.dummyDark],
  ];
  for (const [name, r, mat] of jointDefs) {
    const m = addMesh(root, new THREE.SphereGeometry(r, 12, 10), mat, {});
    m.castShadow = true;
    RAG.parts.push({ name: 'joint_' + name, kind: 'point', a: P[name], mesh: m });
  }

  /* 7) 拾取用碰撞球（对应各主要部位，方便鼠标点击施加冲击） */
  const hits = [
    ['chest', 'chest', 'pelvis', [0, 0.1, 0], 0.34],
    ['head', 'head', null, null, 0.25],
    ['pelvis', 'pelvis', 'hipL', [0, 0, 0], 0.27],
    ['upperArmL', 'shoulderL', 'elbowL', [0, 0, 0, 1], 0.2],
    ['upperArmR', 'shoulderR', 'elbowR', [0, 0, 0, 1], 0.2],
    ['forearmL', 'elbowL', 'handL', [0, 0, 0, 1], 0.18],
    ['forearmR', 'elbowR', 'handR', [0, 0, 0, 1], 0.18],
    ['thighL', 'hipL', 'kneeL', [0, 0, 0, 1], 0.25],
    ['thighR', 'hipR', 'kneeR', [0, 0, 0, 1], 0.25],
    ['shinL', 'kneeL', 'footL', [0, 0, 0, 1], 0.22],
    ['shinR', 'kneeR', 'footR', [0, 0, 0, 1], 0.22],
    ['footL', 'footL', null, null, 0.16],
    ['footR', 'footR', null, null, 0.16],
  ];
  for (const [part, a, b, off, r] of hits) {
    const hit = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
    hit.userData = { part, a, b: b || null, mid: !!(off && off[3]), oy: off ? off[1] : 0 };
    root.add(hit);
    RAG.hitMeshes.push(hit);
  }
  RAG.neckMesh = neck;
}

/* 用两轴构造正交基给部件定姿（y = 主轴，zHint = 侧向提示，x = y × z 朝前） */
function ragSetBasis(obj, yAxis, zHint) {
  _ragY.copy(yAxis).normalize();
  _ragZ.copy(zHint);
  _ragZ.addScaledVector(_ragY, -_ragZ.dot(_ragY));
  if (_ragZ.lengthSq() < 1e-8) _ragZ.set(0.001, 0, 1);
  _ragZ.normalize();
  _ragX.crossVectors(_ragY, _ragZ);
  _ragM.makeBasis(_ragX, _ragY, _ragZ);
  obj.quaternion.setFromRotationMatrix(_ragM);
}

/* ---------- 姿态复位：塔台顶站立 ---------- */
function ragResetPose() {
  const ox = RAG_STAGE.startX;
  const oy = RAG_START_Y;
  const oz = RAG_STAGE.startZ;
  for (const p of RAG.ps) {
    p.x = p.px = p.restX + ox;
    p.y = p.py = p.restY + oy;
    p.z = p.pz = p.restZ + oz;
    p.contact = false;
  }
  RAG.state = 'stand';
  RAG.time = 0;
  RAG.settled = false;
  RAG.calmT = 0;
  RAG.impactCount = 0;
  RAG.lastImpulse = null;
  RAG.comSpeed = 0;
  RAG.maxSpeed = 0;
  RAG.maxStretch = 0;
  RAG.maxLimitViolation = 0;
  ragUpdateVisuals();
  ragComputeStats(RAG_SUBSTEP);
  RAG.focus.set(1.3, 1.55, 0.0);
  updateRagDebug();
}

/* ---------- 物理：单子步 Verlet 积分 + 多迭代约束投影 ---------- */
function ragSubstep(h) {
  RAG.lastH = h;
  const g = RAG.gravity;
  const hh = h * h;
  const ps = RAG.ps;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    const vx = (p.x - p.px) * RAG_AIR;
    const vy = (p.y - p.py) * RAG_AIR;
    const vz = (p.z - p.pz) * RAG_AIR;
    p.px = p.x;
    p.py = p.y;
    p.pz = p.z;
    p.x += vx;
    p.y += vy - g * hh;
    p.z += vz;
    p.contact = false;
  }
  const iters = RAG.iterations;
  for (let it = 0; it < iters; it++) {
    // 两遍 Gauss–Seidel 骨段扫描：在不改变迭代滑块语义的前提下提高约束链收敛度
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < RAG.bones.length; k++) {
        const b = RAG.bones[k];
        ragProject(b.a, b.b, b.rest);
      }
      for (let k = 0; k < RAG.limits.length; k++) {
        const l = RAG.limits[k];
        const d = ragDist(l.a, l.b);
        if (d < l.min) ragProject(l.a, l.b, l.min);
      }
    }
    for (let i = 0; i < ps.length; i++) ragCollideParticle(ps[i]);
  }
  // 全局安全边界
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (p.x < -16) { p.x = -16; p.px = p.x; }
    else if (p.x > 16) { p.x = 16; p.px = p.x; }
    if (p.z < -12) { p.z = -12; p.pz = p.z; }
    else if (p.z > 12) { p.z = 12; p.pz = p.z; }
    if (p.y > 14) { p.y = 14; p.py = p.y; }
    if (!Number.isFinite(p.x + p.y + p.z)) {
      p.x = p.px = p.restX + RAG_STAGE.startX;
      p.y = p.py = p.restY + RAG_START_Y;
      p.z = p.pz = p.restZ + RAG_STAGE.startZ;
    }
  }
}

function ragDist(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** 位置投影：把 a–b 距离推向 target（按逆质量权重分配修正量） */
function ragProject(a, b, target) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (d < 1e-6) return;
  const diff = (d - target) / d;
  const ws = a.w + b.w;
  const ka = a.w / ws;
  const kb = b.w / ws;
  a.x += dx * diff * ka;
  a.y += dy * diff * ka;
  a.z += dz * diff * ka;
  b.x -= dx * diff * kb;
  b.y -= dy * diff * kb;
  b.z -= dz * diff * kb;
}

/** 与高度场碰撞：台阶立面阻挡 + 地面 / 台阶顶面 / 斜坡 投影 + 摩擦与恢复系数 */
function ragCollideParticle(p) {
  let hgt = ragHeight(p.x, p.z);
  if (hgt > p.y + p.r + 0.1) {
    // 粒子从侧面撞上更高的台阶立面：回退水平位移并清掉水平速度
    p.x = p.px;
    p.z = p.pz;
    p.px = p.x;
    p.pz = p.z;
    hgt = ragHeight(p.x, p.z);
  }
  const floor = hgt + p.r;
  if (p.y < floor) {
    const pen = floor - p.y;
    p.y = floor;
    if (!p.contact) {
      p.contact = true;
      const vx = p.x - p.px;
      const vz = p.z - p.pz;
      const vyBefore = p.y - p.py - pen; // 穿透修正前的竖直位移（下落为负）
      let vyAfter = 0;
      if (vyBefore < 0) {
        vyAfter = -vyBefore * RAG_REST;
        if (vyAfter < 0.0012) vyAfter = 0; // 微速度归零，促使最终静止
      } else {
        vyAfter = vyBefore;
      }
      if (Math.hypot(vx, vz) < 0.0014 && Math.abs(vyBefore) < 0.0014) {
        // 静摩擦：接触且几乎静止的粒子直接锁定，避免缓慢蠕滑
        p.px = p.x;
        p.pz = p.z;
        p.py = p.y;
      } else {
        p.py = p.y - vyAfter;
        p.px = p.x - vx * RAG_FRIC;
        p.pz = p.z - vz * RAG_FRIC;
      }
    }
  }
}

/* ---------- 冲击 / 交互 ---------- */
function ragApplyImpulseTo(particleNames, dir, speed) {
  if (RAG.state !== 'fall') ragRelease(false);
  _ragV1.copy(dir).normalize();
  _ragV1.y += 0.26;
  _ragV1.normalize();
  const hRef = RAG.lastH || RAG_SUBSTEP;
  for (const [name, share] of particleNames) {
    const p = RAG.pmap[name];
    if (!p) continue;
    p.px -= _ragV1.x * speed * share * hRef;
    p.py -= _ragV1.y * speed * share * hRef;
    p.pz -= _ragV1.z * speed * share * hRef;
  }
  RAG.settled = false;
  RAG.calmT = 0;
  RAG.impactCount++;
  RAG.lastImpulse = { part: null, speed };
}

function ragApplyHit(def, dir, speed, point) {
  if (RAG.state !== 'fall') ragRelease(false);
  _ragV1.copy(dir).normalize();
  _ragV1.y += 0.24;
  _ragV1.normalize();
  const hRef = RAG.lastH || RAG_SUBSTEP;
  const names = [];
  if (def.a) names.push([def.a, def.b ? 0.62 : 1.0]);
  if (def.b) names.push([def.b, 0.38]);
  for (const [name, share] of names) {
    const p = RAG.pmap[name];
    if (!p) continue;
    p.px -= _ragV1.x * speed * share * hRef;
    p.py -= _ragV1.y * speed * share * hRef;
    p.pz -= _ragV1.z * speed * share * hRef;
  }
  RAG.settled = false;
  RAG.calmT = 0;
  RAG.impactCount++;
  RAG.lastImpulse = {
    part: def.part,
    speed,
    point: point ? { x: point.x, y: point.y, z: point.z } : null,
    dv: { x: _ragV1.x * speed, y: _ragV1.y * speed, z: _ragV1.z * speed },
  };
}

/** 释放坠落：解除站姿锁定并给一点向前的初速度（前倾倒向台阶） */
function ragRelease(withPush = true) {
  if (RAG.state === 'fall') return;
  RAG.state = 'fall';
  RAG.time = 0;
  RAG.settled = false;
  RAG.calmT = 0;
  if (withPush) {
    const hRef = RAG.lastH || RAG_SUBSTEP;
    const fwd = 1.6;
    // 上身快、脚慢 → 释放瞬间获得前倾角动量，自然前倾倒向台阶
    const k = {
      head: 1.22,
      chest: 1.18,
      shoulderL: 1.12,
      shoulderR: 1.12,
      elbowL: 1.05,
      elbowR: 1.05,
      handL: 0.98,
      handR: 0.98,
      pelvis: 0.92,
      hipL: 0.84,
      hipR: 0.84,
      kneeL: 0.76,
      kneeR: 0.76,
      footL: 0.6,
      footR: 0.6,
    };
    for (const p of RAG.ps) {
      p.px -= fwd * (k[p.name] !== undefined ? k[p.name] : 0.85) * hRef;
    }
  }
}

function ragPushRandom() {
  if (RAG.state !== 'fall') ragRelease(false);
  const ang = Math.random() * Math.PI * 2;
  _ragV2.set(Math.cos(ang), 0, Math.sin(ang));
  ragApplyImpulseTo(
    [
      ['chest', 0.4],
      ['pelvis', 0.35],
      ['shoulderL', 0.25],
      ['shoulderR', 0.25],
      ['head', 0.2],
    ],
    _ragV2,
    4.2 + Math.random() * 1.4
  );
  // 让身体带一点扭转
  const twist = (Math.random() - 0.5) * 2.4;
  for (const [n, sgn] of [
    ['shoulderL', 1],
    ['shoulderR', -1],
    ['handL', 1],
    ['handR', -1],
  ]) {
    const p = RAG.pmap[n];
    const hRef = RAG.lastH || RAG_SUBSTEP;
    p.px -= -Math.sin(ang) * twist * sgn * 0.25 * hRef;
    p.pz -= Math.cos(ang) * twist * sgn * 0.25 * hRef;
  }
  RAG.lastImpulse.part = 'torso';
}

function ragTorsoImpulse() {
  if (RAG.state !== 'fall') ragRelease(false);
  const ang = Math.random() * Math.PI * 2;
  _ragV2.set(Math.cos(ang), 0, Math.sin(ang));
  ragApplyImpulseTo(
    [
      ['chest', 0.5],
      ['shoulderL', 0.2],
      ['shoulderR', 0.2],
      ['head', 0.25],
      ['pelvis', 0.2],
    ],
    _ragV2,
    6.4 + Math.random() * 1.6
  );
  RAG.lastImpulse.part = 'torso';
}

/* ---------- 外观同步 ---------- */
function ragUpdateVisuals() {
  const P = RAG.pmap;
  // 骨段胶囊
  for (const part of RAG.parts) {
    if (part.kind === 'segment') {
      _ragV1.set(part.b.x - part.a.x, part.b.y - part.a.y, part.b.z - part.a.z);
      const len = _ragV1.length();
      part.mesh.position.set((part.a.x + part.b.x) / 2, (part.a.y + part.b.y) / 2, (part.a.z + part.b.z) / 2);
      if (len > 1e-6) alignYToDir(part.mesh, _ragV1);
    } else {
      part.mesh.position.set(part.a.x, part.a.y, part.a.z);
    }
  }
  // 侧向基准（肩连线 / 髋连线）
  const sideS = _ragSA.set(P.shoulderL.x - P.shoulderR.x, P.shoulderL.y - P.shoulderR.y, P.shoulderL.z - P.shoulderR.z);
  const sideH = _ragHA.set(P.hipL.x - P.hipR.x, P.hipL.y - P.hipR.y, P.hipL.z - P.hipR.z);
  // 躯干
  RAG.torso.position.set((P.chest.x + P.pelvis.x) / 2, (P.chest.y + P.pelvis.y) / 2, (P.chest.z + P.pelvis.z) / 2);
  _ragV1.set(P.chest.x - P.pelvis.x, P.chest.y - P.pelvis.y, P.chest.z - P.pelvis.z);
  ragSetBasis(RAG.torso, _ragV1, sideH);
  // 颈部
  RAG.neckMesh.position.set((P.chest.x + P.head.x) / 2, (P.chest.y + P.head.y) / 2, (P.chest.z + P.head.z) / 2);
  _ragV1.set(P.head.x - P.chest.x, P.head.y - P.chest.y, P.head.z - P.chest.z);
  if (_ragV1.lengthSq() > 1e-8) alignYToDir(RAG.neckMesh, _ragV1);
  // 头
  RAG.head.position.set(P.head.x, P.head.y, P.head.z);
  ragSetBasis(RAG.head, _ragV1, sideS);
  // 骨盆
  RAG.pelvis.position.set(P.pelvis.x, P.pelvis.y, P.pelvis.z);
  _ragV1.set(P.chest.x - P.pelvis.x, P.chest.y - P.pelvis.y, P.chest.z - P.pelvis.z);
  ragSetBasis(RAG.pelvis, _ragV1, sideH);
  // 手 / 脚
  for (const side of ['L', 'R']) {
    const hand = RAG['hand' + side];
    const hp = P['hand' + side];
    const ep = P['elbow' + side];
    hand.position.set(hp.x, hp.y, hp.z);
    _ragV1.set(hp.x - ep.x, hp.y - ep.y, hp.z - ep.z);
    if (_ragV1.lengthSq() > 1e-8) ragSetBasis(hand, _ragV1, sideS);
    // 脚：局部 y 沿小腿向上，z 沿髋侧向，x 朝前
    const foot = RAG['foot' + side];
    const fp = P['foot' + side];
    const kp = P['knee' + side];
    foot.position.set(fp.x, fp.y, fp.z);
    _ragV1.set(kp.x - fp.x, kp.y - fp.y, kp.z - fp.z);
    ragSetBasis(foot, _ragV1, sideH);
  }
  // 拾取球位置
  for (const h of RAG.hitMeshes) {
    const d = h.userData;
    const pa = P[d.a];
    if (d.mid && d.b) {
      const pb = P[d.b];
      h.position.set((pa.x + pb.x) / 2, (pa.y + pb.y) / 2 + (d.oy || 0), (pa.z + pb.z) / 2);
    } else {
      h.position.set(pa.x, pa.y + (d.oy || 0), pa.z);
    }
  }
}

/* ---------- 调试层：骨架线 + 粒子点 + 角度限位虚线 ---------- */
function buildRagDebug(scene) {
  const group = new THREE.Group();
  group.name = 'ragDebugOverlay';
  group.visible = false;
  const boneLine = ragLineSegs(RAG.bones.length, 0x74e8ff, 1);
  group.add(boneLine);
  const limitLine = ragLineSegs(RAG.limits.length, 0xffb020, 0.8);
  group.add(limitLine);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xffb020, depthTest: false, transparent: true, opacity: 0.95 });
  const dots = [];
  for (let i = 0; i < RAG.ps.length; i++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), dotMat);
    d.renderOrder = 32;
    group.add(d);
    dots.push(d);
  }
  _ragDBG.boneLine = boneLine;
  _ragDBG.limitLine = limitLine;
  _ragDBG.dots = dots;
  scene.add(group);
  return group;
}

function updateRagDebug() {
  const g = RAG.debug;
  if (!g || !g.visible) return;
  const arr = _ragDBG.boneLine.geometry.attributes.position.array;
  for (let i = 0; i < RAG.bones.length; i++) {
    const b = RAG.bones[i];
    arr[i * 6] = b.a.x;
    arr[i * 6 + 1] = b.a.y;
    arr[i * 6 + 2] = b.a.z;
    arr[i * 6 + 3] = b.b.x;
    arr[i * 6 + 4] = b.b.y;
    arr[i * 6 + 5] = b.b.z;
  }
  _ragDBG.boneLine.geometry.attributes.position.needsUpdate = true;
  const larr = _ragDBG.limitLine.geometry.attributes.position.array;
  for (let i = 0; i < RAG.limits.length; i++) {
    const l = RAG.limits[i];
    larr[i * 6] = l.a.x;
    larr[i * 6 + 1] = l.a.y;
    larr[i * 6 + 2] = l.a.z;
    larr[i * 6 + 3] = l.b.x;
    larr[i * 6 + 4] = l.b.y;
    larr[i * 6 + 5] = l.b.z;
  }
  _ragDBG.limitLine.geometry.attributes.position.needsUpdate = true;
  for (let i = 0; i < RAG.ps.length; i++) {
    _ragDBG.dots[i].position.set(RAG.ps[i].x, RAG.ps[i].y, RAG.ps[i].z);
  }
}

/* ---------- 统计量（质心 / 速度 / 约束误差 / 离地间隙） ---------- */
function ragComputeStats(h) {
  const ps = RAG.ps;
  const n = ps.length;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  let vx = 0;
  let vy = 0;
  let vz = 0;
  let maxSpeed = 0;
  let minClear = 1e9;
  let contacts = 0;
  const invH = h > 1e-6 ? 1 / h : 120;
  for (let i = 0; i < n; i++) {
    const p = ps[i];
    cx += p.x;
    cy += p.y;
    cz += p.z;
    const dvx = (p.x - p.px) * invH;
    const dvy = (p.y - p.py) * invH;
    const dvz = (p.z - p.pz) * invH;
    vx += dvx;
    vy += dvy;
    vz += dvz;
    const sp = Math.sqrt(dvx * dvx + dvy * dvy + dvz * dvz);
    if (sp > maxSpeed) maxSpeed = sp;
    const cl = p.y - ragHeight(p.x, p.z) - p.r;
    if (cl < minClear) minClear = cl;
    if (p.contact) contacts++;
  }
  RAG.com.set(cx / n, cy / n, cz / n);
  RAG.comVel.set(vx / n, vy / n, vz / n);
  RAG.comSpeed = RAG.comVel.length();
  RAG.maxSpeed = maxSpeed;
  RAG.contacts = contacts;
  RAG.minClearance = minClear === 1e9 ? 0 : minClear;
  let maxStretch = 0;
  for (let i = 0; i < RAG.bones.length; i++) {
    const b = RAG.bones[i];
    const e = Math.abs(ragDist(b.a, b.b) - b.rest);
    if (e > maxStretch) maxStretch = e;
  }
  let maxLim = 0;
  for (let i = 0; i < RAG.limits.length; i++) {
    const l = RAG.limits[i];
    const d = ragDist(l.a, l.b);
    if (d < l.min) {
      const e = l.min - d;
      if (e > maxLim) maxLim = e;
    }
  }
  RAG.maxStretch = maxStretch;
  RAG.maxLimitViolation = maxLim;
}

/* ---------- 每帧更新 ---------- */
function updateRagdoll(dt) {
  dt = Math.min(dt, 0.05);
  if (dt <= 0) return;
  if (RAG.state === 'fall') {
    RAG.time += dt;
    const sub = Math.max(1, Math.min(8, Math.round(dt / RAG_SUBSTEP)));
    const h = dt / sub;
    RAG.substeps = sub;
    for (let s = 0; s < sub; s++) ragSubstep(h);
    ragComputeStats(h);
    // 静止判定：质心速度与最大粒子速度持续很低
    if (RAG.comSpeed < 0.1 && RAG.maxSpeed < 0.7) {
      RAG.calmT += dt;
      if (RAG.calmT > 0.9) RAG.settled = true;
    } else {
      RAG.calmT = 0;
      RAG.settled = false;
    }
  } else {
    RAG.substeps = 1;
    ragComputeStats(RAG_SUBSTEP);
  }
  ragUpdateVisuals();
  // 跟拍焦点：沙盒中心与质心之间（轻微跟随，始终保留整条楼梯构图）
  _ragV1.set(1.3, 1.5, 0).lerp(RAG.com, 0.1);
  RAG.focus.lerp(_ragV1, dampFactor(3.4, dt));
  updateRagDebug();
}

/* ---------- 指针交互：点击任意身体部位施加冲击力 ---------- */
function ragRayFromEvent(e, camera) {
  const rect = renderer.domElement.getBoundingClientRect();
  _ragNdc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  _ragRay.setFromCamera(_ragNdc, camera);
}

function ragPickHit(e, camera) {
  ragRayFromEvent(e, camera);
  const hits = _ragRay.intersectObjects(RAG.hitMeshes, false);
  return hits.length ? hits[0] : null;
}

/* ---------- 面板控件绑定（由 UI.bindRagdollControls 调用） ---------- */
HUD.onBindRagdollControls = function bindRagdollControls() {
  UI.makeSlider('rngRgGravity', 'valRgGravity', (v) => `${v.toFixed(1)} m/s²`, (v) => {
    RAG.gravity = v;
  });
  UI.makeSlider('rngRgIter', 'valRgIter', (v) => `${Math.round(v)} 次`, (v) => {
    RAG.iterations = Math.round(v);
  });
  const bRelease = document.getElementById('btnRagRelease');
  if (bRelease) bRelease.addEventListener('click', () => ModeRagdoll.release());
  const bPush = document.getElementById('btnRagPush');
  if (bPush) bPush.addEventListener('click', () => ModeRagdoll.pushRandom());
  const bReset = document.getElementById('btnRagReset');
  if (bReset) bReset.addEventListener('click', () => ModeRagdoll.reset());
  const bImp = document.getElementById('btnRagImpulse');
  if (bImp) bImp.addEventListener('click', () => ModeRagdoll.torsoImpulse());
};

/* ---------- 模式三接口对象 ---------- */
const ModeRagdoll = {
  id: 2,
  name: '布娃娃物理',
  root: new THREE.Group(),
  camera: { position: [3.2, 4.5, 11.2], target: [1.3, 1.55, 0.0] },

  init(scene) {
    RAG.root = this.root;
    this.root.name = 'mode3_ragdoll';
    RAG.stage = buildRagStage();
    RAG.stage.visible = false;
    scene.add(RAG.stage);
    RAG.gravity = 11.5;
    RAG.iterations = 6;
    initRagParticles();
    buildRagModel(this.root);
    RAG.debug = buildRagDebug(scene);
    window.__DBG_RAG = RAG;
    ragResetPose();
    // 首帧再渲染一次姿态
    ragUpdateVisuals();
    return this.root;
  },

  onEnter() {
    if (RAG.stage) RAG.stage.visible = true;
    renderer.domElement.style.cursor = '';
    ragUpdateVisuals();
  },

  onExit() {
    RAG.dragging = false;
    renderer.domElement.style.cursor = '';
    if (RAG.stage) RAG.stage.visible = false;
  },

  update(dt) {
    updateRagdoll(dt);
  },

  setDebug(v) {
    if (RAG.debug) RAG.debug.visible = !!v;
    if (v) updateRagDebug();
  },

  getFocus(out) {
    return out.copy(RAG.focus);
  },

  reset() {
    ragResetPose();
  },

  release() {
    ragRelease(true);
  },

  pushRandom() {
    ragPushRandom();
  },

  torsoImpulse() {
    ragTorsoImpulse();
  },

  /* ---------- 指针事件（由主循环转发） ---------- */
  onPointerDown(e, camera) {
    if (e.button !== undefined && e.button !== 0) return false;
    const hit = ragPickHit(e, camera);
    if (!hit) return false;
    ragApplyHit(hit.object.userData, _ragRay.ray.direction, 8.6, hit.point);
    RAG.dragging = true;
    return true;
  },

  onPointerMove(e, camera) {
    if (e.target === renderer.domElement && !RAG.dragging) {
      renderer.domElement.style.cursor = ragPickHit(e, camera) ? 'pointer' : '';
    }
  },

  onPointerUp() {
    if (!RAG.dragging) return false;
    RAG.dragging = false;
    return true;
  },

  getStats() {
    return {
      st2: { label: '质心高度', value: fmt(RAG.com.y, 2), unit: 'm' },
      st3: { label: '质心速度', value: fmt(RAG.comSpeed, 2), unit: 'm/s' },
      st4: { label: '约束迭代', value: String(RAG.iterations), unit: '次' },
    };
  },

  getState() {
    const particles = {};
    for (const p of RAG.ps) particles[p.name] = { x: p.x, y: p.y, z: p.z, contact: p.contact };
    const parts = {};
    for (const part of RAG.parts) {
      if (part.kind !== 'segment') continue;
      parts[part.name] = {
        x: (part.a.x + part.b.x) / 2,
        y: (part.a.y + part.b.y) / 2,
        z: (part.a.z + part.b.z) / 2,
        stretch: Math.abs(ragDist(part.a, part.b) - ragDistRest(part.a, part.b)),
      };
    }
    return {
      state: RAG.state,
      released: RAG.state === 'fall',
      time: RAG.time,
      gravity: RAG.gravity,
      iterations: RAG.iterations,
      substeps: RAG.substeps,
      settled: RAG.settled,
      impactCount: RAG.impactCount,
      lastImpulse: RAG.lastImpulse,
      particles,
      parts,
      com: { x: RAG.com.x, y: RAG.com.y, z: RAG.com.z },
      comSpeed: RAG.comSpeed,
      comVel: { x: RAG.comVel.x, y: RAG.comVel.y, z: RAG.comVel.z },
      maxSpeed: RAG.maxSpeed,
      maxStretch: RAG.maxStretch,
      maxLimitViolation: RAG.maxLimitViolation,
      minClearance: RAG.minClearance,
      contacts: RAG.contacts,
      focus: { x: RAG.focus.x, y: RAG.focus.y, z: RAG.focus.z },
      debugVisible: RAG.debug ? RAG.debug.visible : false,
      startX: RAG_STAGE.startX,
      startY: RAG_START_Y,
      boneCount: RAG.bones.length,
      particleCount: RAG.ps.length,
      limitCount: RAG.limits.length,
    };
  },
};

/** 骨段初始静长查表（供 getState 统计拉伸） */
const _ragRestLenCache = {};
function ragDistRest(a, b) {
  const key = a.name + '|' + b.name;
  if (_ragRestLenCache[key] !== undefined) return _ragRestLenCache[key];
  let v = 0;
  for (const bo of RAG.bones) {
    if ((bo.a === a && bo.b === b) || (bo.a === b && bo.b === a)) {
      v = bo.rest;
      break;
    }
  }
  _ragRestLenCache[key] = v;
  return v;
}