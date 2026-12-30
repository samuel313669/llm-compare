// WebGL 2 Real-Time Renderer:
//  - Unified instanced VAO pipeline for static & instanced voxel meshes
//  - Procedural Cosmos Skybox (nebula, stars, ringed celestial giant)
//  - Translucent Holographic Voxels, Additive Volumetric VFX, Conformal Energy Shields
//  - HDR Soft-Knee Dual-Scale Bloom + ACES Filmic Composite (up to 3840x2160)

import {
  m4Perspective, m4LookAt, m4Multiply, m4Identity, m4FromTRS,
} from './math.js';
import { PALETTE_ALBEDO, PALETTE_MAT_PROP } from './models/palette.js';
import {
  VOXEL_VERT, VOXEL_FRAG,
  HOLO_VERT, HOLO_FRAG,
  COSMOS_VERT, COSMOS_BAKE_FRAG, COSMOS_FRAG,
  SHIELD_VERT, SHIELD_FRAG,
  VFX_VERT, VFX_FRAG,
  FULLSCREEN_VERT, BLOOM_PREFILTER_FRAG, BLOOM_BLUR_FRAG, COMPOSITE_FRAG,
} from './shaders.js';

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error('Shader compile failed: ' + log);
  }
  return s;
}

function linkProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error('Program link failed: ' + gl.getProgramInfoLog(prog));
  }
  return prog;
}

function createBillboardRibbon(zSegs = 8) {
  // Axial quad in x in [-1, 1], z in [0, 1] so VFX_VERT billboards cleanly around beam/plume axis
  const verts = [];
  const idx = [];
  for (let i = 0; i <= zSegs; i++) {
    const z = i / zSegs;
    verts.push(-1, 0, z, 0, z);
    verts.push(1, 0, z, 1, z);
  }
  for (let i = 0; i < zSegs; i++) {
    const b = i * 2;
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  return { vertices: new Float32Array(verts), indices: new Uint16Array(idx) };
}

function createBillboardQuad() {
  // Unit quad in [-1, 1] x [-1, 1] for radial muzzle orbs & shock rings
  const verts = new Float32Array([
    -1, -1, 0, 0, 0,
     1, -1, 0, 1, 0,
     1,  1, 0, 1, 1,
    -1,  1, 0, 0, 1,
  ]);
  const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
  return { vertices: verts, indices };
}

function createSpherePrimitive(latSegs = 18, lonSegs = 28) {
  const verts = [];
  const idx = [];
  for (let y = 0; y <= latSegs; y++) {
    const v = y / latSegs;
    const phi = v * Math.PI;
    const sp = Math.sin(phi), cp = Math.cos(phi);
    for (let x = 0; x <= lonSegs; x++) {
      const u = x / lonSegs;
      const theta = u * Math.PI * 2;
      const nx = sp * Math.cos(theta);
      const ny = cp;
      const nz = sp * Math.sin(theta);
      verts.push(nx, ny, nz, nx, ny, nz, u, v);
    }
  }
  const stride = lonSegs + 1;
  for (let y = 0; y < latSegs; y++) {
    for (let x = 0; x < lonSegs; x++) {
      const i0 = y * stride + x;
      const i1 = i0 + 1;
      const i2 = i0 + stride;
      const i3 = i2 + 1;
      idx.push(i0, i2, i1, i1, i2, i3);
    }
  }
  return { vertices: new Float32Array(verts), indices: new Uint16Array(idx) };
}

function invertMat4(m, out = new Float32Array(16)) {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];

  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;

  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return out;
  det = 1.0 / det;

  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  out[6] = (a32 * b02 - a30 * b05 - a33 * b02) * det;
  out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return out;
}

export class FleetRenderer {
  constructor(canvas, models) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.gl = gl;

    this.hasFloatColor = Boolean(gl.getExtension('EXT_color_buffer_float'));
    this.maxTexSize = Math.min(3840, gl.getParameter(gl.MAX_TEXTURE_SIZE));

    this._initPrograms();
    this._initUniforms();
    this._initPrimitives();
    this._uploadModels(models);

    this.width = 0;
    this.height = 0;
    this.fbos = null;
    this._instScratch = new Float32Array(256 * 20);
    this._vfxScratch = new Float32Array(512 * 24);
    this._shieldScratch = new Float32Array(64 * 20);
    this._lightPosR = new Float32Array(8 * 4);
    this._lightCol = new Float32Array(8 * 4);
  }

  _initPrograms() {
    const gl = this.gl;
    this.progVoxel = linkProgram(gl, VOXEL_VERT, VOXEL_FRAG);
    this.progHolo = linkProgram(gl, HOLO_VERT, HOLO_FRAG);
    this.progCosmosBake = linkProgram(gl, FULLSCREEN_VERT, COSMOS_BAKE_FRAG);
    this.progCosmos = linkProgram(gl, COSMOS_VERT, COSMOS_FRAG);
    this.progShield = linkProgram(gl, SHIELD_VERT, SHIELD_FRAG);
    this.progVfx = linkProgram(gl, VFX_VERT, VFX_FRAG);
    this.progBloomPre = linkProgram(gl, FULLSCREEN_VERT, BLOOM_PREFILTER_FRAG);
    this.progBloomBlur = linkProgram(gl, FULLSCREEN_VERT, BLOOM_BLUR_FRAG);
    this.progComposite = linkProgram(gl, FULLSCREEN_VERT, COMPOSITE_FRAG);

    this.uVoxel = this._getUniforms(this.progVoxel, [
      'uViewProj', 'uCamPos', 'uKeyDir', 'uKeyColor', 'uFillTop', 'uFillBot',
      'uPaletteAlbedo', 'uPaletteProp', 'uLightPosR', 'uLightCol', 'uNumLights', 'uTime',
    ]);
    this.uHolo = this._getUniforms(this.progHolo, ['uViewProj', 'uCamPos', 'uTime']);
    this.uCosmosBake = this._getUniforms(this.progCosmosBake, ['uKeyDir']);
    this.uCosmos = this._getUniforms(this.progCosmos, ['uInvProj', 'uInvViewRot', 'uSkyTex']);
    this.uShield = this._getUniforms(this.progShield, ['uViewProj', 'uCamPos', 'uTime']);
    this.uVfx = this._getUniforms(this.progVfx, ['uViewProj', 'uTime', 'uCamPos']);
    this.uBloomPre = this._getUniforms(this.progBloomPre, ['uTex', 'uTexelSize']);
    this.uBloomBlur = this._getUniforms(this.progBloomBlur, ['uTex', 'uDir']);
    this.uComp = this._getUniforms(this.progComposite, ['uSceneTex', 'uBloomTex1', 'uBloomTex2']);
  }

  _getUniforms(prog, names) {
    const out = {};
    for (const n of names) out[n] = this.gl.getUniformLocation(prog, n);
    return out;
  }

  _initUniforms() {
    const gl = this.gl;
    gl.useProgram(this.progVoxel);
    const kd = [-0.56, 0.34, 0.75];
    const kl = Math.hypot(kd[0], kd[1], kd[2]);
    this.keyDir = new Float32Array([kd[0] / kl, kd[1] / kl, kd[2] / kl]);
    gl.uniform3fv(this.uVoxel.uKeyDir, this.keyDir);
    gl.uniform3f(this.uVoxel.uKeyColor, 1.04, 0.97, 0.88);
    gl.uniform3f(this.uVoxel.uFillTop, 0.075, 0.13, 0.23);
    gl.uniform3f(this.uVoxel.uFillBot, 0.035, 0.055, 0.10);
    gl.uniform4fv(this.uVoxel.uPaletteAlbedo, PALETTE_ALBEDO);
    gl.uniform4fv(this.uVoxel.uPaletteProp, PALETTE_MAT_PROP);

    // Pre-bake 2048x1024 equirectangular cosmos skybox once
    const skyW = 2048, skyH = 1024;
    const skyFmt = this.hasFloatColor ? gl.RGBA16F : gl.RGBA8;
    const skyType = this.hasFloatColor ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    this.skyTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.skyTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, skyFmt, skyW, skyH, 0, gl.RGBA, skyType, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const skyFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, skyFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.skyTex, 0);
    const bakeVAO = gl.createVertexArray();
    gl.bindVertexArray(bakeVAO);
    gl.viewport(0, 0, skyW, skyH);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.progCosmosBake);
    gl.uniform3fv(this.uCosmosBake.uKeyDir, this.keyDir);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(skyFbo);
    gl.deleteVertexArray(bakeVAO);
  }

  _initPrimitives() {
    const gl = this.gl;
    this.emptyVAO = gl.createVertexArray();

    // Axial billboard ribbon for beams, plumes, bolts, tracers, missile trails, dust
    const cyl = createBillboardRibbon(8);
    this.cylVAO = gl.createVertexArray();
    gl.bindVertexArray(this.cylVAO);
    this.cylVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cylVBO);
    gl.bufferData(gl.ARRAY_BUFFER, cyl.vertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);

    this.cylIBO = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.cylIBO);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cyl.indices, gl.STATIC_DRAW);
    this.cylIndexCount = cyl.indices.length;

    this.cylInstVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cylInstVBO);
    gl.bufferData(gl.ARRAY_BUFFER, 512 * 24 * 4, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 6; k++) {
      const loc = 4 + k;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 96, k * 16);
      gl.vertexAttribDivisor(loc, 1);
    }

    // Radial billboard quad for muzzle orbs & impact shock rings
    const quad = createBillboardQuad();
    this.orbVAO = gl.createVertexArray();
    gl.bindVertexArray(this.orbVAO);
    this.orbVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.orbVBO);
    gl.bufferData(gl.ARRAY_BUFFER, quad.vertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
    this.orbIBO = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.orbIBO);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, quad.indices, gl.STATIC_DRAW);
    this.orbIndexCount = quad.indices.length;

    this.orbInstVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.orbInstVBO);
    gl.bufferData(gl.ARRAY_BUFFER, 256 * 24 * 4, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 6; k++) {
      const loc = 4 + k;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 96, k * 16);
      gl.vertexAttribDivisor(loc, 1);
    }

    // Unit sphere for conformal Energy Shields
    const sph = createSpherePrimitive(18, 28);
    this.sphVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sphVBO);
    gl.bufferData(gl.ARRAY_BUFFER, sph.vertices, gl.STATIC_DRAW);
    this.sphIBO = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.sphIBO);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, sph.indices, gl.STATIC_DRAW);
    this.sphIndexCount = sph.indices.length;

    this.shieldVAO = gl.createVertexArray();
    gl.bindVertexArray(this.shieldVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sphVBO);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.sphIBO);
    this.shieldInstVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.shieldInstVBO);
    gl.bufferData(gl.ARRAY_BUFFER, 64 * 20 * 4, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 5; k++) {
      const loc = 4 + k;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 80, k * 16);
      gl.vertexAttribDivisor(loc, 1);
    }

    gl.bindVertexArray(null);
  }

  _uploadMeshPart(part) {
    if (!part || part.indexCount === 0) return null;
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, part.vertices, gl.STATIC_DRAW);
    // Stride = 8 floats = 32 bytes: [x,y,z, nx,ny,nz, mat, ao]
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 32, 28);

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, part.indices, gl.STATIC_DRAW);

    const instVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instVBO);
    gl.bufferData(gl.ARRAY_BUFFER, 80, gl.DYNAMIC_DRAW); // initial 1 instance
    for (let k = 0; k < 5; k++) {
      const loc = 4 + k;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 80, k * 16);
      gl.vertexAttribDivisor(loc, 1);
    }

    gl.bindVertexArray(null);
    return { vao, instVBO, indexCount: part.indexCount, capInstances: 1 };
  }

  _uploadModels(models) {
    this.gpu = {
      flagshipHull: this._uploadMeshPart(models.flagship.hullMesh.opaque),
      flagshipCoil: this._uploadMeshPart(models.flagship.coilMesh.opaque),
      flagshipTurret: this._uploadMeshPart(models.flagship.turretMesh.opaque),
      guardHull: this._uploadMeshPart(models.guard.hullMesh.opaque),
      guardCiws: this._uploadMeshPart(models.guard.ciwsMesh.opaque),
      vanguardHull: this._uploadMeshPart(models.vanguard.hullMesh.opaque),
      missile: this._uploadMeshPart(models.missile.opaque),
      craft: this._uploadMeshPart(models.craft.opaque),
      hangar: this._uploadMeshPart(models.interiors.hangar.mesh.opaque),
      atrium: this._uploadMeshPart(models.interiors.atrium.mesh.opaque),
      atriumCore: this._uploadMeshPart(models.interiors.atrium.coreGlowMesh.opaque),
      atriumRings: models.interiors.atrium.ringMeshes.map((r) => this._uploadMeshPart(r.opaque)),
      bridge: this._uploadMeshPart(models.interiors.bridge.mesh.opaque),
      bridgeHolo: this._uploadMeshPart(models.interiors.bridge.mesh.translucent),
      bridgeHoloDot: this._uploadMeshPart(models.interiors.bridge.holoDotMesh.opaque),
      bridgeHoloFlag: this._uploadMeshPart(models.interiors.bridge.holoFlagMesh.opaque),
      corridor: this._uploadMeshPart(models.interiors.corridor.mesh.opaque),
      corridorClamp: this._uploadMeshPart(models.interiors.corridor.clampMesh.opaque),
      corridorBlock: this._uploadMeshPart(models.interiors.corridor.energyBlockMesh.opaque),
      targetAst: models.asteroids.targets.map((t) =>
        t.chunks.map((c) => this._uploadMeshPart(c.mesh.opaque))
      ),
      bgRocks: models.asteroids.bgRocks.map((r) => this._uploadMeshPart(r.opaque)),
      splinters: models.asteroids.splinters.map((s) => this._uploadMeshPart(s.opaque)),
    };
    this.models = models;
  }

  _ensureFBOs(w, h) {
    if (this.width === w && this.height === h && this.fbos) return;
    const gl = this.gl;

    if (this.fbos) {
      for (const f of Object.values(this.fbos)) {
        if (f.fbo) gl.deleteFramebuffer(f.fbo);
        if (f.tex) gl.deleteTexture(f.tex);
        if (f.depth) gl.deleteRenderbuffer(f.depth);
      }
    }

    this.width = w;
    this.height = h;
    this.canvas.width = w;
    this.canvas.height = h;

    const internalFmt = this.hasFloatColor ? gl.RGBA16F : gl.RGBA8;
    const texType = this.hasFloatColor ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

    const makeRT = (rw, rh, withDepth = false) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, rw, rh, 0, gl.RGBA, texType, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

      let depth = null;
      if (withDepth) {
        depth = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, rw, rh);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { fbo, tex, depth, w: rw, h: rh };
    };

    const w2 = Math.max(1, w >> 1), h2 = Math.max(1, h >> 1);
    const w4 = Math.max(1, w >> 2), h4 = Math.max(1, h >> 2);

    this.fbos = {
      scene: makeRT(w, h, true),
      bloomA1: makeRT(w2, h2, false),
      bloomB1: makeRT(w2, h2, false),
      bloomA2: makeRT(w4, h4, false),
      bloomB2: makeRT(w4, h4, false),
    };
  }

  _drawInstancedMesh(gpuMesh, instanceList) {
    if (!gpuMesh || instanceList.length === 0) return;
    const gl = this.gl;
    const count = instanceList.length;
    const neededFloats = count * 20;
    if (this._instScratch.length < neededFloats) {
      this._instScratch = new Float32Array(neededFloats * 2);
    }

    for (let i = 0; i < count; i++) {
      const item = instanceList[i];
      const off = i * 20;
      this._instScratch.set(item.mat, off);
      this._instScratch[off + 16] = item.emissive ?? 1.0;
      this._instScratch[off + 17] = item.ember ?? 0.0;
      this._instScratch[off + 18] = item.rim ?? 0.0;
      this._instScratch[off + 19] = 0.0;
    }

    gl.bindVertexArray(gpuMesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gpuMesh.instVBO);
    if (count > gpuMesh.capInstances) {
      gpuMesh.capInstances = Math.max(count, gpuMesh.capInstances * 2);
      gl.bufferData(gl.ARRAY_BUFFER, gpuMesh.capInstances * 80, gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this._instScratch.subarray(0, neededFloats));
    gl.drawElementsInstanced(gl.TRIANGLES, gpuMesh.indexCount, gl.UNSIGNED_INT, 0, count);
  }

  render(state) {
    const gl = this.gl;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const targetW = Math.min(3840, this.maxTexSize, Math.max(320, Math.round((rect.width || window.innerWidth) * dpr)));
    const targetH = Math.min(2160, this.maxTexSize, Math.max(240, Math.round((rect.height || window.innerHeight) * dpr)));
    this._ensureFBOs(targetW, targetH);

    const W = this.width;
    const H = this.height;
    const aspect = W / H;

    // Camera matrices
    const fovRad = (state.cam.fov * Math.PI) / 180;
    const proj = m4Perspective(fovRad, aspect, 1.5, 16000.0);
    const roll = state.cam.roll || 0;
    const up = [Math.sin(roll), Math.cos(roll), 0];
    const view = m4LookAt(state.cam.pos, state.cam.target, up);
    const viewProj = m4Multiply(proj, view);

    // Pure rotation inverse view for cosmos skybox
    const viewRot = new Float32Array(view);
    viewRot[12] = 0; viewRot[13] = 0; viewRot[14] = 0;
    const invProj = invertMat4(proj);
    const invViewRot = invertMat4(viewRot);

    // Pack 8 dynamic lights
    this._lightPosR.fill(0);
    this._lightCol.fill(0);
    const nLights = Math.min(8, state.dynamicLights.length);
    for (let i = 0; i < nLights; i++) {
      const l = state.dynamicLights[i];
      this._lightPosR[i * 4] = l.pos[0];
      this._lightPosR[i * 4 + 1] = l.pos[1];
      this._lightPosR[i * 4 + 2] = l.pos[2];
      this._lightPosR[i * 4 + 3] = l.rad;
      this._lightCol[i * 4] = l.col[0] * l.intensity;
      this._lightCol[i * 4 + 1] = l.col[1] * l.intensity;
      this._lightCol[i * 4 + 2] = l.col[2] * l.intensity;
      this._lightCol[i * 4 + 3] = 1.0;
    }

    // =====================================================
    // PASS 1: HDR Scene Render Target
    // =====================================================
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos.scene.fbo);
    gl.viewport(0, 0, W, H);
    gl.clearDepth(1.0);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    // 1.1 Cosmos Skybox (fast 1-sample lookup from pre-baked 2048x1024 HDR sky texture)
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.useProgram(this.progCosmos);
    gl.uniformMatrix4fv(this.uCosmos.uInvProj, false, invProj);
    gl.uniformMatrix4fv(this.uCosmos.uInvViewRot, false, invViewRot);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.skyTex);
    gl.uniform1i(this.uCosmos.uSkyTex, 0);
    gl.bindVertexArray(this.emptyVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 1.2 Opaque Voxel Geometry
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    gl.useProgram(this.progVoxel);
    gl.uniformMatrix4fv(this.uVoxel.uViewProj, false, viewProj);
    gl.uniform3fv(this.uVoxel.uCamPos, state.cam.pos);
    gl.uniform4fv(this.uVoxel.uLightPosR, this._lightPosR);
    gl.uniform4fv(this.uVoxel.uLightCol, this._lightCol);
    gl.uniform1i(this.uVoxel.uNumLights, nLights);
    gl.uniform1f(this.uVoxel.uTime, state.t);

    const engineGlow = 1.0 + state.boost * 1.4;
    const flagRim = state.flagShield.intensity * 0.45;
    const enclosedInAtrium = state.showAtrium && !state.showHangar && !state.showBridge && !state.showCorridor;

    if (!enclosedInAtrium) {
      // Flagship hull
      this._drawInstancedMesh(this.gpu.flagshipHull, [{
        mat: state.flagMat, emissive: engineGlow, ember: 0, rim: flagRim,
      }]);

      // Flagship 12 Spinal Cannon Coils
      const coilInsts = this.models.flagship.coilPositions.map((cp, i) => ({
        mat: m4FromTRS([state.flagPos[0] + cp[0], state.flagPos[1] + cp[1], state.flagPos[2] + cp[2]], 0, 0, 0),
        emissive: state.coilEmissives[i],
      }));
      this._drawInstancedMesh(this.gpu.flagshipCoil, coilInsts);

      // Flagship 12 Pulse Turrets
      this._drawInstancedMesh(this.gpu.flagshipTurret, state.pulseTurretTransforms.map((m) => ({
        mat: m, emissive: 1.1, rim: flagRim,
      })));

      // 18 Guard Frigates + 72 CIWS Turrets
      this._drawInstancedMesh(this.gpu.guardHull, state.guards.map((g) => ({
        mat: g.mat, emissive: engineGlow, rim: g.shield.intensity * 0.45,
      })));
      this._drawInstancedMesh(this.gpu.guardCiws, state.ciwsTransforms.map((m) => ({
        mat: m, emissive: 1.1,
      })));

      // 18 Vanguard Frigates
      this._drawInstancedMesh(this.gpu.vanguardHull, state.vanguards.map((v) => ({
        mat: v.mat, emissive: engineGlow, rim: v.shield.intensity * 0.45,
      })));

      // Active Flying Small Crafts + Parked Hangar Crafts
      const craftInsts = state.flyingCrafts.map((m) => ({ mat: m, emissive: 1.2 }));
      if (state.showHangar) {
        for (const p of this.models.interiors.hangar.parkedCraftPositions) {
          craftInsts.push({
            mat: m4FromTRS([state.flagPos[0] + p[0], state.flagPos[1] + p[1], state.flagPos[2] + p[2]], 0.25, 0, 0),
            emissive: 0.7,
          });
        }
      }
      this._drawInstancedMesh(this.gpu.craft, craftInsts);

      // Active In-Flight Voxel Missiles
      if (state.activeMissiles.length > 0) {
        this._drawInstancedMesh(this.gpu.missile, state.activeMissiles.map((ms) => ({
          mat: ms.mat, emissive: 1.8,
        })));
      }
    }

    // 4 Concept Interiors (drawn dynamically when camera is inside/near apertures!)
    if (state.showHangar) {
      this._drawInstancedMesh(this.gpu.hangar, [{ mat: state.flagMat, emissive: 1.15 }]);
    }
    if (state.showAtrium) {
      this._drawInstancedMesh(this.gpu.atrium, [{ mat: state.flagMat, emissive: 0.95 }]);
      const cc = this.models.interiors.atrium.center;
      this._drawInstancedMesh(this.gpu.atriumCore, [{
        mat: m4FromTRS([state.flagPos[0] + cc[0], state.flagPos[1] + cc[1], state.flagPos[2] + cc[2]], 0, 0, 0),
        emissive: 0.50 + state.coreBreath * 0.45,
      }]);
      for (let r = 0; r < 3; r++) {
        this._drawInstancedMesh(this.gpu.atriumRings[r], [{ mat: state.atriumRings[r], emissive: 0.95 }]);
      }
    }
    if (state.showBridge) {
      this._drawInstancedMesh(this.gpu.bridge, [{ mat: state.flagMat, emissive: 0.95 }]);
      const flags = [], dots = [];
      for (const b of state.holoBlips) {
        if (b.isFlag) flags.push({ mat: b.mat, emissive: 1.25 });
        else dots.push({ mat: b.mat, emissive: 1.15 });
      }
      this._drawInstancedMesh(this.gpu.bridgeHoloFlag, flags);
      this._drawInstancedMesh(this.gpu.bridgeHoloDot, dots);
    }
    if (state.showCorridor) {
      this._drawInstancedMesh(this.gpu.corridor, [{ mat: state.flagMat, emissive: 0.9 }]);
      this._drawInstancedMesh(this.gpu.corridorClamp, state.corridorClamps.map((m) => ({ mat: m, emissive: 0.95 })));
      this._drawInstancedMesh(this.gpu.corridorBlock, state.corridorBlocks.map((m) => ({ mat: m, emissive: 1.05 })));
    }

    if (!enclosedInAtrium) {
      // Target Asteroids (Fracturing Voronoi Chunks with dynamic cleavage embers)
      for (const ac of state.asteroidChunkDraws) {
        const gpuChunk = this.gpu.targetAst[ac.ai][ac.ci];
        if (gpuChunk) {
          this._drawInstancedMesh(gpuChunk, [{ mat: ac.mat, ember: ac.emberGlow }]);
        }
      }

      // Small Flying Voxel Splinters
      for (let mIdx = 0; mIdx < this.gpu.splinters.length; mIdx++) {
        const batch = state.splinterDraws.filter((s) => s.modelIdx === mIdx);
        if (batch.length > 0) {
          this._drawInstancedMesh(this.gpu.splinters[mIdx], batch.map((b) => ({
            mat: b.mat, ember: b.emberGlow,
          })));
        }
      }

      // Intact Field Rocks & Incoming Horizon Cluster
      for (let mIdx = 0; mIdx < this.gpu.bgRocks.length; mIdx++) {
        const batch = state.bgRockDraws.filter((b) => b.modelIdx === mIdx);
        if (batch.length > 0) {
          this._drawInstancedMesh(this.gpu.bgRocks[mIdx], batch.map((b) => ({ mat: b.mat })));
        }
      }
    }

    // 1.3 Translucent Voxel Holographic Displays (Bridge)
    if (state.showBridge && this.gpu.bridgeHolo) {
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.progHolo);
      gl.uniformMatrix4fv(this.uHolo.uViewProj, false, viewProj);
      gl.uniform3fv(this.uHolo.uCamPos, state.cam.pos);
      gl.uniform1f(this.uHolo.uTime, state.t);
      this._drawInstancedMesh(this.gpu.bridgeHolo, [{ mat: state.flagMat }]);
    }

    // 1.4 Additive Volumetric VFX (Beams, Plumes, Bolts, Tracers, Missile Trails, Orbs, Dust)
    if (!enclosedInAtrium) {
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(this.progVfx);
      gl.uniformMatrix4fv(this.uVfx.uViewProj, false, viewProj);
      gl.uniform1f(this.uVfx.uTime, state.t);
      gl.uniform3fv(this.uVfx.uCamPos, state.cam.pos);

      const cylVfx = [];
      const orbVfx = [];
      for (const v of state.vfxInstances) {
        if (Math.abs(v.param[0] - 3) < 0.2) orbVfx.push(v);
        else cylVfx.push(v);
      }

      const drawVfxBatch = (vao, ibo, idxCount, instVBO, items) => {
        if (items.length === 0) return;
        const needed = items.length * 24;
        if (this._vfxScratch.length < needed) this._vfxScratch = new Float32Array(needed * 2);
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          const off = i * 24;
          this._vfxScratch.set(it.mat, off);
          this._vfxScratch.set(it.color, off + 16);
          this._vfxScratch.set(it.param, off + 20);
        }
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, instVBO);
        gl.bufferData(gl.ARRAY_BUFFER, this._vfxScratch.subarray(0, needed), gl.DYNAMIC_DRAW);
        gl.drawElementsInstanced(gl.TRIANGLES, idxCount, gl.UNSIGNED_SHORT, 0, items.length);
      };

      drawVfxBatch(this.cylVAO, this.cylIBO, this.cylIndexCount, this.cylInstVBO, cylVfx);
      drawVfxBatch(this.orbVAO, this.orbIBO, this.orbIndexCount, this.orbInstVBO, orbVfx);

      // 1.5 Conformal Translucent Energy Shields
      const shields = [];
      if (state.flagShield.intensity > 0.005) {
        shields.push({
          mat: m4FromTRS(state.flagPos, 0, 0, 0, [182, 150, 595]),
          params: [state.flagShield.deploy, state.flagShield.intensity, 0.1, state.flagShield.ripple],
        });
      }
      for (const g of state.guards) {
        if (g.shield.intensity > 0.005) {
          shields.push({
            mat: m4FromTRS(g.pos, 0, 0, 0, [54, 38, 110]),
            params: [g.shield.deploy, g.shield.intensity, g.idx * 0.17, g.shield.ripple],
          });
        }
      }
      for (const v of state.vanguards) {
        if (v.shield.intensity > 0.005) {
          shields.push({
            mat: m4FromTRS(v.pos, 0, 0, 0, [66, 30, 122]),
            params: [v.shield.deploy, v.shield.intensity, 0.5 + v.idx * 0.13, v.shield.ripple],
          });
        }
      }
      if (shields.length > 0) {
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.useProgram(this.progShield);
        gl.uniformMatrix4fv(this.uShield.uViewProj, false, viewProj);
        gl.uniform3fv(this.uShield.uCamPos, state.cam.pos);
        gl.uniform1f(this.uShield.uTime, state.t);

        const nSh = shields.length;
        if (this._shieldScratch.length < nSh * 20) this._shieldScratch = new Float32Array(nSh * 20 * 2);
        for (let i = 0; i < nSh; i++) {
          this._shieldScratch.set(shields[i].mat, i * 20);
          this._shieldScratch.set(shields[i].params, i * 20 + 16);
        }
        gl.bindVertexArray(this.shieldVAO);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.shieldInstVBO);
        gl.bufferData(gl.ARRAY_BUFFER, this._shieldScratch.subarray(0, nSh * 20), gl.DYNAMIC_DRAW);
        gl.drawElementsInstanced(gl.TRIANGLES, this.sphIndexCount, gl.UNSIGNED_SHORT, 0, nSh);
      }
    }

    // =====================================================
    // PASS 2: Dual-Scale HDR Bloom
    // =====================================================
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.emptyVAO);

    // Prefilter scene -> bloomA1 (half res)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos.bloomA1.fbo);
    gl.viewport(0, 0, this.fbos.bloomA1.w, this.fbos.bloomA1.h);
    gl.useProgram(this.progBloomPre);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fbos.scene.tex);
    gl.uniform1i(this.uBloomPre.uTex, 0);
    gl.uniform2f(this.uBloomPre.uTexelSize, 1 / W, 1 / H);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Blur 1 H & V
    const runBlur = (srcRT, tmpRT, dstRT) => {
      gl.useProgram(this.progBloomBlur);
      gl.uniform1i(this.uBloomBlur.uTex, 0);

      gl.bindFramebuffer(gl.FRAMEBUFFER, tmpRT.fbo);
      gl.viewport(0, 0, tmpRT.w, tmpRT.h);
      gl.bindTexture(gl.TEXTURE_2D, srcRT.tex);
      gl.uniform2f(this.uBloomBlur.uDir, 1.4 / srcRT.w, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, dstRT.fbo);
      gl.viewport(0, 0, dstRT.w, dstRT.h);
      gl.bindTexture(gl.TEXTURE_2D, tmpRT.tex);
      gl.uniform2f(this.uBloomBlur.uDir, 0, 1.4 / tmpRT.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    runBlur(this.fbos.bloomA1, this.fbos.bloomB1, this.fbos.bloomA1);
    runBlur(this.fbos.bloomA1, this.fbos.bloomB2, this.fbos.bloomA2);
    runBlur(this.fbos.bloomA2, this.fbos.bloomB2, this.fbos.bloomA2);

    // =====================================================
    // PASS 3: ACES Filmic Composite to Screen
    // =====================================================
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.useProgram(this.progComposite);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fbos.scene.tex);
    gl.uniform1i(this.uComp.uSceneTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.fbos.bloomA1.tex);
    gl.uniform1i(this.uComp.uBloomTex1, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.fbos.bloomA2.tex);
    gl.uniform1i(this.uComp.uBloomTex2, 2);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindVertexArray(null);
    gl.depthMask(true);
  }
}
