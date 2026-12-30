import * as THREE from 'three';
import { jitterColor } from './palette.js';

export function vkey(x, y, z) {
  return x + ',' + y + ',' + z;
}

export class VoxelWorld {
  constructor(vs = 0.25) {
    this.vs = vs;
    this.map = new Map();
    this.minX = Infinity;
    this.minY = Infinity;
    this.minZ = Infinity;
    this.maxX = -Infinity;
    this.maxY = -Infinity;
    this.maxZ = -Infinity;
  }

  set(x, y, z, color) {
    x = Math.round(x); y = Math.round(y); z = Math.round(z);
    this.map.set(vkey(x, y, z), color);
    if (x < this.minX) this.minX = x;
    if (y < this.minY) this.minY = y;
    if (z < this.minZ) this.minZ = z;
    if (x > this.maxX) this.maxX = x;
    if (y > this.maxY) this.maxY = y;
    if (z > this.maxZ) this.maxZ = z;
  }

  get(x, y, z) {
    return this.map.get(vkey(Math.round(x), Math.round(y), Math.round(z)));
  }

  has(x, y, z) {
    return this.map.has(vkey(Math.round(x), Math.round(y), Math.round(z)));
  }

  fillBox(x0, y0, z0, x1, y1, z1, color) {
    const xa = Math.round(Math.min(x0, x1)), xb = Math.round(Math.max(x0, x1));
    const ya = Math.round(Math.min(y0, y1)), yb = Math.round(Math.max(y0, y1));
    const za = Math.round(Math.min(z0, z1)), zb = Math.round(Math.max(z0, z1));
    for (let x = xa; x <= xb; x++) {
      for (let y = ya; y <= yb; y++) {
        for (let z = za; z <= zb; z++) this.set(x, y, z, color);
      }
    }
  }

  hollowBox(x0, y0, z0, x1, y1, z1, color, thick = 1) {
    const xa = Math.min(x0, x1) | 0, xb = Math.max(x0, x1) | 0;
    const ya = Math.min(y0, y1) | 0, yb = Math.max(y0, y1) | 0;
    const za = Math.min(z0, z1) | 0, zb = Math.max(z0, z1) | 0;
    for (let x = xa; x <= xb; x++) {
      for (let y = ya; y <= yb; y++) {
        for (let z = za; z <= zb; z++) {
          const edge =
            x < xa + thick || x > xb - thick ||
            y < ya + thick || y > yb - thick ||
            z < za + thick || z > zb - thick;
          if (edge) this.set(x, y, z, color);
        }
      }
    }
  }

  fillDisk(cx, cz, y, r, color, y2 = y) {
    const rr = r * r;
    const x0 = Math.floor(cx - r), x1 = Math.ceil(cx + r);
    const z0 = Math.floor(cz - r), z1 = Math.ceil(cz + r);
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const dx = x + 0.5 - cx, dz = z + 0.5 - cz;
        if (dx * dx + dz * dz <= rr) {
          for (let yy = y; yy <= y2; yy++) this.set(x, yy, z, color);
        }
      }
    }
  }

  fillRing(cx, cz, y, r0, r1, color, y2 = y) {
    const a0 = r0 * r0, a1 = r1 * r1;
    const x0 = Math.floor(cx - r1), x1 = Math.ceil(cx + r1);
    const z0 = Math.floor(cz - r1), z1 = Math.ceil(cz + r1);
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const dx = x + 0.5 - cx, dz = z + 0.5 - cz;
        const d = dx * dx + dz * dz;
        if (d >= a0 && d <= a1) {
          for (let yy = y; yy <= y2; yy++) this.set(x, yy, z, color);
        }
      }
    }
  }

  column(x, z, y0, y1, color) {
    for (let y = y0; y <= y1; y++) this.set(x, y, z, color);
  }
}

const FACE_DEFS = [
  { n: [1, 0, 0], q: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { n: [-1, 0, 0], q: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
  { n: [0, 1, 0], q: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], q: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], q: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], q: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

function vertexAO(world, x, y, z, nx, ny, nz, cx, cy, cz) {
  const sx = cx === 1 ? 1 : -1;
  const sy = cy === 1 ? 1 : -1;
  const sz = cz === 1 ? 1 : -1;
  let side1 = 0, side2 = 0, corner = 0;
  if (nx !== 0) {
    side1 = world.has(x + nx, y + sy, z) ? 1 : 0;
    side2 = world.has(x + nx, y, z + sz) ? 1 : 0;
    corner = world.has(x + nx, y + sy, z + sz) ? 1 : 0;
  } else if (ny !== 0) {
    side1 = world.has(x + sx, y + ny, z) ? 1 : 0;
    side2 = world.has(x, y + ny, z + sz) ? 1 : 0;
    corner = world.has(x + sx, y + ny, z + sz) ? 1 : 0;
  } else {
    side1 = world.has(x + sx, y, z + nz) ? 1 : 0;
    side2 = world.has(x, y + sy, z + nz) ? 1 : 0;
    corner = world.has(x + sx, y + sy, z + nz) ? 1 : 0;
  }
  if (side1 && side2) return 0.58;
  return 1 - (side1 + side2 + corner) * 0.12;
}

export function meshVoxelWorld(world, origin = { x: 0, y: 0, z: 0 }) {
  const vs = world.vs;
  const positions = [];
  const normals = [];
  const colors = [];
  const aos = [];
  const indices = [];
  let vert = 0;

  for (const [key, col] of world.map) {
    const [xs, ys, zs] = key.split(',');
    const x = +xs, y = +ys, z = +zs;
    const rgb = jitterColor(col, x, y, z, 0.03);
    for (const face of FACE_DEFS) {
      const nx = x + face.n[0], ny = y + face.n[1], nz = z + face.n[2];
      if (world.has(nx, ny, nz)) continue;
      const aoVals = [];
      for (let i = 0; i < 4; i++) {
        const c = face.q[i];
        positions.push((x + c[0]) * vs + origin.x, (y + c[1]) * vs + origin.y, (z + c[2]) * vs + origin.z);
        normals.push(face.n[0], face.n[1], face.n[2]);
        colors.push(rgb.r, rgb.g, rgb.b);
        const ao = vertexAO(world, x, y, z, face.n[0], face.n[1], face.n[2], c[0], c[1], c[2]);
        aos.push(ao);
        aoVals.push(ao);
      }
      if (aoVals[0] + aoVals[2] > aoVals[1] + aoVals[3]) {
        indices.push(vert, vert + 1, vert + 2, vert, vert + 2, vert + 3);
      } else {
        indices.push(vert + 1, vert + 2, vert + 3, vert + 1, vert + 3, vert);
      }
      vert += 4;
    }
  }

  const geo = new THREE.BufferGeometry();
  if (positions.length === 0) return geo;
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('ao', new THREE.Float32BufferAttribute(aos, 1));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

export function meshHeightmap(height, mat, nx, nz, vs, origin, waterMask) {
  const positions = [];
  const normals = [];
  const colors = [];
  const aos = [];
  const indices = [];
  let vert = 0;

  const hAt = (x, z) => {
    if (x < 0 || z < 0 || x >= nx || z >= nz) return 0;
    return height[x + z * nx];
  };
  const mAt = (x, z) => {
    if (x < 0 || z < 0 || x >= nx || z >= nz) return mat[0];
    return mat[x + z * nx];
  };

  const emitQuad = (pts, n, col, ao = 1) => {
    const rgb = jitterColor(col, pts[0][0] * 4, pts[0][1] * 4, pts[0][2] * 4, 0.025);
    for (let i = 0; i < 4; i++) {
      positions.push(pts[i][0], pts[i][1], pts[i][2]);
      normals.push(n[0], n[1], n[2]);
      colors.push(rgb.r, rgb.g, rgb.b);
      aos.push(ao);
    }
    indices.push(vert, vert + 1, vert + 2, vert, vert + 2, vert + 3);
    vert += 4;
  };

  const visited = new Uint8Array(nx * nz);
  for (let z = 0; z < nz; z++) {
    for (let x = 0; x < nx; x++) {
      const i = x + z * nx;
      if (visited[i]) continue;
      const h = height[i];
      const m = mat[i];
      let w = 1;
      while (x + w < nx && !visited[x + w + z * nx] && height[x + w + z * nx] === h && mat[x + w + z * nx] === m) w++;
      let d = 1;
      grow: while (z + d < nz) {
        for (let k = 0; k < w; k++) {
          const j = x + k + (z + d) * nx;
          if (visited[j] || height[j] !== h || mat[j] !== m) break grow;
        }
        d++;
      }
      for (let zz = 0; zz < d; zz++) {
        for (let xx = 0; xx < w; xx++) visited[x + xx + (z + zz) * nx] = 1;
      }
      const y = h * vs + origin.y;
      const x0 = x * vs + origin.x;
      const z0 = z * vs + origin.z;
      const x1 = (x + w) * vs + origin.x;
      const z1 = (z + d) * vs + origin.z;
      emitQuad(
        [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]],
        [0, 1, 0],
        m,
        1
      );
    }
  }

  for (let z = 0; z < nz; z++) {
    for (let x = 0; x < nx; x++) {
      const h = hAt(x, z);
      const m = mAt(x, z);
      const sides = [
        { dx: 1, dz: 0, n: [1, 0, 0] },
        { dx: -1, dz: 0, n: [-1, 0, 0] },
        { dx: 0, dz: 1, n: [0, 0, 1] },
        { dx: 0, dz: -1, n: [0, 0, -1] },
      ];
      for (const s of sides) {
        const nh = hAt(x + s.dx, z + s.dz);
        if (nh >= h) continue;
        for (let yv = nh; yv < h; yv++) {
          const y0 = yv * vs + origin.y;
          const y1 = (yv + 1) * vs + origin.y;
          const x0 = x * vs + origin.x;
          const z0 = z * vs + origin.z;
          const x1 = (x + 1) * vs + origin.x;
          const z1 = (z + 1) * vs + origin.z;
          let pts;
          if (s.dx === 1) pts = [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]];
          else if (s.dx === -1) pts = [[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]];
          else if (s.dz === 1) pts = [[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]];
          else pts = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]];
          const wet = waterMask && waterMask[x + z * nx] ? 0.92 : 1;
          emitQuad(pts, s.n, m, 0.78 * wet);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('ao', new THREE.Float32BufferAttribute(aos, 1));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

export function metersToVoxel(m, vs = 0.25) {
  return Math.round(m / vs);
}
