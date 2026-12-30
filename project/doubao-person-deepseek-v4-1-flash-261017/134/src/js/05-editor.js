/* ============================================================
   05 · Canvas editor: selection, drag, smart guides, resize,
        inline text editing, align/distribute, layer order, keys
   ============================================================ */
'use strict';

const HANDLE_MIN_W = 32;
const HANDLE_MIN_H = 24;

/* ---------------- Selection overlay ---------------- */
function renderOverlay() {
  const selLayer = el('selectionLayer');
  if (!selLayer) return;
  selLayer.innerHTML = '';
  const items = selectedElements();
  const multi = items.length > 1;
  items.forEach(function (item) {
    const box = document.createElement('div');
    box.className = 'sel-box' + (multi ? ' multi' : '');
    box.dataset.selId = item.id;
    box.style.left = item.x + 'px';
    box.style.top = item.y + 'px';
    box.style.width = item.w + 'px';
    box.style.height = item.h + 'px';
    selLayer.appendChild(box);
    if (!multi && S.editingId !== item.id) {
      ['nw', 'ne', 'sw', 'se'].forEach(function (dir) {
        const h = document.createElement('div');
        h.className = 'sel-handle';
        h.dataset.handle = dir;
        h.dataset.id = item.id;
        h.style.left = (dir === 'nw' || dir === 'sw' ? item.x : item.x + item.w) + 'px';
        h.style.top = (dir === 'nw' || dir === 'ne' ? item.y : item.y + item.h) + 'px';
        selLayer.appendChild(h);
      });
    }
  });
  syncToolbarState();
}

function showGuides(guides) {
  const layer = el('guidesLayer');
  if (!layer) return;
  layer.innerHTML = (guides || []).map(function (g) {
    if (g.axis === 'v') return '<div class="guide-v" style="left:' + U.round(g.pos, 1) + 'px"></div>';
    return '<div class="guide-h" style="top:' + U.round(g.pos, 1) + 'px"></div>';
  }).join('');
}
function clearGuides() {
  const layer = el('guidesLayer');
  if (layer) layer.innerHTML = '';
}
function showSizeBadge(text, item) {
  const badge = el('sizeBadge');
  if (!badge) return;
  badge.textContent = text;
  let left = U.clamp(item.x + item.w / 2 - 46, 6, STAGE_W - 130);
  let top = item.y + item.h + 10;
  if (top > STAGE_H - 30) top = item.y - 30;
  if (top < 4) top = 4;
  badge.style.left = left + 'px';
  badge.style.top = top + 'px';
  badge.classList.remove('hidden');
}
function hideSizeBadge() {
  const badge = el('sizeBadge');
  if (badge) badge.classList.add('hidden');
}

/* ---------------- Coordinate mapping ---------------- */
function canvasPoint(ev) {
  const frame = el('canvasFrame');
  const r = frame.getBoundingClientRect();
  return { x: (ev.clientX - r.left) / S.scale, y: (ev.clientY - r.top) / S.scale };
}

/* ---------------- Snap engine ---------------- */
function computeSnap(proposedX, proposedY, w, h, others) {
  const guides = [];
  let x = proposedX, y = proposedY;
  if (S.snapOn) {
    const xTargets = [0, STAGE_W / 2, STAGE_W];
    const yTargets = [0, STAGE_H / 2, STAGE_H];
    others.forEach(function (o) {
      xTargets.push(o.x, o.x + o.w / 2, o.x + o.w);
      yTargets.push(o.y, o.y + o.h / 2, o.y + o.h);
    });
    const xPts = [x, x + w / 2, x + w];
    const yPts = [y, y + h / 2, y + h];
    let bx = null, by = null;
    xPts.forEach(function (p) {
      xTargets.forEach(function (t) {
        const d = t - p;
        if (Math.abs(d) <= SNAP_THRESHOLD && (bx === null || Math.abs(d) < Math.abs(bx.d))) bx = { d: d, pos: t };
      });
    });
    yPts.forEach(function (p) {
      yTargets.forEach(function (t) {
        const d = t - p;
        if (Math.abs(d) <= SNAP_THRESHOLD && (by === null || Math.abs(d) < Math.abs(by.d))) by = { d: d, pos: t };
      });
    });
    if (bx) { x += bx.d; guides.push({ axis: 'v', pos: bx.pos }); }
    if (by) { y += by.d; guides.push({ axis: 'h', pos: by.pos }); }
    if (!bx) x = Math.round(x / GRID_SIZE) * GRID_SIZE;
    if (!by) y = Math.round(y / GRID_SIZE) * GRID_SIZE;
  }
  return { x: x, y: y, guides: guides };
}

/* ---------------- Element node refresh ---------------- */
function refreshElementNode(item) {
  const host = el('canvasHost');
  if (!host) return;
  const node = host.querySelector('.el[data-id="' + item.id + '"]');
  if (!node) { renderCanvas(); return; }
  const fresh = renderElementDOM(item, currentSlide(), { mode: 'edit' });
  node.replaceWith(fresh);
}

/* ---------------- Pointer interaction: select / drag / resize ---------------- */
function bindEditorEvents() {
  const frame = el('canvasFrame');
  const host = el('canvasHost');
  if (!frame || !host) return;

  frame.addEventListener('pointerdown', function (ev) {
    if (ev.button !== 0 || S.editingId) return;
    const handle = ev.target.closest('.sel-handle');
    const point = canvasPoint(ev);

    if (handle) {
      const item = findElement(handle.dataset.id);
      if (!item) return;
      ev.preventDefault();
      S._lastClick = null;
      S.drag = {
        mode: 'resize', handle: handle.dataset.handle, id: item.id,
        startX: point.x, startY: point.y,
        startRect: { x: item.x, y: item.y, w: item.w, h: item.h },
        moved: false
      };
      try { frame.setPointerCapture(ev.pointerId); } catch (err) { /* noop */ }
      return;
    }

    const node = ev.target.closest('.el');
    if (!node) {
      S._lastClick = null;
      if (!ev.shiftKey) {
        S.selection = [];
        renderOverlay();
        renderInspector();
      }
      return;
    }
    const id = node.dataset.id;
    const now = (window.performance && performance.now) ? performance.now() : Date.now();
    const isDbl = !!(S._lastClick && S._lastClick.id === id && (now - S._lastClick.t) < 420);
    S._lastClick = { id: id, t: now };
    if (ev.shiftKey) {
      const idx = S.selection.indexOf(id);
      if (idx >= 0) S.selection.splice(idx, 1);
      else S.selection.push(id);
    } else if (S.selection.indexOf(id) === -1) {
      S.selection = [id];
    }
    renderOverlay();
    renderInspector();
    if (S.selection.indexOf(id) === -1) return;

    const starts = selectedElements().map(function (item) {
      return { id: item.id, x: item.x, y: item.y, w: item.w, h: item.h };
    });
    const primary = starts.find(function (s) { return s.id === id; });
    S.drag = {
      mode: 'drag', id: id, primary: primary, starts: starts,
      startX: point.x, startY: point.y, moved: false, dbl: isDbl
    };
    ev.preventDefault();
    try { frame.setPointerCapture(ev.pointerId); } catch (err) { /* noop */ }
  });

  frame.addEventListener('pointermove', function (ev) {
    const st = S.drag;
    if (!st) return;
    const point = canvasPoint(ev);
    const rawDx = point.x - st.startX;
    const rawDy = point.y - st.startY;
    if (!st.moved && Math.abs(rawDx) < 0.6 && Math.abs(rawDy) < 0.6) return;
    st.moved = true;

    if (st.mode === 'drag') {
      const primary = st.primary;
      const item = findElement(primary.id);
      if (!item) return;
      const others = currentSlide().elements.filter(function (e) { return !st.starts.some(function (s) { return s.id === e.id; }); });
      const snap = computeSnap(primary.x + rawDx, primary.y + rawDy, primary.w, primary.h, others);
      let ndx = snap.x - primary.x;
      let ndy = snap.y - primary.y;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      st.starts.forEach(function (s) {
        minX = Math.min(minX, s.x + ndx); maxX = Math.max(maxX, s.x + s.w + ndx);
        minY = Math.min(minY, s.y + ndy); maxY = Math.max(maxY, s.y + s.h + ndy);
      });
      if (minX < 0) ndx -= minX;
      if (maxX > STAGE_W) ndx -= (maxX - STAGE_W);
      if (minY < 0) ndy -= minY;
      if (maxY > STAGE_H) ndy -= (maxY - STAGE_H);
      const guides = snap.guides.slice();
      const curOthers = others;
      st.starts.forEach(function (s) {
        const e = findElement(s.id);
        if (!e) return;
        e.x = Math.round(s.x + ndx);
        e.y = Math.round(s.y + ndy);
        const n = host.querySelector('.el[data-id="' + s.id + '"]');
        if (n) { n.style.left = e.x + 'px'; n.style.top = e.y + 'px'; }
      });
      showGuides(guides);
      renderOverlay();
      const movedPrimary = findElement(primary.id);
      if (movedPrimary) showSizeBadge(Math.round(movedPrimary.x) + ', ' + Math.round(movedPrimary.y), movedPrimary);
      return;
    }

    if (st.mode === 'resize') {
      const item = findElement(st.id);
      if (!item) return;
      const s = st.startRect;
      const hd = st.handle;
      let x0 = s.x, y0 = s.y, x1 = s.x + s.w, y1 = s.y + s.h;
      if (hd.indexOf('w') !== -1) x0 = s.x + rawDx;
      if (hd.indexOf('e') !== -1) x1 = s.x + s.w + rawDx;
      if (hd.indexOf('n') !== -1) y0 = s.y + rawDy;
      if (hd.indexOf('s') !== -1) y1 = s.y + s.h + rawDy;
      if (x1 - x0 < HANDLE_MIN_W) { if (hd.indexOf('w') !== -1) x0 = x1 - HANDLE_MIN_W; else x1 = x0 + HANDLE_MIN_W; }
      if (y1 - y0 < HANDLE_MIN_H) { if (hd.indexOf('n') !== -1) y0 = y1 - HANDLE_MIN_H; else y1 = y0 + HANDLE_MIN_H; }
      if (S.snapOn) {
        x0 = Math.round(x0 / GRID_SIZE) * GRID_SIZE;
        x1 = Math.round(x1 / GRID_SIZE) * GRID_SIZE;
        y0 = Math.round(y0 / GRID_SIZE) * GRID_SIZE;
        y1 = Math.round(y1 / GRID_SIZE) * GRID_SIZE;
      }
      x0 = U.clamp(x0, 0, STAGE_W - HANDLE_MIN_W);
      y0 = U.clamp(y0, 0, STAGE_H - HANDLE_MIN_H);
      x1 = U.clamp(x1, x0 + HANDLE_MIN_W, STAGE_W);
      y1 = U.clamp(y1, y0 + HANDLE_MIN_H, STAGE_H);
      item.x = Math.round(x0);
      item.y = Math.round(y0);
      item.w = Math.round(x1 - x0);
      item.h = Math.round(y1 - y0);
      const n = host.querySelector('.el[data-id="' + item.id + '"]');
      if (n) {
        n.style.left = item.x + 'px';
        n.style.top = item.y + 'px';
        n.style.width = item.w + 'px';
        n.style.height = item.h + 'px';
      }
      renderOverlay();
      showSizeBadge(Math.round(item.w) + ' × ' + Math.round(item.h), item);
    }
  });

  function finishDrag(ev) {
    const st = S.drag;
    if (!st) return;
    S.drag = null;
    clearGuides();
    hideSizeBadge();
    try { if (ev && ev.pointerId !== undefined) frame.releasePointerCapture(ev.pointerId); } catch (err) { /* noop */ }
    if (!st.moved) {
      if (st.mode === 'drag' && st.dbl) {
        S._lastClick = null;
        const dblItem = findElement(st.id);
        if (dblItem) openInlineForItem(dblItem);
      }
      return;
    }
    S._lastClick = null;
    if (st.mode === 'resize') {
      const item = findElement(st.id);
      if (item) refreshElementNode(item);
    }
    renderOverlay();
    if (commitState()) {
      renderThumbsDebounced();
      renderInspector();
    }
  }
  frame.addEventListener('pointerup', finishDrag);
  frame.addEventListener('pointercancel', finishDrag);

  /* Double-click fallback (pointerdown preventDefault suppresses native dblclick) */
  host.addEventListener('dblclick', function (ev) {
    if (S.presenting) return;
    const node = ev.target.closest('.el');
    if (!node) return;
    const item = findElement(node.dataset.id);
    if (!item) return;
    ev.preventDefault();
    openInlineForItem(item);
  });
}

/* Open the most meaningful inline editor for an element */
function openInlineForItem(item) {
  if (S.presenting) return;
  if (S._inline) finishInlineEdit(true);
  if (item.type === 'text') beginInlineEdit(item, 'text');
  else if (item.type === 'shape' && item.shapeType !== 'ring' && item.shapeType !== 'line' && item.shapeType !== 'connector') beginInlineEdit(item, 'label');
  else if (item.type === 'kpi') beginInlineEdit(item, 'title');
}

/* ---------------- Inline editing ---------------- */
function beginInlineEdit(item, field) {
  if (S._inline) finishInlineEdit(true);
  const host = el('canvasHost');
  const node = host ? host.querySelector('.el[data-id="' + item.id + '"]') : null;
  if (!node) return;
  S.editingId = item.id;
  S.selection = [item.id];
  renderOverlay();
  renderInspector();
  let editor = null;
  const original = item[field] === undefined || item[field] === null ? '' : String(item[field]);
  node.classList.add('is-editing');
  if (field === 'text') {
    editor = document.createElement('div');
    editor.className = 'inline-editor';
    editor.contentEditable = 'true';
    editor.spellcheck = false;
    editor.textContent = original;
    editor.style.fontFamily = U.fontCss(item.font || 'body');
    editor.style.fontSize = (Number(item.size) || 16) + 'px';
    editor.style.fontWeight = String(item.weight || 400);
    editor.style.color = U.colorCss(item.color || 'ink');
    editor.style.textAlign = item.align || 'left';
    editor.style.lineHeight = String(item.lineHeight || 1.4);
    editor.style.letterSpacing = (Number(item.letterSpacing) || 0) + 'em';
    editor.style.padding = (Number(item.padding) || 0) + 'px';
    if (item.bg && item.bg !== 'transparent' && item.bg !== 'none') editor.style.background = U.colorCss(item.bg);
    editor.style.borderRadius = (Number(item.radius) || 0) + 'px';
    node.appendChild(editor);
  } else if (field === 'label') {
    editor = node.querySelector('.shape-label');
    if (!editor) {
      editor = document.createElement('div');
      editor.className = 'shape-label';
      editor.style.color = U.colorCss(item.labelColor || 'ink');
      editor.style.fontSize = (Number(item.labelSize) || 20) + 'px';
      editor.style.fontWeight = String(item.labelWeight || 600);
      node.appendChild(editor);
    }
    editor.contentEditable = 'true';
    editor.spellcheck = false;
    editor.textContent = original;
  } else if (field === 'title') {
    editor = node.querySelector('.kpi-title span');
    if (!editor) { S.editingId = null; return; }
    editor.contentEditable = 'true';
    editor.spellcheck = false;
    editor.textContent = original;
    editor.style.outline = '2px solid var(--ui-blue)';
    editor.style.outlineOffset = '2px';
    editor.style.borderRadius = '2px';
    editor.style.whiteSpace = 'normal';
  }
  if (!editor) { S.editingId = null; return; }
  S._inline = { id: item.id, field: field, original: original, editor: editor };
  try { editor.focus(); } catch (err) { /* noop */ }
  const range = document.createRange();
  range.selectNodeContents(editor);
  range.collapse(false);
  const sel = window.getSelection();
  if (sel) { sel.removeAllRanges(); sel.addRange(range); }

  editor.addEventListener('blur', function () { finishInlineEdit(true); });
  editor.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      finishInlineEdit(false);
      return;
    }
    if (ev.key === 'Enter') {
      if ((field === 'title' || field === 'label') && !ev.shiftKey) {
        ev.preventDefault();
        editor.blur();
      } else if (field === 'text' && (ev.ctrlKey || ev.metaKey)) {
        ev.preventDefault();
        editor.blur();
      }
    }
    ev.stopPropagation();
  });
  editor.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
  editor.addEventListener('dblclick', function (ev) { ev.stopPropagation(); });
}

function finishInlineEdit(commit) {
  const st = S._inline;
  if (!st) return;
  S._inline = null;
  const item = findElement(st.id);
  const editor = st.editor;
  let value = st.original;
  if (commit && editor) {
    if (st.field === 'text') value = String(editor.innerText || editor.textContent || '').replace(/\r/g, '').replace(/\n+$/, '');
    else value = String(editor.textContent || '').replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  if (S.editingId === st.id) S.editingId = null;
  if (!item) return;
  const changed = commit && value !== st.original;
  if (changed) item[st.field] = value;
  const host = el('canvasHost');
  const node = host ? host.querySelector('.el[data-id="' + st.id + '"]') : null;
  if (node) {
    node.classList.remove('is-editing');
    const fresh = renderElementDOM(item, currentSlide(), { mode: 'edit' });
    node.replaceWith(fresh);
  }
  if (changed) {
    commitState();
    renderThumbsDebounced();
    renderInspector();
  }
  renderOverlay();
}

/* ---------------- Align / distribute / layer / CRUD ---------------- */
function alignSelection(kind) {
  const items = selectedElements();
  if (!items.length) return;
  if (kind === 'disth' || kind === 'distv') {
    if (items.length < 3) { showToast('等距分布至少需要选中 3 个元素', true); return; }
    const horiz = kind === 'disth';
    const sorted = items.slice().sort(function (a, b) { return horiz ? a.x - b.x : a.y - b.y; });
    const first = sorted[0], last = sorted[sorted.length - 1];
    const start = horiz ? first.x : first.y;
    const end = horiz ? last.x + last.w : last.y + last.h;
    let sumSize = 0;
    sorted.forEach(function (e) { sumSize += horiz ? e.w : e.h; });
    const gap = (end - start - sumSize) / (sorted.length - 1);
    let cur = start;
    sorted.forEach(function (e) {
      if (horiz) { e.x = Math.round(cur); cur += e.w + gap; }
      else { e.y = Math.round(cur); cur += e.h + gap; }
    });
  } else if (items.length === 1) {
    const e = items[0];
    if (kind === 'left') e.x = 0;
    else if (kind === 'right') e.x = STAGE_W - e.w;
    else if (kind === 'hcenter') e.x = Math.round((STAGE_W - e.w) / 2);
    else if (kind === 'top') e.y = 0;
    else if (kind === 'bottom') e.y = STAGE_H - e.h;
    else if (kind === 'vcenter') e.y = Math.round((STAGE_H - e.h) / 2);
  } else {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    items.forEach(function (e) {
      minX = Math.min(minX, e.x); maxX = Math.max(maxX, e.x + e.w);
      minY = Math.min(minY, e.y); maxY = Math.max(maxY, e.y + e.h);
    });
    items.forEach(function (e) {
      if (kind === 'left') e.x = minX;
      else if (kind === 'right') e.x = maxX - e.w;
      else if (kind === 'hcenter') e.x = Math.round((minX + maxX) / 2 - e.w / 2);
      else if (kind === 'top') e.y = minY;
      else if (kind === 'bottom') e.y = maxY - e.h;
      else if (kind === 'vcenter') e.y = Math.round((minY + maxY) / 2 - e.h / 2);
    });
  }
  commitState();
  renderCanvas();
  renderThumbsDebounced();
  renderInspector();
}

function changeLayer(kind) {
  const slide = currentSlide();
  if (!slide || !S.selection.length) return;
  const selected = S.selection.slice();
  let arr = slide.elements.map(function (e) { return e.id; });
  if (kind === 'front') {
    arr = arr.filter(function (id) { return selected.indexOf(id) === -1; }).concat(selected.filter(function (id) { return arr.indexOf(id) !== -1; }));
  } else if (kind === 'back') {
    arr = selected.filter(function (id) { return arr.indexOf(id) !== -1; }).concat(arr.filter(function (id) { return selected.indexOf(id) === -1; }));
  } else if (kind === 'forward') {
    for (let i = arr.length - 2; i >= 0; i--) {
      if (selected.indexOf(arr[i]) !== -1 && selected.indexOf(arr[i + 1]) === -1) {
        const tmp = arr[i]; arr[i] = arr[i + 1]; arr[i + 1] = tmp;
      }
    }
  } else if (kind === 'backward') {
    for (let i = 1; i < arr.length; i++) {
      if (selected.indexOf(arr[i]) !== -1 && selected.indexOf(arr[i - 1]) === -1) {
        const tmp = arr[i]; arr[i] = arr[i - 1]; arr[i - 1] = tmp;
      }
    }
  }
  const map = {};
  slide.elements.forEach(function (e) { map[e.id] = e; });
  slide.elements = arr.map(function (id) { return map[id]; }).filter(Boolean);
  commitState();
  renderCanvas();
  renderInspector();
  renderThumbsDebounced();
}

function deleteSelection() {
  const slide = currentSlide();
  if (!slide || !S.selection.length) return;
  slide.elements = slide.elements.filter(function (e) { return S.selection.indexOf(e.id) === -1; });
  S.selection = [];
  S.editingId = null;
  commitState();
  renderAll();
  showToast('已删除选中元素');
}

function duplicateSelection() {
  const slide = currentSlide();
  const items = selectedElements();
  if (!slide || !items.length) return;
  const clones = [];
  items.forEach(function (item) {
    const copy = U.clone(item);
    copy.id = U.uid(item.type || 'el');
    copy.x = U.clamp(item.x + 28, 0, STAGE_W - item.w);
    copy.y = U.clamp(item.y + 28, 0, STAGE_H - item.h);
    const idx = slide.elements.findIndex(function (e) { return e.id === item.id; });
    slide.elements.splice(idx + 1, 0, copy);
    clones.push(copy.id);
  });
  S.selection = clones;
  commitState();
  renderAll();
  showToast('已复制选中元素');
}

function nudgeSelection(dx, dy) {
  const items = selectedElements();
  if (!items.length) return;
  items.forEach(function (e) {
    e.x = U.clamp(e.x + dx, 0, STAGE_W - e.w);
    e.y = U.clamp(e.y + dy, 0, STAGE_H - e.h);
    const n = el('canvasHost').querySelector('.el[data-id="' + e.id + '"]');
    if (n) { n.style.left = e.x + 'px'; n.style.top = e.y + 'px'; }
  });
  renderOverlay();
  renderInspector();
  renderThumbsDebounced();
  scheduleCommit();
}

function isTypingTarget(t) {
  if (!t || !t.tagName) return false;
  const tag = t.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  return !!t.isContentEditable;
}

/* ---------------- Global editor keyboard shortcuts ---------------- */
function bindGlobalEditorKeys() {
  document.addEventListener('keydown', function (ev) {
    if (S.presenting) return;
    if (S._inline && ev.target && ev.target.isContentEditable) return;
    const mod = ev.ctrlKey || ev.metaKey;
    const key = ev.key;
    if (mod && key.toLowerCase() === 'z') {
      ev.preventDefault();
      if (ev.shiftKey) { if (redoState()) showToast('已重做'); }
      else { if (undoState()) showToast('已撤销'); }
      return;
    }
    if (mod && key.toLowerCase() === 'y') {
      ev.preventDefault();
      if (redoState()) showToast('已重做');
      return;
    }
    if (isTypingTarget(ev.target)) return;
    if (mod && key.toLowerCase() === 'd') {
      ev.preventDefault();
      duplicateSelection();
      return;
    }
    if (mod && key.toLowerCase() === 'a') {
      ev.preventDefault();
      S.selection = currentSlide().elements.map(function (e) { return e.id; });
      renderOverlay();
      renderInspector();
      return;
    }
    if (key === 'Delete' || key === 'Backspace') {
      if (S.selection.length) { ev.preventDefault(); deleteSelection(); }
      return;
    }
    if (key === 'Escape') {
      if (S._inline) { finishInlineEdit(false); return; }
      if (S.selection.length) { S.selection = []; renderOverlay(); renderInspector(); }
      return;
    }
    if (key.indexOf('Arrow') === 0 && S.selection.length) {
      ev.preventDefault();
      const step = ev.shiftKey ? 10 : 1;
      if (key === 'ArrowLeft') nudgeSelection(-step, 0);
      else if (key === 'ArrowRight') nudgeSelection(step, 0);
      else if (key === 'ArrowUp') nudgeSelection(0, -step);
      else if (key === 'ArrowDown') nudgeSelection(0, step);
    }
  });
}