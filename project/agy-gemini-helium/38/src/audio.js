/* Procedural Web Audio API sound synthesizer for Suika Merge (zero external assets). */
(function (global) {
  'use strict';

  const PENTATONIC_HZ = Object.freeze([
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
  ]);

  const GRAND_SLAM_ARPEGGIO = Object.freeze([
    523.25,  // C5
    659.25,  // E5
    783.99,  // G5
    1046.5,  // C6
    1318.51, // E6
    1567.98, // G6
    2093.0,  // C7
  ]);

  const GRAND_SLAM_CHORD = Object.freeze([
    523.25,  // C5
    659.25,  // E5
    783.99,  // G5
    987.77,  // B5
    1174.66, // D6
    1567.98, // G6
  ]);

  const GAME_OVER_MARIMBA = Object.freeze([
    523.25, // C5
    493.88, // B4
    392.0,  // G4
    329.63, // E4
  ]);

  const BOUNCE_MIN_SPEED = 95;
  const BOUNCE_COOLDOWN_MS = 45;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function nowMs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  class SoundEngine {
    constructor(options) {
      const opts = options && typeof options === 'object' ? options : {};
      this._muted = Boolean(opts.muted);
      this._ctx = null;
      this._masterGain = null;
      this._outputNode = null;
      this._noiseBuffer = null;
      this._lastBounceMs = -Infinity;
      this._unlocked = false;
    }

    _getContextCtor() {
      return global.AudioContext || global.webkitAudioContext || null;
    }

    _ensureContext() {
      if (this._ctx) {
        if (this._ctx.state === 'closed') {
          this._ctx = null;
          this._masterGain = null;
          this._outputNode = null;
          this._noiseBuffer = null;
        } else {
          return this._ctx;
        }
      }

      const AudioCtx = this._getContextCtor();
      if (!AudioCtx) return null;

      try {
        const ctx = new AudioCtx();
        const master = ctx.createGain();
        master.gain.value = this._muted ? 0 : 0.8;

        if (typeof ctx.createDynamicsCompressor === 'function') {
          try {
            const comp = ctx.createDynamicsCompressor();
            comp.threshold.value = -12;
            comp.knee.value = 18;
            comp.ratio.value = 4;
            comp.attack.value = 0.004;
            comp.release.value = 0.14;
            master.connect(comp);
            comp.connect(ctx.destination);
          } catch (_) {
            master.connect(ctx.destination);
          }
        } else {
          master.connect(ctx.destination);
        }

        this._ctx = ctx;
        this._masterGain = master;
        this._outputNode = master;
        this._noiseBuffer = this._createNoiseBuffer(ctx);
        return ctx;
      } catch (_) {
        return null;
      }
    }

    _createNoiseBuffer(ctx) {
      try {
        if (typeof ctx.createBuffer !== 'function' || !ctx.sampleRate) return null;
        const length = Math.max(1, Math.floor(ctx.sampleRate * 0.25));
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        return buffer;
      } catch (_) {
        return null;
      }
    }

    _canPlay() {
      if (this._muted) return false;
      const ctx = this._ensureContext();
      if (!ctx || !this._outputNode) return false;
      if (ctx.state === 'closed' || ctx.state === 'suspended') return false;
      return true;
    }

    _safeStartStop(node, startAt, stopAt) {
      node.start(startAt);
      node.stop(stopAt);
    }

    _playNoiseBurst(ctx, t, duration, filterFreq, q, peakGain, endFilterFreq) {
      if (!this._noiseBuffer || typeof ctx.createBufferSource !== 'function') return;
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(Math.max(80, filterFreq), t);
      if (typeof endFilterFreq === 'number') {
        filter.frequency.exponentialRampToValueAtTime(Math.max(80, endFilterFreq), t + duration);
      }
      filter.Q.setValueAtTime(q, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(peakGain, t + Math.min(0.004, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this._outputNode);

      this._safeStartStop(src, t, t + duration + 0.015);
    }

    _playChimeNote(ctx, t, freq, peakGain, duration, waveType) {
      const osc = ctx.createOscillator();
      osc.type = waveType || 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const overtone = ctx.createOscillator();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(peakGain, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

      const overGain = ctx.createGain();
      overGain.gain.setValueAtTime(0.0001, t);
      overGain.gain.linearRampToValueAtTime(peakGain * 0.24, t + 0.004);
      overGain.gain.exponentialRampToValueAtTime(0.0001, t + duration * 0.48);

      osc.connect(gain);
      overtone.connect(overGain);
      overGain.connect(this._outputNode);
      gain.connect(this._outputNode);

      this._safeStartStop(osc, t, t + duration + 0.02);
      this._safeStartStop(overtone, t, t + duration * 0.5 + 0.02);
    }

    unlock() {
      try {
        const ctx = this._ensureContext();
        if (!ctx) return false;

        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          const p = ctx.resume();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        }

        if (!this._unlocked && typeof ctx.createBuffer === 'function' && typeof ctx.createBufferSource === 'function') {
          const silentBuf = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
          const src = ctx.createBufferSource();
          src.buffer = silentBuf;
          src.connect(ctx.destination);
          src.start(0);
          this._unlocked = true;
        }
        return true;
      } catch (_) {
        return false;
      }
    }

    setMuted(muted) {
      this._muted = Boolean(muted);
      if (this._masterGain && this._ctx) {
        try {
          const target = this._muted ? 0 : 0.8;
          if (typeof this._masterGain.gain.setTargetAtTime === 'function') {
            this._masterGain.gain.setTargetAtTime(target, this._ctx.currentTime || 0, 0.015);
          } else {
            this._masterGain.gain.value = target;
          }
        } catch (_) {
          // Ignore gain update errors on restricted audio contexts.
        }
      }
    }

    isMuted() {
      return this._muted;
    }

    toggleMute() {
      this.setMuted(!this._muted);
      return this._muted;
    }

    playDrop(level) {
      if (!this._canPlay()) return;
      try {
        const ctx = this._ctx;
        const t = ctx.currentTime;
        const lv = clamp(Number(level) || 1, 1, 11);
        const u = (lv - 1) / 10;

        // Soft tactile wood-bubble tick
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        const fStart = 390 - u * 145;
        const fEnd = 175 - u * 65;
        osc.frequency.setValueAtTime(fStart, t);
        osc.frequency.exponentialRampToValueAtTime(Math.max(60, fEnd), t + 0.068);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1150 - u * 380, t);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.14, t + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this._outputNode);
        this._safeStartStop(osc, t, t + 0.09);

        // Crisp subtle finger-release tap
        this._playNoiseBurst(ctx, t, 0.022, 1380 - u * 460, 2.8, 0.055);
      } catch (_) {
        // Never disrupt gameplay if Web Audio fails.
      }
    }

    playBounce(impactSpeed, level) {
      if (!Number.isFinite(impactSpeed) || impactSpeed < BOUNCE_MIN_SPEED) return;

      const tMs = nowMs();
      if (tMs - this._lastBounceMs < BOUNCE_COOLDOWN_MS) return;

      if (!this._canPlay()) return;
      this._lastBounceMs = tMs;

      try {
        const ctx = this._ctx;
        const t = ctx.currentTime;
        const lv = clamp(Number(level) || 1, 1, 11);
        const u = (lv - 1) / 10;
        const norm = clamp((impactSpeed - BOUNCE_MIN_SPEED) / 520, 0, 1);
        const vol = 0.032 + 0.14 * Math.pow(norm, 0.85);
        const dur = 0.06 + u * 0.036;

        // Soft low rounded thud
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        const fStart = 185 - u * 78 + norm * 32;
        const fEnd = Math.max(44, 68 - u * 24);
        osc.frequency.setValueAtTime(fStart, t);
        osc.frequency.exponentialRampToValueAtTime(fEnd, t + dur);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(vol, t + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.01);

        osc.connect(gain);
        gain.connect(this._outputNode);
        this._safeStartStop(osc, t, t + dur + 0.025);

        // Gentle woody shell knock only on harder bounces
        if (impactSpeed > 270) {
          this._playNoiseBurst(ctx, t, 0.018, 620 - u * 220, 1.8, vol * 0.22);
        }
      } catch (_) {
        // Ignore playback failure.
      }
    }

    playMerge(level, combo) {
      if (!this._canPlay()) return;
      try {
        const ctx = this._ctx;
        const t = ctx.currentTime;
        const lv = clamp(Number(level) || 1, 1, 11);
        const cb = Math.max(1, Number(combo) || 1);
        const u = (lv - 1) / 10;
        const comboLift = 1 + Math.min(cb - 1, 6) * 0.026;

        // Signature bubbly "啵!" pop:
        // level 1 grape: ~540 -> 880 Hz crisp bubble chirp
        // level 10/11 watermelon: ~135 -> 340 Hz lush resonant pop
        const startFreq = 540 * Math.pow(135 / 540, u) * comboLift;
        const peakFreq = 880 * Math.pow(340 / 880, u) * comboLift;
        const popDur = 0.095 + u * 0.068;
        const riseTime = popDur * 0.58;

        // Core liquid bubble chirp
        const body = ctx.createOscillator();
        body.type = 'sine';
        body.frequency.setValueAtTime(startFreq, t);
        body.frequency.exponentialRampToValueAtTime(peakFreq, t + riseTime);
        body.frequency.exponentialRampToValueAtTime(peakFreq * 0.87, t + popDur);

        const bodyGain = ctx.createGain();
        bodyGain.gain.setValueAtTime(0.0001, t);
        bodyGain.gain.linearRampToValueAtTime(0.28 + u * 0.06, t + 0.007);
        bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + popDur + 0.03);

        body.connect(bodyGain);
        bodyGain.connect(this._outputNode);
        this._safeStartStop(body, t, t + popDur + 0.045);

        // Soft warm harmonic layer (rounded octave/fifth shimmer)
        const harm = ctx.createOscillator();
        harm.type = 'triangle';
        harm.frequency.setValueAtTime(startFreq * 1.5, t);
        harm.frequency.exponentialRampToValueAtTime(peakFreq * 1.5, t + riseTime);

        const harmFilter = ctx.createBiquadFilter();
        harmFilter.type = 'lowpass';
        harmFilter.frequency.setValueAtTime(Math.min(4800, peakFreq * 2.5), t);

        const harmGain = ctx.createGain();
        harmGain.gain.setValueAtTime(0.0001, t);
        harmGain.gain.linearRampToValueAtTime(0.085, t + 0.006);
        harmGain.gain.exponentialRampToValueAtTime(0.0001, t + popDur * 0.88);

        harm.connect(harmFilter);
        harmFilter.connect(harmGain);
        harmGain.connect(this._outputNode);
        this._safeStartStop(harm, t, t + popDur + 0.02);

        // Plush low resonance for large fruits (peach -> watermelon)
        if (lv >= 7) {
          const sub = ctx.createOscillator();
          sub.type = 'sine';
          sub.frequency.setValueAtTime(Math.max(55, startFreq * 0.55), t);
          sub.frequency.exponentialRampToValueAtTime(Math.max(42, startFreq * 0.36), t + 0.19);

          const subGain = ctx.createGain();
          subGain.gain.setValueAtTime(0.0001, t);
          subGain.gain.linearRampToValueAtTime(0.16 + ((lv - 7) / 4) * 0.08, t + 0.008);
          subGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);

          sub.connect(subGain);
          subGain.connect(this._outputNode);
          this._safeStartStop(sub, t, t + 0.23);
        }

        // Crisp tiny mouth-pop transient
        this._playNoiseBurst(
          ctx,
          t,
          0.019,
          Math.min(4200, peakFreq * 1.9),
          2.6,
          0.095 + (1 - u) * 0.04
        );

        // Sparkling bright pentatonic shimmer chime on combo >= 2 or big fruit >= 7
        if (cb >= 2 || lv >= 7) {
          const baseIdx = clamp(
            Math.max(0, cb - 2) + (lv >= 9 ? 2 : lv >= 7 ? 1 : 0),
            0,
            PENTATONIC_HZ.length - 3
          );
          const noteCount = cb >= 4 || lv >= 9 ? 3 : 2;
          const sparkleVol = clamp(0.09 + (cb - 1) * 0.016 + (lv >= 7 ? 0.025 : 0), 0.09, 0.18);
          for (let i = 0; i < noteCount; i++) {
            const idx = Math.min(PENTATONIC_HZ.length - 1, baseIdx + i);
            this._playChimeNote(
              ctx,
              t + 0.024 + i * 0.042,
              PENTATONIC_HZ[idx],
              sparkleVol * (i === 0 ? 1 : 0.86 - i * 0.08),
              0.3 + i * 0.06,
              'sine'
            );
          }
        }
      } catch (_) {
        // Ignore playback failure.
      }
    }

    playGrandSlam() {
      if (!this._canPlay()) return;
      try {
        const ctx = this._ctx;
        const t = ctx.currentTime;

        // 1. Warm deep sub-boom
        const sub = ctx.createOscillator();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(125, t);
        sub.frequency.exponentialRampToValueAtTime(42, t + 0.54);

        const subGain = ctx.createGain();
        subGain.gain.setValueAtTime(0.0001, t);
        subGain.gain.linearRampToValueAtTime(0.36, t + 0.012);
        subGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);

        sub.connect(subGain);
        subGain.connect(this._outputNode);
        this._safeStartStop(sub, t, t + 0.63);

        // 2. Lush giant watermelon pop burst
        const pop = ctx.createOscillator();
        pop.type = 'sine';
        pop.frequency.setValueAtTime(132, t);
        pop.frequency.exponentialRampToValueAtTime(385, t + 0.11);
        pop.frequency.exponentialRampToValueAtTime(220, t + 0.24);

        const popGain = ctx.createGain();
        popGain.gain.setValueAtTime(0.0001, t);
        popGain.gain.linearRampToValueAtTime(0.28, t + 0.008);
        popGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.27);

        pop.connect(popGain);
        popGain.connect(this._outputNode);
        this._safeStartStop(pop, t, t + 0.3);

        // Juicy splash noise sweep
        this._playNoiseBurst(ctx, t, 0.22, 1850, 1.3, 0.14, 520);

        // 3. Sparkling ascending celebratory major/pentatonic arpeggio
        for (let i = 0; i < GRAND_SLAM_ARPEGGIO.length; i++) {
          this._playChimeNote(
            ctx,
            t + 0.045 + i * 0.056,
            GRAND_SLAM_ARPEGGIO[i],
            0.135 + (i === GRAND_SLAM_ARPEGGIO.length - 1 ? 0.03 : 0),
            0.46 + i * 0.06,
            i >= 4 ? 'triangle' : 'sine'
          );
        }

        // 4. Joyful warm shimmer chord swelling at the crest
        const chordStart = t + 0.34;
        for (let i = 0; i < GRAND_SLAM_CHORD.length; i++) {
          const osc = ctx.createOscillator();
          osc.type = i % 2 === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(GRAND_SLAM_CHORD[i], chordStart);

          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.0001, chordStart);
          gain.gain.linearRampToValueAtTime(0.068, chordStart + 0.045);
          gain.gain.exponentialRampToValueAtTime(0.0001, chordStart + 0.98);

          osc.connect(gain);
          gain.connect(this._outputNode);
          this._safeStartStop(osc, chordStart, chordStart + 1.02);
        }
      } catch (_) {
        // Ignore playback failure.
      }
    }

    playWarningTick(secondsLeft) {
      if (!this._canPlay()) return;
      try {
        const ctx = this._ctx;
        const t = ctx.currentTime;
        const sec = clamp(Math.round(Number(secondsLeft) || 3), 1, 3);
        const urgency = (4 - sec) / 3; // 0.33, 0.67, 1.0

        const triggerPulse = (at, pitchMult, gainMult) => {
          // Crisp wood tick
          const wood = ctx.createOscillator();
          wood.type = 'triangle';
          const baseFreq = (sec === 1 ? 760 : sec === 2 ? 640 : 540) * pitchMult;
          wood.frequency.setValueAtTime(baseFreq, at);
          wood.frequency.exponentialRampToValueAtTime(baseFreq * 0.82, at + 0.045);

          const woodGain = ctx.createGain();
          woodGain.gain.setValueAtTime(0.0001, at);
          woodGain.gain.linearRampToValueAtTime((0.1 + urgency * 0.05) * gainMult, at + 0.003);
          woodGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.072);

          wood.connect(woodGain);
          woodGain.connect(this._outputNode);
          this._safeStartStop(wood, at, at + 0.085);

          // Subtle heartbeat low pulse
          const thump = ctx.createOscillator();
          thump.type = 'sine';
          thump.frequency.setValueAtTime(118 + urgency * 26, at);
          thump.frequency.exponentialRampToValueAtTime(56, at + 0.085);

          const thumpGain = ctx.createGain();
          thumpGain.gain.setValueAtTime(0.0001, at);
          thumpGain.gain.linearRampToValueAtTime((0.085 + urgency * 0.045) * gainMult, at + 0.006);
          thumpGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.095);

          thump.connect(thumpGain);
          thumpGain.connect(this._outputNode);
          this._safeStartStop(thump, at, at + 0.11);
        };

        triggerPulse(t, 1.0, 1.0);
        if (sec === 1) {
          triggerPulse(t + 0.125, 1.12, 0.72);
        }
      } catch (_) {
        // Ignore playback failure.
      }
    }

    playGameOver() {
      if (!this._canPlay()) return;
      try {
        const ctx = this._ctx;
        const t = ctx.currentTime;

        // Gentle bittersweet descending warm marimba cascade
        for (let i = 0; i < GAME_OVER_MARIMBA.length; i++) {
          const noteAt = t + i * 0.135;
          const freq = GAME_OVER_MARIMBA[i];
          const dur = i === GAME_OVER_MARIMBA.length - 1 ? 0.95 : 0.58;

          const fund = ctx.createOscillator();
          fund.type = 'sine';
          fund.frequency.setValueAtTime(freq, noteAt);

          // Classic marimba 4th-harmonic mallet attack fading quickly
          const mallet = ctx.createOscillator();
          mallet.type = 'triangle';
          mallet.frequency.setValueAtTime(freq * 4, noteAt);

          const lpf = ctx.createBiquadFilter();
          lpf.type = 'lowpass';
          lpf.frequency.setValueAtTime(1600, noteAt);

          const fGain = ctx.createGain();
          fGain.gain.setValueAtTime(0.0001, noteAt);
          fGain.gain.linearRampToValueAtTime(0.16, noteAt + 0.008);
          fGain.gain.exponentialRampToValueAtTime(0.0001, noteAt + dur);

          const mGain = ctx.createGain();
          mGain.gain.setValueAtTime(0.0001, noteAt);
          mGain.gain.linearRampToValueAtTime(0.045, noteAt + 0.003);
          mGain.gain.exponentialRampToValueAtTime(0.0001, noteAt + 0.042);

          fund.connect(lpf);
          lpf.connect(fGain);
          fGain.connect(this._outputNode);

          mallet.connect(mGain);
          mGain.connect(this._outputNode);

          this._safeStartStop(fund, noteAt, noteAt + dur + 0.03);
          this._safeStartStop(mallet, noteAt, noteAt + 0.06);
        }

        // Soft warm closing chord underneath (G3, C4, E4)
        const chordAt = t + GAME_OVER_MARIMBA.length * 0.135 - 0.06;
        const closing = [196.0, 261.63, 329.63];
        for (let i = 0; i < closing.length; i++) {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(closing[i], chordAt);

          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.0001, chordAt);
          gain.gain.linearRampToValueAtTime(0.065, chordAt + 0.04);
          gain.gain.exponentialRampToValueAtTime(0.0001, chordAt + 1.15);

          osc.connect(gain);
          gain.connect(this._outputNode);
          this._safeStartStop(osc, chordAt, chordAt + 1.2);
        }
      } catch (_) {
        // Ignore playback failure.
      }
    }
  }

  const api = { SoundEngine };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.SuikaAudio = api;
})(typeof window !== 'undefined' ? window : globalThis);
