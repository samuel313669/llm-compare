(function () {
  'use strict';

  const E = globalThis.__OS_ENGINE_EXPORT__;
  if (!E) throw new Error('OS engine not loaded');

  const COLORS = ['#5cb8ff', '#5ee4b5', '#ffc766', '#c084fc', '#ff6b7a', '#94a3b8', '#f472b6', '#a3e635'];
  const ALGOS = [
    { id: 'FCFS', label: 'FCFS' },
    { id: 'SJF', label: 'SJF' },
    { id: 'SRTF', label: 'SRTF' },
    { id: 'RR', label: 'RR' },
    { id: 'MLFQ', label: 'MLFQ' },
  ];

  const state = {
    processes: E.OS_CONST.DEFAULT_PROCESSES.map((p) => ({ ...p })),
    algorithm: 'FCFS',
    quantum: 2,
    schedule: null,
    ganttReveal: 1,
    ganttTimer: null,
    compare: null,
    banker: {
      names: E.DEFAULT_BANKER.names.slice(),
      allocation: E.DEFAULT_BANKER.allocation.map((r) => r.slice()),
      max: E.DEFAULT_BANKER.max.map((r) => r.slice()),
      available: E.DEFAULT_BANKER.available.slice(),
      animStep: 0,
      lastResult: null,
    },
    mem: {
      refs: E.OS_CONST.BELADY_SEQUENCE.join(', '),
      frames: 4,
      tlbSize: 4,
      paging: null,
      refIndex: 0,
      memSys: null,
      vaQueue: [],
    },
  };

  const $ = (id) => document.getElementById(id);

  function pidColor(pid) {
    if (pid == null) return '#2a3444';
    const m = /^P(\d+)/i.exec(String(pid));
    const i = m ? parseInt(m[1], 10) : String(pid).length;
    return COLORS[i % COLORS.length];
  }

  function readProcessesFromDom() {
    const rows = [...$('procBody').querySelectorAll('tr')];
    state.processes = rows.map((tr, idx) => {
      const inputs = tr.querySelectorAll('input');
      const idInp = tr.querySelector('[data-field="id"]');
      return {
        id: idInp ? idInp.value : `P${idx}`,
        arrival: Number(inputs[0]?.value) || 0,
        burst: Number(inputs[1]?.value) || 1,
        priority: Number(inputs[2]?.value) || 0,
      };
    });
    if (!state.processes.length) state.processes = E.OS_CONST.DEFAULT_PROCESSES.map((p) => ({ ...p }));
  }

  function renderProcessTable() {
    const tbody = $('procBody');
    tbody.innerHTML = '';
    state.processes.forEach((p, i) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><input data-field="id" class="mono" value="${p.id}" /></td>
        <td><input type="number" min="0" value="${p.arrival}" /></td>
        <td><input type="number" min="1" value="${p.burst}" /></td>
        <td><input type="number" value="${p.priority}" /></td>
        <td><button type="button" class="del" data-i="${i}">×</button></td>`;
      tbody.appendChild(tr);
    });
    tbody.querySelectorAll('input').forEach((inp) => inp.addEventListener('change', () => { readProcessesFromDom(); recomputeSched(); }));
    tbody.querySelectorAll('.del').forEach((btn) =>
      btn.addEventListener('click', () => {
        state.processes.splice(Number(btn.dataset.i), 1);
        renderProcessTable();
        recomputeSched();
      })
    );
  }

  function runScheduler() {
    const procs = E.normalizeProcesses(state.processes);
    let res;
    switch (state.algorithm) {
      case 'SJF':
        res = E.scheduleSJF(procs);
        break;
      case 'SRTF':
        res = E.scheduleSRTF(procs);
        break;
      case 'RR':
        res = E.scheduleRR(procs, state.quantum);
        break;
      case 'MLFQ':
        res = E.scheduleMLFQ(procs);
        break;
      default:
        res = E.scheduleFCFS(procs);
    }
    state.schedule = res;
    state.compare = E.compareAllSchedulers(procs, state.quantum);
    return res;
  }

  function fmt(n) {
    return Number(n).toFixed(2);
  }

  function updateSchedMetrics() {
    const m = state.schedule?.metrics;
    if (!m) return;
    $('schedMetrics').textContent =
      `平均周转 ${fmt(m.avgTurnaround)} · 等待 ${fmt(m.avgWaiting)} · 带权周转 ${fmt(m.avgWeightedTurnaround)} · CPU 利用率 ${(m.cpuUtilization * 100).toFixed(1)}% · 上下文切换 ${m.contextSwitches}`;
  }

  function drawGantt(reveal) {
    const canvas = $('ganttCanvas');
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width;
    const h = canvas.height;
    canvas.style.height = h / dpr + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const lw = w / dpr;
    const lh = h / dpr;
    ctx.clearRect(0, 0, lw, lh);
    const sch = state.schedule;
    if (!sch) return;
    const makespan = sch.metrics.makespan || 1;
    const maxReveal = makespan * reveal;
    const left = 48;
    const right = lw - 12;
    const top = 28;
    const barH = 36;
    const scale = (right - left) / makespan;

    ctx.fillStyle = '#8a9db3';
    ctx.font = '11px sans-serif';
    ctx.fillText(sch.algorithm + (sch.quantum ? ` (q=${sch.quantum})` : ''), left, 16);

    for (const seg of sch.segments) {
      if (seg.start >= maxReveal) continue;
      const end = Math.min(seg.end, maxReveal);
      const x = left + seg.start * scale;
      const sw = Math.max(1, (end - seg.start) * scale);
      ctx.fillStyle = pidColor(seg.pid);
      ctx.globalAlpha = seg.pid == null ? 0.25 : 0.85;
      ctx.fillRect(x, top, sw, barH);
      ctx.globalAlpha = 1;
      if (seg.pid && sw > 20) {
        ctx.fillStyle = '#0b0f16';
        ctx.font = '10px sans-serif';
        ctx.fillText(seg.pid, x + 4, top + barH / 2 + 4);
      }
    }

    ctx.strokeStyle = 'rgba(110,155,200,0.3)';
    ctx.beginPath();
    ctx.moveTo(left, top + barH + 8);
    ctx.lineTo(right, top + barH + 8);
    ctx.stroke();
    for (let t = 0; t <= makespan; t++) {
      const x = left + t * scale;
      ctx.strokeStyle = 'rgba(110,155,200,0.15)';
      ctx.beginPath();
      ctx.moveTo(x, top + barH + 4);
      ctx.lineTo(x, top + barH + 14);
      ctx.stroke();
      if (t % Math.max(1, Math.ceil(makespan / 12)) === 0) {
        ctx.fillStyle = '#8a9db3';
        ctx.font = '9px monospace';
        ctx.fillText(String(t), x - 3, top + barH + 26);
      }
    }

    canvas._ganttHit = { left, scale, top, barH, segments: sch.segments };
  }

  function drawCompare() {
    const canvas = $('compareCanvas');
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const cmp = state.compare;
    if (!cmp) return;
    const metrics = ['avgTurnaround', 'avgWaiting', 'avgWeightedTurnaround'];
    const labels = ['平均周转', '平均等待', '带权周转'];
    const algos = cmp.algorithms;
    const padL = 44;
    const padB = 28;
    const chartW = w - padL - 12;
    const chartH = h - padB - 20;
    let maxV = 1;
    for (const a of algos) for (const mk of metrics) maxV = Math.max(maxV, cmp.results[a].metrics[mk]);
    const groupW = chartW / algos.length;
    const barW = groupW / (metrics.length + 1);
    algos.forEach((a, ai) => {
      const gx = padL + ai * groupW;
      metrics.forEach((mk, mi) => {
        const v = cmp.results[a].metrics[mk];
        const bh = (v / maxV) * chartH;
        ctx.fillStyle = COLORS[mi];
        ctx.fillRect(gx + mi * barW, 20 + chartH - bh, barW * 0.85, bh);
      });
      ctx.fillStyle = '#8a9db3';
      ctx.font = '9px sans-serif';
      ctx.fillText(a, gx, h - 8);
    });
    ctx.fillStyle = '#8a9db3';
    ctx.font='10px sans-serif';
    ctx.fillText('五算法同数据集对比（三色柱 = 周转/等待/带权）', padL, 12);
  }

  function recomputeSched() {
    readProcessesFromDom();
    runScheduler();
    state.ganttReveal = 1;
    updateSchedMetrics();
    drawGantt(1);
    drawCompare();
  }

  function setupAlgoSeg() {
    const seg = $('algoSeg');
    seg.innerHTML = '';
    ALGOS.forEach((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'seg-btn' + (state.algorithm === a.id ? ' is-on' : '');
      b.textContent = a.label;
      b.dataset.algo = a.id;
      b.addEventListener('click', () => {
        state.algorithm = a.id;
        seg.querySelectorAll('.seg-btn').forEach((x) => x.classList.toggle('is-on', x.dataset.algo === a.id));
        recomputeSched();
      });
      seg.appendChild(b);
    });
  }

  function renderBankerMatrices(highlightIdx) {
    const el = $('bankerMatrices');
    const need = E.bankerNeed(state.banker.allocation, state.banker.max);
    const resNames = ['A', 'B', 'C'];
    let html = '<table><caption>Allocation</caption><tr><th></th>';
    resNames.forEach((r) => { html += `<th>${r}</th>`; });
    html += '</tr>';
    state.banker.names.forEach((name, i) => {
      html += `<tr class="${highlightIdx === i ? 'hl' : ''}"><th>${name}</th>`;
      state.banker.allocation[i].forEach((v) => { html += `<td>${v}</td>`; });
      html += '</tr>';
    });
    html += '</table><table><caption>Max / Need</caption><tr><th></th>';
    resNames.forEach((r) => { html += `<th>${r}</th>`; });
    html += '</tr>';
    state.banker.names.forEach((name, i) => {
      html += `<tr><th>${name}</th>`;
      need[i].forEach((v) => { html += `<td>${v}</td>`; });
      html += '</tr>';
    });
    html += '</table><p class="mono">Available: ' + state.banker.available.join(', ') + '</p>';
    el.innerHTML = html;
  }

  function setupBanker() {
    const sel = $('bankerPid');
    sel.innerHTML = state.banker.names.map((n, i) => `<option value="${i}">${n}</option>`).join('');
    const reqBox = $('bankerReqInputs');
    reqBox.innerHTML = [0, 1, 2].map((i) => `<input type="number" min="0" id="req${i}" value="0" />`).join('');
    renderBankerMatrices(-1);
  }

  function runBankerSafe(animate) {
    const res = E.bankerFindSafeSequence(state.banker.allocation, state.banker.max, state.banker.available);
    state.banker.lastResult = res;
    const names = state.banker.names;
    if (res.safe) {
      const seq = res.sequence.map((i) => names[i]).join(' → ');
      $('bankerResult').textContent = `系统安全 · 安全序列：${seq}`;
      $('bankerResult').style.color = 'var(--ok)';
    } else {
      $('bankerResult').textContent = '未找到安全序列，系统处于不安全状态';
      $('bankerResult').style.color = 'var(--danger)';
    }
    const stepsEl = $('bankerSteps');
    stepsEl.innerHTML = '';
    const steps = res.steps.filter((s) => s.type === 'select');
    let i = 0;
    function showStep() {
      renderBankerMatrices(steps[i]?.index ?? -1);
      stepsEl.textContent = steps[i] ? `选择 ${names[steps[i].index]} · Work=[${steps[i].work.join(',')}]` : '';
      i++;
      if (animate && i < steps.length) setTimeout(showStep, 450);
    }
    if (animate && steps.length) showStep();
    else renderBankerMatrices(steps[steps.length - 1]?.index ?? -1);
    return res;
  }

  function tryBankerRequest() {
    const idx = Number($('bankerPid').value);
    const req = [0, 1, 2].map((i) => Number($('req' + i).value) || 0);
    const st = state.banker;
    const out = E.bankerTryRequest(st, idx, req);
    if (out.ok) {
      $('bankerResult').textContent = `批准请求 · 仍安全 · 序列 ${out.sequence.map((i) => st.names[i]).join('→')}`;
      $('bankerResult').style.color = 'var(--ok)';
    } else {
      $('bankerResult').textContent = `拒绝：${out.reason}`;
      $('bankerResult').style.color = 'var(--warn)';
    }
    state.banker.lastResult = out;
  }

  function recomputePaging() {
    const refs = E.parsePageReferences($('refInput').value);
    state.mem.refs = $('refInput').value;
    state.mem.paging = E.comparePagingAlgorithms(refs, state.mem.frames);
    const p = state.mem.paging;
    const ematF = E.pagingEMATFromSim(p.FIFO, 0.7);
    $('memSummary').textContent =
      `FIFO 缺页 ${p.FIFO.faults} · LRU ${p.LRU.faults} · OPT ${p.OPT.faults} | EMAT(FIFO)≈${fmt(ematF)}`;
    renderPagingMatrix();
    updateBeladyBanner(refs);
    return state.mem.paging;
  }

  function updateBeladyBanner(refs) {
    const banner = $('beladyBanner');
    const isBelady = refs.length === 12 && refs.every((v, i) => v === E.OS_CONST.BELADY_SEQUENCE[i]);
    if (!isBelady) {
      banner.hidden = true;
      return;
    }
    const h = E.beladyFifoHighlight(refs, 3, 4);
    if (h.anomaly) {
      banner.textContent = h.message;
      banner.hidden = false;
    } else banner.hidden = true;
  }

  function renderPagingMatrix() {
    const root = $('pagingMatrix');
    const p = state.mem.paging;
    if (!p) return;
    let html = '<table><thead><tr><th>步</th><th>页</th>';
    ['FIFO', 'LRU', 'OPT'].forEach((a) => {
      for (let f = 0; f < state.mem.frames; f++) html += `<th>${a} F${f}</th>`;
      html += `<th>${a}</th>`;
    });
    html += '</tr></thead><tbody>';
    const len = p.FIFO.steps.length;
    for (let i = 0; i < len; i++) {
      html += `<tr><td class="step-head">${i + 1}</td><td>${p.FIFO.steps[i].page}</td>`;
      ['FIFO', 'LRU', 'OPT'].forEach((a) => {
        const st = p[a].steps[i];
        st.frames.forEach((v) => { html += `<td>${v == null ? '·' : v}</td>`; });
        html += `<td class="${st.hit ? 'hit' : 'fault'}">${st.hit ? '命中' : '缺页'}</td>`;
      });
      html += '</tr>';
    }
    html += '</tbody></table>';
    root.innerHTML = html;
  }

  function resetMemSys() {
    state.mem.memSys = E.createMemorySystem({ tlbSize: state.mem.tlbSize, frames: state.mem.frames });
    state.mem.refIndex = 0;
    $('addrTrace').innerHTML = '';
  }

  function stepAddressFromRefs() {
    if (!state.mem.memSys) resetMemSys();
    const refs = E.parsePageReferences($('refInput').value);
    if (state.mem.refIndex >= refs.length) state.mem.refIndex = 0;
    const vpn = refs[state.mem.refIndex];
    const va = (vpn << 12) | (parseInt($('vaInput').value, 16) & 0xfff);
    $('vaInput').value = '0x' + va.toString(16).toUpperCase();
    const fifoState = { queue: [] };
    const pager = (page, phys, free) => {
      if (free.length) return { pfn: free.shift() };
      const replacedVpn = phys[0];
      const pfn = 0;
      for (let i = 1; i < phys.length; i++) phys[i - 1] = phys[i];
      phys[phys.length - 1] = page;
      return { pfn: phys.length - 1, replacedVpn };
    };
    const out = state.mem.memSys.translateStep(va, pager);
    const traceEl = $('addrTrace');
    out.trace.forEach((step) => {
      const div = document.createElement('div');
      div.className = 'trace-step';
      if (step.stage === 'tlb-hit') div.classList.add('tlb-hit');
      if (step.stage === 'tlb-miss') div.classList.add('tlb-miss');
      if (step.stage === 'page-fault') div.classList.add('page-fault');
      div.textContent = JSON.stringify(step);
      traceEl.appendChild(div);
      traceEl.scrollTop = traceEl.scrollHeight;
    });
    state.mem.refIndex++;
  }

  function setupTabs() {
    $('mainTabs').querySelectorAll('.tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const id = tab.dataset.tab;
        $('mainTabs').querySelectorAll('.tab').forEach((t) => {
          t.classList.toggle('is-on', t === tab);
          t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
        });
        $('panelSched').classList.toggle('is-on', id === 'sched');
        $('panelSched').hidden = id !== 'sched';
        $('panelMem').classList.toggle('is-on', id === 'mem');
        $('panelMem').hidden = id !== 'mem';
        if (id === 'mem') recomputePaging();
      });
    });
  }

  function bindEvents() {
    $('btnAddProc').addEventListener('click', () => {
      const n = state.processes.length;
      state.processes.push({ id: `P${n}`, arrival: n, burst: 3, priority: 1 });
      renderProcessTable();
      recomputeSched();
    });
    $('btnRandProc').addEventListener('click', () => {
      state.processes = E.generateRandomProcesses(E.osCreateRng(Date.now() & 0xffff), 6);
      renderProcessTable();
      recomputeSched();
    });
    $('btnShortJob').addEventListener('click', () => {
      state.processes = E.shortJobBurstPreset();
      renderProcessTable();
      recomputeSched();
    });
    $('rngQuantum').addEventListener('input', (e) => {
      state.quantum = Number(e.target.value);
      $('lblQuantum').textContent = String(state.quantum);
      if (state.algorithm === 'RR') recomputeSched();
    });
    $('btnFullGantt').addEventListener('click', () => {
      state.ganttReveal = 1;
      drawGantt(1);
    });
    $('btnPlayGantt').addEventListener('click', () => {
      if (state.ganttTimer) clearInterval(state.ganttTimer);
      state.ganttReveal = 0;
      const span = state.schedule?.metrics?.makespan || 10;
      state.ganttTimer = setInterval(() => {
        state.ganttReveal += 0.08;
        drawGantt(state.ganttReveal / span);
        if (state.ganttReveal >= span) {
          clearInterval(state.ganttTimer);
          state.ganttTimer = null;
          state.ganttReveal = 1;
          drawGantt(1);
        }
      }, 40);
    });
    $('ganttCanvas').addEventListener('mousemove', (ev) => {
      const canvas = $('ganttCanvas');
      const hit = canvas._ganttHit;
      if (!hit) return;
      const rect = canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left - hit.left;
      const t = x / hit.scale;
      const seg = hit.segments.find((s) => t >= s.start && t < s.end);
      if (seg) {
        $('ganttTip').textContent =
          `${seg.pid ?? 'IDLE'} · [${seg.start}, ${seg.end}) · 切换 ${state.schedule.metrics.contextSwitches}`;
      }
    });
    $('btnBankerSafe').addEventListener('click', () => runBankerSafe(true));
    $('btnBankerRequest').addEventListener('click', tryBankerRequest);
    $('refInput').addEventListener('change', recomputePaging);
    $('btnRefBelady').addEventListener('click', () => {
      $('refInput').value = E.OS_CONST.BELADY_SEQUENCE.join(', ');
      recomputePaging();
    });
    $('btnRefLocality').addEventListener('click', () => {
      $('refInput').value = E.generateWorkloadSequences('locality').join(', ');
      recomputePaging();
    });
    $('frameSeg').querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('frameSeg').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('is-on', b === btn));
        state.mem.frames = Number(btn.dataset.frames);
        resetMemSys();
        recomputePaging();
      });
    });
    $('rngTlb').addEventListener('input', (e) => {
      state.mem.tlbSize = Number(e.target.value);
      $('lblTlb').textContent = String(state.mem.tlbSize);
      resetMemSys();
    });
    $('btnStepAddr').addEventListener('click', stepAddressFromRefs);
    $('btnResetMem').addEventListener('click', resetMemSys);
  }

  function init() {
    setupTabs();
    setupAlgoSeg();
    renderProcessTable();
    setupBanker();
    recomputeSched();
    $('refInput').value = E.OS_CONST.BELADY_SEQUENCE.join(', ');
    recomputePaging();
    resetMemSys();
    bindEvents();
  }

  globalThis.OSKernelLab = {
    state: () => ({
      processes: state.processes.slice(),
      algorithm: state.algorithm,
      schedule: state.schedule,
      compare: state.compare,
      banker: state.banker.lastResult,
      paging: state.mem.paging,
    }),
    recompute: recomputeSched,
    runBankerSafe: () => runBankerSafe(false),
    recomputePaging,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();