/* Six interactive SVG/HTML chart types plus table view. */
(function (DD) {
  "use strict";

  const PALETTE = ["#1f4f78", "#c46b4a", "#c4a15a", "#3d7a6a", "#6b5b95", "#4f6d7a", "#a65d57", "#2f6f9f"];

  function cssVar(name, fallback) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }

  function colors() {
    return {
      ink: cssVar("--ink", "#1b2430"),
      muted: cssVar("--ink-muted", "#667085"),
      line: cssVar("--border", "#e4ddd0"),
      accent: cssVar("--accent", "#1f4f78"),
      surface: cssVar("--card", "#fffdf8"),
      pos: cssVar("--positive", "#0f7a56"),
      neg: cssVar("--negative", "#b42318"),
    };
  }

  function svgEl(name, attrs) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", name);
    Object.keys(attrs || {}).forEach((k) => el.setAttribute(k, attrs[k]));
    return el;
  }

  function showTip(html, x, y) {
    const tip = DD.qs("#tooltip");
    if (!tip) return;
    tip.innerHTML = html;
    tip.hidden = false;
    const pad = 12;
    const w = tip.offsetWidth || 180;
    const h = tip.offsetHeight || 60;
    tip.style.left = Math.min(window.innerWidth - w - pad, x + 14) + "px";
    tip.style.top = Math.min(window.innerHeight - h - pad, y + 14) + "px";
  }
  function hideTip() {
    const tip = DD.qs("#tooltip");
    if (tip) tip.hidden = true;
  }

  function selectedValues(state, chartId, field) {
    const hit = (state.filters.cross || []).find((c) => c.chartId === chartId && (!field || c.field === field));
    return hit ? hit.values || [] : [];
  }

  function isDimmed(selected, value) {
    return selected.length && selected.indexOf(String(value)) === -1;
  }

  function applyOrToggle(state, payload) {
    if (state.presenting) return;
    const existing = (state.filters.cross || []).find((c) => c.chartId === payload.chartId);
    if (existing && existing.label === payload.label) {
      DD.App.removeCross(existing.id);
      return;
    }
    DD.App.applyCrossFilter(payload);
  }

  function niceMax(v) {
    if (v <= 0) return 1;
    const exp = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / exp;
    const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
    return nice * exp;
  }

  function draw(host, card, ds, recs, source, state) {
    host.innerHTML = "";
    host.onmousemove = null;
    const type = card.type;
    if (type === "trend") drawTrend(host, card, ds, recs, source, state);
    else if (type === "funnel") drawFunnel(host, card, ds, recs, source, state);
    else if (type === "bar") drawBar(host, card, ds, recs, source, state);
    else if (type === "bubble") drawBubble(host, card, ds, recs, source, state);
    else if (type === "donut") drawDonut(host, card, ds, recs, source, state);
    else if (type === "heatmap") drawHeat(host, card, ds, recs, source, state);
    else if (type === "table") drawTable(host, card, ds, recs, source, state);
    else host.textContent = "未知图表类型";
  }

  function drawTrend(host, card, ds, recs, source, state) {
    const grain = ds.timeGrain === "day" ? (card.grain || state.grain || "day") : ds.timeGrain;
    const metric = card.metric || ds.defaults.trendMetric;
    const pts = DD.Query.series(source, ds, metric, grain);
    const w = 720, h = 260, l = 52, r = 16, t = 16, b = 36;
    const svg = svgEl("svg", { viewBox: "0 0 " + w + " " + h, class: "chart-svg", "data-chart-type": "trend" });
    const c = colors();
    if (!pts.length) {
      host.appendChild(emptyNote("当前筛选无趋势数据"));
      return;
    }
    const max = niceMax(Math.max.apply(null, pts.map((p) => p.value)));
    const x = (i) => l + (pts.length === 1 ? (w - l - r) / 2 : (i / (pts.length - 1)) * (w - l - r));
    const y = (v) => t + (1 - v / max) * (h - t - b);
    for (let i = 0; i <= 4; i++) {
      const yy = t + ((h - t - b) * i) / 4;
      svg.appendChild(svgEl("line", { x1: l, x2: w - r, y1: yy, y2: yy, stroke: c.line, "stroke-width": 1 }));
      const lab = svgEl("text", { x: l - 8, y: yy + 4, "text-anchor": "end", fill: c.muted, "font-size": 10, class: "num" });
      lab.textContent = DD.fmtNum(max * (1 - i / 4));
      svg.appendChild(lab);
    }
    const line = pts.map((p, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(p.value).toFixed(1)).join(" ");
    const area = line + " L" + x(pts.length - 1).toFixed(1) + " " + (h - b) + " L" + x(0).toFixed(1) + " " + (h - b) + " Z";
    svg.appendChild(svgEl("path", { d: area, fill: c.accent, opacity: 0.14 }));
    svg.appendChild(svgEl("path", { d: smoothPath(pts, x, y), fill: "none", stroke: c.accent, "stroke-width": 2.2 }));
    const selected = selectedValues(state, card.id);
    const showDots = pts.length <= 48;
    pts.forEach((p, i) => {
      const sel = selected.indexOf(p.key) !== -1;
      const dim = isDimmed(selected, p.key);
      if (showDots || sel) {
        const dot = svgEl("circle", {
          cx: x(i), cy: y(p.value), r: sel ? 5 : 3.2,
          fill: sel ? c.accent : c.surface, stroke: c.accent, "stroke-width": 1.6,
          opacity: dim ? 0.28 : 1, class: "trend-dot", "data-key": p.key,
        });
        svg.appendChild(dot);
      }
      if (i === 0 || i === pts.length - 1 || i % Math.ceil(pts.length / 6) === 0) {
        const tx = svgEl("text", { x: x(i), y: h - 12, "text-anchor": "middle", fill: c.muted, "font-size": 10 });
        tx.textContent = p.key.length > 10 ? p.key.slice(5) : p.key;
        svg.appendChild(tx);
      }
    });
    const cross = svgEl("line", { class: "crosshair", x1: 0, x2: 0, y1: t, y2: h - b, stroke: c.muted, "stroke-dasharray": "3 3", visibility: "hidden" });
    svg.appendChild(cross);
    svg.addEventListener("mousemove", (ev) => {
      const rect = svg.getBoundingClientRect();
      const px = ((ev.clientX - rect.left) / rect.width) * w;
      let best = 0, dist = 1e9;
      pts.forEach((p, i) => { const d = Math.abs(x(i) - px); if (d < dist) { dist = d; best = i; } });
      const p = pts[best];
      cross.setAttribute("x1", x(best));
      cross.setAttribute("x2", x(best));
      cross.setAttribute("visibility", "visible");
      showTip("<strong>" + p.key + "</strong><br>" + DD.fmtNum(p.value) + " · " + p.n + " 条", ev.clientX, ev.clientY);
    });
    svg.addEventListener("mouseleave", () => { cross.setAttribute("visibility", "hidden"); hideTip(); });
    svg.addEventListener("click", (ev) => {
      const rect = svg.getBoundingClientRect();
      const px = ((ev.clientX - rect.left) / rect.width) * w;
      let best = 0, dist = 1e9;
      pts.forEach((p, i) => { const d = Math.abs(x(i) - px); if (d < dist) { dist = d; best = i; } });
      const p = pts[best];
      const range = periodRange(ds, p.key, grain);
      applyOrToggle(state, {
        chartId: card.id,
        field: ds.timeField,
        values: grain === ds.timeGrain || ds.timeGrain !== "day" ? [p.key] : undefined,
        range: ds.timeGrain === "day" ? range : undefined,
        label: "时间 · " + p.key,
        predicate: ds.timeGrain === "day" ? function (rec) {
          const t = rec[ds.timeField];
          return t >= range.start && t <= range.end;
        } : undefined,
      });
    });
    host.appendChild(svg);
    host.setAttribute("data-points", String(pts.length));
  }

  function smoothPath(pts, x, y) {
    if (pts.length < 2) return "M" + x(0) + " " + y(pts[0].value);
    let d = "M" + x(0).toFixed(1) + " " + y(pts[0].value).toFixed(1);
    for (let i = 0; i < pts.length - 1; i++) {
      const x0 = x(i), y0 = y(pts[i].value), x1 = x(i + 1), y1 = y(pts[i + 1].value);
      const cx = (x0 + x1) / 2;
      d += " C" + cx.toFixed(1) + " " + y0.toFixed(1) + " " + cx.toFixed(1) + " " + y1.toFixed(1) + " " + x1.toFixed(1) + " " + y1.toFixed(1);
    }
    return d;
  }

  function periodRange(ds, key, grain) {
    if (ds.timeGrain !== "day") {
      return { start: DD.Query.boundStart(ds, key), end: DD.Query.boundEnd(ds, key) };
    }
    if (grain === "day") return { start: key, end: key };
    if (grain === "month") return { start: key + "-01", end: key + "-31" };
    const m = String(key).match(/^(\d{4})-W(\d{2})$/);
    if (!m) return { start: key, end: key };
    const jan4 = new Date(Date.UTC(Number(m[1]), 0, 4));
    const day = jan4.getUTCDay() || 7;
    const monday = new Date(jan4);
    monday.setUTCDate(jan4.getUTCDate() - day + 1 + (Number(m[2]) - 1) * 7);
    const sunday = new Date(monday);
    sunday.setUTCDate(monday.getUTCDate() + 6);
    return { start: DD.isoDate(monday), end: DD.isoDate(sunday) };
  }

  function drawFunnel(host, card, ds, recs, source, state) {
    const stages = DD.Query.funnel(source, ds);
    const wrap = document.createElement("div");
    wrap.className = "funnel";
    wrap.setAttribute("data-chart-type", "funnel");
    const selected = selectedValues(state, card.id);
    const max = Math.max.apply(null, stages.map((s) => s.value).concat([1]));
    stages.forEach((st, i) => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "funnel-row" + (selected.indexOf(st.id) !== -1 ? " selected" : "") + (isDimmed(selected, st.id) ? " dimmed" : "");
      row.setAttribute("data-stage", st.id);
      row.setAttribute("aria-label", st.label + " " + DD.fmtInt(st.value));
      const width = Math.max(18, (st.value / max) * 100);
      row.innerHTML =
        '<span class="funnel-label">' + DD.esc(st.label) + "</span>" +
        '<span class="funnel-bar"><i style="width:' + width + "%;background:" + PALETTE[i % PALETTE.length] + '"></i></span>' +
        '<span class="funnel-val num">' + (st.dimValue != null ? formatMetric(ds, card.metric || ds.defaults.trendMetric, st.value) : DD.fmtInt(st.value)) + "</span>" +
        '<span class="funnel-conv num">' + (i === 0 ? "—" : DD.fmtPct(st.conv) + " / 流失 " + DD.fmtPct(st.drop)) + "</span>";
      row.addEventListener("click", () => {
        applyOrToggle(state, {
          chartId: card.id,
          field: st.dimValue != null ? st.field : "_funnel",
          values: [st.dimValue != null ? st.dimValue : st.id],
          label: (st.dimValue != null ? ((ds.dimensions.find((d) => d.key === st.field) || {}).label || st.field) : "漏斗") + " · " + st.label,
          predicate: funnelPredicate(ds, st, i),
        });
      });
      wrap.appendChild(row);
    });
    host.appendChild(wrap);
  }

  function formatMetric(ds, metric, value) {
    const m = (ds.measures || []).find((x) => x.key === metric) || {};
    if (m.format === "currency" || metric === "revenue" || metric === "mrr" || metric === "margin" || metric === "aov") return DD.fmtCur(value, ds.currency);
    if (m.format === "pct" || /Rate$/.test(String(metric))) return DD.fmtPct(value);
    if (m.format === "int") return DD.fmtInt(value);
    return DD.fmtNum(value, Math.abs(Number(value) || 0) >= 1000 ? 0 : 2);
  }

  function funnelPredicate(ds, st, index) {
    if (st && st.dimValue != null && st.field) {
      return function (r) { return String(r[st.field]) === String(st.dimValue); };
    }
    if (ds.id === "ecommerce") {
      if (st.field === "sessions" || index === 0) return function () { return true; };
      if (st.field === "carts") return function (r) { return (Number(r.carts) || 0) > 0; };
      if (st.field === "checkouts") return function (r) { return (Number(r.checkouts) || 0) > 0; };
      if (st.field === "orders") return function (r) { return (Number(r.orders) || 0) > 0; };
      if (st.field === "_fulfilled") return function (r) { return !Number(r.returned); };
    }
    if (ds.id === "saas") {
      if (st.field === "leads" || index === 0) return function () { return true; };
      if (st.field === "trials") return function (r) { return (Number(r.trials) || 0) > 0; };
      if (st.field === "paid") return function (r) { return (Number(r.paid) || 0) > 0; };
      return function (r) { return (Number(r.churned) || 0) === 0; };
    }
    if (ds.id === "ev") {
      if (st.field === "inquiries" || index === 0) return function () { return true; };
      if (st.field === "testdrives") return function (r) { return (Number(r.testdrives) || 0) > 0; };
      if (st.field === "bookings") return function (r) { return (Number(r.bookings) || 0) > 0; };
      return function (r) { return (Number(r.deliveries) || 0) > 0; };
    }
    return function () { return true; };
  }

  function drawBar(host, card, ds, recs, source, state) {
    const dim = card.dim || ds.defaults.barDim;
    const metric = card.metric || ds.defaults.trendMetric;
    const group = card.group || ds.defaults.barGroup;
    let rows = DD.Query.rank(source, ds, dim, metric, group);
    const sort = card.sort || "desc";
    rows.sort((a, b) => sort === "asc" ? a.value - b.value : b.value - a.value);
    const topN = card.topN || 8;
    rows = rows.slice(0, topN);
    const mode = card.mode || "grouped";
    const w = 640, rowH = mode === "grouped" && group ? 36 : 28, l = 92, r = 56, t = 8;
    const h = Math.max(180, t + rows.length * rowH + 12);
    const svg = svgEl("svg", { viewBox: "0 0 " + w + " " + h, class: "chart-svg", "data-chart-type": "bar" });
    const c = colors();
    const max = niceMax(Math.max.apply(null, rows.map((x) => x.value).concat([1])));
    const selected = selectedValues(state, card.id, dim);
    const groupKeys = group ? DD.uniq(source.map((r) => String(r[group]))).sort() : [];
    rows.forEach((row, i) => {
      const y = t + i * rowH;
      const lab = svgEl("text", { x: l - 8, y: y + 16, "text-anchor": "end", fill: c.ink, "font-size": 11 });
      lab.textContent = row.name.length > 8 ? row.name.slice(0, 8) : row.name;
      svg.appendChild(lab);
      const dimmed = isDimmed(selected, row.name);
      if (mode === "stacked" && group) {
        let acc = 0;
        groupKeys.forEach((g, gi) => {
          const v = row.parts[g] || 0;
          const x0 = l + (acc / max) * (w - l - r);
          const ww = (v / max) * (w - l - r);
          svg.appendChild(svgEl("rect", {
            x: x0, y: y + 6, width: Math.max(0, ww), height: 14, rx: 2,
            fill: PALETTE[gi % PALETTE.length], opacity: dimmed ? 0.28 : 0.92,
            class: "bar-seg", "data-name": row.name,
          }));
          acc += v;
        });
      } else if (mode === "grouped" && group) {
        const n = Math.max(groupKeys.length, 1);
        const bh = Math.max(4, Math.min(8, 26 / n));
        groupKeys.forEach((g, gi) => {
          const v = row.parts[g] || 0;
          const ww = (v / max) * (w - l - r);
          svg.appendChild(svgEl("rect", {
            x: l, y: y + 3 + gi * (bh + 1), width: Math.max(0, ww), height: bh, rx: 2,
            fill: PALETTE[gi % PALETTE.length], opacity: dimmed ? 0.28 : 0.9,
            class: "bar-seg", "data-name": row.name,
          }));
        });
      } else {
        const ww = (row.value / max) * (w - l - r);
        svg.appendChild(svgEl("rect", {
          x: l, y: y + 6, width: Math.max(0, ww), height: 14, rx: 3,
          fill: selected.indexOf(row.name) !== -1 ? c.accent : PALETTE[0],
          opacity: dimmed ? 0.28 : 0.92, class: "bar-seg", "data-name": row.name,
        }));
      }
      const val = svgEl("text", { x: w - 8, y: y + 16, "text-anchor": "end", fill: c.muted, "font-size": 10, class: "num" });
      val.textContent = DD.fmtNum(row.value);
      svg.appendChild(val);
      const hit = svgEl("rect", { x: 0, y: y, width: w, height: rowH, fill: "transparent", class: "bar-hit", "data-name": row.name });
      hit.addEventListener("click", () => {
        applyOrToggle(state, { chartId: card.id, field: dim, values: [row.name], label: ((ds.dimensions.find((d) => d.key === dim) || {}).label || dim) + " · " + row.name });
      });
      hit.addEventListener("mousemove", (ev) => showTip("<strong>" + row.name + "</strong><br>" + DD.fmtNum(row.value), ev.clientX, ev.clientY));
      hit.addEventListener("mouseleave", hideTip);
      svg.appendChild(hit);
    });
    host.appendChild(svg);
    host.setAttribute("data-bars", String(rows.length));
    if (rows[0]) host.setAttribute("data-first", rows[0].name);
  }

  function drawBubble(host, card, ds, recs, source, state) {
    const dim = card.dim || ds.defaults.bubbleDim || ds.defaults.barDim;
    const xKey = ds.defaults.bubbleX;
    const yKey = ds.defaults.bubbleY;
    const sKey = ds.defaults.bubbleSize;
    const pts = DD.Query.bubbles(source, ds, xKey, yKey, sKey, dim);
    const w = 640, h = 280, l = 52, r = 18, t = 16, b = 36;
    const svg = svgEl("svg", { viewBox: "0 0 " + w + " " + h, class: "chart-svg", "data-chart-type": "bubble" });
    const c = colors();
    if (!pts.length) { host.appendChild(emptyNote("当前筛选无气泡数据")); return; }
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), ss = pts.map((p) => p.size);
    const minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
    const minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
    const maxS = Math.max.apply(null, ss) || 1;
    const X = (v) => l + ((v - minX) / ((maxX - minX) || 1)) * (w - l - r);
    const Y = (v) => t + (1 - (v - minY) / ((maxY - minY) || 1)) * (h - t - b);
    const R = (v) => 6 + Math.sqrt(v / maxS) * 16;
    svg.appendChild(svgEl("line", { x1: l, x2: w - r, y1: h - b, y2: h - b, stroke: c.line }));
    svg.appendChild(svgEl("line", { x1: l, x2: l, y1: t, y2: h - b, stroke: c.line }));
    const xLab = svgEl("text", { x: (l + w - r) / 2, y: h - 8, "text-anchor": "middle", fill: c.muted, "font-size": 10 });
    xLab.textContent = ((ds.measures.find((m) => m.key === xKey) || {}).label) || xKey;
    const yLab = svgEl("text", { x: 14, y: (t + h - b) / 2, "text-anchor": "middle", fill: c.muted, "font-size": 10, transform: "rotate(-90 14 " + ((t + h - b) / 2) + ")" });
    yLab.textContent = ((ds.measures.find((m) => m.key === yKey) || {}).label) || yKey;
    svg.appendChild(xLab);
    svg.appendChild(yLab);
    const selected = selectedValues(state, card.id, dim);
    pts.forEach((p, i) => {
      const circ = svgEl("circle", {
        cx: X(p.x), cy: Y(p.y), r: R(p.size),
        fill: PALETTE[i % PALETTE.length], opacity: isDimmed(selected, p.name) ? 0.22 : 0.72,
        stroke: selected.indexOf(p.name) !== -1 ? c.ink : "none", "stroke-width": 1.5,
        class: "bubble-pt", "data-name": p.name,
      });
      circ.addEventListener("mousemove", (ev) => showTip("<strong>" + p.name + "</strong><br>X " + DD.fmtNum(p.x) + " · Y " + DD.fmtNum(p.y) + "<br>规模 " + DD.fmtNum(p.size), ev.clientX, ev.clientY));
      circ.addEventListener("mouseleave", hideTip);
      circ.addEventListener("click", (ev) => {
        ev.stopPropagation();
        applyOrToggle(state, { chartId: card.id, field: dim, values: [p.name], label: ((ds.dimensions.find((d) => d.key === dim) || {}).label || dim) + " · " + p.name });
      });
      svg.appendChild(circ);
    });
    let brush = null;
    const rect = svgEl("rect", { class: "brush-rect", fill: c.accent, opacity: 0.12, stroke: c.accent, visibility: "hidden" });
    svg.appendChild(rect);
    function svgPoint(ev) {
      const box = svg.getBoundingClientRect();
      return {
        x: ((ev.clientX - box.left) / box.width) * w,
        y: ((ev.clientY - box.top) / box.height) * h,
      };
    }
    function finishBrush(ev) {
      if (!brush) return;
      const pt = svgPoint(ev);
      const xA = Math.min(brush.x0, pt.x), xB = Math.max(brush.x0, pt.x);
      const yA = Math.min(brush.y0, pt.y), yB = Math.max(brush.y0, pt.y);
      brush = null;
      rect.setAttribute("visibility", "hidden");
      window.removeEventListener("mousemove", onBrushMove);
      window.removeEventListener("mouseup", finishBrush);
      if (Math.abs(xB - xA) < 6 && Math.abs(yB - yA) < 6) return;
      const picked = pts.filter((p) => {
        const cx = X(p.x), cy = Y(p.y);
        return cx >= xA && cx <= xB && cy >= yA && cy <= yB;
      }).map((p) => p.name);
      if (picked.length) {
        applyOrToggle(state, { chartId: card.id, field: dim, values: picked, label: "框选 · " + picked.length + " 个细分" });
      }
    }
    function onBrushMove(ev) {
      if (!brush) return;
      const pt = svgPoint(ev);
      const x = Math.min(brush.x0, pt.x), y = Math.min(brush.y0, pt.y);
      rect.setAttribute("x", x); rect.setAttribute("y", y);
      rect.setAttribute("width", Math.abs(pt.x - brush.x0));
      rect.setAttribute("height", Math.abs(pt.y - brush.y0));
      rect.setAttribute("visibility", "visible");
    }
    svg.addEventListener("mousedown", (ev) => {
      if (ev.target.classList && ev.target.classList.contains("bubble-pt")) return;
      ev.preventDefault();
      const pt = svgPoint(ev);
      brush = { x0: pt.x, y0: pt.y };
      window.addEventListener("mousemove", onBrushMove);
      window.addEventListener("mouseup", finishBrush);
    });
    host.appendChild(svg);
    host.setAttribute("data-bubbles", String(pts.length));
  }

  function drawDonut(host, card, ds, recs, source, state) {
    const dim = card.dim || ds.defaults.donutDim;
    const metric = card.metric || ds.defaults.trendMetric;
    const rows = DD.Query.composition(source, ds, dim, metric);
    const total = rows.reduce((s, r) => s + r.value, 0) || 1;
    const w = 420, h = 260, cx = 150, cy = 130, R = 86, r0 = 52;
    const svg = svgEl("svg", { viewBox: "0 0 " + w + " " + h, class: "chart-svg", "data-chart-type": "donut" });
    const c = colors();
    const selected = selectedValues(state, card.id, dim);
    let angle = -Math.PI / 2;
    rows.forEach((row, i) => {
      const sweep = (row.value / total) * Math.PI * 2;
      const a0 = angle, a1 = angle + sweep;
      angle = a1;
      const path = donutSlice(cx, cy, R, r0, a0, a1);
      const el = svgEl("path", {
        d: path, fill: PALETTE[i % PALETTE.length],
        opacity: isDimmed(selected, row.name) ? 0.25 : 0.92,
        stroke: selected.indexOf(row.name) !== -1 ? c.ink : c.surface, "stroke-width": 1.5,
        class: "donut-slice", "data-name": row.name,
      });
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        applyOrToggle(state, { chartId: card.id, field: dim, values: [row.name], label: ((ds.dimensions.find((d) => d.key === dim) || {}).label || dim) + " · " + row.name });
      });
      el.addEventListener("mousemove", (ev) => showTip("<strong>" + row.name + "</strong><br>" + formatMetric(ds, metric, row.value) + " · " + DD.fmtPct(row.value / total), ev.clientX, ev.clientY));
      el.addEventListener("mouseleave", hideTip);
      svg.appendChild(el);
      const ly = 28 + i * 22;
      svg.appendChild(svgEl("rect", { x: 270, y: ly, width: 10, height: 10, rx: 2, fill: PALETTE[i % PALETTE.length], opacity: isDimmed(selected, row.name) ? 0.3 : 1 }));
      const lab = svgEl("text", { x: 286, y: ly + 9, fill: c.ink, "font-size": 11, class: "donut-legend", "data-name": row.name });
      lab.textContent = row.name;
      lab.style.cursor = "pointer";
      lab.addEventListener("click", () => {
        applyOrToggle(state, { chartId: card.id, field: dim, values: [row.name], label: ((ds.dimensions.find((d) => d.key === dim) || {}).label || dim) + " · " + row.name });
      });
      svg.appendChild(lab);
    });
    const center = svgEl("text", { x: cx, y: cy + 4, "text-anchor": "middle", fill: c.ink, "font-size": 13, class: "num" });
    center.textContent = formatMetric(ds, metric, total);
    svg.appendChild(center);
    host.appendChild(svg);
  }

  function donutSlice(cx, cy, R, r, a0, a1) {
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const x0 = cx + R * Math.cos(a0), y0 = cy + R * Math.sin(a0);
    const x1 = cx + R * Math.cos(a1), y1 = cy + R * Math.sin(a1);
    const x2 = cx + r * Math.cos(a1), y2 = cy + r * Math.sin(a1);
    const x3 = cx + r * Math.cos(a0), y3 = cy + r * Math.sin(a0);
    return "M" + x0 + " " + y0 + " A" + R + " " + R + " 0 " + large + " 1 " + x1 + " " + y1 + " L" + x2 + " " + y2 + " A" + r + " " + r + " 0 " + large + " 0 " + x3 + " " + y3 + " Z";
  }

  function drawHeat(host, card, ds, recs, source, state) {
    const metric = card.metric || ds.defaults.heatMetric;
    const heat = DD.Query.heatmap(source, ds, metric);
    const c = colors();
    if (heat.mode === "calendar") {
      const wrap = document.createElement("div");
      wrap.className = "heatmap calendar";
      wrap.setAttribute("data-chart-type", "heatmap");
      const cells = heat.cells;
      const max = Math.max.apply(null, cells.map((x) => x.value).concat([1]));
      const selected = selectedValues(state, card.id);
      const byDate = {};
      cells.forEach((cell) => { byDate[cell.key] = cell; });
      const keys = cells.map((x) => x.key).sort();
      if (!keys.length) { host.appendChild(emptyNote("当前筛选无热力数据")); return; }
      const start = DD.parseDate(keys[0]);
      const end = DD.parseDate(keys[keys.length - 1]);
      const grid = document.createElement("div");
      grid.className = "cal-grid";
      const pad = start.getUTCDay();
      for (let i = 0; i < pad; i++) {
        const empty = document.createElement("span");
        empty.className = "cal-cell empty";
        grid.appendChild(empty);
      }
      for (let d = new Date(start.getTime()); d.getTime() <= end.getTime(); d.setUTCDate(d.getUTCDate() + 1)) {
        const iso = DD.isoDate(d);
        const cell = byDate[iso] || { key: iso, value: 0 };
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cal-cell" + (selected.indexOf(iso) !== -1 ? " selected" : "") + (isDimmed(selected, iso) ? " dimmed" : "");
        btn.style.background = heatColor(cell.value / max, c);
        btn.title = iso + " " + DD.fmtNum(cell.value);
        btn.setAttribute("data-date", iso);
        btn.setAttribute("aria-label", iso + " " + DD.fmtNum(cell.value));
        btn.addEventListener("click", () => {
          applyOrToggle(state, {
            chartId: card.id, field: ds.timeField, values: [iso],
            label: "日期 · " + iso,
            predicate: function (rec) { return rec[ds.timeField] === iso; },
          });
        });
        grid.appendChild(btn);
      }
      wrap.appendChild(grid);
      host.appendChild(wrap);
      host.setAttribute("data-cells", String(grid.children.length));
      return;
    }
    const wrap = document.createElement("div");
    wrap.className = "heatmap matrix";
    wrap.setAttribute("data-chart-type", "heatmap");
    const max = Math.max.apply(null, heat.cells.map((x) => x.value).concat([1]));
    const table = document.createElement("table");
    table.innerHTML = "<thead><tr><th></th>" + heat.cols.map((col) => "<th>" + DD.esc(col) + "</th>").join("") + "</tr></thead>";
    const tb = document.createElement("tbody");
    heat.rows.forEach((row) => {
      const tr = document.createElement("tr");
      tr.innerHTML = "<th>" + DD.esc(row) + "</th>";
      heat.cols.forEach((col) => {
        const cell = heat.cells.find((x) => x.row === row && x.col === col) || { value: 0 };
        const td = document.createElement("td");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "matrix-cell";
        btn.style.background = heatColor(cell.value / max, c);
        btn.textContent = "";
        btn.setAttribute("data-row", row);
        btn.setAttribute("data-col", col);
        btn.setAttribute("aria-label", row + " " + col + " " + DD.fmtNum(cell.value));
        btn.addEventListener("click", () => {
          applyOrToggle(state, {
            chartId: card.id,
            label: row + " · " + col,
            predicate: function (rec) {
              return String(rec[heat.rowDim]) === row && String(rec[ds.timeField]) === col;
            },
          });
        });
        td.appendChild(btn);
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    table.appendChild(tb);
    wrap.appendChild(table);
    host.appendChild(wrap);
    host.setAttribute("data-cells", String(heat.cells.length));
  }

  function heatColor(t, c) {
    const x = Math.max(0, Math.min(1, t || 0));
    const dark = document.documentElement.dataset.theme === "dark";
    if (dark) return "rgba(143,180,220," + (0.18 + x * 0.78).toFixed(3) + ")";
    return "rgba(31,79,120," + (0.12 + x * 0.82).toFixed(3) + ")";
  }

  function drawTable(host, card, ds, recs) {
    const dim = card.dim || ds.defaults.barDim;
    const metric = card.metric || ds.defaults.trendMetric;
    const rows = DD.Query.rank(recs, ds, dim, metric).sort((a, b) => b.value - a.value);
    const table = document.createElement("table");
    table.className = "mini-table";
    table.setAttribute("data-chart-type", "table");
    table.innerHTML = "<thead><tr><th>" + DD.esc(dim) + '</th><th class="num">指标</th><th class="num">条数</th></tr></thead><tbody>' +
      rows.map((r) => "<tr><td>" + DD.esc(r.name) + '</td><td class="num">' + DD.fmtNum(r.value) + '</td><td class="num">' + r.n + "</td></tr>").join("") +
      "</tbody>";
    host.appendChild(table);
  }

  function emptyNote(text) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = text;
    return p;
  }

  DD.Charts = { draw, PALETTE };
})(window.DD = window.DD || {});
