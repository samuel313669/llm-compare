function installDebugAPI() {
  window.__RND__ = {
    ready: false,
    getState: () => getPublicState(),
    findPath: (from, to, algo) => findPath(SimState.graph, from, to, algo),
    closeEdge: (id, reason) => setEdgeClosed(id, true, reason || 'test'),
    openEdge: (id) => setEdgeClosed(id, false),
    toggleEdge: (id) => toggleEdge(id),
    assignOrder: (oid, cid) => assignOrderToCourier(oid, cid),
    selectCourier: (id) => {
      SimState.selectedCourierId = id;
    },
    setSpeed: (s) => {
      SimState.paused = s === 0;
      SimState.simSpeed = s || 1;
    },
    setAutoDispatch: (v) => {
      SimState.autoDispatch = v;
      const el = document.getElementById('auto-dispatch');
      if (el) el.checked = v;
    },
    triggerStorm: () => triggerStorm(),
    addOrder: (urgent = false) => {
      const o = spawnOrder(SimState.graph, urgent);
      if (o) SimState.orders.push(o);
      return o?.id || null;
    },
    tick: (ms) => {
      SimState.harnessMode = true;
      const steps = Math.max(1, Math.floor(ms / 16));
      for (let i = 0; i < steps; i++) tickSimulation(0.016, performance.now());
      SimState.harnessMode = false;
      checkIslands();
      return getPublicState();
    },
    runHarness: async (opts = {}) => {
      SimState.harnessMode = true;
      SimState.simSpeed = opts.speed || 8;
      SimState.paused = false;
      const timeoutMs = opts.timeoutMs || 45_000;
      const start = performance.now();
      const targetRevenue = opts.minRevenue || 0;
      const targetReplans = opts.minReplans || 0;

      if (opts.closeEdgeId) setEdgeClosed(opts.closeEdgeId, true, 'harness');
      if (opts.spawn) {
        for (let i = 0; i < opts.spawn; i++) {
          const o = spawnOrder(SimState.graph, true);
          if (o) SimState.orders.push(o);
        }
      }

      while (performance.now() - start < timeoutMs) {
        tickSimulation(0.05, performance.now());
        autoDispatchTick();
        if (targetRevenue && SimState.metrics.revenue >= targetRevenue) break;
        if (targetReplans && SimState.metrics.replanCount >= targetReplans) break;
        await new Promise((r) => setTimeout(r, 0));
      }
      SimState.harnessMode = false;
      return {
        ...getPublicState(),
        harnessMs: performance.now() - start,
      };
    },
  };
}