"use strict";

const BUILTIN = buildBuiltinGlyphs();

const STATE = {
  masters: {},
  defaults: {},
  glyphOrder: [],
  activeKey: "R",
  axes: { weight: 400, width: 100, slant: 0 },
  fillRule: "nonzero",
  viewMode: "handles",
  snap: false,
  showComb: false,
  showExtrema: true,
  showWinding: true,
  overlay: false,
  theme: "light",
  selected: new Set(),
  hover: null,
  undoStack: [],
  redoStack: [],
  kerning: { AV: -80, AT: -60, To: -40, Ta: -36, PA: -50, LT: -70, Ro: -20, ge: -10, VA: -70, Yo: -40 },
  activeKernPair: "AV",
  kernText: "AV",
  sampleText: "RAGE\nTYPE\ngorge\nHamburgefonstiv\nAVATAR To Ta",
  breathing: false,
  breathT: 0,
  drag: null,
  pointerFont: { x: 0, y: 0 },
  variantSeq: 1,
};

function resetLibrary() {
  STATE.masters = {};
  STATE.defaults = {};
  STATE.glyphOrder = BUILTIN.order.slice();
  for (const key of STATE.glyphOrder) {
    STATE.masters[key] = cloneGlyph(BUILTIN.glyphs[key]);
    STATE.defaults[key] = cloneGlyph(BUILTIN.glyphs[key]);
  }
}

function currentMaster() {
  return STATE.masters[STATE.activeKey];
}

function currentDisplayGlyph() {
  const master = currentMaster();
  if (!master) return makeNotdef();
  return interpolateGlyph(master, STATE.axes);
}

function glyphByChar(ch) {
  if (STATE.masters[ch]) return interpolateGlyph(STATE.masters[ch], STATE.axes);
  if (ch === " ") return interpolateGlyph(STATE.masters[" "], STATE.axes);
  return interpolateGlyph(makeNotdef(), STATE.axes);
}

function snapshot() {
  return {
    masters: clone(STATE.masters),
    glyphOrder: STATE.glyphOrder.slice(),
    kerning: clone(STATE.kerning),
    activeKey: STATE.activeKey,
  };
}

function restoreSnapshot(snap) {
  STATE.masters = clone(snap.masters);
  STATE.glyphOrder = snap.glyphOrder.slice();
  STATE.kerning = clone(snap.kerning);
  if (!STATE.masters[STATE.activeKey]) STATE.activeKey = snap.activeKey;
}

resetLibrary();
