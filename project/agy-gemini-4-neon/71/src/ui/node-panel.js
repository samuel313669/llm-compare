// Bottom Dock Tab 3: Visual Procedural Node Graph Editor
// - Pan/Zoom interactive node canvas
// - Typed color-coded ports (scalar, vector, color, geometry, field)
// - Drag-to-connect, multi-consumer branching, click wire to disconnect
// - Add Node, Duplicate, Delete, Encapsulate Selected into Node Group (Subgraph)
// - Live evaluated result badge inside each node + right-hand Node Inspector

import { clamp } from '../core/math.js';
import {
  NODE_CATALOG, PORT_TYPES, createNode, encapsulateNodesIntoGroup
} from '../geometry/nodes.js';
import { nextId } from '../core/project.js';

const NODE_W = 186;
const HDR_H = 24;
const PORT_STEP = 20;

export class NodePanel {
  constructor(containerEl, app) {
    this.container = containerEl;
    this.app = app;
    this.selectedNodeIds = new Set();
    this.drag = null;
    this.portHitTargets = [];
    this.wireHitTargets = [];
    this._buildShell();
  }

  _buildShell() {
    this.container.innerHTML = `
      <div class="node-wrap">
        <div class="node-canvas-host">
          <canvas id="node-canvas"></canvas>
        </div>
        <div id="node-props-panel" class="node-props-scroll"></div>
      </div>
    `;
    this.canvas = this.container.querySelector('#node-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.propsEl = this.container.querySelector('#node-props-panel');
    this._bindCanvas();
  }

  renderToolbar(toolsEl) {
    toolsEl.innerHTML = `
      <select class="compact-select mini-select" id="nd-add-sel">
        <option value="">+ 添加节点…</option>
        ${Object.entries(NODE_CATALOG).filter(([k]) => k !== 'GroupNode').map(([k, v]) =>
          `<option value="${k}">${v.category} · ${v.title}</option>`
        ).join('')}
      </select>
      <button class="mini-btn" id="nd-dup-btn">复制节点</button>
      <button class="mini-btn" id="nd-grp-btn" title="将多个选中节点封装为节点组">封装节点组</button>
      <button class="mini-btn" id="nd-del-btn">删除</button>
      <div class="port-legend">
        ${Object.entries(PORT_TYPES).map(([, v]) =>
          `<span><span class="port-dot" style="background:${v.color}"></span>${v.label}</span>`
        ).join('')}
      </div>
    `;
    toolsEl.querySelector('#nd-add-sel')?.addEventListener('change', (e) => {
      const type = e.target.value;
      if (!type) return;
      const comp = this.app.getActiveComp();
      if (!comp) return;
      const g = comp.nodeGraph;
      const nd = createNode(type, 120 + (g.nodes.length % 5) * 40, 60 + (g.nodes.length % 4) * 35);
      g.nodes.push(nd);
      this.selectedNodeIds = new Set([nd.id]);
      this.app.commitMutation(`添加节点 ${nd.title}`);
      e.target.value = '';
    });
    toolsEl.querySelector('#nd-dup-btn')?.addEventListener('click', () => this.duplicateSelected());
    toolsEl.querySelector('#nd-grp-btn')?.addEventListener('click', () => this.groupSelected());
    toolsEl.querySelector('#nd-del-btn')?.addEventListener('click', () => this.deleteSelected());
  }

  _nodeSize(node) {
    const def = NODE_CATALOG[node.type] || { inputs: [], outputs: [] };
    const rows = Math.max(def.inputs.length, def.outputs.length, 1);
    return { w: NODE_W, h: HDR_H + rows * PORT_STEP + 28 };
  }

  _portPos(node, isOutput, idx) {
    const y = node.y + HDR_H + 14 + idx * PORT_STEP;
    const x = isOutput ? node.x + NODE_W : node.x;
    return [x, y];
  }

  draw() {
    const comp = this.app.getActiveComp();
    if (!comp || !this.canvas) return;
    const g = comp.nodeGraph || { nodes: [], edges: [], pan: [20, 20], zoom: 1 };
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const W = Math.max(200, Math.floor(rect.width));
    const H = Math.max(100, Math.floor(rect.height));
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }

    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const pan = g.pan || [20, 20];
    const zoom = g.zoom || 1;
    const results = this.app.renderer.getLastNodeResults();

    // Subtle dot grid
    const grid = 24 * zoom;
    ctx.fillStyle = 'rgba(139,149,168,0.12)';
    for (let x = ((pan[0] % grid) + grid) % grid; x < W; x += grid) {
      for (let y = ((pan[1] % grid) + grid) % grid; y < H; y += grid) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    ctx.save();
    ctx.translate(pan[0], pan[1]);
    ctx.scale(zoom, zoom);

    this.portHitTargets = [];
    this.wireHitTargets = [];
    const nodeById = new Map(g.nodes.map(n => [n.id, n]));

    // 1. Draw Bezier Wires
    for (const edge of g.edges) {
      const fromN = nodeById.get(edge.fromNode);
      const toN = nodeById.get(edge.toNode);
      if (!fromN || !toN) continue;
      const fDef = NODE_CATALOG[fromN.type];
      const tDef = NODE_CATALOG[toN.type];
      const fi = Math.max(0, fDef?.outputs?.findIndex(p => p.id === edge.fromPort) ?? 0);
      const ti = Math.max(0, tDef?.inputs?.findIndex(p => p.id === edge.toPort) ?? 0);
      const [x0, y0] = this._portPos(fromN, true, fi);
      const [x1, y1] = this._portPos(toN, false, ti);
      const pType = fDef?.outputs?.[fi]?.type || 'geometry';
      const color = PORT_TYPES[pType]?.color || '#ff922b';
      const bend = Math.max(45, Math.abs(x1 - x0) * 0.45);

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(x0 + bend, y0, x1 - bend, y1, x1, y1);
      ctx.stroke();

      // Midpoint hit handle for clicking to disconnect
      const mx = (x0 + x1) * 0.5, my = (y0 + y1) * 0.5;
      this.wireHitTargets.push({ edge, mx, my });
    }

    // Active drag wire
    if (this.drag && this.drag.kind === 'wire') {
      const d = this.drag;
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(d.x0, d.y0);
      ctx.bezierCurveTo(d.x0 + 60, d.y0, d.cx - 60, d.cy, d.cx, d.cy);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 2. Draw Nodes
    for (const node of g.nodes) {
      const def = NODE_CATALOG[node.type] || { title: node.type, color: '#555', inputs: [], outputs: [] };
      const { w, h } = this._nodeSize(node);
      const isSel = this.selectedNodeIds.has(node.id);
      const res = results?.get(node.id);

      // Shadow & Body
      ctx.fillStyle = '#151923';
      ctx.strokeStyle = isSel ? '#ff922b' : '#2d3548';
      ctx.lineWidth = isSel ? 2.0 : 1.2;
      roundRect(ctx, node.x, node.y, w, h, 6);
      ctx.fill();
      ctx.stroke();

      // Header bar
      ctx.fillStyle = def.color;
      roundRectTop(ctx, node.x, node.y, w, HDR_H, 6);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(node.title || def.title, node.x + 8, node.y + 16, w - 16);

      // Inputs & Outputs
      ctx.font = '10.5px system-ui, sans-serif';
      def.inputs.forEach((p, idx) => {
        const [px, py] = this._portPos(node, false, idx);
        const col = PORT_TYPES[p.type]?.color || '#ccc';
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#0c0f15'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = '#c5cfe0';
        ctx.textAlign = 'left';
        ctx.fillText(p.label, px + 9, py + 3.5);
        this.portHitTargets.push({ node, port: p, isOutput: false, x: px, y: py, color: col });
      });

      def.outputs.forEach((p, idx) => {
        const [px, py] = this._portPos(node, true, idx);
        const col = PORT_TYPES[p.type]?.color || '#ccc';
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#0c0f15'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = '#c5cfe0';
        ctx.textAlign = 'right';
        ctx.fillText(p.label, px - 9, py + 3.5);
        this.portHitTargets.push({ node, port: p, isOutput: true, x: px, y: py, color: col });
      });

      // Live Evaluated Output Summary Footer inside every Node!
      const footY = node.y + h - 20;
      ctx.fillStyle = res?.error ? 'rgba(255,107,107,0.18)' : 'rgba(8,10,14,0.7)';
      ctx.fillRect(node.x + 4, footY, w - 8, 16);
      ctx.fillStyle = res?.error ? '#ff8787' : '#96a6c2';
      ctx.font = '10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(res?.error || res?.summary || '就绪', node.x + 8, footY + 11, w - 16);
    }

    ctx.restore();
  }

  renderProps() {
    const comp = this.app.getActiveComp();
    if (!comp) return;
    const g = comp.nodeGraph;
    const selId = [...this.selectedNodeIds][0];
    const node = g?.nodes?.find(n => n.id === selId);

    if (!node) {
      this.propsEl.innerHTML = `
        <div class="hint-box">
          点击节点查看实时参数与输出统计。<br/>
          • 拖拽右侧输出端口到左侧输入端口连线（支持单输出分支到多个消费者）<br/>
          • 点击连线中点断开连接<br/>
          • Shift+点击多选节点后点击「封装节点组」
        </div>
      `;
      return;
    }

    const def = NODE_CATALOG[node.type] || { title: node.type, inputs: [], outputs: [] };
    const res = this.app.renderer.getLastNodeResults()?.get(node.id);
    const p = node.params || {};

    const fields = [];
    fields.push(`
      <div class="prop-row-simple">
        <span class="prop-label">节点名称</span>
        <input class="txt-input" data-nd-title value="${node.title || def.title}" />
      </div>
    `);

    if (node.type === 'TextSource') {
      const textLayers = comp.layers.filter(l => l.type === 'text');
      fields.push(`
        <div class="prop-row-simple">
          <span class="prop-label">源文字图层</span>
          <select class="compact-select" data-nd-param="layerId">
            <option value="">独立回退文字</option>
            ${textLayers.map(l => `<option value="${l.id}" ${p.layerId === l.id ? 'selected' : ''}>${l.name}</option>`).join('')}
          </select>
        </div>
        <div class="prop-row-simple">
          <span class="prop-label">备用文字</span>
          <input class="txt-input" data-nd-param="fallbackText" value="${p.fallbackText || '锻'}" />
        </div>
      `);
    } else if (node.type === 'ShapeSource') {
      const shLayers = comp.layers.filter(l => l.type === 'shape');
      fields.push(`
        <div class="prop-row-simple">
          <span class="prop-label">源形状图层</span>
          <select class="compact-select" data-nd-param="layerId">
            <option value="">默认矩形</option>
            ${shLayers.map(l => `<option value="${l.id}" ${p.layerId === l.id ? 'selected' : ''}>${l.name}</option>`).join('')}
          </select>
        </div>
      `);
    } else if (node.type === 'BooleanGeo') {
      fields.push(`
        <div class="prop-row-simple">
          <span class="prop-label">布尔模式</span>
          <select class="compact-select" data-nd-param="mode">
            <option value="union" ${p.mode === 'union' ? 'selected' : ''}>并集 (Union)</option>
            <option value="subtract" ${p.mode === 'subtract' ? 'selected' : ''}>差集 (Subtract)</option>
            <option value="intersect" ${p.mode === 'intersect' ? 'selected' : ''}>交集 (Intersect)</option>
          </select>
        </div>
      `);
    } else if (node.type === 'FieldNode') {
      const fLayers = comp.layers.filter(l => l.type === 'field');
      fields.push(`
        <div class="prop-row-simple">
          <span class="prop-label">绑定场图层</span>
          <select class="compact-select" data-nd-param="layerId">
            <option value="">独立节点场</option>
            ${fLayers.map(l => `<option value="${l.id}" ${p.layerId === l.id ? 'selected' : ''}>${l.name}</option>`).join('')}
          </select>
        </div>
        <div class="prop-row-simple">
          <span class="prop-label">强度 / 半径</span>
          <div class="vec-inputs">
            <input class="num-input" type="number" data-nd-num="strength" value="${p.strength ?? 45}" />
            <input class="num-input" type="number" data-nd-num="radius" value="${p.radius ?? 240}" />
          </div>
        </div>
      `);
    } else if (node.type === 'FieldBlend') {
      fields.push(`
        <div class="prop-row-simple">
          <span class="prop-label">混合模式</span>
          <select class="compact-select" data-nd-param="mode">
            <option value="add" ${p.mode === 'add' ? 'selected' : ''}>相加</option>
            <option value="max" ${p.mode === 'max' ? 'selected' : ''}>最大值</option>
            <option value="multiply" ${p.mode === 'multiply' ? 'selected' : ''}>倍增</option>
          </select>
        </div>
      `);
    } else {
      // Render numeric params generically
      for (const [k, v] of Object.entries(p)) {
        if (typeof v === 'number') {
          fields.push(`
            <div class="prop-row-simple">
              <span class="prop-label">${k}</span>
              <input class="num-input" type="number" step="1" data-nd-num="${k}" value="${v}" />
            </div>
          `);
        }
      }
    }

    const outgoing = g.edges.filter(e => e.fromNode === node.id);
    this.propsEl.innerHTML = `
      <div class="sec-card">
        <div class="sec-title"><span>${def.title}</span><span style="color:var(--text-dim)">${def.category}</span></div>
        <div class="sec-body">${fields.join('')}</div>
      </div>
      <div class="sec-card">
        <div class="sec-title"><span>实时求值结果</span></div>
        <div class="sec-body" style="font-size:11px;color:var(--text-muted)">
          <div>状态: <b style="color:${res?.error ? 'var(--danger)' : 'var(--emerald)'}">${res?.error || res?.summary || '正常'}</b></div>
          <div>下游分支连接数: <b>${outgoing.length}</b></div>
        </div>
      </div>
    `;

    this.propsEl.querySelector('[data-nd-title]')?.addEventListener('change', (e) => {
      node.title = e.target.value;
      this.app.commitMutation('重命名节点');
    });
    this.propsEl.querySelectorAll('[data-nd-param]').forEach(el => {
      el.addEventListener('change', () => {
        node.params[el.dataset.ndParam] = el.value;
        this.app.commitMutation('修改节点参数');
      });
    });
    this.propsEl.querySelectorAll('[data-nd-num]').forEach(el => {
      el.addEventListener('change', () => {
        node.params[el.dataset.ndNum] = Number(el.value);
        this.app.commitMutation('修改节点数值');
      });
    });
  }

  _toGraphPt(e, g) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const pan = g.pan || [20, 20];
    const zoom = g.zoom || 1;
    return [(sx - pan[0]) / zoom, (sy - pan[1]) / zoom, sx, sy];
  }

  _bindCanvas() {
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const comp = this.app.getActiveComp();
      if (!comp) return;
      const g = comp.nodeGraph;
      g.zoom = clamp((g.zoom || 1) * (e.deltaY < 0 ? 1.1 : 0.91), 0.45, 2.0);
      this.draw();
    }, { passive: false });

    this.canvas.addEventListener('pointerdown', (e) => {
      const comp = this.app.getActiveComp();
      if (!comp) return;
      const g = comp.nodeGraph;
      const [gx, gy, sx, sy] = this._toGraphPt(e, g);
      this.canvas.setPointerCapture(e.pointerId);

      // 1. Check Ports first
      for (const pt of this.portHitTargets) {
        if (Math.hypot(gx - pt.x, gy - pt.y) <= 10) {
          if (pt.isOutput) {
            this.drag = { kind: 'wire', fromNode: pt.node.id, fromPort: pt.port.id, portType: pt.port.type, color: pt.color, x0: pt.x, y0: pt.y, cx: gx, cy: gy };
            return;
          } else {
            // Disconnect existing edge on input port
            const idx = g.edges.findIndex(ed => ed.toNode === pt.node.id && ed.toPort === pt.port.id);
            if (idx >= 0) {
              g.edges.splice(idx, 1);
              this.app.commitMutation('断开节点连线');
              return;
            }
          }
        }
      }

      // 2. Check Node bodies (reverse = top node first)
      for (let i = g.nodes.length - 1; i >= 0; i--) {
        const nd = g.nodes[i];
        const { w, h } = this._nodeSize(nd);
        if (gx >= nd.x && gx <= nd.x + w && gy >= nd.y && gy <= nd.y + h) {
          if (e.shiftKey) {
            if (this.selectedNodeIds.has(nd.id)) this.selectedNodeIds.delete(nd.id);
            else this.selectedNodeIds.add(nd.id);
          } else if (!this.selectedNodeIds.has(nd.id)) {
            this.selectedNodeIds = new Set([nd.id]);
          }
          this.drag = {
            kind: 'moveNodes',
            startGx: gx, startGy: gy,
            nodes: g.nodes.filter(n => this.selectedNodeIds.has(n.id)).map(n => ({ node: n, ox: n.x, oy: n.y })),
            changed: false,
          };
          this.renderProps();
          this.draw();
          return;
        }
      }

      // 3. Check wire midpoint click to disconnect
      for (const wh of this.wireHitTargets) {
        if (Math.hypot(gx - wh.mx, gy - wh.my) <= 11) {
          g.edges = g.edges.filter(ed => ed.id !== wh.edge.id);
          this.app.commitMutation('断开节点连线');
          return;
        }
      }

      // 4. Pan background
      this.selectedNodeIds.clear();
      this.renderProps();
      this.drag = { kind: 'pan', startSx: sx, startSy: sy, origPan: [...(g.pan || [20, 20])] };
      this.draw();
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      const comp = this.app.getActiveComp();
      if (!comp) return;
      const g = comp.nodeGraph;
      const [gx, gy, sx, sy] = this._toGraphPt(e, g);

      if (this.drag.kind === 'pan') {
        g.pan = [this.drag.origPan[0] + (sx - this.drag.startSx), this.drag.origPan[1] + (sy - this.drag.startSy)];
        this.draw();
      } else if (this.drag.kind === 'moveNodes') {
        const dx = gx - this.drag.startGx, dy = gy - this.drag.startGy;
        for (const item of this.drag.nodes) {
          item.node.x = Math.round(item.ox + dx);
          item.node.y = Math.round(item.oy + dy);
        }
        this.drag.changed = true;
        this.draw();
      } else if (this.drag.kind === 'wire') {
        this.drag.cx = gx;
        this.drag.cy = gy;
        this.draw();
      }
    });

    const endDrag = (e) => {
      if (!this.drag) return;
      const comp = this.app.getActiveComp();
      const g = comp?.nodeGraph;
      if (this.drag.kind === 'wire' && g) {
        const [gx, gy] = this._toGraphPt(e, g);
        const target = this.portHitTargets.find(pt =>
          !pt.isOutput && pt.node.id !== this.drag.fromNode && Math.hypot(gx - pt.x, gy - pt.y) <= 14
        );
        if (target) {
          if (target.port.type !== this.drag.portType) {
            this.app.toast(`端口类型不匹配：${PORT_TYPES[this.drag.portType]?.label} → ${PORT_TYPES[target.port.type]?.label}`);
          } else {
            // Replace existing edge on this specific input port, allowing output port to branch freely!
            g.edges = g.edges.filter(ed => !(ed.toNode === target.node.id && ed.toPort === target.port.id));
            g.edges.push({
              id: nextId('ed'),
              fromNode: this.drag.fromNode,
              fromPort: this.drag.fromPort,
              toNode: target.node.id,
              toPort: target.port.id,
            });
            this.drag = null;
            this.app.commitMutation('连接节点端口');
            return;
          }
        }
      }
      const ch = this.drag.changed;
      this.drag = null;
      if (ch) this.app.commitMutation('移动节点');
      else this.draw();
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }

  duplicateSelected() {
    const comp = this.app.getActiveComp();
    if (!comp || this.selectedNodeIds.size === 0) return;
    const g = comp.nodeGraph;
    const newIds = new Set();
    for (const id of this.selectedNodeIds) {
      const orig = g.nodes.find(n => n.id === id);
      if (!orig) continue;
      const copy = JSON.parse(JSON.stringify(orig));
      copy.id = nextId('nd');
      copy.x += 34; copy.y += 34;
      copy.title = (orig.title || orig.type) + ' 副本';
      g.nodes.push(copy);
      newIds.add(copy.id);
    }
    this.selectedNodeIds = newIds;
    this.app.commitMutation('复制节点');
  }

  groupSelected() {
    const comp = this.app.getActiveComp();
    if (!comp || this.selectedNodeIds.size < 1) {
      this.app.toast('请先选择至少 1 个节点再封装节点组');
      return;
    }
    const grp = encapsulateNodesIntoGroup(comp.nodeGraph, [...this.selectedNodeIds], '自定义节点组');
    if (grp) {
      this.selectedNodeIds = new Set([grp.id]);
      this.app.commitMutation('封装节点组');
    }
  }

  deleteSelected() {
    const comp = this.app.getActiveComp();
    if (!comp || this.selectedNodeIds.size === 0) return;
    const g = comp.nodeGraph;
    g.nodes = g.nodes.filter(n => !this.selectedNodeIds.has(n.id));
    g.edges = g.edges.filter(e => !this.selectedNodeIds.has(e.fromNode) && !this.selectedNodeIds.has(e.toNode));
    this.selectedNodeIds.clear();
    this.app.commitMutation('删除节点');
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function roundRectTop(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
