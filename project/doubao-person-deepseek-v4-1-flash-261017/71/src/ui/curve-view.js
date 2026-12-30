// 曲线编辑器：值曲线 / 速度曲线、采样表达式结果、编辑关键帧与缓动手柄
import { clamp } from '../core/util.js';
import { evalKeyframes, cloneValue } from '../core/property.js';
import { layerPropList } from './prop-utils.js';
import { miniBtn } from './widgets.js';

const CH_TAGS = { number: ['数值'], vec2: ['X', 'Y'], vec3: ['X', 'Y', 'Z'], color: ['R', 'G', 'B'] };
const CURVE_TYPES = new Set(['number', 'vec2', 'vec3', 'color']);

export class CurveView {
  constructor(app) {
    this.app = app;
    this.root = app.dom.viewCurve;
    this.canvW = 600; this.canvH = 220;
    this.hits = [];
    this.plot = null;
    this._drag = null;
    this._raf = 0;
    this._build();
  }
  _build() {
    const root = this.root; root.innerHTML = '';
    const wrap = div('cv-wrap');
    this.side = div('cv-side'); wrap.appendChild(this.side);
    const main = div('cv-main'); this.main = main;
    const top = div('cv-topbar'); this.topbar = top;
    const note = div('cv-note'); note.textContent = '选择一个带有动画或表达式的属性来查看曲线'; this.note = note;
    const legend = div('cv-legend'); this.legend = legend;
    this.canvas = document.createElement('canvas'); this.canvas.className = 'cv-canvas';
    main.appendChild(this.canvas); main.appendChild(top); main.appendChild(legend); main.appendChild(note);
    wrap.appendChild(main); root.appendChild(wrap);
    this.ctx = this.canvas.getContext('2d');
    this.canvas.addEventListener('pointerdown', (e) => this._down(e));
    this.canvas.addEventListener('pointermove', (e) => { if (!this._drag) { const c = this.canvas.style.cursor; const hit = this._hitAt(e); this.canvas.style.cursor = hit ? (hit.kind === 'kf' ? 'grab' : 'pointer') : 'default'; } });
    if (window.ResizeObserver) { this._ro = new ResizeObserver(() => this.resize()); this._ro.observe(main); }
  }
  buildTools(container) {
    container.innerHTML = '';
    const lbl = document.createElement('span'); lbl.className = 'dt-label'; lbl.textContent = '模式'; container.appendChild(lbl);
    const m1 = miniBtn('值曲线', '显示属性数值曲线', () => { this.app.curveMode = 'value'; this.refresh(); }, this.app.curveMode === 'value' ? 'on' : '');
    const m2 = miniBtn('速度曲线', '显示沿运动路径的速度（像素/秒）', () => { this.app.curveMode = 'speed'; this.refresh(); }, this.app.curveMode === 'speed' ? 'on' : '');
    container.appendChild(m1); container.appendChild(m2);
    const sep = document.createElement('span'); sep.className = 'dt-label'; sep.textContent = '·'; container.appendChild(sep);
    container.appendChild(miniBtn('缓入缓出', '所选关键帧缓入缓出 (F9)', () => this.app.setSelectedKeysInterp('ease')));
    container.appendChild(miniBtn('线性', '所选关键帧线性', () => this.app.setSelectedKeysInterp('linear')));
    container.appendChild(miniBtn('定格', '所选关键帧定格', () => this.app.setSelectedKeysInterp('hold')));
    const sep2 = document.createElement('span'); sep2.className = 'dt-label'; sep2.textContent = '· 拖动关键帧改时间与数值，拖动圆形手柄改缓动；速度模式下只改时间'; container.appendChild(sep2);
  }
  onShow() { this.resize(); this.refresh(); }
  resize() {
    const m = this.main; if (!m) return;
    const w = Math.max(50, m.clientWidth), h = Math.max(50, m.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    this.canvW = w; this.canvH = h; this.dpr = cw / w;
    this.draw();
  }
  _candidates(layer) {
    if (!layer) return [];
    const app = this.app;
    const out = [];
    for (const it of layerPropList(layer)) {
      const p = it.prop;
      if (!CURVE_TYPES.has(p.type)) continue;
      const animated = p.keyframes && p.keyframes.length;
      const fx = p.expr && p.expr.trim() && p.exprEnabled !== false;
      const isT = it.group === '变换';
      if (animated || fx || p.id === app.activePropId || isT) out.push({ ...it, animated: !!animated, fx: !!fx });
    }
    return out;
  }
  refresh() {
    const app = this.app, comp = app.comp, layer = app.primaryLayer();
    if (!this.side) return;
    this.side.innerHTML = '';
    const h4 = document.createElement('h4'); h4.textContent = layer ? `「${layer.name}」的可绘制属性` : '尚未选择图层'; this.side.appendChild(h4);
    if (!layer) { this.active = null; this.draw(); return; }
    const cands = this._candidates(layer);
    if (!app.activePropId || !cands.some(c => c.prop.id === app.activePropId)) {
      const anim = cands.find(c => c.animated || c.fx);
      const pos = cands.find(c => c.prop.key === 'position');
      app.activePropId = anim ? anim.prop.id : (pos ? pos.prop.id : (cands[0] ? cands[0].prop.id : null));
    }
    const found = cands.find(c => c.prop.id === app.activePropId) || null;
    this.active = found ? { ...found, layer } : null;
    for (const c of cands) {
      const item = div('cv-prop-item' + (c.prop.id === app.activePropId ? ' active' : ''));
      const dot = document.createElement('span'); dot.className = 'cv-dot'; dot.style.background = c.fx ? '#6cc7ff' : (c.animated ? '#ffb454' : '#5d6880'); item.appendChild(dot);
      const pn = document.createElement('span'); pn.className = 'pn'; pn.textContent = (c.group && c.group !== '变换' ? c.group.split(' › ').slice(-1)[0] + ' · ' : '') + c.label; item.appendChild(pn);
      const pt = document.createElement('span'); pt.className = 'pt'; pt.textContent = c.fx ? 'ƒx' : (c.animated ? `${c.prop.keyframes.length} 关键帧` : '静态'); item.appendChild(pt);
      item.title = (c.group ? c.group + ' › ' : '') + c.label;
      item.addEventListener('click', () => { app.activePropId = c.prop.id; this.refresh(); app.ui.timeline.refresh(); });
      this.side.appendChild(item);
    }
    // 属性摘要
    const info = div('sec-empty');
    info.style.padding = '10px 5px 0'; info.style.lineHeight = '1.7';
    if (this.active) {
      const p = this.active.prop;
      info.innerHTML = `<b style="color:var(--text)">${escapeH(this.active.label)}</b><br><span class="code-chip">${p.type}</span> <span class="code-chip">${(p.keyframes || []).length} 个关键帧</span>${this.active.fx ? ' <span class="code-chip" style="color:#8fd4ff">ƒ 表达式</span>' : ''}<br><span style="color:var(--text-faint)">${p.spatial ? '空间属性：沿路径匀速，速度曲线按实际弧长计算。' : '在时间轴或上方曲线中拖动菱形修改关键帧。'}</span>`;
      this.side.appendChild(info);
    }
    this._buildTopbar();
    this.draw();
  }
  _buildTopbar() {
    const app = this.app, top = this.topbar; top.innerHTML = '';
    const p = this.active ? this.active.prop : null;
    const mkBtn = (label, active, fn, title) => { const b = document.createElement('button'); b.className = 'mini-btn' + (active ? ' active' : ''); b.textContent = label; if (title) b.title = title; b.addEventListener('click', fn); top.appendChild(b); };
    mkBtn('值曲线', app.curveMode === 'value', () => { app.curveMode = 'value'; this.refresh(); app.ui.curve.buildTools(app.dom.dockTools); }, '数值随时间变化');
    mkBtn('速度曲线', app.curveMode === 'speed', () => { app.curveMode = 'speed'; this.refresh(); app.ui.curve.buildTools(app.dom.dockTools); }, '速度（单位/秒）随时间变化');
    if (p) {
      const sep = document.createElement('span'); sep.style.cssText = 'width:1px;height:16px;background:var(--line);margin:0 3px'; top.appendChild(sep);
      const tags = CH_TAGS[p.type] || ['数值'];
      const cur = this._channel(p);
      tags.forEach((tg, i) => mkBtn(tg, i === cur, () => { app.curveChannels[p.id] = i; this._buildTopbar(); this.draw(); }, '选择曲线通道'));
    }
    }
  _channel(p) { const n = (CH_TAGS[p.type] || ['']).length; return clamp(Math.round(this.app.curveChannels[p.id] || 0), 0, n - 1); }
  updatePlayhead() {
    if (this.app.dockTab !== 'curve') return;
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; this.draw(); });
  }
  refreshKfSelection() { this.draw(); }

  _component(val, ch) { if (Array.isArray(val)) return val[ch] || 0; return val || 0; }
  _evalSample(tC, lt, env, speed, ch, h) {
    const app = this.app, layer = this.active.layer, prop = this.active.prop, comp = app.comp;
    if (!speed) {
      if (env) return this._component(app.host.evalProp(prop, layer, comp, lt, env), ch);
      return this._component(evalKeyframes(prop, lt), ch);
    }
    const f = (dt) => app.host.evalProp(prop, layer, comp, lt + dt, app.host.env());
    const a = f(-h), b = f(h);
    const va = this._component(a, ch), vb = this._component(b, ch);
    if (prop.type === 'number') return Math.abs(vb - va) / (2 * h);
    if (prop.type === 'color') return Math.hypot((b[0] - a[0]), (b[1] - a[1]), (b[2] - a[2])) / (2 * h);
    let s = 0; const dims = prop.type === 'vec2' ? 2 : 3; for (let i = 0; i < dims; i++) s += (b[i] - a[i]) * (b[i] - a[i]);
    return Math.sqrt(s) / (2 * h);
  }

  draw() {
    const app = this.app, comp = app.comp, ctx = this.ctx;
    if (!ctx || !this.canvW) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.hits = [];
    const active = this.active;
    const cands = this._candidates(app.primaryLayer());
    if (active && !cands.some(c => c.prop.id === active.prop.id)) { this.refresh(); return; }
    if (!active) { this.note.classList.remove('hidden'); this.legend.innerHTML = ''; this.plot = null; return; }
    this.note.classList.add('hidden');
    const layer = active.layer, prop = active.prop, comp2 = comp;
    const dur = Math.max(0.05, comp2.duration), start = layer.startTime || 0;
    const W = this.canvW, H = this.canvH;
    const L = 58, R = 18, T = 42, B = 26;
    const pw = W - L - R, ph = H - T - B;
    if (pw < 60 || ph < 40) return;
    const speed = app.curveMode === 'speed';
    const ch = this._channel(prop);
    const kfs = prop.keyframes || [];
    const hasFx = !!(prop.expr && prop.expr.trim() && prop.exprEnabled !== false);
    const hStep = 1 / Math.max(30, comp2.fps || 30) / 3;
    const N = Math.max(80, Math.min(420, Math.round(pw / 2)));
    const finals = new Array(N + 1), bases = new Array(N + 1).fill(null);
    let ymin = Infinity, ymax = -Infinity;
    for (let i = 0; i <= N; i++) {
      const tC = dur * i / N, lt = tC - start;
      const fv = this._evalSample(tC, lt, null, speed, ch, hStep);
      finals[i] = fv; if (fv < ymin) ymin = fv; if (fv > ymax) ymax = fv;
      if (hasFx && kfs.length && !speed) {
        // 只在有时长关键帧范围外也显示基准值
        const bv = this._component(evalKeyframes(prop, lt), ch);
        bases[i] = bv; if (bv < ymin) ymin = bv; if (bv > ymax) ymax = bv;
      }
    }
    if (!Number.isFinite(ymin) || !Number.isFinite(ymax)) { ymin = 0; ymax = 1; }
    if (speed) ymin = Math.min(0, ymin);
    if (ymax - ymin < 1e-6) { const pad = Math.max(1, Math.abs(ymax) * 0.2); ymin -= pad; ymax += pad; }
    else { const pad = (ymax - ymin) * 0.12; ymax += pad; if (!speed) ymin -= pad; }
    const xOf = (tC) => L + clamp(tC / dur, 0, 1) * pw;
    const yOf = (v) => T + ph - clamp((v - ymin) / (ymax - ymin), -0.2, 1.2) * ph;

    // 工作区背景
    const wa = comp2.workArea || { start: 0, end: dur };
    ctx.fillStyle = 'rgba(108,199,255,0.04)'; ctx.fillRect(xOf(wa.start), T, Math.max(0, xOf(wa.end) - xOf(wa.start)), ph);
    // 网格
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 1; ctx.font = '10px "Cascadia Mono", Consolas, monospace'; ctx.fillStyle = '#7d879d'; ctx.textBaseline = 'middle';
    for (let i = 0; i <= 4; i++) {
      const y = Math.round(T + ph * i / 4) + 0.5;
      ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(L + pw, y); ctx.stroke();
      const val = ymax - (ymax - ymin) * i / 4;
      ctx.textAlign = 'right'; ctx.fillText(fmtVal(val), L - 7, y);
    }
    let tstep = 1; for (const c of [0.1, 0.25, 0.5, 1, 2, 5, 10, 30, 60]) { if (c / dur * pw >= 52) { tstep = c; break; } tstep = c; }
    for (let t = 0; t <= dur + 1e-6; t += tstep) {
      const x = Math.round(xOf(t)) + 0.5;
      ctx.beginPath(); ctx.moveTo(x, T); ctx.lineTo(x, T + ph); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(t.toFixed(tstep < 1 ? 1 : 0) + 's', x, T + ph + 13);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.moveTo(L + 0.5, T); ctx.lineTo(L + 0.5, T + ph); ctx.lineTo(L + pw, T + ph); ctx.stroke();
    ctx.restore();

    // 基准曲线（表达式覆盖关键帧时）
    if (hasFx && kfs.length && !speed) {
      ctx.save(); ctx.strokeStyle = 'rgba(140,158,190,0.85)'; ctx.lineWidth = 1.3; ctx.setLineDash([5, 4]); ctx.beginPath();
      for (let i = 0; i <= N; i++) { const x = xOf(dur * i / N), y = yOf(bases[i]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.stroke(); ctx.restore();
    }
    // 最终曲线
    ctx.save(); ctx.strokeStyle = hasFx && kfs.length ? '#7fd0ff' : '#ffb454'; ctx.lineWidth = 2.1; ctx.lineJoin = 'round'; ctx.beginPath();
    for (let i = 0; i <= N; i++) { const x = xOf(dur * i / N), y = yOf(finals[i]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    // 曲线下方淡填充
    ctx.lineTo(xOf(dur), T + ph); ctx.lineTo(L, T + ph); ctx.closePath(); ctx.fillStyle = (hasFx && kfs.length) ? 'rgba(127,208,255,0.06)' : 'rgba(255,180,84,0.07)'; ctx.fill();
    ctx.restore();

    // 关键帧与缓动手柄
    if (kfs.length) {
      const kfVal = (kf) => {
        if (speed) return this._evalSample(start + kf.t, kf.t, null, true, ch, hStep);
        return this._component(kf.value, ch);
      };
      const pts = kfs.map(kf => ({ kf, x: xOf(start + kf.t), y: yOf(kfVal(kf)), val: kfVal(kf) }));
      if (!speed) {
        // 缓动手柄（相邻两帧之间）
        for (let i = 0; i < kfs.length - 1; i++) {
          const a = kfs[i], b = kfs[i + 1];
          if (b.t - a.t < 1e-4) continue;
          const aV = pts[i].val, bV = pts[i + 1].val;
          const xa = start + a.t, xb = start + b.t;
          const drawHandle = (kind, ki, ease) => {
            const tt = xa + (xb - xa) * clamp(ease[0], 0, 1);
            const vv = aV + (bV - aV) * ease[1];
            const hx = xOf(tt), hy = yOf(vv);
            ctx.save(); ctx.strokeStyle = 'rgba(255,180,84,0.6)'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(pts[ki].x, pts[ki].y); ctx.lineTo(hx, hy); ctx.stroke();
            ctx.beginPath(); ctx.arc(hx, hy, 4.2, 0, Math.PI * 2); ctx.fillStyle = '#1c1408'; ctx.fill(); ctx.strokeStyle = '#ffb454'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
            this.hits.push({ kind, ki, pair: i, x: hx, y: hy });
          };
          if (a.interpOut === 'bezier' && a.easeOut) drawHandle('easeOut', i, a.easeOut);
          if (b.interpIn === 'bezier' && b.easeIn) drawHandle('easeIn', i + 1, b.easeIn);
        }
      }
      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i]; const kf = pt.kf; const selK = app.isKeySelected(layer.id, prop.id, kf.t);
        ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = selK ? '#ffb454' : (kf.interpOut === 'hold' ? '#9fb0ca' : '#dfe9fa'); ctx.strokeStyle = '#10141d'; ctx.lineWidth = 1.4;
        ctx.fillRect(-4.6, -4.6, 9.2, 9.2); ctx.strokeRect(-4.6, -4.6, 9.2, 9.2);
        if (selK) { ctx.strokeStyle = 'rgba(255,180,84,0.55)'; ctx.lineWidth = 1.2; ctx.strokeRect(-7.4, -7.4, 14.8, 14.8); }
        ctx.restore();
        this.hits.push({ kind: 'kf', ki: i, x: pt.x, y: pt.y });
      }
      // 当前时间在该关键帧上的高亮外圈
      if (hasFx && kfs.length) {
        this.legend.innerHTML = `<span><i style="background:#7fd0ff"></i>表达式结果</span><span><i style="background:#8c9ebe"></i>关键帧基准</span>`;
      } else this.legend.innerHTML = `<span><i style="background:#ffb454"></i>${speed ? '速度（单位/秒）' : '属性值'}</span>`;
    } else {
      this.legend.innerHTML = `<span><i style="background:${hasFx ? '#7fd0ff' : '#ffb454'}"></i>${hasFx ? '表达式采样曲线' : '静态值'}</span>`;
    }
    // 采样点当前值提示
    const curVal = this._evalSample(app.time, app.time - start, null, speed, ch, hStep);
    const xNow = xOf(app.time);
    ctx.save(); ctx.strokeStyle = '#ff8a3c'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(xNow + 0.5, T - 6); ctx.lineTo(xNow + 0.5, T + ph); ctx.stroke();
    ctx.fillStyle = '#ff9a48'; ctx.beginPath(); ctx.moveTo(xNow - 5, T - 11); ctx.lineTo(xNow + 5, T - 11); ctx.lineTo(xNow, T - 4); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(xNow, yOf(curVal), 3.4, 0, Math.PI * 2); ctx.fillStyle = '#ffb454'; ctx.fill(); ctx.strokeStyle = '#1b1105'; ctx.lineWidth = 1; ctx.stroke();
    ctx.font = '10.5px "Cascadia Mono", Consolas, monospace'; ctx.fillStyle = '#ffd28f'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const vt = `t=${app.time.toFixed(2)}s  ${speed ? 'v=' + fmtVal(curVal) + '/s' : '值=' + fmtVal(curVal)}`;
    ctx.fillText(vt, clamp(xNow + 8 < W - 150 ? xNow + 8 : xNow - 140, L + 2, W - 150), T + 8);
    ctx.restore();

    const plot = { L, T, pw, ph, dur, xOf, yOf, ymin, ymax, start, speed, ch, hStep };
    this.plot = plot; this.activeInfo = { layer, prop, kfs, N, finals, hasFx };
  }

  _hitAt(e) {
    const r = this.canvas.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, bd = 10;
    for (const h of this.hits) { const d = Math.hypot(h.x - x, h.y - y); if (d <= bd) { bd = d; best = h; } }
    return best;
  }
  _down(e) {
    if (e.button !== 0) return;
    const app = this.app; if (!this.active || !this.plot) return;
    const hit = this._hitAt(e); const plot = this.plot;
    const { layer, prop, kfs } = this.activeInfo;
    const r = this.canvas.getBoundingClientRect(); const mx0 = e.clientX - r.left, my0 = e.clientY - r.top;
    if (!hit) { if (!e.shiftKey) app.clearKeySelection(); return; }
    if (app.playing) app.pause();
    if (hit.kind === 'kf') {
      const kf = kfs[hit.ki]; if (!kf) return;
      const item = { layerId: layer.id, propId: prop.id, t: kf.t };
      if (e.ctrlKey || e.metaKey) { app.setKeySelection([item], 'toggle'); return; }
      if (e.shiftKey) app.setKeySelection([item], 'add');
      else if (!app.isKeySelected(layer.id, prop.id, kf.t)) app.setKeySelection([item], 'replace');
      const origT = kf.t, origVal = cloneValue(prop.type, kf.value);
      const origComp = plot.start + kf.t;
      let moved = false;
      const mv = (ev) => {
        const x = ev.clientX - r.left, y = ev.clientY - r.top;
        if (!moved && Math.hypot(x - mx0, y - my0) < 2) return;
        if (!moved) { moved = true; app.beginTx('编辑关键帧'); }
        let tC = ((x - plot.L) / plot.pw) * plot.dur;
        if (app.ui.timeline.snap) tC = Math.round(tC * (app.comp.fps || 30)) / (app.comp.fps || 30);
        let lt = tC - plot.start;
        const idx = kfs.indexOf(kf);
        const prev = idx > 0 ? kfs[idx - 1] : null, next = idx < kfs.length - 1 ? kfs[idx + 1] : null;
        const minT = prev ? prev.t + 0.001 : Math.max(0, -plot.start);
        const maxT = next ? next.t - 0.001 : Math.max(minT + 0.01, plot.dur - plot.start);
        lt = clamp(lt, minT, maxT);
        kf.t = Math.round(lt * 10000) / 10000;
        if (!plot.speed) {
          const val = plot.ymin + (plot.T + plot.ph - y) / plot.ph * (plot.ymax - plot.ymin);
          if (prop.type === 'number') kf.value = Math.round(val * 1000) / 1000;
          else { const arr = cloneValue(prop.type, origVal); arr[plot.ch] = Math.round(val * 1000) / 1000; kf.value = arr; }
        }
        prop.keyframes.sort((a, b) => a.t - b.t);
        app.keySel = app.keySel.map(k => (k.layerId === layer.id && k.propId === prop.id && Math.abs(k.t - origT) < 1e-4) ? { ...k, t: kf.t } : k);
        app.liveUpdate();
      };
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); if (moved) app.endTx(); else { void origComp; } };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
      return;
    }
    // 缓动手柄
    if (hit.kind === 'easeOut' || hit.kind === 'easeIn') {
      const pair = hit.pair; const a = kfs[pair], b = kfs[pair + 1]; if (!a || !b) return;
      const aV = this._component(a.value, plot.ch), bV = this._component(b.value, plot.ch);
      const xa = plot.start + a.t, xb = plot.start + b.t;
      let moved = false;
      const mv = (ev) => {
        const x = ev.clientX - r.left, y = ev.clientY - r.top;
        if (!moved) { moved = true; app.beginTx('调整缓动手柄'); }
        const tt = xa + (xb - xa) * clamp(((x - plot.L) / plot.pw) * plot.dur, Math.min(xa, xb), Math.max(xa, xb));
        const u = clamp((tt - xa) / (xb - xa), 0.01, 1);
        const val = plot.ymin + (plot.T + plot.ph - y) / plot.ph * (plot.ymax - plot.ymin);
        let v = Math.abs(bV - aV) > 1e-9 ? (val - aV) / (bV - aV) : (hit.kind === 'easeOut' ? 0 : 1);
        v = clamp(v, -0.6, 1.6);
        if (hit.kind === 'easeOut') { a.interpOut = 'bezier'; a.easeOut = [Math.round(u * 1000) / 1000, Math.round(v * 1000) / 1000]; }
        else { b.interpIn = 'bezier'; b.easeIn = [Math.round(u * 1000) / 1000, Math.round(v * 1000) / 1000]; }
        app.liveUpdate();
      };
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); if (moved) app.endTx(); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    }
  }
}

function div(cls) { const d = document.createElement('div'); d.className = cls; return d; }
function fmtVal(v) {
  if (!Number.isFinite(v)) return '0';
  const a = Math.abs(v);
  if (a >= 10000) return v.toExponential(1);
  if (a >= 100) return v.toFixed(0);
  if (a >= 10) return v.toFixed(1);
  if (a >= 1) return v.toFixed(2);
  return v.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
}
function escapeH(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }