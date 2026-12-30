// Synchronized AE Timeline & Value/Speed Curve Graph Editor
// Supports layer switches (Visible, Lock, 3D, Motion Blur, Parent preserving world, Blend Mode, Track Matte),
// clip in/out trimming, expandable animated property rows, keyframe marquee box selection, dragging, snapping,
// copy/paste, delete, proportional time-stretching, work area looping, Value/Speed Curve Editor & Expression Curve overlay!

import { clamp, lerp } from '../math/vecMat.js';
import {
  nextKfId,
  cloneValue,
  sortKeyframes,
  evaluateKeyframesOnly,
  evaluatePropSpeed,
  applyEasyEaseToKeyframes,
  setKeyframesInterpMode,
  stretchSelectedKeyframes
} from '../core/animation.js';
import { evaluateProp } from '../core/expression.js';
import { setLayerParentPreservingWorld, canSetLayerParent } from '../core/model.js';

const ROW_H = 28;
const RULER_H = 30;

export class TimelineAndCurveEditor {
  constructor(app) {
    this.app = app;
    this.layerListEl = document.getElementById('timeline-layer-list');
    this.trackCanvas = document.getElementById('timeline-track-canvas');
    this.trackCtx = this.trackCanvas.getContext('2d');
    this.curveCanvas = document.getElementById('curve-editor-canvas');
    this.curveCtx = this.curveCanvas.getContext('2d');

    this.zoom = 1.0;          // 1.0 fits full duration cleanly
    this.scrollTime = 0.0;
    this.scrollY = 0;
    this.snapping = true;

    this.expandedLayerIds = new Set(['lyr_forged_char', 'lyr_hammer_ctrl', 'lyr_main_cam']);
    this.selectedKeyframes = new Map(); // key: `${layerId}|${propId}` -> Set<kfId>
    this.clipboardKeyframes = [];

    // Curve Editor state
    this.curveMode = 'value'; // 'value' | 'speed'
    this.activeCurveTarget = null; // { layerId, propId, label, prop }

    this._rowsCache = [];
    this._trackDrag = null;
    this._curveDrag = null;

    this._bindEvents();
  }

  getVisibleTimeSpan(comp) {
    const dur = Math.max(1, comp?.duration || 15);
    const span = dur / clamp(this.zoom, 0.5, 10);
    const start = clamp(this.scrollTime, 0, Math.max(0, dur - span));
    return { start, end: start + span, span };
  }

  timeToX(comp, t, width) {
    const { start, span } = this.getVisibleTimeSpan(comp);
    return ((t - start) / span) * (width - 28) + 14;
  }

  xToTime(comp, x, width) {
    const { start, span } = this.getVisibleTimeSpan(comp);
    const raw = start + ((x - 14) / Math.max(10, width - 28)) * span;
    return clamp(raw, 0, comp.duration);
  }

  snapTime(comp, t, excludeKfSet = null) {
    if (!this.snapping || !comp) return t;
    const fps = comp.fps || 30;
    const snapTol = 0.14 / this.zoom;
    const candidates = [0, comp.duration, comp.workAreaStart, comp.workAreaEnd, this.app.currentTime];
    for (const r of this._rowsCache) {
      if (r.kind === 'prop' && r.prop?.keyframes) {
        for (const k of r.prop.keyframes) {
          if (excludeKfSet && excludeKfSet.has(k.id)) continue;
          candidates.push(k.time);
        }
      } else if (r.kind === 'layer') {
        candidates.push(r.layer.inPoint ?? 0, r.layer.outPoint ?? comp.duration);
      }
    }
    let best = t, bestD = snapTol;
    for (const c of candidates) {
      const d = Math.abs(c - t);
      if (d < bestD) { bestD = d; best = c; }
    }
    if (best !== t) return best;
    return Math.round(t * fps) / fps;
  }

  // Enumerate all visible rows (each layer + its expanded animatable properties)
  buildTimelineRows(comp) {
    const rows = [];
    if (!comp) return rows;
    for (const layer of comp.layers) {
      rows.push({ kind: 'layer', layer });
      if (this.expandedLayerIds.has(layer.id)) {
        for (const pEntry of this.getLayerAnimatableProps(comp, layer)) {
          // Show animated properties, expression properties, or primary transform props
          if (pEntry.prop.animated || pEntry.prop.expressionEnabled || pEntry.alwaysShow) {
            rows.push({ kind: 'prop', layer, ...pEntry });
          }
        }
      }
    }
    this._rowsCache = rows;
    return rows;
  }

  getLayerAnimatableProps(comp, layer) {
    const list = [];
    const tr = layer.transform;
    if (tr && layer.type !== 'audio') {
      list.push({ propId: 'transform.position', label: '位置 Position', prop: tr.position, alwaysShow: true });
      list.push({ propId: 'transform.scale', label: '缩放 Scale', prop: tr.scale, alwaysShow: false });
      if (layer.threeD) {
        list.push({ propId: 'transform.rotationX', label: 'X 旋转', prop: tr.rotationX, alwaysShow: false });
        list.push({ propId: 'transform.rotationY', label: 'Y 旋转', prop: tr.rotationY, alwaysShow: false });
      }
      list.push({ propId: 'transform.rotationZ', label: layer.threeD ? 'Z 旋转' : '旋转 Rotation', prop: tr.rotationZ, alwaysShow: true });
      list.push({ propId: 'transform.opacity', label: '不透明度 Opacity', prop: tr.opacity, alwaysShow: true });
      list.push({ propId: 'transform.anchorPoint', label: '锚点 Anchor', prop: tr.anchorPoint, alwaysShow: false });
    }
    if (layer.material) {
      list.push({ propId: 'material.baseColor', label: '材质基础色', prop: layer.material.baseColor, alwaysShow: false });
      list.push({ propId: 'material.metallic', label: '金属度 Metallic', prop: layer.material.metallic, alwaysShow: false });
      list.push({ propId: 'material.roughness', label: '粗糙度 Roughness', prop: layer.material.roughness, alwaysShow: false });
      list.push({ propId: 'material.emissiveIntensity', label: '自发光强度', prop: layer.material.emissiveIntensity, alwaysShow: true });
    }
    if (layer.extrude) {
      list.push({ propId: 'extrude.depth', label: '挤出深度', prop: layer.extrude.depth, alwaysShow: false });
      list.push({ propId: 'extrude.bevel', label: '倒角尺寸', prop: layer.extrude.bevel, alwaysShow: false });
      list.push({ propId: 'extrude.bendAngle', label: '三维弯曲角', prop: layer.extrude.bendAngle, alwaysShow: false });
      list.push({ propId: 'extrude.twistAngle', label: '三维扭转角', prop: layer.extrude.twistAngle, alwaysShow: false });
    }
    if (layer.camera) {
      list.push({ propId: 'camera.target', label: '目标点 Target', prop: layer.camera.target, alwaysShow: true });
      list.push({ propId: 'camera.fov', label: '视角 FOV', prop: layer.camera.fov, alwaysShow: false });
      list.push({ propId: 'camera.focusDistance', label: '对焦距离', prop: layer.camera.focusDistance, alwaysShow: true });
      list.push({ propId: 'camera.aperture', label: '景深光圈', prop: layer.camera.aperture, alwaysShow: true });
    }
    if (layer.light) {
      list.push({ propId: 'light.intensity', label: '灯光强度', prop: layer.light.intensity, alwaysShow: true });
      list.push({ propId: 'light.color', label: '灯光颜色', prop: layer.light.color, alwaysShow: false });
    }
    if (layer.precomp?.timeRemapEnabled) {
      list.push({ propId: 'precomp.timeRemap', label: '时间重映射', prop: layer.precomp.timeRemap, alwaysShow: true });
    }
    if (layer.particleData) {
      layer.particleData.emitters.forEach((em, idx) => {
        list.push({ propId: `emitter.${idx}.rate`, label: `${em.name} 速率`, prop: em.rate, alwaysShow: true });
        list.push({ propId: `emitter.${idx}.speed`, label: `${em.name} 初速度`, prop: em.initialSpeed, alwaysShow: false });
      });
    }
    if (layer.shapeData) {
      layer.shapeData.operators.forEach((op, idx) => {
        if (op.type === 'trim') {
          list.push({ propId: `op.${idx}.start`, label: '修剪起点%', prop: op.start, alwaysShow: true });
          list.push({ propId: `op.${idx}.end`, label: '修剪终点%', prop: op.end, alwaysShow: true });
          list.push({ propId: `op.${idx}.offset`, label: '修剪偏移', prop: op.offset, alwaysShow: false });
        } else if (op.type === 'repeater') {
          list.push({ propId: `op.${idx}.copies`, label: '重复份数', prop: op.copies, alwaysShow: true });
        } else if (op.type === 'morph') {
          list.push({ propId: `op.${idx}.factor`, label: '路径形变%', prop: op.factor, alwaysShow: true });
        }
      });
    }
    if (layer.effects?.length) {
      layer.effects.forEach((fx) => {
        for (const [pk, pObj] of Object.entries(fx.params || {})) {
          list.push({ propId: `effect.${fx.id}.${pk}`, label: `${fx.name} · ${pk}`, prop: pObj, alwaysShow: pObj.animated });
        }
      });
    }
    if (layer.audioData) {
      list.push({ propId: 'audio.volume', label: '音色音量', prop: layer.audioData.volume, alwaysShow: true });
      list.push({ propId: 'audio.pitch', label: '音高基频', prop: layer.audioData.pitch, alwaysShow: false });
    }
    void comp;
    return list;
  }

  _bindEvents() {
    // Sync vertical scroll between left DOM layer table and right timeline canvas
    this.layerListEl.addEventListener('scroll', () => {
      this.scrollY = this.layerListEl.scrollTop;
      this.renderTracksCanvas();
    });

    this.trackCanvas.addEventListener('wheel', (e) => {
      const comp = this.app.getActiveComp();
      if (!comp) return;
      if (e.ctrlKey || e.altKey) {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
        this.zoom = clamp(this.zoom * factor, 0.5, 10);
        this.renderTracksCanvas();
      } else {
        this.layerListEl.scrollTop += e.deltaY;
        this.scrollY = this.layerListEl.scrollTop;
        this.renderTracksCanvas();
      }
    }, { passive: false });

    this.trackCanvas.addEventListener('pointerdown', (e) => this._onTrackPointerDown(e));
    window.addEventListener('pointermove', (e) => this._onTrackPointerMove(e));
    window.addEventListener('pointerup', () => this._onTrackPointerUp());

    this.curveCanvas.addEventListener('pointerdown', (e) => this._onCurvePointerDown(e));
    window.addEventListener('pointermove', (e) => this._onCurvePointerMove(e));
    window.addEventListener('pointerup', () => this._onCurvePointerUp());
  }

  // Render Left Layer Table DOM (rebuild only when structural change occurs, or update active selection classes)
  renderLayerListDOM() {
    const comp = this.app.getActiveComp();
    const project = this.app.project;
    if (!comp || !this.layerListEl) return;

    const rows = this.buildTimelineRows(comp);
    const frag = document.createDocumentFragment();

    // Sticky Column Header matching RULER_H
    const header = document.createElement('div');
    header.className = 'tl-header-row';
    header.style.height = `${RULER_H}px`;
    header.innerHTML = `
      <span class="tl-col-sw" title="显示 / 锁定 / 展开">显 锁</span>
      <span class="tl-col-name">图层 / 动画属性 (${comp.layers.length})</span>
      <span class="tl-col-3d" title="三维开关 / 运动模糊">3D MB</span>
      <span class="tl-col-parent">父级跟随</span>
      <span class="tl-col-blend">混合 / 遮罩</span>
    `;
    frag.appendChild(header);

    const typeIcons = {
      shape: '◈', text: '字', null: '⊹', adjustment: '◐', precomp: '▣',
      camera: '🎥', light: '☀', extrude3d: '⬡', particle: '✦', audio: '♪', field: '◎'
    };

    rows.forEach((row) => {
      const el = document.createElement('div');
      el.style.height = `${ROW_H}px`;

      if (row.kind === 'layer') {
        const l = row.layer;
        const isSel = this.app.selectedLayerIds.includes(l.id);
        const isExp = this.expandedLayerIds.has(l.id);
        el.className = `tl-layer-row ${isSel ? 'is-selected' : ''} type-${l.type}`;

        const parentOpts = [`<option value="">无 (根空间)</option>`];
        for (const cand of comp.layers) {
          if (cand.id === l.id || cand.type === 'audio') continue;
          if (!canSetLayerParent(comp, l.id, cand.id)) continue;
          parentOpts.push(`<option value="${cand.id}" ${l.parentId === cand.id ? 'selected' : ''}>${cand.name.slice(0, 11)}</option>`);
        }

        el.innerHTML = `
          <div class="tl-col-sw">
            <button type="button" class="tl-icon-btn ${l.visible ? 'is-on' : ''}" data-act="vis" title="显示/隐藏图层">${l.visible ? '👁' : '·'}</button>
            <button type="button" class="tl-icon-btn ${l.locked ? 'is-warn' : ''}" data-act="lock" title="锁定图层">${l.locked ? '🔒' : '·'}</button>
            <button type="button" class="tl-icon-btn" data-act="exp" title="展开关键帧属性">${isExp ? '▾' : '▸'}</button>
          </div>
          <div class="tl-col-name" data-act="select" title="点击选择（Shift多选，双击重命名/进入预合成）">
            <span class="tl-badge">${typeIcons[l.type] || '•'}</span>
            <span class="tl-title">${this._escape(l.name)}</span>
          </div>
          <div class="tl-col-3d">
            <button type="button" class="tl-mini-toggle ${l.threeD ? 'is-on' : ''}" data-act="3d" title="2D/3D三维空间开关">3D</button>
            <button type="button" class="tl-mini-toggle ${l.motionBlur ? 'is-on' : ''}" data-act="mb" title="图层运动模糊开关">M</button>
          </div>
          <div class="tl-col-parent">
            <select class="tl-mini-select" data-act="parent" aria-label="父级图层">${parentOpts.join('')}</select>
          </div>
          <div class="tl-col-blend">
            <select class="tl-mini-select" data-act="blend" aria-label="混合模式" title="混合模式">
              <option value="normal" ${l.blendMode === 'normal' ? 'selected' : ''}>正常</option>
              <option value="add" ${l.blendMode === 'add' ? 'selected' : ''}>相加</option>
              <option value="screen" ${l.blendMode === 'screen' ? 'selected' : ''}>滤色</option>
              <option value="multiply" ${l.blendMode === 'multiply' ? 'selected' : ''}>正片叠底</option>
              <option value="overlay" ${l.blendMode === 'overlay' ? 'selected' : ''}>叠加</option>
            </select>
            <select class="tl-mini-select" data-act="matte" aria-label="轨道遮罩" title="轨道遮罩 (使用上方图层)">
              <option value="none" ${l.trackMatte === 'none' ? 'selected' : ''}>无遮罩</option>
              <option value="alpha" ${l.trackMatte === 'alpha' ? 'selected' : ''}>Alpha</option>
              <option value="alphaInverted" ${l.trackMatte === 'alphaInverted' ? 'selected' : ''}>Alpha反</option>
              <option value="luma" ${l.trackMatte === 'luma' ? 'selected' : ''}>亮度</option>
              <option value="lumaInverted" ${l.trackMatte === 'lumaInverted' ? 'selected' : ''}>亮度反</option>
            </select>
          </div>
        `;

        el.addEventListener('click', (ev) => {
          const btn = ev.target.closest('[data-act]');
          if (!btn) return;
          const act = btn.dataset.act;
          if (act === 'select') {
            if (ev.shiftKey || ev.ctrlKey || ev.metaKey) {
              const s = new Set(this.app.selectedLayerIds);
              if (s.has(l.id)) s.delete(l.id); else s.add(l.id);
              this.app.selectLayers([...s]);
            } else {
              this.app.selectLayers([l.id]);
            }
          } else if (act === 'vis') {
            this.app.history.recordImmediate(project, () => { l.visible = !l.visible; }, '切换图层可见性');
            this.app.requestRender(true);
          } else if (act === 'lock') {
            this.app.history.recordImmediate(project, () => { l.locked = !l.locked; }, '切换图层锁定');
            this.app.requestRender(true);
          } else if (act === 'exp') {
            if (this.expandedLayerIds.has(l.id)) this.expandedLayerIds.delete(l.id);
            else this.expandedLayerIds.add(l.id);
            this.renderLayerListDOM();
            this.renderTracksCanvas();
          } else if (act === '3d') {
            if (!['extrude3d', 'camera', 'light', 'particle', 'audio'].includes(l.type)) {
              this.app.history.recordImmediate(project, () => { l.threeD = !l.threeD; }, '切换图层三维开关');
              this.app.requestRender(true);
            }
          } else if (act === 'mb') {
            this.app.history.recordImmediate(project, () => { l.motionBlur = !l.motionBlur; }, '切换图层运动模糊');
            this.app.requestRender(true);
          }
        });

        el.addEventListener('dblclick', (ev) => {
          if (ev.target.closest('select,button')) return;
          if (l.type === 'precomp' && l.precomp?.compId) {
            this.app.setActiveComp(l.precomp.compId);
          } else {
            this.app.openRenameLayerDialog(l);
          }
        });

        el.querySelectorAll('select[data-act]').forEach((sel) => {
          sel.addEventListener('change', () => {
            const act = sel.dataset.act;
            if (act === 'parent') {
              this.app.history.recordImmediate(project, () => {
                setLayerParentPreservingWorld(project, comp, l, sel.value || null, this.app.currentTime);
              }, '更改父级并保留当前画面');
            } else if (act === 'blend') {
              this.app.history.recordImmediate(project, () => { l.blendMode = sel.value; }, '更改混合模式');
            } else if (act === 'matte') {
              this.app.history.recordImmediate(project, () => { l.trackMatte = sel.value; }, '更改轨道遮罩');
            }
            this.app.requestRender(true);
          });
        });
      } else {
        // Expanded Property Row
        const isCurveActive =
          this.activeCurveTarget &&
          this.activeCurveTarget.layerId === row.layer.id &&
          this.activeCurveTarget.propId === row.propId;

        el.className = `tl-prop-row ${isCurveActive ? 'is-curve-target' : ''}`;
        const hasExp = row.prop.expressionEnabled;
        el.innerHTML = `
          <div class="tl-prop-indent">
            <button type="button" class="tl-kf-dot ${row.prop.animated ? 'is-on' : ''}" data-act="addkf" title="在当前时刻打关键帧">◆</button>
            <span class="tl-prop-label">${this._escape(row.label)}</span>
            ${hasExp ? '<span class="tl-exp-tag" title="已启用表达式">fx</span>' : ''}
            <button type="button" class="tl-curve-link" data-act="opencurve" title="在曲线视图中查看与编辑">曲线</button>
          </div>
        `;
        el.addEventListener('click', (ev) => {
          const act = ev.target.closest('[data-act]')?.dataset.act;
          this.activeCurveTarget = {
            layerId: row.layer.id,
            propId: row.propId,
            label: `${row.layer.name} · ${row.label}`,
            prop: row.prop
          };
          if (act === 'addkf') {
            this.app.history.recordImmediate(project, () => {
              row.prop.animated = true;
              const curV = evaluateKeyframesOnly(row.prop, this.app.currentTime);
              const existing = row.prop.keyframes.find((k) => Math.abs(k.time - this.app.currentTime) < 1e-4);
              if (existing) {
                row.prop.keyframes = row.prop.keyframes.filter((k) => k !== existing);
              } else {
                row.prop.keyframes.push({
                  id: nextKfId(),
                  time: this.app.currentTime,
                  value: cloneValue(curV),
                  inInterp: 'bezier',
                  outInterp: 'bezier',
                  outEase: [0.3333, 0],
                  inEase: [0.6667, 1],
                  spatialIn: row.prop.isSpatial ? [0, 0, 0] : null,
                  spatialOut: row.prop.isSpatial ? [0, 0, 0] : null,
                  spatialContinuous: true
                });
                sortKeyframes(row.prop);
              }
            }, '添加/移除关键帧');
            this.app.requestRender(true);
          } else if (act === 'opencurve') {
            this.app.switchBottomTab('curve');
          }
          this.renderCurveCanvas();
          this.renderLayerListDOM();
        });
      }

      frag.appendChild(el);
    });

    const prevScroll = this.layerListEl.scrollTop;
    this.layerListEl.innerHTML = '';
    this.layerListEl.appendChild(frag);
    this.layerListEl.scrollTop = prevScroll;
  }

  // Render Right Timeline Tracks, Clips, In/Out Handles, Audio Triggers, Keyframe Diamonds & Playhead
  renderTracksCanvas() {
    const comp = this.app.getActiveComp();
    if (!comp || !this.trackCanvas) return;

    const rect = this.trackCanvas.parentElement.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(160, Math.floor(rect.height));
    if (this.trackCanvas.width !== w || this.trackCanvas.height !== h) {
      this.trackCanvas.width = w;
      this.trackCanvas.height = h;
    }

    const ctx = this.trackCtx;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#11141b';
    ctx.fillRect(0, 0, w, h);

    const rows = this._rowsCache.length ? this._rowsCache : this.buildTimelineRows(comp);
    const { start, end, span } = this.getVisibleTimeSpan(comp);

    // 1. Draw Rows Background, Layer Clip Bars & Keyframe Diamonds
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, RULER_H, w, h - RULER_H);
    ctx.clip();

    // Stage Guide Tint Bands for 15s Forged Demo
    if (comp.id === 'comp_main_forge') {
      const stages = [
        { t0: 0, t1: 3.6, col: 'rgba(251, 191, 36, 0.035)' },
        { t0: 3.6, t1: 6.8, col: 'rgba(249, 115, 22, 0.04)' },
        { t0: 6.8, t1: 11.2, col: 'rgba(244, 63, 94, 0.05)' },
        { t0: 11.2, t1: 15.0, col: 'rgba(56, 189, 248, 0.035)' }
      ];
      for (const st of stages) {
        const x0 = this.timeToX(comp, st.t0, w);
        const x1 = this.timeToX(comp, st.t1, w);
        ctx.fillStyle = st.col;
        ctx.fillRect(x0, RULER_H, x1 - x0, h - RULER_H);
      }
    }

    // Vertical time grid lines
    const tickStep = span <= 4 ? 0.25 : span <= 8 ? 0.5 : 1.0;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
    ctx.lineWidth = 1;
    for (let t = Math.ceil(start / tickStep) * tickStep; t <= end + 1e-4; t += tickStep) {
      const x = Math.round(this.timeToX(comp, t, w)) + 0.5;
      ctx.beginPath(); ctx.moveTo(x, RULER_H); ctx.lineTo(x, h); ctx.stroke();
    }

    for (let i = 0; i < rows.length; i++) {
      const y = RULER_H + i * ROW_H - this.scrollY;
      if (y + ROW_H < RULER_H || y > h) continue;
      const row = rows[i];

      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.015)' : 'transparent';
      ctx.fillRect(0, y, w, ROW_H);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.beginPath(); ctx.moveTo(0, y + ROW_H + 0.5); ctx.lineTo(w, y + ROW_H + 0.5); ctx.stroke();

      if (row.kind === 'layer') {
        const l = row.layer;
        const isSel = this.app.selectedLayerIds.includes(l.id);
        const inX = this.timeToX(comp, l.inPoint ?? 0, w);
        const outX = this.timeToX(comp, l.outPoint ?? comp.duration, w);
        const barW = Math.max(4, outX - inX);

        const barColors = {
          extrude3d: '#c2410c',
          particle: '#be185d',
          camera: '#0369a1',
          light: '#a16207',
          precomp: '#4338ca',
          adjustment: '#6d28d9',
          shape: '#0f766e',
          text: '#b45309',
          audio: '#15803d',
          null: '#334155',
          field: '#7e22ce'
        };

        ctx.fillStyle = barColors[l.type] || '#334155';
        ctx.globalAlpha = l.visible ? (isSel ? 0.92 : 0.68) : 0.25;
        ctx.beginPath();
        ctx.roundRect(inX, y + 5, barW, ROW_H - 10, 4);
        ctx.fill();
        ctx.globalAlpha = 1.0;

        if (isSel) {
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }

        // In/Out Trim Handles
        ctx.fillStyle = 'rgba(248, 250, 252, 0.75)';
        ctx.fillRect(inX, y + 5, 3.5, ROW_H - 10);
        ctx.fillRect(outX - 3.5, y + 5, 3.5, ROW_H - 10);

        // Draw Audio Accent Peaks directly on Audio Layer bars!
        if (l.type === 'audio' && l.audioData?.events?.length) {
          ctx.fillStyle = '#86efac';
          for (const ev of l.audioData.events) {
            const ex = this.timeToX(comp, ev.time, w);
            if (ex >= inX && ex <= outX) {
              ctx.fillRect(ex - 1.5, y + 7, 3, ROW_H - 14);
            }
          }
        }
      } else if (row.kind === 'prop') {
        const propKey = `${row.layer.id}|${row.propId}`;
        const selSet = this.selectedKeyframes.get(propKey);
        const kfs = row.prop.keyframes || [];
        let minSelX = Infinity, maxSelX = -Infinity, selCount = 0;

        for (const k of kfs) {
          const kx = this.timeToX(comp, k.time, w);
          const ky = y + ROW_H * 0.5;
          const isKfSel = selSet ? selSet.has(k.id) : false;
          if (isKfSel) {
            minSelX = Math.min(minSelX, kx);
            maxSelX = Math.max(maxSelX, kx);
            selCount++;
          }

          ctx.fillStyle = isKfSel ? '#fbbf24' : '#cbd5e1';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.2;

          if (k.outInterp === 'hold') {
            // Square icon for Hold keyframe
            ctx.fillRect(kx - 4.5, ky - 4.5, 9, 9);
            ctx.strokeRect(kx - 4.5, ky - 4.5, 9, 9);
          } else if (k.inInterp === 'bezier' || k.outInterp === 'bezier') {
            // Hourglass / Circle-Diamond for Bezier Easy Ease
            ctx.beginPath();
            ctx.arc(kx, ky, 4.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else {
            // Classic AE Diamond for Linear keyframe
            ctx.beginPath();
            ctx.moveTo(kx, ky - 5.5);
            ctx.lineTo(kx + 5.5, ky);
            ctx.lineTo(kx, ky + 5.5);
            ctx.lineTo(kx - 5.5, ky);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }

        // Draw proportional time-stretch bracket if >= 2 keyframes selected on this track
        if (selCount >= 2 && maxSelX > minSelX + 4) {
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
          ctx.strokeRect(minSelX - 7, y + 4, maxSelX - minSelX + 14, ROW_H - 8);
          // Right stretch tab
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(maxSelX + 5, y + 6, 4, ROW_H - 12);
        }
      }
    }

    // Marquee Selection Box
    if (this._trackDrag?.kind === 'marquee') {
      const m = this._trackDrag;
      const rx = Math.min(m.x0, m.x1), ry = Math.min(m.y0, m.y1);
      const rw = Math.abs(m.x1 - m.x0), rh = Math.abs(m.y1 - m.y0);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
    }

    ctx.restore();

    // 2. Top Time Ruler & Work Area Bracket
    ctx.fillStyle = '#181c26';
    ctx.fillRect(0, 0, w, RULER_H);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.beginPath(); ctx.moveTo(0, RULER_H - 0.5); ctx.lineTo(w, RULER_H - 0.5); ctx.stroke();

    // Work Area bar
    const wa0 = this.timeToX(comp, comp.workAreaStart ?? 0, w);
    const wa1 = this.timeToX(comp, comp.workAreaEnd ?? comp.duration, w);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.fillRect(wa0, 0, Math.max(2, wa1 - wa0), 7);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(wa0, 0, 4, 9);
    ctx.fillRect(wa1 - 4, 0, 4, 9);

    // Ruler Time Labels
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px ui-monospace, monospace';
    ctx.textAlign = 'center';
    for (let t = Math.ceil(start / tickStep) * tickStep; t <= end + 1e-4; t += tickStep) {
      const x = this.timeToX(comp, t, w);
      const isMajor = Math.abs(t - Math.round(t)) < 1e-3;
      ctx.strokeStyle = isMajor ? '#64748b' : '#334155';
      ctx.beginPath();
      ctx.moveTo(x, isMajor ? 18 : 23);
      ctx.lineTo(x, RULER_H);
      ctx.stroke();
      if (isMajor || span <= 5) {
        ctx.fillText(`${t.toFixed(span <= 5 ? 1 : 0)}s`, x, 16);
      }
    }

    // 3. Playhead (CTI)
    const ctiX = this.timeToX(comp, this.app.currentTime, w);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ctiX, 6);
    ctx.lineTo(ctiX, h);
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(ctiX - 6, 3);
    ctx.lineTo(ctiX + 6, 3);
    ctx.lineTo(ctiX + 6, 11);
    ctx.lineTo(ctiX, 17);
    ctx.lineTo(ctiX - 6, 11);
    ctx.closePath();
    ctx.fill();
  }

  _onTrackPointerDown(e) {
    if (e.button !== 0) return;
    this.app.soundEngine.unlock();
    const comp = this.app.getActiveComp();
    const project = this.app.project;
    if (!comp) return;

    const rect = this.trackCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const w = this.trackCanvas.width;

    // 1. Clicked Ruler -> Work Area handles or Scrub Playhead
    if (y <= RULER_H) {
      const wa0 = this.timeToX(comp, comp.workAreaStart ?? 0, w);
      const wa1 = this.timeToX(comp, comp.workAreaEnd ?? comp.duration, w);
      if (y <= 11 && Math.abs(x - wa0) <= 7) {
        this._trackDrag = { kind: 'workStart' };
        return;
      }
      if (y <= 11 && Math.abs(x - wa1) <= 7) {
        this._trackDrag = { kind: 'workEnd' };
        return;
      }
      this.app.pause();
      this.app.setCurrentTime(this.snapTime(comp, this.xToTime(comp, x, w)));
      this._trackDrag = { kind: 'scrub' };
      return;
    }

    const rowIdx = Math.floor((y - RULER_H + this.scrollY) / ROW_H);
    const row = this._rowsCache[rowIdx];

    if (row && row.kind === 'prop') {
      const propKey = `${row.layer.id}|${row.propId}`;
      const selSet = this.selectedKeyframes.get(propKey);

      // Check right stretch handle on multi-selected keyframes
      if (selSet && selSet.size >= 2) {
        let minT = Infinity, maxT = -Infinity;
        for (const k of row.prop.keyframes) {
          if (selSet.has(k.id)) {
            minT = Math.min(minT, k.time);
            maxT = Math.max(maxT, k.time);
          }
        }
        const maxX = this.timeToX(comp, maxT, w);
        if (Math.abs(x - (maxX + 7)) <= 7) {
          this.app.history.beginTransaction(project, '按比例拉伸关键帧时间');
          this._trackDrag = {
            kind: 'stretchKeyframes',
            prop: row.prop,
            selSet: new Set(selSet),
            anchorTime: minT,
            origSpan: Math.max(0.05, maxT - minT),
            origTimes: new Map(row.prop.keyframes.map((k) => [k.id, k.time]))
          };
          return;
        }
      }

      // Check direct click on a keyframe diamond
      const hitKf = (row.prop.keyframes || []).find((k) => Math.abs(this.timeToX(comp, k.time, w) - x) <= 8);
      if (hitKf) {
        this.activeCurveTarget = {
          layerId: row.layer.id,
          propId: row.propId,
          label: `${row.layer.name} · ${row.label}`,
          prop: row.prop
        };
        if (!e.shiftKey && !(selSet && selSet.has(hitKf.id))) {
          this.selectedKeyframes.clear();
        }
        let curSet = this.selectedKeyframes.get(propKey);
        if (!curSet) {
          curSet = new Set();
          this.selectedKeyframes.set(propKey, curSet);
        }
        curSet.add(hitKf.id);

        // Alt-drag on selected keyframe group performs proportional time-stretching!
        if (e.altKey && curSet.size >= 2) {
          let minT = Infinity, maxT = -Infinity;
          for (const k of row.prop.keyframes) {
            if (curSet.has(k.id)) { minT = Math.min(minT, k.time); maxT = Math.max(maxT, k.time); }
          }
          this.app.history.beginTransaction(project, '按比例拉伸关键帧时间');
          this._trackDrag = {
            kind: 'stretchKeyframes',
            prop: row.prop,
            selSet: new Set(curSet),
            anchorTime: minT,
            origSpan: Math.max(0.05, maxT - minT),
            origTimes: new Map(row.prop.keyframes.map((k) => [k.id, k.time]))
          };
          return;
        }

        // Gather all selected keyframes across all rows for simultaneous dragging
        const dragEntries = [];
        for (const r of this._rowsCache) {
          if (r.kind !== 'prop') continue;
          const pk = `${r.layer.id}|${r.propId}`;
          const s = this.selectedKeyframes.get(pk);
          if (!s || !s.size) continue;
          for (const k of r.prop.keyframes) {
            if (s.has(k.id)) dragEntries.push({ prop: r.prop, kf: k, origTime: k.time });
          }
        }
        this.app.history.beginTransaction(project, '移动关键帧');
        this._trackDrag = {
          kind: 'moveKeyframes',
          startT: this.xToTime(comp, x, w),
          primaryOrigTime: hitKf.time,
          entries: dragEntries,
          excludeSet: new Set(dragEntries.map((d) => d.kf.id))
        };
        this.renderTracksCanvas();
        this.renderCurveCanvas();
        return;
      }
    }

    // Check Layer Clip Bar Drag or In/Out Trimming
    if (row && row.kind === 'layer' && !row.layer.locked) {
      const l = row.layer;
      const inX = this.timeToX(comp, l.inPoint ?? 0, w);
      const outX = this.timeToX(comp, l.outPoint ?? comp.duration, w);
      if (Math.abs(x - inX) <= 7) {
        this.app.selectLayers([l.id]);
        this.app.history.beginTransaction(project, '裁剪图层入点');
        this._trackDrag = { kind: 'trimIn', layer: l };
        return;
      }
      if (Math.abs(x - outX) <= 7) {
        this.app.selectLayers([l.id]);
        this.app.history.beginTransaction(project, '裁剪图层出点');
        this._trackDrag = { kind: 'trimOut', layer: l };
        return;
      }
      if (x > inX + 7 && x < outX - 7) {
        this.app.selectLayers([l.id]);
        this.app.history.beginTransaction(project, '滑动图层时间区间');
        this._trackDrag = {
          kind: 'slideLayer',
          layer: l,
          startT: this.xToTime(comp, x, w),
          origIn: l.inPoint ?? 0,
          origOut: l.outPoint ?? comp.duration,
          origStart: l.startTime ?? 0
        };
        return;
      }
    }

    // Otherwise start Marquee Keyframe Box Selection!
    if (!e.shiftKey) this.selectedKeyframes.clear();
    this._trackDrag = { kind: 'marquee', x0: x, y0: y, x1: x, y1: y };
    this.renderTracksCanvas();
  }

  _onTrackPointerMove(e) {
    if (!this._trackDrag) return;
    const comp = this.app.getActiveComp();
    if (!comp) return;
    const rect = this.trackCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const w = this.trackCanvas.width;
    const d = this._trackDrag;

    if (d.kind === 'scrub') {
      this.app.setCurrentTime(this.snapTime(comp, this.xToTime(comp, x, w)));
      return;
    }
    if (d.kind === 'workStart') {
      comp.workAreaStart = clamp(this.xToTime(comp, x, w), 0, (comp.workAreaEnd ?? comp.duration) - 0.1);
      this.renderTracksCanvas();
      return;
    }
    if (d.kind === 'workEnd') {
      comp.workAreaEnd = clamp(this.xToTime(comp, x, w), (comp.workAreaStart ?? 0) + 0.1, comp.duration);
      this.renderTracksCanvas();
      return;
    }
    if (d.kind === 'trimIn') {
      d.layer.inPoint = clamp(this.snapTime(comp, this.xToTime(comp, x, w)), 0, (d.layer.outPoint ?? comp.duration) - 0.04);
      this.app.requestRender(false);
      return;
    }
    if (d.kind === 'trimOut') {
      d.layer.outPoint = clamp(this.snapTime(comp, this.xToTime(comp, x, w)), (d.layer.inPoint ?? 0) + 0.04, comp.duration);
      this.app.requestRender(false);
      return;
    }
    if (d.kind === 'slideLayer') {
      const dt = this.xToTime(comp, x, w) - d.startT;
      const len = d.origOut - d.origIn;
      const nextIn = clamp(d.origIn + dt, 0, comp.duration - len);
      const actualDt = nextIn - d.origIn;
      d.layer.inPoint = nextIn;
      d.layer.outPoint = nextIn + len;
      d.layer.startTime = d.origStart + actualDt;
      this.app.requestRender(false);
      return;
    }
    if (d.kind === 'moveKeyframes') {
      const rawTarget = d.primaryOrigTime + (this.xToTime(comp, x, w) - d.startT);
      const snappedTarget = this.snapTime(comp, rawTarget, d.excludeSet);
      const dt = snappedTarget - d.primaryOrigTime;
      const touchedProps = new Set();
      for (const item of d.entries) {
        item.kf.time = clamp(item.origTime + dt, 0, comp.duration);
        touchedProps.add(item.prop);
      }
      touchedProps.forEach(sortKeyframes);
      this.app.requestRender(false);
      return;
    }
    if (d.kind === 'stretchKeyframes') {
      const curT = this.xToTime(comp, x, w);
      const newSpan = Math.max(0.05, curT - d.anchorTime);
      const scale = newSpan / d.origSpan;
      // Restore orig times first so stretch is non-cumulative during drag
      for (const k of d.prop.keyframes) {
        if (d.origTimes.has(k.id)) k.time = d.origTimes.get(k.id);
      }
      stretchSelectedKeyframes(d.prop, d.selSet, d.anchorTime, scale);
      this.app.requestRender(false);
      return;
    }
    if (d.kind === 'marquee') {
      d.x1 = x;
      d.y1 = y;
      const minX = Math.min(d.x0, d.x1), maxX = Math.max(d.x0, d.x1);
      const minY = Math.min(d.y0, d.y1), maxY = Math.max(d.y0, d.y1);
      for (let i = 0; i < this._rowsCache.length; i++) {
        const ry = RULER_H + i * ROW_H - this.scrollY + ROW_H * 0.5;
        if (ry < minY || ry > maxY) continue;
        const r = this._rowsCache[i];
        if (r.kind !== 'prop') continue;
        const pk = `${r.layer.id}|${r.propId}`;
        for (const k of r.prop.keyframes || []) {
          const kx = this.timeToX(comp, k.time, w);
          if (kx >= minX && kx <= maxX) {
            if (!this.selectedKeyframes.has(pk)) this.selectedKeyframes.set(pk, new Set());
            this.selectedKeyframes.get(pk).add(k.id);
            this.activeCurveTarget = { layerId: r.layer.id, propId: r.propId, label: `${r.layer.name} · ${r.label}`, prop: r.prop };
          }
        }
      }
      this.renderTracksCanvas();
    }
  }

  _onTrackPointerUp() {
    if (!this._trackDrag) return;
    const shouldCommit = ['trimIn', 'trimOut', 'slideLayer', 'moveKeyframes', 'stretchKeyframes'].includes(this._trackDrag.kind);
    this._trackDrag = null;
    if (shouldCommit) {
      this.app.history.commitTransaction(this.app.project);
    }
    this.app.requestRender(true);
  }

  // Keyframe Bulk Actions (F9 Easy Ease, Linear, Hold, Copy, Paste, Delete, Prev/Next Jump)
  applyInterpToSelectedKeyframes(mode) {
    const project = this.app.project;
    let count = 0;
    this.app.history.recordImmediate(project, () => {
      for (const r of this._rowsCache) {
        if (r.kind !== 'prop') continue;
        const s = this.selectedKeyframes.get(`${r.layer.id}|${r.propId}`);
        if (!s || !s.size) continue;
        const kfs = r.prop.keyframes.filter((k) => s.has(k.id));
        if (mode === 'easyEase') applyEasyEaseToKeyframes(kfs, 'both');
        else if (mode === 'easeIn') applyEasyEaseToKeyframes(kfs, 'in');
        else if (mode === 'easeOut') applyEasyEaseToKeyframes(kfs, 'out');
        else setKeyframesInterpMode(kfs, mode);
        count += kfs.length;
      }
      // If no explicit selection but activeCurveTarget has keyframes, apply to all keyframes of activeCurveTarget!
      if (count === 0 && this.activeCurveTarget?.prop?.keyframes?.length) {
        const kfs = this.activeCurveTarget.prop.keyframes;
        if (mode === 'easyEase') applyEasyEaseToKeyframes(kfs, 'both');
        else setKeyframesInterpMode(kfs, mode);
      }
    }, '修改关键帧缓动插值');
    this.app.requestRender(true);
  }

  copySelectedKeyframes() {
    const copied = [];
    for (const r of this._rowsCache) {
      if (r.kind !== 'prop') continue;
      const s = this.selectedKeyframes.get(`${r.layer.id}|${r.propId}`);
      if (!s || !s.size) continue;
      const kfs = r.prop.keyframes.filter((k) => s.has(k.id));
      if (kfs.length) {
        const t0 = Math.min(...kfs.map((k) => k.time));
        copied.push({
          layerId: r.layer.id,
          propId: r.propId,
          prop: r.prop,
          items: kfs.map((k) => ({ ...JSON.parse(JSON.stringify(k)), relTime: k.time - t0 }))
        });
      }
    }
    if (copied.length) this.clipboardKeyframes = copied;
  }

  pasteKeyframesAtPlayhead() {
    if (!this.clipboardKeyframes.length) return;
    const comp = this.app.getActiveComp();
    const project = this.app.project;
    const baseT = this.app.currentTime;

    this.app.history.recordImmediate(project, () => {
      this.selectedKeyframes.clear();
      for (const group of this.clipboardKeyframes) {
        const row = this._rowsCache.find((r) => r.kind === 'prop' && r.layer.id === group.layerId && r.propId === group.propId)
          || (this.activeCurveTarget ? { layer: { id: this.activeCurveTarget.layerId }, propId: this.activeCurveTarget.propId, prop: this.activeCurveTarget.prop } : null);
        if (!row || !row.prop) continue;
        row.prop.animated = true;
        const pk = `${row.layer.id}|${row.propId}`;
        const newSet = new Set();
        for (const item of group.items) {
          const targetT = clamp(baseT + item.relTime, 0, comp.duration);
          row.prop.keyframes = row.prop.keyframes.filter((k) => Math.abs(k.time - targetT) > 1e-4);
          const clone = JSON.parse(JSON.stringify(item));
          delete clone.relTime;
          clone.id = nextKfId();
          clone.time = targetT;
          row.prop.keyframes.push(clone);
          newSet.add(clone.id);
        }
        sortKeyframes(row.prop);
        this.selectedKeyframes.set(pk, newSet);
      }
    }, '粘贴关键帧');
    this.app.requestRender(true);
  }

  deleteSelectedKeyframes() {
    const project = this.app.project;
    let deletedAny = false;
    this.app.history.recordImmediate(project, () => {
      for (const r of this._rowsCache) {
        if (r.kind !== 'prop') continue;
        const s = this.selectedKeyframes.get(`${r.layer.id}|${r.propId}`);
        if (!s || !s.size) continue;
        const before = r.prop.keyframes.length;
        r.prop.keyframes = r.prop.keyframes.filter((k) => !s.has(k.id));
        if (r.prop.keyframes.length !== before) deletedAny = true;
        if (r.prop.keyframes.length === 0) r.prop.animated = false;
      }
      this.selectedKeyframes.clear();
    }, '删除关键帧');
    if (deletedAny) this.app.requestRender(true);
    return deletedAny;
  }

  jumpKeyframe(direction = 1) {
    const comp = this.app.getActiveComp();
    if (!comp) return;
    const cur = this.app.currentTime;
    const times = [];
    for (const r of this.buildTimelineRows(comp)) {
      if (r.kind === 'prop' && r.prop?.keyframes) {
        for (const k of r.prop.keyframes) times.push(k.time);
      }
    }
    if (!times.length) return;
    times.sort((a, b) => a - b);
    if (direction > 0) {
      const nxt = times.find((t) => t > cur + 1e-3);
      if (nxt !== undefined) this.app.setCurrentTime(nxt);
    } else {
      for (let i = times.length - 1; i >= 0; i--) {
        if (times[i] < cur - 1e-3) {
          this.app.setCurrentTime(times[i]);
          break;
        }
      }
    }
  }

  // =========================================================================
  // Curve Graph Editor (Value Graph & True Spatial Arc-Length Speed Graph + Expression Curve!)
  // =========================================================================
  _ensureActiveCurveTarget(comp) {
    if (this.activeCurveTarget) {
      const l = comp.layers.find((it) => it.id === this.activeCurveTarget.layerId);
      if (l) return this.activeCurveTarget;
    }
    const selLayer = this.app.getPrimarySelectedLayer() || comp.layers.find((l) => l.id === 'lyr_hammer_ctrl') || comp.layers[0];
    if (!selLayer) return null;
    const props = this.getLayerAnimatableProps(comp, selLayer);
    const chosen = props.find((p) => p.prop.animated || p.prop.expressionEnabled) || props[0];
    if (!chosen) return null;
    this.activeCurveTarget = {
      layerId: selLayer.id,
      propId: chosen.propId,
      label: `${selLayer.name} · ${chosen.label}`,
      prop: chosen.prop
    };
    return this.activeCurveTarget;
  }

  renderCurveCanvas() {
    const comp = this.app.getActiveComp();
    const project = this.app.project;
    if (!comp || !this.curveCanvas) return;

    const parentRect = this.curveCanvas.parentElement.getBoundingClientRect();
    if (parentRect.width < 20 || parentRect.height < 20) return;
    const w = Math.floor(parentRect.width);
    const h = Math.floor(parentRect.height);
    if (this.curveCanvas.width !== w || this.curveCanvas.height !== h) {
      this.curveCanvas.width = w;
      this.curveCanvas.height = h;
    }

    const ctx = this.curveCtx;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0f1219';
    ctx.fillRect(0, 0, w, h);

    const target = this._ensureActiveCurveTarget(comp);
    const titleEl = document.getElementById('curve-target-label');
    if (titleEl) {
      titleEl.textContent = target
        ? `${target.label} (${this.curveMode === 'speed' ? '速度曲线 · 实际运动路径速率' : '值曲线'})`
        : '请选择包含可动画属性的图层';
    }
    if (!target || !target.prop) return;

    const prop = target.prop;
    const layer = comp.layers.find((l) => l.id === target.layerId);
    const padL = 56, padR = 24, padT = 24, padB = 28;
    const plotW = Math.max(40, w - padL - padR);
    const plotH = Math.max(40, h - padT - padB);
    const dur = comp.duration;

    // Sample keyframes-only curve AND final expression-evaluated curve across [0..dur]
    const SAMPLES = 180;
    const kfSamples = [];
    const expSamples = [];
    let minV = Infinity, maxV = -Infinity;

    const evalKfAt = (t) => evaluateKeyframesOnly(prop, t);
    const evalFinalAt = (t) => evaluateProp(prop, t, { project, comp, layer, propKey: target.propId });

    for (let i = 0; i <= SAMPLES; i++) {
      const t = (i / SAMPLES) * dur;
      if (this.curveMode === 'speed') {
        const sKf = evaluatePropSpeed((p, ts) => evaluateKeyframesOnly(p, ts), prop, t);
        kfSamples.push([sKf]);
        minV = Math.min(minV, sKf, 0);
        maxV = Math.max(maxV, sKf);
        if (prop.expressionEnabled) {
          const sExp = evaluatePropSpeed((p, ts) => evaluateProp(p, ts, { project, comp, layer, propKey: target.propId }), prop, t);
          expSamples.push([sExp]);
          minV = Math.min(minV, sExp);
          maxV = Math.max(maxV, sExp);
        }
      } else {
        const vK = evalKfAt(t);
        const arrK = Array.isArray(vK) ? vK : [typeof vK === 'number' ? vK : 0];
        kfSamples.push(arrK);
        for (const x of arrK) { minV = Math.min(minV, x); maxV = Math.max(maxV, x); }

        if (prop.expressionEnabled) {
          const vE = evalFinalAt(t);
          const arrE = Array.isArray(vE) ? vE : [typeof vE === 'number' ? vE : 0];
          expSamples.push(arrE);
          for (const x of arrE) { minV = Math.min(minV, x); maxV = Math.max(maxV, x); }
        }
      }
    }

    if (!Number.isFinite(minV) || Math.abs(maxV - minV) < 1e-3) {
      minV = (Number.isFinite(minV) ? minV : 0) - 10;
      maxV = minV + 20;
    } else {
      const margin = (maxV - minV) * 0.14;
      minV -= margin;
      maxV += margin;
    }

    const tToX = (t) => padL + (t / dur) * plotW;
    const vToY = (v) => padT + (1 - (v - minV) / (maxV - minV)) * plotH;
    const xToT = (px) => clamp(((px - padL) / plotW) * dur, 0, dur);
    const yToV = (py) => lerp(maxV, minV, clamp((py - padT) / plotH, 0, 1));

    this._lastCurveTransform = { tToX, vToY, xToT, yToV, minV, maxV, dur, padL, padT, plotW, plotH };

    // Grid & Value Axes
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px ui-monospace, monospace';
    ctx.textAlign = 'right';
    for (let g = 0; g <= 4; g++) {
      const val = lerp(maxV, minV, g / 4);
      const gy = padT + (g / 4) * plotH;
      ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(padL + plotW, gy); ctx.stroke();
      ctx.fillText(val.toFixed(Math.abs(maxV - minV) < 5 ? 2 : 0), padL - 6, gy + 3);
    }

    ctx.textAlign = 'center';
    for (let s = 0; s <= dur; s++) {
      const gx = tToX(s);
      ctx.beginPath(); ctx.moveTo(gx, padT); ctx.lineTo(gx, padT + plotH); ctx.stroke();
      ctx.fillText(`${s}s`, gx, padT + plotH + 16);
    }

    // Plot Keyframe Channel Curves
    const chColors = this.curveMode === 'speed' ? ['#fbbf24'] : ['#fb7185', '#34d399', '#38bdf8'];
    const numCh = Math.min(3, kfSamples[0]?.length || 1);

    for (let ch = 0; ch < numCh; ch++) {
      ctx.strokeStyle = chColors[ch % chColors.length];
      ctx.lineWidth = prop.expressionEnabled ? 1.3 : 2.1;
      ctx.globalAlpha = prop.expressionEnabled ? 0.48 : 0.95;
      ctx.beginPath();
      for (let i = 0; i <= SAMPLES; i++) {
        const px = tToX((i / SAMPLES) * dur);
        const py = vToY(kfSamples[i][ch] ?? 0);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1.0;

    // Overlay Final Evaluated Expression Curve! (2.4: 曲线视图显示表达式属性的最终求值曲线)
    if (prop.expressionEnabled && expSamples.length > 0) {
      for (let ch = 0; ch < numCh; ch++) {
        ctx.save();
        ctx.strokeStyle = numCh === 1 ? '#a78bfa' : chColors[ch % chColors.length];
        ctx.lineWidth = 2.3;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        for (let i = 0; i <= SAMPLES; i++) {
          const px = tToX((i / SAMPLES) * dur);
          const py = vToY(expSamples[i][ch] ?? 0);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // Draw Draggable Keyframe Points & Temporal Bezier Tangent Handles
    this._curveHitTargets = [];
    const kfs = prop.keyframes || [];
    for (let i = 0; i < kfs.length; i++) {
      const k = kfs[i];
      const kx = tToX(k.time);
      const val0 = this.curveMode === 'speed'
        ? evaluatePropSpeed((p, ts) => evaluateKeyframesOnly(p, ts), prop, k.time)
        : (Array.isArray(k.value) ? k.value[0] : Number(k.value) || 0);
      const ky = vToY(val0);

      // Outgoing Bezier handle (towards kfs[i+1])
      if (this.curveMode === 'value' && i < kfs.length - 1 && k.outInterp === 'bezier') {
        const kNext = kfs[i + 1];
        const vNext = Array.isArray(kNext.value) ? kNext.value[0] : Number(kNext.value) || 0;
        const hx = tToX(lerp(k.time, kNext.time, k.outEase[0]));
        const hy = vToY(lerp(val0, vNext, k.outEase[1]));
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(hx, hy); ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath(); ctx.arc(hx, hy, 4.5, 0, Math.PI * 2); ctx.fill();
        this._curveHitTargets.push({ kind: 'outHandle', kfIdx: i, x: hx, y: hy });
      }

      // Incoming Bezier handle (from kfs[i-1])
      if (this.curveMode === 'value' && i > 0 && k.inInterp === 'bezier') {
        const kPrev = kfs[i - 1];
        const vPrev = Array.isArray(kPrev.value) ? kPrev.value[0] : Number(kPrev.value) || 0;
        const hx = tToX(lerp(kPrev.time, k.time, k.inEase[0]));
        const hy = vToY(lerp(vPrev, val0, k.inEase[1]));
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(hx, hy); ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath(); ctx.arc(hx, hy, 4.5, 0, Math.PI * 2); ctx.fill();
        this._curveHitTargets.push({ kind: 'inHandle', kfIdx: i, x: hx, y: hy });
      }

      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.fillRect(kx - 5, ky - 5, 10, 10);
      ctx.strokeRect(kx - 5, ky - 5, 10, 10);
      this._curveHitTargets.push({ kind: 'kfPoint', kfIdx: i, x: kx, y: ky });
    }

    // Playhead line in Curve Editor
    const ctiX = tToX(this.app.currentTime);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ctiX, padT); ctx.lineTo(ctiX, padT + plotH); ctx.stroke();
  }

  _onCurvePointerDown(e) {
    if (e.button !== 0 || !this._lastCurveTransform || !this.activeCurveTarget) return;
    const rect = this.curveCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Hit test handles first, then keyframe points
    for (const h of this._curveHitTargets || []) {
      if (Math.hypot(x - h.x, y - h.y) <= 9) {
        this.app.history.beginTransaction(this.app.project, '曲线编辑器调整关键帧/手柄');
        this._curveDrag = { ...h, prop: this.activeCurveTarget.prop };
        return;
      }
    }

    // Scrub time if clicked background of curve graph
    this.app.pause();
    this.app.setCurrentTime(this._lastCurveTransform.xToT(x));
    this._curveDrag = { kind: 'scrubCurve' };
  }

  _onCurvePointerMove(e) {
    if (!this._curveDrag || !this._lastCurveTransform) return;
    const rect = this.curveCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const tr = this._lastCurveTransform;
    const d = this._curveDrag;

    if (d.kind === 'scrubCurve') {
      this.app.setCurrentTime(tr.xToT(x));
      return;
    }

    const kfs = d.prop.keyframes;
    const k = kfs[d.kfIdx];
    if (!k) return;

    if (d.kind === 'kfPoint') {
      const minT = d.kfIdx > 0 ? kfs[d.kfIdx - 1].time + 0.02 : 0;
      const maxT = d.kfIdx < kfs.length - 1 ? kfs[d.kfIdx + 1].time - 0.02 : tr.dur;
      k.time = clamp(tr.xToT(x), minT, maxT);
      if (this.curveMode === 'value') {
        const newV = tr.yToV(y);
        if (typeof k.value === 'number') k.value = newV;
        else if (Array.isArray(k.value)) k.value[0] = newV;
      }
      this.app.requestRender(false);
    } else if (d.kind === 'outHandle' && d.kfIdx < kfs.length - 1) {
      const kNext = kfs[d.kfIdx + 1];
      const dt = Math.max(0.01, kNext.time - k.time);
      const ux = clamp((tr.xToT(x) - k.time) / dt, 0.05, 0.95);
      const v0 = Array.isArray(k.value) ? k.value[0] : k.value;
      const v1 = Array.isArray(kNext.value) ? kNext.value[0] : kNext.value;
      const dv = Math.abs(v1 - v0) > 1e-4 ? (v1 - v0) : 1;
      const uy = clamp((tr.yToV(y) - v0) / dv, -1.5, 2.5);
      k.outEase = [ux, uy];
      this.app.requestRender(false);
    } else if (d.kind === 'inHandle' && d.kfIdx > 0) {
      const kPrev = kfs[d.kfIdx - 1];
      const dt = Math.max(0.01, k.time - kPrev.time);
      const ux = clamp((tr.xToT(x) - kPrev.time) / dt, 0.05, 0.95);
      const v0 = Array.isArray(kPrev.value) ? kPrev.value[0] : kPrev.value;
      const v1 = Array.isArray(k.value) ? k.value[0] : k.value;
      const dv = Math.abs(v1 - v0) > 1e-4 ? (v1 - v0) : 1;
      const uy = clamp((tr.yToV(y) - v0) / dv, -1.5, 2.5);
      k.inEase = [ux, uy];
      this.app.requestRender(false);
    }
  }

  _onCurvePointerUp() {
    if (!this._curveDrag) return;
    const commit = this._curveDrag.kind !== 'scrubCurve';
    this._curveDrag = null;
    if (commit) this.app.history.commitTransaction(this.app.project);
    this.app.requestRender(true);
  }

  _escape(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
}
