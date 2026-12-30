(function (global) {
  "use strict";

  const SC = global.SC;

  SC.state = {
    deck: SC.createDemoDeck(),
    slideIndex: 0,
    selectedIds: [],
    mode: "edit",
    history: [],
    future: [],
    present: { index: 0, step: 0, laser: false, ink: false, startedAt: 0 },
  };

  SC.getDeck = function () { return SC.state.deck; };
  SC.getSlide = function (i) { return SC.state.deck.slides[i == null ? SC.state.slideIndex : i]; };
  SC.getCurrentSlide = function () { return SC.getSlide(SC.state.slideIndex); };
  SC.getTheme = function () { return SC.state.deck.theme; };

  SC._lookupElement = function (id) {
    const slides = SC.state.mode === "present"
      ? [SC.state.deck.slides[SC.state.present.index]]
      : [SC.getCurrentSlide()];
    for (let i = 0; i < slides.length; i++) {
      const el = SC.findElement(slides[i], id);
      if (el) return el;
    }
    return null;
  };

  SC.setTheme = function (name) {
    if (!SC.THEMES[name]) return;
    SC.state.deck.theme = name;
    document.documentElement.setAttribute("data-theme", name);
    SC.qsa(".theme-btn").forEach(function (b) {
      b.classList.toggle("is-active", b.dataset.theme === name);
    });
    try { localStorage.setItem("slidecraft-theme", name); } catch (err) {}
    SC.renderAll();
    SC.save();
  };

  SC.renderCanvas = function () {
    const canvas = SC.qs("#slide-canvas");
    const slide = SC.getCurrentSlide();
    SC.renderSlide(slide, SC.themeOf(SC.state.deck), canvas, {});
    SC.fitStage();
    SC.refreshSelection();
  };

  SC.syncChrome = function () {
    SC.qs("#deck-title").value = SC.state.deck.title || "";
    SC.qs("#slide-indicator").textContent = SC.state.slideIndex + 1 + " / " + SC.state.deck.slides.length;
    SC.qs("#btn-undo").disabled = !SC.state.history.length;
    SC.qs("#btn-redo").disabled = !SC.state.future.length;
  };

  SC.renderAll = function () {
    if (SC.state.mode === "present") return;
    SC.renderCanvas();
    SC.renderThumbs();
    SC.renderInspector();
    SC.syncChrome();
  };

  SC.boot = function () {
    const loaded = SC.load();
    if (loaded) SC.state.deck = loaded;
    const theme = SC.state.deck.theme || "swiss";
    document.documentElement.setAttribute("data-theme", theme);
    SC.bindEditor();
    SC.bindStudio();
    SC.bindPresent();
    SC.bindPersist();
    SC.qsa(".theme-btn").forEach(function (btn) {
      btn.addEventListener("click", function () { SC.setTheme(btn.dataset.theme); });
    });
    window.addEventListener("resize", function () { SC.fitStage(); SC.refreshSelection(); });
    SC.renderAll();
    SC.setTheme(theme);
  };

  const api = {
    get state() { return SC.state; },
    getDeck: SC.getDeck,
    getSlide: SC.getSlide,
    getCurrentSlide: SC.getCurrentSlide,
    setSlide: SC.setSlide,
    setTheme: SC.setTheme,
    getTheme: SC.getTheme,
    addSlide: SC.addSlide,
    duplicateSlide: SC.duplicateSlide,
    deleteSlide: SC.deleteSlide,
    reorderSlide: SC.reorderSlide,
    selectElement: SC.selectElement,
    getSelected: SC.getSelected,
    moveElement: SC.moveElement,
    resizeElement: SC.resizeElement,
    updateElement: SC.updateElement,
    addElement: SC.addElement,
    deleteElement: SC.deleteElement,
    bringToFront: SC.bringToFront,
    sendToBack: SC.sendToBack,
    alignSelected: SC.alignSelected,
    updateChartData: SC.updateChartData,
    startPresent: SC.startPresent,
    nextPresent: SC.nextPresent,
    prevPresent: SC.prevPresent,
    exitPresent: SC.exitPresent,
    setLaser: SC.setLaser,
    setHighlighter: SC.setHighlighter,
    clearAnnotations: SC.clearAnnotations,
    toggleNotes: SC.toggleNotes,
    toggleOverview: SC.toggleOverview,
    undo: SC.undo,
    redo: SC.redo,
    exportJSON: SC.exportJSON,
    importJSON: SC.importJSON,
    exportPNG: SC.exportPNG,
    save: SC.save,
    load: SC.load,
    resetDemo: SC.resetDemo,
    magicPairs: SC.magicPairs,
    interpolateMagic: SC.interpolateMagic,
    renderSlideToCanvas: SC.renderSlideToCanvas,
    highlightCode: SC.highlightCode,
    renderChartSVG: SC.renderChartSVG,
  };
  global.SlideCraft = api;

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", SC.boot);
  else SC.boot();
})(window);
