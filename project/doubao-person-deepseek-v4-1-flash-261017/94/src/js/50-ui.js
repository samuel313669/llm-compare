/* ==================== 50-ui.js · 顶栏 / 左侧信息卡 / 右侧工程面板交互 ==================== */
const MODE_META = [
  {
    kicker: 'MODE 01 · HEXAPOD CLIMBER',
    title: '科幻六足蜘蛛自主地形攀爬',
    desc: '六条 3 自由度机械腿以经典交替三角步态协同迈步，实时解析 IK 将足端死死钉在起伏地面、石阶与斜坡之上；躯干随六足拟合地面法向量自动平滑调平。',
    hints: [
      { keys: ['W', 'A', 'S', 'D'], label: '驾驶 / 转向' },
      { keys: ['↑', '←', '↓', '→'], label: '方向键驾驶' },
      { keys: ['1', '2', '3'], label: '切换模式' },
      { keys: ['F'], label: '跟拍' },
      { keys: ['R'], label: '重置视角' },
    ],
  },
  {
    kicker: 'MODE 02 · 6-DOF ARM IK',
    title: '6 关节工业机械臂 IK 目标追踪',
    desc: '明黄 / 工业灰 6 自由度协作机械臂通过多迭代 CCD 逆向运动学（带真实关节限位）实时追踪悬浮目标球，末端夹爪对准发光目标并在空间中留存淡蓝发光拖尾。',
    hints: [
      { keys: ['拖拽'], label: '移动目标球 / 旋转视角' },
      { keys: ['X/Y/Z'], label: '滑块精确定位' },
      { keys: ['1', '2', '3'], label: '切换模式' },
      { keys: ['F'], label: '跟拍' },
      { keys: ['R'], label: '重置视角' },
    ],
  },
  {
    kicker: 'MODE 03 · VERLET RAGDOLL',
    title: '多关节刚体布娃娃物理坠落沙盒',
    desc: '由头、胸、腹、双上臂、双前臂、双大腿、双小腿组成的 3D 关节骨架小人，置于多层楼梯与斜坡上方；Verlet 积分 + 多子步距离与角度限位约束模拟真实翻滚、弹跳与折叠坠落。',
    hints: [
      { keys: ['点击'], label: '冲击任意身体部位' },
      { keys: ['拖拽'], label: '360° 环绕视角' },
      { keys: ['1', '2', '3'], label: '切换模式' },
      { keys: ['F'], label: '跟拍' },
      { keys: ['R'], label: '重置视角' },
    ],
  },
];

const UI = {
  api: null,
  sliders: {},
  els: {},

  init(api) {
    this.api = api;
    const $ = (id) => document.getElementById(id);
    this.els = {
      panel: $('panel'),
      panelCollapse: $('panelCollapse'),
      panelExpand: $('panelExpand'),
      cardKicker: $('cardKicker'),
      cardTitle: $('cardTitle'),
      cardDesc: $('cardDesc'),
      cardHints: $('cardHints'),
      autoCruiseBtn: $('autoCruiseBtn'),
      followBtn: $('followBtn'),
      resetViewBtn: $('resetViewBtn'),
      tglDebug: $('tglDebug'),
      stFps: $('stFps'),
      fpsTop: $('fpsTop'),
      st2Label: $('st2Label'),
      st2Val: $('st2Val'),
      st2Unit: $('st2Unit'),
      st3Label: $('st3Label'),
      st3Val: $('st3Val'),
      st3Unit: $('st3Unit'),
      st4Label: $('st4Label'),
      st4Val: $('st4Val'),
      st4Unit: $('st4Unit'),
      gaitRow: $('gaitRow'),
      pillA: $('pillA'),
      pillB: $('pillB'),
      secs: Array.from(document.querySelectorAll('.mode-sec')),
      tabs: Array.from(document.querySelectorAll('#modeTabs .mode-tab')),
    };

    // 顶部模式切换
    this.els.tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const i = Number(tab.dataset.mode);
        if (this.api && this.api.switchMode) this.api.switchMode(i);
      });
    });

    // 调试透视开关
    this.els.tglDebug.addEventListener('change', () => {
      if (this.api && this.api.setDebug) this.api.setDebug(this.els.tglDebug.checked);
    });

    // 面板折叠 / 展开
    this.els.panelCollapse.addEventListener('click', () => this.setPanelCollapsed(true));
    this.els.panelExpand.addEventListener('click', () => this.setPanelCollapsed(false));

    // 快捷栏
    this.els.autoCruiseBtn.addEventListener('click', () => {
      if (typeof ModeSpider !== 'undefined') ModeSpider.setAutoCruise(!ModeSpider.getState().autoCruise, false);
    });
    this.els.followBtn.addEventListener('click', () => {
      if (this.api && this.api.setFollow) this.api.setFollow(this.els.followBtn.getAttribute('aria-pressed') !== 'true');
    });
    this.els.resetViewBtn.addEventListener('click', () => {
      if (this.api && this.api.resetView) this.api.resetView();
    });

    this.bindShellControls();
    this.bindSpiderControls();
    this.bindArmControls();
    this.bindRagdollControls();
  },

  /* ---------- 通用滑块 ---------- */
  makeSlider(id, valId, formatter, onInput) {
    const el = document.getElementById(id);
    const val = document.getElementById(valId);
    if (!el || !val) return null;
    const sync = (fire) => {
      const v = Number(el.value);
      const pct = ((v - Number(el.min)) / (Number(el.max) - Number(el.min))) * 100;
      el.style.setProperty('--fill', pct.toFixed(1) + '%');
      val.textContent = formatter(v);
      if (fire && onInput) onInput(v);
    };
    el.addEventListener('input', () => sync(true));
    sync(false);
    const handle = { el, val, sync: () => sync(false), set(v) { el.value = v; sync(false); } };
    this.sliders[id] = handle;
    return handle;
  },

  bindShellControls() {},

  bindSpiderControls() {
    this.makeSlider('rngSpd', 'valSpd', (v) => `${v.toFixed(2)}×`, (v) => ModeSpider.setSpeed(v));
    this.makeSlider('rngStepH', 'valStepH', (v) => `${v.toFixed(2)} m`, (v) => ModeSpider.setStepHeight(v));
    this.makeSlider('rngClear', 'valClear', (v) => `${v.toFixed(2)} m`, (v) => ModeSpider.setClearance(v));
    this.makeSlider('rngSteep', 'valSteep', (v) => `${v.toFixed(2)}×`, (v) => ModeSpider.setSteepness(v));
    const btnReset = document.getElementById('btnSpiderReset');
    if (btnReset) btnReset.addEventListener('click', () => ModeSpider.reset());
    const btnCruise = document.getElementById('btnSpiderCruise');
    if (btnCruise) btnCruise.addEventListener('click', () => ModeSpider.setAutoCruise(!ModeSpider.getState().autoCruise, false));
  },

  bindArmControls() {
    // Phase 2 由 ModeArm 注册实现，这里保持惰性绑定
    if (typeof HUD.onBindArmControls === 'function') HUD.onBindArmControls();
  },

  bindRagdollControls() {
    if (typeof HUD.onBindRagdollControls === 'function') HUD.onBindRagdollControls();
  },

  /* ---------- 模式二（机械臂）：轨迹按钮高亮 / 目标球坐标回写 ---------- */
  setTrajUI(name) {
    document.querySelectorAll('#trajButtons .traj-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.traj === name);
    });
  },

  syncArmTarget(x, y, z) {
    const s = this.sliders;
    if (s.rngTgtX) s.rngTgtX.set(clamp(x, -2.2, 2.2).toFixed(2));
    if (s.rngTgtY) s.rngTgtY.set(clamp(y, 0.35, 2.9).toFixed(2));
    if (s.rngTgtZ) s.rngTgtZ.set(clamp(z, -2.0, 2.2).toFixed(2));
  },

  /* ---------- 模式切换时刷新界面 ---------- */
  applyMode(i) {
    const meta = MODE_META[i];
    document.body.className = 'mode-' + i;
    this.els.tabs.forEach((t) => t.classList.toggle('active', Number(t.dataset.mode) === i));
    if (meta) {
      this.els.cardKicker.textContent = meta.kicker;
      this.els.cardTitle.textContent = meta.title;
      this.els.cardDesc.textContent = meta.desc;
      this.els.cardHints.innerHTML = meta.hints
        .map(
          (h) =>
            `<span class="hint-item">${h.keys.map((k) => `<span class="kbd">${k}</span>`).join('')}<em>${h.label}</em></span>`
        )
        .join('');
    }
    this.els.secs.forEach((sec) => {
      sec.hidden = Number(sec.dataset.for) !== i;
    });
    this.els.autoCruiseBtn.hidden = i !== 0;
    this.els.gaitRow.hidden = i !== 0;
  },

  setAutoCruiseUI(on) {
    const b = this.els.autoCruiseBtn;
    if (!b) return;
    b.classList.toggle('is-on', !!on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  },

  setFollowUI(on) {
    const b = this.els.followBtn;
    if (!b) return;
    b.classList.toggle('is-on', !!on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  },

  setDebugChecked(on) {
    if (this.els.tglDebug) this.els.tglDebug.checked = !!on;
  },

  setPanelCollapsed(collapsed) {
    this.els.panel.classList.toggle('collapsed', !!collapsed);
    this.els.panelExpand.hidden = !collapsed;
    if (this.api && this.api.onPanelToggle) this.api.onPanelToggle(!!collapsed);
  },

  /* ---------- HUD 刷新 ---------- */
  updateStats(stats, fps, mode) {
    const e = this.els;
    const fpsNum = Number.isFinite(fps) && fps > 0 ? Math.round(fps) : 0;
    e.stFps.textContent = fpsNum > 0 ? String(Math.min(999, fpsNum)) : '--';
    e.fpsTop.textContent = `${fpsNum > 0 ? Math.min(999, fpsNum) : '--'} FPS`;
    if (!stats) return;
    const set = (prefix, s) => {
      if (!s) return;
      e[prefix + 'Label'].textContent = s.label;
      e[prefix + 'Val'].textContent = s.value;
      e[prefix + 'Unit'].textContent = s.unit;
    };
    set('st2', stats.st2);
    set('st3', stats.st3);
    set('st4', stats.st4);
    const a = e.pillA;
    const b = e.pillB;
    if (mode === 0) {
      const sg = stats.swingGroup;
      a.className = 'gait-pill' + (sg === 0 ? ' swing-a' : '');
      b.className = 'gait-pill' + (sg === 1 ? ' swing-b' : '');
      a.querySelector('.pill-txt').textContent = sg === 0 ? 'A 组 · 摆动迈步' : sg === 1 ? 'A 组 · 支撑锁定' : 'A 组 · 支撑锁定';
      b.querySelector('.pill-txt').textContent = sg === 1 ? 'B 组 · 摆动迈步' : sg === 0 ? 'B 组 · 支撑锁定' : 'B 组 · 支撑锁定';
    }
    if (typeof stats.extraUI === 'function') stats.extraUI();
  },
};

HUD.onAutoCruiseChange = (on) => UI.setAutoCruiseUI(on);
HUD.onPanelToggle = null;