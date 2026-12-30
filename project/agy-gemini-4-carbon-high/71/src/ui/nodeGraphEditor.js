// Interactive Visual Procedural Node Graph Editor
// Supports typed ports (scalar, vector, color, geometry, field), Bezier wire creation/disconnection,
// multi-consumer branching visualization, live port/node evaluation summaries, node duplication,
// Group Node encapsulation/ungrouping, pan/zoom, and live node parameter & keyframe editing.

import { clamp, vec2Dist } from '../math/vecMat.js';
import {
  PORT_TYPES,
  NODE_DEFS,
  createNode,
  getNodePorts,
  connectNodes,
  disconnectLink,
  duplicateNodes,
  encapsulateNodesIntoGroup,
  ungroupNode
} from '../core/nodes.js';
import { createAnimProp, setPropValueAtTime, togglePropAnimation } from '../core/animation.js';
import { evaluateProp } from '../core/expression.js';
import { FONT_CATALOG } from '../geometry/glyphs.js';

const NODE_W = 192;
const HEADER_H = 26;
const PORT_ROW_H = 20;
const SUMMARY_H = 22;

export class NodeGraphEditor {
  constructor(app) {
    this.app = app;
    this.canvas = document.getElementById('node-graph-canvas');
    this.ctx = this.canvas?.getContext('2d');
    this.inspectorEl = document.getElementById('node-inspector-pane');

    this.panX = 24;
    this.panY = 18;
    this.scale = 0.86;

    this.selectedNodeIds = new Set(['node_deform']);
    this.selectedLinkId = null;
    this.hoveredPort = null;
    this.hoveredLinkId = null;
    this._drag = null;
    this._hasInitialFit = false;

    this._bindEvents();
  }

  getGraph() {
    const comp = this.app.getActiveComp();
    if (!comp) return null;
    if (!comp.nodeGraph) comp.nodeGraph = { nodes: [], links: [] };
    return comp.nodeGraph;
  }

  clientToGraph(e) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    return [
      (sx - this.panX) / this.scale,
      (sy - this.panY) / this.scale,
      sx,
      sy
    ];
  }

  getNodeHeight(node) {
    const ports = getNodePorts(node);
    const rows = Math.max(1, ports.inputs.length, ports.outputs.length);
    return HEADER_H + rows * PORT_ROW_H + SUMMARY_H + 8;
  }

  getPortPosition(node, portId, isOutput) {
    const ports = getNodePorts(node);
    const list = isOutput ? ports.outputs : ports.inputs;
    const idx = list.findIndex((p) => p.id === portId);
    const rowIdx = Math.max(0, idx);
    const x = isOutput ? node.x + NODE_W : node.x;
    const y = node.y + HEADER_H + 12 + rowIdx * PORT_ROW_H;
    return [x, y];
  }

  fitToGraph() {
    const graph = this.getGraph();
    if (!this.canvas || !graph || !graph.nodes.length) {
      this.panX = 40;
      this.panY = 30;
      this.scale = 1.0;
      this.render();
      return;
    }
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const cw = Math.max(320, rect.width);
    const ch = Math.max(160, rect.height);

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of graph.nodes) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + NODE_W);
      maxY = Math.max(maxY, n.y + this.getNodeHeight(n));
    }
    minX -= 32;
    minY -= 32;
    maxX += 32;
    maxY += 32;
    const gw = Math.max(200, maxX - minX);
    const gh = Math.max(140, maxY - minY);
    this.scale = clamp(Math.min(cw / gw, ch / gh), 0.36, 1.2);
    this.panX = (cw - gw * this.scale) * 0.5 - minX * this.scale;
    this.panY = (ch - gh * this.scale) * 0.5 - minY * this.scale;
    this.render();
  }

  _bindEvents() {
    if (!this.canvas) return;
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const prevScale = this.scale;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const nextScale = clamp(prevScale * factor, 0.35, 2.0);
      this.panX = mx - ((mx - this.panX) / prevScale) * nextScale;
      this.panY = my - ((my - this.panY) / prevScale) * nextScale;
      this.scale = nextScale;
      this.render();
    }, { passive: false });

    this.canvas.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    window.addEventListener('pointermove', (e) => this._onPointerMove(e));
    window.addEventListener('pointerup', (e) => this._onPointerUp(e));
  }

  _hitTestPort(graph, gx, gy) {
    const tol = 10 / this.scale;
    for (let i = graph.nodes.length - 1; i >= 0; i--) {
      const n = graph.nodes[i];
      const ports = getNodePorts(n);
      for (const p of ports.outputs) {
        const pos = this.getPortPosition(n, p.id, true);
        if (vec2Dist([gx, gy], pos) <= tol) {
          return { nodeId: n.id, portId: p.id, type: p.type, label: p.label, isOutput: true, pos };
        }
      }
      for (const p of ports.inputs) {
        const pos = this.getPortPosition(n, p.id, false);
        if (vec2Dist([gx, gy], pos) <= tol) {
          return { nodeId: n.id, portId: p.id, type: p.type, label: p.label, isOutput: false, pos };
        }
      }
    }
    return null;
  }

  _hitTestNode(graph, gx, gy) {
    for (let i = graph.nodes.length - 1; i >= 0; i--) {
      const n = graph.nodes[i];
      const nh = this.getNodeHeight(n);
      if (gx >= n.x && gx <= n.x + NODE_W && gy >= n.y && gy <= n.y + nh) {
        return n;
      }
    }
    return null;
  }

  _hitTestLink(graph, gx, gy) {
    const tol = 8 / this.scale;
    for (const l of graph.links) {
      const fn = graph.nodes.find((n) => n.id === l.fromNode);
      const tn = graph.nodes.find((n) => n.id === l.toNode);
      if (!fn || !tn) continue;
      const p0 = this.getPortPosition(fn, l.fromPort, true);
      const p3 = this.getPortPosition(tn, l.toPort, false);
      const dx = Math.max(45, Math.abs(p3[0] - p0[0]) * 0.48);
      const c1 = [p0[0] + dx, p0[1]];
      const c2 = [p3[0] - dx, p3[1]];
      for (let s = 1; s <= 18; s++) {
        const t = s / 18;
        const inv = 1 - t;
        const px = inv * inv * inv * p0[0] + 3 * inv * inv * t * c1[0] + 3 * inv * t * t * c2[0] + t * t * t * p3[0];
        const py = inv * inv * inv * p0[1] + 3 * inv * inv * t * c1[1] + 3 * inv * t * t * c2[1] + t * t * t * p3[1];
        if (Math.hypot(gx - px, gy - py) <= tol) return l;
      }
    }
    return null;
  }

  _onPointerDown(e) {
    const graph = this.getGraph();
    if (!graph) return;
    const [gx, gy, sx, sy] = this.clientToGraph(e);

    // Middle mouse or Right-drag or Alt-drag pans the node canvas
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      this._drag = { kind: 'pan', startSX: sx, startSY: sy, origPanX: this.panX, origPanY: this.panY };
      return;
    }

    const hitPort = this._hitTestPort(graph, gx, gy);
    if (hitPort) {
      // Right-click on an input port disconnects its incoming wire immediately
      if (e.button === 2 && !hitPort.isOutput) {
        const existing = graph.links.find((l) => l.toNode === hitPort.nodeId && l.toPort === hitPort.portId);
        if (existing) {
          this.app.history.recordImmediate(this.app.project, () => {
            disconnectLink(graph, existing.id);
          }, '断开节点连线');
          this.app.requestRender(true);
        }
        return;
      }
      if (e.button === 0) {
        // Dragging from an already-wired input port detaches and re-drags that wire!
        if (!hitPort.isOutput) {
          const existing = graph.links.find((l) => l.toNode === hitPort.nodeId && l.toPort === hitPort.portId);
          if (existing) {
            const fn = graph.nodes.find((n) => n.id === existing.fromNode);
            const fPort = fn ? getNodePorts(fn).outputs.find((p) => p.id === existing.fromPort) : null;
            if (fn && fPort) {
              this.app.history.beginTransaction(this.app.project, '重接节点连线');
              disconnectLink(graph, existing.id);
              this._drag = {
                kind: 'wire',
                fromPort: {
                  nodeId: fn.id,
                  portId: fPort.id,
                  type: fPort.type,
                  isOutput: true,
                  pos: this.getPortPosition(fn, fPort.id, true)
                },
                curPos: [gx, gy]
              };
              this.render();
              return;
            }
          }
        }
        this._drag = {
          kind: 'wire',
          fromPort: hitPort,
          curPos: [gx, gy]
        };
        return;
      }
    }

    if (e.button !== 0) {
      this._drag = { kind: 'pan', startSX: sx, startSY: sy, origPanX: this.panX, origPanY: this.panY };
      return;
    }

    const hitNode = this._hitTestNode(graph, gx, gy);
    if (hitNode) {
      this.selectedLinkId = null;
      if (e.shiftKey) {
        if (this.selectedNodeIds.has(hitNode.id)) this.selectedNodeIds.delete(hitNode.id);
        else this.selectedNodeIds.add(hitNode.id);
      } else if (!this.selectedNodeIds.has(hitNode.id)) {
        this.selectedNodeIds.clear();
        this.selectedNodeIds.add(hitNode.id);
      }

      const moving = graph.nodes
        .filter((n) => this.selectedNodeIds.has(n.id))
        .map((n) => ({ node: n, origX: n.x, origY: n.y }));

      this.app.history.beginTransaction(this.app.project, '移动程序节点');
      this._drag = { kind: 'moveNodes', startGX: gx, startGY: gy, moving };
      this.renderInspector();
      this.render();
      return;
    }

    const hitLink = this._hitTestLink(graph, gx, gy);
    if (hitLink) {
      this.selectedNodeIds.clear();
      this.selectedLinkId = hitLink.id;
      this.renderInspector();
      this.render();
      return;
    }

    // Marquee select or pan
    if (e.shiftKey) {
      this._drag = { kind: 'marquee', x0: gx, y0: gy, x1: gx, y1: gy };
    } else {
      this.selectedNodeIds.clear();
      this.selectedLinkId = null;
      this._drag = { kind: 'pan', startSX: sx, startSY: sy, origPanX: this.panX, origPanY: this.panY };
      this.renderInspector();
      this.render();
    }
  }

  _onPointerMove(e) {
    if (!this.canvas) return;
    const graph = this.getGraph();
    if (!graph) return;
    const [gx, gy, sx, sy] = this.clientToGraph(e);

    if (!this._drag) {
      // Hover inspection feedback only when mouse is over node canvas
      const rect = this.canvas.getBoundingClientRect();
      if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
        const hp = this._hitTestPort(graph, gx, gy);
        const hl = hp ? null : this._hitTestLink(graph, gx, gy);
        const changed = (hp?.nodeId !== this.hoveredPort?.nodeId || hp?.portId !== this.hoveredPort?.portId || hl?.id !== this.hoveredLinkId);
        this.hoveredPort = hp;
        this.hoveredLinkId = hl ? hl.id : null;
        if (changed) this.render();
      }
      return;
    }

    const d = this._drag;
    if (d.kind === 'pan') {
      this.panX = d.origPanX + (sx - d.startSX);
      this.panY = d.origPanY + (sy - d.startSY);
      this.render();
    } else if (d.kind === 'moveNodes') {
      const dx = gx - d.startGX;
      const dy = gy - d.startGY;
      for (const item of d.moving) {
        item.node.x = Math.round(item.origX + dx);
        item.node.y = Math.round(item.origY + dy);
      }
      this.render();
    } else if (d.kind === 'wire') {
      d.curPos = [gx, gy];
      this.hoveredPort = this._hitTestPort(graph, gx, gy);
      this.render();
    } else if (d.kind === 'marquee') {
      d.x1 = gx;
      d.y1 = gy;
      const minX = Math.min(d.x0, d.x1), maxX = Math.max(d.x0, d.x1);
      const minY = Math.min(d.y0, d.y1), maxY = Math.max(d.y0, d.y1);
      for (const n of graph.nodes) {
        const nh = this.getNodeHeight(n);
        if (n.x + NODE_W >= minX && n.x <= maxX && n.y + nh >= minY && n.y <= maxY) {
          this.selectedNodeIds.add(n.id);
        }
      }
      this.render();
    }
  }

  _onPointerUp(e) {
    if (!this._drag) return;
    const graph = this.getGraph();
    const d = this._drag;
    this._drag = null;

    if (d.kind === 'moveNodes') {
      this.app.history.commitTransaction(this.app.project);
      this.render();
      return;
    }

    if (d.kind === 'wire' && graph) {
      const [gx, gy] = this.clientToGraph(e);
      const targetPort = this._hitTestPort(graph, gx, gy);
      if (targetPort && targetPort.isOutput !== d.fromPort.isOutput) {
        const outP = d.fromPort.isOutput ? d.fromPort : targetPort;
        const inP = d.fromPort.isOutput ? targetPort : d.fromPort;
        let connectRes = null;
        this.app.history.beginTransaction(this.app.project, '连接程序节点');
        connectRes = connectNodes(graph, outP.nodeId, outP.portId, inP.nodeId, inP.portId);
        this.app.history.commitTransaction(this.app.project);
        if (!connectRes.ok) {
          this.app.showToast(connectRes.reason, 'warn');
        } else {
          this.app.showToast('节点已连接，下游几何/模拟已同步更新');
        }
      } else {
        this.app.history.commitTransaction(this.app.project);
      }
      this.app.requestRender(true);
      return;
    }

    this.renderInspector();
    this.render();
  }

  // Public Node Toolbar Operations
  addNodeOfType(type) {
    const graph = this.getGraph();
    if (!graph || !NODE_DEFS[type]) return;
    const rect = this.canvas.getBoundingClientRect();
    const cx = (rect.width * 0.42 - this.panX) / this.scale;
    const cy = (rect.height * 0.42 - this.panY) / this.scale;

    let added = null;
    this.app.history.recordImmediate(this.app.project, () => {
      added = createNode(type, Math.round(cx), Math.round(cy));
      graph.nodes.push(added);
    }, `创建节点: ${NODE_DEFS[type].title}`);

    if (added) {
      this.selectedNodeIds.clear();
      this.selectedNodeIds.add(added.id);
      this.selectedLinkId = null;
      this.app.requestRender(true);
    }
  }

  duplicateSelected() {
    const graph = this.getGraph();
    if (!graph || !this.selectedNodeIds.size) return;
    let copies = [];
    this.app.history.recordImmediate(this.app.project, () => {
      copies = duplicateNodes(graph, [...this.selectedNodeIds]);
    }, '复制程序节点');
    if (copies.length) {
      this.selectedNodeIds = new Set(copies.map((n) => n.id));
      this.app.requestRender(true);
    }
  }

  groupSelected() {
    const graph = this.getGraph();
    if (!graph || this.selectedNodeIds.size < 2) {
      this.app.showToast('请先按住 Shift 选择至少 2 个节点以封装节点组', 'warn');
      return;
    }
    let grp = null;
    this.app.history.recordImmediate(this.app.project, () => {
      grp = encapsulateNodesIntoGroup(graph, [...this.selectedNodeIds], '封装几何节点组');
    }, '封装程序节点组');
    if (grp) {
      this.selectedNodeIds = new Set([grp.id]);
      this.app.showToast('已封装为节点组，外部输入与多分支输出已自动保留');
      this.app.requestRender(true);
    }
  }

  ungroupSelected() {
    const graph = this.getGraph();
    if (!graph) return;
    const groupIds = [...this.selectedNodeIds].filter((id) => graph.nodes.find((n) => n.id === id)?.type === 'group');
    if (!groupIds.length) {
      this.app.showToast('当前未选中「封装节点组」', 'warn');
      return;
    }
    this.app.history.recordImmediate(this.app.project, () => {
      for (const gid of groupIds) ungroupNode(graph, gid);
    }, '解组程序节点组');
    this.selectedNodeIds.clear();
    this.app.requestRender(true);
  }

  deleteSelected() {
    const graph = this.getGraph();
    if (!graph) return false;
    if (this.selectedLinkId) {
      const lid = this.selectedLinkId;
      this.selectedLinkId = null;
      this.app.history.recordImmediate(this.app.project, () => {
        disconnectLink(graph, lid);
      }, '断开节点连线');
      this.app.requestRender(true);
      return true;
    }
    if (this.selectedNodeIds.size > 0) {
      const delSet = new Set(this.selectedNodeIds);
      this.selectedNodeIds.clear();
      this.app.history.recordImmediate(this.app.project, () => {
        graph.nodes = graph.nodes.filter((n) => !delSet.has(n.id));
        graph.links = graph.links.filter((l) => !delSet.has(l.fromNode) && !delSet.has(l.toNode));
      }, '删除程序节点');
      this.app.requestRender(true);
      return true;
    }
    return false;
  }

  render() {
    if (!this.canvas || !this.ctx) return;
    const parentRect = this.canvas.parentElement.getBoundingClientRect();
    if (parentRect.width < 20 || parentRect.height < 20) return;

    const w = Math.floor(parentRect.width);
    const h = Math.floor(parentRect.height);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      if (!this._hasInitialFit) {
        this._hasInitialFit = true;
        this.fitToGraph();
        return;
      }
    }

    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0d1017';
    ctx.fillRect(0, 0, w, h);

    // Subtle dot/grid background
    const gridStep = 28 * this.scale;
    if (gridStep >= 10) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
      const ox = ((this.panX % gridStep) + gridStep) % gridStep;
      const oy = ((this.panY % gridStep) + gridStep) % gridStep;
      for (let x = ox; x < w; x += gridStep) {
        for (let y = oy; y < h; y += gridStep) {
          ctx.fillRect(x, y, 1.5, 1.5);
        }
      }
    }

    const graph = this.getGraph();
    if (!graph || graph.nodes.length === 0) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('当前合成暂无程序几何节点 · 使用上方「+ 添加节点」构建程序生成管线', w * 0.5, h * 0.5);
      return;
    }

    ctx.save();
    ctx.translate(this.panX, this.panY);
    ctx.scale(this.scale, this.scale);

    // 1. Draw Wires (with color-coded port types & multi-consumer branch highlights!)
    for (const l of graph.links) {
      const fn = graph.nodes.find((n) => n.id === l.fromNode);
      const tn = graph.nodes.find((n) => n.id === l.toNode);
      if (!fn || !tn) continue;
      const p0 = this.getPortPosition(fn, l.fromPort, true);
      const p3 = this.getPortPosition(tn, l.toPort, false);
      const dx = Math.max(48, Math.abs(p3[0] - p0[0]) * 0.46);
      const col = PORT_TYPES[l.type]?.color || '#94a3b8';
      const isSel = l.id === this.selectedLinkId || l.id === this.hoveredLinkId;

      ctx.strokeStyle = isSel ? '#ffffff' : col;
      ctx.lineWidth = isSel ? 3.2 : 2.1;
      ctx.globalAlpha = isSel ? 1.0 : 0.86;
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.bezierCurveTo(p0[0] + dx, p0[1], p3[0] - dx, p3[1], p3[0], p3[1]);
      ctx.stroke();
      ctx.globalAlpha = 1.0;

      // Midpoint data flow chevron + live value tooltip if selected/hovered
      const mx = 0.5 * (p0[0] + p3[0]);
      const my = 0.5 * (p0[1] + p3[1]);
      ctx.fillStyle = isSel ? '#ffffff' : col;
      ctx.beginPath();
      ctx.arc(mx, my, isSel ? 4 : 2.6, 0, Math.PI * 2);
      ctx.fill();

      if (isSel && l.lastValueSummary) {
        const label = `${PORT_TYPES[l.type]?.label || l.type}连线 · ${l.lastValueSummary}`;
        ctx.font = '11px system-ui, sans-serif';
        const tw = ctx.measureText(label).width + 16;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(mx - tw * 0.5, my - 26, tw, 20, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.fillText(label, mx, my - 12);
      }
    }

    // Active drag wire preview
    if (this._drag?.kind === 'wire') {
      const fp = this._drag.fromPort;
      const p0 = fp.isOutput ? fp.pos : this._drag.curPos;
      const p3 = fp.isOutput ? this._drag.curPos : fp.pos;
      const dx = Math.max(40, Math.abs(p3[0] - p0[0]) * 0.45);
      ctx.strokeStyle = PORT_TYPES[fp.type]?.color || '#f8fafc';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.bezierCurveTo(p0[0] + dx, p0[1], p3[0] - dx, p3[1], p3[0], p3[1]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 2. Draw Node Cards
    const catColors = {
      '输入源': '#b45309',
      '几何处理': '#0f766e',
      '三维生成': '#c2410c',
      '空间场': '#6d28d9',
      '数学与参数': '#0369a1',
      '输出使用者': '#be185d',
      '节点组': '#4338ca'
    };

    for (const n of graph.nodes) {
      const nh = this.getNodeHeight(n);
      const isSel = this.selectedNodeIds.has(n.id);
      const def = NODE_DEFS[n.type];
      const hdrCol = catColors[def?.category] || '#334155';

      // Drop shadow & Card body
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.beginPath();
      ctx.roundRect(n.x + 2, n.y + 4, NODE_W, nh, 7);
      ctx.fill();

      ctx.fillStyle = '#171c26';
      ctx.strokeStyle = isSel ? '#f59e0b' : 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = isSel ? 2.0 : 1.1;
      ctx.beginPath();
      ctx.roundRect(n.x, n.y, NODE_W, nh, 7);
      ctx.fill();
      ctx.stroke();

      // Header bar
      ctx.fillStyle = hdrCol;
      ctx.beginPath();
      ctx.roundRect(n.x + 1, n.y + 1, NODE_W - 2, HEADER_H - 1, [6, 6, 0, 0]);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 11.5px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(n.title.slice(0, 16), n.x + 9, n.y + 17);

      // Typed Ports
      const ports = getNodePorts(n);
      ports.inputs.forEach((p) => {
        const [px, py] = this.getPortPosition(n, p.id, false);
        const col = PORT_TYPES[p.type]?.color || '#94a3b8';
        const isHov = this.hoveredPort?.nodeId === n.id && this.hoveredPort?.portId === p.id && !this.hoveredPort.isOutput;
        ctx.fillStyle = col;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, isHov ? 6.2 : 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '10.5px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(p.label, px + 9, py + 3.5);
      });

      ports.outputs.forEach((p) => {
        const [px, py] = this.getPortPosition(n, p.id, true);
        const col = PORT_TYPES[p.type]?.color || '#94a3b8';
        const isHov = this.hoveredPort?.nodeId === n.id && this.hoveredPort?.portId === p.id && this.hoveredPort.isOutput;
        ctx.fillStyle = col;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, isHov ? 6.2 : 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '10.5px system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(p.label, px - 9, py + 3.5);
      });

      // Bottom Live Evaluation Summary Strip!
      const sumY = n.y + nh - SUMMARY_H;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.beginPath();
      ctx.roundRect(n.x + 2, sumY, NODE_W - 4, SUMMARY_H - 2, [0, 0, 5, 5]);
      ctx.fill();

      ctx.fillStyle = '#fbbf24';
      ctx.font = '10px ui-monospace, system-ui, sans-serif';
      ctx.textAlign = 'left';
      const summary = n.lastSummary || '等待求值';
      ctx.fillText(summary.length > 23 ? summary.slice(0, 22) + '…' : summary, n.x + 8, sumY + 14);
    }

    // Marquee
    if (this._drag?.kind === 'marquee') {
      const m = this._drag;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.15)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1 / this.scale;
      ctx.fillRect(Math.min(m.x0, m.x1), Math.min(m.y0, m.y1), Math.abs(m.x1 - m.x0), Math.abs(m.y1 - m.y0));
      ctx.strokeRect(Math.min(m.x0, m.x1), Math.min(m.y0, m.y1), Math.abs(m.x1 - m.x0), Math.abs(m.y1 - m.y0));
    }

    ctx.restore();
  }

  // Render Right-side Selected Node / Link Parameter Editor
  renderInspector() {
    if (!this.inspectorEl) return;
    const graph = this.getGraph();
    const comp = this.app.getActiveComp();
    if (!graph || !comp) {
      this.inspectorEl.innerHTML = '<div class="empty-note">无活动节点图</div>';
      return;
    }

    if (this.selectedLinkId) {
      const link = graph.links.find((l) => l.id === this.selectedLinkId);
      if (link) {
        const fn = graph.nodes.find((n) => n.id === link.fromNode);
        const tn = graph.nodes.find((n) => n.id === link.toNode);
        const pInfo = PORT_TYPES[link.type] || { label: link.type, color: '#94a3b8' };
        this.inspectorEl.innerHTML = `
          <div class="node-insp-hdr">连线详情与实时数据</div>
          <div class="node-insp-row"><span>数据类型</span><strong style="color:${pInfo.color}">${pInfo.label}</strong></div>
          <div class="node-insp-row"><span>输出源</span><span>${fn?.title || link.fromNode} (${link.fromPort})</span></div>
          <div class="node-insp-row"><span>目标端</span><span>${tn?.title || link.toNode} (${link.toPort})</span></div>
          <div class="node-insp-summary">${link.lastValueSummary || '已连接'}</div>
          <button type="button" class="btn-danger-sm" id="btn-cut-sel-link">断开此连线 (Delete)</button>
        `;
        this.inspectorEl.querySelector('#btn-cut-sel-link')?.addEventListener('click', () => this.deleteSelected());
        return;
      }
    }

    const firstId = [...this.selectedNodeIds][0];
    const node = graph.nodes.find((n) => n.id === firstId);
    if (!node) {
      this.inspectorEl.innerHTML = `
        <div class="node-insp-hdr">程序节点说明</div>
        <div class="empty-note">
          点击任意节点编辑几何/空间场参数；从右侧端口拖线到左侧同色端口创建分支连接；右键输入端口可快速拆线。
        </div>
        <div class="port-legend">
          ${Object.entries(PORT_TYPES).map(([, info]) => `<span class="port-pill"><i style="background:${info.color}"></i>${info.label}</span>`).join('')}
        </div>
      `;
      return;
    }

    const p = node.params || {};
    const time = this.app.currentTime;
    const project = this.app.project;
    let fieldsHtml = '';

    const layerOptions = (filterFn) => {
      const opts = ['<option value="">(不使用图层源)</option>'];
      for (const l of comp.layers) {
        if (!filterFn || filterFn(l)) {
          opts.push(`<option value="${l.id}" ${p.sourceLayerId === l.id || p.targetLayerId === l.id ? 'selected' : ''}>${l.name}</option>`);
        }
      }
      return opts.join('');
    };

    const animScalarField = (propFieldKey, rawParamKey, label, step = 1) => {
      const animP = p[propFieldKey];
      const val = animP ? evaluateProp(animP, time, { project, comp, propKey: propFieldKey }) : (p[rawParamKey] ?? 0);
      const isAnim = !!(animP && animP.animated);
      return `
        <div class="node-param-line">
          <label>${label}</label>
          <div class="node-param-ctrl">
            <button type="button" class="mini-sw ${isAnim ? 'is-on' : ''}" data-nanim="${propFieldKey}" data-raw="${rawParamKey}" title="开启/关闭当前节点参数关键帧">⏱</button>
            <input type="number" step="${step}" value="${Number(val).toFixed(step < 1 ? 2 : 1)}" data-nprop="${propFieldKey}" data-nraw="${rawParamKey}">
          </div>
        </div>
      `;
    };

    if (node.type === 'text_glyph') {
      fieldsHtml += `
        <div class="node-param-line"><label>绑定文字层</label>
          <select data-nkey="sourceLayerId">${layerOptions((l) => l.type === 'text')}</select>
        </div>
        <div class="node-param-line"><label>内置文字</label>
          <input type="text" value="${p.text || ''}" data-nkey="text" data-ntype="str">
        </div>
        <div class="node-param-line"><label>字体</label>
          <select data-nkey="fontFamily">
            ${FONT_CATALOG.map((f) => `<option value="${f.id}" ${p.fontFamily === f.id ? 'selected' : ''}>${f.label.slice(0, 12)}</option>`).join('')}
          </select>
        </div>
        <div class="node-param-line"><label>字号</label>
          <input type="number" value="${p.fontSize ?? 220}" min="16" max="600" data-nkey="fontSize">
        </div>
      `;
    } else if (node.type === 'shape_source') {
      fieldsHtml += `
        <div class="node-param-line"><label>形状源</label>
          <select data-nkey="shapeKind">
            <option value="rect" ${p.shapeKind === 'rect' ? 'selected' : ''}>程序矩形</option>
            <option value="ellipse" ${p.shapeKind === 'ellipse' ? 'selected' : ''}>程序椭圆</option>
            <option value="layer" ${p.shapeKind === 'layer' ? 'selected' : ''}>引用形状层</option>
          </select>
        </div>
        <div class="node-param-line"><label>形状层</label>
          <select data-nkey="sourceLayerId">${layerOptions((l) => l.type === 'shape')}</select>
        </div>
        <div class="node-param-line"><label>宽度</label><input type="number" value="${p.width ?? 180}" data-nkey="width"></div>
        <div class="node-param-line"><label>高度</label><input type="number" value="${p.height ?? 180}" data-nkey="height"></div>
        <div class="node-param-line"><label>圆角</label><input type="number" value="${p.roundness ?? 12}" data-nkey="roundness"></div>
      `;
    } else if (node.type === 'primitive_3d') {
      fieldsHtml += `
        <div class="node-param-line"><label>三维预设</label>
          <select data-nkey="kind">
            <option value="anvil" ${p.kind === 'anvil' ? 'selected' : ''}>百炼铁砧</option>
            <option value="hammer" ${p.kind === 'hammer' ? 'selected' : ''}>重型锻锤</option>
            <option value="plane" ${p.kind === 'plane' ? 'selected' : ''}>工作台平面</option>
          </select>
        </div>
        <div class="node-param-line"><label>缩放系数</label><input type="number" step="0.1" value="${p.scale ?? 1}" data-nkey="scale"></div>
      `;
    } else if (node.type === 'trim_geo') {
      fieldsHtml += `
        ${animScalarField('animStartProp', 'start', '起点%', 1)}
        ${animScalarField('animEndProp', 'end', '终点%', 1)}
        <div class="node-param-line"><label>修剪模式</label>
          <select data-nkey="mode">
            <option value="individual" ${p.mode === 'individual' ? 'selected' : ''}>按总长逐笔顺序</option>
            <option value="simultaneous" ${p.mode === 'simultaneous' ? 'selected' : ''}>各轮廓同步推进</option>
          </select>
        </div>
      `;
    } else if (node.type === 'boolean_geo') {
      fieldsHtml += `
        <div class="node-param-line"><label>布尔模式</label>
          <select data-nkey="op">
            <option value="union" ${p.op === 'union' ? 'selected' : ''}>并集 (Union)</option>
            <option value="subtract" ${p.op === 'subtract' ? 'selected' : ''}>差集 (Subtract)</option>
            <option value="intersect" ${p.op === 'intersect' ? 'selected' : ''}>交集 (Intersect)</option>
          </select>
        </div>
      `;
    } else if (node.type === 'distribute_geo') {
      fieldsHtml += `
        <div class="node-param-line"><label>阵列数量</label><input type="number" min="1" max="32" value="${p.copies ?? 3}" data-nkey="copies"></div>
        <div class="node-param-line"><label>步进 X</label><input type="number" value="${p.stepX ?? 70}" data-nkey="stepX"></div>
        <div class="node-param-line"><label>步进 Y</label><input type="number" value="${p.stepY ?? 0}" data-nkey="stepY"></div>
        <div class="node-param-line"><label>步进旋转°</label><input type="number" value="${p.stepRot ?? 0}" data-nkey="stepRot"></div>
      `;
    } else if (node.type === 'transform_geo') {
      fieldsHtml += `
        <div class="node-param-line"><label>位移 X</label><input type="number" value="${p.tx ?? 0}" data-nkey="tx"></div>
        <div class="node-param-line"><label>位移 Y</label><input type="number" value="${p.ty ?? 0}" data-nkey="ty"></div>
        <div class="node-param-line"><label>位移 Z</label><input type="number" value="${p.tz ?? 0}" data-nkey="tz"></div>
        <div class="node-param-line"><label>缩放%</label><input type="number" value="${p.scale ?? 100}" data-nkey="scale"></div>
      `;
    } else if (node.type === 'extrude_3d') {
      fieldsHtml += `
        ${animScalarField('animDepthProp', 'depth', '挤出深度', 1)}
        ${animScalarField('animBevelProp', 'bevel', '倒角尺寸', 0.5)}
        <div class="node-param-line"><label>倒角分段</label><input type="number" min="0" max="4" value="${p.bevelSegments ?? 2}" data-nkey="bevelSegments"></div>
      `;
    } else if (node.type === 'field_source') {
      fieldsHtml += `
        <div class="node-param-line"><label>场类型</label>
          <select data-nkey="fieldType">
            <option value="impact" ${p.fieldType === 'impact' ? 'selected' : ''}>锻锤冲击凹陷场</option>
            <option value="radial" ${p.fieldType === 'radial' ? 'selected' : ''}>径向距离衰减场</option>
            <option value="noise" ${p.fieldType === 'noise' ? 'selected' : ''}>三维卷曲噪声场</option>
            <option value="vortex" ${p.fieldType === 'vortex' ? 'selected' : ''}>空间旋涡场</option>
          </select>
        </div>
        ${animScalarField('animStrengthProp', 'strength', '场强度', 1)}
        <div class="node-param-line"><label>作用半径</label><input type="number" value="${p.radius ?? 115}" data-nkey="radius"></div>
        <div class="node-param-line"><label>中心 X</label><input type="number" value="${p.cx ?? 0}" data-nkey="cx"></div>
        <div class="node-param-line"><label>中心 Y</label><input type="number" value="${p.cy ?? 0}" data-nkey="cy"></div>
        <div class="node-param-line"><label>中心 Z</label><input type="number" value="${p.cz ?? -26}" data-nkey="cz"></div>
      `;
    } else if (node.type === 'field_blend') {
      fieldsHtml += `
        <div class="node-param-line"><label>混合方式</label>
          <select data-nkey="blendMode">
            <option value="add" ${p.blendMode === 'add' ? 'selected' : ''}>叠加 (Add)</option>
            <option value="max" ${p.blendMode === 'max' ? 'selected' : ''}>最大值 (Max)</option>
            <option value="multiply" ${p.blendMode === 'multiply' ? 'selected' : ''}>相乘调制</option>
          </select>
        </div>
        <div class="node-param-line"><label>混合权重</label><input type="number" step="0.1" value="${p.mix ?? 1}" data-nkey="mix"></div>
      `;
    } else if (node.type === 'deform_geo') {
      fieldsHtml += `
        ${animScalarField('animBendProp', 'bend', '三维弯曲°', 1)}
        ${animScalarField('animTwistProp', 'twist', '三维扭转°', 1)}
      `;
    } else if (node.type === 'scene_consumer') {
      fieldsHtml += `
        <div class="node-param-line"><label>输出用途</label>
          <select data-nkey="role">
            <option value="render" ${p.role === 'render' ? 'selected' : ''}>三维显示实体</option>
            <option value="emitter" ${p.role === 'emitter' ? 'selected' : ''}>粒子几何发射源</option>
            <option value="collider" ${p.role === 'collider' ? 'selected' : ''}>粒子碰撞表面</option>
          </select>
        </div>
        <div class="node-param-line"><label>目标图层</label>
          <select data-nkey="targetLayerId">
            ${comp.layers.map((l) => `<option value="${l.id}" ${p.targetLayerId === l.id ? 'selected' : ''}>${l.name}</option>`).join('')}
          </select>
        </div>
      `;
    } else if (node.type === 'math_scalar') {
      fieldsHtml += `
        <div class="node-param-line"><label>运算</label>
          <select data-nkey="op">
            <option value="value" ${p.op === 'value' ? 'selected' : ''}>常量 A</option>
            <option value="time" ${p.op === 'time' ? 'selected' : ''}>time * A + B</option>
            <option value="add" ${p.op === 'add' ? 'selected' : ''}>A + B</option>
            <option value="mul" ${p.op === 'mul' ? 'selected' : ''}>A * B</option>
            <option value="sin" ${p.op === 'sin' ? 'selected' : ''}>sin(time*A+B)</option>
          </select>
        </div>
        <div class="node-param-line"><label>参数 A</label><input type="number" step="0.1" value="${p.a ?? 1}" data-nkey="a"></div>
        <div class="node-param-line"><label>参数 B</label><input type="number" step="0.1" value="${p.b ?? 0}" data-nkey="b"></div>
      `;
    } else if (node.type === 'group') {
      fieldsHtml += `
        <div class="empty-note">内部包含 ${node.subgraph?.nodes?.length || 0} 个子节点与 ${node.subgraph?.links?.length || 0} 条内部连线。可点击工具栏「解组」展开编辑。</div>
      `;
    }

    this.inspectorEl.innerHTML = `
      <div class="node-insp-hdr">${node.title}</div>
      <div class="node-insp-summary">${node.lastSummary || '就绪'}</div>
      <div class="node-params-wrap">${fieldsHtml}</div>
    `;

    // Bind scalar parameter edits
    this.inspectorEl.querySelectorAll('[data-nkey]').forEach((el) => {
      el.addEventListener('change', () => {
        const k = el.dataset.nkey;
        const isStr = el.dataset.ntype === 'str' || el.tagName === 'SELECT';
        const val = isStr ? el.value : (parseFloat(el.value) || 0);
        this.app.history.recordImmediate(project, () => {
          node.params[k] = val;
          // If editing text on text_glyph bound to lyr_char_src, also sync source layer text so everything stays unified!
          if (node.type === 'text_glyph' && k === 'text' && node.params.sourceLayerId) {
            const tl = comp.layers.find((l) => l.id === node.params.sourceLayerId);
            if (tl && tl.textData) tl.textData.text = val;
          }
        }, `修改节点参数 ${node.title}`);
        this.app.requestRender(true);
      });
    });

    // Bind animated node parameter stopwatch & value inputs
    this.inspectorEl.querySelectorAll('[data-nanim]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const propKey = btn.dataset.nanim;
        const rawKey = btn.dataset.raw;
        this.app.history.recordImmediate(project, () => {
          if (!node.params[propKey]) {
            node.params[propKey] = createAnimProp(node.params[rawKey] ?? 0);
          }
          togglePropAnimation(node.params[propKey], !node.params[propKey].animated, this.app.currentTime);
        }, `切换节点参数关键帧 ${node.title}`);
        this.app.requestRender(true);
      });
    });

    this.inspectorEl.querySelectorAll('[data-nprop]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const propKey = inp.dataset.nprop;
        const rawKey = inp.dataset.nraw;
        const v = parseFloat(inp.value) || 0;
        this.app.history.recordImmediate(project, () => {
          node.params[rawKey] = v;
          if (node.params[propKey]) {
            setPropValueAtTime(node.params[propKey], v, this.app.currentTime);
          }
        }, `设置节点参数值 ${node.title}`);
        this.app.requestRender(true);
      });
    });
  }
}
