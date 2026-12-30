/**
 * WebGL 2 Multi-Scale Scene Director for NVIDIA B200.
 * Drives continuous camera morphs, all 3+ hardware models, instanced compute/data/loom/datacenter arrays,
 * cutaway slicing plane, cursor spotlight + field perturbation, and multi-pass bloom + quantization/microscaling FBOs.
 */

import { createProgram, RenderTargets } from './context.js';
import {
  MAIN_VS,
  MAIN_FS,
  INST_VS,
  INST_FS,
  FULLSCREEN_VS,
  BLOOM_FS,
  STATS_FS,
  COMPOSITE_FS,
} from './shaders.js';
import {
  createB200PackageMeshes,
  createHGXBaseboardMesh,
  createGB200TrayMesh,
  createNVL72RackMesh,
  createInstancedBoxVAO,
} from './geometry.js';
import { mix, clamp01 } from '../chapters.js';

function detHash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// Column-major 4x4 matrix math
function mat4Identity(out = new Float32Array(16)) {
  out.fill(0);
  out[0] = out[5] = out[10] = out[15] = 1;
  return out;
}

function mat4Multiply(a, b, out = new Float32Array(16)) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    out[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

function mat4Perspective(fovDeg, aspect, near, far) {
  const f = 1.0 / Math.tan((fovDeg * Math.PI) / 360);
  const nf = 1.0 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}

function mat4LookAt(eye, target, up) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  const zl = Math.hypot(zx, zy, zz) || 1;
  zx /= zl; zy /= zl; zz /= zl;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  const xl = Math.hypot(xx, xy, xz) || 1;
  xx /= xl; xy /= xl; xz /= xl;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  const m = new Float32Array(16);
  m[0] = xx; m[4] = xy; m[8] = xz;   m[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  m[1] = yx; m[5] = yy; m[9] = yz;   m[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  m[2] = zx; m[6] = zy; m[10] = zz;  m[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  m[3] = 0;  m[7] = 0;  m[11] = 0;   m[15] = 1;
  return m;
}

function mat4TRS(tx, ty, tz, sx = 1, sy = 1, sz = 1, rotY = 0) {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const m = new Float32Array(16);
  m[0] = c * sx;  m[4] = 0;  m[8] = s * sz;   m[12] = tx;
  m[1] = 0;       m[5] = sy; m[9] = 0;        m[13] = ty;
  m[2] = -s * sx; m[6] = 0;  m[10] = c * sz;  m[14] = tz;
  m[3] = 0;       m[7] = 0;  m[11] = 0;       m[15] = 1;
  return m;
}

function normalMatFromMat4(m) {
  const s0 = Math.hypot(m[0], m[1], m[2]) || 1;
  const s1 = Math.hypot(m[4], m[5], m[6]) || 1;
  const s2 = Math.hypot(m[8], m[9], m[10]) || 1;
  return new Float32Array([
    m[0] / s0, m[1] / s0, m[2] / s0,
    m[4] / s1, m[5] / s1, m[6] / s1,
    m[8] / s2, m[9] / s2, m[10] / s2,
  ]);
}

function projectPoint(projView, wx, wy, wz) {
  const x = projView[0] * wx + projView[4] * wy + projView[8] * wz + projView[12];
  const y = projView[1] * wx + projView[5] * wy + projView[9] * wz + projView[13];
  const w = projView[3] * wx + projView[7] * wy + projView[11] * wz + projView[15];
  if (w <= 0.001) return { x: 0.5, y: 0.5, visible: false };
  return {
    x: (x / w) * 0.5 + 0.5,
    y: 1.0 - ((y / w) * 0.5 + 0.5),
    visible: true,
  };
}

export class B200Scene {
  constructor(gl) {
    this.gl = gl;
    this.targets = new RenderTargets(gl);

    this.mainProg = createProgram(gl, MAIN_VS, MAIN_FS);
    this.instProg = createProgram(gl, INST_VS, INST_FS);
    this.bloomProg = createProgram(gl, FULLSCREEN_VS, BLOOM_FS);
    this.statsProg = createProgram(gl, FULLSCREEN_VS, STATS_FS);
    this.compProg = createProgram(gl, FULLSCREEN_VS, COMPOSITE_FS);

    this.emptyVAO = gl.createVertexArray();

    // Procedural hardware meshes
    this.b200 = createB200PackageMeshes(gl);
    this.hgx = createHGXBaseboardMesh(gl);
    this.gb200Tray = createGB200TrayMesh(gl);
    this.nvl72Rack = createNVL72RackMesh(gl);
    this.instBox = createInstancedBoxVAO(gl, 4096);

    // Uniform locations cache
    this.uMain = this._getUniforms(this.mainProg, [
      'uProjView', 'uModel', 'uNormalMat', 'uCamPos', 'uPointerWorld', 'uPointerStrength',
      'uTime', 'uCity', 'uSeamGlow', 'uDataFlow', 'uWaveProgress', 'uThermal',
      'uCutEnabled', 'uCutX', 'uFade', 'uInstOverride',
    ]);
    this.uInst = this._getUniforms(this.instProg, [
      'uProjView', 'uCamPos', 'uPointerWorld', 'uPointerStrength', 'uTime',
      'uCutEnabled', 'uCutX', 'uFade',
    ]);
    this.uBloom = this._getUniforms(this.bloomProg, ['uTex', 'uTexelDir', 'uThreshold']);
    this.uStats = this._getUniforms(this.statsProg, ['uSceneTex']);
    this.uComp = this._getUniforms(this.compProg, [
      'uSceneTex', 'uBloomTex', 'uStatsTex', 'uResolution',
      'uQuantize', 'uMicroReveal', 'uLensActive', 'uPointerUv', 'uTime',
    ]);

    // Precompute deterministic city SM coordinates across both dies
    this.cityCells = [];
    for (const side of [-1, 1]) {
      const cxBase = side * 0.44;
      for (let ix = 0; ix < 10; ix++) {
        for (let iz = 0; iz < 16; iz++) {
          const x = cxBase + ((ix + 0.5) / 10 - 0.5) * 0.72;
          const z = ((iz + 0.5) / 16 - 0.5) * 1.26;
          const hSeed = detHash(ix * 31 + iz * 17 + (side > 0 ? 100 : 0));
          this.cityCells.push({ x, z, side, ix, iz, hSeed });
        }
      }
    }
  }

  _getUniforms(prog, names) {
    const out = {};
    for (const n of names) out[n] = this.gl.getUniformLocation(prog, n);
    return out;
  }

  _drawMesh(mesh, modelMat, fade = 1.0, overrideTint = [1, 1, 1, 1]) {
    const gl = this.gl;
    gl.uniformMatrix4fv(this.uMain.uModel, false, modelMat);
    gl.uniformMatrix3fv(this.uMain.uNormalMat, false, normalMatFromMat4(modelMat));
    gl.uniform1f(this.uMain.uFade, fade);
    gl.uniform4fv(this.uMain.uInstOverride, overrideTint);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
  }

  render(state, width, height) {
    const gl = this.gl;
    this.targets.ensureSize(width, height);

    const aspect = width / Math.max(1, height);
    const { cam, weights, explode, cutaway, cutPlaneX, pointer, animTime } = state;

    const eye = [
      cam.tx + Math.sin(cam.az) * Math.cos(cam.el) * cam.dist,
      cam.ty + Math.sin(cam.el) * cam.dist,
      cam.tz + Math.cos(cam.az) * Math.cos(cam.el) * cam.dist,
    ];
    const target = [cam.tx, cam.ty, cam.tz];
    const view = mat4LookAt(eye, target, [0, 1, 0]);
    const proj = mat4Perspective(cam.fov, aspect, 0.08, 120.0);
    const projView = mat4Multiply(proj, view);

    // Map normalized screen pointer [0..1] into world XZ interaction spotlight
    const ptrNdcX = (pointer.x - 0.5) * 2.0;
    const ptrNdcY = (0.5 - pointer.y) * 2.0;
    const pointerWorld = [
      cam.tx + ptrNdcX * cam.dist * 0.48,
      cam.ty + 0.14,
      cam.tz - ptrNdcY * cam.dist * 0.34,
    ];
    const cutEnabled = cutaway ? 1.0 : 0.0;
    const cutWorldX = cutPlaneX * (weights.rack > 0.35 ? 1.35 : 1.45);

    // 1. Render 3D World into scene FBO
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets.scene.fbo);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0.022, 0.028, 0.036, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    if (cutaway) {
      gl.disable(gl.CULL_FACE);
    } else {
      gl.enable(gl.CULL_FACE);
    }

    gl.useProgram(this.mainProg);
    gl.uniformMatrix4fv(this.uMain.uProjView, false, projView);
    gl.uniform3fv(this.uMain.uCamPos, eye);
    gl.uniform3fv(this.uMain.uPointerWorld, pointerWorld);
    gl.uniform1f(this.uMain.uPointerStrength, pointer.active ? 1.0 : 0.35);
    gl.uniform1f(this.uMain.uTime, animTime);
    gl.uniform1f(this.uMain.uCity, weights.city);
    gl.uniform1f(this.uMain.uSeamGlow, weights.seamGlow);
    gl.uniform1f(this.uMain.uDataFlow, weights.dataFlow);
    gl.uniform1f(this.uMain.uWaveProgress, weights.waveProgress);
    gl.uniform1f(this.uMain.uThermal, weights.thermal);
    gl.uniform1f(this.uMain.uCutEnabled, cutEnabled);
    gl.uniform1f(this.uMain.uCutX, cutWorldX);

    // --- Hero B200 Package (smoothly seats into HGX slot or isolates at center) ---
    if (weights.chipFocus > 0.01) {
      // Morph from center [0,0,0] scale 1 -> HGX slot [-1.05, -0.02, -1.55] scale 0.46 when HGX appears
      const hgxSeat = weights.hgx * (1 - weights.gb200);
      const chipScale = mix(1.0, 0.46, hgxSeat);
      const chipX = mix(0.0, -1.05, hgxSeat);
      const chipZ = mix(0.0, -1.55, hgxSeat);
      const chipY = mix(0.0, -0.04, hgxSeat);

      // Vertical explode offsets per tier
      const eSub = -0.38 * explode;
      const eInt = -0.10 * explode;
      const eDie = 0.22 * explode;
      const eHbm = 0.36 * explode;
      const eShr = 0.66 * explode;

      this._drawMesh(this.b200.substrate, mat4TRS(chipX, chipY + eSub, chipZ, chipScale, chipScale, chipScale), weights.chipFocus);
      this._drawMesh(this.b200.interposer, mat4TRS(chipX, chipY + eInt, chipZ, chipScale, chipScale, chipScale), weights.chipFocus);
      this._drawMesh(this.b200.dies, mat4TRS(chipX, chipY + eDie, chipZ, chipScale, chipScale, chipScale), weights.chipFocus);
      this._drawMesh(this.b200.hbm, mat4TRS(chipX, chipY + eHbm, chipZ, chipScale, chipScale, chipScale), weights.chipFocus);
      this._drawMesh(this.b200.shroud, mat4TRS(chipX, chipY + eShr, chipZ, chipScale, chipScale, chipScale), weights.chipFocus);
    }

    // --- 8-GPU HGX Baseboard (Ch 6 early) ---
    if (weights.hgx > 0.01) {
      const dropY = (1 - weights.hgx) * -1.4;
      this._drawMesh(this.hgx, mat4TRS(0, dropY - explode * 0.25, 0, 1, 1, 1), weights.hgx);
    }

    // --- GB200 Grace Blackwell Superchip 1U Tray (Ch 6 mid, or slides out of rack when exploded!) ---
    const trayVis = Math.max(weights.gb200, weights.rack * explode);
    if (trayVis > 0.01) {
      const slideZ = (1 - weights.gb200) * 1.8 * (1 - weights.rack) + weights.rack * explode * 2.15;
      const liftY = mix(0.0, 2.62, weights.rack);
      const trayScale = mix(1.0, 0.42, weights.rack);
      this._drawMesh(
        this.gb200Tray,
        mat4TRS(0, liftY + (1 - weights.rack) * explode * 0.35, slideZ, trayScale, trayScale, trayScale),
        trayVis
      );
    }

    // --- GB200 NVL72 Full Liquid-Cooled Rack (Ch 6 late - Ch 7 - early Ch 8) ---
    if (weights.rack > 0.01) {
      const riseY = (1 - weights.rack) * -3.0;
      const rackScale = 1.0;
      this._drawMesh(
        this.nvl72Rack,
        mat4TRS(0, riseY, 0, rackScale, rackScale, rackScale),
        weights.rack
      );
    }

    // --- 2. Build & Render GPU Instanced Dynamic Sculpture Elements ---
    let instCount = 0;
    const data = this.instBox.data;
    const pushInst = (x, y, z, yaw, sx, sy, sz, r, g, b, glow, matId = 0) => {
      if (instCount >= this.instBox.maxInstances) return;
      const o = instCount * 12;
      data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = yaw;
      data[o + 4] = sx; data[o + 5] = sy; data[o + 6] = sz;
      data[o + 7] = r; data[o + 8] = g; data[o + 9] = b; data[o + 10] = glow;
      data[o + 11] = matId;
      instCount++;
    };

    const dieLift = 0.22 * explode + 0.135;

    // A) Nocturnal Die City SM Extrusions (Ch 1 late - Ch 3)
    if (weights.city > 0.02 && weights.chipFocus > 0.2) {
      const cityGrow = weights.city * weights.chipFocus;
      for (let i = 0; i < this.cityCells.length; i++) {
        const cell = this.cityCells[i];
        const satMask = weights.dataFlow > 0.05
          ? clamp01((weights.waveProgress * 2.0 - Math.abs(cell.x) * 0.65 - (1 - (cell.z + 0.7) / 1.4) * 0.3) * 4.5)
          : 1.0;
        const dx = cell.x - pointerWorld[0];
        const dz = cell.z - pointerWorld[2];
        const ptrWake = Math.exp(-(dx * dx + dz * dz) * 4.5) * (pointer.active ? 0.09 : 0.02);

        const h = (0.015 + cell.hSeed * 0.085 + ptrWake) * cityGrow * (0.28 + 0.72 * satMask);
        const pulse = 0.55 + 0.45 * Math.sin(animTime * 2.5 + cell.hSeed * 15.0);
        const isEmerald = cell.hSeed > 0.52;
        const cr = isEmerald ? 0.58 : 0.86;
        const cg = isEmerald ? 0.94 : 0.62;
        const cb = isEmerald ? 0.38 : 0.34;
        const glow = (0.12 + 0.88 * satMask) * (0.45 + 0.55 * pulse) * cityGrow * 1.15;
        pushInst(cell.x, dieLift + h * 0.5, cell.z, 0, 0.052, h, 0.062, cr * 0.45, cg * 0.45, cb * 0.45, glow);
      }
    }

    // B) Parallel Compute Swarm Shards (Ch 2)
    if (weights.swarm > 0.01) {
      const sw = weights.swarm;
      const swarmCount = 640;
      const uSwarmPhase = clamp01((state.u - 0.14) / 0.14);
      for (let i = 0; i < swarmCount; i++) {
        const s0 = detHash(i * 3 + 1);
        const s1 = detHash(i * 3 + 2);
        const s2 = detHash(i * 3 + 3);
        const side = i % 2 === 0 ? -1 : 1;
        const targetX = side * (0.09 + s0 * 0.68);
        const targetZ = (s1 - 0.5) * 1.24;

        // Task block starts compacted above center, shatters & lands in parallel waves
        const fallT = clamp01((uSwarmPhase * 1.45 - s2 * 0.35));
        const easeFall = 1 - Math.pow(1 - fallT, 3);
        const startX = (s0 - 0.5) * 0.28;
        const startY = 1.45 + s2 * 0.32;
        const startZ = (s1 - 0.5) * 0.28;

        let px = mix(startX, targetX, easeFall);
        let py = mix(startY, dieLift + 0.03 + (1 - easeFall) * 0.05, easeFall);
        let pz = mix(startZ, targetZ, easeFall);

        // Pointer photonic deflection
        const dx = px - pointerWorld[0];
        const dz = pz - pointerWorld[2];
        const d2 = dx * dx + dz * dz;
        if (d2 < 0.35) {
          const push = (1 - d2 / 0.35) * 0.12 * (pointer.active ? 1.0 : 0.25);
          px += dx * push;
          py += push * 0.9;
          pz += dz * push;
        }

        const sz = mix(0.032, 0.017, easeFall);
        const pulse = 0.55 + 0.45 * Math.sin(animTime * 4.0 + i * 0.7);
        const isE = s2 > 0.45;
        pushInst(
          px, py, pz, animTime * 0.6 + s0 * 6.0,
          sz, sz * mix(1.6, 0.5, easeFall), sz,
          isE ? 0.44 : 0.78, isE ? 0.86 : 0.54, isE ? 0.30 : 0.24,
          sw * (0.45 + 0.55 * pulse)
        );
      }
    }

    // C) Structural Data Flow Packets: HBM3e -> Interposer -> Die -> Return (Ch 3)
    if (weights.dataFlow > 0.01) {
      const df = weights.dataFlow;
      const zLanes = [-0.54, -0.18, 0.18, 0.54];
      const pktCount = 320;
      for (let i = 0; i < pktCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const lane = zLanes[Math.floor(i / 2) % 4];
        const seed = detHash(i * 11 + 5);
        // Loop cycle in [0, 1]
        const cyc = (animTime * 0.36 + seed) % 1.0;

        let px, py, pz, sx = 0.055, sy = 0.018, sz = 0.024;
        let cr = 0.38, cg = 0.92, cb = 0.78; // Cyan-emerald data inbound

        if (cyc < 0.22) {
          // Inside HBM3e vertical stack -> dropping onto interposer
          const t = cyc / 0.22;
          px = side * 1.11;
          py = mix(0.16 + 0.36 * explode, 0.02 - 0.10 * explode, t);
          pz = lane + (seed - 0.5) * 0.12;
          sx = 0.025; sy = 0.055; sz = 0.025;
        } else if (cyc < 0.48) {
          // Racing along CoWoS-L interposer copper traces into the die edge
          const t = (cyc - 0.22) / 0.26;
          px = side * mix(1.06, 0.32 + seed * 0.42, t);
          py = mix(0.02 - 0.10 * explode, dieLift + 0.01, Math.pow(t, 2));
          pz = lane + Math.sin(t * Math.PI) * (seed - 0.5) * 0.18;
          cr = 0.62; cg = 0.96; cb = 0.38;
        } else if (cyc < 0.74) {
          // Executing through die core & crossing NV-HBI seam
          const t = (cyc - 0.48) / 0.26;
          px = side * mix(0.32 + seed * 0.42, -0.22, t);
          py = dieLift + 0.025;
          pz = lane * (1 - t * 0.3) + (seed - 0.5) * 0.12;
          cr = 0.94; cg = 0.72; cb = 0.36; // Warm compute result gold
        } else {
          // Returning back to HBM3e along mirrored trace
          const t = (cyc - 0.74) / 0.26;
          px = side * mix(0.25, 1.11, t);
          py = mix(dieLift + 0.01, 0.09 + 0.36 * explode, t);
          pz = lane + 0.06;
          cr = 0.88; cg = 0.64; cb = 0.35;
        }

        // Pointer light attraction
        const dx = pointerWorld[0] - px;
        const dz = pointerWorld[2] - pz;
        const pull = Math.exp(-(dx * dx + dz * dz) * 3.0) * (pointer.active ? 0.08 : 0.0);
        py += pull;

        pushInst(px, py, pz, 0, sx, sy, sz, cr, cg, cb, df * 1.45);
      }
    }

    // D) Tensor Core Kinetic Loom & One AI Inference (Ch 5)
    if (weights.loom > 0.01 || weights.inference > 0.01) {
      const lm = weights.loom;
      const cx = 0.44, cy0 = dieLift + 0.04, cz = 0.10;
      const span = 0.72 * lm;
      const heightSpan = 0.68 * lm;

      // 4 Stacked Loom Planes: Warp (Amber X-beams) & Weft (Emerald Z-beams) + MAC intersection nodes
      for (let layer = 0; layer < 4; layer++) {
        const ly = cy0 + (layer + 0.5) * (heightSpan / 4);
        const phase = animTime * 1.8 + layer * 0.9;
        for (let b = 0; b < 7; b++) {
          const off = ((b + 0.5) / 7 - 0.5) * span;
          const sway = Math.sin(phase + b * 0.6) * 0.012 * lm;
          // Warp beam (X-axis)
          pushInst(cx, ly + sway, cz + off, 0, span, 0.008, 0.008, 0.86, 0.58, 0.28, lm * 0.85);
          // Weft beam (Z-axis)
          pushInst(cx + off, ly - sway, cz, 0, 0.008, 0.008, span, 0.48, 0.88, 0.36, lm * 0.85);

          // Multiply-accumulate glowing intersection flash nodes
          for (let w = 0; w < 7; w += 2) {
            const wx = cx + ((w + 0.5) / 7 - 0.5) * span;
            const macPulse = Math.pow(0.5 + 0.5 * Math.sin(animTime * 4.5 - layer * 1.2 + b + w), 3.0);
            const nodeS = (0.013 + 0.016 * macPulse) * lm;
            pushInst(wx, ly, cz + off, 0, nodeS, nodeS, nodeS, 0.96, 0.86, 0.52, lm * (0.45 + 0.95 * macPulse));
          }
        }
      }

      // One AI Inference: Input phrase shatters into tokens -> weaves through layers -> synthesizes output bloom
      if (weights.inference > 0.01) {
        const inf = weights.inference;
        const tokenCount = 10;
        for (let t = 0; t < tokenCount; t++) {
          const flow = ((animTime * 0.32 + t * 0.08) % 1.0);
          const tx = cx + mix(-1.05, 1.05, flow);
          const angle = (t / tokenCount) * Math.PI * 2;
          // Converged input on left -> spread across woven layers -> crystallized radial emblem on right
          const spread = Math.sin(flow * Math.PI);
          const ty = cy0 + 0.34 + Math.sin(angle + flow * 2.5) * 0.24 * spread + (flow > 0.78 ? Math.sin(angle) * 0.16 : 0);
          const tz = cz + (t / tokenCount - 0.5) * 0.62 * (1 - Math.abs(flow - 0.5) * 0.9);
          const len = flow > 0.8 ? 0.06 : 0.11;
          const isOut = flow > 0.72;
          pushInst(
            tx, ty, tz, isOut ? animTime + angle : 0,
            len, 0.022, 0.022,
            isOut ? 0.64 : 0.98, isOut ? 0.98 : 0.82, isOut ? 0.44 : 0.48,
            inf * 1.35
          );
        }
      }
    }

    // E) Multi-GPU Distribute & Reduce Pulses (Ch 6)
    if (weights.hgx > 0.05 && weights.rack < 0.5) {
      const cols = [-3.15, -1.05, 1.05, 3.15];
      const rows = [-1.55, 1.55];
      for (let i = 0; i < 8; i++) {
        const gx = cols[i % 4];
        const gz = rows[Math.floor(i / 4)];
        const cyc = (animTime * 0.55 + i * 0.125) % 1.0;
        const t = cyc < 0.5 ? cyc * 2.0 : (1.0 - cyc) * 2.0;
        const px = gx;
        const pz = mix(0, gz, t);
        pushInst(px, 0.08, pz, 0, 0.14, 0.06, 0.26, 0.62, 0.96, 0.38, weights.hgx * 1.35);
      }
    }

    // F) Rack-Scale 72-GPU Compute Wave + Data Center Hall Monolith Rows + Thermal Loops (Ch 6 late - Ch 7)
    if (weights.rack > 0.05) {
      const rw = weights.rack;
      // 18 compute tray front GPU shard indicators
      for (let tray = 0; tray < 18; tray++) {
        const ty = tray < 9 ? 1.12 + tray * 0.155 : 4.06 + (tray - 9) * 0.155;
        const wave = 0.5 + 0.5 * Math.sin(animTime * 3.8 - tray * 0.45);
        for (let g = 0; g < 4; g++) {
          const gx = -0.82 + g * 0.54;
          pushInst(gx, ty, 1.24, 0, 0.22, 0.035, 0.03, 0.62, 0.95, 0.38, rw * (0.35 + 1.05 * wave));
        }
      }

      // Thermal Cyan Supply -> Coral Return particles in Ch 7
      if (weights.thermal > 0.05) {
        const tw = weights.thermal;
        for (let p = 0; p < 36; p++) {
          const f = (animTime * 0.38 + p / 36) % 1.0;
          let px, py, pz, cr, cg, cb;
          if (f < 0.33) {
            const k = f / 0.33;
            px = -1.21; py = mix(0.4, 5.4, k); pz = 0.75;
            cr = 0.32; cg = 0.80; cb = 0.94;
          } else if (f < 0.66) {
            const k = (f - 0.33) / 0.33;
            const trayY = 1.4 + (p % 9) * 0.48;
            px = mix(-1.21, 1.21, k); py = trayY; pz = 0.72;
            cr = mix(0.32, 0.96, k); cg = mix(0.80, 0.48, k); cb = mix(0.94, 0.32, k);
          } else {
            const k = (f - 0.66) / 0.34;
            px = 1.21; py = mix(5.4, 0.4, 1 - k); pz = 0.75;
            cr = 0.96; cg = 0.48; cb = 0.32;
          }
          pushInst(px, py, pz, 0, 0.09, 0.09, 0.09, cr, cg, cb, tw * 1.45);
        }
      }

      // Surrounding AI Factory Data Center Rack Array (open central corridor so hero rack stays unobstructed!)
      if (weights.datacenter > 0.02) {
        const dc = weights.datacenter;
        const cols = [-8.4, -4.6, 4.6, 8.4];
        const rows = [-5.2, 0.0, 5.2];
        for (const rx of cols) {
          for (const rz of rows) {
            const distFade = dc * (1.0 - Math.min(0.45, Math.hypot(rx, rz) * 0.04));
            pushInst(rx, 3.2, rz, 0, 2.55, 6.3, 2.35, 0.14, 0.19, 0.24, distFade * 0.52, 10.0);
            // Overhead cooling & busway conduit bar
            pushInst(rx, 6.75, rz, 0, 2.7, 0.14, 0.22, 0.78, 0.56, 0.30, distFade * 0.65);
          }
        }
        // Subtle data center floor structural datum lines
        for (let fx = -9; fx <= 9; fx += 3) {
          pushInst(fx, -0.04, 0, 0, 0.05, 0.02, 14.0, 0.24, 0.36, 0.30, dc * 0.45);
        }
      }
    }

    if (instCount > 0) {
      gl.useProgram(this.instProg);
      gl.uniformMatrix4fv(this.uInst.uProjView, false, projView);
      gl.uniform3fv(this.uInst.uCamPos, eye);
      gl.uniform3fv(this.uInst.uPointerWorld, pointerWorld);
      gl.uniform1f(this.uInst.uPointerStrength, pointer.active ? 1.0 : 0.35);
      gl.uniform1f(this.uInst.uTime, animTime);
      gl.uniform1f(this.uInst.uCutEnabled, cutEnabled);
      gl.uniform1f(this.uInst.uCutX, cutWorldX);
      gl.uniform1f(this.uInst.uFade, 1.0);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.instBox.instBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instBox.data.subarray(0, instCount * 12));
      gl.bindVertexArray(this.instBox.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, this.instBox.indexCount, gl.UNSIGNED_INT, 0, instCount);
    }

    gl.enable(gl.CULL_FACE);

    // 3. Selective Bloom (Quarter-Res Horizontal + Vertical Blur)
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.emptyVAO);
    gl.useProgram(this.bloomProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(this.uBloom.uTex, 0);

    const bw = this.targets.bloomA.width;
    const bh = this.targets.bloomA.height;

    // Pass A: Scene -> bloomA (threshold + horizontal blur)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets.bloomA.fbo);
    gl.viewport(0, 0, bw, bh);
    gl.bindTexture(gl.TEXTURE_2D, this.targets.scene.tex);
    gl.uniform2f(this.uBloom.uTexelDir, 1.6 / bw, 0.0);
    gl.uniform1f(this.uBloom.uThreshold, 0.62);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Pass B: bloomA -> bloomB (vertical blur)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets.bloomB.fbo);
    gl.bindTexture(gl.TEXTURE_2D, this.targets.bloomA.tex);
    gl.uniform2f(this.uBloom.uTexelDir, 0.0, 1.6 / bh);
    gl.uniform1f(this.uBloom.uThreshold, 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 4. Micro-Scaling Block Stats Pass (32x18 min/max luminance per tile)
    if (weights.quantize > 0.01 || weights.microReveal > 0.01 || state.lensActive) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets.blockStats.fbo);
      gl.viewport(0, 0, 32, 18);
      gl.useProgram(this.statsProg);
      gl.bindTexture(gl.TEXTURE_2D, this.targets.scene.tex);
      gl.uniform1i(this.uStats.uSceneTex, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // 5. Final Composite Pass to Screen (Tone Mapping + Bloom + Live Quantization & Micro-Scaling)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.compProg);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.targets.scene.tex);
    gl.uniform1i(this.uComp.uSceneTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.targets.bloomB.tex);
    gl.uniform1i(this.uComp.uBloomTex, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.targets.blockStats.tex);
    gl.uniform1i(this.uComp.uStatsTex, 2);

    gl.uniform2f(this.uComp.uResolution, width, height);
    gl.uniform1f(this.uComp.uQuantize, weights.quantize);
    gl.uniform1f(this.uComp.uMicroReveal, weights.microReveal);
    gl.uniform1f(this.uComp.uLensActive, state.lensActive ? 1.0 : 0.0);
    gl.uniform2f(this.uComp.uPointerUv, pointer.x, 1.0 - pointer.y);
    gl.uniform1f(this.uComp.uTime, animTime);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);

    // Return projected 3D anchor coordinates for synchronized SVG architectural overlay
    const chipAnchorY = 0.22 * explode + 0.12;
    return {
      seamTop: projectPoint(projView, 0, chipAnchorY, -0.68),
      seamBottom: projectPoint(projView, 0, chipAnchorY, 0.68),
      dieLeft: projectPoint(projView, -0.44, chipAnchorY, 0),
      dieRight: projectPoint(projView, 0.44, chipAnchorY, 0),
      hbmLeft: projectPoint(projView, -1.11, 0.12 + 0.36 * explode, 0),
      hbmRight: projectPoint(projView, 1.11, 0.12 + 0.36 * explode, 0),
      loomCenter: projectPoint(projView, 0.44, chipAnchorY + 0.34, 0.10),
      rackTop: projectPoint(projView, 0, 6.2, 0),
      rackCenter: projectPoint(projView, 0, 3.2, 0),
      cutLineTop: projectPoint(projView, cutWorldX, 1.2, -1.2),
      cutLineBot: projectPoint(projView, cutWorldX, -0.4, 1.2),
    };
  }
}
