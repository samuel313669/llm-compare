import { gateLabel, gateQubits } from './engine.js';

export const COL_W = 58;
export const ROW_H = 52;
export const LEFT = 54;
export const TOP = 36;
export const GATE_W = 36;
export const GATE_H = 28;

export function rowY(q) {
  return TOP + q * ROW_H;
}

export function colX(c) {
  return LEFT + c * COL_W + COL_W / 2;
}

export function circuitSize(numQubits, columns) {
  const cols = Math.max(columns + 2, 8);
  return {
    width: LEFT + cols * COL_W + 28,
    height: TOP + numQubits * ROW_H + 28,
    cols,
  };
}

function gateColor(type) {
  if (type === 'H') return '#3dd6f5';
  if (type === 'X' || type === 'CNOT' || type === 'TOFFOLI') return '#ff6b9a';
  if (type === 'Y') return '#c084fc';
  if (type === 'Z' || type === 'CZ') return '#ffc14d';
  if (type === 'S' || type === 'T') return '#7dffb3';
  if (type === 'RX' || type === 'RY' || type === 'RZ') return '#67e8f9';
  if (type === 'SWAP') return '#fda4af';
  return '#9ec5e8';
}

function drawRoundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawControl(ctx, x, y, color) {
  ctx.beginPath();
  ctx.fillStyle = color;
  ctx.arc(x, y, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawTargetX(ctx, x, y, color) {
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 12, y);
  ctx.lineTo(x + 12, y);
  ctx.moveTo(x, y - 12);
  ctx.lineTo(x, y + 12);
  ctx.stroke();
}

function drawSwapMark(ctx, x, y, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x - 7, y - 7);
  ctx.lineTo(x + 7, y + 7);
  ctx.moveTo(x + 7, y - 7);
  ctx.lineTo(x - 7, y + 7);
  ctx.stroke();
}

function drawSingleGate(ctx, x, y, op, selected) {
  const color = gateColor(op.type);
  const label = gateLabel(op);
  const w = label.length > 4 ? 46 : GATE_W;
  drawRoundRect(ctx, x - w / 2, y - GATE_H / 2, w, GATE_H, 6);
  ctx.fillStyle = selected ? 'rgba(61,214,245,0.28)' : 'rgba(8,22,42,0.92)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = selected ? 2.2 : 1.4;
  ctx.shadowColor = color;
  ctx.shadowBlur = selected ? 14 : 8;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#eaf7ff';
  ctx.font = '600 11px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + 0.5);
}

function drawMultiGate(ctx, col, op, selected) {
  const x = colX(col);
  const color = gateColor(op.type);
  const qs = gateQubits(op).slice().sort((a, b) => a - b);
  const y0 = rowY(qs[0]);
  const y1 = rowY(qs[qs.length - 1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = selected ? 2.6 : 2;
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(x, y0);
  ctx.lineTo(x, y1);
  ctx.stroke();
  ctx.shadowBlur = 0;

  if (op.type === 'CNOT') {
    drawControl(ctx, x, rowY(op.control), color);
    drawTargetX(ctx, x, rowY(op.target), color);
  } else if (op.type === 'CZ') {
    drawControl(ctx, x, rowY(op.control), color);
    drawControl(ctx, x, rowY(op.target), color);
  } else if (op.type === 'SWAP') {
    drawSwapMark(ctx, x, rowY(op.q1), color);
    drawSwapMark(ctx, x, rowY(op.q2), color);
  } else if (op.type === 'TOFFOLI' || op.type === 'CCX') {
    drawControl(ctx, x, rowY(op.control), color);
    drawControl(ctx, x, rowY(op.control2), color);
    drawTargetX(ctx, x, rowY(op.target), color);
  }
}

export function drawCircuit(ctx, circuit, options = {}) {
  const {
    step = 0,
    selected = null,
    hover = null,
    pending = null,
    pulse = 0,
    width,
    height,
  } = options;
  const n = circuit.numQubits;
  ctx.clearRect(0, 0, width, height);

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, 'rgba(6,16,32,0.2)');
  bg.addColorStop(1, 'rgba(4,10,22,0.55)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(70,140,190,0.12)';
  ctx.lineWidth = 1;
  const size = circuitSize(n, circuit.columns.length);
  for (let c = 0; c < size.cols; c++) {
    const x = LEFT + c * COL_W;
    ctx.beginPath();
    ctx.moveTo(x, TOP - 18);
    ctx.lineTo(x, rowY(n - 1) + 22);
    ctx.stroke();
    ctx.fillStyle = 'rgba(140,180,210,0.45)';
    ctx.font = '10px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(c), x + COL_W / 2, 16);
  }

  for (let q = 0; q < n; q++) {
    const y = rowY(q);
    ctx.strokeStyle = 'rgba(90, 190, 230, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.shadowColor = 'rgba(61,214,245,0.35)';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(LEFT - 8, y);
    ctx.lineTo(LEFT + size.cols * COL_W, y);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#9fd8f0';
    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(`q${q}`, LEFT - 14, y);
    ctx.fillStyle = 'rgba(160,200,220,0.7)';
    ctx.font = '10px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('|0⟩', LEFT + size.cols * COL_W + 4, y);
  }

  circuit.columns.forEach((col, ci) => {
    col.forEach((op, gi) => {
      const isSel = selected && selected.col === ci && selected.idx === gi;
      if (['CNOT', 'CZ', 'SWAP', 'TOFFOLI', 'CCX'].includes(op.type)) {
        drawMultiGate(ctx, ci, op, isSel);
      } else {
        const q = op.q ?? 0;
        drawSingleGate(ctx, colX(ci), rowY(q), op, isSel);
      }
    });
  });

  if (hover && hover.col >= 0 && hover.q >= 0) {
    ctx.strokeStyle = 'rgba(255,193,77,0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(LEFT + hover.col * COL_W + 6, rowY(hover.q) - 18, COL_W - 12, 36);
  }

  if (pending && pending.qubits.length) {
    ctx.fillStyle = 'rgba(255,193,77,0.9)';
    ctx.font = '11px ui-sans-serif, sans-serif';
    ctx.textAlign = 'left';
    pending.qubits.forEach((q) => {
      ctx.beginPath();
      ctx.arc(colX(pending.col), rowY(q), 5, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  const cx = LEFT + step * COL_W;
  ctx.strokeStyle = `rgba(255, 90, 180, ${0.75 + 0.2 * Math.sin(pulse)})`;
  ctx.lineWidth = 2;
  ctx.shadowColor = '#ff4fd8';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(cx, 8);
  ctx.lineTo(cx, rowY(n - 1) + 24);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ff4fd8';
  ctx.beginPath();
  ctx.moveTo(cx - 6, 8);
  ctx.lineTo(cx + 6, 8);
  ctx.lineTo(cx, 16);
  ctx.closePath();
  ctx.fill();
}

export function hitTestCell(mx, my, numQubits, columns) {
  const size = circuitSize(numQubits, columns);
  if (mx < LEFT || my < TOP - ROW_H / 2) return null;
  const col = Math.floor((mx - LEFT) / COL_W);
  const q = Math.round((my - TOP) / ROW_H);
  if (col < 0 || col >= size.cols || q < 0 || q >= numQubits) return null;
  if (Math.abs(my - rowY(q)) > ROW_H * 0.48) return null;
  return { col, q };
}

export function hitTestGate(mx, my, circuit) {
  for (let ci = 0; ci < circuit.columns.length; ci++) {
    const col = circuit.columns[ci];
    for (let gi = 0; gi < col.length; gi++) {
      const op = col[gi];
      const x = colX(ci);
      const qs = gateQubits(op);
      if (['CNOT', 'CZ', 'SWAP', 'TOFFOLI', 'CCX'].includes(op.type)) {
        const ys = qs.map(rowY);
        const yMin = Math.min(...ys) - 14;
        const yMax = Math.max(...ys) + 14;
        if (Math.abs(mx - x) <= 14 && my >= yMin && my <= yMax) {
          return { col: ci, idx: gi, op };
        }
      } else {
        const q = op.q ?? 0;
        const y = rowY(q);
        if (Math.abs(mx - x) <= 24 && Math.abs(my - y) <= 16) {
          return { col: ci, idx: gi, op };
        }
      }
    }
  }
  return null;
}

export function hitTestCursor(mx, my, step, numQubits) {
  const cx = LEFT + step * COL_W;
  const yMax = rowY(numQubits - 1) + 24;
  return Math.abs(mx - cx) <= 8 && my >= 4 && my <= yMax;
}

export function cursorStepFromX(mx, maxStep) {
  const raw = Math.round((mx - LEFT) / COL_W);
  return Math.max(0, Math.min(maxStep, raw));
}
