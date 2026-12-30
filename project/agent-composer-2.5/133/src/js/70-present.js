/* Executive spotlight presentation mode and sticky notes. */
(function (DD) {
  "use strict";

  function bind(state) {
    const start = DD.qs("#btnPresent");
    if (start) start.addEventListener("click", () => startPresent(state));
    const exit = DD.qs("#btnExitPresent");
    if (exit) exit.addEventListener("click", () => exitPresent(state));
    const next = DD.qs("#btnNextSlide");
    if (next) next.addEventListener("click", () => nextSlide(state));
    const prev = DD.qs("#btnPrevSlide");
    if (prev) prev.addEventListener("click", () => prevSlide(state));
    const note = DD.qs("#btnAddNote");
    if (note) note.addEventListener("click", () => addNote(state, "汇报批注"));
    document.addEventListener("keydown", (e) => {
      if (!state.presenting) return;
      if (e.key === "Escape") { e.preventDefault(); exitPresent(state); return; }
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "TEXTAREA" || tag === "INPUT") return;
      if (e.key === "ArrowRight") { e.preventDefault(); nextSlide(state); }
      if (e.key === "ArrowLeft") { e.preventDefault(); prevSlide(state); }
      if (e.key === "Home") { e.preventDefault(); state.slide = 0; DD.App.render(); }
      if (e.key === "End") { e.preventDefault(); state.slide = Math.max(0, state.cards.length - 1); DD.App.render(); }
    });
  }

  function startPresent(state) {
    if (!state.cards.length) {
      DD.App.toast("看板没有可汇报的卡片");
      return;
    }
    state.presenting = true;
    state.editMode = false;
    state.slide = 0;
    state.themeBeforePresent = state.theme;
    document.documentElement.dataset.theme = "dark";
    document.documentElement.style.colorScheme = "dark";
    const overlay = DD.qs("#presentOverlay");
    if (overlay) overlay.hidden = false;
    document.body.classList.add("presenting");
    try {
      if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    } catch (e) {}
    DD.App.render();
  }

  function exitPresent(state) {
    state.presenting = false;
    if (state.themeBeforePresent) {
      document.documentElement.dataset.theme = state.themeBeforePresent;
      document.documentElement.style.colorScheme = state.themeBeforePresent;
    }
    const overlay = DD.qs("#presentOverlay");
    if (overlay) overlay.hidden = true;
    document.body.classList.remove("presenting");
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    const btn = DD.qs("#btnPresent");
    if (btn) btn.focus();
    DD.App.render();
  }

  function nextSlide(state) {
    if (!state.presenting) return;
    state.slide = Math.min(state.cards.length - 1, state.slide + 1);
    DD.App.render();
  }

  function prevSlide(state) {
    if (!state.presenting) return;
    state.slide = Math.max(0, state.slide - 1);
    DD.App.render();
  }

  function addNote(state, text) {
    const id = "n" + Date.now();
    state.notes.push({ id, text: text || "批注", x: 48 + state.notes.length * 18, y: 96 + state.notes.length * 16, color: state.notes.length % 2 ? "amber" : "paper" });
    renderNotes(state);
  }

  function render(state) {
    if (!state.presenting) return;
    const overlay = DD.qs("#presentOverlay");
    if (overlay) overlay.hidden = false;
    const card = state.cards[state.slide];
    const stage = DD.qs("#presentStage");
    const insight = DD.qs("#presentInsight");
    const scope = DD.qs("#presentScope");
    const dots = DD.qs("#presentDots");
    if (!card || !stage) return;
    stage.innerHTML = '<article class="card present-card span-2"><header class="card-head"><h2>' + DD.esc(DD.Board.cardTitle(card, state.dataset)) + '</h2></header><div class="chart" id="presentChart"></div></article>';
    const host = DD.qs("#presentChart");
    const recs = DD.App.filtered();
    const source = DD.Query.filter(state.dataset.records, state.dataset, state.filters, { ignoreCrossId: null });
    if (host && DD.Charts) DD.Charts.draw(host, card, state.dataset, recs, source, state);
    if (insight) insight.textContent = DD.Query.insight(recs, state.dataset, card, DD.App.currentKpis());
    if (scope) {
      const chips = (state.filters.cross || []).map((c) => c.label).concat(state.filters.keyword ? ["搜索 " + state.filters.keyword] : []);
      scope.textContent = "口径：" + recs.length + " 条明细" + (chips.length ? " · " + chips.join(" · ") : " · 当前全局筛选");
    }
    if (dots) {
      dots.innerHTML = state.cards.map((c, i) => '<button type="button" class="dot' + (i === state.slide ? " active" : "") + '" data-slide="' + i + '" aria-label="汇报第 ' + (i + 1) + ' 页"></button>').join("");
      dots.querySelectorAll("[data-slide]").forEach((btn) => {
        btn.addEventListener("click", () => { state.slide = Number(btn.getAttribute("data-slide")); DD.App.render(); });
      });
    }
    const prev = DD.qs("#btnPrevSlide");
    const next = DD.qs("#btnNextSlide");
    if (prev) prev.disabled = state.slide <= 0;
    if (next) next.disabled = state.slide >= state.cards.length - 1;
    renderNotes(state);
  }

  function renderNotes(state) {
    const layer = DD.qs("#noteLayer");
    if (!layer) return;
    layer.innerHTML = state.notes.map((n) =>
      '<div class="sticky ' + n.color + '" data-note="' + n.id + '" style="left:' + n.x + "px;top:" + n.y + 'px">' +
        '<button type="button" class="note-del" data-del="' + n.id + '" aria-label="删除便签">×</button>' +
        '<textarea aria-label="汇报批注">' + DD.esc(n.text) + "</textarea>" +
      "</div>"
    ).join("");
    layer.querySelectorAll(".sticky").forEach((el) => {
      const id = el.getAttribute("data-note");
      const note = state.notes.find((n) => n.id === id);
      const ta = el.querySelector("textarea");
      ta.addEventListener("input", () => { note.text = ta.value; });
      let drag = null;
      el.addEventListener("pointerdown", (e) => {
        if (e.target.tagName === "TEXTAREA" || e.target.tagName === "BUTTON") return;
        drag = { dx: e.clientX - note.x, dy: e.clientY - note.y };
        el.setPointerCapture(e.pointerId);
      });
      el.addEventListener("pointermove", (e) => {
        if (!drag) return;
        note.x = Math.max(8, Math.min(window.innerWidth - 180, e.clientX - drag.dx));
        note.y = Math.max(8, Math.min(window.innerHeight - 120, e.clientY - drag.dy));
        el.style.left = note.x + "px";
        el.style.top = note.y + "px";
      });
      el.addEventListener("pointerup", () => { drag = null; });
    });
    layer.querySelectorAll("[data-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.notes = state.notes.filter((n) => n.id !== btn.getAttribute("data-del"));
        renderNotes(state);
      });
    });
  }

  DD.Present = { bind, render, start: startPresent, exit: exitPresent, next: nextSlide, prev: prevSlide, addNote };
})(window.DD = window.DD || {});
