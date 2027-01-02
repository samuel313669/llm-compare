// 节点编辑器：可视化节点图（类型化端口、连线 / 断开 / 扇出、节点组封装与实时几何预览）
import {
  NODE_DEFS, PORT_COLORS, PORT_TYPE_NAMES, ensureNodeGraph, addNode, removeNode, connectNodes, disconnectLink,
  getNodeInputLinks, getNodeOutputLinks, encapsulateNodes, ungroupNode
} from '../core/nodes.js';
import { typeMeta } from './prop-utils.js';
import { numField, vecField, selectField, textInput, miniBtn, fmtNum } from './widgets.js';

const NODE_W = 196;
const NODE_TYPES = Object.keys(NODE_DEFS).filter(k => k !== 'group');

export class NodesView {
  constructor(app) {
    this.app = app;
    this.root = app.dom.viewNodes;
    this.portPos = new Map();
    this._linkDrag = null;
    this._build();
  }
  _build() {
    const root = this.root; root.innerHTML = '';
    const wrap = div('nv-wrap');
    // 工具栏
    const tb = div('nv-toolbar'); this.toolbar = tb;
    const t = document.createElement('span'); t.className = 'nv-title'; t.textContent = '添加节点'; tb.appendChild(t);
    const sel = document.createElement('select'); sel.className = 'inp'; sel.id = 'nvTypeSelect';
    const cats = {};
    for (const k of NODE_TYPES) { const d = NODE_DEFS[k]; (cats[d.category] = cats[d.category] || []).push([k, d]); }
    for (const c of Object.keys(cats)) {
      const og = document.createElement('optgroup'); og.label = c;
      for (const [k, d] of cats[c]) { const o = document.createElement('option'); o.value = k; o.textContent = d.title; og.appendChild(o); }
      sel.appendChild(og);
    }
    tb.appendChild(sel); this.typeSelect = sel;
    tb.appendChild(miniBtn('＋ 添加', '在视图中央添加所选节点（也可在空白处双击添加）', () => this._addAtSelectedType()));
    tb.appendChild(miniBtn('封装为组', '将选中的节点封装成一个组节点（Shift 多选）', () => this._encapsulate()));
    tb.appendChild(miniBtn('解组', '展开选中的节点组', () => this._ungroup()));
    tb.appendChild(miniBtn('复制', '复制选中的节点（Ctrl+D）', () => this._duplicate()));
    tb.appendChild(miniBtn('删除', '删除选中的节点或连线（Delete）', () => this.handleDelete()));
    const st = document.createElement('span'); st.className = 'nv-status'; st.id = 'nvStatus'; tb.appendChild(st); this.statusEl = st;
    wrap.appendChild(tb);
    // 主体
    const area = div('nv-area');
    const canvas = div('nv-canvas'); this.canvas = canvas;
    const stage = div('nv-stage'); this.stage = stage;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'nv-links'); svg.setAttribute('width', '3200'); svg.setAttribute('height', '2000'); this.svg = svg;
    stage.appendChild(svg); this.nodesLayer = div(''); stage.appendChild(this.nodesLayer);
    canvas.appendChild(stage); area.appendChild(canvas);
    // 预览面板
    const pv = div('nv-preview'); this.preview = pv;
    const h4 = document.createElement('h4'); h4.textContent = '当前结果预览'; pv.appendChild(h4);
    const pc = document.createElement('canvas'); pc.width = 448; pc.height = 300; this.pvCanvas = pc; pv.appendChild(pc);
    this.pvInfo = div('pv-info'); pv.appendChild(this.pvInfo);
    this.pvDocs = div('nv-docs'); pv.appendChild(this.pvDocs);
    const lg = div('nv-legend');
    lg.innerHTML = Object.keys(PORT_COLORS).map(k => `<span><i style="background:${PORT_COLORS[k]}"></i>${PORT_TYPE_NAMES[k]}</span>`).join('');
    pv.appendChild(lg);
    area.appendChild(pv);
    wrap.appendChild(area); root.appendChild(wrap);

    canvas.addEventListener('pointerdown', (e) => this._canvasDown(e));
    canvas.addEventListener('dblclick', (e) => {
      if (e.target.closest('.nv-node')) return;
      const r = stage.getBoundingClientRect(); this._addNode(this.typeSelect.value, e.clientX - r.left - 90, e.clientY - r.top - 30);
    });
    this.pvCtx = pc.getContext('2d');
  }
  buildTools(container) {
    container.innerHTML = '<span class="dt-label">节点图属于当前合成：拖动节点标题移动 · 从输出端口拖到输入端口连线 · 点击输入端口可断开或改接 · 点击连线后 Delete 删除 · Shift 多选节点后可封装为组</span>';
  }
  onShow() { this.refresh(); }

  refresh() {
    const app = this.app, comp = app.comp; if (!comp || !this.nodesLayer) return;
    const g = ensureNodeGraph(comp);
    // 清理失效选择
    const ids = new Set(g.nodes.map(n => n.id));
    app.nodeSel = new Set([...app.nodeSel].filter(id => ids.has(id)));
    if (app.nodeLinkSel && !g.links.some(l => l.id === app.nodeLinkSel)) app.nodeLinkSel = null;
    this.nodesLayer.innerHTML = '';
    for (const node of g.nodes) this._renderNode(node);
    this._updateStatus();
    this.updateLinks();
    this._renderPreview();
  }
  _updateStatus() {
    const app = this.app, comp = app.comp; const g = comp.nodeGraph || { nodes: [], links: [] };
    const selNames = g.nodes.filter(n => app.nodeSel.has(n.id)).map(n => n.name);
    let extra = '';
    if (app.nodeLinkSel) extra = ' · 已选中 1 条连线';
    else if (selNames.length === 1) extra = ' · 已选「' + selNames[0] + '」';
    else if (selNames.length > 1) extra = ` · 已选 ${selNames.length} 个节点`;
    this.statusEl.innerHTML = `节点 <b>${g.nodes.length}</b> · 连线 <b>${g.links.length}</b>${extra}`;
  }
  _portsOf(node, side) {
    if (node.type === 'group') return (side === 'in' ? node.inputs : node.outputs) || [];
    const def = NODE_DEFS[node.type]; return (side === 'in' ? def.inputs : def.outputs) || [];
  }
  _renderNode(node) {
    const app = this.app, comp = app.comp;
    const def = NODE_DEFS[node.type] || NODE_DEFS.group;
    const isSel = app.nodeSel.has(node.id);
    const eln = div('nv-node' + (isSel ? ' sel' : '') + (node.type === 'group' ? ' group' : ''));
    eln.dataset.nodeId = node.id; eln.style.left = node.x + 'px'; eln.style.top = node.y + 'px'; eln.style.width = NODE_W + 'px';
    const head = div('nv-node-head'); head.style.background = `linear-gradient(180deg, ${shade(def.color, 1.12)}, ${shade(def.color, 0.82)})`; head.dataset.role = 'head';
    head.innerHTML = `<span class="nn-dot" style="background:${PORT_COLORS.geometry}"></span><span class="nn-name">${esc(node.name || def.title)}</span><span class="nn-type">${esc(node.type === 'group' ? '组' : def.category)}</span>`;
    eln.appendChild(head);
    const ins = this._portsOf(node, 'in'), outs = this._portsOf(node, 'out');
    if (ins.length || outs.length) {
      const ports = div('nv-ports');
      const colIn = div('nv-ports-col in'); const colOut = div('nv-ports-col out');
      for (const p of ins) {
        const row = div('nv-port-row in'); const dot = div('nv-port dot-only in');
        dot.dataset.node = node.id; dot.dataset.side = 'in'; dot.dataset.port = p.key; dot.title = `输入 · ${p.label}（${PORT_TYPE_NAMES[p.type] || p.type}）`;
        dot.style.background = PORT_COLORS[p.type] || '#9aa3b7';
        row.appendChild(dot); const lb = document.createElement('span'); lb.textContent = p.label; row.appendChild(lb); colIn.appendChild(row);
      }
      for (const p of outs) {
        const row = div('nv-port-row out'); const lb = document.createElement('span'); lb.textContent = p.label; row.appendChild(lb);
        const dot = div('nv-port dot-only out'); dot.dataset.node = node.id; dot.dataset.side = 'out'; dot.dataset.port = p.key; dot.title = `输出 · ${p.label}（${PORT_TYPE_NAMES[p.type] || p.type}），可拖出多根连线（扇出）`;
        dot.style.background = PORT_COLORS[p.type] || '#9aa3b7'; row.appendChild(dot); colOut.appendChild(row);
      }
      ports.appendChild(colIn); ports.appendChild(colOut); eln.appendChild(ports);
    }
    // 参数
    const params = node.type === 'group' ? [] : (def.params || []);
    if (params.length) {
      const pbox = div('nv-params');
      for (const p of params) {
        const row = div('nv-param'); const lb = document.createElement('span'); lb.textContent = p.label; lb.title = p.label; row.appendChild(lb);
        const val = node.params ? node.params[p.key] : undefined;
        const commit = (v, live) => {
          if (!node.params) node.params = {};
          node.params[p.key] = v;
          if (live) { app.beginTx('修改节点参数'); app.liveUpdate(); }
          else if (app.history.tx) { app.endTx(); }
          else { app.mutate('修改节点参数', () => { node.params[p.key] = v; }); }
        };
        if (p.type === 'number') {
          row.appendChild(numField({ value: Number(val ?? p.def ?? 0), min: p.min ?? -1e9, max: p.max ?? 1e9, step: p.step ?? 1, digits: 2, onLive: (v) => commit(v, true), onCommit: (v) => commit(v, false) }));
        } else if (p.type === 'vec3') {
          row.style.gridTemplateColumns = '1fr';
          const vf = vecField({ values: Array.isArray(val) ? val : [0, 0, 0], dims: 3, tags: ['X', 'Y', 'Z'], digits: 1, onLive: (a) => commit(a, true), onCommit: (a) => commit(a, false) });
          row.appendChild(vf);
        } else if (p.type === 'string') {
          row.appendChild(textInput({ value: String(val ?? ''), onChange: (v) => commit(v, false) }));
        } else if (p.type === 'enum') {
          const opts = (p.options || []).map(o => typeof o === 'object' ? o : { value: o, label: enumLabel(o) });
          row.appendChild(selectField({ value: String(val ?? ''), options: opts, onChange: (v) => commit(v, false) }));
        } else if (p.type === 'layer') {
          const opts = [{ value: '', label: '（无）' }, ...(this.app.comp.layers || []).map(l => ({ value: l.id, label: `${l.name} · ${typeMeta(l.type).label}` }))];
          row.appendChild(selectField({ value: String(val || ''), options: opts, onChange: (v) => commit(v, false) }));
        } else if (p.type === 'field') {
          const opts = [{ value: '', label: '（无）' }, ...(this.app.comp.layers || []).filter(l => l.type === 'field').map(l => ({ value: l.id, label: l.name }))];
          row.appendChild(selectField({ value: String(val || ''), options: opts, onChange: (v) => commit(v, false) }));
        } else if (p.type === 'boolean') {
          const inp = document.createElement('input'); inp.type = 'checkbox'; inp.checked = !!val; inp.addEventListener('change', () => commit(inp.checked, false)); row.appendChild(inp);
        }
        pbox.appendChild(row);
      }
      eln.appendChild(pbox);
    }
    if (node.type === 'group') {
      const pbox = div('nv-params'); const info = div('hint-line');
      info.textContent = `内含 ${node.inner ? node.inner.nodes.length : 0} 个节点、${node.inner ? node.inner.links.length : 0} 条连线。点击「解组」可展开到画布。`;
      pbox.appendChild(info); eln.appendChild(pbox);
    }
    const portsBox = eln.querySelector('.nv-ports'); if (portsBox) portsBox.dataset.ports = '1';
    this.nodesLayer.appendChild(eln);
  }

  // 计算所有端口位置（舞台坐标）
  _measurePorts() {
    this.portPos.clear();
    const sr = this.stage.getBoundingClientRect();
    for (const dot of this.nodesLayer.querySelectorAll('.nv-port')) {
      const r = dot.getBoundingClientRect();
      this.portPos.set(`${dot.dataset.node}|${dot.dataset.side}|${dot.dataset.port}`, { x: r.left + r.width / 2 - sr.left, y: r.top + r.height / 2 - sr.top });
    }
  }
  _nodeById(id) { const comp = this.app.comp; return comp.nodeGraph ? comp.nodeGraph.nodes.find(n => n.id === id) : null; }
  _portType(node, side, portKey) {
    const arr = this._portsOf(node, side); const p = arr.find(x => x.key === portKey); return p ? p.type : 'geometry';
  }
  _linkPath(a, b) {
    const dx = Math.max(36, Math.abs(b.x - a.x) * 0.45);
    return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
  }
  updateLinks() {
    const app = this.app, comp = app.comp; const g = comp.nodeGraph || { nodes: [], links: [] };
    this._measurePorts();
    const NS = 'http://www.w3.org/2000/svg';
    while (this.svg.firstChild) this.svg.removeChild(this.svg.firstChild);
    this._linkEls = new Map();
    for (const l of g.links) {
      const a = this.portPos.get(`${l.fromNode}|out|${l.fromPort}`), b = this.portPos.get(`${l.toNode}|in|${l.toPort}`);
      if (!a || !b) continue;
      const d = this._linkPath(a, b);
      const hit = document.createElementNS(NS, 'path'); hit.setAttribute('d', d); hit.setAttribute('class', 'nv-link-hit'); hit.dataset.linkId = l.id;
      const vis = document.createElementNS(NS, 'path'); vis.setAttribute('d', d); vis.setAttribute('class', 'nv-link' + (app.nodeLinkSel === l.id ? ' sel' : ''));
      vis.dataset.linkId = l.id;
      this.svg.appendChild(hit); this.svg.appendChild(vis);
      this._linkEls.set(l.id, vis);
    }
    if (this._tempPath) { this.svg.appendChild(this._tempPath); }
  }

  _renderPreview() {
    const app = this.app, comp = app.comp; const ctx = this.pvCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.pvCanvas.width, this.pvCanvas.height);
    ctx.fillStyle = '#0b0e14'; ctx.fillRect(0, 0, this.pvCanvas.width, this.pvCanvas.height);
    const g = comp.nodeGraph || { nodes: [], links: [] };
    const sel = g.nodes.find(n => app.nodeSel.has(n.id));
    if (!sel) {
      this.pvInfo.innerHTML = '<span class="dim">在左侧节点图中选择一个节点，这里会显示它的实时求值结果（轮廓形状、三角面数、包围盒）与端口说明。</span>';
      this.pvDocs.innerHTML = '<span class="dim">没有选中节点。</span>';
      return;
    }
    const def = NODE_DEFS[sel.type] || NODE_DEFS.group;
    // 端口说明
    let docs = '';
    const portDocs = def.portDocs || {};
    for (const p of (this._portsOf(sel, 'in').concat(this._portsOf(sel, 'out')))) {
      const type = p.type || 'geometry';
      const mean = portDocs[p.key] || (p.type ? `${PORT_TYPE_NAMES[p.type] || p.type}端口` : '几何端口');
      docs += `<div class="pd-row"><span class="pd-dot" style="background:${PORT_COLORS[type] || '#9aa3b7'};flex:none;margin-top:4px"></span><span><b style="color:var(--text)">${esc(p.label)}</b>（${PORT_TYPE_NAMES[type] || type}）：${esc(mean)}</span></div>`;
    }
    docs += `<div class="pd-row" style="margin-top:5px;color:var(--text-faint)"><span>节点：${esc(def.title)} · ${esc(def.category || '')}${sel.type === 'group' ? '' : ' · 输出端口可接多个下游（扇出）'}</span></div>`;
    this.pvDocs.innerHTML = docs;

    let geo = null, err = null;
    try { geo = app.host.evalNodeOutput(comp, sel.id, app.time, app.host.env()); } catch (e) { err = e; }
    if (err) { this.pvInfo.innerHTML = `<span style="color:var(--red)">求值失败：${esc(err.message || err)}</span>`; return; }
    if (!geo || (!geo.mesh && !(geo.contours && geo.contours.length))) {
      this.pvInfo.innerHTML = `节点「<b>${esc(sel.name)}</b>」当前没有几何输出：<span class="dim">请连接输入端口，或确认来源图层在 ${app.time.toFixed(2)}s 处可见并且有内容。</span>`;
      return;
    }
    const b = geo.bounds || (geo.mesh && geo.mesh.bounds) || { x: -100, y: -100, w: 200, h: 200 };
    const W = this.pvCanvas.width, H = this.pvCanvas.height, pad = 26;
    const sc = Math.min((W - pad * 2) / Math.max(1, b.w), (H - pad * 2) / Math.max(1, b.h));
    const ox = W / 2 - (b.x + b.w / 2) * sc, oy = H / 2 - (b.y + b.h / 2) * sc;
    const TX = (x, y) => [ox + x * sc, oy + y * sc];
    // 网格
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(W * i / 6, 0); ctx.lineTo(W * i / 6, H); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, H * i / 6); ctx.lineTo(W, H * i / 6); ctx.stroke(); }
    ctx.strokeStyle = '#2f3a52'; ctx.strokeRect(.5, .5, W - 1, H - 1);
    const cs = geo.contours || [];
    if (cs.length) {
      ctx.fillStyle = 'rgba(102,217,166,0.16)'; ctx.strokeStyle = '#7fe3bb'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
      for (const c of cs) {
        if (!c.vertices || c.vertices.length < 2) continue;
        ctx.beginPath();
        for (let i = 0; i < c.vertices.length; i++) {
          const v0 = c.vertices[i], v1 = c.vertices[(i + 1) % c.vertices.length];
          if (!c.closed && i === c.vertices.length - 1) break;
          const p0 = TX(v0.v[0], v0.v[1]), p1 = TX(v0.v[0] + v0.out[0], v0.v[1] + v0.out[1]), p2 = TX(v1.v[0] + v1.in[0], v1.v[1] + v1.in[1]), p3 = TX(v1.v[0], v1.v[1]);
          if (i === 0) ctx.moveTo(p0[0], p0[1]);
          ctx.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]);
        }
        if (c.closed) ctx.closePath();
        if (c.closed) ctx.fill(); ctx.stroke();
      }
    } else if (geo.mesh && geo.mesh.bounds) {
      // 无轮廓的实体：绘制等轴测线框包围盒
      const bb = geo.mesh.bounds; const z0 = bb.z ?? 0, z1 = z0 + (bb.d ?? 0);
      const pts = [];
      for (const z of [z0, z1]) pts.push([TX(bb.x, bb.y), TX(bb.x + bb.w, bb.y), TX(bb.x + bb.w, bb.y + bb.h), TX(bb.x, bb.y + bb.h)]);
      ctx.strokeStyle = '#7fe3bb'; ctx.lineWidth = 1.6; ctx.fillStyle = 'rgba(102,217,166,0.10)';
      const dx = (z1 - z0) * 0.25 * sc, dy = -(z1 - z0) * 0.25 * sc;
      for (let k = 0; k < 2; k++) {
        ctx.beginPath(); pts[k].forEach((p, i) => { const px = p[0] + (k ? dx : 0), py = p[1] + (k ? dy : 0); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }); ctx.closePath(); if (k === 0) ctx.fill(); ctx.stroke();
      }
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(pts[0][i][0], pts[0][i][1]); ctx.lineTo(pts[1][i][0] + dx, pts[1][i][1] + dy); ctx.stroke(); }
    }
    const tris = geo.mesh && geo.mesh.indices ? Math.round(geo.mesh.indices.length / 3) : 0;
    const cc = cs.length;
    this.pvInfo.innerHTML = `节点 <b>${esc(sel.name)}</b> · ${def.title}<br>` +
      `类型：<b>${geo.mesh ? (geo.contours && geo.contours.length ? '轮廓 + 实体网格' : '实体网格') : '平面轮廓'}</b><br>` +
      `轮廓 ${cc} 个 · 三角面 <b>${tris}</b> · 顶点 ${geo.mesh && geo.mesh.positions ? Math.round(geo.mesh.positions.length / 3) : 0}<br>` +
      `包围盒 <b>${fmtNum(b.w, 1)} × ${fmtNum(b.h, 1)}${b.d != null ? ' × ' + fmtNum(b.d, 1) : ''}</b>`;
  }

  // ---------- 交互 ----------
  _canvasDown(e) {
    const app = this.app, comp = app.comp; if (!comp || e.button !== 0) return;
    const dot = e.target.closest('.nv-port');
    if (dot) { e.stopPropagation(); this._portDown(e, dot); return; }
    const hit = e.target.closest('.nv-link-hit, .nv-link');
    if (hit) { e.stopPropagation(); const id = hit.dataset.linkId || hit.getAttribute('data-link-id'); app.nodeLinkSel = id; app.nodeSel.clear(); this.refresh(); return; }
    const head = e.target.closest('.nv-node-head');
    if (head) { e.stopPropagation(); this._nodeDown(e, head.closest('.nv-node'), head); return; }
    const nodeEl = e.target.closest('.nv-node');
    if (nodeEl) {
      const id = nodeEl.dataset.nodeId;
      if (e.shiftKey) { if (app.nodeSel.has(id)) app.nodeSel.delete(id); else { app.nodeSel.clear(); app.nodeSel.add(id); } }
      else { app.nodeSel.clear(); app.nodeSel.add(id); }
      app.nodeLinkSel = null; this.refresh(); return;
    }
    // 空白
    app.nodeSel.clear(); app.nodeLinkSel = null; this.refresh();
  }
  _nodeDown(e, nodeEl, head) {
    const app = this.app, comp = app.comp; const id = nodeEl.dataset.nodeId; const node = this._nodeById(id); if (!node) return;
    if (e.shiftKey) { if (app.nodeSel.has(id)) app.nodeSel.delete(id); else app.nodeSel.add(id); app.nodeLinkSel = null; this.refresh(); return; }
    if (!app.nodeSel.has(id)) { app.nodeSel.clear(); app.nodeSel.add(id); }
    app.nodeLinkSel = null;
    // 立即更新选中样式（不重建 DOM，保持拖动对象）
    for (const elx of this.nodesLayer.querySelectorAll('.nv-node')) elx.classList.toggle('sel', app.nodeSel.has(elx.dataset.nodeId));
    this._updateStatus(); this._renderPreview();
    const sx = e.clientX, sy = e.clientY; const start = new Map();
    for (const nid of app.nodeSel) { const n = this._nodeById(nid); if (n) start.set(nid, { x: n.x, y: n.y }); }
    let moved = false;
    const mv = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      if (!moved) { moved = true; app.beginTx('移动节点'); }
      for (const [nid, s0] of start) {
        const n = this._nodeById(nid); if (!n) continue;
        n.x = Math.max(0, Math.round((s0.x + dx) / 4) * 4); n.y = Math.max(0, Math.round((s0.y + dy) / 4) * 4);
        const elx = this.nodesLayer.querySelector(`.nv-node[data-node-id="${nid}"]`); if (elx) { elx.style.left = n.x + 'px'; elx.style.top = n.y + 'px'; }
      }
      this.updateLinks();
    };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); if (moved) app.endTx(); else this.refresh(); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }

  _portDown(e, dot) {
    const app = this.app, comp = app.comp;
    const nodeId = dot.dataset.node, side = dot.dataset.side, port = dot.dataset.port;
    const node = this._nodeById(nodeId); if (!node) return;
    const NS = 'http://www.w3.org/2000/svg';
    const temp = document.createElementNS(NS, 'path'); temp.setAttribute('class', 'nv-temp-link'); this.svg.appendChild(temp); this._tempPath = temp;
    const p0 = this.portPos.get(`${nodeId}|${side}|${port}`);
    let existing = null;
    if (side === 'in') {
      existing = getNodeInputLinks(comp, nodeId, port)[0] || null;
      if (!existing) { temp.remove(); this._tempPath = null; return; }
    }
    let moved = false; let dropPort = null;
    const startX = e.clientX, startY = e.clientY;
    const mv = (ev) => {
      if (!moved && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 4) return;
      moved = true;
      const sr = this.stage.getBoundingClientRect();
      const cur = { x: ev.clientX - sr.left, y: ev.clientY - sr.top };
      temp.setAttribute('d', side === 'out' ? this._linkPath(p0, cur) : this._linkPath(cur, p0));
      const over = document.elementFromPoint(ev.clientX, ev.clientY);
      dropPort = over ? over.closest('.nv-port') : null;
      if (dropPort && dropPort.dataset.side !== 'in') dropPort = null;
      for (const d of this.nodesLayer.querySelectorAll('.nv-port')) d.style.boxShadow = '';
      if (dropPort) dropPort.style.boxShadow = '0 0 0 3px rgba(255,180,64,.7)';
    };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      temp.remove(); this._tempPath = null;
      for (const d of this.nodesLayer.querySelectorAll('.nv-port')) d.style.boxShadow = '';
      if (side === 'out') {
        if (moved && dropPort) {
          const toNode = dropPort.dataset.node, toPort = dropPort.dataset.port;
          if (toNode === nodeId) { app.toast('不能连接到同一个节点', 'err'); return; }
          const fromType = this._portType(node, 'out', port);
          const tNode = this._nodeById(toNode); const toType = tNode ? this._portType(tNode, 'in', toPort) : 'geometry';
          if (fromType !== toType && fromType !== 'any' && toType !== 'any') { app.toast(`端口类型不匹配：${PORT_TYPE_NAMES[fromType] || fromType} → ${PORT_TYPE_NAMES[toType] || toType}`, 'err'); return; }
          app.mutate('连接节点', () => { connectNodes(comp, nodeId, port, toNode, toPort); });
        } else if (!moved) {
          // 点击输出端口：提示可拖出多根（扇出）
          const n = getNodeOutputLinks(comp, nodeId, port).length;
          app.toast(`输出端口「${port}」当前有 ${n} 根连线，可继续拖出多根（扇出）`);
        }
      } else if (existing) {
        if (moved && dropPort) {
          const toNode = dropPort.dataset.node, toPort = dropPort.dataset.port;
          if (toNode === existing.toNode && toPort === existing.toPort) return;
          if (toNode === existing.fromNode) { app.toast('不能把连线接回它自己的来源节点', 'err'); return; }
          const fromType = this._portType(this._nodeById(existing.fromNode), 'out', existing.fromPort);
          const tNode = this._nodeById(toNode); const toType = tNode ? this._portType(tNode, 'in', toPort) : 'geometry';
          if (fromType !== toType && fromType !== 'any' && toType !== 'any') { app.toast('端口类型不匹配', 'err'); return; }
          app.mutate('改接节点连线', () => {
            disconnectLink(comp, existing.id);
            connectNodes(comp, existing.fromNode, existing.fromPort, toNode, toPort);
          });
        } else if (moved) {
          app.mutate('断开节点连线', () => { disconnectLink(comp, existing.id); });
        } else {
          app.toast('拖动此输入端口可改接到其它输入端口，拖到空白处断开连线');
        }
      }
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }

  _addAtSelectedType() {
    const app = this.app, comp = app.comp; if (!comp) return;
    const c = this.canvas;
    let wx = c.scrollLeft + c.clientWidth / 2 - 100, wy = c.scrollTop + c.clientHeight / 2 - 60;
    wx += (Math.random() * 40 - 20); wy += (Math.random() * 30 - 15);
    this._addNode(this.typeSelect.value, wx, wy);
  }
  _addNode(type, x, y) {
    const app = this.app, comp = app.comp; if (!comp || !NODE_DEFS[type]) return;
    let node = null;
    app.mutate('添加节点', () => { node = addNode(app.project, comp, type, { x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)) }); });
    if (node) { app.nodeSel = new Set([node.id]); app.nodeLinkSel = null; app.ui.nodes.refresh(); }
    app.toast('已添加节点「' + NODE_DEFS[type].title + '」；在 solid3d 图层的「来源 → 节点」里选择显示输出节点即可渲染');
  }
  _encapsulate() {
    const app = this.app, comp = app.comp;
    if (!app.nodeSel.size) { app.toast('请先按住 Shift 多选要封装的节点', 'err'); return; }
    let grp = null;
    app.mutate('封装节点组', () => { grp = encapsulateNodes(app.project, comp, [...app.nodeSel], '节点组'); });
    if (grp) { app.nodeSel = new Set([grp.id]); app.ui.nodes.refresh(); app.toast('已封装为节点组（含 ' + grp.inner.nodes.length + ' 个节点）', 'ok'); }
  }
  _ungroup() {
    const app = this.app, comp = app.comp;
    const ids = [...app.nodeSel].filter(id => { const n = this._nodeById(id); return n && n.type === 'group'; });
    if (!ids.length) { app.toast('请先选中一个节点组', 'err'); return; }
    app.mutate('解组', () => { for (const id of ids) ungroupNode(app.project, comp, id); });
    app.nodeSel.clear(); app.ui.nodes.refresh();
  }
  _duplicate() {
    const app = this.app, comp = app.comp; const g = comp.nodeGraph; if (!g || !app.nodeSel.size) return;
    const newIds = [];
    app.mutate('复制节点', () => {
      const idMap = new Map();
      const cloneNode = (n) => {
        const c = JSON.parse(JSON.stringify(n));
        c.id = 'n' + (app.project.nextId++); c.x = (n.x || 0) + 36; c.y = (n.y || 0) + 36;
        if (n.type === 'group' && n.inner) {
          const innerMap = new Map();
          c.inner.nodes = n.inner.nodes.map(inn => { const cc = cloneNode(inn); innerMap.set(inn.id, cc.id); return cc; });
          c.inner.links = (n.inner.links || []).map(l => ({ ...l, id: 'k' + Math.floor(Math.random() * 1e9), fromNode: innerMap.get(l.fromNode) || l.fromNode, toNode: innerMap.get(l.toNode) || l.toNode }));
        }
        idMap.set(n.id, c.id); return c;
      };
      const clones = g.nodes.filter(n => app.nodeSel.has(n.id)).map(cloneNode);
      g.nodes.push(...clones);
      // 仅复制两端都在所选集合内的连线
      for (const l of [...g.links]) {
        if (idMap.has(l.fromNode) && idMap.has(l.toNode)) g.links.push({ id: 'k' + Math.floor(Math.random() * 1e9), fromNode: idMap.get(l.fromNode), fromPort: l.fromPort, toNode: idMap.get(l.toNode), toPort: l.toPort });
      }
      newIds.push(...clones.map(n => n.id));
    });
    if (newIds.length) { app.nodeSel = new Set(newIds); app.ui.nodes.refresh(); }
  }
  handleDelete() {
    const app = this.app, comp = app.comp; if (!comp || !comp.nodeGraph) return false;
    if (app.nodeLinkSel) {
      const id = app.nodeLinkSel;
      app.mutate('删除节点连线', () => { disconnectLink(comp, id); });
      app.nodeLinkSel = null; app.ui.nodes.refresh(); return true;
    }
    if (app.nodeSel.size) {
      app.mutate('删除节点', () => { for (const id of [...app.nodeSel]) removeNode(comp, id); });
      app.nodeSel.clear(); app.ui.nodes.refresh(); return true;
    }
    return false;
  }
}

function div(cls) { const d = document.createElement('div'); d.className = cls; return d; }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function shade(hex, k) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return hex || '#44506a';
  const n = parseInt(m[1], 16); const r = Math.min(255, Math.round(((n >> 16) & 255) * k)), g = Math.min(255, Math.round(((n >> 8) & 255) * k)), b = Math.min(255, Math.round((n & 255) * k));
  return `rgb(${r},${g},${b})`;
}
function enumLabel(v) {
  const M = { rect: '矩形', ellipse: '椭圆', star: '星形', yes: '是', no: '否', union: '并集', subtract: '差集', intersect: '交集', y: 'Y 轴', z: 'Z 轴' };
  return M[v] || String(v);
}