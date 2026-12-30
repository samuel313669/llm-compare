(function (global) {
  'use strict';

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function safeStop(node, when) {
    if (!node) return;
    try {
      if (typeof node.stop === 'function') {
        if (when !== undefined) {
          node.stop(when);
        } else {
          node.stop();
        }
      }
    } catch (_) {
      // Ignore already-stopped or invalid state errors
    }
  }

  function safeDisconnect(node) {
    if (!node) return;
    try {
      if (typeof node.disconnect === 'function') {
        node.disconnect();
      }
    } catch (_) {
      // Ignore disconnect errors
    }
  }

  // Warm midnight jazz progression (Dm9 -> G13 -> Cmaj9 -> Am9)
  const BGM_CHORDS = [
    [146.83, 174.61, 220.00, 261.63, 329.63], // Dm9
    [98.00, 174.61, 220.00, 246.94, 329.63],  // G13
    [130.81, 164.81, 196.00, 246.94, 293.66], // Cmaj9
    [110.00, 196.00, 246.94, 261.63, 329.63], // Am9
  ];

  const BGM_TARGET_GAIN = 0.052;
  const BGM_CHORD_INTERVAL_MS = 5600;

  class BarAudio {
    constructor() {
      this.enabled = true;
      this.bgmEnabled = false;

      this._ctx = null;
      this._master = null;
      this._sfxGain = null;
      this._bgmGain = null;

      this._whiteNoiseBuffer = null;
      this._pinkNoiseBuffer = null;
      this._crackleBuffer = null;

      this._pourNodes = null;
      this._pourFill = 0;

      this._bgmTimer = null;
      this._bgmCrackleNodes = null;
      this._bgmChordIndex = 0;
      this._bgmSessionId = 0;
    }

    _ensureContext() {
      try {
        if (this._ctx) {
          if (this._ctx.state === 'closed') {
            this._ctx = null;
            this._master = null;
            this._sfxGain = null;
            this._bgmGain = null;
            this._whiteNoiseBuffer = null;
            this._pinkNoiseBuffer = null;
            this._crackleBuffer = null;
          } else {
            return this._ctx;
          }
        }

        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (typeof AudioCtx !== 'function') {
          return null;
        }

        const ctx = new AudioCtx();
        const master = typeof ctx.createDynamicsCompressor === 'function'
          ? ctx.createDynamicsCompressor()
          : ctx.createGain();

        if (master.threshold) {
          master.threshold.value = -12;
          master.knee.value = 18;
          master.ratio.value = 4;
          master.attack.value = 0.005;
          master.release.value = 0.14;
        }

        const sfxGain = ctx.createGain();
        sfxGain.gain.value = 0.85;

        const bgmGain = ctx.createGain();
        bgmGain.gain.value = 0.0001;

        sfxGain.connect(master);
        bgmGain.connect(master);
        master.connect(ctx.destination);

        this._ctx = ctx;
        this._master = master;
        this._sfxGain = sfxGain;
        this._bgmGain = bgmGain;
        this._createNoiseBuffers(ctx);

        return ctx;
      } catch (_) {
        return null;
      }
    }

    _createNoiseBuffers(ctx) {
      try {
        const sr = ctx.sampleRate || 44100;

        // 2s white noise
        const whiteLen = Math.floor(sr * 2.0);
        const whiteBuf = ctx.createBuffer(1, whiteLen, sr);
        const whiteData = whiteBuf.getChannelData(0);
        for (let i = 0; i < whiteLen; i++) {
          whiteData[i] = Math.random() * 2 - 1;
        }
        this._whiteNoiseBuffer = whiteBuf;

        // 2s warm pink-ish noise (Paul Kellet approximation)
        const pinkLen = Math.floor(sr * 2.0);
        const pinkBuf = ctx.createBuffer(1, pinkLen, sr);
        const pinkData = pinkBuf.getChannelData(0);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        let b3 = 0;
        let b4 = 0;
        let b5 = 0;
        let b6 = 0;
        for (let i = 0; i < pinkLen; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          const out = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
          pinkData[i] = clamp(out, -1, 1);
          b6 = white * 0.115926;
        }
        this._pinkNoiseBuffer = pinkBuf;

        // 3.5s ultra-subtle vinyl crackle whisper buffer
        const crackleLen = Math.floor(sr * 3.5);
        const crackleBuf = ctx.createBuffer(1, crackleLen, sr);
        const crackleData = crackleBuf.getChannelData(0);
        let smooth = 0;
        for (let i = 0; i < crackleLen; i++) {
          const w = Math.random() * 2 - 1;
          smooth = smooth * 0.88 + w * 0.12;
          let sample = smooth * 0.22;
          // Sparse delicate dust ticks
          if (Math.random() < 0.00055) {
            sample += (Math.random() * 2 - 1) * (0.28 + Math.random() * 0.42);
          } else if (Math.random() < 0.0018) {
            sample += (Math.random() * 2 - 1) * 0.09;
          }
          crackleData[i] = clamp(sample, -1, 1);
        }
        this._crackleBuffer = crackleBuf;
      } catch (_) {
        // Noise buffers remain null; callers check before use
      }
    }

    _prepareSfx() {
      if (!this.enabled) return null;
      const ctx = this._ensureContext();
      if (!ctx) return null;
      try {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          const p = ctx.resume();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {});
          }
        }
      } catch (_) {
        // Ignore resume errors
      }
      return ctx;
    }

    _makeNoiseSource(ctx, buffer, loop) {
      if (!buffer) return null;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = Boolean(loop);
      return src;
    }

    _scheduleNoiseBurst(ctx, opts) {
      const buffer = opts.buffer || this._whiteNoiseBuffer;
      if (!buffer) return;
      const now = opts.when !== undefined ? opts.when : ctx.currentTime;
      const dur = Math.max(0.01, opts.duration || 0.08);
      const gainVal = opts.gain !== undefined ? opts.gain : 0.1;

      const src = this._makeNoiseSource(ctx, buffer, true);
      if (!src) return;

      const filter = ctx.createBiquadFilter();
      filter.type = opts.filterType || 'bandpass';
      filter.frequency.setValueAtTime(opts.freqStart || 1500, now);
      if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), now + dur);
      }
      if (opts.q !== undefined) {
        filter.Q.setValueAtTime(opts.q, now);
      }

      const env = ctx.createGain();
      const attack = Math.min(dur * 0.45, opts.attack !== undefined ? opts.attack : 0.006);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(Math.max(0.0002, gainVal), now + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(filter);
      filter.connect(env);
      env.connect(opts.dest || this._sfxGain);

      const maxOffset = Math.max(0, buffer.duration - dur - 0.02);
      const offset = opts.offset !== undefined ? opts.offset : Math.random() * maxOffset;
      src.start(now, offset, dur + 0.03);
      src.onended = () => {
        safeDisconnect(src);
        safeDisconnect(filter);
        safeDisconnect(env);
      };
    }

    _scheduleTone(ctx, opts) {
      const now = opts.when !== undefined ? opts.when : ctx.currentTime;
      const dur = Math.max(0.015, opts.duration || 0.18);
      const osc = ctx.createOscillator();
      osc.type = opts.type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, opts.freqStart || 440), now);
      if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), now + dur);
      }

      let tail = osc;
      let filter = null;
      if (opts.filterFreq) {
        filter = ctx.createBiquadFilter();
        filter.type = opts.filterType || 'lowpass';
        filter.frequency.setValueAtTime(opts.filterFreq, now);
        if (opts.filterQ !== undefined) {
          filter.Q.setValueAtTime(opts.filterQ, now);
        }
        osc.connect(filter);
        tail = filter;
      }

      const env = ctx.createGain();
      const attack = Math.min(dur * 0.45, opts.attack !== undefined ? opts.attack : 0.004);
      const peak = Math.max(0.0002, opts.gain !== undefined ? opts.gain : 0.1);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      tail.connect(env);
      env.connect(opts.dest || this._sfxGain);

      osc.start(now);
      osc.stop(now + dur + 0.03);
      osc.onended = () => {
        safeDisconnect(osc);
        safeDisconnect(filter);
        safeDisconnect(env);
      };
    }

    unlock() {
      try {
        const ctx = this._ensureContext();
        if (!ctx) return false;
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          const p = ctx.resume();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {});
          }
        }
        if (this.bgmEnabled && !this._bgmTimer) {
          this._startBgmInternal(ctx);
        }
        return true;
      } catch (_) {
        return false;
      }
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag);
      if (!this.enabled) {
        this.stopPour();
      }
    }

    toggleBgm() {
      try {
        this.bgmEnabled = !this.bgmEnabled;
        if (this.bgmEnabled) {
          const ctx = this._ensureContext();
          if (ctx) {
            if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
              const p = ctx.resume();
              if (p && typeof p.catch === 'function') {
                p.catch(() => {});
              }
            }
            this._startBgmInternal(ctx);
          }
        } else {
          this._stopBgmInternal();
        }
      } catch (_) {
        // Never throw
      }
      return this.bgmEnabled;
    }

    _startBgmInternal(ctx) {
      try {
        this._clearBgmTimers();
        const sessionId = ++this._bgmSessionId;
        const now = ctx.currentTime;

        // Smooth fade in of master BGM bus to subtle ~0.052 level
        this._bgmGain.gain.cancelScheduledValues(now);
        this._bgmGain.gain.setValueAtTime(Math.max(0.0001, this._bgmGain.gain.value || 0.0001), now);
        this._bgmGain.gain.exponentialRampToValueAtTime(BGM_TARGET_GAIN, now + 0.95);

        // Start ultra-subtle vinyl crackle whisper loop if not already running
        if (!this._bgmCrackleNodes && this._crackleBuffer) {
          const src = this._makeNoiseSource(ctx, this._crackleBuffer, true);
          const hp = ctx.createBiquadFilter();
          hp.type = 'bandpass';
          hp.frequency.setValueAtTime(2150, now);
          hp.Q.setValueAtTime(0.75, now);

          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(4600, now);

          const crackleGain = ctx.createGain();
          crackleGain.gain.setValueAtTime(0.22, now);

          src.connect(hp);
          hp.connect(lp);
          lp.connect(crackleGain);
          crackleGain.connect(this._bgmGain);
          src.start(now, Math.random() * 1.5);

          this._bgmCrackleNodes = { src, hp, lp, crackleGain };
        }

        // Play first jazz minor-9th chord pad immediately and loop softly
        this._playBgmChord(ctx, sessionId);
        this._bgmTimer = setInterval(() => {
          if (!this.bgmEnabled || sessionId !== this._bgmSessionId) {
            this._clearBgmTimers();
            return;
          }
          try {
            if (this._ctx && this._ctx.state !== 'closed') {
              this._playBgmChord(this._ctx, sessionId);
            }
          } catch (_) {
            // Keep silent on transient errors
          }
        }, BGM_CHORD_INTERVAL_MS);
      } catch (_) {
        // Never throw
      }
    }

    _playBgmChord(ctx, sessionId) {
      if (!this.bgmEnabled || sessionId !== this._bgmSessionId) return;
      try {
        const chord = BGM_CHORDS[this._bgmChordIndex % BGM_CHORDS.length];
        this._bgmChordIndex = (this._bgmChordIndex + 1) % BGM_CHORDS.length;

        const now = ctx.currentTime;
        const chordDur = 6.9; // Overlaps slightly with 5.6s cadence for lush pad crossfade

        const padFilter = ctx.createBiquadFilter();
        padFilter.type = 'lowpass';
        padFilter.frequency.setValueAtTime(520, now);
        padFilter.frequency.exponentialRampToValueAtTime(860, now + 1.4);
        padFilter.frequency.exponentialRampToValueAtTime(480, now + chordDur);
        padFilter.Q.setValueAtTime(0.85, now);

        const chordBus = ctx.createGain();
        chordBus.gain.setValueAtTime(0.0001, now);
        chordBus.gain.linearRampToValueAtTime(0.88, now + 1.15);
        chordBus.gain.linearRampToValueAtTime(0.76, now + 3.2);
        chordBus.gain.exponentialRampToValueAtTime(0.0001, now + chordDur);

        padFilter.connect(chordBus);
        chordBus.connect(this._bgmGain);

        const perVoice = 0.24 / Math.max(1, chord.length);

        chord.forEach((freq, idx) => {
          const stagger = idx * 0.055; // Subtle gentle Rhodes roll
          const t0 = now + stagger;

          // Warm sine body
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t0);
          osc.detune.setValueAtTime((idx % 2 === 0 ? -1 : 1) * (2.5 + idx * 0.8), t0);

          const vGain = ctx.createGain();
          vGain.gain.setValueAtTime(perVoice, t0);
          osc.connect(vGain);
          vGain.connect(padFilter);

          osc.start(t0);
          osc.stop(t0 + chordDur + 0.08);
          osc.onended = () => {
            safeDisconnect(osc);
            safeDisconnect(vGain);
          };

          // Soft muted triangle warmth for Rhodes timbre
          const overtone = ctx.createOscillator();
          overtone.type = 'triangle';
          overtone.frequency.setValueAtTime(freq * 2, t0);
          overtone.detune.setValueAtTime((idx % 2 === 0 ? 1 : -1) * 3.0, t0);

          const oGain = ctx.createGain();
          oGain.gain.setValueAtTime(0.0001, t0);
          oGain.gain.linearRampToValueAtTime(perVoice * 0.26, t0 + 0.09);
          oGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.4);

          overtone.connect(oGain);
          oGain.connect(padFilter);

          overtone.start(t0);
          overtone.stop(t0 + 2.5);
          overtone.onended = () => {
            safeDisconnect(overtone);
            safeDisconnect(oGain);
          };
        });

        setTimeout(() => {
          safeDisconnect(padFilter);
          safeDisconnect(chordBus);
        }, Math.ceil((chordDur + 0.6) * 1000));
      } catch (_) {
        // Never throw
      }
    }

    _clearBgmTimers() {
      if (this._bgmTimer !== null) {
        clearInterval(this._bgmTimer);
        this._bgmTimer = null;
      }
    }

    _stopBgmInternal() {
      try {
        this._bgmSessionId += 1;
        this._clearBgmTimers();

        const ctx = this._ctx;
        const crackleRef = this._bgmCrackleNodes;
        this._bgmCrackleNodes = null;

        if (ctx && this._bgmGain) {
          const now = ctx.currentTime;
          this._bgmGain.gain.cancelScheduledValues(now);
          this._bgmGain.gain.setValueAtTime(Math.max(0.0001, this._bgmGain.gain.value || 0.0001), now);
          this._bgmGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
        }

        if (crackleRef) {
          const stopWhen = ctx ? ctx.currentTime + 0.5 : undefined;
          safeStop(crackleRef.src, stopWhen);
          setTimeout(() => {
            safeDisconnect(crackleRef.src);
            safeDisconnect(crackleRef.hp);
            safeDisconnect(crackleRef.lp);
            safeDisconnect(crackleRef.crackleGain);
          }, 560);
        }
      } catch (_) {
        // Never throw
      }
    }

    startPour(ingredient) {
      this.stopPour();
      const ctx = this._prepareSfx();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        const carb = clamp(Number(ingredient && ingredient.carbonation) || 0, 0, 1);
        const flowRate = clamp(Number(ingredient && ingredient.flowRate) || 32, 8, 70);
        const flowFactor = clamp((flowRate - 10) / 50, 0.25, 1.0);
        const isDropper = flowRate <= 16;

        const outGain = ctx.createGain();
        outGain.gain.setValueAtTime(0.0001, now);
        outGain.gain.linearRampToValueAtTime(1.0, now + 0.08);
        outGain.connect(this._sfxGain);

        const nodes = {
          outGain,
          carb,
          isDropper,
          sources: [],
          all: [outGain],
        };

        // 1. Continuous soft liquid pour body (bandpass-filtered warm noise)
        if (this._pinkNoiseBuffer) {
          const liquidSrc = this._makeNoiseSource(ctx, this._pinkNoiseBuffer, true);
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(isDropper ? 620 : 390, now);
          bp.Q.setValueAtTime(isDropper ? 4.2 : 2.5, now);

          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(2600 + carb * 1600, now);

          const liquidGain = ctx.createGain();
          liquidGain.gain.setValueAtTime(0.11 + flowFactor * 0.09, now);

          liquidSrc.connect(bp);
          bp.connect(lp);
          lp.connect(liquidGain);
          liquidGain.connect(outGain);
          liquidSrc.start(now, Math.random() * 1.2);

          nodes.liquidBp = bp;
          nodes.liquidLp = lp;
          nodes.sources.push(liquidSrc);
          nodes.all.push(liquidSrc, bp, lp, liquidGain);
        }

        // 2. Gentle modulated bubbly cavity oscillator
        const bubbleOsc = ctx.createOscillator();
        bubbleOsc.type = 'sine';
        bubbleOsc.frequency.setValueAtTime(isDropper ? 440 : 210, now);

        const bubbleLfo = ctx.createOscillator();
        bubbleLfo.type = 'triangle';
        bubbleLfo.frequency.setValueAtTime(isDropper ? 4.2 : 7.8 + carb * 2.5, now);

        const lfoDepth = ctx.createGain();
        lfoDepth.gain.setValueAtTime(isDropper ? 75 : 58 + carb * 26, now);

        const bubbleGain = ctx.createGain();
        bubbleGain.gain.setValueAtTime(isDropper ? 0.015 : 0.022 + flowFactor * 0.012, now);

        // Soft amplitude ripple LFO for realistic liquid glug
        const ampLfo = ctx.createOscillator();
        ampLfo.type = 'sine';
        ampLfo.frequency.setValueAtTime(isDropper ? 3.8 : 6.1, now);
        const ampDepth = ctx.createGain();
        ampDepth.gain.setValueAtTime(0.01, now);

        bubbleLfo.connect(lfoDepth);
        lfoDepth.connect(bubbleOsc.frequency);
        ampLfo.connect(ampDepth);
        ampDepth.connect(bubbleGain.gain);

        bubbleOsc.connect(bubbleGain);
        bubbleGain.connect(outGain);

        bubbleOsc.start(now);
        bubbleLfo.start(now);
        ampLfo.start(now);

        nodes.bubbleOsc = bubbleOsc;
        nodes.sources.push(bubbleOsc, bubbleLfo, ampLfo);
        nodes.all.push(bubbleOsc, bubbleLfo, lfoDepth, bubbleGain, ampLfo, ampDepth);

        // 3. Sparkling fizz layer for carbonated mixers (Tonic / Soda / Cola)
        if (carb > 0.05 && this._whiteNoiseBuffer) {
          const fizzSrc = this._makeNoiseSource(ctx, this._whiteNoiseBuffer, true);
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.setValueAtTime(3000, now);

          const fizzBp = ctx.createBiquadFilter();
          fizzBp.type = 'bandpass';
          fizzBp.frequency.setValueAtTime(5200, now);
          fizzBp.Q.setValueAtTime(0.85, now);

          const fizzGain = ctx.createGain();
          fizzGain.gain.setValueAtTime(0.055 * carb, now);

          const fizzLfo = ctx.createOscillator();
          fizzLfo.type = 'sine';
          fizzLfo.frequency.setValueAtTime(14.5, now);
          const fizzLfoDepth = ctx.createGain();
          fizzLfoDepth.gain.setValueAtTime(0.014 * carb, now);

          fizzLfo.connect(fizzLfoDepth);
          fizzLfoDepth.connect(fizzGain.gain);

          fizzSrc.connect(hp);
          hp.connect(fizzBp);
          fizzBp.connect(fizzGain);
          fizzGain.connect(outGain);

          fizzSrc.start(now, Math.random() * 1.4);
          fizzLfo.start(now);

          nodes.fizzBp = fizzBp;
          nodes.sources.push(fizzSrc, fizzLfo);
          nodes.all.push(fizzSrc, hp, fizzBp, fizzGain, fizzLfo, fizzLfoDepth);
        }

        this._pourNodes = nodes;
        this._pourFill = 0;
      } catch (_) {
        this._pourNodes = null;
      }
    }

    updatePour(fillFraction) {
      const f = clamp(Number(fillFraction) || 0, 0, 1);
      this._pourFill = f;
      const nodes = this._pourNodes;
      const ctx = this._ctx;
      if (!nodes || !ctx || ctx.state === 'closed') return;

      try {
        const now = ctx.currentTime;
        const baseFreq = nodes.isDropper ? 580 : 370;
        const ratio = nodes.isDropper ? 2.1 : 3.45;
        const targetFreq = baseFreq * Math.pow(ratio, f);

        if (nodes.liquidBp) {
          nodes.liquidBp.frequency.setTargetAtTime(targetFreq, now, 0.06);
          nodes.liquidBp.Q.setTargetAtTime((nodes.isDropper ? 4.0 : 2.4) + f * 1.9, now, 0.08);
        }
        if (nodes.liquidLp) {
          nodes.liquidLp.frequency.setTargetAtTime(2400 + f * 1700 + nodes.carb * 1400, now, 0.08);
        }
        if (nodes.bubbleOsc) {
          const bubbleTarget = (nodes.isDropper ? 420 : 200) + f * (nodes.isDropper ? 280 : 340);
          nodes.bubbleOsc.frequency.setTargetAtTime(bubbleTarget, now, 0.06);
        }
        if (nodes.fizzBp) {
          nodes.fizzBp.frequency.setTargetAtTime(4900 + f * 1900, now, 0.08);
        }
      } catch (_) {
        // Never throw
      }
    }

    stopPour() {
      const nodes = this._pourNodes;
      this._pourNodes = null;
      if (!nodes) return;

      try {
        const ctx = this._ctx;
        const now = ctx ? ctx.currentTime : 0;
        if (ctx && ctx.state !== 'closed') {
          nodes.outGain.gain.cancelScheduledValues(now);
          nodes.outGain.gain.setValueAtTime(Math.max(0.0001, nodes.outGain.gain.value || 0.5), now);
          nodes.outGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
          nodes.sources.forEach((src) => safeStop(src, now + 0.11));
        } else {
          nodes.sources.forEach((src) => safeStop(src));
        }
        setTimeout(() => {
          nodes.all.forEach((n) => safeDisconnect(n));
        }, 160);
      } catch (_) {
        // Never throw
      }
    }

    _scheduleIceClink(ctx, when, baseFreq, gainVal, dur) {
      // Crystalline inharmonic bell partials
      this._scheduleTone(ctx, {
        when,
        type: 'sine',
        freqStart: baseFreq,
        duration: dur,
        gain: gainVal,
        attack: 0.002,
      });
      this._scheduleTone(ctx, {
        when,
        type: 'sine',
        freqStart: baseFreq * 2.38,
        duration: dur * 0.62,
        gain: gainVal * 0.42,
        attack: 0.0015,
      });
      this._scheduleTone(ctx, {
        when,
        type: 'triangle',
        freqStart: baseFreq * 3.12,
        duration: dur * 0.34,
        gain: gainVal * 0.18,
        attack: 0.001,
      });
    }

    playIce(iceType) {
      if (iceType === 'none') return;
      const ctx = this._prepareSfx();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        if (iceType === 'largeCube') {
          // Deep weighty single clear cube chime + soft glass knock
          this._scheduleTone(ctx, {
            when: now,
            type: 'sine',
            freqStart: 210,
            freqEnd: 118,
            duration: 0.09,
            gain: 0.16,
            attack: 0.002,
          });
          this._scheduleIceClink(ctx, now + 0.006, 980, 0.13, 0.56);
          this._scheduleIceClink(ctx, now + 0.095, 1340, 0.06, 0.34);
        } else if (iceType === 'crushed') {
          // Frosty scatter hiss + 4 quick delicate crystalline tinkles
          this._scheduleNoiseBurst(ctx, {
            when: now,
            buffer: this._whiteNoiseBuffer,
            filterType: 'bandpass',
            freqStart: 3200,
            freqEnd: 4800,
            q: 1.1,
            duration: 0.28,
            gain: 0.065,
            attack: 0.02,
          });
          const freqs = [2450, 3280, 4120, 2940];
          const delays = [0.0, 0.055, 0.115, 0.185];
          for (let i = 0; i < freqs.length; i++) {
            const f = freqs[i] * (0.94 + Math.random() * 0.12);
            this._scheduleIceClink(ctx, now + delays[i], f, 0.062 - i * 0.008, 0.18);
          }
        } else {
          // Standard ice cubes: 3 staggered crystalline pings
          const freqs = [1560, 2140, 1890];
          const delays = [0.0, 0.085, 0.175];
          for (let i = 0; i < freqs.length; i++) {
            const f = freqs[i] * (0.95 + Math.random() * 0.1);
            this._scheduleIceClink(ctx, now + delays[i], f, 0.095 - i * 0.015, 0.29);
          }
          this._scheduleTone(ctx, {
            when: now,
            type: 'sine',
            freqStart: 280,
            freqEnd: 155,
            duration: 0.055,
            gain: 0.075,
            attack: 0.002,
          });
        }
      } catch (_) {
        // Never throw
      }
    }

    playStir() {
      const ctx = this._prepareSfx();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        // Soft circular liquid swirl across ~1.3s
        this._scheduleNoiseBurst(ctx, {
          when: now,
          buffer: this._pinkNoiseBuffer,
          filterType: 'bandpass',
          freqStart: 780,
          freqEnd: 1380,
          q: 2.2,
          duration: 1.28,
          gain: 0.06,
          attack: 0.14,
        });

        // Delicate rhythmic glass-and-spoon chimes spaced across ~1.3s
        const times = [0.04, 0.24, 0.45, 0.67, 0.89, 1.11];
        const notes = [2320, 2680, 2190, 2860, 2410, 3040];
        for (let i = 0; i < times.length; i++) {
          const jitter = (Math.random() - 0.5) * 0.025;
          const freq = notes[i] * (0.97 + Math.random() * 0.06);
          const vol = i % 2 === 0 ? 0.068 : 0.048;
          this._scheduleIceClink(ctx, now + Math.max(0, times[i] + jitter), freq, vol, 0.17);
        }
      } catch (_) {
        // Never throw
      }
    }

    playShake() {
      const ctx = this._prepareSfx();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        // Rhythmic muffled ice-in-steel shaker cadence ("ch-ch-ch") across ~1.4s
        const hits = [0.0, 0.18, 0.37, 0.56, 0.76, 0.96, 1.16, 1.32];
        for (let i = 0; i < hits.length; i++) {
          const t = now + hits[i];
          const strong = i % 2 === 0;
          const gainScale = strong ? 1.0 : 0.74;
          const centerFreq = strong ? 2350 : 2980;

          // Ice-against-tin hiss burst
          this._scheduleNoiseBurst(ctx, {
            when: t,
            buffer: this._whiteNoiseBuffer,
            filterType: 'bandpass',
            freqStart: centerFreq,
            freqEnd: centerFreq * 0.76,
            q: 1.5,
            duration: strong ? 0.11 : 0.085,
            gain: 0.16 * gainScale,
            attack: 0.006,
          });

          // Muffled stainless-steel body thud
          this._scheduleTone(ctx, {
            when: t,
            type: 'triangle',
            freqStart: strong ? 320 : 390,
            freqEnd: strong ? 165 : 210,
            duration: 0.065,
            gain: 0.085 * gainScale,
            attack: 0.003,
            filterFreq: 950,
          });

          // Tiny metallic ice rattle inside shaker
          this._scheduleTone(ctx, {
            when: t + 0.012,
            type: 'sine',
            freqStart: (strong ? 3900 : 4550) + Math.random() * 400,
            duration: 0.048,
            gain: 0.028 * gainScale,
            attack: 0.002,
          });
        }
      } catch (_) {
        // Never throw
      }
    }

    playGarnish() {
      const ctx = this._prepareSfx();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        // Soft fresh plop
        this._scheduleTone(ctx, {
          when: now,
          type: 'sine',
          freqStart: 290,
          freqEnd: 540,
          duration: 0.055,
          gain: 0.1,
          attack: 0.003,
        });
        this._scheduleTone(ctx, {
          when: now + 0.042,
          type: 'sine',
          freqStart: 510,
          freqEnd: 380,
          duration: 0.065,
          gain: 0.05,
          attack: 0.002,
        });
        // Crisp tiny botanical/citrus tick
        this._scheduleNoiseBurst(ctx, {
          when: now + 0.004,
          buffer: this._whiteNoiseBuffer,
          filterType: 'bandpass',
          freqStart: 2600,
          freqEnd: 1700,
          q: 2.0,
          duration: 0.045,
          gain: 0.065,
          attack: 0.003,
        });
      } catch (_) {
        // Never throw
      }
    }

    playSaltRim() {
      const ctx = this._prepareSfx();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        // Two gentle sandy crystalline brush sweeps
        const strokes = [
          { t: 0.0, start: 4200, end: 6400, dur: 0.17, gain: 0.08 },
          { t: 0.12, start: 5600, end: 3600, dur: 0.19, gain: 0.065 },
        ];
        strokes.forEach((s) => {
          this._scheduleNoiseBurst(ctx, {
            when: now + s.t,
            buffer: this._whiteNoiseBuffer,
            filterType: 'bandpass',
            freqStart: s.start,
            freqEnd: s.end,
            q: 1.15,
            duration: s.dur,
            gain: s.gain,
            attack: 0.02,
          });
        });
        // Tiny rim glass ring
        this._scheduleTone(ctx, {
          when: now + 0.04,
          type: 'sine',
          freqStart: 2980,
          duration: 0.14,
          gain: 0.022,
          attack: 0.004,
        });
      } catch (_) {
        // Never throw
      }
    }

    playGlassSwitch() {
      const ctx = this._prepareSfx();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        // Clean crystal glass tap
        this._scheduleTone(ctx, {
          when: now,
          type: 'sine',
          freqStart: 1180,
          duration: 0.24,
          gain: 0.1,
          attack: 0.002,
        });
        this._scheduleTone(ctx, {
          when: now,
          type: 'sine',
          freqStart: 2740,
          duration: 0.14,
          gain: 0.048,
          attack: 0.0015,
        });
        // Subtle walnut coaster thump
        this._scheduleTone(ctx, {
          when: now,
          type: 'sine',
          freqStart: 175,
          freqEnd: 92,
          duration: 0.055,
          gain: 0.12,
          attack: 0.002,
        });
      } catch (_) {
        // Never throw
      }
    }

    playDump() {
      const ctx = this._prepareSfx();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        // Brief splashy descending wash
        this._scheduleNoiseBurst(ctx, {
          when: now,
          buffer: this._pinkNoiseBuffer,
          filterType: 'bandpass',
          freqStart: 1950,
          freqEnd: 270,
          q: 1.4,
          duration: 0.42,
          gain: 0.18,
          attack: 0.02,
        });
        this._scheduleNoiseBurst(ctx, {
          when: now + 0.03,
          buffer: this._whiteNoiseBuffer,
          filterType: 'lowpass',
          freqStart: 3200,
          freqEnd: 420,
          duration: 0.32,
          gain: 0.075,
          attack: 0.015,
        });
        this._scheduleTone(ctx, {
          when: now,
          type: 'sine',
          freqStart: 380,
          freqEnd: 125,
          duration: 0.32,
          gain: 0.055,
          attack: 0.015,
        });
      } catch (_) {
        // Never throw
      }
    }

    playOverflow() {
      const ctx = this._prepareSfx();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        // Soft muted double warning tone: amber bar bell + gentle thud
        const taps = [
          { t: 0.0, bell: 659.25, thud: 130 },
          { t: 0.19, bell: 523.25, thud: 112 },
        ];
        taps.forEach((tap) => {
          this._scheduleTone(ctx, {
            when: now + tap.t,
            type: 'sine',
            freqStart: tap.bell,
            duration: 0.24,
            gain: 0.11,
            attack: 0.004,
            filterFreq: 1800,
          });
          this._scheduleTone(ctx, {
            when: now + tap.t,
            type: 'triangle',
            freqStart: tap.bell * 2.0,
            duration: 0.11,
            gain: 0.032,
            attack: 0.003,
            filterFreq: 1600,
          });
          this._scheduleTone(ctx, {
            when: now + tap.t,
            type: 'sine',
            freqStart: tap.thud,
            freqEnd: 68,
            duration: 0.095,
            gain: 0.12,
            attack: 0.003,
          });
        });
      } catch (_) {
        // Never throw
      }
    }

    playServe(stars) {
      const ctx = this._prepareSfx();
      if (!ctx) return;

      try {
        const rating = Number.isFinite(Number(stars)) ? Number(stars) : 3;
        const now = ctx.currentTime;

        // Warm brass service bell ding (C6 fundamental with gentle bell partials)
        const bellBase = rating <= 2 ? 880.0 : 1046.5;
        const bellPartials = [
          { ratio: 1.0, gain: 0.14, dur: 0.85 },
          { ratio: 2.0, gain: 0.055, dur: 0.45 },
          { ratio: 2.756, gain: 0.036, dur: 0.32 },
          { ratio: 4.07, gain: 0.015, dur: 0.18 },
        ];
        bellPartials.forEach((p) => {
          this._scheduleTone(ctx, {
            when: now,
            type: 'sine',
            freqStart: bellBase * p.ratio,
            duration: p.dur,
            gain: p.gain,
            attack: 0.002,
          });
        });

        if (rating >= 4) {
          // Bright classy Cmaj9 arpeggio flourish
          const notes = rating >= 5
            ? [523.25, 659.25, 783.99, 987.77, 1174.66, 1318.51]
            : [523.25, 659.25, 783.99, 987.77, 1174.66];
          notes.forEach((freq, i) => {
            const t = now + 0.16 + i * 0.078;
            this._scheduleTone(ctx, {
              when: t,
              type: 'sine',
              freqStart: freq,
              duration: 0.65,
              gain: 0.078,
              attack: 0.006,
            });
            this._scheduleTone(ctx, {
              when: t,
              type: 'triangle',
              freqStart: freq * 2,
              duration: 0.24,
              gain: 0.018,
              attack: 0.005,
              filterFreq: 3200,
            });
          });
        } else if (rating <= 2) {
          // Subtle muted descending sigh chord
          const sighNotes = [
            { from: 329.63, to: 293.66 }, // E4 -> D4
            { from: 261.63, to: 233.08 }, // C4 -> Bb3
            { from: 196.00, to: 174.61 }, // G3 -> F3
          ];
          sighNotes.forEach((pair) => {
            this._scheduleTone(ctx, {
              when: now + 0.18,
              type: 'triangle',
              freqStart: pair.from,
              freqEnd: pair.to,
              duration: 0.72,
              gain: 0.048,
              attack: 0.08,
              filterFreq: 680,
            });
          });
        }
      } catch (_) {
        // Never throw
      }
    }

    playPageFlip() {
      const ctx = this._prepareSfx();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        // Crisp soft parchment rustle with subtle dual sweep
        this._scheduleNoiseBurst(ctx, {
          when: now,
          buffer: this._whiteNoiseBuffer,
          filterType: 'bandpass',
          freqStart: 1200,
          freqEnd: 2900,
          q: 1.35,
          duration: 0.14,
          gain: 0.085,
          attack: 0.018,
        });
        this._scheduleNoiseBurst(ctx, {
          when: now + 0.085,
          buffer: this._pinkNoiseBuffer,
          filterType: 'bandpass',
          freqStart: 2700,
          freqEnd: 1350,
          q: 1.2,
          duration: 0.16,
          gain: 0.075,
          attack: 0.015,
        });
      } catch (_) {
        // Never throw
      }
    }

    playClick() {
      const ctx = this._prepareSfx();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        // Subtle tactile muted wood tap
        this._scheduleTone(ctx, {
          when: now,
          type: 'sine',
          freqStart: 245,
          freqEnd: 96,
          duration: 0.042,
          gain: 0.13,
          attack: 0.002,
        });
        this._scheduleNoiseBurst(ctx, {
          when: now,
          buffer: this._pinkNoiseBuffer,
          filterType: 'bandpass',
          freqStart: 1150,
          freqEnd: 780,
          q: 2.4,
          duration: 0.024,
          gain: 0.07,
          attack: 0.001,
        });
      } catch (_) {
        // Never throw
      }
    }
  }

  global.MIDNIGHT_BAR = global.MIDNIGHT_BAR || {};
  global.MIDNIGHT_BAR.BarAudio = BarAudio;
})(typeof window !== 'undefined' ? window : globalThis);
