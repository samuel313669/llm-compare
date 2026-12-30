/* ==========================================================================
   DataPipe Studio · application UI
   ========================================================================== */
(function () {
  'use strict';
  const C = window.DataPipeCore;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, s => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s]));
  const fmtInt = (n) => Number(n || 0).toLocaleString('en-US');
  const fmtMs = (n) => n < 1 ? `${Math.max(0.1, n).toFixed(1)} ms` : `${n.toFixed(1)} ms`;
  const FALLBACK_COLS = ['order_id', 'customer_name', 'region_code', 'city', 'category', 'amount', 'discount', 'status', 'order_date'];

  const ICONS = {
    source: '<path d="M4 6c0-1.5 3.6-2.7 8-2.7S20 4.5 20 6s-3.6 2.7-8 2.7S4 7.5 4 6Z"/><path d="M4 6v6c0 1.5 3.6 2.7 8 2.7s8-1.2 8-2.7V6"/><path d="M4 12v6c0 1.5 3.6 2.7 8 2.7s8-1.2 8-2.7v-6"/>',
    dedup: '<rect x="7" y="4" width="12" height="10" rx="2"/><path d="M5 8H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-1"/><path d="m10.5 9 1.7 1.7L15.5 7.4"/>',
    fill: '<path d="M5 4h14M5 20h14"/><path d="M8 4c0 3 3 3.4 3 6.5V15a1 1 0 0 0 1 1h.5"/><path d="M16 4c0 3-3 3.4-3 6.5"/><path d="M12.5 16v4M10.5 18h4"/>',
    clean: '<path d="m5 19 9.5-9.5"/><path d="m12.5 7.5 4 4"/><path d="M17.5 3.5v3M16 5h3M20 10.5v2.5M18.7 11.7h2.6M6 4.5v2.5M4.7 5.7h2.6"/><path d="M4 20h6"/>',
    filter: '<path d="M4 5h16l-6.2 7.1v5.2l-3.6 1.6v-6.8L4 5Z"/>',
    derive: '<path d="M5 6h6M8 6v12M5 18h6"/><path d="M14 8l6 8M20 8l-6 8"/>',
    join: '<circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/><path d="M12 7.6a5 5 0 0 0 0 8.8 5 5 0 0 0 0-8.8Z"/>',
    group: '<rect x="4" y="4" width="6" height="6" rx="1.4"/><rect x="14" y="4" width="6" height="6" rx="1.4"/><rect x="4" y="14" width="6" height="6" rx="1.4"/><path d="M14 14h6v6h-6zM14 17h6"/>',
    dq: '<path d="M12 3.5 19 6v5.3c0 4.3-2.8 7.4-7 9.2-4.2-1.8-7-4.9-7-9.2V6l7-2.5Z"/><path d="m8.6 12 2.3 2.3 4.6-4.7"/>',
    edge: '<circle cx="5" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/><path d="M7.2 12h9.6m-3-3 3 3-3 3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>'
  };
  function icon(type, size) {
    const s = size || 15;
    return `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[type] || ICONS.clean}</svg>`;
  }
  function typeColor(type) { return type === 'edge' ? '#0c8b6c' : ((C.TYPES[type] || C.TYPES.clean).color); }

  /* ------------------------------ application state ------------------------------ */
  const initialPipeline = C.makeDefaultPipeline();
  const state = {
    tables: C.generateDemoTables(),
    nodes: initialPipeline.nodes,
    edges: initialPipeline.edges,
    selectedNodeId: 'clean',
    selectedEdgeId: null,
    tab: 'preview',
    page: 1,
    pageSize: 10,
    search: '',
    mode: 'pass',
    view: { x: 0, y: 0, scale: 1 },
    run: null
  };
  let uploadState = null;

  const els = {
    dagViewport: $('#dagViewport'), dagWorld: $('#dagWorld'), nodeLayer: $('#nodeLayer'),
    edgeLayer: $('#edgeLayer'), edgeLabelLayer: $('#edgeLabelLayer'), tempEdgeLayer: $('#tempEdgeLayer'),
    configPanel: $('#configPanel'), wbBody: $('#wbBody'), wbMetrics: $('#wbMetrics'),
    wbActiveIcon: $('#wbActiveIcon'), wbActiveName: $('#wbActiveName'), wbActiveKind: $('#wbActiveKind'), wbActivePath: $('#wbActivePath'),
    wbHint: $('#wbHint'), dagCountChip: $('#dagCountChip'), dagValidChip: $('#dagValidChip'),
    headerRunInfo: $('#headerRunInfo'), zoomLabel: $('#zoomLabel'), dagEmpty: $('#dagEmpty'),
    tooltip: $('#tooltip'), toastStack: $('#toastStack'), modalRoot: $('#modalRoot'),
    tabBadgePreview: $('#tabBadgePreview'), tabBadgeFunnel: $('#tabBadgeFunnel'), tabBadgeProfiler: $('#tabBadgeProfiler'), tabBadgeAudit: $('#tabBadgeAudit')
  };

  function getSelectedNode() { return state.nodes.find(n => n.id === state.selectedNodeId) || null; }
  function getActiveResult() {
    if (!state.run) return null;
    return state.run.results[state.selectedNodeId] || C.getFinalOutput(state.run) || null;
  }
  function getNodeNum(id) { return state.run.order.indexOf(id) + 1; }
  function clampPage() {
    const res = getActiveResult();
    const total = res ? res.rows.length : 0;
    const pages = Math.max(1, Math.ceil(total / state.pageSize));
    state.page = Math.min(Math.max(1, state.page), pages);
  }
  function sanitizeEdges() {
    const ids = new Set(state.nodes.map(n => n.id));
    state.edges = state.edges.filter(e => ids.has(e.from) && ids.has(e.to));
  }
  function ensureSelection() {
    if (state.selectedEdgeId && !state.edges.some(e => e.id === state.selectedEdgeId)) state.selectedEdgeId = null;
    if (state.selectedNodeId && !state.nodes.some(n => n.id === state.selectedNodeId)) state.selectedNodeId = state.nodes[0] ? state.nodes[0].id : null;
    if (!state.selectedNodeId && state.nodes.length) state.selectedNodeId = state.nodes[0].id;
  }
  function nodeById(id) { return state.nodes.find(n => n.id === id) || null; }
  function upstreamColumnsOf(node, res) {
    if (!node) return [];
    if (node.type === 'source') { const t = state.tables[node.config.table]; return t ? t.columns.slice() : []; }
    return res && res.inputColumns ? res.inputColumns.slice() : [];
  }
  function upstreamRowsOf(node, res) {
    if (!node) return [];
    if (node.type === 'source') { const t = state.tables[node.config.table]; return t ? t.rows : []; }
    const up = res && res.upstreamId ? state.run.results[res.upstreamId] : null;
    return up ? up.rows : [];
  }

  function recompute(options) {
    const opts = options || {};
    sanitizeEdges();
    ensureSelection();
    state.run = C.runPipeline(state);
    clampPage();
    renderAll({ config: opts.config !== false });
  }
  function renderAll(opts) {
    const showConfig = !opts || opts.config !== false;
    renderHeader();
    renderDag();
    if (showConfig) renderConfig();
    renderWorkbench();
  }

  /* ------------------------------ toast / tooltip helpers ------------------------------ */
  let toastSeq = 0;
  function toast(message, kind) {
    const el = document.createElement('div');
    el.className = `toast ${kind || ''}`;
    el.dataset.toastId = String(++toastSeq);
    const mark = kind === 'error' ? '!' : kind === 'warn' ? '!' : '✓';
    el.innerHTML = `<span class="t-ico">${mark}</span><span>${esc(message)}</span>`;
    els.toastStack.appendChild(el);
    while (els.toastStack.children.length > 3) els.toastStack.firstElementChild.remove();
    const ttl = kind === 'error' ? 3800 : 2400;
    setTimeout(() => { el.classList.add('leaving'); setTimeout(() => el.remove(), 190); }, ttl);
  }
  function hideTooltip() { els.tooltip.hidden = true; els.tooltip.innerHTML = ''; }
  function showTooltip(html, x, y, bad) {
    els.tooltip.className = `tooltip ${bad ? 'bad' : ''}`;
    els.tooltip.innerHTML = html;
    els.tooltip.hidden = false;
    const tw = els.tooltip.offsetWidth, th = els.tooltip.offsetHeight;
    let left = x + 14, top = y + 16;
    if (left + tw > window.innerWidth - 10) left = x - tw - 12;
    if (top + th > window.innerHeight - 10) top = y - th - 12;
    els.tooltip.style.left = `${Math.max(8, left)}px`;
    els.tooltip.style.top = `${Math.max(8, top)}px`;
  }

  /* ------------------------------ DAG rendering ------------------------------ */
  function portPoint(node, side) {
    return side === 'out'
      ? { x: node.x + C.NODE_W, y: node.y + C.NODE_H / 2 }
      : { x: node.x, y: node.y + C.NODE_H / 2 };
  }
  function edgePath(a, b) {
    const dx = Math.abs(b.x - a.x);
    const c = Math.max(42, Math.min(140, dx * 0.48));
    const arch = 6;
    const c1x = a.x + c, c2x = b.x - c, c1y = a.y - arch, c2y = b.y - arch;
    const mid = { x: (a.x + 3 * c1x + 3 * c2x + b.x) / 8, y: (a.y + 3 * c1y + 3 * c2y + b.y) / 8 };
    return { d: `M ${a.x} ${a.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${b.x} ${b.y}`, mid };
  }
  function healthBadgeHtml(res) {
    if (!res) return '';
    if (res.type === 'dq') return `<span class="health-badge ${res.health.level === 'good' ? 'good' : res.health.level === 'bad' ? 'bad' : 'warn'}" title="${esc(res.health.details)}">${esc(res.health.label)}</span>`;
    if (res.upstreamId === null && res.type !== 'source') return '<span class="health-badge warn">未连接</span>';
    const lv = res.health.level === 'warn' ? 'warn' : res.health.level === 'bad' ? 'bad' : 'good';
    return `<span class="health-badge ${lv}" title="${esc(res.health.details)}">${esc(res.health.label)}</span>`;
  }
  function renderEdgesOnly() {
    const run = state.run, byId = new Map(state.nodes.map(n => [n.id, n]));
    const edgeSvgParts = [], labelParts = [];
    state.edges.forEach(e => {
      const fn = byId.get(e.from), tn = byId.get(e.to);
      if (!fn || !tn) return;
      const g = edgePath(portPoint(fn, 'out'), portPoint(tn, 'in'));
      const selected = e.id === state.selectedEdgeId;
      const fl = run.results[e.from], tl = run.results[e.to];
      const numLabel = tl && fl ? fmtInt(tl.outputRows) : '';
      edgeSvgParts.push(`<g class="edge-group ${selected ? 'selected' : ''}" data-edge-id="${esc(e.id)}">
        <path class="edge-hit" d="${g.d}" data-edge-id="${esc(e.id)}"></path>
        <path class="edge-path" d="${g.d}" marker-end="url(#${selected ? 'arrowActive' : 'arrow'})"></path>
      </g>`);
      if (numLabel) {
        const w = Math.max(23, numLabel.length * 5.4 + 9);
        labelParts.push(`<g class="edge-label-group ${selected ? 'selected' : ''}" data-edge-id="${esc(e.id)}" data-flow="${esc(numLabel)}" transform="translate(${g.mid.x - w / 2},${g.mid.y - 30})">
          <title>数据流：${esc(numLabel)} 行（点击可选择 / 重连）</title>
          <rect class="edge-label-bg" width="${w}" height="17" rx="8.5"></rect>
          <text class="edge-label-text" x="${w / 2}" y="11.5" text-anchor="middle">${esc(numLabel)}</text>
        </g>`);
      }
    });
    els.edgeLayer.innerHTML = edgeSvgParts.join('');
    els.edgeLabelLayer.innerHTML = labelParts.join('');
  }
  function renderDag() {
    const run = state.run, nodes = state.nodes;
    els.dagCountChip.textContent = `${nodes.length} 个节点`;
    els.dagEmpty.hidden = nodes.length > 0;
    els.dagValidChip.className = `chip ${run.hasCycle ? 'danger' : 'success'}`;
    els.dagValidChip.innerHTML = run.hasCycle ? '检测到环路' : '<span class="mini-dot"></span>DAG 无环';

    els.nodeLayer.innerHTML = nodes.map(n => {
      const res = run.results[n.id];
      const selected = n.id === state.selectedNodeId && !state.selectedEdgeId;
      const inRows = res ? res.inputRows : 0, outRows = res ? res.outputRows : 0;
      const rowsHtml = `<span class="node-rows" title="输入 ${fmtInt(inRows)} 行 → 输出 ${fmtInt(outRows)} 行"><b>${fmtInt(inRows)}</b><span class="arr">→</span><b class="out">${fmtInt(outRows)}</b></span>`;
      const isFinal = n.id === run.finalNodeId;
      const badge = healthBadgeHtml(res);
      return `<div class="dag-node ${selected ? 'selected' : ''} ${isFinal ? 'is-output' : ''}" data-node-id="${esc(n.id)}" tabindex="0" role="button" aria-label="${esc(n.name)}，${esc((C.TYPES[n.type] || {}).label || n.type)}，${fmtInt(inRows)} 行到 ${fmtInt(outRows)} 行" style="left:${n.x}px;top:${n.y}px;--nc:${typeColor(n.type)}">
        ${isFinal ? '<span class="node-out-tag" title="终端输出节点，可导出成品 CSV">OUTPUT</span>' : '<span class="node-accent-dot"></span>'}
        <div class="node-top"><span class="node-icon">${icon(n.type, 14)}</span><span class="node-kind">${esc((C.TYPES[n.type] || {}).kind || n.type)}</span></div>
        <div class="node-title" title="${esc(n.name)}">${esc(n.name)}</div>
        <div class="node-foot">${rowsHtml}${badge}</div>
        ${n.type !== 'source' ? `<div class="port port-in" data-port="in" data-node-id="${esc(n.id)}" title="输入端口：拖到上游输出端口可重连"></div>` : ''}
        <div class="port port-out" data-port="out" data-node-id="${esc(n.id)}" title="输出端口：拖到下游输入端口可连线"></div>
      </div>`;
    }).join('');
    renderEdgesOnly();
  }

  function applyView() {
    const v = state.view;
    els.dagWorld.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.scale})`;
    const size = 18 * v.scale;
    els.dagViewport.style.backgroundSize = `${size}px ${size}px`;
    els.dagViewport.style.backgroundPosition = `${v.x}px ${v.y}px`;
    els.zoomLabel.textContent = `${Math.round(v.scale * 100)}%`;
  }
  function fitView() {
    if (!els.dagViewport || !state.nodes.length) return;
    const rect = els.dagViewport.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    state.nodes.forEach(n => {
      minX = Math.min(minX, n.x); minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + C.NODE_W); maxY = Math.max(maxY, n.y + C.NODE_H);
    });
    const bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY);
    const padX = 26, padTop = 18, padBottom = 34;
    const availW = rect.width - padX * 2, availH = rect.height - padTop - padBottom;
    let scale = Math.min(1.03, availW / bw, availH / bh);
    scale = Math.max(0.48, Math.min(1.08, scale));
    const x = padX + (availW - bw * scale) / 2 - minX * scale;
    const y = padTop + (availH - bh * scale) / 2 - minY * scale;
    state.view = { x, y, scale };
    applyView();
  }
  function zoomAt(cx, cy, nextScale) {
    const v = state.view;
    const scale = Math.max(0.45, Math.min(1.65, nextScale));
    const wx = (cx - v.x) / v.scale, wy = (cy - v.y) / v.scale;
    state.view = { scale, x: cx - wx * scale, y: cy - wy * scale };
    applyView();
  }

  /* ------------------------------ config helpers ------------------------------ */
  function optionsHtml(items, selected) {
    return items.map(it => {
      const value = typeof it === 'string' ? it : it.value;
      const label = typeof it === 'string' ? it : it.label;
      return `<option value="${esc(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${esc(label)}</option>`;
    }).join('');
  }
  function uniqueCols(base, extra) {
    const arr = (base || []).slice();
    (extra || []).forEach(c => { if (c && !arr.includes(c)) arr.push(c); });
    return arr;
  }
  function colKind(col, rows) {
    const vals = (rows || []).map(r => r[col]).filter(v => !C.isMissingVal(v));
    if (vals.length && vals.every(v => Number.isFinite(C.toNum(v))) && !/(^|_)(id|code)$/i.test(col)) return 'num';
    if (/date|time|day/i.test(col) || (vals.length > 4 && vals.filter(v => C.normalizeDateValue(v)).length / vals.length > 0.7)) return 'date';
    return 'text';
  }
  function summaryHtml(res, extraClass) {
    if (!res) return '';
    return `<div class="cfg-summary ${extraClass || ''}"><div class="sum-main"><b>${fmtInt(res.inputRows)}</b> → <b>${fmtInt(res.outputRows)}</b> 行</div><div class="sum-side">${esc(res.health.details)}</div></div>`;
  }
  function switchHtml(on, action, key, danger) {
    return `<button type="button" class="switch ${on ? 'on' : ''} ${danger ? 'danger' : ''}" data-action="${action}" data-key="${esc(key)}" role="switch" aria-checked="${on ? 'true' : 'false'}" aria-label="${esc(key)}"></button>`;
  }

  /* ------------------------------ operator config forms ------------------------------ */
  function cfgSource(node, res, inCols) {
    const cfg = node.config, table = state.tables[cfg.table];
    const opts = Object.values(state.tables).map(t => ({ value: t.name, label: `${t.label || t.name} · ${fmtInt(t.rows.length)} 行` }));
    return `<div class="cfg-section">
      <div class="field-label">数据表 <small>内置脏数据 / 本地上传</small></div>
      <select class="select-input" data-cfg="source-table" aria-label="选择数据源表">${optionsHtml(opts, cfg.table)}</select>
    </div>
    ${table ? `<div class="source-table-card">
      <div class="source-table-name">${esc(table.label || table.name)} <span class="mono">${esc(table.name)}</span> <span class="source-count-chip">${fmtInt(table.rows.length)} 行</span></div>
      <div class="source-table-meta">${esc(table.note || '本地上传数据表')}${table.source === 'upload' ? ` · 文件 ${esc(table.fileName || 'CSV')}` : ''}</div>
      <div class="schema-chips">${table.columns.map(c => `<span class="schema-chip">${esc(c)}</span>`).join('')}</div>
    </div>` : '<div class="cfg-summary warn"><div class="sum-main">未找到数据表</div><div class="sum-side">请重新选择</div></div>'}
    <button type="button" class="btn btn-ghost btn-sm" data-action="open-upload" data-target="${esc(cfg.table || '')}" style="width:100%">上传本地 CSV 替换此源表</button>
    <p class="field-note">Source 节点真实读取当前表。替换任意源表后，下游所有节点会立即重新逐行计算。</p>`;
  }

  function cfgDedup(node, res, inCols) {
    const cfg = node.config, cols = uniqueCols(inCols, cfg.keys);
    const keys = cfg.keys || [];
    const stats = res.stats || {};
    return `<div class="cfg-section">
      <div class="field-label">去重主键 <small>可多选组合键</small></div>
      <div class="pill-checks">${cols.map(c => `<button type="button" class="pill-check ${keys.includes(c) ? 'on' : ''}" data-action="toggle-key" data-col="${esc(c)}"><i class="pc-dot"></i>${esc(c)}</button>`).join('')}</div>
    </div>
    <div class="cfg-section">
      <div class="field-label">重复时保留</div>
      <div class="segmented">
        <button type="button" class="${cfg.keep !== 'last' ? 'active' : ''}" data-action="set-keep" data-value="first">保留首条</button>
        <button type="button" class="${cfg.keep === 'last' ? 'active' : ''}" data-action="set-keep" data-value="last">保留末条</button>
      </div>
    </div>
    <div class="cfg-summary ${stats.removed ? 'good' : ''}">
      <div class="sum-main"><b>${fmtInt(stats.removed || 0)}</b> 行重复剔除</div>
      <div class="sum-side">${fmtInt(stats.duplicateGroups || 0)} 个重复键组 · ${keys.length ? keys.map(esc).join(' + ') : '—'}</div>
    </div>
    <p class="field-note">按主键值计算哈希分组，仅保留组内第一条（或最后一条）记录；未选字段时默认使用首列。</p>`;
  }

  function cfgFill(node, res, inCols, formCols, upRows) {
    const cfg = node.config, rules = cfg.rules || {}, stats = res.stats || {};
    const rowsHtml = formCols.map(col => {
      const rule = rules[col] || { mode: 'ignore', value: '' };
      const kind = colKind(col, upRows);
      const mark = kind === 'num' ? '#' : kind === 'date' ? 'D' : 'A';
      let control = '';
      if (rule.mode === 'default') {
        control = `<input class="text-input sm" data-cfg="fill-default" data-col="${esc(col)}" value="${esc(rule.value == null ? '' : rule.value)}" placeholder="默认填充值">`;
      } else if (rule.mode === 'mean' || rule.mode === 'median') {
        const cv = stats.computed ? stats.computed[col] : null;
        control = `<span class="const-value" title="从上游非空数值实时计算">→ ${cv === null || cv === undefined ? '无数值可算' : esc(cv)}</span>`;
      } else if (rule.mode === 'drop') {
        control = '<span class="const-value">命中空值即删除整行</span>';
      } else {
        control = '<span class="const-value">保持原值</span>';
      }
      return `<div class="rule-row">
        <span class="rule-col-name" title="${esc(col)}"><i class="type-dot ${kind}">${mark}</i>${esc(col)}</span>
        <select class="select-input sm" data-cfg="fill-mode" data-col="${esc(col)}" aria-label="${esc(col)} 缺失值策略">${optionsHtml(C.FILL_MODES, rule.mode)}</select>
        ${control}
      </div>`;
    }).join('');
    return `<div class="cfg-summary ${stats.filled || stats.dropped ? 'good' : ''}">
        <div class="sum-main"><b>${fmtInt(stats.filled || 0)}</b> 单元格回填 · <b>${fmtInt(stats.dropped || 0)}</b> 行删除</div>
        <div class="sum-side">均值 / 中位数按上游数值实时统计</div>
      </div>
      ${rowsHtml || '<p class="field-note">当前上游没有可用字段。</p>'}
      <p class="field-note">空值判定包含 <code>NULL</code>、空字符串与 <code>N/A</code>。支持逐字段独立选择删除空行、默认值、均值或中位数回填。</p>`;
  }

  function cfgClean(node, res, inCols, formCols) {
    const cfg = node.config, stats = res.stats || {};
    const caseOn = cfg.unifyCase !== false;
    const dateOn = cfg.normalizeDates !== false;
    const caseField = cfg.caseField || formCols[0];
    const dateField = cfg.dateField || formCols[0];
    return `<div class="cfg-card">
        <div class="switch-row"><div class="switch-copy"><div class="switch-title">去除首尾空格</div><div class="switch-sub">对全部字符串字段执行 trim</div></div>${switchHtml(cfg.trim !== false, 'toggle-cfg', 'trim')}</div>
        <div class="switch-row"><div class="switch-copy"><div class="switch-title">统一大小写</div><div class="switch-sub">针对单个状态 / 枚举字段归一</div></div>${switchHtml(caseOn, 'toggle-cfg', 'unifyCase')}</div>
        ${caseOn ? `<div class="row-2" style="margin:2px 0 7px">
          <select class="select-input sm" data-cfg="clean-case-field" aria-label="大小写字段">${optionsHtml(uniqueCols(formCols, [caseField]), caseField)}</select>
          <div class="segmented"><button type="button" class="${(cfg.caseMode || 'lower') === 'lower' ? 'active' : ''}" data-action="set-case-mode" data-value="lower">小写</button><button type="button" class="${cfg.caseMode === 'upper' ? 'active' : ''}" data-action="set-case-mode" data-value="upper">大写</button><button type="button" class="${cfg.caseMode === 'title' ? 'active' : ''}" data-action="set-case-mode" data-value="title">首字母</button></div>
        </div>` : ''}
        <div class="switch-row"><div class="switch-copy"><div class="switch-title">脏日期归一化</div><div class="switch-sub">多格式解析并校验真实日期 → YYYY-MM-DD</div></div>${switchHtml(dateOn, 'toggle-cfg', 'normalizeDates')}</div>
        ${dateOn ? `<div style="margin:2px 0 2px"><select class="select-input sm" data-cfg="clean-date-field" aria-label="日期字段">${optionsHtml(uniqueCols(formCols, [dateField]), dateField)}</select></div>` : ''}
      </div>
      <div class="cfg-summary ${stats.changedCells ? 'good' : ''}">
        <div class="sum-main"><b>${fmtInt(stats.changedCells || 0)}</b> 单元格修复</div>
        <div class="sum-side">去空格 ${fmtInt(stats.trimmed || 0)} · 大小写 ${fmtInt(stats.cased || 0)} · 日期 ${fmtInt(stats.datesNormalized || 0)}</div>
      </div>
      ${stats.invalidDates ? `<div class="expr-err">仍有 ${fmtInt(stats.invalidDates)} 行日期无法解析为真实日期，请检查源数据。</div>` : ''}
      <p class="field-note">日期解析兼容 <code>2026/05/03</code>、<code>2026-5-3</code>、<code>05-03-2026</code>、<code>2026年5月3日</code> 等格式；非法日期（如 2 月 31 日）保持原值并计入告警。</p>`;
  }

  function cfgFilter(node, res, inCols, formCols) {
    const cfg = node.config, conditions = cfg.conditions || [], stats = res.stats || {};
    const noValueOps = ['is_empty', 'not_empty'];
    const condHtml = conditions.map((cond, i) => {
      const fieldOpts = uniqueCols(formCols, [cond.field]);
      const passed = stats.perCondition && stats.perCondition[i] != null ? `命中 ${fmtInt(stats.perCondition[i])} 行` : '';
      return `<div class="cond-join">条件 ${i + 1}${passed ? ` · ${passed}` : ''}</div>
        <div class="cond-card">
          <select class="select-input sm" data-cfg="filter-field" data-index="${i}" aria-label="过滤字段">${optionsHtml(fieldOpts, cond.field)}</select>
          <select class="select-input sm" data-cfg="filter-op" data-index="${i}" aria-label="比较符">${optionsHtml(C.FILTER_OPS, cond.op || '==')}</select>
          <input class="text-input sm" data-cfg="filter-value" data-index="${i}" value="${esc(cond.value == null ? '' : cond.value)}" placeholder="${noValueOps.includes(cond.op) ? '无需填写' : '比较值'}" ${noValueOps.includes(cond.op) ? 'disabled' : ''}>
          <button type="button" class="icon-btn-plain" data-action="remove-condition" data-index="${i}" title="删除条件" aria-label="删除条件">×</button>
        </div>`;
    }).join('');
    return `<div class="cfg-section">
        <div class="field-label">组合逻辑</div>
        <div class="segmented"><button type="button" class="${cfg.logic !== 'OR' ? 'active' : ''}" data-action="set-filter-logic" data-value="AND">全部满足 AND</button><button type="button" class="${cfg.logic === 'OR' ? 'active' : ''}" data-action="set-filter-logic" data-value="OR">任一满足 OR</button></div>
      </div>
      ${condHtml}
      <button type="button" class="btn-add-dash" data-action="add-condition" style="margin-top:6px">＋ 添加过滤条件</button>
      <div class="cfg-summary ${stats.dropped ? 'good' : ''}" style="margin-top:8px" data-live="filter-summary">${filterSummaryInner(res)}</div>
      <p class="field-note">每个条件真实逐行求值；比较运算会自动转数值，非数值视为不命中。无任何条件时全部行通过。</p>`;
  }
  function filterSummaryInner(res) {
    const s = res.stats || {};
    return `<div class="sum-main"><b>${fmtInt(s.kept || 0)}</b> 行保留 · <b>${fmtInt(s.dropped || 0)}</b> 行过滤</div><div class="sum-side">${esc(s.logic || 'AND')} · 来自 ${fmtInt(res.inputRows)} 行</div>`;
  }

  function deriveFeedbackInner(res, idx) {
    const err = res.stats && res.stats.errorDetails ? res.stats.errorDetails.find(e => e.index === idx) : null;
    if (err) return `<div class="expr-err">${esc(err.error)}</div>`;
    const spec = (state.nodes.find(n => n.id === res.id)?.config.columns || [])[idx];
    if (!spec || !String(spec.expr || '').trim()) return `<div class="expr-err">表达式不能为空</div>`;
    return `<div class="expr-ok">✓ 表达式有效 · 已计算 ${fmtInt(res.rows.length)} 行</div>`;
  }
  function cfgDerive(node, res, formCols) {
    const specs = node.config.columns || [], stats = res.stats || {};
    const cards = specs.map((s, i) => `<div class="derive-card" data-derive-card="${i}">
        <div class="derive-top">
          <input class="text-input" data-cfg="derive-name" data-index="${i}" value="${esc(s.name || '')}" placeholder="新列名" aria-label="派生列名">
          <button type="button" class="icon-btn-plain" data-action="remove-derive" data-index="${i}" title="删除派生列" aria-label="删除派生列">×</button>
        </div>
        <input class="expr-input" data-cfg="derive-expr" data-index="${i}" value="${esc(s.expr || '')}" placeholder="例如 ROUND(amount * (1 - discount), 2)" aria-label="派生公式">
        <div class="expr-feedback" data-derive-feedback="${i}">${deriveFeedbackInner(res, i)}</div>
      </div>`).join('');
    return `<div class="cfg-summary ${stats.errors ? 'bad' : ''}">
        <div class="sum-main"><b>${fmtInt(specs.length)}</b> 个派生公式</div>
        <div class="sum-side">${stats.errors ? `${fmtInt(stats.errors)} 次计算失败` : '安全表达式引擎 · 无 eval'}</div>
      </div>
      ${cards || '<p class="field-note">还没有派生列，点击下方按钮添加。</p>'}
      <button type="button" class="btn-add-dash" data-action="add-derive" style="margin-top:7px">＋ 添加派生公式列</button>
      <p class="field-note">支持 <code>+ - * / %</code>、比较、<code>AND / OR</code> 与函数 <code>IF</code>、<code>ROUND</code>、<code>CONCAT</code>、<code>ABS</code>、<code>MIN</code>、<code>MAX</code>、<code>COALESCE</code>；后列可引用前列。</p>`;
  }

  function cfgJoin(node, res, inCols, formCols) {
    const cfg = node.config, stats = res.stats || {};
    const right = state.tables[cfg.rightTable];
    const rightCols = right ? right.columns : [];
    const rightOpts = Object.values(state.tables).map(t => ({ value: t.name, label: `${t.label || t.name} · ${fmtInt(t.rows.length)} 行` }));
    const leftKey = cfg.leftKey || formCols[0];
    const rightKey = cfg.rightKey || rightCols[0];
    const unmatched = stats.unmatchedLeft || 0;
    const tone = stats.error ? 'bad' : unmatched ? 'warn' : 'good';
    return `<div class="cfg-section">
        <div class="field-label">关联类型</div>
        <div class="segmented"><button type="button" class="${cfg.type !== 'inner' ? 'active' : ''}" data-action="set-join-type" data-value="left">LEFT JOIN</button><button type="button" class="${cfg.type === 'inner' ? 'active' : ''}" data-action="set-join-type" data-value="inner">INNER JOIN</button></div>
      </div>
      <div class="cfg-section">
        <div class="field-label">右侧维表 <small>${right ? `${rightCols.length} 列` : '缺失'}</small></div>
        <select class="select-input" data-cfg="join-right">${optionsHtml(rightOpts, cfg.rightTable)}</select>
      </div>
      <div class="cfg-section">
        <div class="field-label">关联键 <small>左键 = 右键</small></div>
        <div class="row-2">
          <select class="select-input sm" data-cfg="join-left-key" aria-label="左表关联键">${optionsHtml(uniqueCols(formCols, [leftKey]), leftKey)}</select>
          <select class="select-input sm" data-cfg="join-right-key" aria-label="右表关联键">${optionsHtml(uniqueCols(rightCols, [rightKey]), rightKey)}</select>
        </div>
      </div>
      ${stats.error ? `<div class="expr-err">${esc(stats.error)}</div>` : `<div class="cfg-summary ${tone}"><div class="sum-main"><b>${fmtInt(stats.matchedLeftRows || 0)}</b> 行匹配 · <b>${fmtInt(unmatched)}</b> 行未匹配</div><div class="sum-side">右侧命中 ${fmtInt(stats.rightMatches || 0)} 条${unmatched ? ' · 未匹配行保留 NULL' : ''}</div></div>`}
      ${stats.addedColumns && stats.addedColumns.length ? `<div class="schema-chips">${stats.addedColumns.map(c => `<span class="schema-chip">+ ${esc(c)}</span>`).join('')}</div>` : ''}
      <p class="field-note">真实哈希 JOIN，右表多个匹配会展开为多行；LEFT JOIN 为未匹配行补齐右侧字段并实时统计未匹配行数。</p>`;
  }

  function cfgGroup(node, res, inCols, formCols) {
    const cfg = node.config, stats = res.stats || {};
    const groupBy = cfg.groupBy || [];
    const pseudo = inCols.includes('order_date') ? [{ value: 'order_date::month', label: 'order_date · 月份' }] : (formCols.includes('order_date') ? [{ value: 'order_date::month', label: 'order_date · 月份' }] : []);
    const pillOpts = formCols.map(c => ({ value: c, label: c })).concat(pseudo);
    const aggs = cfg.aggs || [];
    const aggRows = aggs.map((a, i) => {
      const fn = String(a.fn || 'COUNT').toUpperCase();
      const field = a.field || formCols[0] || '*';
      const fieldOpts = formCols.slice();
      if (fn === 'COUNT') fieldOpts.unshift('*');
      if (!fieldOpts.includes(field)) fieldOpts.push(field);
      return `<div class="agg-row">
        <select class="select-input sm" data-cfg="agg-fn" data-index="${i}" aria-label="聚合函数">${optionsHtml(C.AGG_FNS, fn)}</select>
        <select class="select-input sm" data-cfg="agg-field" data-index="${i}" aria-label="聚合字段">${optionsHtml(fieldOpts.map(f => ({ value: f, label: f === '*' ? '* 全部行' : f })), field)}</select>
        <input class="text-input sm" data-cfg="agg-alias" data-index="${i}" value="${esc(a.alias || '')}" placeholder="输出列名" aria-label="聚合输出列名">
        <button type="button" class="icon-btn-plain" data-action="remove-agg" data-index="${i}" title="删除聚合" aria-label="删除聚合">×</button>
      </div>`;
    }).join('');
    return `<div class="cfg-section">
        <div class="field-label">分组字段 <small>可多选 · 支持按月份</small></div>
        <div class="pill-checks">${pillOpts.map(o => `<button type="button" class="pill-check ${groupBy.includes(o.value) ? 'on' : ''}" data-action="toggle-group-field" data-value="${esc(o.value)}"><i class="pc-dot"></i>${esc(o.label)}${o.value.includes('::') ? ' <em>MONTH</em>' : ''}</button>`).join('')}</div>
      </div>
      <div class="cfg-section">
        <div class="field-label">聚合计算 <small>COUNT / SUM / AVG / MIN / MAX</small></div>
        ${aggs.length ? '<div class="agg-head"><span>函数</span><span>字段</span><span>输出列</span><span></span></div>' : ''}
        ${aggRows || '<p class="field-note">暂无聚合项；至少保留一个聚合更有意义。</p>'}
        <button type="button" class="btn-add-dash" data-action="add-agg" style="margin-top:6px">＋ 添加聚合指标</button>
      </div>
      <div class="cfg-summary ${stats.groups != null ? 'good' : ''}">
        <div class="sum-main"><b>${fmtInt(stats.groups || 0)}</b> 个分组</div>
        <div class="sum-side">${fmtInt(stats.inputRows || 0)} 行 → ${fmtInt(res.outputRows)} 行</div>
      </div>
      <p class="field-note">按分组键真实归并后逐组计算。SUM / AVG 只统计有限数值；按月份会自动输出 <code>order_date_month</code>（YYYY-MM）。</p>`;
  }

  function cfgDq(node, res) {
    const dq = res.dq;
    if (!dq) return '<div class="cfg-summary warn"><div class="sum-main">尚未计算</div></div>';
    const st = !dq.enabledCount ? 'warn' : dq.overallPass ? 'good' : 'bad';
    const label = !dq.enabledCount ? '未启用断言' : dq.overallPass ? '全部门禁通过' : '门禁拦截 · FAIL';
    const rules = dq.assertions.map(a => `<div class="dq-rule ${a.enabled ? '' : 'off'}">
        <div class="dq-rule-top">
          <div class="dq-rule-copy">
            <div class="dq-rule-name">${esc(a.label)}${a.key === 'amountMax' ? ' <span class="chip warn" style="height:16px;font-size:8px">故障对照</span>' : ''}</div>
            <div class="dq-rule-desc">${esc(a.desc)}</div>
          </div>
          ${switchHtml(a.enabled, 'toggle-dq', a.key, a.key === 'amountMax')}
        </div>
        <div class="dq-rule-meta">
          <div class="dq-rule-rate ${a.enabled && a.passed === false ? 'bad' : ''}"><i style="width:${a.passRate}%"></i></div>
          <span class="dq-rule-pct ${a.enabled && a.passed === false ? 'fail' : ''}">${a.enabled ? `${a.passRate.toFixed(2)}% · ${fmtInt(a.valid)}/${fmtInt(a.total)}` : '已关闭'}</span>
        </div>
        ${a.enabled && a.passed === false ? `<div class="expr-err">${fmtInt(a.failed)} 行未通过「${esc(a.short)}」</div>` : ''}
      </div>`).join('');
    return `<div class="dq-summary ${st}">
        <div class="dq-score-ring">${dq.enabledCount ? `${dq.minPassRate.toFixed(1)}%` : '—'}</div>
        <div><div class="dq-sum-label">${esc(label)} <span class="pass-pill ${dq.overallPass && dq.enabledCount ? '' : 'fail'}">${dq.enabledCount ? (dq.overallPass ? 'PASS' : 'FAIL') : 'OFF'}</span></div><div class="dq-sum-sub">${dq.passedCount}/${dq.enabledCount} 条启用断言通过 · 扫描 ${fmtInt(res.outputRows)} 行</div></div>
      </div>
      ${rules}
      <p class="field-note">每条断言真实扫描当前输出全表并给出精确通过率。开启「大额风控」会同步顶部切换为故障对照；顶部切换也会同步此开关。</p>`;
  }

  function edgeConfigHtml(edge) {
    const fn = nodeById(edge.from), tn = nodeById(edge.to);
    if (!fn || !tn) return '<div class="empty-state"><strong>连线已失效</strong></div>';
    const fr = state.run.results[fn.id], tr = state.run.results[tn.id];
    const flow = fr ? fr.outputRows : 0;
    const nodeOpts = state.nodes.map(n => ({ value: n.id, label: `${n.name} · ${(C.TYPES[n.type] || {}).label || n.type}` }));
    const toOpts = state.nodes.filter(n => n.type !== 'source').map(n => ({ value: n.id, label: `${n.name} · ${(C.TYPES[n.type] || {}).label || n.type}` }));
    return `<div class="cfg-head" style="--nc:${typeColor('edge')}">
        <span class="cfg-head-icon">${icon('edge', 16)}</span>
        <div class="cfg-head-copy"><div class="cfg-overline">连接线配置 · DATA EDGE</div><div class="cfg-title">${esc(fn.name)} → ${esc(tn.name)}</div></div>
      </div>
      <div class="cfg-body">
        <div class="cfg-summary good"><div class="sum-main"><b>${fmtInt(flow)}</b> 行流经</div><div class="sum-side">下游 ${esc(tn.name)} 当前输入 ${fmtInt(tr ? tr.inputRows : 0)} 行</div></div>
        <div class="cfg-section">
          <div class="field-label">上游节点 <small>数据输出端</small></div>
          <select class="select-input" data-cfg="edge-from" aria-label="上游节点">${optionsHtml(nodeOpts, edge.from)}</select>
        </div>
        <div class="cfg-section">
          <div class="field-label">下游节点 <small>数据输入端</small></div>
          <select class="select-input" data-cfg="edge-to" aria-label="下游节点">${optionsHtml(toOpts, edge.to)}</select>
        </div>
        <p class="field-note">修改任意一端会立即执行拓扑环路检测，并替换下游节点已有的输入连线。也可直接在画布上从一个节点的端口拖到另一个节点来重新连线。</p>
      </div>
      <div class="cfg-foot">
        <button type="button" class="btn btn-danger-ghost btn-sm" data-action="delete-edge">删除连线</button>
        <span class="cfg-foot-note">EDGE · 可重连</span>
      </div>`;
  }

  function renderConfig() {
    if (state.selectedEdgeId) {
      const edge = state.edges.find(e => e.id === state.selectedEdgeId);
      if (edge) { els.configPanel.innerHTML = edgeConfigHtml(edge); return; }
      state.selectedEdgeId = null;
    }
    const node = getSelectedNode();
    if (!node) {
      els.configPanel.innerHTML = '<div class="empty-state"><div class="empty-icon">＋</div><strong>未选择节点</strong><span>点击画布上的节点，或从「添加节点」开始搭建</span></div>';
      return;
    }
    const t = C.TYPES[node.type] || { kind: node.type, label: node.type };
    const res = state.run.results[node.id];
    const inCols = upstreamColumnsOf(node, res);
    const formCols = inCols.length ? inCols : FALLBACK_COLS;
    const upRows = upstreamRowsOf(node, res);
    let body = `<div class="cfg-section">
        <div class="field-label">节点名称 <small>改动即全链路重算</small></div>
        <input class="text-input" data-cfg="node-name" value="${esc(node.name)}" maxlength="28" aria-label="节点名称">
      </div>`;
    if (node.type !== 'source' && res && !res.upstreamId) {
      body += '<div class="cfg-summary warn"><div class="sum-main">未连接上游</div><div class="sum-side">从端口拖线或点击连线后重连</div></div>';
    }
    if (node.type === 'source') body += cfgSource(node, res, inCols);
    else if (node.type === 'dedup') body += summaryHtml(res) + cfgDedup(node, res, inCols);
    else if (node.type === 'fill') body += cfgFill(node, res, inCols, formCols, upRows);
    else if (node.type === 'clean') body += cfgClean(node, res, inCols, formCols);
    else if (node.type === 'filter') body += cfgFilter(node, res, inCols, formCols);
    else if (node.type === 'derive') body += cfgDerive(node, res, formCols);
    else if (node.type === 'join') body += cfgJoin(node, res, inCols, formCols);
    else if (node.type === 'group') body += cfgGroup(node, res, inCols, formCols);
    else if (node.type === 'dq') body += cfgDq(node, res);
    const idx = getNodeNum(node.id);
    els.configPanel.innerHTML = `<div class="cfg-head" style="--nc:${typeColor(node.type)}">
        <span class="cfg-head-icon">${icon(node.type, 16)}</span>
        <div class="cfg-head-copy"><div class="cfg-overline">节点配置 · NODE ${String(idx).padStart(2, '0')} / ${String(state.nodes.length).padStart(2, '0')} · ${esc(t.kind)}</div><div class="cfg-title">${esc(node.name)}</div></div>
      </div>
      <div class="cfg-body">${body}</div>
      <div class="cfg-foot">
        <button type="button" class="btn btn-danger-ghost btn-sm" data-action="delete-node">删除节点</button>
        <span class="cfg-foot-note">${fmtMs(res ? res.durationMs : 0)} · ${esc(t.label)}</span>
      </div>`;
  }

  function refreshDeriveFeedback() {
    const res = getActiveResult();
    if (!res || res.type !== 'derive') return;
    $$('[data-derive-feedback]', els.configPanel).forEach(el => {
      const i = Number(el.dataset.deriveFeedback);
      el.innerHTML = deriveFeedbackInner(res, i);
    });
  }
  function syncConfigLive() {
    const res = getActiveResult();
    if (!res) return;
    const fsum = $('[data-live="filter-summary"]', els.configPanel);
    if (fsum && res.type === 'filter') fsum.innerHTML = filterSummaryInner(res);
    refreshDeriveFeedback();
  }

  /* ------------------------------ preview rendering ------------------------------ */
  const TAB_HINTS = {
    preview: '点击画布任意节点查看真实中间表；悬停高亮单元格对比清洗前后',
    funnel: '条长按占源表比例绘制；点击任意阶梯可切换当前节点',
    profiler: '逐列扫描当前节点输出，真实统计缺失率、唯一值、类型与分布',
    audit: '汇总所有 DQ 门禁断言；每条规则真实扫描全表并给出精确通过率'
  };
  function colTypeTag(col, rows) {
    const kind = colKind(col, rows);
    return kind === 'num' ? { cls: 'num', mark: '#' } : kind === 'date' ? { cls: 'date', mark: 'D' } : { cls: 'text', mark: 'A' };
  }
  function dirtyReason(nodeType, col, val) {
    if (C.isMissingVal(val)) return '缺失值（NULL / 空）';
    if (/(^|_)amount$/i.test(col)) {
      const n = C.toNum(val);
      if (!Number.isFinite(n)) return '异常金额：非数值';
      if (n <= 0) return '异常金额：负数或 0';
      if (n > 50000) return '超大额脏值：疑似录入异常（> 50,000）';
    }
    if (/(^|_)status$/i.test(col)) {
      const s = String(val).trim();
      if (s.toLowerCase() !== 'paid') return s.toLowerCase() === s ? `待清洗状态：${s}（过滤条件要求 paid）` : `待清洗状态：${s}（大小写 / 值未归一）`;
      if (val !== 'paid') return '状态大小写未统一或有首尾空格';
    }
    if (/date/i.test(col) && !C.isIsoDate(val)) return '脏日期格式：尚未归一化为 YYYY-MM-DD';
    if (typeof val === 'string' && val !== val.trim()) return '首尾含多余空格';
    return null;
  }
  function highlightText(raw, q) {
    const s = String(raw);
    if (!q) return esc(s);
    const lower = s.toLowerCase(), ql = q.toLowerCase();
    if (!lower.includes(ql)) return esc(s);
    let out = '', pos = 0, idx;
    while ((idx = lower.indexOf(ql, pos)) !== -1) {
      out += esc(s.slice(pos, idx)) + '<mark class="search-hit">' + esc(s.slice(idx, idx + ql.length)) + '</mark>';
      pos = idx + ql.length;
    }
    return out + esc(s.slice(pos));
  }
  function pctShort(n) { return `${Number(Number(n).toFixed(2))}%`; }
  function dqSummaryData() {
    const gates = [];
    state.nodes.forEach(n => {
      if (n.type !== 'dq') return;
      const r = state.run.results[n.id];
      if (r && r.dq) gates.push(r);
    });
    const enabledAssertions = [];
    gates.forEach(g => g.dq.assertions.forEach(a => { if (a.enabled) enabledAssertions.push(a); }));
    const failed = enabledAssertions.filter(a => a.passed === false);
    return {
      gates, enabledAssertions, failed,
      enabledCount: enabledAssertions.length,
      passedCount: enabledAssertions.length - failed.length,
      overall: enabledAssertions.length > 0 && failed.length === 0
    };
  }
  function dqStripHtml() {
    const d = dqSummaryData();
    if (!d.gates.length) return '';
    if (!d.enabledCount) {
      return `<div class="dqa-strip bad"><strong>DQ GATE</strong><span>尚未启用任何质量断言</span><button type="button" class="dqa-link" data-goto-tab="audit">前往质量审计配置 →</button></div>`;
    }
    const chips = d.enabledAssertions.map(a => `<span class="dqa-chip ${a.passed === false ? 'fail' : ''}" title="${esc(a.label)} · ${esc(a.desc)}">${esc(a.short)} ${pctShort(a.passRate)}</span>`).join('');
    return `<div class="dqa-strip ${d.overall ? '' : 'bad'}">
      <strong>DQ GATE</strong>
      <span>${d.overall ? '全绿通关' : '门禁拦截'} · ${d.passedCount}/${d.enabledCount} 条断言通过</span>
      ${chips}
      <button type="button" class="dqa-link" data-goto-tab="audit">质量审计 →</button>
    </div>`;
  }

  function renderPreview() {
    const res = getActiveResult();
    if (!res) return '<div class="empty-state"><div class="empty-icon">▦</div><strong>当前节点暂无数据</strong><span>调整配置或为节点连接上游</span></div>';
    const node = state.nodes.find(n => n.id === res.id);
    const nodeType = node ? node.type : res.type;
    const rows = res.rows, total = rows.length, metas = res.metas;
    const q = state.search.trim(), ql = q.toLowerCase();
    const filteredIndices = [];
    if (!ql) {
      for (let i = 0; i < total; i++) filteredIndices.push(i);
    } else {
      rows.forEach((row, i) => {
        const hit = res.columns.some(c => {
          const v = row[c];
          if (C.isMissingVal(v)) return 'null'.includes(ql);
          return String(v).toLowerCase().includes(ql);
        });
        if (hit) filteredIndices.push(i);
      });
    }
    const filteredTotal = filteredIndices.length;
    const pages = Math.max(1, Math.ceil(filteredTotal / state.pageSize));
    state.page = Math.min(Math.max(1, state.page), pages);
    const start = (state.page - 1) * state.pageSize;
    const pageIndices = filteredIndices.slice(start, start + state.pageSize);
    const types = {};
    res.columns.forEach(c => { types[c] = colTypeTag(c, rows); });

    let head = `<tr><th class="col-idx">#</th><th class="col-state">状态</th>`;
    res.columns.forEach(col => {
      let diffN = 0, dirtN = 0;
      rows.forEach((r, i) => {
        const m = metas[i] || {};
        if (m.changes && m.changes[col] && m.changes[col].kind !== 'unmatched') diffN++;
        else if ((m.dqFlags && m.dqFlags[col]) || dirtyReason(nodeType, col, r[col])) dirtN++;
      });
      const tag = diffN ? `<span class="th-diff">+${fmtInt(diffN)}</span>` : dirtN ? `<span class="th-diff bad">!${fmtInt(dirtN)}</span>` : '';
      head += `<th title="${esc(col)}"><span class="th-inner"><span class="type-dot ${types[col].cls}">${types[col].mark}</span><span class="th-name">${esc(col)}</span>${tag}</span></th>`;
    });
    head += '</tr>';

    let body = '';
    if (!pageIndices.length) {
      if (!total) body = `<tr><td colspan="${res.columns.length + 2}" style="height:120px;text-align:center;color:var(--muted)">当前节点输出 0 行，请调整过滤条件或输入数据源</td></tr>`;
      else if (ql) body = `<tr><td colspan="${res.columns.length + 2}" style="height:120px;text-align:center;color:var(--muted)">没有匹配「${esc(q)}」的行　<button type="button" class="btn btn-ghost btn-sm" data-action="clear-search">清除搜索</button></td></tr>`;
      else body = `<tr><td colspan="${res.columns.length + 2}" style="height:120px;text-align:center;color:var(--muted)">当前页没有可显示的行</td></tr>`;
    } else {
      pageIndices.forEach((idx, pi) => {
        const row = rows[idx], meta = metas[idx] || { changes: {}, rowStatus: 'kept', dqFlags: {} };
        const changes = meta.changes || {}, dqFlags = meta.dqFlags || {};
        const dirtyCols = res.columns.filter(c => !changes[c] && (dqFlags[c] || dirtyReason(nodeType, c, row[c])));
        let flagHTML = '';
        const changeN = Object.keys(changes).length;
        if (res.type === 'dq' || res.type === 'source') {
          if (dirtyCols.length) flagHTML = `<span class="row-flag dirty" title="${esc(dirtyCols.map(c => c + '：' + (dqFlags[c] || dirtyReason(nodeType, c, row[c]))).join('；'))}">! ${dirtyCols.length} 项</span>`;
          else flagHTML = '<span class="row-flag plain">干净</span>';
        } else if (meta.rowStatus === 'unmatched') flagHTML = '<span class="row-flag unmatched">未匹配</span>';
        else if (changeN) flagHTML = `<span class="row-flag ${res.type === 'derive' ? 'new' : res.type === 'group' ? 'agg' : 'fix'}">✦ ${changeN} 处</span>`;
        else if (dirtyCols.length) flagHTML = `<span class="row-flag dirty">! ${dirtyCols.length} 项</span>`;
        else if (meta.rowStatus === 'aggregate') flagHTML = '<span class="row-flag agg">聚合</span>';
        else flagHTML = '<span class="row-flag plain">—</span>';
        body += `<tr class="${meta.rowStatus === 'unmatched' ? 'row-unmatched' : ''}"><td class="col-idx">${idx + 1}</td><td class="col-state">${flagHTML}</td>`;
        res.columns.forEach(col => {
          const val = row[col], ch = changes[col], tag = types[col];
          const isNum = tag.cls === 'num' && (typeof val === 'number' || (C.isNumericLike(val) && !C.isMissingVal(val)));
          const nullHtml = C.isMissingVal(val) ? '<span class="null-val">NULL</span>' : highlightText(val, q);
          if (ch) {
            const kind = String(ch.kind || 'clean').split('+')[0];
            const shown = C.isMissingVal(val) && kind === 'unmatched' ? 'NULL' : nullHtml;
            body += `<td class="cell-diff kind-${esc(kind)} ${isNum ? 'num' : ''}" data-diff-col="${esc(col)}" data-before="${esc(C.padValue(ch.before))}" data-after="${esc(C.padValue(ch.after))}" data-kind="${esc(ch.label || '已清洗')}">${shown}</td>`;
          } else if (dqFlags[col]) {
            body += `<td class="cell-dirty ${isNum ? 'num' : ''}" data-dirty-col="${esc(col)}" data-dirty-reason="${esc(dqFlags[col])}">${nullHtml}</td>`;
          } else {
            const reason = dirtyReason(nodeType, col, val);
            if (reason) body += `<td class="cell-dirty ${isNum ? 'num' : ''}" data-dirty-col="${esc(col)}" data-dirty-reason="${esc(reason)}">${nullHtml}</td>`;
            else body += `<td class="${isNum ? 'num' : ''}">${nullHtml}</td>`;
          }
        });
        body += '</tr>';
      });
    }
    const from = filteredTotal ? start + 1 : 0, to = Math.min(filteredTotal, start + pageIndices.length);
    let pager = `<button data-page="prev" ${state.page <= 1 ? 'disabled' : ''} aria-label="上一页">‹</button>`;
    const maxBtns = 5;
    let winStart = Math.max(1, state.page - Math.floor(maxBtns / 2));
    let winEnd = Math.min(pages, winStart + maxBtns - 1);
    winStart = Math.max(1, winEnd - maxBtns + 1);
    if (winStart > 1) {
      pager += `<button data-page="1">1</button>`;
      if (winStart > 2) pager += '<span class="pg-ellipsis">…</span>';
    }
    for (let i = winStart; i <= winEnd; i++) pager += `<button data-page="${i}" class="${i === state.page ? 'active' : ''}">${i}</button>`;
    if (winEnd < pages) {
      if (winEnd < pages - 1) pager += '<span class="pg-ellipsis">…</span>';
      pager += `<button data-page="${pages}" class="${state.page === pages ? 'active' : ''}">${pages}</button>`;
    }
    pager += `<button data-page="next" ${state.page >= pages ? 'disabled' : ''} aria-label="下一页">›</button>`;
    const infoHtml = ql
      ? `筛选命中 <b>${fmtInt(filteredTotal)}</b> / 原始 <b>${fmtInt(total)}</b> 行 · 第 <b>${from}–${to}</b> 条`
      : `第 <b>${from}–${to}</b> 行 / 共 <b>${fmtInt(total)}</b> 行`;
    return `<div class="preview-root">
      ${dqStripHtml()}
      <div class="preview-bar">
        <div class="legend-row">
          <span class="legend-item"><i class="swatch fix"></i>本节点清洗 / 回填</span>
          <span class="legend-item"><i class="swatch dirty"></i>待清洗异常值</span>
          <span class="legend-item" style="color:var(--muted-2)">悬停高亮单元格查看「清洗前 → 清洗后」</span>
        </div>
        <div class="preview-tools">
          <div class="search-box">
            <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.2"/><path d="m15.2 15.2 4.3 4.3"/></svg>
            <input type="search" id="previewSearch" value="${esc(state.search)}" placeholder="搜索任意字段…" aria-label="搜索当前节点数据" autocomplete="off">
          </div>
          <select class="select-input" id="pageSizeSelect" aria-label="每页行数">${[10, 20, 50].map(n => `<option value="${n}" ${state.pageSize === n ? 'selected' : ''}>${n} 行/页</option>`).join('')}</select>
        </div>
      </div>
      <div class="table-wrap" id="tableWrap"><table class="data-table"><thead>${head}</thead><tbody>${body}</tbody></table></div>
      <div class="preview-foot">
        <div class="page-info">${infoHtml} · 第 <b>${state.page}</b> / ${pages} 页</div>
        <div class="pager">${pager}</div>
      </div>
    </div>`;
  }

  /* ------------------------------ funnel rendering ------------------------------ */
  function renderFunnel() {
    const run = state.run;
    const items = run.order.map((id, idx) => {
      const node = nodeById(id), res = run.results[id];
      return node && res ? { id, idx, node, res } : null;
    }).filter(Boolean);
    if (!items.length) return '<div class="empty-state"><div class="empty-icon">▥</div><strong>管道中还没有可统计的节点</strong><span>添加 Source 与算子后即可看到每一步真实留存漏斗</span></div>';
    const sourceRows = items.filter(it => it.node.type === 'source').map(it => it.res.outputRows);
    const rootTotal = Math.max(1, ...sourceRows, ...items.map(it => it.res.rootRows || 0));
    const finalRes = C.getFinalOutput(run);
    const finalRows = finalRes ? finalRes.outputRows : 0;
    const droppedTotal = Math.max(0, rootTotal - finalRows);
    const addedTotal = Math.max(0, finalRows - rootTotal);
    const totalRet = (finalRows / rootTotal) * 100;
    const chartX = 214, chartW = 430, rowH = 36, top = 16, viewW = 985;
    const viewH = top + items.length * rowH + 34;
    const gridHtml = [0, 0.25, 0.5, 0.75, 1].map(f => {
      const x = chartX + f * chartW;
      const val = Math.round(rootTotal * f);
      return `<line x1="${x}" y1="${top - 2}" x2="${x}" y2="${viewH - 30}" stroke="#e3eae4" stroke-width="1" stroke-dasharray="2 4"></line>
        <text x="${x}" y="${viewH - 12}" text-anchor="${f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}" font-family="var(--mono)" font-size="8" fill="#95a29c">${fmtInt(val)}${f === 1 ? ' 行' : ''}</text>`;
    }).join('');
    const connector = items.length > 1
      ? `<line class="fn-connector" x1="21" y1="${top + 20}" x2="21" y2="${top + (items.length - 1) * rowH + 20}"></line>`
      : '';
    let rowsHtml = '';
    items.forEach((it, i) => {
      const r = it.res, y = top + i * rowH;
      const inRows = r.type === 'source' ? r.outputRows : r.inputRows;
      const outRows = r.outputRows;
      const drop = Math.max(0, inRows - outRows);
      const growth = Math.max(0, outRows - inRows);
      const keepW = Math.max(0, Math.min(chartW, (outRows / rootTotal) * chartW));
      const dropW = Math.max(0, Math.min(chartW - keepW, (drop / rootTotal) * chartW));
      const selected = it.id === state.selectedNodeId;
      const kind = (C.TYPES[it.node.type] || {}).kind || it.node.type;
      const label = it.node.name.length > 11 ? it.node.name.slice(0, 10) + '…' : it.node.name;
      const deltaLabel = drop > 0 ? `−${fmtInt(drop)} 行` : growth > 0 ? `+${fmtInt(growth)} 行` : (r.type === 'source' ? '源表输入' : '保留全部');
      const deltaClass = drop > 0 ? 'fn-drop-label' : growth > 0 ? 'fn-join-label' : 'fn-ret';
      let note = '';
      if (it.node.type === 'join' && r.stats && r.stats.unmatchedLeft) note = ` · 未匹配 ${fmtInt(r.stats.unmatchedLeft)}`;
      else if (it.node.type === 'dq' && r.dq) note = r.dq.overallPass ? ' · PASS' : ' · FAIL';
      else if (r.type !== 'source' && r.inputRows === 0 && r.outputRows === 0) note = ' · 未连接';
      rowsHtml += `<g class="fn-row ${selected ? 'selected' : ''} ${r.type !== 'source' && r.inputRows === 0 ? 'dim' : ''}" data-funnel-node="${esc(it.id)}" tabindex="0" role="button" aria-label="第 ${i + 1} 步 ${esc(it.node.name)}，输出 ${fmtInt(outRows)} 行，留存率 ${Number(r.retention).toFixed(1)}%">
        <title>${esc(it.node.name)} · 输入 ${fmtInt(inRows)} 行 → 输出 ${fmtInt(outRows)} 行 · 留存 ${Number(r.retention).toFixed(1)}%${drop ? ` · 剔除 ${fmtInt(drop)} 行` : ''}${growth ? ` · 新增 ${fmtInt(growth)} 行` : ''}</title>
        <rect class="fn-row-bg" x="3" y="${y + 2}" width="${viewW - 6}" height="${rowH - 4}" rx="9"></rect>
        <circle class="fn-step-circle" cx="21" cy="${y + 20}" r="10"></circle>
        <text class="fn-step-num" x="21" y="${y + 23}" text-anchor="middle">${i + 1}</text>
        <text class="fn-kind" x="39" y="${y + 13}">${esc(kind)}</text>
        <text class="fn-row-name" x="39" y="${y + 29}">${esc(label)}</text>
        <rect class="fn-track" x="${chartX}" y="${y + 12}" width="${chartW}" height="15" rx="4"></rect>
        ${keepW > 0 ? `<rect class="fn-bar" x="${chartX}" y="${y + 12}" width="${Math.max(1.5, keepW).toFixed(1)}" height="15" rx="${dropW > 0 ? 2 : 4}"></rect>` : ''}
        ${dropW > 0 ? `<rect class="fn-drop" x="${(chartX + keepW).toFixed(1)}" y="${y + 12}" width="${Math.max(1.2, dropW).toFixed(1)}" height="15" rx="2"></rect>` : ''}
        <text class="fn-count" x="${chartX + chartW + 13}" y="${y + 17}">${fmtInt(outRows)} 行</text>
        <text class="fn-ret" x="${chartX + chartW + 13}" y="${y + 30}">${Number(r.retention).toFixed(1)}% 留存</text>
        <text class="${deltaClass}" x="${chartX + chartW + 92}" y="${y + 24}">${esc(deltaLabel + note)}</text>
      </g>`;
    });
    const summaryTail = addedTotal > 0
      ? `累计新增 <b>${fmtInt(addedTotal)}</b> 行 · 总留存 <b>${totalRet.toFixed(1)}%</b>`
      : `累计剔除 <b>${fmtInt(droppedTotal)}</b> 行 · 总留存 <b>${totalRet.toFixed(1)}%</b>`;
    return `<div class="scroll-pane funnel-pane"><div class="funnel-shell">
      <div class="funnel-summary">
        <div class="funnel-summary-text">全链路源表 <b>${fmtInt(rootTotal)}</b> 行 → 终端输出 <b>${fmtInt(finalRows)}</b> 行 · ${summaryTail} · ${items.length} 个步骤</div>
        <div class="funnel-legend"><span><i class="keep"></i>本步保留 / 输出</span><span><i class="drop"></i>本步剔除</span></div>
      </div>
      <svg class="funnel-svg" viewBox="0 0 ${viewW} ${viewH}" role="img" aria-label="全链路行数变化漏斗图，共 ${items.length} 步">
        <defs>
          <linearGradient id="funnelGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#139b78"/><stop offset="1" stop-color="#79d5b8"/></linearGradient>
          <linearGradient id="funnelGradSelected" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0b7f63"/><stop offset="1" stop-color="#55c5a4"/></linearGradient>
          <pattern id="stripesDrop" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#f8c9c3"></rect><rect width="3" height="6" fill="#e27368"></rect></pattern>
        </defs>
        ${gridHtml}
        ${connector}
        ${rowsHtml}
      </svg>
      <div class="prof-note" style="margin:4px 2px 0">条长 = 输出行数 / 源表 ${fmtInt(rootTotal)} 行；红斜纹段 = 该步剔除行数；总留存 = 终端输出 / 源表。</div>
    </div></div>`;
  }

  /* ------------------------------ column profiler ------------------------------ */
  function statNum(n) {
    if (!Number.isFinite(Number(n))) return '—';
    return Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  function barChartSvg(bars, options) {
    const opts = options || {};
    const W = 300, H = 56, padB = opts.labels ? 13 : 2, padT = 3;
    const max = Math.max(1, ...bars.map(b => b.count));
    const n = Math.max(1, bars.length);
    const slot = W / n;
    const bw = Math.max(3, Math.min(28, slot - 4));
    let out = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">`;
    bars.forEach((b, i) => {
      const h = b.count ? Math.max(2, (b.count / max) * (H - padB - padT)) : 0;
      const x = i * slot + (slot - bw) / 2;
      const y = H - padB - h;
      out += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${b.highlight ? '#0c8b6c' : '#5bb99d'}"></rect>`;
      if (opts.labels) out += `<text x="${(i * slot + slot / 2).toFixed(1)}" y="${H - 2}" text-anchor="middle" font-size="6.8" fill="#87958e" font-family="monospace">${esc(b.label || '')}</text>`;
    });
    out += `<line x1="0" y1="${H - padB}" x2="${W}" y2="${H - padB}" stroke="#dfe7df" stroke-width="1"/></svg>`;
    return out;
  }
  function profileColumn(col, rows) {
    const total = rows.length;
    let missing = 0;
    const values = [];
    rows.forEach(r => { const v = r[col]; if (C.isMissingVal(v)) missing++; else values.push(v); });
    const unique = new Set(values.map(v => C.normKey(v))).size;
    let type = 'text';
    let nums = [];
    if (values.length) {
      nums = values.map(v => C.toNum(v)).filter(Number.isFinite);
      const numericRatio = nums.length / values.length;
      const dateHits = values.filter(v => C.normalizeDateValue(v) || /^\d{4}-\d{2}$/.test(String(v).trim())).length;
      const nameHintsDate = /date|time|day|month/i.test(col);
      const idCode = /(^|_)(id|code)$/i.test(col);
      if (!nameHintsDate && !idCode && numericRatio >= 0.9) type = 'num';
      else if (nameHintsDate || dateHits / values.length >= 0.7) type = 'date';
    }
    const pct = total ? (missing / total) * 100 : 0;
    const missCls = pct > 20 ? 'bad' : pct > 0 ? 'warn' : '';
    const result = {
      col, type, typeLabel: type === 'num' ? 'NUM' : type === 'date' ? 'DATE' : 'TEXT',
      mark: type === 'num' ? '#' : type === 'date' ? 'D' : 'A',
      total, missing, missingPct: pct, missCls, unique, validCount: values.length,
      chartHtml: '', catHtml: '', footLeft: '', footRight: ''
    };
    if (!values.length) {
      result.footLeft = '无非空值'; result.footRight = `${fmtInt(total)} 行均为空`;
      return result;
    }
    if (type === 'num') {
      const min = Math.min(...nums), max = Math.max(...nums);
      const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
      const sorted = nums.slice().sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      let bars = [];
      if (min === max) bars = [{ count: nums.length, highlight: true }];
      else {
        const binCount = 10;
        const bins = new Array(binCount).fill(0);
        nums.forEach(v => { const bi = Math.min(binCount - 1, Math.floor((v - min) / (max - min) * binCount)); bins[bi]++; });
        bars = bins.map(c => ({ count: c }));
        const maxIdx = bins.indexOf(Math.max(...bins));
        if (maxIdx >= 0) bars[maxIdx].highlight = true;
      }
      result.chartHtml = barChartSvg(bars, { labels: false });
      result.footLeft = `min <b>${statNum(min)}</b> · max <b>${statNum(max)}</b>`;
      result.footRight = `均值 <b>${statNum(C.round(avg, 2))}</b> · 中位 <b>${statNum(C.round(median, 2))}</b>`;
    } else if (type === 'date') {
      const monthCounts = new Map();
      values.forEach(v => {
        const raw = String(v).trim();
        let key;
        if (/^\d{4}-\d{2}$/.test(raw)) key = raw;
        else { const iso = C.normalizeDateValue(v); key = iso ? iso.slice(0, 7) : raw; }
        monthCounts.set(key, (monthCounts.get(key) || 0) + 1);
      });
      let entries = Array.from(monthCounts.entries()).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
      if (entries.length > 8) {
        const head = entries.slice(0, 7);
        const rest = entries.slice(7).reduce((sum, e) => sum + e[1], 0);
        entries = head.concat([['其他', rest]]);
      }
      const maxCount = Math.max(...entries.map(e => e[1]));
      const maxKey = entries.find(e => e[1] === maxCount)[0];
      const bars = entries.map(e => ({
        label: /^\d{4}-\d{2}$/.test(e[0]) ? e[0].slice(5) + '月' : e[0],
        count: e[1],
        highlight: e[0] === maxKey
      }));
      result.chartHtml = barChartSvg(bars, { labels: true });
      result.footLeft = entries.length ? `${esc(entries[0][0])} → ${esc(entries[entries.length - 1][0])}` : '无日期';
      result.footRight = `峰值 <b>${esc(maxKey)} · ${fmtInt(maxCount)}</b> 行`;
      result.catHtml = result.chartHtml;
    } else {
      const counts = new Map();
      values.forEach(v => { const key = String(v).trim(); counts.set(key, (counts.get(key) || 0) + 1); });
      const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
      const top = sorted.slice(0, 4);
      result.catHtml = `<div class="prof-top-cats">${top.map(e => `<div class="cat-line"><span class="cat-name" title="${esc(e[0])}">${esc(e[0])}</span><div class="cat-track"><i style="width:${(e[1] / values.length * 100).toFixed(1)}%"></i></div><span class="cat-count">${fmtInt(e[1])}</span></div>`).join('')}</div>`;
      const topPct = (top[0][1] / values.length * 100).toFixed(1);
      result.footLeft = `Top1 <b>${esc(top[0][0])}</b> 占 ${topPct}%`;
      result.footRight = `${fmtInt(unique)} 个唯一值${sorted.length > 4 ? ` · 其余 ${sorted.length - 4} 类` : ''}`;
    }
    return result;
  }
  function renderProfiler() {
    const res = getActiveResult();
    if (!res) return '<div class="empty-state"><div class="empty-icon">◫</div><strong>暂无可画像的数据</strong></div>';
    if (!res.columns.length || res.rows.length === 0) {
      return `<div class="scroll-pane profiler-pane"><div class="prof-topline"><span class="prof-stat-pill">输出行数 <b>${fmtInt(res.outputRows)}</b></span><span class="prof-stat-pill">字段 <b>${res.columns.length}</b></span><span class="prof-note">当前节点没有可统计的数据行</span></div><div class="empty-state"><div class="empty-icon">◫</div><strong>当前节点输出 0 行</strong><span>调整过滤条件或连接上游后，字段画像会立即重新扫描全表</span></div></div>`;
    }
    const profiles = res.columns.map(col => profileColumn(col, res.rows));
    const numCount = profiles.filter(p => p.type === 'num').length;
    const textCount = profiles.filter(p => p.type === 'text').length;
    const dateCount = profiles.filter(p => p.type === 'date').length;
    const missingCells = profiles.reduce((sum, p) => sum + p.missing, 0);
    const cards = profiles.map(p => `<div class="prof-card" data-prof-col="${esc(p.col)}">
      <div class="prof-head">
        <div class="prof-col"><span class="type-dot ${p.type}">${p.mark}</span><span class="prof-col-name" title="${esc(p.col)}">${esc(p.col)}</span><span class="type-chip ${p.type}">${p.typeLabel}</span></div>
        <span class="prof-unique">唯一值 <b>${fmtInt(p.unique)}</b></span>
      </div>
      <div class="prof-missing">
        <span class="prof-missing-label" title="缺失 ${p.missing} / ${p.total} 行">缺失 <b>${fmtInt(p.missing)}</b></span>
        <div class="miss-track ${p.missCls}"><i style="width:${p.missingPct.toFixed(1)}%"></i></div>
        <span class="prof-missing-pct ${p.missCls}">${p.missingPct.toFixed(1)}%</span>
      </div>
      ${p.type === 'text' ? (p.catHtml || '<div class="prof-top-cats"></div>') : `<div class="prof-chart-wrap">${p.chartHtml}</div>`}
      <div class="prof-foot"><span>${p.footLeft}</span><span>${p.footRight}</span></div>
    </div>`).join('');
    return `<div class="scroll-pane profiler-pane">
      <div class="prof-topline">
        <span class="prof-stat-pill">节点 <b>${esc(res.name)}</b></span>
        <span class="prof-stat-pill">输出行数 <b>${fmtInt(res.outputRows)}</b></span>
        <span class="prof-stat-pill">字段 <b>${profiles.length}</b></span>
        <span class="prof-stat-pill">数值列 <b>${numCount}</b></span>
        <span class="prof-stat-pill">文本列 <b>${textCount}</b></span>
        <span class="prof-stat-pill">日期列 <b>${dateCount}</b></span>
        <span class="prof-stat-pill">缺失单元格 <b>${fmtInt(missingCells)}</b></span>
        <span class="prof-note">逐列扫描当前节点真实输出 · 数值直方图 / 日期月份分布 / Top 分类</span>
      </div>
      <div class="prof-grid">${cards}</div>
    </div>`;
  }

  /* ------------------------------ DQ audit ------------------------------ */
  const DQ_KEY_COLS = {
    uniqueOrderId: ['order_id'], amountPositive: ['amount'], noMissing: C.CRITICAL_FIELDS,
    isoDate: ['order_date'], amountMax: ['amount'], regionMatched: ['region_code']
  };
  function failedSampleHtml(res, a) {
    const cols = DQ_KEY_COLS[a.key] || [];
    const samples = [];
    for (let i = 0; i < res.rows.length && samples.length < 2; i++) {
      const f = res.metas[i] && res.metas[i].dqFlags ? res.metas[i].dqFlags : {};
      const hitCol = cols.find(c => f[c]);
      if (hitCol) {
        const row = res.rows[i];
        const idv = row.order_id != null && String(row.order_id).trim() !== '' ? String(row.order_id) : `第 ${i + 1} 行`;
        const v = row[hitCol];
        samples.push(`${idv} · ${hitCol}=${v == null || v === '' ? 'NULL' : v}`);
      }
    }
    const base = `${fmtInt(a.failed)} 行未通过「${esc(a.short)}」`;
    return samples.length ? `<div class="audit-failed-detail">${base} · 示例：${esc(samples.join('；'))}</div>` : `<div class="audit-failed-detail">${base}</div>`;
  }
  function countGateFlagged(res) {
    if (!res || !res.dq || res.dq.overallPass) return 0;
    const failedKeys = res.dq.assertions.filter(a => a.enabled && a.passed === false).map(a => a.key);
    const cols = new Set();
    failedKeys.forEach(k => (DQ_KEY_COLS[k] || []).forEach(c => cols.add(c)));
    let count = 0;
    (res.metas || []).forEach(m => {
      const f = m && m.dqFlags ? m.dqFlags : {};
      if (Array.from(cols).some(c => f[c])) count++;
    });
    return count;
  }
  function renderAudit() {
    const gates = state.nodes.filter(n => n.type === 'dq').map(n => ({ node: n, res: state.run.results[n.id] })).filter(g => g.res && g.res.dq);
    if (!gates.length) {
      return `<div class="scroll-pane audit-pane"><div class="empty-state"><div class="empty-icon">✓</div><strong>当前管道还没有 DQ 断言门禁</strong><span>添加 DQ Assert 节点后，可自由开关多条校验规则并生成 PASS / FAIL 质量审计报告</span><button type="button" class="btn btn-primary btn-sm" data-action="add-dq-gate">添加 DQ 断言门禁</button></div></div>`;
    }
    const allAssertions = [];
    gates.forEach(g => g.res.dq.assertions.forEach(a => allAssertions.push(a)));
    const enabled = allAssertions.filter(a => a.enabled);
    const failed = enabled.filter(a => a.passed === false);
    const passedCount = enabled.length - failed.length;
    const overall = enabled.length > 0 && failed.length === 0;
    const weakest = enabled.length ? Math.min(...enabled.map(a => a.passRate)) : 0;
    const failedGates = gates.filter(g => g.res.dq.enabledCount > 0 && !g.res.dq.overallPass).length;
    const flaggedTotal = gates.reduce((sum, g) => sum + countGateFlagged(g.res), 0);
    const kpis = `<div class="audit-kpis">
      <div class="audit-kpi ${overall ? '' : 'bad'}" style="--kc:${overall ? 'var(--accent)' : 'var(--red)'}">
        <div class="audit-kpi-label">总体门禁结论</div>
        <div class="audit-kpi-value">${enabled.length === 0 ? 'OFF' : overall ? 'PASS' : 'FAIL'}<small>${enabled.length === 0 ? '未启用断言' : overall ? '全部启用断言通过' : `${failed.length} 条断言拦截`}</small></div>
      </div>
      <div class="audit-kpi" style="--kc:#367fc0">
        <div class="audit-kpi-label">断言通过数</div>
        <div class="audit-kpi-value">${passedCount} / ${enabled.length}<small>共 ${allAssertions.length} 条规则</small></div>
      </div>
      <div class="audit-kpi" style="--kc:#bfa15a">
        <div class="audit-kpi-label">最弱断言通过率</div>
        <div class="audit-kpi-value">${enabled.length ? weakest.toFixed(2) + '%' : '—'}<small>${gates.length} 个门禁节点</small></div>
      </div>
      <div class="audit-kpi ${flaggedTotal ? 'bad' : ''}" style="--kc:${flaggedTotal ? 'var(--red)' : 'var(--accent)'}">
        <div class="audit-kpi-label">门禁拦截异常行</div>
        <div class="audit-kpi-value">${fmtInt(flaggedTotal)}<small>${flaggedTotal ? '需修复后重新通关' : failedGates ? '存在失败门禁' : '无异常行'}</small></div>
      </div>
    </div>`;
    const gateHtml = gates.map(({ node, res }) => {
      const dq = res.dq;
      const isFail = dq.enabledCount > 0 && !dq.overallPass;
      const verdict = dq.enabledCount === 0 ? 'OFF' : dq.overallPass ? 'PASS' : 'FAIL';
      const rowsHtml = dq.assertions.map(a => {
        const bad = a.enabled && a.passed === false;
        const rate = a.enabled ? a.passRate : 0;
        const stateCls = !a.enabled ? 'off' : a.passed ? 'pass' : 'fail';
        const stateTxt = !a.enabled ? 'OFF' : a.passed ? 'PASS' : 'FAIL';
        return `<tr class="${a.enabled ? '' : 'audit-tr-off'}">
          <td>
            <div class="audit-rule-name">${esc(a.label)}</div>
            <div class="audit-rule-desc">${esc(a.desc)}</div>
            ${bad ? failedSampleHtml(res, a) : ''}
          </td>
          <td class="audit-rate-cell">
            <div class="audit-rate-line ${bad ? 'bad' : ''}">
              <div class="miss-track"><i style="width:${Math.max(0, Math.min(100, rate)).toFixed(1)}%"></i></div>
              <span class="audit-pct">${a.enabled ? rate.toFixed(2) + '%' : '已关闭'}</span>
            </div>
            <div class="audit-rule-desc" style="margin-top:2px">${a.enabled ? `${fmtInt(a.valid)} / ${fmtInt(a.total)} 行通过` : '未参与门禁判定'}</div>
          </td>
          <td class="audit-status-cell"><span class="audit-state-pill ${stateCls}">${stateTxt}</span></td>
          <td style="font-size:9px;color:${bad ? 'var(--red-ink)' : 'var(--muted)'};font-family:var(--mono)">${a.enabled ? (bad ? `${fmtInt(a.failed)} 行失败` : '全部通过') : '—'}</td>
        </tr>`;
      }).join('');
      return `<div class="audit-gate-card ${isFail ? 'fail' : ''}" data-audit-node="${esc(res.id)}">
        <div class="audit-gate-head">
          <span class="audit-verdict">${verdict}</span>
          <div style="min-width:0">
            <div class="audit-gate-title">${esc(res.name)} · 数据质量门禁</div>
            <div class="audit-gate-sub">STEP ${String(getNodeNum(res.id)).padStart(2, '0')} · 全表扫描 ${fmtInt(res.outputRows)} 行 · ${dq.enabledCount} 条启用 / ${dq.assertions.length} 条规则</div>
          </div>
          <div class="audit-gate-score"><b>${dq.enabledCount ? dq.minPassRate.toFixed(2) + '%' : '—'}</b><span>最弱通过率 · ${dq.passedCount}/${dq.enabledCount} PASS</span></div>
          <button type="button" class="btn btn-ghost btn-xs" data-action="audit-view-node" data-node-id="${esc(res.id)}">查看节点</button>
        </div>
        <table class="audit-table">
          <colgroup><col style="width:44%"><col style="width:27%"><col style="width:12%"><col style="width:17%"></colgroup>
          <thead><tr><th>断言规则</th><th>全表通过率</th><th style="text-align:center">结果</th><th>失败规模</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>`;
    }).join('');
    return `<div class="scroll-pane audit-pane">${kpis}${gateHtml}</div>`;
  }

    /* ------------------------------ workbench rendering ------------------------------ */
  function metricHtml(label, value, sub, tone, barColor) {
    return `<div class="metric" style="--mc:${barColor || '#c6d0c9'}"><div class="m-label">${esc(label)}</div><div class="m-value"><b>${esc(value)}</b>${sub ? `<span class="${tone || ''}">${esc(sub)}</span>` : ''}</div></div>`;
  }
  function renderWorkbench() {
    const res = getActiveResult();
    const run = state.run;
    if (!res) {
      els.wbActiveIcon.innerHTML = ''; els.wbActiveName.textContent = '—'; els.wbActiveKind.textContent = '—'; els.wbActivePath.textContent = '';
      els.wbMetrics.innerHTML = ''; els.wbBody.innerHTML = '<div class="empty-state"><strong>暂无可观测数据</strong><span>请先在画布中搭建并运行管道</span></div>';
      return;
    }
    const t = C.TYPES[res.type] || { kind: res.type };
    els.wbActiveIcon.style.setProperty('--nc', typeColor(res.type));
    els.wbActiveIcon.innerHTML = icon(res.type, 13);
    els.wbActiveName.textContent = res.name;
    els.wbActiveKind.textContent = t.kind;
    els.wbActivePath.textContent = `STEP ${String(getNodeNum(res.id)).padStart(2, '0')} / ${String(state.nodes.length).padStart(2, '0')}`;
    const delta = res.delta;
    const deltaText = delta === 0 ? '±0' : (delta > 0 ? `+${fmtInt(delta)}` : fmtInt(delta));
    const deltaTone = delta < 0 ? 'bad' : delta > 0 ? 'good' : '';
    const changeLabel = res.type === 'dq' ? '断言通过率' : res.type === 'source' ? '源表脏数据' : '本步修复单元格';
    let changeValue, changeSub, changeTone, changeColor;
    if (res.type === 'dq') {
      changeValue = res.dq ? `${res.dq.minPassRate.toFixed(2)}%` : '—';
      changeSub = res.dq ? `${res.dq.passedCount}/${res.dq.enabledCount} PASS` : '';
      changeTone = res.dq && res.dq.overallPass ? 'good' : 'bad';
      changeColor = res.dq && res.dq.overallPass ? '#139b78' : '#d24f45';
    } else if (res.type === 'source') {
      changeValue = fmtInt(res.health.breakdown.issueRows);
      changeSub = '行待清洗'; changeTone = 'bad'; changeColor = '#d24f45';
    } else {
      changeValue = fmtInt(res.changesCount);
      changeSub = res.addedColumns.length ? `+${res.addedColumns.length} 列` : '单元格';
      changeTone = res.changesCount ? '' : 'good'; changeColor = '#367fc0';
    }
    els.wbMetrics.innerHTML =
      metricHtml('输出行数', fmtInt(res.outputRows), `输入 ${fmtInt(res.inputRows)}`, '', '#0c8b6c') +
      metricHtml('行数变化', deltaText, delta === 0 ? '保留全部' : (delta < 0 ? '已剔除脏行' : '行数增加'), deltaTone, delta < 0 ? '#d24f45' : '#367fc0') +
      metricHtml(changeLabel, changeValue, changeSub, changeTone, changeColor) +
      metricHtml('本步耗时', fmtMs(res.durationMs), `全链路 ${fmtMs(run.totalMs)}`, '', '#bfa15a');

    els.tabBadgePreview.textContent = `${fmtInt(res.outputRows)} 行`;
    els.tabBadgeFunnel.textContent = `${state.nodes.length} 步`;
    els.tabBadgeProfiler.textContent = `${res.columns.length} 列`;
    const dqNodes = state.nodes.filter(n => n.type === 'dq');
    const dqResults = dqNodes.map(n => run.results[n.id]).filter(r => r && r.dq);
    if (!dqResults.length) {
      els.tabBadgeAudit.textContent = '未配置';
      els.tabBadgeAudit.className = 'tab-badge';
    } else {
      const anyFail = dqResults.some(r => !r.dq.overallPass);
      els.tabBadgeAudit.textContent = anyFail ? 'FAIL' : `${dqResults.length} 门禁`;
      els.tabBadgeAudit.className = `tab-badge ${anyFail ? 'bad' : 'good'}`;
    }
    $$('.tab').forEach(tb => {
      const active = tb.dataset.tab === state.tab;
      tb.classList.toggle('active', active);
      tb.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    els.wbHint.textContent = TAB_HINTS[state.tab] || TAB_HINTS.preview;
    if (state.tab === 'funnel') els.wbBody.innerHTML = renderFunnel();
    else if (state.tab === 'profiler') els.wbBody.innerHTML = renderProfiler();
    else if (state.tab === 'audit') els.wbBody.innerHTML = renderAudit();
    else { state.tab = 'preview'; els.wbBody.innerHTML = renderPreview(); }
  }

  function renderHeader() {
    const run = state.run;
    els.headerRunInfo.textContent = `实时重算 · ${fmtMs(run.totalMs)} · ${state.nodes.length} nodes`;
    $('#btnModePass').classList.toggle('active', state.mode === 'pass');
    $('#btnModeContrast').classList.toggle('active', state.mode === 'contrast');
  }

  /* ------------------------------ graph mutations ------------------------------ */
  function selectNode(id) {
    state.selectedNodeId = id; state.selectedEdgeId = null; state.page = 1; state.search = '';
    renderAll();
  }
  function selectEdge(id) {
    state.selectedEdgeId = id;
    renderAll();
  }
  function deleteSelectedNode() {
    const node = getSelectedNode();
    if (!node) return;
    const incoming = state.edges.find(e => e.to === node.id);
    const outgoing = state.edges.filter(e => e.from === node.id);
    const r = C.deleteNodeFromState(state, node.id);
    if (!r.ok) return;
    state.selectedEdgeId = null;
    state.selectedNodeId = incoming ? incoming.from : (outgoing[0] ? outgoing[0].to : (state.nodes[0]?.id || null));
    state.page = 1;
    recompute();
    toast(`已删除「${node.name}」${r.bridged ? '，前后链路已自动衔接' : ''}`);
  }
  function deleteSelectedEdge() {
    const edge = state.edges.find(e => e.id === state.selectedEdgeId);
    if (!edge) return;
    state.edges = state.edges.filter(e => e.id !== edge.id);
    state.selectedEdgeId = null;
    recompute();
    toast('已删除连线，下游节点可用端口拖拽重新连接');
  }
  function updateEdge(edgeId, from, to) {
    const fn = nodeById(from), tn = nodeById(to);
    if (!fn || !tn) return { ok: false, error: '节点不存在' };
    if (from === to) return { ok: false, error: '不能把节点连接到自身' };
    if (tn.type === 'source') return { ok: false, error: 'Source 数据源节点不能有上游输入' };
    const without = state.edges.filter(e => e.id !== edgeId);
    if (C.wouldCreateCycle(state.nodes, without, from, to)) return { ok: false, error: '检测到环路：该连线会形成循环依赖，已阻止' };
    if (without.some(e => e.from === from && e.to === to)) return { ok: false, error: '这两个节点之间已经存在连线' };
    state.edges = without.filter(e => e.to !== to);
    state.edges.push({ id: edgeId, from, to });
    return { ok: true };
  }
  function addNodeOfType(type) {
    const selected = getSelectedNode();
    const { node, connected, insertedBetween } = C.createNode(state, type, selected ? selected.id : null);
    state.selectedNodeId = node.id; state.selectedEdgeId = null; state.tab = 'preview'; state.page = 1;
    C.autoLayout(state);
    recompute();
    requestAnimationFrame(() => fitView());
    if (insertedBetween) {
      const tn = nodeById(insertedBetween);
      toast(`已插入「${node.name}」，${selected.name} → ${node.name} → ${tn ? tn.name : '下游'}`);
    } else if (connected) toast(`已添加「${node.name}」并连接在「${selected.name}」之后`);
    else toast(`已添加「${node.name}」${type === 'source' ? '（独立数据源）' : '，请连接端口'}`);
  }
  function autoLayoutAndFit() {
    C.autoLayout(state);
    renderDag();
    requestAnimationFrame(() => fitView());
    toast('已按拓扑层级自动排列节点');
  }

  /* ------------------------------ modals: palette ------------------------------ */
  const PALETTE_ORDER = ['source', 'dedup', 'fill', 'clean', 'filter', 'derive', 'join', 'group', 'dq'];
  function closeModal() { els.modalRoot.innerHTML = ''; uploadState = null; }
  function openPalette() {
    const sel = getSelectedNode();
    let context = '未选择节点：将添加一个独立节点，再通过端口连线。';
    if (sel) {
      const hasOut = state.edges.some(e => e.from === sel.id);
      if (sel.type === 'source') context = `当前选中「${sel.name}」：算子会连接到该 Source 之后。`;
      else if (hasOut) { const target = nodeById(state.edges.find(e => e.from === sel.id).to); context = `当前选中「${sel.name}」：新算子将智能插入到它与「${target ? target.name : '下游'}」之间。`; }
      else context = `当前选中「${sel.name}」：新算子将连接在它之后。`;
      if (state.selectedEdgeId) context = '当前选中的是连线；新算子会以最后一个节点为基准追加。';
    }
    const cards = PALETTE_ORDER.map(type => {
      const t = C.TYPES[type];
      return `<button type="button" class="palette-card" data-palette-type="${type}" style="--nc:${typeColor(type)}">
        <span class="palette-icon">${icon(type, 16)}</span>
        <span class="palette-copy"><span class="palette-kind">${esc(t.kind)}</span><div class="palette-name">${esc(t.label)}</div><div class="palette-desc">${esc(t.desc)}</div></span>
      </button>`;
    }).join('');
    els.modalRoot.innerHTML = `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal-card modal-palette" role="dialog" aria-modal="true" aria-labelledby="paletteTitle">
        <div class="modal-head"><div class="modal-head-copy"><div class="modal-title" id="paletteTitle">添加数据算子</div><div class="modal-sub">9 类真实算子，添加后立即接入全链路拓扑并重新计算当前脏数据。</div></div><button type="button" class="modal-close" data-modal-close aria-label="关闭">×</button></div>
        <div class="modal-body">
          <div class="palette-context"><span>＋</span><span>${esc(context)}</span></div>
          <div class="palette-grid">${cards}</div>
        </div>
      </div>
    </div>`;
    requestAnimationFrame(() => { const first = els.modalRoot.querySelector('.palette-card'); if (first) first.focus(); });
  }

  /* ------------------------------ events: DAG pointer interactions ------------------------------ */
  let interactionCleanup = null;
  function worldPointFromEvent(ev) {
    const rect = els.dagViewport.getBoundingClientRect();
    return { x: (ev.clientX - rect.left - state.view.x) / state.view.scale, y: (ev.clientY - rect.top - state.view.y) / state.view.scale };
  }
  function beginNodeDrag(e, nodeEl) {
    if (e.button !== 0) return;
    const node = nodeById(nodeEl.dataset.nodeId);
    if (!node) return;
    const start = { x: e.clientX, y: e.clientY, ox: node.x, oy: node.y };
    const prevNodeId = state.selectedNodeId;
    const changedSelection = prevNodeId !== node.id || state.selectedEdgeId;
    if (changedSelection) {
      $$('.dag-node.selected', els.nodeLayer).forEach(el => el.classList.remove('selected'));
      nodeEl.classList.add('selected');
      state.selectedNodeId = node.id; state.selectedEdgeId = null; state.page = 1;
    }
    let moved = false;
    const move = (ev) => {
      const dx = (ev.clientX - start.x) / state.view.scale, dy = (ev.clientY - start.y) / state.view.scale;
      if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 4) {
        moved = true; nodeEl.classList.add('dragging'); els.dagViewport.classList.add('panning'); hideTooltip();
      }
      if (!moved) return;
      node.x = Math.round((start.ox + dx) / 2) * 2;
      node.y = Math.round((start.oy + dy) / 2) * 2;
      nodeEl.style.left = `${node.x}px`; nodeEl.style.top = `${node.y}px`;
      renderEdgesOnly();
    };
    const up = () => {
      cleanup();
      nodeEl.classList.remove('dragging'); els.dagViewport.classList.remove('panning');
      if (moved) { renderAll(); }
      else if (changedSelection) { renderAll(); }
    };
    const cleanup = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); interactionCleanup = null; };
    interactionCleanup = cleanup;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
    window.addEventListener('pointercancel', up, { once: true });
  }
  function beginPan(e) {
    if (e.button !== 0 && e.button !== 1) return;
    const start = { x: e.clientX, y: e.clientY, vx: state.view.x, vy: state.view.y };
    els.dagViewport.classList.add('panning'); hideTooltip();
    const move = (ev) => { state.view.x = start.vx + ev.clientX - start.x; state.view.y = start.vy + ev.clientY - start.y; applyView(); };
    const up = () => { cleanup(); els.dagViewport.classList.remove('panning'); };
    const cleanup = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); interactionCleanup = null; };
    interactionCleanup = cleanup;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
    window.addEventListener('pointercancel', up, { once: true });
  }
  function beginConnect(e, portEl) {
    e.stopPropagation(); e.preventDefault();
    const dir = portEl.dataset.port, anchorId = portEl.dataset.nodeId;
    const anchorNode = nodeById(anchorId);
    if (!anchorNode) return;
    els.dagViewport.classList.add('connecting'); hideTooltip();
    let hoverNodeId = null, hoverValid = false, hoverReason = '';
    const clearHover = () => {
      $$('.dag-node.edge-target', els.nodeLayer).forEach(n => n.classList.remove('edge-target'));
      $$('.port.port-hint', els.nodeLayer).forEach(p => p.classList.remove('port-hint'));
    };
    const evaluate = (fromId, toId) => {
      if (!fromId || !toId) return { valid: false, reason: '拖到目标节点上松开' };
      if (fromId === toId) return { valid: false, reason: '不能连接节点自身' };
      const fn = nodeById(fromId), tn = nodeById(toId);
      if (!fn || !tn) return { valid: false, reason: '目标无效' };
      if (tn.type === 'source') return { valid: false, reason: 'Source 不能作为下游输入' };
      if (C.wouldCreateCycle(state.nodes, state.edges, fromId, toId)) return { valid: false, reason: '环路会被阻止' };
      return { valid: true, reason: '' };
    };
    const move = (ev) => {
      const wp = worldPointFromEvent(ev);
      const under = document.elementFromPoint(ev.clientX, ev.clientY);
      const nodeEl = under ? under.closest('.dag-node') : null;
      const nextHover = nodeEl ? nodeEl.dataset.nodeId : null;
      if (nextHover !== hoverNodeId) {
        hoverNodeId = nextHover; clearHover();
        if (hoverNodeId) {
          const fromId = dir === 'out' ? anchorId : hoverNodeId;
          const toId = dir === 'out' ? hoverNodeId : anchorId;
          const check = evaluate(fromId, toId);
          hoverValid = check.valid; hoverReason = check.reason;
          if (hoverValid) {
            const hn = nodeById(hoverNodeId); if (hn) nodeEl.classList.add('edge-target');
            const targetPort = nodeEl.querySelector(dir === 'out' ? '.port-in' : '.port-out');
            if (targetPort) targetPort.classList.add('port-hint');
          }
        } else { hoverValid = false; hoverReason = ''; }
      }
      let a, b;
      if (dir === 'out') {
        a = portPoint(anchorNode, 'out');
        const hn = hoverNodeId ? nodeById(hoverNodeId) : null;
        b = hn ? portPoint(hn, 'in') : wp;
      } else {
        b = portPoint(anchorNode, 'in');
        const hn = hoverNodeId ? nodeById(hoverNodeId) : null;
        a = hn ? portPoint(hn, 'out') : wp;
      }
      const g = edgePath(a, b);
      const bad = hoverNodeId && !hoverValid;
      els.tempEdgeLayer.innerHTML = `<path class="edge-draft ${bad ? 'invalid' : ''}" d="${g.d}" marker-end="url(#arrowDraft)"></path>`;
    };
    const up = (ev) => {
      const under = document.elementFromPoint(ev.clientX, ev.clientY);
      const nodeEl = under ? under.closest('.dag-node') : null;
      const dropId = nodeEl ? nodeEl.dataset.nodeId : null;
      const fromId = dir === 'out' ? anchorId : dropId;
      const toId = dir === 'out' ? dropId : anchorId;
      let error = '';
      if (dropId) {
        const check = evaluate(fromId, toId);
        if (!check.valid) error = check.reason;
        else {
          const existing = state.edges.find(ee => ee.from === fromId && ee.to === toId);
          if (existing) { state.selectedEdgeId = existing.id; state.selectedNodeId = fromId; recompute(); }
          else {
            const r = C.connectEdge(state, fromId, toId);
            if (r.ok) {
              state.selectedEdgeId = r.edge.id;
              state.selectedNodeId = fromId;
              recompute();
              const fn = nodeById(fromId), tn = nodeById(toId);
              toast(`已重连 ${fn.name} → ${tn.name}，下游输入已替换并重算`);
            } else error = r.error;
          }
        }
      } else if (hoverNodeId) error = hoverReason;
      clearHover(); els.tempEdgeLayer.innerHTML = '';
      els.dagViewport.classList.remove('connecting');
      cleanup();
      if (error) toast(error, 'error');
    };
    const cleanup = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); interactionCleanup = null; };
    interactionCleanup = cleanup;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
    window.addEventListener('pointercancel', up, { once: true });
  }

  /* ------------------------------ events: config ------------------------------ */
  function handleCfgSelect(el) {
    const node = getSelectedNode();
    const key = el.dataset.cfg;
    if (!node && !key.startsWith('edge-')) return;
    if (key === 'edge-from' || key === 'edge-to') {
      const edge = state.edges.find(e => e.id === state.selectedEdgeId);
      if (!edge) return;
      const from = key === 'edge-from' ? el.value : edge.from;
      const to = key === 'edge-to' ? el.value : edge.to;
      const r = updateEdge(edge.id, from, to);
      if (!r.ok) { toast(r.error, 'error'); renderConfig(); return; }
      recompute();
      toast('连线已更新，拓扑与结果已实时重算');
      return;
    }
    const cfg = node.config;
    const idx = Number(el.dataset.index);
    switch (key) {
      case 'source-table': cfg.table = el.value; recompute(); toast(`数据源已切换为 ${el.value}`); break;
      case 'fill-mode': {
        const col = el.dataset.col; cfg.rules = cfg.rules || {}; cfg.rules[col] = Object.assign({ mode: 'ignore', value: '' }, cfg.rules[col], { mode: el.value });
        if (el.value === 'default' && cfg.rules[col].value == null) cfg.rules[col].value = '';
        recompute(); break;
      }
      case 'clean-case-field': cfg.caseField = el.value; recompute(); break;
      case 'clean-date-field': cfg.dateField = el.value; recompute(); break;
      case 'filter-field': cfg.conditions[idx].field = el.value; recompute(); break;
      case 'filter-op': cfg.conditions[idx].op = el.value; recompute(); break;
      case 'join-right': {
        cfg.rightTable = el.value; const rt = state.tables[el.value];
        cfg.rightKey = rt && rt.columns.includes('region_code') ? 'region_code' : (rt && rt.columns[0]) || '';
        recompute(); break;
      }
      case 'join-left-key': cfg.leftKey = el.value; recompute(); break;
      case 'join-right-key': cfg.rightKey = el.value; recompute(); break;
      case 'agg-fn': {
        const agg = cfg.aggs[idx]; agg.fn = el.value;
        if (agg.fn !== 'COUNT' && agg.field === '*') { const cols = upstreamColumnsOf(node, state.run.results[node.id]); agg.field = cols[0] || 'order_id'; }
        recompute(); break;
      }
      case 'agg-field': cfg.aggs[idx].field = el.value; recompute(); break;
      default: break;
    }
  }
  function handleCfgText(el) {
    const node = getSelectedNode();
    if (!node) return;
    const cfg = node.config, key = el.dataset.cfg, idx = Number(el.dataset.index);
    switch (key) {
      case 'node-name': node.name = el.value; recompute({ config: false }); break;
      case 'fill-default': {
        const col = el.dataset.col; cfg.rules = cfg.rules || {};
        cfg.rules[col] = Object.assign({ mode: 'default', value: '' }, cfg.rules[col], { value: el.value });
        recompute({ config: false }); break;
      }
      case 'filter-value': cfg.conditions[idx].value = el.value; recompute({ config: false }); syncConfigLive(); break;
      case 'derive-name': cfg.columns[idx].name = el.value; recompute({ config: false }); refreshDeriveFeedback(); break;
      case 'derive-expr': cfg.columns[idx].expr = el.value; recompute({ config: false }); refreshDeriveFeedback(); break;
      case 'agg-alias': cfg.aggs[idx].alias = el.value; recompute({ config: false }); break;
      default: break;
    }
  }
  function handleConfigClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'open-upload') {
      if (typeof openUploadModal === 'function') openUploadModal(btn.dataset.target || null);
      return;
    }
    if (action === 'delete-edge') { deleteSelectedEdge(); return; }
    if (action === 'edge-reconnect') return;
    const node = getSelectedNode();
    if (!node) return;
    const cfg = node.config;
    const res = state.run.results[node.id];
    const inCols = upstreamColumnsOf(node, res);
    const formCols = inCols.length ? inCols : FALLBACK_COLS;
    const idx = Number(btn.dataset.index), col = btn.dataset.col, value = btn.dataset.value;
    switch (action) {
      case 'delete-node': deleteSelectedNode(); break;
      case 'toggle-key': {
        cfg.keys = cfg.keys || [];
        const i = cfg.keys.indexOf(col);
        if (i >= 0) { if (cfg.keys.length === 1) { toast('至少保留一个去重主键', 'warn'); return; } cfg.keys.splice(i, 1); }
        else cfg.keys.push(col);
        recompute(); break;
      }
      case 'set-keep': cfg.keep = value === 'last' ? 'last' : 'first'; recompute(); break;
      case 'toggle-cfg': cfg[btn.dataset.key] = !(cfg[btn.dataset.key] !== false); recompute(); break;
      case 'set-case-mode': cfg.caseMode = value; recompute(); break;
      case 'set-filter-logic': cfg.logic = value === 'OR' ? 'OR' : 'AND'; recompute(); break;
      case 'add-condition': cfg.conditions = cfg.conditions || []; cfg.conditions.push({ field: formCols[0] || 'order_id', op: '==', value: '' }); recompute(); break;
      case 'remove-condition': cfg.conditions.splice(idx, 1); recompute(); break;
      case 'add-derive': {
        cfg.columns = cfg.columns || [];
        const n = cfg.columns.length + 1;
        cfg.columns.push({ name: `metric_${n}`, expr: formCols.includes('amount') ? 'ROUND(amount * 0.1, 2)' : '1' });
        recompute();
        const inputs = $$('[data-cfg="derive-expr"]', els.configPanel); if (inputs.length) { const last = inputs[inputs.length - 1]; last.focus(); last.select(); }
        break;
      }
      case 'remove-derive': cfg.columns.splice(idx, 1); recompute(); break;
      case 'toggle-dq': {
        const key = btn.dataset.key; cfg.assertions = cfg.assertions || C.defaultAssertions();
        cfg.assertions[key] = !cfg.assertions[key];
        if (key === 'amountMax') state.mode = cfg.assertions.amountMax ? 'contrast' : 'pass';
        recompute();
        if (key === 'amountMax') toast(cfg.assertions.amountMax ? '已开启大额风控门禁 · 故障对照' : '已关闭大额风控门禁 · 全绿通关', cfg.assertions.amountMax ? 'warn' : '');
        break;
      }
      case 'set-join-type': cfg.type = value === 'inner' ? 'inner' : 'left'; recompute(); break;
      case 'toggle-group-field': {
        cfg.groupBy = cfg.groupBy || [];
        const i = cfg.groupBy.indexOf(value);
        if (i >= 0) { if (cfg.groupBy.length === 1) { toast('至少保留一个分组字段', 'warn'); return; } cfg.groupBy.splice(i, 1); }
        else cfg.groupBy.push(value);
        recompute(); break;
      }
      case 'add-agg': {
        cfg.aggs = cfg.aggs || [];
        cfg.aggs.push({ fn: 'COUNT', field: formCols[0] || '*', alias: `agg_${cfg.aggs.length + 1}` });
        recompute(); break;
      }
      case 'remove-agg': cfg.aggs.splice(idx, 1); recompute(); break;
      default: break;
    }
  }
  function setMode(mode) {
    state.mode = mode === 'contrast' ? 'contrast' : 'pass';
    const on = state.mode === 'contrast';
    let foundDq = false;
    state.nodes.filter(n => n.type === 'dq').forEach(n => {
      n.config.assertions = n.config.assertions || C.defaultAssertions();
      n.config.assertions.amountMax = on; foundDq = true;
    });
    recompute();
    if (!foundDq) toast('当前管道没有 DQ 门禁节点；模式已切换，可添加 DQ Assert 使用', 'warn');
    else toast(on ? '故障对照：开启大额风控断言，DQ 门禁将实时暴露异常' : '全绿通关：关闭大额风控断言，4 项核心门禁全部 PASS', on ? 'warn' : '');
  }
  function resetDemo() {
    closeModal();
    if (interactionCleanup) { interactionCleanup(); interactionCleanup = null; }
    const fresh = C.generateDemoTables(), pipe = C.makeDefaultPipeline();
    state.tables = fresh; state.nodes = pipe.nodes; state.edges = pipe.edges;
    state.selectedNodeId = 'clean'; state.selectedEdgeId = null; state.tab = 'preview'; state.page = 1; state.pageSize = 10; state.search = '';
    state.mode = 'pass'; state.page = 1;
    recompute();
    requestAnimationFrame(() => fitView());
    toast('已恢复 7 节点演示管道与 300 行脏数据源');
  }

  /* ------------------------------ downloads & quality report ------------------------------ */
  function downloadTextFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function buildQualityReport() {
    const run = state.run, finalRes = C.getFinalOutput(run);
    const nodes = run.order.map(id => {
      const n = nodeById(id), r = run.results[id];
      if (!n || !r) return null;
      return {
        id: n.id, name: n.name, type: n.type,
        kind: (C.TYPES[n.type] || {}).kind || n.type,
        label: (C.TYPES[n.type] || {}).label || n.type,
        config: C.clone(n.config),
        inputRows: r.inputRows, outputRows: r.outputRows, delta: r.delta,
        retentionPct: r.retention,
        durationMs: Number(Number(r.durationMs || 0).toFixed(3)),
        health: { level: r.health.level, label: r.health.label, details: r.health.details, breakdown: C.clone(r.health.breakdown || {}) },
        stats: C.clone(r.stats || {})
      };
    }).filter(Boolean);
    const gates = state.nodes.filter(n => n.type === 'dq').map(n => run.results[n.id]).filter(r => r && r.dq);
    const assertions = [];
    gates.forEach(g => {
      g.dq.assertions.forEach(a => {
        const cols = DQ_KEY_COLS[a.key] || [];
        const failedSamples = [];
        if (a.enabled && a.passed === false) {
          for (let i = 0; i < g.rows.length && failedSamples.length < 5; i++) {
            const f = g.metas[i] && g.metas[i].dqFlags ? g.metas[i].dqFlags : {};
            const hitCol = cols.find(c => f[c]);
            if (!hitCol) continue;
            const row = g.rows[i];
            failedSamples.push({
              rowNumber: i + 1,
              orderId: row.order_id === undefined ? null : row.order_id,
              column: hitCol,
              value: row[hitCol] === undefined ? null : row[hitCol],
              reason: f[hitCol]
            });
          }
        }
        assertions.push({
          nodeId: g.id, nodeName: g.name, key: a.key, label: a.label, short: a.short, description: a.desc,
          enabled: a.enabled,
          status: !a.enabled ? 'OFF' : a.passed ? 'PASS' : 'FAIL',
          passed: a.passed, passRatePct: a.passRate,
          validRows: a.valid, totalRows: a.total, failedRows: a.failed,
          failedSamples
        });
      });
    });
    const enabled = assertions.filter(a => a.enabled);
    const failed = enabled.filter(a => a.status === 'FAIL');
    const firstSource = state.nodes.find(n => n.type === 'source');
    const sourceRes = firstSource ? run.results[firstSource.id] : null;
    const summary = {
      overallStatus: enabled.length === 0 ? 'NO_ASSERTIONS' : failed.length === 0 ? 'PASS' : 'FAIL',
      overallPass: enabled.length > 0 && failed.length === 0,
      gateNodes: gates.length,
      totalAssertions: assertions.length,
      enabledAssertions: enabled.length,
      passedAssertions: enabled.length - failed.length,
      failedAssertions: failed.length,
      weakestPassRatePct: enabled.length ? Math.min(...enabled.map(a => a.passRatePct)) : null,
      sourceRows: sourceRes ? sourceRes.outputRows : 0,
      finalNodeId: run.finalNodeId || null,
      finalNodeName: finalRes ? finalRes.name : null,
      finalRows: finalRes ? finalRes.outputRows : 0,
      finalColumns: finalRes ? finalRes.columns.slice() : []
    };
    const sourceTables = {};
    Object.keys(state.tables).forEach(key => {
      const t = state.tables[key];
      sourceTables[key] = {
        label: t.label || key, source: t.source || 'builtin', fileName: t.fileName || null,
        rowCount: t.rows.length, columns: t.columns.slice()
      };
    });
    return {
      reportType: 'DataPipe Studio Quality Report',
      schemaVersion: '1.0',
      generatedAt: new Date().toISOString(),
      summary,
      assertions,
      pipeline: {
        name: '订单清洗主线',
        nodeCount: state.nodes.length,
        edgeCount: state.edges.length,
        executionOrder: run.order.slice(),
        totalDurationMs: Number(Number(run.totalMs || 0).toFixed(3)),
        nodes,
        edges: state.edges.map(e => ({ id: e.id, from: e.from, to: e.to }))
      },
      sourceTables
    };
  }
  function exportCsv() {
    if (!state.run || state.run.hasCycle) { toast('当前拓扑存在环路，无法导出成品 CSV', 'error'); return null; }
    const finalRes = C.getFinalOutput(state.run);
    if (!finalRes || !finalRes.columns.length) { toast('当前管道没有可导出的终端输出表', 'error'); return null; }
    const csv = C.serializeCSV(finalRes.columns, finalRes.rows);
    const filename = 'datapipe-clean-orders.csv';
    downloadTextFile(filename, csv, 'text/csv;charset=utf-8');
    toast(`已导出成品 CSV · ${fmtInt(finalRes.outputRows)} 行 × ${finalRes.columns.length} 列（UTF-8 BOM）`);
    return { filename, content: csv, rows: finalRes.outputRows, columns: finalRes.columns.slice() };
  }
  function exportJson() {
    if (!state.run || state.run.hasCycle) { toast('当前拓扑存在环路，无法导出质量报告', 'error'); return null; }
    const report = buildQualityReport();
    const filename = 'datapipe-quality-report.json';
    downloadTextFile(filename, JSON.stringify(report, null, 2), 'application/json;charset=utf-8');
    const s = report.summary;
    toast(`已导出质量报告 JSON · 门禁 ${s.overallStatus} · ${s.passedAssertions}/${s.enabledAssertions} 条断言通过`);
    return report;
  }

  /* ------------------------------ local CSV upload ------------------------------ */
  function readFileText(file) {
    if (file && typeof file.text === 'function') return file.text();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result == null ? '' : reader.result));
      reader.onerror = () => reject(new Error('文件读取失败'));
      reader.readAsText(file, 'utf-8');
    });
  }
  function openUploadModal(targetTable) {
    if (state.run && state.run.hasCycle) { toast('请先修复拓扑环路，再替换源表', 'error'); return; }
    const sel = getSelectedNode();
    let target = targetTable || (sel && sel.type === 'source' ? sel.config.table : null);
    if (!target || !state.tables[target]) target = Object.keys(state.tables)[0] || 'raw_orders';
    uploadState = { target, fileName: '', columns: [], rows: [], error: '', seq: 0 };
    renderUploadModal();
    requestAnimationFrame(() => { const dz = document.getElementById('csvDropzone'); if (dz) dz.focus(); });
  }
  function renderUploadModal() {
    if (!uploadState) return;
    const u = uploadState;
    const names = Object.keys(state.tables);
    const old = state.tables[u.target];
    const targetsHtml = names.map(name => {
      const t = state.tables[name];
      return `<button type="button" class="upload-target ${name === u.target ? 'on' : ''}" data-upload-target="${esc(name)}" role="radio" aria-checked="${name === u.target}">
        <span class="upload-radio"></span>
        <span style="min-width:0"><span class="upload-target-name">${esc(t.label || name)}</span><div class="upload-target-meta">${esc(name)} · ${fmtInt(t.rows.length)} 行 × ${t.columns.length} 列${t.source === 'upload' ? ' · 已上传' : ''}</div></span>
      </button>`;
    }).join('');
    const hasData = u.columns.length > 0 && u.rows.length > 0 && !u.error;
    let previewHtml = '';
    if (hasData) {
      const previewRows = u.rows.slice(0, 5);
      previewHtml = `<div class="upload-result">
        <div class="upload-result-head"><span>解析成功 · <b>${esc(u.fileName)}</b></span><span><b>${fmtInt(u.rows.length)}</b> 行 × <b>${u.columns.length}</b> 列</span></div>
        <div class="upload-preview-wrap"><table class="upload-preview-table">
          <thead><tr>${u.columns.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>
          <tbody>${previewRows.map(row => `<tr>${u.columns.map(c => { const v = row[c]; return `<td title="${esc(v)}">${v === '' || v == null ? '<span class="null-val">NULL</span>' : esc(v)}</td>`; }).join('')}</tr>`).join('')}</tbody>
        </table></div>
      </div>`;
    }
    els.modalRoot.innerHTML = `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal-card modal-upload" role="dialog" aria-modal="true" aria-labelledby="uploadTitle">
        <div class="modal-head">
          <div class="modal-head-copy"><div class="modal-title" id="uploadTitle">上传本地 CSV 替换源表</div><div class="modal-sub">纯原生手写 CSV 解析器：兼容 UTF-8 / BOM、双引号转义、字段内换行与逗号；首行作为表头。替换后全链路立即重新逐行计算。</div></div>
          <button type="button" class="modal-close" data-modal-close aria-label="关闭">×</button>
        </div>
        <div class="modal-body">
          <div class="upload-section-label">1 · 选择要替换的源表</div>
          <div class="upload-targets" role="radiogroup" aria-label="选择要替换的源表">${targetsHtml}</div>
          <div class="upload-section-label">2 · 选择本地 CSV 文件</div>
          <label class="dropzone" id="csvDropzone" for="csvFileInput" tabindex="0">
            <span class="dz-icon"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg></span>
            <strong>${u.fileName ? esc(u.fileName) : '点击选择 CSV 文件，或将文件拖拽到此处'}</strong>
            <span>${u.fileName ? '点击可重新选择文件 · 解析结果实时预览在下方' : '支持 .csv 文件 · 单文件不超过 8 MB · 解析后先预览再确认替换'}</span>
            <input type="file" id="csvFileInput" accept=".csv,text/csv,text/plain">
          </label>
          ${u.error ? `<div class="upload-error">${esc(u.error)}</div>` : ''}
          ${previewHtml}
          <p class="field-note">${old ? `当前 <code>${esc(u.target)}</code> 为 ${fmtInt(old.rows.length)} 行 × ${old.columns.length} 列；确认后将整体替换为上传文件的数据与列结构，可随时用「重置示例」恢复内置脏数据。` : ''}</p>
        </div>
        <div class="modal-foot">
          <div class="modal-foot-note">${hasData ? `即将替换 <b>${esc(u.target)}</b>：${fmtInt(u.rows.length)} 行 × ${u.columns.length} 列，并立即重算所有节点、漏斗与质量审计。` : `请选择要替换的源表 <b>${esc(u.target)}</b> 与有效 CSV 文件。`}</div>
          <div class="modal-foot-btns">
            <button type="button" class="btn btn-ghost btn-sm" data-modal-close>取消</button>
            <button type="button" class="btn btn-primary btn-sm" id="btnConfirmUpload" data-action="confirm-upload" ${hasData ? '' : 'disabled'}>${hasData ? '确认替换并重算' : '等待有效 CSV'}</button>
          </div>
        </div>
      </div>
    </div>`;
  }
  function handleUploadFile(file) {
    if (!uploadState || !file) return;
    const seq = (uploadState.seq || 0) + 1;
    uploadState.seq = seq;
    uploadState.fileName = file.name || 'upload.csv';
    uploadState.error = ''; uploadState.columns = []; uploadState.rows = [];
    if (!/\.csv$/i.test(file.name || '')) {
      uploadState.error = `仅支持 .csv 文件（当前为 ${file.name || '未知文件'}）`;
      renderUploadModal(); return;
    }
    if (file.size > 8 * 1024 * 1024) {
      uploadState.error = 'CSV 文件超过 8 MB 上限，请拆分后再上传';
      renderUploadModal(); return;
    }
    renderUploadModal();
    readFileText(file).then(text => {
      if (!uploadState || uploadState.seq !== seq) return;
      try {
        const parsed = C.parseCSV(text);
        uploadState.columns = parsed.columns;
        uploadState.rows = parsed.rows;
        uploadState.error = '';
      } catch (err) {
        uploadState.columns = []; uploadState.rows = [];
        uploadState.error = err && err.message ? err.message : 'CSV 解析失败';
      }
      renderUploadModal();
    }).catch(err => {
      if (!uploadState || uploadState.seq !== seq) return;
      uploadState.columns = []; uploadState.rows = [];
      uploadState.error = `文件读取失败：${err && err.message ? err.message : '未知错误'}`;
      renderUploadModal();
    });
  }
  function confirmUpload() {
    if (!uploadState) return;
    const u = uploadState;
    if (!u.columns.length || !u.rows.length || u.error) { toast('请先选择并成功解析一个有效 CSV 文件', 'error'); return; }
    const target = u.target, old = state.tables[target];
    if (!old) { toast('目标源表不存在', 'error'); return; }
    const newTable = {
      name: target,
      label: old.label || target,
      source: 'upload',
      fileName: u.fileName,
      note: `本地 CSV 上传替换 · 原始 ${fmtInt(u.rows.length)} 行`,
      columns: u.columns.slice(),
      rows: u.rows.map(r => Object.assign({}, r))
    };
    state.tables[target] = newTable;
    const sel = getSelectedNode();
    let srcNode = (sel && sel.type === 'source' && sel.config.table === target) ? sel : state.nodes.find(n => n.type === 'source' && n.config.table === target);
    if (!srcNode) srcNode = state.nodes.find(n => n.type === 'source') || null;
    if (srcNode) state.selectedNodeId = srcNode.id;
    state.selectedEdgeId = null;
    state.tab = 'preview'; state.page = 1; state.search = '';
    closeModal();
    recompute();
    requestAnimationFrame(() => fitView());
    toast(`已用 ${u.fileName} 替换 ${target} · ${fmtInt(newTable.rows.length)} 行，全链路已重算`);
  }

  /* ------------------------------ global event wiring ------------------------------ */
  function bindEvents() {
    // DAG pointerdown: edge select, port connect, node drag, background pan
    els.dagViewport.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.button !== 1) return;
      if (e.target.closest('.zoom-box')) return;
      const edgeTarget = e.target.closest('[data-edge-id]');
      if (edgeTarget) { e.preventDefault(); selectEdge(edgeTarget.getAttribute('data-edge-id')); return; }
      const portEl = e.target.closest('.port');
      if (portEl) { beginConnect(e, portEl); return; }
      const nodeEl = e.target.closest('.dag-node');
      if (nodeEl) { e.preventDefault(); beginNodeDrag(e, nodeEl); return; }
      beginPan(e);
    });
    els.nodeLayer.addEventListener('click', (e) => {
      // pointerdown handles drag/selection; click kept for keyboard-generated clicks and screen readers
      if (e.detail === 0) { const n = e.target.closest('.dag-node'); if (n) selectNode(n.dataset.nodeId); }
    });
    els.nodeLayer.addEventListener('keydown', (e) => {
      const n = e.target.closest('.dag-node');
      if (n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); selectNode(n.dataset.nodeId); }
    });
    els.dagViewport.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = els.dagViewport.getBoundingClientRect();
      const cx = e.clientX - rect.left, cy = e.clientY - rect.top;
      const factor = Math.exp(-e.deltaY * 0.0012);
      zoomAt(cx, cy, state.view.scale * factor);
    }, { passive: false });

    $('#zoomIn').addEventListener('click', () => { const r = els.dagViewport.getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, state.view.scale * 1.14); });
    $('#zoomOut').addEventListener('click', () => { const r = els.dagViewport.getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, state.view.scale / 1.14); });
    $('#btnFit').addEventListener('click', fitView);
    $('#btnAutoLayout').addEventListener('click', autoLayoutAndFit);
    $('#btnAddNode').addEventListener('click', openPalette);
    $('#btnReset').addEventListener('click', resetDemo);
    $('#btnModePass').addEventListener('click', () => setMode('pass'));
    $('#btnModeContrast').addEventListener('click', () => setMode('contrast'));
    $('#btnUpload').addEventListener('click', () => {
      const sel = getSelectedNode();
      openUploadModal(sel && sel.type === 'source' ? sel.config.table : null);
    });
    $('#btnExportCsv').addEventListener('click', exportCsv);
    $('#btnExportJson').addEventListener('click', exportJson);

    // Palette + upload modal delegation
    els.modalRoot.addEventListener('click', (e) => {
      if (e.target.closest('[data-modal-close]')) { closeModal(); return; }
      const uploadTarget = e.target.closest('[data-upload-target]');
      if (uploadTarget && uploadState) {
        const nt = uploadTarget.dataset.uploadTarget;
        if (state.tables[nt] && nt !== uploadState.target) {
          uploadState.target = nt; uploadState.fileName = ''; uploadState.columns = []; uploadState.rows = []; uploadState.error = '';
          uploadState.seq = (uploadState.seq || 0) + 1;
          renderUploadModal();
        }
        return;
      }
      if (e.target.closest('[data-action="confirm-upload"]')) { confirmUpload(); return; }
      const backdrop = e.target.closest('[data-modal-backdrop]');
      if (backdrop && e.target === backdrop) { closeModal(); return; }
      const card = e.target.closest('[data-palette-type]');
      if (card) { closeModal(); addNodeOfType(card.dataset.paletteType); }
    });
    els.modalRoot.addEventListener('change', (e) => {
      if (e.target && e.target.id === 'csvFileInput') {
        const file = e.target.files && e.target.files[0];
        handleUploadFile(file);
      }
    });
    els.modalRoot.addEventListener('keydown', (e) => {
      const dz = e.target.closest ? e.target.closest('#csvDropzone') : null;
      if (dz && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        const input = document.getElementById('csvFileInput');
        if (input) input.click();
      }
    });
    els.modalRoot.addEventListener('dragover', (e) => {
      const dz = e.target.closest ? e.target.closest('#csvDropzone') : null;
      if (!dz) return;
      e.preventDefault();
      dz.classList.add('dragover');
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    });
    els.modalRoot.addEventListener('dragleave', (e) => {
      const dz = e.target.closest ? e.target.closest('#csvDropzone') : null;
      if (!dz) return;
      if (!dz.contains(e.relatedTarget)) dz.classList.remove('dragover');
    });
    els.modalRoot.addEventListener('drop', (e) => {
      const dz = e.target.closest ? e.target.closest('#csvDropzone') : null;
      if (!dz) return;
      e.preventDefault();
      dz.classList.remove('dragover');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handleUploadFile(file);
    });

    // Config panel events
    els.configPanel.addEventListener('click', handleConfigClick);
    els.configPanel.addEventListener('input', (e) => { const el = e.target.closest('[data-cfg]'); if (el && el.tagName === 'INPUT') handleCfgText(el); });
    els.configPanel.addEventListener('change', (e) => { const el = e.target.closest('[data-cfg]'); if (el && el.tagName === 'SELECT') handleCfgSelect(el); });

    // Tabs
    $$('.tab').forEach(tb => tb.addEventListener('click', () => { hideTooltip(); state.tab = tb.dataset.tab; renderWorkbench(); }));

    // Workbench interactions: pagination, search, funnel rows, audit actions
    els.wbBody.addEventListener('click', (e) => {
      const actionBtn = e.target.closest('[data-action]');
      if (actionBtn) {
        const act = actionBtn.dataset.action;
        if (act === 'clear-search') {
          state.search = ''; state.page = 1; renderWorkbench();
          const input = $('#previewSearch'); if (input) input.focus();
          return;
        }
        if (act === 'audit-view-node') {
          const id = actionBtn.dataset.nodeId;
          if (id && nodeById(id)) { state.tab = 'preview'; selectNode(id); }
          return;
        }
        if (act === 'add-dq-gate') {
          const finalRes = C.getFinalOutput(state.run);
          if (finalRes) state.selectedNodeId = finalRes.id;
          addNodeOfType('dq');
          return;
        }
      }
      const goto = e.target.closest('[data-goto-tab]');
      if (goto) {
        const tab = goto.dataset.gotoTab;
        if (['preview', 'funnel', 'profiler', 'audit'].includes(tab)) { hideTooltip(); state.tab = tab; renderWorkbench(); }
        return;
      }
      const fnRow = e.target.closest('[data-funnel-node]');
      if (fnRow) { const id = fnRow.dataset.funnelNode; if (nodeById(id)) selectNode(id); return; }
      const btn = e.target.closest('[data-page]');
      if (!btn || btn.disabled) return;
      const v = btn.dataset.page, res = getActiveResult(); if (!res) return;
      const ql = state.search.trim().toLowerCase();
      let rowCount = res.rows.length;
      if (ql) {
        rowCount = 0;
        res.rows.forEach(row => {
          if (res.columns.some(c => { const val = row[c]; return C.isMissingVal(val) ? 'null'.includes(ql) : String(val).toLowerCase().includes(ql); })) rowCount++;
        });
      }
      const pages = Math.max(1, Math.ceil(rowCount / state.pageSize));
      if (v === 'prev') state.page = Math.max(1, state.page - 1);
      else if (v === 'next') state.page = Math.min(pages, state.page + 1);
      else state.page = Math.min(pages, Math.max(1, Number(v)));
      renderWorkbench();
    });
    els.wbBody.addEventListener('keydown', (e) => {
      const fnRow = e.target.closest('[data-funnel-node]');
      if (fnRow && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        const id = fnRow.dataset.funnelNode;
        if (nodeById(id)) selectNode(id);
      }
    });
    els.wbBody.addEventListener('input', (e) => {
      if (e.target && e.target.id === 'previewSearch') {
        state.search = e.target.value; state.page = 1;
        renderWorkbench();
        const input = $('#previewSearch');
        if (input) {
          input.focus();
          try { input.setSelectionRange(input.value.length, input.value.length); } catch (err) { /* search inputs may not support selection on every engine */ }
        }
      }
    });
    els.wbBody.addEventListener('change', (e) => {
      if (e.target && e.target.id === 'pageSizeSelect') {
        state.pageSize = Math.max(1, Number(e.target.value) || 10);
        state.page = 1; renderWorkbench();
      }
    });

    // Global keyboard
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (interactionCleanup) { interactionCleanup(); interactionCleanup = null; els.tempEdgeLayer.innerHTML = ''; els.dagViewport.classList.remove('connecting', 'panning'); $$('.edge-target', els.nodeLayer).forEach(n => n.classList.remove('edge-target')); $$('.port-hint', els.nodeLayer).forEach(p => p.classList.remove('port-hint')); }
        if (els.modalRoot.innerHTML) closeModal();
        hideTooltip();
        return;
      }
      const ae = document.activeElement;
      const typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable);
      if (typing || els.modalRoot.innerHTML) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (state.selectedEdgeId) { e.preventDefault(); deleteSelectedEdge(); }
        else if (getSelectedNode()) { e.preventDefault(); deleteSelectedNode(); }
      }
    });

    // Preview cell tooltips
    els.wbBody.addEventListener('mouseover', (e) => {
      const cell = e.target.closest('td.cell-diff, td.cell-dirty');
      if (!cell) return;
      if (cell.classList.contains('cell-diff')) {
        const before = cell.dataset.before || 'NULL', after = cell.dataset.after || 'NULL', kind = cell.dataset.kind || '已清洗';
        const col = cell.dataset.diffCol || '';
        const bad = cell.classList.contains('kind-unmatched');
        showTooltip(`<div class="tt-title">${bad ? '未匹配维表' : '清洗前 → 清洗后'}</div><div class="tt-compare"><span class="tt-old">${esc(before)}</span><span class="tt-arrow">→</span><span class="tt-new">${esc(after)}</span></div><div class="tt-label">${esc(col)} · ${esc(kind)}</div>`, e.clientX, e.clientY, bad);
      } else {
        showTooltip(`<div class="tt-title">待清洗异常值</div><div class="tt-compare"><span class="tt-new">${esc(cell.textContent.trim())}</span></div><div class="tt-label">${esc(cell.dataset.dirtyCol || '')} · ${esc(cell.dataset.dirtyReason || '')}</div>`, e.clientX, e.clientY, true);
      }
    });
    els.wbBody.addEventListener('mouseout', (e) => { const cell = e.target.closest('td.cell-diff, td.cell-dirty'); if (cell) hideTooltip(); });
    els.wbBody.addEventListener('mousemove', (e) => { if (!els.tooltip.hidden) { const cell = e.target.closest('td.cell-diff, td.cell-dirty'); if (cell) { const r = els.tooltip.getBoundingClientRect(); let left = e.clientX + 14, top = e.clientY + 16; if (left + r.width > window.innerWidth - 10) left = e.clientX - r.width - 12; if (top + r.height > window.innerHeight - 10) top = e.clientY - r.height - 12; els.tooltip.style.left = `${Math.max(8, left)}px`; els.tooltip.style.top = `${Math.max(8, top)}px`; } } });
    els.wbBody.addEventListener('scroll', hideTooltip, true);
    window.addEventListener('resize', () => fitView());
  }

  function init() {
    bindEvents();
    recompute();
    requestAnimationFrame(() => fitView());
    window.__DATAPIPE_READY__ = true;
  }

  // Public inspection / test API
  window.DataPipeStudio = {
    getState: () => state,
    getRun: () => state.run,
    recompute,
    fitView,
    selectNode,
    selectEdge,
    setMode,
    resetDemo,
    addNodeOfType,
    deleteSelectedNode,
    deleteSelectedEdge,
    autoLayoutAndFit,
    setTab: (tab) => { state.tab = tab; renderWorkbench(); },
    buildQualityReport,
    exportCsv,
    exportJson,
    openUploadModal,
    getFinalOutput: () => C.getFinalOutput(state.run)
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();