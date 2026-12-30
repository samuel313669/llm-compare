/**
 * Procedural indexed geometry builders returning { positions, normals, uvs, indices }.
 * Plus WebGL buffer upload wrapper.
 */

export function createMeshBuffers(gl, geom) {
  const vboPos = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vboPos);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geom.positions), gl.STATIC_DRAW);

  const vboNorm = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vboNorm);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geom.normals), gl.STATIC_DRAW);

  const vboUv = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vboUv);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geom.uvs), gl.STATIC_DRAW);

  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(geom.indices), gl.STATIC_DRAW);

  return { vboPos, vboNorm, vboUv, ibo, count: geom.indices.length };
}

export function buildBox(w = 1, h = 1, d = 1) {
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const faces = [
    // +Z
    { n: [0, 0, 1], v: [[-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd]] },
    // -Z
    { n: [0, 0, -1], v: [[hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd]] },
    // +X
    { n: [1, 0, 0], v: [[hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd]] },
    // -X
    { n: [-1, 0, 0], v: [[-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd]] },
    // +Y
    { n: [0, 1, 0], v: [[-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd]] },
    // -Y
    { n: [0, -1, 0], v: [[-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd]] },
  ];
  const positions = [], normals = [], uvs = [], indices = [];
  let base = 0;
  for (const f of faces) {
    for (const p of f.v) {
      positions.push(p[0], p[1], p[2]);
      normals.push(f.n[0], f.n[1], f.n[2]);
    }
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    base += 4;
  }
  return { positions, normals, uvs, indices };
}

export function buildCylinder(rTop = 0.5, rBot = 0.5, h = 1, segs = 16) {
  const positions = [], normals = [], uvs = [], indices = [];
  const hh = h / 2;
  const slope = (rBot - rTop) / h;

  // Side
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const a = u * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const nx = ca, ny = slope, nz = sa;
    const nl = Math.hypot(nx, ny, nz) || 1;
    positions.push(ca * rTop, hh, sa * rTop);
    normals.push(nx / nl, ny / nl, nz / nl);
    uvs.push(u, 1);
    positions.push(ca * rBot, -hh, sa * rBot);
    normals.push(nx / nl, ny / nl, nz / nl);
    uvs.push(u, 0);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    indices.push(a, c, b, b, c, d);
  }

  // Top cap
  if (rTop > 0.001) {
    const tc = positions.length / 3;
    positions.push(0, hh, 0); normals.push(0, 1, 0); uvs.push(0.5, 0.5);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      positions.push(Math.cos(a) * rTop, hh, Math.sin(a) * rTop);
      normals.push(0, 1, 0);
      uvs.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
    }
    for (let i = 1; i <= segs; i++) indices.push(tc, tc + i + 1, tc + i);
  }

  // Bottom cap
  if (rBot > 0.001) {
    const bc = positions.length / 3;
    positions.push(0, -hh, 0); normals.push(0, -1, 0); uvs.push(0.5, 0.5);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      positions.push(Math.cos(a) * rBot, -hh, Math.sin(a) * rBot);
      normals.push(0, -1, 0);
      uvs.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
    }
    for (let i = 1; i <= segs; i++) indices.push(bc, bc + i, bc + i + 1);
  }
  return { positions, normals, uvs, indices };
}

export function buildSphere(r = 0.5, stacks = 10, slices = 14) {
  const positions = [], normals = [], uvs = [], indices = [];
  for (let i = 0; i <= stacks; i++) {
    const v = i / stacks;
    const phi = v * Math.PI;
    for (let j = 0; j <= slices; j++) {
      const u = j / slices;
      const theta = u * Math.PI * 2;
      const x = Math.sin(phi) * Math.cos(theta);
      const y = Math.cos(phi);
      const z = Math.sin(phi) * Math.sin(theta);
      positions.push(x * r, y * r, z * r);
      normals.push(x, y, z);
      uvs.push(u, 1 - v);
    }
  }
  const stride = slices + 1;
  for (let i = 0; i < stacks; i++) {
    for (let j = 0; j < slices; j++) {
      const a = i * stride + j;
      const b = a + stride;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  return { positions, normals, uvs, indices };
}

export function buildTorus(R = 0.5, r = 0.08, major = 24, minor = 10) {
  const positions = [], normals = [], uvs = [], indices = [];
  for (let i = 0; i <= major; i++) {
    const u = i / major;
    const phi = u * Math.PI * 2;
    const cp = Math.cos(phi), sp = Math.sin(phi);
    for (let j = 0; j <= minor; j++) {
      const v = j / minor;
      const theta = v * Math.PI * 2;
      const ct = Math.cos(theta), st = Math.sin(theta);
      const x = (R + r * ct) * cp;
      const y = r * st;
      const z = (R + r * ct) * sp;
      positions.push(x, y, z);
      normals.push(ct * cp, st, ct * sp);
      uvs.push(u, v);
    }
  }
  const stride = minor + 1;
  for (let i = 0; i < major; i++) {
    for (let j = 0; j < minor; j++) {
      const a = i * stride + j;
      const b = a + stride;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return { positions, normals, uvs, indices };
}

export function buildPlane(w = 1, d = 1) {
  const hw = w / 2, hd = d / 2;
  return {
    positions: [-hw, 0, hd, hw, 0, hd, hw, 0, -hd, -hw, 0, -hd],
    normals: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
    uvs: [0, 0, 1, 0, 1, 1, 0, 1],
    indices: [0, 1, 2, 0, 2, 3],
  };
}

export function buildOctahedron(r = 0.5, sy = 1.0) {
  // Faceted sharp octahedron (separate vertices per face for crisp flat normals!)
  const verts = [
    [0, r * sy, 0], [0, -r * sy, 0],
    [r, 0, 0], [-r, 0, 0], [0, 0, r], [0, 0, -r],
  ];
  const tris = [
    [0, 4, 2], [0, 2, 5], [0, 5, 3], [0, 3, 4],
    [1, 2, 4], [1, 5, 2], [1, 3, 5], [1, 4, 3],
  ];
  const positions = [], normals = [], uvs = [], indices = [];
  let idx = 0;
  for (const [ia, ib, ic] of tris) {
    const a = verts[ia], b = verts[ib], c = verts[ic];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    for (const p of [a, b, c]) {
      positions.push(p[0], p[1], p[2]);
      normals.push(nx, ny, nz);
    }
    uvs.push(0.5, 1, 0, 0, 1, 0);
    indices.push(idx, idx + 1, idx + 2);
    idx += 3;
  }
  return { positions, normals, uvs, indices };
}
