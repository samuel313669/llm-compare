(() => {
  'use strict';

  const BUILTIN_DEFS = [
    { id: 'house', name: 'House Deep · 124', bpm: 124, bars: 8 },
    { id: 'techno', name: 'Techno Iron · 132', bpm: 132, bars: 8 },
    { id: 'dnb', name: 'DnB Break · 172', bpm: 172, bars: 8 },
    { id: 'hiphop', name: 'Hip-Hop Gold · 92', bpm: 92, bars: 8 },
  ];

  const WORKLET_SRC = `
class DeckProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const o = options.processorOptions || {};
    this.left = o.left || new Float32Array(1);
    this.right = o.right || new Float32Array(1);
    this.pos = 0;
    this.rate = 0;
    this.loopOn = false;
    this.loopA = 0;
    this.loopB = this.left.length;
    this.reverseHold = false;
    this.crush = 0;
    this.holdL = 0;
    this.holdR = 0;
    this.holdN = 0;
    this.port.onmessage = (e) => {
      const m = e.data || {};
      if (m.type === 'load') {
        this.left = m.left;
        this.right = m.right;
        this.loopB = this.left.length;
        this.pos = Math.min(this.pos, Math.max(0, this.left.length - 2));
      } else if (m.type === 'seek') {
        this.pos = m.pos;
      } else if (m.type === 'rate') {
        this.rate = m.rate;
      } else if (m.type === 'loop') {
        this.loopOn = !!m.on;
        this.loopA = m.a || 0;
        this.loopB = m.b || this.left.length;
      } else if (m.type === 'reverse') {
        this.reverseHold = !!m.on;
      } else if (m.type === 'crush') {
        this.crush = m.amount || 0;
      }
    };
  }
  process(_inputs, outputs) {
    const out = outputs[0];
    const outL = out[0];
    const outR = out[1] || out[0];
    const n = this.left.length;
    if (!n || n < 2) {
      outL.fill(0);
      if (outR !== outL) outR.fill(0);
      return true;
    }
    let rate = this.rate;
    if (this.reverseHold) rate = -Math.abs(rate || 1);
    const crushStep = this.crush > 0 ? Math.max(1, (this.crush * 18) | 0) : 1;
    const bits = this.crush > 0 ? Math.max(3, 16 - this.crush * 12) : 16;
    const levels = Math.pow(2, bits);
    for (let i = 0; i < outL.length; i++) {
      let p = this.pos;
      if (this.loopOn) {
        const span = this.loopB - this.loopA;
        if (span > 2) {
          while (p >= this.loopB) p -= span;
          while (p < this.loopA) p += span;
        }
      }
      let sl = 0, sr = 0;
      if (p >= 0 && p < n - 1) {
        const i0 = p | 0;
        const f = p - i0;
        const i1 = i0 + 1;
        sl = this.left[i0] + (this.left[i1] - this.left[i0]) * f;
        sr = this.right[i0] + (this.right[i1] - this.right[i0]) * f;
      }
      if (crushStep > 1) {
        if (this.holdN <= 0) {
          this.holdL = Math.round(sl * levels) / levels;
          this.holdR = Math.round(sr * levels) / levels;
          this.holdN = crushStep;
        }
        sl = this.holdL;
        sr = this.holdR;
        this.holdN--;
      }
      outL[i] = sl;
      outR[i] = sr;
      this.pos += rate;
      if (this.loopOn) {
        const span = this.loopB - this.loopA;
        if (span > 2) {
          while (this.pos >= this.loopB) this.pos -= span;
          while (this.pos < this.loopA) this.pos += span;
        }
      } else {
        if (this.pos > n - 1) this.pos = n - 1;
        if (this.pos < 0) this.pos = 0;
      }
    }
    if ((currentFrame & 511) === 0) this.port.postMessage({ type: 'pos', pos: this.pos });
    return true;
  }
}
registerProcessor('deck-processor', DeckProcessor);
`;

  const state = {
    unlocked: false,
    masterDeck: 'a',
    cueEnabled: false,
    crossfader: 0.5,
    xfCurve: 'smooth',
    selectedDeck: 'a',
    cueQuant: { a: true, b: true },
  };

  let audioCtx = null;
  let masterGain = null;
  let masterAnalyser = null;
  let masterComp = null;
  let mediaDest = null;
  let cueGain = null;
  let fxInput = null;
  let fxDry = null;
  let fxWet = null;
  let ready = false;
  let tracksReady = false;
  let workletReady = false;
  const builtinCache = new Map();
  let mediaRecorder = null;
  let recordChunks = [];
  let lastRecordingBytes = 0;
  let lastRecordingUrl = '';
  let recording = false;
  const activeFx = new Set();
  const fxNodes = {};
  let rafId = 0;
  let lastTs = 0;

  function makeDeck(key) {
    return {
      key,
      trackId: null,
      buffer: null,
      analysis: null,
      pitch: 1,
      pitchRange: 0.16,
      playing: false,
      scratching: false,
      bending: false,
      bendRate: 0,
      platterAngle: 0,
      position: 0,
      scratchRate: 0,
      inertia: 0,
      hotCues: [null, null, null, null],
      loopBeats: 0,
      loopStart: 0,
      loopEnd: 0,
      node: null,
      trim: null,
      low: null,
      mid: null,
      high: null,
      filter: null,
      fader: null,
      xf: null,
      analyser: null,
      postXfAnalyser: null,
      cueSend: null,
      kills: { low: false, mid: false, high: false },
      vinylBrake: 1,
    };
  }

  const decks = { a: makeDeck('a'), b: makeDeck('b') };

  function $(id) { return document.getElementById(id); }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function dbToGain(db) { return Math.pow(10, db / 20); }

  function formatTime(sec, signed) {
    const sign = signed && sec < 0 ? '-' : '';
    const s = Math.abs(sec);
    const m = Math.floor(s / 60);
    const r = s - m * 60;
    return sign + String(m).padStart(2, '0') + ':' + r.toFixed(1).padStart(4, '0');
  }

  function makeNoiseBuffer(ctx, seconds) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function connectEnv(ctx, dest, t, peak, a, d, rel) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * 0.35), t + a + d);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d + rel);
    g.connect(dest);
    return g;
  }

  function playKick(ctx, dest, t, hard) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hard ? 168 : 148, t);
    osc.frequency.exponentialRampToValueAtTime(hard ? 38 : 46, t + 0.11);
    const g = connectEnv(ctx, dest, t, hard ? 1.05 : 0.95, 0.004, 0.08, hard ? 0.28 : 0.34);
    osc.connect(g);
    osc.start(t);
    osc.stop(t + 0.5);
    const click = ctx.createOscillator();
    click.type = 'triangle';
    click.frequency.setValueAtTime(hard ? 2100 : 1600, t);
    const cg = connectEnv(ctx, dest, t, hard ? 0.22 : 0.14, 0.001, 0.01, 0.03);
    click.connect(cg);
    click.start(t);
    click.stop(t + 0.05);
  }

  function playSnare(ctx, dest, noise, t, clap) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = clap ? 1800 : 1900;
    bp.Q.value = clap ? 0.7 : 0.9;
    const g = connectEnv(ctx, dest, t, clap ? 0.55 : 0.62, 0.002, 0.04, clap ? 0.16 : 0.14);
    src.connect(bp); bp.connect(g);
    src.start(t); src.stop(t + 0.28);
    if (!clap) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(196, t);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.08);
      const og = connectEnv(ctx, dest, t, 0.28, 0.002, 0.03, 0.08);
      osc.connect(og); osc.start(t); osc.stop(t + 0.16);
    }
  }

  function playHat(ctx, dest, noise, t, open, amp) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = open ? 6500 : 8000;
    const g = connectEnv(ctx, dest, t, amp, 0.001, open ? 0.05 : 0.012, open ? 0.18 : 0.04);
    src.connect(hp); hp.connect(g);
    src.start(t); src.stop(t + (open ? 0.28 : 0.08));
  }

  function playBass(ctx, dest, t, freq, dur, type, amp) {
    const osc = ctx.createOscillator();
    osc.type = type || 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(freq * 8, t);
    filt.frequency.exponentialRampToValueAtTime(freq * 2.4, t + dur * 0.7);
    filt.Q.value = 4;
    const g = connectEnv(ctx, dest, t, amp, 0.01, dur * 0.25, dur * 0.7);
    osc.connect(filt); filt.connect(g);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  function playChord(ctx, dest, t, freqs, dur, type, amp) {
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = type || 'sawtooth';
      osc.frequency.value = f;
      osc.detune.value = (i - 1) * 6;
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 1400 + i * 180;
      const pan = ctx.createStereoPanner();
      pan.pan.value = (i - 1) * 0.28;
      const g = connectEnv(ctx, dest, t, amp, 0.03, dur * 0.3, dur * 0.65);
      osc.connect(filt); filt.connect(pan); pan.connect(g);
      osc.start(t); osc.stop(t + dur + 0.08);
    });
  }

  async function renderBuiltin(def) {
    const sr = 44100;
    const beat = 60 / def.bpm;
    const duration = def.bars * 4 * beat;
    const ctx = new OfflineAudioContext(2, Math.ceil(duration * sr), sr);
    const master = ctx.createGain();
    master.gain.value = 0.86;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3.2;
    master.connect(comp);
    comp.connect(ctx.destination);
    const noise = makeNoiseBuffer(ctx, 1.2);
    const steps = def.bars * 16;
    const stepDur = beat / 4;

    const houseChords = [
      [220.00, 261.63, 329.63],
      [174.61, 220.00, 261.63],
      [196.00, 246.94, 293.66],
      [164.81, 196.00, 246.94],
    ];
    const technoChords = [
      [110.00, 130.81, 164.81],
      [103.83, 123.47, 155.56],
      [98.00, 116.54, 146.83],
      [87.31, 103.83, 130.81],
    ];
    const dnbChords = [
      [146.83, 174.61, 220.00],
      [130.81, 164.81, 196.00],
      [116.54, 146.83, 174.61],
      [110.00, 138.59, 164.81],
    ];
    const hopChords = [
      [196.00, 246.94, 293.66, 349.23],
      [174.61, 220.00, 261.63, 329.63],
      [164.81, 207.65, 246.94, 311.13],
      [146.83, 185.00, 220.00, 277.18],
    ];

    for (let s = 0; s < steps; s++) {
      const t = s * stepDur;
      const bar = Math.floor(s / 16);
      const st = s % 16;
      if (def.id === 'house') {
        if (st % 4 === 0) playKick(ctx, master, t, false);
        if (st === 4 || st === 12) playSnare(ctx, master, noise, t, true);
        if (st % 2 === 1) playHat(ctx, master, noise, t + (st % 4 === 3 ? 0.012 : 0), st === 14, 0.16);
        if (st % 4 === 0) {
          const roots = [55, 43.65, 49, 41.2];
          playBass(ctx, master, t, roots[bar % 4] * (st === 8 ? 1.5 : 1), beat * 0.92, 'sawtooth', 0.28);
        }
        if (st === 0) playChord(ctx, master, t, houseChords[bar % 4], beat * 3.6, 'sawtooth', 0.07);
      } else if (def.id === 'techno') {
        if (st % 4 === 0) playKick(ctx, master, t, true);
        if (st === 4 || st === 12) playSnare(ctx, master, noise, t, false);
        playHat(ctx, master, noise, t, st === 10, st % 2 === 0 ? 0.12 : 0.18);
        if (st === 6 || st === 14) {
          const rim = ctx.createOscillator();
          rim.type = 'square';
          rim.frequency.value = 840;
          const rg = connectEnv(ctx, master, t, 0.08, 0.001, 0.01, 0.03);
          rim.connect(rg); rim.start(t); rim.stop(t + 0.05);
        }
        if (st % 2 === 0) {
          const seq = [55, 55, 58.27, 55, 49, 55, 61.74, 49];
          playBass(ctx, master, t, seq[(s / 2) % 8 | 0], stepDur * 1.6, 'square', 0.22);
        }
        if (st === 0 || st === 8) playChord(ctx, master, t, technoChords[bar % 4], beat * 1.4, 'square', 0.045);
      } else if (def.id === 'dnb') {
        const kicks = { 0: 1, 6: 1, 10: 1 };
        const snares = { 4: 1, 12: 1, 7: 0.45, 15: 0.35 };
        if (kicks[st]) playKick(ctx, master, t, true);
        if (snares[st]) playSnare(ctx, master, noise, t, snares[st] < 1);
        playHat(ctx, master, noise, t, st === 14, 0.11);
        if (st % 2 === 0) {
          const roots = [73.42, 65.41, 58.27, 55];
          playBass(ctx, master, t, roots[bar % 4], beat * 0.48, 'sawtooth', 0.2);
          playBass(ctx, master, t, roots[bar % 4] * 1.01, beat * 0.48, 'sawtooth', 0.16);
        }
        if (st === 0) playChord(ctx, master, t, dnbChords[bar % 4], beat * 3.8, 'triangle', 0.05);
      } else {
        const swing = (st % 2 === 1) ? 0.028 : 0;
        if (st === 0 || st === 7 || st === 10) playKick(ctx, master, t, false);
        if (st === 4 || st === 12) playSnare(ctx, master, noise, t, false);
        if (st % 2 === 0) playHat(ctx, master, noise, t + swing, st === 14, 0.13);
        if (st === 0 || st === 8) {
          const roots = [49, 43.65, 41.2, 36.71];
          playBass(ctx, master, t, roots[bar % 4], beat * 1.7, 'sine', 0.42);
        }
        if (st === 0) playChord(ctx, master, t, hopChords[bar % 4], beat * 3.7, 'triangle', 0.06);
      }
    }
    return ctx.startRendering();
  }

  function analyzeBuffer(buffer, knownBpm) {
    const ch0 = buffer.getChannelData(0);
    const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;
    const n = ch0.length;
    const bins = 1024;
    const peaks = new Float32Array(bins);
    const low = new Float32Array(bins);
    const mid = new Float32Array(bins);
    const high = new Float32Array(bins);
    const hop = n / bins;
    let lp = 0, bp = 0;
    const sr = buffer.sampleRate;
    const lpA = Math.exp(-2 * Math.PI * 180 / sr);
    const hpA = Math.exp(-2 * Math.PI * 2500 / sr);
    let hp = 0, prev = 0;
    for (let i = 0; i < bins; i++) {
      const a = Math.floor(i * hop);
      const b = Math.min(n, Math.floor((i + 1) * hop));
      let pk = 0, l = 0, m = 0, h = 0, c = 0;
      for (let s = a; s < b; s++) {
        const x = 0.5 * (ch0[s] + ch1[s]);
        const ax = Math.abs(x);
        if (ax > pk) pk = ax;
        lp = lpA * lp + (1 - lpA) * x;
        hp = hpA * (hp + x - prev);
        prev = x;
        bp = x - lp - hp;
        l += lp * lp; m += bp * bp; h += hp * hp; c++;
      }
      peaks[i] = pk;
      low[i] = c ? Math.sqrt(l / c) : 0;
      mid[i] = c ? Math.sqrt(m / c) : 0;
      high[i] = c ? Math.sqrt(h / c) : 0;
    }
    let maxP = 0.0001;
    for (let i = 0; i < bins; i++) if (peaks[i] > maxP) maxP = peaks[i];
    for (let i = 0; i < bins; i++) {
      peaks[i] /= maxP;
      low[i] /= maxP;
      mid[i] /= maxP;
      high[i] /= maxP;
    }
    const bpm = knownBpm || estimateBpm(buffer);
    const gridOffset = knownBpm ? 0 : estimateOffset(buffer, bpm);
    const beat = 60 / bpm;
    const beats = [];
    for (let t = gridOffset; t < buffer.duration - 0.001; t += beat) beats.push(t);
    return { peaks, low, mid, high, bpm, gridOffset, beats };
  }

  function estimateBpm(buffer) {
    const data = buffer.getChannelData(0);
    const sr = buffer.sampleRate;
    const hop = 512;
    const env = [];
    for (let i = 0; i < data.length; i += hop) {
      let e = 0;
      const end = Math.min(data.length, i + hop);
      for (let s = i; s < end; s++) e += data[s] * data[s];
      env.push(Math.sqrt(e / (end - i)));
    }
    const onset = new Float32Array(env.length);
    for (let i = 1; i < env.length; i++) onset[i] = Math.max(0, env[i] - env[i - 1]);
    let bestBpm = 120, best = -1;
    for (let bpm = 80; bpm <= 180; bpm += 0.5) {
      const period = (60 / bpm) * sr / hop;
      let score = 0;
      for (let i = 0; i < onset.length; i++) {
        const j = Math.round(i + period);
        if (j < onset.length) score += onset[i] * onset[j];
      }
      if (score > best) { best = score; bestBpm = bpm; }
    }
    return Math.round(bestBpm * 10) / 10;
  }

  function estimateOffset(buffer, bpm) {
    const data = buffer.getChannelData(0);
    const sr = buffer.sampleRate;
    const win = Math.floor(sr * 0.02);
    let bestT = 0, best = -1;
    const limit = Math.min(data.length, Math.floor(sr * (60 / bpm) * 2));
    for (let i = 0; i < limit; i += win) {
      let e = 0;
      for (let s = i; s < Math.min(data.length, i + win); s++) e += data[s] * data[s];
      if (e > best) { best = e; bestT = i / sr; }
    }
    return bestT;
  }

  function drawScrollWave(canvas, deck, accent) {
    const g = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    g.fillStyle = '#070b11';
    g.fillRect(0, 0, w, h);
    const an = deck.analysis;
    if (!an || !deck.buffer) {
      g.strokeStyle = 'rgba(255,255,255,0.12)';
      g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
      return;
    }
    const dur = deck.buffer.duration;
    const windowSec = 8;
    const midX = w / 2;
    const pxPerSec = w / windowSec;
    const bins = an.peaks.length;
    g.lineWidth = 1;
    for (let x = 0; x < w; x++) {
      const t = deck.position + (x - midX) / pxPerSec;
      if (t < 0 || t > dur) continue;
      const bi = clamp(Math.floor((t / dur) * bins), 0, bins - 1);
      const amp = an.peaks[bi];
      const y = amp * (h * 0.46);
      const r = Math.round(40 + an.low[bi] * 215);
      const gg = Math.round(50 + an.mid[bi] * 180);
      const b = Math.round(70 + an.high[bi] * 185);
      g.strokeStyle = `rgb(${r},${gg},${b})`;
      g.beginPath();
      g.moveTo(x + 0.5, h / 2 - y);
      g.lineTo(x + 0.5, h / 2 + y);
      g.stroke();
    }
    const beat = 60 / (an.bpm || 120);
    const first = an.gridOffset || 0;
    g.strokeStyle = 'rgba(255,255,255,0.16)';
    for (let k = 0; k < 64; k++) {
      const t = first + k * beat;
      const x = midX + (t - deck.position) * pxPerSec;
      if (x < 0 || x > w) continue;
      g.globalAlpha = (k % 4 === 0) ? 0.7 : 0.28;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
    }
    g.globalAlpha = 1;
    if (deck.loopBeats > 0) {
      const x0 = midX + (deck.loopStart - deck.position) * pxPerSec;
      const x1 = midX + (deck.loopEnd - deck.position) * pxPerSec;
      g.fillStyle = 'rgba(61,255,154,0.16)';
      g.fillRect(x0, 0, x1 - x0, h);
    }
    const cueColors = ['#00e8ff', '#ffb020', '#3dff9a', '#ff2ea6'];
    deck.hotCues.forEach((c, i) => {
      if (c == null) return;
      const x = midX + (c - deck.position) * pxPerSec;
      g.fillStyle = cueColors[i];
      g.beginPath();
      g.moveTo(x, 0); g.lineTo(x + 8, 0); g.lineTo(x, 12);
      g.fill();
    });
    g.strokeStyle = accent;
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(midX, 0); g.lineTo(midX, h); g.stroke();
  }

  function drawOverview(canvas, deck) {
    const g = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    g.fillStyle = '#080d14';
    g.fillRect(0, 0, w, h);
    const an = deck.analysis;
    if (!an || !deck.buffer) return;
    const bins = an.peaks.length;
    for (let x = 0; x < w; x++) {
      const bi = clamp(Math.floor((x / w) * bins), 0, bins - 1);
      const y = an.peaks[bi] * (h * 0.46);
      g.strokeStyle = `rgb(${40 + an.low[bi] * 200},${50 + an.mid[bi] * 170},${70 + an.high[bi] * 170})`;
      g.beginPath(); g.moveTo(x + 0.5, h / 2 - y); g.lineTo(x + 0.5, h / 2 + y); g.stroke();
    }
    if (deck.loopBeats > 0) {
      const x0 = (deck.loopStart / deck.buffer.duration) * w;
      const x1 = (deck.loopEnd / deck.buffer.duration) * w;
      g.fillStyle = 'rgba(61,255,154,0.2)';
      g.fillRect(x0, 0, x1 - x0, h);
    }
    const px = (deck.position / deck.buffer.duration) * w;
    g.strokeStyle = '#fff';
    g.beginPath(); g.moveTo(px, 0); g.lineTo(px, h); g.stroke();
  }

  function drawPlatter(deck, accent) {
    const canvas = $('platter-' + deck.key);
    const g = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const cx = w / 2, cy = h / 2;
    g.clearRect(0, 0, w, h);
    g.save();
    g.translate(cx, cy);
    g.fillStyle = '#1a1f28';
    g.beginPath(); g.arc(0, 0, w * 0.495, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#4a5568';
    g.lineWidth = 10;
    g.beginPath(); g.arc(0, 0, w * 0.47, 0, Math.PI * 2); g.stroke();
    g.rotate(deck.platterAngle);
    const vinyl = g.createRadialGradient(0, 0, 18, 0, 0, w * 0.44);
    vinyl.addColorStop(0, '#2b3140');
    vinyl.addColorStop(0.2, '#10141b');
    vinyl.addColorStop(1, '#05070a');
    g.fillStyle = vinyl;
    g.beginPath(); g.arc(0, 0, w * 0.44, 0, Math.PI * 2); g.fill();
    for (let r = 26; r < w * 0.43; r += 2.4) {
      g.strokeStyle = `rgba(255,255,255,${0.025 + ((r * 10) % 7) * 0.006})`;
      g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
    }
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    g.beginPath(); g.arc(0, 0, w * 0.43, -0.4, 0.5); g.stroke();
    g.fillStyle = accent;
    g.beginPath(); g.arc(0, 0, 28, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0b0e14';
    g.beginPath();
    g.moveTo(0, -16); g.lineTo(14, 10); g.lineTo(-14, 10); g.closePath();
    g.fill();
    g.fillStyle = '#dfe7f5';
    g.font = '700 9px Segoe UI';
    g.textAlign = 'center';
    g.fillText(deck.key.toUpperCase(), 0, 4);
    g.restore();
    g.strokeStyle = accent;
    g.globalAlpha = 0.7;
    g.lineWidth = 3;
    g.beginPath(); g.arc(cx, cy, w * 0.488, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 1;
    g.strokeStyle = '#c9d2e3';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(w * 0.86, h * 0.12);
    g.lineTo(w * 0.62, h * 0.38);
    g.stroke();
    g.fillStyle = '#9aa6bb';
    g.beginPath(); g.arc(w * 0.86, h * 0.12, 8, 0, Math.PI * 2); g.fill();
    g.fillStyle = accent;
    g.beginPath(); g.arc(w * 0.62, h * 0.38, 4, 0, Math.PI * 2); g.fill();
  }

  function drawVu(canvas, analyser) {
    const g = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    g.fillStyle = '#070b11';
    g.fillRect(0, 0, w, h);
    if (!analyser) return;
    const data = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(data);
    let peak = 0, sum = 0;
    for (let i = 0; i < data.length; i++) {
      const a = Math.abs(data[i]);
      if (a > peak) peak = a;
      sum += data[i] * data[i];
    }
    const rms = Math.sqrt(sum / data.length);
    const bars = 18;
    for (let i = 0; i < bars; i++) {
      const thresh = (i + 1) / bars;
      const on = peak >= thresh * 0.95 || rms * 2.2 >= thresh;
      const y = h - (i + 1) * (h / bars);
      g.fillStyle = !on ? '#15202c' : (i > 14 ? '#ff4d4d' : i > 10 ? '#ffb020' : '#3dff9a');
      g.fillRect(8, y + 1, w - 16, h / bars - 2);
    }
  }

  function analyserRms(analyser) {
    if (!analyser) return 0;
    const data = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
    return Math.sqrt(sum / data.length);
  }

  function ensureContext() {
    if (audioCtx) return audioCtx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new Ctx();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.9;
    masterComp = audioCtx.createDynamicsCompressor();
    masterComp.threshold.value = -10;
    masterComp.knee.value = 12;
    masterComp.ratio.value = 3;
    masterAnalyser = audioCtx.createAnalyser();
    masterAnalyser.fftSize = 2048;
    cueGain = audioCtx.createGain();
    cueGain.gain.value = 0;
    fxInput = audioCtx.createGain();
    fxDry = audioCtx.createGain();
    fxWet = audioCtx.createGain();
    fxDry.gain.value = 1;
    fxWet.gain.value = 0;
    mediaDest = audioCtx.createMediaStreamDestination();
    masterGain.connect(masterComp);
    masterComp.connect(masterAnalyser);
    masterAnalyser.connect(audioCtx.destination);
    masterAnalyser.connect(mediaDest);
    return audioCtx;
  }

  async function loadWorklet() {
    if (workletReady) return;
    const blob = new Blob([WORKLET_SRC], { type: 'text/javascript' });
    const url = URL.createObjectURL(blob);
    await audioCtx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    workletReady = true;
  }

  function setupFx() {
    const ctx = audioCtx;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 18000;
    lp.Q.value = 0.8;
    const delay = ctx.createDelay(1.5);
    delay.delayTime.value = 0.375;
    const fb = ctx.createGain();
    fb.gain.value = 0.42;
    const delayWet = ctx.createGain();
    delayWet.gain.value = 0;
    delay.connect(fb); fb.connect(delay);
    const gate = ctx.createGain();
    gate.gain.value = 1;
    const conv = ctx.createConvolver();
    conv.buffer = makeIr(ctx, 1.8);
    const verbWet = ctx.createGain();
    verbWet.gain.value = 0;
    const flDelay = ctx.createDelay(0.05);
    flDelay.delayTime.value = 0.006;
    const flFb = ctx.createGain();
    flFb.gain.value = 0.35;
    const flWet = ctx.createGain();
    flWet.gain.value = 0;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.25;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 0.0025;
    lfo.connect(lfoG); lfoG.connect(flDelay.delayTime);
    lfo.start();
    fxNodes.lp = lp;
    fxNodes.delay = delay;
    fxNodes.fb = fb;
    fxNodes.delayWet = delayWet;
    fxNodes.gate = gate;
    fxNodes.conv = conv;
    fxNodes.verbWet = verbWet;
    fxNodes.flDelay = flDelay;
    fxNodes.flFb = flFb;
    fxNodes.flWet = flWet;
    fxNodes.lfo = lfo;
  }

  function makeIr(ctx, seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
    }
    return buf;
  }

  function createDeckGraph(deck) {
    const ctx = audioCtx;
    const node = new AudioWorkletNode(ctx, 'deck-processor', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      processorOptions: {
        left: new Float32Array(2),
        right: new Float32Array(2),
      },
    });
    const trim = ctx.createGain();
    const low = ctx.createBiquadFilter();
    low.type = 'lowshelf'; low.frequency.value = 180;
    const mid = ctx.createBiquadFilter();
    mid.type = 'peaking'; mid.frequency.value = 1000; mid.Q.value = 0.9;
    const high = ctx.createBiquadFilter();
    high.type = 'highshelf'; high.frequency.value = 4200;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 18000;
    const fader = ctx.createGain();
    const xf = ctx.createGain();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    const post = ctx.createAnalyser();
    post.fftSize = 2048;
    const cueSend = ctx.createGain();
    cueSend.gain.value = 0;
    node.connect(trim);
    trim.connect(low); low.connect(mid); mid.connect(high); high.connect(filter);
    filter.connect(fader);
    fader.connect(analyser);
    fader.connect(xf);
    fader.connect(cueSend);
    xf.connect(post);
    xf.connect(fxInput);
    cueSend.connect(cueGain);
    node.port.onmessage = (e) => {
      if (e.data && e.data.type === 'pos' && deck.buffer) {
        deck.position = e.data.pos / deck.buffer.sampleRate;
      }
    };
    deck.node = node;
    deck.trim = trim;
    deck.low = low;
    deck.mid = mid;
    deck.high = high;
    deck.filter = filter;
    deck.fader = fader;
    deck.xf = xf;
    deck.analyser = analyser;
    deck.postXfAnalyser = post;
    deck.cueSend = cueSend;
  }

  function connectFxGraph() {
    const ctx = audioCtx;
    fxInput.connect(fxNodes.lp);
    fxNodes.lp.connect(fxNodes.gate);
    fxNodes.gate.connect(fxDry);
    fxDry.connect(masterGain);
    fxNodes.gate.connect(fxNodes.delay);
    fxNodes.delay.connect(fxNodes.delayWet);
    fxNodes.delayWet.connect(fxWet);
    fxNodes.gate.connect(fxNodes.conv);
    fxNodes.conv.connect(fxNodes.verbWet);
    fxNodes.verbWet.connect(fxWet);
    fxNodes.gate.connect(fxNodes.flDelay);
    fxNodes.flDelay.connect(fxNodes.flFb);
    fxNodes.flFb.connect(fxNodes.flDelay);
    fxNodes.flDelay.connect(fxNodes.flWet);
    fxNodes.flWet.connect(fxWet);
    fxWet.connect(masterGain);
    cueGain.connect(masterGain);
  }

  function loadBufferToDeck(deck, buffer, analysis, trackId) {
    deck.buffer = buffer;
    deck.analysis = analysis;
    deck.trackId = trackId;
    deck.position = 0;
    deck.hotCues = [null, null, null, null];
    deck.loopBeats = 0;
    if (deck.node) {
      deck.node.port.postMessage({
        type: 'load',
        left: buffer.getChannelData(0),
        right: buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : buffer.getChannelData(0),
      });
      deck.node.port.postMessage({ type: 'seek', pos: 0 });
      deck.node.port.postMessage({ type: 'loop', on: true, a: 0, b: buffer.length });
    }
    updateDeckUi(deck);
  }

  function currentRate(deck) {
    if (deck.scratching) return deck.scratchRate;
    if (!deck.playing && Math.abs(deck.inertia) < 0.01) return 0;
    let rate = deck.playing ? deck.pitch : 0;
    if (deck.bending) rate += deck.bendRate;
    rate *= deck.vinylBrake;
    if (!deck.playing && !deck.scratching) rate = deck.inertia;
    return rate;
  }

  function pushRate(deck) {
    if (!deck.node || !deck.buffer) return;
    const rate = currentRate(deck);
    deck.node.port.postMessage({ type: 'rate', rate });
    const spinning = Math.abs(rate) > 0.001 || deck.scratching;
    if (spinning) {
      deck.platterAngle += rate * (Math.PI * 2) / (deck.buffer.sampleRate / 60) * 0;
    }
  }

  function seekDeck(key, seconds) {
    const deck = decks[key];
    if (!deck.buffer) return;
    deck.position = clamp(seconds, 0, deck.buffer.duration);
    if (deck.node) deck.node.port.postMessage({ type: 'seek', pos: deck.position * deck.buffer.sampleRate });
  }

  function setPlaying(key, on) {
    const deck = decks[key];
    deck.playing = !!on;
    deck.inertia = 0;
    if (deck.playing) deck.vinylBrake = 1;
    pushRate(deck);
    const btn = $('play-' + key);
    btn.classList.toggle('active', deck.playing);
    btn.textContent = deck.playing ? 'PAUSE' : 'PLAY';
  }

  function applyPitchRange(key) {
    const range = Number($('pitch-range-' + key).value);
    decks[key].pitchRange = range;
    const el = $('pitch-' + key);
    el.min = '0.5';
    el.max = '1.5';
    el.value = String(clamp(decks[key].pitch, 1 - range, 1 + range));
    decks[key].pitch = Number(el.value);
  }

  function applyEq(deck) {
    const k = deck.key;
    const lowDb = deck.kills.low ? -40 : Number($('eq-low-' + k).value) * 18;
    const midDb = deck.kills.mid ? -40 : Number($('eq-mid-' + k).value) * 18;
    const highDb = deck.kills.high ? -40 : Number($('eq-high-' + k).value) * 18;
    if (deck.low) {
      deck.low.gain.value = lowDb;
      deck.mid.gain.value = midDb;
      deck.high.gain.value = highDb;
    }
  }

  function applyFilter(deck) {
    if (!deck.filter) return;
    const v = Number($('filter-' + deck.key).value);
    if (Math.abs(v - 0.5) < 0.02) {
      deck.filter.type = 'lowpass';
      deck.filter.frequency.value = 18000;
      deck.filter.Q.value = 0.7;
    } else if (v < 0.5) {
      deck.filter.type = 'lowpass';
      const t = v / 0.5;
      deck.filter.frequency.value = 180 + t * t * 16000;
      deck.filter.Q.value = 0.9 + (1 - t) * 4;
    } else {
      deck.filter.type = 'highpass';
      const t = (v - 0.5) / 0.5;
      deck.filter.frequency.value = 40 + t * t * 6000;
      deck.filter.Q.value = 0.9 + t * 3;
    }
  }

  function xfGains(x, curve) {
    if (curve === 'sharp') {
      const a = x < 0.08 ? 1 : x > 0.92 ? 0 : x < 0.5 ? 1 : 1 - (x - 0.5) / 0.42;
      const b = x > 0.92 ? 1 : x < 0.08 ? 0 : x > 0.5 ? 1 : (x - 0.08) / 0.42;
      return { a: clamp(a, 0, 1), b: clamp(b, 0, 1) };
    }
    return { a: Math.cos(x * Math.PI * 0.5), b: Math.sin(x * Math.PI * 0.5) };
  }

  function applyMixer() {
    if (!audioCtx) return;
    const x = Number($('crossfader').value);
    state.crossfader = x;
    const g = xfGains(x, state.xfCurve);
    ['a', 'b'].forEach((k) => {
      const deck = decks[k];
      if (!deck.fader) return;
      deck.trim.gain.value = Number($('gain-' + k).value);
      deck.fader.gain.value = Number($('vol-' + k).value);
      deck.xf.gain.value = g[k];
      applyEq(deck);
      applyFilter(deck);
      deck.cueSend.gain.value = state.cueEnabled ? Number($('cue-mix').value) : 0;
    });
    masterGain.gain.value = Number($('master-vol').value);
    cueGain.gain.value = state.cueEnabled ? 1 : 0;
  }

  function nearestBeat(deck, t) {
    const an = deck.analysis;
    if (!an) return t;
    const beat = 60 / an.bpm;
    const n = Math.round((t - an.gridOffset) / beat);
    return an.gridOffset + n * beat;
  }

  function syncDeck(slaveKey) {
    const master = decks[state.masterDeck];
    const slave = decks[slaveKey];
    if (!master.analysis || !slave.analysis) return;
    if (slaveKey === state.masterDeck) return;
    const masterEff = master.analysis.bpm * master.pitch;
    const newPitch = masterEff / slave.analysis.bpm;
    slave.pitch = clamp(newPitch, 1 - slave.pitchRange, 1 + slave.pitchRange);
    $('pitch-' + slaveKey).value = String(slave.pitch);
    const masterBeat = 60 / (master.analysis.bpm * master.pitch);
    const slaveBeat = 60 / (slave.analysis.bpm * slave.pitch);
    const mPhase = ((master.position - master.analysis.gridOffset) / masterBeat) % 1;
    const phase = mPhase < 0 ? mPhase + 1 : mPhase;
    const sBeats = (slave.position - slave.analysis.gridOffset) / slaveBeat;
    const targetBeats = Math.round(sBeats - phase) + phase;
    seekDeck(slaveKey, slave.analysis.gridOffset + targetBeats * slaveBeat);
    updateDeckUi(slave);
  }

  function setLoop(key, beats) {
    const deck = decks[key];
    if (!deck.buffer || !deck.analysis) return;
    if (deck.loopBeats === beats) {
      deck.loopBeats = 0;
      if (deck.node) deck.node.port.postMessage({ type: 'loop', on: true, a: 0, b: deck.buffer.length });
    } else {
      const beat = 60 / deck.analysis.bpm;
      const start = nearestBeat(deck, deck.position);
      deck.loopBeats = beats;
      deck.loopStart = start;
      deck.loopEnd = Math.min(deck.buffer.duration, start + beats * beat);
      if (deck.node) {
        deck.node.port.postMessage({
          type: 'loop',
          on: true,
          a: deck.loopStart * deck.buffer.sampleRate,
          b: deck.loopEnd * deck.buffer.sampleRate,
        });
      }
    }
    [2, 4, 8, 16].forEach((n) => $('loop-' + n + '-' + key).classList.toggle('active', deck.loopBeats === n));
  }

  function hotCue(key, idx) {
    const deck = decks[key];
    if (!deck.buffer) return;
    if (deck.hotCues[idx] == null) {
      let t = deck.position;
      if (state.cueQuant[key]) t = nearestBeat(deck, t);
      deck.hotCues[idx] = t;
    } else {
      seekDeck(key, deck.hotCues[idx]);
      if (!deck.playing) setPlaying(key, true);
    }
    $('cue-' + key + '-' + (idx + 1)).classList.toggle('lit', deck.hotCues[idx] != null);
  }

  function updateDeckUi(deck) {
    const bpm = deck.analysis ? deck.analysis.bpm * deck.pitch : 0;
    $('bpm-' + deck.key).textContent = deck.analysis ? bpm.toFixed(1) + ' BPM' : '— BPM';
    const dur = deck.buffer ? deck.buffer.duration : 0;
    $('time-' + deck.key).textContent = formatTime(deck.position, false);
    $('remain-' + deck.key).textContent = formatTime(-(dur - deck.position), true);
  }

  function fillTrackSelects() {
    ['a', 'b'].forEach((k) => {
      const sel = $('track-select-' + k);
      sel.innerHTML = '';
      BUILTIN_DEFS.forEach((d) => {
        const opt = document.createElement('option');
        opt.value = d.id;
        opt.textContent = d.name;
        sel.appendChild(opt);
      });
      const custom = document.createElement('option');
      custom.value = 'custom';
      custom.textContent = '本地导入';
      sel.appendChild(custom);
    });
    $('track-select-a').value = 'house';
    $('track-select-b').value = 'techno';
  }

  async function ensureBuiltins() {
    for (const def of BUILTIN_DEFS) {
      if (!builtinCache.has(def.id)) {
        const buffer = await renderBuiltin(def);
        const analysis = analyzeBuffer(buffer, def.bpm);
        builtinCache.set(def.id, { def, buffer, analysis });
      }
    }
  }

  async function loadBuiltin(key, id) {
    const item = builtinCache.get(id);
    if (!item) return;
    loadBufferToDeck(decks[key], item.buffer, item.analysis, id);
    $('track-select-' + key).value = id;
  }

  async function decodeAudioFile(file) {
    const arr = await file.arrayBuffer();
    return audioCtx.decodeAudioData(arr.slice(0));
  }

  async function importFile(key, file) {
    const buffer = await decodeAudioFile(file);
    const analysis = analyzeBuffer(buffer, null);
    loadBufferToDeck(decks[key], buffer, analysis, 'custom');
    $('track-select-' + key).value = 'custom';
    $('status-line').textContent = '已导入 ' + file.name + ' · 估计 ' + analysis.bpm + ' BPM';
  }

  function setFx(id, on) {
    const now = audioCtx.currentTime;
    if (on) activeFx.add(id); else activeFx.delete(id);
    $('fx-' + id).classList.toggle('active', on);
    if (id === 0) {
      fxNodes.lp.frequency.cancelScheduledValues(now);
      fxNodes.lp.frequency.setTargetAtTime(on ? 420 : 18000, now, 0.04);
    } else if (id === 1) {
      const master = decks[state.masterDeck];
      const bpm = master.analysis ? master.analysis.bpm * master.pitch : 124;
      fxNodes.delay.delayTime.setTargetAtTime((60 / bpm) * 0.75, now, 0.01);
      fxNodes.delayWet.gain.setTargetAtTime(on ? 0.55 : 0, now, 0.03);
      fxWet.gain.setTargetAtTime(activeFx.has(1) || activeFx.has(3) || activeFx.has(6) ? 1 : 0, now, 0.03);
    } else if (id === 2) {
      fxNodes.gate.gain.setTargetAtTime(on ? 0.15 : 1, now, 0.005);
    } else if (id === 3) {
      fxNodes.verbWet.gain.setTargetAtTime(on ? 0.6 : 0, now, 0.04);
      fxWet.gain.setTargetAtTime(activeFx.has(1) || activeFx.has(3) || activeFx.has(6) ? 1 : 0, now, 0.03);
    } else if (id === 4) {
      decks.a.vinylBrake = on ? 0.08 : 1;
      decks.b.vinylBrake = on ? 0.08 : 1;
    } else if (id === 5) {
      decks.a.node && decks.a.node.port.postMessage({ type: 'crush', amount: on ? 0.85 : 0 });
      decks.b.node && decks.b.node.port.postMessage({ type: 'crush', amount: on ? 0.85 : 0 });
    } else if (id === 6) {
      fxNodes.flWet.gain.setTargetAtTime(on ? 0.7 : 0, now, 0.03);
      fxWet.gain.setTargetAtTime(activeFx.has(1) || activeFx.has(3) || activeFx.has(6) ? 1 : 0, now, 0.03);
    } else if (id === 7) {
      decks.a.node && decks.a.node.port.postMessage({ type: 'reverse', on });
      decks.b.node && decks.b.node.port.postMessage({ type: 'reverse', on });
    }
  }

  let gateTimer = 0;
  function tickGate(ts) {
    if (!activeFx.has(2) || !audioCtx) return;
    const master = decks[state.masterDeck];
    const bpm = master.analysis ? master.analysis.bpm * master.pitch : 124;
    const step = (60 / bpm) / 4;
    const phase = (audioCtx.currentTime / step) % 1;
    fxNodes.gate.gain.setTargetAtTime(phase < 0.5 ? 1 : 0.05, audioCtx.currentTime, 0.004);
  }

  async function toggleRecord() {
    if (!recording) {
      recordChunks = [];
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
      mediaRecorder = new MediaRecorder(mediaDest.stream, { mimeType: mime });
      mediaRecorder.ondataavailable = (e) => { if (e.data && e.data.size) recordChunks.push(e.data); };
      mediaRecorder.onstop = () => {
        const blob = new Blob(recordChunks, { type: mediaRecorder.mimeType });
        lastRecordingBytes = blob.size;
        if (lastRecordingUrl) URL.revokeObjectURL(lastRecordingUrl);
        lastRecordingUrl = URL.createObjectURL(blob);
        const prev = $('rec-preview');
        prev.src = lastRecordingUrl;
        prev.style.display = 'block';
        const a = document.createElement('a');
        a.href = lastRecordingUrl;
        a.download = 'deckpulse-mix.webm';
        a.click();
      };
      mediaRecorder.start(100);
      recording = true;
      $('record-master').classList.add('armed');
      $('record-master').textContent = 'STOP';
    } else {
      recording = false;
      mediaRecorder.stop();
      $('record-master').classList.remove('armed');
      $('record-master').textContent = 'REC';
    }
  }

  function bindPlatter(key) {
    const canvas = $('platter-' + key);
    const deck = decks[key];
    let lastAng = 0;
    let lastX = 0;
    let lastY = 0;
    let lastRad = 0;
    let lastT = 0;
    let mode = 'scratch';
    const posOf = (e) => {
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width * 2 - 1;
      const y = (e.clientY - r.top) / r.height * 2 - 1;
      return { x, y, rad: Math.hypot(x, y), ang: Math.atan2(y, x) };
    };
    const down = (e) => {
      canvas.setPointerCapture(e.pointerId);
      const p = posOf(e);
      lastAng = p.ang;
      lastX = p.x;
      lastY = p.y;
      lastRad = p.rad;
      lastT = performance.now();
      mode = p.rad > 0.86 ? 'bend' : 'scratch';
      if (mode === 'scratch') {
        deck.scratching = true;
        deck.scratchRate = 0;
      } else {
        deck.bending = true;
        deck.bendRate = 0;
      }
      e.preventDefault();
    };
    const move = (e) => {
      if (!deck.scratching && !deck.bending) return;
      const p = posOf(e);
      let d = p.ang - lastAng;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      const now = performance.now();
      const dt = Math.max(0.008, (now - lastT) / 1000);
      const dx = p.x - lastX;
      const dy = p.y - lastY;
      lastAng = p.ang;
      lastX = p.x;
      lastY = p.y;
      lastT = now;
      if (mode === 'scratch' && deck.buffer) {
        const secPerRev = 1.8;
        const rot = (lastRad > 0.12 && p.rad > 0.12) ? (d / (Math.PI * 2)) * secPerRev : 0;
        const lin = (dx - dy) * 0.55;
        const dSec = Math.abs(rot) >= 0.0012 ? rot : lin;
        lastRad = p.rad;
        deck.scratchRate = dSec / dt;
        deck.position = clamp(deck.position + dSec, 0, deck.buffer.duration);
        deck.platterAngle += Math.abs(rot) >= 0.0012 ? d : dSec / secPerRev * Math.PI * 2;
        if (deck.node) {
          deck.node.port.postMessage({ type: 'seek', pos: deck.position * deck.buffer.sampleRate });
          deck.node.port.postMessage({ type: 'rate', rate: deck.scratchRate });
        }
      } else {
        lastRad = p.rad;
        deck.bendRate = clamp(d / dt * 0.08, -0.35, 0.35);
        pushRate(deck);
      }
    };
    const up = () => {
      if (deck.scratching) {
        deck.inertia = deck.scratchRate;
        deck.scratching = false;
        deck.scratchRate = 0;
      }
      deck.bending = false;
      deck.bendRate = 0;
      pushRate(deck);
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
  }

  function bindOverview(key) {
    const canvas = $('wave-overview-' + key);
    canvas.addEventListener('pointerdown', (e) => {
      const deck = decks[key];
      if (!deck.buffer) return;
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      seekDeck(key, x * deck.buffer.duration);
    });
  }

  function rebuildBeats(deck) {
    const an = deck.analysis;
    if (!an || !deck.buffer) return;
    const beat = 60 / an.bpm;
    while (an.gridOffset < 0) an.gridOffset += beat;
    while (an.gridOffset >= beat) an.gridOffset -= beat;
    const beats = [];
    for (let t = an.gridOffset; t < deck.buffer.duration - 0.001; t += beat) beats.push(t);
    an.beats = beats;
  }

  function bindWaveGrid(key) {
    const canvas = $('wave-scroll-' + key);
    let dragging = false;
    let lastX = 0;
    canvas.style.cursor = 'ew-resize';
    canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      lastX = e.clientX;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const deck = decks[key];
      if (!deck.analysis || !deck.buffer) return;
      const r = canvas.getBoundingClientRect();
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      deck.analysis.gridOffset -= (dx / r.width) * 8;
      rebuildBeats(deck);
    });
    const stop = () => { dragging = false; };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
  }

  function bindUi() {
    $('unlock-audio').addEventListener('click', () => {
    unlockAudio().catch((err) => {
      $('status-line').textContent = '引擎启动失败: ' + (err && err.message ? err.message : String(err));
    });
  });
    ['a', 'b'].forEach((k) => {
      $('play-' + k).addEventListener('click', () => setPlaying(k, !decks[k].playing));
      $('pitch-' + k).addEventListener('input', (e) => {
        decks[k].pitch = Number(e.target.value);
        pushRate(decks[k]);
        updateDeckUi(decks[k]);
      });
      $('pitch-range-' + k).addEventListener('change', () => applyPitchRange(k));
      $('nudge-minus-' + k).addEventListener('click', () => {
        decks[k].pitch = clamp(decks[k].pitch - 0.002, 1 - decks[k].pitchRange, 1 + decks[k].pitchRange);
        $('pitch-' + k).value = String(decks[k].pitch);
        pushRate(decks[k]);
      });
      $('nudge-plus-' + k).addEventListener('click', () => {
        decks[k].pitch = clamp(decks[k].pitch + 0.002, 1 - decks[k].pitchRange, 1 + decks[k].pitchRange);
        $('pitch-' + k).value = String(decks[k].pitch);
        pushRate(decks[k]);
      });
      $('master-' + k).addEventListener('click', () => {
        state.masterDeck = k;
        $('master-a').classList.toggle('active', k === 'a');
        $('master-b').classList.toggle('active', k === 'b');
      });
      $('sync-' + k).addEventListener('click', () => syncDeck(k));
      $('track-select-' + k).addEventListener('change', (e) => {
        if (e.target.value !== 'custom') loadBuiltin(k, e.target.value);
      });
      for (let i = 1; i <= 4; i++) $('cue-' + k + '-' + i).addEventListener('click', () => hotCue(k, i - 1));
      $('cue-clear-' + k).addEventListener('click', () => {
        decks[k].hotCues = [null, null, null, null];
        for (let i = 1; i <= 4; i++) $('cue-' + k + '-' + i).classList.remove('lit');
      });
      $('cue-quant-' + k).addEventListener('click', () => {
        state.cueQuant[k] = !state.cueQuant[k];
        $('cue-quant-' + k).classList.toggle('active', state.cueQuant[k]);
      });
      $('cue-quant-' + k).classList.add('active');
      [2, 4, 8, 16].forEach((n) => $('loop-' + n + '-' + k).addEventListener('click', () => setLoop(k, n)));
      $('import-btn-' + k).addEventListener('click', () => $('import-' + k).click());
      $('import-' + k).addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) importFile(k, f);
      });
      ['eq-high-', 'eq-mid-', 'eq-low-', 'filter-', 'vol-', 'gain-'].forEach((p) => {
        $(p + k).addEventListener('input', applyMixer);
      });
      ['high', 'mid', 'low'].forEach((band) => {
        $('kill-' + band + '-' + k).addEventListener('click', () => {
          decks[k].kills[band] = !decks[k].kills[band];
          $('kill-' + band + '-' + k).classList.toggle('active', decks[k].kills[band]);
          applyMixer();
        });
      });
      bindPlatter(k);
      bindOverview(k);
      bindWaveGrid(k);
    });
    $('crossfader').addEventListener('input', applyMixer);
    $('master-vol').addEventListener('input', applyMixer);
    $('cue-mix').addEventListener('input', applyMixer);
    $('xf-curve').addEventListener('click', () => {
      state.xfCurve = state.xfCurve === 'smooth' ? 'sharp' : 'smooth';
      $('xf-curve').textContent = state.xfCurve === 'smooth' ? 'SMOOTH' : 'SHARP';
      applyMixer();
    });
    $('headphone-cue').addEventListener('click', () => {
      state.cueEnabled = !state.cueEnabled;
      $('headphone-cue').classList.toggle('active', state.cueEnabled);
      applyMixer();
    });
    $('record-master').addEventListener('click', () => toggleRecord());
    for (let i = 0; i < 8; i++) {
      const pad = $('fx-' + i);
      const down = (e) => { e.preventDefault(); setFx(i, true); };
      const up = () => setFx(i, false);
      pad.addEventListener('pointerdown', down);
      pad.addEventListener('pointerup', up);
      pad.addEventListener('pointerleave', up);
      pad.addEventListener('pointercancel', up);
    }
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const k = state.selectedDeck;
      if (e.code === 'Space') { e.preventDefault(); setPlaying(state.masterDeck, !decks[state.masterDeck].playing); }
      if (e.key === 'a' || e.key === 'A') state.selectedDeck = 'a';
      if (e.key === 'b' || e.key === 'B') state.selectedDeck = 'b';
      if (e.key >= '1' && e.key <= '4') hotCue(k, Number(e.key) - 1);
      if (e.key === 'q' || e.key === 'Q') $('cue-quant-' + k).click();
      if (e.key === 'l' || e.key === 'L') setLoop(k, 4);
      if (e.key === 'c' || e.key === 'C') $('headphone-cue').click();
      if (e.key === 'r' || e.key === 'R') toggleRecord();
      if (e.key === 's' || e.key === 'S') syncDeck(k);
      if (e.key === 'm' || e.key === 'M') $('master-' + k).click();
      if (e.key === 'ArrowLeft') $('nudge-minus-' + k).click();
      if (e.key === 'ArrowRight') $('nudge-plus-' + k).click();
    });
  }

  function loop(ts) {
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    ['a', 'b'].forEach((k) => {
      const deck = decks[k];
      if (!deck.scratching && !deck.playing && Math.abs(deck.inertia) > 0.01) {
        deck.inertia *= Math.pow(0.08, dt);
        if (deck.node) deck.node.port.postMessage({ type: 'rate', rate: deck.inertia });
        if (deck.buffer) deck.position = clamp(deck.position + deck.inertia * dt, 0, deck.buffer.duration);
      } else if (!deck.scratching) {
        pushRate(deck);
      }
      const rate = currentRate(deck);
      deck.platterAngle += rate * dt * (Math.PI * 2) / 1.8;
      if (deck.buffer && deck.playing && !deck.scratching && deck.node) {
        let next = deck.position + rate * dt;
        if (deck.loopBeats > 0) {
          const span = Math.max(0.001, deck.loopEnd - deck.loopStart);
          while (next >= deck.loopEnd) next -= span;
          while (next < deck.loopStart) next += span;
        } else {
          const dur = deck.buffer.duration;
          while (next >= dur) next -= dur;
          while (next < 0) next += dur;
        }
        deck.position = next;
      }
      updateDeckUi(deck);
    });
    drawScrollWave($('wave-scroll-a'), decks.a, '#00e8ff');
    drawScrollWave($('wave-scroll-b'), decks.b, '#ff2ea6');
    drawOverview($('wave-overview-a'), decks.a);
    drawOverview($('wave-overview-b'), decks.b);
    drawPlatter(decks.a, '#00e8ff');
    drawPlatter(decks.b, '#ff2ea6');
    drawVu($('vu-a'), decks.a.analyser);
    drawVu($('vu-b'), decks.b.analyser);
    tickGate(ts);
    rafId = requestAnimationFrame(loop);
  }

  async function unlockAudio() {
    const ctx = ensureContext();
    if (ctx.state !== 'running') await ctx.resume();
    ready = ctx.state === 'running';
    state.unlocked = ready;
    if (!ready) return false;
    $('unlock-audio').textContent = '引擎已启动 · 正在合成曲库';
    $('status-line').textContent = '正在离线合成四首内置舞曲…';
    if (!workletReady) {
      await loadWorklet();
      setupFx();
      createDeckGraph(decks.a);
      createDeckGraph(decks.b);
      connectFxGraph();
      applyMixer();
    }
    await ensureBuiltins();
    await loadBuiltin('a', decks.a.trackId && decks.a.trackId !== 'custom' ? decks.a.trackId : 'house');
    await loadBuiltin('b', decks.b.trackId && decks.b.trackId !== 'custom' ? decks.b.trackId : 'techno');
    tracksReady = true;
    window.DeckPulse.tracksReady = true;
    $('unlock-audio').textContent = '引擎已启动 · 可开播混音';
    $('status-line').textContent = '曲库就绪 · House / Techno 已预载';
    if (!rafId) rafId = requestAnimationFrame(loop);
    return true;
  }

  fillTrackSelects();
  bindUi();
  applyPitchRange('a');
  applyPitchRange('b');
  ensureContext();
  drawPlatter(decks.a, '#00e8ff');
  drawPlatter(decks.b, '#ff2ea6');
  drawScrollWave($('wave-scroll-a'), decks.a, '#00e8ff');
  drawScrollWave($('wave-scroll-b'), decks.b, '#ff2ea6');

  window.DeckPulse = {
    state,
    decks,
    get tracksReady() { return tracksReady; },
    set tracksReady(v) { tracksReady = v; },
    getAudioState() { return audioCtx ? audioCtx.state : 'suspended'; },
    isReady() { return !!(ready && audioCtx && audioCtx.state === 'running'); },
    listBuiltins() { return BUILTIN_DEFS.map((d) => ({ id: d.id, name: d.name, bpm: d.bpm })); },
    getDeck(key) {
      const d = decks[key];
      return {
        trackId: d.trackId,
        bufferDuration: d.buffer ? d.buffer.duration : 0,
        peakCount: d.analysis ? d.analysis.peaks.length : 0,
        gridBeats: d.analysis ? d.analysis.beats.length : 0,
        position: d.position,
        pitch: d.pitch,
        bpm: d.analysis ? d.analysis.bpm : 0,
        loopBeats: d.loopBeats,
        playing: d.playing,
      };
    },
    meterDeckRms(key) { return analyserRms(decks[key].analyser); },
    meterBoth() {
      return { a: analyserRms(decks.a.postXfAnalyser), b: analyserRms(decks.b.postXfAnalyser) };
    },
    engineStatus() {
      return {
        a: { hasWorklet: !!(decks.a.node && workletReady) },
        b: { hasWorklet: !!(decks.b.node && workletReady) },
      };
    },
    getWavePlayhead(key) { return decks[key].position; },
    getHotCue(key, idx) { return decks[key].hotCues[idx]; },
    seekDeck,
    pause(key) { setPlaying(key, false); },
    play(key) { setPlaying(key, true); },
    syncDeck,
    decodeAudioFile,
    fxActiveCount() { return activeFx.size; },
    isRecording() { return recording; },
    lastRecordingBytes() { return lastRecordingBytes; },
    unlock: unlockAudio,
  };
})();
