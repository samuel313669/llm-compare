/* Procedural Web Audio score and cue hits */
(function () {
  const DM = window.DM;
  const audio = (DM.audio = {});

  let ctx = null;
  let master = null;
  let musicGain = null;
  let sfxGain = null;
  let exportDest = null;
  let unlocked = false;
  let playing = false;
  let muted = false;
  let volume = 0.72;
  let nextNoteTime = 0;
  let step = 0;
  let timer = 0;
  let lastVideoT = 0;
  let lastMilestone = "";
  let lastFocus = "";
  const BPM = 120;
  const STEP = 60 / BPM / 4;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    musicGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain.gain.value = 0.55;
    sfxGain.gain.value = 0.9;
    master.gain.value = muted ? 0 : volume;
    musicGain.connect(master);
    sfxGain.connect(master);
    master.connect(ctx.destination);
    exportDest = ctx.createMediaStreamDestination();
    master.connect(exportDest);
    return ctx;
  }

  function envGain(time, peak, attack, release) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(peak, time + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, time + attack + release);
    return g;
  }

  function tone(time, freq, dur, type, peak, dest) {
    const o = ctx.createOscillator();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, time);
    const g = envGain(time, peak, 0.01, dur);
    o.connect(g);
    g.connect(dest || musicGain);
    o.start(time);
    o.stop(time + dur + 0.05);
  }

  function noiseBurst(time, dur, peak, hp) {
    const n = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = n.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = n;
    const f = ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = hp || 1200;
    const g = envGain(time, peak, 0.005, dur);
    src.connect(f);
    f.connect(g);
    g.connect(musicGain);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  function kick(time) {
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(148, time);
    o.frequency.exponentialRampToValueAtTime(42, time + 0.18);
    const g = envGain(time, 0.9, 0.004, 0.2);
    o.connect(g);
    g.connect(musicGain);
    o.start(time);
    o.stop(time + 0.24);
  }

  const ARP = [0, 7, 12, 16, 19, 16, 12, 7];
  const ROOTS = [57, 53, 48, 55];

  function scheduleStep(time, stepIndex) {
    const bar = Math.floor(stepIndex / 16);
    const s = stepIndex % 16;
    const root = ROOTS[bar % ROOTS.length];
    if (s % 4 === 0) kick(time);
    if (s % 4 === 2) noiseBurst(time, 0.04, 0.12, 4000);
    if (s % 8 === 4) noiseBurst(time, 0.12, 0.18, 1800);
    if (s % 2 === 0) {
      const freq = 440 * Math.pow(2, (root - 69) / 12);
      tone(time, freq / 2, 0.18, "triangle", 0.16);
    }
    const semi = ARP[s % ARP.length];
    const freq = 440 * Math.pow(2, (root + semi - 69) / 12);
    tone(time, freq, 0.12, "square", 0.045);
    if (s === 0) tone(time, 440 * Math.pow(2, (root + 12 - 69) / 12), 0.7, "sine", 0.05);
  }

  function ding(time) {
    tone(time, 1318, 0.28, "sine", 0.22, sfxGain);
    tone(time + 0.02, 1975, 0.22, "triangle", 0.12, sfxGain);
  }

  function whoosh(time) {
    noiseBurst(time, 0.28, 0.2, 600);
    tone(time, 220, 0.24, "sawtooth", 0.05, sfxGain);
  }

  function scheduler() {
    if (!playing || !ctx) return;
    while (nextNoteTime < ctx.currentTime + 0.12) {
      scheduleStep(nextNoteTime, step);
      nextNoteTime += STEP;
      step++;
    }
    timer = window.setTimeout(scheduler, 30);
  }

  audio.unlock = function (state) {
    ensure();
    if (ctx.state === "suspended") ctx.resume();
    unlocked = true;
    muted = !!(state && state.muted);
    volume = state && state.volume != null ? state.volume : volume;
    master.gain.value = muted ? 0 : volume;
    if (state && state.playing) audio.resume(state);
  };

  audio.resume = function (state) {
    ensure();
    if (!unlocked) return;
    if (ctx.state === "suspended") ctx.resume();
    playing = true;
    lastVideoT = state ? state.time : 0;
    nextNoteTime = ctx.currentTime + 0.05;
    step = Math.floor((lastVideoT / STEP) % 1024);
    window.clearTimeout(timer);
    scheduler();
  };

  audio.pause = function () {
    playing = false;
    window.clearTimeout(timer);
  };

  audio.setMuted = function (v) {
    muted = !!v;
    if (master) master.gain.value = muted ? 0 : volume;
  };

  audio.setVolume = function (v) {
    volume = DM.clamp(Number(v) || 0, 0, 1);
    if (master && !muted) master.gain.value = volume;
  };

  audio.onFrame = function (env, state) {
    if (!ctx || !unlocked) return;
    const t = env.t;
    if (state.playing && t + 0.0001 < lastVideoT) {
      step = Math.floor((t / STEP) % 1024);
    }
    lastVideoT = t;
    const ms = (env.markers.milestones || []).find((m) => Math.abs(t - m.start) < 0.045);
    if (ms && lastMilestone !== ms.id + ":" + ms.start.toFixed(2)) {
      lastMilestone = ms.id + ":" + ms.start.toFixed(2);
      ding(ctx.currentTime + 0.01);
    }
    const fc = (env.markers.focus || []).find((m) => Math.abs(t - m.start) < 0.045);
    if (fc && lastFocus !== fc.id + ":" + fc.start.toFixed(2)) {
      lastFocus = fc.id + ":" + fc.start.toFixed(2);
      whoosh(ctx.currentTime + 0.01);
    }
  };

  audio.getExportStream = function () {
    ensure();
    return exportDest.stream;
  };

  audio.getContext = function () {
    return ctx;
  };

  audio.isUnlocked = function () {
    return unlocked && ctx && ctx.state === "running";
  };

  audio.playExportBed = function (duration) {
    ensure();
    audio.unlock({ playing: true, muted: false, volume, time: 0 });
    const start = ctx.currentTime + 0.05;
    const steps = Math.ceil(duration / STEP);
    for (let i = 0; i < steps; i++) scheduleStep(start + i * STEP, i);
    (window.DataMotion.getWorkspace().markers.milestones || []).forEach((m) => ding(start + m.start));
    (window.DataMotion.getWorkspace().markers.focus || []).forEach((m) => whoosh(start + m.start));
  };
})();
