/* Web Audio: wind, waves, rope, brass */
(function () {
  AOS.Audio = {
    init() {
      this.muted = true;
      this.ctx = null;
      this.nodes = {};
    },

    ensure() {
      if (this.ctx) return this.ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      return this.ctx;
    },

    toggle(userGesture) {
      const ctx = this.ensure();
      if (!ctx) return this.muted;
      if (userGesture && ctx.state === 'suspended') ctx.resume();
      this.muted = !this.muted;
      if (this.muted) this.stop();
      else this.start();
      return this.muted;
    },

    start() {
      const ctx = this.ensure();
      if (!ctx || this.muted) return;
      if (this.nodes.wind) return;
      const wind = ctx.createOscillator();
      wind.type = 'pink' in ctx ? 'sine' : 'sine';
      const windGain = ctx.createGain();
      windGain.gain.value = 0.02;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      wind.connect(filter).connect(windGain).connect(ctx.destination);
      wind.start();
      this.nodes = { wind, windGain, filter };
    },

    stop() {
      for (const k of Object.keys(this.nodes)) {
        try {
          this.nodes[k].stop?.();
          this.nodes[k].disconnect?.();
        } catch (_) {}
      }
      this.nodes = {};
    },

    update(env, boat) {
      if (this.muted || !this.nodes.windGain) return;
      const g = 0.012 + env.trueWindSpd * 0.0018;
      this.nodes.windGain.gain.setTargetAtTime(g, this.ctx.currentTime, 0.2);
      if (this.nodes.filter) {
        this.nodes.filter.frequency.setTargetAtTime(200 + env.trueWindSpd * 18, this.ctx.currentTime, 0.2);
      }
    },

    clickBrass() {
      const ctx = this.ensure();
      if (!ctx || this.muted) return;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.value = 0.08;
      o.connect(g).connect(ctx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      o.stop(ctx.currentTime + 0.09);
    },
  };

  AOS.Audio.init();
})();