/* ==========================================================================
   AgentFlow Studio · Application (vanilla JS, zero dependencies)
   ========================================================================== */
(function () {
  'use strict';

  const E = window.AgentFlowEngine;
  const NODE_W = 204;
  const NODE_H = 104;
  const HEADER_H = 46;
  const COND_SUMMARY_H = 22;
  const COND_ROW_H = 26;
  const FOOT_H = 28;
  const BRANCH_COLORS = ['#fbbf5a', '#fb923c', '#f472b6', '#38bdf8', '#a78bfa', '#2dd4bf'];
  const MIN_ZOOM = 0.4;
  const MAX_ZOOM = 2.0;
  const OP_SYMBOLS = { eq: '==', neq: '!=', contains: '⊃', not_contains: '⊅', gt: '>', gte: '≥', lt: '<', lte: '≤', exists: '✓', starts_with: '^=', ends_with: '=$' };

  const $ = sel => document.querySelector(sel);
  const esc = E.escapeHtml;

  function rawWorkflow() {
    const wf = E.defaultWorkflow();
    wf.knowledgeBase = E.defaultKnowledgeBase();
    return wf;
  }

  const state = {
    workflow: rawWorkflow(),
    selection: { type: null, id: null },
    view: { x: 0, y: 0, zoom: 0.7 },
    targetView: { x: 0, y: 0, zoom: 0.7 },
    activeTab: 'inspector',
    nodeStates: {},
    edgeStates: {},
    edgeMid: {},
    isPanKey: false,
    isPanning: false,
    isRunning: false,
    historyStack: [],
    historyIndex: -1,
    historyTimer: null,
    drag: null,
    connecting: null,
    modal: null,
    kbState: { query: '', selectedId: null },
    lastTemplateField: null,
    /* Phase 4 · execution / trace / replay */
    runHistory: [],
    activeRunId: null,
    liveRun: null,
    runSeq: 0,
    runToken: 0,
    runSpeed: 1,
    replay: null,
    replayTimer: null,
    dockRunId: null,
    dockHidden: false,
    dockCollapsed: false,
    dockStreaming: false,
    dockRawText: '',
    runWallStart: 0
  };

  const dom = {};
  let viewRaf = null;

  /* ------------------------------------------------------------------------
     Common helpers
     ------------------------------------------------------------------------ */
  function getNode(id) { return state.workflow.nodes.find(n => n.id === id) || null; }
  function getEdge(id) { return state.workflow.edges.find(e => e.id === id) || null; }
  function selectedNode() { return state.selection.type === 'node' ? getNode(state.selection.id) : null; }
  function selectedEdge() { return state.selection.type === 'edge' ? getEdge(state.selection.id) : null; }

  function uid(prefix, existing) {
    const set = existing instanceof Set ? existing : new Set(existing || []);
    let n = 1, id;
    do { id = prefix + n++; } while (set.has(id));
    return id;
  }

  function toast(msg, type, ms) {
    if (!dom.toasts) return;
    const t = type || 'info';
    const icons = { success: 'ico-check', error: 'ico-alert', warn: 'ico-alert', info: 'ico-info' };
    const el = document.createElement('div');
    el.className = 'toast ' + t;
    el.innerHTML = `<svg><use href="#${icons[t] || 'ico-info'}"></use></svg><span>${esc(msg)}</span>`;
    dom.toasts.appendChild(el);
    while (dom.toasts.children.length > 4) dom.toasts.firstElementChild.remove();
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 280);
    }, ms || 2800);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (err) { /* fall through to execCommand */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (err) { return false; }
  }

  /* ------------------------------------------------------------------------
     Undo / redo history (nodes + edges + name)
     ------------------------------------------------------------------------ */
  function workflowSnapshot() {
    return JSON.stringify({ name: state.workflow.name, nodes: state.workflow.nodes, edges: state.workflow.edges });
  }

  function updateUndoButtons() {
    if (dom.btnUndo) dom.btnUndo.disabled = state.historyIndex <= 0;
    if (dom.btnRedo) dom.btnRedo.disabled = state.historyIndex >= state.historyStack.length - 1;
  }

  function commitHistory() {
    if (state.historyTimer) { clearTimeout(state.historyTimer); state.historyTimer = null; }
    const snap = workflowSnapshot();
    if (state.historyIndex >= 0 && state.historyStack[state.historyIndex] === snap) { updateUndoButtons(); return; }
    state.historyStack = state.historyStack.slice(0, state.historyIndex + 1);
    state.historyStack.push(snap);
    if (state.historyStack.length > 80) state.historyStack.shift();
    state.historyIndex = state.historyStack.length - 1;
    updateUndoButtons();
  }

  function scheduleHistory() {
    if (state.historyTimer) clearTimeout(state.historyTimer);
    state.historyTimer = setTimeout(() => { state.historyTimer = null; commitHistory(); }, 220);
  }

  function restoreSnapshot(snap) {
    const data = JSON.parse(snap);
    state.workflow.name = data.name;
    state.workflow.nodes = data.nodes;
    state.workflow.edges = data.edges;
    if (state.selection.type === 'node' && !getNode(state.selection.id)) state.selection = { type: null, id: null };
    if (state.selection.type === 'edge' && !getEdge(state.selection.id)) state.selection = { type: null, id: null };
    state.nodeStates = {};
    state.edgeStates = {};
    if (typeof resetRunDisplay === 'function') resetRunDisplay();
  }

  function undo() {
    if (state.isRunning) { toast('工作流运行中，暂不可撤销', 'warn'); return; }
    if (state.historyTimer) commitHistory();
    if (state.historyIndex <= 0) return;
    state.historyIndex--;
    restoreSnapshot(state.historyStack[state.historyIndex]);
    renderAll();
    updateWorkflowName();
    toast('已撤销上一步操作', 'info', 1500);
  }

  function redo() {
    if (state.isRunning) { toast('工作流运行中，暂不可重做', 'warn'); return; }
    if (state.historyIndex >= state.historyStack.length - 1) return;
    state.historyIndex++;
    restoreSnapshot(state.historyStack[state.historyIndex]);
    renderAll();
    updateWorkflowName();
    toast('已重做', 'info', 1400);
  }

  /* ------------------------------------------------------------------------
     Geometry helpers
     ------------------------------------------------------------------------ */
  function nodeGeometry(node) {
    if (node.type === 'condition') {
      const branches = (node.config && Array.isArray(node.config.branches)) ? node.config.branches : [];
      const rows = branches.length + 1;
      const height = HEADER_H + COND_SUMMARY_H + rows * COND_ROW_H + FOOT_H;
      const outputs = branches.map((b, i) => ({
        id: 'branch_' + b.id,
        label: b.name || '分支',
        y: HEADER_H + COND_SUMMARY_H + i * COND_ROW_H + COND_ROW_H / 2
      }));
      outputs.push({
        id: 'else',
        label: (node.config && node.config.elseLabel) || '否则',
        y: HEADER_H + COND_SUMMARY_H + branches.length * COND_ROW_H + COND_ROW_H / 2
      });
      return { width: NODE_W, height, inputs: [{ id: 'in', y: height / 2 }], outputs };
    }
    return { width: NODE_W, height: NODE_H, inputs: [{ id: 'in', y: NODE_H / 2 }], outputs: [{ id: 'out', y: NODE_H / 2 }] };
  }

  function portWorldPos(node, portId, dir) {
    const geom = nodeGeometry(node);
    if (dir === 'in') {
      const p = geom.inputs.find(x => x.id === (portId || 'in')) || geom.inputs[0];
      return { x: node.position.x, y: node.position.y + (p ? p.y : geom.height / 2) };
    }
    const p = geom.outputs.find(x => x.id === portId) || geom.outputs[0];
    return { x: node.position.x + NODE_W, y: node.position.y + (p ? p.y : geom.height / 2) };
  }

  function bezierPath(from, to) {
    const dx = Math.max(44, Math.abs(to.x - from.x) * 0.46);
    const c1 = { x: from.x + dx, y: from.y };
    const c2 = { x: to.x - dx, y: to.y };
    const d = `M ${from.x.toFixed(2)} ${from.y.toFixed(2)} C ${c1.x.toFixed(2)} ${c1.y.toFixed(2)}, ${c2.x.toFixed(2)} ${c2.y.toFixed(2)}, ${to.x.toFixed(2)} ${to.y.toFixed(2)}`;
    const mid = { x: (from.x + 3 * c1.x + 3 * c2.x + to.x) / 8, y: (from.y + 3 * c1.y + 3 * c2.y + to.y) / 8 };
    return { d, mid, from, to, c1, c2 };
  }

  function edgeGeometry(edge) {
    const src = getNode(edge.source);
    const tgt = getNode(edge.target);
    if (!src || !tgt) return null;
    return bezierPath(portWorldPos(src, edge.sourcePort || 'out', 'out'), portWorldPos(tgt, edge.targetPort || 'in', 'in'));
  }

  function screenToWorld(clientX, clientY) {
    const rect = dom.viewport.getBoundingClientRect();
    return { x: (clientX - rect.left - state.view.x) / state.view.zoom, y: (clientY - rect.top - state.view.y) / state.view.zoom };
  }

  /* ------------------------------------------------------------------------
     View transform
     ------------------------------------------------------------------------ */
  function applyView() {
    const v = state.view;
    if (dom.world) dom.world.style.transform = `translate(${v.x.toFixed(2)}px, ${v.y.toFixed(2)}px) scale(${v.zoom.toFixed(4)})`;
    if (dom.grid) {
      dom.grid.style.setProperty('--grid-size', (24 * v.zoom).toFixed(2) + 'px');
      dom.grid.style.setProperty('--grid-x', v.x.toFixed(2) + 'px');
      dom.grid.style.setProperty('--grid-y', v.y.toFixed(2) + 'px');
    }
    const zv = dom.zoomControls ? dom.zoomControls.querySelector('.zoom-val') : null;
    if (zv) zv.textContent = Math.round(v.zoom * 100) + '%';
    positionEdgeMenu();
  }

  function requestViewFrame() {
    if (viewRaf) return;
    const tick = () => {
      const dx = state.targetView.x - state.view.x;
      const dy = state.targetView.y - state.view.y;
      const dz = state.targetView.zoom - state.view.zoom;
      if (Math.abs(dx) < 0.2 && Math.abs(dy) < 0.2 && Math.abs(dz) < 0.0004) {
        state.view.x = state.targetView.x;
        state.view.y = state.targetView.y;
        state.view.zoom = state.targetView.zoom;
        applyView();
        viewRaf = null;
        return;
      }
      state.view.x += dx * 0.26;
      state.view.y += dy * 0.26;
      state.view.zoom += dz * 0.26;
      applyView();
      viewRaf = requestAnimationFrame(tick);
    };
    viewRaf = requestAnimationFrame(tick);
  }

  function zoomAt(clientX, clientY, factor) {
    const rect = dom.viewport.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    const base = viewRaf ? state.targetView : state.view;
    const newZoom = E.clamp(base.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    if (Math.abs(newZoom - base.zoom) < 0.0001) return;
    const wx = (cx - base.x) / base.zoom;
    const wy = (cy - base.y) / base.zoom;
    state.targetView.zoom = newZoom;
    state.targetView.x = cx - wx * newZoom;
    state.targetView.y = cy - wy * newZoom;
    requestViewFrame();
  }

  function zoomTo(newZoom, center) {
    const rect = dom.viewport.getBoundingClientRect();
    const cx = center ? center.x : rect.width / 2;
    const cy = center ? center.y : rect.height / 2;
    const base = viewRaf ? state.targetView : state.view;
    const z = E.clamp(newZoom, MIN_ZOOM, MAX_ZOOM);
    const wx = (cx - base.x) / base.zoom;
    const wy = (cy - base.y) / base.zoom;
    state.targetView.zoom = z;
    state.targetView.x = cx - wx * z;
    state.targetView.y = cy - wy * z;
    requestViewFrame();
  }

  function fitView(immediate) {
    const nodes = state.workflow.nodes;
    const rect = dom.viewport.getBoundingClientRect();
    const vw = rect.width || 1000;
    const vh = rect.height || 700;
    if (!nodes.length) {
      state.targetView = { x: vw / 2, y: vh / 2, zoom: 0.8 };
      if (immediate) {
        if (viewRaf) cancelAnimationFrame(viewRaf);
        viewRaf = null;
        state.view = { ...state.targetView };
        applyView();
      } else requestViewFrame();
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    nodes.forEach(n => {
      const g = nodeGeometry(n);
      minX = Math.min(minX, n.position.x);
      minY = Math.min(minY, n.position.y);
      maxX = Math.max(maxX, n.position.x + g.width);
      maxY = Math.max(maxY, n.position.y + g.height);
    });
    const bw = Math.max(120, maxX - minX);
    const bh = Math.max(80, maxY - minY);
    const padX = 46, padY = 40;
    const zoom = E.clamp(Math.min((vw - padX * 2) / bw, (vh - padY * 2) / bh, 0.86), MIN_ZOOM, MAX_ZOOM);
    const x = (vw - bw * zoom) / 2 - minX * zoom;
    const y = (vh - bh * zoom) / 2 - minY * zoom - 8;
    state.targetView = { x, y, zoom };
    if (immediate) {
      if (viewRaf) cancelAnimationFrame(viewRaf);
      viewRaf = null;
      state.view = { ...state.targetView };
      applyView();
    } else requestViewFrame();
  }

  /* ------------------------------------------------------------------------
     Rendering: nodes / edges / canvas overlays
     ------------------------------------------------------------------------ */
  function ruleShort(branch) {
    const rules = branch && Array.isArray(branch.rules) ? branch.rules : [];
    if (!rules.length) return '未配置规则';
    const r = rules[0];
    let f = String(r.field || '').trim().replace(/^\{\{\s*|\s*\}\}$/g, '');
    const parts = f.split('.');
    if (parts.length > 1) f = parts[parts.length - 1];
    const val = r.value === undefined || r.value === null || r.value === '' ? '""' : String(r.value);
    return `${f} ${OP_SYMBOLS[r.operator] || r.operator || '=='} ${val}` + (rules.length > 1 ? ` +${rules.length - 1}` : '');
  }

  function nodeSummary(node) {
    const cfg = node.config || {};
    switch (node.type) {
      case 'start': {
        const vars = Array.isArray(cfg.variables) ? cfg.variables : [];
        return vars.length ? '变量：' + vars.map(v => v.name).join(' · ') : '未配置输入变量';
      }
      case 'llm': {
        const style = cfg.style || 'expert';
        const label = E.STYLE_LABELS[style] || style;
        const temp = Number(cfg.temperature == null ? 0.5 : cfg.temperature).toFixed(2);
        const hint = style === 'router' ? '结构化意图识别' : style === 'creative' ? '高发散创意生成' : '知识融合与结构化回答';
        return `${label} · temp ${temp} · ${hint}`;
      }
      case 'rag': {
        const docs = state.workflow.knowledgeBase ? state.workflow.knowledgeBase.length : 0;
        return `Top-K ${cfg.topK == null ? 3 : cfg.topK} · 阈值 ${Number(cfg.threshold == null ? 0.16 : cfg.threshold).toFixed(2)} · 知识库 ${docs} 篇`;
      }
      case 'code':
        return `${E.CODE_MODES[cfg.mode || 'clean'] || '文本清洗'} · ${String(cfg.input || '').slice(0, 32)}`;
      case 'tool': {
        const t = cfg.tool || 'auto';
        if (t === 'auto') return '自动路由 · 计算器 / 天气 / 网页摘要';
        return E.TOOL_LABELS[t] || t;
      }
      case 'merge': {
        const incoming = state.workflow.edges.filter(e => e.target === node.id).length;
        const map = { smart: '智能透传', concat: '拼接聚合', array: '数组聚合' };
        return `${map[cfg.strategy || 'smart']} · 汇聚 ${incoming} 路输入`;
      }
      case 'end': {
        const fmt = cfg.format === 'text' ? '纯文本' : 'Markdown';
        return `${fmt} 气泡 · ${cfg.showSources === false ? '不显示来源' : '附带来源引用'}`;
      }
      default:
        return '';
    }
  }

  function nodeStatusBadge(status) {
    switch (status) {
      case 'running': return '<span class="status-pill"><span class="sdot"></span><span class="status-text">运行中</span></span>';
      case 'success': return '<span class="status-pill"><svg><use href="#ico-check"></use></svg><span class="status-text">成功</span></span>';
      case 'error': return '<span class="status-pill"><svg><use href="#ico-x"></use></svg><span class="status-text">失败</span></span>';
      case 'skipped': return '<span class="status-pill"><svg><use href="#ico-skip"></use></svg><span class="status-text">SKIPPED</span></span>';
      default: return '<span class="status-pill"><span class="sdot"></span><span class="status-text">待运行</span></span>';
    }
  }

  function nodeMetrics(nodeState, status) {
    if (!nodeState) return '<span class="node-metrics">IDLE</span>';
    if (status === 'success') {
      const dur = nodeState.duration != null ? Math.round(nodeState.duration) + 'ms' : '';
      const tok = nodeState.tokens ? `<span class="tokens">${nodeState.tokens} tok</span>` : '';
      const parts = [dur, tok].filter(Boolean).join(' · ');
      return `<span class="node-metrics">${parts || 'OK'}</span>`;
    }
    if (status === 'skipped') return '<span class="node-metrics">—</span>';
    if (status === 'error') return '<span class="node-metrics">ERROR</span>';
    if (status === 'running') return '<span class="node-metrics">RUNNING…</span>';
    return '<span class="node-metrics">IDLE</span>';
  }

  function nodeHTML(node) {
    const meta = E.NODE_TYPES[node.type] || E.NODE_TYPES.llm;
    const geom = nodeGeometry(node);
    const st = state.nodeStates[node.id] || {};
    const status = st.status || 'idle';
    const selected = state.selection.type === 'node' && state.selection.id === node.id;
    const classes = ['node', 'type-' + node.type, 'status-' + status, selected ? 'selected' : '', st.streaming ? 'streaming' : ''].filter(Boolean).join(' ');
    const style = `width:${geom.width}px;height:${geom.height}px;transform:translate(${node.position.x}px,${node.position.y}px);--accent:${meta.color};--accent-soft:${meta.soft};--accent-border:${meta.border};`;

    let body = '';
    if (node.type === 'condition') {
      const branches = Array.isArray(node.config.branches) ? node.config.branches : [];
      const rows = branches.map((b, i) => {
        let cls = 'cond-row';
        if (status === 'success' && st.matchedPort) cls += st.matchedPort === 'branch_' + b.id ? ' cond-hit' : ' cond-skip';
        return `<div class="${cls}" style="--row-color:${BRANCH_COLORS[i % BRANCH_COLORS.length]}"><span class="row-dot"></span><span class="row-label">${esc(b.name || '未命名分支')}</span><span class="row-rule">${esc(ruleShort(b))}</span></div>`;
      }).join('');
      let elseCls = 'cond-row else';
      if (status === 'success' && st.matchedPort) elseCls += st.matchedPort === 'else' ? ' cond-hit' : ' cond-skip';
      const elseRow = `<div class="${elseCls}"><span class="row-dot"></span><span class="row-label">${esc(node.config.elseLabel || '否则')}</span><span class="row-rule">ELSE</span></div>`;
      body = `<div class="cond-summary"><svg><use href="#ico-branch"></use></svg><span>按序匹配 · 首个命中生效</span></div><div class="cond-rows">${rows}${elseRow}</div>`;
    } else {
      body = `<div class="node-body"><div class="node-summary">${esc(nodeSummary(node))}</div><div class="node-stream">${esc(st.streamTail || '')}</div></div>`;
    }

    const ports = [];
    if (node.type !== 'start') {
      const pin = geom.inputs[0] || { y: geom.height / 2 };
      ports.push(`<div class="port port-in" data-node="${esc(node.id)}" data-port="in" data-dir="in" style="top:${pin.y - 6}px" title="输入端口"></div>`);
    }
    if (node.type !== 'end') {
      geom.outputs.forEach(p => {
        ports.push(`<div class="port port-out" data-node="${esc(node.id)}" data-port="${esc(p.id)}" data-dir="out" style="top:${p.y - 6}px" title="输出端口：${esc(p.label || p.id)}"></div>`);
      });
    }

    return `<div class="${classes}" data-node-id="${esc(node.id)}" data-type="${node.type}" style="${style}" title="${esc(node.name)}">
      <div class="node-accent"></div>
      <div class="node-head">
        <div class="node-icon"><svg><use href="#${meta.icon}"></use></svg></div>
        <div class="node-titles">
          <div class="node-title">${esc(node.name)}</div>
          <div class="node-sub">${esc(meta.en)} · <span class="mono">${esc(node.id)}</span></div>
        </div>
      </div>
      ${body}
      <div class="node-foot">${nodeStatusBadge(status)}${nodeMetrics(st, status)}</div>
      ${ports.join('')}
    </div>`;
  }

  const EDGE_MARKERS = { idle: '#64748b', active: '#38bdf8', flowing: '#9af4ff', done: '#2dd4bf', skipped: '#4b5b73', error: '#ff6b6b' };

  function edgeHTML(edge, idx) {
    const geo = edgeGeometry(edge);
    if (!geo) return '';
    state.edgeMid[edge.id] = geo.mid;
    const stateName = state.edgeStates[edge.id] || 'idle';
    const selected = state.selection.type === 'edge' && state.selection.id === edge.id;
    const pathId = `edge-path-${idx}`;
    const marker = selected ? 'arrow-flow' : 'arrow-' + stateName;
    const showPulse = stateName === 'active' || stateName === 'flowing' || stateName === 'done' || selected;
    const begin = `-${((idx * 0.27) % 1.2).toFixed(2)}s`;
    const dur = stateName === 'flowing' ? 0.95 : 1.5;
    return `<g class="edge-group${selected ? ' selected' : ''}" data-edge-id="${esc(edge.id)}" data-state="${stateName}" data-source="${esc(edge.source)}" data-target="${esc(edge.target)}">
      <path class="edge-glow" d="${geo.d}"></path>
      <path class="edge-flow" d="${geo.d}"></path>
      <path id="${pathId}" class="edge-path" d="${geo.d}" marker-end="url(#${marker})"></path>
      ${showPulse ? `<circle class="edge-pulse" r="3.4"><animateMotion dur="${dur}s" repeatCount="indefinite" begin="${begin}"><mpath href="#${pathId}"></mpath></animateMotion></circle>` : ''}
      <path class="edge-hit" d="${geo.d}" data-edge-id="${esc(edge.id)}" data-source="${esc(edge.source)}" data-target="${esc(edge.target)}"></path>
    </g>`;
  }

  function renderEdges() {
    if (!dom.edgeLayer) return;
    const defs = `<defs>${Object.entries(EDGE_MARKERS).map(([key, color]) => `<marker id="arrow-${key}" viewBox="0 0 8 8" refX="7.1" refY="4" markerWidth="7.5" markerHeight="7.5" orient="auto" markerUnits="strokeWidth"><path d="M0.6 0.9 L7.2 4 L0.6 7.1 Z" fill="${color}" stroke="none"></path></marker>`).join('')}</defs>`;
    state.edgeMid = {};
    dom.edgeLayer.innerHTML = defs + state.workflow.edges.map((e, i) => edgeHTML(e, i)).join('');
    syncEdgeMenu();
  }

  function renderNodes() {
    if (!dom.nodeLayer) return;
    dom.nodeLayer.innerHTML = state.workflow.nodes.map(nodeHTML).join('');
  }

  function renderCanvasHud() {
    if (!dom.canvasHud) return;
    const nodes = state.workflow.nodes;
    const edges = state.workflow.edges;
    const topo = E.topologicalOrder(nodes, edges);
    const dagOk = !topo.hasCycle;
    const running = Object.values(state.nodeStates).some(s => s && s.status === 'running');
    const chips = [];
    chips.push(`<span class="hud-chip"><span class="hud-dot"></span><strong>${running ? '正在执行' : '画布就绪'}</strong></span>`);
    chips.push(`<span class="hud-chip"><svg><use href="#ico-layers"></use></svg><strong>${nodes.length}</strong> 节点 · <strong>${edges.length}</strong> 连线</span>`);
    chips.push(dagOk
      ? `<span class="hud-chip good"><span class="hud-dot"></span>DAG 校验通过</span>`
      : `<span class="hud-chip warn"><svg><use href="#ico-alert"></use></svg>检测到环路</span>`);
    chips.push(`<span class="hud-chip"><svg><use href="#ico-book"></use></svg>知识库 <strong>${state.workflow.knowledgeBase.length}</strong> 篇</span>`);
    dom.canvasHud.innerHTML = chips.join('');
  }

  function renderZoomControls() {
    if (!dom.zoomControls) return;
    dom.zoomControls.innerHTML = `
      <button type="button" data-zoom="out" title="缩小"><svg><use href="#ico-minus"></use></svg></button>
      <span class="zoom-val" title="点击重置为 100%">${Math.round(state.view.zoom * 100)}%</span>
      <button type="button" data-zoom="in" title="放大"><svg><use href="#ico-plus"></use></svg></button>
      <span class="zoom-sep"></span>
      <button type="button" data-zoom="fit" title="适应画布"><svg><use href="#ico-fit"></use></svg></button>`;
  }

  function renderRail() {
    if (!dom.railNodes) return;
    dom.railNodes.innerHTML = E.NODE_TYPE_ORDER.map(type => {
      const m = E.NODE_TYPES[type];
      return `<button type="button" class="rail-node" draggable="true" data-add-type="${type}" title="${esc(m.fullName)}：${esc(m.desc)}" style="--accent:${m.color};--accent-soft:${m.soft};--accent-border:${m.border}">
        <span class="rail-node-icon"><svg><use href="#${m.icon}"></use></svg></span>
        <span class="rail-node-label">${esc(m.short)}</span>
      </button>`;
    }).join('');
    const badge = $('#kbCountBadge');
    if (badge) badge.textContent = state.workflow.knowledgeBase.length;
  }

  /* ------------------------------------------------------------------------
     Edge menu
     ------------------------------------------------------------------------ */
  function syncEdgeMenu() {
    if (!dom.edgeMenu) return;
    const edge = selectedEdge();
    if (!edge || !state.edgeMid[edge.id]) {
      dom.edgeMenu.classList.add('hidden');
      dom.edgeMenu.dataset.edgeId = '';
      return;
    }
    if (dom.edgeMenu.dataset.edgeId !== edge.id) {
      const src = getNode(edge.source), tgt = getNode(edge.target);
      dom.edgeMenu.dataset.edgeId = edge.id;
      dom.edgeMenu.innerHTML = `<span class="em-label">${esc(src ? src.name : edge.source)} → ${esc(tgt ? tgt.name : edge.target)}</span><button type="button" data-action="delete-edge" data-edge-id="${esc(edge.id)}"><svg><use href="#ico-trash"></use></svg>删除连线</button>`;
    }
    dom.edgeMenu.classList.remove('hidden');
    positionEdgeMenu();
  }

  function positionEdgeMenu() {
    if (!dom.edgeMenu || dom.edgeMenu.classList.contains('hidden')) return;
    const edge = selectedEdge();
    const mid = edge ? state.edgeMid[edge.id] : null;
    if (!mid) { dom.edgeMenu.classList.add('hidden'); return; }
    const left = mid.x * state.view.zoom + state.view.x;
    const top = mid.y * state.view.zoom + state.view.y;
    dom.edgeMenu.style.left = left.toFixed(1) + 'px';
    dom.edgeMenu.style.top = Math.max(28, top).toFixed(1) + 'px';
  }

  /* ------------------------------------------------------------------------
     Upstream variable reference helpers
     ------------------------------------------------------------------------ */
  function upstreamRefs(nodeId, max) {
    const seen = new Set([nodeId]);
    const queue = [nodeId];
    const anc = [];
    while (queue.length) {
      const cur = queue.shift();
      state.workflow.edges.filter(e => e.target === cur).forEach(e => {
        if (!seen.has(e.source)) { seen.add(e.source); queue.push(e.source); anc.push(e.source); }
      });
    }
    const topo = E.topologicalOrder(state.workflow.nodes, state.workflow.edges).order.map(n => n.id);
    anc.sort((a, b) => topo.indexOf(a) - topo.indexOf(b));
    const refs = [];
    anc.forEach(id => {
      const n = getNode(id);
      if (!n) return;
      let fields = [];
      switch (n.type) {
        case 'start': fields = ((n.config.variables) || []).map(v => v.name).filter(Boolean); break;
        case 'llm': fields = ['text', ...(n.config.style === 'router' ? ['intent', 'confidence', 'reason'] : ['style', 'model'])]; break;
        case 'rag': fields = ['text', 'context', 'topScore', 'hits']; break;
        case 'condition': fields = ['matchedBranchName', 'matchedPort', 'text']; break;
        case 'code': fields = ['text']; break;
        case 'tool': fields = ['result', 'formatted', 'text']; break;
        case 'merge': fields = ['output', 'text', 'result']; break;
        case 'end': fields = ['text']; break;
      }
      fields.forEach(f => {
        const ref = `{{${id}.${f}}}`;
        if (!refs.some(r => r.ref === ref)) refs.push({ ref, label: `${id}.${f}` });
      });
    });
    return refs.slice(0, max || 18);
  }

  function varChipsHTML(node) {
    const refs = upstreamRefs(node.id, 18);
    if (!refs.length) return '<div class="var-chips"><span class="var-chip static">暂无上游节点变量</span></div>';
    return `<div class="var-chips">${refs.map(r => `<button type="button" class="var-chip" data-action="insert-var" data-var="${esc(r.ref)}" title="点击插入模板变量 ${esc(r.ref)}">${esc(r.label)}</button>`).join('')}</div>`;
  }

  function insertVarRef(ref) {
    const el = state.lastTemplateField && state.lastTemplateField.isConnected ? state.lastTemplateField : null;
    if (el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT')) {
      const start = el.selectionStart == null ? el.value.length : el.selectionStart;
      const end = el.selectionEnd == null ? start : el.selectionEnd;
      el.value = el.value.slice(0, start) + ref + el.value.slice(end);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.focus();
      try { el.setSelectionRange(start + ref.length, start + ref.length); } catch (err) { /* noop */ }
    } else {
      copyText(ref).then(ok => toast(ok ? '已复制模板变量 ' + ref : '模板变量：' + ref, 'success', 1700));
    }
  }

  /* ------------------------------------------------------------------------
     Inspector forms
     ------------------------------------------------------------------------ */
  function tempEffectLabel(t) {
    if (t >= 0.75) return '高温度 · 发散创造';
    if (t <= 0.3) return '低温度 · 稳健收敛';
    return '中温度 · 平衡表达';
  }

  function renderStartForm(node, cfg) {
    const vars = Array.isArray(cfg.variables) ? cfg.variables : [];
    return `<section class="insp-section">
      <div class="section-head"><div class="section-title"><svg><use href="#ico-start"></use></svg>输入变量 <span class="st-sub">${vars.length} VARS</span></div><button type="button" class="section-action" data-action="add-variable"><svg><use href="#ico-plus"></use></svg>添加变量</button></div>
      ${vars.map((v, i) => `<div class="kv-card">
        <div class="kv-head">
          <input class="input" data-bind="var-name" data-index="${i}" value="${esc(v.name || '')}" placeholder="变量名" title="变量名，下游可用 {{${esc(node.id)}.${esc(v.name || 'name')}}} 引用">
          <input class="input kv-label-input" data-bind="var-label" data-index="${i}" value="${esc(v.label || '')}" placeholder="中文标签">
          <button type="button" class="kv-remove" data-action="remove-variable" data-index="${i}" title="删除变量"><svg><use href="#ico-x"></use></svg></button>
        </div>
        <textarea class="textarea kv-default" data-bind="var-default" data-index="${i}" placeholder="默认值">${esc(v.default || '')}</textarea>
      </div>`).join('')}
      <div class="field-hint">变量会出现在「试运行」输入表单中；下游节点通过 <code>{{${esc(node.id)}.变量名}}</code> 引用，例如 <code>{{${esc(node.id)}.query}}</code>。</div>
    </section>`;
  }

  function renderLlmForm(node, cfg) {
    const style = cfg.style || 'expert';
    const temp = Number(cfg.temperature == null ? 0.5 : cfg.temperature);
    const styles = [
      { key: 'expert', label: '严谨专家', en: 'EXPERT', desc: '结构化、克制、基于事实与上下文组织答案，适合总结与知识问答。' },
      { key: 'creative', label: '创意作家', en: 'MUSE', desc: '高发散度与画面感表达，适合品牌文案、故事、诗歌与标语创作。' },
      { key: 'router', label: '分类路由器', en: 'ROUTER', desc: '输出意图、置信度与判断依据等结构化字段，供 If/Else 条件判断。' }
    ];
    return `<section class="insp-section">
      <div class="section-head"><div class="section-title"><svg><use href="#ico-llm"></use></svg>模型与风格 <span class="st-sub">LOCAL SIM</span></div></div>
      <div class="field">
        <div class="field-label"><span>模型模拟风格</span><span class="fl-hint">${style === 'router' ? 'AgentFlow-Router-1.5B' : style === 'creative' ? 'AgentFlow-Muse-7B' : 'AgentFlow-Expert-7B'}</span></div>
        <div class="segmented" style="--accent:${style === 'router' ? '#38bdf8' : style === 'creative' ? '#f472b6' : '#a78bfa'}">
          ${styles.map(s => `<button type="button" class="seg-btn ${style === s.key ? 'active' : ''}" data-action="set-llm-style" data-style="${s.key}">${s.label}<small>${s.en}</small></button>`).join('')}
        </div>
        <div class="field-hint">${styles.find(s => s.key === style).desc}</div>
      </div>
      <div class="field">
        <div class="field-label"><span>Temperature 温度</span><span class="fl-hint" data-temp-hint>${tempEffectLabel(temp)}</span></div>
        <div class="range-wrap"><input type="range" min="0" max="1" step="0.05" value="${temp}" data-bind="temperature"><span class="range-val" data-range-val="temperature">${temp.toFixed(2)}</span></div>
      </div>
    </section>
    <section class="insp-section">
      <div class="section-head"><div class="section-title"><svg><use href="#ico-code"></use></svg>Prompt 与模板变量</div></div>
      <div class="field">
        <div class="field-label"><span>System Prompt</span></div>
        <textarea class="textarea" data-bind="systemPrompt" data-template-field="system" placeholder="定义模型的角色、边界与输出要求">${esc(cfg.systemPrompt || '')}</textarea>
      </div>
      <div class="field">
        <div class="field-label"><span>User Prompt 模板</span><span class="fl-hint">支持 {{节点ID.字段}}</span></div>
        <textarea class="textarea mono tall" data-bind="userPrompt" data-template-field="user" placeholder="输入提示词，可插入上游变量">${esc(cfg.userPrompt || '')}</textarea>
        ${varChipsHTML(node)}
        <div class="field-hint">点击上方变量可插入光标处；执行时会真实解析 <code>{{上游节点ID.字段}}</code> 并替换为上游输出，解析明细记录在 Input JSON。</div>
      </div>
    </section>`;
  }

  function renderRagForm(node, cfg) {
    const docs = state.workflow.knowledgeBase || [];
    const topK = Number(cfg.topK == null ? 3 : cfg.topK);
    const threshold = Number(cfg.threshold == null ? 0.16 : cfg.threshold);
    return `<section class="insp-section">
      <div class="section-head"><div class="section-title"><svg><use href="#ico-book"></use></svg>本地知识库</div><button type="button" class="section-action" data-action="manage-kb"><svg><use href="#ico-edit"></use></svg>管理文档</button></div>
      <div class="kb-mini-card">
        <div class="kb-mini-icon"><svg><use href="#ico-book"></use></svg></div>
        <div class="kb-mini-text"><strong>${docs.length} 篇本地文档</strong>中文词典 + Bigram 分词 · TF-IDF 相似度排序</div>
        <button type="button" class="btn btn-xs btn-accent" data-action="manage-kb">查看 / 编辑</button>
      </div>
      <div class="field">
        <div class="field-label"><span>检索 Query 模板</span><span class="fl-hint">Template</span></div>
        <input class="input mono" data-bind="query" data-template-field="rag-query" value="${esc(cfg.query || '')}" placeholder="{{start.query}}">
        ${varChipsHTML(node)}
      </div>
      <div class="field">
        <div class="field-label"><span>召回数量 Top-K</span><span class="fl-hint" data-range-val="topK">${topK} 条</span></div>
        <div class="range-wrap"><input type="range" min="1" max="8" step="1" value="${topK}" data-bind="topK"></div>
      </div>
      <div class="field">
        <div class="field-label"><span>相似度阈值 Threshold</span><span class="fl-hint" data-range-val="threshold">${threshold.toFixed(2)}</span></div>
        <div class="range-wrap"><input type="range" min="0" max="0.6" step="0.01" value="${threshold}" data-bind="threshold"></div>
        <div class="field-hint">低于阈值的片段不会被召回；分数由关键词覆盖率与 TF-IDF 余弦相似度加权得出。</div>
      </div>
    </section>`;
  }

  function renderConditionForm(node, cfg) {
    const branches = Array.isArray(cfg.branches) ? cfg.branches : [];
    const fieldOptions = Array.from(new Set(upstreamRefs(node.id, 30).map(r => r.ref.replace(/^\{\{|\}\}$/g, ''))));
    const cards = branches.map((b, i) => {
      const color = BRANCH_COLORS[i % BRANCH_COLORS.length];
      const rules = Array.isArray(b.rules) ? b.rules : [];
      return `<div class="branch-card" style="--bcolor:${color}">
        <div class="branch-head">
          <span class="branch-dot"></span>
          <input class="input branch-name" data-bind="branch-name" data-index="${i}" value="${esc(b.name || '')}" placeholder="分支名称">
          <button type="button" class="branch-del" data-action="remove-branch" data-index="${i}" title="删除分支"><svg><use href="#ico-trash"></use></svg></button>
        </div>
        <div class="branch-logic-row">满足
          <select class="select" data-bind="branch-logic" data-index="${i}">
            <option value="all" ${(b.logic || 'all') === 'all' ? 'selected' : ''}>全部规则 AND</option>
            <option value="any" ${b.logic === 'any' ? 'selected' : ''}>任一规则 OR</option>
          </select>时命中 ↓
        </div>
        ${rules.map((r, j) => `<div class="rule-row">
          <input class="input mono" data-bind="rule-field" data-index="${i}" data-rule="${j}" list="condFields" value="${esc(r.field || '')}" placeholder="node.field" title="字段路径，如 intent_llm.intent 或 {{start.query}}">
          <select class="select" data-bind="rule-op" data-index="${i}" data-rule="${j}">
            ${Object.entries(E.OPERATORS).map(([op, label]) => `<option value="${op}" ${(r.operator || 'eq') === op ? 'selected' : ''}>${label}</option>`).join('')}
          </select>
          <input class="input" data-bind="rule-value" data-index="${i}" data-rule="${j}" value="${esc(r.value == null ? '' : r.value)}" placeholder="比较值">
          <button type="button" class="rule-remove" data-action="remove-rule" data-index="${i}" data-rule="${j}" title="删除规则"><svg><use href="#ico-x"></use></svg></button>
        </div>`).join('')}
        <button type="button" class="branch-add-rule" data-action="add-rule" data-index="${i}"><svg><use href="#ico-plus"></use></svg>添加规则</button>
      </div>`;
    }).join('');
    return `<section class="insp-section">
      <div class="section-head"><div class="section-title"><svg><use href="#ico-branch"></use></svg>分支条件 <span class="st-sub">${branches.length} BRANCHES</span></div></div>
      ${cards || '<div class="run-data-empty"><svg><use href="#ico-info"></use></svg><span>尚未配置条件分支，所有输入将直接走下方 Else 默认分支。</span></div>'}
      <div class="else-card">
        <span class="branch-dot"></span>
        <span class="else-label">否则（Else 默认）</span>
        <input class="input" data-bind="elseLabel" value="${esc(cfg.elseLabel || '否则')}" placeholder="否则">
      </div>
      <button type="button" class="add-branch-btn" data-action="add-branch"><svg><use href="#ico-plus"></use></svg>新增分支</button>
      <datalist id="condFields">${fieldOptions.map(f => `<option value="${esc(f)}"></option>`).join('')}</datalist>
      <div class="field-hint" style="margin-top:8px">规则按分支顺序从上到下匹配，首个命中的分支激活对应输出端口；其余分支及下游整条支路会被标记为 <strong>SKIPPED</strong>。支持字段：intent、关键字包含、数值比较等。</div>
    </section>`;
  }

  function renderCodeForm(node, cfg) {
    const mode = cfg.mode || 'clean';
    const modeHints = {
      clean: '去除 HTML 标签、Markdown 符号与多余空白，输出清洗后的文本。',
      extract_json: '从输入文本或 ```json 代码块中提取首个合法 JSON，并格式化输出；不合法时节点标红失败。',
      wordcount: '统计总字符、中文字符、英文单词、数字、句子数与预计阅读时间。',
      regex: '使用原生正则替换（安全捕获无效正则并令节点失败）。',
      template: '用上游模板变量拼接生成新的文本内容。'
    };
    let options = '';
    if (mode === 'regex') {
      options = `<div class="field-row">
        <div class="field"><div class="field-label"><span>Pattern 正则</span></div><input class="input mono" data-bind="codePattern" value="${esc(cfg.pattern || '')}" placeholder="如 \\d+"></div>
        <div class="field"><div class="field-label"><span>Flags 标志</span></div><input class="input mono" data-bind="codeFlags" value="${esc(cfg.flags || 'g')}" placeholder="g / gi / u"></div>
      </div>
      <div class="field"><div class="field-label"><span>Replacement 替换为</span></div><input class="input mono" data-bind="codeReplacement" value="${esc(cfg.replacement || '')}" placeholder="替换文本，支持 $1 捕获组"></div>`;
    } else if (mode === 'template') {
      options = `<div class="field"><div class="field-label"><span>拼接模板</span><span class="fl-hint">Template</span></div>
        <textarea class="textarea mono" data-bind="codeTemplate" data-template-field="code-template" placeholder="支持 {{节点ID.字段}}">${esc(cfg.template || '')}</textarea>
        ${varChipsHTML(node)}
      </div>`;
    }
    return `<section class="insp-section">
      <div class="section-head"><div class="section-title"><svg><use href="#ico-code"></use></svg>文本转换模式</div></div>
      <div class="field">
        <div class="field-label"><span>处理模式</span></div>
        <select class="select" data-bind="codeMode">
          ${Object.entries(E.CODE_MODES).map(([key, label]) => `<option value="${key}" ${mode === key ? 'selected' : ''}>${label}</option>`).join('')}
        </select>
        <div class="field-hint">${modeHints[mode] || ''}</div>
      </div>
      <div class="field">
        <div class="field-label"><span>输入内容模板</span><span class="fl-hint">Input</span></div>
        <textarea class="textarea mono" data-bind="codeInput" data-template-field="code-input" placeholder="{{start.query}}">${esc(cfg.input || '')}</textarea>
        ${varChipsHTML(node)}
      </div>
      ${options}
    </section>`;
  }

  function renderToolForm(node, cfg) {
    const mode = cfg.tool || 'auto';
    const chips = varChipsHTML(node);
    let fields = '';
    if (mode === 'auto' || mode === 'calculator') {
      fields += `<div class="field"><div class="field-label"><span>计算表达式模板</span><span class="fl-hint">Calculator</span></div><input class="input mono" data-bind="expression" data-template-field="tool-expression" value="${esc(cfg.expression || '')}" placeholder="{{start.query}}"></div>`;
    }
    if (mode === 'auto' || mode === 'weather') {
      fields += `<div class="field"><div class="field-label"><span>城市参数模板</span><span class="fl-hint">Weather</span></div><input class="input mono" data-bind="city" data-template-field="tool-city" value="${esc(cfg.city || '')}" placeholder="{{start.query}}"></div>`;
    }
    if (mode === 'auto' || mode === 'web_search') {
      fields += `<div class="field"><div class="field-label"><span>检索关键词模板</span><span class="fl-hint">Web Search</span></div><input class="input mono" data-bind="query" data-template-field="tool-query" value="${esc(cfg.query || '')}" placeholder="{{start.query}}"></div>`;
    }
    const toolCards = [
      { key: 'calculator', icon: '∑', title: '安全四则表达式计算器', desc: '递归下降解析，支持 + - * / % ^ 与括号，禁止 eval' },
      { key: 'weather', icon: '☁', title: '模拟实时天气查询', desc: '按城市与日期生成结构化天气 JSON（季节 / 温度 / 湿度 / 空气质量）' },
      { key: 'web_search', icon: '⌕', title: '模拟网页摘要检索', desc: '基于本地网页索引实时分词并 TF-IDF 排序返回摘要' }
    ];
    return `<section class="insp-section">
      <div class="section-head"><div class="section-title"><svg><use href="#ico-tool"></use></svg>本地工具</div></div>
      <div class="field">
        <div class="field-label"><span>工具选择</span><span class="fl-hint">${mode === 'auto' ? '根据问题自动识别' : '固定工具'}</span></div>
        <select class="select" data-bind="toolMode">
          ${Object.entries(E.TOOL_LABELS).map(([key, label]) => `<option value="${key}" ${mode === key ? 'selected' : ''}>${key === 'auto' ? '自动路由（计算 / 天气 / 网页）' : label}</option>`).join('')}
        </select>
      </div>
      <div class="tool-grid">
        ${toolCards.map(t => `<div class="tool-card ${mode === t.key || mode === 'auto' ? 'active' : ''}"><span class="tc-icon">${t.icon}</span><div><strong>${t.title}</strong>${t.desc}</div></div>`).join('')}
      </div>
    </section>
    <section class="insp-section">
      <div class="section-head"><div class="section-title"><svg><use href="#ico-code"></use></svg>工具参数模板</div></div>
      ${fields}
      ${chips}
      <div class="field-hint" style="margin-top:6px">所有工具均为浏览器本地真实求值：无外部请求、无 API Key。自动路由会识别算式、天气关键词，否则走网页摘要检索。</div>
    </section>`;
  }

  function renderMergeForm(node, cfg) {
    const strategy = cfg.strategy || 'smart';
    const incoming = state.workflow.edges.filter(e => e.target === node.id);
    const list = incoming.map(e => {
      const src = getNode(e.source);
      const portLabel = e.sourcePort === 'out' ? '主输出' : e.sourcePort === 'else' ? 'Else' : (e.sourcePort || '').replace(/^branch_/, '分支 ');
      return `<div class="tool-card"><span class="tc-icon" style="background:rgba(45,212,191,.1);color:#5eead4">⇥</span><div><strong>${esc(src ? src.name : e.source)}</strong>${esc(portLabel)} · 入边</div></div>`;
    }).join('');
    return `<section class="insp-section">
      <div class="section-head"><div class="section-title"><svg><use href="#ico-merge"></use></svg>聚合策略</div></div>
      <div class="field">
        <div class="field-label"><span>输出策略</span></div>
        <select class="select" data-bind="mergeStrategy">
          <option value="smart" ${strategy === 'smart' ? 'selected' : ''}>智能透传 · 取首个非空输出</option>
          <option value="concat" ${strategy === 'concat' ? 'selected' : ''}>文本拼接 · 以分隔符连接</option>
          <option value="array" ${strategy === 'array' ? 'selected' : ''}>数组聚合 · JSON 数组输出</option>
        </select>
        <div class="field-hint">${strategy === 'smart' ? '条件分支只有一条路径被激活，聚合器直接透传该路径的有效输出并附带 sources。' : strategy === 'concat' ? '将所有已激活入边的文本按分隔符拼接到同一输出。' : '将各激活入边的输出收集为 JSON 数组。'}</div>
      </div>
      ${strategy === 'concat' ? `<div class="field"><div class="field-label"><span>分隔符 Separator</span></div><input class="input mono" data-bind="mergeSeparator" value="${esc(cfg.separator == null ? '\\n\\n---\\n\\n' : cfg.separator)}"></div>` : ''}
    </section>
    <section class="insp-section">
      <div class="section-head"><div class="section-title"><svg><use href="#ico-route"></use></svg>汇聚入边 <span class="st-sub">${incoming.length} INPUTS</span></div></div>
      <div class="tool-grid">${list || '<div class="run-data-empty"><svg><use href="#ico-info"></use></svg><span>尚未连接上游节点。将多个分支的输出端口都连接到聚合器即可汇聚。</span></div>'}</div>
      <div class="field-hint" style="margin-top:8px">未命中分支的入边不会进入聚合结果；聚合输出可通过 <code>{{${esc(node.id)}.output}}</code> 传递给下游 LLM。</div>
    </section>`;
  }

  function renderEndForm(node, cfg) {
    return `<section class="insp-section">
      <div class="section-head"><div class="section-title"><svg><use href="#ico-end"></use></svg>最终输出设置</div></div>
      <div class="field">
        <div class="field-label"><span>输出内容模板</span><span class="fl-hint">Input</span></div>
        <textarea class="textarea mono" data-bind="endInput" data-template-field="end-input" placeholder="{{summary_llm.text}}">${esc(cfg.input || '')}</textarea>
        ${varChipsHTML(node)}
      </div>
      <div class="field-row">
        <div class="field"><div class="field-label"><span>渲染格式</span></div>
          <select class="select" data-bind="endFormat">
            <option value="markdown" ${(cfg.format || 'markdown') === 'markdown' ? 'selected' : ''}>Markdown 气泡</option>
            <option value="text" ${cfg.format === 'text' ? 'selected' : ''}>纯文本</option>
          </select>
        </div>
      </div>
      <label class="check-row"><input type="checkbox" data-bind="endShowSources" ${cfg.showSources === false ? '' : 'checked'}>在输出底部展示来源引用（RAG / 网页摘要）</label>
      <div class="field-hint">试运行时 End 节点会以聊天气泡流式呈现最终回复：Markdown 标题、列表、引用与 <code>[1]</code> 来源角标都会真实渲染。</div>
    </section>`;
  }

  /* ------------------------------------------------------------------------
     Phase 4 · run data helpers (Inspector / Trace / Dock)
     ------------------------------------------------------------------------ */
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtTime(ts) {
    const d = new Date(ts || Date.now());
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }
  function fmtDateTime(ts) {
    const d = new Date(ts || Date.now());
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }
  function fmtMs(ms) {
    if (ms == null) return '—';
    return Math.round(Number(ms) || 0) + ' ms';
  }
  function fmtDuration(ms) {
    const v = Number(ms) || 0;
    if (v < 1000) return Math.round(v) + ' ms';
    return (v / 1000).toFixed(2) + ' s';
  }
  function fmtCost(n) {
    const v = Number(n) || 0;
    return v === 0 ? '0.0000' : v.toFixed(4);
  }
  function getRunById(id) { return state.runHistory.find(r => r.id === id) || null; }
  function getActiveRun() { return getRunById(state.activeRunId) || state.runHistory[0] || null; }

  function escJsonText(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function jsonHighlight(data) {
    let json;
    try { json = JSON.stringify(data, null, 2); } catch (err) { json = String(data); }
    if (json === undefined) json = 'null';
    const safe = escJsonText(json);
    return safe.replace(/("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false)\b|\bnull\b|-?\d+(?:\.\d+)?(?:[eE][+\-]?\d+)?/g, (m, str, colon, bool) => {
      if (str !== undefined) return `<span class="${colon ? 'j-key' : 'j-str'}">${str}</span>${colon || ''}`;
      if (bool !== undefined) return `<span class="j-bool">${m}</span>`;
      if (m === 'null') return `<span class="j-null">${m}</span>`;
      return `<span class="j-num">${m}</span>`;
    });
  }

  function ioBlockHTML(kind, data, nodeId) {
    const title = kind === 'input' ? 'Input JSON' : 'Output JSON';
    const hasData = data !== undefined && data !== null;
    const pre = hasData ? jsonHighlight(data) : '<span class="j-null">null</span>';
    return `<div class="io-block">
      <div class="io-head">
        <div class="io-title ${kind}"><span class="io-dot"></span>${title}</div>
        <button type="button" class="io-copy" data-action="copy-io" data-kind="${kind}" data-node-id="${esc(nodeId)}" title="复制 ${title}" aria-label="复制 ${title}"><svg><use href="#ico-copy"></use></svg></button>
      </div>
      <pre class="json-pre">${pre}</pre>
    </div>`;
  }

  function stepPreviewText(step) {
    if (!step) return '';
    if (step.status === 'running') return '执行中 · 等待节点返回结果…';
    if (step.status === 'error') return '错误：' + (step.error || '未知错误');
    if (step.status === 'skipped') return step.cancelled ? '运行已取消，未执行该节点' : '未激活 · 上游条件分支未命中或前序节点未执行';
    const out = step.output || {};
    let txt = '';
    if (step.nodeType === 'condition') {
      const name = out.matchedBranchName || (out.matchedPort === 'else' ? (out.elseLabel || '否则') : out.matchedPort) || '未匹配';
      txt = `命中分支：${name}${out.matchedPort ? '（' + out.matchedPort + '）' : ''}`;
    } else if (step.nodeType === 'rag') {
      const hits = Array.isArray(out.hits) ? out.hits : [];
      txt = hits.length ? `命中 ${hits.length} 段 · 最高分 ${Number(out.topScore || 0).toFixed(3)}` : `未命中阈值片段 · 最高分 ${Number(out.topScore || 0).toFixed(3)}`;
      if (out.text) txt += ' · ' + out.text;
    } else {
      txt = out.text || out.formatted || (out.result != null ? String(out.result) : '') || (out.error ? String(out.error) : '');
    }
    txt = String(txt || '').replace(/\s+/g, ' ').trim();
    return txt.length > 92 ? txt.slice(0, 92) + '…' : txt;
  }

  function conditionEvalHTML(output) {
    const evals = Array.isArray(output && output.evaluations) ? output.evaluations : [];
    if (!evals.length) return '';
    const rows = evals.map(ev => `<div class="cond-eval-row">
        <span class="ce-name">${esc(ev.name || ev.branchId || '分支')} · ${esc((ev.rules || []).map(r => `${r.field} ${OP_SYMBOLS[r.operator] || r.operator} ${r.expected}`).join(ev.logic === 'any' ? ' OR ' : ' AND '))}</span>
        <span class="ce-tag ${ev.passed ? '' : 'fail'}">${ev.passed ? 'PASS' : 'MISS'}</span>
      </div>`).join('');
    const hit = output.matchedBranchId && output.matchedBranchId !== 'else'
      ? (output.matchedBranchName || output.matchedBranchId)
      : (output.elseLabel || '否则分支');
    return `<div class="run-subtitle"><span><svg><use href="#ico-branch"></use></svg>条件分支判定</span><span>命中 · ${esc(hit)}</span></div>
      <div class="hit-card">
        <div class="hit-head"><span class="hit-rank">ROUTE</span><span class="hit-title">${esc(output.matchedBranchName || output.elseLabel || '默认分支')}</span><span class="hit-score">${esc(output.matchedPort || 'else')}</span></div>
        ${rows}
      </div>`;
  }

  function ragHitsHTML(output) {
    const hits = Array.isArray(output.hits) ? output.hits : [];
    if (!hits.length) {
      return `<div class="run-subtitle"><span><svg><use href="#ico-rag"></use></svg>检索命中片段</span><span>0 HITS</span></div>
        <div class="skipped-box"><strong>没有片段达到相似度阈值</strong>最高相似度 ${Number(output.topScore || 0).toFixed(3)}，阈值 ${Number(output.threshold || 0).toFixed(2)}，Top-K ${output.topK || 3}。可降低阈值或向本地知识库补充相关文档。</div>`;
    }
    return `<div class="run-subtitle"><span><svg><use href="#ico-rag"></use></svg>检索命中片段</span><span>${hits.length} HITS · TOP SCORE ${Number(output.topScore || 0).toFixed(3)}</span></div>` + hits.map(h => {
      const score = Number(h.score) || 0;
      const tags = [h.category || '未分类', h.id].concat(Array.isArray(h.matched) ? h.matched.slice(0, 5) : []);
      return `<div class="hit-card">
        <div class="hit-head"><span class="hit-rank">#${h.rank || ''}</span><span class="hit-title">${esc(h.title || h.id || '未命名文档')}</span><span class="hit-score">${score.toFixed(3)}</span></div>
        <div class="hit-bar"><i style="width:${Math.round(E.clamp(score, 0, 1) * 100)}%"></i></div>
        <div class="hit-snippet">${esc(h.snippet || '')}</div>
        <div class="hit-tags">${tags.map(t => `<span class="hit-tag">${esc(t)}</span>`).join('')}</div>
      </div>`;
    }).join('');
  }

  function toolExtrasHTML(output) {
    const label = output.toolLabel || E.TOOL_LABELS[output.tool] || output.tool || '本地工具';
    let badge = 'OK';
    let tags = [];
    if (output.tool === 'calculator') {
      badge = output.formatted || String(output.result != null ? output.result : '');
      tags = [output.expression || '', '安全表达式求值'];
    } else if (output.tool === 'weather') {
      const w = output.weather || {};
      badge = w.temp != null ? `${w.temp}°C` : '天气';
      tags = [output.city || '', w.condition || '', w.humidity != null ? `湿度 ${w.humidity}%` : '', w.wind || ''];
    } else if (output.tool === 'web_search') {
      badge = `${(output.results || []).length} 条`;
      tags = ['query', output.query || ''];
    }
    let html = `<div class="run-subtitle"><span><svg><use href="#ico-tool"></use></svg>工具调用结果</span><span>${esc(output.tool || 'tool')}</span></div>
      <div class="hit-card">
        <div class="hit-head"><span class="hit-rank">TOOL</span><span class="hit-title">${esc(label)}</span><span class="hit-score">${esc(badge)}</span></div>
        <div class="hit-snippet">${esc(output.text || output.formatted || '')}</div>
        <div class="hit-tags">${tags.filter(Boolean).map(t => `<span class="hit-tag">${esc(t)}</span>`).join('')}</div>
      </div>`;
    if (output.tool === 'web_search' && Array.isArray(output.results) && output.results.length) {
      html += output.results.slice(0, 4).map((r, i) => `<div class="hit-card">
        <div class="hit-head"><span class="hit-rank">#${i + 1}</span><span class="hit-title">${esc(r.title || '')}</span><span class="hit-score">${esc(r.source || r.date || '')}</span></div>
        <div class="hit-snippet">${esc(r.snippet || '')}</div>
        <div class="hit-tags"><span class="hit-tag">${esc(r.date || '')}</span>${(r.tags || []).slice(0, 4).map(t => `<span class="hit-tag">${esc(t)}</span>`).join('')}</div>
      </div>`).join('');
    }
    return html;
  }

  function inspectRunStep(node) {
    const run = getActiveRun();
    if (!run) return { run: null, step: null, index: -1, pending: false };
    const index = run.steps.findIndex(s => s.nodeId === node.id);
    if (index < 0) return { run, step: null, index: -1, pending: state.isRunning && run.status === 'running' };
    if (state.replay && state.replay.runId === run.id && index > state.replay.index) return { run, step: null, index, pending: true, replayFuture: true };
    return { run, step: run.steps[index], index, pending: false };
  }

  function renderRunDataSection(node) {
    const info = inspectRunStep(node);
    const run = info.run;
    const step = info.step;
    const head = `<div class="section-head"><div class="section-title"><svg><use href="#ico-layers"></use></svg>本轮运行数据 <span class="st-sub">TRACE DATA</span></div></div>`;
    if (!run) {
      return `<section class="insp-section">${head}<div class="run-data-empty"><svg><use href="#ico-info"></use></svg><span>尚未运行 · 点击右上角「试运行」后，这里会显示该节点本轮真实的 Input JSON、Output JSON、RAG 命中片段与 Token 账单。</span></div></section>`;
    }
    if (!step) {
      const msg = info.replayFuture
        ? `单步回放尚未到达该节点（当前第 ${state.replay.index + 1} 步）。使用画布顶部回放条或「执行追踪」继续前进。`
        : info.pending
          ? `本轮运行中，该节点尚未轮询到（按 DAG 拓扑顺序等待前序节点）。完成后这里将显示真实 Input / Output JSON。`
          : `当前记录中未包含节点「${node.name}」的执行步骤（可能已被回放隐藏或工作流在运行后发生了变化）。`;
      return `<section class="insp-section">${head}<div class="run-data-empty"><svg><use href="#ico-info"></use></svg><span>${esc(msg)}</span></div></section>`;
    }
    const status = step.status;
    const out = step.output || {};
    const tu = out.tokenUsage || null;
    const statusMap = {
      success: { cls: 'success', icon: 'ico-check', label: '执行成功', meta: `第 ${info.index + 1} 步 · ${step.nodeTitle} · ${fmtMs(step.duration)}${step.tokens ? ' · ' + step.tokens + ' tok' : ''}` },
      running: { cls: 'running', icon: 'ico-reset', label: '正在执行', meta: `第 ${info.index + 1} 步 · 实时求值中…` },
      error: { cls: 'error', icon: 'ico-alert', label: '执行失败', meta: `第 ${info.index + 1} 步 · ${step.nodeTitle} · ${fmtMs(step.duration)}` },
      skipped: { cls: 'skipped', icon: 'ico-skip', label: step.cancelled ? '运行已取消' : '已跳过 · SKIPPED', meta: `第 ${info.index + 1} 步 · ${step.nodeTitle}` }
    };
    const sm = statusMap[status] || statusMap.skipped;
    const isReplayView = !!(state.replay && state.replay.runId === run.id);
    let html = `<section class="insp-section">
      <div class="section-head"><div class="section-title"><svg><use href="#ico-layers"></use></svg>本轮运行数据 <span class="st-sub">${isReplayView ? 'REPLAY DATA' : 'TRACE DATA'}</span></div></div>
      <div class="result-banner ${sm.cls}">
        <div class="rb-icon"><svg><use href="#${sm.icon}"></use></svg></div>
        <div class="rb-text">${esc(sm.label)}<div class="rb-meta">${esc(sm.meta)}</div></div>
      </div>`;
    if (status === 'running') {
      html += `<div class="metric-grid">
          <div class="metric-box"><div class="mb-label"><svg><use href="#ico-clock"></use></svg>耗时</div><div class="mb-value">…</div></div>
          <div class="metric-box"><div class="mb-label"><svg><use href="#ico-bolt"></use></svg>Tokens</div><div class="mb-value accent">…</div></div>
          <div class="metric-box"><div class="mb-label"><svg><use href="#ico-coins"></use></svg>费用</div><div class="mb-value">…</div></div>
        </div>
        <div class="run-data-empty"><svg><use href="#ico-info"></use></svg><span>节点正在执行，Input / Output JSON 将在节点完成后实时写入这里。</span></div>
      </section>`;
      return html;
    }
    if (status === 'skipped') {
      html += `<div class="skipped-box"><strong>${step.cancelled ? '运行被手动停止' : '未参与本轮求值'}</strong>${step.cancelled ? '运行在到达该节点前被用户取消，未生成 Input / Output。' : '该节点所在分支未被上游条件命中，或前序节点执行失败，因此按 DAG 拓扑顺序跳过，其出边同样不会激活。'}</div></section>`;
      return html;
    }
    if (status === 'error') {
      html += `<div class="metric-grid">
          <div class="metric-box"><div class="mb-label"><svg><use href="#ico-clock"></use></svg>耗时</div><div class="mb-value">${fmtMs(step.duration)}</div></div>
          <div class="metric-box"><div class="mb-label"><svg><use href="#ico-bolt"></use></svg>Tokens</div><div class="mb-value accent">0</div></div>
          <div class="metric-box"><div class="mb-label"><svg><use href="#ico-coins"></use></svg>费用</div><div class="mb-value">—</div></div>
        </div>
        <div class="error-box"><strong><svg><use href="#ico-alert"></use></svg>节点执行失败</strong>${esc(step.error || '未知错误')}</div>
        <div class="skipped-box"><strong>失败传播</strong>该节点未产生有效输出，其下游节点已按拓扑顺序标记为 SKIPPED，连线以红色虚线高亮。</div>`;
      if (step.input) html += ioBlockHTML('input', step.input, node.id);
      html += `</section>`;
      return html;
    }
    // success
    const cost = tu && tu.cost != null ? tu.cost : 0;
    html += `<div class="metric-grid">
        <div class="metric-box"><div class="mb-label"><svg><use href="#ico-clock"></use></svg>耗时</div><div class="mb-value">${fmtMs(step.duration)}</div></div>
        <div class="metric-box"><div class="mb-label"><svg><use href="#ico-bolt"></use></svg>Tokens</div><div class="mb-value accent">${step.tokens || 0}</div></div>
        <div class="metric-box"><div class="mb-label"><svg><use href="#ico-coins"></use></svg>费用</div><div class="mb-value">¥${fmtCost(cost)}</div></div>
      </div>`;
    if (node.type === 'condition') html += conditionEvalHTML(out);
    if (node.type === 'rag' || out.kind === 'rag') html += ragHitsHTML(out);
    if (out.kind === 'tool') html += toolExtrasHTML(out);
    if (out.kind === 'merge' && Array.isArray(out.sources) && out.sources.length) {
      html += `<div class="run-subtitle"><span><svg><use href="#ico-merge"></use></svg>聚合来源</span><span>${out.sources.length} CHANNELS · ${esc(out.strategy || 'smart')}</span></div>
        <div class="hit-tags" style="margin-bottom:9px">${out.sources.map(s => `<span class="hit-tag">${esc(s.nodeId || s)} · ${esc(String(s.text || '').slice(0, 28))}</span>`).join('')}</div>`;
    }
    if (tu) {
      html += `<div class="bill-card">
        <div class="bill-head">
          <div class="bill-title"><svg><use href="#ico-coins"></use></svg>Token 账单 · ${esc(out.styleLabel || out.style || 'LLM')}</div>
          <div class="bill-cost">¥${fmtCost(tu.cost)}</div>
        </div>
        <div class="bill-rows">
          <div class="bill-cell"><span>Prompt</span><strong>${tu.promptTokens}</strong></div>
          <div class="bill-cell"><span>Completion</span><strong>${tu.completionTokens}</strong></div>
          <div class="bill-cell"><span>Total</span><strong>${tu.totalTokens}</strong></div>
        </div>
        <div class="bill-extra">${esc(out.model || 'AgentFlow-Local')} · temperature ${out.temperature != null ? out.temperature : '—'}${out.variant ? ' · ' + esc(out.variant) : ''}${out.intent ? ' · 意图 ' + esc(out.intent) : ''}</div>
      </div>`;
    }
    html += ioBlockHTML('input', step.input, node.id);
    html += ioBlockHTML('output', step.output, node.id);
    html += `</section>`;
    return html;
  }

  function renderInspector() {
    if (state.activeTab !== 'inspector') return;
    const node = selectedNode();
    if (!node) {
      const nodes = state.workflow.nodes, edges = state.workflow.edges;
      const topo = E.topologicalOrder(nodes, edges);
      dom.panelBody.innerHTML = `<div class="insp-enter">
        <div class="insp-hero">
          <div class="hero-kicker"><svg><use href="#ico-spark"></use></svg>WORKFLOW INSPECTOR</div>
          <h2>${esc(state.workflow.name)}</h2>
          <p>选中画布中的任意节点可编辑参数、Prompt 与模板变量；点击右上角「试运行」启动本地执行引擎。</p>
        </div>
        <div class="overview-grid">
          <div class="ov-card"><div class="ov-label"><svg><use href="#ico-layers"></use></svg>节点总数</div><div class="ov-value">${nodes.length}<small>NODES</small></div><div class="ov-foot">8 类核心智能体节点</div></div>
          <div class="ov-card"><div class="ov-label"><svg><use href="#ico-route"></use></svg>有向连线</div><div class="ov-value">${edges.length}<small>EDGES</small></div><div class="ov-foot">三次贝塞尔数据流</div></div>
          <div class="ov-card"><div class="ov-label"><svg><use href="#ico-book"></use></svg>知识库文档</div><div class="ov-value">${state.workflow.knowledgeBase.length}<small>DOCS</small></div><div class="ov-foot">本地 TF-IDF 实时检索</div></div>
          <div class="ov-card"><div class="ov-label"><svg><use href="#ico-bolt"></use></svg>DAG 状态</div><div class="ov-value" style="color:${topo.hasCycle ? '#ff8585' : '#6ee7b7'}">${topo.hasCycle ? '环路' : '无环'}<small>VALID</small></div><div class="ov-foot">拓扑排序 ${topo.order.length}/${nodes.length}</div></div>
        </div>
        <div class="overview-tips">
          <h4><svg><use href="#ico-info"></use></svg>画布操作</h4>
          <ul>
            <li>滚轮以光标为中心缩放（40% – 200%）；按住 <kbd>Space</kbd> 或中键拖拽平移</li>
            <li>从左栏点击或拖入节点；拖拽节点重新排布，从端口拖出连线连接下游</li>
            <li>点击连线选中并删除；双击节点重命名；选中节点按 <kbd>Delete</kbd> 删除</li>
            <li><kbd>Ctrl</kbd>+<kbd>Z</kbd> 撤销 / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> 重做；连线自动拦截环路</li>
          </ul>
        </div>
      </div>`;
      return;
    }
    const meta = E.NODE_TYPES[node.type];
    const cfg = node.config || {};
    let form = '';
    switch (node.type) {
      case 'start': form = renderStartForm(node, cfg); break;
      case 'llm': form = renderLlmForm(node, cfg); break;
      case 'rag': form = renderRagForm(node, cfg); break;
      case 'condition': form = renderConditionForm(node, cfg); break;
      case 'code': form = renderCodeForm(node, cfg); break;
      case 'tool': form = renderToolForm(node, cfg); break;
      case 'merge': form = renderMergeForm(node, cfg); break;
      case 'end': form = renderEndForm(node, cfg); break;
    }
    dom.panelBody.innerHTML = `<div class="insp-enter">
      <div class="insp-head" style="--accent:${meta.color};--accent-soft:${meta.soft};--accent-border:${meta.border}">
        <div class="insp-icon"><svg><use href="#${meta.icon}"></use></svg></div>
        <div class="insp-head-titles">
          <input class="insp-name-input" data-bind="name" value="${esc(node.name)}" aria-label="节点名称" title="修改节点名称">
          <div class="insp-type-line"><span class="type-pill">${esc(meta.name)}</span><span class="id-pill">${esc(node.id)}</span></div>
        </div>
        <div class="insp-head-actions">
          <button type="button" class="danger" data-action="delete-node" title="删除节点 (Delete)" aria-label="删除节点"><svg><use href="#ico-trash"></use></svg></button>
        </div>
      </div>
      ${form}
      ${renderRunDataSection(node)}
    </div>`;
  }

  function refreshInspectorPreserveScroll() {
    if (state.activeTab !== 'inspector') return;
    const top = dom.panelBody.scrollTop;
    renderInspector();
    dom.panelBody.scrollTop = top;
  }

  function scrollInspectorToRunData() {
    if (state.activeTab !== 'inspector' || !dom.panelBody) return;
    const sections = dom.panelBody.querySelectorAll('.insp-section');
    const target = sections[sections.length - 1];
    if (!target) return;
    const pr = dom.panelBody.getBoundingClientRect();
    const tr = target.getBoundingClientRect();
    const delta = tr.top - pr.top;
    if (Math.abs(delta) > 2) dom.panelBody.scrollTop = Math.max(0, dom.panelBody.scrollTop + delta - 6);
  }

  function renderPanel() {
    document.querySelectorAll('.panel-tab').forEach(btn => {
      const active = btn.dataset.tab === state.activeTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    if (state.activeTab === 'inspector') {
      renderInspector();
    } else {
      renderTracePanel();
    }
  }

  const TRACE_STATUS_META = {
    completed: { label: 'COMPLETED', icon: 'ico-check' },
    failed: { label: 'FAILED', icon: 'ico-alert' },
    running: { label: 'RUNNING', icon: 'ico-reset' },
    cancelled: { label: 'CANCELLED', icon: 'ico-stop' }
  };

  function renderTracePanel() {
    if (!dom.panelBody) return;
    const run = getActiveRun();
    if (!run) {
      dom.panelBody.innerHTML = `<div class="trace-empty">
        <div class="te-orb"><svg><use href="#ico-layers"></use></svg></div>
        <h3>尚无执行记录</h3>
        <p>点击右上角「试运行」，本地引擎将沿 DAG 拓扑顺序逐节点执行，并在此记录每一步的输入、输出与 Token 账单。</p>
        <div class="te-steps">
          <div><i>1</i> 当前运行节点亮起呼吸光晕，连线出现流光脉冲</div>
          <div><i>2</i> 成功节点打绿勾并标注耗时 ms 与 Token 数</div>
          <div><i>3</i> 未命中分支整条支路灰显标记为 SKIPPED</div>
          <div><i>4</i> 点击历史步骤可单步回放整条执行链</div>
        </div>
      </div>`;
      updateTraceBadge();
      return;
    }
    const replay = state.replay && state.replay.runId === run.id ? state.replay : null;
    const statusMeta = TRACE_STATUS_META[run.status] || TRACE_STATUS_META.completed;
    const total = run.expectedSteps || Math.max(run.steps.length, 1);
    const doneSteps = run.steps.filter(s => s.status !== 'running').length;
    const progress = run.status === 'completed' ? 100 : Math.max(run.status === 'running' ? 3 : 0, Math.round(doneSteps / total * 100));
    const liveRunningIdx = run.status === 'running' ? run.steps.findIndex(s => s.status === 'running') : -1;
    const selectedNodeId = state.selection.type === 'node' ? state.selection.id : null;
    const timeLabel = run.status === 'running' ? 'LIVE · ' + fmtTime(run.timestamp) : fmtTime(run.timestamp);
    const shownDuration = run.status === 'running'
      ? Math.max(run.steps.reduce((sum, s) => sum + (s.duration || 0), 0), state.runWallStart ? performance.now() - state.runWallStart : 0)
      : (run.totalDuration || 0);
    const card = `<div class="trace-run-card">
      <div class="tr-top">
        <span class="tr-badge ${run.status}"><svg><use href="#${statusMeta.icon}"></use></svg>${statusMeta.label}</span>
        <span class="tr-time">${timeLabel}</span>
      </div>
      <div class="tr-query" title="${esc(run.query || '')}">${esc(run.query || '（空提问）')}</div>
      <div class="tr-metrics">
        <span><svg><use href="#ico-layers"></use></svg><strong>${doneSteps}/${total}</strong> 节点</span>
        <span><svg><use href="#ico-clock"></use></svg><strong>${fmtDuration(shownDuration)}</strong></span>
        <span><svg><use href="#ico-bolt"></use></svg><strong>${run.totalTokens || 0}</strong> tokens</span>
        <span><svg><use href="#ico-coins"></use></svg><strong>¥${fmtCost(run.totalCost)}</strong></span>
      </div>
      <div class="tr-progress"><i style="width:${progress}%"></i></div>
    </div>`;
    let replayControls = '';
    if (run.steps.length && run.status !== 'running') {
      if (replay) {
        replayControls = `<div class="replay-controls">
          <button type="button" data-action="replay-prev" ${replay.index <= 0 ? 'disabled' : ''} title="上一步"><svg><use href="#ico-chev-left"></use></svg>上一步</button>
          <span class="rc-pos">回放 ${replay.index + 1} / ${run.steps.length}</span>
          <button type="button" data-action="replay-next" ${replay.index >= run.steps.length - 1 ? 'disabled' : ''} title="下一步">下一步<svg><use href="#ico-chev-right"></use></svg></button>
          <button type="button" class="${replay.autoplay ? 'active' : ''}" data-action="replay-autoplay" title="自动逐步回放"><svg><use href="#ico-play"></use></svg>${replay.autoplay ? '暂停' : '自动'}</button>
          <button type="button" class="rc-exit" data-action="replay-exit"><svg><use href="#ico-x"></use></svg>退出</button>
        </div>`;
      } else {
        replayControls = `<div class="replay-controls">
          <button type="button" data-action="replay-enter" data-run-id="${esc(run.id)}" title="从第 1 步开始单步回放"><svg><use href="#ico-play"></use></svg>单步回放</button>
          <span class="rc-pos">共 ${run.steps.length} 步 · 点击步骤查看 IO</span>
        </div>`;
      }
    }
    const stepIcon = { success: 'ico-check', error: 'ico-x', skipped: 'ico-skip', running: 'ico-reset' };
    const timeline = `<div class="trace-timeline">${run.steps.map((s, i) => {
      const meta = E.NODE_TYPES[s.nodeType];
      const replayActive = !!(replay && replay.index === i);
      const isLiveActive = !replay && state.isRunning && i === liveRunningIdx;
      const isSelActive = !replay && !state.isRunning && selectedNodeId === s.nodeId && state.activeTab === 'trace';
      const active = replayActive || isLiveActive || isSelActive;
      let statusLabel = s.status === 'success' ? 'SUCCESS' : s.status === 'error' ? 'ERROR' : s.status === 'running' ? 'RUNNING' : (s.cancelled ? 'CANCELLED' : 'SKIPPED');
      const dur = s.duration ? `<span>${fmtMs(s.duration)}</span>` : '';
      const tok = s.tokens ? `<span class="tt-token">${s.tokens} tok</span>` : '';
      const preview = stepPreviewText(s);
      return `<button type="button" class="t-step${active ? ' active' : ''}${replayActive ? ' replay' : ''}" data-status="${s.status}" data-action="trace-step" data-step-index="${i}" data-node-id="${esc(s.nodeId)}">
        <div class="t-index"><svg><use href="#${stepIcon[s.status] || 'ico-clock'}"></use></svg></div>
        <div class="t-body">
          <div class="t-line1"><span class="t-name">${esc(s.nodeTitle)}</span><span class="t-status-label">${statusLabel}</span></div>
          <div class="t-line2"><span class="tt-type">${esc(meta ? meta.en : s.nodeType)}</span>${dur}${tok}</div>
          <div class="t-preview">${esc(preview || '—')}</div>
        </div>
      </button>`;
    }).join('')}</div>`;
    const history = `<div class="history-section">
      <div class="history-title">运行历史 <span>${state.runHistory.length} RUNS</span></div>
      ${state.runHistory.map(r => {
        const active = r.id === run.id;
        const dot = r.status === 'failed' ? 'failed' : r.status === 'cancelled' ? 'cancelled' : r.status === 'running' ? 'running' : '';
        const meta = r.status === 'running' ? '运行中' : r.status === 'cancelled' ? '已取消 · ' + fmtDuration(r.totalDuration || 0) : `${fmtDuration(r.totalDuration || 0)} · ${r.totalTokens || 0} tok`;
        return `<button type="button" class="history-item${active ? ' active' : ''}" data-action="run-history-select" data-run-id="${esc(r.id)}" title="${esc(r.query || '')}">
          <span class="hi-dot ${dot}"></span>
          <span class="hi-query">${esc(r.query || '（空提问）')}</span>
          <span class="hi-meta">${fmtTime(r.timestamp)} · ${esc(meta)}</span>
        </button>`;
      }).join('')}
    </div>`;
    dom.panelBody.innerHTML = `<div class="trace-wrap">${card}${replayControls}${timeline}${history}</div>`;
    if (state.isRunning && state.activeTab === 'trace') {
      const activeEl = dom.panelBody.querySelector('.t-step.active');
      if (activeEl) {
        const top = activeEl.offsetTop - 110;
        dom.panelBody.scrollTop = Math.max(0, top);
      }
    }
    updateTraceBadge();
  }

  function updateTraceBadge() {
    const badge = dom.traceBadge || document.getElementById('traceBadge');
    if (!badge) return;
    const run = getActiveRun();
    if (!run) {
      badge.classList.add('hidden');
      badge.classList.remove('live');
      badge.textContent = '0';
      return;
    }
    badge.classList.remove('hidden');
    badge.classList.toggle('live', run.status === 'running');
    badge.textContent = run.status === 'running'
      ? `${run.steps.filter(s => s.status !== 'running').length}/${run.expectedSteps || run.steps.length || 0}`
      : String(run.steps.length);
  }

  function renderAll() {
    renderRail();
    renderNodes();
    renderEdges();
    renderCanvasHud();
    renderZoomControls();
    applyView();
    renderPanel();
    if (dom.emptyState) dom.emptyState.classList.toggle('hidden', state.workflow.nodes.length > 0);
    updateWorkflowName();
    updateUndoButtons();
    if (typeof updateTraceBadge === 'function') updateTraceBadge();
  }

  function updateWorkflowName() {
    if (dom.workflowName && document.activeElement !== dom.workflowName) dom.workflowName.value = state.workflow.name;
  }

  /* ------------------------------------------------------------------------
     Selection & editing operations
     ------------------------------------------------------------------------ */
  function selectNode(id, opts) {
    const node = getNode(id);
    if (!node) return;
    state.selection = { type: 'node', id };
    if (!state.isRunning && !(opts && opts.keepTab)) state.activeTab = 'inspector';
    renderNodes();
    renderEdges();
    syncEdgeMenu();
    if (state.activeTab === 'inspector') { dom.panelBody.scrollTop = 0; renderInspector(); }
  }

  function selectEdge(id) {
    if (!getEdge(id)) return;
    state.selection = { type: 'edge', id };
    renderNodes();
    renderEdges();
    syncEdgeMenu();
    renderInspector();
  }

  function clearSelection() {
    state.selection = { type: null, id: null };
    renderNodes();
    renderEdges();
    syncEdgeMenu();
    if (state.activeTab === 'inspector') renderInspector();
  }

  function deleteNode(id) {
    if (state.isRunning) { toast('工作流运行中，暂不可删除节点', 'warn'); return; }
    const node = getNode(id);
    if (!node) return;
    state.workflow.nodes = state.workflow.nodes.filter(n => n.id !== id);
    state.workflow.edges = state.workflow.edges.filter(e => e.source !== id && e.target !== id);
    if (state.selection.type === 'node' && state.selection.id === id) state.selection = { type: null, id: null };
    if (state.selection.type === 'edge' && !getEdge(state.selection.id)) state.selection = { type: null, id: null };
    delete state.nodeStates[id];
    commitHistory();
    renderAll();
    toast(`已删除节点「${node.name}」及其关联连线`, 'info', 2000);
  }

  function deleteEdge(id) {
    if (state.isRunning) { toast('工作流运行中，暂不可删除连线', 'warn'); return; }
    const edge = getEdge(id);
    if (!edge) return;
    state.workflow.edges = state.workflow.edges.filter(e => e.id !== id);
    delete state.edgeStates[id];
    if (state.selection.type === 'edge' && state.selection.id === id) state.selection = { type: null, id: null };
    commitHistory();
    renderEdges();
    renderCanvasHud();
    syncEdgeMenu();
    if (state.activeTab === 'inspector' && !selectedNode()) renderInspector();
    const src = getNode(edge.source), tgt = getNode(edge.target);
    toast(`已删除连线：${src ? src.name : edge.source} → ${tgt ? tgt.name : edge.target}`, 'info', 1800);
  }

  function startInlineRename(nodeId) {
    if (state.isRunning) return;
    const node = getNode(nodeId);
    const el = dom.nodeLayer.querySelector(`.node[data-node-id="${CSS.escape(nodeId)}"]`);
    if (!node || !el) return;
    const titleEl = el.querySelector('.node-title');
    if (!titleEl) return;
    const input = document.createElement('input');
    input.className = 'node-title-input';
    input.value = node.name;
    titleEl.replaceWith(input);
    input.focus();
    input.select();
    let done = false;
    const finish = save => {
      if (done) return;
      done = true;
      const val = input.value.trim();
      if (save && val && val !== node.name) {
        node.name = val;
        commitHistory();
        renderNodes();
        renderEdges();
        if (state.selection.type === 'node' && state.selection.id === nodeId && state.activeTab === 'inspector') refreshInspectorPreserveScroll();
        toast('已重命名为「' + val + '」', 'success', 1600);
      } else {
        renderNodes();
      }
    };
    input.addEventListener('keydown', ev => {
      ev.stopPropagation();
      if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
      else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
    });
    input.addEventListener('blur', () => finish(true));
    input.addEventListener('pointerdown', ev => ev.stopPropagation());
    input.addEventListener('dblclick', ev => ev.stopPropagation());
  }

  function findFreePosition(preferred, type) {
    const probe = { type, config: E.defaultConfigFor(type) || {} };
    const geo = nodeGeometry(probe);
    const boxes = state.workflow.nodes.map(n => ({
      x: n.position.x, y: n.position.y, w: NODE_W, h: nodeGeometry(n).height
    }));
    const fits = (x, y) => {
      const cand = { x, y, w: geo.width, h: geo.height };
      return !boxes.some(b => cand.x < b.x + b.w + 24 && cand.x + cand.w + 24 > b.x && cand.y < b.y + b.h + 24 && cand.y + cand.h + 24 > b.y);
    };
    if (fits(preferred.x, preferred.y)) return preferred;
    const stepX = 56, stepY = 46;
    for (let r = 1; r <= 10; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = Math.round(preferred.x + dx * stepX);
          const y = Math.round(preferred.y + dy * stepY);
          if (fits(x, y)) return { x, y };
        }
      }
    }
    return preferred;
  }

  function addNode(type, position) {
    if (state.isRunning) { toast('工作流运行中，暂不可添加节点', 'warn'); return; }
    if (!E.NODE_TYPES[type]) return;
    const rawPos = position || (() => {
      const rect = dom.viewport.getBoundingClientRect();
      return screenToWorld(rect.left + rect.width / 2 - NODE_W / 2, rect.top + rect.height / 2 - NODE_H / 2);
    })();
    const pos = position ? rawPos : findFreePosition(rawPos, type);
    const node = E.createNode(type, state.workflow.nodes, { x: Math.round(pos.x), y: Math.round(pos.y) });
    state.workflow.nodes.push(node);
    state.selection = { type: 'node', id: node.id };
    state.activeTab = 'inspector';
    commitHistory();
    renderAll();
    dom.panelBody.scrollTop = 0;
    renderInspector();
    toast(`已添加「${node.name}」节点（${node.id}）`, 'success', 1900);
  }

  /* ------------------------------------------------------------------------
     Auto layout
     ------------------------------------------------------------------------ */
  function autoLayout() {
    if (state.isRunning) { toast('工作流运行中，暂不可自动布局', 'warn'); return; }
    const nodes = state.workflow.nodes;
    const edges = state.workflow.edges;
    if (!nodes.length) return;
    const topo = E.topologicalOrder(nodes, edges);
    if (topo.hasCycle) { toast('检测到环路，无法自动布局', 'error'); return; }
    const layer = new Map(nodes.map(n => [n.id, 0]));
    topo.order.forEach(n => {
      edges.filter(e => e.source === n.id).forEach(e => {
        layer.set(e.target, Math.max(layer.get(e.target) || 0, (layer.get(n.id) || 0) + 1));
      });
    });
    const layerKeys = Array.from(new Set(nodes.map(n => layer.get(n.id)))).sort((a, b) => a - b);
    const buckets = new Map(layerKeys.map(l => [l, []]));
    nodes.forEach(n => buckets.get(layer.get(n.id)).push(n));
    const avgPredY = n => {
      const preds = edges.filter(e => e.target === n.id).map(e => getNode(e.source)).filter(Boolean);
      if (!preds.length) return null;
      return preds.reduce((s, p) => s + p.position.y, 0) / preds.length;
    };
    const stepX = NODE_W + 44;
    const gapY = 52;
    const centerY = 250;
    layerKeys.forEach((l, li) => {
      const arr = buckets.get(l);
      arr.sort((a, b) => {
        const ay = avgPredY(a), by = avgPredY(b);
        if (ay == null && by == null) return a.position.y - b.position.y;
        if (ay == null) return 1;
        if (by == null) return -1;
        return ay - by;
      });
      const totalH = arr.reduce((s, n) => s + nodeGeometry(n).height, 0) + gapY * Math.max(0, arr.length - 1);
      let y = centerY - totalH / 2;
      const x = 24 + li * stepX;
      arr.forEach(n => {
        n.position.x = Math.round(x);
        n.position.y = Math.round(y);
        y += nodeGeometry(n).height + gapY;
      });
    });
    commitHistory();
    renderNodes();
    renderEdges();
    renderCanvasHud();
    fitView(false);
    toast('已完成 DAG 分层自动布局', 'success', 1900);
  }

  /* ------------------------------------------------------------------------
     Node dragging
     ------------------------------------------------------------------------ */
  function startNodeDrag(e, nodeEl) {
    if (state.isRunning) { toast('工作流运行中，暂不可拖拽节点', 'warn'); return; }
    const node = getNode(nodeEl.dataset.nodeId);
    if (!node) return;
    const startClient = { x: e.clientX, y: e.clientY };
    const startPos = { x: node.position.x, y: node.position.y };
    let moved = false;
    e.preventDefault();
    const onMove = ev => {
      const dx = (ev.clientX - startClient.x) / state.view.zoom;
      const dy = (ev.clientY - startClient.y) / state.view.zoom;
      if (!moved && Math.hypot(ev.clientX - startClient.x, ev.clientY - startClient.y) > 3) {
        moved = true;
        nodeEl.classList.add('dragging');
        if (viewRaf) { cancelAnimationFrame(viewRaf); viewRaf = null; state.view = { ...state.targetView }; }
      }
      if (!moved) return;
      node.position.x = Math.round((startPos.x + dx) * 2) / 2;
      node.position.y = Math.round((startPos.y + dy) * 2) / 2;
      nodeEl.style.transform = `translate(${node.position.x}px, ${node.position.y}px)`;
      renderEdges();
      positionEdgeMenu();
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      nodeEl.classList.remove('dragging');
      if (moved) {
        commitHistory();
        renderCanvasHud();
        if (state.activeTab === 'inspector' && !selectedNode()) renderInspector();
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  /* ------------------------------------------------------------------------
     Port connection dragging + DAG cycle protection
     ------------------------------------------------------------------------ */
  function portElement(nodeId, portId, dir) {
    return dom.nodeLayer.querySelector(`.port[data-node="${CSS.escape(nodeId)}"][data-port="${CSS.escape(portId)}"][data-dir="${dir}"]`);
  }

  function clearConnectHover() {
    if (!state.connecting) return;
    dom.nodeLayer.querySelectorAll('.port-hover-ok,.port-hover-bad').forEach(p => p.classList.remove('port-hover-ok', 'port-hover-bad'));
    state.connecting.hoverKey = '';
  }

  function validateConnection(source, sourcePort, target, targetPort) {
    if (source === target) return { ok: false, reason: '不能将节点连接到自身' };
    if (state.workflow.edges.some(e => e.source === source && e.sourcePort === sourcePort && e.target === target && (e.targetPort || 'in') === targetPort)) {
      return { ok: false, reason: '该连线已存在，无需重复连接' };
    }
    if (E.wouldCreateCycle(state.workflow.edges, source, target)) {
      const sn = getNode(source), tn = getNode(target);
      return { ok: false, reason: `检测到环路：连接「${sn ? sn.name : source}」→「${tn ? tn.name : target}」会形成循环依赖，已阻止` };
    }
    return { ok: true };
  }

  function startConnection(e, portEl) {
    if (state.isRunning) { toast('工作流运行中，暂不可编辑连线', 'warn'); return; }
    if (viewRaf) { cancelAnimationFrame(viewRaf); viewRaf = null; state.view = { ...state.targetView }; }
    const nodeId = portEl.dataset.node;
    const portId = portEl.dataset.port;
    const dir = portEl.dataset.dir;
    const srcNode = getNode(nodeId);
    if (!srcNode) return;
    const startWorld = portWorldPos(srcNode, portId, dir);
    state.connecting = { nodeId, portId, dir, startWorld, hoverEl: null, target: null, hoverKey: '' };
    portEl.classList.add('port-source-active');
    dom.canvasWrap.classList.add('connecting');
    const ns = 'http://www.w3.org/2000/svg';
    const group = document.createElementNS(ns, 'g');
    group.setAttribute('id', 'tempEdgeGroup');
    const glow = document.createElementNS(ns, 'path');
    glow.setAttribute('class', 'edge-temp-glow');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('class', 'edge-temp');
    path.setAttribute('marker-end', 'url(#arrow-flow)');
    group.appendChild(glow);
    group.appendChild(path);
    dom.edgeLayer.appendChild(group);
    const updateTemp = (from, to) => {
      const geo = bezierPath(from, to);
      path.setAttribute('d', geo.d);
      glow.setAttribute('d', geo.d);
    };
    const cursor = { x: startWorld.x, y: startWorld.y };
    updateTemp(startWorld, cursor);

    const findTarget = ev => {
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const p = el && el.closest ? el.closest('.port') : null;
      if (!p || !dom.nodeLayer.contains(p)) return null;
      if (p === portEl) return null;
      if (p.dataset.dir === dir) return null;
      if (p.dataset.node === nodeId) return { el: p, invalid: true, reason: '不能将节点连接到自身' };
      return { el: p };
    };

    const onMove = ev => {
      const w = screenToWorld(ev.clientX, ev.clientY);
      cursor.x = w.x; cursor.y = w.y;
      const found = findTarget(ev);
      let targetInfo = null;
      if (found) {
        if (found.invalid) {
          targetInfo = { el: found.el, valid: false, reason: found.reason, key: found.el.dataset.node + ':' + found.el.dataset.port + ':' + found.el.dataset.dir };
        } else {
          const otherNode = found.el.dataset.node, otherPort = found.el.dataset.port;
          let source, sourcePort, target, targetPort;
          if (dir === 'out') { source = nodeId; sourcePort = portId; target = otherNode; targetPort = 'in'; }
          else { source = otherNode; sourcePort = otherPort; target = nodeId; targetPort = 'in'; }
          const check = validateConnection(source, sourcePort, target, targetPort);
          targetInfo = { el: found.el, valid: check.ok, reason: check.reason || '', source, sourcePort, target, targetPort, key: found.el.dataset.node + ':' + found.el.dataset.port + ':' + found.el.dataset.dir };
        }
      }
      const hoverKey = targetInfo ? targetInfo.key : '';
      if (hoverKey !== state.connecting.hoverKey) {
        clearConnectHover();
        state.connecting.hoverKey = hoverKey;
        if (targetInfo && targetInfo.el) targetInfo.el.classList.add(targetInfo.valid ? 'port-hover-ok' : 'port-hover-bad');
      }
      state.connecting.target = targetInfo;
      let endPoint = { x: w.x, y: w.y };
      if (targetInfo && targetInfo.el) {
        const tNode = getNode(targetInfo.el.dataset.node);
        if (tNode) endPoint = portWorldPos(tNode, targetInfo.el.dataset.port, targetInfo.el.dataset.dir);
      }
      if (dir === 'out') updateTemp(startWorld, endPoint);
      else updateTemp(endPoint, startWorld);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      clearConnectHover();
      dom.nodeLayer.querySelectorAll('.port-source-active').forEach(p => p.classList.remove('port-source-active'));
      dom.canvasWrap.classList.remove('connecting');
      const tmp = document.getElementById('tempEdgeGroup');
      if (tmp) tmp.remove();
      const info = state.connecting ? state.connecting.target : null;
      state.connecting = null;
      if (!info) return;
      if (!info.valid) { toast(info.reason || '无效的连接目标', 'error', 3200); return; }
      const ids = new Set(state.workflow.edges.map(e => e.id));
      const id = uid('e_', ids);
      const edge = { id, source: info.source, sourcePort: info.sourcePort, target: info.target, targetPort: 'in' };
      state.workflow.edges.push(edge);
      commitHistory();
      renderEdges();
      renderCanvasHud();
      if (state.activeTab === 'inspector' && !selectedNode()) renderInspector();
      const sn = getNode(info.source), tn = getNode(info.target);
      toast(`已连接：${sn ? sn.name : info.source} → ${tn ? tn.name : info.target}`, 'success', 2100);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  /* ------------------------------------------------------------------------
     Inspector event handlers
     ------------------------------------------------------------------------ */
  function updateRangeUI(el, bind) {
    const node = selectedNode();
    if (!node) return;
    let display;
    if (bind === 'temperature') display = Number(el.value).toFixed(2);
    else if (bind === 'topK') display = Math.round(Number(el.value)) + ' 条';
    else if (bind === 'threshold') display = Number(el.value).toFixed(2);
    if (display === undefined) return;
    const holder = el.closest('.field') || dom.panelBody;
    holder.querySelectorAll(`[data-range-val="${bind}"]`).forEach(x => { x.textContent = display; });
    if (bind === 'temperature') {
      const hint = holder.querySelector('[data-temp-hint]');
      if (hint) hint.textContent = tempEffectLabel(Number(el.value));
    }
  }

  function afterNodeConfigChange(opts) {
    renderNodes();
    if (opts && opts.edges) renderEdges();
    if (opts && opts.hud) renderCanvasHud();
    scheduleHistory();
  }

  function onPanelInput(e) {
    const target = e.target;
    if (state.isRunning) { renderInspector(); return; }
    const node = selectedNode();
    if (!node) return;
    const bind = target.dataset ? target.dataset.bind : null;
    if (!bind) return;
    const cfg = node.config;

    if (bind === 'temperature' || bind === 'topK' || bind === 'threshold') {
      if (bind === 'temperature') cfg.temperature = E.clamp(Number(target.value), 0, 1);
      else if (bind === 'topK') cfg.topK = Math.round(Number(target.value));
      else cfg.threshold = E.clamp(Number(target.value), 0, 1);
      updateRangeUI(target, bind);
      afterNodeConfigChange();
      return;
    }

    const idx = target.dataset.index != null ? Number(target.dataset.index) : -1;
    const ridx = target.dataset.rule != null ? Number(target.dataset.rule) : -1;

    switch (bind) {
      case 'name':
        node.name = target.value;
        afterNodeConfigChange();
        break;
      case 'systemPrompt':
        cfg.systemPrompt = target.value;
        afterNodeConfigChange();
        break;
      case 'userPrompt':
        cfg.userPrompt = target.value;
        afterNodeConfigChange();
        break;
      case 'query':
        if (node.type === 'tool') cfg.query = target.value;
        else cfg.query = target.value;
        afterNodeConfigChange();
        break;
      case 'expression':
        cfg.expression = target.value;
        afterNodeConfigChange();
        break;
      case 'city':
        cfg.city = target.value;
        afterNodeConfigChange();
        break;
      case 'elseLabel':
        cfg.elseLabel = target.value;
        afterNodeConfigChange({ edges: true });
        break;
      case 'var-name':
        if (cfg.variables && cfg.variables[idx]) cfg.variables[idx].name = target.value.replace(/\s+/g, '_');
        afterNodeConfigChange();
        break;
      case 'var-label':
        if (cfg.variables && cfg.variables[idx]) cfg.variables[idx].label = target.value;
        afterNodeConfigChange();
        break;
      case 'var-default':
        if (cfg.variables && cfg.variables[idx]) cfg.variables[idx].default = target.value;
        scheduleHistory();
        break;
      case 'branch-name':
        if (cfg.branches && cfg.branches[idx]) cfg.branches[idx].name = target.value;
        afterNodeConfigChange({ edges: true, hud: true });
        break;
      case 'branch-logic':
        if (cfg.branches && cfg.branches[idx]) cfg.branches[idx].logic = target.value;
        afterNodeConfigChange();
        break;
      case 'rule-field':
        if (cfg.branches && cfg.branches[idx] && cfg.branches[idx].rules && cfg.branches[idx].rules[ridx]) cfg.branches[idx].rules[ridx].field = target.value;
        afterNodeConfigChange();
        break;
      case 'rule-op':
        if (cfg.branches && cfg.branches[idx] && cfg.branches[idx].rules && cfg.branches[idx].rules[ridx]) cfg.branches[idx].rules[ridx].operator = target.value;
        afterNodeConfigChange();
        break;
      case 'rule-value':
        if (cfg.branches && cfg.branches[idx] && cfg.branches[idx].rules && cfg.branches[idx].rules[ridx]) cfg.branches[idx].rules[ridx].value = target.value;
        afterNodeConfigChange();
        break;
      case 'codeInput':
        cfg.input = target.value;
        afterNodeConfigChange();
        break;
      case 'codePattern':
        cfg.pattern = target.value;
        scheduleHistory();
        break;
      case 'codeFlags':
        cfg.flags = target.value;
        scheduleHistory();
        break;
      case 'codeReplacement':
        cfg.replacement = target.value;
        scheduleHistory();
        break;
      case 'codeTemplate':
        cfg.template = target.value;
        scheduleHistory();
        break;
      case 'mergeSeparator':
        cfg.separator = target.value;
        scheduleHistory();
        break;
      case 'endInput':
        cfg.input = target.value;
        afterNodeConfigChange();
        break;
      default:
        break;
    }
  }

  function onPanelChange(e) {
    const target = e.target;
    if (state.isRunning) { renderInspector(); return; }
    const node = selectedNode();
    if (!node) return;
    const bind = target.dataset ? target.dataset.bind : null;
    if (!bind) return;
    const cfg = node.config;
    if (bind === 'codeMode') {
      cfg.mode = target.value;
      commitHistory();
      refreshInspectorPreserveScroll();
      renderNodes();
      return;
    }
    if (bind === 'toolMode') {
      cfg.tool = target.value;
      commitHistory();
      refreshInspectorPreserveScroll();
      renderNodes();
      return;
    }
    if (bind === 'mergeStrategy') {
      cfg.strategy = target.value;
      commitHistory();
      refreshInspectorPreserveScroll();
      renderNodes();
      return;
    }
    if (bind === 'endFormat') {
      cfg.format = target.value;
      renderNodes();
      commitHistory();
      return;
    }
    if (bind === 'endShowSources') {
      cfg.showSources = target.checked;
      renderNodes();
      commitHistory();
      return;
    }
    if (bind === 'branch-logic' || bind === 'rule-op') {
      onPanelInput(e);
      return;
    }
    // ensure pending text value is committed on blur/change
    commitHistory();
  }

  function onPanelClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'insert-var') { insertVarRef(btn.dataset.var); return; }
    if (action === 'copy-io' || action === 'copy-json') {
      copyNodeIO(btn.dataset.nodeId || state.selection.id, btn.dataset.kind || 'output');
      return;
    }
    if (action === 'trace-step') { handleTraceStep(btn.dataset.stepIndex); return; }
    if (action === 'run-history-select') { selectHistoryRun(btn.dataset.runId); return; }
    if (action === 'replay-enter') { enterReplay(btn.dataset.runId || state.activeRunId, 0, { switchTab: false }); return; }
    if (action === 'replay-prev') { stepReplay(-1); return; }
    if (action === 'replay-next') { stepReplay(1); return; }
    if (action === 'replay-autoplay') { toggleReplayAutoplay(); return; }
    if (action === 'replay-exit') { exitReplay(); return; }
    if (state.isRunning && action !== 'copy-json' && action !== 'manage-kb') {
      toast('工作流运行中，暂不可编辑配置', 'warn');
      return;
    }
    const node = selectedNode();
    if (action === 'manage-kb') { openKbModal(); return; }
    if (action === 'delete-node' && node) { deleteNode(node.id); return; }
    if (!node) return;
    const cfg = node.config;
    if (action === 'set-llm-style') {
      cfg.style = btn.dataset.style;
      renderNodes();
      refreshInspectorPreserveScroll();
      commitHistory();
      return;
    }
    if (action === 'add-variable') {
      const vars = Array.isArray(cfg.variables) ? cfg.variables : (cfg.variables = []);
      const names = new Set(vars.map(v => v.name));
      let i = 1, name = 'variable_' + i;
      while (names.has(name)) { i++; name = 'variable_' + i; }
      vars.push({ name, label: '新变量', default: '' });
      renderNodes();
      refreshInspectorPreserveScroll();
      commitHistory();
      const inputs = dom.panelBody.querySelectorAll('[data-bind="var-name"]');
      const last = inputs[inputs.length - 1];
      if (last) { last.focus(); last.select(); }
      return;
    }
    if (action === 'remove-variable') {
      const idx = Number(btn.dataset.index);
      if (!Array.isArray(cfg.variables) || !cfg.variables[idx]) return;
      if (cfg.variables.length <= 1) { toast('至少保留一个输入变量', 'warn'); return; }
      cfg.variables.splice(idx, 1);
      renderNodes();
      refreshInspectorPreserveScroll();
      commitHistory();
      return;
    }
    if (action === 'add-branch') {
      const branches = Array.isArray(cfg.branches) ? cfg.branches : (cfg.branches = []);
      const ids = new Set(branches.map(b => b.id));
      let i = 1, id = 'b' + i;
      while (ids.has(id)) { i++; id = 'b' + i; }
      branches.push({ id, name: '分支 ' + (branches.length + 1), logic: 'all', rules: [{ field: '{{start.query}}', operator: 'contains', value: '' }] });
      state.nodeStates[node.id] = {};
      commitHistory();
      renderAll();
      renderInspector();
      return;
    }
    if (action === 'remove-branch') {
      const idx = Number(btn.dataset.index);
      if (!Array.isArray(cfg.branches) || !cfg.branches[idx]) return;
      const removed = cfg.branches[idx];
      cfg.branches.splice(idx, 1);
      const portId = 'branch_' + removed.id;
      state.workflow.edges = state.workflow.edges.filter(e => !(e.source === node.id && e.sourcePort === portId));
      if (state.selection.type === 'edge' && !getEdge(state.selection.id)) state.selection = { type: null, id: null };
      commitHistory();
      renderAll();
      renderInspector();
      return;
    }
    if (action === 'add-rule') {
      const idx = Number(btn.dataset.index);
      const branch = cfg.branches && cfg.branches[idx];
      if (!branch) return;
      if (!Array.isArray(branch.rules)) branch.rules = [];
      branch.rules.push({ field: '{{start.query}}', operator: 'contains', value: '' });
      commitHistory();
      renderAll();
      renderInspector();
      return;
    }
    if (action === 'remove-rule') {
      const idx = Number(btn.dataset.index);
      const ridx = Number(btn.dataset.rule);
      const branch = cfg.branches && cfg.branches[idx];
      if (!branch || !Array.isArray(branch.rules) || !branch.rules[ridx]) return;
      if (branch.rules.length <= 1) { toast('每个分支至少保留一条规则', 'warn'); return; }
      branch.rules.splice(ridx, 1);
      commitHistory();
      renderAll();
      renderInspector();
      return;
    }
  }

  /* ------------------------------------------------------------------------
     Phase 4 · Local execution engine UI: streaming run, dock, trace, replay
     ------------------------------------------------------------------------ */
  function setRunningUi() {
    if (dom.btnRun) dom.btnRun.classList.toggle('hidden', state.isRunning);
    if (dom.btnStop) dom.btnStop.classList.toggle('hidden', !state.isRunning);
    if (dom.app) dom.app.classList.toggle('is-running', state.isRunning);
    if (dom.railNodes) dom.railNodes.querySelectorAll('.rail-node').forEach(b => b.setAttribute('draggable', state.isRunning ? 'false' : 'true'));
  }

  function clearReplayTimer() {
    if (state.replayTimer) { clearTimeout(state.replayTimer); state.replayTimer = null; }
  }

  function nodeDelayMs(node, speed) {
    const baseByType = { start: 320, llm: 560, rag: 640, condition: 420, code: 420, tool: 520, merge: 360, end: 420 };
    let base = baseByType[node.type] || 420;
    if (node.type === 'llm' && node.config && node.config.style === 'router') base = 480;
    const s = Math.max(0.25, Number(speed) || 1);
    return Math.max(45, Math.round(base * s));
  }

  async function runPause(ms, token) {
    await new Promise(resolve => setTimeout(resolve, Math.max(0, Math.round(ms))));
    return token === state.runToken;
  }

  function dockMetaHTML(run, opts) {
    const o = opts || {};
    return `<div class="df-meta">
      <span><svg><use href="#ico-clock"></use></svg>${fmtMs(o.duration != null ? o.duration : (run.totalDuration || 0))}</span>
      <span><svg><use href="#ico-bolt"></use></svg>${o.tokens != null ? o.tokens : (run.totalTokens || 0)} tok</span>
      <span><svg><use href="#ico-coins"></use></svg>¥${fmtCost(o.cost != null ? o.cost : (run.totalCost || 0))}</span>
      <span><svg><use href="#ico-layers"></use></svg>${run.steps.length} 步</span>
    </div><span>Local Engine</span>`;
  }

  function dockShellHTML(run, opts) {
    return `<div class="dock-head">
      <div class="dock-avatar">AF</div>
      <div class="dock-titles">
        <div class="dock-title">${esc(opts.title || '最终输出')}${opts.streaming ? '<span class="live-dot streaming"></span>' : '<span class="live-dot"></span>'}</div>
        <div class="dock-sub" id="dockSub">${esc(opts.sub || '')}</div>
      </div>
      <div class="dock-actions">
        <button type="button" data-dock-action="copy" title="复制 Markdown" aria-label="复制"><svg><use href="#ico-copy"></use></svg></button>
        <button type="button" data-dock-action="collapse" title="${state.dockCollapsed ? '展开' : '收起'}" aria-label="收起/展开"><svg><use href="#ico-chev-down"></use></svg></button>
        <button type="button" data-dock-action="close" title="关闭" aria-label="关闭"><svg><use href="#ico-x"></use></svg></button>
      </div>
    </div>
    <div class="dock-body" id="dockBody">
      <div class="md${opts.streaming ? ' stream-caret' : ''}" id="dockMd">${opts.bodyHtml || ''}</div>
      ${opts.sourcesHtml || ''}
    </div>
    <div class="dock-foot" id="dockFoot">${opts.footHtml || ''}</div>`;
  }

  function sourcesBlockHTML(sources) {
    if (!Array.isArray(sources) || !sources.length) return '';
    return `<div class="dock-sources">
      <div class="ds-label"><svg><use href="#ico-book"></use></svg>来源引用 · ${sources.length} 条</div>
      ${sources.map(s => `<span class="ds-item" title="${esc(s.category || '')}"><b>[${esc(s.index != null ? s.index : '')}]</b>${esc(s.title || s.id || '来源文档')}</span>`).join('')}
    </div>`;
  }

  function dockFinalData(run) {
    if (!run || !Array.isArray(run.steps)) return null;
    for (let i = run.steps.length - 1; i >= 0; i--) {
      const s = run.steps[i];
      if (s.nodeType === 'end' && s.status === 'success' && s.output) return s;
    }
    return null;
  }

  function hideResultDock(markUserClosed) {
    state.dockStreaming = false;
    if (dom.resultDock) {
      dom.resultDock.classList.add('hidden');
      dom.resultDock.classList.remove('replay-mode');
    }
    if (markUserClosed !== false) state.dockHidden = true;
  }

  function initResultDockStreaming(run) {
    state.dockRunId = run.id;
    state.dockHidden = false;
    state.dockCollapsed = false;
    state.dockStreaming = true;
    state.dockRawText = '';
    if (!dom.resultDock) return;
    dom.resultDock.className = 'result-dock';
    dom.resultDock.removeAttribute('data-run-id');
    dom.resultDock.innerHTML = dockShellHTML(run, {
      title: '最终输出',
      sub: 'End · 流式生成中…',
      streaming: true,
      bodyHtml: '<p>正在组织最终回答…</p>',
      sourcesHtml: '',
      footHtml: '<div class="df-meta"><span><svg><use href="#ico-clock"></use></svg>生成中</span></div><span>Local Engine</span>'
    });
  }

  function updateResultDockStreaming(run, partial) {
    if (state.dockHidden || !dom.resultDock || state.dockRunId !== run.id) return;
    const md = document.getElementById('dockMd');
    const body = document.getElementById('dockBody');
    const sub = document.getElementById('dockSub');
    if (md) {
      md.classList.add('stream-caret');
      md.innerHTML = E.renderMarkdown(partial);
    }
    if (sub) sub.textContent = `End · 流式生成中 · ${partial.length} 字`;
    if (body) body.scrollTop = body.scrollHeight;
    state.dockRawText = partial;
  }

  function showResultDockFinal(run, opts) {
    const o = opts || {};
    const step = dockFinalData(run);
    if (!step) return false;
    if (state.dockHidden && !o.force) return false;
    const out = step.output || {};
    const raw = String(out.text != null ? out.text : '');
    const fmt = out.format || (step.input && step.input.format) || 'markdown';
    const bodyHtml = fmt === 'text'
      ? `<p>${esc(raw).replace(/\n/g, '<br>')}</p>`
      : E.renderMarkdown(raw);
    const showSources = !(step.input && step.input.showSources === false);
    const sources = Array.isArray(out.sources) ? out.sources : [];
    const replay = !!o.replay;
    state.dockRunId = run.id;
    state.dockHidden = false;
    state.dockStreaming = false;
    state.dockRawText = raw;
    if (!dom.resultDock) return true;
    dom.resultDock.className = 'result-dock' + (replay ? ' replay-mode' : '') + (state.dockCollapsed ? ' collapsed' : '');
    dom.resultDock.dataset.runId = run.id;
    dom.resultDock.innerHTML = dockShellHTML(run, {
      title: replay ? '最终输出 · 回放' : '最终输出',
      sub: `${replay ? '单步回放 · ' : ''}End · ${step.nodeTitle} · ${fmt === 'text' ? '纯文本' : 'Markdown'} 气泡 · ${run.steps.length} 步`,
      streaming: false,
      bodyHtml,
      sourcesHtml: showSources && sources.length ? sourcesBlockHTML(sources) : '',
      footHtml: dockMetaHTML(run, {})
    });
    return true;
  }

  function showResultDockFailure(run, opts) {
    const o = opts || {};
    if (state.dockHidden && !o.force) return;
    state.dockRunId = run.id;
    state.dockHidden = false;
    state.dockStreaming = false;
    state.dockRawText = run.error || '运行失败';
    if (!dom.resultDock) return;
    const cancelled = run.status === 'cancelled';
    const noEnd = !!o.noEnd;
    const title = cancelled ? '运行已取消' : noEnd ? '未到达 End 节点' : '运行失败';
    const msg = run.error || (noEnd ? '工作流已执行完毕，但没有到达 End 节点（请检查 End 节点是否已连线）。' : '运行未能完成');
    const help = cancelled ? '本轮运行已被手动停止，可重新试运行或查看执行追踪中的部分步骤。'
      : noEnd ? '请为 End 节点连接上游输出后重新试运行。'
        : '请打开「执行追踪」点击红色失败步骤，查看该节点的 Input JSON、错误信息与受影响的 SKIPPED 下游分支。';
    const body = `<div class="error-box"><strong><svg><use href="#ico-alert"></use></svg>${esc(title)}</strong>${esc(msg)}</div>
      <div class="run-data-empty"><svg><use href="#ico-info"></use></svg><span>${esc(help)}</span></div>`;
    dom.resultDock.className = 'result-dock' + (state.dockCollapsed ? ' collapsed' : '');
    dom.resultDock.dataset.runId = run.id;
    dom.resultDock.innerHTML = dockShellHTML(run, {
      title,
      sub: `${fmtDateTime(run.timestamp)} · ${run.workflowName || ''}`,
      streaming: false,
      bodyHtml: body,
      footHtml: dockMetaHTML(run, {})
    });
  }

  function finalizeResultDock(run) {
    const step = dockFinalData(run);
    if (step) { showResultDockFinal(run, { force: false }); return; }
    if (!state.dockHidden) showResultDockFailure(run, { noEnd: true });
  }

  function renderRunHud() {
    if (!dom.runHud) return;
    if (!state.isRunning || !state.liveRun) {
      dom.runHud.classList.add('hidden');
      dom.runHud.innerHTML = '';
      return;
    }
    const run = state.liveRun;
    const total = run.expectedSteps || Math.max(run.steps.length, 1);
    const done = run.steps.filter(s => s.status !== 'running').length;
    const runningStep = run.steps.find(s => s.status === 'running');
    const pct = Math.min(99, Math.max(4, Math.round(done / total * 100)));
    dom.runHud.innerHTML = `<div class="run-hud-top">
        <span class="run-spinner"></span>
        <strong>${runningStep ? '正在执行 · ' + esc(runningStep.nodeTitle) : '运行收尾中'}</strong>
        <span class="run-hud-step">${Math.min(done + (runningStep ? 1 : 0), total)} / ${total} · ${pct}%</span>
      </div>
      <div class="run-hud-bar"><div class="run-hud-fill" style="width:${pct}%"></div></div>`;
    dom.runHud.classList.remove('hidden');
  }

  async function streamNodeText(run, token, node, rawText, totalMs, isEnd) {
    const text = String(rawText || '');
    if (!text) {
      if (totalMs > 0 && !(await runPause(totalMs, token))) return false;
      return true;
    }
    const s = Math.max(0.25, Number(run.speed) || 1);
    const tick = Math.max(18, Math.round(34 * s));
    const steps = Math.max(3, Math.min(28, Math.round(totalMs / tick)));
    for (let i = 1; i <= steps; i++) {
      if (token !== state.runToken) return false;
      const frac = i / steps;
      const partial = text.slice(0, Math.max(1, Math.ceil(text.length * frac)));
      const st = state.nodeStates[node.id];
      if (st) {
        st.streaming = true;
        const limit = node.type === 'end' ? 96 : 130;
        st.streamTail = partial.length > limit ? '…' + partial.slice(-limit) : partial;
      }
      const nodeEl = dom.nodeLayer ? dom.nodeLayer.querySelector(`.node[data-node-id="${CSS.escape(node.id)}"]`) : null;
      if (nodeEl) {
        nodeEl.classList.add('streaming');
        const streamEl = nodeEl.querySelector('.node-stream');
        if (streamEl) streamEl.textContent = st ? st.streamTail : partial;
      }
      if (isEnd) updateResultDockStreaming(run, partial);
      const wait = Math.round(totalMs / steps);
      if (!(await runPause(wait, token))) return false;
    }
    const st = state.nodeStates[node.id];
    if (st) {
      const limit = node.type === 'end' ? 96 : 130;
      st.streamTail = text.length > limit ? '…' + text.slice(-limit) : text;
      st.streaming = false;
    }
    const nodeEl = dom.nodeLayer ? dom.nodeLayer.querySelector(`.node[data-node-id="${CSS.escape(node.id)}"]`) : null;
    if (nodeEl) {
      nodeEl.classList.remove('streaming');
      const streamEl = nodeEl.querySelector('.node-stream');
      if (streamEl && st) streamEl.textContent = st.streamTail;
    }
    if (isEnd) updateResultDockStreaming(run, text);
    return true;
  }

  function startRun(vars, speed) {
    if (state.isRunning) return;
    const wfNow = state.workflow;
    const vr = E.validateWorkflow(wfNow);
    if (!vr.ok) { toast('无法试运行：' + vr.errors[0], 'error', 3400); return; }
    const topo = E.topologicalOrder(wfNow.nodes, wfNow.edges);
    if (topo.hasCycle || !topo.order.length) { toast('无法试运行：工作流存在环路，违反 DAG 约束', 'error', 3200); return; }
    clearReplayTimer();
    state.replay = null;
    if (dom.replayBanner) dom.replayBanner.classList.add('hidden');
    state.nodeStates = {};
    state.edgeStates = {};
    state.dockHidden = false;
    state.dockCollapsed = false;
    state.dockStreaming = false;
    state.dockRunId = null;
    state.dockRawText = '';
    if (dom.resultDock) { dom.resultDock.className = 'result-dock hidden'; dom.resultDock.innerHTML = ''; dom.resultDock.removeAttribute('data-run-id'); }
    const wf = {
      name: wfNow.name,
      nodes: E.deepClone(wfNow.nodes),
      edges: E.deepClone(wfNow.edges),
      knowledgeBase: E.deepClone(wfNow.knowledgeBase || [])
    };
    const startNode = wf.nodes.find(n => n.type === 'start');
    const inputVars = { ...(vars || {}) };
    if (inputVars.query === undefined) inputVars.query = '';
    const run = {
      id: 'run-' + (++state.runSeq),
      timestamp: Date.now(),
      workflowName: wf.name,
      query: inputVars.query || '',
      vars: inputVars,
      speed: Number(speed) || state.runSpeed || 1,
      status: 'running',
      steps: [],
      outputs: {},
      nodes: wf.nodes,
      edges: wf.edges,
      knowledgeBase: wf.knowledgeBase,
      expectedSteps: topo.order.length,
      totalTokens: 0,
      totalCost: 0,
      totalDuration: 0,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      error: null
    };
    state.runHistory.unshift(run);
    while (state.runHistory.length > 12) state.runHistory.pop();
    state.activeRunId = run.id;
    state.liveRun = run;
    state.isRunning = true;
    state.runToken++;
    const token = state.runToken;
    state.runWallStart = performance.now();
    state.activeTab = 'trace';
    state.selection = { type: null, id: null };
    setRunningUi();
    renderNodes();
    renderEdges();
    renderCanvasHud();
    renderRunHud();
    renderPanel();
    updateTraceBadge();
    executeRun(run, token, wf, topo, startNode, inputVars, run.speed).catch(err => {
      if (token !== state.runToken) return;
      run.status = 'failed';
      run.finishedAt = new Date().toISOString();
      run.error = String((err && err.message) || err);
      state.isRunning = false;
      state.liveRun = null;
      setRunningUi();
      renderRunHud();
      renderNodes();
      renderEdges();
      renderCanvasHud();
      if (state.activeTab === 'trace') renderTracePanel(); else if (state.activeTab === 'inspector') refreshInspectorPreserveScroll();
      updateTraceBadge();
      if (!state.dockHidden) showResultDockFailure(run, { force: true });
      toast('运行异常：' + run.error, 'error', 3400);
    });
  }

  async function executeRun(run, token, wf, topo, startNode, inputVars, speed) {
    const activeEdges = new Set();
    const outputs = run.outputs;
    let failed = false;
    const startPerf = performance.now();
    const syncPanels = () => {
      renderNodes();
      renderEdges();
      renderCanvasHud();
      renderRunHud();
      if (state.activeTab === 'trace') renderTracePanel();
      else if (state.activeTab === 'inspector') refreshInspectorPreserveScroll();
      updateTraceBadge();
    };
    for (const node of topo.order) {
      if (token !== state.runToken) return;
      const incoming = run.edges.filter(e => e.target === node.id);
      const isActive = node.type === 'start' ? true : incoming.some(e => activeEdges.has(e.id));
      if (!isActive) {
        const step = { nodeId: node.id, nodeTitle: node.name, nodeType: node.type, status: 'skipped', duration: 0, tokens: 0, input: null, output: null, error: null };
        run.steps.push(step);
        state.nodeStates[node.id] = { status: 'skipped' };
        run.edges.filter(e => e.source === node.id).forEach(e => { state.edgeStates[e.id] = 'skipped'; });
        syncPanels();
        if (!(await runPause(Math.max(30, Math.round(150 * Math.max(0.25, speed))), token))) return;
        continue;
      }
      const activeIncoming = incoming.filter(e => activeEdges.has(e.id));
      activeIncoming.forEach(e => { state.edgeStates[e.id] = 'flowing'; });
      const step = { nodeId: node.id, nodeTitle: node.name, nodeType: node.type, status: 'running', duration: 0, tokens: 0, input: null, output: null, error: null };
      run.steps.push(step);
      state.nodeStates[node.id] = { status: 'running', streamTail: '', streaming: false };
      if (node.type === 'end') initResultDockStreaming(run);
      syncPanels();
      const stepStart = performance.now();
      const delay = nodeDelayMs(node, speed);
      const think = Math.max(35, Math.round(delay * 0.45));
      if (!(await runPause(think, token))) return;
      let res = null;
      let evalErr = null;
      try {
        const ctx = { vars: inputVars, outputs, startId: startNode.id, docs: wf.knowledgeBase || [], activeInputs: activeIncoming.map(e => e.source) };
        res = E.evaluateNode(node, ctx);
      } catch (err) { evalErr = err; }
      if (evalErr) {
        const duration = Math.max(1, Math.round(performance.now() - stepStart));
        const msg = (evalErr && evalErr.message) ? evalErr.message : String(evalErr);
        step.status = 'error';
        step.duration = duration;
        step.error = msg;
        step.input = null;
        step.output = null;
        failed = true;
        run.error = `${node.name}：${msg}`;
        state.nodeStates[node.id] = { status: 'error', duration, tokens: 0 };
        activeIncoming.forEach(e => { state.edgeStates[e.id] = 'error'; });
        run.edges.filter(e => e.source === node.id).forEach(e => { state.edgeStates[e.id] = 'error'; });
        if (node.type === 'end' && !state.dockHidden) showResultDockFailure(run);
        syncPanels();
        toast(`节点「${node.name}」执行失败：${msg}`, 'error', 3200);
        if (!(await runPause(Math.max(35, Math.round(220 * Math.max(0.25, speed))), token))) return;
        continue;
      }
      const out = (res && res.output) || {};
      const rawText = String(out.text != null ? out.text : (out.formatted != null ? out.formatted : (out.result != null ? out.result : '')));
      if (node.type === 'llm' || node.type === 'end') {
        const rest = Math.max(110, delay - think);
        const ok = await streamNodeText(run, token, node, rawText, rest, node.type === 'end');
        if (!ok) return;
      } else {
        const rest = Math.max(0, delay - think);
        if (rest > 0 && !(await runPause(rest, token))) return;
      }
      if (token !== state.runToken) return;
      const duration = Math.max(1, Math.round(performance.now() - stepStart));
      const tokens = out.tokenUsage && out.tokenUsage.totalTokens ? out.tokenUsage.totalTokens : 0;
      const cost = out.tokenUsage && out.tokenUsage.cost ? out.tokenUsage.cost : 0;
      outputs[node.id] = out;
      run.totalTokens += tokens;
      run.totalCost = E.round4((run.totalCost || 0) + cost);
      step.status = 'success';
      step.duration = duration;
      step.tokens = tokens;
      step.input = res.input;
      step.output = out;
      step.cost = cost;
      const ns = { status: 'success', duration, tokens };
      if (node.type === 'condition') ns.matchedPort = out.matchedPort || 'else';
      state.nodeStates[node.id] = ns;
      activeIncoming.forEach(e => { state.edgeStates[e.id] = 'done'; });
      const outEdges = run.edges.filter(e => e.source === node.id);
      if (node.type === 'condition') {
        const mp = out.matchedPort || 'else';
        outEdges.forEach(e => {
          if (e.sourcePort === mp) { activeEdges.add(e.id); state.edgeStates[e.id] = 'active'; }
          else { state.edgeStates[e.id] = 'skipped'; }
        });
      } else {
        outEdges.forEach(e => { activeEdges.add(e.id); state.edgeStates[e.id] = 'active'; });
      }
      if (node.type === 'end') finalizeResultDock(run);
      syncPanels();
      if (!(await runPause(Math.max(25, Math.round(110 * Math.max(0.25, speed))), token))) return;
    }
    if (token !== state.runToken) return;
    run.status = failed ? 'failed' : 'completed';
    run.finishedAt = new Date().toISOString();
    const stepSum = run.steps.reduce((sum, s) => sum + (s.duration || 0), 0);
    run.totalDuration = Math.round(Math.max(stepSum, performance.now() - startPerf));
    state.isRunning = false;
    state.liveRun = null;
    setRunningUi();
    renderRunHud();
    renderNodes();
    renderEdges();
    renderCanvasHud();
    if (state.activeTab === 'trace') { dom.panelBody.scrollTop = 0; renderTracePanel(); }
    else if (state.activeTab === 'inspector') refreshInspectorPreserveScroll();
    updateTraceBadge();
    if (failed) {
      if (!state.dockHidden) showResultDockFailure(run);
      toast(`运行失败：${run.error || '未知错误'}`, 'error', 3600);
    } else {
      finalizeResultDock(run);
      toast(`运行完成 · ${run.expectedSteps} 节点 · ${fmtDuration(run.totalDuration)} · ${run.totalTokens} tokens`, 'success', 2800);
    }
  }

  function stopRun() {
    if (!state.isRunning) return;
    const run = state.liveRun;
    state.runToken++;
    state.isRunning = false;
    state.liveRun = null;
    clearReplayTimer();
    if (run) {
      const runningStep = run.steps.find(s => s.status === 'running');
      if (runningStep) { runningStep.status = 'skipped'; runningStep.cancelled = true; runningStep.duration = 0; }
      run.status = 'cancelled';
      run.finishedAt = new Date().toISOString();
      run.error = run.error || '用户手动停止运行';
      const stepSum = run.steps.reduce((sum, s) => sum + (s.duration || 0), 0);
      run.totalDuration = Math.round(Math.max(stepSum, performance.now() - (state.runWallStart || performance.now())));
      Object.keys(state.nodeStates).forEach(id => {
        const st = state.nodeStates[id];
        if (st && st.status === 'running') state.nodeStates[id] = { status: 'skipped' };
      });
      Object.keys(state.edgeStates).forEach(id => {
        if (state.edgeStates[id] === 'flowing') state.edgeStates[id] = 'skipped';
      });
      if (!state.dockHidden) { state.dockStreaming = false; showResultDockFailure(run); }
    }
    setRunningUi();
    renderRunHud();
    renderNodes();
    renderEdges();
    renderCanvasHud();
    if (state.activeTab === 'trace') { dom.panelBody.scrollTop = 0; renderTracePanel(); }
    else if (state.activeTab === 'inspector') refreshInspectorPreserveScroll();
    updateTraceBadge();
    toast('已停止运行', 'warn', 2200);
  }

  function resetRunDisplay() {
    clearReplayTimer();
    state.runToken++;
    state.isRunning = false;
    state.liveRun = null;
    state.replay = null;
    state.activeRunId = null;
    state.runHistory = [];
    state.nodeStates = {};
    state.edgeStates = {};
    state.dockHidden = false;
    state.dockCollapsed = false;
    state.dockStreaming = false;
    state.dockRunId = null;
    state.dockRawText = '';
    if (dom.resultDock) {
      dom.resultDock.className = 'result-dock hidden';
      dom.resultDock.innerHTML = '';
      dom.resultDock.removeAttribute('data-run-id');
    }
    if (dom.replayBanner) { dom.replayBanner.classList.add('hidden'); dom.replayBanner.innerHTML = ''; }
    if (dom.runHud) { dom.runHud.classList.add('hidden'); dom.runHud.innerHTML = ''; }
    if (dom.edgeMenu) dom.edgeMenu.classList.add('hidden');
    setRunningUi();
    updateTraceBadge();
  }

  /* ---- replay & run history ---- */
  function buildRunStates(run, upto) {
    const ns = {};
    const es = {};
    const active = new Set();
    const limit = Math.min(upto, run.steps.length - 1);
    for (let i = 0; i <= limit; i++) {
      const s = run.steps[i];
      const id = s.nodeId;
      const outEdges = run.edges.filter(e => e.source === id);
      const inEdges = run.edges.filter(e => e.target === id);
      if (s.status === 'success') {
        ns[id] = { status: 'success', duration: s.duration, tokens: s.tokens || 0 };
        if (s.nodeType === 'condition') {
          const mp = (s.output && s.output.matchedPort) || 'else';
          ns[id].matchedPort = mp;
          outEdges.forEach(e => {
            if (e.sourcePort === mp) { active.add(e.id); es[e.id] = 'active'; }
            else { es[e.id] = 'skipped'; }
          });
        } else {
          outEdges.forEach(e => { active.add(e.id); es[e.id] = 'active'; });
        }
        inEdges.forEach(e => { if (active.has(e.id)) es[e.id] = 'done'; });
      } else if (s.status === 'error') {
        ns[id] = { status: 'error', duration: s.duration, tokens: 0 };
        inEdges.forEach(e => { if (active.has(e.id)) es[e.id] = 'error'; });
        outEdges.forEach(e => { es[e.id] = 'error'; });
      } else if (s.status === 'skipped') {
        ns[id] = { status: 'skipped' };
        outEdges.forEach(e => { if (!es[e.id]) es[e.id] = 'skipped'; });
      }
    }
    return { ns, es };
  }

  function applyRunFinalVisuals(run) {
    const states = buildRunStates(run, run.steps.length - 1);
    state.nodeStates = states.ns;
    state.edgeStates = states.es;
  }

  function restoreDockForRun(run) {
    if (!run) return;
    state.dockCollapsed = false;
    state.dockHidden = false;
    if (run.status === 'running') {
      if (state.liveRun && state.liveRun.id === run.id) { renderRunHud(); return; }
    }
    if (run.status === 'failed' || run.status === 'cancelled') {
      showResultDockFailure(run, { force: true });
      return;
    }
    if (!showResultDockFinal(run, { force: true, replay: false })) {
      if (dom.resultDock) { dom.resultDock.classList.add('hidden'); dom.resultDock.classList.remove('replay-mode'); }
    }
  }

  function selectHistoryRun(runId) {
    const run = getRunById(runId);
    if (!run) return;
    if (state.isRunning) {
      toast('工作流运行中，暂不可切换历史记录', 'warn');
      return;
    }
    clearReplayTimer();
    state.replay = null;
    if (dom.replayBanner) dom.replayBanner.classList.add('hidden');
    state.activeRunId = run.id;
    applyRunFinalVisuals(run);
    restoreDockForRun(run);
    renderNodes();
    renderEdges();
    renderCanvasHud();
    renderPanel();
    updateTraceBadge();
    toast(`已载入运行记录 · ${fmtTime(run.timestamp)}`, 'info', 1700);
  }

  function renderReplayBanner(run) {
    if (!dom.replayBanner) return;
    if (!state.replay || !run) {
      dom.replayBanner.classList.add('hidden');
      dom.replayBanner.innerHTML = '';
      return;
    }
    const idx = state.replay.index;
    const n = run.steps.length;
    const step = run.steps[idx];
    dom.replayBanner.innerHTML = `<span class="rb-dot"></span>
      <strong>单步回放</strong>
      <span class="rb-step">第 ${idx + 1} / ${n} 步 · ${esc(step ? step.nodeTitle : '')}</span>
      <button type="button" data-replay="prev" ${idx <= 0 ? 'disabled' : ''} title="上一步"><svg><use href="#ico-chev-left"></use></svg></button>
      <button type="button" data-replay="next" ${idx >= n - 1 ? 'disabled' : ''} title="下一步"><svg><use href="#ico-chev-right"></use></svg></button>
      <button type="button" data-replay="autoplay" title="自动播放回放"><svg><use href="#ico-play"></use></svg>${state.replay.autoplay ? '暂停' : '自动'}</button>
      <button type="button" class="rb-exit" data-replay="exit"><svg><use href="#ico-x"></use></svg>退出</button>`;
    dom.replayBanner.classList.remove('hidden');
  }

  function applyReplayVisuals(run, index) {
    const states = buildRunStates(run, index);
    state.nodeStates = states.ns;
    state.edgeStates = states.es;
    const endIdx = run.steps.findIndex(s => s.nodeType === 'end' && s.status === 'success');
    if (endIdx >= 0 && index >= endIdx) {
      state.dockHidden = false;
      showResultDockFinal(run, { force: true, replay: true });
    } else if (dom.resultDock) {
      dom.resultDock.classList.add('hidden');
      dom.resultDock.classList.remove('replay-mode');
    }
  }

  function syncReplayView(run, switchTab) {
    if (switchTab) state.activeTab = 'inspector';
    renderNodes();
    renderEdges();
    syncEdgeMenu();
    renderCanvasHud();
    renderPanel();
    updateTraceBadge();
    if (state.activeTab === 'inspector') scrollInspectorToRunData();
  }

  function enterReplay(runId, index, opts) {
    const o = opts || {};
    if (state.isRunning) { toast('工作流正在运行中，请等待完成后再回放', 'warn'); return; }
    const run = getRunById(runId || state.activeRunId);
    if (!run || !run.steps.length) return;
    clearReplayTimer();
    state.activeRunId = run.id;
    const i = E.clamp(index == null ? 0 : index, 0, run.steps.length - 1);
    state.replay = { runId: run.id, index: i, autoplay: false };
    const step = run.steps[i];
    if (step && getNode(step.nodeId)) state.selection = { type: 'node', id: step.nodeId };
    applyReplayVisuals(run, i);
    renderReplayBanner(run);
    syncReplayView(run, o.switchTab !== false);
  }

  function gotoReplayIndex(index) {
    if (!state.replay) return;
    const run = getRunById(state.replay.runId);
    if (!run) return;
    const i = E.clamp(index, 0, run.steps.length - 1);
    state.replay.index = i;
    const step = run.steps[i];
    if (step && getNode(step.nodeId)) state.selection = { type: 'node', id: step.nodeId };
    applyReplayVisuals(run, i);
    renderReplayBanner(run);
    syncReplayView(run, false);
  }

  function stepReplay(delta) {
    if (!state.replay) return;
    const run = getRunById(state.replay.runId);
    if (!run) return;
    if (state.replay.autoplay) { state.replay.autoplay = false; clearReplayTimer(); }
    gotoReplayIndex(state.replay.index + delta);
  }

  function scheduleReplayTick() {
    clearReplayTimer();
    if (!state.replay || !state.replay.autoplay) return;
    state.replayTimer = setTimeout(() => {
      state.replayTimer = null;
      if (!state.replay || !state.replay.autoplay) return;
      const run = getRunById(state.replay.runId);
      if (!run) return;
      if (state.replay.index >= run.steps.length - 1) {
        state.replay.autoplay = false;
        renderReplayBanner(run);
        if (state.activeTab === 'trace') renderTracePanel();
        return;
      }
      gotoReplayIndex(state.replay.index + 1);
      scheduleReplayTick();
    }, 1050);
  }

  function toggleReplayAutoplay() {
    if (!state.replay) return;
    const run = getRunById(state.replay.runId);
    if (!run) return;
    state.replay.autoplay = !state.replay.autoplay;
    renderReplayBanner(run);
    if (state.replay.autoplay) {
      if (state.replay.index >= run.steps.length - 1) {
        state.replay.index = 0;
        gotoReplayIndex(0);
      }
      scheduleReplayTick();
    } else {
      clearReplayTimer();
    }
    if (state.activeTab === 'trace') renderTracePanel();
  }

  function exitReplay() {
    if (!state.replay) { if (dom.replayBanner) dom.replayBanner.classList.add('hidden'); return; }
    clearReplayTimer();
    state.replay = null;
    if (dom.replayBanner) { dom.replayBanner.classList.add('hidden'); dom.replayBanner.innerHTML = ''; }
    const run = getActiveRun();
    if (run) {
      applyRunFinalVisuals(run);
      restoreDockForRun(run);
    }
    renderNodes();
    renderEdges();
    syncEdgeMenu();
    renderCanvasHud();
    renderPanel();
    updateTraceBadge();
    toast('已退出单步回放，恢复最终执行状态', 'info', 1800);
  }

  function handleTraceStep(index) {
    const run = getActiveRun();
    if (!run) return;
    const i = Number(index);
    if (!Number.isFinite(i) || i < 0 || i >= run.steps.length) return;
    if (state.isRunning) {
      const step = run.steps[i];
      if (step && getNode(step.nodeId)) {
        state.selection = { type: 'node', id: step.nodeId };
        renderNodes();
        renderEdges();
      }
      return;
    }
    if (run.status === 'running') return;
    enterReplay(run.id, i, { switchTab: true });
  }

  function copyNodeIO(nodeId, kind) {
    const run = getActiveRun();
    const step = run ? run.steps.find(s => s.nodeId === nodeId) : null;
    if (!step || step[kind] === undefined || step[kind] === null) { toast('暂无运行数据可复制', 'warn'); return; }
    const text = JSON.stringify(step[kind], null, 2);
    copyText(text).then(ok => toast(ok ? `已复制 ${kind === 'input' ? 'Input' : 'Output'} JSON` : '复制失败，请手动选择文本复制', ok ? 'success' : 'error', 1800));
  }

  /* ------------------------------------------------------------------------
     Modals: KB / Export / Import / Help
     ------------------------------------------------------------------------ */
  function closeModal() {
    state.modal = null;
    if (dom.modalRoot) dom.modalRoot.innerHTML = '';
    if (state.activeTab === 'inspector') refreshInspectorPreserveScroll();
    renderCanvasHud();
    renderNodes();
  }

  function modalShell(inner, cls) {
    return `<div class="modal-backdrop"><div class="modal ${cls || ''}" role="dialog" aria-modal="true">${inner}</div></div>`;
  }

  function openKbModal() {
    if (state.isRunning) { toast('工作流运行中，暂不可编辑知识库', 'warn'); return; }
    if (!state.kbState) state.kbState = { query: '', selectedId: null };
    const docs = state.workflow.knowledgeBase;
    if (!state.kbState.selectedId || !docs.some(d => d.id === state.kbState.selectedId)) state.kbState.selectedId = docs[0] ? docs[0].id : null;
    state.modal = { type: 'kb' };
    renderModal();
  }

  function openRunModal() {
    if (state.isRunning) { toast('工作流正在运行中，请等待完成或点击停止运行', 'warn'); return; }
    const vr = E.validateWorkflow(state.workflow);
    if (!vr.ok) { toast('无法试运行：' + vr.errors[0], 'error', 3400); return; }
    const startNode = state.workflow.nodes.find(n => n.type === 'start');
    const vars = {};
    const variables = (startNode && startNode.config && Array.isArray(startNode.config.variables)) ? startNode.config.variables : [];
    if (variables.length) {
      variables.forEach(v => { if (v && v.name) vars[v.name] = v.default || ''; });
    } else {
      vars.query = '';
    }
    const sample = E.SAMPLES[0];
    const modal = { type: 'run', sampleId: sample ? sample.id : null, vars, speed: state.runSpeed || 1 };
    if (sample) applySampleToRunModal(modal, sample);
    state.modal = modal;
    renderModal();
  }

  function applySampleToRunModal(modal, sample) {
    if (!modal || !sample) return;
    if (modal.vars.query !== undefined || true) modal.vars.query = sample.query || '';
    const sv = sample.vars || {};
    Object.keys(sv).forEach(k => {
      if (k !== 'query' && modal.vars[k] !== undefined) modal.vars[k] = sv[k];
    });
    modal.sampleId = sample.id;
  }

  function renderModal() {
    if (!dom.modalRoot) return;
    if (!state.modal) { dom.modalRoot.innerHTML = ''; return; }
    const modal = state.modal;
    if (modal.type === 'run') {
      const startNode = state.workflow.nodes.find(n => n.type === 'start');
      let variables = (startNode && startNode.config && Array.isArray(startNode.config.variables)) ? startNode.config.variables.filter(v => v && v.name) : [];
      if (!variables.length) variables = [{ name: 'query', label: '用户提问' }];
      if (!modal.vars) modal.vars = {};
      const sampleCards = E.SAMPLES.map(s => `<button type="button" class="sample-card${modal.sampleId === s.id ? ' selected' : ''}" data-action="run-sample" data-sample="${esc(s.id)}" style="--sc:${s.color};--sc-soft:${s.soft};--sc-border:${s.border}">
          <span class="sc-icon"><svg><use href="#${s.icon}"></use></svg></span>
          <span class="sc-content">
            <span class="sc-top"><span class="sc-title">${esc(s.title)}</span><span class="sc-tag">${esc(s.tag)}</span></span>
            <span class="sc-desc">${esc(s.desc)}</span>
          </span>
          <span class="sc-check"><svg><use href="#ico-check"></use></svg></span>
        </button>`).join('');
      const fields = variables.map(v => {
        const val = modal.vars[v.name] != null ? modal.vars[v.name] : '';
        if (v.name === 'query') {
          return `<div class="field full">
            <div class="field-label"><span>${esc(v.label || '用户提问')}</span><span class="fl-hint">query · 将注入 {{start.query}}</span></div>
            <textarea class="textarea run-question" id="runVar-query" data-run-var="query" placeholder="输入想让工作流处理的问题...">${esc(val)}</textarea>
          </div>`;
        }
        return `<div class="field">
          <div class="field-label"><span>${esc(v.label || v.name)}</span><span class="fl-hint">${esc(v.name)}</span></div>
          <input class="input" id="runVar-${esc(v.name)}" data-run-var="${esc(v.name)}" value="${esc(val)}" placeholder="输入 ${esc(v.name)}">
        </div>`;
      }).join('');
      const topo = E.topologicalOrder(state.workflow.nodes, state.workflow.edges);
      const preview = topo.order.map(n => {
        const meta = E.NODE_TYPES[n.type] || E.NODE_TYPES.llm;
        return `<span class="rp-node"><svg><use href="#${meta.icon}"></use></svg>${esc(n.name)}</span>`;
      }).join('<span class="rp-arrow">→</span>');
      dom.modalRoot.innerHTML = modalShell(`
        <div class="modal-head">
          <div class="modal-head-icon"><svg><use href="#ico-play"></use></svg></div>
          <div class="modal-head-titles"><h3 class="modal-title">试运行工作流</h3><p class="modal-sub">本地引擎将按 DAG 拓扑顺序逐节点求值：节点亮起状态光晕、连线脉冲流光、LLM 与 End 流式吐字，并把完整 Trace 写入右侧执行追踪。</p></div>
          <button type="button" class="modal-close" data-action="close-modal" aria-label="关闭"><svg><use href="#ico-x"></use></svg></button>
        </div>
        <div class="modal-body">
          <div class="modal-section-label"><svg><use href="#ico-spark"></use></svg>快速示例<span class="msl-hint">点击卡片自动填充下方输入变量</span></div>
          <div class="run-samples">${sampleCards}</div>
          <div class="modal-section-label"><svg><use href="#ico-edit"></use></svg>输入变量<span class="msl-hint">来自 Start 节点配置 · ${variables.length} 个变量</span></div>
          <div class="run-form-grid">${fields}</div>
          <div class="run-preview-line"><strong><svg style="width:11px;height:11px;vertical-align:-2px;margin-right:3px;color:#5eead4"><use href="#ico-route"></use></svg>执行路径预览</strong>${preview || '<span>暂无节点</span>'}</div>
        </div>
        <div class="modal-foot">
          <div class="mf-left">
            <label class="speed-wrap">播放速度
              <select id="runSpeed" class="select speed-select">
                <option value="0.4" ${Number(modal.speed) === 0.4 ? 'selected' : ''}>0.4× 极速</option>
                <option value="1" ${!modal.speed || Number(modal.speed) === 1 ? 'selected' : ''}>1× 标准</option>
                <option value="1.6" ${Number(modal.speed) === 1.6 ? 'selected' : ''}>1.6× 慢放</option>
              </select>
            </label>
            <span class="mf-kbd">预计 2–5 秒 · 本地求值零外部请求</span>
          </div>
          <div class="mf-right">
            <button type="button" class="btn" data-action="close-modal">取消</button>
            <button id="runStartBtn" type="button" class="btn btn-primary" data-action="run-start"><svg><use href="#ico-play"></use></svg>开始试运行</button>
          </div>
        </div>`, 'modal-run');
      const speedSel = document.getElementById('runSpeed');
      if (speedSel) modal.speed = Number(speedSel.value) || 1;
      return;
    }
    if (modal.type === 'kb') {
      const docs = state.workflow.knowledgeBase;
      dom.modalRoot.innerHTML = modalShell(`
        <div class="modal-head">
          <div class="modal-head-icon"><svg><use href="#ico-book"></use></svg></div>
          <div class="modal-head-titles"><h3 class="modal-title">本地知识库</h3><p class="modal-sub">RAG 节点实时基于这些文档执行中文分词 + TF-IDF 相似度检索；可查看、新增与编辑文档段落。</p></div>
          <button type="button" class="modal-close" data-action="close-modal" aria-label="关闭"><svg><use href="#ico-x"></use></svg></button>
        </div>
        <div class="modal-body"><div class="kb-layout">
          <div class="kb-side">
            <div class="kb-side-top">
              <div class="kb-search-wrap"><svg><use href="#ico-search"></use></svg><input id="kbSearch" class="input" placeholder="搜索标题 / 分类 / 正文..." value="${esc(state.kbState.query || '')}"></div>
              <div class="kb-side-meta"><span id="kbListMeta">共 ${docs.length} 篇文档</span><button type="button" class="kb-add-btn" data-action="kb-add-doc"><svg><use href="#ico-plus"></use></svg>新增文档</button></div>
            </div>
            <div id="kbList" class="kb-list"></div>
          </div>
          <div id="kbEditor" class="kb-editor"></div>
        </div></div>`, 'modal-kb');
      renderKbList();
      renderKbEditor();
      return;
    }
    if (modal.type === 'export') {
      const payload = buildExportPayload(modal.includeKb !== false);
      modal.payload = JSON.stringify(payload, null, 2);
      dom.modalRoot.innerHTML = modalShell(`
        <div class="modal-head">
          <div class="modal-head-icon"><svg><use href="#ico-download"></use></svg></div>
          <div class="modal-head-titles"><h3 class="modal-title">导出工作流 JSON</h3><p class="modal-sub">导出当前画布的全部节点、连线与配置，可再次导入还原，也可作为版本备份。</p></div>
          <button type="button" class="modal-close" data-action="close-modal" aria-label="关闭"><svg><use href="#ico-x"></use></svg></button>
        </div>
        <div class="modal-body">
          <div class="export-meta">
            <label><input type="checkbox" id="exportIncludeKb" ${modal.includeKb !== false ? 'checked' : ''}>包含知识库文档（${state.workflow.knowledgeBase.length} 篇）</label>
            <span class="em-pill">FORMAT · AgentFlow JSON v1.0</span>
            <span class="em-pill">${state.workflow.nodes.length} NODES · ${state.workflow.edges.length} EDGES</span>
          </div>
          <textarea id="exportText" class="textarea json-area" readonly spellcheck="false">${esc(modal.payload)}</textarea>
        </div>
        <div class="modal-foot">
          <div class="mf-left"><span class="mf-kbd">JSON 可复制到剪贴板或下载为 .json 文件</span></div>
          <div class="mf-right">
            <button type="button" class="btn" data-action="close-modal">关闭</button>
            <button type="button" class="btn btn-accent" data-action="export-copy"><svg><use href="#ico-copy"></use></svg>复制 JSON</button>
            <button type="button" class="btn btn-primary" data-action="export-download"><svg><use href="#ico-download"></use></svg>下载 .json</button>
          </div>
        </div>`, 'modal-json');
      return;
    }
    if (modal.type === 'import') {
      dom.modalRoot.innerHTML = modalShell(`
        <div class="modal-head">
          <div class="modal-head-icon"><svg><use href="#ico-upload"></use></svg></div>
          <div class="modal-head-titles"><h3 class="modal-title">导入工作流 JSON</h3><p class="modal-sub">粘贴或选择 AgentFlow Studio 导出的 JSON；导入前会校验节点、连线与 DAG 无环约束。</p></div>
          <button type="button" class="modal-close" data-action="close-modal" aria-label="关闭"><svg><use href="#ico-x"></use></svg></button>
        </div>
        <div class="modal-body">
          <div class="import-drop">
            <span>支持直接粘贴 JSON 文本，或从本地选择 .json 文件读取</span>
            <label><svg><use href="#ico-upload"></use></svg>选择 .json 文件<input type="file" id="importFile" accept=".json,application/json"></label>
          </div>
          <textarea id="importText" class="textarea json-area" spellcheck="false" placeholder='粘贴工作流 JSON，例如：\n{\n  "app": "AgentFlow Studio",\n  "version": "1.0",\n  "workflow": { "name": "...", "nodes": [...], "edges": [...] }\n}'>${esc(modal.text || '')}</textarea>
          <div id="importError" class="import-error"></div>
        </div>
        <div class="modal-foot">
          <div class="mf-left"><span class="mf-kbd">导入会替换当前画布，可使用 Ctrl+Z 撤销恢复</span></div>
          <div class="mf-right">
            <button type="button" class="btn" data-action="close-modal">取消</button>
            <button type="button" class="btn btn-primary" data-action="do-import"><svg><use href="#ico-check"></use></svg>校验并导入</button>
          </div>
        </div>`, 'modal-json');
      return;
    }
    if (modal.type === 'help') {
      dom.modalRoot.innerHTML = modalShell(`
        <div class="modal-head">
          <div class="modal-head-icon"><svg><use href="#ico-help"></use></svg></div>
          <div class="modal-head-titles"><h3 class="modal-title">快捷键与使用指南</h3><p class="modal-sub">AgentFlow Studio 完全运行在浏览器本地，所有推理、检索与工具调用均为零外部依赖的真实求值。</p></div>
          <button type="button" class="modal-close" data-action="close-modal" aria-label="关闭"><svg><use href="#ico-x"></use></svg></button>
        </div>
        <div class="modal-body">
          <div class="help-grid">
            <div class="help-card">
              <h4><svg><use href="#ico-route"></use></svg>画布导航</h4>
              <div class="help-row"><span>以光标为中心缩放</span><kbd>滚轮</kbd></div>
              <div class="help-row"><span>拖拽平移视野</span><kbd>Space + 拖拽</kbd></div>
              <div class="help-row"><span>拖拽平移视野</span><kbd>中键拖拽</kbd></div>
              <div class="help-row"><span>适应画布 / 重置 100%</span><kbd>缩放条按钮</kbd></div>
            </div>
            <div class="help-card">
              <h4><svg><use href="#ico-edit"></use></svg>编排编辑</h4>
              <div class="help-row"><span>添加节点</span><kbd>点击 / 拖入左栏图标</kbd></div>
              <div class="help-row"><span>重命名节点</span><kbd>双击节点 / 检查器</kbd></div>
              <div class="help-row"><span>删除节点或连线</span><kbd>Delete</kbd></div>
              <div class="help-row"><span>删除连线</span><kbd>点击连线 → 删除</kbd></div>
            </div>
            <div class="help-card">
              <h4><svg><use href="#ico-undo"></use></svg>撤销与重做</h4>
              <div class="help-row"><span>撤销上一步</span><kbd>Ctrl + Z</kbd></div>
              <div class="help-row"><span>重做</span><kbd>Ctrl + Shift + Z</kbd></div>
              <div class="help-row"><span>重做（备用）</span><kbd>Ctrl + Y</kbd></div>
              <div class="help-row"><span>取消选择 / 关闭弹窗</span><kbd>Esc</kbd></div>
            </div>
            <div class="help-card">
              <h4><svg><use href="#ico-llm"></use></svg>模板变量</h4>
              <div class="help-row"><span>引用上游输出</span><kbd>{{node.field}}</kbd></div>
              <div class="help-row"><span>Start 输入</span><kbd>{{start.query}}</kbd></div>
              <div class="help-row"><span>RAG 检索上下文</span><kbd>{{rag.context}}</kbd></div>
              <div class="help-row"><span>聚合器输出</span><kbd>{{merge.output}}</kbd></div>
            </div>
          </div>
          <div class="help-note"><strong>环路保护：</strong>从任意输出端口拖出连线连接下游输入端口时，系统会实时执行有向图可达性检测；若新连线会形成循环依赖，目标端口标红并阻止连接。点击「自动布局」可按 DAG 最长路径分层整理画布。</div>
        </div>
        <div class="modal-foot"><div class="mf-left"><span class="mf-kbd">AgentFlow Studio · Local Engine v1.0</span></div><div class="mf-right"><button type="button" class="btn btn-primary" data-action="close-modal">开始编排</button></div></div>`, 'modal-help');
    }
  }

  function renderKbList() {
    const listEl = document.getElementById('kbList');
    if (!listEl) return;
    const docs = state.workflow.knowledgeBase;
    const q = (state.kbState.query || '').trim().toLowerCase();
    const filtered = docs.filter(d => !q || (`${d.title} ${d.category} ${d.content}`).toLowerCase().includes(q));
    const meta = document.getElementById('kbListMeta');
    if (meta) meta.textContent = q ? `匹配 ${filtered.length} / ${docs.length} 篇` : `共 ${docs.length} 篇文档`;
    if (!filtered.length) {
      listEl.innerHTML = `<div class="ki-empty">没有匹配「${esc(state.kbState.query)}」的文档<br>试试其他关键词或新增一篇</div>`;
      return;
    }
    listEl.innerHTML = filtered.map(d => `<button type="button" class="kb-item ${d.id === state.kbState.selectedId ? 'active' : ''}" data-action="kb-select" data-id="${esc(d.id)}">
      <div class="ki-title">${esc(d.title)}</div>
      <div class="ki-meta"><span class="ki-cat">${esc(d.category || '未分类')}</span><span>${(d.content || '').length} 字</span><span>${esc(d.id)}</span></div>
    </button>`).join('');
  }

  function renderKbEditor() {
    const editor = document.getElementById('kbEditor');
    if (!editor) return;
    const docs = state.workflow.knowledgeBase;
    const doc = docs.find(d => d.id === state.kbState.selectedId);
    if (!doc) {
      editor.innerHTML = `<div class="kb-empty-editor"><svg><use href="#ico-book"></use></svg><span>还没有选中的文档</span><button type="button" class="kb-add-btn" data-action="kb-add-doc"><svg><use href="#ico-plus"></use></svg>新增第一篇文档</button></div>`;
      return;
    }
    editor.innerHTML = `
      <div class="kb-editor-head"><h4><svg><use href="#ico-edit"></use></svg>文档编辑</h4><span class="kb-status"><i></i>已实时保存至本地库</span></div>
      <div class="field"><div class="field-label"><span>文档标题</span><span class="fl-hint">${esc(doc.id)}</span></div><input class="input" id="kbTitle" data-kb-field="title" value="${esc(doc.title)}" placeholder="文档标题"></div>
      <div class="field"><div class="field-label"><span>分类</span></div><input class="input" id="kbCategory" data-kb-field="category" value="${esc(doc.category || '')}" placeholder="如：财务制度 / 产品手册 / 技术 FAQ"></div>
      <div class="field kb-content-field"><div class="field-label"><span>正文内容</span><span class="fl-hint">RAG 检索与片段摘录来源</span></div><textarea class="textarea kb-content-area" id="kbContent" data-kb-field="content" placeholder="输入文档正文段落...">${esc(doc.content || '')}</textarea></div>
      <div class="kb-editor-foot">
        <span class="kb-chars" id="kbChars">${(doc.content || '').length} 字 · 约 ${E.estimateTokens(doc.content || '')} tokens</span>
        <div style="display:flex;gap:6px"><button type="button" class="btn btn-sm btn-danger" data-action="kb-delete-doc"><svg><use href="#ico-trash"></use></svg>删除文档</button><button type="button" class="btn btn-sm btn-primary" data-action="close-modal">完成</button></div>
      </div>`;
  }

  function openExportModal() {
    if (state.isRunning) { toast('工作流运行中，暂不可导出', 'warn'); return; }
    state.modal = { type: 'export', includeKb: true };
    renderModal();
  }

  function openImportModal() {
    if (state.isRunning) { toast('工作流运行中，暂不可导入', 'warn'); return; }
    state.modal = { type: 'import', text: '' };
    renderModal();
  }

  function openHelpModal() {
    if (state.isRunning) { toast('工作流运行中，请稍后查看帮助', 'warn'); return; }
    state.modal = { type: 'help' };
    renderModal();
  }

  function buildExportPayload(includeKb) {
    const wf = {
      name: state.workflow.name,
      nodes: E.deepClone(state.workflow.nodes),
      edges: E.deepClone(state.workflow.edges)
    };
    if (includeKb) wf.knowledgeBase = E.deepClone(state.workflow.knowledgeBase);
    return { app: 'AgentFlow Studio', version: '1.0', exportedAt: new Date().toISOString(), workflow: wf };
  }

  function showImportError(errors) {
    const box = document.getElementById('importError');
    if (!box) return;
    box.innerHTML = `<strong>导入失败</strong><br>${errors.map(e => '• ' + esc(e)).join('<br>')}`;
    box.classList.add('show');
  }

  function hideImportError() {
    const box = document.getElementById('importError');
    if (box) box.classList.remove('show');
  }

  function loadImportFile(file) {
    if (!file || !state.modal || state.modal.type !== 'import') return;
    const reader = new FileReader();
    reader.onload = () => {
      state.modal.text = String(reader.result || '');
      const ta = document.getElementById('importText');
      if (ta) ta.value = state.modal.text;
      hideImportError();
      toast('已读取文件：' + file.name, 'info', 1800);
    };
    reader.onerror = () => toast('文件读取失败', 'error');
    reader.readAsText(file, 'utf-8');
  }

  function normalizeImportedNode(n) {
    const defaults = E.defaultConfigFor(n.type) || {};
    const cfg = Object.assign({}, E.deepClone(defaults), E.deepClone(n.config || {}));
    if (n.type === 'start' && !Array.isArray(cfg.variables)) cfg.variables = E.deepClone(defaults.variables);
    if (n.type === 'condition') {
      if (!Array.isArray(cfg.branches)) cfg.branches = E.deepClone(defaults.branches);
      const ids = new Set();
      cfg.branches.forEach((b, i) => {
        if (!b.id || ids.has(b.id)) b.id = 'b' + (i + 1) + '_' + Math.random().toString(36).slice(2, 6);
        ids.add(b.id);
        if (!Array.isArray(b.rules) || !b.rules.length) b.rules = [{ field: '{{start.query}}', operator: 'contains', value: '' }];
      });
    }
    return {
      id: n.id, type: n.type,
      name: n.name || (E.NODE_TYPES[n.type] ? E.NODE_TYPES[n.type].name : '未命名节点'),
      position: { x: Number(n.position.x) || 0, y: Number(n.position.y) || 0 },
      config: cfg
    };
  }

  function validateEdgePorts(nodes, edges) {
    const errs = [];
    const map = new Map(nodes.map(n => [n.id, n]));
    edges.forEach(e => {
      const src = map.get(e.source);
      if (!src) return;
      if (src.type === 'end') errs.push(`连线 ${e.id}：End 节点没有输出端口`);
      else if (src.type === 'condition') {
        const valid = ['else', ...((src.config.branches || []).map(b => 'branch_' + b.id))];
        if (!valid.includes(e.sourcePort)) errs.push(`连线 ${e.id}：分支端口 ${e.sourcePort} 不存在`);
      } else if (e.sourcePort !== 'out') errs.push(`连线 ${e.id}：节点 ${e.source} 只有 out 输出端口`);
      const tgt = map.get(e.target);
      if (tgt && tgt.type === 'start') errs.push(`连线 ${e.id}：Start 节点没有输入端口`);
    });
    return errs;
  }

  function doImport() {
    const ta = document.getElementById('importText');
    const text = ta ? ta.value : ((state.modal && state.modal.text) || '');
    if (!text || !text.trim()) { showImportError(['请先粘贴工作流 JSON，或选择 .json 文件']); return; }
    let data;
    try { data = JSON.parse(text); }
    catch (err) { showImportError(['JSON 解析失败：' + err.message]); return; }
    const validation = E.validateWorkflow(data);
    if (!validation.ok) { showImportError(validation.errors); return; }
    const wf = data.workflow || data;
    const nodes = wf.nodes.map(normalizeImportedNode);
    const edges = wf.edges.map(e => ({ id: e.id, source: e.source, sourcePort: e.sourcePort || 'out', target: e.target, targetPort: 'in' }));
    const portErrors = validateEdgePorts(nodes, edges);
    if (portErrors.length) { showImportError(portErrors); return; }
    const includeDocs = Array.isArray(wf.knowledgeBase) && wf.knowledgeBase.length > 0;
    if (state.historyTimer) { clearTimeout(state.historyTimer); state.historyTimer = null; }
    state.workflow.name = wf.name ? String(wf.name) : '导入的工作流';
    state.workflow.nodes = nodes;
    state.workflow.edges = edges;
    if (includeDocs) {
      state.workflow.knowledgeBase = wf.knowledgeBase.map((d, i) => ({
        id: String(d.id || ('doc-imp-' + (i + 1))),
        title: String(d.title || '未命名文档'),
        category: String(d.category || '导入文档'),
        content: String(d.content || '')
      }));
      state.kbState = { query: '', selectedId: state.workflow.knowledgeBase[0] ? state.workflow.knowledgeBase[0].id : null };
    }
    state.selection = { type: null, id: null };
    state.nodeStates = {};
    state.edgeStates = {};
    if (typeof resetRunDisplay === 'function') resetRunDisplay();
    commitHistory();
    closeModal();
    renderAll();
    fitView(false);
    toast(`已导入工作流：${nodes.length} 个节点 · ${edges.length} 条连线`, 'success', 2400);
  }

  function exportDownload() {
    const includeKb = state.modal && state.modal.includeKb !== false;
    const payload = JSON.stringify(buildExportPayload(includeKb), null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'agentflow-studio-workflow.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast('已开始下载工作流 JSON', 'success', 1900);
  }

  function onModalInput(e) {
    const modal = state.modal;
    if (!modal) return;
    const target = e.target;
    if (modal.type === 'run') {
      const varName = target.dataset ? target.dataset.runVar : null;
      if (varName) {
        if (!modal.vars) modal.vars = {};
        modal.vars[varName] = target.value;
        if (varName === 'query' && modal.sampleId) {
          const sample = E.SAMPLES.find(s => s.id === modal.sampleId);
          if (!sample || sample.query !== target.value) {
            modal.sampleId = null;
            if (dom.modalRoot) dom.modalRoot.querySelectorAll('.sample-card.selected').forEach(el => el.classList.remove('selected'));
          }
        }
      }
      return;
    }
    if (modal.type === 'kb') {
      if (target.id === 'kbSearch') {
        state.kbState.query = target.value;
        renderKbList();
        return;
      }
      const field = target.dataset ? target.dataset.kbField : null;
      if (field) {
        const doc = state.workflow.knowledgeBase.find(d => d.id === state.kbState.selectedId);
        if (!doc) return;
        doc[field] = target.value;
        if (field === 'content') {
          const chars = document.getElementById('kbChars');
          if (chars) chars.textContent = `${target.value.length} 字 · 约 ${E.estimateTokens(target.value)} tokens`;
        }
        renderKbList();
      }
      return;
    }
    if (modal.type === 'import' && target.id === 'importText') {
      modal.text = target.value;
      hideImportError();
    }
  }

  function onModalChange(e) {
    const modal = state.modal;
    if (!modal) return;
    const target = e.target;
    if (modal.type === 'run' && target.id === 'runSpeed') {
      modal.speed = Number(target.value) || 1;
      state.runSpeed = modal.speed;
      return;
    }
    if (modal.type === 'export' && target.id === 'exportIncludeKb') {
      modal.includeKb = target.checked;
      const payload = buildExportPayload(modal.includeKb);
      modal.payload = JSON.stringify(payload, null, 2);
      const ta = document.getElementById('exportText');
      if (ta) ta.value = modal.payload;
      return;
    }
    if (modal.type === 'import' && target.id === 'importFile') {
      loadImportFile(target.files && target.files[0]);
    }
  }

  function onModalClick(e) {
    const modal = state.modal;
    if (!modal) return;
    if (e.target.classList && e.target.classList.contains('modal-backdrop')) { closeModal(); return; }
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'close-modal') { closeModal(); return; }
    if (modal.type === 'run') {
      if (action === 'run-sample') {
        const sample = E.SAMPLES.find(s => s.id === btn.dataset.sample);
        if (sample) {
          applySampleToRunModal(modal, sample);
          renderModal();
        }
        return;
      }
      if (action === 'run-start') {
        if (state.isRunning) return;
        const vr = E.validateWorkflow(state.workflow);
        if (!vr.ok) { toast('无法试运行：' + vr.errors[0], 'error', 3200); return; }
        const vars = { ...(modal.vars || {}) };
        const speed = Number(modal.speed) || state.runSpeed || 1;
        state.runSpeed = speed;
        closeModal();
        startRun(vars, speed);
        return;
      }
      return;
    }
    if (modal.type === 'kb') {
      if (action === 'kb-add-doc') {
        const docs = state.workflow.knowledgeBase;
        const id = uid('doc-', new Set(docs.map(d => d.id)));
        const doc = { id, title: '新知识文档', category: '自定义', content: '' };
        docs.unshift(doc);
        state.kbState.query = '';
        state.kbState.selectedId = id;
        const search = document.getElementById('kbSearch');
        if (search) search.value = '';
        renderKbList();
        renderKbEditor();
        renderNodes();
        renderRail();
        const titleEl = document.getElementById('kbTitle');
        if (titleEl) { titleEl.focus(); titleEl.select(); }
        toast('已新增文档，编辑后立即可被 RAG 检索', 'success', 2000);
        return;
      }
      if (action === 'kb-select') {
        state.kbState.selectedId = btn.dataset.id;
        renderKbList();
        renderKbEditor();
        return;
      }
      if (action === 'kb-delete-doc') {
        const docs = state.workflow.knowledgeBase;
        const idx = docs.findIndex(d => d.id === state.kbState.selectedId);
        if (idx < 0) return;
        const removed = docs.splice(idx, 1)[0];
        const next = docs[Math.min(idx, docs.length - 1)];
        state.kbState.selectedId = next ? next.id : null;
        renderKbList();
        renderKbEditor();
        renderNodes();
        renderRail();
        if (state.activeTab === 'inspector') refreshInspectorPreserveScroll();
        toast(`已删除文档《${removed.title}》`, 'info', 1800);
        return;
      }
      return;
    }
    if (modal.type === 'export') {
      if (action === 'export-copy') {
        const ta = document.getElementById('exportText');
        const text = ta ? ta.value : (modal.payload || '');
        copyText(text).then(ok => toast(ok ? '已复制工作流 JSON 到剪贴板' : '复制失败，请手动选择文本复制', ok ? 'success' : 'error', 1900));
        return;
      }
      if (action === 'export-download') { exportDownload(); return; }
      return;
    }
    if (modal.type === 'import') {
      if (action === 'do-import') { doImport(); return; }
    }
  }

  /* ------------------------------------------------------------------------
     Reset demo
     ------------------------------------------------------------------------ */
  function resetDemo() {
    if (state.isRunning) { toast('工作流运行中，暂不可重置', 'warn'); return; }
    if (state.historyTimer) { clearTimeout(state.historyTimer); state.historyTimer = null; }
    state.workflow = rawWorkflow();
    state.selection = { type: null, id: null };
    state.nodeStates = {};
    state.edgeStates = {};
    state.kbState = { query: '', selectedId: state.workflow.knowledgeBase[0].id };
    if (typeof resetRunDisplay === 'function') resetRunDisplay();
    commitHistory();
    renderAll();
    fitView(false);
    toast('已恢复开屏经典示范工作流', 'success', 2000);
  }

  /* ------------------------------------------------------------------------
     Pan & zoom interactions
     ------------------------------------------------------------------------ */
  function startPan(e) {
    e.preventDefault();
    state.isPanning = true;
    const start = { x: e.clientX, y: e.clientY, vx: state.targetView.x, vy: state.targetView.y };
    if (viewRaf) { cancelAnimationFrame(viewRaf); viewRaf = null; }
    state.view = { ...state.targetView };
    dom.viewport.classList.add('panning');
    const onMove = ev => {
      state.targetView.x = start.vx + (ev.clientX - start.x);
      state.targetView.y = start.vy + (ev.clientY - start.y);
      state.view.x = state.targetView.x;
      state.view.y = state.targetView.y;
      applyView();
    };
    const onUp = () => {
      state.isPanning = false;
      dom.viewport.classList.remove('panning');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  function bindEvents() {
    /* ---- topbar ---- */
    if (dom.btnUndo) dom.btnUndo.addEventListener('click', undo);
    if (dom.btnRedo) dom.btnRedo.addEventListener('click', redo);
    if (dom.btnLayout) dom.btnLayout.addEventListener('click', autoLayout);
    if (dom.btnImport) dom.btnImport.addEventListener('click', openImportModal);
    if (dom.btnExport) dom.btnExport.addEventListener('click', openExportModal);
    if (dom.btnHelp) dom.btnHelp.addEventListener('click', openHelpModal);
    if (dom.btnKb) dom.btnKb.addEventListener('click', openKbModal);
    if (dom.btnReset) dom.btnReset.addEventListener('click', resetDemo);
    if (dom.btnRun) dom.btnRun.addEventListener('click', () => {
      if (typeof openRunModal === 'function') openRunModal();
      else toast('本地执行引擎初始化中', 'info', 1600);
    });
    if (dom.btnStop) dom.btnStop.addEventListener('click', stopRun);
    if (dom.workflowName) {
      dom.workflowName.addEventListener('change', () => {
        if (state.isRunning) { dom.workflowName.value = state.workflow.name; toast('工作流运行中，暂不可修改名称', 'warn'); return; }
        state.workflow.name = dom.workflowName.value.trim() || '未命名工作流';
        dom.workflowName.value = state.workflow.name;
        scheduleHistory();
        if (state.activeTab === 'inspector' && !selectedNode()) renderInspector();
      });
      dom.workflowName.addEventListener('keydown', e => { if (e.key === 'Enter') dom.workflowName.blur(); });
    }

    /* ---- rail palette: click to add ---- */
    dom.railNodes.addEventListener('click', e => {
      const btn = e.target.closest('[data-add-type]');
      if (btn) addNode(btn.dataset.addType);
    });
    dom.railNodes.addEventListener('dragstart', e => {
      const btn = e.target.closest('[data-add-type]');
      if (!btn) return;
      e.dataTransfer.setData('text/plain', 'agentflow-node:' + btn.dataset.addType);
      e.dataTransfer.setData('application/x-agentflow-node', btn.dataset.addType);
      e.dataTransfer.effectAllowed = 'copy';
    });

    /* ---- canvas drop from palette ---- */
    dom.canvasWrap.addEventListener('dragover', e => {
      if (!e.dataTransfer) return;
      const types = Array.from(e.dataTransfer.types || []);
      if (types.includes('application/x-agentflow-node') || types.includes('text/plain')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        dom.canvasWrap.classList.add('drag-over');
      }
    });
    dom.canvasWrap.addEventListener('dragleave', e => {
      if (!dom.canvasWrap.contains(e.relatedTarget)) dom.canvasWrap.classList.remove('drag-over');
    });
    dom.canvasWrap.addEventListener('drop', e => {
      dom.canvasWrap.classList.remove('drag-over');
      let type = e.dataTransfer ? e.dataTransfer.getData('application/x-agentflow-node') : '';
      if (!type) {
        const txt = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
        if (txt && txt.startsWith('agentflow-node:')) type = txt.slice('agentflow-node:'.length);
      }
      if (!type || !E.NODE_TYPES[type]) return;
      e.preventDefault();
      const w = screenToWorld(e.clientX, e.clientY);
      addNode(type, { x: Math.round(w.x - NODE_W / 2), y: Math.round(w.y - 34) });
    });

    /* ---- wheel zoom ---- */
    dom.viewport.addEventListener('wheel', e => {
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const factor = Math.exp(-dy * 0.00135);
      zoomAt(e.clientX, e.clientY, factor);
    }, { passive: false });

    /* ---- background pan ---- */
    dom.viewport.addEventListener('pointerdown', e => {
      const onBg = e.target === dom.viewport;
      if (e.button === 1 || (e.button === 0 && (state.isPanKey || onBg))) {
        if (onBg) dom.viewport.focus({ preventScroll: true });
        startPan(e);
      }
    });
    dom.viewport.addEventListener('auxclick', e => { if (e.button === 1) e.preventDefault(); });
    dom.viewport.addEventListener('contextmenu', e => e.preventDefault());

    /* ---- node layer pointer / click events ---- */
    dom.nodeLayer.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const portEl = e.target.closest('.port');
      if (portEl) {
        e.stopPropagation();
        e.preventDefault();
        startConnection(e, portEl);
        return;
      }
      if (e.target.closest('.node-title-input')) return;
      const el = e.target.closest('.node');
      if (!el) return;
      e.stopPropagation();
      const nodeId = el.dataset.nodeId;
      if (!(state.selection.type === 'node' && state.selection.id === nodeId)) selectNode(nodeId);
      startNodeDrag(e, el);
    });
    dom.nodeLayer.addEventListener('dblclick', e => {
      if (e.target.closest('.port')) return;
      const el = e.target.closest('.node');
      if (!el) return;
      e.stopPropagation();
      startInlineRename(el.dataset.nodeId);
    });

    /* ---- edges ---- */
    dom.edgeLayer.addEventListener('click', e => {
      const hit = e.target.closest('.edge-hit');
      if (!hit) return;
      e.stopPropagation();
      selectEdge(hit.dataset.edgeId);
    });
    dom.edgeLayer.addEventListener('dblclick', e => {
      const hit = e.target.closest('.edge-hit');
      if (!hit) return;
      e.stopPropagation();
      deleteEdge(hit.dataset.edgeId);
    });
    dom.edgeMenu.addEventListener('click', e => {
      const btn = e.target.closest('[data-action="delete-edge"]');
      if (btn) deleteEdge(btn.dataset.edgeId);
    });

    dom.viewport.addEventListener('click', e => {
      if (e.target === dom.viewport && state.selection.type) clearSelection();
    });

    /* ---- keyboard ---- */
    window.addEventListener('keydown', e => {
      const target = e.target;
      const editable = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      if (state.modal) {
        if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
        return;
      }
      if (editable) return;
      if (e.code === 'Space') {
        if (!state.isPanKey) {
          state.isPanKey = true;
          dom.viewport.classList.add('space-pan');
        }
        e.preventDefault();
        return;
      }
      if (e.key === 'Escape') {
        if (state.connecting) return;
        if (state.replay) { exitReplay(); return; }
        if (state.selection.type) clearSelection();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (state.selection.type === 'edge') { e.preventDefault(); deleteEdge(state.selection.id); }
        else if (state.selection.type === 'node') { e.preventDefault(); deleteNode(state.selection.id); }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'z') {
          e.preventDefault();
          if (e.shiftKey) redo(); else undo();
        } else if (k === 'y') {
          e.preventDefault();
          redo();
        }
      }
    });
    window.addEventListener('keyup', e => {
      if (e.code === 'Space') {
        state.isPanKey = false;
        dom.viewport.classList.remove('space-pan');
      }
    });
    window.addEventListener('blur', () => {
      state.isPanKey = false;
      dom.viewport.classList.remove('space-pan');
    });

    /* ---- zoom controls ---- */
    dom.zoomControls.addEventListener('click', e => {
      const btn = e.target.closest('[data-zoom]');
      if (btn) {
        const action = btn.dataset.zoom;
        if (action === 'in') zoomTo(state.targetView.zoom * 1.18);
        else if (action === 'out') zoomTo(state.targetView.zoom / 1.18);
        else if (action === 'fit') fitView(false);
        return;
      }
      if (e.target.closest('.zoom-val')) zoomTo(1);
    });

    /* ---- panel tabs ---- */
    document.querySelectorAll('.panel-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        state.activeTab = btn.dataset.tab;
        renderPanel();
        if (typeof updateTraceBadge === 'function') updateTraceBadge();
      });
    });

    /* ---- inspector / panel events ---- */
    dom.panelBody.addEventListener('input', onPanelInput);
    dom.panelBody.addEventListener('change', onPanelChange);
    dom.panelBody.addEventListener('click', onPanelClick);
    dom.panelBody.addEventListener('focusin', e => {
      const t = e.target.closest ? e.target.closest('[data-template-field]') : null;
      if (t) state.lastTemplateField = t;
    });

    /* ---- modal events ---- */
    dom.modalRoot.addEventListener('click', onModalClick);
    dom.modalRoot.addEventListener('input', onModalInput);
    dom.modalRoot.addEventListener('change', onModalChange);

    /* ---- replay banner on canvas ---- */
    if (dom.replayBanner) {
      dom.replayBanner.addEventListener('click', e => {
        const btn = e.target.closest('[data-replay]');
        if (!btn) return;
        const act = btn.dataset.replay;
        if (act === 'prev') stepReplay(-1);
        else if (act === 'next') stepReplay(1);
        else if (act === 'autoplay') toggleReplayAutoplay();
        else if (act === 'exit') exitReplay();
      });
    }

    /* ---- result dock actions ---- */
    if (dom.resultDock) {
      dom.resultDock.addEventListener('click', e => {
        const btn = e.target.closest('[data-dock-action]');
        if (!btn) return;
        const act = btn.dataset.dockAction;
        if (act === 'copy') {
          copyText(state.dockRawText || '').then(ok => toast(ok ? '已复制最终回复' : '复制失败，请手动选择文本复制', ok ? 'success' : 'error', 1800));
        } else if (act === 'collapse') {
          state.dockCollapsed = !state.dockCollapsed;
          dom.resultDock.classList.toggle('collapsed', state.dockCollapsed);
          btn.title = state.dockCollapsed ? '展开' : '收起';
        } else if (act === 'close') {
          hideResultDock(true);
        }
      });
    }
  }

  /* ------------------------------------------------------------------------
     Init
     ------------------------------------------------------------------------ */
  function cacheDom() {
    dom.app = $('#app');
    dom.world = $('#world');
    dom.edgeLayer = $('#edgeLayer');
    dom.nodeLayer = $('#nodeLayer');
    dom.viewport = $('#canvasViewport');
    dom.canvasWrap = $('#canvasWrap');
    dom.grid = $('#grid');
    dom.canvasHud = $('#canvasHud');
    dom.zoomControls = $('#zoomControls');
    dom.edgeMenu = $('#edgeMenu');
    dom.resultDock = $('#resultDock');
    dom.replayBanner = $('#replayBanner');
    dom.runHud = $('#runHud');
    dom.emptyState = $('#emptyState');
    dom.panelBody = $('#panelBody');
    dom.railNodes = $('#railNodes');
    dom.workflowName = $('#workflowName');
    dom.toasts = $('#toasts');
    dom.modalRoot = $('#modalRoot');
    dom.btnUndo = $('#btnUndo');
    dom.btnRedo = $('#btnRedo');
    dom.btnLayout = $('#btnLayout');
    dom.btnImport = $('#btnImport');
    dom.btnExport = $('#btnExport');
    dom.btnHelp = $('#btnHelp');
    dom.btnKb = $('#btnKb');
    dom.btnReset = $('#btnReset');
    dom.btnRun = $('#btnRun');
    dom.btnStop = $('#btnStop');
    dom.traceBadge = $('#traceBadge');
  }

  function init() {
    cacheDom();
    state.kbState.selectedId = state.workflow.knowledgeBase[0] ? state.workflow.knowledgeBase[0].id : null;
    bindEvents();
    commitHistory();
    renderAll();
    fitView(true);
    window.AgentFlow = {
      engine: E,
      getState: () => state,
      getView: () => ({ ...state.view }),
      getTargetView: () => ({ ...state.targetView }),
      getNodeGeometry: nodeGeometry,
      fitView, zoomAt, zoomTo, selectNode, selectEdge, clearSelection,
      addNode, deleteNode, deleteEdge, autoLayout, undo, redo, renderAll,
      openKbModal, openExportModal, openImportModal, openHelpModal, closeModal,
      openRunModal, startRun, stopRun, getActiveRun, restoreDockForRun,
      selectHistoryRun, enterReplay, gotoReplayIndex, exitReplay, stepReplay,
      resetRunDisplay, setRunningUi,
      commitHistory
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();