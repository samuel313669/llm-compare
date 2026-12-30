import {
  createCircuit,
  simulateCircuit,
  placeGate,
  removeGate,
  clearCircuit,
  resizeQubits,
  normalizationError,
  stateAmplitudeDetails,
  formatComplex,
  measureOnce,
  probabilities,
  GATE_INFO,
  applyColumn,
  cloneState,
  emptyState,
} from './engine.js';
import { singleQubitGateBlochArc } from './bloch.js';
import { PRESETS, loadPreset, defaultDemoCircuit } from './presets.js';
import { measurementStats, createRng, runMeasurements } from './measure.js';
import { drawCircuit, hitTestGate, hitTestColumn, COL_W, rowY } from './viz-circuit.js';
import { drawBlochSphere, drawQSphere, hitTestQSphere } from './viz-sphere.js';
import { drawPhaseHistogram, setupPhaseLegend, drawMeasurementChart, hitTestHistogram } from './viz-charts.js';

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
  { type: 'CNOT', label: 'CNOT', multi: true },
  { type: 'CZ', label: 'CZ', multi: true },
  { type: 'SWAP', label: 'SWAP', multi: true },
  { type: 'TOFFOLI', label: 'CCX', multi: true },
];

const app = {
  circuit: createCircuit(2),
  step: 0,
  sim: simulateCircuit(createCircuit(2)),
  focusQubit: 0,
  view: 'bloch',
  camera: { yaw: 0.7, pitch: 0.35, zoom: 1 },
  playing: false,
  playTimer: null,
  selectedGateType: 'H',
  paramAngle: Math.PI / 2,
  selectedHit: null,
  drag: null,
  blochArcs: [],
  measureCounts: null,
  measureShots: 0,
  hoverHist: null,
  hoverQ: null,
  animT: 0,
  djBalanced: false,
  groverTarget: 3,
};

function recompute() {
  app.sim = simulateCircuit(app.circuit, { upToColumn: app.step });
}

function setStep(s) {
  const max = app.circuit.columns.length;
  app.step = Math.max(0, Math.min(max, s));
  recompute();
  renderAll();
}

function applyPreset(id) {
  const opts = id === 'deutsch' ? { balanced: app.djBalanced } : {};
  const loaded = loadPreset(id, opts);
  app.circuit = loaded.circuit;
  app.step = loaded.initialStep ?? app.circuit.columns.length;
  app.focusQubit = loaded.focusQubit ?? 0;
  app.blochArcs = [];
  app.measureCounts = null;
  app.measureShots = 0;
  $('presetNotes').textContent = loaded.notes || loaded.preset.description;
  $('presetSelect').value = id;
  document.querySelectorAll('.pcard').forEach((el) => {
    el.classList.toggle('active', el.dataset.id === id);
  });
  const algo = $('algoOpts');
  if (id === 'deutsch') {
    algo.classList.remove('hidden');
    $('djBalanced').checked = app.djBalanced;
  } else algo.classList.add('hidden');
  recompute();
  renderAll();
}

function loadDemo() {
  const demo = defaultDemoCircuit();
  app.circuit = demo.circuit;
  app.step = demo.initialStep ?? 2;
  app.focusQubit = 0;
  app.blochArcs = [];
  $('presetNotes').textContent = demo.notes;
  recompute();
  renderAll();
}

function gateFromPalette(type, col, q) {
  const n = app.circuit.numQubits;
  if (type === 'CNOT') return { type, control: Math.min(q, n - 1), target: Math.min(q + 1, n - 1) };
  if (type === 'CZ') return { type, control: 0, target: Math.min(1, n - 1) };
  if (type === 'SWAP') return { type, q1: 0, q2: Math.min(1, n - 1) };
  if (type === 'TOFFOLI') return { type, control: 0, control2: 1, target: Math.min(2, n - 1) };
  if (type.startsWith('R')) return { type, q, angle: app.paramAngle };
  return { type, q };
}

function recordArc(before, after, gate) {
  const singles = ['H', 'X', 'Y', 'Z', 'S', 'T', 'RX', 'RY', 'RZ', 'I'];
  if (!singles.includes(gate.type)) return;
  const q = gate.q ?? 0;
  app.blochArcs.push(singleQubitGateBlochArc(before, after, app.circuit.numQubits, q));
}

function addGateAt(col, gateTemplate) {
  const q = app.focusQubit;
  const gate = typeof gateTemplate === 'string' ? gateFromPalette(gateTemplate, col, q) : gateTemplate;
  const before = cloneState(app.sim.state);
  placeGate(app.circuit, col, gate);
  if (col >= app.step) setStep(col + 1);
  else recompute();
  const colState = applyColumn(before, app.circuit.numQubits, [gate]);
  recordArc(before, colState, gate);
  renderAll();
}

function initUI() {
  const sel = $('presetSelect');
  PRESETS.forEach((p) => {
    const o = document.createElement('option');
    o.value = p.id;
    o.textContent = p.name;
    sel.appendChild(o);
  });
  const cards = $('presetCards');
  PRESETS.forEach((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pcard';
    b.dataset.id = p.id;
    b.textContent = p.name;
    b.title = p.description;
    b.onclick = () => applyPreset(p.id);
    cards.appendChild(b);
  });

  const pal = $('gatePalette');
  PALETTE.forEach((g) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'gate-chip';
    b.textContent = g.label;
    b.onclick = () => {
      app.selectedGateType = g.type;
      document.querySelectorAll('.gate-chip').forEach((x) => x.classList.remove('selected'));
      b.classList.add('selected');
      updateFormula();
    };
    pal.appendChild(b);
  });
  pal.querySelector('.gate-chip')?.classList.add('selected');

  setupPhaseLegend($('phaseLegend'));

  $('qubitSelect').onchange = () => {
    resizeQubits(app.circuit, Number($('qubitSelect').value));
    app.step = 0;
    app.blochArcs = [];
    recompute();
    renderAll();
  };

  $('presetSelect').onchange = () => applyPreset($('presetSelect').value);

  $('djBalanced').onchange = () => {
    app.djBalanced = $('djBalanced').checked;
    if ($('presetSelect').value === 'deutsch') applyPreset('deutsch');
  };

  $('btnReset').onclick = () => {
    clearCircuit(app.circuit);
    app.step = 0;
    app.blochArcs = [];
    app.measureCounts = null;
    recompute();
    renderAll();
  };
  $('btnBack').onclick = () => setStep(app.step - 1);
  $('btnFwd').onclick = () => setStep(app.step + 1);
  $('btnPlay').onclick = togglePlay;

  $('tabBloch').onclick = () => { app.view = 'bloch'; tabActive('bloch'); renderSphere(); };
  $('tabQsphere').onclick = () => { app.view = 'qsphere'; tabActive('qsphere'); renderSphere(); };

  $('btnFormulas').onclick = () => {
    const d = $('formulaDrawer');
    d.classList.toggle('hidden');
    d.setAttribute('aria-hidden', d.classList.contains('hidden'));
  };

  $('btnMeasureOne').onclick = () => {
    const m = measureOnce(app.sim.state);
    flashMeasure(m.outcome);
    appendMeasureCount(m.outcome, 1);
  };
  $('btnMeasure1000').onclick = () => {
    const stats = measurementStats(app.sim.state, 1000, { seed: Date.now() & 0xffff });
    app.measureCounts = stats.counts;
    app.measureShots = 1000;
    renderMeasure();
  };
  $('btnClearShots').onclick = () => {
    app.measureCounts = null;
    app.measureShots = 0;
    renderMeasure();
  };

  setupCircuitCanvas();
  setupSphereCanvas();
  setupHistCanvas();

  window.addEventListener('keydown', (e) => {
    if (e.target.matches('input, select, textarea')) return;
    if (e.code === 'Space') { e.preventDefault(); setStep(app.step + 1); }
    if (e.code === 'ArrowRight') setStep(app.step + 1);
    if (e.code === 'ArrowLeft') setStep(app.step - 1);
    if (e.code === 'KeyR') $('btnReset').click();
  });

  window.addEventListener('resize', () => renderAll());
  requestAnimationFrame(tick);

  loadDemo();
  document.querySelector('.pcard[data-id="bell"]')?.classList.add('active');
  updateFormula();
}

function tabActive(v) {
  $('tabBloch').classList.toggle('active', v === 'bloch');
  $('tabQsphere').classList.toggle('active', v === 'qsphere');
}

function togglePlay() {
  app.playing = !app.playing;
  $('btnPlay').textContent = app.playing ? '⏸' : '▶';
  if (app.playing) {
    app.playTimer = setInterval(() => {
      if (app.step >= app.circuit.columns.length) {
        togglePlay();
        return;
      }
      setStep(app.step + 1);
    }, 650);
  } else if (app.playTimer) {
    clearInterval(app.playTimer);
    app.playTimer = null;
  }
}

function tick() {
  app.animT += 0.04;
  renderHistogram();
  requestAnimationFrame(tick);
}

function canvasSize(el, minH = 180) {
  const r = el.parentElement.getBoundingClientRect();
  return { w: Math.max(200, r.width - 4), h: Math.max(minH, r.height || minH) };
}

function renderAll() {
  renderCircuit();
  renderSphere();
  renderAmplitudes();
  renderHistogram();
  renderMeasure();
  renderThumbs();
  $('stepLabel').textContent = `步 ${app.step} / ${app.circuit.columns.length}`;
  $('normErr').textContent = `‖δ‖ ${normalizationError(app.sim.state).toExponential(2)}`;
}

function renderCircuit() {
  const cv = $('circuitCanvas');
  const ctx = cv.getContext('2d');
  drawCircuit(ctx, app.circuit, app.step, app.selectedHit?.gate);
}

function renderSphere() {
  const cv = $('sphereCanvas');
  const ctx = cv.getContext('2d');
  const size = canvasSize(cv, 260);
  if (app.view === 'bloch') {
    const info = drawBlochSphere(
      ctx, app.sim.state, app.circuit.numQubits, app.focusQubit,
      app.camera, app.blochArcs, size,
    );
    $('vizStats').textContent =
      `q${app.focusQubit} · 纯度 ${info.purity.toFixed(3)} · |r| ${info.length.toFixed(3)} · Bloch x=${info.bloch.x.toFixed(3)} y=${info.bloch.y.toFixed(3)} z=${info.bloch.z.toFixed(3)}`;
  } else {
    drawQSphere(ctx, app.sim.state, app.circuit.numQubits, app.camera, app.hoverQ, size);
    $('vizStats').textContent = 'Q 球 · 纬度=汉明重量 · 半径=概率';
  }
}

function renderThumbs() {
  const wrap = $('blochThumbs');
  wrap.innerHTML = '';
  for (let q = 0; q < app.circuit.numQubits; q++) {
    const c = document.createElement('canvas');
    c.className = 'thumb' + (q === app.focusQubit ? ' active' : '');
    c.width = 52;
    c.height = 52;
    c.onclick = () => { app.focusQubit = q; renderThumbs(); renderSphere(); };
    const ctx = c.getContext('2d');
    drawBlochSphere(ctx, app.sim.state, app.circuit.numQubits, q, { yaw: 0.6, pitch: 0.4, zoom: 0.85 }, [], { w: 52, h: 52 });
    wrap.appendChild(c);
  }
}

function renderAmplitudes() {
  const rows = stateAmplitudeDetails(app.sim.state, app.circuit.numQubits, 1e-14);
  const el = $('ampList');
  el.innerHTML = rows
    .map(
      (r) => `<div class="amp-row">
      <span>${r.label}</span>
      <span>${r.formatted}</span>
      <span>|α|² ${r.prob.toFixed(4)}</span>
      <span>∠${((r.phase * 180) / Math.PI).toFixed(1)}°</span>
      <span>${(r.prob * 100).toFixed(2)}%</span>
    </div>`,
    )
    .join('');
}

function renderHistogram() {
  const cv = $('histCanvas');
  const ctx = cv.getContext('2d');
  drawPhaseHistogram(ctx, app.sim.state, app.circuit.numQubits, app.hoverHist, app.animT, canvasSize(cv, 160));
}

function renderMeasure() {
  const probs = probabilities(app.sim.state);
  const counts = app.measureCounts ?? new Array(probs.length).fill(0);
  const shots = app.measureShots || 0;
  const cv = $('measureCanvas');
  drawMeasurementChart(cv.getContext('2d'), probs, counts, shots, canvasSize(cv, 140));
  let meta = shots ? `样本 ${shots} · χ²≈${app._lastChi?.toFixed(1) ?? '—'}` : '理论空心框 vs 实测柱';
  if (shots) {
    const st = measurementStats(app.sim.state, shots, { seed: 0 });
    const chi2 = shots > 0 && app.measureCounts
      ? (() => {
          let c = 0;
          for (let i = 0; i < counts.length; i++) {
            const exp = probs[i] * shots;
            if (exp > 1e-6) c += (counts[i] - exp) ** 2 / exp;
          }
          return c;
        })()
      : 0;
    app._lastChi = chi2;
    meta = `样本 ${shots} · χ²≈${chi2.toFixed(1)}`;
  }
  $('measureMeta').textContent = meta;
  if (counts.some((c) => c > 0)) {
    const dim = probs.length;
    const top = counts
      .map((c, i) => ({
        c,
        label: i.toString(2).padStart(Math.log2(dim), '0'),
      }))
      .filter((x) => x.c > 0)
      .sort((a, b) => b.c - a.c)
      .slice(0, 5);
    $('measureTop').innerHTML = top.map((t) => `<li>|${t.label}⟩ · ${t.c} 次</li>`).join('');
  } else $('measureTop').innerHTML = '';
}

function appendMeasureCount(outcome, n) {
  const dim = app.sim.state.length;
  if (!app.measureCounts) app.measureCounts = new Array(dim).fill(0);
  app.measureCounts[outcome] += n;
  app.measureShots += n;
  renderMeasure();
}

function flashMeasure(outcome) {
  const cv = $('histCanvas');
  cv.classList.add('pulse');
  setTimeout(() => cv.classList.remove('pulse'), 500);
  app.hoverHist = outcome;
}

function updateFormula() {
  const g = GATE_INFO[app.selectedGateType] || { name: app.selectedGateType, matrix: '' };
  $('formulaBody').innerHTML = `<p><strong>${g.name}</strong></p><pre>${g.matrix}</pre>
    <p>参数 RX/RY/RZ：${app.paramAngle.toFixed(3)} rad（滑块）</p>
    <input type="range" min="0" max="6.283" step="0.01" value="${app.paramAngle}" id="angleSlider" />
    <div class="mono">快捷：
      <button type="button" data-a="0.785">π/4</button>
      <button type="button" data-a="1.571">π/2</button>
      <button type="button" data-a="3.142">π</button>
    </div>`;
  const sl = $('angleSlider');
  if (sl) {
    sl.oninput = () => { app.paramAngle = Number(sl.value); };
    $('formulaBody').querySelectorAll('button[data-a]').forEach((b) => {
      b.onclick = () => {
        app.paramAngle = Number(b.dataset.a);
        sl.value = String(app.paramAngle);
      };
    });
  }
}

function setupCircuitCanvas() {
  const cv = $('circuitCanvas');
  cv.addEventListener('click', (e) => {
    const r = cv.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const hit = hitTestGate(app.circuit, x, y);
    if (hit && e.shiftKey) {
      removeGate(app.circuit, hit.col, hit.gateIndex);
      recompute();
      renderAll();
      return;
    }
    const col = hitTestColumn(app.circuit, x);
    if (col != null && col < app.circuit.columns.length + 1) {
      addGateAt(col, app.selectedGateType);
    }
  });
  cv.addEventListener('mousedown', (e) => {
    const r = cv.getBoundingClientRect();
    const hit = hitTestGate(app.circuit, e.clientX - r.left, e.clientY - r.top);
    if (hit) app.drag = { ...hit, mx: e.clientX, my: e.clientY };
  });
  window.addEventListener('mouseup', () => { app.drag = null; });
  cv.addEventListener('mousemove', (e) => {
    if (app.drag) {
      const r = cv.getBoundingClientRect();
      const col = hitTestColumn(app.circuit, e.clientX - r.left);
      if (col != null) app.drag.targetCol = col;
    }
  });
}

function setupSphereCanvas() {
  const cv = $('sphereCanvas');
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  cv.addEventListener('mousedown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
  window.addEventListener('mouseup', () => { dragging = false; });
  cv.addEventListener('mousemove', (e) => {
    const r = cv.getBoundingClientRect();
  const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    if (dragging) {
      app.camera.yaw += (e.clientX - lastX) * 0.01;
      app.camera.pitch += (e.clientY - lastY) * 0.01;
      app.camera.pitch = Math.max(-1.2, Math.min(1.2, app.camera.pitch));
      lastX = e.clientX;
      lastY = e.clientY;
      renderSphere();
    } else if (app.view === 'qsphere') {
      app.hoverQ = hitTestQSphere(app.sim.state, app.circuit.numQubits, app.camera, mx, my, canvasSize(cv, 260));
      renderSphere();
    }
  });
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    app.camera.zoom = Math.max(0.5, Math.min(1.6, app.camera.zoom - e.deltaY * 0.001));
    renderSphere();
  }, { passive: false });
}

function setupHistCanvas() {
  const cv = $('histCanvas');
  cv.addEventListener('mousemove', (e) => {
    const r = cv.getBoundingClientRect();
    app.hoverHist = hitTestHistogram(app.sim.state, e.clientX - r.left, canvasSize(cv, 160));
  });
  cv.addEventListener('mouseleave', () => { app.hoverHist = null; });
}

initUI();