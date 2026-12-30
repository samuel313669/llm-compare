(function (root) {
  const TS = (root.TectonicSim = root.TectonicSim || {});

  function renderSeismo(canvas, sim) {
    const fit = TS.renderMap.fitCanvas(canvas);
    const w = fit.w;
    const h = fit.h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0b0908';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#14100d';
    ctx.fillRect(0, 0, 54, h);
    const labels = [
      { k: 'z', name: '垂直 Z', y: h * 0.2, col: '#e8a04a' },
      { k: 'e', name: '东西 E', y: h * 0.5, col: '#7aa2e0' },
      { k: 'n', name: '南北 N', y: h * 0.8, col: '#7dcea0' },
    ];

    ctx.strokeStyle = 'rgba(90,67,50,0.55)';
    for (let x = 54; x < w; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    for (const ch of labels) {
      ctx.fillStyle = ch.col;
      ctx.font = `${Math.max(11, w / 90)}px sans-serif`;
      ctx.fillText(ch.name, 8, ch.y + 4);
      const data = sim.seismo.traces[ch.k];
      ctx.strokeStyle = ch.col;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const n = data.length;
      for (let i = 0; i < n; i++) {
        const x = 58 + (i / Math.max(1, sim.seismo.maxSamples - 1)) * (w - 70);
        const y = ch.y - data[i] * h * 0.22;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(243,230,212,0.12)';
      ctx.beginPath();
      ctx.moveTo(58, ch.y);
      ctx.lineTo(w - 8, ch.y);
      ctx.stroke();
    }

    const last = sim.seismo.last;
    if (last) {
      ctx.fillStyle = 'rgba(243,230,212,0.8)';
      const sp = last.sp != null ? last.sp.toFixed(2) + ' s' : '—';
      const epi = last.epiKm != null ? last.epiKm.toFixed(0) + ' km' : '—';
      ctx.fillText(
        'Mw ' + last.mw.toFixed(2) + '   ML ' + last.ml.toFixed(2) + '   S-P ' + sp + '   震中距 ' + epi,
        64,
        16,
      );
    }
  }

  TS.renderSeismo = { renderSeismo };
})(globalThis);
