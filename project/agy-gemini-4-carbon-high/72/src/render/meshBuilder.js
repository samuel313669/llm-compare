// Procedural 3D Geometry Primitives for WebGL2 Renderer
// Each builder returns { positions: Float32Array, normals: Float32Array, uvs: Float32Array, indices: Uint16Array }

function packMesh(pos, norm, uv, idx) {
  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    uvs: new Float32Array(uv),
    indices: new Uint16Array(idx)
  };
}

export function createBoxMesh(w = 1, h = 1, d = 1) {
  const hx = w * 0.5, hy = h * 0.5, hz = d * 0.5;
  const faces = [
    // +Y top
    { n: [0, 1, 0], v: [[-hx, hy, -hz], [-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz]] },
    // -Y bottom
    { n: [0, -1, 0], v: [[-hx, -hy, hz], [-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz]] },
    // +Z front
    { n: [0, 0, 1], v: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },
    // -Z back
    { n: [0, 0, -1], v: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] },
    // +X right
    { n: [1, 0, 0], v: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]] },
    // -X left
    { n: [-1, 0, 0], v: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]] }
  ];
  const pos = [], norm = [], uv = [], idx = [];
  let base = 0;
  for (const f of faces) {
    for (let i = 0; i < 4; i++) {
      pos.push(...f.v[i]);
      norm.push(...f.n);
    }
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    base += 4;
  }
  return packMesh(pos, norm, uv, idx);
}

/**
 * Beveled prism / tapered cylinder (great for octagonal platforms, hexagonal bastions, barrels, cones).
 */
export function createCylinderMesh(rTop = 0.5, rBot = 0.5, height = 1.0, segs = 8) {
  const hy = height * 0.5;
  const pos = [], norm = [], uv = [], idx = [];
  let base = 0;

  const slopeY = (rBot - rTop) / (height || 1);

  // Side quads (flat-shaded per facet when segs <= 8 for crisp sci-fi armor facets, smooth when segs > 12)
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const cm = Math.cos((a0 + a1) * 0.5), sm = Math.sin((a0 + a1) * 0.5);

    const useSmooth = segs > 10;
    const n0 = useSmooth ? [c0, slopeY, s0] : [cm, slopeY, sm];
    const n1 = useSmooth ? [c1, slopeY, s1] : [cm, slopeY, sm];
    const nl0 = Math.hypot(...n0) || 1;
    const nl1 = Math.hypot(...n1) || 1;

    pos.push(c0 * rBot, -hy, s0 * rBot);
    pos.push(c1 * rBot, -hy, s1 * rBot);
    pos.push(c1 * rTop, hy, s1 * rTop);
    pos.push(c0 * rTop, hy, s0 * rTop);

    norm.push(n0[0] / nl0, n0[1] / nl0, n0[2] / nl0);
    norm.push(n1[0] / nl1, n1[1] / nl1, n1[2] / nl1);
    norm.push(n1[0] / nl1, n1[1] / nl1, n1[2] / nl1);
    norm.push(n0[0] / nl0, n0[1] / nl0, n0[2] / nl0);

    uv.push(i / segs, 0, (i + 1) / segs, 0, (i + 1) / segs, 1, i / segs, 1);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    base += 4;
  }

  // Top cap
  if (rTop > 0.001) {
    const centerIdx = base;
    pos.push(0, hy, 0);
    norm.push(0, 1, 0);
    uv.push(0.5, 0.5);
    base++;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      pos.push(c * rTop, hy, s * rTop);
      norm.push(0, 1, 0);
      uv.push(c * 0.5 + 0.5, s * 0.5 + 0.5);
      if (i < segs) {
        idx.push(centerIdx, base + i + 1, base + i);
      }
    }
    base += segs + 1;
  }

  // Bottom cap
  if (rBot > 0.001) {
    const centerIdx = base;
    pos.push(0, -hy, 0);
    norm.push(0, -1, 0);
    uv.push(0.5, 0.5);
    base++;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      pos.push(c * rBot, -hy, s * rBot);
      norm.push(0, -1, 0);
      uv.push(c * 0.5 + 0.5, s * 0.5 + 0.5);
      if (i < segs) {
        idx.push(centerIdx, base + i, base + i + 1);
      }
    }
  }

  return packMesh(pos, norm, uv, idx);
}

/**
 * Octahedron / Crystal mesh for Ransomware, Honeypot decoy core, and Data Center Core vaults.
 */
export function createOctahedronMesh(rx = 0.5, ry = 0.7, rz = 0.5) {
  const top = [0, ry, 0];
  const bot = [0, -ry, 0];
  const ring = [
    [rx, 0, 0],
    [0, 0, rz],
    [-rx, 0, 0],
    [0, 0, -rz]
  ];
  const pos = [], norm = [], uv = [], idx = [];
  let base = 0;

  const addTri = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    pos.push(...a, ...b, ...c);
    norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uv.push(0.5, 1, 0, 0, 1, 0);
    idx.push(base, base + 1, base + 2);
    base += 3;
  };

  for (let i = 0; i < 4; i++) {
    const p0 = ring[i];
    const p1 = ring[(i + 1) % 4];
    addTri(top, p1, p0);
    addTri(bot, p0, p1);
  }
  return packMesh(pos, norm, uv, idx);
}

/**
 * 3D Torus / Halo Ring for Sandbox scanners, Repair gyroscopes, Exchange Node portals, and Boss halos.
 */
export function createTorusMesh(majorR = 0.45, tubeR = 0.06, majorSegs = 20, tubeSegs = 8) {
  const pos = [], norm = [], uv = [], idx = [];
  for (let i = 0; i <= majorSegs; i++) {
    const u = (i / majorSegs) * Math.PI * 2;
    const cu = Math.cos(u), su = Math.sin(u);
    for (let j = 0; j <= tubeSegs; j++) {
      const v = (j / tubeSegs) * Math.PI * 2;
      const cv = Math.cos(v), sv = Math.sin(v);
      const r = majorR + tubeR * cv;
      pos.push(r * cu, tubeR * sv, r * su);
      norm.push(cv * cu, sv, cv * su);
      uv.push(i / majorSegs, j / tubeSegs);
    }
  }
  const stride = tubeSegs + 1;
  for (let i = 0; i < majorSegs; i++) {
    for (let j = 0; j < tubeSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      idx.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  return packMesh(pos, norm, uv, idx);
}

/**
 * Flat Horizontal Disc / Annulus Ring on XZ plane (for shockwaves, range previews, altitude projections).
 */
export function createFlatRingMesh(innerR = 0.78, outerR = 1.0, segs = 36) {
  const pos = [], norm = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    pos.push(c * innerR, 0, s * innerR);
    norm.push(0, 1, 0);
    uv.push(i / segs, 0);

    pos.push(c * outerR, 0, s * outerR);
    norm.push(0, 1, 0);
    uv.push(i / segs, 1);
  }
  for (let i = 0; i < segs; i++) {
    const b = i * 2;
    idx.push(b, b + 2, b + 3, b, b + 3, b + 1);
  }
  return packMesh(pos, norm, uv, idx);
}

/**
 * Directional Sector Cone on XZ plane pointing toward +Z (yaw-rotated for Interceptor range preview).
 */
export function createSectorMesh(radius = 1.0, halfAngleRad = Math.acos(0.42), segs = 22) {
  const pos = [0, 0, 0];
  const norm = [0, 1, 0];
  const uv = [0.5, 0];
  const idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = -halfAngleRad + (i / segs) * (halfAngleRad * 2);
    const x = Math.sin(t) * radius;
    const z = Math.cos(t) * radius;
    pos.push(x, 0, z);
    norm.push(0, 1, 0);
    uv.push(i / segs, 1);
    if (i < segs) {
      idx.push(0, i + 1, i + 2);
    }
  }
  return packMesh(pos, norm, uv, idx);
}

/**
 * Translucent Dome / Hemisphere for Hexagonal Energy Shields.
 */
export function createDomeMesh(radius = 0.65, lonSegs = 12, latSegs = 6) {
  const pos = [], norm = [], uv = [], idx = [];
  for (let lat = 0; lat <= latSegs; lat++) {
    const phi = (lat / latSegs) * (Math.PI * 0.5);
    const y = Math.sin(phi) * radius;
    const r = Math.cos(phi) * radius;
    for (let lon = 0; lon <= lonSegs; lon++) {
      const theta = (lon / lonSegs) * Math.PI * 2;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      pos.push(x, y, z);
      const len = Math.hypot(x, y, z) || 1;
      norm.push(x / len, y / len, z / len);
      uv.push(lon / lonSegs, lat / latSegs);
    }
  }
  const stride = lonSegs + 1;
  for (let lat = 0; lat < latSegs; lat++) {
    for (let lon = 0; lon < lonSegs; lon++) {
      const a = lat * stride + lon;
      const b = (lat + 1) * stride + lon;
      idx.push(a, a + 1, b + 1, a, b + 1, b);
    }
  }
  return packMesh(pos, norm, uv, idx);
}

/**
 * Directional Chevron Arrow on XZ plane pointing toward +Z (for animated route flow markers).
 */
export function createChevronMesh(w = 0.28, len = 0.34) {
  const pos = [
    0, 0, len * 0.55,          // 0 tip
    -w * 0.5, 0, -len * 0.45,  // 1 left tail outer
    0, 0, -len * 0.12,         // 2 inner notch
    w * 0.5, 0, -len * 0.45    // 3 right tail outer
  ];
  const norm = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
  const uv = [0.5, 1, 0, 0, 0.5, 0.35, 1, 0];
  const idx = [0, 2, 1, 0, 3, 2];
  return packMesh(pos, norm, uv, idx);
}
