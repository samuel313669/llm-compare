/* ============================================================================
 * 智慧大厦多层多电梯调度模拟器 — 实时监控仪表盘与可视化调度日志视图
 * ============================================================================ */
(function (global) {
  'use strict';

  const Sim = global.ElevatorSim;
  const CONFIG = Sim.CONFIG;
  const ELEVATOR_STATES = Sim.ELEVATOR_STATES;
  const STATE_META = Sim.STATE_META;
  const DIRECTIONS = Sim.DIRECTIONS;
  const LOG_TYPES = Sim.LOG_TYPES;

  const MAX_RENDERED_LOGS = 80;

  const LOG_FILTER_TYPES = Object.freeze({
    ALL: null,
    DISPATCH: new Set([LOG_TYPES.DISPATCH, LOG_TYPES.PICKUP, LOG_TYPES.REVERSE]),
    OVERLOAD: new Set([LOG_TYPES.OVERLOAD]),
    CAR_CALL: new Set([LOG_TYPES.CAR_CALL, LOG_TYPES.ARRIVE, LOG_TYPES.BOARD, LOG_TYPES.ALIGHT])
  });

  const LOG_TAG_LABELS = Object.freeze({
    [LOG_TYPES.DISPATCH]: '派单',
    [LOG_TYPES.PICKUP]:   '截梯',
    [LOG_TYPES.OVERLOAD]: '满载',
    [LOG_TYPES.REVERSE]:  '换向',
    [LOG_TYPES.ARRIVE]:   '停靠',
    [LOG_TYPES.CAR_CALL]: '内呼',
    [LOG_TYPES.BOARD]:    '上梯',
    [LOG_TYPES.ALIGHT]:   '送达',
    [LOG_TYPES.SYSTEM]:   '系统'
  });

  function resolveDirectionSymbol(dir) {
    if (dir === DIRECTIONS.UP) return '▲';
    if (dir === DIRECTIONS.DOWN) return '▼';
    return '•';
  }

  function matchesFilter(entry, filterKey) {
    if (!entry) return false;
    const allowedSet = LOG_FILTER_TYPES[filterKey];
    if (!allowedSet) return true;
    return allowedSet.has(entry.type);
  }

  class DashboardView {
    constructor() {
      this._initialized = false;
      this._activeFilter = 'ALL';
      this._lastSnapshot = null;

      this._kpiRefs = {
        delivered: null,
        avgWait: null,
        floorsTraveled: null,
        activePax: null
      };
      this._elevCardRefs = new Map();
      this._filterButtons = [];
      this._boundFilterHandlers = [];
      this._logListEl = null;
      this._lastLogSig = null;
    }

    init() {
      this._unbindFilterHandlers();
      this._elevCardRefs.clear();
      this._lastLogSig = null;

      // 1. 缓存 KPI 卡片 DOM 引用
      this._kpiRefs.delivered = this._cacheKpiCard('kpi-delivered');
      this._kpiRefs.avgWait = this._cacheKpiCard('kpi-avg-wait');
      this._kpiRefs.floorsTraveled = this._cacheKpiCard('kpi-floors-traveled');
      this._kpiRefs.activePax = this._cacheKpiCard('kpi-active-pax');

      // 2. 缓存电梯状态卡片 DOM 引用
      for (let i = 0; i < CONFIG.ELEVATOR_IDS.length; i++) {
        const id = CONFIG.ELEVATOR_IDS[i];
        const cardEl = document.querySelector(
          '#elevator-cards .elev-card[data-card-elevator="' + id + '"]'
        );
        if (!cardEl) continue;

        this._elevCardRefs.set(id, {
          cardEl: cardEl,
          floorReadoutEl: cardEl.querySelector('.elev-floor-readout'),
          statePillEl: cardEl.querySelector('.elev-state-pill'),
          loadFillEl: cardEl.querySelector('.elev-load-fill'),
          loadTextEl: cardEl.querySelector('.elev-load-text'),
          queueListEl: cardEl.querySelector('.elev-queue-list'),
          lastSelected: null,
          lastFloorReadout: null,
          lastState: null,
          lastLoadWidth: null,
          lastLoadText: null,
          lastFull: null,
          lastQueueSig: null
        });
      }

      // 3. 缓存并绑定日志筛选按钮事件
      const filterNodeList = document.querySelectorAll(
        '#dispatch-log-section .log-filter-btn[data-filter]'
      );
      this._filterButtons = Array.from(filterNodeList);
      for (let i = 0; i < this._filterButtons.length; i++) {
        const btn = this._filterButtons[i];
        const handler = () => {
          const nextFilter = btn.dataset.filter || 'ALL';
          this.setFilter(nextFilter);
        };
        btn.addEventListener('click', handler);
        this._boundFilterHandlers.push({ btn: btn, handler: handler });
      }
      this._syncFilterButtons();

      // 4. 缓存调度日志列表容器
      this._logListEl = document.getElementById('dispatch-log-list');

      const hasDom = Boolean(
        this._logListEl ||
        this._elevCardRefs.size > 0 ||
        this._kpiRefs.delivered
      );
      this._initialized = hasDom;
      return hasDom;
    }

    destroy() {
      this._unbindFilterHandlers();
      this._elevCardRefs.clear();
      this._filterButtons = [];
      this._logListEl = null;
      this._lastSnapshot = null;
      this._lastLogSig = null;
      this._initialized = false;
    }

    getActiveFilter() {
      return this._activeFilter;
    }

    setFilter(filter) {
      const nextFilter = Object.prototype.hasOwnProperty.call(LOG_FILTER_TYPES, filter)
        ? filter
        : 'ALL';
      this._activeFilter = nextFilter;
      this._syncFilterButtons();

      if (this._lastSnapshot) {
        this._renderLogs(this._lastSnapshot.logs || []);
      } else if (this._logListEl) {
        this._renderLogs([]);
      }
    }

    render(snapshot, options) {
      if (!snapshot) return;
      if (!this._initialized) {
        if (!this.init()) return;
      }

      this._lastSnapshot = snapshot;
      const opts = options || {};
      const elevators = Array.isArray(snapshot.elevators) ? snapshot.elevators : [];
      const metrics = snapshot.metrics || {};

      this._renderKpis(metrics, elevators);
      this._renderElevatorCards(elevators, opts.selectedElevatorId || null);
      this._renderLogs(Array.isArray(snapshot.logs) ? snapshot.logs : []);
    }

    _cacheKpiCard(id) {
      const card = document.getElementById(id);
      if (!card) return null;
      return {
        card: card,
        valueEl: card.querySelector('.kpi-value'),
        subEl: card.querySelector('.kpi-sub'),
        lastValue: null,
        lastSub: null
      };
    }

    _updateKpi(ref, valueText, subText) {
      if (!ref) return;
      if (ref.valueEl && ref.lastValue !== valueText) {
        ref.valueEl.textContent = valueText;
        ref.lastValue = valueText;
      }
      if (ref.subEl && ref.lastSub !== subText) {
        ref.subEl.textContent = subText;
        ref.lastSub = subText;
      }
    }

    _unbindFilterHandlers() {
      for (let i = 0; i < this._boundFilterHandlers.length; i++) {
        const item = this._boundFilterHandlers[i];
        item.btn.removeEventListener('click', item.handler);
      }
      this._boundFilterHandlers = [];
    }

    _syncFilterButtons() {
      for (let i = 0; i < this._filterButtons.length; i++) {
        const btn = this._filterButtons[i];
        const isActive = btn.dataset.filter === this._activeFilter;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      }
    }

    _renderKpis(m, elevators) {
      const deliveredCount = Number(m.deliveredCount) || 0;
      const spawnedCount = Number(m.spawnedCount) || 0;
      const avgWaitTime = Number(m.avgWaitTime) || 0;
      const boardedCount = Number(m.boardedCount) || 0;
      const totalFloorsTraveled = Number(m.totalFloorsTraveled) || 0;
      const totalWaiting = Number(m.totalWaiting) || 0;
      const totalRiding = Number(m.totalRiding) || 0;
      const overloadSkipCount = Number(m.overloadSkipCount) || 0;

      let eA = 0;
      let eB = 0;
      let eC = 0;
      for (let i = 0; i < elevators.length; i++) {
        const e = elevators[i];
        if (!e) continue;
        const traveled = Number(e.floorsTraveled) || 0;
        if (e.id === 'A') eA = traveled;
        else if (e.id === 'B') eB = traveled;
        else if (e.id === 'C') eC = traveled;
      }

      this._updateKpi(
        this._kpiRefs.delivered,
        String(deliveredCount),
        '累计生成 ' + spawnedCount + ' 人'
      );

      this._updateKpi(
        this._kpiRefs.avgWait,
        avgWaitTime.toFixed(1) + 's',
        '已登梯 ' + boardedCount + ' 人'
      );

      this._updateKpi(
        this._kpiRefs.floorsTraveled,
        String(Math.round(totalFloorsTraveled)),
        'A:' + Math.round(eA) + '  B:' + Math.round(eB) + '  C:' + Math.round(eC)
      );

      this._updateKpi(
        this._kpiRefs.activePax,
        totalWaiting + ' / ' + totalRiding,
        overloadSkipCount > 0 ? ('满载跳过 ' + overloadSkipCount + ' 次') : '当前实时客流'
      );
    }

    _renderElevatorCards(elevators, selectedElevatorId) {
      for (let i = 0; i < elevators.length; i++) {
        const e = elevators[i];
        if (!e) continue;
        const refs = this._elevCardRefs.get(e.id);
        if (!refs) continue;

        // 1. 选中高亮
        const isSelected = Boolean(selectedElevatorId && selectedElevatorId === e.id);
        if (refs.lastSelected !== isSelected) {
          refs.cardEl.classList.toggle('is-selected', isSelected);
          refs.lastSelected = isSelected;
        }

        // 2. 楼层与方向读数
        const displayFloor = typeof e.displayFloor === 'number'
          ? e.displayFloor
          : Math.round(Number(e.currentFloor) || CONFIG.MIN_FLOOR);
        const arrow = resolveDirectionSymbol(e.direction);
        const readout = displayFloor + 'F ' + arrow;
        if (refs.floorReadoutEl && refs.lastFloorReadout !== readout) {
          refs.floorReadoutEl.textContent = readout;
          refs.lastFloorReadout = readout;
        }

        // 3. 运行状态徽章
        const state = e.state || ELEVATOR_STATES.IDLE;
        if (refs.statePillEl && refs.lastState !== state) {
          const meta = STATE_META[state] || STATE_META.IDLE;
          refs.statePillEl.textContent = meta.label;
          refs.statePillEl.className = 'elev-state-pill tone-' + meta.tone;
          refs.statePillEl.dataset.state = state;
          refs.lastState = state;
        }

        // 4. 载客量进度条与文本
        const paxCount = Array.isArray(e.passengers) ? e.passengers.length : 0;
        const isFull = typeof e.isFull === 'boolean'
          ? e.isFull
          : paxCount >= CONFIG.MAX_CAPACITY;
        const loadPct = Math.min(100, Math.max(0, (paxCount / CONFIG.MAX_CAPACITY) * 100));
        const widthStr = loadPct.toFixed(1) + '%';
        const loadText = paxCount + '/' + CONFIG.MAX_CAPACITY + (isFull ? ' 满载' : '');

        if (refs.loadFillEl && refs.lastLoadWidth !== widthStr) {
          refs.loadFillEl.style.width = widthStr;
          refs.lastLoadWidth = widthStr;
        }
        if (refs.loadTextEl && refs.lastLoadText !== loadText) {
          refs.loadTextEl.textContent = loadText;
          refs.lastLoadText = loadText;
        }
        if (refs.lastFull !== isFull) {
          if (refs.loadFillEl) refs.loadFillEl.classList.toggle('is-full', isFull);
          if (refs.loadTextEl) refs.loadTextEl.classList.toggle('is-full', isFull);
          refs.lastFull = isFull;
        }

        // 5. 有序目标队列（仅签名变更时重建 DOM）
        const targets = Array.isArray(e.orderedTargets) ? e.orderedTargets : [];
        let queueSig = '';
        for (let j = 0; j < targets.length; j++) {
          const t = targets[j];
          queueSig += (j > 0 ? '|' : '') + t.kind + ':' + t.floor;
        }

        if (refs.queueListEl && refs.lastQueueSig !== queueSig) {
          const frag = document.createDocumentFragment();
          if (targets.length === 0) {
            const emptySpan = document.createElement('span');
            emptySpan.className = 'queue-empty';
            emptySpan.textContent = '空闲待命';
            frag.appendChild(emptySpan);
          } else {
            for (let j = 0; j < targets.length; j++) {
              const t = targets[j];
              const tag = document.createElement('span');
              if (t.kind === 'CAR') {
                tag.className = 'queue-tag tag-car';
                tag.textContent = '内 ' + t.floor + 'F';
              } else if (t.kind === 'HALL_UP') {
                tag.className = 'queue-tag tag-hall-up';
                tag.textContent = '外 ' + t.floor + 'F▲';
              } else if (t.kind === 'HALL_DOWN') {
                tag.className = 'queue-tag tag-hall-down';
                tag.textContent = '外 ' + t.floor + 'F▼';
              } else {
                tag.className = 'queue-tag';
                tag.textContent = t.floor + 'F';
              }
              frag.appendChild(tag);
            }
          }
          refs.queueListEl.replaceChildren(frag);
          refs.lastQueueSig = queueSig;
        }
      }
    }

    _renderLogs(logs) {
      if (!this._logListEl) return;

      const count = logs.length;
      const headId = count > 0 && logs[0] ? logs[0].id : 0;
      const tailId = count > 0 && logs[count - 1] ? logs[count - 1].id : 0;
      const sig = this._activeFilter + '|' + headId + '|' + count + '|' + tailId;

      if (this._lastLogSig === sig) return;
      this._lastLogSig = sig;

      const matched = [];
      for (let i = 0; i < count; i++) {
        const entry = logs[i];
        if (matchesFilter(entry, this._activeFilter)) {
          matched.push(entry);
          if (matched.length >= MAX_RENDERED_LOGS) break;
        }
      }

      const frag = document.createDocumentFragment();
      if (matched.length === 0) {
        const emptyRow = document.createElement('div');
        emptyRow.className = 'log-entry';
        const emptyMsg = document.createElement('span');
        emptyMsg.className = 'log-msg';
        emptyMsg.style.color = 'var(--text-muted)';
        emptyMsg.textContent = '暂无匹配调度记录';
        emptyRow.appendChild(emptyMsg);
        frag.appendChild(emptyRow);
      } else {
        for (let i = 0; i < matched.length; i++) {
          const entry = matched[i];
          const typeKey = entry.type || LOG_TYPES.SYSTEM;

          const row = document.createElement('div');
          row.className = 'log-entry';
          row.dataset.logId = String(entry.id);
          row.dataset.logType = String(typeKey);

          const timeEl = document.createElement('span');
          timeEl.className = 'log-time';
          timeEl.textContent = Sim.formatSimTime(entry.time);

          const tagEl = document.createElement('span');
          tagEl.className = 'log-tag type-' + typeKey;
          tagEl.textContent = LOG_TAG_LABELS[typeKey] || String(typeKey);

          const msgEl = document.createElement('span');
          msgEl.className = 'log-msg';
          msgEl.textContent = entry.message || '';

          row.appendChild(timeEl);
          row.appendChild(tagEl);
          row.appendChild(msgEl);
          frag.appendChild(row);
        }
      }

      this._logListEl.replaceChildren(frag);
    }
  }

  Sim.DashboardView = DashboardView;
})(window);
