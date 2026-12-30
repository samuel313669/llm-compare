import * as THREE from 'three';
import { hexToRGB, snap } from './palette.js';

/**
 * Material type codes packed into vertex attribute `aMatType`:
 * 0 = Matte / Painted Architecture (clean white/pastel smooth paint)
 * 1 = Glazed Ceramic Tile (plaza, decks, pool rims — subtle tile grout + wet specular)
 * 2 = Wet Fiberglass Slide (high gloss, elongated sunlit highlight, vivid color)
 * 3 = Underwater Pool Tile (receives animated caustic light patterns!)
 * 4 = Warm Wood Plank (decks, bridges, cabanas, boardwalk)
 * 5 = Beach Sand (fine sunlit grain)
 * 6 = Mountain Rock (faceted warm grey, wet dark near water)
 * 7 = Tropical Foliage (yellow-green lit -> blue-green shaded)
 * 8 = Chrome / Metal Railings & Hardware (bright specular)
 */
export const MAT = {
  PAINT: 0,
  TILE: 1,
  SLIDE: 2,
  POOL_FLOOR: 3,
  WOOD: 4,
  SAND: 5,
  ROCK: 6,
  FOLIAGE: 7,
  METAL: 8,
};

// 6 face definitions: dir, 4 corners (CCW outward), tangent axes for 4-corner AO
const FACES = [
  { // +X
    dir: [1, 0, 0],
    corners: [
      { pos: [1, 0, 1], s1: [1, -1, 0], s2: [1, 0, 1], c: [1, -1, 1] },
      { pos: [1, 0, 0], s1: [1, -1, 0], s2: [1, 0, -1], c: [1, -1, -1] },
      { pos: [1, 1, 0], s1: [1, 1, 0], s2: [1, 0, -1], c: [1, 1, -1] },
      { pos: [1, 1, 1], s1: [1, 1, 0], s2: [1, 0, 1], c: [1, 1, 1] },
    ],
  },
  { // -X
    dir: [-1, 0, 0],
    corners: [
      { pos: [0, 0, 0], s1: [-1, -1, 0], s2: [-1, 0, -1], c: [-1, -1, -1] },
      { pos: [0, 0, 1], s1: [-1, -1, 0], s2: [-1, 0, 1], c: [-1, -1, 1] },
      { pos: [0, 1, 1], s1: [-1, 1, 0], s2: [-1, 0, 1], c: [-1, 1, 1] },
      { pos: [0, 1, 0], s1: [-1, 1, 0], s2: [-1, 0, -1], c: [-1, 1, -1] },
    ],
  },
  { // +Y
    dir: [0, 1, 0],
    corners: [
      { pos: [0, 1, 1], s1: [-1, 1, 0], s2: [0, 1, 1], c: [-1, 1, 1] },
      { pos: [1, 1, 1], s1: [1, 1, 0], s2: [0, 1, 1], c: [1, 1, 1] },
      { pos: [1, 1, 0], s1: [1, 1, 0], s2: [0, 1, -1], c: [1, 1, -1] },
      { pos: [0, 1, 0], s1: [-1, 1, 0], s2: [0, 1, -1], c: [-1, 1, -1] },
    ],
  },
  { // -Y
    dir: [0, -1, 0],
    corners: [
      { pos: [0, 0, 0], s1: [-1, -1, 0], s2: [0, -1, -1], c: [-1, -1, -1] },
      { pos: [1, 0, 0], s1: [1, -1, 0], s2: [0, -1, -1], c: [1, -1, -1] },
      { pos: [1, 0, 1], s1: [1, -1, 0], s2: [0, -1, 1], c: [1, -1, 1] },
      { pos: [0, 0, 1], s1: [-1, -1, 0], s2: [0, -1, 1], c: [-1, -1, 1] },
    ],
  },
  { // +Z
    dir: [0, 0, 1],
    corners: [
      { pos: [0, 0, 1], s1: [-1, 0, 1], s2: [0, -1, 1], c: [-1, -1, 1] },
      { pos: [1, 0, 1], s1: [1, 0, 1], s2: [0, -1, 1], c: [1, -1, 1] },
      { pos: [1, 1, 1], s1: [1, 0, 1], s2: [0, 1, 1], c: [1, 1, 1] },
      { pos: [0, 1, 1], s1: [-1, 0, 1], s2: [0, 1, 1], c: [-1, 1, 1] },
    ],
  },
  { // -Z
    dir: [0, 0, -1],
    corners: [
      { pos: [1, 0, 0], s1: [1, 0, -1], s2: [0, -1, -1], c: [1, -1, -1] },
      { pos: [0, 0, 0], s1: [-1, 0, -1], s2: [0, -1, -1], c: [-1, -1, -1] },
      { pos: [0, 1, 0], s1: [-1, 0, -1], s2: [0, 1, -1], c: [-1, 1, -1] },
      { pos: [1, 1, 0], s1: [1, 0, -1], s2: [0, 1, -1], c: [1, 1, -1] },
    ],
  },
];

// Soft luminous anime AO table (3 neighbors -> 0.72, 2 -> 0.82, 1 -> 0.91, 0 -> 1.0)
const AO_TABLE = [1.0, 0.91, 0.82, 0.72];

/**
 * 31-bit integer key for fast voxel grid hashing.
 * Supports ix in [-1024, 1023], iy in [-128, 383], iz in [-1024, 1023].
 */
function packKey(ix, iy, iz) {
  return ((ix + 1024) & 0x7ff) | (((iy + 128) & 0x1ff) << 11) | (((iz + 1024) & 0x7ff) << 20);
}

function unpackX(key) {
  return (key & 0x7ff) - 1024;
}
function unpackY(key) {
  return ((key >> 11) & 0x1ff) - 128;
}
function unpackZ(key) {
  return ((key >> 20) & 0x7ff) - 1024;
}

/**
 * High-performance face-culled VoxelGrid with 4-corner Ambient Occlusion.
 * Used for curved slides, funnels, bowls, half-pipes, sculpted animals, trees, and micro-voxel props.
 */
export class VoxelGrid {
  constructor(voxelSize = 0.25, originX = 0, originY = 0, originZ = 0) {
    this.voxelSize = voxelSize;
    this.ox = originX;
    this.oy = originY;
    this.oz = originZ;
    // key -> packed (hexColor in lower 24 bits, matType in bits 24..28)
    this.cells = new Map();
  }

  set(ix, iy, iz, hexColor, matType = MAT.PAINT, overwrite = true) {
    if (ix < -1024 || ix > 1023 || iy < -128 || iy > 383 || iz < -1024 || iz > 1023) return;
    const key = packKey(ix, iy, iz);
    if (!overwrite && this.cells.has(key)) return;
    this.cells.set(key, (hexColor & 0xffffff) | ((matType & 0x1f) << 24));
  }

  setWorld(wx, wy, wz, hexColor, matType = MAT.PAINT, overwrite = true) {
    const inv = 1 / this.voxelSize;
    const ix = Math.floor((wx - this.ox) * inv);
    const iy = Math.floor((wy - this.oy) * inv);
    const iz = Math.floor((wz - this.oz) * inv);
    this.set(ix, iy, iz, hexColor, matType, overwrite);
  }

  delete(ix, iy, iz) {
    if (ix < -1024 || ix > 1023 || iy < -128 || iy > 383 || iz < -1024 || iz > 1023) return;
    this.cells.delete(packKey(ix, iy, iz));
  }

  has(ix, iy, iz) {
    if (ix < -1024 || ix > 1023 || iy < -128 || iy > 383 || iz < -1024 || iz > 1023) return false;
    return this.cells.has(packKey(ix, iy, iz));
  }

  fillBoxInt(x0, y0, z0, x1, y1, z1, hexColor, matType = MAT.PAINT, overwrite = true) {
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    const minY = Math.min(y0, y1);
    const maxY = Math.max(y0, y1);
    const minZ = Math.min(z0, z1);
    const maxZ = Math.max(z0, z1);
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          this.set(x, y, z, hexColor, matType, overwrite);
        }
      }
    }
  }

  fillSphereWorld(cx, cy, cz, radius, hexColor, matType = MAT.FOLIAGE, overwrite = true) {
    const inv = 1 / this.voxelSize;
    const ix0 = Math.floor((cx - radius - this.ox) * inv);
    const ix1 = Math.ceil((cx + radius - this.ox) * inv);
    const iy0 = Math.floor((cy - radius - this.oy) * inv);
    const iy1 = Math.ceil((cy + radius - this.oy) * inv);
    const iz0 = Math.floor((cz - radius - this.oz) * inv);
    const iz1 = Math.ceil((cz + radius - this.oz) * inv);
    const r2 = radius * radius;
    const s = this.voxelSize;
    for (let ix = ix0; ix <= ix1; ix++) {
      const dx = this.ox + (ix + 0.5) * s - cx;
      for (let iy = iy0; iy <= iy1; iy++) {
        const dy = this.oy + (iy + 0.5) * s - cy;
        for (let iz = iz0; iz <= iz1; iz++) {
          const dz = this.oz + (iz + 0.5) * s - cz;
          if (dx * dx + dy * dy + dz * dz <= r2) {
            this.set(ix, iy, iz, hexColor, matType, overwrite);
          }
        }
      }
    }
  }

  fillEllipsoidWorld(cx, cy, cz, rx, ry, rz, hexColor, matType = MAT.FOLIAGE, overwrite = true) {
    const inv = 1 / this.voxelSize;
    const ix0 = Math.floor((cx - rx - this.ox) * inv);
    const ix1 = Math.ceil((cx + rx - this.ox) * inv);
    const iy0 = Math.floor((cy - ry - this.oy) * inv);
    const iy1 = Math.ceil((cy + ry - this.oy) * inv);
    const iz0 = Math.floor((cz - rz - this.oz) * inv);
    const iz1 = Math.ceil((cz + rz - this.oz) * inv);
    const s = this.voxelSize;
    for (let ix = ix0; ix <= ix1; ix++) {
      const dx = (this.ox + (ix + 0.5) * s - cx) / rx;
      for (let iy = iy0; iy <= iy1; iy++) {
        const dy = (this.oy + (iy + 0.5) * s - cy) / ry;
        for (let iz = iz0; iz <= iz1; iz++) {
          const dz = (this.oz + (iz + 0.5) * s - cz) / rz;
          if (dx * dx + dy * dy + dz * dz <= 1.0) {
            this.set(ix, iy, iz, hexColor, matType, overwrite);
          }
        }
      }
    }
  }

  buildGeometry(occluderGrid = null, shaderVoxelSize = null) {
    const s = this.voxelSize;
    const shS = shaderVoxelSize ?? s;
    const ox = this.ox;
    const oy = this.oy;
    const oz = this.oz;
    const cells = this.cells;
    const occ = occluderGrid ? occluderGrid.cells : null;

    const positions = [];
    const normals = [];
    const colors = [];
    const aos = [];
    const matTypes = [];
    const voxelSizes = [];
    const indices = [];

    const rgbCache = new Map();
    const getRGB = (hex) => {
      let c = rgbCache.get(hex);
      if (!c) {
        c = hexToRGB(hex);
        rgbCache.set(hex, c);
      }
      return c;
    };

    const isSolid = (ix, iy, iz) => {
      const k = packKey(ix, iy, iz);
      return cells.has(k) || (occ !== null && occ.has(k));
    };

    let vertOffset = 0;

    for (const [key, val] of cells) {
      const ix = unpackX(key);
      const iy = unpackY(key);
      const iz = unpackZ(key);
      const hex = val & 0xffffff;
      const matType = (val >> 24) & 0x1f;
      const rgb = getRGB(hex);

      for (let f = 0; f < 6; f++) {
        const face = FACES[f];
        const nx = ix + face.dir[0];
        const ny = iy + face.dir[1];
        const nz = iz + face.dir[2];

        // Cull interior faces between voxels of this grid
        if (cells.has(packKey(nx, ny, nz))) continue;

        const cAO = [0, 0, 0, 0];
        for (let ci = 0; ci < 4; ci++) {
          const corner = face.corners[ci];
          const px = ox + (ix + corner.pos[0]) * s;
          const py = oy + (iy + corner.pos[1]) * s;
          const pz = oz + (iz + corner.pos[2]) * s;
          positions.push(px, py, pz);
          normals.push(face.dir[0], face.dir[1], face.dir[2]);
          colors.push(rgb[0], rgb[1], rgb[2]);
          matTypes.push(matType);
          voxelSizes.push(shS);

          const s1 = isSolid(ix + corner.s1[0], iy + corner.s1[1], iz + corner.s1[2]) ? 1 : 0;
          const s2 = isSolid(ix + corner.s2[0], iy + corner.s2[1], iz + corner.s2[2]) ? 1 : 0;
          const cr = (s1 && s2) ? 1 : (isSolid(ix + corner.c[0], iy + corner.c[1], iz + corner.c[2]) ? 1 : 0);
          const occCount = (s1 && s2) ? 3 : (s1 + s2 + cr);
          const aoVal = AO_TABLE[occCount];
          cAO[ci] = aoVal;
          aos.push(aoVal);
        }

        // Flip quad diagonal to avoid AO interpolation artifacts
        if (cAO[0] + cAO[2] > cAO[1] + cAO[3]) {
          indices.push(vertOffset, vertOffset + 1, vertOffset + 2);
          indices.push(vertOffset, vertOffset + 2, vertOffset + 3);
        } else {
          indices.push(vertOffset + 1, vertOffset + 2, vertOffset + 3);
          indices.push(vertOffset + 1, vertOffset + 3, vertOffset);
        }
        vertOffset += 4;
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geom.setAttribute('aAO', new THREE.Float32BufferAttribute(aos, 1));
    geom.setAttribute('aMatType', new THREE.Float32BufferAttribute(matTypes, 1));
    geom.setAttribute('aVoxelSize', new THREE.Float32BufferAttribute(voxelSizes, 1));
    geom.setIndex(indices);
    geom.computeBoundingSphere();
    return geom;
  }
}

/**
 * High-speed grid-aligned Voxel Cuboid Batcher.
 * Snaps every box cleanly to 0.25m or 0.125m grid, applies clean top/bottom/contact AO,
 * and packs thousands of architectural boxes into a single low-overhead BufferGeometry.
 * World-space voxel shading in createAnimeVoxelMaterial renders crisp 0.25m / 0.125m
 * per-voxel cells and bevel seams across every surface.
 */
export class VoxelBatcher {
  constructor(defaultVoxelSize = 0.25) {
    this.defaultVoxelSize = defaultVoxelSize;
    this.positions = [];
    this.normals = [];
    this.colors = [];
    this.aos = [];
    this.matTypes = [];
    this.voxelSizes = [];
    this.indices = [];
    this.vertCount = 0;
    this.rgbCache = new Map();
  }

  _rgb(hex) {
    let c = this.rgbCache.get(hex);
    if (!c) {
      c = hexToRGB(hex);
      this.rgbCache.set(hex, c);
    }
    return c;
  }

  /**
   * Add a grid-aligned axis-aligned box from [x0,y0,z0] to [x1,y1,z1].
   * opts: { mat, voxelSize, topAO, botAO, skipBottom, skipTop }
   */
  addBox(x0, y0, z0, x1, y1, z1, hexColor, opts = {}) {
    const s = opts.voxelSize ?? this.defaultVoxelSize;
    const ax0 = snap(Math.min(x0, x1), s);
    const ax1 = snap(Math.max(x0, x1), s);
    const ay0 = snap(Math.min(y0, y1), s);
    const ay1 = snap(Math.max(y0, y1), s);
    const az0 = snap(Math.min(z0, z1), s);
    const az1 = snap(Math.max(z0, z1), s);
    if (ax1 - ax0 < 1e-4 || ay1 - ay0 < 1e-4 || az1 - az0 < 1e-4) return;

    const rgb = this._rgb(hexColor);
    const mat = opts.mat ?? MAT.PAINT;
    const topAO = opts.topAO ?? 1.0;
    const botAO = opts.botAO ?? 0.90;
    const skipBottom = opts.skipBottom ?? false;
    const skipTop = opts.skipTop ?? false;

    const pushQuad = (p0, p1, p2, p3, nx, ny, nz, ao0, ao1, ao2, ao3) => {
      const base = this.vertCount;
      this.positions.push(
        p0[0], p0[1], p0[2],
        p1[0], p1[1], p1[2],
        p2[0], p2[1], p2[2],
        p3[0], p3[1], p3[2]
      );
      this.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
      this.colors.push(
        rgb[0], rgb[1], rgb[2],
        rgb[0], rgb[1], rgb[2],
        rgb[0], rgb[1], rgb[2],
        rgb[0], rgb[1], rgb[2]
      );
      this.aos.push(ao0, ao1, ao2, ao3);
      this.matTypes.push(mat, mat, mat, mat);
      this.voxelSizes.push(s, s, s, s);
      this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      this.vertCount += 4;
    };

    // +X
    pushQuad([ax1, ay0, az1], [ax1, ay0, az0], [ax1, ay1, az0], [ax1, ay1, az1], 1, 0, 0, botAO, botAO, topAO, topAO);
    // -X
    pushQuad([ax0, ay0, az0], [ax0, ay0, az1], [ax0, ay1, az1], [ax0, ay1, az0], -1, 0, 0, botAO, botAO, topAO, topAO);
    // +Y
    if (!skipTop) {
      pushQuad([ax0, ay1, az1], [ax1, ay1, az1], [ax1, ay1, az0], [ax0, ay1, az0], 0, 1, 0, topAO, topAO, topAO, topAO);
    }
    // -Y
    if (!skipBottom) {
      pushQuad([ax0, ay0, az0], [ax1, ay0, az0], [ax1, ay0, az1], [ax0, ay0, az1], 0, -1, 0, botAO, botAO, botAO, botAO);
    }
    // +Z
    pushQuad([ax0, ay0, az1], [ax1, ay0, az1], [ax1, ay1, az1], [ax0, ay1, az1], 0, 0, 1, botAO, botAO, topAO, topAO);
    // -Z
    pushQuad([ax1, ay0, az0], [ax0, ay0, az0], [ax0, ay1, az0], [ax1, ay1, az0], 0, 0, -1, botAO, botAO, topAO, topAO);
  }

  /**
   * Convenience: box centered at (cx, cy, cz) with size (w, h, d)
   */
  addCenteredBox(cx, cy, cz, w, h, d, hexColor, opts = {}) {
    this.addBox(cx - w * 0.5, cy - h * 0.5, cz - d * 0.5, cx + w * 0.5, cy + h * 0.5, cz + d * 0.5, hexColor, opts);
  }

  /**
   * Convenience: box with bottom resting at yBottom
   */
  addBoxFromBase(cx, yBottom, cz, w, h, d, hexColor, opts = {}) {
    this.addBox(cx - w * 0.5, yBottom, cz - d * 0.5, cx + w * 0.5, yBottom + h, cz + d * 0.5, hexColor, opts);
  }

  /**
   * Stepped voxel cylinder (vertical) approximated cleanly with 0.25m / 0.125m slices along Z
   */
  addSteppedCylinder(cx, y0, y1, cz, radius, hexColor, opts = {}) {
    const s = opts.voxelSize ?? this.defaultVoxelSize;
    const rSteps = Math.max(1, Math.round(radius / s));
    const r = rSteps * s;
    for (let dz = -rSteps; dz < rSteps; dz++) {
      const zCenter = (dz + 0.5) * s;
      const rem = r * r - zCenter * zCenter;
      if (rem <= 0) continue;
      const halfW = Math.max(s, Math.round(Math.sqrt(rem) / s) * s);
      this.addBox(
        cx - halfW, y0, cz + dz * s,
        cx + halfW, y1, cz + (dz + 1) * s,
        hexColor, opts
      );
    }
  }

  /**
   * Stepped voxel hollow ring (scanline-merged for 10x fewer triangles, identical stepped outline!)
   * plane: 'xy' | 'xz' | 'yz'
   */
  addSteppedRing(cx, cy, cz, outerR, innerR, thickness, hexColor, plane = 'xy', opts = {}) {
    const s = opts.voxelSize ?? this.defaultVoxelSize;
    const steps = Math.ceil(outerR / s);
    const out2 = outerR * outerR;
    const in2 = innerR * innerR;
    const emitRun = (aStart, aEnd, b) => {
      if (plane === 'xy') {
        this.addBox(cx + aStart * s, cy + b * s, cz - thickness * 0.5, cx + (aEnd + 1) * s, cy + (b + 1) * s, cz + thickness * 0.5, hexColor, opts);
      } else if (plane === 'xz') {
        this.addBox(cx + aStart * s, cy - thickness * 0.5, cz + b * s, cx + (aEnd + 1) * s, cy + thickness * 0.5, cz + (b + 1) * s, hexColor, opts);
      } else {
        this.addBox(cx - thickness * 0.5, cy + b * s, cz + aStart * s, cx + thickness * 0.5, cy + (b + 1) * s, cz + (aEnd + 1) * s, hexColor, opts);
      }
    };
    for (let b = -steps; b <= steps; b++) {
      const db = (b + 0.5) * s;
      const db2 = db * db;
      let runStart = null;
      for (let a = -steps; a <= steps + 1; a++) {
        const da = (a + 0.5) * s;
        const d2 = da * da + db2;
        const inside = a <= steps && d2 <= out2 && d2 >= in2;
        if (inside && runStart === null) {
          runStart = a;
        } else if (!inside && runStart !== null) {
          emitRun(runStart, a - 1, b);
          runStart = null;
        }
      }
    }
  }

  /**
   * Stepped voxel staircase from (x0, y0, z0) to (x1, y1, z1)
   */
  addStairs(x0, y0, z0, x1, y1, z1, width, hexColor, opts = {}) {
    const s = opts.voxelSize ?? 0.25;
    const dy = y1 - y0;
    const steps = Math.max(2, Math.round(Math.abs(dy) / s));
    const dx = x1 - x0;
    const dz = z1 - z0;
    const horizLen = Math.hypot(dx, dz) || 1;
    const ux = -dz / horizLen;
    const uz = dx / horizLen;
    const stepRun = horizLen / steps;

    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const sx = x0 + dx * t;
      const sy = y0 + (dy >= 0 ? (i + 1) * s : -(i * s));
      const sz = z0 + dz * t;
      const minY = Math.min(y0, sy - s * 2);
      if (Math.abs(dx) > Math.abs(dz)) {
        this.addBox(sx - stepRun * 0.65, minY, sz - width * 0.5, sx + stepRun * 0.65, sy, sz + width * 0.5, hexColor, opts);
      } else {
        this.addBox(sx - width * 0.5, minY, sz - stepRun * 0.65, sx + width * 0.5, sy, sz + stepRun * 0.65, hexColor, opts);
      }
    }
  }

  /**
   * Stepped voxel beam / diagonal strut between two 3D points (strictly grid-aligned staircase!)
   */
  addSteppedBeam(p0, p1, radius, hexColor, opts = {}) {
    const s = opts.voxelSize ?? this.defaultVoxelSize;
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const dz = p1[2] - p0[2];
    const dist = Math.hypot(dx, dy, dz);
    const steps = Math.max(1, Math.ceil(dist / (s * 0.85)));
    const half = Math.max(s * 0.5, snap(radius, s));
    let lastKey = '';
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const gx = snap(p0[0] + dx * t, s);
      const gy = snap(p0[1] + dy * t, s);
      const gz = snap(p0[2] + dz * t, s);
      const key = `${gx},${gy},${gz}`;
      if (key === lastKey) continue;
      lastKey = key;
      this.addBox(gx - half, gy - half, gz - half, gx + half, gy + half, gz + half, hexColor, opts);
    }
  }

  buildGeometry() {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geom.setAttribute('aAO', new THREE.Float32BufferAttribute(this.aos, 1));
    geom.setAttribute('aMatType', new THREE.Float32BufferAttribute(this.matTypes, 1));
    geom.setAttribute('aVoxelSize', new THREE.Float32BufferAttribute(this.voxelSizes, 1));
    geom.setIndex(this.indices);
    geom.computeBoundingSphere();
    return geom;
  }
}

/**
 * Builds genuine 0.25m stepped-voxel water slides (opaque fiberglass + translucent glass sections)
 * AND matching internal flowing water ribbons!
 */
export class VoxelSlideBuilder {
  constructor(voxelSize = 0.25) {
    this.voxelSize = voxelSize;
    this.opaqueGrid = new VoxelGrid(voxelSize);
    this.translucentGrid = new VoxelGrid(voxelSize);
    this.emissiveGrid = new VoxelGrid(voxelSize);
    this.waterPositions = [];
    this.waterNormals = [];
    this.waterUVs = [];
    this.waterIndices = [];
    this.waterVertCount = 0;
  }

  /**
   * Rasterize a curved slide along a 3D curve (array of THREE.Vector3 or CatmullRomCurve3).
   * config:
   *  - curve: THREE.Curve
   *  - radius: inner radius in meters (e.g. 0.95 for tube, 1.45 for wide family raft)
   *  - colorPrimary, colorStripe, stripeFreq
   *  - modeAt(u): 'open' | 'closed' | 'translucent' | 'windowed' | 'blackhole'
   *  - bankAt(u): optional bank angle in radians
   *  - openAngle: half-angle of open flume walls (default 1.95 rad ~ 112 deg)
   *  - sampleStep: distance between longitudinal samples (default 0.20m)
   *  - addWaterRibbon: boolean (default true)
   *  - waterWidth: ribbon half-width
   *  - fixedUp: optional THREE.Vector3 for vertical/loop orientation stability
   */
  addSlide(config) {
    const {
      curve,
      radius = 0.95,
      colorPrimary = 0x26b4ff,
      colorStripe = 0xffffff,
      stripeInterval = 0,
      modeAt = () => 'open',
      bankAt = () => 0,
      openAngle = 1.85,
      sampleStep = 0.19,
      addWaterRibbon = true,
      waterWidth = radius * 0.66,
      verticalLoop = false,
      ringEmissiveColors = null,
    } = config;

    const length = curve.getLength();
    const steps = Math.max(12, Math.ceil(length / sampleStep));
    const s = this.voxelSize;
    const inv = 1 / s;

    // Build smooth transport frames along the curve (prevents twisting on steep drops & loops!)
    const points = [];
    const tangents = [];
    const rights = [];
    const ups = [];

    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      points.push(curve.getPoint(u));
      tangents.push(curve.getTangent(u).normalize());
    }

    const worldUp = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= steps; i++) {
      const T = tangents[i];
      let R, U;
      if (verticalLoop && i > 0) {
        // Parallel transport frame so vertical 360 loop never flips!
        const prevT = tangents[i - 1];
        const prevR = rights[i - 1];
        const q = new THREE.Quaternion().setFromUnitVectors(prevT, T);
        R = prevR.clone().applyQuaternion(q).normalize();
        U = new THREE.Vector3().crossVectors(R, T).normalize();
        // Re-orthogonalize
        R.crossVectors(T, U).normalize();
      } else {
        if (Math.abs(T.y) > 0.95) {
          // Near vertical drop: keep consistent horizontal right vector
          const fallback = i > 0 ? rights[i - 1] : new THREE.Vector3(1, 0, 0);
          R = fallback.clone().addScaledVector(T, -fallback.dot(T)).normalize();
        } else {
          R = new THREE.Vector3().crossVectors(T, worldUp).normalize();
        }
        U = new THREE.Vector3().crossVectors(R, T).normalize();
      }

      // Apply optional banking
      const bank = bankAt(i / steps);
      if (Math.abs(bank) > 0.001) {
        const c = Math.cos(bank);
        const sn = Math.sin(bank);
        const newR = R.clone().multiplyScalar(c).addScaledVector(U, sn);
        const newU = U.clone().multiplyScalar(c).addScaledVector(R, -sn);
        R = newR;
        U = newU;
      }

      rights.push(R);
      ups.push(U);
    }

    const angSteps = Math.max(14, Math.ceil((2 * Math.PI * radius) / (s * 0.72)));
    const pTmp = new THREE.Vector3();

    // Water ribbon storage
    const ribbonLeft = [];
    const ribbonRight = [];
    const ribbonUp = [];
    const ribbonDist = [];
    let accDist = 0;

    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const P = points[i];
      const R = rights[i];
      const U = ups[i];
      if (i > 0) accDist += P.distanceTo(points[i - 1]);

      const mode = modeAt(u);
      const isStripe = stripeInterval > 0 && (Math.floor(accDist / stripeInterval) % 2 === 1);
      const baseColor = isStripe ? colorStripe : colorPrimary;

      // Angle phi = 0 is bottom (-U), phi = +/- PI is top (+U)
      const isClosed = mode === 'closed' || mode === 'translucent' || mode === 'windowed' || mode === 'blackhole';
      const maxPhi = isClosed ? Math.PI : openAngle;

      // For windowed tubes, create crisp translucent skylight bands every ~2.5m
      const isWindowRing = mode === 'windowed' && ((accDist % 2.8) < 0.75);
      // For blackhole tubes, periodic glowing rainbow light rings & star dots inside/outside
      const isNeonRing = mode === 'blackhole' && ringEmissiveColors && ((accDist % 3.6) < 0.35);
      const neonColor = isNeonRing
        ? ringEmissiveColors[Math.floor(accDist / 3.6) % ringEmissiveColors.length]
        : 0xffffff;

      for (let a = 0; a <= angSteps; a++) {
        const phi = -maxPhi + (2 * maxPhi * a) / angSteps;
        if (isClosed && a === angSteps) continue;

        const sinP = Math.sin(phi);
        const cosP = Math.cos(phi);

        // Place voxel shell at radius (single clean voxel thick for crisp stepped silhouette)
        const rShell = radius;
        pTmp.copy(P)
          .addScaledVector(R, sinP * rShell)
          .addScaledVector(U, -cosP * rShell);

        const ix = Math.floor(pTmp.x * inv);
        const iy = Math.floor(pTmp.y * inv);
        const iz = Math.floor(pTmp.z * inv);

        const isTopHalf = Math.abs(phi) > 1.25;

        if (mode === 'translucent' || (isWindowRing && isTopHalf)) {
          // Bottom stays subtly tinted fiberglass so water & structure read strongly,
          // upper 220° arch is crystal clear translucent glass voxels!
          if (mode === 'translucent' && Math.abs(phi) > 0.75) {
            this.translucentGrid.set(ix, iy, iz, 0xa8ecff, MAT.SLIDE, false);
          } else if (isWindowRing && isTopHalf) {
            this.translucentGrid.set(ix, iy, iz, 0xb8f0ff, MAT.SLIDE, false);
          } else {
            this.opaqueGrid.set(ix, iy, iz, baseColor, MAT.SLIDE);
          }
        } else if (isNeonRing && Math.abs(phi) > 0.85) {
          this.emissiveGrid.set(ix, iy, iz, neonColor, MAT.SLIDE);
        } else if (mode === 'blackhole' && Math.abs(phi) > 1.1 && ((ix * 7 + iy * 13 + iz * 19) & 31) === 0) {
          const starCols = [0xffe247, 0x6ce5ff, 0xff82b2, 0xb594ff];
          this.emissiveGrid.set(ix, iy, iz, starCols[Math.abs(ix + iz) % starCols.length], MAT.SLIDE);
        } else {
          // Rim lip highlight on open slides for extra crisp anime readability
          const isRim = !isClosed && (a === 0 || a === angSteps);
          const col = isRim ? colorStripe : baseColor;
          this.opaqueGrid.set(ix, iy, iz, col, MAT.SLIDE);
        }
      }

      if (addWaterRibbon && (i % 2 === 0 || i === steps)) {
        const floorCenter = P.clone().addScaledVector(U, -(radius - 0.30));
        ribbonLeft.push(floorCenter.clone().addScaledVector(R, -waterWidth));
        ribbonRight.push(floorCenter.clone().addScaledVector(R, waterWidth));
        ribbonUp.push(U.clone());
        ribbonDist.push(accDist);
      }
    }

    // Emit internal flowing water ribbon
    if (addWaterRibbon && ribbonLeft.length >= 2) {
      const baseV = this.waterVertCount;
      for (let i = 0; i < ribbonLeft.length; i++) {
        const L = ribbonLeft[i];
        const R = ribbonRight[i];
        const U = ribbonUp[i];
        const vCoord = ribbonDist[i] * 0.25;
        this.waterPositions.push(L.x, L.y, L.z, R.x, R.y, R.z);
        this.waterNormals.push(U.x, U.y, U.z, U.x, U.y, U.z);
        this.waterUVs.push(0, vCoord, 1, vCoord);
      }
      for (let i = 0; i < ribbonLeft.length - 1; i++) {
        const a = baseV + i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        this.waterIndices.push(a, c, b, b, c, d);
      }
      this.waterVertCount += ribbonLeft.length * 2;
    }

    return { points, tangents, rights, ups, length };
  }

  /**
   * Build the Giant Sideways Tornado Funnel (巨型漏斗) as genuine 0.25m stepped voxels!
   */
  addTornadoFunnel(entryPos, axisDir, length, rSmall, rLarge, colorA, colorB) {
    const s = this.voxelSize;
    const inv = 1 / s;
    const axis = axisDir.clone().normalize();
    const worldUp = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(axis, worldUp).normalize();
    const up = new THREE.Vector3().crossVectors(right, axis).normalize();

    const lenSteps = Math.ceil(length / (s * 0.85));
    const tmp = new THREE.Vector3();

    for (let i = 0; i <= lenSteps; i++) {
      const t = i / lenSteps;
      // Trumpet flare profile (slightly concave bell curve)
      const r = rSmall + (rLarge - rSmall) * Math.pow(t, 1.15);
      const center = entryPos.clone().addScaledVector(axis, t * length);
      // Striped bands along the funnel
      const band = Math.floor(t * 10) % 2;
      const col = band === 0 ? colorA : colorB;
      const circSteps = Math.max(20, Math.ceil((2 * Math.PI * r) / (s * 0.78)));

      for (let j = 0; j < circSteps; j++) {
        const ang = (j / circSteps) * Math.PI * 2;
        // Leave bottom-mouth slightly thicker & crisp
        tmp.copy(center)
          .addScaledVector(right, Math.cos(ang) * r)
          .addScaledVector(up, Math.sin(ang) * r);
        this.opaqueGrid.set(Math.floor(tmp.x * inv), Math.floor(tmp.y * inv), Math.floor(tmp.z * inv), col, MAT.SLIDE);
      }
    }
  }

  /**
   * Build the Giant Space Bowl (巨碗) as genuine 0.25m stepped voxels with central drop hole!
   */
  addSpaceBowl(cx, cy, cz, outerR, holeR, height, colorA, colorB) {
    const s = this.voxelSize;
    const inv = 1 / s;
    const stepsR = Math.ceil((outerR - holeR) / (s * 0.72));

    for (let ir = 0; ir <= stepsR; ir++) {
      const t = ir / stepsR; // 0 at center hole, 1 at rim
      const r = holeR + (outerR - holeR) * t;
      // Smooth curved bowl profile rising up to rim
      const y = cy + height * Math.pow(t, 1.65);
      const circ = Math.max(20, Math.ceil((2 * Math.PI * r) / (s * 0.75)));

      for (let j = 0; j < circ; j++) {
        const ang = (j / circ) * Math.PI * 2;
        const stripe = Math.floor((ang / (Math.PI * 2)) * 12) % 2;
        const col = (t > 0.94) ? 0xffffff : (stripe === 0 ? colorA : colorB);
        const wx = cx + Math.cos(ang) * r;
        const wz = cz + Math.sin(ang) * r;
        const ix = Math.floor(wx * inv);
        const iy = Math.floor(y * inv);
        const iz = Math.floor(wz * inv);
        this.opaqueGrid.set(ix, iy, iz, col, MAT.SLIDE);
        // Add vertical outer lip wall at top rim
        if (ir === stepsR) {
          for (let h = 1; h <= 5; h++) {
            this.opaqueGrid.set(ix, iy + h, iz, h === 5 ? 0xffffff : colorA, MAT.SLIDE);
          }
        }
        // Central vertical drop tube going down from the hole
        if (ir === 0) {
          for (let d = 1; d <= 10; d++) {
            this.opaqueGrid.set(ix, iy - d, iz, colorA, MAT.SLIDE);
          }
        }
      }
    }
  }

  /**
   * Build the Boomerango U-Halfpipe Wall (U型滑板) as genuine 0.25m stepped voxels!
   */
  addHalfPipeWall(cx, baseY, cz, width, depth, wallHeight, colorA, colorB) {
    const s = this.voxelSize;
    const inv = 1 / s;
    const wSteps = Math.ceil(width / s);
    const curveSteps = 44;

    for (let i = 0; i <= curveSteps; i++) {
      const t = i / curveSteps; // 0 = entry back (-Z), 1 = tall front crest (+Z)
      const z = cz - depth * 0.5 + t * depth;
      // Sweeping quarter-pipe curve: low valley in middle, soaring up to wallHeight at +Z
      const valley = Math.pow(Math.max(0, (t - 0.35) / 0.65), 2.15) * wallHeight;
      const entryDrop = Math.pow(Math.max(0, (0.35 - t) / 0.35), 1.8) * (wallHeight * 0.42);
      const y = baseY + valley + entryDrop;

      const bandZ = Math.floor(t * 10);
      for (let iw = 0; iw <= wSteps; iw++) {
        const wx = cx - width * 0.5 + iw * s;
        const bandX = Math.floor((iw / wSteps) * 4);
        const isEdge = iw === 0 || iw === wSteps;
        const col = isEdge ? 0xffffff : ((bandX + bandZ) % 2 === 0 ? colorA : colorB);
        const ix = Math.floor(wx * inv);
        const iy = Math.floor(y * inv);
        const iz = Math.floor(z * inv);
        this.opaqueGrid.set(ix, iy, iz, col, MAT.SLIDE);
        this.opaqueGrid.set(ix, iy - 1, iz, col, MAT.SLIDE);
        // Raised safety curbs on both sides of the half-pipe
        if (isEdge) {
          for (let c = 1; c <= 4; c++) {
            this.opaqueGrid.set(ix, iy + c, iz, c === 4 ? 0xffffff : colorB, MAT.SLIDE);
          }
        }
      }
    }
  }

  buildWaterGeometry() {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.waterPositions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(this.waterNormals, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(this.waterUVs, 2));
    geom.setIndex(this.waterIndices);
    geom.computeBoundingSphere();
    return geom;
  }
}
