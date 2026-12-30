function knobNorm(spec, value) {
  if (spec.exp) {
    const min = Math.log(spec.min);
    const max = Math.log(spec.max);
    return (Math.log(Math.max(spec.min, value)) - min) / (max - min);
  }
  return (value - spec.min) / (spec.max - spec.min);
}

function knobFromNorm(spec, n) {
  const t = Math.min(1, Math.max(0, n));
  if (spec.exp) {
    const min = Math.log(spec.min);
    const max = Math.log(spec.max);
    return Math.exp(min + t * (max - min));
  }
  return spec.min + t * (spec.max - spec.min);
}

function quantizeKnob(spec, value) {
  const stepped = Math.round(value / spec.step) * spec.step;
  return Math.min(spec.max, Math.max(spec.min, stepped));
}

function renderKnobFace(el, spec, value) {
  const n = knobNorm(spec, value);
  const ang = -135 + n * 270;
  const svg = el.querySelector("svg");
  const ptr = svg.querySelector(".ptr");
  const arc = svg.querySelector(".arc");
  ptr.setAttribute("transform", `rotate(${ang} 20 20)`);
  const r = 15;
  const a0 = (-135 * Math.PI) / 180;
  const a1 = ((-135 + n * 270) * Math.PI) / 180;
  const x0 = 20 + r * Math.cos(a0);
  const y0 = 20 + r * Math.sin(a0);
  const x1 = 20 + r * Math.cos(a1);
  const y1 = 20 + r * Math.sin(a1);
  const large = n > 0.5 ? 1 : 0;
  arc.setAttribute("d", `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`);
  el.querySelector(".knob-val").textContent = spec.fmt(value);
}

function setKnobValue(id, value, fromUi) {
  const spec = KNOB_SPECS[id];
  state.knobs[id] = quantizeKnob(spec, value);
  const el = document.querySelector(`.knob[data-knob="${id}"]`);
  if (el) renderKnobFace(el, spec, state.knobs[id]);
  if (id === "revSize" || id === "revDecay" || id === "revTone") updateImpulse(false);
  syncAudioParams();
  drawVcfPlot();
  drawEnvPlot();
  if (fromUi) unlockAudio();
}

function buildKnobs() {
  Object.entries(KNOB_SPECS).forEach(([id, spec]) => {
    const host = document.getElementById(spec.container);
    if (!host) return;
    const el = document.createElement("div");
    el.className = `knob ${spec.size || ""}`.trim();
    el.dataset.knob = id;
    el.innerHTML = `
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="16" fill="#15191f" stroke="#3a414c" stroke-width="1.2"/>
        <path class="arc" d="" fill="none" stroke="${spec.color}" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="20" cy="20" r="11" fill="#2a313a"/>
        <line class="ptr" x1="20" y1="20" x2="20" y2="10" stroke="#f2f5f8" stroke-width="1.6" stroke-linecap="round"/>
      </svg>
      <span class="knob-label">${spec.label}</span>
      <span class="knob-val"></span>`;
    host.appendChild(el);
    renderKnobFace(el, spec, state.knobs[id] ?? spec.def);

    let dragging = false;
    let startY = 0;
    let startN = 0;
    el.addEventListener("pointerdown", (e) => {
      dragging = true;
      startY = e.clientY;
      startN = knobNorm(spec, state.knobs[id]);
      el.setPointerCapture(e.pointerId);
      unlockAudio();
      e.preventDefault();
    });
    el.addEventListener("pointermove", (e) => {
      const tip = document.getElementById("knob-tip");
      tip.classList.remove("hidden");
      tip.style.left = `${e.clientX + 12}px`;
      tip.style.top = `${e.clientY + 12}px`;
      tip.textContent = `${spec.label} ${spec.fmt(state.knobs[id])}`;
      if (!dragging) return;
      const fine = e.shiftKey ? 0.18 : 1;
      const next = startN + ((startY - e.clientY) / 140) * fine;
      setKnobValue(id, knobFromNorm(spec, next), true);
    });
    el.addEventListener("pointerup", () => { dragging = false; });
    el.addEventListener("pointerleave", () => {
      document.getElementById("knob-tip").classList.add("hidden");
    });
    el.addEventListener("dblclick", () => setKnobValue(id, spec.def, true));
  });
}

function buildJacks() {
  JACK_DEFS.forEach((j) => {
    const host = document.getElementById(`jacks-${j.mod}`);
    if (!host) return;
    const el = document.createElement("div");
    el.className = `jack ${j.dir} ${j.type}`;
    el.dataset.jack = j.id;
    el.title = j.desc;
    el.innerHTML = `<span class="jack-hole"></span><span class="jack-label">${j.label}</span>`;
    host.appendChild(el);
  });
}

function buildShMeter() {
  const meter = document.getElementById("sh-meter");
  meter.innerHTML = "";
  for (let i = 0; i < 10; i++) meter.appendChild(document.createElement("i"));
}

function scalePitch(semi) {
  const scale = SCALES[state.switches.seqScale] || SCALES.chrom;
  let best = scale[0];
  let bestD = 99;
  scale.forEach((n) => {
    const d = Math.abs(n - semi);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  });
  return best;
}

function renderSequencer() {
  const grid = document.getElementById("seq-grid");
  grid.innerHTML = "";
  for (let i = 0; i < 16; i++) {
    const st = state.steps[i];
    const col = document.createElement("div");
    col.className = "step-col" + (i === state.currentStep && state.switches.seqRunning ? " now" : "");
    col.innerHTML = `
      <span class="step-led"></span>
      <input class="step-pitch" type="range" min="0" max="12" value="${st.p}" aria-label="步进${i + 1}音高">
      <div class="step-toggles">
        <button type="button" class="${st.g ? "on g" : ""}" data-k="g">G</button>
        <button type="button" class="${st.s ? "on s" : ""}" data-k="s">S</button>
        <button type="button" class="${st.a ? "on a" : ""}" data-k="a">A</button>
      </div>
      <span class="step-idx">${i + 1}</span>`;
    col.querySelector(".step-pitch").addEventListener("input", (e) => {
      state.steps[i].p = Number(e.target.value);
    });
    col.querySelectorAll(".step-toggles button").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = btn.dataset.k;
        state.steps[i][k] = state.steps[i][k] ? 0 : 1;
        renderSequencer();
      });
    });
    grid.appendChild(col);
  }
  document.getElementById("seq-len-btn").textContent = `${state.switches.seqLen} STEP`;
  document.getElementById("seq-scale").value = state.switches.seqScale;
  const run = document.getElementById("seq-run-btn");
  run.classList.toggle("active", !!state.switches.seqRunning);
  run.textContent = state.switches.seqRunning ? "■ RUN" : "▶ PLAY";
}

function stepDuration(stepIndex) {
  const base = 60 / Math.max(40, state.knobs.bpm) / 4;
  const swing = state.knobs.swing;
  if (stepIndex % 2 === 1) return base * (1 + swing);
  return base * (1 - swing * 0.5);
}

function fireSequencerStep() {
  const len = state.switches.seqLen || 16;
  const st = state.steps[state.currentStep % len];
  const semi = scalePitch(st.p);
  state.seqPitch = semi / 12;
  state.seqGate = st.g ? 1 : 0;
  state.seqAccent = st.a ? 1 : 0;
  setConst(audio.nodes.seqPitch, state.seqPitch, st.s ? 0.05 : 0.004);
  setConst(audio.nodes.seqGate, state.seqGate, 0.002);
  setConst(audio.nodes.seqAccent, state.seqAccent, 0.004);
  setConst(audio.nodes.seqClk, 1, 0.001);
  setTimeout(() => setConst(audio.nodes.seqClk, 0, 0.01), 30);
  if (st.g) {
    triggerEnvGate(true, false);
    const hold = stepDuration(state.currentStep) * state.knobs.gateLen * 1000;
    clearTimeout(state._gateOff);
    state._gateOff = setTimeout(() => {
      if (!state.manualGate && state.kbdHeld.size === 0) {
        setConst(audio.nodes.seqGate, 0, 0.01);
        triggerEnvGate(false, false);
      }
    }, hold);
  } else {
    triggerEnvGate(false, false);
  }
  document.getElementById("clk-led").classList.add("on");
  setTimeout(() => document.getElementById("clk-led").classList.remove("on"), 50);
  renderSequencer();
}

function tickSequencer(dt) {
  if (!state.switches.seqRunning) return;
  state.stepAccum += dt;
  const dur = stepDuration(state.currentStep);
  if (state.stepAccum >= dur) {
    state.stepAccum -= dur;
    state.currentStep = (state.currentStep + 1) % (state.switches.seqLen || 16);
    fireSequencerStep();
  }
}

function buildPiano() {
  const wrap = document.getElementById("piano-wrap");
  wrap.innerHTML = "";
  const whites = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24];
  const blacks = [
    { s: 1, i: 0 }, { s: 3, i: 1 }, { s: 6, i: 3 }, { s: 8, i: 4 }, { s: 10, i: 5 },
    { s: 13, i: 7 }, { s: 15, i: 8 }, { s: 18, i: 10 }, { s: 20, i: 11 }, { s: 22, i: 12 },
  ];
  const w = 100 / whites.length;
  whites.forEach((semi, i) => {
    const el = document.createElement("div");
    el.className = "white-key";
    el.dataset.semi = String(semi);
    el.style.left = `${i * w}%`;
    el.style.width = `${w}%`;
    el.textContent = semi % 12 === 0 ? "C" : "";
    wrap.appendChild(el);
  });
  blacks.forEach((b) => {
    const el = document.createElement("div");
    el.className = "black-key";
    el.dataset.semi = String(b.s);
    el.style.left = `${(b.i + 0.68) * w}%`;
    el.style.width = `${w * 0.62}%`;
    wrap.appendChild(el);
  });

  const press = (semi, el) => {
    unlockAudio();
    state.kbdHeld.add(semi);
    state.kbdPitch = ((state.kbdOctave - 4) * 12 + semi) / 12;
    triggerEnvGate(true, false);
    wrap.querySelectorAll(".held").forEach((k) => k.classList.remove("held"));
    el.classList.add("held");
    updateOscFrequencies(false);
  };
  const release = (semi) => {
    state.kbdHeld.delete(semi);
    if (state.kbdHeld.size === 0) {
      state.kbdPitch = null;
      if (!state.manualGate) triggerEnvGate(false, false);
      wrap.querySelectorAll(".held").forEach((k) => k.classList.remove("held"));
    }
  };
  wrap.querySelectorAll(".white-key, .black-key").forEach((el) => {
    el.addEventListener("pointerdown", (e) => {
      press(Number(el.dataset.semi), el);
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener("pointerenter", (e) => {
      if (e.buttons) press(Number(el.dataset.semi), el);
    });
    el.addEventListener("pointerup", () => release(Number(el.dataset.semi)));
  });
}

function syncSwitchUi() {
  document.querySelectorAll(".seg-row[data-group]").forEach((row) => {
    const g = row.dataset.group;
    row.querySelectorAll("[data-val]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.val === String(state.switches[g]));
    });
  });
  document.getElementById("val-osc1Oct").textContent = String(state.switches.osc1Oct);
  document.getElementById("val-osc2Oct").textContent = String(state.switches.osc2Oct);
  document.getElementById("lfo-sync-btn").textContent = state.switches.lfoSync ? "同步 CLK" : "自由 FREQ";
  document.getElementById("lfo-sync-btn").classList.toggle("active", !!state.switches.lfoSync);
  document.getElementById("lfo-div").value = String(state.switches.lfoDiv);
  document.getElementById("dly-sync-btn").textContent = state.switches.dlySync ? "SYNC" : "FREE";
  document.getElementById("dly-sync-btn").classList.toggle("active", !!state.switches.dlySync);
  document.getElementById("rev-type-btn").textContent = state.switches.revType === "plate" ? "PLATE" : "HALL";
  document.getElementById("trig-lock-btn").textContent = state.switches.trigLock ? "TRIG LOCK" : "TRIG FREE";
  document.getElementById("trig-lock-btn").classList.toggle("active", !!state.switches.trigLock);
  document.querySelectorAll(".preset-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.preset === state.presetId);
  });
}

function applyKnobUi() {
  Object.keys(KNOB_SPECS).forEach((id) => {
    const spec = KNOB_SPECS[id];
    const el = document.querySelector(`.knob[data-knob="${id}"]`);
    if (el) renderKnobFace(el, spec, state.knobs[id]);
  });
}

function loadPreset(id) {
  const p = PRESETS[id];
  if (!p) return;
  state.presetId = id;
  state.switches = clone(p.switches);
  state.knobs = clone(p.knobs);
  state.steps = clone(p.steps);
  state.currentStep = 0;
  state.stepAccum = 0;
  state.undoStack = [];
  document.getElementById("preset-badge").textContent = p.badge;
  document.getElementById("preset-desc").textContent = p.desc;
  applyKnobUi();
  syncSwitchUi();
  renderSequencer();
  setCablesFromPairs(p.cables);
  if (audio.ready) {
    rebuildOscillators();
    updateImpulse(true);
    syncAudioParams();
  }
  drawVcfPlot();
  drawEnvPlot();
}

function exportSnapshotJSON() {
  return JSON.stringify({
    presetId: state.presetId,
    knobs: state.knobs,
    switches: state.switches,
    steps: state.steps,
    cables: state.cables.map((c) => [c.from, c.to]),
    masterVol: state.masterVol,
  }, null, 2);
}

function importSnapshotJSON(raw) {
  const data = JSON.parse(raw);
  if (!data || !Array.isArray(data.cables)) throw new Error("快照缺少 cables 数组");
  if (data.presetId && PRESETS[data.presetId]) state.presetId = data.presetId;
  state.knobs = { ...clone(PRESETS.acid.knobs), ...(data.knobs || {}) };
  state.switches = { ...clone(PRESETS.acid.switches), ...(data.switches || {}) };
  if (Array.isArray(data.steps) && data.steps.length) state.steps = data.steps;
  if (typeof data.masterVol === "number") state.masterVol = data.masterVol;
  applyKnobUi();
  syncSwitchUi();
  renderSequencer();
  setCablesFromPairs(data.cables);
  if (audio.ready) {
    rebuildOscillators();
    updateImpulse(true);
    syncAudioParams();
  }
}

function bindEvents() {
  document.getElementById("audio-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    unlockAudio();
  });
  document.body.addEventListener("pointerdown", () => { unlockAudio(); }, { once: false });

  document.querySelectorAll(".preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => loadPreset(btn.dataset.preset));
  });
  document.getElementById("undo-cable-btn").addEventListener("click", undoCables);
  document.getElementById("clear-cables-btn").addEventListener("click", clearCables);
  document.getElementById("reset-btn").addEventListener("click", () => loadPreset(state.presetId));
  document.getElementById("cable-opacity").addEventListener("input", (e) => {
    const v = Number(e.target.value) / 100;
    state.cableOpacity = v;
    document.documentElement.style.setProperty("--cable-opacity", String(v));
  });
  document.getElementById("mute-btn").addEventListener("click", () => {
    state.muted = !state.muted;
    document.getElementById("mute-btn").setAttribute("aria-pressed", state.muted ? "true" : "false");
    document.getElementById("mute-btn").textContent = state.muted ? "已静音" : "静音";
    syncAudioParams();
  });
  document.getElementById("master-fader").addEventListener("input", (e) => {
    state.masterVol = Number(e.target.value) / 100;
    const db = state.masterVol <= 0.0001 ? "-inf" : (20 * Math.log10(state.masterVol)).toFixed(1);
    document.getElementById("master-db").textContent = `${db} dB`;
    syncAudioParams();
  });

  document.querySelectorAll(".seg-row[data-group]").forEach((row) => {
    row.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-val]");
      if (!btn) return;
      const g = row.dataset.group;
      state.switches[g] = btn.dataset.val;
      if (g === "osc1Wave" || g === "osc2Wave") {
        if (audio.ready) rebuildOscillators();
      }
      syncSwitchUi();
      syncAudioParams();
      drawVcfPlot();
    });
  });
  document.querySelectorAll("[data-oct]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.oct;
      const dir = Number(btn.dataset.dir);
      state.switches[key] = Math.max(-2, Math.min(2, (state.switches[key] || 0) + dir));
      syncSwitchUi();
      updateOscFrequencies(false);
    });
  });
  document.getElementById("lfo-sync-btn").addEventListener("click", () => {
    state.switches.lfoSync = !state.switches.lfoSync;
    syncSwitchUi();
    syncAudioParams();
  });
  document.getElementById("lfo-div").addEventListener("change", (e) => {
    state.switches.lfoDiv = e.target.value;
    syncAudioParams();
  });
  document.getElementById("dly-sync-btn").addEventListener("click", () => {
    state.switches.dlySync = !state.switches.dlySync;
    syncSwitchUi();
    syncAudioParams();
  });
  document.getElementById("rev-type-btn").addEventListener("click", () => {
    state.switches.revType = state.switches.revType === "hall" ? "plate" : "hall";
    syncSwitchUi();
    updateImpulse(true);
  });
  document.getElementById("trig-lock-btn").addEventListener("click", () => {
    state.switches.trigLock = !state.switches.trigLock;
    syncSwitchUi();
  });

  const gateBtn = document.getElementById("manual-gate-btn");
  const gateOn = () => {
    unlockAudio();
    gateBtn.classList.add("held");
    triggerEnvGate(true, true);
  };
  const gateOff = () => {
    gateBtn.classList.remove("held");
    triggerEnvGate(false, true);
  };
  gateBtn.addEventListener("pointerdown", gateOn);
  gateBtn.addEventListener("pointerup", gateOff);
  gateBtn.addEventListener("pointerleave", gateOff);
  gateBtn.addEventListener("click", () => {
    triggerEnvGate(true, true);
    setTimeout(() => triggerEnvGate(false, true), 180);
  });

  document.getElementById("seq-run-btn").addEventListener("click", () => {
    state.switches.seqRunning = !state.switches.seqRunning;
    renderSequencer();
    unlockAudio();
  });
  document.getElementById("seq-rst-btn").addEventListener("click", () => {
    state.currentStep = 0;
    state.stepAccum = 0;
    fireSequencerStep();
  });
  document.getElementById("seq-len-btn").addEventListener("click", () => {
    state.switches.seqLen = state.switches.seqLen === 16 ? 8 : 16;
    renderSequencer();
  });
  document.getElementById("seq-scale").addEventListener("change", (e) => {
    state.switches.seqScale = e.target.value;
  });

  document.getElementById("kbd-oct-dn").addEventListener("click", () => {
    state.kbdOctave = Math.max(1, state.kbdOctave - 1);
    document.getElementById("kbd-oct-val").textContent = `C${state.kbdOctave}`;
  });
  document.getElementById("kbd-oct-up").addEventListener("click", () => {
    state.kbdOctave = Math.min(5, state.kbdOctave + 1);
    document.getElementById("kbd-oct-val").textContent = `C${state.kbdOctave}`;
  });
  document.getElementById("kbd-expand-btn").addEventListener("click", () => {
    const dock = document.getElementById("kbd-dock");
    dock.classList.remove("collapsed");
    dock.classList.toggle("expanded");
    requestAnimationFrame(() => { renderCables(); resizeScopeCanvas(); });
  });
  document.getElementById("kbd-collapse-btn").addEventListener("click", () => {
    const dock = document.getElementById("kbd-dock");
    dock.classList.remove("expanded");
    dock.classList.toggle("collapsed");
    requestAnimationFrame(() => { renderCables(); resizeScopeCanvas(); });
  });

  window.addEventListener("keydown", (e) => {
    if (e.repeat) return;
    const tag = e.target.tagName;
    if (tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT") return;
    const key = e.key.toLowerCase();
    if (key === "z") {
      state.kbdOctave = Math.max(1, state.kbdOctave - 1);
      document.getElementById("kbd-oct-val").textContent = `C${state.kbdOctave}`;
      return;
    }
    if (key === "x") {
      state.kbdOctave = Math.min(5, state.kbdOctave + 1);
      document.getElementById("kbd-oct-val").textContent = `C${state.kbdOctave}`;
      return;
    }
    if (Object.prototype.hasOwnProperty.call(KEY_TO_SEMI, key)) {
      unlockAudio();
      const semi = KEY_TO_SEMI[key];
      state.kbdHeld.add(semi);
      state.kbdPitch = ((state.kbdOctave - 4) * 12 + semi) / 12;
      triggerEnvGate(true, false);
      updateOscFrequencies(false);
    }
  });
  window.addEventListener("keyup", (e) => {
    const key = e.key.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(KEY_TO_SEMI, key)) {
      state.kbdHeld.delete(KEY_TO_SEMI[key]);
      if (state.kbdHeld.size === 0) {
        state.kbdPitch = null;
        if (!state.manualGate) triggerEnvGate(false, false);
      }
    }
  });

  const dlg = document.getElementById("snapshot-dialog");
  const txt = document.getElementById("snapshot-text");
  const msg = document.getElementById("snapshot-msg");
  document.getElementById("snapshot-btn").addEventListener("click", () => {
    txt.value = exportSnapshotJSON();
    msg.textContent = "";
    msg.className = "dlg-msg";
    dlg.showModal();
  });
  document.getElementById("dlg-close-x").addEventListener("click", () => dlg.close());
  document.getElementById("snap-copy-btn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(txt.value);
      msg.textContent = "已复制快照 JSON 到剪贴板";
    } catch {
      txt.select();
      msg.textContent = "已全选文本，请按 Ctrl+C 复制";
    }
  });
  document.getElementById("snap-download-btn").addEventListener("click", () => {
    const blob = new Blob([txt.value], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `modular-rack-${state.presetId}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    msg.textContent = "已触发下载 JSON 文件";
  });
  document.getElementById("snap-upload-btn").addEventListener("click", () => {
    document.getElementById("snapshot-file").click();
  });
  document.getElementById("snapshot-file").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    file.text().then((t) => {
      txt.value = t;
      msg.textContent = `已读取 ${file.name}，点击“导入并应用”生效`;
    });
  });
  document.getElementById("snap-apply-btn").addEventListener("click", () => {
    try {
      importSnapshotJSON(txt.value);
      msg.textContent = "快照导入并应用成功";
      msg.className = "dlg-msg";
    } catch (err) {
      msg.textContent = `导入失败: ${err.message}`;
      msg.className = "dlg-msg err";
    }
  });
  document.getElementById("snap-reset-btn").addEventListener("click", () => {
    loadPreset(state.presetId);
    txt.value = exportSnapshotJSON();
    msg.textContent = "已重置为当前预设出厂状态";
  });

  window.addEventListener("resize", () => {
    renderCables();
    resizeScopeCanvas();
  });
  if (window.ResizeObserver) {
    new ResizeObserver(() => renderCables()).observe(document.getElementById("rack-inner"));
  }
}
