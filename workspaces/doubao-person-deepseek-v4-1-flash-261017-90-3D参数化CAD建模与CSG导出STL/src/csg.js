/* =====================================================================
 * MiniCAD 3D — hand-written BSP (Binary Space Partitioning) CSG engine
 *
 * Pure JavaScript, zero dependencies (also importable from Node tests).
 * Vectors are plain [x, y, z] arrays; 1 unit = 1 mm; right-handed Y-up.
 * Polygons are convex, wound counter-clockwise seen from outside.
 * ===================================================================== */

const CSG_EPS = 1e-5;

/* ---------------------------------------------------------------------
 * Vector helpers
 * --------------------------------------------------------------------- */
function v3add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function v3sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function v3scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function v3dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function v3cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function v3len(a) { return Math.hypot(a[0], a[1], a[2]); }
function v3norm(a) {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
}
function v3lerp(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/* ---------------------------------------------------------------------
 * Planes & polygons
 * A plane is { normal: [x,y,z], w } with the equation dot(normal, p) = w.
 * A polygon is { vertices: [[x,y,z], ...], plane }.
 * --------------------------------------------------------------------- */
function planeFromPoints(a, b, c) {
  const n = v3cross(v3sub(b, a), v3sub(c, a));
  const len = v3len(n);
  if (len < 1e-9) return null;
  const nn = [n[0] / len, n[1] / len, n[2] / len];
  return { normal: nn, w: v3dot(nn, a) };
}
function planeFlip(p) { return { normal: [-p.normal[0], -p.normal[1], -p.normal[2]], w: -p.w }; }
function planeClone(p) { return { normal: [p.normal[0], p.normal[1], p.normal[2]], w: p.w }; }

function polygonClone(poly) {
  return { vertices: poly.vertices.map((v) => [v[0], v[1], v[2]]), plane: planeClone(poly.plane) };
}
function polygonFlip(poly) {
  poly.vertices.reverse();
  poly.plane = planeFlip(poly.plane);
  return poly;
}

const CSG_COPLANAR = 0;
const CSG_FRONT = 1;
const CSG_BACK = 2;
const CSG_SPANNING = 3;

/**
 * Split `polygon` by `plane`, appending results to the four output lists.
 * Coplanar polygons are routed by matching normal direction.
 */
function splitPolygon(plane, polygon, coplanarFront, coplanarBack, front, back) {
  let polygonType = 0;
  const types = [];
  const verts = polygon.vertices;
  for (let i = 0; i < verts.length; i++) {
    const t = v3dot(plane.normal, verts[i]) - plane.w;
    const type = t < -CSG_EPS ? CSG_BACK : t > CSG_EPS ? CSG_FRONT : CSG_COPLANAR;
    polygonType |= type;
    types.push(type);
  }
  switch (polygonType) {
    case CSG_COPLANAR:
      if (v3dot(plane.normal, polygon.plane.normal) > 0) coplanarFront.push(polygon);
      else coplanarBack.push(polygon);
      break;
    case CSG_FRONT:
      front.push(polygon);
      break;
    case CSG_BACK:
      back.push(polygon);
      break;
    case CSG_SPANNING: {
      const f = [];
      const b = [];
      for (let i = 0; i < verts.length; i++) {
        const j = (i + 1) % verts.length;
        const ti = types[i];
        const tj = types[j];
        const vi = verts[i];
        const vj = verts[j];
        if (ti !== CSG_BACK) f.push(vi);
        if (ti !== CSG_FRONT) b.push(ti !== CSG_BACK ? [vi[0], vi[1], vi[2]] : vi);
        if ((ti | tj) === CSG_SPANNING) {
          const denom = v3dot(plane.normal, v3sub(vj, vi));
          const t = denom !== 0 ? (plane.w - v3dot(plane.normal, vi)) / denom : 0;
          const v = v3lerp(vi, vj, t);
          f.push(v);
          b.push([v[0], v[1], v[2]]);
        }
      }
      if (f.length >= 3) front.push({ vertices: f, plane: planeClone(polygon.plane) });
      if (b.length >= 3) back.push({ vertices: b, plane: planeClone(polygon.plane) });
      break;
    }
    default:
      break;
  }
}

/* ---------------------------------------------------------------------
 * BSP node (iterative build / invert / clipTo to stay safe on deep trees)
 * --------------------------------------------------------------------- */
class CsgNode {
  constructor(polygons) {
    this.plane = null;
    this.front = null;
    this.back = null;
    this.polygons = [];
    if (polygons && polygons.length) this.build(polygons);
  }

  invert() {
    const stack = [this];
    while (stack.length) {
      const node = stack.pop();
      for (let i = 0; i < node.polygons.length; i++) polygonFlip(node.polygons[i]);
      if (node.plane) node.plane = planeFlip(node.plane);
      const tmp = node.front;
      node.front = node.back;
      node.back = tmp;
      if (node.front) stack.push(node.front);
      if (node.back) stack.push(node.back);
    }
    return this;
  }

  /** Remove all parts of `polygons` that are inside this solid. */
  clipPolygons(polygons) {
    if (!this.plane) return polygons.slice();
    let front = [];
    let back = [];
    for (let i = 0; i < polygons.length; i++) {
      splitPolygon(this.plane, polygons[i], front, back, front, back);
    }
    if (this.front) front = this.front.clipPolygons(front);
    if (this.back) back = this.back.clipPolygons(back);
    else back = [];
    return front.concat(back);
  }

  /** Remove all polygons of this tree that are inside `bsp`. */
  clipTo(bsp) {
    const stack = [this];
    while (stack.length) {
      const node = stack.pop();
      node.polygons = bsp.clipPolygons(node.polygons);
      if (node.front) stack.push(node.front);
      if (node.back) stack.push(node.back);
    }
    return this;
  }

  allPolygons() {
    const out = [];
    const stack = [this];
    while (stack.length) {
      const node = stack.pop();
      for (let i = 0; i < node.polygons.length; i++) out.push(node.polygons[i]);
      if (node.front) stack.push(node.front);
      if (node.back) stack.push(node.back);
    }
    return out;
  }

  build(polygons) {
    if (!polygons || !polygons.length) return this;
    const stack = [{ node: this, polys: polygons }];
    while (stack.length) {
      const item = stack.pop();
      const node = item.node;
      const polys = item.polys;
      if (!polys.length) continue;
      if (!node.plane) node.plane = planeClone(polys[0].plane);
      const front = [];
      const back = [];
      for (let i = 0; i < polys.length; i++) {
        splitPolygon(node.plane, polys[i], node.polygons, node.polygons, front, back);
      }
      if (front.length) {
        if (!node.front) node.front = new CsgNode();
        stack.push({ node: node.front, polys: front });
      }
      if (back.length) {
        if (!node.back) node.back = new CsgNode();
        stack.push({ node: node.back, polys: back });
      }
    }
    return this;
  }
}

/* ---------------------------------------------------------------------
 * CSG boolean operations on polygon soups (classic constructive CSG):
 *   union:     A ∪ B
 *   subtract:  A − B
 *   intersect: A ∩ B
 * Input polygons are cloned so callers can reuse their data.
 * --------------------------------------------------------------------- */
function csgBooleanPolygons(op, polysA, polysB) {
  /* Fast path for solids whose bounding boxes are strictly separated: no BSP is
   * needed (and building one would only split polygons against far-away planes).
   *   union     -> plain concatenation of both closed shells
   *   subtract  -> A unchanged
   *   intersect -> empty */
  if (polysA.length && polysB.length) {
    const bbA = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    const bbB = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < polysA.length; i++) {
      const vs = polysA[i].vertices;
      for (let j = 0; j < vs.length; j++) for (let k = 0; k < 3; k++) { const x = vs[j][k]; if (x < bbA[k]) bbA[k] = x; if (x > bbA[3 + k]) bbA[3 + k] = x; }
    }
    for (let i = 0; i < polysB.length; i++) {
      const vs = polysB[i].vertices;
      for (let j = 0; j < vs.length; j++) for (let k = 0; k < 3; k++) { const x = vs[j][k]; if (x < bbB[k]) bbB[k] = x; if (x > bbB[3 + k]) bbB[3 + k] = x; }
    }
    const gap = 1e-6;
    const separated = bbA[3] < bbB[0] - gap || bbB[3] < bbA[0] - gap || bbA[4] < bbB[1] - gap || bbB[4] < bbA[1] - gap || bbA[5] < bbB[2] - gap || bbB[5] < bbA[2] - gap;
    if (separated) {
      if (op === 'union') return polysA.map(polygonClone).concat(polysB.map(polygonClone));
      if (op === 'subtract') return polysA.map(polygonClone);
      if (op === 'intersect') return [];
      throw new Error(`unknown CSG op: ${op}`);
    }
  }
  const a = new CsgNode(polysA.map(polygonClone));
  const b = new CsgNode(polysB.map(polygonClone));
  if (op === 'union') {
    a.clipTo(b);
    b.clipTo(a);
    b.invert();
    b.clipTo(a);
    b.invert();
    a.build(b.allPolygons());
    return a.allPolygons();
  }
  if (op === 'subtract') {
    a.invert();
    a.clipTo(b);
    b.clipTo(a);
    b.invert();
    b.clipTo(a);
    b.invert();
    a.build(b.allPolygons());
    a.invert();
    return a.allPolygons();
  }
  if (op === 'intersect') {
    a.invert();
    b.clipTo(a);
    b.invert();
    a.clipTo(b);
    b.clipTo(a);
    a.build(b.allPolygons());
    a.invert();
    return a.allPolygons();
  }
  throw new Error(`unknown CSG op: ${op}`);
}

/** Convert a flat triangle soup (non-indexed positions) into CSG polygons. */
function csgPolygonsFromPositions(positions) {
  const polygons = [];
  let skipped = 0;
  const n = positions ? positions.length : 0;
  for (let i = 0; i + 8 < n; i += 9) {
    const a = [positions[i], positions[i + 1], positions[i + 2]];
    const b = [positions[i + 3], positions[i + 4], positions[i + 5]];
    const c = [positions[i + 6], positions[i + 7], positions[i + 8]];
    const plane = planeFromPoints(a, b, c);
    if (!plane) { skipped++; continue; }
    polygons.push({ vertices: [a, b, c], plane });
  }
  return { polygons, skipped };
}

/* ---------------------------------------------------------------------
 * T-junction repair: BSP splitting can leave a vertex of one polygon in
 * the middle of a neighbouring polygon's edge. For every triangle edge
 * we look for welded vertices lying strictly on it and re-triangulate
 * the triangle with those points inserted (ear clipping on a convex
 * polygon). This turns the triangle soup into a truly closed 2-manifold.
 * --------------------------------------------------------------------- */
function repairTJunctions(tris, verts, tol, log) {
  const tol2 = tol * tol;
  const cell = 4.0; // mm grid for candidate lookup
  const grid = new Map();
  const cellKey = (cx, cy, cz) => cx + ',' + cy + ',' + cz;
  const bbox = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < verts.length; i++) {
    const v = verts[i];
    for (let k = 0; k < 3; k++) {
      if (v[k] < bbox[k]) bbox[k] = v[k];
      if (v[k] > bbox[3 + k]) bbox[3 + k] = v[k];
    }
    const k = cellKey(Math.floor(v[0] / cell), Math.floor(v[1] / cell), Math.floor(v[2] / cell));
    let list = grid.get(k);
    if (!list) { list = []; grid.set(k, list); }
    list.push(i);
  }

  const insertMap = new Map(); // triangle index -> [ [ {t, vid} x3 ] ]
  let totalInsertions = 0;
  const cand = [];
  for (let ti = 0; ti < tris.length; ti++) {
    const tri = tris[ti];
    for (let e = 0; e < 3; e++) {
      const ia = tri[e];
      const ib = tri[(e + 1) % 3];
      const ic = tri[(e + 2) % 3];
      const a = verts[ia];
      const b = verts[ib];
      const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
      const L2 = abx * abx + aby * aby + abz * abz;
      if (L2 < 1e-12) continue;
      cand.length = 0;
      const x0 = Math.floor((Math.min(a[0], b[0]) - tol) / cell), x1 = Math.floor((Math.max(a[0], b[0]) + tol) / cell);
      const y0 = Math.floor((Math.min(a[1], b[1]) - tol) / cell), y1 = Math.floor((Math.max(a[1], b[1]) + tol) / cell);
      const z0 = Math.floor((Math.min(a[2], b[2]) - tol) / cell), z1 = Math.floor((Math.max(a[2], b[2]) + tol) / cell);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cy = y0; cy <= y1; cy++) {
          for (let cz = z0; cz <= z1; cz++) {
            const list = grid.get(cellKey(cx, cy, cz));
            if (!list) continue;
            for (let li = 0; li < list.length; li++) {
              const vid = list[li];
              if (vid === ia || vid === ib || vid === ic) continue;
              const p = verts[vid];
              const apx = p[0] - a[0], apy = p[1] - a[1], apz = p[2] - a[2];
              const t = (apx * abx + apy * aby + apz * abz) / L2;
              if (t <= 0 || t >= 1) continue;
              const qx = apx - abx * t, qy = apy - aby * t, qz = apz - abz * t;
              const d2 = qx * qx + qy * qy + qz * qz;
              if (d2 > tol2) continue;
              // distance from the edge endpoints (in case two welded vertices sit within tol)
              const da2 = apx * apx + apy * apy + apz * apz;
              const bpx = p[0] - b[0], bpy = p[1] - b[1], bpz = p[2] - b[2];
              const db2 = bpx * bpx + bpy * bpy + bpz * bpz;
              if (da2 <= tol2 * 4 || db2 <= tol2 * 4) continue;
              cand.push([t, vid, d2]);
              if (log && log.samples.length < 6) log.samples.push({ ti, e, a: [a[0], a[1], a[2]], b: [b[0], b[1], b[2]], p: [p[0], p[1], p[2]], c: verts[ic], d: Math.sqrt(d2), t, len: Math.sqrt(L2) });
            }
          }
        }
      }
      if (cand.length) {
        cand.sort((u, v) => u[0] - v[0] || u[2] - v[2]);
        // collapse near-duplicate candidates along the edge (keep the closest to the line)
        // so micro-slivers cannot chain into runaway re-splitting.
        const edgeLen = Math.sqrt(L2);
        const minGap = (tol * 2) / edgeLen;
        const uniq = [];
        for (let ci = 0; ci < cand.length; ci++) {
          const it = cand[ci];
          const last = uniq[uniq.length - 1];
          if (last && (it[0] - last[0] < minGap || it[1] === last[1])) {
            if (it[2] < last[2]) uniq[uniq.length - 1] = it;
            continue;
          }
          uniq.push(it);
        }
        let slots = insertMap.get(ti);
        if (!slots) { slots = [[], [], []]; insertMap.set(ti, slots); }
        slots[e] = uniq.map((it) => [it[0], it[1]]);
        totalInsertions += uniq.length;
      }
    }
  }
  if (!totalInsertions) return { tris, added: 0 };

  const cross2 = (ia, ib, ic) => {
    const a = verts[ia], b = verts[ib], c = verts[ic];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    return Math.hypot(nx, ny, nz);
  };

  const out = [];
  let added = 0;
  /** An ear is unusable when its corner sits (almost) on the chord between its
   *  neighbours. T-junction insertions are collinear up to the 1e-6 mm tolerance,
   *  so an absolute cross threshold misses them and would clip a reversed micro
   *  sliver off the ear (observed on concentric cylinder cuts). Judge by the
   *  ear's altitude over the chord instead. */
  const earDegenerate = (ia, ib, ic) => {
    const c = cross2(ia, ib, ic);
    if (c <= 1e-12) return true;
    const a = verts[ia], cc = verts[ic];
    const chord = Math.hypot(cc[0] - a[0], cc[1] - a[1], cc[2] - a[2]);
    return chord > 1e-9 && c <= 1e-4 * chord;
  };
  /** Ear (prev, cur, next) must not contain or graze any other ring vertex —
   *  otherwise the clip would swallow the boundary chain (e.g. the inserted
   *  collinear T-vertices) sitting on its chord edge, dropping them from the
   *  triangulation and re-opening a T-junction with the neighbouring patch. */
  const earCoversOtherVertex = (ring, i) => {
    const n = ring.length;
    const ia = ring[(i + n - 1) % n], ib = ring[i], ic = ring[(i + 1) % n];
    const a = verts[ia], b = verts[ib], c = verts[ic];
    const ab = v3sub(b, a), bc = v3sub(c, b), ca = v3sub(a, c);
    const nrm = v3cross(ab, v3sub(c, a));
    const nl = v3len(nrm);
    if (nl < 1e-14) return true;
    const lab = v3len(ab) || 1, lbc = v3len(bc) || 1, lca = v3len(ca) || 1;
    const tol = 1e-6; // mm: a ring vertex this close to an edge counts as on it
    for (let j = 0; j < n; j++) {
      const iw = ring[j];
      if (iw === ia || iw === ib || iw === ic) continue;
      const w = verts[iw];
      const d1 = v3dot(nrm, v3cross(ab, v3sub(w, a))) / (nl * lab);
      if (d1 < -tol) continue;
      const d2 = v3dot(nrm, v3cross(bc, v3sub(w, b))) / (nl * lbc);
      if (d2 < -tol) continue;
      const d3 = v3dot(nrm, v3cross(ca, v3sub(w, c))) / (nl * lca);
      if (d3 < -tol) continue;
      return true;
    }
    return false;
  };
  for (let ti = 0; ti < tris.length; ti++) {
    const slots = insertMap.get(ti);
    if (!slots) { out.push(tris[ti]); continue; }
    const tri = tris[ti];
    const poly = [];
    for (let e = 0; e < 3; e++) {
      poly.push(tri[e]);
      const ins = slots[e];
      for (let j = 0; j < ins.length; j++) poly.push(ins[j][1]);
    }
    // ear clipping on the convex polygon (skip collinear / near-collinear ears)
    const ring = poly.slice();
    let guard = ring.length * ring.length + 16;
    while (ring.length > 3 && guard-- > 0) {
      let clipped = false;
      for (let i = 0; i < ring.length; i++) {
        const prev = ring[(i + ring.length - 1) % ring.length];
        const cur = ring[i];
        const next = ring[(i + 1) % ring.length];
        if (prev === cur || cur === next || prev === next) continue;
        if (earDegenerate(prev, cur, next)) continue;
        if (earCoversOtherVertex(ring, i)) continue;
        out.push([prev, cur, next]);
        ring.splice(i, 1);
        clipped = true;
        added++;
        break;
      }
      if (!clipped) break;
    }
    if (ring.length === 3) {
      if (cross2(ring[0], ring[1], ring[2]) > 1e-12) { out.push([ring[0], ring[1], ring[2]]); }
    } else if (ring.length > 3) {
      /* Stuck: every proper ear was rejected. This happens on knife-thin sliver
       * polygons whose ring is a near-collinear boundary chain plus an off-line
       * apex — the candidate ears at the chain vertices are (near-)collinear, and
       * the apex ear would swallow the chain (earCoversOtherVertex). Drop the
       * chain and its edges would vanish, re-opening T-junctions against the
       * neighbouring patch (or, worse, re-emitting the same triangle every pass
       * and never converging), so finish with a fan from the apex that gives the
       * fattest slivers: pick the ring vertex maximising the smallest fan
       * triangle area, accepting slivers as long as they are not exactly
       * collinear (absolute threshold only — the relative ear threshold would
       * reject every candidate here). */
      const n = ring.length;
      let apex = -1;
      let bestScore = 1e-12;
      for (let k = 0; k < n; k++) {
        let score = Infinity;
        for (let i = 1; i < n - 1; i++) {
          const c = cross2(ring[k], ring[(k + i) % n], ring[(k + i + 1) % n]);
          if (c < score) score = c;
        }
        if (score > bestScore) { bestScore = score; apex = k; }
      }
      if (apex >= 0) {
        for (let i = 1; i < n - 1; i++) {
          const ia = ring[apex], ib = ring[(apex + i) % n], ic = ring[(apex + i + 1) % n];
          if (cross2(ia, ib, ic) > 1e-12) { out.push([ia, ib, ic]); added++; }
        }
      }
    }
  }
  return { tris: out, added };
}

/* ---------------------------------------------------------------------
 * Duplicate removal with opposite-pair cancellation (operates on indexed
 * triangles: [i0,i1,i2] with welded vertex ids).
 * --------------------------------------------------------------------- */
function dedupeIndexedTris(indexedTris) {
  const groups = new Map(); // sorted key -> { plus: [], minus: [] }
  let removed = 0;
  for (let t = 0; t < indexedTris.length; t++) {
    const tri = indexedTris[t];
    const sorted = [tri[0], tri[1], tri[2]].sort((x, y) => x - y);
    const p0 = tri.indexOf(sorted[0]);
    const p1 = tri.indexOf(sorted[1]);
    const p2 = tri.indexOf(sorted[2]);
    const inv = (p0 > p1 ? 1 : 0) + (p0 > p2 ? 1 : 0) + (p1 > p2 ? 1 : 0);
    const key = sorted[0] + '#' + sorted[1] + '#' + sorted[2];
    let g = groups.get(key);
    if (!g) { g = { plus: [], minus: [] }; groups.set(key, g); }
    if (inv % 2 === 0) g.plus.push(tri);
    else g.minus.push(tri);
  }
  const kept = [];
  for (const g of groups.values()) {
    const cancel = Math.min(g.plus.length, g.minus.length);
    removed += cancel * 2;
    const remPlus = g.plus.length - cancel;
    const remMinus = g.minus.length - cancel;
    if (remPlus > 0) {
      kept.push([g.plus[0][0], g.plus[0][1], g.plus[0][2]]);
      removed += remPlus - 1;
    } else if (remMinus > 0) {
      // keep the representative's original winding — global orientation is fixed later
      kept.push([g.minus[0][0], g.minus[0][1], g.minus[0][2]]);
      removed += remMinus - 1;
    }
  }
  return { tris: kept, removed };
}

/* ---------------------------------------------------------------------
 * Micro-sliver collapse: BSP planes extended from other solids sometimes
 * shave micro facets (a few 1e-3 mm wide) off curved walls, leaving
 * vertex pairs that almost coincide. Union-find merges every pair closer
 * than `tol`; collapsed triangles become degenerate and are dropped by
 * the caller's dedupe / degenerate filter.
 * --------------------------------------------------------------------- */
function collapseMicroVertices(tris, verts, tol) {
  const n = verts.length;
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (i) => {
    let r = i;
    while (parent[r] !== r) r = parent[r];
    while (parent[i] !== r) { const nx = parent[i]; parent[i] = r; i = nx; }
    return r;
  };
  const tol2 = tol * tol;
  const inv = 1 / tol;
  const grid = new Map();
  const key = (cx, cy, cz) => cx + ',' + cy + ',' + cz;
  let merged = 0;
  for (let i = 0; i < n; i++) {
    const v = verts[i];
    const gx = Math.floor(v[0] * inv), gy = Math.floor(v[1] * inv), gz = Math.floor(v[2] * inv);
    let hit = -1;
    for (let dx = -1; dx <= 1 && hit < 0; dx++) {
      for (let dy = -1; dy <= 1 && hit < 0; dy++) {
        for (let dz = -1; dz <= 1 && hit < 0; dz++) {
          const list = grid.get(key(gx + dx, gy + dy, gz + dz));
          if (!list) continue;
          for (let li = 0; li < list.length; li++) {
            const j = list[li];
            const w = verts[j];
            const d = (w[0] - v[0]) * (w[0] - v[0]) + (w[1] - v[1]) * (w[1] - v[1]) + (w[2] - v[2]) * (w[2] - v[2]);
            if (d <= tol2) { hit = j; break; }
          }
        }
      }
    }
    if (hit >= 0) {
      const ri = find(i), rj = find(hit);
      if (ri !== rj) { parent[ri] = rj; merged++; }
    } else {
      const k = key(gx, gy, gz);
      let list = grid.get(k);
      if (!list) { list = []; grid.set(k, list); }
      list.push(i);
    }
  }
  if (!merged) return { tris, merged: 0 };
  const out = [];
  let dropped = 0;
  for (let t = 0; t < tris.length; t++) {
    const tri = tris[t];
    const a = find(tri[0]), b = find(tri[1]), c = find(tri[2]);
    if (a === b || b === c || a === c) { dropped++; continue; }
    out.push([a, b, c]);
  }
  return { tris: out, merged, dropped };
}

/* ---------------------------------------------------------------------
 * Mesh finalisation: triangulate → weld → dedupe → T-junction repair →
 * orient → smooth normals
 * --------------------------------------------------------------------- */
/**
 * @param {Array} polygons raw CSG output polygons (convex)
 * @param {{weld?:number, smoothAngleDeg?:number}} [opts]
 * @returns {{positions: Float32Array, normals: Float32Array, triangleCount: number, stats: object}}
 */
function finalizePolygons(polygons, opts = {}) {
  const smoothAngleDeg = opts.smoothAngleDeg != null ? opts.smoothAngleDeg : 32;
  const smoothCos = Math.cos((smoothAngleDeg * Math.PI) / 180);
  const area2Eps = opts.area2Eps != null ? opts.area2Eps : 1e-8; // |cross| below this = degenerate

  /* 1) triangulate (fan) & drop degenerate triangles.
   *    Convex polygons coming out of the BSP often carry collinear vertices
   *    (split points that landed on an existing edge). Fanning straight from
   *    v0 would emit zero-area triangles that later confuse the T-junction
   *    bookkeeping, so collinear vertices are stripped first (the polygon
   *    keeps the exact same outline). */
  let removedDegenerate = 0;
  const rawTris = []; // [ [a,b,c], ... ] of [x,y,z] arrays
  for (let pi = 0; pi < polygons.length; pi++) {
    const srcVs = polygons[pi].vertices;
    if (srcVs.length < 3) { removedDegenerate += Math.max(0, srcVs.length - 2); continue; }
    const vs = srcVs.slice();
    // iteratively drop vertices that sit on the straight segment between their neighbours
    let changed = true;
    while (changed && vs.length > 3) {
      changed = false;
      for (let i = 0; i < vs.length && vs.length > 3; i++) {
        const a = vs[(i + vs.length - 1) % vs.length];
        const b = vs[i];
        const c = vs[(i + 1) % vs.length];
        const u = v3sub(b, a);
        const w = v3sub(c, b);
        const lu = v3len(u);
        const lw = v3len(w);
        if (lu < 1e-12 || lw < 1e-12) { vs.splice(i, 1); i--; changed = true; continue; }
        if (v3len(v3cross(u, w)) <= 1e-9 * lu * lw && v3dot(u, w) > 0) {
          vs.splice(i, 1);
          i--;
          changed = true;
        }
      }
    }
    if (vs.length < 3) { removedDegenerate++; continue; }
    const v0 = vs[0];
    for (let i = 1; i < vs.length - 1; i++) {
      const b = vs[i];
      const c = vs[i + 1];
      const cr = v3cross(v3sub(b, v0), v3sub(c, v0));
      if (v3len(cr) < area2Eps) { removedDegenerate++; continue; }
      rawTris.push([v0, b, c]);
    }
  }

  /* 2) distance-clustered vertex welding (default tolerance 0.01 mm).
   *    Extended BSP planes that meet the source faces at grazing angles
   *    (cylinder facet planes slicing a flat wall) leave vertices 1–8 µm off
   *    the true corner line; anything below the 10 µm weld tolerance is
   *    fused here so those knife-edge slivers collapse before T-junction
   *    repair instead of surviving as open micro edges.
   *    A 3×3×3 neighbourhood search avoids the "cell boundary" split where
   *    two numerically identical points round into adjacent grid cells. */
  const weldTol = opts.weld || 1e-3;
  const weldTol2 = weldTol * weldTol;
  const invWeld = 1 / weldTol;
  const vertexMap = new Map(); // cell key -> [vertex ids]
  const verts = [];
  const cellOf = (v) => Math.floor(v[0] * invWeld) + ',' + Math.floor(v[1] * invWeld) + ',' + Math.floor(v[2] * invWeld);
  const weld = (v) => {
    const gx = Math.floor(v[0] * invWeld);
    const gy = Math.floor(v[1] * invWeld);
    const gz = Math.floor(v[2] * invWeld);
    let best = -1;
    let bestD = weldTol2;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const list = vertexMap.get((gx + dx) + ',' + (gy + dy) + ',' + (gz + dz));
          if (!list) continue;
          for (let li = 0; li < list.length; li++) {
            const id = list[li];
            const p = verts[id];
            const d = (p[0] - v[0]) * (p[0] - v[0]) + (p[1] - v[1]) * (p[1] - v[1]) + (p[2] - v[2]) * (p[2] - v[2]);
            if (d < bestD) { bestD = d; best = id; }
          }
        }
      }
    }
    if (best >= 0) return best;
    const id = verts.length;
    verts.push(v);
    const key = gx + ',' + gy + ',' + gz;
    let list = vertexMap.get(key);
    if (!list) { list = []; vertexMap.set(key, list); }
    list.push(id);
    return id;
  };

  const indexedTris = [];
  for (let t = 0; t < rawTris.length; t++) {
    const r = rawTris[t];
    const i0 = weld(r[0]);
    const i1 = weld(r[1]);
    const i2 = weld(r[2]);
    if (i0 === i1 || i1 === i2 || i0 === i2) { removedDegenerate++; continue; }
    indexedTris.push([i0, i1, i2]);
  }

  /* 3) duplicate removal with opposite-pair cancellation */
  const dd0 = dedupeIndexedTris(indexedTris);
  let kept = dd0.tris;
  let removedDuplicate = dd0.removed;

  /* 3b) T-junction repair (repeat until stable; every pass re-runs dedupe because
   *     splitting overlapping coplanar fragments can produce exact duplicates).
   *     Insertion tolerance is intentionally tiny (1e-6 mm): raw split points lie on
   *     their edges to ~1e-12, and inserting only exact T-vertices never moves geometry. */
  let tjunctionSplits = 0;
  let tjPasses = 0;
  let healMerged = 0;
  let healRounds = 0;
  const maxTjPasses = opts.maxTjPasses != null ? opts.maxTjPasses : 24;
  const tjTol = opts.tjTol != null ? opts.tjTol : 1e-6;
  const log = opts.collectTjLog ? { samples: [] } : null;
  const runRepairLoop = () => {
    for (let pass = 0; pass < maxTjPasses; pass++) {
      const passLog = log ? { pass, samples: [] } : null;
      const rep = repairTJunctions(kept, verts, tjTol, passLog);
      if (log) opts.collectTjLog.push({ pass, added: rep.added, trisBefore: kept.length, samples: passLog.samples });
      if (!rep.added) break;
      kept = rep.tris;
      tjPasses++;
      tjunctionSplits += rep.added;
      const dd = dedupeIndexedTris(kept);
      kept = dd.tris;
      removedDuplicate += dd.removed;
      if (rep.added > 30000) break; // safety valve against pathological input
    }
  };
  runRepairLoop();

  /* 3c) Targeted healing of the rare leftover defects: extended BSP planes can shave
   *     micro facets (a few 1e-3 mm) off curved walls, leaving a vertex pair that
   *     almost coincides on a non-manifold / open edge. Only vertices that actually
   *     sit on an anomalous edge are fused, then the T-junction loop runs again. */
  const healTol = opts.healTol != null ? opts.healTol : 0.05;
  if (opts.maxTjPasses !== 0 && healTol > 0) {
    const diagBadEdges = () => {
      const em = new Map();
      for (let t = 0; t < kept.length; t++) {
        const tri = kept[t];
        for (let e = 0; e < 3; e++) {
          const i0 = tri[e], i1 = tri[(e + 1) % 3];
          const lo = Math.min(i0, i1), hi = Math.max(i0, i1);
          const k = lo * 1048576 + hi;
          let rec = em.get(k);
          if (!rec) { rec = { count: 0, fwd: 0, lo, hi }; em.set(k, rec); }
          rec.count++;
          if (i0 < i1) rec.fwd++;
        }
      }
      const badSet = new Set();
      for (const rec of em.values()) {
        const bad = rec.count === 1 || rec.count > 2 || (rec.count === 2 && (rec.fwd === 0 || rec.fwd === 2));
        if (bad) { badSet.add(rec.lo); badSet.add(rec.hi); }
      }
      return [...badSet];
    };
    const healRoundsMax = opts.healRounds != null ? opts.healRounds : 6;
    for (let round = 0; round < healRoundsMax; round++) {
      const badIds = diagBadEdges();
      if (!badIds.length) break;
      const parent = new Map();
      const find = (i) => { if (!parent.has(i)) return i; let r = i; while (parent.get(r) !== r) r = parent.get(r); while (parent.get(i) !== r) { const nx = parent.get(i); parent.set(i, r); i = nx; } return r; };
      for (const id of badIds) parent.set(id, id);
      let merged = 0;
      for (let i = 0; i < badIds.length; i++) {
        const u = badIds[i];
        const pu = verts[u];
        for (let j = i + 1; j < badIds.length; j++) {
          const v = badIds[j];
          const pv = verts[v];
          const dx = pv[0] - pu[0], dy = pv[1] - pu[1], dz = pv[2] - pu[2];
          if (dx * dx + dy * dy + dz * dz <= healTol * healTol) {
            const ru = find(u), rv = find(v);
            if (ru !== rv) { parent.set(ru, rv); merged++; }
          }
        }
      }
      if (!merged) break;
      healMerged += merged;
      healRounds++;
      const out = [];
      for (let t = 0; t < kept.length; t++) {
        const tri = kept[t];
        const a = find(tri[0]), b = find(tri[1]), c = find(tri[2]);
        if (a === b || b === c || a === c) continue;
        out.push([a, b, c]);
      }
      kept = out;
      const dd = dedupeIndexedTris(kept);
      kept = dd.tris;
      removedDuplicate += dd.removed;
      runRepairLoop();
    }
  }

  /* 4) global orientation from the signed volume (divergence theorem) */
  let vol6 = 0;
  for (let t = 0; t < kept.length; t++) {
    const tri = kept[t];
    vol6 += v3dot(verts[tri[0]], v3cross(verts[tri[1]], verts[tri[2]]));
  }
  let flipped = false;
  if (vol6 < 0) {
    flipped = true;
    vol6 = -vol6;
    kept = kept.map((tri) => [tri[0], tri[2], tri[1]]);
  }
  const nT = kept.length;

  /* 5) shading normals: smooth within the crease angle (32° default) */
  const faceN = new Float64Array(nT * 3);
  const faceArea = new Float64Array(nT);
  for (let t = 0; t < nT; t++) {
    const tri = kept[t];
    const a = verts[tri[0]];
    const b = verts[tri[1]];
    const c = verts[tri[2]];
    const cr = v3cross(v3sub(b, a), v3sub(c, a));
    const len = v3len(cr) || 1;
    faceN[t * 3] = cr[0] / len;
    faceN[t * 3 + 1] = cr[1] / len;
    faceN[t * 3 + 2] = cr[2] / len;
    faceArea[t] = len * 0.5;
  }
  const adjacency = new Map(); // vertex index -> [triangle indices]
  for (let t = 0; t < nT; t++) {
    const tri = kept[t];
    for (let k = 0; k < 3; k++) {
      let list = adjacency.get(tri[k]);
      if (!list) { list = []; adjacency.set(tri[k], list); }
      list.push(t);
    }
  }

  const positions = new Float32Array(nT * 9);
  const normals = new Float32Array(nT * 9);
  for (let t = 0; t < nT; t++) {
    const tri = kept[t];
    const fnx = faceN[t * 3];
    const fny = faceN[t * 3 + 1];
    const fnz = faceN[t * 3 + 2];
    for (let k = 0; k < 3; k++) {
      const vid = tri[k];
      const v = verts[vid];
      let nx = 0;
      let ny = 0;
      let nz = 0;
      const list = adjacency.get(vid);
      for (let li = 0; li < list.length; li++) {
        const j = list[li];
        const dot = fnx * faceN[j * 3] + fny * faceN[j * 3 + 1] + fnz * faceN[j * 3 + 2];
        if (dot >= smoothCos) {
          const w = faceArea[j];
          nx += faceN[j * 3] * w;
          ny += faceN[j * 3 + 1] * w;
          nz += faceN[j * 3 + 2] * w;
        }
      }
      let nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-12) { nx = fnx; ny = fny; nz = fnz; nl = 1; }
      nx /= nl; ny /= nl; nz /= nl;
      const o = t * 9 + k * 3;
      positions[o] = v[0];
      positions[o + 1] = v[1];
      positions[o + 2] = v[2];
      normals[o] = nx;
      normals[o + 1] = ny;
      normals[o + 2] = nz;
    }
  }

  return {
    positions,
    normals,
    triangleCount: nT,
    stats: {
      sourcePolygons: polygons.length,
      sourceTriangles: indexedTris.length + removedDegenerate,
      weldedVertices: verts.length,
      removedDegenerate,
      removedDuplicate,
      tjunctionSplits,
      tjPasses,
      healMerged,
      healRounds,
      flipped,
      volume: vol6 / 6,
    },
  };
}

/* ---------------------------------------------------------------------
 * Mesh diagnostics (used by automated tests & sanity checks)
 * --------------------------------------------------------------------- */
function analyzeMesh(positions, opts = {}) {
  const invWeld = 1 / (opts.weld || 1e-3);
  const keyOf = (v) => Math.round(v[0] * invWeld) + ',' + Math.round(v[1] * invWeld) + ',' + Math.round(v[2] * invWeld);
  const vmap = new Map();
  const edges = new Map();
  let tris = 0;
  let degenerates = 0;
  let vol6 = 0;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const n = positions ? positions.length : 0;
  for (let i = 0; i + 8 < n; i += 9) {
    const a = [positions[i], positions[i + 1], positions[i + 2]];
    const b = [positions[i + 3], positions[i + 4], positions[i + 5]];
    const c = [positions[i + 6], positions[i + 7], positions[i + 8]];
    const cr = v3cross(v3sub(b, a), v3sub(c, a));
    if (v3len(cr) < 1e-9) { degenerates++; continue; }
    tris++;
    vol6 += v3dot(a, v3cross(b, c));
    for (let k = 0; k < 3; k++) {
      const v = k === 0 ? a : k === 1 ? b : c;
      if (v[0] < min[0]) min[0] = v[0];
      if (v[1] < min[1]) min[1] = v[1];
      if (v[2] < min[2]) min[2] = v[2];
      if (v[0] > max[0]) max[0] = v[0];
      if (v[1] > max[1]) max[1] = v[1];
      if (v[2] > max[2]) max[2] = v[2];
    }
    const ids = [a, b, c].map((v) => {
      const k = keyOf(v);
      let id = vmap.get(k);
      if (id === undefined) { id = vmap.size; vmap.set(k, id); }
      return id;
    });
    if (ids[0] === ids[1] || ids[1] === ids[2] || ids[0] === ids[2]) { degenerates++; continue; }
    for (let e = 0; e < 3; e++) {
      const i0 = ids[e];
      const i1 = ids[(e + 1) % 3];
      const lo = Math.min(i0, i1);
      const hi = Math.max(i0, i1);
      const ek = lo + '_' + hi;
      let rec = edges.get(ek);
      if (!rec) { rec = { count: 0, fwd: 0, bwd: 0 }; edges.set(ek, rec); }
      rec.count++;
      if (i0 < i1) rec.fwd++;
      else rec.bwd++;
    }
  }
  let boundaryEdges = 0;
  let nonManifoldEdges = 0;
  let inconsistentEdges = 0;
  for (const rec of edges.values()) {
    if (rec.count === 1) boundaryEdges++;
    else if (rec.count > 2) nonManifoldEdges++;
    else if (rec.fwd === 2 || rec.bwd === 2) inconsistentEdges++;
  }
  return {
    triangles: tris,
    vertices: vmap.size,
    edges: edges.size,
    boundaryEdges,
    nonManifoldEdges,
    inconsistentEdges,
    degenerates,
    volume: vol6 / 6,
    bbox: tris ? {
      min: { x: min[0], y: min[1], z: min[2] },
      max: { x: max[0], y: max[1], z: max[2] },
      size: { x: max[0] - min[0], y: max[1] - min[1], z: max[2] - min[2] },
    } : null,
    watertight: tris > 0 && boundaryEdges === 0 && inconsistentEdges === 0 && nonManifoldEdges === 0,
  };
}

/* ---------------------------------------------------------------------
 * Convenience: run a boolean straight from two flat triangle soups
 * --------------------------------------------------------------------- */
function csgFromTriangleSoups(op, positionsA, positionsB, opts) {
  const A = csgPolygonsFromPositions(positionsA);
  const B = csgPolygonsFromPositions(positionsB);
  const raw = csgBooleanPolygons(op, A.polygons, B.polygons);
  const mesh = finalizePolygons(raw, opts);
  mesh.stats.inputSkipped = A.skipped + B.skipped;
  return mesh;
}

export {
  CSG_EPS,
  v3add, v3sub, v3scale, v3dot, v3cross, v3len, v3norm, v3lerp,
  planeFromPoints, planeFlip, planeClone, polygonClone, polygonFlip, splitPolygon,
  CsgNode, csgBooleanPolygons, csgPolygonsFromPositions, repairTJunctions, dedupeIndexedTris, collapseMicroVertices, finalizePolygons,
  analyzeMesh, csgFromTriangleSoups,
};