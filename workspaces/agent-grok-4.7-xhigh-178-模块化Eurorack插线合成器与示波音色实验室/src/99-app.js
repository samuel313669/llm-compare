function tick(now) {
  const dt = Math.min(0.05, (now - state.lastFrameMs) / 1000);
  state.lastFrameMs = now;
  state.simTime += dt;
  tickSequencer(dt);
  if (!state.switches.seqRunning) {
    state.envValue = state.envValue;
    if (audio.ready) tickControlSignals(dt);
    else {
      state.lfoPhase += dt * lfoHz();
      const lfoLed = document.getElementById("lfo-led");
      const vis = 0.5 + 0.5 * Math.sin(state.lfoPhase * Math.PI * 2);
      lfoLed.style.opacity = String(0.35 + vis * 0.65);
      sampleHoldTick(dt);
    }
  } else if (audio.ready) {
    tickControlSignals(dt);
  } else {
    sampleHoldTick(dt);
    state.envValue = state.seqGate ? 0.7 : Math.max(0, state.envValue - dt * 3);
  }
  drawScope();
  drawEnvPlot();
  renderCables();
  requestAnimationFrame(tick);
}

window.__MODULAR_RACK__ = {
  getAudioState,
  isAnalyserReady() {
    return !!(audio.ready && audio.analyserA && audio.analyserB);
  },
  isEngineReady() {
    return !!audio.ready;
  },
  getPresetId() {
    return state.presetId;
  },
  getCableCount() {
    return state.cables.length;
  },
  listJackIds() {
    return JACK_DEFS.map((j) => j.id);
  },
  hasCable(from, to) {
    return state.cables.some((c) => c.from === from && c.to === to);
  },
  exportSnapshot() {
    return exportSnapshotJSON();
  },
  loadPreset(id) {
    loadPreset(id);
  },
  setScopeMode(mode) {
    state.switches.scopeMode = mode;
    document.querySelectorAll('.seg-row[data-group="scopeMode"] [data-val]').forEach((el) => {
      el.classList.toggle("active", el.dataset.val === mode);
    });
  },
  getScopeMode() {
    return state.switches.scopeMode || "wave";
  },
  unlockAudio() {
    return unlockAudio();
  },
  triggerManualGate(on) {
    triggerEnvGate(!!on, true);
  },
  getModuleIds() {
    return ["vco", "lfo", "noise", "vcf", "env", "vca", "seq", "scope", "fx"];
  },
  debugAudio() {
    if (!audio.ready) return { ready: false };
    const buf = new Float32Array(audio.analyserA.fftSize);
    audio.analyserA.getFloatTimeDomainData(buf);
    let peak = 0;
    for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] || 0));
    const master = new Float32Array(audio.masterAnalyserL.fftSize);
    audio.masterAnalyserL.getFloatTimeDomainData(master);
    let mpeak = 0;
    for (let i = 0; i < master.length; i++) mpeak = Math.max(mpeak, Math.abs(master[i] || 0));
    return {
      ready: true,
      links: audio.cableLinks.length,
      env: state.envValue,
      envGate: state.envGate,
      seqGate: state.seqGate,
      vca: audio.nodes.vcaAmp.gain.value,
      scopePeak: peak,
      masterPeak: mpeak,
      osc1: audio.nodes.osc1.frequency.value,
      cutoff: audio.nodes.vcfPoles[0].frequency.value,
    };
  },
};

buildJacks();
buildKnobs();
buildShMeter();
buildPiano();
bindJacks();
bindCableLayer();
bindEvents();
document.documentElement.style.setProperty("--cable-opacity", "0.8");
loadPreset("acid");
resizeScopeCanvas();
drawVcfPlot();
drawEnvPlot();
fireSequencerStep();

requestAnimationFrame(() => {
  renderCables();
  state.lastFrameMs = performance.now();
  requestAnimationFrame(tick);
});
