import { BLOCH_POLES, project3D, blochLength } from './bloch.js';
import { hammingWeight, basisLabel, probabilities } from './engine.js';
import { carg, cabs2 } from './complex.js';
import { phaseToColor, phaseToRgb } from './phase-color.js';

function drawGlowSphere(ctx, cx, cy, radius, camera) {
  const g = ctx.createRadialGradient(
    cx - radius * 0.35,
    cy - radius * 0.4,
    radius * 0.1,
    cx,
    cy,
    radius,
  );
  g.addColorStop(0, 'rgba(90, 190, 230, 0.22)');
  g.addColorStop(0.45, 'rgba(20, 50, 90, 0.18)');
  g.addColorStop(1, 'rgba(4, 12, 28, 0.55)');
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(120, 210, 245, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(110, 190, 230, 0.18)';
  ctx.lineWidth = 1;
  for (let i = -2; i <= 2; i++) {
    drawLatitude(ctx, cx, cy, radius, camera, (i * Math.PI) / 6);
  }
  for (let k = 0; k < 8; k++) {
    drawMeridian(ctx, cx, cy, radius, camera, (k * Math.PI) / 8);
  }
  ctx.restore();

  const spec = ctx.createRadialGradient(
    cx - radius * 0.38,
    cy - radius * 0.42,
    2,
    cx - radius * 0.3,
    cy - radius * 0.34,
    radius * 0.55,
  );
  spec.addColorStop(0, 'rgba(255,255,255,0.28)');
  spec.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = spec;
  ctx.fill();
}

function drawLatitude(ctx, cx, cy, radius, camera, lat) {
  ctx.beginPath();
  let started = false;
  for (let i = 0; i <= 64; i++) {
    const lon = (i / 64) * Math.PI * 2;
    const x = Math.cos(lat) * Math.cos(lon);
    const y = Math.cos(lat) * Math.sin(lon);
    const z = Math.sin(lat);
    const p = project3D(x, y, z, camera.yaw, camera.pitch, radius);
    if (!started) {
      ctx.moveTo(cx + p.px, cy + p.py);
      started = true;
    } else ctx.lineTo(cx + p.px, cy + p.py);
  }
  ctx.stroke();
}

function drawMeridian(ctx, cx, cy, radius, camera, lon) {
  ctx.beginPath();
  let started = false;
  for (let i = 0; i <= 48; i++) {
    const lat = -Math.PI / 2 + (i / 48) * Math.PI;
    const x = Math.cos(lat) * Math.cos(lon);
    const y = Math.cos(lat) * Math.sin(lon);
    const z = Math.sin(lat);
    const p = project3D(x, y, z, camera.yaw, camera.pitch, radius);
    if (!started) {
      ctx.moveTo(cx + p.px, cy + p.py);
      started = true;
    } else ctx.lineTo(cx + p.px, cy + p.py);
  }
  ctx.stroke();
}

function drawAxis(ctx, cx, cy, radius, camera, axis, color, label) {
  const a = project3D(-axis.x, -axis.y, -axis.z, camera.yaw, camera.pitch, radius);
  const b = project3D(axis.x, axis.y, axis.z, camera.yaw, camera.pitch, radius);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(cx + a.px, cy + a.py);
  ctx.lineTo(cx + b.px, cy + b.py);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = '600 11px ui-sans-serif, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx + b.px * 1.12, cy + b.py * 1.12);
}

function drawArrow(ctx, cx, cy, radius, camera, vec, color) {
  const len = blochLength(vec);
  const tip = project3D(vec.x, vec.y, vec.z, camera.yaw, camera.pitch, radius);
  const origin = project3D(0, 0, 0, camera.yaw, camera.pitch, radius);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.6;
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(cx + origin.px, cy + origin.py);
  ctx.lineTo(cx + tip.px, cy + tip.py);
  ctx.stroke();
  const ang = Math.atan2(tip.py - origin.py, tip.px - origin.px);
  ctx.beginPath();
  ctx.moveTo(cx + tip.px, cy + tip.py);
  ctx.lineTo(cx + tip.px - 10 * Math.cos(ang - 0.4), cy + tip.py - 10 * Math.sin(ang - 0.4));
  ctx.lineTo(cx + tip.px - 10 * Math.cos(ang + 0.4), cy + tip.py - 10 * Math.sin(ang + 0.4));
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.arc(cx + tip.px, cy + tip.py, 4.2, 0, Math.PI * 2);
  ctx.fill();
  return { tip, len };
}

function drawArc(ctx, cx, cy, radius, camera, arc) {
  if (!arc || arc.length < 2) return;
  ctx.lineWidth = 2.4;
  ctx.shadowColor = '#ffc14d';
  ctx.shadowBlur = 10;
  for (let i = 1; i < arc.length; i++) {
    const t = i / (arc.length - 1);
    const p0 = project3D(arc[i - 1].x, arc[i - 1].y, arc[i - 1].z, camera.yaw, camera.pitch, radius);
    const p1 = project3D(arc[i].x, arc[i].y, arc[i].z, camera.yaw, camera.pitch, radius);
    ctx.strokeStyle = `hsla(${40 + t * 40}, 95%, ${55 + t * 10}%, ${0.35 + t * 0.6})`;
    ctx.beginPath();
    ctx.moveTo(cx + p0.px, cy + p0.py);
    ctx.lineTo(cx + p1.px, cy + p1.py);
    ctx.stroke();
  }
  const last = arc[arc.length - 1];
  const prev = arc[arc.length - 2];
  const a = project3D(prev.x, prev.y, prev.z, camera.yaw, camera.pitch, radius);
  const b = project3D(last.x, last.y, last.z, camera.yaw, camera.pitch, radius);
  const ang = Math.atan2(b.py - a.py, b.px - a.px);
  ctx.fillStyle = '#ffc14d';
  ctx.beginPath();
  ctx.moveTo(cx + b.px, cy + b.py);
  ctx.lineTo(cx + b.px - 8 * Math.cos(ang - 0.45), cy + b.py - 8 * Math.sin(ang - 0.45));
  ctx.lineTo(cx + b.px - 8 * Math.cos(ang + 0.45), cy + b.py - 8 * Math.sin(ang + 0.45));
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
}

export function drawBlochSphere(ctx, width, height, bloch, camera, options = {}) {
  ctx.clearRect(0, 0, width, height);
  const cx = width / 2;
  const cy = height / 2 + 4;
  const radius = Math.min(width, height) * 0.34 * (camera.zoom ?? 1);

  const vignette = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, Math.max(width, height) * 0.7);
  vignette.addColorStop(0, 'rgba(20, 60, 100, 0.18)');
  vignette.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  drawGlowSphere(ctx, cx, cy, radius, camera);
  drawAxis(ctx, cx, cy, radius * 1.18, camera, { x: 1, y: 0, z: 0 }, 'rgba(255,107,154,0.85)', 'X');
  drawAxis(ctx, cx, cy, radius * 1.18, camera, { x: 0, y: 1, z: 0 }, 'rgba(125,255,179,0.85)', 'Y');
  drawAxis(ctx, cx, cy, radius * 1.18, camera, { x: 0, y: 0, z: 1 }, 'rgba(61,214,245,0.9)', 'Z');

  for (const pole of BLOCH_POLES) {
    const p = project3D(pole.x, pole.y, pole.z, camera.yaw, camera.pitch, radius);
    ctx.fillStyle = 'rgba(230,244,255,0.92)';
    ctx.font = '600 12px ui-sans-serif, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(pole.label, cx + p.px * 1.16, cy + p.py * 1.16);
  }

  if (options.arcs) {
    for (const arc of options.arcs) drawArc(ctx, cx, cy, radius, camera, arc);
  }

  const color = options.mixed ? '#ffc14d' : '#ff4fd8';
  drawArrow(ctx, cx, cy, radius, camera, bloch, color);

  ctx.fillStyle = 'rgba(180,210,230,0.85)';
  ctx.font = '12px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'left';
  const r = blochLength(bloch);
  ctx.fillText(`q${options.qubit ?? 0}  r=${r.toFixed(3)}  P=${(bloch.purity ?? 1).toFixed(3)}`, 12, height - 14);
  ctx.fillText(`⟨X⟩=${bloch.x.toFixed(3)}  ⟨Y⟩=${bloch.y.toFixed(3)}  ⟨Z⟩=${bloch.z.toFixed(3)}`, 12, height - 30);
}

export function drawMiniBloch(ctx, width, height, bloch, camera, label) {
  ctx.clearRect(0, 0, width, height);
  const cx = width / 2;
  const cy = height / 2 + 2;
  const radius = Math.min(width, height) * 0.34;
  drawGlowSphere(ctx, cx, cy, radius, camera);
  const mixed = blochLength(bloch) < 0.98;
  drawArrow(ctx, cx, cy, radius, camera, bloch, mixed ? '#ffc14d' : '#ff4fd8');
  ctx.fillStyle = '#cfe8f8';
  ctx.font = '10px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, height - 4);
}

export function qsphereLayout(index, numQubits) {
  const w = hammingWeight(index);
  const z = numQubits === 0 ? 1 : 1 - (2 * w) / numQubits;
  const ringR = Math.sqrt(Math.max(0, 1 - z * z));
  const peers = [];
  const dim = 1 << numQubits;
  for (let i = 0; i < dim; i++) if (hammingWeight(i) === w) peers.push(i);
  const k = peers.indexOf(index);
  const phi = peers.length === 1 ? 0 : (2 * Math.PI * k) / peers.length - Math.PI / 2;
  return { x: ringR * Math.cos(phi), y: ringR * Math.sin(phi), z, weight: w };
}

export function drawQSphere(ctx, width, height, state, numQubits, camera, hoverIndex = -1) {
  ctx.clearRect(0, 0, width, height);
  const cx = width / 2;
  const cy = height / 2 + 4;
  const radius = Math.min(width, height) * 0.30 * (camera.zoom ?? 1);
  drawGlowSphere(ctx, cx, cy, radius, camera);

  const probs = probabilities(state);
  const nodes = [];
  for (let i = 0; i < state.length; i++) {
    const pos = qsphereLayout(i, numQubits);
    const p = project3D(pos.x, pos.y, pos.z, camera.yaw, camera.pitch, radius);
    nodes.push({ i, pos, p, prob: probs[i], phase: carg(state[i]) });
  }
  nodes.sort((a, b) => a.p.depth - b.p.depth);

  for (const n of nodes) {
    const rgb = phaseToRgb(n.phase, 40 + n.prob * 28);
    const rad = 3.5 + Math.sqrt(n.prob) * 16;
    const alpha = 0.25 + Math.min(0.75, n.prob * 1.4);
    ctx.beginPath();
    ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${alpha})`;
    ctx.shadowColor = phaseToColor(n.phase, 0.9, 60);
    ctx.shadowBlur = n.prob > 0.02 ? 14 : 4;
    ctx.arc(cx + n.p.px, cy + n.p.py, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    if (n.i === hoverIndex || n.prob > 0.08) {
      ctx.fillStyle = 'rgba(235,246,255,0.92)';
      ctx.font = '10px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(basisLabel(n.i, numQubits), cx + n.p.px, cy + n.p.py - rad - 6);
    }
  }

  ctx.fillStyle = 'rgba(180,210,230,0.85)';
  ctx.font = '12px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('Q sphere · 纬度 = 汉明重量 · 半径 ∝ √P · 颜色 = 相位', 12, height - 14);
  return nodes;
}

export function hitTestQSphere(mx, my, width, height, state, numQubits, camera) {
  const cx = width / 2;
  const cy = height / 2 + 4;
  const radius = Math.min(width, height) * 0.30 * (camera.zoom ?? 1);
  const probs = probabilities(state);
  let best = null;
  let bestD = 16;
  for (let i = 0; i < state.length; i++) {
    const pos = qsphereLayout(i, numQubits);
    const p = project3D(pos.x, pos.y, pos.z, camera.yaw, camera.pitch, radius);
    const rad = 3.5 + Math.sqrt(probs[i]) * 16;
    const d = Math.hypot(mx - (cx + p.px), my - (cy + p.py));
    if (d < Math.max(bestD, rad + 4) && d < (best?.d ?? 1e9)) {
      best = { index: i, d, prob: probs[i], phase: carg(state[i]), amp: state[i] };
    }
  }
  return best;
}

export { cabs2 };
