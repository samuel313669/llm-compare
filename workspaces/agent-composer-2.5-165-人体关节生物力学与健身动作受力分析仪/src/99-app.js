(function () {
  "use strict";
  const { clamp, fmtN } = window.BM;
  const { EXERCISES, MUSCLES } = window.BMAnthro;
  const { solvePose, phaseLabel } = window.BMKin;
  const { solveDynamics, boundaryHint } = window.BMDyn;
  const { renderFrame } = window.BMRender;
  const { drawScope, updateMuscleBars, updateMetrics, pushHistory } = window.BMCharts;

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
  let raf = 0;
  let lastT = 0;
  let phaseVel = 0;

  function $(id) {
    return document.getElementById(id);
  }

  function resize() {
    if (!canvas) return;
    const wrap = canvas.parentElement;
    const dpr = Math.min(devicePixelRatio || 1, 2);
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

  function syncControlsFromState() {
    $("slLoad").value = state.params.load;
    $("slTorso").value = state.params.torsoLean;
    $("slKnee").value = state.params.kneeTravel;
    $("slStance").value = state.params.stance;
    $("valLoad").textContent = state.params.load + " kg";
    $("valTorso").textContent = state.params.torsoLean + "°";
    $("valKnee").textContent = state.params.kneeTravel + " cm";
    $("valStance").textContent = (state.params.stance / 100).toFixed(2);
    $("phaseSlider").value = Math.round(state.phase * 1000);
    $("speedSelect").value = String(state.speed);
    $("playBtn").textContent = state.playing ? "⏸" : "▶";
    $("playBtn").setAttribute("aria-pressed", state.playing ? "true" : "false");
    document.querySelectorAll(".ex-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.exercise === state.exercise);
    });
    $("cmpStandard").classList.toggle("active", state.params.compare === "standard");
    $("cmpComp").classList.toggle("active", state.params.compare === "compensated");
  }

  function updateKpi(pose, dyn) {
    $("kpiExercise").textContent = EXERCISES[state.exercise].label;
    $("kpiPhase").textContent = fmtN(state.phase * 100, 0) + "%";
    $("kpiPhaseName").textContent = pose.phaseName;
    $("phaseLabelName").textContent = pose.phaseName;
    const riskEl = document.querySelector('[data-kpi="risk"]');
    const labels = { safe: "安全绿区", caution: "谨慎琥珀", danger: "高风险红区" };
    $("kpiRisk").textContent = labels[dyn.lumbar.risk];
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
    $("hudMetrics").innerHTML = `相位 ${pose.phaseName}<br>GRF ${fmtN(dyn.grf.y, 0)} N`;
  }

  function tick(now) {
    if (!lastT) lastT = now;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    const prevPhase = state.phase;
    if (state.playing) {
      const rate = state.speed / (state.exercise === "run" ? 1.8 : 2.6);
      state.phase = (state.phase + dt * rate) % 1;
      state.scroll += dt * 120 * state.speed;
    }
    phaseVel = (state.phase - prevPhase + (state.phase < prevPhase ? 1 : 0)) / dt;

    readLayers();
    const pose = solvePose(state);
    const dyn = solveDynamics(pose, state.params, state.exercise, state.phase, phaseVel);
    state.lastPose = pose;
    state.lastDyn = dyn;
    pushHistory(state, dyn);

    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderFrame(ctx, w, h, pose, dyn, state.layers, state.scroll);
    drawScope(scopeCanvas, state, dyn);
    updateMuscleBars($("muscleBars"), dyn.muscles);
    updateMetrics($("metricDl"), dyn);
    updateKpi(pose, dyn);
    $("phaseSlider").value = Math.round(state.phase * 1000);

    raf = requestAnimationFrame(tick);
  }

  function bindUi() {
    $("playBtn").addEventListener("click", () => {
      state.playing = !state.playing;
      syncControlsFromState();
    });
    $("speedSelect").addEventListener("change", (e) => {
      state.speed = parseFloat(e.target.value);
    });
    $("phaseSlider").addEventListener("input", (e) => {
      state.phase = parseInt(e.target.value, 10) / 1000;
    });
    const bindSl = (id, key, fmt) => {
      $(id).addEventListener("input", (e) => {
        const v = parseFloat(e.target.value);
        state.params[key] = v;
        $(fmt.el).textContent = fmt.fn(v);
      });
    };
    bindSl("slLoad", "load", { el: "valLoad", fn: (v) => v + " kg" });
    bindSl("slTorso", "torsoLean", { el: "valTorso", fn: (v) => v + "°" });
    bindSl("slKnee", "kneeTravel", { el: "valKnee", fn: (v) => v + " cm" });
    bindSl("slStance", "stance", { el: "valStance", fn: (v) => (v / 100).toFixed(2) });

    document.querySelectorAll(".ex-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.exercise = btn.dataset.exercise;
        state.history = [];
        syncControlsFromState();
      });
    });
    $("cmpStandard").addEventListener("click", () => {
      state.params.compare = "standard";
      state.params.torsoLean = state.exercise === "squat" ? 12 : state.params.torsoLean;
      syncControlsFromState();
      const dyn = recomputePoseDyn();
      $("boundaryHint").textContent = boundaryHint(state.params, state.exercise, dyn);
    });
    $("cmpComp").addEventListener("click", () => {
      state.params.compare = "compensated";
      if (state.exercise === "squat") state.params.torsoLean = 38;
      else if (state.exercise === "deadlift") state.params.torsoLean = 48;
      syncControlsFromState();
      const dyn = recomputePoseDyn();
      $("boundaryHint").textContent = boundaryHint(state.params, state.exercise, dyn);
    });
    ["lyMoment", "lyCom", "lyTorque", "lyMuscle"].forEach((id) => {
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
      params: { ...state.params },
      layers: { ...state.layers },
      dynamics: state.lastDyn,
      pose: state.lastPose,
      muscleIds: MUSCLES.map((m) => m.id),
      history: state.history.slice(),
    };
  }

  function advancePhase(dp) {
    state.phase = (state.phase + dp + 1) % 1;
    return state.phase;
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
    pushHistory(state, state.lastDyn);
    return state.lastDyn;
  }

  function setExercise(id) {
    if (EXERCISES[id]) state.exercise = id;
    state.history = [];
    recomputePoseDyn();
    syncControlsFromState();
    return state.exercise;
  }

  function setPhase(p) {
    state.phase = clamp(p, 0, 1);
    return state.phase;
  }

  function setParams(partial) {
    Object.assign(state.params, partial);
    syncControlsFromState();
    const dyn = recomputePoseDyn();
    $("boundaryHint").textContent = boundaryHint(state.params, state.exercise, dyn);
    return state.params;
  }

  function init() {
    canvas = $("mainCanvas");
    scopeCanvas = $("scopeCanvas");
    ctx = canvas.getContext("2d");
    bindUi();
    syncControlsFromState();
    resize();
    window.BioMech = {
      ready: false,
      version: "1.0.0",
      MUSCLES,
      EXERCISES,
      getState,
      setExercise,
      setPhase,
      setParams,
      advancePhase,
      solveOnce: () => {
        const pose = solvePose(state);
        const dyn = solveDynamics(pose, state.params, state.exercise, state.phase, phaseVel);
        pushHistory(state, dyn);
        state.lastPose = pose;
        state.lastDyn = dyn;
        return dyn;
      },
    };
    window.BioMechAPI = {
      getJointPositions: () => {
        const p = state.lastPose;
        if (!p) return [];
        return Object.entries(p.joints).map(([name, pt]) => ({ name, x: pt.x, y: pt.y }));
      },
      getSegmentLengths: () => state.lastPose,
    };
    requestAnimationFrame((t) => {
      lastT = t;
      window.BioMech.ready = true;
      raf = requestAnimationFrame(tick);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();