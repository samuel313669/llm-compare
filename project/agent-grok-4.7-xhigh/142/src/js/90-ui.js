(function (global) {
  "use strict";

  const MC = global.MetroCraftCore;
  const canvas = document.getElementById("map");
  MC.canvasEl = canvas;

  const els = {
    scenario: document.getElementById("scenarioSelect"),
    period: document.getElementById("periodGroup"),
    speed: document.getElementById("speedGroup"),
    theme: document.getElementById("btnTheme"),
    heat: document.getElementById("btnHeat"),
    mute: document.getElementById("btnMute"),
    exportPng: document.getElementById("btnExportPng"),
    exportJson: document.getElementById("btnExportJson"),
    importJson: document.getElementById("btnImportJson"),
    reset: document.getElementById("btnReset"),
    file: document.getElementById("fileImport"),
    lineList: document.getElementById("lineList"),
    color: document.getElementById("colorPick"),
    stationType: document.getElementById("stationType"),
    inspector: document.getElementById("inspector"),
    advice: document.getElementById("adviceList"),
    kpi: document.getElementById("kpiGrid"),
    grade: document.getElementById("gradeLabel"),
    score: document.getElementById("scoreLabel"),
    city: document.getElementById("cityLabel"),
    clock: document.getElementById("clockLabel"),
    trainCount: document.getElementById("trainCountLabel"),
    consist: document.getElementById("consistGroup"),
  };

  function setActive(group, attr, value) {
    Array.prototype.forEach.call(group.querySelectorAll("button"), function (btn) {
      btn.classList.toggle("active", btn.getAttribute(attr) === String(value));
    });
  }

  function fillScenarios() {
    els.scenario.innerHTML = "";
    Object.keys(MC.SCENARIOS).forEach(function (id) {
      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = MC.SCENARIOS[id].name;
      els.scenario.appendChild(opt);
    });
    els.scenario.value = MC.state.scenarioId;
  }

  function renderLines() {
    els.lineList.innerHTML = "";
    (MC.state.network.lines || []).forEach(function (line) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "line-item" + (line.id === MC.state.selectedLineId ? " active" : "");
      btn.innerHTML = '<span class="swatch" style="background:' + line.color + '"></span><span>' +
        line.name + "<br><small>" + line.stations.length + " 站" + (line.loop ? " · 环线" : "") +
        (line.branch ? " · 支线" : "") + "</small></span><span>" + (line.consist || 6) + "节</span>";
      btn.addEventListener("click", function () {
        MC.state.selectedLineId = line.id;
        els.color.value = line.color;
        refreshChrome();
      });
      els.lineList.appendChild(btn);
    });
    const line = MC.lineMap()[MC.state.selectedLineId];
    els.trainCount.textContent = line ? String(line.trainTarget || 0) : "0";
    if (line) {
      els.color.value = line.color;
      setActive(els.consist, "data-consist", line.consist || 6);
    }
  }

  function renderKPI() {
    const k = MC.state.kpis || MC.updateKPI();
    els.grade.textContent = k.grade;
    els.score.textContent = String(Math.round(k.score));
    const items = [
      ["平均出行耗时", k.avgTime.toFixed(1) + " 分钟"],
      ["平均换乘次数", k.avgXfer.toFixed(2)],
      ["全网平均满载率", (k.load * 100).toFixed(1) + "%"],
      ["当前滞留总人数", String(Math.round(k.stranded))],
      ["准点率", Math.round(k.punctual * 100) + "%"],
      ["每公里客运效益", k.benefit.toFixed(2)],
    ];
    els.kpi.innerHTML = items.map(function (it) {
      return '<div class="kpi"><span>' + it[0] + "</span><b>" + it[1] + "</b></div>";
    }).join("");
  }

  function renderInspector() {
    const sid = MC.state.selectedStationId;
    const lid = MC.state.selectedLineId;
    if (sid) {
      const s = MC.stationMap()[sid];
      if (!s) return;
      const lines = MC.linesOfStation(sid).map(function (l) { return l.name; }).join("、") || "未接入线路";
      const flows = (MC.state.odFlows || []).filter(function (f) { return f.from === sid; }).slice(0, 4);
      const flowText = flows.map(function (f) {
        const dest = MC.stationMap()[f.to];
        return (dest ? dest.name : f.to) + " ×" + f.count;
      }).join("，") || "暂无显著流向";
      els.inspector.innerHTML = "<strong>" + s.name + "</strong><br>类型：" + (MC.TYPES[s.type] || {}).label +
        "<br>途经：" + lines + "<br>候车 " + Math.round(s.waiting || 0) +
        " · 上车 " + (s.boarded || 0) + " · 下车 " + (s.alighted || 0) +
        "<br>主要 OD：" + flowText;
      return;
    }
    if (lid) {
      const line = MC.lineMap()[lid];
      if (!line) return;
      const trains = MC.state.trains.filter(function (t) { return t.lineId === lid; });
      const onboard = trains.reduce(function (a, t) { return a + t.onboard.length; }, 0);
      els.inspector.innerHTML = "<strong>" + line.name + "</strong><br>车站 " + line.stations.length +
        " · 列车 " + trains.length + " · 编组 " + (line.consist || 6) + " 节" +
        "<br>断面在车 " + onboard + " 人 · 满载率 " + Math.round(MC.lineLoad(lid) * 100) + "%" +
        (line.loop ? "<br>环线运行" : "") + (line.branch ? "<br>支线运行" : "");
    }
  }

  function renderAdvice() {
    const cards = MC.state.advice || [];
    els.advice.innerHTML = "";
    cards.forEach(function (card) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "advice-card";
      btn.innerHTML = "<strong>" + card.title + "</strong>" + card.text;
      btn.addEventListener("click", function () {
        MC.focusAdvice(card.id);
        refreshChrome();
      });
      els.advice.appendChild(btn);
    });
  }

  function refreshChrome() {
    document.body.setAttribute("data-theme", MC.state.theme);
    els.theme.textContent = MC.state.theme === "paper" ? "深色指挥中心" : "浅色典雅纸图";
    els.heat.classList.toggle("active", MC.state.heatmap);
    els.mute.textContent = MC.state.muted ? "提示音关" : "提示音开";
    els.city.textContent = MC.state.network.name;
    els.clock.textContent = MC.nowClock(MC.state.simTime);
    setActive(els.period, "data-period", MC.state.period);
    setActive(els.speed, "data-speed", MC.state.paused ? 0 : MC.state.speed);
    renderLines();
    renderKPI();
    renderInspector();
    renderAdvice();
    Array.prototype.forEach.call(document.querySelectorAll(".tool"), function (btn) {
      btn.classList.toggle("active", btn.id === toolButtonId(MC.state.tool));
    });
  }

  function toolButtonId(tool) {
    return {
      select: "btnSelect",
      pan: "btnPan",
      addStation: "btnAddStation",
      delStation: "btnDelStation",
      extend: "btnExtend",
      insert: "btnInsert",
    }[tool] || "btnSelect";
  }

  function bindTools() {
    const map = {
      btnSelect: "select",
      btnPan: "pan",
      btnAddStation: "addStation",
      btnDelStation: "delStation",
      btnExtend: "extend",
      btnInsert: "insert",
    };
    Object.keys(map).forEach(function (id) {
      document.getElementById(id).addEventListener("click", function () {
        MC.state.tool = map[id];
        canvas.classList.toggle("editing", MC.state.tool !== "select" && MC.state.tool !== "pan");
        refreshChrome();
      });
    });
    document.getElementById("btnNewLine").addEventListener("click", function () {
      MC.addLine();
      refreshChrome();
    });
    document.getElementById("btnDelLine").addEventListener("click", function () {
      MC.deleteLine();
      refreshChrome();
    });
    document.getElementById("btnRenameLine").addEventListener("click", function () {
      const line = MC.lineMap()[MC.state.selectedLineId];
      if (!line) return;
      const name = window.prompt("线路名称", line.name);
      if (name) MC.renameLine(line.id, name);
      refreshChrome();
    });
    document.getElementById("btnLoop").addEventListener("click", function () {
      MC.toggleLoop();
      refreshChrome();
    });
    document.getElementById("btnBranch").addEventListener("click", function () {
      MC.toggleBranch();
      refreshChrome();
    });
    document.getElementById("btnUndo").addEventListener("click", function () {
      MC.undo();
      refreshChrome();
    });
    document.getElementById("btnRedo").addEventListener("click", function () {
      MC.redo();
      refreshChrome();
    });
    els.color.addEventListener("input", function () {
      MC.setLineColor(MC.state.selectedLineId, els.color.value);
      refreshChrome();
    });
    els.stationType.addEventListener("change", function () {
      if (MC.state.selectedStationId) MC.setStationType(MC.state.selectedStationId, els.stationType.value);
      refreshChrome();
    });
    document.getElementById("btnTrainMinus").addEventListener("click", function () {
      const line = MC.lineMap()[MC.state.selectedLineId];
      if (!line) return;
      MC.setTrainTarget(line.id, (line.trainTarget || 4) - 1);
      refreshChrome();
    });
    document.getElementById("btnTrainPlus").addEventListener("click", function () {
      const line = MC.lineMap()[MC.state.selectedLineId];
      if (!line) return;
      MC.setTrainTarget(line.id, (line.trainTarget || 4) + 1);
      refreshChrome();
    });
    els.consist.addEventListener("click", function (ev) {
      const btn = ev.target.closest("button");
      if (!btn) return;
      MC.setConsist(MC.state.selectedLineId, Number(btn.getAttribute("data-consist")));
      refreshChrome();
    });
  }

  function bindTop() {
    els.scenario.addEventListener("change", function () {
      MC.loadScenario(els.scenario.value);
      MC.resetSim();
      refreshChrome();
    });
    els.period.addEventListener("click", function (ev) {
      const btn = ev.target.closest("button");
      if (!btn) return;
      MC.state.period = btn.getAttribute("data-period");
      MC.state.simTime = MC.state.period === "morning" ? 7 * 60 + 40 : MC.state.period === "evening" ? 18 * 60 + 10 : MC.state.period === "night" ? 22 * 60 + 20 : 11 * 60 + 10;
      refreshChrome();
    });
    els.speed.addEventListener("click", function (ev) {
      const btn = ev.target.closest("button");
      if (!btn) return;
      const sp = Number(btn.getAttribute("data-speed"));
      MC.state.paused = sp === 0;
      if (sp > 0) MC.state.speed = sp;
      refreshChrome();
    });
    els.theme.addEventListener("click", function () {
      MC.state.theme = MC.state.theme === "paper" ? "command" : "paper";
      refreshChrome();
    });
    els.heat.addEventListener("click", function () {
      MC.state.heatmap = !MC.state.heatmap;
      refreshChrome();
    });
    els.mute.addEventListener("click", function () {
      MC.state.muted = !MC.state.muted;
      refreshChrome();
    });
    els.exportPng.addEventListener("click", function () { MC.exportPNG(); });
    els.exportJson.addEventListener("click", function () { MC.exportJSON(); });
    els.importJson.addEventListener("click", function () { els.file.click(); });
    els.file.addEventListener("change", function () {
      const file = els.file.files && els.file.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        MC.importJSON(String(reader.result || ""));
        els.scenario.value = MC.state.scenarioId;
        refreshChrome();
      };
      reader.readAsText(file);
      els.file.value = "";
    });
    els.reset.addEventListener("click", function () {
      MC.resetCity();
      els.scenario.value = MC.state.scenarioId;
      refreshChrome();
    });
  }

  const pointer = { down: false, pan: false, dragStation: null, lastX: 0, lastY: 0, moved: false };

  function canvasPoint(ev) {
    const rect = canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  canvas.addEventListener("pointerdown", function (ev) {
    canvas.setPointerCapture(ev.pointerId);
    const p = canvasPoint(ev);
    const world = MC.screenToWorld(p.x, p.y, canvas);
    pointer.down = true;
    pointer.moved = false;
    pointer.lastX = p.x;
    pointer.lastY = p.y;
    const hit = MC.hitStation(world, 0.55);
    if (MC.state.tool === "pan" || ev.button === 1 || (!hit && MC.state.tool === "select")) {
      pointer.pan = true;
      canvas.classList.add("dragging");
      return;
    }
    if (hit && (MC.state.tool === "select" || MC.state.tool === "extend" || MC.state.tool === "insert")) {
      pointer.dragStation = MC.state.tool === "select" ? hit.id : null;
      MC.state.selectedStationId = hit.id;
      if (MC.state.tool === "extend") {
        const line = MC.lineMap()[MC.state.selectedLineId];
        if (line) {
          const head = line.stations[0];
          const tail = line.stations[line.stations.length - 1];
          MC.extendLine(line.id, hit.id, hit.id === head ? "head" : "tail");
        }
      }
      if (MC.state.tool === "insert") {
        MC.insertStation(MC.state.selectedLineId, hit.id, MC.state.selectedStationId);
      }
      if (MC.state.tool === "delStation") MC.deleteStation(hit.id);
      refreshChrome();
      return;
    }
    if (MC.state.tool === "addStation") {
      MC.addStation(world.x, world.y, els.stationType.value);
      refreshChrome();
    } else if (MC.state.tool === "extend") {
      const st = MC.addStation(world.x, world.y, els.stationType.value);
      MC.extendLine(MC.state.selectedLineId, st.id, "tail");
      refreshChrome();
    } else if (MC.state.tool === "insert") {
      const st = MC.addStation(world.x, world.y, els.stationType.value);
      MC.insertStation(MC.state.selectedLineId, st.id, MC.state.selectedStationId);
      refreshChrome();
    }
  });

  canvas.addEventListener("pointermove", function (ev) {
    const p = canvasPoint(ev);
    const world = MC.screenToWorld(p.x, p.y, canvas);
    const hit = MC.hitStation(world, 0.5);
    MC.state.hoverStationId = hit ? hit.id : null;
    if (!pointer.down) return;
    const dx = p.x - pointer.lastX;
    const dy = p.y - pointer.lastY;
    if (Math.hypot(dx, dy) > 2) pointer.moved = true;
    if (pointer.pan) {
      MC.state.camera.x += dx / MC.state.camera.scale;
      MC.state.camera.y += dy / MC.state.camera.scale;
    } else if (pointer.dragStation) {
      if (!pointer.history) {
        MC.pushHistory();
        pointer.history = true;
      }
      MC.moveStation(pointer.dragStation, world.x, world.y);
    }
    pointer.lastX = p.x;
    pointer.lastY = p.y;
  });

  function endPointer() {
    pointer.down = false;
    pointer.pan = false;
    pointer.dragStation = null;
    pointer.history = false;
    canvas.classList.remove("dragging");
  }
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("wheel", function (ev) {
    ev.preventDefault();
    const factor = ev.deltaY > 0 ? 0.92 : 1.08;
    MC.state.camera.scale = MC.clamp(MC.state.camera.scale * factor, 0.4, 2.6);
  }, { passive: false });

  window.addEventListener("keydown", function (ev) {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
      ev.preventDefault();
      if (ev.shiftKey) MC.redo();
      else MC.undo();
      refreshChrome();
    }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "y") {
      ev.preventDefault();
      MC.redo();
      refreshChrome();
    }
  });

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    MC.simTick(dt);
    MC.render(canvas);
    els.clock.textContent = MC.nowClock(MC.state.simTime);
    if (Math.floor(now / 400) !== Math.floor((now - dt * 1000) / 400)) {
      renderKPI();
      renderInspector();
      renderAdvice();
    }
    requestAnimationFrame(frame);
  }

  function boot() {
    fillScenarios();
    MC.loadScenario("xinggang");
    MC.resetSim();
    MC.fitCamera(canvas);
    MC.updateKPI();
    MC.updateAdvice();
    bindTools();
    bindTop();
    refreshChrome();
    MC.render(canvas);
    requestAnimationFrame(frame);
    global.MetroCraft = {
      ready: true,
      canvas: canvas,
      state: MC.state,
      getNetwork: function () { return MC.state.network; },
      getStations: function () { return MC.state.network.stations; },
      getLines: function () { return MC.state.network.lines; },
      getTrains: function () { return MC.state.trains; },
      setTheme: function (t) { MC.state.theme = t; refreshChrome(); },
      setPeriod: function (p) { MC.state.period = p; refreshChrome(); },
      setSpeed: function (s) { MC.state.paused = s === 0; if (s > 0) MC.state.speed = s; refreshChrome(); },
      setScenario: function (id) { MC.loadScenario(id); MC.resetSim(); els.scenario.value = id; refreshChrome(); },
      setHeatmap: function (v) { MC.state.heatmap = !!v; refreshChrome(); },
      setMuted: function (v) { MC.state.muted = !!v; refreshChrome(); },
      addLine: MC.addLine,
      deleteLine: MC.deleteLine,
      renameLine: MC.renameLine,
      setLineColor: MC.setLineColor,
      addStation: MC.addStation,
      deleteStation: MC.deleteStation,
      moveStation: function (id, x, y) { MC.pushHistory(); MC.moveStation(id, x, y); },
      extendLine: MC.extendLine,
      insertStation: MC.insertStation,
      toggleLoop: MC.toggleLoop,
      toggleBranch: MC.toggleBranch,
      setStationType: MC.setStationType,
      undo: MC.undo,
      redo: MC.redo,
      exportPNG: MC.exportPNG,
      exportJSON: MC.exportJSON,
      importJSON: MC.importJSON,
      resetCity: MC.resetCity,
      getKPI: function () { return MC.updateKPI(); },
      getAdvice: function () { return MC.updateAdvice(); },
      focusAdvice: MC.focusAdvice,
      routeBetween: MC.routeBetween,
      inspectGeometry: MC.inspectGeometry,
      canvasStats: function () { return MC.canvasStats(canvas); },
      sampleHash: function () { return MC.sampleHash(canvas); },
      simTick: MC.simTick,
      shortestPath: MC.shortestPath,
      setTrainTarget: MC.setTrainTarget,
      setConsist: MC.setConsist,
      fitCamera: function () { MC.fitCamera(canvas); },
      render: function () { MC.render(canvas); },
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window);
