/* ============================================================
   04 · State, snapshot history (undo/redo), autosave, validation
   ============================================================ */
'use strict';

const S = {
  deck: null,
  currentSlideId: null,
  selection: [],          // element ids on current slide
  editingId: null,        // inline text editing element id
  snapOn: true,
  scale: 1,
  history: { undo: [], redo: [], last: '', timer: null, max: 80 },
  chartTweens: new Map(),
  saveTimer: null,
  skipSave: false
};

function currentSlide() {
  if (!S.deck) return null;
  for (let i = 0; i < S.deck.slides.length; i++) {
    if (S.deck.slides[i].id === S.currentSlideId) return S.deck.slides[i];
  }
  S.currentSlideId = S.deck.slides[0].id;
  return S.deck.slides[0];
}
function currentSlideIndex() {
  if (!S.deck) return 0;
  const idx = S.deck.slides.findIndex(function (s) { return s.id === S.currentSlideId; });
  return idx < 0 ? 0 : idx;
}
function findElement(id) {
  const sl = currentSlide();
  if (!sl || !id) return null;
  return sl.elements.find(function (e) { return e.id === id; }) || null;
}
function selectedElements() {
  const sl = currentSlide();
  if (!sl) return [];
  return S.selection.map(function (id) { return sl.elements.find(function (e) { return e.id === id; }); }).filter(Boolean);
}

/* ---------------- Serialization & history ---------------- */
function serializeDeck() {
  return JSON.stringify({ meta: S.deck.meta, slides: S.deck.slides });
}
function initHistoryBaseline() {
  S.history.undo = [];
  S.history.redo = [];
  S.history.last = serializeDeck();
  syncTopbar();
}
function commitState() {
  if (!S.deck) return false;
  const snap = serializeDeck();
  if (snap === S.history.last) { syncTopbar(); return false; }
  S.history.undo.push(S.history.last);
  if (S.history.undo.length > S.history.max) S.history.undo.shift();
  S.history.redo.length = 0;
  S.history.last = snap;
  syncTopbar();
  scheduleSave();
  return true;
}
function scheduleCommit() {
  if (S.history.timer) clearTimeout(S.history.timer);
  S.history.timer = setTimeout(function () {
    S.history.timer = null;
    commitState();
  }, 420);
}
function flushPendingCommit() {
  if (S.history.timer) {
    clearTimeout(S.history.timer);
    S.history.timer = null;
    commitState();
  }
}
function applySnapshot(snap) {
  const data = JSON.parse(snap);
  S.deck.meta = data.meta;
  S.deck.slides = data.slides;
  applyTheme(S.deck.meta.theme || 'swiss');
  if (!S.deck.slides.some(function (s) { return s.id === S.currentSlideId; })) {
    S.currentSlideId = S.deck.slides[0].id;
  }
  S.editingId = null;
  const sl = currentSlide();
  S.selection = S.selection.filter(function (id) { return sl.elements.some(function (e) { return e.id === id; }); });
}
function undoState() {
  flushPendingCommit();
  if (!S.history.undo.length) return false;
  S.history.redo.push(S.history.last);
  S.history.last = S.history.undo.pop();
  applySnapshot(S.history.last);
  renderAll();
  scheduleSave();
  return true;
}
function redoState() {
  flushPendingCommit();
  if (!S.history.redo.length) return false;
  S.history.undo.push(S.history.last);
  S.history.last = S.history.redo.pop();
  applySnapshot(S.history.last);
  renderAll();
  scheduleSave();
  return true;
}

/* ---------------- Autosave (localStorage) ---------------- */
function setSaveStatus(mode, text) {
  const el = document.getElementById('saveStatus');
  if (!el) return;
  el.classList.toggle('saving', mode === 'saving');
  const label = el.lastChild;
  if (label && label.nodeType === 3) label.textContent = text;
}
function saveDeckNow() {
  if (!S.deck || S.skipSave) return;
  try {
    S.deck.meta.updatedAt = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(S.deck));
    setSaveStatus('saved', '已自动保存');
  } catch (err) {
    setSaveStatus('saved', '本地存储不可用');
  }
}
function scheduleSave() {
  if (!S.deck || S.skipSave) return;
  setSaveStatus('saving', '保存中…');
  if (S.saveTimer) clearTimeout(S.saveTimer);
  S.saveTimer = setTimeout(function () {
    S.saveTimer = null;
    saveDeckNow();
  }, 320);
}

/* ---------------- Validation / normalization ---------------- */
const VALID_ELEMENT_TYPES = ['text', 'kpi', 'chart', 'code', 'shape'];
const VALID_TRANSITIONS = ['none', 'fade', 'push', 'zoom', 'magic'];
const VALID_BG = ['paper', 'surface', 'surface2', 'hero', 'ink', 'accent'];

function normalizeElement(raw) {
  if (!raw || typeof raw !== 'object' || VALID_ELEMENT_TYPES.indexOf(raw.type) === -1) return null;
  let base;
  if (raw.type === 'text') base = makeText(raw);
  else if (raw.type === 'kpi') base = makeKpi(raw);
  else if (raw.type === 'chart') base = makeChart(raw);
  else if (raw.type === 'code') base = makeCode(raw);
  else base = makeShape(raw);
  base.id = typeof raw.id === 'string' && raw.id ? raw.id : base.id;
  base.x = Number.isFinite(Number(raw.x)) ? Number(raw.x) : 120;
  base.y = Number.isFinite(Number(raw.y)) ? Number(raw.y) : 120;
  base.w = Math.max(8, Number.isFinite(Number(raw.w)) ? Number(raw.w) : base.w);
  base.h = Math.max(8, Number.isFinite(Number(raw.h)) ? Number(raw.h) : base.h);
  base.opacity = U.clamp(Number.isFinite(Number(raw.opacity)) ? Number(raw.opacity) : 1, 0, 1);
  base.step = Math.max(0, Math.round(Number(raw.step) || 0));
  return base;
}
function normalizeSlide(raw, idx) {
  if (!raw || typeof raw !== 'object') return null;
  const slide = makeSlide({
    id: typeof raw.id === 'string' && raw.id ? raw.id : U.uid('slide'),
    name: String(raw.name || ('第 ' + (idx + 1) + ' 页')),
    bg: VALID_BG.indexOf(raw.bg) !== -1 ? raw.bg : 'paper',
    transition: VALID_TRANSITIONS.indexOf(raw.transition) !== -1 ? raw.transition : 'fade',
    transitionDuration: U.clamp(Number(raw.transitionDuration) || 700, 150, 3000),
    notes: String(raw.notes || '')
  });
  if (Array.isArray(raw.elements)) {
    slide.elements = raw.elements.map(normalizeElement).filter(Boolean);
  }
  return slide;
}
function normalizeDeck(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.slides) || !raw.slides.length) return null;
  const slides = raw.slides.map(normalizeSlide).filter(Boolean);
  if (!slides.length) return null;
  const meta = raw.meta && typeof raw.meta === 'object' ? raw.meta : {};
  return {
    meta: {
      title: String(meta.title || '未命名演示文稿'),
      theme: THEMES[meta.theme] ? meta.theme : 'swiss',
      version: 1,
      updatedAt: Date.now()
    },
    slides: slides
  };
}
function loadSavedDeck() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return normalizeDeck(JSON.parse(raw));
  } catch (err) {
    return null;
  }
}