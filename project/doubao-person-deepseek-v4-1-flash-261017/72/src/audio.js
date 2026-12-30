// 程序化音频引擎：三张地图 + 菜单的程序化音乐/环境声与全部音效，全部由 WebAudio 实时合成
const NOTE = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

const THEMES = {
  menu: {
    bpm: 76, steps: 16, root: 45, scale: [0, 3, 5, 7, 10, 12, 15],
    pad: [[45, 52, 57, 60], [41, 48, 52, 59], [43, 50, 55, 62], [38, 45, 50, 57]],
    bass: [0, null, null, null, null, 0, null, null, 0, null, null, 3, null, null, null, null],
    arp: [0, null, 2, null, 4, null, 3, null, 5, null, null, 4, null, 2, null, null],
    kick: [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
    hat: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    wave: 'sine', arpVol: 0.11, bassVol: 0.15, padVol: 0.075, amb: [180, 0.05, 'sine'],
  },
  'map-1': {
    bpm: 112, steps: 16, root: 45, scale: [0, 2, 3, 5, 7, 8, 10, 12],
    pad: [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 58], [38, 45, 50, 53]],
    bass: [0, null, 0, null, 7, null, 0, null, 0, null, 0, null, 5, null, 7, null],
    arp: [0, 2, 4, 6, 5, 4, 2, 4, 7, 6, 4, 2, 5, 4, 2, 1],
    kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1],
    hat: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1],
    wave: 'triangle', arpVol: 0.09, bassVol: 0.2, padVol: 0.06, amb: [110, 0.045, 'sawtooth'],
  },
  'map-2': {
    bpm: 96, steps: 16, root: 38, scale: [0, 2, 3, 5, 7, 9, 10, 12],
    pad: [[38, 45, 50, 53], [34, 41, 46, 50], [36, 43, 48, 53], [45, 52, 57, 59]],
    bass: [0, null, null, 0, null, null, 7, null, 0, null, 0, null, 5, null, 3, null],
    arp: [null, 4, null, 2, null, 4, 5, null, null, 7, null, 5, null, 4, 2, null],
    kick: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
    hat: [0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1],
    wave: 'sawtooth', arpVol: 0.075, bassVol: 0.19, padVol: 0.085, amb: [70, 0.055, 'sawtooth'],
  },
  'map-3': {
    bpm: 86, steps: 16, root: 40, scale: [0, 1, 3, 5, 7, 8, 10, 12],
    pad: [[40, 47, 52, 55], [41, 48, 53, 56], [38, 45, 50, 53], [36, 43, 48, 52]],
    bass: [0, null, 0, null, null, 1, null, null, 0, null, 0, null, 7, null, null, 5],
    arp: [0, null, null, 3, null, 2, null, null, 5, null, 4, null, null, 3, null, 6],
    kick: [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0],
    hat: [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
    wave: 'square', arpVol: 0.06, bassVol: 0.2, padVol: 0.08, amb: [55, 0.06, 'square'],
    clank: true,
  },
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ok = false;
    this.unlocked = false;
    this.muted = false;
    this.vol = { master: 0.8, music: 0.62, sfx: 0.85 };
    this.themeId = 'menu';
    this.inBattle = false;
    this.step = 0;
    this.nextTime = 0;
    this.timer = null;
    this.ambNodes = null;
    this._lastSfx = new Map();
    this._loadSettings();
  }

  _loadSettings() {
    try {
      const raw = localStorage.getItem('xiyu_td_audio_v1');
      if (raw) {
        const s = JSON.parse(raw);
        if (s && typeof s === 'object') {
          if (s.vol) this.vol = { ...this.vol, ...s.vol };
          this.muted = !!s.muted;
        }
      }
    } catch (e) { /* ignore */ }
  }

  saveSettings() {
    try { localStorage.setItem('xiyu_td_audio_v1', JSON.stringify({ vol: this.vol, muted: this.muted })); } catch (e) { /* ignore */ }
  }

  /** 首次用户手势时调用：创建 AudioContext 并开始调度 */
  unlock() {
    if (this.unlocked) { this._resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.vol.master;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.22;
      this.master.connect(comp); comp.connect(ctx.destination);
      this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.vol.music; this.musicBus.connect(this.master);
      this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.vol.sfx; this.sfxBus.connect(this.master);
      this.ambBus = ctx.createGain(); this.ambBus.gain.value = this.vol.music * 0.9; this.ambBus.connect(this.master);
      // 噪声缓冲
      const len = ctx.sampleRate * 2;
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      let seed = 12345;
      for (let i = 0; i < len; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; d[i] = seed / 2147483648 - 1; }
      this.unlocked = true;
      this.ok = true;
      this._startAmbient();
      this.nextTime = ctx.currentTime + 0.08;
      this._applyTheme(true);
      this.timer = setInterval(() => this._schedule(), 40);
      this._resume();
    } catch (e) {
      this.ok = false;
    }
  }

  _resume() {
    try { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) { /* ignore */ }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.ok) this.master.gain.setTargetAtTime(this.muted ? 0 : this.vol.master, this.ctx.currentTime, 0.03);
    this.saveSettings();
  }

  setVolume(kind, v) {
    this.vol[kind] = Math.max(0, Math.min(1, v));
    if (this.ok) {
      const t = this.ctx.currentTime;
      if (kind === 'master') this.master.gain.setTargetAtTime(this.muted ? 0 : this.vol.master, t, 0.03);
      if (kind === 'music') { this.musicBus.gain.setTargetAtTime(this.vol.music, t, 0.03); this.ambBus.gain.setTargetAtTime(this.vol.music * 0.9, t, 0.03); }
      if (kind === 'sfx') this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, 0.03);
    }
    this.saveSettings();
  }

  setTheme(themeId, inBattle = false) {
    this.inBattle = inBattle;
    if (this.themeId === themeId && this._themeStarted) return;
    const prevId = this.themeId;
    this.themeId = THEMES[themeId] ? themeId : 'menu';
    if (this.themeId !== prevId) this.step = 0;
    this._applyTheme(false);
  }

  _applyTheme(immediate) {
    if (!this.ok) return;
    const th = THEMES[this.themeId] || THEMES.menu;
    const t = this.ctx.currentTime;
    this._themeStarted = true;
    if (this.ambNodes) {
      try {
        const { filt, drone, lfoGain, drone2 } = this.ambNodes;
        filt.frequency.setTargetAtTime(th.amb[0] * 5, t, 0.6);
        drone.frequency.setTargetAtTime(th.amb[0], t, 0.6);
        drone2.frequency.setTargetAtTime(th.amb[0] * 1.5, t, 0.6);
        if (immediate) lfoGain.gain.value = th.amb[1] * 2.2;
        else lfoGain.gain.setTargetAtTime(th.amb[1] * 2.2, t, 0.4);
      } catch (e) { /* ignore */ }
    }
    this.nextTime = Math.max(this.nextTime, t + 0.06);
  }

  _startAmbient() {
    const ctx = this.ctx;
    try {
      const src = ctx.createBufferSource();
      src.buffer = this.noise; src.loop = true;
      const filt = ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = 600; filt.Q.value = 0.7;
      const g = ctx.createGain(); g.gain.value = 0.055;
      const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.09;
      const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.1;
      lfo.connect(lfoGain); lfoGain.connect(g.gain);
      src.connect(filt); filt.connect(g); g.connect(this.ambBus);
      src.start();
      const drone = ctx.createOscillator(); drone.type = 'sine'; drone.frequency.value = 110;
      const dg = ctx.createGain(); dg.gain.value = 0.03;
      drone.connect(dg); dg.connect(this.ambBus); drone.start();
      const drone2 = ctx.createOscillator(); drone2.type = 'triangle'; drone2.frequency.value = 165;
      const dg2 = ctx.createGain(); dg2.gain.value = 0.012;
      drone2.connect(dg2); dg2.connect(this.ambBus); drone2.start();
      const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.07;
      const lfo2g = ctx.createGain(); lfo2g.gain.value = 0.012;
      lfo2.connect(lfo2g); lfo2g.connect(dg.gain); lfo2.start();
      lfo.start();
      this.ambNodes = { filt, drone, drone2, lfoGain };
    } catch (e) { /* ignore */ }
  }

  _schedule() {
    if (!this.ok || !this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const th = THEMES[this.themeId] || THEMES.menu;
    const stepDur = 60 / th.bpm / 4;
    if (this.nextTime < ctx.currentTime - 0.25) this.nextTime = ctx.currentTime + 0.05;
    let guard = 0;
    while (this.nextTime < ctx.currentTime + 0.16 && guard++ < 8) {
      this._scheduleStep(th, this.step, this.nextTime, stepDur);
      this.step++;
      this.nextTime += stepDur;
    }
  }

  _scheduleStep(th, step, t, dur) {
    const s = step % 16;
    const bar = Math.floor(step / 16);
    // 低音
    const bv = th.bass[s];
    if (bv != null) {
      const midi = th.root - 12 + bv;
      this._tone(th.wave === 'sine' ? 'triangle' : th.wave, NOTE(midi), t, dur * 1.7, th.bassVol, 340, 0.6);
    }
    // 琶音
    const av = th.arp[s];
    if (av != null) {
      const midi = th.root + 12 + th.scale[av % th.scale.length];
      this._tone(th.wave, NOTE(midi), t, dur * 1.15, th.arpVol, 2600, 1.6);
    }
    // 铺底和弦（每 4 小节换一次）
    if (s === 0 && bar % 2 === 0) {
      const chord = th.pad[Math.floor(bar / 2) % th.pad.length];
      for (const m of chord) {
        this._tone('sine', NOTE(m), t, dur * 16 * 1.9, th.padVol, 1100, 0.8);
        this._tone('triangle', NOTE(m + 12), t, dur * 16 * 1.9, th.padVol * 0.35, 1500, 0.8);
      }
    }
    // 鼓
    if (th.kick[s]) this._kick(t, th.kick[s]);
    if (th.hat[s]) this._hat(t);
    if (s === 6 || s === 14) this._snare(t, s === 14 ? 0.05 : 0.03);
    if (th.clank && s === 4) this._clank(t);
  }

  _tone(type, freq, t, dur, vol, cutoff = 2000, q = 1) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type; o.frequency.value = freq;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = q;
    const g = ctx.createGain();
    const a = Math.min(0.03, dur * 0.2);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(this.musicBus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  _kick(t, v = 1) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.32 * v, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(this.musicBus);
    o.start(t); o.stop(t + 0.26);
  }

  _hat(t) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    s.playbackRate.value = 1.7;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.055, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    s.connect(f); f.connect(g); g.connect(this.musicBus);
    s.start(t, Math.random() * 0.5); s.stop(t + 0.06);
  }

  _snare(t, v = 0.04) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    s.connect(f); f.connect(g); g.connect(this.musicBus);
    s.start(t, Math.random() * 0.7); s.stop(t + 0.15);
  }

  _clank(t) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(510, t);
    o.frequency.exponentialRampToValueAtTime(260, t + 0.08);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 820; f.Q.value = 4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(f); f.connect(g); g.connect(this.musicBus);
    o.start(t); o.stop(t + 0.2);
  }

  // ------------------------------------------------------------------ 音效
  sfx(name, opt = {}) {
    if (!this.ok || this.muted) return;
    const now = this.ctx.currentTime;
    // 同一音效 30ms 内限流，避免高频战斗时爆音
    const last = this._lastSfx.get(name) || -1;
    if (now - last < 0.032) return;
    this._lastSfx.set(name, now);
    const t = now + 0.002;
    const v = opt.vol ?? 1;
    switch (name) {
      case 'hover': this._blip('sine', 880, t, 0.04, 0.025 * v, 1800); break;
      case 'click': this._blip('triangle', 660, t, 0.07, 0.09 * v, 2600); this._blip('triangle', 990, t + 0.045, 0.07, 0.06 * v, 2600); break;
      case 'back': this._blip('triangle', 520, t, 0.08, 0.07 * v, 1800); this._blip('triangle', 390, t + 0.05, 0.09, 0.06 * v, 1800); break;
      case 'error': this._blip('square', 190, t, 0.12, 0.08 * v, 700); this._blip('square', 150, t + 0.09, 0.14, 0.07 * v, 600); break;
      case 'place': this._blip('triangle', 300, t, 0.1, 0.14 * v, 1400); this._blip('triangle', 600, t + 0.06, 0.12, 0.1 * v, 2400); this._noiseHit(t, 0.08, 0.05 * v, 'bandpass', 1200); break;
      case 'upgrade': [523, 659, 784, 1047].forEach((f, i) => this._blip('triangle', f, t + i * 0.055, 0.14, 0.11 * v, 3000)); break;
      case 'sell': this._blip('triangle', 520, t, 0.1, 0.1 * v, 2000); this._blip('triangle', 330, t + 0.08, 0.14, 0.09 * v, 1800); break;
      case 'shot': this._blip('sawtooth', 900, t, 0.08, 0.06 * v, 2400); this._blip('sine', 1500, t, 0.06, 0.04 * v, 3000); break;
      case 'pierce': this._blip('sawtooth', 1400, t, 0.12, 0.07 * v, 3200); this._noiseHit(t, 0.1, 0.04 * v, 'highpass', 2400); break;
      case 'bolt': this._blip('sawtooth', 420, t, 0.1, 0.07 * v, 1500); this._noiseHit(t, 0.07, 0.05 * v, 'bandpass', 900); break;
      case 'pulse': this._blip('sine', 240, t, 0.22, 0.12 * v, 900); this._blip('sine', 480, t + 0.03, 0.2, 0.06 * v, 1600); break;
      case 'kill': this._noiseHit(t, 0.12, 0.07 * v, 'bandpass', 1400); this._blip('triangle', 620, t + 0.02, 0.1, 0.06 * v, 1800); break;
      case 'boss_kill': this._boom(t, 0.34 * v); this._blip('sawtooth', 90, t, 0.9, 0.16 * v, 700); this._blip('triangle', 440, t + 0.1, 0.6, 0.1 * v, 1600); break;
      case 'leak': this._blip('square', 220, t, 0.16, 0.12 * v, 800); this._blip('square', 160, t + 0.12, 0.24, 0.12 * v, 600); break;
      case 'tower_lost': this._boom(t, 0.24 * v); this._blip('sawtooth', 150, t, 0.3, 0.12 * v, 700); break;
      case 'trap': this._blip('sine', 520, t, 0.2, 0.1 * v, 1800); this._blip('sine', 780, t + 0.08, 0.22, 0.08 * v, 2000); this._noiseHit(t, 0.2, 0.05 * v, 'bandpass', 1800); break;
      case 'shield_up': [392, 523, 659].forEach((f, i) => this._blip('sine', f, t + i * 0.06, 0.3, 0.09 * v, 2400)); break;
      case 'shield_break': this._blip('sawtooth', 700, t, 0.16, 0.1 * v, 2800); this._noiseHit(t, 0.16, 0.07 * v, 'highpass', 1600); break;
      case 'item_isolate': this._blip('sine', 520, t, 0.14, 0.11 * v, 2000); this._blip('sine', 260, t + 0.08, 0.24, 0.1 * v, 1200); this._noiseHit(t, 0.14, 0.05 * v, 'bandpass', 900); break;
      case 'item_downgrade': this._blip('sawtooth', 480, t, 0.3, 0.08 * v, 1200); this._blip('sawtooth', 320, t + 0.1, 0.34, 0.08 * v, 1000); break;
      case 'item_restore': [523, 659, 880].forEach((f, i) => this._blip('sine', f, t + i * 0.05, 0.18, 0.09 * v, 2800)); break;
      case 'wave_start': this._blip('square', 330, t, 0.12, 0.07 * v, 1500); this._blip('square', 440, t + 0.12, 0.18, 0.08 * v, 1700); break;
      case 'wave_clear': [523, 659, 784].forEach((f, i) => this._blip('triangle', f, t + i * 0.07, 0.22, 0.1 * v, 2600)); break;
      case 'boss_warn': this._blip('sawtooth', 180, t, 0.35, 0.13 * v, 900); this._blip('sawtooth', 240, t + 0.35, 0.4, 0.13 * v, 1000); break;
      case 'boss_phase': this._boom(t, 0.3 * v); this._blip('sawtooth', 70, t, 0.8, 0.16 * v, 600); this._noiseHit(t, 0.5, 0.08 * v, 'bandpass', 500); break;
      case 'storm': this._noiseHit(t, 0.6, 0.13 * v, 'lowpass', 700); this._blip('sawtooth', 120, t, 0.5, 0.1 * v, 500); break;
      case 'node_isolate': this._blip('triangle', 380, t, 0.12, 0.09 * v, 1700); this._blip('triangle', 300, t + 0.09, 0.16, 0.09 * v, 1400); break;
      case 'node_open': this._blip('triangle', 300, t, 0.1, 0.08 * v, 1500); this._blip('triangle', 460, t + 0.07, 0.14, 0.08 * v, 1800); break;
      case 'route_change': this._blip('sine', 700, t, 0.1, 0.06 * v, 2200); this._blip('sine', 940, t + 0.06, 0.12, 0.05 * v, 2400); break;
      case 'detect': this._blip('sine', 1200, t, 0.12, 0.06 * v, 3200); this._blip('sine', 1600, t + 0.06, 0.12, 0.05 * v, 3600); break;
      case 'victory': [392, 523, 659, 784, 1047].forEach((f, i) => this._blip('triangle', f, t + i * 0.12, 0.5, 0.11 * v, 2800)); break;
      case 'defeat': [330, 262, 196, 147].forEach((f, i) => this._blip('sawtooth', f, t + i * 0.16, 0.5, 0.09 * v, 900)); break;
      default: break;
    }
  }

  _blip(type, freq, t, dur, vol, cutoff = 2000) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(this.sfxBus);
    o.start(t); o.stop(t + dur + 0.03);
  }

  _noiseHit(t, dur, vol, ftype = 'bandpass', freq = 1200) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = ftype; f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxBus);
    s.start(t, Math.random() * 1.2); s.stop(t + dur + 0.02);
  }

  _boom(t, vol) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.4);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g); g.connect(this.sfxBus);
    o.start(t); o.stop(t + 0.55);
  }

  /** 事件 → 音效映射（游戏主循环调用） */
  onEvents(events, game) {
    if (!this.ok || this.muted) return;
    let kills = 0;
    for (const ev of events) {
      switch (ev.type) {
        case 'towerPlaced': this.sfx('place'); break;
        case 'towerUpgraded': this.sfx('upgrade'); break;
        case 'towerSold': this.sfx('sell'); break;
        case 'towerDestroyed': this.sfx('tower_lost'); break;
        case 'enemyKilled': if (ev.boss) this.sfx('boss_kill', { vol: 0.9 }); else { kills++; if (kills <= 4) this.sfx('kill', { vol: 0.7 }); } break;
        case 'enemyLeaked': this.sfx('leak'); break;
        case 'skillUsed': this.sfx(ev.skill === '诱捕' ? 'trap' : 'shield_up'); break;
        case 'itemUsed': this.sfx(ev.itemId === 'isolator' ? 'item_isolate' : ev.itemId === 'downgrade' ? 'item_downgrade' : 'item_restore'); break;
        case 'waveStart': this.sfx(ev.boss ? 'boss_warn' : 'wave_start'); break;
        case 'waveCleared': this.sfx('wave_clear'); break;
        case 'gameOver': this.sfx(ev.result === 'win' ? 'victory' : 'defeat'); break;
        case 'bossPhase': this.sfx('boss_phase'); break;
        case 'bossStorm': case 'bossSurge': this.sfx('storm'); break;
        case 'bossWarning': this.sfx('boss_warn', { vol: 0.8 }); break;
        case 'shieldBroken': this.sfx('shield_break', { vol: 0.7 }); break;
        case 'payloadTriggered': this.sfx('tower_lost', { vol: 0.7 }); break;
        case 'terrainChanged': if (ev.changed && ev.changed.length) this.sfx('route_change'); else this.sfx('node_isolate', { vol: 0.7 }); break;
        case 'isolationEnded': this.sfx('node_open', { vol: 0.7 }); break;
        case 'enemyDetected': this.sfx('detect', { vol: 0.6 }); break;
        default: break;
      }
    }
  }

  destroy() {
    if (this.timer) clearInterval(this.timer);
    try { if (this.ctx) this.ctx.close(); } catch (e) { /* ignore */ }
  }
}