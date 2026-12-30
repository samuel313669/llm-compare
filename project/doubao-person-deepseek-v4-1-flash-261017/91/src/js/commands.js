/* =========================================================================
 * MiniFigma · commands — selection ops, clipboard, group, align, layer moves
 * ========================================================================= */
function selectedTopNodes() {
  const nodes = getSelNodes();
  return nodes.filter(n => !nodes.some(o => o !== n && isAncestor(o.id, n.id)));
}
function childOnPath(ancestorId, descendantId) {
  let cur = getEntry(descendantId);
  while (cur && cur.parent) { if (cur.parent.id === ancestorId) return cur.node; cur = getEntry(cur.parent.id); }
  return null;
}
function pruneSelection() {
  reindex();
  ui.selection = ui.selection.filter(id => index.has(id));
  if (ui.editing && !index.has(ui.editing.nodeId)) ui.editing = null;
}

function selectAllTop() {
  reindex();
  ui.selection = doc.nodes.filter(n => n.visible && !n.locked).map(n => n.id);
  ui.editing = null;
  refreshAll();
}

function deleteSelection() {
  reindex();
  const tops = selectedTopNodes();
  if (!tops.length) return;
  const dels = tops.filter(n => !n.locked);
  if (!dels.length) { showToast('图层已锁定，无法删除'); return; }
  pushHistory();
  dels.forEach(n => removeFromTree(n.id));
  ui.selection = [];
  ui.hoverId = null; ui.editing = null; ui.drawing = null;
  reindex();
  refreshAll();
  showToast(dels.length > 1 ? `已删除 ${dels.length} 个图层` : '已删除图层');
}

function copySelection() {
  reindex();
  const tops = selectedTopNodes();
  if (!tops.length) return false;
  ui.clipboard = tops.map(n => ({ parentId: getParent(n.id)?.id || null, data: deepClone(n) }));
  ui.pasteCount = 0;
  showToast(`已复制 ${tops.length} 个图层`);
  return true;
}
function cutSelection() {
  if (!copySelection()) return;
  reindex();
  const dels = selectedTopNodes().filter(n => !n.locked);
  if (!dels.length) return;
  pushHistory();
  dels.forEach(n => removeFromTree(n.id));
  ui.selection = [];
  reindex();
  refreshAll();
  showToast(`已剪切 ${dels.length} 个图层`);
}
function pasteClipboard() {
  if (!ui.clipboard || !ui.clipboard.length) return;
  reindex();
  pushHistory();
  ui.pasteCount++;
  const offset = 20 * ui.pasteCount;
  const pasted = [];
  ui.clipboard.forEach(item => {
    const orig = item.data;
    const c = cloneWithNewIds(orig);
    let parent = null;
    if (item.parentId) { const p = getNode(item.parentId); if (p && (p.type === 'frame' || p.type === 'group')) parent = p; }
    c.x = round(c.x + offset, 2); c.y = round(c.y + offset, 2);
    const list = parent ? parent.children : doc.nodes;
    list.push(c);
    pasted.push(c.id);
  });
  ui.selection = pasted;
  ui.editing = null;
  reindex();
  refreshAll();
  showToast(`已粘贴 ${pasted.length} 个图层`);
}
function duplicateSelection() {
  reindex();
  const tops = selectedTopNodes();
  if (!tops.length) return;
  pushHistory();
  const newIds = [];
  tops.forEach(n => {
    const e = getEntry(n.id); if (!e) return;
    const c = cloneWithNewIds(n);
    c.x = round(c.x + 20, 2); c.y = round(c.y + 20, 2);
    e.siblings.splice(e.index + 1, 0, c);
    reindex();
    newIds.push(c.id);
  });
  ui.selection = newIds;
  refreshAll();
  showToast(`已创建 ${newIds.length} 个副本`);
}

function groupSelection() {
  reindex();
  const tops = selectedTopNodes().filter(n => !n.locked);
  if (!tops.length) { showToast('请选择要编组的图层'); return; }
  if (tops.some(n => n.type === 'frame')) { showToast('画板本身不能编组'); return; }
  pushHistory();
  const order = []; walkNodes(n => order.push(n));
  const ordIdx = new Map(order.map((n, i) => [n.id, i]));
  const sorted = [...tops].sort((a, b) => ordIdx.get(a.id) - ordIdx.get(b.id));
  const wb = bboxUnion(sorted.map(n => worldAABB(n)));
  const parents = new Set(sorted.map(n => getParent(n.id)?.id || null));
  let parentId = parents.size === 1 ? [...parents][0] : null;
  let parentNode = parentId ? getNode(parentId) : null;
  if (parentNode && parentNode.rotation) { parentId = getParent(parentNode.id)?.id || null; parentNode = parentId ? getNode(parentId) : null; }
  const parentWM = parentNode ? worldMatrixOf(parentNode.id) : Mat.id();
  const px = parentWM[4], py = parentWM[5];
  const gLocal = { x: wb.x1 - px, y: wb.y1 - py, w: Math.max(1, wb.w), h: Math.max(1, wb.h) };
  const items = sorted.map(n => ({ node: n, W: worldMatrixOf(n.id), entry: getEntry(n.id) }));
  const sameParentTopIndex = parents.size === 1 ? Math.max(...items.map(it => it.entry.index)) : -1;
  // detach all
  for (const it of items) { reindex(); const e = getEntry(it.node.id); if (e) e.siblings.splice(e.index, 1); }
  const gwx = px + gLocal.x, gwy = py + gLocal.y;
  const children = items.map(it => {
    const L = Mat.mul([1, 0, 0, 1, -gwx, -gwy], it.W);
    const pose = Mat.toPose(L, it.node.w, it.node.h);
    it.node.x = round(pose.x, 2); it.node.y = round(pose.y, 2); it.node.rotation = round(pose.rotation, 2);
    return it.node;
  });
  const grp = makeGroup(children, { x: round(gLocal.x, 2), y: round(gLocal.y, 2), w: round(gLocal.w, 2), h: round(gLocal.h, 2) });
  reindex();
  const list = parentNode && Array.isArray(parentNode.children) ? parentNode.children : doc.nodes;
  let insertAt = list.length;
  if (parents.size === 1 && sameParentTopIndex >= 0) insertAt = clamp(sameParentTopIndex - (items.length - 1), 0, list.length);
  list.splice(insertAt, 0, grp);
  reindex();
  ui.selection = [grp.id];
  ui.editing = null;
  refreshAll();
  showToast('已编组 · Ctrl+G');
}

function ungroupSelection() {
  reindex();
  const groups = selectedTopNodes().filter(n => n.type === 'group' && !n.locked);
  if (!groups.length) { showToast('请选择要解组的编组'); return; }
  pushHistory();
  const newSel = [];
  for (const g of groups) {
    const e = getEntry(g.id); if (!e) continue;
    const parent = e.parent, list = e.siblings, idx = e.index;
    const parentWM = parent ? worldMatrixOf(parent.id) : Mat.id();
    const gWorld = worldMatrixOf(g.id);
    const kids = [...(g.children || [])];
    const newKids = kids.map(k => {
      const wk = Mat.mul(gWorld, Mat.local(k));
      const L = Mat.mul(Mat.inv(parentWM), wk);
      const pose = Mat.toPose(L, k.w, k.h);
      k.x = round(pose.x, 2); k.y = round(pose.y, 2); k.rotation = round(pose.rotation, 2);
      k.opacity = round((k.opacity ?? 1) * (g.opacity ?? 1), 3);
      return k;
    });
    list.splice(idx, 1, ...newKids);
    newKids.forEach(k => newSel.push(k.id));
    reindex();
  }
  ui.selection = newSel.filter(id => index.has(id));
  refreshAll();
  showToast('已解组 · Ctrl+Shift+G');
}

function alignSelection(mode) {
  reindex();
  const nodes = selectedTopNodes().filter(n => !n.locked);
  if (!nodes.length) return;
  if (nodes.length === 1) {
    const n = nodes[0], p = getParent(n.id);
    if (mode === 'dist-h' || mode === 'dist-v') { showToast('等距分布至少需要 3 个图层'); return; }
    if (!p || p.type !== 'frame') { showToast('单个图层需位于画板内，才能相对画板对齐'); return; }
    pushHistory();
    const b = worldAABB(n), fb = worldAABB(p);
    let dx = 0, dy = 0;
    if (mode === 'left') dx = fb.x1 - b.x1;
    else if (mode === 'hcenter') dx = fb.cx - b.cx;
    else if (mode === 'right') dx = fb.x2 - b.x2;
    else if (mode === 'top') dy = fb.y1 - b.y1;
    else if (mode === 'vcenter') dy = fb.cy - b.cy;
    else if (mode === 'bottom') dy = fb.y2 - b.y2;
    if (dx || dy) moveNodeByWorld(n, dx, dy);
    refreshAll();
    showToast('已相对画板对齐');
    return;
  }
  if ((mode === 'dist-h' || mode === 'dist-v') && nodes.length < 3) { showToast('等距分布至少需要 3 个图层'); return; }
  pushHistory();
  const boxes = nodes.map(n => ({ n, b: worldAABB(n) }));
  const target = bboxUnion(boxes.map(x => x.b));
  if (mode === 'dist-h' || mode === 'dist-v') {
    const horiz = mode === 'dist-h';
    const sorted = [...boxes].sort((a, b) => horiz ? a.b.cx - b.b.cx : a.b.cy - b.b.cy);
    const totalW = sorted.reduce((s, x) => s + (horiz ? x.b.w : x.b.h), 0);
    const minEdge = Math.min(...sorted.map(x => horiz ? x.b.x1 : x.b.y1));
    const maxEdge = Math.max(...sorted.map(x => horiz ? x.b.x2 : x.b.y2));
    const gap = (maxEdge - minEdge - totalW) / (sorted.length - 1);
    let cursor = minEdge;
    sorted.forEach(x => {
      if (horiz) { moveNodeByWorld(x.n, cursor - x.b.x1, 0); cursor += x.b.w + gap; }
      else { moveNodeByWorld(x.n, 0, cursor - x.b.y1); cursor += x.b.h + gap; }
    });
  } else {
    boxes.forEach(({ n, b }) => {
      let dx = 0, dy = 0;
      if (mode === 'left') dx = target.x1 - b.x1;
      else if (mode === 'hcenter') dx = target.cx - b.cx;
      else if (mode === 'right') dx = target.x2 - b.x2;
      else if (mode === 'top') dy = target.y1 - b.y1;
      else if (mode === 'vcenter') dy = target.cy - b.cy;
      else if (mode === 'bottom') dy = target.y2 - b.y2;
      if (dx || dy) moveNodeByWorld(n, dx, dy);
    });
  }
  refreshAll();
}

function nudgeSelection(dx, dy) {
  reindex();
  const nodes = selectedTopNodes().filter(n => !n.locked);
  if (!nodes.length) return;
  pushHistory();
  nodes.forEach(n => moveNodeByWorld(n, dx, dy));
  invalidate({ layers: false, hint: false });
}

/**
 * Move a layer in the tree by dropping it relative to another row.
 * pos: 'before' (above target → higher z) | 'after' (below target → lower z) | 'inside' (into container)
 * targetId === null → append to root bottom.
 */
function moveLayerInTree(dragId, targetId, pos) {
  reindex();
  const drag = getNode(dragId), de = getEntry(dragId);
  if (!drag || !de) return false;
  if (targetId === dragId) return false;
  const before = snapshot();
  let newParentId = null, anchorId = null, relation = 'after';
  if (!targetId) { newParentId = null; anchorId = null; }
  else if (pos === 'inside') {
    const te = getEntry(targetId);
    if (!te || (te.node.type !== 'frame' && te.node.type !== 'group')) return false;
    newParentId = targetId; anchorId = null;
  } else {
    const te = getEntry(targetId);
    if (!te) return false;
    newParentId = te.parent ? te.parent.id : null;
    anchorId = targetId; relation = pos;
  }
  if (newParentId && (newParentId === dragId || isAncestor(dragId, newParentId))) return false;
  // compute pose relative to new parent before detaching
  const W = worldMatrixOf(dragId);
  const newPWM = newParentId ? worldMatrixOf(newParentId) : Mat.id();
  const L = Mat.mul(Mat.inv(newPWM), W);
  const pose = Mat.toPose(L, drag.w, drag.h);
  // detach
  de.siblings.splice(de.index, 1);
  reindex();
  drag.x = round(pose.x, 2); drag.y = round(pose.y, 2); drag.rotation = round(pose.rotation, 2);
  const parent = newParentId ? getNode(newParentId) : null;
  const list = parent && Array.isArray(parent.children) ? parent.children : doc.nodes;
  let idx = list.length;
  if (anchorId) {
    const te = getEntry(anchorId);
    if (te && te.siblings === list) idx = relation === 'after' ? te.index : te.index + 1;
  }
  list.splice(clamp(idx, 0, list.length), 0, drag);
  reindex();
  history.undo.push(before);
  if (history.undo.length > history.limit) history.undo.shift();
  history.redo.length = 0;
  updateHistoryButtons();
  return true;
}

/* ---------------- autosave (local only) ---------------- */
const AUTOSAVE_KEY = 'minifigma.doc.v1';
let autosaveTimer = null;
function scheduleAutosave() {
  if (autosaveTimer) clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    autosaveTimer = null;
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(doc));
      const el = $('#doc-status'); if (el) el.textContent = '已自动保存';
    } catch (e) { /* storage unavailable — ignore */ }
  }, 600);
}
function loadInitialDoc() {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.nodes) && parsed.nodes.length) {
        doc = parsed; reindex();
        const names = new Set();
        walkNodes(n => { if (n.id) names.add(n.id); });
        if (names.size) return true;
      }
    }
  } catch (e) { /* fall through to demo */ }
  return false;
}