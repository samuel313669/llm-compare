// Master WebGL 2 Renderer & AE Compositor
// Supports:
// - Unified 3D World Pass: Shadow Map (PCF 9-tap) -> PBR Solids (GGX + Procedural HDR IBL + Forged Micro-Normal
//   + Thermal Emissive) -> 3D Textured Planes -> 3D Particles & Volumetric Trails (all sharing hardware DEPTH_COMPONENT24!)
//   -> Physical Depth-of-Field Bokeh Pass
// - Full AE 2D Compositing Pipeline: Per-Layer Offscreen Render -> Multi-Mask (Add/Sub/Intersect/Invert/Feather)
//   -> Track Mattes (Alpha/Luma +/-) -> Orderable Effects (Blur, Glow, DropShadow, HSL) with spillover beyond bounds
//   -> Adjustment Layers -> 5 Premultiplied Blend Modes (Normal/Add/Screen/Multiply/Overlay)
// - Recursive Pre-Compositions with Start Time & Animated Time Remapping (speed/reverse/freeze)
// - Deterministic Multi-Subframe Motion Blur Accumulation
// - Exact GPU Object-ID Picking (honors 3D occlusion, deformations, alpha transparency & holes!)

import {
  clamp, DEG2RAD, hexToRgb01,
  m4Identity, m4Multiply, m4Perspective, m4Ortho, m4LookAt, m4NormalMat3,
  m4TransformPoint, v3Norm, v3Sub, v3Cross
} from '../core/math.js';
import { evaluateProperty } from '../core/expressions.js';
import { evalLayerWorldMatrix } from '../core/project.js';
import {
  flattenBezierPath, classifyContoursWithHoles, computeContoursBounds
} from '../geometry/bezier.js';
import { triangulateContours2D } from '../geometry/triangulate.js';
import {
  extrudeContoursToMesh, buildSubdividedBoxMesh, buildPlaneMesh,
  buildSphereMesh, buildAnvilMesh, buildHammerMesh, createEmptyMesh
} from '../geometry/extrude.js';
import {
  collectEvaluatedFields, deformMesh2DWithPuppetPins,
  deformContoursWithPuppetAndFields, deformMesh3D
} from '../geometry/deform.js';
import { evaluateNodeGraph, extractLayerContours2D, evaluateShapePathProp } from '../geometry/nodes.js';
import {
  createGLContext, createProgram, createRenderTarget, deleteRenderTarget,
  createCanvasTexture, uploadCanvasToTexture, createFullscreenQuad,
  createDynamicMeshBuffers, uploadMeshBuffers
} from './gl-utils.js';
import * as SH from './shaders.js';

const BLEND_MODE_MAP = { normal: 0, add: 1, screen: 2, multiply: 3, overlay: 4 };
const TRACK_MATTE_MAP = { alpha: 0, alphaInverted: 1, luma: 2, lumaInverted: 3 };

export class ForgeRenderer {
  constructor(canvas, particleManager) {
    this.canvas = canvas;
    this.particles = particleManager;
    const { gl, hasFloatFBO } = createGLContext(canvas);
    this.gl = gl;
    this.hasFloatFBO = hasFloatFBO;

    // Compile all shader programs
    this.prog = {
      shadow: createProgram(gl, SH.SHADOW_VS, SH.SHADOW_FS),
      pick: createProgram(gl, SH.PICK_VS, SH.PICK_FS),
      pbr: createProgram(gl, SH.PBR_VS, SH.PBR_FS),
      plane3d: createProgram(gl, SH.PLANE3D_VS, SH.PLANE3D_FS),
      particle: createProgram(gl, SH.PARTICLE_VS, SH.PARTICLE_FS),
      trail: createProgram(gl, SH.TRAIL_VS, SH.TRAIL_FS),
      dof: createProgram(gl, SH.DOF_FS ? SH.QUAD_VS : SH.QUAD_VS, SH.DOF_FS),
      blur: createProgram(gl, SH.QUAD_VS, SH.BLUR_FS),
      glowExtract: createProgram(gl, SH.QUAD_VS, SH.GLOW_EXTRACT_FS),
      glowCombine: createProgram(gl, SH.QUAD_VS, SH.GLOW_COMBINE_FS),
      dropShadow: createProgram(gl, SH.QUAD_VS, SH.DROPSHADOW_COMBINE_FS),
      hsl: createProgram(gl, SH.QUAD_VS, SH.HSL_FS),
      maskMatte: createProgram(gl, SH.QUAD_VS, SH.MASK_MATTE_FS),
      composite: createProgram(gl, SH.QUAD_VS, SH.COMPOSITE_FS),
      copy: createProgram(gl, SH.QUAD_VS, SH.COPY_FS),
    };

    this.quad = createFullscreenQuad(gl);
    this.meshBuf = createDynamicMeshBuffers(gl);
    this.planeBuf = this._createUnitPlaneBuffers();
    this.particleBuf = this._createParticleBuffers();
    this.trailBuf = this._createTrailBuffers();

    // Shadow map (1024x1024 depth texture — crisp PCF soft shadows & speedy on SwiftShader)
    this.shadowRT = createRenderTarget(gl, 1024, 1024, { color: false, depthTexture: true });

    // Reusable 2D rasterization canvases + WebGL textures
    this.rasterCanvas = document.createElement('canvas');
    this.rasterCtx = this.rasterCanvas.getContext('2d');
    this.maskCanvas = document.createElement('canvas');
    this.maskCtx = this.maskCanvas.getContext('2d');
    this.layerTex = createCanvasTexture(gl);
    this.maskTex = createCanvasTexture(gl);

    // Offscreen render target pool (resized on demand)
    this.rtWidth = 0;
    this.rtHeight = 0;
    this.rts = null;
    this.pickRT = null;

    // Frame evaluation cache for current render call (avoids rebuilding identical extruded meshes across shadow+main+particle!)
    this._frameMeshCache = new Map();
    this._lastCameraState = null;
    this._lastNodeResults = new Map();
    this._lastEvaluatedMeshes = new Map();
    this._revision = 1;
  }

  _createUnitPlaneBuffers() {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const posBuf = gl.createBuffer();
    const uvBuf = gl.createBuffer();
    const idxBuf = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -0.5, -0.5, 0,   0.5, -0.5, 0,   0.5, 0.5, 0,  -0.5, 0.5, 0
    ]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      0, 1,  1, 1,  1, 0,  0, 0
    ]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, posBuf, uvBuf, idxBuf };
  }

  _createParticleBuffers() {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    // Stride = 8 floats: x,y,z, size, r,g,b,a
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    gl.bindVertexArray(null);
    return { vao, vbo };
  }

  _createTrailBuffers() {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    // Stride = 8 floats: x,y,z, r,g,b,a, side
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 28);
    gl.bindVertexArray(null);
    return { vao, vbo };
  }

  ensureRenderTargets(w, h) {
    const rw = Math.max(64, Math.min(3840, Math.round(w)));
    const rh = Math.max(64, Math.min(2160, Math.round(h)));
    if (this.rts && this.rtWidth === rw && this.rtHeight === rh) return;

    const gl = this.gl;
    if (this.rts) {
      for (const rt of Object.values(this.rts)) {
        if (Array.isArray(rt)) rt.forEach(r => deleteRenderTarget(gl, r));
        else deleteRenderTarget(gl, rt);
      }
      if (this.pickRT) deleteRenderTarget(gl, this.pickRT);
    }

    this.rtWidth = rw;
    this.rtHeight = rh;
    this.rts = {
      // Depth-indexed comp ping-pong FBOs (supports nested pre-comps up to depth 3!)
      compA: [0, 1, 2, 3].map(() => createRenderTarget(gl, rw, rh)),
      compB: [0, 1, 2, 3].map(() => createRenderTarget(gl, rw, rh)),
      precompOut: [0, 1, 2, 3].map(() => createRenderTarget(gl, rw, rh)),
      // 3D world FBO with real hardware DEPTH_COMPONENT24 texture for DoF!
      scene3D: createRenderTarget(gl, rw, rh, { depthTexture: true }),
      dofOut: createRenderTarget(gl, rw, rh, { depthBuffer: true }),
      // Effects / Mask / Matte scratch buffers
      fxA: createRenderTarget(gl, rw, rh),
      fxB: createRenderTarget(gl, rw, rh),
      fxC: createRenderTarget(gl, rw, rh),
      matte: createRenderTarget(gl, rw, rh),
      // Motion blur accumulator
      accum: createRenderTarget(gl, rw, rh, { float: this.hasFloatFBO }),
    };
    this.pickRT = createRenderTarget(gl, Math.min(640, rw), Math.min(360, rh), { depthBuffer: true, nearest: true });
  }

  getLastCameraState() { return this._lastCameraState; }
  getLastNodeResults() { return this._lastNodeResults; }

  // Compute active 3D camera matrices (VP, view, proj, eye, target, fov, focusDistance, aperture, near, far)
  evaluateCamera(comp, t) {
    const W = comp.width, H = comp.height;
    const aspect = W / Math.max(1, H);
    const camLayer = comp.layers.find(l => l.type === 'camera' && l.visible && t >= l.inPoint && t <= l.outPoint);

    let eye = [W * 0.5, H * 0.5, -(H * 0.5) / Math.tan(38 * DEG2RAD * 0.5)];
    let target = [W * 0.5, H * 0.5, 0];
    let fovDeg = 38;
    let focusDistance = Math.abs(eye[2]);
    let aperture = 0;

    if (camLayer && camLayer.camera) {
      const wInfo = evalLayerWorldMatrix(comp, camLayer, t);
      eye = [wInfo.worldMatrix[12], wInfo.worldMatrix[13], wInfo.worldMatrix[14]];
      const rawTarget = evaluateProperty(comp, camLayer, camLayer.camera.target, 'camera.target', t);
      // If camera has a parent, transform target in parent space or keep world target if unparented
      if (wInfo.parentWorldMatrix) {
        target = m4TransformPoint(wInfo.parentWorldMatrix, [rawTarget[0] || 0, rawTarget[1] || 0, rawTarget[2] || 0]);
      } else {
        target = [rawTarget[0] || W * 0.5, rawTarget[1] || H * 0.5, rawTarget[2] || 0];
      }
      fovDeg = clamp(evaluateProperty(comp, camLayer, camLayer.camera.fov, 'camera.fov', t), 12, 115);
      focusDistance = Math.max(40, evaluateProperty(comp, camLayer, camLayer.camera.focusDistance, 'camera.focusDistance', t));
      aperture = clamp(evaluateProperty(comp, camLayer, camLayer.camera.aperture, 'camera.aperture', t), 0, 50);
    }

    const near = 20;
    const far = 9500;
    const fovRad = fovDeg * DEG2RAD;
    const proj = m4Perspective(fovRad, aspect, near, far);
    const view = m4LookAt(eye, target, [0, -1, 0]);
    const vp = m4Multiply(proj, view);

    return {
      eye, target, fovDeg, fovRad, focusDistance, aperture, near, far, aspect,
      view, proj, vp, width: W, height: H,
      focalScale: 0.5 / Math.tan(fovRad * 0.5),
    };
  }

  // Evaluate 3D mesh for a geo3d layer at time t (with per-frame memoization so Shadow, Main, Particle & Picking share!)
  resolveLayer3DMesh(comp, layer, t, nodeResults) {
    const cacheKey = `${comp.id}:${layer.id}:${Math.round(t * 10000)}`;
    if (this._frameMeshCache.has(cacheKey)) return this._frameMeshCache.get(cacheKey);

    const g = layer.geo3d;
    if (!g) return createEmptyMesh();
    const wInfo = evalLayerWorldMatrix(comp, layer, t);
    let mesh = null;

    if (g.sourceType === 'node' && g.sourceNodeId && nodeResults?.has(g.sourceNodeId)) {
      const nr = nodeResults.get(g.sourceNodeId);
      if (nr?.geo?.kind === 'mesh3d' && nr.geo.mesh) {
        mesh = nr.geo.mesh;
      } else if (nr?.geo?.contours) {
        const depth = evaluateProperty(comp, layer, g.extrudeDepth, 'geo3d.extrudeDepth', t);
        const bevel = evaluateProperty(comp, layer, g.bevelSize, 'geo3d.bevelSize', t);
        mesh = extrudeContoursToMesh(nr.geo.contours, {
          depth, bevelSize: bevel, bevelSegments: g.bevelSegments ?? 3, subdivideStep: g.subdivideStep ?? 28
        });
      }
    } else if (g.sourceType === 'layer' && g.sourceLayerId) {
      const srcL = comp.layers.find(l => l.id === g.sourceLayerId);
      if (srcL) {
        const contours = extractLayerContours2D(comp, srcL, t, nodeResults);
        const depth = evaluateProperty(comp, layer, g.extrudeDepth, 'geo3d.extrudeDepth', t);
        const bevel = evaluateProperty(comp, layer, g.bevelSize, 'geo3d.bevelSize', t);
        mesh = extrudeContoursToMesh(contours, {
          depth, bevelSize: bevel, bevelSegments: g.bevelSegments ?? 3, subdivideStep: g.subdivideStep ?? 28
        });
      }
    } else if (g.sourceType === 'anvil') {
      mesh = buildAnvilMesh(g.boxSize || [1050, 140, 680]);
    } else if (g.sourceType === 'hammer') {
      mesh = buildHammerMesh(g.boxSize || [170, 96, 108]);
    } else if (g.sourceType === 'box') {
      const [bw, bh, bd] = g.boxSize || [220, 220, 220];
      mesh = buildSubdividedBoxMesh(bw, bh, bd, 8, 4, 8);
    } else if (g.sourceType === 'plane') {
      const [pw, , pd] = g.boxSize || [900, 10, 650];
      mesh = buildPlaneMesh(pw, pd, 12, 10);
    } else if (g.sourceType === 'sphere') {
      mesh = buildSphereMesh((g.boxSize?.[0] || 140) * 0.5, 24, 16);
    }

    if (!mesh) mesh = createEmptyMesh();

    // Apply layer-level Bend, Twist, and linked Spatial Field deformations
    // (skip duplicate bend/twist if already applied by a Deform3D node referencing this layer)
    const drivenByDeformNode = g.sourceType === 'node' &&
      (comp.nodeGraph?.nodes || []).some(n => n.type === 'Deform3D' && n.params?.driveLayerId === layer.id);
    const bend = drivenByDeformNode ? 0 : evaluateProperty(comp, layer, g.bend, 'geo3d.bend', t);
    const twist = drivenByDeformNode ? 0 : evaluateProperty(comp, layer, g.twist, 'geo3d.twist', t);
    const fields = collectEvaluatedFields(comp, g.fieldIds || [], t);
    if (mesh.vertexCount > 0 && (Math.abs(bend) > 1e-3 || Math.abs(twist) > 1e-3 || fields.length > 0)) {
      mesh = deformMesh3D(mesh, { bend, twist, fields, worldMatrix: wInfo.worldMatrix });
    }

    this._frameMeshCache.set(cacheKey, mesh);
    return mesh;
  }

  // Geometry resolver passed to ParticleSystemManager for deformed surface emitters, curve emitters, and colliders
  _makeParticleSceneResolver(comp, nodeResultsAtT) {
    const stepNodeCache = new Map();
    const getNodeRes = (c, tNow) => {
      // Strictly canonical quantized timestamp so jumping to t vs stepping sequentially is 100% bit-identical!
      const qKey = Math.floor(Math.max(0, tNow) * 30 + 1e-5);
      if (stepNodeCache.has(qKey)) return stepNodeCache.get(qKey);
      const canonicalT = qKey / 30;
      const res = evaluateNodeGraph(c, canonicalT);
      if (stepNodeCache.size > 48) stepNodeCache.clear();
      stepNodeCache.set(qKey, res);
      return res;
    };

    return (c, layerId, tNow, tPrev, nodeId = null) => {
      const qKey = Math.floor(Math.max(0, tNow) * 30 + 1e-5);
      const canonicalT = qKey / 30;
      if (nodeId) {
        const nr = getNodeRes(c, tNow);
        const out = nr.get(nodeId);
        const hostL = c.layers.find(l => l.id === layerId) || c.layers.find(l => l.geo3d?.sourceNodeId === nodeId);
        const wm = hostL ? evalLayerWorldMatrix(c, hostL, tNow).worldMatrix : m4Identity();
        const pwm = hostL ? evalLayerWorldMatrix(c, hostL, Math.max(0, tPrev)).worldMatrix : wm;
        return {
          mesh: out?.geo?.mesh || null,
          contours: out?.geo?.contours || null,
          worldMatrix: wm,
          prevWorldMatrix: pwm,
        };
      }
      const layer = c.layers.find(l => l.id === layerId);
      if (!layer || !layer.visible || tNow < layer.inPoint || tNow > layer.outPoint) return null;
      const wm = evalLayerWorldMatrix(c, layer, tNow).worldMatrix;
      const pwm = evalLayerWorldMatrix(c, layer, Math.max(0, tPrev)).worldMatrix;
      if (layer.type === 'geo3d') {
        const needsNodes = layer.geo3d?.sourceType === 'node' || layer.geo3d?.sourceType === 'layer';
        const nr = needsNodes ? getNodeRes(c, tNow) : null;
        return {
          mesh: this.resolveLayer3DMesh(c, layer, needsNodes ? canonicalT : tNow, nr),
          contours: null,
          worldMatrix: wm,
          prevWorldMatrix: pwm,
        };
      }
      if (layer.type === 'shape' || layer.type === 'text') {
        const nr = layer.shape?.sourceNodeId ? getNodeRes(c, tNow) : null;
        return {
          mesh: null,
          contours: extractLayerContours2D(c, layer, tNow, nr),
          worldMatrix: wm,
          prevWorldMatrix: pwm,
        };
      }
      return { mesh: null, contours: null, worldMatrix: wm, prevWorldMatrix: pwm };
    };
  }

  // Main public render entry point!
  render(project, comp, t, revision = 1, opts = {}) {
    this._revision = revision;
    this._frameMeshCache.clear();
    this._curRenderTime = t;

    const targetW = opts.width || this.canvas.width || comp.width;
    const targetH = opts.height || this.canvas.height || comp.height;
    this.ensureRenderTargets(targetW, targetH);

    const gl = this.gl;
    const hasBlurLayers = comp.motionBlur && !opts.disableMotionBlur &&
      comp.layers.some(l => l.visible && l.motionBlur && t >= l.inPoint && t <= l.outPoint);

    let finalRT;
    if (hasBlurLayers) {
      const samples = clamp(Math.round(comp.shutterSamples || 5), 3, 9);
      const frameDur = 1 / Math.max(1, comp.fps || 30);
      const tStart = t + (comp.shutterPhase / 360) * frameDur;
      const tSpan = (comp.shutterAngle / 360) * frameDur;

      // Clear accumulator
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.rts.accum.fbo);
      gl.viewport(0, 0, this.rtWidth, this.rtHeight);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      for (let s = 0; s < samples; s++) {
        const st = Math.max(0, tStart + (s / (samples - 1)) * tSpan);
        this._frameMeshCache.clear();
        const sampleRT = this._renderCompToRT(project, comp, st, 0, s === Math.floor(samples / 2));

        // Additive accumulate with weight 1/samples
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.rts.accum.fbo);
        gl.viewport(0, 0, this.rtWidth, this.rtHeight);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        this._drawCopy(sampleRT.colorTex, 1 / samples);
        gl.disable(gl.BLEND);
      }
      // Refresh metadata at exact main timestamp t for overlays & node inspector
      this._lastCameraState = this.evaluateCamera(comp, t);
      this._lastNodeResults = evaluateNodeGraph(comp, t);
      finalRT = this.rts.accum;
    } else {
      finalRT = this._renderCompToRT(project, comp, t, 0, true);
    }

    // Present finalRT to screen canvas
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clearColor(0.03, 0.035, 0.045, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this._drawCopy(finalRT.colorTex, 1.0);
  }

  _renderCompToRT(project, comp, t, depth, captureMeta) {
    const gl = this.gl;
    const W = this.rtWidth, H = this.rtHeight;
    const nodeResults = evaluateNodeGraph(comp, t);
    const cam = this.evaluateCamera(comp, t);

    if (depth === 0 && captureMeta) {
      this._lastCameraState = cam;
      this._lastNodeResults = nodeResults;
    }

    // Track matte consumer map: if layer i has trackMatte !== 'none', layer i-1 acts as its matte (hidden from normal draw!)
    const consumedAsMatte = new Set();
    for (let i = 1; i < comp.layers.length; i++) {
      const l = comp.layers[i];
      if (l.visible && l.trackMatte && l.trackMatte !== 'none') {
        consumedAsMatte.add(comp.layers[i - 1].id);
      }
    }

    let dst = this.rts.compA[depth];
    let tmp = this.rts.compB[depth];
    const swap = () => { const sw = dst; dst = tmp; tmp = sw; };

    // Clear composition background
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
    gl.viewport(0, 0, W, H);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    if (comp.bgColor === 'transparent') {
      gl.clearColor(0, 0, 0, 0);
    } else {
      const bg = hexToRgb01(comp.bgColor || '#090b0f');
      gl.clearColor(bg[0], bg[1], bg[2], 1.0);
    }
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Collect active lights in this comp
    const lights = this._collectLights(comp, t);

    // Walk layers bottom-to-top (AE order: index N-1 is bottom, 0 is top!)
    let idx = comp.layers.length - 1;
    while (idx >= 0) {
      const layer = comp.layers[idx];
      if (!layer.visible || t < layer.inPoint || t > layer.outPoint || consumedAsMatte.has(layer.id)) {
        idx--;
        continue;
      }
      if (layer.type === 'camera' || layer.type === 'light' || layer.type === 'null' || layer.type === 'field' || layer.type === 'audio') {
        idx--;
        continue;
      }

      // Group contiguous 3D layers into ONE unified 3D depth-buffered render pass!
      if (layer.is3D && layer.type !== 'adjustment') {
        const group3D = [];
        while (idx >= 0) {
          const cur = comp.layers[idx];
          if (cur.type === 'camera' || cur.type === 'light' || cur.type === 'null' || cur.type === 'field' || cur.type === 'audio') {
            idx--;
            continue;
          }
          if (!cur.visible || t < cur.inPoint || t > cur.outPoint || consumedAsMatte.has(cur.id)) {
            idx--;
            continue;
          }
          if (cur.is3D && cur.type !== 'adjustment') {
            group3D.push(cur);
            idx--;
          } else {
            break;
          }
        }
        if (group3D.length > 0) {
          const worldTex = this._renderUnified3DPass(project, comp, group3D, cam, lights, t, depth, nodeResults);
          this._compositeOnto(dst, tmp, worldTex, 0, 1.0);
          swap();
        }
        continue;
      }

      // Adjustment Layer: runs its effects on current accumulated `dst`, masked by its masks & opacity!
      if (layer.type === 'adjustment') {
        const wInfo = evalLayerWorldMatrix(comp, layer, t);
        const opacity = clamp(wInfo.opacity / 100, 0, 1);
        if (opacity > 0.001 && (layer.effects || []).some(e => e.enabled)) {
          // Copy current dst into fxA
          gl.bindFramebuffer(gl.FRAMEBUFFER, this.rts.fxA.fbo);
          gl.viewport(0, 0, W, H);
          gl.disable(gl.BLEND);
          this._drawCopy(dst.colorTex, 1.0);
          let processedTex = this._applyEffectsStack(comp, layer, this.rts.fxA.colorTex, t);
          // Apply adjustment layer's own masks (if any)
          if (layer.masks && layer.masks.length > 0) {
            processedTex = this._applyLayerMasks(comp, layer, processedTex, wInfo.worldMatrix, t);
          }
          const blendInt = BLEND_MODE_MAP[layer.blendMode] ?? 0;
          this._compositeOnto(dst, tmp, processedTex, blendInt, opacity);
          swap();
        }
        idx--;
        continue;
      }

      // Regular 2D Layer (`shape`, `text`, `precomp`)
      const wInfo = evalLayerWorldMatrix(comp, layer, t);
      const opacity = clamp(wInfo.opacity / 100, 0, 1);
      if (opacity > 0.001) {
        let srcTex = this._render2DLayerSource(project, comp, layer, wInfo.worldMatrix, t, depth, nodeResults);
        if (srcTex) {
          // 1. Apply layer masks
          if (layer.masks && layer.masks.length > 0) {
            srcTex = this._applyLayerMasks(comp, layer, srcTex, wInfo.worldMatrix, t);
          }
          // 2. Apply track matte from layer above (idx - 1) if configured
          if (layer.trackMatte && layer.trackMatte !== 'none' && idx > 0) {
            const matteLayer = comp.layers[idx - 1];
            const mInfo = evalLayerWorldMatrix(comp, matteLayer, t);
            const matteTex = this._render2DLayerSource(project, comp, matteLayer, mInfo.worldMatrix, t, depth, nodeResults, true);
            if (matteTex) {
              srcTex = this._applyTrackMatte(srcTex, matteTex, TRACK_MATTE_MAP[layer.trackMatte] ?? 0);
            }
          }
          // 3. Apply orderable effects stack (Blur, Glow, DropShadow, HSL) — extends freely across full comp bounds!
          if (layer.effects && layer.effects.some(e => e.enabled)) {
            srcTex = this._applyEffectsStack(comp, layer, srcTex, t);
          }
          // 4. Composite with 5 premultiplied blend modes
          const blendInt = BLEND_MODE_MAP[layer.blendMode] ?? 0;
          this._compositeOnto(dst, tmp, srcTex, blendInt, opacity);
          swap();
        }
      }
      idx--;
    }

    return dst;
  }

  _collectLights(comp, t) {
    const out = [];
    for (const l of comp.layers) {
      if (l.type !== 'light' || !l.visible || t < l.inPoint || t > l.outPoint || !l.light) continue;
      const wInfo = evalLayerWorldMatrix(comp, l, t);
      const pos = [wInfo.worldMatrix[12], wInfo.worldMatrix[13], wInfo.worldMatrix[14]];
      const target = evaluateProperty(comp, l, l.light.target, 'light.target', t) || [comp.width * 0.5, comp.height * 0.5, 0];
      const intensity = Math.max(0, evaluateProperty(comp, l, l.light.intensity, 'light.intensity', t));
      const radius = Math.max(50, evaluateProperty(comp, l, l.light.radius, 'light.radius', t));
      const color = hexToRgb01(l.light.color || '#ffffff');
      const isPoint = l.light.lightType === 'point';
      const dirToLight = v3Norm(v3Sub(pos, target));
      out.push({
        id: l.id,
        type: isPoint ? 1 : 0,
        pos,
        target,
        posDir: isPoint ? pos : dirToLight,
        color,
        intensity,
        radius,
        castShadow: !isPoint && !!l.light.castShadow,
      });
      if (out.length >= 6) break;
    }
    if (out.length === 0) {
      // Fallback studio directional light so 3D objects in brand-new empty projects are always readable
      out.push({
        id: '_default_light',
        type: 0,
        pos: [comp.width * 0.2, comp.height * -0.4, -700],
        target: [comp.width * 0.5, comp.height * 0.5, 0],
        posDir: v3Norm([-0.35, -0.72, -0.58]),
        color: [1.0, 0.95, 0.88],
        intensity: 2.0,
        radius: 1000,
        castShadow: true,
      });
    }
    return out;
  }

  _renderUnified3DPass(project, comp, layers3D, cam, lights, t, depth, nodeResults) {
    const gl = this.gl;
    const W = this.rtWidth, H = this.rtHeight;

    // 1. Resolve Shadow Map from first shadow-casting directional light
    let shadowLightIdx = lights.findIndex(l => l.castShadow);
    const lightVP = m4Identity();
    if (shadowLightIdx >= 0) {
      const sl = lights[shadowLightIdx];
      const sceneCenter = [comp.width * 0.5, comp.height * 0.5, 0];
      const lightEye = [
        sceneCenter[0] + sl.posDir[0] * 1400,
        sceneCenter[1] + sl.posDir[1] * 1400,
        sceneCenter[2] + sl.posDir[2] * 1400,
      ];
      const lView = m4LookAt(lightEye, sceneCenter, [0, -1, 0]);
      const span = Math.max(comp.width, comp.height) * 0.72;
      const lProj = m4Ortho(-span, span, -span, span, 100, 3400);
      m4Multiply(lProj, lView, lightVP);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowRT.fbo);
      gl.viewport(0, 0, this.shadowRT.width, this.shadowRT.height);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.clear(gl.DEPTH_BUFFER_BIT);

      const sp = this.prog.shadow;
      gl.useProgram(sp.program);
      gl.uniformMatrix4fv(sp.uniforms.uLightVP, false, lightVP);

      for (const layer of layers3D) {
        if (layer.type !== 'geo3d' || !layer.geo3d?.castShadow) continue;
        const mesh = this.resolveLayer3DMesh(comp, layer, t, nodeResults);
        if (!mesh || mesh.triangleCount === 0) continue;
        const wInfo = evalLayerWorldMatrix(comp, layer, t);
        if (wInfo.opacity <= 0.1) continue;
        gl.uniformMatrix4fv(sp.uniforms.uModel, false, wInfo.worldMatrix);
        uploadMeshBuffers(gl, this.meshBuf, mesh);
        gl.bindVertexArray(this.meshBuf.vao);
        gl.drawElements(gl.TRIANGLES, this.meshBuf.indexCount, gl.UNSIGNED_INT, 0);
      }
      gl.bindVertexArray(null);
    }

    // 2. Render 3D Scene into scene3D FBO (color + hardware DEPTH_COMPONENT24 texture!)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.rts.scene3D.fbo);
    gl.viewport(0, 0, W, H);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 2a. Opaque 3D Solids first (depth write ON)
    const transparentSolids = [];
    const planes3D = [];
    const particleLayers = [];

    for (const layer of layers3D) {
      if (layer.type === 'geo3d') {
        const wInfo = evalLayerWorldMatrix(comp, layer, t);
        const matOp = evaluateProperty(comp, layer, layer.material.opacity, 'material.opacity', t);
        const effOp = clamp((wInfo.opacity / 100) * matOp, 0, 1);
        if (effOp <= 0.005) continue;
        if (effOp < 0.995) transparentSolids.push({ layer, wInfo, effOp });
        else this._drawPBRSolid(comp, layer, wInfo, effOp, cam, lights, shadowLightIdx, lightVP, t, nodeResults);
      } else if (layer.type === 'particle') {
        particleLayers.push(layer);
      } else {
        planes3D.push(layer);
      }
    }

    // 2b. 3D Textured Planes (3D shape / text / precomp participating in unified depth space!)
    for (const layer of planes3D) {
      const wInfo = evalLayerWorldMatrix(comp, layer, t);
      const opacity = clamp(wInfo.opacity / 100, 0, 1);
      if (opacity <= 0.005) continue;
      this._draw3DPlaneLayer(project, comp, layer, wInfo, opacity, cam, t, depth, nodeResults);
    }

    // 2c. Semi-transparent 3D Solids (depth test ON, blended back-to-front)
    if (transparentSolids.length > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      for (const item of transparentSolids) {
        this._drawPBRSolid(comp, item.layer, item.wInfo, item.effOp, cam, lights, shadowLightIdx, lightVP, t, nodeResults);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    gl.disable(gl.DEPTH_TEST);

    // 3. Physical Depth-of-Field Pass on 3D solids & planes reading real hardware DEPTH_COMPONENT24 texture!
    let target3DRT = this.rts.scene3D;
    if (cam.aperture > 0.05) {
      const p = this.prog.dof;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.rts.dofOut.fbo);
      gl.viewport(0, 0, W, H);
      gl.useProgram(p.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.rts.scene3D.colorTex);
      gl.uniform1i(p.uniforms.uColorTex, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.rts.scene3D.depthTex);
      gl.uniform1i(p.uniforms.uDepthTex, 1);
      gl.uniform2f(p.uniforms.uTexelSize, 1 / W, 1 / H);
      gl.uniform1f(p.uniforms.uNear, cam.near);
      gl.uniform1f(p.uniforms.uFar, cam.far);
      gl.uniform1f(p.uniforms.uFocusDist, cam.focusDistance);
      gl.uniform1f(p.uniforms.uAperture, cam.aperture);
      gl.bindVertexArray(this.quad.vao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
      // Unbind depthTex from sampler unit 1 before blitting depth into dofOut
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, null);

      // Copy exact hardware depth buffer from scene3D -> dofOut so sparks & trails occlude identically!
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.rts.scene3D.fbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.rts.dofOut.fbo);
      gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      target3DRT = this.rts.dofOut;
    }

    // 4. 3D Particles & Volumetric Spark Trails (DEPTH_TEST ON against real hardware depth, blazing additive glow!)
    if (particleLayers.length > 0 && this.particles) {
      const resolver = this._makeParticleSceneResolver(comp, nodeResults);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target3DRT.fbo);
      gl.viewport(0, 0, W, H);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);

      for (const pLayer of particleLayers) {
        const wInfo = evalLayerWorldMatrix(comp, pLayer, t);
        const layerAlpha = clamp(wInfo.opacity / 100, 0, 1);
        if (layerAlpha <= 0.005) continue;
        const simData = this.particles.evaluateLayer(comp, pLayer, t, this._revision, resolver);
        this._draw3DTrails(simData.trails, cam, layerAlpha);
        this._draw3DParticles(simData.particles, cam, layerAlpha);
      }

      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
    }

    return target3DRT.colorTex;
  }

  _drawPBRSolid(comp, layer, wInfo, opacity, cam, lights, shadowLightIdx, lightVP, t, nodeResults) {
    const gl = this.gl;
    const mesh = this.resolveLayer3DMesh(comp, layer, t, nodeResults);
    if (!mesh || mesh.triangleCount === 0) return;

    const p = this.prog.pbr;
    gl.useProgram(p.program);
    gl.uniformMatrix4fv(p.uniforms.uVP, false, cam.vp);
    gl.uniformMatrix4fv(p.uniforms.uModel, false, wInfo.worldMatrix);
    gl.uniformMatrix3fv(p.uniforms.uNormalMat, false, m4NormalMat3(wInfo.worldMatrix));
    gl.uniformMatrix4fv(p.uniforms.uLightVP, false, lightVP);
    gl.uniform3fv(p.uniforms.uCamPos, cam.eye);

    const mat = layer.material;
    const baseRgb = hexToRgb01(mat.baseColor || '#7d8590');
    const emRgb = hexToRgb01(mat.emissiveColor || '#ff5e14');
    const metallic = clamp(evaluateProperty(comp, layer, mat.metallic, 'material.metallic', t), 0, 1);
    const roughness = clamp(evaluateProperty(comp, layer, mat.roughness, 'material.roughness', t), 0.04, 1);
    const emInt = Math.max(0, evaluateProperty(comp, layer, mat.emissiveIntensity, 'material.emissiveIntensity', t));

    gl.uniform3fv(p.uniforms.uBaseColor, baseRgb);
    gl.uniform1f(p.uniforms.uMetallic, metallic);
    gl.uniform1f(p.uniforms.uRoughness, roughness);
    gl.uniform3fv(p.uniforms.uEmissiveColor, emRgb);
    gl.uniform1f(p.uniforms.uEmissiveIntensity, emInt);
    gl.uniform1f(p.uniforms.uOpacity, opacity);
    gl.uniform1f(p.uniforms.uHammerTexture, mat.hammerTexture ?? 0.45);
    gl.uniform1i(p.uniforms.uReceiveShadow, layer.geo3d?.receiveShadow ? 1 : 0);
    gl.uniform1i(p.uniforms.uHasShadowMap, shadowLightIdx >= 0 ? 1 : 0);
    gl.uniform1i(p.uniforms.uShadowLightIndex, shadowLightIdx);
    gl.uniform1f(p.uniforms.uTime, t);

    // Upload active lights
    const count = Math.min(6, lights.length);
    gl.uniform1i(p.uniforms.uLightCount, count);
    const types = new Int32Array(6);
    const posDirs = new Float32Array(18);
    const colors = new Float32Array(18);
    const ints = new Float32Array(6);
    const radii = new Float32Array(6);
    for (let i = 0; i < count; i++) {
      types[i] = lights[i].type;
      posDirs.set(lights[i].posDir, i * 3);
      colors.set(lights[i].color, i * 3);
      ints[i] = lights[i].intensity;
      radii[i] = lights[i].radius;
    }
    gl.uniform1iv(p.uniforms.uLightTypes, types);
    gl.uniform3fv(p.uniforms.uLightPosDir, posDirs);
    gl.uniform3fv(p.uniforms.uLightColors, colors);
    gl.uniform1fv(p.uniforms.uLightIntensities, ints);
    gl.uniform1fv(p.uniforms.uLightRadii, radii);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowRT.depthTex);
    gl.uniform1i(p.uniforms.uShadowMap, 0);

    uploadMeshBuffers(gl, this.meshBuf, mesh);
    gl.bindVertexArray(this.meshBuf.vao);
    gl.drawElements(gl.TRIANGLES, this.meshBuf.indexCount, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
  }

  _draw3DPlaneLayer(project, comp, layer, wInfo, opacity, cam, t, depth, nodeResults) {
    const gl = this.gl;
    let tex = null;
    let planeW = comp.width, planeH = comp.height;
    let localOffsetX = 0, localOffsetY = 0;

    if (layer.type === 'precomp') {
      tex = this._renderPrecompTexture(project, comp, layer, t, depth);
    } else {
      // Rasterize local shape/text centered on its own bounds
      const info = this._rasterizeLocalVectorLayer(comp, layer, t, nodeResults);
      if (!info) return;
      tex = this.layerTex;
      planeW = info.width;
      planeH = info.height;
      localOffsetX = info.centerX;
      localOffsetY = info.centerY;
    }
    if (!tex) return;

    // Build model matrix scaling unit plane [-0.5..0.5] to planeW x planeH at (localOffsetX, localOffsetY)
    const localScale = new Float32Array([
      planeW, 0, 0, 0,
      0, planeH, 0, 0,
      0, 0, 1, 0,
      localOffsetX, localOffsetY, 0, 1
    ]);
    const model = m4Multiply(wInfo.worldMatrix, localScale);

    const p = this.prog.plane3d;
    gl.useProgram(p.program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniformMatrix4fv(p.uniforms.uVP, false, cam.vp);
    gl.uniformMatrix4fv(p.uniforms.uModel, false, model);
    gl.uniform1f(p.uniforms.uOpacity, opacity);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(p.uniforms.uTex, 0);

    gl.bindVertexArray(this.planeBuf.vao);
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }

  _draw3DParticles(particles, cam, layerAlpha) {
    if (!particles || particles.length === 0) return;
    const gl = this.gl;
    const data = new Float32Array(particles.length * 8);
    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      const o = i * 8;
      data[o] = pt.x; data[o + 1] = pt.y; data[o + 2] = pt.z;
      data[o + 3] = pt.size;
      data[o + 4] = pt.r; data[o + 5] = pt.g; data[o + 6] = pt.b;
      data[o + 7] = pt.alpha * layerAlpha;
    }
    const p = this.prog.particle;
    gl.useProgram(p.program);
    gl.uniformMatrix4fv(p.uniforms.uVP, false, cam.vp);
    gl.uniform1f(p.uniforms.uViewportHeight, this.rtHeight);
    gl.uniform1f(p.uniforms.uFocalScale, cam.focalScale);

    gl.bindVertexArray(this.particleBuf.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleBuf.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.POINTS, 0, particles.length);
    gl.bindVertexArray(null);
  }

  _draw3DTrails(trails, cam, layerAlpha) {
    if (!trails || trails.length === 0) return;
    const gl = this.gl;
    // Build camera-facing ribbon triangles (2 triangles = 6 verts per segment)
    let totalSegs = 0;
    for (const tr of trails) if (tr.points.length >= 2) totalSegs += tr.points.length - 1;
    if (totalSegs === 0) return;

    const verts = new Float32Array(totalSegs * 6 * 8);
    let ptr = 0;
    const eye = cam.eye;

    for (const tr of trails) {
      const pts = tr.points;
      const n = pts.length;
      if (n < 2) continue;
      for (let i = 0; i < n - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const f0 = 1 - i / (n - 1);
        const f1 = 1 - (i + 1) / (n - 1);
        const tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
        const tLen = Math.hypot(tx, ty, tz);
        if (tLen < 1e-4) continue;
        const vx = eye[0] - a[0], vy = eye[1] - a[1], vz = eye[2] - a[2];
        // side = normalize(cross(tangent, toEye))
        let sx = ty * vz - tz * vy;
        let sy = tz * vx - tx * vz;
        let sz = tx * vy - ty * vx;
        const sLen = Math.hypot(sx, sy, sz) || 1;
        sx /= sLen; sy /= sLen; sz /= sLen;

        const w0 = tr.width * 0.5 * f0;
        const w1 = tr.width * 0.5 * f1;
        const a0 = tr.alpha * f0 * layerAlpha;
        const a1 = tr.alpha * f1 * layerAlpha;

        const pushV = (x, y, z, al, side) => {
          verts[ptr++] = x; verts[ptr++] = y; verts[ptr++] = z;
          verts[ptr++] = tr.r; verts[ptr++] = tr.g; verts[ptr++] = tr.b;
          verts[ptr++] = al; verts[ptr++] = side;
        };

        const p0L = [a[0] - sx * w0, a[1] - sy * w0, a[2] - sz * w0];
        const p0R = [a[0] + sx * w0, a[1] + sy * w0, a[2] + sz * w0];
        const p1L = [b[0] - sx * w1, b[1] - sy * w1, b[2] - sz * w1];
        const p1R = [b[0] + sx * w1, b[1] + sy * w1, b[2] + sz * w1];

        pushV(p0L[0], p0L[1], p0L[2], a0, -1);
        pushV(p0R[0], p0R[1], p0R[2], a0, 1);
        pushV(p1R[0], p1R[1], p1R[2], a1, 1);

        pushV(p0L[0], p0L[1], p0L[2], a0, -1);
        pushV(p1R[0], p1R[1], p1R[2], a1, 1);
        pushV(p1L[0], p1L[1], p1L[2], a1, -1);
      }
    }
    const vertCount = ptr / 8;
    if (vertCount === 0) return;

    const p = this.prog.trail;
    gl.useProgram(p.program);
    gl.uniformMatrix4fv(p.uniforms.uVP, false, cam.vp);
    gl.bindVertexArray(this.trailBuf.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.trailBuf.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts.subarray(0, ptr), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, vertCount);
    gl.bindVertexArray(null);
  }

  // --- 2D Layer Rendering (Shapes, Text, Precomps) ---
  _renderPrecompTexture(project, parentComp, layer, t, depth) {
    if (depth >= 3 || !layer.precomp?.compId) return null;
    const subComp = project.comps.find(c => c.id === layer.precomp.compId);
    if (!subComp || subComp.id === parentComp.id) return null;

    let subTime;
    if (layer.precomp.timeRemapEnabled) {
      subTime = clamp(evaluateProperty(parentComp, layer, layer.precomp.timeRemap, 'precomp.timeRemap', t), 0, subComp.duration);
    } else {
      subTime = clamp(t - (layer.precomp.startTime || 0), 0, subComp.duration);
    }
    const subRT = this._renderCompToRT(project, subComp, subTime, depth + 1, false);
    // Copy into dedicated precompOut[depth] so subsequent effects on parent don't collide
    const gl = this.gl;
    const outRT = this.rts.precompOut[depth];
    gl.bindFramebuffer(gl.FRAMEBUFFER, outRT.fbo);
    gl.viewport(0, 0, this.rtWidth, this.rtHeight);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this._drawCopy(subRT.colorTex, 1.0);
    return outRT.colorTex;
  }

  _rasterizeLocalVectorLayer(comp, layer, t, nodeResults) {
    const contours = extractLayerContours2D(comp, layer, t, nodeResults);
    if (!contours || contours.length === 0) return null;
    const b = computeContoursBounds(contours);
    const pad = 64;
    const w = clamp(Math.ceil(b.width + pad * 2), 64, 1536);
    const h = clamp(Math.ceil(b.height + pad * 2), 64, 1536);
    const cx = (b.minX + b.maxX) * 0.5;
    const cy = (b.minY + b.maxY) * 0.5;

    if (this.rasterCanvas.width !== w || this.rasterCanvas.height !== h) {
      this.rasterCanvas.width = w;
      this.rasterCanvas.height = h;
    }
    const ctx = this.rasterCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.translate(w * 0.5 - cx, h * 0.5 - cy);
    this._paintContoursOn2DCanvas(ctx, comp, layer, contours, null, t);
    uploadCanvasToTexture(this.gl, this.layerTex, this.rasterCanvas, true);
    return { width: w, height: h, centerX: cx, centerY: cy };
  }

  _render2DLayerSource(project, comp, layer, worldMatrix, t, depth, nodeResults, toMatteRT = false) {
    const gl = this.gl;
    const W = this.rtWidth, H = this.rtHeight;
    const sx = W / comp.width, sy = H / comp.height;

    if (layer.type === 'precomp') {
      const preTex = this._renderPrecompTexture(project, comp, layer, t, depth);
      if (!preTex) return null;
      // Draw precomp transformed by worldMatrix using a 2D ortho projection!
      const targetRT = toMatteRT ? this.rts.matte : this.rts.fxA;
      gl.bindFramebuffer(gl.FRAMEBUFFER, targetRT.fbo);
      gl.viewport(0, 0, W, H);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      const ortho = m4Ortho(0, comp.width, comp.height, 0, -1000, 1000);
      const planeMat = new Float32Array([
        comp.width, 0, 0, 0,
        0, comp.height, 0, 0,
        0, 0, 1, 0,
        comp.width * 0.5, comp.height * 0.5, 0, 1,
      ]);
      const model = m4Multiply(worldMatrix, planeMat);
      const p = this.prog.plane3d;
      gl.useProgram(p.program);
      gl.uniformMatrix4fv(p.uniforms.uVP, false, ortho);
      gl.uniformMatrix4fv(p.uniforms.uModel, false, model);
      gl.uniform1f(p.uniforms.uOpacity, 1.0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, preTex);
      gl.uniform1i(p.uniforms.uTex, 0);
      gl.bindVertexArray(this.planeBuf.vao);
      gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
      gl.bindVertexArray(null);
      return targetRT.colorTex;
    }

    // Shape or Text 2D layer rasterized across full comp canvas (so transforms, glow & dropShadow extend past bounds!)
    const contours = extractLayerContours2D(comp, layer, t, nodeResults);
    if (!contours || contours.length === 0) return null;

    if (this.rasterCanvas.width !== W || this.rasterCanvas.height !== H) {
      this.rasterCanvas.width = W;
      this.rasterCanvas.height = H;
    }
    const ctx = this.rasterCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.scale(sx, sy);
    // Apply 2D affine part of worldMatrix (column-major: m[0], m[1], m[4], m[5], m[12], m[13])
    ctx.transform(worldMatrix[0], worldMatrix[1], worldMatrix[4], worldMatrix[5], worldMatrix[12], worldMatrix[13]);
    this._paintContoursOn2DCanvas(ctx, comp, layer, contours, worldMatrix, t);
    ctx.restore();

    uploadCanvasToTexture(gl, this.layerTex, this.rasterCanvas, true);
    const targetRT = toMatteRT ? this.rts.matte : this.rts.fxA;
    gl.bindFramebuffer(gl.FRAMEBUFFER, targetRT.fbo);
    gl.viewport(0, 0, W, H);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this._drawCopy(this.layerTex, 1.0);
    return targetRT.colorTex;
  }

  _paintContoursOn2DCanvas(ctx, comp, layer, contours, worldMatrix, t) {
    const isShape = layer.type === 'shape';
    const cfg = isShape ? layer.shape : layer.text;
    const fillEnabled = isShape ? cfg.fillEnabled : true;
    const fillColor = cfg.fillColor || '#ff9933';
    const fillOpacity = isShape
      ? clamp(evaluateProperty(comp, layer, cfg.fillOpacity, 'shape.fillOpacity', t) / 100, 0, 1)
      : 1;
    const strokeEnabled = !!cfg.strokeEnabled;
    const strokeColor = cfg.strokeColor || '#ffd089';
    const strokeWidth = strokeEnabled
      ? Math.max(0.5, evaluateProperty(comp, layer, cfg.strokeWidth, isShape ? 'shape.strokeWidth' : 'text.strokeWidth', t))
      : 0;

    // Check Puppet Pins & Spatial Fields deformation on 2D geometry!
    const pins = (cfg.puppetEnabled && cfg.puppetPins && cfg.puppetPins.length > 0) ? cfg.puppetPins : null;
    const fields = (cfg.fieldIds && cfg.fieldIds.length > 0) ? collectEvaluatedFields(comp, cfg.fieldIds, t) : [];

    if (pins || fields.length > 0) {
      // Tear-free subdivided triangle mesh deformation for fill!
      if (fillEnabled && fillOpacity > 0.005) {
        const mesh2D = triangulateContours2D(contours, 28);
        const def = deformMesh2DWithPuppetPins(mesh2D, comp, layer, pins, t, fields, worldMatrix);
        ctx.save();
        ctx.globalAlpha = fillOpacity;
        ctx.fillStyle = fillColor;
        ctx.strokeStyle = fillColor;
        ctx.lineWidth = 0.7;
        ctx.lineJoin = 'round';
        for (let i = 0; i < def.indices.length; i += 3) {
          const a = def.vertices[def.indices[i]];
          const b = def.vertices[def.indices[i + 1]];
          const c = def.vertices[def.indices[i + 2]];
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.lineTo(c[0], c[1]);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
      if (strokeEnabled && strokeWidth > 0) {
        const defContours = deformContoursWithPuppetAndFields(contours, comp, layer, pins, t, fields, worldMatrix);
        ctx.save();
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = strokeWidth;
        ctx.lineCap = cfg.strokeCap || 'round';
        ctx.lineJoin = 'round';
        for (const c of defContours) {
          if (c.points.length < 2) continue;
          ctx.beginPath();
          ctx.moveTo(c.points[0][0], c.points[0][1]);
          for (let i = 1; i < c.points.length; i++) ctx.lineTo(c.points[i][0], c.points[i][1]);
          if (c.closed !== false) ctx.closePath();
          ctx.stroke();
        }
        ctx.restore();
      }
      return;
    }

    // Standard high-precision even-odd vector fill (handles multi-contours & holes natively!)
    // Group by opacity (for Text Animator per-character opacity!)
    const opacityGroups = new Map();
    for (const c of contours) {
      const opKey = Math.round((c.opacity ?? 1) * 100);
      if (opKey <= 0) continue;
      if (!opacityGroups.has(opKey)) opacityGroups.set(opKey, []);
      opacityGroups.get(opKey).push(c);
    }

    for (const [opKey, group] of opacityGroups.entries()) {
      const gAlpha = opKey / 100;
      if (fillEnabled && fillOpacity > 0.005) {
        const closedGroup = group.filter(c => c.closed !== false && c.points.length >= 3);
        if (closedGroup.length > 0) {
          ctx.save();
          ctx.globalAlpha = fillOpacity * gAlpha;
          ctx.fillStyle = fillColor;
          ctx.beginPath();
          for (const c of closedGroup) {
            ctx.moveTo(c.points[0][0], c.points[0][1]);
            for (let i = 1; i < c.points.length; i++) ctx.lineTo(c.points[i][0], c.points[i][1]);
            ctx.closePath();
          }
          ctx.fill('evenodd');
          ctx.restore();
        }
      }
      if (strokeEnabled && strokeWidth > 0) {
        ctx.save();
        ctx.globalAlpha = gAlpha;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = strokeWidth;
        ctx.lineCap = cfg.strokeCap || 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (const c of group) {
          if (c.points.length < 2) continue;
          ctx.moveTo(c.points[0][0], c.points[0][1]);
          for (let i = 1; i < c.points.length; i++) ctx.lineTo(c.points[i][0], c.points[i][1]);
          if (c.closed !== false) ctx.closePath();
        }
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // Multi-mask rasterizer (Add / Subtract / Intersect / Inverted / Animated Path / Feather blur)
  _applyLayerMasks(comp, layer, srcTex, worldMatrix, t) {
    const gl = this.gl;
    const W = this.rtWidth, H = this.rtHeight;
    const sx = W / comp.width, sy = H / comp.height;

    if (this.maskCanvas.width !== W || this.maskCanvas.height !== H) {
      this.maskCanvas.width = W;
      this.maskCanvas.height = H;
    }
    const ctx = this.maskCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);

    let maxFeather = 0;
    for (let i = 0; i < layer.masks.length; i++) {
      const m = layer.masks[i];
      const feather = Math.max(0, evaluateProperty(comp, layer, m.feather, `mask.${m.id}.feather`, t));
      const opacity = clamp(evaluateProperty(comp, layer, m.opacity, `mask.${m.id}.opacity`, t) / 100, 0, 1);
      if (feather > maxFeather) maxFeather = feather;
      const pathVal = evaluateShapePathProp(comp, layer, m.path, `mask.${m.id}.path`, t);
      const flat = flattenBezierPath(pathVal, 16);
      if (flat.points.length < 3) continue;

      // Draw this mask onto a tiny scratch path using composite op
      ctx.save();
      if (i === 0 && m.inverted) {
        ctx.fillStyle = `rgba(255,255,255,${opacity})`;
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'destination-out';
      } else if (m.mode === 'subtract' || m.inverted) {
        ctx.globalCompositeOperation = 'destination-out';
      } else if (m.mode === 'intersect' && i > 0) {
        ctx.globalCompositeOperation = 'destination-in';
      } else {
        ctx.globalCompositeOperation = 'source-over';
      }

      ctx.scale(sx, sy);
      ctx.transform(worldMatrix[0], worldMatrix[1], worldMatrix[4], worldMatrix[5], worldMatrix[12], worldMatrix[13]);
      ctx.fillStyle = `rgba(255,255,255,${opacity})`;
      ctx.beginPath();
      ctx.moveTo(flat.points[0][0], flat.points[0][1]);
      for (let k = 1; k < flat.points.length; k++) ctx.lineTo(flat.points[k][0], flat.points[k][1]);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    uploadCanvasToTexture(gl, this.maskTex, this.maskCanvas, true);
    let finalMaskTex = this.maskTex;
    if (maxFeather > 0.4) {
      finalMaskTex = this._runGaussianBlur(this.maskTex, maxFeather * sx, this.rts.fxB, this.rts.fxC);
    }

    const outRT = (srcTex === this.rts.fxA.colorTex) ? this.rts.fxB : this.rts.fxA;
    // If finalMaskTex === outRT.colorTex, write to fxC instead
    const safeOut = (finalMaskTex === outRT.colorTex) ? this.rts.fxC : outRT;
    return this._applyTrackMatte(srcTex, finalMaskTex, 0, safeOut);
  }

  _applyTrackMatte(srcTex, matteTex, modeInt, targetRT = null) {
    const gl = this.gl;
    const out = targetRT || ((srcTex === this.rts.fxA.colorTex) ? this.rts.fxB : this.rts.fxA);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo);
    gl.viewport(0, 0, this.rtWidth, this.rtHeight);
    gl.disable(gl.BLEND);
    const p = this.prog.maskMatte;
    gl.useProgram(p.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.uniform1i(p.uniforms.uSrcTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, matteTex);
    gl.uniform1i(p.uniforms.uMaskTex, 1);
    gl.uniform1i(p.uniforms.uMode, modeInt);
    gl.bindVertexArray(this.quad.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    return out.colorTex;
  }

  _runGaussianBlur(inTex, radiusPx, pingRT, pongRT) {
    const gl = this.gl;
    const W = this.rtWidth, H = this.rtHeight;
    const p = this.prog.blur;
    gl.useProgram(p.program);
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, W, H);
    gl.uniform1f(p.uniforms.uRadius, radiusPx);

    // Horizontal pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, pingRT.fbo);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, inTex);
    gl.uniform1i(p.uniforms.uTex, 0);
    gl.uniform2f(p.uniforms.uDir, 1 / W, 0);
    gl.bindVertexArray(this.quad.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Vertical pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, pongRT.fbo);
    gl.bindTexture(gl.TEXTURE_2D, pingRT.colorTex);
    gl.uniform2f(p.uniforms.uDir, 0, 1 / H);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    return pongRT.colorTex;
  }

  _applyEffectsStack(comp, layer, startTex, t) {
    const gl = this.gl;
    const W = this.rtWidth, H = this.rtHeight;
    const scaleX = W / comp.width;
    let curTex = startTex;

    // Helper returning two scratch RTs that are NOT currently holding curTex
    const pickScratch = () => {
      const pool = [this.rts.fxA, this.rts.fxB, this.rts.fxC];
      return pool.filter(r => r.colorTex !== curTex);
    };

    for (const fx of (layer.effects || [])) {
      if (!fx.enabled) continue;
      const [s1, s2] = pickScratch();
      if (fx.type === 'gaussianBlur') {
        const rad = Math.max(0, evaluateProperty(comp, layer, fx.params.radius, `effect.${fx.id}.radius`, t)) * scaleX;
        if (rad > 0.25) {
          curTex = this._runGaussianBlur(curTex, rad, s1, s2);
        }
      } else if (fx.type === 'glow') {
        const thr = clamp(evaluateProperty(comp, layer, fx.params.threshold, `effect.${fx.id}.threshold`, t), 0, 1);
        const rad = Math.max(1, evaluateProperty(comp, layer, fx.params.radius, `effect.${fx.id}.radius`, t)) * scaleX;
        const inten = Math.max(0, evaluateProperty(comp, layer, fx.params.intensity, `effect.${fx.id}.intensity`, t));
        const rgb = hexToRgb01(fx.params.color || '#ff8c32');
        if (inten > 0.01) {
          // 1. Extract bright pixels -> s1
          gl.bindFramebuffer(gl.FRAMEBUFFER, s1.fbo);
          gl.viewport(0, 0, W, H);
          gl.disable(gl.BLEND);
          const pe = this.prog.glowExtract;
          gl.useProgram(pe.program);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, curTex);
          gl.uniform1i(pe.uniforms.uTex, 0);
          gl.uniform1f(pe.uniforms.uThreshold, thr);
          gl.uniform3fv(pe.uniforms.uGlowColor, rgb);
          gl.bindVertexArray(this.quad.vao);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

          // 2. Blur s1 -> s2 (using matte RT as temp ping if needed)
          const blurred = this._runGaussianBlur(s1.colorTex, rad, this.rts.matte, s2);

          // 3. Combine curTex + blurred -> s1
          gl.bindFramebuffer(gl.FRAMEBUFFER, s1.fbo);
          gl.viewport(0, 0, W, H);
          const pc = this.prog.glowCombine;
          gl.useProgram(pc.program);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, curTex);
          gl.uniform1i(pc.uniforms.uBaseTex, 0);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, blurred);
          gl.uniform1i(pc.uniforms.uBlurTex, 1);
          gl.uniform1f(pc.uniforms.uIntensity, inten);
          gl.bindVertexArray(this.quad.vao);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          gl.bindVertexArray(null);
          curTex = s1.colorTex;
        }
      } else if (fx.type === 'dropShadow') {
        const ox = evaluateProperty(comp, layer, fx.params.offsetX, `effect.${fx.id}.offsetX`, t);
        const oy = evaluateProperty(comp, layer, fx.params.offsetY, `effect.${fx.id}.offsetY`, t);
        const blur = Math.max(0, evaluateProperty(comp, layer, fx.params.blur, `effect.${fx.id}.blur`, t)) * scaleX;
        const op = clamp(evaluateProperty(comp, layer, fx.params.opacity, `effect.${fx.id}.opacity`, t), 0, 1);
        const col = hexToRgb01(fx.params.color || '#000000');

        const blurred = blur > 0.3 ? this._runGaussianBlur(curTex, blur, this.rts.matte, s1) : curTex;
        gl.bindFramebuffer(gl.FRAMEBUFFER, s2.fbo);
        gl.viewport(0, 0, W, H);
        gl.disable(gl.BLEND);
        const pd = this.prog.dropShadow;
        gl.useProgram(pd.program);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, curTex);
        gl.uniform1i(pd.uniforms.uBaseTex, 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, blurred);
        gl.uniform1i(pd.uniforms.uShadowBlurTex, 1);
        // Note: in GL UV, +Y is UP, whereas comp +oy is DOWN, so offsetUv.y = -oy / comp.height
        gl.uniform2f(pd.uniforms.uOffsetUv, ox / comp.width, -oy / comp.height);
        gl.uniform3fv(pd.uniforms.uShadowColor, col);
        gl.uniform1f(pd.uniforms.uShadowOpacity, op);
        gl.bindVertexArray(this.quad.vao);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.bindVertexArray(null);
        curTex = s2.colorTex;
      } else if (fx.type === 'hsl') {
        const hue = evaluateProperty(comp, layer, fx.params.hue, `effect.${fx.id}.hue`, t);
        const sat = evaluateProperty(comp, layer, fx.params.saturation, `effect.${fx.id}.saturation`, t);
        const lit = evaluateProperty(comp, layer, fx.params.lightness, `effect.${fx.id}.lightness`, t);
        gl.bindFramebuffer(gl.FRAMEBUFFER, s1.fbo);
        gl.viewport(0, 0, W, H);
        gl.disable(gl.BLEND);
        const ph = this.prog.hsl;
        gl.useProgram(ph.program);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, curTex);
        gl.uniform1i(ph.uniforms.uTex, 0);
        gl.uniform1f(ph.uniforms.uHue, hue);
        gl.uniform1f(ph.uniforms.uSaturation, sat);
        gl.uniform1f(ph.uniforms.uLightness, lit);
        gl.bindVertexArray(this.quad.vao);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.bindVertexArray(null);
        curTex = s1.colorTex;
      }
    }
    return curTex;
  }

  _compositeOnto(dstRT, outRT, srcTex, blendModeInt, opacity) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, outRT.fbo);
    gl.viewport(0, 0, this.rtWidth, this.rtHeight);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    const p = this.prog.composite;
    gl.useProgram(p.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, dstRT.colorTex);
    gl.uniform1i(p.uniforms.uDstTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.uniform1i(p.uniforms.uSrcTex, 1);
    gl.uniform1i(p.uniforms.uBlendMode, blendModeInt);
    gl.uniform1f(p.uniforms.uOpacity, opacity);
    gl.bindVertexArray(this.quad.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }

  _drawCopy(tex, weight = 1.0) {
    const gl = this.gl;
    const p = this.prog.copy;
    gl.useProgram(p.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(p.uniforms.uTex, 0);
    gl.uniform1f(p.uniforms.uWeight, weight);
    gl.bindVertexArray(this.quad.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }

  // Exact GPU Object-ID Picking: hits the nearest visible selectable surface (honoring 3D depth, deformations & holes!)
  pickLayerAt(comp, t, normX, normY) {
    if (!this.pickRT) return null;
    const gl = this.gl;
    const pw = this.pickRT.width, ph = this.pickRT.height;
    const px = clamp(Math.floor(normX * pw), 0, pw - 1);
    const py = clamp(Math.floor((1 - normY) * ph), 0, ph - 1);

    const cam = this.evaluateCamera(comp, t);
    const nodeResults = evaluateNodeGraph(comp, t);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pickRT.fbo);
    gl.viewport(0, 0, pw, ph);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const p = this.prog.pick;
    gl.useProgram(p.program);
    gl.uniformMatrix4fv(p.uniforms.uVP, false, cam.vp);

    // Draw all visible unlocked 3D solids into pick buffer with unique ID color
    for (let i = 0; i < comp.layers.length; i++) {
      const layer = comp.layers[i];
      if (!layer.visible || layer.locked || t < layer.inPoint || t > layer.outPoint) continue;
      if (layer.type !== 'geo3d') continue;
      const mesh = this.resolveLayer3DMesh(comp, layer, t, nodeResults);
      if (!mesh || mesh.triangleCount === 0) continue;
      const wInfo = evalLayerWorldMatrix(comp, layer, t);
      const id = i + 1;
      gl.uniformMatrix4fv(p.uniforms.uModel, false, wInfo.worldMatrix);
      gl.uniform4f(p.uniforms.uPickColor, (id & 255) / 255, ((id >> 8) & 255) / 255, 0, 1);
      uploadMeshBuffers(gl, this.meshBuf, mesh);
      gl.bindVertexArray(this.meshBuf.vao);
      gl.drawElements(gl.TRIANGLES, this.meshBuf.indexCount, gl.UNSIGNED_INT, 0);
    }
    gl.bindVertexArray(null);

    const pixel = new Uint8Array(4);
    gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const hitId = pixel[0] + (pixel[1] << 8);
    if (hitId > 0 && hitId <= comp.layers.length) {
      return comp.layers[hitId - 1].id;
    }

    // Fallback: check 2D visible unlocked layers top-to-bottom by bounding box hit
    const cx = normX * comp.width, cy = normY * comp.height;
    for (let i = 0; i < comp.layers.length; i++) {
      const l = comp.layers[i];
      if (!l.visible || l.locked || l.is3D || t < l.inPoint || t > l.outPoint) continue;
      if (l.type === 'shape' || l.type === 'text' || l.type === 'precomp') {
        const wInfo = evalLayerWorldMatrix(comp, l, t);
        const lx = wInfo.worldMatrix[12], ly = wInfo.worldMatrix[13];
        if (Math.hypot(cx - lx, cy - ly) < 200) return l.id;
      }
    }
    return null;
  }
}
