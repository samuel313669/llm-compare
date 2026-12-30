// WebGL 2 Multi-Pass HDR Voxel & Volumetric Media Renderer
// Supports 4x MSAA HDR offscreen FBO (with automatic fallback), hardware instanced voxel drawing,
// translucent voxel glass, dynamic contrail ribbons, hull-conforming energy shields,
// volumetric plumes/beams/bolts, GPU-wrapped parallax dust, and separable HDR soft-knee bloom.

import {
  DEG2RAD,
  norm3,
  sub3,
  cross3,
  addScaled3,
  mat4Identity,
  mat4Perspective,
  mat4LookAt,
  mat4Multiply,
} from './math.js';

import {
  FULLSCREEN_VS,
  SKY_FS,
  VOXEL_VS,
  VOXEL_FS,
  SHIELD_VS,
  SHIELD_FS,
  EFFECT_VS,
  EFFECT_FS,
  RIBBON_VS,
  RIBBON_FS,
  DUST_VS,
  DUST_FS,
  BLOOM_EXTRACT_FS,
  BLOOM_BLUR_FS,
  COMPOSITE_FS,
} from './shaders.js';

const SUN_DIR = norm3([-0.66, 0.44, 0.61]);

function compileShader(gl, type, src, label) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`Shader compile error [${label}]: ${info}`);
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc, label) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc, `${label}_VS`);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc, `${label}_FS`);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`Program link error [${label}]: ${info}`);
  }
  return prog;
}

function cacheUniforms(gl, prog, names) {
  const map = {};
  for (const n of names) {
    map[n] = gl.getUniformLocation(prog, n);
  }
  return map;
}

export class FleetRenderer {
  constructor(canvas, models, timelineMeta) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    if (!gl) {
      throw new Error('WebGL 2 is required to run this fleet showcase.');
    }
    this.gl = gl;
    this.models = models;
    this.meta = timelineMeta;

    this.hasFloatFbo = !!gl.getExtension('EXT_color_buffer_float');
    this.width = 0;
    this.height = 0;

    this.initPrograms();
    this.initSharedBuffers();
    this.uploadAllGeometry();
    this.resize(canvas.clientWidth || 1280, canvas.clientHeight || 720, window.devicePixelRatio || 1);
  }

  initPrograms() {
    const gl = this.gl;

    this.skyProg = createProgram(gl, FULLSCREEN_VS, SKY_FS, 'SKY');
    this.skyU = cacheUniforms(gl, this.skyProg, [
      'uCamForward', 'uCamRight', 'uCamUp', 'uTanHalfFov', 'uAspect', 'uSunDir', 'uTime',
    ]);

    this.voxelProg = createProgram(gl, VOXEL_VS, VOXEL_FS, 'VOXEL');
    this.voxelU = cacheUniforms(gl, this.voxelProg, [
      'uViewProj', 'uModel', 'uExtra', 'uInstanced',
      'uCameraPos', 'uSunDir', 'uSunIntensity', 'uAmbientColor',
      'uTime', 'uBeamChargeSegs', 'uIsGlassPass',
      'uLightCount', 'uLightPosRad[0]', 'uLightColor[0]',
    ]);

    this.shieldProg = createProgram(gl, SHIELD_VS, SHIELD_FS, 'SHIELD');
    this.shieldU = cacheUniforms(gl, this.shieldProg, [
      'uViewProj', 'uModel', 'uWaveU', 'uCameraPos', 'uTime', 'uOpacity',
    ]);

    this.effectProg = createProgram(gl, EFFECT_VS, EFFECT_FS, 'EFFECT');
    this.effectU = cacheUniforms(gl, this.effectProg, [
      'uViewProj', 'uCameraPos', 'uCamRight', 'uCamUp',
    ]);

    this.ribbonProg = createProgram(gl, RIBBON_VS, RIBBON_FS, 'RIBBON');
    this.ribbonU = cacheUniforms(gl, this.ribbonProg, ['uViewProj', 'uCameraPos']);

    this.dustProg = createProgram(gl, DUST_VS, DUST_FS, 'DUST');
    this.dustU = cacheUniforms(gl, this.dustProg, [
      'uViewProj', 'uCameraPos', 'uCamRight', 'uCamUp', 'uTravelS', 'uBoost',
      'uLightCount', 'uLightPosRad[0]', 'uLightColor[0]',
    ]);

    this.bloomExtractProg = createProgram(gl, FULLSCREEN_VS, BLOOM_EXTRACT_FS, 'BLOOM_EXTRACT');
    this.bloomExtractU = cacheUniforms(gl, this.bloomExtractProg, ['uHdrTex']);

    this.bloomBlurProg = createProgram(gl, FULLSCREEN_VS, BLOOM_BLUR_FS, 'BLOOM_BLUR');
    this.bloomBlurU = cacheUniforms(gl, this.bloomBlurProg, ['uTex', 'uTexelStep']);

    this.compositeProg = createProgram(gl, FULLSCREEN_VS, COMPOSITE_FS, 'COMPOSITE');
    this.compositeU = cacheUniforms(gl, this.compositeProg, ['uSceneTex', 'uBloomTex']);
  }

  initSharedBuffers() {
    const gl = this.gl;

    // Empty VAO for fullscreen gl_VertexID passes
    this.emptyVAO = gl.createVertexArray();

    // Shared dynamic instance buffer for voxel meshes (20 floats/instance: mat4 + vec4 extra)
    this.maxVoxelInstances = 512;
    this.instanceScratch = new Float32Array(this.maxVoxelInstances * 20);
    this.instanceVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVBO);
    gl.bufferData(gl.ARRAY_BUFFER, this.instanceScratch.byteLength, gl.DYNAMIC_DRAW);

    // Volumetric Effect Quad VAO (base quad [-1..1] x [0..1] + dynamic instance buffer)
    this.effectVAO = gl.createVertexArray();
    gl.bindVertexArray(this.effectVAO);
    const quadVerts = new Float32Array([
      -1, 0,  1, 0,  1, 1,
      -1, 0,  1, 1, -1, 1,
    ]);
    const quadVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVBO);
    gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);

    this.maxEffects = 1024;
    this.effectScratch = new Float32Array(this.maxEffects * 12); // 3 x vec4 per effect
    this.effectInstVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.effectInstVBO);
    gl.bufferData(gl.ARRAY_BUFFER, this.effectScratch.byteLength, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 3; k++) {
      const loc = 1 + k;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 48, k * 16);
      gl.vertexAttribDivisor(loc, 1);
    }

    // Dynamic Missile Contrail Ribbon VAO (9 floats/vert: pos3, tangent3, sideAlphaWidth3)
    this.ribbonVAO = gl.createVertexArray();
    gl.bindVertexArray(this.ribbonVAO);
    this.maxRibbonVerts = 2400;
    this.ribbonScratch = new Float32Array(this.maxRibbonVerts * 9);
    this.ribbonVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbonVBO);
    gl.bufferData(gl.ARRAY_BUFFER, this.ribbonScratch.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 24);

    // Space Parallax Dust VAO (2,400 static seeds + base corner quad)
    this.dustVAO = gl.createVertexArray();
    gl.bindVertexArray(this.dustVAO);
    const dustCorners = new Float32Array([
      -1, -1,  1, -1,  1, 1,
      -1, -1,  1,  1, -1, 1,
    ]);
    const dustQuadVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, dustQuadVBO);
    gl.bufferData(gl.ARRAY_BUFFER, dustCorners, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);

    const dustInstVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, dustInstVBO);
    gl.bufferData(gl.ARRAY_BUFFER, this.meta.dustSeeds, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 16, 0);
    gl.vertexAttribDivisor(1, 1);

    gl.bindVertexArray(null);
  }

  createVoxelGpuMesh(meshData) {
    if (!meshData || meshData.indexCount === 0) return null;
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, meshData.vertices, gl.STATIC_DRAW);

    // Per-vertex attributes (stride = 32 bytes: pos3, norm3, mat1, aoGroup1)
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 32, 28);

    // Bind shared dynamic instance VBO at locations 4..8 (stride = 80 bytes)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVBO);
    for (let c = 0; c < 5; c++) {
      const loc = 4 + c;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 80, c * 16);
      gl.vertexAttribDivisor(loc, 1);
    }

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, meshData.indices, gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    return { vao, vbo, ibo, indexCount: meshData.indexCount };
  }

  createDualGpuModel(model) {
    return {
      opaque: this.createVoxelGpuMesh(model.opaque),
      glass: this.createVoxelGpuMesh(model.glass),
    };
  }

  createShieldGpuMesh(shieldData) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, shieldData.vertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 24);

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, shieldData.indices, gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    return { vao, vbo, ibo, indexCount: shieldData.indexCount };
  }

  uploadAllGeometry() {
    const m = this.models;
    this.gpu = {
      flagship: this.createDualGpuModel(m.flagship),
      hangar: this.createDualGpuModel(m.hangar),
      maintenanceArm: this.createDualGpuModel(m.maintenanceArm),
      bridge: this.createDualGpuModel(m.bridge),
      bridgeHoloNode: this.createDualGpuModel(m.bridgeHoloNode),
      pulseTurret: this.createDualGpuModel(m.pulseTurret),
      closeGuard: this.createDualGpuModel(m.closeGuard),
      ciwsTurret: this.createDualGpuModel(m.ciwsTurret),
      vanguard: this.createDualGpuModel(m.vanguard),
      missile: this.createDualGpuModel(m.missile),
      shuttle: this.createDualGpuModel(m.shuttle),

      powerCoreAtrium: this.createDualGpuModel(m.powerCoreAtrium),
      coreRings: m.powerCoreAtrium.rings.map((r) => this.createDualGpuModel(r)),

      energyCorridor: this.createDualGpuModel(m.energyCorridor),
      energyBlock: this.createDualGpuModel(m.energyBlock),
      loaderClamp: this.createDualGpuModel(m.loaderClamp),

      ambientAsteroids: m.ambientAsteroids.map((a) => this.createVoxelGpuMesh(a.opaque)),
      voxelShards: m.voxelShards.map((s) => this.createVoxelGpuMesh(s)),

      shields: {
        flagship: this.createShieldGpuMesh(m.shields.flagship),
        closeGuard: this.createShieldGpuMesh(m.shields.closeGuard),
        vanguard: this.createShieldGpuMesh(m.shields.vanguard),
      },
    };

    // Upload each Voronoi asteroid piece mesh directly onto piece._gpuMesh
    for (const ta of m.targetAsteroids) {
      for (const piece of ta.pieces) {
        piece.gpuMesh = this.createVoxelGpuMesh(piece.mesh);
      }
    }
  }

  destroyFramebuffers() {
    const gl = this.gl;
    if (this.msaaFbo) gl.deleteFramebuffer(this.msaaFbo);
    if (this.msaaColorRB) gl.deleteRenderbuffer(this.msaaColorRB);
    if (this.msaaDepthRB) gl.deleteRenderbuffer(this.msaaDepthRB);
    if (this.resolveFbo) gl.deleteFramebuffer(this.resolveFbo);
    if (this.resolveDepthRB) gl.deleteRenderbuffer(this.resolveDepthRB);
    if (this.sceneTex) gl.deleteTexture(this.sceneTex);
    if (this.bloomFboA) gl.deleteFramebuffer(this.bloomFboA);
    if (this.bloomTexA) gl.deleteTexture(this.bloomTexA);
    if (this.bloomFboB) gl.deleteFramebuffer(this.bloomFboB);
    if (this.bloomTexB) gl.deleteTexture(this.bloomTexB);
    this.msaaFbo = null;
  }

  resize(cssWidth, cssHeight, dpr = 1) {
    // Support up to 3840x2160 per Section 2.12!
    const w = Math.min(3840, Math.max(2, Math.round(cssWidth * dpr)));
    const h = Math.min(2160, Math.max(2, Math.round(cssHeight * dpr)));
    if (w === this.width && h === this.height && this.resolveFbo) return;

    this.width = w;
    this.height = h;
    this.canvas.width = w;
    this.canvas.height = h;

    this.destroyFramebuffers();
    const gl = this.gl;

    const tryBuildFbos = (useFloat, useMsaa) => {
      const internalFmt = useFloat ? gl.RGBA16F : gl.RGBA8;
      const format = gl.RGBA;
      const type = useFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

      const makeTex = (tw, th) => {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, tw, th, 0, format, type, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return tex;
      };

      this.sceneTex = makeTex(w, h);
      this.resolveFbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.resolveFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sceneTex, 0);

      if (!useMsaa) {
        this.resolveDepthRB = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, this.resolveDepthRB);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.resolveDepthRB);
      }

      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        return false;
      }

      if (useMsaa) {
        const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0);
        if (samples < 2) return false;
        this.msaaFbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.msaaFbo);

        this.msaaColorRB = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, this.msaaColorRB);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, internalFmt, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.msaaColorRB);

        this.msaaDepthRB = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, this.msaaDepthRB);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.msaaDepthRB);

        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          return false;
        }
      }

      // Quarter-resolution bloom buffers
      this.bloomW = Math.max(1, w >> 2);
      this.bloomH = Math.max(1, h >> 2);
      this.bloomTexA = makeTex(this.bloomW, this.bloomH);
      this.bloomFboA = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bloomTexA, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false;

      this.bloomTexB = makeTex(this.bloomW, this.bloomH);
      this.bloomFboB = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboB);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bloomTexB, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false;

      this.useMsaa = useMsaa;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return true;
    };

    // Try 4x MSAA RGBA16F -> Non-MSAA RGBA16F -> 4x MSAA RGBA8 -> Non-MSAA RGBA8
    const configs = this.hasFloatFbo
      ? [[true, true], [true, false], [false, true], [false, false]]
      : [[false, true], [false, false]];

    let ok = false;
    for (const [uf, um] of configs) {
      this.destroyFramebuffers();
      if (tryBuildFbos(uf, um)) {
        ok = true;
        break;
      }
    }
    if (!ok) {
      this.destroyFramebuffers();
    }
  }

  // Draw 1 or N instances of a gpuMesh using the shared instanceVBO
  drawVoxelInstanced(gpuMesh, instances) {
    if (!gpuMesh || !instances || instances.length === 0) return;
    const gl = this.gl;
    const count = instances.length;
    if (count > this.maxVoxelInstances) {
      while (count > this.maxVoxelInstances) this.maxVoxelInstances *= 2;
      this.instanceScratch = new Float32Array(this.maxVoxelInstances * 20);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVBO);
      gl.bufferData(gl.ARRAY_BUFFER, this.instanceScratch.byteLength, gl.DYNAMIC_DRAW);
    }

    const buf = this.instanceScratch;
    for (let i = 0; i < count; i++) {
      const inst = instances[i];
      const base = i * 20;
      buf.set(inst.matrix, base);
      const ex = inst.extra;
      buf[base + 16] = ex[0];
      buf[base + 17] = ex[1];
      buf[base + 18] = ex[2];
      buf[base + 19] = ex[3];
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVBO);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, count * 20));

    gl.bindVertexArray(gpuMesh.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, gpuMesh.indexCount, gl.UNSIGNED_INT, 0, count);
  }

  drawVoxelSingle(gpuMesh, matrix, extra) {
    if (!gpuMesh) return;
    this.singleInstanceWrap[0].matrix = matrix;
    this.singleInstanceWrap[0].extra = extra;
    this.drawVoxelInstanced(gpuMesh, this.singleInstanceWrap);
  }

  uploadLightsToUniforms(uMap, pointLights) {
    const gl = this.gl;
    const count = Math.min(16, pointLights.length);
    gl.uniform1i(uMap.uLightCount, count);
    if (count > 0) {
      const posRad = this.lightPosScratch;
      const col = this.lightColScratch;
      for (let i = 0; i < count; i++) {
        const l = pointLights[i];
        posRad[i * 4] = l.pos[0];
        posRad[i * 4 + 1] = l.pos[1];
        posRad[i * 4 + 2] = l.pos[2];
        posRad[i * 4 + 3] = l.radius;
        col[i * 3] = l.color[0];
        col[i * 3 + 1] = l.color[1];
        col[i * 3 + 2] = l.color[2];
      }
      gl.uniform4fv(uMap['uLightPosRad[0]'], posRad.subarray(0, count * 4));
      gl.uniform3fv(uMap['uLightColor[0]'], col.subarray(0, count * 3));
    }
  }

  render(state) {
    const gl = this.gl;
    if (!this.singleInstanceWrap) {
      this.singleInstanceWrap = [{ matrix: mat4Identity(), extra: [1, 0, 0, 0] }];
      this.lightPosScratch = new Float32Array(16 * 4);
      this.lightColScratch = new Float32Array(16 * 3);
      this.projMat = new Float32Array(16);
      this.viewMat = new Float32Array(16);
      this.viewProjMat = new Float32Array(16);
    }

    const w = this.width;
    const h = this.height;
    const aspect = w / Math.max(1, h);
    const cam = state.camera;
    const fovRad = cam.fovDeg * DEG2RAD;

    mat4Perspective(this.projMat, fovRad, aspect, 1.5, 9500.0);
    mat4LookAt(this.viewMat, cam.eye, cam.target, cam.up);
    mat4Multiply(this.viewProjMat, this.projMat, this.viewMat);

    const camForward = norm3(sub3(cam.target, cam.eye));
    let camRight = cross3(camForward, cam.up);
    camRight = norm3(camRight);
    const camUp = cross3(camRight, camForward);

    // Bind main HDR render target
    const targetFbo = this.useMsaa ? this.msaaFbo : this.resolveFbo;
    gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo);
    gl.viewport(0, 0, w, h);
    gl.depthMask(true);
    gl.clearColor(0.012, 0.020, 0.036, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // -----------------------------------------------------------------------
    // Pass 1: Procedural Cosmic Skybox (Exterior scenes)
    // -----------------------------------------------------------------------
    if (cam.sceneMode === 'exterior') {
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.BLEND);
      gl.useProgram(this.skyProg);
      gl.uniform3fv(this.skyU.uCamForward, camForward);
      gl.uniform3fv(this.skyU.uCamRight, camRight);
      gl.uniform3fv(this.skyU.uCamUp, camUp);
      gl.uniform1f(this.skyU.uTanHalfFov, Math.tan(fovRad * 0.5));
      gl.uniform1f(this.skyU.uAspect, aspect);
      gl.uniform3fv(this.skyU.uSunDir, SUN_DIR);
      gl.uniform1f(this.skyU.uTime, state.t);
      gl.bindVertexArray(this.emptyVAO);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // -----------------------------------------------------------------------
    // Pass 2: Opaque 1x1x1 Voxel Architecture & Ships
    // -----------------------------------------------------------------------
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.disable(gl.BLEND);

    gl.useProgram(this.voxelProg);
    gl.uniformMatrix4fv(this.voxelU.uViewProj, false, this.viewProjMat);
    gl.uniform1i(this.voxelU.uInstanced, 1);
    gl.uniform3fv(this.voxelU.uCameraPos, cam.eye);
    gl.uniform3fv(this.voxelU.uSunDir, SUN_DIR);
    gl.uniform1f(this.voxelU.uSunIntensity, state.sunIntensity);
    gl.uniform3fv(this.voxelU.uAmbientColor, state.ambientColor);
    gl.uniform1f(this.voxelU.uTime, state.t);
    gl.uniform1i(this.voxelU.uIsGlassPass, 0);
    this.uploadLightsToUniforms(this.voxelU, state.pointLights);

    const drawSceneVoxels = (passKey) => {
      if (cam.sceneMode === 'core') {
        const cs = state.coreScene;
        gl.uniform1f(this.voxelU.uBeamChargeSegs, 0.0);
        this.drawVoxelSingle(this.gpu.powerCoreAtrium[passKey], cs.atriumMatrix, cs.atriumExtra);
        for (let i = 0; i < 3; i++) {
          this.drawVoxelSingle(
            this.gpu.coreRings[i][passKey],
            cs.ringStates[i].matrix,
            cs.ringStates[i].extra
          );
        }
      } else if (cam.sceneMode === 'corridor') {
        const crs = state.corridorScene;
        gl.uniform1f(this.voxelU.uBeamChargeSegs, 0.0);
        this.drawVoxelSingle(this.gpu.energyCorridor[passKey], crs.corridorMatrix, crs.corridorExtra);
        this.drawVoxelInstanced(this.gpu.energyBlock[passKey], crs.blockInstances);
        this.drawVoxelInstanced(this.gpu.loaderClamp[passKey], crs.clampInstances);
      } else {
        const ex = state.exteriorScene;
        gl.uniform1f(this.voxelU.uBeamChargeSegs, ex.beamChargeSegs);

        // Flagship + Integrated Starboard Through-Hangar + Dorsal Command Bridge
        this.drawVoxelSingle(this.gpu.flagship[passKey], ex.flagshipMatrix, ex.flagshipExtra);
        this.drawVoxelSingle(this.gpu.hangar[passKey], ex.flagshipMatrix, ex.flagshipExtra);
        this.drawVoxelSingle(this.gpu.bridge[passKey], ex.flagshipMatrix, ex.flagshipExtra);

        this.drawVoxelInstanced(this.gpu.pulseTurret[passKey], ex.pulseTurretInstances);
        this.drawVoxelInstanced(this.gpu.maintenanceArm[passKey], ex.maintenanceArmInstances);
        this.drawVoxelInstanced(this.gpu.bridgeHoloNode[passKey], ex.bridgeHoloInstances);

        this.drawVoxelInstanced(this.gpu.closeGuard[passKey], ex.closeGuardInstances);
        this.drawVoxelInstanced(this.gpu.ciwsTurret[passKey], ex.ciwsTurretInstances);
        this.drawVoxelInstanced(this.gpu.vanguard[passKey], ex.vanguardInstances);
        this.drawVoxelInstanced(this.gpu.missile[passKey], ex.missileInstances);
        this.drawVoxelInstanced(this.gpu.shuttle[passKey], ex.shuttleInstances);

        if (passKey === 'opaque') {
          for (let a = 0; a < 3; a++) {
            this.drawVoxelInstanced(this.gpu.ambientAsteroids[a], ex.ambientAsteroidInstances[a]);
          }
          for (const fd of ex.fracturedDraws) {
            this.drawVoxelSingle(fd.piece.gpuMesh, fd.matrix, fd.extra);
          }
          for (let s = 0; s < this.gpu.voxelShards.length; s++) {
            this.drawVoxelInstanced(this.gpu.voxelShards[s], ex.shardInstances[s]);
          }
        }
      }
    };

    drawSceneVoxels('opaque');

    // -----------------------------------------------------------------------
    // Pass 3: Translucent 1x1x1 Voxel Crystal Glass
    // -----------------------------------------------------------------------
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1i(this.voxelU.uIsGlassPass, 1);
    drawSceneVoxels('glass');

    // -----------------------------------------------------------------------
    // Pass 4: Exterior Volumetric Light, Contrails, Space Dust & Fleet Shields
    // -----------------------------------------------------------------------
    if (cam.sceneMode === 'exterior') {
      const ex = state.exteriorScene;

      // 4a. GPU-Wrapped Space Parallax Dust & Light-Reactive Motes
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.dustProg);
      gl.uniformMatrix4fv(this.dustU.uViewProj, false, this.viewProjMat);
      gl.uniform3fv(this.dustU.uCameraPos, cam.eye);
      gl.uniform3fv(this.dustU.uCamRight, camRight);
      gl.uniform3fv(this.dustU.uCamUp, camUp);
      gl.uniform1f(this.dustU.uTravelS, state.travelS);
      gl.uniform1f(this.dustU.uBoost, state.boost);
      this.uploadLightsToUniforms(this.dustU, state.pointLights);
      gl.bindVertexArray(this.dustVAO);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.meta.dustCount);

      // 4b. Vanguard Missile Persistent 3D Contrail Ribbons
      if (ex.missileTrails.length > 0) {
        this.renderMissileRibbons(ex.missileTrails, cam.eye);
      }

      // 4c. Full-Fleet Translucent Energy Shields (back faces then front faces for rich contour overlap!)
      if (ex.shieldDraws.length > 0) {
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(this.shieldProg);
        gl.uniformMatrix4fv(this.shieldU.uViewProj, false, this.viewProjMat);
        gl.uniform3fv(this.shieldU.uCameraPos, cam.eye);
        gl.uniform1f(this.shieldU.uTime, state.t);

        gl.enable(gl.CULL_FACE);
        for (const faceMode of [gl.FRONT, gl.BACK]) {
          gl.cullFace(faceMode);
          for (const sd of ex.shieldDraws) {
            const sm = this.gpu.shields[sd.type];
            gl.bindVertexArray(sm.vao);
            gl.uniformMatrix4fv(this.shieldU.uModel, false, sd.matrix);
            gl.uniform1f(this.shieldU.uOpacity, faceMode === gl.FRONT ? sd.opacity * 0.48 : sd.opacity);
            gl.uniform1f(this.shieldU.uWaveU, sd.waveU);
            gl.drawElements(gl.TRIANGLES, sm.indexCount, gl.UNSIGNED_INT, 0);
          }
        }
        gl.disable(gl.CULL_FACE);
      }

      // 4d. Volumetric Thruster Plumes, Main Beam, Muzzle Orbs, Bolts, CIWS Tracers & Flashes
      this.renderVolumetricEffects(ex, state.t, cam.eye, camRight, camUp);
    }

    // -----------------------------------------------------------------------
    // Pass 5: MSAA Resolve + Quarter-Res HDR Bloom + Hue-Preserving Composite
    // -----------------------------------------------------------------------
    if (this.useMsaa && this.msaaFbo && this.resolveFbo) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msaaFbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.resolveFbo);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    }

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.depthMask(false);
    gl.bindVertexArray(this.emptyVAO);

    if (this.resolveFbo && this.bloomFboA && this.bloomFboB) {
      // Extract HDR highlights
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
      gl.viewport(0, 0, this.bloomW, this.bloomH);
      gl.useProgram(this.bloomExtractProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
      gl.uniform1i(this.bloomExtractU.uHdrTex, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // 2 passes of separable 9-tap Gaussian blur
      gl.useProgram(this.bloomBlurProg);
      gl.uniform1i(this.bloomBlurU.uTex, 0);
      for (let it = 0; it < 2; it++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboB);
        gl.bindTexture(gl.TEXTURE_2D, this.bloomTexA);
        gl.uniform2f(this.bloomBlurU.uTexelStep, 1.0 / this.bloomW, 0.0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
        gl.bindTexture(gl.TEXTURE_2D, this.bloomTexB);
        gl.uniform2f(this.bloomBlurU.uTexelStep, 0.0, 1.0 / this.bloomH);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      // Final Hue-Preserving ACES Tonemapped Composite to Default Framebuffer
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.useProgram(this.compositeProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
      gl.uniform1i(this.compositeU.uSceneTex, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomTexA);
      gl.uniform1i(this.compositeU.uBloomTex, 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    gl.depthMask(true);
    gl.bindVertexArray(null);
  }

  renderMissileRibbons(trails, camPos) {
    const gl = this.gl;
    let vCount = 0;
    const buf = this.ribbonScratch;

    for (const pts of trails) {
      if (pts.length < 2) continue;
      // Build degenerate-linked triangle strip across multiple ribbons
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const pPrev = pts[Math.max(0, i - 1)];
        const pNext = pts[Math.min(pts.length - 1, i + 1)];
        const tx = pNext[0] - pPrev[0];
        const ty = pNext[1] - pPrev[1];
        const tz = pNext[2] - pPrev[2];

        const emitVert = (side, alphaOverride = p[3]) => {
          if (vCount >= this.maxRibbonVerts) return;
          const o = vCount * 9;
          buf[o] = p[0]; buf[o + 1] = p[1]; buf[o + 2] = p[2];
          buf[o + 3] = tx; buf[o + 4] = ty; buf[o + 5] = tz;
          buf[o + 6] = side; buf[o + 7] = alphaOverride; buf[o + 8] = p[4];
          vCount++;
        };

        if (i === 0 && vCount > 0) {
          // Degenerate bridge from previous strip
          const prevO = (vCount - 1) * 9;
          if (vCount + 2 < this.maxRibbonVerts) {
            buf.set(buf.subarray(prevO, prevO + 9), vCount * 9);
            buf[vCount * 9 + 7] = 0.0;
            vCount++;
            emitVert(-1, 0.0);
          }
        }
        emitVert(-1);
        emitVert(1);
      }
    }

    if (vCount < 4) return;
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.ribbonProg);
    gl.uniformMatrix4fv(this.ribbonU.uViewProj, false, this.viewProjMat);
    gl.uniform3fv(this.ribbonU.uCameraPos, camPos);
    gl.bindVertexArray(this.ribbonVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbonVBO);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, vCount * 9));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, vCount);
  }

  renderVolumetricEffects(ex, t, camPos, camRight, camUp) {
    const gl = this.gl;
    let count = 0;
    const buf = this.effectScratch;

    const pushEffect = (sx, sy, sz, rad, exX, eyY, ezZ, mode, intensity, paramY, animT) => {
      if (count >= this.maxEffects) return;
      const o = count * 12;
      buf[o] = sx; buf[o + 1] = sy; buf[o + 2] = sz; buf[o + 3] = rad;
      buf[o + 4] = exX; buf[o + 5] = eyY; buf[o + 6] = ezZ; buf[o + 7] = mode;
      buf[o + 8] = intensity; buf[o + 9] = paramY; buf[o + 10] = animT; buf[o + 11] = 0;
      count++;
    };

    // 1. All Starship, Shuttle & Missile Engine Thruster Plumes
    for (const pl of ex.plumes) {
      const endP = addScaled3(pl.pos, pl.dir, pl.length);
      const mode = pl.colorType === 1 ? 4 : 0;
      pushEffect(
        pl.pos[0], pl.pos[1], pl.pos[2], pl.radius * 1.45,
        endP[0], endP[1], endP[2], mode,
        pl.intensity, 0.5, t
      );
      // Add throat core glare billboard on large Flagship nozzles
      if (pl.radius >= 12) {
        pushEffect(
          pl.pos[0], pl.pos[1], pl.pos[2], pl.radius * 1.55,
          0, 0, 0, 3,
          pl.intensity * 0.95, 0.45, t
        );
      }
    }

    // 2. Flagship Sustained Main Energy Beam + Charge Orb + Shock Rings + Impact Fireball
    if (ex.mainBeam) {
      const mb = ex.mainBeam;
      if (mb.phase === 'charge') {
        pushEffect(
          mb.muzzlePos[0], mb.muzzlePos[1], mb.muzzlePos[2], mb.orbRadius * 1.5,
          0, 0, 0, 3,
          mb.intensity * 1.5, 0.55 + 0.25 * Math.sin(t * 14.0), t
        );
      } else {
        // Wide outer corona + intense inner beam core
        pushEffect(
          mb.startPos[0], mb.startPos[1], mb.startPos[2], mb.haloRadius,
          mb.endPos[0], mb.endPos[1], mb.endPos[2], 1,
          mb.intensity, 1.0, mb.flowTime
        );
        pushEffect(
          mb.startPos[0], mb.startPos[1], mb.startPos[2], mb.coreRadius,
          mb.endPos[0], mb.endPos[1], mb.endPos[2], 1,
          mb.intensity * 1.35, 1.0, mb.flowTime * 1.4
        );
        // Muzzle launch orb & pulsing launch shockwave ring
        const ringPhase = (mb.flowTime * 2.8) % 1.0;
        pushEffect(
          mb.startPos[0], mb.startPos[1], mb.startPos[2], mb.orbRadius * (1.2 + ringPhase * 1.1),
          0, 0, 0, 3,
          mb.intensity * (1.25 - ringPhase * 0.5), 0.35 + ringPhase * 0.5, t
        );
        // Target Asteroid A molten impact blaze & expanding shock ring!
        pushEffect(
          mb.endPos[0], mb.endPos[1], mb.endPos[2], mb.haloRadius * 2.1,
          0, 0, 0, 6,
          mb.intensity * 1.5, 0.4 + ((mb.flowTime * 3.5) % 0.48), t
        );
        pushEffect(
          mb.endPos[0], mb.endPos[1], mb.endPos[2], mb.haloRadius * 1.3,
          0, 0, 0, 3,
          mb.intensity * 1.3, 0.5, t
        );
      }
    }

    // 3. Flagship Pulse Energy Bolts & Close-Guard Rapid CIWS Tracers
    for (const bt of ex.activeBolts) {
      const tailP = addScaled3(bt.pos, bt.dir, -bt.length);
      const mode = bt.colorType === 1 ? 5 : 2;
      pushEffect(
        tailP[0], tailP[1], tailP[2], bt.radius,
        bt.pos[0], bt.pos[1], bt.pos[2], mode,
        bt.intensity, 0.5, t
      );
    }

    // 4. Impact Crater Flashes & Missile Detonation Bursts
    for (const fl of ex.impactFlashes) {
      const mode = fl.colorType === 1 ? 6 : 3;
      pushEffect(
        fl.pos[0], fl.pos[1], fl.pos[2], fl.radius,
        0, 0, 0, mode,
        fl.intensity, 0.68, t
      );
    }

    if (count === 0) return;

    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.effectProg);
    gl.uniformMatrix4fv(this.effectU.uViewProj, false, this.viewProjMat);
    gl.uniform3fv(this.effectU.uCameraPos, camPos);
    gl.uniform3fv(this.effectU.uCamRight, camRight);
    gl.uniform3fv(this.effectU.uCamUp, camUp);

    gl.bindVertexArray(this.effectVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.effectInstVBO);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, count * 12));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
  }

  finish() {
    this.gl.finish();
  }
}
