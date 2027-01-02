(function () {
  'use strict';

  const AutomataCore = window.AutomataCore;
  const AUTOMATA_PRESETS = window.AUTOMATA_PRESETS;
  const TuringCore = window.TuringCore;
  const TURING_PRESETS = window.TURING_PRESETS;

  const HOP_COLORS = ['#38bdf8', '#34d399', '#fbbf24', '#e879f9', '#fb7185', '#a78bfa', '#2dd4bf', '#fb923c', '#67e8f9'];
  const $ = (id) => document.getElementById(id);

  const ui = {
    mainTab: 'automata',
    faSub: 'edit',
    fa: null,
    faPreset: 'end01',
    faInput: '0101',
    faTrace: [],
    faStep: 0,
    faPlaying: false,
    faPlayTimer: null,
    faSelected: null,
    faSelectedEdge: null,
    faTool: 'select',
    faLinkFrom: null,
    faDrag: null,
    batchResults: {},
    subsetSteps: [],
    subsetIdx: 0,
    subsetPlaying: false,
    hop: null,
    hopIdx: 0,
    hopPlaying: false,
    tmPreset: 'bin-inc',
    tmMachine: null,
    tmSim: null,
    tmPlaying: false,
    tmPlayTimer: null,
    tmPhase: '',
    tmHistory: [],
  };

  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('is-on'), 1800);
  }

  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  function stateById(fa, id) { return fa.states.find((s) => s.id === id); }
  function labelOf(fa, id) {
    const s = stateById(fa, id);
    return s ? (s.label || s.id) : id;
  }

  function ensureLayout(fa) {
    const missing = fa.states.some((s) => typeof s.x !== 'number' || typeof s.y !== 'number');
    if (missing) AutomataCore.layoutLayered(fa);
  }

  function currentPreset() {
    return AUTOMATA_PRESETS.find((p) => p.key === ui.faPreset) || AUTOMATA_PRESETS[0];
  }

  function loadFaPreset(key) {
    const p = AUTOMATA_PRESETS.find((x) => x.key === key) || AUTOMATA_PRESETS[0];
    ui.faPreset = p.key;
    ui.fa = AutomataCore.cloneFA(p.data);
    ensureLayout(ui.fa);
    ui.faInput = p.defaultInput || '';
    $('fa-sim-input').value = ui.faInput;
    $('fa-preset-desc').textContent = p.desc || '';
    ui.batchResults = {};
    rebuildFaSim();
    rebuildSubset();
    rebuildHop();
    renderAllFa();
  }

  function rebuildFaSim() {
    const sim = AutomataCore.simulate(ui.fa, ui.faInput);
    ui.faTrace = sim.trace;
    ui.faStep = 0;
    stopFaPlay();
    renderFaSim();
  }

  function faFrame() {
    return ui.faTrace[Math.min(ui.faStep, ui.faTrace.length - 1)] || {
      step: 0, cursor: 0, read: '', active: [], activeLabels: [], usedEdges: [],
    };
  }

  function stopFaPlay() {
    ui.faPlaying = false;
    if (ui.faPlayTimer) { clearTimeout(ui.faPlayTimer); ui.faPlayTimer = null; }
    $('btn-fa-play').textContent = '▶ 播放';
  }

  function faSpeedMs() {
    const v = Number($('fa-speed').value || 4);
    return Math.max(80, 900 - v * 80);
  }

  function playFa() {
    if (ui.faPlaying) { stopFaPlay(); return; }
    ui.faPlaying = true;
    $('btn-fa-play').textContent = '⏸ 暂停';
    const tick = () => {
      if (!ui.faPlaying) return;
      if (ui.faStep >= ui.faTrace.length - 1) { stopFaPlay(); renderFaSim(); return; }
      ui.faStep += 1;
      renderFaSim();
      ui.faPlayTimer = setTimeout(tick, faSpeedMs());
    };
    ui.faPlayTimer = setTimeout(tick, faSpeedMs());
  }

  /* ---------- SVG graph ---------- */
  function svgNode(name, attrs, parent) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', name);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (v != null) el.setAttribute(k, String(v)); });
    if (parent) parent.appendChild(el);
    return el;
  }

  function edgeKey(t) { return t.from + '→' + t.to + ':' + (t.symbol || ''); }

  function groupedEdges(fa) {
    const map = new Map();
    fa.transitions.forEach((t) => {
      const k = t.from + '=>' + t.to;
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(t);
    });
    return map;
  }

  function fullLabel(s) {
    return String((s && (s.label || s.id)) || '');
  }

  function graphLabel(fa, s) {
    const full = fullLabel(s);
    if (full.length <= 12) return full;
    const idx = (fa.states || []).findIndex((x) => x.id === s.id);
    return 'S' + (idx < 0 ? 0 : idx);
  }

  function nodeRadius(s, fa) {
    const label = fa ? graphLabel(fa, s) : fullLabel(s);
    return Math.max(24, Math.min(36, 11 + label.length * 2.3));
  }

  function fitViewBox(fa, stageW, stageH) {
    if (!fa.states.length) return { x: 0, y: 0, w: stageW, h: stageH };
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    fa.states.forEach((s) => {
      const r = nodeRadius(s, fa) + 28;
      minX = Math.min(minX, s.x - r - 36);
      minY = Math.min(minY, s.y - r - 52);
      maxX = Math.max(maxX, s.x + r + 12);
      maxY = Math.max(maxY, s.y + r + 12);
    });
    let bw = Math.max(220, maxX - minX);
    let bh = Math.max(180, maxY - minY);
    const stageRatio = stageW / Math.max(1, stageH);
    const boxRatio = bw / bh;
    if (boxRatio > stageRatio) {
      const extra = bw / stageRatio - bh;
      minY -= extra / 2;
      bh += extra;
    } else {
      const extra = bh * stageRatio - bw;
      minX -= extra / 2;
      bw += extra;
    }
    return { x: minX, y: minY, w: bw, h: bh };
  }

  function renderAutomaton(svg, fa, opt) {
    opt = opt || {};
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const stage = svg.parentElement;
    const w = Math.max(320, stage.clientWidth || 640);
    const h = Math.max(240, stage.clientHeight || 360);
    const vb = fitViewBox(fa, w, h);
    svg.setAttribute('viewBox', vb.x + ' ' + vb.y + ' ' + vb.w + ' ' + vb.h);
    svg.setAttribute('width', String(w));
    svg.setAttribute('height', String(h));

    const defs = svgNode('defs', {}, svg);
    const marker = svgNode('marker', {
      id: svg.id + '-arrow', viewBox: '0 0 10 10', refX: '9', refY: '5',
      markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse',
    }, defs);
    svgNode('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: '#9ab0cf' }, marker);
    const markerA = svgNode('marker', {
      id: svg.id + '-arrow-a', viewBox: '0 0 10 10', refX: '9', refY: '5',
      markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse',
    }, defs);
    svgNode('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: '#fbbf24' }, markerA);
    const markerE = svgNode('marker', {
      id: svg.id + '-arrow-e', viewBox: '0 0 10 10', refX: '9', refY: '5',
      markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse',
    }, defs);
    svgNode('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: '#e879f9' }, markerE);

    const active = new Set(opt.active || []);
    const used = new Set((opt.usedEdges || []).map((e) => (typeof e === 'string' ? e : edgeKey(e))));
    const partColor = opt.partitionColor || {};

    const gEdges = svgNode('g', { class: 'edges' }, svg);
    const groups = groupedEdges(fa);
    groups.forEach((list, key) => {
      const [from, to] = key.split('=>');
      const a = stateById(fa, from);
      const b = stateById(fa, to);
      if (!a || !b) return;
      const symbols = list.map((t) => (AutomataCore.isEpsilon(t.symbol) ? 'ε' : t.symbol)).join(',');
      const isEps = list.some((t) => AutomataCore.isEpsilon(t.symbol));
      const lit = list.some((t) => used.has(edgeKey(t)) || used.has(t.id));
      const reverse = from !== to && groups.has(to + '=>' + from);
      let d, lx, ly;
      if (from === to) {
        const r = nodeRadius(a, fa);
        d = 'M ' + (a.x - 10) + ' ' + (a.y - r + 4) +
          ' C ' + (a.x - 36) + ' ' + (a.y - r - 52) + ' ' + (a.x + 36) + ' ' + (a.y - r - 52) + ' ' + (a.x + 10) + ' ' + (a.y - r + 4);
        lx = a.x; ly = a.y - r - 46;
      } else {
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;
        const ra = nodeRadius(a, fa), rb = nodeRadius(b, fa);
        const x1 = a.x + ux * ra, y1 = a.y + uy * ra;
        const x2 = b.x - ux * rb, y2 = b.y - uy * rb;
        const bend = reverse ? 28 : 0;
        const mx = (x1 + x2) / 2 - uy * bend;
        const my = (y1 + y2) / 2 + ux * bend;
        d = bend ? ('M ' + x1 + ' ' + y1 + ' Q ' + mx + ' ' + my + ' ' + x2 + ' ' + y2)
          : ('M ' + x1 + ' ' + y1 + ' L ' + x2 + ' ' + y2);
        lx = mx; ly = my - 8;
      }
      const stroke = lit ? '#fbbf24' : (isEps ? '#e879f9' : '#8aa4c7');
      const markerId = lit ? (svg.id + '-arrow-a') : (isEps ? (svg.id + '-arrow-e') : (svg.id + '-arrow'));
      const path = svgNode('path', {
        d, fill: 'none', stroke, 'stroke-width': lit ? 2.6 : 1.6,
        'marker-end': 'url(#' + markerId + ')',
        class: 'fa-edge',
        'data-from': from, 'data-to': to,
      }, gEdges);
      path.style.cursor = 'pointer';
      if (lit) path.style.filter = 'drop-shadow(0 0 4px rgba(251,191,36,.8))';
      const lab = svgNode('text', {
        x: lx, y: ly, fill: isEps ? '#e879f9' : '#dbe7fb',
        'font-size': '12', 'text-anchor': 'middle', 'font-family': 'Consolas, monospace',
      }, gEdges);
      lab.textContent = symbols;
    });

    const start = fa.states.find((s) => s.start || s.id === fa.start);
    if (start) {
      const sr = nodeRadius(start, fa);
      svgNode('path', {
        d: 'M ' + (start.x - sr - 34) + ' ' + start.y + ' L ' + (start.x - sr - 4) + ' ' + start.y,
        stroke: '#7dd3fc', 'stroke-width': 2, 'marker-end': 'url(#' + svg.id + '-arrow)',
      }, svg);
    }

    fa.states.forEach((s) => {
      const g = svgNode('g', { class: 'fa-node', 'data-id': s.id, transform: 'translate(' + s.x + ',' + s.y + ')' }, svg);
      g.style.cursor = 'grab';
      const r = nodeRadius(s, fa);
      const halo = partColor[s.id] || (active.has(s.id) ? '#fbbf24' : null);
      if (halo) {
        svgNode('circle', { r: r + 8, fill: halo, opacity: 0.18 }, g);
      }
      const stroke = active.has(s.id) ? '#fbbf24' : (s.accept || (fa.accepts || []).includes(s.id) ? '#34d399' : '#38bdf8');
      svgNode('circle', { r: r, fill: '#102033', stroke, 'stroke-width': active.has(s.id) ? 3 : 2 }, g);
      if (s.accept || (fa.accepts || []).includes(s.id)) {
        svgNode('circle', { r: Math.max(14, r - 5), fill: 'none', stroke: '#34d399', 'stroke-width': 1.6 }, g);
      }
      if (ui.faSelected === s.id && svg.id === 'fa-editor-svg') {
        svgNode('circle', { r: r + 5, fill: 'none', stroke: '#e6eefb', 'stroke-dasharray': '3 3' }, g);
      }
      const label = graphLabel(fa, s);
      const title = svgNode('title', {}, g);
      title.textContent = fullLabel(s);
      const tx = svgNode('text', {
        fill: '#e6eefb', 'font-size': label.length > 8 ? 10 : (label.length > 5 ? 11 : 12),
        'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-family': 'Consolas, monospace',
      }, g);
      tx.textContent = label;
    });
  }

  function renderMatrix(table, fa) {
    const alph = AutomataCore.alphabetOf(fa);
    const hasEps = fa.transitions.some((t) => AutomataCore.isEpsilon(t.symbol));
    const cols = hasEps ? ['ε'].concat(alph) : alph.slice();
    let html = '<thead><tr><th>状态</th>' + cols.map((c) => '<th>' + c + '</th>').join('') + '</tr></thead><tbody>';
    fa.states.forEach((s) => {
      html += '<tr><td>' + (s.start || s.id === fa.start ? '→' : '') + (s.accept ? '*' : '') + (s.label || s.id) + '</td>';
      cols.forEach((c) => {
        const sym = c === 'ε' ? '' : c;
        const tos = fa.transitions.filter((t) => t.from === s.id && (c === 'ε' ? AutomataCore.isEpsilon(t.symbol) : t.symbol === c))
          .map((t) => labelOf(fa, t.to));
        html += '<td>' + (tos.length ? (tos.length === 1 ? tos[0] : '{' + tos.join(',') + '}') : '—') + '</td>';
      });
      html += '</tr>';
    });
    html += '</tbody>';
    table.innerHTML = html;
  }

  function renderFaSim() {
    const fr = faFrame();
    const alph = AutomataCore.alphabetOf(ui.fa);
    $('fa-alphabet-label').textContent = 'Σ = {' + alph.join(',') + '}';
    const type = AutomataCore.analyzeType(ui.fa);
    $('fa-type-pill').textContent = type.type;
    $('fa-stats').textContent = '状态 ' + ui.fa.states.length + ' · 转移 ' + ui.fa.transitions.length;
    $('fa-step-counter').textContent = ui.faStep + ' / ' + Math.max(0, ui.faTrace.length - 1);
    $('btn-fa-step').disabled = ui.faStep >= ui.faTrace.length - 1;
    $('btn-fa-back').disabled = ui.faStep <= 0;

    const tape = $('fa-char-tape');
    tape.innerHTML = '';
    if (!ui.faInput) {
      const c = document.createElement('span');
      c.className = 'char-cell is-cursor';
      c.textContent = 'ε';
      tape.appendChild(c);
    } else {
      [...ui.faInput].forEach((ch, i) => {
        const c = document.createElement('span');
        c.className = 'char-cell' + (i === fr.cursor ? ' is-cursor' : (i < fr.cursor ? ' is-done' : ''));
        c.textContent = ch;
        tape.appendChild(c);
      });
    }

    const chips = $('fa-active-set-chips');
    chips.innerHTML = '';
    (fr.activeLabels || fr.active || []).forEach((lb) => {
      const s = document.createElement('span');
      s.className = 'chip';
      s.textContent = lb;
      chips.appendChild(s);
    });

    const log = $('fa-log-body');
    log.innerHTML = ui.faTrace.slice(0, ui.faStep + 1).map((r) =>
      '<tr class="' + (r.step === fr.step ? 'is-active-row' : '') + '"><td>' + r.step + '</td><td>' + r.cursor +
      '</td><td>' + (r.read === '' || r.read == null ? 'ε/—' : r.read) + '</td><td>{' +
      (r.activeLabels || []).join(',') + '}</td></tr>'
    ).join('');

    const done = ui.faStep >= ui.faTrace.length - 1;
    const last = ui.faTrace[ui.faTrace.length - 1];
    const verdict = $('fa-verdict');
    verdict.classList.remove('is-accept', 'is-reject');
    if (!done) {
      $('fa-verdict-text').textContent = '运行中 · 活跃集并行演化';
      $('fa-verdict-meta').textContent = '{' + (fr.activeLabels || []).join(',') + '}';
    } else if (last && last.acceptedFinal) {
      verdict.classList.add('is-accept');
      $('fa-verdict-text').textContent = '接受';
      $('fa-verdict-meta').textContent = '终态活跃集含接受态';
    } else {
      const acc = AutomataCore.accepts(ui.fa, ui.faInput);
      if (acc) {
        verdict.classList.add('is-accept');
        $('fa-verdict-text').textContent = '接受';
      } else {
        verdict.classList.add('is-reject');
        $('fa-verdict-text').textContent = '拒绝';
      }
      $('fa-verdict-meta').textContent = '输入 "' + ui.faInput + '"';
    }

    $('fa-editor-overlay').textContent = '活跃 {' + (fr.activeLabels || []).join(',') + '}';
    renderAutomaton($('fa-editor-svg'), ui.fa, { active: fr.active, usedEdges: fr.usedEdges });
    renderMatrix($('fa-matrix-table'), ui.fa);
    renderBatch();
  }

  function renderBatch() {
    const tests = ui.fa.tests || [];
    const body = $('fa-batch-body');
    let pass = 0, ran = 0;
    body.innerHTML = tests.map((t, i) => {
      const r = ui.batchResults[i];
      if (r) { ran += 1; if (r.ok) pass += 1; }
      const cls = r ? (r.ok ? 'pass' : 'fail') : '';
      const got = r ? (r.got ? '接受' : '拒绝') : '—';
      return '<tr class="' + cls + '"><td>' + (t.input === '' ? 'ε' : t.input) + '</td><td>' +
        (t.expected ? '接受' : '拒绝') + '</td><td>' + got + '</td></tr>';
    }).join('');
    $('fa-batch-summary').textContent = ran ? ('通过 ' + pass + '/' + tests.length) : ('0/' + tests.length);
  }

  function renderAllFa() {
    renderFaSim();
    renderSubset();
    renderHop();
  }

  /* ---------- editor interactions ---------- */
  function clientToSvg(svg, ev) {
    const rect = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    const x = vb.x + ((ev.clientX - rect.left) / rect.width) * vb.width;
    const y = vb.y + ((ev.clientY - rect.top) / rect.height) * vb.height;
    return { x, y };
  }

  function hitState(fa, x, y) {
    for (let i = fa.states.length - 1; i >= 0; i--) {
      const s = fa.states[i];
      if (Math.hypot(s.x - x, s.y - y) <= nodeRadius(s, fa) + 2) return s;
    }
    return null;
  }

  function bindEditor() {
    const svg = $('fa-editor-svg');
    svg.addEventListener('dblclick', (ev) => {
      const p = clientToSvg(svg, ev);
      const hit = hitState(ui.fa, p.x, p.y);
      if (hit) {
        hit.accept = !hit.accept;
        ui.fa.accepts = ui.fa.states.filter((s) => s.accept).map((s) => s.id);
      } else {
        addStateAt(p.x, p.y);
        return;
      }
      rebuildFaSim(); renderAllFa();
    });
    svg.addEventListener('pointerdown', (ev) => {
      const p = clientToSvg(svg, ev);
      const hit = hitState(ui.fa, p.x, p.y);
      if (ui.faTool === 'link') {
        if (hit) ui.faLinkFrom = hit.id;
        return;
      }
      if (ui.faTool === 'start' && hit) {
        ui.fa.states.forEach((s) => { s.start = s.id === hit.id; });
        ui.fa.start = hit.id;
        ui.faTool = 'select';
        rebuildFaSim(); renderAllFa();
        return;
      }
      if (hit) {
        ui.faSelected = hit.id;
        ui.faSelectedEdge = null;
        ui.faDrag = { id: hit.id, dx: p.x - hit.x, dy: p.y - hit.y };
        svg.setPointerCapture(ev.pointerId);
        renderFaSim();
      } else {
        ui.faSelected = null;
        const edge = ev.target.closest && ev.target.closest('.fa-edge');
        if (edge) {
          const from = edge.getAttribute('data-from');
          const to = edge.getAttribute('data-to');
          const cur = ui.fa.transitions.filter((t) => t.from === from && t.to === to).map((t) => t.symbol || 'ε').join(',');
          const next = prompt('编辑转移标签（逗号分隔，ε 表示空转移）', cur);
          if (next != null) {
            ui.fa.transitions = ui.fa.transitions.filter((t) => !(t.from === from && t.to === to));
            next.split(',').map((s) => s.trim()).filter(Boolean).forEach((sym, i) => {
              ui.fa.transitions.push({ id: 'e' + Date.now() + i, from, to, symbol: sym === 'ε' ? '' : sym });
            });
            rebuildFaSim(); renderAllFa();
          }
        } else {
          renderFaSim();
        }
      }
    });
    svg.addEventListener('pointermove', (ev) => {
      if (!ui.faDrag) return;
      const p = clientToSvg(svg, ev);
      const s = stateById(ui.fa, ui.faDrag.id);
      if (!s) return;
      s.x = p.x - ui.faDrag.dx;
      s.y = p.y - ui.faDrag.dy;
      renderFaSim();
    });
    svg.addEventListener('pointerup', (ev) => {
      if (ui.faTool === 'link' && ui.faLinkFrom) {
        const p = clientToSvg(svg, ev);
        const hit = hitState(ui.fa, p.x, p.y);
        if (hit) {
          const sym = prompt('转移符号（多个用逗号，ε 为空转移）', (AutomataCore.alphabetOf(ui.fa)[0] || 'a'));
          if (sym != null) {
            sym.split(',').map((s) => s.trim()).filter(Boolean).forEach((ch, i) => {
              ui.fa.transitions.push({
                id: 'e' + Date.now() + i, from: ui.faLinkFrom, to: hit.id, symbol: ch === 'ε' ? '' : ch,
              });
            });
            rebuildFaSim(); renderAllFa();
          }
        }
        ui.faLinkFrom = null;
        ui.faTool = 'select';
        $('btn-fa-link').classList.remove('is-on');
      }
      ui.faDrag = null;
    });
    window.addEventListener('keydown', (ev) => {
      if (ui.mainTab !== 'automata') return;
      if (ev.key === 'Delete' || ev.key === 'Backspace') {
        if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
        deleteSelected();
      }
    });
  }

  function addStateAt(x, y) {
    const id = AutomataCore.nextStateId(ui.fa);
    ui.fa.states.push({ id, label: id, x, y, accept: false, start: ui.fa.states.length === 0 });
    if (ui.fa.states.length === 1) ui.fa.start = id;
    ui.faSelected = id;
    rebuildFaSim();
    renderAllFa();
  }

  function deleteSelected() {
    if (!ui.faSelected) return;
    const id = ui.faSelected;
    ui.fa.states = ui.fa.states.filter((s) => s.id !== id);
    ui.fa.transitions = ui.fa.transitions.filter((t) => t.from !== id && t.to !== id);
    ui.fa.accepts = (ui.fa.accepts || []).filter((x) => x !== id);
    if (ui.fa.start === id) {
      ui.fa.start = ui.fa.states[0] ? ui.fa.states[0].id : null;
      ui.fa.states.forEach((s, i) => { s.start = i === 0; });
    }
    ui.faSelected = null;
    rebuildFaSim();
    renderAllFa();
  }

  /* ---------- subset wizard ---------- */
  function rebuildSubset() {
    ui.subsetSteps = AutomataCore.buildSubsetSteps(ui.fa);
    ui.subsetIdx = 0;
    ui.subsetPlaying = false;
  }

  function renderSubset() {
    if (!ui.subsetSteps.length) return;
    const st = ui.subsetSteps[Math.min(ui.subsetIdx, ui.subsetSteps.length - 1)];
    $('sub-step-counter').textContent = ui.subsetIdx + ' / ' + (ui.subsetSteps.length - 1);
    $('sub-message').textContent = st.message || '';
    if (st.dfa) {
      const alias = st.dfa.states
        .map((s) => (graphLabel(st.dfa, s) !== fullLabel(s) ? graphLabel(st.dfa, s) + ' = ' + fullLabel(s) : null))
        .filter(Boolean);
      if (alias.length) $('sub-message').textContent += ' ｜ 图中缩写：' + alias.join('；');
    }
    $('sub-queue-pending').textContent = (st.queue || []).map(fmtSet).join('  ') || '∅';
    $('sub-queue-done').textContent = (st.processed || []).map(fmtSet).join('  ') || '∅';
    renderAutomaton($('sub-nfa-svg'), ui.fa, { active: st.current || [] });
    if (st.dfa) {
      const dfa = AutomataCore.cloneFA(st.dfa);
      AutomataCore.layoutLayered(dfa);
      renderAutomaton($('sub-dfa-svg'), dfa, {});
      renderMatrix($('sub-matrix-table'), dfa);
    }
  }

  function fmtSet(x) {
    if (Array.isArray(x)) return '{' + x.join(',') + '}';
    return String(x);
  }

  function playSubset() {
    if (ui.subsetPlaying) { ui.subsetPlaying = false; $('btn-sub-play').textContent = '▶ 演示'; return; }
    ui.subsetPlaying = true;
    $('btn-sub-play').textContent = '⏸ 暂停';
    const tick = () => {
      if (!ui.subsetPlaying) return;
      if (ui.subsetIdx >= ui.subsetSteps.length - 1) { ui.subsetPlaying = false; $('btn-sub-play').textContent = '▶ 演示'; return; }
      ui.subsetIdx += 1;
      renderSubset();
      setTimeout(tick, 520);
    };
    setTimeout(tick, 520);
  }

  /* ---------- Hopcroft ---------- */
  function asDfaForHopcroft(fa) {
    const type = AutomataCore.analyzeType(fa);
    if (type.isNfa) return AutomataCore.subsetConstruct(fa);
    return AutomataCore.completeDFA(AutomataCore.cloneFA(fa));
  }

  function rebuildHop() {
    const dfa = asDfaForHopcroft(ui.fa);
    ui.hop = AutomataCore.buildHopcroftSteps(dfa);
    ui.hop.dfa = dfa;
    ui.hopIdx = 0;
    ui.hopPlaying = false;
  }

  function partitionColorMap(step) {
    const map = {};
    (step.partition || []).forEach((b, i) => {
      const color = HOP_COLORS[(b.colorIndex != null ? b.colorIndex : i) % HOP_COLORS.length];
      (b.members || []).forEach((m) => { map[m] = color; });
    });
    return map;
  }

  function renderHop() {
    if (!ui.hop || !ui.hop.steps.length) return;
    const st = ui.hop.steps[Math.min(ui.hopIdx, ui.hop.steps.length - 1)];
    $('hop-step-counter').textContent = ui.hopIdx + ' / ' + (ui.hop.steps.length - 1);
    $('hop-message').textContent = st.message || '';
    const minFa = st.minDfa || (ui.hop && ui.hop.minDfa);
    if (minFa && minFa.states) {
      const alias = minFa.states
        .map((s) => (graphLabel(minFa, s) !== fullLabel(s) ? graphLabel(minFa, s) + ' = ' + fullLabel(s) : null))
        .filter(Boolean);
      if (alias.length) $('hop-message').textContent += ' ｜ 图中缩写：' + alias.join('；');
    }
    const dfa = AutomataCore.cloneFA(ui.hop.dfa);
    ensureLayout(dfa);
    renderAutomaton($('hop-dfa-svg'), dfa, { partitionColor: partitionColorMap(st) });
    const box = $('hop-partition');
    box.innerHTML = (st.partition || []).map((b, i) => {
      const color = HOP_COLORS[(b.colorIndex != null ? b.colorIndex : i) % HOP_COLORS.length];
      return '<span class="hop-block" style="border-color:' + color + ';box-shadow:0 0 12px ' + color + '55">' +
        '<span class="tag" style="color:' + color + '">P' + i + '</span> ' +
        (b.members || []).map((m) => '<span class="chip" style="border-color:' + color + ';color:' + color + ';background:transparent">' + labelOf(dfa, m) + '</span>').join('') +
        '</span>';
    }).join('');
    if (st.splitDetail) {
      $('hop-split-log').textContent = '拆分依据：' + (st.splitDetail.reason || '') +
        '  保留 {' + (st.splitDetail.kept || []).join(',') + '}  分出 {' + (st.splitDetail.moved || []).join(',') + '}';
    } else {
      $('hop-split-log').textContent = st.splitter ? ('当前分割符：块 {' + (st.splitter.blockMembers || []).join(',') + '}  字符 ' + st.splitter.symbol) : '';
    }
    const stats = ui.hop.stats || {};
    $('hop-stats').textContent = '状态 ' + (stats.before || dfa.states.length) + ' → ' + (stats.after || '…') +
      (stats.reduction != null ? ('  削减 ' + Math.round(stats.reduction * 100) + '%') : '');
    if (st.minDfa || ui.hopIdx === ui.hop.steps.length - 1) {
      const min = AutomataCore.cloneFA(st.minDfa || ui.hop.minDfa);
      AutomataCore.layoutCircle(min, 280, 200, Math.max(130, 70 + min.states.length * 18));
      renderAutomaton($('hop-min-svg'), min, {});
    } else {
      $('hop-min-svg').innerHTML = '';
    }
  }

  function playHop() {
    if (ui.hopPlaying) { ui.hopPlaying = false; $('btn-hop-play').textContent = '▶ 演示'; return; }
    ui.hopPlaying = true;
    $('btn-hop-play').textContent = '⏸ 暂停';
    const tick = () => {
      if (!ui.hopPlaying) return;
      if (ui.hopIdx >= ui.hop.steps.length - 1) { ui.hopPlaying = false; $('btn-hop-play').textContent = '▶ 演示'; return; }
      ui.hopIdx += 1;
      renderHop();
      setTimeout(tick, 560);
    };
    setTimeout(tick, 560);
  }

  /* ---------- Turing UI ---------- */
  function tmPresetByKey(key) {
    return TURING_PRESETS.find((p) => p.key === key) || TURING_PRESETS[0];
  }

  function displaySym(ch, blank) {
    if (ch === blank || ch === '_' || ch === '' || ch == null) return '␣';
    return ch;
  }

  function loadTmPreset(key, variantKey) {
    let p = tmPresetByKey(key);
    if (variantKey) {
      const v = TURING_PRESETS.find((x) => x.key === variantKey);
      if (v) p = v;
    }
    ui.tmPreset = p.key;
    ui.tmMachine = clone(p.data);
    const input = p.defaultInput != null ? p.defaultInput : (p.data.input || '');
    $('tm-input').value = input;
    $('tm-preset-desc').textContent = p.desc || '';
    $('tm-expected-note').textContent = p.expectedNote || '';
    resetTm(input);
    renderTmRules();
    renderTmGraph();
  }

  function makeSim(machine, input) {
    if (TuringCore.Simulator) return new TuringCore.Simulator(machine, input);
    if (TuringCore.createSimulator) return TuringCore.createSimulator(machine, input);
    throw new Error('TuringCore simulator missing');
  }

  function resetTm(input) {
    stopTmPlay();
    const maxSteps = Number($('tm-max-steps').value || 5000);
    ui.tmMachine.maxSteps = maxSteps;
    ui.tmSim = makeSim(ui.tmMachine, input);
    ui.tmHistory = [snapshotTm()];
    ui.tmPhase = '';
    renderTm();
  }

  function snapshotTm() {
    const s = ui.tmSim.getState();
    return clone(s);
  }

  function tmStatusText(st) {
    if (st === 'ACCEPT') return '接受停机';
    if (st === 'REJECT' || st === 'NO_RULE') return '拒绝停机';
    if (st === 'HALT') return '普通停机';
    if (st === 'MAX_STEPS') return '达到安全步数上限';
    if (st === 'RUNNING') return '运行中';
    return '就绪';
  }

  function renderTm() {
    const st = ui.tmSim.getState();
    const blank = ui.tmMachine.blank || '_';
    $('tm-stat-steps').textContent = '步 ' + st.step;
    $('tm-stat-state').textContent = '态 ' + st.state;
    $('tm-stat-head').textContent = '头 ' + st.head;
    const ones = TuringCore.countSymbol(st.tape, '1');
    $('tm-stat-ones').textContent = '1计 ' + ones;
    $('tm-stat-status').textContent = tmStatusText(st.status);
    $('tm-head-state').textContent = st.state;
    $('tm-led-l').classList.toggle('on', st.lastMove === 'L');
    $('tm-led-r').classList.toggle('on', st.lastMove === 'R');
    $('tm-phase-r').classList.toggle('on', ui.tmPhase === 'r');
    $('tm-phase-w').classList.toggle('on', ui.tmPhase === 'w');
    $('tm-phase-m').classList.toggle('on', ui.tmPhase === 'm');

    const win = TuringCore.tapeWindow(st.tape, st.head, 10, blank);
    const track = $('tm-tape-track');
    track.innerHTML = '';
    win.cells.forEach((c) => {
      const d = document.createElement('div');
      const blankish = c.symbol === blank || c.symbol === '_' || c.symbol == null;
      d.className = 'tape-cell' + (c.isHead ? ' is-head' : '') + (blankish ? ' is-blank' : '');
      d.textContent = displaySym(c.symbol, blank);
      d.title = '写入单元格 ' + c.index;
      d.addEventListener('click', () => {
        const nv = prompt('写入符号（空白用 _）', blankish ? '_' : c.symbol);
        if (nv == null) return;
        TuringCore.writeCell(ui.tmSim.current.tape, c.index, nv === '' ? blank : nv, blank);
        renderTm();
      });
      const idx = document.createElement('span');
      idx.className = 'idx';
      idx.textContent = String(c.index);
      d.appendChild(idx);
      track.appendChild(d);
    });

    const verdict = $('tm-verdict');
    verdict.classList.remove('is-accept', 'is-reject');
    if (st.status === 'ACCEPT' || st.status === 'HALT') verdict.classList.add('is-accept');
    if (st.status === 'REJECT' || st.status === 'NO_RULE' || st.status === 'MAX_STEPS') verdict.classList.add('is-reject');
    $('tm-verdict-text').textContent = tmStatusText(st.status);
    $('tm-verdict-meta').textContent = '纸带 ' + (TuringCore.tapeToString(st.tape, blank) || 'ε');

    const hit = st.lastRuleIndex;
    [...$('tm-rules-body').querySelectorAll('tr')].forEach((tr, i) => {
      tr.classList.toggle('is-active-row', hit === i);
      if (hit === i) tr.scrollIntoView({ block: 'nearest' });
    });

    renderTmGraph(st);
    drawSpacetime();
    const halted = st.status && st.status !== 'RUNNING' && st.status !== 'READY';
    $('btn-tm-step').disabled = !!halted && st.status !== 'READY';
    const backDepth = ui.tmSim.historyLength ? ui.tmSim.historyLength() : (ui.tmSim.stack ? ui.tmSim.stack.length : st.step);
    $('btn-tm-back').disabled = backDepth <= 0;
  }

  function renderTmRules() {
    const body = $('tm-rules-body');
    body.innerHTML = (ui.tmMachine.rules || []).map((r, i) =>
      '<tr data-i="' + i + '">' +
      '<td><input data-f="state" value="' + r.state + '"></td>' +
      '<td><input data-f="read" value="' + r.read + '"></td>' +
      '<td><input data-f="write" value="' + r.write + '"></td>' +
      '<td><select data-f="move"><option' + (r.move === 'L' ? ' selected' : '') + '>L</option><option' + (r.move === 'R' ? ' selected' : '') + '>R</option><option' + (r.move === 'S' ? ' selected' : '') + '>S</option></select></td>' +
      '<td><input data-f="next" value="' + r.next + '"></td>' +
      '<td><button type="button" class="btn btn-xs btn-crimson" data-del="' + i + '">删</button></td>' +
      '</tr>'
    ).join('');
    body.querySelectorAll('input,select').forEach((el) => {
      el.addEventListener('change', () => {
        const tr = el.closest('tr');
        const i = Number(tr.getAttribute('data-i'));
        const f = el.getAttribute('data-f');
        ui.tmMachine.rules[i][f] = el.value;
        resetTm($('tm-input').value);
        renderTmRules();
      });
    });
    body.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.tmMachine.rules.splice(Number(btn.getAttribute('data-del')), 1);
        resetTm($('tm-input').value);
        renderTmRules();
      });
    });
  }

  function renderTmGraph(st) {
    const svg = $('tm-graph-svg');
    const m = ui.tmMachine;
    const states = (m.states && m.states.length) ? m.states : uniqueStatesFromRules(m);
    const fake = {
      states: states.map((s, i) => ({
        id: s.id, label: s.id, accept: !!(s.accept || (m.accept || []).includes(s.id)),
        start: s.id === m.start, x: 0, y: 0,
      })),
      transitions: [],
      start: m.start,
      accepts: m.accept || [],
    };
    const seen = new Set();
    (m.rules || []).forEach((r) => {
      const k = r.state + '>' + r.next + '>' + r.read + '/' + r.write + ',' + r.move;
      if (seen.has(r.state + '>' + r.next)) {
        const t = fake.transitions.find((x) => x.from === r.state && x.to === r.next);
        if (t) t.symbol += ' | ' + r.read + '/' + r.write + ',' + r.move;
        return;
      }
      seen.add(r.state + '>' + r.next);
      fake.transitions.push({ id: k, from: r.state, to: r.next, symbol: r.read + '/' + r.write + ',' + r.move });
    });
    AutomataCore.layoutCircle(fake, 210, 140, 90);
    fake.states.forEach((s) => { s.x += 20; s.y += 10; });
    renderAutomaton(svg, fake, { active: st ? [st.state] : [m.start] });
  }

  function uniqueStatesFromRules(m) {
    const ids = new Set([m.start]);
    (m.rules || []).forEach((r) => { ids.add(r.state); ids.add(r.next); });
    (m.accept || []).forEach((x) => ids.add(x));
    (m.reject || []).forEach((x) => ids.add(x));
    return [...ids].map((id) => ({ id, accept: (m.accept || []).includes(id) }));
  }

  function drawSpacetime() {
    const canvas = $('tm-spacetime-canvas');
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#0b1422';
    ctx.fillRect(0, 0, w, h);
    const frames = typeof ui.tmSim.history === 'function'
      ? ui.tmSim.history()
      : ((ui.tmSim.history && ui.tmSim.history.length) ? ui.tmSim.history : ui.tmHistory);
    const maxShow = Math.min(frames.length, 80);
    const slice = frames.slice(-maxShow);
    const cellW = Math.max(4, Math.floor(w / 60));
    const cellH = Math.max(3, Math.floor(h / Math.max(8, slice.length)));
    const blank = (ui.tmMachine && ui.tmMachine.blank) || '_';
    slice.forEach((fr, row) => {
      const tape = fr.tape;
      const head = fr.head;
      for (let i = -30; i <= 30; i++) {
        const abs = i + 30;
        const sym = TuringCore.readCell(tape, i, blank);
        const x = abs * cellW;
        const y = row * cellH;
        if (sym === '1') ctx.fillStyle = '#34d399';
        else if (sym === '0') ctx.fillStyle = '#38bdf8';
        else if (sym && sym !== blank && sym !== '_' && sym !== '␣') ctx.fillStyle = '#e879f9';
        else ctx.fillStyle = '#132033';
        ctx.fillRect(x, y, cellW - 1, cellH - 1);
        if (i === head) {
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(x, y, cellW - 1, 2);
        }
      }
    });
    // guarantee some non-zero pixels even at step 0
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(2, 2, 6, 6);
    $('tm-hist-meta').textContent = '已记录 ' + frames.length + ' 帧 · 当前步 ' + ui.tmSim.getState().step;
  }

  function stopTmPlay() {
    ui.tmPlaying = false;
    if (ui.tmPlayTimer) { clearTimeout(ui.tmPlayTimer); ui.tmPlayTimer = null; }
    $('btn-tm-play').textContent = '▶ 运行';
  }

  function tmSpeedMs() {
    const v = Number($('tm-speed').value || 4);
    return Math.max(30, 720 - v * 68);
  }

  function stepTmOnce() {
    const st = ui.tmSim.getState();
    if (st.status && st.status !== 'RUNNING' && st.status !== 'READY') return false;
    ui.tmPhase = 'r';
    renderTm();
    ui.tmSim.step();
    ui.tmHistory.push(snapshotTm());
    ui.tmPhase = 'w';
    renderTm();
    ui.tmPhase = 'm';
    renderTm();
    ui.tmPhase = '';
    renderTm();
    return true;
  }

  function playTm() {
    if (ui.tmPlaying) { stopTmPlay(); return; }
    ui.tmPlaying = true;
    $('btn-tm-play').textContent = '⏸ 暂停';
    const tick = () => {
      if (!ui.tmPlaying) return;
      const ok = stepTmOnce();
      const st = ui.tmSim.getState();
      if (!ok || (st.status && st.status !== 'RUNNING' && st.status !== 'READY')) { stopTmPlay(); renderTm(); return; }
      ui.tmPlayTimer = setTimeout(tick, tmSpeedMs());
    };
    ui.tmPlayTimer = setTimeout(tick, tmSpeedMs());
  }

  function finishTm() {
    stopTmPlay();
    const max = Number($('tm-max-steps').value || 5000);
    let guard = 0;
    while (guard++ < max) {
      const st = ui.tmSim.getState();
      if (st.status && st.status !== 'RUNNING' && st.status !== 'READY') break;
      ui.tmSim.step();
      ui.tmHistory.push(snapshotTm());
    }
    renderTm();
  }

  /* ---------- tabs / wiring ---------- */
  function setMainTab(tab) {
    ui.mainTab = tab;
    $('tab-automata').setAttribute('aria-selected', tab === 'automata' ? 'true' : 'false');
    $('tab-turing').setAttribute('aria-selected', tab === 'turing' ? 'true' : 'false');
    $('panel-automata').classList.toggle('is-active', tab === 'automata');
    $('panel-turing').classList.toggle('is-active', tab === 'turing');
    if (tab === 'turing') { renderTm(); renderTmGraph(ui.tmSim.getState()); }
    else renderAllFa();
  }

  function setFaSub(sub) {
    ui.faSub = sub;
    ['edit', 'subset', 'hopcroft'].forEach((k) => {
      $('subtab-' + (k === 'hopcroft' ? 'hopcroft' : k)).setAttribute('aria-selected', k === sub ? 'true' : 'false');
    });
    $('view-fa-edit').classList.toggle('is-active', sub === 'edit');
    $('view-fa-subset').classList.toggle('is-active', sub === 'subset');
    $('view-fa-hopcroft').classList.toggle('is-active', sub === 'hopcroft');
    if (sub === 'subset') { rebuildSubset(); renderSubset(); }
    if (sub === 'hopcroft') { rebuildHop(); renderHop(); }
    if (sub === 'edit') renderFaSim();
  }

  function fillPresetSelects() {
    $('fa-preset').innerHTML = AUTOMATA_PRESETS.map((p) => '<option value="' + p.key + '">' + p.name + '</option>').join('');
    $('tm-preset').innerHTML = TURING_PRESETS.filter((p) => p.key !== 'bb4').map((p) => '<option value="' + p.key + '">' + p.name + '</option>').join('');
    const bb4 = TURING_PRESETS.find((p) => p.key === 'bb4');
    if (bb4) {
      $('tm-variant').hidden = false;
      $('tm-variant').innerHTML = '<option value="bb3">三态 BB(3)</option><option value="bb4">四态 BB(4)</option>';
    }
  }

  function bindUi() {
    $('tab-automata').onclick = () => setMainTab('automata');
    $('tab-turing').onclick = () => setMainTab('turing');
    $('btn-legend').onclick = () => $('legend-pop').classList.toggle('is-open');
    $('fa-preset').onchange = () => loadFaPreset($('fa-preset').value);
    $('subtab-edit').onclick = () => setFaSub('edit');
    $('subtab-subset').onclick = () => setFaSub('subset');
    $('subtab-hopcroft').onclick = () => setFaSub('hopcroft');
    $('btn-fa-load-str').onclick = () => { ui.faInput = $('fa-sim-input').value; rebuildFaSim(); };
    $('btn-fa-reset').onclick = () => { ui.faStep = 0; stopFaPlay(); renderFaSim(); };
    $('btn-fa-back').onclick = () => { if (ui.faStep > 0) { ui.faStep -= 1; renderFaSim(); } };
    $('btn-fa-step').onclick = () => { if (ui.faStep < ui.faTrace.length - 1) { ui.faStep += 1; renderFaSim(); } };
    $('btn-fa-play').onclick = playFa;
    $('btn-fa-run-batch').onclick = () => {
      (ui.fa.tests || []).forEach((t, i) => {
        const got = AutomataCore.accepts(ui.fa, t.input);
        ui.batchResults[i] = { got, ok: got === !!t.expected };
      });
      renderBatch();
    };
    $('btn-fa-test-add').onclick = () => {
      ui.fa.tests = ui.fa.tests || [];
      ui.fa.tests.push({ input: $('fa-test-add-input').value, expected: $('fa-test-add-exp').value === 'true' });
      ui.batchResults = {};
      renderBatch();
    };
    $('btn-fa-add').onclick = () => addStateAt(180 + Math.random() * 200, 120 + Math.random() * 140);
    $('btn-fa-start').onclick = () => { ui.faTool = 'start'; toast('请点击要设为初态的节点'); };
    $('btn-fa-accept').onclick = () => {
      if (!ui.faSelected) return toast('请先选中状态');
      const s = stateById(ui.fa, ui.faSelected);
      s.accept = !s.accept;
      ui.fa.accepts = ui.fa.states.filter((x) => x.accept).map((x) => x.id);
      rebuildFaSim(); renderAllFa();
    };
    $('btn-fa-link').onclick = () => { ui.faTool = 'link'; $('btn-fa-link').classList.add('is-on'); toast('依次点击起点与终点以连接转移'); };
    $('btn-fa-delete').onclick = deleteSelected;
    $('btn-fa-layout-layer').onclick = () => { AutomataCore.layoutLayered(ui.fa); renderFaSim(); };
    $('btn-fa-layout-circle').onclick = () => {
      const svg = $('fa-editor-svg');
      AutomataCore.layoutCircle(ui.fa, (svg.clientWidth || 640) / 2, (svg.clientHeight || 360) / 2, Math.min(svg.clientWidth, svg.clientHeight) / 3);
      renderFaSim();
    };
    $('btn-fa-fit').onclick = () => { AutomataCore.layoutLayered(ui.fa); renderFaSim(); };

    $('btn-sub-reset').onclick = () => { ui.subsetIdx = 0; renderSubset(); };
    $('btn-sub-back').onclick = () => { if (ui.subsetIdx > 0) { ui.subsetIdx -= 1; renderSubset(); } };
    $('btn-sub-step').onclick = () => { if (ui.subsetIdx < ui.subsetSteps.length - 1) { ui.subsetIdx += 1; renderSubset(); } };
    $('btn-sub-end').onclick = () => { ui.subsetIdx = ui.subsetSteps.length - 1; renderSubset(); };
    $('btn-sub-play').onclick = playSubset;
    $('btn-sub-verify').onclick = () => {
      const last = ui.subsetSteps[ui.subsetSteps.length - 1];
      const dfa = last.dfa;
      const tests = (ui.fa.tests || []).map((t) => t.input);
      const eqT = AutomataCore.checkEquivalence(ui.fa, dfa, tests);
      const eqL = AutomataCore.languageEquivalent(ui.fa, dfa);
      $('sub-verify-result').textContent = (eqL.equivalent && eqT.equivalent)
        ? '验证通过：NFA 与 DFA 识别语言等价。'
        : ('发现不等价' + (eqL.counterexample != null ? '，反例：' + (eqL.counterexample === '' ? 'ε' : eqL.counterexample) : ''));
    };
    $('btn-sub-apply').onclick = () => {
      const dfa = ui.subsetSteps[ui.subsetSteps.length - 1].dfa;
      ui.fa = AutomataCore.cloneFA(dfa);
      ensureLayout(ui.fa);
      setFaSub('edit');
      rebuildFaSim(); rebuildHop(); renderAllFa();
    };
    $('btn-sub-to-hopcroft').onclick = () => {
      const dfa = ui.subsetSteps[ui.subsetSteps.length - 1].dfa;
      ui.fa = AutomataCore.cloneFA(dfa);
      ensureLayout(ui.fa);
      setFaSub('hopcroft');
    };

    $('btn-hop-reset').onclick = () => { ui.hopIdx = 0; renderHop(); };
    $('btn-hop-back').onclick = () => { if (ui.hopIdx > 0) { ui.hopIdx -= 1; renderHop(); } };
    $('btn-hop-step').onclick = () => { if (ui.hopIdx < ui.hop.steps.length - 1) { ui.hopIdx += 1; renderHop(); } };
    $('btn-hop-end').onclick = () => { ui.hopIdx = ui.hop.steps.length - 1; renderHop(); };
    $('btn-hop-play').onclick = playHop;
    $('btn-hop-verify').onclick = () => {
      const eq = AutomataCore.languageEquivalent(ui.hop.dfa, ui.hop.minDfa);
      $('hop-verify-result').textContent = eq.equivalent ? '验证通过：最小化前后语言等价。' : ('不等价，反例 ' + eq.counterexample);
    };
    $('btn-hop-apply').onclick = () => {
      ui.fa = AutomataCore.cloneFA(ui.hop.minDfa);
      ensureLayout(ui.fa);
      setFaSub('edit');
      rebuildFaSim(); renderAllFa();
    };

    $('tm-preset').onchange = () => {
      const key = $('tm-preset').value;
      $('tm-variant').hidden = key !== 'bb3';
      loadTmPreset(key);
    };
    $('tm-variant').onchange = () => loadTmPreset('bb3', $('tm-variant').value);
    $('btn-tm-load').onclick = () => resetTm($('tm-input').value);
    $('btn-tm-reset').onclick = () => resetTm($('tm-input').value);
    $('btn-tm-back').onclick = () => { ui.tmSim.stepBack(); renderTm(); };
    $('btn-tm-step').onclick = () => stepTmOnce();
    $('btn-tm-play').onclick = playTm;
    $('btn-tm-finish').onclick = finishTm;
    $('tm-max-steps').onchange = () => resetTm($('tm-input').value);
    $('btn-tm-rule-add').onclick = () => {
      ui.tmMachine.rules.push({ id: 'r' + Date.now(), state: ui.tmMachine.start, read: '_', write: '_', move: 'R', next: ui.tmMachine.start });
      renderTmRules();
      resetTm($('tm-input').value);
    };

    window.addEventListener('resize', () => { if (ui.mainTab === 'automata') renderAllFa(); else renderTm(); });
    bindEditor();
  }

  function boot() {
    fillPresetSelects();
    bindUi();
    loadFaPreset('end01');
    loadTmPreset('bin-inc');
    setMainTab('automata');
    setFaSub('edit');
    // leave the default string partially highlighted: stay at step 0 with start closure lit
    renderFaSim();
  }

  window.__AUTOMATA_STUDIO__ = {
    AutomataCore,
    AUTOMATA_PRESETS,
    TuringCore,
    TURING_PRESETS,
    getState() {
      const fr = ui.fa ? faFrame() : { active: [] };
      const tm = ui.tmSim ? ui.tmSim.getState() : { step: 0 };
      return {
        mainTab: ui.mainTab,
        faPreset: ui.faPreset,
        faType: ui.fa ? AutomataCore.analyzeType(ui.fa).type : '',
        faActive: fr.active || [],
        faAccepted: ui.fa ? AutomataCore.accepts(ui.fa, ui.faInput) : false,
        faStateCount: ui.fa ? ui.fa.states.length : 0,
        tmPreset: ui.tmPreset,
        tmStep: tm.step || 0,
        tmStatus: tm.status || '',
      };
    },
    addStateAt,
    simulateTmPreset(key, input, maxSteps) {
      const p = tmPresetByKey(key);
      const r = TuringCore.simulate(p.data, input, maxSteps);
      return {
        status: r.status,
        step: r.step,
        state: r.state,
        head: r.head,
        tape: r.tapeString,
        ones: r.ones,
        halted: r.halted,
      };
    },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
