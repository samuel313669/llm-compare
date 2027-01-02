(() => {
  'use strict';
  const Eng = window.__EpiEngine;

  function fitCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(2, Math.floor(rect.width * dpr));
    const h = Math.max(2, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: rect.width, h: rect.height, dpr };
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function worldToScreen(x, y, view) {
    return {
      x: view.ox + x * view.sx,
      y: view.oy + y * view.sy
    };
  }

  function cityView(w, h) {
    const pad = 10;
    const sx = (w - pad * 2) / Eng.WORLD_W;
    const sy = (h - pad * 2) / Eng.WORLD_H;
    const s = Math.min(sx, sy);
    return {
      sx: s, sy: s,
      ox: (w - Eng.WORLD_W * s) / 2,
      oy: (h - Eng.WORLD_H * s) / 2
    };
  }

  function drawCity(canvas) {
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a1524');
    g.addColorStop(1, '#08111c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const view = cityView(w, h);
    ctx.save();
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.sx, view.sy);

    ctx.strokeStyle = 'rgba(70, 110, 150, 0.10)';
    ctx.lineWidth = 1 / view.sx;
    for (let x = 40; x < Eng.WORLD_W; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, Eng.WORLD_H); ctx.stroke();
    }
    for (let y = 40; y < Eng.WORLD_H; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(Eng.WORLD_W, y); ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(90, 140, 180, 0.28)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    const roads = [
      [148, 132, 492, 352], [430, 108, 492, 352], [820, 128, 492, 352],
      [150, 590, 492, 352], [430, 612, 492, 352], [812, 600, 492, 352],
      [268, 292, 492, 352], [690, 478, 492, 352], [748, 286, 492, 352],
      [268, 478, 492, 352], [868, 430, 748, 286], [868, 430, 812, 600]
    ];
    for (const r of roads) {
      ctx.beginPath();
      ctx.moveTo(r[0], r[1]);
      ctx.lineTo(r[2], r[3]);
      ctx.stroke();
    }

    for (const d of Eng.DISTRICTS) {
      roundRect(ctx, d.x - d.rx, d.y - d.ry, d.rx * 2, d.ry * 2, 16);
      ctx.fillStyle = d.color;
      ctx.globalAlpha = 0.92;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = d.type === 'hospital' ? 'rgba(176,108,255,0.55)' : 'rgba(120,170,210,0.28)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      if (Eng.showLabels) {
        ctx.fillStyle = 'rgba(220, 232, 246, 0.86)';
        ctx.font = '13px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(d.name, d.x, d.y - d.ry - 8);
      }
    }

    const hos = Eng.DISTRICTS[Eng.HOSP_ID];
    const overflow = Eng.agents.some((a) => a.state === Eng.H && a.overflow);
    if (overflow) {
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 5]);
      roundRect(ctx, hos.x - hos.rx - 6, hos.y - hos.ry - 6, hos.rx * 2 + 12, hos.ry * 2 + 12, 18);
      ctx.stroke();
      ctx.restore();
    }
    const cols = 8;
    Eng.beds.forEach((bed, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const bx = hos.x - 56 + col * 16;
      const by = hos.y - 28 + row * 14;
      ctx.fillStyle = bed.occ ? '#b06cff' : '#1d314c';
      ctx.fillRect(bx - 5, by - 4, 10, 8);
      ctx.strokeStyle = bed.occ ? '#e9d5ff' : '#2c4668';
      ctx.strokeRect(bx - 5, by - 4, 10, 8);
    });

    if (Eng.showTrails) {
      ctx.lineWidth = 1;
      for (const a of Eng.agents) {
        if (a.trail.length < 2) continue;
        ctx.strokeStyle = Eng.STATE_COLORS[a.state] + '66';
        ctx.beginPath();
        ctx.moveTo(a.trail[0].x, a.trail[0].y);
        for (let i = 1; i < a.trail.length; i++) ctx.lineTo(a.trail[i].x, a.trail[i].y);
        ctx.stroke();
      }
    }

    if (Eng.showWaves) {
      const t = performance.now() / 1000;
      for (const a of Eng.agents) {
        if (a.state !== Eng.I) continue;
        const pulse = 10 + (Math.sin(t * 3 + a.id) * 0.5 + 0.5) * 10;
        ctx.beginPath();
        ctx.arc(a.x, a.y, pulse, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(239, 83, 80, 0.28)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    for (const f of Eng.flashes) {
      ctx.strokeStyle = `rgba(255, 214, 102, ${clamp01(f.life)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(f.x1, f.y1);
      ctx.lineTo(f.x2, f.y2);
      ctx.stroke();
    }

    for (const a of Eng.agents) {
      if (a.state === Eng.D) {
        ctx.strokeStyle = '#6b7c93';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(a.x - 3, a.y - 3); ctx.lineTo(a.x + 3, a.y + 3);
        ctx.moveTo(a.x + 3, a.y - 3); ctx.lineTo(a.x - 3, a.y + 3);
        ctx.stroke();
        continue;
      }
      ctx.beginPath();
      ctx.fillStyle = Eng.STATE_COLORS[a.state];
      if (a.state === Eng.H) {
        ctx.rect(a.x - 3.1, a.y - 3.1, 6.2, 6.2);
      } else {
        ctx.arc(a.x, a.y, a.state === Eng.I ? 3.3 : 2.6, 0, Math.PI * 2);
      }
      ctx.fill();
      if (a.quarantined) {
        ctx.strokeStyle = 'rgba(245, 197, 66, 0.9)';
        ctx.lineWidth = 1;
        ctx.strokeRect(a.x - 5, a.y - 5, 10, 10);
      }
      if (a.id === Eng.selectedId) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(a.x, a.y, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.restore();
    canvas._view = view;
  }

  function clamp01(v) { return Math.max(0, Math.min(1, v)); }

  function chartPad() {
    return { l: 34, r: 10, t: 10, b: 18 };
  }

  function drawAxes(ctx, w, h, pad, yMax, yLabel) {
    ctx.strokeStyle = 'rgba(90,120,160,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t);
    ctx.lineTo(pad.l, h - pad.b);
    ctx.lineTo(w - pad.r, h - pad.b);
    ctx.stroke();
    ctx.fillStyle = '#7d91b0';
    ctx.font = '10px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(yMax)), pad.l - 4, pad.t + 8);
    ctx.fillText('0', pad.l - 4, h - pad.b);
    ctx.textAlign = 'left';
    ctx.fillText(yLabel || '', pad.l + 4, pad.t + 8);
    const dayMax = Math.max(8, Eng.day, Eng.ghost ? Eng.ghost.day : 0);
    ctx.textAlign = 'center';
    ctx.fillText('0', pad.l, h - 5);
    ctx.fillText(dayMax.toFixed(0) + 'd', w - pad.r, h - 5);
    return dayMax;
  }

  function xOf(day, dayMax, w, pad) {
    return pad.l + (day / Math.max(dayMax, 0.001)) * (w - pad.l - pad.r);
  }
  function yOf(v, yMax, h, pad) {
    return (h - pad.b) - (v / Math.max(yMax, 0.001)) * (h - pad.t - pad.b);
  }

  function drawStack(canvas) {
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0d1726';
    ctx.fillRect(0, 0, w, h);
    const pad = chartPad();
    const hist = Eng.history;
    const yMax = Eng.N;
    const dayMax = drawAxes(ctx, w, h, pad, yMax, '');
    if (hist.length < 2) return;
    const keys = [
      ['D', '#6b7c93'],
      ['R', '#2dd4a0'],
      ['H', '#b06cff'],
      ['I', '#ef5350'],
      ['E', '#f0b429'],
      ['S', '#6aa8f0']
    ];
    const acc = hist.map(() => 0);
    for (const [key, color] of keys) {
      ctx.beginPath();
      hist.forEach((p, i) => {
        const x = xOf(p.day, dayMax, w, pad);
        const y = yOf(acc[i] + p[key], yMax, h, pad);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      for (let i = hist.length - 1; i >= 0; i--) {
        const x = xOf(hist[i].day, dayMax, w, pad);
        const y = yOf(acc[i], yMax, h, pad);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = color + 'cc';
      ctx.fill();
      hist.forEach((p, i) => { acc[i] += p[key]; });
    }
    if (Eng.ghostLocked && Eng.ghost) {
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(148,163,184,0.85)';
      ctx.beginPath();
      Eng.ghost.history.forEach((p, i) => {
        const infected = Eng.N - p.S;
        const x = xOf(p.day, dayMax, w, pad);
        const y = yOf(infected, yMax, h, pad);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function seriesPath(ctx, hist, getter, dayMax, yMax, w, h, pad) {
    ctx.beginPath();
    hist.forEach((p, i) => {
      const x = xOf(p.day, dayMax, w, pad);
      const y = yOf(getter(p), yMax, h, pad);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
  }

  function drawDual(canvas) {
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0d1726';
    ctx.fillRect(0, 0, w, h);
    const pad = chartPad();
    const abmPeak = Math.max(...Eng.history.map((p) => p.I + p.H), 8);
    const odePeak = Math.max(...Eng.odeHistory.map((p) => p.I + p.H), 8);
    const yMax = Math.max(28, abmPeak * 1.18, odePeak * 1.18, Eng.icuCap() * 1.55);
    const dayMax = drawAxes(ctx, w, h, pad, yMax, '');
    const cap = Eng.icuCap();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = 'rgba(176,108,255,0.9)';
    ctx.beginPath();
    ctx.moveTo(pad.l, yOf(cap, yMax, h, pad));
    ctx.lineTo(w - pad.r, yOf(cap, yMax, h, pad));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#c4b5fd';
    ctx.font = '10px sans-serif';
    ctx.fillText('ICU上限 ' + cap, pad.l + 6, yOf(cap, yMax, h, pad) - 3);

    if (Eng.history.length > 1) {
      seriesPath(ctx, Eng.history, (p) => p.I + p.H, dayMax, yMax, w, h, pad);
      ctx.lineTo(xOf(Eng.history[Eng.history.length - 1].day, dayMax, w, pad), h - pad.b);
      ctx.lineTo(xOf(Eng.history[0].day, dayMax, w, pad), h - pad.b);
      ctx.closePath();
      ctx.fillStyle = 'rgba(239, 83, 80, 0.16)';
      ctx.fill();
      seriesPath(ctx, Eng.history, (p) => p.I + p.H, dayMax, yMax, w, h, pad);
      ctx.strokeStyle = '#ef5350';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      seriesPath(ctx, Eng.history, (p) => p.H, dayMax, yMax, w, h, pad);
      ctx.strokeStyle = '#b06cff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    if (Eng.odeHistory.length > 1) {
      ctx.setLineDash([4, 3]);
      seriesPath(ctx, Eng.odeHistory, (p) => p.I + p.H, dayMax, yMax, w, h, pad);
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (Eng.ghostLocked && Eng.ghost) {
      ctx.setLineDash([2, 3]);
      seriesPath(ctx, Eng.ghost.history, (p) => p.I + p.H, dayMax, yMax, w, h, pad);
      ctx.strokeStyle = 'rgba(148,163,184,0.9)';
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = '#a8bad4';
    ctx.font = '10px sans-serif';
    ctx.fillText('ABM I+H', pad.l + 6, pad.t + 10);
    ctx.fillText('ODE 虚线', pad.l + 58, pad.t + 10);
  }

  function drawRt(canvas) {
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0d1726';
    ctx.fillRect(0, 0, w, h);
    const pad = chartPad();
    const yMax = 3.4;
    const dayMax = drawAxes(ctx, w, h, pad, yMax, '');
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.95)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(pad.l, yOf(1, yMax, h, pad));
    ctx.lineTo(w - pad.r, yOf(1, yMax, h, pad));
    ctx.stroke();
    ctx.fillStyle = '#fda4af';
    ctx.font = '10px sans-serif';
    ctx.fillText('Rt = 1.0 临界', pad.l + 6, yOf(1, yMax, h, pad) - 3);
    if (Eng.rtHistory.length > 1) {
      const smooth = Eng.rtHistory.map((p, i, arr) => {
        const a = arr[Math.max(0, i - 2)].rt;
        const b = arr[Math.max(0, i - 1)].rt;
        const c = p.rt;
        const d = arr[Math.min(arr.length - 1, i + 1)].rt;
        return { day: p.day, rt: (a + b + c + d) / 4 };
      });
      seriesPath(ctx, smooth, (p) => p.rt, dayMax, yMax, w, h, pad);
      ctx.strokeStyle = '#f5c542';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    if (Eng.ghostLocked && Eng.ghost) {
      ctx.setLineDash([3, 3]);
      seriesPath(ctx, Eng.ghost.history, (p) => p.rt, dayMax, yMax, w, h, pad);
      ctx.strokeStyle = 'rgba(148,163,184,0.9)';
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function radarScores(metrics) {
    if (!metrics) return [0.2, 0.2, 0.2, 0.2, 0.2];
    const peak = 1 - clamp01(metrics.peakI / (Eng.N * 0.45));
    const deaths = 1 - clamp01(metrics.deaths / 80);
    const icu = 1 - clamp01((metrics.icuPeak || 0) / Math.max(Eng.icuCap() * 1.4, 1));
    const eco = clamp01(metrics.economy / 100);
    const time = 1 - clamp01((metrics.day || 0) / 90);
    return [peak, deaths, icu, eco, time];
  }

  function drawRadar(canvas, compact) {
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = compact ? '#10192b' : '#0b1422';
    ctx.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2 + 4;
    const R = Math.min(w, h) * (compact ? 0.34 : 0.36);
    const labels = ['压峰', '减亡', '医疗', '经济', '历时'];
    ctx.strokeStyle = 'rgba(90,120,160,0.4)';
    for (let ring = 1; ring <= 4; ring++) {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const ang = -Math.PI / 2 + i * Math.PI * 2 / 5;
        const x = cx + Math.cos(ang) * R * ring / 4;
        const y = cy + Math.sin(ang) * R * ring / 4;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }
    function poly(scores, stroke, fill) {
      ctx.beginPath();
      scores.forEach((s, i) => {
        const ang = -Math.PI / 2 + i * Math.PI * 2 / 5;
        const x = cx + Math.cos(ang) * R * s;
        const y = cy + Math.sin(ang) * R * s;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6;
      ctx.fill();
      ctx.stroke();
    }
    if (Eng.ghostLocked && Eng.ghost) {
      poly(radarScores(Eng.ghost.metrics), '#94a3b8', 'rgba(148,163,184,0.18)');
    }
    poly(radarScores(Eng.metricsNow()), '#3ec6e0', 'rgba(62,198,224,0.22)');
    ctx.fillStyle = '#a8bad4';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    labels.forEach((lb, i) => {
      const ang = -Math.PI / 2 + i * Math.PI * 2 / 5;
      ctx.fillText(lb, cx + Math.cos(ang) * (R + 12), cy + Math.sin(ang) * (R + 12));
    });
  }

  function pickAgent(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const view = canvas._view || cityView(rect.width, rect.height);
    const x = (clientX - rect.left - view.ox) / view.sx;
    const y = (clientY - rect.top - view.oy) / view.sy;
    let best = -1, bestD = 12 * 12;
    for (const a of Eng.agents) {
      const d = (a.x - x) ** 2 + (a.y - y) ** 2;
      if (d < bestD) { bestD = d; best = a.id; }
    }
    return best;
  }

  window.__EpiRender = {
    fitCanvas, drawCity, drawStack, drawDual, drawRt, drawRadar, pickAgent, worldToScreen
  };
})();
