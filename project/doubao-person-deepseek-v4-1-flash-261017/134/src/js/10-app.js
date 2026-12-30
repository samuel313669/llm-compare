/* ============================================================
   10 · App bootstrap, toolbar, thumbnails, canvas scaling, chrome
   ============================================================ */
'use strict';

function el(id) { return document.getElementById(id); }

const renderThumbsDebounced = U.debounce(function () { renderThumbs(); }, 240);

const INSERT_DEFS = [
  { kind: 'text', label: '文本', icon: 'text', title: '插入富文本标题 / 正文' },
  { kind: 'kpi', label: 'KPI', icon: 'kpi', title: '插入大号数字 KPI 卡片' },
  { kind: 'chart', label: '图表', icon: 'chart', title: '插入真数据驱动交互图表' },
  { kind: 'code', label: '代码', icon: 'code', title: '插入语法高亮代码块' },
  { kind: 'shape', label: '形状', icon: 'shape', title: '插入几何形状（可在检查器切换类型）' },
  { kind: 'connector', label: '箭头', icon: 'arrow', title: '插入连接箭头（可在检查器切换样式）' }
];
const ALIGN_DEFS = [
  { kind: 'left', icon: 'align-left', title: '左对齐' },
  { kind: 'hcenter', icon: 'align-hcenter', title: '水平居中' },
  { kind: 'right', icon: 'align-right', title: '右对齐' },
  { kind: 'top', icon: 'align-top', title: '顶对齐' },
  { kind: 'vcenter', icon: 'align-vcenter', title: '垂直居中' },
  { kind: 'bottom', icon: 'align-bottom', title: '底对齐' },
  { kind: 'disth', icon: 'dist-h', title: '水平等距分布' },
  { kind: 'distv', icon: 'dist-v', title: '垂直等距分布' }
];
const LAYER_DEFS = [
  { kind: 'front', icon: 'front', title: '置于顶层' },
  { kind: 'forward', icon: 'forward', title: '上移一层' },
  { kind: 'backward', icon: 'backward', title: '下移一层' },
  { kind: 'back', icon: 'back', title: '置于底层' }
];

/* ---------------- Toolbar ---------------- */
function initToolbars() {
  el('btnUndo').innerHTML = U.icon('undo');
  el('btnRedo').innerHTML = U.icon('redo');
  el('btnReset').innerHTML = U.icon('reset', 15);
  el('btnImport').innerHTML = U.icon('upload', 15) + '<span>导入</span>';
  el('btnExportJson').innerHTML = U.icon('download', 15) + '<span>导出 JSON</span>';
  el('btnExportPng').innerHTML = U.icon('image', 15) + '<span>导出 PNG</span>';
  el('btnPlay').innerHTML = U.icon('play', 13) + '<span>播放演示</span><kbd>F5</kbd>';
  el('btnAddBlank').innerHTML = U.icon('plus', 13) + '<span>空白页</span>';
  el('btnAddTemplate').innerHTML = U.icon('sparkles', 13) + '<span>模板页</span>';
  el('btnSnap').innerHTML = U.icon('snap', 13) + '<span>吸附</span>';

  el('insertTools').innerHTML = INSERT_DEFS.map(function (d) {
    return '<button class="tool-btn" data-insert="' + d.kind + '" title="' + d.title + '">' + U.icon(d.icon, 14) + '<span>' + d.label + '</span></button>';
  }).join('');
  el('alignTools').innerHTML = ALIGN_DEFS.map(function (d) {
    return '<button class="tool-btn icon-only" data-align="' + d.kind + '" title="' + d.title + '">' + U.icon(d.icon, 15) + '</button>';
  }).join('');
  el('layerTools').innerHTML = LAYER_DEFS.map(function (d) {
    return '<button class="tool-btn icon-only" data-layer="' + d.kind + '" title="' + d.title + '">' + U.icon(d.icon, 15) + '</button>';
  }).join('');

  el('insertTools').addEventListener('click', function (ev) {
    const btn = ev.target.closest('[data-insert]');
    if (btn && typeof insertElementByKind === 'function') insertElementByKind(btn.dataset.insert);
  });
  el('alignTools').addEventListener('click', function (ev) {
    const btn = ev.target.closest('[data-align]');
    if (btn && typeof alignSelection === 'function') alignSelection(btn.dataset.align);
  });
  el('layerTools').addEventListener('click', function (ev) {
    const btn = ev.target.closest('[data-layer]');
    if (btn && typeof changeLayer === 'function') changeLayer(btn.dataset.layer);
  });
  el('btnSnap').addEventListener('click', function () {
    S.snapOn = !S.snapOn;
    el('btnSnap').classList.toggle('active', S.snapOn);
    showToast(S.snapOn ? '已开启网格与智能对齐吸附' : '已关闭吸附（自由移动）');
  });
}

/* ---------------- Thumbnails ---------------- */
function renderThumbs() {
  const list = el('thumbList');
  if (!list) return;
  list.innerHTML = '';
  S.deck.slides.forEach(function (slide, i) {
    const item = document.createElement('div');
    item.className = 'thumb-item' + (slide.id === S.currentSlideId ? ' active' : '');
    item.dataset.slideId = slide.id;
    item.draggable = true;
    const frame = document.createElement('div');
    frame.className = 'thumb-frame';
    const idx = document.createElement('span');
    idx.className = 'thumb-index';
    idx.textContent = (i + 1 < 10 ? '0' : '') + (i + 1);
    const tc = document.createElement('div');
    tc.className = 'thumb-canvas';
    tc.appendChild(renderSlideDOM(slide, { mode: 'thumb' }));
    frame.appendChild(tc);
    frame.appendChild(idx);
    const name = document.createElement('div');
    name.className = 'thumb-name';
    name.textContent = slide.name;
    const actions = document.createElement('div');
    actions.className = 'thumb-actions';
    actions.innerHTML = '<button class="thumb-act" data-thumb-act="dup" title="复制页面">' + U.icon('copy', 12) + '</button>' +
      '<button class="thumb-act danger" data-thumb-act="del" title="删除页面">' + U.icon('trash', 12) + '</button>';
    item.appendChild(frame);
    item.appendChild(name);
    item.appendChild(actions);
    list.appendChild(item);
  });
  el('slideCount').textContent = String(S.deck.slides.length);
  fitMiniScales(list);
  requestAnimationFrame(function () { fitMiniScales(list); });
  if (typeof bindThumbEvents === 'function') bindThumbEvents();
}

function bindThumbEvents() {
  const list = el('thumbList');
  if (!list) return;
  list.querySelectorAll('.thumb-item').forEach(function (item) {
    item.addEventListener('click', function (ev) {
      const act = ev.target.closest('[data-thumb-act]');
      if (act) {
        ev.stopPropagation();
        S.currentSlideId = item.dataset.slideId;
        S.selection = [];
        if (act.dataset.thumbAct === 'dup') duplicateSlide();
        else deleteSlide();
        return;
      }
      switchSlide(item.dataset.slideId);
    });
  });
  if (typeof bindThumbDnD === 'function') bindThumbDnD(list);
}

function fitMiniScales(root) {
  (root || document).querySelectorAll('.thumb-canvas').forEach(function (tc) {
    const host = tc.parentElement;
    if (!host) return;
    const w = host.clientWidth;
    if (!w) return;
    tc.style.transform = 'scale(' + (w / STAGE_W) + ')';
  });
}

/* ---------------- Canvas ---------------- */
function renderCanvas() {
  const host = el('canvasHost');
  if (!host) return;
  if (S._inline) S._inline = null;
  S.editingId = null;
  if (S.chartTweens && S.chartTweens.size) {
    S.chartTweens.forEach(function (t) {
      t.cancelled = true;
      if (t.raf) cancelAnimationFrame(t.raf);
    });
    S.chartTweens.clear();
  }
  const slide = currentSlide();
  host.innerHTML = '';
  host.appendChild(renderSlideDOM(slide, { mode: 'edit' }));
  fitCanvas();
  if (typeof renderOverlay === 'function') renderOverlay();
}

function fitCanvas() {
  const vp = el('stageViewport');
  if (!vp) return;
  const rect = vp.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const scale = Math.max(0.15, Math.min((rect.width - 56) / STAGE_W, (rect.height - 44) / STAGE_H));
  S.scale = scale;
  const frame = el('canvasFrame');
  frame.style.width = Math.round(STAGE_W * scale) + 'px';
  frame.style.height = Math.round(STAGE_H * scale) + 'px';
  el('canvasHost').style.transform = 'scale(' + scale + ')';
  el('canvasOverlay').style.transform = 'scale(' + scale + ')';
  el('zoomBadge').textContent = Math.round(scale * 100) + '%';
}

function syncToolbarState() {
  const hasSel = S.selection.length > 0;
  document.querySelectorAll('#alignTools button').forEach(function (b) {
    b.disabled = !hasSel || (b.dataset.align.indexOf('dist') === 0 && S.selection.length < 3);
  });
  document.querySelectorAll('#layerTools button').forEach(function (b) { b.disabled = !hasSel; });
}

/* ---------------- Full render ---------------- */
function renderAll() {
  renderThumbs();
  renderCanvas();
  renderInspector();
  syncTopbar();
}

function syncTopbar() {
  if (!S.deck) return;
  const titleInput = el('deckTitleInput');
  if (titleInput && document.activeElement !== titleInput) titleInput.value = S.deck.meta.title;
  const btnUndo = el('btnUndo'), btnRedo = el('btnRedo');
  if (btnUndo) btnUndo.disabled = !S.history.undo.length;
  if (btnRedo) btnRedo.disabled = !S.history.redo.length;
  document.querySelectorAll('#themeSwitch .theme-btn').forEach(function (b) {
    b.classList.toggle('active', b.dataset.theme === S.deck.meta.theme);
  });
  const pdt = el('presentDeckTitle');
  if (pdt) pdt.textContent = S.deck.meta.title;
  const ptt = el('presentPageTotal');
  if (ptt) ptt.textContent = (S.deck.slides.length < 10 ? '0' : '') + S.deck.slides.length;
  syncToolbarState();
}

/* ---------------- Toast ---------------- */
function showToast(msg, isError) {
  const wrap = el('toastWrap');
  if (!wrap) return;
  const t = document.createElement('div');
  t.className = 'toast' + (isError ? ' error' : '');
  t.innerHTML = U.icon(isError ? 'alert' : 'check', 14) + '<span>' + U.esc(msg) + '</span>';
  while (wrap.children.length >= 2) wrap.removeChild(wrap.firstChild);
  wrap.appendChild(t);
  setTimeout(function () {
    t.style.transition = 'opacity .25s, transform .25s';
    t.style.opacity = '0';
    t.style.transform = 'translateY(8px)';
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 280);
  }, 2200);
}

/* ---------------- Navigation & CRUD ---------------- */
function switchSlide(id) {
  if (!S.deck.slides.some(function (s) { return s.id === id; })) return;
  S._lastClick = null;
  if (S.currentSlideId === id && !S.editingId) { if (typeof renderOverlay === 'function') renderOverlay(); return; }
  S.currentSlideId = id;
  S.selection = [];
  S.editingId = null;
  S._inline = null;
  renderAll();
}

function addBlankSlide() {
  const idx = currentSlideIndex();
  const slide = makeSlide({ name: '空白页', bg: 'paper', transition: 'fade', transitionDuration: 700, elements: [] });
  S.deck.slides.splice(idx + 1, 0, slide);
  S.currentSlideId = slide.id;
  S.selection = [];
  commitState();
  renderAll();
  showToast('已新建空白页');
}

function duplicateSlide() {
  const src = currentSlide();
  const idx = currentSlideIndex();
  const copy = U.clone(src);
  copy.id = U.uid('slide');
  copy.name = src.name + ' 副本';
  copy.elements = (copy.elements || []).map(function (e) {
    e.id = U.uid(e.type || 'el');
    return e;
  });
  S.deck.slides.splice(idx + 1, 0, copy);
  S.currentSlideId = copy.id;
  S.selection = [];
  commitState();
  renderAll();
  showToast('已复制页面');
}

function deleteSlide() {
  if (S.deck.slides.length <= 1) { showToast('至少保留一页，无法删除', true); return; }
  const idx = currentSlideIndex();
  S.deck.slides.splice(idx, 1);
  const nextIdx = Math.min(idx, S.deck.slides.length - 1);
  S.currentSlideId = S.deck.slides[nextIdx].id;
  S.selection = [];
  S.editingId = null;
  commitState();
  renderAll();
  showToast('已删除页面');
}

function setTheme(themeId) {
  if (!THEMES[themeId]) return;
  S.deck.meta.theme = themeId;
  applyTheme(themeId);
  commitState();
  renderAll();
  showToast('已切换全套主题：' + THEMES[themeId].name);
}

/* ---------------- Global events ---------------- */
function bindGlobalEvents() {
  document.querySelectorAll('#themeSwitch .theme-btn').forEach(function (btn) {
    btn.addEventListener('click', function () { setTheme(btn.dataset.theme); });
  });
  const titleInput = el('deckTitleInput');
  titleInput.addEventListener('input', function () {
    S.deck.meta.title = titleInput.value.trim() || '未命名演示文稿';
    scheduleCommit();
    const pdt = el('presentDeckTitle');
    if (pdt) pdt.textContent = S.deck.meta.title;
  });
  el('btnUndo').addEventListener('click', function () { if (undoState()) showToast('已撤销'); });
  el('btnRedo').addEventListener('click', function () { if (redoState()) showToast('已重做'); });
  el('btnReset').addEventListener('click', function () { if (typeof resetToSampleDeck === 'function') resetToSampleDeck(); });
  el('btnAddBlank').addEventListener('click', addBlankSlide);
  el('btnAddTemplate').addEventListener('click', function (ev) {
    if (typeof toggleTemplateMenu === 'function') toggleTemplateMenu(ev);
  });
  if (typeof renderTemplateMenu === 'function') renderTemplateMenu();
  document.addEventListener('pointerdown', function (ev) {
    if (typeof closeTemplateMenu !== 'function') return;
    const menu = el('templateMenu');
    if (!menu || menu.classList.contains('hidden')) return;
    if (ev.target.closest('#templateMenu') || ev.target.closest('#btnAddTemplate')) return;
    closeTemplateMenu();
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && typeof closeTemplateMenu === 'function') closeTemplateMenu();
  });
  el('btnPlay').addEventListener('click', function () { if (typeof enterPresentation === 'function') enterPresentation(); });
  el('btnExportJson').addEventListener('click', function () { if (typeof exportDeckJSON === 'function') exportDeckJSON(); });
  el('btnExportPng').addEventListener('click', function () { if (typeof exportCurrentPNG === 'function') exportCurrentPNG(); });
  el('btnImport').addEventListener('click', function () { el('importFile').click(); });
  el('importFile').addEventListener('change', function (ev) {
    if (typeof importDeckJSON === 'function') importDeckJSON(ev.target.files && ev.target.files[0]);
  });
  if (typeof bindThumbEvents === 'function') { /* bound by renderThumbs */ }

  window.addEventListener('resize', function () {
    fitCanvas();
    fitMiniScales(el('thumbList'));
    if (typeof fitPresentStage === 'function') fitPresentStage();
  });
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(function () { fitCanvas(); });
    ro.observe(el('stageViewport'));
  }
  if (typeof bindEditorEvents === 'function') bindEditorEvents();
  if (typeof bindGlobalEditorKeys === 'function') bindGlobalEditorKeys();
  if (typeof bindPresentationKeys === 'function') bindPresentationKeys();
}

/* ---------------- Boot ---------------- */
function boot() {
  let deck = null;
  try { deck = loadSavedDeck(); } catch (err) { deck = null; }
  if (!deck) deck = buildSampleDeck();
  S.deck = normalizeDeck(deck) || buildSampleDeck();
  S.currentSlideId = S.deck.slides[0].id;
  applyTheme(S.deck.meta.theme || 'swiss');
  initToolbars();
  bindGlobalEvents();
  renderAll();
  initHistoryBaseline();
  setSaveStatus('saved', '已自动保存');
  requestAnimationFrame(function () { fitCanvas(); fitMiniScales(el('thumbList')); });
  window.SlideCraft = {
    S: S,
    getDeck: function () { return S.deck; },
    switchSlide: switchSlide,
    undo: undoState,
    redo: redoState,
    undoState: undoState,
    redoState: redoState,
    commitState: commitState,
    insertElementByKind: typeof insertElementByKind === 'function' ? insertElementByKind : null,
    addTemplateSlide: typeof addTemplateSlide === 'function' ? addTemplateSlide : null,
    renderSlideToCanvas: typeof renderSlideToCanvas === 'function' ? renderSlideToCanvas : null,
    exportDeckJSON: typeof exportDeckJSON === 'function' ? exportDeckJSON : null,
    importDeckObject: typeof importDeckObject === 'function' ? importDeckObject : null,
    resetToSampleDeck: typeof resetToSampleDeck === 'function' ? resetToSampleDeck : null
  };
  if (typeof PS !== 'undefined') {
    window.SlideCraft.present = {
      enter: enterPresentation,
      exit: exitPresentation,
      go: goToSlide,
      state: PS
    };
  }
  window.__SLIDECRAFT_READY__ = true;
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();