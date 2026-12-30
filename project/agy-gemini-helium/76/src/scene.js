// Master WebGL2 Scene Orchestrator: continuous 8-chapter scroll timeline, spring-damped interactions,
// offscreen FBO pipeline (main pass -> bloom ping-pong -> live precision/microscale/loupe composite),
// and 3D-to-2D anchor projection for aligned editorial SVG graphics.

import {
  clamp,
  lerp,
  smoothstep,
  bellCurve,
  rangeWindow,
  damp,
  m4Create,
  m4Identity,
  m4Mul,
  m4Perspective,
  m4LookAt,
  m4TRS,
  m4ProjectPoint,
  vLerp,
  vAdd,
  vScale,
  mulberry32,
} from './math.js';
import { createWebGL, createProgram, createFBO, createFullscreenQuad } from './gl/core.js';
import { createTextures } from './gl/textures.js';
import {
  HARDWARE_VS,
  HARDWARE_INSTANCED_VS,
  HARDWARE_FS,
  HARDWARE_INSTANCED_FS,
  FLOW_RIBBON_VS,
  FLOW_RIBBON_FS,
  PARTICLE_VS,
  PARTICLE_FS,
  FLOOR_VS,
  FLOOR_FS,
  QUAD_VS,
  BRIGHT_FS,
  BLUR_FS,
  COMPOSITE_FS,
} from './gl/shaders.js';
import { buildB200Package } from './models/b200Package.js';
import { buildComputeField } from './models/computeField.js';
import { buildTensorInference } from './models/tensorInference.js';
import { buildPlatforms } from './models/platforms.js';
import { buildRackAndHall } from './models/rackAndHall.js';

export class SiliconArtScene {
  constructor(canvas, onAnchorUpdate) {
    this.canvas = canvas;
    this.onAnchorUpdate = onAnchorUpdate;
    this.gl = createWebGL(canvas);
    this.textures = createTextures(this.gl);

    this.programs = {
      hw: createProgram(this.gl, HARDWARE_VS, HARDWARE_FS, 'hardware'),
      hwInst: createProgram(this.gl, HARDWARE_INSTANCED_VS, HARDWARE_INSTANCED_FS, 'hardwareInst'),
      flow: createProgram(this.gl, FLOW_RIBBON_VS, FLOW_RIBBON_FS, 'flowRibbon'),
      part: createProgram(this.gl, PARTICLE_VS, PARTICLE_FS, 'particles'),
      floor: createProgram(this.gl, FLOOR_VS, FLOOR_FS, 'floor'),
      bright: createProgram(this.gl, QUAD_VS, BRIGHT_FS, 'bright'),
      blur: createProgram(this.gl, QUAD_VS, BLUR_FS, 'blur'),
      comp: createProgram(this.gl, QUAD_VS, COMPOSITE_FS, 'composite'),
    };

    this.quad = createFullscreenQuad(this.gl);
    this.b200 = buildB200Package(this.gl);
    this.compute = buildComputeField(this.gl);
    this.tensor = buildTensorInference(this.gl);
    this.platforms = buildPlatforms(this.gl);
    this.rackHall = buildRackAndHall(this.gl);
    this.motes = this._buildAmbientMotes();

    // FBOs (created/resized lazily)
    this.sceneFbo = createFBO(this.gl, 1280, 720, { withDepth: true });
    this.bloomA = createFBO(this.gl, 320, 180, { withDepth: false });
    this.bloomB = createFBO(this.gl, 320, 180, { withDepth: false });

    // Reusable matrices
    this.matProj = m4Create();
    this.matView = m4Create();
    this.matVP = m4Create();
    this.matModel = m4Create();
    this.matParent = m4Create();

    // Persistent interactive state (survives across chapters and reverse scroll)
    this.state = {
      scroll: 0,           // smoothed scroll 0..1
      scrollTarget: 0,
      time: 0,
      paused: false,
      exportMode: false,

      // Interactive overrides (null = follow scroll choreography)
      userExplode: null,
      curExplode: 0,
      userCut: null,
      curCut: 0.5,
      cutActive: 0,
      feedMode: 'auto',    // 'auto' | 'starve' | 'balanced' | 'saturate'
      curFeedBias: 0,
      precisionTier: null, // null | 0..3
      curtainX: 0.52,
      curtainTarget: 0.52,
      loupeEnabled: false,
      curLoupe: 0,

      // Manual inertial orbit offset
      orbitYaw: 0,
      orbitPitch: 0,
      orbitYawTarget: 0,
      orbitPitchTarget: 0,
      orbitVelYaw: 0,
      orbitVelPitch: 0,

      // Pointer probe in normalized viewport space [0..1] (origin bottom-left for GL)
      pointerX: 0.5,
      pointerY: 0.5,
      pointerActive: 0,
      pointerTargetActive: 0,

      // Task shatter burst pulse
      burstPhase: 0.35,
      burstPulse: 0,
    };

    this.width = 1280;
    this.height = 720;
    this.dpr = 1;
    this.resize();
  }

  _buildAmbientMotes() {
    const gl = this.gl;
    const rng = mulberry32(990076);
    const count = 240;
    const seeds = new Float32Array(count * 3);
    const params = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      seeds[i * 3 + 0] = rng();
      seeds[i * 3 + 1] = rng();
      seeds[i * 3 + 2] = rng();
      params[i * 4 + 0] = 3.0 + rng() * 5.0;
      params[i * 4 + 1] = 0.25 + rng() * 0.55;
      params[i * 4 + 2] = rng();
      params[i * 4 + 3] = 0.0;
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const sb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, sb);
    gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const pb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pb);
    gl.bufferData(gl.ARRAY_BUFFER, params, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return { vao, count };
  }

  resize() {
    const gl = this.gl;
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    // Crisp high-DPI support up to 3840x2160 while respecting WebGL max buffer bounds
    const maxDim = Math.min(3840, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096);
    const dpr = Math.min(window.devicePixelRatio || 1, vw >= 3000 ? 1 : 2);
    const bw = Math.min(maxDim, Math.round(vw * dpr));
    const bh = Math.min(maxDim, Math.round(vh * dpr));
    if (this.canvas.width !== bw || this.canvas.height !== bh) {
      this.canvas.width = bw;
      this.canvas.height = bh;
    }
    this.width = bw;
    this.height = bh;
    this.dpr = dpr;
    this.sceneFbo.resize(bw, bh);

    // Keep bloom fast & velvety even at 4K / SwiftShader
    const bloomScale = Math.min(0.32, 512 / Math.max(bw, bh));
    const blW = Math.max(128, Math.round(bw * bloomScale));
    const blH = Math.max(72, Math.round(bh * bloomScale));
    this.bloomA.resize(blW, blH);
    this.bloomB.resize(blW, blH);
  }

  triggerBurst() {
    this.state.burstPhase = 0.02;
    this.state.burstPulse = 1.0;
  }

  resetCamera() {
    this.state.orbitYawTarget = 0;
    this.state.orbitPitchTarget = 0;
    this.state.orbitVelYaw = 0;
    this.state.orbitVelPitch = 0;
  }

  // Approximate cursor ray intersection onto horizontal plane y = 0.45 for silicon raking light
  _computeCursorWorld(eye, center) {
    const nx = this.state.pointerX * 2 - 1;
    const ny = this.state.pointerY * 2 - 1;
    return [center[0] + nx * 3.8, 0.55 + ny * 0.4, center[2] - ny * 2.8];
  }

  // Pure deterministic evaluation of visual weights & camera parameters from scroll s ∈ [0..1]
  _evaluateTimeline(s, t) {
    // Chapter windows (tight crisp handoffs so no two heavy models collide!)
    const ch01Hero = 1 - smoothstep(0.118, 0.156, s);
    const ch02Compute = rangeWindow(s, 0.152, 0.270, 0.024);
    const ch03Flow = rangeWindow(s, 0.272, 0.402, 0.022);
    const ch04Quant = rangeWindow(s, 0.400, 0.534, 0.022);
    const ch05Loom = rangeWindow(s, 0.530, 0.602, 0.020);
    const ch05Infer = rangeWindow(s, 0.600, 0.672, 0.020);
    const ch06Solo = rangeWindow(s, 0.670, 0.696, 0.012);
    const ch06Hgx = rangeWindow(s, 0.700, 0.736, 0.012);
    const ch06Gb = rangeWindow(s, 0.740, 0.772, 0.012);
    const ch06Rack = rangeWindow(s, 0.776, 0.824, 0.008);
    const ch07Hall = rangeWindow(s, 0.836, 0.938, 0.014);
    const ch08End = smoothstep(0.934, 0.972, s);

    // Master B200 visibility (hero in Ch 01, Ch 03 data flow, Ch 04 precision plate source, Ch 06 solo, Ch 08 return)
    const b200Vis = Math.max(ch01Hero, ch03Flow, ch04Quant, ch06Solo, ch08End);

    // Auto explode choreography in Ch 01 (opens smoothly, then settles flat to become city blueprint)
    const autoExplode = bellCurve(s, 0.056, 0.036) * 0.96 + bellCurve(s, 0.33, 0.048) * 0.24;
    const autoFlatten = bellCurve(s, 0.125, 0.024) * 0.68;
    const autoCityGlow = clamp(
      0.52 + bellCurve(s, 0.12, 0.055) * 0.9 + ch03Flow * 0.58 + ch04Quant * 0.52 + ch08End * 0.16,
      0.40,
      1.55
    );

    // Auto cross-section slice sweep across the twin-die seam in Ch 01
    const autoCutWindow = bellCurve(s, 0.082, 0.020);
    const autoCutPos = lerp(-2.6, 2.6, smoothstep(0.062, 0.102, s));

    // Precision quantization & microscale curtain choreography in Ch 04
    const quantPlateIn = smoothstep(0.404, 0.424, s) * (1 - smoothstep(0.518, 0.538, s));
    const autoQuantLevel = smoothstep(0.415, 0.468, s);
    const autoMicroMix = smoothstep(0.468, 0.492, s);
    const autoCurtain = lerp(0.88, 0.24, smoothstep(0.478, 0.520, s));

    // Camera choreography (eye, target, fov)
    const heroEye = [-1.45, 4.35, 9.15];
    const heroTarget = [-0.55, 0.32, 0];
    let eye = heroEye.slice();
    let target = heroTarget.slice();
    let fov = 35;

    if (s < 0.158) {
      const u1 = smoothstep(0.0, 0.056, s);
      const u2 = smoothstep(0.056, 0.098, s);
      const u3 = smoothstep(0.098, 0.158, s);
      eye = vLerp(heroEye, [5.4, 3.1, 6.2], u1);
      eye = vLerp(eye, [-4.8, 2.35, 5.8], u2);
      eye = vLerp(eye, [0.02, 8.2, 1.8], u3);
      target = vLerp(heroTarget, [0, 0.32, 0], u1);
      target = vLerp(target, [0, 0.35, 0], u2);
      target = vLerp(target, [0, 0.15, 0], u3);
      fov = lerp(35, 42, u3);
    } else if (s < 0.275) {
      const u = smoothstep(0.158, 0.275, s);
      eye = vLerp([0.2, 8.2, 10.6], [6.8, 4.2, 8.8], smoothstep(0, 0.55, u));
      eye = vLerp(eye, [-5.8, 3.4, 8.0], smoothstep(0.45, 1, u));
      target = vLerp([0, 0.2, 0], [0, 0.55, 0], bellCurve(u, 0.45, 0.45));
      fov = lerp(38, 44, u);
    } else if (s < 0.404) {
      const u = smoothstep(0.275, 0.404, s);
      eye = vLerp([-5.0, 3.6, 5.9], [4.4, 4.4, 5.9], u);
      target = vLerp([-0.25, 0.32, 0], [0.25, 0.28, 0], u);
      fov = 38;
    } else if (s < 0.534) {
      const u = smoothstep(0.404, 0.534, s);
      eye = vLerp([1.1, 6.2, 5.4], [-1.1, 6.0, 5.5], u);
      target = [0, 0.26, 0];
      fov = 36;
    } else if (s < 0.672) {
      const u = smoothstep(0.534, 0.602, s);
      const u2 = smoothstep(0.602, 0.672, s);
      eye = vLerp([0.3, 5.2, 6.0], [5.1, 3.35, 6.2], u);
      eye = vLerp(eye, [6.2, 2.55, -3.6], u2);
      target = vLerp([0, 0.25, 0], [0, 0.45, 0.2], u2);
      fov = lerp(38, 42, u2);
    } else if (s < 0.824) {
      if (s < 0.698) {
        const u = smoothstep(0.672, 0.698, s);
        eye = vLerp([0.6, 4.0, 6.8], [0.2, 5.6, 8.8], u);
        target = [0, 0.25, 0];
        fov = 38;
      } else if (s < 0.738) {
        const u = smoothstep(0.698, 0.738, s);
        eye = vLerp([-6.2, 7.6, 12.6], [6.2, 6.5, 11.8], u);
        target = [0, 0.2, 0];
        fov = 38;
      } else if (s < 0.774) {
        const u = smoothstep(0.738, 0.774, s);
        eye = vLerp([5.6, 5.2, 9.2], [-5.2, 4.4, 8.4], u);
        target = [0, 0.25, 0];
        fov = 38;
      } else {
        // Orbit cleanly around full hero NVL72 rack from front 3/4 to iconic rear copper cable spine!
        const u = smoothstep(0.774, 0.820, s);
        const ang = lerp(0.45, Math.PI - 0.42, u);
        const r = lerp(13.6, 12.6, u);
        eye = [Math.sin(ang) * r, lerp(4.7, 4.35, u), Math.cos(ang) * r];
        target = [0, 3.2, 0];
        fov = 40;
      }
    } else if (s < 0.935) {
      const u = smoothstep(0.824, 0.935, s);
      eye = [Math.sin(u * Math.PI) * 0.55, lerp(4.2, 3.2, u), lerp(14.5, -10.5, u)];
      target = [0, 3.2, lerp(-8.0, -32.0, u)];
      fov = lerp(46, 52, u);
    } else {
      const u = smoothstep(0.935, 1.0, s);
      eye = vLerp([0, 3.4, -2.0], heroEye, u);
      target = vLerp([0, 1.8, -10.0], heroTarget, u);
      fov = lerp(48, 35, u);
    }

    // Gentle living breathing drift (disabled cleanly when paused)
    const drift = this.state.paused ? 0 : 1;
    eye = [
      eye[0] + Math.sin(t * 0.28) * 0.14 * drift,
      eye[1] + Math.cos(t * 0.22) * 0.08 * drift,
      eye[2],
    ];

    // Subtle chromatic pulse during rapid scale transitions
    const chroma =
      bellCurve(s, 0.142, 0.025) * 0.75 +
      bellCurve(s, 0.532, 0.022) * 0.6 +
      bellCurve(s, 0.818, 0.026) * 0.85 +
      bellCurve(s, 0.935, 0.024) * 0.85;

    return {
      ch01Hero,
      ch02Compute,
      ch03Flow,
      ch04Quant,
      ch05Loom,
      ch05Infer,
      ch06Solo,
      ch06Hgx,
      ch06Gb,
      ch06Rack,
      ch07Hall,
      ch08End,
      b200Vis,
      autoExplode,
      autoFlatten,
      autoCityGlow,
      autoCutWindow,
      autoCutPos,
      quantPlateIn,
      autoQuantLevel,
      autoMicroMix,
      autoCurtain,
      eye,
      target,
      fov,
      chroma,
    };
  }

  _bindHardwareTextures(prog) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.textures.die);
    gl.uniform1i(prog.u.uDieTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.textures.interposer);
    gl.uniform1i(prog.u.uInterposerTex, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.textures.substrate);
    gl.uniform1i(prog.u.uSubstrateTex, 2);

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.textures.rackFace);
    gl.uniform1i(prog.u.uRackTex, 3);
  }

  _drawMesh(mesh) {
    const gl = this.gl;
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, mesh.indexType, 0);
  }

  _drawMeshInstanced(mesh, count) {
    const gl = this.gl;
    gl.bindVertexArray(mesh.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, mesh.count, mesh.indexType, 0, count);
  }

  stepAndRender(dt, forceExact = false) {
    const gl = this.gl;
    const st = this.state;
    const safeDt = clamp(dt, 0.001, 0.08);

    if (forceExact) {
      st.scroll = st.scrollTarget;
      st.curtainX = st.curtainTarget;
      st.curLoupe = st.loupeEnabled ? 1 : 0;
      st.orbitYaw = st.orbitYawTarget;
      st.orbitPitch = st.orbitPitchTarget;
      st.pointerActive = st.pointerTargetActive;
    } else {
      if (!st.paused) {
        st.time += safeDt;
        if (st.burstPulse > 0.001) {
          st.burstPhase = clamp(st.burstPhase + safeDt * 0.58, 0, 1);
          st.burstPulse = Math.max(0, st.burstPulse - safeDt * 0.55);
        }
      }
      st.scroll = damp(st.scroll, st.scrollTarget, 8.5, safeDt);
      st.curtainX = damp(st.curtainX, st.curtainTarget, 10, safeDt);
      st.curLoupe = damp(st.curLoupe, st.loupeEnabled ? 1 : 0, 10, safeDt);
      st.pointerActive = damp(st.pointerActive, st.pointerTargetActive, 6, safeDt);
      // Inertial orbit damping
      st.orbitYawTarget += st.orbitVelYaw * safeDt;
      st.orbitPitchTarget = clamp(st.orbitPitchTarget + st.orbitVelPitch * safeDt, -0.55, 0.72);
      st.orbitVelYaw *= Math.exp(-5.0 * safeDt);
      st.orbitVelPitch *= Math.exp(-5.0 * safeDt);
      st.orbitYaw = damp(st.orbitYaw, st.orbitYawTarget, 9, safeDt);
      st.orbitPitch = damp(st.orbitPitch, st.orbitPitchTarget, 9, safeDt);
    }

    const ev = this._evaluateTimeline(st.scroll, st.time);

    // Resolve user overrides vs automatic scroll choreography (persistent across chapters!)
    const targetExplode = st.userExplode !== null ? st.userExplode : ev.autoExplode;
    st.curExplode = forceExact ? targetExplode : damp(st.curExplode, targetExplode, 7.5, safeDt);

    const cutEnabled = st.userCut !== null ? 1.0 : (ev.autoCutWindow > 0.12 && ev.b200Vis > 0.25 ? 1.0 : 0.0);
    const targetCutPos = st.userCut !== null ? lerp(-2.7, 2.7, st.userCut) : ev.autoCutPos;
    st.curCut = forceExact ? targetCutPos : damp(st.curCut, targetCutPos, 9, safeDt);
    st.cutActive = forceExact ? cutEnabled : damp(st.cutActive, cutEnabled, 8, safeDt);

    const targetFeed =
      st.feedMode === 'starve' ? -0.95 :
      st.feedMode === 'saturate' ? 0.95 :
      st.feedMode === 'balanced' ? 0.0 :
      0.0;
    st.curFeedBias = forceExact ? targetFeed : damp(st.curFeedBias, targetFeed, 6.5, safeDt);

    // Apply user orbit offset around target
    const rel = [ev.eye[0] - ev.target[0], ev.eye[1] - ev.target[1], ev.eye[2] - ev.target[2]];
    const r = Math.hypot(rel[0], rel[1], rel[2]) || 1;
    const baseYaw = Math.atan2(rel[0], rel[2]);
    const basePitch = Math.asin(clamp(rel[1] / r, -0.96, 0.96));
    const yaw = baseYaw + st.orbitYaw;
    const pitch = clamp(basePitch + st.orbitPitch, -0.25, 1.48);
    const camEye = [
      ev.target[0] + Math.sin(yaw) * Math.cos(pitch) * r,
      ev.target[1] + Math.sin(pitch) * r,
      ev.target[2] + Math.cos(yaw) * Math.cos(pitch) * r,
    ];

    const aspect = this.width / Math.max(1, this.height);
    m4Perspective(this.matProj, (ev.fov * Math.PI) / 180, aspect, 0.2, 120);
    m4LookAt(this.matView, camEye, ev.target, [0, 1, 0]);
    m4Mul(this.matVP, this.matProj, this.matView);

    const cursorWorld = this._computeCursorWorld(camEye, ev.target);

    // ---------------- PASS 1: Main 3D Scene -> sceneFbo ----------------
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFbo.fbo);
    gl.viewport(0, 0, this.sceneFbo.w, this.sceneFbo.h);
    gl.clearColor(0.022, 0.028, 0.038, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);

    // Subtle gallery floor / Data Center obsidian hall floor
    const floorVis = Math.max(ev.ch07Hall, ev.ch01Hero * 0.45, ev.ch06Rack * 0.65);
    if (floorVis > 0.01) {
      const fp = this.programs.floor;
      gl.useProgram(fp.prog);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      m4TRS(this.matModel, [0, ev.ch07Hall > 0.1 || ev.ch06Rack > 0.1 ? 0 : -1.4, 0], [0, 0, 0], 1);
      gl.uniformMatrix4fv(fp.u.uModel, false, this.matModel);
      gl.uniformMatrix4fv(fp.u.uVP, false, this.matVP);
      gl.uniform3fv(fp.u.uCamPos, camEye);
      gl.uniform1f(fp.u.uTime, st.time);
      gl.uniform1f(fp.u.uOpacity, clamp(floorVis, 0, 1));
      gl.uniform1f(fp.u.uIsHall, ev.ch07Hall > 0.08 ? 1.0 : 0.0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.textures.floor);
      gl.uniform1i(fp.u.uFloorTex, 0);
      this._drawMesh(this.rackHall.hall.floor);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // Helper for standard hardware draw
    const useHw = (opacity, flatten = 0, clipOn = false, starveWave = 0) => {
      const p = this.programs.hw;
      gl.useProgram(p.prog);
      this._bindHardwareTextures(p);
      gl.uniformMatrix4fv(p.u.uVP, false, this.matVP);
      gl.uniform3fv(p.u.uCamPos, camEye);
      gl.uniform1f(p.u.uTime, st.time);
      gl.uniform1f(p.u.uCityGlow, ev.autoCityGlow);
      gl.uniform1f(p.u.uSeamPulse, 0.9 + 0.55 * ev.ch03Flow + 0.45 * bellCurve(st.scroll, 0.09, 0.05));
      gl.uniform1f(p.u.uFeedBias, st.curFeedBias);
      gl.uniform1f(p.u.uStarveWave, starveWave);
      gl.uniform1f(p.u.uThermalMix, clamp(ev.ch06Gb + ev.ch06Rack + ev.ch07Hall, 0.25, 1.2));
      gl.uniform1f(p.u.uOpacity, opacity);
      gl.uniform1f(p.u.uFlatten, flatten);
      gl.uniform3fv(p.u.uCursorWorld, cursorWorld);
      gl.uniform1f(p.u.uCursorActive, st.pointerActive);
      gl.uniform1f(p.u.uClipEnabled, clipOn && st.cutActive > 0.2 ? 1.0 : 0.0);
      gl.uniform1f(p.u.uClipPos, st.curCut);
      gl.uniform3f(p.u.uClipNormal, 1.0, 0.0, 0.0);
      if (clipOn && st.cutActive > 0.2) {
        gl.disable(gl.CULL_FACE);
      } else {
        gl.enable(gl.CULL_FACE);
      }
      if (opacity < 0.985) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      } else {
        gl.disable(gl.BLEND);
      }
      return p;
    };

    const useFlow = (opacity, warpAmp = 0, pulseScale = 1.0, clipOn = false) => {
      const p = this.programs.flow;
      gl.useProgram(p.prog);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.uniformMatrix4fv(p.u.uVP, false, this.matVP);
      gl.uniform1f(p.u.uTime, st.time);
      gl.uniform1f(p.u.uOpacity, opacity);
      gl.uniform1f(p.u.uFeedBias, st.curFeedBias);
      gl.uniform1f(p.u.uWarpAmp, warpAmp);
      gl.uniform1f(p.u.uPulseScale, pulseScale);
      gl.uniform3fv(p.u.uCursorWorld, cursorWorld);
      gl.uniform1f(p.u.uCursorActive, st.pointerActive);
      gl.uniform1f(p.u.uClipEnabled, clipOn && st.cutActive > 0.2 ? 1.0 : 0.0);
      gl.uniform1f(p.u.uClipPos, st.curCut);
      gl.uniform3f(p.u.uClipNormal, 1.0, 0.0, 0.0);
      return p;
    };

    // 1. Hero B200 Package (Ch 01, Ch 03, Ch 04 live plate source, Ch 06 solo, Ch 08 return)
    if (ev.b200Vis > 0.015) {
      const slowTilt = Math.sin(st.time * 0.35) * 0.035 * (st.paused ? 0 : 1);
      const hp = useHw(ev.b200Vis, ev.autoFlatten, true, Math.max(ev.ch03Flow, st.feedMode !== 'auto' ? 0.85 : 0));
      for (const layer of this.b200.layers) {
        if (layer.role === 'pillars' && st.curExplode < 0.04) continue;
        const layerY = layer.explodeY * st.curExplode * (1 - ev.autoFlatten * 0.85);
        m4TRS(this.matModel, [0, layerY, 0], [slowTilt * 0.5, slowTilt, 0], 1.0);
        gl.uniformMatrix4fv(hp.u.uModel, false, this.matModel);
        this._drawMesh(layer.mesh);
      }
      // Flowing HBM -> interposer -> dies -> NV-HBI seam ribbons (clipped identically at cut plane!)
      const flowAlpha = clamp(0.28 + ev.ch03Flow * 0.9 + ev.ch01Hero * 0.32 + ev.ch04Quant * 0.4 + st.curExplode * 0.25, 0, 1) * ev.b200Vis;
      if (flowAlpha > 0.02) {
        const fp = useFlow(flowAlpha, 0, 1.15, true);
        m4TRS(this.matModel, [0, st.curExplode * 0.36, 0], [slowTilt * 0.5, slowTilt, 0], 1.0);
        gl.uniformMatrix4fv(fp.u.uModel, false, this.matModel);
        this._drawMesh(this.b200.flow);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        gl.enable(gl.CULL_FACE);
      }
    }

    // 2. Deep-scale Compute Unit Field (Ch 02 — 2,048 instanced SM pillars + shattering task slab!)
    if (ev.ch02Compute > 0.015) {
      // Architectural plinth & street avenues
      const hp = useHw(ev.ch02Compute, 0, false, 0.3);
      m4Identity(this.matModel);
      gl.uniformMatrix4fv(hp.u.uModel, false, this.matModel);
      this._drawMesh(this.compute.plate);

      // Descending task monolith slab right over the seam
      const dropPhase = smoothstep(0.145, 0.215, st.scroll);
      const slabY = lerp(3.4, 0.72, dropPhase) + (st.paused ? 0 : Math.sin(st.time * 1.6) * 0.08);
      const slabScale = lerp(1.0, 0.45, smoothstep(0.20, 0.26, st.scroll));
      m4TRS(this.matModel, [0, slabY, 0], [0, st.time * 0.25, 0], slabScale);
      gl.uniformMatrix4fv(hp.u.uModel, false, this.matModel);
      this._drawMesh(this.compute.slab);

      // 2,048 Instanced Compute Core Pillars
      const ip = this.programs.hwInst;
      gl.useProgram(ip.prog);
      gl.enable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.textures.rackFace);
      gl.uniform1i(ip.u.uRackTex, 0);
      m4Identity(this.matParent);
      gl.uniformMatrix4fv(ip.u.uParent, false, this.matParent);
      gl.uniformMatrix4fv(ip.u.uVP, false, this.matVP);
      gl.uniform3fv(ip.u.uCamPos, camEye);
      gl.uniform1f(ip.u.uTime, st.time);
      gl.uniform1f(ip.u.uMode, 1.0);
      gl.uniform1f(ip.u.uOpacity, ev.ch02Compute);
      gl.uniform1f(ip.u.uFeedBias, st.curFeedBias);
      const wavePhase = st.burstPulse > 0.01 ? st.burstPhase : (st.time * 0.28) % 1.0;
      gl.uniform1f(ip.u.uWavePhase, wavePhase);
      gl.uniform3fv(ip.u.uCursorWorld, cursorWorld);
      gl.uniform1f(ip.u.uCursorActive, st.pointerActive);
      this._drawMeshInstanced(this.compute.pillars.mesh, this.compute.pillars.count);

      // Flowing inter-district avenues
      const fp = useFlow(ev.ch02Compute * 0.78, 0, 1.1);
      m4Identity(this.matModel);
      gl.uniformMatrix4fv(fp.u.uModel, false, this.matModel);
      this._drawMesh(this.compute.flow);

      // 520 Ballistic shattering task shard particles!
      const pp = this.programs.part;
      gl.useProgram(pp.prog);
      gl.uniformMatrix4fv(pp.u.uVP, false, this.matVP);
      gl.uniform1f(pp.u.uTime, st.time);
      gl.uniform1f(pp.u.uScale, 5.2);
      gl.uniform1f(pp.u.uBurst, wavePhase);
      gl.uniform3f(pp.u.uOrigin, 0, 1.35, 0);
      gl.uniform3f(pp.u.uSpread, 13.0, 2.5, 7.6);
      gl.uniform1f(pp.u.uPixelRatio, this.dpr);
      gl.uniform1f(pp.u.uOpacity, ev.ch02Compute * 0.92);
      gl.bindVertexArray(this.compute.shards.vao);
      gl.drawArrays(gl.POINTS, 0, this.compute.shards.count);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 3. Tensor Core Jacquard Loom (Ch 05 first half)
    if (ev.ch05Loom > 0.015) {
      const hp = useHw(ev.ch05Loom, 0, false, 0);
      m4Identity(this.matModel);
      gl.uniformMatrix4fv(hp.u.uModel, false, this.matModel);
      this._drawMesh(this.tensor.loomFrame);

      const fp = useFlow(ev.ch05Loom * 0.92, 1.0, 1.25);
      m4Identity(this.matModel);
      gl.uniformMatrix4fv(fp.u.uModel, false, this.matModel);
      this._drawMesh(this.tensor.loomThreads);

      const pp = this.programs.part;
      gl.useProgram(pp.prog);
      gl.uniformMatrix4fv(pp.u.uVP, false, this.matVP);
      gl.uniform1f(pp.u.uTime, st.time);
      gl.uniform1f(pp.u.uScale, 5.5);
      gl.uniform1f(pp.u.uBurst, 0);
      gl.uniform3f(pp.u.uOrigin, 0, 0.36, 0);
      gl.uniform3f(pp.u.uSpread, 6.0, 0.45, 4.4);
      gl.uniform1f(pp.u.uPixelRatio, this.dpr);
      gl.uniform1f(pp.u.uOpacity, ev.ch05Loom);
      gl.bindVertexArray(this.tensor.sparks.vao);
      gl.drawArrays(gl.POINTS, 0, this.tensor.sparks.count);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 4. One AI Inference Forward-Pass Sculpture (Ch 05 second half)
    if (ev.ch05Infer > 0.015) {
      const hp = useHw(ev.ch05Infer * 0.72, 0, false, 0);
      m4Identity(this.matModel);
      gl.uniformMatrix4fv(hp.u.uModel, false, this.matModel);
      gl.disable(gl.CULL_FACE);
      this._drawMesh(this.tensor.infPlanes);
      gl.enable(gl.CULL_FACE);

      const fp = useFlow(ev.ch05Infer * 0.95, 0.35, 1.35);
      m4Identity(this.matModel);
      gl.uniformMatrix4fv(fp.u.uModel, false, this.matModel);
      this._drawMesh(this.tensor.infFlow);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 5. HGX / DGX B200 8-GPU Courtyard (Ch 06 Scale II)
    if (ev.ch06Hgx > 0.015) {
      const hp = useHw(ev.ch06Hgx, 0, false, 0);
      m4Identity(this.matModel);
      gl.uniformMatrix4fv(hp.u.uModel, false, this.matModel);
      this._drawMesh(this.platforms.hgx.mesh);

      const fp = useFlow(ev.ch06Hgx * 0.88, 0, 1.2);
      m4Identity(this.matModel);
      gl.uniformMatrix4fv(fp.u.uModel, false, this.matModel);
      this._drawMesh(this.platforms.hgx.flow);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 6. GB200 Superchip Sled (Ch 06 Scale III)
    if (ev.ch06Gb > 0.015) {
      const hp = useHw(ev.ch06Gb, 0, false, 0);
      m4Identity(this.matModel);
      gl.uniformMatrix4fv(hp.u.uModel, false, this.matModel);
      this._drawMesh(this.platforms.gb200.mesh);

      const fp = useFlow(ev.ch06Gb * 0.9, 0, 1.25);
      m4Identity(this.matModel);
      gl.uniformMatrix4fv(fp.u.uModel, false, this.matModel);
      this._drawMesh(this.platforms.gb200.flow);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 7. Hero GB200 NVL72 Rack (Ch 06 Scale IV)
    if (ev.ch06Rack > 0.015) {
      const hp = useHw(ev.ch06Rack, 0, false, 0);
      m4Identity(this.matModel);
      gl.uniformMatrix4fv(hp.u.uModel, false, this.matModel);
      this._drawMesh(this.rackHall.heroRack.mesh);

      const fp = useFlow(ev.ch06Rack * 0.85, 0, 1.25);
      m4Identity(this.matModel);
      gl.uniformMatrix4fv(fp.u.uModel, false, this.matModel);
      this._drawMesh(this.rackHall.heroRack.flow);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 8. Data Center Colonnade (Ch 07 — 28 instanced NVL72 towers + overhead power & thermal return arches!)
    if (ev.ch07Hall > 0.015) {
      const ip = this.programs.hwInst;
      gl.useProgram(ip.prog);
      gl.enable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.textures.rackFace);
      gl.uniform1i(ip.u.uRackTex, 0);
      m4Identity(this.matParent);
      gl.uniformMatrix4fv(ip.u.uParent, false, this.matParent);
      gl.uniformMatrix4fv(ip.u.uVP, false, this.matVP);
      gl.uniform3fv(ip.u.uCamPos, camEye);
      gl.uniform1f(ip.u.uTime, st.time);
      gl.uniform1f(ip.u.uMode, 0.0);
      gl.uniform1f(ip.u.uOpacity, ev.ch07Hall);
      gl.uniform1f(ip.u.uFeedBias, st.curFeedBias);
      gl.uniform1f(ip.u.uWavePhase, 0);
      gl.uniform3fv(ip.u.uCursorWorld, cursorWorld);
      gl.uniform1f(ip.u.uCursorActive, 0);
      this._drawMeshInstanced(this.rackHall.hall.mesh, this.rackHall.hall.count);

      const hp = useHw(ev.ch07Hall, 0, false, 0);
      m4Identity(this.matModel);
      gl.uniformMatrix4fv(hp.u.uModel, false, this.matModel);
      this._drawMesh(this.rackHall.hall.infra);

      const fp = useFlow(ev.ch07Hall * 0.88, 0, 1.3);
      m4Identity(this.matModel);
      gl.uniformMatrix4fv(fp.u.uModel, false, this.matModel);
      this._drawMesh(this.rackHall.hall.flow);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // Subtle atmospheric cleanroom motes floating throughout the gallery
    {
      const pp = this.programs.part;
      gl.useProgram(pp.prog);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      gl.uniformMatrix4fv(pp.u.uVP, false, this.matVP);
      gl.uniform1f(pp.u.uTime, st.time);
      gl.uniform1f(pp.u.uScale, 3.8);
      gl.uniform1f(pp.u.uBurst, 0);
      gl.uniform3fv(pp.u.uOrigin, ev.target);
      gl.uniform3f(pp.u.uSpread, 18.0, 9.0, 18.0);
      gl.uniform1f(pp.u.uPixelRatio, this.dpr);
      gl.uniform1f(pp.u.uOpacity, 0.36);
      gl.bindVertexArray(this.motes.vao);
      gl.drawArrays(gl.POINTS, 0, this.motes.count);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // ---------------- PASS 2: Bright Extract + Separable Bloom Blur ----------------
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fbo);
    gl.viewport(0, 0, this.bloomA.w, this.bloomA.h);
    gl.useProgram(this.programs.bright.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneFbo.tex);
    gl.uniform1i(this.programs.bright.u.uTex, 0);
    gl.bindVertexArray(this.quad.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Ping-pong horizontal + vertical Gaussian blur (2 iterations)
    for (let it = 0; it < 2; it++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomB.fbo);
      gl.useProgram(this.programs.blur.prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomA.tex);
      gl.uniform1i(this.programs.blur.u.uTex, 0);
      gl.uniform2f(this.programs.blur.u.uDir, 1.4 / this.bloomA.w, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fbo);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomB.tex);
      gl.uniform2f(this.programs.blur.u.uDir, 0, 1.4 / this.bloomA.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // ---------------- PASS 3: Final Composite (Quantization / Microscale / Loupe / ACES) ----------------
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    const cp = this.programs.comp;
    gl.useProgram(cp.prog);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneFbo.tex);
    gl.uniform1i(cp.u.uSceneTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomA.tex);
    gl.uniform1i(cp.u.uBloomTex, 1);

    // Override precision plate if user picked a tier!
    const tierLevels = [0.05, 0.36, 0.72, 0.96];
    const quantMix = st.precisionTier !== null ? Math.max(ev.quantPlateIn, 0.94) : ev.quantPlateIn;
    const quantLevel = st.precisionTier !== null ? tierLevels[st.precisionTier] : ev.autoQuantLevel;
    const microMix = st.precisionTier === 3 ? 0.98 : st.precisionTier !== null ? (st.precisionTier >= 2 ? 0.45 : 0.0) : ev.autoMicroMix;
    const curtainX = st.precisionTier !== null ? st.curtainX : ev.autoCurtain;

    gl.uniform2f(cp.u.uResolution, this.width, this.height);
    gl.uniform1f(cp.u.uTime, st.time);
    gl.uniform1f(cp.u.uChroma, ev.chroma + st.burstPulse * 0.45);

    gl.uniform1f(cp.u.uQuantMix, quantMix);
    gl.uniform1f(cp.u.uQuantLevel, quantLevel);
    gl.uniform1f(cp.u.uMicroscaleMix, microMix);
    gl.uniform1f(cp.u.uCurtainX, curtainX);
    gl.uniform1f(cp.u.uTileCols, 18.0);

    gl.uniform1f(cp.u.uLoupeEnabled, st.curLoupe);
    gl.uniform2f(cp.u.uLoupePos, st.pointerX, st.pointerY);
    gl.uniform1f(cp.u.uLoupeRadius, 0.145);

    gl.bindVertexArray(this.quad.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Report exact projected anchors to synchronized inline SVG editorial overlay
    if (this.onAnchorUpdate) {
      const seamTop = m4ProjectPoint(this.matVP, [0, 0.55 + st.curExplode * 0.48, -1.48]);
      const seamBot = m4ProjectPoint(this.matVP, [0, 0.55 + st.curExplode * 0.48, 1.48]);
      const dieA = m4ProjectPoint(this.matVP, [-0.96, 0.52 + st.curExplode * 0.42, 0]);
      const dieB = m4ProjectPoint(this.matVP, [0.96, 0.52 + st.curExplode * 0.42, 0]);
      this.onAnchorUpdate({
        scroll: st.scroll,
        seamTop,
        seamBot,
        dieA,
        dieB,
        quantMix,
        microMix,
        curtainX,
        cutActive: st.cutActive,
        cutNorm: (st.curCut + 2.7) / 5.4,
        loupe: st.curLoupe,
        loupePos: { x: st.pointerX, y: 1 - st.pointerY },
      });
    }
  }
}
