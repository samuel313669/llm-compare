const COL_W = 64;
const ROW_H = 48;
const MARGIN = { l: 56, t: 40, r: 24, b: 16 };

const GATE_COLORS = {
  H: '#3dd6f5', X: '#ff6b8a', Y: '#b07cff', Z: '#ffc14d',
  S: '#6ee7b7', T: '#f9a8d4', RX: '#67e8f9', RY: '#fda4af', RZ: '#fde047',
  CNOT: '#ff4fd8', CZ: '#c084fc', SWAP: '#38bdf8', TOFFOLI: '#fb923c', I: '#64748b',
};

export function circuitLayout(circuit) {
  const cols = Math.max(4, circuit.columns.length + 2);
  const rows = circuit.numQubits;
  return {
    width: MARGIN.l + MARGIN.r + cols * COL_W,
    height: MARGIN.t + MARGIN.b + rows * ROW_H,
    cols,
    rows,
  };
}

function colX(c) {
  return MARGIN.l + c * COL_W + COL_W / 2;
}
function rowY(r) {
  return MARGIN.t + r * ROW_H + ROW_H / 2;
}

export function hitTestGate(circuit, x, y) {
  const { cols } = circuitLayout(circuit);
  for (let c = 0; c < circuit.columns.length; c++) {
    for (let gi = 0; gi < circuit.columns[c].length; gi++) {
      const g = circuit.columns[c][gi];
      const qs = gateQubits(g);
      const minQ = Math.min(...qs);
      const maxQ = Math.max(...qs);
      const cx = colX(c);
      const cy = (rowY(minQ) + rowY(maxQ)) / 2;
      const w = COL_W - 8;
      const h = (maxQ - minQ + 1) * ROW_H - 8;
      if (Math.abs(x - cx) < w / 2 && Math.abs(y - cy) < Math.max(h / 2, ROW_H / 2 - 4)) {
        return { col: c, gateIndex: gi, gate: g };
      }
    }
  }
  return null;
}

export function hitTestColumn(circuit, x) {
  const { cols } = circuitLayout(circuit);
  for (let c = 0; c < cols; c++) {
    const cx = colX(c);
    if (Math.abs(x - cx) < COL_W / 2) return c;
  }
  return null;
}

function gateQubits(g) {
  const list = [];
  if (g.q != null) list.push(g.q);
  if (g.target != null) list.push(g.target);
  if (g.control != null) list.push(g.control);
  if (g.control2 != null) list.push(g.control2);
  if (g.q1 != null) list.push(g.q1);
  if (g.q2 != null) list.push(g.q2);
  return list.length ? list : [0];
}

export function drawCircuit(ctx, circuit, step, selected, dragPreview) {
  const lay = circuitLayout(circuit);
  const dpr = window.devicePixelRatio || 1;
  ctx.canvas.width = lay.width * dpr;
  ctx.canvas.height = lay.height * dpr;
  ctx.canvas.style.width = `${lay.width}px`;
  ctx.canvas.style.height = `${lay.height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, lay.width, lay.height);

  for (let q = 0; q < circuit.numQubits; q++) {
    const y = rowY(q);
    ctx.strokeStyle = 'rgba(61, 214, 245, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(MARGIN.l - 20, y);
    ctx.lineTo(lay.width - MARGIN.r, y);
    ctx.stroke();
    ctx.fillStyle = '#8ba8c4';
    ctx.font = '11px ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`q${q}`, MARGIN.l - 24, y + 4);
  }

  for (let c = 0; c < lay.cols; c++) {
    const x = colX(c);
    if (c === step) {
      ctx.strokeStyle = 'rgba(255, 193, 77, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, MARGIN.t - 12);
      ctx.lineTo(x, lay.height - MARGIN.b);
      ctx.stroke();
    }
  }

  for (let c = 0; c < circuit.columns.length; c++) {
    for (const g of circuit.columns[c]) {
      drawGate(ctx, circuit, c, g, selected);
    }
  }
  if (dragPreview) {
    drawGate(ctx, circuit, dragPreview.col, dragPreview.gate, true, 0.7);
  }
}

function drawGate(ctx, circuit, col, g, selected, alpha = 1) {
  const type = g.type;
  const color = GATE_COLORS[type] || '#94a3b8';
  ctx.globalAlpha = alpha;
  if (type === 'CNOT' || type === 'TOFFOLI') {
    const ctrl = g.control ?? 0;
    const ctrl2 = g.control2;
    const tgt = g.target ?? 1;
    drawCtrlDot(ctx, col, ctrl, color);
    if (ctrl2 != null) drawCtrlDot(ctx, col, ctrl2, color);
    drawWireV(ctx, col, Math.min(ctrl, ctrl2 ?? ctrl, tgt), Math.max(ctrl, ctrl2 ?? ctrl, tgt));
    drawTargetCircle(ctx, col, tgt, color);
  } else if (type === 'CZ') {
    drawCtrlDot(ctx, col, g.control ?? 0, color);
    drawWireV(ctx, col, g.control ?? 0, g.target ?? 1);
    drawCtrlDot(ctx, col, g.target ?? 1, color);
  } else if (type === 'SWAP') {
    const q1 = g.q1 ?? 0;
    const q2 = g.q2 ?? 1;
    drawWireV(ctx, col, q1, q2);
    const x = colX(col);
    const y1 = rowY(q1);
    const y2 = rowY(q2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 8, y1); ctx.lineTo(x + 8, y2);
    ctx.moveTo(x + 8, y1); ctx.lineTo(x - 8, y2);
    ctx.stroke();
  } else {
    const q = g.q ?? 0;
    drawBoxGate(ctx, col, q, labelFor(g), color, selected);
  }
  ctx.globalAlpha = 1;
}

function labelFor(g) {
  if (g.type.startsWith('R') && g.angle != null) {
    const a = g.angle;
    const name = g.type + '(' + (Math.abs(a - Math.PI) < 0.01 ? 'π' : (a / Math.PI).toFixed(2) + 'π') + ')';
    return name;
  }
  return g.type;
}

function drawBoxGate(ctx, col, q, label, color, selected) {
  const x = colX(col);
  const y = rowY(q);
  const w = 36;
  const h = 28;
  ctx.fillStyle = 'rgba(8, 20, 40, 0.9)';
  ctx.strokeStyle = selected ? '#ff4fd8' : color;
  ctx.lineWidth = selected ? 2 : 1.5;
  ctx.shadowColor = color;
  ctx.shadowBlur = selected ? 12 : 8;
  roundRect(ctx, x - w / 2, y - h / 2, w, h, 6);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = color;
  ctx.font = 'bold 11px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + 4);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCtrlDot(ctx, col, q, color) {
  const x = colX(col);
  const y = rowY(q);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawTargetCircle(ctx, col, q, color) {
  const x = colX(col);
  const y = rowY(q);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 6, y);
  ctx.lineTo(x + 6, y);
  ctx.moveTo(x, y - 6);
  ctx.lineTo(x, y + 6);
  ctx.stroke();
}

function drawWireV(ctx, col, q1, q2) {
  const x = colX(col);
  ctx.strokeStyle = 'rgba(255, 79, 216, 0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, rowY(q1));
  ctx.lineTo(x, rowY(q2));
  ctx.stroke();
}

export { COL_W, ROW_H, colX, rowY };