(function (global) {
  'use strict';

  const Suika = (global.Suika = global.Suika || {});

  const MASTER_GAIN = 0.85;
  const IMPACT_THROTTLE_MS = 70;
  const IMPACT_MIN_SPEED = 15;

  function noop() {}

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function roundTo(val, decimals) {
    const factor = Math.pow(10, decimals);
    return Math.round(val * factor) / factor;
  }

  function nowMillis() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function getMaxFruitLevel() {
    if (Suika.FRUITS && Suika.FRUITS.length > 0) {
      return Suika.FRUITS.length - 1;
    }
    return 10;
  }

  function getMuteStorageKey() {
    if (Suika.CONFIG && Suika.CONFIG.STORAGE_KEY_MUTED) {
      return Suika.CONFIG.STORAGE_KEY_MUTED;
    }
    return 'suika_merge_muted_v1';
  }

  /**
   * Pure deterministic pitch & acoustic profile for fruit merge bubble pops.
   *
   * - As `level` increases from 0 (Lv 1 Grape) to 10 (Lv 11 Ultimate Watermelon),
   *   `baseFreq` strictly decreases (~520Hz -> ~150Hz) so larger fruits produce a
   *   progressively deeper, richer, and warmer bubble "啵!" sound.
   * - `duration` and `warmthGain` increase steadily with fruit size.
   * - `combo > 1` applies a pleasant, saturating musical upward pitch lift.
   *
   * @param {number} level Fruit level index (0..10)
   * @param {number} [combo=1] Current merge combo count (>= 1)
   * @returns {{ baseFreq: number, popPeakFreq: number, harmonicFreq: number, duration: number, warmthGain: number }}
   */
  function getMergePitchProfile(level, combo) {
    const maxLevel = getMaxFruitLevel();
    const lvl = clamp(Number.isFinite(level) ? level : 0, 0, maxLevel);
    const t = maxLevel > 0 ? lvl / maxLevel : 0;

    const c = Math.max(1, Number.isFinite(combo) ? combo : 1);
    // Smooth musical upward lift (strictly increasing with combo, gently capped < +8 semitones)
    const comboSemitones = 8 * (1 - Math.exp(-0.22 * (c - 1)));
    const comboMultiplier = Math.pow(2, comboSemitones / 12);

    // Exponential frequency descent matching geometric fruit radius growth: 520Hz -> 150Hz
    const rawBaseFreq = 520 * Math.pow(150 / 520, t);
    const baseFreq = roundTo(rawBaseFreq * comboMultiplier, 2);

    // Upward bubble snap sweep peak ratio (brisk chirp on small fruits, fuller swell on large)
    const popRatio = 1.62 - 0.14 * t;
    const popPeakFreq = roundTo(baseFreq * popRatio, 2);

    // Crisp bell-like overtone keeps even deep watermelon merges clear and sparkling
    const harmonicRatio = 2.4 + 1.1 * t;
    const harmonicFreq = roundTo(baseFreq * harmonicRatio, 2);

    // Duration and warm low-end fullness grow smoothly with level
    const comboDurationBoost = Math.min(c - 1, 5) * 0.008;
    const duration = roundTo(0.13 + 0.14 * t + comboDurationBoost, 3);
    const warmthGain = roundTo(0.12 + 0.28 * Math.pow(t, 1.15), 3);

    return {
      baseFreq,
      popPeakFreq,
      harmonicFreq,
      duration,
      warmthGain,
    };
  }

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.busGain = null;
      this.compressor = null;
      this.masterGain = null;
      this._noiseBuffer = null;
      this._unlocked = false;
      this._lastImpactMs = -Infinity;

      this.muted = this._loadMuted();

      // Automated testing telemetry (updated on every active non-muted playback call)
      this.cueCount = 0;
      this.lastCue = null;
    }

    static getMergePitchProfile(level, combo) {
      return getMergePitchProfile(level, combo);
    }

    getMergePitchProfile(level, combo) {
      return getMergePitchProfile(level, combo);
    }

    _loadMuted() {
      try {
        const storage = global.localStorage;
        if (!storage) return false;
        const raw = storage.getItem(getMuteStorageKey());
        return raw === '1' || raw === 'true';
      } catch (_) {
        return false;
      }
    }

    _saveMuted(muted) {
      try {
        const storage = global.localStorage;
        if (!storage) return;
        storage.setItem(getMuteStorageKey(), muted ? '1' : '0');
      } catch (_) {
        // Ignore storage restrictions (e.g., private mode / sandboxed iframes)
      }
    }

    isMuted() {
      return Boolean(this.muted);
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      this._saveMuted(this.muted);
      this._applyMasterGain();
      return this.muted;
    }

    toggleMute() {
      return this.setMuted(!this.muted);
    }

    _applyMasterGain() {
      if (!this.ctx || !this.masterGain) return;
      try {
        const now = this.ctx.currentTime;
        const target = this.muted ? 0 : MASTER_GAIN;
        const gainParam = this.masterGain.gain;
        if (typeof gainParam.cancelScheduledValues === 'function') {
          gainParam.cancelScheduledValues(now);
        }
        if (typeof gainParam.setTargetAtTime === 'function') {
          gainParam.setTargetAtTime(target, now, 0.012);
        } else {
          gainParam.setValueAtTime(target, now);
        }
      } catch (_) {
        // Never throw from audio control
      }
    }

    _ensureContext() {
      if (this.ctx) return this.ctx;
      try {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;

        const ctx = new AudioCtx();
        const busGain = ctx.createGain();
        busGain.gain.value = 0.92;

        const masterGain = ctx.createGain();
        masterGain.gain.value = this.muted ? 0 : MASTER_GAIN;

        let compressor = null;
        if (typeof ctx.createDynamicsCompressor === 'function') {
          compressor = ctx.createDynamicsCompressor();
          compressor.threshold.value = -14;
          compressor.knee.value = 18;
          compressor.ratio.value = 6;
          compressor.attack.value = 0.003;
          compressor.release.value = 0.14;

          busGain.connect(compressor);
          compressor.connect(masterGain);
        } else {
          busGain.connect(masterGain);
        }

        masterGain.connect(ctx.destination);

        this.ctx = ctx;
        this.busGain = busGain;
        this.compressor = compressor;
        this.masterGain = masterGain;
        return this.ctx;
      } catch (_) {
        return null;
      }
    }

    _getNoiseBuffer(ctx) {
      if (this._noiseBuffer) return this._noiseBuffer;
      try {
        const sampleRate = ctx.sampleRate || 44100;
        const length = Math.max(1, Math.floor(sampleRate * 0.12));
        const buffer = ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        // Deterministic-feeling soft white noise for bubble pop transients
        let seed = 0x51a7c3d1;
        for (let i = 0; i < length; i++) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          data[i] = (seed / 0xffffffff) * 2 - 1;
        }
        this._noiseBuffer = buffer;
        return buffer;
      } catch (_) {
        return null;
      }
    }

    _safeFreq(ctx, freq) {
      const nyquist = (ctx && ctx.sampleRate ? ctx.sampleRate : 44100) * 0.45;
      return clamp(Number.isFinite(freq) ? freq : 440, 24, Math.max(200, nyquist));
    }

    _resumeIfNeeded(ctx) {
      if (!ctx) return;
      try {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          const p = ctx.resume();
          if (p && typeof p.catch === 'function') {
            p.catch(noop);
          }
        }
      } catch (_) {
        // Ignore autoplay policy rejections
      }
    }

    /**
     * Safely initializes and unlocks the lazy AudioContext on user gesture.
     * Never throws if Web Audio API is blocked, suspended, or unavailable.
     */
    unlock() {
      try {
        const ctx = this._ensureContext();
        if (!ctx) return false;

        this._resumeIfNeeded(ctx);

        if (!this._unlocked) {
          this._unlocked = true;
          try {
            const silentBuffer = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
            const src = ctx.createBufferSource();
            src.buffer = silentBuffer;
            src.connect(ctx.destination);
            src.start(0);
          } catch (_) {
            // Silent unlock buffer is best-effort
          }
        }

        return true;
      } catch (_) {
        return false;
      }
    }

    _recordCue(type, details) {
      this.cueCount += 1;
      this.lastCue = Object.assign({ type, timestamp: Date.now() }, details || {});
    }

    _prepareContextForCue() {
      const ctx = this._ensureContext();
      if (!ctx || !this.busGain) return null;
      this._resumeIfNeeded(ctx);
      return ctx;
    }

    /**
     * Helper to schedule a short filtered white-noise transient (bubble snap / sparkle click).
     */
    _playFilteredNoisePop(ctx, startTime, centerFreq, q, duration, peakGain) {
      const buffer = this._getNoiseBuffer(ctx);
      if (!buffer) return;

      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(this._safeFreq(ctx, centerFreq), startTime);
      filter.Q.setValueAtTime(q, startTime);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(Math.max(0.0002, peakGain), startTime + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
      env.gain.linearRampToValueAtTime(0, startTime + duration + 0.004);

      src.connect(filter);
      filter.connect(env);
      env.connect(this.busGain);

      src.onended = () => {
        try {
          src.disconnect();
          filter.disconnect();
          env.disconnect();
        } catch (_) {}
      };

      src.start(startTime);
      src.stop(startTime + duration + 0.01);
    }

    /**
     * Helper to schedule a clean pitched bell/sparkle tone.
     */
    _playBellNote(ctx, startTime, freq, duration, peakGain, harmonicGain) {
      const f = this._safeFreq(ctx, freq);
      const safeDur = Math.max(0.03, duration);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, startTime);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(Math.max(0.0002, peakGain), startTime + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + safeDur);
      env.gain.linearRampToValueAtTime(0, startTime + safeDur + 0.005);

      osc.connect(env);
      env.connect(this.busGain);

      osc.onended = () => {
        try {
          osc.disconnect();
          env.disconnect();
        } catch (_) {}
      };

      osc.start(startTime);
      osc.stop(startTime + safeDur + 0.012);

      if (harmonicGain && harmonicGain > 0) {
        const overtone = ctx.createOscillator();
        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(this._safeFreq(ctx, f * 2), startTime);

        const hEnv = ctx.createGain();
        const hDur = Math.max(0.025, safeDur * 0.55);
        hEnv.gain.setValueAtTime(0.0001, startTime);
        hEnv.gain.linearRampToValueAtTime(harmonicGain, startTime + 0.004);
        hEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + hDur);
        hEnv.gain.linearRampToValueAtTime(0, startTime + hDur + 0.004);

        overtone.connect(hEnv);
        hEnv.connect(this.busGain);

        overtone.onended = () => {
          try {
            overtone.disconnect();
            hEnv.disconnect();
          } catch (_) {}
        };

        overtone.start(startTime);
        overtone.stop(startTime + hDur + 0.01);
      }
    }

    /**
     * Layered crisp-yet-warm bubble "啵!" merge sound.
     *
     * a) Resonant sine/triangle body doing a quick bubble upward pitch sweep into `baseFreq`
     *    + warm low sub-octave swell for bigger levels (`level >= 4`);
     * b) Crisp short high-frequency bubble "pop" click & harmonic ping (`harmonicFreq`);
     * c) Celebratory bright chord sparkle when `level === 10` (Ultimate Watermelon) or `combo >= 3`.
     */
    playMerge(level, combo = 1) {
      if (this.muted) return false;

      const maxLevel = getMaxFruitLevel();
      const lvl = clamp(Number.isFinite(level) ? Math.round(level) : 0, 0, maxLevel);
      const cmb = Math.max(1, Number.isFinite(combo) ? Math.round(combo) : 1);
      const profile = getMergePitchProfile(lvl, cmb);

      this._recordCue('merge', {
        level: lvl,
        combo: cmb,
        baseFreq: profile.baseFreq,
        popPeakFreq: profile.popPeakFreq,
        harmonicFreq: profile.harmonicFreq,
        duration: profile.duration,
        warmthGain: profile.warmthGain,
      });

      const ctx = this._prepareContextForCue();
      if (!ctx) return true;

      try {
        const now = ctx.currentTime + 0.002;
        const dur = profile.duration;
        const tLevel = maxLevel > 0 ? lvl / maxLevel : 0;

        // --- (a) Primary resonant bubble body: quick upward "啵!" sweep ---
        const bodyOsc = ctx.createOscillator();
        bodyOsc.type = 'sine';
        const sweepStart = this._safeFreq(ctx, profile.baseFreq * 0.62);
        const sweepPeak = this._safeFreq(ctx, profile.popPeakFreq);
        const settleFreq = this._safeFreq(ctx, profile.baseFreq * 0.96);
        const sweepTime = 0.026 + tLevel * 0.018;

        bodyOsc.frequency.setValueAtTime(sweepStart, now);
        bodyOsc.frequency.exponentialRampToValueAtTime(sweepPeak, now + sweepTime);
        bodyOsc.frequency.exponentialRampToValueAtTime(settleFreq, now + dur);

        const bodyEnv = ctx.createGain();
        const bodyGain = 0.28 + tLevel * 0.08;
        bodyEnv.gain.setValueAtTime(0.0001, now);
        bodyEnv.gain.linearRampToValueAtTime(bodyGain, now + 0.008);
        bodyEnv.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        bodyEnv.gain.linearRampToValueAtTime(0, now + dur + 0.006);

        bodyOsc.connect(bodyEnv);
        bodyEnv.connect(this.busGain);
        bodyOsc.onended = () => {
          try {
            bodyOsc.disconnect();
            bodyEnv.disconnect();
          } catch (_) {}
        };
        bodyOsc.start(now);
        bodyOsc.stop(now + dur + 0.014);

        // Warm filtered triangle body layer for acoustic fullness
        const warmOsc = ctx.createOscillator();
        warmOsc.type = 'triangle';
        warmOsc.frequency.setValueAtTime(this._safeFreq(ctx, profile.baseFreq * 0.72), now);
        warmOsc.frequency.exponentialRampToValueAtTime(
          this._safeFreq(ctx, profile.baseFreq * 1.02),
          now + sweepTime * 1.15
        );
        warmOsc.frequency.exponentialRampToValueAtTime(
          this._safeFreq(ctx, profile.baseFreq * 0.94),
          now + dur * 0.95
        );

        const warmFilter = ctx.createBiquadFilter();
        warmFilter.type = 'lowpass';
        warmFilter.frequency.setValueAtTime(
          this._safeFreq(ctx, 1450 - tLevel * 720),
          now
        );
        warmFilter.Q.setValueAtTime(1.1, now);

        const warmEnv = ctx.createGain();
        const warmPeak = profile.warmthGain * 0.42;
        warmEnv.gain.setValueAtTime(0.0001, now);
        warmEnv.gain.linearRampToValueAtTime(warmPeak, now + 0.01);
        warmEnv.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.96);
        warmEnv.gain.linearRampToValueAtTime(0, now + dur);

        warmOsc.connect(warmFilter);
        warmFilter.connect(warmEnv);
        warmEnv.connect(this.busGain);
        warmOsc.onended = () => {
          try {
            warmOsc.disconnect();
            warmFilter.disconnect();
            warmEnv.disconnect();
          } catch (_) {}
        };
        warmOsc.start(now);
        warmOsc.stop(now + dur + 0.012);

        // Sub-octave warm swell for bigger fruits (level >= 4)
        if (lvl >= 4) {
          const subWeight = clamp((lvl - 3) / Math.max(1, maxLevel - 3), 0.15, 1);
          const subDur = dur * 1.22;
          const subOsc = ctx.createOscillator();
          subOsc.type = 'sine';
          subOsc.frequency.setValueAtTime(this._safeFreq(ctx, profile.baseFreq * 0.44), now);
          subOsc.frequency.exponentialRampToValueAtTime(
            this._safeFreq(ctx, profile.baseFreq * 0.52),
            now + sweepTime * 1.4
          );
          subOsc.frequency.exponentialRampToValueAtTime(
            this._safeFreq(ctx, profile.baseFreq * 0.48),
            now + subDur
          );

          const subEnv = ctx.createGain();
          const subPeak = profile.warmthGain * (0.28 + 0.44 * subWeight);
          subEnv.gain.setValueAtTime(0.0001, now);
          subEnv.gain.linearRampToValueAtTime(subPeak, now + 0.012);
          subEnv.gain.exponentialRampToValueAtTime(0.0001, now + subDur);
          subEnv.gain.linearRampToValueAtTime(0, now + subDur + 0.008);

          subOsc.connect(subEnv);
          subEnv.connect(this.busGain);
          subOsc.onended = () => {
            try {
              subOsc.disconnect();
              subEnv.disconnect();
            } catch (_) {}
          };
          subOsc.start(now);
          subOsc.stop(now + subDur + 0.016);
        }

        // --- (b) Crisp bubble pop transient + crystalline harmonic ping ---
        const pingOsc = ctx.createOscillator();
        pingOsc.type = 'sine';
        const pingDur = 0.068 + tLevel * 0.045;
        pingOsc.frequency.setValueAtTime(this._safeFreq(ctx, profile.harmonicFreq * 1.14), now);
        pingOsc.frequency.exponentialRampToValueAtTime(
          this._safeFreq(ctx, profile.harmonicFreq),
          now + 0.022
        );

        const pingEnv = ctx.createGain();
        const pingPeak = 0.11 + (1 - tLevel) * 0.03 + Math.min(cmb - 1, 5) * 0.008;
        pingEnv.gain.setValueAtTime(0.0001, now);
        pingEnv.gain.linearRampToValueAtTime(pingPeak, now + 0.0025);
        pingEnv.gain.exponentialRampToValueAtTime(0.0001, now + pingDur);
        pingEnv.gain.linearRampToValueAtTime(0, now + pingDur + 0.004);

        pingOsc.connect(pingEnv);
        pingEnv.connect(this.busGain);
        pingOsc.onended = () => {
          try {
            pingOsc.disconnect();
            pingEnv.disconnect();
          } catch (_) {}
        };
        pingOsc.start(now);
        pingOsc.stop(now + pingDur + 0.01);

        // Subtle crisp liquid surface-tension click
        this._playFilteredNoisePop(
          ctx,
          now,
          clamp(profile.harmonicFreq * 1.65, 1150, 3600),
          3.6,
          0.018,
          0.075
        );

        // --- (c) Celebratory sparkle chord for Ultimate Watermelon (level === 10) or Combo >= 3 ---
        if (lvl === maxLevel) {
          const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
          for (let i = 0; i < chord.length; i++) {
            this._playBellNote(
              ctx,
              now + 0.03 + i * 0.046,
              chord[i],
              0.36 + i * 0.05,
              0.11 - i * 0.008,
              0.026
            );
          }
        } else if (cmb >= 3) {
          const sparkleCount = cmb >= 5 ? 3 : 2;
          const ratios = [1.0, 1.25, 1.5];
          const anchor = clamp(profile.harmonicFreq * 1.15, 640, 1550);
          for (let i = 0; i < sparkleCount; i++) {
            this._playBellNote(
              ctx,
              now + 0.032 + i * 0.038,
              anchor * ratios[i],
              0.18 + i * 0.035,
              0.075 - i * 0.01,
              0.018
            );
          }
        }
      } catch (_) {
        // Never throw on Web Audio edge cases
      }

      return true;
    }

    /**
     * Joyful double-watermelon grand slam fanfare:
     * warm sub pop + crisp ascending major-9th bell arpeggio + sparkle shimmer.
     */
    playGrandSlam() {
      if (this.muted) return false;

      this._recordCue('grandSlam', { level: getMaxFruitLevel() });

      const ctx = this._prepareContextForCue();
      if (!ctx) return true;

      try {
        const now = ctx.currentTime + 0.002;

        // 1) Warm celebratory sub-bass pop impact
        const subOsc = ctx.createOscillator();
        subOsc.type = 'sine';
        subOsc.frequency.setValueAtTime(74, now);
        subOsc.frequency.exponentialRampToValueAtTime(142, now + 0.045);
        subOsc.frequency.exponentialRampToValueAtTime(88, now + 0.44);

        const subEnv = ctx.createGain();
        subEnv.gain.setValueAtTime(0.0001, now);
        subEnv.gain.linearRampToValueAtTime(0.36, now + 0.012);
        subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
        subEnv.gain.linearRampToValueAtTime(0, now + 0.46);

        subOsc.connect(subEnv);
        subEnv.connect(this.busGain);
        subOsc.onended = () => {
          try {
            subOsc.disconnect();
            subEnv.disconnect();
          } catch (_) {}
        };
        subOsc.start(now);
        subOsc.stop(now + 0.48);

        // Crisp liquid pop burst
        this._playFilteredNoisePop(ctx, now, 1800, 2.8, 0.028, 0.11);

        // 2) Crisp ascending Cmaj9 bell arpeggio: C5, E5, G5, B5, D6, G6
        const arpeggio = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
        for (let i = 0; i < arpeggio.length; i++) {
          this._playBellNote(
            ctx,
            now + 0.03 + i * 0.056,
            arpeggio[i],
            0.44 + i * 0.06,
            0.135 - i * 0.008,
            0.035
          );
        }

        // 3) High sparkling shimmer tail
        const shimmer = [2093.0, 2637.02, 3135.96, 3520.0];
        for (let i = 0; i < shimmer.length; i++) {
          this._playBellNote(
            ctx,
            now + 0.25 + i * 0.068,
            shimmer[i],
            0.3 + i * 0.05,
            0.048 - i * 0.006,
            0
          );
        }
      } catch (_) {
        // Safe fallback
      }

      return true;
    }

    /**
     * Soft gentle downward-then-up cute plop when dropping a fruit.
     */
    playDrop(level) {
      if (this.muted) return false;

      const maxLevel = getMaxFruitLevel();
      const lvl = clamp(Number.isFinite(level) ? Math.round(level) : 0, 0, maxLevel);

      this._recordCue('drop', { level: lvl });

      const ctx = this._prepareContextForCue();
      if (!ctx) return true;

      try {
        const now = ctx.currentTime + 0.002;
        const startFreq = this._safeFreq(ctx, 375 - lvl * 20);
        const dipFreq = this._safeFreq(ctx, startFreq * 0.72);
        const bounceFreq = this._safeFreq(ctx, startFreq * 0.94);

        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(startFreq, now);
        osc.frequency.exponentialRampToValueAtTime(dipFreq, now + 0.042);
        osc.frequency.exponentialRampToValueAtTime(bounceFreq, now + 0.098);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.145, now + 0.007);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
        env.gain.linearRampToValueAtTime(0, now + 0.116);

        osc.connect(env);
        env.connect(this.busGain);
        osc.onended = () => {
          try {
            osc.disconnect();
            env.disconnect();
          } catch (_) {}
        };
        osc.start(now);
        osc.stop(now + 0.125);
      } catch (_) {
        // Safe fallback
      }

      return true;
    }

    /**
     * Very gentle soft muffled fruit bump, throttled to at most once every 70ms
     * and scaled gently by speed so stacked fruit piles never sound noisy.
     */
    playImpact(speed, level) {
      if (this.muted) return false;

      const spd = Number.isFinite(speed) ? Math.abs(speed) : 0;
      if (spd < IMPACT_MIN_SPEED) return false;

      const nowMs = nowMillis();
      if (nowMs - this._lastImpactMs < IMPACT_THROTTLE_MS) {
        return false;
      }
      this._lastImpactMs = nowMs;

      const maxLevel = getMaxFruitLevel();
      const lvl = clamp(Number.isFinite(level) ? Math.round(level) : 0, 0, maxLevel);
      const intensity = clamp((spd - IMPACT_MIN_SPEED) / 750, 0.08, 1);

      this._recordCue('impact', {
        speed: roundTo(spd, 2),
        level: lvl,
        intensity: roundTo(intensity, 3),
      });

      const ctx = this._prepareContextForCue();
      if (!ctx) return true;

      try {
        const now = ctx.currentTime + 0.001;
        const startFreq = this._safeFreq(ctx, 195 - lvl * 9);
        const endFreq = this._safeFreq(ctx, startFreq * 0.56);
        const dur = 0.048 + intensity * 0.028;

        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(startFreq, now);
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(this._safeFreq(ctx, 290 + intensity * 220), now);

        const env = ctx.createGain();
        const peakGain = 0.022 + intensity * 0.082;
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(peakGain, now + 0.004);
        env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        env.gain.linearRampToValueAtTime(0, now + dur + 0.005);

        osc.connect(filter);
        filter.connect(env);
        env.connect(this.busGain);
        osc.onended = () => {
          try {
            osc.disconnect();
            filter.disconnect();
            env.disconnect();
          } catch (_) {}
        };
        osc.start(now);
        osc.stop(now + dur + 0.012);
      } catch (_) {
        // Safe fallback
      }

      return true;
    }

    /**
     * Subtle urgent warning tick during the 3-second red-line countdown.
     * Pitch lifts smoothly as `remainingSeconds` approaches 0.
     */
    playDangerTick(remainingSeconds) {
      if (this.muted) return false;

      const maxCountdown =
        Suika.CONFIG && Number.isFinite(Suika.CONFIG.DANGER_COUNTDOWN)
          ? Suika.CONFIG.DANGER_COUNTDOWN
          : 3.0;
      const rem = clamp(
        Number.isFinite(remainingSeconds) ? remainingSeconds : maxCountdown,
        0,
        maxCountdown
      );
      const urgency = maxCountdown > 0 ? clamp(1 - rem / maxCountdown, 0, 1) : 1;
      const tickFreq = roundTo(560 + urgency * 280, 2);

      this._recordCue('dangerTick', {
        remainingSeconds: roundTo(rem, 3),
        freq: tickFreq,
      });

      const ctx = this._prepareContextForCue();
      if (!ctx) return true;

      try {
        const now = ctx.currentTime + 0.002;
        const dur = 0.072;

        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(this._safeFreq(ctx, tickFreq * 1.06), now);
        osc.frequency.exponentialRampToValueAtTime(this._safeFreq(ctx, tickFreq), now + 0.02);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(this._safeFreq(ctx, tickFreq * 2.4), now);

        const env = ctx.createGain();
        const peakGain = 0.095 + urgency * 0.055;
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(peakGain, now + 0.003);
        env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        env.gain.linearRampToValueAtTime(0, now + dur + 0.005);

        osc.connect(filter);
        filter.connect(env);
        env.connect(this.busGain);
        osc.onended = () => {
          try {
            osc.disconnect();
            filter.disconnect();
            env.disconnect();
          } catch (_) {}
        };
        osc.start(now);
        osc.stop(now + dur + 0.012);
      } catch (_) {
        // Safe fallback
      }

      return true;
    }

    /**
     * Cozy soft descending marimba-like cadence for game over.
     */
    playGameOver() {
      if (this.muted) return false;

      this._recordCue('gameOver', {});

      const ctx = this._prepareContextForCue();
      if (!ctx) return true;

      try {
        const now = ctx.currentTime + 0.005;
        // Warm gentle descending cadence: E5 -> D5 -> C5 -> G4 (with cozy C4 resolution pad)
        const notes = [
          { freq: 659.25, delay: 0.0, dur: 0.28, gain: 0.15 },
          { freq: 587.33, delay: 0.145, dur: 0.28, gain: 0.145 },
          { freq: 523.25, delay: 0.29, dur: 0.32, gain: 0.14 },
          { freq: 392.0, delay: 0.45, dur: 0.58, gain: 0.16 },
          { freq: 261.63, delay: 0.455, dur: 0.62, gain: 0.1 },
        ];

        for (let i = 0; i < notes.length; i++) {
          const n = notes[i];
          const t0 = now + n.delay;
          const f = this._safeFreq(ctx, n.freq);

          // Rosewood marimba fundamental
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, t0);

          const env = ctx.createGain();
          env.gain.setValueAtTime(0.0001, t0);
          env.gain.linearRampToValueAtTime(n.gain, t0 + 0.006);
          env.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur);
          env.gain.linearRampToValueAtTime(0, t0 + n.dur + 0.008);

          osc.connect(env);
          env.connect(this.busGain);
          osc.onended = () => {
            try {
              osc.disconnect();
              env.disconnect();
            } catch (_) {}
          };
          osc.start(t0);
          osc.stop(t0 + n.dur + 0.015);

          // Characteristic quick wooden marimba 4th-harmonic mallet overtone
          const mallet = ctx.createOscillator();
          mallet.type = 'sine';
          mallet.frequency.setValueAtTime(this._safeFreq(ctx, f * 4), t0);

          const mEnv = ctx.createGain();
          const mDur = 0.055;
          mEnv.gain.setValueAtTime(0.0001, t0);
          mEnv.gain.linearRampToValueAtTime(n.gain * 0.22, t0 + 0.003);
          mEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + mDur);
          mEnv.gain.linearRampToValueAtTime(0, t0 + mDur + 0.004);

          mallet.connect(mEnv);
          mEnv.connect(this.busGain);
          mallet.onended = () => {
            try {
              mallet.disconnect();
              mEnv.disconnect();
            } catch (_) {}
          };
          mallet.start(t0);
          mallet.stop(t0 + mDur + 0.01);
        }
      } catch (_) {
        // Safe fallback
      }

      return true;
    }

    /**
     * Short crisp tactile UI pop.
     */
    playUiClick() {
      if (this.muted) return false;

      this._recordCue('uiClick', {});

      const ctx = this._prepareContextForCue();
      if (!ctx) return true;

      try {
        const now = ctx.currentTime + 0.001;
        const dur = 0.044;

        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(790, now + 0.02);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.115, now + 0.0025);
        env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        env.gain.linearRampToValueAtTime(0, now + dur + 0.004);

        osc.connect(env);
        env.connect(this.busGain);
        osc.onended = () => {
          try {
            osc.disconnect();
            env.disconnect();
          } catch (_) {}
        };
        osc.start(now);
        osc.stop(now + dur + 0.01);

        // Delicate high tactile crispness
        this._playBellNote(ctx, now, 1580, 0.028, 0.032, 0);
      } catch (_) {
        // Safe fallback
      }

      return true;
    }
  }

  Suika.getMergePitchProfile = getMergePitchProfile;
  Suika.AudioEngine = AudioEngine;
})(window);
