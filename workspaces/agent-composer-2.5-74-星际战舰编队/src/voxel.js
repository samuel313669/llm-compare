import { MAT, PALETTE, isGlass, isGlow } from './palette.js';

const CS = 32;
const CS3 = CS * CS * CS;

function packChunk(cx, cy, cz) {
  return ((cx + 256) & 511) | (((cy + 256) & 511) << 9) | (((cz + 256) & 511) << 18);
}

function div32(v) {
  return v >= 0 ? (v / CS) | 0 : -(((-v - 1) / CS) | 0) - 1;
}

export class VoxelGrid {
  constructor() {
    this.chunks = new Map();
    this.minX = 1e9;
    this.minY = 1e9;
    this.minZ = 1e9;
    this.maxX = -1e9;
    this.maxY = -1e9;
    this.maxZ = -1e9;
    this.count = 0;
  }

  _chunk(cx, cy, cz, create) {
    const k = packChunk(cx, cy, cz);
    let c = this.chunks.get(k);
    if (!c && create) {
      c = new Uint8Array(CS3);
      this.chunks.set(k, c);
    }
    return c;
  }

  get(x, y, z) {
    x |= 0; y |= 0; z |= 0;
    const cx = div32(x);
    const cy = div32(y);
    const cz = div32(z);
    const c = this._chunk(cx, cy, cz, false);
    if (!c) return 0;
    const lx = x - cx * CS;
    const ly = y - cy * CS;
    const lz = z - cz * CS;
    return c[lx + ly * CS + lz * CS * CS];
  }

  forEachOccupied(fn) {
    for (const [key, chunk] of this.chunks) {
      const cx = (key & 511) - 256;
      const cy = ((key >> 9) & 511) - 256;
      const cz = ((key >> 18) & 511) - 256;
      for (let lz = 0; lz < CS; lz++) {
        for (let ly = 0; ly < CS; ly++) {
          for (let lx = 0; lx < CS; lx++) {
            const v = chunk[lx + ly * CS + lz * CS * CS];
            if (v) fn(cx * CS + lx, cy * CS + ly, cz * CS + lz, v);
          }
        }
      }
    }
  }

  set(x, y, z, v) {
    x |= 0; y |= 0; z |= 0;
    const cx = div32(x);
    const cy = div32(y);
    const cz = div32(z);
    const c = this._chunk(cx, cy, cz, v !== 0);
    if (!c) return;
    const lx = x - cx * CS;
    const ly = y - cy * CS;
    const lz = z - cz * CS;
    const i = lx + ly * CS + lz * CS * CS;
    const prev = c[i];
    if (prev === v) return;
    if (prev === 0 && v !== 0) this.count++;
    if (prev !== 0 && v === 0) this.count--;
    c[i] = v;
    if (v !== 0) {
      if (x < this.minX) this.minX = x;
      if (y < this.minY) this.minY = y;
      if (z < this.minZ) this.minZ = z;
      if (x > this.maxX) this.maxX = x;
      if (y > this.maxY) this.maxY = y;
      if (z > this.maxZ) this.maxZ = z;
    }
  }

  fillBox(x0, y0, z0, x1, y1, z1, v) {
    if (x0 > x1) { const t = x0; x0 = x1; x1 = t; }
    if (y0 > y1) { const t = y0; y0 = y1; y1 = t; }
    if (z0 > z1) { const t = z0; z0 = z1; z1 = t; }
    x0 |= 0; y0 |= 0; z0 |= 0; x1 |= 0; y1 |= 0; z1 |= 0;
    for (let z = z0; z <= z1; z++) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) this.set(x, y, z, v);
      }
    }
  }

  fillBoxIf(x0, y0, z0, x1, y1, z1, v, pred) {
    if (x0 > x1) { const t = x0; x0 = x1; x1 = t; }
    if (y0 > y1) { const t = y0; y0 = y1; y1 = t; }
    if (z0 > z1) { const t = z0; z0 = z1; z1 = t; }
    for (let z = z0; z <= z1; z++) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (pred(this.get(x, y, z), x, y, z)) this.set(x, y, z, v);
        }
      }
    }
  }

  carveBox(x0, y0, z0, x1, y1, z1) {
    this.fillBox(x0, y0, z0, x1, y1, z1, 0);
  }

  shellBox(x0, y0, z0, x1, y1, z1, t, v) {
    this.fillBox(x0, y0, z0, x1, y1, z1, v);
    if (x1 - x0 > t * 2 && y1 - y0 > t * 2 && z1 - z0 > t * 2) {
      this.carveBox(x0 + t, y0 + t, z0 + t, x1 - t, y1 - t, z1 - t);
    }
  }

  bounds() {
    return {
      minX: this.minX, minY: this.minY, minZ: this.minZ,
      maxX: this.maxX, maxY: this.maxY, maxZ: this.maxZ,
    };
  }
}

function CS2Safe() {
  return CS * CS;
}

const FACES = [
  { d: [1, 0, 0], n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { d: [-1, 0, 0], n: [-1, 0, 0], u: [0, 1, 0], v: [0, 0, 1], c: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
  { d: [0, 1, 0], n: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { d: [0, -1, 0], n: [0, -1, 0], u: [0, 0, 1], v: [1, 0, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { d: [0, 0, 1], n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { d: [0, 0, -1], n: [0, 0, -1], u: [1, 0, 0], v: [0, 1, 0], c: [[0, 1, 0], [1, 1, 0], [1, 0, 0], [0, 0, 0]] },
];

function aoCorner(grid, x, y, z, face, corner) {
  const nx = face.n[0], ny = face.n[1], nz = face.n[2];
  const cx = corner[0] * 2 - 1;
  const cy = corner[1] * 2 - 1;
  const cz = corner[2] * 2 - 1;
  let sx = 0, sy = 0, sz = 0;
  if (nx !== 0) { sy = cy; sz = cz; }
  else if (ny !== 0) { sx = cx; sz = cz; }
  else { sx = cx; sy = cy; }
  const side1 = grid.get(x + nx + (nx !== 0 ? 0 : sx), y + ny + (ny !== 0 ? 0 : sy), z + nz) ? 1 : 0;
  const side2 = grid.get(x + nx, y + ny + (ny !== 0 ? 0 : sy), z + nz + (nz !== 0 ? 0 : sz)) ? 1 : 0;
  const cornerOcc = grid.get(
    x + nx + (nx !== 0 ? 0 : sx),
    y + ny + (ny !== 0 ? 0 : sy),
    z + nz + (nz !== 0 ? 0 : sz)
  ) ? 1 : 0;
  if (side1 && side2) return 0.35;
  return 1 - (side1 + side2 + cornerOcc) * 0.18;
}

export function meshVoxelGrid(grid, origin = { x: 0, y: 0, z: 0 }) {
  const opaque = makeBuckets();
  const glow = makeBuckets();
  const glass = makeBuckets();

  if (grid.count === 0) {
    return { opaque: emptyGeom(), glow: emptyGeom(), glass: emptyGeom() };
  }

  grid.forEachOccupied((x, y, z, m) => {
    const bucket = isGlass(m) ? glass : isGlow(m) ? glow : opaque;
    const pal = PALETTE[m] || PALETTE[MAT.HULL];
    for (let f = 0; f < 6; f++) {
      const face = FACES[f];
      const nb = grid.get(x + face.d[0], y + face.d[1], z + face.d[2]);
      if (nb && !isGlass(m) && !isGlow(m)) continue;
      if (nb === m) continue;
      if (nb && isGlow(m) && isGlow(nb)) continue;
      emitFace(bucket, grid, x, y, z, face, pal, origin);
    }
  });

  return {
    opaque: bake(opaque),
    glow: bake(glow),
    glass: bake(glass),
  };
}

function makeBuckets() {
  return { pos: [], nrm: [], col: [], emi: [], met: [], ao: [], loc: [], idx: [], v: 0 };
}

function emitFace(b, grid, x, y, z, face, pal, origin) {
  const base = b.v;
  for (let i = 0; i < 4; i++) {
    const c = face.c[i];
    const px = x + c[0] - origin.x;
    const py = y + c[1] - origin.y;
    const pz = z + c[2] - origin.z;
    b.pos.push(px, py, pz);
    b.nrm.push(face.n[0], face.n[1], face.n[2]);
    b.col.push(pal.color[0], pal.color[1], pal.color[2]);
    b.emi.push(pal.emit);
    b.met.push(pal.metal);
    b.ao.push(aoCorner(grid, x, y, z, face, c));
    b.loc.push(x + c[0], y + c[1], z + c[2]);
  }
  b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  b.v += 4;
}

function bake(b) {
  return {
    position: new Float32Array(b.pos),
    normal: new Float32Array(b.nrm),
    color: new Float32Array(b.col),
    emissive: new Float32Array(b.emi),
    metal: new Float32Array(b.met),
    ao: new Float32Array(b.ao),
    localPos: new Float32Array(b.loc),
    index: b.v > 65535 ? new Uint32Array(b.idx) : new Uint16Array(b.idx),
    count: b.idx.length,
  };
}

function emptyGeom() {
  return {
    position: new Float32Array(0),
    normal: new Float32Array(0),
    color: new Float32Array(0),
    emissive: new Float32Array(0),
    metal: new Float32Array(0),
    ao: new Float32Array(0),
    localPos: new Float32Array(0),
    index: new Uint16Array(0),
    count: 0,
  };
}

export function geometryFromBake(THREE, bakeData) {
  const g = new THREE.BufferGeometry();
  if (!bakeData.count) return g;
  g.setAttribute('position', new THREE.BufferAttribute(bakeData.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(bakeData.normal, 3));
  g.setAttribute('color', new THREE.BufferAttribute(bakeData.color, 3));
  g.setAttribute('emissive', new THREE.BufferAttribute(bakeData.emissive, 1));
  g.setAttribute('metal', new THREE.BufferAttribute(bakeData.metal, 1));
  g.setAttribute('ao', new THREE.BufferAttribute(bakeData.ao, 1));
  g.setAttribute('localPos', new THREE.BufferAttribute(bakeData.localPos, 3));
  g.setIndex(new THREE.BufferAttribute(bakeData.index, 1));
  g.computeBoundingSphere();
  return g;
}

export function centerOrigin(grid) {
  return {
    x: (grid.minX + grid.maxX + 1) * 0.5,
    y: (grid.minY + grid.maxY + 1) * 0.5,
    z: (grid.minZ + grid.maxZ + 1) * 0.5,
  };
}
