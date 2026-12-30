import { decodePipeline, greedyPick, lengthNormalizedScore } from './decode-math.mjs';
import { getStepCandidates } from './presets.mjs';

let _nid = 0;
function newId() {
  _nid += 1;
  return `n${_nid}`;
}

export function resetBeamIds() {
  _nid = 0;
}

/**
 * @param {import('./presets.mjs').PRESETS[0]} preset
 */
export function createBeamTree(preset, beamWidth = 3, lengthPenalty = 0.6, initDepth = 2) {
  resetBeamIds();
  const root = {
    id: newId(),
    parentId: null,
    token: preset.prompt,
    stepToken: '',
    tokens: [],
    logProb: 0,
    stepProb: 1,
    length: 0,
    alive: true,
    pruned: false,
    depth: 0,
    rankDetails: null,
  };
  const nodes = new Map([[root.id, root]]);
  const layers = [[root.id]];

  let frontier = [root.id];
  for (let d = 0; d < initDepth; d++) {
    const { nextLayer, pruned } = expandLayer(
      preset,
      nodes,
      frontier,
      beamWidth,
      lengthPenalty,
      d + 1,
    );
    layers.push(nextLayer);
    frontier = nextLayer;
    for (const p of pruned) nodes.get(p)?.pruned && (nodes.get(p).alive = false);
  }

  return { preset, beamWidth, lengthPenalty, nodes, layers, selectedId: frontier[0] };
}

export function expandLayer(preset, nodes, parentIds, beamWidth, lengthPenalty, depth) {
  const expansions = [];
  for (const pid of parentIds) {
    const parent = nodes.get(pid);
    if (!parent || !parent.alive) continue;
    const cands = getStepCandidates(preset, parent.tokens);
    const pipe = decodePipeline(cands, {
      temperature: 1,
      topK: Math.max(beamWidth * 3, 12),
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

    ranked.forEach((row, rank) => {
      const logProb = parent.logProb + row.logP;
      const len = parent.tokens.length + 1;
      const score = lengthNormalizedScore(logProb, len, lengthPenalty);
      expansions.push({
        parent,
        token: row.token,
        stepProb: row.prob,
        logProb,
        score,
        rankDetails: ranked.slice(0, 8),
        rank,
      });
    });
  }

  expansions.sort((a, b) => b.score - a.score);
  const kept = expansions.slice(0, beamWidth);
  const keptKeys = new Set(
    kept.map((e) => `${e.parent.id}|${e.token}`),
  );
  const pruned = [];

  const nextLayer = [];
  for (const e of kept) {
    const node = {
      id: newId(),
      parentId: e.parent.id,
      token: e.parent.token + e.token,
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

  for (const e of expansions) {
    const key = `${e.parent.id}|${e.token}`;
    if (keptKeys.has(key)) continue;
    const node = {
      id: newId(),
      parentId: e.parent.id,
      token: e.parent.token + e.token,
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

export function expandBeamTree(tree) {
  const depth = tree.layers.length;
  const parentIds = tree.layers[depth - 1] || [];
  if (!parentIds.length) return tree;
  const { nextLayer, pruned } = expandLayer(
    tree.preset,
    tree.nodes,
    parentIds.filter((id) => tree.nodes.get(id)?.alive),
    tree.beamWidth,
    tree.lengthPenalty,
    depth,
  );
  if (!nextLayer.length) return tree;
  tree.layers.push(nextLayer);
  return tree;
}

export function rerankBeamTree(tree) {
  for (const node of tree.nodes.values()) {
    if (!node.tokens.length) continue;
    node.score = lengthNormalizedScore(
      node.logProb,
      node.tokens.length,
      tree.lengthPenalty,
    );
  }
  return tree;
}

export function greedyPathScore(preset, lengthPenalty) {
  const tokens = [];
  let logProb = 0;
  for (let i = 0; i < 6; i++) {
    const cands = getStepCandidates(preset, tokens);
    const pipe = decodePipeline(cands, {
      temperature: 1,
      topK: 24,
      topP: 1,
      repetitionPenalty: 1,
      historyTokens: tokens,
    });
    const g = greedyPick(cands, pipe);
    logProb += Math.log(Math.max(g.prob, 1e-12));
    tokens.push(g.token);
  }
  return lengthNormalizedScore(logProb, tokens.length, lengthPenalty);
}