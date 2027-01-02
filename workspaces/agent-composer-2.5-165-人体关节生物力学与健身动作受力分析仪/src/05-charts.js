(function () {
  "use strict";
  const { clamp, fmtN } = window.BM;
  const { MUSCLES } = window.BMAnthro;
  const { muscleColor } = window.BMRender;

  const SCOPE_LEN = 320;

  function ensureHistory(state) {
    if (!state.history) state.history = [];
    if (state.history.length > SCOPE_LEN) state.history.shift();
  }

  function pushHistory(state, dyn) {
    ensureHistory(state);
    state.history.push({
      phase: state.phase,
      hip: dyn.torques.hip,
      knee: dyn.torques.knee,
      lumbar: dyn.lumbar.compression,
    });
  }

  function drawScope(canvas, state, dyn) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = (canvas.width = canvas.clientWidth * devicePixelRatio);
    const h = (canvas.height = canvas.clientHeight * devicePixelRatio);
    ctx.scale(devicePixelRatio, devicePixelRatio);
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    ctx.clearRect(0, 0, cw, ch);

    ctx.fillStyle = "#12161c";
    ctx.fillRect(0, 0, cw, ch);

    const hist = state.history || [];
    if (hist.length < 2) {
      ctx.fillStyle = "#7a8d9e";
      ctx.font = "12px sans-serif";
      ctx.fillText("采集周期波形…", 12, 24);
      return;
    }

    const maxT = Math.max(...hist.map((p) => Math.max(Math.abs(p.hip), Math.abs(p.knee))), 80);
    const maxL = Math.max(...hist.map((p) => p.lumbar), 3000);

    ctx.strokeStyle = "#2e3a48";
    for (let i = 0; i <= 4; i++) {
      const y = 20 + ((ch - 36) * i) / 4;
      ctx.beginPath();
      ctx.moveTo(36, y);
      ctx.lineTo(cw - 8, y);
      ctx.stroke();
    }

    function plot(key, color, scale, y0, y1) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const n = hist.length;
      for (let i = 0; i < n; i++) {
        const x = 36 + ((cw - 44) * i) / (SCOPE_LEN - 1);
        const v = hist[i][key];
        const t = clamp(v / scale, -1.2, 1.2);
        const y = lerp(y1, y0, (t + 1) / 2);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    function lerp(a, b, t) {
      return a + (b - a) * t;
    }

    plot("hip", "#38bdf8", maxT, 28, ch * 0.42);
    plot("knee", "#f4a934", maxT, 28, ch * 0.42);
    plot("lumbar", "#ef5f5f", maxL, ch * 0.48, ch - 14);

    const px = 36 + ((cw - 44) * clamp(state.phase, 0, 1));
    ctx.strokeStyle = "rgba(61,214,198,0.9)";
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(px, 8);
    ctx.lineTo(px, ch - 6);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = "10px ui-monospace";
    ctx.fillStyle = "#7a8d9e";
    ctx.fillText("髋/膝力矩", 6, 16);
    ctx.fillStyle = "#ef5f5f";
    ctx.fillText("L5/S1 压缩", 6, ch - 6);
  }

  function updateMuscleBars(container, muscles) {
    if (!container) return;
    const m = muscles || {};
    if (!container._built) {
      container.innerHTML = "";
      for (const spec of MUSCLES) {
        const row = document.createElement("div");
        row.className = "muscle-row";
        row.dataset.id = spec.id;
        row.innerHTML = `<span>${spec.name}</span><div class="bar-track"><div class="bar-fill"></div></div><span class="mono pct">0%</span>`;
        container.appendChild(row);
      }
      container._built = true;
    }
    for (const spec of MUSCLES) {
      const row = container.querySelector(`[data-id="${spec.id}"]`);
      if (!row) continue;
      const pct = clamp(m[spec.id] || 0, 0, 100);
      const fill = row.querySelector(".bar-fill");
      fill.style.width = pct + "%";
      fill.style.background = muscleColor(pct);
      row.querySelector(".pct").textContent = fmtN(pct, 0) + "%";
    }
  }

  function updateMetrics(dl, dyn) {
    if (!dl || !dyn) return;
    const rows = [
      ["GRF 垂直", `${fmtN(dyn.grf.y, 0)} N`],
      ["GRF / BW", `${fmtN(dyn.grf.bw, 2)}×`],
      ["髋力矩", `${fmtN(dyn.torques.hip, 1)} N·m`],
      ["膝力矩", `${fmtN(dyn.torques.knee, 1)} N·m`],
      ["L5/S1 压缩", `${fmtN(dyn.lumbar.compression, 0)} N`],
      ["L5/S1 剪切", `${fmtN(dyn.lumbar.shear, 0)} N`],
    ];
    dl.innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
  }

  window.BMCharts = { drawScope, updateMuscleBars, updateMetrics, pushHistory, SCOPE_LEN };
})();