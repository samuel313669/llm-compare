"use strict";

function installApi() {
  window.GlyphForge = {
    getState: () => STATE,
    interpolateGlyph,
    glyphToSvgPathD,
    findMissingExtrema,
    analyzeContourRoles,
    glyphBBox,
    buildSingleGlyphSVG,
    buildSpecimenSheetSVG,
    exportProjectPayload,
    importProjectPayload,
  };

  window.__gf = {
    getState: () => {
      const master = currentMaster();
      const box = master ? glyphBBox(master) : { minX: 0, maxX: 0 };
      return {
        activeKey: STATE.activeKey,
        axes: { ...STATE.axes },
        fillRule: STATE.fillRule,
        viewMode: STATE.viewMode,
        glyphOrder: STATE.glyphOrder.slice(),
        glyphCount: STATE.glyphOrder.filter((k) => k !== " ").length,
        kerning: { ...STATE.kerning },
        undoDepth: STATE.undoStack.length,
        redoDepth: STATE.redoStack.length,
        selectedPoints: Array.from(STATE.selected),
        showComb: STATE.showComb,
        snap: STATE.snap,
        breathing: STATE.breathing,
        metrics: master
          ? {
              lsb: Math.round(box.minX),
              rsb: Math.round(master.advance - box.maxX),
              advance: master.advance,
            }
          : null,
      };
    },
    getGlyph: (key) => cloneGlyph(STATE.masters[key || STATE.activeKey]),
    selectGlyph: (key) => selectGlyph(key),
    setAxes: (partial) => {
      Object.assign(STATE.axes, partial);
      syncAxesUI();
      updateAllViews();
    },
    setKern: (pair, value) => setKern(pair, value),
    getSvgPathD: (key) => {
      const master = STATE.masters[key || STATE.activeKey];
      const g = interpolateGlyph(master, STATE.axes);
      return glyphToSvgPathD(g, 800, 1, 0);
    },
    exportProjectJson: () => exportProjectPayload(),
    importProjectJson: (text) => importProjectPayload(text),
    undo: () => undo(),
    redo: () => redo(),
    nudgeSelection: (dx, dy) => nudgeSelection(dx, dy),
    selectFirstAnchor: () => {
      const glyph = STATE.masters[STATE.activeKey];
      if (!glyph?.contours?.[0]?.points?.[0]) return false;
      STATE.selected.clear();
      STATE.selected.add("0:0");
      updateAllViews();
      return true;
    },
    getAnchorPosition: () => {
      if (!STATE.selected.size) return null;
      const [sk] = Array.from(STATE.selected);
      const [ci, pi] = sk.split(":").map(Number);
      const p = STATE.masters[STATE.activeKey]?.contours[ci]?.points[pi];
      return p ? { x: p.x, y: p.y, type: p.type } : null;
    },
    toggleNodeType: () => {
      if (!STATE.selected.size) window.__gf.selectFirstAnchor();
      const [sk] = Array.from(STATE.selected);
      const [ci, pi] = sk.split(":").map(Number);
      const p = STATE.masters[STATE.activeKey]?.contours[ci]?.points[pi];
      if (!p) return false;
      pushUndo();
      togglePointType(p);
      updateAllViews();
      return true;
    },
    getContourWinding: (ci) => contourWinding(currentMaster().contours[ci || 0]),
    reverseContour: (ci) => {
      pushUndo();
      reverseContour(currentMaster().contours[ci || 0]);
      updateAllViews();
      return contourWinding(currentMaster().contours[ci || 0]);
    },
  };
}

function boot() {
  document.getElementById("sample-text").value = STATE.sampleText;
  document.getElementById("btn-extrema").classList.add("active");
  document.getElementById("btn-winding").classList.add("active");
  bindEditor();
  bindDesignPad();
  bindKerning();
  bindUI();
  installApi();
  syncAxesUI();
  setViewMode("handles");
  updateAllViews();
  const ro = new ResizeObserver(() => updateAllViews());
  ro.observe(document.querySelector(".stage-wrap"));
  ro.observe(document.querySelector(".waterfall-canvas-wrap"));
  ro.observe(document.querySelector(".kern-canvas-wrap"));
  requestAnimationFrame(breathLoop);
  setStatus("R 已载入 · 可直接拖拽节点");
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
