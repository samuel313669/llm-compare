(function (global) {
  "use strict";

  const SR = global.SkyRadarCore;
  const canvas = document.getElementById("radar");
  SR.canvasEl = canvas;

  const els = {
    scenario: document.getElementById("scenarioSelect"),
    speed: document.getElementById("speedGroup"),
    mute: document.getElementById("btnMute"),
    gust: document.getElementById("btnGust"),
    mayday: document.getElementById("btnMayday"),
    pan: document.getElementById("btnPan"),
    windDir: document.getElementById("windDir"),
    windKt: document.getElementById("windKt"),
    windMeta: document.getElementById("windMeta"),
    search: document.getElementById("stripSearch"),
    filter: document.getElementById("stripFilter"),
    strips: document.getElementById("stripList"),
    selected: document.getElementById("selectedCard"),
    cmdHdg: document.getElementById("cmdHdg"),
    cmdAlt: document.getElementById("cmdAlt"),
    cmdSpd: document.getElementById("cmdSpd"),
    cmdFix: document.getElementById("cmdFix"),
    log: document.getElementById("atcLog"),
    hudRwy: document.getElementById("hudRwy"),
    hudCount: document.getElementById("hudCount"),
    hudClock: document.getElementById("hudClock"),
    grade: document.getElementById("gradeLabel"),
    score: document.getElementById("scoreLabel"),
    kpiLand: document.getElementById("kpiLand"),
    kpiViol: document.getElementById("kpiViol"),
    kpiTaRa: document.getElementById("kpiTaRa"),
    kpiStorm: document.getElementById("kpiStorm"),
  };

  function fillFixes() {
    els.cmdFix.innerHTML = "";
    SR.WAYPOINTS.forEach(function (wp) {
      const opt = document.createElement("option");
      opt.value = wp.id;
      opt.textContent = wp.id + " · " + wp.kind;
      els.cmdFix.appendChild(opt);
    });
  }

  function setActiveSpeed() {
    Array.prototype.forEach.call(els.speed.querySelectorAll("button"), function (btn) {
      const v = Number(btn.getAttribute("data-speed"));
      btn.classList.toggle("active", (!SR.state.paused && v === SR.state.speed) || (SR.state.paused && v === 0));
    });
  }

  function refreshHud() {
    const rec = SR.activeRunways();
    els.hudRwy.textContent = rec.label;
    els.hudCount.textContent = "航班 " + SR.flights.length;
    const t = SR.state.simTime;
    const hh = String(Math.floor(t / 3600)).padStart(2, "0");
    const mm = String(Math.floor(t / 60) % 60).padStart(2, "0");
    const ss = String(Math.floor(t % 60)).padStart(2, "0");
    els.hudClock.textContent = hh + ":" + mm + ":" + ss;
    const w = SR.state.wind;
    els.windMeta.innerHTML =
      "地面风 <b>" + SR.fmtHdg(w.surfaceDir) + "/" + Math.round(w.surfaceKt + w.gustKt) + "kt</b><br>" +
      "高空风 <b>" + SR.fmtHdg(w.upperDir) + "/" + Math.round(w.upperKt) + "kt</b><br>" +
      "推荐跑道 <b>" + rec.label + "</b>";
    els.grade.textContent = SR.state.grade;
    els.score.textContent = String(Math.round(SR.state.score));
    els.kpiLand.textContent = String(SR.state.stats.landings);
    els.kpiViol.textContent = String(SR.state.stats.violations);
    els.kpiTaRa.textContent = SR.state.stats.ta + " / " + SR.state.stats.ra;
    els.kpiStorm.textContent = String(SR.state.stats.stormHits);
    els.log.innerHTML = SR.state.log.map(function (row) {
      return '<div class="' + (row.kind || "") + '">[' + row.t + "] " + row.text + "</div>";
    }).join("");
    SR.drawWindCompass();
    if (SR.refreshPanels) SR.refreshPanels();
  }

  function requireSelected() {
    const f = SR.getFlight(SR.state.selectedId);
    if (!f) {
      SR.logAtc("未选中航班，无法下达指令", "ta");
      refreshHud();
      return null;
    }
    return f;
  }

  function bindUi() {
    els.scenario.addEventListener("change", function () {
      if (SR.setScenario) SR.setScenario(els.scenario.value);
      else SR.state.scenario = els.scenario.value;
    });
    els.speed.addEventListener("click", function (ev) {
      const btn = ev.target.closest("button");
      if (!btn) return;
      SR.setSpeed(Number(btn.getAttribute("data-speed")));
      setActiveSpeed();
    });
    els.mute.addEventListener("click", function () {
      SR.setMuted(!SR.state.muted);
      els.mute.textContent = SR.state.muted ? "提示音关" : "提示音开";
      els.mute.classList.toggle("active", SR.state.muted);
    });
    els.gust.addEventListener("click", function () { SR.gust(); });
    els.mayday.addEventListener("click", function () { SR.injectEmergency(null, "MAYDAY"); });
    els.pan.addEventListener("click", function () { SR.injectEmergency(null, "PANPAN"); });
    els.windDir.addEventListener("input", function () {
      SR.setWind(Number(els.windDir.value), Number(els.windKt.value));
    });
    els.windKt.addEventListener("input", function () {
      SR.setWind(Number(els.windDir.value), Number(els.windKt.value));
    });
    els.search.addEventListener("input", function () {
      SR.state.search = els.search.value.trim().toUpperCase();
      refreshHud();
    });
    els.strips.addEventListener("click", function (ev) {
      const strip = ev.target.closest(".strip");
      if (strip) SR.selectFlight(strip.getAttribute("data-id"));
    });
    els.filter.addEventListener("click", function (ev) {
      const btn = ev.target.closest("button");
      if (!btn) return;
      SR.state.filter = btn.getAttribute("data-filter");
      Array.prototype.forEach.call(els.filter.querySelectorAll("button"), function (b) {
        b.classList.toggle("active", b === btn);
      });
      refreshHud();
    });
    document.getElementById("btnHdg").addEventListener("click", function () {
      const f = requireSelected();
      if (f) SR.issueCommand({ type: "HDG", id: f.id, heading: Number(els.cmdHdg.value) });
    });
    document.getElementById("btnAlt").addEventListener("click", function () {
      const f = requireSelected();
      if (f) SR.issueCommand({ type: "ALT", id: f.id, alt: Number(els.cmdAlt.value) });
    });
    document.getElementById("btnSpd").addEventListener("click", function () {
      const f = requireSelected();
      if (f) SR.issueCommand({ type: "SPD", id: f.id, spd: Number(els.cmdSpd.value) });
    });
    document.getElementById("btnDct").addEventListener("click", function () {
      const f = requireSelected();
      if (f) SR.issueCommand({ type: "DCT", id: f.id, fix: els.cmdFix.value });
    });
    document.getElementById("btnHold").addEventListener("click", function () {
      const f = requireSelected();
      if (f) SR.issueCommand({ type: "HOLD", id: f.id, fix: els.cmdFix.value });
    });
    document.getElementById("btnAppr").addEventListener("click", function () {
      const f = requireSelected();
      if (f) SR.issueCommand({ type: "APPR", id: f.id });
    });
    if (SR.bindRadarInput) SR.bindRadarInput(canvas);
    global.addEventListener("resize", function () {
      SR.resizeCanvas();
    });
  }

  SR.setSpeed = function (speed) {
    if (speed === 0) {
      SR.state.paused = true;
    } else {
      SR.state.paused = false;
      SR.state.speed = speed;
    }
    setActiveSpeed();
  };

  SR.setMuted = function (muted) {
    SR.state.muted = !!muted;
    if (SR.audioMute) SR.audioMute(SR.state.muted);
  };

  SR.setWind = function (dir, kt, upperDir, upperKt) {
    SR.state.wind.surfaceDir = SR.norm360(dir);
    SR.state.wind.surfaceKt = SR.clamp(kt, 0, 45);
    if (upperDir != null) SR.state.wind.upperDir = SR.norm360(upperDir);
    if (upperKt != null) SR.state.wind.upperKt = SR.clamp(upperKt, 0, 80);
    els.windDir.value = String(Math.round(SR.state.wind.surfaceDir));
    els.windKt.value = String(Math.round(SR.state.wind.surfaceKt));
    SR.logAtc("风场更新 地面 " + SR.fmtHdg(SR.state.wind.surfaceDir) + "/" + Math.round(SR.state.wind.surfaceKt) + "kt 推荐 " + SR.activeRunways().label);
  };

  SR.gust = function () {
    SR.state.wind.gustKt = 6 + Math.random() * 8;
    SR.state.wind.surfaceDir = SR.norm360(SR.state.wind.surfaceDir + (Math.random() * 30 - 15));
    SR.logAtc("阵风 " + SR.fmtHdg(SR.state.wind.surfaceDir) + " 阵风增量 " + SR.state.wind.gustKt.toFixed(0) + "kt", "ta");
    setTimeout(function () { SR.state.wind.gustKt = 0; }, 4000);
  };

  SR.getWind = function () {
    return Object.assign({}, SR.state.wind, { active: SR.activeRunways() });
  };

  SR.getActiveRunways = function () {
    return SR.activeRunways();
  };

  SR.getWaypoints = function () {
    return SR.WAYPOINTS.map(function (w) { return Object.assign({}, w); });
  };

  SR.getRunways = function () {
    return SR.RUNWAYS.map(function (r) { return Object.assign({}, r); });
  };

  SR.getFlight = function (id) {
    return SR.flights.find(function (f) { return f.id === id || f.callsign === id; }) || null;
  };

  SR.getFlights = function () {
    return SR.flights.map(function (f) { return SR.publicFlight(f); });
  };

  SR.publicFlight = function (f) {
    return {
      id: f.id,
      callsign: f.callsign,
      type: f.type,
      wake: f.wake,
      x: f.x,
      y: f.y,
      alt: f.alt,
      ias: f.ias,
      gs: f.gs,
      heading: f.heading,
      vs: f.vs,
      targetHdg: f.targetHdg,
      targetAlt: f.targetAlt,
      targetSpd: f.targetSpd,
      fuelMin: f.fuelMin,
      fuelPct: f.fuelPct,
      phase: f.phase,
      dest: f.dest,
      runway: f.runway,
      history: (f.history || []).slice(),
      emergency: f.emergency,
      labelOffset: f.labelOffset,
    };
  };

  SR.getSelected = function () {
    const f = SR.getFlight(SR.state.selectedId);
    return f ? SR.publicFlight(f) : null;
  };

  SR.selectFlight = function (id) {
    const f = SR.getFlight(id);
    SR.state.selectedId = f ? f.id : null;
    refreshHud();
    return SR.getSelected();
  };

  SR.getConflicts = function () { return SR.conflicts.slice(); };
  SR.getStorms = function () { return SR.storms.map(function (s) { return Object.assign({}, s); }); };
  SR.getScore = function () { return { score: SR.state.score, grade: SR.state.grade, stats: Object.assign({}, SR.state.stats) }; };
  SR.getLog = function () { return SR.state.log.slice(); };
  SR.getStats = function () { return Object.assign({}, SR.state.stats); };
  SR.getStrips = function () { return SR.flights.map(function (f) { return SR.publicFlight(f); }); };
  SR.searchStrips = function (q) {
    SR.state.search = String(q || "").toUpperCase();
    return SR.getStrips().filter(function (f) { return !SR.state.search || f.callsign.indexOf(SR.state.search) >= 0; });
  };
  SR.filterStrips = function (kind) {
    SR.state.filter = kind || "all";
    return SR.getStrips();
  };

  SR.issueCommand = SR.issueCommand || function (cmd) {
    const f = SR.getFlight(cmd && (cmd.id || cmd.flightId || SR.state.selectedId));
    if (!f) {
      SR.logAtc("指令失败：未找到航班", "ta");
      return { ok: false, reason: "no-flight" };
    }
    if (cmd.type === "HDG") {
      f.targetHdg = SR.norm360(cmd.heading);
      f.nav = "HDG";
      f.clearedILS = false;
      SR.logAtc(f.callsign + " 航向 " + SR.fmtHdg(f.targetHdg) + "，复诵航向 " + SR.fmtHdg(f.targetHdg));
    }
    SR.state.stats.commands += 1;
    return { ok: true, flight: SR.publicFlight(f) };
  };
  SR.injectEmergency = SR.injectEmergency || function () {
    SR.logAtc("当前空域尚无航班可注入紧急事件", "ta");
    return null;
  };
  SR.setScenario = SR.setScenario || function (id) {
    SR.state.scenario = id;
    SR.logAtc("切换场景 " + id);
  };
  SR.dragHeading = SR.dragHeading || function () { return null; };

  SR.simTick = function (dt) {
    const step = SR.state.paused ? 0 : dt * SR.state.speed;
    SR.state.time += dt;
    SR.state.simTime += step;
    SR.state.sweepDeg = SR.norm360(SR.state.sweepDeg + (360 / SR.SWEEP_PERIOD) * dt);
    if (SR.tickFlights) SR.tickFlights(step);
    if (SR.tickSafety) SR.tickSafety(step);
    if (SR.tickAtc) SR.tickAtc(step);
  };

  let last = performance.now();
  let hudAcc = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    SR.simTick(dt);
    SR.render(dt);
    hudAcc += dt;
    if (hudAcc > 0.2) {
      hudAcc = 0;
      refreshHud();
    }
    requestAnimationFrame(frame);
  }

  function boot() {
    fillFixes();
    SR.resizeCanvas();
    bindUi();
    if (SR.initWorld) SR.initWorld();
    SR.logAtc("SkyRadar ATC 上线，终端雷达开始扫描");
    refreshHud();
    SR.render(0.016);
    global.SkyRadar = {
      ready: true,
      canvas: canvas,
      state: SR.state,
      getFlights: SR.getFlights,
      getFlight: function (id) {
        const f = SR.getFlight(id);
        return f ? SR.publicFlight(f) : null;
      },
      getSelected: SR.getSelected,
      selectFlight: SR.selectFlight,
      getWaypoints: SR.getWaypoints,
      getRunways: SR.getRunways,
      getWind: SR.getWind,
      setWind: SR.setWind,
      gust: SR.gust,
      getActiveRunways: SR.getActiveRunways,
      issueCommand: function (cmd) { return SR.issueCommand(cmd); },
      setScenario: function (id) { return SR.setScenario(id); },
      setSpeed: SR.setSpeed,
      setMuted: SR.setMuted,
      injectEmergency: function (id, kind) { return SR.injectEmergency(id, kind); },
      getConflicts: SR.getConflicts,
      getStorms: SR.getStorms,
      getScore: SR.getScore,
      getLog: SR.getLog,
      getStats: SR.getStats,
      simTick: SR.simTick,
      canvasStats: SR.canvasStats,
      inspectRadar: SR.inspectRadar,
      dragHeading: function (id, heading) { return SR.dragHeading(id, heading); },
      searchStrips: SR.searchStrips,
      filterStrips: SR.filterStrips,
      getStrips: SR.getStrips,
    };
    requestAnimationFrame(frame);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window);
