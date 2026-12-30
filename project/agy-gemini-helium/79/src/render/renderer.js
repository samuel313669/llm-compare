// Multi-pass WebGL2 renderer:
// 1) 2048x2048 PCF Shadow Map  2) Procedural Summer Anime Sky + Cumulus Clouds
// 3) Opaque Voxel Scene w/ AO, Rim, Bounce, Caustics, Cloud Shadows
// 4) Continuous Transparent Water Surface (Ocean, Live Wave Pool, Lazy River, Surf, Slides)
// 5) Translucent Glass Slide Tubes  6) Instanced Swim Rings/Rafts/Props  7) Axis-aligned Particles/Foam
// 8) Textured Signage Quads  9) Soft 1/4-res Separable Bloom & Anime Tonemapping

import {
  SHADOW_VS, SHADOW_FS, SKY_VS, SKY_FS, VOXEL_VS, VOXEL_FS,
  INSTANCED_VS, WATER_VS, WATER_FS, PARTICLE_VS, PARTICLE_FS,
  SIGN_VS, SIGN_FS, POST_VS, BLOOM_EXTRACT_FS, BLUR_FS, COMPOSITE_FS,
} from './shaders.js';
import { m4LookAt, m4Ortho, m4Perspective, m4Multiply, v3Norm } from '../math.js';
import { buildVoxelRingMesh, VoxelMesh } from '../voxel.js';

export const LIGHTING_PRESETS = [
  {
    name: '盛夏午后',
    sunDir: v3Norm([0.46, 0.88, 0.34]),
    sunCol: [1.04, 0.99, 0.92],
    skyAmb: [0.58, 0.82, 1.0],
    shadowTint: [0.56, 0.70, 0.92],
    zenith: [0.06, 0.38, 0.92],
    mid: [0.22, 0.66, 0.99],
    horizon: [0.76, 0.93, 1.0],
    fog: [0.72, 0.90, 0.99],
    fogDensity: 0.00078,
    exposure: 0.92,
    bloomStrength: 0.09,
  },
  {
    name: '晴朗晨光',
    sunDir: v3Norm([0.74, 0.56, 0.38]),
    sunCol: [1.08, 0.94, 0.80],
    skyAmb: [0.62, 0.82, 1.0],
    shadowTint: [0.56, 0.70, 0.94],
    zenith: [0.12, 0.46, 0.94],
    mid: [0.38, 0.74, 1.0],
    horizon: [0.88, 0.94, 0.99],
    fog: [0.80, 0.91, 0.98],
    fogDensity: 0.00095,
    exposure: 0.90,
    bloomStrength: 0.11,
  },
  {
    name: '金黄夕阳',
    sunDir: v3Norm([-0.82, 0.32, 0.44]),
    sunCol: [1.22, 0.70, 0.42],
    skyAmb: [0.58, 0.64, 0.92],
    shadowTint: [0.46, 0.52, 0.82],
    zenith: [0.12, 0.28, 0.74],
    mid: [0.52, 0.58, 0.88],
    horizon: [1.0, 0.72, 0.50],
    fog: [0.92, 0.74, 0.62],
    fogDensity: 0.00105,
    exposure: 0.92,
    bloomStrength: 0.16,
  },
];

function invertMat4(m) {
  const out = new Float32Array(16);
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return out;
  det = 1.0 / det;
  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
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

export class WaterParkRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl;

    this.hasFloatFBO = Boolean(gl.getExtension('EXT_color_buffer_float'));
    this.hasHalfFloatFBO = Boolean(gl.getExtension('EXT_color_buffer_half_float'));
    this.presetIdx = 0;

    this._initPrograms();
    this._initShadowMap();
    this._initSharedUnitMeshes();

    this.width = 0;
    this.height = 0;
    this.sceneFBO = null;
    this.bloomFBO = [null, null];
    this.signItems = [];
    this.dynamicSigns = {};
    this.shadowDirty = true;
    this.lastPresetIdx = -1;

    this.proj = new Float32Array(16);
    this.view = new Float32Array(16);
    this.vp = new Float32Array(16);
    this.lightView = new Float32Array(16);
    this.lightProj = new Float32Array(16);
    this.lightVP = new Float32Array(16);
  }

  _compile(type, src, label) {
    const gl = this.gl;
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error(`GLSL ${label} compile error: ${gl.getShaderInfoLog(s)}`);
    }
    return s;
  }

  _program(vsSrc, fsSrc, label) {
    const gl = this.gl;
    const p = gl.createProgram();
    const vs = this._compile(gl.VERTEX_SHADER, vsSrc, `${label}-VS`);
    const fs = this._compile(gl.FRAGMENT_SHADER, fsSrc, `${label}-FS`);
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(`GLSL ${label} link error: ${gl.getProgramInfoLog(p)}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return p;
  }

  _initPrograms() {
    this.progShadow = this._program(SHADOW_VS, SHADOW_FS, 'shadow');
    this.progSky = this._program(SKY_VS, SKY_FS, 'sky');
    this.progVoxel = this._program(VOXEL_VS, VOXEL_FS, 'voxel');
    this.progInstanced = this._program(INSTANCED_VS, VOXEL_FS, 'instanced');
    this.progWater = this._program(WATER_VS, WATER_FS, 'water');
    this.progParticle = this._program(PARTICLE_VS, PARTICLE_FS, 'particle');
    this.progSign = this._program(SIGN_VS, SIGN_FS, 'sign');
    this.progExtract = this._program(POST_VS, BLOOM_EXTRACT_FS, 'bloomExtract');
    this.progBlur = this._program(POST_VS, BLUR_FS, 'blur');
    this.progComposite = this._program(POST_VS, COMPOSITE_FS, 'composite');
    this.emptyVAO = this.gl.createVertexArray();
  }

  _initShadowMap() {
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

  _createColorTarget(w, h, withDepth) {
    const gl = this.gl;
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const internalFmt = this.hasFloatFBO ? gl.RGBA16F : (this.hasHalfFloatFBO ? gl.RGBA16F : gl.RGBA8);
    const type = (this.hasFloatFBO || this.hasHalfFloatFBO) ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, w, h, 0, gl.RGBA, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let rb = null;
    if (withDepth) {
      rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE && internalFmt !== gl.RGBA8) {
      // Safe fallback to RGBA8
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, rb, w, h };
  }

  _disposeTarget(t) {
    if (!t) return;
    const gl = this.gl;
    gl.deleteFramebuffer(t.fbo);
    gl.deleteTexture(t.tex);
    if (t.rb) gl.deleteRenderbuffer(t.rb);
  }

  resize(w, h) {
    const cw = Math.max(1, Math.min(3840, Math.round(w)));
    const ch = Math.max(1, Math.min(2160, Math.round(h)));
    if (cw === this.width && ch === this.height && this.sceneFBO) return;
    this.width = cw;
    this.height = ch;
    this.canvas.width = cw;
    this.canvas.height = ch;
    this._disposeTarget(this.sceneFBO);
    this._disposeTarget(this.bloomFBO[0]);
    this._disposeTarget(this.bloomFBO[1]);
    this.sceneFBO = this._createColorTarget(cw, ch, true);
    const bw = Math.max(64, cw >> 2);
    const bh = Math.max(64, ch >> 2);
    this.bloomFBO[0] = this._createColorTarget(bw, bh, false);
    this.bloomFBO[1] = this._createColorTarget(bw, bh, false);
  }

  _initSharedUnitMeshes() {
    const gl = this.gl;
    // Unit donut ring mesh for instanced floats (extract pos3, norm3, col3 = 9 floats/vert)
    const rawRing = buildVoxelRingMesh(0.72, 0.28, 0.36, 0.14);
    const ringVerts = rawRing.length / 14;
    const packedRing = new Float32Array(ringVerts * 9);
    for (let i = 0; i < ringVerts; i++) {
      packedRing.set(rawRing.subarray(i * 14, i * 14 + 9), i * 9);
    }
    this.ringVAO = gl.createVertexArray();
    gl.bindVertexArray(this.ringVAO);
    this.ringVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ringVBO);
    gl.bufferData(gl.ARRAY_BUFFER, packedRing, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 24);
    this.ringInstVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ringInstVBO);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 48, 0); gl.vertexAttribDivisor(3, 1);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 3, gl.FLOAT, false, 48, 12); gl.vertexAttribDivisor(4, 1);
    gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 3, gl.FLOAT, false, 48, 24); gl.vertexAttribDivisor(5, 1);
    gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 3, gl.FLOAT, false, 48, 36); gl.vertexAttribDivisor(6, 1);
    this.ringVertCount = ringVerts;

    // Unit cube for instanced boxes (mats, boats, bucket, wheel, flags)
    const bm = new VoxelMesh(64);
    bm.box(-0.5, -0.5, -0.5, 0.5, 0.5, 0.5, [0.5, 0.5, 0.5], 1, { noSnap: true, step: 0.25 });
    const rawBox = bm.trim();
    const boxVerts = rawBox.length / 14;
    const packedBox = new Float32Array(boxVerts * 9);
    for (let i = 0; i < boxVerts; i++) {
      packedBox.set(rawBox.subarray(i * 14, i * 14 + 9), i * 9);
    }
    this.boxVAO = gl.createVertexArray();
    gl.bindVertexArray(this.boxVAO);
    this.boxVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.boxVBO);
    gl.bufferData(gl.ARRAY_BUFFER, packedBox, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 24);
    this.boxInstVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.boxInstVBO);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 48, 0); gl.vertexAttribDivisor(3, 1);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 3, gl.FLOAT, false, 48, 12); gl.vertexAttribDivisor(4, 1);
    gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 3, gl.FLOAT, false, 48, 24); gl.vertexAttribDivisor(5, 1);
    gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 3, gl.FLOAT, false, 48, 36); gl.vertexAttribDivisor(6, 1);
    this.boxVertCount = boxVerts;

    // Unit cube for strictly axis-aligned particles & foam chips
    const packedP = new Float32Array(boxVerts * 6);
    for (let i = 0; i < boxVerts; i++) {
      packedP.set(rawBox.subarray(i * 14, i * 14 + 6), i * 6);
    }
    this.partVAO = gl.createVertexArray();
    gl.bindVertexArray(this.partVAO);
    this.partVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partVBO);
    gl.bufferData(gl.ARRAY_BUFFER, packedP, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    this.partInstVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partInstVBO);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(3, 1);
    this.partVertCount = boxVerts;
    gl.bindVertexArray(null);
  }

  _uploadVoxelMesh(floatData) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, floatData, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 56, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 56, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 56, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 56, 36);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 56, 40);
    gl.bindVertexArray(null);
    return { vao, count: floatData.length / 14 };
  }

  uploadWorld(opaqueData, glassData, waterData, signItems) {
    const gl = this.gl;
    this.opaque = this._uploadVoxelMesh(opaqueData);
    this.glass = this._uploadVoxelMesh(glassData);

    // Water surface mesh (11 floats/vert: pos3, norm3, depth1, poolType1, flow2, extra1)
    this.waterVAO = gl.createVertexArray();
    gl.bindVertexArray(this.waterVAO);
    const wbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, wbo);
    gl.bufferData(gl.ARRAY_BUFFER, waterData, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 44, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 44, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 44, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 44, 36);
    this.waterVertCount = waterData.length / 11;
    gl.bindVertexArray(null);

    // Textured signage quads
    this.signItems = signItems.map((it) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, it.verts, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 32, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 32, 20);
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, it.canvas);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.generateMipmap(gl.TEXTURE_2D);
      const entry = { vao, tex, canvas: it.canvas, emissive: it.emissive, dynamicId: it.dynamicId };
      if (it.dynamicId) this.dynamicSigns[it.dynamicId] = entry;
      return entry;
    });
    gl.bindVertexArray(null);
  }

  refreshDynamicSign(id) {
    const entry = this.dynamicSigns[id];
    if (!entry) return;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, entry.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, entry.canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  _updateLightMatrix(preset) {
    const sd = preset.sunDir;
    const eye = [sd[0] * 210, sd[1] * 210, sd[2] * 210];
    m4LookAt(this.lightView, eye, [0, 8, -10], [0, 1, 0]);
    m4Ortho(this.lightProj, -165, 165, -145, 145, 20, 460);
    m4Multiply(this.lightVP, this.lightProj, this.lightView);
  }

  _setVoxelUniforms(prog, preset, time, camPos, isGlass) {
    const gl = this.gl;
    gl.useProgram(prog);
    gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uVP'), false, this.vp);
    gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uLightVP'), false, this.lightVP);
    gl.uniform3fv(gl.getUniformLocation(prog, 'uCamPos'), camPos);
    gl.uniform3fv(gl.getUniformLocation(prog, 'uSunDir'), preset.sunDir);
    gl.uniform3fv(gl.getUniformLocation(prog, 'uSunCol'), preset.sunCol);
    gl.uniform3fv(gl.getUniformLocation(prog, 'uSkyAmb'), preset.skyAmb);
    gl.uniform3fv(gl.getUniformLocation(prog, 'uShadowTint'), preset.shadowTint);
    gl.uniform3fv(gl.getUniformLocation(prog, 'uFogCol'), preset.fog);
    gl.uniform1f(gl.getUniformLocation(prog, 'uFogDensity'), preset.fogDensity);
    gl.uniform1f(gl.getUniformLocation(prog, 'uTime'), time);
    gl.uniform1f(gl.getUniformLocation(prog, 'uIsGlass'), isGlass);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.uniform1i(gl.getUniformLocation(prog, 'uShadowMap'), 0);
  }

  render(camPos, target, fovDeg, time, ev, rides, particles) {
    const gl = this.gl;
    if (!this.sceneFBO) this.resize(this.canvas.clientWidth || 1280, this.canvas.clientHeight || 720);
    const preset = LIGHTING_PRESETS[this.presetIdx];
    const aspect = this.width / Math.max(1, this.height);
    m4Perspective(this.proj, (fovDeg * Math.PI) / 180, aspect, 0.6, 1100);
    m4LookAt(this.view, camPos, target, [0, 1, 0]);
    m4Multiply(this.vp, this.proj, this.view);
    const invVP = invertMat4(this.vp);

    // 1. Directional Shadow Map (re-rendered when preset changes or gently on init)
    if (this.shadowDirty || this.lastPresetIdx !== this.presetIdx) {
      this._updateLightMatrix(preset);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
      gl.viewport(0, 0, 2048, 2048);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.cullFace(gl.BACK);
      gl.enable(gl.CULL_FACE);
      gl.useProgram(this.progShadow);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.progShadow, 'uLightVP'), false, this.lightVP);
      gl.uniform1f(gl.getUniformLocation(this.progShadow, 'uTime'), time);
      gl.bindVertexArray(this.opaque.vao);
      gl.drawArrays(gl.TRIANGLES, 0, this.opaque.count);
      this.shadowDirty = false;
      this.lastPresetIdx = this.presetIdx;
    }

    // 2. Main Scene FBO Pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFBO.fbo);
    gl.viewport(0, 0, this.width, this.height);
    gl.clearColor(preset.horizon[0], preset.horizon[1], preset.horizon[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Sky Dome
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.useProgram(this.progSky);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.progSky, 'uInvVP'), false, invVP);
    gl.uniform3fv(gl.getUniformLocation(this.progSky, 'uCamPos'), camPos);
    gl.uniform3fv(gl.getUniformLocation(this.progSky, 'uSunDir'), preset.sunDir);
    gl.uniform3fv(gl.getUniformLocation(this.progSky, 'uZenithCol'), preset.zenith);
    gl.uniform3fv(gl.getUniformLocation(this.progSky, 'uMidCol'), preset.mid);
    gl.uniform3fv(gl.getUniformLocation(this.progSky, 'uHorizonCol'), preset.horizon);
    gl.uniform3fv(gl.getUniformLocation(this.progSky, 'uSunCol'), preset.sunCol);
    gl.uniform1f(gl.getUniformLocation(this.progSky, 'uTime'), time);
    gl.bindVertexArray(this.emptyVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 3. Opaque Voxel Scene
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    this._setVoxelUniforms(this.progVoxel, preset, time, camPos, 0.0);
    gl.bindVertexArray(this.opaque.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.opaque.count);

    // 4. Instanced Dynamic Swim Rings & Boxes (floats, rafts, mats, tipping bucket, wheel, boats!)
    this._setVoxelUniforms(this.progInstanced, preset, time, camPos, 0.0);
    if (rides.ringCount > 0) {
      gl.bindVertexArray(this.ringVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ringInstVBO);
      gl.bufferData(gl.ARRAY_BUFFER, rides.rings, gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.ringVertCount, rides.ringCount);
    }
    if (rides.boxCount > 0) {
      gl.bindVertexArray(this.boxVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.boxInstVBO);
      gl.bufferData(gl.ARRAY_BUFFER, rides.boxes, gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.boxVertCount, rides.boxCount);
    }

    // 5. Textured Park Signage Quads
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.progSign);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.progSign, 'uVP'), false, this.vp);
    gl.uniform3fv(gl.getUniformLocation(this.progSign, 'uSunDir'), preset.sunDir);
    for (const s of this.signItems) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, s.tex);
      gl.uniform1i(gl.getUniformLocation(this.progSign, 'uTex'), 0);
      gl.uniform1f(gl.getUniformLocation(this.progSign, 'uEmissive'), s.emissive);
      gl.bindVertexArray(s.vao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // 6. Continuous Transparent Water Surface (Ocean, Live Wave Pool, River, Pools, Surf, Slides)
    gl.depthMask(false);
    gl.useProgram(this.progWater);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.progWater, 'uVP'), false, this.vp);
    gl.uniform3fv(gl.getUniformLocation(this.progWater, 'uCamPos'), camPos);
    gl.uniform3fv(gl.getUniformLocation(this.progWater, 'uSunDir'), preset.sunDir);
    gl.uniform3fv(gl.getUniformLocation(this.progWater, 'uSunCol'), preset.sunCol);
    gl.uniform3fv(gl.getUniformLocation(this.progWater, 'uHorizonCol'), preset.horizon);
    gl.uniform3fv(gl.getUniformLocation(this.progWater, 'uFogCol'), preset.fog);
    gl.uniform1f(gl.getUniformLocation(this.progWater, 'uFogDensity'), preset.fogDensity);
    gl.uniform1f(gl.getUniformLocation(this.progWater, 'uTime'), time);
    gl.uniform1f(gl.getUniformLocation(this.progWater, 'uWaveActive'), ev.waveActive ? 1.0 : 0.0);
    gl.uniform1f(gl.getUniformLocation(this.progWater, 'uWaveLocalT'), ev.waveLocalT);
    gl.bindVertexArray(this.waterVAO);
    gl.drawArrays(gl.TRIANGLES, 0, this.waterVertCount);

    // 7. Translucent Glass Slide Tubes
    gl.enable(gl.CULL_FACE);
    this._setVoxelUniforms(this.progVoxel, preset, time, camPos, 1.0);
    gl.bindVertexArray(this.glass.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.glass.count);

    // 8. Axis-Aligned Voxel Splash Particles, Waterfalls, Fountain Jets & Foam Chips
    if (particles.count > 0) {
      gl.useProgram(this.progParticle);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.progParticle, 'uVP'), false, this.vp);
      gl.uniform3fv(gl.getUniformLocation(this.progParticle, 'uSunDir'), preset.sunDir);
      gl.bindVertexArray(this.partVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.partInstVBO);
      gl.bufferData(gl.ARRAY_BUFFER, particles.data, gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.partVertCount, particles.count);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    // 9. Soft Anime Bloom (Extract -> H Blur -> V Blur -> Composite)
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.emptyVAO);
    // Extract
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFBO[0].fbo);
    gl.viewport(0, 0, this.bloomFBO[0].w, this.bloomFBO[0].h);
    gl.useProgram(this.progExtract);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneFBO.tex);
    gl.uniform1i(gl.getUniformLocation(this.progExtract, 'uScene'), 0);
    gl.uniform1f(gl.getUniformLocation(this.progExtract, 'uThreshold'), (this.hasFloatFBO || this.hasHalfFloatFBO) ? 1.38 : 0.88);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // H Blur
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFBO[1].fbo);
    gl.useProgram(this.progBlur);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomFBO[0].tex);
    gl.uniform1i(gl.getUniformLocation(this.progBlur, 'uTex'), 0);
    gl.uniform2f(gl.getUniformLocation(this.progBlur, 'uDir'), 1.0 / this.bloomFBO[0].w, 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // V Blur
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFBO[0].fbo);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomFBO[1].tex);
    gl.uniform2f(gl.getUniformLocation(this.progBlur, 'uDir'), 0.0, 1.0 / this.bloomFBO[0].h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Final Composite to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.progComposite);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneFBO.tex);
    gl.uniform1i(gl.getUniformLocation(this.progComposite, 'uScene'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomFBO[0].tex);
    gl.uniform1i(gl.getUniformLocation(this.progComposite, 'uBloom'), 1);
    gl.uniform1f(gl.getUniformLocation(this.progComposite, 'uBloomStrength'), preset.bloomStrength);
    gl.uniform1f(gl.getUniformLocation(this.progComposite, 'uExposure'), preset.exposure);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
