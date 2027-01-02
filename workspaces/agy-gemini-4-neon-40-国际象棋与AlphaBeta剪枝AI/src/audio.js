// ============================================================================
// Pure Web Audio API Wooden Chess Sound Synthesizer (Zero External Assets)
// Synthesizes tactile wooden piece move/capture/castle knocks, check chime,
// promotion flourish, and game-over cadences cleanly on demand.
// ============================================================================

class ChessAudio {
  constructor(options = {}) {
    this._AudioContextClass =
      options.AudioContextClass !== undefined
        ? options.AudioContextClass
        : (typeof window !== 'undefined'
            ? (window.AudioContext || window.webkitAudioContext || null)
            : null);
    this._ctx = null;
    this._noiseBuffer = null;
    this._muted = !!options.muted;
  }

  isMuted() {
    return this._muted;
  }

  setMuted(muted) {
    this._muted = !!muted;
    return this._muted;
  }

  toggleMute() {
    this._muted = !this._muted;
    return this._muted;
  }

  _ensureContext() {
    if (this._muted) return null;
    if (!this._AudioContextClass) return null;

    try {
      if (!this._ctx) {
        this._ctx = new this._AudioContextClass();
      }
      if (this._ctx.state === 'suspended' && typeof this._ctx.resume === 'function') {
        const res = this._ctx.resume();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
      return this._ctx;
    } catch (_) {
      return null;
    }
  }

  _getNoiseBuffer(ctx) {
    if (this._noiseBuffer && this._noiseBuffer.sampleRate === ctx.sampleRate) {
      return this._noiseBuffer;
    }
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(sampleRate * 0.08));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    // Deterministic subtle noise shaping for consistent wooden click timbre
    let seed = 0x12345678;
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = (seed / 0xffffffff) * 2 - 1;
      const env = Math.exp(-i / (length * 0.25));
      data[i] = white * env;
    }
    this._noiseBuffer = buffer;
    return buffer;
  }

  /**
   * Low-level wooden impact synthesizer:
   * Combines a brief bandpass-filtered wooden tap click + resonant low body drop.
   */
  _triggerWoodTap(ctx, startTime, {
    bodyStartHz = 235,
    bodyEndHz = 102,
    bodyDuration = 0.068,
    bodyGain = 0.26,
    clickFreq = 980,
    clickQ = 2.4,
    clickGain = 0.22,
    clickDuration = 0.022,
  } = {}) {
    // 1. Woody resonant body (triangle -> exponential pitch drop)
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(bodyStartHz, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, bodyEndHz), startTime + bodyDuration);

    oscGain.gain.setValueAtTime(0.0001, startTime);
    oscGain.gain.linearRampToValueAtTime(bodyGain, startTime + 0.003);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, startTime + bodyDuration);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + bodyDuration + 0.01);

    // 2. Crisp wooden surface transient (filtered noise burst)
    if (typeof ctx.createBufferSource === 'function' && typeof ctx.createBiquadFilter === 'function') {
      const noise = ctx.createBufferSource();
      noise.buffer = this._getNoiseBuffer(ctx);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(clickFreq, startTime);
      filter.Q.setValueAtTime(clickQ, startTime);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(clickGain, startTime);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, startTime + clickDuration);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(startTime);
      noise.stop(startTime + clickDuration + 0.01);
    }
  }

  /**
   * Soft melodic tone helper for check, promotion, and game-over cues.
   */
  _triggerTone(ctx, startTime, freq, duration, gainPeak = 0.12, type = 'sine') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  /**
   * Standard quiet piece placement on hardwood board.
   */
  playMove() {
    const ctx = this._ensureContext();
    if (!ctx) return false;
    try {
      const t = ctx.currentTime;
      this._triggerWoodTap(ctx, t, {
        bodyStartHz: 240,
        bodyEndHz: 105,
        bodyDuration: 0.065,
        bodyGain: 0.24,
        clickFreq: 1020,
        clickQ: 2.3,
        clickGain: 0.2,
        clickDuration: 0.02,
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * Heavier, sharper wooden strike when capturing an enemy piece.
   */
  playCapture() {
    const ctx = this._ensureContext();
    if (!ctx) return false;
    try {
      const t = ctx.currentTime;
      // Primary crisp impact
      this._triggerWoodTap(ctx, t, {
        bodyStartHz: 315,
        bodyEndHz: 92,
        bodyDuration: 0.085,
        bodyGain: 0.3,
        clickFreq: 1480,
        clickQ: 1.9,
        clickGain: 0.28,
        clickDuration: 0.026,
      });
      // Subtle secondary knock of displaced piece
      this._triggerWoodTap(ctx, t + 0.028, {
        bodyStartHz: 190,
        bodyEndHz: 78,
        bodyDuration: 0.055,
        bodyGain: 0.14,
        clickFreq: 860,
        clickQ: 2.5,
        clickGain: 0.12,
        clickDuration: 0.018,
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * Castling: satisfying rapid double wooden tap (King then Rook).
   */
  playCastle() {
    const ctx = this._ensureContext();
    if (!ctx) return false;
    try {
      const t = ctx.currentTime;
      this._triggerWoodTap(ctx, t, {
        bodyStartHz: 225,
        bodyEndHz: 98,
        bodyDuration: 0.062,
        bodyGain: 0.23,
        clickFreq: 960,
        clickGain: 0.19,
      });
      this._triggerWoodTap(ctx, t + 0.095, {
        bodyStartHz: 268,
        bodyEndHz: 118,
        bodyDuration: 0.066,
        bodyGain: 0.25,
        clickFreq: 1160,
        clickGain: 0.22,
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * Check warning: wooden move impact + crisp two-pulse harmonic alert.
   */
  playCheck(isCapture = false) {
    const ctx = this._ensureContext();
    if (!ctx) return false;
    try {
      const t = ctx.currentTime;
      if (isCapture) {
        this._triggerWoodTap(ctx, t, {
          bodyStartHz: 310,
          bodyEndHz: 95,
          bodyDuration: 0.08,
          bodyGain: 0.28,
          clickFreq: 1420,
          clickGain: 0.25,
        });
      } else {
        this._triggerWoodTap(ctx, t, {
          bodyStartHz: 245,
          bodyEndHz: 108,
          bodyDuration: 0.065,
          bodyGain: 0.23,
          clickFreq: 1050,
          clickGain: 0.2,
        });
      }
      // Crisp double alert chime (E5 -> A5)
      this._triggerTone(ctx, t + 0.02, 659.25, 0.13, 0.11, 'triangle');
      this._triggerTone(ctx, t + 0.11, 880.0, 0.18, 0.12, 'sine');
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * Pawn promotion: wooden placement + ascending C5-E5-G5 harmonic flourish.
   */
  playPromotion() {
    const ctx = this._ensureContext();
    if (!ctx) return false;
    try {
      const t = ctx.currentTime;
      this._triggerWoodTap(ctx, t, {
        bodyStartHz: 260,
        bodyEndHz: 112,
        bodyDuration: 0.068,
        bodyGain: 0.22,
        clickFreq: 1180,
        clickGain: 0.2,
      });
      this._triggerTone(ctx, t + 0.03, 523.25, 0.14, 0.1, 'triangle');
      this._triggerTone(ctx, t + 0.1, 659.25, 0.16, 0.11, 'triangle');
      this._triggerTone(ctx, t + 0.17, 783.99, 0.24, 0.12, 'sine');
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * Game over cadence: 'win', 'loss', or 'draw'.
   */
  playGameOver(outcome = 'draw') {
    const ctx = this._ensureContext();
    if (!ctx) return false;
    try {
      const t = ctx.currentTime;
      if (outcome === 'win') {
        // Warm ascending major chord (C5-E5-G5-C6)
        this._triggerTone(ctx, t, 523.25, 0.22, 0.11, 'triangle');
        this._triggerTone(ctx, t + 0.09, 659.25, 0.24, 0.11, 'triangle');
        this._triggerTone(ctx, t + 0.18, 783.99, 0.28, 0.12, 'triangle');
        this._triggerTone(ctx, t + 0.27, 1046.5, 0.48, 0.13, 'sine');
      } else if (outcome === 'loss') {
        // Gentle descending minor cadence (A4-F4-D4)
        this._triggerTone(ctx, t, 440.0, 0.24, 0.1, 'triangle');
        this._triggerTone(ctx, t + 0.13, 349.23, 0.26, 0.1, 'triangle');
        this._triggerTone(ctx, t + 0.26, 293.66, 0.45, 0.11, 'sine');
      } else {
        // Balanced neutral fifth (D5-A4)
        this._triggerTone(ctx, t, 587.33, 0.25, 0.1, 'sine');
        this._triggerTone(ctx, t + 0.14, 440.0, 0.38, 0.1, 'sine');
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * Loosely coupled event dispatcher for gameplay transitions.
   */
  playEvent({
    isCastle = false,
    isPromotion = false,
    isCapture = false,
    isCheck = false,
    gameOverOutcome = null,
  } = {}) {
    if (gameOverOutcome) {
      this.playMove();
      return this.playGameOver(gameOverOutcome);
    }
    if (isCheck) {
      return this.playCheck(isCapture);
    }
    if (isPromotion) {
      return this.playPromotion();
    }
    if (isCastle) {
      return this.playCastle();
    }
    if (isCapture) {
      return this.playCapture();
    }
    return this.playMove();
  }
}

// #region node-exports
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { ChessAudio };
}
// #endregion node-exports
