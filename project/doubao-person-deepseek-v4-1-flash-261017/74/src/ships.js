// 舰船体素模型：裂翼舰队（旗舰「曜锋」、近卫「壁垒」、前卫「长矛」、小艇「蜂羽」）
// 统一母题：向前分叉的双叉刃翼 + 阶梯叠层甲片 + 深槽内构 + 暖象牙主甲/青灰副甲/琥珀金能源
import { VoxelGrid } from './voxel.js';
import { P } from './palette.js';
import { clamp, lerp, smoothstep } from './math.js';

export function makeProfile(xs, tops, bots, hws, p = 2.35) {
  const at = (x) => {
    if (x <= xs[0]) return { top: tops[0], bot: bots[0], hw: hws[0] };
    if (x >= xs[xs.length - 1]) {
      const i = xs.length - 1;
      return { top: tops[i], bot: bots[i], hw: hws[i] };
    }
    let i = 0;
    while (i < xs.length - 2 && x > xs[i + 1]) i++;
    const t = (x - xs[i]) / (xs[i + 1] - xs[i]);
    return {
      top: lerp(tops[i], tops[i + 1], t),
      bot: lerp(bots[i], bots[i + 1], t),
      hw: lerp(hws[i], hws[i + 1], t),
    };
  };
  const zwAt = (x, y) => {
    const s = at(x);
    const yc = (s.top + s.bot) / 2, hh = (s.top - s.bot) / 2;
    const dy = Math.abs((y + 0.5 - yc) / hh);
    if (dy >= 1) return 0;
    return s.hw * Math.pow(1 - Math.pow(dy, p), 1 / p);
  };
  return { at, zwAt, p };
}

// 对称 Z 的两个盒子
function symBox(g, x0, x1, y0, y1, z0, z1, c) {
  g.box(x0, x1, y0, y1, z0, z1, c);
  g.box(x0, x1, y0, y1, -z1, -z0, c);
}

// 沿 X 的圆管（体素壳或实心），colorFn(x, angle, radialRatio)
function tubeX(g, x0, x1, yc, zc, r0, r1, thick, colorFn) {
  const rMax = Math.max(r0, r1) + 1;
  for (let x = x0; x <= x1; x++) {
    const t = (x - x0) / Math.max(1, x1 - x0);
    const r = r0 + (r1 - r0) * t;
    const y0 = Math.floor(yc - r - 1), y1 = Math.ceil(yc + r + 1);
    const z0 = Math.floor(zc - r - 1), z1 = Math.ceil(zc + r + 1);
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        const dy = y - yc, dz = z - zc;
        const d = Math.hypot(dy, dz);
        if (d <= r && (thick <= 0 || d > r - thick)) {
          const ang = Math.atan2(dz, dy);
          const c = typeof colorFn === 'function' ? colorFn(x, ang, d / Math.max(r, 0.001)) : colorFn;
          if (c) g.set(x, y, z, c);
        }
      }
    }
  }
}

// 沿 X 的圆盘（封口/发光喉部）
function discX(g, x, yc, zc, r, colorFn, thick = 1) {
  for (let xx = x; xx < x + thick; xx++) {
    for (let y = Math.floor(yc - r); y <= Math.ceil(yc + r); y++) {
      for (let z = Math.floor(zc - r); z <= Math.ceil(zc + r); z++) {
        const d = Math.hypot(y - yc, z - zc);
        if (d <= r) {
          const c = typeof colorFn === 'function' ? colorFn(y, z, d / r) : colorFn;
          if (c) g.set(xx, y, z, c);
        }
      }
    }
  }
}

// 多段阶梯叠层板：沿 X 分段，每段取局部顶高
function deckPlates(g, prof, x0, x1, z0, z1, h, colorFn, accentFn, maxSeg = 32) {
  const len = x1 - x0;
  const n = Math.max(1, Math.ceil(len / maxSeg));
  for (let i = 0; i < n; i++) {
    const a = Math.round(x0 + (len * i) / n);
    const b = Math.round(x0 + (len * (i + 1)) / n) - 1;
    if (b < a) continue;
    const tm = prof.at((a + b) / 2);
    const yb = Math.floor(tm.top) - 4;
    // 深色基座
    g.box(a, b, yb - 3, yb + 2, z0 - 1, z1 + 1, P.DEEP_DARK);
    g.box(a, b, yb + 3, yb + h, z0, z1, typeof colorFn === 'function' ? colorFn(i, a, b) : colorFn);
    if (accentFn) accentFn(i, a, b, yb + h);
  }
}

// ============================================================================
// 旗舰「曜锋」：约 1130 格长（舰尾 -540 → 舰首主炮口 +605）
// ============================================================================
export function buildFlagship() {
  const G = new VoxelGrid([-558, -92, -150], [616, 138, 150]);
  const prof = makeProfile(
    [-500, -440, -360, -240, -100, 40, 160, 240, 300, 330],
    [30, 46, 64, 80, 86, 84, 70, 54, 40, 28],
    [-40, -52, -66, -74, -80, -76, -64, -52, -38, -26],
    [84, 100, 118, 128, 134, 130, 116, 98, 74, 46],
    2.35
  );
  const topAt = (x) => prof.at(x).top;
  const botAt = (x) => prof.at(x).bot;

  // ---------- 1. 主壳：沿 X 放样的超椭圆截面壳体 ----------
  G.loftX(-500, 330, (x) => {
    const s = prof.at(x);
    return { yc: (s.top + s.bot) / 2, hh: (s.top - s.bot) / 2, hw: s.hw, p: 2.35 };
  }, 4, (x, y, z) => {
    const s = prof.at(x);
    const rel = (y - s.bot) / (s.top - s.bot);
    if (rel < 0.2) return (Math.floor(x / 42) & 1) ? P.HULL_SLATE : P.HULL_DARKER;
    if (rel > 0.74) {
      return (Math.floor((x + 90) / 54) % 3 === 0) ? P.HULL_WARM : ((Math.floor((x + 90) / 27) & 1) ? P.HULL_LIGHT : P.PANEL_C);
    }
    const band = Math.floor((x + 700 + Math.floor((y + 200) / 26) * 13) / 58);
    if (band % 5 === 0) return P.HULL_MID;
    if (band % 9 === 0) return P.HULL_WARM;
    return P.HULL_LIGHT;
  });

  // 舰体中部厚重装甲块（叠层主壳）——让轮廓有高低起伏
  // 上装甲肩部：长条阶梯甲片（z 对称）
  for (const side of [-1, 1]) {
    for (let x = -430; x < 250; x += 58) {
      const xa = x, xb = Math.min(250, x + 50);
      const xm = (xa + xb) / 2;
      const zw = prof.zwAt(xm, topAt(xm) - 16);
      const z0 = Math.max(18, zw - 46), z1 = zw - 4;
      // 深槽底
      G.box(xa - 6, xb + 6, topAt(xm) - 12, topAt(xm) - 2, side * z0, side * z1, P.DEEP_DARK);
      // 分层甲片（外低内高）
      G.box(xa, xb, topAt(xm) - 6, topAt(xm) + 4, side * (z0 + 6), side * z1, (Math.floor(x / 58) & 1) ? P.HULL_LIGHT : P.PANEL_C);
      G.box(xa + 4, xb - 4, topAt(xm) + 1, topAt(xm) + 8, side * (z0 + 12), side * (z1 - 6), P.HULL_WARM);
      G.box(xa + 10, xb - 10, topAt(xm) + 5, topAt(xm) + 11, side * (z0 + 20), side * (z1 - 14), P.HULL_LIGHT);
      // 金边与青色航路灯
      G.box(xa + 6, xb - 6, topAt(xm) + 7, topAt(xm) + 8, side * (z1 - 5), side * (z1 - 3), P.GOLD_TRIM);
      if ((Math.floor((x + 430) / 58) % 2) === 0) G.box(xa + 12, xb - 12, topAt(xm) + 10, topAt(xm) + 12, side * (z0 + 24), side * (z0 + 26), P.EMIT_CYAN);
    }
  }

  // ---------- 2. 背脊叠层与深槽（分段，塔楼前） ----------
  const spineSegs = [
    [-436, -356, 50, 10], [-344, -266, 56, 13], [-254, -178, 58, 15],
    [-166, -92, 56, 13], [-80, -14, 50, 11], [-2, 66, 42, 9], [186, 252, 34, 8],
  ];
  spineSegs.forEach(([x0, x1, zH, extraH], si) => {
    deckPlates(G, prof, x0, x1, -zH, zH, extraH, (i) => (i & 1) ? P.HULL_LIGHT : P.PANEL_C, null, 30);
    // 上层收窄脊
    deckPlates(G, prof, x0 + 10, x1 - 10, -Math.round(zH * 0.5), Math.round(zH * 0.5), extraH + 7, () => P.HULL_WARM, null, 30);
    // 中央最高脊线
    const xm = (x0 + x1) / 2;
    const ty = Math.round(topAt(xm));
    G.box(x0 + 18, x1 - 18, ty + extraH + 4, ty + extraH + 11, -6, 6, P.HULL_LIGHT);
    G.box(x0 + 22, x1 - 22, ty + extraH + 11, ty + extraH + 12, -3, 3, P.GOLD_TRIM);
    // 两侧深槽阴影带
    symBox(G, x0 + 2, x1 - 2, ty + extraH - 1, ty + extraH + 3, zH - 7, zH - 3, P.TRENCH);
    // 发光能槽
    const glowX0 = x0 + 12, glowX1 = x1 - 12;
    for (let gx = glowX0; gx < glowX1 - 6; gx += 18) {
      const c = ((si + Math.floor(gx / 18)) & 1) ? P.EMIT_AMBER : P.EMIT_CYAN;
      symBox(G, gx, gx + 8, ty + extraH * 0.2, ty + extraH * 0.2 + 2, Math.round(zH * 0.5) + 2, Math.round(zH * 0.5) + 4, c);
    }
    // 前向 V 形楔板
    for (let k = 0; k < 3; k++) {
      symBox(G, x1 - 16 - k * 8, x1 + 2 - k * 10, ty + 2 + k * 2, ty + 5 + k * 2, zH + 2 + k * 4, zH + 8 + k * 4, k === 0 ? P.HULL_LIGHT : P.HULL_WARM);
    }
  });

  // ---------- 3. 两侧装甲裙板 + 深槽 + 肋架 ----------
  // 侧舷主甲片（分段叠压）
  for (let x = -428, i = 0; x < 280; x += 46, i++) {
    const xa = x, xb = Math.min(286, x + 40);
    const xm = (xa + xb) / 2;
    const zw = Math.round(prof.zwAt(xm, 16));
    // 深槽底板
    symBox(G, xa + 36, xb + 6, -18, 30, zw - 8, zw + 2, P.DEEP_DARK);
    // 大型外甲
    const c1 = i % 3 === 0 ? P.HULL_WARM : (i & 1 ? P.HULL_LIGHT : P.PANEL_C);
    symBox(G, xa, xb, 2, 28, zw - 6, zw + 6, c1);
    // 上缘阶梯
    symBox(G, xa + 4, xb - 4, 22, 34, zw - 8, zw + 2, P.HULL_WARM);
    symBox(G, xa + 8, xb - 8, 30, 38, zw - 10, zw - 2, P.HULL_LIGHT);
    // 下缘护板
    symBox(G, xa + 2, xb - 2, -10, 2, zw - 5, zw + 3, P.HULL_SLATE);
    // 金边
    symBox(G, xa + 4, xb - 4, 26, 28, zw + 5, zw + 7, P.GOLD_TRIM);
    // 航路灯
    if (i % 2 === 0) symBox(G, xa + 10, xb - 10, 12, 14, zw + 5, zw + 7, P.EMIT_CYAN);
    if (i % 4 === 1) symBox(G, xa + 16, xb - 16, 17, 19, zw + 5, zw + 7, P.EMIT_AMBER);
  }
  // 侧舷腰线深槽与机械肋（长条深带 + 间隔肋柱）
  for (let x = -445; x < 290; x += 34) {
    const xa = x, xb = Math.min(292, x + 26);
    const xm = (xa + xb) / 2;
    const zw = Math.round(prof.zwAt(xm, -6));
    symBox(G, xa, xb, -15, -1, zw - 5, zw + 1, P.TRENCH);
    // 肋柱
    const xr = xb;
    const zwr = Math.round(prof.zwAt(xr, -6));
    symBox(G, xr - 2, xr + 3, -20, 2, zwr - 3, zwr + 5, P.METAL_DARK);
    symBox(G, xr - 1, xr + 2, -19, -12, zwr + 3, zwr + 6, P.GOLD_TRIM);
    // 细发光流
    if ((Math.floor(x / 34) & 1) === 0) symBox(G, xa + 3, xb - 3, -8, -6, zw + 0, zw + 2, P.EMIT_AMBER);
  }
  // 腹部肋架（底壳下的横向肋梁、龙骨）
  for (let x = -440; x < 270; x += 42) {
    const xa = x, xb = Math.min(278, x + 9);
    const xm = (xa + xb) / 2;
    const yb = Math.round(botAt(xm));
    const hw = Math.round(prof.at(xm).hw * 0.78);
    G.box(xa, xb, yb - 9, yb + 2, -hw, hw, P.HULL_SLATE);
    G.box(xa + 1, xb - 1, yb - 11, yb - 8, -hw + 10, hw - 10, P.DEEP_DARK);
    G.box(xa + 2, xb - 2, yb - 10, yb - 8, -hw * 0.3, hw * 0.3, P.METAL_DARK);
  }
  // 腹部阶梯龙骨与两条纵向深槽
  for (let x = -440; x < 260; x += 44) {
    const xa = x, xb = Math.min(268, x + 34);
    const xm = (xa + xb) / 2;
    const yb = Math.round(botAt(xm));
    const hw = Math.round(prof.at(xm).hw);
    symBox(G, xa, xb, yb - 5, yb + 3, hw * 0.42, hw * 0.56, P.DEEP_DARK);
    symBox(G, xa + 4, xb - 4, yb - 4, yb + 2, hw * 0.62, hw * 0.82, P.HULL_LIGHT);
    if ((Math.floor(x / 44) & 1) === 0) symBox(G, xa + 10, xb - 10, yb - 6, yb - 4, hw * 0.68, hw * 0.76, P.EMIT_DIM_AMBER);
  }
  // 腹部吊舱（传感器/近防炮座）
  for (const [px, pz] of [[-210, 44], [-70, 52], [95, 40]]) {
    const ty = Math.round(botAt(px));
    for (const s of [-1, 1]) {
      const z = s * pz;
      G.box(px - 16, px + 18, ty - 14, ty + 2, z - 12, z + 12, P.HULL_SLATE);
      G.box(px - 10, px + 12, ty - 18, ty - 12, z - 8, z + 8, P.HULL_LIGHT);
      G.box(px - 6, px + 6, ty - 20, ty - 18, z - 4, z + 4, P.EMIT_AMBER);
      G.box(px - 14, px - 12, ty - 16, ty - 8, z - 5, z + 5, P.GOLD_TRIM);
    }
  }

  // ---------- 4. 指挥塔（舰桥外部体量） ----------
  {
    const cx0 = 54, cx1 = 184;
    // 基座与上层平台
    G.box(cx0, cx1, 72, 90, -42, 42, P.DEEP_DARK);
    G.box(cx0 + 2, cx1 - 2, 88, 97, -38, 38, P.HULL_SLATE);
    // 塔身第一层
    G.box(70, 170, 95, 114, -32, 32, P.DEEP_DARK);
    G.box(70, 170, 97, 112, -35, -31, P.HULL_LIGHT);
    G.box(70, 170, 97, 112, 31, 35, P.HULL_LIGHT);
    G.box(70, 78, 96, 113, -34, 34, P.HULL_WARM);
    G.box(164, 172, 96, 113, -34, 34, P.HULL_WARM);
    // 第二层
    G.box(84, 158, 112, 128, -25, 25, P.HULL_LIGHT);
    G.box(84, 158, 112, 118, -27, 27, P.PANEL_C);
    G.box(92, 150, 128, 134, -17, 17, P.HULL_WARM);
    // 舰桥窗带：前、两侧
    G.box(156, 162, 118, 125, -20, 20, P.HULL_SLATE);
    for (let z = -16; z <= 16; z += 8) {
      G.box(161, 164, 119, 124, z, z + 5, (z / 8 + 2) % 2 === 0 ? P.EMIT_CYAN : P.GLASS_CYAN);
    }
    symBox(G, 94, 152, 120, 125, 23, 27, P.HULL_SLATE);
    for (let x = 99; x <= 146; x += 12) {
      symBox(G, x, x + 7, 121, 124, 26, 29, ((x - 99) / 12) % 2 === 0 ? P.EMIT_CYAN : P.EMIT_TEAL);
    }
    // 塔基侧翼阶梯甲
    for (const s of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        G.box(cx0 + 12 - k * 10, 100 - k * 4, 88 + k * 5, 96 + k * 5, s * (42 + k * 8), s * (30 + k * 6) + s * 8, k % 2 ? P.HULL_WARM : P.HULL_LIGHT);
        G.box(150 + k * 6, cx1 - 6 + k * 8, 88 + k * 5, 96 + k * 5, s * (42 + k * 8), s * (30 + k * 6) + s * 8, k % 2 ? P.PANEL_C : P.HULL_LIGHT);
      }
      // 塔后斜天线翼
      for (let k = 0; k < 5; k++) {
        G.box(70 - k * 8, 102 - k * 4, 112 + k * 3, 116 + k * 3, s * (26 + k * 5), s * (27 + k * 5), k === 4 ? P.GOLD_TRIM : P.PANEL_B);
      }
    }
    // 桅杆与传感器
    G.box(110, 118, 134, 138, -4, 4, P.METAL_DARK);
    G.box(112, 116, 138, 160, -2, 2, P.METAL_DARK);
    G.box(104, 124, 150, 152, -1, 1, P.METAL_PALE);
    G.box(108, 120, 154, 160, -6, 6, P.HULL_SLATE);
    G.box(112, 116, 160, 166, -1, 1, P.METAL_DARK);
    G.box(111, 117, 164, 169, -2, 2, P.EMIT_CYAN);
    symBox(G, 126, 150, 132, 134, 6, 8, P.METAL_PALE);
    symBox(G, 126, 150, 134, 140, 7, 8, P.HULL_SLATE);
    // 塔前主炮座/测距仪
    G.box(136, 148, 134, 140, -6, 6, P.HULL_SLATE);
    G.box(142, 150, 136, 138, -3, 3, P.EMIT_AMBER);
  }

  // ---------- 5. 舰首双叉刃翼 + 中央主炮 ----------
  const prongSec = (x) => {
    const t = clamp((x - 300) / 268, 0, 1);
    const hw = lerp(26, 4, Math.pow(t, 1.22));
    const hh = lerp(17, 5, Math.pow(t, 1.15));
    const yc = lerp(-2, 4, Math.pow(t, 1.5));
    const zc = 56 - t * 12;
    return { hh, hw, yc, zc, p: 2.55 };
  };
  for (const s of [-1, 1]) {
    G.loftX(304, 568, (x) => {
      const q = prongSec(x);
      return { yc: q.yc, hh: q.hh, hw: q.hw, zc: s * q.zc, p: q.p };
    }, 4.5, (x, y, z) => {
      const q = prongSec(x);
      const yRel = (y - (q.yc - q.hh)) / (2 * q.hh);
      const lz = z - s * q.zc;
      const inner = s > 0 ? lz < -q.hw * 0.45 : lz > q.hw * 0.45;
      if (inner) return (Math.floor(x / 26) & 1) ? P.DEEP_DARK : P.HULL_DARKER;
      if (yRel > 0.68) return (Math.floor((x + 20) / 38) % 3 === 0) ? P.HULL_WARM : ((Math.floor(x / 38) & 1) ? P.HULL_LIGHT : P.PANEL_C);
      if (yRel < 0.26) return P.HULL_SLATE;
      return (Math.floor((x + 15) / 44) % 4 === 0) ? P.HULL_WARM : P.HULL_LIGHT;
    });
    // 叉刃上层叠甲片与金色刃口
    for (let x = 326; x < 552; x += 40) {
      const xb = Math.min(558, x + 34);
      const xm = (x + xb) / 2;
      const q = prongSec(xm);
      const yt = Math.round(q.yc + q.hh);
      G.box(x, xb, yt - 3, yt + 4, s * Math.round(q.zc - q.hw * 0.72), s * Math.round(q.zc + q.hw * 0.55), (Math.floor(x / 40) & 1) ? P.HULL_LIGHT : P.PANEL_C);
      G.box(x + 4, xb - 4, yt + 3, yt + 7, s * Math.round(q.zc - q.hw * 0.42), s * Math.round(q.zc + q.hw * 0.28), P.HULL_WARM);
      G.box(xb - 4, xb, yt - 2, yt + 6, s * Math.round(q.zc + q.hw * 0.5), s * Math.round(q.zc + q.hw * 0.72), P.GOLD_TRIM);
      // 外侧边缘青灯
      G.box(x + 6, xb - 8, yt - 8, yt - 6, s * Math.round(q.zc + q.hw + 1), s * Math.round(q.zc + q.hw + 3), P.EMIT_CYAN);
      // 内侧琥珀导能槽
      G.box(x + 4, xb - 4, Math.round(q.yc) - 1, Math.round(q.yc) + 1, s * Math.round(q.zc - q.hw - 2), s * Math.round(q.zc - q.hw + 1), P.EMIT_AMBER);
    }
    // 刃尖金冠
    const qt = prongSec(553);
    G.box(552, 566, Math.round(qt.yc - 3), Math.round(qt.yc + 5), s * Math.round(qt.zc - 4), s * Math.round(qt.zc + 4), P.GOLD_TRIM);
    G.box(558, 568, Math.round(qt.yc - 1), Math.round(qt.yc + 3), s * Math.round(qt.zc - 2), s * Math.round(qt.zc + 2), P.METAL_PALE);
  }
  // 叉间深槽与托架
  G.box(312, 566, -22, -15, -22, 22, P.DEEP_DARK);
  symBox(G, 330, 540, -14, -10, 17, 20, P.EMIT_DIM_AMBER);
  for (const bx of [348, 412, 476, 534]) {
    G.box(bx - 5, bx + 5, -18, 19, -30, 30, P.HULL_SLATE);
    G.box(bx - 3, bx + 3, 16, 22, -24, 24, P.METAL_DARK);
    symBox(G, bx - 2, bx + 2, 20, 23, 22, 28, P.GOLD_TRIM);
  }
  // 主炮基座
  G.box(270, 360, -32, 26, -30, 30, P.HULL_SLATE);
  G.box(280, 395, -28, 30, -26, 26, P.DEEP_DARK);
  for (let k = 0; k < 4; k++) {
    G.box(286 + k * 24, 302 + k * 24, 28, 38 - k * 2, -22 + k * 2, 22 - k * 2, k % 2 ? P.HULL_WARM : P.HULL_LIGHT);
    symBox(G, 290 + k * 24, 300 + k * 24, 14, 26, 24 - k, 32 - k * 2, P.GOLD_TRIM);
  }
  // 主炮后部散热片
  for (let z = -24; z <= 24; z += 8) {
    G.box(268, 282, -22, 22, z, z + 3, P.METAL_DARK);
  }
  // 主炮炮身（八边近圆管，分段配色 + 琥珀导能槽 + 青色环）
  const cannonYc = -1, cannonZc = 0;
  tubeX(G, 392, 604, cannonYc, cannonZc, 16, 12.5, 4.4, (x, ang, rr) => {
    const seg = Math.floor((x - 392) / 30);
    let c = seg % 3 === 0 ? P.HULL_WARM : (seg % 3 === 1 ? P.HULL_LIGHT : P.PANEL_C);
    // 环形深槽 / 金环
    const xm = (x - 392) % 30;
    if (xm < 3) c = P.METAL_DARK;
    if (xm === 3 || xm === 4) c = P.GOLD_TRIM;
    // 顶/底/两侧导能槽
    const a = Math.abs(ang);
    const top = Math.abs(a - Math.PI / 2) < 0.24;
    const side = a < 0.24 || Math.abs(a - Math.PI) < 0.24;
    if ((top || side) && xm >= 8 && xm <= 24 && x > 400 && x < 590) {
      c = ((Math.floor((x - 8) / 30) + (side ? 1 : 0)) & 1) ? P.EMIT_AMBER : P.EMIT_CYAN;
    }
    return c;
  });
  // 炮身外层加强箍
  for (const rx of [430, 486, 542]) {
    tubeX(G, rx, rx + 8, cannonYc, cannonZc, 19, 18.5, 5, (x, ang) => {
      const a = Math.abs(ang);
      if (Math.abs(a - Math.PI / 2) < 0.45 || a < 0.35 || Math.abs(a - Math.PI) < 0.35) return P.GOLD_TRIM;
      return P.HULL_SLATE;
    });
  }
  // 炮口：大号装甲口沿 + 四片外扩口瓣 + 内腔发光
  tubeX(G, 574, 612, cannonYc, cannonZc, 25, 23, 7, (x, ang) => {
    if (x < 580) return P.HULL_WARM;
    if (x < 604) {
      const k = Math.floor((ang + Math.PI) / (Math.PI / 4)) % 2;
      return k === 0 ? P.METAL_DARK : P.HULL_SLATE;
    }
    return P.GOLD_TRIM;
  });
  // 炮口内环与喉部发光盘
  tubeX(G, 590, 614, cannonYc, cannonZc, 18, 17, 5, (x, ang, rr) => (x > 606 ? P.METAL_PALE : P.DEEP_DARK));
  discX(G, 592, cannonYc, cannonZc, 15, (y, z, rr) => (rr < 0.42 ? P.EMIT_HOT : (rr < 0.75 ? P.EMIT_AMBER : P.EMIT_ORANGE)), 2);
  // 炮口四片花瓣
  for (const [dy, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let k = 0; k < 3; k++) {
      const off = 24 + k * 4;
      G.box(588 + k * 3, 612 + k * 2, cannonYc + dy * off - (dz ? 5 : 3), cannonYc + dy * off + (dz ? 5 : 3), cannonZc + dz * off - (dy ? 5 : 3), cannonZc + dz * off + (dy ? 5 : 3), k === 0 ? P.HULL_LIGHT : P.HULL_WARM);
    }
  }
  // 炮身与舰体间支撑臂
  symBox(G, 402, 448, -24, -12, 18, 32, P.HULL_SLATE);
  symBox(G, 498, 530, -22, -10, 16, 26, P.DEEP_DARK);

  // ---------- 6. 舰尾推进组 ----------
  // 尾部阶梯退台
  for (let k = 0; k < 4; k++) {
    const xa = -512 - k * 11, xb = -486 - k * 11;
    G.box(xa, xb, -62 + k * 5, 56 - k * 4, -100 + k * 7, 100 - k * 7, k === 0 ? P.HULL_SLATE : (k === 1 ? P.HULL_DARKER : (k === 2 ? P.PANEL_B : P.DEEP_DARK)));
  }
  G.box(-548, -500, -46, 42, -84, 84, P.HULL_SLATE);
  // 尾部侧甲
  symBox(G, -500, -430, -46, 40, 72, 100, P.HULL_WARM);
  symBox(G, -470, -420, -56, 24, 98, 112, P.HULL_LIGHT);
  symBox(G, -452, -418, -64, 10, 104, 118, P.PANEL_C);
  // 尾部上鳍（后掠垂直翼）
  for (let k = 0; k < 5; k++) {
    const xa = -505 + k * 22, xb = -462 + k * 22;
    symBox(G, xa, xb, 46 + k * 4, 58 + k * 5, 80 + k * 3, 86 + k * 3, k === 4 ? P.GOLD_TRIM : P.HULL_LIGHT);
    symBox(G, xa, xb, 46 + k * 4, 54 + k * 5, 75 + k * 3, 83 + k * 3, P.HULL_SLATE);
  }
  // 尾部下鳍
  for (let k = 0; k < 3; k++) {
    symBox(G, -496 + k * 18, -462 + k * 18, -48 - k * 3, -30, 92 + k * 3, 100 + k * 3, k === 2 ? P.GOLD_TRIM : P.HULL_SLATE);
  }

  const nozzles = [
    { y: 16, z: 0, r: 30, main: true },
    { y: -2, z: 62, r: 23, main: true },
    { y: -2, z: -62, r: 23, main: true },
    { y: -36, z: 30, r: 15, main: false },
    { y: -36, z: -30, r: 15, main: false },
    { y: 40, z: 76, r: 9, main: false },
    { y: 40, z: -76, r: 9, main: false },
  ];
  for (const nz of nozzles) {
    const r = nz.r;
    // 外整流罩
    tubeX(G, -560, -522, nz.y, nz.z, r + 5, r + 4, 5, (x, ang) => {
      if (x < -555) return P.GOLD_TRIM;
      if (x < -548) return P.METAL_DARK;
      const k = Math.floor((ang + Math.PI) / (Math.PI / 6)) % 3;
      return k === 0 ? P.HULL_SLATE : (k === 1 ? P.METAL_DARK : P.HULL_DARKER);
    });
    // 深内腔
    tubeX(G, -556, -520, nz.y, nz.z, r - 1, r - 2, 4, () => P.TRENCH);
    // 喉部发光盘（三层同心）
    discX(G, -524, nz.y, nz.z, r - 3, (y, z, rr) => (rr < 0.36 ? P.EMIT_HOT : (rr < 0.7 ? P.EMIT_AMBER : P.EMIT_ORANGE)), 3);
    // 喷口外圈小金色箭头卡扣
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const yy = Math.round(nz.y + Math.cos(a) * (r + 5));
      const zz = Math.round(nz.z + Math.sin(a) * (r + 5));
      G.box(-562, -556, yy - 3, yy + 3, zz - 3, zz + 3, P.METAL_PALE);
    }
  }

  // ---------- 7. 侧面机库开口（右舷 +Z，x∈[26,118]） ----------
  {
    const x0 = 26, x1 = 118;
    const y0 = -14, y1 = 26;
    const steps = 6;
    for (let i = 0; i < steps; i++) {
      const xa = Math.round(x0 + ((x1 - x0) * i) / steps);
      const xb = Math.round(x0 + ((x1 - x0) * (i + 1)) / steps);
      const xm = (xa + xb) / 2;
      const zw = Math.round(prof.zwAt(xm, 4));
      // 深色门洞
      G.box(xa, xb, y0 + 3, y1 - 3, zw - 2, zw + 3, P.TRENCH);
      // 上下口沿装甲
      G.box(xa, xb, y1 - 2, y1 + 6, zw - 4, zw + 10, P.HULL_LIGHT);
      G.box(xa, xb, y0 - 6, y0 + 3, zw - 4, zw + 9, P.HULL_WARM);
      G.box(xa, xb, y1 + 3, y1 + 5, zw + 6, zw + 9, P.GOLD_TRIM);
      // 内部导引光
      G.box(xa + 2, xb - 2, y1 - 8, y1 - 6, zw + 1, zw + 4, P.EMIT_CYAN);
      G.box(xa + 2, xb - 2, y0 + 7, y0 + 9, zw + 1, zw + 4, P.EMIT_AMBER);
      // 门洞竖向格栅
      if (i === 1 || i === 4) G.box(xa, xa + 3, y0 + 3, y1 - 3, zw + 1, zw + 6, P.HULL_SLATE);
    }
    // 机库口两侧厚门框
    for (const fx of [x0 - 8, x1 - 2]) {
      const zw = Math.round(prof.zwAt(fx, 4));
      G.box(fx, fx + 10, y0 - 10, y1 + 12, zw - 4, zw + 12, P.HULL_WARM);
      G.box(fx + 2, fx + 8, y0 - 4, y1 + 6, zw + 10, zw + 14, P.HULL_SLATE);
      G.box(fx + 4, fx + 6, y0 + 4, y0 + 14, zw + 14, zw + 16, P.EMIT_AMBER);
      G.box(fx + 4, fx + 6, y1 - 14, y1 - 4, zw + 14, zw + 16, P.EMIT_CYAN);
    }
  }

  // ---------- 8. 侧舷护盾发射节点与细节窗灯 ----------
  for (const x of [-360, -210, -60, 210]) {
    for (const s of [-1, 1]) {
      const zw = Math.round(prof.zwAt(x, 40));
      G.box(x - 8, x + 8, 36, 50, s * (zw - 4), s * (zw + 5), P.HULL_SLATE);
      G.box(x - 5, x + 5, 41, 47, s * (zw + 3), s * (zw + 8), P.EMIT_CYAN);
      G.box(x - 12, x - 8, 38, 48, s * (zw - 2), s * (zw + 3), P.GOLD_TRIM);
      G.box(x + 8, x + 12, 38, 48, s * (zw - 2), s * (zw + 3), P.GOLD_TRIM);
    }
  }
  // 舰体侧窗点缀
  for (let x = -390; x < 250; x += 32) {
    const zw = Math.round(prof.zwAt(x, 36));
    for (const s of [-1, 1]) {
      if ((Math.floor((x + 390) / 32) % 3) !== 1) {
        G.box(x, x + 6, 38, 41, s * (zw - 2), s * (zw + 1), (Math.floor(x / 32) & 1) ? P.EMIT_CYAN : P.EMIT_DIM_AMBER);
      }
    }
  }

  // ---------- 9. 脉冲炮台基座（炮塔头单独网格） ----------
  const turretPositions = [
    [272, topAt(272) + 7, 0, 1.35, 'C'],
    [212, topAt(212) + 12, -40, 1.2, 'B'],
    [212, topAt(212) + 12, 40, 1.2, 'D'],
    [-26, topAt(-26) + 15, -30, 1.22, 'F'],
    [-26, topAt(-26) + 15, 30, 1.22, 'B'],
    [-128, topAt(-128) + 17, 0, 1.3, 'C'],
    [-236, topAt(-236) + 15, -38, 1.18, 'D'],
    [-236, topAt(-236) + 15, 38, 1.18, 'E'],
    [-342, topAt(-342) + 11, 0, 1.25, 'F'],
  ];
  const turrets = turretPositions.map(([x, y, z, scale, group], i) => {
    const iy = Math.round(y), iz = Math.round(z);
    // 基座环与装甲座
    G.box(Math.round(x) - 13, Math.round(x) + 13, iy - 8, iy + 1, iz - 13, iz + 13, P.HULL_SLATE);
    G.box(Math.round(x) - 10, Math.round(x) + 10, iy, iy + 4, iz - 10, iz + 10, P.DEEP_DARK);
    G.box(Math.round(x) - 11, Math.round(x) - 8, iy, iy + 3, iz - 11, iz + 11, P.GOLD_TRIM);
    return { pos: [x, y + 2, z], scale, group, index: i };
  });
  // 炮口主炮位置与舰桥/机库锚点
  const spec = {
    kind: 'flagship',
    profile: prof,
    length: 1120,
    bounds: { min: [-558, -92, -150], max: [616, 138, 150] },
    nozzles: nozzles.map((n) => ({ pos: [-552, n.y, n.z], radius: n.r * 0.78, length: n.r * (n.main ? 5.6 : 4.6), main: n.main })),
    turrets,
    muzzle: [612, cannonYc, cannonZc],
    cannonBase: [392, cannonYc, cannonZc],
    hangarMouth: [72, 6, 132],
    shield: { center: [8, -4, 0], radii: [578, 98, 152] },
  };
  return { grid: G, spec };
}

// ============================================================================
// 近卫舰「壁垒」：紧凑厚实，约 194 格长
// ============================================================================
export function buildEscort() {
  const G = new VoxelGrid([-104, -34, -58], [100, 40, 58]);
  const prof = makeProfile(
    [-86, -68, -40, -5, 30, 56, 78, 88],
    [18, 24, 28, 28, 22, 14, 8, 4],
    [-18, -22, -24, -24, -20, -14, -8, -3],
    [27, 35, 40, 42, 38, 30, 22, 18],
    2.4
  );
  const topAt = (x) => prof.at(x).top;
  const botAt = (x) => prof.at(x).bot;
  G.loftX(-88, 88, (x) => {
    const s = prof.at(x);
    return { yc: (s.top + s.bot) / 2, hh: (s.top - s.bot) / 2, hw: s.hw, p: 2.4 };
  }, 3.2, (x, y, z) => {
    const s = prof.at(x);
    const rel = (y - s.bot) / (s.top - s.bot);
    if (rel < 0.24) return (Math.floor(x / 24) & 1) ? P.HULL_SLATE : P.HULL_DARKER;
    if (rel > 0.72) return (Math.floor((x + 90) / 26) % 3 === 0) ? P.HULL_WARM : ((Math.floor(x / 26) & 1) ? P.HULL_LIGHT : P.PANEL_C);
    return (Math.floor((x + 100 + Math.floor(y / 12) * 7) / 30) % 5 === 0) ? P.HULL_MID : P.HULL_LIGHT;
  });

  // 厚实侧舷装甲（多层叠片）
  for (let x = -74, i = 0; x < 42; x += 28, i++) {
    const xa = x, xb = Math.min(46, x + 22);
    const xm = (xa + xb) / 2;
    const zw = Math.round(prof.zwAt(xm, 8));
    symBox(G, xa, xb, -8, 20, zw - 4, zw + 7, i % 2 ? P.HULL_LIGHT : P.HULL_WARM);
    symBox(G, xa + 3, xb - 3, 16, 27, zw - 6, zw + 2, P.PANEL_C);
    symBox(G, xa + 4, xb - 4, 0, 12, zw + 4, zw + 10, P.HULL_SLATE); // 突出侧甲块
    symBox(G, xa + 5, xb - 5, 18, 19, zw + 6, zw + 9, P.GOLD_TRIM);
    symBox(G, xa + 8, xb - 8, 6, 8, zw + 9, zw + 12, i % 2 ? P.EMIT_CYAN : P.EMIT_AMBER);
    // 侧舷深槽
    symBox(G, xb, xb + 7, -8, 18, zw - 2, zw + 3, P.TRENCH);
  }
  // 腹部装甲与肋
  for (let x = -70; x < 40; x += 24) {
    const xa = x, xb = Math.min(48, x + 17);
    const xm = (xa + xb) / 2;
    const yb = Math.round(botAt(xm));
    const hw = Math.round(prof.at(xm).hw * 0.8);
    G.box(xa, xb, yb - 6, yb + 2, -hw, hw, P.HULL_SLATE);
    G.box(xa + 3, xb - 3, yb - 8, yb - 5, -hw + 6, hw - 6, P.DEEP_DARK);
    symBox(G, xa + 6, xb - 6, yb - 7, yb - 5, hw * 0.35, hw * 0.6, P.EMIT_DIM_AMBER);
  }
  // 背部三层叠甲 + 脊线
  const deckSegs = [[-66, -36, 22, 8], [-28, 2, 25, 11], [8, 40, 23, 9]];
  deckSegs.forEach(([x0, x1, zH, eh], si) => {
    deckPlates(G, prof, x0, x1, -zH, zH, eh, (i) => (i & 1) ? P.HULL_LIGHT : P.PANEL_C, null, 20);
    deckPlates(G, prof, x0 + 5, x1 - 5, -Math.round(zH * 0.52), Math.round(zH * 0.52), eh + 5, () => P.HULL_WARM, null, 20);
    const xm = (x0 + x1) / 2;
    const ty = Math.round(topAt(xm));
    G.box(x0 + 8, x1 - 8, ty + eh + 2, ty + eh + 8, -4, 4, P.HULL_LIGHT);
    G.box(x0 + 10, x1 - 10, ty + eh + 8, ty + eh + 9, -2, 2, P.GOLD_TRIM);
    // 前向 V 形叠甲
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        G.box(x1 - 12 - k * 6, x1 + 3 - k * 8, ty + 1 + k * 2, ty + 4 + k * 2, s * (zH + 1 + k * 3), s * (zH + 6 + k * 3), k === 0 ? P.HULL_LIGHT : P.HULL_WARM);
      }
      G.box(x0 + 8, x1 - 12, ty + 1, ty + eh - 1, s * (zH - 3), s * (zH - 1), si % 2 ? P.EMIT_AMBER : P.EMIT_CYAN);
    }
  });
  // 小巧指挥脊（前部偏上）
  {
    G.box(10, 40, 30, 36, -10, 10, P.DEEP_DARK);
    G.box(12, 38, 35, 43, -8, 8, P.HULL_LIGHT);
    G.box(14, 36, 42, 46, -5, 5, P.HULL_WARM);
    G.box(36, 38, 38, 41, -6, 6, P.EMIT_CYAN);
    symBox(G, 16, 32, 39, 40, 8, 10, P.EMIT_TEAL);
    G.box(22, 28, 46, 52, -1, 1, P.METAL_DARK);
    G.box(23, 27, 51, 54, -2, 2, P.EMIT_CYAN);
  }
  // 双叉短刃
  const psec = (x) => {
    const t = clamp((x - 56) / 40, 0, 1);
    return { hw: lerp(11, 3.5, Math.pow(t, 1.1)), hh: lerp(8, 3, Math.pow(t, 1.1)), yc: lerp(-1, 2, t), zc: lerp(17, 12, t), p: 2.5 };
  };
  for (const s of [-1, 1]) {
    G.loftX(56, 97, (x) => {
      const q = psec(x);
      return { yc: q.yc, hh: q.hh, hw: q.hw, zc: s * q.zc, p: q.p };
    }, 3.5, (x, y, z) => {
      const q = psec(x);
      const yRel = (y - (q.yc - q.hh)) / (2 * q.hh);
      const lz = z - s * q.zc;
      const inner = s > 0 ? lz < -q.hw * 0.4 : lz > q.hw * 0.4;
      if (inner) return P.DEEP_DARK;
      if (yRel > 0.62) return (Math.floor(x / 12) & 1) ? P.HULL_LIGHT : P.PANEL_C;
      if (yRel < 0.3) return P.HULL_SLATE;
      return P.HULL_LIGHT;
    });
    // 刃上叠板与金边
    G.box(64, 90, 5, 9, s * 12, s * 20, P.HULL_LIGHT);
    G.box(76, 88, 8, 11, s * 14, s * 18, P.HULL_WARM);
    G.box(92, 98, 2, 6, s * 10, s * 15, P.GOLD_TRIM);
    G.box(68, 86, 3, 4, s * 21, s * 23, P.EMIT_CYAN);
  }
  // 叉间暗槽与中央感应器
  G.box(52, 82, -2, 3, -7, 7, P.DEEP_DARK);
  G.box(72, 82, 0, 2, -3, 3, P.EMIT_AMBER);

  // 引擎组
  for (let k = 0; k < 3; k++) {
    G.box(-94 - k * 4, -80 - k * 2, -24 + k * 3, 22 - k * 3, -44 + k * 5, 44 - k * 5, k === 0 ? P.HULL_SLATE : (k === 1 ? P.HULL_DARKER : P.DEEP_DARK));
  }
  const nozzles = [
    { y: 0, z: 20, r: 11, main: true },
    { y: 0, z: -20, r: 11, main: true },
    { y: 13, z: 0, r: 8, main: false },
  ];
  for (const nz of nozzles) {
    const r = nz.r;
    tubeX(G, -104, -84, nz.y, nz.z, r + 4, r + 3.5, 4, (x, ang) => (x < -100 ? P.GOLD_TRIM : (x < -95 ? P.METAL_DARK : P.HULL_SLATE)));
    tubeX(G, -102, -84, nz.y, nz.z, r - 1, r - 2, 3, () => P.TRENCH);
    discX(G, -87, nz.y, nz.z, r - 2, (y, z, rr) => (rr < 0.38 ? P.EMIT_HOT : (rr < 0.72 ? P.EMIT_AMBER : P.EMIT_ORANGE)), 2);
  }
  // 后掠侧翼
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      G.box(-82 + k * 12, -56 + k * 12, 18 + k * 2, 27 + k * 2, s * (41 + k * 4), s * (47 + k * 4), k === 3 ? P.GOLD_TRIM : P.HULL_LIGHT);
      G.box(-80 + k * 12, -58 + k * 12, 15 + k * 2, 19 + k * 2, s * (40 + k * 4), s * (46 + k * 4), P.HULL_WARM);
    }
  }
  // CIWS 炮座（4 座，炮头单独网格并指向目标）
  const ciws = [
    { pos: [26, topAt(26) + 11, 27], scale: 1.0 },
    { pos: [26, topAt(26) + 11, -27], scale: 1.0 },
    { pos: [-42, topAt(-42) + 10, 25], scale: 1.0 },
    { pos: [-42, topAt(-42) + 10, -25], scale: 1.0 },
  ];
  for (const c of ciws) {
    const [x, y, z] = c.pos;
    G.box(Math.round(x) - 7, Math.round(x) + 7, Math.round(y) - 6, Math.round(y), Math.round(z) - 7, Math.round(z) + 7, P.HULL_SLATE);
    G.box(Math.round(x) - 5, Math.round(x) + 5, Math.round(y) - 1, Math.round(y) + 2, Math.round(z) - 5, Math.round(z) + 5, P.DEEP_DARK);
  }
  // 侧舷点防御灯与细节
  for (let x = -70; x < 40; x += 20) {
    for (const s of [-1, 1]) {
      const zw = Math.round(prof.zwAt(x, 26));
      G.box(x, x + 5, 24, 27, s * (zw - 3), s * (zw + 1), (Math.floor(x / 20) & 1) ? P.EMIT_CYAN : P.EMIT_AMBER);
    }
  }
  const spec = {
    kind: 'escort',
    length: 194,
    nozzles: nozzles.map((n) => ({ pos: [-98, n.y, n.z], radius: n.r * 0.78, length: n.r * (n.main ? 5.4 : 4.4), main: n.main })),
    ciws,
    shield: { center: [-2, 1, 0], radii: [112, 36, 58] },
  };
  return { grid: G, spec };
}

// ============================================================================
// 前卫舰「长矛」：舒展修长，外伸导弹发射部，约 212 格长
// ============================================================================
export function buildVanguard() {
  const G = new VoxelGrid([-110, -28, -50], [108, 34, 50]);
  const prof = makeProfile(
    [-92, -74, -46, -8, 32, 62, 84, 94],
    [10, 14, 16, 15, 12, 9, 6, 4],
    [-8, -11, -12, -12, -10, -8, -5, -2],
    [13, 19, 24, 26, 22, 17, 12, 8],
    2.5
  );
  const topAt = (x) => prof.at(x).top;
  const botAt = (x) => prof.at(x).bot;
  G.loftX(-94, 94, (x) => {
    const s = prof.at(x);
    return { yc: (s.top + s.bot) / 2, hh: (s.top - s.bot) / 2, hw: s.hw, p: 2.5 };
  }, 3, (x, y, z) => {
    const s = prof.at(x);
    const rel = (y - s.bot) / (s.top - s.bot);
    if (rel < 0.26) return P.HULL_SLATE;
    if (rel > 0.7) return (Math.floor((x + 100) / 24) % 3 === 0) ? P.HULL_WARM : ((Math.floor(x / 24) & 1) ? P.HULL_LIGHT : P.PANEL_C);
    return (Math.floor((x + 100) / 34) % 4 === 0) ? P.HULL_MID : P.HULL_LIGHT;
  });

  // 长条外伸导弹发射翼（两侧）
  const missileCells = [];
  for (const s of [-1, 1]) {
    // 渐变外伸翼体（阶梯）
    for (let x = -58, i = 0; x < 50; x += 18, i++) {
      const xa = x, xb = Math.min(58, x + 16);
      const xm = (xa + xb) / 2;
      const hw = Math.round(prof.at(xm).hw);
      const zOut = 40 - Math.abs(xm + 5) * 0.06;
      const zIn = Math.max(hw - 6, 16);
      const y0 = 0, y1 = 8;
      G.box(xa, xb, y0, y1, s * zIn, s * Math.round(zOut), i % 2 ? P.HULL_LIGHT : P.PANEL_C);
      G.box(xa + 2, xb - 2, y1, y1 + 3, s * (zIn + 4), s * (Math.round(zOut) - 3), P.HULL_WARM);
      // 翼下深色与发光边
      G.box(xa + 2, xb - 2, y0 - 4, y0, s * (zIn + 2), s * (Math.round(zOut) - 4), P.HULL_SLATE);
      G.box(xa + 3, xb - 3, y0 - 5, y0 - 3, s * (zIn + 6), s * (Math.round(zOut) - 8), P.EMIT_AMBER);
      // 金边
      G.box(xb - 3, xb, y1 - 1, y1 + 4, s * (zIn + 2), s * (Math.round(zOut) - 2), P.GOLD_TRIM);
    }
    // 发射槽列：沿翼背成排的暗槽 + 琥珀内光 + 导弹舱门框
    const cellXs = [-44, -28, -12, 4, 20, 36];
    for (let ci = 0; ci < cellXs.length; ci++) {
      const cx = cellXs[ci];
      const zc = 31 + (ci % 2) * 2;
      // 槽外框
      G.box(cx - 6, cx + 7, 8, 11, s * (zc - 6), s * (zc + 6), P.METAL_DARK);
      G.box(cx - 4, cx + 5, 8, 10, s * (zc - 4), s * (zc + 4), P.TRENCH);
      // 内部储能条
      G.box(cx - 2, cx + 3, 8, 9, s * (zc - 2), s * (zc + 2), P.EMIT_AMBER);
      // 两侧导轨金边
      G.box(cx - 5, cx + 6, 10, 11, s * (zc - 6), s * (zc - 5), P.GOLD_TRIM);
      G.box(cx - 5, cx + 6, 10, 11, s * (zc + 5), s * (zc + 6), P.GOLD_TRIM);
      missileCells.push({ pos: [cx + 1, 11.5, s * zc], side: s, scale: 1.0, cellIndex: ci });
    }
    // 翼尖细长刃与青灯
    for (let k = 0; k < 5; k++) {
      G.box(46 + k * 6, 56 + k * 4, 2 + k, 7 + k, s * (38 + k * 1), s * (40 + k * 1), k === 4 ? P.GOLD_TRIM : P.HULL_LIGHT);
    }
    G.box(-20, 18, 4, 6, s * 41, s * 43, P.EMIT_CYAN);
  }

  // 背部修长脊刃与层叠板
  for (let x = -72, i = 0; x < 48; x += 30, i++) {
    const xa = x, xb = Math.min(54, x + 26);
    const xm = (xa + xb) / 2;
    const ty = Math.round(topAt(xm));
    G.box(xa, xb, ty - 3, ty + 5, -15, 15, i % 2 ? P.HULL_LIGHT : P.PANEL_C);
    G.box(xa + 3, xb - 3, ty + 4, ty + 9, -9, 9, P.HULL_WARM);
    G.box(xa + 6, xb - 6, ty + 8, ty + 12, -3, 3, P.HULL_LIGHT);
    G.box(xa + 7, xb - 7, ty + 12, ty + 13, -2, 2, P.GOLD_TRIM);
    symBox(G, xa + 4, xb - 8, ty + 2, ty + 4, 16, 19, i % 2 ? P.EMIT_CYAN : P.EMIT_AMBER);
    // 前向 V 叠甲
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        G.box(xb - 14 - k * 6, xb + 2 - k * 8, ty, ty + 3 + k, s * (15 + k * 3), s * (20 + k * 3), k === 0 ? P.HULL_LIGHT : P.HULL_WARM);
      }
    }
  }
  // 舰桥小脊
  {
    G.box(4, 30, 18, 25, -8, 8, P.DEEP_DARK);
    G.box(6, 28, 24, 31, -6, 6, P.HULL_LIGHT);
    G.box(8, 26, 30, 34, -4, 4, P.HULL_WARM);
    G.box(26, 28, 27, 30, -5, 5, P.EMIT_CYAN);
    G.box(14, 18, 34, 41, -1, 1, P.METAL_DARK);
    G.box(15, 17, 40, 43, -2, 2, P.EMIT_CYAN);
  }
  // 双叉长刃
  const psec = (x) => {
    const t = clamp((x - 60) / 48, 0, 1);
    return { hw: lerp(7.5, 2.6, Math.pow(t, 1.15)), hh: lerp(5.5, 2.2, Math.pow(t, 1.15)), yc: lerp(0, 2.5, t), zc: lerp(11, 8, t), p: 2.5 };
  };
  for (const s of [-1, 1]) {
    G.loftX(60, 107, (x) => {
      const q = psec(x);
      return { yc: q.yc, hh: q.hh, hw: q.hw, zc: s * q.zc, p: q.p };
    }, 3.2, (x, y, z) => {
      const q = psec(x);
      const yRel = (y - (q.yc - q.hh)) / (2 * q.hh);
      const lz = z - s * q.zc;
      const inner = s > 0 ? lz < -q.hw * 0.35 : lz > q.hw * 0.35;
      if (inner) return P.DEEP_DARK;
      if (yRel > 0.6) return (Math.floor(x / 12) & 1) ? P.HULL_LIGHT : P.PANEL_C;
      return P.HULL_LIGHT;
    });
    G.box(68, 100, 4, 7, s * 9, s * 15, P.HULL_LIGHT);
    G.box(78, 96, 6, 9, s * 10, s * 13, P.HULL_WARM);
    G.box(101, 108, 1, 5, s * 6, s * 10, P.GOLD_TRIM);
    G.box(72, 94, 2, 3, s * 16, s * 18, P.EMIT_CYAN);
  }
  G.box(58, 92, -2, 2, -5, 5, P.DEEP_DARK);
  G.box(76, 90, -1, 1, -2, 2, P.EMIT_AMBER);

  // 引擎组
  for (let k = 0; k < 3; k++) {
    G.box(-102 - k * 3, -92 - k * 2, -12 + k * 2, 12 - k * 2, -18 + k * 2, 18 - k * 2, k === 0 ? P.HULL_SLATE : (k === 1 ? P.HULL_DARKER : P.DEEP_DARK));
  }
  const nozzles = [
    { y: 0, z: 10, r: 7.5, main: true },
    { y: 0, z: -10, r: 7.5, main: true },
    { y: 8, z: 0, r: 5.5, main: false },
  ];
  for (const nz of nozzles) {
    const r = nz.r;
    tubeX(G, -110, -94, nz.y, nz.z, r + 3.5, r + 3, 3.5, (x) => (x < -106 ? P.GOLD_TRIM : (x < -101 ? P.METAL_DARK : P.HULL_SLATE)));
    tubeX(G, -108, -94, nz.y, nz.z, r - 1, r - 1.5, 3, () => P.TRENCH);
    discX(G, -96, nz.y, nz.z, r - 1.5, (y, z, rr) => (rr < 0.38 ? P.EMIT_HOT : (rr < 0.72 ? P.EMIT_AMBER : P.EMIT_ORANGE)), 2);
  }
  // 尾部后掠长鳍
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      G.box(-88 + k * 13, -66 + k * 13, 10 + k * 2, 17 + k * 2, s * (20 + k * 3), s * (25 + k * 3), k === 4 ? P.GOLD_TRIM : P.HULL_LIGHT);
      G.box(-86 + k * 13, -68 + k * 13, 7 + k * 2, 11 + k * 2, s * (19 + k * 3), s * (24 + k * 3), P.HULL_WARM);
    }
  }
  // 侧舷航路灯与腹部细部
  for (let x = -60; x < 44; x += 18) {
    for (const s of [-1, 1]) {
      const zw = Math.round(prof.zwAt(x, 2));
      G.box(x, x + 7, 0, 2, s * (zw + 1), s * (zw + 3), (Math.floor(x / 18) & 1) ? P.EMIT_CYAN : P.EMIT_AMBER);
    }
    const yb = Math.round(botAt(x));
    G.box(x, x + 10, yb - 3, yb + 1, -7, 7, P.HULL_SLATE);
  }
  // 腹部纵向深槽
  G.box(-70, 44, Math.round(botAt(0)) - 4, Math.round(botAt(0)) - 2, -3, 3, P.DEEP_DARK);

  const spec = {
    kind: 'vanguard',
    length: 214,
    nozzles: nozzles.map((n) => ({ pos: [-103, n.y, n.z], radius: n.r * 0.78, length: n.r * (n.main ? 5.2 : 4.2), main: n.main })),
    missileCells,
    shield: { center: [0, 1, 0], radii: [122, 27, 52] },
  };
  return { grid: G, spec };
}

// ============================================================================
// 小艇「蜂羽」：约 34 格长
// ============================================================================
export function buildCraft() {
  const G = new VoxelGrid([-18, -8, -14], [20, 10, 14]);
  const prof = makeProfile([-12, -6, 0, 5], [4, 5, 4, 3], [-3, -4, -3, -2], [3, 7, 8, 6], 2.3);
  G.loftX(-12, 6, (x) => {
    const s = prof.at(x);
    return { yc: (s.top + s.bot) / 2, hh: (s.top - s.bot) / 2, hw: s.hw, p: 2.3 };
  }, 2.4, (x, y, z) => {
    const s = prof.at(x);
    const rel = (y - s.bot) / (s.top - s.bot);
    if (rel > 0.62) return Math.abs(z) < 3 && x > -2 ? P.EMIT_CYAN : P.HULL_LIGHT;
    if (rel < 0.28) return P.HULL_SLATE;
    return (Math.floor((x + 20) / 8) & 1) ? P.HULL_LIGHT : P.HULL_WARM;
  });
  // 小翼
  for (const s of [-1, 1]) {
    G.box(-8, 4, 0, 2, s * 8, s * 13, P.HULL_WARM);
    G.box(-10, -6, 0, 3, s * 10, s * 14, P.HULL_SLATE);
    G.box(0, 4, 1, 3, s * 11, s * 14, P.GOLD_TRIM);
    // 双叉小刃
    G.box(5, 12, -1, 3, s * 4, s * 7, P.HULL_LIGHT);
    G.box(11, 17, 0, 2, s * 4, s * 6, P.HULL_WARM);
    G.box(16, 19, 0, 2, s * 4, s * 5, P.GOLD_TRIM);
  }
  // 背脊与玻璃座舱
  G.box(-6, 4, 5, 6, -3, 3, P.HULL_LIGHT);
  G.box(-2, 5, 3, 5, -3, 3, P.EMIT_CYAN);
  G.box(-8, -4, 4, 6, -4, 4, P.HULL_WARM);
  // 尾喷口与发光
  G.box(-15, -11, -2, 4, -5, 5, P.HULL_SLATE);
  G.box(-16, -14, 1, 4, -4, 4, P.TRENCH);
  G.box(-16, -15, 2, 3, 3, 4, P.EMIT_HOT);
  G.box(-16, -15, 2, 3, -4, -3, P.EMIT_HOT);
  // 两侧细灯
  for (const s of [-1, 1]) G.box(-4, 2, -1, 0, s * 8, s * 9, P.EMIT_AMBER);
  const spec = {
    kind: 'craft',
    length: 34,
    nozzles: [
      { pos: [-16, 2.5, 2.5], radius: 2.4, length: 13, main: true },
      { pos: [-16, 2.5, -2.5], radius: 2.4, length: 13, main: true },
    ],
    shield: null,
  };
  return { grid: G, spec };
}

// ============================================================================
// 独立炮塔头：旗舰脉冲炮塔 / 近卫 CIWS
// ============================================================================
export function buildTurretHead() {
  const G = new VoxelGrid([-8, -8, -8], [36, 10, 10]);
  // 旋转基座
  G.box(-7, 2, -6, 4, -7, 7, P.DEEP_DARK);
  G.box(-7, 0, -7, 5, -8, 8, P.HULL_SLATE);
  // 炮塔壳体（前窄后宽）
  G.box(0, 11, -5, 5, -6, 6, P.HULL_LIGHT);
  G.box(2, 12, -1, 6, -5, 5, P.HULL_WARM);
  G.box(10, 14, -3, 4, -4, 4, P.HULL_SLATE);
  G.box(-2, 4, -6, 6, -4, 4, P.GOLD_TRIM);
  // 双炮管
  for (const s of [-1, 1]) {
    const zc = s * 3;
    G.box(12, 34, 1, 4, zc - 2, zc + 2, P.METAL_DARK);
    G.box(20, 23, 1, 4, zc - 3, zc + 3, P.HULL_SLATE);
    G.box(30, 35, 1, 4, zc - 2, zc + 2, P.GOLD_TRIM);
    G.box(33, 36, 2, 3, zc - 1, zc + 1, P.EMIT_CYAN);
  }
  // 脉冲发射口（中央大发光核）
  G.box(14, 22, 0, 5, -1, 1, P.EMIT_AMBER);
  G.box(21, 24, 1, 4, -2, 2, P.EMIT_HOT);
  // 侧向装甲片
  for (const s of [-1, 1]) {
    G.box(2, 8, 3, 7, s * 6, s * 8, P.HULL_SLATE);
    G.box(4, 6, 5, 8, s * 5, s * 7, P.EMIT_AMBER);
  }
  const spec = { muzzle: [36, 2.5, 0] };
  return { grid: G, spec };
}

// 近卫 CIWS 炮头：三管转管近防炮
export function buildCiwsHead() {
  const G = new VoxelGrid([-6, -6, -6], [26, 7, 7]);
  G.box(-5, 2, -5, 4, -5, 5, P.DEEP_DARK);
  G.box(-2, 4, -4, 5, -4, 4, P.HULL_SLATE);
  G.box(0, 3, 2, 6, -4, 4, P.HULL_WARM);
  G.box(3, 6, -1, 4, -3, 3, P.GOLD_TRIM);
  // 三根炮管围绕轴线
  const offs = [[1.8, 0], [-1.2, 1.8], [-1.2, -1.8]];
  for (const [dy, dz] of offs) {
    G.box(6, 24, Math.round(1 + dy - 0.8), Math.round(1 + dy + 0.8), Math.round(dz - 0.8), Math.round(dz + 0.8), P.METAL_DARK);
    G.box(21, 25, Math.round(1 + dy - 0.8), Math.round(1 + dy + 0.8), Math.round(dz - 0.8), Math.round(dz + 0.8), P.EMIT_HOT);
  }
  G.box(5, 9, -2, 4, -3, 3, P.HULL_LIGHT);
  const spec = { muzzle: [25, 1, 0] };
  return { grid: G, spec };
}