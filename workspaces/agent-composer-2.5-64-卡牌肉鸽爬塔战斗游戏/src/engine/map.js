import { createRng } from './rng.js';

/** Seven combat floors + boss row (layers 0–7). */
const FLOORS = 7;

const TYPE_POOL = {
  early: ['combat', 'combat', 'event', 'rest'],
  mid: ['combat', 'elite', 'event', 'rest', 'treasure'],
  late: ['combat', 'elite', 'elite', 'rest', 'treasure'],
};

export function generateMap(seed) {
  const rng = createRng(seed);
  const layers = [];
  for (let floor = 0; floor <= FLOORS; floor++) {
    const nodeCount = floor === 0 || floor === FLOORS ? 1 : 3;
    const nodes = [];
    for (let col = 0; col < nodeCount; col++) {
      let type = 'combat';
      if (floor === 0) type = 'start';
      else if (floor === FLOORS) type = 'boss';
      else {
        const pool = floor <= 2 ? TYPE_POOL.early : floor <= 5 ? TYPE_POOL.mid : TYPE_POOL.late;
        type = rng.pick(pool);
      }
      nodes.push({
        id: `f${floor}_c${col}`,
        floor,
        col,
        type,
        cleared: floor === 0,
      });
    }
    layers.push(nodes);
  }

  const edges = [];
  for (let floor = 0; floor < FLOORS; floor++) {
    const curr = layers[floor];
    const next = layers[floor + 1];
    if (curr.length === 1) {
      next.forEach((n) => edges.push([curr[0].id, n.id]));
    } else {
      curr.forEach((node, i) => {
        const targets = [next[i], next[i + 1]].filter(Boolean);
        if (targets.length === 0) targets.push(next[0]);
        targets.forEach((t) => edges.push([node.id, t.id]));
      });
    }
  }

  return { layers, edges, floors: FLOORS };
}

export function getNode(map, id) {
  for (const layer of map.layers) {
    const n = layer.find((x) => x.id === id);
    if (n) return n;
  }
  return null;
}

export function reachableNodes(map, currentId) {
  return map.edges.filter((e) => e[0] === currentId).map((e) => getNode(map, e[1]));
}

export function travelTo(run, nodeId) {
  const node = getNode(run.map, nodeId);
  if (!node) return { ok: false, reason: 'missing_node' };
  if (!node.cleared && run.currentNodeId) {
    const can = reachableNodes(run.map, run.currentNodeId);
    if (!can.some((n) => n.id === nodeId)) {
      return { ok: false, reason: 'not_reachable' };
    }
  }
  run.currentNodeId = nodeId;
  return { ok: true, node };
}