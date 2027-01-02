/* CyberPinball pure Web Audio API synthesizer (zero external dependencies) */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'cyber_pinball_muted';
  var MASTER_VOLUME = 0.78;
  var MAX_SPEED_REF = 900;

  // Bright cyber-arcade pentatonic scale for escalating bumper combos
  var BUMPER_SCALE = [
    523.25, // C5
    587.33, // D5
    659.25, // E5
    783.99, // G5
    880.0,  // A5
    1046.5, // C6
    1174.66, // D6
    1318.51, // E6
    1567.98, // G6
    1760.0, // A6
    2093.0  // C7
  ];

  // Ascending crystal chime frequencies for rollover lanes (1, 2, 3, ...)
  var ROLLOVER_NOTES = [659.25, 880.0, 1046.5, 1318.51];

  // Rising snap tones as drop targets remaining decreases (2 -> 1 -> 0)
  var DROP_NOTES = [587.33, 783.99, 1046.5];

  function clamp(v, lo, hi) {
    if (typeof v !== 'number' || !isFinite(v)) return lo;
    return v < lo ? lo : v > hi ? hi : v;
  }

  function safeReadMuted() {
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        return localStorage.getItem(STORAGE_KEY) === '1';
      }
    } catch (e) {
      // Storage may be blocked in restricted iframes / privacy mode
    }
    return false;
  }

  function safeWriteMuted(flag) {
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        localStorage.setItem(STORAGE_KEY, flag ? '1' : '0');
      }
    } catch (e) {
      // Ignore persistence failures
    }
  }

  function getAudioCtor() {
    try {
      if (typeof window !== 'undefined') {
        return window.AudioContext || window.webkitAudioContext || null;
      }
      if (root) {
        return root.AudioContext || root.webkitAudioContext || null;
      }
    } catch (e) {
      return null;
    }
    return null;
  }

  function safeDisconnect(node) {
    if (!node) return;
    try {
      if (typeof node.disconnect === 'function') node.disconnect();
    } catch (e) {
      // Node may already be disconnected
    }
  }

  function safeStop(source, when) {
    if (!source) return;
    try {
      if (typeof source.stop === 'function') {
        if (when !== undefined) source.stop(when);
        else source.stop();
      }
    } catch (e) {
      // Source may have already stopped or never started
    }
  }

  function bindCleanup(source, nodes) {
    if (!source) return;
    try {
      source.onended = function () {
        for (var i = 0; i < nodes.length; i++) {
          safeDisconnect(nodes[i]);
        }
        source.onended = null;
      };
    } catch (e) {
      // Ignore in minimal audio mocks
    }
  }

  function rampExp(param, value, endTime) {
    var safeVal = value > 0.0001 ? value : 0.0001;
    try {
      param.exponentialRampToValueAtTime(safeVal, endTime);
    } catch (e) {
      try {
        param.linearRampToValueAtTime(value, endTime);
      } catch (err) {
        // Ignore mock param errors
      }
    }
  }

  function createAudioEngine() {
    var ctx = null;
    var masterGain = null;
    var compressor = null;
    var noiseBuffer = null;
    var muted = safeReadMuted();
    var unavailable = false;
    var primed = false;
    var resumePendingUntil = 0;
    var lastPlayed = {};

    // Continuous spring charge voice state
    var chargeVoice = null;
    var chargeStopTimer = null;
    var lastChargeNotch = -1;
    var lastChargeTickTime = -1;

    function nowPerfMs() {
      if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') {
        return performance.now();
      }
      return Date.now();
    }

    function createNoiseBuffer(audioCtx) {
      try {
        var sampleRate = audioCtx.sampleRate || 44100;
        var length = Math.floor(sampleRate * 0.5);
        var buffer = audioCtx.createBuffer(1, length, sampleRate);
        var data = buffer.getChannelData(0);
        for (var i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        return buffer;
      } catch (e) {
        return null;
      }
    }

    function ensureContext() {
      if (unavailable) return null;
      if (ctx) {
        if (ctx.state === 'closed') {
          ctx = null;
          masterGain = null;
          compressor = null;
          noiseBuffer = null;
          chargeVoice = null;
          primed = false;
        } else {
          return ctx;
        }
      }

      var Ctor = getAudioCtor();
      if (!Ctor) {
        unavailable = true;
        return null;
      }

      try {
        ctx = new Ctor();
        masterGain = ctx.createGain();
        var initialVol = muted ? 0 : MASTER_VOLUME;
        if (masterGain.gain && typeof masterGain.gain.setValueAtTime === 'function') {
          masterGain.gain.setValueAtTime(initialVol, ctx.currentTime);
        } else if (masterGain.gain) {
          masterGain.gain.value = initialVol;
        }

        if (typeof ctx.createDynamicsCompressor === 'function') {
          compressor = ctx.createDynamicsCompressor();
          // Subtle arcade limiter/compressor to prevent clipping during multiball frenzy
          compressor.threshold.setValueAtTime(-14, ctx.currentTime);
          compressor.knee.setValueAtTime(12, ctx.currentTime);
          compressor.ratio.setValueAtTime(6, ctx.currentTime);
          compressor.attack.setValueAtTime(0.004, ctx.currentTime);
          compressor.release.setValueAtTime(0.14, ctx.currentTime);
          masterGain.connect(compressor);
          compressor.connect(ctx.destination);
        } else {
          masterGain.connect(ctx.destination);
        }

        noiseBuffer = createNoiseBuffer(ctx);
        return ctx;
      } catch (e) {
        unavailable = true;
        ctx = null;
        masterGain = null;
        compressor = null;
        return null;
      }
    }

    function getPlayableContext() {
      if (muted) return null;
      if (!ctx || ctx.state === 'closed') return null;
      if (ctx.state === 'suspended') {
        // Allow brief window right after an explicit unlock() gesture call
        // so synchronous sounds (e.g. playStart) aren't dropped before resume resolves.
        if (nowPerfMs() > resumePendingUntil) return null;
      }
      return ctx;
    }

    function shouldThrottle(key, minIntervalSec, audioNow) {
      var prev = lastPlayed[key];
      if (prev !== undefined && audioNow - prev < minIntervalSec) {
        return true;
      }
      lastPlayed[key] = audioNow;
      return false;
    }

    function clearChargeStopTimer() {
      if (chargeStopTimer !== null) {
        clearTimeout(chargeStopTimer);
        chargeStopTimer = null;
      }
    }

    function teardownChargeVoiceImmediate() {
      clearChargeStopTimer();
      var v = chargeVoice;
      chargeVoice = null;
      lastChargeNotch = -1;
      lastChargeTickTime = -1;
      if (!v) return;
      safeStop(v.oscMain);
      safeStop(v.oscSub);
      safeDisconnect(v.oscMain);
      safeDisconnect(v.oscSub);
      safeDisconnect(v.subGain);
      safeDisconnect(v.filter);
      safeDisconnect(v.gain);
    }

    function fadeAndStopCharge(audioCtx) {
      if (!chargeVoice) return;
      var v = chargeVoice;
      var now = audioCtx ? audioCtx.currentTime : 0;
      try {
        v.gain.gain.cancelScheduledValues(now);
        v.gain.gain.setTargetAtTime(0, now, 0.016);
      } catch (e) {
        // Ignore fade errors
      }
      lastChargeNotch = -1;
      lastChargeTickTime = -1;
      if (chargeStopTimer === null) {
        chargeStopTimer = setTimeout(function () {
          chargeStopTimer = null;
          if (chargeVoice === v) {
            teardownChargeVoiceImmediate();
          }
        }, 120);
      }
    }

    function playNoiseBurst(audioCtx, startTime, duration, filterType, freqStart, freqEnd, q, gainPeak) {
      if (!noiseBuffer || gainPeak <= 0.0001 || duration <= 0.001) return;
      var src = audioCtx.createBufferSource();
      src.buffer = noiseBuffer;

      var filter = audioCtx.createBiquadFilter();
      filter.type = filterType || 'bandpass';
      var f0 = Math.max(40, freqStart || 1500);
      var f1 = Math.max(40, freqEnd !== undefined ? freqEnd : f0);
      filter.frequency.setValueAtTime(f0, startTime);
      if (f1 !== f0) {
        rampExp(filter.frequency, f1, startTime + duration);
      }
      filter.Q.setValueAtTime(q || 1.2, startTime);

      var gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(gainPeak, startTime + Math.min(0.004, duration * 0.25));
      rampExp(gain.gain, 0.0001, startTime + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);

      // Random offset inside the cached buffer keeps repeated hits natural
      var maxOffset = Math.max(0, (noiseBuffer.duration || 0.5) - duration - 0.01);
      var offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

      bindCleanup(src, [src, filter, gain]);
      try {
        src.start(startTime, offset, duration + 0.01);
        src.stop(startTime + duration + 0.012);
      } catch (e) {
        safeDisconnect(src);
        safeDisconnect(filter);
        safeDisconnect(gain);
      }
    }

    function playTone(audioCtx, opts) {
      var start = opts.start;
      var dur = Math.max(0.01, opts.dur || 0.1);
      var attack = Math.min(opts.attack !== undefined ? opts.attack : 0.004, dur * 0.4);
      var peak = Math.max(0.0002, opts.gain || 0.12);
      var fStart = Math.max(20, opts.freq || 440);
      var fEnd = opts.freqEnd !== undefined ? Math.max(20, opts.freqEnd) : fStart;

      var osc = audioCtx.createOscillator();
      osc.type = opts.type || 'sine';
      osc.frequency.setValueAtTime(fStart, start);
      if (fEnd !== fStart) {
        if (opts.linearPitch) {
          osc.frequency.linearRampToValueAtTime(fEnd, start + (opts.pitchDur || dur));
        } else {
          rampExp(osc.frequency, fEnd, start + (opts.pitchDur || dur));
        }
      }
      if (opts.detune) {
        osc.detune.setValueAtTime(opts.detune, start);
      }

      var gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + attack);
      if (opts.sustainDur && opts.sustainDur > 0 && opts.sustainLevel) {
        var holdEnd = start + attack + opts.sustainDur;
        gain.gain.setValueAtTime(opts.sustainLevel, holdEnd);
        rampExp(gain.gain, 0.0001, start + dur);
      } else {
        rampExp(gain.gain, 0.0001, start + dur);
      }

      var nodes = [osc, gain];
      if (opts.filterFreq) {
        var filter = audioCtx.createBiquadFilter();
        filter.type = opts.filterType || 'lowpass';
        filter.frequency.setValueAtTime(Math.max(40, opts.filterFreq), start);
        if (opts.filterEnd) {
          rampExp(filter.frequency, Math.max(40, opts.filterEnd), start + dur);
        }
        filter.Q.setValueAtTime(opts.filterQ || 1.0, start);
        osc.connect(filter);
        filter.connect(gain);
        nodes.push(filter);
      } else {
        osc.connect(gain);
      }

      gain.connect(masterGain);
      bindCleanup(osc, nodes);
      try {
        osc.start(start);
        osc.stop(start + dur + 0.02);
      } catch (e) {
        for (var i = 0; i < nodes.length; i++) safeDisconnect(nodes[i]);
      }
    }

    function playRatchetTick(audioCtx, charge) {
      var now = audioCtx.currentTime;
      var c = clamp(charge, 0, 1);
      playNoiseBurst(audioCtx, now, 0.016, 'bandpass', 1500 + c * 1500, 1100 + c * 900, 4.2, 0.032 + c * 0.028);
      playTone(audioCtx, {
        type: 'triangle',
        freq: 360 + c * 420,
        freqEnd: 180 + c * 120,
        start: now,
        dur: 0.022,
        attack: 0.001,
        gain: 0.026 + c * 0.022
      });
    }

    function runSafe(fn) {
      try {
        fn();
      } catch (e) {
        // Audio must never interrupt gameplay loop
      }
    }

    var api = {
      unlock: function () {
        runSafe(function () {
          var audioCtx = ensureContext();
          if (!audioCtx) return;
          if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
            resumePendingUntil = nowPerfMs() + 260;
            var p = audioCtx.resume();
            if (p && typeof p.then === 'function') {
              p.then(
                function () { resumePendingUntil = 0; },
                function () { resumePendingUntil = 0; }
              );
            }
          }
          // Brief silent buffer primes iOS/Safari audio hardware once on first gesture
          if (!primed && audioCtx.state !== 'closed' && typeof audioCtx.createBuffer === 'function') {
            primed = true;
            try {
              var silent = audioCtx.createBuffer(1, 1, audioCtx.sampleRate || 44100);
              var src = audioCtx.createBufferSource();
              src.buffer = silent;
              src.connect(audioCtx.destination);
              bindCleanup(src, [src]);
              src.start(0);
              src.stop(audioCtx.currentTime + 0.001);
            } catch (e) {
              primed = false;
            }
          }
        });
      },

      setMuted: function (flag) {
        muted = Boolean(flag);
        safeWriteMuted(muted);
        runSafe(function () {
          if (muted) {
            fadeAndStopCharge(ctx);
          }
          if (ctx && masterGain && masterGain.gain && ctx.state !== 'closed') {
            var target = muted ? 0 : MASTER_VOLUME;
            if (typeof masterGain.gain.setTargetAtTime === 'function') {
              masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.015);
            } else {
              masterGain.gain.value = target;
            }
          }
        });
      },

      toggleMute: function () {
        api.setMuted(!muted);
        return muted;
      },

      isMuted: function () {
        return muted;
      },

      updateCharge: function (charge, active) {
        runSafe(function () {
          var c = clamp(charge, 0, 1);
          if (!active || muted || c <= 0.002) {
            fadeAndStopCharge(ctx);
            return;
          }

          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          clearChargeStopTimer();

          if (!chargeVoice) {
            var oscMain = audioCtx.createOscillator();
            oscMain.type = 'sawtooth';
            oscMain.frequency.setValueAtTime(76, now);

            var oscSub = audioCtx.createOscillator();
            oscSub.type = 'triangle';
            oscSub.frequency.setValueAtTime(152, now);

            var subGain = audioCtx.createGain();
            subGain.gain.setValueAtTime(0.42, now);

            var filter = audioCtx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(280, now);
            filter.Q.setValueAtTime(4.2, now);

            var gain = audioCtx.createGain();
            gain.gain.setValueAtTime(0.0001, now);

            oscMain.connect(filter);
            oscSub.connect(subGain);
            subGain.connect(filter);
            filter.connect(gain);
            gain.connect(masterGain);

            oscMain.start(now);
            oscSub.start(now);

            chargeVoice = {
              oscMain: oscMain,
              oscSub: oscSub,
              subGain: subGain,
              filter: filter,
              gain: gain
            };
          }

          var baseFreq = 72 + c * 155;
          var cutoff = 280 + c * 1350;
          var level = 0.024 + c * 0.068;

          chargeVoice.oscMain.frequency.setTargetAtTime(baseFreq, now, 0.022);
          chargeVoice.oscSub.frequency.setTargetAtTime(baseFreq * 2.01, now, 0.022);
          chargeVoice.filter.frequency.setTargetAtTime(cutoff, now, 0.025);
          chargeVoice.filter.Q.setTargetAtTime(3.6 + c * 3.2, now, 0.03);
          chargeVoice.gain.gain.setTargetAtTime(level, now, 0.02);

          // Ratchet click whenever tension crosses a coil notch or gently pulses at high tension
          var notch = Math.floor(c * 12);
          if (notch > lastChargeNotch && (lastChargeTickTime < 0 || now - lastChargeTickTime >= 0.035)) {
            lastChargeNotch = notch;
            lastChargeTickTime = now;
            playRatchetTick(audioCtx, c);
          } else if (c >= 0.9 && now - lastChargeTickTime >= 0.13) {
            lastChargeTickTime = now;
            playRatchetTick(audioCtx, c);
          }
        });
      },

      playLaunch: function (charge) {
        runSafe(function () {
          fadeAndStopCharge(ctx);
          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          if (shouldThrottle('launch', 0.08, now)) return;
          var c = clamp(charge, 0, 1);

          // Low mechanical release thump
          playTone(audioCtx, {
            type: 'sine',
            freq: 155 + c * 35,
            freqEnd: 46,
            start: now,
            dur: 0.12,
            pitchDur: 0.09,
            attack: 0.002,
            gain: 0.18 + c * 0.12
          });

          // Spring coil twang snap rising briefly then ringing downward
          var twangOsc = audioCtx.createOscillator();
          twangOsc.type = 'triangle';
          var twangGain = audioCtx.createGain();
          var f0 = 135 + c * 85;
          var fPeak = 285 + c * 310;
          var fTail = 118 + c * 80;
          twangOsc.frequency.setValueAtTime(f0, now);
          rampExp(twangOsc.frequency, fPeak, now + 0.032);
          rampExp(twangOsc.frequency, fTail, now + 0.21 + c * 0.08);
          twangGain.gain.setValueAtTime(0.0001, now);
          twangGain.gain.linearRampToValueAtTime(0.14 + c * 0.11, now + 0.006);
          rampExp(twangGain.gain, 0.0001, now + 0.24 + c * 0.08);
          twangOsc.connect(twangGain);
          twangGain.connect(masterGain);
          bindCleanup(twangOsc, [twangOsc, twangGain]);
          twangOsc.start(now);
          twangOsc.stop(now + 0.34);

          // Metallic overtone ping
          playTone(audioCtx, {
            type: 'sine',
            freq: 520 + c * 420,
            freqEnd: 290 + c * 180,
            start: now,
            dur: 0.16,
            attack: 0.002,
            gain: 0.045 + c * 0.055
          });

          // Air / rail whoosh
          playNoiseBurst(
            audioCtx,
            now,
            0.14 + c * 0.16,
            'bandpass',
            560 + c * 280,
            1500 + c * 2800,
            1.6,
            0.09 + c * 0.14
          );
        });
      },

      playFlipper: function (isUp) {
        runSafe(function () {
          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          var up = Boolean(isUp);
          if (shouldThrottle(up ? 'flipperUp' : 'flipperDown', 0.018, now)) return;

          if (up) {
            // Crisp solenoid snap clack
            playNoiseBurst(audioCtx, now, 0.022, 'bandpass', 2400, 1400, 1.5, 0.16);
            playTone(audioCtx, {
              type: 'triangle',
              freq: 540,
              freqEnd: 145,
              start: now,
              dur: 0.042,
              pitchDur: 0.032,
              attack: 0.001,
              gain: 0.22
            });
            playTone(audioCtx, {
              type: 'sawtooth',
              freq: 250,
              freqEnd: 78,
              start: now,
              dur: 0.048,
              pitchDur: 0.038,
              attack: 0.001,
              gain: 0.14,
              filterType: 'lowpass',
              filterFreq: 950,
              filterEnd: 320
            });
          } else {
            // Softer lower release click
            playNoiseBurst(audioCtx, now, 0.018, 'bandpass', 1350, 820, 1.3, 0.08);
            playTone(audioCtx, {
              type: 'triangle',
              freq: 290,
              freqEnd: 92,
              start: now,
              dur: 0.034,
              pitchDur: 0.026,
              attack: 0.001,
              gain: 0.11
            });
          }
        });
      },

      playBumper: function (combo) {
        runSafe(function () {
          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          if (shouldThrottle('bumper', 0.024, now)) return;

          var c = Math.max(0, Math.floor(typeof combo === 'number' && isFinite(combo) ? combo : 0));
          var idx = Math.min(c, BUMPER_SCALE.length - 1);
          var baseFreq = BUMPER_SCALE[idx];

          // Punchy low pop kick
          playTone(audioCtx, {
            type: 'sine',
            freq: 240,
            freqEnd: 56,
            start: now,
            dur: 0.095,
            pitchDur: 0.068,
            attack: 0.001,
            gain: 0.24
          });

          // Crisp transient tick
          playNoiseBurst(audioCtx, now, 0.014, 'bandpass', 3600, 1800, 1.8, 0.08);

          // Metallic FM bell "ding"
          var carrier = audioCtx.createOscillator();
          var mod = audioCtx.createOscillator();
          var modGain = audioCtx.createGain();
          var bellGain = audioCtx.createGain();

          carrier.type = 'sine';
          carrier.frequency.setValueAtTime(baseFreq, now);
          mod.type = 'sine';
          mod.frequency.setValueAtTime(baseFreq * 2.01, now);

          modGain.gain.setValueAtTime(baseFreq * 1.15, now);
          rampExp(modGain.gain, 1.0, now + 0.14);

          bellGain.gain.setValueAtTime(0.0001, now);
          bellGain.gain.linearRampToValueAtTime(0.15, now + 0.002);
          rampExp(bellGain.gain, 0.0001, now + 0.23);

          mod.connect(modGain);
          modGain.connect(carrier.frequency);
          carrier.connect(bellGain);
          bellGain.connect(masterGain);

          bindCleanup(carrier, [carrier, mod, modGain, bellGain]);
          carrier.start(now);
          mod.start(now);
          carrier.stop(now + 0.25);
          mod.stop(now + 0.25);

          // Quick bright "dong" harmonic interval chime
          var echoMult = c >= 4 ? 1.5 : 1.25;
          var echoFreq = Math.min(3520, baseFreq * echoMult);
          playTone(audioCtx, {
            type: 'triangle',
            freq: echoFreq,
            start: now + 0.036,
            dur: 0.19,
            attack: 0.003,
            gain: 0.095,
            filterType: 'lowpass',
            filterFreq: 4200
          });
        });
      },

      playSlingshot: function (combo) {
        runSafe(function () {
          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          if (shouldThrottle('slingshot', 0.03, now)) return;

          var c = clamp(typeof combo === 'number' ? combo : 0, 0, 12);

          // Elastic rubbery thwack
          var osc = audioCtx.createOscillator();
          var filter = audioCtx.createBiquadFilter();
          var gain = audioCtx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(165, now);
          rampExp(osc.frequency, 360 + c * 18, now + 0.02);
          rampExp(osc.frequency, 88, now + 0.09);
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(1500, now);
          rampExp(filter.frequency, 380, now + 0.09);
          filter.Q.setValueAtTime(2.8, now);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.linearRampToValueAtTime(0.18, now + 0.003);
          rampExp(gain.gain, 0.0001, now + 0.105);
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(masterGain);
          bindCleanup(osc, [osc, filter, gain]);
          osc.start(now);
          osc.stop(now + 0.12);

          // Electric spark chirp
          playTone(audioCtx, {
            type: 'sine',
            freq: 760 + c * 60,
            freqEnd: 1850 + c * 95,
            start: now,
            dur: 0.055,
            attack: 0.001,
            gain: 0.075
          });

          playNoiseBurst(audioCtx, now, 0.028, 'bandpass', 2900, 1600, 2.2, 0.09);
        });
      },

      playRollover: function (litCount) {
        runSafe(function () {
          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          if (shouldThrottle('rollover', 0.03, now)) return;

          var n = Math.max(1, Math.floor(typeof litCount === 'number' && isFinite(litCount) ? litCount : 1));
          var freq = ROLLOVER_NOTES[Math.min(n - 1, ROLLOVER_NOTES.length - 1)];

          playTone(audioCtx, {
            type: 'sine',
            freq: freq,
            start: now,
            dur: 0.28,
            attack: 0.003,
            gain: 0.14
          });
          playTone(audioCtx, {
            type: 'triangle',
            freq: freq * 2,
            start: now + 0.014,
            dur: 0.24,
            attack: 0.003,
            gain: 0.06
          });
        });
      },

      playMultiplierUp: function (mult) {
        runSafe(function () {
          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          if (shouldThrottle('multUp', 0.08, now)) return;

          var notes = mult >= 3
            ? [659.25, 880.0, 1046.5, 1318.51, 1760.0]
            : [523.25, 659.25, 783.99, 1046.5];

          for (var i = 0; i < notes.length; i++) {
            var t = now + i * 0.052;
            var isLast = i === notes.length - 1;
            playTone(audioCtx, {
              type: 'triangle',
              freq: notes[i],
              start: t,
              dur: isLast ? 0.36 : 0.14,
              attack: 0.004,
              gain: isLast ? 0.14 : 0.11,
              filterType: 'lowpass',
              filterFreq: 4500
            });
            playTone(audioCtx, {
              type: 'sine',
              freq: notes[i] * 2,
              start: t,
              dur: isLast ? 0.34 : 0.11,
              attack: 0.004,
              gain: isLast ? 0.065 : 0.04
            });
          }
        });
      },

      playDropTarget: function (remaining) {
        runSafe(function () {
          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          if (shouldThrottle('dropTarget', 0.025, now)) return;

          var rem = Math.floor(typeof remaining === 'number' && isFinite(remaining) ? remaining : 0);
          var idx = clamp(2 - rem, 0, DROP_NOTES.length - 1);
          var targetFreq = DROP_NOTES[idx];

          // Plastic / neon click snap
          playNoiseBurst(audioCtx, now, 0.02, 'bandpass', 2200, 1200, 1.9, 0.11);

          // Punchy snap pitch drop into target tone
          playTone(audioCtx, {
            type: 'square',
            freq: targetFreq * 1.18,
            freqEnd: targetFreq,
            start: now,
            dur: 0.135,
            pitchDur: 0.022,
            attack: 0.002,
            gain: 0.095,
            filterType: 'lowpass',
            filterFreq: 2600,
            filterEnd: 1100
          });
          playTone(audioCtx, {
            type: 'sine',
            freq: targetFreq,
            start: now,
            dur: 0.16,
            attack: 0.002,
            gain: 0.09
          });
        });
      },

      playBankClear: function () {
        runSafe(function () {
          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          if (shouldThrottle('bankClear', 0.1, now)) return;

          // Lush neon chord burst sweep
          var chord = [523.25, 659.25, 783.99, 987.77, 1318.51];
          for (var i = 0; i < chord.length; i++) {
            playTone(audioCtx, {
              type: 'sawtooth',
              freq: chord[i],
              detune: (i % 2 === 0 ? -6 : 6),
              start: now,
              dur: 0.52,
              attack: 0.012,
              gain: 0.055,
              filterType: 'lowpass',
              filterFreq: 520,
              filterEnd: 4600,
              filterQ: 2.2
            });
          }

          // Quick sparkling upward flourish
          for (var j = 0; j < chord.length; j++) {
            playTone(audioCtx, {
              type: 'triangle',
              freq: chord[j] * (j >= 3 ? 1 : 2),
              start: now + j * 0.042,
              dur: 0.22,
              attack: 0.003,
              gain: 0.065
            });
          }

          playNoiseBurst(audioCtx, now, 0.24, 'bandpass', 1200, 5200, 1.4, 0.055);
        });
      },

      playMultiball: function () {
        runSafe(function () {
          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          if (shouldThrottle('multiball', 0.2, now)) return;

          // Dual-oscillator cyber siren sweep
          var oscA = audioCtx.createOscillator();
          var oscB = audioCtx.createOscillator();
          var filter = audioCtx.createBiquadFilter();
          var gain = audioCtx.createGain();

          oscA.type = 'sawtooth';
          oscB.type = 'square';

          oscA.frequency.setValueAtTime(260, now);
          rampExp(oscA.frequency, 780, now + 0.22);
          rampExp(oscA.frequency, 520, now + 0.34);
          rampExp(oscA.frequency, 1046.5, now + 0.5);

          oscB.frequency.setValueAtTime(390, now);
          rampExp(oscB.frequency, 1170, now + 0.22);
          rampExp(oscB.frequency, 780, now + 0.34);
          rampExp(oscB.frequency, 1567.98, now + 0.5);

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(900, now);
          rampExp(filter.frequency, 4200, now + 0.45);
          filter.Q.setValueAtTime(3.2, now);

          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.linearRampToValueAtTime(0.11, now + 0.03);
          gain.gain.setValueAtTime(0.11, now + 0.44);
          rampExp(gain.gain, 0.0001, now + 0.58);

          oscA.connect(filter);
          oscB.connect(filter);
          filter.connect(gain);
          gain.connect(masterGain);

          bindCleanup(oscA, [oscA, oscB, filter, gain]);
          oscA.start(now);
          oscB.start(now);
          oscA.stop(now + 0.6);
          oscB.stop(now + 0.6);

          // Energetic 2-hit fanfare stab announcing 2-ball frenzy
          var fanfareNotes = [523.25, 659.25, 783.99, 1046.5];
          var hitTimes = [0.44, 0.62];
          for (var h = 0; h < hitTimes.length; h++) {
            var baseT = now + hitTimes[h];
            var dur = h === 1 ? 0.46 : 0.14;
            for (var n = 0; n < fanfareNotes.length; n++) {
              playTone(audioCtx, {
                type: 'sawtooth',
                freq: fanfareNotes[n],
                start: baseT,
                dur: dur,
                attack: 0.006,
                gain: 0.048,
                filterType: 'lowpass',
                filterFreq: h === 1 ? 3800 : 2800,
                filterEnd: 1200
              });
            }
          }

          playNoiseBurst(audioCtx, now, 0.45, 'bandpass', 700, 4800, 1.5, 0.075);
        });
      },

      playWallTap: function (speed) {
        runSafe(function () {
          var s = typeof speed === 'number' && isFinite(speed) ? speed : 0;
          if (s < 45) return;

          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          // Strictly rate-limit rolling/rail taps (>= 35ms)
          if (shouldThrottle('wallTap', 0.038, now)) return;

          var intensity = clamp((s - 45) / MAX_SPEED_REF, 0.05, 1);
          var freq = 1850 + intensity * 1300 + (Math.random() - 0.5) * 220;

          playTone(audioCtx, {
            type: 'sine',
            freq: freq,
            freqEnd: freq * 0.72,
            start: now,
            dur: 0.022,
            attack: 0.001,
            gain: 0.012 + intensity * 0.042
          });
          playNoiseBurst(audioCtx, now, 0.012, 'highpass', 2800, 2200, 1.0, 0.008 + intensity * 0.026);
        });
      },

      playBallBall: function (speed) {
        runSafe(function () {
          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          if (shouldThrottle('ballBall', 0.04, now)) return;

          var s = typeof speed === 'number' && isFinite(speed) ? speed : 250;
          var intensity = clamp(s / 750, 0.15, 1);
          var jitter = 1 + (Math.random() - 0.5) * 0.07;

          // Steel-on-steel inharmonic partials
          playTone(audioCtx, {
            type: 'sine',
            freq: 2420 * jitter,
            start: now,
            dur: 0.055 + intensity * 0.025,
            attack: 0.001,
            gain: 0.06 + intensity * 0.075
          });
          playTone(audioCtx, {
            type: 'sine',
            freq: 4180 * jitter,
            start: now,
            dur: 0.042 + intensity * 0.02,
            attack: 0.001,
            gain: 0.038 + intensity * 0.05
          });
          playNoiseBurst(audioCtx, now, 0.01, 'highpass', 3600, 3200, 1.4, 0.03 + intensity * 0.045);
        });
      },

      playNudge: function () {
        runSafe(function () {
          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          if (shouldThrottle('nudge', 0.09, now)) return;

          // Low wooden/metal cabinet thud
          playTone(audioCtx, {
            type: 'sine',
            freq: 108,
            freqEnd: 36,
            start: now,
            dur: 0.16,
            pitchDur: 0.12,
            attack: 0.002,
            gain: 0.28
          });
          playNoiseBurst(audioCtx, now, 0.09, 'lowpass', 320, 120, 1.0, 0.18);
          // Subtle coil rattle
          playTone(audioCtx, {
            type: 'triangle',
            freq: 980,
            freqEnd: 520,
            start: now + 0.012,
            dur: 0.028,
            attack: 0.001,
            gain: 0.025
          });
        });
      },

      playTilt: function () {
        runSafe(function () {
          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          if (shouldThrottle('tilt', 0.25, now)) return;

          // Harsh descending arcade buzzer pulses
          var pulses = [
            { t: 0, f1: 175, f2: 158, d: 0.16 },
            { t: 0.18, f1: 148, f2: 130, d: 0.16 },
            { t: 0.36, f1: 122, f2: 86, d: 0.28 }
          ];
          for (var i = 0; i < pulses.length; i++) {
            var p = pulses[i];
            playTone(audioCtx, {
              type: 'sawtooth',
              freq: p.f1,
              freqEnd: p.f2,
              start: now + p.t,
              dur: p.d,
              attack: 0.005,
              gain: 0.11,
              filterType: 'lowpass',
              filterFreq: 1350,
              filterEnd: 620
            });
            playTone(audioCtx, {
              type: 'square',
              freq: p.f1 * 1.055,
              freqEnd: p.f2 * 1.045,
              start: now + p.t,
              dur: p.d,
              attack: 0.005,
              gain: 0.075,
              filterType: 'lowpass',
              filterFreq: 1100,
              filterEnd: 500
            });
          }
        });
      },

      playDrain: function () {
        runSafe(function () {
          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          if (shouldThrottle('drain', 0.18, now)) return;

          // Classic descending synth sigh / drop
          playTone(audioCtx, {
            type: 'sawtooth',
            freq: 460,
            freqEnd: 78,
            start: now,
            dur: 0.56,
            pitchDur: 0.52,
            attack: 0.014,
            gain: 0.11,
            filterType: 'lowpass',
            filterFreq: 1850,
            filterEnd: 180,
            filterQ: 2.0
          });
          playTone(audioCtx, {
            type: 'triangle',
            freq: 454,
            freqEnd: 76,
            start: now,
            dur: 0.6,
            pitchDur: 0.55,
            attack: 0.02,
            gain: 0.13
          });
        });
      },

      playBallSave: function () {
        runSafe(function () {
          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          if (shouldThrottle('ballSave', 0.15, now)) return;

          // Hopeful upward rescue shimmer
          var notes = [440.0, 554.37, 659.25, 880.0, 1108.73, 1318.51];
          for (var i = 0; i < notes.length; i++) {
            var t = now + i * 0.046;
            var isLast = i === notes.length - 1;
            playTone(audioCtx, {
              type: 'sine',
              freq: notes[i],
              start: t,
              dur: isLast ? 0.42 : 0.2,
              attack: 0.005,
              gain: isLast ? 0.12 : 0.09
            });
            playTone(audioCtx, {
              type: 'triangle',
              freq: notes[i] * 2,
              start: t + 0.008,
              dur: isLast ? 0.36 : 0.14,
              attack: 0.004,
              gain: 0.036
            });
          }
        });
      },

      playGameOver: function (isNewRecord) {
        runSafe(function () {
          fadeAndStopCharge(ctx);
          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          if (shouldThrottle('gameOver', 0.25, now)) return;

          if (isNewRecord) {
            // Uplifting retro cyber fanfare & shimmering major-9 chord
            var run = [523.25, 659.25, 783.99, 1046.5, 1174.66, 1318.51, 1567.98];
            for (var i = 0; i < run.length; i++) {
              var t = now + i * 0.068;
              playTone(audioCtx, {
                type: 'triangle',
                freq: run[i],
                start: t,
                dur: i === run.length - 1 ? 0.65 : 0.18,
                attack: 0.005,
                gain: 0.105
              });
            }
            var chord = [261.63, 392.0, 493.88, 587.33, 659.25];
            for (var c = 0; c < chord.length; c++) {
              playTone(audioCtx, {
                type: 'sawtooth',
                freq: chord[c],
                detune: c % 2 === 0 ? -4 : 4,
                start: now + 0.42,
                dur: 0.85,
                attack: 0.035,
                gain: 0.042,
                filterType: 'lowpass',
                filterFreq: 800,
                filterEnd: 3200
              });
            }
          } else {
            // Moody cyber descending minor cadence
            var notes = [329.63, 293.66, 246.94, 220.0];
            for (var j = 0; j < notes.length; j++) {
              var tj = now + j * 0.14;
              var last = j === notes.length - 1;
              playTone(audioCtx, {
                type: 'triangle',
                freq: notes[j],
                start: tj,
                dur: last ? 0.56 : 0.2,
                attack: 0.008,
                gain: last ? 0.13 : 0.1
              });
              playTone(audioCtx, {
                type: 'sawtooth',
                freq: notes[j] * 0.5,
                start: tj,
                dur: last ? 0.58 : 0.18,
                attack: 0.01,
                gain: last ? 0.068 : 0.045,
                filterType: 'lowpass',
                filterFreq: 950,
                filterEnd: 320
              });
            }
          }
        });
      },

      playStart: function () {
        runSafe(function () {
          var audioCtx = getPlayableContext();
          if (!audioCtx) return;

          var now = audioCtx.currentTime;
          if (shouldThrottle('start', 0.12, now)) return;

          // Arcade coin chime sparkle
          playTone(audioCtx, {
            type: 'square',
            freq: 987.77, // B5
            start: now,
            dur: 0.075,
            attack: 0.002,
            gain: 0.08,
            filterType: 'lowpass',
            filterFreq: 3800
          });
          playTone(audioCtx, {
            type: 'square',
            freq: 1318.51, // E6
            start: now + 0.065,
            dur: 0.22,
            attack: 0.002,
            gain: 0.075,
            filterType: 'lowpass',
            filterFreq: 3800
          });

          // Energetic start triad
          var triad = [523.25, 659.25, 783.99, 1046.5];
          for (var i = 0; i < triad.length; i++) {
            playTone(audioCtx, {
              type: 'triangle',
              freq: triad[i],
              start: now + 0.11 + i * 0.04,
              dur: i === triad.length - 1 ? 0.26 : 0.1,
              attack: 0.003,
              gain: 0.08
            });
          }
        });
      }
    };

    return api;
  }

  var CyberAudio = createAudioEngine();

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CyberAudio;
  }
  if (typeof window !== 'undefined') {
    window.CyberAudio = CyberAudio;
  } else if (root) {
    root.CyberAudio = CyberAudio;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
