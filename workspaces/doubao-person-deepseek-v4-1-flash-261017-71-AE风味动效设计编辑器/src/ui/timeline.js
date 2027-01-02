// 时间轴视图：图层列表、属性行、关键帧选择/拖动/框选/比例拉伸、入出点裁剪、标尺擦洗与播放头
import { clamp, deepClone } from '../core/util.js';
import { cloneValue } from '../core/property.js';
import { typeMeta, layerPropList, collectAllKeyTimes, svgIcon } from './prop-utils.js';
import { miniBtn, checkField } from './widgets.js';

const LEFT_W = 252;
const ROW_HEAD = 27, ROW_LAYER = 28, ROW_PROP = 22;

export class TimelineView {
  constructor(app) {
    this.app = app;
    this.root = app.dom.viewTimeline;
    this.wrap = null; this.inner = null;
    this.pps = 46; this.snap = true;
    this.expanded = new Set();
    this.stretchRange = null;
    this._clickTimer = null;
    this._buildShell();
  }
  _buildShell() {
    this.root.innerHTML = '';
    this.wrap = document.createElement('div'); this.wrap.className = 'tl-wrap'; this.wrap.tabIndex = 0;
    this.root.appendChild(this.wrap);
    this.wrap.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    this.wrap.addEventListener('click', (e) => this._onClick(e));
    this.wrap.addEventListener('dblclick', (e) => this._onDblClick(e));
    this.wrap.addEventListener('scroll', () => { this._scrollLeft = this.wrap.scrollLeft; this._scrollTop = this.wrap.scrollTop; });
    this.wrap.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.setPps(this.pps * (e.deltaY < 0 ? 1.12 : 1 / 1.12)); }
    }, { passive: false });
  }

  buildTools(container) {
    container.innerHTML = '';
    const app = this.app;
    const add = (node) => container.appendChild(node);
    const lbl = document.createElement('label'); lbl.className = 'chk-pill'; lbl.title = '吸附到帧、播放头与工作区边界';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = this.snap; cb.addEventListener('change', () => { this.snap = cb.checked; });
    lbl.appendChild(cb); const sp = document.createElement('span'); sp.textContent = '吸附'; lbl.appendChild(sp); add(lbl);
    const sep = () => { const s = document.createElement('span'); s.className = 'dt-label'; s.textContent = '·'; add(s); };
    add(miniBtn('−', '缩小时间轴', () => this.setPps(this.pps / 1.25)));
    add(miniBtn('＋', '放大时间轴', () => this.setPps(this.pps * 1.25)));
    add(miniBtn('适应', '缩放至完整时长', () => this.fitZoom()));
    sep();
    add(miniBtn('缓入缓出', '将所选关键帧设为缓入缓出 (F9)', () => app.setSelectedKeysInterp('ease')));
    add(miniBtn('线性', '将所选关键帧设为线性 (Shift+F9)', () => app.setSelectedKeysInterp('linear')));
    add(miniBtn('定格', '将所选关键帧设为定格 (保持)', () => app.setSelectedKeysInterp('hold')));
    sep();
    add(miniBtn('复制', '复制所选关键帧 (Ctrl+C)', () => app.copySelectedKeys()));
    add(miniBtn('粘贴', '在当前时间粘贴关键帧 (Ctrl+V)', () => app.pasteKeys()));
    add(miniBtn('删除', '删除所选关键帧 (Delete)', () => app.deleteSelectedKeys()));
    sep();
    add(miniBtn('全部收起', '收起所有图层属性行', () => { this.expanded.clear(); this.refresh(); }));
  }
  setPps(v) { this.pps = clamp(v, 8, 260); this.refresh(); }
  fitZoom() {
    const comp = this.app.comp; if (!comp || !this.wrap) return;
    const avail = this.wrap.clientWidth - LEFT_W - 26;
    this.pps = clamp(avail / Math.max(0.5, comp.duration), 10, 200);
    if (this.wrap) this.wrap.scrollLeft = 0;
    this.refresh();
  }

  _rows() {
    const app = this.app, comp = app.comp; const rows = [];
    if (!comp) return rows;
    comp.layers.forEach((layer, idx) => {
      rows.push({ kind: 'layer', layer, idx, y: 0, h: ROW_LAYER });
      if (this.expanded.has(layer.id)) {
        const list = layerPropList(layer);
        for (const it of list) {
          const animated = (it.prop.keyframes && it.prop.keyframes.length) || (it.prop.expr && it.prop.expr.trim());
          if (it.group === '变换' || animated || it.prop.id === app.activePropId) rows.push({ kind: 'prop', layer, item: it, y: 0, h: ROW_PROP });
        }
      }
    });
    let y = ROW_HEAD;
    for (const r of rows) { r.y = y; y += r.h; }
    return rows;
  }

  refresh() {
    const app = this.app, comp = app.comp;
    if (!this.wrap) return;
    const prevSL = this._scrollLeft || 0, prevST = this._scrollTop || 0;
    const compKey = comp ? comp.id : '';
    const scrolled = { l: this.wrap.scrollLeft, t: this.wrap.scrollTop };
    void compKey;
    const wrap = this.wrap;
    while (wrap.firstChild) wrap.removeChild(wrap.firstChild);
    if (!comp) return;
    const dur = Math.max(0.1, comp.duration);
    const vpW = Math.max(200, wrap.clientWidth || 800);
    const laneW = Math.max(dur * this.pps + 34, vpW - LEFT_W - 2);
    const inner = document.createElement('div'); inner.className = 'tl-inner'; inner.style.width = (LEFT_W + laneW) + 'px';
    this.inner = inner; this.laneW = laneW;
    wrap.appendChild(inner);

    const fmtRuler = (t) => {
      if (t >= 60) return `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`;
      return (Math.abs(t - Math.round(t)) < 1e-6 ? String(Math.round(t)) : t.toFixed(1)) + 's';
    };
    // 刻度步长
    let step = 0.1; for (const c of [0.1, 0.25, 0.5, 1, 2, 5, 10, 30, 60]) { if (c * this.pps >= 46) { step = c; break; } step = c; }

    // 表头
    const head = el('div', 'tl-row head');
    const hl = el('div', 'tl-left');
    hl.innerHTML = `<span style="color:var(--text-dim);font-weight:600;font-size:11.5px;flex:1">图层 <span style="color:var(--text-faint);font-weight:400">${comp.layers.length} 个</span></span><span style="font-size:10px;color:var(--text-faint);font-family:var(--mono)">${this.pps.toFixed(0)}px/s</span>`;
    const hLane = el('div', 'tl-lane'); hLane.style.width = laneW + 'px';
    // 淡色细分刻度
    for (let t = 0; t <= dur + 1e-6; t += step / 2) {
      const tk = el('div', 'tl-ruler-tick'); tk.style.left = (t * this.pps) + 'px'; hLane.appendChild(tk);
    }
    const majorEvery = Math.max(1, Math.round(step)); void majorEvery;
    for (let t = 0; t <= dur + 1e-6; t += step) {
      const tk = el('div', 'tl-ruler-tick major'); tk.style.left = (t * this.pps) + 'px'; hLane.appendChild(tk);
      const lb = el('div', 'tl-ruler-label'); lb.style.left = (t * this.pps) + 'px'; lb.textContent = fmtRuler(Math.round(t * 1000) / 1000); hLane.appendChild(lb);
    }
    head.appendChild(hl); head.appendChild(hLane); inner.appendChild(head);

    // 工作区（跨行背景）
    const wa = comp.workArea || { start: 0, end: dur };
    const waEl = el('div', 'tl-workarea');
    waEl.style.left = (LEFT_W + wa.start * this.pps) + 'px'; waEl.style.width = Math.max(0, (wa.end - wa.start) * this.pps) + 'px'; waEl.style.top = ROW_HEAD + 'px';
    inner.appendChild(waEl);

    const rows = this._rows();
    if (!rows.length) {
      const note = el('div', 'tl-empty-note'); note.textContent = '当前合成还没有图层。在左侧「添加图层」或画布上使用钢笔开始创作。';
      inner.appendChild(note);
    }
    const kfsOf = (prop) => (prop.keyframes || []);
    for (const r of rows) {
      const layer = r.layer;
      if (r.kind === 'layer') {
        const row = el('div', 'tl-row layer-row' + (app.sel.has(layer.id) ? ' selected' : ''));
        row.dataset.layerId = layer.id; row.style.height = ROW_LAYER + 'px';
        const left = el('div', 'tl-left');
        const tw = el('button', 'tw'); tw.title = '展开/收起属性行'; tw.textContent = this.expanded.has(layer.id) ? '▾' : '▸';
        left.appendChild(tw);
        const ico = el('span', 't-ico'); const m = typeMeta(layer.type); ico.style.background = m.color; ico.textContent = m.short; ico.title = m.label; left.appendChild(ico);
        const nm = el('span', 't-name'); nm.textContent = layer.name; nm.title = layer.name + '（双击重命名）'; left.appendChild(nm);
        const flags = el('div', 't-flags');
        const mb = el('button', 't-flag mb' + (layer.motionBlur ? ' on' : '')); mb.dataset.flag = 'motionBlur'; mb.title = '运动模糊开关'; mb.textContent = 'M';
        const eye = el('button', 't-flag eye' + (layer.visible !== false ? ' on' : '')); eye.dataset.flag = 'visible'; eye.title = layer.visible !== false ? '可见（点击隐藏）' : '已隐藏（点击显示）'; eye.innerHTML = svgIcon(layer.visible !== false ? 'eye' : 'eyeOff', 12);
        const lock = el('button', 't-flag lock' + (layer.locked ? ' on' : '')); lock.dataset.flag = 'locked'; lock.title = layer.locked ? '已锁定' : '锁定图层'; lock.innerHTML = svgIcon(layer.locked ? 'lock' : 'unlock', 12);
        flags.appendChild(mb); flags.appendChild(eye); flags.appendChild(lock); left.appendChild(flags);
        row.appendChild(left);
        const lane = el('div', 'tl-lane'); lane.style.width = laneW + 'px';
        // 图层条
        const inP = clamp(layer.inPoint ?? 0, 0, dur), outP = clamp(layer.outPoint ?? dur, 0, dur);
        const is3dLike = layer.threeD || layer.type === 'solid3d' || layer.type === 'particles' || (layer.type === 'text' && layer.text?.extrude?.enabled) || (layer.type === 'shape' && layer.extrude?.enabled);
        const typeCls = layer.type === 'tone' ? 'type-tone' : (layer.type === 'camera' ? 'type-cam' : (is3dLike ? 'type-3d' : ''));
        const isMatteSrc = comp.layers.some(l => l.matte && l.matte.sourceId === layer.id);
        const bar = el('div', 'tl-bar ' + typeCls + (isMatteSrc ? ' matte-src' : ''));
        bar.style.left = (inP * this.pps) + 'px'; bar.style.width = Math.max(6, (outP - inP) * this.pps) + 'px';
        bar.dataset.layerId = layer.id; bar.title = `${layer.name} · 入点 ${inP.toFixed(2)}s · 出点 ${outP.toFixed(2)}s${isMatteSrc ? ' · 轨道遮罩源' : ''}`;
        const bl = el('span', 'bar-label'); bl.textContent = layer.name; bar.appendChild(bl);
        const eL = el('div', 'bar-edge l'); eL.title = '裁剪入点'; const eR = el('div', 'bar-edge r'); eR.title = '裁剪出点'; bar.appendChild(eL); bar.appendChild(eR);
        lane.appendChild(bar);
        // 汇总关键帧点
        const seen = new Set();
        for (const it of layerPropList(layer)) {
          for (const kf of kfsOf(it.prop)) {
            const ct = Math.round(((layer.startTime || 0) + kf.t) * 1000) / 1000;
            if (seen.has(ct)) continue; seen.add(ct);
            const dot = el('div', 'tl-summary-kf');
            dot.style.left = (ct * this.pps) + 'px';
            dot.style.opacity = (ct >= inP - 1e-4 && ct <= outP + 1e-4) ? '1' : '0.28';
            lane.appendChild(dot);
          }
        }
        row.appendChild(lane); inner.appendChild(row);
      } else {
        const it = r.item, prop = it.prop;
        const row = el('div', 'tl-row prop-row tl-prop-row'); row.style.height = ROW_PROP + 'px'; row.dataset.layerId = layer.id; row.dataset.propId = prop.id;
        const left = el('div', 'tl-left');
        const dot = el('span', 'pr-dot'); dot.style.visibility = app.activePropId === prop.id ? 'visible' : 'hidden'; left.appendChild(dot);
        const nm = el('span', 'pr-name' + (app.activePropId === prop.id ? ' active' : ''));
        const shortGroup = it.group && it.group !== '变换' ? it.group.split(' › ').slice(-1)[0] + ' · ' : '';
        nm.textContent = shortGroup + it.label; nm.title = `在曲线编辑器中查看「${it.group ? it.group + ' › ' : ''}${it.label}」`; nm.dataset.action = 'open-curve'; left.appendChild(nm);
        if (prop.expr && prop.expr.trim() && prop.exprEnabled !== false) { const fx = el('span', 'pr-anim'); fx.textContent = 'ƒx'; fx.title = '含表达式'; left.appendChild(fx); }
        row.appendChild(left);
        const lane = el('div', 'tl-lane'); lane.style.width = laneW + 'px';
        // 关键帧之间的连接细线（有表达式时显示采样提示线）
        const kfs = kfsOf(prop);
        if (kfs.length) {
          const ln = el('div'); ln.style.cssText = `position:absolute;left:${(layer.startTime + kfs[0].t) * this.pps}px;top:50%;height:1px;background:rgba(185,198,221,0.24);width:${Math.max(0, (kfs[kfs.length - 1].t - kfs[0].t) * this.pps)}px;pointer-events:none`;
          lane.appendChild(ln);
        }
        for (const kf of kfs) {
          const kx = el('div', 'tl-kf' + (kf.interpOut === 'hold' ? ' hold' : '') + (app.isKeySelected(layer.id, prop.id, kf.t) ? ' sel' : ''));
          kx.style.left = ((layer.startTime + kf.t) * this.pps) + 'px';
          kx.dataset.layer = layer.id; kx.dataset.prop = prop.id; kx.dataset.t = String(kf.t);
          kx.title = `t=${((layer.startTime + kf.t)).toFixed(3)}s · ${kf.interpOut === 'hold' ? '定格' : (kf.interpOut === 'bezier' ? '缓动' : '线性')}（拖动移动，Ctrl 点击多选）`;
          lane.appendChild(kx);
        }
        row.appendChild(lane); inner.appendChild(row);
      }
    }

    // 关键帧比例拉伸手柄
    this._appendStretchHandle(inner);

    // 播放头
    const ph = el('div', 'tl-playhead');
    ph.innerHTML = '<div class="ph-head"></div><div class="ph-line"></div>';
    ph.style.left = (LEFT_W + app.time * this.pps) + 'px';
    inner.appendChild(ph);
    this.playheadEl = ph;

    wrap.scrollLeft = scrolled.l; wrap.scrollTop = scrolled.t;
  }

  _computeStretchRange() {
    const items = this.app.getSelectedKeys(); if (!items.length) return null;
    let mn = Infinity, mx = -Infinity;
    for (const it of items) { const ct = (it.layer.startTime || 0) + it.kf.t; mn = Math.min(mn, ct); mx = Math.max(mx, ct); }
    if (!(mx > mn + 1e-4)) return null;
    return { minT: mn, maxT: mx };
  }
  _appendStretchHandle(inner) {
    const r = this._computeStretchRange(); this.stretchRange = r;
    if (!inner) inner = this.inner;
    if (!inner || !r) return;
    const h = el('div', 'tl-stretch-handle');
    h.style.left = (LEFT_W + r.maxT * this.pps - 4) + 'px';
    h.style.top = '33px';
    h.title = '拖动按比例拉伸所选关键帧的时间（以最早的关键帧为基准）';
    inner.appendChild(h);
  }
  refreshKfSelection() {
    if (!this.wrap) return;
    const app = this.app;
    for (const elx of this.wrap.querySelectorAll('.tl-kf')) {
      elx.classList.toggle('sel', app.isKeySelected(elx.dataset.layer, elx.dataset.prop, parseFloat(elx.dataset.t)));
    }
    this._appendStretchHandle(this.inner);
  }
  updatePlayhead() {
    if (!this.wrap) return;
    const comp = this.app.comp; if (!comp) return;
    const ph = this.playheadEl || this.wrap.querySelector('.tl-playhead');
    if (!ph) return;
    const x = LEFT_W + this.app.time * this.pps;
    ph.style.left = x + 'px';
    // 播放头跟随滚动
    const sl = this.wrap.scrollLeft, vw = this.wrap.clientWidth;
    if (x > sl + vw - 20) this.wrap.scrollLeft = Math.max(0, x - vw + 80);
    else if (x < sl + LEFT_W) this.wrap.scrollLeft = Math.max(0, x - LEFT_W - 20);
  }

  // ---------- 事件 ----------
  _onClick(e) {
    const app = this.app, comp = app.comp; if (!comp) return;
    const tw = e.target.closest('.tw');
    if (tw) { const row = tw.closest('.tl-row'); const id = row.dataset.layerId; if (this.expanded.has(id)) this.expanded.delete(id); else this.expanded.add(id); this.refresh(); return; }
    const flag = e.target.closest('.t-flag');
    if (flag) {
      const row = flag.closest('.tl-row'); const layer = app.findLayer(row.dataset.layerId); if (!layer) return;
      e.stopPropagation();
      app.toggleLayerFlag(layer, flag.dataset.flag); return;
    }
    const pn = e.target.closest('.pr-name');
    if (pn) {
      const row = pn.closest('.tl-prop-row'); app.activePropId = row.dataset.propId;
      this.refresh(); app.ui.curve.refresh();
      return;
    }
    if (e.target.closest('.tl-left') && !e.target.closest('input')) {
      const row = e.target.closest('.tl-row.layer-row');
      if (row) {
        const id = row.dataset.layerId;
        if (e.shiftKey || e.ctrlKey || e.metaKey) app.select([id], { toggle: true });
        else app.select([id]);
      }
    }
  }
  _onDblClick(e) {
    const nm = e.target.closest('.tl-row.layer-row .t-name');
    if (!nm) return;
    const row = nm.closest('.tl-row'); const layer = this.app.findLayer(row.dataset.layerId); if (!layer) return;
    if (layer.locked) { this.app.toast('图层已锁定，无法重命名', 'err'); return; }
    const inp = document.createElement('input'); inp.type = 'text'; inp.value = layer.name; nm.textContent = ''; nm.appendChild(inp);
    inp.focus(); inp.select();
    let done = false;
    const finish = (ok) => { if (done) return; done = true; const v = inp.value.trim(); if (ok && v) this.app.renameLayer(layer, v); else this.refresh(); };
    inp.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') finish(true); else if (ev.key === 'Escape') finish(false); });
    inp.addEventListener('blur', () => finish(true));
    inp.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    inp.addEventListener('click', (ev) => ev.stopPropagation());
  }

  _onPointerDown(e) {
    const app = this.app, comp = app.comp; if (!comp || e.button !== 0) return;
    const t = e.target;
    if (t.closest('.tw') || t.closest('.t-flag') || t.closest('.tl-left') || t.closest('input')) return;
    if (t.closest('.tl-stretch-handle')) { this._startStretch(e); return; }
    const kfEl = t.closest('.tl-kf');
    if (kfEl) { this._pickKf(e, kfEl); return; }
    const barEl = t.closest('.tl-bar');
    if (barEl) {
      if (app.playing) app.pause();
      const bl = app.findLayer(barEl.dataset.layerId);
      if (bl && !app.sel.has(bl.id)) app.select(e.shiftKey ? [bl.id] : [bl.id], e.shiftKey ? { toggle: true } : {});
      this._startBarDrag(e, barEl, t); return;
    }
    if (t.closest('.tl-row.head')) { this._startScrub(e); return; }
    if (t.closest('.tl-lane')) { this._startMarquee(e); return; }
  }

  _snapComp(t, { skipFrame = false } = {}) {
    const comp = this.app.comp; const fps = comp.fps || 30;
    const wa = comp.workArea || { start: 0, end: comp.duration };
    let best = t, bestD = Infinity;
    if (this.snap) {
      const f = Math.round(t * fps) / fps; if (Math.abs(f - t) * this.pps <= 8) { best = f; bestD = Math.abs(f - t) * this.pps; }
      for (const c of [this.app.time, wa.start, wa.end]) {
        const d = Math.abs(c - t) * this.pps; if (d <= 7 && d < bestD) { best = c; bestD = d; }
      }
    }
    void skipFrame;
    return best;
  }

  _startScrub(e) {
    const app = this.app; if (app.playing) app.pause();
    const lane = e.target.closest('.tl-lane'); const rect = lane.getBoundingClientRect();
    const setFrom = (clientX) => {
      const comp = app.comp; let t = clamp((clientX - rect.left) / this.pps, 0, comp.duration);
      if (this.snap) t = Math.round(t * comp.fps) / comp.fps;
      app.setTime(t);
    };
    setFrom(e.clientX);
    this._track(e, (ev) => setFrom(ev.clientX), () => {});
  }

  _track(e, onMove, onEnd) {
    const sx = e.clientX, sy = e.clientY;
    const mv = (ev) => onMove(ev, ev.clientX - sx, ev.clientY - sy);
    const up = (ev) => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); onEnd(ev, ev.clientX - sx, ev.clientY - sy); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }

  _startBarDrag(e, barEl, target) {
    const app = this.app, comp = app.comp;
    const layer = app.findLayer(barEl.dataset.layerId); if (!layer) return;
    if (layer.locked) { app.toast('图层已锁定，无法修改入出点', 'err'); return; }
    const mode = target.classList.contains('bar-edge') ? (target.classList.contains('l') ? 'l' : 'r') : 'move';
    const in0 = layer.inPoint, out0 = layer.outPoint, st0 = layer.startTime || 0;
    let txOpen = false, moved = false;
    const label = mode === 'move' ? '移动图层时间' : (mode === 'l' ? '裁剪入点' : '裁剪出点');
    this._track(e, (ev, dx) => {
      let dt = dx / this.pps;
      const fps = comp.fps || 30;
      if (Math.abs(dx) > 1) {
        if (!moved) { app.beginTx(label); moved = true; }
        // 吸附：整帧 + 播放头 + 工作区边缘
        const wa = comp.workArea || { start: 0, end: comp.duration };
        const edge0 = mode === 'move' ? in0 : (mode === 'l' ? in0 : out0);
        let edge = edge0 + dt;
        let snapped = false;
        if (this.snap) {
          const fr = Math.round(edge * fps) / fps;
          let best = fr, bd = Math.abs(fr - edge);
          for (const c of [app.time, wa.start, wa.end, 0, comp.duration]) { const d = Math.abs(c - edge); if (d * this.pps <= 8 && d * this.pps < bd * this.pps + 6) { if (d * this.pps <= 8 && (d < bd || Math.abs(c - edge) * this.pps < 8)) { best = c; bd = d; } } }
          edge = best; snapped = true;
        }
        void snapped;
        dt = edge - edge0;
        if (mode === 'move') {
          let d = dt; if (in0 + d < 0) d = -in0; if (out0 + d > comp.duration) d = comp.duration - out0;
          layer.inPoint = Math.round((in0 + d) * 1000) / 1000; layer.outPoint = Math.round((out0 + d) * 1000) / 1000; layer.startTime = Math.round((st0 + d) * 1000) / 1000;
        } else if (mode === 'l') {
          layer.inPoint = clamp(in0 + dt, 0, out0 - 1 / fps);
        } else {
          layer.outPoint = clamp(out0 + dt, in0 + 1 / fps, comp.duration);
        }
        app.liveUpdate();
      }
    }, () => {
      if (moved) app.endTx(); else if (txOpen) app.cancelTx();
    });
  }

  _pickKf(e, kfEl) {
    const app = this.app;
    const item = { layerId: kfEl.dataset.layer, propId: kfEl.dataset.prop, t: parseFloat(kfEl.dataset.t) };
    if (!app.sel.has(item.layerId)) { app.select([item.layerId]); }
    if (e.ctrlKey || e.metaKey) { app.setKeySelection([item], 'toggle'); return; }
    const already = app.isKeySelected(item.layerId, item.propId, item.t);
    if (e.shiftKey) { app.setKeySelection([item], 'add'); if (!already) this.refreshKfSelection(); }
    if (!already || e.shiftKey) {
      if (!e.shiftKey) app.setKeySelection([item], 'replace');
      // 需等选择更新后再读取
    }
    this.refreshKfSelection();
    if (!e.shiftKey) this._startKfDrag(e);
  }

  _buildKfGroups() {
    const app = this.app;
    const items = app.getSelectedKeys();
    const groups = new Map();
    for (const it of items) {
      const layer = it.layer, prop = it.prop;
      const start = layer.startTime || 0;
      if (!groups.has(prop.id)) {
        const selSet = new Set(app.keySel.filter(k => k.propId === prop.id).map(k => Math.round(k.t * 1000) / 1000));
        const base = (prop.keyframes || []).filter(k => !selSet.has(Math.round(k.t * 1000) / 1000)).map(k => deepClone(k));
        groups.set(prop.id, { layer, prop, base, items: [] });
      }
      groups.get(prop.id).items.push({ layerId: layer.id, propId: prop.id, t: it.kf.t, compT: start + it.kf.t, start, kf: deepClone(it.kf), layer });
    }
    return groups;
  }
  _applyKfTransform(groups, mapCompT) {
    const app = this.app;
    const newSel = [];
    for (const g of groups.values()) {
      const prop = g.prop;
      prop.keyframes = g.base.map(k => deepClone(k));
      for (const it of g.items) {
        const newComp = mapCompT(it.compT, it);
        const nt = Math.max(0, newComp - it.start);
        const nk = deepClone(it.kf); nk.t = Math.round(nt * 10000) / 10000;
        // 移除重叠
        prop.keyframes = prop.keyframes.filter(k => Math.abs(k.t - nk.t) > 1e-4);
        prop.keyframes.push(nk);
        newSel.push({ layerId: it.layerId, propId: it.propId, t: nk.t });
      }
      prop.keyframes.sort((a, b) => a.t - b.t);
      if (prop.keyframes.length < 2 && prop.keyframes.length === 0) prop.keyframes = [];
    }
    app.keySel = newSel;
    app.host.invalidate();
  }
  _startKfDrag(e) {
    const app = this.app;
    const groups = this._buildKfGroups();
    const first = [...groups.values()][0]; if (!first) return;
    const anchor = first.items[0];
    let moved = false;
    this._track(e, (ev, dx, dy) => {
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
      if (!moved) { app.beginTx('移动关键帧'); moved = true; }
      let target = anchor.compT + dx / this.pps;
      if (this.snap) {
        const comp = app.comp; const fps = comp.fps || 30; const wa = comp.workArea || { start: 0, end: comp.duration };
        const fr = Math.round(target * fps) / fps;
        let best = fr, bd = Math.abs(fr - target) * this.pps;
        for (const c of [app.time, wa.start, wa.end]) { const d = Math.abs(c - target) * this.pps; if (d <= 7 && d < bd) { best = c; bd = d; } }
        target = best;
      }
      const delta = target - anchor.compT;
      this._applyKfTransform(groups, (ct) => ct + delta);
      app.liveUpdate();
    }, () => {
      if (moved) app.endTx(); else { this.refreshKfSelection(); }
    });
  }

  _startStretch(e) {
    const app = this.app;
    const r = this.stretchRange; if (!r) return;
    const groups = this._buildKfGroups(); if (!groups.size) return;
    let moved = false;
    this._track(e, (ev, dx) => {
      if (Math.abs(dx) < 2) return;
      if (!moved) { app.beginTx('比例拉伸关键帧'); moved = true; }
      let newEnd = r.maxT + dx / this.pps;
      if (this.snap) { const fps = app.comp.fps || 30; newEnd = Math.round(newEnd * fps) / fps; }
      newEnd = clamp(newEnd, r.minT + 0.05, app.comp.duration + (r.maxT - r.minT));
      const ratio = clamp((newEnd - r.minT) / (r.maxT - r.minT), 0.05, 30);
      this._applyKfTransform(groups, (ct) => r.minT + (ct - r.minT) * ratio);
      app.liveUpdate();
    }, () => { if (moved) app.endTx(); });
  }

  _startMarquee(e) {
    const app = this.app, inner = this.inner; if (!inner) return;
    const innerRect = inner.getBoundingClientRect();
    const x0 = e.clientX - innerRect.left, y0 = e.clientY - innerRect.top;
    let mx = null; let moved = false;
    this._track(e, (ev, dx, dy) => {
      if (!moved && Math.hypot(dx, dy) < 4) return;
      if (!moved) {
        moved = true; app.ui.canvas.drawOverlay();
        mx = document.createElement('div'); mx.className = 'tl-marquee';
        inner.appendChild(mx);
      }
      const x1 = ev.clientX - innerRect.left, y1 = ev.clientY - innerRect.top;
      mx.style.left = Math.min(x0, x1) + 'px'; mx.style.top = Math.min(y0, y1) + 'px';
      mx.style.width = Math.abs(x1 - x0) + 'px'; mx.style.height = Math.abs(y1 - y0) + 'px';
    }, (ev) => {
      if (!moved) {
        // 空白处点击：清除关键帧选择
        if (!ev.shiftKey) app.clearKeySelection();
        return;
      }
      const x1 = ev.clientX - innerRect.left, y1 = ev.clientY - innerRect.top;
      const L = Math.min(x0, x1), R = Math.max(x0, x1), T = Math.min(y0, y1), B = Math.max(y0, y1);
      if (mx) mx.remove();
      if (R - L < 4 && B - T < 4) return;
      const items = [];
      for (const kx of inner.querySelectorAll('.tl-kf')) {
        const r = kx.getBoundingClientRect();
        const cx = r.left + r.width / 2 - innerRect.left, cy = r.top + r.height / 2 - innerRect.top;
        if (cx >= L && cx <= R && cy >= T && cy <= B) items.push({ layerId: kx.dataset.layer, propId: kx.dataset.prop, t: parseFloat(kx.dataset.t) });
      }
      app.setKeySelection(items, ev.shiftKey ? 'add' : 'replace');
    });
  }
}

function el(tag, cls) { const d = document.createElement(tag); if (cls) d.className = cls; return d; }