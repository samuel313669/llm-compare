(function (root) {
  const TS = (root.TectonicSim = root.TectonicSim || {});

  function createAudio() {
    return { enabled: false, ctx: null };
  }

  function ensure(audio) {
    if (!audio.ctx) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      audio.ctx = new AC();
    }
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return audio.ctx;
  }

  function setEnabled(audio, on) {
    audio.enabled = !!on;
    if (on) ensure(audio);
  }

  function rupture(audio, mw) {
    if (!audio.enabled) return;
    const ctx = ensure(audio);
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = 'sine';
    osc2.type = 'triangle';
    const f0 = 38 + Math.max(0, 8.2 - mw) * 4;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 1.4);
    osc2.frequency.setValueAtTime(f0 * 1.5, now);
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    const peak = MClamp(0.04 + (mw - 5) * 0.03, 0.03, 0.16);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 1.7);
    osc2.stop(now + 1.7);
  }

  function MClamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  TS.audio = { createAudio, setEnabled, rupture };
})(globalThis);
