(function (global) {
  "use strict";

  const TF = global.TopoFloodCore;

  function stampLevee(state, pts, height) {
    const n = TF.N;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const hit = TF.distToPolyline(x + 0.5, y + 0.5, pts);
        if (hit.dist <= 1.15) {
          const i = y * n + x;
          const w = 1 - hit.dist / 1.15;
          state.levee[i] = Math.max(state.levee[i], height * (0.55 + 0.45 * w));
          state.dem[i] += 0.85 * w;
        }
      }
    }
  }

  TF.addLevee = function (state, pts, height) {
    if (!pts || pts.length < 2) return null;
    const wall = {
      pts: pts.map(function (p) {
        return { x: p.x, y: p.y };
      }),
      height: height || state.wallHeight,
    };
    stampLevee(state, wall.pts, wall.height);
    state.leveesDrawn.push(wall);
    state._hillKey = "";
    state._editStamp = (state._editStamp || 0) + 1;
    if (TF.rebuildContours) TF.rebuildContours(state);
    return wall;
  };

  TF.addBasin = function (state, x, y, radius, depth) {
    const n = TF.N;
    const r = radius || 5.5;
    const d = depth || 2.4;
    const cx = TF.clamp(x, 2, n - 3);
    const cy = TF.clamp(y, 2, n - 3);
    for (let yy = 0; yy < n; yy++) {
      for (let xx = 0; xx < n; xx++) {
        const dist = Math.hypot(xx - cx, yy - cy);
        if (dist > r) continue;
        const w = 1 - dist / r;
        const i = yy * n + xx;
        state.dem[i] -= d * TF.smooth(w);
        state.basin[i] = 1;
      }
    }
    state.basinsDrawn.push({ x: cx, y: cy, r: r, depth: d });
    state._hillKey = "";
    state._editStamp = (state._editStamp || 0) + 1;
    if (TF.rebuildContours) TF.rebuildContours(state);
    return state.basinsDrawn[state.basinsDrawn.length - 1];
  };

  TF.restoreTerrain = function (state) {
    state.dem.set(state.demBase);
    if (state.leveeBase) state.levee.set(state.leveeBase);
    state.basin.fill(0);
    state.leveesDrawn = [];
    state.basinsDrawn = [];
    state._hillKey = "";
    state._editStamp = (state._editStamp || 0) + 1;
    if (TF.rebuildContours) TF.rebuildContours(state);
  };

  function cloneDefense(state) {
    return {
      dem: new Float32Array(state.dem),
      levee: new Float32Array(state.levee),
      basin: new Float32Array(state.basin),
      leveesDrawn: state.leveesDrawn.slice(),
      basinsDrawn: state.basinsDrawn.slice(),
      water: new Float32Array(state.water),
      breaches: state.breaches.map(function (b) {
        return Object.assign({}, b);
      }),
      simTime: state.simTime,
    };
  }

  function restoreDefense(state, snap) {
    state.dem.set(snap.dem);
    state.levee.set(snap.levee);
    state.basin.set(snap.basin);
    state.leveesDrawn = snap.leveesDrawn.slice();
    state.basinsDrawn = snap.basinsDrawn.slice();
    state.water.set(snap.water);
    state.breaches = snap.breaches.map(function (b) {
      return Object.assign({}, b);
    });
    state.simTime = snap.simTime;
  }

  function wetMask(state) {
    const mask = new Uint8Array(state.water.length);
    for (let i = 0; i < state.water.length; i++) {
      mask[i] = state.water[i] > TF.FLOOD_DEPTH_M && !state.sea[i] ? 1 : 0;
    }
    return mask;
  }

  function replay(state, steps, breaches) {
    if (state.waterBase) state.water.set(state.waterBase);
    state.simTime = 0;
    state.kpiHistory = [];
    state.breaches = [];
    for (let b = 0; b < breaches.length; b++) {
      TF.breachAt(state, breaches[b].x, breaches[b].y);
    }
    for (let i = 0; i < steps; i++) TF.tickHydrology(state, 1);
    return {
      kpi: TF.computeKPI(state),
      wet: wetMask(state),
    };
  }

  TF.runCompare = function (state, steps) {
    const nSteps = steps || 64;
    const planSnap = cloneDefense(state);
    const breaches = planSnap.breaches.map(function (b) {
      return { x: b.x, y: b.y };
    });
    if (!breaches.length) breaches.push({ x: 48, y: 50 });

    TF.restoreTerrain(state);
    const base = replay(state, nSteps, breaches);

    restoreDefense(state, planSnap);
    state.dem.set(planSnap.dem);
    state.levee.set(planSnap.levee);
    const plan = replay(state, nSteps, breaches);

    restoreDefense(state, planSnap);
    state.compare = {
      baseKPI: base.kpi,
      planKPI: plan.kpi,
      baseWet: base.wet,
      planWet: plan.wet,
      areaReduced: base.kpi.areaKm2 - plan.kpi.areaKm2,
      areaReducedPct: base.kpi.areaKm2 > 0 ? ((base.kpi.areaKm2 - plan.kpi.areaKm2) / base.kpi.areaKm2) * 100 : 0,
      popSaved: base.kpi.population - plan.kpi.population,
      facSaved: base.kpi.facilities - plan.kpi.facilities,
    };
    state.compareView = true;
    state.colorMode = "compare";
    TF.computeKPI(state);
    return state.compare;
  };

  TF.exportPNG = function (state) {
    const src = document.getElementById("view2d");
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 860;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#071218";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#d7eef6";
    ctx.font = "22px Segoe UI, Microsoft YaHei, sans-serif";
    ctx.fillText("TopoFlood GIS 灾情快照", 28, 40);
    ctx.font = "14px Segoe UI, Microsoft YaHei, sans-serif";
    ctx.fillStyle = "#7fa0ae";
    const preset = TF.PRESETS[state.presetId];
    ctx.fillText(preset.name + "  ·  种子 " + state.seed + "  ·  历时 " + state.simTime.toFixed(0) + " min", 28, 64);
    if (src) ctx.drawImage(src, 28, 84, 760, 740);
    const kpi = state.kpi || TF.computeKPI(state);
    ctx.fillStyle = "#d7b56d";
    ctx.font = "16px Segoe UI, Microsoft YaHei, sans-serif";
    ctx.fillText("灾情 KPI", 820, 110);
    ctx.fillStyle = "#d7eef6";
    ctx.font = "14px Segoe UI, Microsoft YaHei, sans-serif";
    const lines = [
      "淹没面积  " + kpi.areaKm2.toFixed(2) + " km²",
      "淹没占比  " + kpi.areaPct.toFixed(1) + " %",
      "最大水深  " + kpi.maxDepth.toFixed(2) + " m",
      "平均水深  " + kpi.meanDepth.toFixed(2) + " m",
      "受灾人口  " + Math.round(kpi.population) + " 人",
      "受淹设施  " + kpi.facilities + " 处",
    ];
    if (state.compare) {
      lines.push("面积减少  " + state.compare.areaReduced.toFixed(2) + " km²");
      lines.push("减免比例  " + state.compare.areaReducedPct.toFixed(1) + " %");
      lines.push("免灾人口  " + Math.round(state.compare.popSaved) + " 人");
      lines.push("设施保全  " + state.compare.facSaved + " 处");
    }
    for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i], 820, 146 + i * 28);
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = "topoflood-snapshot.png";
    a.click();
    return { bytes: url.length, width: canvas.width, height: canvas.height };
  };
})(window);
