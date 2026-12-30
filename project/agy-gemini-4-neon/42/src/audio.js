(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  const MASTER_GAIN = 0.35;
  const EPS = 0.0001;

  function fallbackRng(seed) {
    let a = seed >>> 0;
    return function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function safeExp(v) {
    return v > EPS ? v : EPS;
  }

  function clampFreq(ctx, hz) {
    const sr = (ctx && ctx.sampleRate) || 44100;
    const maxHz = Math.max(40, Math.min(20000, sr * 0.45));
    if (hz < 20) return 20;
    if (hz > maxHz) return maxHz;
    return hz;
  }

  function buildNoiseBuffer(ctx) {
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(sampleRate * 1.0));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const channel = buffer.getChannelData(0);
    const rng = typeof Game.createRng === 'function' ? Game.createRng(777) : fallbackRng(777);
    for (let i = 0; i < length; i++) {
      channel[i] = rng() * 2 - 1;
    }
    return buffer;
  }

  function safeResume(ctx) {
    if (!ctx || ctx.state !== 'suspended' || typeof ctx.resume !== 'function') {
      return;
    }
    try {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {});
      }
    } catch (_err) {
      // Ignore autoplay / headless errors
    }
  }

  function prepareContext(audio) {
    if (!audio.ctx || !audio.masterGain) {
      return null;
    }
    if (audio.ctx.state === 'closed') {
      return null;
    }
    if (audio.ctx.state === 'suspended') {
      safeResume(audio.ctx);
    }
    return audio.ctx;
  }

  function scheduleTone(ctx, dest, opts) {
    const startTime = opts.startTime;
    const duration = Math.max(0.005, opts.duration);
    const endTime = startTime + duration;

    const osc = ctx.createOscillator();
    osc.type = opts.type || 'sine';

    const f0 = clampFreq(ctx, opts.freqStart);
    osc.frequency.setValueAtTime(f0, startTime);
    if (opts.freqEnd !== undefined && opts.freqEnd !== opts.freqStart) {
      const f1 = clampFreq(ctx, opts.freqEnd);
      const fDur = Math.max(0.005, opts.freqDuration !== undefined ? opts.freqDuration : duration);
      osc.frequency.exponentialRampToValueAtTime(f1, startTime + fDur);
    }

    const gain = ctx.createGain();
    const peak = safeExp(opts.gainPeak !== undefined ? opts.gainPeak : 0.4);
    const tail = safeExp(opts.gainEnd !== undefined ? opts.gainEnd : EPS);
    const attack = opts.attack || 0;

    if (attack > 0) {
      const attackEnd = startTime + Math.min(attack, duration * 0.4);
      gain.gain.setValueAtTime(EPS, startTime);
      gain.gain.linearRampToValueAtTime(peak, attackEnd);
      gain.gain.exponentialRampToValueAtTime(tail, endTime);
    } else {
      gain.gain.setValueAtTime(peak, startTime);
      gain.gain.exponentialRampToValueAtTime(tail, endTime);
    }

    osc.connect(gain);
    gain.connect(dest);

    osc.start(startTime);
    osc.stop(endTime + 0.015);
    return osc;
  }

  function scheduleNoise(ctx, noiseBuffer, dest, opts) {
    if (!noiseBuffer) {
      return null;
    }
    const startTime = opts.startTime;
    const duration = Math.max(0.005, opts.duration);
    const endTime = startTime + duration;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    const f0 = clampFreq(ctx, opts.freqStart !== undefined ? opts.freqStart : 1000);
    filter.frequency.setValueAtTime(f0, startTime);
    if (opts.freqEnd !== undefined && opts.freqEnd !== opts.freqStart) {
      filter.frequency.exponentialRampToValueAtTime(clampFreq(ctx, opts.freqEnd), endTime);
    }
    if (opts.q !== undefined) {
      filter.Q.setValueAtTime(opts.q, startTime);
    }

    const gain = ctx.createGain();
    const peak = safeExp(opts.gainStart !== undefined ? opts.gainStart : 0.5);
    const tail = safeExp(opts.gainEnd !== undefined ? opts.gainEnd : EPS);
    gain.gain.setValueAtTime(peak, startTime);
    gain.gain.exponentialRampToValueAtTime(tail, endTime);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    const bufDur = noiseBuffer.duration || 1.0;
    const offset = opts.offset !== undefined ? opts.offset % Math.max(0.1, bufDur) : 0;
    src.start(startTime, offset);
    src.stop(endTime + 0.015);
    return src;
  }

  function trigger(audio, countKey, synthFn) {
    if (audio.muted) {
      return false;
    }
    audio.playCounts[countKey] = (audio.playCounts[countKey] || 0) + 1;

    const ctx = prepareContext(audio);
    if (!ctx) {
      return false;
    }

    try {
      synthFn(ctx, ctx.currentTime);
      return true;
    } catch (_err) {
      return false;
    }
  }

  Game.Audio = {
    ctx: null,
    masterGain: null,
    noiseBuffer: null,
    muted: false,
    initialized: false,
    playCounts: {
      shot: 0,
      empty: 0,
      enemyHit: 0,
      enemyDeath: 0,
      enemyAttack: 0,
      playerHurt: 0,
      pickupHealth: 0,
      pickupAmmo: 0,
      victory: 0,
      gameOver: 0
    },

    unlock: function unlock() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) {
          return false;
        }
        try {
          const ctx = new AudioCtx();
          const masterGain = ctx.createGain();
          masterGain.gain.value = this.muted ? 0 : MASTER_GAIN;
          masterGain.connect(ctx.destination);

          this.ctx = ctx;
          this.masterGain = masterGain;
          this.noiseBuffer = buildNoiseBuffer(ctx);
          this.initialized = true;
        } catch (_err) {
          this.ctx = null;
          this.masterGain = null;
          this.noiseBuffer = null;
          return false;
        }
      }

      if (this.ctx && this.ctx.state === 'suspended') {
        safeResume(this.ctx);
      }

      return true;
    },

    toggleMute: function toggleMute() {
      return this.setMuted(!this.muted);
    },

    setMuted: function setMuted(flag) {
      this.muted = Boolean(flag);
      if (this.masterGain && this.masterGain.gain) {
        try {
          this.masterGain.gain.value = this.muted ? 0 : MASTER_GAIN;
        } catch (_err) {
          // Ignore parameter errors in restricted environments
        }
      }
      return this.muted;
    },

    getStats: function getStats() {
      return {
        initialized: this.initialized,
        muted: this.muted,
        playCounts: Object.assign({}, this.playCounts)
      };
    },

    // Iconic DOOM-style chunky shotgun / heavy cannon blast
    playShot: function playShot() {
      const self = this;
      return trigger(self, 'shot', function (ctx, t) {
        // 1. Low-end punch oscillator
        scheduleTone(ctx, self.masterGain, {
          type: 'triangle',
          freqStart: 185,
          freqEnd: 36,
          startTime: t,
          duration: 0.14,
          gainPeak: 0.85,
          gainEnd: 0.001
        });

        // 2. Filtered white-noise blast
        scheduleNoise(ctx, self.noiseBuffer, self.masterGain, {
          filterType: 'bandpass',
          freqStart: 1400,
          freqEnd: 260,
          q: 0.9,
          startTime: t,
          duration: 0.22,
          gainStart: 0.9,
          gainEnd: 0.001,
          offset: 0
        });

        // 3. Subtle metallic pump / bolt click at t + 0.11s
        scheduleNoise(ctx, self.noiseBuffer, self.masterGain, {
          filterType: 'highpass',
          freqStart: 2400,
          q: 1.4,
          startTime: t + 0.11,
          duration: 0.04,
          gainStart: 0.25,
          gainEnd: EPS,
          offset: 0.25
        });
      });
    },

    // Short dry metallic click when out of ammo
    playEmpty: function playEmpty() {
      const self = this;
      return trigger(self, 'empty', function (ctx, t) {
        scheduleTone(ctx, self.masterGain, {
          type: 'square',
          freqStart: 920,
          freqEnd: 420,
          startTime: t,
          duration: 0.03,
          gainPeak: 0.28,
          gainEnd: EPS
        });

        scheduleNoise(ctx, self.noiseBuffer, self.masterGain, {
          filterType: 'highpass',
          freqStart: 2800,
          q: 1.5,
          startTime: t,
          duration: 0.025,
          gainStart: 0.22,
          gainEnd: EPS,
          offset: 0.1
        });
      });
    },

    // Crisp enemy impact thud
    playEnemyHit: function playEnemyHit() {
      const self = this;
      return trigger(self, 'enemyHit', function (ctx, t) {
        scheduleTone(ctx, self.masterGain, {
          type: 'sawtooth',
          freqStart: 290,
          freqEnd: 95,
          startTime: t,
          duration: 0.09,
          gainPeak: 0.42,
          gainEnd: EPS
        });

        scheduleNoise(ctx, self.noiseBuffer, self.masterGain, {
          filterType: 'bandpass',
          freqStart: 920,
          freqEnd: 320,
          q: 1.2,
          startTime: t,
          duration: 0.07,
          gainStart: 0.44,
          gainEnd: EPS,
          offset: 0.35
        });
      });
    },

    // Retro monster defeat groan
    playEnemyDeath: function playEnemyDeath() {
      const self = this;
      return trigger(self, 'enemyDeath', function (ctx, t) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.Q.setValueAtTime(2.0, t);
        lp.frequency.setValueAtTime(clampFreq(ctx, 900), t);
        lp.frequency.exponentialRampToValueAtTime(clampFreq(ctx, 140), t + 0.38);
        lp.connect(self.masterGain);

        // Main monster groan sawtooth
        scheduleTone(ctx, lp, {
          type: 'sawtooth',
          freqStart: 250,
          freqEnd: 46,
          startTime: t,
          duration: 0.38,
          attack: 0.014,
          gainPeak: 0.55,
          gainEnd: EPS
        });

        // Subtle secondary sub oscillator
        scheduleTone(ctx, lp, {
          type: 'triangle',
          freqStart: 125,
          freqEnd: 32,
          startTime: t,
          duration: 0.38,
          attack: 0.018,
          gainPeak: 0.32,
          gainEnd: EPS
        });
      });
    },

    // Sharp enemy shot bark
    playEnemyAttack: function playEnemyAttack() {
      const self = this;
      return trigger(self, 'enemyAttack', function (ctx, t) {
        scheduleTone(ctx, self.masterGain, {
          type: 'square',
          freqStart: 660,
          freqEnd: 190,
          startTime: t,
          duration: 0.12,
          gainPeak: 0.36,
          gainEnd: EPS
        });

        scheduleNoise(ctx, self.noiseBuffer, self.masterGain, {
          filterType: 'bandpass',
          freqStart: 1100,
          q: 1.3,
          startTime: t,
          duration: 0.085,
          gainStart: 0.42,
          gainEnd: EPS,
          offset: 0.5
        });
      });
    },

    // Heavy low-frequency player hurt impact
    playPlayerHurt: function playPlayerHurt() {
      const self = this;
      return trigger(self, 'playerHurt', function (ctx, t) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(clampFreq(ctx, 420), t);
        lp.Q.setValueAtTime(1.1, t);
        lp.connect(self.masterGain);

        scheduleTone(ctx, lp, {
          type: 'sawtooth',
          freqStart: 120,
          freqEnd: 42,
          startTime: t,
          duration: 0.18,
          gainPeak: 0.52,
          gainEnd: EPS
        });

        scheduleTone(ctx, lp, {
          type: 'sine',
          freqStart: 120,
          freqEnd: 42,
          startTime: t,
          duration: 0.18,
          gainPeak: 0.65,
          gainEnd: EPS
        });
      });
    },

    // Bright uplifting 3-note retro arpeggio (C5, E5, G5)
    playPickupHealth: function playPickupHealth() {
      const self = this;
      return trigger(self, 'pickupHealth', function (ctx, t) {
        const notes = [523.25, 659.25, 783.99];
        for (let i = 0; i < notes.length; i++) {
          const nt = t + i * 0.06;
          const dur = i === notes.length - 1 ? 0.16 : 0.095;
          scheduleTone(ctx, self.masterGain, {
            type: 'triangle',
            freqStart: notes[i],
            startTime: nt,
            duration: dur,
            attack: 0.008,
            gainPeak: 0.48,
            gainEnd: EPS
          });
        }
      });
    },

    // Mechanical double-click + golden chime
    playPickupAmmo: function playPickupAmmo() {
      const self = this;
      return trigger(self, 'pickupAmmo', function (ctx, t) {
        // Mechanical double-click
        scheduleNoise(ctx, self.noiseBuffer, self.masterGain, {
          filterType: 'highpass',
          freqStart: 2600,
          q: 1.5,
          startTime: t,
          duration: 0.022,
          gainStart: 0.28,
          gainEnd: EPS,
          offset: 0.15
        });

        scheduleNoise(ctx, self.noiseBuffer, self.masterGain, {
          filterType: 'highpass',
          freqStart: 3200,
          q: 1.5,
          startTime: t + 0.045,
          duration: 0.022,
          gainStart: 0.26,
          gainEnd: EPS,
          offset: 0.42
        });

        // Golden chime (440Hz -> 660Hz square blip through warm lowpass)
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(clampFreq(ctx, 2600), t + 0.06);
        lp.connect(self.masterGain);

        scheduleTone(ctx, lp, {
          type: 'square',
          freqStart: 440,
          freqEnd: 660,
          freqDuration: 0.05,
          startTime: t + 0.06,
          duration: 0.14,
          attack: 0.006,
          gainPeak: 0.26,
          gainEnd: EPS
        });
      });
    },

    // Triumphant 5-note retro fanfare (C5, E5, G5, C6, G5-C6 chord)
    playVictory: function playVictory() {
      const self = this;
      return trigger(self, 'victory', function (ctx, t) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(clampFreq(ctx, 3200), t);
        lp.connect(self.masterGain);

        // Lead arpeggio: C5, E5, G5, C6
        const leadSteps = [
          { freq: 523.25, harmony: 261.63, offset: 0.0, dur: 0.13 },
          { freq: 659.25, harmony: 329.63, offset: 0.12, dur: 0.13 },
          { freq: 783.99, harmony: 392.0, offset: 0.24, dur: 0.13 },
          { freq: 1046.5, harmony: 523.25, offset: 0.36, dur: 0.16 }
        ];

        for (let i = 0; i < leadSteps.length; i++) {
          const step = leadSteps[i];
          const nt = t + step.offset;
          scheduleTone(ctx, lp, {
            type: 'square',
            freqStart: step.freq,
            startTime: nt,
            duration: step.dur,
            attack: 0.01,
            gainPeak: 0.2,
            gainEnd: EPS
          });
          scheduleTone(ctx, lp, {
            type: 'triangle',
            freqStart: step.harmony,
            startTime: nt,
            duration: step.dur,
            attack: 0.01,
            gainPeak: 0.24,
            gainEnd: EPS
          });
        }

        // Final triumphant G5-C6 chord (~0.52s to ~0.86s)
        const chordTime = t + 0.52;
        const chordDur = 0.34;
        const chordVoices = [
          { type: 'square', freq: 783.99, gain: 0.16 }, // G5
          { type: 'square', freq: 1046.5, gain: 0.2 }, // C6
          { type: 'triangle', freq: 659.25, gain: 0.22 }, // E5
          { type: 'triangle', freq: 523.25, gain: 0.24 } // C5
        ];

        for (let j = 0; j < chordVoices.length; j++) {
          const v = chordVoices[j];
          scheduleTone(ctx, lp, {
            type: v.type,
            freqStart: v.freq,
            startTime: chordTime,
            duration: chordDur,
            attack: 0.012,
            gainPeak: v.gain,
            gainEnd: EPS
          });
        }
      });
    },

    // Ominous descending 4-note minor dirge (D4 -> C4 -> Bb3 -> A3)
    playGameOver: function playGameOver() {
      const self = this;
      return trigger(self, 'gameOver', function (ctx, t) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.Q.setValueAtTime(1.4, t);
        lp.frequency.setValueAtTime(clampFreq(ctx, 1100), t);
        lp.frequency.exponentialRampToValueAtTime(clampFreq(ctx, 360), t + 0.9);
        lp.connect(self.masterGain);

        const notes = [
          { freq: 293.66, offset: 0.0, dur: 0.21 }, // D4
          { freq: 261.63, offset: 0.21, dur: 0.21 }, // C4
          { freq: 233.08, offset: 0.42, dur: 0.21 }, // Bb3
          { freq: 220.0, offset: 0.63, dur: 0.3 } // A3
        ];

        for (let i = 0; i < notes.length; i++) {
          const n = notes[i];
          const nt = t + n.offset;
          scheduleTone(ctx, lp, {
            type: 'sawtooth',
            freqStart: n.freq,
            startTime: nt,
            duration: n.dur,
            attack: 0.014,
            gainPeak: 0.34,
            gainEnd: EPS
          });
          scheduleTone(ctx, lp, {
            type: 'triangle',
            freqStart: n.freq * 0.5,
            startTime: nt,
            duration: n.dur,
            attack: 0.016,
            gainPeak: 0.24,
            gainEnd: EPS
          });
        }
      });
    }
  };
})(window);
