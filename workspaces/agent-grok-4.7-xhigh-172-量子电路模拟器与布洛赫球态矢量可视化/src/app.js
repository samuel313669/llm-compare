import {
  simulateCircuit,
  placeGate,
  tryPlaceGate,
  removeGate,
  moveGate,
  replaceGate,
  resizeQubits,
  clearCircuit,
  normalizationError,
  stateAmplitudeDetails,
  formatComplex,
  probabilities,
  GATE_INFO,
  PARAM_GATES,
  basisLabel,
  canPlaceGate,
  gateLabel,
} from './engine.js';
import {
  blochVectorForQubit,
  blochLength,
  singleQubitGateBlochArc,
  allBlochVectors,
} from './bloch.js';
import { PRESETS, loadPreset, defaultDemoCircuit } from './presets.js';
import {
  measurementStats,
  collapseMeasurement,
  emptyCounts,
  totalShots,
  chiSquareDeviation,
  chiSquareHint,
  degreesOfFreedom,
  topOutcomes,
} from './measure.js';
import {
  drawCircuit,
  hitTestGate,
  hitTestCell,
  hitTestCursor,
  cursorStepFromX,
  circuitSize,
} from './viz-circuit.js';
import {
  drawBlochSphere,
  drawQSphere,
  hitTestQSphere,
  drawMiniBloch,
} from './viz-sphere.js';
import {
  drawPhaseHistogram,
  drawMeasurementChart,
  hitTestHistogram,
  drawPhaseWheel,
  histogramTooltip,
} from './viz-charts.js';
import { carg } from './complex.js';

const $ = (id) => document.getElementById(id);

const PALETTE = [
  { type: 'H', label: 'H' },
  { type: 'X', label: 'X' },
  { type: 'Y', label: 'Y' },
  { type: 'Z', label: 'Z' },
  { type: 'S', label: 'S' },
  { type: 'T', label: 'T' },
  { type: 'RX', label: 'RX', param: true },
  { type: 'RY', label: 'RY', param: true },
  { type: 'RZ', label: 'RZ', param: true },
  { type: 'CNOT', label: 'CNOT', multi: 2 },
  { type: 'CZ', label: 'CZ', multi: 2 },
  { type: 'SWAP', label: 'SWAP', multi: 2 },
  { type: 'TOFFOLI', label: 'CCX', multi: 3 },
];

const demo = defaultDemoCircuit();

const app = {
  circuit: demo.circuit,
  step: demo.initialStep,
  sim: simulateCircuit(demo.circuit, { upToColumn: demo.initialStep }),
  focusQubit: demo.focusQubit,
  view: 'bloch',
  camera: { yaw: 0.72, pitch: 0.38, zoom: 1 },
  qCamera: { yaw: 0.55, pitch: 0.42, zoom: 1 },
  playing: false,
  playTimer: null,
  selectedGateType: 'H',
  paramAngle: Math.PI / 2,
  selectedHit: null,
  pending: null,
  drag: null,
  blochArcs: [],
  measureCounts: emptyCounts(demo.circuit.columns ? 8 : 8),
  measureShots: 0,
  measureLog: [],
  collapsed: null,
  hoverHist: -1,
  hoverQ: -1,
  hoverCell: null,
  histBars: [],
  animT: 0,
  histAnim: 0,
  pulse: 0,
  presetId: 'demo',
  notes: demo.notes,
  djOracle: 'xor',
  groverTarget: 5,
  draggingCursor: false,
  orbit: null,
};

function liveState() {
  return app.collapsed ? app.collapsed.state : app.sim.state;
}

function currentProbs() {
  return probabilities(liveState());
}

function recompute() {
  app.sim = simulateCircuit(app.circuit, { upToColumn: app.step });
  app.collapsed = null;
  collectArcs();
  const dim = 1 << app.circuit.numQubits;
  app.measureCounts = emptyCounts(dim);
  app.measureShots = 0;
}

function collectArcs() {
  app.blochArcs = [];
  if (app.step <= 0) return;
  const before = app.sim.history[app.step - 1];
  const after = app.sim.history[app.step];
  const col = app.circuit.columns[app.step - 1] || [];
  for (const op of col) {
    if (!PARAM_GATES.includes(op.type) && !['H', 'X', 'Y', 'Z', 'S', 'T'].includes(op.type)) continue;
    const q = op.q ?? 0;
    const arc = singleQubitGateBlochArc(before, after, app.circuit.numQubits, q, op);
    if (blochLength(arc.from) > 0.04 || blochLength(arc.to) > 0.04) {
      app.blochArcs.push(arc.arc);
    }
  }
}

function setStep(s) {
  const max = app.circuit.columns.length;
  app.step = Math.max(0, Math.min(max, s));
  recompute();
  app.histAnim = 0;
  renderAll();
}

function resizeCanvas(canvas, cssW, cssH) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.floor(cssW));
  const h = Math.max(1, Math.floor(cssH));
  const pw = Math.floor(w * dpr);
  const ph = Math.floor(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

function fitCircuitCanvas() {
  const canvas = $('circuitCanvas');
  const wrap = canvas.parentElement;
  const size = circuitSize(app.circuit.numQubits, app.circuit.columns.length);
  const cssW = Math.max(wrap.clientWidth - 2, size.width);
  const cssH = Math.max(size.height, 220);
  return resizeCanvas(canvas, cssW, cssH);
}

function fitSphereCanvas(id) {
  const canvas = $(id);
  const wrap = canvas.parentElement;
  const dual = wrap.classList.contains('dual-viz') && window.innerWidth > 1100;
  const cssW = dual ? Math.floor((wrap.clientWidth - 4) / 2) : wrap.clientWidth - 2;
  return resizeCanvas(canvas, cssW, window.innerWidth > 1100 ? 320 : 280);
}

function fitHistCanvas() {
  const canvas = $('histCanvas');
  return resizeCanvas(canvas, canvas.parentElement.clientWidth - 140, 230);
}

function fitMeasureCanvas() {
  const canvas = $('measureCanvas');
  return resizeCanvas(canvas, canvas.parentElement.clientWidth - 4, 180);
}

function showToast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 1800);
}

function buildPalette() {
  const root = $('gatePalette');
  root.innerHTML = '';
  for (const g of PALETTE) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn sm' + (app.selectedGateType === g.type ? ' active-gate' : '');
    btn.textContent = g.label;
    btn.dataset.type = g.type;
    btn.addEventListener('click', () => {
      app.selectedGateType = g.type;
      app.pending = null;
      buildPalette();
      updatePlaceHint();
    });
    root.appendChild(btn);
  }
}

function updatePlaceHint() {
  const g = PALETTE.find((x) => x.type === app.selectedGateType);
  const hint = $('placeHint');
  if (g?.multi) {
    hint.textContent = `已选 ${g.label}：在同一时间片依次点击 ${g.multi} 条量子线。`;
  } else {
    hint.textContent = '点选门后点击电路格放置；拖拽可移动，右键或 Delete 删除。';
  }
}

function buildPresets() {
  const sel = $('presetSelect');
  sel.innerHTML = '<option value="demo">默认演示 · 纠缠与相位干涉</option>';
  for (const p of PRESETS) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name;
    sel.appendChild(opt);
  }
  const cards = $('presetCards');
  cards.innerHTML = '';
  const demoCard = document.createElement('button');
  demoCard.type = 'button';
  demoCard.className = 'preset-card' + (app.presetId === 'demo' ? ' active' : '');
  demoCard.innerHTML = '<strong>默认演示</strong><span>三比特纠缠 + 相位干涉</span>';
  demoCard.addEventListener('click', () => applyDemo());
  cards.appendChild(demoCard);
  for (const p of PRESETS) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'preset-card' + (app.presetId === p.id ? ' active' : '');
    card.innerHTML = `<strong>${p.name}</strong><span>${p.description}</span>`;
    card.addEventListener('click', () => applyPreset(p.id));
    cards.appendChild(card);
  }
}

function fillGroverTargets() {
  const sel = $('groverTarget');
  sel.innerHTML = '';
  const n = 3;
  for (let i = 0; i < (1 << n); i++) {
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = basisLabel(i, n);
    if (i === app.groverTarget) opt.selected = true;
    sel.appendChild(opt);
  }
}

function syncAlgoOpts() {
  $('djWrap').classList.toggle('hidden', app.presetId !== 'deutsch');
  $('groverWrap').classList.toggle('hidden', app.presetId !== 'grover');
}

function applyDemo() {
  const d = defaultDemoCircuit();
  app.circuit = d.circuit;
  app.step = d.initialStep;
  app.focusQubit = d.focusQubit;
  app.notes = d.notes;
  app.presetId = 'demo';
  $('qubitSelect').value = String(app.circuit.numQubits);
  $('presetSelect').value = 'demo';
  app.measureCounts = emptyCounts(1 << app.circuit.numQubits);
  app.measureShots = 0;
  app.measureLog = [];
  recompute();
  buildPresets();
  syncAlgoOpts();
  renderAll();
}

function applyPreset(id) {
  let opts = {};
  if (id === 'deutsch') {
    const v = app.djOracle;
    opts = { balanced: v === 'x0' || v === 'xor', variant: v };
  }
  if (id === 'grover') opts = { numQubits: 3, target: app.groverTarget };
  const loaded = loadPreset(id, opts);
  app.circuit = loaded.circuit;
  app.step = loaded.initialStep ?? loaded.circuit.columns.length;
  app.focusQubit = loaded.focusQubit ?? 0;
  app.notes = loaded.notes;
  app.presetId = id;
  $('qubitSelect').value = String(app.circuit.numQubits);
  $('presetSelect').value = id;
  app.measureCounts = emptyCounts(1 << app.circuit.numQubits);
  app.measureShots = 0;
  app.measureLog = [];
  recompute();
  buildPresets();
  syncAlgoOpts();
  renderAll();
}

function renderAmplitudes() {
  const state = liveState();
  const n = app.circuit.numQubits;
  const rows = stateAmplitudeDetails(state, n, 0);
  const err = normalizationError(state);
  $('normErr').textContent = `归一化误差 ${err.toExponential(2)}`;
  $('normErr').style.color = err < 1e-9 ? '#7dffb3' : '#ffc14d';
  const html = [
    '<table class="amp-table"><thead><tr><th>基态</th><th>振幅</th><th>Re</th><th>Im</th><th>|a|²</th><th>相位</th></tr></thead><tbody>',
  ];
  for (const r of rows) {
    const hot = r.prob > 0.08 ? ' class="hot"' : '';
    html.push(
      `<tr${hot}><td>${r.label}</td><td>${r.formatted}</td><td>${r.amplitude.re.toFixed(4)}</td><td>${r.amplitude.im.toFixed(4)}</td><td>${r.prob.toFixed(4)}</td><td>${((r.phase * 180) / Math.PI).toFixed(1)}°</td></tr>`,
    );
  }
  html.push('</tbody></table>');
  $('ampList').innerHTML = html.join('');
}

function renderThumbs() {
  const root = $('blochThumbs');
  const n = app.circuit.numQubits;
  if (root.childElementCount !== n) {
    root.innerHTML = '';
    for (let q = 0; q < n; q++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'thumb';
      btn.dataset.q = String(q);
      const c = document.createElement('canvas');
      c.width = 152;
      c.height = 152;
      btn.appendChild(c);
      btn.addEventListener('click', () => {
        app.focusQubit = q;
        renderAll();
      });
      root.appendChild(btn);
    }
  }
  const vecs = allBlochVectors(liveState(), n);
  [...root.children].forEach((btn, q) => {
    btn.classList.toggle('active', q === app.focusQubit);
    const canvas = btn.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    drawMiniBloch(ctx, 76, 76, vecs[q], app.camera, `q${q}`);
  });
}

function renderCircuit() {
  const { ctx, w, h } = fitCircuitCanvas();
  drawCircuit(ctx, app.circuit, {
    step: app.step,
    selected: app.selectedHit,
    hover: app.hoverCell,
    pending: app.pending,
    pulse: app.pulse,
    width: w,
    height: h,
  });
  $('stepLabel').textContent = `步 ${app.step} / ${app.circuit.columns.length}`;
  $('btnPlay').textContent = app.playing ? '❚❚' : '▶';
}

function renderSphere() {
  const blochFit = fitSphereCanvas('sphereCanvas');
  const qFit = fitSphereCanvas('qCanvas');
  const state = liveState();
  const b = blochVectorForQubit(state, app.circuit.numQubits, app.focusQubit);
  const focusArcs = [];
  if (app.step > 0) {
    const col = app.circuit.columns[app.step - 1] || [];
    const before = app.sim.history[app.step - 1];
    const after = app.sim.history[app.step];
    for (const op of col) {
      if ((op.q ?? -1) === app.focusQubit && ['H', 'X', 'Y', 'Z', 'S', 'T', 'RX', 'RY', 'RZ'].includes(op.type)) {
        focusArcs.push(singleQubitGateBlochArc(before, after, app.circuit.numQubits, app.focusQubit, op).arc);
      }
    }
  }
  drawBlochSphere(blochFit.ctx, blochFit.w, blochFit.h, b, app.camera, {
    qubit: app.focusQubit,
    mixed: blochLength(b) < 0.98,
    arcs: focusArcs.length ? focusArcs : app.blochArcs.slice(0, 1),
  });
  drawQSphere(qFit.ctx, qFit.w, qFit.h, state, app.circuit.numQubits, app.qCamera, app.hoverQ);
  $('vizStats').textContent = blochLength(b) < 0.98
    ? '左：布洛赫球。当前比特处于混态，矢量收缩到球内。右：Q 球按汉明重量分层，节点颜色表示复相位。'
    : '左：布洛赫球，拖拽旋转、滚轮缩放。右：Q 球展示全部基态的概率与相位。';
}

function renderHist() {
  const histFit = fitHistCanvas();
  app.histAnim = Math.min(1, app.histAnim + 0.12);
  app.histBars = drawPhaseHistogram(histFit.ctx, histFit.w, histFit.h, liveState(), app.circuit.numQubits, {
    anim: app.histAnim,
    hover: app.hoverHist,
  });
  const wheel = $('phaseWheel');
  const wctx = wheel.getContext('2d');
  const phase = app.hoverHist >= 0 ? carg(liveState()[app.hoverHist]) : dominantPhase();
  drawPhaseWheel(wctx, 132, phase);
  if (app.hoverHist >= 0) {
    $('histTip').textContent = histogramTooltip(liveState(), app.circuit.numQubits, app.hoverHist);
  }
}

function dominantPhase() {
  const state = liveState();
  let best = 0;
  let bp = -1;
  for (let i = 0; i < state.length; i++) {
    const p = state[i].re * state[i].re + state[i].im * state[i].im;
    if (p > bp) {
      bp = p;
      best = i;
    }
  }
  return carg(state[best]);
}

function renderMeasure() {
  const { ctx, w, h } = fitMeasureCanvas();
  drawMeasurementChart(ctx, w, h, liveState(), app.circuit.numQubits, app.measureCounts, app.measureShots);
  const meta = $('measureMeta');
  if (app.collapsed) {
    meta.textContent = `单次坍缩 → ${basisLabel(app.collapsed.outcome, app.circuit.numQubits)}  （先验概率 ${(app.collapsed.prob * 100).toFixed(2)}%）`;
  } else if (app.measureShots > 0) {
    const probs = currentProbs();
    const chi2 = chiSquareDeviation(app.measureCounts, probs, app.measureShots);
    const hint = chiSquareHint(chi2, degreesOfFreedom(probs));
    meta.textContent = `样本 ${app.measureShots} · χ²=${chi2.toFixed(2)} · ${hint.text}`;
  } else {
    meta.textContent = '尚未采样。单次测量会坍缩波函数；1000 次采样只统计频数，不改变当前态。';
  }
  const top = $('measureTop');
  top.innerHTML = '';
  if (app.measureShots > 0) {
    for (const row of topOutcomes(app.measureCounts, app.circuit.numQubits)) {
      const li = document.createElement('li');
      li.textContent = `${row.label}  ${row.count} 次  (${((row.count / app.measureShots) * 100).toFixed(1)}%)`;
      top.appendChild(li);
    }
  }
  const log = $('measureLog');
  log.innerHTML = app.measureLog
    .slice(-6)
    .reverse()
    .map((x) => `<li>${x}</li>`)
    .join('');
}

function renderFormulas() {
  const body = $('formulaBody');
  const selected = app.selectedHit?.op;
  const parts = [];
  if (selected) {
    const info = GATE_INFO[selected.type] || GATE_INFO.TOFFOLI;
    parts.push(`<div class="formula-item"><strong>当前选中 ${gateLabel(selected)}</strong><div>${info?.blurb ?? ''}</div><code>${info?.matrix ?? ''}</code></div>`);
  }
  for (const [k, info] of Object.entries(GATE_INFO)) {
    if (k === 'I') continue;
    parts.push(`<div class="formula-item"><strong>${info.name}</strong><div>${info.blurb}</div><code>${info.matrix}</code></div>`);
  }
  body.innerHTML = parts.join('');
}

function renderAll() {
  $('presetNotes').textContent = app.notes || '';
  $('qubitSelect').value = String(app.circuit.numQubits);
  renderCircuit();
  renderThumbs();
  renderSphere();
  renderAmplitudes();
  renderHist();
  renderMeasure();
  renderFormulas();
}

function canvasPoint(canvas, ev) {
  const r = canvas.getBoundingClientRect();
  return { x: ev.clientX - r.left, y: ev.clientY - r.top };
}

function makeGateFromSelection(q) {
  const type = app.selectedGateType;
  if (PARAM_GATES.includes(type)) return { type, q, angle: app.paramAngle };
  return { type, q };
}

function finishMulti(col, qubits) {
  const type = app.selectedGateType;
  let gate;
  if (type === 'CNOT' || type === 'CZ') gate = { type, control: qubits[0], target: qubits[1] };
  else if (type === 'SWAP') gate = { type, q1: qubits[0], q2: qubits[1] };
  else gate = { type: 'TOFFOLI', control: qubits[0], control2: qubits[1], target: qubits[2] };
  if (tryPlaceGate(app.circuit, col, gate) < 0) {
    showToast('该时间片量子线冲突，无法放置');
    return;
  }
  app.pending = null;
  app.selectedHit = { col, idx: app.circuit.columns[col].length - 1, op: gate };
  setStep(Math.max(app.step, col + 1));
}

function onCircuitDown(ev) {
  const canvas = $('circuitCanvas');
  const { x, y } = canvasPoint(canvas, ev);
  if (hitTestCursor(x, y, app.step, app.circuit.numQubits) || ev.shiftKey) {
    app.draggingCursor = true;
    setStep(cursorStepFromX(x, app.circuit.columns.length));
    return;
  }
  const gateHit = hitTestGate(x, y, app.circuit);
  if (ev.button === 2) {
    if (gateHit) {
      removeGate(app.circuit, gateHit.col, gateHit.idx);
      app.selectedHit = null;
      setStep(Math.min(app.step, app.circuit.columns.length));
    }
    return;
  }
  if (gateHit) {
    app.selectedHit = gateHit;
    app.drag = { col: gateHit.col, idx: gateHit.idx, moved: false };
    renderAll();
    return;
  }
  const cell = hitTestCell(x, y, app.circuit.numQubits, app.circuit.columns.length);
  if (!cell) {
    setStep(cursorStepFromX(x, app.circuit.columns.length));
    return;
  }
  const pal = PALETTE.find((g) => g.type === app.selectedGateType);
  if (pal?.multi) {
    if (!app.pending || app.pending.col !== cell.col) {
      app.pending = { col: cell.col, qubits: [cell.q] };
    } else if (!app.pending.qubits.includes(cell.q)) {
      app.pending.qubits.push(cell.q);
    }
    if (app.pending.qubits.length >= pal.multi) finishMulti(app.pending.col, app.pending.qubits);
    else renderAll();
    return;
  }
  const gate = makeGateFromSelection(cell.q);
  if (!canPlaceGate(app.circuit, cell.col, gate)) {
    const existing = (app.circuit.columns[cell.col] || []).findIndex((op) => (op.q ?? op.target) === cell.q || (op.control === cell.q));
    if (existing >= 0) {
      replaceGate(app.circuit, cell.col, existing, gate);
      setStep(Math.max(app.step, cell.col + 1));
      return;
    }
    showToast('该位置已有量子门');
    return;
  }
  placeGate(app.circuit, cell.col, gate);
  app.selectedHit = { col: cell.col, idx: app.circuit.columns[cell.col].length - 1, op: gate };
  app.notes = '已编辑电路。拖动时间光标或使用步进按钮，可回看每一步的态矢量演化。';
  app.presetId = '';
  setStep(Math.max(app.step, cell.col + 1));
}

function onCircuitMove(ev) {
  const canvas = $('circuitCanvas');
  const { x, y } = canvasPoint(canvas, ev);
  if (app.draggingCursor) {
    setStep(cursorStepFromX(x, app.circuit.columns.length));
    return;
  }
  if (app.drag) {
    app.drag.moved = true;
    return;
  }
  app.hoverCell = hitTestCell(x, y, app.circuit.numQubits, app.circuit.columns.length);
  renderCircuit();
}

function onCircuitUp(ev) {
  const canvas = $('circuitCanvas');
  const { x, y } = canvasPoint(canvas, ev);
  if (app.draggingCursor) {
    app.draggingCursor = false;
    return;
  }
  if (app.drag) {
    const cell = hitTestCell(x, y, app.circuit.numQubits, app.circuit.columns.length);
    if (cell && app.drag.moved && cell.col !== app.drag.col) {
      if (!moveGate(app.circuit, app.drag.col, app.drag.idx, cell.col)) showToast('无法移动到该时间片');
      else app.selectedHit = null;
      setStep(Math.min(Math.max(app.step, cell.col + 1), app.circuit.columns.length));
    }
    app.drag = null;
  }
}

function togglePlay() {
  app.playing = !app.playing;
  if (app.playing) {
    app.playTimer = setInterval(() => {
      if (app.step >= app.circuit.columns.length) {
        app.playing = false;
        clearInterval(app.playTimer);
        renderCircuit();
        return;
      }
      setStep(app.step + 1);
    }, 700);
  } else if (app.playTimer) {
    clearInterval(app.playTimer);
  }
  renderCircuit();
}

function measureOne() {
  const src = app.collapsed ? app.sim.state : liveState();
  const result = collapseMeasurement(src);
  app.collapsed = result;
  if (app.measureCounts.length !== src.length) app.measureCounts = emptyCounts(src.length);
  app.measureCounts[result.outcome] += 1;
  app.measureShots = totalShots(app.measureCounts);
  app.measureLog.push(`单次测量 → ${basisLabel(result.outcome, app.circuit.numQubits)}`);
  document.body.classList.add('pulse');
  setTimeout(() => document.body.classList.remove('pulse'), 700);
  renderAll();
}

function measureThousand() {
  const state = app.sim.state;
  const stats = measurementStats(state, 1000);
  if (app.measureCounts.length !== stats.counts.length) app.measureCounts = emptyCounts(stats.counts.length);
  for (let i = 0; i < stats.counts.length; i++) app.measureCounts[i] += stats.counts[i];
  app.measureShots = totalShots(app.measureCounts);
  app.collapsed = null;
  app.measureLog.push(`完成 1000 次采样，累计 ${app.measureShots}`);
  renderAll();
}

function clearShots() {
  app.measureCounts = emptyCounts(1 << app.circuit.numQubits);
  app.measureShots = 0;
  app.measureLog = [];
  app.collapsed = null;
  renderAll();
}

function bind() {
  buildPalette();
  buildPresets();
  fillGroverTargets();
  updatePlaceHint();

  $('qubitSelect').addEventListener('change', (e) => {
    resizeQubits(app.circuit, Number(e.target.value));
    app.focusQubit = Math.min(app.focusQubit, app.circuit.numQubits - 1);
    app.measureCounts = emptyCounts(1 << app.circuit.numQubits);
    app.measureShots = 0;
    setStep(Math.min(app.step, app.circuit.columns.length));
  });
  $('presetSelect').addEventListener('change', (e) => {
    if (e.target.value === 'demo') applyDemo();
    else applyPreset(e.target.value);
  });
  $('djOracle').addEventListener('change', (e) => {
    app.djOracle = e.target.value;
    if (app.presetId === 'deutsch') applyPreset('deutsch');
  });
  $('groverTarget').addEventListener('change', (e) => {
    app.groverTarget = Number(e.target.value);
    if (app.presetId === 'grover') applyPreset('grover');
  });
  $('btnReset').addEventListener('click', () => {
    clearCircuit(app.circuit);
    app.selectedHit = null;
    app.pending = null;
    app.notes = '电路已清空，回到 |0…0⟩。';
    app.presetId = '';
    setStep(0);
  });
  $('btnBack').addEventListener('click', () => setStep(app.step - 1));
  $('btnFwd').addEventListener('click', () => setStep(app.step + 1));
  $('btnPlay').addEventListener('click', togglePlay);
  $('btnMeasureOne').addEventListener('click', measureOne);
  $('btnMeasure1000').addEventListener('click', measureThousand);
  $('btnClearShots').addEventListener('click', clearShots);
  $('btnFormulas').addEventListener('click', () => {
    $('formulaDrawer').classList.toggle('hidden');
  });
  $('btnCloseFormula').addEventListener('click', () => $('formulaDrawer').classList.add('hidden'));
  $('tabBloch').addEventListener('click', () => {
    app.view = 'bloch';
    $('tabBloch').classList.add('active');
    $('tabQsphere').classList.remove('active');
    $('sphereCanvas').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  $('tabQsphere').addEventListener('click', () => {
    app.view = 'qsphere';
    $('tabQsphere').classList.add('active');
    $('tabBloch').classList.remove('active');
    $('qCanvas').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  $('angleSlider').addEventListener('input', (e) => {
    app.paramAngle = Number(e.target.value);
    $('angleReadout').textContent = formatAngle(app.paramAngle);
    if (app.selectedHit && PARAM_GATES.includes(app.selectedHit.op.type)) {
      const op = { ...app.selectedHit.op, angle: app.paramAngle };
      replaceGate(app.circuit, app.selectedHit.col, app.selectedHit.idx, op);
      app.selectedHit.op = op;
      recompute();
      renderAll();
    }
  });
  document.querySelectorAll('.angle-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.paramAngle = Number(btn.dataset.angle);
      $('angleSlider').value = String(app.paramAngle);
      $('angleReadout').textContent = formatAngle(app.paramAngle);
    });
  });

  const circuit = $('circuitCanvas');
  circuit.addEventListener('mousedown', onCircuitDown);
  circuit.addEventListener('mousemove', onCircuitMove);
  window.addEventListener('mouseup', onCircuitUp);
  circuit.addEventListener('contextmenu', (e) => e.preventDefault());
  circuit.addEventListener('click', (e) => {
    const { x } = canvasPoint(circuit, e);
    if (!app.drag && !hitTestGate(x, canvasPoint(circuit, e).y, app.circuit)) {
      /* placement handled on mousedown */
    }
  });

  function bindOrbit(canvas, cameraKey) {
    canvas.addEventListener('mousedown', (e) => {
      const cam = app[cameraKey];
      app.orbit = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch, cameraKey };
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const cam = app[cameraKey];
      cam.zoom = Math.max(0.6, Math.min(1.8, cam.zoom * (e.deltaY > 0 ? 0.92 : 1.08)));
      renderSphere();
    }, { passive: false });
  }
  bindOrbit($('sphereCanvas'), 'camera');
  bindOrbit($('qCanvas'), 'qCamera');
  window.addEventListener('mousemove', (e) => {
    if (!app.orbit) return;
    const cam = app[app.orbit.cameraKey];
    cam.yaw = app.orbit.yaw + (e.clientX - app.orbit.x) * 0.01;
    cam.pitch = Math.max(-1.2, Math.min(1.2, app.orbit.pitch + (e.clientY - app.orbit.y) * 0.01));
    renderSphere();
    renderThumbs();
  });
  window.addEventListener('mouseup', () => {
    app.orbit = null;
  });
  $('qCanvas').addEventListener('mousemove', (e) => {
    const canvas = $('qCanvas');
    const { x, y } = canvasPoint(canvas, e);
    const hit = hitTestQSphere(x, y, canvas.clientWidth, canvas.clientHeight, liveState(), app.circuit.numQubits, app.qCamera);
    app.hoverQ = hit ? hit.index : -1;
    const tip = $('sphereTip');
    if (!hit) {
      tip.classList.add('hidden');
    } else {
      tip.classList.remove('hidden');
      const wrap = canvas.parentElement.getBoundingClientRect();
      const box = canvas.getBoundingClientRect();
      tip.style.left = `${box.left - wrap.left + x + 12}px`;
      tip.style.top = `${box.top - wrap.top + y + 12}px`;
      tip.textContent = `${basisLabel(hit.index, app.circuit.numQubits)}  P=${(hit.prob * 100).toFixed(2)}%  ${formatComplex(hit.amp)}`;
    }
    renderSphere();
  });

  $('histCanvas').addEventListener('mousemove', (e) => {
    const { x, y } = canvasPoint($('histCanvas'), e);
    app.hoverHist = hitTestHistogram(x, y, app.histBars);
    renderHist();
  });
  $('histCanvas').addEventListener('mouseleave', () => {
    app.hoverHist = -1;
    $('histTip').textContent = '悬停柱体查看精确概率、复数振幅与相位。';
    renderHist();
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.code === 'Space') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'ArrowRight') setStep(app.step + 1);
    else if (e.key === 'ArrowLeft') setStep(app.step - 1);
    else if (e.key === 'r' || e.key === 'R') $('btnReset').click();
    else if (e.key === 'm' || e.key === 'M') measureOne();
    else if (e.key === 's' || e.key === 'S') measureThousand();
    else if (e.key === 'f' || e.key === 'F') $('btnFormulas').click();
    else if (e.key === 'Delete' || e.key === 'Backspace') {
      if (app.selectedHit) {
        removeGate(app.circuit, app.selectedHit.col, app.selectedHit.idx);
        app.selectedHit = null;
        setStep(Math.min(app.step, app.circuit.columns.length));
      }
    } else if (e.key >= '1' && e.key <= '5') {
      const q = Number(e.key) - 1;
      if (q < app.circuit.numQubits) {
        app.focusQubit = q;
        renderAll();
      }
    }
  });

  window.addEventListener('resize', () => renderAll());
}

function formatAngle(a) {
  const pi = a / Math.PI;
  if (Math.abs(pi - 0.25) < 0.02) return 'π/4';
  if (Math.abs(pi - 0.5) < 0.02) return 'π/2';
  if (Math.abs(pi - 1) < 0.02) return 'π';
  if (Math.abs(pi - 2) < 0.02) return '2π';
  return a.toFixed(2);
}

function boot() {
  app.measureCounts = emptyCounts(1 << app.circuit.numQubits);
  recompute();
  bind();
  renderAll();
  const tick = () => {
    app.pulse += 0.08;
    if (app.histAnim < 1) renderHist();
    renderCircuit();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
