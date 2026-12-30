/**
 * Interactive Comp Viewport & Gizmo Overlay:
 * - Renders aligned 2D/3D selection boxes, XYZ axis handles, anchor point, rotation/scale handles
 * - Draws Spatial Motion Paths (with arc-length speed dots) & draggable In/Out tangent handles
 * - Draws & edits Bezier shape vertices/handles, Puppet Pins, Spatial Field falloff rings, Lights & Cameras
 * - Unified ray-triangle / ray-plane picking respecting holes, depth order, and parent transforms
 * - Pen (P), Rect (Q), Ellipse (O), Anchor (Y), Select (V), Hand (H), Orbit (C) tools
 */

import {
  clamp,
  DEG2RAD,
  mat4TransformDir,
  mat4TransformPoint,
  projectWorldToComp,
  RAD2DEG,
  unprojectCompToRay,
  v3Add,
  v3Dot,
  v3Len,
  v3Norm,
  v3Scale,
  v3Sub,
} from '../core/math.js';
import { buildSpatialSegmentLUT, evalSpatialLUT, setKeyframeAtTime } from '../core/keyframes.js';
import { rayIntersectMesh } from '../core/mesh3d.js';
import { createLayer, createPuppetPin } from '../core/project.js';
import { flattenShapeData, parametricEllipseToShapeData, parametricRectToShapeData } from '../core/geometry2d.js';

export class ViewportController {
  constructor(app, containerEl, glCanvas, overlayCanvas) {
    this.app = app;
    this.containerEl = containerEl;
    this.glCanvas = glCanvas;
    this.overlayCanvas = overlayCanvas;
    this.ctx = overlayCanvas.getContext('2d');

    this.viewMode = 'camera'; // 'camera' | 'orbit'
    this.showHelpers = true;
    this.showGrid = false;
    this.zoomMode = 'fit'; // 'fit' | number
    this.pan = [0, 0];

    this.orbitYaw = -0.42;
    this.orbitPitch = 0.25;
    this.orbitDist = 1350;
    this.orbitTarget = [0, 0, 0];

    this.lastEval = null;
    this.dragState = null;
    this.penDraftLayerId = null;

    this._bindEvents();
  }

  getOrbitCameraOverride() {
    if (this.viewMode !== 'orbit') return null;
    const cp = Math.cos(this.orbitPitch);
    const sp = Math.sin(this.orbitPitch);
    const cy = Math.cos(this.orbitYaw);
    const sy = Math.sin(this.orbitYaw);
    const pos = [
      this.orbitTarget[0] + this.orbitDist * cp * sy,
      this.orbitTarget[1] + this.orbitDist * sp,
      this.orbitTarget[2] + this.orbitDist * cp * cy,
    ];
    return { pos, target: this.orbitTarget, fov: 42 };
  }

  getViewportMetrics() {
    const rect = this.containerEl.getBoundingClientRect();
    const comp = this.app.getActiveComp();
    const cw = comp?.width || 1920;
    const ch = comp?.height || 1080;
    const pad = 20;
    const availW = Math.max(120, rect.width - pad * 2);
    const availH = Math.max(100, rect.height - pad * 2);
    const fitScale = Math.min(availW / cw, availH / ch);
    const scale = this.zoomMode === 'fit' ? fitScale : Number(this.zoomMode) || fitScale;
    const dispW = cw * scale;
    const dispH = ch * scale;
    const left = (rect.width - dispW) * 0.5 + this.pan[0];
    const top = (rect.height - dispH) * 0.5 + this.pan[1];
    return { rect, cw, ch, scale, dispW, dispH, left, top };
  }

  syncCanvasLayout() {
    const m = this.getViewportMetrics();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(240, Math.round(m.dispW * dpr));
    const targetH = Math.max(135, Math.round(m.dispH * dpr));

    this.glCanvas.style.width = `${m.dispW}px`;
    this.glCanvas.style.height = `${m.dispH}px`;
    this.glCanvas.style.left = `${m.left}px`;
    this.glCanvas.style.top = `${m.top}px`;

    this.overlayCanvas.width = Math.max(1, Math.round(m.rect.width * dpr));
    this.overlayCanvas.height = Math.max(1, Math.round(m.rect.height * dpr));
    this.overlayCanvas.style.width = `${m.rect.width}px`;
    this.overlayCanvas.style.height = `${m.rect.height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    return { ...m, targetW, targetH };
  }

  screenToComp(clientX, clientY) {
    const m = this.getViewportMetrics();
    const lx = clientX - m.rect.left - m.left;
    const ly = clientY - m.rect.top - m.top;
    return [lx / m.scale, ly / m.scale, lx, ly, clientX - m.rect.left, clientY - m.rect.top];
  }

  compToScreen(cx, cy, metrics = null) {
    const m = metrics || this.getViewportMetrics();
    return [m.left + cx * m.scale, m.top + cy * m.scale];
  }

  _bindEvents() {
    this.overlayCanvas.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    window.addEventListener('pointermove', (e) => this._onPointerMove(e));
    window.addEventListener('pointerup', (e) => this._onPointerUp(e));
    this.overlayCanvas.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });
    this.overlayCanvas.addEventListener('dblclick', (e) => this._onDblClick(e));
  }

  _onWheel(e) {
    e.preventDefault();
    if (this.viewMode === 'orbit') {
      this.orbitDist = clamp(this.orbitDist * (e.deltaY > 0 ? 1.1 : 0.91), 220, 4500);
      this.app.requestRender();
      return;
    }
    const cur = this.getViewportMetrics().scale;
    const factor = e.deltaY > 0 ? 0.9 : 1.11;
    this.zoomMode = clamp(cur * factor, 0.15, 4.0);
    this.app.requestRender();
    this.app.updateStatusZoom?.();
  }

  _onDblClick(e) {
    const comp = this.app.getActiveComp();
    if (!comp || !this.lastEval) return;
    const [cx, cy] = this.screenToComp(e.clientX, e.clientY);
    const hit = this._pickLayerAt(cx, cy);
    if (hit && hit.type === 'precomp' && hit.precomp?.compId) {
      this.app.switchComp(hit.precomp.compId);
    } else if (this.app.activeTool === 'pen') {
      this.penDraftLayerId = null;
    }
  }

  _pickLayerAt(compX, compY) {
    const comp = this.app.getActiveComp();
    const ev = this.lastEval;
    if (!comp || !ev) return null;
    const ray = unprojectCompToRay(ev.activeCam.invVP, compX, compY, comp.width, comp.height);
    const t = comp.currentTime;

    let bestLayer = null;
    let bestDist = Infinity;

    for (const layer of comp.layers) {
      if (layer.visible === false || layer.locked) continue;
      if (t < (layer.inPoint ?? 0) || t > (layer.outPoint ?? comp.duration)) continue;

      if (layer.type === 'mesh3d') {
        const mInfo = ev.mesh3dMap.get(layer.id);
        const h = ev.hierarchy.get(layer.id);
        if (!mInfo?.mesh || !h) continue;
        const hit = rayIntersectMesh(ray.origin, ray.dir, mInfo.mesh, h.meshWorldMat, h.invMeshWorldMat);
        if (hit && hit.dist < bestDist) {
          bestDist = hit.dist;
          bestLayer = layer;
        }
      } else if (layer.type === 'shape' || layer.type === 'text' || layer.type === 'precomp') {
        const h = ev.hierarchy.get(layer.id);
        if (!h) continue;
        const planeOrigin = h.worldOrigin;
        const planeNorm = v3Norm(mat4TransformDir(h.worldMat, [0, 0, 1]));
        const denom = v3Dot(ray.dir, planeNorm);
        if (Math.abs(denom) > 1e-5) {
          const hitT = v3Dot(v3Sub(planeOrigin, ray.origin), planeNorm) / denom;
          if (hitT > 0 && hitT < bestDist) {
            const wp = v3Add(ray.origin, v3Scale(ray.dir, hitT));
            const lp = mat4TransformPoint(h.invWorldMat, wp);
            const geo = ev.geo2dCache.get(layer.id);
            let inside = false;
            if (layer.type === 'precomp') {
              const sc = this.app.project.comps.find((c) => c.id === layer.precomp?.compId);
              const w = sc?.width || comp.width, hh = sc?.height || comp.height;
              inside = lp[0] >= 0 && lp[0] <= w && lp[1] >= 0 && lp[1] <= hh;
            } else if (geo?.bbox) {
              const pad = 28;
              inside = lp[0] >= geo.bbox.minX - pad && lp[0] <= geo.bbox.maxX + pad &&
                       lp[1] >= geo.bbox.minY - pad && lp[1] <= geo.bbox.maxY + pad;
            }
            if (inside) {
              bestDist = hitT;
              bestLayer = layer;
            }
          }
        }
      }
    }

    // Also allow picking helper objects (lights, cameras, fields, nulls) by screen proximity
    if (!bestLayer) {
      const m = this.getViewportMetrics();
      const [sx, sy] = this.compToScreen(compX, compY, m);
      for (const h of this._collectHelperTargets(ev, m)) {
        if (Math.hypot(sx - h.sx, sy - h.sy) < 18 && !h.layer.locked) {
          return h.layer;
        }
      }
    }
    return bestLayer;
  }

  _collectHelperTargets(ev, metrics) {
    const out = [];
    const comp = ev.comp;
    const t = ev.time;
    for (const l of comp.layers) {
      if (l.visible === false || t < (l.inPoint ?? 0) || t > (l.outPoint ?? comp.duration)) continue;
      if (['light', 'field', 'null', 'camera'].includes(l.type)) {
        let wp;
        if (l.type === 'light') wp = ev.lights.find((x) => x.layer.id === l.id)?.pos;
        else if (l.type === 'camera') wp = ev.cameras.find((x) => x.layer.id === l.id)?.pos;
        else wp = ev.hierarchy.get(l.id)?.worldOrigin;
        if (!wp) continue;
        const proj = projectWorldToComp(ev.activeCam.vpMat, wp, comp.width, comp.height);
        if (!proj) continue;
        const [sx, sy] = this.compToScreen(proj.x, proj.y, metrics);
        out.push({ layer: l, sx, sy, proj });
      }
    }
    return out;
  }

  _hitTestHandles(sx, sy, metrics) {
    const comp = this.app.getActiveComp();
    const ev = this.lastEval;
    if (!comp || !ev || !this.showHelpers) return null;
    const selLayers = comp.layers.filter((l) => this.app.project.selectedLayerIds.includes(l.id));
    if (selLayers.length === 0) return null;

    // 1. Check Puppet Pins on selected mesh3d
    for (const l of selLayers) {
      if (l.type !== 'mesh3d') continue;
      const mInfo = ev.mesh3dMap.get(l.id);
      const h = ev.hierarchy.get(l.id);
      if (!mInfo || !h) continue;
      for (const pin of mInfo.pins) {
        const wp = mat4TransformPoint(h.meshWorldMat, [pin.pos[0], -(pin.pos[1] || 0), pin.pos[2] || 0]);
        const p = projectWorldToComp(ev.activeCam.vpMat, wp, comp.width, comp.height);
        if (p) {
          const [px, py] = this.compToScreen(p.x, p.y, metrics);
          if (Math.hypot(sx - px, sy - py) < 12) {
            return { kind: 'pin', layer: l, pin };
          }
        }
      }
    }

    // 2. Check Bezier vertices & tangent handles on selected shape layer
    if (selLayers.length === 1 && selLayers[0].type === 'shape' && !selLayers[0].shape?.sourceNodeOutputId) {
      const l = selLayers[0];
      const h = ev.hierarchy.get(l.id);
      const pathObj = l.shape?.path;
      const pathVal = pathObj?.animated ? pathObj.value : pathObj?.value; // handles from current value
      if (h && pathVal?.contours) {
        for (let ci = 0; ci < pathVal.contours.length; ci++) {
          const pts = pathVal.contours[ci].points || [];
          for (let pi = 0; pi < pts.length; pi++) {
            const pt = pts[pi];
            for (const [subKind, lx, ly] of [
              ['bezierOut', pt.x + (pt.outX || 0), pt.y + (pt.outY || 0)],
              ['bezierIn', pt.x + (pt.inX || 0), pt.y + (pt.inY || 0)],
              ['bezierPt', pt.x, pt.y],
            ]) {
              if (subKind !== 'bezierPt' && Math.hypot(lx - pt.x, ly - pt.y) < 2) continue;
              const wp = mat4TransformPoint(h.worldMat, [lx, ly, 0]);
              const proj = projectWorldToComp(ev.activeCam.vpMat, wp, comp.width, comp.height);
              if (proj) {
                const [hx, hy] = this.compToScreen(proj.x, proj.y, metrics);
                if (Math.hypot(sx - hx, sy - hy) < 10) {
                  return { kind: subKind, layer: l, ci, pi };
                }
              }
            }
          }
        }
      }
    }

    // 3. Check Spatial Motion Path Keyframes & Tangent Handles on primary selected layer
    const primary = selLayers[0];
    const posProp = primary.transform?.position;
    if (posProp?.animated && posProp.keyframes.length >= 2) {
      const parentH = primary.parentId ? ev.hierarchy.get(primary.parentId) : null;
      const toWorld = (cp) => {
        if (parentH) return mat4TransformPoint(parentH.worldMat, [cp[0], cp[1], cp[2] || 0]);
        return [cp[0] - comp.width * 0.5, comp.height * 0.5 - cp[1], -(cp[2] || 0)];
      };
      for (let ki = 0; ki < posProp.keyframes.length; ki++) {
        const k = posProp.keyframes[ki];
        for (const [subKind, offset] of [
          ['spatialOut', k.spatialOut || [0, 0, 0]],
          ['spatialIn', k.spatialIn || [0, 0, 0]],
        ]) {
          if (Math.hypot(offset[0], offset[1], offset[2] || 0) < 2) continue;
          const wp = toWorld([k.value[0] + offset[0], k.value[1] + offset[1], (k.value[2] || 0) + (offset[2] || 0)]);
          const proj = projectWorldToComp(ev.activeCam.vpMat, wp, comp.width, comp.height);
          if (proj) {
            const [hx, hy] = this.compToScreen(proj.x, proj.y, metrics);
            if (Math.hypot(sx - hx, sy - hy) < 10) {
              return { kind: subKind, layer: primary, kfIndex: ki };
            }
          }
        }
      }
    }

    // 4. Check Anchor Point handle (especially in Anchor tool or near origin)
    const ph = ev.hierarchy.get(primary.id);
    if (ph) {
      const originProj = projectWorldToComp(ev.activeCam.vpMat, ph.worldOrigin, comp.width, comp.height);
      if (originProj) {
        const [ox, oy] = this.compToScreen(originProj.x, originProj.y, metrics);
        if (this.app.activeTool === 'anchor' && Math.hypot(sx - ox, sy - oy) < 26) {
          return { kind: 'anchor', layer: primary };
        }
        // Check 3D Axis arrows (X, Y, Z)
        if (ph.is3D) {
          const axes = [
            ['axisX', mat4TransformPoint(ph.worldMat, [95, 0, 0])],
            ['axisY', mat4TransformPoint(ph.worldMat, [0, -95, 0])],
            ['axisZ', mat4TransformPoint(ph.worldMat, [0, 0, -95])],
          ];
          for (const [ak, tip] of axes) {
            const tp = projectWorldToComp(ev.activeCam.vpMat, tip, comp.width, comp.height);
            if (tp) {
              const [tx, ty] = this.compToScreen(tp.x, tp.y, metrics);
              if (Math.hypot(sx - tx, sy - ty) < 16) {
                return { kind: ak, layer: primary, tipScreen: [tx, ty], originScreen: [ox, oy] };
              }
            }
          }
        }
        // Rotation / Scale handles from 2D projected bbox
        const bbox = this._getLayerScreenBox(ev, primary, metrics);
        if (bbox) {
          const rotHandle = [(bbox.minX + bbox.maxX) * 0.5, bbox.minY - 24];
          if (Math.hypot(sx - rotHandle[0], sy - rotHandle[1]) < 12) {
            return { kind: 'rotate', layer: primary, centerScreen: [(bbox.minX + bbox.maxX) * 0.5, (bbox.minY + bbox.maxY) * 0.5] };
          }
          for (const [cx, cy] of [[bbox.minX, bbox.minY], [bbox.maxX, bbox.minY], [bbox.maxX, bbox.maxY], [bbox.minX, bbox.maxY]]) {
            if (Math.hypot(sx - cx, sy - cy) < 10) {
              return { kind: 'scale', layer: primary, centerScreen: [ox, oy] };
            }
          }
        }
      }
    }
    return null;
  }

  _onPointerDown(e) {
    const comp = this.app.getActiveComp();
    if (!comp || !this.lastEval) return;
    const tool = e.button === 1 ? 'hand' : this.app.activeTool;
    const [cx, cy, , , sx, sy] = this.screenToComp(e.clientX, e.clientY);
    const metrics = this.getViewportMetrics();

    if (tool === 'hand') {
      this.dragState = { kind: 'pan', startX: e.clientX, startY: e.clientY, startPan: [...this.pan] };
      return;
    }
    if (tool === 'orbit') {
      this.viewMode = 'orbit';
      this.dragState = {
        kind: 'orbit',
        startX: e.clientX,
        startY: e.clientY,
        startYaw: this.orbitYaw,
        startPitch: this.orbitPitch,
      };
      this.app.updateUI?.();
      return;
    }

    if (tool === 'rect' || tool === 'ellipse') {
      this.app.history.beginAction(this.app.project);
      const layer = createLayer('shape', comp, {
        name: tool === 'rect' ? '新建矩形' : '新建椭圆',
        transform: {
          ...createLayer('shape', comp).transform,
          position: { value: [cx, cy, 0], animated: false, keyframes: [], expression: { enabled: false, code: '', error: null } },
        },
      });
      layer.shape.path.value = tool === 'rect'
        ? parametricRectToShapeData({ width: 10, height: 10, roundness: 12 })
        : parametricEllipseToShapeData({ rx: 5, ry: 5 });
      comp.layers.unshift(layer);
      this.app.project.selectedLayerIds = [layer.id];
      this.dragState = { kind: 'createPrimitive', tool, layer, startComp: [cx, cy] };
      this.app.requestRender();
      this.app.updateUI?.();
      return;
    }

    if (tool === 'pen') {
      this.app.history.beginAction(this.app.project);
      let layer = comp.layers.find((l) => l.id === this.penDraftLayerId && l.type === 'shape');
      if (!layer) {
        layer = createLayer('shape', comp, { name: '钢笔路径' });
        layer.shape.path.value = { contours: [{ closed: false, points: [] }] };
        layer.shape.fillEnabled = false;
        layer.shape.strokeEnabled = true;
        layer.shape.strokeWidth.value = 5;
        comp.layers.unshift(layer);
        this.penDraftLayerId = layer.id;
        this.app.project.selectedLayerIds = [layer.id];
      }
      const h = this.lastEval.hierarchy.get(layer.id);
      const lx = h ? cx - h.compOrigin[0] : cx - comp.width * 0.5;
      const ly = h ? cy - h.compOrigin[1] : cy - comp.height * 0.5;
      const contour = layer.shape.path.value.contours[0];
      // Close loop if clicking near first vertex
      if (contour.points.length >= 3 && Math.hypot(lx - contour.points[0].x, ly - contour.points[0].y) < 18) {
        contour.closed = true;
        this.penDraftLayerId = null;
        this.app.history.commitAction(this.app.project, '绘制闭合路径');
        this.app.requestRender();
        this.app.updateUI?.();
        return;
      }
      const pt = { x: lx, y: ly, inX: 0, inY: 0, outX: 0, outY: 0 };
      contour.points.push(pt);
      this.dragState = { kind: 'penTangent', layer, pt, startComp: [cx, cy] };
      this.app.requestRender();
      this.app.updateUI?.();
      return;
    }

    if (tool === 'pin') {
      const selMesh = comp.layers.find((l) => this.app.project.selectedLayerIds.includes(l.id) && l.type === 'mesh3d')
        || this._pickLayerAt(cx, cy);
      if (selMesh && selMesh.type === 'mesh3d') {
        const h = this.lastEval.hierarchy.get(selMesh.id);
        const mInfo = this.lastEval.mesh3dMap.get(selMesh.id);
        const ray = unprojectCompToRay(this.lastEval.activeCam.invVP, cx, cy, comp.width, comp.height);
        const hit = mInfo?.mesh && h ? rayIntersectMesh(ray.origin, ray.dir, mInfo.mesh, h.meshWorldMat, h.invMeshWorldMat) : null;
        if (hit) {
          this.app.history.beginAction(this.app.project);
          const localPt = mat4TransformPoint(h.invMeshWorldMat, hit.point);
          const restComp = [localPt[0], -localPt[1], localPt[2]];
          const pin = createPuppetPin(`图钉 ${selMesh.mesh3d.pins.length + 1}`, restComp);
          selMesh.mesh3d.pins.push(pin);
          this.app.project.selectedLayerIds = [selMesh.id];
          this.dragState = { kind: 'pin', layer: selMesh, pin, startComp: [cx, cy], startVal: [...pin.pos.value] };
          this.app.requestRender();
          this.app.updateUI?.();
          return;
        }
      }
    }

    // Check Gizmo handles first
    const handle = this._hitTestHandles(sx, sy, metrics);
    if (handle) {
      this.app.history.beginAction(this.app.project);
      if (handle.kind === 'pin') {
        const curVal = this.lastEval.mesh3dMap.get(handle.layer.id)?.pins.find((p) => p.id === handle.pin.id)?.pos || handle.pin.pos.value;
        this.dragState = { kind: 'pin', layer: handle.layer, pin: handle.pin, startComp: [cx, cy], startVal: [...curVal] };
      } else if (handle.kind === 'bezierPt' || handle.kind === 'bezierIn' || handle.kind === 'bezierOut') {
        const pt = handle.layer.shape.path.value.contours[handle.ci].points[handle.pi];
        this.dragState = { kind: handle.kind, layer: handle.layer, pt, startComp: [cx, cy], startPt: { ...pt }, altKey: e.altKey };
      } else if (handle.kind === 'spatialIn' || handle.kind === 'spatialOut') {
        const kf = handle.layer.transform.position.keyframes[handle.kfIndex];
        this.dragState = {
          kind: handle.kind,
          layer: handle.layer,
          kf,
          startComp: [cx, cy],
          startIn: [...(kf.spatialIn || [0, 0, 0])],
          startOut: [...(kf.spatialOut || [0, 0, 0])],
          altKey: e.altKey,
        };
      } else if (handle.kind === 'anchor') {
        const h = this.lastEval.hierarchy.get(handle.layer.id);
        this.dragState = {
          kind: 'anchor',
          layer: handle.layer,
          startComp: [cx, cy],
          startAnchor: [...h.vals.anchor],
          startPos: [...h.vals.position],
          startVals: h.vals,
        };
      } else if (handle.kind === 'axisX' || handle.kind === 'axisY' || handle.kind === 'axisZ') {
        const h = this.lastEval.hierarchy.get(handle.layer.id);
        const dir2 = [
          handle.tipScreen[0] - handle.originScreen[0],
          handle.tipScreen[1] - handle.originScreen[1],
        ];
        const dlen = Math.hypot(dir2[0], dir2[1]) || 1;
        this.dragState = {
          kind: handle.kind,
          layer: handle.layer,
          startScreen: [sx, sy],
          axisDirScreen: [dir2[0] / dlen, dir2[1] / dlen],
          startPos: [...h.vals.position],
          scaleFactor: 100 / Math.max(10, dlen),
        };
      } else if (handle.kind === 'rotate') {
        const h = this.lastEval.hierarchy.get(handle.layer.id);
        const a0 = Math.atan2(sy - handle.centerScreen[1], sx - handle.centerScreen[0]);
        this.dragState = {
          kind: 'rotate',
          layer: handle.layer,
          centerScreen: handle.centerScreen,
          startAngle: a0,
          startRot: [...h.vals.rotation],
        };
      } else if (handle.kind === 'scale') {
        const h = this.lastEval.hierarchy.get(handle.layer.id);
        const d0 = Math.max(10, Math.hypot(sx - handle.centerScreen[0], sy - handle.centerScreen[1]));
        this.dragState = {
          kind: 'scale',
          layer: handle.layer,
          centerScreen: handle.centerScreen,
          startDist: d0,
          startScale: [...h.vals.scale],
        };
      }
      return;
    }

    // Pick Layer at click point
    const picked = this._pickLayerAt(cx, cy);
    if (picked) {
      if (e.shiftKey) {
        const idx = this.app.project.selectedLayerIds.indexOf(picked.id);
        if (idx >= 0) this.app.project.selectedLayerIds.splice(idx, 1);
        else this.app.project.selectedLayerIds.push(picked.id);
      } else if (!this.app.project.selectedLayerIds.includes(picked.id)) {
        this.app.project.selectedLayerIds = [picked.id];
      }

      if (!picked.locked) {
        this.app.history.beginAction(this.app.project);
        const targets = comp.layers
          .filter((l) => this.app.project.selectedLayerIds.includes(l.id) && !l.locked)
          .map((l) => {
            const h = this.lastEval.hierarchy.get(l.id);
            const parentH = l.parentId ? this.lastEval.hierarchy.get(l.parentId) : null;
            return { layer: l, startPos: [...(h?.vals.position || l.transform.position.value)], parentCompMat: parentH?.compWorldMat || null };
          });
        this.dragState = { kind: 'moveLayers', startComp: [cx, cy], targets };
      }
      this.app.updateUI?.();
      this.app.requestRender();
    } else {
      if (!e.shiftKey) this.app.project.selectedLayerIds = [];
      this.dragState = { kind: 'marquee', startScreen: [sx, sy], curScreen: [sx, sy] };
      this.app.updateUI?.();
      this.app.requestRender();
    }
  }

  _onPointerMove(e) {
    if (!this.dragState) return;
    const comp = this.app.getActiveComp();
    if (!comp) return;
    const d = this.dragState;
    const t = comp.currentTime;

    if (d.kind === 'pan') {
      this.pan = [d.startPan[0] + (e.clientX - d.startX), d.startPan[1] + (e.clientY - d.startY)];
      this.app.requestRender();
      return;
    }
    if (d.kind === 'orbit') {
      this.orbitYaw = d.startYaw - (e.clientX - d.startX) * 0.007;
      this.orbitPitch = clamp(d.startPitch + (e.clientY - d.startY) * 0.007, -1.35, 1.35);
      this.app.requestRender();
      return;
    }

    const [cx, cy, , , sx, sy] = this.screenToComp(e.clientX, e.clientY);
    const dx = cx - d.startComp?.[0];
    const dy = cy - d.startComp?.[1];

    if (d.kind === 'marquee') {
      d.curScreen = [sx, sy];
      this.drawOverlay();
      return;
    }

    if (d.kind === 'createPrimitive') {
      const w = Math.max(8, Math.abs(dx) * 2);
      const h = Math.max(8, Math.abs(dy) * 2);
      const midX = (d.startComp[0] + cx) * 0.5;
      const midY = (d.startComp[1] + cy) * 0.5;
      d.layer.transform.position.value = [midX, midY, 0];
      d.layer.shape.path.value = d.tool === 'rect'
        ? parametricRectToShapeData({ width: w, height: h, roundness: 14 })
        : parametricEllipseToShapeData({ rx: w * 0.5, ry: h * 0.5 });
      this.app.requestRender();
      return;
    }

    if (d.kind === 'penTangent') {
      d.pt.outX = dx;
      d.pt.outY = dy;
      d.pt.inX = -dx;
      d.pt.inY = -dy;
      this.app.requestRender();
      return;
    }

    if (d.kind === 'moveLayers') {
      for (const item of d.targets) {
        let localDelta = [dx, dy, 0];
        if (item.parentCompMat) {
          // Project comp-space delta through inverse parent linear 2x2/3x3 so dragging under animated parents stays pixel-accurate!
          const m = item.parentCompMat;
          const det = m[0] * m[5] - m[1] * m[4];
          if (Math.abs(det) > 1e-5) {
            localDelta = [
              (m[5] * dx - m[4] * dy) / det,
              (-m[1] * dx + m[0] * dy) / det,
              0,
            ];
          }
        }
        const newPos = [item.startPos[0] + localDelta[0], item.startPos[1] + localDelta[1], item.startPos[2] || 0];
        this._writeLayerProp(item.layer.transform.position, t, newPos);
      }
      this.app.requestRender();
      this.app.syncInspectorValues?.();
      return;
    }

    if (d.kind === 'anchor') {
      // Move anchor while compensating position so the visual pixels stay locked on screen!
      const newAnchor = [d.startAnchor[0] + dx, d.startAnchor[1] + dy, d.startAnchor[2] || 0];
      const sxPct = (d.startVals.scale[0] ?? 100) / 100;
      const syPct = (d.startVals.scale[1] ?? 100) / 100;
      const rz = (d.startVals.rotation[2] || 0) * DEG2RAD;
      const cos = Math.cos(rz), sin = Math.sin(rz);
      const sdx = dx * sxPct, sdy = dy * syPct;
      const wdx = sdx * cos - sdy * sin;
      const wdy = sdx * sin + sdy * cos;
      const newPos = [d.startPos[0] + wdx, d.startPos[1] + wdy, d.startPos[2] || 0];
      this._writeLayerProp(d.layer.transform.anchor, t, newAnchor);
      this._writeLayerProp(d.layer.transform.position, t, newPos);
      this.app.requestRender();
      this.app.syncInspectorValues?.();
      return;
    }

    if (d.kind === 'axisX' || d.kind === 'axisY' || d.kind === 'axisZ') {
      const dsx = sx - d.startScreen[0];
      const dsy = sy - d.startScreen[1];
      const projDist = (dsx * d.axisDirScreen[0] + dsy * d.axisDirScreen[1]) * d.scaleFactor * 1.1;
      const newPos = [...d.startPos];
      if (d.kind === 'axisX') newPos[0] += projDist;
      else if (d.kind === 'axisY') newPos[1] += projDist;
      else newPos[2] += projDist;
      this._writeLayerProp(d.layer.transform.position, t, newPos);
      this.app.requestRender();
      this.app.syncInspectorValues?.();
      return;
    }

    if (d.kind === 'rotate') {
      const a = Math.atan2(sy - d.centerScreen[1], sx - d.centerScreen[0]);
      const deltaDeg = (a - d.startAngle) * RAD2DEG;
      const newRot = [d.startRot[0], d.startRot[1], d.startRot[2] + deltaDeg];
      this._writeLayerProp(d.layer.transform.rotation, t, newRot);
      this.app.requestRender();
      this.app.syncInspectorValues?.();
      return;
    }

    if (d.kind === 'scale') {
      const dist = Math.max(8, Math.hypot(sx - d.centerScreen[0], sy - d.centerScreen[1]));
      const ratio = dist / d.startDist;
      const newScale = d.startScale.map((v) => v * ratio);
      this._writeLayerProp(d.layer.transform.scale, t, newScale);
      this.app.requestRender();
      this.app.syncInspectorValues?.();
      return;
    }

    if (d.kind === 'pin') {
      const newPinPos = [d.startVal[0] + dx, d.startVal[1] + dy, d.startVal[2] || 0];
      this._writeLayerProp(d.pin.pos, t, newPinPos);
      this.app.requestRender();
      this.app.syncInspectorValues?.();
      return;
    }

    if (d.kind === 'bezierPt') {
      d.pt.x = d.startPt.x + dx;
      d.pt.y = d.startPt.y + dy;
      this.app.requestRender();
      return;
    }
    if (d.kind === 'bezierOut') {
      d.pt.outX = (d.startPt.outX || 0) + dx;
      d.pt.outY = (d.startPt.outY || 0) + dy;
      if (!d.altKey && !d.pt.broken) {
        d.pt.inX = -d.pt.outX;
        d.pt.inY = -d.pt.outY;
      } else {
        d.pt.broken = true;
      }
      this.app.requestRender();
      return;
    }
    if (d.kind === 'bezierIn') {
      d.pt.inX = (d.startPt.inX || 0) + dx;
      d.pt.inY = (d.startPt.inY || 0) + dy;
      if (!d.altKey && !d.pt.broken) {
        d.pt.outX = -d.pt.inX;
        d.pt.outY = -d.pt.inY;
      } else {
        d.pt.broken = true;
      }
      this.app.requestRender();
      return;
    }

    if (d.kind === 'spatialOut') {
      d.kf.spatialOut = [d.startOut[0] + dx, d.startOut[1] + dy, d.startOut[2] || 0];
      if (!d.altKey && !d.kf.spatialBroken) {
        d.kf.spatialIn = [-d.kf.spatialOut[0], -d.kf.spatialOut[1], -d.kf.spatialOut[2]];
      } else {
        d.kf.spatialBroken = true;
      }
      this.app.requestRender();
      return;
    }
    if (d.kind === 'spatialIn') {
      d.kf.spatialIn = [d.startIn[0] + dx, d.startIn[1] + dy, d.startIn[2] || 0];
      if (!d.altKey && !d.kf.spatialBroken) {
        d.kf.spatialOut = [-d.kf.spatialIn[0], -d.kf.spatialIn[1], -d.kf.spatialIn[2]];
      } else {
        d.kf.spatialBroken = true;
      }
      this.app.requestRender();
    }
  }

  _onPointerUp() {
    if (!this.dragState) return;
    const d = this.dragState;
    this.dragState = null;

    if (d.kind === 'marquee') {
      const ev = this.lastEval;
      const comp = this.app.getActiveComp();
      if (ev && comp) {
        const metrics = this.getViewportMetrics();
        const x0 = Math.min(d.startScreen[0], d.curScreen[0]);
        const x1 = Math.max(d.startScreen[0], d.curScreen[0]);
        const y0 = Math.min(d.startScreen[1], d.curScreen[1]);
        const y1 = Math.max(d.startScreen[1], d.curScreen[1]);
        if (x1 - x0 > 6 || y1 - y0 > 6) {
          const hitIds = [];
          for (const l of comp.layers) {
            if (l.visible === false || l.locked) continue;
            const h = ev.hierarchy.get(l.id);
            if (!h) continue;
            const p = projectWorldToComp(ev.activeCam.vpMat, h.worldOrigin, comp.width, comp.height);
            if (!p) continue;
            const [sx, sy] = this.compToScreen(p.x, p.y, metrics);
            if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) hitIds.push(l.id);
          }
          this.app.project.selectedLayerIds = hitIds;
          this.app.updateUI?.();
        }
      }
      this.drawOverlay();
      return;
    }

    if (d.kind !== 'pan' && d.kind !== 'orbit') {
      this.app.history.commitAction(this.app.project, '画布直接编辑');
      this.app.updateUI?.();
    }
  }

  _writeLayerProp(prop, t, value) {
    if (!prop) return;
    if (prop.animated) {
      setKeyframeAtTime(prop, t, value);
    } else {
      prop.value = structuredClone(value);
    }
  }

  _getLayerScreenBox(ev, layer, metrics) {
    const comp = ev.comp;
    const h = ev.hierarchy.get(layer.id);
    if (!h) return null;

    let corners = [];
    if (layer.type === 'mesh3d') {
      const mInfo = ev.mesh3dMap.get(layer.id);
      if (!mInfo?.mesh) return null;
      const b = mInfo.mesh.bbox;
      for (const x of [b.min[0], b.max[0]]) {
        for (const y of [b.min[1], b.max[1]]) {
          for (const z of [b.min[2], b.max[2]]) {
            corners.push(mat4TransformPoint(h.meshWorldMat, [x, y, z]));
          }
        }
      }
    } else if (layer.type === 'shape' || layer.type === 'text') {
      const geo = ev.geo2dCache.get(layer.id);
      const b = geo?.bbox || { minX: -100, minY: -100, maxX: 100, maxY: 100 };
      for (const x of [b.minX, b.maxX]) {
        for (const y of [b.minY, b.maxY]) {
          corners.push(mat4TransformPoint(h.worldMat, [x, y, 0]));
        }
      }
    } else if (layer.type === 'precomp') {
      const sc = this.app.project.comps.find((c) => c.id === layer.precomp?.compId);
      const w = sc?.width || comp.width, hh = sc?.height || comp.height;
      for (const x of [0, w]) {
        for (const y of [0, hh]) {
          corners.push(mat4TransformPoint(h.worldMat, [x, y, 0]));
        }
      }
    } else {
      return null;
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const wp of corners) {
      const p = projectWorldToComp(ev.activeCam.vpMat, wp, comp.width, comp.height);
      if (!p) continue;
      const [sx, sy] = this.compToScreen(p.x, p.y, metrics);
      minX = Math.min(minX, sx);
      minY = Math.min(minY, sy);
      maxX = Math.max(maxX, sx);
      maxY = Math.max(maxY, sy);
    }
    if (minX === Infinity) return null;
    return { minX, minY, maxX, maxY };
  }

  /**
   * Draws all crisp Gizmos & Helper Overlays aligned strictly with `this.lastEval`.
   */
  drawOverlay() {
    const ctx = this.ctx;
    const metrics = this.getViewportMetrics();
    ctx.clearRect(0, 0, metrics.rect.width, metrics.rect.height);
    const ev = this.lastEval;
    const comp = this.app.getActiveComp();
    if (!comp || !ev) return;

    // 1. Optional Comp Grid
    if (this.showGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      const step = 120 * metrics.scale;
      for (let x = metrics.left; x <= metrics.left + metrics.dispW; x += step) {
        ctx.beginPath(); ctx.moveTo(x, metrics.top); ctx.lineTo(x, metrics.top + metrics.dispH); ctx.stroke();
      }
      for (let y = metrics.top; y <= metrics.top + metrics.dispH; y += step) {
        ctx.beginPath(); ctx.moveTo(metrics.left, y); ctx.lineTo(metrics.left + metrics.dispW, y); ctx.stroke();
      }
      ctx.restore();
    }

    // Subtle Comp border frame
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.strokeRect(metrics.left, metrics.top, metrics.dispW, metrics.dispH);
    ctx.restore();

    if (!this.showHelpers) return;

    // 2. Helper Icons for Lights, Spatial Fields, Cameras, Nulls
    for (const ht of this._collectHelperTargets(ev, metrics)) {
      const l = ht.layer;
      const isSel = this.app.project.selectedLayerIds.includes(l.id);
      ctx.save();
      if (l.type === 'field') {
        const f = ev.fieldsByLayerId.get(l.id);
        const radProj = projectWorldToComp(ev.activeCam.vpMat, [f.position[0] + f.radius, f.position[1], f.position[2]], comp.width, comp.height);
        const radPx = clamp(radProj ? Math.abs(this.compToScreen(radProj.x, radProj.y, metrics)[0] - ht.sx) : 45, 16, 260);
        ctx.strokeStyle = isSel ? 'rgba(192, 132, 252, 0.78)' : 'rgba(168, 85, 247, 0.18)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.arc(ht.sx, ht.sy, radPx, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        if (isSel) {
          ctx.fillStyle = '#c084fc';
          ctx.beginPath(); ctx.arc(ht.sx, ht.sy, 4.5, 0, Math.PI * 2); ctx.fill();
          ctx.font = '11px sans-serif';
          const lx = ht.sx + radPx * 0.71 + 6;
          const ly = ht.sy - radPx * 0.71;
          ctx.fillText(f.type === 'vortex' ? '旋涡场' : f.type === 'noise' ? '噪声场' : '衰减场', lx, ly);
        }
      } else if (l.type === 'light') {
        ctx.strokeStyle = isSel ? '#ffd166' : 'rgba(255, 209, 102, 0.42)';
        ctx.fillStyle = 'rgba(255, 209, 102, 0.2)';
        ctx.beginPath(); ctx.arc(ht.sx, ht.sy, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.font = '10px sans-serif';
        ctx.fillStyle = isSel ? '#ffd166' : 'rgba(255, 209, 102, 0.65)';
        ctx.fillText(l.name, ht.sx + 9, ht.sy + 3);
      } else if (l.type === 'null' && isSel) {
        ctx.strokeStyle = '#ff6b6b';
        ctx.strokeRect(ht.sx - 6, ht.sy - 6, 12, 12);
      }
      ctx.restore();
    }

    // 3. Selected Layer Gizmos, Motion Paths, Bezier Nodes, Puppet Pins
    const tNow = ev.time;
    const selLayers = comp.layers.filter((l) =>
      this.app.project.selectedLayerIds.includes(l.id) &&
      tNow >= (l.inPoint ?? 0) &&
      tNow <= (l.outPoint ?? comp.duration)
    );
    for (const layer of selLayers) {
      const h = ev.hierarchy.get(layer.id);
      if (!h) continue;

      // Bounding box & Transform handles
      const bbox = this._getLayerScreenBox(ev, layer, metrics);
      if (bbox) {
        ctx.save();
        ctx.strokeStyle = '#3b9eff';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(bbox.minX, bbox.minY, bbox.maxX - bbox.minX, bbox.maxY - bbox.minY);

        // Corner scale squares
        ctx.fillStyle = '#ffffff';
        for (const [cx, cy] of [[bbox.minX, bbox.minY], [bbox.maxX, bbox.minY], [bbox.maxX, bbox.maxY], [bbox.minX, bbox.maxY]]) {
          ctx.fillRect(cx - 3.5, cy - 3.5, 7, 7);
          ctx.strokeRect(cx - 3.5, cy - 3.5, 7, 7);
        }

        // Rotation handle
        const rx = (bbox.minX + bbox.maxX) * 0.5;
        const ry = bbox.minY - 24;
        ctx.beginPath(); ctx.moveTo(rx, bbox.minY); ctx.lineTo(rx, ry); ctx.stroke();
        ctx.beginPath(); ctx.arc(rx, ry, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      }

      // Anchor crosshair
      const origProj = projectWorldToComp(ev.activeCam.vpMat, h.worldOrigin, comp.width, comp.height);
      if (origProj) {
        const [ox, oy] = this.compToScreen(origProj.x, origProj.y, metrics);
        ctx.save();
        ctx.strokeStyle = '#ff9638';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(ox, oy, 6, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ox - 9, oy); ctx.lineTo(ox + 9, oy);
        ctx.moveTo(ox, oy - 9); ctx.lineTo(ox, oy + 9);
        ctx.stroke();

        // 3D XYZ Axis arrows
        if (h.is3D) {
          const axes = [
            ['X', '#ff4d4d', mat4TransformPoint(h.worldMat, [95, 0, 0])],
            ['Y', '#4ade80', mat4TransformPoint(h.worldMat, [0, -95, 0])],
            ['Z', '#3b9eff', mat4TransformPoint(h.worldMat, [0, 0, -95])],
          ];
          for (const [label, col, tip] of axes) {
            const tp = projectWorldToComp(ev.activeCam.vpMat, tip, comp.width, comp.height);
            if (!tp) continue;
            const [tx, ty] = this.compToScreen(tp.x, tp.y, metrics);
            ctx.strokeStyle = col;
            ctx.fillStyle = col;
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(tx, ty); ctx.stroke();
            ctx.beginPath(); ctx.arc(tx, ty, 4, 0, Math.PI * 2); ctx.fill();
            ctx.font = 'bold 11px sans-serif';
            ctx.fillText(label, tx + 6, ty + 4);
          }
        }
        ctx.restore();
      }

      // Spatial Motion Path & Tangents
      const posProp = layer.transform?.position;
      if (posProp?.animated && posProp.keyframes.length >= 2) {
        const parentH = layer.parentId ? ev.hierarchy.get(layer.parentId) : null;
        const toWorld = (cp) => {
          if (parentH) return mat4TransformPoint(parentH.worldMat, [cp[0], cp[1], cp[2] || 0]);
          return [cp[0] - comp.width * 0.5, comp.height * 0.5 - cp[1], -(cp[2] || 0)];
        };
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 193, 7, 0.8)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < posProp.keyframes.length - 1; i++) {
          const k0 = posProp.keyframes[i];
          const k1 = posProp.keyframes[i + 1];
          const lut = buildSpatialSegmentLUT(k0, k1);
          ctx.beginPath();
          const steps = 20;
          for (let s = 0; s <= steps; s++) {
            const pt = evalSpatialLUT(lut, s / steps);
            const p = projectWorldToComp(ev.activeCam.vpMat, toWorld(pt), comp.width, comp.height);
            if (!p) continue;
            const [sx, sy] = this.compToScreen(p.x, p.y, metrics);
            if (s === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
          }
          ctx.stroke();
        }
        // Keyframe diamonds & Spatial handles
        for (const k of posProp.keyframes) {
          const kp = projectWorldToComp(ev.activeCam.vpMat, toWorld(k.value), comp.width, comp.height);
          if (!kp) continue;
          const [kx, ky] = this.compToScreen(kp.x, kp.y, metrics);
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(kx - 3.5, ky - 3.5, 7, 7);

          for (const hOff of [k.spatialIn, k.spatialOut]) {
            if (!hOff || Math.hypot(hOff[0], hOff[1], hOff[2] || 0) < 2) continue;
            const hp = projectWorldToComp(ev.activeCam.vpMat, toWorld([k.value[0] + hOff[0], k.value[1] + hOff[1], (k.value[2] || 0) + (hOff[2] || 0)]), comp.width, comp.height);
            if (!hp) continue;
            const [hx, hy] = this.compToScreen(hp.x, hp.y, metrics);
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
            ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(hx, hy); ctx.stroke();
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath(); ctx.arc(hx, hy, 4, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.restore();
      }

      // Bezier Shape Path Vertices & Tangents
      if (layer.type === 'shape' && !layer.shape?.sourceNodeOutputId && layer.shape?.path?.value?.contours) {
        ctx.save();
        for (const c of layer.shape.path.value.contours) {
          for (const pt of c.points || []) {
            const vp = projectWorldToComp(ev.activeCam.vpMat, mat4TransformPoint(h.worldMat, [pt.x, pt.y, 0]), comp.width, comp.height);
            if (!vp) continue;
            const [vx, vy] = this.compToScreen(vp.x, vp.y, metrics);
            for (const [ox, oy] of [[pt.inX || 0, pt.inY || 0], [pt.outX || 0, pt.outY || 0]]) {
              if (Math.hypot(ox, oy) < 2) continue;
              const hp = projectWorldToComp(ev.activeCam.vpMat, mat4TransformPoint(h.worldMat, [pt.x + ox, pt.y + oy, 0]), comp.width, comp.height);
              if (!hp) continue;
              const [hx, hy] = this.compToScreen(hp.x, hp.y, metrics);
              ctx.strokeStyle = 'rgba(96, 165, 250, 0.8)';
              ctx.beginPath(); ctx.moveTo(vx, vy); ctx.lineTo(hx, hy); ctx.stroke();
              ctx.fillStyle = '#60a5fa';
              ctx.beginPath(); ctx.arc(hx, hy, 3.5, 0, Math.PI * 2); ctx.fill();
            }
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#3b9eff';
            ctx.fillRect(vx - 3.5, vy - 3.5, 7, 7);
            ctx.strokeRect(vx - 3.5, vy - 3.5, 7, 7);
          }
        }
        ctx.restore();
      }

      // Puppet Pins on 3D Mesh
      if (layer.type === 'mesh3d') {
        const mInfo = ev.mesh3dMap.get(layer.id);
        if (mInfo?.pins?.length) {
          ctx.save();
          for (const pin of mInfo.pins) {
            const wp = mat4TransformPoint(h.meshWorldMat, [pin.pos[0], -(pin.pos[1] || 0), pin.pos[2] || 0]);
            const p = projectWorldToComp(ev.activeCam.vpMat, wp, comp.width, comp.height);
            if (!p) continue;
            const [px, py] = this.compToScreen(p.x, p.y, metrics);
            ctx.fillStyle = '#facc15';
            ctx.strokeStyle = '#111827';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.font = '11px sans-serif';
            ctx.fillStyle = '#fde047';
            ctx.fillText(pin.name, px + 9, py + 4);
          }
          ctx.restore();
        }
      }
    }

    // 4. Marquee Selection Box
    if (this.dragState?.kind === 'marquee') {
      const [x0, y0] = this.dragState.startScreen;
      const [x1, y1] = this.dragState.curScreen;
      ctx.save();
      ctx.fillStyle = 'rgba(59, 158, 255, 0.14)';
      ctx.strokeStyle = '#3b9eff';
      ctx.setLineDash([4, 3]);
      ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      ctx.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      ctx.restore();
    }
  }
}
