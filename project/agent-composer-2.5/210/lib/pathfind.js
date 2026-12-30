function edgeWeight(graph, edge, congestionMul = 1) {
  const cong = 1 + edge.congestion * 2 * congestionMul;
  return (edge.length / edge.speed) * cong;
}

function heuristic(graph, aId, bId) {
  const a = graph.nodeById[aId];
  const b = graph.nodeById[bId];
  return Math.hypot(a.x - b.x, a.y - b.y) / 1.2;
}

function reconstruct(came, endId) {
  const path = [endId];
  let cur = endId;
  while (came.has(cur)) {
    cur = came.get(cur).nodeId;
    path.push(cur);
  }
  path.reverse();
  return path;
}

function dijkstra(graph, startId, goalId) {
  if (startId === goalId) return { path: [startId], cost: 0 };
  const distMap = new Map([[startId, 0]]);
  const came = new Map();
  const open = [startId];
  const seen = new Set();

  while (open.length) {
    open.sort((a, b) => (distMap.get(a) ?? Infinity) - (distMap.get(b) ?? Infinity));
    const u = open.shift();
    if (seen.has(u)) continue;
    seen.add(u);
    if (u === goalId) return { path: reconstruct(came, goalId), cost: distMap.get(goalId) };

    for (const { edge, nodeId: v } of neighbors(graph, u, true)) {
      const alt = (distMap.get(u) ?? Infinity) + edgeWeight(graph, edge);
      if (alt < (distMap.get(v) ?? Infinity)) {
        distMap.set(v, alt);
        came.set(v, { nodeId: u, edgeId: edge.id });
        open.push(v);
      }
    }
  }
  return { path: null, cost: Infinity };
}

function aStar(graph, startId, goalId) {
  if (startId === goalId) return { path: [startId], cost: 0 };
  const g = new Map([[startId, 0]]);
  const f = new Map([[startId, heuristic(graph, startId, goalId)]]);
  const came = new Map();
  const open = new Set([startId]);
  const closed = new Set();

  while (open.size) {
    let u = null;
    let bestF = Infinity;
    for (const id of open) {
      const fv = f.get(id) ?? Infinity;
      if (fv < bestF) {
        bestF = fv;
        u = id;
      }
    }
    if (u === goalId) return { path: reconstruct(came, goalId), cost: g.get(goalId) };

    open.delete(u);
    closed.add(u);

    for (const { edge, nodeId: v } of neighbors(graph, u, true)) {
      if (closed.has(v)) continue;
      const tentative = (g.get(u) ?? Infinity) + edgeWeight(graph, edge);
      if (tentative < (g.get(v) ?? Infinity)) {
        came.set(v, { nodeId: u, edgeId: edge.id });
        g.set(v, tentative);
        f.set(v, tentative + heuristic(graph, v, goalId));
        open.add(v);
      }
    }
  }
  return { path: null, cost: Infinity };
}

function findPath(graph, startId, goalId, algo = 'astar') {
  return algo === 'dijkstra' ? dijkstra(graph, startId, goalId) : aStar(graph, startId, goalId);
}

function pathToEdges(graph, nodePath) {
  const edges = [];
  for (let i = 0; i < nodePath.length - 1; i++) {
    const a = nodePath[i];
    const b = nodePath[i + 1];
    const e = graph.edges.find(
      (ed) => !ed.closed && ((ed.a === a && ed.b === b) || (ed.b === a && ed.a === b))
    );
    if (e) edges.push(e.id);
  }
  return edges;
}

function isReachable(graph, startId, goalId) {
  const r = aStar(graph, startId, goalId);
  return !!r.path;
}

function floodFrom(graph, startId, respectClosed = true) {
  const vis = new Set([startId]);
  const q = [startId];
  while (q.length) {
    const u = q.shift();
    for (const { nodeId: v } of neighbors(graph, u, respectClosed)) {
      if (!vis.has(v)) {
        vis.add(v);
        q.push(v);
      }
    }
  }
  return vis;
}