import {
  TAU,
  clamp,
  lerp,
  mat4Identity,
  mat4Multiply,
  mat4Perspective,
  mat4Ortho,
  mat4LookAt,
  mat4FromTRS,
  hexToRgb,
  mulberry32,
} from './math.js';
import {
  makeBox,
  makeCylinder,
  makeSphere,
  makeTorus,
  makeFoliageCrossMesh,
  makePlane,
} from './geometry.js';
import {
  createProgram,
  SHADOW_VS, SHADOW_FS,
  FOLIAGE_SHADOW_VS, FOLIAGE_SHADOW_FS,
  CEL_VS, CEL_FS,
  OUTLINE_VS, OUTLINE_FS,
  FOLIAGE_VS, FOLIAGE_FS,
  SKY_VS, SKY_FS,
  WATER_VS, WATER_FS,
  RAY_VS, RAY_FS,
  FX_VS, FX_FS,
  GLOBE_VS, GLOBE_FS,
} from './shaders.js';
import { GLOBE_POS, POND_X, POND_Z, POND_WATER_Y } from './world/diorama.js';

export const MOODS = {
  afternoon: {
    sunDir: [-0.52, 0.56, -0.64], // slanting late-autumn afternoon from behind-left-center toward pond!
    sunColor: [1.06, 0.94, 0.78],
    shadowColor: [0.46, 0.45, 0.62], // cool blue-violet anime shadows
    rimColor: [1.0, 0.80, 0.48],
    fogColor: [0.83, 0.88, 0.94],
    zenith: [0.34, 0.60, 0.88],
    midSky: [0.62, 0.80, 0.94],
    horizon: [0.95, 0.88, 0.78],
    skyTint: [0.68, 0.84, 0.96],
    ink: [0.18, 0.12, 0.12],
    rayColor: [1.0, 0.88, 0.62],
    rayOpacity: 0.14,
    cloudAmount: 0.85,
    globeGlow: 0.92,
    lanternBoost: 0.52,
    nightFactor: 0.0,
    duskFactor: 0.0,
    fireflyAlpha: 0.22,
  },
  dusk: {
    sunDir: [-0.72, 0.28, -0.63],
    sunColor: [1.14, 0.66, 0.40],
    shadowColor: [0.32, 0.28, 0.48],
    rimColor: [1.0, 0.58, 0.34],
    fogColor: [0.64, 0.46, 0.54],
    zenith: [0.18, 0.22, 0.44],
    midSky: [0.56, 0.36, 0.48],
    horizon: [0.96, 0.60, 0.38],
    skyTint: [0.85, 0.54, 0.48],
    ink: [0.14, 0.09, 0.13],
    rayColor: [1.0, 0.62, 0.36],
    rayOpacity: 0.18,
    cloudAmount: 0.55,
    globeGlow: 1.38,
    lanternBoost: 1.25,
    nightFactor: 0.35,
    duskFactor: 1.0,
    fireflyAlpha: 0.68,
  },
  night: {
    sunDir: [0.42, 0.70, -0.58], // cool moonlight
    sunColor: [0.52, 0.66, 0.92],
    shadowColor: [0.14, 0.17, 0.30],
    rimColor: [0.46, 0.70, 1.0],
    fogColor: [0.09, 0.13, 0.24],
    zenith: [0.04, 0.07, 0.16],
    midSky: [0.08, 0.13, 0.26],
    horizon: [0.17, 0.22, 0.36],
    skyTint: [0.16, 0.26, 0.46],
    ink: [0.06, 0.05, 0.09],
    rayColor: [0.46, 0.74, 1.0],
    rayOpacity: 0.12,
    cloudAmount: 0.25,
    globeGlow: 1.95,
    lanternBoost: 1.85,
    nightFactor: 1.0,
    duskFactor: 0.0,
    fireflyAlpha: 0.95,
  },
};

function invertMat4(m) {
  const inv = new Float32Array(16);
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
  if (!det) return mat4Identity(inv);
  det = 1.0 / det;
  inv[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  inv[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  inv[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  inv[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  inv[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  inv[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  inv[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  inv[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  inv[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  inv[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  inv[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  inv[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  inv[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  inv[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  inv[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  inv[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return inv;
}

function uploadBatch(gl, b) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const attach = (loc, data, size) => {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  };
  attach(0, b.pos, 3);
  attach(1, b.norm, 3);
  attach(2, b.uv, 2);
  attach(3, b.col, 3);
  attach(4, b.params, 4);

  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, b.idx, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: b.idx.length, tex: b.tex };
}

function uploadDynamicMesh(gl, mesh, color = [1, 1, 1], params = [0.008, 0.2, 0.0, 0.0]) {
  const vCount = mesh.pos.length / 3;
  const col = new Float32Array(vCount * 3);
  const par = new Float32Array(vCount * 4);
  const rgb = typeof color === 'string' ? hexToRgb(color) : color;
  for (let i = 0; i < vCount; i++) {
    if (mesh.col) {
      col[i * 3] = mesh.col[i * 3];
      col[i * 3 + 1] = mesh.col[i * 3 + 1];
      col[i * 3 + 2] = mesh.col[i * 3 + 2];
    } else {
      col[i * 3] = rgb[0]; col[i * 3 + 1] = rgb[1]; col[i * 3 + 2] = rgb[2];
    }
    par[i * 4] = params[0]; par[i * 4 + 1] = params[1]; par[i * 4 + 2] = params[2]; par[i * 4 + 3] = params[3];
  }
  return uploadBatch(gl, {
    tex: 'white',
    pos: new Float32Array(mesh.pos),
    norm: new Float32Array(mesh.norm),
    uv: new Float32Array(mesh.uv),
    col,
    params: par,
    idx: new Uint32Array(mesh.idx),
  });
}

export class DioramaRenderer {
  constructor(gl, textures, batches, waterMeshes, dynamicActors, lanternPositions, foliage) {
    this.gl = gl;
    this.textures = textures;
    this.dynamicActors = dynamicActors;
    this.moodName = 'afternoon';
    this.mood = { ...MOODS.afternoon };
    this.manualGustStart = -999;

    // Pad lantern positions cleanly to 6 uniforms
    const lp = new Float32Array(18);
    for (let i = 0; i < 6; i++) {
      const p = lanternPositions[i] || [0, -100, 0];
      lp[i * 3] = p[0]; lp[i * 3 + 1] = p[1]; lp[i * 3 + 2] = p[2];
    }
    this.lanternFlat = lp;

    // Compile programs
    this.pShadow = createProgram(gl, SHADOW_VS, SHADOW_FS, 'shadow');
    this.pFolShadow = createProgram(gl, FOLIAGE_SHADOW_VS, FOLIAGE_SHADOW_FS, 'folShadow');
    this.pCel = createProgram(gl, CEL_VS, CEL_FS, 'cel');
    this.pOut = createProgram(gl, OUTLINE_VS, OUTLINE_FS, 'outline');
    this.pFol = createProgram(gl, FOLIAGE_VS, FOLIAGE_FS, 'foliage');
    this.pSky = createProgram(gl, SKY_VS, SKY_FS, 'sky');
    this.pWater = createProgram(gl, WATER_VS, WATER_FS, 'water');
    this.pRay = createProgram(gl, RAY_VS, RAY_FS, 'ray');
    this.pFx = createProgram(gl, FX_VS, FX_FS, 'fx');
    this.pGlobe = createProgram(gl, GLOBE_VS, GLOBE_FS, 'globe');

    // Cache static batches
    this.staticBatches = batches.map((b) => uploadBatch(gl, b));
    this.waterBatches = waterMeshes.map((w) => ({
      ...uploadDynamicMesh(gl, w.mesh, [1, 1, 1], [0, 0, 0, 0]),
      alpha: w.alpha,
      mode: w.mode,
      wave: w.wave ? 1 : 0,
    }));

    // Instanced foliage groups
    this.folGroups = [
      this._buildFoliageGroup(foliage.maple, 'foliageMaple'),
      this._buildFoliageGroup(foliage.ginkgo, 'foliageGinkgo'),
      this._buildFoliageGroup(foliage.needles, 'foliageNeedles'),
    ];

    // Shadow framebuffer (2048x2048 depth texture)
    this._initShadowFBO();

    // Fullscreen sky quad
    this.skyVAO = gl.createVertexArray();
    gl.bindVertexArray(this.skyVAO);
    const sb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, sb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    // Reusable dynamic primitive VAOs
    this.dyn = {
      box: uploadDynamicMesh(gl, makeBox(1, 1, 1), '#ffffff', [0.008, 0.25, 0, 0]),
      ring: uploadDynamicMesh(gl, makeTorus(1.0, 0.036, 32, 8), '#d9b15c', [0.007, 0.88, 0.1, 0]),
      sphere: uploadDynamicMesh(gl, makeSphere(1.0, 14, 10), '#ffffff', [0.006, 0.35, 0, 0]),
      sphereHi: uploadDynamicMesh(gl, makeSphere(1.0, 24, 18), '#74c8f5', [0, 0, 0, 0]),
      cyl: uploadDynamicMesh(gl, makeCylinder(1, 1, 1, 10), '#ffffff', [0.007, 0.25, 0, 0]),
      koiBody: uploadDynamicMesh(gl, makeSphere(1.0, 10, 7), '#f05a34', [0.006, 0.55, 0, 0]),
      koiTail: uploadDynamicMesh(gl, makeBox(0.28, 0.16, 0.025), '#fff5e6', [0.004, 0.2, 0, 0]),
      rayQuad: uploadDynamicMesh(gl, makePlane(1, 1, 1, 1), '#ffffff', [0, 0, 0, 0]),
    };

    // Pre-seed deterministic leaf / dust / firefly particles
    const rng = mulberry32(999);
    this.leaves = Array.from({ length: 65 }, (_, i) => ({
      x0: (rng() - 0.5) * 16.5,
      z0: (rng() - 0.5) * 16.5,
      y0: 0.4 + rng() * 8.2,
      speed: 0.32 + rng() * 0.26,
      phase: rng() * TAU,
      isGinkgo: i % 2 === 0,
    }));
    this.dust = Array.from({ length: 38 }, () => ({
      x: -2.0 + rng() * 7.5,
      y: 0.4 + rng() * 6.5,
      z: -3.5 + rng() * 10.5,
      phase: rng() * TAU,
    }));
    this.fireflies = Array.from({ length: 30 }, () => ({
      x: (rng() - 0.5) * 13.0,
      y: 0.35 + rng() * 2.4,
      z: (rng() - 0.5) * 13.0,
      phase: rng() * TAU,
      speed: 0.4 + rng() * 0.45,
    }));

    // Dynamic FX particle buffer (max 360 points)
    this.fxMax = 360;
    this.fxPos = new Float32Array(this.fxMax * 3);
    this.fxColSize = new Float32Array(this.fxMax * 4);
    this.fxVAO = gl.createVertexArray();
    gl.bindVertexArray(this.fxVAO);
    this.fxPosBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fxPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.fxPos.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    this.fxColBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fxColBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.fxColSize.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.ident = mat4Identity();
    this.proj = new Float32Array(16);
    this.view = new Float32Array(16);
    this.vp = new Float32Array(16);
    this.invVP = new Float32Array(16);
    this.lightVP = new Float32Array(16);
  }

  _initShadowFBO() {
    const gl = this.gl;
    this.shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, 2048, 2048, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.shadowFBO = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  _buildFoliageGroup(items, texKey) {
    const gl = this.gl;
    const base = makeFoliageCrossMesh();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const put = (loc, arr, size) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    put(0, base.pos, 3);
    put(1, base.norm, 3);
    put(2, base.uv, 2);

    const posScale = new Float32Array(items.length * 4);
    const rotCol = new Float32Array(items.length * 4);
    items.forEach((it, i) => {
      posScale[i * 4] = it.pos[0];
      posScale[i * 4 + 1] = it.pos[1];
      posScale[i * 4 + 2] = it.pos[2];
      posScale[i * 4 + 3] = it.scale;
      rotCol[i * 4] = it.rot;
      rotCol[i * 4 + 1] = it.col[0];
      rotCol[i * 4 + 2] = it.col[1];
      rotCol[i * 4 + 3] = it.col[2];
    });
    const inst = (loc, data) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(loc, 1);
    };
    inst(4, posScale);
    inst(5, rotCol);

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(base.idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, idxCount: base.idx.length, count: items.length, tex: texKey };
  }

  setMood(name) {
    if (MOODS[name]) this.moodName = name;
  }

  snapMood(name) {
    if (MOODS[name]) {
      this.moodName = name;
      const tgt = MOODS[name];
      for (const k of Object.keys(tgt)) {
        this.mood[k] = Array.isArray(tgt[k]) ? [...tgt[k]] : tgt[k];
      }
    }
  }

  triggerGust(t) {
    this.manualGustStart = t;
  }

  _smoothMood(dt) {
    const tgt = MOODS[this.moodName];
    const k = dt >= 1 ? 1.0 : clamp(dt * 3.0, 0, 1);
    for (const key of Object.keys(tgt)) {
      if (Array.isArray(tgt[key])) {
        this.mood[key] = tgt[key].map((v, i) => lerp(this.mood[key][i], v, k));
      } else {
        this.mood[key] = lerp(this.mood[key], tgt[key], k);
      }
    }
  }

  _computeGust(t) {
    // Periodic natural autumn breeze sweeping in every ~18s + manual gust button
    const cyc = (t % 18.0);
    let g = 0;
    if (cyc > 9.0 && cyc < 14.5) {
      g = Math.sin(((cyc - 9.0) / 5.5) * Math.PI);
    }
    const mg = t - this.manualGustStart;
    if (mg >= 0 && mg < 4.5) {
      g = Math.max(g, Math.sin((mg / 4.5) * Math.PI));
    }
    return clamp(g, 0, 1);
  }

  render(t, dt, camInfo, width, height) {
    const gl = this.gl;
    this._smoothMood(dt);
    const m = this.mood;
    const gust = this._computeGust(t);
    const cloudOffset = t * 0.16;

    // Periodic armillary planar alignment pulse every ~12s!
    const alignWave = Math.pow(Math.max(0, Math.cos(t * (TAU / 12.0))), 26.0);
    const globePulse = alignWave;

    // Camera matrices (adapt FOV gently for tall portrait/mobile screens so diorama never clips!)
    const aspect = width / Math.max(1, height);
    const effFov = aspect < 1.0 ? Math.min(76, camInfo.fov * Math.pow(1.0 / aspect, 0.52)) : camInfo.fov;
    mat4Perspective((effFov * Math.PI) / 180, aspect, 0.25, 110.0, this.proj);
    mat4LookAt(camInfo.eye, camInfo.target, [0, 1, 0], this.view);
    mat4Multiply(this.proj, this.view, this.vp);
    this.invVP = invertMat4(this.vp);

    // Directional Sun/Moon light VP for crisp diorama shadow map
    const sLen = Math.hypot(m.sunDir[0], m.sunDir[1], m.sunDir[2]) || 1;
    const sDir = [m.sunDir[0] / sLen, m.sunDir[1] / sLen, m.sunDir[2] / sLen];
    const lightEye = [sDir[0] * 26, sDir[1] * 26 + 2.0, sDir[2] * 26];
    const lView = mat4LookAt(lightEye, [0, 0.5, 0], [0, 1, 0]);
    const lProj = mat4Ortho(-14.5, 14.5, -14.5, 14.5, 2.0, 56.0);
    mat4Multiply(lProj, lView, this.lightVP);

    // Collect dynamic transforms (animated actors!)
    const dynDraws = this._collectDynamicActors(t, gust, camInfo.eye, globePulse);

    // -----------------------------------------------------------------------
    // PASS 1: Shadow Depth Pass
    // -----------------------------------------------------------------------
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
    gl.viewport(0, 0, 2048, 2048);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);

    gl.useProgram(this.pShadow);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.pShadow, 'uLightVP'), false, this.lightVP);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.pShadow, 'uModel'), false, this.ident);
    for (const b of this.staticBatches) {
      gl.bindVertexArray(b.vao);
      gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_INT, 0);
    }
    for (const d of dynDraws) {
      gl.uniformMatrix4fv(gl.getUniformLocation(this.pShadow, 'uModel'), false, d.mat);
      gl.bindVertexArray(d.mesh.vao);
      gl.drawElements(gl.TRIANGLES, d.mesh.count, gl.UNSIGNED_INT, 0);
    }
    // Instanced foliage casts gorgeous dappled shadows across courtyard & tatami!
    gl.useProgram(this.pFolShadow);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.pFolShadow, 'uLightVP'), false, this.lightVP);
    gl.uniform1f(gl.getUniformLocation(this.pFolShadow, 'uTime'), t);
    gl.uniform1f(gl.getUniformLocation(this.pFolShadow, 'uGust'), gust);
    gl.activeTexture(gl.TEXTURE0);
    for (const fg of this.folGroups) {
      gl.bindTexture(gl.TEXTURE_2D, this.textures[fg.tex]);
      gl.uniform1i(gl.getUniformLocation(this.pFolShadow, 'uTex'), 0);
      gl.bindVertexArray(fg.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, fg.idxCount, gl.UNSIGNED_INT, 0, fg.count);
    }

    // -----------------------------------------------------------------------
    // PASS 2: Main Canvas Render
    // -----------------------------------------------------------------------
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.clearColor(m.horizon[0], m.horizon[1], m.horizon[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 2a. Sky Dome
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(this.pSky);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.pSky, 'uInvVP'), false, this.invVP);
    gl.uniform3fv(gl.getUniformLocation(this.pSky, 'uSunDir'), sDir);
    gl.uniform3fv(gl.getUniformLocation(this.pSky, 'uZenith'), m.zenith);
    gl.uniform3fv(gl.getUniformLocation(this.pSky, 'uMidSky'), m.midSky);
    gl.uniform3fv(gl.getUniformLocation(this.pSky, 'uHorizon'), m.horizon);
    gl.uniform1f(gl.getUniformLocation(this.pSky, 'uTime'), t);
    gl.uniform1f(gl.getUniformLocation(this.pSky, 'uNightFactor'), m.nightFactor);
    gl.uniform1f(gl.getUniformLocation(this.pSky, 'uDuskFactor'), m.duskFactor);
    gl.bindVertexArray(this.skyVAO);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // 2b. Opaque Cel-Shaded World Geometry
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    gl.useProgram(this.pCel);
    const u = (name) => gl.getUniformLocation(this.pCel, name);
    gl.uniformMatrix4fv(u('uVP'), false, this.vp);
    gl.uniformMatrix4fv(u('uLightVP'), false, this.lightVP);
    gl.uniform3fv(u('uCamPos'), camInfo.eye);
    gl.uniform3fv(u('uSunDir'), sDir);
    gl.uniform3fv(u('uSunColor'), m.sunColor);
    gl.uniform3fv(u('uShadowColor'), m.shadowColor);
    gl.uniform3fv(u('uRimColor'), m.rimColor);
    gl.uniform3fv(u('uFogColor'), m.fogColor);
    gl.uniform1f(u('uTime'), t);
    gl.uniform1f(u('uCloudOffset'), cloudOffset);
    gl.uniform1f(u('uCloudAmount'), m.cloudAmount);
    gl.uniform1f(u('uGlobeGlow'), m.globeGlow);
    gl.uniform3fv(u('uGlobePos'), GLOBE_POS);
    gl.uniform1f(u('uGlobePulse'), globePulse);
    gl.uniform1f(u('uLanternBoost'), m.lanternBoost);
    gl.uniform1f(u('uNightFactor'), m.nightFactor);
    gl.uniform3fv(u('uLanterns'), this.lanternFlat);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.uniform1i(u('uShadowMap'), 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(u('uTex'), 0);

    gl.uniformMatrix4fv(u('uModel'), false, this.ident);
    for (const b of this.staticBatches) {
      gl.bindTexture(gl.TEXTURE_2D, this.textures[b.tex] || this.textures.white);
      gl.bindVertexArray(b.vao);
      gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_INT, 0);
    }
    // Dynamic props (using tint embedded via color attribute? No, quick per-object draw with flat white tex!)
    // Actually swap vertex attrib 3 constant for dynamic tinting!
    gl.bindTexture(gl.TEXTURE_2D, this.textures.white);
    for (const d of dynDraws) {
      gl.uniformMatrix4fv(u('uModel'), false, d.mat);
      gl.bindVertexArray(d.mesh.vao);
      if (d.color) {
        gl.disableVertexAttribArray(3);
        gl.vertexAttrib3f(3, d.color[0], d.color[1], d.color[2]);
      }
      if (d.emissive !== undefined) {
        gl.disableVertexAttribArray(4);
        gl.vertexAttrib4f(4, d.outline ?? 0.008, d.spec ?? 0.35, d.emissive, 0);
      }
      gl.drawElements(gl.TRIANGLES, d.mesh.count, gl.UNSIGNED_INT, 0);
      if (d.color) gl.enableVertexAttribArray(3);
      if (d.emissive !== undefined) gl.enableVertexAttribArray(4);
    }

    // 2c. Swirling luminous Stargazing Globe sphere!
    gl.useProgram(this.pGlobe);
    const gMat = mat4FromTRS(GLOBE_POS, [0, t * 0.28, 0.14], 0.28 + globePulse * 0.03);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.pGlobe, 'uVP'), false, this.vp);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.pGlobe, 'uModel'), false, gMat);
    gl.uniform3fv(gl.getUniformLocation(this.pGlobe, 'uCamPos'), camInfo.eye);
    gl.uniform1f(gl.getUniformLocation(this.pGlobe, 'uTime'), t);
    gl.uniform1f(gl.getUniformLocation(this.pGlobe, 'uPulse'), globePulse);
    gl.uniform1f(gl.getUniformLocation(this.pGlobe, 'uNightFactor'), m.nightFactor);
    gl.bindVertexArray(this.dyn.sphereHi.vao);
    gl.drawElements(gl.TRIANGLES, this.dyn.sphereHi.count, gl.UNSIGNED_INT, 0);

    // 2d. Backface Inverted-Hull Crisp Anime Ink Outlines!
    gl.cullFace(gl.FRONT);
    gl.useProgram(this.pOut);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.pOut, 'uVP'), false, this.vp);
    gl.uniform3fv(gl.getUniformLocation(this.pOut, 'uCamPos'), camInfo.eye);
    gl.uniform3fv(gl.getUniformLocation(this.pOut, 'uInkColor'), m.ink);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.pOut, 'uModel'), false, this.ident);
    for (const b of this.staticBatches) {
      if (b.tex === 'moss' || b.tex === 'soil' || b.tex === 'sand') continue;
      gl.bindVertexArray(b.vao);
      gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_INT, 0);
    }
    gl.cullFace(gl.BACK);

    // 2e. Instanced Anime Foliage Clusters (double-sided for luscious lush canopies)
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.pFol);
    const uf = (n) => gl.getUniformLocation(this.pFol, n);
    gl.uniformMatrix4fv(uf('uVP'), false, this.vp);
    gl.uniformMatrix4fv(uf('uLightVP'), false, this.lightVP);
    gl.uniform1f(uf('uTime'), t);
    gl.uniform1f(uf('uGust'), gust);
    gl.uniform3fv(uf('uCamPos'), camInfo.eye);
    gl.uniform3fv(uf('uSunDir'), sDir);
    gl.uniform3fv(uf('uSunColor'), m.sunColor);
    gl.uniform3fv(uf('uShadowColor'), m.shadowColor);
    gl.uniform3fv(uf('uFogColor'), m.fogColor);
    gl.uniform1f(uf('uCloudOffset'), cloudOffset);
    gl.uniform1f(uf('uCloudAmount'), m.cloudAmount);
    gl.uniform1f(uf('uNightFactor'), m.nightFactor);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(uf('uTex'), 0);
    for (const fg of this.folGroups) {
      gl.bindTexture(gl.TEXTURE_2D, this.textures[fg.tex]);
      gl.bindVertexArray(fg.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, fg.idxCount, gl.UNSIGNED_INT, 0, fg.count);
    }

    // 2f. Transparent Jelly-Blue Water, Cutaway Glass Wall, Stream, Waterfall & Shoji Glass
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(this.pWater);
    const uw = (n) => gl.getUniformLocation(this.pWater, n);
    gl.uniformMatrix4fv(uw('uVP'), false, this.vp);
    gl.uniformMatrix4fv(uw('uModel'), false, this.ident);
    gl.uniform3fv(uw('uCamPos'), camInfo.eye);
    gl.uniform3fv(uw('uSunDir'), sDir);
    gl.uniform3fv(uw('uSkyTint'), m.skyTint);
    gl.uniform1f(uw('uTime'), t);
    gl.uniform1f(uw('uGust'), gust);
    gl.uniform1f(uw('uNightFactor'), m.nightFactor);
    for (const wb of this.waterBatches) {
      gl.uniform1f(uw('uAlpha'), wb.alpha);
      gl.uniform1f(uw('uMode'), wb.mode);
      gl.uniform1i(uw('uIsWave'), wb.wave);
      gl.bindVertexArray(wb.vao);
      gl.drawElements(gl.TRIANGLES, wb.count, gl.UNSIGNED_INT, 0);
    }

    // 2g. Slanting Volumetric Anime God Rays (avoid crossing studio front!) + Skylight Beam onto Globe!
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(this.pRay);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.pRay, 'uVP'), false, this.vp);
    gl.uniform3fv(gl.getUniformLocation(this.pRay, 'uColor'), m.rayColor);
    gl.uniform1f(gl.getUniformLocation(this.pRay, 'uTime'), t);
    const cloudFade = 1.0 - clamp((Math.sin(cloudOffset) * 0.5 + 0.5 - 0.55) * 2.0, 0, 1) * m.cloudAmount * 0.7;
    const rays = [
      // behind ginkgo canopy falling across moss courtyard & pond
      { pos: [0.1, 4.4, 1.2], rot: [0.68, 0.45, -0.32], scale: [2.2, 1.0, 11.2], op: m.rayOpacity * cloudFade },
      { pos: [2.2, 4.6, 2.0], rot: [0.68, 0.45, -0.32], scale: [1.8, 1.0, 10.6], op: m.rayOpacity * 0.85 * cloudFade },
      // skylight golden-blue shaft falling directly onto the stargazing globe!
      { pos: [GLOBE_POS[0], GLOBE_POS[1] + 1.55, GLOBE_POS[2]], rot: [1.28, 0.0, 0.08], scale: [1.18, 1.0, 3.8], op: (0.14 + globePulse * 0.14) * (1.0 - m.nightFactor * 0.4) },
    ];
    gl.bindVertexArray(this.dyn.rayQuad.vao);
    for (const r of rays) {
      gl.uniform1f(gl.getUniformLocation(this.pRay, 'uOpacity'), r.op);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.pRay, 'uModel'), false, mat4FromTRS(r.pos, r.rot, r.scale));
      gl.drawElements(gl.TRIANGLES, this.dyn.rayQuad.count, gl.UNSIGNED_INT, 0);
    }

    // 2h. Soft Particle FX (falling maple/ginkgo leaves, dust motes, steam, smoke, globe alignment ring, fireflies)
    this._renderParticles(t, gust, globePulse, m);

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
  }

  _collectDynamicActors(t, gust, camEye, globePulse) {
    const out = [];
    const da = this.dynamicActors;
    const push = (mesh, pos, rot, scale, color, emissive = 0, spec = 0.35, outline = 0.008) => {
      out.push({ mesh, mat: mat4FromTRS(pos, rot, scale), color, emissive, spec, outline });
    };

    // 1. Armillary Sphere nested brass rings + 3 orbiting celestial bodies!
    const gp = da.globe.pos;
    // Periodically align smoothly at t = 12*k!
    const alignS = 1.0 - globePulse;
    const ringRates = [
      [0.35 * alignS + 0.0, t * (TAU / 12.0), 0.18 * alignS],
      [t * (TAU / 12.0) * 1.0, 0.72 * alignS, -0.25 * alignS],
      [Math.PI * 0.5 + Math.sin(t * 0.38) * 0.55 * alignS, t * 0.42, 0.45 * alignS],
    ];
    [0.44, 0.54, 0.63].forEach((R, idx) => {
      push(this.dyn.ring, gp, ringRates[idx], R, hexToRgb('#dfb458'), 0.12 + globePulse * 0.35, 0.9);
    });
    // 3 orbiting mini stars / moons
    for (let i = 0; i < 3; i++) {
      const a = t * (0.9 + i * 0.35) + i * 2.1;
      const rr = 0.46 + i * 0.09;
      push(
        this.dyn.sphere,
        [gp[0] + Math.cos(a) * rr, gp[1] + Math.sin(a * 0.8 + i) * 0.22, gp[2] + Math.sin(a) * rr],
        [0, 0, 0],
        0.036 + i * 0.008,
        i === 0 ? [0.75, 0.94, 1.0] : [1.0, 0.88, 0.56],
        0.92
      );
    }

    // 2. Ceiling fan rotating slowly
    if (da.ceilingFan) {
      const cf = da.ceilingFan.pos;
      push(this.dyn.cyl, [cf[0], cf[1] + 0.12, cf[2]], [0, 0, 0], [0.035, 0.24, 0.035], hexToRgb('#4f3524'));
      for (let b = 0; b < 4; b++) {
        const a = t * 1.15 + (b * Math.PI) / 2;
        push(this.dyn.box, [cf[0] + Math.cos(a) * 0.42, cf[1], cf[2] + Math.sin(a) * 0.42], [0, -a, 0], [0.72, 0.025, 0.14], hexToRgb('#7d5232'));
      }
    }

    // 3. Pendulum wall clock swinging gently
    if (da.pendulum) {
      const pd = da.pendulum.pos;
      const swing = Math.sin(t * 2.8) * 0.28;
      push(this.dyn.box, [pd[0] + Math.sin(swing) * 0.12, pd[1] - Math.cos(swing) * 0.12, pd[2]], [0, 0, swing], [0.018, 0.22, 0.018], hexToRgb('#d4ab52'), 0.1, 0.85);
      push(this.dyn.sphere, [pd[0] + Math.sin(swing) * 0.22, pd[1] - Math.cos(swing) * 0.22, pd[2]], [0, 0, 0], 0.042, hexToRgb('#e6be56'), 0.15, 0.9);
    }

    // 4. Hanging planet mobile slowly turning under beams
    if (da.planetMobile) {
      const pm = da.planetMobile.pos;
      const baseA = t * 0.42;
      push(this.dyn.box, pm, [0, baseA, 0], [0.85, 0.018, 0.018], hexToRgb('#5c422c'));
      [[0.38, '#e8b658', 0.055], [-0.36, '#5c9ec8', 0.068], [0.16, '#cc6248', 0.045]].forEach(([off, col, r], i) => {
        const px = pm[0] + Math.cos(baseA) * off;
        const pz = pm[2] - Math.sin(baseA) * off;
        push(this.dyn.sphere, [px, pm[1] - 0.18 - i * 0.06, pz], [0, 0, 0], r, hexToRgb(col), 0.18, 0.5);
      });
    }

    // 5. Shishi-odoshi bamboo rocker (`竹筒水器`) — fills slowly, clacks down, bounces back!
    if (da.shishiOdoshi) {
      const sp = da.shishiOdoshi.pivot;
      const cyc = (t % 7.5);
      let tilt = 0.22; // resting up while filling
      if (cyc > 5.8 && cyc < 6.45) tilt = lerp(0.22, -0.58, (cyc - 5.8) / 0.65);
      else if (cyc >= 6.45 && cyc < 7.0) tilt = lerp(-0.58, 0.22, (cyc - 6.45) / 0.55);
      push(this.dyn.cyl, sp, [tilt, 0, Math.PI * 0.5], [0.052, 0.72, 0.052], hexToRgb('#84a658'));
    }

    // 6. Paper Chochin lanterns & Shide & Ema & Dried Flowers & Persimmon strings & Wind chime swaying sequentially in gusts!
    const swayAt = (x, phase, amp = 0.18) => {
      const gWave = gust * Math.sin(t * 4.5 - x * 0.65 + phase) * 0.34;
      return Math.sin(t * 1.45 + phase) * amp * 0.4 + gWave;
    };
    if (da.chochins) {
      da.chochins.forEach((c) => {
        const sw = swayAt(c.pos[0], c.phase, 0.12);
        push(this.dyn.cyl, [c.pos[0] + sw * 0.04, c.pos[1] + 0.08, c.pos[2]], [sw * 0.5, 0, sw], [0.012, 0.22, 0.012], hexToRgb('#3b2c26'), 0, 0.05, 0);
        push(this.dyn.sphere, [c.pos[0] + sw * 0.12, c.pos[1] - 0.08, c.pos[2]], [sw * 0.6, 0, sw], [0.14, 0.18, 0.14], hexToRgb(c.color), 0.52, 0.1);
        push(this.dyn.cyl, [c.pos[0] + sw * 0.10, c.pos[1] + 0.08, c.pos[2]], [sw * 0.6, 0, sw], [0.065, 0.035, 0.065], hexToRgb('#332520'));
        push(this.dyn.cyl, [c.pos[0] + sw * 0.14, c.pos[1] - 0.24, c.pos[2]], [sw * 0.6, 0, sw], [0.065, 0.035, 0.065], hexToRgb('#332520'));
      });
    }
    if (da.shide) {
      da.shide.forEach((s) => {
        const sw = swayAt(s.pos[0], s.phase, 0.24);
        push(this.dyn.box, [s.pos[0], s.pos[1], s.pos[2]], [sw * 0.8, 0, sw], [0.09 * s.scale, 0.26 * s.scale, 0.02], [0.97, 0.95, 0.9], 0.05, 0.0);
      });
    }
    if (da.emas) {
      da.emas.forEach((e) => {
        const sw = swayAt(e.pos[0], e.phase, 0.10);
        push(this.dyn.box, e.pos, [sw, 0, sw * 0.4], [0.18, 0.13, 0.024], hexToRgb('#e4c287'));
      });
    }
    if (da.persimmonStrings) {
      da.persimmonStrings.forEach((ps) => {
        const sw = swayAt(ps.pos[0], ps.phase, 0.14);
        for (let k = 0; k < 4; k++) {
          push(this.dyn.sphere, [ps.pos[0] + sw * (0.04 * k), ps.pos[1] - 0.14 * k, ps.pos[2]], [0, 0, 0], [0.055, 0.046, 0.055], hexToRgb('#e87228'), 0.08);
        }
      });
    }
    if (da.driedFlowers) {
      da.driedFlowers.forEach((df, i) => {
        const sw = swayAt(df[0], i * 0.9, 0.12);
        push(this.dyn.cyl, [df[0] + sw * 0.06, df[1] - 0.1, df[2]], [Math.PI, 0, sw], [0.09, 0.34, 0.02], hexToRgb(i === 1 ? '#b8725a' : '#8d6e84'));
      });
    }
    if (da.windChime) {
      const wc = da.windChime.pos;
      const sw = swayAt(wc[0], 0.3, 0.25);
      push(this.dyn.sphere, wc, [0, 0, 0], 0.075, [0.76, 0.90, 0.98], 0.2, 0.9);
      push(this.dyn.box, [wc[0] + sw * 0.18, wc[1] - 0.24, wc[2]], [sw * 0.5, 0, sw * 1.4], [0.045, 0.18, 0.01], [0.94, 0.56, 0.48]);
    }
    if (da.liftedSketch) {
      const ls = da.liftedSketch;
      const lift = gust * 0.28 + Math.sin(t * 2.1) * 0.02;
      push(this.dyn.box, [ls.pos[0], ls.pos[1] + lift * 0.25, ls.pos[2]], [lift * 1.2, ls.rotY, lift * 0.8], [0.36, 0.014, 0.26], [0.98, 0.95, 0.88]);
    }

    // 7. Pinwheels spinning sequentially in wave during gusts!
    if (da.pinwheels) {
      da.pinwheels.forEach((pw) => {
        const waveOn = clamp(gust * 1.5 - pw.phase * 0.35 + 0.18 * Math.sin(t * 0.8 + pw.index), 0, 1.5);
        const angle = t * (0.45 + waveOn * 5.2) + pw.phase;
        const c = hexToRgb(pw.color);
        for (let b = 0; b < 4; b++) {
          const a = angle + b * Math.PI * 0.5;
          push(this.dyn.box, [pw.pos[0] + Math.cos(a) * 0.06, pw.pos[1] + Math.sin(a) * 0.06, pw.pos[2]], [0, 0, a + 0.35], [0.11, 0.045, 0.012], c);
        }
      });
    }

    // 8. Swimming Koi in tart pond (scatter subtly if camera pushes very close!)
    if (da.koi) {
      const camToPond = Math.hypot(camEye[0] - POND_X, camEye[1] - 0.5, camEye[2] - POND_Z);
      const scatter = camToPond < 5.0 ? 1.0 : 0.0;
      da.koi.forEach((k) => {
        const ang = t * k.speed + k.phase;
        const rr = k.r + scatter * 0.45;
        let x = POND_X + Math.cos(ang) * rr;
        let z = POND_Z + Math.sin(ang) * rr;
        if (z > 8.65) z = 8.65 - (z - 8.65) * 0.6; // stay inside glass cutaway!
        const dir = k.speed > 0 ? -ang + Math.PI * 0.5 : -ang - Math.PI * 0.5;
        const wag = Math.sin(t * 6.5 + k.phase) * 0.25;
        push(this.dyn.koiBody, [x, k.y, z], [0, dir, 0], [0.10, 0.08, 0.24], hexToRgb(k.color), 0.05, 0.5);
        push(this.dyn.koiTail, [x - Math.sin(dir) * 0.25, k.y, z - Math.cos(dir) * 0.25], [0, dir + wag, 0], [0.45, 0.72, 1.0], hexToRgb(k.spot), 0.05, 0.2);
      });
    }
    // Goldfish in ceramic vat
    if (da.goldfishVat) {
      const gv = da.goldfishVat;
      for (let i = 0; i < 3; i++) {
        const a = t * (0.9 + i * 0.2) + i * 2.1;
        const x = gv.pos[0] + Math.cos(a) * gv.r;
        const z = gv.pos[2] + Math.sin(a) * gv.r;
        push(this.dyn.sphere, [x, gv.pos[1], z], [0, -a, 0], [0.032, 0.025, 0.068], i === 1 ? [1.0, 0.75, 0.2] : [0.95, 0.35, 0.22]);
      }
    }
    // Small basking Turtle on lime slice!
    if (da.turtle) {
      const tp = da.turtle.home;
      push(this.dyn.sphere, tp, [0, 0.6, 0], [0.13, 0.075, 0.16], hexToRgb('#547a42'), 0, 0.45);
      push(this.dyn.sphere, [tp[0] + 0.11, tp[1] + 0.02, tp[2] + 0.12], [0, 0, 0], 0.05, hexToRgb('#6c9452'));
    }
    // Red Dragonflies hovering over pond
    if (da.dragonflies) {
      da.dragonflies.forEach((df) => {
        const a = t * df.speed + df.phase;
        const x = df.center[0] + Math.cos(a) * df.r;
        const z = df.center[2] + Math.sin(a * 1.4) * df.r * 0.7;
        const y = df.center[1] + Math.sin(t * 2.5 + df.phase) * 0.12;
        push(this.dyn.box, [x, y, z], [0, -a, 0], [0.035, 0.028, 0.16], [0.88, 0.22, 0.2], 0.15);
        push(this.dyn.box, [x, y + 0.018, z], [0, -a, 0], [0.22, 0.01, 0.04], [0.92, 0.96, 1.0], 0.2);
      });
    }

    // 9. Living Cat on cushion (stretches/glances up when camera gets close!)
    if (da.cat) {
      const c = da.cat.cushion;
      const distCam = Math.hypot(camEye[0] - c[0], camEye[1] - c[1], camEye[2] - c[2]);
      const lookUp = distCam < 5.5 ? 0.35 : 0.0;
      const breath = 1.0 + Math.sin(t * 2.2) * 0.04;
      push(this.dyn.sphere, c, [0, 0.4, 0], [0.16 * breath, 0.12 * breath, 0.20], hexToRgb('#e8a85c'));
      push(this.dyn.sphere, [c[0] + 0.08, c[1] + 0.11 + lookUp * 0.05, c[2] + 0.12], [-lookUp, 0.4, 0], 0.095, hexToRgb('#f0ba74'));
      // cute cat ears
      push(this.dyn.box, [c[0] + 0.04, c[1] + 0.19 + lookUp * 0.05, c[2] + 0.15], [0, 0.4, 0.25], [0.04, 0.06, 0.03], hexToRgb('#d87838'));
      push(this.dyn.box, [c[0] + 0.13, c[1] + 0.19 + lookUp * 0.05, c[2] + 0.11], [0, 0.4, -0.25], [0.04, 0.06, 0.03], hexToRgb('#4f3b32'));
    }

    // 10. White Fox appearing under Inari mini torii (hides behind torii when camera gets close!)
    if (da.whiteFox) {
      const wf = da.whiteFox;
      const camD = Math.hypot(camEye[0] - wf.home[0], camEye[1] - wf.home[1], camEye[2] - wf.home[2]);
      const vis = camD < 4.4 ? 1.0 : (Math.sin(t * 0.25) > -0.3 ? 0.0 : 1.0);
      const pos = [lerp(wf.home[0], wf.hidePos[0], vis), wf.home[1] + 0.22, lerp(wf.home[2], wf.hidePos[2], vis)];
      push(this.dyn.sphere, pos, [0, -0.5, 0], [0.12, 0.18, 0.16], [0.97, 0.95, 0.92]);
      push(this.dyn.box, [pos[0] - 0.02, pos[1] + 0.14, pos[2] + 0.04], [0, -0.5, 0], [0.15, 0.04, 0.15], [0.85, 0.22, 0.2]);
      push(this.dyn.sphere, [pos[0] - 0.05, pos[1] + 0.24, pos[2] + 0.06], [0, -0.5, 0], 0.09, [0.98, 0.96, 0.92]);
      push(this.dyn.box, [pos[0] - 0.09, pos[1] + 0.33, pos[2] + 0.07], [0, -0.5, 0.2], [0.035, 0.07, 0.03], [0.98, 0.96, 0.92]);
      push(this.dyn.box, [pos[0] - 0.01, pos[1] + 0.33, pos[2] + 0.04], [0, -0.5, -0.2], [0.035, 0.07, 0.03], [0.98, 0.96, 0.92]);
      push(this.dyn.sphere, [pos[0] + 0.08, pos[1] + 0.08, pos[2] - 0.14], [0.4, -0.5, 0], [0.07, 0.16, 0.07], [0.97, 0.95, 0.92]);
    }

    // 11. Sparrows perched/fluttering + gliding autumn crow across sky!
    if (da.sparrows) {
      da.sparrows.forEach((sp, i) => {
        const fly = gust > 0.35 ? 1.0 : 0.0;
        const hop = Math.abs(Math.sin(t * 3.8 + i)) * 0.03;
        const p = [
          sp.perch[0] + fly * Math.sin(t * 1.8 + i) * 1.6,
          sp.perch[1] + hop + fly * (1.2 + Math.sin(t * 3.0 + i) * 0.4),
          sp.perch[2] + fly * Math.cos(t * 1.5 + i) * 1.2,
        ];
        push(this.dyn.sphere, p, [0, 0.5, 0], [0.06, 0.055, 0.085], hexToRgb('#8a684a'));
      });
    }
    // Single crow gliding high over the shrine!
    const crowA = t * 0.22;
    const flap = Math.sin(t * 4.8) * 0.4;
    const cx = Math.cos(crowA) * 10.5, cz = Math.sin(crowA) * 8.5 - 2.0, cy = 8.4 + Math.sin(t * 0.7) * 0.6;
    push(this.dyn.sphere, [cx, cy, cz], [0, -crowA, 0], [0.08, 0.07, 0.18], [0.16, 0.16, 0.22]);
    push(this.dyn.box, [cx + 0.18, cy + 0.02, cz], [0, -crowA, flap], [0.34, 0.02, 0.12], [0.16, 0.16, 0.22]);
    push(this.dyn.box, [cx - 0.18, cy + 0.02, cz], [0, -crowA, -flap], [0.34, 0.02, 0.12], [0.16, 0.16, 0.22]);

    return out;
  }

  _renderParticles(t, gust, globePulse, m) {
    const gl = this.gl;
    let n = 0;
    const add = (x, y, z, r, g, b, sz) => {
      if (n >= this.fxMax) return;
      this.fxPos[n * 3] = x; this.fxPos[n * 3 + 1] = y; this.fxPos[n * 3 + 2] = z;
      this.fxColSize[n * 4] = r; this.fxColSize[n * 4 + 1] = g; this.fxColSize[n * 4 + 2] = b; this.fxColSize[n * 4 + 3] = sz;
      n++;
    };

    // 1. Falling Maple (spinning) & Ginkgo (fluttering) leaves!
    for (const lf of this.leaves) {
      const fall = ((t * lf.speed + lf.phase) % 8.6);
      const y = 8.6 - fall;
      const driftX = (lf.isGinkgo ? Math.sin(t * 2.2 + lf.phase) * 0.55 : Math.cos(t * 1.4 + lf.phase) * 0.35) - gust * fall * 0.65;
      const driftZ = Math.sin(t * 1.1 + lf.phase) * 0.25;
      const x = ((lf.x0 + driftX + 27) % 18) - 9;
      const z = ((lf.z0 + driftZ + 27) % 18) - 9;
      if (lf.isGinkgo) add(x, y, z, 0.96, 0.78, 0.22, 0.16);
      else add(x, y, z, 0.88, 0.28, 0.18, 0.18);
    }

    // 2. Dust motes sparkling gently inside god rays!
    for (const d of this.dust) {
      const x = d.x + Math.sin(t * 0.4 + d.phase) * 0.45;
      const y = d.y + Math.cos(t * 0.3 + d.phase) * 0.32;
      const z = d.z + Math.sin(t * 0.35 - d.phase) * 0.35;
      add(x, y, z, 1.0, 0.93, 0.74, 0.085);
    }

    // 3. Steam puffs rising from teacup & iron kettle!
    if (this.dynamicActors.steamSources) {
      this.dynamicActors.steamSources.forEach((src, si) => {
        for (let k = 0; k < 5; k++) {
          const p = (t * 0.45 + k * 0.2 + si * 0.37) % 1.0;
          add(
            src[0] + Math.sin(t * 1.5 + k) * 0.05 - gust * p * 0.25,
            src[1] + p * 0.55,
            src[2] + Math.cos(t * 1.2 + k) * 0.04,
            0.96, 0.95, 0.92,
            0.09 + p * 0.14
          );
        }
      });
    }

    // 4. Wispy smoke curling from roasted sweet-potato leaf pile (slants in wind gust!)
    if (this.dynamicActors.smokeSource) {
      const sm = this.dynamicActors.smokeSource;
      for (let k = 0; k < 10; k++) {
        const p = (t * 0.28 + k * 0.1) % 1.0;
        add(
          sm[0] + Math.sin(t * 1.1 + k) * 0.14 - gust * p * 1.35,
          sm[1] + p * 2.2,
          sm[2] + Math.cos(t * 0.9 + k) * 0.12,
          0.86, 0.86, 0.90,
          0.14 + p * 0.32
        );
      }
    }

    // 5. Constellation sparkles floating & expanding ring burst on armillary alignment!
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + t * 0.4;
      const rr = 0.52 + globePulse * 1.15 + Math.sin(t * 1.5 + i) * 0.12;
      const yy = GLOBE_POS[1] + Math.sin(t * 1.1 + i * 1.7) * 0.36;
      add(GLOBE_POS[0] + Math.cos(a) * rr, yy, GLOBE_POS[2] + Math.sin(a) * rr, i % 2 ? 0.55 : 1.0, i % 2 ? 0.88 : 0.88, i % 2 ? 1.0 : 0.55, 0.095 + globePulse * 0.08);
    }

    // 6. Glowing Fireflies (magical floating dots around pond & mossy garden!)
    if (m.fireflyAlpha > 0.05) {
      for (const ff of this.fireflies) {
        const tw = 0.55 + 0.45 * Math.sin(t * 2.8 + ff.phase);
        add(
          ff.x + Math.sin(t * ff.speed + ff.phase) * 0.65,
          ff.y + Math.sin(t * 0.8 + ff.phase) * 0.3,
          ff.z + Math.cos(t * ff.speed + ff.phase) * 0.65,
          0.88 * tw, 0.96 * tw, 0.55 * tw,
          (0.08 + 0.05 * tw) * m.fireflyAlpha
        );
      }
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, this.fxPosBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.fxPos.subarray(0, n * 3));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fxColBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.fxColSize.subarray(0, n * 4));

    gl.useProgram(this.pFx);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.pFx, 'uVP'), false, this.vp);
    gl.uniform1f(gl.getUniformLocation(this.pFx, 'uPixelRatio'), Math.min(window.devicePixelRatio || 1, 2));
    gl.uniform1f(gl.getUniformLocation(this.pFx, 'uAlpha'), 0.92);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.textures.softGlow);
    gl.uniform1i(gl.getUniformLocation(this.pFx, 'uTex'), 0);

    gl.bindVertexArray(this.fxVAO);
    gl.drawArrays(gl.POINTS, 0, n);
  }
}
