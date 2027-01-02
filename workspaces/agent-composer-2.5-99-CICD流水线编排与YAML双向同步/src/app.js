(function () {
  'use strict';

  const DEFAULT_YAML = `pipeline: "微服务 Core API 发布流水线"
stages:
  - prepare
  - verify
  - package
  - staging
  - gate
  - production

jobs:
  checkout:
    stage: prepare
    retry: 1
    timeout: 30s
    script:
      - git fetch --depth=1 origin main
      - git checkout -f $CI_COMMIT_SHA

  eslint:
    stage: verify
    needs: [checkout]
    retry: 0
    script:
      - npm ci --prefer-offline
      - npx eslint src/ --max-warnings=0

  unit_tests:
    stage: verify
    needs: [checkout]
    retry: 2
    script:
      - npx vitest run --coverage

  security_scan:
    stage: verify
    needs: [checkout]
    script:
      - trivy fs --severity HIGH,CRITICAL .

  build_docker:
    stage: package
    needs: [eslint, unit_tests, security_scan]
    retry: 1
    script:
      - docker buildx build -t registry.pipeops.io/core-api:v2.15.0 .
      - docker push registry.pipeops.io/core-api:v2.15.0

  deploy_staging:
    stage: staging
    needs: [build_docker]
    script:
      - helm upgrade --install core-api ./charts/core-api -n staging

  approve_prod:
    stage: gate
    needs: [deploy_staging]
    manual: true
    script:
      - echo "Production gate approved"
      - pipeops audit record --env=production

  canary_rollout:
    stage: production
    needs: [approve_prod]
    script:
      - pipeops rollout set-weight core-api --canary=20%
      - pipeops metrics check --slo="5xx<0.5%,p99<250ms"
      - pipeops rollout set-weight core-api --canary=100%

  prod_verify:
    stage: production
    needs: [canary_rollout]
    script:
      - curl -fsS https://api.pipeops.internal/healthz
`;

  const yamlApi = window.PipeOpsYaml;
  const engineFactory = window.PipeOpsEngine.createRunner(yamlApi);
  const JobStatus = window.PipeOpsEngine.JobStatus;
  const FaultMode = window.PipeOpsEngine.FaultMode;

  engineFactory.setBuildNo(100);

  const el = id => document.getElementById(id);
  const yamlInput = el('yamlInput');
  const lineGutter = el('lineGutter');
  const yamlHighlight = el('yamlHighlight');
  const yamlError = el('yamlError');
  const pipelineTitle = el('pipelineTitle');
  const dagNodes = el('dagNodes');
  const dagSvg = el('dagSvg');
  const logFooter = el('logFooter');
  const logView = el('logView');
  const logJobTitle = el('logJobTitle');
  const historyList = el('historyList');
  const faultSelect = el('faultSelect');
  const btnRun = el('btnRun');
  const btnRetryFailed = el('btnRetryFailed');
  const jobModal = el('jobModal');
  const jobForm = el('jobForm');
  const jobStageSelect = el('jobStageSelect');

  let model = null;
  let syncLock = false;
  let selectedJob = null;
  let jobStates = {};
  let histories = [];
  let lastRunStates = null;
  let timerId = null;
  let editingJob = null;
  let autoApprove = false;

  const EDGE_COLORS = ['#38bdf8', '#818cf8', '#22c55e', '#f59e0b', '#f472b6'];

  function highlightYaml(text) {
    return text.split('\n').map(line => {
      const ci = line.indexOf('#');
      let code = ci >= 0 ? line.slice(0, ci) : line;
      const comment = ci >= 0 ? line.slice(ci) : '';
      const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      code = esc(code)
        .replace(/^(\s*)([a-zA-Z0-9_-]+)(:)/, '$1<span class="tok-key">$2</span>$3')
        .replace(/: ("[^"]*"|'[^']*')/, ': <span class="tok-str">$1</span>')
        .replace(/: (true|false)\b/, ': <span class="tok-bool">$1</span>')
        .replace(/: (-?\d+)\b/, ': <span class="tok-num">$1</span>')
        .replace(/(- )("[^"]*"|'[^']*')/, '$1<span class="tok-str">$2</span>');
      const cHtml = comment ? `<span class="tok-comment">${esc(comment)}</span>` : '';
      return code + cHtml;
    }).join('\n');
  }

  function updateGutter(text) {
    const n = text.split('\n').length;
    lineGutter.textContent = '';
    lineGutter.innerHTML = Array.from({ length: n }, (_, i) => i + 1).join('\n');
  }

  function applyYamlToModel(text) {
    const r = yamlApi.parsePipelineYaml(text);
    if (!r.ok) {
      yamlError.hidden = false;
      yamlError.textContent = `行 ${r.line}: ${r.error}`;
      yamlInput.classList.add('yaml-error-line');
      return false;
    }
    yamlError.hidden = true;
    yamlInput.classList.remove('yaml-error-line');
    model = r.pipeline;
    pipelineTitle.textContent = model.pipeline;
    renderDag();
    return true;
  }

  function onYamlInput() {
    if (syncLock) return;
    const text = yamlInput.value;
    updateGutter(text);
    yamlHighlight.innerHTML = highlightYaml(text);
    yamlHighlight.scrollTop = yamlInput.scrollTop;
    applyYamlToModel(text);
  }

  function pushYamlFromModel() {
    if (!model) return;
    syncLock = true;
    const text = yamlApi.serializePipeline(model);
    yamlInput.value = text;
    updateGutter(text);
    yamlHighlight.innerHTML = highlightYaml(text);
    syncLock = false;
    applyYamlToModel(text);
  }

  function layoutJobs() {
    const stages = model.stages.length ? model.stages : [...new Set(Object.values(model.jobs).map(j => j.stage))];
    const positions = {};
    const stageJobMap = {};
    for (const st of stages) stageJobMap[st] = [];
    for (const name of Object.keys(model.jobs).sort()) {
      const job = model.jobs[name];
      const st = stages.includes(job.stage) ? job.stage : stages[0];
      stageJobMap[st].push(name);
    }
    let y = 24;
    const cardW = 148;
    const cardH = 118;
    const gapX = 14;
    const gapY = 28;
    const leftPad = 108;
    let maxRight = 800;
    for (const st of stages) {
      const names = stageJobMap[st] || [];
      if (!names.length) continue;
      let x = leftPad;
      const rowY = y;
      for (const name of names) {
        positions[name] = { x, y: rowY, w: cardW, h: cardH, stage: st };
        x += cardW + gapX;
        maxRight = Math.max(maxRight, x + 40);
      }
      y += cardH + gapY;
    }
    return { positions, width: maxRight, height: y + 40 };
  }

  function renderDag() {
    if (!model) return;
    dagNodes.innerHTML = '';
    dagNodes.style.position = 'relative';
    const { positions, width, height } = layoutJobs();
    dagNodes.style.minWidth = width + 'px';
    dagNodes.style.minHeight = height + 'px';
    dagSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    dagSvg.innerHTML = '';

    const stages = model.stages.length ? model.stages : [...new Set(Object.values(model.jobs).map(j => j.stage))];
    const byStage = {};
    for (const st of stages) byStage[st] = [];
    for (const [name, job] of Object.entries(model.jobs)) {
      (byStage[job.stage] || byStage[stages[0]]).push(name);
    }

    for (const st of stages) {
      const names = byStage[st] || [];
      if (!names.length) continue;
      const p0 = positions[names[0]];
      const label = document.createElement('div');
      label.className = 'stage-label';
      label.textContent = st;
      label.style.position = 'absolute';
      label.style.left = '4px';
      label.style.top = (p0 ? p0.y + 12 : 0) + 'px';
      dagNodes.appendChild(label);
    }

    for (const [name, job] of Object.entries(model.jobs)) {
      const p = positions[name];
      if (!p) continue;
      const card = buildJobCard(name, job);
      card.style.position = 'absolute';
      card.style.left = p.x + 'px';
      card.style.top = p.y + 'px';
      dagNodes.appendChild(card);
    }

    let ei = 0;
    for (const [name, job] of Object.entries(model.jobs)) {
      const to = positions[name];
      if (!to) continue;
      for (const dep of job.needs) {
        const from = positions[dep];
        if (!from) continue;
        const x1 = from.x + from.w / 2;
        const y1 = from.y + from.h;
        const x2 = to.x + to.w / 2;
        const y2 = to.y;
        const my = (y1 + y2) / 2;
        const d = `M ${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2}`;
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', d);
        path.setAttribute('class', 'edge-path');
        path.setAttribute('stroke', EDGE_COLORS[ei++ % EDGE_COLORS.length]);
        dagSvg.appendChild(path);
      }
    }
  }

  function fmtTime(ms) {
    if (!ms || ms < 0) return '0.0s';
    return (ms / 1000).toFixed(1) + 's';
  }

  function statusLabel(st) {
    const map = {
      IDLE: '待命', QUEUED: '排队', RUNNING: '运行中', WAITING_MANUAL: '待审批',
      SUCCESS: '成功', FAILED: '失败', SKIPPED: '跳过', RETRYING: '重试中',
    };
    return map[st] || st;
  }

  function buildJobCard(name, job) {
    const card = document.createElement('div');
    card.className = 'job-card' + (selectedJob === name ? ' selected' : '');
    card.dataset.job = name;
    card.dataset.testid = 'job-card';
    const st = jobStates[name] || { status: JobStatus.IDLE, elapsed: 0 };
    card.innerHTML = `
      <div class="job-name">${name}</div>
      <div class="job-meta">${job.manual ? '<span>manual</span>' : ''}${job.retry ? `<span>retry:${job.retry}</span>` : ''}</div>
      <div class="job-status" data-status="${st.status}">
        ${st.status === JobStatus.RUNNING ? '<div class="spinner"></div>' : `<span class="status-dot status-${st.status}"></span>`}
        <span>${statusLabel(st.status)}</span>
        <span class="job-timer">${fmtTime(st.elapsed)}</span>
      </div>
    `;
    const actions = document.createElement('div');
    actions.className = 'job-actions';
    if (st.status === JobStatus.WAITING_MANUAL) {
      const ap = document.createElement('button');
      ap.className = 'btn-approve';
      ap.textContent = '批准上线';
      ap.dataset.testid = 'btn-approve';
      ap.onclick = e => { e.stopPropagation(); engineFactory.approveManual(name); };
      actions.appendChild(ap);
    }
    const edit = document.createElement('button');
    edit.textContent = '编辑';
    edit.onclick = e => { e.stopPropagation(); openJobModal(name); };
    actions.appendChild(edit);
    card.appendChild(actions);
    card.onclick = () => selectJob(name);
    return card;
  }

  function selectJob(name) {
    selectedJob = name;
    logFooter.classList.remove('collapsed');
    logJobTitle.textContent = `日志 — ${name}`;
    renderDag();
    refreshLogView();
  }

  function ansiToHtml(text) {
    const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const parts = esc(text).split(/(\x1b\[[0-9;]*m)/);
    let html = '';
    let cur = '#e2e8f0';
    const colors = { 31: '#ef4444', 32: '#22c55e', 33: '#fbbf24', 36: '#22d3ee', 90: '#64748b' };
    for (const p of parts) {
      const m = p.match(/^\x1b\[(\d+)m$/);
      if (m) {
        const code = parseInt(m[1], 10);
        cur = code === 0 ? '#e2e8f0' : (colors[code] || cur);
        continue;
      }
      if (p) html += `<span style="color:${cur}">${p}</span>`;
    }
    return html;
  }

  function refreshLogView() {
    const q = (el('logSearch').value || '').trim().toLowerCase();
    const st = jobStates[selectedJob];
  const lines = st && st.logs ? st.logs : [];
    const filtered = q ? lines.filter(l => l.toLowerCase().includes(q)) : lines;
    logView.innerHTML = filtered.map(l => ansiToHtml(l)).join('\n');
    logView.scrollTop = logView.scrollHeight;
  }

  function tickTimers() {
    const now = Date.now();
    let dirty = false;
    for (const [name, st] of Object.entries(jobStates)) {
      if (st.status === JobStatus.RUNNING || st.status === JobStatus.WAITING_MANUAL || st.status === JobStatus.RETRYING) {
        if (st.startedAt) {
          st.elapsed = now - st.startedAt;
          dirty = true;
        }
      }
    }
    if (dirty) renderDag();
  }

  function openJobModal(name) {
    if (!model) return;
    editingJob = name || null;
    el('jobModalTitle').textContent = name ? `编辑 ${name}` : '添加 Job';
    jobStageSelect.innerHTML = '';
    const stages = model.stages.length ? model.stages : ['build'];
    stages.forEach(s => {
      const o = document.createElement('option');
      o.value = s;
      o.textContent = s;
      jobStageSelect.appendChild(o);
    });
    const f = jobForm;
    if (name && model.jobs[name]) {
      const j = model.jobs[name];
      f.name.value = name;
      f.name.disabled = true;
      f.stage.value = j.stage;
      f.needs.value = j.needs.join(', ');
      f.manual.checked = j.manual;
      f.retry.value = j.retry;
      f.script.value = j.script.join('\n');
    } else {
      f.name.value = '';
      f.name.disabled = false;
      f.stage.value = stages[0];
      f.needs.value = '';
      f.manual.checked = false;
      f.retry.value = 0;
      f.script.value = 'echo "new job"';
    }
    jobModal.showModal();
  }

  jobForm.addEventListener('submit', ev => {
    if (ev.submitter && ev.submitter.value === 'cancel') return;
    ev.preventDefault();
    const fd = new FormData(jobForm);
    const name = String(fd.get('name') || '').trim();
    if (!/^[a-zA-Z0-9_]+$/.test(name)) return;
    const needs = String(fd.get('needs') || '').split(',').map(s => s.trim()).filter(Boolean);
    const job = {
      name,
      stage: fd.get('stage'),
      needs,
      manual: !!fd.get('manual'),
      retry: parseInt(fd.get('retry'), 10) || 0,
      timeout: '30m',
      allow_failure: false,
      script: String(fd.get('script') || '').split('\n').map(s => s.trim()).filter(Boolean),
    };
    if (!model) return;
    if (!editingJob && model.jobs[name]) {
      alert('Job 名称已存在');
      return;
    }
    model.jobs[name] = job;
    jobModal.close();
    pushYamlFromModel();
  });

  el('btnAddJob').onclick = () => openJobModal(null);

  function addHistory(h) {
    histories.unshift(h);
    if (histories.length > 12) histories.pop();
    renderHistory();
  }

  function renderHistory() {
    historyList.innerHTML = '';
    const maxD = Math.max(1, ...histories.flatMap(h => Object.values(h.durations || {})));
    histories.forEach((h, idx) => {
      const div = document.createElement('div');
      div.className = 'hist-item' + (idx === 0 ? ' active' : '');
      const dur = Object.values(h.durations || {}).reduce((a, b) => a + b, 0);
      div.innerHTML = `<div><strong>Build #${h.id}</strong> · ${h.pipeline}</div><div style="color:var(--muted)">${fmtTime(dur)} total${h.rollback ? ' · rollback' : ''}</div>`;
      const bars = document.createElement('div');
      bars.className = 'hist-bars';
      const cols = ['#38bdf8', '#818cf8', '#22c55e', '#f59e0b', '#ef4444', '#c084fc'];
      Object.entries(h.durations || {}).forEach(([jn], i) => {
        const b = document.createElement('div');
        b.className = 'hist-bar';
        b.style.flex = Math.max(1, h.durations[jn]) / maxD;
        b.style.background = cols[i % cols.length];
        b.title = `${jn}: ${fmtTime(h.durations[jn])}`;
        bars.appendChild(b);
      });
      div.appendChild(bars);
      historyList.appendChild(div);
    });
  }

  async function runPipeline(retryFailedOnly) {
    if (!model || engineFactory.getRunning()) return;
    btnRun.disabled = true;
    btnRetryFailed.disabled = true;
    const fault = faultSelect.value;
    const fast = !!window.PipeOps?.TEST_FAST;
    const result = await engineFactory.executePipeline(model, {
      fault,
      fast,
      retryFailedOnly,
      reuseStates: retryFailedOnly ? lastRunStates : null,
    });
    btnRun.disabled = false;
    if (result.ok) {
      jobStates = result.states;
      lastRunStates = result.states;
      const failed = Object.values(result.states).some(s => s.status === JobStatus.FAILED || s.status === JobStatus.SKIPPED);
      btnRetryFailed.disabled = !failed;
      addHistory(result.history);
    }
    renderDag();
    if (selectedJob) refreshLogView();
  }

  engineFactory.subscribe(ev => {
    if (autoApprove && ev.type === 'state' && ev.state.status === JobStatus.WAITING_MANUAL) {
      setTimeout(() => engineFactory.approveManual(ev.job), 30);
    }
    if (ev.type === 'state' && runningStatesUpdate(ev)) return;
    if (ev.type === 'log') {
      if (!jobStates[ev.job]) jobStates[ev.job] = { logs: [] };
      jobStates[ev.job].logs = jobStates[ev.job].logs || [];
      if (ev.line) jobStates[ev.job].logs.push(ev.line);
      if (selectedJob === ev.job) refreshLogView();
    }
    if (ev.type === 'build_start') {
      for (const n of Object.keys(model.jobs)) {
        if (!jobStates[n] || !jobStates[n].cached) {
          jobStates[n] = { status: JobStatus.IDLE, elapsed: 0, logs: jobStates[n]?.logs || [] };
        }
      }
    }
    if (ev.type === 'build_end') {
      jobStates = ev.states;
      renderDag();
    }
    if (ev.type === 'alert') showAlert(ev.message);
  });

  function runningStatesUpdate(ev) {
    jobStates[ev.job] = { ...jobStates[ev.job], ...ev.state, logs: ev.state.logs || jobStates[ev.job]?.logs || [] };
    renderDag();
    if (selectedJob === ev.job) refreshLogView();
    return true;
  }

  function showAlert(msg) {
    const b = document.createElement('div');
    b.className = 'alert-banner';
    b.textContent = msg;
    document.body.appendChild(b);
    setTimeout(() => b.remove(), 5000);
  }

  btnRun.onclick = () => runPipeline(false);
  btnRetryFailed.onclick = () => runPipeline(true);
  el('btnCopyLog').onclick = () => {
    const st = jobStates[selectedJob];
    const text = (st?.logs || []).join('\n').replace(/\x1b\[[0-9;]*m/g, '');
    navigator.clipboard.writeText(text);
  };
  el('btnCloseLog').onclick = () => logFooter.classList.add('collapsed');
  el('logSearch').oninput = refreshLogView;
  yamlInput.addEventListener('input', onYamlInput);
  yamlInput.addEventListener('scroll', () => { yamlHighlight.scrollTop = yamlInput.scrollTop; });

  yamlInput.value = DEFAULT_YAML;
  updateGutter(DEFAULT_YAML);
  yamlHighlight.innerHTML = highlightYaml(DEFAULT_YAML);
  applyYamlToModel(DEFAULT_YAML);
  logFooter.classList.add('collapsed');

  timerId = setInterval(tickTimers, 200);

  window.PipeOps = {
    getModel: () => model,
    getJobStates: () => jobStates,
    getHistories: () => histories,
    parsePipelineYaml: yamlApi.parsePipelineYaml,
    serializePipeline: yamlApi.serializePipeline,
    runPipeline: opts => engineFactory.executePipeline(model, opts),
    approveManual: n => engineFactory.approveManual(n),
    setYaml: text => { yamlInput.value = text; onYamlInput(); },
    TEST_FAST: false,
    set AUTO_APPROVE(v) { autoApprove = !!v; },
    get AUTO_APPROVE() { return autoApprove; },
    JobStatus,
    FaultMode,
  };
})();