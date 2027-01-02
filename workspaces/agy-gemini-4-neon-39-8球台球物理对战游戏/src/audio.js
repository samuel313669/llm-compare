// ============================================================================
// Pro 8-Ball Pool — Pure Native Web Audio API Procedural Sound Synthesizer
// Zero external audio assets · Velocity-scaled acoustic billiard synthesis
// ============================================================================

class PoolAudioEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.noiseBuffer = null;
    this._outputNode = null;
    this._masterGain = null;
    this._ballHitTimestamps = [];
    this._suspendedQueueCount = 0;

    this.stats = {
      cueStrikes: 0,
      ballHits: 0,
      cushionHits: 0,
      pocketDrops: 0,
      fouls: 0,
      wins: 0,
    };
    this.lastEvent = null;
  }

  _clamp(value, min, max) {
    if (typeof value !== 'number' || Number.isNaN(value)) return min;
    return value < min ? min : (value > max ? max : value);
  }

  _nowMs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    return this.enabled;
  }

  isEnabled() {
    return this.enabled;
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.unlock();
    }
    return this.enabled;
  }

  _ensureContext() {
    if (this.ctx) {
      if (this.ctx.state === 'closed') return null;
      return this.ctx;
    }
    try {
      const scope = typeof window !== 'undefined' ? window : globalThis;
      const AudioCtx = scope && (scope.AudioContext || scope.webkitAudioContext);
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Master output bus with gentle dynamics protection for explosive 15-ball breaks
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.92, ctx.currentTime);
      masterGain.connect(ctx.destination);
      this._masterGain = masterGain;

      if (typeof ctx.createDynamicsCompressor === 'function') {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-14, ctx.currentTime);
        comp.knee.setValueAtTime(12, ctx.currentTime);
        comp.ratio.setValueAtTime(6, ctx.currentTime);
        comp.attack.setValueAtTime(0.002, ctx.currentTime);
        comp.release.setValueAtTime(0.08, ctx.currentTime);
        comp.connect(masterGain);
        this._outputNode = comp;
      } else {
        this._outputNode = masterGain;
      }

      // Reusable procedural white-noise buffer (0.35s mono)
      const sampleRate = ctx.sampleRate || 44100;
      const frameCount = Math.max(2048, Math.floor(sampleRate * 0.35));
      const buffer = ctx.createBuffer(1, frameCount, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < frameCount; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
      return ctx;
    } catch (_) {
      this.ctx = null;
      this.noiseBuffer = null;
      this._outputNode = null;
      this._masterGain = null;
      return null;
    }
  }

  unlock() {
    const ctx = this._ensureContext();
    if (!ctx) return false;
    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        const res = ctx.resume();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
      if (ctx.state === 'running') {
        this._suspendedQueueCount = 0;
      }
    } catch (_) {
      // Ignore restricted autoplay / headless AudioContext resume errors
    }
    return true;
  }

  /**
   * Acquires an active AudioContext for synthesis while preventing unbounded
   * node buildup if invoked repeatedly before any user gesture unlocks audio.
   */
  _acquirePlayableContext() {
    const ctx = this._ensureContext();
    if (!ctx || !this._outputNode) return null;

    try {
      if (ctx.state === 'suspended') {
        if (typeof ctx.resume === 'function') {
          const res = ctx.resume();
          if (res && typeof res.catch === 'function') {
            res.catch(() => {});
          }
        }
        // Allow the first few gesture-triggered sounds to schedule immediately,
        // but avoid queueing a backlog if the page runs un-unlocked in background.
        if (this._suspendedQueueCount >= 3) {
          return null;
        }
        this._suspendedQueueCount += 1;
      } else if (ctx.state === 'running') {
        this._suspendedQueueCount = 0;
      } else {
        return null;
      }
    } catch (_) {
      return null;
    }

    return ctx;
  }

  _createNoiseSource(ctx, startTime, duration) {
    if (!this.noiseBuffer) return null;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const maxOffset = Math.max(0, this.noiseBuffer.duration - Math.min(duration, 0.15) - 0.02);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
    src.start(startTime, offset);
    src.stop(startTime + duration + 0.015);
    return src;
  }

  /**
   * 1. Chalked leather-tip cue strike:
   *    Low-mid wooden thump (210 Hz -> 95 Hz, ~45ms) + crisp high-bandpass impact transient (2200 Hz, ~16ms).
   */
  playCueStrike(power) {
    if (!this.enabled) return;
    const p = this._clamp(power, 0.05, 1.0);
    this.stats.cueStrikes += 1;
    this.lastEvent = { type: 'cue', intensity: p };

    const ctx = this._acquirePlayableContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const dest = this._outputNode;

      // Wooden low-mid cue thump (210 Hz -> 95 Hz, ~45ms)
      const thumpOsc = ctx.createOscillator();
      const thumpGain = ctx.createGain();
      thumpOsc.type = 'triangle';
      thumpOsc.frequency.setValueAtTime(210 + p * 22, t);
      thumpOsc.frequency.exponentialRampToValueAtTime(95, t + 0.045);

      const thumpPeak = 0.09 + p * 0.32;
      thumpGain.gain.setValueAtTime(0.0005, t);
      thumpGain.gain.linearRampToValueAtTime(thumpPeak, t + 0.002);
      thumpGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.052);

      thumpOsc.connect(thumpGain);
      thumpGain.connect(dest);
      thumpOsc.start(t);
      thumpOsc.stop(t + 0.058);

      // Subtle maple shaft tap overtone
      const shaftOsc = ctx.createOscillator();
      const shaftGain = ctx.createGain();
      shaftOsc.type = 'sine';
      shaftOsc.frequency.setValueAtTime(520 + p * 80, t);
      shaftOsc.frequency.exponentialRampToValueAtTime(280, t + 0.024);

      shaftGain.gain.setValueAtTime(0.0005, t);
      shaftGain.gain.linearRampToValueAtTime(0.03 + p * 0.09, t + 0.0015);
      shaftGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.028);

      shaftOsc.connect(shaftGain);
      shaftGain.connect(dest);
      shaftOsc.start(t);
      shaftOsc.stop(t + 0.034);

      // Crisp chalked leather-tip impact transient (2200 Hz bandpass, ~16ms)
      const noise = this._createNoiseSource(ctx, t, 0.022);
      if (noise) {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2200 + p * 350, t);
        bp.Q.setValueAtTime(2.8, t);

        const nGain = ctx.createGain();
        const clickPeak = 0.06 + p * 0.28;
        nGain.gain.setValueAtTime(0.0005, t);
        nGain.gain.linearRampToValueAtTime(clickPeak, t + 0.0012);
        nGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.016);

        noise.connect(bp);
        bp.connect(nGain);
        nGain.connect(dest);
      }
    } catch (_) {
      // Never propagate Web Audio scheduling failures
    }
  }

  /**
   * 2. Iconic crisp phenolic-resin billiard ball clack ("嗒!"):
   *    High-Q bandpass noise impulse + dual glassy resonant modes with subtle pitch jitter.
   *    Rate-limited to max 10 concurrent hits per 45ms window so 15-ball breaks stay crisp.
   */
  playBallCollision(impactSpeed) {
    if (!this.enabled) return;
    if (typeof impactSpeed !== 'number' || Number.isNaN(impactSpeed) || impactSpeed < 12) {
      return;
    }

    // Rate-limit dense break bursts (max 10 hits within a 45ms sliding window)
    const nowMs = this._nowMs();
    const windowStart = nowMs - 45;
    let writeIdx = 0;
    for (let i = 0; i < this._ballHitTimestamps.length; i++) {
      if (this._ballHitTimestamps[i] >= windowStart) {
        this._ballHitTimestamps[writeIdx++] = this._ballHitTimestamps[i];
      }
    }
    this._ballHitTimestamps.length = writeIdx;
    if (this._ballHitTimestamps.length >= 10) {
      return;
    }
    this._ballHitTimestamps.push(nowMs);
    const burstCount = this._ballHitTimestamps.length;

    const v = this._clamp((impactSpeed - 12) / 980, 0.04, 1.0);
    this.stats.ballHits += 1;
    this.lastEvent = { type: 'ball', intensity: v, speed: impactSpeed };

    const ctx = this._acquirePlayableContext();
    if (!ctx) return;

    try {
      // Micro-stagger simultaneous break hits by 0..2.5ms to prevent phase cancellation
      const microStagger = burstCount > 1 ? Math.random() * 0.0025 : 0;
      const t = ctx.currentTime + microStagger;
      const dest = this._outputNode;

      // Gentle density attenuation during massive break clusters to prevent clipping
      const densityScale = burstCount > 2 ? 1 / Math.sqrt(burstCount * 0.55) : 1.0;
      const baseVol = (0.06 + v * 0.42) * densityScale;

      // A) High-Q bandpass filtered noise impulse (2800 + v * 1600 Hz, 14ms exponential decay)
      const noise = this._createNoiseSource(ctx, t, 0.02);
      if (noise) {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2800 + v * 1600, t);
        bp.Q.setValueAtTime(5.2 + v * 2.4, t);

        const nGain = ctx.createGain();
        const impulsePeak = Math.min(0.6, (0.08 + v * 0.45) * densityScale);
        nGain.gain.setValueAtTime(0.0005, t);
        nGain.gain.linearRampToValueAtTime(impulsePeak, t + 0.001);
        nGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.014);

        noise.connect(bp);
        bp.connect(nGain);
        nGain.connect(dest);
      }

      // B) Dual glassy phenolic resin resonant modes (1920 Hz & 3680 Hz with 0.96..1.04 jitter)
      const jitter = 0.96 + Math.random() * 0.08;
      const decay1 = 0.022 + v * 0.016; // 22ms..38ms
      const decay2 = 0.022 + v * 0.011; // 22ms..33ms

      const osc1 = ctx.createOscillator();
      const g1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(1920 * jitter, t);
      osc1.frequency.exponentialRampToValueAtTime(1850 * jitter, t + decay1);

      g1.gain.setValueAtTime(0.0005, t);
      g1.gain.linearRampToValueAtTime(baseVol * 0.65, t + 0.002);
      g1.gain.exponentialRampToValueAtTime(0.0005, t + decay1);

      osc1.connect(g1);
      g1.connect(dest);
      osc1.start(t);
      osc1.stop(t + decay1 + 0.006);

      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(3680 * jitter, t);
      osc2.frequency.exponentialRampToValueAtTime(3520 * jitter, t + decay2);

      g2.gain.setValueAtTime(0.0005, t);
      g2.gain.linearRampToValueAtTime(baseVol * 0.42, t + 0.002);
      g2.gain.exponentialRampToValueAtTime(0.0005, t + decay2);

      osc2.connect(g2);
      g2.connect(dest);
      osc2.start(t);
      osc2.stop(t + decay2 + 0.006);
    } catch (_) {
      // Ignore scheduling failures
    }
  }

  /**
   * 3. Warm muffled rubber / walnut cushion bounce ("咚"):
   *    Low damped sine pitch-drop (140 + v*40 Hz -> 58 Hz over 75ms) + low-pass noise thump (360 Hz, 55ms).
   */
  playCushionBounce(impactSpeed) {
    if (!this.enabled) return;
    if (typeof impactSpeed !== 'number' || Number.isNaN(impactSpeed) || impactSpeed < 16) {
      return;
    }

    const v = this._clamp((impactSpeed - 16) / 900, 0.05, 1.0);
    this.stats.cushionHits += 1;
    this.lastEvent = { type: 'cushion', intensity: v, speed: impactSpeed };

    const ctx = this._acquirePlayableContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const dest = this._outputNode;

      // Damped rubber/wood sine pitch drop (140 + v * 40 Hz -> 58 Hz over 75ms)
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140 + v * 40, t);
      osc.frequency.exponentialRampToValueAtTime(58, t + 0.075);

      const bodyPeak = 0.07 + v * 0.34;
      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(bodyPeak, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.085);

      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.092);

      // Low-pass filtered noise thump (360 Hz, 55ms)
      const noise = this._createNoiseSource(ctx, t, 0.062);
      if (noise) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(360, t);
        lp.Q.setValueAtTime(1.1, t);

        const nGain = ctx.createGain();
        const thumpPeak = 0.045 + v * 0.24;
        nGain.gain.setValueAtTime(0.0005, t);
        nGain.gain.linearRampToValueAtTime(thumpPeak, t + 0.003);
        nGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.055);

        noise.connect(lp);
        lp.connect(nGain);
        nGain.connect(dest);
      }
    } catch (_) {
      // Ignore scheduling failures
    }
  }

  /**
   * 4. Leather-cup pocket drop + hollow wooden chute roll:
   *    Initial muted drop thud (120 -> 52 Hz) followed by 3 staggered hollow wood taps
   *    at +75ms, +165ms, +250ms (520 Hz, 460 Hz, 420 Hz).
   */
  playPocketDrop(entrySpeed) {
    if (!this.enabled) return;
    const v = this._clamp((entrySpeed || 200) / 700, 0.18, 1.0);
    this.stats.pocketDrops += 1;
    this.lastEvent = { type: 'pocket', intensity: v };

    const ctx = this._acquirePlayableContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const dest = this._outputNode;

      // Initial muted leather-cup drop thud (120 Hz -> 52 Hz)
      const dropOsc = ctx.createOscillator();
      const dropGain = ctx.createGain();
      dropOsc.type = 'sine';
      dropOsc.frequency.setValueAtTime(120, t);
      dropOsc.frequency.exponentialRampToValueAtTime(52, t + 0.085);

      dropGain.gain.setValueAtTime(0.0005, t);
      dropGain.gain.linearRampToValueAtTime(0.10 + v * 0.28, t + 0.004);
      dropGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.095);

      dropOsc.connect(dropGain);
      dropGain.connect(dest);
      dropOsc.start(t);
      dropOsc.stop(t + 0.102);

      // Muted leather pocket rustle
      const cupNoise = this._createNoiseSource(ctx, t, 0.068);
      if (cupNoise) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(460, t);
        lp.Q.setValueAtTime(0.9, t);

        const cGain = ctx.createGain();
        cGain.gain.setValueAtTime(0.0005, t);
        cGain.gain.linearRampToValueAtTime(0.04 + v * 0.12, t + 0.004);
        cGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.062);

        cupNoise.connect(lp);
        lp.connect(cGain);
        cGain.connect(dest);
      }

      // 3 staggered hollow wood-chute clack taps simulating ball rolling down return track
      const chuteTaps = [
        { delay: 0.075, freq: 520, level: 0.17 },
        { delay: 0.165, freq: 460, level: 0.125 },
        { delay: 0.250, freq: 420, level: 0.088 },
      ];
      const speedScale = 0.62 + v * 0.38;

      for (let i = 0; i < chuteTaps.length; i++) {
        const tap = chuteTaps[i];
        const tapTime = t + tap.delay;
        const tapAmp = tap.level * speedScale;

        // Bandpass wooden knock noise
        const tapNoise = this._createNoiseSource(ctx, tapTime, 0.032);
        if (tapNoise) {
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(tap.freq, tapTime);
          bp.Q.setValueAtTime(7.5, tapTime);

          const tnGain = ctx.createGain();
          tnGain.gain.setValueAtTime(0.0005, tapTime);
          tnGain.gain.linearRampToValueAtTime(tapAmp * 1.15, tapTime + 0.002);
          tnGain.gain.exponentialRampToValueAtTime(0.0005, tapTime + 0.026);

          tapNoise.connect(bp);
          bp.connect(tnGain);
          tnGain.connect(dest);
        }

        // Subtle hollow wood chamber resonance
        const woodOsc = ctx.createOscillator();
        const woodGain = ctx.createGain();
        woodOsc.type = 'triangle';
        woodOsc.frequency.setValueAtTime(tap.freq, tapTime);
        woodOsc.frequency.exponentialRampToValueAtTime(tap.freq * 0.84, tapTime + 0.028);

        woodGain.gain.setValueAtTime(0.0005, tapTime);
        woodGain.gain.linearRampToValueAtTime(tapAmp * 0.55, tapTime + 0.002);
        woodGain.gain.exponentialRampToValueAtTime(0.0005, tapTime + 0.030);

        woodOsc.connect(woodGain);
        woodGain.connect(dest);
        woodOsc.start(tapTime);
        woodOsc.stop(tapTime + 0.036);
      }
    } catch (_) {
      // Ignore scheduling failures
    }
  }

  /**
   * 5. Tasteful soft descending club foul tones (290 Hz -> 195 Hz, triangle through gentle lowpass).
   */
  playFoul() {
    if (!this.enabled) return;
    this.stats.fouls += 1;
    this.lastEvent = { type: 'foul', intensity: 0.6 };

    const ctx = this._acquirePlayableContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const dest = this._outputNode;

      const notes = [
        { delay: 0.0,  freq: 290, dur: 0.16, peak: 0.16, cutoff: 880 },
        { delay: 0.14, freq: 195, dur: 0.24, peak: 0.18, cutoff: 720 },
      ];

      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        const nt = t + n.delay;

        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, nt);

        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(n.cutoff, nt);
        lp.Q.setValueAtTime(0.8, nt);

        g.gain.setValueAtTime(0.0005, nt);
        g.gain.linearRampToValueAtTime(n.peak, nt + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0005, nt + n.dur);

        osc.connect(lp);
        lp.connect(g);
        g.connect(dest);

        osc.start(nt);
        osc.stop(nt + n.dur + 0.015);
      }
    } catch (_) {
      // Ignore scheduling failures
    }
  }

  /**
   * 6. Warm celebratory rising major chord arpeggio (523.25, 659.25, 783.99, 1046.5 Hz)
   *    with gentle harmonic shimmer.
   */
  playVictory() {
    if (!this.enabled) return;
    this.stats.wins += 1;
    this.lastEvent = { type: 'win', intensity: 0.8 };

    const ctx = this._acquirePlayableContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const dest = this._outputNode;
      const freqs = [523.25, 659.25, 783.99, 1046.5];

      for (let i = 0; i < freqs.length; i++) {
        const f = freqs[i];
        const isLast = i === freqs.length - 1;
        const nt = t + i * 0.095;
        const dur = isLast ? 0.68 : 0.42;
        const peak = isLast ? 0.19 : 0.145;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(3200, nt);
        lp.Q.setValueAtTime(0.7, nt);
        lp.connect(dest);

        // Warm fundamental voice
        const fund = ctx.createOscillator();
        const fundGain = ctx.createGain();
        fund.type = 'triangle';
        fund.frequency.setValueAtTime(f, nt);

        fundGain.gain.setValueAtTime(0.0005, nt);
        fundGain.gain.linearRampToValueAtTime(peak, nt + 0.014);
        fundGain.gain.exponentialRampToValueAtTime(0.0005, nt + dur);

        fund.connect(fundGain);
        fundGain.connect(lp);
        fund.start(nt);
        fund.stop(nt + dur + 0.02);

        // Gentle octave harmonic shimmer
        const shimmer = ctx.createOscillator();
        const shimmerGain = ctx.createGain();
        shimmer.type = 'sine';
        shimmer.frequency.setValueAtTime(f * 2, nt);
        shimmer.detune.setValueAtTime(4, nt);

        shimmerGain.gain.setValueAtTime(0.0005, nt);
        shimmerGain.gain.linearRampToValueAtTime(peak * 0.28, nt + 0.02);
        shimmerGain.gain.exponentialRampToValueAtTime(0.0005, nt + dur * 0.85);

        shimmer.connect(shimmerGain);
        shimmerGain.connect(lp);
        shimmer.start(nt);
        shimmer.stop(nt + dur + 0.02);
      }
    } catch (_) {
      // Ignore scheduling failures
    }
  }

  /**
   * 7. Convenience adapter consuming PoolPhysics.stepFrame event bundle:
   *    { ballBallCollisions, cushionCollisions, pocketEvents }.
   */
  playPhysicsEvents(events) {
    if (!this.enabled || !events) return;

    const ballHits = events.ballBallCollisions;
    if (Array.isArray(ballHits) && ballHits.length > 0) {
      // Prioritize highest-energy impacts first during dense break bursts
      const ordered = ballHits.length > 1
        ? ballHits.slice().sort((a, b) => ((b.speed || b.impactSpeed || 0) - (a.speed || a.impactSpeed || 0)))
        : ballHits;
      for (let i = 0; i < ordered.length; i++) {
        const ev = ordered[i];
        if (!ev) continue;
        const spd = ev.speed !== undefined ? ev.speed : ev.impactSpeed;
        this.playBallCollision(spd);
      }
    }

    const cushionHits = events.cushionCollisions;
    if (Array.isArray(cushionHits) && cushionHits.length > 0) {
      for (let i = 0; i < cushionHits.length; i++) {
        const ev = cushionHits[i];
        if (!ev) continue;
        const spd = ev.speed !== undefined ? ev.speed : ev.impactSpeed;
        this.playCushionBounce(spd);
      }
    }

    const pockets = events.pocketEvents;
    if (Array.isArray(pockets) && pockets.length > 0) {
      for (let i = 0; i < pockets.length; i++) {
        const ev = pockets[i];
        if (!ev) continue;
        const spd = ev.speed !== undefined ? ev.speed : ev.entrySpeed;
        this.playPocketDrop(spd);
      }
    }
  }
}
