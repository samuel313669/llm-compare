// Pure native WebGL2 rendering pipeline: shadow map, HDR FBO, half-res bloom, instanced clouds

import { m4, v3 } from './math.js';
import { VERTEX_BYTES } from './mesh.js';
import { createTextures } from './textures.js';
import {
  SHADOW_VS, SHADOW_FS,
  MAIN_VS, MAIN_FS,
  SKY_VS, SKY_FS,
  CLOUD_SEA_VS, CLOUD_SEA_FS,
  PUFF_VS, PUFF_FS,
  WATER_VS, WATER_FS,
  RAY_VS, RAY_FS,
  FULLSCREEN_VS, BRIGHT_FS, BLUR_FS, COMPOSITE_FS,
} from './shaders.js';

function compileShader(gl, type, src, label) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || 'unknown';
    gl.deleteShader(sh);
    throw new Error(`Shader compile failed (${label}): ${log}`);
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc, label) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc, `${label}.vs`);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc, `${label}.fs`);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) || 'unknown';
    gl.deleteProgram(prog);
    throw new Error(`Program link failed (${label}): ${log}`);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  const uniforms = {};
  const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(prog, i);
    uniforms[info.name] = gl.getUniformLocation(prog, info.name);
  }
  return { prog, u: uniforms };
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      depth: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('当前浏览器不支持 WebGL2，无法渲染天穹圣城三维场景。');
    }
    this.gl = gl;
    this.extColorFloat = gl.getExtension('EXT_color_buffer_float');
    this.extFloatLinear = gl.getExtension('OES_texture_float_linear');
    this.hasFloatFBO = Boolean(this.extColorFloat);

    this.textures = createTextures(gl);
    this.programs = {
      shadow: createProgram(gl, SHADOW_VS, SHADOW_FS, 'shadow'),
      main: createProgram(gl, MAIN_VS, MAIN_FS, 'main'),
      sky: createProgram(gl, SKY_VS, SKY_FS, 'sky'),
      cloudSea: createProgram(gl, CLOUD_SEA_VS, CLOUD_SEA_FS, 'cloudSea'),
      puff: createProgram(gl, PUFF_VS, PUFF_FS, 'puff'),
      water: createProgram(gl, WATER_VS, WATER_FS, 'water'),
      ray: createProgram(gl, RAY_VS, RAY_FS, 'ray'),
      bright: createProgram(gl, FULLSCREEN_VS, BRIGHT_FS, 'bright'),
      blur: createProgram(gl, FULLSCREEN_VS, BLUR_FS, 'blur'),
      composite: createProgram(gl, FULLSCREEN_VS, COMPOSITE_FS, 'composite'),
    };

    this.emptyVAO = gl.createVertexArray();
    this.identity = m4.create();
    this.lightVP = m4.create();
    this.vpNoTrans = m4.create();
    this.width = 1;
    this.height = 1;

    this._initShadowFBO(2048);
    this._initPostFBOs(1280, 720);
    this._initSkyCube();

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
  }

  _initShadowFBO(size) {
    const gl = this.gl;
    this.shadowSize = size;
    this.shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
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

  _makeColorTarget(w, h) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const useHalf = this.hasFloatFBO;
    const internal = useHalf ? gl.RGBA16F : gl.RGBA8;
    const type = useHalf ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.RGBA, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  _initPostFBOs(w, h) {
    const gl = this.gl;
    if (this.sceneFBO) {
      gl.deleteFramebuffer(this.sceneFBO);
      gl.deleteTexture(this.sceneTex);
      gl.deleteRenderbuffer(this.sceneDepth);
      gl.deleteFramebuffer(this.bloomFBO0);
      gl.deleteTexture(this.bloomTex0);
      gl.deleteFramebuffer(this.bloomFBO1);
      gl.deleteTexture(this.bloomTex1);
    }
    this.width = w;
    this.height = h;
    const bw = Math.max(1, Math.floor(w / 2));
    const bh = Math.max(1, Math.floor(h / 2));
    this.bloomW = bw;
    this.bloomH = bh;

    this.sceneTex = this._makeColorTarget(w, h);
    this.sceneDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.sceneDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);

    this.sceneFBO = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sceneTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.sceneDepth);

    this.bloomTex0 = this._makeColorTarget(bw, bh);
    this.bloomFBO0 = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFBO0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bloomTex0, 0);

    this.bloomTex1 = this._makeColorTarget(bw, bh);
    this.bloomFBO1 = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFBO1);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bloomTex1, 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  _initSkyCube() {
    const gl = this.gl;
    const v = new Float32Array([
      -1, -1,  1,  1, -1,  1,  1,  1,  1, -1,  1,  1,
      -1, -1, -1, -1,  1, -1,  1,  1, -1,  1, -1, -1,
    ]);
    const idx = new Uint16Array([
      0, 1, 2, 0, 2, 3,  4, 5, 6, 4, 6, 7,
      0, 4, 7, 0, 7, 1,  3, 2, 6, 3, 6, 5,
      1, 7, 6, 1, 6, 2,  0, 3, 5, 0, 5, 4,
    ]);
    this.skyVAO = gl.createVertexArray();
    gl.bindVertexArray(this.skyVAO);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }

  resize(width, height) {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this._initPostFBOs(w, h);
    }
  }

  uploadMesh(built, { castShadow = true } = {}) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, built.vertices, gl.STATIC_DRAW);
    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, built.indices, gl.STATIC_DRAW);

    // [px,py,pz, nx,ny,nz, u,v, r,g,b, ao, mat, wind] = 14 floats
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VERTEX_BYTES, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, VERTEX_BYTES, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, VERTEX_BYTES, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, VERTEX_BYTES, 32);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, VERTEX_BYTES, 44);
    gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 1, gl.FLOAT, false, VERTEX_BYTES, 48);
    gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 1, gl.FLOAT, false, VERTEX_BYTES, 52);

    gl.bindVertexArray(null);
    return {
      vao,
      indexCount: built.indexCount,
      model: m4.create(),
      castShadow,
      alpha: 1.0,
    };
  }

  uploadWaterMesh(verts, indices) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    // [px,py,pz, nx,ny,nz, u,v, type] = 9 floats = 36 bytes
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 36, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 36, 32);
    gl.bindVertexArray(null);
    return { vao, indexCount: indices.length };
  }

  uploadRayMesh(verts, indices) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    // [px,py,pz, u,v, intensity] = 6 floats = 24 bytes
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 24, 20);
    gl.bindVertexArray(null);
    return { vao, indexCount: indices.length, model: m4.create() };
  }

  uploadCloudSea(verts, indices) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    // [px,py,pz, u,v] = 5 floats = 20 bytes
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 20, 12);
    gl.bindVertexArray(null);
    return { vao, indexCount: indices.length };
  }

  uploadPuffInstances(instanceData, count) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const quad = new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]);
    const qb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ib);
    gl.bufferData(gl.ARRAY_BUFFER, instanceData, gl.STATIC_DRAW);
    // [x,y,z,scale, phase,spd,alpha,type] = 8 floats = 32 bytes
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    gl.vertexAttribDivisor(2, 1);

    gl.bindVertexArray(null);
    return { vao, count };
  }

  _updateLightVP(sunDir) {
    const sd = v3.norm(sunDir);
    const target = [0, 4, -2];
    const eye = [target[0] + sd[0] * 175, target[1] + sd[1] * 175, target[2] + sd[2] * 175];
    const view = m4.lookAt(m4.create(), eye, target, [0, 1, 0]);
    const proj = m4.ortho(m4.create(), -125, 125, -108, 108, 12, 340);
    m4.multiply(this.lightVP, proj, view);
  }

  render(scene, cam, mood, state) {
    const gl = this.gl;
    const { time, gustStrength = 0, gustCenter = [0, 0] } = state;

    this._updateLightVP(mood.sunDir);

    // 1. Shadow map pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    const sp = this.programs.shadow;
    gl.useProgram(sp.prog);
    gl.uniformMatrix4fv(sp.u.uLightVP, false, this.lightVP);
    gl.uniform1f(sp.u.uTime, time);
    gl.uniform1f(sp.u.uGustStrength, gustStrength);
    gl.uniform2f(sp.u.uGustCenter, gustCenter[0], gustCenter[1]);
    for (const item of scene.opaqueMeshes) {
      if (!item.castShadow) continue;
      gl.uniformMatrix4fv(sp.u.uModel, false, item.model);
      gl.bindVertexArray(item.vao);
      gl.drawElements(gl.TRIANGLES, item.indexCount, gl.UNSIGNED_INT, 0);
    }

    // 2. Main scene HDR pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFBO);
    gl.viewport(0, 0, this.width, this.height);
    gl.clearColor(mood.fogColor[0], mood.fogColor[1], mood.fogColor[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 2a. Sky dome (inside-out cube)
    gl.depthMask(false);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    const skyView = new Float32Array(cam.view);
    skyView[12] = 0; skyView[13] = 0; skyView[14] = 0;
    m4.multiply(this.vpNoTrans, cam.proj, skyView);
    const skp = this.programs.sky;
    gl.useProgram(skp.prog);
    gl.uniformMatrix4fv(skp.u.uVP, false, this.vpNoTrans);
    gl.uniform3fv(skp.u.uSunDir, mood.sunDir);
    gl.uniform3fv(skp.u.uSkyTop, mood.skyTop);
    gl.uniform3fv(skp.u.uSkyMid, mood.skyMid);
    gl.uniform3fv(skp.u.uSkyHorizon, mood.skyHorizon);
    gl.uniform3fv(skp.u.uSunGlow, mood.sunGlow);
    gl.uniform1f(skp.u.uTime, time);
    gl.uniform1f(skp.u.uStarAlpha, mood.starAlpha);
    gl.bindVertexArray(this.skyVAO);
    gl.drawElements(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0);

    // 2b. Opaque architectural & terrain meshes
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    const mp = this.programs.main;
    gl.useProgram(mp.prog);
    gl.uniformMatrix4fv(mp.u.uVP, false, cam.vp);
    gl.uniformMatrix4fv(mp.u.uLightVP, false, this.lightVP);
    gl.uniform3fv(mp.u.uCamPos, cam.eye);
    gl.uniform3fv(mp.u.uSunDir, mood.sunDir);
    gl.uniform3fv(mp.u.uSunColor, mood.sunColor);
    gl.uniform3fv(mp.u.uHemiSky, mood.hemiSky);
    gl.uniform3fv(mp.u.uHemiGround, mood.hemiGround);
    gl.uniform3fv(mp.u.uShadowTint, mood.shadowTint);
    gl.uniform3fv(mp.u.uFogColor, mood.fogColor);
    gl.uniform1f(mp.u.uFogDensity, mood.fogDensity);
    gl.uniform1f(mp.u.uTime, time);
    gl.uniform1f(mp.u.uGlowScale, mood.glowScale);
    gl.uniform1f(mp.u.uShadowEnabled, 1.0);
    gl.uniform1f(mp.u.uGustStrength, gustStrength);
    gl.uniform2f(mp.u.uGustCenter, gustCenter[0], gustCenter[1]);
    gl.uniform1f(mp.u.uAlpha, 1.0);

    const texBindings = [
      [0, 'uTexStone', this.textures.stone],
      [1, 'uTexCopper', this.textures.copper],
      [2, 'uTexRock', this.textures.rock],
      [3, 'uTexWood', this.textures.wood],
      [4, 'uTexPlaza', this.textures.plaza],
      [5, 'uTexRose', this.textures.rose],
      [6, 'uTexClock', this.textures.clock],
      [7, 'uShadowMap', this.shadowTex],
    ];
    for (const [unit, name, tex] of texBindings) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(mp.u[name], unit);
    }

    for (const item of scene.opaqueMeshes) {
      gl.uniformMatrix4fv(mp.u.uModel, false, item.model);
      gl.bindVertexArray(item.vao);
      gl.drawElements(gl.TRIANGLES, item.indexCount, gl.UNSIGNED_INT, 0);
    }

    // 2c. Swirling cloud sea base
    gl.disable(gl.CULL_FACE);
    if (scene.cloudSea) {
      const cp = this.programs.cloudSea;
      gl.useProgram(cp.prog);
      gl.uniformMatrix4fv(cp.u.uVP, false, cam.vp);
      gl.uniform3fv(cp.u.uCamPos, cam.eye);
      gl.uniform3fv(cp.u.uSunDir, mood.sunDir);
      gl.uniform3fv(cp.u.uCloudLit, mood.cloudLit);
      gl.uniform3fv(cp.u.uCloudShade, mood.cloudShade);
      gl.uniform3fv(cp.u.uFogColor, mood.fogColor);
      gl.uniform1f(cp.u.uFogDensity, mood.fogDensity);
      gl.uniform1f(cp.u.uTime, time);
      gl.bindVertexArray(scene.cloudSea.vao);
      gl.drawElements(gl.TRIANGLES, scene.cloudSea.indexCount, gl.UNSIGNED_INT, 0);
    }

    // 2d. Translucent water, waterfalls & rainbows
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if (scene.waterMesh) {
      const wp = this.programs.water;
      gl.useProgram(wp.prog);
      gl.uniformMatrix4fv(wp.u.uVP, false, cam.vp);
      gl.uniform3fv(wp.u.uCamPos, cam.eye);
      gl.uniform3fv(wp.u.uSunDir, mood.sunDir);
      gl.uniform3fv(wp.u.uSunColor, mood.sunColor);
      gl.uniform3fv(wp.u.uSkyHorizon, mood.skyHorizon);
      gl.uniform1f(wp.u.uTime, time);
      gl.uniform1f(wp.u.uGlowScale, mood.glowScale);
      gl.bindVertexArray(scene.waterMesh.vao);
      gl.drawElements(gl.TRIANGLES, scene.waterMesh.indexCount, gl.UNSIGNED_INT, 0);
    }

    // 2e. Soft billboard cloud puffs, waterfall mist & blacksmith smoke
    if (scene.puffInstances) {
      const pp = this.programs.puff;
      gl.useProgram(pp.prog);
      gl.uniformMatrix4fv(pp.u.uVP, false, cam.vp);
      gl.uniform3fv(pp.u.uCamRight, cam.right);
      gl.uniform3fv(pp.u.uCamUp, cam.up);
      gl.uniform1f(pp.u.uTime, time);
      gl.uniform3fv(pp.u.uCloudLit, mood.cloudLit);
      gl.uniform3fv(pp.u.uCloudShade, mood.cloudShade);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.textures.puff);
      gl.uniform1i(pp.u.uTexPuff, 0);
      gl.bindVertexArray(scene.puffInstances.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, scene.puffInstances.count);
    }

    // 2f. Additive god rays & lighthouse rotating beam
    gl.blendFunc(gl.ONE, gl.ONE);
    if (scene.godRays) {
      const rp = this.programs.ray;
      gl.useProgram(rp.prog);
      gl.uniformMatrix4fv(rp.u.uVP, false, cam.vp);
      gl.uniformMatrix4fv(rp.u.uModel, false, scene.godRays.model);
      gl.uniform3fv(rp.u.uColor, mood.sunGlow);
      gl.uniform1f(rp.u.uAlpha, mood.rayAlpha);
      gl.bindVertexArray(scene.godRays.vao);
      gl.drawElements(gl.TRIANGLES, scene.godRays.indexCount, gl.UNSIGNED_INT, 0);
    }
    if (scene.beaconBeam) {
      const rp = this.programs.ray;
      gl.useProgram(rp.prog);
      gl.uniformMatrix4fv(rp.u.uVP, false, cam.vp);
      gl.uniformMatrix4fv(rp.u.uModel, false, scene.beaconBeam.model);
      gl.uniform3f(rp.u.uColor, 1.0, 0.88, 0.52);
      gl.uniform1f(rp.u.uAlpha, 0.06 + (mood.glowScale - 0.8) * 0.22);
      gl.bindVertexArray(scene.beaconBeam.vao);
      gl.drawElements(gl.TRIANGLES, scene.beaconBeam.indexCount, gl.UNSIGNED_INT, 0);
    }
    gl.disable(gl.BLEND);
    gl.depthMask(true);

    // 3. Half-res Bloom extract
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFBO0);
    gl.viewport(0, 0, this.bloomW, this.bloomH);
    const bp = this.programs.bright;
    gl.useProgram(bp.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.uniform1i(bp.u.uScene, 0);
    gl.uniform1f(bp.u.uThreshold, this.hasFloatFBO ? 0.92 : 0.72);
    gl.bindVertexArray(this.emptyVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 4. Separable Gaussian blur (2 iterations)
    const blp = this.programs.blur;
    gl.useProgram(blp.prog);
    gl.uniform1i(blp.u.uTex, 0);
    for (let pass = 0; pass < 2; pass++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFBO1);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomTex0);
      gl.uniform2f(blp.u.uDir, (pass + 1.0) / this.bloomW, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFBO0);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomTex1);
      gl.uniform2f(blp.u.uDir, 0.0, (pass + 1.0) / this.bloomH);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // 5. Final ACES Filmic tone-mapped composite
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    const cp = this.programs.composite;
    gl.useProgram(cp.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.uniform1i(cp.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomTex0);
    gl.uniform1i(cp.u.uBloom, 1);
    gl.uniform1f(cp.u.uExposure, mood.exposure);
    gl.uniform1f(cp.u.uBloomStrength, this.hasFloatFBO ? 0.42 : 0.24);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(null);
  }
}
