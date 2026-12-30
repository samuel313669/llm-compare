/* Optional soft Web Audio cues, fully synthesized */
(function (MA) {
  let actx = null;
  let master = null;
  let dest = null;
  let enabled = true;

  function ensure() {
    if (actx) return actx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    actx = new AC();
    master = actx.createGain();
    master.gain.value = 0.08;
    dest = actx.createMediaStreamDestination();
    master.connect(actx.destination);
    master.connect(dest);
    return actx;
  }

  function beep(freq, dur, type, gain) {
    if (!enabled) return;
    const ctx = ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.9, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  MA.audio = {
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === "suspended") ctx.resume();
    },
    setEnabled(on) {
      enabled = !!on;
    },
    isEnabled() {
      return enabled;
    },
    cueScene() {
      beep(660, 0.16, "triangle", 0.7);
    },
    cueTick() {
      beep(920, 0.06, "sine", 0.35);
    },
    cueDone() {
      beep(523, 0.12, "sine", 0.6);
      setTimeout(() => beep(784, 0.18, "sine", 0.55), 90);
    },
    getExportStream() {
      ensure();
      return dest ? dest.stream : null;
    },
    playExportBed(duration) {
      if (!enabled) return;
      const ctx = ensure();
      if (!ctx) return;
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 196;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.4);
      g.gain.setValueAtTime(0.18, t0 + Math.max(0.5, duration - 0.5));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + duration + 0.05);
    },
  };
})(window.MathAnimCore);
