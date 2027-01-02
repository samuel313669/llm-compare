import { pathToRoot } from './beam-search.mjs';

function bezier(x1, y1, x2, y2) {
  const mx = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
}

export function layoutBeamTree(tree, width = 1200, height = 640) {
  const depth = tree.layers.length;
  const colW = Math.max(150, (width - 80) / Math.max(depth, 1));
  const positions = new Map();

  tree.layers.forEach((aliveIds, d) => {
    const prunedIds = tree.prunedLayers[d] || [];
    const ids = [...aliveIds, ...prunedIds];
    const rowH = Math.max(36, (height - 48) / Math.max(ids.length, 1));
    ids.forEach((id, i) => {
      positions.set(id, {
        x: 50 + d * colW,
        y: 28 + i * rowH + rowH / 2,
        alive: tree.nodes.get(id)?.alive,
      });
    });
  });
  return { positions, colW, width, height };
}

export function renderBeamSvg(svg, tree, view = { x: 0, y: 0, zoom: 1 }) {
  const width = 1200;
  const height = 640;
  const { positions } = layoutBeamTree(tree, width, height);
  const winnerPath = new Set(pathToRoot(tree, tree.winnerId).map((n) => n.id));
  const selectedPath = new Set(pathToRoot(tree, tree.selectedId).map((n) => n.id));

  const edges = [];
  const nodes = [];

  for (const node of tree.nodes.values()) {
    if (!node.parentId) continue;
    const a = positions.get(node.parentId);
    const b = positions.get(node.id);
    if (!a || !b) continue;
    const onWinner = winnerPath.has(node.id) && winnerPath.has(node.parentId);
    const onSelected = selectedPath.has(node.id) && selectedPath.has(node.parentId);
    const cls = node.pruned ? 'edge-pruned' : onWinner ? 'edge-win' : onSelected ? 'edge-sel' : 'edge-live';
    edges.push(
      `<path class="${cls}" d="${bezier(a.x + 58, a.y, b.x - 58, b.y)}" fill="none" />`,
    );
  }

  for (const node of tree.nodes.values()) {
    const p = positions.get(node.id);
    if (!p) continue;
    const selected = node.id === tree.selectedId;
    const winner = node.id === tree.winnerId;
    const cls = [
      'beam-node',
      node.pruned ? 'pruned' : 'alive',
      selected ? 'selected' : '',
      winner ? 'winner' : '',
    ].join(' ');
    const token = node.depth === 0 ? '⟨prompt⟩' : node.stepToken;
    const line2 = node.depth === 0
      ? 'start'
      : `p=${(node.stepProb * 100).toFixed(1)}%  log=${node.logProb.toFixed(2)}`;
    const line3 = node.depth === 0 ? '' : `score=${node.score.toFixed(2)}`;
    nodes.push(`
      <g class="${cls}" data-node-id="${node.id}" transform="translate(${p.x}, ${p.y})">
        <rect x="-58" y="-24" width="116" height="48" rx="8"></rect>
        <text class="tok" y="-6">${escapeXml(token)}</text>
        <text class="meta" y="10">${escapeXml(line2)}</text>
        ${line3 ? `<text class="meta2" y="22">${escapeXml(line3)}</text>` : ''}
      </g>`);
  }

  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.innerHTML = `
    <style>
      .edge-live { stroke: #3ad4c5; stroke-width: 1.8; opacity: 0.9; }
      .edge-win { stroke: #e8b84a; stroke-width: 2.6; }
      .edge-sel { stroke: #9b8cff; stroke-width: 2.2; }
      .edge-pruned { stroke: #6e7c92; stroke-width: 1.1; stroke-dasharray: 4 4; opacity: 0.35; }
      .beam-node rect { fill: #172131; stroke: #2a3a50; }
      .beam-node.alive rect { stroke: #3ad4c5; }
      .beam-node.pruned rect { stroke: #4a5870; opacity: 0.55; }
      .beam-node.winner rect { stroke: #e8b84a; fill: #2a2416; }
      .beam-node.selected rect { stroke: #9b8cff; }
      .beam-node text { text-anchor: middle; font-family: "Segoe UI","Microsoft YaHei",sans-serif; }
      .beam-node .tok { fill: #e7eef8; font-size: 12px; }
      .beam-node.pruned .tok { fill: #8ea0b8; }
      .beam-node .meta, .beam-node .meta2 { fill: #8ea0b8; font-size: 9px; font-family: Consolas, monospace; }
      .beam-node { cursor: pointer; }
    </style>
    <g transform="translate(${view.x}, ${view.y}) scale(${view.zoom})">
      ${edges.join('')}
      ${nodes.join('')}
    </g>
  `;
}

function escapeXml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
