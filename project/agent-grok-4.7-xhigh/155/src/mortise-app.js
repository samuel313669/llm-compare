/* MortiseCraft 3D runtime. THREE and OrbitControls are provided by the host module. */

const EPS = 1e-5;
const MOD_U = 1;
const WORKSHOP_NOTES = {
  dovetail: "燕尾榫依靠梯形宽头卡在窄颈之后，拉力越大咬合越紧，拆装只能沿无阻挡的侧向滑槽完成。",
  crosslap: "十字搭接要求两根等厚方木各去半厚，扣合后上下表面齐平，槽肩共同抵抗扭转。",
  miter3: "棕角榫外表四十五度格角齐平，内部上下错位暗榫分别锁住两向横枨，须按立腿、左枨、后枨顺序装配。",
  embracing: "抱肩榫由立腿斜肩、牙条双挂榫与束腰压锁组成，束腰必须最后压入，否则会挡住牙条通道。",
  inserted: "插肩榫以斜楔与丁字暗榫共同受力，上部荷载越大斜面越紧，牙条只能由上向下楔入。",
  kongming6: "六柱孔明锁内部满嵌，必须按 Z1、X1、Y2、Z2、Y1、X2 的唯一序列拆装，锁心钥匙最后穿入。",
};

class V3 {
  constructor(x, y, z) { this.x = x; this.y = y; this.z = z; }
  clone() { return new V3(this.x, this.y, this.z); }
  neg() { return new V3(-this.x, -this.y, -this.z); }
  add(a) { return new V3(this.x + a.x, this.y + a.y, this.z + a.z); }
  sub(a) { return new V3(this.x - a.x, this.y - a.y, this.z - a.z); }
  mul(s) { return new V3(this.x * s, this.y * s, this.z * s); }
  dot(a) { return this.x * a.x + this.y * a.y + this.z * a.z; }
  lerp(a, t) { return this.add(a.sub(this).mul(t)); }
  cross(a) {
    return new V3(this.y * a.z - this.z * a.y, this.z * a.x - this.x * a.z, this.x * a.y - this.y * a.x);
  }
  unit() { const l = Math.hypot(this.x, this.y, this.z) || 1; return this.mul(1 / l); }
}

class Plane {
  constructor(normal, w) { this.normal = normal; this.w = w; }
  clone() { return new Plane(this.normal.clone(), this.w); }
  flip() { this.normal = this.normal.neg(); this.w = -this.w; }
  static fromPoints(a, b, c) {
    const n = b.sub(a).cross(c.sub(a)).unit();
    return new Plane(n, n.dot(a));
  }
  splitPolygon(polygon, coplanarFront, coplanarBack, front, back) {
    const COPLANAR = 0, FRONT = 1, BACK = 2, SPANNING = 3;
    let polygonType = 0;
    const types = [];
    for (let i = 0; i < polygon.vertices.length; i++) {
      const t = this.normal.dot(polygon.vertices[i]) - this.w;
      const type = t < -EPS ? BACK : t > EPS ? FRONT : COPLANAR;
      polygonType |= type;
      types.push(type);
    }
    switch (polygonType) {
      case COPLANAR:
        (this.normal.dot(polygon.plane.normal) > 0 ? coplanarFront : coplanarBack).push(polygon);
        break;
      case FRONT: front.push(polygon); break;
      case BACK: back.push(polygon); break;
      default: {
        const f = [], b = [];
        for (let i = 0; i < polygon.vertices.length; i++) {
          const j = (i + 1) % polygon.vertices.length;
          const ti = types[i], tj = types[j];
          const vi = polygon.vertices[i], vj = polygon.vertices[j];
          if (ti !== BACK) f.push(vi);
          if (ti !== FRONT) b.push(ti !== BACK ? vi.clone() : vi);
          if ((ti | tj) === SPANNING) {
            const t = (this.w - this.normal.dot(vi)) / this.normal.dot(vj.sub(vi));
            const v = vi.lerp(vj, t);
            f.push(v); b.push(v.clone());
          }
        }
        if (f.length >= 3) front.push(new Polygon(f));
        if (b.length >= 3) back.push(new Polygon(b));
      }
    }
  }
}

class Polygon {
  constructor(vertices) {
    this.vertices = vertices;
    this.plane = Plane.fromPoints(vertices[0], vertices[1], vertices[2]);
  }
  clone() { return new Polygon(this.vertices.map((v) => v.clone())); }
  flip() { this.vertices.reverse(); this.plane.flip(); }
}

class Node {
  constructor(polygons) {
    this.plane = null; this.front = null; this.back = null; this.polygons = [];
    if (polygons) this.build(polygons);
  }
  clone() {
    const n = new Node();
    n.plane = this.plane && this.plane.clone();
    n.front = this.front && this.front.clone();
    n.back = this.back && this.back.clone();
    n.polygons = this.polygons.map((p) => p.clone());
    return n;
  }
  invert() {
    for (const p of this.polygons) p.flip();
    this.plane && this.plane.flip();
    this.front && this.front.invert();
    this.back && this.back.invert();
    const tmp = this.front; this.front = this.back; this.back = tmp;
  }
  clipPolygons(polygons) {
    if (!this.plane) return polygons.slice();
    let front = [], back = [];
    for (const p of polygons) this.plane.splitPolygon(p, front, back, front, back);
    if (this.front) front = this.front.clipPolygons(front);
    back = this.back ? this.back.clipPolygons(back) : [];
    return front.concat(back);
  }
  clipTo(bsp) {
    this.polygons = bsp.clipPolygons(this.polygons);
    if (this.front) this.front.clipTo(bsp);
    if (this.back) this.back.clipTo(bsp);
  }
  allPolygons() {
    let polygons = this.polygons.slice();
    if (this.front) polygons = polygons.concat(this.front.allPolygons());
    if (this.back) polygons = polygons.concat(this.back.allPolygons());
    return polygons;
  }
  build(polygons) {
    if (!polygons.length) return;
    if (!this.plane) this.plane = polygons[0].plane.clone();
    const front = [], back = [];
    for (const p of polygons) this.plane.splitPolygon(p, this.polygons, this.polygons, front, back);
    if (front.length) { if (!this.front) this.front = new Node(); this.front.build(front); }
    if (back.length) { if (!this.back) this.back = new Node(); this.back.build(back); }
  }
}

class CSG {
  constructor(polygons = []) { this.polygons = polygons; }
  clone() { return new CSG(this.polygons.map((p) => p.clone())); }
  union(other) {
    const a = new Node(this.clone().polygons);
    const b = new Node(other.clone().polygons);
    a.clipTo(b); b.clipTo(a); b.invert(); b.clipTo(a); b.invert();
    a.build(b.allPolygons());
    return new CSG(a.allPolygons());
  }
  subtract(other) {
    const a = new Node(this.clone().polygons);
    const b = new Node(other.clone().polygons);
    a.invert(); a.clipTo(b); b.clipTo(a); b.invert(); b.clipTo(a); b.invert();
    a.build(b.allPolygons()); a.invert();
    return new CSG(a.allPolygons());
  }
  intersect(other) {
    const a = new Node(this.clone().polygons);
    const b = new Node(other.clone().polygons);
    a.invert(); b.clipTo(a); b.invert(); a.clipTo(b); b.clipTo(a);
    a.build(b.allPolygons()); a.invert();
    return new CSG(a.allPolygons());
  }
  static box(x0, x1, y0, y1, z0, z1) {
    const v = [
      [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
      [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
    ].map(([x, y, z]) => new V3(x, y, z));
    const faces = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
    return new CSG(faces.map((f) => new Polygon(f.map((i) => v[i].clone()))));
  }
  static extrudeXY(points, z0, z1) {
    const n = points.length;
    const polys = [];
    const bottom = points.map(([x, y]) => new V3(x, y, z0));
    const top = points.map(([x, y]) => new V3(x, y, z1));
    polys.push(new Polygon(bottom.slice().reverse()));
    polys.push(new Polygon(top.slice()));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      polys.push(new Polygon([bottom[i].clone(), bottom[j].clone(), top[j].clone(), top[i].clone()]));
    }
    return new CSG(polys);
  }
  static halfSpace(nx, ny, nz, d, size = 12) {
    const box = CSG.box(-size, size, -size, size, -size, size);
    const n = new V3(nx, ny, nz).unit();
    const w = d / Math.hypot(nx, ny, nz);
    const plane = new Plane(n, w);
    const kept = [];
    const capPts = [];
    for (const poly of box.polygons) {
      const front = [], back = [], cf = [], cb = [];
      plane.splitPolygon(poly, cf, cb, front, back);
      kept.push(...back, ...cb);
      for (const p of [...front, ...back, ...cf, ...cb]) {
        for (const v of p.vertices) if (Math.abs(n.dot(v) - w) < 1e-4) capPts.push(v);
      }
    }
    const unique = [];
    for (const p of capPts) if (!unique.some((q) => q.sub(p).dot(q.sub(p)) < 1e-8)) unique.push(p);
    if (unique.length >= 3) {
      const center = unique.reduce((a, b) => a.add(b), new V3(0, 0, 0)).mul(1 / unique.length);
      const outN = n.neg();
      const ref = unique[0].sub(center).unit();
      const tan = outN.cross(ref).unit();
      unique.sort((a, b) => {
        const da = a.sub(center), db = b.sub(center);
        return Math.atan2(tan.dot(da), ref.dot(da)) - Math.atan2(tan.dot(db), ref.dot(db));
      });
      kept.push(new Polygon(unique));
    }
    return new CSG(kept);
  }
}

function csgToBufferGeometry(csg, grainAxis, centerHint = [0, 0, 0], seed = 0) {
  const sideVerts = [], sideNorms = [], sideUVs = [];
  const endVerts = [], endNorms = [], endUVs = [];
  const axIdx = grainAxis === "x" ? 0 : grainAxis === "y" ? 1 : 2;
  const o1Idx = (axIdx + 1) % 3;
  const o2Idx = (axIdx + 2) % 3;
  const pushTri = (v0, v1, v2, norm) => {
    const coords = [[v0.x, v0.y, v0.z], [v1.x, v1.y, v1.z], [v2.x, v2.y, v2.z]];
    const nArr = [norm.x, norm.y, norm.z];
    const isEnd = Math.abs(nArr[axIdx]) > 0.58;
    const targetV = isEnd ? endVerts : sideVerts;
    const targetN = isEnd ? endNorms : sideNorms;
    const targetUV = isEnd ? endUVs : sideUVs;
    for (let k = 0; k < 3; k++) {
      const c = coords[k];
      targetV.push(c[0], c[1], c[2]);
      targetN.push(nArr[0], nArr[1], nArr[2]);
      if (isEnd) {
        targetUV.push(0.5 + (c[o1Idx] - centerHint[o1Idx]) * 0.42 + (seed % 3) * 0.02);
        targetUV.push(0.5 + (c[o2Idx] - centerHint[o2Idx]) * 0.42 + (seed % 2) * 0.02);
      } else {
        targetUV.push(c[axIdx] * 0.22 + seed * 0.17);
        targetUV.push((c[o1Idx] + c[o2Idx] * 0.62) * 0.4 + seed * 0.29);
      }
    }
  };
  for (const poly of csg.polygons) {
    const n = poly.plane.normal;
    const v0 = poly.vertices[0];
    for (let i = 1; i < poly.vertices.length - 1; i++) {
      pushTri(v0, poly.vertices[i], poly.vertices[i + 1], n);
    }
  }
  const geom = new THREE.BufferGeometry();
  const positions = new Float32Array(sideVerts.length + endVerts.length);
  positions.set(sideVerts, 0); positions.set(endVerts, sideVerts.length);
  const normals = new Float32Array(sideNorms.length + endNorms.length);
  normals.set(sideNorms, 0); normals.set(endNorms, sideNorms.length);
  const uvs = new Float32Array(sideUVs.length + endUVs.length);
  uvs.set(sideUVs, 0); uvs.set(endUVs, sideUVs.length);
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geom.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  const sideCount = sideVerts.length / 3;
  const endCount = endVerts.length / 3;
  geom.addGroup(0, sideCount, 0);
  geom.addGroup(sideCount, endCount, 1);
  geom.computeBoundingSphere();
  return geom;
}

function voxelsToBufferGeometry(cells, voxelSize, originOffset, grainAxis, centerHint, seed) {
  const cellSet = new Set(cells.map(([x, y, z]) => `${x},${y},${z}`));
  const sideVerts = [], sideNorms = [], sideUVs = [];
  const endVerts = [], endNorms = [], endUVs = [];
  const axIdx = grainAxis === "x" ? 0 : grainAxis === "y" ? 1 : 2;
  const o1Idx = (axIdx + 1) % 3;
  const o2Idx = (axIdx + 2) % 3;
  const faces = [
    { d: [1, 0, 0], n: [1, 0, 0], q: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
    { d: [-1, 0, 0], n: [-1, 0, 0], q: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
    { d: [0, 1, 0], n: [0, 1, 0], q: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
    { d: [0, -1, 0], n: [0, -1, 0], q: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
    { d: [0, 0, 1], n: [0, 0, 1], q: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]] },
    { d: [0, 0, -1], n: [0, 0, -1], q: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
  ];
  const pushCorner = (pt, nArr, tV, tN, tUV, isEnd) => {
    tV.push(pt[0], pt[1], pt[2]);
    tN.push(nArr[0], nArr[1], nArr[2]);
    if (isEnd) {
      tUV.push(0.5 + (pt[o1Idx] - centerHint[o1Idx]) * 0.35);
      tUV.push(0.5 + (pt[o2Idx] - centerHint[o2Idx]) * 0.35);
    } else {
      tUV.push(pt[axIdx] * 0.28 + seed * 0.11);
      tUV.push((pt[o1Idx] + pt[o2Idx] * 0.5) * 0.33);
    }
  };
  for (const [cx, cy, cz] of cells) {
    for (const f of faces) {
      if (cellSet.has(`${cx + f.d[0]},${cy + f.d[1]},${cz + f.d[2]}`)) continue;
      const isEnd = Math.abs(f.n[axIdx]) > 0.58;
      const tV = isEnd ? endVerts : sideVerts;
      const tN = isEnd ? endNorms : sideNorms;
      const tUV = isEnd ? endUVs : sideUVs;
      const pts = f.q.map(([qx, qy, qz]) => [
        (cx + qx) * voxelSize + originOffset[0],
        (cy + qy) * voxelSize + originOffset[1],
        (cz + qz) * voxelSize + originOffset[2],
      ]);
      const order = [0, 1, 2, 0, 2, 3];
      for (const idx of order) pushCorner(pts[idx], f.n, tV, tN, tUV, isEnd);
    }
  }
  const geom = new THREE.BufferGeometry();
  const positions = new Float32Array(sideVerts.length + endVerts.length);
  positions.set(sideVerts, 0); positions.set(endVerts, sideVerts.length);
  const normals = new Float32Array(sideNorms.length + endNorms.length);
  normals.set(sideNorms, 0); normals.set(endNorms, sideNorms.length);
  const uvs = new Float32Array(sideUVs.length + endUVs.length);
  uvs.set(sideUVs, 0); uvs.set(endUVs, sideUVs.length);
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geom.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geom.addGroup(0, sideVerts.length / 3, 0);
  geom.addGroup(sideVerts.length / 3, endVerts.length / 3, 1);
  geom.computeBoundingSphere();
  return geom;
}

const KONGMING_VOXELS = {
  Z1: [[2,1,0],[2,1,1],[2,1,2],[2,1,3],[2,1,4],[2,1,5],[2,2,0],[2,2,5],[3,1,0],[3,1,1],[3,1,2],[3,1,3],[3,1,4],[3,1,5],[3,2,0],[3,2,5]],
  X1: [[0,2,1],[0,2,2],[0,3,1],[0,3,2],[1,2,1],[1,3,1],[2,2,1],[2,2,2],[3,2,1],[3,2,2],[4,2,1],[4,3,1],[5,2,1],[5,2,2],[5,3,1],[5,3,2]],
  Y2: [[3,0,2],[3,0,3],[3,3,2],[3,4,2],[3,4,3],[3,5,2],[3,5,3],[4,0,2],[4,0,3],[4,1,2],[4,1,3],[4,2,2],[4,3,2],[4,4,2],[4,4,3],[4,5,2],[4,5,3]],
  Z2: [[2,3,0],[2,3,1],[2,3,2],[2,3,5],[2,4,0],[2,4,1],[2,4,2],[2,4,3],[2,4,4],[2,4,5],[3,3,0],[3,3,1],[3,3,5],[3,4,0],[3,4,1],[3,4,4],[3,4,5]],
  Y1: [[1,0,2],[1,0,3],[1,1,2],[1,1,3],[1,2,2],[1,3,2],[1,4,2],[1,4,3],[1,5,2],[1,5,3],[2,0,2],[2,0,3],[2,5,2],[2,5,3]],
  X2: [[0,2,3],[0,2,4],[0,3,3],[0,3,4],[1,2,3],[1,2,4],[1,3,3],[1,3,4],[2,2,3],[2,2,4],[2,3,3],[2,3,4],[3,2,3],[3,2,4],[3,3,3],[3,3,4],[4,2,3],[4,2,4],[4,3,3],[4,3,4],[5,2,3],[5,2,4],[5,3,3],[5,3,4]],
};

function makeNoise2D(seed) {
  const N = 256;
  const grid = new Float32Array(N * N);
  let s = (Math.imul(seed | 0, 747796405) + 2891336453) >>> 0;
  for (let i = 0; i < N * N; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    grid[i] = (s >>> 8) / 16777216;
  }
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = fade(xf), v = fade(yf);
    const x0 = ((xi % N) + N) % N, x1 = (x0 + 1) % N;
    const y0 = ((yi % N) + N) % N, y1 = (y0 + 1) % N;
    const a = grid[y0 * N + x0], b = grid[y0 * N + x1];
    const c = grid[y1 * N + x0], d = grid[y1 * N + x1];
    const ab = a + (b - a) * u;
    const cd = c + (d - c) * u;
    return ab + (cd - ab) * v;
  };
}
function fbm(nFn, x, y, oct = 5) {
  let val = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    val += amp * nFn(x * freq, y * freq);
    norm += amp; freq *= 2.07; amp *= 0.5;
  }
  return val / norm;
}
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const clamp255 = (x) => (x < 0 ? 0 : x > 255 ? 255 : Math.round(x));
const lerp = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

const WOODS = {
  huanghuali: { id: "huanghuali", name: "黄花梨", sub: "鬼脸行云", swatch: "linear-gradient(135deg,#c67b2f,#7c3c11 55%,#df9d4b)", baseRough: 0.32, metalness: 0.04, bumpScale: 0.02 },
  zitan: { id: "zitan", name: "小叶紫檀", sub: "绛紫牛毛纹", swatch: "linear-gradient(135deg,#4b181f,#22090d 60%,#6a252d)", baseRough: 0.28, metalness: 0.06, bumpScale: 0.014 },
  walnut: { id: "walnut", name: "黑胡桃木", sub: "巧克力直纹", swatch: "linear-gradient(135deg,#6d452c,#3a2418 60%,#8a5a38)", baseRough: 0.44, metalness: 0.02, bumpScale: 0.022 },
  pine: { id: "pine", name: "天然松木", sub: "浅暖节疤纹", swatch: "linear-gradient(135deg,#e0c08a,#c49a62 60%,#f0d7a8)", baseRough: 0.58, metalness: 0.01, bumpScale: 0.028 },
};
const PINE_KNOTS = [{ cx: 0.31, cy: 0.28, rx: 0.09, ry: 0.046 }, { cx: 0.73, cy: 0.69, rx: 0.078, ry: 0.038 }, { cx: 0.52, cy: 0.86, rx: 0.055, ry: 0.03 }];
const GHOST_FACES = [{ cx: 0.38, cy: 0.34, r: 0.17 }, { cx: 0.71, cy: 0.73, r: 0.13 }];

function woodPalette(woodId, t, fleck) {
  if (woodId === "huanghuali") {
    const c = t < 0.5 ? mix3([118, 58, 18], [186, 112, 42], t * 2) : mix3([186, 112, 42], [226, 168, 86], (t - 0.5) * 2);
    return mix3(c, [92, 36, 14], fleck * 0.45);
  }
  if (woodId === "zitan") {
    const c = t < 0.5 ? mix3([42, 12, 16], [92, 28, 36], t * 2) : mix3([92, 28, 36], [138, 52, 58], (t - 0.5) * 2);
    return mix3(c, [28, 8, 12], fleck * 0.35);
  }
  if (woodId === "walnut") {
    const c = t < 0.5 ? mix3([62, 36, 22], [112, 70, 42], t * 2) : mix3([112, 70, 42], [158, 108, 68], (t - 0.5) * 2);
    return mix3(c, [48, 26, 16], fleck * 0.3);
  }
  const c = t < 0.5 ? mix3([168, 122, 72], [214, 172, 112], t * 2) : mix3([214, 172, 112], [236, 206, 154], (t - 0.5) * 2);
  return mix3(c, [120, 78, 38], fleck * 0.55);
}

function renderWoodPixelBuffers(woodId, isEndGrain, size = 512) {
  const spec = WOODS[woodId];
  const n1 = makeNoise2D(woodId.charCodeAt(0) * 19 + woodId.length * 37);
  const n2 = makeNoise2D(woodId.charCodeAt(1) * 47 + 113);
  const n3 = makeNoise2D(woodId.charCodeAt(0) * 7 + 401);
  const diffuse = new Uint8ClampedArray(size * size * 4);
  const roughness = new Uint8ClampedArray(size * size * 4);
  const bump = new Uint8ClampedArray(size * size * 4);
  for (let py = 0; py < size; py++) {
    const ny = py / size;
    for (let px = 0; px < size; px++) {
      const nx = px / size;
      const idx = (py * size + px) * 4;
      let ringVal = 0, pore = 0, fleck = 0, darkSpot = 0;
      if (isEndGrain) {
        const dx = nx - 0.49, dy = ny - 0.51;
        const dist = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        const warp = (fbm(n1, nx * 4.8, ny * 4.8, 4) - 0.5) * 0.06;
        const ray = Math.sin(ang * 42 + n2(nx * 12, ny * 12) * 2.6) * 0.5 + 0.5;
        const ringFreq = woodId === "pine" ? 15 : woodId === "zitan" ? 30 : 22;
        ringVal = 0.5 + 0.5 * Math.sin((dist + warp) * ringFreq * Math.PI * 2);
        ringVal = ringVal * 0.78 + ray * 0.12 + fbm(n3, nx * 9, ny * 9, 3) * 0.1;
        pore = woodId === "zitan" ? 0.08 : 0.16;
        fleck = clamp01((0.42 - dist) * 0.4);
      } else {
        const warp = fbm(n1, nx * 2.2, ny * 5.4, 5) - 0.5;
        const fiber = fbm(n2, nx * 26, ny * 64, 3);
        pore = clamp01(fiber * 0.85 + (n3(nx * 80, ny * 18) - 0.5) * 0.25);
        if (woodId === "huanghuali") {
          let swirl = 0;
          for (const g of GHOST_FACES) {
            const dx = (nx - g.cx) * 1.15, dy = (ny - g.cy) * 1.85;
            const r = Math.hypot(dx, dy);
            if (r < g.r * 1.9) swirl += (1 - r / (g.r * 1.9)) ** 2 * Math.sin(r * 46 + warp * 8);
          }
          ringVal = 0.5 + 0.5 * Math.sin((ny * 14.5 + warp * 3.8 + swirl * 1.55) * Math.PI * 2);
          fleck = clamp01(smoothstep(0.62, 0.9, fbm(n3, nx * 6.5, ny * 6.5, 4)));
        } else if (woodId === "zitan") {
          const hair = Math.sin(nx * 108 + Math.sin(ny * 38 + warp * 7) * 4.4);
          ringVal = 0.5 + 0.5 * Math.sin((ny * 19 + warp * 2.2) * Math.PI * 2);
          ringVal = ringVal * 0.72 + (hair * 0.5 + 0.5) * 0.28;
          fleck = clamp01(pore * 0.4);
        } else if (woodId === "walnut") {
          ringVal = 0.5 + 0.5 * Math.sin((ny * 21 + warp * 1.9 + Math.sin(nx * Math.PI * 2) * 0.35) * Math.PI * 2);
          fleck = clamp01(smoothstep(0.7, 0.95, fiber) * 0.5);
        } else {
          let knotDeflect = 0;
          for (const k of PINE_KNOTS) {
            const dx = (nx - k.cx) / k.rx, dy = (ny - k.cy) / k.ry;
            const dist = Math.hypot(dx, dy);
            if (dist < 2.4) {
              knotDeflect += (1 - dist / 2.4) ** 2 * 1.8;
              darkSpot = Math.max(darkSpot, smoothstep(1.15, 0.15, dist));
            }
          }
          ringVal = 0.5 + 0.5 * Math.sin((ny * 12.4 + warp * 1.5 + knotDeflect) * Math.PI * 2);
          fleck = darkSpot;
        }
        ringVal = clamp01(ringVal * 0.82 + fiber * 0.18);
      }
      const t = clamp01(ringVal * 0.86 + (1 - pore) * 0.08 - darkSpot * 0.35);
      const rgb = woodPalette(woodId, t, fleck);
      diffuse[idx] = clamp255(rgb[0]); diffuse[idx + 1] = clamp255(rgb[1]); diffuse[idx + 2] = clamp255(rgb[2]); diffuse[idx + 3] = 255;
      const rb = clamp255(clamp01(spec.baseRough + (1 - ringVal) * 0.16 + pore * 0.2 + (isEndGrain ? 0.12 : 0) + darkSpot * 0.1) * 255);
      roughness[idx] = roughness[idx + 1] = roughness[idx + 2] = rb; roughness[idx + 3] = 255;
      const bb = clamp255(clamp01(0.5 + (ringVal - 0.5) * 0.34 - pore * 0.36 - darkSpot * 0.18) * 255);
      bump[idx] = bump[idx + 1] = bump[idx + 2] = bb; bump[idx + 3] = 255;
    }
  }
  return { diffuse, roughness, bump, size };
}

function buffersToTexture(buf, size, srgb) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(size, size);
  img.data.set(buf);
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const woodCache = {};
function generateWoodTextures(woodId) {
  if (woodCache[woodId]) return woodCache[woodId];
  const spec = WOODS[woodId];
  const makeSet = (end) => {
    const pix = renderWoodPixelBuffers(woodId, end, 512);
    const map = buffersToTexture(pix.diffuse, 512, true);
    const roughnessMap = buffersToTexture(pix.roughness, 512, false);
    const bumpMap = buffersToTexture(pix.bump, 512, false);
    const mat = new THREE.MeshStandardMaterial({
      map, roughnessMap, bumpMap,
      roughness: spec.baseRough,
      metalness: spec.metalness,
      bumpScale: spec.bumpScale,
    });
    return { mat, map, roughnessMap, bumpMap };
  };
  const side = makeSet(false);
  const end = makeSet(true);
  woodCache[woodId] = { texSize: 512, side, end };
  return woodCache[woodId];
}

class WoodAudioEngine {
  constructor() { this.ctx = null; this.enabled = true; }
  ensureCtx() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }
  knock() {
    const ctx = this.ensureCtx(); if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.08);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g).connect(ctx.destination);
    osc.start(now); osc.stop(now + 0.1);
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.03), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const noise = ctx.createBufferSource(); noise.buffer = buf;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1400;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0.12, now); ng.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    noise.connect(bp).connect(ng).connect(ctx.destination); noise.start(now);
  }
  seat() {
    const ctx = this.ensureCtx(); if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator(); const g = ctx.createGain();
    osc.type = "sine"; osc.frequency.setValueAtTime(420, now); osc.frequency.exponentialRampToValueAtTime(260, now + 0.07);
    g.gain.setValueAtTime(0.16, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g).connect(ctx.destination); osc.start(now); osc.stop(now + 0.09);
  }
  victory() {
    const ctx = this.ensureCtx(); if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 880, 1046.5];
    const base = ctx.currentTime;
    notes.forEach((freq, i) => {
      const t = base + i * 0.09;
      const osc = ctx.createOscillator(); const g = ctx.createGain();
      osc.type = "sine"; osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.2, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(g).connect(ctx.destination); osc.start(t); osc.stop(t + 0.52);
    });
  }
}
const audio = new WoodAudioEngine();

function dovetailTail() {
  const raw = CSG.extrudeXY([[-0.28, -0.18], [0.28, -0.34], [0.28, 0.34], [-0.28, 0.18]], -0.86, 0.86);
  return new CSG(raw.polygons.map((p) => new Polygon(p.vertices.map((v) => new V3(v.x, v.y, v.z)))));
}

const JOINTS = {
  dovetail: {
    id: "dovetail", name: "燕尾榫", en: "Dovetail Joint", era: "河姆渡 · 明清", origin: "距今约七千年木作源流",
    traits: ["单轴防拉脱", "梯形自锁", "抗剪承重"], apps: "明清官皮箱、抽屉斗柜角接、大木梁架拉结",
    desc: "榫头外宽内窄如燕尾，卯口与之阴吻合。沿拉力方向宽头被窄颈锁死，仅能沿无阻挡的侧向滑槽退出。",
    schematic: `<svg viewBox="0 0 260 76"><rect x="16" y="16" width="96" height="44" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M112 16 L112 24 L152 17 L152 59 L112 52 L112 60" fill="rgba(184,124,42,.28)" stroke="currentColor" stroke-width="1.6"/><path d="M152 17 L240 17 L240 59 L152 59" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="4 3"/><text x="168" y="30" font-size="10" fill="#c4312b">拉力锁死</text><text x="140" y="12" font-size="10" fill="#257a4b">侧向滑出</text></svg>`,
    parts: [
      { id: "P0", name: "燕尾卯槽座", role: "母件 · 梯形卯口", grain: "x", centerHint: [0, 0, 0], explodeVec: [-1.15, 0, 0], puzzleDir: "+X", staging: [-2.3, 0, 0], requires: [],
        wrong: { "-X": "方向相反，卯槽座位于 -X 工作位，须沿 +X 推入。", "+Y": "请沿 +X 将燕尾卯槽座推入核心。", "-Y": "请沿 +X 将燕尾卯槽座推入核心。", "+Z": "请沿 +X 将燕尾卯槽座推入核心。", "-Z": "请沿 +X 将燕尾卯槽座推入核心。" },
        build: () => CSG.box(-2.15, 0.28, -0.85, 0.85, -0.28, 0.28).subtract(dovetailTail()) },
      { id: "P1", name: "燕尾梯形公件", role: "公件 · 防拉脱榫头", grain: "z", centerHint: [0, 0, 0], explodeVec: [1.45, 0, 0], puzzleDir: "-X", staging: [2.3, 0, 0], requires: ["P0"],
        prereq: "请先将燕尾卯槽座沿 +X 落位，再侧向滑入燕尾公榫。",
        wrong: { "+X": "推进方向相反，公件须沿 -X 滑入卯槽。", "+Z": "横向燕尾肩部阻挡，须沿 -X 垂直滑入。", "-Z": "梯形燕尾宽端受卯槽窄颈阻挡，须沿 -X 侧向滑入。", "+Y": "上下卯槽壁面阻挡垂直移动，须沿 -X 侧向滑入。", "-Y": "上下卯槽壁面阻挡垂直移动，须沿 -X 侧向滑入。" },
        build: () => CSG.box(-0.28, 0.28, -0.85, 0.85, 0.28, 2.15).union(dovetailTail()) },
    ],
  },
  crosslap: {
    id: "crosslap", name: "十字搭接榫", en: "Cross Lap Joint", era: "战国 · 汉唐架构", origin: "先秦木构井字梁架源流",
    traits: ["正交抗扭", "上下齐平", "双向承托"], apps: "窗棂格栅、桌案底枨、亭台井字梁交接",
    desc: "两根等厚方木在正中各剔半厚方槽，正交扣合后上下两面完全齐平，槽肩四壁共同抵抗剪切与扭转。",
    schematic: `<svg viewBox="0 0 260 76"><rect x="30" y="34" width="200" height="24" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="106" y="14" width="48" height="44" fill="rgba(184,124,42,.28)" stroke="currentColor" stroke-width="1.6"/><text x="142" y="12" font-size="10" fill="#257a4b">沿 -Y 垂直扣合</text></svg>`,
    parts: [
      { id: "P0", name: "下卧半槽横木", role: "下梁 · 向上开半槽", grain: "x", centerHint: [0, 0, 0], explodeVec: [0, -0.8, 0], puzzleDir: "+X", staging: [-2.4, 0, 0], requires: [],
        wrong: { "-X": "方向相反，下横木须沿 +X 推入。", "+Y": "请沿 +X 将下卧半槽横木推入核心。", "-Y": "请沿 +X 将下卧半槽横木推入核心。", "+Z": "请沿 +X 将下卧半槽横木推入核心。", "-Z": "请沿 +X 将下卧半槽横木推入核心。" },
        build: () => CSG.box(-2.05, 2.05, -0.5, 0.5, -0.5, 0.5).subtract(CSG.box(-0.5, 0.5, 0, 0.5, -0.5, 0.5)) },
      { id: "P1", name: "上扣半槽横木", role: "上梁 · 向下开半槽", grain: "z", centerHint: [0, 0, 0], explodeVec: [0, 1.3, 0], puzzleDir: "-Y", staging: [0, 2.15, 0], requires: ["P0"],
        prereq: "若先置入上扣横木，其槽肩将阻挡下横木滑入，请先落位下卧半槽横木。",
        wrong: { "+Y": "方向相反，上扣横木须沿 -Y 垂直扣入。", "+X": "下横木肩壁阻挡水平横推，须从上方沿 -Y 扣合。", "-X": "下横木肩壁阻挡水平横推，须从上方沿 -Y 扣合。", "+Z": "正交半槽肩壁阻挡沿 Z 穿插，须沿 -Y 落位。", "-Z": "正交半槽肩壁阻挡沿 Z 穿插，须沿 -Y 落位。" },
        build: () => CSG.box(-0.5, 0.5, -0.5, 0.5, -2.05, 2.05).subtract(CSG.box(-0.5, 0.5, -0.5, 0, -0.5, 0.5)) },
    ],
  },
  miter3: {
    id: "miter3", name: "棕角榫", en: "Three-Way Miter Joint", era: "宋元 · 明清巅峰", origin: "明式方桌经典三向角接",
    traits: ["三向正交", "四十五度格角", "暗榫双锁"], apps: "明式霸王枨方桌、画案、罗汉床围子角接",
    desc: "立腿与两根横枨外表以四十五度格角齐平相接，内部暗藏上下错位双榫与对应卯眼，兼顾隐蔽与三轴锁固。",
    schematic: `<svg viewBox="0 0 280 76"><polygon points="82,12 142,12 142,62 82,62" fill="none" stroke="currentColor" stroke-width="1.6"/><line x1="82" y1="62" x2="142" y2="12" stroke="currentColor" stroke-dasharray="3 2"/><text x="152" y="30" font-size="10">内藏上下双暗榫</text></svg>`,
    parts: [
      { id: "P0", name: "棕角立腿主柱", role: "立柱 · 承双横枨卯眼", grain: "y", centerHint: [0, 0, 0], explodeVec: [0, -1.1, 0], puzzleDir: "+Y", staging: [0, -2.05, 0], requires: [],
        wrong: { "-Y": "方向相反，立腿须沿 +Y 托举落位。", "+X": "请沿 +Y 将立腿升至核心。", "-X": "请沿 +Y 将立腿升至核心。", "+Z": "请沿 +Y 将立腿升至核心。", "-Z": "请沿 +Y 将立腿升至核心。" },
        build: () => {
          const corner = CSG.box(-0.5, 0.5, -0.5, 0.5, -0.5, 0.5);
          const w0 = corner.intersect(CSG.halfSpace(1, -1, 0, 0)).intersect(CSG.halfSpace(0, -1, 1, 0));
          const T1 = CSG.box(-0.5, 0.28, -0.34, -0.08, -0.28, 0.08);
          const T2 = CSG.box(-0.28, 0.08, 0, 0.28, -0.5, 0.28);
          return CSG.box(-0.5, 0.5, -2.05, -0.5, -0.5, 0.5).union(w0).subtract(T1).subtract(T2);
        } },
      { id: "P1", name: "左横枨下暗榫", role: "横枨 · 下层穿心锁榫", grain: "x", centerHint: [0, 0, 0], explodeVec: [-1.45, 0, 0], puzzleDir: "+X", staging: [-2.2, 0, 0], requires: ["P0"],
        prereq: "请先将棕角立腿沿 +Y 落位，再推入左横枨。",
        wrong: { "-X": "方向相反，左横枨须沿 +X 插入下层卯眼。", "+Y": "四十五度格角斜肩阻挡垂直推进，须沿 +X 插入。", "-Y": "四十五度格角斜肩阻挡垂直推进，须沿 +X 插入。", "+Z": "穿心长榫与立腿侧壁碰撞，须沿 +X 推入。", "-Z": "穿心长榫与立腿侧壁碰撞，须沿 +X 推入。" },
        build: () => {
          const corner = CSG.box(-0.5, 0.5, -0.5, 0.5, -0.5, 0.5);
          const w1 = corner.intersect(CSG.halfSpace(-1, 1, 0, 0)).intersect(CSG.halfSpace(-1, 0, 1, 0));
          const T1 = CSG.box(-0.5, 0.28, -0.34, -0.08, -0.28, 0.08);
          const T2 = CSG.box(-0.28, 0.08, 0, 0.28, -0.5, 0.28);
          return CSG.box(-2.05, -0.5, -0.5, 0.5, -0.5, 0.5).union(w1).union(T1).subtract(T2);
        } },
      { id: "P2", name: "后横枨上锁榫", role: "终锁横枨 · 扣锁左枨", grain: "z", centerHint: [0, 0, 0], explodeVec: [0, 0, -1.45], puzzleDir: "+Z", staging: [0, 0, -2.2], requires: ["P0", "P1"],
        prereq: "若先插入后横枨，上锁榫会阻断左横枨滑入通道，请先装入左横枨。",
        wrong: { "-Z": "方向相反，后横枨须沿 +Z 推入。", "+X": "被立腿卯壁与左横枨下榫肩阻挡，须沿 +Z 推入。", "-X": "被立腿卯壁与左横枨下榫肩阻挡，须沿 +Z 推入。", "+Y": "格角斜肩阻挡，须沿 +Z 水平插入。", "-Y": "格角斜肩阻挡，须沿 +Z 水平插入。" },
        build: () => {
          const corner = CSG.box(-0.5, 0.5, -0.5, 0.5, -0.5, 0.5);
          const w2 = corner.intersect(CSG.halfSpace(1, 0, -1, 0)).intersect(CSG.halfSpace(0, 1, -1, 0));
          const T1 = CSG.box(-0.5, 0.28, -0.34, -0.08, -0.28, 0.08);
          const T2 = CSG.box(-0.28, 0.08, 0, 0.28, -0.5, 0.28);
          return CSG.box(-0.5, 0.5, -0.5, 0.5, -2.05, -0.5).union(w2).union(T2).subtract(T1);
        } },
    ],
  },
  embracing: {
    id: "embracing", name: "抱肩榫", en: "Embracing Shoulder Joint", era: "明清盛期", origin: "明式有束腰桌案典范",
    traits: ["三件合抱", "斜肩贴合", "双道挂榫"], apps: "有束腰条案、雕花八仙桌、供桌腿牙交接",
    desc: "立腿削出斜肩与双卯，牙条以双道挂榫推入合抱，束腰再自上方压入锁口，三件互相咬紧以防拔脱。",
    schematic: `<svg viewBox="0 0 260 76"><rect x="24" y="10" width="44" height="58" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M68 32 L180 32 L180 54 L68 54" fill="none" stroke="currentColor" stroke-width="1.6"/><text x="188" y="26" font-size="10" fill="#257a4b">束腰压锁</text></svg>`,
    parts: [
      { id: "P0", name: "抱肩立腿", role: "主腿 · 斜肩与双卯", grain: "y", centerHint: [0, 0, 0], explodeVec: [-0.75, -0.55, 0], puzzleDir: "+Y", staging: [0, -2.05, 0], requires: [],
        wrong: { "-Y": "方向相反，立腿须沿 +Y 托起落位。", "+X": "请先沿 +Y 将抱肩立腿落位。", "-X": "请先沿 +Y 将抱肩立腿落位。", "+Z": "请先沿 +Y 将抱肩立腿落位。", "-Z": "请先沿 +Y 将抱肩立腿落位。" },
        build: () => {
          const hsBevel = CSG.halfSpace(1, 0, 1, 0.6);
          const tenonUp = CSG.box(-0.3, 0.5, 0.02, 0.24, 0.18, 0.36);
          const tenonDn = CSG.box(-0.3, 0.5, -0.5, -0.28, 0.18, 0.36);
          const waistLeg = CSG.box(-0.24, 0.12, 0.35, 0.85, 0.18, 0.4);
          const waistApron = CSG.box(0.6, 1.15, 0.12, 0.35, 0.2, 0.4);
          const apronMain = CSG.box(0.1, 2.2, -0.65, 0.35, 0.1, 0.5).intersect(hsBevel);
          const P2 = apronMain.union(tenonUp).union(tenonDn).subtract(waistApron);
          const waistMain = CSG.box(0.1, 2.2, 0.35, 0.85, 0.1, 0.46).intersect(CSG.halfSpace(1, 0, 1, 0.56));
          const P1 = waistMain.union(waistLeg).union(waistApron);
          return CSG.box(-0.5, 0.5, -1.9, 0.85, -0.5, 0.5).union(CSG.box(-0.44, -0.1, 0.85, 1.06, -0.44, -0.1)).subtract(P1).subtract(P2);
        } },
      { id: "P2", name: "双挂榫牙条", role: "牙条 · 斜肩双挂榫", grain: "x", centerHint: [0.8, -0.15, 0.3], explodeVec: [1.5, 0, 0], puzzleDir: "-X", staging: [2.25, 0, 0], requires: ["P0"],
        prereq: "请先将抱肩立腿沿 +Y 落位，再推入牙条。",
        wrong: { "+X": "方向相反，牙条须沿 -X 推入立腿卯槽。", "+Y": "双道挂榫卡在封闭卯壁内，须沿 -X 滑入。", "-Y": "双道挂榫卡在封闭卯壁内，须沿 -X 滑入。", "+Z": "斜肩与立腿后壁阻挡，须沿 -X 推入。", "-Z": "斜肩与抱肩阻挡，须沿 -X 推入。" },
        build: () => {
          const hsBevel = CSG.halfSpace(1, 0, 1, 0.6);
          const tenonUp = CSG.box(-0.3, 0.5, 0.02, 0.24, 0.18, 0.36);
          const tenonDn = CSG.box(-0.3, 0.5, -0.5, -0.28, 0.18, 0.36);
          const waistApron = CSG.box(0.6, 1.15, 0.12, 0.35, 0.2, 0.4);
          const apronMain = CSG.box(0.1, 2.2, -0.65, 0.35, 0.1, 0.5).intersect(hsBevel);
          return apronMain.union(tenonUp).union(tenonDn).subtract(waistApron);
        } },
      { id: "P1", name: "压牙束腰", role: "终锁件 · 压入锁死牙条", grain: "x", centerHint: [0.8, 0.6, 0.28], explodeVec: [0, 1.3, 0], puzzleDir: "-Y", staging: [0, 2.05, 0], requires: ["P0", "P2"],
        prereq: "若先安装束腰，其压牙挂销将挡死牙条滑入通道，请先装入牙条。",
        wrong: { "+Y": "方向相反，束腰须沿 -Y 垂直压入。", "+X": "束腰怀口阻挡，须从上方沿 -Y 落位。", "-X": "抱肩壁阻挡，须从上方沿 -Y 落位。", "+Z": "抱肩外唇阻挡，须沿 -Y 压入。", "-Z": "内侧壁面阻挡，须沿 -Y 压入。" },
        build: () => {
          const waistLeg = CSG.box(-0.24, 0.12, 0.35, 0.85, 0.18, 0.4);
          const waistApron = CSG.box(0.6, 1.15, 0.12, 0.35, 0.2, 0.4);
          const waistMain = CSG.box(0.1, 2.2, 0.35, 0.85, 0.1, 0.46).intersect(CSG.halfSpace(1, 0, 1, 0.56));
          return waistMain.union(waistLeg).union(waistApron);
        } },
    ],
  },
  inserted: {
    id: "inserted", name: "插肩榫", en: "Inserted Shoulder Joint", era: "宋式 · 明代条案", origin: "无束腰案形家具绝技",
    traits: ["尖楔斜插", "越压越紧", "丁字暗锁"], apps: "明式翘头案、无束腰平头案腿牙结合",
    desc: "腿足侧面斜削留槽，牙条削出对应尖楔并暗藏丁字榫。上部荷重下压时斜面愈嵌愈紧，兼具抗拉与抗晃。",
    schematic: `<svg viewBox="0 0 260 76"><path d="M34 10 L76 10 L76 66 L34 66 Z" fill="none" stroke="currentColor" stroke-width="1.6"/><polygon points="50,20 76,20 76,58" fill="rgba(184,124,42,.36)" stroke="#a63a24" stroke-width="1.6"/><text x="92" y="18" font-size="10" fill="#257a4b">沿 -Y 斜楔落位</text></svg>`,
    parts: [
      { id: "P0", name: "斜削槽口腿足", role: "腿足 · 外斜槽与内丁卯", grain: "y", centerHint: [0, 0, 0], explodeVec: [-0.7, -0.5, 0], puzzleDir: "+Y", staging: [0, -2.05, 0], requires: [],
        wrong: { "-Y": "方向相反，腿足须沿 +Y 托举落位。", "+X": "请先沿 +Y 将斜削槽口腿足置入核心。", "-X": "请先沿 +Y 将斜削槽口腿足置入核心。", "+Z": "请先沿 +Y 将斜削槽口腿足置入核心。", "-Z": "请先沿 +Y 将斜削槽口腿足置入核心。" },
        build: () => {
          const hsSlope = CSG.halfSpace(1, 0.55, 0, 0.17);
          const wedge = CSG.box(-0.16, 0.5, -0.6, 0.6, 0.16, 0.5).intersect(hsSlope);
          const tHead = CSG.box(-0.26, -0.04, -0.42, 0.6, -0.22, 0.06);
          const tNeck = CSG.box(-0.14, 0.5, -0.42, 0.6, 0.06, 0.16);
          const P1 = CSG.box(0.5, 2.2, -0.6, 0.6, 0.16, 0.5).union(wedge).union(tNeck).union(tHead);
          const legBase = CSG.box(-0.5, 0.5, -1.9, 0.6, -0.5, 0.5).union(CSG.box(-0.5, 0.5, 0.6, 1.05, -0.5, -0.22)).union(CSG.box(-0.5, -0.26, 0.6, 1.05, -0.22, 0.5));
          return legBase.subtract(P1);
        } },
      { id: "P1", name: "尖楔插肩牙条", role: "牙条 · 尖楔斜插加丁字锁榫", grain: "x", centerHint: [0.85, 0, 0.3], explodeVec: [0, 1.45, 0], puzzleDir: "-Y", staging: [0, 2.05, 0], requires: ["P0"],
        prereq: "请先将斜削槽口腿足沿 +Y 落位，再由上方斜插牙条。",
        wrong: { "+Y": "方向相反，牙条须沿 -Y 垂直楔紧。", "+X": "斜肩壁与丁字卯颈阻挡横向滑动，须沿 -Y 楔入。", "-X": "斜削斜壁阻挡横向推入，须沿 -Y 楔入。", "+Z": "丁字暗榫头被窄颈卡住，须沿 -Y 落位。", "-Z": "丁字暗榫受背壁阻挡，须沿 -Y 落位。" },
        build: () => {
          const hsSlope = CSG.halfSpace(1, 0.55, 0, 0.17);
          const wedge = CSG.box(-0.16, 0.5, -0.6, 0.6, 0.16, 0.5).intersect(hsSlope);
          const tHead = CSG.box(-0.26, -0.04, -0.42, 0.6, -0.22, 0.06);
          const tNeck = CSG.box(-0.14, 0.5, -0.42, 0.6, 0.06, 0.16);
          return CSG.box(0.5, 2.2, -0.6, 0.6, 0.16, 0.5).union(wedge).union(tNeck).union(tHead);
        } },
    ],
  },
  kongming6: {
    id: "kongming6", name: "六柱孔明锁", en: "Six-Piece Kongming Lock", era: "春秋 · 汉末三国", origin: "鲁班锁六柱互锁经典",
    traits: ["六柱正交", "无钉无胶", "唯一拆装序列"], apps: "斗拱互承缩微、益智三维锁具、木构精密互锁机构",
    desc: "六根方柱按三向正交剔出精密缺口，合拢后内部满嵌。唯有按既定先后与轴向逐级解锁，锁心柱须最后插入。",
    schematic: `<svg viewBox="0 0 280 76"><rect x="20" y="30" width="88" height="16" fill="none" stroke="currentColor"/><rect x="56" y="10" width="16" height="56" fill="rgba(184,124,42,.28)" stroke="currentColor"/><text x="118" y="28" font-size="10">Z1 → X1 → Y2 → Z2 → Y1 → X2</text></svg>`,
    parts: [
      { id: "Z1", name: "一号托盘立柱", role: "Z 向基柱 · 首位基准", grain: "z", explodeVec: [0, 0, 1.35], puzzleDir: "-Z", staging: [0, 0, 2.7], requires: [],
        wrong: { "+Z": "方向相反，一号柱须沿 -Z 推入。", "+X": "请沿 -Z 将一号托盘立柱推入核心。", "-X": "请沿 -Z 将一号托盘立柱推入核心。", "+Y": "请沿 -Z 将一号托盘立柱推入核心。", "-Y": "请沿 -Z 将一号托盘立柱推入核心。" } },
      { id: "X1", name: "二号横梁舌榫", role: "X 向舌榫 · 扣合一号柱", grain: "x", explodeVec: [1.55, 0, 0], puzzleDir: "+X", staging: [-2.7, 0, 0], requires: ["Z1"],
        prereq: "请先沿 -Z 装入一号托盘立柱，再推入横梁舌榫。",
        wrong: { "-X": "方向相反，横梁须沿 +X 滑入。", "+Y": "被一号柱肩壁阻挡，须沿 +X 滑入。", "-Y": "被一号柱肩壁阻挡，须沿 +X 滑入。", "+Z": "被一号柱横肩阻挡，须沿 +X 嵌合。", "-Z": "被一号柱横肩阻挡，须沿 +X 嵌合。" } },
      { id: "Y2", name: "三号侧偏立柱", role: "Y 向偏柱 · 锁住横梁", grain: "y", explodeVec: [0, 0, -1.55], puzzleDir: "-Z", staging: [2.55, 0, 1.35], requires: ["Z1", "X1"],
        prereq: "若先装侧偏立柱，会挡住横梁通道，请先装入二号横梁舌榫。",
        wrong: { "+Z": "方向相反，侧偏立柱须沿 -Z 落位。", "+X": "被横梁与基柱交错槽壁卡住，须沿 -Z 推入。", "-X": "被横梁与基柱交错槽壁卡住，须沿 -Z 推入。", "+Y": "被横梁上肩阻挡，须沿 -Z 滑入。", "-Y": "被基柱下肩阻挡，须沿 -Z 滑入。" } },
      { id: "Z2", name: "四号对侧立柱", role: "Z 向对柱 · 围合锁腔", grain: "z", explodeVec: [0, 1.55, 0], puzzleDir: "-Y", staging: [0, 2.7, 0], requires: ["Z1", "X1", "Y2"],
        prereq: "请先装入三号侧偏立柱，再压入对侧立柱。",
        wrong: { "+Y": "方向相反，对侧立柱须沿 -Y 压入。", "+X": "被前序柱体凸肩阻挡，须沿 -Y 落位。", "-X": "被横梁内壁阻挡，须沿 -Y 压入。", "+Z": "被侧偏立柱阻挡，须沿 -Y 压入。", "-Z": "被侧偏立柱阻挡，须沿 -Y 压入。" } },
      { id: "Y1", name: "五号Y形锁柱", role: "Y 向锁柱 · 留出钥匙孔道", grain: "y", explodeVec: [0, 0, 1.55], puzzleDir: "-Z", staging: [0, -2.55, 1.35], requires: ["Z1", "X1", "Y2", "Z2"],
        prereq: "请先装入四号对侧立柱，再落入 Y 形锁柱。",
        wrong: { "+Z": "方向相反，Y 形锁柱须沿 -Z 落入。", "+X": "被已装柱体阻挡，须沿 -Z 落入。", "-X": "被已装柱体阻挡，须沿 -Z 落入。", "+Y": "被对侧立柱阻挡，须沿 -Z 落入。", "-Y": "被对侧立柱阻挡，须沿 -Z 落入。" } },
      { id: "X2", name: "六号锁心钥匙", role: "终极锁销 · 最后穿入", grain: "x", explodeVec: [-1.7, 0, 0], puzzleDir: "+X", staging: [-2.9, 0, 1.45], requires: ["Z1", "X1", "Y2", "Z2", "Y1"],
        prereq: "锁心钥匙若提前插入，将阻断其余立柱落位，请最后穿入。",
        wrong: { "-X": "方向相反，锁心钥匙须沿 +X 穿入。", "+Y": "被外围柱体锁壁卡住，唯有沿 +X 穿芯。", "-Y": "被槽肩阻挡，唯有沿 +X 穿芯。", "+Z": "被立柱阻挡，唯有沿 +X 穿芯。", "-Z": "被立柱阻挡，唯有沿 +X 穿芯。" } },
    ],
  },
};

const DIR_VECTORS = {
  "+X": new THREE.Vector3(1, 0, 0), "-X": new THREE.Vector3(-1, 0, 0),
  "+Y": new THREE.Vector3(0, 1, 0), "-Y": new THREE.Vector3(0, -1, 0),
  "+Z": new THREE.Vector3(0, 0, 1), "-Z": new THREE.Vector3(0, 0, -1),
};

const canvas = document.getElementById("webgl-canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xede4d4);
const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(4.6, 3.4, 5.2);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 2;
controls.maxDistance = 16;
controls.maxPolarAngle = Math.PI * 0.495;

const hemiLight = new THREE.HemisphereLight(0xfff7ea, 0xcab99f, 0.92);
scene.add(hemiLight);
const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
keyLight.position.set(5.5, 8.2, 6.2);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 26;
keyLight.shadow.camera.left = keyLight.shadow.camera.bottom = -5.5;
keyLight.shadow.camera.right = keyLight.shadow.camera.top = 5.5;
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight(0xffdca8, 0.72);
rimLight.position.set(-5.8, 4.2, -5);
scene.add(rimLight);
const sweepLight = new THREE.PointLight(0xffd288, 0, 12);
sweepLight.position.set(0, 2.6, 2.2);
scene.add(sweepLight);

const floorPlane = new THREE.Mesh(new THREE.CircleGeometry(14, 64), new THREE.ShadowMaterial({ opacity: 0.16 }));
floorPlane.rotation.x = -Math.PI / 2;
floorPlane.position.y = -2.28;
floorPlane.receiveShadow = true;
scene.add(floorPlane);
const plinthMesh = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.85, 0.24, 64), new THREE.MeshStandardMaterial({ color: 0xe1d5c2, roughness: 0.76, metalness: 0.05 }));
plinthMesh.position.y = -2.4;
plinthMesh.receiveShadow = true;
scene.add(plinthMesh);
const brassRing = new THREE.Mesh(new THREE.TorusGeometry(2.66, 0.022, 16, 72), new THREE.MeshStandardMaterial({ color: 0xc29349, roughness: 0.32, metalness: 0.78 }));
brassRing.rotation.x = Math.PI / 2;
brassRing.position.y = -2.28;
scene.add(brassRing);

const jointRoot = new THREE.Group();
scene.add(jointRoot);
const guideGroup = new THREE.Group();
jointRoot.add(guideGroup);
const arrowGroup = new THREE.Group();
jointRoot.add(arrowGroup);

const xrayMat = new THREE.MeshPhysicalMaterial({
  color: 0xe5993b, emissive: 0x452205, emissiveIntensity: 0.25,
  transparent: true, opacity: 0.28, roughness: 0.14, metalness: 0.02,
  depthWrite: false, side: THREE.DoubleSide,
});

const state = {
  jointId: "dovetail", woodId: "huanghuali", theme: "warm", mode: "explore",
  explode: 0, autoExplodeAnim: null, showGuides: true, xray: false, autoRotate: true,
  selectedPartId: null, hiddenParts: new Set(), isolatedPartId: null, camAnim: null,
  puzzle: { installed: new Set(), moves: 0, blocked: 0, startTime: 0, elapsedSec: 0, timerId: null, hintPartId: null, autoSolving: false, solved: false },
  sweepAnim: 0, shake: null, pushAnim: null, flash: null, puzzleScatter: 0, puzzleScatterT0: 0,
};

let activeParts = [];
const geomCache = {};
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function getPartGeometry(jointId, part, seed) {
  const key = `${jointId}:${part.id}`;
  if (geomCache[key]) return geomCache[key];
  let geom;
  if (jointId === "kongming6") {
    geom = voxelsToBufferGeometry(KONGMING_VOXELS[part.id], 0.42, [-2.5 * 0.42, -2.5 * 0.42, -2.5 * 0.42], part.grain, [0, 0, 0], seed);
  } else {
    geom = csgToBufferGeometry(part.build(), part.grain, part.centerHint || [0, 0, 0], seed);
  }
  geomCache[key] = geom;
  return geom;
}

function currentJoint() { return JOINTS[state.jointId]; }

function makePartObject(joint, part, index) {
  const geom = getPartGeometry(joint.id, part, index + 1);
  const wood = generateWoodTextures(state.woodId);
  const mesh = new THREE.Mesh(geom, [wood.side.mat.clone(), wood.end.mat.clone()]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.partId = part.id;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geom, 28), new THREE.LineBasicMaterial({ color: 0x5a3418, transparent: true, opacity: 0 }));
  const group = new THREE.Group();
  group.add(mesh); group.add(edges);
  group.userData.partId = part.id;
  return { spec: part, group, mesh, edges, home: new THREE.Vector3(), assembled: true };
}

function clearJointScene() {
  for (const p of activeParts) jointRoot.remove(p.group);
  activeParts = [];
  guideGroup.clear();
  arrowGroup.clear();
}

function rebuildGuides() {
  guideGroup.clear();
  if (!state.showGuides) return;
  const mat = new THREE.LineDashedMaterial({ color: 0xb07a32, dashSize: 0.12, gapSize: 0.08, transparent: true, opacity: 0.7 });
  for (const part of activeParts) {
    const dir = new THREE.Vector3().fromArray(part.spec.explodeVec).normalize();
    const pts = [dir.clone().multiplyScalar(-0.2), dir.clone().multiplyScalar(2.4)];
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(g, mat);
    line.computeLineDistances();
    guideGroup.add(line);
  }
}

function applyExplode(t) {
  const k = t / 100;
  for (const part of activeParts) {
    if (state.mode === "puzzle" && !state.puzzle.installed.has(part.spec.id) && !state.puzzle.solved) continue;
    const v = part.spec.explodeVec;
    part.group.position.set(v[0] * k, v[1] * k, v[2] * k);
  }
}

function applyMaterials() {
  const wood = generateWoodTextures(state.woodId);
  for (const part of activeParts) {
    const hidden = state.hiddenParts.has(part.spec.id) || (state.isolatedPartId && state.isolatedPartId !== part.spec.id);
    part.group.visible = !hidden;
    if (state.xray) {
      part.mesh.material = xrayMat.clone();
      part.edges.material.opacity = 0.9;
      part.edges.material.color.set(0xf0c27a);
    } else {
      part.mesh.material = [wood.side.mat.clone(), wood.end.mat.clone()];
      const selected = state.selectedPartId === part.spec.id || state.puzzle.hintPartId === part.spec.id;
      part.edges.material.opacity = selected ? 0.95 : 0.0;
      part.edges.material.color.set(selected ? 0xc45a22 : 0x5a3418);
    }
  }
  rebuildPuzzleArrows();
}

function loadJoint(jointId) {
  state.jointId = jointId;
  state.selectedPartId = null;
  state.hiddenParts = new Set();
  state.isolatedPartId = null;
  clearJointScene();
  const joint = currentJoint();
  joint.parts.forEach((part, i) => {
    const obj = makePartObject(joint, part, i);
    jointRoot.add(obj.group);
    activeParts.push(obj);
  });
  if (state.mode === "puzzle") startPuzzle(false);
  else applyExplode(state.explode);
  applyMaterials();
  rebuildGuides();
  refreshUI();
  if (state.mode === "explore") setFeedback(WORKSHOP_NOTES[jointId] || "点击任意三维木件或列表，可单独高亮。Shift 隐藏，Alt 孤立。");
}

function setTheme(theme) {
  state.theme = theme;
  document.documentElement.dataset.theme = theme === "museum" ? "museum" : "warm";
  document.getElementById("theme-label").textContent = theme === "museum" ? "深邃博物馆" : "暖光展厅";
  if (theme === "museum") {
    scene.background = new THREE.Color(0x121114);
    hemiLight.color.set(0xd8c4a4); hemiLight.groundColor.set(0x1a1410); hemiLight.intensity = 0.45;
    keyLight.intensity = 1.35; keyLight.color.set(0xffe2b0);
    plinthMesh.material.color.set(0x2a2420);
  } else {
    scene.background = new THREE.Color(0xede4d4);
    hemiLight.color.set(0xfff7ea); hemiLight.groundColor.set(0xcab99f); hemiLight.intensity = 0.92;
    keyLight.intensity = 1.85; keyLight.color.set(0xfff1dc);
    plinthMesh.material.color.set(0xe1d5c2);
  }
}

function cameraPresetPosition(preset) {
  const puzzle = state.mode === "puzzle";
  const map = {
    iso: puzzle ? new THREE.Vector3(8.2, 5.6, 9.0) : new THREE.Vector3(4.6, 3.4, 5.2),
    front: puzzle ? new THREE.Vector3(0, 0.7, 11.2) : new THREE.Vector3(0, 0.35, 7.2),
    side: puzzle ? new THREE.Vector3(11.2, 0.7, 0) : new THREE.Vector3(7.2, 0.35, 0),
    top: puzzle ? new THREE.Vector3(0.01, 11.4, 0.01) : new THREE.Vector3(0.01, 7.4, 0.01),
    detail: new THREE.Vector3(1.7, 1.15, 1.9),
  };
  return map[preset] || map.iso;
}

function animateCamera(preset) {
  state.camAnim = { from: camera.position.clone(), to: cameraPresetPosition(preset), t0: performance.now(), dur: 720 };
  document.querySelectorAll("[data-cam]").forEach((b) => b.classList.toggle("active", b.dataset.cam === preset));
}

function formatTime(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function refreshUI() {
  const joint = currentJoint();
  document.getElementById("badge-joint-name").textContent = joint.name;
  document.getElementById("ich-era-tag").textContent = joint.era;
  document.getElementById("ich-title").textContent = `${joint.name} · ${joint.en}`;
  document.getElementById("ich-origin").textContent = joint.origin;
  document.getElementById("ich-schematic").innerHTML = joint.schematic;
  document.getElementById("ich-traits").innerHTML = joint.traits.map((t) => `<span>${t}</span>`).join("");
  document.getElementById("ich-desc").textContent = joint.desc;
  document.getElementById("ich-apps").textContent = joint.apps;
  document.getElementById("explode-pct").textContent = `${Math.round(state.explode)}%`;
  document.getElementById("explode-slider").value = String(Math.round(state.explode));
  document.getElementById("btn-auto-explode").textContent = state.explode < 50 ? "自动拆解" : "自动合拢";
  document.querySelectorAll("[data-joint]").forEach((b) => b.classList.toggle("active", b.dataset.joint === state.jointId));
  document.querySelectorAll("[data-wood]").forEach((b) => b.classList.toggle("active", b.dataset.wood === state.woodId));
  document.getElementById("btn-mode-explore").classList.toggle("active", state.mode === "explore");
  document.getElementById("btn-mode-puzzle").classList.toggle("active", state.mode === "puzzle");
  document.getElementById("explore-panel").classList.toggle("hidden", state.mode !== "explore");
  document.getElementById("puzzle-panel").classList.toggle("hidden", state.mode !== "puzzle");
  document.getElementById("btn-xray").setAttribute("aria-pressed", String(state.xray));
  document.getElementById("btn-xray").classList.toggle("active", state.xray);
  document.getElementById("btn-guides").setAttribute("aria-pressed", String(state.showGuides));
  document.getElementById("btn-guides").classList.toggle("active", state.showGuides);
  document.getElementById("btn-autorotate").classList.toggle("active", state.autoRotate);

  const exploreList = document.getElementById("explore-piece-list");
  exploreList.innerHTML = joint.parts.map((p) => {
    const hidden = state.hiddenParts.has(p.id);
    return `<button type="button" class="piece-item${state.selectedPartId === p.id ? " active" : ""}" data-part="${p.id}"><b>${p.name}</b><span>${p.role}</span><i>${hidden ? "已隐藏" : "显影"}</i></button>`;
  }).join("");

  const puzzleList = document.getElementById("puzzle-piece-list");
  puzzleList.innerHTML = joint.parts.map((p) => {
    const done = state.puzzle.installed.has(p.id);
    return `<button type="button" class="piece-item${state.selectedPartId === p.id ? " active" : ""}${done ? " done" : ""}" data-part="${p.id}"><b>${p.name}</b><span>${done ? "已落位" : "待装 · " + p.puzzleDir}</span></button>`;
  }).join("");

  document.getElementById("stat-installed").textContent = `${state.puzzle.installed.size}/${joint.parts.length}`;
  document.getElementById("stat-moves").textContent = String(state.puzzle.moves);
  document.getElementById("stat-blocked").textContent = String(state.puzzle.blocked);
  document.getElementById("stat-time").textContent = formatTime(state.puzzle.elapsedSec);
  document.getElementById("selected-piece-tag").textContent = state.selectedPartId ? (joint.parts.find((p) => p.id === state.selectedPartId)?.name || state.selectedPartId) : "未选中";
  document.getElementById("puzzle-step-badge").textContent = `第 ${Math.min(state.puzzle.installed.size + 1, joint.parts.length)} 步`;
}

function nextLegalPart() {
  return currentJoint().parts.find((p) => !state.puzzle.installed.has(p.id) && p.requires.every((r) => state.puzzle.installed.has(r)));
}

function setFeedback(text, kind = "") {
  const el = document.getElementById(state.mode === "puzzle" ? "puzzle-feedback" : "explore-info-box");
  el.textContent = text;
  el.dataset.kind = kind;
}

function placePuzzleParts() {
  const k = state.puzzleScatter;
  for (const part of activeParts) {
    if (state.puzzle.installed.has(part.spec.id) || state.puzzle.solved) {
      part.group.position.set(0, 0, 0);
      continue;
    }
    const s = part.spec.staging;
    part.group.position.set(s[0] * k, s[1] * k, s[2] * k);
  }
  rebuildPuzzleArrows();
}

function rebuildPuzzleArrows() {
  arrowGroup.clear();
  if (state.mode !== "puzzle" || state.puzzle.solved) return;
  const part = activeParts.find((p) => p.spec.id === state.selectedPartId);
  if (!part || state.puzzle.installed.has(part.spec.id)) return;
  const origin = part.group.position.clone();
  const hintDir = state.puzzle.hintPartId === part.spec.id ? part.spec.puzzleDir : null;
  for (const [dir, vec] of Object.entries(DIR_VECTORS)) {
    const color = dir === hintDir ? 0x2f9d5c : 0xc29349;
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.25, emissive: color, emissiveIntensity: dir === hintDir ? 0.45 : 0.12 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 10), mat);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 12), mat);
    const g = new THREE.Group();
    shaft.position.y = 0.25;
    head.position.y = 0.61;
    g.add(shaft); g.add(head);
    g.position.copy(origin).add(vec.clone().multiplyScalar(1.05));
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vec);
    g.userData.dir = dir;
    shaft.userData.dir = dir;
    head.userData.dir = dir;
    arrowGroup.add(g);
  }
}

function startPuzzle(resetTimer = true) {
  state.mode = "puzzle";
  state.explode = 0;
  state.puzzle.installed = new Set();
  state.puzzle.moves = 0;
  state.puzzle.blocked = 0;
  state.puzzle.solved = false;
  state.puzzle.hintPartId = null;
  state.puzzle.autoSolving = false;
  state.puzzleScatter = 0;
  state.puzzleScatterT0 = performance.now();
  state.pushAnim = null;
  if (resetTimer) {
    state.puzzle.elapsedSec = 0;
    state.puzzle.startTime = performance.now();
  }
  if (state.puzzle.timerId) clearInterval(state.puzzle.timerId);
  state.puzzle.timerId = setInterval(() => {
    if (state.mode !== "puzzle" || state.puzzle.solved) return;
    state.puzzle.elapsedSec = Math.floor((performance.now() - state.puzzle.startTime) / 1000);
    document.getElementById("stat-time").textContent = formatTime(state.puzzle.elapsedSec);
  }, 250);
  placePuzzleParts();
  applyMaterials();
  refreshUI();
  animateCamera("iso");
  setFeedback("请从待装队列选择基准构件，再沿合法轴向推入装配核心。");
}

function rejectMove(part, reason) {
  state.puzzle.blocked += 1;
  state.puzzle.moves += 1;
  audio.knock();
  state.shake = { id: part.spec.id, t: 0 };
  part.edges.material.opacity = 1;
  part.edges.material.color.set(0xd23a2f);
  state.flash = { id: part.spec.id, t: 0 };
  setFeedback(reason, "warn");
  refreshUI();
}

function tryPush(dir, fromAuto = false) {
  if (state.mode !== "puzzle" || state.puzzle.solved) return;
  if (state.puzzle.autoSolving && !fromAuto) return;
  const part = activeParts.find((p) => p.spec.id === state.selectedPartId);
  if (!part) { setFeedback("请先选择一件待装构件。", "warn"); return; }
  if (state.puzzle.installed.has(part.spec.id)) { setFeedback("该构件已经落位。"); return; }
  const missing = part.spec.requires.filter((r) => !state.puzzle.installed.has(r));
  if (missing.length) {
    const names = missing.map((id) => currentJoint().parts.find((p) => p.id === id)?.name || id).join("、");
    rejectMove(part, part.spec.prereq || `被前序构件阻挡：须先装入 ${names}。`);
    return;
  }
  if (dir !== part.spec.puzzleDir) {
    rejectMove(part, part.spec.wrong?.[dir] || `轴向错误，须沿 ${part.spec.puzzleDir} 推入。`);
    return;
  }
  state.puzzle.moves += 1;
  state.puzzle.installed.add(part.spec.id);
  state.pushAnim = { id: part.spec.id, from: part.group.position.clone(), t: 0 };
  audio.seat();
  setFeedback(`${part.spec.name} 已沿 ${dir} 严丝合缝落位。`, "ok");
  if (state.puzzle.installed.size === currentJoint().parts.length) finishPuzzle();
  applyMaterials();
  refreshUI();
  rebuildPuzzleArrows();
}

function finishPuzzle() {
  state.puzzle.solved = true;
  audio.victory();
  state.sweepAnim = 1;
  document.getElementById("vic-moves").textContent = String(state.puzzle.moves);
  document.getElementById("vic-blocked").textContent = String(state.puzzle.blocked);
  document.getElementById("vic-time").textContent = formatTime(state.puzzle.elapsedSec);
  document.getElementById("victory-dialog").showModal();
}

function showHint() {
  const next = nextLegalPart();
  if (!next) { setFeedback("全部构件均已落位。", "ok"); return; }
  state.puzzle.hintPartId = next.id;
  state.selectedPartId = next.id;
  setFeedback(`下一步：选中「${next.name}」，沿 ${next.puzzleDir} 推入。`, "ok");
  applyMaterials();
  refreshUI();
}

async function autoSolve() {
  if (state.mode !== "puzzle") startPuzzle(true);
  state.puzzle.autoSolving = true;
  const order = currentJoint().parts;
  for (const spec of order) {
    if (state.puzzle.installed.has(spec.id)) continue;
    state.selectedPartId = spec.id;
    refreshUI();
    await new Promise((r) => setTimeout(r, 420));
    tryPush(spec.puzzleDir, true);
    await new Promise((r) => setTimeout(r, 280));
  }
  state.puzzle.autoSolving = false;
}

function buildStaticSelectors() {
  document.getElementById("joint-tabs").innerHTML = Object.values(JOINTS).map((j) => `<button type="button" class="joint-tab" data-joint="${j.id}">${j.name}</button>`).join("");
  document.getElementById("wood-grid").innerHTML = Object.values(WOODS).map((w) => `<button type="button" class="wood-card" data-wood="${w.id}"><i style="background:${w.swatch}"></i><b>${w.name}</b><span>${w.sub}</span></button>`).join("");
}

function bindUI() {
  document.getElementById("joint-tabs").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-joint]");
    if (btn) loadJoint(btn.dataset.joint);
  });
  document.getElementById("wood-grid").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-wood]");
    if (!btn) return;
    state.woodId = btn.dataset.wood;
    generateWoodTextures(state.woodId);
    applyMaterials();
    refreshUI();
  });
  document.getElementById("btn-mode-explore").onclick = () => {
    state.mode = "explore";
    if (state.puzzle.timerId) clearInterval(state.puzzle.timerId);
    applyExplode(state.explode);
    applyMaterials();
    refreshUI();
    animateCamera("iso");
  };
  document.getElementById("btn-mode-puzzle").onclick = () => startPuzzle(true);
  document.getElementById("btn-theme").onclick = () => setTheme(state.theme === "warm" ? "museum" : "warm");
  document.getElementById("btn-sound").onclick = () => {
    audio.enabled = !audio.enabled;
    document.getElementById("sound-label").textContent = audio.enabled ? "木音开" : "木音关";
  };
  document.getElementById("explode-slider").oninput = (e) => {
    state.explode = Number(e.target.value);
    state.autoExplodeAnim = null;
    if (state.mode === "explore") applyExplode(state.explode);
    refreshUI();
  };
  document.getElementById("btn-auto-explode").onclick = () => {
    const target = state.explode < 50 ? 100 : 0;
    state.autoExplodeAnim = { target, from: state.explode, t0: performance.now(), dur: 1800 };
    document.getElementById("btn-auto-explode").textContent = target === 100 ? "自动合拢" : "自动拆解";
  };
  document.getElementById("btn-guides").onclick = () => { state.showGuides = !state.showGuides; rebuildGuides(); refreshUI(); };
  document.getElementById("btn-xray").onclick = () => { state.xray = !state.xray; applyMaterials(); refreshUI(); };
  document.getElementById("btn-autorotate").onclick = () => { state.autoRotate = !state.autoRotate; refreshUI(); };
  document.getElementById("camera-presets").onclick = (e) => {
    const btn = e.target.closest("[data-cam]");
    if (btn) animateCamera(btn.dataset.cam);
  };
  document.getElementById("explore-piece-list").onclick = (e) => {
    const btn = e.target.closest("[data-part]");
    if (!btn) return;
    state.selectedPartId = btn.dataset.part;
    applyMaterials(); refreshUI();
  };
  document.getElementById("puzzle-piece-list").onclick = (e) => {
    const btn = e.target.closest("[data-part]");
    if (!btn) return;
    state.selectedPartId = btn.dataset.part;
    applyMaterials(); refreshUI();
  };
  document.getElementById("btn-show-all").onclick = () => {
    state.hiddenParts.clear(); state.isolatedPartId = null; applyMaterials(); refreshUI();
  };
  document.getElementById("axis-pad").onclick = (e) => {
    const btn = e.target.closest("[data-dir]");
    if (btn) tryPush(btn.dataset.dir);
  };
  document.getElementById("btn-hint").onclick = showHint;
  document.getElementById("btn-auto-solve").onclick = () => autoSolve();
  document.getElementById("btn-reset-puzzle").onclick = () => startPuzzle(true);
  document.getElementById("btn-vic-retry").onclick = () => { document.getElementById("victory-dialog").close(); startPuzzle(true); };
  document.getElementById("btn-vic-replay").onclick = () => { document.getElementById("victory-dialog").close(); startPuzzle(true); autoSolve(); };

  canvas.addEventListener("pointerdown", (ev) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const arrowHits = raycaster.intersectObjects(arrowGroup.children, true);
    if (arrowHits.length && state.mode === "puzzle") {
      const dir = arrowHits[0].object.userData.dir || arrowHits[0].object.parent?.userData.dir;
      if (dir) { tryPush(dir); return; }
    }
    const hits = raycaster.intersectObjects(activeParts.map((p) => p.mesh), false);
    if (!hits.length) return;
    const id = hits[0].object.userData.partId;
    state.selectedPartId = id;
    if (state.mode === "explore" && ev.shiftKey) {
      if (state.hiddenParts.has(id)) state.hiddenParts.delete(id); else state.hiddenParts.add(id);
    } else if (state.mode === "explore" && ev.altKey) {
      state.isolatedPartId = state.isolatedPartId === id ? null : id;
    }
    applyMaterials(); refreshUI();
  });
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener("resize", onResize);

let lastT = performance.now();
function animate(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (state.autoRotate && state.mode === "explore" && state.explode < 8) jointRoot.rotation.y += dt * 0.18;
  if (state.autoExplodeAnim) {
    const a = state.autoExplodeAnim;
    const k = Math.min(1, (now - a.t0) / a.dur);
    const e = 1 - (1 - k) ** 3;
    state.explode = a.from + (a.target - a.from) * e;
    if (state.mode === "explore") applyExplode(state.explode);
    document.getElementById("explode-slider").value = String(Math.round(state.explode));
    document.getElementById("explode-pct").textContent = `${Math.round(state.explode)}%`;
    if (k >= 1) {
      state.explode = a.target;
      state.autoExplodeAnim = null;
      document.getElementById("btn-auto-explode").textContent = state.explode < 50 ? "自动拆解" : "自动合拢";
    }
  }
  if (state.camAnim) {
    const k = Math.min(1, (now - state.camAnim.t0) / state.camAnim.dur);
    const e = 1 - (1 - k) ** 3;
    camera.position.lerpVectors(state.camAnim.from, state.camAnim.to, e);
    if (k >= 1) state.camAnim = null;
  }
  if (state.mode === "puzzle" && state.puzzleScatter < 1) {
    const k = Math.min(1, (now - (state.puzzleScatterT0 || now)) / 780);
    state.puzzleScatter = 1 - (1 - k) ** 3;
    placePuzzleParts();
  }
  if (state.pushAnim) {
    state.pushAnim.t = Math.min(1, state.pushAnim.t + dt * 3.4);
    const part = activeParts.find((p) => p.spec.id === state.pushAnim.id);
    if (part) {
      const k = 1 - (1 - state.pushAnim.t) ** 3;
      part.group.position.lerpVectors(state.pushAnim.from, new THREE.Vector3(), k);
    }
    if (state.pushAnim.t >= 1) { state.pushAnim = null; placePuzzlePartsIfNeeded(); }
  }
  if (state.shake) {
    state.shake.t += dt;
    const part = activeParts.find((p) => p.spec.id === state.shake.id);
    if (part) {
      const a = Math.sin(state.shake.t * 42) * 0.045 * Math.max(0, 1 - state.shake.t * 3);
      part.group.position.x += a;
    }
    if (state.shake.t > 0.34) { state.shake = null; placePuzzlePartsIfNeeded(); }
  }
  if (state.flash) {
    state.flash.t += dt;
    const part = activeParts.find((p) => p.spec.id === state.flash.id);
    if (part && part.mesh.material && !Array.isArray(part.mesh.material) && part.mesh.material.emissive) {
      part.mesh.material.emissive.setHex(0x8a1c16);
      part.mesh.material.emissiveIntensity = Math.max(0, 0.85 - state.flash.t * 2.4);
    } else if (part && Array.isArray(part.mesh.material)) {
      for (const m of part.mesh.material) {
        if (m.emissive) {
          m.emissive.setHex(0x8a1c16);
          m.emissiveIntensity = Math.max(0, 0.85 - state.flash.t * 2.4);
        }
      }
    }
    if (state.flash.t > 0.36) {
      state.flash = null;
      applyMaterials();
    }
  }
  if (state.sweepAnim > 0) {
    state.sweepAnim = Math.max(0, state.sweepAnim - dt * 0.65);
    const angle = (1 - state.sweepAnim) * Math.PI * 2;
    sweepLight.position.set(Math.cos(angle) * 2.8, 1.4, Math.sin(angle) * 2.8);
    sweepLight.intensity = Math.sin(state.sweepAnim * Math.PI) * 5.2;
  } else sweepLight.intensity = 0;
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
function placePuzzlePartsIfNeeded() {
  if (state.mode === "puzzle") placePuzzleParts();
  else applyExplode(state.explode);
}

buildStaticSelectors();
bindUI();
setTheme("warm");
for (const id of Object.keys(WOODS)) generateWoodTextures(id);
loadJoint("dovetail");
requestAnimationFrame(animate);

window.__mortiseCraft = {
  getState: () => ({
    jointId: state.jointId,
    woodId: state.woodId,
    theme: state.theme,
    mode: state.mode,
    explode: state.explode,
    xray: state.xray,
    showGuides: state.showGuides,
    partsCount: activeParts.length,
    installed: Array.from(state.puzzle.installed),
    moves: state.puzzle.moves,
    blocked: state.puzzle.blocked,
    solved: state.puzzle.solved,
    woodTexSizes: Object.fromEntries(Object.keys(WOODS).map((k) => [k, woodCache[k]?.texSize || 0])),
  }),
};
