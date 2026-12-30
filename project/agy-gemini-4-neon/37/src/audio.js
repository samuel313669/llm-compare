/**
 * CyberPinball — Procedural Web Audio Synthesizer & Sound Engine
 * Pure vanilla JS IIFE module exposing `window.CyberAudio` (zero external libraries/assets).
 * Synthesizes crisp mechanical solenoids, spring plunger tension, combo-escalating neon
 * bumper chimes, FM power targets, multiball sirens, cabinet nudge thumps, and retro
 * arcade cadences entirely via native Web Audio API.
 */
(function (root) {
  'use strict';

  const MIN_EXP = 0.0001;
  const MIN_FREQ = 20;
  const MAX_FREQ = 18000;
  const NOISE_DURATION_SEC = 0.5;
  const DEFAULT_MASTER_VOLUME = 0.55;

  // Ascending cyber major-pentatonic semitone offsets per octave
  const PENTATONIC_SEMITONES = [0, 2, 4, 7, 9];
  const ROLLOVER_TRIAD_HZ = [1046.50, 1318.51, 1567.98]; // C6, E6, G6
  const MULTIPLIER_ARP_HZ = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
  const DROP_TARGET_BASE_HZ = [440.00, 554.37, 659.25]; // A4, C#5, E5
  const BANK_CLEAR_FANFARE_HZ = [587.33, 739.99, 880.00, 987.77, 1174.66]; // D5, F#5, A5, B5, D6
  const GAME_OVER_NOTES_HZ = [440.00, 392.00, 349.23, 293.66]; // A4 -> G4 -> F4 -> D4

  const CUE_METHOD_MAP = {
    plungerPull: 'playPlungerPull',
    plungerRelease: 'playPlungerRelease',
    ballLaunch: 'playBallLaunch',
    flipperUp: 'playFlipperUp',
    flipperDown: 'playFlipperDown',
    bumper: 'playBumper',
    slingshot: 'playSlingshot',
    rollover: 'playRollover',
    multiplierUp: 'playMultiplierUp',
    dropTarget: 'playDropTarget',
    bankClear: 'playBankClear',
    multiball: 'playMultiball',
    powerTarget: 'playPowerTarget',
    nudge: 'playNudge',
    tiltWarning: 'playTiltWarning',
    drain: 'playDrain',
    gameOver: 'playGameOver',
  };

  function clamp(value, min, max) {
    if (!Number.isFinite(value)) return min;
    return value < min ? min : (value > max ? max : value);
  }

  function safeExp(value) {
    if (!Number.isFinite(value) || value < MIN_EXP) return MIN_EXP;
    return value;
  }

  function safeFreq(value) {
    if (!Number.isFinite(value)) return 440;
    return clamp(value, MIN_FREQ, MAX_FREQ);
  }

  function semitoneRatio(semitones) {
    return Math.pow(2, semitones / 12);
  }

  function pentatonicSemitoneOffset(step) {
    const clamped = clamp(Math.floor(step), 0, 14);
    const octave = Math.floor(clamped / PENTATONIC_SEMITONES.length);
    const degree = clamped % PENTATONIC_SEMITONES.length;
    return octave * 12 + PENTATONIC_SEMITONES[degree];
  }

  function getAudioContextCtor() {
    if (!root) return null;
    return root.AudioContext || root.webkitAudioContext || null;
  }

  /**
   * Procedural Web Audio sound engine for CyberPinball.
   */
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this._busGain = null;
      this.noiseBuffer = null;

      this.muted = false;
      this.masterVolume = DEFAULT_MASTER_VOLUME;
      this.stats = {
        cuesPlayed: 0,
        lastCue: null,
        counts: {},
      };

      this._viaPlay = false;
      this._lastUnlockAttemptMs = 0;
    }

    // -------------------------------------------------------------------------
    // Lifecycle, Unlock & Master Controls
    // -------------------------------------------------------------------------

    /**
     * Safely initializes AudioContext, master gain, soft dynamics compressor,
     * and reusable white-noise buffer, then resumes if suspended.
     */
    unlock() {
      this._lastUnlockAttemptMs = Date.now();
      const AudioCtx = getAudioContextCtor();
      if (!AudioCtx) {
        return false;
      }

      try {
        if (!this.ctx) {
          const ctx = new AudioCtx();
          this.ctx = ctx;

          // Gain staging: voices -> _busGain -> compressor -> masterGain -> destination
          const busGain = ctx.createGain();
          busGain.gain.value = 1.0;
          this._busGain = busGain;

          const masterGain = ctx.createGain();
          masterGain.gain.value = this.muted ? 0 : this.masterVolume;
          this.masterGain = masterGain;

          if (typeof ctx.createDynamicsCompressor === 'function') {
            const comp = ctx.createDynamicsCompressor();
            const now = ctx.currentTime || 0;
            if (comp.threshold) comp.threshold.setValueAtTime(-14, now);
            if (comp.knee) comp.knee.setValueAtTime(18, now);
            if (comp.ratio) comp.ratio.setValueAtTime(6, now);
            if (comp.attack) comp.attack.setValueAtTime(0.003, now);
            if (comp.release) comp.release.setValueAtTime(0.14, now);
            this.compressor = comp;

            busGain.connect(comp);
            comp.connect(masterGain);
          } else {
            this.compressor = null;
            busGain.connect(masterGain);
          }

          masterGain.connect(ctx.destination);
          this.noiseBuffer = this._createNoiseBuffer(ctx);
        }

        if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
          const resumePromise = this.ctx.resume();
          if (resumePromise && typeof resumePromise.catch === 'function') {
            resumePromise.catch(() => {});
          }
        }

        this._applyMasterGain(false);
        return true;
      } catch (_err) {
        return false;
      }
    }

    /**
     * Returns whether an AudioContext exists and is actively running.
     */
    isUnlocked() {
      return !!(this.ctx && this.ctx.state === 'running');
    }

    setMuted(muted) {
      this.muted = !!muted;
      this._applyMasterGain(true);
      return this.muted;
    }

    toggleMute() {
      return this.setMuted(!this.muted);
    }

    isMuted() {
      return this.muted;
    }

    setMasterVolume(vol) {
      this.masterVolume = clamp(Number(vol), 0, 1);
      this._applyMasterGain(true);
      return this.masterVolume;
    }

    _applyMasterGain(smooth) {
      if (!this.ctx || !this.masterGain) return;
      try {
        const now = this.ctx.currentTime || 0;
        const target = this.muted ? 0 : this.masterVolume;
        const param = this.masterGain.gain;
        if (typeof param.cancelScheduledValues === 'function') {
          param.cancelScheduledValues(now);
        }
        if (smooth && typeof param.linearRampToValueAtTime === 'function') {
          param.setValueAtTime(clamp(param.value, 0, 1), now);
          param.linearRampToValueAtTime(target, now + 0.015);
        } else {
          param.setValueAtTime(target, now);
        }
      } catch (_err) {
        // Ignore Web Audio parameter scheduling errors in restricted contexts
      }
    }

    _createNoiseBuffer(ctx) {
      try {
        const sampleRate = ctx.sampleRate || 44100;
        const frameCount = Math.max(1, Math.floor(sampleRate * NOISE_DURATION_SEC));
        const buffer = ctx.createBuffer(1, frameCount, sampleRate);
        const channel = buffer.getChannelData(0);
        for (let i = 0; i < frameCount; i++) {
          channel[i] = Math.random() * 2 - 1;
        }
        return buffer;
      } catch (_err) {
        return null;
      }
    }

    /**
     * Returns the live AudioContext when safe to schedule voices, or null when
     * muted/uninitialized/suspended so stale audio never piles up silently.
     */
    _getReadyContext() {
      if (this.muted || !this.ctx || !this._busGain) {
        return null;
      }
      if (this.ctx.state === 'running') {
        return this.ctx;
      }
      // Allow an immediate cue triggered in the same tick as unlock() while resume() settles
      if (
        this.ctx.state === 'suspended' &&
        (Date.now() - this._lastUnlockAttemptMs) < 150
      ) {
        if (typeof this.ctx.resume === 'function') {
          try {
            const p = this.ctx.resume();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch (_err) {}
        }
        return this.ctx;
      }
      return null;
    }

    _recordCue(cue) {
      this.stats.cuesPlayed += 1;
      this.stats.lastCue = cue;
      this.stats.counts[cue] = (this.stats.counts[cue] || 0) + 1;
    }

    _enterDirectCue(cue) {
      if (this.muted) return false;
      if (!this._viaPlay) {
        this._recordCue(cue);
      }
      return true;
    }

    // -------------------------------------------------------------------------
    // Unified Cue Dispatcher
    // -------------------------------------------------------------------------

    /**
     * Unified dispatcher mapping every cue emitted by `CyberRules.GameEngine`.
     */
    play(cue, payload) {
      if (this.muted) return false;
      const methodName = CUE_METHOD_MAP[cue];
      if (!methodName || typeof this[methodName] !== 'function') {
        return false;
      }

      this._recordCue(cue);
      this._viaPlay = true;
      try {
        this[methodName](payload || {});
      } catch (_err) {
        // Never allow synthesis failure to disrupt gameplay
      } finally {
        this._viaPlay = false;
      }
      return true;
    }

    // -------------------------------------------------------------------------
    // Core Synthesis Building Blocks (Zero-Leak Node Lifecycle)
    // -------------------------------------------------------------------------

    _bindCleanup(sourceNode, nodes) {
      if (!sourceNode) return;
      sourceNode.onended = () => {
        sourceNode.onended = null;
        for (let i = 0; i < nodes.length; i++) {
          try {
            nodes[i].disconnect();
          } catch (_err) {}
        }
      };
    }

    _connectOutput(ctx, lastNode, pan, nodes) {
      if (
        pan &&
        Math.abs(pan) > 0.005 &&
        typeof ctx.createStereoPanner === 'function'
      ) {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(clamp(pan, -1, 1), ctx.currentTime || 0);
        lastNode.connect(panner);
        panner.connect(this._busGain);
        nodes.push(panner);
      } else {
        lastNode.connect(this._busGain);
      }
    }

    /**
     * Synthesizes a single oscillator voice with envelope, optional pitch glide,
     * optional filter sweep, optional stereo pan, explicit .stop(), and cleanup.
     */
    _playTone(ctx, opts) {
      try {
        const now = ctx.currentTime || 0;
        const start = Math.max(now, opts.startTime != null ? opts.startTime : now);
        const duration = Math.max(0.012, opts.duration != null ? opts.duration : 0.12);
        const attack = clamp(opts.attack != null ? opts.attack : 0.004, 0.001, duration * 0.45);
        const peak = safeExp(opts.gainPeak != null ? opts.gainPeak : 0.2);
        const end = start + duration;
        const stopTime = end + 0.015;

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const nodes = [osc, gain];

        osc.type = opts.type || 'sine';
        const fStart = safeFreq(opts.freqStart != null ? opts.freqStart : 440);
        osc.frequency.setValueAtTime(fStart, start);

        if (opts.freqMid != null && opts.freqMidTime != null) {
          const midT = clamp(opts.freqMidTime, start + 0.002, end - 0.002);
          osc.frequency.exponentialRampToValueAtTime(safeFreq(opts.freqMid), midT);
          if (opts.freqEnd != null) {
            osc.frequency.exponentialRampToValueAtTime(safeFreq(opts.freqEnd), end);
          }
        } else if (opts.freqEnd != null) {
          const fEnd = safeFreq(opts.freqEnd);
          if (opts.freqCurve === 'linear') {
            osc.frequency.linearRampToValueAtTime(fEnd, end);
          } else {
            osc.frequency.exponentialRampToValueAtTime(fEnd, end);
          }
        }

        if (opts.detune) {
          osc.detune.setValueAtTime(opts.detune, start);
        }

        // Safe non-zero amplitude envelope
        gain.gain.setValueAtTime(MIN_EXP, start);
        gain.gain.linearRampToValueAtTime(peak, start + attack);
        if (opts.holdTime && opts.holdTime > attack && start + opts.holdTime < end - 0.004) {
          gain.gain.setValueAtTime(peak, start + opts.holdTime);
        }
        if (opts.decayCurve === 'linear') {
          gain.gain.linearRampToValueAtTime(MIN_EXP, end);
        } else {
          gain.gain.exponentialRampToValueAtTime(MIN_EXP, end);
        }

        let tail = osc;
        if (opts.filterType) {
          const filter = ctx.createBiquadFilter();
          filter.type = opts.filterType;
          const cutStart = safeFreq(opts.filterFreqStart != null ? opts.filterFreqStart : 2000);
          filter.frequency.setValueAtTime(cutStart, start);
          if (opts.filterFreqEnd != null) {
            filter.frequency.exponentialRampToValueAtTime(safeFreq(opts.filterFreqEnd), end);
          }
          if (opts.filterQ != null) {
            filter.Q.setValueAtTime(clamp(opts.filterQ, 0.1, 20), start);
          }
          tail.connect(filter);
          tail = filter;
          nodes.push(filter);
        }

        tail.connect(gain);
        this._connectOutput(ctx, gain, opts.pan || 0, nodes);
        this._bindCleanup(osc, nodes);

        osc.start(start);
        osc.stop(stopTime);
      } catch (_err) {
        // Safeguard against partial/mocked Web Audio implementations
      }
    }

    /**
     * Synthesizes a filtered noise transient from the cached 0.5s white-noise buffer.
     */
    _playNoise(ctx, opts) {
      if (!this.noiseBuffer) return;
      try {
        const now = ctx.currentTime || 0;
        const start = Math.max(now, opts.startTime != null ? opts.startTime : now);
        const duration = Math.max(0.008, opts.duration != null ? opts.duration : 0.03);
        const attack = clamp(opts.attack != null ? opts.attack : 0.002, 0.001, duration * 0.4);
        const peak = safeExp(opts.gainPeak != null ? opts.gainPeak : 0.2);
        const end = start + duration;
        const stopTime = end + 0.012;

        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        if (duration > NOISE_DURATION_SEC - 0.05) {
          src.loop = true;
        }
        if (opts.playbackRate) {
          src.playbackRate.setValueAtTime(clamp(opts.playbackRate, 0.25, 4), start);
        }

        const gain = ctx.createGain();
        const nodes = [src, gain];

        gain.gain.setValueAtTime(MIN_EXP, start);
        gain.gain.linearRampToValueAtTime(peak, start + attack);
        if (opts.decayCurve === 'linear') {
          gain.gain.linearRampToValueAtTime(MIN_EXP, end);
        } else {
          gain.gain.exponentialRampToValueAtTime(MIN_EXP, end);
        }

        let tail = src;
        if (opts.filterType) {
          const filter = ctx.createBiquadFilter();
          filter.type = opts.filterType;
          const fStart = safeFreq(opts.filterFreqStart != null ? opts.filterFreqStart : 1400);
          filter.frequency.setValueAtTime(fStart, start);
          if (opts.filterFreqEnd != null) {
            filter.frequency.exponentialRampToValueAtTime(safeFreq(opts.filterFreqEnd), end);
          }
          if (opts.filterQ != null) {
            filter.Q.setValueAtTime(clamp(opts.filterQ, 0.1, 20), start);
          }
          tail.connect(filter);
          tail = filter;
          nodes.push(filter);
        }

        tail.connect(gain);
        this._connectOutput(ctx, gain, opts.pan || 0, nodes);
        this._bindCleanup(src, nodes);

        const maxOffset = Math.max(0, NOISE_DURATION_SEC - duration - 0.02);
        const offset = src.loop ? 0 : Math.random() * maxOffset;
        src.start(start, offset);
        src.stop(stopTime);
      } catch (_err) {
        // Safeguard against partial/mocked Web Audio implementations
      }
    }

    // -------------------------------------------------------------------------
    // Individual Named Arcade Cue Synthesizers
    // -------------------------------------------------------------------------

    /**
     * Mechanical spring tension ratchet click; pitch rises subtly with charge (0..1).
     */
    playPlungerPull(payload) {
      if (!this._enterDirectCue('plungerPull')) return;
      const ctx = this._getReadyContext();
      if (!ctx) return;

      const p = payload || {};
      const charge = clamp(Number(p.charge) || 0, 0, 1);
      const now = ctx.currentTime || 0;
      const baseFreq = 160 + charge * 260; // 160Hz -> 420Hz

      // Filtered sawtooth spring-coil tension ratchet tick
      this._playTone(ctx, {
        startTime: now,
        duration: 0.036,
        attack: 0.002,
        type: 'sawtooth',
        freqStart: baseFreq,
        freqEnd: baseFreq * 1.18,
        filterType: 'bandpass',
        filterFreqStart: 620 + charge * 1150,
        filterQ: 2.6,
        gainPeak: 0.12 + charge * 0.05,
        pan: 0.28,
      });

      // Crisp metallic detent noise click
      this._playNoise(ctx, {
        startTime: now,
        duration: 0.016,
        attack: 0.001,
        filterType: 'bandpass',
        filterFreqStart: 1750 + charge * 1500,
        filterQ: 3.0,
        gainPeak: 0.09 + charge * 0.04,
        pan: 0.28,
      });
    }

    /**
     * Elastic metallic spring twang + filtered air whoosh scaling with power (0..1).
     */
    playPlungerRelease(payload) {
      if (!this._enterDirectCue('plungerRelease')) return;
      const ctx = this._getReadyContext();
      if (!ctx) return;

      const p = payload || {};
      const power = clamp(p.power != null ? Number(p.power) : 0.65, 0.08, 1);
      const now = ctx.currentTime || 0;

      // Elastic coil-spring pitch twang
      this._playTone(ctx, {
        startTime: now,
        duration: 0.16 + power * 0.08,
        attack: 0.003,
        type: 'sawtooth',
        freqStart: 125 + power * 60,
        freqMid: 280 + power * 240,
        freqMidTime: now + 0.035,
        freqEnd: 155 + power * 95,
        filterType: 'lowpass',
        filterFreqStart: 1500 + power * 1800,
        filterFreqEnd: 460 + power * 280,
        filterQ: 2.8,
        gainPeak: 0.20 + power * 0.14,
        pan: 0.28,
      });

      // Inharmonic metallic spring overtone shimmer
      this._playTone(ctx, {
        startTime: now + 0.004,
        duration: 0.11 + power * 0.05,
        attack: 0.002,
        type: 'sine',
        freqStart: (240 + power * 160) * 2.76,
        freqEnd: (170 + power * 90) * 2.76,
        gainPeak: 0.07 + power * 0.06,
        pan: 0.28,
      });

      // Ball impact thwack
      this._playTone(ctx, {
        startTime: now,
        duration: 0.04,
        attack: 0.002,
        type: 'triangle',
        freqStart: 220,
        freqEnd: 72,
        gainPeak: 0.20 + power * 0.10,
        pan: 0.28,
      });

      // Filtered pneumatic air whoosh
      this._playNoise(ctx, {
        startTime: now + 0.008,
        duration: 0.095 + power * 0.09,
        attack: 0.012,
        filterType: 'bandpass',
        filterFreqStart: 560,
        filterFreqEnd: 2200 + power * 1700,
        filterQ: 1.5,
        gainPeak: 0.14 + power * 0.15,
        pan: 0.25,
      });
    }

    /**
     * Sleek rising cyber chime confirming entry from shooter arch into playfield.
     */
    playBallLaunch(payload) {
      if (!this._enterDirectCue('ballLaunch')) return;
      const ctx = this._getReadyContext();
      if (!ctx) return;

      const now = ctx.currentTime || 0;
      const notes = [659.25, 987.77, 1318.51]; // E5 -> B5 -> E6

      // Subtle rising cyber gate sweep
      this._playTone(ctx, {
        startTime: now,
        duration: 0.14,
        attack: 0.01,
        type: 'sine',
        freqStart: 330,
        freqEnd: 740,
        gainPeak: 0.09,
      });

      for (let i = 0; i < notes.length; i++) {
        const t = now + i * 0.048;
        const dur = i === notes.length - 1 ? 0.24 : 0.14;
        this._playTone(ctx, {
          startTime: t,
          duration: dur,
          attack: 0.005,
          type: 'sine',
          freqStart: notes[i],
          gainPeak: 0.17,
        });
        this._playTone(ctx, {
          startTime: t,
          duration: dur * 0.8,
          attack: 0.006,
          type: 'triangle',
          freqStart: notes[i] * 1.5,
          gainPeak: 0.055,
        });
      }
    }

    /**
     * Ultra-crisp arcade solenoid mechanical "clack / thwack"!
     * 25ms bandpass noise snap (~1400Hz) + tight triangle body (180Hz -> 58Hz over 45ms).
     */
    playFlipperUp(payload) {
      if (!this._enterDirectCue('flipperUp')) return;
      const ctx = this._getReadyContext();
      if (!ctx) return;

      const p = payload || {};
      const pan = p.side === 'left' ? -0.24 : (p.side === 'right' ? 0.24 : 0);
      const now = ctx.currentTime || 0;

      // Punchy 25ms bandpass-filtered solenoid snap (~1400Hz)
      this._playNoise(ctx, {
        startTime: now,
        duration: 0.025,
        attack: 0.0015,
        filterType: 'bandpass',
        filterFreqStart: 1520,
        filterFreqEnd: 1260,
        filterQ: 2.2,
        gainPeak: 0.36,
        pan: pan,
      });

      // Tight low-mid woody/metallic solenoid body (180Hz -> 58Hz over 45ms)
      this._playTone(ctx, {
        startTime: now,
        duration: 0.045,
        attack: 0.002,
        type: 'triangle',
        freqStart: 180,
        freqEnd: 58,
        gainPeak: 0.42,
        pan: pan,
      });

      // Crisp microswitch high-end click transient
      this._playNoise(ctx, {
        startTime: now,
        duration: 0.011,
        attack: 0.001,
        filterType: 'highpass',
        filterFreqStart: 3200,
        gainPeak: 0.14,
        pan: pan,
      });
    }

    /**
     * Softer, lower mechanical flipper return tap (110Hz -> 45Hz + quiet 18ms muted thud).
     */
    playFlipperDown(payload) {
      if (!this._enterDirectCue('flipperDown')) return;
      const ctx = this._getReadyContext();
      if (!ctx) return;

      const p = payload || {};
      const pan = p.side === 'left' ? -0.24 : (p.side === 'right' ? 0.24 : 0);
      const now = ctx.currentTime || 0;

      // Soft lower mechanical body
      this._playTone(ctx, {
        startTime: now,
        duration: 0.038,
        attack: 0.002,
        type: 'triangle',
        freqStart: 110,
        freqEnd: 45,
        gainPeak: 0.18,
        pan: pan,
      });

      // Quiet 18ms muted rubber-stop thud
      this._playNoise(ctx, {
        startTime: now,
        duration: 0.018,
        attack: 0.002,
        filterType: 'lowpass',
        filterFreqStart: 620,
        filterQ: 1.0,
        gainPeak: 0.13,
        pan: pan,
      });
    }

    /**
     * Unmistakable electronic neon pinball "ding-dong / laser-boing" chime with
     * ascending cyber pentatonic combo pitch escalation (clamped cleanly up to +14 steps).
     */
    playBumper(payload) {
      if (!this._enterDirectCue('bumper')) return;
      const ctx = this._getReadyContext();
      if (!ctx) return;

      const p = payload || {};
      const combo = Math.max(1, Math.floor(Number(p.combo) || 1));
      const step = clamp(combo - 1, 0, 14);
      const semitones = pentatonicSemitoneOffset(step);
      const baseHz = 392.0 * semitoneRatio(semitones); // G4 climbing musical pentatonic up to E7
      const velScale = clamp((Number(p.impactSpeed) || 380) / 520, 0.8, 1.15);
      const pan = p.x != null ? clamp(((Number(p.x) - 223) / 223) * 0.35, -0.35, 0.35) : 0;
      const now = ctx.currentTime || 0;

      // 1. Punchy 20ms impact click + solenoid kick body
      this._playNoise(ctx, {
        startTime: now,
        duration: 0.02,
        attack: 0.001,
        filterType: 'bandpass',
        filterFreqStart: 1950,
        filterQ: 2.0,
        gainPeak: 0.21 * velScale,
        pan: pan,
      });
      this._playTone(ctx, {
        startTime: now,
        duration: 0.032,
        attack: 0.002,
        type: 'triangle',
        freqStart: 195,
        freqEnd: 68,
        gainPeak: 0.22 * velScale,
        pan: pan,
      });

      // 2. Primary neon laser-boing ping (quick scoop up -> lock onto note)
      const mainGain = (step > 10 ? 0.25 : 0.30) * velScale;
      this._playTone(ctx, {
        startTime: now,
        duration: 0.19,
        attack: 0.003,
        type: 'triangle',
        freqStart: baseHz * 0.86,
        freqMid: baseHz * 1.04,
        freqMidTime: now + 0.016,
        freqEnd: baseHz,
        gainPeak: mainGain,
        pan: pan,
      });

      // 3. Crisp sine "ding-dong" harmonic shimmer slightly delayed for pinball sparkle
      const overtoneMult = step > 9 ? 1.5 : 2.0;
      const overtoneGain = (step > 10 ? 0.085 : 0.13) * velScale;
      this._playTone(ctx, {
        startTime: now + 0.015,
        duration: 0.16,
        attack: 0.003,
        type: 'sine',
        freqStart: safeFreq(baseHz * overtoneMult),
        freqEnd: safeFreq(baseHz * overtoneMult * 1.01),
        gainPeak: overtoneGain,
        pan: pan,
      });
    }

    /**
     * Snappy neon rubber zap-kick (fast pitch drop 520Hz -> 130Hz + tight noise crack).
     */
    playSlingshot(payload) {
      if (!this._enterDirectCue('slingshot')) return;
      const ctx = this._getReadyContext();
      if (!ctx) return;

      const p = payload || {};
      const pan = p.side === 'left' ? -0.30 : (p.side === 'right' ? 0.30 : 0);
      const comboBoost = 1 + Math.min(Math.max((Number(p.combo) || 1) - 1, 0), 8) * 0.03;
      const now = ctx.currentTime || 0;

      // Fast neon rubber zap-kick sweep (520Hz -> 130Hz)
      this._playTone(ctx, {
        startTime: now,
        duration: 0.075,
        attack: 0.002,
        type: 'sawtooth',
        freqStart: 520 * comboBoost,
        freqEnd: 130 * comboBoost,
        filterType: 'lowpass',
        filterFreqStart: 2700,
        filterFreqEnd: 480,
        filterQ: 3.0,
        gainPeak: 0.26,
        pan: pan,
      });

      // Sub kick body
      this._playTone(ctx, {
        startTime: now,
        duration: 0.052,
        attack: 0.002,
        type: 'sine',
        freqStart: 155,
        freqEnd: 62,
        gainPeak: 0.22,
        pan: pan,
      });

      // Tight rubber noise crack
      this._playNoise(ctx, {
        startTime: now,
        duration: 0.026,
        attack: 0.001,
        filterType: 'bandpass',
        filterFreqStart: 2150,
        filterQ: 1.9,
        gainPeak: 0.25,
        pan: pan,
      });
    }

    /**
     * Bright sparkling cyber blip (index = 0,1,2 plays ascending triad tones C6 / E6 / G6).
     */
    playRollover(payload) {
      if (!this._enterDirectCue('rollover')) return;
      const ctx = this._getReadyContext();
      if (!ctx) return;

      const p = payload || {};
      const rawIdx = Math.floor(Number(p.index) || 0);
      const idx = ((rawIdx % 3) + 3) % 3;
      const freq = ROLLOVER_TRIAD_HZ[idx];
      const pan = (idx - 1) * 0.20;
      const now = ctx.currentTime || 0;

      // Primary crystalline cyber blip
      this._playTone(ctx, {
        startTime: now,
        duration: 0.135,
        attack: 0.003,
        type: 'sine',
        freqStart: freq * 0.985,
        freqEnd: freq,
        gainPeak: 0.22,
        pan: pan,
      });

      // Sparkling high harmonic chime
      this._playTone(ctx, {
        startTime: now + 0.016,
        duration: 0.10,
        attack: 0.003,
        type: 'triangle',
        freqStart: safeFreq(freq * 1.5),
        gainPeak: 0.08,
        pan: pan,
      });
    }

    /**
     * Joyous 4-note rapid ascending neon synth arpeggio (523, 659, 784, 1046 Hz)
     * transposed subtly upward with payload.multiplier.
     */
    playMultiplierUp(payload) {
      if (!this._enterDirectCue('multiplierUp')) return;
      const ctx = this._getReadyContext();
      if (!ctx) return;

      const p = payload || {};
      const mult = clamp(Math.floor(Number(p.multiplier) || 2), 1, 6);
      const transposeSteps = Math.max(0, mult - 2) * 2; // 2x -> 0st, 3x -> +2st, 4x -> +4st, 5x -> +6st
      const ratio = semitoneRatio(transposeSteps);
      const now = ctx.currentTime || 0;

      for (let i = 0; i < MULTIPLIER_ARP_HZ.length; i++) {
        const t = now + i * 0.056;
        const f = safeFreq(MULTIPLIER_ARP_HZ[i] * ratio);
        const isLast = i === MULTIPLIER_ARP_HZ.length - 1;
        const dur = isLast ? 0.30 : 0.14;

        // Bright triangle lead
        this._playTone(ctx, {
          startTime: t,
          duration: dur,
          attack: 0.004,
          type: 'triangle',
          freqStart: f,
          gainPeak: isLast ? 0.24 : 0.20,
        });

        // Warm detuned neon sawtooth sheen
        this._playTone(ctx, {
          startTime: t,
          duration: dur * 0.95,
          attack: 0.005,
          type: 'sawtooth',
          freqStart: f,
          detune: 8,
          filterType: 'lowpass',
          filterFreqStart: 3200,
          filterFreqEnd: 1100,
          filterQ: 1.5,
          gainPeak: isLast ? 0.11 : 0.085,
        });

        if (isLast) {
          this._playTone(ctx, {
            startTime: t + 0.015,
            duration: 0.26,
            attack: 0.005,
            type: 'sine',
            freqStart: safeFreq(f * 2),
            gainPeak: 0.08,
          });
        }
      }
    }

    /**
     * Crisp mechanical plate-drop clack + bright square/triangle synth hit scaling with index/combo.
     */
    playDropTarget(payload) {
      if (!this._enterDirectCue('dropTarget')) return;
      const ctx = this._getReadyContext();
      if (!ctx) return;

      const p = payload || {};
      const idx = ((Math.floor(Number(p.index) || 0) % 3) + 3) % 3;
      const comboSteps = clamp(Math.floor((Number(p.combo) || 1) - 1), 0, 8);
      const freq = safeFreq(DROP_TARGET_BASE_HZ[idx] * semitoneRatio(comboSteps));
      const now = ctx.currentTime || 0;

      // Mechanical drop-plate clack
      this._playNoise(ctx, {
        startTime: now,
        duration: 0.024,
        attack: 0.001,
        filterType: 'bandpass',
        filterFreqStart: 1680,
        filterQ: 2.5,
        gainPeak: 0.25,
        pan: -0.25,
      });
      this._playTone(ctx, {
        startTime: now,
        duration: 0.036,
        attack: 0.002,
        type: 'triangle',
        freqStart: 245,
        freqEnd: 88,
        gainPeak: 0.22,
        pan: -0.25,
      });

      // Bright square + triangle arcade hit
      this._playTone(ctx, {
        startTime: now + 0.004,
        duration: 0.145,
        attack: 0.003,
        type: 'square',
        freqStart: freq,
        freqEnd: freq * 1.02,
        filterType: 'lowpass',
        filterFreqStart: 2900,
        filterFreqEnd: 880,
        filterQ: 2.0,
        gainPeak: 0.14,
        pan: -0.22,
      });
      this._playTone(ctx, {
        startTime: now + 0.004,
        duration: 0.15,
        attack: 0.003,
        type: 'triangle',
        freqStart: freq * 1.5,
        gainPeak: 0.13,
        pan: -0.22,
      });
    }

    /**
     * Bold futuristic synth power chord sweep + ascending 5-note cyber fanfare!
     */
    playBankClear(payload) {
      if (!this._enterDirectCue('bankClear')) return;
      const ctx = this._getReadyContext();
      if (!ctx) return;

      const p = payload || {};
      const repeatLift = clamp((Math.floor(Number(p.clears) || 1) - 1) * 2, 0, 4);
      const ratio = semitoneRatio(repeatLift);
      const now = ctx.currentTime || 0;

      // Ascending 5-note cyber fanfare
      for (let i = 0; i < BANK_CLEAR_FANFARE_HZ.length; i++) {
        const t = now + i * 0.06;
        const f = safeFreq(BANK_CLEAR_FANFARE_HZ[i] * ratio);
        const isFinal = i === BANK_CLEAR_FANFARE_HZ.length - 1;
        this._playTone(ctx, {
          startTime: t,
          duration: isFinal ? 0.36 : 0.14,
          attack: 0.004,
          type: 'triangle',
          freqStart: f,
          gainPeak: isFinal ? 0.23 : 0.18,
        });
        this._playTone(ctx, {
          startTime: t,
          duration: isFinal ? 0.34 : 0.12,
          attack: 0.004,
          type: 'sawtooth',
          freqStart: f,
          detune: 6,
          filterType: 'lowpass',
          filterFreqStart: 2800,
          filterFreqEnd: 950,
          gainPeak: isFinal ? 0.11 : 0.08,
        });
      }

      // Futuristic power chord sweep underneath the climax (root + fifth + octave)
      const chordStart = now + 0.18;
      const rootHz = 293.66 * ratio; // D4
      const chordFreqs = [rootHz, rootHz * 1.5, rootHz * 2.0];
      for (let c = 0; c < chordFreqs.length; c++) {
        this._playTone(ctx, {
          startTime: chordStart,
          duration: 0.44,
          attack: 0.025,
          type: 'sawtooth',
          freqStart: chordFreqs[c],
          detune: c === 1 ? -7 : 7,
          filterType: 'lowpass',
          filterFreqStart: 850,
          filterFreqEnd: 3800,
          filterQ: 2.4,
          gainPeak: 0.095,
        });
      }
    }

    /**
     * Electrifying arcade Multiball dual-oscillator siren sweep + triumphant sparkling arpeggio
     * (even brighter high sparkle when payload.jackpot is true).
     */
    playMultiball(payload) {
      if (!this._enterDirectCue('multiball')) return;
      const ctx = this._getReadyContext();
      if (!ctx) return;

      const p = payload || {};
      const isJackpot = !!p.jackpot;
      const now = ctx.currentTime || 0;

      // 1. Deep arcade cabinet release impact
      this._playTone(ctx, {
        startTime: now,
        duration: 0.22,
        attack: 0.004,
        type: 'sine',
        freqStart: 120,
        freqEnd: 42,
        gainPeak: 0.30,
      });

      // 2. Dual detuned oscillator siren sweep (two rising surges)
      const sirenDetunes = [-9, 9];
      for (let d = 0; d < sirenDetunes.length; d++) {
        this._playTone(ctx, {
          startTime: now,
          duration: 0.22,
          attack: 0.012,
          type: 'sawtooth',
          freqStart: isJackpot ? 440 : 320,
          freqEnd: isJackpot ? 1320 : 940,
          detune: sirenDetunes[d],
          filterType: 'bandpass',
          filterFreqStart: isJackpot ? 1200 : 880,
          filterFreqEnd: isJackpot ? 3600 : 2800,
          filterQ: 2.2,
          gainPeak: 0.14,
          pan: d === 0 ? -0.22 : 0.22,
        });
        this._playTone(ctx, {
          startTime: now + 0.19,
          duration: 0.26,
          attack: 0.01,
          type: 'sawtooth',
          freqStart: isJackpot ? 660 : 480,
          freqEnd: isJackpot ? 1760 : 1240,
          detune: sirenDetunes[d],
          filterType: 'bandpass',
          filterFreqStart: isJackpot ? 1600 : 1100,
          filterFreqEnd: isJackpot ? 4400 : 3300,
          filterQ: 2.0,
          gainPeak: 0.14,
          pan: d === 0 ? 0.22 : -0.22,
        });
      }

      // 3. Triumphant sparkling cyber arpeggio
      const arpNotes = isJackpot
        ? [783.99, 987.77, 1174.66, 1567.98, 1975.53, 2349.32, 3135.96]
        : [523.25, 659.25, 783.99, 1046.50, 1318.51, 1567.98];

      for (let i = 0; i < arpNotes.length; i++) {
        const t = now + 0.11 + i * 0.052;
        const isLast = i === arpNotes.length - 1;
        const f = safeFreq(arpNotes[i]);
        this._playTone(ctx, {
          startTime: t,
          duration: isLast ? 0.38 : 0.16,
          attack: 0.004,
          type: 'triangle',
          freqStart: f,
          gainPeak: isLast ? 0.22 : 0.17,
          pan: ((i % 3) - 1) * 0.22,
        });

        // High sparkle shimmer
        this._playTone(ctx, {
          startTime: t + 0.01,
          duration: isLast ? 0.34 : 0.12,
          attack: 0.003,
          type: 'sine',
          freqStart: safeFreq(f * (isJackpot ? 2.0 : 1.5)),
          gainPeak: isJackpot ? 0.11 : 0.075,
          pan: ((i % 3) - 1) * -0.2,
        });
      }
    }

    /**
     * Golden resonant FM/harmonic laser chime + shimmering fifth.
     */
    playPowerTarget(payload) {
      if (!this._enterDirectCue('powerTarget')) return;
      const ctx = this._getReadyContext();
      if (!ctx) return;

      const p = payload || {};
      const comboStep = clamp(Math.floor((Number(p.combo) || 1) - 1), 0, 7);
      const baseHz = safeFreq(659.25 * semitoneRatio(pentatonicSemitoneOffset(comboStep)));
      const now = ctx.currentTime || 0;

      // True 2-operator Web Audio FM golden chime
      try {
        const duration = 0.28;
        const end = now + duration;
        const stopTime = end + 0.015;

        const carrier = ctx.createOscillator();
        const modulator = ctx.createOscillator();
        const modGain = ctx.createGain();
        const outGain = ctx.createGain();
        const nodes = [carrier, modulator, modGain, outGain];

        carrier.type = 'sine';
        carrier.frequency.setValueAtTime(baseHz, now);

        modulator.type = 'sine';
        modulator.frequency.setValueAtTime(safeFreq(baseHz * 2.0), now);

        // FM modulation index decays quickly for resonant metallic laser-bell bloom
        modGain.gain.setValueAtTime(Math.max(MIN_EXP, baseHz * 1.75), now);
        modGain.gain.exponentialRampToValueAtTime(MIN_EXP, now + 0.18);

        outGain.gain.setValueAtTime(MIN_EXP, now);
        outGain.gain.linearRampToValueAtTime(0.24, now + 0.004);
        outGain.gain.exponentialRampToValueAtTime(MIN_EXP, end);

        modulator.connect(modGain);
        modGain.connect(carrier.frequency);
        carrier.connect(outGain);
        this._connectOutput(ctx, outGain, 0.24, nodes);
        this._bindCleanup(carrier, nodes);

        modulator.start(now);
        carrier.start(now);
        modulator.stop(stopTime);
        carrier.stop(stopTime);
      } catch (_err) {
        // Fallback harmonic chime if FM param modulation is restricted
        this._playTone(ctx, {
          startTime: now,
          duration: 0.26,
          type: 'triangle',
          freqStart: baseHz,
          gainPeak: 0.24,
          pan: 0.24,
        });
      }

      // Shimmering golden fifth
      this._playTone(ctx, {
        startTime: now + 0.024,
        duration: 0.26,
        attack: 0.005,
        type: 'sine',
        freqStart: safeFreq(baseHz * 1.5),
        freqEnd: safeFreq(baseHz * 1.515),
        gainPeak: 0.14,
        pan: 0.24,
      });

      // Crisp laser onset chirp
      this._playTone(ctx, {
        startTime: now,
        duration: 0.04,
        attack: 0.002,
        type: 'triangle',
        freqStart: safeFreq(baseHz * 2.4),
        freqEnd: baseHz,
        gainPeak: 0.11,
        pan: 0.24,
      });
    }

    /**
     * Physical wooden/metal arcade cabinet thump (lowpass noise burst + deep 82Hz -> 36Hz sine thud).
     */
    playNudge(payload) {
      if (!this._enterDirectCue('nudge')) return;
      const ctx = this._getReadyContext();
      if (!ctx) return;

      const p = payload || {};
      const pan = clamp((Number(p.dirX) || 0) * 0.25, -0.25, 0.25);
      const now = ctx.currentTime || 0;

      // Deep cabinet body thud (82Hz -> 36Hz)
      this._playTone(ctx, {
        startTime: now,
        duration: 0.125,
        attack: 0.003,
        type: 'sine',
        freqStart: 82,
        freqEnd: 36,
        gainPeak: 0.46,
        pan: pan,
      });

      // Lowpass wooden/metal cabinet impact noise burst
      this._playNoise(ctx, {
        startTime: now,
        duration: 0.075,
        attack: 0.002,
        filterType: 'lowpass',
        filterFreqStart: 390,
        filterFreqEnd: 115,
        filterQ: 1.5,
        gainPeak: 0.34,
        pan: pan,
      });

      // Subtle internal glass/spring cabinet rattle
      this._playNoise(ctx, {
        startTime: now + 0.012,
        duration: 0.042,
        attack: 0.003,
        filterType: 'bandpass',
        filterFreqStart: 780,
        filterQ: 3.0,
        gainPeak: 0.10,
        pan: pan,
      });
    }

    /**
     * Classic unmistakable arcade tilt warning buzz (dual detuned sawtooth 145Hz & 152Hz).
     */
    playTiltWarning(payload) {
      if (!this._enterDirectCue('tiltWarning')) return;
      const ctx = this._getReadyContext();
      if (!ctx) return;

      const now = ctx.currentTime || 0;
      const pulses = [
        { offset: 0.00, dur: 0.145 },
        { offset: 0.175, dur: 0.21 },
      ];

      // Mechanical tilt-bob relay click
      this._playNoise(ctx, {
        startTime: now,
        duration: 0.018,
        attack: 0.001,
        filterType: 'bandpass',
        filterFreqStart: 1150,
        filterQ: 2.5,
        gainPeak: 0.18,
      });

      for (let i = 0; i < pulses.length; i++) {
        const start = now + pulses[i].offset;
        const dur = pulses[i].dur;
        const freqs = [145, 152];
        for (let f = 0; f < freqs.length; f++) {
          this._playTone(ctx, {
            startTime: start,
            duration: dur,
            attack: 0.005,
            holdTime: dur * 0.65,
            type: 'sawtooth',
            freqStart: freqs[f],
            filterType: 'lowpass',
            filterFreqStart: 940,
            filterQ: 2.0,
            gainPeak: 0.19,
            pan: f === 0 ? -0.15 : 0.15,
          });
        }
      }
    }

    /**
     * Retro descending cyber power-down sweep (380Hz -> 62Hz filtered sawtooth + soft sub drop).
     */
    playDrain(payload) {
      if (!this._enterDirectCue('drain')) return;
      const ctx = this._getReadyContext();
      if (!ctx) return;

      const now = ctx.currentTime || 0;

      // Primary filtered sawtooth power-down sweep (380Hz -> 62Hz)
      this._playTone(ctx, {
        startTime: now,
        duration: 0.36,
        attack: 0.008,
        type: 'sawtooth',
        freqStart: 380,
        freqEnd: 62,
        filterType: 'lowpass',
        filterFreqStart: 1650,
        filterFreqEnd: 175,
        filterQ: 2.4,
        gainPeak: 0.22,
      });

      // Soft sub-bass drop
      this._playTone(ctx, {
        startTime: now,
        duration: 0.38,
        attack: 0.01,
        type: 'sine',
        freqStart: 145,
        freqEnd: 44,
        gainPeak: 0.24,
      });

      // Subtle descending harmonic fade
      this._playTone(ctx, {
        startTime: now,
        duration: 0.24,
        attack: 0.006,
        type: 'triangle',
        freqStart: 570,
        freqEnd: 124,
        gainPeak: 0.085,
      });
    }

    /**
     * Dramatic 4-note descending retro arcade Game Over synth cadence
     * (A4 -> G4 -> F4 -> D4 with warm detuned synth tail).
     */
    playGameOver(payload) {
      if (!this._enterDirectCue('gameOver')) return;
      const ctx = this._getReadyContext();
      if (!ctx) return;

      const p = payload || {};
      const now = ctx.currentTime || 0;
      const offsets = [0.00, 0.20, 0.40, 0.62];
      const durations = [0.22, 0.22, 0.24, 0.80];

      for (let i = 0; i < GAME_OVER_NOTES_HZ.length; i++) {
        const t = now + offsets[i];
        const dur = durations[i];
        const freq = GAME_OVER_NOTES_HZ[i];
        const isLast = i === GAME_OVER_NOTES_HZ.length - 1;

        // Warm dual detuned retro sawtooth pair
        const detunes = [-8, 8];
        for (let d = 0; d < detunes.length; d++) {
          this._playTone(ctx, {
            startTime: t,
            duration: dur,
            attack: 0.012,
            holdTime: isLast ? 0.20 : dur * 0.35,
            type: 'sawtooth',
            freqStart: freq,
            detune: detunes[d],
            filterType: 'lowpass',
            filterFreqStart: isLast ? 1900 : 2100,
            filterFreqEnd: isLast ? 420 : 720,
            filterQ: 1.6,
            gainPeak: isLast ? 0.15 : 0.13,
            pan: d === 0 ? -0.18 : 0.18,
          });
        }

        // Warm triangle core
        this._playTone(ctx, {
          startTime: t,
          duration: dur,
          attack: 0.008,
          type: 'triangle',
          freqStart: freq,
          gainPeak: isLast ? 0.16 : 0.13,
        });

        // Deep sub-octave foundation on final D4 tail
        if (isLast) {
          this._playTone(ctx, {
            startTime: t,
            duration: dur * 1.05,
            attack: 0.018,
            type: 'sine',
            freqStart: freq * 0.5, // D3
            gainPeak: 0.20,
          });

          // Subtle celebratory high shimmer if the player just set a new high score
          if (p.isNewHighScore) {
            this._playTone(ctx, {
              startTime: t + 0.08,
              duration: 0.55,
              attack: 0.02,
              type: 'sine',
              freqStart: 880.00, // A5
              gainPeak: 0.075,
            });
            this._playTone(ctx, {
              startTime: t + 0.16,
              duration: 0.55,
              attack: 0.02,
              type: 'sine',
              freqStart: 1174.66, // D6
              gainPeak: 0.07,
            });
          }
        }
      }
    }
  }

  root.CyberAudio = {
    SoundEngine: SoundEngine,
    CUES: Object.keys(CUE_METHOD_MAP),
    PENTATONIC_SEMITONES: PENTATONIC_SEMITONES.slice(),
    DEFAULT_MASTER_VOLUME: DEFAULT_MASTER_VOLUME,
  };
})(typeof window !== 'undefined' ? window : globalThis);
