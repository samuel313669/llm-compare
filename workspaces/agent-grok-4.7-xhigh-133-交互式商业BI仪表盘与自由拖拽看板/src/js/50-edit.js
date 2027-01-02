/* Edit mode: drag reorder, span, type switch, add/remove cards. */
(function (DD) {
  "use strict";

  let dragId = null;

  function bind(state) {
    const btn = DD.qs("#btnEdit");
    if (btn) btn.addEventListener("click", () => setMode(state, !state.editMode));
    const add = DD.qs("#btnAddCard");
    if (add) add.addEventListener("click", () => openCardModal(state));
    const cancel = DD.qs("#btnCardCancel");
    if (cancel) cancel.addEventListener("click", () => { const m = DD.qs("#cardModal"); if (m) m.hidden = true; });
    const create = DD.qs("#btnCardCreate");
    if (create) create.addEventListener("click", () => {
      addCard(state, {
        type: (DD.qs("#newCardType") || {}).value || "bar",
        metric: (DD.qs("#newCardMetric") || {}).value,
        dim: (DD.qs("#newCardDim") || {}).value,
        title: (DD.qs("#newCardTitle") || {}).value,
        span: Number((DD.qs("#newCardSpan") || {}).value || 1),
      });
      const m = DD.qs("#cardModal");
      if (m) m.hidden = true;
    });
  }

  function setMode(state, on) {
    state.editMode = !!on;
    if (on) state.presenting = false;
    DD.App.render();
  }

  function bindCards(state) {
    if (!state.editMode) return;
    document.querySelectorAll("[data-card-type]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const card = state.cards.find((c) => c.id === sel.getAttribute("data-card-type"));
        if (!card) return;
        card.type = sel.value;
        state.filters.cross = state.filters.cross.filter((c) => c.chartId !== card.id);
        DD.App.render();
      });
    });
    document.querySelectorAll("[data-card-metric]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const card = state.cards.find((c) => c.id === sel.getAttribute("data-card-metric"));
        if (card) { card.metric = sel.value; DD.App.render(); }
      });
    });
    document.querySelectorAll("[data-card-dim]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const card = state.cards.find((c) => c.id === sel.getAttribute("data-card-dim"));
        if (card) { card.dim = sel.value; DD.App.render(); }
      });
    });
    document.querySelectorAll("[data-span]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = state.cards.find((c) => c.id === btn.getAttribute("data-span"));
        if (card) setSpan(state, card.id, card.span === 2 ? 1 : 2);
      });
    });
    document.querySelectorAll("[data-remove]").forEach((btn) => {
      btn.addEventListener("click", () => removeCard(state, btn.getAttribute("data-remove")));
    });
    document.querySelectorAll("#cardGrid .card").forEach((el) => {
      el.addEventListener("dragstart", (e) => {
        dragId = el.getAttribute("data-card");
        el.classList.add("dragging");
        e.dataTransfer.setData("text/plain", dragId);
        e.dataTransfer.effectAllowed = "move";
      });
      el.addEventListener("dragend", () => {
        el.classList.remove("dragging");
        document.querySelectorAll(".card.drop-target").forEach((c) => c.classList.remove("drop-target"));
        dragId = null;
      });
      el.addEventListener("dragover", (e) => {
        e.preventDefault();
        el.classList.add("drop-target");
      });
      el.addEventListener("dragleave", () => el.classList.remove("drop-target"));
      el.addEventListener("drop", (e) => {
        e.preventDefault();
        el.classList.remove("drop-target");
        const from = dragId || e.dataTransfer.getData("text/plain");
        const to = el.getAttribute("data-card");
        moveCard(state, from, to);
      });
    });
  }

  function moveCard(state, fromId, toId) {
    if (!fromId || !toId || fromId === toId) return;
    const from = state.cards.findIndex((c) => c.id === fromId);
    const to = state.cards.findIndex((c) => c.id === toId);
    if (from < 0 || to < 0) return;
    const [item] = state.cards.splice(from, 1);
    state.cards.splice(to, 0, item);
    DD.App.render();
  }

  function setSpan(state, id, span) {
    const card = state.cards.find((c) => c.id === id);
    if (card) { card.span = span === 2 ? 2 : 1; DD.App.render(); }
  }

  function addCard(state, cfg) {
    const n = state.cards.reduce((m, c) => Math.max(m, Number(String(c.id).replace(/\D/g, "")) || 0), 0) + 1;
    state.cards.push({
      id: "c" + n,
      type: cfg.type || "bar",
      title: cfg.title || "",
      metric: cfg.metric || state.dataset.defaults.trendMetric,
      dim: cfg.dim || state.dataset.defaults.barDim,
      span: cfg.span === 2 ? 2 : 1,
    });
    DD.App.render();
  }

  function removeCard(state, id) {
    state.cards = state.cards.filter((c) => c.id !== id);
    state.filters.cross = state.filters.cross.filter((c) => c.chartId !== id);
    DD.App.render();
  }

  function openCardModal(state) {
    const modal = DD.qs("#cardModal");
    if (!modal) return;
    const ds = state.dataset;
    const type = DD.qs("#newCardType");
    const metric = DD.qs("#newCardMetric");
    const dim = DD.qs("#newCardDim");
    if (type && !type.options.length) {
      [["trend", "面积趋势"], ["funnel", "转化漏斗"], ["bar", "柱状排行"], ["bubble", "气泡散点"], ["donut", "环形构成"], ["heatmap", "热力矩阵"], ["table", "表格视图"]].forEach(([v, l]) => {
        const o = document.createElement("option");
        o.value = v; o.textContent = l; type.appendChild(o);
      });
    }
    if (metric) metric.innerHTML = ds.measures.map((m) => '<option value="' + m.key + '">' + DD.esc(m.label) + "</option>").join("");
    if (dim) dim.innerHTML = ds.dimensions.map((d) => '<option value="' + d.key + '">' + DD.esc(d.label) + "</option>").join("");
    modal.hidden = false;
  }

  DD.Edit = { bind, bindCards, setMode, moveCard, setSpan, addCard, removeCard };
})(window.DD = window.DD || {});
