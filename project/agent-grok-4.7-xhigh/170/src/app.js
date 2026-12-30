(function () {
  'use strict';

  const ENG = globalThis.__TRACE_ENGINE_EXPORT__;
  const sim = new ENG.TraceMeshEngine();
  const $ = (id) => document.getElementById(id);

  let toastTimer = null;
  globalThis.__TRACE_UI_TOAST__ = function (msg, level) {
    const el = $('eventToast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'event-toast show ' + (level || 'info');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2800);
  };

  function fmtMs(ms) {
    if (!Number.isFinite(ms)) return '0ms';
    if (ms >= 1000) return (ms / 1000).toFixed(2) + 's';
    if (ms >= 100) return Math.round(ms) + 'ms';
    return ms.toFixed(ms < 10 ? 1 : 0) + 'ms';
  }

  function statusBadge(st) {
    const map = {
      ok: 'OK', slow: 'SLOW', error: 'ERR', timeout: 'TIMEOUT',
      pool_exhausted: 'POOL', cb_open: 'OPEN', rate_limited: '429', fallback: 'FALLBACK'
    };
    return map[st] || st;
  }

  function isErrorStatus(st) {
    return st === 'error' || st === 'timeout' || st === 'pool_exhausted' || st === 'cb_open';
  }

  function svcCardWidth() {
    return window.innerWidth < 720 ? 112 : (window.innerWidth < 1100 ? 140 : 168);
  }

  function bezier(t, a, b, c, d) {
    const u = 1 - t;
    return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
  }

  function resizeCanvas(canvas) {
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || canvas.parentElement.clientWidth;
    const h = canvas.clientHeight || canvas.parentElement.clientHeight;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }

  function buildTopologyDOM() {
    const nodesLayer = $('nodesLayer');
    const labels = $('edgeLabelsLayer');
    nodesLayer.innerHTML = '';
    labels.innerHTML = '';
    sim.serviceList.forEach(function (svc) {
      const card = document.createElement('div');
      card.className = 'svc-node';
      card.dataset.id = svc.id;
      card.innerHTML =
        '<div class="svc-head"><div><div class="svc-name">' + svc.name + '</div><div class="svc-en">' + svc.en + ' · :' + svc.port + '</div></div><i class="health-led"></i></div>' +
        '<div class="svc-meta"><span class="pool-txt">池 0/' + svc.pool + '</span><span class="q-txt">队列 0</span></div>' +
        '<div class="pool-bar"><i></i></div>' +
        '<div class="svc-meta"><span class="cpu-txt">CPU 8%</span><span class="qps-txt">0 rps</span></div>' +
        '<div class="cpu-bar"><i></i></div>';
      card.addEventListener('click', function () {
        sim.selectedServiceId = svc.id;
        $('scopeSelect').value = svc.id;
        applyScopeToSliders();
      });
      nodesLayer.appendChild(card);
      svc.el = card;
    });
    sim.edgeList.forEach(function (edge) {
      const pill = document.createElement('div');
      pill.className = 'edge-pill';
      pill.dataset.key = edge.key;
      pill.textContent = edge.from + '→' + edge.to;
      pill.addEventListener('click', function () {
        sim.selectedEdgeKey = edge.key;
      });
      labels.appendChild(pill);
      edge.pillEl = pill;
    });

    const scope = $('scopeSelect');
    sim.serviceList.forEach(function (svc) {
      if (svc.id === 'gateway') return;
      const opt = document.createElement('option');
      opt.value = svc.id;
      opt.textContent = svc.name + ' 线程池';
      scope.appendChild(opt);
    });
  }

  function layoutTopology() {
    const pane = $('topologyPane');
    const w = pane.clientWidth;
    const h = pane.clientHeight;
    const canvas = $('topoCanvas');
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';

    const cardW = svcCardWidth();
    const colX = [
      Math.max(cardW / 2 + 10, w * 0.16),
      w * 0.50,
      Math.min(w - cardW / 2 - 10, w * 0.84)
    ];
    sim.serviceList.forEach(function (svc) {
      const x = colX[svc.tier];
      const y = 78 + ((h - 110) * (svc.row / 3.4));
      svc.el.style.left = x + 'px';
      svc.el.style.top = y + 'px';
    });

    sim.edgeList.forEach(function (edge) {
      const a = sim.services.get(edge.from);
      const b = sim.services.get(edge.to);
      const x1 = a.el.offsetLeft;
      const y1 = a.el.offsetTop;
      const x2 = b.el.offsetLeft;
      const y2 = b.el.offsetTop;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2 + edge.curve;
      edge.geom.x1 = x1; edge.geom.y1 = y1;
      edge.geom.x2 = x2; edge.geom.y2 = y2;
      edge.geom.cx1 = mx; edge.geom.cy1 = y1 + edge.curve * 0.3;
      edge.geom.cx2 = mx; edge.geom.cy2 = y2 + edge.curve * 0.3;
      edge.geom.lx = bezier(0.5, x1, edge.geom.cx1, edge.geom.cx2, x2);
      edge.geom.ly = bezier(0.5, y1, edge.geom.cy1, edge.geom.cy2, y2);
      if (edge.pillEl) {
        edge.pillEl.style.left = edge.geom.lx + 'px';
        edge.pillEl.style.top = edge.geom.ly + 'px';
      }
    });
  }

  function particleColor(p) {
    if (p.isErr) return '#ef4444';
    if (p.isRl) return '#c084fc';
    if (p.status === 'cb_open') return '#f97316';
    if (p.status === 'fallback') return '#38bdf8';
    if (p.isWarn) return '#f59e0b';
    return p.tColor;
  }

  function drawTopologyCanvas() {
    const canvas = $('topoCanvas');
    const sized = resizeCanvas(canvas);
    const ctx = sized.ctx;
    ctx.clearRect(0, 0, sized.w, sized.h);

    sim.edgeList.forEach(function (edge) {
      const g = edge.geom;
      const live = sim.edgeLive(edge);
      ctx.beginPath();
      ctx.moveTo(g.x1, g.y1);
      ctx.bezierCurveTo(g.cx1, g.cy1, g.cx2, g.cy2, g.x2, g.y2);
      if (edge.cbState === 'OPEN') ctx.strokeStyle = 'rgba(249,115,22,0.85)';
      else if (edge.cbState === 'HALF_OPEN') ctx.strokeStyle = 'rgba(250,204,21,0.8)';
      else if (live.avgMs > 400 || live.errs > 2) ctx.strokeStyle = 'rgba(239,68,68,0.7)';
      else ctx.strokeStyle = 'rgba(125, 168, 214, 0.38)';
      ctx.lineWidth = edge.key === sim.selectedEdgeKey ? 2.2 : 1.3;
      ctx.stroke();
    });

    sim.particles.forEach(function (p) {
      const g = p.edge.geom;
      const x = bezier(p.t, g.x1, g.cx1, g.cx2, g.x2);
      const y = bezier(p.t, g.y1, g.cy1, g.cy2, g.y2);
      const col = particleColor(p);
      ctx.beginPath();
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 10;
      ctx.arc(x, y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    });

    sim.pulses.forEach(function (u) {
      ctx.beginPath();
      ctx.strokeStyle = u.color;
      ctx.globalAlpha = Math.max(0, u.alpha);
      ctx.lineWidth = 1.4;
      ctx.arc(u.x, u.y, u.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
  }

  function refreshNodesAndEdges() {
    sim.serviceList.forEach(function (svc) {
      const health = sim.svcHealth(svc);
      const cap = sim.poolCapFor(svc, 'browse');
      const occ = cap ? svc.active / cap : 0;
      svc.el.className = 'svc-node' + (svc.id === sim.selectedServiceId ? ' selected' : '') +
        (health === 'critical' ? ' state-critical' : (health === 'degraded' ? ' state-degraded' : ''));
      svc.el.querySelector('.pool-txt').textContent = '池 ' + svc.active + '/' + cap;
      svc.el.querySelector('.q-txt').textContent = '队列 ' + svc.queue.length;
      svc.el.querySelector('.cpu-txt').textContent = 'CPU ' + Math.round(svc.cpuPct) + '%';
      const rps = (svc.recentReqs.length / 1.5).toFixed(1);
      svc.el.querySelector('.qps-txt').textContent = rps + ' rps';
      svc.el.querySelector('.pool-bar > i').style.width = Math.round(occ * 100) + '%';
      svc.el.querySelector('.cpu-bar > i').style.width = Math.round(svc.cpuPct) + '%';
    });

    sim.edgeList.forEach(function (edge) {
      const live = sim.edgeLive(edge);
      let cls = 'edge-pill';
      let txt = live.qps.toFixed(1) + '/s · ' + fmtMs(live.avgMs);
      if (edge.cbState === 'OPEN') {
        cls += ' open';
        txt = 'OPEN ' + Math.ceil(live.cbRemainMs / 1000) + 's';
      } else if (edge.cbState === 'HALF_OPEN') {
        cls += ' half';
        txt = 'HALF · ' + txt;
      } else if (live.errs > 0 || live.avgMs > 700) cls += ' err';
      else if (live.avgMs > 180) cls += ' warn';
      if (sim.globalCfg.rlEnabled && edge.from === 'gateway' && sim.services.get('gateway').tokens < 1) {
        txt += ' · RL';
      }
      edge.pillEl.className = cls;
      edge.pillEl.textContent = txt;
    });
  }

  function drawLineChart(canvasId, series, events) {
    const canvas = $(canvasId);
    if (!canvas) return;
    const wrap = canvas.parentElement;
    canvas.style.width = wrap.clientWidth + 'px';
    canvas.style.height = wrap.clientHeight + 'px';
    const sized = resizeCanvas(canvas);
    const ctx = sized.ctx;
    const w = sized.w;
    const h = sized.h;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(8,14,24,0.4)';
    ctx.fillRect(0, 0, w, h);
    const hist = sim.history;
    if (hist.length < 2) return;
    let maxV = 1;
    series.forEach(function (s) {
      hist.forEach(function (pt) { if (pt[s.key] > maxV) maxV = pt[s.key]; });
    });
    maxV *= 1.15;
    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      const y = (h - 8) * (i / 4) + 4;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    series.forEach(function (s) {
      ctx.beginPath();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1.5;
      hist.forEach(function (pt, i) {
        const x = (i / (hist.length - 1)) * (w - 4) + 2;
        const y = h - 4 - (pt[s.key] / maxV) * (h - 10);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
    const t0 = hist[0].t;
    const t1 = hist[hist.length - 1].t;
    (events || sim.chartEvents).forEach(function (ev) {
      if (ev.t < t0 || ev.t > t1 || t1 === t0) return;
      const x = ((ev.t - t0) / (t1 - t0)) * (w - 4) + 2;
      ctx.strokeStyle = ev.color || '#94a3b8';
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      ctx.setLineDash([]);
    });
  }

  function drawBucket() {
    const canvas = $('bucketCanvas');
    if (!canvas) return;
    canvas.style.width = '92px';
    canvas.style.height = '72px';
    const sized = resizeCanvas(canvas);
    const ctx = sized.ctx;
    const w = sized.w;
    const h = sized.h;
    ctx.clearRect(0, 0, w, h);
    const gw = sim.services.get('gateway');
    const cap = Math.max(1, sim.globalCfg.rlBurst);
    const fill = sim.globalCfg.rlEnabled ? gw.tokens / cap : 1;
    ctx.strokeStyle = '#64748b';
    ctx.strokeRect(18, 8, 56, 56);
    ctx.fillStyle = sim.globalCfg.rlEnabled ? 'rgba(192,132,252,0.75)' : 'rgba(56,189,248,0.35)';
    const fh = 54 * Math.max(0, Math.min(1, fill));
    ctx.fillRect(19, 9 + (54 - fh), 54, fh);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '10px sans-serif';
    ctx.fillText(sim.globalCfg.rlEnabled ? gw.tokens.toFixed(0) : 'OFF', 34, 40);
  }

  function drawAllCharts() {
    drawLineChart('chartLatency', [
      { key: 'p99', color: '#f59e0b' },
      { key: 'p95', color: '#38bdf8' },
      { key: 'p50', color: '#22c55e' }
    ]);
    drawLineChart('chartThroughput', [
      { key: 'rpsOk', color: '#22c55e' },
      { key: 'rpsFb', color: '#38bdf8' },
      { key: 'rpsRl', color: '#c084fc' },
      { key: 'rpsErr', color: '#ef4444' }
    ]);
    drawLineChart('chartError', [
      { key: 'errPct', color: '#ef4444' },
      { key: 'gwPoolPct', color: '#fb923c' }
    ]);
    drawBucket();
  }

  function updateComparisonUI() {
    const last = sim.history[sim.history.length - 1];
    if (!last) return;
    const total = last.rpsOk + last.rpsFb + last.rpsRl + last.rpsErr;
    const avail = total > 0 ? ((last.rpsOk + last.rpsFb) / total) * 100 : 100;
    $('cmpAvailCur').textContent = avail.toFixed(1) + '%';
    $('cmpAvailCur').className = 'cur ' + (avail >= 95 ? 'good' : (avail < 80 ? 'bad' : ''));
    $('cmpP99Cur').textContent = fmtMs(last.p99);
    $('cmpP99Cur').className = 'cur ' + (last.p99 <= 220 ? 'good' : (last.p99 >= 800 ? 'bad' : ''));
    $('cmpPoolCur').textContent = Math.round(last.gwPoolPct) + '%';
    $('cmpPoolCur').className = 'cur ' + (last.gwPoolPct <= 55 ? 'good' : (last.gwPoolPct >= 85 ? 'bad' : ''));
    if (sim.baselineSnapshot) {
      $('cmpAvailOld').textContent = sim.baselineSnapshot.avail.toFixed(1) + '%';
      $('cmpP99Old').textContent = fmtMs(sim.baselineSnapshot.p99);
      $('cmpPoolOld').textContent = Math.round(sim.baselineSnapshot.poolPct) + '%';
      $('cmpTitle').textContent = '对比基准 · ' + sim.baselineSnapshot.label;
    }
  }

  function updateKpisAndComparison() {
    const last = sim.history[sim.history.length - 1];
    if (!last) return;
    const rps = last.rpsOk + last.rpsFb + last.rpsRl + last.rpsErr;
    $('kpiRps').textContent = rps.toFixed(1);
    $('kpiRpsSub').textContent = 'OK ' + last.rpsOk.toFixed(1) + ' / 拒 ' + (last.rpsRl + last.rpsErr).toFixed(1);
    $('kpiErr').textContent = last.errPct.toFixed(1) + '%';
    $('kpiErr').className = 'kpi-val ' + (last.errPct < 1 ? 'ok' : (last.errPct < 8 ? 'warn' : 'bad'));
    const fbPct = rps > 0 ? (last.rpsFb / rps) * 100 : 0;
    $('kpiFbSub').textContent = '降级 ' + fbPct.toFixed(1) + '%';
    $('kpiP99').textContent = fmtMs(last.p99);
    $('kpiP50Sub').textContent = 'P50 ' + fmtMs(last.p50);
    $('kpiHit').textContent = Math.round(last.hitRate) + '%';
    $('kpiHit').className = 'kpi-val ' + (last.hitRate >= 80 ? 'ok' : (last.hitRate >= 30 ? 'warn' : 'bad'));
    $('kpiPoolSub').textContent = 'GW 池 ' + Math.round(last.gwPoolPct) + '%';
    $('sloBurnVal').textContent = sim.lastSloBurn.toFixed(1) + 'x';
    $('sloBudgetVal').textContent = '预算 ' + sim.sloBudget.toFixed(0) + '%';
    updateComparisonUI();
    drawAllCharts();
  }
  globalThis.__TRACE_UI_METRICS__ = updateKpisAndComparison;

  function filteredTraces() {
    return sim.traceBuffer.filter(function (t) {
      if (sim.traceFilter === 'error') return isErrorStatus(t.status);
      if (sim.traceFilter === 'slow') return t.durationMs >= 280 || t.status === 'slow';
      if (sim.traceFilter === 'resilience') {
        return t.status === 'fallback' || t.status === 'cb_open' || t.status === 'rate_limited' ||
          t.spans.some(function (s) { return s.status === 'fallback' || s.status === 'cb_open' || s.status === 'rate_limited'; });
      }
      return true;
    });
  }

  function renderTraceList() {
    const pane = $('traceListPane');
    const list = filteredTraces();
    $('traceCountLbl').textContent = list.length + ' 条采样';
    pane.innerHTML = '';
    list.forEach(function (tr) {
      const item = document.createElement('div');
      item.className = 'trace-item' + (tr.traceId === sim.selectedTraceId ? ' selected' : '');
      item.innerHTML =
        '<div class="tr-top"><span class="tr-id">' + tr.traceId + '</span><span class="badge ' + tr.status + '">' + statusBadge(tr.status) + '</span></div>' +
        '<div class="tr-op">' + tr.op + '</div>' +
        '<div class="tr-top"><span>' + fmtMs(tr.durationMs) + '</span><span>' + tr.spans.length + ' spans</span></div>';
      item.addEventListener('click', function () {
        sim.selectedTraceId = tr.traceId;
        const rc = tr.spans.find(function (s) { return s.isRootCause; });
        sim.selectedSpanId = rc ? rc.spanId : (tr.spans[0] ? tr.spans[0].spanId : null);
        renderTraceList();
        renderWaterfall();
        renderInspector();
      });
      pane.appendChild(item);
    });
  }

  function spanDepth(trace, span) {
    let d = 0;
    let cur = span;
    const byId = {};
    trace.spans.forEach(function (s) { byId[s.spanId] = s; });
    while (cur && cur.parentSpanId && byId[cur.parentSpanId]) {
      d++;
      cur = byId[cur.parentSpanId];
      if (d > 8) break;
    }
    return d;
  }

  function renderWaterfall() {
    const trace = sim.traceBuffer.find(function (t) { return t.traceId === sim.selectedTraceId; }) || sim.traceBuffer[0];
    const rows = $('wfRows');
    const ruler = $('wfRulerTrack');
    if (!trace) {
      $('wfSummary').textContent = '等待采样首条链路...';
      rows.innerHTML = '';
      ruler.innerHTML = '';
      return;
    }
    sim.selectedTraceId = trace.traceId;
    $('wfSummary').textContent = trace.traceId + ' · ' + trace.op + ' · ' + fmtMs(trace.durationMs) +
      ' · ' + trace.spans.length + ' spans · HTTP ' + trace.httpCode +
      (trace.spans.some(function (s) { return s.isRootCause; }) ? ' · 根因已标记' : '');

    const total = Math.max(trace.durationMs, 1);
    ruler.innerHTML = '';
    const ticks = 6;
    for (let i = 0; i <= ticks; i++) {
      const tick = document.createElement('div');
      tick.className = 'wf-tick';
      tick.style.left = ((i / ticks) * 100) + '%';
      tick.textContent = fmtMs((total * i) / ticks);
      ruler.appendChild(tick);
    }

    const ordered = trace.spans.slice().sort(function (a, b) {
      if (a.startMs !== b.startMs) return a.startMs - b.startMs;
      return spanDepth(trace, a) - spanDepth(trace, b);
    });
    rows.innerHTML = '';
    ordered.forEach(function (span) {
      const depth = spanDepth(trace, span);
      const row = document.createElement('div');
      row.className = 'wf-row' + (span.spanId === sim.selectedSpanId ? ' selected' : '') + (span.isRootCause ? ' root-cause' : '');
      const name = document.createElement('div');
      name.className = 'wf-name';
      name.style.paddingLeft = (8 + depth * 10) + 'px';
      name.textContent = (sim.services.get(span.serviceId) ? sim.services.get(span.serviceId).name : span.serviceId) + ' · ' + span.operation;
      const track = document.createElement('div');
      track.className = 'wf-track';
      const left = (span.startMs / total) * 100;
      const width = Math.max(0.6, (span.durationMs / total) * 100);
      const bar = document.createElement('div');
      bar.className = 'span-bar ' + span.status + (sim.showCriticalPath && span.onCriticalPath ? ' critical-path' : '');
      bar.style.left = left + '%';
      bar.style.width = width + '%';
      track.appendChild(bar);
      if (span.backoffWaitMs > 0) {
        const gap = document.createElement('div');
        gap.className = 'span-bar-lbl';
        gap.style.left = Math.max(0, left - 8) + '%';
        gap.textContent = 'backoff ' + Math.round(span.backoffWaitMs) + 'ms';
        track.appendChild(gap);
      }
      if (span.status === 'timeout' && span.timedOutAtMs) {
        const cut = document.createElement('div');
        cut.className = 'timeout-cut';
        cut.style.left = Math.min(99, ((span.startMs + span.timedOutAtMs) / total) * 100) + '%';
        track.appendChild(cut);
      }
      const lbl = document.createElement('span');
      lbl.className = 'span-bar-lbl';
      lbl.style.left = Math.min(92, left + width + 0.6) + '%';
      lbl.textContent = fmtMs(span.durationMs) + (span.attempt ? ' · retry#' + span.attempt : '');
      track.appendChild(lbl);
      row.appendChild(name);
      row.appendChild(track);
      row.addEventListener('click', function () {
        sim.selectedSpanId = span.spanId;
        renderWaterfall();
        renderInspector();
      });
      rows.appendChild(row);
    });
  }

  function renderInspector() {
    const box = $('spanInspector');
    const trace = sim.traceBuffer.find(function (t) { return t.traceId === sim.selectedTraceId; });
    if (!trace) {
      box.innerHTML = '<div class="empty-hint">点击左侧追踪记录或任意 Span 查看元信息与调用堆栈</div>';
      return;
    }
    const span = trace.spans.find(function (s) { return s.spanId === sim.selectedSpanId; }) || trace.spans[0];
    if (!span) {
      box.innerHTML = '<div class="empty-hint">该链路暂无跨度</div>';
      return;
    }
    const svc = sim.services.get(span.serviceId);
    let html = '<div class="insp-title">' + (svc ? svc.name : span.serviceId) + (span.isRootCause ? ' · 根因' : '') + '</div>';
    html += '<div class="insp-kv">';
    const kv = [
      ['Span', span.spanId],
      ['操作', span.operation],
      ['耗时', fmtMs(span.durationMs)],
      ['HTTP', String(span.httpCode)],
      ['状态', span.status],
      ['重试', String(span.attempt)],
      ['排队', fmtMs(span.queueWaitMs)],
      ['熔断', span.cbState],
      ['线程池', span.poolSnap || '--'],
      ['缓存', span.cacheHit == null ? '--' : String(span.cacheHit)]
    ];
    kv.forEach(function (pair) {
      html += '<span>' + pair[0] + '</span><span>' + pair[1] + '</span>';
    });
    Object.keys(span.tags || {}).forEach(function (k) {
      html += '<span>' + k + '</span><span>' + span.tags[k] + '</span>';
    });
    html += '</div>';
    if (span.errorMsg) html += '<div class="empty-hint">' + span.errorMsg + '</div>';
    if (span.stackTrace) {
      html += '<div class="stack-box' + (span.stackTrace.isFallback ? ' fb' : '') + '"><b>' + span.stackTrace.title + '</b>\n' +
        span.stackTrace.lines.join('\n') + '</div>';
    }
    box.innerHTML = html;
  }

  function policyCount() {
    const c = sim.globalCfg;
    return (c.cbEnabled ? 1 : 0) + (c.rlEnabled ? 1 : 0) + (c.timeoutEnabled ? 1 : 0) +
      (c.fallbackEnabled ? 1 : 0) + (c.bulkheadEnabled ? 1 : 0);
  }

  function syncPolicyPanelUI() {
    const c = sim.globalCfg;
    $('chkCB').checked = c.cbEnabled;
    $('chkRL').checked = c.rlEnabled;
    $('chkTO').checked = c.timeoutEnabled;
    $('chkFB').checked = c.fallbackEnabled;
    $('chkBulkhead').checked = c.bulkheadEnabled;
    $('chkJitter').checked = c.retryJitter;
    $('slCbThresh').value = Math.round(c.cbThreshold * 100);
    $('valCbThresh').textContent = Math.round(c.cbThreshold * 100) + '%';
    $('slCbWin').value = c.cbWindow;
    $('valCbWin').textContent = c.cbWindow + ' 次';
    $('slCbSleep').value = Math.round(c.cbSleepMs / 1000);
    $('valCbSleep').textContent = Math.round(c.cbSleepMs / 1000) + 's';
    $('slCbProbes').value = c.cbHalfOpenProbes;
    $('valCbProbes').textContent = c.cbHalfOpenProbes + ' 次';
    $('slRlRate').value = c.rlRate;
    $('valRlRate').textContent = c.rlRate + '/s';
    $('slRlBurst').value = c.rlBurst;
    $('valRlBurst').textContent = String(c.rlBurst);
    $('slTimeout').value = c.timeoutMs;
    $('valTimeout').textContent = c.timeoutMs + 'ms';
    $('slRetries').value = c.maxRetries;
    $('valRetries').textContent = c.maxRetries + ' 次';
    $('slBackoff').value = c.retryBackoffMs;
    $('valBackoff').textContent = c.retryBackoffMs + 'ms';
    $('slErrRate').value = Math.round(sim.chaos.randomErrRate * 100);
    $('valErrRate').textContent = Math.round(sim.chaos.randomErrRate * 100) + '%';
    $('qtCB').textContent = '熔断:' + (c.cbEnabled ? '开' : '关');
    $('qtRL').textContent = '限流:' + (c.rlEnabled ? '开' : '关');
    $('qtTO').textContent = '超时:' + (c.timeoutEnabled ? '开' : '关');
    $('qtFB').textContent = '降级:' + (c.fallbackEnabled ? '开' : '关');
    $('qtCB').classList.toggle('on', c.cbEnabled);
    $('qtRL').classList.toggle('on', c.rlEnabled);
    $('qtTO').classList.toggle('on', c.timeoutEnabled);
    $('qtFB').classList.toggle('on', c.fallbackEnabled);
    $('policyOnCount').textContent = policyCount() + '/5';
    $('bkTokens').textContent = sim.services.get('gateway').tokens.toFixed(1);
    $('bkCap').textContent = String(c.rlBurst);
    $('bkRate').textContent = c.rlRate + '/s';
    $('bkDrop').textContent = String(sim.services.get('gateway').total429);

    const edge = sim.edges.get(sim.selectedEdgeKey) || sim.edges.get('order->payment');
    $('fsmClosed').classList.toggle('active', edge.cbState === 'CLOSED');
    $('fsmOpen').classList.toggle('active', edge.cbState === 'OPEN');
    $('fsmHalf').classList.toggle('active', edge.cbState === 'HALF_OPEN');
    $('fsmTarget').textContent = '聚焦边: ' + edge.from + '→' + edge.to;
    $('fsmStats').textContent = '失败率 ' + Math.round(edge.cbFailureRate * 100) + '% · 窗口 ' +
      edge.cbWindowArr.length + '/' + c.cbWindow +
      (edge.cbState === 'OPEN' ? ' · 冷却 ' + Math.ceil(Math.max(0, c.cbSleepMs - (sim.simTimeMs - edge.cbOpenedAt)) / 1000) + 's' : '');

    $('btnStampede').classList.toggle('active', sim.chaos.stampede);
    $('btnPaymentSlow').classList.toggle('active', sim.chaos.paymentSlow);
    $('btnRandomErr').classList.toggle('active', sim.chaos.randomErr);
    $('btnFlashSale').classList.toggle('active', sim.chaos.flashSale);

    let banner = '健康基线 · 电商核心流量运行中';
    if (sim.chaos.paymentSlow) banner = '支付 3s 慢下游 · 观察线程池多米诺占用';
    else if (sim.chaos.stampede) banner = '缓存击穿风暴 · Redis 命中率断崖下跌';
    else if (sim.chaos.randomErr) banner = '随机异常注入 · 关注重试放大';
    else if (sim.chaos.flashSale) banner = '秒杀洪峰 · 入口流量约 10 倍';
    if (c.cbEnabled || c.rlEnabled || c.timeoutEnabled || c.fallbackEnabled) banner += ' · 治理已介入';
    $('scenarioBanner').textContent = banner;
  }

  function applyScopeToSliders() {
    const scope = $('scopeSelect').value;
    if (scope === 'global') {
      $('slPool').value = 16;
      $('slQueue').value = 24;
    } else {
      const svc = sim.services.get(scope);
      if (!svc) return;
      $('slPool').value = svc.maxPoolOverride != null ? svc.maxPoolOverride : svc.pool;
      $('slQueue').value = svc.maxQueueOverride != null ? svc.maxQueueOverride : svc.queueCap;
    }
    $('valPool').textContent = $('slPool').value;
    $('valQueue').textContent = $('slQueue').value;
  }

  function applyPoolQueue() {
    const pool = Number($('slPool').value);
    const queue = Number($('slQueue').value);
    const scope = $('scopeSelect').value;
    if (scope === 'global') {
      sim.serviceList.forEach(function (svc) {
        if (svc.id === 'redis') return;
        svc.maxPoolOverride = pool;
        svc.maxQueueOverride = queue;
      });
    } else {
      const svc = sim.services.get(scope);
      if (svc) {
        svc.maxPoolOverride = pool;
        svc.maxQueueOverride = queue;
      }
    }
  }

  function switchTab(tab) {
    const metrics = tab === 'metrics';
    $('tabMetricsBtn').classList.toggle('active', metrics);
    $('tabPolicyBtn').classList.toggle('active', !metrics);
    $('panelMetrics').classList.toggle('active', metrics);
    $('panelPolicy').classList.toggle('active', !metrics);
  }

  function wireControls() {
    $('tabMetricsBtn').addEventListener('click', function () { switchTab('metrics'); });
    $('tabPolicyBtn').addEventListener('click', function () { switchTab('policy'); });

    function toggleChaos(key, btnId) {
      $(btnId).addEventListener('click', function () {
        sim.setChaos(key, !sim.chaos[key]);
        syncPolicyPanelUI();
      });
    }
    toggleChaos('stampede', 'btnStampede');
    toggleChaos('paymentSlow', 'btnPaymentSlow');
    toggleChaos('randomErr', 'btnRandomErr');
    toggleChaos('flashSale', 'btnFlashSale');

    $('btnShield').addEventListener('click', function () {
      sim.shieldAll();
      syncPolicyPanelUI();
    });
    $('btnRestore').addEventListener('click', function () {
      sim.restoreAll();
      syncPolicyPanelUI();
    });
    $('btnPauseSim').addEventListener('click', function () {
      sim.simRunning = !sim.simRunning;
      $('btnPauseSim').textContent = sim.simRunning ? '暂停' : '继续';
      $('liveText').textContent = sim.simRunning ? '实时仿真' : '已暂停';
    });
    $('btnSnap').addEventListener('click', function () {
      sim.captureSnapshot('手动快照');
      updateComparisonUI();
    });

    function bindCheck(id, key) {
      $(id).addEventListener('change', function (e) {
        sim.captureSnapshot((e.target.checked ? '启用' : '关闭') + key);
        sim.globalCfg[key] = e.target.checked;
        sim.recordChartEvent((e.target.checked ? '开:' : '关:') + key, '#38bdf8');
        syncPolicyPanelUI();
      });
    }
    bindCheck('chkCB', 'cbEnabled');
    bindCheck('chkRL', 'rlEnabled');
    bindCheck('chkTO', 'timeoutEnabled');
    bindCheck('chkFB', 'fallbackEnabled');
    bindCheck('chkBulkhead', 'bulkheadEnabled');
    $('chkJitter').addEventListener('change', function (e) { sim.globalCfg.retryJitter = e.target.checked; });

    $('qtCB').addEventListener('click', function () { $('chkCB').checked = !sim.globalCfg.cbEnabled; $('chkCB').dispatchEvent(new Event('change')); });
    $('qtRL').addEventListener('click', function () { $('chkRL').checked = !sim.globalCfg.rlEnabled; $('chkRL').dispatchEvent(new Event('change')); });
    $('qtTO').addEventListener('click', function () { $('chkTO').checked = !sim.globalCfg.timeoutEnabled; $('chkTO').dispatchEvent(new Event('change')); });
    $('qtFB').addEventListener('click', function () { $('chkFB').checked = !sim.globalCfg.fallbackEnabled; $('chkFB').dispatchEvent(new Event('change')); });

    function bindSlider(id, valId, fmt, apply) {
      $(id).addEventListener('input', function () {
        $(valId).textContent = fmt(Number($(id).value));
        apply(Number($(id).value));
      });
    }
    bindSlider('slCbThresh', 'valCbThresh', function (v) { return v + '%'; }, function (v) { sim.globalCfg.cbThreshold = v / 100; });
    bindSlider('slCbWin', 'valCbWin', function (v) { return v + ' 次'; }, function (v) { sim.globalCfg.cbWindow = v; });
    bindSlider('slCbSleep', 'valCbSleep', function (v) { return v + 's'; }, function (v) { sim.globalCfg.cbSleepMs = v * 1000; });
    bindSlider('slCbProbes', 'valCbProbes', function (v) { return v + ' 次'; }, function (v) { sim.globalCfg.cbHalfOpenProbes = v; });
    bindSlider('slRlRate', 'valRlRate', function (v) { return v + '/s'; }, function (v) { sim.globalCfg.rlRate = v; });
    bindSlider('slRlBurst', 'valRlBurst', function (v) { return String(v); }, function (v) {
      sim.globalCfg.rlBurst = v;
      const gw = sim.services.get('gateway');
      gw.tokens = Math.min(gw.tokens, v);
    });
    bindSlider('slTimeout', 'valTimeout', function (v) { return v + 'ms'; }, function (v) { sim.globalCfg.timeoutMs = v; });
    bindSlider('slRetries', 'valRetries', function (v) { return v + ' 次'; }, function (v) { sim.globalCfg.maxRetries = v; });
    bindSlider('slBackoff', 'valBackoff', function (v) { return v + 'ms'; }, function (v) { sim.globalCfg.retryBackoffMs = v; });
    bindSlider('slErrRate', 'valErrRate', function (v) { return v + '%'; }, function (v) { sim.chaos.randomErrRate = v / 100; });
    bindSlider('slPool', 'valPool', function (v) { return String(v); }, function () { applyPoolQueue(); });
    bindSlider('slQueue', 'valQueue', function (v) { return String(v); }, function () { applyPoolQueue(); });
    $('scopeSelect').addEventListener('change', applyScopeToSliders);

    document.querySelectorAll('.fp-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('.fp-btn').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        sim.traceFilter = btn.dataset.filter;
        renderTraceList();
      });
    });
    $('btnCriticalPath').addEventListener('click', function () {
      sim.showCriticalPath = !sim.showCriticalPath;
      $('btnCriticalPath').classList.toggle('active', sim.showCriticalPath);
      renderWaterfall();
    });
    $('btnPauseTrace').addEventListener('click', function () {
      sim.tracePaused = !sim.tracePaused;
      $('btnPauseTrace').textContent = sim.tracePaused ? '继续采样' : '暂停采样';
      $('btnPauseTrace').classList.toggle('active', sim.tracePaused);
    });

    const splitter = $('wfSplitter');
    let dragging = false;
    splitter.addEventListener('mousedown', function () { dragging = true; });
    window.addEventListener('mouseup', function () { dragging = false; });
    window.addEventListener('mousemove', function (e) {
      if (!dragging) return;
      const h = Math.max(160, Math.min(window.innerHeight - 220, window.innerHeight - e.clientY));
      document.documentElement.style.setProperty('--bottom-h', h + 'px');
      layoutTopology();
    });

    window.addEventListener('resize', function () {
      layoutTopology();
      drawAllCharts();
    });
  }

  function seedWarmupHistory() {
    sim.runWarmup(22 * 20, 50);
    if (!sim.selectedTraceId && sim.traceBuffer[0]) {
      sim.selectedTraceId = sim.traceBuffer[0].traceId;
      sim.selectedSpanId = sim.traceBuffer[0].spans[0].spanId;
    }
    updateKpisAndComparison();
  }

  let lastTs = 0;
  let domAccum = 0;
  function frame(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(80, ts - lastTs);
    lastTs = ts;
    if (sim.simRunning) sim.stepSim(dt);
    drawTopologyCanvas();
    refreshNodesAndEdges();
    drawBucket();
    $('bkTokens').textContent = sim.services.get('gateway').tokens.toFixed(1);
    $('bkDrop').textContent = String(sim.services.get('gateway').total429);
    domAccum += dt;
    if (domAccum >= 180) {
      domAccum = 0;
      renderTraceList();
      renderWaterfall();
      renderInspector();
      syncPolicyPanelUI();
    }
    requestAnimationFrame(frame);
  }

  window.__TRACEMESH__ = {
    engine: sim,
    getState: function () { return sim.getState(); }
  };

  buildTopologyDOM();
  wireControls();
  layoutTopology();
  seedWarmupHistory();
  syncPolicyPanelUI();
  renderTraceList();
  renderWaterfall();
  renderInspector();
  requestAnimationFrame(frame);
})();
