/* ===== TRACE_ENGINE_START ===== */
(() => {
  'use strict';

  /* =========================================================================
   * 1. Core Domain Model: 8 E-Commerce Microservices & Dependency DAG Edges
   * ========================================================================= */
  const SERVICE_DEFS = [
    { id: 'gateway',   name: '入口网关',   en: 'API-GATEWAY',  color: '#38bdf8', tier: 0, row: 1.5, baseMs: 4,  jitterMs: 2,  pool: 28, queue: 28, port: 8080 },
    { id: 'auth',      name: '鉴权服务',   en: 'AUTH-SVC',     color: '#818cf8', tier: 1, row: 0,   baseMs: 9,  jitterMs: 4,  pool: 20, queue: 20, port: 8101 },
    { id: 'catalog',   name: '商品目录',   en: 'CATALOG-SVC',  color: '#34d399', tier: 1, row: 1,   baseMs: 14, jitterMs: 6,  pool: 16, queue: 22, port: 8102 },
    { id: 'cart',      name: '购物车',     en: 'CART-SVC',     color: '#2dd4bf', tier: 1, row: 2,   baseMs: 12, jitterMs: 5,  pool: 16, queue: 20, port: 8103 },
    { id: 'order',     name: '订单服务',   en: 'ORDER-SVC',    color: '#fbbf24', tier: 1, row: 3,   baseMs: 16, jitterMs: 6,  pool: 16, queue: 20, port: 8104 },
    { id: 'redis',     name: 'Redis 缓存', en: 'REDIS-CACHE',  color: '#f472b6', tier: 2, row: 0.5, baseMs: 3,  jitterMs: 2,  pool: 36, queue: 30, port: 6379 },
    { id: 'inventory', name: '库存服务',   en: 'INVENTORY',    color: '#a3e635', tier: 2, row: 2,   baseMs: 15, jitterMs: 7,  pool: 16, queue: 20, port: 8201 },
    { id: 'payment',   name: '支付服务',   en: 'PAYMENT-SVC',  color: '#fb923c', tier: 2, row: 3,   baseMs: 38, jitterMs: 14, pool: 18, queue: 22, port: 8202 }
  ];

  const EDGE_DEFS = [
    { from: 'gateway', to: 'auth',      labelPos: 0.48, curveOffset: -20 },
    { from: 'gateway', to: 'catalog',   labelPos: 0.52, curveOffset: -8  },
    { from: 'gateway', to: 'cart',      labelPos: 0.52, curveOffset: 8   },
    { from: 'gateway', to: 'order',     labelPos: 0.48, curveOffset: 24  },
    { from: 'auth',    to: 'redis',     labelPos: 0.50, curveOffset: -14 },
    { from: 'catalog', to: 'redis',     labelPos: 0.48, curveOffset: 10  },
    { from: 'cart',    to: 'redis',     labelPos: 0.36, curveOffset: -28 },
    { from: 'cart',    to: 'inventory', labelPos: 0.52, curveOffset: 10  },
    { from: 'order',   to: 'inventory', labelPos: 0.50, curveOffset: -16 },
    { from: 'order',   to: 'payment',   labelPos: 0.52, curveOffset: 10  }
  ];

  const STATUS_COLORS = {
    ok: '#22c55e',
    slow: '#f59e0b',
    error: '#ef4444',
    timeout: '#ef4444',
    pool_exhausted: '#ef4444',
    cb_open: '#f97316',
    rate_limited: '#c084fc',
    fallback: '#38bdf8',
    probe: '#facc15'
  };

  /* =========================================================================
   * 2. Simulation State
   * ========================================================================= */
  let simTimeMs = 0;
  let simRunning = true;
  let tracePaused = false;
  let showCriticalPath = true;
  let selectedServiceId = 'payment';
  let selectedEdgeKey = 'order->payment';
  let selectedScope = 'global';
  let selectedTraceId = null;
  let selectedSpanId = null;
  let traceFilter = 'all';
  let activeTab = 'metrics';
  let lastFrameTs = 0;
  let reqSeq = 1000;
  let spanSeq = 1;
  let arrivalCarry = 0;
  let activeDbQueries = 0;

  // Chaos scenario flags
  const chaos = {
    stampede: false,
    paymentSlow: false,
    randomErr: false,
    flashSale: false,
    randomErrRate: 0.35
  };

  // Global / default resilience policies (start unguarded so 1-click chaos immediately shows avalanche)
  const globalCfg = {
    cbEnabled: false,
    cbThreshold: 0.50,
    cbWindow: 12,
    cbSleepMs: 5000,
    cbHalfOpenProbes: 3,
    rlEnabled: false,
    rlRate: 34,
    rlBurst: 44,
    timeoutEnabled: false,
    timeoutMs: 450,
    maxRetries: 0,
    retryBackoffMs: 70,
    retryJitter: true,
    bulkheadEnabled: false,
    fallbackEnabled: false
  };

  // Live service map
  const services = new Map();
  const serviceList = [];
  for (const d of SERVICE_DEFS) {
    const svc = {
      ...d,
      maxPool: d.pool,
      maxQueue: d.queue,
      queueCap: d.queue,
      active: 0,
      activeCheckout: 0,
      activeBrowse: 0,
      queue: [],
      // Optional per-service policy overrides (inherit global unless explicitly scoped)
      maxPoolOverride: null,
      maxQueueOverride: null,
      tokens: globalCfg.rlBurst,
      total429: 0,
      recentReqs: [],    // { t, ms, ok, err, fb, rl }
      el: null,
      ui: {}
    };
    services.set(d.id, svc);
    serviceList.push(svc);
  }

  // Live edge map with Hystrix/Resilience4j 3-state Circuit Breaker
  const edges = new Map();
  const edgeList = [];
  for (const d of EDGE_DEFS) {
    const key = `${d.from}->${d.to}`;
    const edge = {
      ...d,
      key,
      cbState: 'CLOSED', // CLOSED | OPEN | HALF_OPEN
      cbWindowArr: [],   // booleans: true = failure
      cbFailureRate: 0,
      cbOpenedAt: 0,
      cbHalfInFlight: 0,
      cbHalfSuccess: 0,
      cbHalfTotal: 0,
      cbShortCircuits: 0,
      recentCalls: [],   // { t, ms, status }
      geom: { x1: 0, y1: 0, x2: 0, y2: 0, cx1: 0, cy1: 0, cx2: 0, cy2: 0, lx: 0, ly: 0 },
      pillEl: null
    };
    edges.set(key, edge);
    edgeList.push(edge);
  }

  // Active particle pool (rendered on topology canvas)
  const particles = [];
  const pulses = []; // shockwaves on CB open / 429 / error / timeout

  // Traces ring buffer
  const MAX_TRACES = 72;
  const traceBuffer = [];
  const activeTraces = new Map(); // traceId -> trace state

  // 1-second bucket time-series telemetry (60 points)
  const MAX_HISTORY = 60;
  const history = []; // { t, p50, p95, p99, rpsOk, rpsFb, rpsRl, rpsErr, errPct, gwPoolPct, hitRate }
  const chartEvents = []; // { t, label, color }
  let bucketAccumMs = 0;
  const currentBucket = {
    latencies: [],
    ok: 0,
    fb: 0,
    rl: 0,
    err: 0,
    cacheHit: 0,
    cacheMiss: 0
  };
  let sloBudget = 100.0; // remaining error budget %
  let lastSloBurn = 0.0;
  let baselineSnapshot = null; // { label, avail, p99, poolPct }

  /* =========================================================================
   * 3. Helpers & Randomness
   * ========================================================================= */
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function rand(lo, hi) { return lo + Math.random() * (hi - lo); }
  function randHex(len) {
    const chars = '0123456789abcdef';
    let s = '';
    for (let i = 0; i < len; i++) s += chars[(Math.random() * 16) | 0];
    return s;
  }
  function traceColor(traceId) {
    let h = 0;
    for (let i = 0; i < traceId.length; i++) h = (h * 31 + traceId.charCodeAt(i)) | 0;
    const hue = ((h % 360) + 360) % 360;
    return `hsl(${hue}, 82%, 64%)`;
  }
  function fmtMs(ms) {
    if (!Number.isFinite(ms)) return '0ms';
    if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
    if (ms >= 100) return `${Math.round(ms)}ms`;
    return `${ms.toFixed(ms < 10 ? 1 : 0)}ms`;
  }
  function percentile(arr, p) {
    if (!arr.length) return 0;
    const s = arr.slice().sort((a, b) => a - b);
    const idx = clamp(Math.ceil((p / 100) * s.length) - 1, 0, s.length - 1);
    return s[idx];
  }
  function edgeKey(a, b) { return `${a}->${b}`; }

  let toastTimer = null;
  function showToast(msg, level = 'info') {
    const el = document.getElementById('eventToast');
    el.textContent = msg;
    el.className = `event-toast show ${level}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.classList.remove('show'); }, 2800);
  }

  function recordChartEvent(label, color) {
    chartEvents.push({ t: simTimeMs, label, color });
    if (chartEvents.length > 24) chartEvents.shift();
  }

  function captureSnapshot(label) {
    const last = history[history.length - 1];
    if (!last) return;
    const total = last.rpsOk + last.rpsFb + last.rpsRl + last.rpsErr;
    const avail = total > 0 ? ((last.rpsOk + last.rpsFb) / total) * 100 : 100;
    baselineSnapshot = {
      label,
      avail,
      p99: last.p99,
      poolPct: last.gwPoolPct
    };
    document.getElementById('cmpTitle').textContent = `对比基准 · ${label}`;
    updateComparisonUI();
  }

  function updateComparisonUI() {
    const last = history[history.length - 1];
    if (!last) return;
    const total = last.rpsOk + last.rpsFb + last.rpsRl + last.rpsErr;
    const avail = total > 0 ? ((last.rpsOk + last.rpsFb) / total) * 100 : 100;

    const availCurEl = document.getElementById('cmpAvailCur');
    const p99CurEl = document.getElementById('cmpP99Cur');
    const poolCurEl = document.getElementById('cmpPoolCur');

    availCurEl.textContent = `${avail.toFixed(1)}%`;
    availCurEl.className = `cur ${avail >= 95 ? 'good' : (avail < 80 ? 'bad' : '')}`;

    p99CurEl.textContent = fmtMs(last.p99);
    p99CurEl.className = `cur ${last.p99 <= 220 ? 'good' : (last.p99 >= 800 ? 'bad' : '')}`;

    poolCurEl.textContent = `${Math.round(last.gwPoolPct)}%`;
    poolCurEl.className = `cur ${last.gwPoolPct <= 55 ? 'good' : (last.gwPoolPct >= 85 ? 'bad' : '')}`;

    if (baselineSnapshot) {
      document.getElementById('cmpAvailOld').textContent = `${baselineSnapshot.avail.toFixed(1)}%`;
      document.getElementById('cmpP99Old').textContent = fmtMs(baselineSnapshot.p99);
      document.getElementById('cmpPoolOld').textContent = `${Math.round(baselineSnapshot.poolPct)}%`;
    } else {
      document.getElementById('cmpAvailOld').textContent = '--';
      document.getElementById('cmpP99Old').textContent = '--';
      document.getElementById('cmpPoolOld').textContent = '--';
    }
  }

  /* =========================================================================
   * 4. Resilience4j 3-State Circuit Breaker Logic (Per Edge)
   * ========================================================================= */
  function cbTick(now) {
    for (const edge of edgeList) {
      if (!globalCfg.cbEnabled) {
        if (edge.cbState !== 'CLOSED') {
          edge.cbState = 'CLOSED';
          edge.cbWindowArr.length = 0;
          edge.cbFailureRate = 0;
        }
        continue;
      }
      if (edge.cbState === 'OPEN') {
        if (now - edge.cbOpenedAt >= globalCfg.cbSleepMs) {
          edge.cbState = 'HALF_OPEN';
          edge.cbHalfInFlight = 0;
          edge.cbHalfSuccess = 0;
          edge.cbHalfTotal = 0;
          recordChartEvent(`半开:${edge.to}`, '#f59e0b');
          showToast(`熔断器 ${edge.from}→${edge.to} 冷却结束，进入 HALF-OPEN 探测`, 'warn');
        }
      }
    }
  }

  function cbAllowCall(edge) {
    if (!globalCfg.cbEnabled) return { allowed: true, probe: false };
    if (edge.cbState === 'CLOSED') return { allowed: true, probe: false };
    if (edge.cbState === 'OPEN') {
      edge.cbShortCircuits++;
      return { allowed: false, probe: false };
    }
    // HALF_OPEN: allow limited probe requests only
    if (edge.cbHalfInFlight + edge.cbHalfTotal < globalCfg.cbHalfOpenProbes) {
      edge.cbHalfInFlight++;
      return { allowed: true, probe: true };
    }
    edge.cbShortCircuits++;
    return { allowed: false, probe: false };
  }

  function cbRecordResult(edge, isFailure, isProbe) {
    if (!globalCfg.cbEnabled) return;
    if (isProbe && edge.cbState === 'HALF_OPEN') {
      edge.cbHalfInFlight = Math.max(0, edge.cbHalfInFlight - 1);
      edge.cbHalfTotal++;
      if (isFailure) {
        edge.cbState = 'OPEN';
        edge.cbOpenedAt = simTimeMs;
        edge.cbHalfInFlight = 0;
        edge.cbHalfSuccess = 0;
        edge.cbHalfTotal = 0;
        recordChartEvent(`再跳闸:${edge.to}`, '#f97316');
        showToast(`探测失败! ${edge.from}→${edge.to} 重新跳闸 OPEN`, 'err');
      } else {
        edge.cbHalfSuccess++;
        if (edge.cbHalfSuccess >= globalCfg.cbHalfOpenProbes) {
          edge.cbState = 'CLOSED';
          edge.cbWindowArr.length = 0;
          edge.cbFailureRate = 0;
          recordChartEvent(`恢复:${edge.to}`, '#22c55e');
          showToast(`探测全部通过! ${edge.from}→${edge.to} 恢复 CLOSED`, 'ok');
        }
      }
      return;
    }

    if (edge.cbState === 'CLOSED') {
      edge.cbWindowArr.push(isFailure ? 1 : 0);
      while (edge.cbWindowArr.length > globalCfg.cbWindow) edge.cbWindowArr.shift();
      let fails = 0;
      for (const f of edge.cbWindowArr) fails += f;
      edge.cbFailureRate = edge.cbWindowArr.length ? fails / edge.cbWindowArr.length : 0;
      const minSamples = Math.min(globalCfg.cbWindow, Math.max(5, Math.ceil(globalCfg.cbWindow * 0.5)));
      if (edge.cbWindowArr.length >= minSamples && edge.cbFailureRate >= globalCfg.cbThreshold) {
        edge.cbState = 'OPEN';
        edge.cbOpenedAt = simTimeMs;
        recordChartEvent(`熔断:${edge.to}`, '#f97316');
        showToast(`触发熔断! ${edge.from}→${edge.to} 失败率 ${(edge.cbFailureRate * 100).toFixed(0)}% → OPEN`, 'warn');
        spawnPulse(edge.geom.lx, edge.geom.ly, '#f97316', 28);
      }
    }
  }

  /* =========================================================================
   * 5. Visual Particle & Pulse Emitters
   * ========================================================================= */
  function spawnParticle(edge, tColor, status, reverse = false, speedMul = 1) {
    if (!edge) return;
    if (particles.length > 155) particles.shift();
    particles.push({
      edge,
      t: reverse ? 1 : 0,
      dir: reverse ? -1 : 1,
      speed: rand(1.15, 1.85) * speedMul,
      tColor,
      statusColor: STATUS_COLORS[status] || '#22c55e',
      isErr: status === 'error' || status === 'timeout' || status === 'cb_open' || status === 'pool_exhausted',
      isProbe: status === 'probe',
      size: status === 'probe' ? 4.4 : (status === 'cb_open' || status === 'rate_limited' ? 3.8 : 3.2)
    });
  }

  function spawnPulse(x, y, color, maxR = 26) {
    if (pulses.length > 48) pulses.shift();
    pulses.push({ x, y, r: 4, maxR, alpha: 0.9, color });
  }

  function nodeCenter(svc) {
    if (!svc.el) return { x: 0, y: 0 };
    return {
      x: svc.el.offsetLeft + svc.el.offsetWidth / 2,
      y: svc.el.offsetTop + svc.el.offsetHeight / 2
    };
  }

  /* =========================================================================
   * 6. Realistic Stack Trace Generator (Layered Microservice Call Stacks)
   * ========================================================================= */
  function buildStackTrace(span, traceOp) {
    const svc = services.get(span.serviceId);
    const clsMap = {
      gateway: 'com.tracemesh.gateway.ReactiveRouterFilter',
      auth: 'com.tracemesh.auth.TokenVerifierService',
      catalog: 'com.tracemesh.catalog.ProductQueryHandler',
      cart: 'com.tracemesh.cart.CartMutationService',
      order: 'com.tracemesh.order.CheckoutOrchestrator',
      redis: 'io.lettuce.core.protocol.AsyncCommandHandler',
      inventory: 'com.tracemesh.inventory.StockReservationDao',
      payment: 'com.tracemesh.payment.GatewayChargeClient'
    };
    const cls = clsMap[span.serviceId] || 'com.tracemesh.core.ServiceInvoker';
    if (span.status === 'timeout') {
      return {
        title: `TimeoutException: 下游调用超过 ${Math.round(span.timedOutAtMs || globalCfg.timeoutMs)}ms 被强制截断`,
        lines: [
          `at ${cls}.invoke(${span.serviceId}.java:${112 + (span.attempt * 7)})`,
          `at io.github.resilience4j.timelimiter.TimeLimiter.execute(TimeLimiter.java:89)`,
          `at com.tracemesh.mesh.RpcClient.awaitResponse(RpcClient.java:214)`,
          `at com.tracemesh.gateway.NettyHttpServer.dispatch(NettyHttpServer.java:64) [${traceOp}]`,
          `Caused by: java.util.concurrent.TimeoutException: pool=${span.poolSnap}`
        ]
      };
    }
    if (span.status === 'pool_exhausted') {
      return {
        title: `RejectedExecutionException: ${svc ? svc.name : span.serviceId} 线程池与队列已饱和`,
        lines: [
          `at com.tracemesh.mesh.BoundedExecutor.submit(BoundedExecutor.java:78)`,
          `  -> active=${span.poolSnap} (队列溢出/等待超时)`,
          `at ${cls}.handleRequest(${span.serviceId}.java:49)`,
          `at com.tracemesh.gateway.BulkheadFilter.filter(BulkheadFilter.java:103)`
        ]
      };
    }
    if (span.status === 'cb_open') {
      return {
        title: `CallNotPermittedException: 熔断器 OPEN，毫秒级快速短路保护下游`,
        lines: [
          `at io.github.resilience4j.circuitbreaker.CircuitBreaker.acquire(CircuitBreaker.java:142)`,
          `  -> state=OPEN, edge=${span.tags['peer.edge'] || span.serviceId}`,
          `at ${cls}.callDownstream(${span.serviceId}.java:96)`,
          `  -> 已阻止线程占用，等待冷却进入 HALF_OPEN 探测`
        ]
      };
    }
    if (span.status === 'rate_limited') {
      return {
        title: `RateLimitExceededException (HTTP 429): 令牌桶耗尽，请求在入口被削峰`,
        lines: [
          `at com.tracemesh.gateway.TokenBucketLimiter.tryAcquire(TokenBucketLimiter.java:61)`,
          `  -> tokens=${span.tags['rate.tokens'] || '0.0'}, rate=${globalCfg.rlRate}/s, burst=${globalCfg.rlBurst}`,
          `at com.tracemesh.gateway.EdgeFilterChain.proceed(EdgeFilterChain.java:44)`
        ]
      };
    }
    if (span.status === 'fallback') {
      return {
        isFallback: true,
        title: `GracefulFallbackApplied: ${span.errorMsg || '已触发优雅降级兜底'}`,
        lines: [
          `at com.tracemesh.mesh.FallbackRegistry.resolve(FallbackRegistry.java:53)`,
          `  -> strategy=${span.tags['fallback.strategy'] || 'local_snapshot'}`,
          `  -> originError=${span.tags['origin.error'] || 'DEGRADED'}`,
          `at ${cls}.recover(${span.serviceId}.java:188) [HTTP ${span.httpCode}]`
        ]
      };
    }
    if (span.status === 'error') {
      return {
        title: `InternalServerError (HTTP 500): ${span.errorMsg || '下游依赖返回未捕获异常'}`,
        lines: [
          `at ${cls}.execute(${span.serviceId}.java:154)`,
          `at com.tracemesh.mesh.RetryDecorator.run(RetryDecorator.java:81) [attempt=${span.attempt}]`,
          `at com.tracemesh.mesh.RpcServerInterceptor.onMessage(RpcServerInterceptor.java:108)`,
          `Caused by: java.sql.SQLTransientConnectionException: Downstream fault injected`
        ]
      };
    }
    return null;
  }

  /* =========================================================================
   * 7. True Asynchronous Discrete-Event Execution Engine
   *    (Real thread pools, queues, blocking holds, timeouts, backoff retries!)
   * ========================================================================= */
  const scheduledTimers = []; // { at, fn }
  function scheduleAt(delayMs, fn) {
    scheduledTimers.push({ at: simTimeMs + Math.max(0.2, delayMs), fn });
  }

  function processTimers() {
    if (!scheduledTimers.length) return;
    const frameEndMs = simTimeMs;
    let guard = 0;
    while (guard++ < 6000) {
      let idx = -1;
      let minAt = Infinity;
      for (let i = 0; i < scheduledTimers.length; i++) {
        const at = scheduledTimers[i].at;
        if (at <= frameEndMs && at < minAt) {
          minAt = at;
          idx = i;
        }
      }
      if (idx === -1) break;
      const item = scheduledTimers[idx];
      scheduledTimers.splice(idx, 1);
      simTimeMs = item.at;
      item.fn();
    }
    simTimeMs = frameEndMs;
  }

  function poolCapFor(svc, lane) {
    const total = svc.maxPoolOverride != null ? svc.maxPoolOverride : svc.pool;
    if (svc.id === 'gateway' && globalCfg.bulkheadEnabled) {
      if (lane === 'checkout') return Math.max(2, Math.floor(total * 0.4));
      return Math.max(2, total - Math.floor(total * 0.4));
    }
    return total;
  }

  function queueCapFor(svc) {
    return svc.maxQueueOverride != null ? svc.maxQueueOverride : svc.queueCap;
  }

  function tryAcquireWorker(svc, lane) {
    if (svc.id === 'gateway' && globalCfg.bulkheadEnabled) {
      const cap = poolCapFor(svc, lane);
      const cur = lane === 'checkout' ? svc.activeCheckout : svc.activeBrowse;
      if (cur < cap) {
        if (lane === 'checkout') svc.activeCheckout++; else svc.activeBrowse++;
        svc.active = svc.activeCheckout + svc.activeBrowse;
        return true;
      }
      return false;
    }
    const cap = poolCapFor(svc, lane);
    if (svc.active < cap) {
      svc.active++;
      if (lane === 'checkout') svc.activeCheckout++; else svc.activeBrowse++;
      return true;
    }
    return false;
  }

  function releaseWorker(svc, lane) {
    if (lane === 'checkout') svc.activeCheckout = Math.max(0, svc.activeCheckout - 1);
    else svc.activeBrowse = Math.max(0, svc.activeBrowse - 1);
    svc.active = svc.activeCheckout + svc.activeBrowse;
    if (svc.id === 'gateway' && globalCfg.bulkheadEnabled) {
      // Find first queued task for this lane
      const idx = svc.queue.findIndex(q => q.lane === lane);
      if (idx !== -1) {
        const task = svc.queue.splice(idx, 1)[0];
        if (!task.cancelled) {
          tryAcquireWorker(svc, lane);
          task.onStart();
        }
      }
    } else if (svc.queue.length > 0 && svc.active < poolCapFor(svc, lane)) {
      const task = svc.queue.shift();
      if (!task.cancelled) {
        tryAcquireWorker(svc, task.lane);
        task.onStart();
      }
    }
  }

  function recordSvcStat(svc, ms, status) {
    svc.recentReqs.push({
      t: simTimeMs,
      ms,
      err: status === 'error' || status === 'timeout' || status === 'pool_exhausted',
      fb: status === 'fallback',
      rl: status === 'rate_limited',
      cb: status === 'cb_open'
    });
  }

  function recordEdgeStat(edge, ms, status) {
    if (!edge) return;
    edge.recentCalls.push({ t: simTimeMs, ms, status });
  }

  function createSpan(trace, parentSpanId, serviceId, operation, kind = 'server', extra = {}) {
    const startMs = Math.max(0, simTimeMs - trace.rootStartMs);
    const sp = {
      spanId: `sp-${(spanSeq++).toString(16).padStart(4, '0')}`,
      parentSpanId,
      traceId: trace.traceId,
      serviceId,
      operation,
      kind,
      startMs,
      endMs: startMs + 0.5,
      durationMs: 0.5,
      queueWaitMs: 0,
      status: 'ok',
      httpCode: 200,
      attempt: extra.attempt || 0,
      backoffWaitMs: extra.backoffWaitMs || 0,
      timedOutAtMs: null,
      cbState: extra.cbState || 'CLOSED',
      cacheHit: extra.cacheHit ?? null,
      isProbe: !!extra.isProbe,
      errorMsg: '',
      poolSnap: '',
      tags: extra.tags ? { ...extra.tags } : {},
      stackTrace: null,
      onCriticalPath: false,
      isRootCause: false
    };
    trace.spans.push(sp);
    return sp;
  }

  function finishSpan(trace, sp, status, httpCode, opts = {}) {
    const nowRel = Math.max(sp.startMs + 0.5, simTimeMs - trace.rootStartMs);
    sp.endMs = nowRel;
    sp.durationMs = sp.endMs - sp.startMs;
    sp.status = status;
    sp.httpCode = httpCode;
    if (opts.errorMsg) sp.errorMsg = opts.errorMsg;
    if (opts.timedOutAtMs != null) sp.timedOutAtMs = opts.timedOutAtMs;
    if (opts.tags) Object.assign(sp.tags, opts.tags);
    const svc = services.get(sp.serviceId);
    if (svc && !sp.poolSnap) {
      sp.poolSnap = `${svc.active}/${poolCapFor(svc, trace.lane)} q=${svc.queue.length}`;
    }
    if (status === 'ok' && sp.durationMs > 280) {
      sp.status = 'slow';
    }
    if (sp.status !== 'ok' && sp.status !== 'slow') {
      sp.stackTrace = buildStackTrace(sp, trace.op);
    }
  }

  function getServiceSelfWork(svc) {
    let base = svc.baseMs + rand(-svc.jitterMs * 0.4, svc.jitterMs);
    if (svc.id === 'payment' && chaos.paymentSlow) {
      base = 2850 + rand(-180, 320); // ~3s slow downstream!
    }
    return Math.max(1.5, base);
  }

  function shouldInjectRandomErr(svc) {
    if (!chaos.randomErr) return false;
    if (svc.id === 'inventory' || svc.id === 'payment' || svc.id === 'catalog') {
      return Math.random() < chaos.randomErrRate;
    }
    return false;
  }

  /* Execute an RPC call from parentSvc -> targetSvc with CB, Timeout, Retries w/ Exp Backoff + Jitter, Bulkhead & Fallback */
  function invokeRpc(trace, parentSpan, fromSvcId, toSvcId, operation, bodyFn, onDone) {
    const edge = edges.get(edgeKey(fromSvcId, toSvcId));
    const targetSvc = services.get(toSvcId);
    const maxRetries = (toSvcId === 'auth' || toSvcId === 'redis') ? Math.min(1, globalCfg.maxRetries) : globalCfg.maxRetries;

    const attemptCall = (attempt, backoffWaitMs) => {
      if (trace.aborted) return;
      const cbGate = edge ? cbAllowCall(edge) : { allowed: true, probe: false };
      if (!cbGate.allowed) {
        // Circuit Breaker OPEN: fast-fail in ~1ms
        const sp = createSpan(trace, parentSpan.spanId, toSvcId, operation, 'circuit', {
          attempt, backoffWaitMs, cbState: edge.cbState,
          tags: { 'peer.edge': edge.key, 'cb.state': edge.cbState, 'retry.attempt': attempt }
        });
        if (edge) {
          spawnParticle(edge, trace.color, 'cb_open', false, 1.8);
          spawnPulse(edge.geom.lx, edge.geom.ly, '#f97316', 18);
        }
        scheduleAt(1.2, () => {
          if (globalCfg.fallbackEnabled) {
            const fbStrategy = toSvcId === 'payment' ? 'async_queue_receipt' : 'local_stale_cache';
            finishSpan(trace, sp, 'fallback', toSvcId === 'payment' ? 202 : 200, {
              errorMsg: '熔断器开启 → 自动降级兜底响应',
              tags: { 'fallback.strategy': fbStrategy, 'origin.error': 'CB_OPEN' }
            });
            recordSvcStat(targetSvc, sp.durationMs, 'fallback');
            recordEdgeStat(edge, sp.durationMs, 'fallback');
            onDone({ status: 'fallback', httpCode: sp.httpCode, span: sp });
          } else {
            finishSpan(trace, sp, 'cb_open', 503, { errorMsg: `CircuitBreaker ${edge.key} OPEN 短路拒绝` });
            recordSvcStat(targetSvc, sp.durationMs, 'cb_open');
            recordEdgeStat(edge, sp.durationMs, 'cb_open');
            onDone({ status: 'cb_open', httpCode: 503, span: sp });
          }
        });
        return;
      }

      const sp = createSpan(trace, parentSpan.spanId, toSvcId, operation, 'server', {
        attempt, backoffWaitMs,
        cbState: edge ? edge.cbState : 'CLOSED',
        isProbe: cbGate.probe,
        tags: { 'peer.edge': edge ? edge.key : toSvcId, 'retry.attempt': attempt, ...(cbGate.probe ? { 'cb.probe': 'HALF_OPEN' } : {}) }
      });

      if (edge) {
        spawnParticle(edge, trace.color, cbGate.probe ? 'probe' : 'ok', false, chaos.flashSale ? 1.5 : 1.1);
      }

      let finished = false;
      let queuedTask = null;
      let workerHeld = false;
      const attemptStartRel = simTimeMs - trace.rootStartMs;
      const enqueuedAt = simTimeMs;

      const completeAttempt = (status, httpCode, opts = {}) => {
        if (finished) return;
        finished = true;
        if (queuedTask) queuedTask.cancelled = true;
        if (workerHeld) {
          workerHeld = false;
          releaseWorker(targetSvc, trace.lane);
        }
        const isFailure = (status === 'error' || status === 'timeout' || status === 'pool_exhausted');
        const isDownstreamCb = (status === 'cb_open');
        // Keep upstream edge CB from masking the true failing leaf edge (e.g. order->payment)
        if (edge && !(edge.from === 'gateway' && isDownstreamCb)) {
          cbRecordResult(edge, isFailure, cbGate.probe);
        }

        // Retry logic with Exponential Backoff + optional Full Jitter
        const canRetry = isFailure && attempt < maxRetries && !cbGate.probe && !trace.aborted;
        if (canRetry) {
          finishSpan(trace, sp, status, httpCode, { ...opts, errorMsg: opts.errorMsg || '准备退避重试' });
          recordSvcStat(targetSvc, sp.durationMs, status);
          recordEdgeStat(edge, sp.durationMs, status);
          if (edge) spawnParticle(edge, trace.color, status, true, 1.5);
          const rawExp = globalCfg.retryBackoffMs * Math.pow(2, attempt);
          const waitMs = globalCfg.retryJitter ? rand(rawExp * 0.25, rawExp) : rawExp;
          scheduleAt(waitMs, () => { attemptCall(attempt + 1, waitMs); });
          return;
        }

        // Graceful fallback on terminal failure
        if (isFailure && globalCfg.fallbackEnabled) {
          const fbStrategy = toSvcId === 'payment' ? 'async_queue_receipt' : 'local_stale_cache';
          const origLabel = status === 'timeout' ? 'TIMEOUT' : (status === 'pool_exhausted' ? 'POOL_FULL' : 'HTTP_500');
          finishSpan(trace, sp, 'fallback', toSvcId === 'payment' ? 202 : 200, {
            ...opts,
            errorMsg: `${origLabel} → 优雅降级兜底`,
            tags: { ...(opts.tags || {}), 'fallback.strategy': fbStrategy, 'origin.error': origLabel }
          });
          recordSvcStat(targetSvc, sp.durationMs, 'fallback');
          recordEdgeStat(edge, sp.durationMs, 'fallback');
          if (edge) spawnParticle(edge, trace.color, 'fallback', true, 1.35);
          onDone({ status: 'fallback', httpCode: sp.httpCode, span: sp });
          return;
        }

        finishSpan(trace, sp, status, httpCode, opts);
        recordSvcStat(targetSvc, sp.durationMs, status);
        recordEdgeStat(edge, sp.durationMs, status);
        if (edge) {
          spawnParticle(edge, trace.color, sp.status, true, isFailure ? 1.45 : 1.2);
          if (isFailure) spawnPulse(edge.geom.x2, edge.geom.y2, '#ef4444', 18);
        }
        onDone({ status, httpCode, span: sp });
      };

      // Arm timeout limiter if enabled (give orchestrator edges headroom so leaf edge trips first)
      const isOrchestratorEdge = (fromSvcId === 'gateway' && toSvcId === 'order');
      const effectiveTimeoutMs = globalCfg.timeoutEnabled
        ? (isOrchestratorEdge ? globalCfg.timeoutMs * 2.3 + 220 : globalCfg.timeoutMs)
        : (toSvcId === 'payment' && chaos.paymentSlow ? 4600 : 3800);
      scheduleAt(effectiveTimeoutMs, () => {
        if (!finished) {
          completeAttempt('timeout', 504, {
            timedOutAtMs: effectiveTimeoutMs,
            errorMsg: globalCfg.timeoutEnabled ? `超过超时上限 ${globalCfg.timeoutMs}ms` : '连接等待超时 (4600ms)'
          });
        }
      });

      const startWork = () => {
        if (finished) {
          releaseWorker(targetSvc, trace.lane);
          return;
        }
        workerHeld = true;
        sp.queueWaitMs = Math.max(0, simTimeMs - enqueuedAt);
        sp.poolSnap = `${targetSvc.active}/${poolCapFor(targetSvc, trace.lane)} q=${targetSvc.queue.length}`;
        bodyFn(sp, (status, httpCode, opts) => {
          completeAttempt(status, httpCode, opts);
        });
      };

      // Acquire worker slot or enqueue in bounded thread-pool queue
      if (tryAcquireWorker(targetSvc, trace.lane)) {
        startWork();
      } else if (targetSvc.queue.length < queueCapFor(targetSvc)) {
        queuedTask = { lane: trace.lane, cancelled: false, onStart: startWork };
        targetSvc.queue.push(queuedTask);
        sp.poolSnap = `${targetSvc.active}/${poolCapFor(targetSvc, trace.lane)} q=${targetSvc.queue.length}`;
      } else {
        sp.poolSnap = `${targetSvc.active}/${poolCapFor(targetSvc, trace.lane)} q=FULL(${targetSvc.queue.length})`;
        completeAttempt('pool_exhausted', 503, { errorMsg: `${targetSvc.name} 线程池与等待队列已打满` });
      }
    };

    attemptCall(0, 0);
  }

  /* Spawn a real end-to-end e-commerce HTTP trace */
  function spawnRequest() {
    const r = Math.random();
    let route = 'browse';
    if (chaos.flashSale) {
      route = r < 0.36 ? 'browse' : (r < 0.56 ? 'cart' : 'checkout');
    } else {
      route = r < 0.42 ? 'browse' : (r < 0.66 ? 'cart' : 'checkout');
    }
    const opMap = {
      browse: 'GET /api/products/:id',
      cart: 'POST /api/cart/items',
      checkout: 'POST /api/orders/checkout'
    };
    const traceId = `tr${(++reqSeq).toString(16)}${randHex(4)}`;
    const lane = route === 'checkout' ? 'checkout' : 'browse';
    const trace = {
      traceId,
      op: opMap[route],
      route,
      lane,
      color: traceColor(traceId),
      rootStartMs: simTimeMs,
      spans: [],
      aborted: false,
      done: false
    };
    activeTraces.set(traceId, trace);

    const gw = services.get('gateway');
    const rootSp = createSpan(trace, null, 'gateway', trace.op, 'server', {
      tags: { 'http.method': route === 'browse' ? 'GET' : 'POST', 'route.lane': lane }
    });

    const finalizeTrace = (status, httpCode, opts = {}) => {
      if (trace.done) return;
      trace.done = true;
      trace.aborted = true;
      activeTraces.delete(traceId);
      finishSpan(trace, rootSp, status, httpCode, opts);
      recordSvcStat(gw, rootSp.durationMs, status);

      // Feed 1s telemetry bucket
      currentBucket.latencies.push(rootSp.durationMs);
      if (status === 'fallback') currentBucket.fb++;
      else if (status === 'rate_limited') currentBucket.rl++;
      else if (status === 'error' || status === 'timeout' || status === 'pool_exhausted' || status === 'cb_open') currentBucket.err++;
      else currentBucket.ok++;

      // Compute exact trace duration, critical path & root cause
      let maxEnd = rootSp.endMs;
      for (const s of trace.spans) if (s.endMs > maxEnd) maxEnd = s.endMs;
      trace.durationMs = Math.max(0.5, maxEnd);
      rootSp.endMs = Math.max(rootSp.endMs, trace.durationMs);
      rootSp.durationMs = rootSp.endMs - rootSp.startMs;
      trace.status = rootSp.status;
      trace.httpCode = rootSp.httpCode;

      markCriticalPathAndRootCause(trace);

      // Push into trace ring buffer
      if (!tracePaused) {
        traceBuffer.unshift(trace);
        if (traceBuffer.length > MAX_TRACES) traceBuffer.pop();
        if (!selectedTraceId) {
          selectedTraceId = trace.traceId;
          selectedSpanId = rootSp.spanId;
        }
      }
    };

    // 1. Edge Token Bucket Rate Limiter
    if (globalCfg.rlEnabled) {
      if (gw.tokens >= 1) {
        gw.tokens -= 1;
        rootSp.tags['rate.tokens'] = gw.tokens.toFixed(1);
      } else {
        gw.total429++;
        const gwPt = nodeCenter(gw);
        spawnPulse(gwPt.x, gwPt.y, '#c084fc', 24);
        scheduleAt(1.5, () => {
          finalizeTrace('rate_limited', 429, {
            errorMsg: '入口令牌桶耗尽，触发 429 限流削峰',
            tags: { 'rate.tokens': '0.0' }
          });
        });
        return;
      }
    }

    // 2. Acquire Gateway worker slot (with optional Bulkhead lane isolation!)
    const gwQueuedAt = simTimeMs;
    let gwHeld = false;
    let gwFinished = false;
    let gwTask = null;

    const releaseGw = () => {
      if (gwHeld) {
        gwHeld = false;
        releaseWorker(gw, lane);
      }
    };

    const doneGw = (status, httpCode, opts = {}) => {
      if (gwFinished) return;
      gwFinished = true;
      if (gwTask) gwTask.cancelled = true;
      releaseGw();
      finalizeTrace(status, httpCode, opts);
    };

    const startGwWork = () => {
      if (gwFinished) { releaseWorker(gw, lane); return; }
      gwHeld = true;
      rootSp.queueWaitMs = Math.max(0, simTimeMs - gwQueuedAt);
      rootSp.poolSnap = `${gw.active}/${poolCapFor(gw, lane)} q=${gw.queue.length}`;

      // Gateway timeout guardrail if enabled (slightly higher than inner RPC so inner timeouts show cleanly!)
      const gwTimeoutMs = globalCfg.timeoutEnabled ? Math.min(3200, globalCfg.timeoutMs * 3.0 + 380) : 5200;
      scheduleAt(gwTimeoutMs, () => {
        if (!gwFinished) {
          doneGw('timeout', 504, {
            timedOutAtMs: gwTimeoutMs,
            errorMsg: `入口网关等待下游超过 ${Math.round(gwTimeoutMs)}ms`
          });
        }
      });

      // Step A: Auth check -> Redis session lookup
      invokeRpc(trace, rootSp, 'gateway', 'auth', 'POST /auth/verify', (authSp, authDone) => {
        const authSelf = getServiceSelfWork(services.get('auth'));
        invokeRpc(trace, authSp, 'auth', 'redis', 'GET session:*', (rSp, rDone) => {
          const rMs = chaos.stampede ? rand(10, 32) : rand(2, 5);
          scheduleAt(rMs, () => { rDone('ok', 200, { tags: { 'cache.hit': 'true' } }); });
        }, (rRes) => {
          scheduleAt(authSelf * 0.45, () => {
            if (rRes.status === 'error' || rRes.status === 'timeout') {
              authDone('ok', 200, { tags: { 'auth.local_jwt': 'true' } });
            } else {
              authDone('ok', 200);
            }
          });
        });
      }, (authRes) => {
        if (gwFinished) return;
        if (authRes.status === 'pool_exhausted' || authRes.status === 'timeout') {
          doneGw(authRes.status, authRes.httpCode, { errorMsg: '鉴权服务不可用' });
          return;
        }

        // Step B: Route-specific fan-out
        if (route === 'browse') {
          invokeRpc(trace, rootSp, 'gateway', 'catalog', 'GET /catalog/detail', (catSp, catDone) => {
            const hitRate = chaos.stampede ? 0.06 : 0.92;
            const isHit = Math.random() < hitRate;
            if (isHit) currentBucket.cacheHit++; else currentBucket.cacheMiss++;
            invokeRpc(trace, catSp, 'catalog', 'redis', isHit ? 'GET sku:cache (HIT)' : 'GET sku:cache (MISS)', (rSp, rDone) => {
              const rMs = isHit ? rand(2, 5) : (chaos.stampede ? rand(8, 22) : rand(3, 6));
              rSp.cacheHit = isHit;
              scheduleAt(rMs, () => { rDone('ok', 200, { tags: { 'cache.hit': String(isHit) } }); });
            }, () => {
              if (isHit) {
                scheduleAt(getServiceSelfWork(services.get('catalog')), () => {
                  const catErr = shouldInjectRandomErr(services.get('catalog')); catDone(catErr ? 'error' : 'ok', catErr ? 500 : 200, { errorMsg: catErr ? '商品目录内部异常' : '' });
                });
              } else {
                // Cache miss -> real DB back-source child span with super-linear contention!
                activeDbQueries++;
                const dbSp = createSpan(trace, catSp.spanId, 'catalog', 'mysql.query SELECT products', 'db', {
                  tags: { 'db.system': 'mysql', 'db.active_conns': activeDbQueries }
                });
                const dbMs = 34 + activeDbQueries * (chaos.stampede ? 26 : 8) + rand(2, 24);
                scheduleAt(Math.min(1800, dbMs), () => {
                  activeDbQueries = Math.max(0, activeDbQueries - 1);
                  const err = shouldInjectRandomErr(services.get('catalog'));
                  finishSpan(trace, dbSp, err ? 'error' : (dbMs > 240 ? 'slow' : 'ok'), err ? 500 : 200, {
                    errorMsg: err ? 'MySQL 查询超时或连接异常' : '',
                    tags: { 'db.rows': 12, 'db.stampede': String(chaos.stampede) }
                  });
                  catDone(err ? 'error' : 'ok', err ? 500 : 200, { errorMsg: err ? '数据库回源异常' : '' });
                });
              }
            });
          }, (catRes) => {
            doneGw(catRes.status, catRes.httpCode);
          });
        } else if (route === 'cart') {
          let pending = 2;
          let worstStatus = 'ok';
          let worstCode = 200;
          const finishCart = () => {
            if (--pending === 0) doneGw(worstStatus, worstCode);
          };
          invokeRpc(trace, rootSp, 'gateway', 'cart', 'POST /cart/update', (cartSp, cartDone) => {
            let sub = 2;
            let subErr = null;
            const afterSub = (st, cd) => {
              if (st !== 'ok' && st !== 'slow') subErr = { st, cd };
              if (--sub === 0) {
                scheduleAt(getServiceSelfWork(services.get('cart')) * 0.5, () => {
                  cartDone(subErr ? subErr.st : 'ok', subErr ? subErr.cd : 200);
                });
              }
            };
            invokeRpc(trace, cartSp, 'cart', 'redis', 'HSET cart:items', (rSp, rDone) => {
              scheduleAt(chaos.stampede ? rand(10, 26) : rand(2, 6), () => rDone('ok', 200));
            }, (rRes) => afterSub(rRes.status, rRes.httpCode));
            invokeRpc(trace, cartSp, 'cart', 'inventory', 'GET /stock/check', (invSp, invDone) => {
              scheduleAt(getServiceSelfWork(services.get('inventory')), () => {
                const err = shouldInjectRandomErr(services.get('inventory'));
                invDone(err ? 'error' : 'ok', err ? 500 : 200, { errorMsg: err ? '库存查询异常' : '' });
              });
            }, (iRes) => afterSub(iRes.status, iRes.httpCode));
          }, (cRes) => {
            worstStatus = cRes.status; worstCode = cRes.httpCode;
            finishCart();
          });
          // Minor parallel browse preview count to keep cart fast
          pending--;
        } else {
          // Checkout: gateway -> order -> parallel(inventory reserve, payment charge!)
          invokeRpc(trace, rootSp, 'gateway', 'order', 'POST /orders/create', (ordSp, ordDone) => {
            let pending = 2;
            let worst = { status: 'ok', httpCode: 200 };
            const rank = { ok: 0, slow: 1, fallback: 2, cb_open: 3, rate_limited: 3, error: 4, timeout: 5, pool_exhausted: 5 };
            const merge = (res) => {
              if ((rank[res.status] ?? 0) >= (rank[worst.status] ?? 0)) worst = res;
              if (--pending === 0) {
                scheduleAt(getServiceSelfWork(services.get('order')) * 0.4, () => {
                  ordDone(worst.status, worst.httpCode);
                });
              }
            };
            invokeRpc(trace, ordSp, 'order', 'inventory', 'POST /stock/reserve', (invSp, invDone) => {
              scheduleAt(getServiceSelfWork(services.get('inventory')), () => {
                const err = shouldInjectRandomErr(services.get('inventory'));
                invDone(err ? 'error' : 'ok', err ? 500 : 200, { errorMsg: err ? '库存扣减乐观锁冲突' : '' });
              });
            }, merge);
            invokeRpc(trace, ordSp, 'order', 'payment', 'POST /pay/charge', (paySp, payDone) => {
              scheduleAt(getServiceSelfWork(services.get('payment')), () => {
                const err = shouldInjectRandomErr(services.get('payment'));
                payDone(err ? 'error' : 'ok', err ? 500 : 200, { errorMsg: err ? '支付渠道返回 500' : '' });
              });
            }, merge);
          }, (oRes) => {
            doneGw(oRes.status, oRes.httpCode);
          });
        }
      });
    };

    if (tryAcquireWorker(gw, lane)) {
      startGwWork();
    } else if (gw.queue.length < queueCapFor(gw)) {
      gwTask = { lane, cancelled: false, onStart: startGwWork };
      gw.queue.push(gwTask);
      rootSp.poolSnap = `${gw.active}/${poolCapFor(gw, lane)} q=${gw.queue.length}`;
      // Fail queue wait if gateway sits too long
      const qMaxWait = globalCfg.timeoutEnabled ? globalCfg.timeoutMs * 1.8 : 4200;
      scheduleAt(qMaxWait, () => {
        if (!gwFinished && !gwHeld) {
          doneGw('pool_exhausted', 503, { errorMsg: '入口网关排队等待超时，线程池耗尽' });
        }
      });
    } else {
      rootSp.poolSnap = `${gw.active}/${poolCapFor(gw, lane)} q=FULL(${gw.queue.length})`;
      scheduleAt(1.8, () => {
        doneGw('pool_exhausted', 503, { errorMsg: '入口网关线程池与等待队列打满 (级联雪崩)' });
      });
    }
  }

  function markCriticalPathAndRootCause(trace) {
    const byId = new Map();
    for (const s of trace.spans) { byId.set(s.spanId, s); s.onCriticalPath = false; s.isRootCause = false; }
    // Critical path: start at span ending latest, walk parent chain
    let latest = trace.spans[0];
    for (const s of trace.spans) {
      if (s.endMs >= latest.endMs && s.parentSpanId) latest = s;
    }
    let cur = latest;
    while (cur) {
      cur.onCriticalPath = true;
      cur = cur.parentSpanId ? byId.get(cur.parentSpanId) : null;
    }
    // Root cause: deepest severe error/timeout/cb/pool/rl/slow span
    const sev = { timeout: 6, pool_exhausted: 6, error: 5, cb_open: 4, rate_limited: 4, fallback: 3, slow: 2, ok: 0 };
    let rc = null;
    for (const s of trace.spans) {
      const sv = sev[s.status] || 0;
      if (sv < 2) continue;
      if (!rc) { rc = s; continue; }
      const rsv = sev[rc.status] || 0;
      if (sv > rsv || (sv === rsv && s.durationMs > rc.durationMs)) rc = s;
    }
    if (rc) rc.isRootCause = true;
  }

  /* =========================================================================
   * 8. Step Engine & 1-Second Telemetry Aggregation
   * ========================================================================= */
  function stepSim(dtMs) {
    if (!simRunning) return;
    simTimeMs += dtMs;
    const dtSec = dtMs / 1000;

    // Refill token bucket continuously on gateway
    const gw = services.get('gateway');
    gw.tokens = Math.min(globalCfg.rlBurst, gw.tokens + globalCfg.rlRate * dtSec);

    // Compute realistic target arrival RPS
    let targetRps = 22;
    if (chaos.stampede) targetRps += 14;
    if (chaos.flashSale) targetRps = 135;
    if (chaos.paymentSlow && !chaos.flashSale) targetRps += 6;
    targetRps += Math.sin(simTimeMs / 3200) * 2.5;

    arrivalCarry += targetRps * dtSec;
    let spawnCount = 0;
    while (arrivalCarry >= 1 && spawnCount < 14) {
      arrivalCarry -= 1;
      spawnRequest();
      spawnCount++;
    }

    // Circuit Breaker cooldown timers
    cbTick(simTimeMs);

    // Execute due async RPC / DB / timeout / retry callbacks
    processTimers();

    // Advance particles & shockwave pulses
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.t += p.dir * p.speed * dtSec;
      if (p.t < 0 || p.t > 1) particles.splice(i, 1);
    }
    for (let i = pulses.length - 1; i >= 0; i--) {
      const u = pulses[i];
      u.r += 48 * dtSec;
      u.alpha -= 1.35 * dtSec;
      if (u.alpha <= 0 || u.r >= u.maxR) pulses.splice(i, 1);
    }

    // Prune rolling 1.5s windows for live node/edge pills
    const cutoff = simTimeMs - 1500;
    for (const s of serviceList) {
      while (s.recentReqs.length && s.recentReqs[0].t < cutoff) s.recentReqs.shift();
    }
    for (const e of edgeList) {
      while (e.recentCalls.length && e.recentCalls[0].t < cutoff) e.recentCalls.shift();
    }

    // Aggregate 1-second telemetry bucket
    bucketAccumMs += dtMs;
    if (bucketAccumMs >= 1000) {
      const factor = 1000 / bucketAccumMs;
      const rpsOk = currentBucket.ok * factor;
      const rpsFb = currentBucket.fb * factor;
      const rpsRl = currentBucket.rl * factor;
      const rpsErr = currentBucket.err * factor;
      const total = rpsOk + rpsFb + rpsRl + rpsErr;
      const errPct = total > 0 ? (rpsErr / total) * 100 : 0;
      const gwCap = poolCapFor(gw, 'checkout') + (globalCfg.bulkheadEnabled ? poolCapFor(gw, 'browse') : 0);
      const gwPoolPct = clamp((gw.active / Math.max(1, gwCap)) * 100, 0, 100);
      const hitTotal = currentBucket.cacheHit + currentBucket.cacheMiss;
      const hitRate = hitTotal > 0
        ? (currentBucket.cacheHit / hitTotal) * 100
        : (chaos.stampede ? 6 : 92);

      const pt = {
        t: simTimeMs,
        p50: percentile(currentBucket.latencies, 50),
        p95: percentile(currentBucket.latencies, 95),
        p99: percentile(currentBucket.latencies, 99),
        rpsOk, rpsFb, rpsRl, rpsErr,
        errPct,
        gwPoolPct,
        hitRate
      };
      history.push(pt);
      if (history.length > MAX_HISTORY) history.shift();

      // SLO error budget burn rate (target 99.5% => 0.5% error allowed)
      lastSloBurn = errPct / 0.5;
      if (errPct > 0.5) sloBudget = Math.max(0, sloBudget - (errPct - 0.5) * 0.08);
      else sloBudget = Math.min(100, sloBudget + 0.06);

      currentBucket.latencies = [];
      currentBucket.ok = 0; currentBucket.fb = 0; currentBucket.rl = 0; currentBucket.err = 0;
      currentBucket.cacheHit = 0; currentBucket.cacheMiss = 0;
      bucketAccumMs = 0;

      updateKpisAndComparison();
      drawAllCharts();
    }
  }

  /* =========================================================================
   * 9. Build & Layout Interactive 8-Node Topology
   * ========================================================================= */
  globalThis.__TRACE_ENGINE_EXPORT__ = {
    SERVICE_DEFS,
    EDGE_DEFS,
    services,
    edges,
    chaos,
    globalCfg,
    traceBuffer,
    history,
    stepSim,
    spawnRequest,
    cbAllowCall,
    cbRecordResult,
    runWarmup(steps = 42 * 20, dt = 50) {
      for (let i = 0; i < steps; i++) stepSim(dt);
    }
  };
/* ===== TRACE_ENGINE_END ===== */
