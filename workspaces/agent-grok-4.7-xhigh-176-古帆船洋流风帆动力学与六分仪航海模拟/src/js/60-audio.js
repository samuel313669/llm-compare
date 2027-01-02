/* Native Web Audio: sea wash, wind hiss, canvas flap, rigging, brass. */
(function (AOS) {
  "use strict";

  const MASTER_ON = 0.7;
  const EPS = 0.0001;

  function clamp(v, a, b) {
    if (AOS.clamp) return AOS.clamp(v, a, b);
    return Math.max(a, Math.min(b, v));
  }

  function finite(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function firstFinite(fallback) {
    for (let i = 1; i < arguments.length; i++) {
      const v = arguments[i];
      if (typeof v === "number" && Number.isFinite(v)) return v;
    }
    return fallback;
  }

  function nowOf(ctx) {
    return ctx ? ctx.currentTime : 0;
  }

  function rampParam(param, value, tau, ctx) {
    if (!param || !ctx) return;
    const t = nowOf(ctx);
    const target = Number.isFinite(value) ? value : 0;
    try {
      param.cancelScheduledValues(t);
      param.setTargetAtTime(target, t, Math.max(0.012, tau || 0.08));
    } catch (_) {
      try {
        param.value = target;
      } catch (__) {}
    }
  }

  function makeNoiseBuffer(ctx, seconds, kind) {
    const sr = ctx.sampleRate || 44100;
    const n = Math.max(1, Math.floor(sr * seconds));
    const buf = ctx.createBuffer(1, n, sr);
    const d = buf.getChannelData(0);
    if (kind === "white") {
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    }
    if (kind === "brown") {
      let last = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = clamp(last * 3.4, -1, 1);
      }
      return buf;
    }
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = clamp((b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11, -1, 1);
      b6 = w * 0.115926;
    }
    return buf;
  }

  function loopSource(ctx, buffer) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.start();
    return src;
  }

  function disconnectSafe(node) {
    if (!node) return;
    try {
      node.disconnect();
    } catch (_) {}
  }

  function stopSafe(node) {
    if (!node) return;
    try {
      node.stop();
    } catch (_) {}
    disconnectSafe(node);
  }

  const Audio = {
    muted: true,
    ctx: null,
    _bus: false,
    _bed: false,
    _running: false,
    _master: null,
    _comp: null,
    _nodes: null,
    _noise: null,
    _stopGen: 0,
    _luffPhase: 0,
    _wavePhase: 0,
    _tickAcc: 0,
    _creakAcc: 0,
    _wasAground: false,
    _agroundPrimed: false,
    _lastHeel: 0,
    _clickGate: 0,

    unlock() {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        if (!this.ctx) this.ctx = new AC();
        if (this.ctx.state === "suspended" || this.ctx.state === "interrupted") {
          const p = this.ctx.resume();
          if (p && typeof p.catch === "function") p.catch(function () {});
        }
        this._ensureBus();
        return this.ctx;
      } catch (_) {
        this.ctx = null;
        return null;
      }
    },

    setMuted(flag) {
      try {
        this.muted = !!flag;
        if (this.muted) {
          this._fadeMaster(0, 0.05);
          this.stop();
        } else {
          this.unlock();
          this.start();
        }
      } catch (_) {
        this.muted = !!flag;
      }
      return this.muted;
    },

    start() {
      try {
        if (this.muted) return;
        this.unlock();
        if (!this.ctx) return;
        this._ensureBus();
        this._ensureBed();
        this._running = true;
        this._stopGen += 1;
        this._fadeMaster(MASTER_ON, 0.08);
      } catch (_) {}
    },

    stop() {
      try {
        this._running = false;
        this._fadeMaster(0, 0.05);
        const gen = ++this._stopGen;
        const self = this;
        setTimeout(function () {
          if (self._stopGen !== gen || self._running) return;
          self._teardownBed();
        }, 140);
      } catch (_) {
        this._running = false;
      }
    },

    update(state, env, dt) {
      try {
        const pack = this._normalize(state, env, dt);
        const st = pack.state;
        const ev = pack.env;
        const step = pack.dt;
        const world = AOS.World && AOS.World.state ? AOS.World.state : null;

        const aground = !!(
          st.aground ||
          (world && world.aground) ||
          ev.aground
        );
        if (!this._agroundPrimed) {
          this._wasAground = aground;
          this._agroundPrimed = true;
        } else if (aground && !this._wasAground) {
          this._playThud();
        }
        this._wasAground = aground;

        const sextantOpen = !!(
          st.sextantOpen ||
          ev.sextantOpen ||
          (AOS.Nav && AOS.Nav.sextantOpen)
        );

        if (this.muted || !this._running || !this.ctx || !this._nodes) {
          this._tickAcc = sextantOpen ? this._tickAcc : 0;
          return;
        }

        if (this.ctx.state === "suspended") {
          const p = this.ctx.resume();
          if (p && typeof p.catch === "function") p.catch(function () {});
        }

        const wave = clamp(firstFinite(0.35, ev.wave, ev.waveScale, st.wave, st.waveScale), 0, 1.4);
        const sog = Math.max(
          0,
          firstFinite(0, st.sog, world && world.sog, st.stw)
        );
        const stw = firstFinite(sog, st.stw);
        const aws = this._apparentSpeed(st, ev);
        const gust = clamp(firstFinite(0, ev.gust, st.gust), 0, 1.5);
        const heel = firstFinite(0, st.heel);
        const drive = firstFinite(0, st.drive, st.thrust);
        const luffing = !!(st.luffing || st.inIrons);
        const heelN = clamp(Math.abs(heel) / 28, 0, 1.35);
        const driveN = clamp(Math.tanh(Math.abs(drive) * 0.55), 0, 1);
        const sogN = clamp(Math.max(sog, Math.abs(stw)) / 8, 0, 1.3);
        const awsN = clamp(aws / 22, 0, 1.4);
        const waveN = clamp(wave, 0, 1.2);

        this._wavePhase += step * (0.16 + waveN * 0.14 + sogN * 0.05);
        const swell = 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(this._wavePhase * Math.PI * 2));

        const seaGain = 0.018 + waveN * 0.07 * swell + sogN * 0.028;
        const washGain = 0.006 + sogN * 0.045 * (0.7 + 0.3 * swell) + waveN * 0.012;
        const windGain = 0.008 + awsN * 0.055 + gust * 0.018 * awsN;
        const rigGain = 0.004 + heelN * 0.028 + driveN * 0.022;
        const creakGain = 0.002 + heelN * 0.018 + Math.abs(heel - this._lastHeel) * 0.004;

        const nodes = this._nodes;
        const ctx = this.ctx;
        rampParam(nodes.seaGain.gain, seaGain, 0.12, ctx);
        rampParam(nodes.washGain.gain, washGain, 0.1, ctx);
        rampParam(nodes.windGain.gain, windGain, 0.1, ctx);
        rampParam(nodes.rigGain.gain, rigGain, 0.14, ctx);
        rampParam(nodes.creakGain.gain, creakGain, 0.12, ctx);

        rampParam(nodes.seaFilter.frequency, 160 + waveN * 140 + sogN * 80, 0.16, ctx);
        rampParam(nodes.washFilter.frequency, 420 + sogN * 380 + waveN * 90, 0.14, ctx);
        rampParam(nodes.windFilter.frequency, 780 + aws * 48 + gust * 220, 0.12, ctx);
        rampParam(nodes.windHp.frequency, 520 + aws * 18, 0.14, ctx);
        rampParam(nodes.rigFilter.frequency, 280 + heelN * 160 + driveN * 90, 0.16, ctx);
        rampParam(nodes.creakOsc.frequency, 78 + heelN * 46 + driveN * 18, 0.18, ctx);
        rampParam(nodes.waveLfo.frequency, 0.14 + waveN * 0.1 + sogN * 0.04, 0.3, ctx);
        rampParam(nodes.waveDepth.gain, 0.012 + waveN * 0.028, 0.2, ctx);

        if (luffing) {
          const flapHz = 2.15 + awsN * 1.35 + gust * 0.4;
          this._luffPhase += step * flapHz;
          const cycle = this._luffPhase - Math.floor(this._luffPhase);
          let burst = 0;
          if (cycle < 0.07) burst = cycle / 0.07;
          else if (cycle < 0.38) burst = 1 - (cycle - 0.07) / 0.31;
          burst = burst * burst;
          const luffGain = (0.02 + awsN * 0.07) * burst;
          rampParam(nodes.luffGain.gain, luffGain, 0.018, ctx);
          rampParam(nodes.luffFilter.frequency, 980 + aws * 22, 0.08, ctx);
        } else {
          this._luffPhase = 0;
          rampParam(nodes.luffGain.gain, 0, 0.06, ctx);
        }

        this._creakAcc += step * (0.12 + heelN * 0.85 + driveN * 0.35);
        if (this._creakAcc >= 1 && (heelN > 0.22 || driveN > 0.28)) {
          this._creakAcc = 0;
          this._playCreak(heelN, driveN);
        }
        this._lastHeel = heel;

        if (sextantOpen) {
          this._tickAcc += step;
          let ticks = 0;
          while (this._tickAcc >= 1 && ticks < 2) {
            this._tickAcc -= 1;
            this._playTick();
            ticks += 1;
          }
        } else {
          this._tickAcc = 0;
        }
      } catch (_) {}
    },

    click() {
      try {
        if (this.muted) return;
        const tNow = typeof performance !== "undefined" ? performance.now() : Date.now();
        if (tNow - this._clickGate < 28) return;
        this._clickGate = tNow;
        this.unlock();
        if (!this.ctx || !this._master) return;
        if (this._master.gain.value < 0.05) this._fadeMaster(MASTER_ON, 0.02);
        this._playClick();
      } catch (_) {}
    },

    _normalize(state, env, dt) {
      let st = state && typeof state === "object" ? state : {};
      let ev = env && typeof env === "object" ? env : {};
      let step = dt;
      if (typeof env === "number" && dt == null) {
        step = env;
        ev = {};
      }
      if (
        st.trueWindSpd != null &&
        st.stw == null &&
        ev.stw != null
      ) {
        const tmp = st;
        st = ev;
        ev = tmp;
      }
      return {
        state: st,
        env: ev,
        dt: clamp(finite(step, 1 / 60), 0, 0.25),
      };
    },

    _apparentSpeed(st, ev) {
      const direct = firstFinite(
        NaN,
        st.apparentWindSpd,
        st.appWindSpd,
        st.aws,
        st.awSpd,
        ev.apparentWindSpd,
        ev.appWindSpd
      );
      if (Number.isFinite(direct)) return Math.max(0, direct);
      if (st._aw && Number.isFinite(st._aw.spd)) return Math.max(0, st._aw.spd);
      const tws = firstFinite(0, ev.trueWindSpd, st.trueWindSpd);
      const twd = firstFinite(0, ev.trueWindDir, st.trueWindDir);
      const hdg = firstFinite(0, st.hdg);
      const stw = firstFinite(0, st.stw);
      if (AOS.Physics && typeof AOS.Physics.apparentWind === "function") {
        try {
          const aw = AOS.Physics.apparentWind(twd, tws, hdg, stw);
          if (aw && Number.isFinite(aw.spd)) return Math.max(0, aw.spd);
        } catch (_) {}
      }
      return Math.max(0, tws);
    },

    _ensureBus() {
      if (!this.ctx || this._bus) return;
      const ctx = this.ctx;
      const master = ctx.createGain();
      master.gain.value = 0;
      const comp = ctx.createDynamicsCompressor();
      try {
        comp.threshold.value = -16;
        comp.knee.value = 10;
        comp.ratio.value = 3.2;
        comp.attack.value = 0.008;
        comp.release.value = 0.16;
      } catch (_) {}
      master.connect(comp);
      comp.connect(ctx.destination);
      this._master = master;
      this._comp = comp;
      this._bus = true;
    },

    _ensureBed() {
      if (!this.ctx || !this._master || this._bed) return;
      const ctx = this.ctx;
      if (!this._noise) {
        this._noise = {
          brown: makeNoiseBuffer(ctx, 3.2, "brown"),
          pink: makeNoiseBuffer(ctx, 2.8, "pink"),
          white: makeNoiseBuffer(ctx, 2.4, "white"),
        };
      }

      const seaSrc = loopSource(ctx, this._noise.brown);
      const seaFilter = ctx.createBiquadFilter();
      seaFilter.type = "lowpass";
      seaFilter.frequency.value = 220;
      seaFilter.Q.value = 0.7;
      const seaGain = ctx.createGain();
      seaGain.gain.value = 0;
      seaSrc.connect(seaFilter);
      seaFilter.connect(seaGain);
      seaGain.connect(this._master);

      const washSrc = loopSource(ctx, this._noise.pink);
      const washFilter = ctx.createBiquadFilter();
      washFilter.type = "bandpass";
      washFilter.frequency.value = 520;
      washFilter.Q.value = 0.85;
      const washGain = ctx.createGain();
      washGain.gain.value = 0;
      washSrc.connect(washFilter);
      washFilter.connect(washGain);
      washGain.connect(this._master);

      const windSrc = loopSource(ctx, this._noise.pink);
      const windHp = ctx.createBiquadFilter();
      windHp.type = "highpass";
      windHp.frequency.value = 640;
      windHp.Q.value = 0.6;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = "bandpass";
      windFilter.frequency.value = 1400;
      windFilter.Q.value = 0.7;
      const windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windHp);
      windHp.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(this._master);

      const luffSrc = loopSource(ctx, this._noise.white);
      const luffFilter = ctx.createBiquadFilter();
      luffFilter.type = "bandpass";
      luffFilter.frequency.value = 1180;
      luffFilter.Q.value = 1.15;
      const luffGain = ctx.createGain();
      luffGain.gain.value = 0;
      luffSrc.connect(luffFilter);
      luffFilter.connect(luffGain);
      luffGain.connect(this._master);

      const rigSrc = loopSource(ctx, this._noise.pink);
      const rigFilter = ctx.createBiquadFilter();
      rigFilter.type = "bandpass";
      rigFilter.frequency.value = 340;
      rigFilter.Q.value = 1.4;
      const rigGain = ctx.createGain();
      rigGain.gain.value = 0;
      rigSrc.connect(rigFilter);
      rigFilter.connect(rigGain);
      rigGain.connect(this._master);

      const creakOsc = ctx.createOscillator();
      creakOsc.type = "sawtooth";
      creakOsc.frequency.value = 92;
      const creakFilter = ctx.createBiquadFilter();
      creakFilter.type = "bandpass";
      creakFilter.frequency.value = 410;
      creakFilter.Q.value = 2.4;
      const creakGain = ctx.createGain();
      creakGain.gain.value = 0;
      creakOsc.connect(creakFilter);
      creakFilter.connect(creakGain);
      creakGain.connect(this._master);
      creakOsc.start();

      const waveLfo = ctx.createOscillator();
      waveLfo.type = "sine";
      waveLfo.frequency.value = 0.2;
      const waveDepth = ctx.createGain();
      waveDepth.gain.value = 0.02;
      waveLfo.connect(waveDepth);
      waveDepth.connect(seaGain.gain);
      waveLfo.start();

      this._nodes = {
        seaSrc,
        seaFilter,
        seaGain,
        washSrc,
        washFilter,
        washGain,
        windSrc,
        windHp,
        windFilter,
        windGain,
        luffSrc,
        luffFilter,
        luffGain,
        rigSrc,
        rigFilter,
        rigGain,
        creakOsc,
        creakFilter,
        creakGain,
        waveLfo,
        waveDepth,
      };
      this._bed = true;
    },

    _fadeMaster(value, tau) {
      if (!this.ctx || !this._master) return;
      rampParam(this._master.gain, value, tau, this.ctx);
    },

    _teardownBed() {
      const n = this._nodes;
      if (!n) {
        this._bed = false;
        return;
      }
      stopSafe(n.seaSrc);
      stopSafe(n.washSrc);
      stopSafe(n.windSrc);
      stopSafe(n.luffSrc);
      stopSafe(n.rigSrc);
      stopSafe(n.creakOsc);
      stopSafe(n.waveLfo);
      disconnectSafe(n.seaFilter);
      disconnectSafe(n.seaGain);
      disconnectSafe(n.washFilter);
      disconnectSafe(n.washGain);
      disconnectSafe(n.windHp);
      disconnectSafe(n.windFilter);
      disconnectSafe(n.windGain);
      disconnectSafe(n.luffFilter);
      disconnectSafe(n.luffGain);
      disconnectSafe(n.rigFilter);
      disconnectSafe(n.rigGain);
      disconnectSafe(n.creakFilter);
      disconnectSafe(n.creakGain);
      disconnectSafe(n.waveDepth);
      this._nodes = null;
      this._bed = false;
    },

    _dest() {
      return this._master || (this.ctx && this.ctx.destination);
    },

    _playPartial(freq, dur, peak, type, slideTo) {
      if (!this.ctx || this.muted) return;
      const ctx = this.ctx;
      const dest = this._dest();
      if (!dest) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      g.gain.setValueAtTime(EPS, t);
      g.gain.exponentialRampToValueAtTime(Math.max(peak, EPS * 2), t + 0.005);
      g.gain.exponentialRampToValueAtTime(EPS, t + dur);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + dur + 0.03);
      osc.onended = function () {
        disconnectSafe(osc);
        disconnectSafe(g);
      };
    },

    _playNoiseBurst(dur, peak, freq, q, kind) {
      if (!this.ctx || this.muted || !this._noise) return;
      const ctx = this.ctx;
      const dest = this._dest();
      if (!dest) return;
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this._noise[kind] || this._noise.white;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = freq;
      filter.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(EPS, t);
      g.gain.exponentialRampToValueAtTime(Math.max(peak, EPS * 2), t + 0.008);
      g.gain.exponentialRampToValueAtTime(EPS, t + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(dest);
      src.start(t);
      src.stop(t + dur + 0.03);
      src.onended = function () {
        disconnectSafe(src);
        disconnectSafe(filter);
        disconnectSafe(g);
      };
    },

    _playClick() {
      this._ensureNoise();
      this._playPartial(1520, 0.055, 0.07, "triangle");
      this._playPartial(2280, 0.04, 0.035, "sine");
      this._playPartial(860, 0.03, 0.02, "square");
      this._playNoiseBurst(0.028, 0.03, 2400, 1.6, "white");
    },

    _playTick() {
      if (this.muted || !this._running) return;
      this._playPartial(1760, 0.038, 0.028, "triangle");
      this._playPartial(2640, 0.026, 0.014, "sine");
      this._playNoiseBurst(0.018, 0.012, 3100, 2.2, "white");
    },

    _playCreak(heelN, driveN) {
      if (this.muted || !this._running) return;
      const base = 96 + heelN * 40;
      this._playPartial(base, 0.16, 0.018 + driveN * 0.012, "sawtooth", base * 0.72);
      this._playNoiseBurst(0.12, 0.016 + heelN * 0.02, 380 + heelN * 80, 2.8, "pink");
    },

    _playThud() {
      if (this.muted) return;
      this.unlock();
      if (!this.ctx) return;
      this._ensureBus();
      this._ensureNoise();
      if (!this.muted && this._master && this._master.gain.value < 0.05) {
        this._fadeMaster(MASTER_ON, 0.03);
      }
      this._playPartial(58, 0.34, 0.16, "sine", 32);
      this._playPartial(92, 0.18, 0.06, "triangle", 48);
      this._playNoiseBurst(0.26, 0.09, 140, 0.8, "brown");
    },

    _ensureNoise() {
      if (!this.ctx) return;
      if (this._noise) return;
      this._noise = {
        brown: makeNoiseBuffer(this.ctx, 3.2, "brown"),
        pink: makeNoiseBuffer(this.ctx, 2.8, "pink"),
        white: makeNoiseBuffer(this.ctx, 2.4, "white"),
      };
    },
  };

  AOS.Audio = Audio;
})(window.AOS || (window.AOS = {}));
