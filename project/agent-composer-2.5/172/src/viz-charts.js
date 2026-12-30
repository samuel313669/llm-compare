import { phaseToColor, phaseWheelCss } from './phase-color.js';
import { carg, cabs2 } from './complex.js';
import { basisLabel } from './engine.js';

export function drawPhaseHistogram(ctx, state, numQubits, hoverIndex, animT, size) {
  const w = size.w;
  const h = size.h;
  const dpr = window.devicePixelRatio || 1;
  ctx.canvas.width = w * dpr;
  ctx.canvas.height = h * dpr;
  ctx.canvas.style.width = `${w}px`;
  ctx.canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const dim = state.length;
  const pad = { l: 8, r: 8, t: 12, b: 28 };
  const bw = (w - pad.l - pad.r) / dim;
  const maxH = h - pad.t - pad.b;

  for (let i = 0; i < dim; i++) {
    const prob = cabs2(state[i]);
    const phase = carg(state[i]);
    const barH = prob * maxH * (0.92 + 0.08 * Math.sin(animT + i * 0.3));
    const x = pad.l + i * bw + 2;
    const y = pad.t + maxH - barH;
    ctx.fillStyle = phaseToColor(phase, prob > 0.02 ? 0.95 : 0.35);
    if (hoverIndex === i) {
      ctx.shadowColor = '#ff4fd8';
      ctx.shadowBlur = 10;
    }
    ctx.fillRect(x, y, bw - 4, barH);
    ctx.shadowBlur = 0;
    if (hoverIndex === i && prob > 1e-6) {
      ctx.fillStyle = '#ffc14d';
      ctx.font = '10px monospace';
      ctx.textAlign = 'center';
      const pct = (prob * 100).toFixed(1);
      const deg = ((phase * 180) / Math.PI).toFixed(0);
      ctx.fillText(`${pct}% ∠${deg}°`, x + (bw - 4) / 2, y - 4);
    }
    ctx.fillStyle = '#6b8299';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(basisLabel(i, numQubits).replace(/\|/g, ''), x + (bw - 4) / 2, h - 6);
  }
}

export function setupPhaseLegend(el) {
  el.innerHTML = `<div class="wheel" style="background:${phaseWheelCss()}"></div>
    <span class="mono">相位色轮 · −π→π 映射色相</span>`;
}

export function drawMeasurementChart(ctx, probs, counts, shots, size) {
  const w = size.w;
  const h = size.h;
  const dpr = window.devicePixelRatio || 1;
  ctx.canvas.width = w * dpr;
  ctx.canvas.height = h * dpr;
  ctx.canvas.style.width = `${w}px`;
  ctx.canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const dim = probs.length;
  const pad = { l: 8, r: 8, t: 8, b: 24 };
  const bw = (w - pad.l - pad.r) / dim;
  const maxH = h - pad.t - pad.b;
  const maxCount = Math.max(1, ...counts);

  for (let i = 0; i < dim; i++) {
    const x = pad.l + i * bw;
    const theo = probs[i] * maxH;
    const emp = (counts[i] / maxCount) * maxH * 0.9;
    ctx.strokeStyle = 'rgba(61, 214, 245, 0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 4, pad.t + maxH - theo, bw - 8, theo);
    ctx.fillStyle = 'rgba(255, 79, 216, 0.75)';
    ctx.fillRect(x + 6, pad.t + maxH - emp, bw - 12, emp);
  }
}

export function hitTestHistogram(state, mx, size) {
  const dim = state.length;
  const pad = { l: 8, r: 8 };
  const bw = (size.w - pad.l - pad.r) / dim;
  const i = Math.floor((mx - pad.l) / bw);
  if (i >= 0 && i < dim) return i;
  return null;
}