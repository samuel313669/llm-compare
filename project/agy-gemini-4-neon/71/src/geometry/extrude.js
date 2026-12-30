// Real 3D Extrusion Engine for Closed Contours with Concavity & Holes:
// - Subdivided Front & Back Caps (watertight Earcut + interior subdivision)
// - Multi-segment Bevel Rings (miter-clamped outward normals for outer & hole rings)
// - Subdivided Sidewalls along depth
// - Procedural 3D Primitives (Beveled Anvil, Forging Hammer, Box, Plane, Sphere)
// - Smooth/Creased Normal Recomputation & Area-Weighted Surface CDF for Particle Emission

import { classifyContoursWithHoles } from './bezier.js';
import { triangulateShapeWithSubdivision } from './triangulate.js';
import { clamp, v3Cross, v3Norm } from '../core/math.js';

// Compute miter-clamped outward 2D unit offset normal for each vertex of a ring.
// In Y-down coordinates: outer rings are CW -> outward normal of edge (dx, dy) is (dy, -dx)/len.
// Hole rings are CCW -> (dy, -dx)/len STILL points outward from the solid into the hole!
function computeRingOutwardNormals(ring) {
  const n = ring.length;
  const edgeN = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    edgeN[i] = [dy / len, -dx / len];
  }
  const vNorms = new Array(n);
  for (let i = 0; i < n; i++) {
    const nPrev = edgeN[(i - 1 + n) % n];
    const nCur = edgeN[i];
    let nx = nPrev[0] + nCur[0];
    let ny = nPrev[1] + nCur[1];
    const len = Math.hypot(nx, ny);
    if (len < 1e-4) {
      vNorms[i] = [nCur[0], nCur[1], 1];
    } else {
      nx /= len; ny /= len;
      const dot = nx * nCur[0] + ny * nCur[1];
      const miter = clamp(1 / Math.max(0.45, dot), 1, 1.85);
      vNorms[i] = [nx, ny, miter];
    }
  }
  return vNorms;
}

// Compute safe maximum bevel inset/outset so thin Chinese strokes do not self-intersect
function estimateSafeBevel(ring, requestedBevel) {
  if (requestedBevel <= 0.1 || ring.length < 3) return 0;
  let minEdge = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d > 0.5 && d < minEdge) minEdge = d;
  }
  // Keep bevel modest enough to look super crisp & sculpted without folding thin serifs
  return clamp(requestedBevel, 0, Math.min(28, Math.max(3, minEdge * 0.45)));
}

const _extrudeCache = new Map();
function contourSignature(contours) {
  let h = contours.length * 2654435761;
  for (let i = 0; i < contours.length; i++) {
    const pts = contours[i].points;
    const n = pts.length;
    h = (Math.imul(h ^ n, 16777619)) >>> 0;
    if (n > 0) {
      const p0 = pts[0], pm = pts[n >> 1], pl = pts[n - 1];
      h = (Math.imul(h ^ Math.round(p0[0] * 10), 16777619)) >>> 0;
      h = (Math.imul(h ^ Math.round(p0[1] * 10), 16777619)) >>> 0;
      h = (Math.imul(h ^ Math.round(pm[0] * 10), 16777619)) >>> 0;
      h = (Math.imul(h ^ Math.round(pl[1] * 10), 16777619)) >>> 0;
    }
  }
  return h;
}

// Extrude 2D contours (with concavity and holes) into a watertight 3D mesh!
export function extrudeContoursToMesh(contours, opts = {}) {
  const rawDepth = Math.max(0, Number(opts.depth ?? 70));
  const rawBevel = Math.max(0, Math.min(Number(opts.bevelSize ?? 7), rawDepth * 0.42));
  const qDepthKey = Math.round(rawDepth * 2);
  const qBevelKey = Math.round(rawBevel * 4);
  const depth = qDepthKey / 2;
  const bevelReq = qBevelKey / 4;
  const bevelSegs = clamp(Math.round(opts.bevelSegments ?? 3), 1, 5);
  const maxEdgeLen = Math.max(34, opts.subdivideStep ?? 38);
  const depthSubdivs = Math.max(1, Math.min(4, Math.round(depth / 36)));

  if (!contours || contours.length === 0) return createEmptyMesh();
  const cacheKey = `${contourSignature(contours)}|${qDepthKey}|${qBevelKey}|${bevelSegs}|${maxEdgeLen}`;
  if (_extrudeCache.has(cacheKey)) return _extrudeCache.get(cacheKey);

  const shapes = classifyContoursWithHoles(contours);
  if (shapes.length === 0) return createEmptyMesh();

  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  // Track bevel/heat-edge factor per vertex (0 on flat cap center, 1 on bevel/rim!) in uv or auxiliary attr
  const bounds = { minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity };

  const pushVert = (x, y, z, nx, ny, nz, u, v) => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    uvs.push(u, v);
    if (x < bounds.minX) bounds.minX = x;
    if (y < bounds.minY) bounds.minY = y;
    if (z < bounds.minZ) bounds.minZ = z;
    if (x > bounds.maxX) bounds.maxX = x;
    if (y > bounds.maxY) bounds.maxY = y;
    if (z > bounds.maxZ) bounds.maxZ = z;
    return idx;
  };

  // Compute global 2D bounds for clean UVs
  let gMinX = Infinity, gMinY = Infinity, gMaxX = -Infinity, gMaxY = -Infinity;
  for (const s of shapes) {
    for (const p of s.outer) {
      if (p[0] < gMinX) gMinX = p[0];
      if (p[1] < gMinY) gMinY = p[1];
      if (p[0] > gMaxX) gMaxX = p[0];
      if (p[1] > gMaxY) gMaxY = p[1];
    }
  }
  const spanX = Math.max(1, gMaxX - gMinX);
  const spanY = Math.max(1, gMaxY - gMinY);
  const halfD = depth * 0.5;

  for (const s of shapes) {
    const triData = triangulateShapeWithSubdivision(s.outer, s.holes, maxEdgeLen);
    const { outer, holes, vertices, triangles } = triData;
    if (triangles.length === 0) continue;

    // Bevel profile expands outward smoothly from the cap edge (z = -halfD -> z = -halfD + bevel)
    // Expanding outward keeps the cap triangulation 100% non-overlapping and preserves thin strokes!
    const bSize = depth > 1 ? Math.min(bevelReq, halfD * 0.48) : 0;
    const zFrontCap = -halfD;
    const zBackCap = halfD;

    // 1. Front Cap (faces -Z toward camera -> reversed triangle winding from Y-down CW)
    const frontBase = positions.length / 3;
    for (const v of vertices) {
      pushVert(v[0], v[1], zFrontCap, 0, 0, -1, (v[0] - gMinX) / spanX, (v[1] - gMinY) / spanY);
    }
    for (const [a, b, c] of triangles) {
      indices.push(frontBase + a, frontBase + c, frontBase + b);
    }

    // 2. Back Cap (faces +Z away from camera)
    if (depth > 0.2) {
      const backBase = positions.length / 3;
      for (const v of vertices) {
        pushVert(v[0], v[1], zBackCap, 0, 0, 1, (v[0] - gMinX) / spanX, (v[1] - gMinY) / spanY);
      }
      for (const [a, b, c] of triangles) {
        indices.push(backBase + a, backBase + b, backBase + c);
      }

      // 3. Bevel Rings + Sidewalls for Outer and every Hole ring!
      const allRings = [outer, ...holes];
      for (const ring of allRings) {
        const n = ring.length;
        if (n < 3) continue;
        const vNorms = computeRingOutwardNormals(ring);
        const safeB = estimateSafeBevel(ring, bSize);

        // Build profile slices from zFrontCap to zBackCap:
        // Each slice: { z, outOffset, nOut, nZ }
        const slices = [];
        if (safeB > 0.25) {
          // Front bevel quarter-arc (0 -> PI/2)
          for (let sIdx = 0; sIdx <= bevelSegs; sIdx++) {
            const ang = (sIdx / bevelSegs) * (Math.PI * 0.5);
            const z = zFrontCap + safeB * (1 - Math.cos(ang));
            const outOff = safeB * Math.sin(ang);
            slices.push({ z, outOff, nOut: Math.sin(ang), nZ: -Math.cos(ang) });
          }
          // Straight sidewall body subdivisions
          const zBody0 = zFrontCap + safeB;
          const zBody1 = zBackCap - safeB;
          for (let dIdx = 1; dIdx < depthSubdivs; dIdx++) {
            const f = dIdx / depthSubdivs;
            slices.push({ z: zBody0 + (zBody1 - zBody0) * f, outOff: safeB, nOut: 1, nZ: 0 });
          }
          // Back bevel quarter-arc (PI/2 -> PI)
          for (let sIdx = 0; sIdx <= bevelSegs; sIdx++) {
            const ang = (Math.PI * 0.5) + (sIdx / bevelSegs) * (Math.PI * 0.5);
            const z = zBackCap - safeB * (1 + Math.cos(ang));
            const outOff = safeB * Math.sin(ang);
            slices.push({ z, outOff, nOut: Math.sin(ang), nZ: -Math.cos(ang) });
          }
        } else {
          for (let dIdx = 0; dIdx <= depthSubdivs; dIdx++) {
            const f = dIdx / depthSubdivs;
            slices.push({ z: zFrontCap + (zBackCap - zFrontCap) * f, outOff: 0, nOut: 1, nZ: 0 });
          }
        }

        // Emit slice ring vertices with smooth bevel/sidewall normals
        const ringBases = [];
        for (let si = 0; si < slices.length; si++) {
          const sl = slices[si];
          const base = positions.length / 3;
          ringBases.push(base);
          const vCoord = (sl.z - zFrontCap) / Math.max(1, depth);
          for (let i = 0; i < n; i++) {
            const p = ring[i];
            const [nx2, ny2, miter] = vNorms[i];
            const off = sl.outOff * Math.min(miter, 1.45);
            const x = p[0] + nx2 * off;
            const y = p[1] + ny2 * off;
            const nn = v3Norm([nx2 * sl.nOut, ny2 * sl.nOut, sl.nZ]);
            pushVert(x, y, sl.z, nn[0], nn[1], nn[2], i / n, vCoord);
          }
        }

        // Stitch adjacent profile slices into quads (2 triangles each)
        for (let si = 0; si < slices.length - 1; si++) {
          const r0 = ringBases[si];
          const r1 = ringBases[si + 1];
          for (let i = 0; i < n; i++) {
            const iNext = (i + 1) % n;
            const a = r0 + i;
            const b = r0 + iNext;
            const c = r1 + iNext;
            const d = r1 + i;
            indices.push(a, b, c, a, c, d);
          }
        }
      }
    }
  }

  const mesh = {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint32Array(indices),
    bounds,
    vertexCount: positions.length / 3,
    triangleCount: indices.length / 3,
  };
  if (_extrudeCache.size > 48) {
    const firstKey = _extrudeCache.keys().next().value;
    _extrudeCache.delete(firstKey);
  }
  _extrudeCache.set(cacheKey, mesh);
  return mesh;
}

export function createEmptyMesh() {
  return {
    positions: new Float32Array(0),
    normals: new Float32Array(0),
    uvs: new Float32Array(0),
    indices: new Uint32Array(0),
    bounds: { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 },
    vertexCount: 0,
    triangleCount: 0,
  };
}

export function cloneMesh(mesh) {
  return {
    positions: new Float32Array(mesh.positions),
    normals: new Float32Array(mesh.normals),
    uvs: new Float32Array(mesh.uvs),
    indices: new Uint32Array(mesh.indices),
    bounds: { ...mesh.bounds },
    vertexCount: mesh.vertexCount,
    triangleCount: mesh.triangleCount,
  };
}

// Recompute vertex normals after deformation (area-weighted face normals, crease-preserving or smooth)
export function recomputeMeshNormals(mesh, smooth = true) {
  const pos = mesh.positions;
  const idx = mesh.indices;
  const norm = mesh.normals;
  norm.fill(0);
  mesh._cdf = null;
  mesh._colGrid = null;

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  mesh.bounds = { minX, minY, minZ, maxX, maxY, maxZ };

  for (let i = 0; i < idx.length; i += 3) {
    const i0 = idx[i] * 3, i1 = idx[i + 1] * 3, i2 = idx[i + 2] * 3;
    const ax = pos[i1] - pos[i0], ay = pos[i1 + 1] - pos[i0 + 1], az = pos[i1 + 2] - pos[i0 + 2];
    const bx = pos[i2] - pos[i0], by = pos[i2 + 1] - pos[i0 + 1], bz = pos[i2 + 2] - pos[i0 + 2];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    norm[i0] += nx; norm[i0 + 1] += ny; norm[i0 + 2] += nz;
    norm[i1] += nx; norm[i1 + 1] += ny; norm[i1 + 2] += nz;
    norm[i2] += nx; norm[i2 + 1] += ny; norm[i2 + 2] += nz;
  }
  for (let i = 0; i < norm.length; i += 3) {
    const l = Math.hypot(norm[i], norm[i + 1], norm[i + 2]);
    if (l > 1e-8) {
      norm[i] /= l; norm[i + 1] /= l; norm[i + 2] /= l;
    } else {
      norm[i] = 0; norm[i + 1] = 0; norm[i + 2] = -1;
    }
  }
  return mesh;
}

// Build cumulative area table for uniform random sampling on a 3D mesh surface (cached on mesh!)
export function buildMeshSurfaceCDF(mesh) {
  if (mesh._cdf) return mesh._cdf;
  const pos = mesh.positions;
  const idx = mesh.indices;
  const triCount = idx.length / 3;
  const cdf = new Float32Array(triCount);
  let totalArea = 0;
  for (let t = 0; t < triCount; t++) {
    const i0 = idx[t * 3] * 3, i1 = idx[t * 3 + 1] * 3, i2 = idx[t * 3 + 2] * 3;
    const ax = pos[i1] - pos[i0], ay = pos[i1 + 1] - pos[i0 + 1], az = pos[i1 + 2] - pos[i0 + 2];
    const bx = pos[i2] - pos[i0], by = pos[i2 + 1] - pos[i0 + 1], bz = pos[i2 + 2] - pos[i0 + 2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    totalArea += 0.5 * Math.hypot(cx, cy, cz);
    cdf[t] = totalArea;
  }
  mesh._cdf = { cdf, totalArea, triCount };
  return mesh._cdf;
}

// Uniform 3D spatial grid over mesh AABB for O(1)-bucket exact triangle collision queries!
export function getMeshCollisionGrid(mesh) {
  if (mesh._colGrid) return mesh._colGrid;
  const b = mesh.bounds;
  const nx = 8, ny = 8, nz = 4;
  const pad = 2;
  const minX = b.minX - pad, minY = b.minY - pad, minZ = b.minZ - pad;
  const sx = Math.max(1, (b.maxX + pad) - minX);
  const sy = Math.max(1, (b.maxY + pad) - minY);
  const sz = Math.max(1, (b.maxZ + pad) - minZ);
  const cells = Array.from({ length: nx * ny * nz }, () => []);
  const pos = mesh.positions;
  const idx = mesh.indices;

  for (let ti = 0; ti < idx.length; ti += 3) {
    const a = idx[ti] * 3, bb = idx[ti + 1] * 3, c = idx[ti + 2] * 3;
    const x0 = Math.min(pos[a], pos[bb], pos[c]), x1 = Math.max(pos[a], pos[bb], pos[c]);
    const y0 = Math.min(pos[a + 1], pos[bb + 1], pos[c + 1]), y1 = Math.max(pos[a + 1], pos[bb + 1], pos[c + 1]);
    const z0 = Math.min(pos[a + 2], pos[bb + 2], pos[c + 2]), z1 = Math.max(pos[a + 2], pos[bb + 2], pos[c + 2]);
    const ix0 = clamp(Math.floor(((x0 - minX) / sx) * nx), 0, nx - 1);
    const ix1 = clamp(Math.floor(((x1 - minX) / sx) * nx), 0, nx - 1);
    const iy0 = clamp(Math.floor(((y0 - minY) / sy) * ny), 0, ny - 1);
    const iy1 = clamp(Math.floor(((y1 - minY) / sy) * ny), 0, ny - 1);
    const iz0 = clamp(Math.floor(((z0 - minZ) / sz) * nz), 0, nz - 1);
    const iz1 = clamp(Math.floor(((z1 - minZ) / sz) * nz), 0, nz - 1);
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let iy = iy0; iy <= iy1; iy++) {
        for (let ix = ix0; ix <= ix1; ix++) {
          cells[(iz * ny + iy) * nx + ix].push(ti);
        }
      }
    }
  }
  mesh._colGrid = { nx, ny, nz, minX, minY, minZ, sx, sy, sz, cells };
  return mesh._colGrid;
}

// --- Procedural 3D Primitives (all watertight, proper outward normals in AE +X right / +Y down / +Z into screen) ---
export function buildSubdividedBoxMesh(w = 600, h = 80, d = 400, segX = 12, segY = 2, segZ = 8) {
  const positions = [], normals = [], uvs = [], indices = [];
  const addFace = (uAxis, vAxis, wAxis, uSize, vSize, wPos, uSeg, vSeg, flip) => {
    const base = positions.length / 3;
    for (let iv = 0; iv <= vSeg; iv++) {
      const fv = iv / vSeg;
      for (let iu = 0; iu <= uSeg; iu++) {
        const fu = iu / uSeg;
        const px = uAxis[0] * (fu - 0.5) * uSize + vAxis[0] * (fv - 0.5) * vSize + wAxis[0] * wPos;
        const py = uAxis[1] * (fu - 0.5) * uSize + vAxis[1] * (fv - 0.5) * vSize + wAxis[1] * wPos;
        const pz = uAxis[2] * (fu - 0.5) * uSize + vAxis[2] * (fv - 0.5) * vSize + wAxis[2] * wPos;
        positions.push(px, py, pz);
        normals.push(wAxis[0], wAxis[1], wAxis[2]);
        uvs.push(fu, fv);
      }
    }
    const stride = uSeg + 1;
    for (let iv = 0; iv < vSeg; iv++) {
      for (let iu = 0; iu < uSeg; iu++) {
        const a = base + iv * stride + iu;
        const b = a + 1;
        const c = a + stride + 1;
        const dd = a + stride;
        if (flip) indices.push(a, c, b, a, dd, c);
        else indices.push(a, b, c, a, c, dd);
      }
    }
  };
  // Verify normals: (u × v) should align with wAxis if flip=false
  // Top (-Y in AE = UP!): u=(1,0,0), v=(0,0,1) -> u×v=(0,-1,0) == wAxis -> flip=false!
  addFace([1, 0, 0], [0, 0, 1], [0, -1, 0], w, d, h * 0.5, segX, segZ, false);
  // Bottom (+Y): u=(1,0,0), v=(0,0,-1) -> u×v=(0,1,0)
  addFace([1, 0, 0], [0, 0, -1], [0, 1, 0], w, d, h * 0.5, segX, segZ, false);
  // Front (-Z toward camera): u=(1,0,0), v=(0,-1,0) -> u×v=(0,0,-1)
  addFace([1, 0, 0], [0, -1, 0], [0, 0, -1], w, h, d * 0.5, segX, segY, false);
  // Back (+Z): u=(-1,0,0), v=(0,-1,0) -> u×v=(0,0,1)
  addFace([-1, 0, 0], [0, -1, 0], [0, 0, 1], w, h, d * 0.5, segX, segY, false);
  // Right (+X): u=(0,0,1), v=(0,-1,0) -> u×v=(1,0,0)
  addFace([0, 0, 1], [0, -1, 0], [1, 0, 0], d, h, w * 0.5, segZ, segY, false);
  // Left (-X): u=(0,0,-1), v=(0,-1,0) -> u×v=(-1,0,0)
  addFace([0, 0, -1], [0, -1, 0], [-1, 0, 0], d, h, w * 0.5, segZ, segY, false);

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint32Array(indices),
    bounds: { minX: -w * 0.5, minY: -h * 0.5, minZ: -d * 0.5, maxX: w * 0.5, maxY: h * 0.5, maxZ: d * 0.5 },
    vertexCount: positions.length / 3,
    triangleCount: indices.length / 3,
  };
}

export function buildPlaneMesh(w = 900, d = 650, segX = 12, segZ = 10) {
  const positions = [], normals = [], uvs = [], indices = [];
  for (let iz = 0; iz <= segZ; iz++) {
    const fz = iz / segZ;
    for (let ix = 0; ix <= segX; ix++) {
      const fx = ix / segX;
      positions.push((fx - 0.5) * w, 0, (fz - 0.5) * d);
      normals.push(0, -1, 0); // faces UP (-Y in AE)
      uvs.push(fx, fz);
    }
  }
  const stride = segX + 1;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * stride + ix;
      indices.push(a, a + 1, a + stride + 1, a, a + stride + 1, a + stride);
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint32Array(indices),
    bounds: { minX: -w * 0.5, minY: -2, minZ: -d * 0.5, maxX: w * 0.5, maxY: 2, maxZ: d * 0.5 },
    vertexCount: positions.length / 3,
    triangleCount: indices.length / 3,
  };
}

export function buildSphereMesh(radius = 80, segW = 24, segH = 16) {
  const positions = [], normals = [], uvs = [], indices = [];
  for (let iy = 0; iy <= segH; iy++) {
    const v = iy / segH;
    const phi = v * Math.PI;
    for (let ix = 0; ix <= segW; ix++) {
      const u = ix / segW;
      const theta = u * Math.PI * 2;
      const nx = Math.sin(phi) * Math.cos(theta);
      const ny = -Math.cos(phi);
      const nz = Math.sin(phi) * Math.sin(theta);
      positions.push(nx * radius, ny * radius, nz * radius);
      normals.push(nx, ny, nz);
      uvs.push(u, v);
    }
  }
  const stride = segW + 1;
  for (let iy = 0; iy < segH; iy++) {
    for (let ix = 0; ix < segW; ix++) {
      const a = iy * stride + ix;
      indices.push(a, a + stride, a + stride + 1, a, a + stride + 1, a + 1);
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint32Array(indices),
    bounds: { minX: -radius, minY: -radius, minZ: -radius, maxX: radius, maxY: radius, maxZ: radius },
    vertexCount: positions.length / 3,
    triangleCount: indices.length / 3,
  };
}

const _primCache = new Map();

// Sculpted Forging Anvil: chamfered steel face slab + stepped waist + heavy base pedestal!
export function buildAnvilMesh(size = [1050, 140, 680]) {
  const key = 'anvil:' + size.join(',');
  if (_primCache.has(key)) return _primCache.get(key);
  const [W, H, D] = size;
  const topSlab = buildSubdividedBoxMesh(W, H * 0.42, D, 10, 2, 8);
  const waist = buildSubdividedBoxMesh(W * 0.78, H * 0.36, D * 0.72, 4, 2, 4);
  const base = buildSubdividedBoxMesh(W * 0.96, H * 0.32, D * 0.9, 4, 2, 4);
  const shiftY = (m, dy) => {
    for (let i = 1; i < m.positions.length; i += 3) m.positions[i] += dy;
    return m;
  };
  shiftY(topSlab, H * 0.21);
  shiftY(waist, H * 0.58);
  shiftY(base, H * 0.88);
  const res = mergeMeshes([topSlab, waist, base]);
  _primCache.set(key, res);
  return res;
}

// Sculpted Blacksmith Forging Hammer: chamfered octagonal heavy head + beveled striking face + long grip handle!
export function buildHammerMesh(size = [170, 96, 108]) {
  const key = 'hammer:' + size.join(',');
  if (_primCache.has(key)) return _primCache.get(key);
  const [hw, hh, hd] = size;
  const headCore = buildSubdividedBoxMesh(hw, hh, hd, 6, 4, 4);
  for (let i = 0; i < headCore.positions.length; i += 3) {
    const x = headCore.positions[i], y = headCore.positions[i + 1], z = headCore.positions[i + 2];
    const ax = Math.abs(x) / (hw * 0.5);
    const ay = Math.abs(y) / (hh * 0.5);
    const az = Math.abs(z) / (hd * 0.5);
    if (x > hw * 0.2) {
      const f = (x - hw * 0.2) / (hw * 0.3);
      headCore.positions[i + 1] *= (1 - 0.18 * f);
      headCore.positions[i + 2] *= (1 - 0.14 * f);
    }
    if (ax > 0.85 && az > 0.85) {
      headCore.positions[i] *= 0.94;
      headCore.positions[i + 2] *= 0.94;
    }
    if (ay > 0.85 && (ax > 0.85 || az > 0.85)) {
      headCore.positions[i + 1] *= 0.95;
    }
  }
  recomputeMeshNormals(headCore);

  const collar = buildSubdividedBoxMesh(58, hh * 0.55, 58, 4, 2, 4);
  const handle = buildSubdividedBoxMesh(360, 32, 38, 6, 2, 2);
  for (let i = 0; i < handle.positions.length; i += 3) {
    handle.positions[i] += hw * 0.5 + 165;
    handle.positions[i + 1] -= 10;
  }
  for (let i = 0; i < collar.positions.length; i += 3) {
    collar.positions[i] += hw * 0.5 + 12;
    collar.positions[i + 1] -= 8;
  }
  const res = mergeMeshes([headCore, collar, handle]);
  _primCache.set(key, res);
  return res;
}

export function mergeMeshes(list) {
  let totalV = 0, totalI = 0;
  for (const m of list) {
    totalV += m.vertexCount;
    totalI += m.indices.length;
  }
  const positions = new Float32Array(totalV * 3);
  const normals = new Float32Array(totalV * 3);
  const uvs = new Float32Array(totalV * 2);
  const indices = new Uint32Array(totalI);

  let vOff = 0, iOff = 0;
  const bounds = { minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity };
  for (const m of list) {
    positions.set(m.positions, vOff * 3);
    normals.set(m.normals, vOff * 3);
    uvs.set(m.uvs, vOff * 2);
    for (let i = 0; i < m.indices.length; i++) indices[iOff + i] = m.indices[i] + vOff;
    for (let i = 0; i < m.positions.length; i += 3) {
      const x = m.positions[i], y = m.positions[i + 1], z = m.positions[i + 2];
      if (x < bounds.minX) bounds.minX = x; if (x > bounds.maxX) bounds.maxX = x;
      if (y < bounds.minY) bounds.minY = y; if (y > bounds.maxY) bounds.maxY = y;
      if (z < bounds.minZ) bounds.minZ = z; if (z > bounds.maxZ) bounds.maxZ = z;
    }
    vOff += m.vertexCount;
    iOff += m.indices.length;
  }
  return { positions, normals, uvs, indices, bounds, vertexCount: totalV, triangleCount: totalI / 3 };
}
