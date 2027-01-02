/* ============================================================================
 * 智慧大厦多层多电梯调度模拟器 — 交互控制与轿厢内选层面板模块
 * ============================================================================ */
(function (global) {
  'use strict';

  const Sim = global.ElevatorSim;
  const CONFIG = Sim.CONFIG;
  const STATE_META = Sim.STATE_META;
  const DIRECTIONS = Sim.DIRECTIONS;

  function closestEl(target, selector) {
    if (!target) return null;
    const el = target.nodeType === 1 ? target : target.parentElement;
    return el && typeof el.closest === 'function' ? el.closest(selector) : null;
  }

  class ControlsController {
    constructor(engine, onImmediateRender) {
      this._engine = engine;
      this._onRender = typeof onImmediateRender === 'function' ? onImmediateRender : function () {};
      this._selectedElevatorId = null;
      this._initialized = false;
      this._lastFocusedEl = null;

      this._els = {
        simClock: null,
        statusDot: null,
        btnTogglePause: null,
        btnReset: null,
        scenarioControls: null,
        scenarioBtns: [],
        speedControls: null,
        speedBtns: [],
        hallControlsCol: null,
        overlay: null,
        modal: null,
        panelTitle: null,
        panelTabs: [],
        btnClosePanel: null,
        panelStatus: null,
        panelGrid: null,
        panelPaxCount: null,
        panelPassengers: null
      };

      this._floorBtnMap = Object.create(null);

      // 差异缓存：避免 60fps 渲染周期内重复操作未变化的 DOM
      this._cache = {
        clockText: null,
        paused: null,
        scenario: null,
        speed: null,
        panelTitle: null,
        panelElevatorId: null,
        panelStatusSig: null,
        panelGridSig: null,
        panelPaxCount: null,
        panelPaxSig: null
      };
    }

    init() {
      if (this._initialized) return;
      this._initialized = true;

      this._cacheElements();
      this._buildCarFloorGrid();
      this._bindEvents();
    }

    _cacheElements() {
      const els = this._els;
      els.simClock = document.getElementById('sim-clock');
      els.statusDot = document.querySelector('#sim-clock-wrap .sim-status-dot') || document.querySelector('.sim-status-dot');
      els.btnTogglePause = document.getElementById('btn-toggle-pause');
      els.btnReset = document.getElementById('btn-reset');
      els.scenarioControls = document.getElementById('scenario-controls');
      els.scenarioBtns = els.scenarioControls
        ? Array.from(els.scenarioControls.querySelectorAll('.seg-btn[data-scenario]'))
        : [];
      els.speedControls = document.getElementById('speed-controls');
      els.speedBtns = els.speedControls
        ? Array.from(els.speedControls.querySelectorAll('.seg-btn[data-speed]'))
        : [];
      els.hallControlsCol = document.getElementById('hall-controls-col');
      els.overlay = document.getElementById('car-panel-overlay');
      els.modal = document.getElementById('car-panel-modal');
      els.panelTitle = document.getElementById('car-panel-title');
      els.panelTabs = els.overlay
        ? Array.from(els.overlay.querySelectorAll('.car-tab-btn[data-tab-elevator]'))
        : [];
      els.btnClosePanel = document.getElementById('btn-close-car-panel');
      els.panelStatus = document.getElementById('car-panel-status');
      els.panelGrid = document.getElementById('car-panel-grid');
      els.panelPaxCount = document.getElementById('car-panel-pax-count');
      els.panelPassengers = document.getElementById('car-panel-passengers');
    }

    _buildCarFloorGrid() {
      const grid = this._els.panelGrid;
      if (!grid) return;

      grid.textContent = '';
      this._floorBtnMap = Object.create(null);

      const frag = document.createDocumentFragment();
      for (let floor = CONFIG.MAX_FLOOR; floor >= CONFIG.MIN_FLOOR; floor--) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'car-floor-btn';
        btn.dataset.floor = String(floor);
        btn.textContent = floor + 'F';
        btn.setAttribute('aria-label', floor + '层');
        btn.setAttribute('aria-pressed', 'false');
        this._floorBtnMap[floor] = btn;
        frag.appendChild(btn);
      }
      grid.appendChild(frag);
    }

    _bindEvents() {
      const els = this._els;

      // a) 楼层外呼按钮委托
      if (els.hallControlsCol) {
        els.hallControlsCol.addEventListener('click', (e) => {
          const btn = closestEl(e.target, '.hall-btn[data-floor][data-dir]');
          if (!btn || !els.hallControlsCol.contains(btn) || btn.disabled) return;
          const floor = Number(btn.dataset.floor);
          const dir = btn.dataset.dir;
          this._engine.pressHallButton(floor, dir);
          this._onRender();
        });
      }

      // b) 点击轿厢或监控卡片「内选层」打开轿厢内部选层面板
      document.addEventListener('click', (e) => {
        const trigger = closestEl(e.target, '[data-action="open-car-panel"]');
        if (!trigger) return;
        const elevId = trigger.dataset.elevator;
        if (elevId) {
          this.openCarPanel(elevId);
        }
      });

      // b) 键盘 Enter / Space 打开内选层面板 + d) Escape 关闭弹窗
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this._selectedElevatorId !== null) {
          e.preventDefault();
          this.closeCarPanel();
          return;
        }

        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
          const trigger = closestEl(e.target, '[data-action="open-car-panel"]');
          if (trigger && trigger.dataset.elevator) {
            e.preventDefault();
            this.openCarPanel(trigger.dataset.elevator);
          }
        }
      });

      // c) 轿厢内部选层面板事件委托
      if (els.overlay) {
        els.overlay.addEventListener('click', (e) => {
          // 点击遮罩层空白处关闭
          if (e.target === els.overlay) {
            this.closeCarPanel();
            return;
          }

          // 点击关闭按钮
          const closeBtn = closestEl(e.target, '#btn-close-car-panel');
          if (closeBtn) {
            this.closeCarPanel();
            return;
          }

          // 顶部 A/B/C 电梯标签切换
          const tabBtn = closestEl(e.target, '.car-tab-btn[data-tab-elevator]');
          if (tabBtn && els.overlay.contains(tabBtn)) {
            const elevId = tabBtn.dataset.tabElevator;
            if (CONFIG.ELEVATOR_IDS.indexOf(elevId) !== -1) {
              this._selectedElevatorId = elevId;
              this._onRender();
            }
            return;
          }

          // 12层内选楼层按钮
          const floorBtn = closestEl(e.target, '.car-floor-btn[data-floor]');
          if (floorBtn && els.overlay.contains(floorBtn) && this._selectedElevatorId) {
            const floor = Number(floorBtn.dataset.floor);
            this._engine.pressCarButton(this._selectedElevatorId, floor);
            this._onRender();
          }
        });
      }

      // e) 客流场景模式切换
      if (els.scenarioControls) {
        els.scenarioControls.addEventListener('click', (e) => {
          const btn = closestEl(e.target, '.seg-btn[data-scenario]');
          if (!btn || !els.scenarioControls.contains(btn)) return;
          this._engine.setScenario(btn.dataset.scenario);
          this._onRender();
        });
      }

      // f) 仿真倍速切换
      if (els.speedControls) {
        els.speedControls.addEventListener('click', (e) => {
          const btn = closestEl(e.target, '.seg-btn[data-speed]');
          if (!btn || !els.speedControls.contains(btn)) return;
          this._engine.setSpeed(Number(btn.dataset.speed));
          this._onRender();
        });
      }

      // g) 暂停 / 继续
      if (els.btnTogglePause) {
        els.btnTogglePause.addEventListener('click', () => {
          this._engine.togglePause();
          this._onRender();
        });
      }

      // h) 重置仿真（若面板打开则保持并刷新状态）
      if (els.btnReset) {
        els.btnReset.addEventListener('click', () => {
          this._engine.reset();
          this._invalidateModalCache();
          this._onRender();
        });
      }
    }

    _invalidateModalCache() {
      const cache = this._cache;
      cache.panelTitle = null;
      cache.panelElevatorId = null;
      cache.panelStatusSig = null;
      cache.panelGridSig = null;
      cache.panelPaxCount = null;
      cache.panelPaxSig = null;
    }

    getSelectedElevatorId() {
      return this._selectedElevatorId;
    }

    openCarPanel(elevatorId) {
      if (CONFIG.ELEVATOR_IDS.indexOf(elevatorId) === -1) return;

      const wasClosed = this._selectedElevatorId === null;
      if (wasClosed && document.activeElement && document.activeElement !== document.body) {
        this._lastFocusedEl = document.activeElement;
      }

      this._selectedElevatorId = elevatorId;

      const overlay = this._els.overlay || document.getElementById('car-panel-overlay');
      if (overlay) {
        overlay.classList.add('is-open');
        overlay.setAttribute('aria-hidden', 'false');
      }

      this._onRender();
    }

    closeCarPanel() {
      this._selectedElevatorId = null;

      const overlay = this._els.overlay || document.getElementById('car-panel-overlay');
      if (overlay) {
        overlay.classList.remove('is-open');
        overlay.setAttribute('aria-hidden', 'true');
      }

      if (this._lastFocusedEl && this._lastFocusedEl.isConnected && typeof this._lastFocusedEl.focus === 'function') {
        try {
          this._lastFocusedEl.focus({ preventScroll: true });
        } catch (err) {
          // 忽略无法聚焦的节点
        }
      }
      this._lastFocusedEl = null;

      this._onRender();
    }

    render(snapshot) {
      if (!snapshot) return;

      const els = this._els;
      const cache = this._cache;

      // 1. 仿真时钟
      const clockText = Sim.formatSimTime(snapshot.simTime);
      if (clockText !== cache.clockText) {
        cache.clockText = clockText;
        if (els.simClock) {
          els.simClock.textContent = clockText;
        }
      }

      // 2. 运行状态灯与暂停/继续按钮
      const paused = Boolean(snapshot.paused);
      if (paused !== cache.paused) {
        cache.paused = paused;
        if (els.statusDot) {
          els.statusDot.classList.toggle('is-paused', paused);
        }
        if (els.btnTogglePause) {
          els.btnTogglePause.textContent = paused ? '继续' : '暂停';
          els.btnTogglePause.classList.toggle('is-paused', paused);
          els.btnTogglePause.setAttribute('aria-pressed', paused ? 'true' : 'false');
        }
      }

      // 3. 客流场景分段按钮
      if (snapshot.scenario !== cache.scenario) {
        cache.scenario = snapshot.scenario;
        for (let i = 0; i < els.scenarioBtns.length; i++) {
          const btn = els.scenarioBtns[i];
          const isActive = btn.dataset.scenario === snapshot.scenario;
          btn.classList.toggle('is-active', isActive);
          btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        }
      }

      // 4. 仿真倍速分段按钮
      if (snapshot.speed !== cache.speed) {
        cache.speed = snapshot.speed;
        for (let i = 0; i < els.speedBtns.length; i++) {
          const btn = els.speedBtns[i];
          const isActive = Number(btn.dataset.speed) === snapshot.speed;
          btn.classList.toggle('is-active', isActive);
          btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        }
      }

      // 5. 若轿厢内部选层面板已打开，差量更新其内容
      if (this._selectedElevatorId) {
        this._renderCarPanel(snapshot);
      }
    }

    _renderCarPanel(snapshot) {
      const elevators = snapshot.elevators;
      if (!Array.isArray(elevators)) return;

      let elev = null;
      for (let i = 0; i < elevators.length; i++) {
        if (elevators[i].id === this._selectedElevatorId) {
          elev = elevators[i];
          break;
        }
      }
      if (!elev) return;

      const els = this._els;
      const cache = this._cache;

      // 标题
      const titleText = '电梯 ' + elev.id + ' 内部选层面板';
      if (titleText !== cache.panelTitle) {
        cache.panelTitle = titleText;
        if (els.panelTitle) {
          els.panelTitle.textContent = titleText;
        }
      }

      // 顶部 A/B/C 切换标签
      if (elev.id !== cache.panelElevatorId) {
        cache.panelElevatorId = elev.id;
        for (let i = 0; i < els.panelTabs.length; i++) {
          const tab = els.panelTabs[i];
          const isActive = tab.dataset.tabElevator === elev.id;
          tab.classList.toggle('is-active', isActive);
          tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
        }
      }

      // 状态栏：楼层 + 方向箭头 + 状态徽章 + 载客文本
      const statusSig =
        elev.displayFloor + '|' +
        elev.direction + '|' +
        elev.state + '|' +
        elev.passengers.length + '|' +
        (elev.isFull ? 1 : 0);

      if (statusSig !== cache.panelStatusSig) {
        cache.panelStatusSig = statusSig;
        if (els.panelStatus) {
          const dirArrow = elev.direction === DIRECTIONS.UP
            ? '▲'
            : (elev.direction === DIRECTIONS.DOWN ? '▼' : '•');
          const dirColor = elev.direction === DIRECTIONS.UP
            ? '#38bdf8'
            : (elev.direction === DIRECTIONS.DOWN ? '#f59e0b' : '#64748b');
          const meta = STATE_META[elev.state] || STATE_META.IDLE;
          const loadText = '载客 ' + elev.passengers.length + '/' + CONFIG.MAX_CAPACITY + (elev.isFull ? ' 满载' : '');

          els.panelStatus.innerHTML =
            '<span class="car-status-floor"><strong style="color:#f8fafc;font-size:14px">' +
            elev.displayFloor + 'F</strong> <span style="color:' + dirColor + '">' + dirArrow + '</span></span>' +
            '<span class="elev-state-pill tone-' + meta.tone + '">' + meta.label + '</span>' +
            '<span class="elev-load-text' + (elev.isFull ? ' is-full' : '') + '">' + loadText + '</span>';
        }
      }

      // 12 层内部选层按钮高亮与当前楼层指示环
      const carCalls = Array.isArray(elev.carCalls) ? elev.carCalls : [];
      const gridSig = elev.displayFloor + '|' + carCalls.join(',');
      if (gridSig !== cache.panelGridSig) {
        cache.panelGridSig = gridSig;
        for (let floor = CONFIG.MIN_FLOOR; floor <= CONFIG.MAX_FLOOR; floor++) {
          const btn = this._floorBtnMap[floor];
          if (!btn) continue;
          const isSelected = carCalls.includes(floor);
          const isCurrent = elev.displayFloor === floor;
          btn.classList.toggle('is-selected', isSelected);
          btn.classList.toggle('is-current', isCurrent);
          btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
          if (isCurrent) {
            btn.setAttribute('aria-current', 'location');
          } else {
            btn.removeAttribute('aria-current');
          }
        }
      }

      // 轿厢乘客人数计数
      const paxCountText = elev.passengers.length + '/' + CONFIG.MAX_CAPACITY;
      if (paxCountText !== cache.panelPaxCount) {
        cache.panelPaxCount = paxCountText;
        if (els.panelPaxCount) {
          els.panelPaxCount.textContent = paxCountText;
        }
      }

      // 轿厢乘客列表（按乘客签名 diff，避免无谓重建）
      let paxSig = 'EMPTY';
      if (elev.passengers.length > 0) {
        const parts = [];
        for (let i = 0; i < elev.passengers.length; i++) {
          const p = elev.passengers[i];
          parts.push(p.id + ':' + p.originFloor + '>' + p.destFloor);
        }
        paxSig = parts.join(',');
      }

      if (paxSig !== cache.panelPaxSig) {
        cache.panelPaxSig = paxSig;
        if (els.panelPassengers) {
          els.panelPassengers.textContent = '';
          if (elev.passengers.length === 0) {
            const emptyEl = document.createElement('span');
            emptyEl.className = 'queue-empty';
            emptyEl.textContent = '当前轿厢空载';
            els.panelPassengers.appendChild(emptyEl);
          } else {
            const frag = document.createDocumentFragment();
            for (let i = 0; i < elev.passengers.length; i++) {
              const p = elev.passengers[i];
              const color = Sim.getFloorZoneColor(p.destFloor);

              const pill = document.createElement('span');
              pill.className = 'onboard-pax-pill';
              pill.style.setProperty('--pax-color', color);

              const dot = document.createElement('span');
              dot.className = 'pax-dot';
              dot.style.background = color;
              dot.style.boxShadow = '0 0 6px ' + color;

              pill.appendChild(dot);
              pill.appendChild(
                document.createTextNode('#' + p.id + ': ' + p.originFloor + 'F → ' + p.destFloor + 'F')
              );
              frag.appendChild(pill);
            }
            els.panelPassengers.appendChild(frag);
          }
        }
      }
    }
  }

  global.ElevatorSim = global.ElevatorSim || {};
  global.ElevatorSim.ControlsController = ControlsController;
})(window);
