// 体素网格：稀疏式按需填充的密集 Uint8 网格 + 贪心网格化（带顶点 AO）
import { PAL } from './palette.js';

export class VoxelGrid {
  constructor(min, max) {
    this.min = min.slice();
    this.max = max.slice();
    this.sx = max[0] - min[0] + 1;
    this.sy = max[1] - min[1] + 1;
    this.sz = max[2] - min[2] + 1;
    this.minX = min[0]; this.minY = min[1]; this.minZ = min[2];
    this.data = new Uint8Array(this.sx * this.sy * this.sz);
  }
  inBounds(x, y, z) {
    return x >= this.minX && x <= this.max[0] && y >= this.minY && y <= this.max[1] && z >= this.minZ && z <= this.max[2];
  }
  idx(x, y, z) {
    return ((x - this.minX) * this.sy + (y - this.minY)) * this.sz + (z - this.minZ);
  }
  set(x, y, z, c) {
    x = Math.round(x); y = Math.round(y); z = Math.round(z);
    if (!this.inBounds(x, y, z)) return;
    this.data[this.idx(x, y, z)] = c;
  }
  add(x, y, z, c) {
    x = Math.round(x); y = Math.round(y); z = Math.round(z);
    if (!this.inBounds(x, y, z)) return;
    const i = this.idx(x, y, z);
    if (!this.data[i]) this.data[i] = c;
  }
  get(x, y, z) {
    if (!this.inBounds(x, y, z)) return 0;
    return this.data[this.idx(x, y, z)];
  }
  // 轴对齐长方体，坐标按体素编号闭区间
  box(x0, x1, y0, y1, z0, z1, c, mode = 'fill') {
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (y0 > y1) [y0, y1] = [y1, y0];
    if (z0 > z1) [z0, z1] = [z1, z0];
    x0 = Math.round(x0); x1 = Math.round(x1); y0 = Math.round(y0); y1 = Math.round(y1); z0 = Math.round(z0); z1 = Math.round(z1);
    const cx0 = Math.max(x0, this.min[0]), cx1 = Math.min(x1, this.max[0]);
    const cy0 = Math.max(y0, this.min[1]), cy1 = Math.min(y1, this.max[1]);
    const cz0 = Math.max(z0, this.min[2]), cz1 = Math.min(z1, this.max[2]);
    if (cx0 > cx1 || cy0 > cy1 || cz0 > cz1) return;
    const sz = this.sz;
    for (let x = cx0; x <= cx1; x++) {
      const bx = (x - this.minX) * this.sy;
      for (let y = cy0; y <= cy1; y++) {
        const idxS = (bx + (y - this.minY)) * sz + (cz0 - this.minZ);
        const idxE = (bx + (y - this.minY)) * sz + (cz1 - this.minZ) + 1;
        this.data.fill(c, idxS, idxE);
      }
    }
  }
  // 空壳盒（真正的六面单层空壳）
  hollowBox(x0, x1, y0, y1, z0, z1, c, t = 1) {
    this.box(x0, x1, y0, y1, z0, z1, c);
    if (x1 - x0 > 2 * t && y1 - y0 > 2 * t && z1 - z0 > 2 * t) {
      this.box(x0 + t, x1 - t, y0 + t, y1 - t, z0 + t, z1 - t, 0);
    }
  }
  clear(x0, x1, y0, y1, z0, z1) {
    this.box(x0, x1, y0, y1, z0, z1, 0);
  }
  // 仅对满足条件的格子写入（predicate(x,y,z)）
  boxIf(x0, x1, y0, y1, z0, z1, c, pred) {
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (y0 > y1) [y0, y1] = [y1, y0];
    if (z0 > z1) [z0, z1] = [z1, z0];
    x0 = Math.round(x0); x1 = Math.round(x1); y0 = Math.round(y0); y1 = Math.round(y1); z0 = Math.round(z0); z1 = Math.round(z1);
    for (let x = Math.max(x0, this.min[0]); x <= Math.min(x1, this.max[0]); x++) {
      for (let y = Math.max(y0, this.min[1]); y <= Math.min(y1, this.max[1]); y++) {
        for (let z = Math.max(z0, this.min[2]); z <= Math.min(z1, this.max[2]); z++) {
          if (pred(x, y, z)) this.data[this.idx(x, y, z)] = c;
        }
      }
    }
  }
  // 线段（带厚度），用于斜梁/线脚
  line(p0, p1, c, radius = 0.5) {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
    const len = Math.hypot(dx, dy, dz);
    const steps = Math.max(1, Math.ceil(len * 1.4));
    const r = Math.max(0, Math.floor(radius));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = Math.round(p0[0] + dx * t), y = Math.round(p0[1] + dy * t), z = Math.round(p0[2] + dz * t);
      if (r === 0) this.set(x, y, z, c);
      else this.box(x - r, x + r, y - r, y + r, z - r, z + r, c);
    }
  }
  // 环（绕 Y 轴的圆环体素），在给定 y 高度，半径 R，环向半宽 rw，垂直半高 rh
  ringY(cy, R, rw, rh, c, cx = 0, cz = 0, gapFn = null) {
    const rMax = R + rw + 2;
    const x0 = Math.floor(cx - rMax), x1 = Math.ceil(cx + rMax);
    const z0 = Math.floor(cz - rMax), z1 = Math.ceil(cz + rMax);
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const dx = x - cx, dz = z - cz;
        const r = Math.hypot(dx, dz);
        if (Math.abs(r - R) > rw) continue;
        const ang = Math.atan2(dz, dx);
        if (gapFn && gapFn(ang)) continue;
        for (let y = Math.floor(cy - rh); y <= Math.ceil(cy + rh); y++) this.set(x, y, z, c);
      }
    }
  }
  // 竖直圆柱壳/实心柱（沿 Y）
  cylinderY(cx, cz, y0, y1, R, c, thickness = 0) {
    const x0 = Math.floor(cx - R - 1), x1 = Math.ceil(cx + R + 1), z0 = Math.floor(cz - R - 1), z1 = Math.ceil(cz + R + 1);
    const inner = thickness > 0 ? R - thickness : -1;
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const r = Math.hypot(x - cx, z - cz);
        if (r <= R && (inner < 0 || r > inner)) {
          this.box(x, x, y0, y1, z, z, c);
        }
      }
    }
  }
  // 沿 X 的放样壳体：secFn(x) -> {yc, hh, hw, p?} 只填表面壳层 thickness
  loftX(x0, x1, secFn, thickness, colorFn) {
    for (let x = x0; x <= x1; x++) {
      const s = secFn(x);
      if (!s) continue;
      const { yc, hh, hw } = s;
      const p = s.p || 2.4;
      const zc = s.zc || 0;
      const yMin = Math.max(this.min[1], Math.floor(yc - hh));
      const yMax = Math.min(this.max[1], Math.ceil(yc + hh));
      for (let y = yMin; y <= yMax; y++) {
        const dy = Math.abs((y + 0.5 - yc) / hh);
        if (dy >= 1) continue;
        const zw = hw * Math.pow(1 - Math.pow(dy, p), 1 / p);
        const zL = Math.round(zc - zw), zR = Math.round(zc + zw);
        if (zR - zL < 1) continue;
        const inTop = (y - (yc - hh)) < thickness || ((yc + hh) - y) < thickness;
        for (let z = zL; z <= zR; z++) {
          const edge = Math.min(z - zL, zR - z);
          if (!inTop && edge >= thickness) continue;
          const c = colorFn ? colorFn(x, y, z, dy) : P_DEFAULT;
          if (c) this.set(x, y, z, c);
        }
      }
    }
  }
}

const P_DEFAULT = 1;

// 贪心网格化：只输出暴露面，带顶点 AO
export function meshVoxelData(grid) {
  const { data, sx, sy, sz, min } = grid;
  const dims = [sx, sy, sz];
  const out = {
    opaque: { pos: [], nor: [], col: [], mat: [], ao: [], idx: [], vcount: 0 },
    glass: { pos: [], nor: [], col: [], mat: [], ao: [], idx: [], vcount: 0 },
  };

  const getLocal = (x, y, z) => {
    if (x < 0 || x >= sx || y < 0 || y >= sy || z < 0 || z >= sz) return 0;
    return data[(x * sy + y) * sz + z];
  };

  const c3 = [0, 0, 0];
  const toLocalXYZ = (d, u, v, du, dv, dd) => {
    c3[d] = dd; c3[u] = du; c3[v] = dv;
    return c3;
  };

  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3;
    const v = (d + 2) % 3;
    const dimsU = dims[u], dimsV = dims[v], dimsD = dims[d];
    const mask = new Int32Array(dimsU * dimsV);
    // 外侧层采样：给定 d 轴坐标、u 坐标、v 坐标，转回局部 xyz
    const sampleAt = (dd, uu, vv) => {
      if (uu < 0 || uu >= dimsU || vv < 0 || vv >= dimsV) return 0;
      if (dd < 0 || dd >= dimsD) return 0;
      c3[d] = dd; c3[u] = uu; c3[v] = vv;
      return data[(c3[0] * sy + c3[1]) * sz + c3[2]];
    };
    for (let sd = -1; sd < dimsD; sd++) {
      // 构造掩码
      let any = false;
      for (let iu = 0; iu < dimsU; iu++) {
        for (let iv = 0; iv < dimsV; iv++) {
          let a, b;
          if (sd < 0) a = 0;
          else { c3[d] = sd; c3[u] = iu; c3[v] = iv; a = getLocal(c3[0], c3[1], c3[2]); }
          if (sd + 1 >= dimsD) b = 0;
          else { c3[d] = sd + 1; c3[u] = iu; c3[v] = iv; b = getLocal(c3[0], c3[1], c3[2]); }
          let m = 0;
          if (a && !b) m = a;
          else if (!a && b) m = -b;
          mask[iu * dimsV + iv] = m;
          if (m) any = true;
        }
      }
      if (!any) continue;

      // 贪心合并
      for (let j = 0; j < dimsV; j++) {
        for (let i = 0; i < dimsU; i++) {
          const m0 = mask[i * dimsV + j];
          if (!m0) continue;
          let w = 1;
          while (i + w < dimsU && mask[(i + w) * dimsV + j] === m0) w++;
          let h = 1;
          outer: while (j + h < dimsV) {
            for (let k = 0; k < w; k++) {
              if (mask[(i + k) * dimsV + (j + h)] !== m0) break outer;
            }
            h++;
          }
          // 清除掩码
          for (let vv = 0; vv < h; vv++) for (let uu = 0; uu < w; uu++) mask[(i + uu) * dimsV + (j + vv)] = 0;

          const palIdx = Math.abs(m0);
          const pal = PAL[palIdx];
          if (!pal) continue;
          const sign = m0 > 0 ? 1 : -1;
          const target = pal.mat === 3 ? out.glass : out.opaque;
          const plane = sd + 1; // 局部体素边界
          const dCoord = min[d] + plane;
          const u0 = min[u] + i, u1 = min[u] + i + w;
          const v0 = min[v] + j, v1 = min[v] + j + h;
          // 四个角在 (u,v) 上的顺序
          const corners = [
            [u0, v0, i, j],
            [u1, v0, i + w, j],
            [u1, v1, i + w, j + h],
            [u0, v1, i, j + h],
          ];
          const baseVert = target.vcount;
          const cc = [
            [pal.colByte[0], pal.colByte[1], pal.colByte[2], pal.colByte[3]],
          ];
          for (let ci = 0; ci < 4; ci++) {
            const [cu, cv, iu, iv] = corners[ci];
            const p = [0, 0, 0];
            p[d] = dCoord; p[u] = cu; p[v] = cv;
            // 法线
            const n = [0, 0, 0];
            n[d] = sign * 127;
            // AO：外侧层（不在实体格内）
            const outD = sign > 0 ? plane : plane - 1; // 外侧体素坐标（局部）
            const duStep = (iu === i) ? -1 : 1;
            const dvStep = (iv === j) ? -1 : 1;
            const uIn = duStep < 0 ? i : i + w - 1;
            const vIn = dvStep < 0 ? j : j + h - 1;
            const uEdge = duStep < 0 ? iu - 1 : iu;
            const vEdge = dvStep < 0 ? iv - 1 : iv;
            const s1 = sampleAt(outD, uEdge, vIn);
            const s2 = sampleAt(outD, uIn, vEdge);
            const co = sampleAt(outD, uEdge, vEdge);
            const occ = (s1 ? 1 : 0) + (s2 ? 1 : 0) + (co ? 1 : 0);
            let aoV;
            if (s1 && s2) aoV = 0; else aoV = 3 - occ;
            const aoByte = Math.round((0.42 + 0.58 * (aoV / 3)) * 255);
            target.pos.push(p[0], p[1], p[2]);
            target.nor.push(n[0], n[1], n[2]);
            target.col.push(pal.colByte[0], pal.colByte[1], pal.colByte[2], pal.colByte[3]);
            target.mat.push(pal.mat);
            target.ao.push(aoByte);
          }
          target.vcount += 4;
          target.idx.push(baseVert, baseVert + 1, baseVert + 2, baseVert, baseVert + 2, baseVert + 3);
        }
      }
    }
  }
  return out;
}

export function voxelBounds(grid) {
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  const { data, sx, sy, sz, min } = grid;
  let count = 0;
  for (let x = 0; x < sx; x++) {
    for (let y = 0; y < sy; y++) {
      const base = (x * sy + y) * sz;
      for (let z = 0; z < sz; z++) {
        if (data[base + z]) {
          count++;
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
          if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
        }
      }
    }
  }
  if (!count) return null;
  return { min: [min[0] + minX, min[1] + minY, min[2] + minZ], max: [min[0] + maxX, min[1] + maxY, min[2] + maxZ], count };
}