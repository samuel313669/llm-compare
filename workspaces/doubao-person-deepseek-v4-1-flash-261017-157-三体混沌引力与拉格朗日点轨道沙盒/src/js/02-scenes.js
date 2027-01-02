'use strict';
/* ==========================================================================
 * ThreeBody Orbit — 02-scenes.js
 * 六套经典天体动力学预设 + 洛希潮汐实验场景的初始条件构造器（纯数据，无 DOM）。
 * ========================================================================== */

TB._nextId = 1;
TB.resetIds = function () { TB._nextId = 1; };

TB.makeBody = function (o) {
  return Object.assign({
    id: TB._nextId++,
    kind: 0,              /* 0 = 有限质量天体; 1 = 无质量示踪粒子 */
    name: '', tag: '',
    x: 0, y: 0, vx: 0, vy: 0,
    m: 1, R: 0.04,
    col: [255, 255, 255], hue: 200, glow: 1,
    trailMax: 0, trail: [],
    tidal: 0,             /* >0：松散结构，可被洛希潮汐瓦解 */
    expire: 0,            /* >0：示踪碎片寿命（仿真时间） */
    dead: false
  }, o);
};

/* 将有限质量天体的质心与总动量归零（原点即质心） */
TB.centerSystem = function (bodies) {
  let M = 0, cx = 0, cy = 0, px = 0, py = 0;
  for (const b of bodies) {
    if (b.kind !== 0) continue;
    M += b.m; cx += b.m * b.x; cy += b.m * b.y; px += b.m * b.vx; py += b.m * b.vy;
  }
  if (!(M > 0)) return;
  const inv = 1 / M;
  const ox = cx * inv, oy = cy * inv, ovx = px * inv, ovy = py * inv;
  for (const b of bodies) {
    b.x -= ox; b.y -= oy; b.vx -= ovx; b.vy -= ovy;
  }
};

/* 两体圆轨道参数：给出相对分离 a 与角速度 ω */
TB.circularOmega = function (Mt, a, G) { return Math.sqrt((G === undefined ? TB.G : G) * Mt / (a * a * a)); };

/* ---------------- 1. 8 字形周期三体（Chen & Montgomery 2000） ---------------- */
function buildFigure8() {
  const x = 0.97000436, y = -0.24308753;
  const vx = 0.466203685, vy = 0.43236573;
  const bodies = [
    TB.makeBody({ name: '恒星 α', x: x, y: y, vx: vx, vy: vy, m: 1, R: 0.052, col: [255, 178, 92], hue: 32, glow: 1.15, trailMax: 260 }),
    TB.makeBody({ name: '恒星 β', x: -x, y: -y, vx: vx, vy: vy, m: 1, R: 0.052, col: [104, 214, 255], hue: 194, glow: 1.1, trailMax: 260 }),
    TB.makeBody({ name: '恒星 γ', x: 0, y: 0, vx: -2 * vx, vy: -2 * vy, m: 1, R: 0.052, col: [232, 132, 255], hue: 286, glow: 1.1, trailMax: 260 })
  ];
  return {
    id: 'figure8', name: '8 字形周期三体', en: 'Figure-8 Choreography',
    bodies: bodies, softening: 0.0, speed: 1, frame: 'inertial',
    viewInertial: { pan: [0, 0], half: 1.32 },
    viewRotating: { pan: [0.05, 0], half: 1.45 },
    trailSample: 1, showContours: true,
    desc: '陈氏–蒙哥马利（Chen & Montgomery, 2000）精确周期解：三颗等质量恒星沿同一条 8 字轨道依次追逐，周期 T ≈ 6.3259，总角动量 L = 0。打开页面即实时运行，可切换积分器观察长期守恒漂移。'
  };
}

/* ---------------- 2. L4/L5 特洛伊小行星带（太阳–木星，μ≈0.001） ---------------- */
function buildTrojan(seed) {
  const rng = TB.rng((seed || 20260157) ^ 0x51a7);
  const M1 = 1.0, M2 = 0.001;
  const a = 1.0;
  const Mt = M1 + M2;
  const mu = M2 / Mt;
  const om = Math.sqrt(Mt / (a * a * a));
  const bodies = [];
  bodies.push(TB.makeBody({
    name: '太阳', tag: 'star', x: -mu * a, y: 0, vx: 0, vy: -mu * om * a,
    m: M1, R: 0.115, col: [255, 190, 84], hue: 36, glow: 1.35
  }));
  bodies.push(TB.makeBody({
    name: '木星', tag: 'planet', x: (1 - mu) * a, y: 0, vx: 0, vy: (1 - mu) * om * a,
    m: M2, R: 0.068, col: [255, 132, 88], hue: 18, glow: 1.0
  }));
  const N = 112;
  const clusters = [Math.PI / 3, -Math.PI / 3];
  const truncGauss = function (sig) {
    let v;
    do { v = TB.gauss(rng) * sig; } while (Math.abs(v) > 2.3 * sig);
    return v;
  };
  for (let c = 0; c < 2; c++) {
    const th0 = clusters[c];
    for (let i = 0; i < N; i++) {
      const dth = truncGauss(0.12);
      const dr = truncGauss(0.028);
      const th = th0 + dth;
      const r = a * (1 + dr);
      const x = r * Math.cos(th), y = r * Math.sin(th);
      /* 1:1 共轨条件：保持比角动量 h = ωa²（导心半径恒为 a），叠加微小速度抖动 */
      const vt = om * a * a / r * (1 + truncGauss(0.002));
      const vr = TB.gauss(rng) * 0.0025 * om * a;
      const tx = -Math.sin(th), ty = Math.cos(th);
      const vx = vt * tx + vr * Math.cos(th);
      const vy = vt * ty + vr * Math.sin(th);
      const warm = rng();
      const col = warm < 0.62 ? [255, 196, 110] : (warm < 0.86 ? [126, 226, 255] : [255, 150, 214]);
      const hue = warm < 0.62 ? 36 : (warm < 0.86 ? 192 : 320);
      bodies.push(TB.makeBody({
        kind: 1, tag: 'dust', x: x, y: y, vx: vx, vy: vy,
        m: 0, R: 0.010 + rng() * 0.008, col: col, hue: hue,
        glow: 0.55 + rng() * 0.35, trailMax: 34, trailSample: 2, seedPhase: rng() * TB.TAU
      }));
    }
  }
  return {
    id: 'trojan', name: 'L4/L5 特洛伊小行星带', en: 'Trojan Asteroids',
    bodies: bodies, softening: 0.004, speed: 3.2, frame: 'rotating',
    viewInertial: { pan: [0, 0], half: 1.38 },
    viewRotating: { pan: [0.5, 0], half: 1.18 },
    trailSample: 2, showContours: true,
    desc: '太阳–木星圆型限制性三体（μ ≈ 0.001，Routh 稳定区）：在 L4/L5 特洛伊区撒布 224 颗发光微行星。切到共转系可见稳定的蝌蚪形聚团摇摆；可点击任意拉格朗日点查看稳定性并投放测试小行星。'
  };
}

/* ---------------- 3. 双星混沌弹射 ---------------- */
function buildChaos(seed) {
  /* 紧致双星 + 轻质伴星近距交会；参数经数值筛选，轻成员在交会后获得正能逃逸 */
  const G = 1;
  const m1 = 1.25, m2 = 0.75, m3 = 0.228;
  const d = 0.60;
  const Mt = m1 + m2;
  const vrel = Math.sqrt(G * Mt / d);
  const phi0 = 4.88;
  const c0 = Math.cos(phi0), s0 = Math.sin(phi0);
  const rot = function (o) {
    return Object.assign({}, o, {
      x: o.x * c0 - o.y * s0, y: o.x * s0 + o.y * c0,
      vx: o.vx * c0 - o.vy * s0, vy: o.vx * s0 + o.vy * c0
    });
  };
  const bodies = [];
  const A = TB.makeBody(rot({ name: '主星 A', x: d / 2, y: 0, vx: 0, vy: -(m2 / Mt) * vrel, m: m1, R: 0.060, col: [255, 170, 96], hue: 30, glow: 1.3, trailMax: 240 }));
  const B = TB.makeBody(rot({ name: '伴星 B', x: -d / 2, y: 0, vx: 0, vy: (m1 / Mt) * vrel, m: m2, R: 0.052, col: [255, 112, 150], hue: 342, glow: 1.15, trailMax: 240 }));
  const C = TB.makeBody({ name: '轻质成员 C', x: -0.42, y: -1.75, vx: 0.304, vy: 0.324, m: m3, R: 0.040, col: [112, 224, 255], hue: 190, glow: 1.05, trailMax: 300 });
  bodies.push(A, B, C);
  TB.centerSystem(bodies);
  return {
    id: 'chaos', name: '双星混沌弹射', en: 'Chaotic Ejection',
    bodies: bodies, softening: 0.02, speed: 1.0, frame: 'inertial',
    viewInertial: { pan: [0, 0], half: 2.15 },
    viewRotating: { pan: [0, 0], half: 2.15 },
    trailSample: 1, showContours: false,
    desc: '一对紧致双星与一颗轻质成员发生近距三体交会：剧烈引力拉锯中，轻成员与双星交换轨道能量并被引力弹射逃逸。混沌系统对初值极端敏感——微小的扰动也会改写结局。'
  };
}

/* ---------------- 4. 星系潮汐碰撞 ---------------- */
function buildGalaxy(seed) {
  const rng = TB.rng((seed || 7) ^ 0x9a1a);
  const bodies = [];
  const G = 1;
  const m1 = 1.0, m2 = 0.72, Mt = m1 + m2;
  const r0 = 3.4, sma = 3.0, ecc = 0.64;
  const vrel = Math.sqrt(G * Mt * (2 / r0 - 1 / sma));
  const hrel = Math.sqrt(G * Mt * sma * (1 - ecc * ecc));
  const bimp = Math.min(r0, hrel / vrel);
  const cosA = Math.sqrt(1 - (bimp / r0) * (bimp / r0)), sinA = bimp / r0;
  const vr1x = vrel * cosA, vr1y = vrel * sinA;
  const coreA = TB.makeBody({ name: '星系核 A', tag: 'core', x: -r0 / 2, y: 0, vx: vr1x * m2 / Mt, vy: vr1y * m2 / Mt, m: m1, R: 0.085, col: [255, 196, 118], hue: 36, glow: 1.45 });
  const coreB = TB.makeBody({ name: '星系核 B', tag: 'core', x: r0 / 2, y: 0, vx: -vr1x * m1 / Mt, vy: -vr1y * m1 / Mt, m: m2, R: 0.072, col: [120, 214, 255], hue: 196, glow: 1.35 });
  bodies.push(coreA, coreB);
  const N1 = 190, N2 = 150;
  function disk(cx, cy, cvx, cvy, Mcore, n, rIn, rOut, colA, colB, hueA, hueB) {
    for (let i = 0; i < n; i++) {
      const u = rng();
      const r = Math.sqrt(rIn * rIn + u * (rOut * rOut - rIn * rIn));
      const th = rng() * TB.TAU;
      /* 螺旋密度调制：内密外疏的盘面层次 */
      const arm = Math.sin(2 * th + 4.2 * Math.log(r / rIn) + rng() * 0.6);
      const px = cx + r * Math.cos(th), py = cy + r * Math.sin(th);
      const vc = Math.sqrt(G * Mcore / r) * (0.90 + 0.06 * rng() - 0.05 * r / rOut);
      const tx = -Math.sin(th), ty = Math.cos(th);
      const vr = TB.gauss(rng) * 0.03 * vc;
      const col = arm > 0 ? colA : colB;
      const hue = arm > 0 ? hueA : hueB;
      bodies.push(TB.makeBody({
        kind: 1, tag: 'disk', x: px, y: py, vx: cvx + vc * tx + vr * Math.cos(th), vy: cvy + vc * ty + vr * Math.sin(th),
        m: 0, R: 0.008 + rng() * 0.007, col: col, hue: hue, glow: 0.5 + rng() * 0.35,
        trailMax: 30, trailSample: 2, seedPhase: rng() * TB.TAU
      }));
    }
  }
  disk(coreA.x, coreA.y, coreA.vx, coreA.vy, m1, N1, 0.16, 0.70, [255, 205, 150], [255, 158, 196], 34, 330);
  disk(coreB.x, coreB.y, coreB.vx, coreB.vy, m2, N2, 0.13, 0.56, [140, 220, 255], [176, 160, 255], 196, 250);
  TB.centerSystem(bodies);
  return {
    id: 'galaxy', name: '星系潮汐碰撞', en: 'Galactic Tidal Collision',
    bodies: bodies, softening: 0.04, speed: 1.4, frame: 'inertial',
    viewInertial: { pan: [0, 0], half: 3.9 },
    viewRotating: { pan: [0, 0], half: 3.9 },
    trailSample: 2, showContours: false,
    desc: '两大核心天体各自携带百余颗分层星盘粒子，沿偏心率 0.64 的束缚轨道缓慢对撞（近心距约 1.1）。潮汐力将盘面撕扯成绚丽的跨星系恒星桥与绵长潮汐尾，粒子拖尾按瞬时速度着色。'
  };
}

/* ---------------- 5. 行星引力弹弓 ---------------- */
function buildSlingshot(seed) {
  const G = 1;
  const Ms = 1.0, Mp = 0.12;
  const a = 1.25;
  const Mt = Ms + Mp;
  const om = Math.sqrt(G * Mt / (a * a * a));
  const star = TB.makeBody({ name: '恒星', tag: 'star', x: 0, y: 0, vx: 0, vy: -(Mp / Mt) * om * a, m: Ms, R: 0.10, col: [255, 196, 96], hue: 38, glow: 1.4, trailMax: 120 });
  const planet = TB.makeBody({ name: '巨行星', tag: 'assistPlanet', x: a, y: 0, vx: 0, vy: (Ms / Mt) * om * a, m: Mp, R: 0.075, col: [255, 128, 92], hue: 16, glow: 1.1, trailMax: 220 });
  const probe = TB.makeBody({ name: '探测器', tag: 'probe', x: 1.0, y: 1.0, vx: 0.0, vy: 0.56, m: 0.0006, R: 0.022, col: [150, 240, 255], hue: 186, glow: 0.95, trailMax: 460 });
  const bodies = [star, planet, probe];
  TB.centerSystem(bodies);
  return {
    id: 'slingshot', name: '行星引力弹弓', en: 'Gravity Assist',
    bodies: bodies, softening: 0.012, speed: 1.15, frame: 'inertial',
    viewInertial: { pan: [0, 0], half: 2.15 },
    viewRotating: { pan: [0, 0], half: 2.15 },
    trailSample: 1, showContours: false,
    extras: { probeId: probe.id, planetId: planet.id },
    desc: '探测器在行星前方以较低速率被高速公转的大质量行星（0.12 M☉）从后方追上，在行星引力场中发生大角度偏折并“借走”行星的轨道能量：近日点处保留入射/出射速度矢量，右侧面板实时对比速率与偏转角。'
  };
}

/* ---------------- 6. 随机混沌星团 ---------------- */
function buildCluster(seed) {
  seed = (seed >>> 0) || 62;
  const rng = TB.rng(seed);
  const bodies = [];
  const N = 12;
  let tries = 0;
  const tmp = [];
  while (tmp.length < N && tries < 6000) {
    tries++;
    const r = 0.32 + Math.sqrt(rng()) * 1.38;
    const th = rng() * TB.TAU;
    const x = r * Math.cos(th), y = r * Math.sin(th);
    let ok = true;
    for (const q of tmp) { if (Math.hypot(q.x - x, q.y - y) < 0.25) { ok = false; break; } }
    if (!ok) continue;
    const m = 0.02 + Math.pow(rng(), 1.7) * 0.105;
    const R = 0.007 + 0.009 * Math.cbrt(m / 0.05);
    tmp.push({ x, y, m, R });
  }
  for (let i = 0; i < tmp.length; i++) {
    const q = tmp[i];
    const v = (0.22 + rng() * 0.55) * 1.05;
    const va = rng() * TB.TAU;
    q.vx = v * Math.cos(va); q.vy = v * Math.sin(va);
    /* 大质量恒星偏蓝白，小质量恒星偏红 */
    const hue = q.m > 0.105 ? 205 : (q.m > 0.07 ? 30 : (q.m > 0.045 ? 18 : 345));
    const col = q.m > 0.105 ? [150, 214, 255] : (q.m > 0.07 ? [255, 198, 116] : (q.m > 0.045 ? [255, 152, 92] : [255, 118, 138]));
    bodies.push(TB.makeBody({
      name: 'S' + (i + 1), tag: 'cluster', x: q.x, y: q.y, vx: q.vx, vy: q.vy, m: q.m, R: q.R,
      col: col, hue: hue, glow: 1.5 + 0.8 * Math.min(1, q.m / 0.12), trailMax: 120, seed
    }));
  }
  TB.centerSystem(bodies);
  return {
    id: 'cluster', name: '随机混沌星团', en: 'Chaotic Star Cluster',
    bodies: bodies, softening: 0.01, speed: 1.0, frame: 'inertial',
    viewInertial: { pan: [0, 0], half: 2.35 },
    viewRotating: { pan: [0, 0], half: 2.35 },
    trailSample: 1, showContours: false,
    seed: seed, mergeK: 0.9,
    desc: '12 颗不同质量的恒星在自引力下混沌演化：轨道捕获、近距并合（碰撞后合并为更重的恒星并产生闪光）与引力弹射不断上演。输入或随机切换种子可生成全新的初态（默认种子 62）。'
  };
}

/* ---------------- 洛希潮汐实验（实验工具场景，不计入六套经典预设） ---------------- */
function buildRoche(seed) {
  const G = 1;
  const M = 1.0, m = 0.014;
  const R1 = 0.13, R2 = 0.040;
  const rp = 0.27, ra = 1.18;
  const aO = 0.5 * (rp + ra);
  const va = Math.sqrt(G * M * (2 / ra - 1 / aO));
  const star = TB.makeBody({ name: '主星', tag: 'star', x: 0, y: 0, vx: 0, vy: 0, m: M, R: R1, col: [164, 208, 255], hue: 210, glow: 1.5 });
  const moon = TB.makeBody({ name: '冰卫星', tag: 'moon', x: ra, y: 0, vx: 0, vy: va, m: m, R: R2, col: [176, 238, 255], hue: 192, glow: 0.95, tidal: 1, trailMax: 280 });
  const bodies = [star, moon];
  TB.centerSystem(bodies);
  return {
    id: 'roche', name: '洛希潮汐瓦解实验', en: 'Roche Limit Disruption',
    bodies: bodies, softening: 0.012, speed: 1.15, frame: 'inertial',
    viewInertial: { pan: [0, 0], half: 1.18 },
    viewRotating: { pan: [0, 0], half: 1.18 },
    trailSample: 1, showContours: false,
    extras: { primaryId: star.id, moonId: moon.id },
    desc: '一颗松散冰卫星沿高偏心轨道坠向主星：进入洛希极限警示圈后圈体闪烁橙红，突破极限的瞬间被潮汐力撕成数十块发光碎片——携角动量飞散、拉成弧形吸积环并沿陨落尾迹滑向主星。可开启音效聆听深空共鸣与碎裂声。'
  };
}

TB.PRESETS = [
  { id: 'figure8', name: '8 字形周期三体', sub: 'Figure-8 · 周期解', icon: '∞' },
  { id: 'trojan', name: 'L4/L5 特洛伊小行星带', sub: 'Trojan Belt · 共转稳定区', icon: '✦' },
  { id: 'chaos', name: '双星混沌弹射', sub: 'Chaotic Ejection · 三体交会', icon: '⟡' },
  { id: 'galaxy', name: '星系潮汐碰撞', sub: 'Tidal Collision · 星盘粒子', icon: '❂' },
  { id: 'slingshot', name: '行星引力弹弓', sub: 'Gravity Assist · 速度矢量对比', icon: '➤' },
  { id: 'cluster', name: '随机混沌星团', sub: 'Chaotic Cluster · 种子生成', icon: '✳' }
];

TB.buildScene = function (id, opts) {
  opts = opts || {};
  TB.resetIds();
  let sc;
  switch (id) {
    case 'trojan': sc = buildTrojan(opts.seed); break;
    case 'chaos': sc = buildChaos(opts.seed); break;
    case 'galaxy': sc = buildGalaxy(opts.seed); break;
    case 'slingshot': sc = buildSlingshot(opts.seed); break;
    case 'cluster': sc = buildCluster(opts.seed === undefined ? 62 : opts.seed); break;
    case 'roche': sc = buildRoche(opts.seed); break;
    default: sc = buildFigure8(); break;
  }
  /* 颜色十六进制（供 CSS / 渲染使用） */
  for (const b of sc.bodies) if (!b.css) b.css = 'rgb(' + b.col[0] + ',' + b.col[1] + ',' + b.col[2] + ')';
  return sc;
};

/* 洛希极限：d_R = 2.44 R_s (M_big / m_s)^(1/3)（流体卫星近似，R_s 为小天体半径） */
TB.rocheLimit = function (big, small) {
  if (!(big.m > small.m) || !(small.m > 0)) return Infinity;
  const q = big.m / small.m;
  return 2.44 * small.R * Math.cbrt(q);
};
