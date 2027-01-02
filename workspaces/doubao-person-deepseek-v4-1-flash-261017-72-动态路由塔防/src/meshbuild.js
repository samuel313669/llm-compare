// 程序化网格构造器：顶点的位置/法线/颜色(rgba，a 为自发光权重)/部件号
import {
  mat4Identity, mat4Mul, mat4Translate as T, mat4RotX as RX, mat4RotY as RY, mat4RotZ as RZ,
  mat4Scale as S, hexToRgb, mixRgb,
} from './math.js';

const cache = new Map();
/** 颜色以 sRGB 十六进制给定，进入线性渲染管线前做 gamma 2.2 展开 */
export function C(hex) {
  if (Array.isArray(hex)) return hex;
  if (!cache.has(hex)) {
    const c = hexToRgb(hex);
    cache.set(hex, [Math.pow(c[0], 2.2), Math.pow(c[1], 2.2), Math.pow(c[2], 2.2)]);
  }
  return cache.get(hex);
}

export function shade(c, k) {
  return [c[0] * k, c[1] * k, c[2] * k];
}

/** 塔/敌人主色 → 装甲底色（线性空间中的冷暗色） */
export function armor(c, t = 0.66) {
  return mixRgb(c, [0.009, 0.018, 0.043], t);
}

export function steelOf(c, t = 0.5) {
  return mixRgb(c, [0.25, 0.33, 0.46], t);
}

const PARTS = 8;

export class MeshBuilder {
  constructor() {
    this.buckets = Array.from({ length: PARTS }, () => []);
    this.pivots = Array.from({ length: PARTS }, () => [0, 0, 0]);
    this.partIndex = 0;
    this.xform = mat4Identity();
    this.stack = [];
  }

  /** 选择部件（0 为静态件），并记录部件枢轴 */
  part(i, px = 0, py = 0, pz = 0) {
    this.partIndex = i;
    this.pivots[i] = [px, py, pz];
    this.xform = mat4Identity();
    this.stack = [];
    return this;
  }

  push(m) {
    this.stack.push(this.xform);
    this.xform = mat4Mul(this.xform, m);
    return this;
  }

  pop() {
    this.xform = this.stack.pop() || mat4Identity();
    return this;
  }

  _emit(p, n, color, emis) {
    const m = this.xform;
    const wx = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
    const wy = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
    const wz = m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14];
    let nx = m[0] * n[0] + m[4] * n[1] + m[8] * n[2];
    let ny = m[1] * n[0] + m[5] * n[1] + m[9] * n[2];
    let nz = m[2] * n[0] + m[6] * n[1] + m[10] * n[2];
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    this.buckets[this.partIndex].push(wx, wy, wz, nx, ny, nz, color[0], color[1], color[2], emis);
  }

  /** 平直四边形，a→b→c→d 逆时针（从外侧看） */
  quad(a, b, c, d, color, emis = 0, normal = null) {
    let n = normal;
    if (!n) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      n = [n[0] / l, n[1] / l, n[2] / l];
    }
    this._emit(a, n, color, emis);
    this._emit(b, n, color, emis);
    this._emit(c, n, color, emis);
    this._emit(a, n, color, emis);
    this._emit(c, n, color, emis);
    this._emit(d, n, color, emis);
  }

  tri(a, b, c, color, emis = 0) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    n = [n[0] / l, n[1] / l, n[2] / l];
    this._emit(a, n, color, emis);
    this._emit(b, n, color, emis);
    this._emit(c, n, color, emis);
  }

  box(w, h, d, cx = 0, cy = 0, cz = 0, color = [0.5, 0.5, 0.5], emis = 0) {
    const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    const p = [
      [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
      [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0],
      [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0],
      [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
      [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1],
      [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0],
    ];
    const n = [
      [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0],
    ];
    for (let f = 0; f < 6; f++) {
      const o = f * 4;
      this.quad(p[o], p[o + 1], p[o + 2], p[o + 3], color, emis, n[f]);
    }
    return this;
  }

  cyl(rTop, rBot, h, cx = 0, cy = 0, cz = 0, color = [0.5, 0.5, 0.5], emis = 0, seg = 10, rotY = 0, caps = true) {
    const y0 = cy - h / 2, y1 = cy + h / 2;
    const slope = (rBot - rTop) / Math.max(h, 1e-4);
    const pt = (r, y, a) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2 + rotY, a1 = ((i + 1) / seg) * Math.PI * 2 + rotY;
      const n0 = [Math.cos(a0), slope, Math.sin(a0)];
      const n1 = [Math.cos(a1), slope, Math.sin(a1)];
      const l0 = Math.hypot(...n0) || 1, l1 = Math.hypot(...n1) || 1;
      const n0u = [n0[0] / l0, n0[1] / l0, n0[2] / l0];
      const n1u = [n1[0] / l1, n1[1] / l1, n1[2] / l1];
      const A = pt(rBot, y0, a0), B = pt(rBot, y0, a1), Cc = pt(rTop, y1, a1), D = pt(rTop, y1, a0);
      this._emit(A, n0u, color, emis); this._emit(B, n1u, color, emis); this._emit(Cc, n1u, color, emis);
      this._emit(A, n0u, color, emis); this._emit(Cc, n1u, color, emis); this._emit(D, n0u, color, emis);
      if (caps) {
        if (rTop > 1e-4) {
          this._emit([cx, y1, cz], [0, 1, 0], color, emis);
          this._emit(Cc, [0, 1, 0], color, emis);
          this._emit(D, [0, 1, 0], color, emis);
        }
        if (rBot > 1e-4) {
          this._emit([cx, y0, cz], [0, -1, 0], color, emis);
          this._emit(A, [0, -1, 0], color, emis);
          this._emit(B, [0, -1, 0], color, emis);
        }
      }
    }
    return this;
  }

  sphere(r, cx = 0, cy = 0, cz = 0, color = [0.5, 0.5, 0.5], emis = 0, sx = 1, sy = 1, sz = 1, seg = 10, rings = 6) {
    const P = (th, ph) => {
      const st = Math.sin(th);
      return [cx + Math.cos(ph) * st * r * sx, cy + Math.cos(th) * r * sy, cz + Math.sin(ph) * st * r * sz];
    };
    const N = (th, ph) => {
      const st = Math.sin(th);
      const v = [Math.cos(ph) * st / sx, Math.cos(th) / sy, Math.sin(ph) * st / sz];
      const l = Math.hypot(...v) || 1;
      return [v[0] / l, v[1] / l, v[2] / l];
    };
    for (let i = 0; i < rings; i++) {
      const th0 = (i / rings) * Math.PI, th1 = ((i + 1) / rings) * Math.PI;
      for (let j = 0; j < seg; j++) {
        const p0 = (j / seg) * Math.PI * 2, p1 = ((j + 1) / seg) * Math.PI * 2;
        const a = P(th0, p0), b = P(th1, p0), c = P(th1, p1), d = P(th0, p1);
        const na = N(th0, p0), nb = N(th1, p0), nc = N(th1, p1), nd = N(th0, p1);
        if (i > 0) { this._emit(a, na, color, emis); this._emit(b, nb, color, emis); this._emit(c, nc, color, emis); }
        if (i < rings - 1) { this._emit(a, na, color, emis); this._emit(c, nc, color, emis); this._emit(d, nd, color, emis); }
      }
    }
    return this;
  }

  torus(R, r, cx = 0, cy = 0, cz = 0, color = [0.5, 0.5, 0.5], emis = 0, segR = 20, segr = 7, arc = Math.PI * 2) {
    const N = (u, v) => [Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u)];
    for (let i = 0; i < segR; i++) {
      const u0 = (i / segR) * arc, u1 = ((i + 1) / segR) * arc;
      for (let j = 0; j < segr; j++) {
        const v0 = (j / segr) * Math.PI * 2, v1 = ((j + 1) / segr) * Math.PI * 2;
        const P = (u, v) => [cx + (R + r * Math.cos(v)) * Math.cos(u), cy + r * Math.sin(v), cz + (R + r * Math.cos(v)) * Math.sin(u)];
        const a = P(u0, v0), b = P(u1, v0), c = P(u1, v1), d = P(u0, v1);
        const na = N(u0, v0), nb = N(u1, v0), nc = N(u1, v1), nd = N(u0, v1);
        this._emit(a, na, color, emis); this._emit(b, nb, color, emis); this._emit(c, nc, color, emis);
        this._emit(a, na, color, emis); this._emit(c, nc, color, emis); this._emit(d, nd, color, emis);
      }
    }
    return this;
  }

  pyramid(r, h, seg, cx, cy, cz, color, emis = 0, rotY = 0) {
    const y0 = cy, y1 = cy + h;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2 + rotY, a1 = ((i + 1) / seg) * Math.PI * 2 + rotY;
      const A = [cx + Math.cos(a0) * r, y0, cz + Math.sin(a0) * r];
      const B = [cx + Math.cos(a1) * r, y0, cz + Math.sin(a1) * r];
      this.tri(A, B, [cx, y1, cz], color, emis);
    }
    return this;
  }

  build() {
    let total = 0;
    for (const b of this.buckets) total += b.length;
    const out = new Float32Array((total / 10) * 11);
    let o = 0;
    for (let p = 0; p < PARTS; p++) {
      const b = this.buckets[p];
      for (let i = 0; i < b.length; i += 10) {
        out[o++] = b[i]; out[o++] = b[i + 1]; out[o++] = b[i + 2];
        out[o++] = b[i + 3]; out[o++] = b[i + 4]; out[o++] = b[i + 5];
        out[o++] = b[i + 6]; out[o++] = b[i + 7]; out[o++] = b[i + 8]; out[o++] = b[i + 9];
        out[o++] = p;
      }
    }
    return { data: out, count: total / 10, pivots: this.pivots.map((p) => [...p]) };
  }
}

// ---------------------------------------------------------------------------
// 棋盘 / 协议层：使用 surface 着色器（顶点布局：pos3 nor3 col3 emis1 uv2 type1）
// ---------------------------------------------------------------------------
export const TILE = 1.6;

class SurfaceBuilder {
  constructor() { this.data = []; }
  quad(a, b, c, d, n, color, emis, uva, uvb, uvc, uvd, type) {
    const v = (p, uv) => this.data.push(p[0], p[1], p[2], n[0], n[1], n[2], color[0], color[1], color[2], emis, uv[0], uv[1], type);
    v(a, uva); v(b, uvb); v(c, uvc);
    v(a, uva); v(c, uvc); v(d, uvd);
  }
  boxTopSides(cx, yTop, yBot, hw, hd, topColor, sideColor, topType, emis = 0) {
    const x0 = cx - hw, x1 = cx + hw, z0 = -hd, z1 = hd; // 局部坐标，调用方 translate? 这里直接传中心
    void x0; void x1; void z0; void z1;
  }
  build() {
    return { data: new Float32Array(this.data), count: this.data.length / 13 };
  }
}

/**
 * 构建棋盘表面：链路 / 旧链路 / 平台 / 节点 / 入口 / 出口 / 障碍基座 + 底板
 * 返回 surface 顶点数组与装饰信息（灯光位置等由 renderer 依据地图计算）。
 */
export function buildBoardSurface(map, palette, cols, rows) {
  const sb = new SurfaceBuilder();
  const hw = TILE / 2;
  const topY = { link: 0.0, old: -0.03, platform: 0.62, node: 0.12, entrance: 0.02, exit: 0.02, obstacle: 0.56 };
  const topType = { link: 0, old: 1, platform: 2, node: 3, entrance: 4, exit: 5, obstacle: 2 };
  const topColor = {
    link: C(palette.link),
    old: C(palette.old),
    platform: C(palette.platform),
    node: C(palette.node),
    entrance: C(palette.entrance),
    exit: C(palette.exit),
    obstacle: C(palette.obstacle),
  };
  const sideColor = C(palette.side);
  const cx0 = -((cols - 1) / 2) * TILE, cz0 = -((rows - 1) / 2) * TILE;
  const worldX = (col) => cx0 + col * TILE;
  const worldZ = (row) => cz0 + row * TILE;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const t = map.tiles[r * cols + c];
      const cx = worldX(c), cz = worldZ(r);
      const y = topY[t.type] ?? 0;
      const ty = topType[t.type] ?? 2;
      const col = topColor[t.type] || topColor.platform;
      const shrink = t.type === 'obstacle' ? 0.07 : 0.0;
      const h = hw - shrink;
      const yLow = -0.08;
      // 顶面
      sb.quad(
        [cx - h, y, cz + h], [cx + h, y, cz + h], [cx + h, y, cz - h], [cx - h, y, cz - h],
        [0, 1, 0], col, 0, [0, 0], [1, 0], [1, 1], [0, 1], ty
      );
      // 四个侧面（从 y 到 yLow）
      if (y > yLow + 0.01) {
        const sc = t.type === 'platform' ? shade(col, 0.52) : shade(sideColor, t.type === 'obstacle' ? 1.0 : 1.15);
        sb.quad([cx - h, y, cz + h], [cx + h, y, cz + h], [cx + h, yLow, cz + h], [cx - h, yLow, cz + h], [0, 0, 1], sc, 0, [0, 1], [1, 1], [1, 0], [0, 0], 7);
        sb.quad([cx + h, y, cz - h], [cx - h, y, cz - h], [cx - h, yLow, cz - h], [cx + h, yLow, cz - h], [0, 0, -1], sc, 0, [0, 1], [1, 1], [1, 0], [0, 0], 7);
        sb.quad([cx + h, y, cz + h], [cx + h, y, cz - h], [cx + h, yLow, cz - h], [cx + h, yLow, cz + h], [1, 0, 0], sc, 0, [0, 1], [1, 1], [1, 0], [0, 0], 7);
        sb.quad([cx - h, y, cz - h], [cx - h, y, cz + h], [cx - h, yLow, cz + h], [cx - h, yLow, cz - h], [-1, 0, 0], sc, 0, [0, 1], [1, 1], [1, 0], [0, 0], 7);
      }
    }
  }
  // 底板（顶层 y=-0.08，厚 0.42）
  const W = cols * TILE / 2, D = rows * TILE / 2;
  const baseCol = C(palette.base);
  const by0 = -0.5, by1 = -0.08;
  sb.quad([-W, by1, D], [W, by1, D], [W, by1, -D], [-W, by1, -D], [0, 1, 0], shade(baseCol, 0.75), 0, [0, 0], [3, 0], [3, 2.2], [0, 2.2], 7);
  sb.quad([-W, by1, D], [W, by1, D], [W, by0, D], [-W, by0, D], [0, 0, 1], baseCol, 0, [0, 1], [3, 1], [3, 0], [0, 0], 7);
  sb.quad([W, by1, -D], [-W, by1, -D], [-W, by0, -D], [W, by0, -D], [0, 0, -1], baseCol, 0, [0, 1], [3, 1], [3, 0], [0, 0], 7);
  sb.quad([W, by1, D], [W, by1, -D], [W, by0, -D], [W, by0, D], [1, 0, 0], baseCol, 0, [0, 1], [2.2, 1], [2.2, 0], [0, 0], 7);
  sb.quad([-W, by1, -D], [-W, by1, D], [-W, by0, D], [-W, by0, -D], [-1, 0, 0], baseCol, 0, [0, 1], [2.2, 1], [2.2, 0], [0, 0], 7);
  return sb.build();
}

/** 协议层网格平面 */
export function buildLayerPlane(w, d, y, color, emis = 0.6, uvx = 3, uvy = 1.8) {
  const sb = new SurfaceBuilder();
  sb.quad([-w / 2, y, d / 2], [w / 2, y, d / 2], [w / 2, y, -d / 2], [-w / 2, y, -d / 2], [0, 1, 0], color, emis,
    [0, 0], [uvx, 0], [uvx, uvy], [0, uvy], 6);
  return sb.build();
}