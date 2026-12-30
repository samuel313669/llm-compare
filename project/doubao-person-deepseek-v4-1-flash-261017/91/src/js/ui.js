/* =========================================================================
 * MiniFigma · ui — layers panel, property inspector, toolbar, shortcuts
 * ========================================================================= */
const LAYER_ICON = { frame: 'i-frame', group: 'i-group', rect: 'i-rect', ellipse: 'i-ellipse', star: 'i-star', line: 'i-line', path: 'i-path', text: 'i-text' };
const TYPE_LABEL = { frame: '画板', group: '编组', rect: '矩形', ellipse: '椭圆', star: '星形', line: '直线', path: '路径', text: '文本' };

function showToast(msg) {
  const el = $('#toast'); if (!el) return;
  el.innerHTML = `<svg><use href="#i-sparkle"/></svg><span>${esc(msg)}</span>`;
  el.classList.add('show');
  clearTimeout(ui.toastTimer);
  ui.toastTimer = setTimeout(() => { el.classList.remove('show'); }, 2200);
}

/* ============================ Layers panel ============================ */
function renderLayers() {
  const tree = $('#layers-tree'); if (!tree) return;
  reindex();
  const scrollTop = tree.scrollTop;
  const rows = [];
  let count = 0;
  const countAll = list => list.forEach(n => { count++; if (n.children) countAll(n.children); });
  countAll(doc.nodes);
  const walk = (list, depth) => {
    for (let i = list.length - 1; i >= 0; i--) {
      const n = list[i];
      const has = hasChildren(n);
      const collapsed = ui.collapsed.has(n.id);
      const sel = ui.selection.includes(n.id);
      rows.push(`<div class="layer-row${sel ? ' selected' : ''}${n.visible === false ? ' hidden-node' : ''}${n.locked ? ' locked-node' : ''}" data-layer-id="${n.id}" style="padding-left:${8 + depth * 15}px">
        <span class="layer-caret${has ? '' : ' empty'}${(!collapsed && has) ? ' open' : ''}" data-act="caret"><svg><use href="#i-chevron"/></svg></span>
        <span class="layer-ico"><svg><use href="#${LAYER_ICON[n.type] || 'i-rect'}"/></svg></span>
        ${ui.layerRenameId === n.id
          ? `<input class="layer-rename" type="text" value="${esc(n.name)}" maxlength="60" spellcheck="false">`
          : `<span class="layer-name" data-act="name" title="${esc(n.name)}">${esc(n.name)}</span>`}
        <button class="layer-btn eye ${n.visible === false ? 'active' : ''}" data-act="vis" data-tip="${n.visible === false ? '显示图层' : '隐藏图层'}" aria-label="显示/隐藏"><svg><use href="#${n.visible === false ? 'i-eye-off' : 'i-eye'}"/></svg></button>
        <button class="layer-btn lock-btn ${n.locked ? 'active' : ''}" data-act="lock" data-tip="${n.locked ? '解锁图层' : '锁定图层'}" aria-label="锁定/解锁"><svg><use href="#${n.locked ? 'i-lock' : 'i-unlock'}"/></svg></button>
      </div>`);
      if (has && !collapsed) walk(n.children, depth + 1);
    }
  };
  walk(doc.nodes, 0);
  tree.innerHTML = rows.join('') || `<div class="layers-empty">暂无图层</div>`;
  tree.scrollTop = scrollTop;
  const lc = $('#layer-count'); if (lc) lc.textContent = String(count);
  if (ui.layerRenameId) { const inp = tree.querySelector('.layer-rename'); if (inp) { inp.focus(); inp.select(); } }
}

let layerPointer = null;
let layerLastDown = null;
function onLayersPointerDown(e) {
  const row = e.target.closest('.layer-row'); if (!row) return;
  const id = row.dataset.layerId;
  const actEl = e.target.closest('[data-act]');
  const act = actEl ? actEl.dataset.act : null;
  if (act === 'caret') {
    e.preventDefault();
    if (ui.collapsed.has(id)) ui.collapsed.delete(id); else ui.collapsed.add(id);
    renderLayers();
    return;
  }
  if (act === 'vis') {
    e.preventDefault();
    const n = getNode(id); if (!n) return;
    pushHistory();
    n.visible = n.visible === false;
    if (!n.visible) { ui.selection = ui.selection.filter(s => s !== id); if (ui.editing && ui.editing.nodeId === id) ui.editing = null; }
    reindex(); refreshAll();
    return;
  }
  if (act === 'lock') {
    e.preventDefault();
    const n = getNode(id); if (!n) return;
    pushHistory();
    n.locked = !n.locked;
    reindex(); refreshAll();
    return;
  }
  if (ui.layerRenameId) return;
  if (e.target.classList.contains('layer-rename')) return;
  e.preventDefault();
  const nameHit = !!e.target.closest('.layer-name, [data-act="name"]');
  const nowT = performance.now();
  const lastT = layerLastDown;
  if (nameHit && lastT && lastT.id === id && nowT - lastT.t < 420 && Math.hypot(e.clientX - lastT.x, e.clientY - lastT.y) < 6) {
    layerLastDown = null;
    layerPointer = null;
    ui.selection = [id]; ui.editing = null;
    ui.layerRenameId = id;
    renderLayers();
    return;
  }
  layerLastDown = nameHit ? { id, t: nowT, x: e.clientX, y: e.clientY } : null;
  if (e.shiftKey) {
    const n = getNode(id); if (!n) return;
    if (ui.selection.includes(id)) ui.selection = ui.selection.filter(s => s !== id);
    else ui.selection = [...ui.selection, id];
    ui.editing = null;
    refreshAll();
    return;
  }
  layerPointer = { id, startX: e.clientX, startY: e.clientY, dragging: false, dropTarget: null, dropPos: null };
  window.addEventListener('pointermove', onLayerDragMove);
  window.addEventListener('pointerup', onLayerDragUp, { once: true });
}
function onLayerDragMove(e) {
  if (!layerPointer) return;
  const tree = $('#layers-tree'); if (!tree) return;
  if (!layerPointer.dragging) {
    if (Math.hypot(e.clientX - layerPointer.startX, e.clientY - layerPointer.startY) < 5) return;
    layerPointer.dragging = true;
    const n = getNode(layerPointer.id);
    const ghost = document.createElement('div');
    ghost.id = 'layer-ghost';
    ghost.innerHTML = `<svg><use href="#${LAYER_ICON[n.type] || 'i-rect'}"/></svg><span>${esc(n.name)}</span>`;
    document.body.appendChild(ghost);
    const srcRow = tree.querySelector(`.layer-row[data-layer-id="${layerPointer.id}"]`);
    if (srcRow) srcRow.classList.add('dragging-src');
  }
  const ghost = $('#layer-ghost');
  if (ghost) { ghost.style.left = `${e.clientX + 14}px`; ghost.style.top = `${e.clientY - 12}px`; }
  $$('.layer-row', tree).forEach(r => r.classList.remove('drop-before', 'drop-after', 'drop-inside'));
  let target = null, pos = null;
  const tr = tree.getBoundingClientRect();
  const insideTree = e.clientX >= tr.left && e.clientX <= tr.right && e.clientY >= tr.top && e.clientY <= tr.bottom;
  const under = document.elementFromPoint(e.clientX, e.clientY);
  const row = under && under.closest ? under.closest('.layer-row') : null;
  if (row && tree.contains(row)) {
    const tid = row.dataset.layerId;
    if (tid !== layerPointer.id) {
      const r = row.getBoundingClientRect();
      const rel = (e.clientY - r.top) / r.height;
      const tn = getNode(tid);
      const isContainer = tn && (tn.type === 'frame' || tn.type === 'group');
      if (isContainer && rel > 0.3 && rel < 0.7 && !isAncestor(layerPointer.id, tid)) pos = 'inside';
      else pos = rel < 0.5 ? 'before' : 'after';
      target = tid;
      row.classList.add(pos === 'inside' ? 'drop-inside' : (pos === 'before' ? 'drop-before' : 'drop-after'));
    }
  } else if (insideTree) {
    const rows = $$('.layer-row', tree);
    const last = rows[rows.length - 1];
    if (last) {
      const lid = last.dataset.layerId;
      if (lid !== layerPointer.id) { target = lid; pos = 'after'; last.classList.add('drop-after'); }
    }
  }
  layerPointer.dropTarget = target; layerPointer.dropPos = pos;
}
function onLayerDragUp() {
  window.removeEventListener('pointermove', onLayerDragMove);
  const lp = layerPointer; layerPointer = null;
  const ghost = $('#layer-ghost'); if (ghost) ghost.remove();
  $$('.layer-row').forEach(r => r.classList.remove('drop-before', 'drop-after', 'drop-inside', 'dragging-src'));
  if (!lp) return;
  if (!lp.dragging) {
    ui.selection = [lp.id];
    ui.editing = null;
    refreshAll();
    return;
  }
  if (lp.dropTarget && lp.dropPos) {
    const ok = moveLayerInTree(lp.id, lp.dropTarget, lp.dropPos);
    if (ok) { pruneSelection(); refreshAll(); showToast('已调整图层层级'); }
    else renderLayers();
  } else renderLayers();
}
function onLayersDblClick(e) {
  const el = e.target.closest('.layer-name, [data-act="name"]'); if (!el) return;
  const row = el.closest('.layer-row'); if (!row) return;
  ui.layerRenameId = row.dataset.layerId;
  renderLayers();
}
function commitLayerRename(save) {
  if (!ui.layerRenameId) return;
  const inp = $('.layer-rename'); const id = ui.layerRenameId;
  ui.layerRenameId = null;
  const n = getNode(id);
  if (n && save && inp) {
    const v = inp.value.trim();
    if (v && v !== n.name) { pushHistory(); n.name = v; }
  }
  refreshAll();
}
function onLayersKeyDown(e) {
  const t = e.target;
  if (!t || !t.classList || !t.classList.contains('layer-rename')) return;
  if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); commitLayerRename(true); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); commitLayerRename(false); }
}
function onLayersFocusOut(e) {
  if (e.target && e.target.classList && e.target.classList.contains('layer-rename')) commitLayerRename(true);
}

/* ============================ Property inspector ============================ */
let propSig = '';
let propEditKey = null;
let lastSolidFill = '#4f7cff';

function editOnce(key) {
  if (propEditKey !== key) {
    if (propEditKey !== null) commitArmedHistory();
    armHistory();
    propEditKey = key;
  } else armHistory();
}
function endPropEdit() {
  if (propEditKey !== null) { propEditKey = null; commitArmedHistory(); }
}
function setVal(el, v, force) {
  if (!el) return;
  if (force || document.activeElement !== el) {
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
  }
}
function selectionSig(nodes) {
  if (!nodes.length) return '';
  if (nodes.length > 1) return 'multi:' + nodes.map(n => n.id).join(',');
  const n = nodes[0];
  const ft = n.fill ? n.fill.type : 'none';
  const stops = n.fill && n.fill.type === 'linear' ? n.fill.stops.length : 0;
  return `${n.id}|${n.type}|${ft}|${stops}`;
}
function buildGradStops(paint) {
  const wrap = $('#grad-stops'); if (!wrap) return;
  wrap.innerHTML = paint.stops.map((s, i) => {
    const hex = (normHex(s.color) || '#000000');
    return `<div class="grad-stop" data-index="${i}">
      <label class="swatch-lg" style="--sw:${esc(s.color)}"><input type="color" data-stop-color="${i}" value="${hex}" aria-label="色标颜色"></label>
      <input class="hex" type="text" maxlength="7" spellcheck="false" data-stop-hex="${i}" value="${esc((s.color || '#000000').toUpperCase())}" aria-label="色标色值">
      <div class="stop-pos"><input type="number" min="0" max="100" step="1" data-stop-offset="${i}" value="${Math.round(clamp(s.offset, 0, 1) * 100)}" aria-label="色标位置"><span>%</span></div>
      <button class="stop-del" data-stop-del="${i}" ${paint.stops.length <= 2 ? 'disabled' : ''} data-tip="删除色标" aria-label="删除色标"><svg><use href="#i-minus"/></svg></button>
    </div>`;
  }).join('');
}
function updateGradStopValues(paint) {
  $$('#grad-stops .grad-stop').forEach((row, i) => {
    const s = paint.stops[i]; if (!s) return;
    const cInp = row.querySelector('[data-stop-color]'), hInp = row.querySelector('[data-stop-hex]'), oInp = row.querySelector('[data-stop-offset]');
    const sw = row.querySelector('.swatch-lg');
    if (cInp) setVal(cInp, normHex(s.color) || '#000000');
    if (hInp) setVal(hInp, (s.color || '#000000').toUpperCase());
    if (oInp) setVal(oInp, Math.round(clamp(s.offset, 0, 1) * 100));
    if (sw) sw.style.setProperty('--sw', s.color);
  });
}
function buildPresets() {
  const wrap = $('#fill-presets'); if (!wrap) return;
  wrap.innerHTML = PRESET_COLORS.map(c => `<button class="preset" data-color="${c}" style="background:${c}" data-tip="${c.toUpperCase()}" aria-label="${c}"></button>`).join('');
}

function rebuildPropStructure(nodes) {
  const n = nodes.length === 1 ? nodes[0] : null;
  const t = n ? n.type : null;
  const iconUse = $('#sel-type-icon use');
  if (iconUse) iconUse.setAttribute('href', '#' + (n ? (LAYER_ICON[t] || 'i-rect') : 'i-group'));
  const nameInp = $('#prop-name'), cnt = $('#sel-count');
  if (n) { nameInp.disabled = false; nameInp.value = n.name; cnt.textContent = TYPE_LABEL[t] || t; }
  else { nameInp.disabled = true; nameInp.value = `已选择 ${nodes.length} 个图层`; cnt.textContent = `${nodes.length} 项`; }
  const show = (sel, cond) => { const el = $(sel); if (el) el.hidden = !cond; };
  show('#sec-shape', !!n && (t === 'rect' || t === 'star'));
  if (t === 'rect') { $('#shape-title').textContent = '圆角'; $('#row-radius').hidden = false; $('#row-star').hidden = true; }
  else if (t === 'star') { $('#shape-title').textContent = '星形参数'; $('#row-radius').hidden = true; $('#row-star').hidden = false; }
  show('#sec-fill', !!n && ['rect', 'ellipse', 'star', 'path', 'text', 'frame'].includes(t));
  show('#sec-stroke', !!n && ['rect', 'ellipse', 'star', 'path', 'line'].includes(t));
  show('#sec-text', t === 'text');
  show('#sec-shadow', !!n && ['rect', 'ellipse', 'star', 'path', 'text'].includes(t));
  show('#multi-note', nodes.length > 1);
  $('#field-rot').hidden = !n || t === 'frame';
  const lockXY = !n, lockWH = !n || t === 'text';
  $('#p-x').disabled = lockXY; $('#p-y').disabled = lockXY; $('#p-w').disabled = lockWH; $('#p-h').disabled = lockWH;
  const th = $('#transform-hint');
  if (n) { const p = getParent(n.id); th.textContent = t === 'text' ? '字号自适应' : (p && p.type === 'frame' ? '相对画板' : '画布坐标'); }
  else th.textContent = '整体包围盒';
  $$('#align-row .align-btn').forEach(btn => {
    const mode = btn.dataset.align; let dis;
    if (n) dis = (mode === 'dist-h' || mode === 'dist-v') ? true : !(getParent(n.id) && getParent(n.id).type === 'frame');
    else dis = (mode === 'dist-h' || mode === 'dist-v') ? nodes.length < 3 : false;
    btn.disabled = dis;
  });
  if (n && ['rect', 'ellipse', 'star', 'path', 'text', 'frame'].includes(t)) {
    const ft = n.fill ? n.fill.type : 'none';
    $$('#fill-type button').forEach(b => b.classList.toggle('active', b.dataset.ftype === ft));
    $('#fill-solid').hidden = ft !== 'solid';
    $('#fill-gradient').hidden = ft !== 'linear';
    if (ft === 'linear') buildGradStops(n.fill);
  }
  if (t === 'text') {
    setVal($('#p-font-family'), n.fontFamily || 'sans', true);
    setVal($('#p-font-weight'), String(n.fontWeight || 400), true);
  }
}

function syncProps() {
  const nodes = getSelNodes();
  const hasSel = nodes.length > 0;
  $('#prop-empty').hidden = hasSel;
  $('#prop-content').hidden = !hasSel;
  if (!hasSel) { propSig = ''; return; }
  const sig = selectionSig(nodes);
  if (sig !== propSig) { propSig = sig; rebuildPropStructure(nodes); }
  const n = nodes.length === 1 ? nodes[0] : null;
  if (n) {
    const nameEl = $('#prop-name'); if (nameEl && document.activeElement !== nameEl) nameEl.value = n.name;
    setVal($('#p-x'), round(n.x, 2)); setVal($('#p-y'), round(n.y, 2));
    setVal($('#p-w'), round(n.w, 2)); setVal($('#p-h'), round(n.h, 2));
    setVal($('#p-rot'), round(n.rotation || 0, 2));
    const opPct = Math.round((n.opacity ?? 1) * 100);
    setVal($('#p-opacity'), opPct); setVal($('#p-opacity-num'), opPct);
    $('#p-opacity-text').textContent = `${opPct}%`; $('#p-opacity-badge-text').textContent = String(opPct);
    if (n.type === 'rect') {
      const r = round(n.radius || 0, 2);
      setVal($('#p-radius'), r); setVal($('#p-radius-range'), clamp(r, 0, 120));
      $('#p-radius-range').max = Math.max(120, Math.ceil(Math.min(n.w, n.h) / 2));
    }
    if (n.type === 'star') {
      setVal($('#p-points'), Math.round(n.points || 5));
      const ip = Math.round(clamp(n.innerRatio ?? 0.42, 0.05, 1) * 100);
      setVal($('#p-inner'), ip); $('#p-inner-text').textContent = `${ip}%`;
    }
    if (['rect', 'ellipse', 'star', 'path', 'text', 'frame'].includes(n.type) && n.fill) {
      if (n.fill.type === 'solid') {
        const c = normHex(n.fill.color) || '#000000';
        setVal($('#p-fill-color'), c); setVal($('#p-fill-hex'), (n.fill.color || '#000000').toUpperCase());
        $('#fill-swatch').style.setProperty('--sw', n.fill.color);
        $$('#fill-presets .preset').forEach(p => p.classList.toggle('active', p.dataset.color === c.toLowerCase()));
      } else if (n.fill.type === 'linear') {
        const angle = Math.round(((n.fill.angle ?? 90) % 360 + 360) % 360);
        setVal($('#p-grad-angle'), angle); setVal($('#p-grad-angle-range'), angle);
        $('#grad-preview').style.background = paintCss(n.fill);
        updateGradStopValues(n.fill);
      }
    }
    if (['rect', 'ellipse', 'star', 'path', 'line'].includes(n.type)) {
      const on = !!(n.stroke && n.stroke.width > 0);
      $('#p-stroke-on').checked = on;
      $('#stroke-body').classList.toggle('is-disabled', !on);
      const s = n.stroke || { color: '#1f2430', width: 2, style: 'solid' };
      const sc = normHex(s.color) || '#1f2430';
      setVal($('#p-stroke-color'), sc); setVal($('#p-stroke-hex'), (s.color || '#1f2430').toUpperCase());
      $('#stroke-swatch').style.setProperty('--sw', s.color || '#1f2430');
      setVal($('#p-stroke-width'), round(s.width || 0, 2)); setVal($('#p-stroke-range'), clamp(s.width || 0, 0, 24));
      setVal($('#p-stroke-style'), s.style || 'solid', true);
    }
    if (n.type === 'text') {
      setVal($('#p-font-size'), round(n.fontSize || 24, 2)); setVal($('#p-line-height'), round(n.lineHeight || 1.2, 2));
      $$('#text-align-seg button').forEach(b => b.classList.toggle('active', (b.dataset.textAlign || 'left') === (n.align || 'left')));
    }
    if (['rect', 'ellipse', 'star', 'path', 'text'].includes(n.type)) {
      const sh = n.shadow || {};
      $('#p-shadow-on').checked = !!sh.enabled;
      $('#shadow-body').classList.toggle('is-disabled', !sh.enabled);
      setVal($('#p-shadow-x'), round(sh.x || 0, 2)); setVal($('#p-shadow-y'), round(sh.y || 0, 2)); setVal($('#p-shadow-blur'), round(sh.blur || 0, 2));
      const sc = sh.color || '#000000';
      setVal($('#p-shadow-color'), normHex(sc) || '#000000'); setVal($('#p-shadow-hex'), sc.toUpperCase());
      $('#shadow-swatch').style.setProperty('--sw', sc);
      setVal($('#p-shadow-opacity'), Math.round((sh.opacity ?? 0.3) * 100));
    }
  } else {
    const box = selectionAABB(nodes);
    setVal($('#p-x'), round(box.x1, 2)); setVal($('#p-y'), round(box.y1, 2));
    setVal($('#p-w'), round(box.w, 2)); setVal($('#p-h'), round(box.h, 2));
    const opPct = Math.round((nodes[0].opacity ?? 1) * 100);
    setVal($('#p-opacity'), opPct); setVal($('#p-opacity-num'), opPct);
    $('#p-opacity-text').textContent = `${opPct}%`; $('#p-opacity-badge-text').textContent = String(opPct);
  }
}

function opacityTargets() {
  const sel = getSelNodes();
  const tops = selectedTopNodes().filter(n => !n.locked);
  return tops.length ? tops : sel.filter(n => !n.locked);
}
function applyOpacityValue(val) {
  const o = clamp(val, 0, 100) / 100;
  opacityTargets().forEach(n => { n.opacity = round(o, 3); });
  const pct = Math.round(o * 100);
  setVal($('#p-opacity-num'), pct); setVal($('#p-opacity'), pct);
  $('#p-opacity-text').textContent = `${pct}%`; $('#p-opacity-badge-text').textContent = String(pct);
  invalidate({ layers: false, props: false, hint: false });
}

function setNodeSize(n, nw, nh) {
  nw = clamp(nw, 1, 20000); nh = clamp(nh, 1, 20000);
  const ow = n.w, oh = n.h;
  if (n.type === 'path' && n.points) {
    const sx = nw / ow, sy = nh / oh;
    n.points = n.points.map(p => ({ x: round(p.x * sx, 3), y: round(p.y * sy, 3), ix: round(p.ix * sx, 3), iy: round(p.iy * sy, 3), ox: round(p.ox * sx, 3), oy: round(p.oy * sy, 3), mirrored: p.mirrored }));
  } else if (n.type === 'group' && n.children) {
    applyGroupScaleFromClones(n, deepClone(n.children), nw / ow, nh / oh);
  }
  n.w = round(nw, 2); n.h = round(nh, 2);
}
function ensureShadow(n) {
  if (!n.shadow) n.shadow = { enabled: false, x: 0, y: 8, blur: 18, color: '#000000', opacity: 0.28 };
  n.shadow.enabled = true;
  return n.shadow;
}
function ensureStroke(n) {
  if (!n.stroke) n.stroke = { color: '#1f2430', width: 2, style: 'solid' };
  return n.stroke;
}
function singleEditable() {
  const n = getSingleNode();
  if (!n) return null;
  if (n.locked) { showToast('图层已锁定，先在图层面板解锁'); return null; }
  return n;
}

function bindPropertyEvents() {
  /* --- name --- */
  $('#prop-name').addEventListener('change', e => {
    const n = getSingleNode(); if (!n || n.locked) return;
    const v = e.target.value.trim();
    if (!v || v === n.name) { syncProps(); return; }
    pushHistory(); n.name = v; reindex(); refreshAll();
  });

  /* --- alignment --- */
  $('#align-row').addEventListener('click', e => {
    const btn = e.target.closest('.align-btn'); if (!btn || btn.disabled) return;
    alignSelection(btn.dataset.align);
  });

  /* --- transform --- */
  const onNumChange = (id, fn) => {
    const el = $(id); if (!el) return;
    el.addEventListener('change', () => {
      const v = parseFloat(el.value);
      if (!isFinite(v)) { syncProps(); return; }
      fn(v);
    });
  };
  onNumChange('#p-x', v => { const n = singleEditable(); if (!n) return syncProps(); if (v === n.x) return; pushHistory(); n.x = round(v, 2); reindex(); invalidate({ layers: false, props: true, hint: false }); });
  onNumChange('#p-y', v => { const n = singleEditable(); if (!n) return syncProps(); if (v === n.y) return; pushHistory(); n.y = round(v, 2); reindex(); invalidate({ layers: false, props: true, hint: false }); });
  onNumChange('#p-w', v => { const n = singleEditable(); if (!n) return syncProps(); if (v === n.w) return; pushHistory(); setNodeSize(n, v, n.h); reindex(); invalidate({ layers: false, props: true, hint: false }); });
  onNumChange('#p-h', v => { const n = singleEditable(); if (!n) return syncProps(); if (v === n.h) return; pushHistory(); setNodeSize(n, n.w, v); reindex(); invalidate({ layers: false, props: true, hint: false }); });
  onNumChange('#p-rot', v => { const n = singleEditable(); if (!n) return syncProps(); if (n.type === 'frame') return syncProps(); pushHistory(); n.rotation = round(v, 2); reindex(); invalidate({ layers: false, props: true, hint: false }); });

  /* --- rect radius --- */
  $('#p-radius').addEventListener('change', e => {
    const n = singleEditable(); if (!n || n.type !== 'rect') return;
    const v = clamp(parseFloat(e.target.value) || 0, 0, 4000);
    if (v === (n.radius || 0)) return syncProps();
    pushHistory(); n.radius = round(v, 2); invalidate({ layers: false, props: true, hint: false });
  });
  $('#p-radius-range').addEventListener('input', e => {
    const n = getSingleNode(); if (!n || n.type !== 'rect' || n.locked) return;
    editOnce('radius-range'); n.radius = round(clamp(parseFloat(e.target.value) || 0, 0, 4000), 2);
    setVal($('#p-radius'), n.radius); invalidate({ layers: false, props: false, hint: false });
  });
  $('#p-radius-range').addEventListener('change', endPropEdit);

  /* --- star --- */
  onNumChange('#p-points', v => {
    const n = singleEditable(); if (!n || n.type !== 'star') return syncProps();
    v = clamp(Math.round(v), 3, 24);
    if (v === (n.points || 5)) return syncProps();
    pushHistory(); n.points = v; invalidate({ layers: false, props: true, hint: false });
  });
  $('#p-inner').addEventListener('input', e => {
    const n = getSingleNode(); if (!n || n.type !== 'star' || n.locked) return;
    editOnce('inner'); n.innerRatio = clamp((parseFloat(e.target.value) || 42) / 100, 0.1, 1);
    $('#p-inner-text').textContent = `${Math.round(n.innerRatio * 100)}%`;
    invalidate({ layers: false, props: false, hint: false });
  });
  $('#p-inner').addEventListener('change', endPropEdit);

  /* --- fill type --- */
  $('#fill-type').addEventListener('click', e => {
    const btn = e.target.closest('button'); if (!btn) return;
    const n = singleEditable(); if (!n) return;
    const ft = btn.dataset.ftype; const cur = n.fill ? n.fill.type : 'none';
    if (cur === ft) return;
    pushHistory();
    if (ft === 'none') n.fill = null;
    else if (ft === 'solid') {
      const c = (n.fill && n.fill.stops && n.fill.stops[0] && n.fill.stops[0].color) || lastSolidFill || '#4f7cff';
      n.fill = solid(c);
    } else if (ft === 'linear') {
      n.fill = n.fill && n.fill.type === 'solid'
        ? linear([{ color: n.fill.color || '#6c5ce7' }, { color: '#ff6b9a' }], 90)
        : linear([{ color: '#6c5ce7' }, { color: '#ff6b9a' }], 90);
    }
    endPropEdit(); refreshAll();
  });

  /* --- fill solid --- */
  $('#p-fill-color').addEventListener('input', e => {
    const n = getSingleNode(); if (!n || !n.fill || n.fill.type !== 'solid' || n.locked) return;
    editOnce('fill-color'); n.fill.color = e.target.value; lastSolidFill = e.target.value;
    setVal($('#p-fill-hex'), e.target.value.toUpperCase()); $('#fill-swatch').style.setProperty('--sw', e.target.value);
    $$('#fill-presets .preset').forEach(p => p.classList.toggle('active', p.dataset.color === e.target.value.toLowerCase()));
    invalidate({ layers: false, props: false, hint: false });
  });
  $('#p-fill-color').addEventListener('change', endPropEdit);
  $('#p-fill-hex').addEventListener('change', e => {
    const n = getSingleNode(); if (!n || !n.fill || n.fill.type !== 'solid' || n.locked) return syncProps();
    const c = normHex(e.target.value); if (!c) return syncProps();
    if (c === (n.fill.color || '').toLowerCase()) return syncProps();
    pushHistory(); n.fill.color = c; lastSolidFill = c; invalidate({ layers: false, props: true, hint: false });
  });
  $('#fill-presets').addEventListener('click', e => {
    const b = e.target.closest('.preset'); if (!b) return;
    const n = singleEditable(); if (!n) return;
    const c = b.dataset.color;
    if (n.fill && n.fill.type === 'solid' && (n.fill.color || '').toLowerCase() === c) return;
    pushHistory(); n.fill = solid(c); lastSolidFill = c; refreshAll();
  });

  /* --- gradient --- */
  $('#p-grad-angle-range').addEventListener('input', e => {
    const n = getSingleNode(); if (!n || !n.fill || n.fill.type !== 'linear' || n.locked) return;
    editOnce('grad-angle'); n.fill.angle = clamp(parseFloat(e.target.value) || 0, 0, 360);
    setVal($('#p-grad-angle'), Math.round(n.fill.angle)); $('#grad-preview').style.background = paintCss(n.fill);
    invalidate({ layers: false, props: false, hint: false });
  });
  $('#p-grad-angle-range').addEventListener('change', endPropEdit);
  $('#p-grad-angle').addEventListener('change', e => {
    const n = getSingleNode(); if (!n || !n.fill || n.fill.type !== 'linear' || n.locked) return syncProps();
    const v = parseFloat(e.target.value); if (!isFinite(v)) return syncProps();
    const a = ((v % 360) + 360) % 360;
    if (a === n.fill.angle) return syncProps();
    pushHistory(); n.fill.angle = a; invalidate({ layers: false, props: true, hint: false });
  });
  const gs = $('#grad-stops');
  gs.addEventListener('input', e => {
    const n = getSingleNode(); if (!n || !n.fill || n.fill.type !== 'linear' || n.locked) return;
    const t = e.target, paint = n.fill;
    if (t.dataset.stopColor !== undefined) {
      const i = +t.dataset.stopColor; editOnce('stop-color-' + i);
      paint.stops[i].color = t.value;
      const row = t.closest('.grad-stop');
      const sw = row.querySelector('.swatch-lg'); if (sw) sw.style.setProperty('--sw', t.value);
      const hx = row.querySelector('.hex'); if (hx) hx.value = t.value.toUpperCase();
    } else if (t.dataset.stopOffset !== undefined) {
      const i = +t.dataset.stopOffset; editOnce('stop-off-' + i);
      paint.stops[i].offset = clamp((parseFloat(t.value) || 0) / 100, 0, 1);
    } else return;
    $('#grad-preview').style.background = paintCss(paint);
    invalidate({ layers: false, props: false, hint: false });
  });
  gs.addEventListener('change', e => {
    const n = getSingleNode(); if (!n || !n.fill || n.fill.type !== 'linear' || n.locked) return;
    const t = e.target;
    if (t.dataset.stopHex !== undefined) {
      const i = +t.dataset.stopHex; const c = normHex(t.value);
      endPropEdit();
      if (!c) return syncProps();
      if ((n.fill.stops[i].color || '').toLowerCase() === c) return syncProps();
      pushHistory(); n.fill.stops[i].color = c; refreshAll();
      return;
    }
    endPropEdit();
    if (t.dataset.stopOffset !== undefined) syncProps();
  });
  gs.addEventListener('click', e => {
    const del = e.target.closest('[data-stop-del]'); if (!del || del.disabled) return;
    const n = singleEditable(); if (!n || !n.fill || n.fill.type !== 'linear') return;
    const i = +del.dataset.stopDel;
    if (n.fill.stops.length <= 2) return;
    pushHistory(); n.fill.stops.splice(i, 1); endPropEdit(); refreshAll();
  });
  $('#btn-add-stop').addEventListener('click', () => {
    const n = singleEditable(); if (!n || !n.fill || n.fill.type !== 'linear') return;
    pushHistory();
    const stops = n.fill.stops;
    let maxIdx = 0; for (let i = 1; i < stops.length; i++) if (stops[i].offset > stops[maxIdx].offset) maxIdx = i;
    const newOff = clamp(stops[maxIdx].offset + 0.12, 0.02, 0.98);
    stops.push({ offset: newOff, color: stops[maxIdx].color, opacity: 1 });
    endPropEdit(); refreshAll();
  });

  /* --- stroke --- */
  $('#p-stroke-on').addEventListener('change', e => {
    const n = singleEditable(); if (!n) return;
    pushHistory();
    if (e.target.checked) {
      if (n.stroke && n.stroke.color) n.stroke.width = n.stroke.width > 0 ? n.stroke.width : 2;
      else n.stroke = { color: '#1f2430', width: 2, style: 'solid' };
    } else n.stroke = null;
    refreshAll();
  });
  $('#p-stroke-color').addEventListener('input', e => {
    const n = getSingleNode(); if (!n || n.locked) return;
    editOnce('stroke-color'); const s = ensureStroke(n); s.color = e.target.value;
    setVal($('#p-stroke-hex'), e.target.value.toUpperCase()); $('#stroke-swatch').style.setProperty('--sw', e.target.value);
    invalidate({ layers: false, props: false, hint: false });
  });
  $('#p-stroke-color').addEventListener('change', endPropEdit);
  $('#p-stroke-hex').addEventListener('change', e => {
    const n = getSingleNode(); if (!n || n.locked) return syncProps();
    const c = normHex(e.target.value); if (!c) return syncProps();
    pushHistory(); const s = ensureStroke(n); s.color = c; if (!(s.width > 0)) s.width = 2;
    refreshAll();
  });
  $('#p-stroke-style').addEventListener('change', e => {
    const n = singleEditable(); if (!n) return;
    pushHistory(); const s = ensureStroke(n); s.style = e.target.value; if (!(s.width > 0)) s.width = 2;
    refreshAll();
  });
  $('#p-stroke-width').addEventListener('change', e => {
    const n = singleEditable(); if (!n) return syncProps();
    const v = clamp(parseFloat(e.target.value) || 0, 0, 120);
    pushHistory(); const s = ensureStroke(n); s.width = round(v, 2);
    refreshAll();
  });
  $('#p-stroke-range').addEventListener('input', e => {
    const n = getSingleNode(); if (!n || n.locked) return;
    editOnce('stroke-width'); const s = ensureStroke(n); s.width = round(clamp(parseFloat(e.target.value) || 0, 0, 24), 2);
    setVal($('#p-stroke-width'), s.width); invalidate({ layers: false, props: false, hint: false });
  });
  $('#p-stroke-range').addEventListener('change', endPropEdit);

  /* --- text --- */
  $('#p-font-family').addEventListener('change', e => {
    const n = singleEditable(); if (!n || n.type !== 'text') return;
    pushHistory(); n.fontFamily = e.target.value; syncTextSize(n); reindex(); invalidate({ layers: false, props: true, hint: false });
  });
  onNumChange('#p-font-size', v => {
    const n = singleEditable(); if (!n || n.type !== 'text') return syncProps();
    v = clamp(v, 4, 900);
    if (v === n.fontSize) return syncProps();
    pushHistory(); n.fontSize = round(v, 2); syncTextSize(n); invalidate({ layers: false, props: true, hint: false });
  });
  onNumChange('#p-line-height', v => {
    const n = singleEditable(); if (!n || n.type !== 'text') return syncProps();
    v = clamp(v, 0.5, 4);
    if (v === n.lineHeight) return syncProps();
    pushHistory(); n.lineHeight = round(v, 2); syncTextSize(n); invalidate({ layers: false, props: true, hint: false });
  });
  $('#p-font-weight').addEventListener('change', e => {
    const n = singleEditable(); if (!n || n.type !== 'text') return;
    pushHistory(); n.fontWeight = +e.target.value; syncTextSize(n); invalidate({ layers: false, props: true, hint: false });
  });
  $('#text-align-seg').addEventListener('click', e => {
    const btn = e.target.closest('button'); if (!btn) return;
    const n = singleEditable(); if (!n || n.type !== 'text') return;
    if ((n.align || 'left') === btn.dataset.textAlign) return;
    pushHistory(); n.align = btn.dataset.textAlign; refreshAll();
  });

  /* --- opacity --- */
  $('#p-opacity').addEventListener('input', e => { editOnce('opacity'); applyOpacityValue(parseFloat(e.target.value) || 0); });
  $('#p-opacity').addEventListener('change', endPropEdit);
  $('#p-opacity-num').addEventListener('change', e => {
    const v = parseFloat(e.target.value); if (!isFinite(v)) return syncProps();
    if (!opacityTargets().length) return syncProps();
    pushHistory(); applyOpacityValue(v); invalidate({ layers: false, props: true, hint: false });
  });

  /* --- shadow --- */
  $('#p-shadow-on').addEventListener('change', e => {
    const n = singleEditable(); if (!n) return;
    pushHistory();
    if (e.target.checked) ensureShadow(n); else if (n.shadow) n.shadow.enabled = false;
    refreshAll();
  });
  onNumChange('#p-shadow-x', v => { const n = singleEditable(); if (!n) return syncProps(); pushHistory(); ensureShadow(n).x = round(v, 2); invalidate({ layers: false, props: true, hint: false }); });
  onNumChange('#p-shadow-y', v => { const n = singleEditable(); if (!n) return syncProps(); pushHistory(); ensureShadow(n).y = round(v, 2); invalidate({ layers: false, props: true, hint: false }); });
  onNumChange('#p-shadow-blur', v => { const n = singleEditable(); if (!n) return syncProps(); pushHistory(); ensureShadow(n).blur = round(clamp(v, 0, 400), 2); invalidate({ layers: false, props: true, hint: false }); });
  onNumChange('#p-shadow-opacity', v => { const n = singleEditable(); if (!n) return syncProps(); pushHistory(); ensureShadow(n).opacity = round(clamp(v, 0, 100) / 100, 3); invalidate({ layers: false, props: true, hint: false }); });
  $('#p-shadow-color').addEventListener('input', e => {
    const n = getSingleNode(); if (!n || n.locked) return;
    editOnce('shadow-color'); ensureShadow(n).color = e.target.value;
    setVal($('#p-shadow-hex'), e.target.value.toUpperCase()); $('#shadow-swatch').style.setProperty('--sw', e.target.value);
    invalidate({ layers: false, props: false, hint: false });
  });
  $('#p-shadow-color').addEventListener('change', endPropEdit);
  $('#p-shadow-hex').addEventListener('change', e => {
    const n = getSingleNode(); if (!n || n.locked) return syncProps();
    const c = normHex(e.target.value); if (!c) return syncProps();
    pushHistory(); ensureShadow(n).color = c; refreshAll();
  });
}

/* ============================ key handling ============================ */
function getSingleNode() {
  const nodes = getSelNodes();
  return nodes.length === 1 ? nodes[0] : null;
}
function isTypingTarget(t) {
  if (!t) return false;
  if (t.id === 'text-editor') return true;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
}
const TOOL_KEYS = { v: 'select', f: 'frame', r: 'rect', o: 'ellipse', s: 'star', l: 'line', p: 'pen', t: 'text' };
function onKeyDown(e) {
  if (isTypingTarget(e.target)) return;
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key;
  const lower = key.length === 1 ? key.toLowerCase() : key;
  if (key === ' ' || e.code === 'Space') {
    e.preventDefault();
    if (!ui.spaceDown) { ui.spaceDown = true; $('#stage').style.cursor = 'grab'; }
    return;
  }
  if (mod) {
    if (lower === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (lower === 'y') { e.preventDefault(); redo(); return; }
    if (lower === 'g') { e.preventDefault(); if (e.shiftKey) ungroupSelection(); else groupSelection(); return; }
    if (lower === 'c') { e.preventDefault(); copySelection(); return; }
    if (lower === 'x') { e.preventDefault(); cutSelection(); return; }
    if (lower === 'v') { e.preventDefault(); pasteClipboard(); return; }
    if (lower === 'd') { e.preventDefault(); duplicateSelection(); return; }
    if (lower === 'a') { e.preventDefault(); selectAllTop(); return; }
    if (lower === '0') { e.preventDefault(); fitAll(); return; }
    if (lower === '1') { e.preventDefault(); resetZoom100(); return; }
    if (lower === '=' || lower === '+') { e.preventDefault(); zoomBy(1.25); return; }
    if (lower === '-') { e.preventDefault(); zoomBy(0.8); return; }
    if (lower === 's') { e.preventDefault(); showToast('已保存至本地草稿（自动保存已开启）'); return; }
    return;
  }
  if (key === 'Escape') {
    e.preventDefault();
    if (ui.drawing && ui.drawing.tool === 'pen') { finishPen(false); return; }
    if (ui.drawing) { ui.drawing = null; ui.interaction = null; invalidate({ layers: false, props: false, hint: true }); return; }
    if (ui.editing) { ui.editing = null; refreshAll(); return; }
    if (ui.selection.length) { ui.selection = []; refreshAll(); return; }
    return;
  }
  if (key === 'Enter') {
    if (ui.drawing && ui.drawing.tool === 'pen') { e.preventDefault(); finishPen(false); return; }
    if (ui.tool === 'select' && ui.selection.length === 1 && !ui.editing) {
      const n = getNode(ui.selection[0]);
      if (n && n.type === 'path') { e.preventDefault(); enterNodeEdit(n.id); return; }
      if (n && n.type === 'text') { e.preventDefault(); armHistory(); beginTextEditor(n.id, false); refreshAll(); return; }
    }
    return;
  }
  if (key === 'Delete' || key === 'Backspace') {
    e.preventDefault();
    if (ui.editing && ui.editing.anchorIndex >= 0) { deleteEditingAnchor(); return; }
    if (ui.editing) return;
    deleteSelection();
    return;
  }
  if (key.startsWith('Arrow')) {
    if (!ui.selection.length || ui.editing) return;
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    let dx = 0, dy = 0;
    if (key === 'ArrowLeft') dx = -step; else if (key === 'ArrowRight') dx = step;
    else if (key === 'ArrowUp') dy = -step; else if (key === 'ArrowDown') dy = step;
    nudgeSelection(dx, dy);
    return;
  }
  if (TOOL_KEYS[lower] && !e.altKey) { e.preventDefault(); setTool(TOOL_KEYS[lower]); return; }
}
function onKeyUp(e) {
  if (e.code === 'Space' || e.key === ' ') {
    if (ui.spaceDown) {
      ui.spaceDown = false;
      if (!ui.interaction) $('#stage').style.cursor = ui.tool === 'select' ? 'default' : ui.tool === 'text' ? 'text' : 'crosshair';
    }
  }
}

/* ---------------- double click on canvas ---------------- */
function onStageDoubleClick(e) {
  if (ui.tool !== 'select') return;
  const el = document.elementFromPoint(e.clientX, e.clientY);
  const g = el && el.closest ? el.closest('[data-id]') : null;
  if (!g) return;
  const rawId = g.dataset.id; const raw = getNode(rawId);
  if (!raw || raw.locked) return;
  if (raw.type === 'path') { enterNodeEdit(rawId); return; }
  if (raw.type === 'text') { ui.selection = [rawId]; armHistory(); beginTextEditor(rawId, false); refreshAll(); return; }
  let target = raw, cur = getEntry(rawId), topGroup = null;
  while (cur && cur.parent) { if (cur.parent.type === 'group') topGroup = cur.parent; cur = getEntry(cur.parent.id); }
  if (topGroup && ui.selection.includes(topGroup.id)) target = childOnPath(topGroup.id, rawId) || raw;
  ui.selection = [target.id]; ui.editing = null;
  refreshAll();
}

/* ============================ bindings & init ============================ */
function bindUI() {
  buildPresets();
  const scene = $('#scene'), stage = $('#stage');
  scene.addEventListener('pointerdown', onStagePointerDown);
  scene.addEventListener('dblclick', onStageDoubleClick);
  stage.addEventListener('wheel', onWheel, { passive: false });
  stage.addEventListener('contextmenu', e => e.preventDefault());
  stage.addEventListener('auxclick', e => e.preventDefault());
  window.addEventListener('pointermove', onWindowPointerMove);
  window.addEventListener('pointerup', e => { onWindowPointerUp(e); endPropEdit(); });
  window.addEventListener('pointercancel', onWindowPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { ui.spaceDown = false; endPropEdit(); });
  document.addEventListener('focusout', e => { if (e.target && e.target.closest && e.target.closest('#right-panel')) endPropEdit(); });

  // tools
  $$('.tool-btn').forEach(btn => btn.addEventListener('click', () => setTool(btn.dataset.tool)));
  // topbar
  $('#btn-undo').addEventListener('click', undo);
  $('#btn-redo').addEventListener('click', redo);
  $('#btn-export-svg').addEventListener('click', () => { endPropEdit(); exportSVGFile(); });
  $('#btn-export-png').addEventListener('click', () => { endPropEdit(); exportPNGFile(); });
  // zoom pill
  $('#zoom-out').addEventListener('click', () => zoomBy(0.8));
  $('#zoom-in').addEventListener('click', () => zoomBy(1.25));
  $('#zoom-label').addEventListener('click', resetZoom100);
  $('#zoom-fit').addEventListener('click', () => fitAll());
  // layers
  const tree = $('#layers-tree');
  tree.addEventListener('pointerdown', onLayersPointerDown);
  tree.addEventListener('dblclick', onLayersDblClick);
  tree.addEventListener('keydown', onLayersKeyDown);
  tree.addEventListener('focusout', onLayersFocusOut);
  $('#btn-fold-all').addEventListener('click', () => {
    reindex();
    const containers = []; walkNodes(n => { if (hasChildren(n)) containers.push(n.id); });
    if (ui.collapsed.size === 0) ui.collapsed = new Set(containers); else ui.collapsed = new Set();
    renderLayers();
  });
  // properties
  $$('#right-panel input.hex').forEach(el => el.addEventListener('focus', () => el.select()));
  $$('#right-panel input.num').forEach(el => el.addEventListener('focus', () => el.select()));
  bindPropertyEvents();
  // text editor
  const ta = $('#text-editor');
  ta.setAttribute('wrap', 'off');
  ta.addEventListener('input', onTextEditorInput);
  ta.addEventListener('keydown', onTextEditorKeyDown);
  ta.addEventListener('blur', () => { if (ui.textEdit) closeTextEditor(); });
}

function initApp() {
  buildPresets();
  if (!loadInitialDoc()) buildDemoDoc();
  reindex();
  setViewImmediate(1, 0, 0);
  fitAll(true);
  bindUI();
  refreshAll();
  updateHistoryButtons();

  window.__mf = {
    getDoc: () => deepClone(doc),
    getSelection: () => [...ui.selection],
    getTool: () => ui.tool,
    getView: () => ({ zoom: view.zoom, tx: view.tx, ty: view.ty, targetZoom: view.tzoom }),
    getGuides: () => deepClone(ui.guides),
    getEditing: () => (ui.editing ? { ...ui.editing } : null),
    getTextEdit: () => (ui.textEdit ? { ...ui.textEdit } : null),
    getDrawing: () => (ui.drawing ? deepClone(ui.drawing) : null),
    getHistory: () => ({ undo: history.undo.length, redo: history.redo.length }),
    getUi: () => ({ hoverId: ui.hoverId, spaceDown: ui.spaceDown, dimBadge: ui.dimBadge ? { ...ui.dimBadge } : null }),
    worldToScreen: (x, y) => worldToScreen(x, y),
    screenToWorld: (x, y) => screenToWorld(x, y),
    getNodeWorldBox: (id) => { const n = getNode(id); return n ? worldAABB(n) : null; },
    getSelectionFrame: () => { const f = getSelectionFrame(); if (!f) return null; return { singleId: f.single ? f.single.id : null, handles: (f.handles || []).map(h => ({ id: h.id, x: h.x, y: h.y })), rot: f.rot ? { x: f.rot.x, y: f.rot.y } : null, screenBox: f.screenBox || null }; },
    exportSVG: () => buildExportSVG(),
    findByName: (name) => { let out = null; walkNodes(n => { if (n.name === name) out = n; }); return out ? deepClone(out) : null; },
    resetDemo: () => {
      try { localStorage.removeItem(AUTOSAVE_KEY); } catch (e) { /* ignore */ }
      buildDemoDoc();
      ui.selection = []; ui.editing = null; ui.textEdit = null; ui.drawing = null; ui.interaction = null; ui.guides = []; ui.collapsed = new Set();
      history.undo = []; history.redo = []; armedSnap = null;
      setViewImmediate(1, 0, 0); fitAll(true); refreshAll(); updateHistoryButtons();
    }
  };
}