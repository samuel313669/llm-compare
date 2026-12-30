/* ==================== 10-rhythm.js · 节律调度器 + ECG 波形数学引擎 ====================
 * 设计核心：所有波形都不是"独立画出来的"，而是由同一份心搏事件表（beats）反推：
 *   beat.tP   → P 波中心（= 心房除极 / 心房收缩时刻）
 *   beat.tQRS → QRS 中心（= 心室除极 / 心室收缩时刻）
 *   beat.tT   → T 波中心（= 心室复极时刻）
 * 心脏动画（20-heart.js）读取同一份事件表 → 波形与心脏 100% 相位锁定。
 * ========================================================================== */
(function () {
  'use strict';
  const CP = (window.CP = window.CP || {});
  const TAU = Math.PI * 2;
  CP.TAU = TAU;
  CP.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  CP.lerp = (a, b, k) => a + (b - a) * k;
  CP.smooth = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
  CP.gauss = (dt, sigma) => Math.exp(-0.5 * (dt / sigma) * (dt / sigma));

  /* ---------- 确定性伪随机（保证 AFib / VF 每次刷新复现同一序列） ---------- */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  CP.mulberry32 = mulberry32;

  /* ---------- 7 种节律的元信息 ---------- */
  CP.RHYTHM_LIST = ['nsr', 'sinus_tach', 'sinus_brady', 'afib', 'pvc', 'avb', 'vf'];
  CP.RHYTHMS = {
    nsr: {
      id: 'nsr', order: 1, name: '正常窦性心律', short: 'NSR', fullEn: 'Normal Sinus Rhythm · NSR',
      rateText: '75 BPM', nominalHR: 75, tone: 'ok', alarm: false,
    },
    sinus_tach: {
      id: 'sinus_tach', order: 2, name: '窦性心动过速', short: 'SINUS TACH', fullEn: 'Sinus Tachycardia · 130 BPM',
      rateText: '130 BPM', nominalHR: 130, tone: 'warn', alarm: false,
    },
    sinus_brady: {
      id: 'sinus_brady', order: 3, name: '窦性心动过缓', short: 'SINUS BRADY', fullEn: 'Sinus Bradycardia · 42 BPM',
      rateText: '42 BPM', nominalHR: 42, tone: 'warn', alarm: false,
    },
    afib: {
      id: 'afib', order: 4, name: '心房颤动', short: 'AFib', fullEn: 'Atrial Fibrillation · AFib',
      rateText: 'RR 绝对不齐', nominalHR: 88, tone: 'warn', alarm: false,
    },
    pvc: {
      id: 'pvc', order: 5, name: '室性早搏', short: 'PVC', fullEn: 'Premature Ventricular Contraction · PVC',
      rateText: '频发 PVC', nominalHR: 75, tone: 'warn', alarm: false,
    },
    avb: {
      id: 'avb', order: 6, name: '二度 II 型房室传导阻滞', short: 'MOBITZ II', fullEn: 'Second-degree AV Block · Mobitz II (3:2)',
      rateText: '3:2 下传 · 50 BPM', nominalHR: 50, tone: 'warn', alarm: false,
    },
    vf: {
      id: 'vf', order: 7, name: '心室颤动', short: 'VF', fullEn: 'Ventricular Fibrillation · VF',
      rateText: '危急', nominalHR: null, tone: 'crit', alarm: true,
    },
  };

  /* ---------- 心搏对象 ---------- */
  function mkBeat(o) {
    return Object.assign({
      id: 0, kind: 'sinus',
      hasP: true, tP: null, pAmp: 0.16,
      tQRS: null, qrsType: 'narrow', qrsAmp: 1.05,
      tT: null, tAmp: 0.30, tSigma: 0.042,
      pr: null,
    }, o);
  }
  CP.mkBeat = mkBeat;
  CP.beatStart = function (b) {
    return b.tP != null ? b.tP : (b.tQRS != null ? b.tQRS : 0);
  };
  CP.beatEnd = function (b) {
    let e = -1e9;
    if (b.tP != null) e = Math.max(e, b.tP + 0.14);
    if (b.tQRS != null) e = Math.max(e, b.tQRS + 0.34);
    if (b.tT != null) e = Math.max(e, b.tT + 0.26);
    return e;
  };

  /* ---------- 各节律调度器（状态机，按时间顺序吐心搏） ---------- */

  // 窦性节律（NSR / 窦速 / 窦缓共用）
  function sinusScheduler(t0, cfg) {
    let k = 0;
    return {
      cursor: t0,
      next() {
        const c = t0 + k * cfg.rr;
        k++;
        const tP = c + cfg.pOff;
        const tQRS = tP + cfg.pr;
        const b = mkBeat({
          kind: 'sinus', hasP: true, tP, pAmp: cfg.pAmp,
          tQRS, qrsType: 'narrow', qrsAmp: cfg.qrsAmp,
          tT: tQRS + cfg.tOff, tAmp: cfg.tAmp, tSigma: cfg.tSigma, pr: cfg.pr,
        });
        return { beats: [b], until: c + cfg.rr };
      },
    };
  }

  // 心房颤动：P 波消失，RR 绝对不齐（0.42–0.92s 伪随机），QRS 窄
  function afibScheduler(t0) {
    const rng = mulberry32(0xA71B2026);
    let tq = t0 + 0.36;
    return {
      cursor: t0,
      next() {
        const q = tq;
        const amp = 0.88 + rng() * 0.26;
        const tAmp = 0.22 + rng() * 0.09;
        const b = mkBeat({
          kind: 'afib', hasP: false, tP: null,
          tQRS: q, qrsType: 'narrow', qrsAmp: amp,
          tT: q + 0.225, tAmp, tSigma: 0.038, pr: null,
        });
        tq = q + (0.42 + rng() * 0.50);
        return { beats: [b], until: tq };
      },
    };
  }

  // 室性早搏：2 个正常窦性搏动 + 1 个提前宽大畸形 PVC + 完全代偿间歇（3×RR = 2.4s 一组）
  function pvcScheduler(t0) {
    let g = 0;
    return {
      cursor: t0,
      next() {
        const b = t0 + g * 2.4;
        g++;
        const beats = [
          mkBeat({ kind: 'sinus', hasP: true, tP: b + 0.10, pAmp: 0.16, tQRS: b + 0.26, qrsAmp: 1.05, tT: b + 0.50, tAmp: 0.30, pr: 0.16 }),
          mkBeat({ kind: 'sinus', hasP: true, tP: b + 0.90, pAmp: 0.16, tQRS: b + 1.06, qrsAmp: 1.05, tT: b + 1.30, tAmp: 0.30, pr: 0.16 }),
          mkBeat({
            kind: 'pvc', hasP: false, tP: null,
            tQRS: b + 1.48, qrsType: 'wide', qrsAmp: 1.38,
            tT: b + 1.78, tAmp: -0.46, tSigma: 0.052, pr: null,
          }),
        ];
        return { beats, until: b + 2.4 };
      },
    };
  }

  // 二度 II 型房室传导阻滞（3:2）：P 波规律 75/min，PR 恒定 0.16s，每 3 个 P 脱漏 1 个 QRS
  function avbScheduler(t0) {
    let k = 0;
    return {
      cursor: t0,
      next() {
        const tp = t0 + 0.12 + k * 0.8;
        const idx = k;
        k++;
        if (idx % 3 === 2) {
          const b = mkBeat({ kind: 'dropped', hasP: true, tP: tp, pAmp: 0.16, tQRS: null, tT: null, pr: null });
          return { beats: [b], until: tp + 0.8 };
        }
        const tQRS = tp + 0.16;
        const b = mkBeat({
          kind: 'sinus', hasP: true, tP: tp, pAmp: 0.16,
          tQRS, qrsAmp: 1.05, tT: tQRS + 0.24, tAmp: 0.30, tSigma: 0.042, pr: 0.16,
        });
        return { beats: [b], until: tp + 0.8 };
      },
    };
  }

  // 心室颤动：无心搏事件，连续混沌波
  function vfScheduler(t0) {
    let c = t0;
    return {
      cursor: t0,
      next() { c += 5; return { beats: [], until: c }; },
    };
  }

  const SCHED = {
    nsr: (t0) => sinusScheduler(t0, { rr: 0.8, pOff: 0.10, pr: 0.16, tOff: 0.24, pAmp: 0.16, qrsAmp: 1.05, tAmp: 0.30, tSigma: 0.042 }),
    sinus_tach: (t0) => sinusScheduler(t0, { rr: 60 / 130, pOff: 0.065, pr: 0.14, tOff: 0.168, pAmp: 0.19, qrsAmp: 1.0, tAmp: 0.26, tSigma: 0.032 }),
    sinus_brady: (t0) => sinusScheduler(t0, { rr: 60 / 42, pOff: 0.12, pr: 0.17, tOff: 0.27, pAmp: 0.15, qrsAmp: 1.08, tAmp: 0.33, tSigma: 0.05 }),
    afib: afibScheduler,
    pvc: pvcScheduler,
    avb: avbScheduler,
    vf: vfScheduler,
  };

  /* ---------- 连续确定性波形：房颤 f 波 / 室颤波 ---------- */
  // 房颤 f 波：350–600 次/分的细颤波，锯齿状、振幅 0.04–0.10 mV、形态多变
  CP.fWave = function (t) {
    return (
      0.058 * Math.sin(TAU * 5.6 * t + 1.15 * Math.sin(TAU * 0.83 * t)) +
      0.040 * Math.sin(TAU * 7.25 * t + 0.6 + 0.95 * Math.sin(TAU * 1.07 * t + 1.2)) +
      0.030 * Math.sin(TAU * 4.3 * t + 2.0 + 0.6 * Math.sin(TAU * 0.41 * t)) +
      0.018 * Math.sin(TAU * 9.1 * t + 0.3 * Math.sin(TAU * 2.3 * t))
    );
  };
  // 室颤波：无序、连续、形态/振幅/频率极不均的粗大锯齿乱颤（3–7 Hz 主导）
  CP.vfWave = function (t) {
    const mod = 0.70 + 0.30 * Math.sin(TAU * 0.63 * t + 0.4) * Math.sin(TAU * 0.31 * t + 1.7);
    const coarse =
      0.62 * Math.sin(TAU * 3.10 * t + 0.35 * Math.sin(TAU * 0.90 * t)) +
      0.48 * Math.sin(TAU * 4.35 * t + 1.2 + 0.80 * Math.sin(TAU * 0.53 * t)) +
      0.36 * Math.sin(TAU * 5.70 * t + 2.4 + 1.10 * Math.sin(TAU * 0.71 * t + 0.5)) +
      0.22 * Math.sin(TAU * 7.10 * t + 0.70 * Math.sin(TAU * 1.70 * t)) +
      0.24 * Math.sin(TAU * 9.30 * t + 2.20 * Math.sin(TAU * 3.10 * t));
    return mod * coarse * 0.92;
  };

  /* ---------- 心搏引擎 ---------- */
  class BeatEngine {
    constructor() {
      this.rhythmId = 'nsr';
      this.beats = [];
      this.gen = null;
      this.t0 = 0;
      this.seq = 0;
    }

    setRhythm(id, tNow) {
      if (!CP.RHYTHMS[id]) id = 'nsr';
      this.rhythmId = id;
      this.beats = [];
      this.t0 = tNow + 0.06;
      this.seq = 0;
      this.gen = SCHED[id](this.t0);
      this.ensure(tNow, 12);
    }

    ensure(tNow, ahead) {
      if (!this.gen) return;
      const target = tNow + (ahead == null ? 12 : ahead);
      let guard = 0;
      while (this.gen.cursor < target && guard++ < 800) {
        const unit = this.gen.next();
        for (const b of unit.beats) {
          b.id = ++this.seq;
          this.beats.push(b);
        }
        this.gen.cursor = unit.until;
      }
      const cut = tNow - 8.5;
      while (this.beats.length && CP.beatEnd(this.beats[0]) < cut) this.beats.shift();
    }

    /* -------- 核心：给定时刻 t 的 II 导联电位（mV）-------- */
    ecgAt(t) {
      const id = this.rhythmId;
      // 基线漂移 + 微弱肌电噪声（确定性函数）
      let v = 0.016 * Math.sin(t * 0.9 + 0.4) + 0.010 * Math.sin(t * 2.1 + 1.3) +
              0.007 * Math.sin(t * 41.0) + 0.005 * Math.sin(t * 67.0 + 0.7);
      if (id === 'vf') return v * 0.5 + CP.vfWave(t);
      if (id === 'afib') v += CP.fWave(t);

      const beats = this.beats;
      for (let i = 0; i < beats.length; i++) {
        const b = beats[i];
        // --- P 波 ---
        if (b.tP != null) {
          const dt = t - b.tP;
          if (dt > -0.12 && dt < 0.12) {
            v += b.pAmp * Math.exp(-0.5 * (dt / 0.023) * (dt / 0.023));
          }
        }
        // --- QRS 波群 ---
        if (b.tQRS != null) {
          const dt = t - b.tQRS;
          if (dt > -0.16 && dt < 0.40) {
            if (b.qrsType === 'wide') {
              // 室性早搏：宽大畸形（室壁间缓慢传导）→ 起始小 r + 宽大 R' + 宽深 S，T 波与主波方向相反
              const r1 = (dt - 0.0) / 0.028, s1 = (dt - 0.056) / 0.026, r0 = (dt + 0.040) / 0.016;
              v += b.qrsAmp * Math.exp(-0.5 * r1 * r1);
              v -= 0.62 * Math.exp(-0.5 * s1 * s1);
              v += 0.20 * Math.exp(-0.5 * r0 * r0);
            } else {
              // 正常窄 QRS（II 导联）：小 q — 高 R — 小 s
              v -= 0.10 * Math.exp(-0.5 * ((dt + 0.029) / 0.0085) * ((dt + 0.029) / 0.0085));
              v += b.qrsAmp * Math.exp(-0.5 * (dt / 0.0108) * (dt / 0.0108));
              v -= 0.26 * Math.exp(-0.5 * ((dt - 0.029) / 0.0105) * ((dt - 0.029) / 0.0105));
            }
          }
          // --- T 波（复极）：上升支较陡、下降支较缓的不对称波 ---
          if (b.tT != null) {
            const d2 = t - b.tT;
            if (d2 > -0.24 && d2 < 0.24) {
              const sig = (d2 < 0 ? 0.80 : 1.12) * (b.tSigma || 0.042);
              v += b.tAmp * Math.exp(-0.5 * (d2 / sig) * (d2 / sig));
            }
          }
        }
      }
      return v;
    }

    /* -------- 实时心率：由最近 4 个 RR 间期计算 -------- */
    computeHR(tNow) {
      if (this.rhythmId === 'vf') return null;
      const q = [];
      for (const b of this.beats) {
        if (b.tQRS != null && b.tQRS <= tNow + 0.02) q.push(b.tQRS);
      }
      if (q.length >= 3) {
        const arr = q.slice(-5);
        let sum = 0;
        for (let i = 1; i < arr.length; i++) sum += arr[i] - arr[i - 1];
        const rr = sum / (arr.length - 1);
        return CP.clamp(Math.round(60 / rr), 20, 220);
      }
      const nom = CP.RHYTHMS[this.rhythmId].nominalHR;
      return nom == null ? null : nom;
    }

    /* -------- 获取 tNow 附近最近一次（或当前进行中）的心搏 -------- */
    lastBeatWithQRS(tNow) {
      let r = null;
      for (const b of this.beats) {
        if (b.tQRS != null && b.tQRS <= tNow) r = b;
        if (b.tQRS != null && b.tQRS > tNow) break;
      }
      return r;
    }
  }
  CP.BeatEngine = BeatEngine;

  /* ---------- 测试 / 预览辅助：独立引擎按节律生成事件表与采样信号 ---------- */
  CP.preview = function (id, seconds) {
    const sec = seconds || 24;
    const e = new BeatEngine();
    e.setRhythm(id, 0);
    e.ensure(0, sec + 2);
    return {
      rhythm: id,
      beats: e.beats.filter((b) => {
        const tt = b.tQRS != null ? b.tQRS : b.tP;
        return tt >= 0 && tt <= sec;
      }),
    };
  };

  CP.sampleSignal = function (id, seconds, fs, tStart) {
    const e = new BeatEngine();
    const t0 = tStart || 0;
    e.setRhythm(id, t0);
    e.ensure(t0, (seconds || 12) + 2);
    const n = Math.round(seconds * fs);
    const out = new Array(n);
    for (let i = 0; i < n; i++) out[i] = Math.round(e.ecgAt(t0 + i / fs) * 10000) / 10000;
    return out;
  };
})();