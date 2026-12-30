(function () {
  'use strict';
  const { K8sSimulator, K8S_CONST, POD_PHASE } = globalThis.__K8S_ENGINE_EXPORT__;
  const sim = new K8sSimulator({ seed: 2026 });
  const ui = {
    selectedPod: null,
    evtFilter: 'all',
    lastEvtId: 0,
    animPackets: [],
    lastFrame: 0,
    speed: 1,
    domAccum: 0
  };

  const $ = (sel) => document.querySelector(sel);
  const nodesGrid = $('#nodesGrid');
  const pendingList = $('#pendingList');
  const ingressSvg = $('#ingressSvg');
  const evtLog = $('#evtLog');

  function fmtTime(t) {
    const m = Math.floor(t / 60);
    const s = t % 60;
    return `T+${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
  }

  function phaseClass(ph) {
    if (ph === POD_PHASE.Running) return 'run';
    if (ph === POD_PHASE.Pending || ph === POD_PHASE.ContainerCreating) return 'warn';
    return 'err';
  }

  function workloadNames() {
    return Array.from(sim.workloads.keys());
  }

  function fillSelects() {
    const names = workloadNames();
    ['hpaWl', 'rollWl', 'canaryWl'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      const cur = el.value;
      el.innerHTML = names.map((n) => `<option value="${n}">${n}</option>`).join('');
      if (names.includes(cur)) el.value = cur;
    });
  }

  function renderPresets() {
    const box = $('#presetChips');
    if (!box) return;
    box.innerHTML = K8S_CONST.PRESETS.map(
      (p) => `<button type="button" class="chip" data-preset="${p.name}">${p.name}</button>`
    ).join('');
    box.querySelectorAll('.chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = K8S_CONST.PRESETS.find((x) => x.name === btn.dataset.preset);
        if (p) sim.applyWorkloadSpec(p.name, p);
        fillSelects();
      });
    });
  }

  function renderNodes(snap) {
    nodesGrid.innerHTML = K8S_CONST.NODE_IDS.map((nid) => {
      const n = snap.nodes[nid];
      const pods = snap.pods.filter((p) => p.node === nid);
      const readyCls = n.ready ? 'ready' : 'bad';
      const cardCls = n.ready ? '' : ' not-ready';
      const podHtml = pods
        .map((p) => {
          const sel = ui.selectedPod === p.id ? ' selected' : '';
          return `<div class="pod-card phase-${p.phase}${sel}" data-pod="${p.id}" role="button" tabindex="0">
            <div class="pod-title">${p.workload}</div>
            <div class="pod-meta mono">${p.id} · ${p.version} · ↺${p.restarts}</div>
            <div class="pod-phase ${phaseClass(p.phase)}">${p.phase}${p.ready ? ' · Ready' : ''}</div>
          </div>`;
        })
        .join('');
      return `<div class="node-card${cardCls}" data-node="${nid}">
        <div class="node-head">
          <span class="node-name mono">${nid}</span>
          <span class="node-status ${readyCls}">${n.ready ? 'Ready' : 'NotReady'}</span>
        </div>
        <div class="bar-row"><div class="bar-label"><span>CPU</span><span class="mono">${n.cpuAlloc.toFixed(2)}/${n.cpuCap}</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${(n.cpuUsePct * 100).toFixed(1)}%"></div></div></div>
        <div class="bar-row"><div class="bar-label"><span>内存 Mi</span><span class="mono">${Math.round(n.memAlloc)}/${n.memCap}</span></div>
        <div class="bar-track"><div class="bar-fill mem" style="width:${(n.memUsePct * 100).toFixed(1)}%"></div></div></div>
        <div class="pods-wrap">${podHtml || '<span class="pod-meta">无副本</span>'}</div>
      </div>`;
    }).join('');

  }

  function renderPending(snap) {
    pendingList.innerHTML =
      snap.pending.length === 0
        ? '<li>队列为空</li>'
        : snap.pending
            .map((p) => `<li class="mono">${p.id} (${p.workload}) — ${p.reason || '等待调度'}</li>`)
            .join('');
    $('#hdrPending').textContent = String(snap.pending.length);
  }

  function renderHeader(snap) {
    $('#simClock').textContent = fmtTime(snap.simTime);
    const m = snap.metrics;
    const rps = m.rps.length ? m.rps[m.rps.length - 1] : K8S_CONST.BASE_RPS;
    const healthy = m.healthy.length ? m.healthy[m.healthy.length - 1] : 1;
    const success = m.success.length ? m.success[m.success.length - 1] : 1;
    $('#hdrRps').textContent = Math.round(rps).toString();
    $('#hdrHealthy').textContent = `${(healthy * 100).toFixed(0)}%`;
    $('#hdrSuccess').textContent = `${(success * 100).toFixed(1)}%`;
    const phase = snap.controlPlane.heartbeatPhase;
    document.querySelectorAll('.cp-item .hb').forEach((hb, i) => {
      hb.style.animationDelay = `${(i * 0.15 + phase) % 1}s`;
    });
    $('#canaryStat').textContent = snap.canary.active
      ? `金丝雀 ${snap.canary.workload} 权重 ${snap.canary.weight}%`
      : '权重 0%';
  }

  function spawnVisualPackets() {
    const recent = sim.packets.slice(-4);
    recent.forEach((pkt) => {
      const pod = sim.pods.get(pkt.podId);
      if (!pod || !pod.node) return;
      ui.animPackets.push({
        x: 20,
        y: 24,
        tx: 400 + Math.random() * 300,
        ty: 120 + Math.random() * 200,
        t: 0,
        dur: 0.55 + Math.random() * 0.25,
        ok: pkt.ok
      });
    });
    if (ui.animPackets.length > 24) ui.animPackets.splice(0, ui.animPackets.length - 24);
  }

  function renderIngress() {
    const w = 800;
    const h = 48;
    let svg = '';
    ui.animPackets.forEach((p) => {
      const prog = Math.min(1, p.t / p.dur);
      const x = p.x + (p.tx - p.x) * prog;
      const y = p.y + (p.ty - p.y) * prog;
      const cls = p.ok ? 'pkt' : 'pkt err';
      svg += `<circle class="${cls}" cx="${x}" cy="${y}" r="4"/>`;
    });
    ingressSvg.innerHTML = svg;
  }

  function renderEvents(snap) {
    const lines = [];
    snap.events.forEach((e) => {
      if (ui.evtFilter === 'node' && e.involvedKind !== 'node') return;
      if (ui.evtFilter === 'pod' && e.involvedKind !== 'pod') return;
      if (ui.evtFilter === 'event' && e.type !== 'Warning') return;
      const cls = e.type === 'Warning' ? 'warn' : e.type === 'Normal' ? 'norm' : 'err';
      lines.push(
        `<div class="evt-line ${cls}">${fmtTime(e.time)} [${e.involvedKind}/${e.involvedName}] ${e.message}</div>`
      );
    });
    evtLog.innerHTML = lines.slice(-80).join('') || '<div class="evt-line norm">等待事件…</div>';
    evtLog.scrollTop = evtLog.scrollHeight;
  }

  function drawCharts(snap) {
    const cvs = $('#chartCanvas');
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    const w = cvs.width;
    const h = cvs.height;
    ctx.fillStyle = '#060a12';
    ctx.fillRect(0, 0, w, h);
    const series = [
      { key: 'rps', color: '#45d0ff', scale: 1 / (K8S_CONST.BASE_RPS * 6 || 1) },
      { key: 'cpu', color: '#2dd4bf', scale: 1 },
      { key: 'healthy', color: '#3ee08f', scale: 1 },
      { key: 'success', color: '#ffc857', scale: 1 }
    ];
    series.forEach((s, si) => {
      const arr = snap.metrics[s.key] || [];
      if (arr.length < 2) return;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = si === 0 ? 2 : 1.2;
      ctx.globalAlpha = si === 0 ? 1 : 0.65;
      ctx.beginPath();
      arr.forEach((v, i) => {
        const x = (i / (K8S_CONST.MAX_METRIC_POINTS - 1)) * (w - 8) + 4;
        const y = h - 4 - v * s.scale * (h - 12);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }

  function openDrawer(podId) {
    const p = sim.pods.get(podId);
    if (!p) return;
    const snap = sim.snapshot();
    const podEvents = sim.events.filter((e) => e.involvedName === podId).slice(-12);
    $('#drawerTitle').textContent = podId;
    $('#drawerBody').innerHTML = `
      <div class="drawer-kv"><b>工作负载</b> ${p.workload} ${p.version}</div>
      <div class="drawer-kv"><b>节点</b> ${p.node || '—'}</div>
      <div class="drawer-kv"><b>阶段</b> ${p.phase} ${p.ready ? '(Ready)' : ''}</div>
      <div class="drawer-kv"><b>资源</b> CPU ${p.cpuUse.toFixed(2)}/${p.cpuLim} · Mem ${Math.round(p.memUse)}/${p.memLim} Mi</div>
      <div class="drawer-kv"><b>探针</b> ${p.ready ? 'Readiness OK' : '未就绪'}</div>
      <div class="drawer-kv"><b>重启</b> ${p.restarts}</div>
      <h3 style="font-size:12px;margin:12px 0 6px">专属事件</h3>
      <div class="evt-log" style="height:100px">${podEvents.map((e) => `<div class="evt-line norm">${e.message}</div>`).join('')}</div>
    `;
    $('#podDrawer').classList.add('is-open');
    $('#podDrawer').setAttribute('aria-hidden', 'false');
  }

  function closeDrawer() {
    $('#podDrawer').classList.remove('is-open');
    $('#podDrawer').setAttribute('aria-hidden', 'true');
  }

  function renderHeavy(snap) {
    renderNodes(snap);
    renderPending(snap);
    renderEvents(snap);
    drawCharts(snap);
  }

  function loop(ts) {
    if (!ui.lastFrame) ui.lastFrame = ts;
    let dt = Math.min(0.05, (ts - ui.lastFrame) / 1000) * ui.speed;
    ui.lastFrame = ts;
    sim.step(dt);
    ui.animPackets.forEach((p) => {
      p.t += dt;
    });
    ui.animPackets = ui.animPackets.filter((p) => p.t < p.dur);
    if (Math.random() < dt * 8) spawnVisualPackets();
    const snap = sim.snapshot();
    renderHeader(snap);
    renderIngress();
    ui.domAccum += dt;
    if (ui.domAccum >= 0.22) {
      ui.domAccum = 0;
      renderHeavy(snap);
    }
    requestAnimationFrame(loop);
  }

  $('#wlForm').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const name = String(fd.get('name')).trim();
    if (!name) return;
    sim.applyWorkloadSpec(name, {
      replicas: Number(fd.get('replicas')),
      version: fd.get('version'),
      cpuReq: Number(fd.get('cpuReq')),
      cpuLim: Number(fd.get('cpuLim')),
      memReq: Number(fd.get('memReq')),
      memLim: Number(fd.get('memLim'))
    });
    fillSelects();
  });

  $('#hpaForm').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    sim.configureHPA(fd.get('wl'), {
      enabled: ev.target.querySelector('[name=enabled]').checked,
      min: Number(fd.get('min')),
      max: Number(fd.get('max')),
      targetCpu: Number(fd.get('target')),
      cooldown: Number(fd.get('cooldown'))
    });
  });
  $('#hpaForm').querySelector('[name=target]').addEventListener('input', (e) => {
    $('#hpaTargetLbl').textContent = `${Math.round(Number(e.target.value) * 100)}%`;
  });

  $('#btnRoll').addEventListener('click', () => {
    const form = $('#rollForm');
    const fd = new FormData(form);
    sim.startRollingUpdate(fd.get('wl'), fd.get('ver'), Number(fd.get('surge')), Number(fd.get('unavail')));
  });

  document.querySelectorAll('.canary-btns .btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const wl = $('#canaryWl').value;
      const w = sim.workloads.get(wl);
      if (!w) return;
      const weight = Number(btn.dataset.w);
      const stable = w.version === 'v2' ? 'v1' : w.version;
      const canary = stable === 'v1' ? 'v2' : 'v1';
      sim.setCanary(wl, stable, canary, weight);
    });
  });
  $('#btnPromote').addEventListener('click', () => sim.promoteCanary());
  $('#btnRollback').addEventListener('click', () => sim.rollbackCanary());

  $('#btnKillNode2').addEventListener('click', () => sim.chaosKillNode2());
  $('#btnRecoverNode2').addEventListener('click', () => sim.recoverNode2(0.5));
  $('#btnOOM').addEventListener('click', () => {
    if (ui.selectedPod) sim.chaosOOM(ui.selectedPod);
  });
  $('#btnClearOOM').addEventListener('click', () => sim.clearOOM());
  $('#btnSpike').addEventListener('click', () => sim.chaosTrafficSpike(5, 14));

  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.remove('is-active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('is-active'));
      tab.classList.add('is-active');
      document.getElementById(`tab-${tab.dataset.tab}`).classList.add('is-active');
    });
  });

  document.querySelectorAll('.chip-filter').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.chip-filter').forEach((c) => c.classList.remove('is-active'));
      chip.classList.add('is-active');
      ui.evtFilter = chip.dataset.filter;
    });
  });

  $('#evtCmd').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const v = e.target.value.trim().toLowerCase();
  if (v.includes('node')) ui.evtFilter = 'node';
    else if (v.includes('pod')) ui.evtFilter = 'pod';
    else if (v.includes('event')) ui.evtFilter = 'event';
    else ui.evtFilter = 'all';
    document.querySelectorAll('.chip-filter').forEach((c) => {
      c.classList.toggle('is-active', c.dataset.filter === ui.evtFilter);
    });
    if (ui.selectedPod && v.includes('describe')) openDrawer(ui.selectedPod);
    e.target.value = '';
  });

  $('#drawerClose').addEventListener('click', closeDrawer);

  nodesGrid.addEventListener('click', (e) => {
    const card = e.target.closest('.pod-card');
    if (!card) return;
    ui.selectedPod = card.dataset.pod;
    openDrawer(ui.selectedPod);
  });

  globalThis.K8sChaos = {
    sim,
    state: () => sim.snapshot(),
    ui: () => ({ ...ui }),
    openPod(id) {
      ui.selectedPod = id;
      openDrawer(id);
    }
  };

  fillSelects();
  renderPresets();
  for (let i = 0; i < 40; i++) sim.step(0.05);
  renderHeavy(sim.snapshot());
  requestAnimationFrame(loop);
})();