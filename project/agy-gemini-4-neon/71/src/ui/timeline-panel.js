// Bottom Dock Tab 1: AE-Style Timeline Panel
// - Layer stack: visibility, lock, 3D, motion blur, color badge, name, parent selector (preserving transform),
//   expand animatable properties, reorder up/down, duplicate, delete
// - Canvas track view synced vertically with layer stack:
//   - Time ruler (scrub, zoom, snap), draggable work area, draggable In/Out trim bars, audio waveforms
//   - Keyframes (Linear diamond, Bezier hourglass, Hold square): click, marquee box-select, drag move,
//     Alt-drag / button proportional time stretch, copy/paste, delete, F9 Easy Ease

import { clamp } from '../core/math.js';
import {
  LAYER_TYPE_META, setLayerParentPreservingTransform, nextId
} from '../core/project.js';
import {
  applyEasyEase, sortKeyframes, stretchKeyframes, cloneVal
} from '../core/animation.js';
import { evaluateAudioLayerAmplitude } from '../simulation/audio.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

export function collectAnimatedProps(layer) {
  const list = [];
  const pushIf = (prop, path, label) => {
    if (!prop || typeof prop !== 'object' || !('keyframes' in prop)) return;
    if (prop.animated || (prop.expression && prop.expression.trim())) {
      list.push({ prop, path, label });
    }
  };
  if (layer.transform) {
    pushIf(layer.transform.position, 'transform.position', '位置');
    pushIf(layer.transform.anchor, 'transform.anchor', '锚点');
    pushIf(layer.transform.scale, 'transform.scale', '缩放');
    pushIf(layer.transform.rotation, 'transform.rotation', '旋转 Z');
    if (layer.is3D) {
      pushIf(layer.transform.rotationX, 'transform.rotationX', '旋转 X');
      pushIf(layer.transform.rotationY, 'transform.rotationY', '旋转 Y');
    }
    pushIf(layer.transform.opacity, 'transform.opacity', '不透明度');
  }
  if (layer.geo3d) {
    pushIf(layer.geo3d.extrudeDepth, 'geo3d.extrudeDepth', '挤出深度');
    pushIf(layer.geo3d.bevelSize, 'geo3d.bevelSize', '倒角尺寸');
    pushIf(layer.geo3d.bend, 'geo3d.bend', '弯曲');
    pushIf(layer.geo3d.twist, 'geo3d.twist', '扭转');
  }
  if (layer.material) {
    pushIf(layer.material.emissiveIntensity, 'material.emissiveIntensity', '自发光强度');
    pushIf(layer.material.metallic, 'material.metallic', '金属度');
    pushIf(layer.material.roughness, 'material.roughness', '粗糙度');
    pushIf(layer.material.opacity, 'material.opacity', '材质不透明');
  }
  if (layer.camera) {
    pushIf(layer.camera.target, 'camera.target', '目标点');
    pushIf(layer.camera.fov, 'camera.fov', '视角 FOV');
    pushIf(layer.camera.focusDistance, 'camera.focusDistance', '对焦距离');
    pushIf(layer.camera.aperture, 'camera.aperture', '光圈景深');
  }
  if (layer.light) {
    pushIf(layer.light.intensity, 'light.intensity', '光强');
    pushIf(layer.light.target, 'light.target', '光照目标');
  }
  if (layer.field) {
    pushIf(layer.field.strength, 'field.strength', '场强度');
    pushIf(layer.field.radius, 'field.radius', '场半径');
  }
  if (layer.shape) {
    pushIf(layer.shape.fillOpacity, 'shape.fillOpacity', '填充不透明');
    pushIf(layer.shape.strokeWidth, 'shape.strokeWidth', '描边宽');
    for (const op of (layer.shape.ops || [])) {
      for (const [k, v] of Object.entries(op.params || {})) {
        pushIf(v, `shapeOp.${op.id}.${k}`, `${op.name}.${v.label || k}`);
      }
    }
    for (const item of (layer.shape.items || [])) {
      pushIf(item.path, `shape.${item.id}.path`, `${item.name}.路径形变`);
    }
  }
  if (layer.text) {
    pushIf(layer.text.fontSize, 'text.fontSize', '字号');
    pushIf(layer.text.letterSpacing, 'text.letterSpacing', '字距');
    if (layer.text.animator) {
      for (const [k, v] of Object.entries(layer.text.animator)) {
        pushIf(v, `text.animator.${k}`, `文字动画.${v.label || k}`);
      }
    }
  }
  if (layer.particle) {
    for (const em of (layer.particle.emitters || [])) {
      pushIf(em.rate, `particle.emitter.${em.id}.rate`, `${em.name}.速率`);
      pushIf(em.speed, `particle.emitter.${em.id}.speed`, `${em.name}.速度`);
    }
    pushIf(layer.particle.attractorStrength, 'particle.attractorStrength', '吸引/排斥');
  }
  if (layer.precomp) {
    pushIf(layer.precomp.timeRemap, 'precomp.timeRemap', '时间重映射');
  }
  for (const fx of (layer.effects || [])) {
    for (const [k, v] of Object.entries(fx.params || {})) {
      pushIf(v, `effect.${fx.id}.${k}`, `${fx.name}.${v.label || k}`);
    }
  }
  for (const m of (layer.masks || [])) {
    pushIf(m.feather, `mask.${m.id}.feather`, `${m.name}.羽化`);
    pushIf(m.opacity, `mask.${m.id}.opacity`, `${m.name}.不透明`);
  }
  return list;
}

const ROW_H = 26;
const SUB_H = 22;
const RULER_H = 26;

export class TimelinePanel {
  constructor(containerEl, app) {
    this.container = containerEl;
    this.app = app;
    this.zoom = 1.0;
    this.scrollX = 0;
    this.scrollY = 0;
    this.snapEnabled = true;
    this.selectedKfKeys = new Set(); // `${layerId}|${propPath}|${kfId}`
    this.clipboardKfs = [];
    this.rows = []; // flattened visible rows [{ kind:'layer'|'prop', y, h, layer, propInfo }]
    this.drag = null;
    this._buildShell();
  }

  _buildShell() {
    this.container.innerHTML = `
      <div class="tl-wrap">
        <div class="tl-left">
          <div class="tl-left-hdr">
            <span title="可见">👁</span>
            <span title="锁定">🔒</span>
            <span title="3D">3D</span>
            <span title="运动模糊">MB</span>
            <span></span>
            <span>图层名称</span>
            <span>父级</span>
            <span style="text-align:right">操作</span>
          </div>
          <div id="tl-layers-scroll" class="tl-layers-scroll"></div>
        </div>
        <div class="tl-right">
          <canvas id="timeline-canvas"></canvas>
        </div>
      </div>
    `;
    this.listEl = this.container.querySelector('#tl-layers-scroll');
    this.canvas = this.container.querySelector('#timeline-canvas');
    this.ctx = this.canvas.getContext('2d');

    this.listEl.addEventListener('scroll', () => {
      this.scrollY = this.listEl.scrollTop;
      this.drawCanvas();
    });
    this._bindCanvasEvents();
  }

  renderToolbar(toolsEl) {
    toolsEl.innerHTML = `
      <button class="mini-btn" id="tl-easy-ease" title="所选关键帧缓入缓出 (F9)">F9 缓入缓出</button>
      <select class="compact-select mini-select" id="tl-interp-sel" title="设置所选关键帧插值">
        <option value="">插值模式…</option>
        <option value="linear">线性 (Linear)</option>
        <option value="bezier">贝塞尔 (Bezier)</option>
        <option value="hold">定格 (Hold)</option>
      </select>
      <button class="mini-btn" id="tl-stretch-btn" title="按比例拉伸所选关键帧 (×1.25)">拉伸×1.25</button>
      <button class="mini-btn" id="tl-shrink-btn" title="按比例压缩所选关键帧 (×0.8)">压缩×0.8</button>
      <button class="mini-btn ${this.snapEnabled ? 'active' : ''}" id="tl-snap-btn" title="吸附帧与关键帧">吸附</button>
      <button class="mini-btn" id="tl-zoom-out">−</button>
      <span style="font-size:10.5px;color:var(--text-muted)">${Math.round(this.zoom * 100)}%</span>
      <button class="mini-btn" id="tl-zoom-in">+</button>
    `;
    toolsEl.querySelector('#tl-easy-ease')?.addEventListener('click', () => this.applyEasyEaseSelected());
    toolsEl.querySelector('#tl-interp-sel')?.addEventListener('change', (e) => {
      if (e.target.value) this.setSelectedInterpolation(e.target.value);
      e.target.value = '';
    });
    toolsEl.querySelector('#tl-stretch-btn')?.addEventListener('click', () => this.stretchSelected(1.25));
    toolsEl.querySelector('#tl-shrink-btn')?.addEventListener('click', () => this.stretchSelected(0.8));
    toolsEl.querySelector('#tl-snap-btn')?.addEventListener('click', () => {
      this.snapEnabled = !this.snapEnabled;
      this.renderToolbar(toolsEl);
    });
    toolsEl.querySelector('#tl-zoom-in')?.addEventListener('click', () => { this.zoom = clamp(this.zoom * 1.35, 0.5, 10); this.renderToolbar(toolsEl); this.drawCanvas(); });
    toolsEl.querySelector('#tl-zoom-out')?.addEventListener('click', () => { this.zoom = clamp(this.zoom / 1.35, 0.5, 10); this.renderToolbar(toolsEl); this.drawCanvas(); });
  }

  renderList() {
    const comp = this.app.getActiveComp();
    if (!comp) return;
    this.rows = [];
    const html = [];
    let y = 0;

    for (let i = 0; i < comp.layers.length; i++) {
      const layer = comp.layers[i];
      const meta = LAYER_TYPE_META[layer.type] || { color: '#888', badge: '?' };
      const isSel = this.app.selectedLayerIds.has(layer.id);
      const animProps = collectAnimatedProps(layer);

      this.rows.push({ kind: 'layer', y, h: ROW_H, layer, layerIdx: i });
      y += ROW_H;

      html.push(`
        <div class="tl-row ${isSel ? 'selected' : ''}" data-tl-layer="${layer.id}">
          <button class="tl-flag eye ${layer.visible ? 'on' : ''}" data-tl-vis="${layer.id}" title="显示/隐藏">${layer.visible ? '●' : '○'}</button>
          <button class="tl-flag lock ${layer.locked ? 'on' : ''}" data-tl-lock="${layer.id}" title="锁定">${layer.locked ? '🔒' : '·'}</button>
          <button class="tl-flag cube ${layer.is3D ? 'on' : ''}" data-tl-3d="${layer.id}" title="3D开关">${layer.is3D ? '◩' : '□'}</button>
          <button class="tl-flag mblur ${layer.motionBlur ? 'on' : ''}" data-tl-mb="${layer.id}" title="运动模糊">${layer.motionBlur ? '◉' : '◌'}</button>
          <span class="tl-badge" style="background:${meta.color}">${meta.badge}</span>
          <span class="tl-name" data-tl-expand="${layer.id}" title="${esc(layer.name)}">
            <span style="color:var(--text-dim);margin-right:3px">${animProps.length ? (layer.expanded ? '▾' : '▸') : '·'}</span>${esc(layer.name)}
          </span>
          <select class="tl-parent-sel" data-tl-parent="${layer.id}" title="父级">
            <option value="">无</option>
            ${comp.layers.filter(l => l.id !== layer.id).map(l =>
              `<option value="${l.id}" ${layer.parentId === l.id ? 'selected' : ''}>${esc(l.name.slice(0, 7))}</option>`
            ).join('')}
          </select>
          <div class="tl-row-ops">
            <button class="tl-flag" data-tl-up="${i}" title="上移">↑</button>
            <button class="tl-flag" data-tl-down="${i}" title="下移">↓</button>
            <button class="tl-flag" data-tl-dup="${layer.id}" title="复制">⧉</button>
          </div>
        </div>
      `);

      if (layer.expanded) {
        for (const pInfo of animProps) {
          this.rows.push({ kind: 'prop', y, h: SUB_H, layer, propInfo: pInfo });
          y += SUB_H;
          const activeProp = this.app.activeGraphProp && this.app.activeGraphProp.layerId === layer.id && this.app.activeGraphProp.propPath === pInfo.path;
          html.push(`
            <div class="tl-row sub-prop ${activeProp ? 'active-prop' : ''}" data-tl-prop="${layer.id}|${pInfo.path}">
              <span style="color:${pInfo.prop.expression ? 'var(--cyan)' : 'var(--accent)'}">${pInfo.prop.expression ? 'fx' : '◆'}</span>
              <span></span>
              <span class="tl-name" style="color:var(--text-muted)">${esc(pInfo.label)}</span>
              <span style="font-size:10px;color:var(--text-dim);text-align:right">${pInfo.prop.keyframes.length} K</span>
            </div>
          `);
        }
      }
    }

    this.listEl.innerHTML = html.join('');
    this.listEl.scrollTop = this.scrollY;
    this._bindListEvents(comp);
    this.drawCanvas();
  }

  _bindListEvents(comp) {
    this.listEl.querySelectorAll('[data-tl-layer]').forEach(row => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('button, select')) return;
        const id = row.dataset.tlLayer;
        if (e.shiftKey) {
          if (this.app.selectedLayerIds.has(id)) this.app.selectedLayerIds.delete(id);
          else this.app.selectedLayerIds.add(id);
        } else {
          this.app.selectedLayerIds = new Set([id]);
        }
        this.app.onSelectionChanged();
      });
    });

    this.listEl.querySelectorAll('[data-tl-expand]').forEach(sp => {
      sp.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        const l = comp.layers.find(x => x.id === sp.dataset.tlExpand);
        if (l) { l.expanded = !l.expanded; this.renderList(); }
      });
    });

    this.listEl.querySelectorAll('[data-tl-prop]').forEach(row => {
      row.addEventListener('click', () => {
        const [lid, path] = row.dataset.tlProp.split('|');
        this.app.selectedLayerIds = new Set([lid]);
        this.app.setActiveGraphProp(lid, path);
        this.app.onSelectionChanged();
      });
    });

    this.listEl.querySelectorAll('[data-tl-vis]').forEach(b => b.addEventListener('click', () => {
      const l = comp.layers.find(x => x.id === b.dataset.tlVis);
      if (l) { l.visible = !l.visible; this.app.commitMutation('切换图层可见'); }
    }));
    this.listEl.querySelectorAll('[data-tl-lock]').forEach(b => b.addEventListener('click', () => {
      const l = comp.layers.find(x => x.id === b.dataset.tlLock);
      if (l) { l.locked = !l.locked; this.app.commitMutation('切换锁定'); }
    }));
    this.listEl.querySelectorAll('[data-tl-3d]').forEach(b => b.addEventListener('click', () => {
      const l = comp.layers.find(x => x.id === b.dataset.tl3d);
      if (l && !['camera', 'light', 'geo3d', 'particle', 'field', 'audio'].includes(l.type)) {
        l.is3D = !l.is3D;
        this.app.commitMutation('切换 3D 图层');
      }
    }));
    this.listEl.querySelectorAll('[data-tl-mb]').forEach(b => b.addEventListener('click', () => {
      const l = comp.layers.find(x => x.id === b.dataset.tlMb);
      if (l) { l.motionBlur = !l.motionBlur; this.app.commitMutation('切换运动模糊'); }
    }));
    this.listEl.querySelectorAll('[data-tl-parent]').forEach(sel => sel.addEventListener('change', () => {
      const l = comp.layers.find(x => x.id === sel.dataset.tlParent);
      if (l) {
        setLayerParentPreservingTransform(comp, l, sel.value || null, this.app.currentTime);
        this.app.commitMutation('更改父级');
      }
    }));
    this.listEl.querySelectorAll('[data-tl-up]').forEach(b => b.addEventListener('click', () => {
      const i = +b.dataset.tlUp;
      if (i > 0) { const [it] = comp.layers.splice(i, 1); comp.layers.splice(i - 1, 0, it); this.app.commitMutation('上移图层'); }
    }));
    this.listEl.querySelectorAll('[data-tl-down]').forEach(b => b.addEventListener('click', () => {
      const i = +b.dataset.tlDown;
      if (i < comp.layers.length - 1) { const [it] = comp.layers.splice(i, 1); comp.layers.splice(i + 1, 0, it); this.app.commitMutation('下移图层'); }
    }));
    this.listEl.querySelectorAll('[data-tl-dup]').forEach(b => b.addEventListener('click', () => {
      const l = comp.layers.find(x => x.id === b.dataset.tlDup);
      if (l) {
        const copy = cloneVal(l);
        copy.id = nextId(l.type);
        copy.name = l.name + ' 副本';
        const idx = comp.layers.indexOf(l);
        comp.layers.splice(idx, 0, copy);
        this.app.selectedLayerIds = new Set([copy.id]);
        this.app.commitMutation('复制图层');
      }
    }));
  }

  _timeToX(t, comp, W) {
    const pxPerSec = ((W - 24) / Math.max(1, comp.duration)) * this.zoom;
    return 12 + t * pxPerSec - this.scrollX;
  }

  _xToTime(x, comp, W) {
    const pxPerSec = ((W - 24) / Math.max(1, comp.duration)) * this.zoom;
    let t = (x - 12 + this.scrollX) / pxPerSec;
    if (this.snapEnabled) {
      const step = 1 / Math.max(1, comp.fps || 30);
      t = Math.round(t / step) * step;
    }
    return clamp(t, 0, comp.duration);
  }

  drawCanvas() {
    const comp = this.app.getActiveComp();
    if (!comp || !this.canvas) return;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const W = Math.max(200, Math.floor(rect.width));
    const H = Math.max(100, Math.floor(rect.height));
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0c0f15';
    ctx.fillRect(0, 0, W, H);

    // 1. Time Ruler Header
    ctx.fillStyle = '#141821';
    ctx.fillRect(0, 0, W, RULER_H);
    ctx.strokeStyle = '#232938';
    ctx.beginPath(); ctx.moveTo(0, RULER_H); ctx.lineTo(W, RULER_H); ctx.stroke();

    // Work area highlight bar
    const wx0 = this._timeToX(comp.workStart, comp, W);
    const wx1 = this._timeToX(comp.workEnd, comp, W);
    ctx.fillStyle = 'rgba(255, 146, 43, 0.18)';
    ctx.fillRect(wx0, 0, Math.max(2, wx1 - wx0), 7);
    ctx.fillStyle = '#ff922b';
    ctx.fillRect(wx0 - 3, 0, 6, 9);
    ctx.fillRect(wx1 - 3, 0, 6, 9);

    // Grid & Ruler Ticks
    const secStep = this.zoom > 3 ? 0.25 : this.zoom > 1.5 ? 0.5 : 1;
    ctx.font = '10px ui-monospace, monospace';
    ctx.textAlign = 'left';
    for (let s = 0; s <= comp.duration + 0.001; s += secStep) {
      const x = this._timeToX(s, comp, W);
      if (x < -10 || x > W + 10) continue;
      const major = Math.abs(s - Math.round(s)) < 0.01;
      ctx.strokeStyle = major ? 'rgba(139,149,168,0.22)' : 'rgba(139,149,168,0.08)';
      ctx.beginPath(); ctx.moveTo(x, RULER_H); ctx.lineTo(x, H); ctx.stroke();
      ctx.strokeStyle = major ? '#69758d' : '#3b4458';
      ctx.beginPath(); ctx.moveTo(x, major ? 11 : 18); ctx.lineTo(x, RULER_H); ctx.stroke();
      if (major) {
        ctx.fillStyle = '#8b95a8';
        ctx.fillText(`${s.toFixed(0)}s`, x + 3, 21);
      }
    }

    // 2. Layer Bars & Keyframes (clipped below ruler)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, RULER_H, W, H - RULER_H);
    ctx.clip();

    this._kfHitList = [];
    for (const row of this.rows) {
      const ry = RULER_H + row.y - this.scrollY;
      if (ry + row.h < RULER_H || ry > H) continue;

      // Subtle row divider
      ctx.strokeStyle = 'rgba(35, 41, 56, 0.55)';
      ctx.beginPath(); ctx.moveTo(0, ry + row.h); ctx.lineTo(W, ry + row.h); ctx.stroke();

      if (row.kind === 'layer') {
        const layer = row.layer;
        const meta = LAYER_TYPE_META[layer.type] || { color: '#6c757d' };
        const x0 = this._timeToX(layer.inPoint, comp, W);
        const x1 = this._timeToX(layer.outPoint, comp, W);
        const isSel = this.app.selectedLayerIds.has(layer.id);

        ctx.fillStyle = isSel ? 'rgba(255, 146, 43, 0.14)' : 'rgba(255,255,255,0.015)';
        ctx.fillRect(0, ry, W, row.h);

        // Layer In/Out Bar
        ctx.fillStyle = meta.color + (isSel ? '66' : '38');
        ctx.fillRect(x0, ry + 4, Math.max(4, x1 - x0), row.h - 8);
        ctx.strokeStyle = isSel ? meta.color : meta.color + '88';
        ctx.lineWidth = 1;
        ctx.strokeRect(x0, ry + 4, Math.max(4, x1 - x0), row.h - 8);

        // Audio deterministic waveform preview!
        if (layer.type === 'audio' && layer.visible) {
          ctx.strokeStyle = meta.color;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          const midY = ry + row.h * 0.5;
          const stepPx = 4;
          for (let px = Math.max(0, x0); px <= Math.min(W, x1); px += stepPx) {
            const st = this._xToTime(px, comp, W);
            const amp = evaluateAudioLayerAmplitude(comp, layer, st);
            const hAmp = amp * (row.h * 0.38);
            ctx.moveTo(px, midY - hAmp);
            ctx.lineTo(px, midY + hAmp);
          }
          ctx.stroke();
        }

        // Summary dots for collapsed layer keyframes
        if (!layer.expanded) {
          const aProps = collectAnimatedProps(layer);
          for (const ap of aProps) {
            for (const kf of (ap.prop.keyframes || [])) {
              const kx = this._timeToX(kf.t, comp, W);
              const ky = ry + row.h * 0.5;
              const kKey = `${layer.id}|${ap.path}|${kf.id}`;
              const kSel = this.selectedKfKeys.has(kKey);
              this._drawKfGlyph(ctx, kx, ky, kf, kSel, 4.2);
              this._kfHitList.push({ x: kx, y: ky, layer, propInfo: ap, kf, key: kKey });
            }
          }
        }
      } else {
        // Expanded sub-property row with individual clickable/draggable keyframes
        const { layer, propInfo } = row;
        for (const kf of (propInfo.prop.keyframes || [])) {
          const kx = this._timeToX(kf.t, comp, W);
          const ky = ry + row.h * 0.5;
          const kKey = `${layer.id}|${propInfo.path}|${kf.id}`;
          const kSel = this.selectedKfKeys.has(kKey);
          this._drawKfGlyph(ctx, kx, ky, kf, kSel, 5);
          this._kfHitList.push({ x: kx, y: ky, layer, propInfo, kf, key: kKey });
        }
      }
    }

    // Marquee box selection overlay
    if (this.drag && this.drag.kind === 'marquee') {
      const m = this.drag;
      ctx.fillStyle = 'rgba(77, 171, 247, 0.16)';
      ctx.strokeStyle = '#4dabf7';
      ctx.lineWidth = 1;
      const rx = Math.min(m.x0, m.x1), ry = Math.min(m.y0, m.y1);
      ctx.fillRect(rx, ry, Math.abs(m.x1 - m.x0), Math.abs(m.y1 - m.y0));
      ctx.strokeRect(rx, ry, Math.abs(m.x1 - m.x0), Math.abs(m.y1 - m.y0));
    }
    ctx.restore();

    // 3. Playhead Line & Crown
    const px = this._timeToX(this.app.currentTime, comp, W);
    ctx.strokeStyle = '#ff922b';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, H); ctx.stroke();
    ctx.fillStyle = '#ff922b';
    ctx.beginPath();
    ctx.moveTo(px - 6, 0); ctx.lineTo(px + 6, 0);
    ctx.lineTo(px + 6, 8); ctx.lineTo(px, 14); ctx.lineTo(px - 6, 8);
    ctx.closePath();
    ctx.fill();
  }

  _drawKfGlyph(ctx, x, y, kf, selected, r = 5) {
    ctx.save();
    ctx.fillStyle = selected ? '#ffd43b' : (kf.outType === 'bezier' || kf.inType === 'bezier' ? '#74c0fc' : '#e6ebf5');
    ctx.strokeStyle = selected ? '#ff922b' : '#0b0d11';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (kf.outType === 'hold') {
      ctx.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
    } else if (kf.outType === 'bezier' || kf.inType === 'bezier') {
      // AE hourglass icon for Easy Ease / Bezier!
      ctx.moveTo(x - r, y - r);
      ctx.lineTo(x + r, y - r);
      ctx.lineTo(x + r * 0.35, y);
      ctx.lineTo(x + r, y + r);
      ctx.lineTo(x - r, y + r);
      ctx.lineTo(x - r * 0.35, y);
      ctx.closePath();
    } else {
      // Classic AE diamond for Linear
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _bindCanvasEvents() {
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        this.zoom = clamp(this.zoom * factor, 0.5, 10);
        this.drawCanvas();
      } else {
        this.scrollX = Math.max(0, this.scrollX + e.deltaX);
        this.drawCanvas();
      }
    }, { passive: false });

    this.canvas.addEventListener('pointerdown', (e) => {
      const comp = this.app.getActiveComp();
      if (!comp) return;
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const W = this.canvas.width;
      this.canvas.setPointerCapture(e.pointerId);

      // 1. Work area bracket handles (top 10px)
      const wx0 = this._timeToX(comp.workStart, comp, W);
      const wx1 = this._timeToX(comp.workEnd, comp, W);
      if (my <= 11 && Math.abs(mx - wx0) < 9) { this.drag = { kind: 'workStart' }; return; }
      if (my <= 11 && Math.abs(mx - wx1) < 9) { this.drag = { kind: 'workEnd' }; return; }

      // 2. Scrub playhead in ruler
      if (my <= RULER_H) {
        this.drag = { kind: 'scrub' };
        this.app.seek(this._xToTime(mx, comp, W));
        return;
      }

      // 3. Keyframe hit test
      for (let i = (this._kfHitList?.length || 0) - 1; i >= 0; i--) {
        const hit = this._kfHitList[i];
        if (Math.hypot(mx - hit.x, my - hit.y) <= 8) {
          if (!e.shiftKey && !this.selectedKfKeys.has(hit.key)) {
            this.selectedKfKeys = new Set([hit.key]);
          } else if (e.shiftKey) {
            if (this.selectedKfKeys.has(hit.key)) this.selectedKfKeys.delete(hit.key);
            else this.selectedKfKeys.add(hit.key);
          }
          this.app.setActiveGraphProp(hit.layer.id, hit.propInfo.path);
          const selItems = this._resolveSelectedKfObjects(comp);
          const minT = Math.min(...selItems.map(s => s.kf.t));
          const maxT = Math.max(...selItems.map(s => s.kf.t));
          this.drag = {
            kind: e.altKey && selItems.length >= 2 ? 'kfStretch' : 'kfMove',
            startT: this._xToTime(mx, comp, W),
            anchorT: minT,
            origSpan: Math.max(0.05, maxT - minT),
            items: selItems.map(s => ({ ...s, origT: s.kf.t })),
            changed: false,
          };
          this.drawCanvas();
          return;
        }
      }

      // 4. Layer In/Out Trim or Bar Slide
      const clickedRow = this.rows.find(r => {
        const ry = RULER_H + r.y - this.scrollY;
        return my >= ry && my < ry + r.h;
      });
      if (clickedRow && clickedRow.kind === 'layer') {
        const l = clickedRow.layer;
        const x0 = this._timeToX(l.inPoint, comp, W);
        const x1 = this._timeToX(l.outPoint, comp, W);
        if (Math.abs(mx - x0) <= 7) {
          this.drag = { kind: 'trimIn', layer: l, changed: false };
          return;
        }
        if (Math.abs(mx - x1) <= 7) {
          this.drag = { kind: 'trimOut', layer: l, changed: false };
          return;
        }
        if (mx > x0 + 7 && mx < x1 - 7 && e.shiftKey) {
          this.drag = { kind: 'slideLayer', layer: l, startT: this._xToTime(mx, comp, W), origIn: l.inPoint, origOut: l.outPoint, changed: false };
          return;
        }
      }

      // 5. Marquee Keyframe Box Selection
      if (!e.shiftKey) this.selectedKfKeys.clear();
      this.drag = { kind: 'marquee', x0: mx, y0: my, x1: mx, y1: my };
      this.drawCanvas();
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      const comp = this.app.getActiveComp();
      if (!comp) return;
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const W = this.canvas.width;
      const t = this._xToTime(mx, comp, W);

      if (this.drag.kind === 'scrub') {
        this.app.seek(t);
      } else if (this.drag.kind === 'workStart') {
        comp.workStart = clamp(t, 0, comp.workEnd - 0.1);
        this.drawCanvas();
      } else if (this.drag.kind === 'workEnd') {
        comp.workEnd = clamp(t, comp.workStart + 0.1, comp.duration);
        this.drawCanvas();
      } else if (this.drag.kind === 'trimIn') {
        this.drag.layer.inPoint = clamp(t, 0, this.drag.layer.outPoint - 0.05);
        this.drag.changed = true;
        this.app.requestRender({ invalidateSim: true });
      } else if (this.drag.kind === 'trimOut') {
        this.drag.layer.outPoint = clamp(t, this.drag.layer.inPoint + 0.05, comp.duration);
        this.drag.changed = true;
        this.app.requestRender({ invalidateSim: true });
      } else if (this.drag.kind === 'slideLayer') {
        const dt = t - this.drag.startT;
        const dur = this.drag.origOut - this.drag.origIn;
        const newIn = clamp(this.drag.origIn + dt, 0, comp.duration - dur);
        this.drag.layer.inPoint = newIn;
        this.drag.layer.outPoint = newIn + dur;
        this.drag.changed = true;
        this.app.requestRender({ invalidateSim: true });
      } else if (this.drag.kind === 'kfMove') {
        const dt = t - this.drag.startT;
        for (const it of this.drag.items) {
          it.kf.t = clamp(it.origT + dt, 0, comp.duration);
          sortKeyframes(it.prop);
        }
        this.drag.changed = true;
        this.app.requestRender({ syncInspector: true, invalidateSim: true });
      } else if (this.drag.kind === 'kfStretch') {
        const factor = clamp((t - this.drag.anchorT) / this.drag.origSpan, 0.1, 8);
        for (const it of this.drag.items) {
          it.kf.t = clamp(this.drag.anchorT + (it.origT - this.drag.anchorT) * factor, 0, comp.duration);
          sortKeyframes(it.prop);
        }
        this.drag.changed = true;
        this.app.requestRender({ syncInspector: true, invalidateSim: true });
      } else if (this.drag.kind === 'marquee') {
        this.drag.x1 = mx;
        this.drag.y1 = my;
        const rx0 = Math.min(this.drag.x0, mx), rx1 = Math.max(this.drag.x0, mx);
        const ry0 = Math.min(this.drag.y0, my), ry1 = Math.max(this.drag.y0, my);
        this.selectedKfKeys.clear();
        for (const hit of (this._kfHitList || [])) {
          if (hit.x >= rx0 && hit.x <= rx1 && hit.y >= ry0 && hit.y <= ry1) {
            this.selectedKfKeys.add(hit.key);
          }
        }
        this.drawCanvas();
      }
    });

    const endDrag = () => {
      if (!this.drag) return;
      const changed = this.drag.changed || this.drag.kind === 'workStart' || this.drag.kind === 'workEnd';
      this.drag = null;
      if (changed) this.app.commitMutation('编辑时间轴');
      else this.drawCanvas();
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }

  _resolveSelectedKfObjects(comp) {
    const out = [];
    for (const key of this.selectedKfKeys) {
      const [lid, path, kfId] = key.split('|');
      const layer = comp.layers.find(l => l.id === lid);
      if (!layer) continue;
      const ap = collectAnimatedProps(layer).find(p => p.path === path);
      const kf = ap?.prop?.keyframes?.find(k => k.id === kfId);
      if (kf) out.push({ layer, prop: ap.prop, path, kf, key });
    }
    return out;
  }

  applyEasyEaseSelected() {
    const comp = this.app.getActiveComp();
    if (!comp) return;
    const sel = this._resolveSelectedKfObjects(comp);
    if (sel.length === 0) return;
    for (const s of sel) applyEasyEase(s.kf, 'both');
    this.app.commitMutation('F9 缓入缓出');
  }

  setSelectedInterpolation(mode) {
    const comp = this.app.getActiveComp();
    if (!comp) return;
    const sel = this._resolveSelectedKfObjects(comp);
    if (sel.length === 0) return;
    for (const s of sel) {
      if (mode === 'bezier') applyEasyEase(s.kf, 'both');
      else { s.kf.inType = mode; s.kf.outType = mode; }
    }
    this.app.commitMutation(`关键帧插值: ${mode}`);
  }

  stretchSelected(factor) {
    const comp = this.app.getActiveComp();
    if (!comp) return;
    const sel = this._resolveSelectedKfObjects(comp);
    if (sel.length < 2) return;
    const anchor = Math.min(...sel.map(s => s.kf.t));
    stretchKeyframes(sel.map(s => s.kf), anchor, factor);
    for (const s of sel) sortKeyframes(s.prop);
    this.app.commitMutation('按比例拉伸关键帧');
  }

  copySelectedKeyframes() {
    const comp = this.app.getActiveComp();
    if (!comp) return false;
    const sel = this._resolveSelectedKfObjects(comp);
    if (sel.length === 0) return false;
    const minT = Math.min(...sel.map(s => s.kf.t));
    this.clipboardKfs = sel.map(s => ({
      layerId: s.layer.id,
      path: s.path,
      dt: s.kf.t - minT,
      kfData: cloneVal(s.kf),
    }));
    this.app.toast(`已复制 ${sel.length} 个关键帧`);
    return true;
  }

  pasteKeyframesAt(t) {
    const comp = this.app.getActiveComp();
    if (!comp || this.clipboardKfs.length === 0) return false;
    for (const item of this.clipboardKfs) {
      const layer = comp.layers.find(l => l.id === item.layerId);
      if (!layer) continue;
      const ap = collectAnimatedProps(layer).find(p => p.path === item.path);
      if (!ap) continue;
      const copy = cloneVal(item.kfData);
      copy.id = nextId('kf');
      copy.t = clamp(t + item.dt, 0, comp.duration);
      ap.prop.animated = true;
      ap.prop.keyframes.push(copy);
      sortKeyframes(ap.prop);
    }
    this.app.commitMutation('粘贴关键帧');
    return true;
  }

  deleteSelectedKeyframes() {
    const comp = this.app.getActiveComp();
    if (!comp || this.selectedKfKeys.size === 0) return false;
    const sel = this._resolveSelectedKfObjects(comp);
    if (sel.length === 0) return false;
    for (const s of sel) {
      s.prop.keyframes = s.prop.keyframes.filter(k => k.id !== s.kf.id);
    }
    this.selectedKfKeys.clear();
    this.app.commitMutation('删除关键帧');
    return true;
  }
}
