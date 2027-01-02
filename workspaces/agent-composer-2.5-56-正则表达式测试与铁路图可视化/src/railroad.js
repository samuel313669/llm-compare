/**
 * AST → railroad diagram layout metrics + SVG string.
 */

const NODE_H = 36;
const NODE_PAD_X = 14;
const LANE_GAP = 48;
const RAIL_RADIUS = 8;
const LOOP_MARGIN = 28;

export function layoutRailroad(ast) {
  return measureNode(ast, { id: 0 });
}

function nextId(ctx) {
  ctx.id += 1;
  return String(ctx.id);
}

function measureNode(node, ctx) {
  const id = nextId(ctx);
  const base = { id, ast: node, children: [] };

  switch (node.type) {
    case 'Literal':
      return term(base, `"${escapeLabel(node.value)}"`, node);
    case 'Dot':
      return term(base, '任意字符 .', node);
    case 'Anchor':
      return term(base, node.value === '^' ? '行首 ^' : '行尾 $', node);
    case 'Escape':
      return term(base, shorthandLabel(node.value), node);
    case 'CharClass':
      return term(base, charClassLabel(node), node);
    case 'Empty':
      return { ...base, w: 20, h: NODE_H, kind: 'empty' };
    case 'Sequence': {
      let x = 0;
      const kids = node.items.map((it) => {
        const m = measureNode(it, ctx);
        m.x = x;
        x += m.w + 12;
        return m;
      });
      return { ...base, kind: 'seq', children: kids, w: Math.max(x - 12, 20), h: NODE_H };
    }
    case 'Alternation': {
      const branches = node.branches.map((b) => measureNode(b, ctx));
      const maxW = Math.max(...branches.map((b) => b.w), 40);
      let y = 0;
      const positioned = branches.map((b) => {
        const lane = { ...b, x: (maxW - b.w) / 2, y };
        y += b.h + LANE_GAP;
        return lane;
      });
      const totalH = y - LANE_GAP || NODE_H;
      return {
        ...base,
        kind: 'alt',
        children: positioned,
        w: maxW + 40,
        h: totalH,
      };
    }
    case 'Quantifier': {
      const inner = measureNode(node.child, ctx);
      const loopW = inner.w + LOOP_MARGIN * 2;
      const loopH = inner.h + LOOP_MARGIN * 2;
      const boxW = Math.max(inner.w, loopW) + 24;
      const boxH = inner.h + loopH + 16;
      return {
        ...base,
        kind: 'quant',
        quant: { min: node.min, max: node.max, greedy: node.greedy },
        child: inner,
        w: boxW,
        h: boxH,
      };
    }
    case 'Group':
      return groupBox(base, node, measureNode(node.child, ctx), ctx, true);
    case 'NonCaptureGroup':
      return groupBox(base, node, measureNode(node.child, ctx), ctx, false);
    default:
      return term(base, node.type || '?', node);
  }
}

function groupBox(base, node, inner, ctx, capture) {
  const label = capture
    ? node.name
      ? `Group <${node.name}>`
      : `Group #${node.index}`
    : '非捕获组';
  return {
    ...base,
    kind: 'group',
    capture,
    label,
    child: inner,
    w: inner.w + 32,
    h: inner.h + 28,
  };
}

function term(base, label, ast) {
  const w = estimateTextWidth(label) + NODE_PAD_X * 2;
  return { ...base, kind: 'term', label, w: Math.max(w, 48), h: NODE_H, ast };
}

function estimateTextWidth(text) {
  return text.length * 7.2;
}

function escapeLabel(s) {
  if (s === '\n') return '\\n';
  if (s === '\t') return '\\t';
  return s;
}

function shorthandLabel(v) {
  const map = {
    '\\d': '数字 \\d',
    '\\D': '非数字 \\D',
    '\\w': '单词 \\w',
    '\\W': '非单词 \\W',
    '\\s': '空白 \\s',
    '\\S': '非空白 \\S',
    '\\b': '词界 \\b',
    '\\B': '非词界 \\B',
  };
  return map[v] || v;
}

function charClassLabel(node) {
  const src = node.ranges
    .map((r) => {
      if (r.kind === 'range') return `${r.from}-${r.to}`;
      if (r.kind === 'char') return r.value;
      return `\\${r.value}`;
    })
    .join('');
  return node.negated ? `[^${src}]` : `[${src}]`;
}

export function renderRailroadSVG(layout, opts = {}) {
  const pad = 24;
  const w = layout.w + pad * 2;
  const h = layout.h + pad * 2;
  const parts = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" class="rr-svg">`
  );
  parts.push(
    '<defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6 Z" fill="#7dd3fc"/></marker></defs>'
  );
  parts.push(
    `<rect width="100%" height="100%" fill="${opts.bg || '#0f1419'}"/>`
  );
  drawNode(layout, pad, pad, parts);
  parts.push('</svg>');
  return parts.join('\n');
}

function drawNode(node, ox, oy, parts) {
  switch (node.kind) {
    case 'term':
      drawTerm(node, ox, oy, parts);
      break;
    case 'seq':
      node.children.forEach((c) => drawNode(c, ox + (c.x || 0), oy, parts));
      connectSeq(node.children, ox, oy, parts);
      break;
    case 'alt':
      drawAlt(node, ox, oy, parts);
      break;
    case 'quant':
      drawQuant(node, ox, oy, parts);
      break;
    case 'group':
      drawGroup(node, ox, oy, parts);
      break;
    case 'empty':
      break;
    default:
      drawTerm(node, ox, oy, parts);
  }
}

function drawTerm(node, x, y, parts) {
  const rx = 6;
  const w = node.w;
  const h = node.h;
  parts.push(
    `<g class="rr-node" data-id="${node.id}" data-start="${node.ast?.start ?? ''}" data-end="${node.ast?.end ?? ''}">`
  );
  parts.push(
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="#1c2430" stroke="#4a9eff" stroke-width="1.5"/>`
  );
  parts.push(
    `<text x="${x + w / 2}" y="${y + h / 2 + 5}" text-anchor="middle" fill="#e8eef4" font-size="13" font-family="Segoe UI, system-ui, sans-serif">${escapeXml(
      node.label
    )}</text>`
  );
  parts.push('</g>');
  node._bx = { x, y, w, h };
}

function connectSeq(children, ox, oy, parts) {
  for (let i = 0; i < children.length - 1; i++) {
    const a = children[i]._bx;
    const b = children[i + 1]._bx;
    if (!a || !b) continue;
    const x1 = a.x + a.w;
    const y1 = a.y + a.h / 2;
    const x2 = b.x + ox;
    const y2 = b.y + b.h / 2;
    parts.push(
      `<path d="M ${x1} ${y1} L ${x2} ${y2}" stroke="#5c6b7a" stroke-width="2" fill="none"/>`
    );
  }
}

function drawAlt(node, ox, oy, parts) {
  const forkX = ox;
  const mergeX = ox + node.w - 20;
  const midY = oy + node.h / 2;
  node.children.forEach((branch) => {
    const by = oy + (branch.y || 0);
    drawNode(branch, ox + 20 + (branch.x || 0), by, parts);
    const bx = branch._bx || { x: ox + 20, y: by, w: branch.w, h: branch.h };
    const cy = bx.y + bx.h / 2;
    parts.push(
      `<path d="M ${forkX} ${midY} Q ${forkX + 12} ${midY} ${forkX + 20} ${cy}" stroke="#5c6b7a" stroke-width="2" fill="none"/>`
    );
    parts.push(
      `<path d="M ${bx.x + bx.w} ${cy} L ${mergeX} ${midY}" stroke="#5c6b7a" stroke-width="2" fill="none"/>`
    );
  });
  parts.push(
    `<circle cx="${forkX}" cy="${midY}" r="4" fill="#4a9eff"/>`
  );
  parts.push(
    `<circle cx="${mergeX}" cy="${midY}" r="4" fill="#4a9eff"/>`
  );
}

function drawQuant(node, ox, oy, parts) {
  const inner = node.child;
  const ix = ox + (node.w - inner.w) / 2;
  const iy = oy + LOOP_MARGIN + 8;
  drawNode(inner, ix, iy, parts);
  const box = inner._bx;
  if (!box) return;
  const label = quantLabel(node.quant);
  parts.push(
    `<text x="${ox + 4}" y="${oy + 14}" fill="#94a3b8" font-size="11" font-family="Segoe UI">${escapeXml(
      label
    )}</text>`
  );
  const loopY = box.y - 12;
  const loopX1 = box.x;
  const loopX2 = box.x + box.w;
  parts.push(
    `<path d="M ${loopX1} ${box.y} L ${loopX1} ${loopY} L ${loopX2} ${loopY} L ${loopX2} ${box.y}" stroke="#7dd3fc" stroke-width="1.5" fill="none" marker-end="url(#arrow)"/>`
  );
  if (node.quant.min === 0) {
    const skipY = oy + 8;
    parts.push(
      `<path d="M ${ox} ${skipY} L ${ox + node.w} ${skipY}" stroke="#64748b" stroke-width="1.5" stroke-dasharray="4 3" fill="none"/>`
    );
  }
}

function drawGroup(node, ox, oy, parts) {
  const inner = node.child;
  const ix = ox + 16;
  const iy = oy + 18;
  const w = node.w;
  const h = node.h;
  parts.push(
    `<g class="rr-group" data-id="${node.id}" data-start="${node.ast?.start ?? ''}" data-end="${node.ast?.end ?? ''}">`
  );
  parts.push(
    `<rect x="${ox}" y="${oy}" width="${w}" height="${h}" rx="${RAIL_RADIUS}" fill="none" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="6 4"/>`
  );
  parts.push(
    `<text x="${ox + 8}" y="${oy + 12}" fill="#fbbf24" font-size="11" font-family="Segoe UI">${escapeXml(
      node.label
    )}</text>`
  );
  drawNode(inner, ix, iy, parts);
  parts.push('</g>');
}

function quantLabel(q) {
  if (q.min === 0 && q.max === null) return q.greedy ? '*' : '*?';
  if (q.min === 1 && q.max === null) return q.greedy ? '+' : '+?';
  if (q.min === 0 && q.max === 1) return q.greedy ? '?' : '??';
  if (q.max === null) return `{${q.min},}${q.greedy ? '' : '?'}`;
  if (q.min === q.max) return `{${q.min}}${q.greedy ? '' : '?'}`;
  return `{${q.min},${q.max}}${q.greedy ? '' : '?'}`;
}

function escapeXml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}