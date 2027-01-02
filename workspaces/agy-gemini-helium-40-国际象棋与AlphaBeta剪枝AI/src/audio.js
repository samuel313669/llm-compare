(function () {
  'use strict';

  var STORAGE_KEY = 'chess_sound_muted';
  var MASTER_GAIN_LEVEL = 0.75;
  var MIN_GAIN = 0.0001;
  var NOISE_DURATION_SEC = 0.25;

  var audioCtx = null;
  var masterGain = null;
  var noiseBuffer = null;
  var noiseBufferCtx = null;
  var muted = loadMuted();

  function loadMuted() {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return false;
      }
      var stored = window.localStorage.getItem(STORAGE_KEY);
      return stored === 'true' || stored === '1';
    } catch (e) {
      return false;
    }
  }

  function saveMuted(value) {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return;
      }
      window.localStorage.setItem(STORAGE_KEY, value ? 'true' : 'false');
    } catch (e) {
      // Gracefully ignore storage errors (private mode, sandbox, quota).
    }
  }

  function getAudioContextConstructor() {
    if (typeof window === 'undefined') {
      return null;
    }
    return window.AudioContext || window.webkitAudioContext || null;
  }

  function ensureContext() {
    if (audioCtx && audioCtx.state !== 'closed') {
      return audioCtx;
    }
    var AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) {
      return null;
    }
    try {
      audioCtx = new AudioCtx();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = MASTER_GAIN_LEVEL;
      masterGain.connect(audioCtx.destination);
      noiseBuffer = null;
      noiseBufferCtx = null;
      return audioCtx;
    } catch (e) {
      audioCtx = null;
      masterGain = null;
      noiseBuffer = null;
      noiseBufferCtx = null;
      return null;
    }
  }

  function resumeContext(ctx) {
    if (!ctx || typeof ctx.resume !== 'function') {
      return;
    }
    if (ctx.state === 'suspended') {
      try {
        var result = ctx.resume();
        if (result && typeof result.catch === 'function') {
          result.catch(function () {});
        }
      } catch (e) {
        // Ignore autoplay policy rejections.
      }
    }
  }

  function getReadyContext() {
    if (muted) {
      return null;
    }
    var ctx = ensureContext();
    if (!ctx) {
      return null;
    }
    if (ctx.state === 'suspended') {
      resumeContext(ctx);
      // Do not schedule nodes while suspended to avoid a burst on later unlock.
      return null;
    }
    if (ctx.state !== 'running') {
      return null;
    }
    return ctx;
  }

  function getNoiseBuffer(ctx) {
    if (noiseBuffer && noiseBufferCtx === ctx) {
      return noiseBuffer;
    }
    var sampleRate = ctx.sampleRate || 44100;
    var length = Math.max(1, Math.floor(sampleRate * NOISE_DURATION_SEC));
    var buffer = ctx.createBuffer(1, length, sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buffer;
    noiseBufferCtx = ctx;
    return buffer;
  }

  function pitchJitter() {
    // Subtle +-5% pitch variation so consecutive moves sound natural.
    return 0.95 + Math.random() * 0.1;
  }

  function safeRun(fn) {
    if (muted) {
      return;
    }
    try {
      var ctx = getReadyContext();
      if (!ctx || !masterGain) {
        return;
      }
      fn(ctx, ctx.currentTime);
    } catch (e) {
      // Never throw from audio synthesis.
    }
  }

  function scheduleWoodTap(ctx, startTime, opts) {
    var pitch = opts.pitch || 1;
    var duration = opts.duration || 0.075;
    var noiseFreq = (opts.noiseFreq || 1100) * pitch;
    var noiseQ = opts.noiseQ || 2.6;
    var clickDuration = Math.min(opts.clickDuration || 0.022, duration);
    var clickGainPeak = opts.clickGain !== undefined ? opts.clickGain : 0.24;
    var bodyStart = (opts.bodyStart || 240) * pitch;
    var bodyEnd = (opts.bodyEnd || 115) * pitch;
    var bodyGainPeak = opts.bodyGain !== undefined ? opts.bodyGain : 0.34;
    var bodyType = opts.bodyType || 'triangle';
    var bodyCutoff = (opts.bodyCutoff || 680) * pitch;

    // 1. Short band-pass filtered noise click for the tactile wooden contact transient.
    var noiseSource = ctx.createBufferSource();
    noiseSource.buffer = getNoiseBuffer(ctx);

    var noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(noiseFreq, startTime);
    noiseFilter.Q.setValueAtTime(noiseQ, startTime);

    var clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(MIN_GAIN, startTime);
    clickGain.gain.linearRampToValueAtTime(clickGainPeak, startTime + 0.0015);
    clickGain.gain.exponentialRampToValueAtTime(MIN_GAIN, startTime + clickDuration);

    noiseSource.connect(noiseFilter);
    noiseFilter.connect(clickGain);
    clickGain.connect(masterGain);

    noiseSource.start(startTime);
    noiseSource.stop(startTime + clickDuration + 0.01);

    // 2. Low decaying woody body resonance through a soft low-pass filter.
    var osc = ctx.createOscillator();
    osc.type = bodyType;
    osc.frequency.setValueAtTime(bodyStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, bodyEnd), startTime + duration * 0.85);

    var bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'lowpass';
    bodyFilter.frequency.setValueAtTime(bodyCutoff, startTime);
    bodyFilter.Q.setValueAtTime(0.8, startTime);

    var bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(MIN_GAIN, startTime);
    bodyGain.gain.linearRampToValueAtTime(bodyGainPeak, startTime + 0.003);
    bodyGain.gain.exponentialRampToValueAtTime(MIN_GAIN, startTime + duration);

    osc.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(masterGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.015);
  }

  function scheduleBellTone(ctx, startTime, freq, duration, peakGain, opts) {
    opts = opts || {};
    var attack = opts.attack || 0.008;
    var wave = opts.wave || 'sine';
    var overtoneRatio = opts.overtoneRatio !== undefined ? opts.overtoneRatio : 2;
    var overtoneLevel = opts.overtoneLevel !== undefined ? opts.overtoneLevel : 0.22;
    var cutoff = opts.cutoff || freq * 3.2;

    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(cutoff, 4800), startTime);
    filter.Q.setValueAtTime(0.6, startTime);
    filter.connect(masterGain);

    var fundOsc = ctx.createOscillator();
    fundOsc.type = wave;
    fundOsc.frequency.setValueAtTime(freq, startTime);

    var fundGain = ctx.createGain();
    fundGain.gain.setValueAtTime(MIN_GAIN, startTime);
    fundGain.gain.linearRampToValueAtTime(peakGain, startTime + attack);
    fundGain.gain.exponentialRampToValueAtTime(MIN_GAIN, startTime + duration);

    fundOsc.connect(fundGain);
    fundGain.connect(filter);

    fundOsc.start(startTime);
    fundOsc.stop(startTime + duration + 0.02);

    if (overtoneLevel > 0) {
      var harmOsc = ctx.createOscillator();
      harmOsc.type = 'sine';
      harmOsc.frequency.setValueAtTime(freq * overtoneRatio, startTime);

      var harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(MIN_GAIN, startTime);
      harmGain.gain.linearRampToValueAtTime(peakGain * overtoneLevel, startTime + attack * 0.7);
      harmGain.gain.exponentialRampToValueAtTime(MIN_GAIN, startTime + duration * 0.62);

      harmOsc.connect(harmGain);
      harmGain.connect(filter);

      harmOsc.start(startTime);
      harmOsc.stop(startTime + duration * 0.65 + 0.02);
    }
  }

  function unlock() {
    try {
      var ctx = ensureContext();
      if (ctx) {
        resumeContext(ctx);
      }
    } catch (e) {
      // Gracefully ignore unlock errors.
    }
  }

  function playMove() {
    safeRun(function (ctx, now) {
      scheduleWoodTap(ctx, now, {
        pitch: pitchJitter(),
        noiseFreq: 1100,
        noiseQ: 2.6,
        clickDuration: 0.02,
        clickGain: 0.24,
        bodyStart: 240,
        bodyEnd: 115,
        bodyGain: 0.34,
        bodyCutoff: 680,
        duration: 0.075
      });
    });
  }

  function playCapture() {
    safeRun(function (ctx, now) {
      var p = pitchJitter();
      // First sharp transient: capturing piece striking the displaced piece.
      scheduleWoodTap(ctx, now, {
        pitch: p * 1.06,
        noiseFreq: 1950,
        noiseQ: 3.1,
        clickDuration: 0.018,
        clickGain: 0.3,
        bodyStart: 320,
        bodyEnd: 155,
        bodyGain: 0.26,
        bodyCutoff: 980,
        duration: 0.048
      });
      // Second firmer thud: piece settling decisively onto the board (~130ms total).
      scheduleWoodTap(ctx, now + 0.036, {
        pitch: p,
        noiseFreq: 1020,
        noiseQ: 2.4,
        clickDuration: 0.024,
        clickGain: 0.28,
        bodyStart: 230,
        bodyEnd: 98,
        bodyGain: 0.42,
        bodyCutoff: 640,
        duration: 0.094
      });
    });
  }

  function playCastle() {
    safeRun(function (ctx, now) {
      var p = pitchJitter();
      // King tap at 0ms.
      scheduleWoodTap(ctx, now, {
        pitch: p,
        noiseFreq: 1050,
        noiseQ: 2.5,
        clickDuration: 0.021,
        clickGain: 0.23,
        bodyStart: 225,
        bodyEnd: 108,
        bodyGain: 0.34,
        bodyCutoff: 650,
        duration: 0.078
      });
      // Rook tap staggered 110ms later at a slightly higher pitch.
      scheduleWoodTap(ctx, now + 0.11, {
        pitch: p * 1.12,
        noiseFreq: 1280,
        noiseQ: 2.8,
        clickDuration: 0.019,
        clickGain: 0.21,
        bodyStart: 262,
        bodyEnd: 128,
        bodyGain: 0.3,
        bodyCutoff: 740,
        duration: 0.072
      });
    });
  }

  function playCheck() {
    safeRun(function (ctx, now) {
      var p = pitchJitter();
      // Crisp wooden move tap followed by a refined warm-tense D5-A5 double chime.
      scheduleWoodTap(ctx, now, {
        pitch: p,
        noiseFreq: 1120,
        noiseQ: 2.6,
        clickDuration: 0.02,
        clickGain: 0.23,
        bodyStart: 242,
        bodyEnd: 118,
        bodyGain: 0.32,
        bodyCutoff: 690,
        duration: 0.074
      });
      scheduleBellTone(ctx, now + 0.045, 587.33, 0.24, 0.11, {
        wave: 'triangle',
        attack: 0.007,
        overtoneRatio: 2,
        overtoneLevel: 0.18,
        cutoff: 2200
      });
      scheduleBellTone(ctx, now + 0.11, 880.0, 0.28, 0.095, {
        wave: 'sine',
        attack: 0.007,
        overtoneRatio: 2,
        overtoneLevel: 0.14,
        cutoff: 2600
      });
    });
  }

  function playPromote() {
    safeRun(function (ctx, now) {
      // Light wooden tap paired with a warm ascending C5-E5-G5 wooden chime triad.
      scheduleWoodTap(ctx, now, {
        pitch: pitchJitter() * 1.04,
        noiseFreq: 1220,
        noiseQ: 2.7,
        clickDuration: 0.018,
        clickGain: 0.18,
        bodyStart: 258,
        bodyEnd: 128,
        bodyGain: 0.25,
        bodyCutoff: 740,
        duration: 0.068
      });
      scheduleBellTone(ctx, now + 0.042, 523.25, 0.3, 0.11, {
        wave: 'sine',
        attack: 0.008,
        overtoneRatio: 2,
        overtoneLevel: 0.2,
        cutoff: 2200
      });
      scheduleBellTone(ctx, now + 0.112, 659.25, 0.32, 0.11, {
        wave: 'sine',
        attack: 0.008,
        overtoneRatio: 2,
        overtoneLevel: 0.2,
        cutoff: 2500
      });
      scheduleBellTone(ctx, now + 0.182, 783.99, 0.38, 0.12, {
        wave: 'triangle',
        attack: 0.009,
        overtoneRatio: 2,
        overtoneLevel: 0.15,
        cutoff: 2600
      });
    });
  }

  function playGameOver(isCheckmate) {
    safeRun(function (ctx, now) {
      if (isCheckmate) {
        // Dignified warm resolved C major chord fading smoothly over ~700ms.
        scheduleBellTone(ctx, now, 261.63, 0.72, 0.11, {
          wave: 'sine',
          attack: 0.02,
          overtoneRatio: 2,
          overtoneLevel: 0.15,
          cutoff: 1200
        });
        scheduleBellTone(ctx, now + 0.012, 392.0, 0.7, 0.085, {
          wave: 'triangle',
          attack: 0.024,
          overtoneRatio: 2,
          overtoneLevel: 0.1,
          cutoff: 1350
        });
        scheduleBellTone(ctx, now + 0.026, 523.25, 0.68, 0.08, {
          wave: 'sine',
          attack: 0.028,
          overtoneRatio: 2,
          overtoneLevel: 0.12,
          cutoff: 1800
        });
        scheduleBellTone(ctx, now + 0.042, 659.25, 0.66, 0.068, {
          wave: 'sine',
          attack: 0.032,
          overtoneRatio: 2,
          overtoneLevel: 0.1,
          cutoff: 2000
        });
      } else {
        // Mellow soft neutral two-note interval (G4 -> D4) for stalemate or draw.
        scheduleBellTone(ctx, now, 392.0, 0.36, 0.095, {
          wave: 'sine',
          attack: 0.018,
          overtoneRatio: 2,
          overtoneLevel: 0.12,
          cutoff: 1400
        });
        scheduleBellTone(ctx, now + 0.17, 293.66, 0.48, 0.09, {
          wave: 'triangle',
          attack: 0.022,
          overtoneRatio: 2,
          overtoneLevel: 0.08,
          cutoff: 1100
        });
      }
    });
  }

  function setMuted(flag) {
    muted = Boolean(flag);
    saveMuted(muted);
  }

  function isMuted() {
    return muted;
  }

  function toggleMute() {
    muted = !muted;
    saveMuted(muted);
    return muted;
  }

  window.ChessApp = window.ChessApp || {};
  window.ChessApp.Audio = {
    unlock: unlock,
    playMove: playMove,
    playCapture: playCapture,
    playCastle: playCastle,
    playCheck: playCheck,
    playPromote: playPromote,
    playGameOver: playGameOver,
    setMuted: setMuted,
    isMuted: isMuted,
    toggleMute: toggleMute
  };
})();
