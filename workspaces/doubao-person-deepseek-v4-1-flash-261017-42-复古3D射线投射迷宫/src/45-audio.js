/* ============================================================
   45-audio.js — Web Audio 合成音效（零外部音频文件）
   · 所有音效均由振荡器 + 滤波白噪声实时合成
   · AudioContext 延迟到首次用户手势（点击开始 / 按键）时创建并 resume
   · 静音开关：M 键 / HUD 按钮；记录 played 计数供自动化测试验证
   ============================================================ */

class AudioSys {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.muted = false;
    this.played = Object.create(null);
    this.events = [];
    this.mutedSkips = 0;
    this.errors = 0;
    this.masterVolume = 0.5;
    this.supported = typeof (window.AudioContext || window.webkitAudioContext) === 'function';
  }

  /* 首次用户手势时调用：创建 / 恢复 AudioContext */
  ensure() {
    if (!this.supported) return null;
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : this.masterVolume;
        this.master.connect(this.ctx.destination);
        this._buildNoise();
      } catch (err) {
        this.ctx = null;
        this.master = null;
        return null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        const p = this.ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(function () { /* 忽略自动播放限制 */ });
      } catch (err) { /* 忽略 */ }
    }
    return this.ctx;
  }

  _buildNoise() {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * 0.8);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    const rnd = mulberry32(20261225);
    for (let i = 0; i < len; i++) data[i] = rnd() * 2 - 1;
    this.noiseBuf = buf;
  }

  setMuted(v) {
    this.muted = !!v;
    if (this.master) this.master.gain.value = this.muted ? 0 : this.masterVolume;
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  /* 播放合成音效：name 对应 _s_<name> 合成函数 */
  play(name, opts) {
    this.played[name] = (this.played[name] || 0) + 1;
    this.events.push(name);
    if (this.events.length > 48) this.events.shift();
    if (this.muted) { this.mutedSkips++; return false; }
    const ctx = this.ensure();
    if (!ctx) return false;
    const fn = this['_s_' + name];
    if (typeof fn !== 'function') { this.errors++; return false; }
    try {
      fn.call(this, ctx, opts || {});
      return true;
    } catch (err) {
      this.errors++;
      return false;
    }
  }

  /* ---- 合成基元 ---- */
  _tone(ctx, type, f0, f1, t0, dur, vol) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(1, f0), t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    g.gain.setValueAtTime(Math.max(0.0001, vol), t0);
    g.gain.exponentialRampToValueAtTime(0.0006, t0 + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  _noise(ctx, t0, dur, vol, filterType, f0, f1, q) {
    if (!this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const flt = ctx.createBiquadFilter();
    flt.type = filterType || 'lowpass';
    flt.frequency.setValueAtTime(Math.max(20, f0), t0);
    if (f1 && f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    if (q) flt.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0001, vol), t0);
    g.gain.exponentialRampToValueAtTime(0.0006, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    src.start(t0, 0.173);
    src.stop(t0 + dur + 0.03);
  }

  /* ---- 各音效 ---- */
  _s_gunshot(ctx) {
    const t = ctx.currentTime;
    this._noise(ctx, t, 0.24, 0.95, 'lowpass', 3600, 420);
    this._noise(ctx, t, 0.055, 0.5, 'highpass', 1400, 2400);
    this._tone(ctx, 'square', 170, 46, t, 0.16, 0.42);
    this._tone(ctx, 'sine', 95, 34, t, 0.22, 0.5);
  }

  _s_dry(ctx) {
    const t = ctx.currentTime;
    this._tone(ctx, 'square', 360, 170, t, 0.045, 0.15);
    this._noise(ctx, t, 0.025, 0.12, 'highpass', 2200, 2200);
  }

  _s_hit(ctx) {
    const t = ctx.currentTime;
    this._tone(ctx, 'square', 560, 250, t, 0.06, 0.2);
    this._noise(ctx, t, 0.055, 0.26, 'bandpass', 1500, 900, 1.6);
  }

  _s_enemyDeath(ctx) {
    const t = ctx.currentTime;
    this._tone(ctx, 'sawtooth', 250, 52, t, 0.4, 0.3);
    this._noise(ctx, t, 0.44, 0.5, 'lowpass', 1100, 130);
    this._tone(ctx, 'square', 130, 40, t + 0.05, 0.3, 0.16);
  }

  _s_enemyAttack(ctx) {
    const t = ctx.currentTime;
    this._noise(ctx, t, 0.16, 0.34, 'bandpass', 780, 320, 2.2);
    this._tone(ctx, 'sawtooth', 155, 66, t, 0.2, 0.24);
  }

  _s_hurt(ctx) {
    const t = ctx.currentTime;
    this._tone(ctx, 'sine', 135, 48, t, 0.3, 0.55);
    this._noise(ctx, t, 0.24, 0.45, 'lowpass', 520, 140);
    this._tone(ctx, 'square', 88, 40, t, 0.2, 0.22);
  }

  _s_pickupHealth(ctx) {
    const t = ctx.currentTime;
    this._tone(ctx, 'sine', 523, 523, t, 0.1, 0.24);
    this._tone(ctx, 'sine', 784, 784, t + 0.085, 0.1, 0.24);
    this._tone(ctx, 'sine', 1047, 1047, t + 0.17, 0.16, 0.22);
    this._tone(ctx, 'triangle', 261, 261, t, 0.18, 0.16);
  }

  _s_pickupAmmo(ctx) {
    const t = ctx.currentTime;
    this._tone(ctx, 'square', 320, 300, t, 0.05, 0.16);
    this._tone(ctx, 'square', 480, 440, t + 0.055, 0.06, 0.16);
    this._noise(ctx, t, 0.04, 0.16, 'highpass', 2600, 2600);
  }

  _s_unlock(ctx) {
    const t = ctx.currentTime;
    this._tone(ctx, 'sawtooth', 110, 220, t, 0.5, 0.22);
    this._tone(ctx, 'sine', 330, 330, t + 0.05, 0.4, 0.2);
    this._tone(ctx, 'sine', 440, 440, t + 0.16, 0.4, 0.22);
    this._tone(ctx, 'sine', 660, 660, t + 0.28, 0.55, 0.24);
    this._noise(ctx, t, 0.6, 0.2, 'bandpass', 300, 2400, 1.2);
  }

  _s_victory(ctx) {
    const t = ctx.currentTime;
    const notes = [392, 523, 659, 784, 1047];
    for (let i = 0; i < notes.length; i++) {
      this._tone(ctx, 'triangle', notes[i], notes[i], t + i * 0.13, 0.2, 0.26);
      this._tone(ctx, 'square', notes[i] / 2, notes[i] / 2, t + i * 0.13, 0.16, 0.1);
    }
    this._tone(ctx, 'triangle', 1319, 1319, t + 0.68, 0.5, 0.24);
    this._tone(ctx, 'sine', 659, 659, t + 0.68, 0.55, 0.22);
    this._tone(ctx, 'sine', 784, 784, t + 0.68, 0.55, 0.2);
  }

  _s_death(ctx) {
    const t = ctx.currentTime;
    this._tone(ctx, 'sawtooth', 220, 55, t, 0.95, 0.34);
    this._tone(ctx, 'sine', 110, 42, t + 0.1, 1.1, 0.34);
    this._noise(ctx, t, 1.0, 0.4, 'lowpass', 800, 100);
  }

  _s_step(ctx) {
    const t = ctx.currentTime;
    this._noise(ctx, t, 0.055, 0.13, 'lowpass', 200, 120);
    this._tone(ctx, 'sine', 78, 54, t, 0.06, 0.1);
  }

  _s_uiClick(ctx) {
    const t = ctx.currentTime;
    this._tone(ctx, 'square', 620, 520, t, 0.035, 0.1);
  }

  _s_gateHint(ctx) {
    const t = ctx.currentTime;
    this._tone(ctx, 'square', 150, 110, t, 0.16, 0.14);
    this._tone(ctx, 'square', 110, 90, t + 0.16, 0.2, 0.12);
  }
}