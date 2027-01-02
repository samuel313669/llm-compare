/**
 * Steel Alley — native Web Audio engine.
 * Oscillators + noise only. No samples, no network, no libraries.
 */
function createSteelAlleyAudio() {
  const MASTER_LEVEL = 0.34;
  const SFX_LEVEL = 0.92;
  const MUSIC_LEVEL = 0.58;
  const BPM = 152;
  const STEP_COUNT = 32;
  const LOOKAHEAD = 0.16;
  const TICK_MS = 24;

  let ctx = null;
  let master = null;
  let sfxBus = null;
  let musicBus = null;
  let limiter = null;
  let noiseBuf = null;
  let muted = false;
  let musicWanted = false;
  let musicPlaying = false;
  let musicTimer = 0;
  let nextStepTime = 0;
  let musicStep = 0;
  const musicNodes = [];

  function AudioCtx() {
    return window.AudioContext || window.webkitAudioContext;
  }

  function now() {
    return ctx ? ctx.currentTime : 0;
  }

  function makeNoiseBuffer(audioCtx, seconds) {
    const len = Math.max(1, Math.floor(audioCtx.sampleRate * seconds));
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.86 + white * 0.14;
      data[i] = white * 0.72 + last * 0.28;
    }
    return buf;
  }

  function makeDistortionCurve(amount) {
    const n = 1024;
    const curve = new Float32Array(n);
    const k = amount;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = Math.tanh(x * k);
    }
    return curve;
  }

  function applyMasterLevel() {
    if (!master || !ctx) return;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(muted ? 0.0001 : MASTER_LEVEL, t, 0.02);
  }

  function buildGraph() {
    master = ctx.createGain();
    master.gain.value = muted ? 0.0001 : MASTER_LEVEL;

    sfxBus = ctx.createGain();
    sfxBus.gain.value = SFX_LEVEL;

    musicBus = ctx.createGain();
    musicBus.gain.value = MUSIC_LEVEL;

    limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 8;
    limiter.ratio.value = 10;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.14;

    sfxBus.connect(master);
    musicBus.connect(master);
    master.connect(limiter);
    limiter.connect(ctx.destination);

    noiseBuf = makeNoiseBuffer(ctx, 2.4);
  }

  async function ensure() {
    const Ctor = AudioCtx();
    if (!Ctor) {
      throw new Error('Web Audio API is unavailable in this environment');
    }
    if (!ctx) {
      ctx = new Ctor();
      buildGraph();
    }
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      try {
        await ctx.resume();
      } catch (err) {
        void err;
      }
    }
    applyMasterLevel();
    return ctx;
  }

  function trackMusic(node) {
    musicNodes.push(node);
    const drop = () => {
      const i = musicNodes.indexOf(node);
      if (i >= 0) musicNodes.splice(i, 1);
    };
    try {
      node.addEventListener('ended', drop);
    } catch (err) {
      void err;
    }
    return node;
  }

  function stopMusicNodes() {
    const t = now();
    while (musicNodes.length) {
      const node = musicNodes.pop();
      try {
        node.stop(t);
      } catch (err) {
        void err;
      }
      try {
        node.disconnect();
      } catch (err) {
        void err;
      }
    }
  }

  function envGain(gainNode, t, peak, attack, dur, hold) {
    const p = Math.max(0.0002, peak);
    const a = Math.max(0.001, attack);
    const h = Math.max(0, hold || 0);
    const end = t + Math.max(a + h + 0.012, dur);
    gainNode.gain.cancelScheduledValues(t);
    gainNode.gain.setValueAtTime(0.0001, t);
    gainNode.gain.exponentialRampToValueAtTime(p, t + a);
    if (h > 0) {
      gainNode.gain.setValueAtTime(p, t + a + h);
    }
    gainNode.gain.exponentialRampToValueAtTime(0.0001, end);
    return end;
  }

  function playTone(opts) {
    const t = opts.t;
    const dur = opts.dur;
    const dest = opts.dest || sfxBus;
    const osc = ctx.createOscillator();
    osc.type = opts.type || 'sine';
    const f0 = Math.max(20, opts.freq);
    osc.frequency.setValueAtTime(f0, t);
    if (opts.freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), t + dur);
    }
    if (opts.detune) osc.detune.setValueAtTime(opts.detune, t);

    let head = osc;
    if (opts.filterFreq) {
      const filter = ctx.createBiquadFilter();
      filter.type = opts.filterType || 'lowpass';
      filter.frequency.setValueAtTime(Math.max(40, opts.filterFreq), t);
      if (opts.filterEnd) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.filterEnd), t + dur);
      }
      filter.Q.value = opts.q == null ? 0.8 : opts.q;
      osc.connect(filter);
      head = filter;
    }

    if (opts.distort) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = makeDistortionCurve(opts.distort);
      shaper.oversample = '2x';
      head.connect(shaper);
      head = shaper;
    }

    const g = ctx.createGain();
    const end = envGain(g, t, opts.gain, opts.attack == null ? 0.006 : opts.attack, dur, opts.hold);
    head.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(end + 0.03);
    if (opts.music) trackMusic(osc);
    return osc;
  }

  function playNoise(opts) {
    const t = opts.t;
    const dur = opts.dur;
    const dest = opts.dest || sfxBus;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    src.playbackRate.value = opts.rate || 1;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.type || 'bandpass';
    filter.frequency.setValueAtTime(Math.max(40, opts.freq), t);
    if (opts.freqEnd) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), t + dur);
    }
    filter.Q.value = opts.q == null ? 1.1 : opts.q;

    const g = ctx.createGain();
    const end = envGain(g, t, opts.gain, opts.attack == null ? 0.008 : opts.attack, dur, opts.hold);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(t);
    src.stop(end + 0.03);
    if (opts.music) trackMusic(src);
    return src;
  }

  function jitter(span) {
    return (Math.random() * 2 - 1) * span;
  }

  function sfxSwing(t) {
    playNoise({
      t,
      dur: 0.2,
      type: 'bandpass',
      freq: 2100 + jitter(180),
      freqEnd: 420,
      q: 0.9,
      gain: 0.34,
      attack: 0.012,
    });
    playTone({
      t,
      dur: 0.18,
      type: 'sawtooth',
      freq: 460 + jitter(30),
      freqEnd: 92,
      filterFreq: 1400,
      filterEnd: 280,
      gain: 0.16,
      attack: 0.01,
    });
    playNoise({
      t: t + 0.02,
      dur: 0.12,
      type: 'highpass',
      freq: 2800,
      freqEnd: 900,
      q: 0.6,
      gain: 0.12,
      attack: 0.01,
    });
  }

  function sfxHit(t) {
    playTone({
      t,
      dur: 0.18,
      type: 'sine',
      freq: 88 + jitter(6),
      freqEnd: 36,
      gain: 0.88,
      attack: 0.003,
    });
    playTone({
      t,
      dur: 0.12,
      type: 'square',
      freq: 70,
      freqEnd: 34,
      filterFreq: 380,
      filterEnd: 120,
      gain: 0.28,
      attack: 0.002,
    });
    playNoise({
      t,
      dur: 0.1,
      type: 'lowpass',
      freq: 820,
      freqEnd: 160,
      q: 0.7,
      gain: 0.52,
      attack: 0.002,
    });
    playTone({
      t: t + 0.008,
      dur: 0.08,
      type: 'triangle',
      freq: 168,
      freqEnd: 64,
      gain: 0.22,
      attack: 0.002,
    });
  }

  function sfxMiss(t) {
    playNoise({
      t,
      dur: 0.14,
      type: 'highpass',
      freq: 2400,
      freqEnd: 1400,
      q: 0.5,
      gain: 0.16,
      attack: 0.01,
    });
    playTone({
      t,
      dur: 0.12,
      type: 'sine',
      freq: 980,
      freqEnd: 420,
      filterFreq: 1800,
      filterType: 'bandpass',
      q: 1.4,
      gain: 0.07,
      attack: 0.008,
    });
  }

  function sfxParry(t) {
    const partials = [1860, 2480, 3120, 4180, 5320];
    for (let i = 0; i < partials.length; i++) {
      playTone({
        t,
        dur: 0.28 - i * 0.03,
        type: i % 2 ? 'square' : 'sine',
        freq: partials[i] + jitter(18),
        freqEnd: partials[i] * 0.96,
        filterFreq: 6200,
        filterType: 'highpass',
        q: 0.7,
        gain: 0.16 / (1 + i * 0.35),
        attack: 0.0015,
      });
    }
    playNoise({
      t,
      dur: 0.08,
      type: 'highpass',
      freq: 4200,
      q: 0.8,
      gain: 0.28,
      attack: 0.001,
    });
    playTone({
      t,
      dur: 0.05,
      type: 'triangle',
      freq: 2400,
      freqEnd: 900,
      gain: 0.12,
      attack: 0.001,
    });
  }

  function sfxBlock(t) {
    const partials = [420, 630, 880, 1180];
    for (let i = 0; i < partials.length; i++) {
      playTone({
        t,
        dur: 0.16 - i * 0.015,
        type: 'triangle',
        freq: partials[i] + jitter(10),
        freqEnd: partials[i] * 0.92,
        filterFreq: 1600,
        filterEnd: 500,
        gain: 0.18 / (1 + i * 0.4),
        attack: 0.003,
      });
    }
    playNoise({
      t,
      dur: 0.07,
      type: 'bandpass',
      freq: 1400,
      freqEnd: 600,
      q: 1.4,
      gain: 0.22,
      attack: 0.002,
    });
    playTone({
      t,
      dur: 0.09,
      type: 'sine',
      freq: 110,
      freqEnd: 60,
      gain: 0.28,
      attack: 0.003,
    });
  }

  function sfxGrapple(t) {
    playTone({
      t,
      dur: 0.26,
      type: 'sawtooth',
      freq: 520,
      freqEnd: 1680,
      filterFreq: 900,
      filterEnd: 2400,
      filterType: 'bandpass',
      q: 2.2,
      gain: 0.14,
      attack: 0.01,
    });
    playNoise({
      t,
      dur: 0.24,
      type: 'bandpass',
      freq: 1800,
      freqEnd: 3200,
      q: 1.6,
      gain: 0.16,
      attack: 0.012,
    });
    for (let i = 0; i < 9; i++) {
      const tt = t + 0.018 + i * 0.024;
      playNoise({
        t: tt,
        dur: 0.028,
        type: 'highpass',
        freq: 2800 + i * 90,
        q: 1.2,
        gain: 0.2 - i * 0.012,
        attack: 0.001,
      });
      playTone({
        t: tt,
        dur: 0.04,
        type: 'square',
        freq: 1320 + i * 70 + jitter(40),
        freqEnd: 780,
        filterFreq: 2400,
        filterType: 'bandpass',
        q: 3,
        gain: 0.08,
        attack: 0.001,
      });
    }
  }

  function sfxDash(t) {
    playNoise({
      t,
      dur: 0.13,
      type: 'bandpass',
      freq: 2600,
      freqEnd: 900,
      q: 1.3,
      gain: 0.3,
      attack: 0.006,
    });
    playTone({
      t,
      dur: 0.12,
      type: 'sawtooth',
      freq: 720,
      freqEnd: 180,
      filterFreq: 2200,
      filterEnd: 500,
      gain: 0.1,
      attack: 0.005,
    });
    playNoise({
      t: t + 0.01,
      dur: 0.08,
      type: 'highpass',
      freq: 3600,
      freqEnd: 1600,
      q: 0.7,
      gain: 0.12,
      attack: 0.004,
    });
  }

  function sfxPickup(t) {
    playTone({
      t,
      dur: 0.09,
      type: 'sine',
      freq: 523,
      gain: 0.18,
      attack: 0.004,
    });
    playTone({
      t: t + 0.07,
      dur: 0.12,
      type: 'sine',
      freq: 784,
      gain: 0.2,
      attack: 0.004,
    });
    playTone({
      t: t + 0.13,
      dur: 0.16,
      type: 'triangle',
      freq: 1046,
      gain: 0.14,
      attack: 0.005,
    });
    playNoise({
      t,
      dur: 0.08,
      type: 'highpass',
      freq: 3000,
      q: 0.6,
      gain: 0.08,
      attack: 0.004,
    });
  }

  function sfxCrate(t) {
    playNoise({
      t,
      dur: 0.12,
      type: 'bandpass',
      freq: 980,
      freqEnd: 280,
      q: 0.9,
      gain: 0.4,
      attack: 0.002,
    });
    playTone({
      t,
      dur: 0.14,
      type: 'triangle',
      freq: 160,
      freqEnd: 70,
      gain: 0.36,
      attack: 0.003,
    });
    playTone({
      t: t + 0.01,
      dur: 0.08,
      type: 'square',
      freq: 340,
      freqEnd: 120,
      filterFreq: 700,
      gain: 0.12,
      attack: 0.002,
    });
    playNoise({
      t: t + 0.03,
      dur: 0.07,
      type: 'highpass',
      freq: 2200,
      q: 0.8,
      gain: 0.16,
      attack: 0.001,
    });
  }

  function sfxBoss(t) {
    playTone({
      t,
      dur: 0.72,
      type: 'sine',
      freq: 46,
      freqEnd: 32,
      gain: 0.55,
      attack: 0.02,
      hold: 0.28,
    });
    playTone({
      t,
      dur: 0.68,
      type: 'sawtooth',
      freq: 58,
      freqEnd: 36,
      filterFreq: 180,
      filterEnd: 70,
      distort: 2.4,
      gain: 0.22,
      attack: 0.03,
      hold: 0.22,
    });
    playNoise({
      t,
      dur: 0.6,
      type: 'lowpass',
      freq: 160,
      freqEnd: 70,
      q: 0.6,
      gain: 0.28,
      attack: 0.04,
      hold: 0.2,
    });
    playTone({
      t: t + 0.08,
      dur: 0.12,
      type: 'square',
      freq: 620,
      filterFreq: 1400,
      gain: 0.16,
      attack: 0.004,
    });
    playTone({
      t: t + 0.26,
      dur: 0.14,
      type: 'square',
      freq: 620,
      filterFreq: 1400,
      gain: 0.16,
      attack: 0.004,
    });
  }

  function sfxAlarm(t) {
    playTone({
      t,
      dur: 0.5,
      type: 'sine',
      freq: 52,
      freqEnd: 38,
      gain: 0.4,
      attack: 0.015,
      hold: 0.18,
    });
    playNoise({
      t,
      dur: 0.42,
      type: 'lowpass',
      freq: 140,
      q: 0.5,
      gain: 0.2,
      attack: 0.02,
      hold: 0.12,
    });
    const beeps = [0, 0.14, 0.28];
    for (let i = 0; i < beeps.length; i++) {
      playTone({
        t: t + beeps[i],
        dur: 0.09,
        type: 'square',
        freq: 880,
        filterFreq: 1800,
        gain: 0.14,
        attack: 0.003,
      });
      playTone({
        t: t + beeps[i],
        dur: 0.09,
        type: 'sine',
        freq: 1320,
        gain: 0.08,
        attack: 0.003,
      });
    }
  }

  function sfxJump(t) {
    playNoise({
      t,
      dur: 0.14,
      type: 'bandpass',
      freq: 700,
      freqEnd: 1800,
      q: 1.0,
      gain: 0.2,
      attack: 0.01,
    });
    playTone({
      t,
      dur: 0.13,
      type: 'triangle',
      freq: 180,
      freqEnd: 420,
      gain: 0.14,
      attack: 0.008,
    });
  }

  function sfxLand(t) {
    playTone({
      t,
      dur: 0.12,
      type: 'sine',
      freq: 78,
      freqEnd: 36,
      gain: 0.5,
      attack: 0.003,
    });
    playNoise({
      t,
      dur: 0.08,
      type: 'lowpass',
      freq: 500,
      freqEnd: 140,
      q: 0.7,
      gain: 0.3,
      attack: 0.002,
    });
    playTone({
      t,
      dur: 0.06,
      type: 'triangle',
      freq: 140,
      freqEnd: 60,
      gain: 0.16,
      attack: 0.002,
    });
  }

  function sfxUi(t) {
    playTone({
      t,
      dur: 0.06,
      type: 'square',
      freq: 740,
      filterFreq: 1600,
      gain: 0.1,
      attack: 0.002,
    });
    playTone({
      t: t + 0.03,
      dur: 0.07,
      type: 'sine',
      freq: 1110,
      gain: 0.08,
      attack: 0.002,
    });
  }

  const SFX = {
    swing: sfxSwing,
    hit: sfxHit,
    miss: sfxMiss,
    parry: sfxParry,
    block: sfxBlock,
    grapple: sfxGrapple,
    dash: sfxDash,
    pickup: sfxPickup,
    crate: sfxCrate,
    boss: sfxBoss,
    alarm: sfxAlarm,
    jump: sfxJump,
    land: sfxLand,
    ui: sfxUi,
  };

  function fireSfx(kind) {
    if (!ctx || !sfxBus) return;
    const fn = SFX[kind] || SFX.ui;
    fn(ctx.currentTime + 0.001);
  }

  function sfx(kind) {
    const key = String(kind || 'ui').toLowerCase();
    if (!ctx || ctx.state !== 'running') {
      ensure()
        .then(() => fireSfx(key))
        .catch(() => {});
      return;
    }
    fireSfx(key);
  }

  async function poke() {
    const audioCtx = await ensure();
    fireSfx('hit');
    return { contextState: audioCtx.state };
  }

  function musicKick(t) {
    playTone({
      t,
      dur: 0.2,
      type: 'sine',
      freq: 148,
      freqEnd: 42,
      gain: 0.9,
      attack: 0.002,
      dest: musicBus,
      music: true,
    });
    playTone({
      t,
      dur: 0.08,
      type: 'square',
      freq: 90,
      freqEnd: 40,
      filterFreq: 280,
      gain: 0.18,
      attack: 0.001,
      dest: musicBus,
      music: true,
    });
    playNoise({
      t,
      dur: 0.04,
      type: 'lowpass',
      freq: 1800,
      freqEnd: 400,
      q: 0.6,
      gain: 0.22,
      attack: 0.001,
      dest: musicBus,
      music: true,
    });
  }

  function musicSnare(t) {
    playNoise({
      t,
      dur: 0.14,
      type: 'bandpass',
      freq: 1900,
      freqEnd: 900,
      q: 0.8,
      gain: 0.38,
      attack: 0.002,
      dest: musicBus,
      music: true,
    });
    playTone({
      t,
      dur: 0.1,
      type: 'triangle',
      freq: 196,
      freqEnd: 140,
      gain: 0.22,
      attack: 0.002,
      dest: musicBus,
      music: true,
    });
    playNoise({
      t,
      dur: 0.05,
      type: 'highpass',
      freq: 3500,
      q: 0.7,
      gain: 0.16,
      attack: 0.001,
      dest: musicBus,
      music: true,
    });
  }

  function musicHat(t, open) {
    playNoise({
      t,
      dur: open ? 0.12 : 0.035,
      type: 'highpass',
      freq: open ? 6200 : 7800,
      q: 0.7,
      gain: open ? 0.12 : 0.09,
      attack: 0.001,
      dest: musicBus,
      music: true,
    });
  }

  function musicBass(t, freq, dur) {
    playTone({
      t,
      dur,
      type: 'sawtooth',
      freq,
      filterFreq: 420,
      filterEnd: 180,
      q: 1.1,
      distort: 3.1,
      gain: 0.28,
      attack: 0.006,
      dest: musicBus,
      music: true,
    });
    playTone({
      t,
      dur: dur * 0.9,
      type: 'square',
      freq: freq * 0.5,
      filterFreq: 220,
      gain: 0.16,
      attack: 0.008,
      dest: musicBus,
      music: true,
    });
  }

  function musicClang(t) {
    playTone({
      t,
      dur: 0.18,
      type: 'square',
      freq: 740,
      freqEnd: 520,
      filterFreq: 1800,
      filterType: 'bandpass',
      q: 2.4,
      gain: 0.07,
      attack: 0.002,
      dest: musicBus,
      music: true,
    });
    playNoise({
      t,
      dur: 0.06,
      type: 'highpass',
      freq: 3000,
      q: 0.8,
      gain: 0.08,
      attack: 0.001,
      dest: musicBus,
      music: true,
    });
  }

  const KICK = [
    1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0,
    1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0,
  ];
  const SNARE = [
    0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1,
    0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0,
  ];
  const HAT = [
    1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 0,
    1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0,
  ];
  const OPEN_HAT = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0,
  ];
  const BASS_ON = [
    1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0,
    1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 0, 1,
  ];
  const BASS_FREQ = [
    55, 55, 55, 65.41, 65.41, 65.41, 82.41, 82.41,
    55, 55, 55, 49, 49, 73.42, 55, 55,
    55, 55, 65.41, 65.41, 82.41, 82.41, 73.42, 73.42,
    55, 55, 49, 49, 55, 65.41, 73.42, 82.41,
  ];
  const CLANG = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0,
  ];

  function scheduleMusicStep(step, t) {
    const i = step % STEP_COUNT;
    if (KICK[i]) musicKick(t);
    if (SNARE[i]) musicSnare(t);
    if (HAT[i]) musicHat(t, !!OPEN_HAT[i]);
    if (BASS_ON[i]) {
      const stepDur = 60 / BPM / 4;
      musicBass(t, BASS_FREQ[i], stepDur * 1.7);
    }
    if (CLANG[i]) musicClang(t);
  }

  function musicTick() {
    if (!musicPlaying || !ctx) return;
    const stepDur = 60 / BPM / 4;
    if (nextStepTime < ctx.currentTime - 0.08) {
      nextStepTime = ctx.currentTime + 0.02;
    }
    while (nextStepTime < ctx.currentTime + LOOKAHEAD) {
      scheduleMusicStep(musicStep, nextStepTime);
      nextStepTime += stepDur;
      musicStep = (musicStep + 1) % STEP_COUNT;
    }
    musicTimer = setTimeout(musicTick, TICK_MS);
  }

  function beginMusic() {
    if (!musicWanted || musicPlaying || !ctx) return;
    musicPlaying = true;
    musicStep = 0;
    nextStepTime = ctx.currentTime + 0.04;
    musicTick();
  }

  function startMusic() {
    musicWanted = true;
    if (musicPlaying) return;
    if (ctx && ctx.state === 'running') {
      beginMusic();
      return;
    }
    ensure()
      .then(() => beginMusic())
      .catch(() => {});
  }

  function stopMusic() {
    musicWanted = false;
    musicPlaying = false;
    if (musicTimer) {
      clearTimeout(musicTimer);
      musicTimer = 0;
    }
    stopMusicNodes();
  }

  function setMuted(flag) {
    muted = !!flag;
    applyMasterLevel();
  }

  return {
    ensure,
    poke,
    sfx,
    startMusic,
    stopMusic,
    setMuted,
  };
}

if (typeof window !== 'undefined') {
  window.createSteelAlleyAudio = createSteelAlleyAudio;
}
if (typeof globalThis !== 'undefined') {
  globalThis.createSteelAlleyAudio = createSteelAlleyAudio;
}
