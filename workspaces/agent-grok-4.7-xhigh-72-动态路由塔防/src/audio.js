export function createAudio() {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let sfxGain = null;
  let muted = false;
  let vol = 0.7;
  let musicTimer = null;
  let theme = 'intranet';
  let started = false;

  function ensure() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    musicGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain.gain.value = 0.22;
    sfxGain.gain.value = 0.55;
    master.gain.value = muted ? 0 : vol;
    musicGain.connect(master);
    sfxGain.connect(master);
    master.connect(ctx.destination);
  }

  function envGain(g, t, a, d, peak) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  function tone(freq, dur, type, peak, dest) {
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.connect(g); g.connect(dest || sfxGain);
    const t = ctx.currentTime;
    envGain(g, t, 0.01, dur, peak);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function noise(dur, peak) {
    if (!ctx) return;
    const n = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = n;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 900;
    src.connect(f); f.connect(g); g.connect(sfxGain);
    envGain(g, ctx.currentTime, 0.01, dur, peak);
    src.start();
  }

  const api = {
    unlock() {
      ensure();
      if (ctx.state === 'suspended') ctx.resume();
      if (!started) { started = true; api.playMusic(theme); }
    },
    setVolume(v) {
      vol = v;
      if (master) master.gain.value = muted ? 0 : vol;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : vol;
      return muted;
    },
    playMusic(id) {
      theme = id;
      if (!ctx) return;
      if (musicTimer) clearInterval(musicTimer);
      const scale = id === 'backbone' ? [196, 233, 262, 311, 349]
        : id === 'airgap' ? [174, 196, 220, 261, 294]
        : [220, 247, 294, 330, 392];
      let step = 0;
      musicTimer = setInterval(() => {
        if (!ctx || muted) return;
        const f = scale[step % scale.length] * (step % 8 === 0 ? 0.5 : 1);
        tone(f, 0.35, 'sine', 0.08, musicGain);
        if (step % 4 === 0) tone(f * 1.5, 0.2, 'triangle', 0.04, musicGain);
        step++;
      }, id === 'airgap' ? 420 : 340);
      // ambience bed
      tone(id === 'backbone' ? 55 : 65, 1.2, 'sine', 0.03, musicGain);
    },
    stopMusic() {
      if (musicTimer) clearInterval(musicTimer);
      musicTimer = null;
    },
    sfx(name) {
      if (!ctx) return;
      if (name === 'ui') tone(640, 0.08, 'square', 0.05);
      else if (name === 'place') { tone(320, 0.12, 'triangle', 0.08); tone(480, 0.1, 'sine', 0.05); }
      else if (name === 'deny') tone(140, 0.16, 'sawtooth', 0.06);
      else if (name === 'shot') tone(880, 0.06, 'square', 0.04);
      else if (name === 'hit') noise(0.08, 0.08);
      else if (name === 'heal') tone(520, 0.18, 'sine', 0.06);
      else if (name === 'iso') { tone(180, 0.2, 'sawtooth', 0.07); tone(90, 0.25, 'sine', 0.05); }
      else if (name === 'wave') { tone(240, 0.2, 'triangle', 0.07); tone(360, 0.25, 'triangle', 0.05); }
      else if (name === 'boss') { tone(80, 0.5, 'sawtooth', 0.1); noise(0.3, 0.08); }
      else if (name === 'win') { tone(392, 0.2, 'sine', 0.08); tone(523, 0.3, 'sine', 0.07); }
      else if (name === 'lose') { tone(160, 0.4, 'sawtooth', 0.08); }
      else if (name === 'reroute') tone(440, 0.15, 'triangle', 0.06);
    },
  };
  return api;
}
