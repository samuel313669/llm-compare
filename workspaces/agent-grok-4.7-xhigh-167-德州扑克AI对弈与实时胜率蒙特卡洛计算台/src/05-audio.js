(function (global) {
  "use strict";

  const AudioBus = (function () {
    let ctx = null;
    let muted = false;

    function ac() {
      if (!ctx) return null;
      if (ctx.state === "suspended") ctx.resume();
      return ctx;
    }

    function envGain(c, gain, dur) {
      const g = c.createGain();
      const t = c.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      g.connect(c.destination);
      return g;
    }

    function tone(freq, dur, type, gain) {
      if (muted) return;
      try {
        const c = ac();
        if (!c) return;
        const o = c.createOscillator();
        o.type = type || "sine";
        o.frequency.setValueAtTime(freq, c.currentTime);
        o.connect(envGain(c, gain || 0.04, dur));
        o.start();
        o.stop(c.currentTime + dur + 0.02);
      } catch (e) {}
    }

    function noiseBurst(dur, gain, hp) {
      if (muted) return;
      try {
        const c = ac();
        if (!c) return;
        const n = Math.max(1, (c.sampleRate * dur) | 0);
        const buf = c.createBuffer(1, n, c.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
        const src = c.createBufferSource();
        src.buffer = buf;
        const filter = c.createBiquadFilter();
        filter.type = "highpass";
        filter.frequency.value = hp || 800;
        src.connect(filter);
        filter.connect(envGain(c, gain || 0.03, dur));
        src.start();
      } catch (e) {}
    }

    return {
      setMuted: function (m) {
        muted = !!m;
      },
      isMuted: function () {
        return muted;
      },
      unlock: function () {
        try {
          if (!ctx) ctx = new (global.AudioContext || global.webkitAudioContext)();
          if (ctx.state === "suspended") ctx.resume();
        } catch (e) {}
      },
      deal: function () {
        noiseBurst(0.05, 0.035, 1200);
        tone(980, 0.04, "triangle", 0.02);
      },
      chip: function () {
        tone(240, 0.05, "square", 0.02);
        tone(360, 0.04, "triangle", 0.015);
      },
      check: function () {
        tone(160, 0.06, "sine", 0.05);
        tone(120, 0.08, "sine", 0.03);
      },
      fold: function () {
        tone(420, 0.12, "sawtooth", 0.018);
        tone(220, 0.16, "triangle", 0.015);
      },
      raise: function () {
        tone(300, 0.05, "square", 0.02);
        tone(480, 0.07, "triangle", 0.02);
      },
      win: function () {
        [523, 659, 784, 1046].forEach(function (f, i) {
          setTimeout(function () {
            tone(f, 0.16, "sine", 0.035);
          }, i * 90);
        });
      },
    };
  })();

  global.HoldemEQ.Audio = AudioBus;
})(typeof window !== "undefined" ? window : globalThis);
