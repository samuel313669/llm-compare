  const topoPane = document.getElementById('topologyPane');
  const topoCanvas = document.getElementById('topoCanvas');
  const topoCtx = topoCanvas.getContext('2d');
  const nodesLayer = document.getElementById('nodesLayer');
  const edgeLabelsLayer = document.getElementById('edgeLabelsLayer');

  function buildTopologyDOM() {
    nodesLayer.innerHTML = '';
    edgeLabelsLayer.innerHTML = '';

    const scopeSel = document.getElementById('scopeSelect');
    for (const svc of serviceList) {
      const opt = document.createElement('option');
      opt.value = svc.id;
      opt.textContent = `${svc.name} (${svc.en})`;
      scopeSel.appendChild(opt);

      const card = document.createElement('div');
      card.className = `svc-node${svc.id === selectedServiceId ? ' selected' : ''}`;
      card.dataset.id = svc.id;
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.innerHTML = `
        <div class="svc-head">
          <div class="svc-title">
            <span class="health-led"></span>
            <span class="svc-name">${svc.name}</span>
            <span class="svc-en">:${svc.port}</span>
          </div>
          <span class="svc-badge" data-role="badge">健康</span>
        </div>
        <div class="svc-metrics">
          <div class="svc-metric"><span>RPS</span><b data-role="rps">0.0</b></div>
          <div class="svc-metric"><span>AVG</span><b data-role="rt">0ms</b></div>
          <div class="svc-metric"><span>ERR</span><b data-role="err" class="ok">0%</b></div>
        </div>
        <div class="svc-pool-row">
          <span>池</span>
          <div class="pool-bar"><div class="pool-fill" data-role="poolFill"></div></div>
          <span class="pool-text" data-role="poolTxt">0/${svc.maxPool}</span>
          <span class="queue-chip" data-role="qTxt">队0</span>
        </div>
        <div class="svc-extra-row" data-role="extraRow">
          <span data-role="extraLbl">${svc.id === 'gateway' ? '令牌水位' : (svc.id === 'redis' ? '缓存命中' : '处理器水位')}</span>
          <div class="mini-water ${svc.id === 'gateway' ? 'rl' : 'cpu'}" data-role="extraBarWrap"><i data-role="extraBar"></i></div>
          <span data-role="extraVal">0%</span>
        </div>
      `;
      card.addEventListener('click', () => {
        selectedServiceId = svc.id;
        // Pick primary incoming edge if any
        const inc = edgeList.find(e => e.to === svc.id);
        if (inc) selectedEdgeKey = inc.key;
        for (const s of serviceList) s.el.classList.toggle('selected', s.id === svc.id);
        selectedScope = svc.id;
        document.getElementById('scopeSelect').value = svc.id;
        syncPolicyPanelUI();
      });
      card.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); card.click(); }
      });
      nodesLayer.appendChild(card);
      svc.el = card;
      svc.ui = {
        badge: card.querySelector('[data-role="badge"]'),
        rps: card.querySelector('[data-role="rps"]'),
        rt: card.querySelector('[data-role="rt"]'),
        err: card.querySelector('[data-role="err"]'),
        poolFill: card.querySelector('[data-role="poolFill"]'),
        poolTxt: card.querySelector('[data-role="poolTxt"]'),
        qTxt: card.querySelector('[data-role="qTxt"]'),
        extraLbl: card.querySelector('[data-role="extraLbl"]'),
        extraBarWrap: card.querySelector('[data-role="extraBarWrap"]'),
        extraBar: card.querySelector('[data-role="extraBar"]'),
        extraVal: card.querySelector('[data-role="extraVal"]')
      };
    }

    for (const edge of edgeList) {
      const pill = document.createElement('div');
      pill.className = 'edge-pill';
      pill.textContent = '0 rps · 0ms';
      edgeLabelsLayer.appendChild(pill);
      edge.pillEl = pill;
    }
  }

  function layoutTopology() {
    const w = topoPane.clientWidth;
    const h = topoPane.clientHeight;
    if (w < 10 || h < 10) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    topoCanvas.width = Math.round(w * dpr);
    topoCanvas.height = Math.round(h * dpr);
    topoCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const mobile = w < 640;
    if (mobile) {
      // Responsive 2-column vertical tier flow on narrow phones
      const padX = 10;
      const topY = 74;
      const cardW = Math.min(172, Math.floor((w - padX * 2 - 14) / 2));
      const rowStep = 95;
      const place = (id, cx, y) => {
        const svc = services.get(id);
        svc.el.style.width = `${cardW}px`;
        svc.el.style.left = `${Math.round(clamp(cx - cardW / 2, 6, w - cardW - 6))}px`;
        svc.el.style.top = `${Math.round(y)}px`;
      };
      place('gateway', w / 2, topY);
      place('auth', padX + cardW / 2, topY + rowStep);
      place('redis', w - padX - cardW / 2, topY + rowStep);
      place('catalog', padX + cardW / 2, topY + rowStep * 2);
      place('cart', w - padX - cardW / 2, topY + rowStep * 2);
      place('order', padX + cardW / 2, topY + rowStep * 3);
      place('inventory', w - padX - cardW / 2, topY + rowStep * 3);
      place('payment', w / 2, topY + rowStep * 4);
    } else {
      // Crisp 3-tier desktop horizontal DAG layout
      const padX = Math.max(16, Math.round(w * 0.025));
      const cardW = clamp(Math.floor((w - padX * 2 - 170) / 3), 168, 218);
      const topOffset = 46;
      const usableH = Math.max(260, h - topOffset - 10);
      const rowStep = usableH / 4;
      const sampleH = services.get('gateway').el.offsetHeight || 78;
      const colX = [
        padX,
        Math.round((w - cardW) / 2),
        w - padX - cardW
      ];
      for (const svc of serviceList) {
        svc.el.style.width = `${cardW}px`;
        const x = colX[svc.tier];
        const y = topOffset + svc.row * rowStep + Math.max(0, (rowStep - sampleH) / 2);
        svc.el.style.left = `${Math.round(x)}px`;
        svc.el.style.top = `${Math.round(clamp(y, 44, h - sampleH - 6))}px`;
      }
    }

    // Recompute bezier edge anchor geometry
    for (const edge of edgeList) {
      const a = services.get(edge.from).el;
      const b = services.get(edge.to).el;
      const aw = a.offsetWidth, ah = a.offsetHeight;
      const bw = b.offsetWidth, bh = b.offsetHeight;
      const ax = a.offsetLeft, ay = a.offsetTop;
      const bx = b.offsetLeft, by = b.offsetTop;
      let x1, y1, x2, y2, cx1, cy1, cx2, cy2;

      if (mobile) {
        x1 = ax + aw / 2; y1 = ay + ah;
        x2 = bx + bw / 2; y2 = by;
        if (Math.abs(ay - by) < 20) {
          x1 = ax + aw; y1 = ay + ah / 2;
          x2 = bx; y2 = by + bh / 2;
          if (bx < ax) { x1 = ax; x2 = bx + bw; }
        }
        const my = (y1 + y2) / 2;
        cx1 = x1; cy1 = my;
        cx2 = x2; cy2 = my;
      } else {
        x1 = ax + aw; y1 = ay + ah / 2;
        x2 = bx; y2 = by + bh / 2;
        const dx = Math.max(40, (x2 - x1) * 0.52);
        cx1 = x1 + dx;
        cy1 = y1 + edge.curveOffset * 0.35;
        cx2 = x2 - dx;
        cy2 = y2 - edge.curveOffset * 0.25;
      }
      const t = edge.labelPos;
      const mt = 1 - t;
      const lx = mt * mt * mt * x1 + 3 * mt * mt * t * cx1 + 3 * mt * t * t * cx2 + t * t * t * x2;
      const ly = mt * mt * mt * y1 + 3 * mt * mt * t * cy1 + 3 * mt * t * t * cy2 + t * t * t * y2;
      edge.geom = { x1, y1, x2, y2, cx1, cy1, cx2, cy2, lx, ly };
      edge.pillEl.style.left = `${Math.round(lx)}px`;
      edge.pillEl.style.top = `${Math.round(ly)}px`;
    }
  }

  function evalBezier(g, t) {
    const mt = 1 - t;
    const x = mt * mt * mt * g.x1 + 3 * mt * mt * t * g.cx1 + 3 * mt * t * t * g.cx2 + t * t * t * g.x2;
    const y = mt * mt * mt * g.y1 + 3 * mt * mt * t * g.cy1 + 3 * mt * t * t * g.cy2 + t * t * t * g.y2;
    return { x, y };
  }

  function drawTopologyCanvas() {
    const w = topoPane.clientWidth;
    const h = topoPane.clientHeight;
    topoCtx.clearRect(0, 0, w, h);

    // 1. Draw dependency bezier edges
    for (const edge of edgeList) {
      const g = edge.geom;
      let stroke = 'rgba(100, 145, 200, 0.36)';
      let width = 1.6;
      let dash = [];
      let avgMs = 0, errCount = 0;
      if (edge.recentCalls.length) {
        let sum = 0;
        for (const c of edge.recentCalls) {
          sum += c.ms;
          if (c.status === 'error' || c.status === 'timeout' || c.status === 'pool_exhausted') errCount++;
        }
        avgMs = sum / edge.recentCalls.length;
      }

      if (edge.cbState === 'OPEN') {
        stroke = 'rgba(249, 115, 22, 0.9)';
        width = 2.4;
        dash = [6, 5];
      } else if (edge.cbState === 'HALF_OPEN') {
        stroke = 'rgba(245, 158, 11, 0.92)';
        width = 2.2;
        dash = [4, 4];
      } else if (errCount > 0 || avgMs > 700) {
        stroke = 'rgba(239, 68, 68, 0.78)';
        width = 2.2;
      } else if (avgMs > 180) {
        stroke = 'rgba(245, 158, 11, 0.72)';
        width = 2;
      } else if (edge.recentCalls.length > 0) {
        stroke = 'rgba(56, 189, 248, 0.5)';
      }

      topoCtx.save();
      topoCtx.beginPath();
      topoCtx.moveTo(g.x1, g.y1);
      topoCtx.bezierCurveTo(g.cx1, g.cy1, g.cx2, g.cy2, g.x2, g.y2);
      topoCtx.strokeStyle = stroke;
      topoCtx.lineWidth = width;
      topoCtx.setLineDash(dash);
      if (edge.cbState === 'OPEN' || edge.cbState === 'HALF_OPEN') {
        topoCtx.lineDashOffset = -(simTimeMs * 0.025);
      }
      topoCtx.stroke();

      // Arrowhead near target node
      const tip = evalBezier(g, 0.985);
      const prev = evalBezier(g, 0.94);
      const ang = Math.atan2(tip.y - prev.y, tip.x - prev.x);
      topoCtx.setLineDash([]);
      topoCtx.fillStyle = stroke;
      topoCtx.beginPath();
      topoCtx.moveTo(tip.x, tip.y);
      topoCtx.lineTo(tip.x - 6 * Math.cos(ang - 0.45), tip.y - 6 * Math.sin(ang - 0.45));
      topoCtx.lineTo(tip.x - 6 * Math.cos(ang + 0.45), tip.y - 6 * Math.sin(ang + 0.45));
      topoCtx.closePath();
      topoCtx.fill();
      topoCtx.restore();
    }

    // 2. Draw shockwave pulses
    for (const u of pulses) {
      topoCtx.save();
      topoCtx.beginPath();
      topoCtx.arc(u.x, u.y, u.r, 0, Math.PI * 2);
      topoCtx.strokeStyle = u.color;
      topoCtx.globalAlpha = clamp(u.alpha, 0, 1);
      topoCtx.lineWidth = 2;
      topoCtx.stroke();
      topoCtx.restore();
    }

    // 3. Draw glowing TraceID request packets
    for (const p of particles) {
      const pos = evalBezier(p.edge.geom, clamp(p.t, 0, 1));
      const tailPos = evalBezier(p.edge.geom, clamp(p.t - p.dir * 0.075, 0, 1));

      // Glowing tail tinted by unique TraceID color
      topoCtx.save();
      const grad = topoCtx.createLinearGradient(tailPos.x, tailPos.y, pos.x, pos.y);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, p.tColor);
      topoCtx.beginPath();
      topoCtx.moveTo(tailPos.x, tailPos.y);
      topoCtx.lineTo(pos.x, pos.y);
      topoCtx.strokeStyle = grad;
      topoCtx.lineWidth = p.size * 0.95;
      topoCtx.lineCap = 'round';
      topoCtx.stroke();

      // Core orb colored by health/error/CB/RL status
      topoCtx.shadowColor = p.statusColor;
      topoCtx.shadowBlur = p.isErr ? 12 : 9;
      topoCtx.beginPath();
      topoCtx.arc(pos.x, pos.y, p.size, 0, Math.PI * 2);
      topoCtx.fillStyle = p.statusColor;
      topoCtx.fill();

      // Inner bright core
      topoCtx.shadowBlur = 0;
      topoCtx.beginPath();
      topoCtx.arc(pos.x, pos.y, p.size * 0.45, 0, Math.PI * 2);
      topoCtx.fillStyle = '#ffffff';
      topoCtx.fill();
      topoCtx.restore();
    }
  }

  /* =========================================================================
   * 10. Periodic DOM Refresh for Service Cards, Edge Pills, Traces & Gauges
   * ========================================================================= */
  let domRefreshAccum = 0;
  function refreshTelemetryDOM() {
    for (const svc of serviceList) {
      const ui = svc.ui;
      const n = svc.recentReqs.length;
      const rps = n / 1.5;
      let sumMs = 0, errCnt = 0, fbCnt = 0, rlCnt = 0, cbCnt = 0;
      for (const r of svc.recentReqs) {
        sumMs += r.ms;
        if (r.err) errCnt++;
        if (r.fb) fbCnt++;
        if (r.rl) rlCnt++;
        if (r.cb) cbCnt++;
      }
      const avgMs = n ? sumMs / n : (svc.id === 'payment' && chaos.paymentSlow ? 3000 : svc.baseMs);
      const errPct = n ? (errCnt / n) * 100 : 0;
      const totalCap = svc.id === 'gateway' && globalCfg.bulkheadEnabled
        ? (poolCapFor(svc, 'checkout') + poolCapFor(svc, 'browse'))
        : poolCapFor(svc, 'browse');
      const poolPct = clamp((svc.active / Math.max(1, totalCap)) * 100, 0, 100);
      const qCap = queueCapFor(svc);
      const qLen = svc.queue.length;

      ui.rps.textContent = rps.toFixed(1);
      ui.rt.textContent = fmtMs(avgMs);
      ui.rt.className = avgMs > 600 ? 'err' : (avgMs > 180 ? 'warn' : '');
      ui.err.textContent = `${errPct.toFixed(0)}%`;
      ui.err.className = errPct >= 15 ? 'err' : (errPct >= 3 ? 'warn' : 'ok');

      ui.poolFill.style.width = `${poolPct.toFixed(1)}%`;
      ui.poolFill.className = `pool-fill ${poolPct >= 85 ? 'err' : (poolPct >= 60 ? 'warn' : '')}`;
      ui.poolTxt.textContent = svc.id === 'gateway' && globalCfg.bulkheadEnabled
        ? `C${svc.activeCheckout}/B${svc.activeBrowse}`
        : `${svc.active}/${totalCap}`;

      ui.qTxt.textContent = `队${qLen}`;
      ui.qTxt.className = `queue-chip ${qLen >= qCap - 1 ? 'full' : (qLen > 0 ? 'busy' : '')}`;

      // Extra row: Token bucket on gateway, Hit rate on redis, CPU watermark otherwise
      if (svc.id === 'gateway') {
        if (globalCfg.rlEnabled) {
          const pct = clamp((svc.tokens / Math.max(1, globalCfg.rlBurst)) * 100, 0, 100);
          ui.extraLbl.textContent = '令牌桶';
          ui.extraBarWrap.className = 'mini-water rl';
          ui.extraBar.style.width = `${pct.toFixed(0)}%`;
          ui.extraVal.textContent = `${Math.floor(svc.tokens)}/${globalCfg.rlBurst}`;
        } else {
          const cpu = clamp(poolPct * 0.8 + (qLen / Math.max(1, qCap)) * 28, 3, 100);
          ui.extraLbl.textContent = globalCfg.bulkheadEnabled ? '舱壁隔离' : 'CPU水位';
          ui.extraBarWrap.className = `mini-water cpu ${cpu > 85 ? 'err' : (cpu > 60 ? 'warn' : '')}`;
          ui.extraBar.style.width = `${cpu.toFixed(0)}%`;
          ui.extraVal.textContent = globalCfg.bulkheadEnabled ? '已分离' : `${cpu.toFixed(0)}%`;
        }
      } else if (svc.id === 'redis') {
        const hit = history.length ? history[history.length - 1].hitRate : (chaos.stampede ? 6 : 92);
        ui.extraLbl.textContent = '命中率';
        ui.extraBarWrap.className = `mini-water cpu ${hit < 30 ? 'err' : (hit < 75 ? 'warn' : '')}`;
        ui.extraBar.style.width = `${clamp(hit, 2, 100).toFixed(0)}%`;
        ui.extraVal.textContent = `${hit.toFixed(0)}%`;
      } else {
        const cpu = clamp(poolPct * 0.85 + (qLen / Math.max(1, qCap)) * 25 + (svc.id === 'catalog' && chaos.stampede ? 35 : 0), 4, 100);
        ui.extraLbl.textContent = (svc.id === 'catalog' && chaos.stampede) ? 'DB回源' : 'CPU水位';
        ui.extraBarWrap.className = `mini-water cpu ${cpu > 85 ? 'err' : (cpu > 60 ? 'warn' : '')}`;
        ui.extraBar.style.width = `${cpu.toFixed(0)}%`;
        ui.extraVal.textContent = `${cpu.toFixed(0)}%`;
      }

      // Check incoming edge CB state for card visual
      const incOpen = edgeList.some(e => e.to === svc.id && e.cbState === 'OPEN');
      const incHalf = edgeList.some(e => e.to === svc.id && e.cbState === 'HALF_OPEN');

      let cardState = '';
      let badgeTxt = '健康';
      let badgeCls = '';
      if (incOpen) {
        cardState = 'state-open';
        badgeTxt = '熔断OPEN';
        badgeCls = 'warn';
      } else if (incHalf) {
        cardState = 'state-degraded';
        badgeTxt = '探测HALF';
        badgeCls = 'warn';
      } else if (errPct >= 18 || qLen >= qCap - 2 || (svc.id === 'payment' && chaos.paymentSlow)) {
        cardState = 'state-critical';
        badgeTxt = poolPct >= 90 ? '池耗尽' : (avgMs > 1200 ? '慢下游' : '雪崩');
        badgeCls = 'err';
      } else if (rlCnt > 0 && svc.id === 'gateway') {
        cardState = 'state-degraded';
        badgeTxt = '限流429';
        badgeCls = 'rl';
      } else if (fbCnt > 0 && n > 0 && fbCnt / n > 0.25) {
        cardState = 'state-fallback';
        badgeTxt = '降级中';
        badgeCls = 'fb';
      } else if (errPct >= 4 || poolPct >= 68 || avgMs > 220 || (svc.id === 'redis' && chaos.stampede)) {
        cardState = 'state-degraded';
        badgeTxt = (svc.id === 'redis' && chaos.stampede) ? '击穿' : '亚健康';
        badgeCls = 'warn';
      }
      svc.el.className = `svc-node${svc.id === selectedServiceId ? ' selected' : ''} ${cardState}`;
      ui.badge.textContent = badgeTxt;
      ui.badge.className = `svc-badge ${badgeCls}`;
    }

    // Update Edge Pills
    for (const edge of edgeList) {
      const n = edge.recentCalls.length;
      const rps = n / 1.5;
      let sum = 0, errs = 0;
      for (const c of edge.recentCalls) {
        sum += c.ms;
        if (c.status === 'error' || c.status === 'timeout' || c.status === 'pool_exhausted') errs++;
      }
      const avgMs = n ? sum / n : 0;
      if (edge.cbState === 'OPEN') {
        const rem = Math.max(0, (globalCfg.cbSleepMs - (simTimeMs - edge.cbOpenedAt)) / 1000);
        edge.pillEl.textContent = `OPEN ${rem.toFixed(1)}s`;
        edge.pillEl.className = 'edge-pill open';
      } else if (edge.cbState === 'HALF_OPEN') {
        edge.pillEl.textContent = `HALF ${edge.cbHalfSuccess}/${globalCfg.cbHalfOpenProbes}`;
        edge.pillEl.className = 'edge-pill half';
      } else {
        const isNarrow = topoPane.clientWidth < 460;
        edge.pillEl.textContent = isNarrow ? `${fmtMs(avgMs)}` : `${rps.toFixed(1)}/s · ${fmtMs(avgMs)}`;
        edge.pillEl.className = `edge-pill ${errs > 0 || avgMs > 700 ? 'err' : (avgMs > 180 ? 'warn' : '')}`;
      }
    }

    updateScenarioBanner();
    syncFsmWidget();
    drawTokenBucket();
    renderTraceStreamAndWaterfall();
  }

  function updateScenarioBanner() {
    const el = document.getElementById('scenarioBanner');
    const activeFaults = [];
    if (chaos.stampede) activeFaults.push('缓存击穿风暴');
    if (chaos.paymentSlow) activeFaults.push('支付3s慢下游');
    if (chaos.randomErr) activeFaults.push(`随机异常${Math.round(chaos.randomErrRate * 100)}%`);
    if (chaos.flashSale) activeFaults.push('秒杀10x流量');

    const protCnt = (globalCfg.cbEnabled ? 1 : 0) + (globalCfg.rlEnabled ? 1 : 0) +
      (globalCfg.timeoutEnabled ? 1 : 0) + (globalCfg.fallbackEnabled ? 1 : 0) +
      (globalCfg.bulkheadEnabled ? 1 : 0);

    if (!activeFaults.length) {
      const openCnt = edgeList.filter(e => e.cbState !== 'CLOSED').length;
      if (openCnt > 0) {
        el.textContent = `故障已清除 · ${openCnt} 条链路熔断冷却/探测恢复中`;
        el.className = 'scenario-banner warn';
      } else {
        el.textContent = `健康基线 · 电商核心流量运行中 (治理 ${protCnt}/5)`;
        el.className = 'scenario-banner';
      }
    } else if (protCnt >= 3) {
      el.textContent = `演练中: ${activeFaults.join(' + ')} · 弹性保护已接管 (${protCnt}/5)`;
      el.className = 'scenario-banner warn';
    } else {
      el.textContent = `雪崩警报: ${activeFaults.join(' + ')} · 未充分保护 (${protCnt}/5)`;
      el.className = 'scenario-banner crit';
    }
  }

  function updateKpisAndComparison() {
    const last = history[history.length - 1];
    if (!last) return;
    const total = last.rpsOk + last.rpsFb + last.rpsRl + last.rpsErr;
    const fbPct = total > 0 ? (last.rpsFb / total) * 100 : 0;

    const kRps = document.getElementById('kpiRps');
    kRps.textContent = total.toFixed(1);
    document.getElementById('kpiRpsSub').textContent = `OK ${last.rpsOk.toFixed(0)} / 限${last.rpsRl.toFixed(0)}`;

    const kErr = document.getElementById('kpiErr');
    kErr.textContent = `${last.errPct.toFixed(1)}%`;
    kErr.className = `kpi-val ${last.errPct >= 10 ? 'err' : (last.errPct >= 2 ? 'warn' : 'ok')}`;
    document.getElementById('kpiFbSub').textContent = `降级 ${fbPct.toFixed(1)}%`;

    const kP99 = document.getElementById('kpiP99');
    kP99.textContent = fmtMs(last.p99);
    kP99.className = `kpi-val ${last.p99 >= 800 ? 'err' : (last.p99 >= 220 ? 'warn' : 'ok')}`;
    document.getElementById('kpiP50Sub').textContent = `P50 ${fmtMs(last.p50)}`;

    const kHit = document.getElementById('kpiHit');
    kHit.textContent = `${last.hitRate.toFixed(0)}%`;
    kHit.className = `kpi-val ${last.hitRate < 30 ? 'err' : (last.hitRate < 75 ? 'warn' : 'ok')}`;
    document.getElementById('kpiPoolSub').textContent = `GW池 ${last.gwPoolPct.toFixed(0)}%`;

    // SLO readout
    const sloChip = document.getElementById('sloChip');
    document.getElementById('sloBurnVal').textContent = `${lastSloBurn.toFixed(1)}x`;
    document.getElementById('sloBudgetVal').textContent = `预算 ${sloBudget.toFixed(1)}%`;
    sloChip.className = `slo-chip ${lastSloBurn >= 6 ? 'crit' : (lastSloBurn >= 1.5 ? 'warn' : '')}`;

    updateComparisonUI();
  }

  /* =========================================================================
   * 11. High-DPI Synchronized Multi-Channel Time-Series Charts
   * ========================================================================= */
  function setupCanvasSize(canvas) {
    const rect = canvas.parentElement.getBoundingClientRect();
    const w = Math.max(40, Math.floor(rect.width));
    const h = Math.max(36, Math.floor(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function drawLineSeries(ctx, pts, xOf, yOf, color, width = 1.6, fillAlpha = 0) {
    if (pts.length < 2) return;
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const x = xOf(i), y = yOf(pts[i]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.stroke();

    if (fillAlpha > 0) {
      ctx.lineTo(xOf(pts.length - 1), yOf(0));
      ctx.lineTo(xOf(0), yOf(0));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.globalAlpha = fillAlpha;
      ctx.fill();
    }
    ctx.restore();
  }

  function drawChartFrame(canvasId, seriesList, maxVal, unit, refLine = null, showEventLabels = false) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || canvas.parentElement.clientWidth < 10) return;
    const { ctx, w, h } = setupCanvasSize(canvas);
    ctx.clearRect(0, 0, w, h);

    const padL = 30, padR = 4, padT = 8, padB = 4;
    const plotW = Math.max(10, w - padL - padR);
    const plotH = Math.max(10, h - padT - padB);
    const n = history.length;

    // Horizontal grid lines & Y ticks
    ctx.font = '8.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let g = 0; g <= 2; g++) {
      const frac = g / 2;
      const y = padT + plotH * (1 - frac);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
      const val = maxVal * frac;
      ctx.fillStyle = '#6f849f';
      const lbl = unit === 'ms' && val >= 1000 ? `${(val / 1000).toFixed(1)}s` : `${Math.round(val)}`;
      ctx.fillText(lbl, padL - 4, y);
    }

    if (n < 2) return;
    const xOf = (i) => padL + (i / (MAX_HISTORY - 1)) * plotW + ((MAX_HISTORY - n) / (MAX_HISTORY - 1)) * plotW;
    const yOf = (v) => padT + plotH * (1 - clamp(v / maxVal, 0, 1));

    // Optional reference line (e.g. SLO 5%)
    if (refLine != null && refLine <= maxVal) {
      const ry = yOf(refLine);
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(padL, ry); ctx.lineTo(w - padR, ry); ctx.stroke();
      ctx.restore();
    }

    // Series curves
    for (const s of seriesList) {
      drawLineSeries(ctx, s.data, xOf, yOf, s.color, s.width || 1.6, s.fillAlpha || 0);
    }

    // Vertical Event Marker Lines (fault injection / governance toggles)
    const minT = history[0].t;
    const maxT = history[n - 1].t;
    const spanT = Math.max(1000, maxT - minT);
    let lastLblX = 99999;
    let lblRow = 0;
    const evList = chartEvents.slice().reverse();
    for (const ev of evList) {
      if (ev.t < minT || ev.t > maxT + 500) continue;
      const frac = clamp((ev.t - minT) / spanT, 0, 1);
      const ex = xOf(0) + frac * (xOf(n - 1) - xOf(0));
      ctx.save();
      ctx.strokeStyle = ev.color;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.beginPath(); ctx.moveTo(ex, padT); ctx.lineTo(ex, h - padB); ctx.stroke();
      if (showEventLabels && Math.abs(ex - lastLblX) >= 48) {
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.96;
        lblRow = (lblRow + 1) % 2;
        lastLblX = ex;
        ctx.fillStyle = ev.color;
        ctx.font = 'bold 7.5px ui-sans-serif, sans-serif';
        ctx.textAlign = ex > w - 48 ? 'right' : 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(ev.label, ex > w - 48 ? ex - 2 : ex + 2, 1 + lblRow * 9);
      }
      ctx.restore();
    }
  }

  function drawAllCharts() {
    if (activeTab !== 'metrics' && window.innerWidth > 1080) return;
    const p99s = history.map(d => d.p99);
    const p95s = history.map(d => d.p95);
    const p50s = history.map(d => d.p50);
    const maxLat = Math.max(160, ...p99s) * 1.15;
    drawChartFrame('chartLatency', [
      { data: p50s, color: '#22c55e', width: 1.5, fillAlpha: 0.08 },
      { data: p95s, color: '#38bdf8', width: 1.3 },
      { data: p99s, color: '#f59e0b', width: 1.8 }
    ], maxLat, 'ms', null, true);

    const okR = history.map(d => d.rpsOk);
    const fbR = history.map(d => d.rpsFb);
    const rlR = history.map(d => d.rpsRl);
    const erR = history.map(d => d.rpsErr);
    const maxRps = Math.max(40, ...okR, ...fbR, ...rlR, ...erR) * 1.18;
    drawChartFrame('chartThroughput', [
      { data: okR, color: '#22c55e', width: 1.7, fillAlpha: 0.1 },
      { data: fbR, color: '#38bdf8', width: 1.5 },
      { data: rlR, color: '#c084fc', width: 1.5 },
      { data: erR, color: '#ef4444', width: 1.5 }
    ], maxRps, 'rps');

    const errP = history.map(d => d.errPct);
    const poolP = history.map(d => d.gwPoolPct);
    drawChartFrame('chartError', [
      { data: poolP, color: '#fb923c', width: 1.4, fillAlpha: 0.06 },
      { data: errP, color: '#ef4444', width: 1.8, fillAlpha: 0.15 }
    ], 100, '%', 5);
  }

  /* Live animated Token Bucket tank */
  function drawTokenBucket() {
    const canvas = document.getElementById('bucketCanvas');
    if (!canvas) return;
    const gw = services.get('gateway');
    const ratio = clamp(gw.tokens / Math.max(1, globalCfg.rlBurst), 0, 1);
    document.getElementById('bkTokens').textContent = Math.floor(gw.tokens);
    document.getElementById('bkCap').textContent = globalCfg.rlBurst;
    document.getElementById('bkRate').textContent = `${globalCfg.rlRate}/s`;
    document.getElementById('bkDrop').textContent = gw.total429;

    const w = 44, h = 46;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr; canvas.height = h * dpr;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const fillH = Math.round(ratio * (h - 4));
    const topY = h - 2 - fillH;
    const grad = ctx.createLinearGradient(0, topY, 0, h);
    if (!globalCfg.rlEnabled) {
      grad.addColorStop(0, 'rgba(100,116,139,0.55)');
      grad.addColorStop(1, 'rgba(71,85,105,0.6)');
    } else if (ratio < 0.2) {
      grad.addColorStop(0, '#f43f5e');
      grad.addColorStop(1, '#9f1239');
    } else {
      grad.addColorStop(0, '#c084fc');
      grad.addColorStop(1, '#6b21a8');
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(2, h - 2);
    for (let x = 2; x <= w - 2; x += 4) {
      const wave = Math.sin(simTimeMs / 240 + x * 0.25) * 1.4;
      ctx.lineTo(x, clamp(topY + wave, 2, h - 2));
    }
    ctx.lineTo(w - 2, h - 2);
    ctx.closePath();
    ctx.fill();

    // Tick lines
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    for (const frac of [0.25, 0.5, 0.75]) {
      const y = h * frac;
      ctx.beginPath(); ctx.moveTo(2, y); ctx.lineTo(8, y); ctx.stroke();
    }
  }

  function syncFsmWidget() {
    const edge = edges.get(selectedEdgeKey) || edges.get('order->payment');
    document.getElementById('fsmClosed').className = `fsm-node closed ${edge.cbState === 'CLOSED' ? 'active' : ''}`;
    document.getElementById('fsmOpen').className = `fsm-node open ${edge.cbState === 'OPEN' ? 'active' : ''}`;
    document.getElementById('fsmHalf').className = `fsm-node half ${edge.cbState === 'HALF_OPEN' ? 'active' : ''}`;
    document.getElementById('fsmTarget').textContent = `聚焦边: ${edge.from}→${edge.to}`;
    if (edge.cbState === 'OPEN') {
      const rem = Math.max(0, (globalCfg.cbSleepMs - (simTimeMs - edge.cbOpenedAt)) / 1000);
      document.getElementById('fsmStats').textContent = `短路 ${edge.cbShortCircuits} · 倒计时 ${rem.toFixed(1)}s`;
    } else if (edge.cbState === 'HALF_OPEN') {
      document.getElementById('fsmStats').textContent = `探测成功 ${edge.cbHalfSuccess}/${globalCfg.cbHalfOpenProbes}`;
    } else {
      document.getElementById('fsmStats').textContent = `失败 ${(edge.cbFailureRate * 100).toFixed(0)}% · 窗 ${edge.cbWindowArr.length}/${globalCfg.cbWindow}`;
    }
  }

  /* =========================================================================
   * 12. Jaeger-Style Distributed Trace Waterfall & Span Inspector
   * ========================================================================= */
  function traceMatchesFilter(tr) {
    if (traceFilter === 'all') return true;
    if (traceFilter === 'error') {
      return tr.status === 'error' || tr.status === 'timeout' || tr.status === 'pool_exhausted' ||
        tr.spans.some(s => s.status === 'error' || s.status === 'timeout' || s.status === 'pool_exhausted');
    }
    if (traceFilter === 'slow') return tr.durationMs >= 240;
    if (traceFilter === 'resilience') {
      return tr.spans.some(s => s.status === 'cb_open' || s.status === 'fallback' || s.status === 'rate_limited' || s.attempt > 0);
    }
    return true;
  }

  function statusBadgeMeta(status, httpCode) {
    if (status === 'timeout') return { cls: 'err', text: `${httpCode || 504} 超时` };
    if (status === 'pool_exhausted') return { cls: 'err', text: '503 池满' };
    if (status === 'error') return { cls: 'err', text: `${httpCode || 500} 报错` };
    if (status === 'cb_open') return { cls: 'warn', text: '503 熔断' };
    if (status === 'rate_limited') return { cls: 'rl', text: '429 限流' };
    if (status === 'fallback') return { cls: 'fb', text: `${httpCode || 202} 降级` };
    if (status === 'slow') return { cls: 'warn', text: `${httpCode || 200} 慢` };
    return { cls: '', text: `${httpCode || 200} OK` };
  }

  function renderTraceStreamAndWaterfall() {
    const listEl = document.getElementById('traceListPane');
    const filtered = traceBuffer.filter(traceMatchesFilter);
    document.getElementById('traceCountLbl').textContent = `${filtered.length}/${traceBuffer.length} 条采样`;

    // Render trace list (keep scroll stable)
    const frag = document.createDocumentFragment();
    for (const tr of filtered.slice(0, 40)) {
      const item = document.createElement('div');
      item.className = `trace-item${tr.traceId === selectedTraceId ? ' selected' : ''}`;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(tr.traceId === selectedTraceId));
      const bm = statusBadgeMeta(tr.status, tr.httpCode);
      const durCls = tr.durationMs >= 800 ? 'err' : (tr.durationMs >= 240 ? 'warn' : '');
      item.innerHTML = `
        <div class="trace-swatch" style="background:${tr.color}"></div>
        <div class="trace-main">
          <div class="trace-op">${tr.op}</div>
          <div class="trace-id-line">
            <span>${tr.traceId}</span>
            <span>${tr.spans.length} spans</span>
          </div>
        </div>
        <div class="trace-right">
          <span class="trace-dur ${durCls}">${fmtMs(tr.durationMs)}</span>
          <span class="trace-status-tag ${bm.cls}">${bm.text}</span>
        </div>
      `;
      item.addEventListener('click', () => {
        selectedTraceId = tr.traceId;
        const rc = tr.spans.find(s => s.isRootCause) || tr.spans[0];
        selectedSpanId = rc ? rc.spanId : null;
        renderTraceStreamAndWaterfall();
      });
      frag.appendChild(item);
    }
    const prevScrollTop = listEl.scrollTop;
    listEl.innerHTML = '';
    if (!filtered.length) {
      listEl.innerHTML = '<div class="empty-hint">当前筛选条件下暂无链路采样</div>';
    } else {
      listEl.appendChild(frag);
      listEl.scrollTop = prevScrollTop;
    }

    // Find selected trace
    const activeTr = traceBuffer.find(t => t.traceId === selectedTraceId) || filtered[0] || traceBuffer[0];
    if (activeTr && activeTr.traceId !== selectedTraceId) {
      selectedTraceId = activeTr.traceId;
      selectedSpanId = activeTr.spans[0] ? activeTr.spans[0].spanId : null;
    }
    renderWaterfall(activeTr);
  }

  function buildSpanTreeOrder(spans) {
    const childrenMap = new Map();
    const byId = new Map();
    for (const s of spans) {
      byId.set(s.spanId, s);
      const pid = s.parentSpanId || '__root__';
      if (!childrenMap.has(pid)) childrenMap.set(pid, []);
      childrenMap.get(pid).push(s);
    }
    for (const arr of childrenMap.values()) {
      arr.sort((a, b) => a.startMs - b.startMs);
    }
    const ordered = [];
    const walk = (pid, depth) => {
      const list = childrenMap.get(pid) || [];
      for (const s of list) {
        ordered.push({ span: s, depth });
        walk(s.spanId, depth + 1);
      }
    };
    walk('__root__', 0);
    return ordered;
  }

  let lastRenderedWfKey = '';
  function renderWaterfall(tr) {
    const sumEl = document.getElementById('wfSummary');
    const rulerEl = document.getElementById('wfRulerTrack');
    const rowsEl = document.getElementById('wfRows');
    if (!tr) {
      lastRenderedWfKey = '';
      sumEl.textContent = '等待采样首条链路...';
      rulerEl.innerHTML = '';
      rowsEl.innerHTML = '';
      return;
    }

    const wfKey = `${tr.traceId}|${selectedSpanId}|${showCriticalPath}|${tr.spans.length}`;
    if (wfKey === lastRenderedWfKey) return;
    lastRenderedWfKey = wfKey;
    const totalScaleMs = Math.max(10, Math.ceil(tr.durationMs * 1.04));
    const rc = tr.spans.find(s => s.isRootCause);
    const bm = statusBadgeMeta(tr.status, tr.httpCode);
    sumEl.innerHTML = `
      <span>Trace <b style="color:${tr.color}">${tr.traceId}</b> · <b>${tr.op}</b> · ${tr.spans.length} Spans · 总耗时 <b>${fmtMs(tr.durationMs)}</b></span>
      <span>${rc ? `<span class="rc-pill">根因: ${services.get(rc.serviceId)?.name || rc.serviceId} (${rc.status})</span> ` : ''}<span class="trace-status-tag ${bm.cls}">${bm.text}</span></span>
    `;

    // Millisecond Ruler (0%, 20%, 40%, 60%, 80%, 100%)
    let rulerHtml = '';
    for (let i = 0; i <= 5; i++) {
      const frac = i / 5;
      const ms = totalScaleMs * frac;
      rulerHtml += `<span class="ruler-tick" style="left:${frac * 100}%">${fmtMs(ms)}</span>`;
    }
    rulerEl.innerHTML = rulerHtml;

    const ordered = buildSpanTreeOrder(tr.spans);
    const frag = document.createDocumentFragment();
    const byId = new Map(tr.spans.map(s => [s.spanId, s]));

    for (const { span, depth } of ordered) {
      const svc = services.get(span.serviceId);
      const row = document.createElement('div');
      row.className = `span-row${span.spanId === selectedSpanId ? ' selected' : ''}${span.isRootCause ? ' root-cause' : ''}`;

      const leftPct = clamp((span.startMs / totalScaleMs) * 100, 0, 99.2);
      const widthPct = clamp((span.durationMs / totalScaleMs) * 100, 0.7, 100 - leftPct);
      const qFrac = span.durationMs > 0 ? clamp(span.queueWaitMs / span.durationMs, 0, 0.92) : 0;

      // Exponential backoff gap connector if retry attempt > 0
      let backoffHtml = '';
      if (span.attempt > 0 && span.backoffWaitMs > 0) {
        const bLeft = clamp(((span.startMs - span.backoffWaitMs) / totalScaleMs) * 100, 0, leftPct);
        const bWidth = Math.max(0.6, leftPct - bLeft);
        backoffHtml = `<div class="backoff-gap" style="left:${bLeft.toFixed(2)}%;width:${bWidth.toFixed(2)}%"></div>`;
      }

      // Red timeout cut marker line
      let toLineHtml = '';
      if (span.timedOutAtMs != null) {
        const tPct = clamp(((span.startMs + span.timedOutAtMs) / totalScaleMs) * 100, 0, 99.6);
        toLineHtml = `<div class="timeout-line" style="left:${tPct.toFixed(2)}%" title="超时截断 @${Math.round(span.timedOutAtMs)}ms"></div>`;
      }

      // Extra label placed right (or inside/left if near edge)
      const tagsTxt = [];
      tagsTxt.push(fmtMs(span.durationMs));
      if (span.attempt > 0) tagsTxt.push(`重试#${span.attempt}`);
      if (span.isProbe) tagsTxt.push('探测');
      if (span.status === 'cb_open') tagsTxt.push('熔断短路');
      if (span.status === 'fallback') tagsTxt.push('降级');
      if (span.status === 'rate_limited') tagsTxt.push('429');
      if (span.status === 'timeout') tagsTxt.push('超时截断');
      if (span.status === 'pool_exhausted') tagsTxt.push('池耗尽');
      if (span.queueWaitMs > 15) tagsTxt.push(`排队${Math.round(span.queueWaitMs)}ms`);

      const lblRightEdge = leftPct + widthPct;
      const putLeft = lblRightEdge > 74;
      const lblCls = (span.status === 'error' || span.status === 'timeout' || span.status === 'pool_exhausted') ? 'err'
        : (span.status === 'slow' || span.status === 'cb_open' ? 'warn' : (span.status === 'rate_limited' ? 'rl' : (span.status === 'fallback' ? 'fb' : '')));

      const indentPx = Math.min(44, depth * 11);
      const cpCls = showCriticalPath && span.onCriticalPath ? ' critical-path' : '';

      row.innerHTML = `
        <div class="span-meta" style="padding-left:${6 + indentPx}px">
          <span class="svc-dot" style="background:${svc ? svc.color : '#38bdf8'}"></span>
          <span class="span-svc">${svc ? svc.name : span.serviceId}</span>
          <span class="span-op">${span.operation}</span>
          ${span.isRootCause ? '<span class="span-rc-dot">根因</span>' : ''}
        </div>
        <div class="span-track">
          ${backoffHtml}
          <div class="span-bar ${span.status}${cpCls}" style="left:${leftPct.toFixed(2)}%;width:${widthPct.toFixed(2)}%">
            ${qFrac > 0.04 ? `<div class="span-queue-seg" style="width:${(qFrac * 100).toFixed(1)}%"></div>` : ''}
          </div>
          ${toLineHtml}
          <span class="span-bar-lbl ${lblCls}" style="${putLeft ? `right:${(100 - leftPct + 0.8).toFixed(2)}%` : `left:${(lblRightEdge + 0.8).toFixed(2)}%`}">${tagsTxt.join(' · ')}</span>
        </div>
      `;
      row.addEventListener('click', () => {
        selectedSpanId = span.spanId;
        renderWaterfall(tr);
      });
      frag.appendChild(row);
    }
    rowsEl.innerHTML = '';
    rowsEl.appendChild(frag);

    const selSpan = byId.get(selectedSpanId) || tr.spans[0];
    renderSpanInspector(tr, selSpan);
  }

  function renderSpanInspector(tr, sp) {
    const el = document.getElementById('spanInspector');
    if (!tr || !sp) {
      el.innerHTML = '<div class="empty-hint">点击左侧追踪记录或任意 Span 查看元信息与调用堆栈</div>';
      return;
    }
    const svc = services.get(sp.serviceId);
    const bm = statusBadgeMeta(sp.status, sp.httpCode);
    const tagEntries = Object.entries(sp.tags || {});
    let stackHtml = '';
    if (sp.stackTrace) {
      stackHtml = `
        <div class="stack-box ${sp.stackTrace.isFallback ? 'fb' : ''}">
          <div class="st-title">${sp.stackTrace.title}</div>${sp.stackTrace.lines.join('\n')}
        </div>
      `;
    }
    el.innerHTML = `
      <div class="insp-head">
        <strong>${svc ? svc.name : sp.serviceId} · ${sp.operation}</strong>
        <span class="trace-status-tag ${bm.cls}">${bm.text}</span>
      </div>
      <div class="insp-kv">
        <span>TraceID</span><b>${sp.traceId}</b>
        <span>SpanID</span><b>${sp.spanId} (父: ${sp.parentSpanId || 'ROOT'})</b>
        <span>起止偏移</span><b>${fmtMs(sp.startMs)} → ${fmtMs(sp.endMs)}</b>
        <span>总耗时</span><b class="${sp.durationMs > 600 ? 'err' : (sp.durationMs > 200 ? 'warn' : 'ok')}">${fmtMs(sp.durationMs)} (排队 ${fmtMs(sp.queueWaitMs)})</b>
        <span>HTTP状态</span><b class="${bm.cls || 'ok'}">${sp.httpCode} · ${sp.status.toUpperCase()}</b>
        <span>熔断状态</span><b>${sp.cbState}${sp.isProbe ? ' (半开探测)' : ''}</b>
        <span>重试/退避</span><b>${sp.attempt} 次${sp.backoffWaitMs > 0 ? ` · 退避 ${fmtMs(sp.backoffWaitMs)}` : ''}</b>
        <span>线程池快照</span><b>${sp.poolSnap || '--'}</b>
      </div>
      ${tagEntries.length ? `<div class="tag-list">${tagEntries.map(([k, v]) => `<span class="tag-chip">${k}=${v}</span>`).join('')}</div>` : ''}
      ${stackHtml}
    `;
  }

  /* =========================================================================
   * 13. Controls, Scenarios & UI Synchronization
   * ========================================================================= */
  function syncPolicyPanelUI() {
    const protCnt = (globalCfg.cbEnabled ? 1 : 0) + (globalCfg.rlEnabled ? 1 : 0) +
      (globalCfg.timeoutEnabled ? 1 : 0) + (globalCfg.fallbackEnabled ? 1 : 0) +
      (globalCfg.bulkheadEnabled ? 1 : 0);
    const cntEl = document.getElementById('policyOnCount');
    cntEl.textContent = `${protCnt}/5`;
    cntEl.className = `tab-count ${protCnt > 0 ? 'on' : ''}`;

    // Quick toggle pills
    const qt = (id, label, on) => {
      const el = document.getElementById(id);
      el.classList.toggle('on', on);
      el.textContent = `${label}:${on ? '开' : '关'}`;
    };
    qt('qtCB', '熔断', globalCfg.cbEnabled);
    qt('qtRL', '限流', globalCfg.rlEnabled);
    qt('qtTO', '超时', globalCfg.timeoutEnabled);
    qt('qtFB', '降级', globalCfg.fallbackEnabled);

    document.getElementById('btnShield').classList.toggle('active', protCnt >= 4);

    // Checkboxes & sliders
    document.getElementById('chkCB').checked = globalCfg.cbEnabled;
    document.getElementById('slCbThresh').value = Math.round(globalCfg.cbThreshold * 100);
    document.getElementById('valCbThresh').textContent = `${Math.round(globalCfg.cbThreshold * 100)}%`;
    document.getElementById('slCbWin').value = globalCfg.cbWindow;
    document.getElementById('valCbWin').textContent = `${globalCfg.cbWindow} 次`;
    document.getElementById('slCbSleep').value = Math.round(globalCfg.cbSleepMs / 1000);
    document.getElementById('valCbSleep').textContent = `${Math.round(globalCfg.cbSleepMs / 1000)}s`;
    document.getElementById('slCbProbes').value = globalCfg.cbHalfOpenProbes;
    document.getElementById('valCbProbes').textContent = `${globalCfg.cbHalfOpenProbes} 次`;

    document.getElementById('chkRL').checked = globalCfg.rlEnabled;
    document.getElementById('slRlRate').value = globalCfg.rlRate;
    document.getElementById('valRlRate').textContent = `${globalCfg.rlRate}/s`;
    document.getElementById('slRlBurst').value = globalCfg.rlBurst;
    document.getElementById('valRlBurst').textContent = `${globalCfg.rlBurst}`;

    document.getElementById('chkTO').checked = globalCfg.timeoutEnabled;
    document.getElementById('slTimeout').value = globalCfg.timeoutMs;
    document.getElementById('valTimeout').textContent = `${globalCfg.timeoutMs}ms`;
    document.getElementById('slRetries').value = globalCfg.maxRetries;
    document.getElementById('valRetries').textContent = `${globalCfg.maxRetries} 次`;
    document.getElementById('slBackoff').value = globalCfg.retryBackoffMs;
    document.getElementById('valBackoff').textContent = `${globalCfg.retryBackoffMs}ms`;
    document.getElementById('chkJitter').checked = globalCfg.retryJitter;

    document.getElementById('chkFB').checked = globalCfg.fallbackEnabled;
    document.getElementById('chkBulkhead').checked = globalCfg.bulkheadEnabled;

    const targetSvc = selectedScope === 'global' ? services.get('order') : services.get(selectedScope);
    const poolV = targetSvc.maxPoolOverride != null ? targetSvc.maxPoolOverride : targetSvc.pool;
    const qV = targetSvc.maxQueueOverride != null ? targetSvc.maxQueueOverride : targetSvc.queueCap;
    document.getElementById('slPool').value = poolV;
    document.getElementById('valPool').textContent = `${poolV}`;
    document.getElementById('slQueue').value = qV;
    document.getElementById('valQueue').textContent = `${qV}`;
    document.getElementById('slErrRate').value = Math.round(chaos.randomErrRate * 100);
    document.getElementById('valErrRate').textContent = `${Math.round(chaos.randomErrRate * 100)}%`;

    document.getElementById('btnStampede').classList.toggle('active', chaos.stampede);
    document.getElementById('btnPaymentSlow').classList.toggle('active', chaos.paymentSlow);
    document.getElementById('btnRandomErr').classList.toggle('active', chaos.randomErr);
    document.getElementById('btnFlashSale').classList.toggle('active', chaos.flashSale);

    syncFsmWidget();
  }

  function wireControls() {
    // Tabs
    document.querySelectorAll('.stab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('.stab-btn').forEach(b => {
          const act = b.dataset.tab === activeTab;
          b.classList.toggle('active', act);
          b.setAttribute('aria-selected', String(act));
        });
        document.getElementById('panelMetrics').classList.toggle('active', activeTab === 'metrics');
        document.getElementById('panelPolicy').classList.toggle('active', activeTab === 'policy');
        if (activeTab === 'metrics') requestAnimationFrame(drawAllCharts);
      });
    });

    // Chaos Buttons
    document.getElementById('btnStampede').addEventListener('click', () => {
      chaos.stampede = !chaos.stampede;
      captureSnapshot(chaos.stampede ? '击穿注入前' : '击穿恢复前');
      recordChartEvent(chaos.stampede ? '缓存击穿' : '击穿恢复', chaos.stampede ? '#f59e0b' : '#22c55e');
      showToast(chaos.stampede ? '已注入缓存击穿风暴：Redis 命中率跌至 ~6%' : '已恢复 Redis 缓存命中率', chaos.stampede ? 'warn' : 'ok');
      syncPolicyPanelUI();
    });

    document.getElementById('btnPaymentSlow').addEventListener('click', () => {
      chaos.paymentSlow = !chaos.paymentSlow;
      captureSnapshot(chaos.paymentSlow ? '慢雪崩前' : '慢支付恢复前');
      recordChartEvent(chaos.paymentSlow ? '支付3s慢' : '支付恢复', chaos.paymentSlow ? '#ef4444' : '#22c55e');
      if (chaos.paymentSlow) {
        selectedEdgeKey = 'order->payment';
        showToast('已注入支付 3s 慢下游！观察订单池与网关池多米诺耗尽', 'err');
      } else {
        showToast('支付下游延迟已恢复，等待熔断器冷却探测闭合', 'ok');
      }
      syncPolicyPanelUI();
    });

    document.getElementById('btnRandomErr').addEventListener('click', () => {
      chaos.randomErr = !chaos.randomErr;
      captureSnapshot(chaos.randomErr ? '异常注入前' : '异常清除前');
      recordChartEvent(chaos.randomErr ? '随机异常' : '异常恢复', chaos.randomErr ? '#ef4444' : '#22c55e');
      showToast(chaos.randomErr ? `已注入 ${Math.round(chaos.randomErrRate * 100)}% 随机 500 报错；调高重试次数可见重试风暴` : '已关闭随机异常注入', chaos.randomErr ? 'err' : 'ok');
      syncPolicyPanelUI();
    });

    document.getElementById('btnFlashSale').addEventListener('click', () => {
      chaos.flashSale = !chaos.flashSale;
      captureSnapshot(chaos.flashSale ? '秒杀前' : '秒杀结束前');
      recordChartEvent(chaos.flashSale ? '秒杀10x' : '流量恢复', chaos.flashSale ? '#c084fc' : '#22c55e');
      showToast(chaos.flashSale ? (globalCfg.rlEnabled ? '秒杀 10x 流量涌入！令牌桶正在削峰放行' : '秒杀 10x 流量涌入！建议开启令牌桶限流保护') : '已恢复常规电商流量基线', chaos.flashSale ? 'warn' : 'ok');
      syncPolicyPanelUI();
    });

    document.getElementById('btnShield').addEventListener('click', () => {
      const turnOn = !(globalCfg.cbEnabled && globalCfg.timeoutEnabled && globalCfg.fallbackEnabled && globalCfg.bulkheadEnabled);
      captureSnapshot(turnOn ? '裸奔保护前' : '关闭保护前');
      globalCfg.cbEnabled = turnOn;
      globalCfg.rlEnabled = turnOn;
      globalCfg.timeoutEnabled = turnOn;
      globalCfg.fallbackEnabled = turnOn;
      globalCfg.bulkheadEnabled = turnOn;
      if (!turnOn) {
        for (const e of edgeList) { e.cbState = 'CLOSED'; e.cbWindowArr.length = 0; e.cbFailureRate = 0; }
      }
      recordChartEvent(turnOn ? '全套保护' : '关闭保护', turnOn ? '#22c55e' : '#ef4444');
      showToast(turnOn ? '已开启全套弹性保护：熔断 + 限流 + 450ms超时 + 舱壁 + 降级' : '已切回裸奔模式 (无弹性保护)', turnOn ? 'ok' : 'warn');
      syncPolicyPanelUI();
      drawAllCharts();
    });

    document.getElementById('btnRestore').addEventListener('click', () => {
      captureSnapshot('恢复前状态');
      chaos.stampede = false; chaos.paymentSlow = false; chaos.randomErr = false; chaos.flashSale = false;
      activeDbQueries = 0;
      for (const e of edgeList) {
        e.cbState = 'CLOSED'; e.cbWindowArr.length = 0; e.cbFailureRate = 0;
        e.cbHalfInFlight = 0; e.cbHalfSuccess = 0; e.cbHalfTotal = 0;
      }
      const gw = services.get('gateway');
      gw.tokens = globalCfg.rlBurst;
      recordChartEvent('全部恢复', '#22c55e');
      showToast('已清除全部混沌故障并重置熔断器至 CLOSED', 'ok');
      syncPolicyPanelUI();
      drawAllCharts();
    });

    document.getElementById('btnPauseSim').addEventListener('click', (ev) => {
      simRunning = !simRunning;
      ev.currentTarget.textContent = simRunning ? '暂停' : '继续';
      document.getElementById('livePill').classList.toggle('paused', !simRunning);
      document.getElementById('liveText').textContent = simRunning ? '实时仿真' : '已暂停';
    });

    document.getElementById('btnSnap').addEventListener('click', () => {
      captureSnapshot('手动快照');
      showToast('已记录当前指标作为对比基准', 'info');
    });

    // Quick toggles & checkboxes synchronized
    const toggleCB = (val) => {
      captureSnapshot(val ? '开熔断前' : '关熔断前');
      globalCfg.cbEnabled = val;
      if (!val) {
        for (const e of edgeList) { e.cbState = 'CLOSED'; e.cbWindowArr.length = 0; e.cbFailureRate = 0; }
      }
      recordChartEvent(val ? '开熔断' : '关熔断', val ? '#22c55e' : '#94a3b8');
      syncPolicyPanelUI();
    };
    const toggleRL = (val) => {
      captureSnapshot(val ? '开限流前' : '关限流前');
      globalCfg.rlEnabled = val;
      recordChartEvent(val ? '开限流' : '关限流', val ? '#c084fc' : '#94a3b8');
      syncPolicyPanelUI();
    };
    const toggleTO = (val) => {
      captureSnapshot(val ? '开超时前' : '关超时前');
      globalCfg.timeoutEnabled = val;
      recordChartEvent(val ? '开超时' : '关超时', val ? '#38bdf8' : '#94a3b8');
      syncPolicyPanelUI();
    };
    const toggleFB = (val) => {
      captureSnapshot(val ? '开降级前' : '关降级前');
      globalCfg.fallbackEnabled = val;
      recordChartEvent(val ? '开降级' : '关降级', val ? '#38bdf8' : '#94a3b8');
      syncPolicyPanelUI();
    };

    document.getElementById('qtCB').addEventListener('click', () => toggleCB(!globalCfg.cbEnabled));
    document.getElementById('qtRL').addEventListener('click', () => toggleRL(!globalCfg.rlEnabled));
    document.getElementById('qtTO').addEventListener('click', () => toggleTO(!globalCfg.timeoutEnabled));
    document.getElementById('qtFB').addEventListener('click', () => toggleFB(!globalCfg.fallbackEnabled));

    document.getElementById('chkCB').addEventListener('change', (e) => toggleCB(e.target.checked));
    document.getElementById('chkRL').addEventListener('change', (e) => toggleRL(e.target.checked));
    document.getElementById('chkTO').addEventListener('change', (e) => toggleTO(e.target.checked));
    document.getElementById('chkFB').addEventListener('change', (e) => toggleFB(e.target.checked));
    document.getElementById('chkBulkhead').addEventListener('change', (e) => {
      globalCfg.bulkheadEnabled = e.target.checked;
      recordChartEvent(globalCfg.bulkheadEnabled ? '舱壁隔离' : '关闭舱壁', '#38bdf8');
      syncPolicyPanelUI();
    });
    document.getElementById('chkJitter').addEventListener('change', (e) => {
      globalCfg.retryJitter = e.target.checked;
    });

    // Scope selector
    document.getElementById('scopeSelect').addEventListener('change', (e) => {
      selectedScope = e.target.value;
      if (selectedScope !== 'global') {
        selectedServiceId = selectedScope;
        const inc = edgeList.find(ed => ed.to === selectedScope);
        if (inc) selectedEdgeKey = inc.key;
        for (const s of serviceList) s.el.classList.toggle('selected', s.id === selectedScope);
      }
      syncPolicyPanelUI();
    });

    // Sliders
    const bindSlider = (id, fn) => {
      document.getElementById(id).addEventListener('input', (e) => {
        fn(Number(e.target.value));
        syncPolicyPanelUI();
      });
    };
    bindSlider('slCbThresh', (v) => { globalCfg.cbThreshold = v / 100; });
    bindSlider('slCbWin', (v) => { globalCfg.cbWindow = v; });
    bindSlider('slCbSleep', (v) => { globalCfg.cbSleepMs = v * 1000; });
    bindSlider('slCbProbes', (v) => { globalCfg.cbHalfOpenProbes = v; });
    bindSlider('slRlRate', (v) => { globalCfg.rlRate = v; });
    bindSlider('slRlBurst', (v) => {
      globalCfg.rlBurst = v;
      const gw = services.get('gateway');
      gw.tokens = Math.min(gw.tokens, v);
    });
    bindSlider('slTimeout', (v) => { globalCfg.timeoutMs = v; });
    bindSlider('slRetries', (v) => {
      globalCfg.maxRetries = v;
      if (v >= 2 && chaos.randomErr) recordChartEvent(`重试x${v}`, '#f59e0b');
    });
    bindSlider('slBackoff', (v) => { globalCfg.retryBackoffMs = v; });
    bindSlider('slPool', (v) => {
      if (selectedScope === 'global') {
        for (const s of serviceList) s.maxPoolOverride = v;
      } else {
        services.get(selectedScope).maxPoolOverride = v;
      }
    });
    bindSlider('slQueue', (v) => {
      if (selectedScope === 'global') {
        for (const s of serviceList) s.maxQueueOverride = v;
      } else {
        services.get(selectedScope).maxQueueOverride = v;
      }
    });
    bindSlider('slErrRate', (v) => { chaos.randomErrRate = v / 100; });

    // Trace Filters & Controls
    document.querySelectorAll('.fp-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        traceFilter = btn.dataset.filter;
        document.querySelectorAll('.fp-btn').forEach(b => b.classList.toggle('active', b === btn));
        renderTraceStreamAndWaterfall();
      });
    });
    document.getElementById('btnCriticalPath').addEventListener('click', (ev) => {
      showCriticalPath = !showCriticalPath;
      ev.currentTarget.classList.toggle('active', showCriticalPath);
      renderTraceStreamAndWaterfall();
    });
    document.getElementById('btnPauseTrace').addEventListener('click', (ev) => {
      tracePaused = !tracePaused;
      ev.currentTarget.classList.toggle('active', tracePaused);
      ev.currentTarget.textContent = tracePaused ? '恢复采样' : '暂停采样';
    });

    // Vertical Splitter Resize
    const splitter = document.getElementById('wfSplitter');
    let dragging = false;
    let startY = 0;
    let startH = 234;
    splitter.addEventListener('pointerdown', (e) => {
      if (window.innerWidth <= 1080) return;
      dragging = true;
      startY = e.clientY;
      startH = document.getElementById('bottomWorkspace').getBoundingClientRect().height;
      splitter.classList.add('dragging');
      splitter.setPointerCapture(e.pointerId);
    });
    splitter.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dy = startY - e.clientY;
      const nextH = clamp(startH + dy, 150, Math.min(420, window.innerHeight - 280));
      document.documentElement.style.setProperty('--bottom-h', `${Math.round(nextH)}px`);
      layoutTopology();
      drawAllCharts();
    });
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      splitter.classList.remove('dragging');
      layoutTopology();
      drawAllCharts();
    };
    splitter.addEventListener('pointerup', endDrag);
    splitter.addEventListener('pointercancel', endDrag);
    splitter.addEventListener('keydown', (e) => {
      const cur = document.getElementById('bottomWorkspace').getBoundingClientRect().height;
      if (e.key === 'ArrowUp') {
        document.documentElement.style.setProperty('--bottom-h', `${Math.round(clamp(cur + 24, 150, 420))}px`);
        layoutTopology(); drawAllCharts();
      } else if (e.key === 'ArrowDown') {
        document.documentElement.style.setProperty('--bottom-h', `${Math.round(clamp(cur - 24, 150, 420))}px`);
        layoutTopology(); drawAllCharts();
      }
    });
  }

  /* =========================================================================
   * 14. Warm-Up Baseline Seeding (So Charts & Traces are Alive on Frame 1!)
   * ========================================================================= */
  function seedWarmupHistory() {
    // Run 42 virtual seconds through the REAL simulation engine before first paint
    const steps = 42 * 20;
    for (let i = 0; i < steps; i++) {
      stepSim(50);
    }
    // Keep trace list crisp and select first real trace
    if (traceBuffer.length) {
      selectedTraceId = traceBuffer[0].traceId;
      selectedSpanId = traceBuffer[0].spans[0] ? traceBuffer[0].spans[0].spanId : null;
    }
    captureSnapshot('健康基线');
  }

  /* =========================================================================
   * 15. Main Animation Loop & Resize Observer
   * ========================================================================= */
  function frame(ts) {
    if (!lastFrameTs) lastFrameTs = ts;
    const dt = clamp(ts - lastFrameTs, 0, 64);
    lastFrameTs = ts;

    stepSim(dt);
    drawTopologyCanvas();

    domRefreshAccum += dt;
    if (domRefreshAccum >= 180) {
      domRefreshAccum = 0;
      refreshTelemetryDOM();
    }
    requestAnimationFrame(frame);
  }

  // Expose lightweight read-only debug getter for automated inspection (no state mutation)
  window.__TRACEMESH__ = {
    getState() {
      const gw = services.get('gateway');
      const ord = services.get('order');
      const pay = services.get('payment');
      const last = history[history.length - 1] || null;
      return {
        simTimeMs,
        traceCount: traceBuffer.length,
        historyCount: history.length,
        lastMetrics: last,
        chaos: { ...chaos },
        cfg: { ...globalCfg },
        gwActive: gw.active, gwPool: poolCapFor(gw, 'checkout') + (globalCfg.bulkheadEnabled ? poolCapFor(gw, 'browse') : 0), gwQueue: gw.queue.length, gwTokens: gw.tokens, gw429: gw.total429,
        ordActive: ord.active, ordQueue: ord.queue.length,
        payActive: pay.active, payQueue: pay.queue.length,
        orderPaymentCB: edges.get('order->payment').cbState,
        orderPaymentFailRate: edges.get('order->payment').cbFailureRate,
        selectedTrace: traceBuffer.find(t => t.traceId === selectedTraceId) || null
      };
    }
  };

  // Boot
  buildTopologyDOM();
  wireControls();
  layoutTopology();
  seedWarmupHistory();
  syncPolicyPanelUI();
  refreshTelemetryDOM();
  updateKpisAndComparison();
  drawAllCharts();

  const ro = new ResizeObserver(() => {
    layoutTopology();
    drawAllCharts();
  });
  ro.observe(topoPane);
  window.addEventListener('resize', () => {
    layoutTopology();
    drawAllCharts();
  });

  requestAnimationFrame(frame);
})();