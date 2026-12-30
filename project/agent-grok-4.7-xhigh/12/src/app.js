(function () {
  'use strict';

  const FLOOR_COUNT = 12;
  const ELEVATOR_IDS = ['A', 'B', 'C'];
  const MAX_VISIBLE_PAX = 8;
  const STATE_LABEL = {
    IDLE: '待机',
    MOVING_UP: '上行',
    MOVING_DOWN: '下行',
    DOOR_OPENING: '开门中',
    DOOR_OPEN: '停靠上下客',
    DOOR_CLOSING: '关门中',
  };
  const DIR_LABEL = {
    UP: '上行',
    DOWN: '下行',
  };
  const REASON_LABEL = {
    HALL_BUTTON_UNAVAILABLE: '该楼层没有对应方向的外呼按钮',
    INVALID_DEST: '目的楼层无效',
    DEST_DIRECTION_MISMATCH: '目的楼层与外呼方向不一致',
    UNKNOWN_ELEVATOR: '未找到该电梯',
    INVALID_FLOOR: '楼层无效',
  };

  const els = {};
  let sim = null;
  let paused = false;
  let lastTs = 0;
  let rafId = 0;
  let pendingHall = null;
  let cabinElevId = null;
  let lastLogKey = '';
  let toastTimer = 0;
  const floorRows = new Map();
  const hallButtons = new Map();
  const cars = new Map();
  const elevCards = new Map();

  function $(id) {
    return document.getElementById(id);
  }

  function cacheElements() {
    els.building = $('building');
    els.dashboard = $('dashboard');
    els.log = $('log');
    els.destPicker = $('destPicker');
    els.cabinPanel = $('cabinPanel');
    els.floorsCol = $('floorsCol');
    els.shaftsCol = $('shaftsCol');
    els.destPickerGrid = $('destPickerGrid');
    els.destPickerTitle = $('destPickerTitle');
    els.destPickerHint = $('destPickerHint');
    els.cabinPanelTitle = $('cabinPanelTitle');
    els.cabinPanelHint = $('cabinPanelHint');
    els.cabinPanelMeta = $('cabinPanelMeta');
    els.cabinPanelGrid = $('cabinPanelGrid');
    els.simClock = $('simClock');
    els.runState = $('runState');
    els.metricDelivered = $('metricDelivered');
    els.metricWait = $('metricWait');
    els.metricFloors = $('metricFloors');
    els.metricLive = $('metricLive');
    els.logCount = $('logCount');
    els.btnPause = $('btnPause');
    els.btnReset = $('btnReset');
    els.toast = $('toast');
    els.trafficModes = $('trafficModes');
    els.speedModes = $('speedModes');
  }

  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      els.toast.hidden = true;
    }, 1800);
  }

  function hueForDest(dest) {
    return 28 + Number(dest) * 24;
  }

  function formatFloor(floor) {
    return String(floor) + 'F';
  }

  function formatTime(time) {
    return Number(time || 0).toFixed(1) + 's';
  }

  function syncFloorHeight() {
    const stage = document.querySelector('.building-stage');
    const heads = document.getElementById('shaftHeads');
    if (!stage || !heads) return;
    const available = stage.clientHeight - heads.offsetHeight;
    const floorH = Math.max(40, available / FLOOR_COUNT);
    document.documentElement.style.setProperty('--floor-h', floorH + 'px');
  }

  function buildBuilding() {
    els.floorsCol.innerHTML = '';
    els.shaftsCol.innerHTML = '';
    floorRows.clear();
    hallButtons.clear();
    cars.clear();

    for (let floor = FLOOR_COUNT; floor >= 1; floor -= 1) {
      const row = document.createElement('div');
      row.className = 'floor-row';
      row.dataset.floor = String(floor);

      const label = document.createElement('div');
      label.className = 'floor-label';
      label.textContent = formatFloor(floor);

      const hall = document.createElement('div');
      hall.className = 'hall-buttons';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'hall-btn hall-up' + (floor === FLOOR_COUNT ? ' is-missing' : '');
      upBtn.dataset.floor = String(floor);
      upBtn.dataset.dir = 'UP';
      upBtn.setAttribute('aria-label', formatFloor(floor) + ' 上行外呼');
      upBtn.textContent = '▲';

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'hall-btn hall-down' + (floor === 1 ? ' is-missing' : '');
      downBtn.dataset.floor = String(floor);
      downBtn.dataset.dir = 'DOWN';
      downBtn.setAttribute('aria-label', formatFloor(floor) + ' 下行外呼');
      downBtn.textContent = '▼';

      const assign = document.createElement('div');
      assign.className = 'hall-assign';
      assign.dataset.role = 'assign';

      hall.appendChild(upBtn);
      hall.appendChild(downBtn);
      hall.appendChild(assign);

      const waiting = document.createElement('div');
      waiting.className = 'waiting-area';
      waiting.dataset.role = 'waiting';

      row.appendChild(label);
      row.appendChild(hall);
      row.appendChild(waiting);
      els.floorsCol.appendChild(row);

      floorRows.set(floor, row);
      hallButtons.set(floor + '-UP', upBtn);
      hallButtons.set(floor + '-DOWN', downBtn);
    }

    ELEVATOR_IDS.forEach(function (id) {
      const shaft = document.createElement('div');
      shaft.className = 'shaft';
      shaft.dataset.elev = id;

      const cable = document.createElement('div');
      cable.className = 'shaft-cable';
      shaft.appendChild(cable);

      const car = document.createElement('div');
      car.className = 'car';
      car.dataset.elev = id;
      car.setAttribute('role', 'button');
      car.setAttribute('tabindex', '0');
      car.setAttribute('aria-label', '电梯' + id + '，点击打开轿厢选层');

      car.innerHTML =
        '<div class="car-top">' +
          '<span class="car-id">' + id + '</span>' +
          '<span class="car-dir" data-role="dir">·</span>' +
          '<span class="car-load" data-role="load">0/6</span>' +
        '</div>' +
        '<div class="car-cabin">' +
          '<div class="car-interior" data-role="interior"></div>' +
          '<div class="door door-left" data-role="door-left"></div>' +
          '<div class="door door-right" data-role="door-right"></div>' +
          '<div class="car-glow"></div>' +
        '</div>';

      shaft.appendChild(car);
      els.shaftsCol.appendChild(shaft);
      cars.set(id, car);
    });

    document.querySelectorAll('#elevCards .elev-card').forEach(function (card) {
      elevCards.set(card.dataset.elev, card);
    });
  }

  function fillFloorGrid(container, floors, options) {
    const opts = options || {};
    container.innerHTML = '';
    floors.forEach(function (floor) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'floor-pick';
      btn.dataset.floor = String(floor);
      btn.textContent = formatFloor(floor);
      if (opts.currentFloor === floor) btn.classList.add('is-current');
      if (opts.called && opts.called.indexOf(floor) !== -1) btn.classList.add('is-called');
      container.appendChild(btn);
    });
  }

  function openDestPicker(floor, direction) {
    pendingHall = { floor: floor, direction: direction };
    const floors = [];
    if (direction === 'UP') {
      for (let f = floor + 1; f <= FLOOR_COUNT; f += 1) floors.push(f);
    } else {
      for (let f = floor - 1; f >= 1; f -= 1) floors.push(f);
    }
    els.destPickerTitle.textContent = formatFloor(floor) + ' ' + DIR_LABEL[direction] + '外呼';
    els.destPickerHint.textContent = '请选择与' + DIR_LABEL[direction] + '方向一致的目的楼层';
    fillFloorGrid(els.destPickerGrid, floors);
    els.destPicker.hidden = false;
  }

  function closeDestPicker() {
    pendingHall = null;
    els.destPicker.hidden = true;
  }

  function openCabinPanel(elevatorId, snapshot) {
    cabinElevId = elevatorId;
    const elev = (snapshot.elevators || []).find(function (item) { return item.id === elevatorId; });
    const floors = [];
    for (let f = FLOOR_COUNT; f >= 1; f -= 1) floors.push(f);
    els.cabinPanelTitle.textContent = '电梯' + elevatorId + ' 轿厢选层';
    els.cabinPanelHint.textContent = '选择目的楼层登记内呼，已点亮楼层表示当前内呼';
    if (elev) {
      const dests = (elev.passengers || []).map(function (p) { return formatFloor(p.dest); }).join('、') || '无';
      els.cabinPanelMeta.textContent =
        '当前 ' + formatFloor(Math.round(elev.position)) +
        ' · 载客 ' + elev.load + '/' + elev.capacity +
        ' · 厢内乘客目标：' + dests;
      fillFloorGrid(els.cabinPanelGrid, floors, {
        currentFloor: elev.floor,
        called: elev.cabinCalls || [],
      });
    } else {
      els.cabinPanelMeta.textContent = '';
      fillFloorGrid(els.cabinPanelGrid, floors);
    }
    els.cabinPanel.hidden = false;
  }

  function closeCabinPanel() {
    cabinElevId = null;
    els.cabinPanel.hidden = true;
  }

  function closeOverlays() {
    closeDestPicker();
    closeCabinPanel();
  }

  function syncModeButtons(snapshot) {
    els.trafficModes.querySelectorAll('[data-traffic]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.dataset.traffic === snapshot.trafficMode);
    });
    els.speedModes.querySelectorAll('[data-speed]').forEach(function (btn) {
      btn.classList.toggle('is-active', Number(btn.dataset.speed) === Number(snapshot.speed));
    });
  }

  function renderHall(floorSnap, hallCalls) {
    const upBtn = hallButtons.get(floorSnap.floor + '-UP');
    const downBtn = hallButtons.get(floorSnap.floor + '-DOWN');
    if (upBtn) upBtn.classList.toggle('is-lit', !!floorSnap.upLit);
    if (downBtn) downBtn.classList.toggle('is-lit', !!floorSnap.downLit);

    const row = floorRows.get(floorSnap.floor);
    if (!row) return;
    const assignEl = row.querySelector('[data-role="assign"]');
    const assigned = (hallCalls || [])
      .filter(function (call) { return call.floor === floorSnap.floor && call.lit && call.assignedElevatorId; })
      .map(function (call) { return call.assignedElevatorId; });
    assignEl.textContent = assigned.length ? assigned.join('') : '';
  }

  function renderWaiting(floorSnap) {
    const row = floorRows.get(floorSnap.floor);
    if (!row) return;
    const area = row.querySelector('[data-role="waiting"]');
    const waiting = floorSnap.waiting || [];
    const key = waiting.map(function (p) { return p.id + ':' + p.dest + ':' + p.direction; }).join(',');
    if (area.dataset.waitKey === key) return;
    area.dataset.waitKey = key;
    area.innerHTML = '';

    waiting.slice(0, MAX_VISIBLE_PAX).forEach(function (p) {
      const icon = document.createElement('span');
      icon.className = 'pax ' + (p.direction === 'UP' ? 'is-up' : 'is-down');
      icon.style.setProperty('--hue', String(hueForDest(p.dest)));
      icon.title = '乘客#' + p.id + ' → ' + formatFloor(p.dest);
      icon.innerHTML =
        '<i class="pax-head"></i>' +
        '<i class="pax-body"></i>' +
        '<em class="pax-label">' + (p.direction === 'UP' ? '↑' : '↓') + p.dest + '</em>';
      area.appendChild(icon);
    });

    if (waiting.length > MAX_VISIBLE_PAX) {
      const more = document.createElement('span');
      more.className = 'pax-more';
      more.textContent = '+' + (waiting.length - MAX_VISIBLE_PAX);
      area.appendChild(more);
    }
  }

  function renderCar(elev) {
    const car = cars.get(elev.id);
    if (!car) return;
    const travel = ((elev.position - 1) / FLOOR_COUNT) * 100;
    car.style.bottom = 'calc(' + travel + '% + 4px)';
    car.classList.toggle('is-open', elev.doorProgress > 0.08);

    const dirEl = car.querySelector('[data-role="dir"]');
    const loadEl = car.querySelector('[data-role="load"]');
    const leftDoor = car.querySelector('[data-role="door-left"]');
    const rightDoor = car.querySelector('[data-role="door-right"]');
    const interior = car.querySelector('[data-role="interior"]');

    dirEl.textContent = elev.direction === 'UP' ? '▲' : elev.direction === 'DOWN' ? '▼' : '·';
    loadEl.textContent = elev.load + '/' + elev.capacity;

    const progress = Math.max(0, Math.min(1, Number(elev.doorProgress) || 0));
    leftDoor.style.transform = 'translateX(' + (-progress * 100) + '%)';
    rightDoor.style.transform = 'translateX(' + (progress * 100) + '%)';

    const paxKey = (elev.passengers || []).map(function (p) { return p.id + ':' + p.dest; }).join(',');
    if (interior.dataset.paxKey !== paxKey) {
      interior.dataset.paxKey = paxKey;
      interior.innerHTML = '';
      (elev.passengers || []).forEach(function (p) {
        const dot = document.createElement('i');
        dot.className = 'car-pax';
        dot.style.setProperty('--hue', String(hueForDest(p.dest)));
        dot.title = '乘客#' + p.id + ' → ' + formatFloor(p.dest);
        interior.appendChild(dot);
      });
    }
  }

  function renderElevatorCard(elev) {
    const card = elevCards.get(elev.id);
    if (!card) return;
    card.classList.toggle('is-moving', elev.state === 'MOVING_UP' || elev.state === 'MOVING_DOWN');
    card.classList.toggle(
      'is-door',
      elev.state === 'DOOR_OPENING' || elev.state === 'DOOR_OPEN' || elev.state === 'DOOR_CLOSING'
    );
    card.querySelector('[data-field="state"]').textContent = STATE_LABEL[elev.state] || elev.state;
    card.querySelector('[data-field="floor"]').textContent = Number(elev.position).toFixed(2) + 'F';
    card.querySelector('[data-field="direction"]').textContent = DIR_LABEL[elev.direction] || '—';
    card.querySelector('[data-field="load"]').textContent = elev.load + '/' + elev.capacity;
    card.querySelector('[data-field="travel"]').textContent = elev.floorsTraveled + ' 层';

    const queue = card.querySelector('[data-field="queue"]');
    const stops = elev.targetQueue || [];
    const key = stops.join(',');
    if (queue.dataset.queueKey !== key) {
      queue.dataset.queueKey = key;
      queue.innerHTML = '';
      if (!stops.length) {
        const empty = document.createElement('li');
        empty.className = 'queue-empty';
        empty.textContent = '空闲';
        queue.appendChild(empty);
      } else {
        stops.forEach(function (floor) {
          const item = document.createElement('li');
          item.textContent = formatFloor(floor);
          queue.appendChild(item);
        });
      }
    }
  }

  function renderLog(logs) {
    const list = logs || [];
    const last = list.length ? list[list.length - 1] : null;
    const key = list.length + ':' + (last ? last.time + last.message : '');
    els.logCount.textContent = list.length + ' 条';
    if (key === lastLogKey) return;
    lastLogKey = key;
    els.log.innerHTML = '';
    list.forEach(function (entry) {
      const line = document.createElement('div');
      line.className = 'log-line';
      line.innerHTML = '<time>' + formatTime(entry.time) + '</time> ' + entry.message;
      els.log.appendChild(line);
    });
    els.log.scrollTop = els.log.scrollHeight;
  }

  function render(snapshot) {
    els.simClock.textContent = formatTime(snapshot.time);
    els.runState.textContent = paused ? '已暂停' : '运行中';
    els.metricDelivered.textContent = String(snapshot.metrics.delivered);
    els.metricWait.textContent = Number(snapshot.metrics.averageWait || 0).toFixed(1);
    els.metricFloors.textContent = String(snapshot.metrics.totalFloorsTraveled);
    els.metricLive.textContent = snapshot.metrics.waiting + ' / ' + snapshot.metrics.riding;

    snapshot.floors.forEach(function (floorSnap) {
      renderHall(floorSnap, snapshot.hallCalls);
      renderWaiting(floorSnap);
    });
    snapshot.elevators.forEach(function (elev) {
      renderCar(elev);
      renderElevatorCard(elev);
    });
    renderLog(snapshot.logs);
    syncModeButtons(snapshot);

    if (cabinElevId && !els.cabinPanel.hidden) {
      const elev = snapshot.elevators.find(function (item) { return item.id === cabinElevId; });
      if (elev) {
        const dests = (elev.passengers || []).map(function (p) { return formatFloor(p.dest); }).join('、') || '无';
        els.cabinPanelMeta.textContent =
          '当前 ' + formatFloor(Math.round(elev.position)) +
          ' · 载客 ' + elev.load + '/' + elev.capacity +
          ' · 厢内乘客目标：' + dests;
        els.cabinPanelGrid.querySelectorAll('.floor-pick').forEach(function (btn) {
          const floor = Number(btn.dataset.floor);
          btn.classList.toggle('is-current', floor === elev.floor);
          btn.classList.toggle('is-called', (elev.cabinCalls || []).indexOf(floor) !== -1);
        });
      }
    }
  }

  function createSim(keep) {
    const next = window.ElevatorSim.createSimulation();
    if (keep) {
      next.setSpeed(keep.speed);
      next.setTrafficMode(keep.trafficMode);
    }
    return next;
  }

  function resetSimulation() {
    const snap = sim.getSnapshot();
    sim = createSim({ speed: snap.speed, trafficMode: snap.trafficMode });
    lastLogKey = '';
    closeOverlays();
    floorRows.forEach(function (row) {
      const area = row.querySelector('[data-role="waiting"]');
      if (area) area.dataset.waitKey = '';
    });
    render(sim.getSnapshot());
  }

  function onClick(event) {
    const closeBtn = event.target.closest('[data-close]');
    if (closeBtn) {
      const which = closeBtn.getAttribute('data-close');
      if (which === 'destPicker') closeDestPicker();
      if (which === 'cabinPanel') closeCabinPanel();
      return;
    }

    const trafficBtn = event.target.closest('[data-traffic]');
    if (trafficBtn && els.trafficModes.contains(trafficBtn)) {
      sim.setTrafficMode(trafficBtn.dataset.traffic);
      render(sim.getSnapshot());
      return;
    }

    const speedBtn = event.target.closest('[data-speed]');
    if (speedBtn && els.speedModes.contains(speedBtn)) {
      sim.setSpeed(Number(speedBtn.dataset.speed));
      render(sim.getSnapshot());
      return;
    }

    if (event.target.closest('#btnPause')) {
      paused = !paused;
      els.btnPause.textContent = paused ? '继续' : '暂停';
      els.btnPause.classList.toggle('is-active', paused);
      render(sim.getSnapshot());
      return;
    }

    if (event.target.closest('#btnReset')) {
      resetSimulation();
      return;
    }

    const destBtn = event.target.closest('#destPickerGrid .floor-pick');
    if (destBtn && pendingHall) {
      const dest = Number(destBtn.dataset.floor);
      const result = sim.requestHallCall(pendingHall.floor, pendingHall.direction, dest);
      if (!result.ok) {
        showToast(REASON_LABEL[result.reason] || '外呼失败');
      }
      closeDestPicker();
      render(sim.getSnapshot());
      return;
    }

    const cabinBtn = event.target.closest('#cabinPanelGrid .floor-pick');
    if (cabinBtn && cabinElevId) {
      const floor = Number(cabinBtn.dataset.floor);
      const result = sim.requestCabinCall(cabinElevId, floor);
      if (!result.ok) {
        showToast(REASON_LABEL[result.reason] || '内呼失败');
      }
      render(sim.getSnapshot());
      openCabinPanel(cabinElevId, sim.getSnapshot());
      return;
    }

    const hallBtn = event.target.closest('.hall-btn');
    if (hallBtn && els.building.contains(hallBtn) && !hallBtn.classList.contains('is-missing')) {
      openDestPicker(Number(hallBtn.dataset.floor), hallBtn.dataset.dir);
      return;
    }

    const car = event.target.closest('.car');
    if (car && els.building.contains(car)) {
      openCabinPanel(car.dataset.elev, sim.getSnapshot());
    }
  }

  function onKeydown(event) {
    if (event.key === 'Escape') {
      closeOverlays();
      return;
    }
    const car = event.target.closest && event.target.closest('.car');
    if (car && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      openCabinPanel(car.dataset.elev, sim.getSnapshot());
    }
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    let dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;

    const snapshot = paused ? sim.getSnapshot() : sim.step(dt);
    render(snapshot);
    rafId = window.requestAnimationFrame(loop);
  }

  function boot() {
    cacheElements();
    if (!window.ElevatorSim || typeof window.ElevatorSim.createSimulation !== 'function') {
      showToast('未找到调度引擎 ElevatorSim');
      return;
    }
    if (!els.building || !els.floorsCol || !els.shaftsCol) {
      showToast('页面结构不完整');
      return;
    }

    buildBuilding();
    sim = createSim();
    syncFloorHeight();
    render(sim.getSnapshot());

    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeydown);
    window.addEventListener('resize', syncFloorHeight);

    lastTs = 0;
    window.requestAnimationFrame(function () {
      syncFloorHeight();
    });
    rafId = window.requestAnimationFrame(loop);
  }

  document.addEventListener('DOMContentLoaded', boot);

  window.addEventListener('beforeunload', function () {
    if (rafId) window.cancelAnimationFrame(rafId);
  });
})();
