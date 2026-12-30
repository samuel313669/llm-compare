/*
 * work/audio-engine.js
 * 原生 Web Audio API 音频引擎（IIFE，无外部依赖、无网络、无外链音频）。
 * 挂载：window.VinylAudioEngine（class）、window.VinylAudioEngine.TRACKS（元数据数组）。
 *
 * 信号链：
 *   合成/本地源 -> 低通 -> 饱和(WaveShaper) -> 压缩(DynamicsCompressor)
 *              -> 主音量(Gain) -> Analyser -> destination
 *   黑胶底噪：独立增益，位于主音量之后 -> destination，可独立开关 / 调量。
 */
(function (global) {
  'use strict';

  // ------------------------------------------------------------------
  // 工具函数
  // ------------------------------------------------------------------

  function m2f(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function isFiniteNum(v) {
    return typeof v === 'number' && isFinite(v);
  }

  // ------------------------------------------------------------------
  // 内置曲目定义（全部实时合成）
  // 每首 16 小节：8 个和弦，每个和弦占 2 小节；旋律为 F 大调五声音阶。
  // ------------------------------------------------------------------

  var TRACK_DEFS = [
    {
      title: '雨夜咖啡 · Rainy Café',
      subtitle: 'Lo-fi Jazz · Dm9 进行 · 74 BPM',
      bpm: 74,
      bars: 16,
      mood: 'mellow',
      // Dm9 – G13 – Cmaj9 – Am9 – Dm9 – G13 – Bbmaj9 – A9sus
      chords: [
        { root: 50, intervals: [0, 3, 7, 10, 14] },              // Dm9
        { root: 55, intervals: [0, 4, 7, 10, 14, 17, 21] },      // G13
        { root: 48, intervals: [0, 4, 7, 11, 14] },               // Cmaj9
        { root: 57, intervals: [0, 3, 7, 10, 14] },             // Am9
        { root: 50, intervals: [0, 3, 7, 10, 14] },               // Dm9
        { root: 55, intervals: [0, 4, 7, 10, 14, 17, 21] },      // G13
        { root: 58, intervals: [0, 4, 7, 11, 14] },              // Bbmaj9
        { root: 45, intervals: [0, 5, 7, 10, 14] }               // A9sus
      ],
      // 鼓组：kick / 刷军鼓 / 踩镲（小节内拍点，4/4）
      drums: {
        kick: [0],
        snare: [2, 4, 6],
        hat: [0.5, 1.5, 2.5, 3.5]
      },
      // 旋律：每个和弦段落 2 小节（8 拍），F 大调五声 F G A C D
      melody: [
        [{ b: 0, m: 69, d: 1.5 }, { b: 2, m: 72, d: 1 }, { b: 3.5, m: 74, d: 1.5 }, { b: 5, m: 72, d: 1 }, { b: 6.5, m: 69, d: 1.5 }],
        [{ b: 0, m: 67, d: 2 }, { b: 2.5, m: 69, d: 1 }, { b: 4, m: 72, d: 1.5 }, { b: 6, m: 74, d: 2 }],
        [{ b: 0, m: 72, d: 2 }, { b: 2.5, m: 74, d: 1 }, { b: 4, m: 77, d: 1.5 }, { b: 6, m: 74, d: 2 }],
        [{ b: 0, m: 69, d: 1.5 }, { b: 2, m: 67, d: 1 }, { b: 3.5, m: 69, d: 1.5 }, { b: 5, m: 65, d: 2 }],
        [{ b: 0, m: 72, d: 1.5 }, { b: 2, m: 74, d: 1 }, { b: 3.5, m: 72, d: 1.5 }, { b: 5, m: 69, d: 2 }],
        [{ b: 0, m: 67, d: 2 }, { b: 2.5, m: 69, d: 1.5 }, { b: 4.5, m: 69, d: 1 }, { b: 6, m: 67, d: 2 }],
        [{ b: 0, m: 65, d: 2 }, { b: 2.5, m: 67, d: 1 }, { b: 4, m: 69, d: 1.5 }, { b: 6, m: 67, d: 2 }],
        [{ b: 0, m: 69, d: 2 }, { b: 2.5, m: 67, d: 1 }, { b: 4, m: 65, d: 1.5 }, { b: 6, m: 67, d: 2 }]
      ]
    },
    {
      title: '黄昏唱片行 · Golden Hour',
      subtitle: 'Bossa Jazz · Fmaj9 进行 · 82 BPM',
      bpm: 82,
      bars: 16,
      mood: 'bossa',
      // Fmaj9 – Em7 – Dm9 – Cmaj9 – Bbmaj9 – Am7 – Gm9 – C13
      chords: [
        { root: 53, intervals: [0, 4, 7, 11, 14] },               // Fmaj9
        { root: 52, intervals: [0, 3, 7, 10] },                  // Em7
        { root: 50, intervals: [0, 3, 7, 10, 14] },              // Dm9
        { root: 48, intervals: [0, 4, 7, 11, 14] },               // Cmaj9
        { root: 46, intervals: [0, 4, 7, 11, 14] },               // Bbmaj9
        { root: 45, intervals: [0, 3, 7, 10] },                   // Am7
        { root: 43, intervals: [0, 3, 7, 10, 14] },               // Gm9
        { root: 48, intervals: [0, 4, 7, 10, 14, 17, 21] }       // C13
      ],
      drums: {
        kick: [0, 3.5],
        snare: [2, 6],
        hat: [0.5, 1.5, 2.5, 3.5]
      },
      melody: [
        [{ b: 0, m: 77, d: 0.75 }, { b: 1, m: 74, d: 0.75 }, { b: 2, m: 72, d: 1 }, { b: 3.5, m: 74, d: 0.75 }, { b: 4.5, m: 72, d: 0.75 }, { b: 6, m: 69, d: 1.5 }],
        [{ b: 0, m: 69, d: 1 }, { b: 1.5, m: 67, d: 0.75 }, { b: 2.5, m: 65, d: 1 }, { b: 4, m: 67, d: 0.75 }, { b: 5, m: 69, d: 1 }, { b: 6.5, m: 72, d: 1 }],
        [{ b: 0, m: 74, d: 0.75 }, { b: 1, m: 72, d: 0.75 }, { b: 2, m: 69, d: 1 }, { b: 3.5, m: 67, d: 0.75 }, { b: 4.5, m: 69, d: 0.75 }, { b: 6, m: 72, d: 1.5 }],
        [{ b: 0, m: 72, d: 1 }, { b: 1.5, m: 74, d: 0.75 }, { b: 2.5, m: 77, d: 1 }, { b: 4, m: 74, d: 0.75 }, { b: 5, m: 72, d: 0.75 }, { b: 6.5, m: 69, d: 1 }],
        [{ b: 0, m: 69, d: 1 }, { b: 1.5, m: 67, d: 0.75 }, { b: 2.5, m: 65, d: 1 }, { b: 4, m: 67, d: 0.75 }, { b: 5, m: 69, d: 1 }, { b: 6.5, m: 72, d: 1 }],
        [{ b: 0, m: 72, d: 0.75 }, { b: 1, m: 69, d: 0.75 }, { b: 2, m: 67, d: 1 }, { b: 3.5, m: 69, d: 0.75 }, { b: 4.5, m: 67, d: 0.75 }, { b: 6, m: 65, d: 1.5 }],
        [{ b: 0, m: 67, d: 1 }, { b: 1.5, m: 69, d: 0.75 }, { b: 2.5, m: 72, d: 1 }, { b: 4, m: 69, d: 0.75 }, { b: 5, m: 67, d: 0.75 }, { b: 6.5, m: 65, d: 1 }],
        [{ b: 0, m: 72, d: 1 }, { b: 1.5, m: 74, d: 0.75 }, { b: 2.5, m: 77, d: 1.5 }, { b: 4.5, m: 74, d: 0.75 }, { b: 5.5, m: 72, d: 1 }, { b: 7, m: 69, d: 1 }]
      ]
    }
  ];

  // 预计算每首曲目的事件计划（track-time，rate=1 下的秒数）
  function buildPlan(def) {
    var events = [];
    var beatDur = 60 / def.bpm;
    var sectionBeats = 8; // 2 小节 / 段落
    def.chords.forEach(function (ch, si) {
      var t0 = si * sectionBeats * beatDur;
      // Rhodes 和弦击奏：段落第 1 拍与第 5 拍
      events.push({ at: t0, type: 'chord', chord: ch, vel: 0.42, dur: beatDur * 1.6 });
      events.push({ at: t0 + 4 * beatDur, type: 'chord', chord: ch, vel: 0.34, dur: beatDur * 1.6 });
      // 低音贝斯
      var bassRoot = ch.root - 12;
      events.push({ at: t0, type: 'bass', midi: bassRoot, dur: beatDur * 1.2 });
      events.push({ at: t0 + 2 * beatDur, type: 'bass', midi: bassRoot, dur: beatDur });
      events.push({ at: t0 + 4 * beatDur, type: 'bass', midi: bassRoot + 7, dur: beatDur });
      events.push({ at: t0 + 6 * beatDur, type: 'bass', midi: bassRoot + 7, dur: beatDur });
      // 鼓组
      def.drums.kick.forEach(function (b) { events.push({ at: t0 + b * beatDur, type: 'kick' }); });
      def.drums.snare.forEach(function (b) { events.push({ at: t0 + b * beatDur, type: 'snare' }); });
      def.drums.hat.forEach(function (b) { events.push({ at: t0 + b * beatDur, type: 'hat' }); });
      // 主旋律
      var phrase = def.melody[si] || [];
      phrase.forEach(function (n) {
        events.push({ at: t0 + n.b * beatDur, type: 'lead', midi: n.m, dur: n.d * beatDur });
      });
    });
    events.sort(function (a, b) { return a.at - b.at; });
    return events;
  }

  var PLANS = TRACK_DEFS.map(buildPlan);
  var DURATIONS = TRACK_DEFS.map(function (def) {
    return def.bars * 4 * (60 / def.bpm);
  });

  // ------------------------------------------------------------------
  // 引擎类
  // ------------------------------------------------------------------

  function VinylAudioEngine(options) {
    options = options || {};
    this._onEnded = typeof options.onEnded === 'function' ? options.onEnded : null;
    this._onError = typeof options.onError === 'function' ? options.onError : null;

    this._ctx = null;
    this._kind = 'procedural';      // 'procedural' | 'local'
    this._trackIndex = 0;
    this._filename = '';
    this._localDuration = 0;

    this._rate = 1;
    this._volume = 0.8;
    this._noiseEnabled = true;
    this._noiseVolume = 0.5;

    this._playing = false;
    this._ended = false;
    this._offset = 0;              // 暂停 / 进度记忆（track-time 秒）
    this._startAt = 0;             // 当前播放起点对应的 ctx.currentTime
    this._timer = null;
    this._plan = PLANS[0];
    this._duration = DURATIONS[0];
    this._evIndex = 0;

    this._voices = new Set();
    this._noiseTimer = null;
    this._audio = null;
    this._localSource = null;
  }

  // ---------------- 内部：图结构 ----------------

  VinylAudioEngine.prototype._buildGraph = function () {
    var ctx = this._ctx;

    this.inputBus = ctx.createGain();

    this.lowpass = ctx.createBiquadFilter();
    this.lowpass.type = 'lowpass';
    this.lowpass.frequency.value = 11000;
    this.lowpass.Q.value = 0.7;

    this.shaper = ctx.createWaveShaper();
    this.shaper.curve = this._saturationCurve(18);
    this.shaper.oversample = '2x';

    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -18;
    this.comp.knee.value = 24;
    this.comp.ratio.value = 4;
    this.comp.attack.value = 0.006;
    this.comp.release.value = 0.18;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this._volume;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.5;
    this._timeBuf = new Float32Array(this.analyser.fftSize);

    // 干声链路：input -> lowpass -> shaper -> comp -> master -> analyser -> destination
    this.inputBus.connect(this.lowpass);
    this.lowpass.connect(this.shaper);
    this.shaper.connect(this.comp);
    this.comp.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    // 混响总线（发送到 inputBus）
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._makeImpulse(2.2, 2.6);
    this.reverbGain = ctx.createGain();
    this.reverbGain.gain.value = 0.32;
    this.reverb.connect(this.reverbGain);
    this.reverbGain.connect(this.inputBus);

    // 延迟总线（dotted-eighth 反馈）
    var beatDur = 60 / TRACK_DEFS[this._trackIndex].bpm;
    this.delay = ctx.createDelay(1.5);
    this.delay.delayTime.value = beatDur * 0.75;
    this.delayFb = ctx.createGain();
    this.delayFb.gain.value = 0.28;
    this.delayGain = ctx.createGain();
    this.delayGain.gain.value = 0.18;
    this.delay.connect(this.delayFb);
    this.delayFb.connect(this.delay);
    this.delay.connect(this.delayGain);
    this.delayGain.connect(this.inputBus);

    // 黑胶底噪：独立增益，主音量之后 -> destination
    this.noiseGain = ctx.createGain();
    this.noiseGain.gain.value = 0;

    this.noiseFilter = ctx.createBiquadFilter();
    this.noiseFilter.type = 'lowpass';
    this.noiseFilter.frequency.value = 4200;

    this.hissBuffer = this._makeNoiseBuffer(2);
    this.hissSource = ctx.createBufferSource();
    this.hissSource.buffer = this.hissBuffer;
    this.hissSource.loop = true;
    this.hissSource.connect(this.noiseFilter);
    this.noiseFilter.connect(this.noiseGain);
    this.noiseGain.connect(ctx.destination);
    this.hissSource.start();

    // 噼啪爆点（随机短脉冲，经 noiseGain 叠加）
    this._startCrackle();
  };

  VinylAudioEngine.prototype._saturationCurve = function (k) {
    var n = 1024;
    var curve = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var x = (i * 2) / n - 1;
      curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
    }
    return curve;
  };

  VinylAudioEngine.prototype._makeImpulse = function (dur, decay) {
    var rate = this._ctx.sampleRate;
    var len = Math.floor(rate * dur);
    var buf = this._ctx.createBuffer(2, len, rate);
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch);
      for (var i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  };

  VinylAudioEngine.prototype._makeNoiseBuffer = function (dur) {
    var rate = this._ctx.sampleRate;
    var len = Math.floor(rate * dur);
    var buf = this._ctx.createBuffer(1, len, rate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  };

  // ---------------- 内部：声部管理 ----------------

  VinylAudioEngine.prototype._registerVoice = function (voice) {
    this._voices.add(voice);
    return voice;
  };

  VinylAudioEngine.prototype._stopVoice = function (voice, fade) {
    if (!voice || voice.stopped) return;
    voice.stopped = true;
    var now = this._ctx.currentTime;
    var f = fade || 0.025;
    try {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setTargetAtTime(0, now, f);
      voice.nodes.forEach(function (n) {
        try { n.stop(now + f + 0.08); } catch (e) { /* 已停止 */ }
      });
    } catch (e) { /* 忽略节点清理异常 */ }
    var self = this;
    setTimeout(function () { self._voices.delete(voice); }, 150);
  };

  VinylAudioEngine.prototype._stopAllVoices = function (fade) {
    var self = this;
    this._voices.forEach(function (v) { self._stopVoice(v, fade); });
  };

  // ---------------- 内部：乐器声部 ----------------

  VinylAudioEngine.prototype._playChord = function (at, chord, vel, dur) {
    var ctx = this._ctx;
    var self = this;
    var voice = this._registerVoice({ gain: null, nodes: [], stopped: false });
    var g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vel, at + 0.02);
    g.gain.setTargetAtTime(0, at + 0.05, Math.max(0.12, dur * 0.35));
    voice.gain = g;

    var out = ctx.createGain();
    g.connect(out);
    out.connect(this.inputBus);
    out.connect(this.reverb);

    chord.intervals.forEach(function (iv) {
      var midi = chord.root + 12 + iv;
      var f0 = m2f(midi) * self._rate;
      [0, 4].forEach(function (detune) {
        var osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = f0;
        osc.detune.value = detune - 2;
        osc.connect(g);
        osc.start(at);
        osc.stop(at + dur + 0.4);
        voice.nodes.push(osc);
      });
    });
  };

  VinylAudioEngine.prototype._playBass = function (at, midi, dur) {
    var ctx = this._ctx;
    var self = this;
    var voice = this._registerVoice({ gain: null, nodes: [], stopped: false });
    var g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.5, at + 0.02);
    g.gain.setTargetAtTime(0, at + 0.06, Math.max(0.1, dur * 0.4));
    voice.gain = g;

    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    g.connect(lp);
    lp.connect(this.inputBus);

    var osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = m2f(midi) * self._rate;
    osc.connect(g);
    osc.start(at);
    osc.stop(at + dur + 0.3);
    voice.nodes.push(osc);

    var sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.value = m2f(midi - 12) * self._rate;
    var subG = ctx.createGain();
    subG.gain.value = 0.35;
    sub.connect(subG);
    subG.connect(g);
    sub.start(at);
    sub.stop(at + dur + 0.3);
    voice.nodes.push(sub);
  };

  VinylAudioEngine.prototype._playLead = function (at, midi, dur) {
    var ctx = this._ctx;
    var self = this;
    var voice = this._registerVoice({ gain: null, nodes: [], stopped: false });
    var g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.3, at + 0.03);
    g.gain.setTargetAtTime(0, at + Math.min(0.08, dur * 0.5), Math.max(0.09, dur * 0.3));
    voice.gain = g;

    var out = ctx.createGain();
    g.connect(out);
    out.connect(this.inputBus);
    out.connect(this.reverb);
    out.connect(this.delay);

    var f0 = m2f(midi) * self._rate;
    var osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = f0;
    osc.connect(g);
    osc.start(at);
    osc.stop(at + dur + 0.4);
    voice.nodes.push(osc);

    var osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = f0 * 1.005;
    var g2 = ctx.createGain();
    g2.gain.value = 0.5;
    osc2.connect(g2);
    g2.connect(g);
    osc2.start(at);
    osc2.stop(at + dur + 0.4);
    voice.nodes.push(osc2);
  };

  VinylAudioEngine.prototype._playKick = function (at) {
    var ctx = this._ctx;
    var voice = this._registerVoice({ gain: null, nodes: [], stopped: false });
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.55, at);
    g.gain.setTargetAtTime(0, at + 0.01, 0.06);
    voice.gain = g;
    g.connect(this.inputBus);

    var osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, at);
    osc.frequency.exponentialRampToValueAtTime(48, at + 0.11);
    osc.connect(g);
    osc.start(at);
    osc.stop(at + 0.18);
    voice.nodes.push(osc);
  };

  VinylAudioEngine.prototype._playSnare = function (at) {
    var ctx = this._ctx;
    var voice = this._registerVoice({ gain: null, nodes: [], stopped: false });
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.32, at);
    g.gain.setTargetAtTime(0, at + 0.02, 0.07);
    voice.gain = g;

    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1900;
    bp.Q.value = 0.8;
    g.connect(bp);
    bp.connect(this.inputBus);

    var src = ctx.createBufferSource();
    src.buffer = this.hissBuffer;
    src.connect(g);
    src.start(at);
    src.stop(at + 0.25);
    voice.nodes.push(src);
  };

  VinylAudioEngine.prototype._playHat = function (at) {
    var ctx = this._ctx;
    var voice = this._registerVoice({ gain: null, nodes: [], stopped: false });
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.12, at);
    g.gain.setTargetAtTime(0, at + 0.005, 0.02);
    voice.gain = g;

    var hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 8000;
    g.connect(hp);
    hp.connect(this.inputBus);

    var src = ctx.createBufferSource();
    src.buffer = this.hissBuffer;
    src.connect(g);
    src.start(at);
    src.stop(at + 0.08);
    voice.nodes.push(src);
  };

  // 随机噼啪爆点
  VinylAudioEngine.prototype._startCrackle = function () {
    var self = this;
    if (this._noiseTimer) clearInterval(this._noiseTimer);
    this._noiseTimer = setInterval(function () {
      if (!self._ctx || !self._playing) return;
      if (Math.random() > 0.35) return;
      var at = self._ctx.currentTime + Math.random() * 0.08;
      var dur = 0.008 + Math.random() * 0.02;
      var voice = self._registerVoice({ gain: null, nodes: [], stopped: false });
      var g = self._ctx.createGain();
      g.gain.setValueAtTime(0.15 + Math.random() * 0.25, at);
      g.gain.setTargetAtTime(0, at, 0.006);
      voice.gain = g;
      var bp = self._ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2500 + Math.random() * 3000;
      bp.Q.value = 1.2;
      g.connect(bp);
      bp.connect(self.noiseGain);
      var src = self._ctx.createBufferSource();
      src.buffer = self.hissBuffer;
      src.connect(g);
      src.start(at);
      src.stop(at + dur);
      voice.nodes.push(src);
    }, 60);
  };

  // ---------------- 内部：调度 ----------------

  VinylAudioEngine.prototype._scheduleEvent = function (ev, at) {
    switch (ev.type) {
      case 'chord': this._playChord(at, ev.chord, ev.vel, ev.dur); break;
      case 'bass': this._playBass(at, ev.midi, ev.dur); break;
      case 'lead': this._playLead(at, ev.midi, ev.dur); break;
      case 'kick': this._playKick(at); break;
      case 'snare': this._playSnare(at); break;
      case 'hat': this._playHat(at); break;
    }
  };

  VinylAudioEngine.prototype._pump = function () {
    if (!this._ctx || !this._playing) return;
    var now = this._ctx.currentTime;
    var ahead = now + 0.15;

    while (this._evIndex < this._plan.length) {
      var ev = this._plan[this._evIndex];
      var audioAt = this._startAt + (ev.at - this._offset) / this._rate;
      if (audioAt > ahead) break;
      if (audioAt >= now - 0.02) this._scheduleEvent(ev, Math.max(audioAt, now));
      this._evIndex++;
    }

    var pos = this._offset + (now - this._startAt) * this._rate;
    if (pos >= this._duration) this._onNaturalEnd();
  };

  VinylAudioEngine.prototype._restartScheduler = function () {
    if (this._timer) clearInterval(this._timer);
    var self = this;
    this._evIndex = this._plan.findIndex(function (e) { return e.at >= self._offset - 0.001; });
    if (this._evIndex < 0) this._evIndex = this._plan.length;
    this._startAt = this._ctx.currentTime;
    this._timer = setInterval(function () { self._pump(); }, 25);
    this._pump();
  };

  VinylAudioEngine.prototype._updateNoiseGain = function (fade) {
    if (!this._ctx || !this.noiseGain) return;
    var now = this._ctx.currentTime;
    var target = (this._noiseEnabled && this._playing) ? this._noiseVolume * 0.6 : 0;
    this.noiseGain.gain.cancelScheduledValues(now);
    this.noiseGain.gain.setTargetAtTime(target, now, fade || 0.08);
  };

  VinylAudioEngine.prototype._currentTitle = function () {
    if (this._kind === 'local') return this._filename || '本地唱片';
    return TRACK_DEFS[this._trackIndex] ? TRACK_DEFS[this._trackIndex].title : '';
  };

  // ---------------- 公共 API ----------------

  VinylAudioEngine.prototype.ensure = async function () {
    if (this._ctx) {
      if (this._ctx.state === 'suspended') {
        try { await this._ctx.resume(); } catch (e) { this._reportError(e); }
      }
      return this._ctx.state === 'running' || this._ctx.state === 'suspended';
    }
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return false;
    try {
      this._ctx = new AC();
      this._buildGraph();
      if (this._ctx.state === 'suspended') {
        try { await this._ctx.resume(); } catch (e) { this._reportError(e); }
      }
      return true;
    } catch (e) {
      this._reportError(e);
      this._ctx = null;
      return false;
    }
  };

  VinylAudioEngine.prototype.play = async function () {
    var ok = await this.ensure();
    if (!ok || !this._ctx) return false;
    if (this._ctx.state === 'suspended') {
      try { await this._ctx.resume(); } catch (e) { this._reportError(e); }
    }
    if (this._playing) return true;

    if (this._ended) {
      this._offset = 0;
      this._ended = false;
      if (this._kind === 'local' && this._audio) {
        try { this._audio.currentTime = 0; } catch (e) { /* 忽略 */ }
      }
    }
    if (typeof this._pendingSeek === 'number') {
      this._offset = this._pendingSeek;
      this._pendingSeek = null;
    }
    this._playing = true;

    if (this._kind === 'local') {
      if (this._audio) {
        try {
          this._audio.playbackRate = this._rate;
          this._audio.preservesPitch = false;
          await this._audio.play();
        } catch (e) { this._reportError(e); }
      }
    } else {
      this._restartScheduler();
    }
    this._updateNoiseGain(0.05);
    return true;
  };

  VinylAudioEngine.prototype.pause = function () {
    if (!this._playing) return;
    this._offset = this.getPosition();
    this._playing = false;

    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
    if (this._kind === 'local') {
      if (this._audio) { try { this._audio.pause(); } catch (e) { /* 忽略 */ } }
    } else {
      this._stopAllVoices(0.03);
    }
    this._updateNoiseGain(0.05);
  };

  VinylAudioEngine.prototype.selectTrack = async function (index) {
    var idx = Number(index);
    if (idx !== 0 && idx !== 1) return false;
    var wasPlaying = this._playing;
    if (this._playing) this.pause();
    this._kind = 'procedural';
    this._trackIndex = idx;
    this._filename = '';
    this._localDuration = 0;
    this._plan = PLANS[idx];
    this._duration = DURATIONS[idx];
    this._offset = 0;
    this._ended = false;
    if (wasPlaying) await this.play();
    return true;
  };

  VinylAudioEngine.prototype.loadLocalFile = async function (file) {
    var self = this;
    if (!file) throw new Error('缺少文件');
    var type = (file.type || '').toLowerCase();
    var name = file.name || '本地唱片';
    var ext = name.split('.').pop().toLowerCase();
    var okType = type === 'audio/mpeg' || type === 'audio/mp3' || type === 'audio/wav' ||
      type === 'audio/wave' || type === 'audio/x-wav' ||
      ext === 'mp3' || ext === 'wav';
    if (!okType) throw new Error('仅支持 .mp3 / .wav 音频文件');

    await this.ensure();
    if (!this._ctx) throw new Error('AudioContext 不可用');

    if (!this._audio) {
      this._audio = document.createElement('audio');
      this._audio.preload = 'auto';
      this._audio.style.display = 'none';
      document.body.appendChild(this._audio);
      this._audio.addEventListener('ended', function () { self._onNaturalEnd(); });
      this._localSource = this._ctx.createMediaElementSource(this._audio);
      this._localSource.connect(this.inputBus);
    }

    var url = URL.createObjectURL(file);
    this._audio.src = url;
    await new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { reject(new Error('音频加载超时')); }, 15000);
      self._audio.addEventListener('loadedmetadata', function () {
        clearTimeout(timer);
        resolve();
      }, { once: true });
      self._audio.addEventListener('error', function () {
        clearTimeout(timer);
        reject(new Error('音频解码失败'));
      }, { once: true });
    });

    this._kind = 'local';
    this._filename = name;
    this._localDuration = isFiniteNum(this._audio.duration) ? this._audio.duration : 0;
    this._offset = 0;
    this._ended = false;
    this._playing = false;
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
    this._stopAllVoices(0.02);
    this._updateNoiseGain(0.05);
    return { name: name, duration: this._localDuration };
  };

  VinylAudioEngine.prototype.setRate = function (rate) {
    var r = clamp(Number(rate) || 1, 0.5, 2);
    if (this._kind === 'local' && this._audio) {
      this._rate = r;
      try {
        this._audio.playbackRate = r;
        this._audio.preservesPitch = false;
        this._audio.webkitPreservesPitch = false;
        this._audio.mozPreservesPitch = false;
      } catch (e) { this._reportError(e); }
      return;
    }
    // 合成曲目播放中变速：先按旧速率结算当前位置，再立即以新速率/新音高重排未来音符
    if (this._ctx && this._playing) {
      var pos = this.getPosition();
      this._offset = pos;
      this._rate = r;
      this._startAt = this._ctx.currentTime;
      this._stopAllVoices(0.025);
      this._restartScheduler();
      return;
    }
    this._rate = r;
  };

  VinylAudioEngine.prototype.setVolume = function (value) {
    this._volume = clamp(Number(value) || 0, 0, 1);
    if (this._ctx && this.masterGain) {
      var now = this._ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this._volume, now, 0.05);
    }
  };

  VinylAudioEngine.prototype.setNoiseEnabled = function (enabled) {
    this._noiseEnabled = !!enabled;
    this._updateNoiseGain(0.05);
  };

  VinylAudioEngine.prototype.setNoiseVolume = function (value) {
    this._noiseVolume = clamp(Number(value) || 0, 0, 1);
    this._updateNoiseGain(0.05);
  };

  VinylAudioEngine.prototype.getPosition = function () {
    if (!this._ctx) return 0;
    if (this._kind === 'local') {
      return this._audio ? clamp(this._audio.currentTime, 0, this.getDuration()) : 0;
    }
    var pos = this._playing
      ? this._offset + (this._ctx.currentTime - this._startAt) * this._rate
      : this._offset;
    return clamp(pos, 0, this.getDuration());
  };

  VinylAudioEngine.prototype.getDuration = function () {
    if (this._kind === 'local') {
      return isFiniteNum(this._localDuration) && this._localDuration > 0 ? this._localDuration : 0;
    }
    return this._duration;
  };

  VinylAudioEngine.prototype.getProgress = function () {
    var d = this.getDuration();
    if (d <= 0) return 0;
    return clamp(this.getPosition() / d, 0, 1);
  };

  VinylAudioEngine.prototype.getSourceInfo = function () {
    return {
      kind: this._kind,
      trackIndex: this._kind === 'procedural' ? this._trackIndex : null,
      title: this._currentTitle(),
      subtitle: this._kind === 'procedural' && TRACK_DEFS[this._trackIndex]
        ? TRACK_DEFS[this._trackIndex].subtitle : '',
      filename: this._kind === 'local' ? this._filename : null,
      duration: this.getDuration()
    };
  };

  VinylAudioEngine.prototype.seekFraction = async function (fraction) {
    var f = clamp(Number(fraction) || 0, 0, 1);
    var dur = this.getDuration();
    var pos = f * dur;
    if (!this._ctx) { this._pendingSeek = pos; return; }

    if (this._kind === 'local') {
      if (this._audio) { try { this._audio.currentTime = pos; } catch (e) { this._reportError(e); } }
      this._offset = pos;
    } else {
      this._offset = pos;
      this._stopAllVoices(0.02);
      if (this._playing) this._restartScheduler();
    }
  };

  VinylAudioEngine.prototype.getMetrics = function () {
    var base = {
      contextState: 'uninitialized',
      playing: false,
      rms: 0,
      peak: 0,
      activeVoices: this._voices ? this._voices.size : 0,
      noiseLevel: 0,
      position: 0,
      duration: this.getDuration(),
      progress: this.getProgress(),
      rate: this._rate,
      kind: this._kind,
      title: this._currentTitle()
    };
    if (!this._ctx) return base;

    var rms = 0, peak = 0;
    try {
      this.analyser.getFloatTimeDomainData(this._timeBuf);
      var sum = 0;
      for (var i = 0; i < this._timeBuf.length; i++) {
        var v = this._timeBuf[i];
        sum += v * v;
        if (Math.abs(v) > peak) peak = Math.abs(v);
      }
      rms = Math.sqrt(sum / this._timeBuf.length);
    } catch (e) { /* 分析器暂不可用 */ }

    var noiseLevel = (this._noiseEnabled && this._playing) ? this._noiseVolume * 0.6 : 0;
    return {
      contextState: this._ctx.state,
      playing: this._playing,
      rms: rms,
      peak: peak,
      activeVoices: this._voices.size,
      noiseLevel: noiseLevel,
      position: this.getPosition(),
      duration: this.getDuration(),
      progress: this.getProgress(),
      rate: this._rate,
      kind: this._kind,
      title: this._currentTitle()
    };
  };

  // ---------------- 内部：结束 / 错误 ----------------

  VinylAudioEngine.prototype._onNaturalEnd = function () {
    if (this._ended || !this._playing) return;
    this._playing = false;
    this._ended = true;
    this._offset = this.getDuration();
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
    this._stopAllVoices(0.03);
    this._updateNoiseGain(0.05);
    if (this._onEnded) {
      try { this._onEnded(); } catch (e) { this._reportError(e); }
    }
  };

  VinylAudioEngine.prototype._reportError = function (e) {
    if (this._onError) { try { this._onError(e); } catch (err) { /* 忽略 */ } }
  };

  // 静态元数据
  VinylAudioEngine.TRACKS = TRACK_DEFS.map(function (d, i) {
    return {
      index: i,
      title: d.title,
      subtitle: d.subtitle,
      bpm: d.bpm,
      bars: d.bars,
      kind: 'procedural'
    };
  });

  global.VinylAudioEngine = VinylAudioEngine;
})(window);
