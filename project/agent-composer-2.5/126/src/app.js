/* RailDispatch Sim — front-end application: dual high-DPI canvases, dispatch card, controls */
(function () {
  'use strict';

  const R = window.RailSim;
  if (!R) {
    document.getElementById('detail-empty').textContent = '仿真内核加载失败';
    return;
  }

  const STATIONS = R.STATIONS;
  const TYPES = R.TYPES;
  const ASPECTS = R.ASPECTS;
  const BLOCK_M = R.BLOCK_M;
  const BLOCK_COUNT = R.BLOCK_COUNT;
  const BASE_TIME = R.BASE_TIME;
  const MONO = '"Cascadia Mono","Consolas","SFMono-Regular",monospace';
  const BODY = '"Microsoft YaHei UI","PingFang SC","Noto Sans SC",sans-serif';
  const DISPLAY = '"Bahnschrift","DIN Alternate","Microsoft YaHei UI",sans-serif';
  const $ = id => document.getElementById(id);
  const STEP = 0.1;

  const state = {
    ready: false,
    sim: null,
    planData: null,
    planPolys: [],
    speed: 1,
    paused: false,
    selectedId: null,
    events: [],
    rosterSig: '',
    stopsSig: '',
    detailId: null,
    topHits: [],
    graphHits: [],
    graphPaths: [],
    hoverTop: null,
    hoverGraph: null,
    lastHudAt: 0,
    lastFrame: 0,
    acc: 0
  };

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function hexA(hex, a) {
    if (!hex || hex[0] !== '#') return hex || 'rgba(120,170,210,' + a + ')';
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function rr(ctx, x, y, w, h, r) {
    const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }
  function lowerBound(arr, t) {
    let lo = 0, hi = arr.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (arr[mid].t < t) lo = mid + 1; else hi = mid;
    }
    return lo;
  }
  function fmtDelay(d) {
    const v = Math.abs(d) < 0.05 ? 0 : d;
    return (v >= 0 ? '+' : '') + v.toFixed(1);
  }
  function dirLabel(dir) { return dir === 'down' ? '下行 →' : '上行 ←'; }
  function dirArrow(dir) { return dir === 'down' ? '↓' : '↑'; }

  function stopName(stIdx) {
    const st = STATIONS[stIdx];
    return st ? st.id + ' ' + st.name : '--';
  }

  /* =========================================================
     Init
     ========================================================= */
  function pickDefaultTrain(sim) {
    const active = sim.getActiveTrains().filter(tr => tr.state !== 'done');
    return active.find(tr => tr.number === 'D209' && tr.dir === 'down')
      || active.find(tr => tr.dir === 'down' && tr.type === 'D' && sim.absKm(tr.dir, tr.rp) > 60 && sim.absKm(tr.dir, tr.rp) < 230)
      || active.find(tr => tr.dir === 'down' && tr.type === 'G' && sim.absKm(tr.dir, tr.rp) < 230)
      || active.find(tr => tr.dir === 'down')
      || active[0] || null;
  }

  function init() {
    const planData = R.generatePlanData();
    const sim = R.createWarmSimulation(planData);
    state.planData = planData;
    state.sim = sim;

    state.planPolys = Object.values(planData.plans).map(p => {
      const pts = (p.samples || []).map(s => ({ t: s.t, km: sim.absKm(p.dir, s.rp) }));
      return { key: p.key, type: p.type, dir: p.dir, t0: p.depTime, t1: p.arrTime, pts };
    }).filter(p => p.dir && p.pts.length > 1);

    sim.onEvent = handleEvent;
    const seeds = sim.events.filter(e => e.type !== 'spawn').slice(-4).reverse();
    state.events = [{
      t: sim.t, type: 'mode', level: 'info',
      message: '系统启动 · 08:00 昼间行车图已激活 · 300 km 复线 / 28 闭塞分区'
    }].concat(seeds).slice(0, 40);
    renderLog();

    bindEvents();
    const def = pickDefaultTrain(sim);
    if (def) state.selectedId = def.id;
    state.ready = true;
    state.lastFrame = performance.now();
    state.lastHudAt = 0;
    updateHUD(true);

    window.__railApp = {
      get ready() { return state.ready; },
      engine: sim,
      state,
      planData,
      getSelectedId() { return state.selectedId; },
      selectTrain(id) { selectTrain(id); },
      getTopPoint(id) {
        const h = state.topHits.find(o => o.id === id);
        if (!h) return null;
        const r = $('top-canvas').getBoundingClientRect();
        return { x: r.left + h.x, y: r.top + h.y };
      },
      getGraphPoint(id) {
        const h = state.graphHits.find(o => o.id === id);
        if (!h) return null;
        const r = $('graph-canvas').getBoundingClientRect();
        return { x: r.left + h.x, y: r.top + h.y };
      }
    };
    requestAnimationFrame(frame);
  }

  /* =========================================================
     Simulation loop
     ========================================================= */
  function frame(now) {
    const sim = state.sim;
    if (!sim) return;
    const realDt = Math.min(0.1, Math.max(0, (now - state.lastFrame) / 1000));
    state.lastFrame = now;
    if (!state.paused) {
      state.acc += realDt * state.speed;
      let steps = 0;
      while (state.acc >= STEP && steps < 120) {
        sim.step(STEP);
        state.acc -= STEP;
        steps++;
      }
      if (steps >= 120) state.acc = 0;
    }
    drawTop(now);
    drawGraph(now);
    if (now - state.lastHudAt >= 95) updateHUD(false);
    requestAnimationFrame(frame);
  }

  /* =========================================================
     HUD / detail / roster / manual / fault
     ========================================================= */
  function setText(id, text) {
    const el = $(id);
    if (el && el.textContent !== text) el.textContent = text;
  }

  function updateHUD(force) {
    const sim = state.sim;
    if (!sim) return;
    const now = performance.now();
    if (!force && now - state.lastHudAt < 90) return;
    state.lastHudAt = now;

    const kpi = sim.getKPI();
    const active = sim.getActiveTrains();
    const upCount = active.filter(tr => tr.dir === 'up').length;
    const downCount = active.length - upCount;
    const maxDelay = active.reduce((m, tr) => Math.max(m, tr.delayMin || 0), 0);

    setText('kpi-ontime', kpi.onTimeRate.toFixed(1));
    const ontimeEl = $('kpi-ontime');
    if (ontimeEl) ontimeEl.style.color = kpi.onTimeRate >= 95 ? '' : (kpi.onTimeRate >= 85 ? 'var(--amber)' : 'var(--red)');
    setText('kpi-ontime-sub', '±1 min 容差 · 含近 30 分钟到达');
    setText('kpi-online', String(kpi.online));
    setText('kpi-online-sub', '上行 ' + upCount + ' · 下行 ' + downCount);
    setText('kpi-speed', kpi.avgSpeed.toFixed(1));
    setText('kpi-speed-sub', '在途 ' + kpi.online + ' 列 · 已完成 ' + kpi.completed + ' 列');
    setText('kpi-delay', kpi.totalDelay < 0.05 ? '0.0' : kpi.totalDelay.toFixed(1));
    setText('kpi-delay-sub', maxDelay > 0.05 ? '在途最大 +' + maxDelay.toFixed(1) + ' min' : '在途无晚点列车');
    setText('kpi-overtakes', String(kpi.overtakes));
    setText('kpi-overtakes-sub', 'C 青岚 / D 江城 侧线待避');
    setText('kpi-safety', kpi.conflicts === 0 ? '0 冲突' : kpi.conflicts + ' 冲突');
    setText('kpi-safety-sub', kpi.redCrossings + ' 红光越界 · ' + kpi.activeOverlaps + ' 重叠 · 零追尾');
    const safetyCard = $('kpi-safety-card');
    if (safetyCard) safetyCard.classList.toggle('danger', kpi.conflicts > 0);

    setText('sim-clock', R.formatTime(sim.t, true));
    setText('sim-state', state.paused ? '已暂停' : '运行中 · ' + state.speed + 'x');
    $('sim-state').classList.toggle('paused', state.paused);
    $('live-dot').classList.toggle('paused', state.paused);

    document.querySelectorAll('.speed-btn[data-speed]').forEach(btn => {
      btn.classList.toggle('active', Number(btn.dataset.speed) === state.speed);
    });
    const pauseBtn = $('btn-pause');
    pauseBtn.classList.toggle('paused', state.paused);
    pauseBtn.textContent = state.paused ? '继续' : '暂停';

    updateRoster(active);
    updateDetail();
    updateManualUI();
    updateFaultUI(active);
  }

  function updateRoster(active) {
    const sim = state.sim;
    const sorted = active.slice().sort((a, b) => {
      if (a.dir !== b.dir) return a.dir === 'down' ? -1 : 1;
      return b.rp - a.rp;
    });
    const sig = sorted.map(tr => tr.id + (tr.delayMin > 1 ? 'L' : '') + (tr.manualHold ? 'H' : '')).join('|')
      + '#' + (state.selectedId || '') + '#' + sim.dispatchMode;
    if (sig === state.rosterSig) return;
    state.rosterSig = sig;
    const el = $('roster');
    const scroll = el.scrollLeft;
    el.innerHTML = sorted.map(tr => {
      const color = TYPES[tr.type].color;
      const km = Math.round(sim.absKm(tr.dir, tr.rp));
      const late = tr.delayMin > 1 ? '<span class="late">+' + tr.delayMin.toFixed(1) + '</span>' : '';
      const lock = tr.manualHold ? '<span class="lock">扣</span>' : '';
      return '<button type="button" class="roster-pill' + (tr.id === state.selectedId ? ' selected' : '') + '" data-id="' + escapeHtml(tr.id) + '" style="--c:' + color + '" title="锁定 ' + escapeHtml(tr.number) + '">'
        + '<i class="dot"></i><span>' + escapeHtml(tr.number) + '</span><span class="dir">' + dirArrow(tr.dir) + '</span><span>' + km + 'k</span>' + late + lock + '</button>';
    }).join('');
    el.scrollLeft = scroll;
  }

  function routeText(tr) {
    const seq = tr.dir === 'down' ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
    const terminal = tr.terminal != null ? tr.terminal : seq[seq.length - 1];
    const start = seq[0];
    return STATIONS[start].name + ' → ' + STATIONS[terminal].name + (terminal !== seq[seq.length - 1] ? '（枢纽到站）' : '');
  }

  function updateDetail() {
    const sim = state.sim;
    const tr = state.selectedId ? sim.getTrain(state.selectedId) : null;
    const empty = $('detail-empty');
    const content = $('detail-content');
    if (!tr) {
      empty.hidden = false;
      content.hidden = true;
      $('detail-en').textContent = 'NO LOCK';
      state.stopsSig = '';
      state.detailId = null;
      return;
    }
    empty.hidden = true;
    content.hidden = false;
    if (state.detailId !== tr.id) {
      state.detailId = tr.id;
      state.stopsSig = '';
    }
    const type = TYPES[tr.type];
    setText('detail-en', 'LOCKED · ' + tr.number);
    setText('detail-number', tr.number);
    const chip = $('detail-type');
    chip.textContent = tr.type + ' · ' + type.name;
    chip.style.setProperty('--c', type.color);
    chip.title = type.fullName + ' · 最高 ' + type.maxSpeed + ' km/h';
    setText('detail-subline', dirLabel(tr.dir) + ' · ' + routeText(tr));

    const statusEl = $('detail-status');
    statusEl.textContent = tr.status || '运行中';
    const lateLevel = tr.delayMin > 4 ? 'late' : (tr.delayMin > 1 || tr.manualHold || /待避|临停|扣|停车|限速/.test(tr.status || '') ? 'warn' : '');
    statusEl.className = 'status-pill ' + lateLevel;

    const km = sim.absKm(tr.dir, tr.rp);
    $('detail-km').textContent = R.formatKm(km, 1);
    $('detail-speed').innerHTML = Math.round(tr.speedKmh) + '<small>km/h</small>';
    $('detail-target').innerHTML = Math.round(tr.targetSpeedKmh || 0) + '<small>km/h</small>';

    const delayEl = $('detail-delay');
    delayEl.innerHTML = fmtDelay(tr.delayMin) + '<small>min</small>';
    delayEl.className = 'm-val ' + (tr.delayMin > 4 ? 'late' : (tr.delayMin > 1 ? 'warn' : 'ok'));

    setText('detail-dir', tr.dir === 'down' ? '下行 →' : '上行 ←');
    const holdEl = $('detail-hold');
    holdEl.textContent = tr.manualHold ? '是' : '否';
    holdEl.className = 'm-val' + (tr.manualHold ? ' warn' : '');

    const aspKey = tr.aheadAspect || 'G';
    const asp = ASPECTS[aspKey] || ASPECTS.G;
    const dot = $('detail-signal-dot');
    dot.style.setProperty('--c', asp.color);
    setText('detail-signal-text', '前方信号 ' + asp.short + ' ' + asp.label);
    setText('detail-signal-short', '4-ASPECT · AUTO BLOCK');
    setText('detail-signal-desc', asp.desc + (tr.tsrLimited ? ' · 已受 TSR 限速约束' : ''));

    const seq = tr.dir === 'down' ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
    let ns = null;
    if (tr.state !== 'done' && tr.atStation == null) {
      try { ns = sim.getNextStop(tr); } catch (e) { ns = null; }
    }
    const plan = state.planData.plans[tr.key] || null;

    // Next-stop callout
    const nextEl = $('detail-next');
    if (tr.state === 'done') {
      nextEl.innerHTML = '<span><b>已到达终点</b> · 运行任务完成</span><span class="ns-right">' + R.formatTime(tr.finishT != null ? tr.finishT : sim.t) + '</span>';
    } else if (tr.atStation != null) {
      const st = STATIONS[tr.atStation];
      const track = tr.atStationType === 'siding' ? '侧线 ' + ((tr.atStationLane != null ? tr.atStationLane : 0) + 1) : '正线';
      const right = tr.manualHold ? '人工扣车 · 待放行' : (tr.inSiding && tr.aiWaitOvertake ? '侧线待避中' : '停站办理中');
      nextEl.innerHTML = '<span>当前停靠 <b>' + st.id + ' ' + st.name + '</b> · ' + track + '</span><span class="ns-right">' + right + '</span>';
    } else if (tr.sectionStop) {
      nextEl.innerHTML = '<span><b>区间临时停车</b> · K' + sim.absKm(tr.dir, tr.rp).toFixed(1) + '</span><span class="ns-right">' + (tr.sectionStop.arrived ? '临停计时中' : '正在实施制动') + '</span>';
    } else if (tr.manualHold) {
      nextEl.innerHTML = '<span><b>前往扣车站 ' + (tr.manualHoldStation != null ? stopName(tr.manualHoldStation) : '--') + '</b></span><span class="ns-right">到达后人工放行</span>';
    } else if (ns) {
      const st = STATIONS[ns.st];
      const pc = plan && plan.calls ? plan.calls[ns.st] : null;
      const planArr = pc && pc.arr != null ? R.formatTime(pc.arr) : '--';
      const lane = (() => {
        const sp = tr.stationPlans.get(ns.st);
        const l = sp ? sp.lane : (pc ? pc.track : 'main');
        return l === 'siding' ? '侧线待避' : '正线通过/停靠';
      })();
      nextEl.innerHTML = '<span>下一站 <b>' + st.id + ' ' + st.name + '</b> · ' + (ns.dist / 1000).toFixed(1) + ' km</span><span class="ns-right">图定 ' + planArr + ' · ' + lane + '</span>';
    } else {
      nextEl.innerHTML = '<span>前方无剩余停站</span><span class="ns-right">--</span>';
    }

    // Remaining stops table
    const order = new Map(seq.map((st, i) => [st, i]));
    const stopKeys = Array.from(tr.stops.keys()).map(Number).sort((a, b) => (order.get(a) || 0) - (order.get(b) || 0));
    const visible = tr.state === 'done'
      ? stopKeys
      : stopKeys.filter(st => !tr.completedStops.has(st) || tr.atStation === st);
    let sig = tr.id + '|' + tr.state + '|' + tr.atStation + '|' + (tr.manualHold ? 1 : 0) + '|' + (ns ? ns.st : '-') + '|' + (tr.inSiding ? 1 : 0) + '|';
    for (const st of visible) {
      const pc = plan && plan.calls ? plan.calls[st] : null;
      const ac = tr.calls ? tr.calls[st] : null;
      const sp = tr.stationPlans.get(st);
      sig += st + ':' + (pc ? (pc.arr || '') + ',' + (pc.dep || '') + ',' + (pc.track || '') : '')
        + ':' + (ac ? (ac.arr || '') + ',' + (ac.dep || '') + ',' + (ac.track || '') : '')
        + ':' + (sp ? sp.lane : '') + ';';
    }
    if (sig === state.stopsSig) return;
    state.stopsSig = sig;
    setText('stops-caption', '剩余 ' + visible.length + ' 站 · 图定/实绩');
    if (!visible.length) {
      $('stops-body').innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--dim);padding:9px 0">无剩余停站</td></tr>';
      return;
    }
    $('stops-body').innerHTML = visible.map(st => {
      const pc = plan && plan.calls ? plan.calls[st] : null;
      const ac = tr.calls ? tr.calls[st] : null;
      const sp = tr.stationPlans.get(st);
      const fmtCall = c => {
        if (!c) return '—';
        if (c.arr != null) return R.formatTime(c.arr) + '/' + (c.dep != null ? R.formatTime(c.dep) : '');
        return '过 ' + R.formatTime(c.pass != null ? c.pass : c.arr);
      };
      const trackSrc = (ac && ac.track) ? ac.track : (sp ? sp.lane : (pc ? pc.track : 'main'));
      const laneNo = (ac && ac.lane != null) ? ac.lane : (sp && sp.laneIndex != null ? sp.laneIndex : (pc && pc.lane != null ? pc.lane : 0));
      let status = '计划';
      let chip = '';
      let rowCls = '';
      const isTerminal = st === (tr.terminal != null ? tr.terminal : seq[seq.length - 1]);
      if (tr.state === 'done') {
        status = isTerminal ? '已到达' : '已完成';
        chip = 'done';
        rowCls = 'finished';
      } else if (tr.atStation === st) {
        status = tr.manualHold ? '扣车中' : (tr.inSiding && tr.aiWaitOvertake ? '待避中' : '停靠中');
        chip = tr.manualHold || tr.inSiding ? 'warn' : 'next';
        rowCls = 'current';
      } else if (tr.completedStops.has(st)) {
        status = '已发车'; chip = 'done';
      } else if (ns && ns.st === st) {
        status = (tr.manualHold && tr.manualHoldStation === st) ? '扣车目标' : (sp && sp.lane === 'siding' ? '侧线待避' : '下一站');
        chip = tr.manualHold || (sp && sp.lane === 'siding') ? 'warn' : 'next';
        rowCls = 'next';
      } else if (sp && sp.lane === 'siding') {
        status = '待避计划'; chip = 'siding';
      }
      const trackText = trackSrc === 'siding' ? '侧' + (Number(laneNo) + 1) : '正线';
      return '<tr class="' + rowCls + '">'
        + '<td class="st-name">' + STATIONS[st].id + ' ' + STATIONS[st].name + '</td>'
        + '<td>' + (pc ? fmtCall(pc) : '—') + '</td>'
        + '<td>' + (ac ? fmtCall(ac) : '—') + '</td>'
        + '<td><span class="st-chip' + (trackSrc === 'siding' ? ' siding' : '') + '">' + trackText + '</span></td>'
        + '<td><span class="st-chip ' + chip + '">' + status + '</span></td>'
        + '</tr>';
    }).join('');
  }

  function getHoldTarget() {
    const sim = state.sim;
    const active = sim.getActiveTrains();
    if (state.selectedId) {
      const sel = sim.getTrain(state.selectedId);
      if (sel && sel.dir === 'down' && sel.state !== 'done' && !sel.manualHold) return sel;
    }
    const sel = state.selectedId ? sim.getTrain(state.selectedId) : null;
    if (sel && sel.manualHold && sel.dir === 'down' && sel.state !== 'done') return sel;
    return active.find(tr => tr.dir === 'down' && tr.state !== 'done' && !tr.manualHold)
      || active.find(tr => tr.dir === 'down' && tr.state !== 'done') || null;
  }

  function updateManualUI() {
    const sim = state.sim;
    const manual = sim.dispatchMode === 'manual';
    $('manual-card').classList.toggle('manual-locked', !manual);
    $('mode-ai').classList.toggle('active', !manual);
    $('mode-manual').classList.toggle('active', manual);
    setText('mode-hint', manual
      ? '手动调度已启用：C/D 道岔由调度员控制，可对下行列车扣车与人工放行；AI 越行算法暂停介入。'
      : 'AI 实时评估前后车时距、正点权重与侧线空闲，自动安排慢车进入 C/D 待避并安全放行。');

    for (const stIdx of [2, 3]) {
      const stId = STATIONS[stIdx].id.toLowerCase();
      const cur = sim.manualSwitch[stIdx] || 'main';
      const stateEl = $('switch-state-' + stId);
      if (stateEl) stateEl.textContent = '当前：' + (cur === 'siding' ? '接入侧线待避' : '正线直通');
      document.querySelectorAll('.switch-btn[data-station="' + stIdx + '"]').forEach(btn => {
        btn.disabled = !manual;
        btn.classList.toggle('active', btn.dataset.value === cur);
      });
    }

    const target = getHoldTarget();
    const heldSelected = state.selectedId ? sim.getTrain(state.selectedId) : null;
    const held = (heldSelected && heldSelected.manualHold) ? heldSelected : sim.getActiveTrains().find(tr => tr.manualHold) || null;
    const ht = $('hold-target');
    if (target) {
      ht.innerHTML = '扣车对象：<b>' + escapeHtml(target.number) + '</b> · K' + sim.absKm(target.dir, target.rp).toFixed(1) + '<br><span>'
        + (target.manualHold ? '已处于扣车状态' : '手动扣车仅作用于下行列车') + '</span>';
    } else {
      ht.innerHTML = '扣车对象：<b>--</b><br><span>当前没有可扣车的下行列车</span>';
    }
    $('btn-hold').disabled = !manual || !target || !!target.manualHold;
    $('btn-release').disabled = !manual || !held;
    $('manual-hint').textContent = manual
      ? '点击 C/D 道岔按钮切换进路；扣车后列车将在前方越行站或当前站扣停，点击「放行」解除。'
      : '当前为 AI 自动调度，手动扳道与扣车控件已锁定。';
  }

  function updateFaultUI(active) {
    const sim = state.sim;
    const tsr = sim.faults.tsr.active;
    const delays = active.filter(tr => (tr.faultHoldRemaining || 0) > 0 || Array.from(tr.stops.values()).some(e => (e.extraHold || 0) > 0)).length;
    const sections = active.filter(tr => !!tr.sectionStop).length;
    const tags = [];
    if (tsr) tags.push('暴雨限速 K120–K165 · 80 km/h');
    if (delays > 0) tags.push('车站晚发 ×' + delays);
    if (sections > 0) tags.push('区间临停 ×' + sections);
    const fs = $('fault-status');
    const txt = $('fault-status-text');
    if (!tags.length) {
      fs.className = 'fault-status';
      txt.textContent = '无临时故障 · 全线正常运行';
    } else if (tsr && delays === 0 && sections === 0) {
      fs.className = 'fault-status rain';
      txt.textContent = tags.join(' · ');
    } else {
      fs.className = 'fault-status alert';
      txt.textContent = tags.join(' · ');
    }
    $('btn-rain').classList.toggle('active', tsr);
  }

  function renderLog() {
    const log = $('event-log');
    if (!state.events.length) {
      log.innerHTML = '<div class="log-empty">暂无调度事件</div>';
      return;
    }
    log.innerHTML = state.events.slice(0, 16).map(ev =>
      '<div class="log-item ' + escapeHtml(ev.level || 'info') + '">'
      + '<div class="log-time">' + R.formatTime(ev.t) + '</div>'
      + '<div class="log-msg">' + escapeHtml(ev.message) + '</div></div>'
    ).join('');
    $('log-count').textContent = state.events.length + ' EVENTS';
  }

  function handleEvent(ev) {
    state.events.unshift(ev);
    if (state.events.length > 40) state.events.length = 40;
    renderLog();
    updateFaultUI(state.sim ? state.sim.getActiveTrains() : []);
  }

  let toastTimer = null;
  function showToast(msg, tone) {
    const el = $('toast');
    el.textContent = msg;
    el.className = 'toast show ' + (tone || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'toast ' + (tone || ''); }, 2800);
  }

  /* =========================================================
     Selection & controls
     ========================================================= */
  function selectTrain(id) {
    const sim = state.sim;
    if (!sim) return;
    const tr = sim.getTrain(id);
    if (!tr) return;
    state.selectedId = id;
    state.stopsSig = '';
    state.detailId = null;
    updateHUD(true);
  }

  function clearSelection() {
    state.selectedId = null;
    state.stopsSig = '';
    state.detailId = null;
    updateHUD(true);
  }

  function setSpeed(n) {
    state.speed = n;
    state.paused = false;
    updateHUD(true);
  }

  function setMode(mode) {
    const sim = state.sim;
    const res = sim.setDispatchMode(mode);
    if (!res.ok) { showToast('模式切换失败', 'alert'); return; }
    showToast(mode === 'manual'
      ? '已切换至手动调度 · C/D 道岔与扣车放行由调度员控制'
      : '已切换至 AI 自动越行调度', mode === 'manual' ? 'warn' : '');
    updateHUD(true);
  }

  function bindEvents() {
    const topCanvas = $('top-canvas');
    const graphCanvas = $('graph-canvas');

    topCanvas.addEventListener('pointermove', e => {
      const rect = topCanvas.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      const hit = nearestTopHit(px, py);
      state.hoverTop = hit ? hit.id : null;
      topCanvas.style.cursor = hit ? 'pointer' : 'default';
      if (hit) {
        const tr = state.sim.getTrain(hit.id);
        if (tr) {
          const km = state.sim.absKm(tr.dir, tr.rp);
          showTooltip('top-tooltip', '<b>' + escapeHtml(tr.number) + ' · ' + TYPES[tr.type].name + '</b>'
            + '<span class="tt-sub">' + R.formatKm(km, 1) + ' · ' + Math.round(tr.speedKmh) + ' km/h · ' + fmtDelay(tr.delayMin) + ' min</span>'
            + '<span class="tt-sub">' + escapeHtml(tr.status || '') + ' · 点击锁定</span>', px, py, 'top-wrap');
        }
      } else hideTooltip('top-tooltip');
    });
    topCanvas.addEventListener('pointerleave', () => {
      state.hoverTop = null;
      topCanvas.style.cursor = 'default';
      hideTooltip('top-tooltip');
    });
    topCanvas.addEventListener('click', e => {
      const rect = topCanvas.getBoundingClientRect();
      const hit = nearestTopHit(e.clientX - rect.left, e.clientY - rect.top);
      if (hit) selectTrain(hit.id);
    });

    graphCanvas.addEventListener('pointermove', e => {
      const rect = graphCanvas.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      const hit = nearestGraphHit(px, py);
      state.hoverGraph = hit ? hit.id : null;
      graphCanvas.style.cursor = hit ? 'pointer' : 'default';
      if (hit) {
        const tr = state.sim.getTrain(hit.id);
        if (tr) {
          showTooltip('graph-tooltip', '<b>' + escapeHtml(tr.number) + ' · ' + TYPES[tr.type].name + '</b>'
            + '<span class="tt-sub">' + dirLabel(tr.dir) + ' · ' + R.formatKm(state.sim.absKm(tr.dir, tr.rp), 1) + ' · ' + Math.round(tr.speedKmh) + ' km/h</span>'
            + '<span class="tt-sub">' + escapeHtml(tr.status || '') + ' · 点击锁定运行线</span>', px, py, 'graph-wrap');
        }
      } else hideTooltip('graph-tooltip');
    });
    graphCanvas.addEventListener('pointerleave', () => {
      state.hoverGraph = null;
      graphCanvas.style.cursor = 'default';
      hideTooltip('graph-tooltip');
    });
    graphCanvas.addEventListener('click', e => {
      const rect = graphCanvas.getBoundingClientRect();
      const hit = nearestGraphHit(e.clientX - rect.left, e.clientY - rect.top);
      if (hit) selectTrain(hit.id);
    });

    $('roster').addEventListener('click', e => {
      const btn = e.target.closest('.roster-pill');
      if (btn && btn.dataset.id) selectTrain(btn.dataset.id);
    });
    $('btn-clear-selection').addEventListener('click', clearSelection);

    document.querySelectorAll('.speed-btn[data-speed]').forEach(btn => {
      btn.addEventListener('click', () => setSpeed(Number(btn.dataset.speed)));
    });
    $('btn-pause').addEventListener('click', () => {
      state.paused = !state.paused;
      updateHUD(true);
    });
    window.addEventListener('keydown', e => {
      if (e.code === 'Space' && !e.repeat) {
        const tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
        state.paused = !state.paused;
        updateHUD(true);
      } else if (e.key === 'Escape') {
        clearSelection();
      }
    });

    $('mode-ai').addEventListener('click', () => setMode('ai'));
    $('mode-manual').addEventListener('click', () => setMode('manual'));

    document.querySelectorAll('.switch-btn[data-station]').forEach(btn => {
      btn.addEventListener('click', () => {
        const sim = state.sim;
        const stIdx = Number(btn.dataset.station);
        const value = btn.dataset.value;
        const res = sim.setStationSwitch(stIdx, value);
        if (!res.ok) {
          showToast(res.reason || '无法切换道岔', 'warn');
          updateHUD(true);
          return;
        }
        showToast(STATIONS[stIdx].id + ' ' + STATIONS[stIdx].name + ' 道岔已切换为「' + (value === 'siding' ? '接入侧线待避' : '正线直通') + '」', value === 'siding' ? 'warn' : '');
        updateHUD(true);
      });
    });

    $('btn-hold').addEventListener('click', () => {
      const sim = state.sim;
      const target = getHoldTarget();
      if (!target) { showToast('当前没有可扣车的下行列车', 'warn'); return; }
      const res = sim.setManualHold(target.id, true);
      if (!res.ok) { showToast(res.reason || '扣车失败', 'warn'); return; }
      showToast('已扣车 ' + target.number + ' · 将在 ' + res.targetName + ' 站扣停', 'warn');
      updateHUD(true);
    });
    $('btn-release').addEventListener('click', () => {
      const sim = state.sim;
      const sel = state.selectedId ? sim.getTrain(state.selectedId) : null;
      const held = (sel && sel.manualHold) ? sel : sim.getActiveTrains().find(tr => tr.manualHold);
      if (!held) { showToast('没有处于扣车状态的列车', 'warn'); return; }
      const res = sim.setManualHold(held.id, false);
      if (!res.ok) { showToast(res.reason || '放行失败', 'warn'); return; }
      showToast('已放行 ' + held.number + ' · 恢复运行', '');
      updateHUD(true);
    });

    $('btn-rain').addEventListener('click', () => {
      const sim = state.sim;
      if (sim.faults.tsr.active) { showToast('区间暴雨限速已生效 · K120–K165 / 80 km/h', 'warn'); return; }
      sim.injectRain();
      showToast('已注入区间暴雨限速 · K120–K165 限速 80 km/h', 'alert');
      updateHUD(true);
    });
    $('btn-delay').addEventListener('click', () => {
      const sim = state.sim;
      const target = sim.pickDelayTarget();
      if (!target) { showToast('当前没有可注入车站晚发的慢车', 'warn'); return; }
      const res = sim.injectStationDelay(target.tr.id, 240);
      if (!res.ok) { showToast(res.reason || '注入失败', 'alert'); return; }
      showToast(res.train + ' 在 ' + res.station + ' 站临时晚发 4 分钟' + (res.fallback ? '（自动改派）' : ''), 'alert');
      updateHUD(true);
    });
    $('btn-section').addEventListener('click', () => {
      const sim = state.sim;
      const res = sim.injectSectionStop(null, 90);
      if (!res.ok) { showToast(res.reason || '当前没有可在区间临停的慢车', 'warn'); return; }
      showToast(res.train + ' 区间故障临停 90 秒 · 预计停于 K' + res.km.toFixed(1), 'alert');
      updateHUD(true);
    });
    $('btn-clear-fault').addEventListener('click', () => {
      const sim = state.sim;
      sim.clearFaults();
      showToast('已清除临时限速与故障扣停 · 恢复正常运行', '');
      updateHUD(true);
    });
  }

  /* =========================================================
     Shared canvas helpers
     ========================================================= */
  function prepCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h, rect };
  }

  function showTooltip(id, html, px, py, wrapId) {
    const tt = $(id), wrap = $(wrapId);
    tt.innerHTML = html;
    tt.style.display = 'block';
    const tw = tt.offsetWidth, th = tt.offsetHeight;
    const ww = wrap.clientWidth, wh = wrap.clientHeight;
    let x = px + 14, y = py - th - 10;
    if (x + tw > ww - 6) x = px - tw - 14;
    if (x < 6) x = 6;
    if (y < 6) y = py + 16;
    if (y + th > wh - 6) y = wh - th - 6;
    tt.style.left = x + 'px';
    tt.style.top = y + 'px';
  }
  function hideTooltip(id) { $(id).style.display = 'none'; }

  function nearestTopHit(px, py) {
    let best = null, bd = Infinity;
    for (const h of state.topHits) {
      const d = Math.hypot(px - h.x, py - h.y);
      if (d <= h.r && d < bd) { bd = d; best = h; }
    }
    return best;
  }
  function nearestGraphHit(px, py) {
    let best = null, bd = Infinity;
    for (const h of state.graphHits) {
      const d = Math.hypot(px - h.x, py - h.y);
      if (d <= (h.r || 10) + 5 && d < bd) { bd = d; best = h; }
    }
    if (best) return best;
    let bestD2 = 64;
    for (const p of state.graphPaths) {
      for (const pt of p.pts) {
        const d2 = (px - pt.x) * (px - pt.x) + (py - pt.y) * (py - pt.y);
        if (d2 < bestD2) { bestD2 = d2; best = { id: p.id }; }
      }
    }
    return best;
  }

  /* =========================================================
     Top canvas — station yard topology & 4-aspect block sandbox
     ========================================================= */
  function drawTop(now) {
    const sim = state.sim;
    const canvas = $('top-canvas');
    const { ctx, w, h } = prepCanvas(canvas);
    if (w < 40 || h < 40) return;

    const ml = 64, mr = 38, topPad = 30, botPad = 24;
    const left = ml, right = w - mr, pw = right - left;
    const contentTop = topPad + 9, contentBot = h - botPad - 5;
    const usable = Math.max(120, contentBot - contentTop);
    const upY = Math.round(contentTop + usable * 0.27);
    const downY = Math.round(contentTop + usable * 0.66);
    const cy = Math.round((upY + downY) / 2);
    const xC = km => left + (km / 300) * pw;
    const blkW = pw / BLOCK_COUNT;
    const colorOfAspect = a => (ASPECTS[a] || ASPECTS.G).color;

    // Background
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a1a2d');
    bg.addColorStop(0.55, '#071524');
    bg.addColorStop(1, '#050f1b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle kilometre vertical grid
    ctx.save();
    ctx.lineWidth = 1;
    for (let km = 0; km <= 300; km += 20) {
      const x = xC(km);
      ctx.strokeStyle = 'rgba(86,134,176,.075)';
      ctx.beginPath(); ctx.moveTo(x, topPad); ctx.lineTo(x, h - botPad); ctx.stroke();
    }
    ctx.restore();

    // Rainstorm TSR zone under tracks
    const tsr = sim.faults.tsr;
    let rainRect = null;
    if (tsr.active) {
      const x1 = xC(tsr.startKm), x2 = xC(tsr.endKm);
      const y0 = topPad + 4, y1 = h - botPad - 4;
      rainRect = { x1, x2, y0, y1 };
      const rg = ctx.createLinearGradient(x1, 0, x2, 0);
      rg.addColorStop(0, 'rgba(52,132,224,.04)');
      rg.addColorStop(0.5, 'rgba(58,146,238,.17)');
      rg.addColorStop(1, 'rgba(52,132,224,.04)');
      ctx.fillStyle = rg;
      ctx.fillRect(x1, y0, x2 - x1, y1 - y0);
      ctx.strokeStyle = 'rgba(104,190,255,.55)';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(x1, y0); ctx.lineTo(x1, y1); ctx.moveTo(x2, y0); ctx.lineTo(x2, y1); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Block boundary ticks and block indices (01..28)
    ctx.save();
    ctx.font = '500 8px ' + MONO;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= BLOCK_COUNT; i++) {
      const bx = left + i * blkW;
      ctx.strokeStyle = i === 0 || i === BLOCK_COUNT ? 'rgba(100,155,200,.34)' : 'rgba(82,130,174,.15)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx, topPad + 16);
      ctx.lineTo(bx, downY + 44);
      ctx.stroke();
      if (i < BLOCK_COUNT) {
        ctx.fillStyle = 'rgba(128,168,202,.48)';
        ctx.fillText(String(i + 1).padStart(2, '0'), bx + blkW / 2, 14);
      }
    }
    ctx.restore();

    // Station guide lines
    for (const st of STATIONS) {
      const x = xC(st.km);
      ctx.save();
      ctx.strokeStyle = 'rgba(86,164,214,.16)';
      ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(x, topPad + 13); ctx.lineTo(x, h - botPad); ctx.stroke();
      ctx.restore();
    }

    // Block occupancy tint behind tracks
    for (const dir of ['up', 'down']) {
      const y = dir === 'up' ? upY : downY;
      for (let i = 0; i < BLOCK_COUNT; i++) {
        if (!sim.blockOcc[dir] || !sim.blockOcc[dir][i]) continue;
        const bx = left + i * blkW;
        ctx.fillStyle = 'rgba(255,78,96,.075)';
        ctx.fillRect(bx + 1, y - 13, blkW - 2, 26);
      }
    }

    // Main line tracks (ballast + sleepers + rails)
    function drawMainTrack(y) {
      ctx.save();
      ctx.lineCap = 'butt';
      ctx.strokeStyle = '#0a1a2b';
      ctx.lineWidth = 13;
      ctx.beginPath(); ctx.moveTo(left - 10, y); ctx.lineTo(right + 10, y); ctx.stroke();
      ctx.strokeStyle = 'rgba(90,132,168,.26)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = left - 6; x <= right + 6; x += 9) { ctx.moveTo(x, y - 4.6); ctx.lineTo(x, y + 4.6); }
      ctx.stroke();
      for (const off of [-2.6, 2.6]) {
        ctx.strokeStyle = '#7399b8';
        ctx.lineWidth = 1.15;
        ctx.beginPath(); ctx.moveTo(left - 10, y + off); ctx.lineTo(right + 10, y + off); ctx.stroke();
        ctx.strokeStyle = 'rgba(215,242,255,.36)';
        ctx.lineWidth = 0.5;
        ctx.beginPath(); ctx.moveTo(left - 10, y + off - 0.7); ctx.lineTo(right + 10, y + off - 0.7); ctx.stroke();
      }
      ctx.restore();
    }
    drawMainTrack(upY);
    drawMainTrack(downY);

    // Direction labels at far left / right
    ctx.save();
    ctx.font = '600 8.5px ' + MONO;
    ctx.fillStyle = 'rgba(133,172,204,.72)';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('上行 UP  ←', 8, upY - 12);
    ctx.fillText('下行 DOWN →', 8, downY + 12);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(133,172,204,.5)';
    ctx.fillText('F 临海', right + 34, upY + 12);
    ctx.restore();

    // Sidings at C / D (both directions, both tracks)
    function drawSiding(dir, stIdx, lane) {
      const st = STATIONS[stIdx];
      const x = xC(st.km);
      const half = 46;
      const mainY = dir === 'up' ? upY : downY;
      const y = dir === 'down' ? downY + 24 + lane * 17 : upY - 24 - lane * 17;
      ctx.save();
      // ballast + curved throat
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const path = () => {
        ctx.beginPath();
        ctx.moveTo(x - half, mainY);
        ctx.quadraticCurveTo(x - half + 11, y, x - 24, y);
        ctx.lineTo(x + 24, y);
        ctx.quadraticCurveTo(x + half - 11, y, x + half, mainY);
      };
      path();
      ctx.strokeStyle = '#0a1a2b'; ctx.lineWidth = 7; ctx.stroke();
      path();
      ctx.strokeStyle = '#5f86a6'; ctx.lineWidth = 2; ctx.stroke();
      path();
      ctx.strokeStyle = 'rgba(215,242,255,.3)'; ctx.lineWidth = 0.55; ctx.stroke();
      // switch frog dots at throat
      ctx.fillStyle = '#9dc4df';
      ctx.beginPath(); ctx.arc(x - half, mainY, 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + half, mainY, 1.7, 0, Math.PI * 2); ctx.fill();
      // highlight manual route on the down track
      const isSwitchStation = (stIdx === 2 || stIdx === 3);
      if (dir === 'down' && isSwitchStation && sim.dispatchMode === 'manual') {
        const sw = sim.manualSwitch[stIdx] || 'main';
        ctx.save();
        if (sw === 'siding' && lane === 0) {
          path();
          ctx.strokeStyle = 'rgba(255,187,77,.88)';
          ctx.lineWidth = 2.2;
          ctx.shadowColor = 'rgba(255,187,77,.75)';
          ctx.shadowBlur = 8;
          ctx.stroke();
        } else if (sw === 'main' && lane === 0) {
          ctx.beginPath(); ctx.moveTo(x - half - 6, mainY); ctx.lineTo(x + half + 6, mainY);
          ctx.strokeStyle = 'rgba(76,215,255,.9)';
          ctx.lineWidth = 2.3;
          ctx.shadowColor = 'rgba(76,215,255,.75)';
          ctx.shadowBlur = 8;
          ctx.stroke();
        }
        ctx.restore();
      }
      // lane tag
      ctx.font = '500 7px ' + MONO;
      ctx.fillStyle = 'rgba(133,172,204,.65)';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('S' + (lane + 1), x + half + 4, y + 0.5);
      ctx.restore();
    }
    for (const dir of ['up', 'down']) {
      for (const stIdx of [2, 3]) {
        const count = STATIONS[stIdx].sidings;
        for (let lane = 0; lane < count; lane++) drawSiding(dir, stIdx, lane);
      }
    }

    // Station platform canopies, names & lane occupancy bars
    for (let i = 0; i < STATIONS.length; i++) {
      const st = STATIONS[i];
      const x = xC(st.km);
      // platform canopy
      ctx.save();
      rr(ctx, x - 43, upY + 17, 86, downY - upY - 34, 7);
      const pg = ctx.createLinearGradient(0, upY + 17, 0, downY - 17);
      pg.addColorStop(0, 'rgba(23,53,83,.72)');
      pg.addColorStop(0.5, 'rgba(14,35,59,.78)');
      pg.addColorStop(1, 'rgba(20,47,74,.68)');
      ctx.fillStyle = pg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(88,146,192,.38)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // canopy roof hatching along top/bottom edges
      ctx.strokeStyle = 'rgba(120,180,224,.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let k = -36; k <= 36; k += 8) {
        ctx.moveTo(x + k, upY + 19); ctx.lineTo(x + k - 3, upY + 23);
        ctx.moveTo(x + k, downY - 19); ctx.lineTo(x + k - 3, downY - 23);
      }
      ctx.stroke();
      // station name + km + kind
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '600 11.5px ' + DISPLAY;
      ctx.fillStyle = '#ebf8ff';
      ctx.fillText(st.id + ' ' + st.name, x, cy - 3);
      ctx.font = '500 8px ' + MONO;
      ctx.fillStyle = 'rgba(135,178,214,.86)';
      ctx.fillText('K' + st.km + ' · ' + st.kind, x, cy + 9);
      // lane occupancy bars (green/amber bars show platform track occupation)
      function laneBars(dir, y) {
        const lanes = sim.getStationLaneState(i, dir);
        const items = [{ occupied: lanes.main.occupied, train: lanes.main.train }];
        for (const s of lanes.sidings) items.push({ occupied: s.occupied, train: s.train });
        const slotW = 15, gap = 3;
        const totalW = items.length * slotW + (items.length - 1) * gap;
        let startX = x - totalW / 2;
        ctx.save();
        ctx.font = '600 7px ' + MONO;
        ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(124,162,194,.66)';
        ctx.fillText(dir === 'up' ? '↑' : '↓', startX - 4, y + 1.5);
        for (const it of items) {
          rr(ctx, startX, y - 2, slotW, 4.2, 2);
          ctx.fillStyle = it.occupied ? hexA(TYPES[it.train.type].color, .95) : 'rgba(88,128,164,.26)';
          ctx.fill();
          if (it.occupied) {
            ctx.strokeStyle = hexA(TYPES[it.train.type].color, .95);
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
          startX += slotW + gap;
        }
        ctx.restore();
      }
      laneBars('up', cy - 24);
      laneBars('down', cy + 22);
      // km tick on bottom ruler
      ctx.font = '500 7.5px ' + MONO;
      ctx.fillStyle = 'rgba(122,158,190,.72)';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('K' + st.km, x, h - 11);
      ctx.restore();
    }

    // Bottom km ruler ticks every 20 km
    ctx.save();
    ctx.strokeStyle = 'rgba(110,150,186,.28)';
    ctx.lineWidth = 1;
    for (let km = 0; km <= 300; km += 20) {
      const x = xC(km);
      ctx.beginPath(); ctx.moveTo(x, h - botPad); ctx.lineTo(x, h - botPad + 3); ctx.stroke();
      if (STATIONS.every(s => s.km !== km)) {
        ctx.font = '500 7px ' + MONO;
        ctx.fillStyle = 'rgba(108,142,174,.55)';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('K' + km, x, h - 11);
      }
    }
    ctx.strokeStyle = 'rgba(92,140,180,.32)';
    ctx.beginPath(); ctx.moveTo(left, h - botPad); ctx.lineTo(right, h - botPad); ctx.stroke();
    ctx.restore();

    // 4-aspect automatic block signals: one lamp per block start (28 × 2)
    for (const dir of ['up', 'down']) {
      const aspectArr = sim.aspects[dir];
      const y = dir === 'up' ? upY + 11 : downY - 11;
      for (let i = 0; i < BLOCK_COUNT; i++) {
        const bx = left + i * blkW;
        const aspect = aspectArr[i] || 'G';
        const col = colorOfAspect(aspect);
        ctx.save();
        // mast tick toward the main track
        ctx.strokeStyle = 'rgba(120,155,186,.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (dir === 'up') { ctx.moveTo(bx, y - 4); ctx.lineTo(bx, y - 6.5); }
        else { ctx.moveTo(bx, y + 4); ctx.lineTo(bx, y + 6.5); }
        ctx.stroke();
        // housing
        ctx.beginPath(); ctx.arc(bx, y, 4.3, 0, Math.PI * 2);
        ctx.fillStyle = '#04101c';
        ctx.fill();
        ctx.strokeStyle = hexA(col, .9);
        ctx.lineWidth = 0.9;
        ctx.stroke();
        // lit lamp
        ctx.beginPath(); ctx.arc(bx, y, 2.45, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 9;
        ctx.fill();
        ctx.restore();
      }
    }

    // Rain streaks overlay inside TSR zone
    if (rainRect) {
      const { x1, x2, y0, y1 } = rainRect;
      const rw = x2 - x1, rh = y1 - y0;
      ctx.save();
      ctx.beginPath(); ctx.rect(x1 + 1, y0 + 1, rw - 2, rh - 2); ctx.clip();
      const tt = now * 0.001;
      const frac = n => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };
      for (let i = 0; i < 78; i++) {
        const baseX = x1 + frac(i + 1) * rw;
        const speed = 150 + frac(i + 11) * 95;
        const y = y0 + ((tt * speed + frac(i + 21) * rh) % (rh + 20)) - 10;
        const len = 11 + frac(i + 31) * 13;
        ctx.strokeStyle = 'rgba(158,215,255,' + (0.12 + frac(i + 41) * 0.18).toFixed(3) + ')';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(baseX, y);
        ctx.lineTo(baseX - 4.5, y + len);
        ctx.stroke();
      }
      ctx.restore();
      // TSR warning sign pill
      const sx = (x1 + x2) / 2;
      const label = 'TSR 80 · 暴雨限速 K' + tsr.startKm + '–K' + tsr.endKm;
      ctx.save();
      ctx.font = '600 9px ' + MONO;
      const tw = ctx.measureText(label).width + 26;
      rr(ctx, sx - tw / 2, 24, tw, 19, 5);
      ctx.fillStyle = 'rgba(9,37,66,.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(104,190,255,.85)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // warning triangle
      ctx.beginPath();
      ctx.moveTo(sx - tw / 2 + 8, 39);
      ctx.lineTo(sx - tw / 2 + 13, 29);
      ctx.lineTo(sx - tw / 2 + 18, 39);
      ctx.closePath();
      ctx.fillStyle = '#ffcf5a';
      ctx.fill();
      ctx.fillStyle = '#1a1302';
      ctx.font = '700 7px ' + MONO;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('!', sx - tw / 2 + 13, 35.5);
      ctx.fillStyle = '#c8ebff';
      ctx.font = '600 9px ' + MONO;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(label, sx - tw / 2 + 22, 34);
      ctx.restore();
    }

    // Trains (non-selected first, selected on top)
    const trains = sim.getActiveTrains().slice().sort((a, b) => {
      const sa = a.id === state.selectedId ? 1 : 0;
      const sb = b.id === state.selectedId ? 1 : 0;
      return sa - sb;
    });
    const hits = [];
    for (const tr of trains) {
      const km = tr.dir === 'down' ? tr.rp / 1000 : 300 - tr.rp / 1000;
      const x = clamp(xC(km), left - 2, right + 2);
      let y = tr.dir === 'down' ? downY : upY;
      if (tr.inSiding && !tr.departingFromSiding && tr.sidingStation != null) {
        const lane = tr.sidingLane != null ? tr.sidingLane : 0;
        y = tr.dir === 'down' ? downY + 24 + lane * 17 : upY - 24 - lane * 17;
      }
      const selected = tr.id === state.selectedId;
      const hovered = tr.id === state.hoverTop;
      drawTrainTop(ctx, tr, x, y, { selected, hovered, w, h, topPad, botPad, left, right, now });
      const radius = tr.type === 'H' ? 32 : 27;
      hits.push({ id: tr.id, x, y, r: radius });
    }
    state.topHits = hits;
  }

  function drawTrainTop(ctx, tr, x, y, opt) {
    const type = TYPES[tr.type];
    const color = type.color;
    const dir = tr.dir;
    const selected = opt.selected, hovered = opt.hovered;
    const bw = tr.type === 'G' ? 44 : (tr.type === 'D' ? 40 : 58);
    const bh = tr.type === 'H' ? 13 : 11;

    // locator vertical line for selected
    if (selected) {
      ctx.save();
      const lg = ctx.createLinearGradient(0, opt.topPad, 0, opt.botPad + (opt.h - opt.botPad));
      lg.addColorStop(0, 'rgba(76,215,255,.05)');
      lg.addColorStop(0.5, 'rgba(76,215,255,.4)');
      lg.addColorStop(1, 'rgba(76,215,255,.08)');
      ctx.strokeStyle = lg;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(x, 22); ctx.lineTo(x, opt.h - 24); ctx.stroke();
      ctx.restore();
    }

    // Highlight frame
    if (selected || hovered) {
      ctx.save();
      rr(ctx, x - bw / 2 - 5, y - bh / 2 - 5, bw + 10, bh + 10, 7);
      ctx.strokeStyle = selected ? '#c7f4ff' : 'rgba(255,255,255,.7)';
      ctx.lineWidth = selected ? 1.5 : 1;
      if (selected) {
        ctx.setLineDash([4, 3]);
        ctx.lineDashOffset = -((opt.now || 0) / 70) % 14;
        ctx.shadowColor = 'rgba(76,215,255,.85)';
        ctx.shadowBlur = 13;
      }
      ctx.stroke();
      ctx.restore();
    }

    // Side-view train body, drawn pointing right then mirrored for up direction
    ctx.save();
    ctx.translate(x, y);
    if (dir === 'up') ctx.scale(-1, 1);

    if (tr.type === 'H') {
      // Freight: heavy loco at right + three container wagons trailing left
      // underframe
      ctx.fillStyle = '#262a2f';
      rr(ctx, -bw / 2, 0, bw, 4.6, 1.5); ctx.fill();
      // wagons
      const wagonW = 13.2, gap = 2.4;
      const wagonsStart = -bw / 2;
      for (let k = 0; k < 3; k++) {
        const wx = wagonsStart + k * (wagonW + gap);
        rr(ctx, wx, -5.5, wagonW, 9.2, 1.4);
        const wg = ctx.createLinearGradient(0, -5.5, 0, 4);
        wg.addColorStop(0, '#ffc266');
        wg.addColorStop(0.5, '#d88f2f');
        wg.addColorStop(1, '#7d4b14');
        ctx.fillStyle = wg;
        ctx.fill();
        ctx.strokeStyle = 'rgba(52,30,7,.8)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
        // container ribs
        ctx.strokeStyle = 'rgba(86,48,10,.5)';
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        for (let r = 2; r < wagonW; r += 2.6) { ctx.moveTo(wx + r, -4.6); ctx.lineTo(wx + r, 2.8); }
        ctx.stroke();
        // connectors
        ctx.strokeStyle = '#b8c9d7';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(wx + wagonW, 0.4); ctx.lineTo(wx + wagonW + gap, 0.4); ctx.stroke();
      }
      // locomotive (right/nose end)
      const lx = bw / 2 - 18;
      ctx.beginPath();
      ctx.moveTo(lx, -6.4);
      ctx.lineTo(bw / 2 - 6, -6.4);
      ctx.quadraticCurveTo(bw / 2 + 2, -5.4, bw / 2 + 4, -0.6);
      ctx.lineTo(bw / 2 + 4, 4.4);
      ctx.lineTo(lx, 4.4);
      ctx.closePath();
      const lg = ctx.createLinearGradient(0, -6.4, 0, 4.4);
      lg.addColorStop(0, '#ffe0a3');
      lg.addColorStop(0.4, '#f0a53a');
      lg.addColorStop(1, '#8f5213');
      ctx.fillStyle = lg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(64,36,8,.85)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      // cab window
      rr(ctx, bw / 2 - 8, -4.6, 5.2, 3.3, 1);
      ctx.fillStyle = 'rgba(11,30,49,.88)';
      ctx.fill();
      // headlight
      ctx.beginPath(); ctx.arc(bw / 2 + 2.4, 1.4, 1.35, 0, Math.PI * 2);
      ctx.fillStyle = '#fff3c7';
      ctx.shadowColor = '#ffe8a8'; ctx.shadowBlur = 6; ctx.fill(); ctx.shadowBlur = 0;
      // wheels/bogies
      ctx.fillStyle = '#0a0e13';
      for (const wx of [-bw / 2 + 4, -bw / 2 + 23, -bw / 2 + 36, lx + 4, bw / 2 - 5]) {
        ctx.beginPath(); ctx.arc(wx, 5.2, 1.9, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      // Passenger EMU: streamlined silver/blue body with colored stripe & windows
      ctx.beginPath();
      ctx.moveTo(-bw / 2, -bh / 2 + 3.2);
      ctx.quadraticCurveTo(-bw / 2, -bh / 2, -bw / 2 + 4, -bh / 2);
      ctx.lineTo(bw / 2 - 12, -bh / 2);
      ctx.quadraticCurveTo(bw / 2 + 2, -bh / 2 + 0.6, bw / 2 + 5, 0.2);
      ctx.quadraticCurveTo(bw / 2 + 2, bh / 2 - 0.8, bw / 2 - 12, bh / 2);
      ctx.lineTo(-bw / 2 + 4, bh / 2);
      ctx.quadraticCurveTo(-bw / 2, bh / 2, -bw / 2, bh / 2 - 3.2);
      ctx.closePath();
      const bg = ctx.createLinearGradient(0, -bh / 2, 0, bh / 2);
      if (tr.type === 'G') {
        bg.addColorStop(0, '#f7fcff');
        bg.addColorStop(0.45, '#dce8f2');
        bg.addColorStop(1, '#8da2b6');
      } else {
        bg.addColorStop(0, '#f2fcff');
        bg.addColorStop(0.42, '#9fe0ff');
        bg.addColorStop(1, '#2e86c5');
      }
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = tr.type === 'G' ? 'rgba(255,108,124,.8)' : 'rgba(18,86,140,.85)';
      ctx.lineWidth = 0.85;
      ctx.stroke();
      // colored waist stripe
      ctx.fillStyle = tr.type === 'G' ? '#ff4d63' : '#0d5c9e';
      rr(ctx, -bw / 2 + 2.5, 0.7, bw - 10.5, 2.2, 1.1); ctx.fill();
      // window band
      rr(ctx, -bw / 2 + 8, -bh / 2 + 2.1, bw - 19, 4, 1.2);
      ctx.fillStyle = 'rgba(7,24,42,.86)';
      ctx.fill();
      // window separators / glass glints
      ctx.fillStyle = tr.type === 'G' ? 'rgba(140,224,255,.62)' : 'rgba(185,240,255,.68)';
      for (let wx = -bw / 2 + 10; wx < bw / 2 - 14; wx += 5.4) {
        rr(ctx, wx, -bh / 2 + 2.6, 3.1, 3, 0.7);
        ctx.fill();
      }
      // cab windscreen near nose
      ctx.beginPath();
      ctx.moveTo(bw / 2 - 11, -bh / 2 + 1.6);
      ctx.quadraticCurveTo(bw / 2 + 1, -bh / 2 + 2, bw / 2 + 2.4, -0.8);
      ctx.lineTo(bw / 2 - 4.2, -0.8);
      ctx.closePath();
      ctx.fillStyle = 'rgba(8,29,50,.9)';
      ctx.fill();
      // headlight & tail red light
      ctx.beginPath(); ctx.arc(bw / 2 + 2.6, 2.1, 1.2, 0, Math.PI * 2);
      ctx.fillStyle = '#fff4cf'; ctx.shadowColor = '#ffeba8'; ctx.shadowBlur = 5; ctx.fill(); ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(-bw / 2 + 1.8, -1.8, 0.9, 0, Math.PI * 2);
      ctx.fillStyle = '#ff5c6c'; ctx.fill();
    }
    ctx.restore();

    // Label pill
    const late = tr.delayMin > 1;
    const text = tr.number + (late ? ' +' + tr.delayMin.toFixed(1) : '') + (tr.manualHold ? ' 扣' : '');
    ctx.save();
    ctx.font = (selected ? '600 9.5px ' : '600 8px ') + MONO;
    const tw = Math.ceil(ctx.measureText(text).width) + (selected ? 14 : 10);
    const th = selected ? 16 : 13;
    const lx = clamp(x - tw / 2, 4, opt.w - tw - 4);
    const ly = clamp(y - bh / 2 - th - 6, 22, opt.h - 28);
    rr(ctx, lx, ly, tw, th, 4.5);
    ctx.fillStyle = selected ? '#dff8ff' : 'rgba(5,15,28,.92)';
    ctx.fill();
    ctx.strokeStyle = selected ? '#8feaff' : hexA(color, hovered ? 0.95 : 0.62);
    ctx.lineWidth = selected ? 1.2 : 0.9;
    if (selected) { ctx.shadowColor = 'rgba(76,215,255,.55)'; ctx.shadowBlur = 9; }
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = selected ? '#042033' : (late ? '#ffd68f' : '#d9edfc');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, lx + tw / 2, ly + th / 2 + 0.5);
    ctx.restore();
  }

  /* =========================================================
     Bottom canvas — Time–Distance Graph
     ========================================================= */
  function drawGraph(now) {
    const sim = state.sim;
    const canvas = $('graph-canvas');
    const { ctx, w, h } = prepCanvas(canvas);
    if (w < 60 || h < 60) return;

    const ml = 80, mr = 18, mt = 28, mb = 24;
    const pw = w - ml - mr, ph = h - mt - mb;
    const tNow = sim.t;
    const t0 = tNow - 480;      // past 8 minutes
    const t1 = tNow + 3120;     // future 52 minutes (60-minute rolling window)
    const xT = t => ml + ((t - t0) / (t1 - t0)) * pw;
    const yKm = km => mt + ph - (clamp(km, 0, 300) / 300) * ph;

    // Background
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#081627');
    bg.addColorStop(1, '#050f1c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Station horizontal lines & alternating faint bands
    for (let i = 0; i < STATIONS.length - 1; i++) {
      const yTop = yKm(STATIONS[i + 1].km), yBot = yKm(STATIONS[i].km);
      if (i % 2 === 0) {
        ctx.fillStyle = 'rgba(74,126,170,.032)';
        ctx.fillRect(ml, yTop, pw, yBot - yTop);
      }
    }
    for (const st of STATIONS) {
      const y = yKm(st.km);
      ctx.strokeStyle = 'rgba(101,151,194,.22)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(ml, y); ctx.lineTo(ml + pw, y); ctx.stroke();
      // station badge at left margin
      ctx.fillStyle = 'rgba(76,215,255,.85)';
      ctx.beginPath(); ctx.arc(ml - 5, y, 2, 0, Math.PI * 2); ctx.fill();
    }

    // Time grid (10-min minor, hourly major)
    const epoch0 = BASE_TIME + t0, epoch1 = BASE_TIME + t1;
    let tick = Math.ceil(epoch0 / 600) * 600;
    while (tick <= epoch1) {
      const local = tick - BASE_TIME;
      const x = xT(local);
      const isHour = ((tick % 3600) + 3600) % 3600 === 0;
      ctx.strokeStyle = isHour ? 'rgba(150,196,232,.26)' : 'rgba(88,134,172,.12)';
      ctx.lineWidth = isHour ? 1.2 : 1;
      ctx.beginPath(); ctx.moveTo(x, mt); ctx.lineTo(x, mt + ph); ctx.stroke();
      if (x >= ml - 2 && x <= ml + pw + 2) {
        ctx.font = (isHour ? '600 9px ' : '500 8.5px ') + MONO;
        ctx.fillStyle = isHour ? '#b9d8f2' : '#6c8aa7';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(R.formatTime(local), x, isHour ? 12 : 13);
      }
      tick += 600;
    }

    // Plot border
    ctx.strokeStyle = 'rgba(94,146,190,.42)';
    ctx.lineWidth = 1;
    ctx.strokeRect(ml + 0.5, mt + 0.5, pw - 1, ph - 1);

    // Station labels on left margin
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    for (const st of STATIONS) {
      const y = yKm(st.km);
      ctx.font = '700 11px ' + MONO;
      ctx.fillStyle = '#dff4ff';
      ctx.fillText(st.id, 9, y - 4);
      ctx.font = '600 9.5px ' + BODY;
      ctx.fillStyle = '#c5dff3';
      ctx.fillText(st.name, 22, y - 4);
      ctx.font = '500 7.5px ' + MONO;
      ctx.fillStyle = 'rgba(112,148,180,.82)';
      const tag = st.sidings > 0 ? ('K' + st.km + ' · 越行/待避') : ('K' + st.km + ' · ' + st.kind);
      ctx.fillText(tag, 9, y + 8);
      // overtaking loop symbol
      if (st.sidings > 0) {
        ctx.strokeStyle = '#ffbb4d';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(69, y - 4); ctx.lineTo(74, y - 4); ctx.lineTo(74, y - 1); ctx.lineTo(69, y - 1);
        ctx.stroke();
      }
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(ml, mt, pw, ph);
    ctx.clip();

    // Planned timetable lines — pale dashed
    const selectedKey = state.selectedId;
    function drawPlanPoly(poly, isSelected) {
      if (poly.t1 < t0 - 60 || poly.t0 > t1 + 60) return;
      ctx.save();
      ctx.beginPath();
      let started = false;
      for (const pt of poly.pts) {
        if (pt.t < t0 - 120 || pt.t > t1 + 120) continue;
        const px = xT(pt.t), py = yKm(pt.km);
        if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      }
      const col = TYPES[poly.type].color;
      ctx.strokeStyle = isSelected ? 'rgba(226,248,255,.95)' : hexA(col, 0.25);
      ctx.lineWidth = isSelected ? 1.55 : 1;
      ctx.setLineDash(isSelected ? [6, 4] : [3, 4]);
      if (isSelected) { ctx.shadowColor = 'rgba(255,255,255,.35)'; ctx.shadowBlur = 5; }
      ctx.stroke();
      ctx.restore();
    }
    for (const poly of state.planPolys) {
      if (poly.key === selectedKey) continue;
      drawPlanPoly(poly, false);
    }
    const selPoly = state.planPolys.find(p => p.key === selectedKey);
    if (selPoly) drawPlanPoly(selPoly, true);

    // Current-time line
    const nx = xT(tNow);
    ctx.save();
    ctx.strokeStyle = 'rgba(76,215,255,.82)';
    ctx.lineWidth = 1.2;
    ctx.shadowColor = 'rgba(76,215,255,.55)';
    ctx.shadowBlur = 7;
    ctx.beginPath(); ctx.moveTo(nx, mt); ctx.lineTo(nx, mt + ph); ctx.stroke();
    ctx.restore();

    // Actual trajectories
    const hits = [];
    const paths = [];
    const activeLabels = [];
    const trains = sim.getGraphTrains().slice().sort((a, b) => {
      const sa = a.id === state.selectedId ? 1 : 0;
      const sb = b.id === state.selectedId ? 1 : 0;
      return sa - sb;
    });

    for (const tr of trains) {
      const samples = tr.samples || [];
      if (samples.length < 2) continue;
      let idx = lowerBound(samples, t0);
      if (idx > 0) idx--;
      const pts = [];
      for (let i = idx; i < samples.length; i++) {
        const s = samples[i];
        if (s.t > tNow + 0.001) break;
        if (s.t < t0 - 40) continue;
        pts.push({ t: s.t, km: sim.absKm(tr.dir, s.rp), delay: s.delayMin || 0 });
      }
      const active = tr.state !== 'done';
      if (active) {
        const curKm = sim.absKm(tr.dir, tr.rp);
        const last = pts[pts.length - 1];
        if (!last || last.t < tNow - 0.05 || Math.abs(last.km - curKm) > 0.0005) {
          pts.push({ t: tNow, km: curKm, delay: tr.delayMin || 0 });
        }
      }
      if (pts.length < 2) continue;
      const selected = tr.id === state.selectedId;
      const baseColor = TYPES[tr.type].color;
      const alpha = selected ? 1 : (active ? 0.95 : 0.48);
      const groups = [[], [], []];
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const dly = b.delay != null ? b.delay : (a.delay || 0);
        const cat = dly > 4 ? 2 : (dly > 1 ? 1 : 0);
        groups[cat].push([xT(a.t), yKm(a.km), xT(b.t), yKm(b.km)]);
      }
      ctx.save();
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      const colors = [hexA(baseColor, alpha), 'rgba(255,155,66,' + alpha + ')', 'rgba(255,90,108,' + alpha + ')'];
      for (let cat = 0; cat < 3; cat++) {
        if (!groups[cat].length) continue;
        ctx.beginPath();
        for (const sg of groups[cat]) { ctx.moveTo(sg[0], sg[1]); ctx.lineTo(sg[2], sg[3]); }
        ctx.strokeStyle = colors[cat];
        ctx.lineWidth = selected ? 3 : (active ? 1.75 : 1.15);
        if (selected) { ctx.shadowColor = baseColor; ctx.shadowBlur = 9; }
        ctx.stroke();
      }
      ctx.restore();

      // Path points for hover/click hit test
      const step = Math.max(1, Math.floor(pts.length / 90));
      const hitPts = [];
      for (let i = 0; i < pts.length; i += step) hitPts.push({ x: xT(pts[i].t), y: yKm(pts[i].km) });
      const lastPt = pts[pts.length - 1];
      hitPts.push({ x: xT(lastPt.t), y: yKm(lastPt.km) });
      paths.push({ id: tr.id, pts: hitPts });

      const ex = xT(lastPt.t), ey = yKm(lastPt.km);
      if (active || lastPt.t >= t0) {
        ctx.save();
        if (selected) {
          const pulse = 0.5 + 0.5 * Math.sin(now / 300);
          ctx.beginPath(); ctx.arc(ex, ey, 7 + 2 * pulse, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(151,236,255,.55)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.beginPath(); ctx.arc(ex, ey, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = '#f0fcff';
          ctx.shadowColor = baseColor; ctx.shadowBlur = 12;
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.strokeStyle = baseColor; ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          ctx.beginPath(); ctx.arc(ex, ey, active ? 2.8 : 1.8, 0, Math.PI * 2);
          ctx.fillStyle = hexA(baseColor, active ? 0.95 : 0.5);
          ctx.fill();
          ctx.strokeStyle = 'rgba(4,12,22,.85)'; ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.restore();
        hits.push({ id: tr.id, x: ex, y: ey, r: active ? 12 : 8 });
        if (active) activeLabels.push({ tr, x: ex, y: ey, selected, color: baseColor });
      }
    }

    // Endpoint labels (nonselected avoid overlap; selected always shown with callout)
    const placed = [];
    function placeLabel(item) {
      const selected = item.selected;
      const tr = item.tr;
      const txt = selected
        ? tr.number + ' · ' + R.formatKm(sim.absKm(tr.dir, tr.rp), 1) + ' · ' + Math.round(tr.speedKmh) + ' km/h'
        : tr.number + (tr.delayMin > 1 ? ' +' + tr.delayMin.toFixed(1) : '') + (tr.manualHold ? ' 扣' : '');
      ctx.font = (selected ? '600 10px ' : '600 8.5px ') + MONO;
      const tw = Math.ceil(ctx.measureText(txt).width) + (selected ? 20 : 10);
      const th = selected ? 19 : 14;
      let lx = item.x + 10;
      if (lx + tw > ml + pw - 4) lx = item.x - 10 - tw;
      lx = clamp(lx, ml + 3, ml + pw - tw - 3);
      let ly = clamp(item.y - th / 2, mt + 4, mt + ph - th - 4);
      let collides = placed.some(r => lx < r.x + r.w + 3 && lx + tw > r.x - 3 && ly < r.y + r.h + 2 && ly + th > r.y - 2);
      if (collides && selected) {
        for (const off of [-17, 17, -34, 34]) {
          const ty = clamp(item.y - th / 2 + off, mt + 4, mt + ph - th - 4);
          if (!placed.some(r => lx < r.x + r.w + 3 && lx + tw > r.x - 3 && ty < r.y + r.h + 2 && ty + th > r.y - 2)) {
            ly = ty; collides = false; break;
          }
        }
      }
      if (collides && !selected) return false;
      placed.push({ x: lx, y: ly, w: tw, h: th });
      ctx.save();
      rr(ctx, lx, ly, tw, th, 5);
      ctx.fillStyle = selected ? '#dff8ff' : 'rgba(5,15,28,.9)';
      ctx.fill();
      ctx.strokeStyle = selected ? '#8feaff' : hexA(item.color, 0.62);
      ctx.lineWidth = selected ? 1.2 : 0.9;
      ctx.stroke();
      ctx.fillStyle = selected ? '#042033' : (tr.delayMin > 1 ? '#ffd68f' : '#d7ecfc');
      ctx.font = (selected ? '600 10px ' : '600 8.5px ') + MONO;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, lx + (selected ? 10 : 5), ly + th / 2 + 0.5);
      ctx.restore();
      return true;
    }
    const sortedLabels = activeLabels.slice().sort((a, b) => a.y - b.y);
    const selLabel = sortedLabels.find(l => l.selected);
    if (selLabel) placeLabel(selLabel);
    for (const item of sortedLabels) {
      if (item.selected) continue;
      placeLabel(item);
    }

    ctx.restore(); // clip

    // NOW pill at top of current-time line (outside plot clip, above the time axis labels)
    ctx.save();
    const nowTxt = 'NOW ' + R.formatTime(tNow, true);
    ctx.font = '600 8.5px ' + MONO;
    const ntw = Math.ceil(ctx.measureText(nowTxt).width) + 12;
    const nlx = clamp(nx - ntw / 2, ml + 3, ml + pw - ntw - 3);
    rr(ctx, nlx, 3, ntw, 14, 4);
    ctx.fillStyle = 'rgba(76,215,255,.94)';
    ctx.fill();
    ctx.fillStyle = '#042033';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(nowTxt, nlx + 6, 10.5);
    ctx.restore();

    state.graphHits = hits;
    state.graphPaths = paths;
  }

  /* =========================================================
     Boot
     ========================================================= */
  try {
    init();
  } catch (err) {
    console.error('RailDispatch init failed', err);
    const el = document.getElementById('detail-empty');
    if (el) el.textContent = '系统初始化失败：' + (err && err.message ? err.message : err);
  }
})();