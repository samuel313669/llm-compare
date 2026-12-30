/**
 * Procedural 3D Architectural Geometry & Luminous Ribbon Builders for WebGL2.
 * Produces crisp beveled silicon/metal primitives and multi-segment 3D flow ribbons.
 */

export class MeshBuilder {
  constructor() {
    this.verts = []; // 12 floats/vert: px,py,pz, nx,ny,nz, r,g,b,matTag, u,v
    this.indices = [];
    this.vertCount = 0;
  }

  pushVertex(px, py, pz, nx, ny, nz, r, g, b, matTag, u = 0, v = 0) {
    this.verts.push(px, py, pz, nx, ny, nz, r, g, b, matTag, u, v);
    return this.vertCount++;
  }

  pushQuad(p0, p1, p2, p3, n, col, matTag) {
    const [r, g, b] = col;
    const i0 = this.pushVertex(p0[0], p0[1], p0[2], n[0], n[1], n[2], r, g, b, matTag, 0, 0);
    const i1 = this.pushVertex(p1[0], p1[1], p1[2], n[0], n[1], n[2], r, g, b, matTag, 1, 0);
    const i2 = this.pushVertex(p2[0], p2[1], p2[2], n[0], n[1], n[2], r, g, b, matTag, 1, 1);
    const i3 = this.pushVertex(p3[0], p3[1], p3[2], n[0], n[1], n[2], r, g, b, matTag, 0, 1);
    this.indices.push(i0, i1, i2, i0, i2, i3);
  }

  addBox(cx, cy, cz, sx, sy, sz, col, matTag) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const x0 = cx - hx, x1 = cx + hx;
    const y0 = cy - hy, y1 = cy + hy;
    const z0 = cz - hz, z1 = cz + hz;

    // +Y top
    this.pushQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], col, matTag);
    // -Y bottom
    this.pushQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col, matTag);
    // +Z front
    this.pushQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, matTag);
    // -Z back
    this.pushQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col, matTag);
    // +X right
    this.pushQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col, matTag);
    // -X left
    this.pushQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col, matTag);
  }

  /**
   * Beveled top-edge prism that catches realistic grazing specular highlights
   * on silicon dies, HBM stacks, cold plates, and server blades.
   */
  addChamferBox(cx, cy, cz, sx, sy, sz, bevel, col, matTag) {
    const b = Math.min(bevel, sx * 0.25, sy * 0.45, sz * 0.25);
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const x0 = cx - hx, x1 = cx + hx;
    const ix0 = x0 + b, ix1 = x1 - b;
    const y0 = cy - hy, y1 = cy + hy, iy1 = y1 - b;
    const z0 = cz - hz, z1 = cz + hz;
    const iz0 = z0 + b, iz1 = z1 - b;

    const invS2 = 0.70710678;

    // Top inner face
    this.pushQuad([ix0, y1, iz1], [ix1, y1, iz1], [ix1, y1, iz0], [ix0, y1, iz0], [0, 1, 0], col, matTag);
    // Bottom face
    this.pushQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col, matTag);

    // 4 Top bevel slopes
    this.pushQuad([x0, iy1, z1], [x1, iy1, z1], [ix1, y1, iz1], [ix0, y1, iz1], [0, invS2, invS2], col, matTag);
    this.pushQuad([x1, iy1, z0], [x0, iy1, z0], [ix0, y1, iz0], [ix1, y1, iz0], [0, invS2, -invS2], col, matTag);
    this.pushQuad([x1, iy1, z1], [x1, iy1, z0], [ix1, y1, iz0], [ix1, y1, iz1], [invS2, invS2, 0], col, matTag);
    this.pushQuad([x0, iy1, z0], [x0, iy1, z1], [ix0, y1, iz1], [ix0, y1, iz0], [-invS2, invS2, 0], col, matTag);

    // 4 Vertical walls
    this.pushQuad([x0, y0, z1], [x1, y0, z1], [x1, iy1, z1], [x0, iy1, z1], [0, 0, 1], col, matTag);
    this.pushQuad([x1, y0, z0], [x0, y0, z0], [x0, iy1, z0], [x1, iy1, z0], [0, 0, -1], col, matTag);
    this.pushQuad([x1, y0, z1], [x1, y0, z0], [x1, iy1, z0], [x1, iy1, z1], [1, 0, 0], col, matTag);
    this.pushQuad([x0, y0, z0], [x0, y0, z1], [x0, iy1, z1], [x0, iy1, z0], [-1, 0, 0], col, matTag);
  }

  /**
   * Rectangular stiffener / chassis ring built from 4 mitered bars.
   */
  addHollowFrame(cx, cy, cz, outerW, outerD, wallX, wallZ, height, col, matTag) {
    const innerW = Math.max(0.05, outerW - wallX * 2);
    // Left & Right bars
    this.addChamferBox(cx - (outerW - wallX) * 0.5, cy, cz, wallX, height, outerD, Math.min(0.02, wallX * 0.2), col, matTag);
    this.addChamferBox(cx + (outerW - wallX) * 0.5, cy, cz, wallX, height, outerD, Math.min(0.02, wallX * 0.2), col, matTag);
    // Front & Back bars
    this.addChamferBox(cx, cy, cz + (outerD - wallZ) * 0.5, innerW, height, wallZ, Math.min(0.02, wallZ * 0.2), col, matTag);
    this.addChamferBox(cx, cy, cz - (outerD - wallZ) * 0.5, innerW, height, wallZ, Math.min(0.02, wallZ * 0.2), col, matTag);
  }

  /**
   * Arbitrary 3D tube / cylinder between p0 and p1.
   */
  addTube(p0, p1, radius, segments, col, matTag) {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return;
    const ax = dx / len, ay = dy / len, az = dz / len;

    // Orthonormal basis perpendicular to axis
    let ux = 0, uy = 1, uz = 0;
    if (Math.abs(ay) > 0.9) {
      ux = 1; uy = 0; uz = 0;
    }
    let bx = uy * az - uz * ay;
    let by = uz * ax - ux * az;
    let bz = ux * ay - uy * ax;
    const bLen = Math.hypot(bx, by, bz) || 1;
    bx /= bLen; by /= bLen; bz /= bLen;

    const tx = ay * bz - az * by;
    const ty = az * bx - ax * bz;
    const tz = ax * by - ay * bx;

    const [r, g, b] = col;
    const baseIdx = this.vertCount;
    for (let i = 0; i <= segments; i++) {
      const ang = (i / segments) * Math.PI * 2;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const nx = bx * ca + tx * sa;
      const ny = by * ca + ty * sa;
      const nz = bz * ca + tz * sa;
      const u = i / segments;

      this.pushVertex(
        p0[0] + nx * radius, p0[1] + ny * radius, p0[2] + nz * radius,
        nx, ny, nz, r, g, b, matTag, u, 0
      );
      this.pushVertex(
        p1[0] + nx * radius, p1[1] + ny * radius, p1[2] + nz * radius,
        nx, ny, nz, r, g, b, matTag, u, 1
      );
    }

    for (let i = 0; i < segments; i++) {
      const i0 = baseIdx + i * 2;
      const i1 = i0 + 1;
      const i2 = i0 + 2;
      const i3 = i0 + 3;
      this.indices.push(i0, i2, i3, i0, i3, i1);
    }
  }

  /**
   * Compact hemisphere/sphere for BGA solder ball arrays underneath package substrate.
   */
  addSolderSphere(cx, cy, cz, radius, col, matTag) {
    const latSegs = 4;
    const lonSegs = 8;
    const [r, g, b] = col;
    const baseIdx = this.vertCount;

    for (let lat = 0; lat <= latSegs; lat++) {
      const theta = (lat / latSegs) * Math.PI;
      const sinT = Math.sin(theta), cosT = Math.cos(theta);
      for (let lon = 0; lon <= lonSegs; lon++) {
        const phi = (lon / lonSegs) * Math.PI * 2;
        const nx = sinT * Math.cos(phi);
        const ny = cosT;
        const nz = sinT * Math.sin(phi);
        this.pushVertex(
          cx + nx * radius, cy + ny * radius, cz + nz * radius,
          nx, ny, nz, r, g, b, matTag, lon / lonSegs, lat / latSegs
        );
      }
    }

    const stride = lonSegs + 1;
    for (let lat = 0; lat < latSegs; lat++) {
      for (let lon = 0; lon < lonSegs; lon++) {
        const a = baseIdx + lat * stride + lon;
        const bIdx = a + stride;
        this.indices.push(a, bIdx, a + 1, a + 1, bIdx, bIdx + 1);
      }
    }
  }

  upload(gl) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.verts), gl.STATIC_DRAW);

    const stride = 12 * 4;
    // loc 0: a_position
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    // loc 1: a_normal
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * 4);
    // loc 2: a_color (rgb + matTag)
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 6 * 4);
    // loc 3: a_uv
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, stride, 10 * 4);

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(this.indices), gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    return {
      vao,
      vbo,
      ibo,
      indexCount: this.indices.length
    };
  }
}

export class FilamentBuilder {
  constructor() {
    this.verts = []; // 7 floats/vert: px,py,pz, u,seed,cat,lateral
    this.indices = [];
    this.vertCount = 0;
  }

  /**
   * Adds a smooth 3D glowing ribbon strip through an array of [x,y,z] waypoints.
   */
  addRibbon(points, halfWidth, upVec, seed, category) {
    if (points.length < 2) return;

    // Compute cumulative arc length for uniform wave speed
    const dists = [0];
    let totalLen = 0;
    for (let i = 1; i < points.length; i++) {
      const d = Math.hypot(
        points[i][0] - points[i - 1][0],
        points[i][1] - points[i - 1][1],
        points[i][2] - points[i - 1][2]
      );
      totalLen += d;
      dists.push(totalLen);
    }
    const invTotal = totalLen > 1e-6 ? 1 / totalLen : 1;

    const baseIdx = this.vertCount;
    for (let i = 0; i < points.length; i++) {
      const pPrev = points[Math.max(0, i - 1)];
      const pNext = points[Math.min(points.length - 1, i + 1)];
      let tx = pNext[0] - pPrev[0];
      let ty = pNext[1] - pPrev[1];
      let tz = pNext[2] - pPrev[2];
      const tLen = Math.hypot(tx, ty, tz) || 1;
      tx /= tLen; ty /= tLen; tz /= tLen;

      // Side vector = tangent x upVec
      let sx = ty * upVec[2] - tz * upVec[1];
      let sy = tz * upVec[0] - tx * upVec[2];
      let sz = tx * upVec[1] - ty * upVec[0];
      let sLen = Math.hypot(sx, sy, sz);
      if (sLen < 1e-4) {
        sx = 1; sy = 0; sz = 0; sLen = 1;
      }
      sx = (sx / sLen) * halfWidth;
      sy = (sy / sLen) * halfWidth;
      sz = (sz / sLen) * halfWidth;

      const u = dists[i] * invTotal;
      const p = points[i];
      this.verts.push(p[0] - sx, p[1] - sy, p[2] - sz, u, seed, category, -1.0);
      this.verts.push(p[0] + sx, p[1] + sy, p[2] + sz, u, seed, category, 1.0);
      this.vertCount += 2;
    }

    for (let i = 0; i < points.length - 1; i++) {
      const i0 = baseIdx + i * 2;
      this.indices.push(i0, i0 + 1, i0 + 3, i0, i0 + 3, i0 + 2);
    }
  }

  /**
   * Samples a quadratic Bezier curve into N points and adds a ribbon.
   */
  addQuadraticRibbon(p0, pCtrl, p1, subdivisions, halfWidth, upVec, seed, category) {
    const pts = [];
    for (let i = 0; i <= subdivisions; i++) {
      const t = i / subdivisions;
      const mt = 1 - t;
      pts.push([
        mt * mt * p0[0] + 2 * mt * t * pCtrl[0] + t * t * p1[0],
        mt * mt * p0[1] + 2 * mt * t * pCtrl[1] + t * t * p1[1],
        mt * mt * p0[2] + 2 * mt * t * pCtrl[2] + t * t * p1[2]
      ]);
    }
    this.addRibbon(pts, halfWidth, upVec, seed, category);
  }

  upload(gl) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.verts), gl.STATIC_DRAW);

    const stride = 7 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 3 * 4);

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(this.indices), gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    return {
      vao,
      vbo,
      ibo,
      indexCount: this.indices.length
    };
  }
}
