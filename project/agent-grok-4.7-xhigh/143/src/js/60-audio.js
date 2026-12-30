(function (global) {
  "use strict";

  const SR = global.SkyRadarCore;
  let ctx = null;
  let last = 0;

  function ensure() {
    if (SR.state.muted) return null;
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function beep(freq, dur, type, gain) {
    const ac = ensure();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type || "square";
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gain || 0.05, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  SR.playAlert = function (kind) {
    if (SR.state.muted) return;
    const t = SR.state.time;
    if (t - last < 0.18) return;
    last = t;
    if (kind === "ta") {
      beep(880, 0.09, "square", 0.04);
      setTimeout(function () { beep(660, 0.09, "square", 0.04); }, 110);
    } else if (kind === "ra") {
      beep(980, 0.08, "sawtooth", 0.06);
      setTimeout(function () { beep(740, 0.08, "sawtooth", 0.06); }, 90);
      setTimeout(function () { beep(980, 0.1, "sawtooth", 0.06); }, 180);
    } else if (kind === "em") {
      beep(520, 0.16, "triangle", 0.07);
      setTimeout(function () { beep(390, 0.18, "triangle", 0.07); }, 180);
    } else if (kind === "storm") {
      beep(300, 0.12, "sine", 0.04);
    } else {
      beep(640, 0.05, "square", 0.03);
    }
  };

  SR.audioMute = function (muted) {
    SR.state.muted = !!muted;
  };

  SR.unlockAudio = function () {
    ensure();
  };

  global.addEventListener("pointerdown", function () { SR.unlockAudio(); }, { once: true });
})(window);
