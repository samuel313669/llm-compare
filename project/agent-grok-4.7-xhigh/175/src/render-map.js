(function (root) {
  const TS = (root.TectonicSim = root.TectonicSim || {});
  const M = TS.math;
  const G = TS.geo;

  function fitCanvas(canvas) {
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width * dpr));
    const h = Math.max(180, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return { w, h, dpr };
  }

  function drawPolyOnce(ctx, poly, w, h, fill, stroke) {
    if (!poly.length) return;
    ctx.beginPath();
    for (let i = 0; i < poly.length; i++) {
      const p = G.project(poly[i][0], poly[i][1], w, h);
      if (i === 0) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  function drawPoly(ctx, poly, w, h, fill, stroke) {
    drawPolyOnce(ctx, poly, w, h, fill, stroke);
    const lons = poly.map((p) => p[0]);
    if (Math.max.apply(null, lons) > 180) {
      drawPolyOnce(ctx, poly.map((p) => [p[0] - 360, p[1]]), w, h, fill, stroke);
    }
    if (Math.min.apply(null, lons) < -180) {
      drawPolyOnce(ctx, poly.map((p) => [p[0] + 360, p[1]]), w, h, fill, stroke);
    }
  }

  function depthColor(depth) {
    const t = M.clamp(depth / 600, 0, 1);
    const r = Math.round(M.lerp(255, 90, t));
    const g = Math.round(M.lerp(210, 70, t));
    const b = Math.round(M.lerp(120, 210, t));
    return `rgb(${r},${g},${b})`;
  }

  function renderMap(canvas, sim) {
    const { w, h } = fitCanvas(canvas);
    const ctx = canvas.getContext('2d');
    const age = sim.ageMa;
    const lands = sim.lands;
    const bounds = sim.boundaries;

    const ocean = ctx.createLinearGradient(0, 0, 0, h);
    ocean.addColorStop(0, '#0b1a33');
    ocean.addColorStop(0.45, '#10284c');
    ocean.addColorStop(1, '#07101f');
    ctx.fillStyle = ocean;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.globalAlpha = 0.18;
    for (let i = 0; i < 70; i++) {
      const x = ((i * 97) % w);
      const y = ((i * 53) % h);
      ctx.fillStyle = i % 3 ? '#1d3f73' : '#16325c';
      ctx.beginPath();
      ctx.ellipse(x, y, 40 + (i % 7) * 8, 16, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(122,162,224,0.12)';
    ctx.lineWidth = 1;
    for (let lon = -180; lon <= 180; lon += 30) {
      const x = ((lon + 180) / 360) * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let lat = -60; lat <= 60; lat += 30) {
      const y = ((90 - lat) / 180) * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (sim.layers.geomag) {
      const ridge = bounds.find((b) => b.id === 'mar');
      if (ridge) {
        for (let s = 1; s <= 10; s++) {
          const pol = TS.boundary.polarityAt(s * 0.35 + sim.boundary.magAge, sim.geomag);
          ctx.strokeStyle = pol > 0 ? 'rgba(232,160,74,0.28)' : 'rgba(40,70,120,0.45)';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ridge.line.forEach((pt, i) => {
            const p = G.project(pt[0] - s * 1.15, pt[1], w, h);
            if (i === 0) ctx.moveTo(p[0], p[1]);
            else ctx.lineTo(p[0], p[1]);
          });
          ctx.stroke();
          ctx.beginPath();
          ridge.line.forEach((pt, i) => {
            const p = G.project(pt[0] + s * 1.15, pt[1], w, h);
            if (i === 0) ctx.moveTo(p[0], p[1]);
            else ctx.lineTo(p[0], p[1]);
          });
          ctx.stroke();
        }
      }
    }

    if (sim.layers.heatflow) {
      ctx.save();
      ctx.globalAlpha = 0.16;
      for (const b of bounds) {
        if (b.type !== 'divergent') continue;
        ctx.strokeStyle = '#ff7a32';
        ctx.lineWidth = 18;
        ctx.beginPath();
        b.line.forEach((pt, i) => {
          const p = G.project(pt[0], pt[1], w, h);
          if (i === 0) ctx.moveTo(p[0], p[1]);
          else ctx.lineTo(p[0], p[1]);
        });
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const L of lands) {
      const shade = ctx.createLinearGradient(0, 0, 0, h);
      shade.addColorStop(0, '#e0c48a');
      shade.addColorStop(1, L.color);
      if (L.id === 'an') {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 3) {
          const lon = (x / w) * 360 - 180;
          const lat = G.antarcticaCoastLat(L.centroid[1], lon);
          const p = G.project(lon, lat, w, h);
          ctx.lineTo(p[0], p[1]);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = shade;
        ctx.fill();
        ctx.strokeStyle = 'rgba(40,24,12,0.45)';
        ctx.stroke();
      } else {
        drawPoly(ctx, L.poly, w, h, shade, 'rgba(40,24,12,0.55)');
      }
      const cLon = ((L.centroid[0] + 180) % 360 + 360) % 360 - 180;
      const c = G.project(cLon, L.id === 'an' ? Math.min(-62, L.centroid[1] + 6) : L.centroid[1], w, h);
      ctx.fillStyle = 'rgba(28,16,8,0.78)';
      ctx.font = `${Math.max(11, w / 78)}px sans-serif`;
      ctx.fillText(L.name.replace('板块', ''), c[0] - 18, c[1]);
    }

    for (const b of bounds) {
      ctx.beginPath();
      b.line.forEach((pt, i) => {
        const p = G.project(pt[0], pt[1], w, h);
        if (i === 0) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      });
      if (b.type === 'convergent') {
        ctx.strokeStyle = '#e07050';
        ctx.lineWidth = 3.2;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(27,61,115,0.9)';
        ctx.lineWidth = 7;
        ctx.globalAlpha = 0.35;
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (b.type === 'divergent') {
        ctx.strokeStyle = '#e8a04a';
        ctx.lineWidth = 2.8;
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#7aa2e0';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([7, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    if (sim.layers.vectors) {
      for (const v of sim.vectors) {
        const a = G.project(v.lon, v.lat, w, h);
        const b = G.project(v.lon + v.dLon * 2.4, v.lat + v.dLat * 2.4, w, h);
        ctx.strokeStyle = 'rgba(255,208,138,0.9)';
        ctx.fillStyle = 'rgba(255,208,138,0.9)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        ctx.beginPath();
        ctx.moveTo(b[0], b[1]);
        ctx.lineTo(b[0] - 8 * Math.cos(ang - 0.4), b[1] - 8 * Math.sin(ang - 0.4));
        ctx.lineTo(b[0] - 8 * Math.cos(ang + 0.4), b[1] - 8 * Math.sin(ang + 0.4));
        ctx.closePath();
        ctx.fill();
      }
    }

    const chain = G.hawaiiChain(age);
    for (const isl of chain) {
      const p = G.project(isl.lon, isl.lat, w, h);
      ctx.fillStyle = `rgba(125,206,160,${0.35 + isl.r * 0.12})`;
      ctx.beginPath();
      ctx.arc(p[0], p[1], isl.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const hs of G.HOTSPOTS) {
      const p = G.project(hs.lon, hs.lat, w, h);
      ctx.fillStyle = '#ff7a32';
      ctx.beginPath();
      ctx.arc(p[0], p[1], 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,122,50,0.5)';
      ctx.beginPath();
      ctx.arc(p[0], p[1], 8 + Math.sin(sim.wallTime * 3) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (sim.layers.quakes) {
      for (const q of sim.quakes) {
        const p = G.project(q.lon, q.lat, w, h);
        ctx.fillStyle = depthColor(q.depth);
        ctx.beginPath();
        ctx.arc(p[0], p[1], 2.1 + q.mag * 0.18, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (sim.focus) {
      ctx.fillStyle = 'rgba(255,192,120,0.92)';
      ctx.font = `${Math.max(12, w / 70)}px sans-serif`;
      ctx.fillText('焦点 · ' + sim.focus.label, 14, 22);
    }

    ctx.fillStyle = 'rgba(243,230,212,0.7)';
    ctx.font = `${Math.max(11, w / 86)}px sans-serif`;
    ctx.fillText(age.toFixed(1) + ' Ma', w - 78, 22);

    const vg = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.2, w * 0.5, h * 0.5, h * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  TS.renderMap = { renderMap, fitCanvas };
})(globalThis);
