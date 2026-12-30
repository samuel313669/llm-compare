// =====
// 13. INITIALIZATION & RESIZE OBSERVER
const ro = new ResizeObserver(() => {
  renderEditorCanvas();
  renderKerningCanvas();
  renderWaterfall();
});
ro.observe(document.querySelector('.canvas-stage'));
ro.observe(document.querySelector('.waterfall-canvas-wrap'));

window.GlyphForge = {
  getState: () => STATE,
  evaluateVariableGlyph,
  glyphToSvgPathD,
  findMissingExtrema,
  analyzeContourRoles,
  computeGlyphBBox,
  buildSingleGlyphSVG,
  buildSpecimenSheetSVG,
  exportProjectPayload,
  importProjectPayload
};

window.__gf = {
  getState: () => ({
    activeKey: STATE.activeKey,
    axes: { ...STATE.axes },
    fillRule: STATE.fillRule,
    viewMode: STATE.viewMode,
    glyphOrder: [...STATE.glyphOrder],
    glyphCount: STATE.glyphOrder.filter((k) => k !== ' ').length,
    kerning: { ...STATE.kerning },
    undoDepth: STATE.undoStack.length,
    redoDepth: STATE.redoStack.length,
    selectedPoints: Array.from(STATE.selectedPoints),
  }),
  getGlyph: (key) => cloneDeep(STATE.glyphs[key || STATE.activeKey]),
  selectGlyph: (key) => selectGlyph(key),
  setAxes: (partial) => {
    Object.assign(STATE.axes, partial);
    updateAxesUI();
    updateAllViews();
  },
  setKern: (pair, value) => {
    STATE.kerning[pair] = value;
    STATE.activeKernPair = pair;
    STATE.kernInputText = pair;
    const inp = document.getElementById('kern-text-input');
    const sl = document.getElementById('kern-slider');
    if (inp) inp.value = pair;
    if (sl) sl.value = String(value);
    updateAllViews();
  },
  getSvgPathD: (key) => {
    const g = evaluateVariableGlyph(STATE.glyphs[key || STATE.activeKey], STATE.axes);
    return glyphToSvgPathD(g, SVG_BASELINE_Y, 1, 0);
  },
  exportProjectJson: () => exportProjectPayload(),
  importProjectJson: (text) => importProjectPayload(text),
  undo: () => applyUndo(),
  redo: () => applyRedo(),
  nudgeSelection: (dx, dy) => {
    const glyph = STATE.glyphs[STATE.activeKey];
    if (!glyph || !STATE.selectedPoints.size) return false;
    pushUndoSnapshot();
    for (const sk of STATE.selectedPoints) {
      const [ci, pi] = sk.split(':').map(Number);
      const p = glyph.contours[ci]?.points[pi];
      if (p) {
        p.x += dx;
        p.y += dy;
      }
    }
    updateAllViews();
    return true;
  },
  selectFirstAnchor: () => {
    const glyph = STATE.glyphs[STATE.activeKey];
    if (!glyph?.contours?.[0]?.points?.[0]) return false;
    STATE.selectedPoints.clear();
    STATE.selectedPoints.add('0:0');
    updateAllViews();
    return true;
  },
  getAnchorPosition: () => {
    if (!STATE.selectedPoints.size) return null;
    const [sk] = Array.from(STATE.selectedPoints);
    const [ci, pi] = sk.split(':').map(Number);
    const p = STATE.glyphs[STATE.activeKey]?.contours[ci]?.points[pi];
    return p ? { x: p.x, y: p.y, type: p.type } : null;
  },
};

updateAllViews();