/* ==================== 55-aed.js · 临床科普解析 + AED 200J 电除颤状态机 ====================
 * 1) CP.KNOWLEDGE：7 种节律的「电生理机制 / 心电图特征 / 临床意义与处置」科普文案；
 * 2) CP.AedController：室颤时顶部抢救条的状态机
 *      idle（待命）→ 点击 → charging（充电 1.15s，升频「呜——」）
 *      → ready（充电完成 · 滴-滴提示，按钮变红等待放电）
 *      → 点击 → shock（全屏电击闪光 + 放电音 + toast + 回调 host.onShock 转复 NSR）
 *      → 转复后绿色 done 态保留 1.5s 再收起。
 * 状态机由定时器驱动（不依赖 rAF），headless / 后台标签页同样可靠。
 * ========================================================================== */
(function () {
  'use strict';
  const CP = window.CP;

  /* ==================== 临床机制科普文案 ==================== */
  CP.KNOWLEDGE = {
    nsr: {
      name: '正常窦性心律',
      en: 'Normal Sinus Rhythm · NSR',
      badge: '生理节律',
      tone: 'ok',
      mechanism: '窦房结（SA Node）位于右心房上腔静脉入口处，是心脏的最高级起搏点，以 60–100 次/分的频率自发除极。冲动沿结间束先后激动右、左心房，在房室结（AV Node）经历约 0.1 s 的<em>生理性延搁</em>（PR 间期），再经希氏束、左右束支与浦肯野纤维网近乎同步地传遍双侧心室，引发协调有力的心室收缩。',
      ecg: [
        '<b>P 波</b>：II 导联直立圆钝，时限 &lt;120 ms，代表左右心房除极。',
        '<b>PR 间期</b>：120–200 ms 且恒定不变——房室结生理性延搁的体现。',
        '<b>QRS 波群</b>：窄而锐利，时限 &lt;120 ms（正常 80–100 ms）。',
        '<b>ST 段</b>：位于等电位线，无抬高或压低。',
        '<b>T 波</b>：与 QRS 主波同向，上升缓而下降陡；QT 间期 350–440 ms。',
        '<b>节律</b>：P-P 与 R-R 间距规整，60–100 次/分（本演示 75 BPM，R-R 0.80 s）。',
      ],
      clinic: '窦性心律代表心脏正常的起搏与传导顺序。静息状态下心率 60–100 次/分、节律规整、无 ST-T 改变即为正常心电图。<b>心率 &lt;60 次/分</b>为窦性心动过缓，<b>&gt;100 次/分</b>为窦性心动过速，均需结合临床寻找诱因。',
    },
    sinus_tach: {
      name: '窦性心动过速',
      en: 'Sinus Tachycardia · 130 BPM',
      badge: '需关注 · 心率 >100',
      tone: 'warn',
      mechanism: '窦房结自律性增高——交感神经兴奋、儿茶酚胺增多、发热、缺氧或血容量不足使 4 期自动除极斜率变陡，冲动发放频率<em>超过 100 次/分</em>。激动仍按 SA→心房→AV→His→Purkinje 的正常顺序下传，只是整个心动周期被整体压缩。',
      ecg: [
        '<b>P 波</b>：形态与窦性相同（II 导联直立），每个 P 波后均有 QRS。',
        '<b>R-R 间期</b>：规整但明显缩短（&lt;0.60 s；本演示 130 BPM ≈ 0.46 s）。',
        '<b>PR 间期</b>：正常或轻度缩短（本演示 ≈140 ms）。',
        '<b>QRS 波群</b>：窄，时限 &lt;120 ms。',
        '<b>ST-T</b>：心率过快时可出现轻度 ST 段压低、T 波低平（频率依赖性改变）。',
      ],
      clinic: '常见于运动、情绪激动、疼痛、发热、贫血、甲亢、失血或心力衰竭。处理以治疗病因为主（补液、退热、控制感染、纠正贫血）。成人窦速通常不主张盲目使用 β 受体阻滞剂，仅在合并心肌缺血或交感风暴时权衡使用。',
    },
    sinus_brady: {
      name: '窦性心动过缓',
      en: 'Sinus Bradycardia · 42 BPM',
      badge: '需关注 · 心率 <60',
      tone: 'warn',
      mechanism: '窦房结自律性降低：迷走神经张力增高、窦房结功能减退、甲状腺功能减低或药物影响使 4 期自动除极斜率变缓，冲动发放<em>少于 60 次/分</em>；但激动仍沿 SA→心房→AV→His→Purkinje 的正常通路下传，无传导脱漏。',
      ecg: [
        '<b>P 波</b>：形态正常，P 波与 QRS 波群一一对应。',
        '<b>R-R 间期</b>：规整而延长（&gt;1.0 s；本演示 42 BPM ≈ 1.43 s）。',
        '<b>PR 间期</b>：120–200 ms（本演示 ≈170 ms）。',
        '<b>QRS 波群</b>：窄，时限 &lt;120 ms。',
        '<b>QT 间期</b>：随心动过缓相应延长，T 波形态正常。',
      ],
      clinic: '可见于运动员、睡眠等生理状态，也见于病态窦房结综合征、颅内高压、甲减以及 β 受体阻滞剂、地高辛过量。无症状者无需处理；出现头晕、黑矇、晕厥，或心率 &lt;40 次/分伴低血压时，需阿托品、异丙肾上腺素或临时起搏。',
    },
    afib: {
      name: '心房颤动',
      en: 'Atrial Fibrillation · AFib',
      badge: '需关注 · RR 绝对不齐',
      tone: 'warn',
      mechanism: '心房内同时存在多个微折返环（350–600 次/分），窦房结失去主导权，心房肌杂乱无序地激动，只能<em>颤动</em>而无法协调收缩。房室结像一道“闸门”，以不同比例的隐匿性传导让部分冲动不规则地下传，因此心室律绝对不齐。',
      ecg: [
        '<b>P 波消失</b>，代之以大小、形态、间距均不规则的 f 波（350–600 次/分）。',
        '<b>R-R 间期绝对不齐</b>：本演示在 0.42–0.92 s 之间随机波动。',
        '<b>PR 间期</b>：无固定 PR，无法测量。',
        '<b>QRS 波群</b>：无室内差异性传导时窄而正常。',
        '<b>心室率</b>：快慢不一（本演示在 65–140 次/分之间波动）。',
      ],
      clinic: '最常见的持续性心律失常。心房失去有效收缩、左心耳血流淤滞易形成血栓，<b>卒中风险显著升高</b>。处理原则：① 抗凝（按 CHA₂DS₂-VASc 评分）；② 控制心室率（β 受体阻滞剂、地尔硫䓬、地高辛）；③ 节律控制（胺碘酮、普罗帕酮或射频消融）；④ 血流动力学不稳定时立即同步电复律。',
    },
    pvc: {
      name: '室性早搏',
      en: 'Premature Ventricular Contraction · PVC',
      badge: '需关注 · 频发 PVC',
      tone: 'warn',
      mechanism: '心室肌或浦肯野纤维的异位起搏点（或微折返）提前发放冲动。该冲动不经希氏束—浦肯野系统，而是经普通心肌细胞间<em>缓慢地“肌到肌”扩布</em>，双室无法同步除极，故 QRS 宽大畸形。早搏之后常跟随一个较长的代偿间歇——下一次窦性冲动提前落入不应期而未能下传。',
      ecg: [
        '<b>提前出现</b>的宽大畸形 QRS 波群，时限 &gt;120 ms（本演示 ≈0.16 s）。',
        '其前<b>无相关 P 波</b>。',
        '<b>T 波与 QRS 主波方向相反</b>（继发性 ST-T 改变）。',
        '<b>代偿间歇</b>：早搏后长间歇，含早搏的两个 R 间期 ≈ 2 倍基础 R-R。',
        '<b>联律</b>：本演示呈「正常—正常—PVC」的固定三联律节律。',
      ],
      clinic: '偶发早搏可见于正常人（咖啡因、疲劳、情绪紧张）。频发、多源、成对出现或 R-on-T 型早搏提示病理性因素（心肌缺血、心肌病、低钾低镁）。无器质性心脏病且症状不明显者无需用药；症状明显者可选用 β 受体阻滞剂，避免长期使用 I 类抗心律失常药。',
    },
    avb: {
      name: '二度 II 型房室传导阻滞',
      en: 'Second-degree AV Block · Mobitz II',
      badge: '需关注 · 3:2 下传',
      tone: 'warn',
      mechanism: '房室传导系统（多为希氏束分叉以下）出现器质性病变，使部分室上性冲动在房室交界区被<em>突然、完全地阻断</em>。与文氏型（PR 逐渐延长直至脱漏）不同，莫氏 II 型在脱漏之前的 PR 间期恒定不变，P 波后 QRS 波群突然消失，形成 3:2、2:1 等下传比例。',
      ecg: [
        '<b>P 波</b>：规则出现（本演示每 0.80 s 一个），P-P 间期相等。',
        '<b>PR 间期</b>：下传的 P 波 PR 固定（≈160 ms），脱漏前不延长。',
        '<b>QRS 脱漏</b>：每 3 个 P 波中有 1 个后无 QRS，脱漏后出现长 R-R（≈1.6 s）。',
        '<b>下传 QRS</b>：多正常；若合并束支阻滞可增宽。',
        '<b>心室率</b>：显著减慢（本演示平均约 50 次/分）。',
      ],
      clinic: '二度 II 型房室传导阻滞常提示希氏束以下传导系统器质性损害，<b>易进展为三度（完全性）房室传导阻滞</b>，可引发阿-斯综合征，应住院评估并尽早植入永久起搏器。禁用减慢房室传导的药物（β 受体阻滞剂、非二氢吡啶类钙拮抗剂等）。',
    },
    vf: {
      name: '心室颤动',
      en: 'Ventricular Fibrillation · VF',
      badge: '危急 · 立即除颤',
      tone: 'crit',
      mechanism: '心室肌内同时形成多个快速、不规则的微折返环（300–500 次/分），各部分心肌<em>各自为战地乱颤</em>，心室失去协调收缩能力。心输出量骤降至零 → 血压测不出、脉搏消失、意识迅速丧失；这是心源性猝死最常见的心律失常，必须立即电除颤。',
      ecg: [
        '<b>P-QRS-T 波群消失</b>，代之以形态、振幅、间距完全不规则的颤动波。',
        '<b>频率</b>：200–500 次/分（本演示以多频随机正弦叠加模拟粗大室颤波）。',
        '<b>间期不可测</b>：无 PR、QRS、QT 间期可测量。',
        '<b>波形演变</b>：由粗大颤波逐渐转为细小 → 提示能量耗竭、预后更差。',
      ],
      clinic: '立即启动急救链：高质量胸外按压 + 尽早在 2–3 分钟内完成 <b>200J 双相波电除颤</b>（点击页面顶部 AED 按钮），除颤后立即恢复按压 2 分钟再评估心律。同时建立静脉通路、肾上腺素 1 mg 每 3–5 分钟一次，积极纠正可逆病因（5H5T）。<b>每延迟 1 分钟除颤，存活率下降约 7%–10%</b>。',
    },
  };

  /* ==================== AED 200J 电除颤状态机 ==================== */
  const CHARGE_MS = 1150;      // 电容充电时长
  const DONE_HOLD_MS = 1500;   // 转复后绿色「已放电」保留时长

  class AedController {
    /**
     * @param {{ audio?: object, toast?: function, onShock?: function }} host
     */
    constructor(host) {
      this.host = host || {};
      this.bar = document.getElementById('aedBar');
      this.btn = document.getElementById('aedBtn');
      this.btnMain = this.btn ? this.btn.querySelector('.aed-btn-main') : null;
      this.btnSub = document.getElementById('aedBtnSub');
      this.statusEl = document.getElementById('aedStatus');
      this.flash = document.getElementById('flashOverlay');
      this.phase = 'idle';        // idle | charging | ready | shock
      this.visible = false;
      this.chargeMs = CHARGE_MS;
      this.chargeCount = 0;       // 充电次数
      this.readyCount = 0;        // 充电完成次数
      this.shockCount = 0;        // 放电次数
      this._t0 = 0;
      this._chargeTimer = 0;
      this._progTimer = 0;
      this._hideTimer = 0;
      this._flashTimer = 0;
      if (this.btn) this.btn.addEventListener('click', () => this.handleClick());
      this._render();
    }

    get audio() { return this.host.audio || null; }

    /** 充电进度 0–1 */
    progress() {
      if (this.phase === 'charging') return Math.min(1, (performance.now() - this._t0) / CHARGE_MS);
      return this.phase === 'idle' ? 0 : 1;
    }

    _copy() {
      switch (this.phase) {
        case 'charging': {
          const pct = Math.round(this.progress() * 100);
          return {
            status: '正在充电 … 电容储能升至 200J（' + pct + '%）— 请远离患者、勿接触病床',
            main: '充电中 … ' + pct + '% · 200J',
            sub: 'CHARGING · 200J',
          };
        }
        case 'ready':
          return {
            status: '200J 充电完成 · 按下按钮立即放电 — 确认无人接触患者！',
            main: '⚡ 立即放电 · SHOCK 200J',
            sub: 'READY · PRESS TO SHOCK',
          };
        case 'shock':
          return {
            status: '已释放 200J 双相波电击 · 室颤终止，已转复为窦性心律 · 继续监护',
            main: '已放电 · 转复成功',
            sub: 'SHOCK DELIVERED · 200J',
          };
        default:
          return {
            status: '发现可除颤心律（VF），AED 已就绪 — 点击开始 200J 充电',
            main: 'AED 200J 电除颤抢救',
            sub: 'CHARGE & SHOCK',
          };
      }
    }

    _render() {
      const on = !!this.visible;
      if (this.bar) {
        this.bar.classList.toggle('show', on);
        this.bar.setAttribute('aria-hidden', on ? 'false' : 'true');
      }
      if (!this.btn) return;
      const ph = this.phase;
      this.btn.classList.toggle('charging', ph === 'charging');
      this.btn.classList.toggle('ready', ph === 'ready');
      this.btn.classList.toggle('done', ph === 'shock');
      this.btn.disabled = ph === 'charging';
      const c = this._copy();
      if (this.statusEl) this.statusEl.textContent = c.status;
      if (this.btnMain) this.btnMain.textContent = c.main;
      if (this.btnSub) this.btnSub.textContent = c.sub;
    }

    _clearTimers() {
      clearTimeout(this._chargeTimer); this._chargeTimer = 0;
      clearInterval(this._progTimer); this._progTimer = 0;
      clearTimeout(this._hideTimer); this._hideTimer = 0;
    }

    _tick() {
      if (this.phase !== 'charging') return;
      const c = this._copy();
      if (this.statusEl) this.statusEl.textContent = c.status;
      if (this.btnMain) this.btnMain.textContent = c.main;
    }

    /** 节律切换时由主程序调用 */
    onRhythmChange(id) {
      if (id === 'vf') {
        this._clearTimers();
        this.visible = true;
        this.phase = 'idle';
        this._render();
        return;
      }
      if (this.phase === 'shock') {
        // 刚刚完成除颤转复：绿色「已放电」态保留片刻再收起
        clearTimeout(this._hideTimer);
        this._hideTimer = setTimeout(() => {
          this._hideTimer = 0;
          this.visible = false;
          this.phase = 'idle';
          this._render();
        }, DONE_HOLD_MS);
        return;
      }
      // 非除颤切换（含充电途中切走 → 中止充电）
      if (this.phase === 'charging') {
        const a = this.audio;
        if (a && a.stopCharge) a.stopCharge();
      }
      this._clearTimers();
      this.visible = false;
      this.phase = 'idle';
      this._render();
    }

    handleClick() {
      if (!this.visible) return;
      if (this.phase === 'idle') this._startCharge();
      else if (this.phase === 'ready') this._discharge();
    }

    _startCharge() {
      this.chargeCount++;
      this.phase = 'charging';
      this._t0 = performance.now();
      const a = this.audio;
      if (a && a.playCharge) a.playCharge(CHARGE_MS / 1000);
      this._render();
      this._progTimer = setInterval(() => this._tick(), 50);
      this._chargeTimer = setTimeout(() => {
        clearInterval(this._progTimer); this._progTimer = 0;
        this._chargeTimer = 0;
        if (this.phase !== 'charging' || !this.visible) return;
        this.readyCount++;
        this.phase = 'ready';
        const au = this.audio;
        if (au && au.playReady) au.playReady();
        this._render();
      }, CHARGE_MS);
    }

    _discharge() {
      this.shockCount++;
      this.phase = 'shock';
      const au = this.audio;
      if (au && au.playShock) au.playShock();
      // 全屏电击闪光（重触发 CSS 动画）
      const fl = this.flash;
      if (fl) {
        fl.classList.remove('flash');
        void fl.offsetWidth;
        fl.classList.add('flash');
        clearTimeout(this._flashTimer);
        this._flashTimer = setTimeout(() => { fl.classList.remove('flash'); this._flashTimer = 0; }, 1200);
      }
      this._render();
      if (this.host.toast) this.host.toast('⚡ 200J 电除颤成功 · 室颤终止，转复为正常窦性心律', 'good', 3400);
      if (this.host.onShock) this.host.onShock();
    }

    getState() {
      return {
        visible: this.visible,
        phase: this.phase,
        progress: this.progress(),
        chargeMs: CHARGE_MS,
        chargeCount: this.chargeCount,
        readyCount: this.readyCount,
        shockCount: this.shockCount,
        status: this.statusEl ? this.statusEl.textContent : '',
        btnMain: this.btnMain ? this.btnMain.textContent : '',
        btnSub: this.btnSub ? this.btnSub.textContent : '',
        btnClasses: this.btn ? Array.from(this.btn.classList) : [],
        btnDisabled: this.btn ? !!this.btn.disabled : null,
        barShown: this.bar ? this.bar.classList.contains('show') : null,
      };
    }
  }

  CP.AedController = AedController;
})();