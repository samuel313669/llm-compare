/**
 * Pure WebGL 2 Multi-Pass Cinematic Renderer.
 * Pipeline:
 *   1. HDR Offscreen Scene FBO (RGBA16F if EXT_color_buffer_float supported, safe RGBA8 pseudo-HDR fallback)
 *   2. Skybox Dome -> Opaque Voxels (Single & Instanced) -> Translucent Voxels -> Volumetric FX & Contoured Shields
 *   3. Selective Bright-Pass Extract -> Dual-scale Separable Gaussian Bloom (1/4 & 1/8 res)
 *   4. ACES Filmic Composite + Subtle Vignette + Anti-Banding Film Grain -> sRGB screen
 */

import {
  SKY_VS, SKY_FS,
  VOXEL_VS, VOXEL_FS,
  SHIELD_VS, SHIELD_FS,
  FX_VS, FX_FS, BEAM_FS,
  FULLSCREEN_VS, BLOOM_EXTRACT_FS, BLOOM_BLUR_FS, COMPOSITE_FS,
} from './shaders.js';
import { buildMaterialTables } from './materials.js';
import {
  mat4Create, mat4Perspective, mat4LookAt, mat4Mul, mat4Invert, mat4FromTRS,
  mat4TransformPoint, v3Sub, v3Norm, v3Cross, v3Lerp, mulberry32,
} from './math.js';
import {
  FxStream, createSpaceDustData, emitSpaceDust, emitThrusterPlume,
  emitBridgeHologram, emitCurvedTrail,
} from './fx.js';
import { evaluateCamera, evaluateWorldState } from './timeline.js';

function compileShader(gl, type, src, label) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error(`Shader compile failed (${label}): ${log}`);
  }
  return s;
}

function linkProgram(gl, vsSrc, fsSrc, label) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc, `${label}:vs`);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc, `${label}:fs`);
  const p = gl.createProgram();
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(p);
    gl.deleteProgram(p);
    throw new Error(`Program link failed (${label}): ${log}`);
  }
  return p;
}

function createVoxelVAO(gl, meshPart, instBuffer = null) {
  if (!meshPart || meshPart.indexCount === 0) return null;
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, meshPart.vertices, gl.STATIC_DRAW);

  const ebo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, meshPart.indices, gl.STATIC_DRAW);

  const stride = 8 * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 24);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 28);

  if (instBuffer) {
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuffer);
    const iStride = 20 * 4; // mat4(16) + fx(4)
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
  return { vao, indexCount: meshPart.indexCount, vbo, ebo };
}

function createShieldVAO(gl, mesh, instBuffer) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);

  const ebo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);

  gl.bindBuffer(gl.ARRAY_BUFFER, instBuffer);
  const iStride = 20 * 4;
  for (let c = 0; c < 4; c++) {
    gl.enableVertexAttribArray(2 + c);
    gl.vertexAttribPointer(2 + c, 4, gl.FLOAT, false, iStride, c * 16);
    gl.vertexAttribDivisor(2 + c, 1);
  }
  gl.enableVertexAttribArray(6);
  gl.vertexAttribPointer(6, 4, gl.FLOAT, false, iStride, 64);
  gl.vertexAttribDivisor(6, 1);

  gl.bindVertexArray(null);
  return { vao, indexCount: mesh.indexCount };
}

function createFxVAO(gl, stream) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, stream.verts.byteLength, gl.DYNAMIC_DRAW);

  const ebo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, stream.indices, gl.STATIC_DRAW);

  const stride = 9 * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 20);

  gl.bindVertexArray(null);
  return { vao, vbo };
}

function makeTargetFBO(gl, w, h, useFloat, withDepth) {
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  if (useFloat) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
  } else {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

  let rbo = null;
  if (withDepth) {
    rbo = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rbo);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rbo);
  }
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex, rbo, w, h, complete: status === gl.FRAMEBUFFER_COMPLETE };
}

export class FleetRenderer {
  constructor(canvas, assets, fleet, asteroids) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      depth: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true, // ensures crisp export captures
    });
    if (!gl) throw new Error('WebGL 2 not supported');
    this.gl = gl;
    this.assets = assets;
    this.fleet = fleet;
    this.asteroids = asteroids;

    // Detect safe float HDR support (Chrome SwiftShader & desktop GPUs support EXT_color_buffer_float!)
    this.extFloat = gl.getExtension('EXT_color_buffer_float');
    this.useFloatHDR = !!this.extFloat;

    // Compile programs
    this.progSky = linkProgram(gl, SKY_VS, SKY_FS, 'sky');
    this.progVoxel = linkProgram(gl, VOXEL_VS, VOXEL_FS, 'voxel');
    this.progShield = linkProgram(gl, SHIELD_VS, SHIELD_FS, 'shield');
    this.progFx = linkProgram(gl, FX_VS, FX_FS, 'fx');
    this.progBeam = linkProgram(gl, FX_VS, BEAM_FS, 'beam');
    this.progBloomExt = linkProgram(gl, FULLSCREEN_VS, BLOOM_EXTRACT_FS, 'bloomExtract');
    this.progBloomBlur = linkProgram(gl, FULLSCREEN_VS, BLOOM_BLUR_FS, 'bloomBlur');
    this.progComposite = linkProgram(gl, FULLSCREEN_VS, COMPOSITE_FS, 'composite');

    // Empty VAO for procedural fullscreen triangles
    this.fsVao = gl.createVertexArray();

    // Shared material palette uniforms
    this.matTables = buildMaterialTables();

    // Pre-cache uniform locations
    this._cacheUniforms();

    // Reusable dynamic instance buffer (supports up to 512 instances per batch)
    this.maxInst = 512;
    this.instData = new Float32Array(this.maxInst * 20);
    this.instBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.instData.byteLength, gl.DYNAMIC_DRAW);

    // Upload voxel geometry VAOs
    this.meshes = this._uploadAssets(assets);
    this.shieldVAO = createShieldVAO(gl, assets.shieldShell, this.instBuf);

    // Dynamic FX streams
    this.beamStream = new FxStream(4096);
    this.spriteStream = new FxStream(4096);
    this.beamFX = createFxVAO(gl, this.beamStream);
    this.spriteFX = createFxVAO(gl, this.spriteStream);

    // Deterministic dust & debris seeds
    this.dustPts = createSpaceDustData(680);
    this.debrisSeeds = this._createDebrisSeeds(asteroids.hero);

    // Reusable matrices
    this.proj = mat4Create();
    this.view = mat4Create();
    this.viewProj = mat4Create();
    this.invViewProj = mat4Create();
    this.tmpMat = mat4Create();
    this.lightPosFlat = new Float32Array(6 * 4);
    this.lightColFlat = new Float32Array(6 * 4);

    // Sun direction (warm ivory key from starboard-forward-high)
    this.sunDir = v3Norm([0.68, 0.36, 0.42]);

    // Initialize FBO targets
    this.width = 0;
    this.height = 0;
    this.fbos = null;
    this.resize(canvas.clientWidth || 1280, canvas.clientHeight || 720);
  }

  _cacheUniforms() {
    const gl = this.gl;
    const loc = (p, names) => {
      const o = {};
      for (const n of names) o[n] = gl.getUniformLocation(p, n);
      return o;
    };
    this.uSky = loc(this.progSky, ['uInvViewProj', 'uSunDir', 'uTime', 'uInteriorMix']);
    this.uVox = loc(this.progVoxel, [
      'uViewProj', 'uModel', 'uUseInstancing', 'uObjectFx',
      'uCamPos', 'uSunDir', 'uSunColor', 'uAmbientSky', 'uAmbientGround',
      'uTime', 'uHazeDensity', 'uHazeColor', 'uPassTranslucent', 'uAlphaScale',
      'uBeamCharge', 'uInteriorMode', 'uMatBase', 'uMatProps',
      'uLightPos', 'uLightCol', 'uLightCount',
    ]);
    this.uSh = loc(this.progShield, ['uViewProj', 'uCamPos', 'uTime']);
    this.uFx = loc(this.progFx, ['uViewProj']);
    this.uBeam = loc(this.progBeam, ['uViewProj', 'uTime']);
    this.uBExt = loc(this.progBloomExt, ['uTex', 'uThreshold', 'uIsPseudoHDR']);
    this.uBBlur = loc(this.progBloomBlur, ['uTex', 'uDir']);
    this.uComp = loc(this.progComposite, ['uScene', 'uBloom1', 'uBloom2', 'uExposure', 'uBloomStrength', 'uTime', 'uIsPseudoHDR']);
  }

  _uploadPair(mesh) {
    const gl = this.gl;
    return {
      op: createVoxelVAO(gl, mesh.opaque, null),
      tr: createVoxelVAO(gl, mesh.translucent, null),
      opInst: createVoxelVAO(gl, mesh.opaque, this.instBuf),
      trInst: createVoxelVAO(gl, mesh.translucent, this.instBuf),
    };
  }

  _uploadAssets(a) {
    return {
      flagship: this._uploadPair(a.flagship.mesh),
      guard: this._uploadPair(a.guard.mesh),
      vanguard: this._uploadPair(a.vanguard.mesh),
      shuttle: this._uploadPair(a.shuttle),
      missile: this._uploadPair(a.missile),
      turretBase: this._uploadPair(a.pulseTurret.baseMesh),
      turretHoverBase: this._uploadPair(a.pulseHoverTurret.baseMesh),
      turretBarrel: this._uploadPair(a.pulseTurret.barrelMesh),
      ciws: this._uploadPair(a.ciws),
      debris: a.debris.map((d) => this._uploadPair(d)),
      heroRocks: a.heroRocks.map((chunks) => chunks.map((c) => ({ ...c, gpu: this._uploadPair(c.mesh) }))),
      staticRocks: a.staticRocks.map((m) => this._uploadPair(m)),
      hangar: this._uploadPair(a.hangar.mesh),
      hangarArm: this._uploadPair(a.hangar.armMesh),
      bridge: this._uploadPair(a.bridge.mesh),
      reactor: this._uploadPair(a.reactor.mesh),
      reactorRings: a.reactor.rings.map((r) => ({ ...r, gpu: this._uploadPair(r.mesh) })),
      conduit: this._uploadPair(a.conduit.mesh),
      conduitSlug: this._uploadPair(a.conduit.slugMesh),
      conduitClamp: this._uploadPair(a.conduit.clampMesh),
    };
  }

  _createDebrisSeeds(heroDefs) {
    const rng = mulberry32(778899);
    const list = [];
    for (let h = 0; h < heroDefs.length; h++) {
      const count = h === 0 ? 52 : 28;
      for (let i = 0; i < count; i++) {
        const theta = rng() * Math.PI * 2;
        const elev = (rng() - 0.5) * 1.8;
        const dir = v3Norm([Math.cos(theta) * Math.cos(elev), Math.sin(elev), Math.sin(theta) * Math.cos(elev)]);
        list.push({
          heroIdx: h,
          dir,
          speed: 18 + rng() * 68,
          offset: [dir[0] * (8 + rng() * 24), dir[1] * (8 + rng() * 18), dir[2] * (8 + rng() * 24)],
          scale: 0.7 + rng() * 1.65,
          spin: [rng() * 1.8, rng() * 2.1, rng() * 1.5],
          variant: i % 3,
        });
      }
    }
    return list;
  }

  _disposeFBOs() {
    if (!this.fbos) return;
    const gl = this.gl;
    for (const k of Object.keys(this.fbos)) {
      const f = this.fbos[k];
      if (!f) continue;
      gl.deleteTexture(f.tex);
      if (f.rbo) gl.deleteRenderbuffer(f.rbo);
      gl.deleteFramebuffer(f.fbo);
    }
    this.fbos = null;
  }

  resize(cssW, cssH) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(16, Math.min(3840, Math.round(cssW * dpr)));
    const h = Math.max(16, Math.min(2160, Math.round(cssH * dpr)));
    if (w === this.width && h === this.height && this.fbos) return;
    this.width = w;
    this.height = h;
    this.canvas.width = w;
    this.canvas.height = h;

    this._disposeFBOs();
    const gl = this.gl;
    let scene = makeTargetFBO(gl, w, h, this.useFloatHDR, true);
    if (!scene.complete && this.useFloatHDR) {
      gl.deleteTexture(scene.tex);
      if (scene.rbo) gl.deleteRenderbuffer(scene.rbo);
      gl.deleteFramebuffer(scene.fbo);
      this.useFloatHDR = false;
      scene = makeTargetFBO(gl, w, h, false, true);
    }
    const bw1 = Math.max(8, w >> 2), bh1 = Math.max(8, h >> 2);
    const bw2 = Math.max(8, w >> 3), bh2 = Math.max(8, h >> 3);
    this.fbos = {
      scene,
      b1a: makeTargetFBO(gl, bw1, bh1, this.useFloatHDR, false),
      b1b: makeTargetFBO(gl, bw1, bh1, this.useFloatHDR, false),
      b2a: makeTargetFBO(gl, bw2, bh2, this.useFloatHDR, false),
      b2b: makeTargetFBO(gl, bw2, bh2, this.useFloatHDR, false),
    };
  }

  _bindVoxelGlobals(camPos, lights, hazeDensity, hazeColor, sunCol, ambSky, ambGround, t, beamCharge, interiorMode) {
    const gl = this.gl;
    gl.useProgram(this.progVoxel);
    gl.uniformMatrix4fv(this.uVox.uViewProj, false, this.viewProj);
    gl.uniform3fv(this.uVox.uCamPos, camPos);
    gl.uniform3fv(this.uVox.uSunDir, this.sunDir);
    gl.uniform3fv(this.uVox.uSunColor, sunCol);
    gl.uniform3fv(this.uVox.uAmbientSky, ambSky);
    gl.uniform3fv(this.uVox.uAmbientGround, ambGround);
    gl.uniform1f(this.uVox.uTime, t);
    gl.uniform1f(this.uVox.uHazeDensity, hazeDensity);
    gl.uniform3fv(this.uVox.uHazeColor, hazeColor);
    gl.uniform1f(this.uVox.uBeamCharge, beamCharge);
    gl.uniform1f(this.uVox.uInteriorMode, interiorMode);
    gl.uniform4fv(this.uVox.uMatBase, this.matTables.base);
    gl.uniform4fv(this.uVox.uMatProps, this.matTables.props);

    const nL = Math.min(6, lights.length);
    this.lightPosFlat.fill(0);
    this.lightColFlat.fill(0);
    for (let i = 0; i < nL; i++) {
      const L = lights[i];
      this.lightPosFlat[i * 4] = L.pos[0];
      this.lightPosFlat[i * 4 + 1] = L.pos[1];
      this.lightPosFlat[i * 4 + 2] = L.pos[2];
      this.lightPosFlat[i * 4 + 3] = L.range;
      this.lightColFlat[i * 4] = L.col[0];
      this.lightColFlat[i * 4 + 1] = L.col[1];
      this.lightColFlat[i * 4 + 2] = L.col[2];
      this.lightColFlat[i * 4 + 3] = L.intensity;
    }
    gl.uniform1i(this.uVox.uLightCount, nL);
    gl.uniform4fv(this.uVox.uLightPos, this.lightPosFlat);
    gl.uniform4fv(this.uVox.uLightCol, this.lightColFlat);
  }

  _drawSingle(pair, model, fx = [0, 0, 0, 0], transPass = false) {
    const gl = this.gl;
    const part = transPass ? pair.tr : pair.op;
    if (!part) return;
    gl.uniform1i(this.uVox.uUseInstancing, 0);
    gl.uniformMatrix4fv(this.uVox.uModel, false, model);
    gl.uniform4f(this.uVox.uObjectFx, fx[0], fx[1], fx[2], fx[3]);
    gl.uniform1i(this.uVox.uPassTranslucent, transPass ? 1 : 0);
    gl.uniform1f(this.uVox.uAlphaScale, 1.0);
    gl.bindVertexArray(part.vao);
    gl.drawElements(gl.TRIANGLES, part.indexCount, gl.UNSIGNED_INT, 0);
  }

  _drawInstanced(pair, count, transPass = false) {
    if (count <= 0) return;
    const gl = this.gl;
    const part = transPass ? pair.trInst : pair.opInst;
    if (!part) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instData.subarray(0, count * 20));
    gl.uniform1i(this.uVox.uUseInstancing, 1);
    gl.uniform1i(this.uVox.uPassTranslucent, transPass ? 1 : 0);
    gl.uniform1f(this.uVox.uAlphaScale, 1.0);
    gl.bindVertexArray(part.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, part.indexCount, gl.UNSIGNED_INT, 0, count);
  }

  _packInst(idx, mat, fx0, fx1, fx2, fx3) {
    const off = idx * 20;
    this.instData.set(mat, off);
    this.instData[off + 16] = fx0;
    this.instData[off + 17] = fx1;
    this.instData[off + 18] = fx2;
    this.instData[off + 19] = fx3;
  }

  _uploadAndDrawFX(stream, vaoObj, prog, isBeam, t) {
    if (stream.quadCount <= 0) return;
    const gl = this.gl;
    gl.useProgram(prog);
    if (isBeam) {
      gl.uniformMatrix4fv(this.uBeam.uViewProj, false, this.viewProj);
      gl.uniform1f(this.uBeam.uTime, t);
    } else {
      gl.uniformMatrix4fv(this.uFx.uViewProj, false, this.viewProj);
    }
    gl.bindVertexArray(vaoObj.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vaoObj.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, stream.verts.subarray(0, stream.quadCount * 36));
    gl.drawElements(gl.TRIANGLES, stream.quadCount * 6, gl.UNSIGNED_INT, 0);
  }

  render(tRaw) {
    const gl = this.gl;
    const cam = evaluateCamera(tRaw);
    const st = evaluateWorldState(
      tRaw, this.fleet, this.asteroids,
      this.assets.flagship, this.assets.guard, this.assets.vanguard
    );
    const t = st.t;

    const aspect = this.width / Math.max(1, this.height);
    const isInterior = cam.mode !== 'space';
    const near = isInterior ? 0.8 : 3.0;
    const far = isInterior ? 4200.0 : 9500.0;
    mat4Perspective(this.proj, cam.fov, aspect, near, far);
    mat4LookAt(this.view, cam.pos, cam.target, cam.up);
    mat4Mul(this.viewProj, this.proj, this.view);
    mat4Invert(this.invViewProj, this.viewProj);

    const camFwd = v3Norm(v3Sub(cam.target, cam.pos));
    const camRight = v3Norm(v3Cross(camFwd, cam.up));
    const camUp = v3Norm(v3Cross(camRight, camFwd));

    // --- 1. Bind HDR Scene FBO ---
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos.scene.fbo);
    gl.viewport(0, 0, this.width, this.height);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.disable(gl.BLEND);
    gl.clearColor(0.008, 0.012, 0.025, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // --- 2. Skybox Dome ---
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.progSky);
    gl.uniformMatrix4fv(this.uSky.uInvViewProj, false, this.invViewProj);
    gl.uniform3fv(this.uSky.uSunDir, this.sunDir);
    gl.uniform1f(this.uSky.uTime, t);
    gl.uniform1f(this.uSky.uInteriorMix, (cam.mode === 'reactor' || cam.mode === 'conduit') ? 0.92 : (cam.mode === 'hangar' ? 0.25 : 0.0));
    gl.bindVertexArray(this.fsVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);

    // Reset dynamic FX buffers
    this.beamStream.reset();
    this.spriteStream.reset();

    if (cam.mode === 'space' || cam.mode === 'hangar') {
      this._renderSpaceAndHangar(cam, st, camRight, camUp, t);
    } else if (cam.mode === 'bridge') {
      this._renderBridge(cam, st, camRight, camUp, t);
    } else if (cam.mode === 'reactor') {
      this._renderReactor(cam, camRight, camUp, t);
    } else if (cam.mode === 'conduit') {
      this._renderConduit(cam, camRight, camUp, t);
    }

    // --- 3. Selective Bright-Pass + Separable Dual-Scale Bloom ---
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.fsVao);

    // Extract bright HDR energy (high threshold so ONLY glowing emitters/beams bloom cleanly!)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos.b1a.fbo);
    gl.viewport(0, 0, this.fbos.b1a.w, this.fbos.b1a.h);
    gl.useProgram(this.progBloomExt);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fbos.scene.tex);
    gl.uniform1i(this.uBExt.uTex, 0);
    gl.uniform1f(this.uBExt.uThreshold, cam.mode === 'space' ? 1.32 : 1.18);
    gl.uniform1f(this.uBExt.uIsPseudoHDR, this.useFloatHDR ? 0.0 : 1.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Blur level 1 (quarter-res H + V)
    const runBlur = (src, tmp, dst) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, tmp.fbo);
      gl.viewport(0, 0, tmp.w, tmp.h);
      gl.useProgram(this.progBloomBlur);
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform1i(this.uBBlur.uTex, 0);
      gl.uniform2f(this.uBBlur.uDir, 1.0 / src.w, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
      gl.viewport(0, 0, dst.w, dst.h);
      gl.bindTexture(gl.TEXTURE_2D, tmp.tex);
      gl.uniform2f(this.uBBlur.uDir, 0.0, 1.0 / tmp.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    runBlur(this.fbos.b1a, this.fbos.b1b, this.fbos.b1a);
    runBlur(this.fbos.b1a, this.fbos.b2b, this.fbos.b2a);
    runBlur(this.fbos.b2a, this.fbos.b2b, this.fbos.b2a);

    // --- 4. ACES Filmic Composite to Screen ---
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.progComposite);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fbos.scene.tex);
    gl.uniform1i(this.uComp.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.fbos.b1a.tex);
    gl.uniform1i(this.uComp.uBloom1, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.fbos.b2a.tex);
    gl.uniform1i(this.uComp.uBloom2, 2);
    gl.uniform1f(this.uComp.uExposure, cam.mode === 'space' ? 0.88 : (cam.mode === 'reactor' ? 0.78 : 0.84));
    gl.uniform1f(this.uComp.uBloomStrength, cam.mode === 'reactor' ? 0.36 : 0.30);
    gl.uniform1f(this.uComp.uTime, t);
    gl.uniform1f(this.uComp.uIsPseudoHDR, this.useFloatHDR ? 0.0 : 1.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    return { mode: cam.mode, t };
  }

  _renderSpaceAndHangar(cam, st, camRight, camUp, t) {
    const gl = this.gl;
    const isHangar = cam.mode === 'hangar';

    const lights = st.lights.slice();
    if (isHangar) {
      lights.unshift(
        { pos: [142, 14, 36],   range: 210, col: [1.0, 0.65, 0.24], intensity: 1.35 },
        { pos: [142, 10, -138], range: 200, col: [0.18, 0.82, 1.0], intensity: 1.9 }
      );
    }

    this._bindVoxelGlobals(
      cam.pos, lights,
      isHangar ? 0.0007 : 0.00014,
      isHangar ? [0.008, 0.015, 0.028] : [0.008, 0.014, 0.028],
      isHangar ? [0.55, 0.52, 0.48] : [1.32, 1.18, 0.98],
      isHangar ? [0.055, 0.085, 0.14] : [0.068, 0.118, 0.205],
      isHangar ? [0.028, 0.038, 0.062] : [0.026, 0.042, 0.072],
      t, st.beamCharge, isHangar ? 1.0 : 0.0
    );

    // 1) Flagship hull + aligned Through-Hangar interior!
    this._drawSingle(this.meshes.flagship, st.flagMat, [st.flagShield.glow, st.thrustBoost, st.beamCharge, 0], false);
    this._drawSingle(this.meshes.hangar, st.flagMat, [0, 0, 0, 0], false);

    // Swinging abstract maintenance crane arms inside hangar
    for (let i = 0; i < this.assets.hangar.armAnchors.length; i++) {
      const a = this.assets.hangar.armAnchors[i];
      const swingYaw = Math.sin(t * 0.65 + i * 2.1) * 0.35;
      const swingPitch = Math.sin(t * 0.9 + i * 1.4) * 0.12;
      mat4FromTRS(this.tmpMat, a, swingYaw, swingPitch, 0, 1);
      this._drawSingle(this.meshes.hangarArm, this.tmpMat, [0, 0, 0, 0], false);
    }

    // 2) Pulse Turrets (12 articulated bases + aiming twin barrels)
    for (let i = 0; i < st.turretStates.length; i++) {
      const ts = st.turretStates[i];
      const mDef = this.assets.flagship.turretMounts[i];
      this._drawSingle(mDef.hover ? this.meshes.turretHoverBase : this.meshes.turretBase, ts.baseMat, [st.flagShield.glow, 0, ts.flash, 0], false);
      this._drawSingle(this.meshes.turretBarrel, ts.barrelMat, [st.flagShield.glow, 0, ts.flash * 1.5, 0], false);
    }

    // 3) Instanced Guard Frigates (14)
    for (let i = 0; i < st.guardStates.length; i++) {
      const gs = st.guardStates[i];
      this._packInst(i, gs.mat, gs.shield.glow, st.thrustBoost, 0, 0);
    }
    this._drawInstanced(this.meshes.guard, st.guardStates.length, false);

    // CIWS Turrets across the 6 hero close Guard Frigates
    let ciwsIdx = 0;
    for (let i = 0; i < 6; i++) {
      const gs = st.guardStates[i];
      for (let k = 0; k < 2; k++) {
        const mp = mat4TransformPoint(gs.mat, this.assets.guard.ciwsOffsets[k]);
        mat4FromTRS(this.tmpMat, mp, Math.sin(t * 1.2 + i + k) * 0.25, 0, 0, 1);
        this._packInst(ciwsIdx++, this.tmpMat, gs.shield.glow, 0, st.ciwsTracers.length > 0 ? 0.6 : 0, 0);
      }
    }
    this._drawInstanced(this.meshes.ciws, ciwsIdx, false);

    // 4) Instanced Vanguard Missile Frigates (18)
    for (let i = 0; i < st.vanguardStates.length; i++) {
      const vs = st.vanguardStates[i];
      this._packInst(i, vs.mat, vs.shield.glow, st.thrustBoost, 0, 0);
    }
    this._drawInstanced(this.meshes.vanguard, st.vanguardStates.length, false);

    // 5) Instanced Shuttles (12 active + 4 parked cleanly inside hangar berths!)
    let sCount = 0;
    for (let i = 0; i < st.shuttleStates.length; i++) {
      this._packInst(sCount++, st.shuttleStates[i].mat, 0, st.thrustBoost * 0.7, 0, 0);
    }
    for (let i = 0; i < this.assets.hangar.parkedShuttles.length; i++) {
      const ps = this.assets.hangar.parkedShuttles[i];
      mat4FromTRS(this.tmpMat, ps.pos, ps.yaw, 0, 0, 1);
      this._packInst(sCount++, this.tmpMat, 0, 0.1, 0, 0);
    }
    this._drawInstanced(this.meshes.shuttle, sCount, false);

    // 6) Physical flying voxel Missiles
    let mCount = 0;
    for (let i = 0; i < st.missiles.length; i++) {
      if (st.missiles[i].mat) {
        this._packInst(mCount++, st.missiles[i].mat, 0, 1.5, 1.0, 0);
      }
    }
    this._drawInstanced(this.meshes.missile, mCount, false);

    // 7) Destructible Hero Asteroids (exact Voronoi voxel chunks splitting along jagged fracture seams!)
    for (let h = 0; h < st.heroStates.length; h++) {
      const hs = st.heroStates[h];
      // Skip if far behind camera past acceleration wrap
      if (hs.worldPos[2] < -1600) continue;
      const chunks = this.meshes.heroRocks[h];
      const spT = hs.splitElapsed;
      for (let c = 0; c < chunks.length; c++) {
        const ch = chunks[c];
        // Smooth drift & tumble after impact, ZERO snap!
        const dist = spT > 0 ? Math.pow(spT, 0.88) * 14.5 * ch.speedScale : 0;
        const cx = hs.worldPos[0] + ch.breakDir[0] * dist;
        const cy = hs.worldPos[1] + ch.breakDir[1] * dist;
        const cz = hs.worldPos[2] + ch.breakDir[2] * dist;
        const rot = spT * ch.spinRate;
        mat4FromTRS(this.tmpMat, [cx, cy, cz], rot * ch.spinAxis[1], rot * ch.spinAxis[0], rot * ch.spinAxis[2], 1);
        this._drawSingle(ch.gpu, this.tmpMat, [0, 0, 0, hs.crackHeat], false);
      }
    }

    // 8) CIWS Target Small Rocks (visible until scattered)
    for (let i = 0; i < this.asteroids.ciws.length; i++) {
      const c = this.asteroids.ciws[i];
      const cz = c.pos[2] + st.battleClusterZShift;
      if (cz < -1500) continue;
      const hitAge = Math.max(0, t - c.hitTime);
      const shrink = hitAge > 1.8 ? Math.max(0.28, 1.0 - (hitAge - 1.8) * 0.14) : 1.0;
      mat4FromTRS(this.tmpMat, [c.pos[0] + hitAge * 4, c.pos[1] - hitAge * 2, cz], t * 0.12 + i, i * 0.6, 0, 0.42 * shrink);
      this._drawSingle(this.meshes.staticRocks[i % this.meshes.staticRocks.length], this.tmpMat, [0, 0, 0, hitAge > 0 && hitAge < 1.2 ? 0.6 : 0], false);
    }

    // 9) Ambient framing asteroid belt
    for (let i = 0; i < this.asteroids.ambient.length; i++) {
      const a = this.asteroids.ambient[i];
      const az = a.pos[2] + st.battleClusterZShift * 0.85;
      if (az < -1800) continue;
      mat4FromTRS(this.tmpMat, [a.pos[0], a.pos[1], az], a.yaw + t * a.spin, a.pitch, 0, a.scale);
      this._drawSingle(this.meshes.staticRocks[a.variant], this.tmpMat, [0, 0, 0, 0], false);
    }

    // 10) Instanced flying voxel Debris Rubble Clouds after hero impacts!
    for (let vIdx = 0; vIdx < 3; vIdx++) {
      let dCount = 0;
      for (let i = 0; i < this.debrisSeeds.length; i++) {
        const d = this.debrisSeeds[i];
        if (d.variant !== vIdx) continue;
        const hs = st.heroStates[d.heroIdx];
        if (hs.splitElapsed <= 0.05 || hs.worldPos[2] < -1500) continue;
        const age = hs.splitElapsed;
        const px = hs.worldPos[0] + d.offset[0] + d.dir[0] * d.speed * Math.pow(age, 0.84);
        const py = hs.worldPos[1] + d.offset[1] + d.dir[1] * d.speed * Math.pow(age, 0.84);
        const pz = hs.worldPos[2] + d.offset[2] + d.dir[2] * d.speed * Math.pow(age, 0.84);
        mat4FromTRS(this.tmpMat, [px, py, pz], age * d.spin[0], age * d.spin[1], age * d.spin[2], d.scale);
        this._packInst(dCount++, this.tmpMat, 0, 0, 0, hs.crackHeat * 0.9);
        if (dCount >= this.maxInst) break;
      }
      this._drawInstanced(this.meshes.debris[vIdx], dCount, false);
    }

    // 11) Translucent voxel pass (glass slits, glowing inner hangar portal)
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this._drawSingle(this.meshes.flagship, st.flagMat, [0, 0, 0, 0], true);
    this._drawSingle(this.meshes.hangar, st.flagMat, [0, 0, 0, 0], true);

    // 12) Emit & draw Volumetric Thruster Plumes, Weapons, Shock Rings, Dust!
    const backDir = [0, 0, -1];
    for (const th of this.assets.flagship.thrusters) {
      const nw = mat4TransformPoint(st.flagMat, th.pos);
      emitThrusterPlume(this.beamStream, this.spriteStream, nw, backDir, th.radius, st.thrustBoost, t, cam.pos, camRight, camUp);
    }
    for (const gs of st.guardStates) {
      for (const th of this.assets.guard.thrusters) {
        const nw = mat4TransformPoint(gs.mat, th.pos);
        emitThrusterPlume(this.beamStream, this.spriteStream, nw, backDir, th.radius, st.thrustBoost * 0.9, t, cam.pos, camRight, camUp);
      }
    }
    for (const vs of st.vanguardStates) {
      for (const th of this.assets.vanguard.thrusters) {
        const nw = mat4TransformPoint(vs.mat, th.pos);
        emitThrusterPlume(this.beamStream, this.spriteStream, nw, backDir, th.radius, st.thrustBoost * 0.95, t, cam.pos, camRight, camUp);
      }
    }
    for (const ss of st.shuttleStates) {
      const nw = [ss.pos[0] - ss.fwd[0] * 13, ss.pos[1] - ss.fwd[1] * 13, ss.pos[2] - ss.fwd[2] * 13];
      emitThrusterPlume(this.beamStream, this.spriteStream, nw, [-ss.fwd[0], -ss.fwd[1], -ss.fwd[2]], 2.1, st.thrustBoost * 0.6, t, cam.pos, camRight, camUp);
    }

    // Hero Weapon 1: Flagship Main Beam Cannon (charge orb, concentric rings, helical plasma core + sheath!)
    if (st.beamCharge > 0.01) {
      const orbR = 14 + st.beamCharge * 38;
      this.spriteStream.addSprite(st.beamOrigin, camRight, camUp, orbR, 0.35, 0.92, 1.0, st.beamCharge * 1.15);
      this.beamStream.addRing(st.beamOrigin, [0, 0, 1], 18 + (1 - st.beamCharge) * 26, 2.2, 24, 0.25, 0.88, 1.0, st.beamCharge * 0.9);
    }
    if (st.beamActive > 0.01) {
      const bw = (9.5 + 1.8 * Math.sin(t * 28.0)) * st.beamActive;
      this.beamStream.addSegment(st.beamOrigin, st.beamTarget, bw * 2.8, bw * 3.1, cam.pos, 0.14, 0.72, 1.0, st.beamActive * 0.95, 0.0, 1.0);
      this.beamStream.addSegment(st.beamOrigin, st.beamTarget, bw * 1.25, bw * 1.4, cam.pos, 0.78, 0.97, 1.0, st.beamActive * 1.35, 0.0, 1.0);
      // Travelling shock rings marching along beam!
      for (let r = 0; r < 4; r++) {
        const u = ((t * 1.8 + r * 0.25) % 1.0);
        const rp = v3Lerp(st.beamOrigin, st.beamTarget, u);
        this.beamStream.addRing(rp, [0, 0, 1], 14 + u * 22, 1.8, 20, 0.4, 0.94, 1.0, (1 - u * 0.6) * st.beamActive * 0.8);
      }
      this.spriteStream.addSprite(st.beamTarget, camRight, camUp, 68 * st.beamActive, 0.65, 0.94, 1.0, st.beamActive * 1.05);
      this.spriteStream.addSprite(st.beamTarget, camRight, camUp, 118 * st.beamActive, 1.0, 0.62, 0.25, st.beamActive * 0.55);
    }

    // Hero Weapon 2: Flagship Pulse Turret Bolts
    for (let i = 0; i < st.pulseBolts.length; i++) {
      const b = st.pulseBolts[i];
      if (!b.hit) {
        this.beamStream.addSegment(b.p0, b.p1, 5.2, 3.2, cam.pos, 0.25, 0.88, 1.0, 1.15, 0.05, 0.98);
        this.spriteStream.addSprite(b.p1, camRight, camUp, 9.5, 0.72, 0.96, 1.0, 0.95);
      } else {
        const f = Math.max(0, 1 - b.age / 0.35);
        this.spriteStream.addSprite(b.pos, camRight, camUp, 26 + b.age * 45, 0.45, 0.92, 1.0, f * 0.9);
      }
    }

    // Hero Weapon 3: Guard Frigate CIWS Rapid Amber Tracers
    for (let i = 0; i < st.ciwsTracers.length; i++) {
      const c = st.ciwsTracers[i];
      if (!c.hit) {
        this.beamStream.addSegment(c.p0, c.p1, 1.8, 1.2, cam.pos, 1.0, 0.78, 0.34, 0.95, 0.05, 0.95);
      } else {
        const f = Math.max(0, 1 - c.age / 0.18);
        this.spriteStream.addSprite(c.p0, camRight, camUp, 12 + c.age * 30, 1.0, 0.65, 0.22, f * 0.85);
      }
    }

    // Hero Weapon 4: Vanguard Missile Curved Exhaust Trails
    for (let i = 0; i < st.missiles.length; i++) {
      const m = st.missiles[i];
      const fade = m.fade !== undefined ? m.fade : 1.0;
      if (m.trail) {
        emitCurvedTrail(this.beamStream, m.trail, 4.2, 1.0, 0.64, 0.22, fade * 0.82, cam.pos);
      }
      if (m.ignited) {
        this.spriteStream.addSprite(m.pos, camRight, camUp, 11.0, 1.0, 0.78, 0.38, 0.95);
      }
    }

    // Rolling impact blasts & shockwave rings
    for (let i = 0; i < st.blasts.length; i++) {
      const bl = st.blasts[i];
      const u = Math.min(1, bl.age / bl.dur);
      const fade = (1 - u) * (1 - u);
      this.spriteStream.addSprite(bl.pos, camRight, camUp, bl.scale * (0.45 + u * 1.1), bl.color[0], bl.color[1], bl.color[2], fade * 1.1);
      this.beamStream.addRing(bl.pos, [0.3, 1.0, 0.2], bl.scale * (0.3 + u * 2.1), 4.0 * (1 - u * 0.6), 26, bl.color[0], bl.color[1], bl.color[2], fade * 0.85);
    }

    // Ambient Space Dust velocity streaks
    emitSpaceDust(this.beamStream, this.dustPts, st.travelZ, st.accel, cam.pos, lights);

    // Draw additive FX streams!
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.disable(gl.CULL_FACE);
    this._uploadAndDrawFX(this.beamStream, this.beamFX, this.progBeam, true, t);
    this._uploadAndDrawFX(this.spriteStream, this.spriteFX, this.progFx, false, t);

    // 13) Contoured Fleet-Wide Energy Shields (ALL 33 warships in 1 instanced draw call!)
    let shCount = 0;
    const packShield = (mat, sx, sy, sz, sh, phase) => {
      if (sh.opacity <= 0.005) return;
      const m = mat4Create();
      // Scale unit sphere to wrap each hull class with generous clear standoff
      const sm = mat4Create();
      mat4FromTRS(sm, [0, 0, 0], 0, 0, 0, sx, sy, sz);
      mat4Mul(m, mat, sm);
      this._packInst(shCount++, m, sh.deploy, sh.opacity, 1.0, phase);
    };
    packShield(st.flagMat, 260, 148, 600, st.flagShield, 0.0);
    for (const gs of st.guardStates) packShield(gs.mat, 66, 40, 118, gs.shield, gs.phase);
    for (const vs of st.vanguardStates) packShield(vs.mat, 74, 34, 128, vs.shield, vs.phase);

    if (shCount > 0) {
      gl.useProgram(this.progShield);
      gl.uniformMatrix4fv(this.uSh.uViewProj, false, this.viewProj);
      gl.uniform3fv(this.uSh.uCamPos, cam.pos);
      gl.uniform1f(this.uSh.uTime, t);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instData.subarray(0, shCount * 20));
      gl.bindVertexArray(this.shieldVAO.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, this.shieldVAO.indexCount, gl.UNSIGNED_INT, 0, shCount);
    }

    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
  }

  _renderBridge(cam, st, camRight, camUp, t) {
    const gl = this.gl;
    const winLights = [
      { pos: [0, 8, 12],  range: 150, col: [0.16, 0.82, 1.0], intensity: 1.85 },
      { pos: [42, 14, 0], range: 95,  col: [1.0, 0.62, 0.22], intensity: 1.25 },
      { pos: [-42, 14, 0], range: 95, col: [1.0, 0.62, 0.22], intensity: 1.25 },
    ];
    this._bindVoxelGlobals(
      cam.pos, winLights, 0.0008, [0.006, 0.012, 0.025],
      [0.65, 0.68, 0.72], [0.045, 0.078, 0.135], [0.022, 0.032, 0.055],
      t, 0, 2.0
    );

    const shiftOut = mat4Create();
    mat4FromTRS(shiftOut, [0, -10, 320], 0, 0, 0, 0.55);
    let vgIdx = 0;
    for (let i = 0; i < 6; i++) {
      const m = mat4Create();
      mat4Mul(m, shiftOut, st.vanguardStates[i].mat);
      this._packInst(vgIdx++, m, 0, 0.4, 0, 0);
    }
    this._drawInstanced(this.meshes.vanguard, vgIdx, false);

    const ident = mat4Create();
    this._drawSingle(this.meshes.bridge, ident, [0, 0, 0, 0], false);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this._drawSingle(this.meshes.bridge, ident, [0, 0, 0, 0], true);

    emitBridgeHologram(this.beamStream, this.spriteStream, this.assets.bridge.holoOrigin, t, cam.pos, camRight, camUp);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.disable(gl.CULL_FACE);
    this._uploadAndDrawFX(this.beamStream, this.beamFX, this.progBeam, true, t);
    this._uploadAndDrawFX(this.spriteStream, this.spriteFX, this.progFx, false, t);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
  }

  _renderReactor(cam, camRight, camUp, t) {
    const gl = this.gl;
    const pulse = 0.85 + 0.25 * Math.sin(t * 2.4);
    const lights = [
      { pos: [0, 0, 0],   range: 280, col: [0.18, 0.84, 1.0], intensity: 2.35 * pulse },
      { pos: [0, 72, 0],  range: 210, col: [1.0, 0.56, 0.16], intensity: 1.55 },
      { pos: [0, -72, 0], range: 210, col: [0.22, 0.78, 1.0], intensity: 1.45 },
    ];
    this._bindVoxelGlobals(
      cam.pos, lights, 0.0009, [0.006, 0.015, 0.032],
      [0.18, 0.26, 0.36], [0.032, 0.062, 0.115], [0.018, 0.032, 0.058],
      t, 0, 3.0
    );

    const ident = mat4Create();
    this._drawSingle(this.meshes.reactor, ident, [0, 0, 0, 0], false);

    for (let i = 0; i < this.meshes.reactorRings.length; i++) {
      const r = this.meshes.reactorRings[i];
      mat4FromTRS(this.tmpMat, [0, r.y, 0], t * r.speed, r.tiltX * Math.sin(t * 0.4 + i), r.tiltZ, 1);
      this._drawSingle(r.gpu, this.tmpMat, [0, 0, 0, 0], false);
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this._drawSingle(this.meshes.reactor, ident, [0, 0, 0, 0], true);

    for (let y = -90; y <= 90; y += 45) {
      this.spriteStream.addSprite([0, y, 0], camRight, camUp, 38 * pulse, 0.16, 0.80, 1.0, 0.28);
    }
    this.beamStream.addRing([0, ((t * 36) % 180) - 90, 0], [0, 1, 0], 30, 1.6, 28, 0.28, 0.90, 1.0, 0.65);
    this.beamStream.addRing([0, 90 - ((t * 28) % 180), 0], [0, 1, 0], 36, 1.4, 28, 1.0, 0.62, 0.18, 0.55);

    gl.blendFunc(gl.ONE, gl.ONE);
    gl.disable(gl.CULL_FACE);
    this._uploadAndDrawFX(this.beamStream, this.beamFX, this.progBeam, true, t);
    this._uploadAndDrawFX(this.spriteStream, this.spriteFX, this.progFx, false, t);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
  }

  _renderConduit(cam, camRight, camUp, t) {
    const gl = this.gl;
    const waveZ = -180 + ((t * 145) % 360);
    const lights = [
      { pos: [0, 4, waveZ], range: 190, col: [0.18, 0.86, 1.0], intensity: 2.2 },
      { pos: [0, 2, 182],   range: 240, col: [0.32, 0.90, 1.0], intensity: 2.7 },
      { pos: [0, -10, -80], range: 160, col: [1.0, 0.58, 0.20], intensity: 1.2 },
    ];
    this._bindVoxelGlobals(
      cam.pos, lights, 0.0010, [0.006, 0.014, 0.028],
      [0.18, 0.26, 0.36], [0.032, 0.062, 0.11], [0.018, 0.030, 0.052],
      t, 0.85, 4.0
    );

    const ident = mat4Create();
    this._drawSingle(this.meshes.conduit, ident, [0, 0, 0, 0], false);

    // Animated rhythmic abstract compression clamps closing/retracting along flanks!
    for (let i = 0; i < this.assets.conduit.clampZs.length; i++) {
      const cz = this.assets.conduit.clampZs[i];
      const stroke = Math.sin(t * 2.1 + i * 1.15) * 6.5;
      // Port & starboard clamps mirror cleanly
      mat4FromTRS(this.tmpMat, [22 - stroke, 4, cz], 0, 0, 0, 1);
      this._drawSingle(this.meshes.conduitClamp, this.tmpMat, [0, 0, 0, 0], false);
      mat4FromTRS(this.tmpMat, [-22 + stroke, 4, cz], 0, Math.PI, 0, 1);
      this._drawSingle(this.meshes.conduitClamp, this.tmpMat, [0, 0, 0, 0], false);
    }

    // Marching glowing energy slug blocks racing along floor & ceiling rails!
    for (let i = 0; i < 6; i++) {
      const sz = -180 + ((t * 95 + i * 62) % 368);
      mat4FromTRS(this.tmpMat, [0, -24, sz], 0, 0, 0, 1);
      this._drawSingle(this.meshes.conduitSlug, this.tmpMat, [0, 0, 1.2, 0], false);
      this._drawSingle(this.meshes.conduitSlug, this.tmpMat, [0, 0, 1.2, 0], true);
      const sz2 = -180 + ((t * 95 + i * 62 + 31) % 368);
      mat4FromTRS(this.tmpMat, [0, 28, sz2], 0, 0, Math.PI, 1);
      this._drawSingle(this.meshes.conduitSlug, this.tmpMat, [0, 0, 1.2, 0], false);
      this._drawSingle(this.meshes.conduitSlug, this.tmpMat, [0, 0, 1.2, 0], true);
      this.spriteStream.addSprite([0, -24, sz], camRight, camUp, 14, 0.25, 0.88, 1.0, 0.65);
    }

    // Distant blinding Main Cannon Firing Chamber beacon
    this.spriteStream.addSprite([0, 2, 182], camRight, camUp, 44, 0.55, 0.94, 1.0, 0.95);
    this.beamStream.addRing([0, 2, 178], [0, 0, 1], 18 + Math.sin(t * 4.0) * 3, 2.0, 24, 0.35, 0.92, 1.0, 0.78);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    this._uploadAndDrawFX(this.beamStream, this.beamFX, this.progBeam, true, t);
    this._uploadAndDrawFX(this.spriteStream, this.spriteFX, this.progFx, false, t);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
  }
}
