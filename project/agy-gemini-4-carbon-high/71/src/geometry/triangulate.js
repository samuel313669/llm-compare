// 2D Concave Polygon & Hole Triangulation with Watertight Boundary Subdivision & Interior Refinement

import { vec2Dist, lerp, EPSILON } from '../math/vecMat.js';
import { flattenContour, polygonSignedArea } from './vector2d.js';

export function pointInPolygon2D(pt, ring) {
  let inside = false;
  const x = pt[0], y = pt[1];
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-18) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

// Subdivide closed polygon edges so no boundary segment exceeds maxSegLen (keeps caps & sidewalls 100% watertight!)
export function subdivideRing(ring, maxSegLen = 14) {
  if (!ring || ring.length < 3) return ring || [];
  const out = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const d = vec2Dist(a, b);
    if (d < 1e-4) continue;
    const steps = maxSegLen > 0 ? Math.max(1, Math.ceil(d / maxSegLen)) : 1;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
    }
  }
  return out;
}

// Classify arbitrary closed contours into [{ outer: [[x,y]...], holes: [ [[x,y]...], ... ] }]
// Outer ring enforced positive signed area (+X right, +Y down => CW visually / positive x0*y1-x1*y0),
// Hole rings enforced negative signed area.
export function classifyContoursWithHoles(contours, curveSteps = 10, maxBoundarySeg = 14) {
  const rings = [];
  for (const c of contours || []) {
    const flat = flattenContour(c, curveSteps);
    if (flat.points.length < 3) continue;
    // Open contours: skip unless already thickened into closed stroke
    if (!c.closed && vec2Dist(flat.points[0], flat.points[flat.points.length - 1]) > 2.0) {
      continue;
    }
    const clean = [];
    for (const p of flat.points) {
      if (!clean.length || vec2Dist(p, clean[clean.length - 1]) > 0.15) {
        clean.push([p[0], p[1]]);
      }
    }
    if (clean.length > 2 && vec2Dist(clean[0], clean[clean.length - 1]) <= 0.15) {
      clean.pop();
    }
    if (clean.length < 3) continue;
    const sub = subdivideRing(clean, maxBoundarySeg);
    if (sub.length < 3) continue;
    const area = polygonSignedArea(sub);
    if (Math.abs(area) < 0.5) continue;
    rings.push({ pts: sub, absArea: Math.abs(area), rawArea: area });
  }

  // Sort largest area first to compute nesting tree
  rings.sort((a, b) => b.absArea - a.absArea);

  const parents = new Array(rings.length).fill(-1);
  const depths = new Array(rings.length).fill(0);

  for (let i = 0; i < rings.length; i++) {
    const samplePt = rings[i].pts[0];
    for (let j = i - 1; j >= 0; j--) {
      if (pointInPolygon2D(samplePt, rings[j].pts)) {
        parents[i] = j;
        depths[i] = depths[j] + 1;
        break;
      }
    }
  }

  const shapesMap = new Map();
  for (let i = 0; i < rings.length; i++) {
    if (depths[i] % 2 === 0) {
      const outerPts = rings[i].pts.slice();
      if (polygonSignedArea(outerPts) < 0) outerPts.reverse();
      shapesMap.set(i, { outer: outerPts, holes: [] });
    }
  }

  for (let i = 0; i < rings.length; i++) {
    if (depths[i] % 2 === 1 && parents[i] >= 0) {
      const parentShape = shapesMap.get(parents[i]);
      if (parentShape) {
        const holePts = rings[i].pts.slice();
        if (polygonSignedArea(holePts) > 0) holePts.reverse();
        parentShape.holes.push(holePts);
      }
    }
  }

  return Array.from(shapesMap.values());
}

function cross2D(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function pointInTriangle2D(p, a, b, c) {
  const c1 = cross2D(a, b, p);
  const c2 = cross2D(b, c, p);
  const c3 = cross2D(c, a, p);
  return c1 >= -1e-6 && c2 >= -1e-6 && c3 >= -1e-6;
}

function segmentsProperlyIntersect(a, b, c, d) {
  const d1 = cross2D(c, d, a);
  const d2 = cross2D(c, d, b);
  const d3 = cross2D(a, b, c);
  const d4 = cross2D(a, b, d);
  if (((d1 > 1e-6 && d2 < -1e-6) || (d1 < -1e-6 && d2 > 1e-6)) &&
      ((d3 > 1e-6 && d4 < -1e-6) || (d3 < -1e-6 && d4 > 1e-6))) {
    return true;
  }
  return false;
}

// Bridge holes into outer polygon (vertices array contains exact original vertices with indices!)
function bridgeHoleIntoOuter(outerIndices, holeIndices, vertices) {
  // Find rightmost vertex in hole
  let hBestPos = 0;
  let maxHX = -Infinity;
  for (let i = 0; i < holeIndices.length; i++) {
    const x = vertices[holeIndices[i]][0];
    if (x > maxHX) {
      maxHX = x;
      hBestPos = i;
    }
  }
  const M = vertices[holeIndices[hBestPos]];

  // Cast ray +X from M against all outer edges to find closest visible bridge point
  let bestOuterPos = -1;
  let minRayX = Infinity;
  let intersectEdgeStartPos = -1;
  let intersectPoint = null;

  const n = outerIndices.length;
  for (let i = 0; i < n; i++) {
    const pA = vertices[outerIndices[i]];
    const pB = vertices[outerIndices[(i + 1) % n]];
    if ((pA[1] <= M[1] && pB[1] >= M[1]) || (pB[1] <= M[1] && pA[1] >= M[1])) {
      if (Math.abs(pB[1] - pA[1]) < 1e-8) {
        const rx = Math.min(pA[0], pB[0]);
        if (rx >= M[0] - 1e-5 && rx < minRayX) {
          minRayX = rx;
          bestOuterPos = pA[0] < pB[0] ? i : (i + 1) % n;
          intersectEdgeStartPos = -1;
        }
      } else {
        const t = (M[1] - pA[1]) / (pB[1] - pA[1]);
        if (t >= -1e-5 && t <= 1 + 1e-5) {
          const ix = pA[0] + t * (pB[0] - pA[0]);
          if (ix >= M[0] - 1e-5 && ix < minRayX) {
            minRayX = ix;
            intersectPoint = [ix, M[1]];
            intersectEdgeStartPos = i;
            bestOuterPos = pA[0] >= pB[0] ? i : (i + 1) % n;
          }
        }
      }
    }
  }

  if (bestOuterPos < 0) {
    // Fallback: closest outer vertex to M
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      const d = vec2Dist(M, vertices[outerIndices[i]]);
      if (d < bestD) { bestD = d; bestOuterPos = i; }
    }
  } else if (intersectEdgeStartPos >= 0 && intersectPoint) {
    // Check if any reflex outer vertex lies inside triangle (M, intersectPoint, P)
    const P = vertices[outerIndices[bestOuterPos]];
    const triA = M;
    const triB = intersectPoint[1] <= P[1] ? intersectPoint : P;
    const triC = intersectPoint[1] <= P[1] ? P : intersectPoint;
    if (cross2D(triA, triB, triC) < 0) {
      const tmp = [triB[0], triB[1]];
      triB[0] = triC[0]; triB[1] = triC[1];
      triC[0] = tmp[0]; triC[1] = tmp[1];
    }
    let minAngleTan = Infinity;
    let minDist = Infinity;
    for (let i = 0; i < n; i++) {
      const V = vertices[outerIndices[i]];
      if (V[0] < M[0] || (V[0] === P[0] && V[1] === P[1])) continue;
      if (pointInTriangle2D(V, triA, triB, triC)) {
        const dx = V[0] - M[0];
        const dy = Math.abs(V[1] - M[1]);
        const tan = dx > 1e-6 ? dy / dx : Infinity;
        const dist = Math.hypot(dx, dy);
        if (tan < minAngleTan - 1e-6 || (Math.abs(tan - minAngleTan) <= 1e-6 && dist < minDist)) {
          minAngleTan = tan;
          minDist = dist;
          bestOuterPos = i;
        }
      }
    }
  }

  // Splice hole loop at bestOuterPos -> hBestPos -> ... -> hBestPos -> bestOuterPos
  const merged = [];
  for (let i = 0; i <= bestOuterPos; i++) {
    merged.push(outerIndices[i]);
  }
  for (let i = 0; i <= holeIndices.length; i++) {
    merged.push(holeIndices[(hBestPos + i) % holeIndices.length]);
  }
  for (let i = bestOuterPos; i < outerIndices.length; i++) {
    merged.push(outerIndices[i]);
  }
  return merged;
}

export function earClipIndices(ringIndices, vertices) {
  const list = ringIndices.slice();
  const tris = [];
  if (list.length < 3) return tris;

  let guard = list.length * list.length * 3 + 64;
  let i = 0;

  while (list.length > 3 && guard-- > 0) {
    const len = list.length;
    const prevIdx = list[(i - 1 + len) % len];
    const curIdx = list[i % len];
    const nextIdx = list[(i + 1) % len];

    // Collapse collinear/duplicate consecutive indices
    const pA = vertices[prevIdx];
    const pB = vertices[curIdx];
    const pC = vertices[nextIdx];
    if (vec2Dist(pA, pB) < 1e-5 || vec2Dist(pB, pC) < 1e-5) {
      list.splice(i % len, 1);
      i = i % Math.max(1, list.length);
      continue;
    }

    const area2 = cross2D(pA, pB, pC);
    if (area2 > 1e-6) {
      let isEar = true;
      for (let k = 0; k < len; k++) {
        const testIdx = list[k];
        if (testIdx === prevIdx || testIdx === curIdx || testIdx === nextIdx) continue;
        const pTest = vertices[testIdx];
        if (vec2Dist(pTest, pA) < 1e-5 || vec2Dist(pTest, pB) < 1e-5 || vec2Dist(pTest, pC) < 1e-5) {
          continue;
        }
        if (pointInTriangle2D(pTest, pA, pB, pC)) {
          isEar = false;
          break;
        }
      }
      if (isEar) {
        tris.push(prevIdx, curIdx, nextIdx);
        list.splice(i % len, 1);
        i = i % list.length;
        continue;
      }
    }
    i = (i + 1) % len;
    // Relax ear test if numerical degeneracy prevents progress on last cycle
    if (guard < len + 2 && list.length > 3) {
      // Force clip most convex vertex
      let bestK = 0, bestCross = -Infinity;
      for (let k = 0; k < list.length; k++) {
        const a = vertices[list[(k - 1 + list.length) % list.length]];
        const b = vertices[list[k]];
        const c = vertices[list[(k + 1) % list.length]];
        const cr = cross2D(a, b, c);
        if (cr > bestCross) { bestCross = cr; bestK = k; }
      }
      const l2 = list.length;
      tris.push(list[(bestK - 1 + l2) % l2], list[bestK], list[(bestK + 1) % l2]);
      list.splice(bestK, 1);
      i = 0;
    }
  }

  if (list.length === 3) {
    const a = vertices[list[0]], b = vertices[list[1]], c = vertices[list[2]];
    if (Math.abs(cross2D(a, b, c)) > 1e-6) {
      tris.push(list[0], list[1], list[2]);
    }
  }
  void segmentsProperlyIntersect;
  return tris;
}

// Subdivide interior triangles (preserving boundary edges untouched so 3D extrusion remains 100% watertight!)
function refineInteriorMesh(vertices, triangles, boundaryEdgeSet, maxInteriorEdge = 24, maxPasses = 2) {
  let tris = triangles;
  for (let pass = 0; pass < maxPasses; pass++) {
    const midpointMap = new Map();
    const edgeKey = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);

    const getMidIdx = (a, b) => {
      const k = edgeKey(a, b);
      if (boundaryEdgeSet.has(k)) return -1; // Never split boundary edge here!
      const len = vec2Dist(vertices[a], vertices[b]);
      if (len <= maxInteriorEdge) return -1;
      if (midpointMap.has(k)) return midpointMap.get(k);
      const va = vertices[a], vb = vertices[b];
      const idx = vertices.length;
      vertices.push([(va[0] + vb[0]) * 0.5, (va[1] + vb[1]) * 0.5]);
      midpointMap.set(k, idx);
      return idx;
    };

    const nextTris = [];
    let splits = 0;
    for (let t = 0; t < tris.length; t += 3) {
      const i0 = tris[t], i1 = tris[t + 1], i2 = tris[t + 2];
      const m01 = getMidIdx(i0, i1);
      const m12 = getMidIdx(i1, i2);
      const m20 = getMidIdx(i2, i0);
      const mask = (m01 >= 0 ? 1 : 0) | (m12 >= 0 ? 2 : 0) | (m20 >= 0 ? 4 : 0);

      if (mask === 0) {
        nextTris.push(i0, i1, i2);
      } else if (mask === 7) {
        splits++;
        nextTris.push(i0, m01, m20, m01, i1, m12, m20, m12, i2, m01, m12, m20);
      } else if (mask === 1) {
        splits++;
        nextTris.push(i0, m01, i2, m01, i1, i2);
      } else if (mask === 2) {
        splits++;
        nextTris.push(i0, i1, m12, i0, m12, i2);
      } else if (mask === 4) {
        splits++;
        nextTris.push(i0, i1, m20, m20, i1, i2);
      } else if (mask === 3) { // m01 & m12
        splits++;
        nextTris.push(m01, i1, m12, i0, m01, m12, i0, m12, i2);
      } else if (mask === 6) { // m12 & m20
        splits++;
        nextTris.push(m20, m12, i2, i0, i1, m12, i0, m12, m20);
      } else if (mask === 5) { // m01 & m20
        splits++;
        nextTris.push(i0, m01, m20, m01, i1, i2, m01, i2, m20);
      }
    }
    tris = nextTris;
    if (splits === 0) break;
  }
  return tris;
}

// Main entry: Triangulates concave shapes with multiple contours & holes!
// Returns { vertices: [[x,y], ...], indices: [i0,i1,i2,...], boundaryLoops: [ { indices: [...], isHole: bool } ] }
export function triangulateContours(contours, opts = {}) {
  const curveSteps = opts.curveSteps ?? 10;
  const maxBoundarySeg = opts.maxBoundarySeg ?? 14;
  const refineInterior = opts.refineInterior !== false;
  const maxInteriorEdge = opts.maxInteriorEdge ?? 24;

  const classified = classifyContoursWithHoles(contours, curveSteps, maxBoundarySeg);
  const vertices = [];
  const allTris = [];
  const boundaryLoops = [];
  const boundaryEdgeSet = new Set();
  const edgeKey = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);

  for (const shape of classified) {
    const outerIdx = [];
    for (const p of shape.outer) {
      outerIdx.push(vertices.length);
      vertices.push([p[0], p[1]]);
    }
    for (let i = 0; i < outerIdx.length; i++) {
      boundaryEdgeSet.add(edgeKey(outerIdx[i], outerIdx[(i + 1) % outerIdx.length]));
    }
    boundaryLoops.push({ indices: outerIdx.slice(), isHole: false });

    // Sort holes right-to-left by max X before bridging!
    const holeEntries = shape.holes.map((hPts) => {
      let maxX = -Infinity;
      for (const p of hPts) if (p[0] > maxX) maxX = p[0];
      const hIdx = [];
      for (const p of hPts) {
        hIdx.push(vertices.length);
        vertices.push([p[0], p[1]]);
      }
      for (let i = 0; i < hIdx.length; i++) {
        boundaryEdgeSet.add(edgeKey(hIdx[i], hIdx[(i + 1) % hIdx.length]));
      }
      boundaryLoops.push({ indices: hIdx.slice(), isHole: true });
      return { maxX, hIdx };
    });
    holeEntries.sort((a, b) => b.maxX - a.maxX);

    let mergedRing = outerIdx;
    for (const h of holeEntries) {
      mergedRing = bridgeHoleIntoOuter(mergedRing, h.hIdx, vertices);
    }

    const shapeTris = earClipIndices(mergedRing, vertices);
    allTris.push(...shapeTris);
  }

  let finalTris = allTris;
  if (refineInterior && finalTris.length > 0 && vertices.length < 2500) {
    finalTris = refineInteriorMesh(vertices, finalTris, boundaryEdgeSet, maxInteriorEdge, 2);
  }
  void EPSILON;
  return {
    vertices,
    indices: finalTris,
    boundaryLoops
  };
}
