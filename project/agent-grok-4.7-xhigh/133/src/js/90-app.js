/* App bootstrap, state and public API. Phase modules extend DD.App. */
(function (DD) {
  "use strict";

  const STORE_THEME = "datadeck-theme";
  const STORE_LAYOUT = "datadeck-layout";

  const state = {
    datasetId: "ecommerce",
    dataset: null,
    theme: "light",
    view: "dashboard",
    editMode: false,
    presenting: false,
    slide: 0,
    grain: "day",
    barSort: "desc",
    barTopN: 8,
    barMode: "grouped",
    filters: emptyFilters(),
    cards: [],
    notes: [],
    lastRenderMs: 0,
  };

  function emptyFilters() {
    return { dateStart: "", dateEnd: "", dims: {}, keyword: "", cross: [] };
  }

  function defaultCards(ds) {
    const d = ds.defaults || {};
    return [
      { id: "c1", type: "trend", title: "", metric: d.trendMetric, dim: d.barDim, span: 2, grain: ds.timeGrain === "day" ? "week" : ds.timeGrain },
      { id: "c2", type: "funnel", title: "", metric: d.trendMetric, dim: d.barDim, span: 1 },
      { id: "c3", type: "bar", title: "", metric: d.trendMetric, dim: d.barDim, group: d.barGroup, span: 1, mode: "stacked" },
      { id: "c4", type: "bubble", title: "", metric: d.bubbleX, dim: d.bubbleDim || d.barDim, span: 1 },
      { id: "c5", type: "donut", title: "", metric: d.trendMetric, dim: d.donutDim, span: 1 },
      { id: "c6", type: "heatmap", title: "", metric: d.heatMetric, dim: d.heatRow, span: 2 },
    ];
  }

  function loadTheme() {
    try {
      const t = localStorage.getItem(STORE_THEME);
      if (t === "dark" || t === "light") return t;
    } catch (e) {}
    return "light";
  }

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try { localStorage.setItem(STORE_THEME, theme); } catch (e) {}
    const btn = DD.qs("#btnTheme");
    if (btn) btn.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
    if (state.dataset) render();
  }

  function setDataset(id, custom) {
    const presets = DD.Data.presets();
    const ds = custom || presets[id];
    if (!ds) return;
    ds.records.forEach((r, i) => { r.__id = i; });
    state.datasetId = ds.id;
    state.dataset = ds;
    state.filters = emptyFilters();
    const ext = DD.Query.extent(ds.records, ds);
    state.filters.dateStart = ext.minDate;
    state.filters.dateEnd = ext.maxDate;
    state.grain = ds.timeGrain === "day" ? "week" : ds.timeGrain;
    state.cards = defaultCards(ds);
    state.notes = [];
    document.querySelectorAll("[data-dataset]").forEach((btn) => {
      const on = btn.getAttribute("data-dataset") === ds.id;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    const title = DD.qs("#datasetTitle");
    if (title) title.textContent = ds.name;
    render();
  }

  function filtered(opt) {
    return DD.Query.filter(state.dataset.records, state.dataset, state.filters, opt);
  }

  function currentKpis() {
    return DD.Query.kpis(filtered(), state.dataset, state.filters);
  }

  function render() {
    const t0 = performance.now();
    if (DD.Board && DD.Board.render) DD.Board.render(state);
    if (state.view === "pivot" && DD.Pivot && DD.Pivot.render) DD.Pivot.render(state);
    if (state.presenting && DD.Present && DD.Present.render) DD.Present.render(state);
    state.lastRenderMs = performance.now() - t0;
    const stamp = DD.qs("#renderStamp");
    if (stamp) stamp.textContent = state.lastRenderMs.toFixed(1) + " ms";
  }

  function setDateRange(start, end) {
    state.filters.dateStart = start || "";
    state.filters.dateEnd = end || "";
    render();
  }

  function setDimFilter(field, values) {
    if (!values || !values.length) delete state.filters.dims[field];
    else state.filters.dims[field] = values.slice();
    render();
  }

  function setKeyword(q) {
    state.filters.keyword = q || "";
    render();
  }

  function clearFilters() {
    const ext = DD.Query.extent(state.dataset.records, state.dataset);
    state.filters = emptyFilters();
    state.filters.dateStart = ext.minDate;
    state.filters.dateEnd = ext.maxDate;
    const kw = DD.qs("#keywordSearch");
    if (kw) kw.value = "";
    render();
  }

  function applyCrossFilter(payload) {
    const id = payload.id || ("x" + Date.now());
    state.filters.cross = state.filters.cross.filter((c) => c.chartId !== payload.chartId);
    state.filters.cross.push(Object.assign({ id }, payload));
    render();
    return id;
  }

  function removeCross(id) {
    state.filters.cross = state.filters.cross.filter((c) => c.id !== id);
    render();
  }

  function importCSV(text, name) {
    const ds = DD.Data.fromCSV(text, name || "自定义数据");
    setDataset("csv", ds);
    return { rows: ds.records.length, fields: ds.dimensions.length + ds.measures.length };
  }

  function bindChrome() {
    document.querySelectorAll("[data-dataset]").forEach((btn) => {
      btn.addEventListener("click", () => setDataset(btn.getAttribute("data-dataset")));
    });
    const themeBtn = DD.qs("#btnTheme");
    if (themeBtn) themeBtn.addEventListener("click", () => applyTheme(state.theme === "light" ? "dark" : "light"));
    const start = DD.qs("#dateStart");
    const end = DD.qs("#dateEnd");
    if (start) start.addEventListener("change", () => setDateRange(start.value, end && end.value));
    if (end) end.addEventListener("change", () => setDateRange(start && start.value, end.value));
    document.querySelectorAll("[data-range]").forEach((btn) => {
      btn.addEventListener("click", () => applyRangePreset(btn.getAttribute("data-range")));
    });
    const kw = DD.qs("#keywordSearch");
    if (kw) kw.addEventListener("input", () => setKeyword(kw.value));
    const clr = DD.qs("#btnClearFilters");
    if (clr) clr.addEventListener("click", clearFilters);
    const exp = DD.qs("#btnExport");
    if (exp) exp.addEventListener("click", () => DD.App.exportFilteredCSV());
    if (DD.CSV && DD.CSV.bind) DD.CSV.bind(state);
    if (DD.Edit && DD.Edit.bind) DD.Edit.bind(state);
    if (DD.Present && DD.Present.bind) DD.Present.bind(state);
  }

  function applyRangePreset(kind) {
    const ext = DD.Query.extent(state.dataset.records, state.dataset);
    if (kind === "all") return setDateRange(ext.minDate, ext.maxDate);
    const end = ext.maxDate;
    const endD = DD.parseDate(end);
    let startD = new Date(endD.getTime());
    if (kind === "ytd") startD = new Date(Date.UTC(endD.getUTCFullYear(), 0, 1));
    if (kind === "q") startD.setUTCMonth(startD.getUTCMonth() - 3);
    if (kind === "m") startD.setUTCMonth(startD.getUTCMonth() - 1);
    setDateRange(DD.isoDate(startD), end);
  }

  function exportFilteredCSV() {
    const recs = filtered();
    if (!recs.length) {
      DD.App.toast("当前筛选无数据可导出");
      return "";
    }
    const fields = [state.dataset.timeField]
      .concat(state.dataset.dimensions.map((d) => d.key))
      .concat(state.dataset.measures.map((m) => m.key));
    const uniq = DD.uniq(fields);
    const csv = DD.Data.toCSV(recs, uniq);
    const name = state.dataset.id + "-" + (state.filters.dateStart || "start") + "_" + (state.filters.dateEnd || "end") + "-filtered.csv";
    DD.downloadText(name, csv, "text/csv;charset=utf-8");
    return csv;
  }

  function toast(msg) {
    const el = DD.qs("#toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.hidden = true; }, 2200);
  }

  function boot() {
    applyTheme(loadTheme());
    bindChrome();
    setDataset("ecommerce");
  }

  DD.App = {
    state,
    boot,
    render,
    setDataset,
    filtered,
    currentKpis,
    setDateRange,
    setDimFilter,
    setKeyword,
    clearFilters,
    applyCrossFilter,
    removeCross,
    importCSV,
    exportFilteredCSV,
    toast,
    applyTheme,
    defaultCards,
  };

  window.DataDeck = {
    get state() { return state; },
    getRecords: () => state.dataset.records.slice(),
    getFiltered: () => filtered(),
    getKpis: () => currentKpis(),
    setDataset,
    setTheme: applyTheme,
    setDateRange,
    setDimFilter,
    setKeyword,
    clearFilters,
    importCSV,
    applyCrossFilter,
    removeCross,
    setChartOption: (chartId, key, value) => {
      const card = state.cards.find((c) => c.id === chartId);
      if (card) { card[key] = value; render(); }
    },
    setEditMode: (on) => { if (DD.Edit) DD.Edit.setMode(state, !!on); },
    moveCard: (from, to) => { if (DD.Edit) DD.Edit.moveCard(state, from, to); },
    setCardSpan: (id, span) => { if (DD.Edit) DD.Edit.setSpan(state, id, span); },
    addCard: (cfg) => { if (DD.Edit) DD.Edit.addCard(state, cfg); },
    removeCard: (id) => { if (DD.Edit) DD.Edit.removeCard(state, id); },
    setView: (view) => { state.view = view; render(); },
    exportFilteredCSV,
    startPresentation: () => { if (DD.Present) DD.Present.start(state); },
    nextSlide: () => { if (DD.Present) DD.Present.next(state); },
    prevSlide: () => { if (DD.Present) DD.Present.prev(state); },
    exitPresentation: () => { if (DD.Present) DD.Present.exit(state); },
    addNote: (text) => { if (DD.Present) DD.Present.addNote(state, text); },
    getInsight: (chartId) => {
      const card = state.cards.find((c) => c.id === chartId) || state.cards[0];
      return DD.Query.insight(filtered(), state.dataset, card, currentKpis());
    },
    get lastRenderMs() { return state.lastRenderMs; },
    parseCSV: (text) => DD.Data.parseCSV(text),
    inferSchema: (headers, rows) => DD.Data.inferSchema(headers, rows),
    generatePreset: (id) => DD.Data.presets()[id],
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window.DD = window.DD || {});
