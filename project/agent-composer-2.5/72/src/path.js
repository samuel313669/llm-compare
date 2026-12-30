/** Graph pathfinding with dynamic node isolation and edge degradation */

export function buildAdjacency(map, state) {
  const adj = new Map();
  for (const v of map.vertices) adj.set(v.id, []);
  const blockedNodes = state.blockedNodes ?? new Set();
  const lockedEdges = state.lockedEdges ?? new Set();
  const degradedEdges = state.degradedEdges ?? new Set();

  for (const e of map.edges) {
    if (lockedEdges.has(e.id)) continue;
    const va = map.vertices.find((x) => x.id === e.a);
    const vb = map.vertices.find((x) => x.id === e.b);
    if (!va || !vb) continue;
    if (va.kind === "obstacle" || vb.kind === "obstacle") continue;
    const nodeBlocked = (id) => {
      const v = map.vertices.find((x) => x.id === id);
      if (!v) return true;
      if (v.kind === "obstacle") return true;
      if (v.kind === "node" && blockedNodes.has(id)) return true;
      return false;
    };
    if (nodeBlocked(e.a) || nodeBlocked(e.b)) continue;
    const base = 1;
    const oldMul = e.old || degradedEdges.has(e.id) ? 1.55 : 1;
    const w = base * oldMul;
    adj.get(e.a).push({ to: e.b, edge: e, w });
    adj.get(e.b).push({ to: e.a, edge: e, w });
  }
  return adj;
}

export function dijkstra(adj, start, goals) {
  const goalSet = new Set(goals);
  const dist = new Map();
  const prev = new Map();
  const pq = [{ id: start, d: 0 }];
  dist.set(start, 0);
  while (pq.length) {
    pq.sort((a, b) => a.d - b.d);
    const { id, d } = pq.shift();
    if (d > (dist.get(id) ?? Infinity)) continue;
    if (goalSet.has(id)) {
      const path = [];
      let cur = id;
      while (cur) {
        path.unshift(cur);
        cur = prev.get(cur);
      }
      return { path, cost: d, goal: id };
    }
    for (const nb of adj.get(id) ?? []) {
      const nd = d + nb.w;
      if (nd < (dist.get(nb.to) ?? Infinity)) {
        dist.set(nb.to, nd);
        prev.set(nb.to, id);
        pq.push({ id: nb.to, d: nd });
      }
    }
  }
  return null;
}

export function computeRoutes(map, state) {
  const adj = buildAdjacency(map, state);
  const routes = {};
  for (const ent of map.entries) {
    const goals = map.exits.map((ex) => ex.vertex);
    const res = dijkstra(adj, ent.vertex, goals);
    routes[ent.key] = res?.path ?? [];
  }
  return routes;
}

export function pathToWorld(map, vertexPath) {
  return vertexPath.map((id) => {
    const v = map.vertices.find((x) => x.id === id);
    return v ? { x: v.x, z: v.z, id } : null;
  }).filter(Boolean);
}

export function wouldBlockEntry(map, state, nodeId) {
  const trial = {
    blockedNodes: new Set(state.blockedNodes),
    lockedEdges: new Set(state.lockedEdges),
    degradedEdges: new Set(state.degradedEdges),
  };
  trial.blockedNodes.add(nodeId);
  const routes = computeRoutes(map, trial);
  for (const ent of map.entries) {
    if (!routes[ent.key]?.length) return { blocked: true, entry: ent.key };
  }
  return { blocked: false };
}

export function enemySpeedOnEdge(edge, state) {
  let s = 1;
  if (edge?.old || state.degradedEdges?.has(edge?.id)) s *= 0.65;
  return s;
}