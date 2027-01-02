/* Query, aggregation, KPI, funnel and insight helpers. */
(function (DD) {
  "use strict";

  function timeValue(rec, ds) {
    return rec[ds.timeField];
  }

  function inDateRange(rec, ds, filters) {
    const t = String(timeValue(rec, ds) || "");
    if (!filters.dateStart && !filters.dateEnd) return true;
    const start = filters.dateStart || "";
    const end = filters.dateEnd || "";
    if (ds.timeGrain === "day") {
      if (start && t < start) return false;
      if (end && t > end) return false;
      return true;
    }
    if (ds.timeGrain === "month") {
      const ts = t.length === 7 ? t + "-01" : t;
      const te = t.length === 7 ? t + "-28" : t;
      if (start && te < start) return false;
      if (end && ts > end) return false;
      return true;
    }
    const q = t;
    const qStart = quarterStart(q);
    const qEnd = quarterEnd(q);
    if (start && qEnd < start) return false;
    if (end && qStart > end) return false;
    return true;
  }

  function quarterStart(q) {
    const m = String(q).match(/^(\d{4})Q([1-4])$/);
    if (!m) return String(q);
    const month = (Number(m[2]) - 1) * 3 + 1;
    return m[1] + "-" + String(month).padStart(2, "0") + "-01";
  }

  function quarterEnd(q) {
    const m = String(q).match(/^(\d{4})Q([1-4])$/);
    if (!m) return String(q);
    const month = Number(m[2]) * 3;
    const last = month === 3 || month === 12 ? 31 : 30;
    return m[1] + "-" + String(month).padStart(2, "0") + "-" + last;
  }

  function matchKeyword(rec, ds, keyword) {
    if (!keyword) return true;
    const q = keyword.trim().toLowerCase();
    if (!q) return true;
    const fields = ds.searchFields || ds.dimensions.map((d) => d.key);
    return fields.some((k) => String(rec[k] == null ? "" : rec[k]).toLowerCase().includes(q));
  }

  function matchDims(rec, filters) {
    const dims = filters.dims || {};
    return Object.keys(dims).every((key) => {
      const selected = dims[key];
      if (!selected || !selected.length) return true;
      return selected.indexOf(String(rec[key])) !== -1;
    });
  }

  function matchCross(rec, filters, ignoreCrossId) {
    const list = filters.cross || [];
    return list.every((cf) => {
      if (ignoreCrossId && cf.id === ignoreCrossId) return true;
      if (cf.ids && cf.ids.length) return cf.ids.indexOf(rec.__id) !== -1;
      if (cf.predicate && typeof cf.predicate === "function") return cf.predicate(rec);
      if (!cf.field) return true;
      const val = String(rec[cf.field]);
      if (cf.values && cf.values.length) return cf.values.indexOf(val) !== -1;
      if (cf.range) {
        if (cf.range.start && val < cf.range.start) return false;
        if (cf.range.end && val > cf.range.end) return false;
      }
      return true;
    });
  }

  function filter(records, ds, filters, opt) {
    const ignore = opt && opt.ignoreCrossId;
    return records.filter((rec) =>
      inDateRange(rec, ds, filters) &&
      matchDims(rec, filters) &&
      matchKeyword(rec, ds, filters.keyword) &&
      matchCross(rec, filters, ignore)
    );
  }

  function measureValue(rec, key, ds) {
    if (key === "marginRate") {
      const rev = Number(rec.revenue) || 0;
      return rev ? (Number(rec.margin) || 0) / rev : 0;
    }
    if (key === "returnRate") return Number(rec.returned) ? 1 : 0;
    if (key === "churnRate") {
      const base = (Number(rec.newCustomers) || 0) + (Number(rec.activeSeats) || 0) / 8;
      return base ? (Number(rec.churned) || 0) / Math.max(base, 1) : 0;
    }
    return Number(rec[key]) || 0;
  }

  function aggregate(records, key, agg, ds) {
    if (!records.length) return 0;
    if (agg === "count") return records.length;
    if (agg === "sum") return records.reduce((s, r) => s + measureValue(r, key, ds), 0);
    if (agg === "avg") return records.reduce((s, r) => s + measureValue(r, key, ds), 0) / records.length;
    if (agg === "max") return records.reduce((m, r) => Math.max(m, measureValue(r, key, ds)), -Infinity);
    if (agg === "ratio") {
      if (key === "marginRate") {
        const rev = records.reduce((s, r) => s + (Number(r.revenue) || 0), 0);
        const mar = records.reduce((s, r) => s + (Number(r.margin) || 0), 0);
        return rev ? mar / rev : 0;
      }
      if (key === "returnRate") {
        const orders = records.reduce((s, r) => s + (Number(r.orders) || 1), 0);
        const ret = records.reduce((s, r) => s + (Number(r.returned) ? (Number(r.orders) || 1) : 0), 0);
        return orders ? ret / orders : 0;
      }
      if (key === "churnRate") {
        const neu = records.reduce((s, r) => s + (Number(r.newCustomers) || 0), 0);
        const ch = records.reduce((s, r) => s + (Number(r.churned) || 0), 0);
        const seats = records.reduce((s, r) => s + (Number(r.activeSeats) || 0), 0);
        const den = neu + seats / 10;
        return den ? ch / den : 0;
      }
      return records.reduce((s, r) => s + measureValue(r, key, ds), 0) / records.length;
    }
    if (agg === "wavg") {
      if (key === "avgPrice" || key === "unitMargin" || key === "deliveryDays") {
        const w = records.reduce((s, r) => s + (Number(r.deliveries) || 0), 0);
        if (!w) return 0;
        return records.reduce((s, r) => s + measureValue(r, key, ds) * (Number(r.deliveries) || 0), 0) / w;
      }
      if (key === "nps") {
        const w = records.reduce((s, r) => s + (Number(r.activeSeats) || 1), 0);
        return records.reduce((s, r) => s + measureValue(r, "nps", ds) * (Number(r.activeSeats) || 1), 0) / w;
      }
      return aggregate(records, key, "avg", ds);
    }
    return aggregate(records, key, "sum", ds);
  }

  function shiftRange(ds, filters, mode) {
    const times = uniqueTimes(ds);
    if (!times.length) return { start: filters.dateStart, end: filters.dateEnd };
    const start = filters.dateStart || boundStart(ds, times[0]);
    const end = filters.dateEnd || boundEnd(ds, times[times.length - 1]);
    if (mode === "prev") {
      if (ds.timeGrain === "day") {
        const days = Math.max(1, Math.round((DD.parseDate(end) - DD.parseDate(start)) / 86400000) + 1);
        return { start: DD.isoDate(DD.addDays(start, -days)), end: DD.isoDate(DD.addDays(start, -1)) };
      }
      if (ds.timeGrain === "month") {
        return { start: shiftMonth(start, -spanMonths(start, end)), end: shiftMonth(start, -1) + "-28" };
      }
      return { start: shiftQuarterDate(start, -spanQuarters(start, end)), end: shiftQuarterDate(start, -1) };
    }
    return { start: shiftYear(start, -1), end: shiftYear(end, -1) };
  }

  function uniqueTimes(ds) {
    return DD.uniq(ds.records.map((r) => String(r[ds.timeField]))).sort();
  }

  function boundStart(ds, t) {
    if (ds.timeGrain === "month") return t + "-01";
    if (ds.timeGrain === "quarter") return quarterStart(t);
    return t;
  }
  function boundEnd(ds, t) {
    if (ds.timeGrain === "month") return t + "-28";
    if (ds.timeGrain === "quarter") return quarterEnd(t);
    return t;
  }
  function shiftYear(iso, dy) {
    const d = DD.parseDate(iso.length === 7 ? iso + "-01" : iso);
    d.setUTCFullYear(d.getUTCFullYear() + dy);
    return DD.isoDate(d);
  }
  function shiftMonth(iso, dm) {
    const d = DD.parseDate(iso.length === 7 ? iso + "-01" : iso);
    d.setUTCMonth(d.getUTCMonth() + dm);
    return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0");
  }
  function spanMonths(start, end) {
    const a = DD.parseDate(start.length === 7 ? start + "-01" : start);
    const b = DD.parseDate(end.length === 7 ? end + "-01" : end);
    return Math.max(1, (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth()) + 1);
  }
  function spanQuarters(start, end) {
    return Math.max(1, Math.round(spanMonths(start, end) / 3));
  }
  function shiftQuarterDate(iso, dq) {
    const d = DD.parseDate(iso);
    d.setUTCMonth(d.getUTCMonth() + dq * 3);
    return DD.isoDate(d);
  }

  function sparkSeries(records, ds, metric, agg) {
    const grain = ds.timeGrain === "day" ? "week" : ds.timeGrain;
    return series(records, ds, metric, grain, agg).map((p) => p.value);
  }

  function comparisonFilters(ds, filters) {
    const ext = extent(ds.records, ds);
    const start = filters.dateStart || ext.minDate;
    const end = filters.dateEnd || ext.maxDate;
    const full = start <= ext.minDate && end >= ext.maxDate;
    if (full) {
      if (ds.timeGrain === "day") {
        const endD = DD.parseDate(end);
        const momEnd = DD.isoDate(new Date(Date.UTC(endD.getUTCFullYear(), endD.getUTCMonth(), 0)));
        const momStart = momEnd.slice(0, 8) + "01";
        const prevMomEnd = DD.isoDate(DD.addDays(momStart, -1));
        const prevMomStart = prevMomEnd.slice(0, 8) + "01";
        const yoyStart = endD.getUTCFullYear() + "-01-01";
        const yoyEnd = end;
        const prevYoyStart = (endD.getUTCFullYear() - 1) + "-01-01";
        const prevYoyEnd = (endD.getUTCFullYear() - 1) + end.slice(4);
        return {
          momNow: Object.assign({}, filters, { dateStart: momStart, dateEnd: momEnd }),
          momPrev: Object.assign({}, filters, { dateStart: prevMomStart, dateEnd: prevMomEnd }),
          yoyNow: Object.assign({}, filters, { dateStart: yoyStart, dateEnd: yoyEnd }),
          yoyPrev: Object.assign({}, filters, { dateStart: prevYoyStart, dateEnd: prevYoyEnd }),
        };
      }
      const times = uniqueTimes(ds);
      const last = times[times.length - 1];
      const prev = times[times.length - 2] || last;
      const lastYear = times.filter((t) => String(t).slice(0, 4) === String(last).slice(0, 4));
      const prevYear = times.filter((t) => String(t).slice(0, 4) === String(Number(String(last).slice(0, 4)) - 1));
      return {
        momNow: Object.assign({}, filters, { dateStart: boundStart(ds, last), dateEnd: boundEnd(ds, last) }),
        momPrev: Object.assign({}, filters, { dateStart: boundStart(ds, prev), dateEnd: boundEnd(ds, prev) }),
        yoyNow: Object.assign({}, filters, { dateStart: boundStart(ds, lastYear[0] || last), dateEnd: boundEnd(ds, lastYear[lastYear.length - 1] || last) }),
        yoyPrev: Object.assign({}, filters, { dateStart: boundStart(ds, prevYear[0] || prev), dateEnd: boundEnd(ds, prevYear[prevYear.length - 1] || prev) }),
      };
    }
    return {
      momNow: filters,
      momPrev: Object.assign({}, filters, shiftRange(ds, filters, "prev")),
      yoyNow: filters,
      yoyPrev: Object.assign({}, filters, shiftRange(ds, filters, "yoy")),
    };
  }

  function delta(nowV, prevV) {
    if (!prevV) return null;
    return (nowV - prevV) / Math.abs(prevV);
  }

  function kpis(records, ds, filters) {
    const win = comparisonFilters(ds, filters);
    const momNow = filter(ds.records, ds, win.momNow);
    const momPrev = filter(ds.records, ds, win.momPrev);
    const yoyNow = filter(ds.records, ds, win.yoyNow);
    const yoyPrev = filter(ds.records, ds, win.yoyPrev);
    const defs = (ds.kpiDefs || []).slice();
    while (defs.length < 4) {
      const unused = (ds.measures || []).find((m) => !defs.some((d) => d.measure === m.key));
      if (unused) {
        defs.push({
          id: unused.key,
          label: unused.label,
          measure: unused.key,
          agg: unused.format === "pct" ? "avg" : "sum",
          format: unused.format || "number",
        });
        continue;
      }
      if (!defs.some((d) => d.agg === "count")) {
        defs.push({ id: "rows", label: "明细条数", measure: ds.timeField, agg: "count", format: "int" });
        continue;
      }
      const m0 = (ds.measures || [])[0] || { key: ds.timeField, label: "指标", format: "number" };
      if (!defs.some((d) => d.id === "avg0")) {
        defs.push({ id: "avg0", label: m0.label + "均值", measure: m0.key, agg: "avg", format: m0.format || "number" });
        continue;
      }
      defs.push({ id: "max0", label: m0.label + "峰值", measure: m0.key, agg: "max", format: m0.format || "number" });
    }
    return defs.slice(0, 4).map((def) => {
      const value = aggregate(records, def.measure, def.agg, ds);
      return {
        id: def.id,
        label: def.label,
        format: def.format,
        invert: !!def.invert,
        value,
        mom: delta(aggregate(momNow, def.measure, def.agg, ds), aggregate(momPrev, def.measure, def.agg, ds)),
        yoy: delta(aggregate(yoyNow, def.measure, def.agg, ds), aggregate(yoyPrev, def.measure, def.agg, ds)),
        spark: sparkSeries(records, ds, def.measure, def.agg),
      };
    });
  }

  function grainKey(rec, ds, grain) {
    const t = String(rec[ds.timeField]);
    if (ds.timeGrain !== "day") return t;
    if (grain === "week") return DD.weekKey(t);
    if (grain === "month") return t.slice(0, 7);
    return t;
  }

  function series(records, ds, metric, grain, agg) {
    const map = new Map();
    records.forEach((rec) => {
      const key = grainKey(rec, ds, grain || ds.timeGrain);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(rec);
    });
    return Array.from(map.keys()).sort().map((key) => ({
      key,
      value: aggregate(map.get(key), metric, agg || inferAgg(metric), ds),
      n: map.get(key).length,
    }));
  }

  function inferAgg(metric) {
    if (metric === "marginRate" || metric === "returnRate" || metric === "churnRate") return "ratio";
    if (metric === "avgPrice" || metric === "unitMargin" || metric === "deliveryDays" || metric === "nps" || metric === "aov") return "wavg";
    return "sum";
  }

  function rank(records, ds, dim, metric, groupDim) {
    const groups = DD.groupBy(records, (r) => String(r[dim]));
    const rows = Object.keys(groups).map((name) => {
      const recs = groups[name];
      const item = { name, value: aggregate(recs, metric, inferAgg(metric), ds), n: recs.length, parts: {} };
      if (groupDim) {
        const sub = DD.groupBy(recs, (r) => String(r[groupDim]));
        Object.keys(sub).forEach((g) => {
          item.parts[g] = aggregate(sub[g], metric, inferAgg(metric), ds);
        });
      }
      return item;
    });
    return rows;
  }

  function funnel(records, ds) {
    const stages = ds.funnel || [];
    const metric = (ds.defaults && ds.defaults.trendMetric) || ((ds.measures || [])[0] || {}).key;
    const values = stages.map((st) => {
      if (st.dimValue != null && st.field) {
        const recs = records.filter((r) => String(r[st.field]) === String(st.dimValue));
        return aggregate(recs, metric, inferAgg(metric), ds);
      }
      if (st.field === "_fulfilled") {
        return records.reduce((s, r) => s + ((Number(r.returned) ? 0 : Number(r.orders) || 0)), 0);
      }
      if (st.agg === "count") return records.length;
      return records.reduce((s, r) => s + (Number(r[st.field]) || 0), 0);
    });
    return stages.map((st, i) => {
      const value = values[i];
      const prev = i === 0 ? value : values[i - 1];
      const conv = prev ? value / prev : 0;
      const drop = prev ? 1 - conv : 0;
      return { id: st.id, label: st.label, field: st.field, dimValue: st.dimValue, value, conv, drop, share: values[0] ? value / values[0] : 0 };
    });
  }

  function composition(records, ds, dim, metric) {
    return rank(records, ds, dim, metric).sort((a, b) => b.value - a.value);
  }

  function bubbles(records, ds, xKey, yKey, sizeKey, dim) {
    const groups = DD.groupBy(records, (r) => String(r[dim]));
    return Object.keys(groups).map((name) => {
      const recs = groups[name];
      return {
        name,
        x: aggregate(recs, xKey, inferAgg(xKey), ds),
        y: aggregate(recs, yKey, inferAgg(yKey), ds),
        size: aggregate(recs, sizeKey, inferAgg(sizeKey), ds),
        n: recs.length,
      };
    });
  }

  function heatmap(records, ds, metric) {
    if (ds.timeGrain === "day") {
      const map = new Map();
      records.forEach((r) => {
        const k = r[ds.timeField];
        map.set(k, (map.get(k) || 0) + measureValue(r, metric, ds) * (metric === "marginRate" ? 0 : 1) || 0);
      });
      const daily = series(records, ds, metric, "day");
      return { mode: "calendar", cells: daily };
    }
    const rowDim = (ds.defaults && ds.defaults.heatRow) || ds.dimensions[0].key;
    const rows = DD.uniq(records.map((r) => String(r[rowDim]))).sort();
    const cols = DD.uniq(records.map((r) => String(r[ds.timeField]))).sort();
    const cells = [];
    rows.forEach((row) => {
      cols.forEach((col) => {
        const recs = records.filter((r) => String(r[rowDim]) === row && String(r[ds.timeField]) === col);
        cells.push({ row, col, value: aggregate(recs, metric, inferAgg(metric), ds), n: recs.length });
      });
    });
    return { mode: "matrix", rowDim, rows, cols, cells };
  }

  function extent(records, ds) {
    const times = DD.uniq(ds.records.map((r) => String(r[ds.timeField]))).sort();
    return {
      min: times[0],
      max: times[times.length - 1],
      minDate: boundStart(ds, times[0]),
      maxDate: boundEnd(ds, times[times.length - 1]),
    };
  }

  function topContributor(records, ds, dim, metric) {
    const rows = rank(records, ds, dim, metric).sort((a, b) => b.value - a.value);
    const total = rows.reduce((s, r) => s + r.value, 0) || 1;
    if (!rows.length) return null;
    return { name: rows[0].name, value: rows[0].value, share: rows[0].value / total, dim };
  }

  function insight(records, ds, chart, kpisNow) {
    if (!records.length) return "当前筛选无匹配明细，建议放宽时间或维度条件后再汇报。";
    const metric = (chart && chart.metric) || (ds.defaults && ds.defaults.trendMetric) || ds.measures[0].key;
    const dim = (ds.dimensions[0] && ds.dimensions[0].key) || "";
    const top = dim ? topContributor(records, ds, dim, metric) : null;
    const ser = series(records, ds, metric, ds.timeGrain);
    let peak = ser[0];
    let trough = ser[0];
    ser.forEach((p) => {
      if (!peak || p.value > peak.value) peak = p;
      if (!trough || p.value < trough.value) trough = p;
    });
    const kpi = (kpisNow && kpisNow[0]) || null;
    const yoy = kpi ? DD.fmtDelta(kpi.yoy) : "";
    const dimLabel = (ds.dimensions.find((d) => d.key === dim) || {}).label || dim;
    const metricLabel = ((ds.measures.find((m) => m.key === metric) || {}).label) || metric;
    const parts = [];
    if (top) parts.push(top.name + "是" + dimLabel + "第一贡献来源，占" + metricLabel + "的 " + DD.fmtPct(top.share));
    if (kpi) parts.push("整体" + kpi.label + "同比" + yoy);
    if (peak && trough && peak.key !== trough.key) {
      parts.push(peak.key + "录得峰值，" + trough.key + "出现低谷");
    }
    return parts.join("；") + "。";
  }

  DD.Query = {
    filter,
    aggregate,
    kpis,
    series,
    rank,
    funnel,
    composition,
    bubbles,
    heatmap,
    extent,
    insight,
    inferAgg,
    measureValue,
    quarterStart,
    quarterEnd,
    boundStart,
    boundEnd,
  };
})(window.DD = window.DD || {});
