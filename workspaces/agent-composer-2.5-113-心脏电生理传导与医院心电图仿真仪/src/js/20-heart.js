/* ==================== 20-heart.js · 心脏动画与电传导相位锁定 ====================
 * 核心：heartStateAt(engine, t) 是纯函数 —— 只依赖同一份心搏事件表 (beats) 与时间 t，
 * 因此 SVG 上的心电图、心脏收缩、瓣膜开合、传导光点与 Canvas 上的 ECG 波形
 * 共享同一时间轴与同一事件源，从架构上保证 100% 相位锁定。
 * ========================================================================== */
(function () {
  'use strict';
  const CP = window.CP;
  const TAU = Math.PI * 2;

  function sm(x) { x = x <= 0 ? 0 : x >= 1 ? 1 : x; return x * x * (3 - 2 * x); }
  function bell(x) { return (x <= 0 || x >= 1) ? 0 : Math.pow(Math.sin(Math.PI * x), 0.85); }

  /**
   * 计算 t 时刻的心脏电-机械状态（纯函数，可单测）。
   * 返回字段：
   *  sa/inProg/inVis/av/blocked            —— 心房侧电传导
   *  his/lbb/rbb/pkLv[4]/pkRv[4]/pkVis     —— 心室侧电传导
   *  atrialRA/LA, venRV/LV, repoRV/LV      —— 机械收缩与复极（0..1）
   *  avOpen/semiOpen                       —— 房室瓣 / 半月瓣开放度（0 闭 1 开）
   *  ectopic                               —— 室性异位起搏点激活
   *  fib / vf                              —— 房颤 / 室颤持续状态
   *  flows                                 —— 血流粒子进度
   *  phaseKey / phaseText                  —— 当前传导阶段
   */
  CP.heartStateAt = function (engine, t) {
    const id = engine.rhythmId;
    const S = {
      t, rhythm: id,
      sa: 0, inProg: 0, inVis: 0, av: 0, blocked: 0,
      his: 0, hisVis: 0, lbb: 0, rbb: 0, bbVis: 0,
      pkLv: [0, 0, 0, 0], pkRv: [0, 0, 0, 0], pkVis: 0,
      atrialRA: 0, atrialLA: 0, venRV: 0, venLV: 0, repoRV: 0, repoLV: 0,
      avOpen: 1, semiOpen: 0, ectopic: 0,
      fib: id === 'afib' ? 1 : 0, vf: id === 'vf' ? 1 : 0,
      flows: { 'ra-rv': [], 'la-lv': [], 'rv-pa': [], 'lv-aorta': [] },
      phaseKey: 'diastole', phaseText: '舒张期 · 心房舒张 / 心室充盈',
    };

    /* ---------- 心室颤动：电活动完全紊乱 ---------- */
    if (id === 'vf') {
      S.sa = (0.5 + 0.5 * Math.sin(t * TAU * 2.1 + 0.3)) * 0.55;
      S.av = (0.5 + 0.5 * Math.sin(t * TAU * 1.7 + 1.1)) * 0.55;
      S.inProg = 0.5 + 0.5 * Math.sin(t * TAU * 3.1);
      S.inVis = 0.5;
      S.his = 0.5 + 0.5 * Math.sin(t * TAU * 3.7 + 0.7);
      S.hisVis = 0.55;
      S.lbb = S.rbb = 0.5 + 0.5 * Math.sin(t * TAU * 4.3 + 2.0);
      S.bbVis = 0.55;
      for (let k = 0; k < 4; k++) {
        S.pkLv[k] = 0.5 + 0.5 * Math.sin(t * TAU * (2.2 + k * 0.47) + k * 1.3);
        S.pkRv[k] = 0.5 + 0.5 * Math.sin(t * TAU * (2.6 + k * 0.41) + k * 0.9 + 1.0);
      }
      S.pkVis = 0.55;
      S.avOpen = 0.16 + 0.10 * Math.sin(t * TAU * 3.3);
      S.semiOpen = 0.10 + 0.08 * Math.sin(t * TAU * 3.9 + 1);
      S.phaseKey = 'vf';
      S.phaseText = '心室电活动完全紊乱 · 无有效心室收缩（室颤）';
      return S;
    }

    const beats = engine.beats;
    for (let i = 0; i < beats.length; i++) {
      const b = beats[i];
      const isPvc = b.kind === 'pvc';

      /* ================= 心房侧：P 波事件 ================= */
      if (b.tP != null) {
        const d = t - b.tP;
        if (d > -0.09 && d < 0.22) {
          // 窦房结发放
          S.sa = Math.max(S.sa, bell((d + 0.075) / 0.10));
          // 结间束向前传导
          const p = sm((d + 0.055) / 0.115);
          S.inProg = Math.max(S.inProg, p);
          S.inVis = Math.max(S.inVis, 1 - sm((d - 0.075) / 0.07));
          // 心房收缩（挤血入心室）；心动过速时 PR 缩短，房缩须在房室瓣关闭前完成
          const aEnd = b.tQRS != null ? Math.min(0.135, (b.tQRS - b.tP) - 0.008) : 0.135;
          const a = bell((d + 0.025) / (aEnd + 0.025));
          S.atrialRA = Math.max(S.atrialRA, a);
          S.atrialLA = Math.max(S.atrialLA, a);
          // 房缩期血流：心房 → 心室
          for (let k = 0; k < 3; k++) {
            const u = (d - 0.005 - k * 0.035) / 0.115;
            if (u > 0 && u < 1) {
              const str = Math.pow(Math.sin(Math.PI * u), 0.7);
              if (str > 0.02) {
                S.flows['ra-rv'].push({ u, a: str });
                S.flows['la-lv'].push({ u, a: str });
              }
            }
          }
        }
        // 房室结：生理性延搁（PR 间期）
        if (b.tQRS != null) {
          if (d > 0.04 && t < b.tQRS + 0.03) {
            const rise = sm((d - 0.04) / 0.05);
            const fall = 1 - sm((t - (b.tQRS - 0.004)) / 0.028);
            S.av = Math.max(S.av, rise * fall);
          }
        } else {
          // 二度 II 型阻滞：P 波到达 AV 结后脱漏，无 QRS
          if (d > 0.04 && d < 0.46) {
            const rise = sm((d - 0.04) / 0.05);
            const fall = 1 - sm((d - 0.30) / 0.14);
            S.av = Math.max(S.av, rise * fall);
            S.blocked = Math.max(S.blocked, bell((d - 0.06) / 0.42));
          }
        }
      }

      /* ================= 心室侧：QRS 事件 ================= */
      if (b.tQRS != null) {
        const dt = t - b.tQRS;

        // 房颤：无 P 波，冲动经房室结隐匿传导后下传
        if (b.tP == null && S.fib) {
          const avAct = sm((dt + 0.10) / 0.05) * (1 - sm((dt + 0.008) / 0.03));
          S.av = Math.max(S.av, avAct);
        }

        if (dt > -0.14 && dt < 0.64) {
          if (!isPvc) {
            /* ---- 正常室上性下传：His → 左右束支 → 浦肯野 ---- */
            if (dt > -0.05 && dt < 0.12) {
              const hp = sm((dt + 0.032) / 0.046);
              S.his = Math.max(S.his, hp);
              S.hisVis = Math.max(S.hisVis, 1 - sm((dt - 0.03) / 0.05));
              const bp = sm((dt - 0.002) / 0.062);
              S.lbb = Math.max(S.lbb, bp);
              S.rbb = Math.max(S.rbb, bp);
              S.bbVis = Math.max(S.bbVis, 1 - sm((dt - 0.07) / 0.06));
            }
            if (dt > -0.02 && dt < 0.24) {
              const pp = sm((dt - 0.028) / 0.075);
              for (let k = 0; k < 4; k++) {
                S.pkLv[k] = Math.max(S.pkLv[k], pp);
                S.pkRv[k] = Math.max(S.pkRv[k], pp);
              }
              S.pkVis = Math.max(S.pkVis, 1 - sm((dt - 0.135) / 0.07));
            }
          } else {
            /* ---- PVC：心室异位起搏点，室壁间缓慢扩布（不经正常传导系统） ---- */
            if (dt > -0.08 && dt < 0.28) {
              S.ectopic = Math.max(S.ectopic, bell((dt + 0.075) / 0.15));
              const pp = sm((dt + 0.058) / 0.14);
              for (let k = 0; k < 4; k++) {
                S.pkLv[k] = Math.max(S.pkLv[k], pp);
                S.pkRv[k] = Math.max(S.pkRv[k], pp);
              }
              S.pkVis = Math.max(S.pkVis, 1 - sm((dt - 0.105) / 0.07));
            }
          }

          /* ---- 心室收缩：等容收缩 → 射血 → 舒张 ---- */
          const maxVen = isPvc ? 0.82 : 1;
          const d0 = isPvc ? dt - 0.03 : dt;
          let ven = 0;
          if (d0 > -0.012 && d0 < 0.40) {
            if (d0 < 0.085) ven = sm((d0 + 0.012) / 0.097);
            else if (d0 < 0.21) ven = 1;
            else ven = 1 - sm((d0 - 0.21) / 0.19);
            ven *= maxVen;
          }
          S.venRV = Math.max(S.venRV, ven);
          S.venLV = Math.max(S.venLV, ven);

          /* ---- 瓣膜开合（S1 房室瓣关闭，S2 半月瓣关闭） ---- */
          if (!isPvc) {
            const closeF = sm((dt + 0.008) / 0.034) * (1 - sm((dt - 0.35) / 0.07));
            S.avOpen = Math.min(S.avOpen, 1 - closeF);
            const semi = sm((dt - 0.045) / 0.035) * (1 - sm((dt - 0.295) / 0.055));
            S.semiOpen = Math.max(S.semiOpen, semi);
          } else {
            const closeF = sm((dt + 0.0) / 0.04) * (1 - sm((dt - 0.34) / 0.08));
            S.avOpen = Math.min(S.avOpen, 1 - closeF);
            const semi = sm((dt - 0.07) / 0.045) * (1 - sm((dt - 0.28) / 0.06));
            S.semiOpen = Math.max(S.semiOpen, semi);
          }

          /* ---- 射血期血流：心室 → 主动脉 / 肺动脉 ---- */
          if (dt > 0.045 && dt < 0.35) {
            for (let k = 0; k < 3; k++) {
              const u = (dt - 0.055 - k * 0.05) / 0.20;
              if (u > 0 && u < 1) {
                const str = Math.pow(Math.sin(Math.PI * u), 0.7);
                if (str > 0.02) {
                  S.flows['rv-pa'].push({ u, a: str });
                  S.flows['lv-aorta'].push({ u, a: str });
                }
              }
            }
          }

          /* ---- 心室复极（T 波） ---- */
          if (b.tT != null) {
            const dtr = t - b.tT;
            if (dtr > -0.13 && dtr < 0.15) {
              const rp = bell((dtr + 0.11) / 0.23);
              S.repoRV = Math.max(S.repoRV, rp);
              S.repoLV = Math.max(S.repoLV, rp);
            }
          }

          /* ---- 心室侧阶段判定 ---- */
          if (isPvc) {
            if (dt >= -0.075 && dt < 0.05) {
              S.phaseKey = 'purkinje'; S.phaseText = '心室异位起搏点提前发放冲动（室性早搏）';
            } else if (dt >= 0.05 && dt < 0.175) {
              S.phaseKey = 'vent'; S.phaseText = '异位冲动在心室肌间缓慢扩布 · 宽大畸形 QRS + 心室收缩';
            } else if (b.tT != null && t >= b.tT - 0.08 && t < b.tT + 0.12) {
              S.phaseKey = 'repol'; S.phaseText = 'PVC 继发性复极异常 · T 波与 QRS 主波方向相反';
            }
          } else if (b.tP == null && dt >= -0.10 && dt < -0.036) {
            S.phaseKey = 'av'; S.phaseText = '颤动波经房室结隐匿传导后下传（RR 绝对不齐）';
          } else if (dt >= -0.036 && dt < 0.012) {
            S.phaseKey = 'his'; S.phaseText = '希氏束穿行室间隔';
          } else if (dt >= 0.012 && dt < 0.048) {
            S.phaseKey = 'branches'; S.phaseText = '左右束支同步下传';
          } else if (dt >= 0.048 && dt < 0.09) {
            S.phaseKey = 'purkinje'; S.phaseText = '浦肯野纤维网横扫双心室';
          } else if (dt >= 0.09 && (b.tT == null ? dt < 0.30 : t < b.tT - 0.055)) {
            S.phaseKey = 'vent'; S.phaseText = '心室强力收缩 · 房室瓣关闭 / 半月瓣冲开（射血）';
          } else if (b.tT != null && t >= b.tT - 0.055 && t < b.tT + 0.13) {
            S.phaseKey = 'repol'; S.phaseText = '心室复极（ST–T 段）· 收缩延续后转入舒张充盈';
          }
        }
      }

      /* ================= 心房侧阶段判定 ================= */
      if (b.tP != null) {
        const d = t - b.tP;
        if (d >= -0.075 && d < 0.02) {
          S.phaseKey = 'sa'; S.phaseText = '窦房结发放冲动（SA Node）';
        } else if (d >= 0.02 && d < 0.075) {
          S.phaseKey = 'internodal'; S.phaseText = '冲动沿结间束传向房室结 · 心房收缩';
        } else if (d >= 0.075 && (b.tQRS == null ? d < 0.44 : t < b.tQRS - 0.036)) {
          if (b.tQRS == null) {
            S.phaseKey = 'av'; S.phaseText = '房室结阻滞 · P 波后脱漏 QRS（心室漏搏）';
          } else {
            S.phaseKey = 'av'; S.phaseText = '房室结生理性延搁（PR 间期）';
          }
        }
      }
    }

    /* ---- 房颤：无事件空档 → 心房颤动文本 ---- */
    if (S.fib && S.phaseKey === 'diastole') {
      S.phaseKey = 'fib';
      S.phaseText = '心房颤动（f 波）· 心房失去有效收缩';
    }
    return S;
  };

  /* =========================================================================
   * HeartView：把状态渲染到 SVG
   * ========================================================================= */
  const PATH_IDS = ['internodal-1', 'internodal-2', 'internodal-3', 'his', 'lbb', 'rbb',
    'pk-lv-1', 'pk-lv-2', 'pk-lv-3', 'pk-lv-4', 'pk-rv-1', 'pk-rv-2', 'pk-rv-3', 'pk-rv-4'];

  class HeartView {
    constructor(engine) {
      this.engine = engine;
      this.svg = document.getElementById('heartSvg');
      const q = (id) => document.getElementById(id);
      this.ch = { ra: q('ch-ra'), la: q('ch-la'), rv: q('ch-rv'), lv: q('ch-lv') };
      this.chMeta = {
        ra: { cx: 315, cy: 262 }, la: { cx: 576, cy: 248 },
        rv: { cx: 310, cy: 516 }, lv: { cx: 538, cy: 528 },
      };
      // 传导路径（dashoffset 揭示 + 移动光点）
      this.pathMap = {};
      for (const id of PATH_IDS) {
        const el = q('l-' + id);
        const len = el.getTotalLength();
        el.style.strokeDasharray = len + ' ' + len;
        el.style.strokeDashoffset = len;
        el.style.opacity = '0';
        this.pathMap[id] = { id, el, len, spark: q('spark-' + id) };
      }
      // 瓣叶
      this.leaflets = Array.from(this.svg.querySelectorAll('.valve .leaflet')).map((el) => {
        const p = el.dataset.hinge.split(' ').map(Number);
        return { el, hx: p[0], hy: p[1], open: Number(el.dataset.open), valve: el.closest('.valve').id };
      });
      // 节点
      const sa = q('node-sa'), av = q('node-av');
      this.nodeSA = { core: sa.querySelector('.core'), halo: sa.querySelector('.halo'), ring: sa.querySelector('.ring') };
      this.nodeAV = { core: av.querySelector('.core'), halo: av.querySelector('.halo'), ring: av.querySelector('.ring') };
      this.sparkSA = q('spark-sa');
      this.sparkAV = q('spark-av');
      this.ecto1 = q('spark-ectopic');
      this.ecto2 = q('spark-ectopic2');
      this.repo = [q('fx-repol-rv'), q('fx-repol-lv')];
      // 血流粒子
      this.flows = Array.from(this.svg.querySelectorAll('#flow-dots .flow')).map((g) => {
        const guide = g.querySelector('.flow-guide');
        return { key: g.dataset.flow, guide, len: guide.getTotalLength(), drops: Array.from(g.querySelectorAll('.drop')) };
      });
      // 图例与阶段文字
      this.legend = {};
      document.querySelectorAll('#conductionLegend li').forEach((li) => { this.legend[li.dataset.phase] = li; });
      this.phaseEl = q('heartPhase');
      this._lastPhase = '';
      this._lastText = '';
      this._lastLegend = null;
    }

    update(t) {
      const S = CP.heartStateAt(this.engine, t);

      /* ---- 腔室收缩 / 颤动 ---- */
      this._chamber('ra', S.atrialRA, S, t);
      this._chamber('la', S.atrialLA, S, t);
      this._chamber('rv', S.venRV, S, t);
      this._chamber('lv', S.venLV, S, t);

      /* ---- 瓣膜开合 ---- */
      for (const lf of this.leaflets) {
        const open = (lf.valve === 'valve-aortic' || lf.valve === 'valve-pulmonic') ? S.semiOpen : S.avOpen;
        const ang = lf.open * open;
        lf.el.setAttribute('transform', 'rotate(' + ang.toFixed(2) + ' ' + lf.hx + ' ' + lf.hy + ')');
      }

      /* ---- 传导路径 ---- */
      const pm = this.pathMap;
      this._setPath(pm['internodal-1'], S.inProg, S.inVis);
      this._setPath(pm['internodal-2'], S.inProg * 0.92, S.inVis);
      this._setPath(pm['internodal-3'], S.inProg * 0.96, S.inVis);
      this._setPath(pm['his'], S.his, S.hisVis);
      this._setPath(pm['lbb'], S.lbb, S.bbVis);
      this._setPath(pm['rbb'], S.rbb, S.bbVis);
      for (let k = 0; k < 4; k++) {
        const stag = 1 - k * 0.06;
        this._setPath(pm['pk-lv-' + (k + 1)], S.pkLv[k] * stag, S.pkVis);
        this._setPath(pm['pk-rv-' + (k + 1)], S.pkRv[k] * stag, S.pkVis);
      }

      /* ---- 窦房结 / 房室结发光 ---- */
      this._node(this.nodeSA, this.sparkSA, 284, 194, S.sa, 8, 6, 24, 16, 14, 8);
      this._node(this.nodeAV, this.sparkAV, 412, 340, S.av, 6.5, 4.5, 20, 12, 11.5, 5);

      /* ---- 室性异位起搏点 ---- */
      const eo = S.ectopic > 0.04 ? 1 : 0;
      this.ecto1.style.opacity = (S.ectopic * 0.98).toFixed(2);
      this.ecto2.style.opacity = (S.ectopic * 0.8).toFixed(2);
      if (eo) {
        this.ecto1.setAttribute('r', (8 + 9 * S.ectopic).toFixed(1));
        this.ecto2.setAttribute('r', (6 + 8 * S.ectopic).toFixed(1));
      }

      /* ---- 复极光晕 ---- */
      this.repo[0].setAttribute('opacity', (0.9 * S.repoRV).toFixed(3));
      this.repo[1].setAttribute('opacity', (0.9 * S.repoLV).toFixed(3));

      /* ---- 血流粒子 ---- */
      for (const f of this.flows) {
        const list = S.flows[f.key];
        const act = list.length ? list[list.length - 1] : null;
        for (let k = 0; k < f.drops.length; k++) {
          const d = f.drops[k];
          if (act && act.a > 0.02) {
            const u = CP.clamp(act.u - k * 0.065, 0.01, 0.99);
            const pt = f.guide.getPointAtLength(u * f.len);
            d.setAttribute('cx', (pt.x + (k - 1) * 3.5).toFixed(1));
            d.setAttribute('cy', pt.y.toFixed(1));
            d.style.opacity = (act.a * (k === 0 ? 1 : 0.8 - k * 0.14)).toFixed(2);
          } else {
            d.style.opacity = '0';
          }
        }
      }

      /* ---- 阶段文字与图例高亮 ---- */
      if (S.phaseText !== this._lastText) {
        this._lastText = S.phaseText;
        this.phaseEl.textContent = S.phaseText;
      }
      if (S.phaseKey !== this._lastPhase) {
        this._lastPhase = S.phaseKey;
        for (const k in this.legend) this.legend[k].classList.toggle('on', k === S.phaseKey);
      }
      return S;
    }

    _chamber(key, contract, S, t) {
      const el = this.ch[key], m = this.chMeta[key];
      let s = 1 - 0.105 * contract;
      let tx = 0, ty = 0, rot = 0;
      const isAtrium = key === 'ra' || key === 'la';
      if (isAtrium && S.fib) {
        // 心房颤动：快速细小蠕动，无协调收缩
        const ph = key === 'ra' ? 0 : 1.7;
        tx = (Math.sin(t * TAU * 5.6 + ph) * 2.0 + Math.sin(t * TAU * 7.25 + ph * 2) * 1.3) * 1.2;
        ty = Math.cos(t * TAU * 4.3 + ph) * 2.0;
        rot = Math.sin(t * TAU * 6.1 + ph) * 1.4;
        s = 1 - 0.014 * Math.abs(Math.sin(t * TAU * 5.6 + ph));
      } else if (!isAtrium && S.vf) {
        // 室颤：心室肌高频细小乱颤
        const ph = key === 'rv' ? 0 : 2.1;
        tx = (Math.sin(t * TAU * 6.3 + ph) * 2.6 + Math.sin(t * TAU * 9.1 + ph) * 1.2);
        ty = Math.cos(t * TAU * 5.1 + ph) * 2.2;
        rot = Math.sin(t * TAU * 5.9 + ph) * 1.2;
        s = 1 - 0.022 * Math.abs(Math.sin(t * TAU * 5.7 + ph));
      }
      const tr = 'translate(' + (m.cx + tx).toFixed(2) + ' ' + (m.cy + ty).toFixed(2) + ') rotate(' + rot.toFixed(2) + ') scale(' + s.toFixed(4) + ') translate(' + (-m.cx) + ' ' + (-m.cy) + ')';
      el.setAttribute('transform', tr);
      if (contract > 0.02) {
        el.style.filter = 'brightness(' + (1 + 0.42 * contract).toFixed(2) + ') saturate(' + (1 + 0.3 * contract).toFixed(2) + ')';
      } else if (el.style.filter) {
        el.style.filter = '';
      }
    }

    _setPath(p, prog, vis) {
      if (!p) return;
      const pr = CP.clamp(prog, 0, 1);
      p.el.style.strokeDashoffset = (p.len * (1 - pr)).toFixed(1);
      p.el.style.opacity = (vis > 0.005 ? Math.min(1, vis) : 0).toFixed(3);
      if (p.spark) {
        if (pr > 0.015 && pr < 0.995 && vis > 0.25) {
          const pt = p.el.getPointAtLength(p.len * pr);
          p.spark.setAttribute('cx', pt.x.toFixed(1));
          p.spark.setAttribute('cy', pt.y.toFixed(1));
          p.spark.style.opacity = Math.min(1, vis * 1.1).toFixed(2);
        } else {
          p.spark.style.opacity = '0';
        }
      }
    }

    _node(node, spark, cx, cy, act, rBase, rGrow, haloBase, haloGrow, ringBase, ringGrow) {
      const a = CP.clamp(act, 0, 1);
      node.core.setAttribute('r', (rBase + rGrow * a).toFixed(2));
      node.halo.setAttribute('r', (haloBase + haloGrow * a).toFixed(1));
      node.halo.setAttribute('fill-opacity', (0.18 + 0.72 * a).toFixed(3));
      node.ring.setAttribute('r', (ringBase + ringGrow * a).toFixed(2));
      node.ring.setAttribute('stroke-width', (3 + 1.6 * a).toFixed(2));
      if (spark) spark.style.opacity = a > 0.12 ? Math.min(1, a).toFixed(2) : '0';
    }
  }

  CP.HeartView = HeartView;
})();