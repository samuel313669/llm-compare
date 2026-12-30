// WebGL2 core renderer helpers, FBO manager, and architectural procedural geometry builders.

export function createWebGL(canvas) {
  const gl = canvas.getContext('webgl2', {
    antialias: true,
    alpha: false,
    depth: true,
    stencil: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  if (!gl) {
    throw new Error('WebGL2 is required to display this artwork.');
  }
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.CULL_FACE);
  gl.cullFace(gl.BACK);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  return gl;
}

export function compileShader(gl, type, source, label) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh) || 'unknown shader error';
    gl.deleteShader(sh);
    throw new Error(`[GLSL ${label || type}] ${info}`);
  }
  return sh;
}

export function createProgram(gl, vsSource, fsSource, label) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource, `${label}:VS`);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource, `${label}:FS`);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) || 'unknown link error';
    gl.deleteProgram(prog);
    throw new Error(`[LINK ${label}] ${info}`);
  }

  const uniforms = {};
  const uCount = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < uCount; i++) {
    const info = gl.getActiveUniform(prog, i);
    if (!info) continue;
    const baseName = info.name.replace(/\[0\]$/, '');
    uniforms[baseName] = gl.getUniformLocation(prog, info.name);
    if (baseName !== info.name) {
      uniforms[info.name] = uniforms[baseName];
    }
  }
  return { prog, u: uniforms, label };
}

export function createFBO(gl, width, height, { filter = gl.LINEAR, withDepth = false } = {}) {
  const w = Math.max(2, Math.floor(width));
  const h = Math.max(2, Math.floor(height));
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

  let depth = null;
  if (withDepth) {
    depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return {
    fbo,
    tex,
    depth,
    w,
    h,
    resize(nw, nh) {
      const tw = Math.max(2, Math.floor(nw));
      const th = Math.max(2, Math.floor(nh));
      if (tw === this.w && th === this.h) return;
      this.w = tw;
      this.h = th;
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      if (this.depth) {
        gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, tw, th);
      }
    },
  };
}

// Geometry accumulator: position(3), normal(3), uv(2), color/materialTag(4)
// Keeping matTag packed per-vertex lets us batch hundreds of intricate hardware parts per draw call!
export class MeshBuilder {
  constructor() {
    this.pos = [];
    this.nrm = [];
    this.uv = [];
    this.tag = []; // x: matID (0..10), y: emissiveWeight, z: detailScale/partID, w: custom
    this.idx = [];
  }

  _vert(px, py, pz, nx, ny, nz, u, v, t0, t1, t2, t3) {
    const i = this.pos.length / 3;
    this.pos.push(px, py, pz);
    this.nrm.push(nx, ny, nz);
    this.uv.push(u, v);
    this.tag.push(t0, t1, t2, t3);
    return i;
  }

  addQuad(p0, p1, p2, p3, n, uv0, uv1, uv2, uv3, tag) {
    const i0 = this._vert(p0[0], p0[1], p0[2], n[0], n[1], n[2], uv0[0], uv0[1], tag[0], tag[1], tag[2], tag[3]);
    const i1 = this._vert(p1[0], p1[1], p1[2], n[0], n[1], n[2], uv1[0], uv1[1], tag[0], tag[1], tag[2], tag[3]);
    const i2 = this._vert(p2[0], p2[1], p2[2], n[0], n[1], n[2], uv2[0], uv2[1], tag[0], tag[1], tag[2], tag[3]);
    const i3 = this._vert(p3[0], p3[1], p3[2], n[0], n[1], n[2], uv3[0], uv3[1], tag[0], tag[1], tag[2], tag[3]);
    this.idx.push(i0, i1, i2, i0, i2, i3);
  }

  // Axis-aligned box with optional top/side material tags and beveled lip illusion via clean chamfered corners.
  addBox(cx, cy, cz, sx, sy, sz, tagTop, tagSide = tagTop, tagBottom = tagSide, uvScale = [1, 1]) {
    const x0 = cx - sx * 0.5, x1 = cx + sx * 0.5;
    const y0 = cy - sy * 0.5, y1 = cy + sy * 0.5;
    const z0 = cz - sz * 0.5, z1 = cz + sz * 0.5;
    const us = uvScale[0], vs = uvScale[1];

    // +Y top
    this.addQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0],
      [0, 0], [us, 0], [us, vs], [0, vs], tagTop);
    // -Y bottom
    this.addQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0],
      [0, 0], [us, 0], [us, vs], [0, vs], tagBottom);
    // +Z front
    this.addQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1],
      [0, 0], [us, 0], [us, vs], [0, vs], tagSide);
    // -Z back
    this.addQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1],
      [0, 0], [us, 0], [us, vs], [0, vs], tagSide);
    // +X right
    this.addQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0],
      [0, 0], [us, 0], [us, vs], [0, vs], tagSide);
    // -X left
    this.addQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0],
      [0, 0], [us, 0], [us, vs], [0, vs], tagSide);
  }

  // Chamfered architectural slab (extruded octagon in XZ) for real specular edge catches!
  addChamferBox(cx, cy, cz, sx, sy, sz, bevel, tagTop, tagSide = tagTop, tagBottom = tagSide) {
    const b = Math.min(bevel, sx * 0.22, sz * 0.22);
    const hx = sx * 0.5, hz = sz * 0.5;
    const y0 = cy - sy * 0.5, y1 = cy + sy * 0.5;
    const pts = [
      [-hx + b, -hz],
      [hx - b, -hz],
      [hx, -hz + b],
      [hx, hz - b],
      [hx - b, hz],
      [-hx + b, hz],
      [-hx, hz - b],
      [-hx, -hz + b],
    ];
    const topCenter = this._vert(cx, y1, cz, 0, 1, 0, 0.5, 0.5, tagTop[0], tagTop[1], tagTop[2], tagTop[3]);
    const botCenter = this._vert(cx, y0, cz, 0, -1, 0, 0.5, 0.5, tagBottom[0], tagBottom[1], tagBottom[2], tagBottom[3]);
    const topRing = [];
    const botRing = [];
    for (let i = 0; i < 8; i++) {
      const u = (pts[i][0] / sx) + 0.5;
      const v = (pts[i][1] / sz) + 0.5;
      topRing.push(this._vert(cx + pts[i][0], y1, cz + pts[i][1], 0, 1, 0, u, v, tagTop[0], tagTop[1], tagTop[2], tagTop[3]));
      botRing.push(this._vert(cx + pts[i][0], y0, cz + pts[i][1], 0, -1, 0, u, v, tagBottom[0], tagBottom[1], tagBottom[2], tagBottom[3]));
    }
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      // Top fan (CCW looking from +Y)
      this.idx.push(topCenter, topRing[j], topRing[i]);
      // Bottom fan
      this.idx.push(botCenter, botRing[i], botRing[j]);
      // Side face
      const p0 = pts[i], p1 = pts[j];
      const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
      const len = Math.hypot(dx, dz) || 1;
      const nx = dz / len, nz = -dx / len;
      this.addQuad(
        [cx + p0[0], y0, cz + p0[1]],
        [cx + p0[0], y1, cz + p0[1]],
        [cx + p1[0], y1, cz + p1[1]],
        [cx + p1[0], y0, cz + p1[1]],
        [nx, 0, nz],
        [0, 0], [0, 1], [1, 1], [1, 0],
        tagSide
      );
    }
    // Slight upper-edge chamfer lip catching grazing light
    const lipH = Math.min(bevel * 0.22, sy * 0.25);
    const shrink = 1 - Math.min(0.015, (bevel * 0.14) / Math.max(sx, sz));
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      const p0 = pts[i], p1 = pts[j];
      const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
      const len = Math.hypot(dx, dz) || 1;
      const nx = (dz / len) * 0.72, nz = (-dx / len) * 0.72, ny = 0.69;
      this.addQuad(
        [cx + p0[0], y1 - lipH, cz + p0[1]],
        [cx + p0[0] * shrink, y1, cz + p0[1] * shrink],
        [cx + p1[0] * shrink, y1, cz + p1[1] * shrink],
        [cx + p1[0], y1 - lipH, cz + p1[1]],
        [nx, ny, nz],
        [0, 0], [0, 0.2], [1, 0.2], [1, 0],
        tagTop
      );
    }
  }

  // Hollow rectangular frame (for lid rim, rack rails, bezel windows).
  addFrame(cx, cy, cz, sx, sy, sz, border, tag) {
    const hw = sx * 0.5, hd = sz * 0.5;
    // North & South bars
    this.addBox(cx, cy, cz - hd + border * 0.5, sx, sy, border, tag, tag, tag);
    this.addBox(cx, cy, cz + hd - border * 0.5, sx, sy, border, tag, tag, tag);
    // East & West bars
    const innerZ = Math.max(0.001, sz - border * 2);
    this.addBox(cx - hw + border * 0.5, cy, cz, border, sy, innerZ, tag, tag, tag);
    this.addBox(cx + hw - border * 0.5, cy, cz, border, sy, innerZ, tag, tag, tag);
  }

  // Swept cylinder/tube along polyline points for NVLink braids, power busways, cooling pipes.
  addTube(points, radius, sides = 8, tag = [0, 0, 0, 0]) {
    const n = points.length;
    if (n < 2) return;
    const rings = [];
    let prevUp = [0, 1, 0];
    let arcLen = 0;
    for (let i = 0; i < n; i++) {
      const p = points[i];
      if (i > 0) {
        arcLen += Math.hypot(
          p[0] - points[i - 1][0],
          p[1] - points[i - 1][1],
          p[2] - points[i - 1][2]
        );
      }
      const pPrev = points[Math.max(0, i - 1)];
      const pNext = points[Math.min(n - 1, i + 1)];
      let tx = pNext[0] - pPrev[0], ty = pNext[1] - pPrev[1], tz = pNext[2] - pPrev[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;

      if (Math.abs(tx * prevUp[0] + ty * prevUp[1] + tz * prevUp[2]) > 0.94) {
        prevUp = [1, 0, 0];
        if (Math.abs(tx * prevUp[0] + ty * prevUp[1] + tz * prevUp[2]) > 0.94) prevUp = [0, 0, 1];
      }
      // binormal = normalize(t x up)
      let bx = ty * prevUp[2] - tz * prevUp[1];
      let by = tz * prevUp[0] - tx * prevUp[2];
      let bz = tx * prevUp[1] - ty * prevUp[0];
      const bl = Math.hypot(bx, by, bz) || 1;
      bx /= bl; by /= bl; bz /= bl;
      // normal = b x t
      const nx = by * tz - bz * ty;
      const ny = bz * tx - bx * tz;
      const nz = bx * ty - by * tx;
      prevUp = [nx, ny, nz];

      const ring = [];
      for (let s = 0; s <= sides; s++) {
        const ang = (s / sides) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const rx = nx * ca + bx * sa;
        const ry = ny * ca + by * sa;
        const rz = nz * ca + bz * sa;
        ring.push(
          this._vert(
            p[0] + rx * radius,
            p[1] + ry * radius,
            p[2] + rz * radius,
            rx, ry, rz,
            s / sides,
            arcLen,
            tag[0], tag[1], tag[2], tag[3]
          )
        );
      }
      rings.push(ring);
    }
    for (let i = 0; i < n - 1; i++) {
      const r0 = rings[i], r1 = rings[i + 1];
      for (let s = 0; s < sides; s++) {
        this.idx.push(r0[s], r1[s], r1[s + 1], r0[s], r1[s + 1], r0[s + 1]);
      }
    }
  }

  // Ribbon strip for data/thermal light streams (u: arc progress 0..1, v: across width 0..1)
  addRibbon(points, halfWidth, upHint = [0, 1, 0], tag = [0, 0, 0, 0]) {
    const n = points.length;
    if (n < 2) return;
    let arc = 0;
    const totalLen = points.reduce((acc, p, idx) => {
      if (idx === 0) return 0;
      return acc + Math.hypot(p[0] - points[idx - 1][0], p[1] - points[idx - 1][1], p[2] - points[idx - 1][2]);
    }, 0) || 1;
    const leftVerts = [];
    const rightVerts = [];
    for (let i = 0; i < n; i++) {
      const p = points[i];
      if (i > 0) {
        arc += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1], p[2] - points[i - 1][2]);
      }
      const u = arc / totalLen;
      const pPrev = points[Math.max(0, i - 1)];
      const pNext = points[Math.min(n - 1, i + 1)];
      let tx = pNext[0] - pPrev[0], ty = pNext[1] - pPrev[1], tz = pNext[2] - pPrev[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;

      let sx = ty * upHint[2] - tz * upHint[1];
      let sy = tz * upHint[0] - tx * upHint[2];
      let sz = tx * upHint[1] - ty * upHint[0];
      let sl = Math.hypot(sx, sy, sz);
      if (sl < 1e-4) {
        sx = 1; sy = 0; sz = 0;
      } else {
        sx /= sl; sy /= sl; sz /= sl;
      }
      const nx = sy * tz - sz * ty;
      const ny = sz * tx - sx * tz;
      const nz = sx * ty - sy * tx;
      leftVerts.push(this._vert(p[0] - sx * halfWidth, p[1] - sy * halfWidth, p[2] - sz * halfWidth, nx, ny, nz, u, 0, tag[0], tag[1], tag[2], tag[3]));
      rightVerts.push(this._vert(p[0] + sx * halfWidth, p[1] + sy * halfWidth, p[2] + sz * halfWidth, nx, ny, nz, u, 1, tag[0], tag[1], tag[2], tag[3]));
    }
    for (let i = 0; i < n - 1; i++) {
      this.idx.push(leftVerts[i], rightVerts[i], rightVerts[i + 1], leftVerts[i], rightVerts[i + 1], leftVerts[i + 1]);
    }
  }

  // Vertical cylinder pillar (for micro-pillars, bolts, manifolds)
  addCylinder(cx, cy, cz, r, h, sides = 12, tag = [0, 0, 0, 0]) {
    const y0 = cy - h * 0.5, y1 = cy + h * 0.5;
    const topC = this._vert(cx, y1, cz, 0, 1, 0, 0.5, 0.5, tag[0], tag[1], tag[2], tag[3]);
    const botC = this._vert(cx, y0, cz, 0, -1, 0, 0.5, 0.5, tag[0], tag[1], tag[2], tag[3]);
    for (let s = 0; s < sides; s++) {
      const a0 = (s / sides) * Math.PI * 2;
      const a1 = ((s + 1) / sides) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const vt0 = this._vert(cx + c0 * r, y1, cz + s0 * r, 0, 1, 0, 0.5 + c0 * 0.5, 0.5 + s0 * 0.5, tag[0], tag[1], tag[2], tag[3]);
      const vt1 = this._vert(cx + c1 * r, y1, cz + s1 * r, 0, 1, 0, 0.5 + c1 * 0.5, 0.5 + s1 * 0.5, tag[0], tag[1], tag[2], tag[3]);
      this.idx.push(topC, vt1, vt0);
      const vb0 = this._vert(cx + c0 * r, y0, cz + s0 * r, 0, -1, 0, 0.5 + c0 * 0.5, 0.5 + s0 * 0.5, tag[0], tag[1], tag[2], tag[3]);
      const vb1 = this._vert(cx + c1 * r, y0, cz + s1 * r, 0, -1, 0, 0.5 + c1 * 0.5, 0.5 + s1 * 0.5, tag[0], tag[1], tag[2], tag[3]);
      this.idx.push(botC, vb0, vb1);
      this.addQuad(
        [cx + c0 * r, y0, cz + s0 * r],
        [cx + c0 * r, y1, cz + s0 * r],
        [cx + c1 * r, y1, cz + s1 * r],
        [cx + c1 * r, y0, cz + s1 * r],
        [(c0 + c1) * 0.5, 0, (s0 + s1) * 0.5],
        [s / sides, 0], [s / sides, 1], [(s + 1) / sides, 1], [(s + 1) / sides, 0],
        tag
      );
    }
  }

  build(gl) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const makeBuf = (loc, data, size) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      return buf;
    };

    const bufs = [
      makeBuf(0, this.pos, 3),
      makeBuf(1, this.nrm, 3),
      makeBuf(2, this.uv, 2),
      makeBuf(3, this.tag, 4),
    ];

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    const useUint32 = this.pos.length / 3 > 65535;
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      useUint32 ? new Uint32Array(this.idx) : new Uint16Array(this.idx),
      gl.STATIC_DRAW
    );

    gl.bindVertexArray(null);
    return {
      vao,
      bufs,
      ibo,
      count: this.idx.length,
      indexType: useUint32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
    };
  }
}

export function attachInstanceBuffer(gl, mesh, loc, data, components, divisor = 1) {
  gl.bindVertexArray(mesh.vao);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, components, gl.FLOAT, false, 0, 0);
  gl.vertexAttribDivisor(loc, divisor);
  gl.bindVertexArray(null);
  return buf;
}

export function createFullscreenQuad(gl) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  return { vao, buf, count: 3 };
}
