// Unified 1x1x1 Voxel Medium Geometry Engine:
// 1. VoxelGrid: Dense 3D Uint8Array + 4-corner voxel AO + 2D slice greedy mesher
// 2. SteppedVoxelBuilder: Integer-snapped stepped voxel boxes & 2D raster-extruded 1-voxel stepped profiles

export const MAT = {
  EMPTY: 0,
  HULL_LIGHT: 1,       // Warm Titanium-Ivory Ceramic Primary Armor
  HULL_MID: 2,         // Cool Slate Stepped Secondary Armor
  DARK_STRUCT: 3,      // Deep Obsidian Basalt Trench / Rib / Inner Cavity
  DARK_MECH: 4,        // Heavy Gunmetal Mechanical / Turret Frame
  BRONZE_TRIM: 5,      // Anodized Bronze-Ochre Structural Accent
  EMIT_CYAN: 6,        // Astral Cyan Structural / Cannon / Engine / Core Glow
  EMIT_AMBER: 7,       // Solar Amber Guide / Loader / Missile / Console Glow
  EMIT_WHITE_CYAN: 8,  // Intense White-Cyan Core / Muzzle / Throat Plasma
  ROCK_OUTER: 9,       // Craggy Cosmic Basalt-Silicate Asteroid Surface
  ROCK_DARK: 10,       // Deep Asteroid Fissure & Strata Band
  ROCK_FRACTURE: 11,   // Cleaved Inner Voxel Rock Face (heats dynamically on impact)
  GLASS_CYAN: 12,      // Translucent Crystalline Voxel Glass (separate alpha pass)
};

export function packVoxelTag(matId, emissiveGroup = 0) {
  return (matId & 0x0f) | ((emissiveGroup & 0x0f) << 4);
}

export function unpackMatId(tag) {
  return tag & 0x0f;
}

export function unpackGroup(tag) {
  return (tag >>> 4) & 0x0f;
}

export function encodeAoGroup(ao, group = 0) {
  const clampedAo = ao < 0.05 ? 0.05 : ao > 1.5 ? 1.5 : ao;
  return (group | 0) * 8.0 + clampedAo;
}

// Growable typed-array mesh accumulator (8 floats/vertex: pos3, norm3, mat1, aoGroup1)
export class VoxelMeshBuffer {
  constructor(initialQuads = 2048) {
    this.vCap = initialQuads * 4;
    this.iCap = initialQuads * 6;
    this.verts = new Float32Array(this.vCap * 8);
    this.indices = new Uint32Array(this.iCap);
    this.vCount = 0;
    this.iCount = 0;
  }

  ensure(addVerts, addIndices) {
    if (this.vCount + addVerts > this.vCap) {
      while (this.vCount + addVerts > this.vCap) this.vCap *= 2;
      const next = new Float32Array(this.vCap * 8);
      next.set(this.verts.subarray(0, this.vCount * 8));
      this.verts = next;
    }
    if (this.iCount + addIndices > this.iCap) {
      while (this.iCount + addIndices > this.iCap) this.iCap *= 2;
      const next = new Uint32Array(this.iCap);
      next.set(this.indices.subarray(0, this.iCount));
      this.indices = next;
    }
  }

  pushQuad(
    x0, y0, z0,
    x1, y1, z1,
    x2, y2, z2,
    x3, y3, z3,
    nx, ny, nz,
    matId,
    ao0, ao1, ao2, ao3,
    group = 0
  ) {
    this.ensure(4, 6);
    const baseV = this.vCount;
    let o = baseV * 8;
    const v = this.verts;

    v[o] = x0; v[o + 1] = y0; v[o + 2] = z0;
    v[o + 3] = nx; v[o + 4] = ny; v[o + 5] = nz;
    v[o + 6] = matId; v[o + 7] = encodeAoGroup(ao0, group);
    o += 8;

    v[o] = x1; v[o + 1] = y1; v[o + 2] = z1;
    v[o + 3] = nx; v[o + 4] = ny; v[o + 5] = nz;
    v[o + 6] = matId; v[o + 7] = encodeAoGroup(ao1, group);
    o += 8;

    v[o] = x2; v[o + 1] = y2; v[o + 2] = z2;
    v[o + 3] = nx; v[o + 4] = ny; v[o + 5] = nz;
    v[o + 6] = matId; v[o + 7] = encodeAoGroup(ao2, group);
    o += 8;

    v[o] = x3; v[o + 1] = y3; v[o + 2] = z3;
    v[o + 3] = nx; v[o + 4] = ny; v[o + 5] = nz;
    v[o + 6] = matId; v[o + 7] = encodeAoGroup(ao3, group);

    this.vCount += 4;

    const idx = this.indices;
    let io = this.iCount;
    if (ao0 + ao2 < ao1 + ao3) {
      idx[io] = baseV + 1;
      idx[io + 1] = baseV + 2;
      idx[io + 2] = baseV + 3;
      idx[io + 3] = baseV + 1;
      idx[io + 4] = baseV + 3;
      idx[io + 5] = baseV + 0;
    } else {
      idx[io] = baseV + 0;
      idx[io + 1] = baseV + 1;
      idx[io + 2] = baseV + 2;
      idx[io + 3] = baseV + 0;
      idx[io + 4] = baseV + 2;
      idx[io + 5] = baseV + 3;
    }
    this.iCount += 6;
  }

  pushBoxFaces(x0, y0, z0, x1, y1, z1, matId, aoTop = 1.0, aoSide = 0.88, aoBot = 0.72, group = 0, mask = 63) {
    if (x1 <= x0 || y1 <= y0 || z1 <= z0) return;
    // +X (mask 1)
    if (mask & 1) {
      this.pushQuad(
        x1, y0, z1,  x1, y0, z0,  x1, y1, z0,  x1, y1, z1,
        1, 0, 0, matId, aoSide * 0.92, aoSide * 0.92, aoTop, aoTop, group
      );
    }
    // -X (mask 2)
    if (mask & 2) {
      this.pushQuad(
        x0, y0, z0,  x0, y0, z1,  x0, y1, z1,  x0, y1, z0,
        -1, 0, 0, matId, aoSide * 0.92, aoSide * 0.92, aoTop, aoTop, group
      );
    }
    // +Y (mask 4)
    if (mask & 4) {
      this.pushQuad(
        x0, y1, z1,  x1, y1, z1,  x1, y1, z0,  x0, y1, z0,
        0, 1, 0, matId, aoTop, aoTop, aoTop, aoTop, group
      );
    }
    // -Y (mask 8)
    if (mask & 8) {
      this.pushQuad(
        x0, y0, z0,  x1, y0, z0,  x1, y0, z1,  x0, y0, z1,
        0, -1, 0, matId, aoBot, aoBot, aoBot, aoBot, group
      );
    }
    // +Z (mask 16)
    if (mask & 16) {
      this.pushQuad(
        x0, y0, z1,  x1, y0, z1,  x1, y1, z1,  x0, y1, z1,
        0, 0, 1, matId, aoSide * 0.94, aoSide * 0.94, aoTop, aoTop, group
      );
    }
    // -Z (mask 32)
    if (mask & 32) {
      this.pushQuad(
        x1, y0, z0,  x0, y0, z0,  x0, y1, z0,  x1, y1, z0,
        0, 0, -1, matId, aoSide * 0.94, aoSide * 0.94, aoTop, aoTop, group
      );
    }
  }

  appendTransformed(other, ox = 0, oy = 0, oz = 0, mirrorX = false) {
    if (!other || other.vCount === 0) return;
    const oxI = Math.round(ox);
    const oyI = Math.round(oy);
    const ozI = Math.round(oz);
    this.ensure(other.vCount, other.iCount);
    const baseV = this.vCount;
    const srcV = other.verts;
    const dstV = this.verts;
    const sx = mirrorX ? -1 : 1;

    for (let i = 0; i < other.vCount; i++) {
      const so = i * 8;
      const doff = (baseV + i) * 8;
      dstV[doff] = srcV[so] * sx + oxI;
      dstV[doff + 1] = srcV[so + 1] + oyI;
      dstV[doff + 2] = srcV[so + 2] + ozI;
      dstV[doff + 3] = srcV[so + 3] * sx;
      dstV[doff + 4] = srcV[so + 4];
      dstV[doff + 5] = srcV[so + 5];
      dstV[doff + 6] = srcV[so + 6];
      dstV[doff + 7] = srcV[so + 7];
    }
    this.vCount += other.vCount;

    const srcI = other.indices;
    const dstI = this.indices;
    const baseI = this.iCount;
    if (mirrorX) {
      for (let i = 0; i < other.iCount; i += 3) {
        dstI[baseI + i] = baseV + srcI[i];
        dstI[baseI + i + 1] = baseV + srcI[i + 2];
        dstI[baseI + i + 2] = baseV + srcI[i + 1];
      }
    } else {
      for (let i = 0; i < other.iCount; i++) {
        dstI[baseI + i] = baseV + srcI[i];
      }
    }
    this.iCount += other.iCount;
  }

  finalize() {
    return {
      vertices: this.verts.slice(0, this.vCount * 8),
      indices: this.indices.slice(0, this.iCount),
      vertexCount: this.vCount,
      indexCount: this.iCount,
    };
  }
}

const AO_LUT = [0.42, 0.62, 0.82, 1.0];

function vertexAO(s1, s2, corner) {
  if (s1 && s2) return 0;
  return 3 - (s1 + s2 + corner);
}

// Dense 3D Voxel Grid with 4-corner AO & 2D Slice Greedy Meshing
export class VoxelGrid {
  constructor(nx, ny, nz, ox = -Math.floor(nx / 2), oy = -Math.floor(ny / 2), oz = -Math.floor(nz / 2)) {
    this.nx = nx | 0;
    this.ny = ny | 0;
    this.nz = nz | 0;
    this.ox = Math.round(ox);
    this.oy = Math.round(oy);
    this.oz = Math.round(oz);
    this.strideY = this.nx;
    this.strideZ = this.nx * this.ny;
    this.data = new Uint8Array(this.nx * this.ny * this.nz);
  }

  inBoundsLocal(ix, iy, iz) {
    return ix >= 0 && ix < this.nx && iy >= 0 && iy < this.ny && iz >= 0 && iz < this.nz;
  }

  getLocal(ix, iy, iz) {
    if (ix < 0 || ix >= this.nx || iy < 0 || iy >= this.ny || iz < 0 || iz >= this.nz) return 0;
    return this.data[ix + iy * this.strideY + iz * this.strideZ];
  }

  setLocal(ix, iy, iz, tag) {
    if (ix < 0 || ix >= this.nx || iy < 0 || iy >= this.ny || iz < 0 || iz >= this.nz) return;
    this.data[ix + iy * this.strideY + iz * this.strideZ] = tag;
  }

  get(x, y, z) {
    return this.getLocal(Math.round(x) - this.ox, Math.round(y) - this.oy, Math.round(z) - this.oz);
  }

  set(x, y, z, matId, group = 0) {
    const tag = matId === 0 ? 0 : packVoxelTag(matId, group);
    this.setLocal(Math.round(x) - this.ox, Math.round(y) - this.oy, Math.round(z) - this.oz, tag);
  }

  fillBox(x0, y0, z0, x1, y1, z1, matId, group = 0) {
    const tag = matId === 0 ? 0 : packVoxelTag(matId, group);
    const ix0 = Math.max(0, Math.round(Math.min(x0, x1)) - this.ox);
    const ix1 = Math.min(this.nx, Math.round(Math.max(x0, x1)) - this.ox);
    const iy0 = Math.max(0, Math.round(Math.min(y0, y1)) - this.oy);
    const iy1 = Math.min(this.ny, Math.round(Math.max(y0, y1)) - this.oy);
    const iz0 = Math.max(0, Math.round(Math.min(z0, z1)) - this.oz);
    const iz1 = Math.min(this.nz, Math.round(Math.max(z0, z1)) - this.oz);
    if (ix0 >= ix1 || iy0 >= iy1 || iz0 >= iz1) return;

    const d = this.data;
    const sy = this.strideY;
    const sz = this.strideZ;
    for (let iz = iz0; iz < iz1; iz++) {
      const bz = iz * sz;
      for (let iy = iy0; iy < iy1; iy++) {
        d.fill(tag, bz + iy * sy + ix0, bz + iy * sy + ix1);
      }
    }
  }

  clearBox(x0, y0, z0, x1, y1, z1) {
    this.fillBox(x0, y0, z0, x1, y1, z1, 0, 0);
  }

  symFillBoxX(x0, y0, z0, x1, y1, z1, matId, group = 0) {
    this.fillBox(x0, y0, z0, x1, y1, z1, matId, group);
    this.fillBox(-x1, y0, z0, -x0, y1, z1, matId, group);
  }

  symClearBoxX(x0, y0, z0, x1, y1, z1) {
    this.clearBox(x0, y0, z0, x1, y1, z1);
    this.clearBox(-x1, y0, z0, -x0, y1, z1);
  }

  mirrorPosToNegX() {
    const midX = -this.ox;
    const d = this.data;
    const sy = this.strideY;
    const sz = this.strideZ;
    for (let iz = 0; iz < this.nz; iz++) {
      const bz = iz * sz;
      for (let iy = 0; iy < this.ny; iy++) {
        const by = bz + iy * sy;
        for (let ix = midX; ix < this.nx; ix++) {
          const wx = ix + this.ox;
          const mirrorIx = -wx - 1 - this.ox;
          if (mirrorIx >= 0 && mirrorIx < this.nx) {
            d[by + mirrorIx] = d[by + ix];
          }
        }
      }
    }
  }

  buildBuffers(opaqueOut = new VoxelMeshBuffer(), glassOut = new VoxelMeshBuffer()) {
    const nx = this.nx, ny = this.ny, nz = this.nz;
    const ox = this.ox, oy = this.oy, oz = this.oz;
    const d = this.data;
    const sy = this.strideY;
    const sz = this.strideZ;

    const isOpaqueAt = (ix, iy, iz) => {
      if (ix < 0 || ix >= nx || iy < 0 || iy >= ny || iz < 0 || iz >= nz) return 0;
      const t = d[ix + iy * sy + iz * sz];
      return t !== 0 && (t & 0x0f) !== MAT.GLASS_CYAN ? 1 : 0;
    };

    const getTagAt = (ix, iy, iz) => {
      if (ix < 0 || ix >= nx || iy < 0 || iy >= ny || iz < 0 || iz >= nz) return 0;
      return d[ix + iy * sy + iz * sz];
    };

    // 6 directions: [axis, dirSign, uAxis, vAxis]
    // Face key packs: tag (8 bits) | ao0 (2b) | ao1 (2b) | ao2 (2b) | ao3 (2b) = 16 bits + 1 non-zero bit
    const dirs = [
      { axis: 0, sign: 1, u: 2, v: 1 },   // +X: u=Z, v=Y
      { axis: 0, sign: -1, u: 2, v: 1 },  // -X: u=Z, v=Y
      { axis: 1, sign: 1, u: 0, v: 2 },   // +Y: u=X, v=Z
      { axis: 1, sign: -1, u: 0, v: 2 },  // -Y: u=X, v=Z
      { axis: 2, sign: 1, u: 0, v: 1 },   // +Z: u=X, v=Y
      { axis: 2, sign: -1, u: 0, v: 1 },  // -Z: u=X, v=Y
    ];

    const dims = [nx, ny, nz];
    const maxSlice = Math.max(nx * ny, ny * nz, nx * nz);
    const mask = new Int32Array(maxSlice);
    const pos = [0, 0, 0];
    const npos = [0, 0, 0];

    for (let dirIdx = 0; dirIdx < 6; dirIdx++) {
      const { axis, sign, u, v } = dirs[dirIdx];
      const dimW = dims[axis];
      const dimU = dims[u];
      const dimV = dims[v];

      for (let w = 0; w < dimW; w++) {
        let hasFace = false;
        let mIdx = 0;
        for (let iv = 0; iv < dimV; iv++) {
          for (let iu = 0; iu < dimU; iu++) {
            pos[axis] = w;
            pos[u] = iu;
            pos[v] = iv;
            const tag = getTagAt(pos[0], pos[1], pos[2]);
            if (tag === 0) {
              mask[mIdx++] = 0;
              continue;
            }
            npos[0] = pos[0]; npos[1] = pos[1]; npos[2] = pos[2];
            npos[axis] += sign;
            const nTag = getTagAt(npos[0], npos[1], npos[2]);
            const matId = tag & 0x0f;
            const nMatId = nTag & 0x0f;

            // Face visible if neighbor is empty, OR opaque next to glass
            const visible =
              nTag === 0 ||
              (matId !== MAT.GLASS_CYAN && nMatId === MAT.GLASS_CYAN);

            if (!visible) {
              mask[mIdx++] = 0;
              continue;
            }

            // Compute 4 corner AOs in (u, v) tangent plane at npos[axis]
            const c = [0, 0, 0];
            c[axis] = npos[axis];

            const sampleOcc = (du, dv) => {
              c[u] = iu + du;
              c[v] = iv + dv;
              return isOpaqueAt(c[0], c[1], c[2]);
            };

            const xm = sampleOcc(-1, 0);
            const xp = sampleOcc(1, 0);
            const ym = sampleOcc(0, -1);
            const yp = sampleOcc(0, 1);
            const xmym = sampleOcc(-1, -1);
            const xpym = sampleOcc(1, -1);
            const xpyp = sampleOcc(1, 1);
            const xmyp = sampleOcc(-1, 1);

            // Corners in (u, v): (0,0), (1,0), (1,1), (0,1)
            const c00 = vertexAO(xm, ym, xmym);
            const c10 = vertexAO(xp, ym, xpym);
            const c11 = vertexAO(xp, yp, xpyp);
            const c01 = vertexAO(xm, yp, xmyp);

            const key =
              (1 << 16) |
              (tag << 8) |
              (c00 & 3) |
              ((c10 & 3) << 2) |
              ((c11 & 3) << 4) |
              ((c01 & 3) << 6);

            mask[mIdx++] = key;
            hasFace = true;
          }
        }

        if (!hasFace) continue;

        // 2D greedy merge across (iu, iv)
        for (let iv = 0; iv < dimV; iv++) {
          for (let iu = 0; iu < dimU; ) {
            const key = mask[iv * dimU + iu];
            if (key === 0) {
              iu++;
              continue;
            }
            let width = 1;
            while (iu + width < dimU && mask[iv * dimU + iu + width] === key) {
              width++;
            }
            let height = 1;
            outer: while (iv + height < dimV) {
              const rowOff = (iv + height) * dimU + iu;
              for (let k = 0; k < width; k++) {
                if (mask[rowOff + k] !== key) break outer;
              }
              height++;
            }

            // Clear merged block
            for (let dv = 0; dv < height; dv++) {
              const rowOff = (iv + dv) * dimU + iu;
              for (let du = 0; du < width; du++) {
                mask[rowOff + du] = 0;
              }
            }

            const tag = (key >>> 8) & 0xff;
            const matId = tag & 0x0f;
            const group = (tag >>> 4) & 0x0f;
            const ao00 = AO_LUT[key & 3];
            const ao10 = AO_LUT[(key >>> 2) & 3];
            const ao11 = AO_LUT[(key >>> 4) & 3];
            const ao01 = AO_LUT[(key >>> 6) & 3];

            const target = matId === MAT.GLASS_CYAN ? glassOut : opaqueOut;
            const wCoord = w + (sign > 0 ? 1 : 0);

            if (dirIdx === 0) {
              // +X: u=Z [iu..iu+w], v=Y [iv..iv+h]
              const x = ox + wCoord;
              const z0 = oz + iu, z1 = oz + iu + width;
              const y0 = oy + iv, y1 = oy + iv + height;
              target.pushQuad(
                x, y0, z1,  x, y0, z0,  x, y1, z0,  x, y1, z1,
                1, 0, 0, matId, ao10, ao00, ao01, ao11, group
              );
            } else if (dirIdx === 1) {
              // -X: u=Z, v=Y
              const x = ox + wCoord;
              const z0 = oz + iu, z1 = oz + iu + width;
              const y0 = oy + iv, y1 = oy + iv + height;
              target.pushQuad(
                x, y0, z0,  x, y0, z1,  x, y1, z1,  x, y1, z0,
                -1, 0, 0, matId, ao00, ao10, ao11, ao01, group
              );
            } else if (dirIdx === 2) {
              // +Y: u=X, v=Z
              const y = oy + wCoord;
              const x0 = ox + iu, x1 = ox + iu + width;
              const z0 = oz + iv, z1 = oz + iv + height;
              target.pushQuad(
                x0, y, z1,  x1, y, z1,  x1, y, z0,  x0, y, z0,
                0, 1, 0, matId, ao01, ao11, ao10, ao00, group
              );
            } else if (dirIdx === 3) {
              // -Y: u=X, v=Z
              const y = oy + wCoord;
              const x0 = ox + iu, x1 = ox + iu + width;
              const z0 = oz + iv, z1 = oz + iv + height;
              target.pushQuad(
                x0, y, z0,  x1, y, z0,  x1, y, z1,  x0, y, z1,
                0, -1, 0, matId, ao00, ao10, ao11, ao01, group
              );
            } else if (dirIdx === 4) {
              // +Z: u=X, v=Y
              const z = oz + wCoord;
              const x0 = ox + iu, x1 = ox + iu + width;
              const y0 = oy + iv, y1 = oy + iv + height;
              target.pushQuad(
                x0, y0, z,  x1, y0, z,  x1, y1, z,  x0, y1, z,
                0, 0, 1, matId, ao00, ao10, ao11, ao01, group
              );
            } else {
              // -Z: u=X, v=Y
              const z = oz + wCoord;
              const x0 = ox + iu, x1 = ox + iu + width;
              const y0 = oy + iv, y1 = oy + iv + height;
              target.pushQuad(
                x1, y0, z,  x0, y0, z,  x0, y1, z,  x1, y1, z,
                0, 0, -1, matId, ao10, ao00, ao01, ao11, group
              );
            }

            iu += width;
          }
        }
      }
    }

    return { opaque: opaqueOut, glass: glassOut };
  }
}

// High-scale Stepped Voxel Architect (strictly 1.0 integer voxel grid)
export class SteppedVoxelBuilder {
  constructor(initialQuads = 16384) {
    this.opaque = new VoxelMeshBuffer(initialQuads);
    this.glass = new VoxelMeshBuffer(1024);
  }

  targetFor(matId) {
    return matId === MAT.GLASS_CYAN ? this.glass : this.opaque;
  }

  box(x0, y0, z0, x1, y1, z1, matId, aoScale = 1.0, group = 0, faceMask = 63) {
    const ix0 = Math.round(Math.min(x0, x1));
    const ix1 = Math.round(Math.max(x0, x1));
    const iy0 = Math.round(Math.min(y0, y1));
    const iy1 = Math.round(Math.max(y0, y1));
    const iz0 = Math.round(Math.min(z0, z1));
    const iz1 = Math.round(Math.max(z0, z1));
    if (ix1 <= ix0 || iy1 <= iy0 || iz1 <= iz0) return;
    this.targetFor(matId).pushBoxFaces(
      ix0, iy0, iz0, ix1, iy1, iz1,
      matId,
      1.0 * aoScale,
      0.88 * aoScale,
      0.72 * aoScale,
      group,
      faceMask
    );
  }

  symBoxX(x0, y0, z0, x1, y1, z1, matId, aoScale = 1.0, group = 0, faceMask = 63) {
    const ax0 = Math.min(x0, x1);
    const ax1 = Math.max(x0, x1);
    if (ax0 <= 0 && ax1 >= 0 && Math.abs(ax0 + ax1) < 1e-4) {
      this.box(ax0, y0, z0, ax1, y1, z1, matId, aoScale, group, faceMask);
      return;
    }
    this.box(ax0, y0, z0, ax1, y1, z1, matId, aoScale, group, faceMask);
    // Flip +X/-X bits in faceMask if customized
    let mirroredMask = faceMask;
    if ((faceMask & 3) !== 3) {
      mirroredMask = (faceMask & ~3) | ((faceMask & 1) ? 2 : 0) | ((faceMask & 2) ? 1 : 0);
    }
    this.box(-ax1, y0, z0, -ax0, y1, z1, matId, aoScale, group, mirroredMask);
  }

  // Stepped hull slope / tapered block along Z with genuine 1..stepZ integer voxel steps
  steppedSpanZ(zStart, zEnd, stepZ, fn) {
    const iz0 = Math.round(Math.min(zStart, zEnd));
    const iz1 = Math.round(Math.max(zStart, zEnd));
    const step = Math.max(1, Math.round(stepZ));
    const span = Math.max(1, iz1 - iz0);
    for (let z = iz0; z < iz1; z += step) {
      const zn = Math.min(iz1, z + step);
      const t = (z + (zn - z) * 0.5 - iz0) / span;
      fn(t, z, zn);
    }
  }

  // Rasterize a 1-voxel-thick 2D profile in XY and extrude along Z [z0, z1] with exact 1x1 voxel stair-steps!
  extrudeRasterXY(xMin, yMin, width, height, z0, z1, pixelFn) {
    const w = Math.round(width);
    const h = Math.round(height);
    const ox = Math.round(xMin);
    const oy = Math.round(yMin);
    const iz0 = Math.round(Math.min(z0, z1));
    const iz1 = Math.round(Math.max(z0, z1));
    if (w <= 0 || h <= 0 || iz1 <= iz0) return;

    const grid = new VoxelGrid(w, h, 1, ox, oy, 0);
    for (let iy = 0; iy < h; iy++) {
      const wy = oy + iy;
      for (let ix = 0; ix < w; ix++) {
        const wx = ox + ix;
        const res = pixelFn(wx, wy);
        if (res) {
          const mat = typeof res === 'number' ? res : res.mat;
          const grp = typeof res === 'number' ? 0 : (res.group || 0);
          grid.setLocal(ix, iy, 0, packVoxelTag(mat, grp));
        }
      }
    }
    const tmpOp = new VoxelMeshBuffer(256);
    const tmpGl = new VoxelMeshBuffer(64);
    grid.buildBuffers(tmpOp, tmpGl);

    const scaleZAndAppend = (src, dst) => {
      for (let i = 0; i < src.vCount; i++) {
        const vz = src.verts[i * 8 + 2];
        src.verts[i * 8 + 2] = vz === 0 ? iz0 : iz1;
      }
      dst.appendTransformed(src, 0, 0, 0, false);
    };
    scaleZAndAppend(tmpOp, this.opaque);
    scaleZAndAppend(tmpGl, this.glass);
  }

  // Rasterize a 1-voxel-thick 2D profile in XZ and extrude vertically along Y [y0, y1] (great for ring platforms!)
  extrudeRasterXZ(xMin, zMin, width, depth, y0, y1, pixelFn) {
    const w = Math.round(width);
    const d = Math.round(depth);
    const ox = Math.round(xMin);
    const oz = Math.round(zMin);
    const iy0 = Math.round(Math.min(y0, y1));
    const iy1 = Math.round(Math.max(y0, y1));
    if (w <= 0 || d <= 0 || iy1 <= iy0) return;

    const grid = new VoxelGrid(w, 1, d, ox, 0, oz);
    for (let iz = 0; iz < d; iz++) {
      const wz = oz + iz;
      for (let ix = 0; ix < w; ix++) {
        const wx = ox + ix;
        const res = pixelFn(wx, wz);
        if (res) {
          const mat = typeof res === 'number' ? res : res.mat;
          const grp = typeof res === 'number' ? 0 : (res.group || 0);
          grid.setLocal(ix, 0, iz, packVoxelTag(mat, grp));
        }
      }
    }
    const tmpOp = new VoxelMeshBuffer(256);
    const tmpGl = new VoxelMeshBuffer(64);
    grid.buildBuffers(tmpOp, tmpGl);

    const scaleYAndAppend = (src, dst) => {
      for (let i = 0; i < src.vCount; i++) {
        const vy = src.verts[i * 8 + 1];
        src.verts[i * 8 + 1] = vy === 0 ? iy0 : iy1;
      }
      dst.appendTransformed(src, 0, 0, 0, false);
    };
    scaleYAndAppend(tmpOp, this.opaque);
    scaleYAndAppend(tmpGl, this.glass);
  }

  stampBuffers(buffers, ox = 0, oy = 0, oz = 0, mirrorX = false) {
    if (buffers.opaque) this.opaque.appendTransformed(buffers.opaque, ox, oy, oz, mirrorX);
    if (buffers.glass) this.glass.appendTransformed(buffers.glass, ox, oy, oz, mirrorX);
  }

  finalize() {
    return {
      opaque: this.opaque.finalize(),
      glass: this.glass.finalize(),
    };
  }
}
