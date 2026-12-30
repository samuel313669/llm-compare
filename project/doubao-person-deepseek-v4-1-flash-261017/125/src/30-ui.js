/* ==========================================================================
 * AeroTunnel LBM — 30-ui.js
 * Application controller: controls, instrument panels, real-time charts,
 * CL–AoA polar recorder, auto-sweep, stall lamp, brush / smoke interaction,
 * keyboard shortcuts and the fixed-timestep animation loop.
 * Pure dependency-free JavaScript.
 * ========================================================================== */
(function (root) {
  'use strict';
  const AT = (root.AeroTunnel = root.AeroTunnel || {});
  const Core = AT.Core, Geometry = AT.Geometry, Render = AT.Render, Metrics = AT.Metrics;
  const NX = Core.NX, NY = Core.NY;
  const FRAME_MS = 1000 / 60;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => (v < a ? a : (v > b ? b : v));
  const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  const FONT_UI = '"Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';

  const FIELD_META = {
    vorticity: { label: '涡量场 ω', chip: 'VORTICITY', hint: '涡量场：蓝 = 顺时针涡（负），红 = 逆时针涡（正）' },
    speed: { label: '速度模长 |u|', chip: 'VELOCITY', hint: '速度模长：紫蓝低速 → 青绿 → 黄白高速加速区' },
    pressure: { label: '静压场 Cp', chip: 'PRESSURE', hint: '静压场：蓝 = 吸力负压，红 = 滞止正压' },
    smoke: { label: '烟线 Smoke Ribbons', chip: 'SMOKE RIBBONS', hint: '烟线：10 道入口喷口释放发光拉格朗日示踪粒子' }
  };
  const NOTES = {
    naca: '<b>NACA 2412</b>：2% 弯度、12% 厚度，最大弯度位于 40% 弦长。迎角增大时上表面逆压梯度增强 → 边界层分离、涡流翻滚、升力脉动；上表面回流分离度超过 <span class="amber">13.5%</span> 并伴随 CL 脉动 / 自峰值回落时点亮 <span class="amber">STALL</span> 告警。拖动迎角 0°→20° 观察失速全过程。',
    cylinder: '<b>圆柱绕流</b>：Re≈160 时尾流出现交替脱落的卡门涡街，CL 周期振荡、CD 维持高位。可切换涡量场观察红蓝交替涡核，或切到烟线场观察尾流摆动。',
    car: '<b>流线型轿车</b>：对比三厢 / 斜背 / 尾翼三种构型的尾流负压区与阻力系数 CD。尾翼梳理车尾气流，斜背更早收束分离区，观察 CD 曲线随构型的变化。',
    biplane: '<b>多段翼构型</b>：主翼 + 24° 下偏襟翼提升升力；双翼串联用于观察前后翼干扰与下洗。同样支持迎角旋转、失速监测与自动扫角。'
  };
  const TOOL_HINTS = {
    none: '指针模式：在左侧切换物理场，或拖动迎角 / 风速观察流场响应。',
    draw: '手绘固体：在画布上按住拖拽绘制障碍物，实时检验其气动外形；再次点击当前模型可还原。',
    erase: '橡皮擦：在画布上按住拖拽擦除固体格点。',
    smoke: '烟雾喷嘴：单击或按住拖拽，在画布任意位置释放彩色示踪烟线。'
  };

  // ---- Canvas chart helpers -------------------------------------------------
  class BaseChart {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.w = 320; this.h = 156; this.dpr = 1;
      this.resize();
    }
    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(root.devicePixelRatio || 1, 2);
      const w = Math.max(160, Math.round(rect.width || 320));
      const h = Math.max(90, Math.round(rect.height || 156));
      this.w = w; this.h = h; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  class HistoryChart extends BaseChart {
    constructor(canvas) {
      super(canvas);
      this.samples = 600;
    }
    draw(cl, cd, head, count) {
      const ctx = this.ctx, w = this.w, h = this.h;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const L = 38, R = 40, T = 10, B = 20;
      const pw = w - L - R, ph = h - T - B;
      const n = Math.min(count, this.samples);
      const cap = cl.length;
      let maxCl = 0.2, maxCd = 0.08;
      for (let j = 0; j < n; j++) {
        const k = (head - n + j + cap) % cap;
        const a = Math.abs(cl[k]); if (a > maxCl) maxCl = a;
        if (cd[k] > maxCd) maxCd = cd[k];
      }
      const clMax = Math.max(0.5, Math.ceil(maxCl * 1.22 * 4) / 4);
      const cdMax = Math.max(0.4, Math.ceil(maxCd * 1.22 * 10) / 10);

      // grid
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(70, 100, 130, 0.22)';
      ctx.beginPath();
      for (let r = 0; r <= 4; r++) {
        const y = Math.round(T + (ph * r) / 4) + 0.5;
        ctx.moveTo(L, y); ctx.lineTo(L + pw, y);
      }
      for (let c = 0; c <= 6; c++) {
        const x = Math.round(L + (pw * c) / 6) + 0.5;
        ctx.moveTo(x, T); ctx.lineTo(x, T + ph);
      }
      ctx.stroke();
      // zero line (CL)
      ctx.strokeStyle = 'rgba(150, 185, 215, 0.30)';
      ctx.beginPath();
      ctx.moveTo(L, Math.round(T + ph / 2) + 0.5); ctx.lineTo(L + pw, Math.round(T + ph / 2) + 0.5);
      ctx.stroke();
      // axis labels
      ctx.font = '9px ' + MONO;
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (let r = 0; r <= 4; r++) {
        const y = T + (ph * r) / 4;
        const v = clMax * (1 - r / 2);
        ctx.fillStyle = 'rgba(110, 200, 240, 0.72)';
        ctx.fillText(v.toFixed(v === 0 ? 1 : 2), L - 4, y);
        ctx.fillStyle = 'rgba(240, 185, 100, 0.72)';
        ctx.textAlign = 'left';
        ctx.fillText((cdMax * (1 - r / 4)).toFixed(2), L + pw + 4, y);
        ctx.textAlign = 'right';
      }
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(140, 165, 190, 0.6)';
      for (let c = 0; c <= 6; c += 2) {
        const x = L + (pw * c) / 6;
        const sec = (c - 6) * 2;
        ctx.fillText(sec === 0 ? 'now' : sec + 's', x, h - 5);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(110, 200, 240, 0.62)';
      ctx.fillText('CL', L + 5, T + 10);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(240, 185, 100, 0.62)';
      ctx.fillText('CD', L + pw - 5, T + 10);
      void FONT_UI;

      if (n < 2) {
        ctx.fillStyle = 'rgba(130, 160, 190, 0.45)';
        ctx.font = '11px ' + FONT_UI;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('LBM 求解中 · 等待升阻力信号…', L + pw / 2, T + ph / 2);
        return;
      }
      const xAt = (j) => L + (pw * (this.samples - n + j)) / (this.samples - 1);
      const yCl = (v) => T + ph / 2 - (v / clMax) * (ph / 2);
      const yCd = (v) => T + ph - (v / cdMax) * ph;

      // CL area fill
      const grad = ctx.createLinearGradient(0, T, 0, T + ph);
      grad.addColorStop(0, 'rgba(79, 216, 255, 0.20)');
      grad.addColorStop(0.55, 'rgba(79, 216, 255, 0.04)');
      grad.addColorStop(1, 'rgba(79, 216, 255, 0.0)');
      ctx.beginPath();
      for (let j = 0; j < n; j++) {
        const k = (head - n + j + cap) % cap;
        const x = xAt(j), y = yCl(cl[k]);
        if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.lineTo(xAt(n - 1), yCl(0)); ctx.lineTo(xAt(0), yCl(0)); ctx.closePath();
      ctx.fillStyle = grad; ctx.fill();

      // CL line
      ctx.save();
      ctx.beginPath();
      for (let j = 0; j < n; j++) {
        const k = (head - n + j + cap) % cap;
        const x = xAt(j), y = yCl(cl[k]);
        if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#54d9ff'; ctx.lineWidth = 1.7;
      ctx.shadowColor = 'rgba(79, 216, 255, 0.65)'; ctx.shadowBlur = 7;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();

      // CD line
      ctx.save();
      ctx.beginPath();
      for (let j = 0; j < n; j++) {
        const k = (head - n + j + cap) % cap;
        const x = xAt(j), y = yCd(cd[k]);
        if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#ffb43a'; ctx.lineWidth = 1.5;
      ctx.shadowColor = 'rgba(255, 180, 58, 0.55)'; ctx.shadowBlur = 6;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();

      // live dot at head
      const kLast = (head - 1 + cap) % cap;
      ctx.beginPath();
      ctx.arc(L + pw, yCl(cl[kLast]), 2.6, 0, Math.PI * 2);
      ctx.fillStyle = '#d9f6ff'; ctx.fill();
    }
  }

  class PolarChart extends BaseChart {
    constructor(canvas) {
      super(canvas);
      this.xDomain = [-15, 30];
    }
    draw(points, live, onsetAoa, stallable) {
      const ctx = this.ctx, w = this.w, h = this.h;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const L = 36, R = 10, T = 10, B = 20;
      const pw = w - L - R, ph = h - T - B;
      const x0 = this.xDomain[0], x1 = this.xDomain[1];
      let yMin = -0.5, yMax = 1.8;
      for (let i = 0; i < points.length; i++) {
        if (points[i].cl < yMin) yMin = points[i].cl;
        if (points[i].cl > yMax) yMax = points[i].cl;
      }
      if (live && live.valid && live.cl > yMax) yMax = live.cl;
      yMin = Math.floor(yMin * 2) / 2;
      yMax = Math.ceil(yMax * 1.06 * 2) / 2;
      if (yMax - yMin < 2) yMax = yMin + 2;
      const X = (a) => L + ((a - x0) / (x1 - x0)) * pw;
      const Y = (v) => T + ph - ((v - yMin) / (yMax - yMin)) * ph;

      // stall zone shading
      if (stallable && onsetAoa !== null && onsetAoa !== undefined) {
        const xs = X(clamp(onsetAoa, x0, x1));
        ctx.fillStyle = 'rgba(255, 180, 58, 0.075)';
        ctx.fillRect(xs, T, L + pw - xs, ph);
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(255, 180, 58, 0.6)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(Math.round(xs) + 0.5, T); ctx.lineTo(Math.round(xs) + 0.5, T + ph); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = 'rgba(255, 195, 90, 0.9)';
        ctx.font = '9px ' + MONO;
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        ctx.fillText('失速 ' + onsetAoa.toFixed(0) + '°', Math.min(xs + 4, L + pw - 42), T + 2);
      }

      // grid
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(70, 100, 130, 0.22)';
      ctx.beginPath();
      for (let a = -15; a <= 30; a += 5) {
        const x = Math.round(X(a)) + 0.5;
        ctx.moveTo(x, T); ctx.lineTo(x, T + ph);
      }
      const yStep = (yMax - yMin) <= 3 ? 0.5 : 1;
      for (let v = Math.ceil(yMin / yStep) * yStep; v <= yMax + 1e-6; v += yStep) {
        const y = Math.round(Y(v)) + 0.5;
        ctx.moveTo(L, y); ctx.lineTo(L + pw, y);
      }
      ctx.stroke();
      // zero lines
      ctx.strokeStyle = 'rgba(150, 185, 215, 0.34)';
      ctx.beginPath();
      ctx.moveTo(L, Math.round(Y(0)) + 0.5); ctx.lineTo(L + pw, Math.round(Y(0)) + 0.5);
      ctx.moveTo(Math.round(X(0)) + 0.5, T); ctx.lineTo(Math.round(X(0)) + 0.5, T + ph);
      ctx.stroke();
      // labels
      ctx.font = '9px ' + MONO;
      ctx.fillStyle = 'rgba(140, 168, 194, 0.72)';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (let v = Math.ceil(yMin / yStep) * yStep; v <= yMax + 1e-6; v += yStep) {
        ctx.fillText(v.toFixed(1), L - 4, Y(v));
      }
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      const xs = [-15, 0, 15, 30];
      for (let i = 0; i < xs.length; i++) ctx.fillText(xs[i] + '°', X(xs[i]), h - 5);
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(110, 200, 240, 0.62)';
      ctx.fillText('CL', L + 5, T + 10);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(140, 168, 194, 0.55)';
      ctx.fillText('AoA', L + pw - 5, T + 10);

      if (points.length === 0 && !(live && live.valid)) {
        ctx.fillStyle = 'rgba(130, 160, 190, 0.45)';
        ctx.font = '11px ' + FONT_UI;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(stallable ? '拖动迎角停留，或点击「自动扫角」测绘极曲线' : '当前模型不支持迎角极曲线，请选择 NACA 翼型', L + pw / 2, T + ph / 2);
        return;
      }

      // recorded polar curve
      if (points.length > 0) {
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i < points.length; i++) {
          const px = X(points[i].aoa), py = Y(points[i].cl);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = 'rgba(84, 217, 255, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.shadowColor = 'rgba(79, 216, 255, 0.55)'; ctx.shadowBlur = 6;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
        for (let i = 0; i < points.length; i++) {
          const p = points[i];
          const inStall = stallable && onsetAoa !== null && onsetAoa !== undefined && p.aoa >= onsetAoa - 0.01;
          ctx.beginPath();
          ctx.arc(X(p.aoa), Y(p.cl), 2.7, 0, Math.PI * 2);
          ctx.fillStyle = inStall ? '#ffb43a' : '#7fe6ff';
          ctx.fill();
          ctx.strokeStyle = 'rgba(4, 10, 16, 0.9)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
      // live marker
      if (live && live.valid) {
        const lx = X(clamp(live.aoa, x0, x1)), ly = Y(clamp(live.cl, yMin, yMax));
        ctx.beginPath();
        ctx.arc(lx, ly, 5, 0, Math.PI * 2);
        ctx.strokeStyle = '#eafaff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(lx, ly, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = '#eafaff';
        ctx.fill();
      }
    }
  }

  // ---- Application ----------------------------------------------------------
  class AeroApp {
    constructor() {
      this.solver = new Core.LBMSolver();
      this.geom = new Geometry.GeometryManager(this.solver);
      this.mon = new Metrics.StallMonitor();
      this.smoke = new Render.SmokeSystem(9000);
      this.state = {
        preset: 'naca', variant: null, aoa: 8,
        field: 'vorticity', vectors: 'none', tool: 'none', brush: 5,
        paused: false, substeps: 4, wind: 10, Re: 900,
        hover: { on: false, gx: 0, gy: 0 }
      };
      // history ring buffer (1 sample per sim frame)
      this.histCap = 900;
      this.hCl = new Float32Array(this.histCap);
      this.hCd = new Float32Array(this.histCap);
      this.hHead = 0; this.hCount = 0;

      this.polar = { points: [] };
      this.sweep = { active: false };
      this.sweepSettle = 520;
      this.sweepAvg = 820;
      this.sweepBudget = 16;   // solver steps per animation frame while sweeping

      this.frameId = 0;
      this.idleSteps = 0;
      this.painting = false; this.puffing = false;
      this.lastPt = { gx: 0, gy: 0 }; this.puffHue = 0;
      this.acc = 0; this.lastTs = 0;

      // perf meters
      this.fpsT0 = 0; this.fpsN = 0; this.stepT0 = 0;
      this.panelTick = 0;

      this.renderer = new Render.FieldRenderer($('tunnel'), this.solver);
      this.histChart = new HistoryChart($('chart-history'));
      this.polarChart = new PolarChart($('chart-polar'));

      this.bindStaticUI();
      this.applyPreset('naca');
      this.loopBound = this.loop.bind(this);
      root.requestAnimationFrame(this.loopBound);
    }

    // ---------- domain helpers ----------
    probe() {
      if (this.geom.userDrawn) return null;
      const m = this.geom.meta;
      if (!m || m.pivotX === undefined || m.pivotY === undefined) return null;
      return { pivotX: m.pivotX, pivotY: m.pivotY, chord: this.geom.L };
    }
    isStallable() {
      const P = Geometry.PRESETS[this.state.preset];
      return !!(P && P.stallable && !this.geom.userDrawn);
    }
    livePolarPoint() {
      const P = Geometry.PRESETS[this.state.preset];
      if (!P || !P.stallable) return { valid: false };
      return { valid: true, aoa: this.state.aoa, cl: this.mon.hasProbe ? this.mon.slow : this.solver.cl };
    }

    // ---------- history / polar ----------
    pushHistory(cl, cd) {
      this.hCl[this.hHead] = cl;
      this.hCd[this.hHead] = cd;
      this.hHead = (this.hHead + 1) % this.histCap;
      if (this.hCount < this.histCap) this.hCount++;
    }
    clearHistory() { this.hHead = 0; this.hCount = 0; }

    recordPoint(aoa, cl, cd) {
      const P = Geometry.PRESETS[this.state.preset];
      if (!P || !P.stallable) return;
      const pts = this.polar.points;
      let p = null;
      for (let i = 0; i < pts.length; i++) {
        if (Math.abs(pts[i].aoa - aoa) <= 0.51) { p = pts[i]; break; }
      }
      if (p) {
        p.w = Math.min(p.w + 1, 16);
        p.cl += (cl - p.cl) / p.w;
        p.cd += (cd - p.cd) / p.w;
        p.aoa = aoa;
      } else {
        pts.push({ aoa: aoa, cl: cl, cd: cd, w: 1 });
        pts.sort((a, b) => a.aoa - b.aoa);
      }
      this.refreshPolarCount();
      if (this.sweep && this.sweep.active && this.mon.onsetAoa !== null && aoa < this.mon.onsetAoa) {
        this.mon.onsetAoa = aoa;
      }
    }
    refreshPolarCount() {
      const el = $('polar-n'); if (el) el.textContent = String(this.polar.points.length);
    }
    clearPolar(resetOnset) {
      this.polar.points = [];
      if (resetOnset) this.mon.onsetAoa = null;
      this.refreshPolarCount();
    }
    recordCurrent() {
      if (!this.isStallable()) return;
      this.recordPoint(this.state.aoa, this.mon.slow, this.solver.cd);
    }

    // ---------- parameter setters ----------
    applyPreset(name) {
      const P = Geometry.PRESETS[name];
      if (!P) return;
      this.stopSweep(true);
      const aoa = P.supportsAoA ? P.defaultAoA : 0;
      const variant = P.variants ? P.variants[0] : null;
      this.geom.setPreset(name, { aoa: aoa, variant: variant });
      this.state.preset = name;
      this.state.aoa = aoa;
      this.state.variant = this.geom.variant;
      this.state.Re = P.defaultRe;
      this.solver.setCharacteristicLength(this.geom.L);
      this.solver.setReynolds(this.state.Re);
      this.solver.resetFlow(this.state.wind / 100);
      this.solver.setCharacteristicLength(this.geom.L); // refresh tau on new L
      this.mon = new Metrics.StallMonitor();
      this.mon.reset(0);
      this.smoke.clear();
      this.clearHistory();
      this.clearPolar(true);
      this.idleSteps = 0;
      this.state.tool = 'none';
      if (this.state.field === 'smoke') this.state.field = 'vorticity';
      this.syncPresetUI();
    }

    setPreset(name) {
      if (name === this.state.preset) {
        if (this.geom.userDrawn) {
          this.geom.restorePreset();
          this.state.aoa = this.geom.aoa;
          this.solver.setReynolds(this.state.Re);
          this.solver.resetFlow(this.state.wind / 100);
          this.mon.reset(0);
          this.clearPolar(true);
          $('s-aoa').value = String(this.state.aoa);
          $('v-aoa').textContent = this.state.aoa.toFixed(1) + '°';
          this.syncPresetUI();
        }
        return;
      }
      this.applyPreset(name);
    }

    syncPresetUI() {
      const name = this.state.preset, P = Geometry.PRESETS[name];
      const cards = $('preset-grid').querySelectorAll('.preset-card');
      for (let i = 0; i < cards.length; i++) cards[i].classList.toggle('active', cards[i].dataset.preset === name);
      // variant segmented control
      const row = $('variant-row'), seg = $('variant-seg');
      seg.innerHTML = '';
      if (P.variants) {
        row.classList.remove('hidden');
        for (let i = 0; i < P.variants.length; i++) {
          const b = document.createElement('button');
          b.type = 'button';
          b.dataset.variant = P.variants[i];
          b.textContent = P.variantLabels[i];
          b.addEventListener('click', () => this.setVariant(P.variants[i]));
          seg.appendChild(b);
        }
      } else row.classList.add('hidden');
      this.syncVariantUI();
      // AoA slider
      const sA = $('s-aoa');
      sA.disabled = !P.supportsAoA;
      sA.value = String(this.state.aoa);
      $('v-aoa').textContent = P.supportsAoA ? this.state.aoa.toFixed(1) + '°' : '—';
      $('row-aoa').style.opacity = P.supportsAoA ? '1' : '0.42';
      // Re slider
      $('s-re').value = String(this.state.Re);
      $('v-re').textContent = String(Math.round(this.state.Re));
      // wind / substeps / brush keep
      this.syncToolUI();
      this.updateStaticLabels();
    }

    syncVariantUI() {
      const P = Geometry.PRESETS[this.state.preset];
      const seg = $('variant-seg');
      const btns = seg.querySelectorAll('button');
      for (let i = 0; i < btns.length; i++) {
        const active = btns[i].dataset.variant === this.geom.variant && !this.geom.userDrawn;
        btns[i].classList.toggle('active', active);
      }
      void P;
    }

    setVariant(v) {
      if (!this.geom.setVariant(v)) return;
      this.state.variant = this.geom.variant;
      this.syncVariantUI();
      this.clearPolar(true);
      this.updateStaticLabels();
    }

    setAoA(deg) {
      const P = Geometry.PRESETS[this.state.preset];
      if (!P || !P.supportsAoA) return;
      const prev = this.state.aoa;
      const changed = this.geom.setAoA(deg);
      this.state.aoa = this.geom.aoa;
      $('s-aoa').value = String(this.state.aoa);
      $('v-aoa').textContent = this.state.aoa.toFixed(1) + '°';
      if (changed) {
        this.syncVariantUI();
        this.mon.onAoAChange(this.solver.cl, this.state.aoa < prev - 0.01);
        this.updateStaticLabels();
      }
    }

    applyAoAInternal(deg) {
      this.geom.setAoA(deg);
      this.state.aoa = this.geom.aoa;
      $('s-aoa').value = String(this.state.aoa);
      $('v-aoa').textContent = this.state.aoa.toFixed(1) + '°';
      this.syncVariantUI();
      this.updateStaticLabels();
    }

    setField(f) {
      if (!FIELD_META[f]) return;
      this.state.field = f;
      const btns = $('field-grid').querySelectorAll('.field-btn');
      for (let i = 0; i < btns.length; i++) btns[i].classList.toggle('active', btns[i].dataset.field === f);
      $('chip-field').textContent = FIELD_META[f].chip;
      $('ov-field').textContent = FIELD_META[f].label;
      if (f === 'smoke') this.smoke.clear();
      this.updateStaticLabels();
    }

    setVectors(v) {
      this.state.vectors = v;
      const btns = $('vector-seg').querySelectorAll('button');
      for (let i = 0; i < btns.length; i++) btns[i].classList.toggle('active', btns[i].dataset.vec === v);
      $('ov-vec').textContent = v === 'velocity' ? '矢量层 · 速度矢量 |u|' : (v === 'pressure' ? '矢量层 · 压力梯度 −∇p' : '');
    }

    setTool(t) {
      this.state.tool = t;
      const btns = $('tool-seg').querySelectorAll('button');
      for (let i = 0; i < btns.length; i++) btns[i].classList.toggle('active', btns[i].dataset.tool === t);
      $('tool-hint').textContent = TOOL_HINTS[t] || '';
      $('tunnel').style.cursor = t === 'none' ? 'default' : 'crosshair';
      if (t === 'smoke' && this.state.field !== 'smoke') this.setField('smoke');
      this.syncToolUI();
      this.updateStaticLabels();
    }

    syncToolUI() {
      const btns = $('tool-seg').querySelectorAll('button');
      for (let i = 0; i < btns.length; i++) btns[i].classList.toggle('active', btns[i].dataset.tool === this.state.tool);
      $('tool-hint').textContent = TOOL_HINTS[this.state.tool] || '';
      $('tunnel').style.cursor = this.state.tool === 'none' ? 'default' : 'crosshair';
    }

    setWindMps(mps) {
      this.state.wind = mps;
      this.solver.setTargetU(mps / 100);
      $('v-wind').textContent = mps.toFixed(1) + ' m/s';
    }

    setRe(re) {
      const P = Geometry.PRESETS[this.state.preset];
      const maxRe = P.supportsAoA ? 2000 : 2000;
      re = clamp(re, 80, maxRe);
      if (this.state.Re !== re) {
        this.state.Re = re;
        this.solver.setReynolds(re);
        this.clearPolar(true);
        this.mon.onAoAChange(this.solver.cl, true);
      }
      $('s-re').value = String(re);
      $('v-re').textContent = String(Math.round(re));
    }

    setSubsteps(n) {
      this.state.substeps = clamp(n | 0, 1, 8);
      $('v-sub').textContent = String(this.state.substeps);
      $('ov-sub').textContent = '子步 ×' + this.state.substeps;
    }

    setBrush(r) {
      this.state.brush = clamp(r | 0, 2, 14);
      $('v-brush').textContent = String(this.state.brush);
    }

    // ---------- simulation control ----------
    togglePause() {
      if (this.sweep.active) this.stopSweep(false);
      this.state.paused = !this.state.paused;
      this.syncPauseUI();
    }
    syncPauseUI() {
      const b = $('btn-pause');
      b.textContent = this.state.paused ? '▶ 继续' : '⏸ 暂停';
      b.classList.toggle('active', this.state.paused);
      $('ov-dot').classList.toggle('paused', this.state.paused);
    }
    singleStep() {
      if (this.sweep.active) this.stopSweep(false);
      this.state.paused = true;
      this.syncPauseUI();
      const ok = this.solver.step();
      this.afterSteps(1, ok);
      this.renderNow();
    }
    resetFlow() {
      this.solver.resetFlow(this.solver.targetU);
      this.mon.reset(0);
      this.clearHistory();
      this.smoke.clear();
      this.idleSteps = 0;
      this.renderNow();
    }
    safeReset() {
      this.solver.resetFlow(this.solver.targetU);
      this.mon.reset(0);
      this.idleSteps = 0;
      this.renderNow();
    }

    // ---------- auto sweep ----------
    startSweep() {
      if (this.sweep.active) { this.stopSweep(false); return; }
      const P = Geometry.PRESETS[this.state.preset];
      if (!P || !P.supportsAoA || !P.stallable) {
        $('sweep-label').textContent = '仅翼型 / 双翼支持扫角';
        return;
      }
      if (this.geom.userDrawn) {
        this.geom.restorePreset();
        this.state.aoa = this.geom.aoa;
        this.solver.resetFlow(this.state.wind / 100);
        this.syncVariantUI();
      }
      const angles = [];
      for (let a = -4; a <= 24.01; a += 2) angles.push(Math.round(a * 10) / 10);
      this.clearPolar(true);
      this.state.paused = false;
      this.syncPauseUI();
      this.sweep = {
        active: false, angles: angles, idx: 0, phase: 'settle', left: this.sweepSettle,
        accCl: 0, accCd: 0, accN: 0, total: angles.length, done: 0
      };
      this.sweep.active = true;
      $('btn-sweep').classList.add('running');
      $('btn-sweep').textContent = '■ 停止扫角';
      this.applyAoAInternal(angles[0]);
      this.mon.reset(this.solver.cl);
      this.mon.onsetAoa = null;
      this.mon.peak = 0;
      this.updateSweepUI();
    }

    stopSweep(silent) {
      if (!this.sweep || !this.sweep.active) return;
      this.sweep.active = false;
      $('btn-sweep').classList.remove('running');
      $('btn-sweep').textContent = '▶ 自动扫角测绘极曲线';
      $('sweep-fill').style.width = '0%';
      if (!silent) {
        $('sweep-label').textContent = '待机';
      } else {
        $('sweep-label').textContent = '待机';
      }
    }

    finishSweep() {
      this.sweep.active = false;
      $('btn-sweep').classList.remove('running');
      $('btn-sweep').textContent = '▶ 自动扫角测绘极曲线';
      $('sweep-fill').style.width = '100%';
      $('sweep-label').textContent = '扫角完成 · ' + this.polar.points.length + ' 点';
    }

    updateSweepUI() {
      const sw = this.sweep;
      if (!sw.active) return;
      const per = this.sweepSettle + this.sweepAvg;
      const doneSteps = sw.phase === 'settle' ? (this.sweepSettle - sw.left) : (this.sweepSettle + sw.accN);
      const frac = (sw.done * per + doneSteps) / (sw.total * per);
      $('sweep-fill').style.width = (clamp(frac, 0, 1) * 100).toFixed(1) + '%';
      const tag = sw.phase === 'settle' ? '稳定中' : '采样中 ' + Math.round((sw.accN / this.sweepAvg) * 100) + '%';
      $('sweep-label').textContent = '扫角 ' + sw.angles[sw.idx].toFixed(0) + '° · ' + tag;
    }

    runSweepFrame() {
      const sw = this.sweep;
      if (!sw.active) return;
      let ran = 0;
      const budget = this.sweepBudget;
      while (ran < budget && sw.active) {
        this.solver.step();
        ran++;
        if (sw.phase === 'settle') {
          sw.left--;
          if (sw.left <= 0) { sw.phase = 'avg'; sw.accCl = 0; sw.accCd = 0; sw.accN = 0; }
        } else {
          sw.accCl += this.solver.cl;
          sw.accCd += this.solver.cd;
          sw.accN++;
          if (sw.accN >= this.sweepAvg) {
            const aoa = sw.angles[sw.idx];
            this.recordPoint(aoa, sw.accCl / sw.accN, sw.accCd / sw.accN);
            sw.done++;
            sw.idx++;
            if (sw.idx >= sw.angles.length) { this.finishSweep(); break; }
            this.applyAoAInternal(sw.angles[sw.idx]);
            this.mon.reset(this.solver.cl);
            sw.phase = 'settle';
            sw.left = this.sweepSettle;
          }
        }
      }
      if (ran > 0) this.afterSteps(ran, true, true);
      if (sw.active) this.updateSweepUI();
    }

    // ---------- per-frame physics bookkeeping ----------
    afterSteps(n, forceEmit, inSweep) {
      const s = this.solver;
      this.pushHistory(s.cl, s.cd);
      const probe = this.probe();
      this.mon.update(s, n, probe, this.state.aoa, this.isStallable());
      if (!inSweep) {
        this.idleSteps += n;
        if (this.idleSteps >= 360) {
          this.idleSteps = 0;
          if (this.isStallable() && !(this.sweep && this.sweep.active)) {
            this.recordPoint(this.state.aoa, this.mon.slow, s.cd);
          }
        }
      }
      if (this.state.field === 'smoke') {
        this.smoke.hueShift++;
        this.smoke.update(s, n, forceEmit !== false, this.frameId);
        if (this.puffing && this.state.tool === 'smoke' && this.state.hover.on) {
          const hov = this.state.hover;
          for (let q = 0; q < 2; q++) {
            this.smoke.spawn(hov.gx + (Math.random() - 0.5) * 3, hov.gy + (Math.random() - 0.5) * 3,
              this.puffHue++ % 16, 2300);
          }
        }
      }
      this.frameId++;
    }

    simFrame() {
      const n = this.state.substeps;
      const ok = this.solver.stepFrame(n);
      this.afterSteps(ok ? n : 1, true, false);
    }

    /** Deterministic fast-forward used by tests / debugging (no rendering). */
    advance(totalSteps) {
      let left = Math.max(0, totalSteps | 0);
      while (left > 0) {
        const n = Math.min(4, left);
        this.solver.updateTau();
        for (let k = 0; k < n; k++) this.solver.step();
        this.afterSteps(n, true, false);
        left -= n;
      }
      this.renderNow();
    }

    // ---------- rendering ----------
    renderNow() {
      this.renderer.draw(this);
      this.histChart.draw(this.hCl, this.hCd, this.hHead, this.hCount);
      const live = this.livePolarPoint();
      this.polarChart.draw(this.polar.points, live, this.mon.onsetAoa, this.isStallable());
    }

    // ---------- static labels / panels ----------
    updateStaticLabels() {
      const P = Geometry.PRESETS[this.state.preset];
      let label = P.label;
      if (P.variants && this.state.variant) {
        const idx = P.variants.indexOf(this.state.variant);
        if (idx >= 0) label += ' · ' + P.variantLabels[idx];
      }
      $('ov-model').textContent = label + (this.geom.userDrawn ? ' · 手绘修改' : '');
      $('ov-aoa').textContent = P.supportsAoA ? 'AoA ' + this.state.aoa.toFixed(1) + '°' : '固定姿态';
      const notesEl = $('r-notes');
      if (notesEl && NOTES[this.state.preset]) notesEl.innerHTML = NOTES[this.state.preset];
      const hintId = $('ov-hint');
      if (this.state.tool === 'none') {
        if (this.sweep.active) hintId.textContent = '自动扫角中 · 逐角稳定后采样平均升阻力';
        else hintId.textContent = FIELD_META[this.state.field].hint;
      } else {
        hintId.textContent = TOOL_HINTS[this.state.tool];
      }
    }

    updatePanels() {
      const s = this.solver, st = this.state, mon = this.mon;
      $('r-cl').textContent = s.cl.toFixed(3);
      $('r-cd').textContent = s.cd.toFixed(4);
      $('r-ld').textContent = (s.cd > 1e-3 ? s.cl / s.cd : 0).toFixed(2);
      $('r-re').textContent = String(Math.round(st.Re));
      $('bar-cl').style.width = (clamp(Math.abs(s.cl) / 2.6, 0, 1) * 100).toFixed(1) + '%';
      $('bar-cd').style.width = (clamp(s.cd / 2.0, 0, 1) * 100).toFixed(1) + '%';
      $('ch-cl').textContent = s.cl.toFixed(3);
      $('ch-cd').textContent = s.cd.toFixed(4);

      // stall monitor
      const stallable = this.isStallable();
      if (stallable) {
        $('r-sep').textContent = (mon.rev * 100).toFixed(1) + '%';
        $('bar-sep').style.width = (clamp(mon.rev / 0.25, 0, 1) * 100).toFixed(1) + '%';
        $('r-osc').textContent = mon.osc.toFixed(3);
        $('bar-osc').style.width = (clamp(mon.osc / 0.30, 0, 1) * 100).toFixed(1) + '%';
        $('r-clpeak').textContent = mon.peak.toFixed(3);
        $('r-onsettxt').textContent = mon.onsetAoa !== null ? mon.onsetAoa.toFixed(1) + '°' : '—';
        const reg = mon.regime();
        const fs = $('r-flowstate');
        if (reg === 'stall') { fs.textContent = '失速 STALL'; fs.className = 'state-stall'; }
        else if (reg === 'separated') { fs.textContent = '边界层分离'; fs.className = 'state-warn'; }
        else { fs.textContent = '附着流'; fs.className = 'state-ok'; }
      } else {
        $('r-sep').textContent = '—';
        $('bar-sep').style.width = '0%';
        $('r-osc').textContent = '—';
        $('bar-osc').style.width = '0%';
        $('r-clpeak').textContent = '—';
        $('r-onsettxt').textContent = '—';
        const fs = $('r-flowstate');
        fs.textContent = '非翼型模型';
        fs.className = '';
      }
      $('stall-lamp').classList.toggle('on', stallable && mon.active);

      // diagnostics
      $('r-tau').textContent = s.tau.toFixed(4);
      const nuEl = $('r-nu'); nuEl.textContent = s.nu.toFixed(5);
      nuEl.className = s.tau < 0.505 ? 'bad' : (s.tau < 0.515 ? 'warn' : '');
      $('r-ma').textContent = (s.curU * Math.sqrt(3)).toFixed(3);
      // max |u|/U and density bounds
      let maxU = 0;
      const ux = s.ux, uy = s.uy, solid = s.solid, N = s.N;
      for (let i = 0; i < N; i++) {
        if (solid[i]) continue;
        const m2 = ux[i] * ux[i] + uy[i] * uy[i];
        if (m2 > maxU) maxU = m2;
      }
      maxU = Math.sqrt(maxU);
      $('r-maxu').textContent = (maxU / Math.max(s.curU, 1e-4)).toFixed(2);
      $('r-rho').textContent = s.minRhoSeen.toFixed(3) + '–' + s.maxRhoSeen.toFixed(3);
      $('r-clamp').textContent = String(s.velLimitHits);
      const an = $('r-anom'); an.textContent = String(s.anomalies); an.className = s.anomalies > 0 ? 'bad' : '';
      $('r-solid').textContent = String(this.geom.solidCount);
      $('step-count').textContent = String(s.stepCount);
      $('ov-dot').classList.toggle('paused', st.paused || !this.sweep.active && st.paused);
    }

    fpsTick(ts) {
      if (!this.fpsT0) { this.fpsT0 = ts; this.fpsN = 0; this.stepT0 = this.solver.stepCount; }
      this.fpsN++;
      const dt = ts - this.fpsT0;
      if (dt >= 500) {
        const fps = (this.fpsN * 1000) / dt;
        const fpsEl = $('fps-val');
        fpsEl.textContent = String(Math.round(fps));
        fpsEl.style.color = fps >= 50 ? '#45e08d' : (fps >= 35 ? '#ffb43a' : '#ff5f50');
        const ds = this.solver.stepCount - this.stepT0;
        $('sim-rate').textContent = String(Math.round((ds * 1000) / dt));
        this.fpsT0 = ts; this.fpsN = 0; this.stepT0 = this.solver.stepCount;
      }
    }

    // ---------- main loop ----------
    loop(ts) {
      root.requestAnimationFrame(this.loopBound);
      if (!this.lastTs) this.lastTs = ts;
      let dt = ts - this.lastTs;
      this.lastTs = ts;
      if (dt > 80) dt = 80;
      if (dt < 0) dt = 0;

      if (this.sweep.active) {
        this.runSweepFrame();
        this.acc = 0;
      } else if (!this.state.paused) {
        this.acc += dt;
        let guard = 0;
        while (this.acc >= FRAME_MS && guard < 3) {
          this.simFrame();
          this.acc -= FRAME_MS;
          guard++;
        }
        if (this.acc > FRAME_MS * 4) this.acc = 0;
      } else {
        this.acc = 0;
      }

      this.renderNow();
      if ((this.panelTick++ & 3) === 0) this.updatePanels();
      this.fpsTick(ts);
    }

    // ---------- pointer interaction ----------
    canvasPoint(e) {
      const c = $('tunnel');
      const rect = c.getBoundingClientRect();
      const gx = clamp(((e.clientX - rect.left) / rect.width) * NX, 1, NX - 2);
      const gy = clamp(((e.clientY - rect.top) / rect.height) * NY, 1, NY - 2);
      return { gx: gx, gy: gy };
    }

    strokeTo(gx, gy, value) {
      const last = this.lastPt;
      const dx = gx - last.gx, dy = gy - last.gy;
      const dist = Math.hypot(dx, dy);
      const steps = Math.max(1, Math.ceil(dist / Math.max(1.2, this.state.brush * 0.45)));
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        this.geom.brush(last.gx + dx * t, last.gy + dy * t, this.state.brush, value);
      }
      last.gx = gx; last.gy = gy;
    }

    bindStaticUI() {
      const self = this;
      // presets
      $('preset-grid').addEventListener('click', (e) => {
        const btn = e.target.closest('.preset-card');
        if (btn) self.setPreset(btn.dataset.preset);
      });
      // AoA
      $('s-aoa').addEventListener('input', (e) => {
        if (self.sweep.active) { e.target.value = String(self.state.aoa); return; }
        self.setAoA(parseFloat(e.target.value));
      });
      $('s-wind').addEventListener('input', (e) => self.setWindMps(parseFloat(e.target.value)));
      $('s-re').addEventListener('input', (e) => self.setRe(parseFloat(e.target.value)));
      $('s-sub').addEventListener('input', (e) => self.setSubsteps(parseInt(e.target.value, 10)));
      $('s-brush').addEventListener('input', (e) => self.setBrush(parseInt(e.target.value, 10)));
      // field buttons
      $('field-grid').addEventListener('click', (e) => {
        const btn = e.target.closest('.field-btn');
        if (btn) self.setField(btn.dataset.field);
      });
      $('vector-seg').addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (btn) self.setVectors(btn.dataset.vec);
      });
      $('tool-seg').addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (btn) self.setTool(btn.dataset.tool);
      });
      // actions
      $('btn-pause').addEventListener('click', () => self.togglePause());
      $('btn-step').addEventListener('click', () => self.singleStep());
      $('btn-reset').addEventListener('click', () => self.resetFlow());
      $('btn-sweep').addEventListener('click', () => self.startSweep());
      $('btn-record').addEventListener('click', () => self.recordCurrent());
      $('btn-clear-polar').addEventListener('click', () => self.clearPolar(true));
      $('btn-safereset').addEventListener('click', () => self.safeReset());

      // canvas pointer events
      const cv = $('tunnel');
      cv.addEventListener('pointerdown', (e) => {
        const pt = self.canvasPoint(e);
        self.state.hover.on = true; self.state.hover.gx = pt.gx; self.state.hover.gy = pt.gy;
        if (self.state.tool === 'draw' || self.state.tool === 'erase') {
          if (self.sweep.active) self.stopSweep(false);
          self.painting = true;
          self.lastPt = { gx: pt.gx, gy: pt.gy };
          const val = self.state.tool === 'draw' ? 1 : 0;
          self.geom.brush(pt.gx, pt.gy, self.state.brush, val);
          self.mon.onAoAChange(self.solver.cl, true);
          if (!self.geom.userDrawn) { self.mon.hasProbe = false; }
          self.updateStaticLabels();
          try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        } else if (self.state.tool === 'smoke') {
          self.puffing = true;
          for (let q = 0; q < 6; q++) {
            self.smoke.spawn(pt.gx + (Math.random() - 0.5) * 4, pt.gy + (Math.random() - 0.5) * 4,
              self.puffHue++ % 16, 2300);
          }
          try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        }
      });
      cv.addEventListener('pointermove', (e) => {
        const pt = self.canvasPoint(e);
        self.state.hover.on = true; self.state.hover.gx = pt.gx; self.state.hover.gy = pt.gy;
        if (self.painting) {
          const val = self.state.tool === 'draw' ? 1 : 0;
          self.strokeTo(pt.gx, pt.gy, val);
        } else if (self.puffing && self.state.tool === 'smoke') {
          for (let q = 0; q < 3; q++) {
            self.smoke.spawn(pt.gx + (Math.random() - 0.5) * 4, pt.gy + (Math.random() - 0.5) * 4,
              self.puffHue++ % 16, 2300);
          }
        }
      });
      const endPointer = () => { self.painting = false; self.puffing = false; };
      cv.addEventListener('pointerup', endPointer);
      cv.addEventListener('pointercancel', endPointer);
      cv.addEventListener('pointerleave', () => { self.state.hover.on = false; });

      // keyboard shortcuts
      root.addEventListener('keydown', (e) => {
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        if (e.code === 'Space') { e.preventDefault(); self.togglePause(); }
        else if (e.key === 'r' || e.key === 'R') { self.resetFlow(); }
        else if (e.key === '.' || e.key === 'ArrowRight') { e.preventDefault(); self.singleStep(); }
      });

      root.addEventListener('resize', () => {
        self.renderer.resize();
        self.histChart.resize();
        self.polarChart.resize();
      });

      // initial control states
      this.setWindMps(10);
      this.setSubsteps(4);
      this.setBrush(5);
      this.setVectors('none');
      this.setTool('none');
      this.setField('vorticity');
      this.syncPauseUI();
    }
  }

  // ---- boot ---------------------------------------------------------------
  function boot() {
    const app = new AeroApp();
    AT.App = app;
    root.__aero = app;
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
  AT.UI = { AeroApp, HistoryChart, PolarChart, boot };
})(typeof window !== 'undefined' ? window : globalThis);