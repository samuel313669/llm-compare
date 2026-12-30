import {
  blochVectorForQubit,
  project3D,
  BLOCH_POLES,
  blochGeodesic,
  normalizeBloch,
  blochLength,
} from './bloch.js';
import { hammingWeight, basisLabel } from './engine.js';
import { phaseToColor } from './phase-color.js';
import { carg, cabs2 } from './complex.js';

export function drawBlochSphere(ctx, state, numQubits, focusQubit, camera, arcs, size) {
  const w = size.w;
  const h = size.h;
  const dpr = window.devicePixelRatio || 1;
  ctx.canvas.width = w * dpr;
  ctx.canvas.height = h * dpr;
  ctx.canvas.style.width = `${w}px`;
  ctx.canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2;
  const scale = Math.min(w, h) * 0.38;
  const { yaw, pitch, zoom } = camera;

  const vec = blochVectorForQubit(state, numQubits, focusQubit);
  const vlen = blochLength(vec);

  drawGrid(ctx, cx, cy, scale, yaw, pitch);

  if (arcs?.length) {
    for (const arc of arcs.slice(-6)) {
      drawArcOnSphere(ctx, cx, cy, scale, yaw, pitch, arc);
    }
  }

  drawBlochArrow(ctx, cx, cy, scale, yaw, pitch, vec);

  for (const pole of Object.values(BLOCH_POLES)) {
    const p = project3D(pole.x, pole.y, pole.z, yaw, pitch, scale * zoom);
    ctx.fillStyle = 'rgba(139, 168, 196, 0.9)';
    ctx.font = '10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(pole.label, cx + p.px, cy + p.py);
  }

  return { purity: vec.purity, length: vlen, bloch: vec };
}

function drawGrid(ctx, cx, cy, scale, yaw, pitch) {
  ctx.strokeStyle = 'rgba(61, 214, 245, 0.12)';
  ctx.lineWidth = 1;
  for (let lat = -60; lat <= 60; lat += 30) {
    drawLatitude(ctx, cx, cy, scale, yaw, pitch, lat);
  }
  for (let lon = 0; lon < 360; lon += 30) {
    drawLongitude(ctx, cx, cy, scale, yaw, pitch, lon);
  }
  const rim = project3D(0, 0, 0, yaw, pitch, scale);
  const gx = project3D(1, 0, 0, yaw, pitch, scale * 0.35);
  const gy = project3D(0, 1, 0, yaw, pitch, scale * 0.35);
  const gz = project3D(0, 0, 1, yaw, pitch, scale * 0.35);
  drawAxis(ctx, cx, cy, rim, gx, 'X', '#ff6b8a');
  drawAxis(ctx, cx, cy, rim, gy, 'Y', '#6ee7b7');
  drawAxis(ctx, cx, cy, rim, gz, 'Z', '#3dd6f5');

  const sphereR = project3D(0, 0, 1, yaw, pitch, scale);
  const rPx = Math.hypot(sphereR.px, sphereR.py);
  const grad = ctx.createRadialGradient(cx - rPx * 0.2, cy - rPx * 0.2, rPx * 0.1, cx, cy, rPx);
  grad.addColorStop(0, 'rgba(61, 214, 245, 0.08)');
  grad.addColorStop(1, 'rgba(4, 8, 16, 0.15)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(61, 214, 245, 0.35)';
  ctx.stroke();
}

function drawAxis(ctx, cx, cy, o, tip, label, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + tip.px, cy + tip.py);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillText(label, cx + tip.px * 1.15, cy + tip.py * 1.15);
}

function drawLatitude(ctx, cx, cy, scale, yaw, pitch, deg) {
  const rad = (deg * Math.PI) / 180;
  const z = Math.sin(rad);
  const r = Math.cos(rad);
  ctx.beginPath();
  for (let t = 0; t <= 64; t++) {
    const a = (t / 64) * Math.PI * 2;
    const p = project3D(r * Math.cos(a), r * Math.sin(a), z, yaw, pitch, scale);
    if (t === 0) ctx.moveTo(cx + p.px, cy + p.py);
    else ctx.lineTo(cx + p.px, cy + p.py);
  }
  ctx.stroke();
}

function drawLongitude(ctx, cx, cy, scale, yaw, pitch, deg) {
  const a0 = (deg * Math.PI) / 180;
  ctx.beginPath();
  for (let t = 0; t <= 64; t++) {
    const lat = (t / 64) * Math.PI - Math.PI / 2;
    const x = Math.cos(lat) * Math.cos(a0);
    const y = Math.cos(lat) * Math.sin(a0);
    const z = Math.sin(lat);
    const p = project3D(x, y, z, yaw, pitch, scale);
    if (t === 0) ctx.moveTo(cx + p.px, cy + p.py);
    else ctx.lineTo(cx + p.px, cy + p.py);
  }
  ctx.stroke();
}

function drawBlochArrow(ctx, cx, cy, scale, yaw, pitch, vec) {
  const n = normalizeBloch(vec);
  const tip = project3D(n.x, n.y, n.z, yaw, pitch, scale);
  const grad = ctx.createLinearGradient(cx, cy, cx + tip.px, cy + tip.py);
  grad.addColorStop(0, 'rgba(255, 79, 216, 0.3)');
  grad.addColorStop(1, 'rgba(61, 214, 245, 1)');
  ctx.strokeStyle = grad;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + tip.px, cy + tip.py);
  ctx.stroke();
  const ang = Math.atan2(tip.py, tip.px);
  ctx.fillStyle = '#3dd6f5';
  ctx.beginPath();
  ctx.moveTo(cx + tip.px, cy + tip.py);
  ctx.lineTo(cx + tip.px - 8 * Math.cos(ang - 0.4), cy + tip.py - 8 * Math.sin(ang - 0.4));
  ctx.lineTo(cx + tip.px - 8 * Math.cos(ang + 0.4), cy + tip.py - 8 * Math.sin(ang + 0.4));
  ctx.closePath();
  ctx.fill();
}

function drawArcOnSphere(ctx, cx, cy, scale, yaw, pitch, arc) {
  const pts = blochGeodesic(arc.from, arc.to, 16);
  ctx.strokeStyle = 'rgba(255, 193, 77, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  pts.forEach((p, i) => {
    const pr = project3D(p.x, p.y, p.z, yaw, pitch, scale);
    if (i === 0) ctx.moveTo(cx + pr.px, cy + pr.py);
    else ctx.lineTo(cx + pr.px, cy + pr.py);
  });
  ctx.stroke();
}

export function drawQSphere(ctx, state, numQubits, camera, hoverIndex, size) {
  const w = size.w;
  const h = size.h;
  const dpr = window.devicePixelRatio || 1;
  ctx.canvas.width = w * dpr;
  ctx.canvas.height = h * dpr;
  ctx.canvas.style.width = `${w}px`;
  ctx.canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  const scale = Math.min(w, h) * 0.36;
  const { yaw, pitch, zoom } = camera;
  const dim = state.length;
  const maxW = numQubits;

  for (let i = 0; i < dim; i++) {
    const prob = cabs2(state[i]);
    if (prob < 1e-8) continue;
    const hw = hammingWeight(i);
    const lat = ((hw / maxW) * 0.85 - 0.42) * Math.PI;
    const siblings = countSameWeight(dim, hw);
    const idx = indexAmongWeight(i, dim, hw);
    const lon = (idx / siblings) * Math.PI * 2;
    const x = Math.cos(lat) * Math.cos(lon);
    const y = Math.cos(lat) * Math.sin(lon);
    const z = Math.sin(lat);
    const p = project3D(x, y, z, yaw, pitch, scale * zoom);
    const r = 4 + Math.sqrt(prob) * 22;
    ctx.fillStyle = phaseToColor(carg(state[i]), 0.85);
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = hoverIndex === i ? 16 : 8;
    ctx.beginPath();
    ctx.arc(cx + p.px, cy + p.py, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    if (hoverIndex === i) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#ffc14d';
      ctx.font = '10px monospace';
      ctx.fillText(basisLabel(i, numQubits), cx + p.px, cy + p.py - r - 4);
    }
  }
}

function countSameWeight(dim, w) {
  let c = 0;
  for (let i = 0; i < dim; i++) if (hammingWeight(i) === w) c++;
  return c;
}

function indexAmongWeight(index, dim, w) {
  let k = 0;
  for (let i = 0; i < dim; i++) {
    if (hammingWeight(i) !== w) continue;
    if (i === index) return k;
    k++;
  }
  return 0;
}

export function hitTestQSphere(state, numQubits, camera, mx, my, size) {
  const cx = size.w / 2;
  const cy = size.h / 2;
  const scale = Math.min(size.w, size.h) * 0.36;
  const dim = state.length;
  let best = null;
  let bestD = 1e9;
  for (let i = 0; i < dim; i++) {
    const prob = cabs2(state[i]);
    if (prob < 1e-8) continue;
    const hw = hammingWeight(i);
    const lat = ((hw / numQubits) * 0.85 - 0.42) * Math.PI;
    const siblings = countSameWeight(dim, hw);
    const idx = indexAmongWeight(i, dim, hw);
    const lon = (idx / siblings) * Math.PI * 2;
    const x = Math.cos(lat) * Math.cos(lon);
    const y = Math.cos(lat) * Math.sin(lon);
    const z = Math.sin(lat);
    const p = project3D(x, y, z, camera.yaw, camera.pitch, scale * camera.zoom);
    const r = 4 + Math.sqrt(prob) * 22;
    const d = Math.hypot(mx - (cx + p.px), my - (cy + p.py));
    if (d < r + 4 && d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}