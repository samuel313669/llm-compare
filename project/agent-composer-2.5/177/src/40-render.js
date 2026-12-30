(() => {
  'use strict';
  const RI = window.ReefEcoInternal;

  RI.ReefRenderer = class ReefRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.causticT = 0;
      this.resize();
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = Math.max(320, Math.floor(rect.width));
      this.h = Math.max(280, Math.floor(rect.height));
      this.canvas.width = Math.floor(this.w * dpr);
      this.canvas.height = Math.floor(this.h * dpr);
      this.canvas.style.width = `${this.w}px`;
      this.canvas.style.height = `${this.h}px`;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.scaleX = this.w / RI.WORLD_W;
      this.scaleY = this.h / RI.WORLD_H;
    }

    draw(env, pool, cover, simTime) {
      const ctx = this.ctx;
      const w = this.w;
      const h = this.h;
      const sst = env.sst;
      const ph = env.ph;
      const bleach = env.bleachFrac || 0;

      const warm = RI.clamp((sst - RI.BASE_SST) / 4, 0, 1);
      const acid = RI.clamp((RI.BASE_PH - ph) / 0.6, 0, 1);
      this.causticT += 0.016 * (env.timeScale || 1);

      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, `rgb(${Math.floor(100 - warm * 25 + acid * 15)},${Math.floor(210 - warm * 40)},${Math.floor(230 - acid * 30)})`);
      g.addColorStop(0.35, `rgb(${Math.floor(20 + acid * 15)},${Math.floor(120 - warm * 20)},${Math.floor(160 - acid * 25)})`);
      g.addColorStop(0.72, `rgb(8,45,${Math.floor(75 - acid * 10)})`);
      g.addColorStop(1, `rgb(3,18,32)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      this._drawCaustics(ctx, w, h, warm, acid);
      this._drawZones(ctx, w, h);
      this._drawSubstrate(ctx, w, h);

      ctx.save();
      ctx.scale(this.scaleX, this.scaleY);

      for (const col of pool.coralColonies) {
        this._drawCoral(ctx, col, bleach, simTime);
      }
      for (const s of pool.snow) {
        ctx.fillStyle = `rgba(220,240,255,${0.15 + s.s * 0.08})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.s, 0, Math.PI * 2);
        ctx.fill();
      }
      const drawOrder = ['decomp', 'urchin', 'plankton', 'parrot', 'shark'];
      for (const type of drawOrder) {
        for (const a of pool.agents) {
          if (a.type !== type) continue;
          this._drawAgent(ctx, a, simTime);
        }
      }
      if (cover.algae > 0.05) {
        ctx.fillStyle = `rgba(40,140,70,${0.08 + cover.algae * 0.25})`;
        for (let i = 0; i < 8; i++) {
          const patchX = 200 + i * 110;
          ctx.beginPath();
          ctx.ellipse(patchX, 500, 90, 35, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      if (env.mpa) {
        ctx.strokeStyle = 'rgba(62,232,214,0.45)';
        ctx.setLineDash([8, 8]);
        ctx.lineWidth = 2;
        ctx.strokeRect(12, 12, w * 0.55, h - 24);
        ctx.setLineDash([]);
      }
    }

    _drawCaustics(ctx, w, h, warm, acid) {
      const t = this.causticT;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 18; i++) {
        const px = ((i * 97 + t * 40) % (w + 120)) - 60;
        const py = 30 + (i % 5) * (h / 6) + Math.sin(t + i) * 12;
        const r = 35 + (i % 4) * 18;
        const g = ctx.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, `rgba(255,255,255,${0.12 - warm * 0.04 - acid * 0.03})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(px, py, r * 1.3, r * 0.7, Math.sin(t * 0.3 + i) * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawZones(ctx, w, h) {
      ctx.fillStyle = 'rgba(255,255,255,0.02)';
      ctx.fillRect(0, 0, w, h * 0.22);
      ctx.fillStyle = 'rgba(0,60,40,0.06)';
      ctx.fillRect(0, h * 0.55, w, h * 0.15);
    }

    _drawSubstrate(ctx, w, h) {
      const y = h * 0.82;
      const sg = ctx.createLinearGradient(0, y, 0, h);
      sg.addColorStop(0, 'rgba(180,160,120,0.35)');
      sg.addColorStop(1, 'rgba(40,35,28,0.9)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, y, w, h - y);
    }

    _drawCoral(ctx, col, bleach, t) {
      const sway = Math.sin(t * 0.8 + col.phase) * 3;
      const sat = col.health * (1 - bleach * 0.85);
      const hue = col.type === 'brain' ? 15 + sat * 25 : col.hue;
      const light = 45 + sat * 35;
      ctx.save();
      ctx.translate(col.x + sway, col.y);
      if (col.type === 'branch') {
        ctx.strokeStyle = `hsl(${hue}, ${60 + sat * 30}%, ${light}%)`;
        ctx.lineWidth = 3 + col.r * 0.05;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(i * 8, -col.r * 0.6, i * 12, -col.r - Math.sin(t + i) * 4);
          ctx.stroke();
        }
      } else {
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, col.r);
        g.addColorStop(0, `hsl(${hue},70%,${light + 10}%)`);
        g.addColorStop(1, `hsl(${hue - 10},50%,${light - 15}%)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, col.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(255,255,255,${0.15 * sat})`;
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * col.r * 0.3, Math.sin(ang) * col.r * 0.3);
          ctx.lineTo(Math.cos(ang) * col.r, Math.sin(ang) * col.r);
          ctx.stroke();
        }
      }
      if (bleach > 0.2) {
        ctx.fillStyle = `rgba(240,245,250,${bleach * 0.55 * (1 - sat)})`;
        ctx.beginPath();
        ctx.arc(0, 0, col.r + 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawAgent(ctx, a, t) {
      ctx.save();
      ctx.translate(a.x, a.y);
      const ang = Math.atan2(a.vy, a.vx);
      if (a.type === 'parrot') {
        ctx.rotate(ang);
        ctx.fillStyle = `hsl(${a.hue},75%,55%)`;
        ctx.beginPath();
        ctx.ellipse(0, 0, 11, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2ad4a8';
        ctx.fillRect(8, -2, 5, 4);
      } else if (a.type === 'shark') {
        ctx.rotate(ang);
        ctx.fillStyle = '#6a7d92';
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-12, 8);
        ctx.lineTo(-8, 0);
        ctx.lineTo(-12, -8);
        ctx.closePath();
        ctx.fill();
      } else if (a.type === 'urchin') {
        ctx.fillStyle = '#3c2830';
        for (let i = 0; i < 10; i++) {
          const a0 = (i / 10) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a0) * 9, Math.sin(a0) * 9);
          ctx.strokeStyle = '#5a4048';
          ctx.stroke();
        }
        ctx.fillStyle = '#2a1820';
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();
      } else if (a.type === 'plankton') {
        ctx.fillStyle = `rgba(120,230,255,${0.35 + a.energy * 0.3})`;
        ctx.beginPath();
        ctx.arc(0, 0, 2 + a.energy * 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#8a6a4a';
        ctx.beginPath();
        ctx.ellipse(0, 0, 14, 5, Math.sin(t + a.x) * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    screenToWorld(clientX, clientY) {
      const r = this.canvas.getBoundingClientRect();
      const x = (clientX - r.left) / this.scaleX;
      const y = (clientY - r.top) / this.scaleY;
      return { x, y };
    }
  };
})();