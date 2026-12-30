// Complete WebGL 2 Rendering, 3D Scene, AE Layer Compositor, Motion Blur & 3D Surface Raycast Picker

import {
  clamp,
  vec3Add,
  vec3Sub,
  vec3Scale,
  vec3Cross,
  vec3Norm,
  vec3Dist,
  DEG2RAD,
  mat4Identity,
  mat4Multiply,
  mat4Invert,
  mat4Perspective,
  mat4Ortho,
  mat4LookAt,
  mat4TransformPoint,
  unprojectCompRay,
  rayIntersectTriangle
} from '../math/vecMat.js';
import { evaluateProp } from '../core/expression.js';
import { evaluateShapeStack, flattenContour, createRectContour, createEllipseContour } from '../geometry/vector2d.js';
import { layoutTextGlyphs } from '../geometry/glyphs.js';
import {
  buildExtrudedSolidMesh,
  deformMesh3DInPlace,
  buildAnvilMesh,
  buildForgeHammerMesh,
  buildPlaneMesh3D
} from '../geometry/extrude3d.js';
import { evaluateNodeGraph } from '../core/nodes.js';
import { evaluateParticleLayerAtTime, buildWorldMeshTriangles } from '../simulation/particles.js';
import { getLayerWorldMatrix, evalLayerTransformValues } from '../core/model.js';
import {
  SHADOW_VS, SHADOW_FS,
  PBR_3D_VS, PBR_3D_FS,
  PARTICLE_3D_VS, PARTICLE_3D_FS,
  QUAD_VS,
  DOF_FS,
  BLUR_FS,
  GLOW_BRIGHT_FS,
  GLOW_COMBINE_FS,
  DROP_SHADOW_FS,
  HSL_FS,
  MASK_APPLY_FS,
  COMPOSITE_BLEND_FS,
  COPY_PRESENT_FS
} from './shaders.js';

const BLEND_MODE_IDS = {
  normal: 0,
  add: 1,
  screen: 2,
  multiply: 3,
  overlay: 4
};

const MATTE_MODE_IDS = {
  none: 0,
  alpha: 1,
  alphaInverted: 2,
  luma: 3,
  lumaInverted: 4
};

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`GLSL 编译失败: ${info}`);
  }
  return sh;
}

function linkProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`WebGL2 程序链接失败: ${info}`);
  }
  return prog;
}

export class WebGL2CompRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true
    });
    if (!gl) {
      throw new Error('当前浏览器不支持 WebGL 2');
    }
    this.gl = gl;

    this.programs = {
      shadow: linkProgram(gl, SHADOW_VS, SHADOW_FS),
      pbr3d: linkProgram(gl, PBR_3D_VS, PBR_3D_FS),
      particle3d: linkProgram(gl, PARTICLE_3D_VS, PARTICLE_3D_FS),
      dof: linkProgram(gl, QUAD_VS, DOF_FS),
      blur: linkProgram(gl, QUAD_VS, BLUR_FS),
      glowBright: linkProgram(gl, QUAD_VS, GLOW_BRIGHT_FS),
      glowCombine: linkProgram(gl, QUAD_VS, GLOW_COMBINE_FS),
      dropShadow: linkProgram(gl, QUAD_VS, DROP_SHADOW_FS),
      hsl: linkProgram(gl, QUAD_VS, HSL_FS),
      maskApply: linkProgram(gl, QUAD_VS, MASK_APPLY_FS),
      composite: linkProgram(gl, QUAD_VS, COMPOSITE_BLEND_FS),
      copyPresent: linkProgram(gl, QUAD_VS, COPY_PRESENT_FS)
    };

    this.emptyVao = gl.createVertexArray();
    this.shadowFBO = this._createShadowFBO(1024);
    this.fboPool = new Map();
    this.scene3DPool = new Map();

    // Dynamic mesh GPU buffer reusable handles
    this._dynMeshVao = gl.createVertexArray();
    this._dynPosBuf = gl.createBuffer();
    this._dynNormBuf = gl.createBuffer();
    this._dynUvBuf = gl.createBuffer();
    this._dynIdxBuf = gl.createBuffer();
    this._setupMeshVao();

    // Dynamic particle/ribbon VAO
    this._partVao = gl.createVertexArray();
    this._partBuf = gl.createBuffer();
    this._setupParticleVao();

    // Reusable 2D rasterizer canvas + texture for 2D vector shapes, text & masks
    this._rasterCanvas = document.createElement('canvas');
    this._rasterCtx = this._rasterCanvas.getContext('2d');
    this._uploadTexA = this._createDynamicRGBA8Tex();
    this._uploadTexB = this._createDynamicRGBA8Tex();

    // Cached primitive meshes
    this._anvilCache = buildAnvilMesh(1.0);
    this._hammerCache = buildForgeHammerMesh(1.0);
    this._planeCache = buildPlaneMesh3D(600, 600, 6, 'xz');

    // Cache last evaluated scene state for interactive viewport gizmos & 3D surface raycast picking!
    this.lastSceneInspection = {
      vpMatrix: mat4Identity(),
      invVPMatrix: mat4Identity(),
      camEye: [640, 360, -800],
      camTarget: [640, 360, 0],
      near: 20,
      far: 4500,
      layerMeshes: new Map(),     // layerId -> { mesh, worldMat, contours2D }
      spatialFields: [],          // evaluated active spatial fields for viewport gizmo display
      nodeEval: null
    };
  }

  _setupMeshVao() {
    const gl = this.gl;
    gl.bindVertexArray(this._dynMeshVao);

    gl.bindBuffer(gl.ARRAY_BUFFER, this._dynPosBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this._dynNormBuf);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this._dynUvBuf);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._dynIdxBuf);
    gl.bindVertexArray(null);
  }

  _setupParticleVao() {
    const gl = this.gl;
    gl.bindVertexArray(this._partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._partBuf);
    const stride = 9 * 4; // x,y,z (3) + u,v (2) + r,g,b,a (4)
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 20);
    gl.bindVertexArray(null);
  }

  _createDynamicRGBA8Tex() {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  _createShadowFBO(size) {
    const gl = this.gl;
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);

    const colorTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, colorTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const depthRb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, size, size);

    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colorTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    return { fbo, colorTex, depthRb, size };
  }

  _get2DFBO(slotKey, w, h) {
    const gl = this.gl;
    const key = `${slotKey}_${w}x${h}`;
    if (this.fboPool.has(key)) return this.fboPool.get(key);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const entry = { fbo, tex, width: w, height: h };
    this.fboPool.set(key, entry);
    return entry;
  }

  _get3DSceneFBO(slotKey, w, h) {
    const gl = this.gl;
    const key = `${slotKey}_${w}x${h}`;
    if (this.scene3DPool.has(key)) return this.scene3DPool.get(key);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);

    const colorTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, colorTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const depthTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, depthTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.NONE);

    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colorTex, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const entry = { fbo, colorTex, depthTex, width: w, height: h };
    this.scene3DPool.set(key, entry);
    return entry;
  }

  _drawFullscreenQuad() {
    const gl = this.gl;
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
  }

  // Evaluate active camera matrices & DoF parameters for a composition at `time`
  getCompCameraState(project, comp, time) {
    const w = comp.width;
    const h = comp.height;
    const aspect = w / Math.max(1, h);
    const near = 25;
    const far = 4800;

    const camLayer = comp.layers.find(
      (l) => l.type === 'camera' && l.visible !== false && time >= (l.inPoint ?? 0) && time <= (l.outPoint ?? comp.duration)
    );

    let eye = [w * 0.5, h * 0.5, -880];
    let target = [w * 0.5, h * 0.5, 0];
    let fovDeg = 40;
    let focusDistance = 880;
    let aperture = 0;

    if (camLayer && camLayer.camera) {
      const worldMat = getLayerWorldMatrix(project, comp, camLayer, time);
      eye = [worldMat[12], worldMat[13], worldMat[14]];
      target = evaluateProp(camLayer.camera.target, time, { project, comp, layer: camLayer, propKey: 'camera.target' });
      fovDeg = clamp(evaluateProp(camLayer.camera.fov, time, { project, comp, layer: camLayer, propKey: 'camera.fov' }), 10, 120);
      focusDistance = Math.max(30, evaluateProp(camLayer.camera.focusDistance, time, { project, comp, layer: camLayer, propKey: 'camera.focusDistance' }));
      aperture = Math.max(0, evaluateProp(camLayer.camera.aperture, time, { project, comp, layer: camLayer, propKey: 'camera.aperture' }));
    } else {
      // Default AE 3D perspective camera where Z=0 matches pixel coordinates 1:1!
      const defaultDist = (h * 0.5) / Math.tan(20 * DEG2RAD);
      eye = [w * 0.5, h * 0.5, -defaultDist];
      target = [w * 0.5, h * 0.5, 0];
      fovDeg = 40;
      focusDistance = defaultDist;
      aperture = 0;
    }

    const view = mat4LookAt(eye, target, [0, -1, 0]);
    const proj = mat4Perspective(fovDeg * DEG2RAD, aspect, near, far);
    const vp = mat4Multiply(proj, view);
    const invVP = mat4Invert(vp);

    return { eye, target, fovDeg, focusDistance, aperture, near, far, view, proj, vp, invVP };
  }

  // Evaluate a 3D/2D layer's geometry (Node Graph binding OR inline Extrude / Text / Shape / Primitive)
  evaluateLayerGeometry(project, comp, layer, time, nodeEval) {
    const binding = nodeEval?.consumerBindings?.get(layer.id);

    if (layer.type === 'extrude3d') {
      const ex = layer.extrude || {};
      let mesh = null;
      let contours2D = [];

      // 1. Direct Node Output Ref or Scene Consumer Node Binding
      if (layer.nodeOutputRef && nodeEval?.nodeOutputs) {
        const no = nodeEval.nodeOutputs.get(layer.nodeOutputRef.nodeId);
        const geo = no ? no[layer.nodeOutputRef.portId] : null;
        if (geo?.mesh3D) mesh = geo.mesh3D;
        if (geo?.contours2D) contours2D = geo.contours2D;
      } else if (binding?.renderGeo) {
        mesh = binding.renderGeo.mesh3D;
        contours2D = binding.renderGeo.contours2D || [];
      }

      // 2. Source kind fallbacks ('primitive' | 'textLayer' | 'shapeLayer' | 'inlineText')
      if (!mesh) {
        if (ex.sourceKind === 'primitive') {
          if (ex.primitiveKind === 'hammer') mesh = this._hammerCache;
          else if (ex.primitiveKind === 'plane') mesh = this._planeCache;
          else mesh = this._anvilCache;
        } else {
          if (ex.sourceKind === 'textLayer' && ex.sourceLayerId) {
            const tl = comp.layers.find((l) => l.id === ex.sourceLayerId);
            if (tl && tl.textData) {
              contours2D = this._evalTextLayerContours(project, comp, tl, time);
            }
          } else if (ex.sourceKind === 'shapeLayer' && ex.sourceLayerId) {
            const sl = comp.layers.find((l) => l.id === ex.sourceLayerId);
            if (sl && sl.shapeData) {
              contours2D = this._evalShapeLayerContours(project, comp, sl, time);
            }
          } else {
            const layout = layoutTextGlyphs({ text: ex.inlineText || '锻', fontFamily: 'forge-stroke', fontSize: 220 }, [], 'solid');
            contours2D = layout.contours;
          }
          const depth = evaluateProp(ex.depth, time, { project, comp, layer, propKey: 'extrude.depth' });
          const bevel = evaluateProp(ex.bevel, time, { project, comp, layer, propKey: 'extrude.bevel' });
          const pins = this._evalLayerPins(project, comp, layer, time);
          mesh = buildExtrudedSolidMesh(contours2D, { depth, bevelSize: bevel, bevelSegments: ex.bevelSegments ?? 2, puppetPins: pins });
        }

        // Apply layer-level Bend, Twist & Comp Spatial Field Layers if not already applied by Node Graph
        const bend = evaluateProp(ex.bendAngle, time, { project, comp, layer, propKey: 'extrude.bendAngle' });
        const twist = evaluateProp(ex.twistAngle, time, { project, comp, layer, propKey: 'extrude.twistAngle' });
        const compFields = this._collectCompFieldLayersLocal(project, comp, layer, time);
        if (Math.abs(bend) > 0.01 || Math.abs(twist) > 0.01 || compFields.length > 0) {
          mesh = {
            positions: new Float32Array(mesh.positions),
            normals: new Float32Array(mesh.normals),
            uvs: new Float32Array(mesh.uvs),
            indices: new Uint32Array(mesh.indices),
            bounds: mesh.bounds
          };
          deformMesh3DInPlace(mesh, { bendAngle: bend, bendAxis: ex.bendAxis, twistAngle: twist, twistAxis: ex.twistAxis }, compFields, time);
        }
      }

      return { mesh, contours2D };
    }

    if (layer.type === 'shape') {
      return { mesh: null, contours2D: this._evalShapeLayerContours(project, comp, layer, time) };
    }
    if (layer.type === 'text') {
      return { mesh: null, contours2D: this._evalTextLayerContours(project, comp, layer, time) };
    }
    return { mesh: null, contours2D: [] };
  }

  _evalLayerPins(project, comp, layer, time) {
    return (layer.puppetPins || []).map((pin) => ({
      enabled: pin.enabled !== false,
      restPos: pin.restPos || [0, 0],
      position: evaluateProp(pin.position, time, { project, comp, layer, propKey: `pin.${pin.id}.pos` }),
      rotation: evaluateProp(pin.rotation, time, { project, comp, layer, propKey: `pin.${pin.id}.rot` }),
      scale: evaluateProp(pin.scale, time, { project, comp, layer, propKey: `pin.${pin.id}.scale` }),
      stiffness: pin.stiffness ?? 1.0
    }));
  }

  _collectCompFieldLayersWorld(project, comp, time, nodeEval) {
    const out = [];
    for (const l of comp.layers) {
      if (l.type === 'field' && l.visible !== false && l.fieldData && time >= (l.inPoint ?? 0) && time <= (l.outPoint ?? comp.duration)) {
        const wm = getLayerWorldMatrix(project, comp, l, time);
        out.push({
          id: l.id,
          name: l.name,
          enabled: true,
          fieldType: l.fieldData.fieldType || 'radial',
          center: [wm[12], wm[13], wm[14]],
          radius: evaluateProp(l.fieldData.radius, time, { project, comp, layer: l, propKey: 'field.radius' }),
          strength: evaluateProp(l.fieldData.strength, time, { project, comp, layer: l, propKey: 'field.strength' }),
          frequency: evaluateProp(l.fieldData.frequency, time, { project, comp, layer: l, propKey: 'field.frequency' }),
          blendMode: l.fieldData.blendMode || 'add'
        });
      }
    }
    // Also convert node-bound local fields into world coordinates for gizmos & particles!
    if (nodeEval?.consumerBindings) {
      for (const [targetId, b] of nodeEval.consumerBindings.entries()) {
        if (b.fields && b.fields.length) {
          const targetLayer = comp.layers.find((it) => it.id === targetId || it.type === 'extrude3d');
          const wm = targetLayer ? getLayerWorldMatrix(project, comp, targetLayer, time) : mat4Identity();
          for (const f of b.fields) {
            const wc = f.isLocalSpace ? mat4TransformPoint(wm, f.center) : f.center;
            out.push({ ...f, center: wc });
          }
        }
      }
    }
    return out;
  }

  _collectCompFieldLayersLocal(project, comp, targetLayer, time) {
    const worldFields = this._collectCompFieldLayersWorld(project, comp, time, null);
    if (!worldFields.length) return [];
    const invWorld = mat4Invert(getLayerWorldMatrix(project, comp, targetLayer, time));
    return worldFields.map((f) => ({
      ...f,
      center: mat4TransformPoint(invWorld, f.center)
    }));
  }

  _evalShapeLayerContours(project, comp, layer, time) {
    const sd = layer.shapeData;
    if (!sd) return [];
    return evaluateShapeStack(
      sd.items,
      sd.operators,
      (prop, t) => evaluateProp(prop, t, { project, comp, layer, propKey: 'shapeOp' }),
      time
    );
  }

  _evalTextLayerContours(project, comp, layer, time) {
    const td = layer.textData;
    if (!td) return [];
    const fontSize = evaluateProp(td.fontSize, time, { project, comp, layer, propKey: 'textData.fontSize' });
    const lineHeight = evaluateProp(td.lineHeight, time, { project, comp, layer, propKey: 'textData.lineHeight' });
    const letterSpacing = evaluateProp(td.letterSpacing, time, { project, comp, layer, propKey: 'textData.letterSpacing' });
    const anims = (td.animators || []).map((a) => ({
      enabled: a.enabled !== false,
      unit: a.unit || 'char',
      start: evaluateProp(a.start, time, { project, comp, layer, propKey: 'tanim.start' }),
      end: evaluateProp(a.end, time, { project, comp, layer, propKey: 'tanim.end' }),
      offset: evaluateProp(a.offset, time, { project, comp, layer, propKey: 'tanim.offset' }),
      smoothness: evaluateProp(a.smoothness, time, { project, comp, layer, propKey: 'tanim.smoothness' }),
      position: evaluateProp(a.position, time, { project, comp, layer, propKey: 'tanim.position' }),
      rotation: evaluateProp(a.rotation, time, { project, comp, layer, propKey: 'tanim.rotation' }),
      scale: evaluateProp(a.scale, time, { project, comp, layer, propKey: 'tanim.scale' }),
      opacity: evaluateProp(a.opacity, time, { project, comp, layer, propKey: 'tanim.opacity' })
    }));
    return layoutTextGlyphs(
      { text: td.text, fontFamily: td.fontFamily, fontSize, lineHeight, letterSpacing, align: td.align },
      anims,
      'solid'
    ).contours;
  }

  _evaluateCompNodeGraph(project, comp, time) {
    return evaluateNodeGraph(comp.nodeGraph, {
      time,
      comp,
      project,
      evalLayerProp: (prop, t, lyr, key) => evaluateProp(prop, t, { project, comp, layer: lyr, propKey: key }),
      evalShapeLayerContours: (lyr, t) => this._evalShapeLayerContours(project, comp, lyr, t)
    });
  }

  // Main Public Render Entry: Renders active composition to WebGL2 canvas (with Sub-frame Shutter Motion Blur!)
  renderProjectComp(project, comp, time) {
    const gl = this.gl;
    const w = comp.width;
    const h = comp.height;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    const mb = comp.motionBlur;
    const anyLayerMB = mb?.enabled && Math.abs(mb.shutterAngle || 0) > 1 &&
      comp.layers.some((l) => l.visible !== false && l.motionBlur);
    const numSamples = anyLayerMB ? clamp(Math.round(mb.samples || 5), 2, 9) : 1;

    if (numSamples === 1) {
      const compFBO = this._renderCompSingleSample(project, comp, time, time, 0, true);
      this._presentFBOToScreen(compFBO.tex, comp.bgColor, !comp.transparentBg);
      return;
    }

    // Sub-frame Shutter Motion Blur Accumulation:
    // Layers with layer.motionBlur === true sample across [shutterStart .. shutterEnd];
    // Layers with layer.motionBlur === false freeze at exact `time` so non-MB layers stay crisp,
    // AND objects stationary relative to screen stay razor-sharp, while simulation never double-advances!
    const accumFBO = this._get2DFBO('mb_accum', w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, accumFBO.fbo);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const fps = Math.max(1, comp.fps || 30);
    const shutterSpanSec = ((mb.shutterAngle ?? 180) / 360) / fps;
    const shutterOffsetSec = ((mb.shutterPhase ?? -90) / 360) / fps;
    const weight = 1.0 / numSamples;

    for (let s = 0; s < numSamples; s++) {
      const u = (s + 0.5) / numSamples;
      const subTime = clamp(time + shutterOffsetSec + u * shutterSpanSec, 0, comp.duration);
      const isCenterSample = s === Math.floor(numSamples / 2);
      const sampleFBO = this._renderCompSingleSample(project, comp, time, subTime, 0, isCenterSample);

      gl.bindFramebuffer(gl.FRAMEBUFFER, accumFBO.fbo);
      gl.viewport(0, 0, w, h);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.programs.copyPresent);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sampleFBO.tex);
      gl.uniform1i(gl.getUniformLocation(this.programs.copyPresent, 'u_tex'), 0);
      gl.uniform3fv(gl.getUniformLocation(this.programs.copyPresent, 'u_bgColor'), comp.bgColor || [0.04, 0.045, 0.06]);
      gl.uniform1i(gl.getUniformLocation(this.programs.copyPresent, 'u_compositeOverBg'), !comp.transparentBg ? 1 : 0);
      gl.uniform1f(gl.getUniformLocation(this.programs.copyPresent, 'u_weight'), weight);
      this._drawFullscreenQuad();
      gl.disable(gl.BLEND);
    }

    this._presentFBOToScreen(accumFBO.tex, [0, 0, 0], false);
  }

  _presentFBOToScreen(tex, bgColor, compositeOverBg) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.programs.copyPresent);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(gl.getUniformLocation(this.programs.copyPresent, 'u_tex'), 0);
    gl.uniform3fv(gl.getUniformLocation(this.programs.copyPresent, 'u_bgColor'), bgColor || [0.04, 0.045, 0.06]);
    gl.uniform1i(gl.getUniformLocation(this.programs.copyPresent, 'u_compositeOverBg'), compositeOverBg ? 1 : 0);
    gl.uniform1f(gl.getUniformLocation(this.programs.copyPresent, 'u_weight'), 1.0);
    this._drawFullscreenQuad();
  }

  // Render a composition (or recursive precomp at `depth`) at (baseTime, mbTime)
  _renderCompSingleSample(project, comp, baseTime, mbTime, depth, recordInspection) {
    const gl = this.gl;
    const w = comp.width;
    const h = comp.height;
    const compOutA = this._get2DFBO(`compA_d${depth}`, w, h);
    const compOutB = this._get2DFBO(`compB_d${depth}`, w, h);

    gl.bindFramebuffer(gl.FRAMEBUFFER, compOutA.fbo);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    let dstFBO = compOutA;
    let pingFBO = compOutB;

    const tForLayer = (lyr) => (lyr.motionBlur ? mbTime : baseTime);
    const nodeEval = this._evaluateCompNodeGraph(project, comp, mbTime);
    const camState = this.getCompCameraState(project, comp, mbTime);

    if (recordInspection && depth === 0) {
      this.lastSceneInspection.vpMatrix = camState.vp;
      this.lastSceneInspection.invVPMatrix = camState.invVP;
      this.lastSceneInspection.camEye = camState.eye;
      this.lastSceneInspection.camTarget = camState.target;
      this.lastSceneInspection.near = camState.near;
      this.lastSceneInspection.far = camState.far;
      this.lastSceneInspection.layerMeshes.clear();
      this.lastSceneInspection.nodeEval = nodeEval;
      this.lastSceneInspection.spatialFields = this._collectCompFieldLayersWorld(project, comp, baseTime, nodeEval);
    }

    // Identify Track Matte sources: if layer[i] has trackMatte !== 'none' and i > 0, layer[i - 1] acts as matte source (hidden from direct draw)
    const layers = comp.layers || [];
    const usedAsTrackMatte = new Set();
    for (let i = 1; i < layers.length; i++) {
      if (layers[i].trackMatte && layers[i].trackMatte !== 'none') {
        usedAsTrackMatte.add(layers[i - 1].id);
      }
    }

    // Bottom-to-top AE compositing! Contiguous 3D renderable layers share a unified 3D depth-buffered scene bin!
    let idx = layers.length - 1;
    while (idx >= 0) {
      const layer = layers[idx];
      const lt = tForLayer(layer);
      const inRange = lt >= (layer.inPoint ?? 0) && lt <= (layer.outPoint ?? comp.duration);

      if (['camera', 'light', 'null', 'audio', 'field'].includes(layer.type)) {
        idx--;
        continue;
      }

      if (usedAsTrackMatte.has(layer.id) || !layer.visible || !inRange) {
        idx--;
        continue;
      }

      // Check if this layer starts a 3D bin (extrude3d, particle, or 3D shape/text/precomp without independent trackMatte)
      const is3DRenderable = layer.threeD && layer.type !== 'adjustment' && (!layer.trackMatte || layer.trackMatte === 'none');
      if (is3DRenderable) {
        const binLayers = [];
        while (idx >= 0) {
          const cand = layers[idx];
          if (['camera', 'light', 'null', 'audio', 'field'].includes(cand.type)) {
            idx--;
            continue;
          }
          if (usedAsTrackMatte.has(cand.id)) break;
          const candT = tForLayer(cand);
          const candInRange = candT >= (cand.inPoint ?? 0) && candT <= (cand.outPoint ?? comp.duration);
          if (!cand.visible || !candInRange) {
            idx--;
            continue;
          }
          const cand3D = cand.threeD && cand.type !== 'adjustment' && (!cand.trackMatte || cand.trackMatte === 'none');
          if (!cand3D) break;
          binLayers.push(cand);
          idx--;
        }

        if (binLayers.length > 0) {
          const binFBO = this._render3DBinWithDoF(project, comp, binLayers, baseTime, mbTime, camState, nodeEval, depth, recordInspection && depth === 0);
          // Composite 3D bin over dstFBO -> pingFBO
          this._compositeLayerOver(dstFBO, binFBO.tex, null, 'none', 'normal', 1.0, pingFBO);
          const tmp = dstFBO; dstFBO = pingFBO; pingFBO = tmp;
        }
        continue;
      }

      // 2D Layer or Adjustment Layer!
      if (layer.type === 'adjustment') {
        const opacity = evalLayerTransformValues(project, comp, layer, lt).opacity / 100;
        if (opacity > 0.001 && (layer.effects?.length > 0 || layer.masks?.length > 0)) {
          // Copy current composite dstFBO into layer work FBO, run effects & masks, then blend back!
          const adjWork = this._copyFBO(dstFBO, `adjWork_d${depth}`);
          const fxOut = this._applyLayerMasksAndEffects(project, comp, layer, lt, adjWork, depth, 'adj');
          let matteTex = null;
          if (layer.trackMatte && layer.trackMatte !== 'none' && idx > 0) {
            const matteFBO = this._render2DLayerContentToFBO(project, comp, layers[idx - 1], tForLayer(layers[idx - 1]), nodeEval, depth, 'matte');
            matteTex = matteFBO.tex;
          }
          this._compositeLayerOver(dstFBO, fxOut.tex, matteTex, layer.trackMatte, layer.blendMode, opacity, pingFBO);
          const tmp = dstFBO; dstFBO = pingFBO; pingFBO = tmp;
        }
      } else {
        const opacity = evalLayerTransformValues(project, comp, layer, lt).opacity / 100;
        if (opacity > 0.001) {
          const rawLayerFBO = this._render2DLayerContentToFBO(project, comp, layer, lt, nodeEval, depth, 'lyr2d');
          const processedFBO = this._applyLayerMasksAndEffects(project, comp, layer, lt, rawLayerFBO, depth, 'lyr2d');
          let matteTex = null;
          if (layer.trackMatte && layer.trackMatte !== 'none' && idx > 0) {
            const matteLayer = layers[idx - 1];
            const mt = tForLayer(matteLayer);
            const rawMatte = this._render2DLayerContentToFBO(project, comp, matteLayer, mt, nodeEval, depth, 'matte');
            const procMatte = this._applyLayerMasksAndEffects(project, comp, matteLayer, mt, rawMatte, depth, 'matte');
            matteTex = procMatte.tex;
          }
          this._compositeLayerOver(dstFBO, processedFBO.tex, matteTex, layer.trackMatte, layer.blendMode, opacity, pingFBO);
          const tmp = dstFBO; dstFBO = pingFBO; pingFBO = tmp;
        }
      }

      idx--;
    }

    return dstFBO;
  }

  // Render Unified 3D Bin (Shadow Map Pass -> Opaque/Alpha-tested Solids & Intersecting 3D Planes -> 3D Particles & Trails -> Per-Pixel DoF!)
  _render3DBinWithDoF(project, comp, binLayers, baseTime, mbTime, camState, nodeEval, depth, recordInspection) {
    const gl = this.gl;
    const w = comp.width;
    const h = comp.height;
    const tForLayer = (lyr) => (lyr.motionBlur ? mbTime : baseTime);

    // Collect active Lights in comp
    const lightLayers = comp.layers.filter(
      (l) => l.type === 'light' && l.visible !== false && mbTime >= (l.inPoint ?? 0) && mbTime <= (l.outPoint ?? comp.duration)
    );
    const lights = [];
    let shadowLight = null;

    if (lightLayers.length === 0) {
      // Default studio three-point lighting when user hasn't added lights yet
      lights.push({
        type: 0,
        pos: [w * 0.5 - 320, h * 0.5 - 420, -450],
        dir: vec3Norm([0.45, 0.62, 0.64]),
        color: [1.0, 0.96, 0.9],
        intensity: 1.45,
        castShadows: true
      });
      lights.push({
        type: 0,
        pos: [w * 0.5 + 420, h * 0.5 + 100, 320],
        dir: vec3Norm([-0.6, -0.2, -0.75]),
        color: [0.5, 0.72, 1.0],
        intensity: 0.85,
        castShadows: false
      });
      shadowLight = lights[0];
    } else {
      for (const ll of lightLayers.slice(0, 4)) {
        const lt = tForLayer(ll);
        const wm = getLayerWorldMatrix(project, comp, ll, lt);
        const pos = [wm[12], wm[13], wm[14]];
        const target = evaluateProp(ll.light.target, lt, { project, comp, layer: ll, propKey: 'light.target' });
        const col = evaluateProp(ll.light.color, lt, { project, comp, layer: ll, propKey: 'light.color' });
        const intensity = evaluateProp(ll.light.intensity, lt, { project, comp, layer: ll, propKey: 'light.intensity' });
        const lObj = {
          type: ll.light.lightType === 'point' ? 1 : 0,
          pos,
          dir: vec3Norm(vec3Sub(target, pos)),
          color: col,
          intensity,
          castShadows: !!ll.light.castShadows
        };
        lights.push(lObj);
        if (lObj.castShadows && !shadowLight) shadowLight = lObj;
      }
    }

    // Prepare 3D Drawables (Solids, 3D Planar Cards, Particles)
    const solidItems = [];
    const particleItems = [];

    for (const layer of binLayers) {
      const lt = tForLayer(layer);
      const worldMat = getLayerWorldMatrix(project, comp, layer, lt);
      const tv = evalLayerTransformValues(project, comp, layer, lt);
      const opacity = tv.opacity / 100;
      if (opacity <= 0.002) continue;

      if (layer.type === 'extrude3d') {
        const { mesh, contours2D } = this.evaluateLayerGeometry(project, comp, layer, lt, nodeEval);
        if (!mesh || mesh.indices.length === 0) continue;
        if (recordInspection) {
          this.lastSceneInspection.layerMeshes.set(layer.id, { mesh, worldMat, contours2D });
        }
        const mat = layer.material || {};
        const baseColor = evaluateProp(mat.baseColor, lt, { project, comp, layer, propKey: 'material.baseColor' });
        const metallic = evaluateProp(mat.metallic, lt, { project, comp, layer, propKey: 'material.metallic' });
        const roughness = evaluateProp(mat.roughness, lt, { project, comp, layer, propKey: 'material.roughness' });
        const emissiveCol = evaluateProp(mat.emissive, lt, { project, comp, layer, propKey: 'material.emissive' });
        const emissiveInt = evaluateProp(mat.emissiveIntensity, lt, { project, comp, layer, propKey: 'material.emissiveIntensity' });
        solidItems.push({
          layer,
          mesh,
          worldMat,
          baseColor,
          metallic,
          roughness,
          emissive: vec3Scale(emissiveCol, emissiveInt),
          opacity,
          castShadows: layer.extrude?.castShadows !== false,
          receiveShadows: layer.extrude?.receiveShadows !== false,
          useTex: false,
          unlitTex: false,
          tex: null
        });
      } else if (layer.type === 'precomp' || layer.type === 'shape' || layer.type === 'text') {
        // Render 3D planar card into offscreen texture (with masks & effects!), then draw as true 3D quad in Z-buffer!
        const cardW = layer.type === 'precomp'
          ? (project.comps.find((c) => c.id === layer.precomp?.compId)?.width || w)
          : w;
        const cardH = layer.type === 'precomp'
          ? (project.comps.find((c) => c.id === layer.precomp?.compId)?.height || h)
          : h;

        const cardTexFBO = this._render3DPlanarCardTexture(project, comp, layer, lt, nodeEval, depth);
        if (!cardTexFBO) continue;

        // Quad coordinates: for precomp [0..cardW] x [0..cardH]; for shape/text centered [-w/2..w/2] x [-h/2..h/2]
        const x0 = layer.type === 'precomp' ? 0 : -cardW * 0.5;
        const y0 = layer.type === 'precomp' ? 0 : -cardH * 0.5;
        const x1 = x0 + cardW;
        const y1 = y0 + cardH;
        const quadMesh = {
          positions: new Float32Array([
            x0, y0, 0,
            x1, y0, 0,
            x1, y1, 0,
            x0, y1, 0
          ]),
          normals: new Float32Array([
            0, 0, -1,
            0, 0, -1,
            0, 0, -1,
            0, 0, -1
          ]),
          uvs: new Float32Array([
            0, 1,
            1, 1,
            1, 0,
            0, 0
          ]),
          indices: new Uint32Array([0, 2, 1, 0, 3, 2])
        };
        if (recordInspection) {
          this.lastSceneInspection.layerMeshes.set(layer.id, { mesh: quadMesh, worldMat, contours2D: [] });
        }
        // Copy card texture to dedicated slot so subsequent cards don't overwrite before 3D draw
        const dedicatedFBO = this._copyFBO(cardTexFBO, `card3d_${layer.id}_d${depth}`);
        solidItems.push({
          layer,
          mesh: quadMesh,
          worldMat,
          baseColor: [1, 1, 1],
          metallic: 0.1,
          roughness: 0.7,
          emissive: [0, 0, 0],
          opacity,
          castShadows: false,
          receiveShadows: false,
          useTex: true,
          unlitTex: layer.blendMode === 'add' || layer.blendMode === 'screen',
          tex: dedicatedFBO.tex
        });
      } else if (layer.type === 'particle') {
        const pResult = this._evaluateParticlesForLayer(project, comp, layer, lt);
        if (pResult.particles.length > 0) {
          particleItems.push({ layer, opacity, ...pResult });
        }
      }
    }

    // ---- Pass A: Shadow Map Pass ----
    let lightVP = mat4Identity();
    let hasShadowMap = false;
    if (shadowLight && solidItems.some((it) => it.castShadows)) {
      hasShadowMap = true;
      const sceneCenter = [w * 0.5, h * 0.5 + 30, 0];
      const lightEye = shadowLight.type === 0
        ? vec3Sub(sceneCenter, vec3Scale(shadowLight.dir, 750))
        : shadowLight.pos;
      const lView = mat4LookAt(lightEye, sceneCenter, [0, -1, 0]);
      const lProj = shadowLight.type === 0
        ? mat4Ortho(-420, 420, -420, 420, 60, 1650)
        : mat4Perspective(65 * DEG2RAD, 1.0, 40, 1650);
      lightVP = mat4Multiply(lProj, lView);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO.fbo);
      gl.viewport(0, 0, this.shadowFBO.size, this.shadowFBO.size);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.clearColor(1, 1, 1, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const sProg = this.programs.shadow;
      gl.useProgram(sProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(sProg, 'u_lightVP'), false, lightVP);

      for (const item of solidItems) {
        if (!item.castShadows) continue;
        gl.uniformMatrix4fv(gl.getUniformLocation(sProg, 'u_model'), false, item.worldMat);
        gl.uniform1i(gl.getUniformLocation(sProg, 'u_useTex'), item.useTex ? 1 : 0);
        if (item.useTex && item.tex) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, item.tex);
          gl.uniform1i(gl.getUniformLocation(sProg, 'u_tex'), 0);
        }
        this._uploadAndDrawMesh(item.mesh);
      }
    }

    // ---- Pass B: Main Unified 3D Scene Pass ----
    const scene3D = this._get3DSceneFBO(`scene3d_d${depth}`, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene3D.fbo);
    gl.viewport(0, 0, w, h);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const pProg = this.programs.pbr3d;
    gl.useProgram(pProg);
    gl.uniformMatrix4fv(gl.getUniformLocation(pProg, 'u_vp'), false, camState.vp);
    gl.uniformMatrix4fv(gl.getUniformLocation(pProg, 'u_lightVP'), false, lightVP);
    gl.uniform3fv(gl.getUniformLocation(pProg, 'u_camPos'), camState.eye);
    gl.uniform1i(gl.getUniformLocation(pProg, 'u_hasShadowMap'), hasShadowMap ? 1 : 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowFBO.colorTex);
    gl.uniform1i(gl.getUniformLocation(pProg, 'u_shadowMap'), 1);

    // Upload lights array
    gl.uniform1i(gl.getUniformLocation(pProg, 'u_lightCount'), lights.length);
    for (let i = 0; i < lights.length; i++) {
      const L = lights[i];
      gl.uniform1i(gl.getUniformLocation(pProg, `u_lightType[${i}]`), L.type);
      gl.uniform3fv(gl.getUniformLocation(pProg, `u_lightPos[${i}]`), L.pos);
      gl.uniform3fv(gl.getUniformLocation(pProg, `u_lightDir[${i}]`), L.dir);
      gl.uniform3fv(gl.getUniformLocation(pProg, `u_lightColor[${i}]`), L.color);
      gl.uniform1f(gl.getUniformLocation(pProg, `u_lightIntensity[${i}]`), L.intensity);
    }

    // Draw opaque & alpha-cutout 3D solids first, then translucent/additive 3D planar cards
    const opaqueItems = solidItems.filter((it) => it.opacity >= 0.98 && !it.unlitTex);
    const transItems = solidItems.filter((it) => it.opacity < 0.98 || it.unlitTex);

    const drawSolidItem = (item, enableBlend) => {
      if (enableBlend) {
        gl.enable(gl.BLEND);
        if (item.layer.blendMode === 'add') gl.blendFunc(gl.ONE, gl.ONE);
        else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
      } else {
        gl.disable(gl.BLEND);
        gl.depthMask(true);
      }

      gl.uniformMatrix4fv(gl.getUniformLocation(pProg, 'u_model'), false, item.worldMat);
      gl.uniform3fv(gl.getUniformLocation(pProg, 'u_baseColor'), item.baseColor);
      gl.uniform1f(gl.getUniformLocation(pProg, 'u_metallic'), item.metallic);
      gl.uniform1f(gl.getUniformLocation(pProg, 'u_roughness'), item.roughness);
      gl.uniform3fv(gl.getUniformLocation(pProg, 'u_emissive'), item.emissive);
      gl.uniform1f(gl.getUniformLocation(pProg, 'u_opacity'), item.opacity);
      gl.uniform1i(gl.getUniformLocation(pProg, 'u_receiveShadows'), item.receiveShadows ? 1 : 0);
      gl.uniform1i(gl.getUniformLocation(pProg, 'u_useTex'), item.useTex ? 1 : 0);
      gl.uniform1i(gl.getUniformLocation(pProg, 'u_unlitTex'), item.unlitTex ? 1 : 0);
      if (item.useTex && item.tex) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, item.tex);
        gl.uniform1i(gl.getUniformLocation(pProg, 'u_tex'), 0);
      }
      this._uploadAndDrawMesh(item.mesh);
    };

    for (const item of opaqueItems) drawSolidItem(item, false);
    for (const item of transItems) drawSolidItem(item, true);

    // ---- Pass C: 3D Particles & 3D Ribbon Trails in the SAME 3D Hardware Depth Buffer! ----
    if (particleItems.length > 0) {
      this._draw3DParticlesAndTrails(particleItems, camState);
    }

    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    // ---- Pass D: Per-Pixel Optical Depth of Field Pass ----
    const dofOut = this._get2DFBO(`dof_d${depth}`, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, dofOut.fbo);
    gl.viewport(0, 0, w, h);
    const dProg = this.programs.dof;
    gl.useProgram(dProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, scene3D.colorTex);
    gl.uniform1i(gl.getUniformLocation(dProg, 'u_colorTex'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, scene3D.depthTex);
    gl.uniform1i(gl.getUniformLocation(dProg, 'u_depthTex'), 1);
    gl.uniform2f(gl.getUniformLocation(dProg, 'u_texelSize'), 1 / w, 1 / h);
    gl.uniform1f(gl.getUniformLocation(dProg, 'u_near'), camState.near);
    gl.uniform1f(gl.getUniformLocation(dProg, 'u_far'), camState.far);
    gl.uniform1f(gl.getUniformLocation(dProg, 'u_focusDist'), camState.focusDistance);
    gl.uniform1f(gl.getUniformLocation(dProg, 'u_aperture'), camState.aperture);
    this._drawFullscreenQuad();

    return dofOut;
  }

  _draw3DParticlesAndTrails(particleItems, camState) {
    const gl = this.gl;
    const prog = this.programs.particle3d;
    gl.useProgram(prog);
    gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'u_vp'), false, camState.vp);

    // Camera right & up axes for view-aligned spark billboards
    const viewDir = vec3Norm(vec3Sub(camState.target, camState.eye));
    const camRight = vec3Norm(vec3Cross(viewDir, [0, -1, 0]));
    const camUp = vec3Norm(vec3Cross(camRight, viewDir));

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    gl.enable(gl.BLEND);

    for (const group of particleItems) {
      if (group.layer.blendMode === 'normal') {
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      } else {
        gl.blendFunc(gl.ONE, gl.ONE);
      }

      // 1. Build 3D Ribbon Trails triangle data
      const trailVerts = [];
      const tWidth = group.trailMeta?.width || 2.4;
      const tFade = group.trailMeta?.fade ?? 0.88;

      for (const p of group.particles) {
        const tr = p.trail;
        if (!tr || tr.length < 2) continue;
        for (let i = 0; i < tr.length - 1; i++) {
          const p0 = tr[i];
          const p1 = tr[i + 1];
          const segDir = vec3Sub(p1, p0);
          if (vec3Dist(p1, p0) < 0.05) continue;
          const toCam = vec3Sub(camState.eye, p0);
          const side = vec3Norm(vec3Cross(segDir, toCam));
          const u0 = i / (tr.length - 1);
          const u1 = (i + 1) / (tr.length - 1);
          const w0 = tWidth * (0.2 + 0.8 * u0) * (p.size / 4.5);
          const w1 = tWidth * (0.2 + 0.8 * u1) * (p.size / 4.5);
          const a0 = p.alpha * group.opacity * Math.pow(u0, 1.6) * tFade * 0.72;
          const a1 = p.alpha * group.opacity * Math.pow(u1, 1.6) * tFade * 0.72;

          const l0 = vec3Add(p0, vec3Scale(side, w0));
          const r0 = vec3Sub(p0, vec3Scale(side, w0));
          const l1 = vec3Add(p1, vec3Scale(side, w1));
          const r1 = vec3Sub(p1, vec3Scale(side, w1));
          const c = p.color;

          // Two triangles per ribbon segment
          trailVerts.push(
            l0[0], l0[1], l0[2], u0, 0, c[0], c[1], c[2], a0,
            r0[0], r0[1], r0[2], u0, 1, c[0], c[1], c[2], a0,
            l1[0], l1[1], l1[2], u1, 0, c[0], c[1], c[2], a1,

            r0[0], r0[1], r0[2], u0, 1, c[0], c[1], c[2], a0,
            r1[0], r1[1], r1[2], u1, 1, c[0], c[1], c[2], a1,
            l1[0], l1[1], l1[2], u1, 0, c[0], c[1], c[2], a1
          );
        }
      }

      if (trailVerts.length > 0) {
        gl.uniform1i(gl.getUniformLocation(prog, 'u_isRibbon'), 1);
        gl.bindVertexArray(this._partVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this._partBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(trailVerts), gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLES, 0, trailVerts.length / 9);
      }

      // 2. Build 3D Spark Billboards
      const quadVerts = [];
      for (const p of group.particles) {
        const s = p.size;
        const rx = camRight[0] * s, ry = camRight[1] * s, rz = camRight[2] * s;
        const ux = camUp[0] * s, uy = camUp[1] * s, uz = camUp[2] * s;
        const px = p.pos[0], py = p.pos[1], pz = p.pos[2];
        const c = p.color;
        const a = p.alpha * group.opacity;

        const v0 = [px - rx - ux, py - ry - uy, pz - rz - uz];
        const v1 = [px + rx - ux, py + ry - uy, pz + rz - uz];
        const v2 = [px + rx + ux, py + ry + uy, pz + rz + uz];
        const v3 = [px - rx + ux, py - ry + uy, pz - rz + uz];

        quadVerts.push(
          v0[0], v0[1], v0[2], 0, 0, c[0], c[1], c[2], a,
          v1[0], v1[1], v1[2], 1, 0, c[0], c[1], c[2], a,
          v2[0], v2[1], v2[2], 1, 1, c[0], c[1], c[2], a,

          v0[0], v0[1], v0[2], 0, 0, c[0], c[1], c[2], a,
          v2[0], v2[1], v2[2], 1, 1, c[0], c[1], c[2], a,
          v3[0], v3[1], v3[2], 0, 1, c[0], c[1], c[2], a
        );
      }

      if (quadVerts.length > 0) {
        gl.uniform1i(gl.getUniformLocation(prog, 'u_isRibbon'), 0);
        gl.bindVertexArray(this._partVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this._partBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(quadVerts), gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLES, 0, quadVerts.length / 9);
      }
    }
    gl.bindVertexArray(null);
  }

  _evaluateParticlesForLayer(project, comp, layer, time) {
    // Provide live callbacks to particle simulator so surface emission, spatial fields & deforming mesh colliders all use live geometry!
    const meshAtTimeCache = new Map();
    const nodeEvalAtTimeCache = new Map();
    const getNodeEvalAt = (tSample) => {
      const tk = tSample.toFixed(3);
      if (nodeEvalAtTimeCache.has(tk)) return nodeEvalAtTimeCache.get(tk);
      const ne = this._evaluateCompNodeGraph(project, comp, tSample);
      nodeEvalAtTimeCache.set(tk, ne);
      return ne;
    };
    const getLayerGeoAndWorldAt = (targetId, tSample) => {
      const k = `${targetId}@${tSample.toFixed(3)}`;
      if (meshAtTimeCache.has(k)) return meshAtTimeCache.get(k);
      const tLayer = comp.layers.find((l) => l.id === targetId);
      if (!tLayer) return null;
      const ne = getNodeEvalAt(tSample);
      const geo = this.evaluateLayerGeometry(project, comp, tLayer, tSample, ne);
      const wm = getLayerWorldMatrix(project, comp, tLayer, tSample);
      const res = { geo, wm, ne };
      meshAtTimeCache.set(k, res);
      return res;
    };

    return evaluateParticleLayerAtTime(project, comp, layer, time, {
      particleData: layer.particleData,
      evalScalar: (prop, t, fb) => (prop ? Number(evaluateProp(prop, t, { project, comp, layer, propKey: 'pScalar' })) : fb),
      evalVec3: (prop, t, fb) => (prop ? evaluateProp(prop, t, { project, comp, layer, propKey: 'pVec' }) : fb),
      getEmitterSourceAt: (emitter, t, dt) => {
        const wm = getLayerWorldMatrix(project, comp, layer, t);
        const prevWm = getLayerWorldMatrix(project, comp, layer, Math.max(0, t - dt));
        const origin = [wm[12], wm[13], wm[14]];
        const prevOrigin = [prevWm[12], prevWm[13], prevWm[14]];
        const originVel = [(origin[0] - prevOrigin[0]) / dt, (origin[1] - prevOrigin[1]) / dt, (origin[2] - prevOrigin[2]) / dt];

        // Check node-bound emitter geometry first, then emitter.sourceLayerId
        const ne = getNodeEvalAt(t);
        const binding = ne.consumerBindings.get(layer.id);
        const srcId = emitter.sourceLayerId || 'lyr_forged_char';
        const curSrc = getLayerGeoAndWorldAt(srcId, t);
        const prevSrc = getLayerGeoAndWorldAt(srcId, Math.max(0, t - dt));

        const srcMesh = binding?.emitterGeo?.mesh3D || curSrc?.geo?.mesh3D || null;
        const prevMesh = prevSrc?.geo?.mesh3D || srcMesh;
        const srcWorldMat = curSrc ? curSrc.wm : wm;
        const prevWorldMat = prevSrc ? prevSrc.wm : prevWm;
        const contours = binding?.emitterGeo?.contours2D || curSrc?.geo?.contours2D || [];

        const triTable = (emitter.sourceType === 'surface' && srcMesh)
          ? buildWorldMeshTriangles(srcMesh, srcWorldMat, prevMesh, prevWorldMat, dt)
          : null;

        return { origin, originVel, triTable, contours, worldMat: srcWorldMat };
      },
      getSpatialFieldsAt: (t) => {
        const ne = getNodeEvalAt(t);
        return this._collectCompFieldLayersWorld(project, comp, t, ne);
      },
      getCollidersAt: (t, dt) => {
        const cols = [];
        const pd = layer.particleData;
        if (pd.floorPlane) {
          cols.push({
            kind: 'plane',
            point: [comp.width * 0.5, pd.floorPlane.y ?? 480, 12],
            normal: [0, -1, 0], // Upward normal in AE 3D space
            halfExtents: [pd.floorPlane.halfX || 320, pd.floorPlane.halfZ || 180],
            vel: [0, 0, 0]
          });
        }
        for (const cid of pd.colliderLayerIds || []) {
          const curC = getLayerGeoAndWorldAt(cid, t);
          if (!curC?.geo?.mesh3D) continue;
          const prevC = getLayerGeoAndWorldAt(cid, Math.max(0, t - dt));
          const tbl = buildWorldMeshTriangles(
            curC.geo.mesh3D,
            curC.wm,
            prevC?.geo?.mesh3D || curC.geo.mesh3D,
            prevC?.wm || curC.wm,
            dt
          );
          if (tbl) cols.push({ kind: 'mesh', triTable: tbl });
        }
        return cols;
      }
    });
  }

  _render3DPlanarCardTexture(project, comp, layer, time, nodeEval, depth) {
    if (layer.type === 'precomp') {
      if (depth >= 4) return null;
      const subComp = project.comps.find((c) => c.id === layer.precomp?.compId);
      if (!subComp) return null;
      const subT = layer.precomp?.timeRemapEnabled
        ? clamp(evaluateProp(layer.precomp.timeRemap, time, { project, comp, layer, propKey: 'timeRemap' }), 0, subComp.duration)
        : clamp(time - (layer.startTime || 0), 0, subComp.duration);
      const subFBO = this._renderCompSingleSample(project, subComp, subT, subT, depth + 1, false);
      return this._applyLayerMasksAndEffects(project, subComp, layer, time, subFBO, depth, 'card3d');
    }
    // Render 3D shape or 3D text in local card coordinates centered on (w/2, h/2)
    const rawFBO = this._render2DLayerLocalCardFBO(project, comp, layer, time, nodeEval, depth);
    return this._applyLayerMasksAndEffects(project, comp, layer, time, rawFBO, depth, 'card3d');
  }

  _render2DLayerLocalCardFBO(project, comp, layer, time, nodeEval, depth) {
    const w = comp.width, h = comp.height;
    this._ensureRasterSize(w, h);
    const ctx = this._rasterCtx;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    this._draw2DVectorContentToCtx(project, comp, layer, time, ctx);
    ctx.restore();
    return this._uploadCanvasToFBO(`localCard_d${depth}`, w, h);
  }

  _render2DLayerContentToFBO(project, comp, layer, time, nodeEval, depth, tag) {
    const w = comp.width, h = comp.height;

    if (layer.type === 'precomp') {
      if (depth >= 4) return this._get2DFBO(`empty_d${depth}`, w, h);
      const subComp = project.comps.find((c) => c.id === layer.precomp?.compId);
      if (!subComp) return this._get2DFBO(`empty_d${depth}`, w, h);
      const subT = layer.precomp?.timeRemapEnabled
        ? clamp(evaluateProp(layer.precomp.timeRemap, time, { project, comp, layer, propKey: 'timeRemap' }), 0, subComp.duration)
        : clamp(time - (layer.startTime || 0), 0, subComp.duration);
      const subFBO = this._renderCompSingleSample(project, subComp, subT, subT, depth + 1, false);

      // If precomp has identical dimensions and identity transform, return copy directly; else transform via 2D quad
      const wm = getLayerWorldMatrix(project, comp, layer, time);
      const isIdentity =
        subComp.width === w && subComp.height === h &&
        Math.abs(wm[0] - 1) < 1e-4 && Math.abs(wm[5] - 1) < 1e-4 &&
        Math.abs(wm[1] ) < 1e-4 && Math.abs(wm[4]) < 1e-4 &&
        Math.abs(wm[12]) < 0.5 && Math.abs(wm[13]) < 0.5;
      if (isIdentity) {
        return this._copyFBO(subFBO, `${tag}_pc_d${depth}`);
      }
      return this._transform2DTextureToCompFBO(subFBO.tex, subComp.width, subComp.height, wm, w, h, `${tag}_pctr_d${depth}`);
    }

    // 2D Shape or 2D Text Layer: draw through exact 2D world matrix (supports multi-level animated parents!)
    this._ensureRasterSize(w, h);
    const ctx = this._rasterCtx;
    ctx.clearRect(0, 0, w, h);
    const wm = getLayerWorldMatrix(project, comp, layer, time);
    ctx.save();
    ctx.transform(wm[0], wm[1], wm[4], wm[5], wm[12], wm[13]);
    this._draw2DVectorContentToCtx(project, comp, layer, time, ctx);
    ctx.restore();
    void nodeEval;
    return this._uploadCanvasToFBO(`${tag}_raw_d${depth}`, w, h);
  }

  _transform2DTextureToCompFBO(srcTex, srcW, srcH, worldMat, compW, compH, slotKey) {
    const gl = this.gl;
    const outFBO = this._get2DFBO(slotKey, compW, compH);
    gl.bindFramebuffer(gl.FRAMEBUFFER, outFBO.fbo);
    gl.viewport(0, 0, compW, compH);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Orthographic screen matrix mapping (0..compW, 0..compH) -> NDC (-1..1, 1..-1)
    const ortho = mat4Ortho(0, compW, compH, 0, -1000, 1000);
    const quadMesh = {
      positions: new Float32Array([0, 0, 0, srcW, 0, 0, srcW, srcH, 0, 0, srcH, 0]),
      normals: new Float32Array([0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1]),
      uvs: new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]),
      indices: new Uint32Array([0, 2, 1, 0, 3, 2])
    };
    const pProg = this.programs.pbr3d;
    gl.useProgram(pProg);
    gl.uniformMatrix4fv(gl.getUniformLocation(pProg, 'u_vp'), false, ortho);
    gl.uniformMatrix4fv(gl.getUniformLocation(pProg, 'u_model'), false, worldMat);
    gl.uniform1f(gl.getUniformLocation(pProg, 'u_opacity'), 1.0);
    gl.uniform1i(gl.getUniformLocation(pProg, 'u_useTex'), 1);
    gl.uniform1i(gl.getUniformLocation(pProg, 'u_unlitTex'), 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.uniform1i(gl.getUniformLocation(pProg, 'u_tex'), 0);
    this._uploadAndDrawMesh(quadMesh);
    return outFBO;
  }

  _draw2DVectorContentToCtx(project, comp, layer, time, ctx) {
    const toCssRgb = (rgb, a = 1) =>
      `rgba(${Math.round(clamp(rgb[0], 0, 1) * 255)}, ${Math.round(clamp(rgb[1], 0, 1) * 255)}, ${Math.round(clamp(rgb[2], 0, 1) * 255)}, ${clamp(a, 0, 1)})`;

    if (layer.type === 'shape' && layer.shapeData) {
      const sd = layer.shapeData;
      const contours = this._evalShapeLayerContours(project, comp, layer, time);
      if (!contours.length) return;

      const path = new Path2D();
      for (const c of contours) {
        this._appendContourToPath2D(path, c);
      }

      if (sd.fillEnabled) {
        const fc = evaluateProp(sd.fillColor, time, { project, comp, layer, propKey: 'shape.fillColor' });
        const fo = clamp(evaluateProp(sd.fillOpacity, time, { project, comp, layer, propKey: 'shape.fillOpacity' }) / 100, 0, 1);
        ctx.fillStyle = toCssRgb(fc, fo);
        ctx.fill(path, 'evenodd');
      }
      if (sd.strokeEnabled) {
        const sc = evaluateProp(sd.strokeColor, time, { project, comp, layer, propKey: 'shape.strokeColor' });
        const sw = Math.max(0.5, evaluateProp(sd.strokeWidth, time, { project, comp, layer, propKey: 'shape.strokeWidth' }));
        ctx.strokeStyle = toCssRgb(sc, 1);
        ctx.lineWidth = sw;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke(path);
      }
    } else if (layer.type === 'text' && layer.textData) {
      const td = layer.textData;
      const contours = this._evalTextLayerContours(project, comp, layer, time);
      if (!contours.length) return;
      const fc = evaluateProp(td.fillColor, time, { project, comp, layer, propKey: 'text.fillColor' });
      const sc = evaluateProp(td.strokeColor, time, { project, comp, layer, propKey: 'text.strokeColor' });
      const sw = evaluateProp(td.strokeWidth, time, { project, comp, layer, propKey: 'text.strokeWidth' });

      // Group contours with holes using evenodd Path2D
      const path = new Path2D();
      let avgAlpha = 1;
      for (const c of contours) {
        this._appendContourToPath2D(path, c);
        if (c.charOpacity !== undefined) avgAlpha = c.charOpacity;
      }
      ctx.fillStyle = toCssRgb(fc, avgAlpha);
      ctx.fill(path, 'evenodd');
      if (td.strokeEnabled && sw > 0) {
        ctx.strokeStyle = toCssRgb(sc, avgAlpha);
        ctx.lineWidth = sw;
        ctx.stroke(path);
      }
    }
  }

  _appendContourToPath2D(path, c) {
    const verts = c.vertices || [];
    if (verts.length < 2) return;
    const inT = c.inTangents || [];
    const outT = c.outTangents || [];
    path.moveTo(verts[0][0], verts[0][1]);
    const segCount = c.closed ? verts.length : verts.length - 1;
    for (let i = 0; i < segCount; i++) {
      const j = (i + 1) % verts.length;
      const p0 = verts[i], p3 = verts[j];
      const to = outT[i] || [0, 0];
      const ti = inT[j] || [0, 0];
      if (Math.hypot(to[0], to[1]) > 0.05 || Math.hypot(ti[0], ti[1]) > 0.05) {
        path.bezierCurveTo(p0[0] + to[0], p0[1] + to[1], p3[0] + ti[0], p3[1] + ti[1], p3[0], p3[1]);
      } else {
        path.lineTo(p3[0], p3[1]);
      }
    }
    if (c.closed) path.closePath();
    void flattenContour;
  }

  // Apply Layer Masks (with Modes, Invert & GPU Feathering!) and Ordered GPU Effects Stack!
  _applyLayerMasksAndEffects(project, comp, layer, time, inputFBO, depth, tag) {
    let curFBO = inputFBO;
    const w = curFBO.width, h = curFBO.height;
    const gl = this.gl;

    // 1. Masks (Rect / Ellipse / Bezier Path, Add/Subtract/Intersect, Inverted, Feather)
    const activeMasks = (layer.masks || []).filter((m) => m && m.enabled !== false);
    if (activeMasks.length > 0) {
      this._ensureRasterSize(w, h);
      const ctx = this._rasterCtx;
      ctx.clearRect(0, 0, w, h);

      let maxFeather = 0;
      for (let i = 0; i < activeMasks.length; i++) {
        const m = activeMasks[i];
        const mPos = evaluateProp(m.position, time, { project, comp, layer, propKey: `mask.${m.id}.pos` });
        const mSize = evaluateProp(m.size, time, { project, comp, layer, propKey: `mask.${m.id}.size` });
        const feather = evaluateProp(m.feather, time, { project, comp, layer, propKey: `mask.${m.id}.feather` });
        const mOp = clamp(evaluateProp(m.opacity, time, { project, comp, layer, propKey: `mask.${m.id}.opacity` }) / 100, 0, 1);
        maxFeather = Math.max(maxFeather, feather);

        let contour;
        if (m.shapeType === 'ellipse') {
          contour = createEllipseContour(mPos[0], mPos[1], mSize[0] * 0.5, mSize[1] * 0.5);
        } else if (m.shapeType === 'path') {
          const pd = evaluateProp(m.path, time, { project, comp, layer, propKey: `mask.${m.id}.path` });
          contour = pd?.contours?.[0] || createRectContour(mPos[0], mPos[1], mSize[0], mSize[1]);
        } else {
          contour = createRectContour(mPos[0], mPos[1], mSize[0], mSize[1]);
        }

        const path = new Path2D();
        if (m.inverted) {
          path.rect(0, 0, w, h);
        }
        this._appendContourToPath2D(path, contour);

        ctx.save();
        if (i === 0 || m.mode === 'add') ctx.globalCompositeOperation = 'source-over';
        else if (m.mode === 'subtract') ctx.globalCompositeOperation = 'destination-out';
        else if (m.mode === 'intersect') ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = `rgba(255, 255, 255, ${mOp})`;
        ctx.fill(path, 'evenodd');
        ctx.restore();
      }

      let maskFBO = this._uploadCanvasToFBO(`${tag}_mask_d${depth}`, w, h);
      if (maxFeather > 0.5) {
        maskFBO = this._runSeparableBlur(maskFBO, maxFeather, `${tag}_maskBlur_d${depth}`);
      }

      const maskedOut = this._get2DFBO(`${tag}_masked_d${depth}`, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, maskedOut.fbo);
      gl.viewport(0, 0, w, h);
      gl.useProgram(this.programs.maskApply);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, curFBO.tex);
      gl.uniform1i(gl.getUniformLocation(this.programs.maskApply, 'u_srcTex'), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, maskFBO.tex);
      gl.uniform1i(gl.getUniformLocation(this.programs.maskApply, 'u_maskTex'), 1);
      this._drawFullscreenQuad();
      curFBO = maskedOut;
    }

    // 2. Ordered, Reorderable GPU Effects Stack (Gaussian Blur, Glow, Drop Shadow, HSL)
    const activeFx = (layer.effects || []).filter((fx) => fx && fx.enabled !== false);
    for (let i = 0; i < activeFx.length; i++) {
      const fx = activeFx[i];
      const slot = `${tag}_fx${i}_d${depth}`;

      if (fx.type === 'gaussianBlur') {
        const radius = evaluateProp(fx.params.radius, time, { project, comp, layer, propKey: `fx.${fx.id}.radius` });
        if (radius > 0.25) {
          curFBO = this._runSeparableBlur(curFBO, radius, slot);
        }
      } else if (fx.type === 'glow') {
        const threshold = evaluateProp(fx.params.threshold, time, { project, comp, layer, propKey: `fx.${fx.id}.threshold` });
        const radius = evaluateProp(fx.params.radius, time, { project, comp, layer, propKey: `fx.${fx.id}.radius` });
        const intensity = evaluateProp(fx.params.intensity, time, { project, comp, layer, propKey: `fx.${fx.id}.intensity` });
        const color = evaluateProp(fx.params.color, time, { project, comp, layer, propKey: `fx.${fx.id}.color` });

        if (intensity > 0.01) {
          const brightFBO = this._get2DFBO(`${slot}_br`, w, h);
          gl.bindFramebuffer(gl.FRAMEBUFFER, brightFBO.fbo);
          gl.viewport(0, 0, w, h);
          gl.useProgram(this.programs.glowBright);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, curFBO.tex);
          gl.uniform1i(gl.getUniformLocation(this.programs.glowBright, 'u_tex'), 0);
          gl.uniform1f(gl.getUniformLocation(this.programs.glowBright, 'u_threshold'), threshold);
          gl.uniform3fv(gl.getUniformLocation(this.programs.glowBright, 'u_glowColor'), color);
          this._drawFullscreenQuad();

          const blurredBloom = this._runSeparableBlur(brightFBO, Math.max(2, radius), `${slot}_bl`);
          const outFBO = this._get2DFBO(`${slot}_out`, w, h);
          gl.bindFramebuffer(gl.FRAMEBUFFER, outFBO.fbo);
          gl.viewport(0, 0, w, h);
          gl.useProgram(this.programs.glowCombine);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, curFBO.tex);
          gl.uniform1i(gl.getUniformLocation(this.programs.glowCombine, 'u_baseTex'), 0);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, blurredBloom.tex);
          gl.uniform1i(gl.getUniformLocation(this.programs.glowCombine, 'u_bloomTex'), 1);
          gl.uniform1f(gl.getUniformLocation(this.programs.glowCombine, 'u_intensity'), intensity);
          this._drawFullscreenQuad();
          curFBO = outFBO;
        }
      } else if (fx.type === 'dropShadow') {
        const col = evaluateProp(fx.params.color, time, { project, comp, layer, propKey: `fx.${fx.id}.color` });
        const op = clamp(evaluateProp(fx.params.opacity, time, { project, comp, layer, propKey: `fx.${fx.id}.opacity` }) / 100, 0, 1);
        const angRad = evaluateProp(fx.params.angle, time, { project, comp, layer, propKey: `fx.${fx.id}.angle` }) * DEG2RAD;
        const dist = evaluateProp(fx.params.distance, time, { project, comp, layer, propKey: `fx.${fx.id}.distance` });
        const soft = evaluateProp(fx.params.softness, time, { project, comp, layer, propKey: `fx.${fx.id}.softness` });

        const blurred = soft > 0.5 ? this._runSeparableBlur(curFBO, soft, `${slot}_shb`) : curFBO;
        const dxUV = (Math.cos(angRad) * dist) / w;
        // Note: in WebGL FBO UV, +Y is up while screen +Y is down
        const dyUV = (-Math.sin(angRad) * dist) / h;

        const outFBO = this._get2DFBO(`${slot}_out`, w, h);
        gl.bindFramebuffer(gl.FRAMEBUFFER, outFBO.fbo);
        gl.viewport(0, 0, w, h);
        gl.useProgram(this.programs.dropShadow);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, curFBO.tex);
        gl.uniform1i(gl.getUniformLocation(this.programs.dropShadow, 'u_baseTex'), 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, blurred.tex);
        gl.uniform1i(gl.getUniformLocation(this.programs.dropShadow, 'u_blurredTex'), 1);
        gl.uniform2f(gl.getUniformLocation(this.programs.dropShadow, 'u_offsetUV'), dxUV, dyUV);
        gl.uniform3fv(gl.getUniformLocation(this.programs.dropShadow, 'u_shadowColor'), col);
        gl.uniform1f(gl.getUniformLocation(this.programs.dropShadow, 'u_shadowOpacity'), op);
        this._drawFullscreenQuad();
        curFBO = outFBO;
      } else if (fx.type === 'hsl') {
        const hue = evaluateProp(fx.params.hue, time, { project, comp, layer, propKey: `fx.${fx.id}.hue` });
        const sat = evaluateProp(fx.params.saturation, time, { project, comp, layer, propKey: `fx.${fx.id}.sat` });
        const light = evaluateProp(fx.params.lightness, time, { project, comp, layer, propKey: `fx.${fx.id}.light` });

        const outFBO = this._get2DFBO(`${slot}_out`, w, h);
        gl.bindFramebuffer(gl.FRAMEBUFFER, outFBO.fbo);
        gl.viewport(0, 0, w, h);
        gl.useProgram(this.programs.hsl);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, curFBO.tex);
        gl.uniform1i(gl.getUniformLocation(this.programs.hsl, 'u_tex'), 0);
        gl.uniform1f(gl.getUniformLocation(this.programs.hsl, 'u_hueDeg'), hue);
        gl.uniform1f(gl.getUniformLocation(this.programs.hsl, 'u_satPct'), sat);
        gl.uniform1f(gl.getUniformLocation(this.programs.hsl, 'u_lightPct'), light);
        this._drawFullscreenQuad();
        curFBO = outFBO;
      }
    }

    return curFBO;
  }

  _runSeparableBlur(srcFBO, radius, slotPrefix) {
    const gl = this.gl;
    const w = srcFBO.width, h = srcFBO.height;
    const tempH = this._get2DFBO(`${slotPrefix}_h`, w, h);
    const outV = this._get2DFBO(`${slotPrefix}_v`, w, h);
    const prog = this.programs.blur;

    gl.useProgram(prog);
    gl.uniform1f(gl.getUniformLocation(prog, 'u_radius'), radius);

    gl.bindFramebuffer(gl.FRAMEBUFFER, tempH.fbo);
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcFBO.tex);
    gl.uniform1i(gl.getUniformLocation(prog, 'u_tex'), 0);
    gl.uniform2f(gl.getUniformLocation(prog, 'u_dir'), 1 / w, 0);
    this._drawFullscreenQuad();

    gl.bindFramebuffer(gl.FRAMEBUFFER, outV.fbo);
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tempH.tex);
    gl.uniform2f(gl.getUniformLocation(prog, 'u_dir'), 0, 1 / h);
    this._drawFullscreenQuad();

    return outV;
  }

  _compositeLayerOver(dstFBO, srcTex, matteTex, matteModeStr, blendModeStr, opacity, outFBO) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, outFBO.fbo);
    gl.viewport(0, 0, outFBO.width, outFBO.height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    const prog = this.programs.composite;
    gl.useProgram(prog);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, dstFBO.tex);
    gl.uniform1i(gl.getUniformLocation(prog, 'u_dstTex'), 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.uniform1i(gl.getUniformLocation(prog, 'u_srcTex'), 1);

    const mMode = matteTex ? (MATTE_MODE_IDS[matteModeStr] || 0) : 0;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, matteTex || srcTex);
    gl.uniform1i(gl.getUniformLocation(prog, 'u_matteTex'), 2);

    gl.uniform1i(gl.getUniformLocation(prog, 'u_matteMode'), mMode);
    gl.uniform1i(gl.getUniformLocation(prog, 'u_blendMode'), BLEND_MODE_IDS[blendModeStr] ?? 0);
    gl.uniform1f(gl.getUniformLocation(prog, 'u_opacity'), opacity);
    this._drawFullscreenQuad();
  }

  _copyFBO(srcFBO, slotKey) {
    const gl = this.gl;
    const dst = this._get2DFBO(slotKey, srcFBO.width, srcFBO.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
    gl.viewport(0, 0, dst.width, dst.height);
    gl.disable(gl.BLEND);
    gl.useProgram(this.programs.copyPresent);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcFBO.tex);
    gl.uniform1i(gl.getUniformLocation(this.programs.copyPresent, 'u_tex'), 0);
    gl.uniform1i(gl.getUniformLocation(this.programs.copyPresent, 'u_compositeOverBg'), 0);
    gl.uniform1f(gl.getUniformLocation(this.programs.copyPresent, 'u_weight'), 1.0);
    this._drawFullscreenQuad();
    return dst;
  }

  _ensureRasterSize(w, h) {
    if (this._rasterCanvas.width !== w || this._rasterCanvas.height !== h) {
      this._rasterCanvas.width = w;
      this._rasterCanvas.height = h;
    }
  }

  _uploadCanvasToFBO(slotKey, w, h) {
    const gl = this.gl;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.bindTexture(gl.TEXTURE_2D, this._uploadTexA);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, this._rasterCanvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

    const outFBO = this._get2DFBO(slotKey, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, outFBO.fbo);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.useProgram(this.programs.copyPresent);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this._uploadTexA);
    gl.uniform1i(gl.getUniformLocation(this.programs.copyPresent, 'u_tex'), 0);
    gl.uniform1i(gl.getUniformLocation(this.programs.copyPresent, 'u_compositeOverBg'), 0);
    gl.uniform1f(gl.getUniformLocation(this.programs.copyPresent, 'u_weight'), 1.0);
    this._drawFullscreenQuad();
    return outFBO;
  }

  _uploadAndDrawMesh(mesh) {
    const gl = this.gl;
    gl.bindVertexArray(this._dynMeshVao);

    gl.bindBuffer(gl.ARRAY_BUFFER, this._dynPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.DYNAMIC_DRAW);

    gl.bindBuffer(gl.ARRAY_BUFFER, this._dynNormBuf);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.DYNAMIC_DRAW);

    gl.bindBuffer(gl.ARRAY_BUFFER, this._dynUvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.uvs, gl.DYNAMIC_DRAW);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._dynIdxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.DYNAMIC_DRAW);

    gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
  }

  // Exact 3D & 2D Raycast Surface Picking: selects nearest visible selectable surface (respecting holes & depth!)
  pickLayerAtCompCoord(project, comp, time, compX, compY) {
    const ray = unprojectCompRay(this.lastSceneInspection.invVPMatrix, compX, compY, comp.width, comp.height);
    let bestLayerId = null;
    let bestDist = Infinity;

    // 1. Test 2D layers in top-to-bottom order first (above 3D or 2D stack)
    for (const layer of comp.layers) {
      if (!layer.visible || layer.locked || ['camera', 'adjustment', 'audio'].includes(layer.type)) continue;
      if (time < (layer.inPoint ?? 0) || time > (layer.outPoint ?? comp.duration)) continue;

      if (!layer.threeD) {
        const invW = mat4Invert(getLayerWorldMatrix(project, comp, layer, time));
        const localPt = mat4TransformPoint(invW, [compX, compY, 0]);
        if (layer.type === 'null') {
          if (Math.hypot(localPt[0], localPt[1]) <= 26) return layer.id;
        } else if (layer.type === 'shape' || layer.type === 'text') {
          const contours = layer.type === 'shape'
            ? this._evalShapeLayerContours(project, comp, layer, time)
            : this._evalTextLayerContours(project, comp, layer, time);
          if (contours.length > 0) {
            const path = new Path2D();
            for (const c of contours) this._appendContourToPath2D(path, c);
            if (this._rasterCtx.isPointInPath(path, localPt[0], localPt[1], 'evenodd') ||
                this._rasterCtx.isPointInStroke(path, localPt[0], localPt[1])) {
              return layer.id;
            }
          }
        } else if (layer.type === 'precomp') {
          const sub = project.comps.find((c) => c.id === layer.precomp?.compId);
          const sw = sub?.width || comp.width, sh = sub?.height || comp.height;
          if (localPt[0] >= 0 && localPt[0] <= sw && localPt[1] >= 0 && localPt[1] <= sh) {
            return layer.id;
          }
        }
        continue;
      }

      // 2. Test 3D Meshes & 3D Planar Cards via exact Ray-Triangle intersection (holes automatically skipped!)
      const entry = this.lastSceneInspection.layerMeshes.get(layer.id);
      if (entry && entry.mesh && entry.mesh.indices.length > 0) {
        const invModel = mat4Invert(entry.worldMat);
        const localOrigin = mat4TransformPoint(invModel, ray.origin);
        const localFar = mat4TransformPoint(invModel, vec3Add(ray.origin, vec3Scale(ray.dir, 2000)));
        const localDir = vec3Norm(vec3Sub(localFar, localOrigin));

        const b = entry.mesh.bounds;
        if (b) {
          // Quick AABB check
          // Test triangles
        }
        const pos = entry.mesh.positions;
        const idx = entry.mesh.indices;
        for (let t = 0; t < idx.length; t += 3) {
          const i0 = idx[t] * 3, i1 = idx[t + 1] * 3, i2 = idx[t + 2] * 3;
          const v0 = [pos[i0], pos[i0 + 1], pos[i0 + 2]];
          const v1 = [pos[i1], pos[i1 + 1], pos[i1 + 2]];
          const v2 = [pos[i2], pos[i2 + 1], pos[i2 + 2]];
          const hitLocalT = rayIntersectTriangle(localOrigin, localDir, v0, v1, v2);
          if (hitLocalT !== null) {
            const localHit = vec3Add(localOrigin, vec3Scale(localDir, hitLocalT));
            const worldHit = mat4TransformPoint(entry.worldMat, localHit);
            const worldDist = vec3Dist(ray.origin, worldHit);
            if (worldDist < bestDist) {
              bestDist = worldDist;
              bestLayerId = layer.id;
            }
          }
        }
      }
    }

    return bestLayerId;
  }
}
