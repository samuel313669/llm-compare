/**
 * Assign swim-lane coordinates for Git DAG visualization.
 */

const LANE_W = 48;
const ROW_H = 56;
const PAD_X = 64;
const PAD_Y = 48;

export function collectVisibleCommits(state) {
  const visible = new Set();
  for (const [h, c] of state.commits) {
    if (!c.ghost) visible.add(h);
    else visible.add(h);
  }
  for (const h of state.commits.keys()) {
    const c = state.commits.get(h);
    if (c.ghost) visible.add(h);
    else visible.add(h);
  }
  return visible;
}

export function buildLayout(state) {
  const commits = state.commits;
  const visible = [...commits.keys()];

  const children = new Map();
  for (const h of visible) {
    const c = commits.get(h);
    for (const p of c.parents) {
      if (!commits.has(p)) continue;
      if (!children.has(p)) children.set(p, []);
      children.get(p).push(h);
    }
  }

  const roots = visible.filter((h) => {
    const c = commits.get(h);
    return !c.parents.length || !c.parents.some((p) => commits.has(p));
  });

  const column = new Map();
  const queue = roots.map((h) => ({ h, col: 0 }));
  const best = new Map();
  for (const r of roots) best.set(r, 0);

  while (queue.length) {
    const { h, col } = queue.shift();
    const prev = column.get(h);
    if (prev !== undefined && prev >= col) continue;
    column.set(h, col);
    const kids = children.get(h) || [];
    for (const k of kids) {
      const nc = col + 1;
      const b = best.get(k);
      if (b === undefined || nc > b) {
        best.set(k, nc);
        queue.push({ h: k, col: nc });
      }
    }
  }

  for (const h of visible) {
    if (!column.has(h)) column.set(h, 0);
  }

  const maxCol = Math.max(...column.values(), 0);
  const lanes = assignLanes(state, visible, column, children);

  const nodes = visible.map((hash) => {
    const c = commits.get(hash);
    const col = column.get(hash) ?? 0;
    const lane = lanes.get(hash) ?? 0;
    return {
      hash,
      x: PAD_X + col * LANE_W,
      y: PAD_Y + lane * ROW_H,
      column: col,
      lane,
      ghost: !!c.ghost,
      message: c.message,
      parents: [...c.parents],
    };
  });

  const nodeSet = new Set(visible);
  const edges = [];
  for (const hash of visible) {
    const c = commits.get(hash);
    for (let i = 0; i < c.parents.length; i++) {
      const p = c.parents[i];
      if (!nodeSet.has(p)) continue;
      edges.push({
        from: p,
        to: hash,
        parentIndex: i,
        merge: c.parents.length > 1 && i === 1,
      });
    }
  }

  const laneCount = Math.max(...nodes.map((n) => n.lane), 0) + 1;
  const width = PAD_X * 2 + (maxCol + 1) * LANE_W;
  const height = PAD_Y * 2 + laneCount * ROW_H;

  const branchLabels = labelBranches(state, nodes);

  return {
    nodes,
    edges,
    width,
    height,
    branchLabels,
    headCommit: getHeadCommitFromState(state),
    headMode: state.head,
  };
}

function getHeadCommitFromState(state) {
  if (state.head.mode === "attached") {
    return state.branches.get(state.head.branch);
  }
  return state.head.commit;
}

function assignLanes(state, visible, column, children) {
  const lanes = new Map();
  const laneByColumn = new Map();
  const sorted = [...visible].sort((a, b) => (column.get(a) - column.get(b)) || a.localeCompare(b));

  for (const h of sorted) {
    const c = state.commits.get(h);
    const col = column.get(h);
    let lane;

    const parentLanes = c.parents.filter((p) => visible.includes(p)).map((p) => lanes.get(p));
    if (parentLanes.length === 1 && parentLanes[0] !== undefined) {
      lane = parentLanes[0];
    } else if (parentLanes.length > 1) {
      lane = Math.min(...parentLanes);
    } else {
      lane = freeLane(laneByColumn, col);
    }

    const occupied = laneByColumn.get(col) || new Set();
    if (occupied.has(lane)) {
      lane = freeLane(laneByColumn, col);
    }
    lanes.set(h, lane);
    if (!laneByColumn.has(col)) laneByColumn.set(col, new Set());
    laneByColumn.get(col).add(lane);

    const kids = (children.get(h) || []).filter((k) => visible.includes(k));
    if (kids.length > 1) {
      let off = 0;
      for (const k of kids.sort()) {
        if (lanes.has(k)) continue;
        const kidParents = state.commits.get(k).parents.filter((p) => visible.includes(p));
        if (kidParents.length === 1 && kidParents[0] === h) {
          const targetLane = lane + off;
          lanes.set(k, targetLane);
          const kCol = column.get(k);
          if (!laneByColumn.has(kCol)) laneByColumn.set(kCol, new Set());
          laneByColumn.get(kCol).add(targetLane);
          off++;
        }
      }
    }
  }

  return lanes;
}

function freeLane(laneByColumn, col) {
  const occupied = laneByColumn.get(col) || new Set();
  let l = 0;
  while (occupied.has(l)) l++;
  return l;
}

function labelBranches(state, nodes) {
  const pos = new Map(nodes.map((n) => [n.hash, n]));
  const labels = [];
  for (const [name, hash] of state.branches) {
    const n = pos.get(hash);
    if (n) labels.push({ name, hash, x: n.x, y: n.y, type: "branch" });
  }
  for (const [name, hash] of state.tags) {
    const n = pos.get(hash);
    if (n) labels.push({ name, hash, x: n.x, y: n.y, type: "tag" });
  }
  if (state.head.mode === "attached") {
    const hash = state.branches.get(state.head.branch);
    const n = pos.get(hash);
    if (n) labels.push({ name: `HEAD → ${state.head.branch}`, hash, x: n.x, y: n.y, type: "head" });
  } else {
    const n = pos.get(state.head.commit);
    if (n) labels.push({ name: "HEAD*", hash: state.head.commit, x: n.x, y: n.y, type: "head-detached" });
  }
  return labels;
}

export function bezierPath(x1, y1, x2, y2) {
  const dx = Math.max(24, Math.abs(x2 - x1) * 0.5);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

export { LANE_W, ROW_H, PAD_X, PAD_Y };