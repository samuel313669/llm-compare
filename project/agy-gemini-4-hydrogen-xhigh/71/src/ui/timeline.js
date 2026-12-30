/**
 * Timeline, Dopesheet Keyframe Editor, Layer Stack, and Interactive Value/Speed Curve Editor.
 */

import { clamp, lerp } from '../core/math.js';
import { applyEasyEase, evalKeyframedProperty, getSegmentBezierControls, setKeyframeAtTime, solveCubicBezierSegment, sortKeyframes } from '../core/keyframes.js';
import { evaluateProperty, sampleExpressionCurve } from '../core/expressions.js';
import { precomposeLayersInPlace, setLayerParentPreserveTransform } from '../core/project.js';
import { getAudioTriggerTimes } from '../core/audio.js';

export class TimelineController {
  constructor(app, rootEl) {
    this.app = app;
    this.rootEl = rootEl;

    this.mode = 'dopesheet'; // 'dopesheet' | 'valueCurve' | 'speedCurve'
    this.expandedLayerIds = new Set();
    this.selectedKeyframeIds = new Set(); // `${layerId}|${propPath}|${kfId}`
    this.clipboardKeyframes = [];
    this.zoom = 1.0;
    this.scrollX = 0;
    this.snap = true;
    this.loop = true;

    this.dragState = null;
    this._built = false;
    this._renderSkeleton();
  }

  _renderSkeleton() {
    if (this._built) return;
    this._built = true;
    this.rootEl.innerHTML = `
      <div class="tl-toolbar">
        <div class="tl-group">
          <button type="button" class="btn-icon" data-act="goto-start" title="跳到开头 (Home)" aria-label="跳到开头">|<</button>
          <button type="button" class="btn-icon" data-act="step-back" title="上一帧 (PgUp)" aria-label="上一帧">‹</button>
          <button type="button" class="btn-primary btn-play" data-act="play" title="播放/暂停 (Space)" aria-label="播放或暂停">▶ 播放</button>
          <button type="button" class="btn-icon" data-act="step-fwd" title="下一帧 (PgDn)" aria-label="下一帧">›</button>
          <button type="button" class="btn-icon" data-act="goto-end" title="跳到结尾 (End)" aria-label="跳到结尾">>|</button>
          <button type="button" class="btn-toggle active" data-act="loop" aria-pressed="true" title="循环工作区">循环</button>
          <span class="tl-timecode" data-el="timecode">00:00.00 / 00:15.00</span>
        </div>
        <div class="tl-group">
          <div class="seg-tabs" role="tablist" aria-label="时间轴视图切换">
            <button type="button" role="tab" class="seg-btn active" data-mode="dopesheet" aria-selected="true">时间轴</button>
            <button type="button" role="tab" class="seg-btn" data-mode="valueCurve" aria-selected="false">值曲线</button>
            <button type="button" role="tab" class="seg-btn" data-mode="speedCurve" aria-selected="false">速度曲线</button>
          </div>
        </div>
        <div class="tl-group">
          <button type="button" class="btn-sm" data-act="prev-kf" title="上一关键帧 (J)">◀◆</button>
          <button type="button" class="btn-sm" data-act="next-kf" title="下一关键帧 (K)">◆▶</button>
          <button type="button" class="btn-sm" data-act="interp-linear" title="设为线性插值">线性</button>
          <button type="button" class="btn-sm" data-act="interp-bezier" title="设为贝塞尔插值">贝塞尔</button>
          <button type="button" class="btn-sm" data-act="interp-hold" title="设为定格插值">定格</button>
          <button type="button" class="btn-sm accent" data-act="easy-ease" title="缓入缓出 (F9)">F9 缓动</button>
          <button type="button" class="btn-sm" data-act="precomp" title="预合成所选图层 (Ctrl+Shift+C)">预合成</button>
          <button type="button" class="btn-toggle active" data-act="snap" aria-pressed="true" title="关键帧吸附">吸附</button>
          <label class="tl-zoom-lbl">缩放
            <input type="range" class="tl-zoom" min="0.5" max="4" step="0.1" value="1" aria-label="时间轴缩放">
          </label>
        </div>
      </div>
      <div class="tl-body">
        <div class="tl-left" data-el="left-list"></div>
        <div class="tl-right">
          <canvas class="tl-canvas" data-el="canvas"></canvas>
        </div>
      </div>
    `;

    this.timecodeEl = this.rootEl.querySelector('[data-el="timecode"]');
    this.playBtn = this.rootEl.querySelector('[data-act="play"]');
    this.leftListEl = this.rootEl.querySelector('[data-el="left-list"]');
    this.canvas = this.rootEl.querySelector('[data-el="canvas"]');
    this.ctx = this.canvas.getContext('2d');

    this.rootEl.querySelector('.tl-toolbar').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const mode = btn.dataset.mode;
      if (mode) {
        this.mode = mode;
        this.rootEl.querySelectorAll('[data-mode]').forEach((b) => {
          b.classList.toggle('active', b.dataset.mode === mode);
          b.setAttribute('aria-selected', String(b.dataset.mode === mode));
        });
        this.drawCanvas();
        return;
      }
      this._handleToolbarAction(btn.dataset.act, btn);
    });

    const zoomSlider = this.rootEl.querySelector('.tl-zoom');
    zoomSlider.addEventListener('input', (e) => {
      this.zoom = Number(e.target.value) || 1;
      this.drawCanvas();
    });

    this.canvas.addEventListener('pointerdown', (e) => this._onCanvasDown(e));
    window.addEventListener('pointermove', (e) => this._onCanvasMove(e));
    window.addEventListener('pointerup', (e) => this._onCanvasUp(e));
    this.canvas.addEventListener('wheel', (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        this.scrollX = Math.max(0, this.scrollX + (e.deltaX || e.deltaY));
        this.drawCanvas();
      }
    }, { passive: false });
  }

  _handleToolbarAction(act, btn) {
    const comp = this.app.getActiveComp();
    if (!comp) return;
    if (act === 'play') this.app.togglePlay();
    else if (act === 'goto-start') this.app.seekTo(comp.workAreaStart ?? 0);
    else if (act === 'goto-end') this.app.seekTo(comp.workAreaEnd ?? comp.duration);
    else if (act === 'step-back') this.app.stepFrame(-1);
    else if (act === 'step-fwd') this.app.stepFrame(1);
    else if (act === 'loop') {
      this.loop = !this.loop;
      btn.classList.toggle('active', this.loop);
      btn.setAttribute('aria-pressed', String(this.loop));
    } else if (act === 'snap') {
      this.snap = !this.snap;
      btn.classList.toggle('active', this.snap);
      btn.setAttribute('aria-pressed', String(this.snap));
    } else if (act === 'prev-kf') this.jumpToAdjacentKeyframe(-1);
    else if (act === 'next-kf') this.jumpToAdjacentKeyframe(1);
    else if (act === 'interp-linear') this.setSelectedInterpolation('linear');
    else if (act === 'interp-bezier') this.setSelectedInterpolation('bezier');
    else if (act === 'interp-hold') this.setSelectedInterpolation('hold');
    else if (act === 'easy-ease') this.applyEasyEaseToSelected();
    else if (act === 'precomp') this.app.precomposeSelected();
  }

  getTrackRows() {
    const comp = this.app.getActiveComp();
    if (!comp) return [];
    const rows = [];
    for (const layer of comp.layers) {
      rows.push({ kind: 'layer', layer, depth: 0 });
      if (this.expandedLayerIds.has(layer.id)) {
        for (const pInfo of this.getLayerAnimatableProps(layer)) {
          rows.push({ kind: 'prop', layer, ...pInfo });
        }
      }
    }
    return rows;
  }

  getLayerAnimatableProps(layer) {
    const list = [
      { path: 'transform.anchor', label: '锚点', prop: layer.transform?.anchor },
      { path: 'transform.position', label: '位置', prop: layer.transform?.position },
      { path: 'transform.scale', label: '缩放', prop: layer.transform?.scale },
      { path: 'transform.rotation', label: '旋转', prop: layer.transform?.rotation },
      { path: 'transform.opacity', label: '不透明度', prop: layer.transform?.opacity },
    ];
    if (layer.type === 'text') {
      list.push({ path: 'text.fontSize', label: '字号', prop: layer.text?.fontSize });
      if (layer.text?.animator) {
        list.push({ path: 'text.animator.offset', label: '文字偏移', prop: layer.text.animator.offset });
      }
    } else if (layer.type === 'mesh3d') {
      list.push({ path: 'extrude.depth', label: '挤出深度', prop: layer.mesh3d?.extrude?.depth });
      list.push({ path: 'extrude.twistAngle', label: '扭转角', prop: layer.mesh3d?.extrude?.twistAngle });
      list.push({ path: 'material.emissiveIntensity', label: '自发光强度', prop: layer.mesh3d?.material?.emissiveIntensity });
      list.push({ path: 'material.roughness', label: '粗糙度', prop: layer.mesh3d?.material?.roughness });
      for (const pin of layer.mesh3d?.pins || []) {
        list.push({ path: `pin.${pin.id}.pos`, label: `图钉:${pin.name}`, prop: pin.pos });
      }
    } else if (layer.type === 'shape') {
      list.push({ path: 'shape.path', label: '形状路径', prop: layer.shape?.path });
      for (const op of layer.shape?.operators || []) {
        if (op.type === 'trim') list.push({ path: `shape.op.${op.id}.end`, label: '修剪终点', prop: op.end });
        if (op.type === 'repeater') list.push({ path: `shape.op.${op.id}.copies`, label: '重复副本', prop: op.copies });
      }
    } else if (layer.type === 'camera') {
      list.push({ path: 'camera.position', label: '摄像机位置', prop: layer.camera?.position });
      list.push({ path: 'camera.target', label: '目标点', prop: layer.camera?.target });
      list.push({ path: 'camera.focusDistance', label: '对焦距离', prop: layer.camera?.focusDistance });
      list.push({ path: 'camera.aperture', label: '光圈', prop: layer.camera?.aperture });
    } else if (layer.type === 'light') {
      list.push({ path: 'light.intensity', label: '灯光强度', prop: layer.light?.intensity });
    } else if (layer.type === 'field') {
      list.push({ path: 'field.strength', label: '场强度', prop: layer.field?.strength });
      list.push({ path: 'field.radius', label: '场半径', prop: layer.field?.radius });
    } else if (layer.type === 'particle') {
      for (const em of layer.particles?.emitters || []) {
        if (em.rateProp) list.push({ path: `emitter.${em.id}.rate`, label: `发射速率:${em.name}`, prop: em.rateProp });
      }
    } else if (layer.type === 'precomp') {
      list.push({ path: 'precomp.timeRemap', label: '时间重映射', prop: layer.precomp?.timeRemap });
    }
    for (const eff of layer.effects || []) {
      const firstKey = Object.keys(eff.params || {})[0];
      if (firstKey) {
        list.push({ path: `effect.${eff.id}.${firstKey}`, label: `效果:${eff.name}`, prop: eff.params[firstKey] });
      }
    }
    return list.filter((x) => x.prop);
  }

  render() {
    const comp = this.app.getActiveComp();
    if (!comp) return;
    this.syncTimeDisplay();

    const rows = this.getTrackRows();
    const selSet = new Set(this.app.project.selectedLayerIds);
    const parentOpts = (selfId) =>
      `<option value="">无父级</option>` +
      comp.layers
        .filter((l) => l.id !== selfId)
        .map((l) => `<option value="${l.id}">${escapeHtml(l.name)}</option>`)
        .join('');

    this.leftListEl.innerHTML = `<div class="tl-left-hdr"><span>图层 / 属性轨道</span><span class="muted">父级 · 开关</span></div>` +
      rows.map((r) => {
        if (r.kind === 'layer') {
          const l = r.layer;
          const isSel = selSet.has(l.id);
          const isExp = this.expandedLayerIds.has(l.id);
          const badge = LAYER_BADGES[l.type] || l.type;
          return `
            <div class="tl-row ${isSel ? 'selected' : ''}" data-layer-id="${l.id}">
              <button type="button" class="tl-exp" data-act="expand" title="展开属性">${isExp ? '▾' : '▸'}</button>
              <button type="button" class="tl-eye ${l.visible !== false ? 'on' : ''}" data-act="eye" title="显示/隐藏" aria-label="显示或隐藏">${l.visible !== false ? '👁' : '·'}</button>
              <button type="button" class="tl-lock ${l.locked ? 'on' : ''}" data-act="lock" title="锁定图层" aria-label="锁定图层">${l.locked ? '🔒' : '·'}</button>
              <span class="tl-badge">${badge}</span>
              <span class="tl-name" title="${escapeHtml(l.name)}">${escapeHtml(l.name)}</span>
              <div class="tl-row-meta">
                <button type="button" class="tl-chip ${l.is3D ? 'on' : ''}" data-act="3d" title="3D 图层">3D</button>
                <button type="button" class="tl-chip ${l.motionBlur ? 'on' : ''}" data-act="mb" title="运动模糊">M</button>
                <select class="tl-parent-sel" data-act="parent" aria-label="选择父级图层">${parentOpts(l.id)}</select>
              </div>
            </div>`;
        }
        const isSelProp = this.app.project.selectedLayerIds[0] === r.layer.id && this.app.project.selectedPropPath === r.path;
        return `
          <div class="tl-row tl-prop-row ${isSelProp ? 'selected' : ''}" data-layer-id="${r.layer.id}" data-prop-path="${r.path}">
            <button type="button" class="tl-sw ${r.prop.animated ? 'on' : ''}" data-act="stopwatch" title="开启/关闭关键帧">⏱</button>
            <button type="button" class="tl-kfbtn" data-act="add-kf" title="在当前时间添加/删除关键帧">◆</button>
            <span class="tl-prop-label">${escapeHtml(r.label)}</span>
            <span class="tl-expr-tag ${r.prop.expression?.enabled ? 'on' : ''}" data-act="expr">${r.prop.expression?.enabled ? 'fx' : '='}</span>
          </div>`;
      }).join('');

    // Set selected parent values cleanly
    this.leftListEl.querySelectorAll('.tl-parent-sel').forEach((sel) => {
      const lId = sel.closest('.tl-row').dataset.layerId;
      const l = comp.layers.find((x) => x.id === lId);
      if (l) sel.value = l.parentId || '';
    });

    // Bind row interactions
    this.leftListEl.onclick = (e) => {
      const row = e.target.closest('.tl-row');
      if (!row) return;
      const lId = row.dataset.layerId;
      const layer = comp.layers.find((x) => x.id === lId);
      if (!layer) return;

      const act = e.target.dataset?.act;
      if (act === 'expand') {
        if (this.expandedLayerIds.has(lId)) this.expandedLayerIds.delete(lId);
        else this.expandedLayerIds.add(lId);
        this.render();
        return;
      }
      if (act === 'eye') {
        this.app.history.pushSnapshot(this.app.project, '切换可见性');
        layer.visible = layer.visible === false;
        this.app.requestRender();
        this.render();
        return;
      }
      if (act === 'lock') {
        this.app.history.pushSnapshot(this.app.project, '切换锁定');
        layer.locked = !layer.locked;
        this.render();
        return;
      }
      if (act === '3d') {
        this.app.history.pushSnapshot(this.app.project, '切换 3D 图层');
        layer.is3D = !layer.is3D;
        this.app.requestRender();
        this.render();
        return;
      }
      if (act === 'mb') {
        this.app.history.pushSnapshot(this.app.project, '切换运动模糊');
        layer.motionBlur = !layer.motionBlur;
        this.app.requestRender();
        this.render();
        return;
      }
      if (act === 'stopwatch' && row.dataset.propPath) {
        const pInfo = this.getLayerAnimatableProps(layer).find((x) => x.path === row.dataset.propPath);
        if (pInfo) {
          this.app.history.pushSnapshot(this.app.project, '切换关键帧动画');
          pInfo.prop.animated = !pInfo.prop.animated;
          if (pInfo.prop.animated && pInfo.prop.keyframes.length === 0) {
            const curVal = evaluateProperty(comp, layer, pInfo.path, pInfo.prop, comp.currentTime);
            setKeyframeAtTime(pInfo.prop, comp.currentTime, curVal);
          }
          this.app.requestRender();
          this.render();
        }
        return;
      }
      if (act === 'add-kf' && row.dataset.propPath) {
        const pInfo = this.getLayerAnimatableProps(layer).find((x) => x.path === row.dataset.propPath);
        if (pInfo) {
          this.app.history.pushSnapshot(this.app.project, '添加/移除关键帧');
          const eps = 1 / (comp.fps * 2);
          const idx = pInfo.prop.keyframes.findIndex((k) => Math.abs(k.time - comp.currentTime) < eps);
          if (idx >= 0) {
            pInfo.prop.keyframes.splice(idx, 1);
          } else {
            const curVal = evaluateProperty(comp, layer, pInfo.path, pInfo.prop, comp.currentTime);
            setKeyframeAtTime(pInfo.prop, comp.currentTime, curVal);
          }
          this.app.requestRender();
          this.render();
        }
        return;
      }

      if (e.target.tagName === 'SELECT') return;

      // Select layer or property
      if (row.dataset.propPath) {
        this.app.project.selectedLayerIds = [lId];
        this.app.project.selectedPropPath = row.dataset.propPath;
      } else {
        if (e.shiftKey) {
          const i = this.app.project.selectedLayerIds.indexOf(lId);
          if (i >= 0) this.app.project.selectedLayerIds.splice(i, 1);
          else this.app.project.selectedLayerIds.push(lId);
        } else {
          this.app.project.selectedLayerIds = [lId];
        }
      }
      this.app.updateUI({ skipTimelineLeft: false });
      this.app.requestRender();
    };

    this.leftListEl.onchange = (e) => {
      if (e.target.dataset?.act === 'parent') {
        const row = e.target.closest('.tl-row');
        const layer = comp.layers.find((x) => x.id === row.dataset.layerId);
        if (layer) {
          this.app.history.pushSnapshot(this.app.project, '更改父级并保留画面');
          setLayerParentPreserveTransform(comp, layer, e.target.value || null, comp.currentTime);
          this.app.requestRender();
          this.app.updateUI();
        }
      }
    };

    this.leftListEl.onscroll = () => this.drawCanvas();
    this.drawCanvas();
  }

  syncTimeDisplay() {
    const comp = this.app.getActiveComp();
    if (!comp || !this.timecodeEl) return;
    const fmt = (sec) => {
      const m = Math.floor(sec / 60);
      const s = Math.floor(sec % 60);
      const cs = Math.floor((sec - Math.floor(sec)) * 100);
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
    };
    const frameIdx = Math.round(comp.currentTime * comp.fps);
    this.timecodeEl.textContent = `${fmt(comp.currentTime)} / ${fmt(comp.duration)}  (#${frameIdx})`;
    if (this.playBtn) {
      this.playBtn.textContent = this.app.isPlaying ? '⏸ 暂停' : '▶ 播放';
      this.playBtn.classList.toggle('playing', this.app.isPlaying);
    }
  }

  _timeToX(t, comp, width) {
    const dur = Math.max(1, comp.duration || 15);
    const spanPx = (width - 24) * this.zoom;
    return 12 + (t / dur) * spanPx - this.scrollX;
  }

  _xToTime(x, comp, width) {
    const dur = Math.max(1, comp.duration || 15);
    const spanPx = (width - 24) * this.zoom;
    let t = ((x - 12 + this.scrollX) / spanPx) * dur;
    t = clamp(t, 0, dur);
    if (this.snap) {
      const step = 1 / (comp.fps || 60);
      t = Math.round(t / step) * step;
    }
    return t;
  }

  drawCanvas() {
    const comp = this.app.getActiveComp();
    if (!comp || !this.canvas) return;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(200, Math.round(rect.width));
    const h = Math.max(120, Math.round(rect.height));
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const rulerH = 28;
    const rowH = 24;

    // Background
    ctx.fillStyle = '#15181e';
    ctx.fillRect(0, 0, w, h);

    // Work Area Highlight
    const waX0 = this._timeToX(comp.workAreaStart ?? 0, comp, w);
    const waX1 = this._timeToX(comp.workAreaEnd ?? comp.duration, comp, w);
    ctx.fillStyle = 'rgba(59, 158, 255, 0.06)';
    ctx.fillRect(waX0, rulerH, waX1 - waX0, h - rulerH);

    // Ruler Ticks
    ctx.fillStyle = '#1b1f27';
    ctx.fillRect(0, 0, w, rulerH);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.fillStyle = '#9aa5b5';
    ctx.font = '10px monospace';
    const dur = comp.duration || 15;
    for (let s = 0; s <= dur; s += 1) {
      const x = this._timeToX(s, comp, w);
      ctx.beginPath(); ctx.moveTo(x, rulerH - 10); ctx.lineTo(x, rulerH); ctx.stroke();
      ctx.fillText(`${s}s`, x + 3, 14);
      if (s < dur) {
        const xm = this._timeToX(s + 0.5, comp, w);
        ctx.beginPath(); ctx.moveTo(xm, rulerH - 5); ctx.lineTo(xm, rulerH); ctx.stroke();
      }
    }

    // Work area top bar
    ctx.fillStyle = '#3b9eff';
    ctx.fillRect(waX0, rulerH - 4, waX1 - waX0, 4);

    if (this.mode === 'dopesheet') {
      const rows = this.getTrackRows();
      const scrollTop = this.leftListEl.scrollTop || 0;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, rulerH, w, h - rulerH);
      ctx.clip();

      for (let ri = 0; ri < rows.length; ri++) {
        const y = rulerH + ri * rowH - scrollTop;
        if (y + rowH < rulerH || y > h) continue;
        const r = rows[ri];

        ctx.fillStyle = ri % 2 === 0 ? 'rgba(255,255,255,0.015)' : 'transparent';
        ctx.fillRect(0, y, w, rowH);
        ctx.strokeStyle = 'rgba(255,255,255,0.04)';
        ctx.beginPath(); ctx.moveTo(0, y + rowH); ctx.lineTo(w, y + rowH); ctx.stroke();

        if (r.kind === 'layer') {
          const l = r.layer;
          const x0 = this._timeToX(l.inPoint ?? 0, comp, w);
          const x1 = this._timeToX(l.outPoint ?? dur, comp, w);
          const barCol = LAYER_COLORS[l.type] || '#3d5a80';
          ctx.fillStyle = barCol;
          ctx.globalAlpha = l.visible === false ? 0.32 : 0.78;
          ctx.fillRect(x0, y + 4, Math.max(6, x1 - x0), rowH - 8);
          ctx.globalAlpha = 1;
          ctx.strokeStyle = this.app.project.selectedLayerIds.includes(l.id) ? '#60a5fa' : 'rgba(255,255,255,0.22)';
          ctx.strokeRect(x0, y + 4, Math.max(6, x1 - x0), rowH - 8);

          // Audio trigger ticks inside audio layer bar
          if (l.type === 'audio') {
            const trigs = getAudioTriggerTimes(l, l.inPoint ?? 0, l.outPoint ?? dur);
            ctx.fillStyle = '#fef08a';
            for (const tt of trigs) {
              const tx = this._timeToX(tt, comp, w);
              ctx.fillRect(tx - 1, y + 5, 2, rowH - 10);
            }
          }

          // Summary keyframe dots on collapsed layer bar
          if (!this.expandedLayerIds.has(l.id)) {
            for (const pInfo of this.getLayerAnimatableProps(l)) {
              for (const k of pInfo.prop.keyframes || []) {
                const kx = this._timeToX(k.time, comp, w);
                ctx.fillStyle = 'rgba(255,255,255,0.7)';
                ctx.fillRect(kx - 2, y + rowH * 0.5 - 2, 4, 4);
              }
            }
          }
        } else {
          // Property keyframes
          for (const k of r.prop.keyframes || []) {
            const kx = this._timeToX(k.time, comp, w);
            const ky = y + rowH * 0.5;
            const kKey = `${r.layer.id}|${r.path}|${k.id}`;
            const isSel = this.selectedKeyframeIds.has(kKey);
            this._drawKeyframeGlyph(ctx, kx, ky, k.interpOut || 'bezier', isSel);
          }
        }
      }

      // Marquee selection box
      if (this.dragState?.kind === 'kfMarquee') {
        const { x0, y0, x1, y1 } = this.dragState;
        ctx.fillStyle = 'rgba(59, 158, 255, 0.18)';
        ctx.strokeStyle = '#3b9eff';
        ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
        ctx.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      }
      ctx.restore();
    } else {
      this._drawCurveEditor(ctx, comp, w, h, rulerH);
    }

    // Playhead
    const px = this._timeToX(comp.currentTime, comp, w);
    ctx.strokeStyle = '#ff6b35';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
    ctx.fillStyle = '#ff6b35';
    ctx.beginPath();
    ctx.moveTo(px - 6, 0); ctx.lineTo(px + 6, 0); ctx.lineTo(px, 9);
    ctx.closePath(); ctx.fill();
  }

  _drawKeyframeGlyph(ctx, x, y, interp, selected) {
    ctx.save();
    ctx.fillStyle = selected ? '#fbbf24' : '#60a5fa';
    ctx.strokeStyle = selected ? '#ffffff' : '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (interp === 'hold') {
      ctx.rect(x - 4, y - 4, 8, 8);
    } else if (interp === 'bezier') {
      ctx.moveTo(x, y - 5.5);
      ctx.quadraticCurveTo(x + 2.5, y, x + 5.5, y);
      ctx.quadraticCurveTo(x + 2.5, y, x, y + 5.5);
      ctx.quadraticCurveTo(x - 2.5, y, x - 5.5, y);
      ctx.quadraticCurveTo(x - 2.5, y, x, y - 5.5);
    } else {
      ctx.moveTo(x, y - 5); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 5, y); ctx.closePath();
    }
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  _getSelectedCurveTarget(comp) {
    const selLayer = comp.layers.find((l) => this.app.project.selectedLayerIds.includes(l.id)) || comp.layers[0];
    if (!selLayer) return null;
    const props = this.getLayerAnimatableProps(selLayer);
    const chosen = props.find((p) => p.path === this.app.project.selectedPropPath)
      || props.find((p) => p.prop.animated || p.prop.expression?.enabled)
      || props[0];
    return chosen ? { layer: selLayer, ...chosen } : null;
  }

  _drawCurveEditor(ctx, comp, w, h, topY) {
    const padB = 20;
    const plotH = Math.max(40, h - topY - padB);
    const target = this._getSelectedCurveTarget(comp);
    if (!target) return;

    const { layer, path, label, prop } = target;
    const isSpeed = this.mode === 'speedCurve';
    const isSpatial = path === 'transform.position';
    const samples = 140;
    const pts = [];
    let minV = Infinity, maxV = -Infinity;

    for (let i = 0; i <= samples; i++) {
      const t = (i / samples) * comp.duration;
      let val;
      if (isSpeed) {
        val = evalKeyframedProperty(prop, t, { isSpatial }).speed;
      } else {
        const raw = evaluateProperty(comp, layer, path, prop, t, { isSpatial });
        val = Array.isArray(raw) ? (raw[0] ?? 0) : (typeof raw === 'number' ? raw : 0);
      }
      pts.push({ t, val });
      if (val < minV) minV = val;
      if (val > maxV) maxV = val;
    }

    if (Math.abs(maxV - minV) < 1e-4) { minV -= 10; maxV += 10; }
    const span = maxV - minV;
    minV -= span * 0.14;
    maxV += span * 0.14;

    const valToY = (v) => topY + plotH - ((v - minV) / (maxV - minV)) * plotH;
    this._curveMetrics = { topY, plotH, minV, maxV, target, isSpeed, isSpatial };

    // Grid lines
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.fillStyle = '#8b95a5';
    ctx.font = '10px monospace';
    for (let g = 0; g <= 4; g++) {
      const gv = lerp(minV, maxV, g / 4);
      const gy = valToY(gv);
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
      ctx.fillText(gv.toFixed(1), 6, gy - 3);
    }

    // Plot curve
    ctx.strokeStyle = prop.expression?.enabled ? '#c084fc' : (isSpeed ? '#fb923c' : '#38bdf8');
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const x = this._timeToX(pts[i].t, comp, w);
      const y = valToY(pts[i].val);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Draw Keyframes & Editable Bezier Handles
    if (!isSpeed) {
      const kfs = prop.keyframes || [];
      for (let ki = 0; ki < kfs.length; ki++) {
        const k = kfs[ki];
        const kv = Array.isArray(k.value) ? (k.value[0] ?? 0) : (typeof k.value === 'number' ? k.value : 0);
        const kx = this._timeToX(k.time, comp, w);
        const ky = valToY(kv);
        const kKey = `${layer.id}|${path}|${k.id}`;
        const isSel = this.selectedKeyframeIds.has(kKey);

        // Handles for Bezier segments
        if (ki < kfs.length - 1 && (k.interpOut || 'bezier') === 'bezier') {
          const kNext = kfs[ki + 1];
          const dt = kNext.time - k.time;
          const nv = Array.isArray(kNext.value) ? (kNext.value[0] ?? 0) : (typeof kNext.value === 'number' ? kNext.value : 0);
          const ctrl = getSegmentBezierControls(k, kNext);
          const hx = this._timeToX(k.time + dt * ctrl.x1, comp, w);
          const hy = valToY(lerp(kv, nv, ctrl.y1));
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
          ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(hx, hy); ctx.stroke();
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath(); ctx.arc(hx, hy, 4, 0, Math.PI * 2); ctx.fill();
        }
        if (ki > 0 && (k.interpIn || 'bezier') === 'bezier') {
          const kPrev = kfs[ki - 1];
          const dt = k.time - kPrev.time;
          const pv = Array.isArray(kPrev.value) ? (kPrev.value[0] ?? 0) : (typeof kPrev.value === 'number' ? kPrev.value : 0);
          const ctrl = getSegmentBezierControls(kPrev, k);
          const hx = this._timeToX(kPrev.time + dt * ctrl.x2, comp, w);
          const hy = valToY(lerp(pv, kv, ctrl.y2));
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
          ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(hx, hy); ctx.stroke();
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath(); ctx.arc(hx, hy, 4, 0, Math.PI * 2); ctx.fill();
        }

        this._drawKeyframeGlyph(ctx, kx, ky, k.interpOut || 'bezier', isSel);
      }
    }

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '11px sans-serif';
    ctx.fillText(
      `${layer.name} · ${label} (${isSpeed ? '实际运动速度曲线' : prop.expression?.enabled ? '表达式求值曲线' : '值曲线'})`,
      56,
      topY + 15
    );
    ctx.restore();
  }

  _onCanvasDown(e) {
    const comp = this.app.getActiveComp();
    if (!comp) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const w = rect.width;
    const rulerH = 28;
    const rowH = 24;

    // Ruler scrub
    if (y <= rulerH) {
      this.dragState = { kind: 'scrub' };
      this.app.seekTo(this._xToTime(x, comp, w));
      return;
    }

    if (this.mode !== 'dopesheet' && this._curveMetrics) {
      const { topY, plotH, minV, maxV, target, isSpeed } = this._curveMetrics;
      const valToY = (v) => topY + plotH - ((v - minV) / (maxV - minV)) * plotH;
      const kfs = target.prop.keyframes || [];
      if (!isSpeed) {
        // Check ease handles first
        for (let ki = 0; ki < kfs.length; ki++) {
          const k = kfs[ki];
          const kv = Array.isArray(k.value) ? (k.value[0] ?? 0) : (typeof k.value === 'number' ? k.value : 0);
          if (ki < kfs.length - 1 && (k.interpOut || 'bezier') === 'bezier') {
            const kNext = kfs[ki + 1];
            const nv = Array.isArray(kNext.value) ? (kNext.value[0] ?? 0) : (typeof kNext.value === 'number' ? kNext.value : 0);
            const ctrl = getSegmentBezierControls(k, kNext);
            const hx = this._timeToX(k.time + (kNext.time - k.time) * ctrl.x1, comp, w);
            const hy = valToY(lerp(kv, nv, ctrl.y1));
            if (Math.hypot(x - hx, y - hy) < 10) {
              this.app.history.beginAction(this.app.project);
              this.dragState = { kind: 'curveHandleOut', k, kNext, kv, nv };
              return;
            }
          }
          if (ki > 0 && (k.interpIn || 'bezier') === 'bezier') {
            const kPrev = kfs[ki - 1];
            const pv = Array.isArray(kPrev.value) ? (kPrev.value[0] ?? 0) : (typeof kPrev.value === 'number' ? kPrev.value : 0);
            const ctrl = getSegmentBezierControls(kPrev, k);
            const hx = this._timeToX(kPrev.time + (k.time - kPrev.time) * ctrl.x2, comp, w);
            const hy = valToY(lerp(pv, kv, ctrl.y2));
            if (Math.hypot(x - hx, y - hy) < 10) {
              this.app.history.beginAction(this.app.project);
              this.dragState = { kind: 'curveHandleIn', k, kPrev, pv, kv };
              return;
            }
          }
          const kx = this._timeToX(k.time, comp, w);
          const ky = valToY(kv);
          if (Math.hypot(x - kx, y - ky) < 10) {
            this.app.history.beginAction(this.app.project);
            this.selectedKeyframeIds = new Set([`${target.layer.id}|${target.path}|${k.id}`]);
            this.dragState = { kind: 'curveKf', k, prop: target.prop, startX: x, startY: y, startTime: k.time, startVal: kv };
            this.drawCanvas();
            return;
          }
        }
      }
      return;
    }

    // Dopesheet hits
    const rows = this.getTrackRows();
    const scrollTop = this.leftListEl.scrollTop || 0;
    const ri = Math.floor((y - rulerH + scrollTop) / rowH);
    if (ri >= 0 && ri < rows.length) {
      const row = rows[ri];
      if (row.kind === 'prop') {
        const cy = rulerH + ri * rowH - scrollTop + rowH * 0.5;
        for (const k of row.prop.keyframes || []) {
          const kx = this._timeToX(k.time, comp, w);
          if (Math.hypot(x - kx, y - cy) < 9) {
            const kKey = `${row.layer.id}|${row.path}|${k.id}`;
            if (e.shiftKey) {
              if (this.selectedKeyframeIds.has(kKey)) this.selectedKeyframeIds.delete(kKey);
              else this.selectedKeyframeIds.add(kKey);
            } else if (!this.selectedKeyframeIds.has(kKey)) {
              this.selectedKeyframeIds = new Set([kKey]);
            }
            this.app.history.beginAction(this.app.project);
            const items = this._getSelectedKeyframeRefs(comp);
            const times = items.map((it) => it.kf.time);
            this.dragState = {
              kind: e.altKey && items.length >= 2 ? 'kfStretch' : 'kfMove',
              startTime: this._xToTime(x, comp, w),
              minT: Math.min(...times),
              maxT: Math.max(...times),
              items: items.map((it) => ({ ...it, origTime: it.kf.time })),
            };
            this.drawCanvas();
            return;
          }
        }
      } else if (row.kind === 'layer') {
        const l = row.layer;
        const x0 = this._timeToX(l.inPoint ?? 0, comp, w);
        const x1 = this._timeToX(l.outPoint ?? comp.duration, comp, w);
        if (Math.abs(x - x0) < 7) {
          this.app.history.beginAction(this.app.project);
          this.dragState = { kind: 'trimIn', layer: l, startOut: l.outPoint ?? comp.duration };
          return;
        }
        if (Math.abs(x - x1) < 7) {
          this.app.history.beginAction(this.app.project);
          this.dragState = { kind: 'trimOut', layer: l, startIn: l.inPoint ?? 0 };
          return;
        }
        if (x > x0 && x < x1) {
          this.app.history.beginAction(this.app.project);
          this.dragState = {
            kind: 'slipBar',
            layer: l,
            startMouseT: this._xToTime(x, comp, w),
            origIn: l.inPoint ?? 0,
            origOut: l.outPoint ?? comp.duration,
          };
          return;
        }
      }
    }

    // Marquee select keyframes
    if (!e.shiftKey) this.selectedKeyframeIds.clear();
    this.dragState = { kind: 'kfMarquee', x0: x, y0: y, x1: x, y1: y };
    this.drawCanvas();
  }

  _onCanvasMove(e) {
    if (!this.dragState) return;
    const comp = this.app.getActiveComp();
    if (!comp) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const w = rect.width;
    const d = this.dragState;

    if (d.kind === 'scrub') {
      this.app.seekTo(this._xToTime(x, comp, w));
      return;
    }
    if (d.kind === 'kfMarquee') {
      d.x1 = x; d.y1 = y;
      this.drawCanvas();
      return;
    }
    if (d.kind === 'kfMove') {
      const curT = this._xToTime(x, comp, w);
      const dt = curT - d.startTime;
      for (const it of d.items) {
        it.kf.time = clamp(Number((it.origTime + dt).toFixed(4)), 0, comp.duration);
        sortKeyframes(it.prop);
      }
      this.app.requestRender();
      this.drawCanvas();
      return;
    }
    if (d.kind === 'kfStretch') {
      const curT = this._xToTime(x, comp, w);
      const span = Math.max(0.05, d.maxT - d.minT);
      const anchor = Math.abs(d.startTime - d.minT) < Math.abs(d.startTime - d.maxT) ? d.maxT : d.minT;
      const newSpan = Math.max(0.05, Math.abs(curT - anchor));
      const scale = newSpan / span;
      for (const it of d.items) {
        it.kf.time = clamp(Number((anchor + (it.origTime - anchor) * scale).toFixed(4)), 0, comp.duration);
        sortKeyframes(it.prop);
      }
      this.app.requestRender();
      this.drawCanvas();
      return;
    }
    if (d.kind === 'trimIn') {
      d.layer.inPoint = clamp(this._xToTime(x, comp, w), 0, d.startOut - 0.05);
      this.app.requestRender();
      this.drawCanvas();
      return;
    }
    if (d.kind === 'trimOut') {
      d.layer.outPoint = clamp(this._xToTime(x, comp, w), d.startIn + 0.05, comp.duration);
      this.app.requestRender();
      this.drawCanvas();
      return;
    }
    if (d.kind === 'slipBar') {
      const dt = this._xToTime(x, comp, w) - d.startMouseT;
      const dur = d.origOut - d.origIn;
      const ni = clamp(d.origIn + dt, 0, comp.duration - dur);
      d.layer.inPoint = ni;
      d.layer.outPoint = ni + dur;
      this.app.requestRender();
      this.drawCanvas();
      return;
    }
    if (d.kind === 'curveKf' && this._curveMetrics) {
      const { topY, plotH, minV, maxV } = this._curveMetrics;
      const newT = clamp(this._xToTime(x, comp, w), 0, comp.duration);
      const newV = lerp(maxV, minV, clamp((y - topY) / plotH, 0, 1));
      d.k.time = newT;
      if (typeof d.k.value === 'number') d.k.value = Number(newV.toFixed(2));
      else if (Array.isArray(d.k.value)) d.k.value[0] = Number(newV.toFixed(2));
      sortKeyframes(d.prop);
      this.app.requestRender();
      this.drawCanvas();
      return;
    }
    if (d.kind === 'curveHandleOut' && this._curveMetrics) {
      const { topY, plotH, minV, maxV } = this._curveMetrics;
      const dt = Math.max(0.01, d.kNext.time - d.k.time);
      const ht = this._xToTime(x, comp, w);
      const hv = lerp(maxV, minV, clamp((y - topY) / plotH, 0, 1));
      const inf = clamp((ht - d.k.time) / dt, 0.02, 0.95);
      const dv = d.nv - d.kv;
      const spd = Math.abs(dv) > 1e-4 ? (hv - d.kv) / (dv * inf) : 0;
      d.k.interpOut = 'bezier';
      d.k.outEase = { influence: inf, speed: clamp(spd, -3, 4) };
      this.app.requestRender();
      this.drawCanvas();
      return;
    }
    if (d.kind === 'curveHandleIn' && this._curveMetrics) {
      const { topY, plotH, minV, maxV } = this._curveMetrics;
      const dt = Math.max(0.01, d.k.time - d.kPrev.time);
      const ht = this._xToTime(x, comp, w);
      const hv = lerp(maxV, minV, clamp((y - topY) / plotH, 0, 1));
      const inf = clamp((d.k.time - ht) / dt, 0.02, 0.95);
      const dv = d.kv - d.pv;
      const spd = Math.abs(dv) > 1e-4 ? (d.kv - hv) / (dv * inf) : 0;
      d.k.interpIn = 'bezier';
      d.k.inEase = { influence: inf, speed: clamp(spd, -3, 4) };
      this.app.requestRender();
      this.drawCanvas();
    }
  }

  _onCanvasUp() {
    if (!this.dragState) return;
    const d = this.dragState;
    this.dragState = null;

    if (d.kind === 'kfMarquee') {
      const comp = this.app.getActiveComp();
      if (comp) {
        const w = this.canvas.getBoundingClientRect().width;
        const rows = this.getTrackRows();
        const scrollTop = this.leftListEl.scrollTop || 0;
        const x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1);
        const y0 = Math.min(d.y0, d.y1), y1 = Math.max(d.y0, d.y1);
        for (let ri = 0; ri < rows.length; ri++) {
          const r = rows[ri];
          if (r.kind !== 'prop') continue;
          const cy = 28 + ri * 24 - scrollTop + 12;
          if (cy < y0 || cy > y1) continue;
          for (const k of r.prop.keyframes || []) {
            const kx = this._timeToX(k.time, comp, w);
            if (kx >= x0 && kx <= x1) {
              this.selectedKeyframeIds.add(`${r.layer.id}|${r.path}|${k.id}`);
            }
          }
        }
        this.drawCanvas();
      }
      return;
    }

    if (d.kind !== 'scrub') {
      this.app.history.commitAction(this.app.project, '时间轴编辑');
      this.app.updateUI?.();
    }
  }

  _getSelectedKeyframeRefs(comp) {
    const out = [];
    for (const key of this.selectedKeyframeIds) {
      const [lid, pPath, kid] = key.split('|');
      const layer = comp.layers.find((l) => l.id === lid);
      if (!layer) continue;
      const pInfo = this.getLayerAnimatableProps(layer).find((p) => p.path === pPath);
      if (!pInfo) continue;
      const kf = pInfo.prop.keyframes?.find((k) => k.id === kid);
      if (kf) out.push({ layer, path: pPath, prop: pInfo.prop, kf, key });
    }
    return out;
  }

  setSelectedInterpolation(mode) {
    const comp = this.app.getActiveComp();
    if (!comp) return;
    const refs = this._getSelectedKeyframeRefs(comp);
    if (refs.length === 0) return;
    this.app.history.pushSnapshot(this.app.project, `设置插值: ${mode}`);
    for (const { kf } of refs) {
      kf.interpIn = mode;
      kf.interpOut = mode;
      if (mode === 'bezier') applyEasyEase(kf, 0.333);
    }
    this.app.requestRender();
    this.drawCanvas();
  }

  applyEasyEaseToSelected() {
    this.setSelectedInterpolation('bezier');
  }

  deleteSelectedKeyframes() {
    const comp = this.app.getActiveComp();
    if (!comp || this.selectedKeyframeIds.size === 0) return false;
    const refs = this._getSelectedKeyframeRefs(comp);
    if (refs.length === 0) return false;
    this.app.history.pushSnapshot(this.app.project, '删除关键帧');
    for (const { prop, kf } of refs) {
      prop.keyframes = prop.keyframes.filter((x) => x.id !== kf.id);
    }
    this.selectedKeyframeIds.clear();
    this.app.requestRender();
    this.drawCanvas();
    return true;
  }

  copySelectedKeyframes() {
    const comp = this.app.getActiveComp();
    if (!comp) return;
    const refs = this._getSelectedKeyframeRefs(comp);
    if (refs.length === 0) return;
    const minT = Math.min(...refs.map((r) => r.kf.time));
    this.clipboardKeyframes = refs.map((r) => ({
      path: r.path,
      dt: r.kf.time - minT,
      kf: structuredClone(r.kf),
    }));
  }

  pasteKeyframesAtCurrentTime() {
    const comp = this.app.getActiveComp();
    if (!comp || this.clipboardKeyframes.length === 0) return;
    const targetLayer = comp.layers.find((l) => this.app.project.selectedLayerIds.includes(l.id));
    if (!targetLayer) return;
    this.app.history.pushSnapshot(this.app.project, '粘贴关键帧');
    const props = this.getLayerAnimatableProps(targetLayer);
    for (const item of this.clipboardKeyframes) {
      const pInfo = props.find((p) => p.path === item.path);
      if (pInfo) {
        const pasteT = clamp(comp.currentTime + item.dt, 0, comp.duration);
        setKeyframeAtTime(pInfo.prop, pasteT, item.kf.value, item.kf);
      }
    }
    this.app.requestRender();
    this.render();
  }

  jumpToAdjacentKeyframe(dir) {
    const comp = this.app.getActiveComp();
    if (!comp) return;
    const times = new Set();
    const layers = this.app.project.selectedLayerIds.length > 0
      ? comp.layers.filter((l) => this.app.project.selectedLayerIds.includes(l.id))
      : comp.layers;
    for (const l of layers) {
      for (const pInfo of this.getLayerAnimatableProps(l)) {
        for (const k of pInfo.prop.keyframes || []) times.add(k.time);
      }
    }
    const sorted = Array.from(times).sort((a, b) => a - b);
    const cur = comp.currentTime;
    const eps = 1e-3;
    if (dir < 0) {
      const prev = sorted.filter((t) => t < cur - eps);
      if (prev.length) this.app.seekTo(prev[prev.length - 1]);
    } else {
      const next = sorted.filter((t) => t > cur + eps);
      if (next.length) this.app.seekTo(next[0]);
    }
  }
}

const LAYER_BADGES = {
  shape: '形状',
  text: '文字',
  null: '空层',
  adjustment: '调整',
  precomp: '预合',
  camera: '摄像',
  light: '灯光',
  mesh3d: '3D体',
  particle: '粒子',
  field: '空间场',
  audio: '音色',
};

const LAYER_COLORS = {
  shape: '#2b5876',
  text: '#7f3f3a',
  null: '#6b3b3b',
  adjustment: '#574270',
  precomp: '#5b4b2a',
  camera: '#285e58',
  light: '#6b5b2a',
  mesh3d: '#2c4c7e',
  particle: '#7c3f1d',
  field: '#533575',
  audio: '#255c42',
};

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
