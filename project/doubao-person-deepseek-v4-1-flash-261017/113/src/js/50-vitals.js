/* ==================== 50-vitals.js · 生命体征模型（HR / SpO2 / ABP / Resp） ====================
 * 教学示意模型：每种节律给出一组生理目标值，监护仪读数按一阶惯性环节平滑过渡：
 *   - ABP   τ = 0.55s（血压随每搏输出量变化最快）
 *   - Resp  τ = 0.70s
 *   - HR    τ = 0.35s（由 engine.computeHR 实时心率驱动；室颤时无有效心搏 → 显示 ---）
 *   - SpO2  τ = 1.60s（脉搏血氧存在指端循环传输延迟，室颤后"骤降"需要数秒，更贴近真实监护）
 * 状态分级：ok / warn / crit，供数显卡片与顶部 ALARM 联动。
 * ========================================================================== */
(function () {
  'use strict';
  const CP = window.CP;

  /* 各节律的生命体征目标值（仅用于教学演示） */
  CP.VITAL_PROFILES = {
    nsr:         { spo2: 98, sys: 120, dia: 80, resp: 16 },
    sinus_tach:  { spo2: 97, sys: 128, dia: 84, resp: 22 },
    sinus_brady: { spo2: 96, sys: 104, dia: 64, resp: 12 },
    afib:        { spo2: 95, sys: 114, dia: 72, resp: 18 },
    pvc:         { spo2: 97, sys: 122, dia: 80, resp: 16 },
    avb:         { spo2: 94, sys: 104, dia: 62, resp: 15 },
    vf:          { spo2: 60, sys: 42,  dia: 20, resp: 0 },
  };

  /* 一阶惯性时间常数 τ（秒） */
  CP.VITAL_TAU = { hr: 0.35, spo2: 1.6, abp: 0.55, resp: 0.7 };

  /* 心率卡片脚注（按节律） */
  CP.HR_FOOT = {
    nsr: '窦性心律',
    sinus_tach: '窦性心动过速',
    sinus_brady: '窦性心动过缓',
    afib: 'RR 间期绝对不齐',
    pvc: '频发室性早搏',
    avb: '3:2 房室传导阻滞',
    vf: '室颤 · 无有效心搏',
  };

  class VitalsModel {
    constructor() {
      const p = CP.VITAL_PROFILES.nsr;
      this.v = { hr: 75, spo2: p.spo2, sys: p.sys, dia: p.dia, resp: p.resp };
      this.rhythmId = 'nsr';
    }

    /** 切换节律时：心率立即贴近新节律（监护仪对一个新 QRS 的响应是即时的），其余指标平滑过渡 */
    snapHR(hr) {
      if (typeof hr === 'number' && isFinite(hr)) this.v.hr = hr;
    }

    /** 以模拟时钟步进 dt 秒 */
    step(dt, rhythmId, hr) {
      if (!(dt > 0) || !isFinite(dt)) return;
      if (rhythmId) this.rhythmId = rhythmId;
      const p = CP.VITAL_PROFILES[this.rhythmId] || CP.VITAL_PROFILES.nsr;
      const T = CP.VITAL_TAU;
      const k = (tau) => 1 - Math.exp(-dt / tau);
      if (typeof hr === 'number' && isFinite(hr)) this.v.hr += (hr - this.v.hr) * k(T.hr);
      this.v.spo2 += (p.spo2 - this.v.spo2) * k(T.spo2);
      this.v.sys += (p.sys - this.v.sys) * k(T.abp);
      this.v.dia += (p.dia - this.v.dia) * k(T.abp);
      this.v.resp += (p.resp - this.v.resp) * k(T.resp);
      this.v.spo2 = CP.clamp(this.v.spo2, 0, 100);
      this.v.sys = CP.clamp(this.v.sys, 0, 260);
      this.v.dia = CP.clamp(this.v.dia, 0, 180);
      this.v.resp = CP.clamp(this.v.resp, 0, 60);
      this.v.hr = CP.clamp(this.v.hr, 0, 260);
    }

    /** 逐项状态分级：ok / warn / crit（hr 为实时心率，室颤时为 null） */
    status(hr) {
      const st = {};
      const known = typeof hr === 'number' && isFinite(hr);
      if (!known) st.hr = 'crit';
      else if (hr > 150 || hr < 40) st.hr = 'crit';
      else if (hr > 100 || hr < 60) st.hr = 'warn';
      else st.hr = 'ok';
      const sp = Math.round(this.v.spo2);
      st.spo2 = sp < 90 ? 'crit' : sp < 95 ? 'warn' : 'ok';
      const sys = Math.round(this.v.sys), dia = Math.round(this.v.dia);
      const map = Math.round(dia + (sys - dia) / 3);
      st.abp = (sys < 90 || map < 60) ? 'crit' : (sys < 100 || sys > 150) ? 'warn' : 'ok';
      const rf = Math.round(this.v.resp);
      st.resp = (rf < 8 || rf > 28) ? 'crit' : (rf > 20 || rf < 12) ? 'warn' : 'ok';
      return st;
    }

    /** 生成供 DOM 渲染的快照 */
    read(rhythmId, hr) {
      const st = this.status(hr);
      const known = typeof hr === 'number' && isFinite(hr);
      const sys = Math.round(this.v.sys), dia = Math.round(this.v.dia);
      return {
        hrText: known ? String(Math.round(this.v.hr)) : '---',
        spo2: Math.round(this.v.spo2),
        sys, dia,
        map: Math.round(dia + (sys - dia) / 3),
        resp: Math.round(this.v.resp),
        status: st,
        hrFoot: CP.HR_FOOT[rhythmId] || CP.RHYTHMS[rhythmId].name,
        spo2Foot: st.spo2 === 'ok' ? '末梢灌注良好' : st.spo2 === 'warn' ? '轻度低氧 · 注意氧合' : '严重低氧 · 循环衰竭',
        respFoot: st.resp === 'ok' ? '节律规整' : st.resp === 'warn' ? '呼吸急促 · 需观察' : '无有效呼吸 · 濒死',
      };
    }
  }

  CP.VitalsModel = VitalsModel;
})();