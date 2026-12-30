/* ==========================================================================
 * AeroTunnel LBM — 20-render.js
 * Canvas-2D field renderer (vorticity / speed / pressure / smoke),
 * Lagrangian smoke-ribbon particle system, vector overlays, analytic
 * outline drawing and tunnel ruler / inflow instrumentation.
 * Pure dependency-free JavaScript. Registers on root.AeroTunnel.Render.
 * ========================================================================== */
(function (root) {
  'use strict';
  const AT = (root.AeroTunnel = root.AeroTunnel || {});
  const Core = AT.Core;
  const NX = Core.NX, NY = Core.NY, N = NX * NY;

  // ---- Colour lookup tables (256 entries, value 0..255 -> RGB) -------------
  function makeLUT(stops) {
    const lut = new Uint8Array(256 * 3);
    for (let i = 0; i < 256; i++) {
      const t = i / 255;
      let k = 0;
      while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
      const a = stops[k], b = stops[k + 1];
      const f = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])));
      lut[i * 3] = a[1][0] + (b[1][0] - a[1][0]) * f;
      lut[i * 3 + 1] = a[1][1] + (b[1][1] - a[1][1]) * f;
      lut[i * 3 + 2] = a[1][2] + (b[1][2] - a[1][2]) * f;
    }
    return lut;
  }

  // Vorticity: deep blue -> dark slate -> bright red (diverging)
  const LUT_VORT = makeLUT([
    [0.00, [22, 70, 255]],
    [0.22, [12, 38, 150]],
    [0.42, [8, 16, 42]],
    [0.50, [7, 9, 13]],
    [0.58, [44, 12, 12]],
    [0.78, [168, 24, 16]],
    [1.00, [255, 86, 48]]
  ]);
  // Velocity magnitude: violet-blue -> cyan -> green -> yellow -> white
  const LUT_SPEED = makeLUT([
    [0.00, [20, 8, 56]],
    [0.14, [46, 26, 150]],
    [0.30, [26, 78, 214]],
    [0.44, [18, 178, 214]],
    [0.56, [22, 214, 170]],
    [0.68, [76, 226, 86]],
    [0.82, [232, 222, 62]],
    [0.93, [255, 246, 170]],
    [1.00, [255, 255, 255]]
  ]);
  // Pressure (Cp): suction = blue, freestream = dark, compression = warm red
  const LUT_PRESS = makeLUT([
    [0.00, [36, 104, 255]],
    [0.20, [22, 62, 196]],
    [0.40, [12, 24, 66]],
    [0.50, [8, 10, 14]],
    [0.60, [58, 22, 20]],
    [0.80, [200, 62, 28]],
    [1.00, [255, 168, 86]]
  ]);

  const SOLID_RGB = [7, 10, 15];

  // ---- Smoke particle system ----------------------------------------------
  const SMOKE_HUES = [
    [116, 244, 255], [74, 214, 255], [86, 168, 255], [128, 150, 255], [176, 148, 255],
    [236, 140, 255], [255, 132, 196], [255, 150, 112], [255, 190, 96], [214, 246, 116],
    [130, 246, 158], [96, 240, 214], [255, 236, 150], [255, 110, 110], [150, 220, 255], [205, 170, 255]
  ];

  class SmokeSystem {
    constructor(max) {
      this.max = max || 9000;
      this.count = 0;
      this.x = new Float32Array(this.max);
      this.y = new Float32Array(this.max);
      this.px = new Float32Array(this.max);
      this.py = new Float32Array(this.max);
      this.age = new Float32Array(this.max);
      this.life = new Float32Array(this.max);
      this.hue = new Uint8Array(this.max);
      this.nozzles = 10;
      this.hueShift = 0;
      this.emitted = 0;
    }

    clear() { this.count = 0; this.emitted = 0; }

    spawn(x, y, hue, life) {
      if (this.count >= this.max) {
        // overwrite the oldest slot (ring behaviour)
        const k = this.emitted++ % this.max;
        this.x[k] = this.px[k] = x; this.y[k] = this.py[k] = y;
        this.age[k] = 0; this.life[k] = life; this.hue[k] = hue % SMOKE_HUES.length;
        return;
      }
      const k = this.count++;
      this.x[k] = this.px[k] = x; this.y[k] = this.py[k] = y;
      this.age[k] = 0; this.life[k] = life; this.hue[k] = hue % SMOKE_HUES.length;
      this.emitted++;
    }

    /** Emit one particle per inlet nozzle (evenly spaced across the tunnel). */
    emitNozzles(steps, jitterSeed) {
      const n = this.nozzles;
      for (let k = 0; k < n; k++) {
        const yy = (NY * (k + 0.5)) / n;
        const j1 = Math.sin((this.emitted + k) * 12.9898 + jitterSeed * 1.7) * 0.5;
        const j2 = Math.sin((this.emitted + k) * 78.233 + jitterSeed * 0.9) * 0.5;
        this.spawn(2.2 + j2 * 0.3, yy + j1 * 0.22, k + ((this.hueShift / 90) | 0), 2500 + (k % 3) * 160);
      }
    }

    /**
     * Advect all particles through the lattice velocity field.
     * steps = number of solver substeps elapsed since last call.
     */
    update(solver, steps, emit, jitterSeed) {
      if (emit) this.emitNozzles(steps, jitterSeed);
      if (steps <= 0 || this.count === 0) return;
      const nx = solver.nx, ny = solver.ny, ux = solver.ux, uy = solver.uy, solid = solver.solid;
      const adv = steps;
      let i = 0;
      while (i < this.count) {
        const x = this.x[i], y = this.y[i];
        const ix = Math.floor(x), iy = Math.floor(y);
        let dead = false;
        if (ix < 1 || iy < 1 || ix >= nx - 2 || iy >= ny - 2) dead = true;
        if (!dead) {
          const fx = x - ix, fy = y - iy;
          const k00 = iy * nx + ix;
          const k10 = k00 + 1, k01 = k00 + nx, k11 = k01 + 1;
          if (solid[k00] || solid[k10] || solid[k01] || solid[k11]) dead = true;
          else {
            const u = (ux[k00] * (1 - fx) + ux[k10] * fx) * (1 - fy) + (ux[k01] * (1 - fx) + ux[k11] * fx) * fy;
            const v = (uy[k00] * (1 - fx) + uy[k10] * fx) * (1 - fy) + (uy[k01] * (1 - fx) + uy[k11] * fx) * fy;
            this.px[i] = x; this.py[i] = y;
            this.x[i] = x + u * adv;
            this.y[i] = y + v * adv;
            this.age[i] += steps;
            if (this.age[i] > this.life[i]) dead = true;
          }
        }
        if (dead) {
          // swap-remove
          const last = --this.count;
          if (i !== last) {
            this.x[i] = this.x[last]; this.y[i] = this.y[last];
            this.px[i] = this.px[last]; this.py[i] = this.py[last];
            this.age[i] = this.age[last]; this.life[i] = this.life[last];
            this.hue[i] = this.hue[last];
          }
          continue;
        }
        i++;
      }
    }

    render(ctx, scale) {
      if (this.count === 0) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1.1, Math.min(2.2, scale * 0.52));
      // bucket segments by hue, two passes (fresh bright / faded)
      const buckets = SMOKE_HUES.length;
      for (let pass = 0; pass < 2; pass++) {
        for (let h = 0; h < buckets; h++) {
          let any = false;
          ctx.beginPath();
          for (let i = 0; i < this.count; i++) {
            if (this.hue[i] !== h) continue;
            const a = this.age[i] / this.life[i];
            const fresh = a < 0.72;
            if ((pass === 0) !== fresh) continue;
            // stretch each particle segment along its motion so neighbouring
            // samples overlap into a continuous silky ribbon
            const dx = (this.x[i] - this.px[i]) * 2.4;
            const dy = (this.y[i] - this.py[i]) * 2.4;
            ctx.moveTo(this.x[i] * scale - dx * scale, this.y[i] * scale - dy * scale);
            ctx.lineTo(this.x[i] * scale + 0.01, this.y[i] * scale);
            any = true;
          }
          if (!any) continue;
          const c = SMOKE_HUES[h];
          ctx.strokeStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
          ctx.globalAlpha = pass === 0 ? 0.62 : 0.22;
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  // ---- Tunnel renderer -----------------------------------------------------
  class FieldRenderer {
    constructor(canvas, solver) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.solver = solver;
      this.off = document.createElement('canvas');
      this.off.width = NX; this.off.height = NY;
      this.octx = this.off.getContext('2d');
      this.img = this.octx.createImageData(NX, NY);
      this.omega = new Float32Array(N);
      this.dpr = 1; this.w = 1; this.h = 1; this.scale = 1;
      this.resize();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(root.devicePixelRatio || 1, 2);
      const w = Math.max(240, Math.round(rect.width || 960));
      const h = Math.max(100, Math.round((rect.height || w * NY / NX)));
      this.dpr = dpr; this.w = w; this.h = h; this.scale = w / NX;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }

    /** Compute field pixels into the offscreen ImageData. */
    renderField(kind) {
      const s = this.solver;
      const data = this.img.data;
      const ux = s.ux, uy = s.uy, rho = s.rho, solid = s.solid;
      const U = Math.max(s.curU, 1e-4);
      let lut;
      if (kind === 'vorticity') {
        s.computeVorticity(this.omega);
        lut = LUT_VORT;
        const om = this.omega, inv = 1 / (0.42 * U);
        for (let i = 0, p = 0; i < N; i++, p += 4) {
          if (solid[i]) {
            data[p] = SOLID_RGB[0]; data[p + 1] = SOLID_RGB[1]; data[p + 2] = SOLID_RGB[2]; data[p + 3] = 255;
            continue;
          }
          let v = om[i] * inv;
          // soft dead-zone suppresses faint acoustic ripples in the freestream
          const av = Math.abs(v);
          if (av < 0.055) v = 0;
          else v = (v > 0 ? 1 : -1) * ((av - 0.055) / 0.945);
          let t = 0.5 + 0.5 * (v > 1 ? 1 : (v < -1 ? -1 : v));
          t = Math.pow(t, 0.9);
          const li = (t * 255) | 0;
          data[p] = lut[li * 3]; data[p + 1] = lut[li * 3 + 1]; data[p + 2] = lut[li * 3 + 2]; data[p + 3] = 255;
        }
      } else if (kind === 'speed') {
        lut = LUT_SPEED;
        const inv = 1 / (2.0 * U);
        for (let i = 0, p = 0; i < N; i++, p += 4) {
          if (solid[i]) {
            data[p] = SOLID_RGB[0]; data[p + 1] = SOLID_RGB[1]; data[p + 2] = SOLID_RGB[2]; data[p + 3] = 255;
            continue;
          }
          let t = Math.sqrt(ux[i] * ux[i] + uy[i] * uy[i]) * inv;
          if (t > 1) t = 1;
          t = Math.pow(t, 0.86);
          const li = (t * 255) | 0;
          data[p] = lut[li * 3]; data[p + 1] = lut[li * 3 + 1]; data[p + 2] = lut[li * 3 + 2]; data[p + 3] = 255;
        }
      } else { // pressure
        lut = LUT_PRESS;
        const inv = 1 / (3.7 * U * U);   // Cp spans roughly ±1.85 across the LUT
        for (let i = 0, p = 0; i < N; i++, p += 4) {
          if (solid[i]) {
            data[p] = SOLID_RGB[0]; data[p + 1] = SOLID_RGB[1]; data[p + 2] = SOLID_RGB[2]; data[p + 3] = 255;
            continue;
          }
          let t = 0.5 + (rho[i] - 1) * inv;
          if (t < 0) t = 0; else if (t > 1) t = 1;
          const li = (t * 255) | 0;
          data[p] = lut[li * 3]; data[p + 1] = lut[li * 3 + 1]; data[p + 2] = lut[li * 3 + 2]; data[p + 3] = 255;
        }
      }
      this.octx.putImageData(this.img, 0, 0);
    }

    drawSolid(geom, smokeMode) {
      const ctx = this.ctx, sc = this.scale;
      const outline = geom.outline;
      if (geom.userDrawn || !outline || !outline.length) {
        const edges = geom.edges;
        if (!edges || !edges.length) return;
        ctx.save();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = smokeMode ? '#b6ecff' : '#cfe6ff';
        ctx.shadowColor = 'rgba(90,190,255,0.55)';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        for (let k = 0; k + 3 < edges.length; k += 4) {
          ctx.moveTo((edges[k] + 0.5) * sc, (edges[k + 1] + 0.5) * sc);
          ctx.lineTo((edges[k + 2] + 0.5) * sc, (edges[k + 3] + 0.5) * sc);
        }
        ctx.stroke();
        ctx.restore();
        return;
      }
      ctx.save();
      ctx.lineJoin = 'round';
      for (let q = 0; q < outline.length; q++) {
        const o = outline[q];
        const pts = o.pts;
        ctx.beginPath();
        ctx.moveTo((pts[0][0] + 0.5) * sc, (pts[0][1] + 0.5) * sc);
        for (let k = 1; k < pts.length; k++) ctx.lineTo((pts[k][0] + 0.5) * sc, (pts[k][1] + 0.5) * sc);
        ctx.closePath();
        if (o.thin) {
          ctx.strokeStyle = 'rgba(170,205,235,0.75)';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        } else {
          ctx.fillStyle = smokeMode ? '#0b1219' : '#0a0e15';
          ctx.fill();
          ctx.shadowColor = smokeMode ? 'rgba(110,220,255,0.65)' : 'rgba(110,190,255,0.42)';
          ctx.shadowBlur = 10;
          ctx.strokeStyle = smokeMode ? '#b9f1ff' : '#dcefff';
          ctx.lineWidth = 1.7;
          ctx.stroke();
          ctx.shadowBlur = 0;
        }
      }
      ctx.restore();
    }

    drawArrow(ctx, x0, y0, x1, y1, head, lw) {
      const dx = x1 - x0, dy = y1 - y0;
      const len = Math.hypot(dx, dy);
      if (len < 1.5) return;
      const ux = dx / len, uy = dy / len;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
      ctx.moveTo(x1, y1); ctx.lineTo(x1 - ux * head - uy * head * 0.55, y1 - uy * head + ux * head * 0.55);
      ctx.moveTo(x1, y1); ctx.lineTo(x1 - ux * head + uy * head * 0.55, y1 - uy * head - ux * head * 0.55);
      ctx.stroke();
    }

    drawVectors(mode, smokeMode) {
      const s = this.solver, ctx = this.ctx, sc = this.scale;
      const nx = s.nx, ny = s.ny, solid = s.solid, rho = s.rho, ux = s.ux, uy = s.uy;
      const U = Math.max(s.curU, 1e-4);
      const step = 14;
      ctx.save();
      if (mode === 'velocity') {
        ctx.strokeStyle = smokeMode ? 'rgba(170,240,255,0.82)' : 'rgba(210,248,255,0.78)';
        ctx.shadowColor = 'rgba(80,210,255,0.5)';
        ctx.shadowBlur = 4;
        let rowFlip = 0;
        for (let j = 8; j < ny - 6; j += step) {
          for (let i = 9 + (rowFlip++ % 2) * 7; i < nx - 10; i += step) {
            const k = j * nx + i;
            if (solid[k]) continue;
            const u = ux[k], v = uy[k];
            const m = Math.hypot(u, v);
            const rel = m / U;
            if (rel < 0.06) continue;
            const lenG = Math.min(9.5, rel * 7.2);
            const x0 = (i - u / (m || 1) * lenG * 0.5) * sc, y0 = (j - v / (m || 1) * lenG * 0.5) * sc;
            const x1 = (i + u / (m || 1) * lenG * 0.5) * sc, y1 = (j + v / (m || 1) * lenG * 0.5) * sc;
            this.drawArrow(ctx, x0, y0, x1, y1, 3.6, 1.15);
          }
        }
      } else { // pressure gradient arrows (high -> low pressure, i.e. pressure force on fluid)
        ctx.strokeStyle = 'rgba(255,190,96,0.88)';
        ctx.shadowColor = 'rgba(255,160,50,0.55)';
        ctx.shadowBlur = 4;
        for (let j = 9; j < ny - 8; j += step) {
          for (let i = 9; i < nx - 9; i += step) {
            const k = j * nx + i;
            if (solid[k] || solid[k + 1] || solid[k - 1] || solid[k + nx] || solid[k - nx]) continue;
            const gx = (rho[k + 1] - rho[k - 1]) * 0.5;
            const gy = (rho[k + nx] - rho[k - nx]) * 0.5;
            const mag = Math.hypot(gx, gy);
            const rel = mag / 0.0021;
            if (rel < 0.13) continue;
            const lenG = Math.min(8.5, rel * 6.5);
            const dx = -gx / mag, dy = -gy / mag;
            this.drawArrow(ctx, i * sc - dx * lenG * 0.5 * sc, j * sc - dy * lenG * 0.5 * sc,
              i * sc + dx * lenG * 0.5 * sc, j * sc + dy * lenG * 0.5 * sc, 3.4, 1.2);
          }
        }
      }
      ctx.restore();
    }

    drawRulers(smokeMode) {
      const ctx = this.ctx, sc = this.scale, w = this.w, h = this.h;
      ctx.save();
      const tickCol = smokeMode ? 'rgba(150,215,255,0.42)' : 'rgba(160,196,228,0.42)';
      const labelCol = smokeMode ? 'rgba(165,220,255,0.62)' : 'rgba(165,196,226,0.62)';
      ctx.strokeStyle = tickCol;
      ctx.fillStyle = labelCol;
      ctx.lineWidth = 1;
      ctx.font = '9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textBaseline = 'middle';
      // top horizontal ruler
      ctx.beginPath();
      for (let i = 0; i <= NX; i += 10) {
        const x = Math.round(i * sc) + 0.5;
        const long = i % 40 === 0;
        ctx.moveTo(x, 0); ctx.lineTo(x, long ? 8 : 4.5);
      }
      ctx.stroke();
      ctx.textAlign = 'left';
      for (let i = 40; i <= NX; i += 40) {
        ctx.fillText(String(i), i * sc + 3, 11);
      }
      // left vertical ruler
      ctx.beginPath();
      for (let j = 0; j <= NY; j += 10) {
        const y = Math.round(j * sc) + 0.5;
        const long = j % 20 === 0;
        ctx.moveTo(0, y); ctx.lineTo(long ? 8 : 4.5, y);
      }
      ctx.stroke();
      for (let j = 20; j < NY; j += 20) {
        ctx.fillText(String(j), 11, j * sc + 1);
      }
      // inflow chevrons along the left edge (middle of the tunnel)
      ctx.strokeStyle = smokeMode ? 'rgba(120,225,255,0.75)' : 'rgba(120,220,255,0.6)';
      ctx.lineWidth = 1.5;
      ctx.shadowColor = 'rgba(70,200,255,0.6)';
      ctx.shadowBlur = 6;
      for (let q = 0; q < 3; q++) {
        const x = 8 + q * 7, yc = h * 0.5;
        ctx.beginPath();
        ctx.moveTo(x, yc - 7); ctx.lineTo(x + 6, yc); ctx.lineTo(x, yc + 7);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawCursor(state) {
      const ctx = this.ctx, sc = this.scale, hov = state.hover;
      ctx.save();
      const x = hov.gx * sc, y = hov.gy * sc;
      if (state.tool === 'draw' || state.tool === 'erase') {
        const r = state.brush * sc;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = state.tool === 'draw' ? 'rgba(255,186,80,0.10)' : 'rgba(255,90,90,0.10)';
        ctx.fill();
        ctx.lineWidth = 1.3;
        ctx.strokeStyle = state.tool === 'draw' ? 'rgba(255,196,96,0.95)' : 'rgba(255,110,110,0.95)';
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - 5, y); ctx.lineTo(x + 5, y);
        ctx.moveTo(x, y - 5); ctx.lineTo(x, y + 5);
        ctx.stroke();
      } else if (state.tool === 'smoke') {
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(140,245,255,0.95)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(140,245,255,0.95)';
        ctx.fill();
      }
      ctx.restore();
    }

    /** Master draw: reads the live app object (solver, geom, state, smoke). */
    draw(app) {
      const st = app.state;
      const ctx = this.ctx, w = this.w, h = this.h, sc = this.scale;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const smokeMode = st.field === 'smoke';
      if (smokeMode) {
        const grd = ctx.createRadialGradient(w * 0.42, h * 0.5, 30, w * 0.46, h * 0.5, w * 0.72);
        grd.addColorStop(0, '#07121b');
        grd.addColorStop(0.6, '#030a11');
        grd.addColorStop(1, '#010306');
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, w, h);
      } else {
        this.renderField(st.field);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(this.off, 0, 0, NX, NY, 0, 0, w, h);
      }
      if (smokeMode && app.smoke) app.smoke.render(ctx, sc);
      this.drawSolid(app.geom, smokeMode);
      if (st.vectors !== 'none') this.drawVectors(st.vectors, smokeMode);
      this.drawRulers(smokeMode);
      if (st.hover.on) this.drawCursor(st);
      // inner frame line
      ctx.strokeStyle = smokeMode ? 'rgba(90,170,220,0.35)' : 'rgba(90,150,200,0.30)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
    }
  }

  AT.Render = { FieldRenderer, SmokeSystem, LUT_VORT, LUT_SPEED, LUT_PRESS, SMOKE_HUES };
})(typeof window !== 'undefined' ? window : globalThis);