/* CSV modal, pivot table and export. */
(function (DD) {
  "use strict";

  function bind(state) {
    const open = DD.qs("#btnImport");
    const modal = DD.qs("#csvModal");
    if (open && modal) open.addEventListener("click", () => showModal(modal, true));
    const cancel = DD.qs("#btnCsvCancel");
    if (cancel && modal) cancel.addEventListener("click", () => showModal(modal, false));
    const apply = DD.qs("#btnCsvApply");
    if (apply) apply.addEventListener("click", applyCSV);
    const sample = DD.qs("#btnCsvSample");
    if (sample) sample.addEventListener("click", fillSample);
    const text = DD.qs("#csvText");
    if (text) text.addEventListener("input", previewCSV);
    const file = DD.qs("#csvFile");
    if (file) file.addEventListener("change", onFile);
    const drop = DD.qs("#csvDrop");
    if (drop) {
      drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
      drop.addEventListener("dragleave", () => drop.classList.remove("over"));
      drop.addEventListener("drop", (e) => {
        e.preventDefault();
        drop.classList.remove("over");
        const f = e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) readFile(f);
      });
    }
    const pivotBtn = DD.qs("#btnPivot");
    if (pivotBtn && !pivotBtn.dataset.bound) {
      pivotBtn.dataset.bound = "1";
      pivotBtn.addEventListener("click", () => {
        state.view = state.view === "pivot" ? "dashboard" : "pivot";
        DD.App.render();
      });
    }
    const back = DD.qs("#btnBackDash");
    if (back) back.addEventListener("click", () => { state.view = "dashboard"; DD.App.render(); });
    ["#pivotRowDim", "#pivotColDim", "#pivotMetric"].forEach((sel) => {
      const el = DD.qs(sel);
      if (el) el.addEventListener("change", () => DD.App.render());
    });
    const pexp = DD.qs("#btnPivotExport");
    if (pexp) pexp.addEventListener("click", () => DD.App.exportFilteredCSV());
  }

  function showModal(modal, on) {
    modal.hidden = !on;
    if (on) {
      const text = DD.qs("#csvText");
      if (text) text.focus();
    }
  }

  function fillSample() {
    const text = DD.qs("#csvText");
    if (!text) return;
    text.value = [
      "日期,大区,渠道,销售额,订单数",
      "2025-09-01,华东,官方商城,128000,86",
      "2025-09-08,华北,直播电商,96000,74",
      "2025-10-02,华南,线下门店,143500,91",
      "2025-11-11,华东,天猫,402000,260",
      "2025-12-15,西南,官方商城,118800,77",
    ].join("\n");
    previewCSV();
  }

  function previewCSV() {
    const text = DD.qs("#csvText");
    const preview = DD.qs("#csvPreview");
    if (!text || !preview) return;
    try {
      const parsed = DD.Data.parseCSV(text.value);
      const schema = DD.Data.inferSchema(parsed.headers, parsed.rows);
      preview.innerHTML =
        "<p>分隔符 " + parsed.delimiter + " · " + parsed.rows.length + " 行 · " + parsed.headers.length + " 列</p>" +
        "<ul>" + schema.fields.map((f) => "<li>" + DD.esc(f.label) + " · " + f.role + "</li>").join("") + "</ul>" +
        "<table><thead><tr>" + parsed.headers.map((h) => "<th>" + DD.esc(h) + "</th>").join("") + "</tr></thead><tbody>" +
        parsed.rows.slice(0, 6).map((r) => "<tr>" + parsed.headers.map((h) => "<td>" + DD.esc(r[h]) + "</td>").join("") + "</tr>").join("") +
        "</tbody></table>";
    } catch (err) {
      preview.textContent = "无法解析 CSV：" + err.message;
    }
  }

  function applyCSV() {
    const text = DD.qs("#csvText");
    if (!text || !text.value.trim()) {
      DD.App.toast("请粘贴或导入 CSV 文本");
      return;
    }
    try {
      DD.App.importCSV(text.value, "自定义数据");
      showModal(DD.qs("#csvModal"), false);
      DD.App.toast("已接入自定义 CSV 并重算看板");
    } catch (err) {
      DD.App.toast("CSV 接入失败：" + err.message);
    }
  }

  function onFile(ev) {
    const f = ev.target.files && ev.target.files[0];
    if (f) readFile(f);
  }

  function readFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      const text = DD.qs("#csvText");
      if (text) text.value = String(reader.result || "");
      previewCSV();
    };
    reader.readAsText(file, "utf-8");
  }

  function render(state) {
    if (state.view !== "pivot") return;
    const ds = state.dataset;
    fillSelect("#pivotRowDim", ds.dimensions, ds.dimensions[0] && ds.dimensions[0].key);
    fillSelect("#pivotColDim", [{ key: ds.timeField, label: "时间" }].concat(ds.dimensions), ds.timeField);
    fillSelect("#pivotMetric", ds.measures, (ds.defaults && ds.defaults.trendMetric) || ds.measures[0].key);
    const rowDim = (DD.qs("#pivotRowDim") || {}).value || ds.dimensions[0].key;
    const colDim = (DD.qs("#pivotColDim") || {}).value || ds.timeField;
    const metric = (DD.qs("#pivotMetric") || {}).value || ds.measures[0].key;
    const recs = DD.App.filtered();
    const rows = DD.uniq(recs.map((r) => String(r[rowDim]))).sort();
    let cols = DD.uniq(recs.map((r) => String(r[colDim]))).sort();
    if (cols.length > 18) cols = cols.slice(-18);
    const table = DD.qs("#pivotTable");
    if (table) {
      let html = "<thead><tr><th>" + DD.esc(rowDim) + "</th>" + cols.map((c) => '<th class="num">' + DD.esc(c) + "</th>").join("") + '<th class="num">合计</th></tr></thead><tbody>';
      rows.forEach((row) => {
        let sum = 0;
        html += "<tr><th>" + DD.esc(row) + "</th>";
        cols.forEach((col) => {
          const slice = recs.filter((r) => String(r[rowDim]) === row && String(r[colDim]) === col);
          const v = DD.Query.aggregate(slice, metric, DD.Query.inferAgg(metric), ds);
          sum += v;
          html += '<td class="num">' + DD.fmtNum(v) + "</td>";
        });
        html += '<td class="num">' + DD.fmtNum(sum) + "</td></tr>";
      });
      html += "</tbody>";
      table.innerHTML = html;
    }
    const detail = DD.qs("#detailTable");
    if (detail) {
      const fields = [ds.timeField].concat(ds.dimensions.map((d) => d.key)).concat(ds.measures.map((m) => m.key));
      detail.innerHTML = "<thead><tr>" + fields.map((f) => "<th>" + DD.esc(f) + "</th>").join("") + "</tr></thead><tbody>" +
        recs.slice(0, 80).map((r) => "<tr>" + fields.map((f) => '<td class="' + (typeof r[f] === "number" ? "num" : "") + '">' + DD.esc(r[f]) + "</td>").join("") + "</tr>").join("") +
        "</tbody>";
    }
  }

  function fillSelect(sel, items, fallback) {
    const el = DD.qs(sel);
    if (!el) return;
    const current = el.value || fallback;
    el.innerHTML = items.map((it) => '<option value="' + it.key + '">' + DD.esc(it.label || it.key) + "</option>").join("");
    if (items.some((it) => it.key === current)) el.value = current;
  }

  DD.CSV = { bind };
  DD.Pivot = { bind, render };
})(window.DD = window.DD || {});
