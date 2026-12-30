/**
 * 3D Solid Extrusion, Beveling, Mesh Deformation (Bend, Twist, Puppet Pins, Spatial Fields),
 * and Crease-Preserving Normal Recomputation.
 */

import { clamp, DEG2RAD, v3Cross, v3Dot, v3Len, v3Norm, v3Sub } from './math.js';
import { evaluateSpatialFields } from './fields.js';

/**
 * Computes safe inward bevel offset vectors for each vertex of a closed loop.
 * Outer loops are CCW; holes are CW -> inward 2D normal is left-hand perpendicular of directed edge!
 */
function computeLoopInwardOffsets(pts, bevelW) {
  const n = pts.length;
  const offsets = new Array(n);
  if (n < 3 || bevelW <= 1e-4) {
    for (let i = 0; i < n; i++) offsets[i] = [0, 0];
    return offsets;
  }

  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];

    const dx0 = cur[0] - prev[0], dy0 = cur[1] - prev[1];
    const l0 = Math.hypot(dx0, dy0) || 1;
    // Left-hand normal for CCW outer (points inward); also left-hand for CW hole (points into hole, wait!)
    // Wait: for CW hole, interior of solid is to the RIGHT of edge, which is outward from hole!
    // Left-hand normal (-dy, dx) for CCW outer points INWARD to solid; for CW hole points INWARD to hole (AWAY from solid)!
    // So (-dy, dx) ALWAYS points into the solid when outer=CCW and hole=CW!
    const nx0 = -dy0 / l0, ny0 = dx0 / l0;

    const dx1 = next[0] - cur[0], dy1 = next[1] - cur[1];
    const l1 = Math.hypot(dx1, dy1) || 1;
    const nx1 = -dy1 / l1, ny1 = dx1 / l1;

    let bx = nx0 + nx1;
    let by = ny0 + ny1;
    const bl = Math.hypot(bx, by);
    if (bl < 1e-4) {
      offsets[i] = [nx1 * bevelW, ny1 * bevelW];
    } else {
      bx /= bl; by /= bl;
      const dot = clamp(bx * nx1 + by * ny1, 0.45, 1.0);
      // Cap miter factor and clamp to half of adjacent shorter edge so bevel never folds over thin strokes
      const maxInset = Math.min(bevelW / dot, bevelW * 1.6, l0 * 0.35, l1 * 0.35);
      offsets[i] = [bx * maxInset, by * maxInset];
    }
  }
  return offsets;
}

/**
 * Extrudes a 2D triangulated contour shape (`{ vertices, indices, loops, bbox }`)
 * into a watertight 3D mesh with front/back caps, bevel rings, and subdivided sidewalls.
 * Uses Float32Array buffers ready for WebGL 2 AND CPU deformation/collision!
 */
export function buildExtrudedMesh(tri2d, {
  depth = 60,
  bevelWidth = 3,
  bevelDepth = 4,
  sideSegments = 4,
  centerZ = true,
} = {}) {
  const { vertices = [], indices = [], loops = [] } = tri2d || {};
  if (vertices.length === 0 || indices.length === 0) {
    return {
      positions: new Float32Array(0),
      normals: new Float32Array(0),
      uvs: new Float32Array(0),
      indices: new Uint32Array(0),
      restPositions: new Float32Array(0),
      creaseGroup: new Uint8Array(0),
      bbox: { min: [0, 0, 0], max: [0, 0, 0] },
    };
  }

  const totalD = Math.max(0.5, depth);
  const bD = clamp(bevelDepth, 0, totalD * 0.42);
  const bW = Math.max(0, bevelWidth);
  const halfD = totalD * 0.5;
  const zFront = centerZ ? halfD : totalD;
  const zBack = centerZ ? -halfD : 0;
  const zFrontIn = zFront - bD;
  const zBackIn = zBack + bD;

  // Compute bounding box for normalized UVs
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const v of vertices) {
    if (v[0] < minX) minX = v[0];
    if (v[1] < minY) minY = v[1];
    if (v[0] > maxX) maxX = v[0];
    if (v[1] > maxY) maxY = v[1];
  }
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);

  const posArr = [];
  const uvArr = [];
  const grpArr = []; // 0=frontCap, 1=backCap, 2=frontBevel, 3=backBevel, 4=sidewall
  const triArr = [];

  const pushVert = (x, y, z, u, v, grp) => {
    const idx = posArr.length / 3;
    posArr.push(x, y, z);
    uvArr.push(u, v);
    grpArr.push(grp);
    return idx;
  };

  // NOTE: Comp 2D coords are Y-down (x right, y down), whereas 3D world uses Y-up!
  // We convert local mesh coords to Y-up (`y3d = -y2d`) so character sits upright in 3D space!
  // Because y flips sign, 2D CCW triangle winding (a, b, c) becomes CW in (x, -y, +z) -> flip to (a, c, b) for front +Z!

  // Map boundary vertex coords so front/back cap outer ring gets beveled slightly outward/inward?
  // Cleanest watertight approach without self-intersecting thin Chinese strokes:
  // Caps stay at exact triangulated vertices (zero cap self-intersection ever!),
  // while Sidewall flares outward slightly by +bevelWidth at zFrontIn..zBackIn OR caps inset?
  // Wait: flaring sidewall outward by `bevelWidth` NEVER self-intersects interior cap triangles AND gives crisp 45-deg bevels!
  // Let's check: outward offset on CCW outer goes -inward; on CW hole goes into hole (might shrink very tiny holes by 2px, so clamp hole outward offset carefully!).
  // Even safer: offset sidewall ring outward by `min(bevelWidth, 4.0)` using `computeLoopInwardOffsets(pts, -bW)` clamped!
  const boundaryMap = new Map();
  if (bW > 0.05 && bD > 0.05) {
    for (const loop of loops) {
      if (!loop.closed || loop.pts.length < 3) continue;
      // Inward offset to cap? No, if we keep cap at exact vertices, bevel flares from cap (0) to body (+bW).
      // Actually, let's inset the cap boundary vertices gently by bW*0.45? No, if we don't move cap vertices, cap triangulation is 100% immune to overlap!
      // Instead, body ring expands by +bW * 0.65 (clamped per edge)!
    }
  }

  // 1. Front Cap (z = zFront, facing +Z)
  const frontBase = posArr.length / 3;
  for (const v of vertices) {
    pushVert(v[0], -v[1], zFront, (v[0] - minX) / spanX, (v[1] - minY) / spanY, 0);
  }
  for (let i = 0; i < indices.length; i += 3) {
    // Flip (a, b, c) -> (a, c, b) because y3d = -y2d flips 2D orientation!
    triArr.push(frontBase + indices[i], frontBase + indices[i + 2], frontBase + indices[i + 1]);
  }

  // 2. Back Cap (z = zBack, facing -Z)
  const backBase = posArr.length / 3;
  for (const v of vertices) {
    pushVert(v[0], -v[1], zBack, (v[0] - minX) / spanX, (v[1] - minY) / spanY, 1);
  }
  for (let i = 0; i < indices.length; i += 3) {
    triArr.push(backBase + indices[i], backBase + indices[i + 1], backBase + indices[i + 2]);
  }

  // 3. Bevels & Sidewalls along boundary loops
  const segs = Math.max(1, Math.round(sideSegments));
  for (const loop of loops) {
    if (!loop.closed || loop.pts.length < 3) continue;
    const pts = loop.pts;
    const n = pts.length;
    const flareOffsets = bW > 0.05 && bD > 0.05 ? computeLoopInwardOffsets(pts, -bW * 0.85) : pts.map(() => [0, 0]);

    // Build profile rings from front cap -> front bevel -> sidewall slices -> back bevel -> back cap
    const rings = [];
    rings.push({ z: zFront, scaleOff: 0, grp: 2 });
    if (bD > 0.05) {
      rings.push({ z: zFrontIn, scaleOff: 1, grp: 2 });
    }
    for (let s = 1; s < segs; s++) {
      const f = s / segs;
      rings.push({ z: zFrontIn + (zBackIn - zFrontIn) * f, scaleOff: 1, grp: 4 });
    }
    if (bD > 0.05) {
      rings.push({ z: zBackIn, scaleOff: 1, grp: 3 });
    }
    rings.push({ z: zBack, scaleOff: 0, grp: 3 });

    // Create ring vertex indices (duplicate seam vertex n for U wrap & clean sidewall quad)
    let arcAcc = 0;
    const ringIndices = [];
    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      const row = [];
      arcAcc = 0;
      for (let i = 0; i <= n; i++) {
        const idx = i % n;
        if (i > 0) {
          const prev = pts[(i - 1) % n];
          const cur = pts[idx];
          arcAcc += Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
        }
        const x = pts[idx][0] + flareOffsets[idx][0] * ring.scaleOff;
        const y2d = pts[idx][1] + flareOffsets[idx][1] * ring.scaleOff;
        const u = arcAcc / Math.max(spanX, spanY);
        const v = (zFront - ring.z) / totalD;
        row.push(pushVert(x, -y2d, ring.z, u, v, ring.grp));
      }
      ringIndices.push(row);
    }

    // Connect adjacent rings with outward-facing triangles
    // Note: in 2D (x, yDown), CCW outer has interior on LEFT; in (x, -yDown, z), edge vector (dx, -dy, 0) x (0, 0, -1) points OUTWARD!
    for (let r = 0; r < rings.length - 1; r++) {
      const rowA = ringIndices[r];
      const rowB = ringIndices[r + 1];
      for (let i = 0; i < n; i++) {
        const a0 = rowA[i], a1 = rowA[i + 1];
        const b0 = rowB[i], b1 = rowB[i + 1];
        triArr.push(a0, a1, b1);
        triArr.push(a0, b1, b0);
      }
    }
  }

  const positions = new Float32Array(posArr);
  const restPositions = new Float32Array(posArr);
  const normals = new Float32Array(posArr.length);
  const uvs = new Float32Array(uvArr);
  const creaseGroup = new Uint8Array(grpArr);
  const triIndices = new Uint32Array(triArr);

  const mesh = {
    positions,
    restPositions,
    normals,
    uvs,
    indices: triIndices,
    creaseGroup,
    bbox: { min: [0, 0, 0], max: [0, 0, 0] },
    restBBox: { min: [minX, -maxY, zBack], max: [maxX, -minY, zFront] },
  };
  recomputeMeshNormalsAndBBox(mesh);
  return mesh;
}

/**
 * Recomputes smooth vertex normals per creaseGroup (so front/back caps and bevels stay sharp
 * while smooth/deformed faces bend normals accurately) AND updates world-local bbox.
 */
export function recomputeMeshNormalsAndBBox(mesh) {
  const pos = mesh.positions;
  const norm = mesh.normals;
  const idx = mesh.indices;
  norm.fill(0);

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  mesh.bbox = pos.length
    ? { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] }
    : { min: [0, 0, 0], max: [0, 0, 0] };

  for (let t = 0; t < idx.length; t += 3) {
    const ia = idx[t] * 3;
    const ib = idx[t + 1] * 3;
    const ic = idx[t + 2] * 3;

    const ax = pos[ia], ay = pos[ia + 1], az = pos[ia + 2];
    const bx = pos[ib], by = pos[ib + 1], bz = pos[ib + 2];
    const cx = pos[ic], cy = pos[ic + 1], cz = pos[ic + 2];

    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    const fnx = aby * acz - abz * acy;
    const fny = abz * acx - abx * acz;
    const fnz = abx * acy - aby * acx;

    // Area-weighted normal accumulation (since cross product magnitude = 2 * area!)
    norm[ia] += fnx; norm[ia + 1] += fny; norm[ia + 2] += fnz;
    norm[ib] += fnx; norm[ib + 1] += fny; norm[ib + 2] += fnz;
    norm[ic] += fnx; norm[ic + 1] += fny; norm[ic + 2] += fnz;
  }

  for (let i = 0; i < norm.length; i += 3) {
    const l = Math.hypot(norm[i], norm[i + 1], norm[i + 2]);
    if (l > 1e-8) {
      norm[i] /= l;
      norm[i + 1] /= l;
      norm[i + 2] /= l;
    } else {
      norm[i] = 0; norm[i + 1] = 0; norm[i + 2] = 1;
    }
  }
}

/**
 * Applies Bend, Twist, Puppet Pins, and Spatial Fields to a 3D mesh cleanly in-place
 * (starting from restPositions so repeated evaluations at any time `t` are 100% deterministic!).
 */
export function deformMesh3D(mesh, {
  bendAngle = 0,
  bendAxis = 'y',
  twistAngle = 0,
  twistAxis = 'y',
  pins = [],
  fields = [],
  fieldStrength = 1,
  time = 0,
} = {}) {
  const rest = mesh.restPositions;
  const pos = mesh.positions;
  const nVerts = rest.length / 3;
  if (nVerts === 0) return mesh;

  const hasBend = Math.abs(bendAngle) > 1e-3;
  const hasTwist = Math.abs(twistAngle) > 1e-3;
  const activePins = (pins || []).filter((p) => p && p.enabled !== false);
  const activeFields = (fields || []).filter((f) => f && f.enabled !== false);

  if (!hasBend && !hasTwist && activePins.length === 0 && activeFields.length === 0) {
    pos.set(rest);
    recomputeMeshNormalsAndBBox(mesh);
    return mesh;
  }

  const rMin = mesh.restBBox.min;
  const rMax = mesh.restBBox.max;
  const spanX = Math.max(1, rMax[0] - rMin[0]);
  const spanY = Math.max(1, rMax[1] - rMin[1]);
  const spanZ = Math.max(1, rMax[2] - rMin[2]);
  const midX = (rMin[0] + rMax[0]) * 0.5;
  const midY = (rMin[1] + rMax[1]) * 0.5;
  const midZ = (rMin[2] + rMax[2]) * 0.5;

  const bendRad = bendAngle * DEG2RAD;
  const twistRad = twistAngle * DEG2RAD;

  for (let i = 0; i < nVerts; i++) {
    let x = rest[i * 3];
    let y = rest[i * 3 + 1];
    let z = rest[i * 3 + 2];

    // 1. Bend (around X/Y axis bending into Z)
    if (hasBend) {
      const u = bendAxis === 'x' ? (x - midX) / spanX : (y - midY) / spanY;
      const span = bendAxis === 'x' ? spanX : spanY;
      const theta = u * bendRad;
      const radius = span / bendRad;
      if (bendAxis === 'x') {
        const dz = radius - z;
        x = midX + Math.sin(theta) * dz;
        z = radius - Math.cos(theta) * dz;
      } else {
        const dz = radius - z;
        y = midY + Math.sin(theta) * dz;
        z = radius - Math.cos(theta) * dz;
      }
    }

    // 2. Twist (progressive rotation around twistAxis)
    if (hasTwist) {
      if (twistAxis === 'z') {
        const u = (z - midZ) / spanZ;
        const a = u * twistRad;
        const c = Math.cos(a), s = Math.sin(a);
        const dx = x - midX, dy = y - midY;
        x = midX + dx * c - dy * s;
        y = midY + dx * s + dy * c;
      } else if (twistAxis === 'x') {
        const u = (x - midX) / spanX;
        const a = u * twistRad;
        const c = Math.cos(a), s = Math.sin(a);
        const dy = y - midY, dz = z - midZ;
        y = midY + dy * c - dz * s;
        z = midZ + dy * s + dz * c;
      } else {
        const u = (y - midY) / spanY;
        const a = u * twistRad;
        const c = Math.cos(a), s = Math.sin(a);
        const dx = x - midX, dz = z - midZ;
        x = midX + dx * c + dz * s;
        z = midZ - dx * s + dz * c;
      }
    }

    // 3. Multi-Pin Smooth Similarity Deformation (partition of unity -> zero tearing!)
    if (activePins.length > 0) {
      let wSum = 0;
      let accX = 0, accY = 0, accZ = 0;
      const origX = x, origY = y, origZ = z;
      for (const pin of activePins) {
        const rx = pin.restPos[0], ry = -(pin.restPos[1] || 0), rz = pin.restPos[2] || 0;
        const tx = pin.pos[0], ty = -(pin.pos[1] || 0), tz = pin.pos[2] || 0;
        const rad = Math.max(12, pin.radius ?? 140);
        const dx = origX - rx, dy = origY - ry, dz = origZ - rz;
        const d2 = dx * dx + dy * dy + dz * dz * 0.35;
        const w = 1 / (1 + Math.pow(d2 / (rad * rad), 1.6)) + 1e-4;
        const rot = (pin.rotation || 0) * DEG2RAD;
        const sc = (pin.scale ?? 100) / 100;
        const c = Math.cos(rot), s = Math.sin(rot);
        const px = tx + (dx * c - dy * s) * sc;
        const py = ty + (dx * s + dy * c) * sc;
        const pz = tz + dz * sc;
        accX += w * px;
        accY += w * py;
        accZ += w * pz;
        wSum += w;
      }
      if (wSum > 1e-6) {
        x = accX / wSum;
        y = accY / wSum;
        z = accZ / wSum;
      }
    }

    // 4. Spatial Fields displacement
    if (activeFields.length > 0 && Math.abs(fieldStrength) > 1e-5) {
      const disp = evaluateSpatialFields(activeFields, [x, y, z], time);
      x += disp[0] * fieldStrength;
      y += disp[1] * fieldStrength;
      z += disp[2] * fieldStrength;
    }

    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
  }

  recomputeMeshNormalsAndBBox(mesh);
  return mesh;
}

/**
 * Computes total surface area and cumulative triangle areas for uniform surface particle emission.
 */
export function buildSurfaceSampler(mesh) {
  const pos = mesh.positions;
  const idx = mesh.indices;
  const nTris = idx.length / 3;
  if (nTris === 0) return { cumAreas: new Float32Array(0), totalArea: 0 };
  const cumAreas = new Float32Array(nTris);
  let total = 0;
  for (let t = 0; t < nTris; t++) {
    const ia = idx[t * 3] * 3;
    const ib = idx[t * 3 + 1] * 3;
    const ic = idx[t * 3 + 2] * 3;
    const abx = pos[ib] - pos[ia], aby = pos[ib + 1] - pos[ia + 1], abz = pos[ib + 2] - pos[ia + 2];
    const acx = pos[ic] - pos[ia], acy = pos[ic + 1] - pos[ia + 1], acz = pos[ic + 2] - pos[ia + 2];
    const cx = aby * acz - abz * acy;
    const cy = abz * acx - abx * acz;
    const cz = abx * acy - aby * acx;
    total += 0.5 * Math.hypot(cx, cy, cz);
    cumAreas[t] = total;
  }
  return { cumAreas, totalArea: total };
}

export function samplePointOnMeshSurface(mesh, sampler, r1, r2, r3, worldMatrix = null) {
  const { cumAreas, totalArea } = sampler;
  if (!cumAreas.length || totalArea <= 1e-6) {
    return { pos: [0, 0, 0], normal: [0, 0, 1] };
  }
  const target = r1 * totalArea;
  let lo = 0, hi = cumAreas.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cumAreas[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  const triIdx = lo;
  const ia = mesh.indices[triIdx * 3] * 3;
  const ib = mesh.indices[triIdx * 3 + 1] * 3;
  const ic = mesh.indices[triIdx * 3 + 2] * 3;

  // Uniform barycentric sampling
  const sq = Math.sqrt(r2);
  const u = 1 - sq;
  const v = r3 * sq;
  const w = 1 - u - v;

  const pos = mesh.positions;
  const norm = mesh.normals;
  let px = u * pos[ia] + v * pos[ib] + w * pos[ic];
  let py = u * pos[ia + 1] + v * pos[ib + 1] + w * pos[ic + 1];
  let pz = u * pos[ia + 2] + v * pos[ib + 2] + w * pos[ic + 2];

  let nx = u * norm[ia] + v * norm[ib] + w * norm[ic];
  let ny = u * norm[ia + 1] + v * norm[ib + 1] + w * norm[ic + 1];
  let nz = u * norm[ia + 2] + v * norm[ib + 2] + w * norm[ic + 2];

  if (worldMatrix) {
    const wx = worldMatrix[0] * px + worldMatrix[4] * py + worldMatrix[8] * pz + worldMatrix[12];
    const wy = worldMatrix[1] * px + worldMatrix[5] * py + worldMatrix[9] * pz + worldMatrix[13];
    const wz = worldMatrix[2] * px + worldMatrix[6] * py + worldMatrix[10] * pz + worldMatrix[14];
    px = wx; py = wy; pz = wz;

    const wnx = worldMatrix[0] * nx + worldMatrix[4] * ny + worldMatrix[8] * nz;
    const wny = worldMatrix[1] * nx + worldMatrix[5] * ny + worldMatrix[9] * nz;
    const wnz = worldMatrix[2] * nx + worldMatrix[6] * ny + worldMatrix[10] * nz;
    const nl = Math.hypot(wnx, wny, wnz) || 1;
    nx = wnx / nl; ny = wny / nl; nz = wnz / nl;
  }

  return { pos: [px, py, pz], normal: [nx, ny, nz] };
}

/**
 * Ray-triangle intersection (Moller-Trumbore) for exact 3D mesh picking & particle collision!
 */
export function rayIntersectMesh(rayOrigin, rayDir, mesh, worldMatrix = null, invWorldMatrix = null) {
  const pos = mesh.positions;
  const idx = mesh.indices;
  if (!pos.length || !idx.length) return null;

  let ro = rayOrigin, rd = rayDir;
  if (invWorldMatrix) {
    const m = invWorldMatrix;
    ro = [
      m[0] * rayOrigin[0] + m[4] * rayOrigin[1] + m[8] * rayOrigin[2] + m[12],
      m[1] * rayOrigin[0] + m[5] * rayOrigin[1] + m[9] * rayOrigin[2] + m[13],
      m[2] * rayOrigin[0] + m[6] * rayOrigin[1] + m[10] * rayOrigin[2] + m[14],
    ];
    rd = [
      m[0] * rayDir[0] + m[4] * rayDir[1] + m[8] * rayDir[2],
      m[1] * rayDir[0] + m[5] * rayDir[1] + m[9] * rayDir[2],
      m[2] * rayDir[0] + m[6] * rayDir[1] + m[10] * rayDir[2],
    ];
  }

  // Fast AABB slab test first
  const bmin = mesh.bbox.min, bmax = mesh.bbox.max;
  let tmin = -Infinity, tmax = Infinity;
  for (let a = 0; a < 3; a++) {
    const invD = Math.abs(rd[a]) > 1e-9 ? 1 / rd[a] : 1e9;
    let t0 = (bmin[a] - ro[a]) * invD;
    let t1 = (bmax[a] - ro[a]) * invD;
    if (invD < 0) [t0, t1] = [t1, t0];
    tmin = Math.max(tmin, t0);
    tmax = Math.min(tmax, t1);
    if (tmax < tmin) return null;
  }

  let bestT = Infinity;
  let bestNormal = null;

  for (let t = 0; t < idx.length; t += 3) {
    const ia = idx[t] * 3, ib = idx[t + 1] * 3, ic = idx[t + 2] * 3;
    const ax = pos[ia], ay = pos[ia + 1], az = pos[ia + 2];
    const e1x = pos[ib] - ax, e1y = pos[ib + 1] - ay, e1z = pos[ib + 2] - az;
    const e2x = pos[ic] - ax, e2y = pos[ic + 1] - ay, e2z = pos[ic + 2] - az;

    const px = rd[1] * e2z - rd[2] * e2y;
    const py = rd[2] * e2x - rd[0] * e2z;
    const pz = rd[0] * e2y - rd[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-8) continue;

    const invDet = 1 / det;
    const tx = ro[0] - ax, ty = ro[1] - ay, tz = ro[2] - az;
    const u = (tx * px + ty * py + tz * pz) * invDet;
    if (u < 0 || u > 1) continue;

    const qx = ty * e1z - tz * e1y;
    const qy = tz * e1x - tx * e1z;
    const qz = tx * e1y - ty * e1x;
    const v = (rd[0] * qx + rd[1] * qy + rd[2] * qz) * invDet;
    if (v < 0 || u + v > 1) continue;

    const hitT = (e2x * qx + e2y * qy + e2z * qz) * invDet;
    if (hitT > 1e-4 && hitT < bestT) {
      bestT = hitT;
      const fn = v3Norm(v3Cross([e1x, e1y, e1z], [e2x, e2y, e2z]));
      bestNormal = det < 0 ? [-fn[0], -fn[1], -fn[2]] : fn;
    }
  }

  if (bestT === Infinity) return null;
  const localHit = [ro[0] + rd[0] * bestT, ro[1] + rd[1] * bestT, ro[2] + rd[2] * bestT];
  if (!worldMatrix) {
    return { dist: bestT, point: localHit, normal: bestNormal };
  }
  const m = worldMatrix;
  const worldHit = [
    m[0] * localHit[0] + m[4] * localHit[1] + m[8] * localHit[2] + m[12],
    m[1] * localHit[0] + m[5] * localHit[1] + m[9] * localHit[2] + m[13],
    m[2] * localHit[0] + m[6] * localHit[1] + m[10] * localHit[2] + m[14],
  ];
  const worldDist = Math.hypot(worldHit[0] - rayOrigin[0], worldHit[1] - rayOrigin[1], worldHit[2] - rayOrigin[2]);
  const wn = v3Norm([
    m[0] * bestNormal[0] + m[4] * bestNormal[1] + m[8] * bestNormal[2],
    m[1] * bestNormal[0] + m[5] * bestNormal[1] + m[9] * bestNormal[2],
    m[2] * bestNormal[0] + m[6] * bestNormal[1] + m[10] * bestNormal[2],
  ]);
  return { dist: worldDist, point: worldHit, normal: wn };
}
