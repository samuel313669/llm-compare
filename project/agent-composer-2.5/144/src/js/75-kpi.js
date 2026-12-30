(function (global) {
  "use strict";

  const TF = global.TopoFloodCore;

  TF.computeKPI = function (state) {
    const n2 = TF.N * TF.N;
    const cellKm2 = (TF.CELL_M * TF.CELL_M) / 1e6;
    let wet = 0;
    let maxD = 0;
    let sumD = 0;
    let popHit = 0;
    const alerts = [];
    for (let i = 0; i < n2; i++) {
      const d = state.water[i];
      if (d > TF.FLOOD_DEPTH_M && !state.sea[i]) {
        wet++;
        sumD += d;
        if (d > maxD) maxD = d;
        if (d >= 0.3) popHit += state.pop[i];
      }
    }
    let facHit = 0;
    for (let f = 0; f < state.facilities.length; f++) {
      const fac = state.facilities[f];
      const depth = TF.bilinear(state.water, fac.x, fac.y);
      fac.depth = depth;
      fac.flooded = depth > TF.FLOOD_DEPTH_M;
      if (fac.flooded) {
        facHit++;
        alerts.push({
          level: depth > 1.2 ? "high" : "mid",
          text: fac.name + " 积水 " + depth.toFixed(2) + " m",
        });
      }
    }
    if (state.breaches.length) {
      alerts.unshift({
        level: "high",
        text: "堤防决口 " + state.breaches.length + " 处，水头正向低洼区推进",
      });
    }
    const kpi = {
      simTime: state.simTime,
      areaKm2: wet * cellKm2,
      areaPct: (wet / n2) * 100,
      maxDepth: maxD,
      meanDepth: wet ? sumD / wet : 0,
      population: popHit,
      facilities: facHit,
      wetCells: wet,
      rainNow: TF.currentRain ? TF.currentRain(state) : state.rainMmH,
    };
    state.kpi = kpi;
    state.alerts = alerts.slice(0, 8);
    if (!state.kpiHistory.length || state.simTime - state.kpiHistory[state.kpiHistory.length - 1].simTime >= 3) {
      state.kpiHistory.push({
        simTime: kpi.simTime,
        areaKm2: kpi.areaKm2,
        maxDepth: kpi.maxDepth,
        population: kpi.population,
      });
      if (state.kpiHistory.length > 180) state.kpiHistory.shift();
    }
    return kpi;
  };

  TF.updateKPIPanel = function (state) {
    const kpi = state.kpi || TF.computeKPI(state);
    const set = function (id, text) {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    set("kpiTime", kpi.simTime.toFixed(0) + " min");
    set("kpiArea", kpi.areaKm2.toFixed(2) + " km²");
    set("kpiPct", kpi.areaPct.toFixed(1) + " %");
    set("kpiMax", kpi.maxDepth.toFixed(2) + " m");
    set("kpiMean", kpi.meanDepth.toFixed(2) + " m");
    set("kpiPop", Math.round(kpi.population).toLocaleString("zh-CN") + " 人");
    set("kpiFac", String(kpi.facilities) + " 处");
    set("kpiRain", kpi.rainNow.toFixed(0) + " mm/h");

    const list = document.getElementById("alertList");
    if (list) {
      if (!state.alerts.length) list.innerHTML = "<li class='ok'>暂无设施进水告警</li>";
      else {
        list.innerHTML = state.alerts
          .map(function (a) {
            return "<li class='" + a.level + "'>" + a.text + "</li>";
          })
          .join("");
      }
    }

    const canvas = document.getElementById("hydrograph");
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round(rect.width * dpr));
    const h = Math.max(2, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#08141b";
    ctx.fillRect(0, 0, w, h);
    const hist = state.kpiHistory;
    if (hist.length < 2) return;
    let maxA = 0.01;
    let maxP = 1;
    for (let i = 0; i < hist.length; i++) {
      if (hist[i].areaKm2 > maxA) maxA = hist[i].areaKm2;
      if (hist[i].population > maxP) maxP = hist[i].population;
    }
    function drawLine(key, maxV, color) {
      ctx.beginPath();
      for (let i = 0; i < hist.length; i++) {
        const x = (i / (hist.length - 1)) * (w - 8) + 4;
        const y = h - 6 - (hist[i][key] / maxV) * (h - 14);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6 * dpr;
      ctx.stroke();
    }
    drawLine("areaKm2", maxA, "#4ec3e0");
    drawLine("population", maxP, "#f0c14a");
  };
})(window);
