// WebGL 2 Real-Time HDR + MSAA + Multi-Tier Bloom + ACES Filmic Renderer
// Supports static & instanced 1.0-unit voxel meshes, translucent voxel blocks,
// volumetric plumes/beams, conformal energy shields, and dynamic VFX batching.

import { VERTEX_FLOATS } from './voxel.js';
import {
  FULLSCREEN_VERT,
  SKYBOX_FRAG,
  makeVoxelVert,
  VOXEL_FRAG,
  TRANSLUCENT_VOXEL_FRAG,
  VOLUMETRIC_VERT,
  VOLUMETRIC_FRAG,
  SHIELD_VERT,
  SHIELD_FRAG,
  VFX_VERT,
  VFX_FRAG,
  BLOOM_THRESHOLD_FRAG,
  BLOOM_BLUR_FRAG,
  COMPOSITE_FRAG,
} from './shaders.js';
import { v3Sub, v3Cross, v3Norm } from './math.js';

const INSTANCE_FLOATS = 20; // mat4 (16) + effect vec4 (4)
const VFX_VERTEX_FLOATS = 10; // pos(3) + uv(2) + color(4) + style(1)

function compileShader(gl, type, source) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`Shader compile error: ${log}\n${source.slice(0, 400)}`);
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`Program link error: ${log}`);
  }
  const uniforms = {};
  const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(prog, i);
    if (!info) continue;
    const baseName = info.name.replace(/\[0\]$/, '');
    uniforms[baseName] = gl.getUniformLocation(prog, info.name);
  }
  return { prog, u: uniforms };
}

function createUnitCylinder(radialSegs = 24, axialSegs = 10) {
  const verts = [];
  const idx = [];
  for (let j = 0; j <= axialSegs; j++) {
    const v = j / axialSegs;
    for (let i = 0; i <= radialSegs; i++) {
      const u = i / radialSegs;
      const ang = u * Math.PI * 2;
      const cx = Math.cos(ang);
      const sy = Math.sin(ang);
      verts.push(cx, sy, v, cx, sy, 0, u, v);
    }
  }
  const row = radialSegs + 1;
  for (let j = 0; j < axialSegs; j++) {
    for (let i = 0; i < radialSegs; i++) {
      const a = j * row + i;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  }
  return { vertices: new Float32Array(verts), indices: new Uint16Array(idx) };
}

function createUnitSphere(latSegs = 22, lonSegs = 32) {
  const verts = [];
  const idx = [];
  for (let j = 0; j <= latSegs; j++) {
    const theta = (j / latSegs) * Math.PI;
    const st = Math.sin(theta);
    const ct = Math.cos(theta);
    for (let i = 0; i <= lonSegs; i++) {
      const phi = (i / lonSegs) * Math.PI * 2;
      const x = Math.cos(phi) * st;
      const y = ct;
      const z = Math.sin(phi) * st;
      verts.push(x, y, z, x, y, z);
    }
  }
  const row = lonSegs + 1;
  for (let j = 0; j < latSegs; j++) {
    for (let i = 0; i < lonSegs; i++) {
      const a = j * row + i;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  return { vertices: new Float32Array(verts), indices: new Uint16Array(idx) };
}

// Dynamic CPU->GPU Batcher for Additive / Alpha VFX (bolts, tracers, trails, sparks, rings, dust, holos)
export class VFXBatch {
  constructor(maxVerts = 36000) {
    this.maxVerts = maxVerts;
    this.vData = new Float32Array(maxVerts * VFX_VERTEX_FLOATS);
    this.iData = new Uint32Array(maxVerts * 2);
    this.vCount = 0;
    this.iCount = 0;
  }

  reset() {
    this.vCount = 0;
    this.iCount = 0;
  }

  _pushVert(x, y, z, u, v, r, g, b, a, style) {
    const o = this.vCount * VFX_VERTEX_FLOATS;
    const d = this.vData;
    d[o] = x; d[o + 1] = y; d[o + 2] = z;
    d[o + 3] = u; d[o + 4] = v;
    d[o + 5] = r; d[o + 6] = g; d[o + 7] = b; d[o + 8] = a;
    d[o + 9] = style;
    return this.vCount++;
  }

  _pushQuad(p0, p1, p2, p3, uv0, uv1, uv2, uv3, c0, c1, style) {
    if (this.vCount + 4 > this.maxVerts || this.iCount + 6 > this.iData.length) return;
    const b0 = this._pushVert(p0[0], p0[1], p0[2], uv0[0], uv0[1], c0[0], c0[1], c0[2], c0[3], style);
    const b1 = this._pushVert(p1[0], p1[1], p1[2], uv1[0], uv1[1], c0[0], c0[1], c0[2], c0[3], style);
    const b2 = this._pushVert(p2[0], p2[1], p2[2], uv2[0], uv2[1], c1[0], c1[1], c1[2], c1[3], style);
    const b3 = this._pushVert(p3[0], p3[1], p3[2], uv3[0], uv3[1], c1[0], c1[1], c1[2], c1[3], style);
    const id = this.iData;
    let k = this.iCount;
    id[k++] = b0; id[k++] = b1; id[k++] = b2;
    id[k++] = b0; id[k++] = b2; id[k++] = b3;
    this.iCount = k;
  }

  addBillboard(pos, radius, color, style, camRight, camUp) {
    const rx = camRight[0] * radius, ry = camRight[1] * radius, rz = camRight[2] * radius;
    const ux = camUp[0] * radius,    uy = camUp[1] * radius,    uz = camUp[2] * radius;
    const cx = pos[0], cy = pos[1], cz = pos[2];
    this._pushQuad(
      [cx - rx - ux, cy - ry - uy, cz - rz - uz],
      [cx + rx - ux, cy + ry - uy, cz + rz - uz],
      [cx + rx + ux, cy + ry + uy, cz + rz + uz],
      [cx - rx + ux, cy - ry + uy, cz - rz + uz],
      [0, 0], [1, 0], [1, 1], [0, 1],
      color, color, style
    );
  }

  // Oriented 3D plane disk/shock-ring perpendicular to `normal`
  addOrientedQuad(center, normal, radius, color, style) {
    const n = v3Norm(normal);
    const ref = Math.abs(n[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
    const u = v3Norm(v3Cross(ref, n));
    const v = v3Cross(n, u);
    const ux = u[0] * radius, uy = u[1] * radius, uz = u[2] * radius;
    const vx = v[0] * radius, vy = v[1] * radius, vz = v[2] * radius;
    const cx = center[0], cy = center[1], cz = center[2];
    this._pushQuad(
      [cx - ux - vx, cy - uy - vy, cz - uz - vz],
      [cx + ux - vx, cy + uy - vy, cz + uz - vz],
      [cx + ux + vx, cy + uy + vy, cz + uz + vz],
      [cx - ux + vx, cy - uy + vy, cz - uz + vz],
      [0, 0], [1, 0], [1, 1], [0, 1],
      color, color, style
    );
  }

  // Camera-facing velocity-aligned segment from p0 (tail) -> p1 (head)
  addSegment(p0, p1, halfWidth, tailColor, headColor, style, camPos) {
    const dir = v3Sub(p1, p0);
    const mid = [(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5, (p0[2] + p1[2]) * 0.5];
    const toCam = v3Sub(camPos, mid);
    const side = v3Norm(v3Cross(dir, toCam));
    const sx = side[0] * halfWidth, sy = side[1] * halfWidth, sz = side[2] * halfWidth;
    this._pushQuad(
      [p0[0] - sx, p0[1] - sy, p0[2] - sz],
      [p0[0] + sx, p0[1] + sy, p0[2] + sz],
      [p1[0] + sx, p1[1] + sy, p1[2] + sz],
      [p1[0] - sx, p1[1] - sy, p1[2] - sz],
      [0, 0], [1, 0], [1, 1], [0, 1],
      tailColor, headColor, style
    );
  }

  // Smooth multi-point camera-facing curved ribbon (missile exhaust trails & holo trajectories)
  addRibbon(points, widths, colors, style, camPos) {
    const n = points.length;
    if (n < 2) return;
    if (this.vCount + n * 2 > this.maxVerts || this.iCount + (n - 1) * 6 > this.iData.length) return;
    const base = this.vCount;
    for (let i = 0; i < n; i++) {
      const p = points[i];
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(n - 1, i + 1)];
      const tan = v3Sub(next, prev);
      const toCam = v3Sub(camPos, p);
      const side = v3Norm(v3Cross(tan, toCam));
      const hw = widths[i];
      const c = colors[i];
      const vCoord = i / (n - 1);
      this._pushVert(p[0] - side[0] * hw, p[1] - side[1] * hw, p[2] - side[2] * hw, 0, vCoord, c[0], c[1], c[2], c[3], style);
      this._pushVert(p[0] + side[0] * hw, p[1] + side[1] * hw, p[2] + side[2] * hw, 1, vCoord, c[0], c[1], c[2], c[3], style);
    }
    const id = this.iData;
    let k = this.iCount;
    for (let i = 0; i < n - 1; i++) {
      const a = base + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      id[k++] = a; id[k++] = b; id[k++] = d;
      id[k++] = a; id[k++] = d; id[k++] = c;
    }
    this.iCount = k;
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    if (!gl) {
      throw new Error('WebGL 2 is required to render this scene.');
    }
    this.gl = gl;

    // Detect HDR float render target capability (graceful fallback to RGBA8 if unavailable)
    const extFloat = gl.getExtension('EXT_color_buffer_float');
    const extHalf = gl.getExtension('EXT_color_buffer_half_float');
    this.useHDR = Boolean(extFloat || extHalf);
    this.hdrInternalFmt = this.useHDR ? gl.RGBA16F : gl.RGBA8;
    this.hdrType = this.useHDR ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    this.msaaSamples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0);

    // Compile all programs
    this.progSky = createProgram(gl, FULLSCREEN_VERT, SKYBOX_FRAG);
    this.progVoxelStatic = createProgram(gl, makeVoxelVert(false), VOXEL_FRAG);
    this.progVoxelInst = createProgram(gl, makeVoxelVert(true), VOXEL_FRAG);
    this.progTransStatic = createProgram(gl, makeVoxelVert(false), TRANSLUCENT_VOXEL_FRAG);
    this.progTransInst = createProgram(gl, makeVoxelVert(true), TRANSLUCENT_VOXEL_FRAG);
    this.progVol = createProgram(gl, VOLUMETRIC_VERT, VOLUMETRIC_FRAG);
    this.progShield = createProgram(gl, SHIELD_VERT, SHIELD_FRAG);
    this.progVfx = createProgram(gl, VFX_VERT, VFX_FRAG);
    this.progBloomThresh = createProgram(gl, FULLSCREEN_VERT, BLOOM_THRESHOLD_FRAG);
    this.progBloomBlur = createProgram(gl, FULLSCREEN_VERT, BLOOM_BLUR_FRAG);
    this.progComposite = createProgram(gl, FULLSCREEN_VERT, COMPOSITE_FRAG);

    // Empty VAO for procedural fullscreen passes
    this.emptyVao = gl.createVertexArray();

    // Shared streaming instance buffer (up to 512 instances per draw call)
    this.maxInstances = 512;
    this.instanceScratch = new Float32Array(this.maxInstances * INSTANCE_FLOATS);
    this.instanceVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.instanceScratch.byteLength, gl.DYNAMIC_DRAW);

    // Procedural volumetric cylinder & shield sphere VAOs
    this.unitCylinder = this._uploadSimpleMesh(createUnitCylinder(24, 10), true);
    this.unitSphere = this._uploadSimpleMesh(createUnitSphere(24, 34), false);

    // Dynamic VFX VAO + streaming VBO/IBO (additive & soft-alpha batches)
    this.vfxAddBatch = new VFXBatch(38000);
    this.vfxAlphaBatch = new VFXBatch(12000);
    this.vfxVao = gl.createVertexArray();
    this.vfxVbo = gl.createBuffer();
    this.vfxIbo = gl.createBuffer();
    gl.bindVertexArray(this.vfxVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vfxVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.vfxAddBatch.vData.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.vfxIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.vfxAddBatch.iData.byteLength, gl.DYNAMIC_DRAW);
    const vStride = VFX_VERTEX_FLOATS * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, vStride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, vStride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, vStride, 20);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, vStride, 36);
    gl.bindVertexArray(null);

    // Pre-allocated uniform arrays for 16 dynamic point lights
    this.lightPosBuf = new Float32Array(16 * 4);
    this.lightColBuf = new Float32Array(16 * 4);

    this.width = 0;
    this.height = 0;
    this.fbos = null;
    this.resize(canvas.width || 1280, canvas.height || 720);
  }

  _uploadSimpleMesh(data, hasUv) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    const ibo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data.vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
    const stride = (hasUv ? 8 : 6) * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    if (hasUv) {
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 24);
    }
    gl.bindVertexArray(null);
    return { vao, count: data.indices.length, indexType: gl.UNSIGNED_SHORT };
  }

  _uploadVoxelPart(part, instanced) {
    if (!part || !part.indices.length) return null;
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    const ibo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, part.vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, part.indices, gl.STATIC_DRAW);

    const stride = VERTEX_FLOATS * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride, 40);

    if (instanced) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVbo);
      const iStride = INSTANCE_FLOATS * 4;
      for (let c = 0; c < 4; c++) {
        gl.enableVertexAttribArray(4 + c);
        gl.vertexAttribPointer(4 + c, 4, gl.FLOAT, false, iStride, c * 16);
        gl.vertexAttribDivisor(4 + c, 1);
      }
      gl.enableVertexAttribArray(8);
      gl.vertexAttribPointer(8, 4, gl.FLOAT, false, iStride, 64);
      gl.vertexAttribDivisor(8, 1);
    }

    gl.bindVertexArray(null);
    return { vao, count: part.indices.length };
  }

  uploadVoxelMesh(meshObj, instanced = false) {
    if (!meshObj) return { opaque: null, translucent: null };
    return {
      opaque: this._uploadVoxelPart(meshObj.opaque, instanced),
      translucent: this._uploadVoxelPart(meshObj.translucent, instanced),
    };
  }

  _createTexture(w, h) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, this.hdrInternalFmt, w, h, 0, gl.RGBA, this.hdrType, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  _createTexFbo(w, h, withDepth = false) {
    const gl = this.gl;
    const tex = this._createTexture(w, h);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let depthRb = null;
    if (withDepth) {
      depthRb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb);
    }
    return { fbo, tex, depthRb, w, h };
  }

  _destroyFbos() {
    if (!this.fbos) return;
    const gl = this.gl;
    const f = this.fbos;
    if (f.msaaFbo) gl.deleteFramebuffer(f.msaaFbo);
    if (f.msaaColorRb) gl.deleteRenderbuffer(f.msaaColorRb);
    if (f.msaaDepthRb) gl.deleteRenderbuffer(f.msaaDepthRb);
    const del = (t) => {
      if (!t) return;
      if (t.fbo) gl.deleteFramebuffer(t.fbo);
      if (t.tex) gl.deleteTexture(t.tex);
      if (t.depthRb) gl.deleteRenderbuffer(t.depthRb);
    };
    del(f.scene);
    for (const lv of f.bloom) {
      del(lv.a);
      del(lv.b);
    }
    this.fbos = null;
  }

  resize(width, height) {
    const w = Math.max(16, Math.min(3840, Math.round(width)));
    const h = Math.max(16, Math.min(2160, Math.round(height)));
    if (w === this.width && h === this.height && this.fbos) return;
    this.width = w;
    this.height = h;
    this.canvas.width = w;
    this.canvas.height = h;

    this._destroyFbos();
    const gl = this.gl;

    // Attempt MSAA HDR scene FBO, fall back cleanly to single-sample HDR FBO if unsupported
    let msaaFbo = null;
    let msaaColorRb = null;
    let msaaDepthRb = null;
    let useMsaa = this.msaaSamples >= 2;

    if (useMsaa) {
      msaaFbo = gl.createFramebuffer();
      msaaColorRb = gl.createRenderbuffer();
      msaaDepthRb = gl.createRenderbuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, msaaFbo);
      gl.bindRenderbuffer(gl.RENDERBUFFER, msaaColorRb);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.msaaSamples, this.hdrInternalFmt, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msaaColorRb);
      gl.bindRenderbuffer(gl.RENDERBUFFER, msaaDepthRb);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.msaaSamples, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msaaDepthRb);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        gl.deleteFramebuffer(msaaFbo);
        gl.deleteRenderbuffer(msaaColorRb);
        gl.deleteRenderbuffer(msaaDepthRb);
        msaaFbo = msaaColorRb = msaaDepthRb = null;
        useMsaa = false;
      }
    }

    const scene = this._createTexFbo(w, h, !useMsaa);

    // 3-level bloom chain (1/2, 1/4, 1/8)
    const bloom = [];
    for (const div of [2, 4, 8]) {
      const bw = Math.max(8, Math.floor(w / div));
      const bh = Math.max(8, Math.floor(h / div));
      bloom.push({
        a: this._createTexFbo(bw, bh, false),
        b: this._createTexFbo(bw, bh, false),
        w: bw,
        h: bh,
      });
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.fbos = { useMsaa, msaaFbo, msaaColorRb, msaaDepthRb, scene, bloom };
  }

  // Begin main scene pass into HDR FBO
  beginScene(frame) {
    const gl = this.gl;
    const f = this.fbos;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.useMsaa ? f.msaaFbo : f.scene.fbo);
    gl.viewport(0, 0, this.width, this.height);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.disable(gl.BLEND);

    gl.clearColor(0.008, 0.014, 0.028, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Pack dynamic point lights once per frame
    const lights = frame.lights || [];
    this.activeLightCount = Math.min(16, lights.length);
    for (let i = 0; i < this.activeLightCount; i++) {
      const L = lights[i];
      this.lightPosBuf[i * 4]     = L.pos[0];
      this.lightPosBuf[i * 4 + 1] = L.pos[1];
      this.lightPosBuf[i * 4 + 2] = L.pos[2];
      this.lightPosBuf[i * 4 + 3] = L.radius;
      this.lightColBuf[i * 4]     = L.color[0];
      this.lightColBuf[i * 4 + 1] = L.color[1];
      this.lightColBuf[i * 4 + 2] = L.color[2];
      this.lightColBuf[i * 4 + 3] = L.intensity;
    }

    this.vfxAddBatch.reset();
    this.vfxAlphaBatch.reset();
  }

  drawSkybox(cam, sunDir, time) {
    const gl = this.gl;
    const p = this.progSky;
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    gl.useProgram(p.prog);
    gl.uniform3fv(p.u.uCamRight, cam.right);
    gl.uniform3fv(p.u.uCamUp, cam.up);
    gl.uniform3fv(p.u.uCamForward, cam.forward);
    gl.uniform1f(p.u.uTanHalfFov, Math.tan(cam.fovRad * 0.5));
    gl.uniform1f(p.u.uAspect, this.width / this.height);
    gl.uniform3fv(p.u.uSunDir, sunDir);
    gl.uniform1f(p.u.uTime, time);

    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
  }

  _bindCommonVoxelUniforms(p, frame) {
    const gl = this.gl;
    gl.useProgram(p.prog);
    gl.uniformMatrix4fv(p.u.uViewProj, false, frame.viewProj);
    gl.uniform3fv(p.u.uCamPos, frame.cam.pos);
    gl.uniform3fv(p.u.uSunDir, frame.sunDir);
    gl.uniform3fv(p.u.uSunColor, frame.sunColor);
    gl.uniform3fv(p.u.uAmbSky, frame.ambSky);
    gl.uniform3fv(p.u.uAmbGround, frame.ambGround);
    gl.uniform1f(p.u.uTime, frame.time);
    gl.uniform1f(p.u.uInteriorMode, frame.interiorMode ? 1.0 : 0.0);
    gl.uniform1f(p.u.uFogDensity, frame.fogDensity || 0.0);
    gl.uniform3fv(p.u.uFogColor, frame.fogColor || [0.015, 0.025, 0.05]);
    gl.uniform1i(p.u.uLightCount, this.activeLightCount);
    if (this.activeLightCount > 0) {
      gl.uniform4fv(p.u.uLightPos, this.lightPosBuf);
      gl.uniform4fv(p.u.uLightColor, this.lightColBuf);
    }
  }

  drawStaticOpaque(mesh, modelMat, effectVec4, frame) {
    if (!mesh || !mesh.opaque) return;
    const gl = this.gl;
    const p = this.progVoxelStatic;
    this._bindCommonVoxelUniforms(p, frame);
    gl.uniformMatrix4fv(p.u.uModel, false, modelMat);
    gl.uniform4fv(p.u.uEffect, effectVec4);
    gl.bindVertexArray(mesh.opaque.vao);
    gl.drawElements(gl.TRIANGLES, mesh.opaque.count, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
  }

  drawInstancedOpaque(mesh, instances, frame) {
    if (!mesh || !mesh.opaque || !instances || !instances.length) return;
    const gl = this.gl;
    const p = this.progVoxelInst;
    this._bindCommonVoxelUniforms(p, frame);

    let offset = 0;
    while (offset < instances.length) {
      const batchLen = Math.min(this.maxInstances, instances.length - offset);
      const buf = this.instanceScratch;
      for (let i = 0; i < batchLen; i++) {
        const inst = instances[offset + i];
        const base = i * INSTANCE_FLOATS;
        buf.set(inst.matrix, base);
        const eff = inst.effect;
        buf[base + 16] = eff[0];
        buf[base + 17] = eff[1];
        buf[base + 18] = eff[2];
        buf[base + 19] = eff[3];
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, batchLen * INSTANCE_FLOATS));
      gl.bindVertexArray(mesh.opaque.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, mesh.opaque.count, gl.UNSIGNED_INT, 0, batchLen);
      offset += batchLen;
    }
    gl.bindVertexArray(null);
  }

  // Translucent 1.0-unit voxel blocks pass (crystal baffles, reactor core shell, bridge holo panes)
  beginTranslucentVoxels() {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
  }

  drawStaticTranslucent(mesh, modelMat, effectVec4, frame) {
    if (!mesh || !mesh.translucent) return;
    const gl = this.gl;
    const p = this.progTransStatic;
    gl.useProgram(p.prog);
    gl.uniformMatrix4fv(p.u.uViewProj, false, frame.viewProj);
    gl.uniformMatrix4fv(p.u.uModel, false, modelMat);
    gl.uniform4fv(p.u.uEffect, effectVec4);
    gl.uniform3fv(p.u.uCamPos, frame.cam.pos);
    gl.uniform1f(p.u.uTime, frame.time);
    gl.bindVertexArray(mesh.translucent.vao);
    gl.drawElements(gl.TRIANGLES, mesh.translucent.count, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
  }

  drawInstancedTranslucent(mesh, instances, frame) {
    if (!mesh || !mesh.translucent || !instances || !instances.length) return;
    const gl = this.gl;
    const p = this.progTransInst;
    gl.useProgram(p.prog);
    gl.uniformMatrix4fv(p.u.uViewProj, false, frame.viewProj);
    gl.uniform3fv(p.u.uCamPos, frame.cam.pos);
    gl.uniform1f(p.u.uTime, frame.time);

    let offset = 0;
    while (offset < instances.length) {
      const batchLen = Math.min(this.maxInstances, instances.length - offset);
      const buf = this.instanceScratch;
      for (let i = 0; i < batchLen; i++) {
        const inst = instances[offset + i];
        const base = i * INSTANCE_FLOATS;
        buf.set(inst.matrix, base);
        const eff = inst.effect;
        buf[base + 16] = eff[0];
        buf[base + 17] = eff[1];
        buf[base + 18] = eff[2];
        buf[base + 19] = eff[3];
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, batchLen * INSTANCE_FLOATS));
      gl.bindVertexArray(mesh.translucent.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, mesh.translucent.count, gl.UNSIGNED_INT, 0, batchLen);
      offset += batchLen;
    }
    gl.bindVertexArray(null);
  }

  // Volumetric Engine Plumes & Spinal Beam Cylinders
  drawVolumetricCylinders(items, frame) {
    if (!items || !items.length) return;
    const gl = this.gl;
    const p = this.progVol;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    gl.useProgram(p.prog);
    gl.uniformMatrix4fv(p.u.uViewProj, false, frame.viewProj);
    gl.uniform3fv(p.u.uCamPos, frame.cam.pos);
    gl.uniform1f(p.u.uTime, frame.time);
    gl.bindVertexArray(this.unitCylinder.vao);

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      gl.uniformMatrix4fv(p.u.uModel, false, it.matrix);
      gl.uniform1f(p.u.uTaper, it.taper);
      gl.uniform3fv(p.u.uCoreColor, it.coreColor);
      gl.uniform3fv(p.u.uOuterColor, it.outerColor);
      gl.uniform1f(p.u.uIntensity, it.intensity);
      gl.uniform1f(p.u.uMode, it.mode);
      gl.drawElements(gl.TRIANGLES, this.unitCylinder.count, this.unitCylinder.indexType, 0);
    }
    gl.bindVertexArray(null);
  }

  // Translucent Conformal Fleet Energy Shields (back-face subtle + front-face luminous Fresnel)
  drawShields(shields, frame) {
    if (!shields || !shields.length) return;
    const gl = this.gl;
    const p = this.progShield;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    gl.enable(gl.CULL_FACE);

    gl.useProgram(p.prog);
    gl.uniformMatrix4fv(p.u.uViewProj, false, frame.viewProj);
    gl.uniform3fv(p.u.uCamPos, frame.cam.pos);
    gl.uniform1f(p.u.uTime, frame.time);
    gl.bindVertexArray(this.unitSphere.vao);

    // Draw interior far shell subtly first, then front shell for luminous translucent depth
    for (const cull of [gl.FRONT, gl.BACK]) {
      gl.cullFace(cull);
      const layerMul = cull === gl.FRONT ? 0.42 : 1.0;
      for (let i = 0; i < shields.length; i++) {
        const s = shields[i];
        gl.uniformMatrix4fv(p.u.uModel, false, s.matrix);
        gl.uniform1f(p.u.uDeploy, s.deploy);
        gl.uniform1f(p.u.uAlpha, s.alpha * layerMul);
        gl.uniform1f(p.u.uScaleRef, s.scaleRef);
        gl.drawElements(gl.TRIANGLES, this.unitSphere.count, this.unitSphere.indexType, 0);
      }
    }
    gl.cullFace(gl.BACK);
    gl.bindVertexArray(null);
  }

  // Flush dynamic VFX batches (soft backlit smoke/dust first, then glowing additive energy!)
  flushVfx(frame) {
    const gl = this.gl;
    const p = this.progVfx;
    gl.useProgram(p.prog);
    gl.uniformMatrix4fv(p.u.uViewProj, false, frame.viewProj);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.bindVertexArray(this.vfxVao);

    const drawBatch = (batch, additive) => {
      if (batch.iCount === 0) return;
      if (additive) gl.blendFunc(gl.ONE, gl.ONE);
      else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.vfxVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.vData.subarray(0, batch.vCount * VFX_VERTEX_FLOATS));
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.vfxIbo);
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, batch.iData.subarray(0, batch.iCount));
      gl.drawElements(gl.TRIANGLES, batch.iCount, gl.UNSIGNED_INT, 0);
    };

    drawBatch(this.vfxAlphaBatch, false);
    drawBatch(this.vfxAddBatch, true);

    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
  }

  // Resolve MSAA -> HDR Texture -> 3-Level Bloom -> ACES Filmic Composite to Screen
  endSceneAndComposite(exposure = 1.05, bloomStrength = 0.42) {
    const gl = this.gl;
    const f = this.fbos;

    if (f.useMsaa) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f.msaaFbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, f.scene.fbo);
      gl.blitFramebuffer(
        0, 0, this.width, this.height,
        0, 0, this.width, this.height,
        gl.COLOR_BUFFER_BIT, gl.NEAREST
      );
    }

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.emptyVao);

    // 1. Threshold bright HDR highlights into Bloom Level 0
    const b0 = f.bloom[0];
    gl.bindFramebuffer(gl.FRAMEBUFFER, b0.a.fbo);
    gl.viewport(0, 0, b0.w, b0.h);
    gl.useProgram(this.progBloomThresh.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, f.scene.tex);
    gl.uniform1i(this.progBloomThresh.u.uSceneTex, 0);
    gl.uniform1f(this.progBloomThresh.u.uThreshold, 1.02);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2. Separable blur each level and downsample cleanly to next level
    const blur = this.progBloomBlur;
    gl.useProgram(blur.prog);
    gl.uniform1i(blur.u.uTex, 0);

    for (let lv = 0; lv < f.bloom.length; lv++) {
      const cur = f.bloom[lv];
      if (lv > 0) {
        // Downsample from previous level's blurred output (prev.a -> cur.a)
        const prev = f.bloom[lv - 1];
        gl.bindFramebuffer(gl.FRAMEBUFFER, cur.a.fbo);
        gl.viewport(0, 0, cur.w, cur.h);
        gl.bindTexture(gl.TEXTURE_2D, prev.a.tex);
        gl.uniform2f(blur.u.uDir, 1.0 / prev.w, 0.0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      // Horizontal blur: cur.a -> cur.b
      gl.bindFramebuffer(gl.FRAMEBUFFER, cur.b.fbo);
      gl.viewport(0, 0, cur.w, cur.h);
      gl.bindTexture(gl.TEXTURE_2D, cur.a.tex);
      gl.uniform2f(blur.u.uDir, 1.15 / cur.w, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Vertical blur: cur.b -> cur.a
      gl.bindFramebuffer(gl.FRAMEBUFFER, cur.a.fbo);
      gl.viewport(0, 0, cur.w, cur.h);
      gl.bindTexture(gl.TEXTURE_2D, cur.b.tex);
      gl.uniform2f(blur.u.uDir, 0.0, 1.15 / cur.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // 3. Final ACES Filmic Tone Mapping + Multi-Scale Bloom Composite to Canvas
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    const comp = this.progComposite;
    gl.useProgram(comp.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, f.scene.tex);
    gl.uniform1i(comp.u.uSceneTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, f.bloom[0].a.tex);
    gl.uniform1i(comp.u.uBloom1, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, f.bloom[1].a.tex);
    gl.uniform1i(comp.u.uBloom2, 2);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, f.bloom[2].a.tex);
    gl.uniform1i(comp.u.uBloom3, 3);
    gl.uniform1f(comp.u.uExposure, exposure);
    gl.uniform1f(comp.u.uBloomStrength, bloomStrength);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindVertexArray(null);
  }
}
