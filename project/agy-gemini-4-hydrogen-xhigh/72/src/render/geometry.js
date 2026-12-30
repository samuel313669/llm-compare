// 程序化 3D 网格构建器与全单位/建筑/地形高细节模型库
// 顶点格式：11 floats [px, py, pz, nx, ny, nz, r, g, b, emissive, metallic]

export class MeshBuilder {
  constructor() {
    this.data = [];
  }

  pushVertex(px, py, pz, nx, ny, nz, col, emissive = 0, metallic = 0.25) {
    this.data.push(px, py, pz, nx, ny, nz, col[0], col[1], col[2], emissive, metallic);
  }

  addTri(a, b, c, col, emissive = 0, metallic = 0.25) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    this.pushVertex(a[0], a[1], a[2], nx, ny, nz, col, emissive, metallic);
    this.pushVertex(b[0], b[1], b[2], nx, ny, nz, col, emissive, metallic);
    this.pushVertex(c[0], c[1], c[2], nx, ny, nz, col, emissive, metallic);
  }

  addQuad(a, b, c, d, col, emissive = 0, metallic = 0.25) {
    this.addTri(a, b, c, col, emissive, metallic);
    this.addTri(a, c, d, col, emissive, metallic);
  }

  addBox(cx, cy, cz, sx, sy, sz, col, emissive = 0, metallic = 0.3, rotY = 0) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
    const p = (x, y, z) => [
      cx + x * cosY + z * sinY,
      cy + y,
      cz - x * sinY + z * cosY,
    ];
    const v000 = p(-hx, -hy, -hz), v100 = p(hx, -hy, -hz), v110 = p(hx, hy, -hz), v010 = p(-hx, hy, -hz);
    const v001 = p(-hx, -hy, hz), v101 = p(hx, -hy, hz), v111 = p(hx, hy, hz), v011 = p(-hx, hy, hz);

    this.addQuad(v001, v101, v111, v011, col, emissive, metallic); // +Z
    this.addQuad(v100, v000, v010, v110, col, emissive, metallic); // -Z
    this.addQuad(v101, v100, v110, v111, col, emissive, metallic); // +X
    this.addQuad(v000, v001, v011, v010, col, emissive, metallic); // -X
    this.addQuad(v011, v111, v110, v010, col, emissive, metallic); // +Y
    this.addQuad(v000, v100, v101, v001, col, emissive, metallic); // -Y
  }

  addBevelBox(cx, cy, cz, sxBot, sxTop, sy, szBot, szTop, col, emissive = 0, metallic = 0.35, rotY = 0) {
    const hy = sy * 0.5;
    const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
    const p = (x, y, z) => [cx + x * cosY + z * sinY, cy + y, cz - x * sinY + z * cosY];
    const bx = sxBot * 0.5, bz = szBot * 0.5, tx = sxTop * 0.5, tz = szTop * 0.5;
    const b0 = p(-bx, -hy, -bz), b1 = p(bx, -hy, -bz), b2 = p(bx, -hy, bz), b3 = p(-bx, -hy, bz);
    const t0 = p(-tx, hy, -tz), t1 = p(tx, hy, -tz), t2 = p(tx, hy, tz), t3 = p(-tx, hy, tz);
    this.addQuad(b3, b2, t2, t3, col, emissive, metallic);
    this.addQuad(b1, b0, t0, t1, col, emissive, metallic);
    this.addQuad(b2, b1, t1, t2, col, emissive, metallic);
    this.addQuad(b0, b3, t3, t0, col, emissive, metallic);
    this.addQuad(t3, t2, t1, t0, col, emissive, metallic);
    this.addQuad(b0, b1, b2, b3, col, emissive, metallic);
  }

  addPrism(cx, cy, cz, rBot, rTop, height, segs, col, emissive = 0, metallic = 0.35, rotY = 0, capTop = true) {
    const hy = height * 0.5;
    for (let i = 0; i < segs; i++) {
      const a0 = rotY + (i / segs) * Math.PI * 2;
      const a1 = rotY + ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const b0 = [cx + c0 * rBot, cy - hy, cz + s0 * rBot];
      const b1 = [cx + c1 * rBot, cy - hy, cz + s1 * rBot];
      const t0 = [cx + c0 * rTop, cy + hy, cz + s0 * rTop];
      const t1 = [cx + c1 * rTop, cy + hy, cz + s1 * rTop];
      if (rTop > 0.001) {
        this.addQuad(b1, b0, t0, t1, col, emissive, metallic);
        if (capTop) this.addTri([cx, cy + hy, cz], t1, t0, col, emissive, metallic);
      } else {
        this.addTri(b1, b0, [cx, cy + hy, cz], col, emissive, metallic);
      }
      if (rBot > 0.001) {
        this.addTri([cx, cy - hy, cz], b0, b1, col, emissive, metallic);
      }
    }
  }

  addTorusRing(cx, cy, cz, majorR, minorR, segs = 20, tubeSegs = 6, col, emissive = 0.8, metallic = 0.5, tiltX = 0, tiltZ = 0) {
    const cxT = Math.cos(tiltX), sxT = Math.sin(tiltX);
    const czT = Math.cos(tiltZ), szT = Math.sin(tiltZ);
    const xform = (x, y, z) => {
      // Rx then Rz
      const y1 = y * cxT - z * sxT;
      const z1 = y * sxT + z * cxT;
      const x2 = x * czT - y1 * szT;
      const y2 = x * szT + y1 * czT;
      return [cx + x2, cy + y2, cz + z1];
    };
    for (let i = 0; i < segs; i++) {
      const u0 = (i / segs) * Math.PI * 2;
      const u1 = ((i + 1) / segs) * Math.PI * 2;
      for (let j = 0; j < tubeSegs; j++) {
        const v0 = (j / tubeSegs) * Math.PI * 2;
        const v1 = ((j + 1) / tubeSegs) * Math.PI * 2;
        const pt = (u, v) => {
          const rr = majorR + minorR * Math.cos(v);
          return xform(rr * Math.cos(u), minorR * Math.sin(v), rr * Math.sin(u));
        };
        this.addQuad(pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1), col, emissive, metallic);
      }
    }
  }

  addOctaSphere(cx, cy, cz, rx, ry, rz, col, emissive = 0.3, metallic = 0.4, rings = 5, segs = 10) {
    for (let r = 0; r < rings; r++) {
      const phi0 = (r / rings) * Math.PI - Math.PI * 0.5;
      const phi1 = ((r + 1) / rings) * Math.PI - Math.PI * 0.5;
      const y0 = Math.sin(phi0) * ry, rad0 = Math.cos(phi0);
      const y1 = Math.sin(phi1) * ry, rad1 = Math.cos(phi1);
      for (let s = 0; s < segs; s++) {
        const th0 = (s / segs) * Math.PI * 2;
        const th1 = ((s + 1) / segs) * Math.PI * 2;
        const p00 = [cx + Math.cos(th0) * rad0 * rx, cy + y0, cz + Math.sin(th0) * rad0 * rz];
        const p10 = [cx + Math.cos(th1) * rad0 * rx, cy + y0, cz + Math.sin(th1) * rad0 * rz];
        const p11 = [cx + Math.cos(th1) * rad1 * rx, cy + y1, cz + Math.sin(th1) * rad1 * rz];
        const p01 = [cx + Math.cos(th0) * rad1 * rx, cy + y1, cz + Math.sin(th0) * rad1 * rz];
        if (r === 0) this.addTri(p00, p01, p11, col, emissive, metallic);
        else if (r === rings - 1) this.addTri(p00, p11, p10, col, emissive, metallic);
        else this.addQuad(p00, p10, p11, p01, col, emissive, metallic);
      }
    }
  }

  build() {
    return new Float32Array(this.data);
  }
}

export function buildAllGeometries() {
  const m = {};

  // --- 地形与基础设施构件 ---
  {
    const b = new MeshBuilder();
    // 常规链路：沉降槽道 + 两翼导轨 + 微弱发光中线
    b.addBox(0, -0.08, 0, 0.94, 0.16, 0.94, [0.10, 0.18, 0.28], 0, 0.4);
    b.addBox(-0.41, 0.02, 0, 0.08, 0.05, 0.94, [0.17, 0.34, 0.50], 0.15, 0.5);
    b.addBox(0.41, 0.02, 0, 0.08, 0.05, 0.94, [0.17, 0.34, 0.50], 0.15, 0.5);
    b.addBox(0, 0.005, 0, 0.12, 0.02, 0.72, [0.16, 0.72, 0.92], 0.55, 0.2);
    m.tileLink = b.build();
  }
  {
    const b = new MeshBuilder();
    // 旧链路 / 老工控总线：铜锈琥珀轨枕 + 警示横条
    b.addBox(0, -0.08, 0, 0.94, 0.16, 0.94, [0.22, 0.16, 0.10], 0, 0.3);
    for (const oz of [-0.30, 0, 0.30]) {
      b.addBox(0, 0.015, oz, 0.80, 0.035, 0.12, [0.76, 0.46, 0.14], 0.38, 0.4);
    }
    b.addBox(-0.34, 0.02, 0, 0.07, 0.04, 0.92, [0.48, 0.32, 0.18], 0.08, 0.6);
    b.addBox(0.34, 0.02, 0, 0.07, 0.04, 0.92, [0.48, 0.32, 0.18], 0.08, 0.6);
    m.tileLegacy = b.build();
  }
  {
    const b = new MeshBuilder();
    // 设备平台：明显抬升 (+0.34) 的八角削角硬件底座 + 发光部署插槽环
    b.addBevelBox(0, 0.08, 0, 0.96, 0.84, 0.32, 0.96, 0.84, [0.17, 0.24, 0.35], 0, 0.55);
    b.addPrism(0, 0.26, 0, 0.38, 0.35, 0.06, 8, [0.26, 0.36, 0.50], 0.05, 0.7);
    b.addTorusRing(0, 0.295, 0, 0.28, 0.022, 16, 5, [0.22, 0.78, 0.98], 0.85, 0.3);
    m.tilePlatform = b.build();
  }
  {
    const b = new MeshBuilder();
    // 交换节点底座：精密八角路由底座
    b.addBox(0, -0.06, 0, 0.96, 0.18, 0.96, [0.12, 0.22, 0.30], 0.05, 0.5);
    b.addPrism(0, 0.05, 0, 0.44, 0.40, 0.09, 8, [0.18, 0.32, 0.44], 0.15, 0.65);
    b.addTorusRing(0, 0.10, 0, 0.34, 0.025, 16, 5, [0.18, 0.92, 0.68], 1.1, 0.4);
    m.tileNodeBase = b.build();
  }
  {
    const b = new MeshBuilder();
    // 交换节点旋转状态环（直通青绿 / 冷却橙 / 隔离红）
    b.addTorusRing(0, 0.16, 0, 0.24, 0.028, 12, 5, [1, 1, 1], 1.2, 0.4);
    for (let i = 0; i < 4; i++) {
      b.addBox(0, 0.16, 0.24, 0.08, 0.07, 0.08, [1, 1, 1], 1.4, 0.5, (i * Math.PI) / 2);
    }
    m.nodeRing = b.build();
  }
  {
    const b = new MeshBuilder();
    // 障碍物：服务器机柜阵列（分段内网 / 边缘设施）
    b.addBox(0, -0.08, 0, 0.96, 0.14, 0.96, [0.07, 0.10, 0.17], 0, 0.3);
    b.addBox(-0.22, 0.45, -0.15, 0.34, 0.95, 0.46, [0.09, 0.14, 0.23], 0.04, 0.6);
    b.addBox(0.22, 0.36, 0.14, 0.34, 0.78, 0.46, [0.11, 0.16, 0.26], 0.04, 0.6);
    // 机柜指示灯条
    b.addBox(-0.22, 0.62, 0.09, 0.22, 0.04, 0.02, [0.16, 0.78, 0.98], 1.3, 0.2);
    b.addBox(-0.22, 0.44, 0.09, 0.22, 0.04, 0.02, [0.35, 0.92, 0.65], 1.1, 0.2);
    b.addBox(0.22, 0.52, 0.38, 0.22, 0.04, 0.02, [0.55, 0.45, 0.98], 1.2, 0.2);
    m.obstacleRack = b.build();
  }
  {
    const b = new MeshBuilder();
    // 入口/出口基座拱门
    b.addPrism(0, 0.04, 0, 0.48, 0.44, 0.14, 8, [0.15, 0.22, 0.32], 0.1, 0.6);
    b.addBox(-0.34, 0.55, 0, 0.13, 0.92, 0.22, [0.22, 0.32, 0.46], 0.15, 0.7);
    b.addBox(0.34, 0.55, 0, 0.13, 0.92, 0.22, [0.22, 0.32, 0.46], 0.15, 0.7);
    b.addBox(0, 1.02, 0, 0.84, 0.14, 0.24, [0.28, 0.42, 0.58], 0.3, 0.7);
    b.addTorusRing(0, 0.58, 0, 0.26, 0.032, 16, 6, [1, 1, 1], 1.6, 0.3, Math.PI * 0.5, 0);
    m.portalArch = b.build();
  }
  {
    const b = new MeshBuilder();
    // 核心/数据中心出口：双层反应塔 + 悬空核心棱晶
    b.addPrism(0, 0.12, 0, 0.48, 0.42, 0.24, 8, [0.16, 0.26, 0.38], 0.1, 0.6);
    b.addPrism(0, 0.52, 0, 0.34, 0.24, 0.58, 6, [0.20, 0.38, 0.56], 0.25, 0.75);
    b.addOctaSphere(0, 1.05, 0, 0.24, 0.32, 0.24, [1, 1, 1], 1.8, 0.4, 4, 6);
    b.addTorusRing(0, 1.05, 0, 0.38, 0.025, 18, 5, [1, 1, 1], 1.5, 0.3, 0.35, 0.2);
    m.exitCore = b.build();
  }
  {
    const b = new MeshBuilder();
    // 远景数据集群高塔
    b.addBox(0, 0, 0, 1.4, 6.5, 1.4, [0.06, 0.11, 0.20], 0.08, 0.6);
    for (let y = -2.2; y <= 2.6; y += 0.9) {
      b.addBox(0, y, 0, 1.46, 0.10, 1.46, [0.18, 0.78, 0.96], 0.95, 0.2);
    }
    m.distantSpire = b.build();
  }

  // --- 6 种防御塔（含 Lv2 与分支可见结构组件） ---
  // 1. 防火墙 (Firewall)
  {
    const b = new MeshBuilder();
    b.addBevelBox(0, 0.12, 0, 0.76, 0.64, 0.22, 0.76, 0.64, [0.15, 0.24, 0.36], 0.05, 0.6);
    b.addPrism(0, 0.34, 0, 0.26, 0.22, 0.28, 6, [0.22, 0.38, 0.56], 0.25, 0.7);
    b.addBox(0, 0.50, 0, 0.18, 0.10, 0.18, [0.22, 0.82, 0.98], 1.4, 0.3);
    m.tower_firewall_base = b.build();
  }
  {
    const b = new MeshBuilder();
    // 防火墙动态盾翼（左/右两翼可开合/冲击）
    b.addBevelBox(0, 0.38, 0, 0.16, 0.12, 0.52, 0.56, 0.44, [0.18, 0.52, 0.82], 0.25, 0.7);
    b.addBox(0, 0.40, 0, 0.18, 0.34, 0.09, [0.22, 0.88, 1.0], 1.6, 0.3);
    m.tower_firewall_wing = b.build();
  }
  {
    const b = new MeshBuilder();
    // 防火墙 Lv2 强化炮冠
    b.addBevelBox(0, 0.62, 0, 0.44, 0.34, 0.18, 0.44, 0.34, [0.25, 0.46, 0.68], 0.2, 0.8);
    b.addBox(-0.14, 0.74, 0.10, 0.07, 0.07, 0.34, [0.35, 0.92, 1.0], 1.5, 0.6);
    b.addBox(0.14, 0.74, 0.10, 0.07, 0.07, 0.34, [0.35, 0.92, 1.0], 1.5, 0.6);
    m.tower_firewall_lv2 = b.build();
  }

  // 2. 蜜罐 (Honeypot)
  {
    const b = new MeshBuilder();
    b.addPrism(0, 0.10, 0, 0.38, 0.30, 0.20, 6, [0.22, 0.16, 0.34], 0.1, 0.6);
    b.addPrism(0, 0.38, 0, 0.14, 0.08, 0.42, 6, [0.58, 0.32, 0.88], 0.5, 0.5);
    b.addOctaSphere(0, 0.68, 0, 0.15, 0.18, 0.15, [0.85, 0.55, 1.0], 1.7, 0.3, 4, 8);
    m.tower_honeypot_base = b.build();
  }
  {
    const b = new MeshBuilder();
    b.addTorusRing(0, 0, 0, 0.30, 0.024, 16, 5, [0.82, 0.45, 1.0], 1.4, 0.3);
    m.tower_honeypot_ring = b.build();
  }
  {
    const b = new MeshBuilder();
    // 分支 A：深度伪装网双全息天线
    for (const sx of [-0.28, 0.28]) {
      b.addBox(sx, 0.52, 0, 0.06, 0.52, 0.06, [0.65, 0.42, 0.96], 0.4, 0.7);
      b.addOctaSphere(sx, 0.84, 0, 0.09, 0.12, 0.09, [0.86, 0.62, 1.0], 1.8, 0.3, 3, 6);
    }
    m.tower_honeypot_A = b.build();
  }
  {
    const b = new MeshBuilder();
    // 分支 B：高压诱捕井四角铜金电弧柱
    for (const [cx, cz] of [[-0.28, -0.28], [0.28, -0.28], [0.28, 0.28], [-0.28, 0.28]]) {
      b.addPrism(cx, 0.44, cz, 0.06, 0.04, 0.64, 6, [0.88, 0.62, 0.20], 0.4, 0.8);
      b.addOctaSphere(cx, 0.80, cz, 0.065, 0.065, 0.065, [1.0, 0.82, 0.30], 2.0, 0.2, 3, 6);
    }
    m.tower_honeypot_B = b.build();
  }

  // 3. 网闸 (Gatekeeper)
  {
    const b = new MeshBuilder();
    b.addBevelBox(0, 0.12, 0, 0.82, 0.72, 0.24, 0.82, 0.72, [0.20, 0.22, 0.26], 0.05, 0.7);
    b.addBox(-0.32, 0.48, 0, 0.14, 0.60, 0.66, [0.36, 0.32, 0.26], 0.1, 0.75);
    b.addBox(0.32, 0.48, 0, 0.14, 0.60, 0.66, [0.36, 0.32, 0.26], 0.1, 0.75);
    b.addBox(0, 0.78, 0, 0.76, 0.12, 0.22, [0.96, 0.64, 0.16], 1.2, 0.4);
    m.tower_gatekeeper_base = b.build();
  }
  {
    const b = new MeshBuilder();
    // 钳合闸门块（随隔离状态合拢）
    b.addBox(0, 0.46, 0, 0.24, 0.48, 0.56, [0.88, 0.52, 0.14], 0.4, 0.7);
    b.addBox(0, 0.46, 0, 0.26, 0.14, 0.58, [1.0, 0.35, 0.22], 1.5, 0.3);
    m.tower_gatekeeper_jaw = b.build();
  }
  {
    const b = new MeshBuilder();
    // 网闸 Lv2 重装反应翼板
    b.addBox(-0.42, 0.48, 0, 0.09, 0.66, 0.76, [0.96, 0.70, 0.24], 0.45, 0.85);
    b.addBox(0.42, 0.48, 0, 0.09, 0.66, 0.76, [0.96, 0.70, 0.24], 0.45, 0.85);
    b.addBox(0, 0.90, 0, 0.56, 0.14, 0.32, [0.98, 0.78, 0.32], 0.9, 0.7);
    m.tower_gatekeeper_lv2 = b.build();
  }

  // 4. 拦截器 (Interceptor — 基座+旋转炮塔+朝向指示)
  {
    const b = new MeshBuilder();
    // 平台上方局部 Y 从 0 起算（渲染时加 platformHeight 0.26）
    b.addPrism(0, 0.10, 0, 0.36, 0.30, 0.20, 8, [0.16, 0.25, 0.38], 0.08, 0.65);
    b.addTorusRing(0, 0.21, 0, 0.24, 0.02, 16, 5, [0.18, 0.84, 0.98], 0.9, 0.4);
    m.tower_interceptor_base = b.build();
  }
  {
    const b = new MeshBuilder();
    // 旋转炮塔头
    b.addBevelBox(0, 0.38, -0.04, 0.34, 0.26, 0.24, 0.42, 0.32, [0.22, 0.40, 0.58], 0.2, 0.75);
    b.addBox(0, 0.42, 0.24, 0.10, 0.10, 0.42, [0.28, 0.86, 1.0], 1.35, 0.6);
    m.tower_interceptor_head1 = b.build();
  }
  {
    const b = new MeshBuilder();
    // 分支 A：穿透阵列长轨电磁炮
    b.addBevelBox(0, 0.40, -0.06, 0.38, 0.28, 0.26, 0.46, 0.36, [0.20, 0.52, 0.78], 0.35, 0.85);
    b.addBox(-0.08, 0.43, 0.32, 0.06, 0.07, 0.68, [0.45, 0.95, 1.0], 1.7, 0.7);
    b.addBox(0.08, 0.43, 0.32, 0.06, 0.07, 0.68, [0.45, 0.95, 1.0], 1.7, 0.7);
    m.tower_interceptor_A = b.build();
  }
  {
    const b = new MeshBuilder();
    // 分支 B：压制信标三联回旋皿
    b.addBevelBox(0, 0.40, -0.04, 0.38, 0.30, 0.24, 0.44, 0.34, [0.24, 0.44, 0.68], 0.3, 0.8);
    b.addPrism(0, 0.44, 0.22, 0.22, 0.10, 0.14, 8, [0.98, 0.76, 0.24], 1.4, 0.5, 0, true);
    b.addBox(-0.14, 0.42, 0.24, 0.06, 0.06, 0.34, [0.35, 0.85, 1.0], 1.4, 0.6);
    b.addBox(0.14, 0.42, 0.24, 0.06, 0.06, 0.34, [0.35, 0.85, 1.0], 1.4, 0.6);
    m.tower_interceptor_B = b.build();
  }

  // 5. 沙箱 (Sandbox)
  {
    const b = new MeshBuilder();
    b.addPrism(0, 0.12, 0, 0.38, 0.32, 0.24, 6, [0.24, 0.19, 0.18], 0.1, 0.65);
    b.addBevelBox(0, 0.34, 0, 0.44, 0.30, 0.22, 0.44, 0.30, [0.45, 0.28, 0.18], 0.25, 0.6);
    b.addOctaSphere(0, 0.58, 0, 0.18, 0.18, 0.18, [0.98, 0.56, 0.18], 1.6, 0.4, 4, 8);
    m.tower_sandbox_base = b.build();
  }
  {
    const b = new MeshBuilder();
    b.addTorusRing(0, 0, 0, 0.34, 0.025, 18, 5, [0.98, 0.62, 0.22], 1.5, 0.3);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      b.addBox(Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34, 0.07, 0.10, 0.07, [1.0, 0.82, 0.35], 1.7, 0.4, -a);
    }
    m.tower_sandbox_radar = b.build();
  }
  {
    const b = new MeshBuilder();
    // 沙箱 Lv2 上方悬空八面体扫描棱镜
    b.addOctaSphere(0, 0.94, 0, 0.15, 0.24, 0.15, [1.0, 0.72, 0.24], 1.9, 0.5, 3, 4);
    m.tower_sandbox_lv2 = b.build();
  }

  // 6. 修复进程 (Repair Daemon)
  {
    const b = new MeshBuilder();
    b.addPrism(0, 0.11, 0, 0.36, 0.28, 0.22, 6, [0.14, 0.26, 0.24], 0.12, 0.6);
    b.addPrism(0, 0.34, 0, 0.14, 0.10, 0.28, 6, [0.20, 0.58, 0.46], 0.45, 0.5);
    b.addOctaSphere(0, 0.64, 0, 0.15, 0.20, 0.15, [0.24, 0.96, 0.66], 1.8, 0.3, 4, 6);
    m.tower_repair_base = b.build();
  }
  {
    const b = new MeshBuilder();
    b.addTorusRing(0, 0, 0, 0.28, 0.022, 18, 5, [0.22, 0.95, 0.68], 1.5, 0.3);
    m.tower_repair_ring = b.build();
  }
  {
    const b = new MeshBuilder();
    // Lv2 双活三向治疗投射翼
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      b.addBox(Math.cos(a) * 0.26, 0.54, Math.sin(a) * 0.26, 0.08, 0.28, 0.08, [0.28, 0.96, 0.72], 1.3, 0.5, -a);
    }
    m.tower_repair_lv2 = b.build();
  }

  // --- 6 种敌人 + 3 种 Boss（分体部位模型以支持连续动作） ---
  // 1. 蠕虫 (Worm): 头部 + 蛇身节段
  {
    const b = new MeshBuilder();
    b.addBevelBox(0, 0.16, 0.04, 0.28, 0.20, 0.24, 0.34, 0.24, [0.88, 0.18, 0.24], 0.45, 0.3);
    b.addBox(-0.10, 0.18, 0.20, 0.06, 0.06, 0.14, [1.0, 0.65, 0.25], 1.6, 0.4);
    b.addBox(0.10, 0.18, 0.20, 0.06, 0.06, 0.14, [1.0, 0.65, 0.25], 1.6, 0.4);
    m.enemy_worm_head = b.build();
  }
  {
    const b = new MeshBuilder();
    b.addOctaSphere(0, 0.14, 0, 0.13, 0.13, 0.15, [0.76, 0.14, 0.22], 0.35, 0.35, 4, 6);
    m.enemy_worm_seg = b.build();
  }

  // 2. 洪泛团 (Flood Cluster): 厚重中核 + 环绕暴烈数据包方块
  {
    const b = new MeshBuilder();
    b.addBevelBox(0, 0.30, 0, 0.52, 0.38, 0.44, 0.52, 0.38, [0.85, 0.32, 0.10], 0.4, 0.5);
    b.addOctaSphere(0, 0.54, 0, 0.22, 0.20, 0.22, [1.0, 0.62, 0.16], 1.6, 0.3, 4, 6);
    m.enemy_flood_core = b.build();
  }
  {
    const b = new MeshBuilder();
    b.addBox(0, 0, 0, 0.18, 0.18, 0.18, [0.98, 0.48, 0.14], 1.1, 0.4);
    m.enemy_flood_cube = b.build();
  }

  // 3. 木马 (Trojan): 伪装绿色正常包 vs 显形尖刺木马
  {
    const b = new MeshBuilder();
    // 伪装态：圆润洁净的青绿正常数据封装盒
    b.addBevelBox(0, 0.24, 0, 0.38, 0.34, 0.36, 0.38, 0.34, [0.16, 0.72, 0.52], 0.55, 0.35);
    b.addBox(0, 0.25, 0, 0.40, 0.08, 0.14, [0.35, 0.96, 0.80], 1.3, 0.2);
    m.enemy_trojan_cloaked = b.build();
  }
  {
    const b = new MeshBuilder();
    // 显形后：张开尖刺的赤金木马棱体
    b.addPrism(0, 0.28, 0, 0.26, 0.02, 0.48, 4, [0.94, 0.22, 0.24], 0.7, 0.6, Math.PI * 0.25, false);
    b.addBox(0, 0.24, 0, 0.44, 0.10, 0.10, [1.0, 0.76, 0.18], 1.5, 0.5, 0.4);
    b.addBox(0, 0.24, 0, 0.10, 0.10, 0.44, [1.0, 0.76, 0.18], 1.5, 0.5, -0.4);
    m.enemy_trojan_revealed = b.build();
  }

  // 4. 勒索者 (Ransomware): 暗紫加密晶柱 + 旋转锁环
  {
    const b = new MeshBuilder();
    b.addBevelBox(0, 0.34, 0, 0.30, 0.22, 0.46, 0.30, 0.22, [0.46, 0.14, 0.62], 0.5, 0.6);
    b.addOctaSphere(0, 0.62, 0, 0.15, 0.16, 0.15, [0.92, 0.34, 0.98], 1.7, 0.3, 4, 6);
    m.enemy_ransom_body = b.build();
  }
  {
    const b = new MeshBuilder();
    b.addTorusRing(0, 0, 0, 0.28, 0.028, 14, 5, [0.96, 0.38, 0.92], 1.5, 0.4);
    m.enemy_ransom_ring = b.build();
  }

  // 5. 伪热点 (Rogue Hotspot - 飞行): 机身 + 双旋翼
  {
    const b = new MeshBuilder();
    b.addBevelBox(0, 0, 0, 0.32, 0.18, 0.16, 0.44, 0.24, [0.16, 0.56, 0.88], 0.5, 0.65);
    b.addBox(-0.24, 0.05, 0, 0.24, 0.04, 0.06, [0.22, 0.88, 1.0], 1.2, 0.5);
    b.addBox(0.24, 0.05, 0, 0.24, 0.04, 0.06, [0.22, 0.88, 1.0], 1.2, 0.5);
    b.addOctaSphere(0, -0.06, 0, 0.10, 0.08, 0.10, [0.35, 0.96, 1.0], 1.9, 0.3, 3, 6);
    m.enemy_hotspot_body = b.build();
  }
  {
    const b = new MeshBuilder();
    b.addBox(0, 0, 0, 0.36, 0.02, 0.05, [0.65, 0.95, 1.0], 1.4, 0.3);
    b.addBox(0, 0, 0, 0.05, 0.02, 0.36, [0.65, 0.95, 1.0], 1.4, 0.3);
    m.enemy_hotspot_rotor = b.build();
  }

  // 6. 加壳器 (Packer): 金青六角载具 + 护盾翼
  {
    const b = new MeshBuilder();
    b.addPrism(0, 0.22, 0, 0.34, 0.28, 0.34, 6, [0.45, 0.42, 0.16], 0.35, 0.7);
    b.addOctaSphere(0, 0.48, 0, 0.16, 0.16, 0.16, [1.0, 0.86, 0.26], 1.8, 0.3, 4, 6);
    m.enemy_packer_body = b.build();
  }
  {
    const b = new MeshBuilder();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      b.addBox(Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28, 0.06, 0.26, 0.14, [0.98, 0.82, 0.24], 1.3, 0.5, -a);
    }
    m.enemy_packer_fins = b.build();
  }

  // --- 3 位 Boss ---
  // Boss 1: 万傀 (Myriad Puppet)
  {
    const b = new MeshBuilder();
    b.addPrism(0, 0.32, 0, 0.52, 0.42, 0.54, 8, [0.44, 0.12, 0.18], 0.35, 0.7);
    b.addBevelBox(0, 0.72, 0, 0.62, 0.42, 0.42, 0.54, 0.36, [0.76, 0.16, 0.26], 0.6, 0.75);
    b.addOctaSphere(0, 1.08, 0, 0.26, 0.28, 0.26, [1.0, 0.36, 0.42], 2.0, 0.3, 4, 8);
    m.boss_puppet_core = b.build();
  }
  {
    const b = new MeshBuilder();
    b.addBevelBox(0, 0, 0, 0.20, 0.14, 0.28, 0.20, 0.14, [0.96, 0.28, 0.36], 1.4, 0.5);
    m.boss_puppet_pod = b.build();
  }

  // Boss 2: 蜃楼 (Mirage)
  {
    const b = new MeshBuilder();
    b.addPrism(0, 0.58, 0, 0.05, 0.40, 0.78, 6, [0.10, 0.68, 0.68], 0.6, 0.7, 0, false);
    b.addPrism(0, 1.15, 0, 0.40, 0.04, 0.42, 6, [0.22, 0.96, 0.88], 1.4, 0.5, 0, false);
    b.addOctaSphere(0, 0.86, 0, 0.22, 0.26, 0.22, [0.45, 1.0, 0.94], 2.0, 0.3, 4, 6);
    m.boss_mirage_core = b.build();
  }
  {
    const b = new MeshBuilder();
    b.addTorusRing(0, 0, 0, 0.54, 0.032, 20, 5, [0.22, 0.96, 0.88], 1.6, 0.4);
    m.boss_mirage_ring = b.build();
  }

  // Boss 3: 蛰影 (LurkShadow)
  {
    const b = new MeshBuilder();
    b.addPrism(0, 0.52, 0, 0.32, 0.18, 0.74, 6, [0.20, 0.10, 0.22], 0.35, 0.75);
    b.addOctaSphere(0, 1.02, 0, 0.20, 0.26, 0.20, [1.0, 0.26, 0.44], 2.0, 0.4, 4, 6);
    b.addTorusRing(0, 1.18, 0, 0.30, 0.025, 16, 5, [1.0, 0.46, 0.32], 1.8, 0.3, 0.25, 0);
    m.boss_lurk_core = b.build();
  }
  {
    const b = new MeshBuilder();
    // 蛰影可展开刀翼
    b.addQuad([0, 0, 0], [0.58, 0.36, -0.10], [0.64, -0.18, -0.18], [0.12, -0.26, 0], [0.92, 0.18, 0.36], 1.3, 0.6);
    b.addQuad([0, 0, 0], [0.12, -0.26, 0], [0.64, -0.18, -0.18], [0.58, 0.36, -0.10], [0.92, 0.18, 0.36], 1.3, 0.6);
    m.boss_lurk_wing = b.build();
  }

  // --- 弹道、特效与标示基础体 ---
  {
    const b = new MeshBuilder();
    b.addOctaSphere(0, 0, 0, 1, 1, 1, [1, 1, 1], 1.8, 0.2, 4, 8);
    m.unitSphere = b.build();
  }
  {
    const b = new MeshBuilder();
    b.addTorusRing(0, 0, 0, 1.0, 0.045, 28, 5, [1, 1, 1], 1.6, 0.2);
    m.unitRing = b.build();
  }
  {
    const b = new MeshBuilder();
    b.addBox(0, 0, 0, 1, 1, 1, [1, 1, 1], 1.4, 0.2);
    m.unitBox = b.build();
  }
  {
    const b = new MeshBuilder();
    // 扁平圆形区域/预览圆盘（用于扇形锥与半径指示）
    b.addPrism(0, 0, 0, 1.0, 1.0, 0.02, 28, [1, 1, 1], 1.2, 0.1, 0, true);
    m.unitDisc = b.build();
  }
  {
    const b = new MeshBuilder();
    // 130° 朝向扇区指示网格（面向 +Z）
    const segs = 12;
    const halfAngle = 1.134; // ~65 deg
    for (let i = 0; i < segs; i++) {
      const a0 = -halfAngle + (i / segs) * (halfAngle * 2);
      const a1 = -halfAngle + ((i + 1) / segs) * (halfAngle * 2);
      b.addTri(
        [0, 0, 0],
        [Math.sin(a1), 0, Math.cos(a1)],
        [Math.sin(a0), 0, Math.cos(a0)],
        [1, 1, 1],
        1.4,
        0.1
      );
    }
    m.unitSector = b.build();
  }

  return m;
}
