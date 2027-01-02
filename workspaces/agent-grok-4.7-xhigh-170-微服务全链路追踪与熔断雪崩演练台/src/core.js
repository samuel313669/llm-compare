/* ===== TRACE_ENGINE_START ===== */
(function (root) {
  'use strict';

  const SERVICE_DEFS = Object.freeze([
    { id: 'gateway',   name: '入口网关',   en: 'API-GATEWAY', color: '#38bdf8', tier: 0, row: 1.5, baseMs: 4,  jitterMs: 2,  pool: 26, queue: 24, port: 8080 },
    { id: 'auth',      name: '鉴权服务',   en: 'AUTH-SVC',    color: '#818cf8', tier: 1, row: 0,   baseMs: 8,  jitterMs: 3,  pool: 18, queue: 18, port: 8101 },
    { id: 'catalog',   name: '商品目录',   en: 'CATALOG-SVC', color: '#34d399', tier: 1, row: 1,   baseMs: 13, jitterMs: 5,  pool: 14, queue: 20, port: 8102 },
    { id: 'cart',      name: '购物车',     en: 'CART-SVC',    color: '#2dd4bf', tier: 1, row: 2,   baseMs: 11, jitterMs: 4,  pool: 14, queue: 18, port: 8103 },
    { id: 'order',     name: '订单服务',   en: 'ORDER-SVC',   color: '#fbbf24', tier: 1, row: 3,   baseMs: 15, jitterMs: 5,  pool: 14, queue: 18, port: 8104 },
    { id: 'redis',     name: 'Redis 缓存', en: 'REDIS-CACHE', color: '#f472b6', tier: 2, row: 0.4, baseMs: 3,  jitterMs: 1,  pool: 32, queue: 28, port: 6379 },
    { id: 'inventory', name: '库存服务',   en: 'INVENTORY',   color: '#a3e635', tier: 2, row: 2,   baseMs: 14, jitterMs: 6,  pool: 14, queue: 18, port: 8201 },
    { id: 'payment',   name: '支付服务',   en: 'PAYMENT-SVC', color: '#fb923c', tier: 2, row: 3.2, baseMs: 36, jitterMs: 12, pool: 16, queue: 20, port: 8202 }
  ]);

  const EDGE_DEFS = Object.freeze([
    { from: 'gateway', to: 'auth',      curve: -18 },
    { from: 'gateway', to: 'catalog',   curve: -6 },
    { from: 'gateway', to: 'cart',      curve: 8 },
    { from: 'gateway', to: 'order',     curve: 22 },
    { from: 'auth',    to: 'redis',     curve: -12 },
    { from: 'catalog', to: 'redis',     curve: 10 },
    { from: 'cart',    to: 'redis',     curve: -26 },
    { from: 'cart',    to: 'inventory', curve: 8 },
    { from: 'order',   to: 'inventory', curve: -14 },
    { from: 'order',   to: 'payment',   curve: 10 }
  ]);

  const STATUS_RANK = Object.freeze({
    ok: 0, slow: 1, fallback: 2, cb_open: 3, rate_limited: 3,
    error: 4, timeout: 5, pool_exhausted: 5
  });

  const FAIL_STATUSES = Object.freeze({
    error: 1, timeout: 1, pool_exhausted: 1
  });

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function rand(lo, hi) { return lo + Math.random() * (hi - lo); }
  function randHex(n) {
    const hex = '0123456789abcdef';
    let s = '';
    for (let i = 0; i < n; i++) s += hex[(Math.random() * 16) | 0];
    return s;
  }
  function edgeKey(a, b) { return a + '->' + b; }
  function percentile(arr, p) {
    if (!arr.length) return 0;
    const s = arr.slice().sort(function (a, b) { return a - b; });
    const idx = clamp(Math.ceil((p / 100) * s.length) - 1, 0, s.length - 1);
    return s[idx];
  }
  function worse(a, b) {
    return (STATUS_RANK[b] || 0) >= (STATUS_RANK[a] || 0) ? b : a;
  }
  function isHardFail(st) { return !!FAIL_STATUSES[st]; }
  function isEntryFail(st) {
    return st === 'error' || st === 'timeout' || st === 'pool_exhausted' || st === 'cb_open';
  }

  class TraceMeshEngine {
    constructor() {
      this.reset(true);
    }

    reset(full) {
      this.simTimeMs = 0;
      this.simRunning = true;
      this.tracePaused = false;
      this.showCriticalPath = true;
      this.selectedServiceId = 'payment';
      this.selectedEdgeKey = 'order->payment';
      this.selectedTraceId = null;
      this.selectedSpanId = null;
      this.traceFilter = 'all';
      this.reqSeq = 1000;
      this.spanSeq = 1;
      this.arrivalCarry = 0;
      this.activeDbQueries = 0;
      this.bucketAccumMs = 0;
      this.sloBudget = 100;
      this.lastSloBurn = 0;
      this.baselineSnapshot = null;
      this.timers = [];
      this.particles = [];
      this.pulses = [];
      this.chartEvents = [];
      this.traceBuffer = [];
      this.activeTraces = new Map();
      this.history = [];
      this.currentBucket = this._emptyBucket();

      if (full !== false || !this.chaos) {
        this.chaos = {
          stampede: false,
          paymentSlow: false,
          randomErr: false,
          flashSale: false,
          randomErrRate: 0.35
        };
        this.globalCfg = {
          cbEnabled: false,
          cbThreshold: 0.5,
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
      }

      this.services = new Map();
      this.serviceList = [];
      for (let i = 0; i < SERVICE_DEFS.length; i++) {
        const d = SERVICE_DEFS[i];
        const svc = {
          id: d.id, name: d.name, en: d.en, color: d.color, tier: d.tier, row: d.row,
          baseMs: d.baseMs, jitterMs: d.jitterMs, pool: d.pool, queueCap: d.queue, port: d.port,
          maxPoolOverride: null, maxQueueOverride: null,
          active: 0, activeCheckout: 0, activeBrowse: 0,
          queue: [],
          tokens: this.globalCfg.rlBurst,
          total429: 0,
          recentReqs: [],
          cpuPct: 8,
          el: null
        };
        this.services.set(d.id, svc);
        this.serviceList.push(svc);
      }

      this.edges = new Map();
      this.edgeList = [];
      for (let i = 0; i < EDGE_DEFS.length; i++) {
        const d = EDGE_DEFS[i];
        const key = edgeKey(d.from, d.to);
        const edge = {
          from: d.from, to: d.to, curve: d.curve, key: key,
          cbState: 'CLOSED',
          cbWindowArr: [],
          cbFailureRate: 0,
          cbOpenedAt: 0,
          cbHalfInFlight: 0,
          cbHalfSuccess: 0,
          cbHalfTotal: 0,
          cbShortCircuits: 0,
          recentCalls: [],
          geom: { x1: 0, y1: 0, x2: 0, y2: 0, cx1: 0, cy1: 0, cx2: 0, cy2: 0, lx: 0, ly: 0 },
          pillEl: null
        };
        this.edges.set(key, edge);
        this.edgeList.push(edge);
      }
    }

    _emptyBucket() {
      return { latencies: [], ok: 0, fb: 0, rl: 0, err: 0, cacheHit: 0, cacheMiss: 0 };
    }

    scheduleAt(delayMs, fn) {
      this.timers.push({ at: this.simTimeMs + Math.max(0.2, delayMs), fn: fn });
    }

    processTimers() {
      const frameEnd = this.simTimeMs;
      let guard = 0;
      while (guard++ < 8000) {
        let idx = -1;
        let minAt = Infinity;
        for (let i = 0; i < this.timers.length; i++) {
          const at = this.timers[i].at;
          if (at <= frameEnd && at < minAt) {
            minAt = at;
            idx = i;
          }
        }
        if (idx === -1) break;
        const item = this.timers.splice(idx, 1)[0];
        this.simTimeMs = item.at;
        item.fn();
      }
      this.simTimeMs = frameEnd;
    }

    poolCapFor(svc, lane) {
      const total = svc.maxPoolOverride != null ? svc.maxPoolOverride : svc.pool;
      if (svc.id === 'gateway' && this.globalCfg.bulkheadEnabled) {
        if (lane === 'checkout') return Math.max(2, Math.floor(total * 0.4));
        return Math.max(2, total - Math.floor(total * 0.4));
      }
      return total;
    }

    queueCapFor(svc) {
      return svc.maxQueueOverride != null ? svc.maxQueueOverride : svc.queueCap;
    }

    tryAcquireWorker(svc, lane) {
      if (svc.id === 'gateway' && this.globalCfg.bulkheadEnabled) {
        const cap = this.poolCapFor(svc, lane);
        const cur = lane === 'checkout' ? svc.activeCheckout : svc.activeBrowse;
        if (cur < cap) {
          if (lane === 'checkout') svc.activeCheckout++; else svc.activeBrowse++;
          svc.active = svc.activeCheckout + svc.activeBrowse;
          return true;
        }
        return false;
      }
      const cap = this.poolCapFor(svc, lane);
      if (svc.active < cap) {
        svc.active++;
        if (lane === 'checkout') svc.activeCheckout++; else svc.activeBrowse++;
        return true;
      }
      return false;
    }

    releaseWorker(svc, lane) {
      if (lane === 'checkout') svc.activeCheckout = Math.max(0, svc.activeCheckout - 1);
      else svc.activeBrowse = Math.max(0, svc.activeBrowse - 1);
      svc.active = svc.activeCheckout + svc.activeBrowse;
      const self = this;
      if (svc.id === 'gateway' && this.globalCfg.bulkheadEnabled) {
        const idx = svc.queue.findIndex(function (q) { return q.lane === lane; });
        if (idx !== -1) {
          const task = svc.queue.splice(idx, 1)[0];
          if (!task.cancelled) {
            self.tryAcquireWorker(svc, lane);
            task.onStart();
          }
        }
      } else if (svc.queue.length > 0 && svc.active < this.poolCapFor(svc, lane)) {
        const task = svc.queue.shift();
        if (!task.cancelled) {
          self.tryAcquireWorker(svc, task.lane);
          task.onStart();
        }
      }
    }

    cbTick() {
      const now = this.simTimeMs;
      for (let i = 0; i < this.edgeList.length; i++) {
        const edge = this.edgeList[i];
        if (!this.globalCfg.cbEnabled) {
          if (edge.cbState !== 'CLOSED') {
            edge.cbState = 'CLOSED';
            edge.cbWindowArr.length = 0;
            edge.cbFailureRate = 0;
          }
          continue;
        }
        if (edge.cbState === 'OPEN' && now - edge.cbOpenedAt >= this.globalCfg.cbSleepMs) {
          edge.cbState = 'HALF_OPEN';
          edge.cbHalfInFlight = 0;
          edge.cbHalfSuccess = 0;
          edge.cbHalfTotal = 0;
          this.recordChartEvent('半开:' + edge.to, '#f59e0b');
          this.toast('熔断器 ' + edge.from + '→' + edge.to + ' 冷却结束，进入 HALF-OPEN 探测', 'warn');
        }
      }
    }

    cbAllowCall(edge) {
      if (!this.globalCfg.cbEnabled) return { allowed: true, probe: false };
      if (edge.cbState === 'CLOSED') return { allowed: true, probe: false };
      if (edge.cbState === 'OPEN') {
        edge.cbShortCircuits++;
        return { allowed: false, probe: false };
      }
      if (edge.cbHalfInFlight + edge.cbHalfTotal < this.globalCfg.cbHalfOpenProbes) {
        edge.cbHalfInFlight++;
        return { allowed: true, probe: true };
      }
      edge.cbShortCircuits++;
      return { allowed: false, probe: false };
    }

    cbRecordResult(edge, isFailure, isProbe) {
      if (!this.globalCfg.cbEnabled || !edge) return;
      if (isProbe && edge.cbState === 'HALF_OPEN') {
        edge.cbHalfInFlight = Math.max(0, edge.cbHalfInFlight - 1);
        edge.cbHalfTotal++;
        if (isFailure) {
          edge.cbState = 'OPEN';
          edge.cbOpenedAt = this.simTimeMs;
          edge.cbHalfInFlight = 0;
          edge.cbHalfSuccess = 0;
          edge.cbHalfTotal = 0;
          this.recordChartEvent('再跳闸:' + edge.to, '#f97316');
          this.toast('探测失败，' + edge.from + '→' + edge.to + ' 重新跳闸 OPEN', 'err');
        } else {
          edge.cbHalfSuccess++;
          if (edge.cbHalfSuccess >= this.globalCfg.cbHalfOpenProbes) {
            edge.cbState = 'CLOSED';
            edge.cbWindowArr.length = 0;
            edge.cbFailureRate = 0;
            this.recordChartEvent('恢复:' + edge.to, '#22c55e');
            this.toast('探测通过，' + edge.from + '→' + edge.to + ' 恢复 CLOSED', 'ok');
          }
        }
        return;
      }
      if (edge.cbState !== 'CLOSED') return;
      edge.cbWindowArr.push(isFailure ? 1 : 0);
      while (edge.cbWindowArr.length > this.globalCfg.cbWindow) edge.cbWindowArr.shift();
      let fails = 0;
      for (let i = 0; i < edge.cbWindowArr.length; i++) fails += edge.cbWindowArr[i];
      edge.cbFailureRate = edge.cbWindowArr.length ? fails / edge.cbWindowArr.length : 0;
      const minSamples = Math.min(this.globalCfg.cbWindow, Math.max(5, Math.ceil(this.globalCfg.cbWindow * 0.5)));
      if (edge.cbWindowArr.length >= minSamples && edge.cbFailureRate >= this.globalCfg.cbThreshold) {
        edge.cbState = 'OPEN';
        edge.cbOpenedAt = this.simTimeMs;
        this.recordChartEvent('熔断:' + edge.to, '#f97316');
        this.toast('触发熔断 ' + edge.from + '→' + edge.to + ' 失败率 ' + (edge.cbFailureRate * 100).toFixed(0) + '%', 'warn');
        this.spawnPulse(edge.geom.lx, edge.geom.ly, '#f97316', 28);
      }
    }

    spawnParticle(edge, tColor, status, reverse, speedMul) {
      if (!edge) return;
      if (this.particles.length > 160) this.particles.shift();
      this.particles.push({
        edge: edge,
        t: reverse ? 1 : 0,
        dir: reverse ? -1 : 1,
        speed: rand(1.15, 1.9) * (speedMul || 1),
        tColor: tColor,
        status: status,
        isErr: status === 'error' || status === 'timeout' || status === 'cb_open' || status === 'pool_exhausted',
        isWarn: status === 'slow' || status === 'probe' || status === 'fallback',
        isRl: status === 'rate_limited',
        size: status === 'probe' ? 4.4 : (status === 'cb_open' || status === 'rate_limited' ? 3.8 : 3.2)
      });
    }

    spawnPulse(x, y, color, maxR) {
      if (this.pulses.length > 48) this.pulses.shift();
      this.pulses.push({ x: x, y: y, r: 4, maxR: maxR || 26, alpha: 0.9, color: color });
    }

    toast(msg, level) {
      if (typeof root.__TRACE_UI_TOAST__ === 'function') root.__TRACE_UI_TOAST__(msg, level);
    }

    recordChartEvent(label, color) {
      this.chartEvents.push({ t: this.simTimeMs, label: label, color: color });
      if (this.chartEvents.length > 28) this.chartEvents.shift();
    }

    captureSnapshot(label) {
      const last = this.history[this.history.length - 1];
      if (!last) return;
      const total = last.rpsOk + last.rpsFb + last.rpsRl + last.rpsErr;
      const avail = total > 0 ? ((last.rpsOk + last.rpsFb) / total) * 100 : 100;
      this.baselineSnapshot = { label: label, avail: avail, p99: last.p99, poolPct: last.gwPoolPct };
    }

    recordSvcStat(svc, ms, status) {
      svc.recentReqs.push({
        t: this.simTimeMs, ms: ms,
        err: isHardFail(status) || status === 'cb_open',
        fb: status === 'fallback',
        rl: status === 'rate_limited'
      });
    }

    recordEdgeStat(edge, ms, status) {
      if (!edge) return;
      edge.recentCalls.push({ t: this.simTimeMs, ms: ms, status: status });
    }

    createSpan(trace, parentSpanId, serviceId, operation, kind, extra) {
      extra = extra || {};
      const startMs = Math.max(0, this.simTimeMs - trace.rootStartMs);
      const sp = {
        spanId: 'sp-' + (this.spanSeq++).toString(16).padStart(4, '0'),
        parentSpanId: parentSpanId,
        traceId: trace.traceId,
        serviceId: serviceId,
        operation: operation,
        kind: kind || 'server',
        startMs: startMs,
        endMs: startMs + 0.5,
        durationMs: 0.5,
        queueWaitMs: 0,
        status: 'ok',
        httpCode: 200,
        attempt: extra.attempt || 0,
        backoffWaitMs: extra.backoffWaitMs || 0,
        timedOutAtMs: null,
        cbState: extra.cbState || 'CLOSED',
        cacheHit: extra.cacheHit == null ? null : extra.cacheHit,
        isProbe: !!extra.isProbe,
        errorMsg: '',
        poolSnap: '',
        tags: extra.tags ? Object.assign({}, extra.tags) : {},
        stackTrace: null,
        onCriticalPath: false,
        isRootCause: false
      };
      trace.spans.push(sp);
      return sp;
    }

    finishSpan(trace, sp, status, httpCode, opts) {
      opts = opts || {};
      const nowRel = Math.max(sp.startMs + 0.5, this.simTimeMs - trace.rootStartMs);
      sp.endMs = nowRel;
      sp.durationMs = sp.endMs - sp.startMs;
      sp.status = status;
      sp.httpCode = httpCode;
      if (opts.errorMsg) sp.errorMsg = opts.errorMsg;
      if (opts.timedOutAtMs != null) sp.timedOutAtMs = opts.timedOutAtMs;
      if (opts.tags) Object.assign(sp.tags, opts.tags);
      const svc = this.services.get(sp.serviceId);
      if (svc && !sp.poolSnap) {
        sp.poolSnap = svc.active + '/' + this.poolCapFor(svc, trace.lane) + ' q=' + svc.queue.length;
      }
      if (status === 'ok' && sp.durationMs > 280) sp.status = 'slow';
      if (sp.status !== 'ok' && sp.status !== 'slow') {
        sp.stackTrace = this.buildStackTrace(sp, trace.op);
      }
    }

    buildStackTrace(span, traceOp) {
      const svc = this.services.get(span.serviceId);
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
          title: 'TimeoutException: 下游调用超过 ' + Math.round(span.timedOutAtMs || this.globalCfg.timeoutMs) + 'ms 被强制截断',
          lines: [
            'at ' + cls + '.invoke(' + span.serviceId + '.java:' + (112 + span.attempt * 7) + ')',
            'at io.github.resilience4j.timelimiter.TimeLimiter.execute(TimeLimiter.java:89)',
            'at com.tracemesh.mesh.RpcClient.awaitResponse(RpcClient.java:214)',
            'at com.tracemesh.gateway.NettyHttpServer.dispatch(NettyHttpServer.java:64) [' + traceOp + ']',
            'Caused by: java.util.concurrent.TimeoutException: pool=' + span.poolSnap
          ]
        };
      }
      if (span.status === 'pool_exhausted') {
        return {
          title: 'RejectedExecutionException: ' + (svc ? svc.name : span.serviceId) + ' 线程池与队列已饱和',
          lines: [
            'at com.tracemesh.mesh.BoundedExecutor.submit(BoundedExecutor.java:78)',
            '  -> active=' + span.poolSnap + ' (队列溢出/等待超时)',
            'at ' + cls + '.handleRequest(' + span.serviceId + '.java:49)',
            'at com.tracemesh.gateway.BulkheadFilter.filter(BulkheadFilter.java:103)'
          ]
        };
      }
      if (span.status === 'cb_open') {
        return {
          title: 'CallNotPermittedException: 熔断器 OPEN，毫秒级快速短路保护下游',
          lines: [
            'at io.github.resilience4j.circuitbreaker.CircuitBreaker.acquire(CircuitBreaker.java:142)',
            '  -> state=OPEN, edge=' + (span.tags['peer.edge'] || span.serviceId),
            'at ' + cls + '.callDownstream(' + span.serviceId + '.java:96)',
            '  -> 已阻止线程占用，等待冷却进入 HALF_OPEN 探测'
          ]
        };
      }
      if (span.status === 'rate_limited') {
        return {
          title: 'RateLimitExceededException (HTTP 429): 令牌桶耗尽，请求在入口被削峰',
          lines: [
            'at com.tracemesh.gateway.TokenBucketLimiter.tryAcquire(TokenBucketLimiter.java:61)',
            '  -> tokens=' + (span.tags['rate.tokens'] || '0.0') + ', rate=' + this.globalCfg.rlRate + '/s, burst=' + this.globalCfg.rlBurst,
            'at com.tracemesh.gateway.EdgeFilterChain.proceed(EdgeFilterChain.java:44)'
          ]
        };
      }
      if (span.status === 'fallback') {
        return {
          isFallback: true,
          title: 'GracefulFallbackApplied: ' + (span.errorMsg || '已触发优雅降级兜底'),
          lines: [
            'at com.tracemesh.mesh.FallbackRegistry.resolve(FallbackRegistry.java:53)',
            '  -> strategy=' + (span.tags['fallback.strategy'] || 'local_snapshot'),
            '  -> originError=' + (span.tags['origin.error'] || 'DEGRADED'),
            'at ' + cls + '.recover(' + span.serviceId + '.java:188) [HTTP ' + span.httpCode + ']'
          ]
        };
      }
      if (span.status === 'error') {
        return {
          title: 'InternalServerError (HTTP 500): ' + (span.errorMsg || '下游依赖返回未捕获异常'),
          lines: [
            'at ' + cls + '.execute(' + span.serviceId + '.java:154)',
            'at com.tracemesh.mesh.RetryDecorator.run(RetryDecorator.java:81) [attempt=' + span.attempt + ']',
            'at com.tracemesh.mesh.RpcServerInterceptor.onMessage(RpcServerInterceptor.java:108)',
            'Caused by: java.sql.SQLTransientConnectionException: Downstream fault injected'
          ]
        };
      }
      return null;
    }

    getServiceSelfWork(svc) {
      let base = svc.baseMs + rand(-svc.jitterMs * 0.4, svc.jitterMs);
      if (svc.id === 'payment' && this.chaos.paymentSlow) {
        base = 2850 + rand(-160, 280);
      }
      if (svc.id === 'catalog' && this.chaos.stampede) {
        base += 18 + this.activeDbQueries * 4;
      }
      if (svc.id === 'redis' && this.chaos.stampede) {
        base = 9 + rand(2, 14);
      }
      return Math.max(1.5, base);
    }

    shouldInjectRandomErr(svc) {
      if (!this.chaos.randomErr) return false;
      if (svc.id === 'inventory' || svc.id === 'payment' || svc.id === 'catalog') {
        return Math.random() < this.chaos.randomErrRate;
      }
      return false;
    }

    invokeRpc(trace, parentSpan, fromSvcId, toSvcId, operation, bodyFn, onDone) {
      const self = this;
      const edge = this.edges.get(edgeKey(fromSvcId, toSvcId));
      const targetSvc = this.services.get(toSvcId);
      const maxRetries = (toSvcId === 'auth' || toSvcId === 'redis')
        ? Math.min(1, this.globalCfg.maxRetries)
        : this.globalCfg.maxRetries;

      const attemptCall = function (attempt, backoffWaitMs) {
        if (trace.aborted) return;
        const cbGate = edge ? self.cbAllowCall(edge) : { allowed: true, probe: false };
        if (!cbGate.allowed) {
          const sp = self.createSpan(trace, parentSpan.spanId, toSvcId, operation, 'circuit', {
            attempt: attempt, backoffWaitMs: backoffWaitMs, cbState: edge.cbState,
            tags: { 'peer.edge': edge.key, 'cb.state': edge.cbState, 'retry.attempt': attempt }
          });
          if (edge) {
            self.spawnParticle(edge, trace.color, 'cb_open', false, 1.8);
            self.spawnPulse(edge.geom.lx, edge.geom.ly, '#f97316', 18);
          }
          self.scheduleAt(1.2, function () {
            if (self.globalCfg.fallbackEnabled) {
              const fbStrategy = toSvcId === 'payment' ? 'async_queue_receipt' : 'local_stale_cache';
              self.finishSpan(trace, sp, 'fallback', toSvcId === 'payment' ? 202 : 200, {
                errorMsg: '熔断器开启 → 自动降级兜底响应',
                tags: { 'fallback.strategy': fbStrategy, 'origin.error': 'CB_OPEN' }
              });
              self.recordSvcStat(targetSvc, sp.durationMs, 'fallback');
              self.recordEdgeStat(edge, sp.durationMs, 'fallback');
              onDone({ status: 'fallback', httpCode: sp.httpCode, span: sp });
            } else {
              self.finishSpan(trace, sp, 'cb_open', 503, { errorMsg: 'CircuitBreaker ' + edge.key + ' OPEN 短路拒绝' });
              self.recordSvcStat(targetSvc, sp.durationMs, 'cb_open');
              self.recordEdgeStat(edge, sp.durationMs, 'cb_open');
              onDone({ status: 'cb_open', httpCode: 503, span: sp });
            }
          });
          return;
        }

        const sp = self.createSpan(trace, parentSpan.spanId, toSvcId, operation, 'server', {
          attempt: attempt, backoffWaitMs: backoffWaitMs,
          cbState: edge ? edge.cbState : 'CLOSED',
          isProbe: cbGate.probe,
          tags: Object.assign(
            { 'peer.edge': edge ? edge.key : toSvcId, 'retry.attempt': attempt },
            cbGate.probe ? { 'cb.probe': 'HALF_OPEN' } : {}
          )
        });
        if (edge) self.spawnParticle(edge, trace.color, cbGate.probe ? 'probe' : 'ok', false, self.chaos.flashSale ? 1.5 : 1.1);

        let finished = false;
        let queuedTask = null;
        let workerHeld = false;
        const enqueuedAt = self.simTimeMs;

        const completeAttempt = function (status, httpCode, opts) {
          if (finished) return;
          finished = true;
          opts = opts || {};
          if (queuedTask) queuedTask.cancelled = true;
          if (workerHeld) {
            workerHeld = false;
            self.releaseWorker(targetSvc, trace.lane);
          }
          const isFailure = isHardFail(status);
          const isDownstreamCb = status === 'cb_open';
          if (edge && !(edge.from === 'gateway' && isDownstreamCb)) {
            self.cbRecordResult(edge, isFailure, cbGate.probe);
          }

          const canRetry = isFailure && attempt < maxRetries && !cbGate.probe && !trace.aborted;
          if (canRetry) {
            self.finishSpan(trace, sp, status, httpCode, Object.assign({}, opts, { errorMsg: opts.errorMsg || '准备退避重试' }));
            self.recordSvcStat(targetSvc, sp.durationMs, status);
            self.recordEdgeStat(edge, sp.durationMs, status);
            if (edge) self.spawnParticle(edge, trace.color, status, true, 1.5);
            const rawExp = self.globalCfg.retryBackoffMs * Math.pow(2, attempt);
            const waitMs = self.globalCfg.retryJitter ? rand(rawExp * 0.25, rawExp) : rawExp;
            self.scheduleAt(waitMs, function () { attemptCall(attempt + 1, waitMs); });
            return;
          }

          if (isFailure && self.globalCfg.fallbackEnabled) {
            const fbStrategy = toSvcId === 'payment' ? 'async_queue_receipt' : 'local_stale_cache';
            const origLabel = status === 'timeout' ? 'TIMEOUT' : (status === 'pool_exhausted' ? 'POOL_FULL' : 'HTTP_500');
            self.finishSpan(trace, sp, 'fallback', toSvcId === 'payment' ? 202 : 200, Object.assign({}, opts, {
              errorMsg: origLabel + ' → 优雅降级兜底',
              tags: Object.assign({}, opts.tags || {}, { 'fallback.strategy': fbStrategy, 'origin.error': origLabel })
            }));
            self.recordSvcStat(targetSvc, sp.durationMs, 'fallback');
            self.recordEdgeStat(edge, sp.durationMs, 'fallback');
            if (edge) self.spawnParticle(edge, trace.color, 'fallback', true, 1.35);
            onDone({ status: 'fallback', httpCode: sp.httpCode, span: sp });
            return;
          }

          self.finishSpan(trace, sp, status, httpCode, opts);
          self.recordSvcStat(targetSvc, sp.durationMs, status);
          self.recordEdgeStat(edge, sp.durationMs, status);
          if (edge) {
            self.spawnParticle(edge, trace.color, sp.status, true, isFailure ? 1.45 : 1.2);
            if (isFailure) self.spawnPulse(edge.geom.x2, edge.geom.y2, '#ef4444', 18);
          }
          onDone({ status: status, httpCode: httpCode, span: sp });
        };

        const isOrchestratorEdge = fromSvcId === 'gateway' && toSvcId === 'order';
        const effectiveTimeoutMs = self.globalCfg.timeoutEnabled
          ? (isOrchestratorEdge ? self.globalCfg.timeoutMs * 2.3 + 220 : self.globalCfg.timeoutMs)
          : (toSvcId === 'payment' && self.chaos.paymentSlow ? 4600 : 3800);
        self.scheduleAt(effectiveTimeoutMs, function () {
          if (!finished) {
            completeAttempt('timeout', 504, {
              timedOutAtMs: effectiveTimeoutMs,
              errorMsg: self.globalCfg.timeoutEnabled
                ? '超过超时上限 ' + self.globalCfg.timeoutMs + 'ms'
                : '连接等待超时 (' + Math.round(effectiveTimeoutMs) + 'ms)'
            });
          }
        });

        const startWork = function () {
          if (finished) {
            self.releaseWorker(targetSvc, trace.lane);
            return;
          }
          workerHeld = true;
          sp.queueWaitMs = Math.max(0, self.simTimeMs - enqueuedAt);
          sp.poolSnap = targetSvc.active + '/' + self.poolCapFor(targetSvc, trace.lane) + ' q=' + targetSvc.queue.length;
          bodyFn(sp, function (status, httpCode, opts) {
            completeAttempt(status, httpCode, opts);
          });
        };

        if (self.tryAcquireWorker(targetSvc, trace.lane)) {
          startWork();
        } else if (targetSvc.queue.length < self.queueCapFor(targetSvc)) {
          queuedTask = { lane: trace.lane, cancelled: false, onStart: startWork };
          targetSvc.queue.push(queuedTask);
          sp.poolSnap = targetSvc.active + '/' + self.poolCapFor(targetSvc, trace.lane) + ' q=' + targetSvc.queue.length;
        } else {
          sp.poolSnap = targetSvc.active + '/' + self.poolCapFor(targetSvc, trace.lane) + ' q=FULL(' + targetSvc.queue.length + ')';
          completeAttempt('pool_exhausted', 503, { errorMsg: targetSvc.name + ' 线程池与等待队列已打满' });
        }
      };

      attemptCall(0, 0);
    }

    spawnRequest() {
      const self = this;
      const r = Math.random();
      let route = 'browse';
      if (this.chaos.flashSale) route = r < 0.36 ? 'browse' : (r < 0.56 ? 'cart' : 'checkout');
      else route = r < 0.42 ? 'browse' : (r < 0.66 ? 'cart' : 'checkout');
      const opMap = {
        browse: 'GET /api/products/:id',
        cart: 'POST /api/cart/items',
        checkout: 'POST /api/orders/checkout'
      };
      const traceId = 'tr' + (++this.reqSeq).toString(16) + randHex(4);
      const lane = route === 'checkout' ? 'checkout' : 'browse';
      const hue = (function () {
        let h = 0;
        for (let i = 0; i < traceId.length; i++) h = (h * 31 + traceId.charCodeAt(i)) | 0;
        return ((h % 360) + 360) % 360;
      })();
      const trace = {
        traceId: traceId,
        op: opMap[route],
        route: route,
        lane: lane,
        color: 'hsl(' + hue + ', 82%, 64%)',
        rootStartMs: this.simTimeMs,
        spans: [],
        aborted: false,
        done: false,
        durationMs: 0,
        status: 'ok',
        httpCode: 200
      };
      this.activeTraces.set(traceId, trace);

      const gw = this.services.get('gateway');
      const rootSp = this.createSpan(trace, null, 'gateway', trace.op, 'server', {
        tags: { 'http.method': route === 'browse' ? 'GET' : 'POST', 'route.lane': lane }
      });

      const finalizeTrace = function (status, httpCode, opts) {
        if (trace.done) return;
        trace.done = true;
        trace.aborted = true;
        self.activeTraces.delete(traceId);
        self.finishSpan(trace, rootSp, status, httpCode, opts || {});
        self.recordSvcStat(gw, rootSp.durationMs, status);

        self.currentBucket.latencies.push(rootSp.durationMs);
        if (status === 'fallback') self.currentBucket.fb++;
        else if (status === 'rate_limited') self.currentBucket.rl++;
        else if (isEntryFail(status)) self.currentBucket.err++;
        else self.currentBucket.ok++;

        let maxEnd = rootSp.endMs;
        for (let i = 0; i < trace.spans.length; i++) {
          if (trace.spans[i].endMs > maxEnd) maxEnd = trace.spans[i].endMs;
        }
        trace.durationMs = Math.max(0.5, maxEnd);
        rootSp.endMs = Math.max(rootSp.endMs, trace.durationMs);
        rootSp.durationMs = rootSp.endMs - rootSp.startMs;
        trace.status = rootSp.status;
        trace.httpCode = rootSp.httpCode;
        self.markCriticalPathAndRootCause(trace);

        if (!self.tracePaused) {
          self.traceBuffer.unshift(trace);
          if (self.traceBuffer.length > 72) self.traceBuffer.pop();
          if (!self.selectedTraceId) {
            self.selectedTraceId = trace.traceId;
            self.selectedSpanId = rootSp.spanId;
          }
        }
      };

      if (this.globalCfg.rlEnabled) {
        if (gw.tokens >= 1) {
          gw.tokens -= 1;
          rootSp.tags['rate.tokens'] = gw.tokens.toFixed(1);
        } else {
          gw.total429++;
          const el = gw.el;
          if (el) this.spawnPulse(el.offsetLeft + el.offsetWidth / 2, el.offsetTop + el.offsetHeight / 2, '#c084fc', 24);
          this.scheduleAt(1.5, function () {
            finalizeTrace('rate_limited', 429, {
              errorMsg: '入口令牌桶耗尽，触发 429 限流削峰',
              tags: { 'rate.tokens': '0.0' }
            });
          });
          return;
        }
      }

      const gwQueuedAt = this.simTimeMs;
      let gwHeld = false;
      let gwFinished = false;
      let gwTask = null;

      const releaseGw = function () {
        if (gwHeld) {
          gwHeld = false;
          self.releaseWorker(gw, lane);
        }
      };

      const doneGw = function (status, httpCode, opts) {
        if (gwFinished) return;
        gwFinished = true;
        if (gwTask) gwTask.cancelled = true;
        releaseGw();
        finalizeTrace(status, httpCode, opts);
      };

      const startGwWork = function () {
        if (gwFinished) {
          self.releaseWorker(gw, lane);
          return;
        }
        gwHeld = true;
        rootSp.queueWaitMs = Math.max(0, self.simTimeMs - gwQueuedAt);
        rootSp.poolSnap = gw.active + '/' + self.poolCapFor(gw, lane) + ' q=' + gw.queue.length;

        const gwTimeoutMs = self.globalCfg.timeoutEnabled
          ? Math.min(3200, self.globalCfg.timeoutMs * 3.0 + 380)
          : 5200;
        self.scheduleAt(gwTimeoutMs, function () {
          if (!gwFinished) {
            doneGw('timeout', 504, {
              timedOutAtMs: gwTimeoutMs,
              errorMsg: '入口网关等待下游超过 ' + Math.round(gwTimeoutMs) + 'ms'
            });
          }
        });

        self.invokeRpc(trace, rootSp, 'gateway', 'auth', 'POST /auth/verify', function (authSp, authDone) {
          const authSelf = self.getServiceSelfWork(self.services.get('auth'));
          self.invokeRpc(trace, authSp, 'auth', 'redis', 'GET session:*', function (rSp, rDone) {
            const rMs = self.chaos.stampede ? rand(10, 32) : rand(2, 5);
            self.scheduleAt(rMs, function () { rDone('ok', 200, { tags: { 'cache.hit': 'true' } }); });
          }, function (rRes) {
            self.scheduleAt(authSelf * 0.45, function () {
              if (rRes.status === 'error' || rRes.status === 'timeout') {
                authDone('ok', 200, { tags: { 'auth.local_jwt': 'true' } });
              } else {
                authDone('ok', 200);
              }
            });
          });
        }, function (authRes) {
          if (gwFinished) return;
          if (authRes.status === 'pool_exhausted' || authRes.status === 'timeout') {
            doneGw(authRes.status, authRes.httpCode, { errorMsg: '鉴权服务不可用' });
            return;
          }

          if (route === 'browse') {
            self.invokeRpc(trace, rootSp, 'gateway', 'catalog', 'GET /catalog/detail', function (catSp, catDone) {
              const hitRate = self.chaos.stampede ? 0.06 : 0.92;
              const isHit = Math.random() < hitRate;
              if (isHit) self.currentBucket.cacheHit++; else self.currentBucket.cacheMiss++;
              self.invokeRpc(trace, catSp, 'catalog', 'redis', isHit ? 'GET sku:cache (HIT)' : 'GET sku:cache (MISS)', function (rSp, rDone) {
                const rMs = isHit ? rand(2, 5) : (self.chaos.stampede ? rand(8, 22) : rand(3, 6));
                rSp.cacheHit = isHit;
                self.scheduleAt(rMs, function () { rDone('ok', 200, { tags: { 'cache.hit': String(isHit) } }); });
              }, function () {
                if (isHit) {
                  self.scheduleAt(self.getServiceSelfWork(self.services.get('catalog')), function () {
                    const catErr = self.shouldInjectRandomErr(self.services.get('catalog'));
                    catDone(catErr ? 'error' : 'ok', catErr ? 500 : 200, { errorMsg: catErr ? '商品目录内部异常' : '' });
                  });
                } else {
                  self.activeDbQueries++;
                  const dbSp = self.createSpan(trace, catSp.spanId, 'catalog', 'mysql.query SELECT products', 'db', {
                    tags: { 'db.system': 'mysql', 'db.active_conns': self.activeDbQueries }
                  });
                  const dbMs = 34 + self.activeDbQueries * (self.chaos.stampede ? 26 : 8) + rand(2, 24);
                  self.scheduleAt(Math.min(1800, dbMs), function () {
                    self.activeDbQueries = Math.max(0, self.activeDbQueries - 1);
                    const err = self.shouldInjectRandomErr(self.services.get('catalog'));
                    self.finishSpan(trace, dbSp, err ? 'error' : (dbMs > 240 ? 'slow' : 'ok'), err ? 500 : 200, {
                      errorMsg: err ? 'MySQL 查询超时或连接异常' : '',
                      tags: { 'db.rows': 12, 'db.stampede': String(self.chaos.stampede) }
                    });
                    catDone(err ? 'error' : 'ok', err ? 500 : 200, { errorMsg: err ? '数据库回源异常' : '' });
                  });
                }
              });
            }, function (catRes) {
              doneGw(catRes.status, catRes.httpCode);
            });
          } else if (route === 'cart') {
            self.invokeRpc(trace, rootSp, 'gateway', 'cart', 'POST /cart/update', function (cartSp, cartDone) {
              let sub = 2;
              let subErr = null;
              const afterSub = function (st, cd) {
                if (st !== 'ok' && st !== 'slow' && st !== 'fallback') subErr = { st: st, cd: cd };
                else if (st === 'fallback' && !subErr) subErr = { st: st, cd: cd };
                if (--sub === 0) {
                  self.scheduleAt(self.getServiceSelfWork(self.services.get('cart')) * 0.5, function () {
                    cartDone(subErr ? subErr.st : 'ok', subErr ? subErr.cd : 200);
                  });
                }
              };
              self.invokeRpc(trace, cartSp, 'cart', 'redis', 'HSET cart:items', function (rSp, rDone) {
                self.scheduleAt(self.chaos.stampede ? rand(10, 26) : rand(2, 6), function () { rDone('ok', 200); });
              }, function (rRes) { afterSub(rRes.status, rRes.httpCode); });
              self.invokeRpc(trace, cartSp, 'cart', 'inventory', 'GET /stock/check', function (invSp, invDone) {
                self.scheduleAt(self.getServiceSelfWork(self.services.get('inventory')), function () {
                  const err = self.shouldInjectRandomErr(self.services.get('inventory'));
                  invDone(err ? 'error' : 'ok', err ? 500 : 200, { errorMsg: err ? '库存查询异常' : '' });
                });
              }, function (iRes) { afterSub(iRes.status, iRes.httpCode); });
            }, function (cRes) {
              doneGw(cRes.status, cRes.httpCode);
            });
          } else {
            self.invokeRpc(trace, rootSp, 'gateway', 'order', 'POST /orders/create', function (ordSp, ordDone) {
              let pending = 2;
              let worst = { status: 'ok', httpCode: 200 };
              const merge = function (res) {
                if ((STATUS_RANK[res.status] || 0) >= (STATUS_RANK[worst.status] || 0)) worst = res;
                if (--pending === 0) {
                  self.scheduleAt(self.getServiceSelfWork(self.services.get('order')) * 0.4, function () {
                    ordDone(worst.status, worst.httpCode);
                  });
                }
              };
              self.invokeRpc(trace, ordSp, 'order', 'inventory', 'POST /stock/reserve', function (invSp, invDone) {
                self.scheduleAt(self.getServiceSelfWork(self.services.get('inventory')), function () {
                  const err = self.shouldInjectRandomErr(self.services.get('inventory'));
                  invDone(err ? 'error' : 'ok', err ? 500 : 200, { errorMsg: err ? '库存扣减乐观锁冲突' : '' });
                });
              }, merge);
              self.invokeRpc(trace, ordSp, 'order', 'payment', 'POST /pay/charge', function (paySp, payDone) {
                self.scheduleAt(self.getServiceSelfWork(self.services.get('payment')), function () {
                  const err = self.shouldInjectRandomErr(self.services.get('payment'));
                  payDone(err ? 'error' : 'ok', err ? 500 : 200, { errorMsg: err ? '支付渠道返回 500' : '' });
                });
              }, merge);
            }, function (oRes) {
              doneGw(oRes.status, oRes.httpCode);
            });
          }
        });
      };

      if (this.tryAcquireWorker(gw, lane)) {
        startGwWork();
      } else if (gw.queue.length < this.queueCapFor(gw)) {
        gwTask = { lane: lane, cancelled: false, onStart: startGwWork };
        gw.queue.push(gwTask);
        rootSp.poolSnap = gw.active + '/' + this.poolCapFor(gw, lane) + ' q=' + gw.queue.length;
        const qMaxWait = this.globalCfg.timeoutEnabled ? this.globalCfg.timeoutMs * 1.8 : 4200;
        this.scheduleAt(qMaxWait, function () {
          if (!gwFinished && !gwHeld) {
            doneGw('pool_exhausted', 503, { errorMsg: '入口网关排队等待超时，线程池耗尽' });
          }
        });
      } else {
        rootSp.poolSnap = gw.active + '/' + this.poolCapFor(gw, lane) + ' q=FULL(' + gw.queue.length + ')';
        this.scheduleAt(1.8, function () {
          doneGw('pool_exhausted', 503, { errorMsg: '入口网关线程池与等待队列打满 (级联雪崩)' });
        });
      }
    }

    markCriticalPathAndRootCause(trace) {
      const byId = new Map();
      for (let i = 0; i < trace.spans.length; i++) {
        const s = trace.spans[i];
        byId.set(s.spanId, s);
        s.onCriticalPath = false;
        s.isRootCause = false;
      }
      let latest = trace.spans[0];
      for (let i = 0; i < trace.spans.length; i++) {
        const s = trace.spans[i];
        if (s.endMs >= latest.endMs && s.parentSpanId) latest = s;
      }
      let cur = latest;
      while (cur) {
        cur.onCriticalPath = true;
        cur = cur.parentSpanId ? byId.get(cur.parentSpanId) : null;
      }
      const sev = { timeout: 6, pool_exhausted: 6, error: 5, cb_open: 4, rate_limited: 4, fallback: 3, slow: 2, ok: 0 };
      const depthOf = function (span) {
        let d = 0;
        let curSpan = span;
        while (curSpan && curSpan.parentSpanId && byId.get(curSpan.parentSpanId)) {
          d++;
          curSpan = byId.get(curSpan.parentSpanId);
          if (d > 10) break;
        }
        return d;
      };
      let rc = null;
      for (let i = 0; i < trace.spans.length; i++) {
        const s = trace.spans[i];
        const sv = sev[s.status] || 0;
        if (sv < 2) continue;
        if (!rc) { rc = s; continue; }
        const rsv = sev[rc.status] || 0;
        const deeper = depthOf(s) > depthOf(rc);
        const sameDepthLonger = depthOf(s) === depthOf(rc) && s.durationMs > rc.durationMs;
        if (sv > rsv || (sv === rsv && (deeper || sameDepthLonger))) rc = s;
      }
      if (rc) rc.isRootCause = true;
    }

    stepSim(dtMs) {
      if (!this.simRunning) return;
      this.simTimeMs += dtMs;
      const dtSec = dtMs / 1000;
      const gw = this.services.get('gateway');
      gw.tokens = Math.min(this.globalCfg.rlBurst, gw.tokens + this.globalCfg.rlRate * dtSec);

      let targetRps = 22;
      if (this.chaos.stampede) targetRps += 14;
      if (this.chaos.flashSale) targetRps = 135;
      if (this.chaos.paymentSlow && !this.chaos.flashSale) targetRps += 6;
      targetRps += Math.sin(this.simTimeMs / 3200) * 2.5;

      this.arrivalCarry += targetRps * dtSec;
      let spawnCount = 0;
      while (this.arrivalCarry >= 1 && spawnCount < 14) {
        this.arrivalCarry -= 1;
        this.spawnRequest();
        spawnCount++;
      }

      this.cbTick();
      this.processTimers();

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.t += p.dir * p.speed * dtSec;
        if (p.t < 0 || p.t > 1) this.particles.splice(i, 1);
      }
      for (let i = this.pulses.length - 1; i >= 0; i--) {
        const u = this.pulses[i];
        u.r += 48 * dtSec;
        u.alpha -= 1.35 * dtSec;
        if (u.alpha <= 0 || u.r >= u.maxR) this.pulses.splice(i, 1);
      }

      const cutoff = this.simTimeMs - 1500;
      for (let i = 0; i < this.serviceList.length; i++) {
        const s = this.serviceList[i];
        while (s.recentReqs.length && s.recentReqs[0].t < cutoff) s.recentReqs.shift();
        const cap = this.poolCapFor(s, 'browse');
        const occ = cap ? s.active / cap : 0;
        s.cpuPct = clamp(8 + occ * 78 + s.queue.length * 1.4, 4, 99);
      }
      for (let i = 0; i < this.edgeList.length; i++) {
        const e = this.edgeList[i];
        while (e.recentCalls.length && e.recentCalls[0].t < cutoff) e.recentCalls.shift();
      }

      this.bucketAccumMs += dtMs;
      if (this.bucketAccumMs >= 1000) {
        const factor = 1000 / this.bucketAccumMs;
        const rpsOk = this.currentBucket.ok * factor;
        const rpsFb = this.currentBucket.fb * factor;
        const rpsRl = this.currentBucket.rl * factor;
        const rpsErr = this.currentBucket.err * factor;
        const total = rpsOk + rpsFb + rpsRl + rpsErr;
        const errPct = total > 0 ? (rpsErr / total) * 100 : 0;
        const gwCap = this.poolCapFor(gw, 'checkout') + (this.globalCfg.bulkheadEnabled ? this.poolCapFor(gw, 'browse') : 0);
        const gwPoolPct = clamp((gw.active / Math.max(1, gwCap || gw.pool)) * 100, 0, 100);
        const hitTotal = this.currentBucket.cacheHit + this.currentBucket.cacheMiss;
        const hitRate = hitTotal > 0
          ? (this.currentBucket.cacheHit / hitTotal) * 100
          : (this.chaos.stampede ? 6 : 92);

        this.history.push({
          t: this.simTimeMs,
          p50: percentile(this.currentBucket.latencies, 50),
          p95: percentile(this.currentBucket.latencies, 95),
          p99: percentile(this.currentBucket.latencies, 99),
          rpsOk: rpsOk, rpsFb: rpsFb, rpsRl: rpsRl, rpsErr: rpsErr,
          errPct: errPct,
          gwPoolPct: gwPoolPct,
          hitRate: hitRate
        });
        if (this.history.length > 60) this.history.shift();

        this.lastSloBurn = errPct / 0.5;
        if (errPct > 0.5) this.sloBudget = Math.max(0, this.sloBudget - (errPct - 0.5) * 0.08);
        else this.sloBudget = Math.min(100, this.sloBudget + 0.06);

        this.currentBucket = this._emptyBucket();
        this.bucketAccumMs = 0;

        if (typeof root.__TRACE_UI_METRICS__ === 'function') root.__TRACE_UI_METRICS__();
      }
    }

    runWarmup(steps, dt) {
      steps = steps == null ? 42 * 20 : steps;
      dt = dt == null ? 50 : dt;
      for (let i = 0; i < steps; i++) this.stepSim(dt);
    }

    setChaos(key, on) {
      if (!(key in this.chaos)) return;
      const prev = this.chaos[key];
      this.chaos[key] = !!on;
      if (prev !== this.chaos[key]) {
        const labels = {
          stampede: this.chaos.stampede ? '缓存击穿风暴' : '缓存恢复',
          paymentSlow: this.chaos.paymentSlow ? '支付 3s 慢下游' : '支付延迟恢复',
          randomErr: this.chaos.randomErr ? '随机异常注入' : '异常注入解除',
          flashSale: this.chaos.flashSale ? '秒杀 10x 洪峰' : '洪峰退去'
        };
        this.captureSnapshot(labels[key] || key);
        this.recordChartEvent(labels[key] || key, this.chaos[key] ? '#ef4444' : '#22c55e');
      }
    }

    restoreAll() {
      this.chaos.stampede = false;
      this.chaos.paymentSlow = false;
      this.chaos.randomErr = false;
      this.chaos.flashSale = false;
      for (let i = 0; i < this.edgeList.length; i++) {
        const e = this.edgeList[i];
        e.cbState = 'CLOSED';
        e.cbWindowArr.length = 0;
        e.cbFailureRate = 0;
        e.cbOpenedAt = 0;
        e.cbHalfInFlight = 0;
        e.cbShortCircuits = 0;
      }
      this.recordChartEvent('全部恢复', '#22c55e');
      this.toast('已清除全部故障并重置熔断统计', 'ok');
    }

    shieldAll() {
      this.captureSnapshot('启用全套保护前');
      this.globalCfg.cbEnabled = true;
      this.globalCfg.rlEnabled = true;
      this.globalCfg.timeoutEnabled = true;
      this.globalCfg.bulkheadEnabled = true;
      this.globalCfg.fallbackEnabled = true;
      this.recordChartEvent('全套保护', '#38bdf8');
      this.toast('已启用熔断 + 限流 + 超时 + 舱壁 + 降级', 'ok');
    }

    svcHealth(svc) {
      const cap = this.poolCapFor(svc, 'browse');
      const occ = cap ? svc.active / cap : 0;
      let err = 0;
      for (let i = 0; i < svc.recentReqs.length; i++) if (svc.recentReqs[i].err) err++;
      const errRate = svc.recentReqs.length ? err / svc.recentReqs.length : 0;
      if (occ >= 0.92 || errRate >= 0.35 || svc.queue.length >= this.queueCapFor(svc) * 0.7) return 'critical';
      if (occ >= 0.7 || errRate >= 0.12 || svc.queue.length >= 3) return 'degraded';
      return 'ok';
    }

    edgeLive(edge) {
      const calls = edge.recentCalls;
      const qps = calls.length / 1.5;
      let sum = 0;
      let errs = 0;
      for (let i = 0; i < calls.length; i++) {
        sum += calls[i].ms;
        if (isHardFail(calls[i].status) || calls[i].status === 'cb_open' || calls[i].status === 'rate_limited') errs++;
      }
      return {
        qps: qps,
        avgMs: calls.length ? sum / calls.length : 0,
        errs: errs,
        cbState: edge.cbState,
        cbRemainMs: edge.cbState === 'OPEN' ? Math.max(0, this.globalCfg.cbSleepMs - (this.simTimeMs - edge.cbOpenedAt)) : 0
      };
    }

    getState() {
      const gw = this.services.get('gateway');
      const ord = this.services.get('order');
      const pay = this.services.get('payment');
      const last = this.history[this.history.length - 1] || null;
      return {
        simTimeMs: this.simTimeMs,
        traceCount: this.traceBuffer.length,
        historyCount: this.history.length,
        lastMetrics: last,
        chaos: Object.assign({}, this.chaos),
        cfg: Object.assign({}, this.globalCfg),
        gwActive: gw.active,
        gwPool: this.poolCapFor(gw, 'checkout') + (this.globalCfg.bulkheadEnabled ? this.poolCapFor(gw, 'browse') : 0),
        gwQueue: gw.queue.length,
        gwTokens: gw.tokens,
        gw429: gw.total429,
        ordActive: ord.active,
        ordQueue: ord.queue.length,
        payActive: pay.active,
        payQueue: pay.queue.length,
        orderPaymentCB: this.edges.get('order->payment').cbState,
        orderPaymentFailRate: this.edges.get('order->payment').cbFailureRate,
        selectedTrace: this.traceBuffer.find((t) => t.traceId === this.selectedTraceId) || null,
        hitRate: last ? last.hitRate : (this.chaos.stampede ? 6 : 92)
      };
    }
  }

  const api = {
    TraceMeshEngine: TraceMeshEngine,
    SERVICE_DEFS: SERVICE_DEFS,
    EDGE_DEFS: EDGE_DEFS,
    STATUS_RANK: STATUS_RANK
  };
  root.__TRACE_ENGINE_EXPORT__ = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
/* ===== TRACE_ENGINE_END ===== */
