// Bottom Dock Tab 2: Curve Editor (Value Graph & Speed Graph)
// - Value Graph displays per-channel keyframe curves + dashed Cyan Expression evaluated curve!
// - Speed Graph displays true arc-length speed (px/s or units/s) for Position & scalar properties!
// - Interactive dragging of keyframe nodes AND cubic Bezier In/Out tangent handles right on canvas!

import { clamp, lerp } from '../core/math.js';
import {
  evalPropKeyframes, evalPropSpeed, temporalSegmentControls,
  applyEasyEase, sortKeyframes
} from '../core/animation.js';
import { evaluateProperty } from '../core/expressions.js';
import { collectAnimatedProps } from './timeline-panel.js';

const CH_COLORS = ['#ff6b6b', '#51cf66', '#4dabf7'];
const CH_NAMES = ['X', 'Y', 'Z'];

export class GraphPanel {
  constructor(containerEl, app) {
    this.container = containerEl;
    this.app = app;
    this.mode = 'value'; // 'value' | 'speed'
    this.selectedKfIdx = -1;
    this.drag = null;
    this.hitTargets = [];
    this._buildShell();
  }

  _buildShell() {
    this.container.innerHTML = `
      <div class="graph-wrap">
        <div id="graph-prop-list" class="graph-sidebar"></div>
        <div class="tl-right">
          <canvas id="graph-canvas"></canvas>
        </div>
      </div>
    `;
    this.sidebar = this.container.querySelector('#graph-prop-list');
    this.canvas = this.container.querySelector('#graph-canvas');
    this.ctx = this.canvas.getContext('2d');
    this._bindCanvas();
  }

  renderToolbar(toolsEl) {
    toolsEl.innerHTML = `
      <button class="mini-btn ${this.mode === 'value' ? 'active' : ''}" id="gr-mode-val">值曲线</button>
      <button class="mini-btn ${this.mode === 'speed' ? 'active' : ''}" id="gr-mode-spd">速度曲线</button>
      <span class="sep"></span>
      <button class="mini-btn" id="gr-ease">F9 缓入缓出</button>
      <button class="mini-btn" id="gr-linear">线性</button>
      <button class="mini-btn" id="gr-hold">定格</button>
    `;
    toolsEl.querySelector('#gr-mode-val')?.addEventListener('click', () => { this.mode = 'value'; this.renderToolbar(toolsEl); this.draw(); });
    toolsEl.querySelector('#gr-mode-spd')?.addEventListener('click', () => { this.mode = 'speed'; this.renderToolbar(toolsEl); this.draw(); });
    toolsEl.querySelector('#gr-ease')?.addEventListener('click', () => this._setSelectedKfType('bezier'));
    toolsEl.querySelector('#gr-linear')?.addEventListener('click', () => this._setSelectedKfType('linear'));
    toolsEl.querySelector('#gr-hold')?.addEventListener('click', () => this._setSelectedKfType('hold'));
  }

  _getTargetProp() {
    const comp = this.app.getActiveComp();
    if (!comp) return null;
    if (this.app.activeGraphProp) {
      const l = comp.layers.find(x => x.id === this.app.activeGraphProp.layerId);
      if (l) {
        const found = collectAnimatedProps(l).find(p => p.path === this.app.activeGraphProp.propPath);
        if (found) return { comp, layer: l, ...found };
      }
    }
    // Fallback: first animated property of selected layer or first animated layer in comp
    const prefLayer = this.app.getPrimarySelectedLayer();
    if (prefLayer) {
      const list = collectAnimatedProps(prefLayer);
      if (list.length) return { comp, layer: prefLayer, ...list[0] };
    }
    for (const l of comp.layers) {
      const list = collectAnimatedProps(l);
      if (list.length) return { comp, layer: l, ...list[0] };
    }
    return null;
  }

  renderSidebar() {
    const comp = this.app.getActiveComp();
    if (!comp) return;
    const active = this._getTargetProp();
    const html = [`<div style="font-size:11px;font-weight:600;color:var(--text-muted);margin-bottom:4px">动画与表达式属性</div>`];

    for (const l of comp.layers) {
      const props = collectAnimatedProps(l);
      if (props.length === 0) continue;
      for (const p of props) {
        const isAct = active && active.layer.id === l.id && active.path === p.path;
        html.push(`
          <div class="comp-list-item ${isAct ? 'active' : ''}" data-gr-pick="${l.id}|${p.path}" style="padding:4px 6px;font-size:11px">
            <span style="overflow:clip;text-overflow:ellipsis;white-space:nowrap">${l.name} · ${p.label}</span>
            <small style="color:${p.prop.expression ? 'var(--cyan)' : 'var(--accent)'}">${p.prop.expression ? 'fx' : p.prop.keyframes.length + 'K'}</small>
          </div>
        `);
      }
    }
    this.sidebar.innerHTML = html.join('');
    this.sidebar.querySelectorAll('[data-gr-pick]').forEach(el => {
      el.addEventListener('click', () => {
        const [lid, path] = el.dataset.grPick.split('|');
        this.app.setActiveGraphProp(lid, path);
        this.selectedKfIdx = -1;
        this.renderSidebar();
        this.draw();
      });
    });
    this.draw();
  }

  draw() {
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
    this.hitTargets = [];

    const info = this._getTargetProp();
    if (!info) {
      ctx.fillStyle = '#8b95a8';
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('暂无关键帧或表达式属性。在属性面板点击 ◆ 开启动画后即可在此编辑曲线。', W * 0.5, H * 0.5);
      return;
    }

    const { comp, layer, prop, path, label } = info;
    const padL = 52, padR = 20, padT = 22, padB = 24;
    const plotW = Math.max(50, W - padL - padR);
    const plotH = Math.max(40, H - padT - padB);

    const tToX = (t) => padL + (t / Math.max(0.1, comp.duration)) * plotW;
    const xToT = (x) => clamp(((x - padL) / plotW) * comp.duration, 0, comp.duration);

    const sampleCount = 160;
    const kfVals = [];
    const exprVals = [];
    const hasExpr = !!(prop.expression && prop.expression.trim());
    const sample0 = evalPropKeyframes(prop, 0);
    const isVec = Array.isArray(sample0);
    const dims = isVec ? Math.min(3, sample0.length) : 1;

    let minV = Infinity, maxV = -Infinity;
    const pushBounds = (v) => {
      if (typeof v === 'number' && Number.isFinite(v)) {
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
    };

    for (let i = 0; i <= sampleCount; i++) {
      const st = (i / sampleCount) * comp.duration;
      if (this.mode === 'speed') {
        const sKf = Math.abs(evalPropSpeed((q) => evalPropKeyframes(prop, q), st));
        kfVals.push(sKf);
        pushBounds(sKf);
        if (hasExpr) {
          const sEx = Math.abs(evalPropSpeed((q) => evaluateProperty(comp, layer, prop, path, q), st));
          exprVals.push(sEx);
          pushBounds(sEx);
        }
      } else {
        const vk = evalPropKeyframes(prop, st);
        kfVals.push(vk);
        if (isVec) { for (let d = 0; d < dims; d++) pushBounds(vk[d]); } else pushBounds(vk);
        if (hasExpr) {
          const ve = evaluateProperty(comp, layer, prop, path, st);
          exprVals.push(ve);
          if (isVec) { for (let d = 0; d < dims; d++) pushBounds(ve[d]); } else pushBounds(ve);
        }
      }
    }

    if (!Number.isFinite(minV)) { minV = 0; maxV = 100; }
    if (Math.abs(maxV - minV) < 1e-3) { minV -= 10; maxV += 10; }
    const margin = (maxV - minV) * 0.14;
    minV -= margin; maxV += margin;
    if (this.mode === 'speed') minV = Math.max(0, minV);

    const vToY = (v) => padT + (1 - (v - minV) / (maxV - minV)) * plotH;
    const yToV = (y) => minV + (1 - (y - padT) / plotH) * (maxV - minV);
    this._plotState = { comp, layer, prop, path, tToX, xToT, vToY, yToV, isVec, dims };

    // Grid & Y labels
    ctx.strokeStyle = 'rgba(139,149,168,0.12)';
    ctx.fillStyle = '#738099';
    ctx.font = '10px ui-monospace, monospace';
    ctx.textAlign = 'right';
    for (let g = 0; g <= 4; g++) {
      const y = padT + (g / 4) * plotH;
      const val = lerp(maxV, minV, g / 4);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      ctx.fillText(val.toFixed(Math.abs(val) >= 100 ? 0 : 1), padL - 6, y + 3);
    }
    // X time ticks
    ctx.textAlign = 'center';
    const tSteps = Math.min(15, Math.ceil(comp.duration));
    for (let s = 0; s <= tSteps; s++) {
      const st = (s / tSteps) * comp.duration;
      const x = tToX(st);
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, H - padB); ctx.stroke();
      ctx.fillText(`${st.toFixed(1)}s`, x, H - 8);
    }

    // Header legend
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cfd8e8';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText(`${layer.name} · ${label} (${this.mode === 'speed' ? '速度曲线 · 单位/秒' : '值曲线'})`, padL, 14);
    if (hasExpr) {
      ctx.fillStyle = '#4dabf7';
      ctx.fillText('--- 表达式最终求值曲线', W - 180, 14);
    }

    // Plot curves
    const drawCurve = (arr, color, dashed, chIdx = -1) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = dashed ? 1.8 : 2.0;
      if (dashed) ctx.setLineDash([5, 4]);
      ctx.beginPath();
      for (let i = 0; i <= sampleCount; i++) {
        const x = tToX((i / sampleCount) * comp.duration);
        const raw = arr[i];
        const v = chIdx >= 0 ? raw[chIdx] : raw;
        const y = vToY(v);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    };

    if (this.mode === 'speed') {
      drawCurve(kfVals, '#ff922b', false);
      if (hasExpr) drawCurve(exprVals, '#4dabf7', true);
    } else if (isVec) {
      for (let d = 0; d < dims; d++) {
        drawCurve(kfVals, CH_COLORS[d], false, d);
        if (hasExpr) drawCurve(exprVals, '#74c0fc', true, d);
      }
    } else {
      drawCurve(kfVals, '#ff922b', false);
      if (hasExpr) drawCurve(exprVals, '#4dabf7', true);
    }

    // Draw Keyframe Nodes & Interactive Cubic Bezier Handles!
    const kfs = prop.keyframes || [];
    for (let i = 0; i < kfs.length; i++) {
      const kf = kfs[i];
      const kx = tToX(kf.t);
      const val = this.mode === 'speed'
        ? Math.abs(evalPropSpeed((q) => evalPropKeyframes(prop, q), kf.t))
        : (isVec ? kf.value[0] : kf.value);
      const ky = vToY(val);
      const isSel = i === this.selectedKfIdx;

      // Draw cubic Bezier tangent handles for adjacent segments
      if (i < kfs.length - 1 && kf.outType === 'bezier') {
        const kNext = kfs[i + 1];
        const dt = kNext.t - kf.t;
        const vNext = this.mode === 'speed' ? val : (isVec ? kNext.value[0] : kNext.value);
        const { x1, y1 } = temporalSegmentControls(kf, kNext);
        const hx = tToX(kf.t + dt * x1);
        const hy = this.mode === 'speed' ? ky : vToY(lerp(val, vNext, y1));
        ctx.strokeStyle = '#ffd43b';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(hx, hy); ctx.stroke();
        ctx.fillStyle = '#ffd43b';
        ctx.beginPath(); ctx.arc(hx, hy, 4.5, 0, Math.PI * 2); ctx.fill();
        this.hitTargets.push({ kind: 'outHandle', kfIdx: i, x: hx, y: hy, r: 9 });
      }
      if (i > 0 && kf.inType === 'bezier') {
        const kPrev = kfs[i - 1];
        const dt = kf.t - kPrev.t;
        const vPrev = this.mode === 'speed' ? val : (isVec ? kPrev.value[0] : kPrev.value);
        const { x2, y2 } = temporalSegmentControls(kPrev, kf);
        const hx = tToX(kPrev.t + dt * x2);
        const hy = this.mode === 'speed' ? ky : vToY(lerp(vPrev, val, y2));
        ctx.strokeStyle = '#74c0fc';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(hx, hy); ctx.stroke();
        ctx.fillStyle = '#74c0fc';
        ctx.beginPath(); ctx.arc(hx, hy, 4.5, 0, Math.PI * 2); ctx.fill();
        this.hitTargets.push({ kind: 'inHandle', kfIdx: i, x: hx, y: hy, r: 9 });
      }

      ctx.fillStyle = isSel ? '#ffd43b' : '#ffffff';
      ctx.strokeStyle = '#ff922b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(kx, ky, isSel ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      this.hitTargets.push({ kind: 'kf', kfIdx: i, x: kx, y: ky, r: 10 });
    }

    // Playhead indicator
    const px = tToX(this.app.currentTime);
    ctx.strokeStyle = '#ff922b';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, H - padB); ctx.stroke();
  }

  _setSelectedKfType(mode) {
    const info = this._getTargetProp();
    if (!info) return;
    const kfs = info.prop.keyframes || [];
    const targets = this.selectedKfIdx >= 0 && kfs[this.selectedKfIdx] ? [kfs[this.selectedKfIdx]] : kfs;
    for (const kf of targets) {
      if (mode === 'bezier') applyEasyEase(kf, 'both');
      else { kf.inType = mode; kf.outType = mode; }
    }
    this.app.commitMutation(`曲线插值: ${mode}`);
  }

  _bindCanvas() {
    this.canvas.addEventListener('pointerdown', (e) => {
      const ps = this._plotState;
      if (!ps) return;
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      this.canvas.setPointerCapture(e.pointerId);

      for (let i = this.hitTargets.length - 1; i >= 0; i--) {
        const h = this.hitTargets[i];
        if (Math.hypot(mx - h.x, my - h.y) <= h.r) {
          this.selectedKfIdx = h.kfIdx;
          this.drag = { ...h, changed: false };
          this.draw();
          return;
        }
      }
      // Otherwise scrub time!
      this.drag = { kind: 'scrub' };
      this.app.seek(ps.xToT(mx));
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.drag || !this._plotState) return;
      const ps = this._plotState;
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const kfs = ps.prop.keyframes;

      if (this.drag.kind === 'scrub') {
        this.app.seek(ps.xToT(mx));
        return;
      }
      if (this.drag.kind === 'kf') {
        const kf = kfs[this.drag.kfIdx];
        if (!kf) return;
        kf.t = ps.xToT(mx);
        if (this.mode === 'value') {
          const nv = ps.yToV(my);
          if (ps.isVec) kf.value[0] = nv;
          else kf.value = nv;
        }
        sortKeyframes(ps.prop);
        this.drag.changed = true;
        this.app.requestRender({ syncInspector: true, invalidateSim: true });
      } else if (this.drag.kind === 'outHandle') {
        const k0 = kfs[this.drag.kfIdx], k1 = kfs[this.drag.kfIdx + 1];
        if (!k0 || !k1) return;
        const dt = Math.max(0.01, k1.t - k0.t);
        const hx = clamp((ps.xToT(mx) - k0.t) / dt, 0.05, 0.95);
        k0.outEase.x = hx;
        if (this.mode === 'value') {
          const v0 = ps.isVec ? k0.value[0] : k0.value;
          const v1 = ps.isVec ? k1.value[0] : k1.value;
          const dv = v1 - v0;
          if (Math.abs(dv) > 1e-4) k0.outEase.y = clamp((ps.yToV(my) - v0) / dv, -1.5, 2.5);
        }
        this.drag.changed = true;
        this.app.requestRender({ syncInspector: true, invalidateSim: true });
      } else if (this.drag.kind === 'inHandle') {
        const k0 = kfs[this.drag.kfIdx - 1], k1 = kfs[this.drag.kfIdx];
        if (!k0 || !k1) return;
        const dt = Math.max(0.01, k1.t - k0.t);
        const hx = clamp((k1.t - ps.xToT(mx)) / dt, 0.05, 0.95);
        k1.inEase.x = hx;
        if (this.mode === 'value') {
          const v0 = ps.isVec ? k0.value[0] : k0.value;
          const v1 = ps.isVec ? k1.value[0] : k1.value;
          const dv = v1 - v0;
          if (Math.abs(dv) > 1e-4) k1.inEase.y = clamp((v1 - ps.yToV(my)) / dv, -1.5, 2.5);
        }
        this.drag.changed = true;
        this.app.requestRender({ syncInspector: true, invalidateSim: true });
      }
    });

    const endDrag = () => {
      if (!this.drag) return;
      const ch = this.drag.changed;
      this.drag = null;
      if (ch) this.app.commitMutation('编辑动画曲线');
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }
}
