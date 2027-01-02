/* ==================== 40-monitor.js · ICU 荧光 II 导联心电监护 Canvas ====================
 * 红绿标准心电方格纸：大格 0.2s / 0.5mV，小格 0.04s / 0.1mV
 * 扫屏擦除光标：光标左侧为当前一圈实时波形（荧光绿发光），右侧为上一圈待擦除残影（暗绿）
 * 暂停定格时：在 Canvas 上叠加可拖动双游标 A/B 测量间期
 * ========================================================================== */
(function () {
  'use strict';
  const CP = window.CP;
  const TAU = Math.PI * 2;

  class EcgMonitor {
    constructor(canvas, engine) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.engine = engine;
      this.windowSec = 6;        // 屏幕宽 = 6 s（30 个 0.2s 大格）
      this.w = 800; this.h = 260; this.dpr = 1;
      this.pxPerMv = 54;
      this.baseline = 150;
      this.tNow = 0;
      this.measure = { active: false, a: 0.40, b: 0.55, drag: null };
      this.onMeasure = null;
      this._bindPointer();
      this.resize();
      if (window.ResizeObserver) {
        this._ro = new ResizeObserver(() => this.resize());
        this._ro.observe(canvas);
      }
      window.addEventListener('resize', () => this.resize());
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = Math.max(240, Math.round(rect.width));
      this.h = Math.max(140, Math.round(rect.height));
      this.dpr = dpr;
      const pw = Math.round(this.w * dpr), ph = Math.round(this.h * dpr);
      if (this.canvas.width !== pw) this.canvas.width = pw;
      if (this.canvas.height !== ph) this.canvas.height = ph;
      this.pxPerMv = this.h * 0.205;
      this.baseline = Math.round(this.h * 0.60);
    }

    cursorFrac(tNow) {
      const t = tNow == null ? this.tNow : tNow;
      return (((t % this.windowSec) + this.windowSec) % this.windowSec) / this.windowSec;
    }

    /* ---------- 主绘制 ---------- */
    draw(tNow) {
      this.tNow = tNow;
      const ctx = this.ctx, w = this.w, h = this.h;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // 深黑底 + 中央微亮
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#010403');
      bg.addColorStop(0.5, '#020a06');
      bg.addColorStop(1, '#010504');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      this.drawGrid(ctx, w, h);

      const cur = this.cursorFrac(tNow);
      const curX = cur * w;
      const step = 1.25;
      const n = Math.floor(w / step) + 1;
      const ptsL = [], ptsR = [];
      for (let i = 0; i < n; i++) {
        const x = i * step;
        const t = x <= curX
          ? tNow - (curX - x) / w * this.windowSec
          : tNow - this.windowSec + (x - curX) / w * this.windowSec;
        let y = this.baseline - this.engine.ecgAt(t) * this.pxPerMv;
        y = CP.clamp(y, -30, h + 30);
        if (x <= curX) ptsL.push(x, y); else ptsR.push(x, y);
      }

      // 1) 上一圈残影（扫过前较暗）
      this._strokePoly(ctx, ptsR, 'rgba(56, 226, 138, 0.36)', 1.7, 4, 'rgba(56,226,138,0.22)');
      // 2) 当前一圈：外发光 + 主荧光 + 亮芯
      this._strokePoly(ctx, ptsL, 'rgba(56, 255, 150, 0.22)', 6.2, 0, 'transparent');
      this._strokePoly(ctx, ptsL, 'rgba(88, 255, 172, 0.98)', 2.2, 9, 'rgba(56,255,150,0.85)');
      this._strokePoly(ctx, ptsL, 'rgba(224, 255, 238, 0.5)', 0.9, 0, 'transparent');

      // 3) 擦除光标
      this.drawEraseBar(ctx, curX, tNow, w, h);

      // 4) 暂停定格测量层
      if (this.measure.active) this.drawMeasureOverlay(ctx, w, h);

      // 5) 四角暗角
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.42)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }

    _strokePoly(ctx, pts, style, lw, blur, glow) {
      if (pts.length < 4) return;
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
      ctx.strokeStyle = style;
      ctx.lineWidth = lw;
      if (blur > 0) { ctx.shadowColor = glow; ctx.shadowBlur = blur; }
      ctx.stroke();
      ctx.restore();
    }

    /* ---------- 红绿心电方格纸 ---------- */
    drawGrid(ctx, w, h) {
      const bigW = w / 30;                 // 0.2 s
      const bigH = this.pxPerMv * 0.5;     // 0.5 mV
      const smallW = bigW / 5, smallH = bigH / 5;
      ctx.save();
      ctx.lineWidth = 1;
      // 小格 0.04s / 0.1mV
      ctx.strokeStyle = 'rgba(255, 82, 92, 0.075)';
      ctx.beginPath();
      for (let x = 0; x <= w + 0.01; x += smallW) {
        const px = Math.round(x) + 0.5;
        ctx.moveTo(px, 0); ctx.lineTo(px, h);
      }
      for (let k = -80; k <= 80; k++) {
        const y = Math.round(this.baseline + k * smallH) + 0.5;
        if (y < -1 || y > h + 1) continue;
        ctx.moveTo(0, y); ctx.lineTo(w, y);
      }
      ctx.stroke();
      // 大格 0.2s / 0.5mV
      ctx.strokeStyle = 'rgba(255, 88, 98, 0.24)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let k = 0; k <= 30; k++) {
        const px = Math.round(k * bigW) + 0.5;
        ctx.moveTo(px, 0); ctx.lineTo(px, h);
      }
      for (let k = -40; k <= 40; k++) {
        const y = Math.round(this.baseline + k * bigH) + 0.5;
        if (y < -1 || y > h + 1) continue;
        ctx.moveTo(0, y); ctx.lineTo(w, y);
      }
      ctx.stroke();
      // 等电位基线（0 mV 略亮）
      ctx.strokeStyle = 'rgba(255, 118, 126, 0.17)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, Math.round(this.baseline) + 0.5);
      ctx.lineTo(w, Math.round(this.baseline) + 0.5);
      ctx.stroke();
      ctx.restore();
    }

    /* ---------- 扫屏擦除光标 ---------- */
    drawEraseBar(ctx, curX, tNow, w, h) {
      ctx.save();
      // 擦除光带（光标左侧渐隐）
      const g = ctx.createLinearGradient(curX - 22, 0, curX + 6, 0);
      g.addColorStop(0, 'rgba(56,255,150,0)');
      g.addColorStop(0.72, 'rgba(56,255,150,0.15)');
      g.addColorStop(1, 'rgba(56,255,150,0)');
      ctx.fillStyle = g;
      ctx.fillRect(curX - 22, 0, 28, h);
      // 光标亮线
      ctx.shadowColor = 'rgba(140,255,200,0.95)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = 'rgba(216,255,233,0.96)';
      ctx.fillRect(curX - 0.9, 0, 1.8, h);
      // 光标当前落点
      const v = this.engine.ecgAt(tNow);
      const y = CP.clamp(this.baseline - v * this.pxPerMv, 5, h - 5);
      ctx.beginPath();
      ctx.arc(curX, y, 9, 0, TAU);
      ctx.fillStyle = 'rgba(56,255,150,0.30)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(curX, y, 4, 0, TAU);
      ctx.fillStyle = 'rgba(238,255,245,0.98)';
      ctx.fill();
      ctx.restore();
    }

    /* ---------- 暂停定格：双游标测量叠加层 ---------- */
    drawMeasureOverlay(ctx, w, h) {
      const m = this.measure;
      const ax = m.a * w, bx = m.b * w;
      const x1 = Math.min(ax, bx), x2 = Math.max(ax, bx);
      ctx.save();
      // 测量区间淡青色选区
      ctx.fillStyle = 'rgba(91,225,255,0.09)';
      ctx.fillRect(x1, 0, x2 - x1, h);
      ctx.strokeStyle = 'rgba(91,225,255,0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x1, 2); ctx.lineTo(x2, 2); ctx.moveTo(x1, h - 2); ctx.lineTo(x2, h - 2); ctx.stroke();

      const drawCursor = (x, color, label, active) => {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = active ? 2.2 : 1.6;
        ctx.shadowColor = color;
        ctx.shadowBlur = active ? 12 : 7;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(x, 0); ctx.lineTo(x, h);
        ctx.stroke();
        ctx.setLineDash([]);
        // 顶部字母把手
        const bw = 26, bh = 18, py = 6, px = x - bw / 2;
        ctx.shadowBlur = 6;
        ctx.fillStyle = 'rgba(4,12,18,0.92)';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(px, py, bw, bh, 5); else ctx.rect(px, py, bw, bh);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = color;
        ctx.font = '700 12px "Bahnschrift", "Consolas", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x, py + bh / 2 + 0.5);
        // 底部三角把手
        ctx.beginPath();
        ctx.moveTo(x - 7, h - 24);
        ctx.lineTo(x + 7, h - 24);
        ctx.lineTo(x, h - 12);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };
      drawCursor(ax, '#5be1ff', 'A', m.drag === 'a');
      drawCursor(bx, '#ffc347', 'B', m.drag === 'b');

      // 区间 Δt 标签
      const d = this.measureDelta();
      const cx = (x1 + x2) / 2;
      const cy = h - 46;
      const txt = '\u0394t ' + d.ms + ' ms';
      ctx.font = '700 12.5px "Bahnschrift", "Consolas", monospace';
      const tw = Math.max(84, ctx.measureText(txt).width + 18);
      ctx.fillStyle = 'rgba(4,14,20,0.9)';
      ctx.strokeStyle = 'rgba(91,225,255,0.66)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(cx - tw / 2, cy - 11, tw, 22, 6); else ctx.rect(cx - tw / 2, cy - 11, tw, 22);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#cfeeff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, cx, cy + 0.5);
      ctx.restore();
    }

    /* ---------- 测量读数（按屏幕距离换算：1 大格 = 0.2 s） ---------- */
    measureDelta() {
      const dt = Math.abs(this.measure.b - this.measure.a) * this.windowSec; // s
      const ms = Math.round(dt * 1000);
      const bpm = ms > 0 ? Math.round(60000 / ms) : null;
      return { ms, bpm, dt };
    }

    setMeasureActive(on) {
      this.measure.active = !!on;
      this.measure.drag = null;
      if (!on) this.canvas.style.cursor = 'default';
    }

    /* ---------- 指针拖动游标 ---------- */
    _bindPointer() {
      const c = this.canvas;
      const getFrac = (e) => {
        const r = c.getBoundingClientRect();
        return CP.clamp((e.clientX - r.left) / r.width, 0.006, 0.994);
      };
      c.addEventListener('pointerdown', (e) => {
        if (!this.measure.active) return;
        const f = getFrac(e);
        const da = Math.abs(f - this.measure.a), db = Math.abs(f - this.measure.b);
        this.measure.drag = da <= db ? 'a' : 'b';
        try { c.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        this._applyDrag(f);
        e.preventDefault();
      });
      c.addEventListener('pointermove', (e) => {
        if (!this.measure.active) return;
        const f = getFrac(e);
        if (this.measure.drag) { this._applyDrag(f); return; }
        const near = Math.min(Math.abs(f - this.measure.a), Math.abs(f - this.measure.b)) < 0.045;
        c.style.cursor = near ? 'ew-resize' : 'crosshair';
      });
      const up = () => {
        if (this.measure.drag) {
          this.measure.drag = null;
          if (this.onMeasure) this.onMeasure();
        }
      };
      c.addEventListener('pointerup', up);
      c.addEventListener('pointercancel', up);
    }

    _applyDrag(f) {
      const m = this.measure;
      if (m.drag === 'a') m.a = f;
      else if (m.drag === 'b') m.b = f;
      if (this.onMeasure) this.onMeasure();
    }
  }

  CP.EcgMonitor = EcgMonitor;
})();