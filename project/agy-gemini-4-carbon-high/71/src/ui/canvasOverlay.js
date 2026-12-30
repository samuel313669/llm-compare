// Interactive 2D/3D Composition Viewport Gizmo Overlay & Direct Manipulation Controller
// Handles 2D/3D transform handles, anchor-preserving tool, spatial motion paths & Bezier tangents,
// shape path vertex/tangent editing, Puppet Pins, 3D mesh wireframe overlay, spatial field ranges,
// light/camera gizmos, multi-select, and accurate parent-space unprojection under animated parents.

import {
  clamp,
  vec2Dist,
  vec3Add,
  vec3Sub,
  vec3Scale,
  vec3Norm,
  mat4Identity,
  mat4Invert,
  mat4TransformPoint,
  projectWorldToComp,
  unprojectCompRay,
  rayIntersectPlane,
  RAD2DEG
} from '../math/vecMat.js';
import { createAnimProp, setPropValueAtTime, evalSpatialBezier3D } from '../core/animation.js';
import { evaluateProp } from '../core/expression.js';
import {
  getLayerWorldMatrix,
  evalLayerTransformValues,
  moveLayerAnchorPreservingScreen,
  createLayer,
  nextId
} from '../core/model.js';
import { createRectContour, createEllipseContour } from '../geometry/vector2d.js';

export class CanvasOverlayController {
  constructor(overlayCanvas, app) {
    this.canvas = overlayCanvas;
    this.ctx = overlayCanvas.getContext('2d');
    this.app = app;

    this.overlays = {
      motionPaths: true,
      gizmos: true,
      grid: false,
      fields: true,
      lightsCameras: true,
      wireframe: false
    };

    this._drag = null;
    this._hoverHint = '';
    this._bindEvents();
  }

  // Convert client mouse event to composition pixel coordinates [0..compW, 0..compH]
  clientToComp(e) {
    const comp = this.app.getActiveComp();
    const rect = this.canvas.getBoundingClientRect();
    if (!comp || rect.width < 1 || rect.height < 1) return [0, 0];
    const x = ((e.clientX - rect.left) / rect.width) * comp.width;
    const y = ((e.clientY - rect.top) / rect.height) * comp.height;
    return [x, y];
  }

  projectWorld(worldPt) {
    const comp = this.app.getActiveComp();
    if (!comp) return null;
    const vp = this.app.renderer.lastSceneInspection.vpMatrix;
    return projectWorldToComp(vp, worldPt, comp.width, comp.height);
  }

  projectLayerPoint(project, comp, layer, localPt, time) {
    const wm = getLayerWorldMatrix(project, comp, layer, time);
    const wp = mat4TransformPoint(wm, [localPt[0] || 0, localPt[1] || 0, localPt[2] || 0]);
    if (!layer.threeD) return [wp[0], wp[1], 0];
    return this.projectWorld(wp);
  }

  // Unproject composition screen point (cx, cy) onto a 3D plane passing through `planeWorldOrigin`
  compPointToWorldOnPlane(comp, cx, cy, planeWorldOrigin, planeNormal = null) {
    const insp = this.app.renderer.lastSceneInspection;
    const ray = unprojectCompRay(insp.invVPMatrix, cx, cy, comp.width, comp.height);
    const viewNormal = planeNormal || vec3Norm(vec3Sub(insp.camEye, insp.camTarget));
    const hit = rayIntersectPlane(ray.origin, ray.dir, planeWorldOrigin, viewNormal);
    return hit || [cx, cy, planeWorldOrigin[2] || 0];
  }

  _bindEvents() {
    this.canvas.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    window.addEventListener('pointermove', (e) => this._onPointerMove(e));
    window.addEventListener('pointerup', (e) => this._onPointerUp(e));
  }

  _onPointerDown(e) {
    if (e.button !== 0 && e.button !== 1) return;
    this.app.soundEngine.unlock();
    const project = this.app.project;
    const comp = this.app.getActiveComp();
    if (!comp) return;

    const time = this.app.currentTime;
    const [cx, cy] = this.clientToComp(e);
    const tool = this.app.activeTool; // 'select'|'anchor'|'pen'|'rect'|'ellipse'|'text'|'pin'|'orbit'

    // Middle mouse or 'orbit' tool orbits active 3D camera!
    if (e.button === 1 || tool === 'orbit') {
      let cam = comp.layers.find((l) => l.type === 'camera' && l.visible !== false);
      this.app.history.beginTransaction(project, '摄像机视角旋转');
      if (!cam) {
        cam = createLayer('camera', comp, { name: '交互三维摄像机' });
        comp.layers.unshift(cam);
      }
      const wm = getLayerWorldMatrix(project, comp, cam, time);
      const startPos = evaluateProp(cam.transform.position, time, { project, comp, layer: cam, propKey: 'transform.position' });
      const target = evaluateProp(cam.camera.target, time, { project, comp, layer: cam, propKey: 'camera.target' });
      this._drag = {
        kind: 'cameraOrbit',
        cam,
        startClient: [e.clientX, e.clientY],
        startLocalPos: [...startPos],
        startWorldEye: [wm[12], wm[13], wm[14]],
        target: [...target],
        shiftPan: e.shiftKey
      };
      this.canvas.setPointerCapture?.(e.pointerId);
      return;
    }

    // Shape Creation Tools ('rect' | 'ellipse')
    if (tool === 'rect' || tool === 'ellipse') {
      this.app.history.beginTransaction(project, tool === 'rect' ? '绘制矩形图层' : '绘制椭圆图层');
      const newLayer = createLayer('shape', comp, {
        name: tool === 'rect' ? '新建矩形形状' : '新建椭圆形状',
        position: [cx, cy, 0],
        items: [
          {
            id: nextId('shp'),
            type: tool === 'rect' ? 'rect' : 'ellipse',
            name: tool === 'rect' ? '矩形 1' : '椭圆 1',
            enabled: true,
            isHole: e.altKey,
            position: createAnimProp([0, 0]),
            size: createAnimProp([20, 20]),
            roundness: createAnimProp(tool === 'rect' ? 8 : 0)
          }
        ]
      });
      comp.layers.unshift(newLayer);
      this.app.selectLayers([newLayer.id]);
      this._drag = {
        kind: 'drawShapePrimitive',
        layer: newLayer,
        startComp: [cx, cy]
      };
      this.app.requestRender(true);
      return;
    }

    // Text Tool ('text'): click canvas to create editable Chinese Text Layer at click point
    if (tool === 'text') {
      this.app.history.recordImmediate(project, () => {
        const tl = createLayer('text', comp, {
          name: '新建文字图层',
          text: '新文字',
          fontSize: 110,
          position: [cx, cy, 0]
        });
        comp.layers.unshift(tl);
        this.app.selectLayers([tl.id]);
      }, '创建文字图层');
      this.app.setActiveTool('select');
      this.app.requestRender(true);
      return;
    }

    const primaryLayer = this.app.getPrimarySelectedLayer();

    // Puppet Pin Tool ('pin'): click existing pin to drag, or click selected shape/extrude layer to add a new pin!
    if (tool === 'pin' && primaryLayer && !primaryLayer.locked) {
      const hitPin = this._hitTestPuppetPins(project, comp, primaryLayer, time, cx, cy);
      if (hitPin) {
        this.app.history.beginTransaction(project, '拖动变形图钉');
        this._drag = {
          kind: 'dragPin',
          layer: primaryLayer,
          pin: hitPin
        };
        return;
      }
      // Project click into layer local XY to add a new Puppet Pin
      const localPt = this._compToLayerLocalXY(project, comp, primaryLayer, time, cx, cy);
      this.app.history.beginTransaction(project, '添加变形图钉');
      if (!primaryLayer.puppetPins) primaryLayer.puppetPins = [];
      const newPin = {
        id: nextId('pin'),
        name: `图钉 ${primaryLayer.puppetPins.length + 1}`,
        enabled: true,
        restPos: [localPt[0], localPt[1]],
        position: createAnimProp([localPt[0], localPt[1]], { animated: true, keyframes: [{ time, value: [localPt[0], localPt[1]] }] }),
        rotation: createAnimProp(0),
        scale: createAnimProp([100, 100]),
        stiffness: 1.0
      };
      primaryLayer.puppetPins.push(newPin);
      this._drag = {
        kind: 'dragPin',
        layer: primaryLayer,
        pin: newPin
      };
      this.app.requestRender(true);
      return;
    }

    // Pen / Bezier Path Vertex & Tangent Tool ('pen')
    if (tool === 'pen') {
      if (primaryLayer && primaryLayer.type === 'shape' && !primaryLayer.locked) {
        const hitV = this._hitTestShapeVertices(project, comp, primaryLayer, time, cx, cy);
        if (hitV) {
          this.app.history.beginTransaction(project, '编辑贝塞尔路径节点');
          this._drag = { kind: 'dragBezierVertex', layer: primaryLayer, ...hitV };
          return;
        }
        // Add new vertex to first path item (or create a new Bezier path shape layer)
        const localPt = this._compToLayerLocalXY(project, comp, primaryLayer, time, cx, cy);
        let pathItem = primaryLayer.shapeData.items.find((it) => it.type === 'path');
        this.app.history.beginTransaction(project, '添加贝塞尔路径节点');
        if (!pathItem) {
          pathItem = {
            id: nextId('shp'),
            type: 'path',
            name: '自由贝塞尔路径',
            enabled: true,
            path: createAnimProp({
              contours: [{
                closed: true,
                isHole: false,
                vertices: [[localPt[0] - 50, localPt[1]], [localPt[0], localPt[1] - 50], [localPt[0] + 50, localPt[1]]],
                inTangents: [[0, 0], [-20, 0], [0, 0]],
                outTangents: [[0, 0], [20, 0], [0, 0]]
              }]
            }, { isShape: true })
          };
          primaryLayer.shapeData.items.push(pathItem);
        } else {
          const curShape = evaluateProp(pathItem.path, time, { project, comp, layer: primaryLayer, propKey: 'shape.path' });
          if (!curShape.contours.length) {
            curShape.contours.push({ closed: false, isHole: false, vertices: [], inTangents: [], outTangents: [] });
          }
          const c0 = curShape.contours[0];
          c0.vertices.push([localPt[0], localPt[1]]);
          c0.inTangents.push([-18, 0]);
          c0.outTangents.push([18, 0]);
          setPropValueAtTime(pathItem.path, curShape, time);
        }
        this.app.requestRender(true);
        return;
      }
    }

    // Check Gizmo Handles on Primary Selected Layer first (3D Axes, Scale, Rotate, Anchor, Spatial Motion Path Keyframes & Tangents, Pins)
    if (primaryLayer && !primaryLayer.locked) {
      const gizmoHit = this._hitTestLayerGizmos(project, comp, primaryLayer, time, cx, cy);
      if (gizmoHit) {
        this.app.history.beginTransaction(project, gizmoHit.label || '变换图层');
        this._drag = { ...gizmoHit, layer: primaryLayer, startComp: [cx, cy], breakTangent: e.altKey };
        this.canvas.setPointerCapture?.(e.pointerId);
        return;
      }
    }

    // Raycast Pick Nearest Visible 2D/3D Surface in Composition!
    const pickedId = this.app.renderer.pickLayerAtCompCoord(project, comp, time, cx, cy);
    if (pickedId) {
      if (e.shiftKey) {
        const cur = new Set(this.app.selectedLayerIds);
        if (cur.has(pickedId)) cur.delete(pickedId);
        else cur.add(pickedId);
        this.app.selectLayers([...cur]);
      } else if (!this.app.selectedLayerIds.includes(pickedId)) {
        this.app.selectLayers([pickedId]);
      }

      const targetLayer = comp.layers.find((l) => l.id === pickedId);
      if (targetLayer && !targetLayer.locked) {
        if (tool === 'anchor') {
          this.app.history.beginTransaction(project, '独立移动锚点');
          const tv = evalLayerTransformValues(project, comp, targetLayer, time);
          this._drag = {
            kind: 'moveAnchor',
            layer: targetLayer,
            startComp: [cx, cy],
            startAnchor: [...tv.anchor]
          };
        } else {
          this.app.history.beginTransaction(project, '画布平移图层');
          const wm = getLayerWorldMatrix(project, comp, targetLayer, time);
          const pivotWorld = [wm[12], wm[13], wm[14]];
          this._drag = {
            kind: 'translateFree',
            layer: targetLayer,
            startComp: [cx, cy],
            pivotWorld,
            startHitWorld: targetLayer.threeD
              ? this.compPointToWorldOnPlane(comp, cx, cy, pivotWorld)
              : [cx, cy, 0],
            startLocalPos: [...evalLayerTransformValues(project, comp, targetLayer, time).position]
          };
        }
        this.canvas.setPointerCapture?.(e.pointerId);
      }
      this.app.requestRender(true);
    } else {
      // Clicked empty canvas -> clear selection
      if (!e.shiftKey) {
        this.app.selectLayers([]);
        this.app.requestRender(true);
      }
    }
  }

  _onPointerMove(e) {
    if (!this._drag) return;
    const project = this.app.project;
    const comp = this.app.getActiveComp();
    if (!comp) return;
    const time = this.app.currentTime;
    const [cx, cy] = this.clientToComp(e);
    const d = this._drag;
    const layer = d.layer;

    if (d.kind === 'cameraOrbit') {
      const dx = e.clientX - d.startClient[0];
      const dy = e.clientY - d.startClient[1];
      if (d.shiftPan) {
        const nextPos = [d.startLocalPos[0] - dx * 1.2, d.startLocalPos[1] - dy * 1.2, d.startLocalPos[2]];
        setPropValueAtTime(d.cam.transform.position, nextPos, time);
      } else {
        const rel = vec3Sub(d.startWorldEye, d.target);
        const radius = Math.max(80, Math.hypot(rel[0], rel[1], rel[2]));
        let yaw = Math.atan2(rel[0], -rel[2]) + dx * 0.0065;
        let pitch = clamp(Math.asin(clamp(-rel[1] / radius, -0.95, 0.95)) + dy * 0.0065, -1.25, 1.25);
        const newWorldEye = [
          d.target[0] + radius * Math.cos(pitch) * Math.sin(yaw),
          d.target[1] - radius * Math.sin(pitch),
          d.target[2] - radius * Math.cos(pitch) * Math.cos(yaw)
        ];
        let newLocal = newWorldEye;
        if (d.cam.parentId) {
          const pLayer = comp.layers.find((l) => l.id === d.cam.parentId);
          if (pLayer) {
            const invP = mat4Invert(getLayerWorldMatrix(project, comp, pLayer, time));
            newLocal = mat4TransformPoint(invP, newWorldEye);
          }
        }
        setPropValueAtTime(d.cam.transform.position, newLocal, time);
      }
      this.app.requestRender(false);
      return;
    }

    if (d.kind === 'drawShapePrimitive') {
      const w = Math.max(8, Math.abs(cx - d.startComp[0]) * 2);
      const h = Math.max(8, Math.abs(cy - d.startComp[1]) * 2);
      setPropValueAtTime(layer.shapeData.items[0].size, [w, h], time);
      this.app.requestRender(false);
      return;
    }

    if (d.kind === 'dragPin') {
      const localPt = this._compToLayerLocalXY(project, comp, layer, time, cx, cy);
      setPropValueAtTime(d.pin.position, [localPt[0], localPt[1]], time);
      this.app.requestRender(false);
      return;
    }

    if (d.kind === 'dragBezierVertex') {
      const localPt = this._compToLayerLocalXY(project, comp, layer, time, cx, cy);
      const shapeData = evaluateProp(d.pathItem.path, time, { project, comp, layer, propKey: 'shape.path' });
      const contour = shapeData.contours[d.contourIdx];
      if (contour) {
        if (d.part === 'vertex') {
          contour.vertices[d.vertIdx] = [localPt[0], localPt[1]];
        } else if (d.part === 'outTangent') {
          const v = contour.vertices[d.vertIdx];
          const ox = localPt[0] - v[0], oy = localPt[1] - v[1];
          contour.outTangents[d.vertIdx] = [ox, oy];
          if (!e.altKey) contour.inTangents[d.vertIdx] = [-ox, -oy];
        } else if (d.part === 'inTangent') {
          const v = contour.vertices[d.vertIdx];
          const ix = localPt[0] - v[0], iy = localPt[1] - v[1];
          contour.inTangents[d.vertIdx] = [ix, iy];
          if (!e.altKey) contour.outTangents[d.vertIdx] = [-ix, -iy];
        }
        setPropValueAtTime(d.pathItem.path, shapeData, time);
        this.app.requestRender(false);
      }
      return;
    }

    if (d.kind === 'moveAnchor') {
      const localPt = this._compToLayerLocalXY(project, comp, layer, time, cx, cy);
      moveLayerAnchorPreservingScreen(project, comp, layer, [localPt[0], localPt[1], d.startAnchor[2] || 0], time);
      this.app.requestRender(false);
      return;
    }

    // Parent-space aware translation (stays 100% responsive even under animated nested parents!)
    const parentWorld = layer.parentId
      ? getLayerWorldMatrix(project, comp, comp.layers.find((l) => l.id === layer.parentId), time)
      : mat4Identity();
    const invParent = mat4Invert(parentWorld);

    if (d.kind === 'translateFree' || d.kind === 'translateAxis') {
      let nextWorldPivot;
      if (layer.threeD) {
        const hitWorld = this.compPointToWorldOnPlane(comp, cx, cy, d.pivotWorld);
        let deltaW = vec3Sub(hitWorld, d.startHitWorld);
        if (d.kind === 'translateAxis') {
          const axis = d.axisVec; // unit world axis
          const projLen = deltaW[0] * axis[0] + deltaW[1] * axis[1] + deltaW[2] * axis[2];
          deltaW = vec3Scale(axis, projLen);
        }
        nextWorldPivot = vec3Add(d.pivotWorld, deltaW);
      } else {
        let dx = cx - d.startComp[0];
        let dy = cy - d.startComp[1];
        if (d.kind === 'translateAxis') {
          if (d.axisName === 'x') dy = 0;
          if (d.axisName === 'y') dx = 0;
        }
        nextWorldPivot = [d.pivotWorld[0] + dx, d.pivotWorld[1] + dy, 0];
      }
      const nextLocal = mat4TransformPoint(invParent, nextWorldPivot);
      setPropValueAtTime(layer.transform.position, layer.threeD ? nextLocal : [nextLocal[0], nextLocal[1], 0], time);
      this.app.requestRender(false);
      return;
    }

    if (d.kind === 'rotateLayer') {
      const a0 = Math.atan2(d.startComp[1] - d.centerScreen[1], d.startComp[0] - d.centerScreen[0]);
      const a1 = Math.atan2(cy - d.centerScreen[1], cx - d.centerScreen[0]);
      const deltaDeg = (a1 - a0) * RAD2DEG;
      setPropValueAtTime(layer.transform.rotationZ, d.startRotZ + deltaDeg, time);
      this.app.requestRender(false);
      return;
    }

    if (d.kind === 'scaleLayer') {
      const dist0 = Math.max(12, vec2Dist(d.startComp, d.centerScreen));
      const dist1 = Math.max(2, vec2Dist([cx, cy], d.centerScreen));
      const ratio = dist1 / dist0;
      const nextScale = [
        clamp(d.startScale[0] * ratio, 2, 1000),
        clamp(d.startScale[1] * ratio, 2, 1000),
        clamp(d.startScale[2] * (layer.threeD ? ratio : 1), 2, 1000)
      ];
      setPropValueAtTime(layer.transform.scale, nextScale, time);
      this.app.requestRender(false);
      return;
    }

    // Spatial Motion Path Keyframe & Spatial Bezier Tangent Handle editing directly on canvas!
    if (d.kind === 'spatialKf' || d.kind === 'spatialIn' || d.kind === 'spatialOut') {
      const kfObj = layer.transform.position.keyframes.find((k) => k.id === d.kfId);
      if (!kfObj) return;
      // Evaluate parent world at that keyframe's own timestamp so dragging on an animated parent's path is exact!
      const pWorldAtKf = layer.parentId
        ? getLayerWorldMatrix(project, comp, comp.layers.find((l) => l.id === layer.parentId), kfObj.time)
        : mat4Identity();
      const invPAtKf = mat4Invert(pWorldAtKf);
      const kfWorld = mat4TransformPoint(pWorldAtKf, kfObj.value);
      const targetWorld = layer.threeD
        ? this.compPointToWorldOnPlane(comp, cx, cy, kfWorld)
        : [cx, cy, 0];
      const targetLocal = mat4TransformPoint(invPAtKf, targetWorld);

      if (d.kind === 'spatialKf') {
        kfObj.value = layer.threeD ? targetLocal : [targetLocal[0], targetLocal[1], 0];
      } else if (d.kind === 'spatialOut') {
        const tan = vec3Sub(targetLocal, kfObj.value);
        kfObj.spatialOut = layer.threeD ? tan : [tan[0], tan[1], 0];
        if (e.altKey || d.breakTangent) kfObj.spatialContinuous = false;
        if (kfObj.spatialContinuous) {
          kfObj.spatialIn = [-kfObj.spatialOut[0], -kfObj.spatialOut[1], -(kfObj.spatialOut[2] || 0)];
        }
      } else if (d.kind === 'spatialIn') {
        const tan = vec3Sub(targetLocal, kfObj.value);
        kfObj.spatialIn = layer.threeD ? tan : [tan[0], tan[1], 0];
        if (e.altKey || d.breakTangent) kfObj.spatialContinuous = false;
        if (kfObj.spatialContinuous) {
          kfObj.spatialOut = [-kfObj.spatialIn[0], -kfObj.spatialIn[1], -(kfObj.spatialIn[2] || 0)];
        }
      }
      this.app.requestRender(false);
    }
  }

  _onPointerUp() {
    if (!this._drag) return;
    this._drag = null;
    this.app.history.commitTransaction(this.app.project);
    this.app.requestRender(true);
  }

  _compToLayerLocalXY(project, comp, layer, time, cx, cy) {
    const wm = getLayerWorldMatrix(project, comp, layer, time);
    const invW = mat4Invert(wm);
    if (!layer.threeD) {
      const lp = mat4TransformPoint(invW, [cx, cy, 0]);
      return [lp[0], lp[1]];
    }
    const insp = this.app.renderer.lastSceneInspection;
    const ray = unprojectCompRay(insp.invVPMatrix, cx, cy, comp.width, comp.height);
    const planeOrigin = [wm[12], wm[13], wm[14]];
    const planeNormal = vec3Norm([wm[8], wm[9], wm[10]]);
    const hitW = rayIntersectPlane(ray.origin, ray.dir, planeOrigin, planeNormal) ||
                 this.compPointToWorldOnPlane(comp, cx, cy, planeOrigin);
    const lp = mat4TransformPoint(invW, hitW);
    return [lp[0], lp[1]];
  }

  _hitTestPuppetPins(project, comp, layer, time, cx, cy) {
    for (const pin of layer.puppetPins || []) {
      const pos = evaluateProp(pin.position, time, { project, comp, layer, propKey: 'pin' });
      const sp = this.projectLayerPoint(project, comp, layer, [pos[0], pos[1], 0], time);
      if (sp && vec2Dist([cx, cy], sp) <= 13) return pin;
    }
    return null;
  }

  _hitTestShapeVertices(project, comp, layer, time, cx, cy) {
    const items = layer.shapeData?.items || [];
    for (const item of items) {
      if (item.type !== 'path' || item.enabled === false) continue;
      const sd = evaluateProp(item.path, time, { project, comp, layer, propKey: 'shape.path' });
      const contours = sd?.contours || [];
      for (let ci = 0; ci < contours.length; ci++) {
        const c = contours[ci];
        for (let vi = 0; vi < c.vertices.length; vi++) {
          const v = c.vertices[vi];
          const to = c.outTangents?.[vi] || [0, 0];
          const ti = c.inTangents?.[vi] || [0, 0];
          const spOut = this.projectLayerPoint(project, comp, layer, [v[0] + to[0], v[1] + to[1], 0], time);
          if (spOut && Math.hypot(to[0], to[1]) > 1 && vec2Dist([cx, cy], spOut) <= 10) {
            return { pathItem: item, contourIdx: ci, vertIdx: vi, part: 'outTangent' };
          }
          const spIn = this.projectLayerPoint(project, comp, layer, [v[0] + ti[0], v[1] + ti[1], 0], time);
          if (spIn && Math.hypot(ti[0], ti[1]) > 1 && vec2Dist([cx, cy], spIn) <= 10) {
            return { pathItem: item, contourIdx: ci, vertIdx: vi, part: 'inTangent' };
          }
          const spV = this.projectLayerPoint(project, comp, layer, [v[0], v[1], 0], time);
          if (spV && vec2Dist([cx, cy], spV) <= 11) {
            return { pathItem: item, contourIdx: ci, vertIdx: vi, part: 'vertex' };
          }
        }
      }
    }
    return null;
  }

  _hitTestLayerGizmos(project, comp, layer, time, cx, cy) {
    if (['audio', 'adjustment'].includes(layer.type)) return null;
    const wm = getLayerWorldMatrix(project, comp, layer, time);
    const tv = evalLayerTransformValues(project, comp, layer, time);
    const pivotWorld = mat4TransformPoint(wm, tv.anchor);
    const centerScreen = layer.threeD ? this.projectWorld(pivotWorld) : [pivotWorld[0], pivotWorld[1]];
    if (!centerScreen) return null;

    // 1. Check Spatial Motion Path Keyframes & Spatial Bezier Handles first
    if (this.overlays.motionPaths && layer.transform.position.animated) {
      const kfs = layer.transform.position.keyframes;
      for (const kfObj of kfs) {
        const pWorldAtKf = layer.parentId
          ? getLayerWorldMatrix(project, comp, comp.layers.find((l) => l.id === layer.parentId), kfObj.time)
          : mat4Identity();
        const kw = mat4TransformPoint(pWorldAtKf, kfObj.value);
        const ks = layer.threeD ? this.projectWorld(kw) : [kw[0], kw[1]];
        if (kfObj.spatialOut && Math.hypot(...kfObj.spatialOut) > 1.5) {
          const ow = mat4TransformPoint(pWorldAtKf, vec3Add(kfObj.value, kfObj.spatialOut));
          const os = layer.threeD ? this.projectWorld(ow) : [ow[0], ow[1]];
          if (os && vec2Dist([cx, cy], os) <= 10) {
            return { kind: 'spatialOut', kfId: kfObj.id, label: '编辑运动路径出切线' };
          }
        }
        if (kfObj.spatialIn && Math.hypot(...kfObj.spatialIn) > 1.5) {
          const iw = mat4TransformPoint(pWorldAtKf, vec3Add(kfObj.value, kfObj.spatialIn));
          const is = layer.threeD ? this.projectWorld(iw) : [iw[0], iw[1]];
          if (is && vec2Dist([cx, cy], is) <= 10) {
            return { kind: 'spatialIn', kfId: kfObj.id, label: '编辑运动路径入切线' };
          }
        }
        if (ks && vec2Dist([cx, cy], ks) <= 10) {
          return { kind: 'spatialKf', kfId: kfObj.id, label: '拖动运动路径关键帧' };
        }
      }
    }

    // 2. Check Puppet Pins even in Select tool
    const pinHit = this._hitTestPuppetPins(project, comp, layer, time, cx, cy);
    if (pinHit) {
      return { kind: 'dragPin', pin: pinHit, label: '拖动变形图钉' };
    }

    if (!this.overlays.gizmos) return null;

    // 3. Anchor handle in Anchor Tool ('anchor')
    if (this.app.activeTool === 'anchor' && vec2Dist([cx, cy], centerScreen) <= 16) {
      return { kind: 'moveAnchor', startAnchor: [...tv.anchor], label: '独立移动锚点' };
    }

    // 4. 3D / 2D Axis Translation Arrows (X red, Y green, Z blue)
    const axisLen = 78;
    const xEndW = vec3Add(pivotWorld, [axisLen, 0, 0]);
    const yEndW = vec3Add(pivotWorld, [0, axisLen, 0]);
    const xEndS = layer.threeD ? this.projectWorld(xEndW) : [pivotWorld[0] + axisLen, pivotWorld[1]];
    const yEndS = layer.threeD ? this.projectWorld(yEndW) : [pivotWorld[0], pivotWorld[1] + axisLen];

    if (xEndS && vec2Dist([cx, cy], xEndS) <= 14) {
      return {
        kind: 'translateAxis',
        axisName: 'x',
        axisVec: [1, 0, 0],
        pivotWorld,
        startHitWorld: layer.threeD ? this.compPointToWorldOnPlane(comp, cx, cy, pivotWorld) : [cx, cy, 0],
        label: '沿 X 轴平移'
      };
    }
    if (yEndS && vec2Dist([cx, cy], yEndS) <= 14) {
      return {
        kind: 'translateAxis',
        axisName: 'y',
        axisVec: [0, 1, 0],
        pivotWorld,
        startHitWorld: layer.threeD ? this.compPointToWorldOnPlane(comp, cx, cy, pivotWorld) : [cx, cy, 0],
        label: '沿 Y 轴平移'
      };
    }
    if (layer.threeD) {
      const zEndW = vec3Add(pivotWorld, [0, 0, -axisLen]);
      const zEndS = this.projectWorld(zEndW);
      if (zEndS && vec2Dist([cx, cy], zEndS) <= 14) {
        return {
          kind: 'translateAxis',
          axisName: 'z',
          axisVec: [0, 0, -1],
          pivotWorld,
          startHitWorld: this.compPointToWorldOnPlane(comp, cx, cy, pivotWorld, [1, 0, 0]),
          label: '沿 Z 轴平移'
        };
      }
    }

    // 5. Rotation knob (top stem) & Uniform Scale handle (corner box)
    const rotKnob = [centerScreen[0], centerScreen[1] - 96];
    if (vec2Dist([cx, cy], rotKnob) <= 13) {
      return {
        kind: 'rotateLayer',
        centerScreen,
        startRotZ: tv.rotation[2],
        label: '旋转图层'
      };
    }

    const scaleKnob = [centerScreen[0] + 68, centerScreen[1] - 68];
    if (vec2Dist([cx, cy], scaleKnob) <= 13) {
      return {
        kind: 'scaleLayer',
        centerScreen,
        startScale: [...tv.scale],
        label: '缩放图层'
      };
    }

    return null;
  }

  // Render all active viewport overlays cleanly onto the 2D gizmo canvas
  render() {
    const comp = this.app.getActiveComp();
    const project = this.app.project;
    if (!comp || !project) return;

    const w = comp.width, h = comp.height;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    const time = this.app.currentTime;
    const insp = this.app.renderer.lastSceneInspection;

    // 1. Optional Composition Reference Grid & Safe Frame
    if (this.overlays.grid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      const step = 80;
      for (let x = step; x < w; x += step) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let y = step; y < h; y += step) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.strokeRect(w * 0.1, h * 0.1, w * 0.8, h * 0.8);
      ctx.restore();
    }

    // 2. Empty Project Guidance State
    if (comp.layers.length === 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 1.5;
      const bw = 460, bh = 110;
      ctx.beginPath();
      ctx.roundRect((w - bw) * 0.5, (h - bh) * 0.5, bw, bh, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('当前合成尚无图层', w * 0.5, h * 0.5 - 12);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText('使用左侧「快速创建图层」或顶部绘图/文字工具开始创作', w * 0.5, h * 0.5 + 18);
      ctx.restore();
      return;
    }

    // 3. Optional 3D Deformed Triangulated Mesh Wireframe Overlay
    if (this.overlays.wireframe) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
      ctx.lineWidth = 0.85;
      for (const [, entry] of insp.layerMeshes.entries()) {
        const mesh = entry.mesh;
        if (!mesh || !mesh.indices.length) continue;
        const pos = mesh.positions;
        const idx = mesh.indices;
        const stride = idx.length > 4500 ? 6 : 3;
        ctx.beginPath();
        for (let t = 0; t < idx.length; t += stride) {
          const i0 = idx[t] * 3, i1 = idx[t + 1] * 3, i2 = idx[t + 2] * 3;
          const p0 = this.projectWorld(mat4TransformPoint(entry.worldMat, [pos[i0], pos[i0 + 1], pos[i0 + 2]]));
          const p1 = this.projectWorld(mat4TransformPoint(entry.worldMat, [pos[i1], pos[i1 + 1], pos[i1 + 2]]));
          const p2 = this.projectWorld(mat4TransformPoint(entry.worldMat, [pos[i2], pos[i2 + 1], pos[i2 + 2]]));
          if (p0 && p1 && p2) {
            ctx.moveTo(p0[0], p0[1]);
            ctx.lineTo(p1[0], p1[1]);
            ctx.lineTo(p2[0], p2[1]);
            ctx.lineTo(p0[0], p0[1]);
          }
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Spatial Field Influence Ranges (only when toggle ON & either a field/extrude/particle is selected or hovered)
    const selectedIds = this.app.selectedLayerIds;
    if (this.overlays.fields && selectedIds.length > 0) {
      ctx.save();
      for (const f of insp.spatialFields || []) {
        if (Math.abs(f.strength || 0) < 0.2 && !selectedIds.includes(f.id)) continue;
        const cs = this.projectWorld(f.center);
        const edgeS = this.projectWorld(vec3Add(f.center, [f.radius, 0, 0]));
        if (!cs || !edgeS) continue;
        const rPx = Math.max(12, vec2Dist(cs, edgeS));
        ctx.strokeStyle = 'rgba(167, 139, 250, 0.55)';
        ctx.setLineDash([6, 5]);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(cs[0], cs[1], rPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(167, 139, 250, 0.9)';
        ctx.font = '11px system-ui, sans-serif';
        ctx.fillText(`◈ ${f.name || f.fieldType} (R:${Math.round(f.radius)})`, cs[0] + 8, cs[1] - 8);
      }
      ctx.restore();
    }

    // 5. Light & Camera Helpers (when enabled & a light/camera or multi-object is selected, or subtle indicators)
    if (this.overlays.lightsCameras && selectedIds.length > 0) {
      for (const l of comp.layers) {
        if (!l.visible) continue;
        const isSel = selectedIds.includes(l.id);
        if (l.type === 'light' && (isSel || selectedIds.some((id) => comp.layers.find((x) => x.id === id)?.type === 'light'))) {
          const wm = getLayerWorldMatrix(project, comp, l, time);
          const ls = this.projectWorld([wm[12], wm[13], wm[14]]);
          if (ls) {
            ctx.save();
            ctx.strokeStyle = isSel ? '#fbbf24' : 'rgba(251, 191, 36, 0.55)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(ls[0], ls[1], 10, 0, Math.PI * 2);
            ctx.stroke();
            for (let k = 0; k < 8; k++) {
              const a = (k / 8) * Math.PI * 2;
              ctx.beginPath();
              ctx.moveTo(ls[0] + Math.cos(a) * 13, ls[1] + Math.sin(a) * 13);
              ctx.lineTo(ls[0] + Math.cos(a) * 19, ls[1] + Math.sin(a) * 19);
              ctx.stroke();
            }
            if (l.light.lightType === 'directional') {
              const tgt = evaluateProp(l.light.target, time, { project, comp, layer: l, propKey: 'light.target' });
              const ts = this.projectWorld(tgt);
              if (ts) {
                ctx.setLineDash([4, 4]);
                ctx.beginPath(); ctx.moveTo(ls[0], ls[1]); ctx.lineTo(ts[0], ts[1]); ctx.stroke();
              }
            }
            ctx.fillStyle = '#fde68a';
            ctx.font = '11px system-ui, sans-serif';
            ctx.fillText(`☀ ${l.name}`, ls[0] + 14, ls[1] + 4);
            ctx.restore();
          }
        } else if (l.type === 'camera' && isSel) {
          const tgt = evaluateProp(l.camera.target, time, { project, comp, layer: l, propKey: 'camera.target' });
          const ts = this.projectWorld(tgt);
          if (ts) {
            ctx.save();
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(ts[0], ts[1], 16, 0, Math.PI * 2);
            ctx.moveTo(ts[0] - 24, ts[1]); ctx.lineTo(ts[0] + 24, ts[1]);
            ctx.moveTo(ts[0], ts[1] - 24); ctx.lineTo(ts[0], ts[1] + 24);
            ctx.stroke();
            ctx.fillStyle = '#7dd3fc';
            ctx.font = '11px system-ui, sans-serif';
            ctx.fillText(`🎥 对焦目标 (${Math.round(evaluateProp(l.camera.focusDistance, time, { project, comp, layer: l }))}px)`, ts[0] + 18, ts[1] - 10);
            ctx.restore();
          }
        }
      }
    }

    if (selectedIds.length === 0) return;

    // 6. Selected Layer(s) Bounding Indicators, Motion Paths, Bezier Vertices, Puppet Pins & 3D Transform Axes
    const selectedLayers = comp.layers.filter((l) => selectedIds.includes(l.id));
    for (let sIdx = 0; sIdx < selectedLayers.length; sIdx++) {
      const layer = selectedLayers[sIdx];
      if (['audio'].includes(layer.type)) continue;
      const isPrimary = sIdx === 0;

      // Motion Path & Spatial Bezier Tangents
      if (isPrimary && this.overlays.motionPaths && layer.transform.position.animated && layer.transform.position.keyframes.length >= 2) {
        this._drawSpatialMotionPath(ctx, project, comp, layer);
      }

      // Shape Bezier Vertices & Tangents (in Pen tool or when Shape layer selected)
      if (isPrimary && layer.type === 'shape' && (this.app.activeTool === 'pen' || this.overlays.gizmos)) {
        this._drawShapeVerticesOverlay(ctx, project, comp, layer, time);
      }

      // Masks Overlay
      if (isPrimary && layer.masks?.length > 0 && this.overlays.gizmos) {
        this._drawMasksOverlay(ctx, project, comp, layer, time);
      }

      // Puppet Pins Overlay
      if (layer.puppetPins?.length > 0) {
        for (const pin of layer.puppetPins) {
          const pos = evaluateProp(pin.position, time, { project, comp, layer, propKey: 'pin' });
          const sp = this.projectLayerPoint(project, comp, layer, [pos[0], pos[1], 0], time);
          if (sp) {
            ctx.save();
            ctx.fillStyle = '#facc15';
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(sp[0], sp[1], 6.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // 3D/2D Selection Frame & Transform Handles
      if (this.overlays.gizmos && layer.type !== 'camera') {
        this._drawTransformGizmo(ctx, project, comp, layer, time, isPrimary, selectedLayers.length > 1);
      }
    }

    // Multi-select badge indicator
    if (selectedLayers.length > 1) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeStyle = '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(14, 14, 175, 28, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef3c7';
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillText(`已多选 ${selectedLayers.length} 个图层 (Ctrl+Shift+C 预合成)`, 24, 32);
      ctx.restore();
    }
  }

  _drawSpatialMotionPath(ctx, project, comp, layer) {
    const kfs = layer.transform.position.keyframes;
    ctx.save();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.6;

    // Sample motion path segments including parent world transform at each sample timestamp!
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < kfs.length - 1; i++) {
      const k0 = kfs[i], k1 = kfs[i + 1];
      const steps = 24;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const t = k0.time + (k1.time - k0.time) * u;
        const localPos = evaluateProp(layer.transform.position, t, { project, comp, layer, propKey: 'transform.position' });
        const pWorld = layer.parentId
          ? getLayerWorldMatrix(project, comp, comp.layers.find((l) => l.id === layer.parentId), t)
          : mat4Identity();
        const wp = mat4TransformPoint(pWorld, localPos);
        const sp = layer.threeD ? this.projectWorld(wp) : [wp[0], wp[1]];
        if (!sp) continue;
        if (!started) { ctx.moveTo(sp[0], sp[1]); started = true; }
        else ctx.lineTo(sp[0], sp[1]);
      }
    }
    ctx.stroke();

    // Draw frame tick dots along path (shows actual speed distribution visually!)
    ctx.fillStyle = 'rgba(251, 191, 36, 0.75)';
    const t0 = kfs[0].time, t1 = kfs[kfs.length - 1].time;
    const stepDt = Math.max(1 / 15, (t1 - t0) / 60);
    for (let t = t0; t <= t1; t += stepDt) {
      const localPos = evaluateProp(layer.transform.position, t, { project, comp, layer, propKey: 'transform.position' });
      const pWorld = layer.parentId
        ? getLayerWorldMatrix(project, comp, comp.layers.find((l) => l.id === layer.parentId), t)
        : mat4Identity();
      const wp = mat4TransformPoint(pWorld, localPos);
      const sp = layer.threeD ? this.projectWorld(wp) : [wp[0], wp[1]];
      if (sp) {
        ctx.fillRect(sp[0] - 1.5, sp[1] - 1.5, 3, 3);
      }
    }

    // Draw keyframe squares & spatial Bezier handles
    for (const k of kfs) {
      const pWorld = layer.parentId
        ? getLayerWorldMatrix(project, comp, comp.layers.find((l) => l.id === layer.parentId), k.time)
        : mat4Identity();
      const kw = mat4TransformPoint(pWorld, k.value);
      const ks = layer.threeD ? this.projectWorld(kw) : [kw[0], kw[1]];
      if (!ks) continue;

      if (k.spatialOut && Math.hypot(...k.spatialOut) > 1.5) {
        const ow = mat4TransformPoint(pWorld, vec3Add(k.value, k.spatialOut));
        const os = layer.threeD ? this.projectWorld(ow) : [ow[0], ow[1]];
        if (os) {
          ctx.strokeStyle = '#38bdf8';
          ctx.beginPath(); ctx.moveTo(ks[0], ks[1]); ctx.lineTo(os[0], os[1]); ctx.stroke();
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath(); ctx.arc(os[0], os[1], 4.5, 0, Math.PI * 2); ctx.fill();
        }
      }
      if (k.spatialIn && Math.hypot(...k.spatialIn) > 1.5) {
        const iw = mat4TransformPoint(pWorld, vec3Add(k.value, k.spatialIn));
        const is = layer.threeD ? this.projectWorld(iw) : [iw[0], iw[1]];
        if (is) {
          ctx.strokeStyle = '#34d399';
          ctx.beginPath(); ctx.moveTo(ks[0], ks[1]); ctx.lineTo(is[0], is[1]); ctx.stroke();
          ctx.fillStyle = '#34d399';
          ctx.beginPath(); ctx.arc(is[0], is[1], 4.5, 0, Math.PI * 2); ctx.fill();
        }
      }

      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.fillRect(ks[0] - 5, ks[1] - 5, 10, 10);
      ctx.strokeRect(ks[0] - 5, ks[1] - 5, 10, 10);
    }
    void evalSpatialBezier3D;
    ctx.restore();
  }

  _drawShapeVerticesOverlay(ctx, project, comp, layer, time) {
    const items = layer.shapeData?.items || [];
    ctx.save();
    for (const it of items) {
      if (it.type !== 'path' || it.enabled === false) continue;
      const sd = evaluateProp(it.path, time, { project, comp, layer, propKey: 'shape.path' });
      for (const c of sd?.contours || []) {
        for (let vi = 0; vi < c.vertices.length; vi++) {
          const v = c.vertices[vi];
          const vs = this.projectLayerPoint(project, comp, layer, [v[0], v[1], 0], time);
          if (!vs) continue;
          const to = c.outTangents?.[vi] || [0, 0];
          const ti = c.inTangents?.[vi] || [0, 0];
          if (Math.hypot(to[0], to[1]) > 1) {
            const os = this.projectLayerPoint(project, comp, layer, [v[0] + to[0], v[1] + to[1], 0], time);
            if (os) {
              ctx.strokeStyle = '#38bdf8';
              ctx.beginPath(); ctx.moveTo(vs[0], vs[1]); ctx.lineTo(os[0], os[1]); ctx.stroke();
              ctx.fillStyle = '#38bdf8';
              ctx.beginPath(); ctx.arc(os[0], os[1], 3.5, 0, Math.PI * 2); ctx.fill();
            }
          }
          if (Math.hypot(ti[0], ti[1]) > 1) {
            const is = this.projectLayerPoint(project, comp, layer, [v[0] + ti[0], v[1] + ti[1], 0], time);
            if (is) {
              ctx.strokeStyle = '#38bdf8';
              ctx.beginPath(); ctx.moveTo(vs[0], vs[1]); ctx.lineTo(is[0], is[1]); ctx.stroke();
              ctx.fillStyle = '#38bdf8';
              ctx.beginPath(); ctx.arc(is[0], is[1], 3.5, 0, Math.PI * 2); ctx.fill();
            }
          }
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#0284c7';
          ctx.lineWidth = 1.5;
          ctx.fillRect(vs[0] - 4, vs[1] - 4, 8, 8);
          ctx.strokeRect(vs[0] - 4, vs[1] - 4, 8, 8);
        }
      }
    }
    ctx.restore();
  }

  _drawMasksOverlay(ctx, project, comp, layer, time) {
    ctx.save();
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([5, 4]);
    for (const m of layer.masks) {
      if (m.enabled === false) continue;
      const pos = evaluateProp(m.position, time, { project, comp, layer, propKey: 'mask.pos' });
      const sz = evaluateProp(m.size, time, { project, comp, layer, propKey: 'mask.size' });
      const c = m.shapeType === 'ellipse'
        ? createEllipseContour(pos[0], pos[1], sz[0] * 0.5, sz[1] * 0.5)
        : createRectContour(pos[0], pos[1], sz[0], sz[1]);
      ctx.beginPath();
      c.vertices.forEach((v, idx) => {
        if (idx === 0) ctx.moveTo(v[0], v[1]);
        else ctx.lineTo(v[0], v[1]);
      });
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawTransformGizmo(ctx, project, comp, layer, time, isPrimary, isMulti) {
    const wm = getLayerWorldMatrix(project, comp, layer, time);
    const tv = evalLayerTransformValues(project, comp, layer, time);
    const pivotWorld = mat4TransformPoint(wm, tv.anchor);
    const cs = layer.threeD ? this.projectWorld(pivotWorld) : [pivotWorld[0], pivotWorld[1]];
    if (!cs) return;

    ctx.save();
    // Draw projected 3D Mesh AABB or 2D Selection Box
    const meshEntry = this.app.renderer.lastSceneInspection.layerMeshes.get(layer.id);
    if (meshEntry?.mesh?.bounds) {
      const b = meshEntry.mesh.bounds;
      const corners = [
        [b.min[0], b.min[1], b.min[2]], [b.max[0], b.min[1], b.min[2]],
        [b.max[0], b.max[1], b.min[2]], [b.min[0], b.max[1], b.min[2]],
        [b.min[0], b.min[1], b.max[2]], [b.max[0], b.min[1], b.max[2]],
        [b.max[0], b.max[1], b.max[2]], [b.min[0], b.max[1], b.max[2]]
      ];
      let minSX = Infinity, minSY = Infinity, maxSX = -Infinity, maxSY = -Infinity;
      for (const c of corners) {
        const sp = this.projectWorld(mat4TransformPoint(wm, c));
        if (sp) {
          minSX = Math.min(minSX, sp[0]); minSY = Math.min(minSY, sp[1]);
          maxSX = Math.max(maxSX, sp[0]); maxSY = Math.max(maxSY, sp[1]);
        }
      }
      if (Number.isFinite(minSX)) {
        ctx.strokeStyle = isMulti ? 'rgba(245, 158, 11, 0.7)' : 'rgba(56, 189, 248, 0.65)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(minSX - 4, minSY - 4, maxSX - minSX + 8, maxSY - minSY + 8);
      }
    } else {
      ctx.strokeStyle = isMulti ? 'rgba(245, 158, 11, 0.7)' : 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(cs[0] - 65, cs[1] - 65, 130, 130);
    }

    if (!isPrimary) {
      ctx.restore();
      return;
    }

    // Draw 3D / 2D XYZ Translation Axes
    const axisLen = 78;
    const drawArrow = (endScreen, color, label) => {
      if (!endScreen) return;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cs[0], cs[1]);
      ctx.lineTo(endScreen[0], endScreen[1]);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(endScreen[0], endScreen[1], 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = 'bold 11px monospace';
      ctx.fillText(label, endScreen[0] + 7, endScreen[1] + 4);
    };

    const xEnd = layer.threeD ? this.projectWorld(vec3Add(pivotWorld, [axisLen, 0, 0])) : [cs[0] + axisLen, cs[1]];
    const yEnd = layer.threeD ? this.projectWorld(vec3Add(pivotWorld, [0, axisLen, 0])) : [cs[0], cs[1] + axisLen];
    drawArrow(xEnd, '#fb7185', 'X');
    drawArrow(yEnd, '#34d399', 'Y');
    if (layer.threeD) {
      const zEnd = this.projectWorld(vec3Add(pivotWorld, [0, 0, -axisLen]));
      drawArrow(zEnd, '#38bdf8', 'Z');
    }

    // Rotation Stem & Scale Handle
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cs[0], cs[1]);
    ctx.lineTo(cs[0], cs[1] - 96);
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(cs[0], cs[1] - 96, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0ea5e9';
    ctx.fillRect(cs[0] + 63, cs[1] - 73, 10, 10);
    ctx.strokeRect(cs[0] + 63, cs[1] - 73, 10, 10);

    // Anchor Point Crosshair (⊕)
    ctx.strokeStyle = this.app.activeTool === 'anchor' ? '#facc15' : '#f8fafc';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cs[0], cs[1], 7, 0, Math.PI * 2);
    ctx.moveTo(cs[0] - 11, cs[1]); ctx.lineTo(cs[0] + 11, cs[1]);
    ctx.moveTo(cs[0], cs[1] - 11); ctx.lineTo(cs[0], cs[1] + 11);
    ctx.stroke();

    ctx.restore();
  }
}
