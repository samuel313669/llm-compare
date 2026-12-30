// WebGL2 render engine: shadow map pass, planar water reflection FBO, cel-shaded opaque, ink outlines, water cutaway, glass, god rays, and dynamic FX batching.

import { m4, v3 } from './math.js';
import { createShaderPrograms } from './shaders.js';
import { MeshBuilder } from './geometry.js';

function createShadowFBO(gl, size = 2048) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex, size };
}

function createReflectionFBO(gl, w = 512, h = 512) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const rbo = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, rbo);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);

  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rbo);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex, w, h };
}

function createSkyCube(gl) {
  const m = new MeshBuilder();
  m.addBox(0, 0, 0, 2, 2, 2, [1, 1, 1]);
  return m.build(gl);
}

export class DynamicFXBatch {
  constructor(gl, maxVerts = 24000) {
    this.gl = gl;
    this.maxVerts = maxVerts;
    this.data = new Float32Array(maxVerts * 7); // x,y,z, r,g,b, a
    this.count = 0;

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 24);
    gl.bindVertexArray(null);
  }

  reset() {
    this.count = 0;
  }

  _v(x, y, z, r, g, b, a) {
    if (this.count >= this.maxVerts) return;
    const o = this.count * 7;
    this.data[o] = x;
    this.data[o + 1] = y;
    this.data[o + 2] = z;
    this.data[o + 3] = r;
    this.data[o + 4] = g;
    this.data[o + 5] = b;
    this.data[o + 6] = a;
    this.count++;
  }

  addQuad(p0, p1, p2, p3, col, alpha) {
    if (this.count + 6 > this.maxVerts) return;
    this._v(p0[0], p0[1], p0[2], col[0], col[1], col[2], alpha);
    this._v(p1[0], p1[1], p1[2], col[0], col[1], col[2], alpha);
    this._v(p2[0], p2[1], p2[2], col[0], col[1], col[2], alpha);
    this._v(p0[0], p0[1], p0[2], col[0], col[1], col[2], alpha);
    this._v(p2[0], p2[1], p2[2], col[0], col[1], col[2], alpha);
    this._v(p3[0], p3[1], p3[2], col[0], col[1], col[2], alpha);
  }

  addBillboard(center, camRight, camUp, w, h, col, alpha, rot = 0) {
    const hw = w * 0.5, hh = h * 0.5;
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const rx = [
      (camRight[0] * cr + camUp[0] * sr) * hw,
      (camRight[1] * cr + camUp[1] * sr) * hw,
      (camRight[2] * cr + camUp[2] * sr) * hw,
    ];
    const uy = [
      (-camRight[0] * sr + camUp[0] * cr) * hh,
      (-camRight[1] * sr + camUp[1] * cr) * hh,
      (-camRight[2] * sr + camUp[2] * cr) * hh,
    ];
    this.addQuad(
      [center[0] - rx[0] - uy[0], center[1] - rx[1] - uy[1], center[2] - rx[2] - uy[2]],
      [center[0] + rx[0] - uy[0], center[1] + rx[1] - uy[1], center[2] + rx[2] - uy[2]],
      [center[0] + rx[0] + uy[0], center[1] + rx[1] + uy[1], center[2] + rx[2] + uy[2]],
      [center[0] - rx[0] + uy[0], center[1] - rx[1] + uy[1], center[2] - rx[2] + uy[2]],
      col, alpha
    );
  }

  addStreak(p0, p1, camPos, thickness, col, alpha) {
    const dir = v3.sub(p1, p0);
    const mid = v3.lerp(p0, p1, 0.5);
    const toCam = v3.sub(camPos, mid);
    const side = v3.scale(v3.normalize(v3.cross(dir, toCam)), thickness * 0.5);
    this.addQuad(
      v3.sub(p0, side),
      v3.add(p0, side),
      v3.add(p1, side),
      v3.sub(p1, side),
      col, alpha
    );
  }

  addRing(cx, y, cz, rIn, rOut, segs, col, alpha) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      this.addQuad(
        [cx + c0 * rIn, y, cz + s0 * rIn],
        [cx + c0 * rOut, y, cz + s0 * rOut],
        [cx + c1 * rOut, y, cz + s1 * rOut],
        [cx + c1 * rIn, y, cz + s1 * rIn],
        col, alpha
      );
    }
  }

  uploadAndDraw(gl) {
    if (this.count === 0) return;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data.subarray(0, this.count * 7));
    gl.drawArrays(gl.TRIANGLES, 0, this.count);
    gl.bindVertexArray(null);
  }
}

export class RenderEngine {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('WebGL2 is unavailable in this browser.');
    }
    this.gl = gl;
    this.programs = createShaderPrograms(gl);
    this.shadowFBO = createShadowFBO(gl, 2048);
    this.reflFBO = createReflectionFBO(gl, 512, 512);
    this.skyMesh = createSkyCube(gl);
    this.fxBatch = new DynamicFXBatch(gl, 28000);
    this.fxAddBatch = new DynamicFXBatch(gl, 16000);

    this.viewMat = m4.create();
    this.projMat = m4.create();
    this.vpMat = m4.create();
    this.reflViewMat = m4.create();
    this.reflVPMat = m4.create();
    this.lightViewMat = m4.create();
    this.lightProjMat = m4.create();
    this.lightVPMat = m4.create();
    this.identityMat = m4.create();

    m4.ortho(this.lightProjMat, -18, 18, -18, 18, 2, 60);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.clearColor(0.86, 0.95, 0.96, 1.0);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  _drawMesh(mesh) {
    const gl = this.gl;
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, mesh.indexType, 0);
  }

  renderFrame(scene, cam, env, buildFX) {
    const gl = this.gl;
    this.resize();
    const w = this.canvas.width;
    const h = this.canvas.height;
    const aspect = w / Math.max(h, 1);

    const sunDir = v3.normalize(env.sunDir);
    const sunEye = v3.scale(sunDir, 28);
    m4.lookAt(this.lightViewMat, sunEye, [0, 0.2, -1], [0, 1, 0]);
    m4.multiply(this.lightVPMat, this.lightProjMat, this.lightViewMat);

    // 1. Directional Shadow Map Pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO.fbo);
    gl.viewport(0, 0, this.shadowFBO.size, this.shadowFBO.size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.programs.shadow.program);
    gl.uniformMatrix4fv(this.programs.shadow.uniforms.uLightVP, false, this.lightVPMat);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    for (const item of scene.opaqueItems) {
      if (!item.castShadow || item.hidden) continue;
      gl.uniformMatrix4fv(this.programs.shadow.uniforms.uModel, false, item.matrix || this.identityMat);
      this._drawMesh(item.mesh);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // Compute main camera matrices
    m4.lookAt(this.viewMat, cam.eye, cam.target, [0, 1, 0]);
    m4.perspective(this.projMat, cam.fov, aspect, 0.15, 220);
    m4.multiply(this.vpMat, this.projMat, this.viewMat);

    // 2. Planar Reflection FBO Pass (camera mirrored about y = 0 for posterized water + puddle reflections!)
    const reflEye = [cam.eye[0], -cam.eye[1], cam.eye[2]];
    const reflTarget = [cam.target[0], -cam.target[1], cam.target[2]];
    m4.lookAt(this.reflViewMat, reflEye, reflTarget, [0, 1, 0]);
    m4.multiply(this.reflVPMat, this.projMat, this.reflViewMat);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.reflFBO.fbo);
    gl.viewport(0, 0, this.reflFBO.w, this.reflFBO.h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // Sky dome into reflection
    this._drawSky(this.reflVPMat, reflEye, env);
    // Reflected opaque objects above y = -0.05
    this._drawOpaquePass(scene, this.reflVPMat, reflEye, env, -0.05, 1.0, false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // 3. Main Viewport Pass
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);

    // 3a. Sky dome
    this._drawSky(this.vpMat, cam.eye, env);

    // 3b. Opaque cel-shaded world (buildings, interiors, quay, boats, lighthouse, hillside, props, animals)
    this._drawOpaquePass(scene, this.vpMat, cam.eye, env, 0.0, 0.0, true);

    // 3c. Anime inverted-hull ink outlines
    this._drawOutlinePass(scene, this.vpMat, cam.eye, env);

    // 3d. Quay wet rain puddles (with real reflections!)
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    this._drawPuddles(scene, this.vpMat, env);

    // 3e. Harbor cutaway water sidewalls & translucent posterized water surface
    this._drawWater(scene, this.vpMat, cam.eye, env);

    // 3f. Clear glass windows & transparent umbrella canopy
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this._drawGlass(scene, this.vpMat, cam.eye, env);

    // 3g. Soft volumetric sunshower god rays & lighthouse daylight beam (additive)
    gl.blendFunc(gl.ONE, gl.ONE);
    this._drawGodRays(scene, this.vpMat, env);

    // 3h. Dynamic rain streaks, drips, puddle ripples, tetrapod foam puffs & sea mist
    if (buildFX) {
      this.fxBatch.reset();
      this.fxAddBatch.reset();
      const camFwd = v3.normalize(v3.sub(cam.target, cam.eye));
      const camRight = v3.normalize(v3.cross(camFwd, [0, 1, 0]));
      const camUp = v3.normalize(v3.cross(camRight, camFwd));
      buildFX(this.fxBatch, this.fxAddBatch, cam.eye, camRight, camUp, env);

      gl.useProgram(this.programs.fx.program);
      gl.uniformMatrix4fv(this.programs.fx.uniforms.uVP, false, this.vpMat);

      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.fxBatch.uploadAndDraw(gl);

      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      this.fxAddBatch.uploadAndDraw(gl);
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.bindVertexArray(null);
  }

  _drawSky(vp, eye, env) {
    const gl = this.gl;
    const p = this.programs.sky;
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(p.program);
    gl.uniformMatrix4fv(p.uniforms.uVP, false, vp);
    gl.uniform3fv(p.uniforms.uCamPos, eye);
    gl.uniform3fv(p.uniforms.uSunDir, env.sunDir);
    gl.uniform1f(p.uniforms.uTime, env.time);
    gl.uniform1f(p.uniforms.uRainbow, env.rainbow);
    gl.uniform1f(p.uniforms.uCloudDim, env.cloudDim);
    this._drawMesh(this.skyMesh);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
  }

  _drawOpaquePass(scene, vp, eye, env, clipY, clipSign, drawDoubleSided) {
    const gl = this.gl;
    const p = this.programs.cel;
    const u = p.uniforms;
    gl.useProgram(p.program);
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniformMatrix4fv(u.uLightVP, false, this.lightVPMat);
    gl.uniform3fv(u.uCamPos, eye);
    gl.uniform3fv(u.uSunDir, env.sunDir);
    gl.uniform3fv(u.uSunColor, env.sunColor);
    gl.uniform3fv(u.uSkyColor, env.skyColor);
    gl.uniform3fv(u.uShadowTint, env.shadowTint);
    gl.uniform3fv(u.uFogColor, env.fogColor);
    gl.uniform1f(u.uFogStart, env.fogStart);
    gl.uniform1f(u.uFogEnd, env.fogEnd);
    gl.uniform1f(u.uClipY, clipY);
    gl.uniform1f(u.uClipSign, clipSign);
    gl.uniform1f(u.uTime, env.time);
    gl.uniform2fv(u.uCloudCenter, env.cloudCenter);
    gl.uniform1f(u.uCloudStrength, env.cloudStrength);
    gl.uniform2fv(u.uWindDir, env.windDir);
    gl.uniform1f(u.uWindStrength, env.windStrength);
    gl.uniform1f(u.uShadowBias, 0.0022);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowFBO.tex);
    gl.uniform1i(u.uShadowMap, 1);

    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(u.uTex, 0);

    for (const item of scene.opaqueItems) {
      if (item.hidden) continue;
      if (item.doubleSided && !drawDoubleSided) continue;
      if (item.doubleSided) gl.disable(gl.CULL_FACE);
      else {
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
      }
      gl.bindTexture(gl.TEXTURE_2D, item.tex || scene.textures.white);
      gl.uniformMatrix4fv(u.uModel, false, item.matrix || this.identityMat);
      gl.uniform3fv(u.uBaseColor, item.color || [1, 1, 1]);
      gl.uniform1f(u.uWetness, item.wetness ?? 0.25);
      gl.uniform1f(u.uEmissive, item.emissive ?? 0.0);
      gl.uniform3fv(u.uEmissiveColor, item.emissiveColor || [1, 1, 1]);
      gl.uniform1f(u.uCaustics, item.caustics ?? 0.0);
      gl.uniform1f(u.uAlpha, item.alpha ?? 1.0);
      gl.uniform1f(u.uDoubleSideLight, item.doubleSided ? 1.0 : 0.0);
      gl.uniform1f(u.uUnderwaterTint, item.underwaterTint ?? 1.0);
      gl.uniform1f(u.uSwayAmp, item.swayAmp ?? 0.0);
      gl.uniform1f(u.uSwayFreq, item.swayFreq ?? 1.8);
      this._drawMesh(item.mesh);
    }
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
  }

  _drawOutlinePass(scene, vp, eye, env) {
    const gl = this.gl;
    const p = this.programs.outline;
    const u = p.uniforms;
    gl.useProgram(p.program);
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform3fv(u.uCamPos, eye);
    gl.uniform3fv(u.uOutlineColor, env.outlineColor);
    gl.uniform3fv(u.uFogColor, env.fogColor);
    gl.uniform1f(u.uFogStart, env.fogStart);
    gl.uniform1f(u.uFogEnd, env.fogEnd);
    gl.uniform1f(u.uClipY, 0.0);
    gl.uniform1f(u.uClipSign, 0.0);
    gl.uniform1f(u.uTime, env.time);
    gl.uniform2fv(u.uWindDir, env.windDir);
    gl.uniform1f(u.uWindStrength, env.windStrength);

    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);
    for (const item of scene.opaqueItems) {
      if (item.hidden || item.noOutline) continue;
      gl.uniformMatrix4fv(u.uModel, false, item.matrix || this.identityMat);
      gl.uniform1f(u.uOutlineWidth, item.outlineWidth ?? 0.017);
      gl.uniform1f(u.uSwayAmp, item.swayAmp ?? 0.0);
      gl.uniform1f(u.uSwayFreq, item.swayFreq ?? 1.8);
      this._drawMesh(item.mesh);
    }
    gl.cullFace(gl.BACK);
  }

  _drawPuddles(scene, vp, env) {
    const gl = this.gl;
    const p = this.programs.puddle;
    const u = p.uniforms;
    gl.useProgram(p.program);
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform1f(u.uTime, env.time);
    gl.uniform1f(u.uRainStrength, env.rainStrength);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.reflFBO.tex);
    gl.uniform1i(u.uReflTex, 0);
    for (const pud of scene.puddles) {
      gl.uniformMatrix4fv(u.uModel, false, pud.matrix || this.identityMat);
      this._drawMesh(pud.mesh);
    }
  }

  _drawWater(scene, vp, eye, env) {
    const gl = this.gl;
    // Cutaway translucent water walls first
    const ps = this.programs.waterSide;
    gl.useProgram(ps.program);
    gl.uniformMatrix4fv(ps.uniforms.uVP, false, vp);
    gl.uniform3fv(ps.uniforms.uCamPos, eye);
    gl.uniform1f(ps.uniforms.uTime, env.time);
    gl.uniform3fv(ps.uniforms.uFogColor, env.fogColor);
    gl.uniform1f(ps.uniforms.uFogStart, env.fogStart);
    gl.uniform1f(ps.uniforms.uFogEnd, env.fogEnd);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    for (const ws of scene.waterSides) {
      gl.uniformMatrix4fv(ps.uniforms.uModel, false, ws.matrix || this.identityMat);
      this._drawMesh(ws.mesh);
    }

    // Harbor & distant sea surface
    const pw = this.programs.water;
    const u = pw.uniforms;
    gl.useProgram(pw.program);
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform3fv(u.uCamPos, eye);
    gl.uniform3fv(u.uSunDir, env.sunDir);
    gl.uniform3fv(u.uFogColor, env.fogColor);
    gl.uniform1f(u.uFogStart, env.fogStart);
    gl.uniform1f(u.uFogEnd, env.fogEnd);
    gl.uniform1f(u.uTime, env.time);
    gl.uniform1f(u.uRainStrength, env.rainStrength);
    gl.uniform1f(u.uGustPos, env.gustPos);
    gl.uniform1f(u.uGustStrength, env.windStrength);
    gl.uniform2fv(u.uCloudCenter, env.cloudCenter);
    gl.uniform1f(u.uCloudStrength, env.cloudStrength);
    gl.uniform3fv(u.uWakeBoat, env.wakeBoat);
    gl.uniform1f(u.uWakeYaw, env.wakeYaw);
    gl.uniform4fv(u.uRipples, env.ripplesFlat);
    gl.uniform4fv(u.uBoatFoot, env.boatFootFlat);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.reflFBO.tex);
    gl.uniform1i(u.uReflTex, 0);

    for (const wItem of scene.waters) {
      gl.uniformMatrix4fv(u.uModel, false, wItem.matrix || this.identityMat);
      gl.uniform1f(u.uIsDistant, wItem.distant ? 1.0 : 0.0);
      this._drawMesh(wItem.mesh);
    }
  }

  _drawGlass(scene, vp, eye, env) {
    const gl = this.gl;
    const p = this.programs.glass;
    const u = p.uniforms;
    gl.useProgram(p.program);
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform3fv(u.uCamPos, eye);
    gl.uniform3fv(u.uSunDir, env.sunDir);
    gl.uniform1f(u.uTime, env.time);
    gl.disable(gl.CULL_FACE);
    for (const item of scene.glassItems) {
      if (item.hidden) continue;
      gl.uniformMatrix4fv(u.uModel, false, item.matrix || this.identityMat);
      gl.uniform3fv(u.uTint, item.tint || [0.78, 0.94, 0.96]);
      gl.uniform1f(u.uOpacity, item.opacity ?? 0.22);
      gl.uniform1f(u.uRainDroplets, item.droplets ?? 0.25);
      this._drawMesh(item.mesh);
    }
  }

  _drawGodRays(scene, vp, env) {
    const gl = this.gl;
    const p = this.programs.godRay;
    const u = p.uniforms;
    gl.useProgram(p.program);
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform1f(u.uTime, env.time);
    gl.disable(gl.CULL_FACE);
    for (const item of scene.godRays) {
      if (item.hidden) continue;
      const mult = item.isLighthouse ? env.lighthouseBeam : env.godRayFactor;
      if (mult <= 0.005) continue;
      gl.uniformMatrix4fv(u.uModel, false, item.matrix || this.identityMat);
      gl.uniform3fv(u.uColor, item.color || [1.0, 0.92, 0.72]);
      gl.uniform1f(u.uIntensity, (item.intensity ?? 0.16) * mult);
      this._drawMesh(item.mesh);
    }
  }
}
