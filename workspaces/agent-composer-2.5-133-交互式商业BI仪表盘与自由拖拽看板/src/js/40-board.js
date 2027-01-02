/* Dashboard chrome: filters, chips, KPIs, card grid. */
(function (DD) {
  "use strict";

  function render(state) {
    const ds = state.dataset;
    if (!ds) return;
    syncDateInputs(state);
    renderDimFilters(state);
    renderChips(state);
    renderKpis(state);
    renderCards(state);
    const dash = DD.qs("#viewDash");
    const pivot = DD.qs("#viewPivot");
    if (dash) dash.hidden = state.view !== "dashboard";
    if (pivot) pivot.hidden = state.view !== "pivot";
    document.body.classList.toggle("edit-mode", !!state.editMode);
    document.body.classList.toggle("presenting", !!state.presenting);
    const tray = DD.qs("#editTray");
    if (tray) tray.hidden = !state.editMode;
    const editBtn = DD.qs("#btnEdit");
    if (editBtn) {
      editBtn.classList.toggle("active", !!state.editMode);
      editBtn.setAttribute("aria-pressed", state.editMode ? "true" : "false");
    }
  }

  function syncDateInputs(state) {
    const a = DD.qs("#dateStart");
    const b = DD.qs("#dateEnd");
    if (a && state.filters.dateStart) a.value = state.filters.dateStart;
    if (b && state.filters.dateEnd) b.value = state.filters.dateEnd;
  }

  function renderDimFilters(state) {
    const host = DD.qs("#dimFilters");
    if (!host) return;
    const ds = state.dataset;
    host.innerHTML = ds.dimensions.map((dim) => {
      const values = DD.uniq(ds.records.map((r) => String(r[dim.key]))).sort();
      const selected = state.filters.dims[dim.key] || [];
      const label = selected.length ? dim.label + " · " + selected.length : dim.label;
      return (
        '<div class="dim-filter" data-dim="' + dim.key + '">' +
          '<button type="button" class="capsule" data-dim-toggle="' + dim.key + '" aria-haspopup="listbox" aria-label="' + DD.esc(dim.label) + '多选筛选">' +
            DD.esc(label) +
          "</button>" +
          '<div class="dim-menu" hidden role="listbox" aria-label="' + DD.esc(dim.label) + '">' +
            values.map((v) => {
              const on = selected.indexOf(v) !== -1;
              return '<label class="dim-option"><input type="checkbox" data-dim-key="' + dim.key + '" value="' + DD.esc(v) + '"' + (on ? " checked" : "") + "> " + DD.esc(v) + "</label>";
            }).join("") +
          "</div>" +
        "</div>"
      );
    }).join("");

    host.querySelectorAll("[data-dim-toggle]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const menu = btn.parentElement.querySelector(".dim-menu");
        const open = menu.hidden;
        host.querySelectorAll(".dim-menu").forEach((m) => { m.hidden = true; });
        menu.hidden = !open;
      });
    });
    host.querySelectorAll("input[data-dim-key]").forEach((inp) => {
      inp.addEventListener("change", () => {
        const key = inp.getAttribute("data-dim-key");
        const checked = Array.from(host.querySelectorAll('input[data-dim-key="' + key + '"]:checked')).map((x) => x.value);
        DD.App.setDimFilter(key, checked);
      });
    });
  }

  function renderChips(state) {
    const host = DD.qs("#filterChips");
    if (!host) return;
    const chips = [];
    const ds = state.dataset;
    Object.keys(state.filters.dims).forEach((key) => {
      const dim = ds.dimensions.find((d) => d.key === key);
      (state.filters.dims[key] || []).forEach((val) => {
        chips.push({ kind: "dim", key, val, label: (dim ? dim.label : key) + " · " + val });
      });
    });
    if (state.filters.keyword) chips.push({ kind: "kw", label: "搜索 · " + state.filters.keyword });
    (state.filters.cross || []).forEach((cf) => {
      chips.push({ kind: "cross", id: cf.id, label: cf.label || "交叉筛选" });
    });
    host.innerHTML = chips.map((c, i) =>
      '<button type="button" class="chip" data-chip="' + i + '" aria-label="移除筛选 ' + DD.esc(c.label) + '">' +
        DD.esc(c.label) + ' <span aria-hidden="true">×</span></button>'
    ).join("");
    host.querySelectorAll("[data-chip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const c = chips[Number(btn.getAttribute("data-chip"))];
        if (c.kind === "dim") {
          const next = (state.filters.dims[c.key] || []).filter((v) => v !== c.val);
          DD.App.setDimFilter(c.key, next);
        } else if (c.kind === "kw") {
          const kw = DD.qs("#keywordSearch");
          if (kw) kw.value = "";
          DD.App.setKeyword("");
        } else if (c.kind === "cross") {
          DD.App.removeCross(c.id);
        }
      });
    });
  }

  function formatKpi(value, format, ds) {
    if (format === "currency") return DD.fmtCur(value, ds.currency);
    if (format === "pct") return DD.fmtPct(value);
    if (format === "int") return DD.fmtInt(value);
    return DD.fmtNum(value);
  }

  function sparkSvg(values) {
    const w = 120, h = 28;
    if (!values || !values.length) return '<svg class="spark" viewBox="0 0 120 28" aria-hidden="true"></svg>';
    const min = Math.min.apply(null, values);
    const max = Math.max.apply(null, values);
    const span = max - min || 1;
    const pts = values.map((v, i) => {
      const x = values.length === 1 ? w / 2 : (i / (values.length - 1)) * (w - 4) + 2;
      const y = h - 3 - ((v - min) / span) * (h - 8);
      return x.toFixed(1) + "," + y.toFixed(1);
    });
    return '<svg class="spark" viewBox="0 0 120 28" aria-hidden="true"><polyline fill="none" stroke="currentColor" stroke-width="1.6" points="' + pts.join(" ") + '"/></svg>';
  }

  function renderKpis(state) {
    const host = DD.qs("#kpiRow");
    if (!host) return;
    const ds = state.dataset;
    const kpis = DD.App.currentKpis();
    host.innerHTML = kpis.map((k) => {
      const momUp = k.mom == null ? false : (k.invert ? k.mom < 0 : k.mom > 0);
      const yoyUp = k.yoy == null ? false : (k.invert ? k.yoy < 0 : k.yoy > 0);
      return (
        '<article class="kpi-card" data-kpi="' + k.id + '">' +
          '<div class="kpi-label">' + DD.esc(k.label) + "</div>" +
          '<div class="kpi-value num">' + formatKpi(k.value, k.format, ds) + "</div>" +
          '<div class="kpi-meta">' +
            '<span class="kpi-delta ' + (k.mom == null ? "" : momUp ? "up" : "down") + '">环比 ' + (k.mom == null ? "—" : (k.mom >= 0 ? "▲" : "▼") + " " + DD.fmtDelta(k.mom)) + "</span>" +
            '<span class="kpi-delta ' + (k.yoy == null ? "" : yoyUp ? "up" : "down") + '">同比 ' + (k.yoy == null ? "—" : (k.yoy >= 0 ? "▲" : "▼") + " " + DD.fmtDelta(k.yoy)) + "</span>" +
          "</div>" +
          sparkSvg(k.spark) +
        "</article>"
      );
    }).join("");
  }

  function cardTitle(card, ds) {
    if (card.title) return card.title;
    const metric = (ds.measures.find((m) => m.key === card.metric) || {}).label || card.metric || "";
    const dim = (ds.dimensions.find((d) => d.key === card.dim) || {}).label || card.dim || "";
    const names = { trend: metric + "趋势", funnel: "转化漏斗", bar: dim + metric + "排行", bubble: metric + "气泡矩阵", donut: dim + metric + "构成", heatmap: "周期热力", table: dim + "明细表" };
    return names[card.type] || card.type;
  }

  function renderCards(state) {
    const grid = DD.qs("#cardGrid");
    if (!grid) return;
    const ds = state.dataset;
    const recs = DD.App.filtered();
    if (!state.cards.length) {
      grid.innerHTML = '<div class="empty-board"><p>看板暂无图表卡片</p><button type="button" id="btnEmptyAdd" class="btn">新增图表卡片</button></div>';
      const add = DD.qs("#btnEmptyAdd");
      if (add) add.addEventListener("click", () => DD.qs("#btnAddCard") && DD.qs("#btnAddCard").click());
      return;
    }
    grid.innerHTML = state.cards.map((card) => {
      return (
        '<article class="card span-' + (card.span === 2 ? "2" : "1") + '" data-card="' + card.id + '" draggable="' + (state.editMode ? "true" : "false") + '">' +
          '<header class="card-head">' +
            '<h2>' + DD.esc(cardTitle(card, ds)) + "</h2>" +
            '<div class="card-tools">' +
              (card.type === "trend" ? grainControls(card, ds) : "") +
              (card.type === "bar" ? barControls(card) : "") +
              (state.editMode ? editControls(card, ds) : "") +
            "</div>" +
          "</header>" +
          '<div class="chart" data-chart="' + card.id + '" role="img" aria-label="' + DD.esc(cardTitle(card, ds)) + '"></div>' +
        "</article>"
      );
    }).join("");

    state.cards.forEach((card) => {
      const host = grid.querySelector('[data-chart="' + card.id + '"]');
      if (host && DD.Charts && DD.Charts.draw) {
        const source = DD.Query.filter(ds.records, ds, state.filters, { ignoreCrossId: crossIdFor(state, card.id) });
        DD.Charts.draw(host, card, ds, recs, source, state);
      } else if (host) {
        host.innerHTML = '<p class="muted">图表引擎准备中 · 当前筛选 ' + recs.length + " 条</p>";
      }
    });

    bindCardControls(state);
    if (DD.Edit && DD.Edit.bindCards) DD.Edit.bindCards(state);
  }

  function crossIdFor(state, chartId) {
    const hit = (state.filters.cross || []).find((c) => c.chartId === chartId);
    return hit ? hit.id : null;
  }

  function grainControls(card, ds) {
    if (ds.timeGrain !== "day") return "";
    const g = card.grain || "day";
    return '<div class="seg" role="group" aria-label="时间粒度">' +
      ["day", "week", "month"].map((k) =>
        '<button type="button" data-grain="' + k + '" data-card="' + card.id + '" class="' + (g === k ? "active" : "") + '">' +
          ({ day: "日", week: "周", month: "月" }[k]) + "</button>"
      ).join("") + "</div>";
  }

  function barControls(card) {
    return (
      '<div class="seg" role="group" aria-label="排序">' +
        '<button type="button" data-bar-sort="desc" data-card="' + card.id + '" class="' + ((card.sort || "desc") === "desc" ? "active" : "") + '">降序</button>' +
        '<button type="button" data-bar-sort="asc" data-card="' + card.id + '" class="' + ((card.sort || "desc") === "asc" ? "active" : "") + '">升序</button>' +
      "</div>" +
      '<div class="seg" role="group" aria-label="Top N">' +
        [5, 8, 99].map((n) =>
          '<button type="button" data-topn="' + n + '" data-card="' + card.id + '" class="' + ((card.topN || 8) === n ? "active" : "") + '">' + (n === 99 ? "全部" : "Top" + n) + "</button>"
        ).join("") +
      "</div>" +
      '<div class="seg" role="group" aria-label="柱状模式">' +
        '<button type="button" data-bar-mode="grouped" data-card="' + card.id + '" class="' + ((card.mode || "grouped") === "grouped" ? "active" : "") + '">分组</button>' +
        '<button type="button" data-bar-mode="stacked" data-card="' + card.id + '" class="' + ((card.mode || "grouped") === "stacked" ? "active" : "") + '">堆叠</button>' +
      "</div>"
    );
  }

  function editControls(card, ds) {
    const types = ["trend", "funnel", "bar", "bubble", "donut", "heatmap", "table"];
    const typeLabel = { trend: "折线", funnel: "漏斗", bar: "柱状", bubble: "气泡", donut: "环形", heatmap: "热力", table: "表格" };
    return (
      '<select data-card-type="' + card.id + '" aria-label="切换图表类型">' +
        types.map((t) => '<option value="' + t + '"' + (card.type === t ? " selected" : "") + ">" + typeLabel[t] + "</option>").join("") +
      "</select>" +
      '<select data-card-metric="' + card.id + '" aria-label="更改统计指标">' +
        ds.measures.map((m) => '<option value="' + m.key + '"' + (card.metric === m.key ? " selected" : "") + ">" + DD.esc(m.label) + "</option>").join("") +
      "</select>" +
      '<select data-card-dim="' + card.id + '" aria-label="更改维度">' +
        ds.dimensions.map((d) => '<option value="' + d.key + '"' + (card.dim === d.key ? " selected" : "") + ">" + DD.esc(d.label) + "</option>").join("") +
      "</select>" +
      '<button type="button" data-span="' + card.id + '" aria-label="切换卡片宽跨度">' + (card.span === 2 ? "2列" : "1列") + "</button>" +
      '<button type="button" data-remove="' + card.id + '" aria-label="移除卡片">移除</button>'
    );
  }

  function bindCardControls(state) {
    document.querySelectorAll("[data-grain]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = state.cards.find((c) => c.id === btn.getAttribute("data-card"));
        if (card) { card.grain = btn.getAttribute("data-grain"); DD.App.render(); }
      });
    });
    document.querySelectorAll("[data-bar-sort]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = state.cards.find((c) => c.id === btn.getAttribute("data-card"));
        if (card) { card.sort = btn.getAttribute("data-bar-sort"); DD.App.render(); }
      });
    });
    document.querySelectorAll("[data-topn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = state.cards.find((c) => c.id === btn.getAttribute("data-card"));
        if (card) { card.topN = Number(btn.getAttribute("data-topn")); DD.App.render(); }
      });
    });
    document.querySelectorAll("[data-bar-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = state.cards.find((c) => c.id === btn.getAttribute("data-card"));
        if (card) { card.mode = btn.getAttribute("data-bar-mode"); DD.App.render(); }
      });
    });
  }

  document.addEventListener("click", () => {
    document.querySelectorAll(".dim-menu").forEach((m) => { m.hidden = true; });
  });

  DD.Board = { render, cardTitle };
})(window.DD = window.DD || {});
