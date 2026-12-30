(function () {
  "use strict";
  const { clamp, fmtN } = window.BM;
  const { MUSCLES } = window.BMAnthro;
  const { muscleColor } = window.BMRender;

  const SCOPE_LEN = 360;

  function ensureBars(root) {
    if (!root || root.childElementCount) return;
    MUSCLES.forEach(function (m) {
      const row = document.createElement("div");
      row.className = "muscle-row";
      row.dataset.muscle = m.id;
      row.innerHTML =
        '<span class="muscle-name">' + m.name + "</span>" +
        '<span class="muscle-track"><span class="muscle-fill"></span></span>' +
        '<span class="muscle-pct mono">0%</span>';
      root.appendChild(row);
    });
  }

  function updateMuscleBars(root, muscles) {
    ensureBars(root);
    if (!root || !muscles) return;
    MUSCLES.forEach(function (m) {
      const row = root.querySelector('[data-muscle="' + m.id + '"]');
      if (!row) return;
      const pct = clamp(muscles[m.id] || 0, 0, 100);
      row.querySelector(".muscle-fill").style.width = pct.toFixed(1) + "%";
      row.querySelector(".muscle-fill").style.background = muscleColor(pct, 1);
      row.querySelector(".muscle-pct").textContent = fmtN(pct, 0) + "%";
    });
  }

  function updateMetrics(dl, dyn) {
    if (!dl || !dyn) return;
    const rows = [
      ["GRF 垂直", fmtN(dyn.grf.y, 0) + " N"],
      ["GRF / BW", fmtN(dyn.grf.bw, 2) + " ×BW"],
      ["髋力矩", fmtN(dyn.torques.hip, 1) + " N·m"],
      ["膝力矩", fmtN(dyn.torques.knee, 1) + " N·m"],
      ["踝力矩", fmtN(dyn.torques.ankle, 1) + " N·m"],
      ["髋力臂 r", fmtN(dyn.momentArms.hip * 100, 1) + " cm"],
      ["膝力臂 r", fmtN(dyn.momentArms.knee * 100, 1) + " cm"],
      ["L5/S1 压缩", fmtN(dyn.lumbar.compression, 0) + " N"],
      ["L5/S1 剪切", fmtN(dyn.lumbar.shear, 0) + " N"],
      ["竖脊肌张力", fmtN(dyn.lumbar.erector, 0) + " N"],
    ];
    dl.innerHTML = rows.map(function (r) {
      return "<dt>" + r[0] + "</dt><dd>" + r[1] + "</dd>";
    }).join("");
  }

  function pushHistory(state, dyn) {
    if (!state.history) state.history = [];
    state.history.push({
      phase: state.phase,
      hip: dyn.torques.hip,
      knee: dyn.torques.knee,
      lumbar: dyn.lumbar.compression,
    });
    if (state.history.length > SCOPE_LEN) state.history.shift();
  }

  function drawScope(canvas, state, dyn) {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = canvas.clientWidth || 240;
    const ch = canvas.clientHeight || 140;
    canvas.width = Math.floor(cw * dpr);
    canvas.height = Math.floor(ch * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#121820";
    ctx.fillRect(0, 0, cw, ch);

    const hist = state.history || [];
    ctx.strokeStyle = "#2a3848";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = 16 + ((ch - 28) * i) / 4;
      ctx.beginPath();
      ctx.moveTo(28, y);
      ctx.lineTo(cw - 8, y);
      ctx.stroke();
    }

    if (hist.length < 2) {
      ctx.fillStyle = "#7a8d9e";
      ctx.font = "12px Segoe UI, sans-serif";
      ctx.fillText("采集周期波形…", 12, 24);
      return;
    }

    const maxT = Math.max.apply(null, hist.map(function (p) {
      return Math.max(Math.abs(p.hip), Math.abs(p.knee), 40);
    }));
    const maxL = Math.max.apply(null, hist.map(function (p) { return p.lumbar; }).concat([2000]));

    function series(key, max, color, yScale) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      hist.forEach(function (p, i) {
        const x = 28 + ((cw - 40) * i) / (hist.length - 1);
        const y = ch - 14 - ((ch - 30) * (p[key] / max)) * (yScale || 1);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    series("hip", maxT, "#f4a934");
    series("knee", maxT, "#7aa2ff");
    series("lumbar", maxL, "#ef5f5f");

    const xNow = 28 + ((cw - 40) * (hist.length - 1)) / Math.max(hist.length - 1, 1);
    ctx.strokeStyle = "rgba(61,214,198,0.85)";
    ctx.beginPath();
    ctx.moveTo(xNow, 10);
    ctx.lineTo(xNow, ch - 8);
    ctx.stroke();

    ctx.fillStyle = "#9fb0c0";
    ctx.font = "10px Segoe UI, sans-serif";
    ctx.fillText("髋", 6, 18);
    ctx.fillStyle = "#f4a934";
    ctx.fillRect(18, 12, 8, 3);
    ctx.fillStyle = "#7aa2ff";
    ctx.fillRect(18, 22, 8, 3);
    ctx.fillStyle = "#ef5f5f";
    ctx.fillRect(18, 32, 8, 3);
    ctx.fillStyle = "#9fb0c0";
    ctx.fillText("L5/S1 " + fmtN(dyn.lumbar.compression, 0) + " N", 32, ch - 4);
  }

  window.BMCharts = {
    ensureBars: ensureBars,
    updateMuscleBars: updateMuscleBars,
    updateMetrics: updateMetrics,
    pushHistory: pushHistory,
    drawScope: drawScope,
  };
})();
