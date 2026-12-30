/* =========================================================================
 * MiniFigma · engine — render pipeline, viewport, tools, pointer gestures
 * ========================================================================= */
let rafId = null;
let pendingFlags = { layers: false, props: false, hint: false };

function invalidate(flags) {
  if (flags) {
    if (flags.layers) pendingFlags.layers = true;
    if (flags.props) pendingFlags.props = true;
    if (flags.hint) pendingFlags.hint = true;
  } else { pendingFlags.layers = pendingFlags.props = pendingFlags.hint = true; }
  if (rafId) return;
  rafId = requestAnimationFrame(() => {
    rafId = null;
    const f = { ...pendingFlags };
    pendingFlags = { layers: false, props: false, hint: false };
    render(f);
  });
}
function render(flags) {
  if (!flags) flags = { layers: true, props: true, hint: true };
  reindex();
  renderWorld();
  renderOverlay();
  updateCameraDom();
  updateDotGrid();
  updateZoomLabel();
  if (flags.layers) renderLayers();
  if (flags.props) syncProps();
  if (flags.hint) updateHintBar();
  scheduleAutosave();
}
function refreshAll() { render({ layers: true, props: true, hint: true }); }

function updateCameraDom() {
  const w = $('#world');
  if (w) w.setAttribute('transform', Mat.matrixCss(cameraMatrix()));
}
function updateDotGrid() {
  const g = $('#dotgrid'); if (!g) return;
  let step = 24 * view.zoom;
  while (step < 15) step *= 2;
  while (step > 54) step /= 2;
  const ox = ((view.tx % step) + step) % step;
  const oy = ((view.ty % step) + step) % step;
  g.style.backgroundSize = `${step}px ${step}px`;
  g.style.backgroundPosition = `${ox}px ${oy}px`;
}
function updateZoomLabel() {
  const el = $('#zoom-label');
  if (el) el.textContent = Math.round(view.zoom * 100) + '%';
}
function stageSize() { const st = $('#stage'); return { w: st.clientWidth, h: st.clientHeight }; }

/* ---------------- viewport ---------------- */
function tickView() {
  const ease = 0.32;
  view.zoom += (view.tzoom - view.zoom) * ease;
  view.tx += (view.ttx - view.tx) * ease;
  view.ty += (view.tty - view.ty) * ease;
  const done = Math.abs(view.tzoom - view.zoom) < 0.0006 && Math.abs(view.ttx - view.tx) < 0.15 && Math.abs(view.tty - view.ty) < 0.15;
  if (done) { view.zoom = view.tzoom; view.tx = view.ttx; view.ty = view.tty; view.animating = false; }
  invalidate({ layers: false, props: false, hint: false });
  if (!done) requestAnimationFrame(tickView);
}
function startViewAnimation() {
  if (!view.animating) { view.animating = true; requestAnimationFrame(tickView); }
}
function setViewImmediate(z, tx, ty) {
  view.zoom = view.tzoom = clamp(z, 0.1, 8); view.tx = view.ttx = tx; view.ty = view.tty = ty; view.animating = false;
}
function zoomBy(factor, cx, cy) {
  const { w, h } = stageSize();
  const sx = cx === undefined ? w / 2 : cx, sy = cy === undefined ? h / 2 : cy;
  const nz = clamp(view.tzoom * factor, 0.1, 8);
  const r = nz / view.tzoom;
  view.ttx = sx - (sx - view.ttx) * r;
  view.tty = sy - (sy - view.tty) * r;
  view.tzoom = nz;
  startViewAnimation();
}
function onWheel(e) {
  e.preventDefault();
  const st = stagePoint(e);
  let dy = e.deltaY;
  if (e.deltaMode === 1) dy *= 18; else if (e.deltaMode === 2) dy *= 400;
  const factor = Math.exp(-clamp(dy, -160, 160) * 0.0021);
  const oldZ = view.tzoom;
  const newZ = clamp(oldZ * factor, 0.1, 8);
  const r = newZ / oldZ;
  view.ttx = st.x - (st.x - view.ttx) * r;
  view.tty = st.y - (st.y - view.tty) * r;
  view.tzoom = newZ;
  startViewAnimation();
}
function fitAll(immediate) {
  reindex();
  const { w, h } = stageSize();
  const nodes = doc.nodes.filter(n => n.visible);
  let z = 1, tx = w / 2, ty = h / 2;
  if (nodes.length) {
    const b = bboxUnion(nodes.map(n => worldAABB(n)));
    const padX = 86, padTop = 82, padBot = 86;
    z = clamp(Math.min((w - padX * 2) / Math.max(1, b.w), (h - padTop - padBot) / Math.max(1, b.h)), 0.1, 8);
    z = Math.min(z, 1.5);
    tx = (w - b.w * z) / 2 - b.x1 * z;
    ty = (h - b.h * z) / 2 - b.y1 * z - 2;
  }
  view.tzoom = z; view.ttx = tx; view.tty = ty;
  if (immediate) { view.zoom = z; view.tx = tx; view.ty = ty; view.animating = false; }
  else startViewAnimation();
}
function resetZoom100() {
  const { w, h } = stageSize();
  const r = 1 / view.tzoom;
  view.ttx = w / 2 - (w / 2 - view.ttx) * r;
  view.tty = h / 2 - (h / 2 - view.tty) * r;
  view.tzoom = 1;
  startViewAnimation();
}

/* ---------------- tools & hints ---------------- */
function setTool(tool) {
  if (ui.drawing && ui.drawing.tool === 'pen' && tool !== 'pen') finishPen(false);
  if (ui.drawing && ui.drawing.tool !== 'pen') ui.drawing = null;
  if (ui.tool === tool) { $$('.tool-btn').forEach(b => b.classList.toggle('active', b.dataset.tool === tool)); return; }
  if (ui.editing && tool !== 'select') ui.editing = null;
  if (tool !== 'select' && ui.textEdit) closeTextEditor();
  ui.tool = tool;
  ui.hoverId = null;
  $$('.tool-btn').forEach(b => b.classList.toggle('active', b.dataset.tool === tool));
  const stage = $('#stage');
  stage.style.cursor = tool === 'select' ? 'default' : tool === 'text' ? 'text' : 'crosshair';
  updateHintBar();
  invalidate({ layers: false, props: false, hint: true });
}
function updateHintBar() {
  const el = $('#hintbar'); if (!el) return;
  let html = '';
  if (ui.textEdit) {
    html = `<span class="hint-dot"></span><b>文本编辑</b><span class="hint-sep"></span><span>直接输入内容 · <kbd>Enter</kbd> 换行 · <kbd>Esc</kbd> 完成编辑</span>`;
  } else if (ui.editing) {
    html = `<span class="hint-dot"></span><b>节点编辑</b><span class="hint-sep"></span><span>拖动锚点 / 控制柄调整曲率 · 按住 <kbd>Alt</kbd> 独立单侧手柄 · <kbd>Del</kbd> 删除锚点 · <kbd>Esc</kbd> 退出</span>`;
  } else if (ui.tool === 'pen' && ui.drawing && ui.drawing.tool === 'pen') {
    html = `<span class="hint-dot"></span><b>钢笔绘制中</b><span class="hint-sep"></span><span>点击落点 · 按住拖拽拉出对称手柄 · 点击起点闭合 · <kbd>Enter</kbd> / <kbd>Esc</kbd> 结束</span>`;
  } else {
    const map = {
      select: `<b>选择</b><span class="hint-sep"></span><span>拖拽移动 · 框选多选 · 8 点缩放 (<kbd>Shift</kbd> 等比) · 外侧旋转 · 双击路径编辑节点</span>`,
      frame: `<b>画板</b><span class="hint-sep"></span><span>拖拽创建白底画板 · 可自由移动 · 独立背景色与溢出裁剪</span>`,
      rect: `<b>矩形</b><span class="hint-sep"></span><span>拖拽绘制 · 按住 <kbd>Shift</kbd> 画正方形 · 单击创建默认尺寸</span>`,
      ellipse: `<b>椭圆</b><span class="hint-sep"></span><span>拖拽绘制 · 按住 <kbd>Shift</kbd> 画正圆</span>`,
      star: `<b>多边形 / 星形</b><span class="hint-sep"></span><span>拖拽绘制 · 右侧面板可调角数与内径比例</span>`,
      line: `<b>直线</b><span class="hint-sep"></span><span>拖拽绘制 · 按住 <kbd>Shift</kbd> 锁定 45° 方向</span>`,
      pen: `<b>钢笔</b><span class="hint-sep"></span><span>点击连续落点生成折线 · 按住拖拽拉出对称贝塞尔手柄 · 点击起点闭合</span>`,
      text: `<b>文本</b><span class="hint-sep"></span><span>点击画布输入文字，按 <kbd>Esc</kbd> 完成</span>`
    };
    html = `<span class="hint-dot"></span>` + (map[ui.tool] || map.select);
  }
  el.innerHTML = html;
}

/* ---------------- hover & hit helpers ---------------- */
function topFrameAt(p) {
  for (let i = doc.nodes.length - 1; i >= 0; i--) {
    const f = doc.nodes[i];
    if (f.type === 'frame' && f.visible && p.x >= f.x && p.x <= f.x + f.w && p.y >= f.y && p.y <= f.y + f.h) return f;
  }
  return null;
}
function resolveClickTarget(rawId) {
  const raw = getEntry(rawId); if (!raw) return null;
  let topGroup = null, cur = raw;
  while (cur && cur.parent) { if (cur.parent.type === 'group') topGroup = cur.parent; cur = getEntry(cur.parent.id); }
  if (topGroup) {
    if (ui.selection.length === 1 && ui.selection[0] === topGroup.id) return childOnPath(topGroup.id, rawId) || raw.node;
    return topGroup;
  }
  return raw.node;
}
function hitFrameLabel(sx, sy) {
  for (let i = doc.nodes.length - 1; i >= 0; i--) {
    const f = doc.nodes[i];
    if (f.type !== 'frame' || !f.visible) continue;
    const p = worldToScreen(f.x, f.y);
    measureCtx.font = '600 12px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
    const tw = measureCtx.measureText(f.name).width;
    if (sy >= p.y - 22 && sy <= p.y - 4 && sx >= p.x - 4 && sx <= p.x + tw + 8) return f;
  }
  return null;
}
function updateHover(e) {
  if (ui.tool !== 'select' || ui.interaction || ui.editing || ui.spaceDown || ui.textEdit) {
    if (ui.hoverId) { ui.hoverId = null; }
    return;
  }
  const el = document.elementFromPoint(e.clientX, e.clientY);
  const g = el && el.closest ? el.closest('[data-id]') : null;
  let id = null;
  if (g) {
    const n = getNode(g.dataset.id);
    if (n && n.visible && !n.locked) { const t = resolveClickTarget(n.id); if (t) id = t.id; }
  }
  if (ui.hoverId !== id) { ui.hoverId = id; invalidate({ layers: false, props: false, hint: false }); }
}
function updateSelectCursor(st) {
  const stage = $('#stage');
  if (ui.spaceDown) { stage.style.cursor = 'grab'; return; }
  if (ui.editing) {
    const h = hitEditHandle(st.x, st.y);
    stage.style.cursor = h ? (h.type === 'knob' ? 'crosshair' : 'move') : 'default';
    return;
  }
  const h = hitHandle(st.x, st.y);
  if (h) { stage.style.cursor = HANDLE_CURSORS[h] || 'default'; return; }
  stage.style.cursor = 'default';
}

/* ---------------- snapping ---------------- */
function isDescendantOfAny(id, set) {
  let cur = getEntry(id);
  while (cur && cur.parent) { if (set.has(cur.parent.id)) return true; cur = getEntry(cur.parent.id); }
  return false;
}
function collectSnapBoxes(excludeIds) {
  const ex = new Set(excludeIds);
  const boxes = [];
  walkNodes(n => {
    if (!n.visible || ex.has(n.id)) return;
    if (isDescendantOfAny(n.id, ex)) return;
    if (ex.size && [...ex].some(id => isAncestor(n.id, id))) return;
    const b = worldAABB(n);
    if (b.w < 0.01 && b.h < 0.01) return;
    boxes.push({ id: n.id, node: n, box: b });
  });
  return boxes;
}
function buildAlignGuide(axis, at, mBox, tBox, targetId) {
  const eps = 0.75;
  if (axis === 'x') {
    const top = Math.min(mBox.y1, tBox.y1), bot = Math.max(mBox.y2, tBox.y2);
    let gap = null, gapFrom, gapTo;
    if (mBox.y2 <= tBox.y1 + eps) { gap = Math.max(0, tBox.y1 - mBox.y2); gapFrom = mBox.y2; gapTo = tBox.y1; }
    else if (mBox.y1 >= tBox.y2 - eps) { gap = Math.max(0, mBox.y1 - tBox.y2); gapFrom = tBox.y2; gapTo = mBox.y1; }
    const label = (gap !== null && gap > 0.5) ? `${Math.round(gap)}px` : null;
    return { axis: 'x', at, from: top - 12 / view.zoom, to: bot + 12 / view.zoom, gap, gapFrom, gapTo, label, targetId };
  }
  const left = Math.min(mBox.x1, tBox.x1), right = Math.max(mBox.x2, tBox.x2);
  let gap = null, gapFrom, gapTo;
  if (mBox.x2 <= tBox.x1 + eps) { gap = Math.max(0, tBox.x1 - mBox.x2); gapFrom = mBox.x2; gapTo = tBox.x1; }
  else if (mBox.x1 >= tBox.x2 - eps) { gap = Math.max(0, mBox.x1 - tBox.x2); gapFrom = tBox.x2; gapTo = mBox.x1; }
  const label = (gap !== null && gap > 0.5) ? `${Math.round(gap)}px` : null;
  return { axis: 'y', at, from: left - 12 / view.zoom, to: right + 12 / view.zoom, gap, gapFrom, gapTo, label, targetId };
}
function computeMoveSnap(movingNodes, rawDx, rawDy, origBox) {
  const thr = 6 / view.zoom;
  const ex = new Set(movingNodes.map(n => n.id));
  const targets = collectSnapBoxes(ex);
  const m = { x1: origBox.x1 + rawDx, y1: origBox.y1 + rawDy, x2: origBox.x2 + rawDx, y2: origBox.y2 + rawDy };
  m.cx = (m.x1 + m.x2) / 2; m.cy = (m.y1 + m.y2) / 2;
  const mLinesX = [m.x1, m.cx, m.x2], mLinesY = [m.y1, m.cy, m.y2];
  let bestX = null, bestY = null;
  for (const t of targets) {
    const b = t.box;
    const tx = [b.x1, b.cx, b.x2], ty = [b.y1, b.cy, b.y2];
    for (const val of mLinesX) for (const tv of tx) {
      const diff = tv - val;
      if (Math.abs(diff) <= thr && (!bestX || Math.abs(diff) < Math.abs(bestX.diff) - 1e-6)) bestX = { diff, at: tv, target: t };
    }
    for (const val of mLinesY) for (const tv of ty) {
      const diff = tv - val;
      if (Math.abs(diff) <= thr && (!bestY || Math.abs(diff) < Math.abs(bestY.diff) - 1e-6)) bestY = { diff, at: tv, target: t };
    }
  }
  const dx = rawDx + (bestX ? bestX.diff : 0), dy = rawDy + (bestY ? bestY.diff : 0);
  const sb = { x1: origBox.x1 + dx, y1: origBox.y1 + dy, x2: origBox.x2 + dx, y2: origBox.y2 + dy };
  sb.cx = (sb.x1 + sb.x2) / 2; sb.cy = (sb.y1 + sb.y2) / 2;
  const guides = [];
  if (bestX) guides.push(buildAlignGuide('x', bestX.at, sb, bestX.target.box, bestX.target.id));
  if (bestY) guides.push(buildAlignGuide('y', bestY.at, sb, bestY.target.box, bestY.target.id));
  return { dx, dy, guides, snappedX: !!bestX, snappedY: !!bestY };
}
function snapResizeEdges(node, handle, box) {
  const thr = 6 / view.zoom;
  const targets = collectSnapBoxes([node.id]);
  const hasE = handle.includes('e'), hasW = handle.includes('w'), hasS = handle.includes('s'), hasN = handle.includes('n');
  let bestX = null, bestY = null;
  for (const t of targets) {
    const b = t.box;
    const linesX = [b.x1, b.cx, b.x2], linesY = [b.y1, b.cy, b.y2];
    if (hasE) for (const v of linesX) { const diff = v - box.x2; if (Math.abs(diff) <= thr && (!bestX || Math.abs(diff) < Math.abs(bestX.diff) - 1e-6)) bestX = { diff, at: v, target: t }; }
    if (hasW) for (const v of linesX) { const diff = v - box.x1; if (Math.abs(diff) <= thr && (!bestX || Math.abs(diff) < Math.abs(bestX.diff) - 1e-6)) bestX = { diff, at: v, target: t }; }
    if (hasS) for (const v of linesY) { const diff = v - box.y2; if (Math.abs(diff) <= thr && (!bestY || Math.abs(diff) < Math.abs(bestY.diff) - 1e-6)) bestY = { diff, at: v, target: t }; }
    if (hasN) for (const v of linesY) { const diff = v - box.y1; if (Math.abs(diff) <= thr && (!bestY || Math.abs(diff) < Math.abs(bestY.diff) - 1e-6)) bestY = { diff, at: v, target: t }; }
  }
  return { dx: bestX ? bestX.diff : 0, dy: bestY ? bestY.diff : 0, bestX, bestY };
}

/* ---------------- pointer down dispatcher ---------------- */
function onStagePointerDown(e) {
  if (e.button === 2) return;
  e.preventDefault();
  const st = stagePoint(e); const sw = screenToWorld(st.x, st.y);
  ui.cursorScreen = st; ui.cursorWorld = sw;
  const ae = document.activeElement;
  if (ae && ae !== $('#text-editor') && (ae.tagName === 'INPUT' || ae.tagName === 'SELECT' || ae.tagName === 'TEXTAREA')) ae.blur();
  if (e.button === 1 || ui.spaceDown) { startPan(st); return; }
  ui.pendingDbl = null;
  if (ui.tool === 'select' && e.button === 0 && !ui.editing) {
    const last = ui.lastDown;
    const now = performance.now();
    if (last && now - last.t < 420 && Math.hypot(st.x - last.x, st.y - last.y) < 6) {
      ui.lastDown = null;
      ui.pendingDbl = { x: st.x, y: st.y };
    } else {
      ui.lastDown = { t: now, x: st.x, y: st.y };
    }
  }
  if (ui.tool === 'select') handleSelectDown(e, st, sw);
  else if (ui.tool === 'pen') handlePenDown(e, st, sw);
  else if (ui.tool === 'text') handleTextToolDown(e, st, sw);
  else handleCreateDown(e, st, sw);
}
function startPan(st) {
  view.animating = false;
  view.tzoom = view.zoom; view.ttx = view.tx; view.tty = view.ty;
  ui.interaction = { kind: 'pan', startSX: st.x, startSY: st.y, startTx: view.tx, startTy: view.ty };
  $('#stage').style.cursor = 'grabbing';
}

function handleSelectDown(e, st, sw) {
  if (ui.textEdit) closeTextEditor();
  if (ui.editing) {
    const hit = hitEditHandle(st.x, st.y);
    if (hit) { startNodeEditDrag(hit, e); return; }
    ui.editing = null;
    updateHintBar();
  }
  const h = hitHandle(st.x, st.y);
  if (h) { startTransformHandle(h, e, st, sw); return; }
  const labelFrame = hitFrameLabel(st.x, st.y);
  const el = document.elementFromPoint(e.clientX, e.clientY);
  const g = el && el.closest ? el.closest('[data-id]') : null;
  let target = null;
  let drillChild = null;
  if (labelFrame) target = labelFrame;
  else if (g) {
    const rawId = g.dataset.id;
    const rawNode = getNode(rawId);
    let cur = getEntry(rawId), topGroup = null;
    while (cur && cur.parent) { if (cur.parent.type === 'group') topGroup = cur.parent; cur = getEntry(cur.parent.id); }
    if (topGroup && rawNode && rawId !== topGroup.id && ui.selection.includes(topGroup.id)) {
      target = topGroup;
      drillChild = childOnPath(topGroup.id, rawId) || rawNode;
    } else target = resolveClickTarget(rawId);
  }
  if (!target) {
    ui.interaction = { kind: 'marquee', startSX: st.x, startSY: st.y, startWorld: sw, scopeParentId: topFrameAt(sw)?.id || null, additive: !!e.shiftKey, baseSelection: e.shiftKey ? [...ui.selection] : [], started: false };
    if (!e.shiftKey) { ui.selection = []; ui.hoverId = null; }
    invalidate({ layers: true, props: true, hint: false });
    return;
  }
  if (target.locked) { showToast('图层已锁定，先在图层面板解锁'); return; }
  if (e.shiftKey) {
    if (ui.selection.includes(target.id)) ui.selection = ui.selection.filter(id => id !== target.id);
    else ui.selection = [...ui.selection, target.id];
    ui.editing = null;
    invalidate({ layers: true, props: true, hint: false });
    return;
  }
  let collapseId = drillChild ? drillChild.id : null;
  if (!ui.selection.includes(target.id)) ui.selection = [target.id];
  else if (ui.selection.length > 1) collapseId = target.id;
  startMove(st, sw, collapseId);
}
function startMove(st, sw, collapseId) {
  reindex();
  const selNodes = getSelNodes().filter(n => n.visible && !n.locked);
  const tops = selNodes.filter(n => !selNodes.some(o => o !== n && isAncestor(o.id, n.id)));
  if (!tops.length) { invalidate({ layers: true, props: true, hint: false }); return; }
  const origBox = bboxUnion(tops.map(n => worldAABB(n)));
  ui.interaction = {
    kind: 'move', startSX: st.x, startSY: st.y, startWorld: sw, origBox, started: false, collapseId,
    nodes: tops.map(n => ({ id: n.id, x: n.x, y: n.y }))
  };
  invalidate({ layers: true, props: true, hint: false });
}

/* ---------------- transform handles ---------------- */
function fixedCorner(handle, w, h) {
  switch (handle) {
    case 'se': return { x: 0, y: 0 };
    case 'e': return { x: 0, y: h / 2 };
    case 's': return { x: w / 2, y: 0 };
    case 'nw': return { x: w, y: h };
    case 'w': return { x: w, y: h / 2 };
    case 'n': return { x: w / 2, y: h };
    case 'ne': return { x: 0, y: h };
    case 'sw': return { x: w, y: 0 };
  }
  return { x: 0, y: 0 };
}
function fixedCornerNew(handle, w, h) { return fixedCorner(handle, w, h); }

function startTransformHandle(handleId, e, st, sw) {
  const f = getSelectionFrame(); if (!f) return;
  if (handleId === 'rot') { startRotate(f, sw); return; }
  if (f.single) {
    const n = f.single;
    if (n.locked) { showToast('图层已锁定，先在图层面板解锁'); return; }
    const wm = worldMatrixOf(n.id);
    const parent = getParent(n.id);
    const pm = parent ? worldMatrixOf(parent.id) : Mat.id();
    ui.interaction = {
      kind: 'resize', single: true, handle: handleId, nodeId: n.id, started: false,
      start: {
        x: n.x, y: n.y, w: n.w, h: n.h, rotation: n.rotation || 0, fontSize: n.fontSize,
        points: n.points ? deepClone(n.points) : null, children: n.children ? deepClone(n.children) : null
      },
      wm, pm, guides: []
    };
  } else {
    const orig = f.nodes.filter(n => n.visible && !n.locked).map(n => ({
      id: n.id, x: n.x, y: n.y, w: n.w, h: n.h, rotation: n.rotation || 0, fontSize: n.fontSize,
      points: n.points ? deepClone(n.points) : null, children: n.children ? deepClone(n.children) : null, wb: worldAABB(n)
    }));
    if (!orig.length) return;
    ui.interaction = { kind: 'resize', single: false, handle: handleId, started: false, startBox: { ...f.box }, orig };
  }
}
function startRotate(f, sw) {
  const single = f.single;
  if (single && single.locked) { showToast('图层已锁定，先在图层面板解锁'); return; }
  if (!single && f.nodes.every(n => n.locked)) { showToast('图层已锁定，无法旋转'); return; }
  const center = single
    ? Mat.apply(worldMatrixOf(single.id), single.w / 2, single.h / 2)
    : { x: f.box.cx, y: f.box.cy };
  const startAngle = Math.atan2(sw.y - center.y, sw.x - center.x);
  const nodes = single ? [single] : f.nodes;
  ui.interaction = {
    kind: 'rotate', single: !!single, center, startAngle, started: false, guides: [],
    orig: nodes.map(n => {
      const m = worldMatrixOf(n.id);
      const c = Mat.apply(m, n.w / 2, n.h / 2);
      return { id: n.id, x: n.x, y: n.y, rotation: n.rotation || 0, cx: c.x, cy: c.y };
    })
  };
}
function applyGroupScaleFromClones(target, origChildren, sx, sy) {
  const scaleOne = (orig, tgt) => {
    tgt.x = round(orig.x * sx, 3); tgt.y = round(orig.y * sy, 3);
    tgt.w = round(Math.max(1, orig.w * sx), 3); tgt.h = round(Math.max(1, orig.h * sy), 3);
    if (orig.type === 'path' && orig.points) {
      tgt.points = orig.points.map(p => ({ x: p.x * sx, y: p.y * sy, ix: p.ix * sx, iy: p.iy * sy, ox: p.ox * sx, oy: p.oy * sy, mirrored: p.mirrored }));
    }
    if (orig.type === 'text') { tgt.fontSize = clamp(round((orig.fontSize || 24) * Math.min(sx, sy), 2), 4, 900); syncTextSize(tgt); }
    if (orig.children && tgt.children) orig.children.forEach((oc, i) => { if (tgt.children[i]) scaleOne(oc, tgt.children[i]); });
  };
  (origChildren || []).forEach((oc, i) => { if (target.children && target.children[i]) scaleOne(oc, target.children[i]); });
}

/* ---------------- pointer move dispatcher ---------------- */
function onWindowPointerMove(e) {
  if (!ui.lastPointer && ui.tool !== 'select' && ui.tool !== 'pen') { /* still track cursor */ }
  const st = stagePoint(e); const sw = screenToWorld(st.x, st.y);
  ui.cursorScreen = st; ui.cursorWorld = sw;
  const ia = ui.interaction;
  if (!ia) {
    if (ui.tool === 'select') { updateHover(e); updateSelectCursor(st); }
    else if (ui.tool === 'pen') { updatePenHover(st); $('#stage').style.cursor = ui.drawing && ui.drawing.hoverClose ? 'pointer' : 'crosshair'; }
    return;
  }
  switch (ia.kind) {
    case 'pan': {
      const pst = stagePoint(e);
      view.tx = view.ttx = ia.startTx + (pst.x - ia.startSX);
      view.ty = view.tty = ia.startTy + (pst.y - ia.startSY);
      invalidate({ layers: false, props: false, hint: false });
      break;
    }
    case 'move': {
      if (!ia.started) {
        if (Math.hypot(st.x - ia.startSX, st.y - ia.startSY) < 2.5) return;
        ia.started = true; ui.pendingDbl = null; armHistory();
      }
      const rawDx = sw.x - ia.startWorld.x, rawDy = sw.y - ia.startWorld.y;
      const movingNodes = ia.nodes.map(m => getNode(m.id)).filter(Boolean);
      const snap = computeMoveSnap(movingNodes, rawDx, rawDy, ia.origBox);
      ui.guides = snap.guides;
      ia.nodes.forEach(m => {
        const n = getNode(m.id); if (!n) return;
        const pd = worldDeltaToParent(n, snap.dx, snap.dy);
        n.x = round(m.x + pd.x, 3); n.y = round(m.y + pd.y, 3);
      });
      ia.dx = snap.dx; ia.dy = snap.dy;
      invalidate({ layers: false, props: true, hint: false });
      break;
    }
    case 'resize': {
      if (ia.single) resizeSingleMove(ia, e, sw);
      else resizeMultiMove(ia, e, sw);
      break;
    }
    case 'rotate': rotateMove(ia, e, sw); break;
    case 'marquee': marqueeMove(ia, st, sw); break;
    case 'create': createMove(ia, e, sw); break;
    case 'pen-handle': {
      const a = ia.anchor;
      if (a) {
        const dx = sw.x - a.x, dy = sw.y - a.y;
        if (Math.hypot(dx, dy) > 2.5 / view.zoom) { a.ox = dx; a.oy = dy; a.ix = -dx; a.iy = -dy; a.mirrored = true; }
        invalidate({ layers: false, props: false, hint: false });
      }
      break;
    }
    case 'node-anchor': {
      const n = getNode(ia.nodeId); if (!n) break;
      const p = n.points[ia.index];
      const local = Mat.apply(Mat.inv(worldMatrixOf(n.id)), sw.x, sw.y);
      const dx = local.x - ia.startLocal.x, dy = local.y - ia.startLocal.y;
      if (!ia.moved && Math.hypot(dx, dy) * view.zoom < 0.5) break;
      ia.moved = true;
      p.x = round(ia.orig.x + dx, 3); p.y = round(ia.orig.y + dy, 3);
      invalidate({ layers: false, props: false, hint: false });
      break;
    }
    case 'node-knob': {
      const n = getNode(ia.nodeId); if (!n) break;
      const p = n.points[ia.index];
      const local = Mat.apply(Mat.inv(worldMatrixOf(n.id)), sw.x, sw.y);
      const hx = local.x - p.x, hy = local.y - p.y;
      ia.moved = true;
      if (ia.side === 'out') {
        p.ox = round(hx, 3); p.oy = round(hy, 3);
        if (e.altKey) p.mirrored = false;
        else { p.mirrored = true; p.ix = -p.ox; p.iy = -p.oy; }
      } else {
        p.ix = round(hx, 3); p.iy = round(hy, 3);
        if (e.altKey) p.mirrored = false;
        else { p.mirrored = true; p.ox = -p.ix; p.oy = -p.iy; }
      }
      invalidate({ layers: false, props: false, hint: false });
      break;
    }
  }
}
function worldFromEvent(e) { const r = $('#stage').getBoundingClientRect(); return { sx: e.clientX - r.left, sy: e.clientY - r.top }; }

function resizeSingleMove(ia, e, sw) {
  if (!ia.started) { ia.started = true; armHistory(); }
  const n = getNode(ia.nodeId); if (!n) return;
  const s = ia.start, handle = ia.handle;
  const P = Mat.apply(Mat.inv(ia.pm), sw.x, sw.y);
  const F = fixedCorner(handle, s.w, s.h);
  const S = Mat.apply(Mat.local({ x: s.x, y: s.y, w: s.w, h: s.h, rotation: s.rotation }), F.x, F.y);
  const u = Mat.rotVec(s.rotation, P.x - S.x, P.y - S.y);
  const hasE = handle.includes('e'), hasW = handle.includes('w'), hasS = handle.includes('s'), hasN = handle.includes('n');
  let nw = s.w, nh = s.h;
  if (hasE) nw = u.x; if (hasW) nw = -u.x;
  if (hasS) nh = u.y; if (hasN) nh = -u.y;
  const corner = (hasE || hasW) && (hasS || hasN);
  if (n.type === 'text') {
    const k = clamp(Math.max(Math.abs(nw) / s.w, Math.abs(nh) / s.h), 0.04, 30);
    n.fontSize = clamp(round(s.fontSize * k, 2), 4, 900);
    syncTextSize(n);
    nw = n.w; nh = n.h;
  } else {
    if (e.shiftKey && corner) {
      const kw = nw / s.w, kh = nh / s.h;
      let k = Math.abs(kw) >= Math.abs(kh) ? kw : kh;
      if (!isFinite(k) || k === 0) k = 1;
      k = Math.max(0.01, Math.abs(k));
      nw = s.w * k; nh = s.h * k;
    }
    nw = clamp(nw, 1, 20000); nh = clamp(nh, 1, 20000);
  }
  const Fp = fixedCornerNew(handle, nw, nh);
  const c = Math.cos(deg2rad(s.rotation)), sn = Math.sin(deg2rad(s.rotation));
  let x2, y2;
  const det = 2 - 2 * c;
  if (Math.abs(det) < 1e-6) {
    x2 = S.x - Fp.x; y2 = S.y - Fp.y;
  } else {
    const bx = S.x - (c * Fp.x - sn * Fp.y), by = S.y - (sn * Fp.x + c * Fp.y);
    const cx2 = ((1 - c) * bx - sn * by) / det, cy2 = (sn * bx + (1 - c) * by) / det;
    x2 = cx2 - nw / 2; y2 = cy2 - nh / 2;
  }
  // world-axis-aligned resize snapping
  const wmRot = ((rad2deg(Math.atan2(ia.wm[1], ia.wm[0])) % 360) + 360) % 360;
  const unrotated = wmRot < 0.01 || wmRot > 359.99;
  ia.guides = [];
  if (unrotated && !(e.shiftKey && corner)) {
    const pmTx = ia.pm[4], pmTy = ia.pm[5];
    const box = { x1: x2 + pmTx, y1: y2 + pmTy, x2: x2 + pmTx + nw, y2: y2 + pmTy + nh };
    const snap = snapResizeEdges(n, handle, box);
    if (snap.dx) {
      if (hasE) { nw += snap.dx; box.x2 += snap.dx; }
      else if (hasW) { nw -= snap.dx; x2 += snap.dx; box.x1 += snap.dx; }
    }
    if (snap.dy) {
      if (hasS) { nh += snap.dy; box.y2 += snap.dy; }
      else if (hasN) { nh -= snap.dy; y2 += snap.dy; box.y1 += snap.dy; }
    }
    nw = Math.max(1, nw); nh = Math.max(1, nh);
    if (snap.bestX) ia.guides.push(buildAlignGuide('x', snap.bestX.at, box, snap.bestX.target.box, snap.bestX.target.id));
    if (snap.bestY) ia.guides.push(buildAlignGuide('y', snap.bestY.at, box, snap.bestY.target.box, snap.bestY.target.id));
  }
  ui.guides = ia.guides;
  n.w = round(nw, 2); n.h = round(nh, 2); n.x = round(x2, 2); n.y = round(y2, 2);
  if (n.type === 'path' && s.points) {
    const sx = nw / s.w, sy = nh / s.h;
    n.points = s.points.map(p => ({ x: round(p.x * sx, 3), y: round(p.y * sy, 3), ix: round(p.ix * sx, 3), iy: round(p.iy * sy, 3), ox: round(p.ox * sx, 3), oy: round(p.oy * sy, 3), mirrored: p.mirrored }));
  } else if (n.type === 'group' && s.children) {
    applyGroupScaleFromClones(n, s.children, nw / s.w, nh / s.h);
  }
  const wb = worldAABB(n);
  const sa = worldToScreen(wb.x1, wb.y1), sb2 = worldToScreen(wb.x2, wb.y2);
  ui.dimBadge = { x: (sa.x + sb2.x) / 2, y: sb2.y + 26, text: `${Math.round(n.w)} × ${Math.round(n.h)}` };
  invalidate({ layers: false, props: true, hint: false });
}
function resizeMultiMove(ia, e, sw) {
  if (!ia.started) { ia.started = true; armHistory(); }
  const sb = ia.startBox, h = ia.handle;
  const hasE = h.includes('e'), hasW = h.includes('w'), hasS = h.includes('s'), hasN = h.includes('n');
  let x1 = sb.x1, y1 = sb.y1, x2 = sb.x2, y2 = sb.y2;
  if (hasE) x2 = sw.x; if (hasW) x1 = sw.x;
  if (hasS) y2 = sw.y; if (hasN) y1 = sw.y;
  if (e.shiftKey && (hasE || hasW) && (hasS || hasN)) {
    const aspect = sb.w / Math.max(1e-6, sb.h);
    let w = Math.abs(x2 - x1), hh = Math.abs(y2 - y1);
    if (w / Math.max(1e-6, hh) > aspect) hh = w / aspect; else w = hh * aspect;
    if (hasW) x1 = x2 - w; else x2 = x1 + w;
    if (hasN) y1 = y2 - hh; else y2 = y1 + hh;
  }
  const nw = Math.max(2, Math.abs(x2 - x1)), nh = Math.max(2, Math.abs(y2 - y1));
  const nx1 = Math.min(x1, x2), ny1 = Math.min(y1, y2);
  const sx = nw / Math.max(1e-6, sb.w), sy = nh / Math.max(1e-6, sb.h);
  ia.orig.forEach(o => {
    const n = getNode(o.id); if (!n) return;
    const tx1 = nx1 + (o.wb.x1 - sb.x1) * sx, ty1 = ny1 + (o.wb.y1 - sb.y1) * sy;
    const pd = worldDeltaToParent(n, tx1 - o.wb.x1, ty1 - o.wb.y1);
    n.x = round(o.x + pd.x, 3); n.y = round(o.y + pd.y, 3);
    n.w = round(Math.max(1, o.w * sx), 2); n.h = round(Math.max(1, o.h * sy), 2);
    if (n.type === 'path' && o.points) {
      n.points = o.points.map(p => ({ x: p.x * sx, y: p.y * sy, ix: p.ix * sx, iy: p.iy * sy, ox: p.ox * sx, oy: p.oy * sy, mirrored: p.mirrored }));
    } else if (n.type === 'group' && o.children) {
      applyGroupScaleFromClones(n, o.children, sx, sy);
    } else if (n.type === 'text') {
      n.fontSize = clamp(round((o.fontSize || 24) * sy, 2), 4, 900); syncTextSize(n);
    }
  });
  const sa = worldToScreen(nx1, ny1), sb2 = worldToScreen(nx1 + nw, ny1 + nh);
  ui.dimBadge = { x: (sa.x + sb2.x) / 2, y: sb2.y + 26, text: `${Math.round(nw)} × ${Math.round(nh)}` };
  invalidate({ layers: false, props: true, hint: false });
}
function rotateMove(ia, e, sw) {
  if (!ia.started) { ia.started = true; armHistory(); }
  const now = Math.atan2(sw.y - ia.center.y, sw.x - ia.center.x);
  let delta = rad2deg(now - ia.startAngle);
  if (ia.single) {
    const o = ia.orig[0], n = getNode(o.id); if (!n) return;
    let nr = o.rotation + delta;
    if (e.shiftKey) nr = Math.round(nr / 15) * 15;
    n.rotation = round(nr, 2);
    const wb = worldAABB(n);
    const sa = worldToScreen(wb.x1, wb.y1), sb = worldToScreen(wb.x2, wb.y2);
    ui.dimBadge = { x: (sa.x + sb.x) / 2, y: sb.y + 26, text: `${Math.round(((n.rotation % 360) + 360) % 360)}°` };
  } else {
    if (e.shiftKey) delta = Math.round(delta / 15) * 15;
    const cos = Math.cos(deg2rad(delta)), sin = Math.sin(deg2rad(delta));
    ia.orig.forEach(o => {
      const n = getNode(o.id); if (!n) return;
      const vx = o.cx - ia.center.x, vy = o.cy - ia.center.y;
      const ncx = ia.center.x + vx * cos - vy * sin, ncy = ia.center.y + vx * sin + vy * cos;
      const pd = worldDeltaToParent(n, ncx - o.cx, ncy - o.cy);
      n.x = round(o.x + pd.x, 3); n.y = round(o.y + pd.y, 3); n.rotation = round(o.rotation + delta, 2);
    });
    const box = selectionAABB(ia.orig.map(o => getNode(o.id)).filter(Boolean));
    const sa = worldToScreen(box.x1, box.y1), sb = worldToScreen(box.x2, box.y2);
    ui.dimBadge = { x: (sa.x + sb.x) / 2, y: sb.y + 26, text: `${Math.round(delta)}°` };
  }
  invalidate({ layers: false, props: true, hint: false });
}
function marqueeMove(ia, st, sw) {
  if (!ia.started) {
    if (Math.hypot(st.x - ia.startSX, st.y - ia.startSY) < 3) return;
    ia.started = true;
  }
  const m = { x1: Math.min(ia.startWorld.x, sw.x), y1: Math.min(ia.startWorld.y, sw.y), x2: Math.max(ia.startWorld.x, sw.x), y2: Math.max(ia.startWorld.y, sw.y) };
  ui.marquee = { ...m };
  const scope = ia.scopeParentId ? getNode(ia.scopeParentId) : null;
  const candidates = scope ? (scope.children || []) : doc.nodes;
  const hits = [];
  candidates.forEach(n => {
    if (!n.visible || n.locked) return;
    const b = worldAABB(n);
    if (b.x1 <= m.x2 && b.x2 >= m.x1 && b.y1 <= m.y2 && b.y2 >= m.y1) hits.push(n.id);
  });
  ui.selection = ia.additive ? [...new Set([...ia.baseSelection, ...hits])] : hits;
  ui.hoverId = null;
  invalidate({ layers: true, props: true, hint: false });
}
function createMove(ia, e, sw) {
  const dr = ui.drawing; if (!dr) return;
  let x2 = sw.x, y2 = sw.y;
  if (e.shiftKey) {
    if (dr.tool === 'line') {
      const dx = x2 - dr.x1, dy = y2 - dr.y1;
      const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
      const len = Math.hypot(dx, dy);
      x2 = dr.x1 + Math.cos(ang) * len; y2 = dr.y1 + Math.sin(ang) * len;
    } else {
      const dx = x2 - dr.x1, dy = y2 - dr.y1, s = Math.max(Math.abs(dx), Math.abs(dy));
      x2 = dr.x1 + (dx < 0 ? -1 : 1) * s; y2 = dr.y1 + (dy < 0 ? -1 : 1) * s;
    }
  }
  dr.x2 = x2; dr.y2 = y2;
  dr.box = { x: Math.min(dr.x1, x2), y: Math.min(dr.y1, y2), w: Math.abs(x2 - dr.x1), h: Math.abs(y2 - dr.y1) };
  invalidate({ layers: false, props: false, hint: false });
}

/* ---------------- pointer up dispatcher ---------------- */
function onWindowPointerUp(e) {
  const ia = ui.interaction; if (!ia) return;
  const st = stagePoint(e); const sw = screenToWorld(st.x, st.y);
  switch (ia.kind) {
    case 'pan': {
      ui.interaction = null;
      $('#stage').style.cursor = ui.spaceDown ? 'grab' : (ui.tool === 'select' ? 'default' : ui.tool === 'text' ? 'text' : 'crosshair');
      break;
    }
    case 'move': {
      ui.interaction = null; ui.guides = [];
      const pd = ui.pendingDbl; ui.pendingDbl = null;
      if (ia.started) {
        reparentAfterMove(ia.nodes.map(m => m.id));
        commitArmedHistory();
        reindex(); refreshAll();
      } else if (pd) {
        onStageDoubleClick(e);
      } else if (ia.collapseId) {
        ui.selection = [ia.collapseId];
        refreshAll();
      } else invalidate({ layers: true, props: true, hint: false });
      break;
    }
    case 'resize': {
      ui.interaction = null; ui.guides = []; ui.dimBadge = null;
      if (ia.started) { commitArmedHistory(); reindex(); refreshAll(); }
      else invalidate({ layers: false, props: true, hint: false });
      break;
    }
    case 'rotate': {
      ui.interaction = null; ui.guides = []; ui.dimBadge = null;
      if (ia.started) { commitArmedHistory(); reindex(); refreshAll(); }
      else invalidate({ layers: false, props: true, hint: false });
      break;
    }
    case 'marquee': {
      ui.interaction = null; ui.marquee = null;
      if (!ia.started && !ia.additive) ui.selection = [];
      invalidate({ layers: true, props: true, hint: false });
      break;
    }
    case 'create': {
      ui.interaction = null;
      finishCreate();
      break;
    }
    case 'pen-handle': {
      ui.interaction = null;
      invalidate({ layers: false, props: false, hint: false });
      break;
    }
    case 'node-anchor':
    case 'node-knob': {
      ui.interaction = null;
      if (ia.moved) {
        const n = getNode(ia.nodeId);
        commitArmedHistory();
        if (n) normalizePath(n);
        reindex(); refreshAll();
      } else invalidate({ layers: false, props: false, hint: false });
      break;
    }
  }
}
function reparentAfterMove(ids) {
  reindex();
  const moving = ids.map(id => getNode(id)).filter(Boolean);
  const frames = doc.nodes.filter(n => n.type === 'frame' && n.visible);
  const tops = moving.filter(n => n.type !== 'frame' && !moving.some(m => m !== n && isAncestor(m.id, n.id)));
  for (const n of tops) {
    reindex();
    const p = getParent(n.id);
    if (p && p.type !== 'frame') continue;
    const b = worldAABB(n), cx = b.cx, cy = b.cy;
    if (p) {
      const pb = worldAABB(p);
      if (cx >= pb.x1 && cx <= pb.x2 && cy >= pb.y1 && cy <= pb.y2) continue;
      const target = [...frames].reverse().find(f => { if (f.id === p.id) return false; const fb = worldAABB(f); return cx >= fb.x1 && cx <= fb.x2 && cy >= fb.y1 && cy <= fb.y2; });
      if (target) moveNodeInTree(n.id, target.id, target.children.length);
      else moveNodeInTree(n.id, null, doc.nodes.length);
    } else {
      const target = [...frames].reverse().find(f => { const fb = worldAABB(f); return cx >= fb.x1 && cx <= fb.x2 && cy >= fb.y1 && cy <= fb.y2; });
      if (target) moveNodeInTree(n.id, target.id, target.children.length);
    }
  }
  reindex();
}

/* ---------------- creation tools ---------------- */
function handleCreateDown(e, st, sw) {
  const tool = ui.tool;
  const frame = tool === 'frame' ? null : topFrameAt(sw);
  ui.drawing = { tool, startWorld: sw, parentFrameId: frame ? frame.id : null, x1: sw.x, y1: sw.y, x2: sw.x, y2: sw.y, box: { x: sw.x, y: sw.y, w: 0, h: 0 } };
  ui.interaction = { kind: 'create', tool, startSX: st.x, startSY: st.y };
  invalidate({ layers: false, props: false, hint: false });
}
function finishCreate() {
  const dr = ui.drawing; if (!dr) return;
  ui.drawing = null;
  const tool = dr.tool;
  const frame = dr.parentFrameId ? getNode(dr.parentFrameId) : null;
  const ox = frame ? frame.x : 0, oy = frame ? frame.y : 0;
  const w = Math.abs(dr.x2 - dr.x1), h = Math.abs(dr.y2 - dr.y1);
  if (tool === 'line') {
    if (Math.hypot(w, h) < 4) { invalidate({ layers: false, props: false, hint: false }); return; }
    pushHistory();
    const node = makeLine(dr.x1 - ox, dr.y1 - oy, dr.x2 - ox, dr.y2 - oy, { stroke: { color: frame ? '#1f2430' : '#f5f6fa', width: 3, style: 'solid' } });
    insertIntoTree(node, dr.parentFrameId, undefined);
    ui.selection = [node.id];
    setTool('select'); reindex(); refreshAll();
    return;
  }
  const isClick = w < 4 && h < 4;
  const defaults = { frame: [480, 320], rect: [160, 110], ellipse: [120, 120], star: [130, 130] };
  let W = isClick ? (defaults[tool] || [120, 120])[0] : w;
  let H = isClick ? (defaults[tool] || [120, 120])[1] : h;
  const bx = isClick ? dr.x1 : Math.min(dr.x1, dr.x2);
  const by = isClick ? dr.y1 : Math.min(dr.y1, dr.y2);
  const lx = round(bx - ox, 2), ly = round(by - oy, 2);
  pushHistory();
  let node;
  if (tool === 'frame') node = makeFrame(round(bx, 2), round(by, 2), round(W, 2), round(H, 2));
  else if (tool === 'rect') node = makeRect(lx, ly, round(W, 2), round(H, 2));
  else if (tool === 'ellipse') node = makeEllipse(lx, ly, round(W, 2), round(H, 2));
  else if (tool === 'star') node = makeStar(lx, ly, round(W, 2), round(H, 2));
  if (!node) { invalidate({ layers: false, props: false, hint: false }); return; }
  insertIntoTree(node, tool === 'frame' ? null : dr.parentFrameId, undefined);
  ui.selection = [node.id];
  setTool('select');
  reindex(); refreshAll();
  showToast(tool === 'frame' ? `已创建画板「${node.name}」` : `已创建${node.name}`);
}

/* ---------------- pen tool ---------------- */
function handlePenDown(e, st, sw) {
  if (ui.textEdit) closeTextEditor();
  let dr = ui.drawing;
  if (!dr || dr.tool !== 'pen') {
    const frame = topFrameAt(sw);
    dr = ui.drawing = { tool: 'pen', anchors: [], parentFrameId: frame ? frame.id : null, previewColor: frame ? '#1f2430' : '#f5f6fa', hoverClose: false };
  }
  if (dr.anchors.length >= 2) {
    const f = worldToScreen(dr.anchors[0].x, dr.anchors[0].y);
    if (Math.hypot(st.x - f.x, st.y - f.y) <= 10) { finishPen(true); return; }
  }
  const a = { x: sw.x, y: sw.y, ix: 0, iy: 0, ox: 0, oy: 0, mirrored: true };
  dr.anchors.push(a);
  dr.hoverClose = false;
  ui.interaction = { kind: 'pen-handle', anchor: a };
  updateHintBar();
  invalidate({ layers: false, props: false, hint: true });
}
function updatePenHover(st) {
  const dr = ui.drawing; if (!dr || dr.tool !== 'pen') return;
  let hc = false;
  if (dr.anchors.length >= 2 && !ui.interaction) {
    const f = worldToScreen(dr.anchors[0].x, dr.anchors[0].y);
    hc = Math.hypot(st.x - f.x, st.y - f.y) <= 10;
  }
  dr.hoverClose = hc;
  invalidate({ layers: false, props: false, hint: false });
}
function finishPen(closed) {
  const dr = ui.drawing;
  if (!dr || dr.tool !== 'pen') return;
  ui.interaction = null;
  const anchors = dr.anchors || [];
  ui.drawing = null;
  if (anchors.length < 2) { if (ui.tool === 'pen') setTool('select'); updateHintBar(); invalidate({ layers: false, props: false, hint: true }); return; }
  const frame = dr.parentFrameId ? getNode(dr.parentFrameId) : null;
  const ox = frame ? frame.x : 0, oy = frame ? frame.y : 0;
  const localAnchors = anchors.map(a => ({ x: a.x - ox, y: a.y - oy, ix: a.ix, iy: a.iy, ox: a.ox, oy: a.oy, mirrored: a.mirrored }));
  const strokeColor = frame ? '#1f2430' : '#f5f6fa';
  pushHistory();
  const node = makePathNode(localAnchors, !!closed, {
    closed: !!closed,
    fill: closed ? solid('#4f7cff') : null,
    stroke: { color: strokeColor, width: 2.5, style: 'solid' }
  });
  node.x = round(node.x + ox, 2); node.y = round(node.y + oy, 2);
  insertIntoTree(node, dr.parentFrameId, undefined);
  ui.editing = null;
  ui.selection = [node.id];
  setTool('select');
  reindex(); refreshAll();
  showToast(closed ? '已创建闭合贝塞尔路径' : '已创建开放贝塞尔路径 · 双击可编辑节点');
}

/* ---------------- text tool & inline editor ---------------- */
function handleTextToolDown(e, st, sw) {
  if (ui.textEdit) closeTextEditor();
  const frame = topFrameAt(sw);
  const ox = frame ? frame.x : 0, oy = frame ? frame.y : 0;
  pushHistory();
  const node = makeText('', round(sw.x - ox - 1, 2), round(sw.y - oy - 2, 2), {
    name: uniqueName('文字'), fill: solid(frame ? '#16181d' : '#f5f6fa'), fontSize: 28, fontWeight: 600
  });
  insertIntoTree(node, frame ? frame.id : null, undefined);
  ui.selection = [node.id];
  setTool('select');
  reindex();
  beginTextEditor(node.id, true);
  refreshAll();
}
function beginTextEditor(nodeId, isNew) {
  const node = getNode(nodeId); if (!node || node.type !== 'text') return;
  const ta = $('#text-editor');
  if (!isNew) armHistory();
  ui.editing = null;
  ui.textEdit = { nodeId, isNew, originalText: node.text };
  ta.value = node.text;
  ta.style.display = 'block';
  positionTextEditor();
  ta.focus();
  ta.select();
  updateHintBar();
  invalidate({ layers: false, props: false, hint: true });
}
function positionTextEditor() {
  const te = ui.textEdit; if (!te) return;
  const n = getNode(te.nodeId), ta = $('#text-editor');
  if (!n) return;
  const cm = Mat.mul(cameraMatrix(), worldMatrixOf(n.id));
  const pts = [[0, 0], [n.w, 0], [0, n.h], [n.w, n.h]].map(([x, y]) => Mat.apply(cm, x, y));
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const w = Math.max(...xs) - minX, h = Math.max(...ys) - minY;
  const rot = rad2deg(Math.atan2(cm[1], cm[0]));
  ta.style.left = `${round(minX, 2)}px`;
  ta.style.top = `${round(minY, 2)}px`;
  ta.style.width = `${Math.max(w, Math.max(24, n.fontSize * view.zoom * 0.5))}px`;
  ta.style.height = `${Math.max(h, n.fontSize * view.zoom * 1.2)}px`;
  ta.style.transform = Math.abs(rot) > 0.01 ? `rotate(${round(rot, 2)}deg)` : 'none';
  ta.style.fontSize = `${round(n.fontSize * view.zoom, 2)}px`;
  ta.style.lineHeight = String(n.lineHeight || 1.2);
  ta.style.fontFamily = (FONTS[n.fontFamily] || FONTS.sans).css;
  ta.style.fontWeight = String(n.fontWeight || 400);
  ta.style.textAlign = n.align || 'left';
  ta.style.letterSpacing = `${round((n.letterSpacing || 0) * view.zoom, 2)}px`;
  ta.style.color = n.fill && n.fill.type === 'solid' ? n.fill.color : '#ffffff';
}
function onTextEditorInput() {
  const te = ui.textEdit; if (!te) return;
  const n = getNode(te.nodeId); if (!n) return;
  const ta = $('#text-editor');
  n.text = ta.value;
  syncTextSize(n);
  positionTextEditor();
  invalidate({ layers: false, props: false, hint: false });
}
function closeTextEditor(skipCommit) {
  const te = ui.textEdit; if (!te) return;
  const ta = $('#text-editor');
  const n = getNode(te.nodeId);
  const val = ta.value;
  const wasNew = te.isNew, origText = te.originalText;
  ui.textEdit = null;
  ta.style.display = 'none'; ta.value = '';
  if (n) {
    if (skipCommit) {
      if (wasNew) {
        const e = getEntry(n.id); if (e) { e.siblings.splice(e.index, 1); }
        ui.selection = [];
        if (history.undo.length) { history.undo.pop(); updateHistoryButtons(); }
      } else { n.text = origText; syncTextSize(n); cancelArmedHistory(); }
    } else if (wasNew && !val.trim()) {
      const e = getEntry(n.id); if (e) e.siblings.splice(e.index, 1);
      ui.selection = [];
      if (history.undo.length) { history.undo.pop(); updateHistoryButtons(); }
    } else {
      n.text = val; syncTextSize(n);
      if (wasNew) { /* snapshot already pushed before insert */ }
      else if (val !== origText) commitArmedHistory();
      else cancelArmedHistory();
    }
  }
  reindex();
  updateHintBar();
  invalidate({});
}
function onTextEditorKeyDown(e) {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeTextEditor(); }
  else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); closeTextEditor(); }
}

/* ---------------- node editing (path anchors & handles) ---------------- */
function hitEditHandle(sx, sy) {
  const ed = ui.editing; if (!ed) return null;
  const n = getNode(ed.nodeId); if (!n || n.type !== 'path' || n.locked) return null;
  const cm = Mat.mul(cameraMatrix(), worldMatrixOf(n.id));
  let best = null, bd = Infinity;
  n.points.forEach((p, i) => {
    const a = Mat.apply(cm, p.x, p.y);
    const d = Math.hypot(sx - a.x, sy - a.y);
    if (d <= 9 && d < bd) { bd = d; best = { type: 'anchor', index: i }; }
  });
  if (best) return best;
  n.points.forEach((p, i) => {
    const a = Mat.apply(cm, p.x, p.y);
    [['in', p.ix, p.iy], ['out', p.ox, p.oy]].forEach(([side, dx, dy]) => {
      if (Math.hypot(dx, dy) < 0.01) return;
      const h = { x: a.x + cm[0] * dx + cm[2] * dy, y: a.y + cm[1] * dx + cm[3] * dy };
      const d = Math.hypot(sx - h.x, sy - h.y);
      if (d <= 8.5 && d < bd) { bd = d; best = { type: 'knob', index: i, side }; }
    });
  });
  return best;
}
function enterNodeEdit(nodeId) {
  const n = getNode(nodeId); if (!n || n.type !== 'path') return;
  if (n.locked) { showToast('图层已锁定，先在图层面板解锁'); return; }
  ui.selection = [nodeId];
  ui.editing = { nodeId, anchorIndex: -1 };
  ui.hoverId = null;
  refreshAll();
}
function startNodeEditDrag(hit, e) {
  const n = getNode(ui.editing.nodeId); if (!n) return;
  const inv = Mat.inv(worldMatrixOf(n.id));
  const local = Mat.apply(inv, ui.cursorWorld.x, ui.cursorWorld.y);
  const p = n.points[hit.index];
  ui.editing.anchorIndex = hit.index;
  if (hit.type === 'anchor') {
    armHistory();
    ui.interaction = { kind: 'node-anchor', nodeId: n.id, index: hit.index, startLocal: local, orig: { x: p.x, y: p.y }, moved: false };
  } else {
    armHistory();
    ui.interaction = { kind: 'node-knob', nodeId: n.id, index: hit.index, side: hit.side, moved: false };
  }
  invalidate({ layers: false, props: false, hint: false });
}
function deleteEditingAnchor() {
  const ed = ui.editing; if (!ed || ed.anchorIndex < 0) return false;
  const n = getNode(ed.nodeId); if (!n || n.type !== 'path' || n.locked) return false;
  const idx = ed.anchorIndex;
  pushHistory();
  if (n.points.length <= 2) {
    removeFromTree(n.id);
    ui.editing = null; ui.selection = [];
    refreshAll();
    showToast('路径锚点不足，已删除路径');
    return true;
  }
  n.points.splice(idx, 1);
  if (n.closed && n.points.length < 3) n.closed = false;
  normalizePath(n);
  ed.anchorIndex = Math.min(idx, n.points.length - 1);
  refreshAll();
  return true;
}