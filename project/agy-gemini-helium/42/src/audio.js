// Procedural Web Audio API retro SFX synthesizer.
// Zero external audio assets; lazy-initialized and fully guarded against
// autoplay blocks or missing audio hardware in headless browsers.
G.Audio = (function () {
  let ctx = null;
  let masterGain = null;
  let compressor = null;
  let noiseBuffer = null;
  let muted = false;
  let stepFlip = false;

  const MASTER_LEVEL = 0.58;
  const MIN_GAIN = 0.0001;
  const MIN_FREQ = 20;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'closed') return null;
      return ctx;
    }
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;

      ctx = new AudioCtor();
      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(muted ? 0 : MASTER_LEVEL, ctx.currentTime);

      if (typeof ctx.createDynamicsCompressor === 'function') {
        compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-12, ctx.currentTime);
        compressor.knee.setValueAtTime(16, ctx.currentTime);
        compressor.ratio.setValueAtTime(6, ctx.currentTime);
        compressor.attack.setValueAtTime(0.003, ctx.currentTime);
        compressor.release.setValueAtTime(0.12, ctx.currentTime);
        masterGain.connect(compressor);
        compressor.connect(ctx.destination);
      } else {
        masterGain.connect(ctx.destination);
      }

      // Pre-build a 1-second mono white-noise buffer shared by all noise SFX.
      const sampleRate = ctx.sampleRate || 44100;
      const length = Math.max(1, Math.floor(sampleRate));
      noiseBuffer = ctx.createBuffer(1, length, sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      return ctx;
    } catch (_) {
      ctx = null;
      masterGain = null;
      compressor = null;
      noiseBuffer = null;
      return null;
    }
  }

  function unlock() {
    try {
      const c = ensureContext();
      if (c && c.state === 'suspended' && typeof c.resume === 'function') {
        const res = c.resume();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch (_) {}
  }

  function setMuted(val) {
    muted = Boolean(val);
    try {
      if (ctx && masterGain && ctx.state !== 'closed') {
        const now = ctx.currentTime;
        const target = muted ? 0 : MASTER_LEVEL;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(masterGain.gain.value, now);
        masterGain.gain.linearRampToValueAtTime(target, now + 0.015);
      }
    } catch (_) {}
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  function getPlayableContext() {
    if (muted) return null;
    const c = ensureContext();
    if (!c || !masterGain || c.state === 'closed') return null;
    if (c.state === 'suspended' && typeof c.resume === 'function') {
      try {
        const res = c.resume();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (_) {}
    }
    return c;
  }

  function jitter(amount) {
    return 1 + (Math.random() * 2 - 1) * amount;
  }

  function safePlay(fn) {
    try {
      const c = getPlayableContext();
      if (!c) return;
      fn(c, c.currentTime);
    } catch (_) {}
  }

  function scheduleEnvelope(gainNode, startTime, duration, peakGain, attack) {
    const a = Math.min(Math.max(attack, 0.001), duration * 0.45);
    const end = startTime + duration;
    const peak = Math.max(peakGain, MIN_GAIN * 2);
    gainNode.gain.setValueAtTime(MIN_GAIN, startTime);
    gainNode.gain.linearRampToValueAtTime(peak, startTime + a);
    gainNode.gain.exponentialRampToValueAtTime(MIN_GAIN, end);
  }

  function playNoiseBurst(c, startTime, duration, filterType, startFreq, endFreq, q, peakGain, attack = 0.002) {
    if (!noiseBuffer) return;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = c.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, startTime);
    filter.frequency.setValueAtTime(Math.max(MIN_FREQ, startFreq), startTime);
    if (endFreq && endFreq !== startFreq) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(MIN_FREQ, endFreq), startTime + duration);
    }

    const gain = c.createGain();
    scheduleEnvelope(gain, startTime, duration, peakGain, attack);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }

  function playTone(c, type, startTime, duration, startFreq, endFreq, peakGain, attack = 0.002, filterOpts = null) {
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(MIN_FREQ, startFreq), startTime);
    if (endFreq && endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(MIN_FREQ, endFreq), startTime + duration);
    }

    const gain = c.createGain();
    scheduleEnvelope(gain, startTime, duration, peakGain, attack);

    if (filterOpts) {
      const filter = c.createBiquadFilter();
      filter.type = filterOpts.type || 'lowpass';
      filter.Q.setValueAtTime(filterOpts.q != null ? filterOpts.q : 1.0, startTime);
      filter.frequency.setValueAtTime(Math.max(MIN_FREQ, filterOpts.startFreq), startTime);
      if (filterOpts.endFreq && filterOpts.endFreq !== filterOpts.startFreq) {
        filter.frequency.exponentialRampToValueAtTime(
          Math.max(MIN_FREQ, filterOpts.endFreq),
          startTime + duration
        );
      }
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  function playShot() {
    safePlay((c, t) => {
      const j = jitter(0.05);
      // Heavy white-noise blast through sweeping lowpass filter
      playNoiseBurst(c, t, 0.25, 'lowpass', 5200 * j, 280, 1.25, 0.68, 0.002);
      // Upper-mid muzzle crack
      playNoiseBurst(c, t, 0.07, 'bandpass', 1750 * j, 860, 0.9, 0.34, 0.001);
      // Punchy pitch-dropping triangle + sine sub-thump
      playTone(c, 'triangle', t, 0.18, 175 * j, 40, 0.62, 0.002);
      playTone(c, 'sine', t, 0.22, 98 * j, 30, 0.50, 0.002);
      // Tiny metallic pump/rack tail
      playNoiseBurst(c, t + 0.17, 0.04, 'bandpass', 2450, 1500, 2.8, 0.12, 0.002);
      playTone(c, 'square', t + 0.175, 0.032, 860, 480, 0.055, 0.002, {
        type: 'bandpass',
        startFreq: 1900,
        q: 1.8,
      });
      playNoiseBurst(c, t + 0.23, 0.045, 'bandpass', 1800, 1150, 2.5, 0.10, 0.002);
    });
  }

  function playEmpty() {
    safePlay((c, t) => {
      playNoiseBurst(c, t, 0.024, 'bandpass', 3300, 2100, 3.8, 0.28, 0.001);
      playTone(c, 'square', t, 0.022, 1380, 420, 0.13, 0.001, {
        type: 'highpass',
        startFreq: 900,
        q: 1.0,
      });
    });
  }

  function playEnemyHit() {
    safePlay((c, t) => {
      const j = jitter(0.08);
      // Crisp crunch burst
      playNoiseBurst(c, t, 0.065, 'bandpass', 1950 * j, 620, 1.4, 0.34, 0.001);
      // Impact blip
      playTone(c, 'square', t, 0.075, 450 * j, 130, 0.22, 0.002, {
        type: 'lowpass',
        startFreq: 2200,
        endFreq: 550,
        q: 1.2,
      });
      playTone(c, 'sine', t, 0.055, 190 * j, 68, 0.24, 0.001);
    });
  }

  function playEnemyDeath() {
    safePlay((c, t) => {
      const j = jitter(0.05);
      // Low descending sawtooth collapse
      playTone(c, 'sawtooth', t, 0.44, 235 * j, 36, 0.32, 0.004, {
        type: 'lowpass',
        startFreq: 1200,
        endFreq: 150,
        q: 2.4,
      });
      playTone(c, 'sawtooth', t + 0.015, 0.46, 118 * j, 26, 0.24, 0.006, {
        type: 'lowpass',
        startFreq: 680,
        endFreq: 95,
        q: 1.4,
      });
      // Crumbling noise burst
      playNoiseBurst(c, t, 0.38, 'lowpass', 1700 * j, 135, 1.1, 0.36, 0.004);
      // Final mechanical thud on the floor
      playTone(c, 'sine', t + 0.26, 0.14, 92, 30, 0.24, 0.003);
    });
  }

  function playEnemyAlert() {
    safePlay((c, t) => {
      const j = jitter(0.04);
      // Quick retro cyber-guard double-chirp
      playTone(c, 'square', t, 0.055, 520 * j, 790 * j, 0.18, 0.002, {
        type: 'bandpass',
        startFreq: 1300,
        endFreq: 1900,
        q: 1.6,
      });
      playTone(c, 'square', t + 0.075, 0.072, 670 * j, 1060 * j, 0.22, 0.002, {
        type: 'bandpass',
        startFreq: 1500,
        endFreq: 2300,
        q: 1.7,
      });
      playTone(c, 'sawtooth', t, 0.055, 260 * j, 395 * j, 0.07, 0.002, {
        type: 'lowpass',
        startFreq: 1200,
        q: 1.0,
      });
    });
  }

  function playEnemyAttack() {
    safePlay((c, t) => {
      const j = jitter(0.06);
      // Gritty plasma zap/shot
      playTone(c, 'sawtooth', t, 0.135, 980 * j, 165, 0.26, 0.002, {
        type: 'lowpass',
        startFreq: 3400,
        endFreq: 420,
        q: 3.2,
      });
      playTone(c, 'square', t, 0.10, 620 * j, 110, 0.14, 0.001, {
        type: 'lowpass',
        startFreq: 2200,
        endFreq: 360,
        q: 1.5,
      });
      playNoiseBurst(c, t, 0.09, 'bandpass', 2600 * j, 550, 1.8, 0.20, 0.001);
    });
  }

  function playPlayerHurt() {
    safePlay((c, t) => {
      // Low dull impact thud
      playTone(c, 'sine', t, 0.19, 138, 34, 0.56, 0.002);
      playNoiseBurst(c, t, 0.14, 'lowpass', 500, 110, 1.0, 0.34, 0.002);
      // Brief descending buzz
      playTone(c, 'sawtooth', t + 0.01, 0.165, 198, 70, 0.22, 0.004, {
        type: 'lowpass',
        startFreq: 980,
        endFreq: 230,
        q: 2.0,
      });
    });
  }

  function playPickupMedkit() {
    safePlay((c, t) => {
      // Warm ascending emerald triad (C5 - E5 - G5)
      const notes = [523.25, 659.25, 783.99];
      for (let i = 0; i < notes.length; i++) {
        const start = t + i * 0.072;
        const dur = i === notes.length - 1 ? 0.30 : 0.18;
        playTone(c, 'triangle', start, dur, notes[i], notes[i], 0.26, 0.006);
        playTone(c, 'sine', start, dur * 0.85, notes[i] * 2, notes[i] * 2, 0.08, 0.008);
      }
    });
  }

  function playPickupAmmo() {
    safePlay((c, t) => {
      // First crisp metallic clack (magazine seat)
      playNoiseBurst(c, t, 0.04, 'bandpass', 2250, 1350, 2.8, 0.28, 0.001);
      playTone(c, 'square', t, 0.032, 540, 310, 0.15, 0.001, {
        type: 'bandpass',
        startFreq: 1600,
        q: 2.2,
      });
      // Second crisp metallic clack (slide/chamber rack)
      playNoiseBurst(c, t + 0.088, 0.055, 'bandpass', 2950, 1600, 3.0, 0.32, 0.001);
      playTone(c, 'triangle', t + 0.088, 0.042, 860, 420, 0.18, 0.001);
      playTone(c, 'square', t + 0.092, 0.032, 1180, 620, 0.10, 0.001, {
        type: 'highpass',
        startFreq: 900,
        q: 1.0,
      });
    });
  }

  function playPickupTreasure() {
    safePlay((c, t) => {
      // Bright sparkling 4-note retro arpeggio (C5 - E5 - G5 - C6)
      const notes = [523.25, 659.25, 783.99, 1046.5];
      for (let i = 0; i < notes.length; i++) {
        const start = t + i * 0.062;
        const dur = i === notes.length - 1 ? 0.34 : 0.15;
        playTone(c, 'square', start, dur, notes[i], notes[i], 0.15, 0.003, {
          type: 'lowpass',
          startFreq: 3600,
          q: 0.9,
        });
        playTone(c, 'triangle', start, dur, notes[i], notes[i], 0.16, 0.003);
      }
      // Top sparkle overtone
      playTone(c, 'sine', t + 0.186, 0.30, 2093.0, 2093.0, 0.09, 0.006);
    });
  }

  function playStep() {
    safePlay((c, t) => {
      stepFlip = !stepFlip;
      const j = (stepFlip ? 1.05 : 0.95) * jitter(0.04);
      // Very quiet subtle low-passed footstep tap
      playNoiseBurst(c, t, 0.048, 'lowpass', 270 * j, 85, 0.8, 0.085, 0.003);
      playTone(c, 'sine', t, 0.042, 88 * j, 40, 0.075, 0.003);
    });
  }

  function playVictory() {
    safePlay((c, t) => {
      // Triumphant retro brassy fanfare: C -> F -> G -> high C resolve
      const chords = [
        { at: 0.0, dur: 0.145, freqs: [261.63, 329.63, 392.0], gain: 0.13 },
        { at: 0.15, dur: 0.145, freqs: [261.63, 349.23, 440.0], gain: 0.14 },
        { at: 0.30, dur: 0.165, freqs: [293.66, 392.0, 493.88], gain: 0.15 },
        { at: 0.47, dur: 0.82, freqs: [261.63, 329.63, 392.0, 523.25, 659.25], gain: 0.13 },
      ];
      for (let i = 0; i < chords.length; i++) {
        const ch = chords[i];
        const isFinal = i === chords.length - 1;
        for (let k = 0; k < ch.freqs.length; k++) {
          const f = ch.freqs[k];
          playTone(c, 'square', t + ch.at, ch.dur, f, f, ch.gain * 0.72, 0.01, {
            type: 'lowpass',
            startFreq: isFinal ? 2900 : 2200,
            endFreq: isFinal ? 1200 : 1400,
            q: 0.9,
          });
          playTone(c, 'triangle', t + ch.at, ch.dur, f, f, ch.gain * 0.78, 0.008);
        }
      }
      // Sparkling victory crown note
      playTone(c, 'sine', t + 0.49, 0.72, 1046.5, 1046.5, 0.11, 0.02);
    });
  }

  function playGameOver() {
    safePlay((c, t) => {
      // Ominous descending minor progression ending on low D minor
      const chords = [
        { at: 0.0, dur: 0.34, freqs: [146.83, 174.61, 220.0], drop: 0.985, cut: 1100 },
        { at: 0.30, dur: 0.34, freqs: [138.59, 164.81, 196.0], drop: 0.985, cut: 950 },
        { at: 0.60, dur: 0.36, freqs: [130.81, 155.56, 196.0], drop: 0.98, cut: 800 },
        { at: 0.92, dur: 1.0, freqs: [73.42, 110.0, 146.83, 174.61], drop: 0.96, cut: 650 },
      ];
      for (let i = 0; i < chords.length; i++) {
        const ch = chords[i];
        const isFinal = i === chords.length - 1;
        const gain = isFinal ? 0.14 : 0.115;
        for (let k = 0; k < ch.freqs.length; k++) {
          const f = ch.freqs[k];
          playTone(c, 'sawtooth', t + ch.at, ch.dur, f, f * ch.drop, gain, 0.022, {
            type: 'lowpass',
            startFreq: ch.cut,
            endFreq: isFinal ? 130 : 240,
            q: 1.4,
          });
          playTone(c, 'triangle', t + ch.at, ch.dur, f, f * ch.drop, gain * 0.72, 0.02);
        }
      }
      // Subtle dark low rumble under final chord
      playNoiseBurst(c, t + 0.92, 0.75, 'lowpass', 220, 65, 1.0, 0.12, 0.04);
    });
  }

  return {
    unlock,
    setMuted,
    toggleMute,
    isMuted,
    playShot,
    playEmpty,
    playEnemyHit,
    playEnemyDeath,
    playEnemyAlert,
    playEnemyAttack,
    playPlayerHurt,
    playPickupMedkit,
    playPickupAmmo,
    playPickupTreasure,
    playStep,
    playVictory,
    playGameOver,
  };
})();
