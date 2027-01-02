(function(MB) {
  'use strict';

  var ctx = null;
  var masterGain = null;
  var noiseBuffer = null;

  // Continuous pouring node bundle
  var activePour = null;

  // Background jazz loop state
  var bgmTimer = null;
  var bgmBus = null;
  var bgmChordIndex = 0;

  // Warm late-night Rhodes jazz progression: Dm9 -> G13 -> Cmaj9 -> A7b13
  var BGM_PROGRESSION = [
    {
      name: 'Dm9',
      bass: 73.42, // D2
      notes: [146.83, 174.61, 220.00, 261.63, 329.63] // D3, F3, A3, C4, E4
    },
    {
      name: 'G13',
      bass: 98.00, // G2
      notes: [174.61, 220.00, 246.94, 329.63] // F3, A3, B3, E4
    },
    {
      name: 'Cmaj9',
      bass: 65.41, // C2
      notes: [164.81, 196.00, 246.94, 293.66, 392.00] // E3, G3, B3, D4, G4
    },
    {
      name: 'A7b13',
      bass: 110.00, // A2
      notes: [196.00, 246.94, 277.18, 349.23] // G3, B3, C#4, F4
    }
  ];

  function clamp(val, min, max) {
    if (typeof val !== 'number' || isNaN(val)) {
      return min;
    }
    return val < min ? min : (val > max ? max : val);
  }

  function getAudioContextClass() {
    if (typeof window === 'undefined') {
      return null;
    }
    return window.AudioContext || window.webkitAudioContext || null;
  }

  function createNoiseBuffer(audioCtx) {
    var sampleRate = audioCtx.sampleRate || 44100;
    var length = Math.floor(sampleRate * 2.0);
    var buffer = audioCtx.createBuffer(1, length, sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function ensureContext() {
    if (ctx) {
      return ctx;
    }
    var AudioCtx = getAudioContextClass();
    if (!AudioCtx) {
      return null;
    }
    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = AudioAPI.muted ? 0 : 1;
      masterGain.connect(ctx.destination);
      noiseBuffer = createNoiseBuffer(ctx);
      return ctx;
    } catch (_) {
      ctx = null;
      masterGain = null;
      noiseBuffer = null;
      return null;
    }
  }

  function getReadyContext() {
    var audioCtx = ensureContext();
    if (!audioCtx || !masterGain) {
      return null;
    }
    if (audioCtx.state === 'suspended') {
      try {
        var resumePromise = audioCtx.resume();
        if (resumePromise && typeof resumePromise.catch === 'function') {
          resumePromise.catch(function() {});
        }
      } catch (_) {}
    }
    return audioCtx;
  }

  function safeDisconnect(node) {
    if (!node) {
      return;
    }
    try {
      node.disconnect();
    } catch (_) {}
  }

  function safeStop(node, when) {
    if (!node) {
      return;
    }
    try {
      if (typeof when === 'number') {
        node.stop(when);
      } else {
        node.stop();
      }
    } catch (_) {}
  }

  // Schedule a single warm Rhodes-like electric piano note
  function scheduleRhodesNote(audioCtx, dest, freq, startTime, duration, peakGain) {
    var oscMain = audioCtx.createOscillator();
    var oscBell = audioCtx.createOscillator();
    var noteGain = audioCtx.createGain();
    var bellGain = audioCtx.createGain();

    oscMain.type = 'sine';
    oscMain.frequency.setValueAtTime(freq, startTime);

    // Subtle warm 2nd harmonic / triangle shimmer detuned slightly
    oscBell.type = 'triangle';
    oscBell.frequency.setValueAtTime(freq * 2, startTime);
    oscBell.detune.setValueAtTime((Math.random() - 0.5) * 6, startTime);

    bellGain.gain.setValueAtTime(0.0001, startTime);
    bellGain.gain.linearRampToValueAtTime(0.22, startTime + 0.025);
    bellGain.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.min(duration * 0.55, 1.1));

    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.linearRampToValueAtTime(peakGain, startTime + 0.04);
    noteGain.gain.exponentialRampToValueAtTime(peakGain * 0.45, startTime + duration * 0.45);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    oscMain.connect(noteGain);
    oscBell.connect(bellGain);
    bellGain.connect(noteGain);
    noteGain.connect(dest);

    oscMain.start(startTime);
    oscBell.start(startTime);
    oscMain.stop(startTime + duration + 0.05);
    oscBell.stop(startTime + duration + 0.05);
  }

  function playBgmChord() {
    if (!AudioAPI.bgmEnabled || !bgmBus) {
      return;
    }
    var audioCtx = ensureContext();
    if (!audioCtx || audioCtx.state === 'suspended') {
      return;
    }
    try {
      var chord = BGM_PROGRESSION[bgmChordIndex % BGM_PROGRESSION.length];
      bgmChordIndex = (bgmChordIndex + 1) % BGM_PROGRESSION.length;

      var now = audioCtx.currentTime + 0.03;

      // Soft warm upright bass root note
      var bassOsc = audioCtx.createOscillator();
      var bassFilter = audioCtx.createBiquadFilter();
      var bassGain = audioCtx.createGain();

      bassOsc.type = 'triangle';
      bassOsc.frequency.setValueAtTime(chord.bass, now);
      bassFilter.type = 'lowpass';
      bassFilter.frequency.setValueAtTime(240, now);

      bassGain.gain.setValueAtTime(0.0001, now);
      bassGain.gain.linearRampToValueAtTime(0.38, now + 0.045);
      bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.25);

      bassOsc.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(bgmBus.filter);

      bassOsc.start(now);
      bassOsc.stop(now + 2.35);

      // Gently rolled electric piano chord voicing
      var perNoteGain = 0.24 / Math.max(1, chord.notes.length * 0.55);
      for (var i = 0; i < chord.notes.length; i++) {
        var stagger = i * 0.022;
        scheduleRhodesNote(
          audioCtx,
          bgmBus.filter,
          chord.notes[i],
          now + stagger,
          2.55,
          perNoteGain
        );
      }

      // Delicate mid-bar warm Rhodes comp echo on beat 3 (~1.2s in)
      var topNote = chord.notes[chord.notes.length - 1];
      var midNote = chord.notes[Math.max(0, chord.notes.length - 2)];
      scheduleRhodesNote(audioCtx, bgmBus.filter, midNote, now + 1.22, 1.05, perNoteGain * 0.42);
      scheduleRhodesNote(audioCtx, bgmBus.filter, topNote, now + 1.25, 1.05, perNoteGain * 0.36);
    } catch (_) {}
  }

  function startBgmLoop() {
    stopBgmLoop();
    var audioCtx = getReadyContext();
    if (!audioCtx || !masterGain) {
      return;
    }
    try {
      var filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1150, audioCtx.currentTime);
      filter.Q.setValueAtTime(0.7, audioCtx.currentTime);

      var gainNode = audioCtx.createGain();
      gainNode.gain.setValueAtTime(0.0001, audioCtx.currentTime);
      gainNode.gain.linearRampToValueAtTime(0.042, audioCtx.currentTime + 0.45);

      filter.connect(gainNode);
      gainNode.connect(masterGain);

      var currentBus = { filter: filter, gain: gainNode };
      bgmBus = currentBus;
      var playedFirst = false;
      if (audioCtx.state === 'running') {
        playedFirst = true;
        playBgmChord();
      } else if (typeof audioCtx.resume === 'function') {
        try {
          var p = audioCtx.resume();
          if (p && typeof p.then === 'function') {
            p.then(function() {
              if (!playedFirst && AudioAPI.bgmEnabled && bgmBus === currentBus) {
                playedFirst = true;
                playBgmChord();
              }
            }).catch(function() {});
          }
        } catch (_) {}
      }
      bgmTimer = setInterval(function() {
        playedFirst = true;
        playBgmChord();
      }, 2400);
    } catch (_) {
      stopBgmLoop();
    }
  }

  function stopBgmLoop() {
    if (bgmTimer !== null) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
    if (bgmBus && ctx) {
      var oldBus = bgmBus;
      bgmBus = null;
      try {
        var now = ctx.currentTime;
        oldBus.gain.gain.cancelScheduledValues(now);
        oldBus.gain.gain.setValueAtTime(Math.max(0.0001, oldBus.gain.gain.value), now);
        oldBus.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
        setTimeout(function() {
          safeDisconnect(oldBus.filter);
          safeDisconnect(oldBus.gain);
        }, 320);
      } catch (_) {
        safeDisconnect(oldBus.filter);
        safeDisconnect(oldBus.gain);
      }
    } else {
      bgmBus = null;
    }
  }

  function computePourFreq(fillRatio) {
    var r = clamp(fillRatio, 0, 1);
    // Rising glass air-column resonance from ~310Hz (empty) to ~1380Hz (full)
    return 310 + Math.pow(r, 1.15) * 1070;
  }

  function computePourLowFreq(fillRatio) {
    var r = clamp(fillRatio, 0, 1);
    return 170 + r * 310;
  }

  function playGlassyPing(audioCtx, startTime, baseFreq, gainAmount, decaySec) {
    var osc1 = audioCtx.createOscillator();
    var osc2 = audioCtx.createOscillator();
    var osc3 = audioCtx.createOscillator();
    var env = audioCtx.createGain();
    var hiEnv = audioCtx.createGain();

    osc1.type = 'sine';
    osc2.type = 'sine';
    osc3.type = 'sine';

    osc1.frequency.setValueAtTime(baseFreq, startTime);
    osc2.frequency.setValueAtTime(baseFreq * 1.032, startTime);
    osc3.frequency.setValueAtTime(baseFreq * 2.14, startTime);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(gainAmount, startTime + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + decaySec);

    hiEnv.gain.setValueAtTime(0.0001, startTime);
    hiEnv.gain.linearRampToValueAtTime(gainAmount * 0.35, startTime + 0.002);
    hiEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + decaySec * 0.42);

    osc1.connect(env);
    osc2.connect(env);
    osc3.connect(hiEnv);
    hiEnv.connect(masterGain);
    env.connect(masterGain);

    osc1.start(startTime);
    osc2.start(startTime);
    osc3.start(startTime);
    osc1.stop(startTime + decaySec + 0.02);
    osc2.stop(startTime + decaySec + 0.02);
    osc3.stop(startTime + decaySec + 0.02);
  }

  function playFilteredNoiseBurst(audioCtx, startTime, duration, filterType, freqStart, freqEnd, q, peakGain) {
    if (!noiseBuffer) {
      return;
    }
    var src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;

    var filter = audioCtx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, startTime);
    filter.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);
    }

    var env = audioCtx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.015, duration * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(masterGain);

    var offset = Math.random() * 1.2;
    src.start(startTime, offset);
    src.stop(startTime + duration + 0.02);
  }

  function playBrassWahNote(audioCtx, startTime, freqStart, freqEnd, duration, peakGain) {
    var osc1 = audioCtx.createOscillator();
    var osc2 = audioCtx.createOscillator();
    var filter = audioCtx.createBiquadFilter();
    var env = audioCtx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freqStart, startTime);
    osc2.frequency.setValueAtTime(freqStart * 0.5, startTime);

    if (freqEnd !== freqStart) {
      osc1.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);
      osc2.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd * 0.5), startTime + duration);
    }

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(3.2, startTime);
    filter.frequency.setValueAtTime(420, startTime);
    filter.frequency.exponentialRampToValueAtTime(1250, startTime + duration * 0.24);
    filter.frequency.exponentialRampToValueAtTime(360, startTime + duration);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.03);
    env.gain.setValueAtTime(peakGain * 0.85, startTime + duration * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(env);
    env.connect(masterGain);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.03);
    osc2.stop(startTime + duration + 0.03);
  }

  // =========================================================================
  // PUBLIC API (MB.Audio)
  // =========================================================================
  var AudioAPI = {
    muted: false,
    bgmEnabled: false,

    unlock: function() {
      var audioCtx = getReadyContext();
      if (audioCtx && AudioAPI.bgmEnabled && !bgmBus) {
        startBgmLoop();
      }
      return !!audioCtx;
    },

    setMuted: function(flag) {
      AudioAPI.muted = !!flag;
      if (ctx && masterGain) {
        try {
          var now = ctx.currentTime;
          masterGain.gain.cancelScheduledValues(now);
          masterGain.gain.setTargetAtTime(AudioAPI.muted ? 0 : 1, now, 0.02);
        } catch (_) {
          try {
            masterGain.gain.value = AudioAPI.muted ? 0 : 1;
          } catch (__) {}
        }
      }
      return AudioAPI.muted;
    },

    toggleMute: function() {
      return AudioAPI.setMuted(!AudioAPI.muted);
    },

    setBgm: function(flag) {
      AudioAPI.bgmEnabled = !!flag;
      if (AudioAPI.bgmEnabled) {
        startBgmLoop();
      } else {
        stopBgmLoop();
      }
      return AudioAPI.bgmEnabled;
    },

    toggleBgm: function() {
      return AudioAPI.setBgm(!AudioAPI.bgmEnabled);
    },

    startPour: function(fillRatio, isCarbonated) {
      // Cleanly fade out any lingering pour before starting a fresh one
      if (activePour) {
        AudioAPI.stopPour();
      }
      var audioCtx = getReadyContext();
      if (!audioCtx || !masterGain || !noiseBuffer) {
        return;
      }
      try {
        var now = audioCtx.currentTime;
        var ratio = clamp(typeof fillRatio === 'number' ? fillRatio : 0, 0, 1);

        var noiseSrc = audioCtx.createBufferSource();
        noiseSrc.buffer = noiseBuffer;
        noiseSrc.loop = true;

        var bandpass = audioCtx.createBiquadFilter();
        bandpass.type = 'bandpass';
        bandpass.Q.setValueAtTime(4.0, now);
        bandpass.frequency.setValueAtTime(computePourFreq(ratio), now);

        var lowBody = audioCtx.createBiquadFilter();
        lowBody.type = 'bandpass';
        lowBody.Q.setValueAtTime(2.0, now);
        lowBody.frequency.setValueAtTime(computePourLowFreq(ratio), now);

        // Gentle liquid-stream modulation LFO for realistic glug/shimmer
        var lfo = audioCtx.createOscillator();
        var lfoGain = audioCtx.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(10.5, now);
        lfoGain.gain.setValueAtTime(48, now);
        lfo.connect(lfoGain);
        lfoGain.connect(bandpass.frequency);

        var bodyGain = audioCtx.createGain();
        bodyGain.gain.setValueAtTime(0.55, now);

        var pourGain = audioCtx.createGain();
        pourGain.gain.setValueAtTime(0.0001, now);
        pourGain.gain.linearRampToValueAtTime(0.15, now + 0.065);

        noiseSrc.connect(bandpass);
        noiseSrc.connect(lowBody);
        bandpass.connect(pourGain);
        lowBody.connect(bodyGain);
        bodyGain.connect(pourGain);
        pourGain.connect(masterGain);

        var fizzFilter = null;
        var fizzGain = null;
        if (isCarbonated) {
          fizzFilter = audioCtx.createBiquadFilter();
          fizzFilter.type = 'highpass';
          fizzFilter.frequency.setValueAtTime(4600, now);
          fizzFilter.Q.setValueAtTime(0.7, now);

          fizzGain = audioCtx.createGain();
          fizzGain.gain.setValueAtTime(0.0001, now);
          fizzGain.gain.linearRampToValueAtTime(0.042, now + 0.09);

          noiseSrc.connect(fizzFilter);
          fizzFilter.connect(fizzGain);
          fizzGain.connect(masterGain);
        }

        noiseSrc.start(now, Math.random() * 1.4);
        lfo.start(now);

        activePour = {
          noiseSrc: noiseSrc,
          lfo: lfo,
          lfoGain: lfoGain,
          bandpass: bandpass,
          lowBody: lowBody,
          bodyGain: bodyGain,
          pourGain: pourGain,
          fizzFilter: fizzFilter,
          fizzGain: fizzGain,
          isCarbonated: !!isCarbonated
        };
      } catch (_) {
        activePour = null;
      }
    },

    updatePour: function(fillRatio) {
      if (!activePour || !ctx) {
        return;
      }
      try {
        var now = ctx.currentTime;
        var ratio = clamp(fillRatio, 0, 1);
        activePour.bandpass.frequency.setTargetAtTime(computePourFreq(ratio), now, 0.035);
        activePour.lowBody.frequency.setTargetAtTime(computePourLowFreq(ratio), now, 0.04);
        if (activePour.fizzFilter && activePour.fizzGain) {
          activePour.fizzFilter.frequency.setTargetAtTime(4400 + ratio * 1600, now, 0.05);
          activePour.fizzGain.gain.setTargetAtTime(0.036 + ratio * 0.022, now, 0.06);
        }
      } catch (_) {}
    },

    stopPour: function() {
      if (!activePour) {
        return;
      }
      var bundle = activePour;
      activePour = null;

      if (!ctx) {
        return;
      }
      try {
        var now = ctx.currentTime;
        var fadeTime = 0.07;

        bundle.pourGain.gain.cancelScheduledValues(now);
        bundle.pourGain.gain.setValueAtTime(Math.max(0.0001, bundle.pourGain.gain.value), now);
        bundle.pourGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeTime);

        if (bundle.fizzGain) {
          bundle.fizzGain.gain.cancelScheduledValues(now);
          bundle.fizzGain.gain.setValueAtTime(Math.max(0.0001, bundle.fizzGain.gain.value), now);
          bundle.fizzGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeTime);
        }

        safeStop(bundle.noiseSrc, now + fadeTime + 0.02);
        safeStop(bundle.lfo, now + fadeTime + 0.02);

        setTimeout(function() {
          safeDisconnect(bundle.noiseSrc);
          safeDisconnect(bundle.lfo);
          safeDisconnect(bundle.lfoGain);
          safeDisconnect(bundle.bandpass);
          safeDisconnect(bundle.lowBody);
          safeDisconnect(bundle.bodyGain);
          safeDisconnect(bundle.pourGain);
          safeDisconnect(bundle.fizzFilter);
          safeDisconnect(bundle.fizzGain);
        }, 140);
      } catch (_) {
        safeStop(bundle.noiseSrc);
        safeStop(bundle.lfo);
        safeDisconnect(bundle.pourGain);
        safeDisconnect(bundle.fizzGain);
      }
    },

    playIceClink: function(intensity) {
      var audioCtx = getReadyContext();
      if (!audioCtx || !masterGain) {
        return;
      }
      try {
        var amp = clamp(typeof intensity === 'number' ? intensity : 0.7, 0.15, 1.2);
        var now = audioCtx.currentTime;
        var pitchJitter = 0.94 + Math.random() * 0.14;
        var baseFreq = 2460 * pitchJitter;

        playGlassyPing(audioCtx, now, baseFreq, 0.095 * amp, 0.14);

        // Soft secondary rattle micro-clink ~42ms later for realistic ice-on-ice bounce
        if (amp > 0.35) {
          playGlassyPing(audioCtx, now + 0.042, baseFreq * 1.13, 0.045 * amp, 0.10);
        }
      } catch (_) {}
    },

    playStir: function() {
      var audioCtx = getReadyContext();
      if (!audioCtx || !masterGain) {
        return;
      }
      try {
        var now = audioCtx.currentTime;
        // 8 rhythmic metallic barspoon ticks + light swirling ice clinks over ~1.4s
        var strokes = [0.00, 0.17, 0.35, 0.53, 0.72, 0.90, 1.09, 1.27];
        for (var i = 0; i < strokes.length; i++) {
          var t = now + strokes[i];
          var spoonFreq = (i % 2 === 0 ? 1960 : 2240) * (0.97 + Math.random() * 0.06);
          playGlassyPing(audioCtx, t, spoonFreq, 0.045, 0.085);

          // Soft liquid orbital swirl
          playFilteredNoiseBurst(audioCtx, t + 0.02, 0.13, 'bandpass', 520, 780, 2.2, 0.025);

          // Periodic delicate ice-against-glass clink
          if (i % 2 === 1) {
            playGlassyPing(audioCtx, t + 0.065, 2720 * (0.95 + Math.random() * 0.1), 0.036, 0.11);
          }
        }
      } catch (_) {}
    },

    playShake: function() {
      var audioCtx = getReadyContext();
      if (!audioCtx || !masterGain) {
        return;
      }
      try {
        var now = audioCtx.currentTime;
        // Energetic 6-beat ice-in-metal-shaker rhythm over ~1.5s
        var beats = [
          { t: 0.00, amp: 0.92, hi: 3400 },
          { t: 0.24, amp: 0.78, hi: 4100 },
          { t: 0.48, amp: 1.00, hi: 3600 },
          { t: 0.72, amp: 0.82, hi: 4300 },
          { t: 0.96, amp: 1.00, hi: 3750 },
          { t: 1.22, amp: 0.95, hi: 4400 }
        ];

        for (var i = 0; i < beats.length; i++) {
          var b = beats[i];
          var t = now + b.t;

          // Crisp ice-shaker noise burst
          playFilteredNoiseBurst(audioCtx, t, 0.115, 'bandpass', b.hi * 0.75, b.hi * 1.2, 1.8, 0.14 * b.amp);
          // High metallic tin spray
          playFilteredNoiseBurst(audioCtx, t + 0.015, 0.08, 'highpass', 5200, 6500, 0.8, 0.055 * b.amp);
          // Crisp ice-on-tin metallic transient
          playGlassyPing(audioCtx, t + 0.01, b.hi * 0.95, 0.038 * b.amp, 0.055);
          playGlassyPing(audioCtx, t + 0.055, b.hi * 1.18, 0.025 * b.amp, 0.045);
        }
      } catch (_) {}
    },

    playGarnish: function() {
      var audioCtx = getReadyContext();
      if (!audioCtx || !masterGain) {
        return;
      }
      try {
        var now = audioCtx.currentTime;
        // Delicate citrus oil mist spritz
        playFilteredNoiseBurst(audioCtx, now, 0.075, 'highpass', 5200, 7400, 0.9, 0.055);

        // Soft sparkling double-bell plink (C6 -> G6)
        var notes = [1046.5, 1567.98];
        for (var i = 0; i < notes.length; i++) {
          var t = now + 0.025 + i * 0.055;
          var osc = audioCtx.createOscillator();
          var env = audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(notes[i], t);

          env.gain.setValueAtTime(0.0001, t);
          env.gain.linearRampToValueAtTime(0.07 - i * 0.015, t + 0.008);
          env.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);

          osc.connect(env);
          env.connect(masterGain);
          osc.start(t);
          osc.stop(t + 0.30);
        }
      } catch (_) {}
    },

    playOverflow: function() {
      var audioCtx = getReadyContext();
      if (!audioCtx || !masterGain) {
        return;
      }
      try {
        var now = audioCtx.currentTime;

        // Soft liquid splash thud
        var thudOsc = audioCtx.createOscillator();
        var thudEnv = audioCtx.createGain();
        thudOsc.type = 'sine';
        thudOsc.frequency.setValueAtTime(175, now);
        thudOsc.frequency.exponentialRampToValueAtTime(58, now + 0.16);
        thudEnv.gain.setValueAtTime(0.0001, now);
        thudEnv.gain.linearRampToValueAtTime(0.14, now + 0.012);
        thudEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        thudOsc.connect(thudEnv);
        thudEnv.connect(masterGain);
        thudOsc.start(now);
        thudOsc.stop(now + 0.20);

        playFilteredNoiseBurst(audioCtx, now, 0.16, 'lowpass', 1400, 420, 1.2, 0.11);

        // Subtle descending muted brass warning pair (Eb4 -> C4)
        playBrassWahNote(audioCtx, now + 0.06, 311.13, 293.66, 0.18, 0.055);
        playBrassWahNote(audioCtx, now + 0.23, 261.63, 240.00, 0.28, 0.06);
      } catch (_) {}
    },

    playServeBell: function() {
      var audioCtx = getReadyContext();
      if (!audioCtx || !masterGain) {
        return;
      }
      try {
        var now = audioCtx.currentTime;
        // Warm vintage brass counter service bell partials
        var base = 1174.66; // D6
        var partials = [
          { ratio: 1.00, gain: 0.11, decay: 1.15 },
          { ratio: 2.003, gain: 0.055, decay: 0.72 },
          { ratio: 2.76, gain: 0.032, decay: 0.42 },
          { ratio: 4.07, gain: 0.018, decay: 0.22 }
        ];

        for (var i = 0; i < partials.length; i++) {
          var p = partials[i];
          var osc = audioCtx.createOscillator();
          var env = audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(base * p.ratio, now);

          env.gain.setValueAtTime(0.0001, now);
          env.gain.linearRampToValueAtTime(p.gain, now + 0.004);
          env.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);

          osc.connect(env);
          env.connect(masterGain);
          osc.start(now);
          osc.stop(now + p.decay + 0.04);
        }
      } catch (_) {}
    },

    playResult: function(grade) {
      var audioCtx = getReadyContext();
      if (!audioCtx || !masterGain) {
        return;
      }
      try {
        var g = String(grade || 'B').toUpperCase();
        var now = audioCtx.currentTime;

        if (g === 'S' || g === 'A') {
          // Ascending warm jazzy Cmaj9 / Cmaj13 vibraphone-Rhodes arpeggio
          var filter = audioCtx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(2400, now);
          filter.connect(masterGain);

          var notes = g === 'S'
            ? [261.63, 329.63, 392.00, 493.88, 587.33, 783.99] // C4 E4 G4 B4 D5 G5
            : [261.63, 329.63, 392.00, 493.88, 587.33];        // C4 E4 G4 B4 D5

          for (var i = 0; i < notes.length; i++) {
            var isLast = i === notes.length - 1;
            scheduleRhodesNote(
              audioCtx,
              filter,
              notes[i],
              now + i * 0.075,
              isLast ? 1.35 : 0.75,
              isLast ? 0.11 : 0.085
            );
          }

          if (g === 'S') {
            // Subtle celebratory shimmer bell on S-rank finish
            playGlassyPing(audioCtx, now + notes.length * 0.075, 1567.98, 0.048, 0.45);
          }
        } else if (g === 'B') {
          // Pleasant warm jazz triad chime (G4 -> B4 -> D5)
          var bFilter = audioCtx.createBiquadFilter();
          bFilter.type = 'lowpass';
          bFilter.frequency.setValueAtTime(1900, now);
          bFilter.connect(masterGain);

          var bNotes = [392.00, 493.88, 587.33];
          for (var j = 0; j < bNotes.length; j++) {
            scheduleRhodesNote(audioCtx, bFilter, bNotes[j], now + j * 0.10, 0.72, 0.08);
          }
        } else if (g === 'C') {
          // Comical descending wah-wah trombone pair
          playBrassWahNote(audioCtx, now, 293.66, 277.18, 0.24, 0.075);         // D4 -> C#4
          playBrassWahNote(audioCtx, now + 0.26, 261.63, 233.08, 0.48, 0.08);   // C4 -> Bb3
        } else {
          // Classic comical descending sad trombone (D4 -> C#4 -> C4 -> B3 slide down)
          playBrassWahNote(audioCtx, now, 293.66, 289.00, 0.20, 0.075);
          playBrassWahNote(audioCtx, now + 0.22, 277.18, 273.00, 0.20, 0.075);
          playBrassWahNote(audioCtx, now + 0.44, 261.63, 257.00, 0.20, 0.075);
          playBrassWahNote(audioCtx, now + 0.66, 246.94, 212.00, 0.58, 0.085);
        }
      } catch (_) {}
    },

    playPageFlip: function() {
      var audioCtx = getReadyContext();
      if (!audioCtx || !masterGain || !noiseBuffer) {
        return;
      }
      try {
        var now = audioCtx.currentTime;
        var src = audioCtx.createBufferSource();
        src.buffer = noiseBuffer;
        src.loop = true;

        var filter = audioCtx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.setValueAtTime(1.4, now);
        filter.frequency.setValueAtTime(1100, now);
        filter.frequency.exponentialRampToValueAtTime(3200, now + 0.08);
        filter.frequency.exponentialRampToValueAtTime(850, now + 0.17);

        var env = audioCtx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.068, now + 0.045);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.175);

        src.connect(filter);
        filter.connect(env);
        env.connect(masterGain);

        src.start(now, Math.random() * 1.3);
        src.stop(now + 0.19);
      } catch (_) {}
    },

    playClick: function() {
      var audioCtx = getReadyContext();
      if (!audioCtx || !masterGain) {
        return;
      }
      try {
        var now = audioCtx.currentTime;
        // Subtle warm wooden/brass UI tap
        var osc = audioCtx.createOscillator();
        var env = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(460, now);
        osc.frequency.exponentialRampToValueAtTime(175, now + 0.032);

        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.07, now + 0.003);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);

        osc.connect(env);
        env.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.045);

        // Micro brass transient
        playFilteredNoiseBurst(audioCtx, now, 0.014, 'bandpass', 2400, 1800, 2.5, 0.025);
      } catch (_) {}
    },

    handleEngineSound: function(event, payload) {
      var p = payload || {};
      switch (event) {
        case 'ice_clink':
          AudioAPI.playIceClink(typeof p.intensity === 'number' ? p.intensity : 0.7);
          break;
        case 'overflow':
          AudioAPI.playOverflow();
          break;
        case 'stir':
          AudioAPI.playStir();
          break;
        case 'shake':
          AudioAPI.playShake();
          break;
        case 'garnish':
          AudioAPI.playGarnish();
          break;
        case 'pour_start':
          AudioAPI.startPour(
            typeof p.fillRatio === 'number' ? p.fillRatio : 0,
            !!p.isCarbonated
          );
          break;
        case 'pour_update':
          AudioAPI.updatePour(typeof p.fillRatio === 'number' ? p.fillRatio : 0);
          break;
        case 'pour_stop':
          AudioAPI.stopPour();
          break;
        case 'serve':
          AudioAPI.playServeBell();
          break;
        case 'page_flip':
          AudioAPI.playPageFlip();
          break;
        case 'click':
          AudioAPI.playClick();
          break;
        default:
          break;
      }
    }
  };

  MB.Audio = AudioAPI;
})(window.MB = window.MB || {});
