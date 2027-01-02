import { basisLabel, probabilities } from './engine.js';
import { carg, cabs2, formatComplex } from './complex.js';
import { phaseToColor, phaseToHue, phaseToRgb } from './phase-color.js';

export function drawPhaseHistogram(ctx, width, height, state, numQubits, options = {}) {
  const { anim = 1, hover = -1, displayProbs = null } = options;
  ctx.clearRect(0, 0, width, height);
  const probs = displayProbs ?? probabilities(state);
  const dim = state.length;
  const padL = 36;
  const padR = 10;
  const padT = 16;
  const padB = 36;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const gap = dim > 16 ? 2 : 4;
  const barW = Math.max(3, (plotW - gap * (dim - 1)) / dim);

  ctx.strokeStyle = 'rgba(120,180,220,0.18)';
  ctx.beginPath();
  ctx.moveTo(padL, padT);
  ctx.lineTo(padL, padT + plotH);
  ctx.lineTo(padL + plotW, padT + plotH);
  ctx.stroke();

  ctx.fillStyle = 'rgba(150,190,215,0.7)';
  ctx.font = '10px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'right';
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const y = padT + plotH * (1 - t);
    ctx.fillText(t.toFixed(2), padL - 6, y + 3);
    ctx.strokeStyle = 'rgba(120,180,220,0.08)';
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.stroke();
  }

  const bars = [];
  for (let i = 0; i < dim; i++) {
    const p = probs[i] * anim;
    const h = p * plotH;
    const x = padL + i * (barW + gap);
    const y = padT + plotH - h;
    const phase = carg(state[i]);
    const rgb = phaseToRgb(phase, 42 + probs[i] * 22);
    const grd = ctx.createLinearGradient(x, y, x, y + h);
    grd.addColorStop(0, `rgba(${rgb.r},${rgb.g},${rgb.b},0.95)`);
    grd.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0.35)`);
    ctx.fillStyle = grd;
    ctx.shadowColor = phaseToColor(phase, 0.8, 58);
    ctx.shadowBlur = i === hover ? 16 : 8;
    ctx.fillRect(x, y, barW, Math.max(h, probs[i] > 1e-6 ? 1.5 : 0));
    ctx.shadowBlur = 0;
    ctx.strokeStyle = i === hover ? '#fff' : 'rgba(255,255,255,0.18)';
    ctx.strokeRect(x + 0.5, y + 0.5, barW - 1, Math.max(h, 1) - 1);
    bars.push({ i, x, y, w: barW, h, prob: probs[i], phase });

    if (dim <= 16 || i % 2 === 0) {
      ctx.save();
      ctx.translate(x + barW / 2, padT + plotH + 8);
      ctx.rotate(-Math.PI / 4);
      ctx.fillStyle = i === hover ? '#fff' : 'rgba(170,205,225,0.8)';
      ctx.font = `${dim > 16 ? 8 : 10}px ui-monospace, Consolas, monospace`;
      ctx.textAlign = 'right';
      ctx.fillText(basisLabel(i, numQubits), 0, 0);
      ctx.restore();
    }
  }
  return bars;
}

export function hitTestHistogram(mx, my, bars) {
  if (!bars) return -1;
  for (const b of bars) {
    if (mx >= b.x && mx <= b.x + b.w && my >= Math.min(b.y, b.y + b.h) - 4 && my <= b.y + Math.max(b.h, 8) + 4) {
      return b.i;
    }
  }
  return -1;
}

export function drawPhaseWheel(ctx, size, phase = 0) {
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.42;
  for (let a = 0; a < 360; a++) {
    const hue = a;
    ctx.beginPath();
    ctx.strokeStyle = `hsl(${hue}, 88%, 55%)`;
    ctx.lineWidth = size * 0.12;
    const rad0 = ((a - 90) * Math.PI) / 180;
    const rad1 = ((a + 1.4 - 90) * Math.PI) / 180;
    ctx.arc(cx, cy, r, rad0, rad1);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.fillStyle = 'rgba(6,14,28,0.92)';
  ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
  ctx.fill();

  const hue = phaseToHue(phase);
  const ang = ((hue - 90) * Math.PI) / 180;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(ang) * r * 1.05, cy + Math.sin(ang) * r * 1.05);
  ctx.stroke();
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '10px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('相位', cx, cy - 4);
  ctx.fillText(`${((phase * 180) / Math.PI).toFixed(0)}°`, cx, cy + 10);

  ctx.fillStyle = 'rgba(180,210,230,0.8)';
  ctx.font = '9px ui-sans-serif, sans-serif';
  ctx.fillText('0', cx + r + 10, cy + 3);
  ctx.fillText('π', cx - r - 10, cy + 3);
  ctx.fillText('π/2', cx, cy - r - 8);
  ctx.fillText('-π/2', cx, cy + r + 12);
}

export function drawMeasurementChart(ctx, width, height, state, numQubits, counts, shots) {
  ctx.clearRect(0, 0, width, height);
  const probs = probabilities(state);
  const dim = state.length;
  const padL = 32;
  const padR = 8;
  const padT = 12;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const gap = dim > 16 ? 2 : 3;
  const barW = Math.max(3, (plotW - gap * (dim - 1)) / dim);
  const freq = counts && shots > 0 ? counts.map((c) => c / shots) : probs.map(() => 0);

  ctx.strokeStyle = 'rgba(120,180,220,0.18)';
  ctx.beginPath();
  ctx.moveTo(padL, padT);
  ctx.lineTo(padL, padT + plotH);
  ctx.lineTo(padL + plotW, padT + plotH);
  ctx.stroke();

  for (let i = 0; i < dim; i++) {
    const x = padL + i * (barW + gap);
    const hEmp = freq[i] * plotH;
    const hTh = probs[i] * plotH;
    const yEmp = padT + plotH - hEmp;
    ctx.fillStyle = 'rgba(61,214,245,0.55)';
    ctx.fillRect(x, yEmp, barW, hEmp);
    ctx.strokeStyle = 'rgba(255,193,77,0.95)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x + 0.5, padT + plotH - hTh + 0.5, barW - 1, Math.max(hTh, 0));
    if (dim <= 8) {
      ctx.fillStyle = 'rgba(170,205,225,0.8)';
      ctx.font = '9px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(basisLabel(i, numQubits), x + barW / 2, padT + plotH + 14);
    }
  }

  ctx.fillStyle = 'rgba(180,210,230,0.8)';
  ctx.font = '10px ui-sans-serif, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('青柱 = 实测频率    金框 = 理论概率', padL, 10);
}

export function histogramTooltip(state, numQubits, index) {
  if (index < 0) return '';
  const a = state[index];
  const p = cabs2(a);
  const phase = carg(a);
  return `${basisLabel(index, numQubits)}  P=${(p * 100).toFixed(2)}%  ${formatComplex(a)}  φ=${((phase * 180) / Math.PI).toFixed(1)}°`;
}
