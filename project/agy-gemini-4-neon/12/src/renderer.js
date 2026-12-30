/* ============================================================================
 * 智慧大厦多层多电梯调度模拟器 — 建筑剖面与井道实时渲染器
 * ============================================================================ */
(function (global) {
  'use strict';

  const Sim = global.ElevatorSim;
  const CONFIG = Sim.CONFIG;
  const DIRECTIONS = Sim.DIRECTIONS;
  const ELEVATOR_STATES = Sim.ELEVATOR_STATES;
  const getFloorZoneColor = Sim.getFloorZoneColor;
  const hallKey = Sim.hallKey;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MAX_VISIBLE_WAITING = 10;

  const STATE_CLASS_MAP = Object.freeze({
    [ELEVATOR_STATES.IDLE]:         'state-idle',
    [ELEVATOR_STATES.MOVING_UP]:    'state-moving-up',
    [ELEVATOR_STATES.MOVING_DOWN]:  'state-moving-down',
    [ELEVATOR_STATES.DOOR_OPENING]: 'state-door-opening',
    [ELEVATOR_STATES.DOOR_OPEN]:    'state-door-open',
    [ELEVATOR_STATES.DOOR_CLOSING]: 'state-door-closing'
  });

  function createPersonSvgTemplate() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'pax-icon');
    svg.setAttribute('viewBox', '0 0 14 16');
    svg.setAttribute('width', '12');
    svg.setAttribute('height', '14');
    svg.setAttribute('aria-hidden', 'true');

    const head = document.createElementNS(SVG_NS, 'circle');
    head.setAttribute('cx', '7');
    head.setAttribute('cy', '4.2');
    head.setAttribute('r', '2.7');

    const body = document.createElementNS(SVG_NS, 'path');
    body.setAttribute('d', 'M2 14.5C2 10.8 4.1 8.5 7 8.5C9.9 8.5 12 10.8 12 14.5H2Z');

    svg.appendChild(head);
    svg.appendChild(body);
    return svg;
  }

  let personSvgTemplate = null;

  function clonePersonIcon(color) {
    if (!personSvgTemplate) {
      personSvgTemplate = createPersonSvgTemplate();
    }
    const icon = personSvgTemplate.cloneNode(true);
    icon.setAttribute('fill', color);
    return icon;
  }

  function resolveDirectionSymbol(dir) {
    if (dir === DIRECTIONS.UP) return '▲';
    if (dir === DIRECTIONS.DOWN) return '▼';
    return '•';
  }

  function clamp(value, min, max) {
    return value < min ? min : (value > max ? max : value);
  }

  class BuildingRenderer {
    constructor() {
      this._initialized = false;
      this._hallButtons = new Map();
      this._hallStates = new Map();
      this._elevatorRefs = new Map();
      this._waitingRefs = new Map();
    }

    init() {
      const floorLabelsCol = document.getElementById('floor-labels-col');
      const hallControlsCol = document.getElementById('hall-controls-col');
      const shaftsStage = document.getElementById('shafts-stage');
      const waitingLobbyCol = document.getElementById('waiting-lobby-col');

      if (!floorLabelsCol || !hallControlsCol || !shaftsStage || !waitingLobbyCol) {
        return false;
      }

      this._hallButtons.clear();
      this._hallStates.clear();
      this._elevatorRefs.clear();
      this._waitingRefs.clear();

      this._buildFloorLabels(floorLabelsCol);
      this._buildHallControls(hallControlsCol);
      this._buildShaftsStage(shaftsStage);
      this._buildWaitingLobby(waitingLobbyCol);

      this._initialized = true;
      return true;
    }

    _buildFloorLabels(container) {
      const frag = document.createDocumentFragment();
      for (let floor = CONFIG.MAX_FLOOR; floor >= CONFIG.MIN_FLOOR; floor--) {
        const row = document.createElement('div');
        row.className = 'floor-label-row';
        row.dataset.floor = String(floor);
        if (floor === CONFIG.MIN_FLOOR) {
          row.classList.add('is-lobby');
        }
        if (floor === CONFIG.MAX_FLOOR) {
          row.classList.add('is-top');
        }

        const num = document.createElement('span');
        num.className = 'floor-num';
        num.textContent = floor + 'F';
        row.appendChild(num);

        if (floor === CONFIG.MIN_FLOOR) {
          const tag = document.createElement('span');
          tag.className = 'floor-tag';
          tag.textContent = '大堂';
          row.appendChild(tag);
        } else if (floor === CONFIG.MAX_FLOOR) {
          const tag = document.createElement('span');
          tag.className = 'floor-tag';
          tag.textContent = '顶层';
          row.appendChild(tag);
        }

        frag.appendChild(row);
      }
      container.replaceChildren(frag);
    }

    _buildHallControls(container) {
      const frag = document.createDocumentFragment();
      for (let floor = CONFIG.MAX_FLOOR; floor >= CONFIG.MIN_FLOOR; floor--) {
        const group = document.createElement('div');
        group.className = 'hall-btn-group';
        group.dataset.floor = String(floor);

        // 业务规则：顶层 12F 不可上行（无 UP 按钮），底层 1F 不可下行（无 DOWN 按钮）
        if (floor < CONFIG.MAX_FLOOR) {
          const upBtn = document.createElement('button');
          upBtn.type = 'button';
          upBtn.className = 'hall-btn hall-btn-up';
          upBtn.dataset.floor = String(floor);
          upBtn.dataset.dir = DIRECTIONS.UP;
          upBtn.setAttribute('aria-label', floor + '层上行呼叫');
          upBtn.setAttribute('aria-pressed', 'false');
          upBtn.textContent = '▲';
          group.appendChild(upBtn);

          const upKey = hallKey(floor, DIRECTIONS.UP);
          this._hallButtons.set(upKey, upBtn);
          this._hallStates.set(upKey, { active: false, assigned: '' });
        }

        if (floor > CONFIG.MIN_FLOOR) {
          const downBtn = document.createElement('button');
          downBtn.type = 'button';
          downBtn.className = 'hall-btn hall-btn-down';
          downBtn.dataset.floor = String(floor);
          downBtn.dataset.dir = DIRECTIONS.DOWN;
          downBtn.setAttribute('aria-label', floor + '层下行呼叫');
          downBtn.setAttribute('aria-pressed', 'false');
          downBtn.textContent = '▼';
          group.appendChild(downBtn);

          const downKey = hallKey(floor, DIRECTIONS.DOWN);
          this._hallButtons.set(downKey, downBtn);
          this._hallStates.set(downKey, { active: false, assigned: '' });
        }

        frag.appendChild(group);
      }
      container.replaceChildren(frag);
    }

    _buildShaftsStage(container) {
      const frag = document.createDocumentFragment();

      const guideLines = document.createElement('div');
      guideLines.className = 'floor-guide-lines';
      guideLines.setAttribute('aria-hidden', 'true');
      for (let floor = CONFIG.MAX_FLOOR; floor >= CONFIG.MIN_FLOOR; floor--) {
        const line = document.createElement('div');
        line.className = 'floor-guide-line';
        line.dataset.floor = String(floor);
        if (floor === CONFIG.MIN_FLOOR) {
          line.classList.add('is-lobby');
        }
        guideLines.appendChild(line);
      }
      frag.appendChild(guideLines);

      for (let i = 0; i < CONFIG.ELEVATOR_IDS.length; i++) {
        const id = CONFIG.ELEVATOR_IDS[i];

        const shaft = document.createElement('div');
        shaft.className = 'elevator-shaft';
        shaft.dataset.elevator = id;

        const cable = document.createElement('div');
        cable.className = 'shaft-cable';

        const car = document.createElement('div');
        car.className = 'elevator-car state-idle';
        car.dataset.elevator = id;
        car.dataset.action = 'open-car-panel';
        car.dataset.state = ELEVATOR_STATES.IDLE;
        car.dataset.doorProgress = '0.000';
        car.setAttribute('role', 'button');
        car.setAttribute('tabindex', '0');
        car.setAttribute('title', '点击打开电梯' + id + '内部楼层面板');
        car.setAttribute('aria-label', '电梯' + id + '，点击打开内部楼层面板');

        const hud = document.createElement('div');
        hud.className = 'car-hud';

        const idEl = document.createElement('span');
        idEl.className = 'car-id';
        idEl.textContent = id;

        const dirEl = document.createElement('span');
        dirEl.className = 'car-dir';
        dirEl.dataset.dir = DIRECTIONS.IDLE;
        dirEl.textContent = '•';

        const loadEl = document.createElement('span');
        loadEl.className = 'car-load';
        loadEl.textContent = '0/' + CONFIG.MAX_CAPACITY;

        hud.appendChild(idEl);
        hud.appendChild(dirEl);
        hud.appendChild(loadEl);

        const viewport = document.createElement('div');
        viewport.className = 'car-door-viewport';

        const interior = document.createElement('div');
        interior.className = 'car-interior';

        const occupantsEl = document.createElement('div');
        occupantsEl.className = 'car-occupants';
        interior.appendChild(occupantsEl);

        const doorsEl = document.createElement('div');
        doorsEl.className = 'car-doors';
        doorsEl.style.setProperty('--door-open', '0.000');

        const doorLeft = document.createElement('div');
        doorLeft.className = 'car-door car-door-left';

        const doorRight = document.createElement('div');
        doorRight.className = 'car-door car-door-right';

        doorsEl.appendChild(doorLeft);
        doorsEl.appendChild(doorRight);

        viewport.appendChild(interior);
        viewport.appendChild(doorsEl);

        car.appendChild(hud);
        car.appendChild(viewport);

        shaft.appendChild(cable);
        shaft.appendChild(car);
        frag.appendChild(shaft);

        this._elevatorRefs.set(id, {
          shaft,
          cable,
          car,
          dirEl,
          loadEl,
          occupantsEl,
          doorsEl,
          lastPct: null,
          lastDoorStr: '0.000',
          lastStateClass: 'state-idle',
          lastState: ELEVATOR_STATES.IDLE,
          lastDir: DIRECTIONS.IDLE,
          lastLoadText: '0/' + CONFIG.MAX_CAPACITY,
          lastFull: false,
          lastSelected: false,
          lastPaxSig: ''
        });
      }

      container.replaceChildren(frag);
    }

    _buildWaitingLobby(container) {
      const frag = document.createDocumentFragment();
      for (let floor = CONFIG.MAX_FLOOR; floor >= CONFIG.MIN_FLOOR; floor--) {
        const row = document.createElement('div');
        row.className = 'waiting-floor-row';
        row.dataset.floor = String(floor);
        if (floor === CONFIG.MIN_FLOOR) {
          row.classList.add('is-lobby');
        }

        const listEl = document.createElement('div');
        listEl.className = 'waiting-passengers';

        const countEl = document.createElement('div');
        countEl.className = 'floor-wait-count';

        row.appendChild(listEl);
        row.appendChild(countEl);
        frag.appendChild(row);

        this._waitingRefs.set(floor, {
          row,
          listEl,
          countEl,
          lastSig: ''
        });
      }
      container.replaceChildren(frag);
    }

    render(snapshot, options) {
      if (!snapshot) return;
      if (!this._initialized) {
        if (!this.init()) return;
      }

      const opts = options || {};
      this._renderHallButtons(snapshot.hallCalls || {});
      this._renderElevators(snapshot.elevators || [], opts.selectedElevatorId || null);
      this._renderWaitingLobbies(snapshot.waitingByFloor || {});
    }

    _renderHallButtons(hallCalls) {
      this._hallButtons.forEach((btn, key) => {
        const call = hallCalls[key];
        const isActive = Boolean(call);
        const assigned = (call && call.assignedElevatorId) ? String(call.assignedElevatorId) : '';
        const prev = this._hallStates.get(key);

        if (!prev || prev.active !== isActive) {
          btn.classList.toggle('is-active', isActive);
          btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        }
        if (!prev || prev.assigned !== assigned) {
          if (assigned) {
            btn.dataset.assigned = assigned;
          } else {
            delete btn.dataset.assigned;
          }
        }
        if (prev) {
          prev.active = isActive;
          prev.assigned = assigned;
        }
      });
    }

    _renderElevators(elevators, selectedElevatorId) {
      for (let i = 0; i < elevators.length; i++) {
        const e = elevators[i];
        const refs = this._elevatorRefs.get(e.id);
        if (!refs) continue;

        // 1. 井道垂直位置与钢缆长度
        const floorVal = typeof e.currentFloor === 'number' && !Number.isNaN(e.currentFloor)
          ? clamp(e.currentFloor, CONFIG.MIN_FLOOR, CONFIG.MAX_FLOOR)
          : CONFIG.MIN_FLOOR;
        const pct = (((floorVal - 1) / CONFIG.FLOOR_COUNT) * 100).toFixed(4);
        if (refs.lastPct !== pct) {
          refs.car.style.bottom = 'calc(' + pct + '% + 2px)';
          refs.cable.style.height =
            'calc(100% - ' + pct + '% - (100% / ' + CONFIG.FLOOR_COUNT + ') + 2px)';
          refs.lastPct = pct;
        }

        // 2. 双开门进度
        const dp = clamp(Number(e.doorProgress) || 0, 0, 1);
        const dpStr = dp.toFixed(3);
        if (refs.lastDoorStr !== dpStr) {
          refs.doorsEl.style.setProperty('--door-open', dpStr);
          refs.car.setAttribute('data-door-progress', dpStr);
          refs.lastDoorStr = dpStr;
        }

        // 3. 运行状态样式
        const state = e.state || ELEVATOR_STATES.IDLE;
        const nextStateClass = STATE_CLASS_MAP[state] || 'state-idle';
        if (refs.lastStateClass !== nextStateClass) {
          if (refs.lastStateClass) {
            refs.car.classList.remove(refs.lastStateClass);
          }
          refs.car.classList.add(nextStateClass);
          refs.lastStateClass = nextStateClass;
        }
        if (refs.lastState !== state) {
          refs.car.dataset.state = state;
          refs.lastState = state;
        }

        // 4. 运行方向指示
        const dir = e.direction || DIRECTIONS.IDLE;
        if (refs.lastDir !== dir) {
          refs.dirEl.textContent = resolveDirectionSymbol(dir);
          refs.dirEl.dataset.dir = dir;
          refs.lastDir = dir;
        }

        // 5. 载客量与满载状态
        const paxList = Array.isArray(e.passengers) ? e.passengers : [];
        const isFull = paxList.length >= CONFIG.MAX_CAPACITY;
        const loadText = paxList.length + '/' + CONFIG.MAX_CAPACITY;

        if (refs.lastLoadText !== loadText) {
          refs.loadEl.textContent = loadText;
          refs.lastLoadText = loadText;
        }
        if (refs.lastFull !== isFull) {
          refs.car.classList.toggle('is-full', isFull);
          refs.loadEl.classList.toggle('is-full', isFull);
          refs.lastFull = isFull;
        }

        // 6. 当前选中高亮状态（内部面板联动）
        const isSelected = selectedElevatorId === e.id;
        if (refs.lastSelected !== isSelected) {
          refs.car.classList.toggle('is-selected', isSelected);
          refs.lastSelected = isSelected;
        }

        // 7. 轿厢内乘客圆点（仅签名变化时重绘）
        let paxSig = '';
        for (let j = 0; j < paxList.length; j++) {
          const p = paxList[j];
          paxSig += (j > 0 ? '|' : '') + p.id + ':' + p.destFloor;
        }
        if (refs.lastPaxSig !== paxSig) {
          const frag = document.createDocumentFragment();
          for (let j = 0; j < paxList.length; j++) {
            const p = paxList[j];
            const dot = document.createElement('span');
            dot.className = 'car-pax-dot';
            dot.style.background = getFloorZoneColor(p.destFloor);
            dot.dataset.passengerId = String(p.id);
            dot.dataset.dest = String(p.destFloor);
            dot.title = '前往 ' + p.destFloor + 'F';
            frag.appendChild(dot);
          }
          refs.occupantsEl.replaceChildren(frag);
          refs.lastPaxSig = paxSig;
        }
      }
    }

    _renderWaitingLobbies(waitingByFloor) {
      for (let floor = CONFIG.MIN_FLOOR; floor <= CONFIG.MAX_FLOOR; floor++) {
        const refs = this._waitingRefs.get(floor);
        if (!refs) continue;

        const list = Array.isArray(waitingByFloor[floor]) ? waitingByFloor[floor] : [];
        let sig = '';
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          sig += (i > 0 ? '|' : '') + p.id + ':' + p.destFloor + ':' + (p.dir || '');
        }

        if (refs.lastSig === sig) continue;

        const frag = document.createDocumentFragment();
        const visibleCount = Math.min(list.length, MAX_VISIBLE_WAITING);

        for (let i = 0; i < visibleCount; i++) {
          const p = list[i];
          const dir = p.dir || (p.destFloor >= floor ? DIRECTIONS.UP : DIRECTIONS.DOWN);
          const color = getFloorZoneColor(p.destFloor);

          const chip = document.createElement('div');
          chip.className = 'passenger-chip ' + (dir === DIRECTIONS.UP ? 'dir-up' : 'dir-down');
          chip.dataset.passengerId = String(p.id);
          chip.dataset.dir = dir;
          chip.dataset.dest = String(p.destFloor);
          chip.style.setProperty('--pax-color', color);
          chip.title = (p.originFloor || floor) + 'F → ' + p.destFloor + 'F';

          const avatar = document.createElement('span');
          avatar.className = 'pax-avatar';
          avatar.appendChild(clonePersonIcon('#090e1a'));
          chip.appendChild(avatar);

          const badge = document.createElement('span');
          badge.className = 'pax-badge';
          badge.textContent = (dir === DIRECTIONS.UP ? '▲' : '▼') + p.destFloor + 'F';
          chip.appendChild(badge);

          frag.appendChild(chip);
        }

        if (list.length > MAX_VISIBLE_WAITING) {
          const overflow = document.createElement('span');
          overflow.className = 'waiting-overflow-badge';
          overflow.textContent = '+' + (list.length - MAX_VISIBLE_WAITING);
          frag.appendChild(overflow);
        }

        refs.listEl.replaceChildren(frag);
        refs.countEl.textContent = list.length > 0 ? (list.length + '人') : '';
        refs.row.classList.toggle('has-waiting', list.length > 0);
        refs.lastSig = sig;
      }
    }
  }

  const defaultRenderer = new BuildingRenderer();
  BuildingRenderer.init = function () {
    return defaultRenderer.init();
  };
  BuildingRenderer.render = function (snapshot, options) {
    return defaultRenderer.render(snapshot, options);
  };

  Sim.BuildingRenderer = BuildingRenderer;
})(window);
