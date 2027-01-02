'use strict';
/* ==========================================================================
 * ThreeBody Orbit — 01-core.js
 * 纯物理内核：辛积分器（Velocity Verlet / RK4）、守恒量诊断、自适应子步、
 * 限制性三体有效势与拉格朗日点求解。无任何 DOM 依赖，可在 Node 中单测。
 * ========================================================================== */
const TB = {};

TB.G = 1;
TB.TAU = Math.PI * 2;
TB.VERLET = 'verlet';
TB.RK4 = 'rk4';

TB.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
TB.lerp = function (a, b, t) { return a + (b - a) * t; };
TB.smoothstep = function (t) { t = TB.clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/* 可复现伪随机数（mulberry32） */
TB.rng = function (seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

TB.gauss = function (rng) {
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TB.TAU * v);
};

/* --------------------------------------------------------------------------
 * 临时数组池（避免每步分配）
 * -------------------------------------------------------------------------- */
const SCR = {};
function scratch(name, n) {
  let a = SCR[name];
  if (!a || a.length < n) a = SCR[name] = new Float64Array(Math.max(64, n + 16));
  return a;
}

/* --------------------------------------------------------------------------
 * 加速度计算（直接求和 O(N^2)）
 *   kind === 0 : 有限质量天体（自引力全耦合）
 *   kind === 1 : 无质量示踪粒子（只受有限质量天体吸引，彼此不施加引力）
 *   引力软化：a = G m dx / (r^2 + eps^2)^(3/2)
 * -------------------------------------------------------------------------- */
TB.accel = function (bodies, G, eps2, ax, ay) {
  const n = bodies.length;
  /* 先收集有限质量天体索引：示踪粒子只与它们耦合，避免 O(N²) 空转 */
  let mi = scratch('a_midx', n), mc = 0;
  for (let i = 0; i < n; i++) if (bodies[i].kind === 0) mi[mc++] = i;
  for (let i = 0; i < n; i++) {
    const bi = bodies[i];
    const xi = bi.x, yi = bi.y;
    let fx = 0, fy = 0;
    if (bi.kind === 0) {
      for (let k = 0; k < mc; k++) {
        const j = mi[k];
        if (j === i) continue;
        const bj = bodies[j];
        const dx = bj.x - xi, dy = bj.y - yi;
        let r2 = dx * dx + dy * dy + eps2;
        if (r2 < 1e-12) r2 = 1e-12;
        const inv = G * bj.m / (r2 * Math.sqrt(r2));
        fx += dx * inv; fy += dy * inv;
      }
    } else {
      for (let k = 0; k < mc; k++) {
        const bj = bodies[mi[k]];
        const dx = bj.x - xi, dy = bj.y - yi;
        let r2 = dx * dx + dy * dy + eps2;
        if (r2 < 1e-12) r2 = 1e-12;
        const inv = G * bj.m / (r2 * Math.sqrt(r2));
        fx += dx * inv; fy += dy * inv;
      }
    }
    ax[i] = fx; ay[i] = fy;
  }
};

/* --------------------------------------------------------------------------
 * 二阶辛积分器：Velocity Verlet（Kick-Drift-Kick），长期能量误差有界
 * -------------------------------------------------------------------------- */
TB.stepVerlet = function (bodies, h, G, eps2) {
  const n = bodies.length;
  if (!n) return;
  const ax = scratch('v_ax', n), ay = scratch('v_ay', n);
  TB.accel(bodies, G, eps2, ax, ay);
  const hh = 0.5 * h;
  for (let i = 0; i < n; i++) {
    const b = bodies[i];
    b.vx += hh * ax[i]; b.vy += hh * ay[i];
    b.x += h * b.vx; b.y += h * b.vy;
  }
  TB.accel(bodies, G, eps2, ax, ay);
  for (let i = 0; i < n; i++) {
    const b = bodies[i];
    b.vx += hh * ax[i]; b.vy += hh * ay[i];
  }
};

/* --------------------------------------------------------------------------
 * 四阶经典 Runge-Kutta（RK4）
 * -------------------------------------------------------------------------- */
TB.stepRK4 = function (bodies, h, G, eps2) {
  const n = bodies.length;
  if (!n) return;
  const x0 = scratch('rk_x0', n), y0 = scratch('rk_y0', n);
  const vx0 = scratch('rk_vx0', n), vy0 = scratch('rk_vy0', n);
  const k1x = scratch('rk_k1x', n), k1y = scratch('rk_k1y', n);
  const k2x = scratch('rk_k2x', n), k2y = scratch('rk_k2y', n);
  const k3x = scratch('rk_k3x', n), k3y = scratch('rk_k3y', n);
  const k4x = scratch('rk_k4x', n), k4y = scratch('rk_k4y', n);
  const k1vx = scratch('rk_k1vx', n), k1vy = scratch('rk_k1vy', n);
  const k2vx = scratch('rk_k2vx', n), k2vy = scratch('rk_k2vy', n);
  const k3vx = scratch('rk_k3vx', n), k3vy = scratch('rk_k3vy', n);
  const k4vx = scratch('rk_k4vx', n), k4vy = scratch('rk_k4vy', n);
  const hh = 0.5 * h, h6 = h / 6;
  let i, b;
  for (i = 0; i < n; i++) {
    b = bodies[i];
    x0[i] = b.x; y0[i] = b.y; vx0[i] = b.vx; vy0[i] = b.vy;
    k1x[i] = b.vx; k1y[i] = b.vy;
  }
  /* k1 */
  TB.accel(bodies, G, eps2, k1vx, k1vy);
  /* k2 */
  for (i = 0; i < n; i++) {
    b = bodies[i];
    b.x = x0[i] + hh * k1x[i]; b.y = y0[i] + hh * k1y[i];
    k2x[i] = vx0[i] + hh * k1vx[i]; k2y[i] = vy0[i] + hh * k1vy[i];
  }
  TB.accel(bodies, G, eps2, k2vx, k2vy);
  /* k3 */
  for (i = 0; i < n; i++) {
    b = bodies[i];
    b.x = x0[i] + hh * k2x[i]; b.y = y0[i] + hh * k2y[i];
    k3x[i] = vx0[i] + hh * k2vx[i]; k3y[i] = vy0[i] + hh * k2vy[i];
  }
  TB.accel(bodies, G, eps2, k3vx, k3vy);
  /* k4 */
  for (i = 0; i < n; i++) {
    b = bodies[i];
    b.x = x0[i] + h * k3x[i]; b.y = y0[i] + h * k3y[i];
    k4x[i] = vx0[i] + h * k3vx[i]; k4y[i] = vy0[i] + h * k3vy[i];
  }
  TB.accel(bodies, G, eps2, k4vx, k4vy);
  /* 合成 */
  for (i = 0; i < n; i++) {
    b = bodies[i];
    b.x = x0[i] + h6 * (k1x[i] + 2 * k2x[i] + 2 * k3x[i] + k4x[i]);
    b.y = y0[i] + h6 * (k1y[i] + 2 * k2y[i] + 2 * k3y[i] + k4y[i]);
    b.vx = vx0[i] + h6 * (k1vx[i] + 2 * k2vx[i] + 2 * k3vx[i] + k4vx[i]);
    b.vy = vy0[i] + h6 * (k1vy[i] + 2 * k2vy[i] + 2 * k3vy[i] + k4vy[i]);
  }
};

/* --------------------------------------------------------------------------
 * 守恒量诊断（仅统计有限质量天体，与引力模型严格一致：软化势 U）
 *   T = Σ ½ m v²
 *   U = -Σ_{i<j} G m_i m_j / sqrt(r_ij² + ε²)
 *   E = T + U,  L = Σ m (x vy - y vx)
 * -------------------------------------------------------------------------- */
TB.diagnostics = function (bodies, G, eps2) {
  let T = 0, U = 0, L = 0, M = 0, cx = 0, cy = 0, px = 0, py = 0, Lscale = 0;
  const mass = [];
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.kind !== 0) continue;
    mass.push(b);
    const v2 = b.vx * b.vx + b.vy * b.vy;
    T += 0.5 * b.m * v2;
    L += b.m * (b.x * b.vy - b.y * b.vx);
    Lscale += b.m * Math.sqrt(b.x * b.x + b.y * b.y) * Math.sqrt(v2);
    M += b.m;
    cx += b.m * b.x; cy += b.m * b.y;
    px += b.m * b.vx; py += b.m * b.vy;
  }
  for (let i = 0; i < mass.length; i++) {
    const a = mass[i];
    for (let j = i + 1; j < mass.length; j++) {
      const b = mass[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      U -= G * a.m * b.m / Math.sqrt(dx * dx + dy * dy + eps2);
    }
  }
  const invM = M > 0 ? 1 / M : 0;
  const comX = cx * invM, comY = cy * invM;
  return {
    T, U, E: T + U, L, M, comX, comY,
    Px: px, Py: py,
    comOffset: Math.hypot(comX, comY),
    comSpeed: Math.hypot(px, py) * invM,
    Lscale
  };
};

/* 生成守恒参考基准（带零值安全边界） */
TB.makeReference = function (d) {
  const escale = Math.abs(d.T) + Math.abs(d.U);
  const eFloor = Math.max(1e-12 * escale, 1e-12);
  const lFloor = Math.max(1e-6 * d.Lscale, 1e-12); /* |L| 低于尺度 1e-6 视为零角动量系统 */
  return {
    E0: d.E, L0: d.L, T0: d.T, U0: d.U,
    eDen: Math.max(Math.abs(d.E), eFloor),
    lDen: Math.max(Math.abs(d.L), lFloor),
    lZero: Math.abs(d.L) <= lFloor
  };
};

/* 相对漂移（永不返回 NaN / Infinity） */
TB.drifts = function (d, ref) {
  let dE = (d.E - ref.E0) / ref.eDen;
  let dL = (d.L - ref.L0) / ref.lDen;
  if (!Number.isFinite(dE)) dE = Math.sign(dE) * 1e6 || 1e6;
  if (!Number.isFinite(dL)) dL = Math.sign(dL) * 1e6 || 1e6;
  return { dE, dL, absDE: Math.abs(dE), absDL: Math.abs(dL) };
};

/* --------------------------------------------------------------------------
 * 自适应子步数：综合固定精度步长上限 + 动力学时间尺度 + 加速度时间尺度
 * -------------------------------------------------------------------------- */
TB.chooseSubsteps = function (bodies, dtFrame, integrator, G, eps2) {
  const hCap = integrator === TB.RK4 ? 0.004 : 0.0025;
  let n = Math.max(1, Math.ceil(dtFrame / hCap));
  const mass = [];
  for (let i = 0; i < bodies.length; i++) if (bodies[i].kind === 0) mass.push(bodies[i]);
  const k = mass.length;
  if (k >= 2) {
    let minSep = Infinity, vmax = 0;
    for (let i = 0; i < k; i++) {
      const a = mass[i];
      const v = Math.hypot(a.vx, a.vy);
      if (v > vmax) vmax = v;
      for (let j = i + 1; j < k; j++) {
        const b = mass[j];
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        if (d < minSep) minSep = d;
      }
    }
    const L = TB.clamp(minSep, 0.04, 8);
    const ax = scratch('ss_ax', k), ay = scratch('ss_ay', k);
    /* 用整体加速度近似（包含软化），避免奇点 */
    let amax = 0;
    for (let i = 0; i < k; i++) {
      let fx = 0, fy = 0;
      const a = mass[i];
      for (let j = 0; j < k; j++) {
        if (j === i) continue;
        const b = mass[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const r2 = dx * dx + dy * dy + eps2 + 1e-12;
        const inv = G * b.m / (r2 * Math.sqrt(r2));
        fx += dx * inv; fy += dy * inv;
      }
      ax[i] = fx; ay[i] = fy;
      const am = Math.hypot(fx, fy);
      if (am > amax) amax = am;
    }
    const eta = 0.008;
    const nV = Math.ceil(dtFrame * vmax / (eta * L));
    const nA = Math.ceil(Math.sqrt(amax * dtFrame * dtFrame / (eta * L)));
    if (nV > n) n = nV;
    if (nA > n) n = nA;
  }
  return TB.clamp(n, 1, 260);
};

/* --------------------------------------------------------------------------
 * 有效势能与拉格朗日点（圆型限制性三体，归一化 a=1，原点在主天体质心）
 *   Ω(x,y) = -G(M1/r1 + M2/r2) - ½ ω² r² ,  ω² = G(M1+M2)/a³
 *   M1 位于 x = -μa，M2 位于 x = (1-μ)a，μ = M2/(M1+M2) ≤ 0.5
 * -------------------------------------------------------------------------- */
TB.ROUTH_MU = 0.0385208965; /* Routh 判据：μ < μ_R ≈ 0.03852 时 L4/L5 线性稳定 */

TB.effPotential = function (x, y, M1, M2, a, G) {
  const Mt = M1 + M2;
  const mu = M2 / Mt;
  const om2 = G * Mt / (a * a * a);
  const dx1 = x + mu * a, dx2 = x - (1 - mu) * a;
  const r1 = Math.sqrt(dx1 * dx1 + y * y);
  const r2 = Math.sqrt(dx2 * dx2 + y * y);
  const soft = 1e-9 * a;
  return -G * (M1 / Math.max(r1, soft) + M2 / Math.max(r2, soft)) - 0.5 * om2 * (x * x + y * y);
};

TB.solveLagrange = function (M1, M2, a, G) {
  G = G === undefined ? TB.G : G;
  if (!(M1 > 0) || !(M2 > 0) || !(a > 0)) return null;
  const Mt = M1 + M2;
  const mu = M2 / Mt;
  const x1 = -mu, x2 = 1 - mu;
  const f = function (x) {
    const r1 = Math.abs(x - x1), r2 = Math.abs(x - x2);
    return x - (1 - mu) * (x - x1) / (r1 * r1 * r1) - mu * (x - x2) / (r2 * r2 * r2);
  };
  const bisect = function (lo, hi) {
    let flo = f(lo), fhi = f(hi);
    if (!(flo < 0 && fhi > 0) && !(flo > 0 && fhi < 0)) {
      /* 兜底扫描：网格寻找符号变化 */
      const N = 4000;
      let prevX = lo, prevF = f(lo), found = false;
      for (let i = 1; i <= N; i++) {
        const xx = lo + (hi - lo) * i / N;
        const ff = f(xx);
        if (Number.isFinite(ff) && Number.isFinite(prevF) && prevF * ff <= 0 && (prevX - x1) * (xx - x1) > 0 && (prevX - x2) * (xx - x2) > 0) {
          lo = prevX; hi = xx; flo = prevF; fhi = ff; found = true; break;
        }
        prevX = xx; prevF = ff;
      }
      if (!found) return (lo + hi) / 2;
    }
    for (let i = 0; i < 120; i++) {
      const mid = 0.5 * (lo + hi);
      const fm = f(mid);
      if (fm === 0) return mid;
      if ((flo < 0 && fm < 0) || (flo > 0 && fm > 0)) { lo = mid; flo = fm; } else { hi = mid; fhi = fm; }
      if (hi - lo < 1e-15) break;
    }
    return 0.5 * (lo + hi);
  };
  const d = 1e-6;
  const xL1n = bisect(x1 + d, x2 - d);
  const xL2n = bisect(x2 + d, x2 + 2.5);
  const xL3n = bisect(x1 - 2.5, x1 - d);
  const s3 = Math.sqrt(3) / 2;
  const mk = function (name, xn, yn, kind) {
    return { name, xn, yn, x: xn * a, y: yn * a, kind };
  };
  const pts = [
    mk('L1', xL1n, 0, 'collinear'),
    mk('L2', xL2n, 0, 'collinear'),
    mk('L3', xL3n, 0, 'collinear'),
    mk('L4', 0.5 - mu, s3, 'triangular'),
    mk('L5', 0.5 - mu, -s3, 'triangular')
  ];
  const om = Math.sqrt(G * Mt / (a * a * a));
  for (let i = 0; i < pts.length; i++) {
    pts[i].omega = TB.effPotential(pts[i].x, pts[i].y, M1, M2, a, G);
  }
  return { mu, omega: om, omega2: om * om, a, M1, M2, points: pts, stable: mu < TB.ROUTH_MU };
};

/* 从当前天体状态提取共转系（锁定质量最大的两颗主天体连线为 X 轴） */
TB.pairFrame = function (bodies) {
  let b1 = null, b2 = null;
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.kind !== 0) continue;
    if (!b1 || b.m > b1.m) { b2 = b1; b1 = b; }
    else if (!b2 || b.m > b2.m) { b2 = b; }
  }
  if (!b1 || !b2) return null;
  const Mt = b1.m + b2.m;
  const dx = b2.x - b1.x, dy = b2.y - b1.y;
  const a = Math.hypot(dx, dy);
  if (!(a > 1e-9)) return null;
  const phi = Math.atan2(dy, dx);
  const Cx = (b1.m * b1.x + b2.m * b2.x) / Mt;
  const Cy = (b1.m * b1.y + b2.m * b2.y) / Mt;
  const dvx = b2.vx - b1.vx, dvy = b2.vy - b1.vy;
  const omegaInst = (dx * dvy - dy * dvx) / (a * a);
  return { b1, b2, M1: Math.max(b1.m, b2.m), M2: Math.min(b1.m, b2.m), Mt, a, phi, Cx, Cy, omegaInst };
};
