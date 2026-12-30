(() => {
  'use strict';
  const RI = window.ReefEcoInternal;

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function mix(a, b, t) {
    return {
      r: a.r + (b.r - a.r) * t,
      g: a.g + (b.g - a.g) * t,
      b: a.b + (b.b - a.b) * t
    };
  }

  function rgb(c, a) {
    return `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${a == null ? 1 : a})`;
  }

  RI.ReefRenderer = class ReefRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.t = 0;
      this.resize();
    }

    resize() {
      const parent = this.canvas.parentElement;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = Math.max(320, Math.floor(rect.width));
      this.h = Math.max(280, Math.floor(rect.height));
      this.canvas.width = Math.floor(this.w * dpr);
      this.canvas.height = Math.floor(this.h * dpr);
      this.canvas.style.width = this.w + 'px';
      this.canvas.style.height = this.h + 'px';
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.sx = this.w / RI.WORLD_W;
      this.sy = this.h / RI.WORLD_H;
    }

    screenToWorld(clientX, clientY) {
      const r = this.canvas.getBoundingClientRect();
      return {
        x: ((clientX - r.left) / r.width) * RI.WORLD_W,
        y: ((clientY - r.top) / r.height) * RI.WORLD_H
      };
    }

    draw(env, pool, cover, simTime) {
      const ctx = this.ctx;
      const w = this.w;
      const h = this.h;
      this.t += 0.016 * (env.timeScale || 1);
      const warm = RI.clamp((env.sst - RI.BASE_SST) / 4.2, 0, 1);
      const acid = RI.clamp((8.08 - env.ph) / 0.55, 0, 1);
      const bleach = env.bleachFrac || 0;

      this._water(ctx, w, h, warm, acid);
      this._godRays(ctx, w, h, warm);
      this._caustics(ctx, w, h, warm, acid);
      this._zones(ctx, w, h);
      this._substrate(ctx, w, h, cover, warm);
      this._seagrass(ctx, w, h);
      this._algae(ctx, pool, cover);
      this._corals(ctx, pool, bleach, acid);
      this._snow(ctx, pool);
      this._detritus(ctx, pool);
      this._agents(ctx, pool, bleach);
      this._sandPuffs(ctx, pool);
      this._surface(ctx, w, h, warm);
      this._filter(ctx, w, h, warm, acid, bleach);
      this._labels(ctx, w, h);
      void simTime;
    }

    _water(ctx, w, h, warm, acid) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, `rgb(${118 - warm * 28 + acid * 10},${214 - warm * 36 - acid * 18},${228 - acid * 22})`);
      g.addColorStop(0.18, `rgb(${42 - warm * 8},${156 - warm * 28},${188 - acid * 20})`);
      g.addColorStop(0.48, `rgb(${12 + acid * 10},${78 - warm * 16},${128 - acid * 18})`);
      g.addColorStop(0.78, `rgb(6,36,72)`);
      g.addColorStop(1, `rgb(4,16,32)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    _godRays(ctx, w, h, warm) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) {
        const x = w * (0.08 + i * 0.13) + Math.sin(this.t * 0.35 + i) * 18;
        const grd = ctx.createLinearGradient(x, 0, x + 40, h * 0.72);
        grd.addColorStop(0, `rgba(210,245,255,${0.10 - warm * 0.03})`);
        grd.addColorStop(1, 'rgba(210,245,255,0)');
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 26, 0);
        ctx.lineTo(x + 90, h * 0.78);
        ctx.lineTo(x + 18, h * 0.78);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _caustics(ctx, w, h, warm, acid) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const fade = 1 - warm * 0.35 - acid * 0.2;
      for (let layer = 0; layer < 3; layer++) {
        ctx.beginPath();
        const amp = 10 + layer * 6;
        const yBase = 18 + layer * 10;
        for (let x = 0; x <= w; x += 8) {
          const y =
            yBase +
            Math.sin(x * 0.035 + this.t * (1.3 + layer * 0.2) + layer) * amp +
            Math.sin(x * 0.08 - this.t * 1.7) * 4;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(190,245,255,${0.10 * fade})`;
        ctx.lineWidth = 10 - layer * 2;
        ctx.stroke();
      }
      const cells = 18;
      for (let i = 0; i < cells; i++) {
        for (let j = 0; j < 8; j++) {
          const px = ((i + 0.5) / cells) * w + Math.sin(this.t * 0.8 + i * 1.7 + j) * 16;
          const py = 30 + j * (h * 0.07) + Math.cos(this.t * 0.9 + j + i) * 10;
          const rad = 10 + 8 * Math.sin(this.t * 1.4 + i + j * 0.6);
          const depthFade = Math.max(0, 1 - py / (h * 0.72));
          const grd = ctx.createRadialGradient(px, py, 0, px, py, rad);
          grd.addColorStop(0, `rgba(220,250,255,${0.16 * depthFade * fade})`);
          grd.addColorStop(1, 'rgba(220,250,255,0)');
          ctx.fillStyle = grd;
          ctx.beginPath();
          ctx.arc(px, py, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    _zones(ctx, w, h) {
      ctx.save();
      ctx.strokeStyle = 'rgba(180,230,240,0.08)';
      ctx.setLineDash([6, 8]);
      for (const z of RI.ZONES) {
        const y = z.y0 * h;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    _substrate(ctx, w, h, cover, warm) {
      const terraceY = h * 0.58;
      ctx.fillStyle = `rgb(${28 + warm * 18},${62 - warm * 8},${58})`;
      ctx.beginPath();
      ctx.moveTo(0, terraceY);
      for (let x = 0; x <= w; x += 16) {
        ctx.lineTo(x, terraceY + Math.sin(x * 0.02 + 1.2) * 10 + Math.sin(x * 0.05) * 4);
      }
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      const sandY = h * 0.78;
      const sg = ctx.createLinearGradient(0, sandY, 0, h);
      sg.addColorStop(0, '#c2b48a');
      sg.addColorStop(1, '#8d7a55');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(0, sandY);
      for (let x = 0; x <= w; x += 12) {
        ctx.lineTo(x, sandY + Math.sin(x * 0.03 + this.t * 0.2) * 5);
      }
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(90,70,40,0.18)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 14; i++) {
        const y = sandY + 10 + i * 8;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 10) {
          const yy = y + Math.sin(x * 0.04 + i) * 2.2;
          if (x === 0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }

      if (cover.algae > 0.2) {
        ctx.fillStyle = `rgba(46,120,52,${0.12 + cover.algae * 0.28})`;
        ctx.fillRect(0, h * 0.42, w, h * 0.4);
      }
    }

    _seagrass(ctx, w, h) {
      ctx.save();
      const base = h * 0.78;
      for (let i = 0; i < 46; i++) {
        const x = 12 + (i * 97) % (w - 20);
        const blades = 3 + (i % 3);
        for (let b = 0; b < blades; b++) {
          const sway = Math.sin(this.t * 1.3 + i * 0.4 + b) * 8;
          ctx.strokeStyle = `rgba(${40 + b * 10},${120 + (i % 5) * 8},70,0.75)`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x + b * 3, base + 6);
          ctx.quadraticCurveTo(x + sway, base - 28 - b * 6, x + sway * 1.3 + b, base - 52 - (i % 7) * 3);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    _algae(ctx, pool, cover) {
      for (const al of pool.algaePatches) {
        const x = al.x * this.sx;
        const y = al.y * this.sy;
        const vigor = Math.max(al.vigor, 0.22 + cover.algae);
        const r = al.r * this.sx * (0.55 + vigor);
        ctx.fillStyle = `rgba(48,150,62,${0.16 + cover.algae * 0.5})`;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.55, Math.sin(al.phase) * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(90,190,80,0.55)';
        ctx.lineWidth = 1.2;
        for (let k = 0; k < 5; k++) {
          ctx.beginPath();
          ctx.moveTo(x - r * 0.4 + k * r * 0.18, y);
          ctx.quadraticCurveTo(
            x + Math.sin(al.phase + k) * 6,
            y - 10 - k * 2,
            x + Math.cos(al.phase + k) * 8,
            y - 16 - al.vigor * 8
          );
          ctx.stroke();
        }
      }
    }

    _corals(ctx, pool, bleach, acid) {
      const sorted = pool.coralColonies.slice().sort((a, b) => a.y - b.y);
      for (const col of sorted) {
        const x = col.x * this.sx;
        const y = col.y * this.sy;
        const s = col.scale * Math.min(this.sx, this.sy) * 1.15;
        const live = mix(
          col.kind === 'brain' ? { r: 232, g: 132, b: 78 } : { r: 255, g: 112, b: 138 },
          { r: 168, g: 92, b: 196 },
          (col.hue % 40) / 40
        );
        const bone = { r: 226, g: 220, b: 206 };
        const fade = RI.clamp(bleach * 0.92 + (1 - col.health) * 0.35 + acid * 0.18, 0, 1);
        const colr = mix(live, bone, fade);
        ctx.save();
        ctx.translate(x, y);
        const sway = Math.sin(col.phase) * 0.05;
        ctx.rotate(sway);
        if (col.kind === 'staghorn') this._staghorn(ctx, s, colr, col.branches);
        else if (col.kind === 'table') this._table(ctx, s, colr);
        else this._brain(ctx, s, colr);
        ctx.restore();
      }
    }

    _staghorn(ctx, s, colr, branches) {
      ctx.lineCap = 'round';
      const draw = (x, y, ang, len, depth, width) => {
        if (depth <= 0 || len < 3) return;
        const x2 = x + Math.cos(ang) * len;
        const y2 = y + Math.sin(ang) * len;
        ctx.strokeStyle = rgb(colr, 0.95);
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.fillStyle = rgb(mix(colr, { r: 255, g: 230, b: 210 }, 0.25), 0.9);
        ctx.beginPath();
        ctx.arc(x2, y2, width * 0.45, 0, Math.PI * 2);
        ctx.fill();
        draw(x2, y2, ang - 0.42, len * 0.7, depth - 1, width * 0.72);
        draw(x2, y2, ang + 0.38, len * 0.66, depth - 1, width * 0.7);
      };
      ctx.strokeStyle = rgb(mix(colr, { r: 80, g: 40, b: 40 }, 0.25));
      ctx.lineWidth = 5 * s;
      ctx.beginPath();
      ctx.moveTo(0, 10 * s);
      ctx.lineTo(0, -4 * s);
      ctx.stroke();
      const n = branches || 5;
      for (let i = 0; i < n; i++) {
        const ang = -Math.PI / 2 + (i - (n - 1) / 2) * 0.28;
        draw(0, -2 * s, ang, 16 * s, 3, 3.4 * s);
      }
    }

    _brain(ctx, s, colr) {
      ctx.fillStyle = rgb(mix(colr, { r: 90, g: 40, b: 30 }, 0.2));
      ctx.beginPath();
      ctx.ellipse(0, 2 * s, 22 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgb(mix(colr, { r: 255, g: 230, b: 200 }, 0.2), 0.85);
      ctx.lineWidth = 1.3 * s;
      for (let i = 0; i < 7; i++) {
        ctx.beginPath();
        const yy = -10 * s + i * 3.4 * s;
        for (let x = -18 * s; x <= 18 * s; x += 2) {
          const y = yy + Math.sin(x * 0.28 + i * 1.3) * 2.1 * s;
          if (x === -18 * s) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }

    _table(ctx, s, colr) {
      ctx.fillStyle = rgb(mix(colr, { r: 60, g: 30, b: 30 }, 0.25));
      ctx.fillRect(-2.2 * s, -2 * s, 4.4 * s, 16 * s);
      ctx.fillStyle = rgb(colr);
      ctx.beginPath();
      ctx.ellipse(0, -4 * s, 24 * s, 8 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgb(mix(colr, { r: 255, g: 240, b: 220 }, 0.3), 0.7);
      ctx.beginPath();
      ctx.ellipse(0, -4 * s, 18 * s, 5.5 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    _snow(ctx, pool) {
      ctx.fillStyle = 'rgba(230,245,255,0.45)';
      for (const p of pool.snow) {
        ctx.globalAlpha = 0.25 + p.s * 0.2;
        ctx.beginPath();
        ctx.arc(p.x * this.sx, p.y * this.sy, p.s * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    _detritus(ctx, pool) {
      for (const d of pool.detritus) {
        ctx.fillStyle = `rgba(90,70,40,${0.35 * d.life})`;
        ctx.beginPath();
        ctx.ellipse(d.x * this.sx, d.y * this.sy, 4, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _agents(ctx, pool, bleach) {
      const order = { plankton: 0, decomp: 1, urchin: 2, parrot: 3, shark: 4 };
      const list = pool.agents.slice().sort((a, b) => (order[a.type] - order[b.type]) || (a.y - b.y));
      for (const a of list) {
        const x = a.x * this.sx;
        const y = a.y * this.sy;
        ctx.save();
        ctx.translate(x, y);
        if (a.type === 'plankton') this._plankton(ctx, a);
        else if (a.type === 'parrot') this._parrot(ctx, a);
        else if (a.type === 'shark') this._shark(ctx, a);
        else if (a.type === 'urchin') this._urchin(ctx, a);
        else this._decomp(ctx, a);
        ctx.restore();
      }
      void bleach;
    }

    _plankton(ctx, a) {
      ctx.fillStyle = `hsla(${a.hue},80%,70%,0.7)`;
      ctx.beginPath();
      ctx.arc(0, 0, 1.6 + a.energy, 0, Math.PI * 2);
      ctx.fill();
    }

    _parrot(ctx, a) {
      const dir = Math.cos(a.heading) >= 0 ? 1 : -1;
      ctx.scale(dir * a.size * Math.min(this.sx, 1.1), a.size * Math.min(this.sy, 1.1));
      ctx.rotate(RI.clamp(a.vy * 0.08, -0.35, 0.35) * dir);
      ctx.fillStyle = `hsl(${a.hue},70%,52%)`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `hsl(${a.hue + 20},75%,62%)`;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(-18, -5);
      ctx.lineTo(-16, 0);
      ctx.lineTo(-18, 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath();
      ctx.moveTo(10, -1);
      ctx.lineTo(15, 0);
      ctx.lineTo(10, 2);
      ctx.fill();
      ctx.fillStyle = '#123';
      ctx.beginPath();
      ctx.arc(6, -1.4, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(-1, 1.5, 5, 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
      if (a.bite > 0.2) {
        ctx.fillStyle = 'rgba(240,230,200,0.7)';
        ctx.beginPath();
        ctx.arc(16, 3, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _shark(ctx, a) {
      const dir = Math.cos(a.heading) >= 0 ? 1 : -1;
      ctx.scale(dir * a.size * 1.15, a.size * 1.15);
      ctx.fillStyle = '#6d7c8c';
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.quadraticCurveTo(8, -7, -10, -4);
      ctx.lineTo(-20, -9);
      ctx.lineTo(-16, 0);
      ctx.lineTo(-20, 8);
      ctx.lineTo(-10, 4);
      ctx.quadraticCurveTo(8, 7, 22, 0);
      ctx.fill();
      ctx.fillStyle = '#d5dde4';
      ctx.beginPath();
      ctx.moveTo(8, 2);
      ctx.quadraticCurveTo(0, 6, -10, 3);
      ctx.quadraticCurveTo(0, 4, 8, 2);
      ctx.fill();
      ctx.fillStyle = '#5a6876';
      ctx.beginPath();
      ctx.moveTo(-2, -4);
      ctx.lineTo(2, -14);
      ctx.lineTo(6, -4);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(2, 3);
      ctx.lineTo(-2, 10);
      ctx.lineTo(8, 4);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(14, -1.5, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    _urchin(ctx, a) {
      ctx.strokeStyle = '#2a1a28';
      ctx.lineWidth = 1.1;
      const n = 14;
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + a.age * 0.05;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * 3, Math.sin(ang) * 3);
        ctx.lineTo(Math.cos(ang) * 11, Math.sin(ang) * 11);
        ctx.stroke();
      }
      ctx.fillStyle = '#3b2438';
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    _decomp(ctx, a) {
      ctx.fillStyle = '#8a5a38';
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 4.2, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c48a58';
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(i * 2.2, -2.4, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _sandPuffs(ctx, pool) {
      for (const p of pool.sandPuffs) {
        ctx.fillStyle = `rgba(236,226,196,${0.45 * p.life})`;
        ctx.beginPath();
        ctx.arc(p.x * this.sx, p.y * this.sy, 5 * (1.2 - p.life), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _surface(ctx, w, h, warm) {
      ctx.save();
      ctx.fillStyle = `rgba(230,250,255,${0.18 - warm * 0.05})`;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let x = 0; x <= w; x += 8) {
        ctx.lineTo(x, 10 + Math.sin(x * 0.03 + this.t * 1.6) * 3.5);
      }
      ctx.lineTo(w, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      void h;
    }

    _filter(ctx, w, h, warm, acid, bleach) {
      if (warm > 0.05) {
        ctx.fillStyle = `rgba(180,90,40,${warm * 0.12})`;
        ctx.fillRect(0, 0, w, h);
      }
      if (acid > 0.05) {
        ctx.fillStyle = `rgba(70,90,70,${acid * 0.14})`;
        ctx.fillRect(0, 0, w, h);
      }
      if (bleach > 0.2) {
        ctx.fillStyle = `rgba(220,220,210,${(bleach - 0.2) * 0.08})`;
        ctx.fillRect(0, 0, w, h);
      }
    }

    _labels(ctx, w, h) {
      ctx.save();
      ctx.font = '11px "Segoe UI", "PingFang SC", sans-serif';
      ctx.fillStyle = 'rgba(220,245,250,0.62)';
      for (const z of RI.ZONES) {
        ctx.fillText(z.name, 12, Math.max(28, z.y0 * h + 18));
      }
      ctx.restore();
      void w;
    }
  };
})();
