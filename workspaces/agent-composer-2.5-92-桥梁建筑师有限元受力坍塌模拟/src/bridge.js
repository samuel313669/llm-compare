import { MATERIALS } from './materials.js';

export function memberLength(n1, n2) {
  return Math.hypot(n2.x - n1.x, n2.y - n1.y);
}

export function getMemberCost(lengthM, matId) {
  const mat = MATERIALS[matId];
  if (!mat) return 0;
  return Math.ceil(mat.costPerMeter * lengthM);
}

export function demoMembersToBlueprint(demo) {
  const nodes = demo.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y }));
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const members = demo.members.map(([a, b, mat]) => ({ a, b, mat }));
  return { nodes, members, nodeById };
}

export function computeTotalCost(level, nodes, members) {
  const all = new Map(level.anchors.map((a) => [a.id, a]));
  for (const n of nodes) all.set(n.id, n);
  let total = 0;
  for (const m of members) {
    const n1 = all.get(m.a);
    const n2 = all.get(m.b);
    if (!n1 || !n2) continue;
    total += getMemberCost(memberLength(n1, n2), m.mat);
  }
  return total;
}

export function maxFreeNodeDisplacement(world) {
  let max = 0;
  for (const n of world.nodes) {
    if (n.fixed) continue;
    const d = Math.hypot(n.x - n.prevX, n.y - n.prevY);
    if (d > max) max = d;
  }
  return max;
}