(() => {
  'use strict';
  const RI = window.ReefEcoInternal;

  RI.ReefAudio = class ReefAudio {
    constructor() {
      this.enabled = false;
      this.ctx = null;
      this.master = null;
      this.noise = null;
      this.bubbleTimer = 0;
    }

    _ensure() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.0001;
      this.master.connect(this.ctx.destination);

      const bufferSize = 2 * this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      }
      this.noise = this.ctx.createBufferSource();
      this.noise.buffer = buf;
      this.noise.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      const ng = this.ctx.createGain();
      ng.gain.value = 0.18;
      this.noise.connect(filter);
      filter.connect(ng);
      ng.connect(this.master);
      this.noise.start();
    }

    setEnabled(on) {
      this.enabled = !!on;
      if (this.enabled) {
        this._ensure();
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
        if (this.master) this.master.gain.setTargetAtTime(0.22, this.ctx.currentTime, 0.08);
      } else if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      }
    }

    tick(dt, intensity) {
      if (!this.enabled || !this.ctx) return;
      this.bubbleTimer -= dt;
      if (this.bubbleTimer <= 0) {
        this.bubbleTimer = 0.18 + Math.random() * 0.55;
        this._bubble(0.4 + (intensity || 0.4) * 0.6);
      }
    }

    _bubble(amp) {
      if (!this.ctx || !this.master) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const f0 = 380 + Math.random() * 720;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.8, t + 0.12);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05 * amp, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.18);
    }
  };
})();
