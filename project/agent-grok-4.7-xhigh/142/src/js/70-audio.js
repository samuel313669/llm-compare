(function (global) {
  "use strict";

  const MC = global.MetroCraftCore;
  let ctx = null;

  function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    return ctx;
  }

  MC.playAlert = function () {
    if (MC.state.muted) return;
    const ac = audio();
    if (!ac) return;
    if (ac.state === "suspended") ac.resume();
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.28);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  };

  MC.maybeAlert = function () {
    const hot = (MC.state.network.stations || []).some(function (s) {
      return MC.isInterchange(s.id) && MC.stationLoad(s) > 0.86;
    });
    const t = performance.now();
    if (hot && t - (MC.state.lastAlert || 0) > 8000) {
      MC.state.lastAlert = t;
      MC.playAlert();
    }
  };
})(window);
