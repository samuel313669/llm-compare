/**
 * Multi-Pass WebGL2 Renderer:
 * Orchestrates 5 nested multi-scale 3D hardware sculptures, 4,096 instanced compute
 * pillars, structural data rivers, 2,400 GPU particle quanta, highlight bloom,
 * and Chapter V's live bit-depth quantization & shared-block microscaling shader.
 */

import {
  createGLContext,
  createProgram,
  FramebufferManager
} from './context.js';
import {
  SOLID_VS,
  INSTANCED_CORE_VS,
  SOLID_FS,
  FILAMENT_VS,
  FILAMENT_FS,
  PARTICLE_VS,
  PARTICLE_FS,
  FULLSCREEN_VS,
  BLOOM_FS,
  POST_FS
} from './shaders.js';
import { buildAllSceneModels } from './models.js';
import { Mat4, buildDollyCamera, clamp, smoothstep } from '../core/math.js';

export class WebGLArtRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = createGLContext(canvas);
    const gl = this.gl;

    this.fbo = new FramebufferManager(gl);

    // Compile shader suite
    this.solidProg = createProgram(gl, SOLID_VS, SOLID_FS, 'SolidPBR');
    this.instancedProg = createProgram(gl, INSTANCED_CORE_VS, SOLID_FS, 'InstancedPBR');
    this.filamentProg = createProgram(gl, FILAMENT_VS, FILAMENT_FS, 'Filaments');
    this.particleProg = createProgram(gl, PARTICLE_VS, PARTICLE_FS, 'Particles');
    this.bloomProg = createProgram(gl, FULLSCREEN_VS, BLOOM_FS, 'Bloom');
    this.postProg = createProgram(gl, FULLSCREEN_VS, POST_FS, 'PostFX');

    // Empty VAO for gl_VertexID fullscreen triangle passes
    this.emptyVao = gl.createVertexArray();

    // Build all 5 nested procedural 3D hardware sculptures & GPU particle buffers
    this.models = buildAllSceneModels(gl);

    // Reusable camera & transform matrices
    this.viewMat = Mat4.create();
    this.projMat = Mat4.create();
    this.viewProjMat = Mat4.create();
    this.cameraEye = new Float32Array(3);
    this.modelMat = Mat4.create();

    this.cssWidth = 1440;
    this.cssHeight = 900;
    this.pixelWidth = 1440;
    this.pixelHeight = 900;
    this.cursorWorld = new Float32Array([0, 0.1, 0]);
  }

  resize(cssWidth, cssHeight, dpr = 1) {
    this.cssWidth = Math.max(1, cssWidth);
    this.cssHeight = Math.max(1, cssHeight);
    const effectiveDpr = clamp(dpr, 1, 2);
    const pw = Math.min(3840, Math.max(16, Math.round(this.cssWidth * effectiveDpr)));
    const ph = Math.min(2160, Math.max(16, Math.round(this.cssHeight * effectiveDpr)));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.pixelWidth = pw;
    this.pixelHeight = ph;
    this.fbo.resize(pw, ph);
  }

  /**
   * Projects normalized cursor (-1..+1) onto horizontal silicon plane y = 0.1
   * using inverse ray-plane approximation from camera eye and target.
   */
  updateCursorWorld(sceneFrame, state) {
    const cam = sceneFrame.camera;
    const nx = state ? state.pointerNdcX.value : 0;
    const ny = state ? state.pointerNdcY.value : 0;
    const aspect = this.cssWidth / Math.max(1, this.cssHeight);
    const span = cam.orthoSpan;

    // Camera local right & forward projected onto XZ plane
    const cosY = Math.cos(cam.yaw);
    const sinY = Math.sin(cam.yaw);
    const rightX = cosY;
    const rightZ = -sinY;
    const upGroundX = -sinY;
    const upGroundZ = -cosY;

    const pitchScale = 1 / Math.max(0.35, Math.sin(cam.pitch));
    this.cursorWorld[0] = cam.targetX + (rightX * nx * aspect + upGroundX * ny * pitchScale) * span;
    this.cursorWorld[1] = 0.12;
    this.cursorWorld[2] = cam.targetZ + (rightZ * nx * aspect + upGroundZ * ny * pitchScale) * span;
  }

  render(sceneFrame, state) {
    const gl = this.gl;
    const aspect = this.cssWidth / Math.max(1, this.cssHeight);

    buildDollyCamera(
      this.viewMat,
      this.projMat,
      this.viewProjMat,
      this.cameraEye,
      sceneFrame.camera,
      aspect
    );
    this.updateCursorWorld(sceneFrame, state);

    const cursorStrength = (!state || state.exportMode)
      ? 0.45
      : (state.pointerActive ? 1.0 : 0.45);

    // =======================================================================
    // PASS 1: 3D ARCHITECTURAL SCENE -> OFFSCREEN FBO
    // =======================================================================
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo.sceneFbo);
    gl.viewport(0, 0, this.fbo.width, this.fbo.height);
    gl.clearColor(0.026, 0.030, 0.035, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);

    // Disable backface culling when section clipping is active so solid cut interior renders
    if (sceneFrame.clipPlaneX < 4.5) {
      gl.disable(gl.CULL_FACE);
    } else {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
    }

    // --- 1A. Solid Architectural Hardware Sculptures ---
    gl.useProgram(this.solidProg.program);
    const su = this.solidProg.uniforms;
    gl.uniformMatrix4fv(su.u_viewProj, false, this.viewProjMat);
    gl.uniform3fv(su.u_cameraPos, this.cameraEye);
    gl.uniform1f(su.u_time, sceneFrame.time);
    gl.uniform1f(su.u_clipPlaneX, sceneFrame.clipPlaneX);
    gl.uniform1f(su.u_cityMorph, sceneFrame.cityMorph);
    gl.uniform1f(su.u_computeLoad, sceneFrame.computeLoad);
    gl.uniform1f(su.u_tideFrontX, sceneFrame.tideFrontX);
    gl.uniform1f(su.u_hbmFlow, sceneFrame.hbmFlow);
    gl.uniform1f(su.u_seamFlow, sceneFrame.seamFlow);
    gl.uniform3fv(su.u_cursorWorld, this.cursorWorld);
    gl.uniform1f(su.u_cursorStrength, cursorStrength);

    const exp = sceneFrame.packageExplode;

    // Draw B200 Package Structural Layers (Explodable!)
    this.drawSolidMesh(this.models.bgaMesh, 0, -exp * 0.68, 0, 0, 0, 0, 1, 1, 1, 1.0);
    this.drawSolidMesh(this.models.substrateMesh, 0, -exp * 0.36, 0, 0, 0, 0, 1, 1, 1, 1.0);
    this.drawSolidMesh(this.models.interposerMesh, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1.0);
    this.drawSolidMesh(this.models.diesMesh, 0, exp * 0.32, 0, 0, 0, 0, 1, 1, 1, 1.0);
    this.drawSolidMesh(this.models.hbmMesh, 0, exp * 0.56, 0, 0, 0, 0, 1, 1, 1, 1.0);

    // Lid lifts cleanly out of view during internal chapters (Ch II-VI)
    const lidAlpha = clamp(1.0 - smoothstep(0.35, 0.92, sceneFrame.lidLift - exp * 0.45), 0, 1);
    if (lidAlpha > 0.01) {
      if (lidAlpha < 0.99) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      }
      const lidY = exp * 0.95 + Math.max(0, sceneFrame.lidLift - exp * 0.4) * 2.2;
      this.drawSolidMesh(this.models.lidMesh, 0, lidY, 0, 0, 0, 0, 1, 1, 1, lidAlpha);
      gl.disable(gl.BLEND);
    }

    // Chapter III: Rotating Polyhedral Task Crystal (fractures as swarmCycle progresses)
    if (sceneFrame.coreDive > 0.01) {
      const crystalScale = sceneFrame.coreDive * (1.0 - smoothstep(0.25, 0.78, sceneFrame.swarmCycle) * 0.65);
      if (crystalScale > 0.02) {
        this.drawSolidMesh(
          this.models.taskCrystalMesh,
          0.58,
          0.92 + Math.sin(sceneFrame.time * 2.0) * 0.04,
          0.14,
          sceneFrame.time * 0.8,
          sceneFrame.time * 1.1,
          0.35,
          crystalScale,
          crystalScale,
          crystalScale,
          1.0
        );
      }
    }

    // Chapter VI: Tensor Core Optical Loom Frames rising out of the SM Core
    if (sceneFrame.loomUnfold > 0.01) {
      const uLoom = sceneFrame.loomUnfold;
      this.drawSolidMesh(
        this.models.loomMesh,
        0,
        (1 - uLoom) * -0.25,
        0,
        0,
        0,
        0,
        0.35 + 0.65 * uLoom,
        uLoom,
        0.35 + 0.65 * uLoom,
        uLoom
      );
    }

    // Chapter VII-VIII: GB200 Grace Blackwell Superchip / 8-GPU HGX Compute Tray
    if (sceneFrame.trayReveal > 0.01) {
      this.drawBatchWithFade(this.models.trayMesh, sceneFrame.trayReveal);
    }

    // Chapter VII-VIII: GB200 NVL72 Full Liquid-Cooled Rack Monolith
    if (sceneFrame.rackReveal > 0.01) {
      this.drawBatchWithFade(this.models.rackMesh, sceneFrame.rackReveal);
    }

    // --- 1B. Hardware-Instanced 4,096 Compute Micro-Pillars & 36 Datacenter NVL72 Racks ---
    gl.useProgram(this.instancedProg.program);
    const iu = this.instancedProg.uniforms;
    gl.uniformMatrix4fv(iu.u_viewProj, false, this.viewProjMat);
    gl.uniform3fv(iu.u_cameraPos, this.cameraEye);
    gl.uniform1f(iu.u_time, sceneFrame.time);
    gl.uniform1f(iu.u_opacity, 1.0);
    gl.uniform1f(iu.u_clipPlaneX, sceneFrame.clipPlaneX);
    gl.uniform1f(iu.u_cityMorph, sceneFrame.cityMorph);
    gl.uniform1f(iu.u_coreDive, sceneFrame.coreDive);
    gl.uniform1f(iu.u_swarmCycle, sceneFrame.swarmCycle);
    gl.uniform1f(iu.u_computeLoad, sceneFrame.computeLoad);
    gl.uniform1f(iu.u_tideFrontX, sceneFrame.tideFrontX);
    gl.uniform1f(iu.u_hbmFlow, sceneFrame.hbmFlow);
    gl.uniform1f(iu.u_seamFlow, sceneFrame.seamFlow);
    gl.uniform1f(iu.u_datacenterReveal, sceneFrame.datacenterReveal);
    gl.uniform1f(iu.u_allReduceWave, sceneFrame.allReduceWave);
    gl.uniform3fv(iu.u_cursorWorld, this.cursorWorld);
    gl.uniform1f(iu.u_cursorStrength, cursorStrength);

    // Draw 4,096 compute pillars when close enough to package/die
    if (sceneFrame.camera.orthoSpan < 14.0 && exp < 0.25) {
      gl.bindVertexArray(this.models.coreInstanced.vao);
      gl.drawElementsInstanced(
        gl.TRIANGLES,
        this.models.coreInstanced.indexCount,
        gl.UNSIGNED_INT,
        0,
        this.models.coreInstanced.instanceCount
      );
    }

    // Draw 36 surrounding Datacenter NVL72 monolith racks
    if (sceneFrame.datacenterReveal > 0.01) {
      gl.bindVertexArray(this.models.datacenterInstanced.vao);
      gl.drawElementsInstanced(
        gl.TRIANGLES,
        this.models.datacenterInstanced.indexCount,
        gl.UNSIGNED_INT,
        0,
        this.models.datacenterInstanced.instanceCount
      );
    }
    gl.bindVertexArray(null);

    // --- 1C. Additive Luminous Structural Filaments, Loom Beams & NVLink Spine ---
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);

    gl.useProgram(this.filamentProg.program);
    const fu = this.filamentProg.uniforms;
    gl.uniformMatrix4fv(fu.u_viewProj, false, this.viewProjMat);
    gl.uniform1f(fu.u_time, sceneFrame.time);
    gl.uniform1f(fu.u_clipPlaneX, sceneFrame.clipPlaneX);
    gl.uniform1f(fu.u_seamFlow, sceneFrame.seamFlow);
    gl.uniform1f(fu.u_hbmFlow, sceneFrame.hbmFlow);
    gl.uniform1f(fu.u_computeLoad, sceneFrame.computeLoad);
    gl.uniform1f(fu.u_loomUnfold, sceneFrame.loomUnfold);
    gl.uniform1f(fu.u_inferencePhase, sceneFrame.inferencePhase);
    gl.uniform1f(fu.u_loomPluck, state ? state.loomPluckSpring.value : 0);
    gl.uniform1f(fu.u_trayReveal, sceneFrame.trayReveal);
    gl.uniform1f(fu.u_rackReveal, sceneFrame.rackReveal);
    gl.uniform1f(fu.u_allReduceWave, sceneFrame.allReduceWave);

    // Package rivers move gently with die explode offset
    this.drawFilamentMesh(this.models.packageFilaments, 0, exp * 0.32, 0, 1, 1, 1, 1.0);

    if (sceneFrame.loomUnfold > 0.01) {
      const uL = sceneFrame.loomUnfold;
      this.drawFilamentMesh(
        this.models.loomFilaments,
        0,
        (1 - uL) * -0.25,
        0,
        0.35 + 0.65 * uL,
        uL,
        0.35 + 0.65 * uL,
        uL
      );
    }
    if (sceneFrame.trayReveal > 0.01) {
      this.drawFilamentMesh(this.models.trayFilaments, 0, 0, 0, 1, 1, 1, sceneFrame.trayReveal);
    }
    if (sceneFrame.rackReveal > 0.01) {
      this.drawFilamentMesh(this.models.rackFilaments, 0, 0, 0, 1, 1, 1, sceneFrame.rackReveal);
    }
    if (sceneFrame.datacenterReveal > 0.01) {
      this.drawFilamentMesh(this.models.datacenterFilaments, 0, 0, 0, 1, 1, 1, sceneFrame.datacenterReveal);
    }

    // --- 1D. GPU-Instanced Luminous Optical Quanta (2,400 Diamonds) ---
    gl.useProgram(this.particleProg.program);
    const pu = this.particleProg.uniforms;
    gl.uniformMatrix4fv(pu.u_view, false, this.viewMat);
    gl.uniformMatrix4fv(pu.u_viewProj, false, this.viewProjMat);
    gl.uniform1f(pu.u_time, sceneFrame.time);
    gl.uniform1f(pu.u_coreDive, sceneFrame.coreDive);
    gl.uniform1f(pu.u_swarmCycle, sceneFrame.swarmCycle);
    gl.uniform1f(pu.u_hbmFlow, sceneFrame.hbmFlow);
    gl.uniform1f(pu.u_computeLoad, sceneFrame.computeLoad);
    gl.uniform1f(pu.u_loomUnfold, sceneFrame.loomUnfold);
    gl.uniform1f(pu.u_inferencePhase, sceneFrame.inferencePhase);
    gl.uniform1f(pu.u_motifIndex, state ? state.motifIndex : 1);
    gl.uniform1f(pu.u_datacenterReveal, sceneFrame.datacenterReveal);
    gl.uniform1f(pu.u_allReduceWave, sceneFrame.allReduceWave);
    gl.uniform3fv(pu.u_cursorWorld, this.cursorWorld);
    gl.uniform1f(pu.u_cursorStrength, cursorStrength);

    gl.bindVertexArray(this.models.particles.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.models.particles.instanceCount);
    gl.bindVertexArray(null);

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);

    // =======================================================================
    // PASS 2: QUARTER-RES HIGHLIGHT BLOOM
    // =======================================================================
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo.bloomFbo);
    gl.viewport(0, 0, this.fbo.bloomWidth, this.fbo.bloomHeight);
    gl.useProgram(this.bloomProg.program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fbo.sceneColorTex);
    gl.uniform1i(this.bloomProg.uniforms.u_sceneTex, 0);
    gl.uniform2f(
      this.bloomProg.uniforms.u_texelSize,
      1.0 / this.fbo.width,
      1.0 / this.fbo.height
    );

    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // =======================================================================
    // PASS 3: FINAL COMPOSITE + CHAPTER V PRECISION & BLOCK MICROSCALING
    // =======================================================================
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.pixelWidth, this.pixelHeight);
    gl.useProgram(this.postProg.program);
    const postU = this.postProg.uniforms;

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fbo.sceneColorTex);
    gl.uniform1i(postU.u_sceneTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.fbo.bloomTex);
    gl.uniform1i(postU.u_bloomTex, 1);

    gl.uniform2f(postU.u_resolution, this.pixelWidth, this.pixelHeight);
    gl.uniform1f(postU.u_time, sceneFrame.time);
    gl.uniform1f(postU.u_quantizeAmount, sceneFrame.quantizeAmount);
    gl.uniform1f(postU.u_microscaleAmount, sceneFrame.microscaleAmount);
    gl.uniform1f(postU.u_microscaleSweepX, sceneFrame.microscaleSweepX);

    // Interactive Microscaling Precision Loupe (active in Ch V when pointer moves or when pinned via [L])
    let loupeActive = 0;
    let loupeUvX = 0.54;
    let loupeUvY = 0.52;
    if (state && !state.exportMode) {
      const inCh5 = sceneFrame.precisionWeight * (state.pointerActive ? 0.95 : 0.0);
      loupeActive = clamp(Math.max(inCh5, state.loupeBoostSpring.value), 0, 1);
      loupeUvX = clamp(state.loupeNormX.value, 0.08, 0.92);
      loupeUvY = clamp(1.0 - state.loupeNormY.value, 0.08, 0.92);
    }
    const loupeRadiusPx = Math.min(this.pixelWidth, this.pixelHeight) * 0.17;
    gl.uniform2f(postU.u_loupeCenter, loupeUvX, loupeUvY);
    gl.uniform1f(postU.u_loupeRadius, loupeRadiusPx);
    gl.uniform1f(postU.u_loupeActive, loupeActive);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  drawSolidMesh(mesh, tx, ty, tz, rx, ry, rz, sx, sy, sz, opacity) {
    const gl = this.gl;
    Mat4.fromTranslationRotationScale(this.modelMat, tx, ty, tz, rx, ry, rz, sx, sy, sz);
    gl.uniformMatrix4fv(this.solidProg.uniforms.u_model, false, this.modelMat);
    gl.uniform1f(this.solidProg.uniforms.u_opacity, opacity);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
  }

  drawBatchWithFade(mesh, revealWeight) {
    const gl = this.gl;
    if (revealWeight < 0.99) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      const s = 0.92 + 0.08 * revealWeight;
      this.drawSolidMesh(mesh, 0, 0, 0, 0, 0, 0, s, s, s, revealWeight);
      gl.disable(gl.BLEND);
    } else {
      this.drawSolidMesh(mesh, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1.0);
    }
  }

  drawFilamentMesh(mesh, tx, ty, tz, sx, sy, sz, opacity) {
    const gl = this.gl;
    Mat4.fromTranslationRotationScale(this.modelMat, tx, ty, tz, 0, 0, 0, sx, sy, sz);
    gl.uniformMatrix4fv(this.filamentProg.uniforms.u_model, false, this.modelMat);
    gl.uniform1f(this.filamentProg.uniforms.u_opacity, opacity);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
  }

  flushSync() {
    this.gl.flush();
    this.gl.finish();
  }
}
