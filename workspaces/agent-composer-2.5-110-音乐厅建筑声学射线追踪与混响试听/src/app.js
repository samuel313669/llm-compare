import { clonePresetRoom } from './presets.js';
import { MATERIALS, getMaterial, nextMaterial } from './materials.js';
import { traceAcousticField, DEFAULT_RAY_COUNT } from './tracer.js';
import { analyzeImpulseResponse, downsampleIR } from './metrics.js';
import { synthesizeSource, SOURCES, irToStereoAudioBuffer, monoToAudioBuffer } from './audio.js';
import { pointInPolygon, distPointToSegment, polygonCentroid } from './geom.js';

const canvas = document.getElementById('roomCanvas');
const ctx = canvas.getContext('2d');
const irChart = document.getElementById('irChart');
const edcChart = document.getElementById('edcChart');
const irCtx = irChart.getContext('2d');
const edcCtx = edcChart.getContext('2d');

const elRT60 = document.getElementById('mRT60');
const elSabine = document.getElementById('mSabine');
const elC80 = document.getElementById('mC80');
const elArrivals = document.getElementById('mArrivals');
const elStatus = document.getElementById('status');
const sourceSelect = document.getElementById('sourceSelect');
const matLegend = document.getElementById('matLegend');
const animSpeed = document.getElementById('animSpeed');

let W = 600;
let H = 400;
let dpr = 1;

/** @type {ReturnType<typeof clonePresetRoom>} */
let state = clonePresetRoom('warehouse');
let simResult = null;
let tracing = false;
let animT = 0;
let lastFrame = 0;

/** @type {{ kind: string, index?: number } | null} */
let drag = null;

let audioCtx = null;
let convolver = null;
let irBuffer = null;

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new AudioContext({ latencyHint: 'interactive' });
    convolver = audioCtx.createConvolver();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

function fillSourceSelect() {
  sourceSelect.innerHTML = '';
  for (const s of SOURCES) {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = s.label;
    sourceSelect.appendChild(opt);
  }
}

function fillMatLegend() {
  matLegend.innerHTML = '';
  for (const m of MATERIALS) {
    const tag = document.createElement('i');
    tag.textContent = `${m.name} α=${m.alpha}`;
    tag.style.borderColor = m.color;
    tag.style.color = m.color;
    matLegend.appendChild(tag);
  }
}

function resize() {
  dpr = window.devicePixelRatio || 1;
  const rect = canvas.parentElement.getBoundingClientRect();
  W = Math.max(400, rect.width);
  H = Math.max(420, rect.height);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function canvasToRoom(p) {
  const verts = state.vertices;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const v of verts) {
    minX = Math.min(minX, v.x);
    minY = Math.min(minY, v.y);
    maxX = Math.max(maxX, v.x);
    maxY = Math.max(maxY, v.y);
  }
  const pad = 40;
  const rw = maxX - minX || 1;
  const rh = maxY - minY || 1;
  const sx = (W - pad * 2) / rw;
  const sy = (H - pad * 2) / rh;
  const s = Math.min(sx, sy);
  const ox = (W - rw * s) / 2 - minX * s;
  const oy = (H - rh * s) / 2 - minY * s;
  return {
    toScreen(v) {
      return { x: v.x * s + ox, y: v.y * s + oy };
    },
    fromScreen(x, y) {
      return { x: (x - ox) / s, y: (y - oy) / s };
    },
    scale: s,
  };
}

function heatColor(t) {
  const x = Math.max(0, Math.min(1, t));
  const r = Math.round(20 + 235 * x);
  const g = Math.round(30 + 80 * (1 - Math.abs(x - 0.5) * 2));
  const b = Math.round(120 - 100 * x);
  return `rgba(${r},${g},${b},${0.15 + x * 0.55})`;
}

function drawHeatmap(map) {
  if (!simResult) return;
  const { heatmap, heatCols, heatRows, bounds } = simResult;
  const xf = canvasToRoom({ x: 0, y: 0 });
  for (let row = 0; row < heatRows; row++) {
    for (let col = 0; col < heatCols; col++) {
      const v = heatmap[row * heatCols + col];
      if (v < 0.02) continue;
      const x0 = bounds.minX + (col / heatCols) * bounds.width;
      const y0 = bounds.minY + (row / heatRows) * bounds.height;
      const x1 = bounds.minX + ((col + 1) / heatCols) * bounds.width;
      const y1 = bounds.minY + ((row + 1) / heatRows) * bounds.height;
      const p0 = xf.toScreen({ x: x0, y: y0 });
      const p1 = xf.toScreen({ x: x1, y: y1 });
      ctx.fillStyle = heatColor(v);
      ctx.fillRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
    }
  }
}

function drawRoom() {
  ctx.save();
  ctx.fillStyle = '#080a0f';
  ctx.fillRect(0, 0, W, H);

  const xf = canvasToRoom({ x: 0, y: 0 });
  const verts = state.vertices;

  if (simResult) drawHeatmap(xf);

  ctx.beginPath();
  const p0 = xf.toScreen(verts[0]);
  ctx.moveTo(p0.x, p0.y);
  for (let i = 1; i < verts.length; i++) {
    const p = xf.toScreen(verts[i]);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(30, 38, 52, 0.35)';
  ctx.fill();

  for (let i = 0; i < verts.length; i++) {
    const j = (i + 1) % verts.length;
    const mat = getMaterial(state.wallMaterials[i]);
    const a = xf.toScreen(verts[i]);
    const b = xf.toScreen(verts[j]);
    ctx.strokeStyle = mat.color;
    ctx.lineWidth = mat.lineWidth;
    ctx.shadowColor = mat.color;
    ctx.shadowBlur = mat.alpha < 0.3 ? 8 : 0;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  if (simResult?.highlightPaths) {
    for (const path of simResult.highlightPaths) {
      if (!path.isEarly) continue;
      ctx.strokeStyle = `rgba(91, 196, 255, ${0.08 + path.energy * 0.12})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < path.points.length; i++) {
        const pt = xf.toScreen(path.points[i]);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }
  }

  drawAnimRays(xf);

  for (let i = 0; i < verts.length; i++) {
    const p = xf.toScreen(verts[i]);
    ctx.fillStyle = '#dfe7f5';
    ctx.strokeStyle = '#5bc4ff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  drawSpeaker(xf.toScreen(state.source));
  drawListener(xf.toScreen(state.listener));

  ctx.restore();
}

function drawAnimRays(xf) {
  if (!simResult?.highlightPaths?.length) return;
  const speed = parseFloat(animSpeed.value) || 1;
  animT += 0.016 * speed;
  const paths = simResult.highlightPaths.slice(0, 40);
  for (let pi = 0; pi < paths.length; pi++) {
    const path = paths[pi];
    const pts = path.points;
    if (pts.length < 2) continue;
    let total = 0;
    const segs = [];
    for (let i = 1; i < pts.length; i++) {
      const len = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      segs.push(len);
      total += len;
    }
    if (total < 1) continue;
    let dist = ((animT * 80 + pi * 17) % (total + 40)) % total;
    let acc = 0;
    let pos = xf.toScreen(pts[0]);
    for (let i = 0; i < segs.length; i++) {
      if (acc + segs[i] >= dist) {
        const t = (dist - acc) / segs[i];
        const a = pts[i];
        const b = pts[i + 1];
        pos = xf.toScreen({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
        break;
      }
      acc += segs[i];
    }
    ctx.fillStyle = `rgba(232, 184, 109, ${0.35 + path.energy * 0.4})`;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSpeaker(p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = '#1a2535';
  ctx.strokeStyle = '#5bc4ff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#5bc4ff';
  ctx.font = '14px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🔊', 0, 1);
  ctx.restore();
}

function drawListener(p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = '#2a2218';
  ctx.strokeStyle = '#e8b86d';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e8b86d';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🎧', 0, 1);
  ctx.restore();
}

function drawChart(c, data, color, logY = false) {
  const w = c.canvas.width;
  const h = c.canvas.height;
  c.clearRect(0, 0, w, h);
  c.fillStyle = '#05070c';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#1e2a3a';
  c.beginPath();
  c.moveTo(0, h - 1);
  c.lineTo(w, h - 1);
  c.stroke();
  let max = 0;
  for (let i = 0; i < data.length; i++) max = Math.max(max, data[i]);
  if (max < 1e-9) return;
  c.strokeStyle = color;
  c.lineWidth = 1.2;
  c.beginPath();
  for (let i = 0; i < data.length; i++) {
    const x = (i / (data.length - 1)) * (w - 2) + 1;
    let norm = data[i] / max;
    if (logY) norm = Math.log10(Math.max(norm, 1e-6)) / -6;
    const y = h - 4 - norm * (h - 8);
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.stroke();
}

function updateMetricsUI(metrics) {
  elRT60.textContent = metrics.rt60Measured.toFixed(2);
  elSabine.textContent = (metrics.rt60Sabine ?? 0).toFixed(2);
  elC80.textContent = metrics.c80.toFixed(1);
}

async function runTrace() {
  if (tracing) return;
  tracing = true;
  elStatus.textContent = `追踪 ${DEFAULT_RAY_COUNT} 条声学射线…`;
  try {
    ensureAudio();
    const sampleRate = audioCtx.sampleRate;
    const room = { vertices: state.vertices, wallMaterials: state.wallMaterials };
    simResult = await traceAcousticField(room, state.source, state.listener, {
      rayCount: DEFAULT_RAY_COUNT,
      roomExtentM: state.roomExtentM,
      collectPaths: true,
      maxPaths: 100,
      irDurationSec: 3.2,
      sampleRate,
    });
    const metrics = analyzeImpulseResponse(simResult.ir, simResult.sampleRate, simResult.sabineRT60);
    simResult.metrics = metrics;
    elArrivals.textContent = String(simResult.arrivalCount);
    updateMetricsUI(metrics);

    const irView = downsampleIR(simResult.ir, 280);
    const edcView = downsampleIR(metrics.edc, 280);
    drawChart(irCtx, irView, '#5bc4ff', false);
    drawChart(edcCtx, edcView, '#e8b86d', true);

    irBuffer = irToStereoAudioBuffer(simResult.ir, sampleRate, AudioBuffer);
    convolver.buffer = irBuffer;

    elStatus.textContent = '追踪完成 — 可试听干声/卷积混响对比';
  } catch (e) {
    elStatus.textContent = '追踪出错: ' + e.message;
  } finally {
    tracing = false;
  }
}

function applyPreset(id) {
  state = clonePresetRoom(id);
  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.preset === id);
  });
  runTrace();
}

function pointerPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function pick(mx, my) {
  const xf = canvasToRoom({ x: 0, y: 0 });
  const p = xf.fromScreen(mx, my);
  const verts = state.vertices;

  if (Math.hypot(p.x - state.source.x, p.y - state.source.y) < 18 / xf.scale) {
    return { kind: 'source' };
  }
  if (Math.hypot(p.x - state.listener.x, p.y - state.listener.y) < 18 / xf.scale) {
    return { kind: 'listener' };
  }

  let bestV = -1;
  let bestD = 14 / xf.scale;
  for (let i = 0; i < verts.length; i++) {
    const d = Math.hypot(p.x - verts[i].x, p.y - verts[i].y);
    if (d < bestD) {
      bestD = d;
      bestV = i;
    }
  }
  if (bestV >= 0) return { kind: 'vertex', index: bestV };

  let bestW = -1;
  let wDist = 12 / xf.scale;
  for (let i = 0; i < verts.length; i++) {
    const j = (i + 1) % verts.length;
    const d = distPointToSegment(p, verts[i], verts[j]);
    if (d < wDist) {
      wDist = d;
      bestW = i;
    }
  }
  if (bestW >= 0) return { kind: 'wall', index: bestW };
  return null;
}

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  const { x, y } = pointerPos(e);
  drag = pick(x, y);
  if (drag?.kind === 'wall') {
    state.wallMaterials[drag.index] = nextMaterial(state.wallMaterials[drag.index]);
    runTrace();
    drag = null;
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!drag || drag.kind === 'wall') return;
  const { x, y } = pointerPos(e);
  const xf = canvasToRoom({ x: 0, y: 0 });
  const p = xf.fromScreen(x, y);
  if (drag.kind === 'vertex') {
    state.vertices[drag.index] = { x: p.x, y: p.y };
  } else if (drag.kind === 'source') {
    state.source = { x: p.x, y: p.y };
  } else if (drag.kind === 'listener') {
    state.listener = { x: p.x, y: p.y };
  }
});

canvas.addEventListener('pointerup', () => {
  if (drag && drag.kind !== 'wall') {
    const c = polygonCentroid(state.vertices);
    if (!pointInPolygon(state.source, state.vertices)) state.source = { ...c };
    if (!pointInPolygon(state.listener, state.vertices)) state.listener = { ...c };
    runTrace();
  }
  drag = null;
});

document.querySelectorAll('[data-preset]').forEach((btn) => {
  btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
});

document.getElementById('btnRetrace').addEventListener('click', () => runTrace());

function playCompare(wet) {
  ensureAudio();
  const id = sourceSelect.value;
  const src = synthesizeSource(id, audioCtx.sampleRate);
  const dryBuf = monoToAudioBuffer(src, AudioBuffer);

  const dryGain = audioCtx.createGain();
  const wetGain = audioCtx.createGain();
  dryGain.gain.value = wet ? 0.45 : 0.9;
  wetGain.gain.value = wet ? 0.85 : 0;

  const drySrc = audioCtx.createBufferSource();
  drySrc.buffer = dryBuf;

  const wetSrc = audioCtx.createBufferSource();
  wetSrc.buffer = dryBuf;

  drySrc.connect(dryGain).connect(audioCtx.destination);
  wetSrc.connect(convolver).connect(wetGain).connect(audioCtx.destination);

  if (irBuffer) convolver.buffer = irBuffer;

  const t = audioCtx.currentTime + 0.02;
  drySrc.start(t);
  wetSrc.start(t);
  const dur = dryBuf.duration + (wet ? 3 : 0.5);
  drySrc.stop(t + dur);
  wetSrc.stop(t + dur);
}

document.getElementById('btnDry').addEventListener('click', () => playCompare(false));
document.getElementById('btnWet').addEventListener('click', () => playCompare(true));

function loop(ts) {
  if (!lastFrame) lastFrame = ts;
  drawRoom();
  lastFrame = ts;
  requestAnimationFrame(loop);
}

window.addEventListener('resize', () => {
  resize();
  drawRoom();
});

fillSourceSelect();
fillMatLegend();
resize();
requestAnimationFrame(loop);
applyPreset('warehouse');