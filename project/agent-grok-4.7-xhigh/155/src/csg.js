/** Compact BSP CSG for watertight mortise/tenon solids. */

const EPS = 1e-5;

export class V3 {
  constructor(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
  }
  clone() { return new V3(this.x, this.y, this.z); }
  neg() { return new V3(-this.x, -this.y, -this.z); }
  add(a) { return new V3(this.x + a.x, this.y + a.y, this.z + a.z); }
  sub(a) { return new V3(this.x - a.x, this.y - a.y, this.z - a.z); }
  mul(s) { return new V3(this.x * s, this.y * s, this.z * s); }
  dot(a) { return this.x * a.x + this.y * a.y + this.z * a.z; }
  lerp(a, t) { return this.add(a.sub(this).mul(t)); }
  cross(a) {
    return new V3(
      this.y * a.z - this.z * a.y,
      this.z * a.x - this.x * a.z,
      this.x * a.y - this.y * a.x
    );
  }
  unit() {
    const l = Math.hypot(this.x, this.y, this.z) || 1;
    return this.mul(1 / l);
  }
}

class Plane {
  constructor(normal, w) {
    this.normal = normal;
    this.w = w;
  }
  clone() { return new Plane(this.normal.clone(), this.w); }
  flip() {
    this.normal = this.normal.neg();
    this.w = -this.w;
  }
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
      case FRONT:
        front.push(polygon);
        break;
      case BACK:
        back.push(polygon);
        break;
      default: {
        const f = [];
        const b = [];
        for (let i = 0; i < polygon.vertices.length; i++) {
          const j = (i + 1) % polygon.vertices.length;
          const ti = types[i];
          const tj = types[j];
          const vi = polygon.vertices[i];
          const vj = polygon.vertices[j];
          if (ti !== BACK) f.push(vi);
          if (ti !== FRONT) b.push(ti !== BACK ? vi.clone() : vi);
          if ((ti | tj) === SPANNING) {
            const t = (this.w - this.normal.dot(vi)) / this.normal.dot(vj.sub(vi));
            const v = vi.lerp(vj, t);
            f.push(v);
            b.push(v.clone());
          }
        }
        if (f.length >= 3) front.push(new Polygon(f, polygon.shared));
        if (b.length >= 3) back.push(new Polygon(b, polygon.shared));
      }
    }
  }
}

class Polygon {
  constructor(vertices, shared = 0) {
    this.vertices = vertices;
    this.shared = shared;
    this.plane = Plane.fromPoints(vertices[0], vertices[1], vertices[2]);
  }
  clone() {
    return new Polygon(this.vertices.map((v) => v.clone()), this.shared);
  }
  flip() {
    this.vertices.reverse();
    this.plane.flip();
  }
}

class Node {
  constructor(polygons) {
    this.plane = null;
    this.front = null;
    this.back = null;
    this.polygons = [];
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
    const tmp = this.front;
    this.front = this.back;
    this.back = tmp;
  }
  clipPolygons(polygons) {
    if (!this.plane) return polygons.slice();
    let front = [];
    let back = [];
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
    const front = [];
    const back = [];
    for (const p of polygons) {
      this.plane.splitPolygon(p, this.polygons, this.polygons, front, back);
    }
    if (front.length) {
      if (!this.front) this.front = new Node();
      this.front.build(front);
    }
    if (back.length) {
      if (!this.back) this.back = new Node();
      this.back.build(back);
    }
  }
}

export class CSG {
  constructor(polygons = []) {
    this.polygons = polygons;
  }
  clone() {
    return new CSG(this.polygons.map((p) => p.clone()));
  }
  union(other) {
    const a = new Node(this.clone().polygons);
    const b = new Node(other.clone().polygons);
    a.clipTo(b);
    b.clipTo(a);
    b.invert();
    b.clipTo(a);
    b.invert();
    a.build(b.allPolygons());
    return new CSG(a.allPolygons());
  }
  subtract(other) {
    const a = new Node(this.clone().polygons);
    const b = new Node(other.clone().polygons);
    a.invert();
    a.clipTo(b);
    b.clipTo(a);
    b.invert();
    b.clipTo(a);
    b.invert();
    a.build(b.allPolygons());
    a.invert();
    return new CSG(a.allPolygons());
  }
  intersect(other) {
    const a = new Node(this.clone().polygons);
    const b = new Node(other.clone().polygons);
    a.invert();
    b.clipTo(a);
    b.invert();
    a.clipTo(b);
    b.clipTo(a);
    a.build(b.allPolygons());
    a.invert();
    return new CSG(a.allPolygons());
  }

  static fromPolygons(polygons) {
    return new CSG(polygons);
  }

  static box(x0, x1, y0, y1, z0, z1) {
    const v = [
      [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
      [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
    ].map(([x, y, z]) => new V3(x, y, z));
    const faces = [
      [0, 3, 2, 1],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
    ];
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
      polys.push(new Polygon([
        bottom[i].clone(), bottom[j].clone(), top[j].clone(), top[i].clone(),
      ]));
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
        for (const v of p.vertices) {
          if (Math.abs(n.dot(v) - w) < 1e-4) capPts.push(v);
        }
      }
    }
    const unique = [];
    for (const p of capPts) {
      if (!unique.some((q) => q.sub(p).dot(q.sub(p)) < 1e-8)) unique.push(p);
    }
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

export function csgPolygonCount(csg) {
  return csg.polygons.length;
}
