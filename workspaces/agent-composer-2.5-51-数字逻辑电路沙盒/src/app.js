import {
  createCircuit, propagate, setToggleValue, tickClock, addWire, canConnect,
  getMeta, getLedState, getSegment7Char, resolveOutputValue, circuitToJSON, circuitFromJSON,
  enumerateInputs, simulateWithInputs, propagate as runSim,
} from './engine.js';
import { getPreset, PRESET_NAMES, CHALLENGES } from './presets.js';
import { wireControlPoints, bezierPathD, snapToGrid, cubicBezierPoint } from './geometry.js';

const GRID = 20;
let uid = 1;
const newId = (p) => `${p}${uid++}`;

const state = {
  circuit: createCircuit([], []),
  view: { x: 0, y: 0, scale: 1 },
  selected: new Set(),
  selectedWires: new Set(),
  dragWire: null,
  panning: false,
  panStart: null,
  moveGroup: null,
  marquee: null,
  animPhase: 0,
  clockTimers: new Map(),
  truthTarget: null,
};

const $ = (sel) => document.querySelector(sel);
const svg = () => $('#circuit-svg');
const layers = { wires: null, components: null, overlay: null };

function initDom() {
  const wrap = $('#canvas-wrap');
  const vp = document.createElement('div');
  vp.id = 'viewport';
  wrap.appendChild(vp);
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.id = 'circuit-svg';
  vp.appendChild(s);

  const defs = el('defs');
  const grad = el('linearGradient', { id: 'wireGlow', x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  grad.append(el('stop', { offset: '0%', 'stop-color': '#3dff9a' }));
  grad.append(el('stop', { offset: '50%', 'stop-color': '#ffbf3d' }));
  grad.append(el('stop', { offset: '100%', 'stop-color': '#3dff9a' }));
  defs.append(grad);
  s.append(defs);

  layers.wires = el('g', { id: 'layer-wires' });
  layers.components = el('g', { id: 'layer-components' });
  layers.overlay = el('g', { id: 'layer-overlay' });
  s.append(layers.wires, layers.components, layers.overlay);

  buildToolbar();
  buildHeader();
  buildInspector();
  bindViewport(vp);

  loadPreset('fullAdder');
  requestAnimationFrame(tick);
}

function el(tag, attrs = {}, ns = 'http://www.w3.org/2000/svg') {
  const node = document.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

function htmlEl(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2).toLowerCase(), v);
    else node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

function buildHeader() {
  const presets = $('.presets');
  Object.entries(PRESET_NAMES).forEach(([key, label]) => {
    presets.append(htmlEl('button', { onClick: () => loadPreset(key) }, label));
  });
  $('#btn-export').addEventListener('click', exportJson);
  $('#btn-import').addEventListener('click', () => $('#file-import').click());
  $('#file-import').addEventListener('change', importJson);
  $('#btn-truth').addEventListener('click', openTruthPicker);
}

const TOOL_ITEMS = [
  { type: 'toggle', label: '拨动开关' },
  { type: 'clock', label: '时钟源' },
  { type: 'button', label: '按压按钮' },
  { type: 'and', label: 'AND 与门' },
  { type: 'or', label: 'OR 或门' },
  { type: 'not', label: 'NOT 非门' },
  { type: 'xor', label: 'XOR 异或' },
  { type: 'nand', label: 'NAND 与非' },
  { type: 'nor', label: 'NOR 或非' },
  { type: 'led', label: 'LED 灯' },
  { type: 'segment7', label: '七段数码管' },
];

function buildToolbar() {
  const bar = $('.toolbar');
  ['输入', '逻辑门', '输出'].forEach((title, idx) => {
    bar.append(htmlEl('h2', {}, title));
    const slice = idx === 0 ? [0, 3] : idx === 1 ? [3, 9] : [9, 11];
    TOOL_ITEMS.slice(slice[0], slice[1]).forEach((item) => {
      bar.append(htmlEl('button', {
        className: 'tool-btn',
        draggable: 'true',
        onClick: () => spawnAtCenter(item.type),
        onDragstart: (e) => { e.dataTransfer.setData('text/plain', item.type); },
      }, item.label));
    });
  });
}

function buildInspector() {
  $('#btn-check-challenge').addEventListener('click', runChallenge);
  $('#challenge-select').innerHTML = CHALLENGES.map((c, i) => `<option value="${i}">${c.title}</option>`).join('');
}

function bindViewport(vp) {
  vp.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.92 : 1.08;
    state.view.scale = Math.min(2.5, Math.max(0.35, state.view.scale * factor));
    applyViewTransform();
  }, { passive: false });

  vp.addEventListener('pointerdown', (e) => {
    if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
      state.panning = true;
      vp.classList.add('panning');
      state.panStart = { x: e.clientX - state.view.x, y: e.clientY - state.view.y };
    } else if (e.button === 0 && e.target === svg() || e.target.id === 'circuit-svg') {
      if (!e.shiftKey) { clearSelection(); }
      state.marquee = { x0: e.offsetX, y0: e.offsetY, x1: e.offsetX, y1: e.offsetY };
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (state.panning && state.panStart) {
      state.view.x = e.clientX - state.panStart.x;
      state.view.y = e.clientY - state.panStart.y;
      applyViewTransform();
    }
    if (state.moveGroup) {
      const pt = clientToWorld(e.clientX, e.clientY);
      const dx = snapToGrid(pt.x - state.moveGroup.ox) - state.moveGroup.cx;
      const dy = snapToGrid(pt.y - state.moveGroup.oy) - state.moveGroup.cy;
      for (const id of state.moveGroup.ids) {
        const c = state.circuit.components.find((x) => x.id === id);
        if (c) { c.x += dx; c.y += dy; }
      }
      state.moveGroup.cx += dx;
      state.moveGroup.cy += dy;
      render();
    }
    if (state.dragWire) {
      const pt = clientToWorld(e.clientX, e.clientY);
      state.dragWire.cur = pt;
      renderOverlay();
    }
    if (state.marquee) {
      const rect = svg().getBoundingClientRect();
      state.marquee.x1 = e.clientX - rect.left;
      state.marquee.y1 = e.clientY - rect.top;
      renderOverlay();
    }
  });

  window.addEventListener('pointerup', () => {
    if (state.marquee) finishMarquee();
    state.panning = false;
    $('#viewport')?.classList.remove('panning');
    state.panStart = null;
    state.moveGroup = null;
    if (state.dragWire?.mode === 'pull') tryFinishWire();
    state.dragWire = null;
    renderOverlay();
  });

  vp.addEventListener('dragover', (e) => e.preventDefault());
  vp.addEventListener('drop', (e) => {
    e.preventDefault();
    const type = e.dataTransfer.getData('text/plain');
    if (!type) return;
    const pt = clientToWorld(e.clientX, e.clientY);
    addComponent(type, snapToGrid(pt.x, GRID), snapToGrid(pt.y, GRID));
  });
}

function applyViewTransform() {
  const g = `${layers.components.parentNode}`;
  const t = `translate(${state.view.x},${state.view.y}) scale(${state.view.scale})`;
  layers.wires.setAttribute('transform', t);
  layers.components.setAttribute('transform', t);
  layers.overlay.setAttribute('transform', t);
}

function clientToWorld(cx, cy) {
  const rect = svg().getBoundingClientRect();
  return {
    x: (cx - rect.left - state.view.x) / state.view.scale,
    y: (cy - rect.top - state.view.y) / state.view.scale,
  };
}

function getPinWorldPos(compId, pin, dir) {
  const comp = state.circuit.components.find((c) => c.id === compId);
  if (!comp) return { x: 0, y: 0 };
  const layout = componentLayout(comp);
  const list = dir === 'out' ? layout.outputs : layout.inputs;
  const p = list[pin];
  return { x: comp.x + p.x, y: comp.y + p.y };
}

function componentLayout(comp) {
  const w = 80; const h = 50;
  const meta = getMeta(comp.type);
  const inputs = [];
  const outputs = [];
  if (meta.inputs === 0 && meta.outputs === 1) {
    outputs.push({ x: w, y: h / 2 });
  } else if (meta.inputs === 1 && meta.outputs === 0) {
    inputs.push({ x: 0, y: h / 2 });
  } else if (comp.type === 'segment7') {
    for (let i = 0; i < 4; i += 1) inputs.push({ x: 0, y: 15 + i * 18 });
  } else {
    for (let i = 0; i < meta.inputs; i += 1) inputs.push({ x: 0, y: (h / (meta.inputs + 1)) * (i + 1) });
    for (let i = 0; i < meta.outputs; i += 1) outputs.push({ x: w, y: (h / (meta.outputs + 1)) * (i + 1) });
  }
  return { w, h, inputs, outputs };
}

function addComponent(type, x, y) {
  const comp = {
    id: newId(type),
    type,
    state: { value: 0, color: 'green', hz: 1 },
    x, y,
  };
  if (type === 'clock') comp.state.hz = 1;
  if (type === 'led') comp.state.color = 'green';
  state.circuit.components.push(comp);
  propagate(state.circuit);
  if (type === 'clock') startClock(comp.id);
  render();
}

function spawnAtCenter(type) {
  const rect = svg().getBoundingClientRect();
  const pt = clientToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
  addComponent(type, snapToGrid(pt.x, GRID), snapToGrid(pt.y, GRID));
}

function startClock(id) {
  stopClock(id);
  const comp = state.circuit.components.find((c) => c.id === id);
  if (!comp) return;
  const hz = comp.state.hz || 1;
  const ms = 1000 / (hz * 2);
  const timer = setInterval(() => {
    tickClock(state.circuit, id);
    render();
  }, ms);
  state.clockTimers.set(id, timer);
}

function stopClock(id) {
  const t = state.clockTimers.get(id);
  if (t) clearInterval(t);
  state.clockTimers.delete(id);
}

function loadPreset(key) {
  state.clockTimers.forEach((_, id) => stopClock(id));
  const p = getPreset(key);
  state.circuit = createCircuit(p.components, p.wires);
  propagate(state.circuit);
  state.circuit.components.filter((c) => c.type === 'clock').forEach((c) => startClock(c.id));
  clearSelection();
  render();
  $('#status').textContent = `已加载：${p.name}`;
}

function wireHigh(wire) {
  const v = resolveOutputValue(state.circuit, wire.from.componentId, wire.from.pin);
  return v === 1;
}

function render() {
  propagate(state.circuit);
  layers.components.innerHTML = '';
  layers.wires.innerHTML = '';

  for (const wire of state.circuit.wires) {
    const from = getPinWorldPos(wire.from.componentId, wire.from.pin, 'out');
    const to = getPinWorldPos(wire.to.componentId, wire.to.pin, 'in');
    const { c1, c2 } = wireControlPoints(from, to);
    const path = el('path', {
      class: `wire ${wireHigh(wire) ? 'hi' : 'lo'}${state.selectedWires.has(wire.id) ? ' selected' : ''}`,
      d: bezierPathD(from, c1, c2, to),
      'data-id': wire.id,
    });
    path.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      state.circuit.wires = state.circuit.wires.filter((w) => w.id !== wire.id);
      propagate(state.circuit);
      render();
    });
    path.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (!e.shiftKey) state.selectedWires.clear();
      state.selectedWires.add(wire.id);
      render();
    });
  layers.wires.append(path);

    if (wireHigh(wire)) {
      const t = (state.animPhase % 1);
      const dot = cubicBezierPoint(t, from, c1, c2, to);
      layers.wires.append(el('circle', { class: 'pulse-dot', cx: dot.x, cy: dot.y, r: 3 }));
    }
  }

  for (const comp of state.circuit.components) {
    layers.components.append(drawComponent(comp));
  }
  renderOverlay();
  refreshInspector();
}

function drawComponent(comp) {
  const g = el('g', { class: `component${state.selected.has(comp.id) ? ' selected' : ''}`, 'data-id': comp.id });
  const { w, h } = componentLayout(comp);
  const body = el('g', { class: 'body' });

  if (['and', 'or', 'xor', 'nand', 'nor'].includes(comp.type)) {
    body.append(gateShape(comp.type, w, h));
  } else if (comp.type === 'not') {
    body.append(gateShape('not', w, h));
  } else if (comp.type === 'toggle') {
    body.append(el('rect', { x: 0, y: 0, width: w, height: h, rx: 8, fill: '#1e2a45', stroke: '#5a6f9a' }));
    body.append(el('text', { x: 12, y: 30, fill: '#e8edf7', 'font-size': 12 }, 'SW'));
    const on = comp.state.value ? 1 : 0;
    body.append(el('circle', { cx: w - 18, cy: h / 2, r: 10, fill: on ? '#3dff9a' : '#2a3550', stroke: '#8b9bb8' }));
  } else if (comp.type === 'clock') {
    body.append(el('rect', { x: 0, y: 0, width: w, height: h, rx: 8, fill: '#1e2a45', stroke: '#5a6f9a' }));
    body.append(el('text', { x: 8, y: 22, fill: '#ffbf3d', 'font-size': 11 }, `CLK ${comp.state.hz || 1}Hz`));
    body.append(el('polyline', {
      fill: 'none', stroke: '#ffbf3d', 'stroke-width': 2,
      points: `12,38 22,38 22,28 36,28 36,38 50,38`,
    }));
  } else if (comp.type === 'button') {
    body.append(el('rect', { x: 0, y: 0, width: w, height: h, rx: 8, fill: '#1e2a45', stroke: '#5a6f9a' }));
    body.append(el('rect', {
      x: 14, y: 14, width: 52, height: 22, rx: 6,
      fill: comp.state.value ? '#3dff9a' : '#364662',
    }));
    body.append(el('text', { x: 22, y: 30, fill: '#e8edf7', 'font-size': 11 }, 'BTN'));
  } else if (comp.type === 'led') {
    const colors = { red: '#ff5c7a', green: '#3dff9a', cyan: '#4de8ff', amber: '#ffbf3d' };
    const on = getLedState(state.circuit, comp.id);
    const c = colors[comp.state.color] || colors.green;
    body.append(el('circle', {
      cx: 30, cy: 25, r: 18,
      fill: on ? c : '#253048', stroke: c, 'stroke-width': 2,
      style: on ? `filter: drop-shadow(0 0 8px ${c})` : '',
    }));
  } else if (comp.type === 'segment7') {
    drawSegment7(body, comp, w, h);
  }

  g.append(body);
  g.setAttribute('transform', `translate(${comp.x},${comp.y})`);

  const layout = componentLayout(comp);
  layout.inputs.forEach((p, i) => {
    const pin = el('circle', {
      class: 'pin in', cx: p.x, cy: p.y, r: 5, fill: '#0b0f1a', stroke: '#8b9bb8', 'data-pin': i, 'data-dir': 'in',
    });
    pin.addEventListener('pointerup', (e) => { e.stopPropagation(); onPinUp(comp.id, i, 'in'); });
    g.append(pin);
  });
  layout.outputs.forEach((p, i) => {
    const hi = resolveOutputValue(state.circuit, comp.id, i);
    const pin = el('circle', {
      class: 'pin out', cx: p.x, cy: p.y, r: 5,
      fill: hi ? '#3dff9a' : '#0b0f1a', stroke: hi ? '#3dff9a' : '#8b9bb8', 'data-pin': i, 'data-dir': 'out',
    });
    pin.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const wp = getPinWorldPos(comp.id, i, 'out');
      state.dragWire = { from: { componentId: comp.id, pin: i }, start: wp, cur: wp, mode: 'pull' };
    });
    g.append(pin);
  });

  g.addEventListener('pointerdown', (e) => {
    if (e.target.classList.contains('pin')) return;
    e.stopPropagation();
    if (!e.shiftKey) clearSelection();
    state.selected.add(comp.id);
    const ids = state.selected.has(comp.id) ? [...state.selected] : [comp.id];
    state.moveGroup = { ids, ox: e.clientX, oy: e.clientY, cx: comp.x, cy: comp.y };
    render();
  });

  if (comp.type === 'toggle') {
    g.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      setToggleValue(state.circuit, comp.id, comp.state.value ? 0 : 1);
      render();
    });
  }
  if (comp.type === 'button') {
    g.addEventListener('pointerdown', (e) => {
      if (e.target.classList.contains('pin')) return;
      comp.state.value = 1;
      propagate(state.circuit);
      render();
    });
    g.addEventListener('pointerup', () => {
      comp.state.value = 0;
      propagate(state.circuit);
      render();
    });
  }
  if (comp.type === 'clock') {
    g.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const order = [0.5, 1, 2];
      const i = order.indexOf(comp.state.hz || 1);
      comp.state.hz = order[(i + 1) % order.length];
      startClock(comp.id);
      render();
    });
  }
  if (comp.type === 'led') {
    g.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const order = ['red', 'green', 'cyan', 'amber'];
      const i = order.indexOf(comp.state.color || 'green');
      comp.state.color = order[(i + 1) % order.length];
      render();
    });
  }

  g.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    deleteComponent(comp.id);
  });

  return g;
}

function gateShape(type, w, h) {
  const g = el('g');
  const stroke = '#c5d4f0';
  const fill = '#141e34';
  if (type === 'not') {
    g.append(el('polygon', { points: `0,0 ${w - 14},${h / 2} 0,${h}`, fill, stroke }));
    g.append(el('circle', { cx: w - 8, cy: h / 2, r: 6, fill, stroke }));
  } else {
    const flat = type === 'and' || type === 'nand';
    const path = flat
      ? `M 0,0 L ${w - 20},0 Q ${w},0 ${w},${h / 2} Q ${w},${h} ${w - 20},${h} L 0,${h} Z`
      : `M 0,0 L ${w - 28},0 Q ${w},${h * 0.15} ${w},${h / 2} Q ${w},${h * 0.85} ${w - 28},${h} L 0,${h} Z`;
    g.append(el('path', { d: path, fill, stroke, 'stroke-width': 1.5 }));
    if (type === 'nand' || type === 'nor') {
      g.append(el('circle', { cx: w + 4, cy: h / 2, r: 5, fill, stroke }));
    }
    if (type === 'xor') {
      g.append(el('path', {
        d: `M 6,0 Q 20,${h / 2} 6,${h}`, fill: 'none', stroke, 'stroke-width': 1.5,
      }));
    }
  }
  const labels = { and: '&', or: '≥1', xor: '=1', nand: '&', nor: '≥1', not: '' };
  if (labels[type]) {
    g.append(el('text', {
      x: w / 2 - 8, y: h / 2 + 4, fill: '#e8edf7', 'font-size': 13,
    }, labels[type]));
  }
  return g;
}

function drawSegment7(parent, comp, w, h) {
  parent.append(el('rect', { x: 0, y: 0, width: 120, height: h + 40, rx: 10, fill: '#10182a', stroke: '#4a5d82' }));
  const ch = getSegment7Char(state.circuit, comp.id);
  parent.append(el('text', { x: 95, y: 20, fill: '#8b9bb8', 'font-size': 11 }, ch));
  const mask = [
    [20, 8, 60, 8], [75, 12, 8, 22], [75, 42, 8, 22], [20, 68, 60, 8],
    [12, 42, 8, 22], [12, 12, 8, 22], [20, 38, 60, 8],
  ];
  const bits = getSegmentBits(comp);
  const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  mask.forEach((seg, i) => {
    const on = bits[names[i]];
    parent.append(el('rect', {
      x: seg[0], y: seg[1], width: seg[2], height: seg[3], rx: 2,
      fill: on ? '#3dff9a' : '#1a2238',
      style: on ? 'filter: drop-shadow(0 0 4px #3dff9a)' : '',
    }));
  });
}

function getSegmentBits(comp) {
  const n = (() => {
    let v = 0;
    for (let i = 0; i < 4; i += 1) {
      const wiresIn = state.circuit.wires.filter((w) => w.to.componentId === comp.id && w.to.pin === i);
      let bit = 0;
      for (const w of wiresIn) bit = bit || resolveOutputValue(state.circuit, w.from.componentId, w.from.pin);
      if (bit) v |= 1 << i;
    }
    return v;
  })();
  const map = {
    0: 0x3f, 1: 0x06, 2: 0x5b, 3: 0x4f, 4: 0x66, 5: 0x6d, 6: 0x7d, 7: 0x07,
    8: 0x7f, 9: 0x6f, 10: 0x77, 11: 0x7c, 12: 0x39, 13: 0x5e, 14: 0x79, 15: 0x71,
  };
  const m = map[n] ?? 0;
  return { a: !!(m & 0x01), b: !!(m & 0x02), c: !!(m & 0x04), d: !!(m & 0x08), e: !!(m & 0x10), f: !!(m & 0x20), g: !!(m & 0x40) };
}

function onPinUp(compId, pin, dir) {
  if (!state.dragWire || state.dragWire.mode !== 'pull') return;
  const from = state.dragWire.from;
  if (dir !== 'in' || !canConnect(state.circuit, from.componentId, from.pin, compId, pin)) return;
  addWire(state.circuit, from.componentId, from.pin, compId, pin, newId('w'));
  state.dragWire = null;
  render();
}

function tryFinishWire() {
  /* completed on pointerup on pin */
}

function deleteComponent(id) {
  stopClock(id);
  state.circuit.components = state.circuit.components.filter((c) => c.id !== id);
  state.circuit.wires = state.circuit.wires.filter(
    (w) => w.from.componentId !== id && w.to.componentId !== id,
  );
  state.selected.delete(id);
  propagate(state.circuit);
  render();
}

function clearSelection() {
  state.selected.clear();
  state.selectedWires.clear();
}

function finishMarquee() {
  const m = state.marquee;
  state.marquee = null;
  const x0 = Math.min(m.x0, m.x1) / state.view.scale - state.view.x / state.view.scale;
  const x1 = Math.max(m.x0, m.x1) / state.view.scale - state.view.x / state.view.scale;
  const y0 = Math.min(m.y0, m.y1) / state.view.scale - state.view.y / state.view.scale;
  const y1 = Math.max(m.y0, m.y1) / state.view.scale - state.view.y / state.view.scale;
  for (const c of state.circuit.components) {
    const { w, h } = componentLayout(c);
    if (c.x >= x0 && c.x + w <= x1 && c.y >= y0 && c.y + h <= y1) state.selected.add(c.id);
  }
  renderOverlay();
}

function renderOverlay() {
  layers.overlay.innerHTML = '';
  if (state.dragWire) {
    const from = state.dragWire.start;
    const to = state.dragWire.cur;
    const { c1, c2 } = wireControlPoints(from, to);
    layers.overlay.append(el('path', {
      class: 'wire preview hi', d: bezierPathD(from, c1, c2, to),
    }));
  }
  if (state.marquee) {
    const m = state.marquee;
    const x = Math.min(m.x0, m.x1);
    const y = Math.min(m.y0, m.y1);
    const w = Math.abs(m.x1 - m.x0);
    const h = Math.abs(m.y1 - m.y0);
    layers.overlay.append(el('rect', { class: 'marquee', x, y, width: w, height: h }));
  }
}

function exportJson() {
  const data = circuitToJSON(state.circuit);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'logiccraft-circuit.json';
  a.click();
}

function importJson(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      state.clockTimers.forEach((_, id) => stopClock(id));
      state.circuit = circuitFromJSON(data);
      state.circuit.components.filter((c) => c.type === 'clock').forEach((c) => startClock(c.id));
      render();
      $('#status').textContent = '导入成功';
    } catch {
      $('#status').textContent = '导入失败：JSON 无效';
    }
  };
  reader.readAsText(file);
}

function openTruthPicker() {
  const toggles = state.circuit.components.filter((c) => c.type === 'toggle');
  if (toggles.length < 1 || toggles.length > 4) {
    $('#status').textContent = '真值表：请放置 1–4 个拨动开关';
    return;
  }
  state.truthTarget = toggles.slice(0, 4).map((c) => c.id);
  renderTruthTable();
}

function renderTruthTable() {
  const box = $('#truth-body');
  if (!state.truthTarget) { box.innerHTML = '<p class="status">选择开关后点击“真值表”</p>'; return; }
  const leds = state.circuit.components.filter((c) => c.type === 'led');
  const rows = enumerateInputs(state.truthTarget);
  let html = '<table class="truth-table"><tr>';
  state.truthTarget.forEach((id) => { html += `<th>${id.slice(-4)}</th>`; });
  leds.forEach((l) => { html += `<th>${l.id.slice(-4)}</th>`; });
  html += '</tr>';
  for (const row of rows) {
    const sim = simulateWithInputs(state.circuit, row);
    html += '<tr>';
    state.truthTarget.forEach((id) => { html += `<td>${row[id]}</td>`; });
    leds.forEach((l) => { html += `<td>${getLedState(sim, l.id)}</td>`; });
    html += '</tr>';
  }
  html += '</table>';
  box.innerHTML = html;
}

function refreshInspector() {
  renderTruthTable();
}

function runChallenge() {
  const idx = Number($('#challenge-select').value);
  const ch = CHALLENGES[idx];
  const helpers = {
    getLedState, simulateWithInputs, enumerateInputs, setToggleValue,
    propagate: runSim, resolveOutputValue,
  };
  const res = ch.expected(state.circuit, helpers);
  const box = $('#challenge-result');
  box.className = `challenge ${res.ok ? 'ok' : 'fail'}`;
  box.textContent = res.msg;
}

function tick(ts) {
  state.animPhase = (ts % 1200) / 1200;
  const paths = layers.wires?.querySelectorAll('.wire.hi');
  if (paths?.length) render();
  requestAnimationFrame(tick);
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Delete' || e.key === 'Backspace') {
    for (const id of [...state.selected]) deleteComponent(id);
    state.circuit.wires = state.circuit.wires.filter((w) => !state.selectedWires.has(w.id));
    state.selectedWires.clear();
    propagate(state.circuit);
    render();
  }
});

document.addEventListener('DOMContentLoaded', initDom);