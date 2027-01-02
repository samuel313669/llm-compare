(function (global) {
  "use strict";

  const TF = global.TopoFloodCore;
  const state = TF.createState();
  const canvas2d = document.getElementById("view2d");
  const canvas3d = document.getElementById("view3d");
  let layout2d = null;

  function $(id) {
    return document.getElementById(id);
  }

  function resizeCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round(rect.width * dpr));
    const h = Math.max(2, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function setText(id, text) {
    const el = $(id);
    if (el) el.textContent = text;
  }

  function updateHoverPanel(sample) {
    if (!sample) {
      setText("hvCoord", "—");
      setText("hvElev", "—");
      setText("hvSlope", "—");
      setText("hvDepth", "—");
      setText("hvRisk", "—");
      return;
    }
    setText("hvCoord", TF.formatLonLat(sample.lon, sample.lat));
    setText("hvElev", sample.elev.toFixed(2) + " m");
    setText("hvSlope", sample.slope.toFixed(1) + " °");
    setText("hvDepth", sample.depth.toFixed(2) + " m");
    setText("hvRisk", (sample.risk * 100).toFixed(0) + " / 100");
  }

  function updateComparePanel() {
    const c = state.compare;
    setText("cmpArea", c ? c.areaReduced.toFixed(2) + " km²" : "—");
    setText("cmpPct", c ? c.areaReducedPct.toFixed(1) + " %" : "—");
    setText("cmpPop", c ? Math.round(c.popSaved).toLocaleString("zh-CN") + " 人" : "—");
    setText("cmpFac", c ? String(c.facSaved) + " 处" : "—");
  }

  function refreshMeta() {
    const preset = TF.PRESETS[state.presetId];
    setText("metaPreset", preset.name);
    setText("metaSeed", String(state.seed));
    setText("metaGrid", TF.N + " × " + TF.N + "  ·  " + TF.CELL_M + " m");
    setText("metaElev", state.elevMin.toFixed(1) + " ~ " + state.elevMax.toFixed(1) + " m");
    let pop = 0;
    for (let i = 0; i < state.pop.length; i++) pop += state.pop[i];
    setText("metaPop", Math.round(pop).toLocaleString("zh-CN") + " 人");
    setText("metaFac", String(state.facilities.length) + " 处");
    $("seedInput").value = String(state.seed);
    $("presetSelect").value = state.presetId;
  }

  function applyViewMode() {
    const views = $("views");
    const card2d = $("card2d");
    const card3d = $("card3d");
    views.classList.toggle("split", state.viewMode === "split");
    card2d.classList.toggle("hidden", state.viewMode === "map3d");
    card3d.classList.toggle("hidden", state.viewMode === "map2d");
    Array.prototype.forEach.call($("viewSeg").querySelectorAll("button"), function (b) {
      b.classList.toggle("active", b.getAttribute("data-view") === state.viewMode);
    });
  }

  function render() {
    applyViewMode();
    if (state.viewMode !== "map3d") {
      resizeCanvas(canvas2d);
      layout2d = TF.render2D(canvas2d, state);
    }
    if (state.viewMode !== "map2d" && TF.render25D && canvas3d) {
      resizeCanvas(canvas3d);
      TF.render25D(canvas3d, state);
    }
    if (TF.drawProfile) TF.drawProfile(state);
    if (TF.updateKPIPanel) TF.updateKPIPanel(state);
  }

  function regenerate() {
    TF.generateTerrain(state);
    state._hillKey = "";
    state._editStamp = (state._editStamp || 0) + 1;
    state.profile = null;
    if (TF.rebuildContours) TF.rebuildContours(state);
    if (TF.resetHydrology) TF.resetHydrology(state);
    if (TF.ensureDefaultProfile) TF.ensureDefaultProfile(state);
    if (TF.computeKPI) TF.computeKPI(state);
    refreshMeta();
    render();
  }

  function pointerToGrid(ev) {
    const rect = canvas2d.getBoundingClientRect();
    const dprX = canvas2d.width / rect.width;
    const dprY = canvas2d.height / rect.height;
    const sx = (ev.clientX - rect.left) * dprX;
    const sy = (ev.clientY - rect.top) * dprY;
    if (!layout2d) layout2d = TF.mapLayout(canvas2d);
    return TF.screenToGrid(layout2d, sx, sy);
  }

  function bind() {
    $("presetSelect").addEventListener("change", function () {
      state.presetId = $("presetSelect").value;
      state.seed = TF.PRESETS[state.presetId].seed;
      regenerate();
    });
    $("btnRegen").addEventListener("click", function () {
      const v = parseInt($("seedInput").value, 10);
      if (!isNaN(v)) state.seed = v >>> 0;
      regenerate();
    });
    $("seedInput").addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") $("btnRegen").click();
    });
    $("azInput").addEventListener("input", function () {
      state.hillAzimuth = Number($("azInput").value);
      $("azVal").textContent = state.hillAzimuth + "°";
      state._hillKey = "";
      render();
    });
    $("altInput").addEventListener("input", function () {
      state.hillAltitude = Number($("altInput").value);
      $("altVal").textContent = state.hillAltitude + "°";
      state._hillKey = "";
      render();
    });
    $("toolCol").addEventListener("click", function (ev) {
      const btn = ev.target.closest("button[data-tool]");
      if (!btn) return;
      state.tool = btn.getAttribute("data-tool");
      Array.prototype.forEach.call($("toolCol").querySelectorAll("button"), function (b) {
        b.classList.toggle("active", b === btn);
      });
    });
    $("colorSeg").addEventListener("click", function (ev) {
      const btn = ev.target.closest("button[data-mode]");
      if (!btn) return;
      state.colorMode = btn.getAttribute("data-mode");
      state.compareView = false;
      Array.prototype.forEach.call($("colorSeg").querySelectorAll("button"), function (b) {
        b.classList.toggle("active", b === btn);
      });
      render();
    });

    $("scenarioSelect").addEventListener("change", function () {
      state.scenario = $("scenarioSelect").value;
    });
    $("rainInput").addEventListener("input", function () {
      state.rainMmH = Number($("rainInput").value);
      $("rainVal").textContent = state.rainMmH + " mm/h";
    });
    $("inflowInput").addEventListener("input", function () {
      state.inflow = Number($("inflowInput").value);
      $("inflowVal").textContent = String(state.inflow);
    });
    $("infInput").addEventListener("input", function () {
      state.infiltration = Number($("infInput").value);
      $("infVal").textContent = state.infiltration + " mm/h";
    });
    $("btnPlay").addEventListener("click", function () {
      state.playing = !state.playing;
      $("btnPlay").textContent = state.playing ? "暂停" : "播放";
    });
    $("btnStep").addEventListener("click", function () {
      state.playing = false;
      $("btnPlay").textContent = "播放";
      TF.tickHydrology(state, 1);
      render();
    });
    $("btnReset").addEventListener("click", function () {
      TF.resetHydrology(state);
      state.playing = true;
      $("btnPlay").textContent = "暂停";
      render();
    });
    $("wallInput").addEventListener("input", function () {
      state.wallHeight = Number($("wallInput").value);
      $("wallVal").textContent = state.wallHeight.toFixed(1) + " m";
    });
    $("btnFinishLevee").addEventListener("click", function () {
      if (state.draftLevee && state.draftLevee.length >= 2) {
        TF.addLevee(state, state.draftLevee, state.wallHeight);
      }
      state.draftLevee = [];
      render();
    });
    $("btnRestore").addEventListener("click", function () {
      TF.restoreTerrain(state);
      render();
    });
    $("btnCompare").addEventListener("click", function () {
      state.playing = false;
      $("btnPlay").textContent = "播放";
      TF.runCompare(state, 42);
      updateComparePanel();
      render();
    });
    $("btnExport").addEventListener("click", function () {
      TF.exportPNG(state);
    });
    $("speedSeg").addEventListener("click", function (ev) {
      const btn = ev.target.closest("button[data-speed]");
      if (!btn) return;
      state.speed = Number(btn.getAttribute("data-speed"));
      Array.prototype.forEach.call($("speedSeg").querySelectorAll("button"), function (b) {
        b.classList.toggle("active", b === btn);
      });
    });

    let profileDrag = null;
    canvas2d.addEventListener("mousedown", function (ev) {
      const g = pointerToGrid(ev);
      if (state.tool === "profile") {
        profileDrag = { a: { x: g.x, y: g.y } };
        TF.setProfileLine(state, profileDrag.a, profileDrag.a);
        render();
        return;
      }
      if (state.tool === "breach") {
        TF.breachAt(state, g.x, g.y);
        render();
        return;
      }
      if (state.tool === "levee") {
        if (!state.draftLevee) state.draftLevee = [];
        state.draftLevee.push({ x: g.x, y: g.y });
        render();
        return;
      }
      if (state.tool === "basin") {
        TF.addBasin(state, g.x, g.y, 5.5, 2.4);
        render();
      }
    });
    canvas2d.addEventListener("mousemove", function (ev) {
      const g = pointerToGrid(ev);
      if (profileDrag && state.tool === "profile") {
        TF.setProfileLine(state, profileDrag.a, { x: g.x, y: g.y });
      }
      const sample = TF.sampleHover(state, g.x, g.y);
      state.hover = sample;
      state.hoverSource = "2d";
      updateHoverPanel(sample);
      render();
    });
    window.addEventListener("mouseup", function () {
      profileDrag = null;
    });
    canvas2d.addEventListener("mouseleave", function () {
      if (state.hoverSource === "2d") {
        state.hover = null;
        updateHoverPanel(null);
        render();
      }
    });

    $("viewSeg").addEventListener("click", function (ev) {
      const btn = ev.target.closest("button[data-view]");
      if (!btn) return;
      state.viewMode = btn.getAttribute("data-view");
      render();
    });

    let drag3d = null;
    canvas3d.addEventListener("mousedown", function (ev) {
      drag3d = { x: ev.clientX, y: ev.clientY, yaw: state.yaw, pitch: state.pitch, panX: state.panX, panY: state.panY, shift: ev.shiftKey };
    });
    window.addEventListener("mousemove", function (ev) {
      if (!drag3d) return;
      const dx = ev.clientX - drag3d.x;
      const dy = ev.clientY - drag3d.y;
      if (drag3d.shift) {
        state.panX = drag3d.panX + dx * (window.devicePixelRatio || 1);
        state.panY = drag3d.panY + dy * (window.devicePixelRatio || 1);
      } else {
        state.yaw = drag3d.yaw + dx * 0.008;
        state.pitch = TF.clamp(drag3d.pitch + dy * 0.006, 0.35, 1.35);
      }
      render();
    });
    window.addEventListener("mouseup", function () {
      drag3d = null;
    });
    canvas3d.addEventListener("wheel", function (ev) {
      ev.preventDefault();
      state.zoom = TF.clamp(state.zoom * (ev.deltaY > 0 ? 0.92 : 1.08), 0.55, 2.4);
      render();
    }, { passive: false });
    canvas3d.addEventListener("mousemove", function (ev) {
      if (drag3d) return;
      const rect = canvas3d.getBoundingClientRect();
      const sx = (ev.clientX - rect.left) * (canvas3d.width / rect.width);
      const sy = (ev.clientY - rect.top) * (canvas3d.height / rect.height);
      const hit = TF.pick25(canvas3d, state, sx, sy);
      if (!hit) return;
      const sample = TF.sampleHover(state, hit.x, hit.y);
      state.hover = sample;
      state.hoverSource = "3d";
      updateHoverPanel(sample);
      render();
    });
    canvas3d.addEventListener("mouseleave", function () {
      if (state.hoverSource === "3d") {
        state.hover = null;
        updateHoverPanel(null);
        render();
      }
    });

    const profileCanvas = $("profileCanvas");
    profileCanvas.addEventListener("mousemove", function (ev) {
      const rect = profileCanvas.getBoundingClientRect();
      const sx = (ev.clientX - rect.left) * (profileCanvas.width / rect.width);
      const hit = TF.profileHoverAt(state, profileCanvas, sx);
      if (!hit) return;
      const sample = TF.sampleHover(state, hit.x, hit.y);
      state.hover = sample;
      updateHoverPanel(sample);
      render();
    });
    profileCanvas.addEventListener("mouseleave", function () {
      state.profileHover = null;
      render();
    });

    window.addEventListener("resize", render);
  }

  function boot() {
    bind();
    regenerate();
    if (TF.captureHydrologyBase) TF.captureHydrologyBase(state);
    const api = {
      ready: true,
      state: state,
      canvas2d: canvas2d,
      canvas3d: canvas3d,
      getDEM: function () {
        return Array.from(state.dem);
      },
      getWater: function () {
        return Array.from(state.water);
      },
      getPop: function () {
        return Array.from(state.pop);
      },
      getFacilities: function () {
        return state.facilities.map(function (f) {
          return Object.assign({}, f);
        });
      },
      getSettlements: function () {
        return state.settlements.map(function (s) {
          return Object.assign({}, s);
        });
      },
      generate: function (presetId, seed) {
        if (presetId) state.presetId = presetId;
        if (seed != null) state.seed = seed >>> 0;
        regenerate();
        return api.inspect();
      },
      setPreset: function (id) {
        state.presetId = id;
        state.seed = TF.PRESETS[id].seed;
        regenerate();
      },
      setSeed: function (seed) {
        state.seed = seed >>> 0;
        regenerate();
      },
      hoverGrid: function (x, y) {
        const sample = TF.sampleHover(state, x, y);
        state.hover = sample;
        updateHoverPanel(sample);
        render();
        return sample;
      },
      getHover: function () {
        return state.hover;
      },
      getContours: function () {
        if (!state.contours.major.length && TF.rebuildContours) TF.rebuildContours(state);
        return {
          minor: state.contours.minor.length,
          major: state.contours.major.length,
          labels: state.contours.labels.length,
          minorSegs: state.contours.minor.reduce(function (s, p) { return s + p.segments.length; }, 0),
          majorSegs: state.contours.major.reduce(function (s, p) { return s + p.segments.length; }, 0),
        };
      },
      setHillshade: function (azimuth, altitude) {
        if (azimuth != null) state.hillAzimuth = azimuth;
        if (altitude != null) state.hillAltitude = altitude;
        $("azInput").value = String(state.hillAzimuth);
        $("altInput").value = String(state.hillAltitude);
        $("azVal").textContent = state.hillAzimuth + "°";
        $("altVal").textContent = state.hillAltitude + "°";
        state._hillKey = "";
        render();
        return api.getHillshade();
      },
      getHillshade: function () {
        return { azimuth: state.hillAzimuth, altitude: state.hillAltitude };
      },
      setColorMode: function (mode) {
        state.colorMode = mode;
        state.compareView = false;
        render();
        return state.colorMode;
      },
      getColorMode: function () {
        return state.colorMode;
      },
      setViewMode: function (mode) {
        state.viewMode = mode;
        render();
        return state.viewMode;
      },
      getView: function () {
        return {
          mode: state.viewMode,
          yaw: state.yaw,
          pitch: state.pitch,
          zoom: state.zoom,
        };
      },
      setCamera: function (yaw, pitch, zoom) {
        if (yaw != null) state.yaw = yaw;
        if (pitch != null) state.pitch = pitch;
        if (zoom != null) state.zoom = zoom;
        render();
        return api.getView();
      },
      hover3D: function (x, y) {
        const sample = TF.sampleHover(state, x, y);
        state.hover = sample;
        state.hoverSource = "3d";
        updateHoverPanel(sample);
        render();
        return sample;
      },
      setTool: function (tool) {
        state.tool = tool;
        Array.prototype.forEach.call($("toolCol").querySelectorAll("button"), function (b) {
          b.classList.toggle("active", b.getAttribute("data-tool") === tool);
        });
        return state.tool;
      },
      setProfile: function (ax, ay, bx, by) {
        TF.setProfileLine(state, { x: ax, y: ay }, { x: bx, y: by });
        render();
        return api.getProfileStats();
      },
      getProfile: function () {
        return state.profile;
      },
      getProfileStats: function () {
        TF.rebuildProfile(state);
        return state.profile && state.profile.stats;
      },
      setRain: function (v) {
        state.rainMmH = v;
        $("rainInput").value = String(v);
        $("rainVal").textContent = v + " mm/h";
        return state.rainMmH;
      },
      setScenario: function (id) {
        state.scenario = id;
        $("scenarioSelect").value = id;
        return state.scenario;
      },
      setInflow: function (v) {
        state.inflow = v;
        $("inflowInput").value = String(v);
        $("inflowVal").textContent = String(v);
        return state.inflow;
      },
      setInfiltration: function (v) {
        state.infiltration = v;
        $("infInput").value = String(v);
        $("infVal").textContent = v + " mm/h";
        return state.infiltration;
      },
      breachAt: function (x, y) {
        const r = TF.breachAt(state, x, y);
        render();
        return r;
      },
      getBreaches: function () {
        return state.breaches.map(function (b) {
          return Object.assign({}, b);
        });
      },
      pause: function () {
        state.playing = false;
        return state.playing;
      },
      play: function () {
        state.playing = true;
        $("btnPlay").textContent = "暂停";
        return state.playing;
      },
      step: function () {
        state.playing = false;
        $("btnPlay").textContent = "播放";
        TF.tickHydrology(state, 1);
        render();
        return api.getKPI();
      },
      setSpeed: function (v) {
        state.speed = v;
        Array.prototype.forEach.call($("speedSeg").querySelectorAll("button"), function (b) {
          b.classList.toggle("active", Number(b.getAttribute("data-speed")) === v);
        });
        return state.speed;
      },
      resetSim: function () {
        TF.resetHydrology(state);
        render();
        return api.getKPI();
      },
      getKPI: function () {
        return TF.computeKPI(state);
      },
      getAlerts: function () {
        TF.computeKPI(state);
        return state.alerts.slice();
      },
      getTimeSeries: function () {
        return state.kpiHistory.slice();
      },
      isPlaying: function () {
        return state.playing;
      },
      getSpeed: function () {
        return state.speed;
      },
      addLevee: function (pts, height) {
        const wall = TF.addLevee(state, pts, height || state.wallHeight);
        render();
        return wall;
      },
      addBasin: function (x, y, radius, depth) {
        const basin = TF.addBasin(state, x, y, radius, depth);
        render();
        return basin;
      },
      restoreTerrain: function () {
        TF.restoreTerrain(state);
        render();
        return true;
      },
      runCompare: function (steps) {
        const cmp = TF.runCompare(state, steps || 36);
        updateComparePanel();
        render();
        return {
          areaReduced: cmp.areaReduced,
          areaReducedPct: cmp.areaReducedPct,
          popSaved: cmp.popSaved,
          facSaved: cmp.facSaved,
          baseArea: cmp.baseKPI.areaKm2,
          planArea: cmp.planKPI.areaKm2,
        };
      },
      getCompare: function () {
        return state.compare
          ? {
              areaReduced: state.compare.areaReduced,
              areaReducedPct: state.compare.areaReducedPct,
              popSaved: state.compare.popSaved,
              facSaved: state.compare.facSaved,
              compareView: state.compareView,
            }
          : null;
      },
      exportPNG: function () {
        return TF.exportPNG(state);
      },
      getLevees: function () {
        return state.leveesDrawn.slice();
      },
      getBasins: function () {
        return state.basinsDrawn.slice();
      },
      simTick: function (n) {
        const steps = n || 1;
        for (let i = 0; i < steps; i++) TF.tickHydrology(state, 1);
        render();
        return { simTime: state.simTime, waterSum: api.waterSum() };
      },
      waterSum: function () {
        let s = 0;
        for (let i = 0; i < state.water.length; i++) s += state.water[i];
        return s;
      },
      getSimTime: function () {
        return state.simTime;
      },
      hoverProfile: function (t) {
        TF.rebuildProfile(state);
        const samples = state.profile.samples;
        const idx = Math.round(TF.clamp(t, 0, 1) * (samples.length - 1));
        state.profileHover = samples[idx];
        const sample = TF.sampleHover(state, samples[idx].x, samples[idx].y);
        state.hover = sample;
        updateHoverPanel(sample);
        render();
        return state.profileHover;
      },
      canvas3dStats: function () {
        const ctx = canvas3d.getContext("2d");
        const data = ctx.getImageData(0, 0, canvas3d.width, canvas3d.height).data;
        let nonBlank = 0;
        const colors = new Set();
        for (let i = 0; i < data.length; i += 16) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          if (r + g + b > 24) nonBlank++;
          colors.add((r >> 3) + "," + (g >> 3) + "," + (b >> 3));
        }
        return { nonBlank: nonBlank, colors: colors.size, width: canvas3d.width, height: canvas3d.height };
      },
      inspect: function () {
        let riverCells = 0;
        let seaCells = 0;
        let pop = 0;
        let wet = 0;
        for (let i = 0; i < state.dem.length; i++) {
          if (state.river[i]) riverCells++;
          if (state.sea[i]) seaCells++;
          pop += state.pop[i];
          if (state.water[i] > TF.FLOOD_DEPTH_M) wet++;
        }
        return {
          presetId: state.presetId,
          presetName: TF.PRESETS[state.presetId].name,
          seed: state.seed,
          n: TF.N,
          cellM: TF.CELL_M,
          elevMin: state.elevMin,
          elevMax: state.elevMax,
          riverCells: riverCells,
          seaCells: seaCells,
          facilities: state.facilities.length,
          settlements: state.settlements.length,
          population: pop,
          wetCells: wet,
          facilityTypes: state.facilities.map(function (f) {
            return f.type;
          }),
        };
      },
      canvasStats: function () {
        const ctx = canvas2d.getContext("2d");
        const { width, height } = canvas2d;
        const data = ctx.getImageData(0, 0, width, height).data;
        let nonBlank = 0;
        const colors = new Set();
        for (let i = 0; i < data.length; i += 16) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          if (r + g + b > 24) nonBlank++;
          colors.add((r >> 3) + "," + (g >> 3) + "," + (b >> 3));
        }
        const corner = [data[0], data[1], data[2]];
        return { nonBlank: nonBlank, colors: colors.size, corner: corner, width: width, height: height };
      },
      render: render,
    };
    global.TopoFlood = api;
    let lastTick = 0;
    requestAnimationFrame(function loop(ts) {
      if (TF.tickHydrology && state.playing && ts - lastTick > 110) {
        TF.tickHydrology(state, state.speed);
        lastTick = ts;
        render();
      } else if (!state.playing) {
        render();
      }
      requestAnimationFrame(loop);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window);
