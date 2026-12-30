/**
 * Visual Procedural Node Graph Editor:
 * - Pan & Zoom node canvas, SVG cubic Bezier connections color-coded by port type
 * - Create, connect, disconnect, branch, duplicate, delete, and encapsulate Node Groups
 * - Enter/Exit Group Node breadcrumb
 * - Live inspection of port values & geometry summaries at current time
 */

import { createNode, encapsulateNodesIntoGroup, NODE_DEFS, PORT_TYPES } from '../core/nodes.js';
import { clamp } from '../core/math.js';

export class NodeEditorController {
  constructor(app, rootEl) {
    this.app = app;
    this.rootEl = rootEl;
    this.pan = [20, 20];
    this.zoom = 1.0;
    this.groupStack = []; // stack of { nodeId, title, graphRef }
    this.dragState = null;
    this.wireDraft = null;
    this._built = false;
    this._renderSkeleton();
  }

  _renderSkeleton() {
    if (this._built) return;
    this._built = true;
    this.rootEl.innerHTML = `
      <div class="ne-toolbar">
        <div class="ne-breadcrumb" data-el="breadcrumb"></div>
        <div class="ne-actions">
          <select class="ne-add-select" data-el="add-type" aria-label="选择要添加的节点类型">
            ${Object.entries(NODE_DEFS).filter(([k]) => k !== 'group').map(([k, d]) => `<option value="${k}">${d.category} · ${d.title}</option>`).join('')}
          </select>
          <button type="button" class="btn-sm" data-act="add">+ 添加节点</button>
          <button type="button" class="btn-sm" data-act="dup">复制</button>
          <button type="button" class="btn-sm" data-act="group">封装节点组</button>
          <button type="button" class="btn-sm danger" data-act="del">删除</button>
        </div>
      </div>
      <div class="ne-stage" data-el="stage">
        <svg class="ne-wires" data-el="wires"></svg>
        <div class="ne-nodes" data-el="nodes"></div>
      </div>
    `;

    this.breadcrumbEl = this.rootEl.querySelector('[data-el="breadcrumb"]');
    this.addSel = this.rootEl.querySelector('[data-el="add-type"]');
    this.stageEl = this.rootEl.querySelector('[data-el="stage"]');
    this.wiresSvg = this.rootEl.querySelector('[data-el="wires"]');
    this.nodesLayer = this.rootEl.querySelector('[data-el="nodes"]');

    this.rootEl.querySelector('.ne-toolbar').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'add') this._addSelectedNode();
      else if (act === 'dup') this._duplicateSelected();
      else if (act === 'group') this._encapsulateSelected();
      else if (act === 'del') this._deleteSelected();
      else if (btn.dataset.crumb !== undefined) {
        const idx = Number(btn.dataset.crumb);
        this.groupStack = this.groupStack.slice(0, idx);
        this.render();
      }
    });

    this.stageEl.addEventListener('pointerdown', (e) => this._onStageDown(e));
    window.addEventListener('pointermove', (e) => this._onStageMove(e));
    window.addEventListener('pointerup', (e) => this._onStageUp(e));
    this.stageEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom = clamp(this.zoom * (e.deltaY > 0 ? 0.92 : 1.09), 0.45, 2.0);
      this.render();
    }, { passive: false });
  }

  getActiveGraph() {
    const comp = this.app.getActiveComp();
    if (!comp) return null;
    if (this.groupStack.length > 0) {
      return this.groupStack[this.groupStack.length - 1].graphRef;
    }
    if (!comp.nodeGraph) comp.nodeGraph = { nodes: [], edges: [] };
    return comp.nodeGraph;
  }

  _addSelectedNode() {
    const g = this.getActiveGraph();
    if (!g) return;
    this.app.history.pushSnapshot(this.app.project, '添加程序节点');
    const type = this.addSel.value;
    const n = createNode(type, 160 + (g.nodes.length % 4) * 90, 120 + (g.nodes.length % 3) * 80);
    g.nodes.push(n);
    this.app.project.selectedNodeIds = [n.id];
    this.app.requestRender();
    this.app.updateUI();
  }

  _duplicateSelected() {
    const g = this.getActiveGraph();
    if (!g) return;
    const sel = g.nodes.filter((n) => this.app.project.selectedNodeIds.includes(n.id));
    if (sel.length === 0) return;
    this.app.history.pushSnapshot(this.app.project, '复制节点');
    const newIds = [];
    for (const n of sel) {
      const clone = structuredClone(n);
      clone.id = `nd_${Math.random().toString(36).slice(2, 9)}`;
      clone.x += 40;
      clone.y += 40;
      g.nodes.push(clone);
      newIds.push(clone.id);
    }
    this.app.project.selectedNodeIds = newIds;
    this.app.requestRender();
    this.app.updateUI();
  }

  _encapsulateSelected() {
    const g = this.getActiveGraph();
    if (!g || this.app.project.selectedNodeIds.length < 2) {
      this.app.showToast('请按住 Shift 选中至少 2 个节点再封装节点组');
      return;
    }
    this.app.history.pushSnapshot(this.app.project, '封装节点组');
    const grp = encapsulateNodesIntoGroup(g, this.app.project.selectedNodeIds, '自定义节点组');
    if (grp) {
      this.app.project.selectedNodeIds = [grp.id];
      this.app.requestRender();
      this.app.updateUI();
    }
  }

  _deleteSelected() {
    const g = this.getActiveGraph();
    if (!g || this.app.project.selectedNodeIds.length === 0) return;
    this.app.history.pushSnapshot(this.app.project, '删除节点');
    const delSet = new Set(this.app.project.selectedNodeIds);
    g.nodes = g.nodes.filter((n) => !delSet.has(n.id));
    g.edges = g.edges.filter((e) => !delSet.has(e.fromNode) && !delSet.has(e.toNode));
    this.app.project.selectedNodeIds = [];
    this.app.requestRender();
    this.app.updateUI();
  }

  render() {
    const g = this.getActiveGraph();
    if (!g) return;
    const evalState = this.app.viewport?.lastEval;
    const nodeResults = evalState?.nodeEval?.nodeResults || new Map();

    // Breadcrumbs
    this.breadcrumbEl.innerHTML = `<button type="button" class="crumb-btn" data-crumb="0">主节点图</button>` +
      this.groupStack.map((item, idx) => `<span> / </span><button type="button" class="crumb-btn" data-crumb="${idx + 1}">${escapeHtml(item.title)}</button>`).join('');

    this.nodesLayer.style.transform = `translate(${this.pan[0]}px, ${this.pan[1]}px) scale(${this.zoom})`;
    const selSet = new Set(this.app.project.selectedNodeIds);

    this.nodesLayer.innerHTML = g.nodes.map((node) => {
      const isSel = selSet.has(node.id);
      const res = nodeResults.get(node.id);
      const summary = res?.error
        ? `<span class="ne-err">${escapeHtml(res.error)}</span>`
        : Object.values(res?.summaries || {}).slice(0, 1).map((s) => escapeHtml(s)).join('');

      const insHtml = (node.inputs || []).map((inp) => {
        const pt = PORT_TYPES[inp.type] || PORT_TYPES.scalar;
        return `
          <div class="ne-port-row in">
            <span class="ne-socket" data-node="${node.id}" data-port="${inp.id}" data-dir="in" data-ptype="${inp.type}" style="border-color:${pt.color}"></span>
            <span class="ne-port-lbl">${escapeHtml(inp.label)}</span>
          </div>`;
      }).join('');

      const outsHtml = (node.outputs || []).map((outp) => {
        const pt = PORT_TYPES[outp.type] || PORT_TYPES.scalar;
        return `
          <div class="ne-port-row out">
            <span class="ne-port-lbl">${escapeHtml(outp.label)}</span>
            <span class="ne-socket" data-node="${node.id}" data-port="${outp.id}" data-dir="out" data-ptype="${outp.type}" style="background:${pt.color};border-color:${pt.color}"></span>
          </div>`;
      }).join('');

      const grpBtn = node.type === 'group'
        ? `<button type="button" class="btn-xs" data-enter-group="${node.id}">进入组</button>`
        : '';

      return `
        <div class="ne-node ${isSel ? 'selected' : ''}" data-node-id="${node.id}" style="left:${node.x}px;top:${node.y}px;">
          <div class="ne-node-hdr">
            <span class="ne-node-title">${escapeHtml(node.title)}</span>
            ${grpBtn}
          </div>
          <div class="ne-node-body">
            <div class="ne-ports-in">${insHtml}</div>
            <div class="ne-ports-out">${outsHtml}</div>
          </div>
          <div class="ne-node-foot">${summary || '就绪'}</div>
        </div>`;
    }).join('');

    this.drawWires();
  }

  _getSocketCenter(nodeId, portId, dir) {
    const el = this.nodesLayer.querySelector(`.ne-socket[data-node="${nodeId}"][data-port="${portId}"][data-dir="${dir}"]`);
    if (!el) return null;
    const stageRect = this.stageEl.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return [r.left + r.width * 0.5 - stageRect.left, r.top + r.height * 0.5 - stageRect.top];
  }

  drawWires() {
    const g = this.getActiveGraph();
    if (!g) return;
    const wires = [];
    for (const edge of g.edges) {
      const p0 = this._getSocketCenter(edge.fromNode, edge.fromPort, 'out');
      const p1 = this._getSocketCenter(edge.toNode, edge.toPort, 'in');
      if (!p0 || !p1) continue;
      const fromNode = g.nodes.find((n) => n.id === edge.fromNode);
      const outDef = fromNode?.outputs?.find((o) => o.id === edge.fromPort);
      const color = PORT_TYPES[outDef?.type]?.color || '#94a3b8';
      const dx = Math.max(40, Math.abs(p1[0] - p0[0]) * 0.5);
      wires.push(
        `<path class="ne-wire" data-edge-id="${edge.id}" d="M ${p0[0]} ${p0[1]} C ${p0[0] + dx} ${p0[1]}, ${p1[0] - dx} ${p1[1]}, ${p1[0]} ${p1[1]}" stroke="${color}" fill="none" stroke-width="2.4"/>`
      );
    }
    if (this.wireDraft) {
      const { x0, y0, x1, y1, color } = this.wireDraft;
      const dx = Math.max(40, Math.abs(x1 - x0) * 0.5);
      wires.push(`<path d="M ${x0} ${y0} C ${x0 + dx} ${y0}, ${x1 - dx} ${y1}, ${x1} ${y1}" stroke="${color}" stroke-dasharray="5 4" fill="none" stroke-width="2.2"/>`);
    }
    this.wiresSvg.innerHTML = wires.join('');
  }

  _onStageDown(e) {
    const g = this.getActiveGraph();
    if (!g) return;

    // Enter group button
    const enterGrpId = e.target.dataset?.enterGroup;
    if (enterGrpId) {
      const grp = g.nodes.find((n) => n.id === enterGrpId);
      if (grp?.params?.subgraph) {
        this.groupStack.push({ nodeId: grp.id, title: grp.title, graphRef: grp.params.subgraph });
        this.render();
      }
      return;
    }

    // Disconnect wire on click
    const wire = e.target.closest('.ne-wire');
    if (wire) {
      this.app.history.pushSnapshot(this.app.project, '断开节点连线');
      g.edges = g.edges.filter((ed) => ed.id !== wire.dataset.edgeId);
      this.app.requestRender();
      this.render();
      return;
    }

    // Start dragging wire from socket
    const socket = e.target.closest('.ne-socket');
    if (socket) {
      const stageRect = this.stageEl.getBoundingClientRect();
      const r = socket.getBoundingClientRect();
      const x0 = r.left + r.width * 0.5 - stageRect.left;
      const y0 = r.top + r.height * 0.5 - stageRect.top;
      const ptype = socket.dataset.ptype;
      this.wireDraft = {
        fromNode: socket.dataset.node,
        fromPort: socket.dataset.port,
        dir: socket.dataset.dir,
        ptype,
        color: PORT_TYPES[ptype]?.color || '#f59e0b',
        x0, y0, x1: x0, y1: y0,
      };
      this.drawWires();
      return;
    }

    // Drag node
    const nodeEl = e.target.closest('.ne-node');
    if (nodeEl) {
      const nid = nodeEl.dataset.nodeId;
      if (e.shiftKey) {
        const i = this.app.project.selectedNodeIds.indexOf(nid);
        if (i >= 0) this.app.project.selectedNodeIds.splice(i, 1);
        else this.app.project.selectedNodeIds.push(nid);
      } else if (!this.app.project.selectedNodeIds.includes(nid)) {
        this.app.project.selectedNodeIds = [nid];
      }
      const node = g.nodes.find((n) => n.id === nid);
      if (node) {
        this.app.history.beginAction(this.app.project);
        this.dragState = {
          kind: 'moveNode',
          startX: e.clientX,
          startY: e.clientY,
          nodes: g.nodes
            .filter((n) => this.app.project.selectedNodeIds.includes(n.id))
            .map((n) => ({ node: n, origX: n.x, origY: n.y })),
        };
      }
      this.render();
      this.app.inspector?.render();
      return;
    }

    // Pan node canvas
    this.dragState = { kind: 'pan', startX: e.clientX, startY: e.clientY, origPan: [...this.pan] };
  }

  _onStageMove(e) {
    if (this.wireDraft) {
      const r = this.stageEl.getBoundingClientRect();
      this.wireDraft.x1 = e.clientX - r.left;
      this.wireDraft.y1 = e.clientY - r.top;
      this.drawWires();
      return;
    }
    if (!this.dragState) return;
    if (this.dragState.kind === 'pan') {
      this.pan = [
        this.dragState.origPan[0] + (e.clientX - this.dragState.startX),
        this.dragState.origPan[1] + (e.clientY - this.dragState.startY),
      ];
      this.render();
    } else if (this.dragState.kind === 'moveNode') {
      const dx = (e.clientX - this.dragState.startX) / this.zoom;
      const dy = (e.clientY - this.dragState.startY) / this.zoom;
      for (const item of this.dragState.nodes) {
        item.node.x = Math.round(item.origX + dx);
        item.node.y = Math.round(item.origY + dy);
      }
      this.render();
    }
  }

  _onStageUp(e) {
    if (this.wireDraft) {
      const socket = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.ne-socket');
      const g = this.getActiveGraph();
      if (socket && g) {
        const targetDir = socket.dataset.dir;
        const targetNode = socket.dataset.node;
        const targetPort = socket.dataset.port;
        if (this.wireDraft.dir !== targetDir && this.wireDraft.fromNode !== targetNode) {
          const fromNode = this.wireDraft.dir === 'out' ? this.wireDraft.fromNode : targetNode;
          const fromPort = this.wireDraft.dir === 'out' ? this.wireDraft.fromPort : targetPort;
          const toNode = this.wireDraft.dir === 'in' ? this.wireDraft.fromNode : targetNode;
          const toPort = this.wireDraft.dir === 'in' ? this.wireDraft.fromPort : targetPort;

          this.app.history.pushSnapshot(this.app.project, '连接程序节点');
          g.edges = g.edges.filter((ed) => !(ed.toNode === toNode && ed.toPort === toPort));
          g.edges.push({
            id: `ed_${Math.random().toString(36).slice(2, 9)}`,
            fromNode,
            fromPort,
            toNode,
            toPort,
          });
          this.app.requestRender();
        }
      }
      this.wireDraft = null;
      this.render();
      return;
    }

    if (this.dragState) {
      if (this.dragState.kind === 'moveNode') {
        this.app.history.commitAction(this.app.project, '移动节点');
      }
      this.dragState = null;
    }
  }
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
