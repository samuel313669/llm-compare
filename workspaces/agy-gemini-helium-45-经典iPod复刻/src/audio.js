(function (global) {
  'use strict';

  var DEFAULT_VOLUME = 0.72;
  var MASTER_GAIN_MAX = 0.65;
  var VOLUME_CURVE_EXP = 1.8;
  var SCHEDULER_INTERVAL_MS = 30;
  var LOOKAHEAD_SEC = 0.12;
  var STALE_NOTE_GRACE_SEC = 0.05;
  var SCRUB_BLIP_INTERVAL_MS = 140;
  var CLICK_BURST_AUDIO_MS = 12;

  var audioCtx = null;
  var musicGain = null;
  var fxGain = null;
  var compressor = null;
  var noiseBuffer = null;

  var activeMusicVoices = new Set();
  var activeFxVoices = new Set();

  var volume = DEFAULT_VOLUME;
  var clickEnabled = true;
  var clickCount = 0;

  var currentTrack = null;
  var trackId = null;
  var trackBpm = 120;
  var duration = 0;
  var events = [];
  var melodicEvents = [];

  var playing = false;
  var currentTime = 0;
  var scrubRate = 1;
  var schedulerIndex = 0;
  var schedulerTimer = null;
  var lastTickPerf = 0;
  var lastTickAudio = null;
  var lastClickPerf = -1000;
  var lastScrubBlipPerf = 0;
  var lastReportedTime = -1;
  var endedEmitted = false;

  var endedListeners = new Set();
  var progressListeners = new Set();

  function clamp(val, min, max) {
    if (val < min) return min;
    if (val > max) return max;
    return val;
  }

  function perfNow() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function computeMusicGain(vol) {
    return Math.pow(clamp(vol, 0, 1), VOLUME_CURVE_EXP) * MASTER_GAIN_MAX;
  }

  function safeDisconnect(node) {
    if (!node) return;
    try {
      node.disconnect();
    } catch (_) {}
  }

  function safeStopNode(node, when) {
    if (!node || typeof node.stop !== 'function') return;
    try {
      if (typeof when === 'number') {
        node.stop(when);
      } else {
        node.stop();
      }
    } catch (_) {
      try {
        node.stop();
      } catch (__) {}
    }
  }

  function getAudioCtor() {
    if (typeof window === 'undefined') return null;
    return window.AudioContext || window.webkitAudioContext || null;
  }

  function createNoiseBuffer(ctx) {
    var length = Math.max(1, Math.floor(ctx.sampleRate * 1.0));
    var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function ensureContext() {
    if (audioCtx && audioCtx.state !== 'closed') {
      return audioCtx;
    }
    var Ctor = getAudioCtor();
    if (!Ctor) return null;
    try {
      audioCtx = new Ctor();

      compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 12;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.14;
      compressor.connect(audioCtx.destination);

      musicGain = audioCtx.createGain();
      musicGain.gain.value = computeMusicGain(volume);
      musicGain.connect(compressor);

      // Clicker and Brick SFX stay audible regardless of headphone music volume,
      // gated solely by clickEnabled (silent mode).
      fxGain = audioCtx.createGain();
      fxGain.gain.value = 0.72;
      fxGain.connect(compressor);

      noiseBuffer = createNoiseBuffer(audioCtx);
      return audioCtx;
    } catch (_) {
      audioCtx = null;
      musicGain = null;
      fxGain = null;
      compressor = null;
      noiseBuffer = null;
      return null;
    }
  }

  function getRunningAudioTime() {
    if (audioCtx && audioCtx.state === 'running') {
      return audioCtx.currentTime;
    }
    return null;
  }

  function isAudioReady() {
    return Boolean(audioCtx && audioCtx.state === 'running' && musicGain);
  }

  function updateMusicGainNode() {
    if (!audioCtx || !musicGain) return;
    var target = computeMusicGain(volume);
    try {
      var now = audioCtx.currentTime;
      musicGain.gain.cancelScheduledValues(now);
      musicGain.gain.setTargetAtTime(target, now, 0.015);
    } catch (_) {
      try {
        musicGain.gain.value = target;
      } catch (__) {}
    }
  }

  function registerVoice(set, primaryNode, allSources, gainNode, cleanupNodes, startTime) {
    var voice = {
      cleaned: false,
      startTime: startTime,
      sources: allSources,
      gainNode: gainNode,
      cleanupNodes: cleanupNodes || [],
      stopNow: function (now) {
        if (voice.cleaned) return;
        if (voice.startTime > now + 0.004) {
          for (var i = 0; i < voice.sources.length; i++) {
            safeStopNode(voice.sources[i], now);
          }
          voice.cleanup();
          return;
        }
        try {
          voice.gainNode.gain.cancelScheduledValues(now);
          voice.gainNode.gain.setTargetAtTime(0.0001, now, 0.005);
        } catch (_) {}
        var stopAt = now + 0.024;
        for (var j = 0; j < voice.sources.length; j++) {
          safeStopNode(voice.sources[j], stopAt);
        }
        if (typeof setTimeout === 'function') {
          setTimeout(voice.cleanup, 36);
        } else {
          voice.cleanup();
        }
      },
      cleanup: function () {
        if (voice.cleaned) return;
        voice.cleaned = true;
        set.delete(voice);
        safeDisconnect(voice.gainNode);
        for (var i = 0; i < voice.cleanupNodes.length; i++) {
          safeDisconnect(voice.cleanupNodes[i]);
        }
        for (var j = 0; j < voice.sources.length; j++) {
          safeDisconnect(voice.sources[j]);
        }
      }
    };

    set.add(voice);
    if (primaryNode) {
      primaryNode.onended = function () {
        voice.cleanup();
      };
    }
    return voice;
  }

  function stopVoices(set) {
    if (!set.size) return;
    var now = audioCtx ? audioCtx.currentTime : 0;
    var snapshot = Array.from(set);
    for (var i = 0; i < snapshot.length; i++) {
      snapshot[i].stopNow(now);
    }
  }

  function applyADSR(gainParam, when, peak, attack, decay, sustainRatio, dur, release) {
    var safePeak = Math.max(0.0002, peak);
    var atk = Math.max(0.001, attack);
    var rel = Math.max(0.008, release);
    var susLevel = Math.max(0.0001, safePeak * clamp(sustainRatio, 0.0001, 1));
    var noteEnd = when + Math.max(dur, atk + 0.01);

    gainParam.setValueAtTime(0.0001, when);
    gainParam.linearRampToValueAtTime(safePeak, when + atk);

    if (when + atk + decay < noteEnd) {
      gainParam.exponentialRampToValueAtTime(susLevel, when + atk + Math.max(0.004, decay));
      gainParam.setValueAtTime(susLevel, noteEnd);
    } else {
      var midRatio = clamp((noteEnd - (when + atk)) / Math.max(0.004, decay), 0, 1);
      var endVal = Math.max(0.0001, safePeak + (susLevel - safePeak) * midRatio);
      gainParam.exponentialRampToValueAtTime(endVal, noteEnd);
    }

    gainParam.exponentialRampToValueAtTime(0.0001, noteEnd + rel);
    return noteEnd + rel + 0.015;
  }

  function applyPluckEnv(gainParam, when, peak, attack, decaySec) {
    var safePeak = Math.max(0.0002, peak);
    var atk = Math.max(0.001, attack);
    var dec = Math.max(0.015, decaySec);
    gainParam.setValueAtTime(0.0001, when);
    gainParam.linearRampToValueAtTime(safePeak, when + atk);
    gainParam.exponentialRampToValueAtTime(0.0001, when + atk + dec);
    return when + atk + dec + 0.015;
  }

  function createFilter(type, freq, q) {
    var filter = audioCtx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    if (typeof q === 'number') filter.Q.value = q;
    return filter;
  }

  function addVibrato(osc, when, stopAt, rateHz, depthCents, delaySec) {
    var lfo = audioCtx.createOscillator();
    var lfoGain = audioCtx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(rateHz, when);
    var onset = when + Math.max(0, delaySec || 0);
    lfoGain.gain.setValueAtTime(0.0001, when);
    if (delaySec && delaySec > 0) {
      lfoGain.gain.setValueAtTime(0.0001, onset);
      lfoGain.gain.linearRampToValueAtTime(depthCents, onset + 0.14);
    } else {
      lfoGain.gain.linearRampToValueAtTime(depthCents, when + 0.08);
    }
    lfo.connect(lfoGain);
    lfoGain.connect(osc.detune);
    lfo.start(when);
    lfo.stop(stopAt);
    return { lfo: lfo, lfoGain: lfoGain };
  }

  function spawnNoise(bus, set, when, dur, peak, filterType, startFreq, endFreq, q, attack) {
    if (!audioCtx || !noiseBuffer || !bus) return;
    var src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = dur > 0.8;

    var filter = createFilter(filterType, startFreq, q);
    if (typeof endFreq === 'number' && endFreq !== startFreq) {
      filter.frequency.setValueAtTime(Math.max(40, startFreq), when);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), when + dur);
    }

    var gain = audioCtx.createGain();
    var end = applyPluckEnv(gain.gain, when, peak, attack || 0.001, dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus);

    var maxOffset = Math.max(0, noiseBuffer.duration - Math.min(dur, 0.25));
    var offset = Math.random() * maxOffset;
    src.start(when, offset);
    src.stop(end);
    registerVoice(set, src, [src], gain, [filter], when);
  }

  function spawnTone(opts) {
    if (!audioCtx || !opts.bus) return;
    var set = opts.set || activeMusicVoices;
    var when = opts.when;
    var osc = audioCtx.createOscillator();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(20, opts.freq), when);
    if (opts.detune) osc.detune.setValueAtTime(opts.detune, when);
    if (opts.freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), when + (opts.glideDur || opts.dur));
    }

    var sources = [osc];
    var cleanup = [];
    var tailNode = osc;

    if (opts.filterType) {
      var filter = createFilter(opts.filterType, opts.filterFreq || 2000, opts.filterQ);
      if (opts.filterEnd) {
        filter.frequency.setValueAtTime(Math.max(40, opts.filterFreq || 2000), when);
        filter.frequency.exponentialRampToValueAtTime(
          Math.max(40, opts.filterEnd),
          when + (opts.filterDecay || opts.dur)
        );
      }
      tailNode.connect(filter);
      tailNode = filter;
      cleanup.push(filter);
    }

    var gain = audioCtx.createGain();
    var end;
    if (opts.pluck) {
      end = applyPluckEnv(gain.gain, when, opts.peak, opts.attack || 0.003, opts.decay || opts.dur);
    } else {
      end = applyADSR(
        gain.gain,
        when,
        opts.peak,
        opts.attack != null ? opts.attack : 0.01,
        opts.decay != null ? opts.decay : 0.08,
        opts.sustain != null ? opts.sustain : 0.65,
        opts.dur,
        opts.release != null ? opts.release : 0.08
      );
    }

    if (opts.vibrato) {
      var vib = addVibrato(
        osc,
        when,
        end,
        opts.vibrato.rate || 5,
        opts.vibrato.cents || 10,
        opts.vibrato.delay || 0.1
      );
      sources.push(vib.lfo);
      cleanup.push(vib.lfoGain);
    }

    tailNode.connect(gain);
    gain.connect(opts.bus);
    osc.start(when);
    osc.stop(end);
    registerVoice(set, osc, sources, gain, cleanup, when);
  }

  function spawnDualOsc(opts) {
    if (!audioCtx || !opts.bus) return;
    var when = opts.when;
    var oscA = audioCtx.createOscillator();
    var oscB = audioCtx.createOscillator();
    oscA.type = opts.typeA || 'sawtooth';
    oscB.type = opts.typeB || 'triangle';
    oscA.frequency.setValueAtTime(Math.max(20, opts.freq), when);
    oscB.frequency.setValueAtTime(Math.max(20, opts.freq * (opts.ratioB || 1)), when);
    oscA.detune.setValueAtTime(opts.detuneA != null ? opts.detuneA : -5, when);
    oscB.detune.setValueAtTime(opts.detuneB != null ? opts.detuneB : 5, when);

    var mixB = audioCtx.createGain();
    mixB.gain.value = opts.gainB != null ? opts.gainB : 0.7;

    var filter = createFilter(opts.filterType || 'lowpass', opts.filterFreq || 2200, opts.filterQ != null ? opts.filterQ : 0.9);
    if (opts.filterEnd) {
      filter.frequency.setValueAtTime(Math.max(40, opts.filterFreq || 2200), when);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, opts.filterEnd),
        when + (opts.filterDecay || opts.dur)
      );
    }

    var gain = audioCtx.createGain();
    var end;
    if (opts.pluck) {
      end = applyPluckEnv(gain.gain, when, opts.peak, opts.attack || 0.004, opts.decay || opts.dur);
    } else {
      end = applyADSR(
        gain.gain,
        when,
        opts.peak,
        opts.attack != null ? opts.attack : 0.012,
        opts.decay != null ? opts.decay : 0.1,
        opts.sustain != null ? opts.sustain : 0.65,
        opts.dur,
        opts.release != null ? opts.release : 0.1
      );
    }

    var sources = [oscA, oscB];
    var cleanup = [mixB, filter];

    if (opts.vibrato) {
      var vib = addVibrato(
        oscA,
        when,
        end,
        opts.vibrato.rate || 5.1,
        opts.vibrato.cents || 12,
        opts.vibrato.delay || 0.12
      );
      vib.lfoGain.connect(oscB.detune);
      sources.push(vib.lfo);
      cleanup.push(vib.lfoGain);
    }

    oscA.connect(filter);
    oscB.connect(mixB);
    mixB.connect(filter);
    filter.connect(gain);
    gain.connect(opts.bus);

    oscA.start(when);
    oscB.start(when);
    oscA.stop(end);
    oscB.stop(end);
    registerVoice(activeMusicVoices, oscA, sources, gain, cleanup, when);
  }

  function spawnFM(opts) {
    if (!audioCtx || !opts.bus) return;
    var when = opts.when;
    var carrier = audioCtx.createOscillator();
    var mod = audioCtx.createOscillator();
    var modGain = audioCtx.createGain();

    carrier.type = opts.carrierType || 'sine';
    mod.type = opts.modType || 'sine';
    carrier.frequency.setValueAtTime(Math.max(20, opts.freq), when);
    mod.frequency.setValueAtTime(Math.max(20, opts.freq * (opts.modRatio || 2)), when);
    if (opts.detune) carrier.detune.setValueAtTime(opts.detune, when);

    var modPeak = Math.max(0.1, opts.freq * (opts.modIndex || 1.2));
    var modDec = Math.max(0.02, opts.modDecay || Math.min(0.35, opts.dur * 0.7));
    modGain.gain.setValueAtTime(modPeak, when);
    modGain.gain.exponentialRampToValueAtTime(Math.max(0.1, modPeak * 0.04), when + modDec);

    var cleanup = [modGain];
    var tailNode = carrier;
    if (opts.filterFreq) {
      var filter = createFilter('lowpass', opts.filterFreq, 0.7);
      carrier.connect(filter);
      tailNode = filter;
      cleanup.push(filter);
    }

    var gain = audioCtx.createGain();
    var end;
    if (opts.pluck) {
      end = applyPluckEnv(gain.gain, when, opts.peak, opts.attack || 0.003, opts.decay || opts.dur);
    } else {
      end = applyADSR(
        gain.gain,
        when,
        opts.peak,
        opts.attack != null ? opts.attack : 0.008,
        opts.decay != null ? opts.decay : 0.14,
        opts.sustain != null ? opts.sustain : 0.35,
        opts.dur,
        opts.release != null ? opts.release : 0.18
      );
    }

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    tailNode.connect(gain);
    gain.connect(opts.bus);

    carrier.start(when);
    mod.start(when);
    carrier.stop(end);
    mod.stop(end);
    registerVoice(activeMusicVoices, carrier, [carrier, mod], gain, cleanup, when);
  }

  function playKick(when, vel, startHz, endHz, decaySec, clickGain) {
    spawnTone({
      bus: musicGain,
      when: when,
      type: 'sine',
      freq: startHz,
      freqEnd: endHz,
      glideDur: Math.min(0.11, decaySec * 0.6),
      dur: decaySec,
      decay: decaySec,
      attack: 0.002,
      peak: 0.42 * vel,
      pluck: true
    });
    if (clickGain > 0) {
      spawnNoise(musicGain, activeMusicVoices, when, 0.012, clickGain * vel, 'bandpass', 2200, 900, 1.4, 0.001);
    }
  }

  function playSnare(when, vel, noiseFreq, bodyHz, decaySec, noiseGain, bodyGain) {
    spawnNoise(musicGain, activeMusicVoices, when, decaySec, noiseGain * vel, 'bandpass', noiseFreq, noiseFreq * 0.65, 1.1, 0.001);
    if (bodyGain > 0) {
      spawnTone({
        bus: musicGain,
        when: when,
        type: 'triangle',
        freq: bodyHz,
        freqEnd: bodyHz * 0.55,
        glideDur: 0.06,
        dur: Math.min(0.11, decaySec),
        decay: Math.min(0.11, decaySec),
        attack: 0.001,
        peak: bodyGain * vel,
        pluck: true
      });
    }
  }

  function playHat(when, vel, freq, decaySec, gainAmt) {
    spawnNoise(musicGain, activeMusicVoices, when, decaySec, gainAmt * vel, 'highpass', freq, freq, 0.8, 0.001);
  }

  var PRESETS = {
    synthwave: {
      lead: function (when, freq, dur, vel) {
        spawnDualOsc({
          bus: musicGain,
          when: when,
          typeA: 'sawtooth',
          typeB: 'triangle',
          freq: freq,
          detuneA: -6,
          detuneB: 6,
          gainB: 0.65,
          filterType: 'lowpass',
          filterFreq: 2800,
          filterEnd: 1350,
          filterDecay: Math.min(0.28, dur * 0.8),
          filterQ: 1.7,
          peak: 0.16 * vel,
          attack: 0.012,
          decay: 0.1,
          sustain: 0.62,
          dur: dur,
          release: 0.12,
          vibrato: dur > 0.35 ? { rate: 5.2, cents: 10, delay: 0.14 } : null
        });
      },
      bass: function (when, freq, dur, vel) {
        spawnDualOsc({
          bus: musicGain,
          when: when,
          typeA: 'triangle',
          typeB: 'sawtooth',
          freq: freq,
          detuneA: 0,
          detuneB: 3,
          gainB: 0.35,
          filterType: 'lowpass',
          filterFreq: 920,
          filterEnd: 240,
          filterDecay: Math.min(0.18, dur * 0.75),
          filterQ: 1.2,
          peak: 0.28 * vel,
          attack: 0.005,
          decay: 0.08,
          sustain: 0.58,
          dur: dur,
          release: 0.06
        });
      },
      arp: function (when, freq, dur, vel) {
        spawnTone({
          bus: musicGain,
          when: when,
          type: 'square',
          freq: freq,
          filterType: 'lowpass',
          filterFreq: 2400,
          filterEnd: 720,
          filterDecay: Math.min(0.16, Math.max(0.08, dur)),
          filterQ: 1.3,
          peak: 0.095 * vel,
          attack: 0.004,
          decay: Math.max(0.11, dur * 0.9),
          pluck: true
        });
      },
      chord: function (when, notes, dur, vel) {
        var scale = 1 / Math.sqrt(notes.length);
        for (var i = 0; i < notes.length; i++) {
          spawnDualOsc({
            bus: musicGain,
            when: when,
            typeA: 'sawtooth',
            typeB: 'triangle',
            freq: midiToFreq(notes[i]),
            detuneA: -7,
            detuneB: 7,
            gainB: 0.7,
            filterType: 'lowpass',
            filterFreq: 1120,
            filterQ: 0.7,
            peak: 0.085 * vel * scale,
            attack: Math.min(0.14, dur * 0.3),
            decay: 0.2,
            sustain: 0.72,
            dur: dur,
            release: 0.28
          });
        }
      },
      drum: function (when, type, vel) {
        if (type === 'kick') playKick(when, vel, 148, 42, 0.22, 0.07);
        else if (type === 'snare') playSnare(when, vel, 1850, 185, 0.16, 0.16, 0.14);
        else playHat(when, vel, 7600, 0.045, 0.065);
      }
    },

    musicbox: {
      lead: function (when, freq, dur, vel) {
        var ring = Math.max(0.45, Math.min(1.6, dur * 1.6));
        spawnTone({
          bus: musicGain,
          when: when,
          type: 'sine',
          freq: freq,
          peak: 0.2 * vel,
          attack: 0.002,
          decay: ring,
          pluck: true
        });
        spawnTone({
          bus: musicGain,
          when: when,
          type: 'sine',
          freq: freq * 3,
          peak: 0.055 * vel,
          attack: 0.001,
          decay: ring * 0.42,
          pluck: true
        });
        spawnTone({
          bus: musicGain,
          when: when,
          type: 'sine',
          freq: freq * 4.02,
          peak: 0.025 * vel,
          attack: 0.001,
          decay: ring * 0.22,
          pluck: true
        });
      },
      bass: function (when, freq, dur, vel) {
        spawnTone({
          bus: musicGain,
          when: when,
          type: 'triangle',
          freq: freq,
          filterType: 'lowpass',
          filterFreq: 520,
          peak: 0.2 * vel,
          attack: 0.015,
          decay: Math.max(0.25, dur * 0.9),
          sustain: 0.42,
          dur: dur,
          release: 0.18
        });
      },
      arp: function (when, freq, dur, vel) {
        var ring = Math.max(0.28, Math.min(0.95, dur * 1.4));
        spawnTone({
          bus: musicGain,
          when: when,
          type: 'sine',
          freq: freq,
          peak: 0.11 * vel,
          attack: 0.003,
          decay: ring,
          pluck: true
        });
        spawnTone({
          bus: musicGain,
          when: when,
          type: 'triangle',
          freq: freq * 2,
          filterType: 'lowpass',
          filterFreq: 3200,
          peak: 0.028 * vel,
          attack: 0.002,
          decay: ring * 0.35,
          pluck: true
        });
      },
      chord: function (when, notes, dur, vel) {
        var scale = 1 / Math.sqrt(notes.length);
        for (var i = 0; i < notes.length; i++) {
          var start = when + i * 0.024;
          spawnTone({
            bus: musicGain,
            when: start,
            type: 'triangle',
            freq: midiToFreq(notes[i]),
            filterType: 'lowpass',
            filterFreq: 1650,
            peak: 0.08 * vel * scale,
            attack: 0.01,
            decay: Math.max(0.4, Math.min(1.4, dur * 1.15)),
            pluck: true
          });
        }
      },
      drum: function (when, type, vel) {
        if (type === 'kick') playKick(when, vel * 0.65, 108, 46, 0.16, 0.02);
        else if (type === 'snare') playSnare(when, vel * 0.5, 1500, 190, 0.11, 0.08, 0.04);
        else playHat(when, vel * 0.5, 6200, 0.04, 0.035);
      }
    },

    chiptune: {
      lead: function (when, freq, dur, vel) {
        spawnTone({
          bus: musicGain,
          when: when,
          type: 'square',
          freq: freq,
          filterType: 'lowpass',
          filterFreq: 2550,
          filterQ: 0.7,
          peak: 0.125 * vel,
          attack: 0.003,
          decay: 0.06,
          sustain: 0.68,
          dur: dur,
          release: 0.04,
          vibrato: dur > 0.3 ? { rate: 6.2, cents: 12, delay: 0.12 } : null
        });
      },
      bass: function (when, freq, dur, vel) {
        spawnTone({
          bus: musicGain,
          when: when,
          type: 'triangle',
          freq: freq,
          filterType: 'lowpass',
          filterFreq: 1100,
          peak: 0.28 * vel,
          attack: 0.003,
          decay: 0.04,
          sustain: 0.78,
          dur: dur,
          release: 0.035
        });
      },
      arp: function (when, freq, dur, vel) {
        spawnTone({
          bus: musicGain,
          when: when,
          type: 'square',
          freq: freq,
          filterType: 'lowpass',
          filterFreq: 2800,
          filterQ: 0.6,
          peak: 0.075 * vel,
          attack: 0.002,
          decay: Math.max(0.06, Math.min(0.18, dur * 0.92)),
          pluck: true
        });
      },
      chord: function (when, notes, dur, vel) {
        var scale = 1 / Math.sqrt(notes.length);
        for (var i = 0; i < notes.length; i++) {
          spawnTone({
            bus: musicGain,
            when: when,
            type: 'triangle',
            freq: midiToFreq(notes[i]),
            filterType: 'lowpass',
            filterFreq: 1250,
            peak: 0.095 * vel * scale,
            attack: 0.012,
            decay: 0.09,
            sustain: 0.65,
            dur: dur,
            release: 0.08
          });
        }
      },
      drum: function (when, type, vel) {
        if (type === 'kick') {
          spawnTone({
            bus: musicGain,
            when: when,
            type: 'triangle',
            freq: 170,
            freqEnd: 46,
            glideDur: 0.08,
            dur: 0.13,
            decay: 0.13,
            attack: 0.001,
            peak: 0.36 * vel,
            pluck: true
          });
        } else if (type === 'snare') {
          spawnNoise(musicGain, activeMusicVoices, when, 0.095, 0.14 * vel, 'bandpass', 2200, 1200, 1.3, 0.001);
        } else {
          spawnNoise(musicGain, activeMusicVoices, when, 0.032, 0.06 * vel, 'highpass', 6400, 6400, 0.9, 0.001);
        }
      }
    },

    lofi: {
      lead: function (when, freq, dur, vel) {
        var wow = randRange(-4, 4);
        spawnDualOsc({
          bus: musicGain,
          when: when,
          typeA: 'sine',
          typeB: 'triangle',
          freq: freq,
          detuneA: wow - 2,
          detuneB: wow + 3,
          gainB: 0.45,
          filterType: 'lowpass',
          filterFreq: 1220,
          filterQ: 0.6,
          peak: 0.19 * vel,
          attack: 0.018,
          decay: 0.16,
          sustain: 0.52,
          dur: dur,
          release: 0.22,
          vibrato: { rate: 0.65, cents: 6, delay: 0 }
        });
      },
      bass: function (when, freq, dur, vel) {
        spawnTone({
          bus: musicGain,
          when: when,
          type: 'sine',
          freq: freq,
          filterType: 'lowpass',
          filterFreq: 420,
          peak: 0.3 * vel,
          attack: 0.015,
          decay: 0.12,
          sustain: 0.68,
          dur: dur,
          release: 0.14
        });
      },
      arp: function (when, freq, dur, vel) {
        spawnTone({
          bus: musicGain,
          when: when,
          type: 'triangle',
          freq: freq,
          detune: randRange(-3, 3),
          filterType: 'lowpass',
          filterFreq: 1080,
          peak: 0.11 * vel,
          attack: 0.008,
          decay: Math.max(0.18, Math.min(0.65, dur * 1.1)),
          pluck: true
        });
      },
      chord: function (when, notes, dur, vel) {
        var scale = 1 / Math.sqrt(notes.length);
        for (var i = 0; i < notes.length; i++) {
          var human = randRange(0, 0.01);
          spawnFM({
            bus: musicGain,
            when: when + human,
            freq: midiToFreq(notes[i]),
            detune: randRange(-3.5, 3.5),
            modRatio: 2,
            modIndex: 0.65,
            modDecay: Math.min(0.28, dur * 0.6),
            filterFreq: 960,
            peak: 0.12 * vel * scale,
            attack: 0.02,
            decay: 0.22,
            sustain: 0.42,
            dur: dur,
            release: 0.26
          });
        }
      },
      drum: function (when, type, vel) {
        if (type === 'kick') playKick(when, vel, 114, 45, 0.2, 0.025);
        else if (type === 'snare') playSnare(when, vel, 1120, 165, 0.14, 0.12, 0.08);
        else playHat(when, vel, 4800, 0.055, 0.042);
      }
    },

    acoustic: {
      lead: function (when, freq, dur, vel) {
        spawnDualOsc({
          bus: musicGain,
          when: when,
          typeA: 'triangle',
          typeB: 'sawtooth',
          freq: freq,
          detuneA: -2,
          detuneB: 2,
          gainB: 0.32,
          filterType: 'lowpass',
          filterFreq: 2450,
          filterEnd: 580,
          filterDecay: Math.min(0.32, Math.max(0.12, dur * 0.75)),
          filterQ: 0.85,
          peak: 0.21 * vel,
          attack: 0.004,
          decay: Math.max(0.28, dur * 1.15),
          pluck: true
        });
        spawnNoise(musicGain, activeMusicVoices, when, 0.01, 0.045 * vel, 'bandpass', 2600, 1400, 1.8, 0.001);
      },
      bass: function (when, freq, dur, vel) {
        spawnTone({
          bus: musicGain,
          when: when,
          type: 'triangle',
          freq: freq,
          filterType: 'lowpass',
          filterFreq: 540,
          filterEnd: 260,
          filterDecay: 0.2,
          peak: 0.28 * vel,
          attack: 0.008,
          decay: Math.max(0.22, dur * 0.95),
          sustain: 0.45,
          dur: dur,
          release: 0.14
        });
      },
      arp: function (when, freq, dur, vel) {
        spawnDualOsc({
          bus: musicGain,
          when: when,
          typeA: 'triangle',
          typeB: 'sawtooth',
          freq: freq,
          detuneA: 0,
          detuneB: 2,
          gainB: 0.26,
          filterType: 'lowpass',
          filterFreq: 2150,
          filterEnd: 600,
          filterDecay: Math.min(0.22, Math.max(0.09, dur)),
          filterQ: 0.8,
          peak: 0.13 * vel,
          attack: 0.003,
          decay: Math.max(0.2, dur * 1.1),
          pluck: true
        });
      },
      chord: function (when, notes, dur, vel) {
        var scale = 1 / Math.sqrt(notes.length);
        for (var i = 0; i < notes.length; i++) {
          var strum = when + i * 0.028;
          spawnDualOsc({
            bus: musicGain,
            when: strum,
            typeA: 'triangle',
            typeB: 'sawtooth',
            freq: midiToFreq(notes[i]),
            detuneA: -2,
            detuneB: 2,
            gainB: 0.25,
            filterType: 'lowpass',
            filterFreq: 1850,
            filterEnd: 520,
            filterDecay: Math.min(0.36, dur * 0.7),
            filterQ: 0.7,
            peak: 0.125 * vel * scale,
            attack: 0.004,
            decay: Math.max(0.35, Math.min(1.4, dur * 1.15)),
            pluck: true
          });
        }
      },
      drum: function (when, type, vel) {
        if (type === 'kick') playKick(when, vel, 120, 52, 0.16, 0.03);
        else if (type === 'snare') playSnare(when, vel, 1450, 210, 0.11, 0.1, 0.09);
        else playHat(when, vel, 5400, 0.045, 0.042);
      }
    },

    epiano: {
      lead: function (when, freq, dur, vel) {
        // Airy pentatonic flute-like lead with subtle breath onset.
        spawnDualOsc({
          bus: musicGain,
          when: when,
          typeA: 'triangle',
          typeB: 'sine',
          freq: freq,
          detuneA: -2,
          detuneB: 2,
          gainB: 0.85,
          filterType: 'lowpass',
          filterFreq: 2100,
          filterQ: 0.65,
          peak: 0.175 * vel,
          attack: Math.min(0.042, dur * 0.25),
          decay: 0.12,
          sustain: 0.72,
          dur: dur,
          release: 0.16,
          vibrato: dur > 0.3 ? { rate: 5.2, cents: 9, delay: 0.15 } : null
        });
        spawnNoise(musicGain, activeMusicVoices, when, 0.045, 0.025 * vel, 'bandpass', Math.min(4200, freq * 2.2), Math.min(3600, freq * 1.8), 2.5, 0.008);
      },
      bass: function (when, freq, dur, vel) {
        spawnDualOsc({
          bus: musicGain,
          when: when,
          typeA: 'sine',
          typeB: 'triangle',
          freq: freq,
          detuneA: 0,
          detuneB: 0,
          gainB: 0.35,
          filterType: 'lowpass',
          filterFreq: 560,
          peak: 0.26 * vel,
          attack: 0.012,
          decay: 0.12,
          sustain: 0.62,
          dur: dur,
          release: 0.14
        });
      },
      arp: function (when, freq, dur, vel) {
        spawnFM({
          bus: musicGain,
          when: when,
          freq: freq,
          modRatio: 3,
          modIndex: 0.9,
          modDecay: 0.16,
          filterFreq: 3200,
          peak: 0.095 * vel,
          attack: 0.003,
          decay: Math.max(0.24, Math.min(0.85, dur * 1.3)),
          pluck: true
        });
      },
      chord: function (when, notes, dur, vel) {
        var scale = 1 / Math.sqrt(notes.length);
        for (var i = 0; i < notes.length; i++) {
          spawnFM({
            bus: musicGain,
            when: when + i * 0.012,
            freq: midiToFreq(notes[i]),
            detune: i % 2 === 0 ? -2.5 : 2.5,
            modRatio: 2,
            modIndex: 1.05,
            modDecay: Math.min(0.35, dur * 0.65),
            filterFreq: 1850,
            peak: 0.12 * vel * scale,
            attack: 0.008,
            decay: 0.24,
            sustain: 0.38,
            dur: dur,
            release: 0.28
          });
        }
      },
      drum: function (when, type, vel) {
        if (type === 'kick') playKick(when, vel * 0.85, 118, 46, 0.18, 0.025);
        else if (type === 'snare') playSnare(when, vel * 0.72, 1650, 195, 0.12, 0.1, 0.05);
        else playHat(when, vel * 0.72, 7000, 0.048, 0.038);
      }
    },

    orchestral: {
      lead: function (when, freq, dur, vel) {
        spawnDualOsc({
          bus: musicGain,
          when: when,
          typeA: 'sawtooth',
          typeB: 'triangle',
          freq: freq,
          detuneA: -7,
          detuneB: 7,
          gainB: 0.75,
          filterType: 'lowpass',
          filterFreq: 1700,
          filterQ: 0.85,
          peak: 0.16 * vel,
          attack: Math.min(0.065, dur * 0.32),
          decay: 0.16,
          sustain: 0.74,
          dur: dur,
          release: 0.22,
          vibrato: dur > 0.28 ? { rate: 5.0, cents: 12, delay: 0.16 } : null
        });
      },
      bass: function (when, freq, dur, vel) {
        spawnDualOsc({
          bus: musicGain,
          when: when,
          typeA: 'sawtooth',
          typeB: 'triangle',
          freq: freq,
          detuneA: -4,
          detuneB: 4,
          gainB: 0.8,
          filterType: 'lowpass',
          filterFreq: 480,
          filterQ: 0.7,
          peak: 0.23 * vel,
          attack: Math.min(0.048, dur * 0.28),
          decay: 0.14,
          sustain: 0.7,
          dur: dur,
          release: 0.2
        });
      },
      arp: function (when, freq, dur, vel) {
        spawnDualOsc({
          bus: musicGain,
          when: when,
          typeA: 'sine',
          typeB: 'triangle',
          freq: freq,
          detuneA: 0,
          detuneB: 2,
          gainB: 0.45,
          filterType: 'lowpass',
          filterFreq: 2200,
          filterEnd: 680,
          filterDecay: 0.35,
          peak: 0.12 * vel,
          attack: 0.005,
          decay: Math.max(0.32, Math.min(0.95, dur * 1.4)),
          pluck: true
        });
      },
      chord: function (when, notes, dur, vel) {
        var scale = 1 / Math.sqrt(notes.length);
        for (var i = 0; i < notes.length; i++) {
          spawnDualOsc({
            bus: musicGain,
            when: when,
            typeA: 'sawtooth',
            typeB: 'triangle',
            freq: midiToFreq(notes[i]),
            detuneA: -8,
            detuneB: 8,
            gainB: 0.75,
            filterType: 'lowpass',
            filterFreq: 1080,
            filterQ: 0.65,
            peak: 0.095 * vel * scale,
            attack: Math.min(0.24, dur * 0.42),
            decay: 0.22,
            sustain: 0.78,
            dur: dur,
            release: 0.34
          });
        }
      },
      drum: function (when, type, vel) {
        if (type === 'kick') playKick(when, vel, 98, 44, 0.34, 0.015);
        else if (type === 'snare') playSnare(when, vel * 0.75, 1600, 180, 0.15, 0.1, 0.06);
        else playHat(when, vel * 0.65, 6200, 0.12, 0.036);
      }
    }
  };

  function getPreset() {
    var name = currentTrack && currentTrack.synthPreset;
    if (name && Object.prototype.hasOwnProperty.call(PRESETS, name)) {
      return PRESETS[name];
    }
    return PRESETS.synthwave;
  }

  function scheduleEvent(ev, when) {
    var preset = getPreset();
    var secPerBeat = 60 / trackBpm;

    if (ev.lane === 'chords') {
      var chordDur = Math.max(0.05, ev.durBeats * secPerBeat);
      preset.chord(when, ev.notes, chordDur, ev.vel);
    } else if (ev.lane === 'drums') {
      preset.drum(when, ev.drumType, ev.vel);
    } else {
      var noteDur = Math.max(0.04, ev.durBeats * secPerBeat);
      var freq = midiToFreq(ev.midi);
      if (ev.lane === 'lead') preset.lead(when, freq, noteDur, ev.vel);
      else if (ev.lane === 'bass') preset.bass(when, freq, noteDur, ev.vel);
      else if (ev.lane === 'arp') preset.arp(when, freq, noteDur, ev.vel);
    }
  }

  function findEventIndex(arr, timeSec) {
    var lo = 0;
    var hi = arr.length;
    var target = timeSec - 0.005;
    while (lo < hi) {
      var mid = (lo + hi) >> 1;
      if (arr[mid].timeSec < target) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  function findNearestMelodicMidi(timeSec) {
    if (!melodicEvents.length) return 69;
    var idx = findEventIndex(melodicEvents, timeSec);
    if (idx >= melodicEvents.length) idx = melodicEvents.length - 1;
    if (idx > 0 && Math.abs(melodicEvents[idx - 1].timeSec - timeSec) < Math.abs(melodicEvents[idx].timeSec - timeSec)) {
      idx -= 1;
    }
    return melodicEvents[idx].midi;
  }

  function playScrubBlip(timeSec, rate) {
    if (!isAudioReady()) return;
    try {
      var midi = findNearestMelodicMidi(timeSec);
      var shift = rate > 0 ? 3 : -2;
      spawnTone({
        bus: musicGain,
        set: activeMusicVoices,
        when: audioCtx.currentTime,
        type: 'triangle',
        freq: midiToFreq(clamp(midi + shift, 36, 96)),
        filterType: 'lowpass',
        filterFreq: 1900,
        peak: 0.14,
        attack: 0.004,
        decay: 0.042,
        pluck: true
      });
    } catch (_) {}
  }

  function normalizeTrack(track) {
    if (!track || typeof track !== 'object') {
      return { id: null, bpm: 120, duration: 0, events: [], melodicEvents: [] };
    }
    var bpm = Number(track.bpm);
    if (!isFinite(bpm) || bpm <= 0) bpm = 120;
    var secPerBeat = 60 / bpm;

    var out = [];
    var melodic = [];
    var maxBeat = Number(track.totalBeats);
    if (!isFinite(maxBeat) || maxBeat < 0) maxBeat = 0;

    var lanes = track.tracks && typeof track.tracks === 'object' ? track.tracks : {};
    var melodicLanes = ['lead', 'bass', 'arp'];

    for (var l = 0; l < melodicLanes.length; l++) {
      var laneName = melodicLanes[l];
      var list = Array.isArray(lanes[laneName]) ? lanes[laneName] : [];
      for (var i = 0; i < list.length; i++) {
        var entry = list[i];
        if (!Array.isArray(entry) || entry.length < 2) continue;
        var startBeat = Number(entry[0]);
        var midi = Number(entry[1]);
        if (!isFinite(startBeat) || !isFinite(midi)) continue;
        var durBeats = entry[2] != null ? Number(entry[2]) : 0.5;
        if (!isFinite(durBeats) || durBeats <= 0) durBeats = 0.25;
        var vel = entry[3] != null ? Number(entry[3]) : 0.72;
        vel = isFinite(vel) ? clamp(vel, 0.02, 1) : 0.72;
        var ev = {
          lane: laneName,
          beat: startBeat,
          timeSec: startBeat * secPerBeat,
          midi: midi,
          durBeats: durBeats,
          vel: vel
        };
        out.push(ev);
        if (laneName !== 'bass') melodic.push(ev);
        if (startBeat + durBeats > maxBeat) maxBeat = startBeat + durBeats;
      }
    }

    var chords = Array.isArray(lanes.chords) ? lanes.chords : [];
    for (var c = 0; c < chords.length; c++) {
      var ce = chords[c];
      if (!Array.isArray(ce) || !Array.isArray(ce[1]) || ce[1].length === 0) continue;
      var cStart = Number(ce[0]);
      if (!isFinite(cStart)) continue;
      var validNotes = [];
      for (var n = 0; n < ce[1].length; n++) {
        var note = Number(ce[1][n]);
        if (isFinite(note)) validNotes.push(note);
      }
      if (!validNotes.length) continue;
      var cDur = ce[2] != null ? Number(ce[2]) : 2;
      if (!isFinite(cDur) || cDur <= 0) cDur = 1;
      var cVel = ce[3] != null ? Number(ce[3]) : 0.6;
      cVel = isFinite(cVel) ? clamp(cVel, 0.02, 1) : 0.6;
      var cev = {
        lane: 'chords',
        beat: cStart,
        timeSec: cStart * secPerBeat,
        notes: validNotes,
        durBeats: cDur,
        vel: cVel
      };
      out.push(cev);
      melodic.push({ timeSec: cev.timeSec, midi: validNotes[0] });
      if (cStart + cDur > maxBeat) maxBeat = cStart + cDur;
    }

    var drums = Array.isArray(lanes.drums) ? lanes.drums : [];
    for (var d = 0; d < drums.length; d++) {
      var de = drums[d];
      if (!Array.isArray(de) || de.length < 2) continue;
      var dStart = Number(de[0]);
      if (!isFinite(dStart)) continue;
      var dType = String(de[1]).toLowerCase();
      if (dType !== 'kick' && dType !== 'snare' && dType !== 'hat') {
        dType = dType.indexOf('kick') >= 0 ? 'kick' : dType.indexOf('snare') >= 0 || dType.indexOf('clap') >= 0 ? 'snare' : 'hat';
      }
      var dVel = de[2] != null ? Number(de[2]) : 0.7;
      dVel = isFinite(dVel) ? clamp(dVel, 0.02, 1) : 0.7;
      out.push({
        lane: 'drums',
        beat: dStart,
        timeSec: dStart * secPerBeat,
        drumType: dType,
        vel: dVel
      });
      if (dStart > maxBeat) maxBeat = dStart;
    }

    out.sort(function (a, b) {
      return a.timeSec - b.timeSec;
    });
    melodic.sort(function (a, b) {
      return a.timeSec - b.timeSec;
    });

    var dur = Number(track.durationSec);
    if (!isFinite(dur) || dur <= 0) {
      dur = maxBeat * secPerBeat;
    }

    return {
      id: track.id != null ? track.id : null,
      bpm: bpm,
      duration: Math.max(0, dur),
      events: out,
      melodicEvents: melodic
    };
  }

  function emitProgress(force) {
    if (!force && Math.abs(currentTime - lastReportedTime) < 0.015) return;
    lastReportedTime = currentTime;
    var snapshot = Array.from(progressListeners);
    for (var i = 0; i < snapshot.length; i++) {
      try {
        snapshot[i](currentTime, duration, playing);
      } catch (_) {}
    }
  }

  function emitEnded() {
    var snapshot = Array.from(endedListeners);
    for (var i = 0; i < snapshot.length; i++) {
      try {
        snapshot[i](trackId);
      } catch (_) {}
    }
  }

  function stopTimer() {
    if (schedulerTimer !== null) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
  }

  function startTimer() {
    if (schedulerTimer !== null) return;
    schedulerTimer = setInterval(schedulerTick, SCHEDULER_INTERVAL_MS);
  }

  function advanceClock() {
    if (!playing) return false;
    var nowPerf = perfNow();
    var dtPerf = Math.max(0, (nowPerf - lastTickPerf) / 1000);
    lastTickPerf = nowPerf;

    var dt = dtPerf;
    var audioNow = getRunningAudioTime();
    if (audioNow !== null && scrubRate === 1) {
      if (lastTickAudio !== null && audioNow >= lastTickAudio) {
        var dtAudio = audioNow - lastTickAudio;
        // Prefer hardware audio clock when it is genuinely progressing in sync with wall time.
        if (dtAudio > 0 && Math.abs(dtAudio - dtPerf) < 0.25) {
          dt = dtAudio;
        }
      }
      lastTickAudio = audioNow;
    } else {
      lastTickAudio = audioNow;
    }

    if (scrubRate === 0) return false;

    var nextTime = currentTime + dt * scrubRate;
    if (scrubRate > 0 && nextTime >= duration) {
      // Transition all internal state cleanly before firing user callbacks.
      playing = false;
      stopTimer();
      stopVoices(activeMusicVoices);
      currentTime = duration;
      scrubRate = 1;
      lastTickAudio = null;
      if (!endedEmitted) {
        endedEmitted = true;
        emitProgress(true);
        emitEnded();
      } else {
        emitProgress(true);
      }
      return true;
    }

    if (nextTime < 0) {
      currentTime = 0;
      schedulerIndex = 0;
      return false;
    }

    currentTime = clamp(nextTime, 0, duration);
    return false;
  }

  function schedulerTick() {
    if (!playing) {
      stopTimer();
      return;
    }
    var ended = advanceClock();
    if (ended) return;

    if (scrubRate === 1) {
      if (isAudioReady()) {
        var audioNow = audioCtx.currentTime;
        while (schedulerIndex < events.length && events[schedulerIndex].timeSec < currentTime - STALE_NOTE_GRACE_SEC) {
          schedulerIndex += 1;
        }
        var horizon = currentTime + LOOKAHEAD_SEC;
        while (schedulerIndex < events.length && events[schedulerIndex].timeSec <= horizon) {
          var ev = events[schedulerIndex];
          var when = audioNow + (ev.timeSec - currentTime);
          if (when < audioNow + 0.002) when = audioNow + 0.002;
          try {
            scheduleEvent(ev, when);
          } catch (_) {}
          schedulerIndex += 1;
        }
      }
    } else if (scrubRate !== 0) {
      var nowPerf = perfNow();
      var atBoundary = (scrubRate < 0 && currentTime <= 0) || (scrubRate > 0 && currentTime >= duration);
      if (!atBoundary && nowPerf - lastScrubBlipPerf >= SCRUB_BLIP_INTERVAL_MS) {
        lastScrubBlipPerf = nowPerf;
        playScrubBlip(currentTime, scrubRate);
      }
    }

    emitProgress(false);
  }

  // Public API

  function unlock() {
    var ctx = ensureContext();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        var p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      }
      // 1-sample silent kick to wake mobile Safari/WebKit audio output.
      var silent = ctx.createBuffer(1, 1, ctx.sampleRate);
      var src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
      src.onended = function () {
        safeDisconnect(src);
      };
    } catch (_) {}
  }

  function setClickEnabled(enabled) {
    clickEnabled = Boolean(enabled);
  }

  function isClickEnabled() {
    return clickEnabled;
  }

  function playClick() {
    if (!clickEnabled) return;
    clickCount += 1;

    var nowPerf = perfNow();
    var deltaMs = nowPerf - lastClickPerf;
    // Ultra-short audio burst guard keeps rapid clicks crisp and non-muddy
    // while still tracking every click call while enabled.
    if (deltaMs < CLICK_BURST_AUDIO_MS) return;
    lastClickPerf = nowPerf;

    var ctx = ensureContext();
    if (!ctx || !fxGain) return;
    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        var p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      }
      if (ctx.state !== 'running') return;

      var now = ctx.currentTime;
      var rapidScale = deltaMs < 40 ? 0.78 : 1.0;
      var gainVar = randRange(0.9, 1.08) * rapidScale;
      var pitchBoost = deltaMs < 40 ? 140 : 0;

      // Crisp ~6-8ms filtered piezo noise transient.
      var noiseDur = randRange(0.0055, 0.0085);
      spawnNoise(
        fxGain,
        activeFxVoices,
        now,
        noiseDur,
        0.34 * gainVar,
        'bandpass',
        randRange(3050, 3850) + pitchBoost,
        randRange(2200, 2700),
        randRange(2.8, 4.0),
        0.0005
      );

      // Subtle micro pitched piezo click (~2.6kHz - 3.8kHz).
      var clickHz = randRange(2650, 3750) + pitchBoost;
      spawnTone({
        bus: fxGain,
        set: activeFxVoices,
        when: now,
        type: 'triangle',
        freq: clickHz,
        freqEnd: clickHz * 0.68,
        glideDur: 0.006,
        dur: 0.007,
        decay: 0.007,
        attack: 0.0005,
        peak: 0.16 * gainVar,
        pluck: true
      });
    } catch (_) {}
  }

  function playHoldClick() {
    if (!clickEnabled) return;
    clickCount += 1;
    lastClickPerf = perfNow();

    var ctx = ensureContext();
    if (!ctx || !fxGain) return;
    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        var p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      }
      if (ctx.state !== 'running') return;

      var now = ctx.currentTime;
      // Deeper physical sliding detent click + subtle secondary latch tick.
      spawnNoise(fxGain, activeFxVoices, now, 0.012, 0.3, 'bandpass', 1320, 760, 2.2, 0.0006);
      spawnTone({
        bus: fxGain,
        set: activeFxVoices,
        when: now,
        type: 'triangle',
        freq: 680,
        freqEnd: 240,
        glideDur: 0.014,
        dur: 0.016,
        decay: 0.016,
        attack: 0.0006,
        peak: 0.24,
        pluck: true
      });
      spawnTone({
        bus: fxGain,
        set: activeFxVoices,
        when: now + 0.009,
        type: 'sine',
        freq: 1920,
        freqEnd: 1180,
        glideDur: 0.007,
        dur: 0.008,
        decay: 0.008,
        attack: 0.0005,
        peak: 0.1,
        pluck: true
      });
    } catch (_) {}
  }

  function playSfx(type) {
    if (!clickEnabled) return;
    var ctx = ensureContext();
    if (!ctx || !fxGain) return;
    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        var p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      }
      if (ctx.state !== 'running') return;

      var now = ctx.currentTime;
      switch (type) {
        case 'paddle':
          spawnTone({
            bus: fxGain,
            set: activeFxVoices,
            when: now,
            type: 'triangle',
            freq: 330,
            freqEnd: 520,
            glideDur: 0.045,
            dur: 0.055,
            decay: 0.055,
            attack: 0.002,
            peak: 0.24,
            pluck: true
          });
          break;

        case 'brick':
          spawnTone({
            bus: fxGain,
            set: activeFxVoices,
            when: now,
            type: 'square',
            freq: 660,
            filterType: 'lowpass',
            filterFreq: 2600,
            dur: 0.032,
            decay: 0.032,
            attack: 0.002,
            peak: 0.14,
            pluck: true
          });
          spawnTone({
            bus: fxGain,
            set: activeFxVoices,
            when: now + 0.028,
            type: 'square',
            freq: 990,
            filterType: 'lowpass',
            filterFreq: 3000,
            dur: 0.048,
            decay: 0.048,
            attack: 0.002,
            peak: 0.13,
            pluck: true
          });
          break;

        case 'wall':
          spawnTone({
            bus: fxGain,
            set: activeFxVoices,
            when: now,
            type: 'triangle',
            freq: 245,
            freqEnd: 155,
            glideDur: 0.032,
            dur: 0.04,
            decay: 0.04,
            attack: 0.001,
            peak: 0.18,
            pluck: true
          });
          break;

        case 'lifeLost': {
          var lossNotes = [440, 330, 220, 147];
          for (var i = 0; i < lossNotes.length; i++) {
            spawnTone({
              bus: fxGain,
              set: activeFxVoices,
              when: now + i * 0.085,
              type: 'sawtooth',
              freq: lossNotes[i],
              freqEnd: lossNotes[i] * 0.88,
              glideDur: 0.08,
              filterType: 'lowpass',
              filterFreq: 1400,
              dur: 0.095,
              decay: 0.095,
              attack: 0.004,
              peak: 0.15,
              pluck: true
            });
          }
          break;
        }

        case 'levelUp': {
          var upNotes = [523.25, 659.25, 783.99, 1046.5];
          for (var j = 0; j < upNotes.length; j++) {
            spawnTone({
              bus: fxGain,
              set: activeFxVoices,
              when: now + j * 0.075,
              type: 'square',
              freq: upNotes[j],
              filterType: 'lowpass',
              filterFreq: 2600,
              dur: j === upNotes.length - 1 ? 0.2 : 0.085,
              decay: j === upNotes.length - 1 ? 0.2 : 0.085,
              attack: 0.003,
              peak: 0.13,
              pluck: true
            });
          }
          break;
        }

        case 'gameOver': {
          var overNotes = [329.63, 293.66, 261.63, 196.0];
          for (var k = 0; k < overNotes.length; k++) {
            var isLast = k === overNotes.length - 1;
            spawnTone({
              bus: fxGain,
              set: activeFxVoices,
              when: now + k * 0.135,
              type: 'square',
              freq: overNotes[k],
              filterType: 'lowpass',
              filterFreq: 1650,
              dur: isLast ? 0.26 : 0.115,
              decay: isLast ? 0.26 : 0.115,
              attack: 0.005,
              peak: 0.13,
              pluck: true,
              vibrato: isLast ? { rate: 5.5, cents: 18, delay: 0.04 } : null
            });
          }
          break;
        }

        case 'win': {
          var winSeq = [
            { hz: 523.25, t: 0, d: 0.09 },
            { hz: 659.25, t: 0.08, d: 0.09 },
            { hz: 783.99, t: 0.16, d: 0.09 },
            { hz: 1046.5, t: 0.24, d: 0.16 },
            { hz: 783.99, t: 0.39, d: 0.08 },
            { hz: 1046.5, t: 0.47, d: 0.32 }
          ];
          for (var m = 0; m < winSeq.length; m++) {
            spawnTone({
              bus: fxGain,
              set: activeFxVoices,
              when: now + winSeq[m].t,
              type: 'square',
              freq: winSeq[m].hz,
              filterType: 'lowpass',
              filterFreq: 2700,
              dur: winSeq[m].d,
              decay: winSeq[m].d,
              attack: 0.003,
              peak: 0.13,
              pluck: true
            });
          }
          // Warm shimmer fifth under the final victory note.
          spawnTone({
            bus: fxGain,
            set: activeFxVoices,
            when: now + 0.47,
            type: 'triangle',
            freq: 659.25,
            dur: 0.32,
            decay: 0.32,
            attack: 0.005,
            peak: 0.14,
            pluck: true
          });
          break;
        }

        default:
          break;
      }
    } catch (_) {}
  }

  function setVolume(vol) {
    var num = Number(vol);
    if (!isFinite(num)) return;
    volume = clamp(num, 0, 1);
    updateMusicGainNode();
  }

  function getVolume() {
    return volume;
  }

  function loadTrack(track, autoPlay) {
    stopVoices(activeMusicVoices);
    stopTimer();
    playing = false;

    var normalized = normalizeTrack(track);
    currentTrack = track || null;
    trackId = normalized.id;
    trackBpm = normalized.bpm;
    duration = normalized.duration;
    events = normalized.events;
    melodicEvents = normalized.melodicEvents;

    currentTime = 0;
    scrubRate = 1;
    schedulerIndex = 0;
    lastTickPerf = perfNow();
    lastTickAudio = null;
    lastScrubBlipPerf = 0;
    endedEmitted = false;

    emitProgress(true);
    if (autoPlay && currentTrack) {
      play();
    }
  }

  function play() {
    if (!currentTrack) return;
    var ctx = ensureContext();
    if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        var p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      } catch (_) {}
    }

    if (duration > 0 && currentTime >= duration && scrubRate >= 0) {
      currentTime = 0;
      schedulerIndex = 0;
      endedEmitted = false;
    }

    if (playing) return;
    playing = true;
    lastTickPerf = perfNow();
    lastTickAudio = getRunningAudioTime();
    lastScrubBlipPerf = 0;
    schedulerIndex = findEventIndex(events, currentTime);

    startTimer();
    schedulerTick();
    emitProgress(true);
  }

  function pause() {
    if (!playing) return;
    advanceClock();
    playing = false;
    stopTimer();
    stopVoices(activeMusicVoices);
    lastTickAudio = null;
    schedulerIndex = findEventIndex(events, currentTime);
    emitProgress(true);
  }

  function toggle() {
    if (playing) pause();
    else play();
    return playing;
  }

  function stop() {
    playing = false;
    stopTimer();
    stopVoices(activeMusicVoices);
    currentTime = 0;
    scrubRate = 1;
    schedulerIndex = 0;
    lastTickAudio = null;
    lastScrubBlipPerf = 0;
    endedEmitted = false;
    emitProgress(true);
  }

  function seek(seconds) {
    var target = Number(seconds);
    if (!isFinite(target)) return;
    stopVoices(activeMusicVoices);
    currentTime = clamp(target, 0, duration);
    schedulerIndex = findEventIndex(events, currentTime);
    lastTickPerf = perfNow();
    lastTickAudio = getRunningAudioTime();
    if (currentTime < duration) endedEmitted = false;
    emitProgress(true);
  }

  function setScrubRate(rate) {
    var nextRate = Number(rate);
    if (!isFinite(nextRate)) nextRate = 1;

    if (playing) {
      advanceClock();
      if (!playing) {
        scrubRate = 1;
        return;
      }
    }

    var wasNormal = scrubRate === 1;
    scrubRate = nextRate;

    if (nextRate !== 1 && wasNormal) {
      stopVoices(activeMusicVoices);
      lastScrubBlipPerf = 0;
    } else if (nextRate === 1 && !wasNormal) {
      schedulerIndex = findEventIndex(events, currentTime);
      lastTickPerf = perfNow();
      lastTickAudio = getRunningAudioTime();
      if (currentTime < duration) endedEmitted = false;
      if (playing) schedulerTick();
    }
  }

  function getState() {
    if (playing) {
      advanceClock();
    }
    var state = 'uninitialized';
    if (audioCtx) {
      state = audioCtx.state || 'unknown';
    } else if (!getAudioCtor()) {
      state = 'unavailable';
    }
    return {
      playing: playing,
      currentTime: currentTime,
      duration: duration,
      volume: volume,
      clickEnabled: clickEnabled,
      trackId: trackId,
      scrubRate: scrubRate,
      audioState: state
    };
  }

  function onEnded(callback) {
    if (typeof callback !== 'function') return function () {};
    endedListeners.add(callback);
    return function unsubscribe() {
      endedListeners.delete(callback);
    };
  }

  function onProgress(callback) {
    if (typeof callback !== 'function') return function () {};
    progressListeners.add(callback);
    return function unsubscribe() {
      progressListeners.delete(callback);
    };
  }

  function getClickCount() {
    return clickCount;
  }

  global.IPodAudio = {
    unlock: unlock,
    setClickEnabled: setClickEnabled,
    isClickEnabled: isClickEnabled,
    playClick: playClick,
    playHoldClick: playHoldClick,
    playSfx: playSfx,
    setVolume: setVolume,
    getVolume: getVolume,
    loadTrack: loadTrack,
    play: play,
    pause: pause,
    toggle: toggle,
    stop: stop,
    seek: seek,
    setScrubRate: setScrubRate,
    getState: getState,
    onEnded: onEnded,
    onProgress: onProgress,
    getClickCount: getClickCount
  };
})(typeof window !== 'undefined' ? window : this);
