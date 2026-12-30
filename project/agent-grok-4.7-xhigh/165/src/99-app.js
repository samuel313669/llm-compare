(function () {
  "use strict";
  const { clamp, fmtN } = window.BM;
  const { EXERCISES, MUSCLES } = window.BMAnthro;
  const { solvePose, phaseTicks } = window.BMKin;
  const { solveDynamics, boundaryHint, sliderMeta } = window.BMDyn;
  const { renderFrame } = window.BMRender;
  const { drawScope, updateMuscleBars, updateMetrics, pushHistory, ensureBars } = window.BMCharts;

  const state = {
    exercise: "squat",
    phase: 0.08,
    playing: true,
    speed: 0.35,
    params: {
      load: 80,
      torsoLean: 12,
      kneeTravel: 4,
      stance: 100,
      compare: "standard",
    },
    layers: { moment: true, com: true, torque: true, muscle: true },
    history: [],
    scroll: 0,
    lastDyn: null,
    lastPose: null,
  };

  let canvas, ctx, scopeCanvas;
  let lastT = 0;
  let phaseVel = 0;

  function $(id) {
    return document.getElementById(id);
  }

  function resize() {
    if (!canvas) return;
    const wrap = canvas.parentElement;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(wrap.clientWidth * dpr);
    canvas.height = Math.floor(wrap.clientHeight * dpr);
    canvas.style.width = wrap.clientWidth + "px";
    canvas.style.height = wrap.clientHeight + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function readLayers() {
    state.layers.moment = $("lyMoment").checked;
    state.layers.com = $("lyCom").checked;
    state.layers.torque = $("lyTorque").checked;
    state.layers.muscle = $("lyMuscle").checked;
  }

  function applySliderMeta() {
    const meta = sliderMeta(state.exercise);
    $("lblLoad").textContent = meta.load;
    $("lblTorso").textContent = meta.torso;
    $("lblKnee").textContent = meta.knee;
    $("lblStance").textContent = meta.stance;
  }

  function renderTicks() {
    const ticks = phaseTicks(state.exercise);
    $("phaseTicks").innerHTML = ticks.map(function (t) {
      return "<span>" + t.name + "</span>";
    }).join("");
  }

  function syncControlsFromState() {
    $("slLoad").value = state.params.load;
    $("slTorso").value = state.params.torsoLean;
    $("slKnee").value = state.params.kneeTravel;
    $("slStance").value = state.params.stance;
    $("valLoad").textContent = state.exercise === "run"
      ? state.params.load + " idx"
      : state.params.load + " kg";
    $("valTorso").textContent = state.params.torsoLean + "°";
    $("valKnee").textContent = state.params.kneeTravel + " cm";
    $("valStance").textContent = (state.params.stance / 100).toFixed(2);
    $("phaseSlider").value = Math.round(state.phase * 1000);
    $("speedSelect").value = String(state.speed);
    $("playBtn").textContent = state.playing ? "暂停" : "播放";
    $("playBtn").setAttribute("aria-pressed", state.playing ? "true" : "false");
    document.querySelectorAll(".ex-btn").forEach(function (b) {
      b.classList.toggle("active", b.dataset.exercise === state.exercise);
    });
    $("cmpStandard").classList.toggle("active", state.params.compare === "standard");
    $("cmpComp").classList.toggle("active", state.params.compare === "compensated");
    applySliderMeta();
    renderTicks();
  }

  function compareNote() {
    if (state.params.compare === "compensated") {
      if (state.exercise === "deadlift") return "代偿：杠铃远离小腿，腰椎力臂被拉长。";
      if (state.exercise === "bench") return "代偿：肩胛松散、杠铃路径漂移，肩肘负荷上升。";
      if (state.exercise === "run") return "代偿：过度前倾与沉重落地，冲击峰值升高。";
      return "代偿：过度前倾弓背，十余度倾角即可抬高 L5/S1 压力。";
    }
    if (state.exercise === "deadlift") return "标准：杠铃贴身起拉，伸髋主导，脊柱保持中立。";
    if (state.exercise === "bench") return "标准：肩胛后缩贴凳，杠铃沿竖直路径触胸上推。";
    if (state.exercise === "run") return "标准：轻落地、短支撑，骨盆稳定。";
    return "标准直背：腰椎力臂较短，压缩载荷可控。";
  }

  function updateKpi(pose, dyn) {
    $("kpiExercise").textContent = EXERCISES[state.exercise].label;
    $("kpiPhase").textContent = fmtN(state.phase * 100, 0) + "%";
    $("kpiPhaseName").textContent = pose.phaseName;
    $("phaseLabelName").textContent = pose.phaseName;
    const riskEl = document.querySelector('[data-kpi="risk"]');
    const labels = { safe: "安全绿区", caution: "谨慎琥珀", danger: "高风险红区" };
    $("kpiRisk").textContent = labels[dyn.lumbar.risk] || "—";
    riskEl.classList.remove("risk-safe", "risk-caution", "risk-danger");
    riskEl.classList.add("risk-" + dyn.lumbar.risk);
    const tips = {
      squat: "杠铃轨迹穿过足底支撑面投影，膝髋同步折叠。",
      deadlift: "杠铃贴身，伸髋主导，避免圆背剪切腰椎。",
      bench: "肩胛后缩贴凳，肘腕对线，杠触胸后垂直上推。",
      run: "落地轻、支撑短，骨盆稳定避免过度前倾。",
    };
    $("kpiTip").textContent = tips[state.exercise];
    $("boundaryHint").textContent = boundaryHint(state.params, state.exercise, dyn);
    $("compareNote").textContent = compareNote();
    $("hudMetrics").innerHTML =
      "相位 " + pose.phaseName +
      "<br>GRF " + fmtN(dyn.grf.y, 0) + " N · " + fmtN(dyn.grf.bw, 2) + "×BW" +
      "<br>L5/S1 " + fmtN(dyn.lumbar.compression, 0) + " N";
  }

  function recomputePoseDyn() {
    state.lastPose = solvePose(state);
    state.lastDyn = solveDynamics(
      state.lastPose,
      state.params,
      state.exercise,
      state.phase,
      phaseVel
    );
    return state.lastDyn;
  }

  function paint(now) {
    readLayers();
    const pose = state.lastPose || solvePose(state);
    const dyn = state.lastDyn || solveDynamics(pose, state.params, state.exercise, state.phase, phaseVel);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderFrame(ctx, w, h, pose, dyn, state.layers, state.scroll, now || 0);
    drawScope(scopeCanvas, state, dyn);
    updateMuscleBars($("muscleBars"), dyn.muscles);
    updateMetrics($("metricDl"), dyn);
    updateKpi(pose, dyn);
    $("phaseSlider").value = Math.round(state.phase * 1000);
  }

  function tick(now) {
    if (!lastT) lastT = now;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    const prevPhase = state.phase;
    if (state.playing) {
      const cycle = EXERCISES[state.exercise].cycle;
      state.phase = (state.phase + (dt * state.speed) / cycle) % 1;
      state.scroll += dt * 140 * state.speed;
    }
    phaseVel = (state.phase - prevPhase + (state.phase < prevPhase ? 1 : 0)) / Math.max(dt, 1e-4);
    recomputePoseDyn();
    pushHistory(state, state.lastDyn);
    paint(now);
    requestAnimationFrame(tick);
  }

  function bindUi() {
    $("playBtn").addEventListener("click", function () {
      state.playing = !state.playing;
      syncControlsFromState();
    });
    $("speedSelect").addEventListener("change", function (e) {
      state.speed = parseFloat(e.target.value);
    });
    $("phaseSlider").addEventListener("input", function (e) {
      state.phase = parseInt(e.target.value, 10) / 1000;
      recomputePoseDyn();
    });
    function bindSl(id, key, fmt) {
      $(id).addEventListener("input", function (e) {
        const v = parseFloat(e.target.value);
        state.params[key] = v;
        $(fmt.el).textContent = fmt.fn(v);
        recomputePoseDyn();
        $("boundaryHint").textContent = boundaryHint(state.params, state.exercise, state.lastDyn);
      });
    }
    bindSl("slLoad", "load", {
      el: "valLoad",
      fn: function (v) { return state.exercise === "run" ? v + " idx" : v + " kg"; },
    });
    bindSl("slTorso", "torsoLean", { el: "valTorso", fn: function (v) { return v + "°"; } });
    bindSl("slKnee", "kneeTravel", { el: "valKnee", fn: function (v) { return v + " cm"; } });
    bindSl("slStance", "stance", { el: "valStance", fn: function (v) { return (v / 100).toFixed(2); } });

    document.querySelectorAll(".ex-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setExercise(btn.dataset.exercise);
      });
    });
    $("cmpStandard").addEventListener("click", function () {
      state.params.compare = "standard";
      if (state.exercise === "squat") state.params.torsoLean = 12;
      if (state.exercise === "deadlift") state.params.torsoLean = 18;
      syncControlsFromState();
      recomputePoseDyn();
    });
    $("cmpComp").addEventListener("click", function () {
      state.params.compare = "compensated";
      if (state.exercise === "squat") state.params.torsoLean = 38;
      else if (state.exercise === "deadlift") state.params.torsoLean = 46;
      syncControlsFromState();
      recomputePoseDyn();
    });
    ["lyMoment", "lyCom", "lyTorque", "lyMuscle"].forEach(function (id) {
      $(id).addEventListener("change", readLayers);
    });
    window.addEventListener("resize", resize);
  }

  function getState() {
    return {
      exercise: state.exercise,
      phase: state.phase,
      playing: state.playing,
      speed: state.speed,
      params: {
        load: state.params.load,
        torsoLean: state.params.torsoLean,
        kneeTravel: state.params.kneeTravel,
        stance: state.params.stance,
        compare: state.params.compare,
      },
      layers: {
        moment: state.layers.moment,
        com: state.layers.com,
        torque: state.layers.torque,
        muscle: state.layers.muscle,
      },
      dynamics: state.lastDyn,
      pose: state.lastPose,
      muscleIds: MUSCLES.map(function (m) { return m.id; }),
      history: state.history.slice(),
    };
  }

  function setExercise(id) {
    if (EXERCISES[id]) state.exercise = id;
    state.history = [];
    if (id === "deadlift" && state.params.compare === "standard") state.params.torsoLean = 18;
    if (id === "squat" && state.params.compare === "standard") state.params.torsoLean = 12;
    if (id === "run") state.params.torsoLean = 10;
    if (id === "bench") state.params.torsoLean = 14;
    recomputePoseDyn();
    syncControlsFromState();
    return state.exercise;
  }

  function setPhase(p) {
    state.phase = clamp(p, 0, 1);
    recomputePoseDyn();
    return state.phase;
  }

  function setPlaying(v) {
    state.playing = !!v;
    syncControlsFromState();
    return state.playing;
  }

  function setParams(partial) {
    Object.keys(partial || {}).forEach(function (k) {
      state.params[k] = partial[k];
    });
    syncControlsFromState();
    const dyn = recomputePoseDyn();
    $("boundaryHint").textContent = boundaryHint(state.params, state.exercise, dyn);
    return state.params;
  }

  function init() {
    canvas = $("mainCanvas");
    scopeCanvas = $("scopeCanvas");
    ctx = canvas.getContext("2d");
    ensureBars($("muscleBars"));
    bindUi();
    syncControlsFromState();
    resize();
    recomputePoseDyn();
    window.BioMech = {
      ready: false,
      version: "1.0.0",
      MUSCLES: MUSCLES,
      EXERCISES: EXERCISES,
      getState: getState,
      setExercise: setExercise,
      setPhase: setPhase,
      setPlaying: setPlaying,
      setParams: setParams,
      solveOnce: function () {
        const dyn = recomputePoseDyn();
        pushHistory(state, dyn);
        paint(performance.now());
        return dyn;
      },
    };
    window.BioMechAPI = {
      getJointPositions: function () {
        const p = state.lastPose;
        if (!p) return [];
        return Object.keys(p.joints).map(function (name) {
          return { name: name, x: p.joints[name].x, y: p.joints[name].y };
        });
      },
      getSegmentLengths: function () {
        const p = state.lastPose || solvePose(state);
        return p.lengths;
      },
    };
    requestAnimationFrame(function (t) {
      lastT = t;
      window.BioMech.ready = true;
      requestAnimationFrame(tick);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
