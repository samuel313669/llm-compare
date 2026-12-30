(function () {
  'use strict';

  const ENG = globalThis.__K8S_ENGINE_EXPORT__;
  const { K8sSimulator, K8S_CONST, POD_PHASE } = ENG;

  const ui = {
    sim: null,
    selectedPod: null,
    evtFilter: 'all',
    lastEvtId: 0,
    lastFrame: 0,
    speedIdx: 0,
    speeds: [1, 2, 4],
    kubectlText: '',
    hitPods: new Set()
  };

  const $ = (sel) => document.querySelector(sel);
  const nodesGrid = $('#nodesGrid');
  const pendingList = $('#pendingList');
  const ingressSvg = $('#ingressSvg');
  const flowLayer = $('#flowLayer');
  const evtLog = $('#evtLog');
  const chartCanvas = $('#chartCanvas');

  function fmtClock(t) {
    const m = Math.floor(t / 60);
    const s = t % 60;
    return 'T+' + String(m).padStart(2, '0') + ':' + s.toFixed(1).padStart(4, '0');
  }

  function pct(v) {
    return Math.round(clamp01(v) * 100) + '%';
  }

  function clamp01(v) {
    return Math.max(0, Math.min(1, v || 0));
  }

  function phaseClass(ph) {
    if (ph === POD_PHASE.Running) return 'run';
    if (ph === POD_PHASE.Pending || ph === POD_PHASE.ContainerCreating || ph === POD_PHASE.Terminating) return 'warn';
    return 'err';
  }

  function barClass(p) {
    if (p >= 0.9) return 'crit';
    if (p >= 0.72) return 'hot';
    return '';
  }

  function workloadNames() {
    return Array.from(ui.sim.workloads.keys());
  }

  function fillSelects() {
    const names = workloadNames();
    ['hpaWl', 'rollWl', 'canaryWl'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      const cur = el.value;
      el.innerHTML = names.map((n) => '<option value="' + n + '">' + n + '</option>').join('');
      if (names.indexOf(cur) >= 0) el.value = cur;
    });
  }

  function fillFormFromWorkload(name) {
    const w = ui.sim.workloads.get(name);
    if (!w) return;
    const f = $('#wlForm');
    f.name.value = w.name;
    f.replicas.value = w.desiredReplicas;
    f.version.value = w.version;
    f.cpuReq.value = w.cpuReq;
    f.cpuLim.value = w.cpuLim;
    f.memReq.value = w.memReq;
    f.memLim.value = w.memLim;
  }

  function renderPresets() {
    const box = $('#presetChips');
    box.innerHTML = K8S_CONST.PRESETS.map(
      (p) => '<button type="button" class="chip" data-preset="' + p.name + '">' + p.name + '</button>'
    ).join('');
    box.querySelectorAll('.chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = K8S_CONST.PRESETS.find((x) => x.name === btn.dataset.preset);
        if (!p) return;
        fillFormFromWorkload(p.name);
        ui.sim.applyWorkload(p);
        fillSelects();
      });
    });
  }

  function renderWorkloadTable(snap) {
    $('#wlTable').innerHTML = snap.workloads
      .map(
        (w) =>
          '<div>' +
          w.name +
          '  ' +
          w.ready +
          '/' +
          w.desiredReplicas +
          '  ' +
          w.version +
          '  cpu ' +
          w.cpuReq +
          '/' +
          w.cpuLim +
          '  mem ' +
          w.memReq +
          '/' +
          w.memLim +
          (w.hpa.enabled ? '  HPA' : '') +
          '</div>'
      )
      .join('');
  }

  function renderHeader(snap) {
    const last = (arr) => (arr.length ? arr[arr.length - 1] : 0);
    $('#hdrRps').textContent = last(snap.metrics.rps).toFixed(0);
    $('#hdrCpu').textContent = pct(last(snap.metrics.cpu));
    $('#hdrMem').textContent = pct(last(snap.metrics.mem));
    $('#hdrHealthy').textContent = pct(last(snap.metrics.healthy));
    $('#hdrSuccess').textContent = pct(last(snap.metrics.success));
    $('#hdrPending').textContent = String(snap.pending.length);
    $('#simClock').textContent = fmtClock(snap.simTime);
    $('#btnPause').textContent = snap.paused ? '继续' : '暂停';
    $('#btnSpeed').textContent = snap.speed + '×';
    const spike = snap.traffic.multiplier > 1;
    $('#ingressMeta').textContent = spike
      ? snap.traffic.multiplier + '× 洪峰 · 仅转发 Ready 副本'
      : '基线流量 · 仅转发 Ready 副本';
  }

  function renderControlPlane(snap) {
    document.querySelectorAll('.cp-item').forEach((el) => {
      const key = el.getAttribute('data-cp');
      const ok = snap.controlPlane[key];
      el.classList.toggle('down', !ok);
    });
  }

  function renderNodes(snap) {
    nodesGrid.innerHTML = K8S_CONST.NODE_IDS.map((nid) => {
      const n = snap.nodes[nid];
      const pods = snap.pods.filter((p) => p.node === nid && p.phase !== POD_PHASE.Evicted);
      const readyCls = n.ready ? 'ready' : 'bad';
      const cardCls = (n.ready ? '' : ' not-ready') + (n.cordoned ? ' cordoned' : '');
      const state = n.ready ? (n.cordoned ? 'Ready,SchedulingDisabled' : 'Ready') : 'NotReady';
      const podHtml = pods
        .map((p) => {
          const sel = ui.selectedPod === p.id ? ' selected' : '';
          const hit = ui.hitPods.has(p.id) ? ' hit' : '';
          return (
            '<div class="pod-card phase-' +
            p.phase +
            sel +
            hit +
            '" data-pod="' +
            p.id +
            '" role="button" tabindex="0">' +
            '<div class="pod-title"><span>' +
            p.workload +
            '</span><span class="pod-ver">' +
            p.version +
            '</span></div>' +
            '<div class="pod-meta mono">' +
            p.id +
            ' · ↺' +
            p.restarts +
            ' · cpu ' +
            p.cpuUse.toFixed(2) +
            '</div>' +
            '<div class="pod-phase ' +
            phaseClass(p.phase) +
            '">' +
            p.phaseLabel +
            (p.ready ? ' · Ready' : '') +
            (p.phase === POD_PHASE.CrashLoopBackOff ? ' · ' + p.backoffLeft.toFixed(1) + 's' : '') +
            '</div></div>'
          );
        })
        .join('');
      return (
        '<article class="node-card' +
        cardCls +
        '" data-node="' +
        nid +
        '">' +
        '<div class="node-head"><div class="node-name">' +
        nid +
        '</div><div class="node-state ' +
        readyCls +
        '">' +
        state +
        '</div></div>' +
        '<div class="node-caps mono">' +
        n.cpuCap +
        ' 核 · ' +
        n.memCap +
        ' Mi · ' +
        n.zone +
        ' · ' +
        n.podCount +
        ' pods</div>' +
        '<div class="bars">' +
        barLine('CPU 配额', n.cpuReqPct, n.cpuAlloc.toFixed(2) + '/' + n.cpuCap) +
        barLine('CPU 使用', n.cpuUsePct, pct(n.cpuUsePct), true) +
        barLine('内存配额', n.memReqPct, Math.round(n.memAlloc) + '/' + n.memCap) +
        barLine('内存使用', n.memUsePct, pct(n.memUsePct), true) +
        '</div>' +
        '<div class="pod-grid">' +
        (podHtml || '<div class="pending-empty">暂无副本</div>') +
        '</div></article>'
      );
    }).join('');

    nodesGrid.querySelectorAll('.pod-card').forEach((el) => {
      el.addEventListener('click', () => openPod(el.dataset.pod));
      el.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          openPod(el.dataset.pod);
        }
      });
    });
  }

  function barLine(label, ratio, text, usage) {
    const cls = usage ? barClass(ratio) : '';
    const kind = usage ? 'use' : 'req';
    return (
      '<div class="bar-row"><span>' +
      label +
      '</span><div class="bar ' +
      kind +
      ' ' +
      cls +
      '"><i style="width:' +
      pct(ratio) +
      '"></i></div><span class="mono">' +
      text +
      '</span></div>'
    );
  }

  function renderPending(snap) {
    $('#pendingCount').textContent = String(snap.pending.length);
    if (!snap.pending.length) {
      pendingList.innerHTML = '<li class="pending-empty">队列为空，调度器空闲</li>';
      return;
    }
    pendingList.innerHTML = snap.pending
      .map(
        (p) =>
          '<li><strong>' +
          p.id +
          '</strong> · ' +
          p.workload +
          ':' +
          p.version +
          '<br>原因：' +
          (p.reason || 'waiting') +
          '</li>'
      )
      .join('');
  }

  function renderIngress(snap) {
    const w = 900;
    const h = 56;
    const now = snap.simTime;
    let html =
      '<rect x="8" y="16" width="86" height="24" rx="6" fill="rgba(45,212,191,.16)" stroke="#2dd4bf"/>' +
      '<text x="51" y="32" text-anchor="middle" fill="#d7fff8" font-size="11">Ingress</text>' +
      '<rect x="120" y="16" width="96" height="24" rx="6" fill="rgba(69,208,255,.12)" stroke="#45d0ff"/>' +
      '<text x="168" y="32" text-anchor="middle" fill="#d7f4ff" font-size="11">Service</text>' +
      '<path d="M94 28 H120" stroke="#2dd4bf" stroke-width="1.4"/>';
    const recent = snap.packets.slice(-18);
    recent.forEach((pkt, i) => {
      const age = Math.max(0, now - pkt.born);
      const x = 230 + ((age * 220 + i * 28) % 640);
      const y = 18 + (i % 3) * 10;
      const color = pkt.ok ? (pkt.version === 'v2' ? '#c084fc' : '#45d0ff') : '#ff5573';
      html +=
        '<circle cx="' +
        x.toFixed(1) +
        '" cy="' +
        y +
        '" r="3.2" fill="' +
        color +
        '" opacity="0.9">' +
        '<animate attributeName="opacity" values="0.35;1;0.35" dur="0.8s" repeatCount="indefinite"/></circle>';
    });
    html +=
      '<text x="240" y="48" fill="#8aa3bc" font-size="10">发光数据包按权重与健康状态转发 · 未就绪 / 终止中副本不接流</text>';
    ingressSvg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    ingressSvg.innerHTML = html;
  }

  function renderFlows(snap) {
    const wrap = $('#nodesWrap');
    const wr = wrap.getBoundingClientRect();
    flowLayer.setAttribute('viewBox', '0 0 ' + wr.width + ' ' + wr.height);
    flowLayer.setAttribute('width', wr.width);
    flowLayer.setAttribute('height', wr.height);
    const now = snap.simTime;
    ui.hitPods = new Set();
    const parts = [];
    snap.packets.slice(-16).forEach((pkt) => {
      if (!pkt.podId || !pkt.ok) return;
      const card = nodesGrid.querySelector('.pod-card[data-pod="' + pkt.podId + '"]');
      if (!card) return;
      const cr = card.getBoundingClientRect();
      const x2 = cr.left - wr.left + cr.width / 2;
      const y2 = cr.top - wr.top + cr.height / 2;
      const x1 = wr.width * 0.5;
      const y1 = 0;
      const age = Math.max(0, now - pkt.born);
      const t = Math.min(1, age / 0.85);
      if (t >= 1) return;
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t;
      if (t > 0.82) ui.hitPods.add(pkt.podId);
      parts.push(
        '<path d="M' +
          x1 +
          ' ' +
          y1 +
          ' Q ' +
          (x1 + x2) / 2 +
          ' ' +
          (y1 + 18) +
          ' ' +
          x2 +
          ' ' +
          y2 +
          '" fill="none" stroke="rgba(69,208,255,.18)" stroke-width="1"/>' +
          '<circle cx="' +
          x.toFixed(1) +
          '" cy="' +
          y.toFixed(1) +
          '" r="3.4" fill="#7ee7ff" opacity="0.95"/>'
      );
    });
    flowLayer.innerHTML = parts.join('');
  }

  function eventVisible(e) {
    if (ui.evtFilter === 'all' || ui.evtFilter === 'event') return true;
    if (ui.evtFilter === 'node') return e.involvedKind === 'Node' || e.involvedKind === 'Cluster';
    if (ui.evtFilter === 'pod') return e.involvedKind === 'Pod' || e.involvedKind === 'Deployment';
    return true;
  }

  function renderEvents(snap) {
    const source = ui.sim.events || snap.events;
    const rows = source.filter(eventVisible).slice(-90);
    if (!rows.length) {
      evtLog.innerHTML = '<div class="evt-line">当前过滤条件下暂无事件</div>';
    } else {
      evtLog.innerHTML = rows
        .map((e) => {
          const cls = e.type === 'Warning' ? 'warn' : '';
          return (
            '<div class="evt-line ' +
            cls +
            '">' +
            fmtClock(e.time) +
            '  ' +
            e.type +
            '  ' +
            e.involvedKind +
            '/' +
            e.involvedName +
            '  ' +
            e.message +
            '</div>'
          );
        })
        .join('');
    }
    evtLog.scrollTop = evtLog.scrollHeight;
  }

  function drawSeries(ctx, arr, color, x0, y0, w, h, min, max) {
    if (!arr.length) return;
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    arr.forEach((v, i) => {
      const x = x0 + (arr.length === 1 ? 0 : (i / (arr.length - 1)) * w);
      const y = y0 + h - ((v - min) / Math.max(1e-6, max - min)) * h;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  function renderCharts(snap) {
    const ctx = chartCanvas.getContext('2d');
    const w = chartCanvas.width;
    const h = chartCanvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(7,16,24,0.9)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(90,130,170,0.25)';
    for (let i = 1; i < 4; i++) {
      const y = (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    const m = snap.metrics;
    const rpsMax = Math.max(80, ...(m.rps.length ? m.rps : [80]));
    const cpuMax = Math.max(1, ...(m.cpu.length ? m.cpu : [1]));
    const memMax = Math.max(1, ...(m.mem.length ? m.mem : [1]));
    drawSeries(ctx, m.rps, '#45d0ff', 6, 8, w - 12, h - 16, 0, rpsMax);
    drawSeries(ctx, m.cpu, '#2dd4bf', 6, 8, w - 12, h - 16, 0, cpuMax);
    drawSeries(ctx, m.mem, '#c084fc', 6, 8, w - 12, h - 16, 0, memMax);
    drawSeries(ctx, m.healthy, '#3ee08f', 6, 8, w - 12, h - 16, 0, 1);
    drawSeries(ctx, m.success, '#ffc857', 6, 8, w - 12, h - 16, 0, 1);
  }

  function renderCanary(snap) {
    const c = snap.canary;
    if (!c.active) {
      $('#canaryStat').textContent = '权重 0% · 尚未启动金丝雀';
      return;
    }
    $('#canaryStat').textContent =
      c.workload +
      ' 权重 ' +
      c.weight +
      '%  · 稳定 ' +
      c.stable +
      ' 延迟 ' +
      c.stableLatency.toFixed(1) +
      'ms 错误率 ' +
      (c.stableError * 100).toFixed(1) +
      '%  · 金丝雀 ' +
      c.canary +
      ' 延迟 ' +
      c.canaryLatency.toFixed(1) +
      'ms 错误率 ' +
      (c.canaryError * 100).toFixed(1) +
      '%';
  }

  function drawMini(canvas, arr, color) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(7,16,24,.9)';
    ctx.fillRect(0, 0, w, h);
    if (!arr.length) return;
    const max = Math.max(...arr, 0.01);
    ctx.beginPath();
    ctx.strokeStyle = color;
    arr.forEach((v, i) => {
      const x = (i / Math.max(1, arr.length - 1)) * w;
      const y = h - (v / max) * (h - 6) - 3;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  function drawerSummary(p) {
    return (
      '<div class="kv" id="drawerKv">' +
      '<span>工作负载</span><b>' +
      p.workload +
      '</b>' +
      '<span>版本</span><b>' +
      p.version +
      '</b>' +
      '<span>节点</span><b>' +
      (p.node || '未调度') +
      '</b>' +
      '<span>生命周期</span><b>' +
      p.phaseLabel +
      ' / ' +
      p.phase +
      (p.phase === POD_PHASE.CrashLoopBackOff ? ' · ' + p.backoffLeft.toFixed(1) + 's' : '') +
      '</b>' +
      '<span>就绪探针</span><b>' +
      (p.ready ? 'Passing' : 'NotReady') +
      '</b>' +
      '<span>重启次数</span><b>' +
      p.restarts +
      '</b>' +
      '<span>CPU</span><b>' +
      p.cpuUse.toFixed(3) +
      ' / req ' +
      p.cpuReq +
      ' / lim ' +
      p.cpuLim +
      '</b>' +
      '<span>内存</span><b>' +
      p.memUse.toFixed(1) +
      ' / req ' +
      p.memReq +
      ' / lim ' +
      p.memLim +
      ' Mi</b>' +
      '<span>失败原因</span><b>' +
      (p.reason || '—') +
      '</b>' +
      '</div>'
    );
  }

  function refreshDrawer(snap) {
    const p = snap.pods.find((x) => x.id === ui.selectedPod);
    if (!p) return;
    const kv = $('#drawerKv');
    if (kv) kv.outerHTML = drawerSummary(p);
    const cpu = $('#podCpuChart');
    const mem = $('#podMemChart');
    if (cpu && mem) {
      drawMini(cpu, p.cpuHist, '#45d0ff');
      drawMini(mem, p.memHist, '#c084fc');
    }
    const ev = $('#podEvt');
    if (ev) {
      ev.innerHTML =
        (p.historyEvents || []).map((e) => '<div>' + fmtClock(e.time) + ' ' + e.message + '</div>').join('') ||
        '<div>暂无事件</div>';
    }
  }

  function openPod(id) {
    const snap = ui.sim.snapshot();
    const p = snap.pods.find((x) => x.id === id);
    if (!p) return;
    ui.selectedPod = id;
    const drawer = $('#podDrawer');
    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    $('#drawerTitle').textContent = p.id;
    $('#drawerBody').innerHTML =
      drawerSummary(p) +
      '<div class="pair"><button type="button" class="btn sm" id="btnRaiseMem">调高内存上限 +128Mi</button>' +
      '<button type="button" class="btn sm" id="btnClearThisOOM">清理该副本泄漏</button></div>' +
      '<p class="hint">CPU 曲线</p><canvas class="mini-chart" id="podCpuChart" width="320" height="72"></canvas>' +
      '<p class="hint">内存曲线</p><canvas class="mini-chart" id="podMemChart" width="320" height="72"></canvas>' +
      '<p class="hint">专属历史事件</p><div class="drawer-events mono" id="podEvt"></div>';
    refreshDrawer(snap);
    $('#btnRaiseMem').onclick = () => {
      const cur = ui.sim.pods.get(p.id);
      if (cur) ui.sim.raiseMemLimit(p.id, cur.memLim + 128);
    };
    $('#btnClearThisOOM').onclick = () => {
      ui.sim.clearOOM(p.id);
    };
  }

  function closeDrawer() {
    const drawer = $('#podDrawer');
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
  }

  function renderAll() {
    const snap = ui.sim.snapshot();
    renderHeader(snap);
    renderControlPlane(snap);
    renderNodes(snap);
    renderPending(snap);
    renderIngress(snap);
    renderFlows(snap);
    renderEvents(snap);
    renderCharts(snap);
    renderWorkloadTable(snap);
    renderCanary(snap);
    if (ui.selectedPod && $('#podDrawer').classList.contains('is-open')) {
      refreshDrawer(snap);
    }
    if (ui.kubectlText) $('#kubectlOut').textContent = ui.kubectlText;
  }

  function bindTabs() {
    document.querySelectorAll('.tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach((b) => b.classList.remove('is-active'));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('is-active'));
        btn.classList.add('is-active');
        $('#tab-' + btn.dataset.tab).classList.add('is-active');
      });
    });
  }

  function bindForms() {
    $('#wlForm').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const f = ev.target;
      ui.sim.applyWorkload({
        name: f.name.value.trim(),
        replicas: Number(f.replicas.value),
        version: f.version.value,
        cpuReq: Number(f.cpuReq.value),
        cpuLim: Number(f.cpuLim.value),
        memReq: Number(f.memReq.value),
        memLim: Number(f.memLim.value)
      });
      fillSelects();
    });
    $('#hpaTarget').addEventListener('input', () => {
      $('#hpaTargetLbl').textContent = Math.round(Number($('#hpaTarget').value) * 100) + '%';
    });
    $('#hpaForm').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const f = ev.target;
      ui.sim.configureHPA(f.wl.value, {
        enabled: f.enabled.checked,
        min: Number(f.min.value),
        max: Number(f.max.value),
        targetCpu: Number(f.target.value),
        cooldown: Number(f.cooldown.value)
      });
    });
    $('#hpaWl').addEventListener('change', () => {
      const w = ui.sim.workloads.get($('#hpaWl').value);
      if (!w) return;
      $('#hpaEnabled').checked = !!w.hpa.enabled;
      $('#hpaForm').min.value = w.hpa.min;
      $('#hpaForm').max.value = w.hpa.max;
      $('#hpaTarget').value = w.hpa.targetCpu;
      $('#hpaTargetLbl').textContent = Math.round(w.hpa.targetCpu * 100) + '%';
      $('#hpaForm').cooldown.value = w.hpa.cooldown;
    });
    $('#btnRoll').addEventListener('click', () => {
      ui.sim.startRollingUpdate($('#rollWl').value, $('#rollVer').value, Number($('#rollSurge').value), Number($('#rollUnavail').value));
    });
    document.querySelectorAll('.canary-btns button').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.sim.setCanary($('#canaryWl').value, Number(btn.dataset.w), 'v2');
      });
    });
    $('#btnPromote').addEventListener('click', () => ui.sim.promoteCanary());
    $('#btnRollback').addEventListener('click', () => ui.sim.rollbackCanary());
  }

  function bindChaos() {
    $('#btnKillNode2').addEventListener('click', () => ui.sim.killNode('node-2'));
    $('#btnRecoverNode2').addEventListener('click', () => ui.sim.recoverNode('node-2'));
    $('#btnOOM').addEventListener('click', () => {
      const id = ui.selectedPod || ([...ui.sim.pods.values()].find((p) => p.phase === POD_PHASE.Running) || {}).id;
      if (id) {
        ui.sim.injectOOM(id);
        openPod(id);
      }
    });
    $('#btnClearOOM').addEventListener('click', () => ui.sim.clearOOM());
    $('#btnSpike').addEventListener('click', () => ui.sim.trafficSpike(5, 14));
    $('#btnClearSpike').addEventListener('click', () => ui.sim.clearSpike());
  }

  function runKubectl() {
    const cmd = $('#evtCmd').value.trim();
    if (!cmd) return;
    const map = { 查看节点: 'get nodes', 查看副本: 'get pods', 查看事件: 'get events' };
    const resolved = map[cmd] || cmd;
    ui.kubectlText = ui.sim.kubectl(resolved);
    const out = $('#kubectlOut');
    out.hidden = false;
    out.textContent = ui.kubectlText;
    if (/nodes|node|节点/.test(cmd)) setFilter('node');
    else if (/pods|pod|副本/.test(cmd)) setFilter('pod');
    else if (/events|event|事件/.test(cmd)) setFilter('event');
  }

  function setFilter(name) {
    ui.evtFilter = name;
    document.querySelectorAll('.chip-filter').forEach((b) => b.classList.toggle('is-active', b.dataset.filter === name));
  }

  function bindChrome() {
    $('#btnPause').addEventListener('click', () => {
      ui.sim.paused = !ui.sim.paused;
    });
    $('#btnSpeed').addEventListener('click', () => {
      ui.speedIdx = (ui.speedIdx + 1) % ui.speeds.length;
      ui.sim.speed = ui.speeds[ui.speedIdx];
    });
    $('#btnReset').addEventListener('click', () => boot());
    $('#drawerClose').addEventListener('click', closeDrawer);
    document.querySelectorAll('.chip-filter').forEach((btn) => {
      btn.addEventListener('click', () => {
        setFilter(btn.dataset.filter);
        if (btn.dataset.filter === 'node') {
          ui.kubectlText = ui.sim.kubectl('get nodes');
          $('#kubectlOut').hidden = false;
        } else if (btn.dataset.filter === 'pod') {
          ui.kubectlText = ui.sim.kubectl('get pods');
          $('#kubectlOut').hidden = false;
        } else if (btn.dataset.filter === 'event') {
          ui.kubectlText = ui.sim.kubectl('get events');
          $('#kubectlOut').hidden = false;
        } else {
          $('#kubectlOut').hidden = true;
          ui.kubectlText = '';
        }
      });
    });
    $('#btnKubectl').addEventListener('click', runKubectl);
    $('#evtCmd').addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') runKubectl();
    });
  }

  function loop(ts) {
    if (!ui.lastFrame) ui.lastFrame = ts;
    const dt = Math.min(0.05, (ts - ui.lastFrame) / 1000);
    ui.lastFrame = ts;
    ui.sim.step(dt);
    renderAll();
    requestAnimationFrame(loop);
  }

  function boot() {
    ui.sim = new K8sSimulator({ seed: 20261227, warmStart: true });
    ui.selectedPod = null;
    ui.lastFrame = 0;
    ui.kubectlText = '';
    closeDrawer();
    fillSelects();
    fillFormFromWorkload('gateway');
    renderPresets();
    renderAll();
    window.K8sChaos = {
      sim: ui.sim,
      state: function () {
        return ui.sim.snapshot();
      },
      openPod: openPod,
      kubectl: function (cmd) {
        return ui.sim.kubectl(cmd);
      },
      reset: boot
    };
  }

  bindTabs();
  bindForms();
  bindChaos();
  bindChrome();
  boot();
  requestAnimationFrame(loop);
})();
