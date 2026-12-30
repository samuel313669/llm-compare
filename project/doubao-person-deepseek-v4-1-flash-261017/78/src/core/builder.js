// GeoBuilder: accumulates transformed geometries per material and merges them into
// a handful of meshes (few draw calls for a very detailed city).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function normTint(tint, jitter) {
  if (tint == null) return [1, 1, 1];
  if (typeof tint === 'number') return [tint, tint, tint];
  return tint;
}

export class GeoBuilder {
  constructor(materials, opts = {}) {
    this.materials = materials;
    this.buckets = new Map();
    this.defaultAO = opts.ao || null; // { y0, y1, min }
    this.matrix = new THREE.Matrix4();
    this.stack = [];
  }

  // local coordinate frame helpers: push a transform, run fn, pop
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    this.stack.push(this.matrix.clone());
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      new THREE.Vector3(s, s, s),
    );
    this.matrix.multiply(m);
  }
  pop() {
    this.matrix = this.stack.pop() || new THREE.Matrix4();
  }
  withTransform(x, y, z, ry, fn, rx = 0, rz = 0, s = 1) {
    this.push(x, y, z, ry, rx, rz, s);
    try {
      fn();
    } finally {
      this.pop();
    }
  }

  _push(key, g, tint, ao, jitter) {
    const col = normTint(tint, jitter);
    let r = col[0];
    let gg = col[1];
    let b = col[2];
    if (jitter) {
      const j = 1 + (Math.random() - 0.5) * jitter;
      r *= j;
      gg *= j;
      b *= j;
    }
    const pos = g.attributes.position;
    const n = pos.count;
    const colors = new Float32Array(n * 3);
    const aoCfg = ao === false ? null : ao || this.defaultAO;
    if (aoCfg) {
      const { y0, y1, min = 0.72 } = aoCfg;
      const span = Math.max(0.0001, y1 - y0);
      for (let i = 0; i < n; i++) {
        const y = pos.getY(i);
        let k = (y - y0) / span;
        k = k < 0 ? 0 : k > 1 ? 1 : k;
        k = k * k * (3 - 2 * k);
        const f = min + (1 - min) * k;
        colors[i * 3] = r * f;
        colors[i * 3 + 1] = gg * f;
        colors[i * 3 + 2] = b * f;
      }
    } else {
      for (let i = 0; i < n; i++) {
        colors[i * 3] = r;
        colors[i * 3 + 1] = gg;
        colors[i * 3 + 2] = b;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = [];
      this.buckets.set(key, bucket);
    }
    bucket.push(g);
  }

  _prep(geom) {
    let g = geom.index ? geom.toNonIndexed() : geom.clone();
    // keep only common attributes used by our materials
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    }
    if (!g.attributes.uv) {
      const n = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
  }

  // generic: geometry centered at origin (three primitives convention), placed at (x,y,z)
  raw(key, geom, x = 0, y = 0, z = 0, opts = {}) {
    const g = this._prep(geom);
    const { rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, scale, tint, ao, jitter = 0 } = opts;
    const s = scale != null ? scale : 1;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, opts.order || 'YXZ'));
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx * s, sy * s, sz * s));
    m.premultiply(this.matrix);
    g.applyMatrix4(m);
    this._push(key, g, tint, ao, jitter);
  }

  // box with its BOTTOM center at (x, yb, z)
  box(key, w, h, d, x, yb, z, opts = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(0, h / 2, 0);
    this.raw(key, g, x, yb, z, opts);
  }

  // box centered at (x, y, z)
  boxC(key, w, h, d, x, y, z, opts = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (opts.taper) {
      // taper top in x and z
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) > 0) {
          p.setX(i, p.getX(i) * opts.taper);
          p.setZ(i, p.getZ(i) * opts.taper);
        }
      }
      g.computeVertexNormals();
    }
    this.raw(key, g, x, y, z, opts);
  }

  // cylinder with bottom center at (x, yb, z)
  cyl(key, rTop, rBot, h, x, yb, z, opts = {}) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, opts.seg ?? 12, 1, opts.open ?? false, opts.thetaStart ?? 0, opts.thetaLength ?? Math.PI * 2);
    g.translate(0, h / 2, 0);
    this.raw(key, g, x, yb, z, opts);
  }

  cone(key, r, h, x, yb, z, opts = {}) {
    this.cyl(key, 0.0001, r, h, x, yb, z, { seg: opts.seg ?? 10, ...opts });
  }

  // 4-sided pyramid, w = side length across flats at base, bottom at yb
  pyramid(key, w, h, x, yb, z, opts = {}) {
    const g = new THREE.ConeGeometry(w / Math.SQRT2, h, 4, 1);
    g.rotateY(Math.PI / 4);
    g.translate(0, h / 2, 0);
    this.raw(key, g, x, yb, z, opts);
  }

  sphere(key, r, x, y, z, opts = {}) {
    const g = new THREE.SphereGeometry(r, opts.ws ?? 12, opts.hs ?? 8, opts.phiStart ?? 0, opts.phiLength ?? Math.PI * 2, opts.thetaStart ?? 0, opts.thetaLength ?? Math.PI);
    this.raw(key, g, x, y, z, opts);
  }

  torus(key, R, tube, x, y, z, opts = {}) {
    const g = new THREE.TorusGeometry(R, tube, opts.tseg ?? 6, opts.seg ?? 16, opts.arc ?? Math.PI * 2);
    this.raw(key, g, x, y, z, opts);
  }

  // gable roof: ridge runs along local Z; width w across X, height h, depth d along Z; base at yb
  prism(key, w, h, d, x, yb, z, opts = {}) {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0);
    shape.lineTo(w / 2, 0);
    shape.lineTo(0, h);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
    g.translate(0, 0, -d / 2);
    this.raw(key, g, x, yb, z, opts);
  }

  extrude(key, shape, depth, x, y, z, opts = {}) {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: false,
      curveSegments: opts.curveSegments ?? 8,
    });
    g.translate(0, 0, -depth / 2);
    this.raw(key, g, x, y, z, opts);
  }

  lathe(key, points, seg, x, y, z, opts = {}) {
    const pts = points.map((p) => (Array.isArray(p) ? new THREE.Vector2(p[0], p[1]) : p));
    const g = new THREE.LatheGeometry(pts, seg);
    this.raw(key, g, x, y, z, opts);
  }

  // tube along array of [x,y,z] or Vector3
  tube(key, pts, radius, opts = {}) {
    const vecs = pts.map((p) => (Array.isArray(p) ? new THREE.Vector3(p[0], p[1], p[2]) : p));
    const curve = new THREE.CatmullRomCurve3(vecs, opts.closed ?? false, 'catmullrom', opts.tension ?? 0.5);
    const g = new THREE.TubeGeometry(curve, opts.seg ?? Math.max(8, vecs.length * 5), radius, opts.rseg ?? 5, opts.closed ?? false);
    this.raw(key, g, opts.x ?? 0, opts.y ?? 0, opts.z ?? 0, { ...opts, tint: opts.tint });
  }

  // cylinder between two Vector3-ish points
  beam(key, a, b, r0, r1 = r0, opts = {}) {
    const A = Array.isArray(a) ? new THREE.Vector3(...a) : a;
    const B = Array.isArray(b) ? new THREE.Vector3(...b) : b;
    const dir = new THREE.Vector3().subVectors(B, A);
    const len = dir.length();
    if (len < 1e-5) return;
    const g = new THREE.CylinderGeometry(r1, r0, len, opts.seg ?? 6, 1, false);
    // cylinder along Y → rotate to dir, position at midpoint
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const mid = new THREE.Vector3().addVectors(A, B).multiplyScalar(0.5);
    const gg = this._prep(g);
    const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
    m.premultiply(this.matrix);
    gg.applyMatrix4(m);
    this._push(key, gg, opts.tint, opts.ao, 0);
  }

  // box beam between two points with square cross-section (w × h)
  boxBeam(key, a, b, w, h, opts = {}) {
    const A = Array.isArray(a) ? new THREE.Vector3(...a) : a;
    const B = Array.isArray(b) ? new THREE.Vector3(...b) : b;
    const dir = new THREE.Vector3().subVectors(B, A);
    const len = dir.length();
    if (len < 1e-5) return;
    const g = new THREE.BoxGeometry(w, len, h);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const mid = new THREE.Vector3().addVectors(A, B).multiplyScalar(0.5);
    const gg = this._prep(g);
    const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
    m.premultiply(this.matrix);
    gg.applyMatrix4(m);
    this._push(key, gg, opts.tint, opts.ao, 0);
  }

  build(group, opts = {}) {
    const meshes = [];
    for (const [key, list] of this.buckets) {
      if (!list.length) continue;
      const merged = mergeGeometries(list, false);
      if (!merged) {
        console.warn('GeoBuilder merge failed for', key);
        continue;
      }
      const mat = this.materials[key];
      if (!mat) {
        console.warn('GeoBuilder missing material', key);
        continue;
      }
      const mesh = new THREE.Mesh(merged, mat);
      const noCast = mat.userData && mat.userData.noCast;
      mesh.castShadow = opts.castShadow !== false && !noCast;
      mesh.receiveShadow = opts.receiveShadow !== false;
      mesh.name = opts.name ? `${opts.name}:${key}` : key;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
      meshes.push(mesh);
      list.length = 0;
    }
    this.buckets.clear();
    return meshes;
  }
}

// ---------- Shape helpers ----------

// A freestanding wall block of width W, height H, extruded `depth` along Z,
// with an arch-shaped opening cut from its bottom edge (single simple polygon).
// archW: opening width, springH: height where arch springs, archTop: total opening height.
export function archWallShape(W, H, archW, springH, archTop, pointed = true) {
  const s = new THREE.Shape();
  const hw = W / 2;
  const aw = archW / 2;
  s.moveTo(-hw, 0);
  s.lineTo(-aw, 0);
  s.lineTo(-aw, springH);
  if (pointed) {
    s.quadraticCurveTo(-aw, archTop - (archTop - springH) * 0.05, 0, archTop);
    s.quadraticCurveTo(aw, archTop - (archTop - springH) * 0.05, aw, springH);
  } else {
    s.absarc(0, springH, aw, Math.PI, 0, true);
  }
  s.lineTo(aw, 0);
  s.lineTo(hw, 0);
  s.lineTo(hw, H);
  s.lineTo(-hw, H);
  s.closePath();
  return s;
}

export function archWallGeometry(W, H, depth, archW, springH, archTop, pointed = true) {
  const g = new THREE.ExtrudeGeometry(archWallShape(W, H, archW, springH, archTop, pointed), {
    depth,
    bevelEnabled: false,
    curveSegments: 10,
  });
  g.translate(0, 0, -depth / 2);
  return g;
}

// Pointed / round arch outline as a THREE.Shape (closed from y=0 up the jambs and over the arch)
export function archOutlineShape(aw, springH, archTop, pointed = true) {
  const s = new THREE.Shape();
  const hw = aw / 2;
  s.moveTo(-hw, 0);
  s.lineTo(-hw, springH);
  if (pointed) {
    s.quadraticCurveTo(-hw, archTop - (archTop - springH) * 0.05, 0, archTop);
    s.quadraticCurveTo(hw, archTop - (archTop - springH) * 0.05, hw, springH);
  } else {
    s.absarc(0, springH, hw, Math.PI, 0, true);
  }
  s.lineTo(hw, 0);
  s.closePath();
  return s;
}

// simple rectangle shape helper
export function rectShape(w, h) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.lineTo(-w / 2, h);
  s.closePath();
  return s;
}

// circle/ellipse shape helper
export function circleShape(r, seg = 24) {
  const s = new THREE.Shape();
  s.absarc(0, 0, r, 0, Math.PI * 2, false);
  return s;
}

// Railing / balustrade along a polyline of Vector3 points
export function addBalustrade(builder, key, pts, opts = {}) {
  const h = opts.h ?? 1.1;
  const postEvery = opts.postEvery ?? 2.2;
  const postW = opts.postW ?? 0.24;
  const railR = opts.railR ?? 0.11;
  const postKey = opts.postKey ?? key;
  const railKey = opts.railKey ?? key;
  const tint = opts.tint;
  if (pts.length < 2) return;
  // top & mid rails as tubes
  const top = pts.map((p) => [p.x, p.y + h, p.z]);
  builder.tube(railKey, top, railR, { seg: Math.max(8, pts.length * 3), tint });
  if (opts.mid !== false) {
    const mid = pts.map((p) => [p.x, p.y + h * 0.55, p.z]);
    builder.tube(railKey, mid, railR * 0.7, { seg: Math.max(8, pts.length * 3), tint });
  }
  // posts along the polyline
  let acc = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[Math.min(i + 1, pts.length - 1)];
    const segLen = p.distanceTo(q);
    if (i === 0) {
      builder.box(postKey, postW, h + 0.15, postW, p.x, p.y, p.z, { ry: opts.ry || 0, tint });
      acc = 0;
    }
    if (i === pts.length - 1) {
      builder.box(postKey, postW, h + 0.15, postW, p.x, p.y, p.z, { ry: opts.ry || 0, tint });
      break;
    }
    while (acc + postEvery <= segLen) {
      acc += postEvery;
      const t = acc / segLen;
      builder.box(postKey, postW, h + 0.15, postW, p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, p.z + (q.z - p.z) * t, {
        ry: opts.ry || 0,
        tint,
      });
    }
    acc -= segLen;
  }
}

// Sample an arc of points on a horizontal circle (y constant or interpolated)
export function arcPoints(cx, cz, r, a0, a1, n, y = 0) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push(new THREE.Vector3(cx + Math.sin(a) * r, y, cz + Math.cos(a) * r));
  }
  return pts;
}

// Straight stair from `from` (bottom center) to `to` (top center), width across horizontal perpendicular
export function addStraightStairs(builder, key, from, to, width, steps, opts = {}) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const run = Math.hypot(dx, dz);
  const rise = to.y - from.y;
  const ry = Math.atan2(dx, dz);
  const sx = Math.sin(ry);
  const sz = Math.cos(ry);
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps;
    const t1 = (i + 1) / steps;
    const cx = from.x + dx * ((t0 + t1) / 2);
    const cz = from.z + dz * ((t0 + t1) / 2);
    const h = rise * t1 + 0.25;
    const yb = from.y - 0.25;
    builder.box(key, width, h, run / steps + 0.02, cx, yb, cz, { ry, tint: opts.tint, jitter: opts.jitter ?? 0, ao: opts.ao });
  }
}