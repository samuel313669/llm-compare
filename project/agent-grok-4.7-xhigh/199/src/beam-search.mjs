import { decodePipeline, greedyPick, lengthNormalizedScore } from './decode-math.mjs';
import { getStepCandidates, maxGenerationSteps } from './presets.mjs';

let _nid = 0;
function newId() {
  _nid += 1;
  return `n${_nid}`;
}

export function resetBeamIds() {
  _nid = 0;
}

function scoreNode(logProb, length, alpha) {
  return lengthNormalizedScore(logProb, length, alpha);
}

function expandLayer(preset, nodes, parentIds, beamWidth, lengthPenalty, depth) {
  const expansions = [];
  const branchCap = Math.max(beamWidth * 3, 8);

  for (const pid of parentIds) {
    const parent = nodes.get(pid);
    if (!parent || !parent.alive) continue;
    const cands = getStepCandidates(preset, parent.tokens);
    const pipe = decodePipeline(cands, {
      temperature: 1,
      topK: Math.max(beamWidth * 4, 12),
      topP: 1,
      repetitionPenalty: 1.05,
      historyTokens: parent.tokens,
    });
    const ranked = cands
      .map((c, i) => ({
        token: c.token,
        prob: pipe.finalProbs[i],
        logP: Math.log(Math.max(pipe.finalProbs[i], 1e-12)),
        idx: i,
      }))
      .sort((a, b) => b.prob - a.prob);

    ranked.slice(0, branchCap).forEach((row, rank) => {
      const logProb = parent.logProb + row.logP;
      const len = parent.tokens.length + 1;
      expansions.push({
        parent,
        token: row.token,
        stepProb: row.prob,
        logProb,
        score: scoreNode(logProb, len, lengthPenalty),
        rankDetails: ranked.slice(0, 8),
        rank,
      });
    });
  }

  expansions.sort((a, b) => b.score - a.score || b.logProb - a.logProb);
  const kept = expansions.slice(0, beamWidth);
  const keptKeys = new Set(kept.map((e) => `${e.parent.id}|${e.token}`));
  const nextLayer = [];
  const pruned = [];

  for (const e of kept) {
    const node = {
      id: newId(),
      parentId: e.parent.id,
      stepToken: e.token,
      tokens: [...e.parent.tokens, e.token],
      logProb: e.logProb,
      stepProb: e.stepProb,
      length: e.parent.tokens.length + 1,
      alive: true,
      pruned: false,
      depth,
      rankDetails: e.rankDetails,
      score: e.score,
    };
    nodes.set(node.id, node);
    nextLayer.push(node.id);
  }

  const prunedCap = Math.max(beamWidth * 3, 6);
  let prunedShown = 0;
  for (const e of expansions) {
    const key = `${e.parent.id}|${e.token}`;
    if (keptKeys.has(key)) continue;
    if (prunedShown >= prunedCap) break;
    prunedShown += 1;
    const node = {
      id: newId(),
      parentId: e.parent.id,
      stepToken: e.token,
      tokens: [...e.parent.tokens, e.token],
      logProb: e.logProb,
      stepProb: e.stepProb,
      length: e.parent.tokens.length + 1,
      alive: false,
      pruned: true,
      depth,
      rankDetails: e.rankDetails,
      score: e.score,
    };
    nodes.set(node.id, node);
    pruned.push(node.id);
  }

  return { nextLayer, pruned };
}

export function createBeamTree(preset, beamWidth = 3, lengthPenalty = 0.6, initDepth = 2) {
  resetBeamIds();
  const root = {
    id: newId(),
    parentId: null,
    stepToken: preset.prompt,
    tokens: [],
    logProb: 0,
    stepProb: 1,
    length: 0,
    alive: true,
    pruned: false,
    depth: 0,
    rankDetails: null,
    score: 0,
  };
  const nodes = new Map([[root.id, root]]);
  const layers = [[root.id]];
  const prunedLayers = [[]];
  let frontier = [root.id];
  const depthLimit = Math.min(initDepth, maxGenerationSteps(preset));

  for (let d = 0; d < depthLimit; d++) {
    const { nextLayer, pruned } = expandLayer(
      preset,
      nodes,
      frontier,
      beamWidth,
      lengthPenalty,
      d + 1,
    );
    layers.push(nextLayer);
    prunedLayers.push(pruned);
    frontier = nextLayer;
  }

  const tree = {
    preset,
    beamWidth,
    lengthPenalty,
    nodes,
    layers,
    prunedLayers,
    selectedId: frontier[0] || root.id,
  };
  tree.winnerId = bestAliveLeaf(tree)?.id || root.id;
  return tree;
}

export function expandBeamTree(tree) {
  const depth = tree.layers.length;
  if (depth - 1 >= maxGenerationSteps(tree.preset)) return tree;
  const parentIds = (tree.layers[depth - 1] || []).filter((id) => tree.nodes.get(id)?.alive);
  if (!parentIds.length) return tree;
  const { nextLayer, pruned } = expandLayer(
    tree.preset,
    tree.nodes,
    parentIds,
    tree.beamWidth,
    tree.lengthPenalty,
    depth,
  );
  if (!nextLayer.length) return tree;
  tree.layers.push(nextLayer);
  tree.prunedLayers.push(pruned);
  tree.winnerId = bestAliveLeaf(tree)?.id || tree.winnerId;
  return tree;
}

export function expandBeamToEnd(tree) {
  const guard = maxGenerationSteps(tree.preset) + 1;
  for (let i = 0; i < guard; i++) {
    const before = tree.layers.length;
    expandBeamTree(tree);
    if (tree.layers.length === before) break;
  }
  return tree;
}

export function rerankBeamTree(tree) {
  for (const node of tree.nodes.values()) {
    if (!node.tokens.length) {
      node.score = 0;
      continue;
    }
    node.score = scoreNode(node.logProb, node.tokens.length, tree.lengthPenalty);
  }
  tree.winnerId = bestAliveLeaf(tree)?.id || tree.winnerId;
  return tree;
}

export function bestAliveLeaf(tree) {
  const last = tree.layers[tree.layers.length - 1] || [];
  let best = null;
  for (const id of last) {
    const node = tree.nodes.get(id);
    if (!node || !node.alive) continue;
    if (!best || node.score > best.score) best = node;
  }
  return best;
}

export function pathToRoot(tree, nodeId) {
  const path = [];
  let cur = tree.nodes.get(nodeId);
  while (cur) {
    path.push(cur);
    cur = cur.parentId ? tree.nodes.get(cur.parentId) : null;
  }
  return path.reverse();
}

export function greedyRollout(preset, maxSteps = preset.steps.length) {
  const tokens = [];
  let logProb = 0;
  const picks = [];
  for (let i = 0; i < maxSteps; i++) {
    const cands = getStepCandidates(preset, tokens);
    const pipe = decodePipeline(cands, {
      temperature: 1,
      topK: 24,
      topP: 1,
      repetitionPenalty: 1,
      historyTokens: tokens,
    });
    const g = greedyPick(cands, pipe);
    logProb += g.logProb;
    tokens.push(g.token);
    picks.push(g);
  }
  return { tokens, logProb, picks };
}

export function greedyPathScore(preset, lengthPenalty, maxSteps = preset.steps.length) {
  const g = greedyRollout(preset, maxSteps);
  return lengthNormalizedScore(g.logProb, g.tokens.length, lengthPenalty);
}

export function compareBeamAndGreedy(tree) {
  const winner = tree.nodes.get(tree.winnerId) || bestAliveLeaf(tree);
  const depth = Math.max(1, (winner?.tokens.length || tree.layers.length - 1));
  const greedy = greedyRollout(tree.preset, depth);
  const greedyScore = lengthNormalizedScore(greedy.logProb, greedy.tokens.length, tree.lengthPenalty);
  return {
    winner,
    greedy,
    greedyScore,
    beamScore: winner ? winner.score : 0,
    delta: (winner ? winner.score : 0) - greedyScore,
  };
}
