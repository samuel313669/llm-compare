// Earcut Polygon Triangulation with Holes + Interior Conforming Edge Subdivision
// Produces watertight, manifold, smoothly subdivided 2D triangle meshes for any
// concave contour set with holes (perfect for Puppet Pin deformation & 3D Hammer Impact dents!).

import { classifyContoursWithHoles, signedArea } from './bezier.js';

// --- Compact Earcut implementation (Mapbox Earcut algorithm, self-contained) ---
class Node {
  constructor(i, x, y) {
    this.i = i;
    this.x = x;
    this.y = y;
    this.prev = null;
    this.next = null;
    this.z = 0;
    this.prevZ = null;
    this.nextZ = null;
    this.steiner = false;
  }
}

function area2(p, q, r) {
  return (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y);
}
function equals(p1, p2) {
  return p1.x === p2.x && p1.y === p2.y;
}
function insertNode(i, x, y, last) {
  const p = new Node(i, x, y);
  if (!last) {
    p.prev = p;
    p.next = p;
  } else {
    p.next = last.next;
    p.prev = last;
    last.next.prev = p;
    last.next = p;
  }
  return p;
}
function removeNode(p) {
  p.next.prev = p.prev;
  p.prev.next = p.next;
  if (p.prevZ) p.prevZ.nextZ = p.nextZ;
  if (p.nextZ) p.nextZ.prevZ = p.prevZ;
}
function linkedList(data, start, end, dim, clockwise) {
  let sum = 0;
  for (let i = start, j = end - dim; i < end; i += dim) {
    sum += (data[j] - data[i]) * (data[i + 1] + data[j + 1]);
    j = i;
  }
  let last = null;
  if (clockwise === (sum > 0)) {
    for (let i = start; i < end; i += dim) last = insertNode(i / dim, data[i], data[i + 1], last);
  } else {
    for (let i = end - dim; i >= start; i -= dim) last = insertNode(i / dim, data[i], data[i + 1], last);
  }
  if (last && equals(last, last.next)) {
    removeNode(last);
    last = last.next;
  }
  return last;
}
function filterPoints(start, end) {
  if (!start) return start;
  if (!end) end = start;
  let p = start, again;
  do {
    again = false;
    if (!p.steiner && (equals(p, p.next) || area2(p.prev, p, p.next) === 0)) {
      removeNode(p);
      p = end = p.prev;
      if (p === p.next) break;
      again = true;
    } else {
      p = p.next;
    }
  } while (again || p !== end);
  return end;
}
function pointInTriangle(ax, ay, bx, by, cx, cy, px, py) {
  return (cx - px) * (ay - py) >= (ax - px) * (cy - py) &&
         (ax - px) * (by - py) >= (bx - px) * (ay - py) &&
         (bx - px) * (cy - py) >= (cx - px) * (by - py);
}
function isEar(ear) {
  const a = ear.prev, b = ear, c = ear.next;
  if (area2(a, b, c) >= 0) return false;
  const ax = a.x, bx = b.x, cx = c.x, ay = a.y, by = b.y, cy = c.y;
  const x0 = Math.min(ax, bx, cx), y0 = Math.min(ay, by, cy);
  const x1 = Math.max(ax, bx, cx), y1 = Math.max(ay, by, cy);
  let p = c.next;
  while (p !== a) {
    if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 &&
        pointInTriangle(ax, ay, bx, by, cx, cy, p.x, p.y) &&
        area2(p.prev, p, p.next) >= 0) return false;
    p = p.next;
  }
  return true;
}
function sign(num) { return num > 0 ? 1 : num < 0 ? -1 : 0; }
function onSegment(p, q, r) {
  return q.x <= Math.max(p.x, r.x) && q.x >= Math.min(p.x, r.x) && q.y <= Math.max(p.y, r.y) && q.y >= Math.min(p.y, r.y);
}
function intersects(p1, q1, p2, q2) {
  const o1 = sign(area2(p1, q1, p2));
  const o2 = sign(area2(p1, q1, q2));
  const o3 = sign(area2(p2, q2, p1));
  const o4 = sign(area2(p2, q2, q1));
  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(p1, p2, q1)) return true;
  if (o2 === 0 && onSegment(p1, q2, q1)) return true;
  if (o3 === 0 && onSegment(p2, p1, q2)) return true;
  if (o4 === 0 && onSegment(p2, q1, q2)) return true;
  return false;
}
function intersectsPolygon(a, b) {
  let p = a;
  do {
    if (p.i !== a.i && p.next.i !== a.i && p.i !== b.i && p.next.i !== b.i && intersects(p, p.next, a, b)) return true;
    p = p.next;
  } while (p !== a);
  return false;
}
function locallyInside(a, b) {
  return area2(a.prev, a, a.next) < 0
    ? area2(a, b, a.next) >= 0 && area2(a, a.prev, b) >= 0
    : area2(a, b, a.prev) < 0 || area2(a, a.next, b) < 0;
}
function middleInside(a, b) {
  let p = a, inside = false;
  const px = (a.x + b.x) / 2, py = (a.y + b.y) / 2;
  do {
    if (((p.y > py) !== (p.next.y > py)) && p.next.y !== p.y &&
        (px < (p.next.x - p.x) * (py - p.y) / (p.next.y - p.y) + p.x)) inside = !inside;
    p = p.next;
  } while (p !== a);
  return inside;
}
function isValidDiagonal(a, b) {
  return a.next.i !== b.i && a.prev.i !== b.i && !intersectsPolygon(a, b) &&
    ((locallyInside(a, b) && locallyInside(b, a) && middleInside(a, b) &&
      (area2(a.prev, a, b.prev) || area2(a, b.prev, b))) ||
      (equals(a, b) && area2(a.prev, a, a.next) > 0 && area2(b.prev, b, b.next) > 0));
}
function splitPolygon(a, b) {
  const a2 = new Node(a.i, a.x, a.y), b2 = new Node(b.i, b.x, b.y);
  const an = a.next, bp = b.prev;
  a.next = b; b.prev = a;
  a2.next = an; an.prev = a2;
  b2.next = a2; a2.prev = b2;
  bp.next = b2; b2.prev = bp;
  return b2;
}
function sectorContainsSector(m, p) {
  return area2(m.prev, m, p.prev) < 0 && area2(p.next, m, m.next) < 0;
}
function findHoleBridge(hole, outerNode) {
  let p = outerNode;
  const hx = hole.x, hy = hole.y;
  let qx = -Infinity, m = null;
  do {
    if (hy <= p.y && hy >= p.next.y && p.next.y !== p.y) {
      const x = p.x + (hy - p.y) * (p.next.x - p.x) / (p.next.y - p.y);
      if (x <= hx && x > qx) {
        qx = x;
        m = p.x < p.next.x ? p : p.next;
        if (x === hx) return m;
      }
    }
    p = p.next;
  } while (p !== outerNode);
  if (!m) return null;
  const stop = m, mx = m.x, my = m.y;
  let tanMin = Infinity;
  p = m;
  do {
    if (hx >= p.x && p.x >= mx && hx !== p.x &&
        pointInTriangle(hy < my ? hx : qx, hy, mx, my, hy < my ? qx : hx, hy, p.x, p.y)) {
      const tan = Math.abs(hy - p.y) / (hx - p.x);
      if (locallyInside(p, hole) && (tan < tanMin || (tan === tanMin && (p.x > m.x || (p.x === m.x && sectorContainsSector(m, p)))))) {
        m = p;
        tanMin = tan;
      }
    }
    p = p.next;
  } while (p !== stop);
  return m;
}
function eliminateHole(hole, outerNode) {
  const bridge = findHoleBridge(hole, outerNode);
  if (!bridge) return outerNode;
  const bridgeReverse = splitPolygon(bridge, hole);
  filterPoints(bridgeReverse, bridgeReverse.next);
  return filterPoints(bridge, bridge.next);
}
function getLeftmost(start) {
  let p = start, leftmost = start;
  do {
    if (p.x < leftmost.x || (p.x === leftmost.x && p.y < leftmost.y)) leftmost = p;
    p = p.next;
  } while (p !== start);
  return leftmost;
}
function cureLocalIntersections(start, triangles) {
  let p = start;
  do {
    const a = p.prev, b = p.next.next;
    if (!equals(a, b) && intersects(a, p, p.next, b) && locallyInside(a, b) && locallyInside(b, a)) {
      triangles.push(a.i, p.i, b.i);
      removeNode(p);
      removeNode(p.next);
      p = start = b;
    }
    p = p.next;
  } while (p !== start);
  return filterPoints(p);
}
function earcutLinked(ear, triangles, pass = 0) {
  if (!ear) return;
  let stop = ear;
  while (ear.prev !== ear.next) {
    const prev = ear.prev, next = ear.next;
    if (isEar(ear)) {
      triangles.push(prev.i, ear.i, next.i);
      removeNode(ear);
      ear = next.next;
      stop = next.next;
      continue;
    }
    ear = next;
    if (ear === stop) {
      if (!pass) {
        earcutLinked(filterPoints(ear), triangles, 1);
      } else if (pass === 1) {
        ear = cureLocalIntersections(filterPoints(ear), triangles);
        earcutLinked(ear, triangles, 2);
      } else if (pass === 2) {
        // Split polygon along valid diagonal
        let a = ear;
        outerLoop: do {
          let b = a.next.next;
          while (b !== a.prev) {
            if (a.i !== b.i && isValidDiagonal(a, b)) {
              let c = splitPolygon(a, b);
              a = filterPoints(a, a.next);
              c = filterPoints(c, c.next);
              earcutLinked(a, triangles, 0);
              earcutLinked(c, triangles, 0);
              break outerLoop;
            }
            b = b.next;
          }
          a = a.next;
        } while (a !== ear);
      }
      break;
    }
  }
}

export function earcut(data, holeIndices = null, dim = 2) {
  const hasHoles = holeIndices && holeIndices.length;
  const outerLen = hasHoles ? holeIndices[0] * dim : data.length;
  let outerNode = linkedList(data, 0, outerLen, dim, true);
  const triangles = [];
  if (!outerNode || outerNode.next === outerNode.prev) return triangles;
  if (hasHoles) {
    const queue = [];
    for (let i = 0, len = holeIndices.length; i < len; i++) {
      const start = holeIndices[i] * dim;
      const end = i < len - 1 ? holeIndices[i + 1] * dim : data.length;
      const list = linkedList(data, start, end, dim, false);
      if (list === list.next) list.steiner = true;
      queue.push(getLeftmost(list));
    }
    queue.sort((a, b) => a.x - b.x);
    for (let i = 0; i < queue.length; i++) {
      outerNode = eliminateHole(queue[i], outerNode);
    }
  }
  earcutLinked(outerNode, triangles, 0);
  return triangles;
}

// Subdivide boundary edges longer than maxEdgeLen before earcut so boundary & sidewalls match cleanly
export function subdivideRing(pts, maxEdgeLen = 28) {
  if (maxEdgeLen <= 0) return pts.map(p => [p[0], p[1]]);
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    out.push([a[0], a[1]]);
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d > maxEdgeLen) {
      const steps = Math.min(24, Math.ceil(d / maxEdgeLen));
      for (let s = 1; s < steps; s++) {
        const f = s / steps;
        out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      }
    }
  }
  return out;
}

// Triangulate a single outer + holes shape, then apply conforming interior edge bisection
// so Puppet Pins & 3D Hammer Impact deformations stay smooth across large flat spans!
export function triangulateShapeWithSubdivision(outerPts, holesPts = [], maxEdgeLen = 30) {
  const outer = subdivideRing(outerPts, maxEdgeLen);
  const holes = holesPts.map(h => subdivideRing(h, maxEdgeLen));

  const flat = [];
  const vertices = [];
  const holeIndices = [];

  for (const p of outer) { flat.push(p[0], p[1]); vertices.push([p[0], p[1]]); }
  for (const h of holes) {
    holeIndices.push(vertices.length);
    for (const p of h) { flat.push(p[0], p[1]); vertices.push([p[0], p[1]]); }
  }

  const boundaryCount = vertices.length;
  const rawIdx = earcut(flat, holeIndices.length ? holeIndices : null, 2);
  let tris = [];
  for (let i = 0; i < rawIdx.length; i += 3) {
    const a = rawIdx[i], b = rawIdx[i + 1], c = rawIdx[i + 2];
    const pa = vertices[a], pb = vertices[b], pc = vertices[c];
    const cross = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0]);
    if (Math.abs(cross) < 1e-4) continue;
    // Normalize winding so cross > 0 (CW in Y-down -> front facing toward camera at -Z!)
    tris.push(cross > 0 ? [a, b, c] : [a, c, b]);
  }

  // Conforming interior edge bisection (splits ONLY shared interior edges longer than maxEdgeLen;
  // boundary edges are preserved verbatim so 3D bevel/sidewalls stay 100% watertight!)
  if (maxEdgeLen > 0 && tris.length > 0) {
    const maxLen2 = maxEdgeLen * maxEdgeLen * 1.35;
    for (let pass = 0; pass < 3; pass++) {
      // Map undirected edge key -> list of triangle indices sharing it
      const edgeTris = new Map();
      const eKey = (u, v) => u < v ? `${u}_${v}` : `${v}_${u}`;
      for (let ti = 0; ti < tris.length; ti++) {
        const [a, b, c] = tris[ti];
        for (const [u, v] of [[a, b], [b, c], [c, a]]) {
          const k = eKey(u, v);
          let arr = edgeTris.get(k);
          if (!arr) { arr = []; edgeTris.set(k, arr); }
          arr.push(ti);
        }
      }
      // Find interior edges (shared by 2 triangles) that exceed threshold
      const splitMid = new Map();
      for (const [k, arr] of edgeTris.entries()) {
        if (arr.length !== 2) continue; // boundary edge -> keep intact!
        const [uStr, vStr] = k.split('_');
        const u = +uStr, v = +vStr;
        const pu = vertices[u], pv = vertices[v];
        const d2 = (pu[0] - pv[0]) ** 2 + (pu[1] - pv[1]) ** 2;
        if (d2 > maxLen2) {
          const midIdx = vertices.length;
          vertices.push([(pu[0] + pv[0]) * 0.5, (pu[1] + pv[1]) * 0.5]);
          splitMid.set(k, midIdx);
        }
      }
      if (splitMid.size === 0) break;

      const nextTris = [];
      for (const [a, b, c] of tris) {
        const mab = splitMid.get(eKey(a, b));
        const mbc = splitMid.get(eKey(b, c));
        const mca = splitMid.get(eKey(c, a));
        const count = (mab !== undefined ? 1 : 0) + (mbc !== undefined ? 1 : 0) + (mca !== undefined ? 1 : 0);
        if (count === 0) {
          nextTris.push([a, b, c]);
        } else if (count === 3) {
          nextTris.push([a, mab, mca], [mab, b, mbc], [mca, mbc, c], [mab, mbc, mca]);
        } else if (count === 2) {
          // Rotate so the unsplit edge is (c, a)
          if (mab === undefined) {
            nextTris.push([c, mca, mbc], [a, b, mbc], [a, mbc, mca]);
          } else if (mbc === undefined) {
            nextTris.push([a, mab, mca], [b, c, mca], [b, mca, mab]);
          } else {
            nextTris.push([b, mbc, mab], [c, a, mab], [c, mab, mbc]);
          }
        } else {
          // 1 split edge -> 2 triangles
          if (mab !== undefined) nextTris.push([a, mab, c], [mab, b, c]);
          else if (mbc !== undefined) nextTris.push([b, mbc, a], [mbc, c, a]);
          else nextTris.push([c, mca, b], [mca, a, b]);
        }
      }
      tris = nextTris;
      if (vertices.length > 5500) break;
    }

    // One gentle pass of interior-only Laplacian relaxation (only accepts moves keeping all incident triangle areas > 0)
    if (vertices.length > boundaryCount) {
      const neighbors = Array.from({ length: vertices.length }, () => new Set());
      const incTris = Array.from({ length: vertices.length }, () => []);
      for (let ti = 0; ti < tris.length; ti++) {
        const [a, b, c] = tris[ti];
        neighbors[a].add(b); neighbors[a].add(c);
        neighbors[b].add(a); neighbors[b].add(c);
        neighbors[c].add(a); neighbors[c].add(b);
        incTris[a].push(ti); incTris[b].push(ti); incTris[c].push(ti);
      }
      for (let vi = boundaryCount; vi < vertices.length; vi++) {
        const nb = neighbors[vi];
        if (nb.size < 3) continue;
        let sx = 0, sy = 0;
        for (const nIdx of nb) { sx += vertices[nIdx][0]; sy += vertices[nIdx][1]; }
        const nx = vertices[vi][0] * 0.5 + (sx / nb.size) * 0.5;
        const ny = vertices[vi][1] * 0.5 + (sy / nb.size) * 0.5;
        const old = vertices[vi];
        vertices[vi] = [nx, ny];
        let valid = true;
        for (const ti of incTris[vi]) {
          const [a, b, c] = tris[ti];
          const pa = vertices[a], pb = vertices[b], pc = vertices[c];
          if ((pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0]) <= 0.1) {
            valid = false; break;
          }
        }
        if (!valid) vertices[vi] = old;
      }
    }
  }

  return { outer, holes, vertices, triangles: tris, boundaryCount };
}

// Triangulate a full contour list (multiple outers + holes) into a single combined 2D mesh
export function triangulateContours2D(contours, maxEdgeLen = 32) {
  const shapes = classifyContoursWithHoles(contours);
  const vertices = [];
  const indices = [];
  for (const s of shapes) {
    const res = triangulateShapeWithSubdivision(s.outer, s.holes, maxEdgeLen);
    const base = vertices.length;
    for (const v of res.vertices) vertices.push([v[0], v[1]]);
    for (const [a, b, c] of res.triangles) indices.push(base + a, base + b, base + c);
  }
  return { vertices, indices };
}
