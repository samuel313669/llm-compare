export function renderBeamSvg(svg, tree, options = {}) {
  const ns = 'http://www.w3.org/2000/svg';
  while (svg.firstChild) svg.removeChild(svg.firstChild);

  const nodes = tree.nodes;
  const layers = tree.layers;
  const selectedId = options.selectedId || tree.selectedId;
  const viewW = 1200;
  const viewH = 600;
  svg.setAttribute('viewBox', `0 0 ${viewW} ${viewH}`);

  const g = document.createElementNS(ns, 'g');
  g.setAttribute(
    'transform',
    `translate(${options.panX || 0},${options.panY || 0}) scale(${options.zoom || 1})`,
  );
  svg.appendChild(g);

  const positions = new Map();
  const colW = viewW / Math.max(layers.length, 1);
  layers.forEach((layer, li) => {
    const n = layer.length;
    layer.forEach((id, j) => {
      const x = 80 + li * colW;
      const y = 60 + ((j + 1) / (n + 1)) * (viewH - 120);
      positions.set(id, { x, y });
    });
  });

  for (const node of nodes.values()) {
    if (!node.parentId) continue;
    const a = positions.get(node.parentId);
    const b = positions.get(node.id);
    if (!a || !b) continue;
    const path = document.createElementNS(ns, 'path');
    const mx = (a.x + b.x) / 2;
    path.setAttribute(
      'd',
      `M ${a.x} ${a.y} C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`,
    );
    path.setAttribute('fill', 'none');
    if (node.pruned) {
      path.setAttribute('stroke', 'rgba(120,130,150,0.35)');
      path.setAttribute('stroke-dasharray', '6 4');
      path.setAttribute('stroke-width', '1.2');
    } else {
      path.setAttribute('stroke', node.id === selectedId ? '#f0b429' : '#3dd6c6');
      path.setAttribute('stroke-width', node.id === selectedId ? '2.5' : '1.8');
    }
    g.appendChild(path);
  }

  for (const [id, pos] of positions) {
    const node = nodes.get(id);
    if (!node) continue;
    const circle = document.createElementNS(ns, 'circle');
    circle.setAttribute('cx', String(pos.x));
    circle.setAttribute('cy', String(pos.y));
    circle.setAttribute('r', id === selectedId ? '9' : '7');
    circle.setAttribute(
      'fill',
      node.pruned ? 'rgba(60,70,85,0.5)' : '#121820',
    );
    circle.setAttribute(
      'stroke',
      node.pruned ? 'rgba(100,110,125,0.6)' : '#3dd6c6',
    );
    circle.setAttribute('stroke-width', '1.5');
    circle.dataset.nodeId = id;
    g.appendChild(circle);

    const label = document.createElementNS(ns, 'text');
    label.setAttribute('x', String(pos.x + 12));
    label.setAttribute('y', String(pos.y + 4));
    label.setAttribute('fill', '#e6edf5');
    label.setAttribute('font-size', '11');
    const short =
      node.stepToken ||
      (node.token.length > 14 ? `${node.token.slice(0, 14)}…` : node.token);
    label.textContent = short;
    g.appendChild(label);

    if (node.tokens?.length) {
      const sub = document.createElementNS(ns, 'text');
      sub.setAttribute('x', String(pos.x + 12));
      sub.setAttribute('y', String(pos.y + 16));
      sub.setAttribute('fill', '#8b9cb3');
      sub.setAttribute('font-size', '9');
      sub.textContent = `p=${(node.stepProb * 100).toFixed(1)}% · Σlog=${node.logProb.toFixed(2)} · s=${(node.score ?? 0).toFixed(2)}`;
      g.appendChild(sub);
    }
  }
}