// 3D Extruded Solids (Concave + Holes + Bevels + Sidewalls + Normals),
// Blacksmith Anvil & Forge Hammer Primitives, Puppet Pin Skinning, Bend/Twist & Spatial Field Deformation

import {
  clamp,
  lerp,
  vec2Norm,
  vec3Add,
  vec3Sub,
  vec3Cross,
  vec3Norm,
  DEG2RAD,
  EPSILON
} from '../math/vecMat.js';
import { triangulateContours } from './triangulate.js';
import { evaluateFieldListAt } from './fields.js';

// Recompute smooth / crease-aware vertex normals on an indexed 3D triangle mesh
// Mesh layout: positions Float32Array(3*V), normals Float32Array(3*V), uvs Float32Array(2*V), indices Uint32Array(3*T)
export function recomputeMeshNormals(mesh) {
  const pos = mesh.positions;
  const idx = mesh.indices;
  const vCount = pos.length / 3;
  const norms = mesh.normals && mesh.normals.length === pos.length
    ? mesh.normals
    : new Float32Array(pos.length);
  norms.fill(0);

  for (let t = 0; t < idx.length; t += 3) {
    const i0 = idx[t] * 3;
    const i1 = idx[t + 1] * 3;
    const i2 = idx[t + 2] * 3;

    const e1x = pos[i1] - pos[i0];
    const e1y = pos[i1 + 1] - pos[i0 + 1];
    const e1z = pos[i1 + 2] - pos[i0 + 2];

    const e2x = pos[i2] - pos[i0];
    const e2y = pos[i2 + 1] - pos[i0 + 1];
    const e2z = pos[i2 + 2] - pos[i0 + 2];

    // Cross product (area-weighted face normal)
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;

    norms[i0] += nx; norms[i0 + 1] += ny; norms[i0 + 2] += nz;
    norms[i1] += nx; norms[i1 + 1] += ny; norms[i1 + 2] += nz;
    norms[i2] += nx; norms[i2 + 1] += ny; norms[i2 + 2] += nz;
  }

  for (let v = 0; v < vCount; v++) {
    const o = v * 3;
    const len = Math.hypot(norms[o], norms[o + 1], norms[o + 2]);
    if (len > 1e-8) {
      norms[o] /= len;
      norms[o + 1] /= len;
      norms[o + 2] /= len;
    } else {
      norms[o] = 0; norms[o + 1] = 0; norms[o + 2] = -1;
    }
  }
  mesh.normals = norms;
  return mesh;
}

export function computeMeshBounds(mesh) {
  const pos = mesh.positions;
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
  if (!Number.isFinite(minX)) {
    minX = minY = minZ = -10;
    maxX = maxY = maxZ = 10;
  }
  return { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] };
}

// Compute outward 2D unit normals for each vertex along a boundary loop
// Recall from triangulate.js: in (+X right, +Y down), outer loop has positive signed area (CW on screen),
// so edge d = (dx, dy) has outward normal (dy, -dx) normalized!
// Hole loop has negative signed area (CCW on screen), so edge d = (dx, dy) ALSO has outward-into-hole normal (dy, -dx)!
function computeLoopOutwardNormals2D(loopIndices, verts2D) {
  const n = loopIndices.length;
  const outNorms = new Array(n);
  for (let i = 0; i < n; i++) {
    const pPrev = verts2D[loopIndices[(i - 1 + n) % n]];
    const pCur = verts2D[loopIndices[i]];
    const pNext = verts2D[loopIndices[(i + 1) % n]];

    const d0 = vec2Norm([pCur[0] - pPrev[0], pCur[1] - pPrev[1]]);
    const d1 = vec2Norm([pNext[0] - pCur[0], pNext[1] - pCur[1]]);
    const n0 = [d0[1], -d0[0]];
    const n1 = [d1[1], -d1[0]];
    let avg = vec2Norm([n0[0] + n1[0], n0[1] + n1[1]]);
    if (Math.hypot(avg[0], avg[1]) < 0.01) avg = n1;
    // Miter clamp to prevent spiky bevels on acute corners
    const dot = avg[0] * n1[0] + avg[1] * n1[1];
    const scale = dot > 0.35 ? Math.min(1.45, 1 / dot) : 1.0;
    outNorms[i] = [avg[0] * scale, avg[1] * scale];
  }
  return outNorms;
}

// Build a genuine 3D Extruded Solid from 2D contours (with concavities, holes, front/back caps, bevels & sidewalls!)
// Note coordinate convention: viewer looks from -Z toward +Z (up = [0, -1, 0]), so front cap is at z = -halfDepth,
// back cap is at z = +halfDepth.
export function buildExtrudedSolidMesh(contours, options = {}) {
  const depth = Math.max(0.5, Number(options.depth) ?? 48);
  const rawBevel = Math.max(0, Number(options.bevelSize) ?? 4);
  const bevelSize = Math.min(rawBevel, depth * 0.45, 14);
  const bevelSegs = bevelSize > 0.15 ? clamp(Math.round(options.bevelSegments ?? 2), 1, 4) : 0;

  // Apply 2D Puppet Pins prior to extrusion if provided on contours/mesh
  const tri = triangulateContours(contours, {
    curveSteps: options.curveSteps ?? 10,
    maxBoundarySeg: options.maxBoundarySeg ?? 13,
    refineInterior: true,
    maxInteriorEdge: options.maxInteriorEdge ?? 22
  });

  if (!tri.vertices.length || !tri.indices.length) {
    return {
      positions: new Float32Array(0),
      normals: new Float32Array(0),
      uvs: new Float32Array(0),
      indices: new Uint32Array(0),
      bounds: { min: [0, 0, 0], max: [0, 0, 0] }
    };
  }

  if (options.puppetPins && options.puppetPins.length > 0) {
    applyPuppetPins2DInPlace(tri.vertices, options.puppetPins);
  }

  const posList = [];
  const uvList = [];
  const idxList = [];

  const pushVert = (x, y, z, u = 0, v = 0) => {
    const id = posList.length / 3;
    posList.push(x, y, z);
    uvList.push(u, v);
    return id;
  };

  const halfD = depth * 0.5;
  const frontCapZ = -halfD;
  const backCapZ = halfD;

  // Compute inset per boundary vertex for bevels so front/back caps shrink slightly inward at the rim
  const boundaryInset2D = new Array(tri.vertices.length).fill(null);
  const loopOutNormals = [];
  for (let l = 0; l < tri.boundaryLoops.length; l++) {
    const loop = tri.boundaryLoops[l];
    const norms = computeLoopOutwardNormals2D(loop.indices, tri.vertices);
    loopOutNormals.push(norms);
    if (bevelSegs > 0) {
      for (let i = 0; i < loop.indices.length; i++) {
        const vIdx = loop.indices[i];
        boundaryInset2D[vIdx] = norms[i];
      }
    }
  }

  // 1. Front Cap (facing -Z):
  // In (+X right, +Y down, +Z into screen), right-handed thumb along -Z means (p1-p0)x(p2-p0) has Z < 0.
  // Since earClipIndices emits positive cross2D = (x1-x0)(y2-y0)-(y1-y0)(x2-x0) > 0 (+Z), reversing winding (i0, i2, i1) gives normal (0, 0, -1)!
  const frontCapMap = new Int32Array(tri.vertices.length);
  for (let i = 0; i < tri.vertices.length; i++) {
    let [x, y] = tri.vertices[i];
    if (bevelSegs > 0 && boundaryInset2D[i]) {
      x -= boundaryInset2D[i][0] * bevelSize * 0.55;
      y -= boundaryInset2D[i][1] * bevelSize * 0.55;
    }
    frontCapMap[i] = pushVert(x, y, frontCapZ, x * 0.005, y * 0.005);
  }
  for (let t = 0; t < tri.indices.length; t += 3) {
    idxList.push(
      frontCapMap[tri.indices[t]],
      frontCapMap[tri.indices[t + 2]],
      frontCapMap[tri.indices[t + 1]]
    );
  }

  // 2. Back Cap (facing +Z): normal (0, 0, +1) -> winding (i0, i1, i2)
  const backCapMap = new Int32Array(tri.vertices.length);
  for (let i = 0; i < tri.vertices.length; i++) {
    let [x, y] = tri.vertices[i];
    if (bevelSegs > 0 && boundaryInset2D[i]) {
      x -= boundaryInset2D[i][0] * bevelSize * 0.55;
      y -= boundaryInset2D[i][1] * bevelSize * 0.55;
    }
    backCapMap[i] = pushVert(x, y, backCapZ, x * 0.005, y * 0.005);
  }
  for (let t = 0; t < tri.indices.length; t += 3) {
    idxList.push(
      backCapMap[tri.indices[t]],
      backCapMap[tri.indices[t + 1]],
      backCapMap[tri.indices[t + 2]]
    );
  }

  // 3. Bevel Rings & Sidewalls for EVERY boundary loop (outer contours AND interior holes!)
  // Duplicate seam vertex per profile slice for crisp cap-to-bevel-to-wall shading!
  const profileSlices = [];
  if (bevelSegs === 0) {
    profileSlices.push({ z: frontCapZ, inset: 0 });
    profileSlices.push({ z: backCapZ, inset: 0 });
  } else {
    // Front rounded bevel from cap rim (-bevelSize*0.55, z = frontCapZ) to wall (0, z = frontCapZ + bevelSize)
    for (let s = 0; s <= bevelSegs; s++) {
      const ang = (s / bevelSegs) * (Math.PI * 0.5);
      const z = frontCapZ + (1 - Math.cos(ang)) * bevelSize;
      const inset = -Math.cos(ang) * bevelSize * 0.55;
      profileSlices.push({ z, inset });
    }
    // Duplicate wall corner slightly or add back bevel
    for (let s = 0; s <= bevelSegs; s++) {
      const ang = (s / bevelSegs) * (Math.PI * 0.5);
      const z = backCapZ - bevelSize + Math.sin(ang) * bevelSize;
      const inset = -Math.sin(ang) * bevelSize * 0.55;
      profileSlices.push({ z, inset });
    }
  }

  for (let l = 0; l < tri.boundaryLoops.length; l++) {
    const loop = tri.boundaryLoops[l];
    const norms = loopOutNormals[l];
    const n = loop.indices.length;
    if (n < 3) continue;

    // Build rings of vertices for each profile slice
    // To keep crisp cap edges while smooth along bevel/wall, duplicate first & last slice from caps
    const rings = [];
    for (let s = 0; s < profileSlices.length; s++) {
      const sl = profileSlices[s];
      const ringIds = new Int32Array(n);
      let arcU = 0;
      for (let i = 0; i < n; i++) {
        const basePt = tri.vertices[loop.indices[i]];
        if (i > 0) {
          const prevPt = tri.vertices[loop.indices[i - 1]];
          arcU += Math.hypot(basePt[0] - prevPt[0], basePt[1] - prevPt[1]) * 0.01;
        }
        const x = basePt[0] + norms[i][0] * sl.inset;
        const y = basePt[1] + norms[i][1] * sl.inset;
        ringIds[i] = pushVert(x, y, sl.z, arcU, (sl.z + halfD) / Math.max(1, depth));
      }
      rings.push(ringIds);
    }

    for (let s = 0; s < rings.length - 1; s++) {
      const rA = rings[s];
      const rB = rings[s + 1];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const a0 = rA[i], a1 = rA[j];
        const b0 = rB[i], b1 = rB[j];
        // Edge along loop is (a1 - a0) = (dx, dy, 0), slice step is (b0 - a0) = (0, 0, +dz)
        // Cross((a1 - a0), (b0 - a0)) = (dy*dz, -dx*dz, 0), which points along outward normal (dy, -dx)!
        idxList.push(a0, a1, b1);
        idxList.push(a0, b1, b0);
      }
    }
  }

  const mesh = {
    positions: new Float32Array(posList),
    normals: new Float32Array(posList.length),
    uvs: new Float32Array(uvList),
    indices: new Uint32Array(idxList)
  };
  recomputeMeshNormals(mesh);
  mesh.bounds = computeMeshBounds(mesh);
  return mesh;
}

// Smooth inverse-distance biharmonic-style Puppet Pin deformation (Position + Rotation + Scale, tear-free!)
export function applyPuppetPins2DInPlace(verts2D, pins) {
  const activePins = (pins || []).filter((p) => p && p.enabled !== false);
  if (!activePins.length) return verts2D;

  if (activePins.length === 1) {
    const pin = activePins[0];
    const r0 = pin.restPos || [0, 0];
    const cur = pin.position || r0;
    const rad = (pin.rotation || 0) * DEG2RAD;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const sx = (pin.scale?.[0] ?? pin.scale ?? 100) / 100;
    const sy = (pin.scale?.[1] ?? pin.scale ?? 100) / 100;
    const radius = Math.max(20, pin.radius || 220);

    for (let i = 0; i < verts2D.length; i++) {
      const p = verts2D[i];
      const dx = p[0] - r0[0], dy = p[1] - r0[1];
      const dist = Math.hypot(dx, dy);
      const w = Math.exp(-(dist * dist) / (radius * radius));
      const tx = cur[0] + (dx * sx * cos - dy * sy * sin);
      const ty = cur[1] + (dx * sx * sin + dy * sy * cos);
      verts2D[i] = [lerp(p[0], tx, w), lerp(p[1], ty, w)];
    }
    return verts2D;
  }

  // Multi-pin normalized smooth RBF/biharmonic skinning: sum_k w_k(p) * T_k(p) where sum_k w_k = 1
  const eps2 = 144.0; // softness kernel prevents singular fold/tearing at pin centers
  const pre = activePins.map((pin) => {
    const r0 = pin.restPos || [0, 0];
    const cur = pin.position || r0;
    const rad = (pin.rotation || 0) * DEG2RAD;
    const sx = (pin.scale?.[0] ?? (typeof pin.scale === 'number' ? pin.scale : 100)) / 100;
    const sy = (pin.scale?.[1] ?? (typeof pin.scale === 'number' ? pin.scale : 100)) / 100;
    const stiff = Math.max(0.2, pin.stiffness ?? 1.0);
    return {
      r0,
      cur,
      cos: Math.cos(rad),
      sin: Math.sin(rad),
      sx,
      sy,
      stiff
    };
  });

  for (let i = 0; i < verts2D.length; i++) {
    const px = verts2D[i][0];
    const py = verts2D[i][1];
    let wSum = 0;
    let outX = 0;
    let outY = 0;

    for (let k = 0; k < pre.length; k++) {
      const pk = pre[k];
      const dx = px - pk.r0[0];
      const dy = py - pk.r0[1];
      const d2 = dx * dx + dy * dy + eps2;
      const w = pk.stiff / Math.pow(d2, 1.35);
      const tx = pk.cur[0] + (dx * pk.sx * pk.cos - dy * pk.sy * pk.sin);
      const ty = pk.cur[1] + (dx * pk.sx * pk.sin + dy * pk.sy * pk.cos);
      outX += w * tx;
      outY += w * ty;
      wSum += w;
    }

    if (wSum > EPSILON) {
      verts2D[i] = [outX / wSum, outY / wSum];
    }
  }
  return verts2D;
}

// Apply 3D Deformers (Puppet Pins in XY, 3D Bend, 3D Twist, Spatial Fields) directly to a 3D mesh and recompute normals!
export function deformMesh3DInPlace(mesh, deformConfig = {}, spatialFields = [], time = 0) {
  const pos = mesh.positions;
  const vCount = pos.length / 3;
  if (vCount === 0) return mesh;

  const bounds = mesh.bounds || computeMeshBounds(mesh);
  const spanX = Math.max(1, bounds.max[0] - bounds.min[0]);
  const spanY = Math.max(1, bounds.max[1] - bounds.min[1]);
  const centerX = 0.5 * (bounds.min[0] + bounds.max[0]);
  const centerY = 0.5 * (bounds.min[1] + bounds.max[1]);
  const centerZ = 0.5 * (bounds.min[2] + bounds.max[2]);

  // Optional 3D Puppet Pins
  const pins = (deformConfig.puppetPins || []).filter((p) => p && p.enabled !== false);
  if (pins.length > 0) {
    const tmp2D = new Array(vCount);
    for (let v = 0; v < vCount; v++) {
      tmp2D[v] = [pos[v * 3], pos[v * 3 + 1]];
    }
    applyPuppetPins2DInPlace(tmp2D, pins);
    for (let v = 0; v < vCount; v++) {
      pos[v * 3] = tmp2D[v][0];
      pos[v * 3 + 1] = tmp2D[v][1];
    }
  }

  const twistDeg = Number(deformConfig.twistAngle) || 0;
  const twistAxis = deformConfig.twistAxis || 'y';
  const bendDeg = Number(deformConfig.bendAngle) || 0;
  const bendAxis = deformConfig.bendAxis || 'x';
  const hasTwist = Math.abs(twistDeg) > 0.01;
  const hasBend = Math.abs(bendDeg) > 0.01;
  const activeFields = (spatialFields || []).filter((f) => f && f.enabled !== false && Math.abs(f.strength || 0) > 1e-4);

  if (!hasTwist && !hasBend && !activeFields.length) {
    return mesh;
  }

  const bendRad = bendDeg * DEG2RAD;
  const twistRad = twistDeg * DEG2RAD;

  for (let v = 0; v < vCount; v++) {
    const o = v * 3;
    let x = pos[o];
    let y = pos[o + 1];
    let z = pos[o + 2];

    // 1. 3D Twist
    if (hasTwist) {
      if (twistAxis === 'y') {
        const u = (y - centerY) / spanY;
        const ang = u * twistRad;
        const c = Math.cos(ang), s = Math.sin(ang);
        const lx = x - centerX, lz = z - centerZ;
        x = centerX + lx * c - lz * s;
        z = centerZ + lx * s + lz * c;
      } else {
        const u = (x - centerX) / spanX;
        const ang = u * twistRad;
        const c = Math.cos(ang), s = Math.sin(ang);
        const ly = y - centerY, lz = z - centerZ;
        y = centerY + ly * c - lz * s;
        z = centerZ + ly * s + lz * c;
      }
    }

    // 2. 3D Cylindrical Bend
    if (hasBend) {
      if (bendAxis === 'x') {
        const u = (x - centerX) / spanX; // [-0.5 .. 0.5]
        const radius = spanX / bendRad;
        const theta = u * bendRad;
        const r = radius - (z - centerZ);
        x = centerX + Math.sin(theta) * r;
        z = centerZ + radius - Math.cos(theta) * r;
      } else {
        const u = (y - centerY) / spanY;
        const radius = spanY / bendRad;
        const theta = u * bendRad;
        const r = radius - (z - centerZ);
        y = centerY + Math.sin(theta) * r;
        z = centerZ + radius - Math.cos(theta) * r;
      }
    }

    // 3. Spatial Fields Vertex Deformation
    if (activeFields.length > 0) {
      const fRes = evaluateFieldListAt(activeFields, [x, y, z], time);
      x += fRes.vector[0];
      y += fRes.vector[1];
      z += fRes.vector[2];
    }

    pos[o] = x;
    pos[o + 1] = y;
    pos[o + 2] = z;
  }

  recomputeMeshNormals(mesh);
  mesh.bounds = computeMeshBounds(mesh);
  return mesh;
}

// ---------------- Procedural 3D Primitives (Blacksmith Anvil, Forge Hammer, Studio Plane, Box) ----------------
function appendBoxToArrays(posList, uvList, idxList, cx, cy, cz, sx, sy, sz) {
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  const faces = [
    // Front (-Z)
    [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz]],
    // Back (+Z)
    [[hx, -hy, hz], [-hx, -hy, hz], [-hx, hy, hz], [hx, hy, hz]],
    // Top (-Y in AE 3D space)
    [[-hx, -hy, hz], [hx, -hy, hz], [hx, -hy, -hz], [-hx, -hy, -hz]],
    // Bottom (+Y)
    [[-hx, hy, -hz], [hx, hy, -hz], [hx, hy, hz], [-hx, hy, hz]],
    // Right (+X)
    [[hx, -hy, -hz], [hx, -hy, hz], [hx, hy, hz], [hx, hy, -hz]],
    // Left (-X)
    [[-hx, -hy, hz], [-hx, -hy, -hz], [-hx, hy, -hz], [-hx, hy, hz]]
  ];
  for (const f of faces) {
    const base = posList.length / 3;
    for (let i = 0; i < 4; i++) {
      posList.push(cx + f[i][0], cy + f[i][1], cz + f[i][2]);
      uvList.push(i === 1 || i === 2 ? 1 : 0, i >= 2 ? 1 : 0);
    }
    // Check right-handed outward winding:
    // Front (-Z): f0(-,-,-), f1(+,-,-), f2(+,+,-) => e1=(+,0,0), e2=(+,+,0), e1 x e2 = (0,0,+) -> reverse to (0, 2, 1) for -Z!
    idxList.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
}

function appendFrustumY(posList, uvList, idxList, yTop, yBot, rxTop, rzTop, rxBot, rzBot, cx = 0, cz = 0, segs = 4) {
  if (segs === 4) {
    // Chamfered 8-gon / rectangular tapered waist
    const ringTop = [
      [-rxTop, -rzTop], [rxTop, -rzTop], [rxTop, rzTop], [-rxTop, rzTop]
    ];
    const ringBot = [
      [-rxBot, -rzBot], [rxBot, -rzBot], [rxBot, rzBot], [-rxBot, rzBot]
    ];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const base = posList.length / 3;
      posList.push(
        cx + ringTop[i][0], yTop, cz + ringTop[i][1],
        cx + ringTop[j][0], yTop, cz + ringTop[j][1],
        cx + ringBot[j][0], yBot, cz + ringBot[j][1],
        cx + ringBot[i][0], yBot, cz + ringBot[i][1]
      );
      uvList.push(0, 0, 1, 0, 1, 1, 0, 1);
      idxList.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
    return;
  }
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const base = posList.length / 3;
    posList.push(
      cx + Math.cos(a0) * rxTop, yTop, cz + Math.sin(a0) * rzTop,
      cx + Math.cos(a1) * rxTop, yTop, cz + Math.sin(a1) * rzTop,
      cx + Math.cos(a1) * rxBot, yBot, cz + Math.sin(a1) * rzBot,
      cx + Math.cos(a0) * rxBot, yBot, cz + Math.sin(a0) * rzBot
    );
    uvList.push(0, 0, 1, 0, 1, 1, 0, 1);
    idxList.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
}

// Sculpted Blacksmith Anvil (铁砧) with flat top face at y = 0, conical horn on -X, heel on +X, tapered waist & heavy feet!
export function buildAnvilMesh(scale = 1.0) {
  const posList = [];
  const uvList = [];
  const idxList = [];
  const s = scale;

  // Main working face block: top face sits right at y = 0 so forged character rests/lies or stands cleanly on/above it
  appendBoxToArrays(posList, uvList, idxList, 0, 22 * s, 0, 340 * s, 44 * s, 180 * s);
  // Heel extension (+X)
  appendBoxToArrays(posList, uvList, idxList, 205 * s, 16 * s, 0, 80 * s, 32 * s, 136 * s);
  // Tapered Blacksmith Horn (-X, 5 slices tapering along -X)
  const hornSlices = 6;
  for (let i = 0; i < hornSlices; i++) {
    const t0 = i / hornSlices;
    const t1 = (i + 1) / hornSlices;
    const x0 = -170 * s - t0 * 135 * s;
    const x1 = -170 * s - t1 * 135 * s;
    const r0y = lerp(20, 4, t0) * s, r0z = lerp(70, 8, t0) * s;
    const r1y = lerp(20, 4, t1) * s, r1z = lerp(70, 8, t1) * s;
    const cy0 = lerp(20, 10, t0) * s;
    const cy1 = lerp(20, 10, t1) * s;
    const segs = 10;
    for (let k = 0; k < segs; k++) {
      const a0 = (k / segs) * Math.PI * 2;
      const a1 = ((k + 1) / segs) * Math.PI * 2;
      const base = posList.length / 3;
      posList.push(
        x0, cy0 + Math.sin(a0) * r0y, Math.cos(a0) * r0z,
        x0, cy0 + Math.sin(a1) * r0y, Math.cos(a1) * r0z,
        x1, cy1 + Math.sin(a1) * r1y, Math.cos(a1) * r1z,
        x1, cy1 + Math.sin(a0) * r1y, Math.cos(a0) * r1z
      );
      uvList.push(t0, k / segs, t0, (k + 1) / segs, t1, (k + 1) / segs, t1, k / segs);
      idxList.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  // Tapered Waist
  appendFrustumY(posList, uvList, idxList, 44 * s, 108 * s, 130 * s, 72 * s, 102 * s, 58 * s, 0, 0, 4);
  appendFrustumY(posList, uvList, idxList, 108 * s, 152 * s, 102 * s, 58 * s, 185 * s, 108 * s, 0, 0, 4);
  // Heavy Cast-Iron Base Feet
  appendBoxToArrays(posList, uvList, idxList, 0, 168 * s, 0, 390 * s, 32 * s, 230 * s);

  const mesh = {
    positions: new Float32Array(posList),
    normals: new Float32Array(posList.length),
    uvs: new Float32Array(uvList),
    indices: new Uint32Array(idxList)
  };
  recomputeMeshNormals(mesh);
  mesh.bounds = computeMeshBounds(mesh);
  return mesh;
}

// Heavy Blacksmith Forge Hammer (锻锤): beveled octagonal steel striker head + collar + handle!
// Anchor at handle grip / pivot so rotating & striking downward lands the striker face at local origin / offset cleanly.
export function buildForgeHammerMesh(scale = 1.0) {
  const posList = [];
  const uvList = [];
  const idxList = [];
  const s = scale;

  // Heavy striker head centered at (0, 0, 0), striking face pointing +Z or +Y:
  // Let's orient striker face pointing toward +Z (when hitting upright character face) AND bottom face (+Y) beveled,
  // so whether swinging down onto horizontal anvil or striking character block at an angle, every face is sculpted!
  // Core steel head block
  appendBoxToArrays(posList, uvList, idxList, 0, 0, 0, 96 * s, 124 * s, 106 * s);
  // Lower striker crown (+Y face)
  appendFrustumY(posList, uvList, idxList, 62 * s, 82 * s, 48 * s, 53 * s, 38 * s, 42 * s, 0, 0, 4);
  // Upper peen (-Y face)
  appendFrustumY(posList, uvList, idxList, -80 * s, -62 * s, 24 * s, 44 * s, 48 * s, 53 * s, 0, 0, 4);
  // Steel collar + Long shaft handle extending along +X (so rotating around Z swings the hammer head cleanly in an arc!)
  appendBoxToArrays(posList, uvList, idxList, 56 * s, 0, 0, 24 * s, 38 * s, 38 * s);
  appendBoxToArrays(posList, uvList, idxList, 210 * s, 0, 0, 300 * s, 24 * s, 28 * s);

  const mesh = {
    positions: new Float32Array(posList),
    normals: new Float32Array(posList.length),
    uvs: new Float32Array(uvList),
    indices: new Uint32Array(idxList)
  };
  recomputeMeshNormals(mesh);
  mesh.bounds = computeMeshBounds(mesh);
  return mesh;
}

export function buildPlaneMesh3D(width = 800, height = 800, subdiv = 8, orientation = 'xz') {
  const posList = [];
  const uvList = [];
  const idxList = [];
  const seg = Math.max(1, subdiv);

  for (let iy = 0; iy <= seg; iy++) {
    const v = iy / seg;
    for (let ix = 0; ix <= seg; ix++) {
      const u = ix / seg;
      const a = (u - 0.5) * width;
      const b = (v - 0.5) * height;
      if (orientation === 'xz') {
        posList.push(a, 0, b);
      } else {
        posList.push(a, b, 0);
      }
      uvList.push(u, v);
    }
  }
  const stride = seg + 1;
  for (let iy = 0; iy < seg; iy++) {
    for (let ix = 0; ix < seg; ix++) {
      const i0 = iy * stride + ix;
      const i1 = i0 + 1;
      const i2 = i0 + stride;
      const i3 = i2 + 1;
      if (orientation === 'xz') {
        // Facing -Y (upward in AE 3D space)
        idxList.push(i0, i1, i3, i0, i3, i2);
      } else {
        // Facing -Z (toward camera)
        idxList.push(i0, i3, i1, i0, i2, i3);
      }
    }
  }
  const mesh = {
    positions: new Float32Array(posList),
    normals: new Float32Array(posList.length),
    uvs: new Float32Array(uvList),
    indices: new Uint32Array(idxList)
  };
  recomputeMeshNormals(mesh);
  mesh.bounds = computeMeshBounds(mesh);
  return mesh;
}

export function cloneMesh3D(mesh) {
  if (!mesh) return null;
  return {
    positions: new Float32Array(mesh.positions),
    normals: new Float32Array(mesh.normals),
    uvs: new Float32Array(mesh.uvs),
    indices: new Uint32Array(mesh.indices),
    bounds: mesh.bounds
      ? { min: [...mesh.bounds.min], max: [...mesh.bounds.max] }
      : computeMeshBounds(mesh)
  };
}
void vec3Add;
void vec3Sub;
void vec3Cross;
void vec3Norm;
