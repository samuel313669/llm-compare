(function (global) {
  "use strict";

  const CF = global.CF || (global.CF = {});

  const TARGET_PEAK = 0.8912509381337456; // -1 dBFS
  const DEFAULT_DURATION = 30;
  const DEFAULT_RATE = 44100;
  const DEMO_BPM = 106;

  CF.audio = {
    ctx: null,
    buffer: null,
    peaks: null,
    source: null,
    gain: null,
    mediaEl: null,
    mediaSource: null,
    startedAt: 0,
    offset: 0,
    playing: false,
    usingMedia: false,
    volume: 0.9,
    synthesized: false,
    fallback: false
  };

  const mediaSourceCache = typeof WeakMap === "function" ? new WeakMap() : null;
  const mediaSourceFallback = [];

  function clamp(n, a, b) {
    n = Number(n);
    if (!isFinite(n)) n = a;
    return Math.max(a, Math.min(b, n));
  }

  function finite(n, fallback) {
    n = Number(n);
    return isFinite(n) ? n : fallback;
  }

  function hashNoise(i) {
    let x = Math.imul((i | 0) ^ 0x9e3779b9, 0x85ebca6b);
    x ^= x >>> 13;
    x = Math.imul(x, 0xc2b2ae35);
    x ^= x >>> 16;
    return ((x >>> 0) / 4294967296) * 2 - 1;
  }

  function midiHz(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function tanhClip(x) {
    if (x > 8) return 1;
    if (x < -8) return -1;
    const e = Math.exp(2 * x);
    return (e - 1) / (e + 1);
  }

  function makeResonator(freq, bw, sampleRate) {
    const r = Math.exp(-Math.PI * bw / sampleRate);
    const w = 2 * Math.PI * freq / sampleRate;
    return { c: 2 * r * Math.cos(w), r2: r * r, g: (1 - r) * 2.4, y1: 0, y2: 0 };
  }

  function resonatorTick(res, x) {
    const y = x + res.c * res.y1 - res.r2 * res.y2;
    res.y2 = res.y1;
    res.y1 = y;
    return y * res.g;
  }

  function glottalPulse(phase) {
    const tp = 0.42;
    const tn = 0.18;
    if (phase < tp) {
      const x = phase / tp;
      return 0.5 * (1 - Math.cos(Math.PI * x));
    }
    if (phase < tp + tn) {
      const y = (phase - tp) / tn;
      return Math.cos(0.5 * Math.PI * y);
    }
    return 0;
  }

  function wordADSR(localT, dur) {
    if (dur <= 0.001) return 0;
    const attack = Math.min(0.016, dur * 0.16);
    const decay = Math.min(0.028, dur * 0.14);
    const release = Math.min(0.05, Math.max(0.018, dur * 0.2));
    const sustain = 0.76;
    if (localT < 0) return 0;
    if (localT < attack) return localT / Math.max(1e-6, attack);
    if (localT < attack + decay) {
      const u = (localT - attack) / Math.max(1e-6, decay);
      return 1 - (1 - sustain) * u;
    }
    if (localT <= dur) return sustain;
    if (localT < dur + release) {
      return sustain * (1 - (localT - dur) / release);
    }
    return 0;
  }

  function cueStart(cue) {
    return finite(cue && (cue.start != null ? cue.start : cue.startTime), 0);
  }

  function cueEnd(cue, fallback) {
    const end = finite(cue && (cue.end != null ? cue.end : cue.endTime), NaN);
    return isFinite(end) ? end : fallback;
  }

  function inferWordList(cue) {
    const raw = String((cue && (cue.zh || cue.text || cue.en || cue.content)) || "").replace(/\s+/g, " ").trim();
    if (!raw) return [];
    const parts = [];
    if (/[\u3400-\u9fff]/.test(raw) && raw.indexOf(" ") < 0) {
      for (let i = 0; i < raw.length; i++) {
        const ch = raw.charAt(i);
        if (!/\s/.test(ch)) parts.push(ch);
      }
    } else {
      raw.split(" ").forEach(function (tok) {
        if (tok) parts.push(tok);
      });
    }
    const start = cueStart(cue);
    const end = Math.max(start + 0.08, cueEnd(cue, start + Math.max(0.4, parts.length * 0.18)));
    const span = end - start;
    return parts.map(function (text, i) {
      return {
        text: text,
        start: start + (span * i) / parts.length,
        end: start + (span * (i + 1)) / parts.length,
        highlight: false
      };
    });
  }

  function collectWords(cues, duration) {
    const words = [];
    const list = Array.isArray(cues) ? cues : [];
    for (let c = 0; c < list.length; c++) {
      const cue = list[c] || {};
      let items = Array.isArray(cue.words) ? cue.words : [];
      if (!items.length) items = inferWordList(cue);
      const n = items.length || 1;
      for (let i = 0; i < items.length; i++) {
        const w = items[i] || {};
        let start = finite(w.start != null ? w.start : (w.t0 != null ? w.t0 : w.s), NaN);
        let end = finite(w.end != null ? w.end : (w.t1 != null ? w.t1 : w.e), NaN);
        if (!isFinite(start) && isFinite(w.time)) start = Number(w.time);
        if (!isFinite(end) && isFinite(w.duration) && isFinite(start)) end = start + Number(w.duration);
        if (!isFinite(start) || !isFinite(end) || end <= start) {
          const cs = cueStart(cue);
          const ce = Math.max(cs + 0.08, cueEnd(cue, cs + 1));
          start = cs + ((ce - cs) * i) / n;
          end = cs + ((ce - cs) * (i + 1)) / n;
        }
        start = clamp(start, 0, duration);
        end = clamp(end, start + 0.03, duration + 0.08);
        words.push({
          text: String(w.text || w.word || w.w || ""),
          start: start,
          end: end,
          highlight: !!w.highlight,
          cueIndex: c,
          wordIndex: words.length
        });
      }
    }
    if (!words.length) {
      const bursts = 12;
      for (let i = 0; i < bursts; i++) {
        const start = 0.18 + (duration - 0.5) * (i / bursts);
        words.push({
          text: "demo" + i,
          start: start,
          end: Math.min(duration, start + 0.28 + (i % 3) * 0.05),
          highlight: i % 4 === 0,
          cueIndex: i,
          wordIndex: i
        });
      }
    }
    words.sort(function (a, b) { return a.start - b.start; });
    return words;
  }

  const PAD_CHORDS = [
    [midiHz(45), midiHz(48), midiHz(52), midiHz(57)],
    [midiHz(41), midiHz(45), midiHz(48), midiHz(53)],
    [midiHz(48), midiHz(52), midiHz(55), midiHz(60)],
    [midiHz(43), midiHz(47), midiHz(50), midiHz(55)]
  ];

  function renderAtmosphere(left, right, n, sampleRate) {
    let lpL = 0;
    let lpR = 0;
    const cutoff = 980;
    const alpha = 1 - Math.exp(-2 * Math.PI * cutoff / sampleRate);
    const phasesA = [0, 0.7, 1.4, 2.1];
    const phasesB = [0.3, 1.1, 1.8, 2.6];
    const bar = 7.5;
    const twoPi = 2 * Math.PI;
    for (let i = 0; i < n; i++) {
      const t = i / sampleRate;
      const barPos = t / bar;
      const idx = Math.floor(barPos) % 4;
      const next = (idx + 1) % 4;
      const local = t - Math.floor(barPos) * bar;
      const fade = clamp((local - (bar - 1.4)) / 1.4, 0, 1);
      const chordA = PAD_CHORDS[idx];
      const chordB = PAD_CHORDS[next];
      const lfo = 0.86 + 0.14 * Math.sin(twoPi * 0.07 * t);
      const width = 0.012 * Math.sin(twoPi * 0.11 * t);
      let mixA = 0;
      let mixB = 0;
      for (let k = 0; k < 4; k++) {
        phasesA[k] += chordA[k] / sampleRate;
        if (phasesA[k] >= 1) phasesA[k] -= 1;
        const amp = k === 0 ? 0.34 : k === 3 ? 0.16 : 0.24;
        mixA += Math.sin(twoPi * phasesA[k]) * amp;
        phasesB[k] += chordB[k] / sampleRate;
        if (phasesB[k] >= 1) phasesB[k] -= 1;
        if (fade > 0) mixB += Math.sin(twoPi * phasesB[k]) * amp;
      }
      const pad = (mixA * (1 - fade) + mixB * fade) * 0.028 * lfo;
      const detune = Math.sin(twoPi * (phasesA[1] + width));
      const sl = pad + detune * 0.010;
      const sr = pad - detune * 0.010;
      lpL += alpha * (sl - lpL);
      lpR += alpha * (sr - lpR);
      left[i] += lpL;
      right[i] += lpR;
    }
  }

  function renderBeat(left, right, n, sampleRate) {
    const beatPeriod = 60 / DEMO_BPM;
    const eighth = beatPeriod * 0.5;
    for (let i = 0; i < n; i++) {
      const t = i / sampleRate;
      const beatIndex = Math.floor(t / beatPeriod);
      const local = t - beatIndex * beatPeriod;
      let kick = 0;
      let kickEnv = 0;
      if (local < 0.24) {
        kickEnv = Math.exp(-local * 13.5);
        const phase = 2 * Math.PI * (46 * local + (118 / 24) * (1 - Math.exp(-24 * local)));
        kick = Math.sin(phase) * kickEnv * 0.30;
        kick += Math.sin(phase * 0.5) * kickEnv * 0.06;
      }
      const duck = 1 - 0.42 * kickEnv;
      left[i] *= duck;
      right[i] *= duck;

      const eighthIndex = Math.floor(t / eighth);
      const eLocal = t - eighthIndex * eighth;
      let hat = 0;
      if (eLocal < 0.038) {
        const hatEnv = Math.exp(-eLocal * 78);
        const noise = hashNoise(i * 3 + 17) * 0.65 + hashNoise(i * 7 + 91) * 0.35;
        const bright = eighthIndex % 2 === 1 ? 0.042 : 0.026;
        hat = noise * hatEnv * bright;
      }
      let snare = 0;
      if (beatIndex % 2 === 1 && local < 0.12) {
        const snEnv = Math.exp(-local * 22);
        snare = hashNoise(i * 11 + 5) * snEnv * 0.055;
        snare += Math.sin(2 * Math.PI * 186 * local) * snEnv * 0.03;
      }
      const pan = eighthIndex % 2 === 0 ? -0.18 : 0.18;
      left[i] += kick + hat * (1 - pan) + snare * 0.92;
      right[i] += kick + hat * (1 + pan) + snare * 1.08;
    }
  }

  function renderVoice(left, right, n, sampleRate, words) {
    for (let w = 0; w < words.length; w++) {
      const word = words[w];
      const dur = Math.max(0.04, word.end - word.start);
      const release = Math.min(0.05, Math.max(0.018, dur * 0.2));
      const i0 = Math.max(0, Math.floor(word.start * sampleRate));
      const i1 = Math.min(n, Math.ceil((word.end + release) * sampleRate));
      const text = word.text || "";
      const code = text.charCodeAt(0) || 64;
      const f0Base = 114 + (word.wordIndex % 6) * 5.5 + (code % 7) * 1.4 + (word.highlight ? 6 : 0);
      const f1 = 490 + (code % 9) * 8;
      const f2 = 1480 + (word.wordIndex % 5) * 28;
      const f3 = 2480 + (code % 6) * 22;
      const r1 = makeResonator(f1, 80, sampleRate);
      const r2 = makeResonator(f2, 110, sampleRate);
      const r3 = makeResonator(f3, 160, sampleRate);
      let phase = (word.wordIndex * 0.17) % 1;
      const gain = (word.highlight ? 0.40 : 0.33) * (0.92 + 0.08 * Math.sin(word.cueIndex));
      const twoPi = 2 * Math.PI;
      for (let i = i0; i < i1; i++) {
        const t = i / sampleRate;
        const localT = t - word.start;
        const env = wordADSR(localT, dur);
        if (env <= 0) continue;
        const vibrato = 1 + 0.012 * Math.sin(twoPi * 5.1 * t + word.wordIndex);
        const decl = 1 - 0.04 * clamp(localT / dur, 0, 1);
        const f0 = f0Base * vibrato * decl;
        phase += f0 / sampleRate;
        if (phase >= 1) phase -= 1;
        const pulse = glottalPulse(phase) * 2 - 0.35;
        const breath = hashNoise(i + word.wordIndex * 97) * 0.07;
        const source = pulse + breath;
        const voiced =
          resonatorTick(r1, source) * 0.62 +
          resonatorTick(r2, source) * 0.34 +
          resonatorTick(r3, source) * 0.20 +
          Math.sin(twoPi * f1 * t) * 0.09 +
          Math.sin(twoPi * f2 * t) * 0.055 +
          Math.sin(twoPi * f3 * t) * 0.03;
        const sample = voiced * env * gain;
        const tilt = 0.04 * Math.sin(word.wordIndex * 0.7);
        left[i] += sample * (1 - tilt);
        right[i] += sample * (1 + tilt);
      }
    }
  }

  function softLimitSample(x) {
    const a = Math.abs(x);
    if (a <= 0.78) return x;
    const y = 0.78 + 0.20 * tanhClip((a - 0.78) / 0.28);
    return x < 0 ? -y : y;
  }

  function limitStereo(left, right, n) {
    let dcL = 0;
    let dcR = 0;
    let prevL = 0;
    let prevR = 0;
    let peak = 0;
    for (let i = 0; i < n; i++) {
      let l = left[i];
      let r = right[i];
      if (!isFinite(l)) l = 0;
      if (!isFinite(r)) r = 0;
      const hpL = l - prevL + 0.995 * dcL;
      const hpR = r - prevR + 0.995 * dcR;
      prevL = l;
      prevR = r;
      dcL = hpL;
      dcR = hpR;
      l = softLimitSample(hpL);
      r = softLimitSample(hpR);
      left[i] = l;
      right[i] = r;
      const a = Math.max(Math.abs(l), Math.abs(r));
      if (a > peak) peak = a;
    }
    const scale = peak > TARGET_PEAK ? TARGET_PEAK / peak : 1;
    for (let i = 0; i < n; i++) {
      let l = left[i] * scale;
      let r = right[i] * scale;
      if (!isFinite(l)) l = 0;
      if (!isFinite(r)) r = 0;
      left[i] = clamp(l, -TARGET_PEAK, TARGET_PEAK);
      right[i] = clamp(r, -TARGET_PEAK, TARGET_PEAK);
    }
  }

  function makeBufferLike(pcm, synthesized) {
    const like = {
      sampleRate: pcm.sampleRate,
      numberOfChannels: 2,
      length: pcm.left.length,
      duration: pcm.left.length / pcm.sampleRate,
      _cfSynthesized: !!synthesized,
      _cfBufferLike: true,
      getChannelData: function (ch) {
        return ch === 1 ? pcm.right : pcm.left;
      },
      copyToChannel: function (src, ch) {
        const dest = ch === 1 ? pcm.right : pcm.left;
        dest.set(src.subarray ? src.subarray(0, dest.length) : src);
      },
      copyFromChannel: function (dest, ch) {
        dest.set(ch === 1 ? pcm.right : pcm.left);
      }
    };
    return like;
  }

  function writePCMToBuffer(buffer, pcm) {
    const left = buffer.getChannelData(0);
    const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
    const n = Math.min(left.length, pcm.left.length);
    for (let i = 0; i < n; i++) {
      left[i] = pcm.left[i];
      right[i] = pcm.right[i];
    }
    buffer._cfSynthesized = true;
    return buffer;
  }

  function wrapPCM(pcm, synthesized) {
    const frames = pcm.left.length;
    const sr = pcm.sampleRate;
    const attempts = [];
    if (CF.audio.ctx && typeof CF.audio.ctx.createBuffer === "function") attempts.push(CF.audio.ctx);
    try {
      const OAC = global.OfflineAudioContext || global.webkitOfflineAudioContext;
      if (OAC) attempts.push(new OAC(2, Math.max(1, frames), sr));
    } catch (e1) {}
    try {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (AC && !CF.audio.ctx) attempts.push(new AC());
    } catch (e2) {}
    for (let i = 0; i < attempts.length; i++) {
      const ctx = attempts[i];
      try {
        const buffer = ctx.createBuffer(2, frames, sr);
        writePCMToBuffer(buffer, pcm);
        buffer._cfSynthesized = !!synthesized;
        return buffer;
      } catch (e3) {
        try {
          const rate = ctx.sampleRate || sr;
          const altFrames = Math.max(1, Math.round(pcm.left.length * rate / sr));
          const buffer = ctx.createBuffer(2, altFrames, rate);
          const left = buffer.getChannelData(0);
          const right = buffer.getChannelData(1);
          for (let s = 0; s < altFrames; s++) {
            const src = Math.min(pcm.left.length - 1, Math.floor(s * sr / rate));
            left[s] = pcm.left[src];
            right[s] = pcm.right[src];
          }
          buffer._cfSynthesized = !!synthesized;
          return buffer;
        } catch (e4) {}
      }
    }
    return makeBufferLike(pcm, synthesized);
  }

  function extractAudio(bufferOrPCM) {
    if (!bufferOrPCM) return null;
    if (typeof bufferOrPCM.getChannelData === "function") {
      const channels = [];
      const count = Math.max(1, bufferOrPCM.numberOfChannels || 1);
      for (let c = 0; c < count; c++) channels.push(bufferOrPCM.getChannelData(c));
      const length = bufferOrPCM.length || (channels[0] ? channels[0].length : 0);
      const sampleRate = bufferOrPCM.sampleRate || DEFAULT_RATE;
      const duration = finite(bufferOrPCM.duration, length / sampleRate);
      return { channels: channels, length: length, sampleRate: sampleRate, duration: duration };
    }
    if (bufferOrPCM.left && bufferOrPCM.left.length) {
      const left = bufferOrPCM.left;
      const right = bufferOrPCM.right && bufferOrPCM.right.length ? bufferOrPCM.right : left;
      const sampleRate = bufferOrPCM.sampleRate || DEFAULT_RATE;
      return {
        channels: right === left ? [left] : [left, right],
        length: left.length,
        sampleRate: sampleRate,
        duration: left.length / sampleRate
      };
    }
    if (bufferOrPCM.channels && bufferOrPCM.channels.length) {
      const channels = bufferOrPCM.channels;
      const length = channels[0].length;
      const sampleRate = bufferOrPCM.sampleRate || DEFAULT_RATE;
      return { channels: channels, length: length, sampleRate: sampleRate, duration: length / sampleRate };
    }
    return null;
  }

  function currentDuration() {
    if (CF.audio.usingMedia && CF.audio.mediaEl && isFinite(CF.audio.mediaEl.duration) && CF.audio.mediaEl.duration > 0) {
      return CF.audio.mediaEl.duration;
    }
    if (CF.audio.buffer && isFinite(CF.audio.buffer.duration) && CF.audio.buffer.duration > 0) {
      return CF.audio.buffer.duration;
    }
    if (CF.state && isFinite(CF.state.duration) && CF.state.duration > 0) return CF.state.duration;
    return DEFAULT_DURATION;
  }

  function stopSourceNode() {
    const src = CF.audio.source;
    CF.audio.source = null;
    if (!src) return;
    try { src.onended = null; } catch (e1) {}
    try { src.stop(); } catch (e2) {}
    try { src.disconnect(); } catch (e3) {}
  }

  function connectGainOutputs() {
    const ctx = CF.audio.ctx;
    const gain = CF.audio.gain;
    if (!ctx || !gain) return;
    try { gain.disconnect(); } catch (e) {}
    try { gain.connect(ctx.destination); } catch (e2) {}
    const extras = CF.audio._exportNodes || [];
    for (let i = 0; i < extras.length; i++) {
      try { gain.connect(extras[i]); } catch (e3) {}
    }
  }

  function ensureGraph() {
    const ctx = CF.ensureAudioContext();
    if (!CF.audio.gain) {
      CF.audio.gain = ctx.createGain();
    }
    const vol = CF.state && isFinite(CF.state.volume) ? CF.state.volume : CF.audio.volume;
    CF.audio.volume = clamp(vol, 0, 1);
    CF.audio.gain.gain.value = CF.audio.volume;
    connectGainOutputs();
    return ctx;
  }

  function cachedMediaSource(el) {
    if (!el) return null;
    if (mediaSourceCache && mediaSourceCache.has(el)) return mediaSourceCache.get(el);
    for (let i = 0; i < mediaSourceFallback.length; i++) {
      if (mediaSourceFallback[i].el === el) return mediaSourceFallback[i].node;
    }
    return el._cfMediaSource || null;
  }

  function rememberMediaSource(el, node) {
    if (!el || !node) return;
    if (mediaSourceCache) mediaSourceCache.set(el, node);
    else mediaSourceFallback.push({ el: el, node: node });
    try { el._cfMediaSource = node; } catch (e) {}
  }

  function disconnectMediaSource() {
    if (CF.audio.mediaSource) {
      try { CF.audio.mediaSource.disconnect(); } catch (e) {}
    }
  }

  function connectMediaSource() {
    if (!CF.audio.mediaSource || !CF.audio.gain) return;
    try { CF.audio.mediaSource.disconnect(); } catch (e) {}
    try { CF.audio.mediaSource.connect(CF.audio.gain); } catch (e2) {}
  }

  function bindMediaEvents(el) {
    if (!el || el._cfAudioBound) return;
    el._cfAudioBound = true;
    el.addEventListener("ended", function () {
      if (CF.audio.mediaEl !== el || !CF.audio.usingMedia) return;
      CF.audio.playing = false;
      CF.audio.offset = finite(el.duration, CF.audio.offset);
    });
    el.addEventListener("play", function () {
      if (CF.audio.mediaEl === el && CF.audio.usingMedia) CF.audio.playing = true;
    });
    el.addEventListener("pause", function () {
      if (CF.audio.mediaEl === el && CF.audio.usingMedia) {
        CF.audio.playing = false;
        CF.audio.offset = finite(el.currentTime, CF.audio.offset);
      }
    });
  }

  function startBufferSource(offset) {
    const ctx = ensureGraph();
    let buffer = CF.audio.buffer;
    if (buffer && buffer._cfBufferLike && CF.audio._pcm) {
      const wrapped = wrapPCM(CF.audio._pcm, true);
      if (wrapped && !wrapped._cfBufferLike) {
        CF.audio.buffer = wrapped;
        buffer = wrapped;
      }
    }
    if (!buffer || buffer._cfBufferLike) return;
    stopSourceNode();
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(CF.audio.gain);
    const gen = (CF.audio._gen = (CF.audio._gen || 0) + 1);
    src.onended = function () {
      if (CF.audio._gen !== gen) return;
      if (!CF.audio.playing) return;
      CF.audio.playing = false;
      CF.audio.offset = buffer.duration || CF.audio.offset;
      CF.audio.source = null;
    };
    const startAt = clamp(offset, 0, Math.max(0, (buffer.duration || 0) - 0.0001));
    try {
      src.start(0, startAt);
    } catch (e) {
      try { src.start(0); } catch (e2) {}
    }
    CF.audio.source = src;
    CF.audio.startedAt = ctx.currentTime;
    CF.audio.offset = startAt;
    CF.audio.playing = true;
  }

  CF.ensureAudioContext = function () {
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) {
      throw new Error("Web Audio API is not available");
    }
    if (!CF.audio.ctx) {
      CF.audio.ctx = new AC();
    }
    if (!CF.audio.gain) {
      CF.audio.gain = CF.audio.ctx.createGain();
      const vol = CF.state && isFinite(CF.state.volume) ? CF.state.volume : CF.audio.volume;
      CF.audio.gain.gain.value = clamp(vol, 0, 1);
      CF.audio.volume = CF.audio.gain.gain.value;
    }
    connectGainOutputs();
    if (CF.audio.ctx.state === "suspended" && typeof CF.audio.ctx.resume === "function") {
      const resumed = CF.audio.ctx.resume();
      if (resumed && typeof resumed.catch === "function") resumed.catch(function () {});
    }
    return CF.audio.ctx;
  };

  CF.synthesizeDemoPCM = function (cues, duration, sampleRate) {
    duration = duration == null ? DEFAULT_DURATION : finite(duration, DEFAULT_DURATION);
    sampleRate = sampleRate == null ? DEFAULT_RATE : finite(sampleRate, DEFAULT_RATE);
    duration = Math.max(0.25, duration);
    sampleRate = Math.max(8000, Math.round(sampleRate));
    if (!cues) {
      if (typeof CF.getCues === "function") cues = CF.getCues();
      else if (CF.state && CF.state.cues) cues = CF.state.cues;
      else cues = CF.DEMO_CUES || [];
    }
    const n = Math.max(1, Math.round(duration * sampleRate));
    const left = new Float32Array(n);
    const right = new Float32Array(n);
    const words = collectWords(cues, duration);
    renderAtmosphere(left, right, n, sampleRate);
    renderBeat(left, right, n, sampleRate);
    renderVoice(left, right, n, sampleRate, words);
    limitStereo(left, right, n);
    const pcm = { sampleRate: sampleRate, left: left, right: right, duration: n / sampleRate };
    CF.audio._pcm = pcm;
    return pcm;
  };

  CF.synthesizeDemoBuffer = function (cues, duration, sampleRate) {
    const pcm = CF.synthesizeDemoPCM(cues, duration, sampleRate);
    const buffer = wrapPCM(pcm, true);
    buffer._cfSynthesized = true;
    return buffer;
  };

  CF.computePeaks = function (bufferOrPCM, bucketCount) {
    const extracted = extractAudio(bufferOrPCM) || extractAudio(CF.audio.buffer) || extractAudio(CF.audio._pcm);
    if (!extracted || !extracted.length) {
      const empty = new Float32Array(Math.max(1, bucketCount || 800));
      CF.audio.peaks = empty;
      return empty;
    }
    const duration = Math.max(0.001, extracted.duration || extracted.length / extracted.sampleRate);
    if (bucketCount == null) bucketCount = Math.max(800, Math.round(duration * 80));
    bucketCount = Math.max(1, bucketCount | 0);
    const peaks = new Float32Array(bucketCount);
    const channels = extracted.channels;
    const length = extracted.length;
    let maxPeak = 0;
    for (let b = 0; b < bucketCount; b++) {
      const i0 = Math.floor((b * length) / bucketCount);
      const i1 = Math.max(i0 + 1, Math.floor(((b + 1) * length) / bucketCount));
      let peak = 0;
      let sumSq = 0;
      let count = 0;
      for (let c = 0; c < channels.length; c++) {
        const data = channels[c];
        const end = Math.min(i1, data.length);
        for (let i = i0; i < end; i++) {
          const v = Math.abs(data[i]);
          if (v > peak) peak = v;
          sumSq += v * v;
          count += 1;
        }
      }
      const rms = count ? Math.sqrt(sumSq / count) : 0;
      const mixed = rms * 0.78 + peak * 0.22;
      peaks[b] = mixed;
      if (mixed > maxPeak) maxPeak = mixed;
    }
    if (maxPeak > 1e-8) {
      const inv = 1 / maxPeak;
      for (let b = 0; b < bucketCount; b++) peaks[b] = peaks[b] * inv;
    }
    CF.audio.peaks = peaks;
    return peaks;
  };

  CF.setBuffer = function (buffer) {
    if (CF.audio.playing && !CF.audio.usingMedia) {
      CF.audio.offset = CF.getCurrentTime();
      stopSourceNode();
      CF.audio.playing = false;
    }
    CF.audio.buffer = buffer || null;
    CF.audio.synthesized = !!(buffer && buffer._cfSynthesized);
    CF.audio.fallback = !!(buffer && buffer._cfFallback);
    if (buffer) {
      CF.computePeaks(buffer);
      if (CF.state && isFinite(buffer.duration) && buffer.duration > 0) {
        CF.state.duration = buffer.duration;
      }
    }
    if (CF.audio.offset > currentDuration()) CF.audio.offset = 0;
    return buffer;
  };

  CF.decodeAudioFile = function (arrayBuffer) {
    const ctx = CF.ensureAudioContext();
    let payload = arrayBuffer;
    try {
      if (arrayBuffer && typeof arrayBuffer.slice === "function") payload = arrayBuffer.slice(0);
    } catch (e) {
      payload = arrayBuffer;
    }
    return new Promise(function (resolve, reject) {
      let settled = false;
      function ok(buf) {
        if (settled) return;
        settled = true;
        if (buf) {
          buf._cfSynthesized = false;
          buf._cfFallback = false;
        }
        resolve(buf);
      }
      function fail(err) {
        if (settled) return;
        settled = true;
        reject(err || new Error("decodeAudioData failed"));
      }
      try {
        const ret = ctx.decodeAudioData(payload, ok, fail);
        if (ret && typeof ret.then === "function") ret.then(ok, fail);
      } catch (err) {
        fail(err);
      }
    });
  };

  CF.getCurrentTime = function () {
    if (CF.audio.usingMedia && CF.audio.mediaEl) {
      const t = finite(CF.audio.mediaEl.currentTime, CF.audio.offset || 0);
      CF.audio.offset = t;
      return t;
    }
    if (CF.audio.playing && CF.audio.ctx) {
      const elapsed = CF.audio.ctx.currentTime - CF.audio.startedAt;
      const t = clamp(CF.audio.offset + elapsed, 0, currentDuration());
      return t;
    }
    return clamp(CF.audio.offset || 0, 0, currentDuration());
  };

  CF.audioPlay = function () {
    const ctx = CF.ensureAudioContext();
    if (ctx.state === "suspended" && typeof ctx.resume === "function") {
      const resumed = ctx.resume();
      if (resumed && typeof resumed.catch === "function") resumed.catch(function () {});
    }
    if (CF.audio.usingMedia && CF.audio.mediaEl) {
      const el = CF.audio.mediaEl;
      connectMediaSource();
      const target = clamp(CF.audio.offset || 0, 0, currentDuration());
      try {
        if (Math.abs((el.currentTime || 0) - target) > 0.02) el.currentTime = target;
      } catch (e) {}
      const played = el.play();
      if (played && typeof played.catch === "function") played.catch(function () {});
      CF.audio.playing = true;
      return played;
    }
    if (!CF.audio.buffer) {
      const cues = (typeof CF.getCues === "function" && CF.getCues()) || (CF.state && CF.state.cues) || CF.DEMO_CUES || [];
      const buf = CF.synthesizeDemoBuffer(cues, currentDuration(), DEFAULT_RATE);
      CF.setBuffer(buf);
    }
    let offset = CF.audio.offset || 0;
    if (offset >= currentDuration() - 0.001) offset = 0;
    startBufferSource(offset);
    return ctx;
  };

  CF.audioPause = function () {
    const t = CF.getCurrentTime();
    CF.audio.offset = t;
    if (CF.audio.usingMedia && CF.audio.mediaEl) {
      try { CF.audio.mediaEl.pause(); } catch (e) {}
    }
    stopSourceNode();
    CF.audio.playing = false;
    return t;
  };

  CF.audioSeek = function (t) {
    const dur = currentDuration();
    t = clamp(t, 0, dur);
    const wasPlaying = CF.audio.playing;
    CF.audio.offset = t;
    if (CF.audio.usingMedia && CF.audio.mediaEl) {
      try { CF.audio.mediaEl.currentTime = t; } catch (e) {}
      if (wasPlaying) {
        const played = CF.audio.mediaEl.play();
        if (played && typeof played.catch === "function") played.catch(function () {});
        CF.audio.playing = true;
      }
      return t;
    }
    if (wasPlaying) {
      stopSourceNode();
      startBufferSource(t);
    } else {
      stopSourceNode();
      CF.audio.playing = false;
    }
    return t;
  };

  CF.audioStop = function () {
    CF.audioPause();
    CF.audio.offset = 0;
    if (CF.audio.mediaEl) {
      try { CF.audio.mediaEl.currentTime = 0; } catch (e) {}
    }
    CF.audio.playing = false;
    return 0;
  };

  CF.play = CF.audioPlay;
  CF.pause = CF.audioPause;
  CF.seek = CF.audioSeek;
  CF.seekAudio = CF.audioSeek;
  CF.stop = CF.audioStop;

  CF.setVolume = function (v) {
    v = clamp(v, 0, 1);
    CF.audio.volume = v;
    if (CF.state) CF.state.volume = v;
    if (CF.audio.gain) CF.audio.gain.gain.value = v;
    if (CF.audio.mediaEl && !CF.audio.mediaSource) {
      try { CF.audio.mediaEl.volume = v; } catch (e) {}
    }
    return v;
  };

  CF.getAudioStats = function () {
    const peaks = CF.audio.peaks;
    let peakMax = 0;
    let peakRms = 0;
    let bucketCount = 0;
    if (peaks && peaks.length) {
      bucketCount = peaks.length;
      let sum = 0;
      for (let i = 0; i < peaks.length; i++) {
        const p = Math.abs(peaks[i] || 0);
        if (p > peakMax) peakMax = p;
        sum += p * p;
      }
      peakRms = Math.sqrt(sum / peaks.length);
    } else {
      const extracted = extractAudio(CF.audio.buffer) || extractAudio(CF.audio._pcm);
      if (extracted) {
        let sum = 0;
        let count = 0;
        for (let c = 0; c < extracted.channels.length; c++) {
          const data = extracted.channels[c];
          for (let i = 0; i < data.length; i++) {
            const v = Math.abs(data[i] || 0);
            if (v > peakMax) peakMax = v;
            sum += v * v;
            count += 1;
          }
        }
        peakRms = count ? Math.sqrt(sum / count) : 0;
      }
    }
    const buffer = CF.audio.buffer;
    const media = CF.audio.usingMedia && CF.audio.mediaEl;
    const duration = currentDuration();
    const sampleRate = (buffer && buffer.sampleRate) || (CF.audio._pcm && CF.audio._pcm.sampleRate) || (CF.audio.ctx && CF.audio.ctx.sampleRate) || DEFAULT_RATE;
    const channels = (buffer && buffer.numberOfChannels) || (CF.audio._pcm ? 2 : 0) || (media ? 2 : 0);
    return {
      duration: duration,
      sampleRate: sampleRate,
      channels: channels,
      peakMax: peakMax,
      peakRms: peakRms,
      bucketCount: bucketCount,
      playing: !!CF.audio.playing,
      currentTime: CF.getCurrentTime(),
      synthesized: !!CF.audio.synthesized,
      fallback: !!CF.audio.fallback
    };
  };

  CF.attachExportAudio = function (dest) {
    if (!dest) return dest;
    ensureGraph();
    if (!CF.audio._exportNodes) CF.audio._exportNodes = [];
    if (CF.audio._exportNodes.indexOf(dest) < 0) {
      CF.audio._exportNodes.push(dest);
      try { CF.audio.gain.connect(dest); } catch (e) {}
    }
    return dest;
  };

  CF.createExportAudioStream = function () {
    const ctx = CF.ensureAudioContext();
    if (!CF.audio._exportDest || CF.audio._exportDest.context !== ctx) {
      CF.audio._exportDest = ctx.createMediaStreamDestination();
      CF.attachExportAudio(CF.audio._exportDest);
    } else {
      CF.attachExportAudio(CF.audio._exportDest);
    }
    if (CF.audio.usingMedia) connectMediaSource();
    return CF.audio._exportDest.stream;
  };

  CF.useMediaElement = function (el) {
    if (!el) return null;
    const ctx = CF.ensureAudioContext();
    if (CF.audio.playing && !CF.audio.usingMedia) {
      CF.audio.offset = CF.getCurrentTime();
      stopSourceNode();
      CF.audio.playing = false;
    }
    if (CF.audio.mediaEl && CF.audio.mediaEl !== el) {
      try { CF.audio.mediaEl.pause(); } catch (e) {}
      disconnectMediaSource();
    }
    CF.audio.mediaEl = el;
    CF.audio.usingMedia = true;
    bindMediaEvents(el);
    let node = cachedMediaSource(el);
    if (!node) {
      try {
        node = ctx.createMediaElementSource(el);
        rememberMediaSource(el, node);
      } catch (err) {
        node = cachedMediaSource(el);
      }
    }
    CF.audio.mediaSource = node;
    if (node) connectMediaSource();
    else {
      try { el.volume = CF.audio.volume; } catch (e2) {}
    }
    try { el.crossOrigin = el.crossOrigin || "anonymous"; } catch (e3) {}
    CF.audio.offset = finite(el.currentTime, 0);
    return node;
  };

  CF.useBufferPlayback = function () {
    if (CF.audio.usingMedia && CF.audio.mediaEl) {
      CF.audio.offset = finite(CF.audio.mediaEl.currentTime, CF.audio.offset);
      try { CF.audio.mediaEl.pause(); } catch (e) {}
    }
    disconnectMediaSource();
    CF.audio.usingMedia = false;
    CF.audio.playing = false;
    stopSourceNode();
    return CF.audio.buffer;
  };

  CF.analyzeMediaPeaksFallback = function (duration) {
    duration = Math.max(0.25, finite(duration, (CF.state && CF.state.duration) || DEFAULT_DURATION));
    const bucketCount = Math.max(800, Math.round(duration * 80));
    const peaks = new Float32Array(bucketCount);
    const cues = (typeof CF.getCues === "function" && CF.getCues()) || (CF.state && CF.state.cues) || [];
    const words = collectWords(cues, duration);
    const beatPeriod = 60 / DEMO_BPM;
    for (let i = 0; i < bucketCount; i++) {
      const t = ((i + 0.5) / bucketCount) * duration;
      const local = t - Math.floor(t / beatPeriod) * beatPeriod;
      const kick = local < 0.12 ? Math.exp(-local * 16) * 0.38 : 0;
      const hat = Math.exp(-((t / (beatPeriod * 0.5)) % 1) * 18) * 0.08;
      let voice = 0.06;
      for (let w = 0; w < words.length; w++) {
        const word = words[w];
        if (t >= word.start && t <= word.end) {
          const u = (t - word.start) / Math.max(0.03, word.end - word.start);
          voice = 0.42 + 0.38 * Math.sin(Math.PI * clamp(u, 0, 1));
          break;
        }
      }
      peaks[i] = voice + kick + hat + 0.03 * Math.abs(hashNoise(i + 3));
    }
    let maxPeak = 0;
    for (let i = 0; i < bucketCount; i++) if (peaks[i] > maxPeak) maxPeak = peaks[i];
    if (maxPeak > 1e-8) {
      for (let i = 0; i < bucketCount; i++) peaks[i] = peaks[i] / maxPeak;
    }
    CF.audio.peaks = peaks;
    CF.audio.synthesized = false;
    CF.audio.fallback = true;
    if (CF.state && duration > 0) CF.state.duration = duration;
    return peaks;
  };

  CF.getPeaks = function () {
    return CF.audio.peaks;
  };
})(window);
