function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function buildCityGraph() {
  const cols = 7;
  const rows = 5;
  const padX = 80;
  const padY = 70;
  const stepX = (RND.WORLD_W - padX * 2) / (cols - 1);
  const stepY = (RND.WORLD_H - padY * 2) / (rows - 1);
  const nodes = [];
  const nodeById = {};

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wobble = (r + c) % 2 === 0 ? 8 : -6;
      const id = `n_${r}_${c}`;
      const x = padX + c * stepX + (r % 2) * 12;
      const y = padY + r * stepY + wobble;
      const kinds = [];
      if (r === 2 && c === 3) kinds.push('hub');
      if (r === 3 && c >= 1 && c <= 4) kinds.push('food');
      if (r <= 1 && c <= 2) kinds.push('office');
      if (r <= 1 && c >= 4) kinds.push('residential');
      if ((r === 0 && c === 6) || (r === 4 && c === 0)) kinds.push('swap');
      if (r === 1 && c === 5) kinds.push('bridge');
      const n = { id, x, y, r, c, kinds, label: kinds[0] || '' };
      nodes.push(n);
      nodeById[id] = n;
    }
  }

  const edges = [];
  let edgeSeq = 0;
  const link = (a, b, opts = {}) => {
    const na = nodeById[a];
    const nb = nodeById[b];
    if (!na || !nb) return;
    const length = dist(na, nb);
    const isMain = opts.main ?? (na.c % 2 === 0);
    const speed = opts.speed ?? (isMain ? 1.25 : 0.85);
    const id = `e_${edgeSeq++}`;
    const bridge = opts.bridge || false;
    const alley = !isMain && !bridge;
    edges.push({
      id,
      a,
      b,
      length,
      speed,
      bridge,
      alley,
      main: isMain,
      closed: false,
      closureReason: '',
      congestion: 0.15 + Math.random() * 0.2,
    });
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const id = `n_${r}_${c}`;
      if (c < cols - 1) link(id, `n_${r}_${c + 1}`);
      if (r < rows - 1) link(id, `n_${r + 1}_${c}`);
    }
  }
  link('n_1_5', 'n_3_5', { bridge: true, main: true, speed: 1.1 });

  const edgeById = Object.fromEntries(edges.map((e) => [e.id, e]));

  const buildings = [];
  for (const n of nodes) {
    if (n.kinds.includes('food')) {
      buildings.push({ x: n.x - 22, y: n.y - 38, w: 44, h: 32, hue: 330, type: '餐饮街' });
    } else if (n.kinds.includes('office')) {
      buildings.push({ x: n.x - 28, y: n.y - 52, w: 56, h: 48, hue: 210, type: '写字楼' });
    } else if (n.kinds.includes('residential')) {
      buildings.push({ x: n.x - 24, y: n.y - 36, w: 48, h: 30, hue: 280, type: '小区' });
    } else if (n.kinds.includes('swap')) {
      buildings.push({ x: n.x - 20, y: n.y - 28, w: 40, h: 24, hue: 165, type: '换电驿站' });
    }
  }

  return { nodes, edges, nodeById, edgeById, buildings, cols, rows };
}

function neighbors(graph, nodeId, respectClosed = true) {
  const out = [];
  for (const e of graph.edges) {
    if (respectClosed && e.closed) continue;
    let next = null;
    if (e.a === nodeId) next = e.b;
    else if (e.b === nodeId) next = e.a;
    if (next) out.push({ edge: e, nodeId: next });
  }
  return out;
}

function edgeEndpoints(graph, edgeId) {
  const e = graph.edgeById[edgeId];
  if (!e) return null;
  return { a: graph.nodeById[e.a], b: graph.nodeById[e.b], edge: e };
}

function pickEdgeAt(graph, wx, wy, maxDist = 14) {
  let best = null;
  let bestD = maxDist;
  for (const e of graph.edges) {
    const na = graph.nodeById[e.a];
    const nb = graph.nodeById[e.b];
    const dx = nb.x - na.x;
    const dy = nb.y - na.y;
    const len2 = dx * dx + dy * dy;
    const t = Math.max(0, Math.min(1, ((wx - na.x) * dx + (wy - na.y) * dy) / (len2 || 1)));
    const px = na.x + t * dx;
    const py = na.y + t * dy;
    const d = Math.hypot(wx - px, wy - py);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}