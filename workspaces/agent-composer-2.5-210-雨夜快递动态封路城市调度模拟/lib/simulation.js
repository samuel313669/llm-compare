let orderSeq = 1;
let courierHue = 0;

function nodesByKind(graph, kind) {
  return graph.nodes.filter((n) => n.kinds.includes(kind));
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function createCouriers(graph, n = 5) {
  const hub = pickRandom(nodesByKind(graph, 'hub').length ? nodesByKind(graph, 'hub') : graph.nodes);
  const list = [];
  for (let i = 0; i < n; i++) {
    courierHue += 47;
    list.push({
      id: `c${i + 1}`,
      name: `骑手 ${i + 1}`,
      hue: courierHue % 360,
      nodeId: hub.id,
      edgeId: null,
      edgeT: 0,
      edgeForward: 1,
      route: [],
      routeIdx: 0,
      pathNodes: [],
      pathEdges: [],
      state: 'idle',
      load: [],
      battery: 0.75 + Math.random() * 0.2,
      speed: RND.BASE_SPEED * (0.92 + Math.random() * 0.12),
      stranded: false,
      charging: false,
      distanceM: 0,
      replans: 0,
      targetOrderId: null,
      goalNodeId: null,
    });
  }
  return list;
}

function spawnOrder(graph, urgent = false) {
  const foods = nodesByKind(graph, 'food');
  const drops = [
    ...nodesByKind(graph, 'residential'),
    ...nodesByKind(graph, 'office'),
    ...nodesByKind(graph, 'hub'),
  ];
  if (!foods.length || !drops.length) return null;
  const pickup = pickRandom(foods);
  let drop = pickRandom(drops);
  if (drop.id === pickup.id) drop = pickRandom(drops);
  const sla = urgent ? RND.URGENT_SLA_SEC : RND.ORDER_SLA_SEC;
  const pay = urgent ? 18 + Math.random() * 12 : 8 + Math.random() * 14;
  const tags = urgent ? ['急件'] : Math.random() > 0.5 ? ['餐品'] : ['日用品'];
  return {
    id: `o${orderSeq++}`,
    pickupNode: pickup.id,
    dropNode: drop.id,
    tags,
    pay: Math.round(pay * 10) / 10,
    slaSec: sla,
    createdAt: performance.now(),
    deadline: performance.now() + sla * 1000,
    status: 'pending',
    courierId: null,
    picked: false,
  };
}

const SimState = {
  graph: null,
  couriers: [],
  orders: [],
  metrics: {
    revenue: 0,
    delivered: 0,
    onTime: 0,
    lateCount: 0,
    replanCount: 0,
    closedEdges: 0,
  },
  simSpeed: 1,
  paused: false,
  autoDispatch: true,
  selectedCourierId: null,
  islandNodes: new Set(),
  lastSpawn: 0,
  lastRandomClosure: 0,
  harnessMode: false,
  simTimeMs: 0,
};

function initSimulation() {
  SimState.graph = buildCityGraph();
  SimState.couriers = createCouriers(SimState.graph, 5);
  SimState.orders = [];
  for (let i = 0; i < 3; i++) {
    const o = spawnOrder(SimState.graph);
    if (o) SimState.orders.push(o);
  }
  SimState.metrics = {
    revenue: 0,
    delivered: 0,
    onTime: 0,
    lateCount: 0,
    replanCount: 0,
    closedEdges: 0,
  };
  SimState.lastSpawn = performance.now();
  SimState.lastRandomClosure = performance.now();
}

function syncClosedCount() {
  SimState.metrics.closedEdges = SimState.graph.edges.filter((e) => e.closed).length;
}

function setEdgeClosed(edgeId, closed, reason = '') {
  const e = SimState.graph.edgeById[edgeId];
  if (!e) return false;
  const was = e.closed;
  e.closed = closed;
  e.closureReason = closed ? reason || 'manual' : '';
  syncClosedCount();
  if (closed !== was) {
    if (closed) AudioEngine.closureAlert();
    replanAllCouriers();
    checkIslands();
  }
  return true;
}

function toggleEdge(edgeId) {
  const e = SimState.graph.edgeById[edgeId];
  if (!e) return;
  setEdgeClosed(edgeId, !e.closed, e.closed ? '' : 'manual');
}

function courierNodeId(c) {
  if (c.edgeId) {
    const ep = edgeEndpoints(SimState.graph, c.edgeId);
    if (!ep) return c.nodeId;
    const towardB = c.edgeT >= 0.5;
    return towardB ? ep.edge.b : ep.edge.a;
  }
  return c.nodeId;
}

function buildCourierPlan(courier, goalNodeId) {
  const start = courierNodeId(courier);
  const { path } = findPath(SimState.graph, start, goalNodeId, 'astar');
  if (!path) {
    courier.stranded = true;
    return false;
  }
  courier.stranded = false;
  courier.pathNodes = path;
  courier.pathEdges = pathToEdges(SimState.graph, path);
  courier.routeIdx = 0;
  courier.goalNodeId = goalNodeId;
  if (!courier.edgeId && courier.pathEdges.length) {
    startLeg(courier, 0);
  }
  return true;
}

function startLeg(courier, legIdx) {
  courier.routeIdx = legIdx;
  const edgeId = courier.pathEdges[legIdx];
  const edge = SimState.graph.edgeById[edgeId];
  if (!edge) return;
  const from = courier.pathNodes[legIdx];
  const to = courier.pathNodes[legIdx + 1];
  courier.edgeId = edgeId;
  if (edge.a === from && edge.b === to) {
    courier.edgeForward = 1;
    courier.edgeT = 0;
  } else {
    courier.edgeForward = -1;
    courier.edgeT = 1;
  }
}

function replanCourier(courier) {
  if (!courier.goalNodeId) return;
  const ok = buildCourierPlan(courier, courier.goalNodeId);
  if (ok) {
    courier.replans += 1;
    SimState.metrics.replanCount += 1;
  }
}

function replanAllCouriers() {
  for (const c of SimState.couriers) {
    if (c.goalNodeId && c.state !== 'idle') replanCourier(c);
  }
}

function checkIslands() {
  const hub = nodesByKind(SimState.graph, 'hub')[0] || SimState.graph.nodes[0];
  const reach = floodFrom(SimState.graph, hub.id, true);
  SimState.islandNodes = new Set(SimState.graph.nodes.filter((n) => !reach.has(n.id)).map((n) => n.id));
  const alert = document.getElementById('island-alert');
  if (alert) alert.classList.toggle('show', SimState.islandNodes.size > 0);
}

function assignOrderToCourier(orderId, courierId) {
  const order = SimState.orders.find((o) => o.id === orderId);
  const courier = SimState.couriers.find((c) => c.id === courierId);
  if (!order || !courier || order.status !== 'pending') return false;
  if (courier.load.length >= RND.COURIER_MAX_LOAD) return false;
  order.status = 'assigned';
  order.courierId = courierId;
  courier.load.push(order.id);
  courier.targetOrderId = order.id;
  courier.state = 'to_pickup';
  buildCourierPlan(courier, order.pickupNode);
  AudioEngine.chime();
  return true;
}

function autoDispatchTick() {
  if (!SimState.autoDispatch) return;
  const pending = SimState.orders.filter((o) => o.status === 'pending');
  for (const order of pending) {
    let best = null;
    let bestScore = Infinity;
    for (const c of SimState.couriers) {
      if (c.load.length >= RND.COURIER_MAX_LOAD || c.stranded) continue;
      if (c.battery < RND.BATTERY_LOW && c.state !== 'to_swap') continue;
      const start = courierNodeId(c);
      const toPickup = findPath(SimState.graph, start, order.pickupNode).cost;
      const score = toPickup + c.load.length * 120 + (1 - c.battery) * 80;
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    if (best) assignOrderToCourier(order.id, best.id);
  }
}

function courierNeedsSwap(c) {
  return c.battery < RND.BATTERY_LOW && c.state !== 'to_swap' && c.load.length === 0;
}

function advanceCourier(c, dt) {
  if (c.charging) {
    c.battery = Math.min(1, c.battery + RND.BATTERY_CHARGE_RATE * dt);
    if (c.battery >= 0.98) {
      c.charging = false;
      c.state = 'idle';
    }
    return;
  }

  if (c.state === 'idle') {
    if (courierNeedsSwap(c)) {
      const swaps = nodesByKind(SimState.graph, 'swap');
      if (swaps.length) {
        c.state = 'to_swap';
        c.goalNodeId = pickRandom(swaps).id;
        buildCourierPlan(c, c.goalNodeId);
      }
    }
    return;
  }

  if (!c.pathEdges.length && c.goalNodeId) {
    buildCourierPlan(c, c.goalNodeId);
    if (!c.pathEdges.length) return;
  }

  if (!c.edgeId && c.pathEdges.length) startLeg(c, c.routeIdx);

  const edge = c.edgeId ? SimState.graph.edgeById[c.edgeId] : null;
  if (!edge || edge.closed) {
    replanCourier(c);
    return;
  }

  const ep = edgeEndpoints(SimState.graph, c.edgeId);
  if (!ep) return;
  const segLen = edge.length;
  const move = c.speed * edge.speed * dt;
  c.distanceM += move;
  c.battery = Math.max(0, c.battery - move * RND.BATTERY_DRAIN_PER_M);

  const deltaT = move / (segLen || 1);
  c.edgeT += c.edgeForward * deltaT;

  const doneForward = c.edgeForward > 0 && c.edgeT >= 1;
  const doneBackward = c.edgeForward < 0 && c.edgeT <= 0;
  if (doneForward || doneBackward) {
    const toNode = c.pathNodes[c.routeIdx + 1];
    c.nodeId = toNode;
    c.edgeId = null;
    c.edgeT = 0;
    const nextLeg = c.routeIdx + 1;
    if (nextLeg < c.pathEdges.length) {
      startLeg(c, nextLeg);
    } else if (c.nodeId === c.goalNodeId) {
      onCourierReachGoal(c);
    }
  }
}

function onCourierReachGoal(c) {
  const order = SimState.orders.find((o) => o.id === c.targetOrderId);
  if (c.state === 'to_pickup' && order) {
    order.picked = true;
    c.state = 'to_dropoff';
    c.goalNodeId = order.dropNode;
    buildCourierPlan(c, c.goalNodeId);
    return;
  }
  if (c.state === 'to_dropoff' && order) {
    const now = performance.now();
    const onTime = now <= order.deadline;
    if (onTime) SimState.metrics.onTime += 1;
    else SimState.metrics.lateCount += 1;
    SimState.metrics.delivered += 1;
    SimState.metrics.revenue += order.pay;
    order.status = 'delivered';
    c.load = c.load.filter((id) => id !== order.id);
    c.targetOrderId = null;
    const next = c.load.find((id) => {
      const o = SimState.orders.find((x) => x.id === id);
      return o && o.status === 'assigned';
    });
    if (next) {
      const o = SimState.orders.find((x) => x.id === next);
      c.targetOrderId = o.id;
      c.state = o.picked ? 'to_dropoff' : 'to_pickup';
      c.goalNodeId = o.picked ? o.dropNode : o.pickupNode;
      buildCourierPlan(c, c.goalNodeId);
    } else {
      c.state = 'idle';
      c.goalNodeId = null;
      c.pathEdges = [];
    }
    AudioEngine.chime();
    return;
  }
  if (c.state === 'to_swap') {
    c.charging = true;
    c.state = 'charging';
    c.goalNodeId = null;
    c.pathEdges = [];
  }
}

function updateOrders(now) {
  for (const o of SimState.orders) {
    if (o.status === 'pending' || o.status === 'assigned') {
      if (now > o.deadline && o.status !== 'delivered') {
        if (o.status === 'pending') {
          o.status = 'cancelled';
          SimState.metrics.lateCount += 1;
        }
      }
    }
  }
}

function randomClosureEvent() {
  const open = SimState.graph.edges.filter((e) => !e.closed && e.main);
  if (open.length < 3) return;
  const reasons = ['积水断路', '施工围挡', '交通事故'];
  const e = pickRandom(open);
  setEdgeClosed(e.id, true, pickRandom(reasons));
}

function triggerStorm() {
  const open = SimState.graph.edges.filter((e) => !e.closed);
  const n = Math.min(4, Math.floor(open.length * 0.12));
  for (let i = 0; i < n; i++) {
    const e = pickRandom(open.filter((x) => !x.closed));
    if (e) setEdgeClosed(e.id, true, '暴雨积水');
  }
  for (let i = 0; i < 6; i++) {
    const o = spawnOrder(SimState.graph, Math.random() > 0.4);
    if (o) SimState.orders.unshift(o);
  }
}

function tickSimulation(rawDt, nowReal) {
  if (SimState.paused || SimState.simSpeed === 0) return;
  const dt = rawDt * SimState.simSpeed;
  SimState.simTimeMs += dt * 1000;

  for (const e of SimState.graph.edges) {
    e.congestion += (Math.random() - 0.5) * 0.02 * dt;
    e.congestion = Math.max(0.05, Math.min(0.95, e.congestion));
  }

  if (nowReal - SimState.lastSpawn > RND.SPAWN_INTERVAL_MS / SimState.simSpeed) {
    SimState.lastSpawn = nowReal;
    const o = spawnOrder(SimState.graph, Math.random() > 0.82);
    if (o) SimState.orders.push(o);
  }

  if (
    !SimState.harnessMode &&
    nowReal - SimState.lastRandomClosure > RND.CLOSURE_RANDOM_INTERVAL_MS / SimState.simSpeed
  ) {
    SimState.lastRandomClosure = nowReal;
    if (Math.random() > 0.35) randomClosureEvent();
  }

  autoDispatchTick();
  for (const c of SimState.couriers) advanceCourier(c, dt);
  updateOrders(nowReal);

  if (SimState.orders.length > 48) SimState.orders = SimState.orders.slice(-48);
}

function getCourierPixel(c) {
  if (c.edgeId) {
    const ep = edgeEndpoints(SimState.graph, c.edgeId);
    if (!ep) return { x: 0, y: 0 };
    const t = Math.max(0, Math.min(1, c.edgeT));
    return {
      x: ep.a.x + (ep.b.x - ep.a.x) * t,
      y: ep.a.y + (ep.b.y - ep.a.y) * t,
    };
  }
  const n = SimState.graph.nodeById[c.nodeId];
  return n ? { x: n.x, y: n.y } : { x: 0, y: 0 };
}

function getPublicState() {
  const onTimeRate =
    SimState.metrics.delivered === 0
      ? 1
      : SimState.metrics.onTime / SimState.metrics.delivered;
  return {
    phase: RND.phase,
    ready: true,
    simSpeed: SimState.simSpeed,
    paused: SimState.paused,
    autoDispatch: SimState.autoDispatch,
    graph: {
      nodeCount: SimState.graph.nodes.length,
      edgeCount: SimState.graph.edges.length,
      closedEdges: SimState.metrics.closedEdges,
    },
    metrics: {
      ...SimState.metrics,
      onTimeRate,
      activeOrders: SimState.orders.filter((o) => o.status === 'assigned' || o.status === 'pending').length,
    },
    couriers: SimState.couriers.map((c) => ({
      id: c.id,
      state: c.state,
      battery: c.battery,
      load: [...c.load],
      stranded: c.stranded,
      replans: c.replans,
      pathLen: c.pathEdges.length,
    })),
    orders: SimState.orders.slice(0, 12).map((o) => ({
      id: o.id,
      status: o.status,
      tags: o.tags,
      urgent: o.slaSec <= RND.URGENT_SLA_SEC,
    })),
    islandCount: SimState.islandNodes.size,
    selectedCourierId: SimState.selectedCourierId,
    fps: window.__RND__?.fps ?? 0,
  };
}