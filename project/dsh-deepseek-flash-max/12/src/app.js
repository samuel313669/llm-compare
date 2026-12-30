/* =========================================================================
 * 智慧大厦 · 多层多电梯调度模拟器 —— 界面与交互（原生 DOM，无外部依赖）
 * ========================================================================= */
(function () {
  'use strict';

  const core = window.ElevatorCore;
  if (!core) {
    throw new Error('缺少核心仿真模块 ElevatorCore');
  }
  const { ElevatorSimulation, STATE_LABELS } = core;

  const sim = new ElevatorSimulation({ trafficMode: 'random' });

  // 初始场景：三部电梯各有一个任务，打开页面即呈现真实的调度与运行画面
  sim.requestHallCall(4, 'UP', { dest: 9 });
  sim.requestHallCall(7, 'DOWN', { dest: 2 });
  sim.requestHallCall(1, 'UP', { dest: 12 });

  // 供调试与自动化测试访问
  window.__sim = sim;

  const MODE_HINTS = {
    manual: '手动控制：自动客流暂停，点击楼层外呼或轿厢选层',
    random: '随机平稳客流：随机楼层双向出行，节奏平稳',
    morning: '早高峰压力测试：1F 持续涌向高层',
    evening: '晚高峰压力测试：高层持续涌向 1F',
  };

  const MAX_WAIT_CHIPS = 10;
  const MAX_LOG_ITEMS = 80;

  const $ = (id) => document.getElementById(id);
  const els = {
    buildingGrid: $('building-grid'),
    trafficModes: $('traffic-modes'),
    speedModes: $('speed-modes'),
    trafficHint: $('traffic-hint'),
    resetBtn: $('reset-btn'),
    simClock: $('sim-clock'),
    metricDelivered: $('metric-delivered'),
    metricAvgWait: $('metric-avg-wait'),
    metricTotalFloors: $('metric-total-floors'),
    metricWaiting: $('metric-waiting'),
    elevatorCards: $('elevator-cards'),
    dispatchLog: $('dispatch-log'),
    logCount: $('log-count'),
    copOverlay: $('cop-overlay'),
    copPanel: $('cop-panel'),
    copBadge: $('cop-badge'),
    copElevatorName: $('cop-elevator-name'),
    copStatus: $('cop-status'),
    copGrid: $('cop-grid'),
    copClose: $('cop-close'),
    toast: $('toast'),
  };

  const floorRefs = new Map();
  const carRefs = new Map();
  const cardRefs = new Map();

  const copState = { elevatorId: null, lastSig: null };
  let lastLogKey = null;
  let toastTimer = null;

  /* ------------------------------ 工具函数 ------------------------------ */

  const ESCAPE_MAP = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ESCAPE_MAP[ch]);
  }

  function setText(el, text) {
    const next = String(text);
    if (el && el.textContent !== next) el.textContent = next;
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatClock(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
  }

  function formatLogTime(seconds) {
    const tenths = Math.max(0, Math.floor(seconds * 10 + 1e-6));
    const minutes = Math.floor(tenths / 600);
    const rest = tenths % 600;
    return `${pad2(minutes)}:${pad2(Math.floor(rest / 10))}.${rest % 10}`;
  }

  function directionArrow(dir) {
    return dir === 'UP' ? '▲' : dir === 'DOWN' ? '▼' : '•';
  }

  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      els.toast.classList.remove('is-visible');
    }, 1600);
  }

  /* ------------------------------ 构建静态 DOM ------------------------------ */

  function buildBuilding() {
    const floors = sim.floors;
    els.buildingGrid.style.setProperty('--floors', String(floors));

    const fragment = document.createDocumentFragment();
    const makePlaceholder = () => {
      const ph = document.createElement('span');
      ph.className = 'hall-placeholder';
      ph.setAttribute('aria-hidden', 'true');
      return ph;
    };

    for (let f = floors; f >= 1; f--) {
      const rowIndex = floors - f + 1;
      const row = document.createElement('div');
      row.className = `floor-row${f === 1 ? ' is-ground' : ''}${f === floors ? ' is-top' : ''}`;
      row.dataset.floor = String(f);
      row.style.gridRow = String(rowIndex);

      const label = document.createElement('div');
      label.className = 'floor-label';
      label.innerHTML = `<span class="floor-num">${f}</span><span class="floor-suffix">F</span>`;
      if (f === 1) label.title = '1F 大堂';

      const waitArea = document.createElement('div');
      waitArea.className = 'wait-area';

      const buttons = document.createElement('div');
      buttons.className = 'hall-buttons';

      const makeButton = (dir) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `hall-btn ${dir === 'UP' ? 'up' : 'down'}`;
        btn.dataset.floor = String(f);
        btn.dataset.dir = dir;
        btn.setAttribute('aria-label', `${f}F ${dir === 'UP' ? '上行' : '下行'}外呼`);
        btn.setAttribute('aria-pressed', 'false');
        btn.title = `${f}F ${dir === 'UP' ? '上行 ▲' : '下行 ▼'}外呼`;
        btn.innerHTML = `<span class="hall-arrow" aria-hidden="true">${dir === 'UP' ? '▲' : '▼'}</span>`;
        return btn;
      };

      const upBtn = f < floors ? makeButton('UP') : null;
      const downBtn = f > 1 ? makeButton('DOWN') : null;
      buttons.appendChild(upBtn || makePlaceholder());
      buttons.appendChild(downBtn || makePlaceholder());

      const waiting = document.createElement('div');
      waiting.className = 'waiting-list';
      waiting.dataset.floor = String(f);
      waiting.setAttribute('aria-label', `${f}F 候梯乘客`);

      waitArea.append(buttons, waiting);
      row.append(label, waitArea);
      fragment.appendChild(row);
      floorRefs.set(f, { row, upBtn, downBtn, waiting, lastSig: null });
    }
    els.buildingGrid.appendChild(fragment);

    sim.elevators.forEach((e, idx) => {
      const shaft = document.createElement('div');
      shaft.className = 'shaft';
      shaft.dataset.elevator = e.id;
      shaft.style.gridColumn = String(idx + 2);
      shaft.style.gridRow = `1 / span ${floors}`;
      shaft.setAttribute('aria-label', `${e.id} 梯井道`);

      const car = document.createElement('div');
      car.className = `car el-${e.id.toLowerCase()}`;
      car.dataset.elevator = e.id;
      car.dataset.state = e.state;
      car.dataset.direction = e.direction || '';
      car.dataset.floor = String(e.currentFloor);
      car.tabIndex = 0;
      car.setAttribute('role', 'button');
      car.setAttribute('aria-label', `${e.id} 梯轿厢；点击打开内选面板`);
      car.title = `点击打开 ${e.id} 梯内部选层面板`;
      car.innerHTML = `
        <div class="car-interior" aria-hidden="true"><div class="car-riders"></div></div>
        <div class="door-panel left" aria-hidden="true"></div>
        <div class="door-panel right" aria-hidden="true"></div>
        <div class="car-hud" aria-hidden="true">
          <span class="car-id">${e.id}</span>
          <span class="car-arrow">•</span>
          <span class="car-load">0/${e.capacity}</span>
        </div>`;

      shaft.appendChild(car);
      els.buildingGrid.appendChild(shaft);
      carRefs.set(e.id, {
        root: car,
        loadEl: car.querySelector('.car-load'),
        arrowEl: car.querySelector('.car-arrow'),
        ridersEl: car.querySelector('.car-riders'),
        lastRidersSig: null,
        lastAria: '',
      });
    });
  }

  function buildElevatorCards() {
    els.elevatorCards.innerHTML = '';
    for (const e of sim.elevators) {
      const card = document.createElement('article');
      card.className = `elevator-card el-${e.id.toLowerCase()}`;
      card.dataset.elevator = e.id;
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', `打开 ${e.id} 梯内部选层面板`);
      card.title = `点击打开 ${e.id} 梯内部选层面板`;

      const pips = [];
      for (let i = 0; i < e.capacity; i++) {
        pips.push('<span class="load-pip"></span>');
      }

      card.innerHTML = `
        <div class="ec-head">
          <div class="ec-id"><span class="ec-badge">${e.id}</span><span>${e.id} 梯</span></div>
          <span class="state-pill state-idle">待机</span>
        </div>
        <div class="ec-main">
          <div class="ec-floor"><span class="ec-floor-num">${e.currentFloor}</span><span class="ec-floor-suffix">F</span></div>
          <div class="ec-info">
            <div class="ec-load-row"><span>轿厢载客</span><span class="ec-load"><b>0</b> / ${e.capacity}</span></div>
            <div class="load-pips" aria-hidden="true">${pips.join('')}</div>
            <div class="ec-dir-line">方向：<span class="ec-dir">待机</span><span class="ec-sep">·</span>已运行 <span class="ec-travel">0</span> 层</div>
          </div>
        </div>
        <div class="ec-targets">
          <span class="ec-targets-label">目标队列</span>
          <div class="target-list"><span class="target-empty">暂无目标</span></div>
        </div>`;

      els.elevatorCards.appendChild(card);
      cardRefs.set(e.id, {
        root: card,
        statePill: card.querySelector('.state-pill'),
        floorNum: card.querySelector('.ec-floor-num'),
        loadB: card.querySelector('.ec-load b'),
        pipsWrap: card.querySelector('.load-pips'),
        pips: Array.from(card.querySelectorAll('.load-pip')),
        dirEl: card.querySelector('.ec-dir'),
        travelEl: card.querySelector('.ec-travel'),
        targetList: card.querySelector('.target-list'),
        lastSig: null,
      });
    }
  }

  function buildCopGrid() {
    els.copGrid.innerHTML = '';
    for (let f = sim.floors; f >= 1; f--) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cop-btn';
      btn.dataset.floor = String(f);
      btn.setAttribute('aria-label', `选择 ${f}F`);
      btn.innerHTML = `<span>${f}</span><small>F</small>`;
      els.copGrid.appendChild(btn);
    }
  }

  /* ------------------------------ 内部选层面板 ------------------------------ */

  function openCop(elevatorId) {
    const e = sim.getElevator(elevatorId);
    if (!e) return;
    copState.elevatorId = elevatorId;
    copState.lastSig = null;
    els.copPanel.className = `cop-panel el-${elevatorId.toLowerCase()}`;
    setText(els.copBadge, elevatorId);
    setText(els.copElevatorName, elevatorId);
    els.copOverlay.hidden = false;
    els.copOverlay.classList.add('is-open');
    updateCop(true);
    els.copClose.focus({ preventScroll: true });
  }

  function closeCop() {
    copState.elevatorId = null;
    copState.lastSig = null;
    els.copOverlay.classList.remove('is-open');
    els.copOverlay.hidden = true;
  }

  function updateCop(force) {
    if (!copState.elevatorId || els.copOverlay.hidden) return;
    const e = sim.getElevator(copState.elevatorId);
    if (!e) {
      closeCop();
      return;
    }
    const targets = e.getTargets();
    const targetFloors = new Set(targets.map((t) => t.floor));
    const sig = `${e.state}|${e.direction || ''}|${e.currentFloor}|${e.load}|${targets
      .map((t) => `${t.floor}:${t.manual ? 1 : 0}${t.hallUp ? 'u' : ''}${t.hallDown ? 'd' : ''}`)
      .join(',')}`;
    if (!force && sig === copState.lastSig) return;
    copState.lastSig = sig;

    const arrow = e.direction === 'UP' ? '▲' : e.direction === 'DOWN' ? '▼' : '—';
    setText(
      els.copStatus,
      `当前 ${e.currentFloor}F · ${STATE_LABELS[e.state] || e.state} ${arrow} · 载客 ${e.load}/${e.capacity}`
    );
    for (const btn of els.copGrid.querySelectorAll('.cop-btn')) {
      const f = Number(btn.dataset.floor);
      const isHere = f === e.currentFloor;
      const isTarget = targetFloors.has(f);
      const isManual = e.manualTargets.has(f);
      btn.classList.toggle('is-here', isHere);
      btn.classList.toggle('is-target', isTarget);
      btn.classList.toggle('is-manual', isManual);
      btn.title = `${f}F${isHere ? ' · 当前楼层' : ''}${isTarget ? ' · 已在目标队列' : ''}`;
    }
  }

  /* ------------------------------ 面板渲染 ------------------------------ */

  function renderMetrics(metrics) {
    setText(els.metricDelivered, metrics.delivered);
    setText(els.metricAvgWait, metrics.averageWait.toFixed(1));
    setText(els.metricTotalFloors, metrics.totalFloors);
    setText(els.metricWaiting, metrics.waiting);
  }

  function renderClock(time) {
    setText(els.simClock, formatClock(time));
  }

  function renderControls() {
    for (const btn of els.trafficModes.querySelectorAll('[data-mode]')) {
      const active = btn.dataset.mode === sim.trafficMode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    for (const btn of els.speedModes.querySelectorAll('[data-speed]')) {
      const active = Number(btn.dataset.speed) === sim.speed;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    setText(els.trafficHint, MODE_HINTS[sim.trafficMode] || '');
    els.trafficHint.dataset.mode = sim.trafficMode;
  }

  function buildWaitingHtml(f) {
    const people = [];
    for (const p of f.up) {
      people.push({ id: p.id, dest: p.dest, dir: 'UP', assigned: f.upAssignedTo });
    }
    for (const p of f.down) {
      people.push({ id: p.id, dest: p.dest, dir: 'DOWN', assigned: f.downAssignedTo });
    }
    people.sort((a, b) => a.id - b.id);
    const shown = people.slice(0, MAX_WAIT_CHIPS);
    let html = shown
      .map((p) => {
        const dirText = p.dir === 'UP' ? '上行' : '下行';
        const arrow = p.dir === 'UP' ? '▲' : '▼';
        const title = `前往 ${p.dest}F · ${dirText} · ${p.assigned ? `${p.assigned} 梯已响应` : '等待派单'}`;
        return `<span class="waiting-person ${p.dir === 'UP' ? 'up' : 'down'}" data-dest="${p.dest}" data-dir="${p.dir}" data-assigned="${escapeHtml(p.assigned || '')}" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}"><span class="person-icon" aria-hidden="true"></span><span class="person-dest">${arrow}${p.dest}</span></span>`;
      })
      .join('');
    if (people.length > shown.length) {
      html += `<span class="waiting-more" title="还有 ${people.length - shown.length} 人候梯">+${people.length - shown.length}</span>`;
    }
    return html;
  }

  function renderFloors(snap) {
    for (const f of snap.floorData) {
      const ref = floorRefs.get(f.floor);
      if (!ref) continue;
      const sig = `${f.up.map((p) => `${p.id}:${p.dest}:${f.upAssignedTo || ''}`).join(',')}|${f.down
        .map((p) => `${p.id}:${p.dest}:${f.downAssignedTo || ''}`)
        .join(',')}`;
      if (sig === ref.lastSig) continue;
      ref.lastSig = sig;

      const upLit = f.up.length > 0;
      const downLit = f.down.length > 0;
      if (ref.upBtn) {
        ref.upBtn.classList.toggle('is-lit', upLit);
        ref.upBtn.setAttribute('aria-pressed', String(upLit));
        ref.upBtn.title = upLit
          ? `${f.floor}F 上行外呼 · ${f.up.length} 人候梯${f.upAssignedTo ? ` · ${f.upAssignedTo} 梯响应` : ''}`
          : `${f.floor}F 上行 ▲ 外呼`;
      }
      if (ref.downBtn) {
        ref.downBtn.classList.toggle('is-lit', downLit);
        ref.downBtn.setAttribute('aria-pressed', String(downLit));
        ref.downBtn.title = downLit
          ? `${f.floor}F 下行外呼 · ${f.down.length} 人候梯${f.downAssignedTo ? ` · ${f.downAssignedTo} 梯响应` : ''}`
          : `${f.floor}F 下行 ▼ 外呼`;
      }
      ref.waiting.innerHTML = buildWaitingHtml(f);
    }
  }

  function renderElevatorCards(snap) {
    for (const es of snap.elevators) {
      const ref = cardRefs.get(es.id);
      if (!ref) continue;
      const targetSig = es.targets
        .map(
          (t) =>
            `${t.floor}:${t.internal ? 1 : 0}${t.manual ? 1 : 0}${t.hallUp ? 1 : 0}${t.hallDown ? 1 : 0}`
        )
        .join(',');
      const sig = `${es.state}|${es.direction || ''}|${es.currentFloor}|${es.load}|${es.floorsTraveled}|${targetSig}`;
      if (sig === ref.lastSig) continue;
      ref.lastSig = sig;

      ref.root.dataset.state = es.state;
      ref.statePill.textContent = es.stateLabel;
      ref.statePill.className = `state-pill state-${es.state.toLowerCase()}`;
      ref.floorNum.textContent = String(es.currentFloor);
      ref.loadB.textContent = String(es.load);
      ref.pips.forEach((pip, idx) => pip.classList.toggle('is-filled', idx < es.load));
      ref.pipsWrap.classList.toggle('is-full', es.load >= es.capacity);

      let dirLabel = '待机';
      if (es.state === 'MOVING_UP') dirLabel = '上行 ▲';
      else if (es.state === 'MOVING_DOWN') dirLabel = '下行 ▼';
      else if (es.direction === 'UP') dirLabel = '上行 ▲';
      else if (es.direction === 'DOWN') dirLabel = '下行 ▼';
      ref.dirEl.textContent = dirLabel;
      ref.travelEl.textContent = String(es.floorsTraveled);

      if (es.targets.length === 0) {
        ref.targetList.innerHTML = '<span class="target-empty">暂无目标</span>';
      } else {
        ref.targetList.innerHTML = es.targets
          .map((t) => {
            const classes = ['target-chip'];
            if (t.hallUp || t.hallDown) classes.push('has-hall');
            if (t.internal) classes.push('has-internal');
            if (t.manual) classes.push('has-manual');
            const marks = [];
            if (t.hallUp) marks.push('▲');
            if (t.hallDown) marks.push('▼');
            if (t.manual) marks.push('选');
            const text = marks.length ? `${t.floor}F ${marks.join('')}` : `${t.floor}F`;
            const desc = [];
            if (t.internal) desc.push('轿厢内乘客目标');
            if (t.manual) desc.push('手动选层');
            if (t.hallUp) desc.push('上行外呼');
            if (t.hallDown) desc.push('下行外呼');
            const title = `${t.floor}F · ${desc.join(' / ')}`;
            return `<span class="${classes.join(' ')}" data-floor="${t.floor}" title="${escapeHtml(title)}">${text}</span>`;
          })
          .join('');
      }
    }
  }

  function renderLogs(snap) {
    const latest = snap.logs[0];
    const key = latest
      ? `${latest.id}:${snap.logs.length}:${latest.message}:${latest.time.toFixed(3)}`
      : `0:${snap.logs.length}`;
    if (key === lastLogKey) return;
    lastLogKey = key;

    setText(els.logCount, `${snap.logs.length} 条`);
    const shown = snap.logs.slice(0, MAX_LOG_ITEMS);
    els.dispatchLog.innerHTML = shown
      .map((entry) => {
        const attrs = [`data-type="${escapeHtml(entry.type)}"`, `data-id="${entry.id}"`];
        if (entry.floor !== undefined) attrs.push(`data-floor="${escapeHtml(entry.floor)}"`);
        if (entry.direction !== undefined) attrs.push(`data-direction="${escapeHtml(entry.direction)}"`);
        if (entry.elevatorId !== undefined) attrs.push(`data-elevator="${escapeHtml(entry.elevatorId)}"`);
        if (entry.mode !== undefined) attrs.push(`data-mode="${escapeHtml(entry.mode)}"`);
        if (entry.key !== undefined) attrs.push(`data-key="${escapeHtml(entry.key)}"`);
        return `<div class="log-entry" ${attrs.join(' ')}><span class="log-time">${formatLogTime(entry.time)}</span><span class="log-dot" aria-hidden="true"></span><span class="log-msg">${escapeHtml(entry.message)}</span></div>`;
      })
      .join('');
  }

  function renderPanels() {
    const snap = sim.getSnapshot();
    renderClock(snap.time);
    renderMetrics(snap.metrics);
    renderControls();
    renderFloors(snap);
    renderElevatorCards(snap);
    renderLogs(snap);
    updateCop(false);
  }

  /* ------------------------------ 轿厢逐帧动画 ------------------------------ */

  function updateCarsFrame() {
    const floors = sim.floors;
    for (const e of sim.elevators) {
      const ref = carRefs.get(e.id);
      if (!ref) continue;
      const topPct = ((floors - e.position) / floors) * 100;
      ref.root.style.top = `${topPct.toFixed(4)}%`;
      ref.root.style.setProperty('--door-open', e.doorProgress.toFixed(3));

      if (ref.root.dataset.state !== e.state) ref.root.dataset.state = e.state;
      const dir = e.direction || '';
      if (ref.root.dataset.direction !== dir) ref.root.dataset.direction = dir;
      const floorStr = String(e.currentFloor);
      if (ref.root.dataset.floor !== floorStr) ref.root.dataset.floor = floorStr;

      const arrow = directionArrow(e.direction);
      if (ref.arrowEl.textContent !== arrow) ref.arrowEl.textContent = arrow;
      const loadText = `${e.load}/${e.capacity}`;
      if (ref.loadEl.textContent !== loadText) ref.loadEl.textContent = loadText;
      ref.root.classList.toggle('is-full', e.load >= e.capacity);
      ref.root.classList.toggle('is-moving', e.isMoving);

      const aria = `${e.id} 梯轿厢，位于 ${e.currentFloor}F，${STATE_LABELS[e.state] || e.state}，载客 ${e.load}/${e.capacity}；点击打开内选面板`;
      if (ref.lastAria !== aria) {
        ref.lastAria = aria;
        ref.root.setAttribute('aria-label', aria);
      }

      if (ref.lastRidersSig !== e.load) {
        ref.lastRidersSig = e.load;
        ref.ridersEl.innerHTML = '<span class="rider-dot"></span>'.repeat(e.load);
      }
    }
  }

  /* ------------------------------ 事件绑定 ------------------------------ */

  els.buildingGrid.addEventListener('click', (evt) => {
    const hall = evt.target.closest('.hall-btn');
    if (hall) {
      const floor = Number(hall.dataset.floor);
      const dir = hall.dataset.dir;
      const call = sim.requestHallCall(floor, dir);
      if (call) {
        showToast(
          `${floor}F ${dir === 'UP' ? '上行 ▲' : '下行 ▼'} 外呼已发送 · ${call.passengers.length} 人候梯`
        );
      }
      renderPanels();
      return;
    }
    const car = evt.target.closest('.car');
    if (car) openCop(car.dataset.elevator);
  });

  els.buildingGrid.addEventListener('keydown', (evt) => {
    if (evt.key !== 'Enter' && evt.key !== ' ') return;
    const car = evt.target.closest('.car');
    if (car) {
      evt.preventDefault();
      openCop(car.dataset.elevator);
    }
  });

  els.elevatorCards.addEventListener('click', (evt) => {
    const card = evt.target.closest('.elevator-card');
    if (card) openCop(card.dataset.elevator);
  });

  els.elevatorCards.addEventListener('keydown', (evt) => {
    if (evt.key !== 'Enter' && evt.key !== ' ') return;
    const card = evt.target.closest('.elevator-card');
    if (card) {
      evt.preventDefault();
      openCop(card.dataset.elevator);
    }
  });

  els.trafficModes.addEventListener('click', (evt) => {
    const btn = evt.target.closest('[data-mode]');
    if (!btn) return;
    if (sim.setTrafficMode(btn.dataset.mode)) {
      renderPanels();
    }
  });

  els.speedModes.addEventListener('click', (evt) => {
    const btn = evt.target.closest('[data-speed]');
    if (!btn) return;
    const speed = Number(btn.dataset.speed);
    if (sim.setSpeed(speed)) {
      showToast(`模拟倍速已切换为 ${speed}x`);
      renderPanels();
    }
  });

  els.resetBtn.addEventListener('click', () => {
    sim.reset();
    closeCop();
    for (const ref of floorRefs.values()) ref.lastSig = null;
    for (const ref of cardRefs.values()) ref.lastSig = null;
    for (const ref of carRefs.values()) {
      ref.lastRidersSig = null;
      ref.lastAria = '';
    }
    lastLogKey = null;
    updateCarsFrame();
    renderPanels();
    showToast('模拟已重置：电梯恢复待机，统计清零');
  });

  els.copGrid.addEventListener('click', (evt) => {
    const btn = evt.target.closest('.cop-btn');
    if (!btn || !copState.elevatorId) return;
    const floor = Number(btn.dataset.floor);
    const ok = sim.addManualTarget(copState.elevatorId, floor);
    if (ok) {
      showToast(`${copState.elevatorId} 梯已选层 ${floor}F`);
    } else {
      showToast(`${copState.elevatorId} 梯正在 ${floor}F 开门，无需重复选层`);
    }
    updateCop(true);
    renderPanels();
  });

  els.copClose.addEventListener('click', closeCop);
  els.copOverlay.addEventListener('click', (evt) => {
    if (evt.target === els.copOverlay) closeCop();
  });
  document.addEventListener('keydown', (evt) => {
    if (evt.key === 'Escape' && copState.elevatorId) closeCop();
  });

  /* ------------------------------ 启动仿真循环 ------------------------------ */

  buildBuilding();
  buildElevatorCards();
  buildCopGrid();
  updateCarsFrame();
  renderPanels();

  let lastFrameTs = performance.now();
  let lastSlowTs = performance.now();

  function frame(ts) {
    const rawDt = (ts - lastFrameTs) / 1000;
    lastFrameTs = ts;
    const dt = Math.min(Math.max(rawDt, 0), 0.1);
    if (dt > 0) sim.step(dt);
    updateCarsFrame();
    if (ts - lastSlowTs >= 70) {
      lastSlowTs = ts;
      renderPanels();
    }
    window.requestAnimationFrame(frame);
  }

  window.requestAnimationFrame(frame);
})();
