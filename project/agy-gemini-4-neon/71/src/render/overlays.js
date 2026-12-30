// Interactive 2D/3D Viewport Overlay Canvas & Direct Manipulation Controller:
// - Uses exact same camera VP matrix as WebGL 2 renderer
// - Draws toggleable viewport guides (3D grid, field cages, lights, camera, selection gizmos,
//   spatial motion paths with tangent handles, bezier shape vertices, puppet pins)
// - Handles direct mouse dragging: Translate (2D/3D), Rotate, Scale, Pan-Behind Anchor,
//   Spatial Motion Path Keyframes & Tangents, Bezier Path Nodes/Handles, Puppet Pins,
//   and exact GPU Object-ID click picking (including multi-select with Shift)

import {
  clamp, m4TransformVec4, m4TransformPoint, m4Invert, m4TransformDir, v3Sub, v3Norm
} from '../core/math.js';
import {
  evalSpatialCubicRaw, hasSpatialCurve, setPropValueAtTime, cloneVal
} from '../core/animation.js';
import { evaluateProperty } from '../core/expressions.js';
import {
  evalLayerWorldMatrix, moveAnchorPreservingPosition, createPuppetPin, createShapeItem
} from '../core/project.js';
import { extractLayerContours2D, evaluateShapePathProp } from '../geometry/nodes.js';
import { computeContoursBounds } from '../geometry/bezier.js';

export class ViewportOverlay {
  constructor(overlayCanvas, app) {
    this.canvas = overlayCanvas;
    this.ctx = overlayCanvas.getContext('2d');
    this.app = app;
    this.dragState = null;
    this.hitTargets = []; // populated each draw for crisp handle hit-testing
    this._bindEvents();
  }

  // Project a 3D world point (in comp space) to overlay canvas pixel coords [sx, sy, depthW, visible]
  projectWorld(pt, cam, W, H, is3D = true) {
    if (!is3D || !cam) {
      const sx = (pt[0] / (cam?.width || 1280)) * W;
      const sy = (pt[1] / (cam?.height || 720)) * H;
      return [sx, sy, 1, true];
    }
    const c = m4TransformVec4(cam.vp, pt[0], pt[1], pt[2] || 0, 1);
    if (c[3] <= 1e-3) return [-9999, -9999, c[3], false];
    const ndcX = c[0] / c[3];
    const ndcY = c[1] / c[3];
    return [(ndcX * 0.5 + 0.5) * W, (0.5 - ndcY * 0.5) * H, c[3], true];
  }

  draw(comp, t, cam) {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    this.hitTargets = [];

    if (!comp || !cam) return;
    if (this.app.exportMode) return; // keep export clean & focused on artwork!

    const showGuides = this.app.showGuides;
    const selectedIds = this.app.selectedLayerIds;
    const activeTool = this.app.activeTool;

    // 1. Empty composition helpful guide
    if (comp.layers.length === 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,155,70,0.22)';
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(W * 0.12, H * 0.14, W * 0.76, H * 0.72);
      ctx.fillStyle = 'rgba(235,238,245,0.62)';
      ctx.font = '500 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('空合成 · 点击上方工具栏创建形状、文字、三维实体、粒子或空间场', W * 0.5, H * 0.5);
      ctx.restore();
      return;
    }

    // 2. Toggleable 3D Reference Grid, Spatial Fields, Lights & Camera indicators
    if (showGuides) {
      this._draw3DReferenceGrid(ctx, comp, cam, W, H);

      for (const layer of comp.layers) {
        if (!layer.visible || t < layer.inPoint || t > layer.outPoint) continue;
        const isSel = selectedIds.has(layer.id);
        if (layer.type === 'field') {
          this._drawFieldGuide(ctx, comp, layer, t, cam, W, H, isSel);
        } else if (layer.type === 'light') {
          this._drawLightGuide(ctx, comp, layer, t, cam, W, H, isSel);
        } else if (layer.type === 'camera' && isSel) {
          this._drawCameraGuide(ctx, comp, layer, t, cam, W, H);
        }
      }
    }

    // 3. Selected Layers: Selection Boxes, 3D/2D Gizmos, Motion Paths, Bezier Vertices & Puppet Pins
    const selLayers = comp.layers.filter(l => selectedIds.has(l.id) && l.visible && t >= l.inPoint && t <= l.outPoint);
    if (selLayers.length > 0 && showGuides) {
      let multiMinX = Infinity, multiMinY = Infinity, multiMaxX = -Infinity, multiMaxY = -Infinity;

      for (const layer of selLayers) {
        const wInfo = evalLayerWorldMatrix(comp, layer, t);
        const originW = [wInfo.worldMatrix[12], wInfo.worldMatrix[13], wInfo.worldMatrix[14]];
        const [ox, oy, ow, vis] = this.projectWorld(originW, cam, W, H, layer.is3D);

        if (vis) {
          if (ox < multiMinX) multiMinX = ox;
          if (oy < multiMinY) multiMinY = oy;
          if (ox > multiMaxX) multiMaxX = ox;
          if (oy > multiMaxY) multiMaxY = oy;
        }

        // Spatial Motion Path (if position has >= 2 keyframes)
        if (layer.transform.position?.animated && layer.transform.position.keyframes.length >= 2) {
          this._drawMotionPath(ctx, comp, layer, wInfo, t, cam, W, H);
        }

        // Direct Bezier Shape Editing handles (when pen tool active or single shape selected)
        if (layer.type === 'shape' && selLayers.length === 1 && (activeTool === 'pen' || layer.shape?.items?.length)) {
          if (activeTool === 'pen') {
            this._drawShapeBezierHandles(ctx, comp, layer, wInfo, t, cam, W, H);
          }
        }

        // Puppet Pins overlay
        if ((layer.type === 'shape' || layer.type === 'text') && (activeTool === 'puppet' || (layer[layer.type]?.puppetEnabled && layer[layer.type]?.puppetPins?.length))) {
          this._drawPuppetPins(ctx, comp, layer, wInfo, t, cam, W, H);
        }

        // Transform Gizmo (for single primary selection)
        if (selLayers.length === 1 && vis && layer.type !== 'adjustment' && layer.type !== 'audio') {
          this._drawTransformGizmo(ctx, comp, layer, wInfo, cam, W, H, activeTool);
        }
      }

      // Multi-select badge & envelope
      if (selLayers.length > 1 && Number.isFinite(multiMinX)) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 169, 77, 0.85)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(multiMinX - 24, multiMinY - 24, Math.max(48, multiMaxX - multiMinX + 48), Math.max(48, multiMaxY - multiMinY + 48));
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255, 146, 43, 0.9)';
        ctx.fillRect(multiMinX - 24, multiMinY - 44, 110, 18);
        ctx.fillStyle = '#0e1116';
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.fillText(`已多选 ${selLayers.length} 个图层`, multiMinX - 18, multiMinY - 31);
        ctx.restore();
      }
    }
  }

  _draw3DReferenceGrid(ctx, comp, cam, W, H) {
    const cx = comp.width * 0.5;
    const floorY = comp.height * 0.5 + 165;
    const span = 520;
    const step = 130;
    ctx.save();
    ctx.strokeStyle = 'rgba(130, 155, 190, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -span; x <= span; x += step) {
      const a = this.projectWorld([cx + x, floorY, -span * 0.6], cam, W, H, true);
      const b = this.projectWorld([cx + x, floorY, span * 0.6], cam, W, H, true);
      if (a[3] && b[3]) { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
    }
    for (let z = -span * 0.6; z <= span * 0.6; z += step) {
      const a = this.projectWorld([cx - span, floorY, z], cam, W, H, true);
      const b = this.projectWorld([cx + span, floorY, z], cam, W, H, true);
      if (a[3] && b[3]) { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
    }
    ctx.stroke();
    ctx.restore();
  }

  _drawFieldGuide(ctx, comp, layer, t, cam, W, H, isSel) {
    const wInfo = evalLayerWorldMatrix(comp, layer, t);
    const pos = [wInfo.worldMatrix[12], wInfo.worldMatrix[13], wInfo.worldMatrix[14]];
    const radius = evaluateProperty(comp, layer, layer.field.radius, 'field.radius', t);
    const str = evaluateProperty(comp, layer, layer.field.strength, 'field.strength', t);
    const center = this.projectWorld(pos, cam, W, H, true);
    if (!center[3]) return;

    ctx.save();
    ctx.strokeStyle = isSel ? 'rgba(56, 217, 169, 0.92)' : 'rgba(56, 217, 169, 0.32)';
    ctx.lineWidth = isSel ? 1.6 : 1;
    ctx.setLineDash([4, 4]);
    // Draw 3 orthogonal equatorial rings in 3D space
    const drawRing = (fn) => {
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        const p = this.projectWorld(fn(a), cam, W, H, true);
        if (!p[3]) continue;
        if (!started) { ctx.moveTo(p[0], p[1]); started = true; } else ctx.lineTo(p[0], p[1]);
      }
      ctx.stroke();
    };
    drawRing(a => [pos[0] + Math.cos(a) * radius, pos[1] + Math.sin(a) * radius, pos[2]]);
    drawRing(a => [pos[0] + Math.cos(a) * radius, pos[1], pos[2] + Math.sin(a) * radius]);
    if (isSel) {
      drawRing(a => [pos[0], pos[1] + Math.cos(a) * radius, pos[2] + Math.sin(a) * radius]);
    }
    ctx.setLineDash([]);
    ctx.fillStyle = isSel ? '#38d9a9' : 'rgba(56, 217, 169, 0.72)';
    ctx.beginPath();
    ctx.arc(center[0], center[1], isSel ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '500 10px system-ui, sans-serif';
    ctx.fillText(`${layer.name} (${str.toFixed(0)})`, center[0] + 8, center[1] - 6);
    ctx.restore();
  }

  _drawLightGuide(ctx, comp, layer, t, cam, W, H, isSel) {
    const wInfo = evalLayerWorldMatrix(comp, layer, t);
    const pos = [wInfo.worldMatrix[12], wInfo.worldMatrix[13], wInfo.worldMatrix[14]];
    const p = this.projectWorld(pos, cam, W, H, true);
    if (!p[3]) return;
    ctx.save();
    ctx.strokeStyle = isSel ? '#ffe066' : 'rgba(255, 224, 102, 0.45)';
    ctx.fillStyle = isSel ? '#ffe066' : 'rgba(255, 224, 102, 0.65)';
    ctx.lineWidth = isSel ? 1.5 : 1;
    ctx.beginPath();
    ctx.arc(p[0], p[1], isSel ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(p[0] + Math.cos(a) * 8, p[1] + Math.sin(a) * 8);
      ctx.lineTo(p[0] + Math.cos(a) * 13, p[1] + Math.sin(a) * 13);
      ctx.stroke();
    }
    if (layer.light.lightType === 'directional') {
      const tgt = evaluateProperty(comp, layer, layer.light.target, 'light.target', t);
      const tp = this.projectWorld(tgt, cam, W, H, true);
      if (tp[3]) {
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(p[0], p[1]);
        ctx.lineTo(tp[0], tp[1]);
        ctx.stroke();
      }
    }
    if (isSel) {
      ctx.font = '500 10px system-ui, sans-serif';
      ctx.fillText(layer.name, p[0] + 15, p[1] + 3);
    }
    ctx.restore();
  }

  _drawCameraGuide(ctx, comp, layer, t, cam, W, H) {
    const tgt = evaluateProperty(comp, layer, layer.camera.target, 'camera.target', t);
    const tp = this.projectWorld(tgt, cam, W, H, true);
    if (!tp[3]) return;
    ctx.save();
    ctx.strokeStyle = '#cc5de8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(tp[0] - 9, tp[1]); ctx.lineTo(tp[0] + 9, tp[1]);
    ctx.moveTo(tp[0], tp[1] - 9); ctx.lineTo(tp[0], tp[1] + 9);
    ctx.arc(tp[0], tp[1], 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#e599f7';
    ctx.font = '500 10px system-ui, sans-serif';
    ctx.fillText(`${layer.name} 焦点`, tp[0] + 10, tp[1] - 6);
    ctx.restore();
  }

  _drawTransformGizmo(ctx, comp, layer, wInfo, cam, W, H, tool) {
    const wm = wInfo.worldMatrix;
    const origin = [wm[12], wm[13], wm[14]];
    const o2 = this.projectWorld(origin, cam, W, H, layer.is3D);
    if (!o2[3]) return;

    ctx.save();
    // Draw projected bounding box corners for shapes/text/geo3d
    if (layer.type === 'shape' || layer.type === 'text') {
      const contours = extractLayerContours2D(comp, layer, this.app.currentTime, this.app.renderer.getLastNodeResults());
      if (contours.length > 0) {
        const b = computeContoursBounds(contours);
        const corners = [
          [b.minX, b.minY, 0], [b.maxX, b.minY, 0], [b.maxX, b.maxY, 0], [b.minX, b.maxY, 0]
        ].map(c => this.projectWorld(m4TransformPoint(wm, c), cam, W, H, layer.is3D));
        if (corners.every(c => c[3])) {
          ctx.strokeStyle = 'rgba(255, 169, 77, 0.78)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(corners[0][0], corners[0][1]);
          for (let i = 1; i < 4; i++) ctx.lineTo(corners[i][0], corners[i][1]);
          ctx.closePath();
          ctx.stroke();
          // Corner scale handles
          for (let i = 0; i < 4; i++) {
            ctx.fillStyle = '#ff922b';
            ctx.fillRect(corners[i][0] - 4, corners[i][1] - 4, 8, 8);
            this.hitTargets.push({ kind: 'scale', layerId: layer.id, x: corners[i][0], y: corners[i][1], r: 9 });
          }
        }
      }
    }

    // Draw 3D / 2D Axis Gizmo matching current transform orientation
    const axisLen = layer.is3D ? 95 : 80;
    const drawAxis = (dirLocal, color, label, axisKey) => {
      const tipW = m4TransformPoint(wm, [dirLocal[0] * axisLen, dirLocal[1] * axisLen, dirLocal[2] * axisLen]);
      const t2 = this.projectWorld(tipW, cam, W, H, layer.is3D);
      if (!t2[3]) return;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(o2[0], o2[1]);
      ctx.lineTo(t2[0], t2[1]);
      ctx.stroke();

      // Arrowhead
      const ang = Math.atan2(t2[1] - o2[1], t2[0] - o2[0]);
      ctx.beginPath();
      ctx.moveTo(t2[0], t2[1]);
      ctx.lineTo(t2[0] - Math.cos(ang - 0.4) * 10, t2[1] - Math.sin(ang - 0.4) * 10);
      ctx.lineTo(t2[0] - Math.cos(ang + 0.4) * 10, t2[1] - Math.sin(ang + 0.4) * 10);
      ctx.closePath();
      ctx.fill();
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillText(label, t2[0] + 6, t2[1] + 4);
      this.hitTargets.push({ kind: 'axis', axis: axisKey, layerId: layer.id, x: t2[0], y: t2[1], r: 14 });
    };

    if (tool === 'rotate') {
      // Rotation ring
      ctx.strokeStyle = 'rgba(77, 171, 247, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(o2[0], o2[1], 56, 0, Math.PI * 2);
      ctx.stroke();
      this.hitTargets.push({ kind: 'rotate', layerId: layer.id, x: o2[0], y: o2[1] - 56, r: 14 });
      ctx.fillStyle = '#4dabf7';
      ctx.beginPath();
      ctx.arc(o2[0], o2[1] - 56, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (tool === 'anchor') {
      // Anchor Pan-Behind Crosshair
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(o2[0], o2[1], 11, 0, Math.PI * 2);
      ctx.moveTo(o2[0] - 18, o2[1]); ctx.lineTo(o2[0] + 18, o2[1]);
      ctx.moveTo(o2[0], o2[1] - 18); ctx.lineTo(o2[0], o2[1] + 18);
      ctx.stroke();
      this.hitTargets.push({ kind: 'anchor', layerId: layer.id, x: o2[0], y: o2[1], r: 16 });
    } else {
      drawAxis([1, 0, 0], '#ff5c5c', 'X', 'x');
      drawAxis([0, 1, 0], '#51cf66', 'Y', 'y');
      if (layer.is3D) drawAxis([0, 0, 1], '#4dabf7', 'Z', 'z');
      // Center free-move handle
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ff922b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(o2[0], o2[1], 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      this.hitTargets.push({ kind: 'move', layerId: layer.id, x: o2[0], y: o2[1], r: 12 });
    }
    ctx.restore();
  }

  _drawMotionPath(ctx, comp, layer, wInfo, t, cam, W, H) {
    const kfs = layer.transform.position.keyframes;
    const parentM = wInfo.parentWorldMatrix || null;
    const toWorld = (p) => parentM ? m4TransformPoint(parentM, [p[0] || 0, p[1] || 0, p[2] || 0]) : [p[0] || 0, p[1] || 0, p[2] || 0];

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 190, 92, 0.78)';
    ctx.lineWidth = 1.5;

    for (let i = 0; i < kfs.length - 1; i++) {
      const k0 = kfs[i], k1 = kfs[i + 1];
      ctx.beginPath();
      const steps = 28;
      let started = false;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const localP = hasSpatialCurve(k0, k1)
          ? evalSpatialCubicRaw(k0.value, k0.outTangent, k1.inTangent, k1.value, u)
          : k0.value.map((v, d) => v + ((k1.value[d] ?? v) - v) * u);
        const sp = this.projectWorld(toWorld(localP), cam, W, H, layer.is3D);
        if (!sp[3]) continue;
        if (!started) { ctx.moveTo(sp[0], sp[1]); started = true; } else ctx.lineTo(sp[0], sp[1]);
        // Velocity dots along curve
        if (s > 0 && s < steps && s % 4 === 0) {
          ctx.fillStyle = 'rgba(255, 210, 130, 0.65)';
          ctx.fillRect(sp[0] - 1.5, sp[1] - 1.5, 3, 3);
        }
      }
      ctx.stroke();
    }

    // Draw keyframe anchor diamonds & spatial tangent handles
    for (let i = 0; i < kfs.length; i++) {
      const kf = kfs[i];
      const kw = toWorld(kf.value);
      const sp = this.projectWorld(kw, cam, W, H, layer.is3D);
      if (!sp[3]) continue;

      // Out & In spatial tangent handles
      const drawTan = (tanVec, tanKind) => {
        if (!tanVec) return;
        const tw = toWorld([kf.value[0] + (tanVec[0] || 0), kf.value[1] + (tanVec[1] || 0), (kf.value[2] || 0) + (tanVec[2] || 0)]);
        const tp = this.projectWorld(tw, cam, W, H, layer.is3D);
        if (!tp[3]) return;
        ctx.strokeStyle = 'rgba(116, 192, 252, 0.85)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sp[0], sp[1]);
        ctx.lineTo(tp[0], tp[1]);
        ctx.stroke();
        ctx.fillStyle = '#74c0fc';
        ctx.beginPath();
        ctx.arc(tp[0], tp[1], 4, 0, Math.PI * 2);
        ctx.fill();
        this.hitTargets.push({ kind: 'spatialTangent', tanKind, kfIndex: i, layerId: layer.id, x: tp[0], y: tp[1], r: 9 });
      };
      drawTan(kf.inTangent, 'inTangent');
      drawTan(kf.outTangent, 'outTangent');

      ctx.fillStyle = Math.abs(kf.t - t) < 0.04 ? '#fff3bf' : '#ff922b';
      ctx.beginPath();
      ctx.moveTo(sp[0], sp[1] - 5);
      ctx.lineTo(sp[0] + 5, sp[1]);
      ctx.lineTo(sp[0], sp[1] + 5);
      ctx.lineTo(sp[0] - 5, sp[1]);
      ctx.closePath();
      ctx.fill();
      this.hitTargets.push({ kind: 'spatialKf', kfIndex: i, layerId: layer.id, x: sp[0], y: sp[1], r: 9 });
    }
    ctx.restore();
  }

  _drawShapeBezierHandles(ctx, comp, layer, wInfo, t, cam, W, H) {
    const items = layer.shape?.items || [];
    ctx.save();
    for (let ii = 0; ii < items.length; ii++) {
      const item = items[ii];
      const pathVal = evaluateShapePathProp(comp, layer, item.path, `shape.${item.id}.path`, t);
      const verts = pathVal.vertices || [];
      for (let vi = 0; vi < verts.length; vi++) {
        const v = verts[vi];
        const wp = m4TransformPoint(wInfo.worldMatrix, [v.p[0], v.p[1], 0]);
        const sp = this.projectWorld(wp, cam, W, H, layer.is3D);
        if (!sp[3]) continue;

        for (const hKey of ['inT', 'outT']) {
          const h = v[hKey] || [0, 0];
          const hw = m4TransformPoint(wInfo.worldMatrix, [v.p[0] + h[0], v.p[1] + h[1], 0]);
          const hp = this.projectWorld(hw, cam, W, H, layer.is3D);
          if (hp[3] && Math.hypot(hp[0] - sp[0], hp[1] - sp[1]) > 2) {
            ctx.strokeStyle = 'rgba(77, 171, 247, 0.85)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(sp[0], sp[1]);
            ctx.lineTo(hp[0], hp[1]);
            ctx.stroke();
            ctx.fillStyle = '#4dabf7';
            ctx.beginPath();
            ctx.arc(hp[0], hp[1], 3.5, 0, Math.PI * 2);
            ctx.fill();
            this.hitTargets.push({ kind: 'bezierHandle', itemIdx: ii, vertIdx: vi, hKey, layerId: layer.id, x: hp[0], y: hp[1], r: 8 });
          }
        }

        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#ff922b';
        ctx.lineWidth = 1.6;
        ctx.fillRect(sp[0] - 4, sp[1] - 4, 8, 8);
        ctx.strokeRect(sp[0] - 4, sp[1] - 4, 8, 8);
        this.hitTargets.push({ kind: 'bezierVert', itemIdx: ii, vertIdx: vi, layerId: layer.id, x: sp[0], y: sp[1], r: 9 });
      }
    }
    ctx.restore();
  }

  _drawPuppetPins(ctx, comp, layer, wInfo, t, cam, W, H) {
    const cfg = layer.type === 'shape' ? layer.shape : layer.text;
    const pins = cfg?.puppetPins || [];
    ctx.save();
    for (let i = 0; i < pins.length; i++) {
      const pin = pins[i];
      const pos = evaluateProperty(comp, layer, pin.position, `puppet.${pin.id}.position`, t);
      const wp = m4TransformPoint(wInfo.worldMatrix, [pos[0], pos[1], 0]);
      const sp = this.projectWorld(wp, cam, W, H, layer.is3D);
      if (!sp[3]) continue;
      ctx.fillStyle = '#ffd43b';
      ctx.strokeStyle = '#181b20';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sp[0], sp[1], 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff3bf';
      ctx.font = '600 10px system-ui, sans-serif';
      ctx.fillText(pin.name, sp[0] + 9, sp[1] + 3);
      this.hitTargets.push({ kind: 'puppetPin', pinIdx: i, layerId: layer.id, x: sp[0], y: sp[1], r: 11 });
    }
    ctx.restore();
  }

  // --- Mouse Interaction ---
  _canvasPoint(e) {
    const rect = this.canvas.getBoundingClientRect();
    return [
      ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.canvas.width,
      ((e.clientY - rect.top) / Math.max(1, rect.height)) * this.canvas.height,
      (e.clientX - rect.left) / Math.max(1, rect.width),
      (e.clientY - rect.top) / Math.max(1, rect.height),
    ];
  }

  _bindEvents() {
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.app.exportMode) return;
      this.app.audio.unlock();
      const comp = this.app.getActiveComp();
      if (!comp) return;
      const [mx, my, nx, ny] = this._canvasPoint(e);
      const t = this.app.currentTime;

      // 1. Check overlay handle hits (reverse order = top handles first)
      for (let i = this.hitTargets.length - 1; i >= 0; i--) {
        const h = this.hitTargets[i];
        if (Math.hypot(mx - h.x, my - h.y) <= h.r) {
          const layer = comp.layers.find(l => l.id === h.layerId);
          if (!layer || layer.locked) break;
          this.canvas.setPointerCapture(e.pointerId);
          const wInfo = evalLayerWorldMatrix(comp, layer, t);
          this.dragState = {
            ...h,
            startX: mx, startY: my,
            lastX: mx, lastY: my,
            layer,
            origPos: cloneVal(evaluateProperty(comp, layer, layer.transform.position, 'transform.position', t)),
            origAnc: cloneVal(evaluateProperty(comp, layer, layer.transform.anchor, 'transform.anchor', t)),
            origScale: cloneVal(evaluateProperty(comp, layer, layer.transform.scale, 'transform.scale', t)),
            origRot: evaluateProperty(comp, layer, layer.transform.rotation, 'transform.rotation', t),
            parentWorld: wInfo.parentWorldMatrix || null,
            worldMatrix: wInfo.worldMatrix,
            invWorld: m4Invert(wInfo.worldMatrix),
            changed: false,
          };
          return;
        }
      }

      // 2. Puppet Pin placement if puppet tool active & shape/text selected
      if (this.app.activeTool === 'puppet') {
        const selLayer = this.app.getPrimarySelectedLayer();
        if (selLayer && (selLayer.type === 'shape' || selLayer.type === 'text') && !selLayer.locked) {
          const wInfo = evalLayerWorldMatrix(comp, selLayer, t);
          const invW = m4Invert(wInfo.worldMatrix);
          const localPt = m4TransformPoint(invW, [nx * comp.width, ny * comp.height, 0]);
          const cfg = selLayer[selLayer.type];
          cfg.puppetEnabled = true;
          if (!cfg.puppetPins) cfg.puppetPins = [];
          const pin = createPuppetPin(localPt[0], localPt[1], `图钉 ${cfg.puppetPins.length + 1}`);
          cfg.puppetPins.push(pin);
          this.app.commitMutation('添加图钉');
          return;
        }
      }

      // 3. Exact GPU Object-ID click picking!
      const pickedId = this.app.renderer.pickLayerAt(comp, t, nx, ny);
      if (pickedId) {
        if (e.shiftKey) {
          if (this.app.selectedLayerIds.has(pickedId)) this.app.selectedLayerIds.delete(pickedId);
          else this.app.selectedLayerIds.add(pickedId);
        } else {
          this.app.selectedLayerIds = new Set([pickedId]);
        }
        this.app.onSelectionChanged();

        // Allow immediate direct drag on picked layer when select/rotate/scale tool active
        const layer = comp.layers.find(l => l.id === pickedId);
        if (layer && !layer.locked && !e.shiftKey && ['select', 'rotate', 'scale', 'anchor'].includes(this.app.activeTool)) {
          this.canvas.setPointerCapture(e.pointerId);
          const wInfo = evalLayerWorldMatrix(comp, layer, t);
          this.dragState = {
            kind: this.app.activeTool === 'rotate' ? 'rotate'
              : this.app.activeTool === 'scale' ? 'scale'
              : this.app.activeTool === 'anchor' ? 'anchor' : 'move',
            layerId: layer.id,
            layer,
            startX: mx, startY: my, lastX: mx, lastY: my,
            origPos: cloneVal(evaluateProperty(comp, layer, layer.transform.position, 'transform.position', t)),
            origAnc: cloneVal(evaluateProperty(comp, layer, layer.transform.anchor, 'transform.anchor', t)),
            origScale: cloneVal(evaluateProperty(comp, layer, layer.transform.scale, 'transform.scale', t)),
            origRot: evaluateProperty(comp, layer, layer.transform.rotation, 'transform.rotation', t),
            parentWorld: wInfo.parentWorldMatrix || null,
            worldMatrix: wInfo.worldMatrix,
            invWorld: m4Invert(wInfo.worldMatrix),
            changed: false,
          };
        }
      } else if (!e.shiftKey) {
        this.app.selectedLayerIds = new Set();
        this.app.onSelectionChanged();
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragState) return;
      const comp = this.app.getActiveComp();
      const cam = this.app.renderer.getLastCameraState();
      if (!comp || !cam) return;
      const [mx, my] = this._canvasPoint(e);
      const dxScreen = mx - this.dragState.startX;
      const dyScreen = my - this.dragState.startY;
      if (Math.hypot(dxScreen, dyScreen) < 1.5 && !this.dragState.changed) return;
      this.dragState.changed = true;

      const d = this.dragState;
      const layer = d.layer;
      const t = this.app.currentTime;
      const compScaleX = comp.width / Math.max(1, this.canvas.width);
      const compScaleY = comp.height / Math.max(1, this.canvas.height);

      // Compute world-space pixel-to-unit scale at layer's depth so 3D dragging matches cursor 1:1!
      let depthScale = compScaleX;
      if (layer.is3D) {
        const origin = [d.worldMatrix[12], d.worldMatrix[13], d.worldMatrix[14]];
        const clip = m4TransformVec4(cam.vp, origin[0], origin[1], origin[2], 1);
        const wDist = Math.max(60, clip[3]);
        depthScale = (wDist / (cam.focalScale * Math.max(1, this.canvas.height)));
      }

      if (d.kind === 'move' || d.kind === 'axis') {
        let worldDelta = [dxScreen * depthScale, dyScreen * compScaleY * (depthScale / compScaleX), 0];
        if (d.kind === 'axis') {
          if (d.axis === 'x') worldDelta = [dxScreen * depthScale, 0, 0];
          else if (d.axis === 'y') worldDelta = [0, dyScreen * depthScale, 0];
          else if (d.axis === 'z') worldDelta = [0, 0, (dxScreen + dyScreen) * depthScale];
        }
        // Convert world delta into parent local space (so dragging under animated parent stays exact!)
        const localDelta = d.parentWorld ? m4TransformDir(m4Invert(d.parentWorld), worldDelta) : worldDelta;
        const nextPos = [
          d.origPos[0] + localDelta[0],
          d.origPos[1] + localDelta[1],
          layer.is3D ? ((d.origPos[2] || 0) + localDelta[2]) : 0,
        ];
        setPropValueAtTime(layer.transform.position, t, nextPos);
      } else if (d.kind === 'rotate') {
        const nextRot = d.origRot + dxScreen * 0.65;
        setPropValueAtTime(layer.transform.rotation, t, nextRot);
      } else if (d.kind === 'scale') {
        const factor = clamp(1 + (dxScreen - dyScreen) * 0.004, 0.05, 10);
        const nextScl = [d.origScale[0] * factor, d.origScale[1] * factor, layer.is3D ? d.origScale[2] * factor : 100];
        setPropValueAtTime(layer.transform.scale, t, nextScl);
      } else if (d.kind === 'anchor') {
        const worldDelta = [dxScreen * depthScale, dyScreen * depthScale, 0];
        const localDelta = m4TransformDir(d.invWorld, worldDelta);
        const nextAnc = [d.origAnc[0] + localDelta[0], d.origAnc[1] + localDelta[1], layer.is3D ? (d.origAnc[2] || 0) + localDelta[2] : 0];
        moveAnchorPreservingPosition(comp, layer, nextAnc, t);
      } else if (d.kind === 'spatialKf') {
        const kf = layer.transform.position.keyframes[d.kfIndex];
        if (kf) {
          const worldDelta = [dxScreen * depthScale, dyScreen * depthScale, 0];
          const localDelta = d.parentWorld ? m4TransformDir(m4Invert(d.parentWorld), worldDelta) : worldDelta;
          if (!d.origKfVal) d.origKfVal = cloneVal(kf.value);
          kf.value = [d.origKfVal[0] + localDelta[0], d.origKfVal[1] + localDelta[1], d.origKfVal[2] || 0];
        }
      } else if (d.kind === 'spatialTangent') {
        const kf = layer.transform.position.keyframes[d.kfIndex];
        if (kf) {
          const worldDelta = [dxScreen * depthScale, dyScreen * depthScale, 0];
          const localDelta = d.parentWorld ? m4TransformDir(m4Invert(d.parentWorld), worldDelta) : worldDelta;
          if (!d.origTanVal) d.origTanVal = cloneVal(kf[d.tanKind] || [0, 0, 0]);
          const nextT = [d.origTanVal[0] + localDelta[0], d.origTanVal[1] + localDelta[1], d.origTanVal[2] || 0];
          kf[d.tanKind] = nextT;
          // Mirror opposite tangent unless Alt held (corner mode)
          if (!e.altKey && kf.spatialMode !== 'corner') {
            const opp = d.tanKind === 'outTangent' ? 'inTangent' : 'outTangent';
            kf[opp] = [-nextT[0], -nextT[1], -nextT[2]];
          }
        }
      } else if (d.kind === 'puppetPin') {
        const cfg = layer[layer.type];
        const pin = cfg?.puppetPins?.[d.pinIdx];
        if (pin) {
          if (!d.origPinPos) d.origPinPos = cloneVal(evaluateProperty(comp, layer, pin.position, `puppet.${pin.id}.position`, t));
          const localDelta = m4TransformDir(d.invWorld, [dxScreen * depthScale, dyScreen * depthScale, 0]);
          setPropValueAtTime(pin.position, t, [d.origPinPos[0] + localDelta[0], d.origPinPos[1] + localDelta[1]]);
        }
      } else if (d.kind === 'bezierVert' || d.kind === 'bezierHandle') {
        const item = layer.shape?.items?.[d.itemIdx];
        if (item) {
          if (!d.origPathVal) d.origPathVal = cloneVal(evaluateShapePathProp(comp, layer, item.path, `shape.${item.id}.path`, t));
          const pathCopy = cloneVal(d.origPathVal);
          const v = pathCopy.vertices[d.vertIdx];
          const localDelta = m4TransformDir(d.invWorld, [dxScreen * depthScale, dyScreen * depthScale, 0]);
          if (d.kind === 'bezierVert') {
            v.p[0] += localDelta[0]; v.p[1] += localDelta[1];
          } else {
            v[d.hKey][0] += localDelta[0]; v[d.hKey][1] += localDelta[1];
          }
          setPropValueAtTime(item.path, t, pathCopy);
        }
      }

      this.app.requestRender({ syncInspector: true, invalidateSim: true });
    });

    const endDrag = () => {
      if (!this.dragState) return;
      const changed = this.dragState.changed;
      this.dragState = null;
      if (changed) this.app.commitMutation('画布直接编辑');
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }
}
