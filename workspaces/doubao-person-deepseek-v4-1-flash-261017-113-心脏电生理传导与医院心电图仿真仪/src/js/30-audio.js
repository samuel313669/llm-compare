/* ==================== 30-audio.js · Web Audio 拟真声效引擎 ====================
 * 纯 Web Audio API 实时合成，零音频素材：
 *   1) 监护仪脉冲音：每个 QRS 同步触发，音调随 SpO2 变化（SpO2 越低音调越低）
 *   2) 心音 Lub-Dub：S1 = 房室瓣关闭（tQRS+16ms），S2 = 半月瓣关闭（tQRS+325ms）
 *   3) VF 报警音：ALARM 状态下每 0.62s 触发一次高频报警笛音
 * 所有时间点都来自同一份心搏事件表（engine.beats），与 ECG / 心脏动画同源同步。
 * 另外提供离线渲染探针 CP.renderAudioProbe(kind, opts)（OfflineAudioContext）
 * 供自动化测试验证合成波形的真实能量与基频。
 * ========================================================================== */
(function () {
  'use strict';
  const CP = window.CP;
  const AC = window.AudioContext || window.webkitAudioContext;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;

  /* ---------- 音调映射：SpO2 98% → 840Hz；每 ±40% 升/降一个八度 ---------- */
  CP.beepFreq = function (spo2) {
    const s = Math.max(50, Math.min(100, Number(spo2) || 98));
    return 840 * Math.pow(2, (s - 98) / 40);
  };

  /* ---------- 白噪声缓冲（按 AudioContext 缓存） ---------- */
  const noiseCache = new WeakMap();
  function noiseBuffer(ctx) {
    let buf = noiseCache.get(ctx);
    if (buf) return buf;
    const n = Math.floor(ctx.sampleRate * 0.5);
    buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let s = 1234567;
    for (let i = 0; i < n; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      d[i] = (s / 0x3fffffff) - 1;
    }
    noiseCache.set(ctx, buf);
    return buf;
  }

  /* ---------- 合成器（可同时用于在线 AudioContext 与离线 OfflineAudioContext） ---------- */

  /* 监护仪脉冲音「嘀」：基频正弦 + 2 次谐波，6ms 起音、指数衰减 */
  CP.synthesizeBeep = function (ctx, dest, t0, freq, dur) {
    const d = dur || 0.11;
    const o1 = ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(freq, t0);
    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.setValueAtTime(freq * 2, t0);
    const g2 = ctx.createGain();
    g2.gain.value = 0.14;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(1.0, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.34, t0 + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o1.connect(g);
    o2.connect(g2);
    g2.connect(g);
    g.connect(dest);
    o1.start(t0); o1.stop(t0 + d + 0.02);
    o2.start(t0); o2.stop(t0 + d + 0.02);
  };

  /* S1「Lub」：房室瓣关闭 —— 低频下扫正弦（96→54Hz）+ 低通噪声体音，0.17s */
  CP.synthesizeS1 = function (ctx, dest, t0) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(1.0, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.175);
    g.connect(dest);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(96, t0);
    o.frequency.exponentialRampToValueAtTime(54, t0 + 0.085);
    o.connect(g);
    o.start(t0); o.stop(t0 + 0.2);
    // 低频体音
    const n = ctx.createBufferSource();
    n.buffer = noiseBuffer(ctx);
    n.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, t0);
    lp.frequency.exponentialRampToValueAtTime(90, t0 + 0.08);
    lp.Q.value = 0.7;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.4, t0);
    ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.06);
    n.connect(lp); lp.connect(ng); ng.connect(g);
    n.start(t0); n.stop(t0 + 0.1);
  };

  /* S2「Dub」：半月瓣关闭 —— 更高更短（150→88Hz），0.115s */
  CP.synthesizeS2 = function (ctx, dest, t0) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.78, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.115);
    g.connect(dest);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t0);
    o.frequency.exponentialRampToValueAtTime(88, t0 + 0.05);
    o.connect(g);
    o.start(t0); o.stop(t0 + 0.14);
    const n = ctx.createBufferSource();
    n.buffer = noiseBuffer(ctx);
    n.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(320, t0);
    lp.frequency.exponentialRampToValueAtTime(140, t0 + 0.04);
    lp.Q.value = 0.7;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.26, t0);
    ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.035);
    n.connect(lp); lp.connect(ng); ng.connect(g);
    n.start(t0); n.stop(t0 + 0.06);
  };

  /* 报警笛音：988Hz 穿刺式短鸣 */
  CP.synthesizeAlarm = function (ctx, dest, t0, level) {
    const lv = level == null ? 0.7 : level;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(988, t0);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(988, t0);
    bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.55 * lv, t0 + 0.006);
    g.gain.setValueAtTime(0.55 * lv, t0 + 0.075);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
    o.connect(bp); bp.connect(g); g.connect(dest);
    o.start(t0); o.stop(t0 + 0.13);
  };

  /* AED 电容充电「呜——」：锯齿波 + 低八度三角波指数升频 120→1320Hz，低通随频率同步打开 */
  CP.synthesizeCharge = function (ctx, dest, t0, dur) {
    const d = Math.max(0.3, dur || 1.15);
    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.setValueAtTime(120, t0);
    o1.frequency.exponentialRampToValueAtTime(1320, t0 + d);
    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.setValueAtTime(60, t0);
    o2.frequency.exponentialRampToValueAtTime(660, t0 + d);
    const g2 = ctx.createGain();
    g2.gain.value = 0.5;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1.1;
    lp.frequency.setValueAtTime(420, t0);
    lp.frequency.exponentialRampToValueAtTime(4200, t0 + d);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.09);
    g.gain.exponentialRampToValueAtTime(0.26, t0 + d * 0.85);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.03);
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(dest);
    o1.start(t0); o2.start(t0);
    o1.stop(t0 + d + 0.05); o2.stop(t0 + d + 0.05);
    // 返回句柄：中止充电时立即静音（切换节律 / 中止除颤）
    return {
      stop() {
        try {
          const now = ctx.currentTime;
          g.gain.cancelScheduledValues(now);
          g.gain.setTargetAtTime(0.0001, now, 0.015);
          o1.stop(now + 0.08);
          o2.stop(now + 0.08);
        } catch (e) { /* 已停止则忽略 */ }
      },
    };
  };

  /* AED 充电完成提示「嘀-嘀」：1320Hz 双短鸣 */
  CP.synthesizeChargeReady = function (ctx, dest, t0) {
    const blip = (t) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(1320, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.005);
      g.gain.setValueAtTime(0.5, t + 0.075);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
      o.connect(g); g.connect(dest);
      o.start(t); o.stop(t + 0.12);
    };
    blip(t0);
    blip(t0 + 0.15);
  };

  /* AED 200J 放电：低频胸壁冲击下扫 130→38Hz + 高通白噪声电击爆裂 */
  CP.synthesizeShock = function (ctx, dest, t0) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(130, t0);
    o.frequency.exponentialRampToValueAtTime(38, t0 + 0.22);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t0);
    og.gain.exponentialRampToValueAtTime(0.9, t0 + 0.008);
    og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);
    o.connect(og); og.connect(dest);
    o.start(t0); o.stop(t0 + 0.3);
    const n = ctx.createBufferSource();
    n.buffer = noiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(800, t0);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t0);
    ng.gain.exponentialRampToValueAtTime(0.42, t0 + 0.004);
    ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
    n.connect(hp); hp.connect(ng); ng.connect(dest);
    n.start(t0); n.stop(t0 + 0.09);
  };

  /* ---------- 离线渲染探针：返回真实波形统计（peak / rms / 基频估计） ---------- */
  function fftInPlace(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = -2 * Math.PI / len;
      const wRe = Math.cos(ang), wIm = Math.sin(ang);
      const half = len >> 1;
      for (let i = 0; i < n; i += len) {
        let curRe = 1, curIm = 0;
        for (let j = 0; j < half; j++) {
          const a = i + j, b = a + half;
          const vRe = re[b] * curRe - im[b] * curIm;
          const vIm = re[b] * curIm + im[b] * curRe;
          const uRe = re[a], uIm = im[a];
          re[a] = uRe + vRe; im[a] = uIm + vIm;
          re[b] = uRe - vRe; im[b] = uIm - vIm;
          const nRe = curRe * wRe - curIm * wIm;
          curIm = curRe * wIm + curIm * wRe;
          curRe = nRe;
        }
      }
    }
  }

  // 基频估计：截取能量最大的一段，加 Hann 窗做 4096 点 FFT，取谱峰并做抛物线插值
  function estimateFreq(data, sr) {
    const N = 4096;
    const win = Math.min(N, Math.round(sr * 0.06));
    if (data.length < win) return null;
    let best = -1, bestOff = 0;
    const hop = Math.max(1, Math.round(sr * 0.004));
    for (let off = 0; off + win <= data.length; off += hop) {
      let e = 0;
      for (let i = 0; i < win; i += 4) { const v = data[off + i]; e += v * v; }
      if (e > best) { best = e; bestOff = off; }
    }
    const start = Math.min(bestOff, Math.max(0, data.length - N));
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const v = start + i < data.length ? data[start + i] : 0;
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
      re[i] = v * w;
    }
    fftInPlace(re, im);
    const kMin = Math.max(2, Math.ceil((25 * N) / sr));
    const kMax = Math.min((N >> 1) - 2, Math.floor((2600 * N) / sr));
    let bk = kMin, bm = -1;
    for (let k = kMin; k <= kMax; k++) {
      const m = re[k] * re[k] + im[k] * im[k];
      if (m > bm) { bm = m; bk = k; }
    }
    if (bm <= 0) return null;
    const mL = re[bk - 1] * re[bk - 1] + im[bk - 1] * im[bk - 1];
    const mR = re[bk + 1] * re[bk + 1] + im[bk + 1] * im[bk + 1];
    const den = mL - 2 * bm + mR;
    let delta = Math.abs(den) > 1e-12 ? (0.5 * (mL - mR)) / den : 0;
    delta = Math.max(-0.5, Math.min(0.5, delta));
    return ((bk + delta) * sr) / N;
  }
  CP.estimateFreq = estimateFreq;

  CP.renderAudioProbe = function (kind, opts) {
    opts = opts || {};
    if (!OAC) return Promise.resolve(null);
    const sr = opts.sampleRate || 44100;
    const chargeDur = opts.dur || 1.15;
    const total = opts.total || (kind === 'beep' ? 0.24 : kind === 's1' ? 0.30 : kind === 's2' ? 0.22
      : kind === 'charge' ? chargeDur + 0.12 : kind === 'ready' ? 0.45 : kind === 'shock' ? 0.4 : 0.25);
    let ctx;
    try { ctx = new OAC(1, Math.ceil(sr * total), sr); } catch (e) { return Promise.resolve(null); }
    const master = ctx.createGain();
    master.gain.value = opts.peak == null ? 1 : opts.peak;
    master.connect(ctx.destination);
    const t0 = 0.01;
    if (kind === 'beep') CP.synthesizeBeep(ctx, master, t0, opts.freq || 840, opts.dur || 0.11);
    else if (kind === 's1') CP.synthesizeS1(ctx, master, t0);
    else if (kind === 's2') CP.synthesizeS2(ctx, master, t0);
    else if (kind === 'alarm') CP.synthesizeAlarm(ctx, master, t0, 1);
    else if (kind === 'charge') CP.synthesizeCharge(ctx, master, t0, chargeDur);
    else if (kind === 'ready') CP.synthesizeChargeReady(ctx, master, t0);
    else if (kind === 'shock') CP.synthesizeShock(ctx, master, t0);
    else return Promise.resolve(null);
    const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
    return ctx.startRendering().then((buf) => {
      const d = buf.getChannelData(0);
      let pk = 0, sum = 0, peakIdx = 0;
      for (let i = 0; i < d.length; i++) {
        const a = Math.abs(d[i]);
        if (a > pk) { pk = a; peakIdx = i; }
        sum += d[i] * d[i];
      }
      const f = estimateFreq(d, sr);
      const res = {
        kind, sampleRate: sr, duration: total,
        peak: Math.round(pk * 10000) / 10000,
        rms: Math.round(Math.sqrt(sum / d.length) * 10000) / 10000,
        peakAt: Math.round((peakIdx / sr) * 1000) / 1000,
        freq: r1(f),
      };
      if (kind === 'charge') {
        // 升频扫频：分别估计起段 / 末段的瞬时基频，验证"呜——"确实在升调
        res.freqStart = r1(estimateFreq(d.subarray(0, Math.floor(chargeDur * 0.26 * sr)), sr));
        res.freqEnd = r1(estimateFreq(d.subarray(Math.floor(chargeDur * 0.70 * sr), d.length), sr));
      }
      return res;
    });
  };

  /* =========================================================================
   * AudioEngine：实时触发 + 独立开关 / 音量
   * ========================================================================= */
  class AudioEngine {
    constructor() {
      this.supported = !!AC;
      this.ctx = null;
      this.monGain = null;
      this.heartGain = null;
      this.fxGain = null;
      this.comp = null;
      this.monitorOn = true;
      this.monitorVol = 55;
      this.heartOn = true;
      this.heartVol = 50;
      this.beepCount = 0;
      this.s1Count = 0;
      this.s2Count = 0;
      this.alarmCount = 0;
      this.chargeCount = 0;
      this.readyCount = 0;
      this.shockCount = 0;
      this.lastBeepFreq = null;
      this._alarmAcc = 0;
      this._spo2 = 98;
      this.onStateChange = null;
      if (this.supported) {
        try {
          this.ctx = new AC();
          this._build();
        } catch (e) {
          this.supported = false;
          this.ctx = null;
        }
      }
    }

    _build() {
      const ctx = this.ctx;
      this.monGain = ctx.createGain();
      this.heartGain = ctx.createGain();
      this.fxGain = ctx.createGain();
      this.monGain.gain.value = 0;
      this.heartGain.gain.value = 0;
      this.fxGain.gain.value = 0.95;
      if (typeof ctx.createDynamicsCompressor === 'function') {
        this.comp = ctx.createDynamicsCompressor();
        this.comp.threshold.value = -14;
        this.comp.knee.value = 18;
        this.comp.ratio.value = 6;
        this.comp.attack.value = 0.004;
        this.comp.release.value = 0.12;
        this.monGain.connect(this.comp);
        this.heartGain.connect(this.comp);
        this.fxGain.connect(this.comp);
        this.comp.connect(ctx.destination);
      } else {
        this.monGain.connect(ctx.destination);
        this.heartGain.connect(ctx.destination);
        this.fxGain.connect(ctx.destination);
      }
      this._applyGain(true);
    }

    _applyGain(immediate) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const mg = this.monitorOn ? Math.pow(this.monitorVol / 100, 1.4) * 0.55 : 0;
      const hg = this.heartOn ? Math.pow(this.heartVol / 100, 1.3) * 0.95 : 0;
      if (immediate) {
        this.monGain.gain.setValueAtTime(mg, t);
        this.heartGain.gain.setValueAtTime(hg, t);
      } else {
        this.monGain.gain.setTargetAtTime(mg, t, 0.02);
        this.heartGain.gain.setTargetAtTime(hg, t, 0.02);
      }
    }

    get running() { return !!(this.ctx && this.ctx.state === 'running'); }

    /** 尝试解锁音频（需在用户手势中调用）；返回 Promise<boolean> */
    unlock() {
      if (!this.ctx) return Promise.resolve(false);
      if (this.ctx.state === 'running') {
        if (this.onStateChange) this.onStateChange(true);
        return Promise.resolve(true);
      }
      try {
        const p = this.ctx.resume();
        if (p && p.then) {
          return p.then(() => {
            const ok = this.running;
            if (this.onStateChange) this.onStateChange(ok);
            return ok;
          }).catch(() => false);
        }
      } catch (e) { /* 忽略 */ }
      return Promise.resolve(false);
    }

    setMonitor(on) { this.monitorOn = !!on; this._applyGain(false); }
    setMonitorVol(v) { this.monitorVol = CP.clamp(Number(v) || 0, 0, 100); this._applyGain(false); }
    setHeart(on) { this.heartOn = !!on; this._applyGain(false); }
    setHeartVol(v) { this.heartVol = CP.clamp(Number(v) || 0, 0, 100); this._applyGain(false); }

    setSpo2(v) { if (typeof v === 'number' && isFinite(v)) this._spo2 = v; }
    resetAlarm() { this._alarmAcc = 0; }

    _beep() {
      if (!this.running || !this.monitorOn || this.monitorVol <= 0) return;
      const f = CP.beepFreq(this._spo2);
      this.lastBeepFreq = Math.round(f * 100) / 100;
      CP.synthesizeBeep(this.ctx, this.monGain, this.ctx.currentTime + 0.004, f, 0.11);
      this.beepCount++;
    }
    _s1() {
      if (!this.running || !this.heartOn || this.heartVol <= 0) return;
      CP.synthesizeS1(this.ctx, this.heartGain, this.ctx.currentTime + 0.004);
      this.s1Count++;
    }
    _s2() {
      if (!this.running || !this.heartOn || this.heartVol <= 0) return;
      CP.synthesizeS2(this.ctx, this.heartGain, this.ctx.currentTime + 0.004);
      this.s2Count++;
    }
    _alarm() {
      if (!this.running || !this.monitorOn || this.monitorVol <= 0) return;
      CP.synthesizeAlarm(this.ctx, this.monGain, this.ctx.currentTime + 0.004, this.monitorVol / 100);
      this.alarmCount++;
    }

    /* ---- AED 设备音（独立于监护仪开关，仅要求音频上下文运行） ---- */
    playCharge(dur) {
      if (!this.running) return;
      this.chargeCount++;
      this._chargeHandle = CP.synthesizeCharge(this.ctx, this.fxGain, this.ctx.currentTime + 0.02, dur || 1.15);
    }
    stopCharge() {
      if (this._chargeHandle && this._chargeHandle.stop) {
        try { this._chargeHandle.stop(); } catch (e) { /* 忽略 */ }
      }
      this._chargeHandle = null;
    }
    playReady() {
      if (!this.running) return;
      this.readyCount++;
      CP.synthesizeChargeReady(this.ctx, this.fxGain, this.ctx.currentTime + 0.02);
    }
    playShock() {
      if (!this.running) return;
      this.shockCount++;
      CP.synthesizeShock(this.ctx, this.fxGain, this.ctx.currentTime + 0.01);
    }

    /**
     * 随模拟时钟推进触发到点事件。
     * @param {number} prevT 上一帧模拟时刻
     * @param {number} newT  当前模拟时刻
     * @param {{beats:Array, alarm:boolean, spo2:number}} opts
     */
    updateSim(prevT, newT, opts) {
      opts = opts || {};
      if (typeof opts.spo2 === 'number') this._spo2 = opts.spo2;
      const span = newT - prevT;
      if (!(span > 0) || span > 1.0) return;   // 跳变（seek / 标签页切回）不补播
      const beats = opts.beats || [];
      const inWin = (t) => t > prevT && t <= newT;
      for (let i = 0; i < beats.length; i++) {
        const b = beats[i];
        if (b.tQRS == null) continue;
        if (b.tQRS + 0.004 > newT) break;   // 该搏的 QRS 尚在未来，后续搏更晚
        // 三个事件各自独立判定窗口：同一搏的 beep / S1 / S2 可能落在不同的帧里
        if (inWin(b.tQRS + 0.004)) this._beep();
        if (inWin(b.tQRS + 0.016)) this._s1();
        if (inWin(b.tQRS + 0.325)) this._s2();
      }
      if (opts.alarm) {
        this._alarmAcc += span;
        while (this._alarmAcc >= 0.62) {
          this._alarmAcc -= 0.62;
          this._alarm();
        }
      } else {
        this._alarmAcc = 0;
      }
    }

    getState() {
      return {
        supported: this.supported,
        contextState: this.ctx ? this.ctx.state : 'none',
        running: this.running,
        monitorOn: this.monitorOn, monitorVol: this.monitorVol,
        heartOn: this.heartOn, heartVol: this.heartVol,
        beepCount: this.beepCount, s1Count: this.s1Count, s2Count: this.s2Count, alarmCount: this.alarmCount,
        chargeCount: this.chargeCount, readyCount: this.readyCount, shockCount: this.shockCount,
        lastBeepFreq: this.lastBeepFreq, spo2: this._spo2,
      };
    }
  }

  CP.AudioEngine = AudioEngine;
})();