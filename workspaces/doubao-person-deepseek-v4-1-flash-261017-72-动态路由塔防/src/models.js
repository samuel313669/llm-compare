// 所有“角色”造型：6 类网络防线塔（含 2 级分支）、6 类威胁单位、3 个 Boss、节点/出入口/道具
// 部件约定（与 renderer.js 共用）：
//  塔：0 静态底座/机身，1 头部/护盾/闸门/浮空核心/机械臂，2 炮管/发射口，3 旋转环/轮盘，4 发光核，5/6/7 辅助
//  敌人：见各函数注释
import { MeshBuilder, C, shade, armor, steelOf, TILE } from './meshbuild.js';
import { mat4Translate as T, mat4RotX as RX, mat4RotY as RY, mat4RotZ as RZ, mat4Scale as S, mixRgb, mat4Identity } from './math.js';

const K = {
  dark: C('#16202e'), metal: C('#2a3a50'), mid: C('#40556f'), light: C('#6b849d'),
  steel: C('#a7bccd'), white: C('#e9f1f9'), black: C('#090f17'), rubber: C('#121924'),
};

function cylX(m, rTop, rBot, len, x, y, z, color, emis = 0, seg = 8) {
  m.push(T(x + len / 2, y, z)).push(RZ(-Math.PI / 2));
  m.cyl(rTop, rBot, len, 0, 0, 0, color, emis, seg);
  m.pop().pop();
}
function cylZ(m, rTop, rBot, len, x, y, z, color, emis = 0, seg = 8) {
  m.push(T(x, y, z + len / 2)).push(RX(Math.PI / 2));
  m.cyl(rTop, rBot, len, 0, 0, 0, color, emis, seg);
  m.pop().pop();
}
function towerPad(m, col, r = 0.44, h = 0.14, sides = 8) {
  m.part(0);
  m.cyl(r * 0.88, r, h, 0, h / 2, 0, K.dark, 0, sides);
  m.torus(r * 0.92, 0.034, 0, h * 0.74, 0, col, 0.85, 22, 6);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    m.box(0.14, 0.08, 0.2, Math.cos(a) * r * 0.9, 0.04, Math.sin(a) * r * 0.9, K.mid);
  }
  m.cyl(r * 0.5, r * 0.64, 0.1, 0, h + 0.05, 0, K.metal, 0, sides);
}

// ===========================================================================
// 塔
// ===========================================================================
function buildFirewall(m, lvl) {
  const col = C('#ff7b54');
  const arm = armor(col, 0.62), arm2 = steelOf(col, 0.55);
  towerPad(m, col, 0.47, 0.14, 8);
  m.part(0);
  // 后置供能机组
  m.box(0.32, 0.48, 0.3, -0.28, 0.37, -0.02, K.metal);
  m.box(0.34, 0.06, 0.32, -0.28, 0.52, -0.02, col, 0.75);
  for (let i = 0; i < 3; i++) m.box(0.26, 0.032, 0.02, -0.28, 0.24 + i * 0.1, 0.135, col, 0.6);
  cylX(m, 0.05, 0.05, 0.24, -0.5, 0.24, 0.16, K.dark, 0, 6);
  // 侧向散热锚
  for (const z of [0.33, -0.33]) {
    m.box(0.12, 0.3, 0.12, 0.05, 0.26, z, K.mid);
    m.box(0.13, 0.035, 0.13, 0.05, 0.41, z, col, 0.7);
  }
  if (lvl >= 2) {
    m.box(0.1, 0.5, 0.1, -0.4, 0.3, 0.34, arm2);
    m.box(0.1, 0.5, 0.1, -0.4, 0.3, -0.34, arm2);
    m.box(0.06, 0.06, 0.7, -0.4, 0.56, 0, col, 0.7);
  }
  // 部件 1：盾墙头部
  m.part(1, 0, 0.62, 0);
  const shH = lvl >= 2 ? 0.98 : 0.84, shW = lvl >= 2 ? 0.8 : 0.68;
  m.box(0.22, 0.34, 0.24, -0.02, 0.17, 0, K.mid);
  m.box(0.16, shH, shW, 0.05, 0.36 + (shH - 0.84) / 2, 0, arm);
  m.box(0.21, 0.11, shW * 0.96, 0.05, 0.36 + (shH - 0.84) / 2 + shH / 2 - 0.02, 0, arm2);
  for (let i = 0; i < 3; i++) m.box(0.035, 0.065, shW * 0.7, 0.14, 0.32 + i * 0.2 + (shH - 0.84) * 0.3, 0, col, 0.95);
  m.box(0.055, 0.18, 0.11, 0.155, 0.34 + shH * 0.82, 0, col, 1);
  m.box(0.055, 0.06, shW * 0.5, 0.155, 0.3, 0, K.white, 0.9);
  // 两侧斜向导流翼
  for (const s of [1, -1]) {
    m.push(T(0, 0.55, s * shW * 0.5)).push(RX(-s * 0.42));
    m.box(0.07, shH * 0.86, 0.15, 0, 0, s * 0.06, arm2);
    m.box(0.08, 0.05, 0.16, 0, shH * 0.34, s * 0.06, col, 0.85);
    m.pop().pop();
  }
  if (lvl >= 2) {
    for (const z of [0.3, -0.3]) {
      m.box(0.14, 0.34, 0.14, 0.02, 0.42 + shH * 0.52, z, arm2);
      m.box(0.05, 0.26, 0.06, 0.1, 0.42 + shH * 0.52, z, col, 0.95);
    }
    m.box(0.17, 0.09, shW * 0.9, 0.04, 0.36, 0, arm2);
  }
  // 部件 2：双联粒子喷射矛
  m.part(2, 0.05, 0.5, 0);
  for (const z of [-0.27, 0.27]) {
    cylX(m, 0.05, 0.07, 0.4, 0.04, 0, z, K.dark, 0, 8);
    m.torus(0.068, 0.022, 0.16, 0, z, col, 0.8, 12, 5);
    m.pop();
  }
  // 部件 4：枪口辉光
  m.part(4, 0.05, 0.5, 0);
  for (const z of [-0.27, 0.27]) m.sphere(0.062, 0.49, 0, z, col, 1, 1, 1, 1, 8, 5);
}

function buildHoneypot(m, lvl, branch) {
  const col = C('#ff58a8');
  const arm = armor(col, 0.56);
  towerPad(m, col, 0.44, 0.13, 10);
  m.part(0);
  m.cyl(0.32, 0.25, 0.4, 0, 0.34, 0, arm, 0, 10);
  m.torus(0.33, 0.03, 0, 0.47, 0, col, 0.85, 22, 6);
  m.torus(0.36, 0.035, 0, 0.2, 0, K.metal, 0, 22, 6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    m.box(0.045, 0.15, 0.12, Math.cos(a) * 0.31, 0.36, Math.sin(a) * 0.31, col, 0.8).push ? null : null;
  }
  if (lvl >= 2 && branch === 'trap') {
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2;
      m.push(T(Math.cos(a) * 0.38, 0.42, Math.sin(a) * 0.38)).push(RY(-a));
      m.box(0.2, 0.3, 0.05, 0, 0.12, 0, steelOf(col, 0.6));
      m.box(0.16, 0.05, 0.06, 0.02, 0.28, 0, col, 1);
      m.pop().pop();
    }
  }
  if (lvl >= 2 && branch === 'counter') {
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      m.push(T(Math.cos(a) * 0.36, 0.36, Math.sin(a) * 0.36)).push(RY(-a));
      m.box(0.07, 0.42, 0.22, 0, 0, 0, K.steel);
      m.box(0.08, 0.08, 0.24, 0, 0.16, 0, col, 0.9);
      m.sphere(0.07, 0, 0.3, 0, col, 1, 1, 1, 1, 8, 5);
      m.pop().pop();
    }
  }
  // 部件 3：诱饵环
  m.part(3, 0, 0.66, 0);
  m.push(RX(0.55)); m.torus(lvl >= 2 ? 0.55 : 0.48, 0.036, 0, 0, 0, col, 0.92, 26, 6); m.pop();
  m.push(RZ(0.5)); m.torus(lvl >= 2 ? 0.46 : 0.4, 0.03, 0, 0, 0, K.white, 0.8, 24, 5); m.pop();
  if (lvl >= 2) { m.push(RX(-0.7)).push(RZ(0.3)); m.torus(0.58, 0.026, 0, 0, 0, col, 0.8, 26, 5); m.pop().pop(); }
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.4;
    m.sphere(0.055, Math.cos(a) * (lvl >= 2 ? 0.55 : 0.48), 0.08, Math.sin(a) * (lvl >= 2 ? 0.55 : 0.48), col, 1, 1, 1, 1, 8, 5);
  }
  // 部件 1：假信标
  m.part(1, 0, 0.6, 0);
  m.cyl(0.032, 0.05, 0.56, 0, 0.28, 0, K.metal, 0, 6);
  m.sphere(0.12, 0, 0.58, 0, col, 1, 1, 1.35, 1, 10, 6);
  m.torus(0.18, 0.022, 0, 0.58, 0, K.white, 0.9, 18, 5);
  for (const s of [1, -1]) {
    m.push(T(0, 0.32, s * 0.16)).push(RX(s * 0.7));
    m.box(0.34, 0.08, 0.05, 0, 0, 0, steelOf(col, 0.55));
    m.box(0.26, 0.03, 0.055, 0.02, 0.025, 0, col, 0.9);
    m.pop().pop();
  }
  // 部件 4：核心诱饵光球
  m.part(4, 0, 0.66, 0);
  m.sphere(0.1, 0, 0, 0, col, 1, 1, 1, 1, 10, 6);
}

function buildGatekeeper(m, lvl) {
  const col = C('#ffc14d');
  const arm = armor(col, 0.66), arm2 = steelOf(col, 0.5);
  towerPad(m, col, 0.48, 0.15, 8);
  m.part(0);
  m.box(0.74, 0.24, 0.56, 0, 0.3, 0, arm);
  m.box(0.78, 0.07, 0.6, 0, 0.43, 0, arm2);
  for (const z of [0.24, -0.24]) {
    m.cyl(0.055, 0.06, 0.08, 0.3, 0.44, z, col, 0.7, 6);
    m.cyl(0.055, 0.06, 0.08, -0.3, 0.44, z, col, 0.7, 6);
  }
  const H = lvl >= 2 ? 0.98 : 0.8;
  for (const z of [0.3, -0.3]) {
    m.box(0.2, H, 0.16, 0, 0.42 + H / 2, z, K.metal);
    m.box(0.22, 0.07, 0.18, 0, 0.42 + H, z, arm2);
    for (let i = 0; i < 3; i++) m.box(0.04, 0.05, 0.17, 0.09, 0.55 + i * 0.16, z, col, 0.8);
  }
  m.box(0.22, 0.2, 0.8, 0, 0.42 + H + 0.06, 0, arm);
  m.box(0.06, 0.08, 0.5, 0.12, 0.42 + H + 0.06, 0, col, 0.95);
  // 部件 1：闸门（双扇）
  m.part(1, 0, 0.56, 0);
  const dh = H - 0.14;
  for (const s of [1, -1]) {
    m.box(0.14, dh, 0.22, 0.05, 0.35 + (H - 0.8) / 2, s * 0.11, arm2);
    m.box(0.05, 0.09, 0.2, 0.13, 0.48 + (H - 0.8) / 2, s * 0.11, K.black);
    for (let i = 0; i < 3; i++) m.box(0.03, 0.07, 0.19, 0.135, 0.32 + i * 0.16 + (H - 0.8) / 2, s * 0.11, col, 0.9);
    m.box(0.145, 0.1, 0.23, 0.05, 0.34 + dh + (H - 0.8) / 2, s * 0.11, col, 0.75);
  }
  // 部件 3：锁轮
  m.part(3, 0.16, 0.56 + (H - 0.8) / 2 + 0.36, 0);
  m.push(RZ(Math.PI / 2));
  m.torus(lvl >= 2 ? 0.2 : 0.17, 0.036, 0, 0, 0, col, 1, 20, 6);
  m.box(0.05, lvl >= 2 ? 0.36 : 0.3, 0.05, 0, 0, 0, K.white, 0.85);
  m.box(lvl >= 2 ? 0.36 : 0.3, 0.05, 0.05, 0, 0, 0, K.white, 0.85);
  m.sphere(0.055, 0, 0, 0, col, 1, 1, 1, 1, 8, 5);
  m.pop();
  // 部件 4：顶部状态灯
  m.part(4, 0, 0.42 + H + 0.2, 0);
  m.sphere(0.085, 0, 0, 0, col, 1, 1, 1.2, 1, 10, 6);
  m.torus(0.15, 0.022, 0, 0, 0, K.white, 0.85, 16, 5);
}

function buildInterceptor(m, lvl, branch) {
  const col = C('#45d7ff');
  const arm = armor(col, 0.62), arm2 = steelOf(col, 0.55);
  towerPad(m, col, 0.42, 0.12, 8);
  m.part(0);
  m.cyl(0.15, 0.22, 0.28, 0, 0.32, 0, K.metal, 0, 8);
  m.torus(0.27, 0.035, 0, 0.45, 0, col, 0.65, 20, 6);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + 0.3;
    m.push(T(Math.cos(a) * 0.26, 0.2, Math.sin(a) * 0.26)).push(RY(-a)).push(RZ(0.32));
    m.box(0.14, 0.3, 0.05, 0, 0, 0, arm2);
    m.pop().pop().pop();
  }
  // 部件 3：旋转雷达片（底座后侧）
  m.part(3, -0.2, 0.58, -0.16);
  m.cyl(0.03, 0.03, 0.16, 0, -0.04, 0, K.metal, 0, 6);
  m.box(0.24, 0.04, 0.09, 0.04, 0.06, 0, col, 0.8);
  // 部件 1：炮塔头
  m.part(1, 0, 0.62, 0);
  m.box(0.4, 0.24, 0.36, -0.06, 0.05, 0, arm);
  m.box(0.26, 0.08, 0.2, -0.08, 0.2, 0, arm2);
  m.box(0.12, 0.08, 0.44, 0.02, 0.02, 0, arm2);
  m.box(0.035, 0.06, 0.38, 0.14, 0.1, 0, col, 0.9);
  m.box(0.16, 0.2, 0.38, -0.26, 0.08, 0, K.dark);
  for (const s of [1, -1]) m.box(0.22, 0.05, 0.03, -0.04, 0.17, s * 0.19, col, 0.85);
  // 部件 2：炮管
  m.part(2, 0.12, 0.68, 0);
  if (branch === 'pierce') {
    for (const z of [-0.075, 0.075]) {
      cylX(m, 0.032, 0.042, 0.92, 0.0, 0, z, K.dark, 0, 6);
      m.sphere(0.05, 0, 0, z, col, 1, 1.6, 1, 1, 8, 5);
    }
    for (let i = 0; i < 4; i++) {
      m.push(T(0.18 + i * 0.16, 0, 0)).push(RZ(Math.PI / 2));
      m.torus(0.115, 0.026, 0, 0, 0, col, 0.95, 16, 5);
      m.pop().pop();
    }
    m.box(0.5, 0.035, 0.05, 0.42, 0.09, 0, K.white, 0.8);
  } else if (branch === 'suppress') {
    m.cyl(0.1, 0.12, 0.24, 0.08, 0, 0, K.metal, 0, 8).push ? null : null;
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3;
      cylX(m, 0.034, 0.04, 0.6, 0.1, Math.sin(a) * 0.065, Math.cos(a) * 0.065, K.dark, 0, 6);
      m.sphere(0.045, 0.7, Math.sin(a) * 0.065, Math.cos(a) * 0.065, col, 1, 1.3, 1, 1, 8, 5);
    }
    for (let i = 0; i < 3; i++) {
      m.push(T(0.18 + i * 0.11, 0, 0)).push(RZ(Math.PI / 2));
      m.torus(0.115, 0.026, 0, 0, 0, col, 0.9, 16, 5);
      m.pop().pop();
    }
  } else {
    cylX(m, 0.04, 0.055, 0.72, 0.0, 0, 0, K.dark, 0, 8);
    for (let i = 0; i < 3; i++) {
      m.push(T(0.16 + i * 0.16, 0, 0)).push(RZ(Math.PI / 2));
      m.torus(0.085, 0.024, 0, 0, 0, col, 0.95, 14, 5);
      m.pop().pop();
    }
    m.sphere(0.055, 0.78, 0, 0, col, 1, 1.7, 0.9, 0.9, 8, 5);
  }
  // 部件 4：瞄准镜
  m.part(4, 0.12, 0.68, 0);
  m.sphere(0.05, 0.04, 0.15, 0.13, col, 1, 1, 1, 1, 8, 5);
}

function buildSandbox(m, lvl) {
  const col = C('#4dffc3');
  const arm = armor(col, 0.6);
  towerPad(m, col, 0.44, 0.15, 8);
  m.part(0);
  m.cyl(0.2, 0.27, 0.22, 0, 0.27, 0, arm, 0, 8);
  for (const [x, z] of [[0.32, 0.32], [0.32, -0.32], [-0.32, 0.32], [-0.32, -0.32]]) {
    m.cyl(0.045, 0.07, 0.46, x, 0.38, z, K.metal, 0, 6);
    m.sphere(0.05, 0, 0, 0, col, 0.9, 1, 1, 1, 8, 5).push ? null : null;
  }
  // reset tiny pylons caps manually
  for (const [x, z] of [[0.32, 0.32], [0.32, -0.32], [-0.32, 0.32], [-0.32, -0.32]]) {
    m.box(0.1, 0.05, 0.1, x, 0.63, z, col, 0.9);
  }
  // 部件 1：浮空核心（八面体）
  m.part(1, 0, 0.7, 0);
  const R = lvl >= 2 ? 0.24 : 0.2, H = lvl >= 2 ? 0.32 : 0.27;
  m.cyl(0.0, R, H, 0, H / 2, 0, col, 0.9, 4, Math.PI / 4);
  m.cyl(R, 0.0, H, 0, -H / 2, 0, col, 0.9, 4, Math.PI / 4);
  m.box(R * 0.7, R * 0.7, R * 0.7, 0, 0, 0, K.dark, 0);
  m.torus(R * 0.95, 0.022, 0, 0, 0, K.white, 0.9, 16, 5);
  if (lvl >= 2) {
    m.torus(R * 1.25, 0.02, 0, 0, 0, col, 0.85, 18, 5).push ? null : null;
    m.push(RX(1.0)); m.torus(R * 1.4, 0.022, 0, 0, 0, K.white, 0.8, 20, 5); m.pop();
  }
  // 部件 3：扫描环
  m.part(3, 0, 0.7, 0);
  const RR = lvl >= 2 ? 0.56 : 0.5;
  m.torus(RR, 0.032, 0, 0, 0, col, 0.92, 28, 6);
  m.push(RX(1.0)); m.torus(RR * 0.86, 0.026, 0, 0, 0, col, 0.82, 24, 5); m.pop();
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3;
    m.sphere(0.06, Math.cos(a) * RR, 0, Math.sin(a) * RR, col, 1, 1, 1, 1, 8, 5);
  }
  // 部件 4：核心光晕
  m.part(4, 0, 0.7, 0);
  m.sphere(0.11, 0, 0, 0, col, 1, 1, 1.2, 1, 10, 6);
}

function buildRepair(m, lvl) {
  const col = C('#79f27a');
  const arm = armor(col, 0.6), arm2 = steelOf(col, 0.5);
  towerPad(m, col, 0.44, 0.13, 10);
  m.part(0);
  m.box(0.46, 0.3, 0.46, -0.1, 0.34, 0, arm);
  m.box(0.48, 0.06, 0.48, -0.1, 0.5, 0, arm2);
  for (const z of [0.17, -0.17]) {
    m.cyl(0.075, 0.075, 0.36, -0.3, 0.34, z, K.mid, 0, 8);
    m.box(0.08, 0.04, 0.08, -0.3, 0.53, z, col, 0.9);
  }
  // 侧面十字标识
  m.box(0.05, 0.16, 0.055, -0.1, 0.36, 0.24, col, 0.9);
  m.box(0.05, 0.055, 0.16, -0.1, 0.36, 0.24, col, 0.9);
  // 部件 1：治疗机械臂（向 +X 伸出）
  m.part(1, 0, 0.62, 0);
  m.cyl(0.11, 0.15, 0.16, 0, 0.08, 0, K.metal, 0, 8);
  m.push(T(0.18, 0.16, 0)).push(RZ(0.42));
  m.box(0.42, 0.11, 0.13, 0, 0, 0, arm2);
  m.pop().pop();
  m.sphere(0.085, 0.36, 0.28, 0, col, 0.85, 1, 1, 1, 8, 5);
  m.push(T(0.56, 0.36, 0)).push(RZ(-0.3));
  m.box(0.36, 0.1, 0.11, 0, 0, 0, arm);
  m.pop().pop();
  m.floor ? null : null;
  // 部件 2：发射尖端
  m.part(2, 0.74, 0.9, 0);
  m.sphere(0.11, 0, 0, 0, col, 1, 1, 1, 1, 10, 6);
  m.push(RZ(Math.PI / 2)); m.torus(0.15, 0.026, 0.02, 0, 0, K.white, 0.9, 16, 5); m.pop();
  if (lvl >= 2) {
    m.sphere(0.085, 0, 0.14, 0.1, col, 1, 1, 1, 1, 8, 5);
    m.sphere(0.085, 0, 0.14, -0.1, col, 1, 1, 1, 1, 8, 5);
  }
  // 部件 3：旋转光环（含十字）
  m.part(3, -0.02, 0.62, 0);
  m.push(RX(0.12));
  m.torus(lvl >= 2 ? 0.4 : 0.34, 0.034, 0, 0.5, 0, col, 0.9, 26, 6);
  m.box(0.24, 0.05, 0.07, 0, 0.5, 0, K.white, 0.85);
  m.box(0.07, 0.05, 0.24, 0, 0.5, 0, K.white, 0.85);
  if (lvl >= 2) m.torus(0.47, 0.024, 0, 0.42, 0, col, 0.75, 26, 5);
  m.pop();
  // 部件 4：状态光球
  m.part(4, -0.1, 0.66, 0);
  m.sphere(0.09, 0, 0, 0, col, 1, 1, 1.15, 1, 10, 6);
}

export function buildTowerModel(type, level = 1, branch = null) {
  const m = new MeshBuilder();
  const lvl = level >= 2 ? 2 : 1;
  switch (type) {
    case 'firewall': buildFirewall(m, lvl); break;
    case 'honeypot': buildHoneypot(m, lvl, branch); break;
    case 'gatekeeper': buildGatekeeper(m, lvl); break;
    case 'interceptor': buildInterceptor(m, lvl, branch); break;
    case 'sandbox': buildSandbox(m, lvl); break;
    case 'repair': buildRepair(m, lvl); break;
    default: buildFirewall(m, 1);
  }
  return m.build();
}

// ===========================================================================
// 敌人
// ===========================================================================
function buildWorm() {
  // 部件：1 头，2~5 体节，6 尾刺
  const col = C('#ff6b6b');
  const m = new MeshBuilder();
  const arm = armor(col, 0.55);
  m.part(1, 0.3, 0.02, 0);
  m.sphere(0.18, 0, 0, 0, arm, 0, 1.15, 0.86, 1.0, 10, 6);
  for (const s of [1, -1]) {
    m.sphere(0.05, 0.13, 0.055, s * 0.085, col, 1, 1, 1, 1, 8, 5);
    m.push(T(0.16, -0.02, s * 0.1)).push(RY(-s * 0.4)).push(RZ(-0.25));
    m.cyl(0.0, 0.05, 0.22, 0.1, 0, 0, 0, K.steel, 0, 6);
    m.pop().pop().pop();
    m.box(0.06, 0.08, 0.03, 0.03, 0.11, s * 0.13, col, 0.8);
  }
  m.box(0.14, 0.05, 0.16, -0.06, 0.14, 0, col, 0.9);
  for (let i = 0; i < 4; i++) {
    const len = i < 2 ? 0.13 : 0.14 - i * 0.012;
    const r = 0.165 - i * 0.012;
    m.part(2 + i, 0.3 - 0.28 * (i + 1), 0.02, 0);
    m.sphere(r, 0, 0, 0, mixRgb(arm, K.mid, i * 0.12), 0, 1.1, 0.82, 1.0, 9, 5);
    m.box(len, 0.05, 0.07, 0, 0.09, 0, col, 0.55 + i * 0.08);
    m.torus(r * 0.92, 0.022, 0, 0, 0, col, 0.4, 12, 4).push ? null : null;
  }
  m.part(6, 0.3 - 0.28 * 5, 0.03, 0);
  m.push(RY(Math.PI)).push(RZ(-Math.PI / 2));
  m.cyl(0.0, 0.08, 0.34, 0, 0, 0, K.dark, 0, 6);
  m.pop().pop();
  m.sphere(0.06, -0.2, 0.02, 0, col, 1, 1.4, 1, 1, 8, 5);
  return m.build();
}

function buildFlood() {
  // 部件：1 躯干，2/3 左右重拳，4 核心，5/6 环绕数据块，7 顶部信标
  const col = C('#ff9f43');
  const arm = armor(col, 0.62), arm2 = steelOf(col, 0.45);
  const m = new MeshBuilder();
  m.part(0);
  m.box(0.52, 0.2, 0.56, 0, 0.13, 0, K.dark);
  for (const [x, z] of [[0.2, 0.24], [0.2, -0.24], [-0.2, 0.24], [-0.2, -0.24]]) m.box(0.18, 0.16, 0.16, x, 0.06, z, K.metal);
  m.part(1, 0, 0.34, 0);
  m.box(0.58, 0.46, 0.62, 0, 0.2, 0, arm);
  m.box(0.62, 0.12, 0.66, 0, 0.44, 0, arm2);
  m.box(0.22, 0.2, 0.72, 0.06, 0.3, 0, K.metal);
  for (let i = 0; i < 3; i++) m.box(0.05, 0.09, 0.4, 0.3, 0.1 + i * 0.11, 0, col, 0.95);
  for (const s of [1, -1]) {
    m.box(0.4, 0.26, 0.14, 0.02, 0.38, s * 0.4, arm2);
    m.box(0.3, 0.07, 0.05, 0.05, 0.48, s * 0.4, col, 0.8);
  }
  // 重拳
  for (const [part, s] of [[2, 1], [3, -1]]) {
    m.part(part, 0, 0.5, s * 0.46);
    m.box(0.2, 0.3, 0.18, 0.02, -0.12, s * 0.03, arm2);
    m.box(0.36, 0.3, 0.3, 0.08, -0.36, s * 0.04, arm);
    for (let i = 0; i < 3; i++) m.box(0.06, 0.075, 0.27, 0.27, -0.36, s * 0.04, col, 0.95);
    m.box(0.2, 0.06, 0.32, 0.08, -0.19, s * 0.04, K.steel);
  }
  // 核心
  m.part(4, 0.34, 0.4, 0);
  m.sphere(0.14, 0, 0, 0, col, 1, 1, 1, 1, 10, 6);
  m.torus(0.19, 0.025, 0, 0, 0, K.white, 0.85, 16, 5);
  // 环绕数据块
  for (const [part, rot] of [[5, 0], [6, Math.PI / 2]]) {
    m.part(part, 0, 0.62, 0);
    m.push(RY(rot));
    for (const s of [1, -1]) {
      m.box(0.16, 0.16, 0.16, 0.42, 0.02, s * 0.22, K.mid);
      m.box(0.17, 0.05, 0.17, 0.42, 0.02, s * 0.22, col, 0.85);
    }
    m.pop();
  }
  m.part(7, 0, 0.92, 0);
  m.sphere(0.08, 0, 0, 0, col, 1, 1, 1.2, 1, 8, 5);
  return m.build();
}

function buildTrojan() {
  // 部件：1 内层本体，2 假标签，3/4 环绕假光环，5/6 外壳盖板，7 显露的内核
  const col = C('#c084fc');
  const paper = mixRgb(col, [0.62, 0.55, 0.82], 0.4);
  const arm = armor(col, 0.6);
  const m = new MeshBuilder();
  m.part(1, 0, 0.3, 0);
  m.box(0.42, 0.42, 0.42, 0, 0, 0, paper, 0.12);
  m.box(0.44, 0.075, 0.44, 0, 0.02, 0, col, 0.45);
  m.box(0.075, 0.44, 0.44, 0, 0.02, 0, col, 0.45);
  m.sphere(0.07, 0, 0.24, 0.07, col, 0.8, 1, 0.8, 1, 8, 5);
  m.sphere(0.07, 0, 0.24, -0.07, col, 0.8, 1, 0.8, 1, 8, 5);
  m.box(0.44, 0.07, 0.44, 0, -0.21, 0, K.metal);
  // 假标签
  m.part(2, 0.225, 0.3, 0);
  m.box(0.03, 0.2, 0.26, 0.0, 0.02, 0.02, K.white, 0.55);
  m.box(0.035, 0.035, 0.16, 0.005, 0.06, 0, C('#37e07a'), 0.9);
  m.box(0.035, 0.035, 0.1, 0.005, -0.01, 0.03, K.dark, 0);
  m.box(0.035, 0.035, 0.13, 0.005, -0.07, 0.015, K.dark, 0);
  // 假光环
  for (const [part, rot, tilt] of [[3, 0.3, 0.35], [4, 1.9, -0.3]]) {
    m.part(part, 0, 0.55, 0);
    m.push(RY(rot)).push(RX(tilt));
    m.torus(0.36, 0.02, 0, 0, 0, col, 0.75, 22, 5);
    m.sphere(0.05, 0.36, 0, 0, K.white, 0.9, 1, 1, 1, 8, 5);
    m.sphere(0.045, -0.36, 0, 0, col, 1, 1, 1, 1, 8, 5);
    m.pop().pop();
  }
  // 外壳盖板（+Z / -Z），显露时向两侧翻开
  m.part(5, 0, 0.3, 0.25);
  m.box(0.46, 0.46, 0.07, 0, 0, 0.035, mixRgb(paper, K.mid, 0.35), 0);
  m.box(0.3, 0.05, 0.075, 0, 0.12, 0.04, col, 0.6);
  m.box(0.08, 0.34, 0.075, 0, 0, 0.04, col, 0.6);
  m.box(0.36, 0.06, 0.08, 0, -0.17, 0.04, K.metal);
  m.part(6, 0, 0.3, -0.25);
  m.box(0.46, 0.46, 0.07, 0, 0, -0.035, mixRgb(paper, K.mid, 0.45), 0);
  m.box(0.08, 0.34, 0.075, 0, 0, -0.04, col, 0.6);
  m.box(0.36, 0.06, 0.08, 0, -0.17, -0.04, K.metal);
  // 内核（未显露时被盖板遮住）
  m.part(7, 0, 0.3, 0);
  m.sphere(0.17, 0, 0, 0, C('#2a1245'), 0, 1, 1, 1, 9, 6);
  m.sphere(0.075, 0.14, 0.03, 0, col, 1, 0.6, 1, 1.15, 8, 5);
  m.box(0.09, 0.02, 0.03, 0.19, 0.03, 0, K.black, 0);
  for (const s of [1, -1]) m.box(0.05, 0.06, 0.06, 0.1, 0.09, s * 0.13, col, 0.85);
  return m.build();
}

function buildRansomware() {
  // 部件：1 兜帽头，2 长袍躯干，3 锁环，4 眼焰，5 炮臂，6/7 悬浮密钥
  const col = C('#ff3d6e');
  const arm = armor(col, 0.7);
  const m = new MeshBuilder();
  m.part(2, 0, 0.1, 0);
  m.cyl(0.17, 0.36, 0.52, 0, 0.32, 0, arm, 0, 8);
  m.torus(0.35, 0.035, 0, 0.13, 0, col, 0.55, 20, 5);
  for (const s of [1, -1]) m.box(0.42, 0.1, 0.16, -0.02, 0.5, s * 0.28, steelOf(col, 0.35));
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.4;
    m.push(T(Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3)).push(RY(-a));
    m.box(0.1, 0.16, 0.06, 0, 0, 0, K.dark);
    m.pop().pop();
  }
  m.part(1, 0, 0.7, 0);
  m.sphere(0.22, 0, 0, 0, arm, 0, 1.0, 1.02, 1.05, 10, 6);
  m.push(T(-0.04, 0.16, 0)).push(RZ(0.25));
  m.cyl(0.0, 0.13, 0.32, 0, 0.1, 0, arm, 0, 6);
  m.pop().pop();
  m.box(0.08, 0.22, 0.3, 0.17, 0.0, 0, K.black, 0);
  for (const s of [1, -1]) {
    m.sphere(0.052, 0.215, 0.045, s * 0.075, col, 1, 0.6, 1, 1.2, 8, 5);
    m.push(T(0.1, 0.18, s * 0.15)).push(RX(-s * 0.3)).push(RZ(0.3));
    m.cyl(0.0, 0.055, 0.26, 0, 0.12, 0, K.steel, 0, 6);
    m.pop().pop().pop();
  }
  m.part(4, 0.19, 0.73, 0);
  m.sphere(0.06, 0, 0, 0, col, 1, 1, 1, 1, 8, 5);
  m.part(3, 0, 0.46, 0);
  m.push(RX(0.42)).push(RZ(0.25));
  m.torus(0.48, 0.032, 0, 0, 0, col, 0.88, 26, 6);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.3;
    m.box(0.1, 0.14, 0.1, Math.cos(a) * 0.48, 0, Math.sin(a) * 0.48, K.steel);
    m.sphere(0.045, Math.cos(a) * 0.48, 0.08, Math.sin(a) * 0.48, col, 1, 1, 1, 1, 8, 5);
  }
  m.pop().pop();
  // 炮臂
  m.part(5, 0.08, 0.56, 0.27);
  m.box(0.16, 0.16, 0.18, 0.02, 0, 0, arm);
  cylX(m, 0.06, 0.085, 0.5, 0.08, 0.02, 0, K.dark, 0, 8);
  m.push(T(0.6, 0.02, 0)).push(RZ(Math.PI / 2));
  m.torus(0.09, 0.028, 0, 0, 0, col, 0.95, 14, 5);
  m.pop().pop();
  m.sphere(0.07, 0.62, 0.02, 0, col, 1, 1, 1, 1, 8, 5);
  // 悬浮密钥
  for (const [part, s] of [[6, 1], [7, -1]]) {
    m.part(part, 0, 0.5, 0);
    m.push(RY(s * 1.1));
    m.box(0.07, 0.26, 0.11, 0.5, 0.12, 0, K.steel);
    m.sphere(0.07, 0.5, 0.23, 0, col, 0.9, 1, 1, 1, 8, 5);
    m.box(0.075, 0.05, 0.19, 0.5, 0.06, 0, K.steel);
    m.box(0.075, 0.05, 0.15, 0.5, -0.02, 0, K.steel);
    m.pop();
  }
  return m.build();
}

function buildPacker() {
  // 部件：1 核心，2/3 旋转壳板，4 陀螺环，5 阵列环，6 悬浮发射器，7 力场圈
  const col = C('#facc15');
  const arm = armor(col, 0.6), arm2 = steelOf(col, 0.45);
  const m = new MeshBuilder();
  m.part(0);
  for (const [x, z] of [[0.24, 0.24], [0.24, -0.24], [-0.24, 0.24], [-0.24, -0.24]]) m.box(0.16, 0.14, 0.16, x, 0.07, z, K.dark);
  m.torus(0.38, 0.034, 0, 0.15, 0, col, 0.6, 22, 5);
  m.part(1, 0, 0.46, 0);
  m.cyl(0.3, 0.36, 0.52, 0, 0, 0, arm, 0, 6);
  m.cyl(0.2, 0.3, 0.08, 0, 0.3, 0, arm2, 0, 6);
  m.box(0.1, 0.36, 0.14, 0.31, 0, 0, col, 0.9);
  m.box(0.1, 0.36, 0.14, -0.31, 0, 0, col, 0.9);
  m.sphere(0.11, 0, 0.05, 0, col, 1, 1, 1, 1, 9, 6);
  for (const [part, s] of [[2, 1], [3, -1]]) {
    m.part(part, 0, 0.46, 0);
    m.box(0.52, 0.5, 0.08, 0, 0, s * 0.36, arm2);
    m.box(0.4, 0.1, 0.06, 0, 0.14, s * 0.41, col, 0.9);
    m.box(0.14, 0.4, 0.06, 0.14, 0, s * 0.41, col, 0.75);
    m.box(0.12, 0.12, 0.09, -0.16, -0.12, s * 0.4, K.dark);
  }
  m.part(4, 0, 0.46, 0);
  m.torus(0.55, 0.03, 0, 0, 0, col, 0.82, 28, 6);
  m.push(RX(1.0)); m.torus(0.5, 0.026, 0, 0, 0, K.white, 0.75, 26, 5); m.pop();
  m.part(6, 0, 0.46, 0);
  for (const s of [1, -1]) {
    m.sphere(0.08, 0, 0.22, s * 0.52, col, 1, 1, 1.3, 1, 8, 5);
    m.torus(0.12, 0.022, 0, 0.22, s * 0.52, col, 0.85, 14, 5);
  }
  m.part(7, 0, 0.46, 0);
  m.torus(0.6, 0.018, 0, 0, 0, col, 0.9, 30, 4);
  m.push(RZ(Math.PI / 2)); m.torus(0.6, 0.018, 0, 0, 0, col, 0.9, 30, 4); m.pop();
  return m.build();
}

function buildHotspot() {
  // 部件：1 核心机身，2~5 旋翼，6/7 机翼
  const col = C('#38bdf8');
  const arm = armor(col, 0.55), arm2 = steelOf(col, 0.5);
  const m = new MeshBuilder();
  m.part(1, 0, 0, 0);
  m.sphere(0.2, 0, 0, 0, arm, 0, 1.35, 0.62, 0.9, 10, 6);
  m.sphere(0.09, 0.24, 0.0, 0, col, 1, 0.7, 1, 1, 8, 5);
  m.box(0.18, 0.05, 0.1, -0.24, 0.03, 0, arm2);
  m.cyl(0.0, 0.04, 0.22, -0.2, 0.14, 0, col, 0.8, 6);
  m.box(0.06, 0.06, 0.5, -0.28, 0.0, 0, K.dark);
  m.box(0.04, 0.07, 0.32, -0.28, 0.06, 0, col, 0.85);
  m.torus(0.24, 0.022, 0, 0, 0, col, 0.6, 18, 5).push ? null : null;
  // 旋翼
  const pods = [[0.32, 0.2], [0.32, -0.2], [-0.3, 0.3], [-0.3, -0.3]];
  pods.forEach(([x, z], i) => {
    m.part(2 + i, x, 0.12, z);
    m.box(0.1, 0.07, 0.1, 0, -0.05, 0, K.metal);
    m.torus(0.145, 0.025, 0, 0, 0, col, 0.8, 18, 5);
    m.box(0.27, 0.02, 0.045, 0, 0.02, 0, arm2);
    m.box(0.045, 0.02, 0.27, 0, 0.02, 0, arm2);
    m.sphere(0.035, 0, 0.03, 0, col, 1, 1, 1, 1, 6, 4);
  });
  // 机翼
  for (const [part, s] of [[6, 1], [7, -1]]) {
    m.part(part, 0, 0.01, s * 0.24);
    m.box(0.34, 0.035, 0.18, -0.02, 0, s * 0.08, arm2);
    m.box(0.26, 0.045, 0.03, -0.02, 0, s * 0.17, col, 0.9);
  }
  return m.build();
}

// --------------------------- Boss -----------------------------------------
function buildWanKui() {
  // 部件：1 躯干面具，2/3 巨臂，4 核心，5 王冠环，6/7 傀儡球
  const col = C('#ff4d6d');
  const arm = armor(col, 0.62), arm2 = steelOf(col, 0.42), bone = C('#3b3347');
  const m = new MeshBuilder();
  m.part(0);
  m.cyl(0.52, 0.7, 0.2, 0, 0.1, 0, K.dark, 0, 8);
  for (const [x, z] of [[0.34, 0.38], [0.34, -0.38], [-0.36, 0.34], [-0.36, -0.34]]) {
    m.push(T(x, 0.26, z)).push(RZ(x > 0 ? -0.2 : 0.2));
    m.box(0.22, 0.52, 0.24, 0, 0, 0, bone);
    m.box(0.3, 0.1, 0.3, 0.08, 0.24, 0, arm2);
    m.pop().pop();
  }
  m.part(1, 0, 0.62, 0);
  m.box(0.72, 0.82, 0.68, 0, 0.46, 0, arm);
  m.box(0.78, 0.16, 0.74, 0, 0.86, 0, arm2);
  m.box(0.22, 0.52, 0.78, 0.28, 0.44, 0, bone);
  // 面具
  for (const s of [1, -1]) {
    m.box(0.08, 0.14, 0.2, 0.4, 0.56, s * 0.17, col, 1);
    m.push(T(0.12, 0.92, s * 0.26)).push(RZ(-0.3)).push(RX(-s * 0.35));
    m.cyl(0.0, 0.1, 0.5, 0, 0.22, 0, col, 0.5, 6);
    m.sphere(0.06, 0, 0.48, 0, col, 1, 1, 1.2, 1, 8, 5);
    m.pop().pop().pop();
  }
  for (let i = 0; i < 4; i++) m.box(0.06, 0.12, 0.08, 0.4, 0.26, -0.21 + i * 0.14, K.black);
  m.box(0.05, 0.08, 0.5, 0.405, 0.38, 0, col, 0.9);
  // 巨臂
  for (const [part, s] of [[2, 1], [3, -1]]) {
    m.part(part, 0, 1.05, s * 0.52);
    m.box(0.3, 0.34, 0.3, 0, -0.06, s * 0.14, arm2);
    m.box(0.26, 0.5, 0.26, 0.06, -0.4, s * 0.2, bone);
    m.box(0.42, 0.3, 0.38, 0.14, -0.76, s * 0.22, arm);
    for (let i = 0; i < 3; i++) m.box(0.08, 0.3, 0.09, 0.36, -0.76, s * 0.22 + (i - 1) * 0.12, col, 0.95);
    m.torus(0.17, 0.035, 0.02, -0.2, s * 0.18, col, 0.85, 14, 5);
  }
  m.part(4, 0.1, 1.55, 0);
  m.sphere(0.18, 0, 0, 0, col, 1, 1, 1.2, 1, 12, 6);
  m.torus(0.24, 0.028, 0, 0, 0, K.white, 0.9, 18, 5);
  m.part(5, 0, 1.6, 0);
  m.torus(0.72, 0.045, 0, 0, 0, col, 0.9, 30, 6);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    m.box(0.1, 0.26, 0.1, Math.cos(a) * 0.72, 0.16, Math.sin(a) * 0.72, arm2);
    m.sphere(0.06, Math.cos(a) * 0.72, 0.32, Math.sin(a) * 0.72, col, 1, 1, 1, 1, 8, 5);
  }
  for (const [part, rot] of [[6, 0.4], [7, 2.0]]) {
    m.part(part, 0, 0.8, 0);
    m.push(RY(rot));
    for (const s of [1, -1]) {
      m.sphere(0.16, 0.66, 0.18, s * 0.34, bone, 0, 1, 1.2, 1, 9, 5);
      m.box(0.06, 0.06, 0.08, 0.8, 0.2, s * 0.34, col, 1);
      m.cyl(0.0, 0.06, 0.24, 0.66, 0.36, s * 0.34, col, 0.75, 5);
    }
    m.pop();
  }
  return m.build();
}

function buildMirage() {
  // 部件：1 倒悬棱锥主体，2/3/5 镜片，4 水平光环，6 巨眼核心，7 倾斜外环
  const col = C('#c084fc');
  const arm = armor(col, 0.58), arm2 = steelOf(col, 0.5), ora = C('#ff9d4d');
  const m = new MeshBuilder();
  m.part(1, 0, 0, 0);
  m.cyl(0.68, 0.0, 0.84, 0, 0.0, 0, arm, 0, 4, Math.PI / 4);
  m.cyl(0.5, 0.68, 0.08, 0, 0.46, 0, arm2, 0, 8, Math.PI / 8);
  m.cyl(0.24, 0.0, 0.3, 0, -0.56, 0, arm2, 0, 4, Math.PI / 4);
  m.torus(0.56, 0.035, 0, 0.44, 0, col, 0.85, 26, 6);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    m.push(T(Math.cos(a) * 0.4, 0.14, Math.sin(a) * 0.4)).push(RY(-a)).push(RZ(-0.62));
    m.box(0.06, 0.5, 0.22, 0.02, 0.12, 0, col, 0.75);
    m.pop().pop().pop();
  }
  m.part(6, 0, 0.05, 0);
  m.sphere(0.27, 0.3, 0.02, 0, col, 0.9, 0.75, 1, 1, 12, 7);
  m.sphere(0.13, 0.47, 0.02, 0, C('#1c0b33'), 0, 0.5, 1.1, 0.7, 10, 6);
  m.sphere(0.05, 0.52, 0.04, 0, K.white, 1, 0.5, 1, 1, 8, 5);
  m.torus(0.3, 0.03, 0.31, 0.02, 0, K.white, 0.9, 22, 5).push ? null : null;
  for (const [part, x, y, z, len] of [[2, 0.78, 0.3, 0.1, 0.9], [3, -0.62, 0.5, 0.32, 0.82], [5, -0.22, 0.36, -0.78, 0.78]]) {
    m.part(part, x, y, z);
    m.push(RZ(Math.PI / 4));
    m.cyl(0.15, 0.0, len / 2, 0, len / 4, 0, col, 0.8, 4, Math.PI / 4);
    m.cyl(0.0, 0.15, len / 2, 0, -len / 4, 0, col, 0.8, 4, Math.PI / 4);
    m.box(0.05, len * 0.9, 0.05, 0, 0, 0, K.white, 0.85);
    m.pop();
  }
  m.part(4, 0, 0.2, 0);
  m.torus(0.86, 0.035, 0, 0, 0, col, 0.85, 32, 6);
  m.torus(0.7, 0.022, 0, 0, 0, ora, 0.7, 28, 5);
  m.part(7, 0, 0.2, 0);
  m.push(RX(0.5)).push(RZ(0.25));
  m.torus(0.98, 0.028, 0, 0, 0, ora, 0.8, 34, 6);
  m.pop().pop();
  return m.build();
}

function buildZheYing() {
  // 部件：1 方尖碑躯干，2/3 月刃臂，4 核心，5 暗影碎片环，6 冠角，7 光环
  const col = C('#ffb347');
  const dark = C('#1d1928'), arm = armor(col, 0.78), blade = C('#ffe0a8');
  const m = new MeshBuilder();
  m.part(0);
  m.cyl(0.3, 0.66, 0.5, 0, 0.25, 0, dark, 0, 6);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    m.push(T(Math.cos(a) * 0.46, 0.1, Math.sin(a) * 0.46)).push(RY(-a));
    m.box(0.14, 0.24, 0.26, 0.08, 0, 0, arm);
    m.sphere(0.04, 0.16, 0.08, 0, col, 1, 1, 1, 1, 6, 4);
    m.pop().pop();
  }
  m.part(1, 0, 0.5, 0);
  m.cyl(0.27, 0.44, 1.2, 0, 0.6, 0, dark, 0, 6);
  m.box(0.2, 0.5, 0.42, 0.22, 0.82, 0, arm);
  for (const s of [1, -1]) {
    m.box(0.06, 0.16, 0.1, 0.32, 0.94, s * 0.11, col, 1);
    m.box(0.4, 0.12, 0.2, 0.0, 1.12, s * 0.35, arm);
    m.sphere(0.055, 0.2, 1.16, s * 0.35, col, 0.95, 1, 1, 1, 8, 5);
    m.push(T(0, 1.1, s * 0.53)).push(RZ(-0.2)).push(RX(-s * 0.25));
    m.cyl(0.0, 0.09, 0.3, 0, 0.14, 0, arm, 0, 6);
    m.sphere(0.045, 0, 0.3, 0, col, 1, 1, 1, 1, 6, 4);
    m.pop().pop().pop();
  }
  for (let i = 0; i < 3; i++) m.box(0.04, 0.05, 0.3, 0.33, 0.62 + i * 0.12, 0, col, 0.7);
  // 冠角
  m.part(6, 0, 1.72, 0);
  for (const [z, h, tilt] of [[0, 0.56, 0], [0.22, 0.38, 0.3], [-0.22, 0.38, -0.3]]) {
    m.push(T(0, 0, z)).push(RX(tilt));
    m.cyl(0.0, 0.085, h, 0, h / 2, 0, arm, 0, 5);
    m.sphere(0.045, 0, h, 0, col, 1, 1, 1.4, 1, 6, 4);
    m.pop().pop();
  }
  // 月刃
  for (const [part, s] of [[2, 1], [3, -1]]) {
    m.part(part, 0, 1.55, s * 0.5);
    m.box(0.24, 0.26, 0.22, 0, -0.04, s * 0.1, arm);
    m.push(T(0.08, -0.22, s * 0.42)).push(RY(s * 0.55)).push(RX(s * 1.1));
    m.torus(0.52, 0.05, 0, 0, 0, dark, 0, 18, 6, 2.0);
    m.push(T(0.06, 0.02, 0)).push(RZ(0.0));
    m.torus(0.52, 0.022, 0, 0.07, 0, blade, 0.95, 18, 4, 2.0);
    m.pop().pop();
    m.pop().pop().pop();
  }
  m.part(4, 0.16, 1.3, 0);
  m.sphere(0.15, 0, 0, 0, col, 1, 1, 1.25, 1, 10, 6);
  m.torus(0.2, 0.025, 0, 0, 0, blade, 0.9, 16, 5);
  m.part(5, 0, 1.1, 0);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + 0.2;
    m.push(T(Math.cos(a) * 0.86, Math.sin(i * 1.7) * 0.18, Math.sin(a) * 0.86)).push(RY(-a)).push(RZ(0.3));
    m.box(0.08, 0.32, 0.08, 0, 0, 0, i % 2 ? col : dark, 0);
    if (i % 2 === 0) m.sphere(0.04, 0, 0.02, 0.05, col, 1, 1, 1, 1, 6, 4);
    m.pop().pop().pop();
  }
  m.part(7, 0, 1.15, 0);
  m.push(RX(0.9)); m.torus(0.74, 0.02, 0, 0, 0, col, 0.55, 28, 5); m.pop();
  m.push(RX(-0.9)).push(RZ(0.5)); m.torus(0.7, 0.02, 0, 0, 0, col, 0.55, 28, 5); m.pop().pop();
  return m.build();
}

export function buildEnemyModel(type) {
  switch (type) {
    case 'worm': return buildWorm();
    case 'flood': return buildFlood();
    case 'trojan': return buildTrojan();
    case 'ransomware': return buildRansomware();
    case 'packer': return buildPacker();
    case 'hotspot': return buildHotspot();
    case 'wanKui': return buildWanKui();
    case 'mirage': return buildMirage();
    case 'zheYing': return buildZheYing();
    default: return buildWorm();
  }
}

// ===========================================================================
// 节点 / 入口 / 出口
// ===========================================================================
export function buildNodeModel() {
  const m = new MeshBuilder();
  m.part(0);
  m.cyl(0.56, 0.64, 0.14, 0, 0.07, 0, K.metal, 0, 8);
  m.cyl(0.42, 0.5, 0.12, 0, 0.19, 0, K.dark, 0, 8);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + Math.PI / 8;
    m.push(T(Math.cos(a) * 0.52, 0.12, Math.sin(a) * 0.52)).push(RY(-a));
    m.box(0.12, 0.1, 0.18, 0, 0, 0, K.steel);
    m.box(0.07, 0.04, 0.08, 0.03, 0.02, 0, C('#4dffc3'), 0.75);
    m.pop().pop();
  }
  m.torus(0.4, 0.028, 0, 0.26, 0, K.steel, 0, 24, 5);
  m.part(1, 0, 0.3, 0);
  m.torus(0.34, 0.045, 0, 0, 0, K.white, 0.95, 26, 6);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    m.push(T(Math.cos(a) * 0.34, 0.06, Math.sin(a) * 0.34)).push(RY(-a + Math.PI / 2));
    m.box(0.1, 0.05, 0.16, 0, 0, 0, K.white, 1);
    m.pop().pop();
  }
  m.part(2, 0, 0.34, 0);
  m.cyl(0.0, 0.19, 0.22, 0, 0.11, 0, K.white, 0.9, 4, Math.PI / 4);
  m.cyl(0.19, 0.0, 0.22, 0, -0.11, 0, K.white, 0.9, 4, Math.PI / 4);
  m.sphere(0.1, 0, 0, 0, K.white, 1, 1, 1, 1, 8, 5);
  return m.build();
}

export function buildPortalModel(colHex) {
  const col = C(colHex);
  const arm = armor(col, 0.64), arm2 = steelOf(col, 0.45);
  const m = new MeshBuilder();
  m.part(0);
  m.cyl(0.66, 0.74, 0.1, 0, 0.05, 0, K.dark, 0, 8);
  for (const s of [1, -1]) {
    m.box(0.24, 1.9, 0.28, 0, 1.05, s * 0.6, arm);
    m.box(0.3, 0.14, 0.34, 0, 0.14, s * 0.6, arm2);
    m.box(0.3, 0.14, 0.34, 0, 1.92, s * 0.6, arm2);
    for (let i = 0; i < 4; i++) m.box(0.05, 0.16, 0.06, 0.13, 0.5 + i * 0.36, s * 0.6, col, 0.9);
    m.push(T(0, 2.1, s * 0.6)).push(RZ(-0.2));
    m.cyl(0.0, 0.06, 0.5, 0, 0.25, 0, arm2, 0, 6);
    m.sphere(0.05, 0, 0.5, 0, col, 1, 1, 1, 1, 6, 4);
    m.pop().pop();
  }
  m.box(0.26, 0.2, 1.5, 0, 2.06, 0, arm);
  m.box(0.08, 0.09, 0.8, 0.14, 2.06, 0, col, 0.95);
  for (let i = 0; i < 3; i++) m.box(0.3, 0.05, 1.05, 0, 0.1 + i * 0.05, 0, i % 2 ? K.metal : K.dark);
  m.part(1, 0, 1.08, 0);
  m.push(RZ(Math.PI / 2));
  m.torus(0.5, 0.055, 0, 0, 0, col, 1, 30, 6);
  m.torus(0.4, 0.024, 0, 0, 0, K.white, 0.85, 26, 5);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    m.box(0.12, 0.12, 0.12, Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0, K.white, 0.9);
  }
  m.pop();
  m.part(2, 0, 1.08, 0);
  m.sphere(0.22, 0, 0, 0, col, 1, 0.55, 1, 1, 12, 6);
  m.cyl(0.0, 0.12, 0.22, 0, 0.3, 0, col, 0.9, 4, Math.PI / 4);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.4;
    m.sphere(0.045, Math.cos(a) * 0.42, Math.sin(a * 2.0) * 0.2, Math.sin(a) * 0.42, K.white, 1, 1, 1, 1, 6, 4);
  }
  return m.build();
}

export function buildExitModel(colHex = '#3fd9ff') {
  const col = C(colHex), arm = armor(col, 0.62), arm2 = steelOf(col, 0.5);
  const m = new MeshBuilder();
  m.part(0);
  m.cyl(0.7, 0.8, 0.16, 0, 0.08, 0, K.metal, 0, 8);
  m.cyl(0.36, 0.5, 0.4, 0, 0.34, 0, K.dark, 0, 8);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    m.push(T(Math.cos(a) * 0.6, 0.2, Math.sin(a) * 0.6)).push(RY(-a));
    m.box(0.2, 0.42, 0.3, 0, 0, 0, arm);
    m.box(0.07, 0.28, 0.08, 0.12, 0.04, 0, col, 0.9);
    m.pop().pop();
  }
  m.torus(0.58, 0.03, 0, 0.17, 0, col, 0.7, 26, 5);
  m.part(1, 0, 1.0, 0);
  m.push(RX(0.95)).push(RZ(0.3)); m.torus(0.58, 0.05, 0, 0, 0, col, 0.92, 30, 6); m.pop().pop();
  m.sphere(0.06, 0.58, 0, 0, K.white, 1, 1, 1, 1, 8, 5);
  m.part(2, 0, 1.0, 0);
  m.push(RX(-0.6)).push(RZ(0.8)); m.torus(0.44, 0.04, 0, 0, 0, K.white, 0.9, 26, 5); m.pop().pop();
  m.part(3, 0, 1.0, 0);
  m.sphere(0.27, 0, 0, 0, col, 1, 1, 1.3, 1, 14, 8);
  m.cyl(0.16, 0.0, 0.3, 0, 0.12, 0, K.white, 1, 4, Math.PI / 4);
  m.cyl(0.0, 0.16, 0.3, 0, -0.12, 0, K.white, 1, 4, Math.PI / 4);
  m.part(4, 0, 1.5, 0);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    m.push(T(Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3)).push(RY(-a)).push(RZ(0.25));
    m.cyl(0.0, 0.055, 0.34, 0, 0.17, 0, arm2, 0, 5);
    m.sphere(0.04, 0, 0.34, 0, col, 1, 1, 1.2, 1, 6, 4);
    m.pop().pop().pop();
  }
  return m.build();
}

// ===========================================================================
// 环境陈设（每张图 5 种，按主题区分）
// ===========================================================================
export const PROP_THEMES = {
  'map-1': { name: 'enterprise', accent: '#3fe0ff', count: 5 },
  'map-2': { name: 'backbone', accent: '#ff9d4d', count: 5 },
  'map-3': { name: 'airgap', accent: '#ffb347', count: 5 },
};

function propServerRack(m) {
  const col = C('#3fe0ff');
  m.part(0);
  m.box(0.82, 1.2, 0.58, 0, 0.6, 0, K.metal);
  m.box(0.86, 0.07, 0.62, 0, 1.22, 0, K.dark);
  m.box(0.7, 0.07, 0.04, 0, 0.56, 0.3, K.dark);
  for (let i = 0; i < 6; i++) {
    m.box(0.66, 0.1, 0.02, 0, 0.22 + i * 0.15, 0.3, K.black);
    for (let j = 0; j < 5; j++) m.box(0.035, 0.035, 0.03, -0.26 + j * 0.085, 0.24 + i * 0.15, 0.31, j === i % 5 ? C('#ffb347') : col, 0.9);
  }
  cylX(m, 0.045, 0.045, 0.7, -0.2, 1.3, 0.12, K.dark, 0, 6);
  m.part(1, 0.28, 1.3, -0.16);
  m.cyl(0.02, 0.025, 0.34, 0, 0.17, 0, K.steel, 0, 5);
  m.sphere(0.045, 0, 0.36, 0, col, 1, 1, 1, 1, 6, 4);
}

function propCooling(m) {
  const col = C('#3fe0ff');
  m.part(0);
  m.box(0.82, 0.62, 0.78, 0, 0.31, 0, K.metal);
  m.box(0.86, 0.08, 0.82, 0, 0.64, 0, K.dark);
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) m.box(0.03, 0.36, 0.5, s * 0.415, 0.32, 0, K.black);
  m.torus(0.32, 0.04, 0, 0.7, 0, col, 0.8, 22, 5);
  m.cyl(0.06, 0.06, 0.06, 0, 0.7, 0, K.steel, 0, 6);
  m.part(1, 0, 0.72, 0);
  for (let i = 0; i < 4; i++) {
    m.push(RY(i * Math.PI / 4 + 0.2));
    m.box(0.56, 0.03, 0.1, 0, 0, 0, K.light);
    m.pop();
  }
  m.sphere(0.07, 0, 0.03, 0, K.dark, 0, 1, 0.7, 1, 8, 5);
}

function propConsole(m) {
  const col = C('#3fe0ff');
  m.part(0);
  m.box(0.7, 0.16, 0.56, 0, 0.3, 0, K.metal);
  for (const [x, z] of [[0.28, 0.22], [-0.28, 0.22], [0.28, -0.22], [-0.28, -0.22]]) m.box(0.08, 0.3, 0.08, x, 0.15, z, K.dark);
  m.push(T(0, 0.54, -0.08)).push(RX(-0.42));
  m.box(0.66, 0.42, 0.06, 0, 0, 0, K.dark);
  m.box(0.58, 0.34, 0.03, 0, 0, 0.04, col, 0.65);
  for (let i = 0; i < 3; i++) m.box(0.4 - i * 0.06, 0.03, 0.035, -0.06, 0.1 - i * 0.09, 0.05, K.white, 0.8);
  m.pop().pop();
  m.box(0.36, 0.03, 0.14, 0.06, 0.39, 0.16, K.steel);
  m.box(0.3, 0.025, 0.04, 0.06, 0.41, 0.16, col, 0.8);
  m.part(1, -0.28, 0.4, -0.2);
  m.box(0.06, 0.06, 0.06, 0, 0.03, 0, K.mid);
  m.sphere(0.035, 0, 0.09, 0, col, 1, 1, 1, 1, 6, 4);
}

function propCablePillar(m) {
  const col = C('#3fe0ff');
  m.part(0);
  for (let i = 0; i < 4; i++) {
    m.cyl(0.17, 0.19, 0.3, 0, 0.15 + i * 0.32, 0, i % 2 ? K.metal : K.mid, 0, 8);
    m.torus(0.19, 0.03, 0, 0.31 + i * 0.32, 0, i % 2 ? col : K.steel, i % 2 ? 0.85 : 0, 18, 5);
  }
  m.sphere(0.16, 0, 1.4, 0, K.dark, 0, 1, 0.7, 1, 8, 5);
  for (const [ang, y] of [[0.4, 0.42], [2.2, 0.74], [4.1, 0.56]]) {
    m.push(T(0, y, 0)).push(RY(ang));
    cylX(m, 0.05, 0.05, 0.55, 0.1, 0, 0, K.rubber, 0, 6);
    m.torus(0.075, 0.02, 0.4, 0, 0, col, 0.8, 12, 4);
    m.pop().pop();
  }
  m.part(1, 0, 1.42, 0);
  m.sphere(0.07, 0, 0.02, 0, col, 1, 1, 1, 1, 8, 5);
}

function propDuct(m) {
  const col = C('#3fe0ff');
  m.part(0);
  m.box(0.44, 0.44, 0.7, -0.16, 0.3, -0.05, K.metal);
  m.box(0.48, 0.1, 0.74, -0.16, 0.54, -0.05, K.dark);
  cylX(m, 0.17, 0.17, 0.66, -0.5, 0.34, -0.1, K.mid, 0, 8);
  for (let i = 0; i < 3; i++) m.torus(0.19, 0.025, -0.44 + i * 0.2, 0.34, -0.1, i === 1 ? col : K.steel, i === 1 ? 0.85 : 0, 14, 5).push ? null : null;
  m.push(T(-0.44, 0.34, -0.1)).push(RZ(Math.PI / 2));
  m.torus(0.2, 0.028, 0, 0, 0, col, 0.85, 16, 5);
  m.pop().pop();
  m.push(T(0.14, 0.34, -0.1)).push(RZ(Math.PI / 2));
  m.torus(0.2, 0.028, 0, 0, 0, K.steel, 0, 16, 5);
  m.pop().pop();
  m.cyl(0.12, 0.16, 0.42, 0.24, 0.72, 0.14, K.metal, 0, 8);
  m.box(0.3, 0.04, 0.3, 0.24, 0.95, 0.14, col, 0.8);
}

function propRelayTower(m) {
  const col = C('#ff9d4d');
  m.part(0);
  m.box(0.5, 0.2, 0.5, 0, 0.1, 0, K.dark);
  for (const [x, z] of [[0.22, 0.22], [0.22, -0.22], [-0.22, 0.22], [-0.22, -0.22]]) {
    m.push(T(x, 0.62, z)).push(RZ(x > 0 ? 0.2 : -0.2)).push(RX(-z > 0 ? 0.2 : -0.2));
    m.box(0.07, 1.2, 0.07, 0, 0, 0, K.metal);
    m.pop().pop().pop();
  }
  for (let i = 0; i < 3; i++) {
    const y = 0.4 + i * 0.34, r = 0.25 - i * 0.045;
    for (const [ax, az] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) m.box(ax ? 2 * r : 0.035, 0.035, az ? 2 * r : 0.035, 0, y, 0, i === 2 ? col : K.steel, i === 2 ? 0.7 : 0);
  }
  m.sphere(0.1, 0, 1.28, 0, col, 1, 1, 1.2, 1, 8, 5);
  m.part(1, 0, 1.16, 0);
  m.box(0.62, 0.04, 0.1, 0, 0, 0, K.steel);
  m.box(0.5, 0.04, 0.06, 0, 0.06, 0.05, col, 0.85);
}

function propDish(m) {
  const col = C('#ff9d4d');
  m.part(0);
  m.cyl(0.24, 0.32, 0.24, 0, 0.12, 0, K.dark, 0, 8);
  m.cyl(0.09, 0.12, 0.5, 0, 0.44, 0, K.metal, 0, 8);
  m.part(1, 0, 0.72, 0);
  m.push(RX(0.55));
  m.cyl(0.48, 0.12, 0.3, 0, 0.16, 0, K.light, 0, 14);
  m.torus(0.48, 0.03, 0, 0.31, 0, col, 0.9, 26, 5);
  m.cyl(0.025, 0.03, 0.42, 0, 0.5, 0, K.steel, 0, 5);
  m.sphere(0.075, 0, 0.72, 0, col, 1, 1, 1, 1, 8, 5);
  m.pop();
}

function propTunnelRing(m) {
  const col = C('#ff9d4d');
  m.part(0);
  m.box(0.3, 0.2, 0.9, -0.36, 0.1, 0, K.dark);
  m.box(0.3, 0.2, 0.9, 0.36, 0.1, 0, K.dark);
  m.push(T(0, 0.78, 0)).push(RZ(Math.PI / 2));
  m.torus(0.58, 0.085, 0, 0, 0, K.metal, 0, 30, 8);
  m.pop().pop();
  m.torus(0.6, 0.03, 0, 0.78, 0, col, 0.85, 30, 5).push ? null : null;
  m.part(1, 0, 0.78, 0);
  m.push(RZ(Math.PI / 2));
  m.torus(0.42, 0.035, 0, 0, 0, col, 0.95, 26, 5);
  m.torus(0.26, 0.028, 0, 0, 0, K.white, 0.9, 22, 5);
  m.pop();
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3;
    m.sphere(0.055, 0, Math.cos(a) * 0.42, Math.sin(a) * 0.42, col, 1, 1, 1, 1, 8, 5);
  }
}

function propRouterSlab(m) {
  const col = C('#ff9d4d');
  m.part(0);
  m.box(0.52, 1.42, 0.3, 0, 0.71, 0, K.metal);
  m.box(0.58, 0.1, 0.36, 0, 1.46, 0, K.dark);
  for (let i = 0; i < 5; i++) m.box(0.4, 0.045, 0.03, 0, 0.3 + i * 0.22, 0.16, i % 2 ? col : K.steel, i % 2 ? 0.9 : 0);
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) m.box(0.03, 0.2, 0.1, s * 0.27, 0.3 + i * 0.26, 0, K.black);
  m.cyl(0.0, 0.06, 0.36, 0.16, 1.68, 0, K.steel, 0, 5);
  m.sphere(0.045, 0.16, 1.86, 0, col, 1, 1, 1, 1, 6, 4);
  m.part(1, 0, 0.9, 0.18);
  m.torus(0.22, 0.028, 0, 0, 0, col, 0.85, 20, 5);
  m.box(0.34, 0.03, 0.05, 0, 0, 0, K.white, 0.85);
}

function propDataPipe(m) {
  const col = C('#ff9d4d');
  m.part(0);
  m.box(0.24, 0.26, 0.84, 0, 0.13, 0, K.dark);
  cylX(m, 0.2, 0.2, 1.1, -0.65, 0.42, -0.08, K.mid, 0, 10);
  for (let i = 0; i < 4; i++) {
    m.push(T(-0.56 + i * 0.34, 0.42, -0.08)).push(RZ(Math.PI / 2));
    m.torus(0.22, 0.03, 0, 0, 0, i === 1 || i === 3 ? col : K.steel, i === 1 || i === 3 ? 0.85 : 0, 18, 5);
    m.pop().pop();
  }
  m.push(T(0.42, 0.42, -0.08)).push(RY(0.9));
  cylZ(m, 0.2, 0.2, 0.5, 0, 0, 0, K.mid, 0, 10);
  m.pop().pop();
  m.box(0.3, 0.3, 0.3, 0.24, 0.92, 0, K.metal);
  m.sphere(0.07, 0.24, 1.1, 0, col, 1, 1, 1, 1, 8, 5);
}

function propControlCabinet(m) {
  const col = C('#ffb347');
  m.part(0);
  m.box(0.82, 1.05, 0.56, 0, 0.56, 0, K.metal);
  m.box(0.86, 0.1, 0.6, 0, 1.12, 0, K.dark);
  m.box(0.72, 0.82, 0.04, 0.06, 0.58, 0.29, C('#2f3a2a'), 0);
  m.box(0.04, 0.82, 0.06, -0.3, 0.58, 0.3, K.steel);
  for (let i = 0; i < 2; i++) {
    m.push(T(-0.05 + i * 0.3, 0.82, 0.32)).push(RX(Math.PI / 2));
    m.cyl(0.09, 0.09, 0.05, 0, 0, 0, K.white, 0.5, 12);
    m.cyl(0.07, 0.07, 0.055, 0, 0, 0, K.dark, 0, 12);
    m.pop().pop();
    m.box(0.03, 0.1, 0.035, -0.05 + i * 0.3, 0.84, 0.355, col, 1);
  }
  for (let i = 0; i < 4; i++) m.box(0.1, 0.05, 0.03, 0.22, 0.44 + i * 0.08, 0.31, i === 1 ? C('#ff5544') : col, 0.85);
  m.part(1, -0.2, 0.58, 0.33);
  m.push(RX(Math.PI / 2));
  m.torus(0.14, 0.028, 0, 0, 0, col, 0.9, 18, 5);
  m.box(0.26, 0.04, 0.04, 0, 0, 0, K.white, 0.85);
  m.box(0.04, 0.26, 0.04, 0, 0, 0, K.white, 0.85);
  m.pop();
}

function propAirgapTower(m) {
  const col = C('#ffb347');
  m.part(0);
  m.box(0.8, 0.22, 0.62, 0, 0.11, 0, K.dark);
  for (const s of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      m.cyl(0.13, 0.1, 0.2, 0, 0.32 + i * 0.34, s * 0.2, i % 2 ? K.steel : K.mid, 0, 10);
      m.torus(0.135, 0.03, 0, 0.42 + i * 0.34, s * 0.2, K.dark, 0, 16, 5);
    }
    m.sphere(0.17, 0, 1.38, s * 0.2, C('#c9d2da'), 0.25, 1, 1, 1, 12, 7);
    m.torus(0.17, 0.022, 0, 1.38, s * 0.2, col, 0.9, 18, 5);
  }
  m.part(1, 0, 1.38, 0);
  m.box(0.08, 0.055, 0.42, 0, 0, 0, col, 1);
  m.box(0.04, 0.12, 0.1, 0, 0.02, 0.05, K.white, 1);
  m.box(0.04, 0.1, 0.08, 0, 0.0, -0.08, K.white, 1);
}

function propTurbine(m) {
  const col = C('#ffb347');
  m.part(0);
  m.box(0.7, 0.24, 0.72, 0, 0.12, 0, K.dark);
  cylX(m, 0.34, 0.34, 0.62, -0.36, 0.54, 0, K.metal, 0, 12);
  m.push(T(0.26, 0.54, 0)).push(RZ(Math.PI / 2));
  m.torus(0.36, 0.045, 0, 0, 0, K.steel, 0, 24, 6);
  m.pop().pop();
  m.push(T(-0.08, 0.54, 0)).push(RZ(Math.PI / 2));
  m.torus(0.36, 0.035, 0, 0, 0, col, 0.85, 24, 5);
  m.pop().pop();
  m.cyl(0.1, 0.12, 0.4, -0.1, 0.9, 0, K.metal, 0, 8);
  m.part(1, 0.3, 0.54, 0);
  m.sphere(0.09, 0, 0, 0, K.dark, 0, 0.7, 1, 1, 8, 5);
  for (let i = 0; i < 4; i++) {
    m.push(RX(i * Math.PI / 4 + 0.2));
    m.box(0.05, 0.56, 0.1, 0, 0, 0, K.steel);
    m.pop();
  }
  m.torus(0.1, 0.025, 0, 0, 0, col, 0.9, 14, 5);
}

function propPipeManifold(m) {
  const col = C('#ffb347');
  m.part(0);
  m.box(0.72, 0.16, 0.62, 0, 0.08, 0, K.dark);
  for (let i = 0; i < 3; i++) {
    cylZ(m, 0.085, 0.085, 0.72, -0.22 + i * 0.22, 0.3, -0.36, i % 2 ? K.mid : K.steel, 0, 8);
    m.push(T(-0.22 + i * 0.22, 0.3, -0.26)).push(RX(Math.PI / 2));
    m.torus(0.1, 0.024, 0, 0, 0, i === 1 ? col : K.dark, i === 1 ? 0.9 : 0, 14, 5);
    m.pop().pop();
  }
  cylX(m, 0.1, 0.1, 0.7, -0.34, 0.52, 0.28, K.mid, 0, 8);
  m.push(T(0, 0.52, 0.28)).push(RZ(Math.PI / 2));
  m.torus(0.22, 0.028, 0, 0, 0, col, 0.85, 18, 5);
  m.pop().pop();
  m.cyl(0.13, 0.13, 0.08, 0.36, 0.52, 0.28, K.dark, 0, 8).push ? null : null;
  m.part(1, 0.36, 0.6, 0.28);
  m.push(RZ(Math.PI / 2));
  m.torus(0.17, 0.03, 0, 0, 0, col, 0.95, 18, 5);
  m.box(0.3, 0.045, 0.045, 0, 0, 0, K.white, 0.85);
  m.box(0.045, 0.3, 0.045, 0, 0, 0, K.white, 0.85);
  m.pop();
}

function propGenerator(m) {
  const col = C('#ffb347');
  m.part(0);
  m.box(0.78, 0.68, 0.72, 0, 0.36, 0, K.metal);
  m.box(0.82, 0.08, 0.76, 0, 0.74, 0, K.dark);
  for (const s of [1, -1]) {
    m.cyl(0.085, 0.1, 0.46, s * 0.2, 0.98, -0.18, K.steel, 0, 8);
    m.torus(0.11, 0.025, s * 0.2, 1.2, -0.18, col, 0.85, 14, 5);
  }
  for (let i = 0; i < 4; i++) m.box(0.5, 0.035, 0.03, 0, 0.2 + i * 0.1, 0.37, i === 1 ? C('#ff5544') : col, 0.85);
  m.part(1, 0.41, 0.38, 0.1);
  m.push(RZ(Math.PI / 2));
  m.torus(0.2, 0.04, 0, 0, 0, K.steel, 0, 20, 6);
  m.pop();
  for (let i = 0; i < 3; i++) {
    m.push(RZ(i * Math.PI / 1.5));
    m.box(0.34, 0.055, 0.06, 0, 0, 0, col, 0.9);
    m.pop();
  }
}

const PROP_BUILDERS = {
  'map-1': [propServerRack, propCooling, propConsole, propCablePillar, propDuct],
  'map-2': [propRelayTower, propDish, propTunnelRing, propRouterSlab, propDataPipe],
  'map-3': [propControlCabinet, propAirgapTower, propTurbine, propPipeManifold, propGenerator],
};

export function buildPropModel(mapId, variant) {
  const m = new MeshBuilder();
  const list = PROP_BUILDERS[mapId] || PROP_BUILDERS['map-1'];
  list[((variant % list.length) + list.length) % list.length](m);
  return m.build();
}

/** 远景悬浮网络群岛（静态网格，围绕棋盘） */
export function buildDistantModel(palette, seed = 1) {
  const m = new MeshBuilder();
  const accent = C(palette.accent);
  const accent2 = C(palette.exit);
  const dim = C(palette.platform);
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 233280 + 49297) % 233280; return s / 233280; };
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2 + rnd() * 0.25;
    const rad = 19 + rnd() * 15;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad * 0.82;
    const y = -6.5 + rnd() * 11;
    const size = 0.45 + rnd() * 1.25;
    m.push(T(x, y, z)).push(RY(rnd() * 3));
    if (rnd() < 0.55) {
      m.box(size, size * (0.7 + rnd() * 1.6), size, 0, 0, 0, dim);
      m.box(size * 0.75, size * 1.05, size * 0.75, 0, 0, 0, mixRgb(dim, K.dark, 0.4));
      for (let k = 0; k < 3; k++) m.box(size * 0.8, size * 0.07, size * 0.82, 0, -size * 0.4 + k * size * 0.45, 0, rnd() < 0.4 ? accent2 : accent, 0.75);
    } else {
      m.cyl(0.0, size * 0.8, size * 2.2, 0, 0, 0, dim, 0, 5, rnd() * 2);
      m.torus(size * 0.72, size * 0.06, 0, -size * 0.2, 0, rnd() < 0.5 ? accent2 : accent, 0.85, 12, 4);
    }
    m.pop().pop();
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + 0.5, rad = 26 + i * 3;
    m.push(T(Math.cos(a) * rad, -3 + i * 2.2, Math.sin(a) * rad * 0.8)).push(RX(0.5 + i * 0.3)).push(RZ(0.2 * i));
    m.torus(4.5 + i, 0.08, 0, 0, 0, i % 2 ? accent : accent2, 0.5, 40, 4, 2.5);
    m.pop().pop().pop();
  }
  return m.build();
}

export const PART_COUNT = 8;