/* ---------- State, filtering engine, aggregation and KPI maths ---------- */
const PRESET_IDS = ['ecommerce', 'saas', 'auto'];
const STORAGE_THEME_KEY = 'datadeck-theme-v1';
const CHART_TYPES = [
  { id: 'trend', label: '面积趋势图' },
  { id: 'bar', label: '水平柱状图' },
  { id: 'donut', label: '环形占比图' },
  { id: 'funnel', label: '转化漏斗图' },
  { id: 'bubble', label: '气泡散点图' },
  { id: 'heatmap', label: '热力矩阵' },
  { id: 'table', label: '数据表格' }
];
const TIME_PRESETS = [
  { id: 'last90', label: '近 90 天' },
  { id: 'last6', label: '近 6 个月' },
  { id: 'last12', label: '近 12 个月（默认）' },
  { id: 'all', label: '全部时间' }
];
const FUNNEL_WEIGHTS = [1, 0.62, 0.39, 0.263, 0.171, 0.078];

function finalizeDataset(data) {
  const dates = data.rows.map((r) => r[data.timeField]).filter(Boolean).sort();
  data.minDate = dates[0];
  data.maxDate = dates[dates.length - 1];
  data.fieldMap = {};
  data.fields.forEach((f) => { data.fieldMap[f.key] = f; });
  return data;
}
function getField(data, key) {
  return (data && data.fields.find((f) => f.key === key)) || { key, label: key || '指标', type: 'measure', format: 'number' };
}
function dimensionFields(data) {
  return data.fields.filter((f) => f.type === 'dimension' && !f.hidden);
}
function metricFields(data) {
  const keys = data.metricCatalog && data.metricCatalog.length ? data.metricCatalog : data.fields.filter((f) => f.type === 'measure' && f.additive).map((f) => f.key);
  return unique(keys).map((k) => getField(data, k));
}
function formatMetaForField(field) {
  return { format: field.format || 'number', currency: field.currency || 'USD' };
}
function funnelFormatMeta(data) {
  if (data.funnelBase) return formatMetaForField(getField(data, data.funnelBase));
  return { format: 'int' };
}
function formatFieldValue(data, fieldKey, value, opts = {}) {
  const f = getField(data, fieldKey);
  return fmtValue(value, formatMetaForField(f), Object.assign({ currency: f.currency || data.currency || 'USD' }, opts));
}

/* ---------- Time range presets ---------- */
function computePresetRange(data, preset) {
  const min = data.minDate, max = data.maxDate;
  if (preset === 'all') return { start: min, end: max };
  if (preset === 'custom') return null;
  const freq = data.frequency || 'day';
  let start;
  if (preset === 'last90') {
    start = addDays(max, -89);
  } else if (preset === 'last6') {
    if (freq === 'month') start = addMonths(startOfMonth(max), -5);
    else if (freq === 'quarter') start = addMonths(startOfQuarter(max), -3);
    else start = addDays(max, -181);
  } else {
    // last12
    if (freq === 'month') start = addMonths(startOfMonth(max), -11);
    else if (freq === 'quarter') start = addMonths(startOfQuarter(max), -9);
    else start = addDays(max, -364);
  }
  if (start < min) start = min;
  return { start, end: max };
}
function presetLabel(preset) {
  const item = TIME_PRESETS.find((p) => p.id === preset);
  return item ? item.label.replace('（默认）', '') : '自定义区间';
}

/* ---------- Cards ---------- */
function defaultCards(data) {
  const c = (id, type, extra) => Object.assign({
    id, type, metric: data.primaryMetric, dimension: data.rankDim,
    span: 1, h: 1, granularity: data.defaultGranularity, barSort: 'desc', topN: 99, customTitle: null
  }, extra);
  return [
    c('c1', 'trend', { metric: data.primaryMetric, span: 2 }),
    c('c2', 'funnel', { metric: data.funnelBase || data.primaryMetric, dimension: null, span: 1 }),
    c('c3', 'bar', { metric: data.primaryMetric, dimension: data.rankDim, span: 1 }),
    c('c4', 'bubble', { metric: (data.bubble && data.bubble.metric) || data.primaryMetric, dimension: null, span: 1 }),
    c('c5', 'donut', { metric: data.primaryMetric, dimension: data.donutDim, span: 1 }),
    c('c6', 'heatmap', { metric: data.primaryMetric, dimension: data.rankDim, span: 2 })
  ];
}
function metricLabelOf(data, key) { return getField(data, key).label || key; }
function dimLabelOf(data, key) { return getField(data, key).label || key; }
const GRAN_LABELS = { day: '日', week: '周', month: '月', quarter: '季度' };
function validGranOptions(data) {
  const freq = data.frequency || 'day';
  if (freq === 'day') return ['day', 'week', 'month'];
  if (freq === 'month') return ['month', 'quarter'];
  return ['quarter'];
}
function chartTitle(card, data) {
  if (card.customTitle) return card.customTitle;
  const m = metricLabelOf(data, card.metric);
  const d = card.dimension ? dimLabelOf(data, card.dimension) : '';
  if (card.type === 'trend') return `${m}趋势`;
  if (card.type === 'funnel') return '全链路转化漏斗';
  if (card.type === 'bar') return `${d || '维度'}${m}排行`;
  if (card.type === 'donut') return `${d || '维度'}${m}构成`;
  if (card.type === 'bubble') {
    const b = data.bubble || {};
    return `${m} × ${b.yLabel || '效率'}气泡矩阵`;
  }
  if (card.type === 'heatmap') {
    const hm = data.heatmap || {};
    return hm.mode === 'calendar' ? '大促与周末热力日历' : `${hm.rowLabel || dimLabelOf(data, hm.rowDim)} × 时间热力矩阵`;
  }
  if (card.type === 'table') return `${d || '维度'}${m}明细表`;
  return `${m}分析`;
}
function chartSubtitle(card, data) {
  const m = metricLabelOf(data, card.metric);
  if (card.type === 'trend') return `按${GRAN_LABELS[card.granularity] || '月'}聚合 · 悬停读数 · 点击时间点下钻`;
  if (card.type === 'funnel') return '相邻转化率与流失占比 · 点击阶段筛选该流失客群';
  if (card.type === 'bar') return `${card.topN >= 99 ? '全部项' : 'Top ' + card.topN} · ${card.barSort === 'asc' ? '升序' : '降序'} · 点击条形交叉筛选`;
  if (card.type === 'bubble') {
    const b = data.bubble || {};
    const sizeLabel = metricLabelOf(data, b.sizeMetric || card.metric);
    return `X ${m} · Y ${b.yLabel || '效率'} · 气泡 ${sizeLabel} · 支持框选局部点集`;
  }
  if (card.type === 'donut') return `扇区按 ${m} 占比 · 点击扇区或图例钻取`;
  if (card.type === 'heatmap') {
    const hm = data.heatmap || {};
    return hm.mode === 'calendar'
      ? `周内 × 周次 · 颜色映射 ${m} · 点击日期下钻`
      : `${hm.rowLabel || ''} × 时间矩阵 · 颜色映射 ${m} · 点击单元格钻取`;
  }
  if (card.type === 'table') return `按${card.dimension ? dimLabelOf(data, card.dimension) : '维度'}汇总 · 反映当前筛选结果`;
  return '';
}
function topNLabel(n) { return n >= 99 ? '全部' : `Top ${n}`; }

/* ---------- Filters ---------- */
function normalizeSearch(s) { return String(s || '').trim().toLowerCase(); }
function rowMatchesSearch(row, data, query) {
  const q = normalizeSearch(query);
  if (!q) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  const hay = dimensionFields(data).map((f) => String(row[f.key] == null ? '' : row[f.key]).toLowerCase()).join(' ');
  return tokens.every((t) => hay.includes(t));
}
function applyBaseFilters(data, filters, rangeOverride) {
  const range = rangeOverride || { start: filters.start, end: filters.end };
  const dimEntries = Object.entries(filters.dims || {}).filter(([, vals]) => vals && vals.length);
  const query = filters.search;
  return data.rows.filter((row) => {
    const t = row[data.timeField];
    if (range && range.start && t < range.start) return false;
    if (range && range.end && t > range.end) return false;
    for (let i = 0; i < dimEntries.length; i++) {
      const [field, vals] = dimEntries[i];
      if (!vals.includes(String(row[field] == null ? '' : row[field]))) return false;
    }
    if (!rowMatchesSearch(row, data, query)) return false;
    return true;
  });
}
function rowMatchesCondition(row, cond, data) {
  if (cond.match === 'day') return row[data.timeField] === cond.value;
  if (cond.match === 'month') return String(row[data.timeField]).slice(0, 7) === cond.value;
  if (cond.match === 'quarter') return quarterOf(row[data.timeField]).key === cond.value;
  if (cond.match === 'week') return weekStart(row[data.timeField]) === cond.value;
  if (cond.match === 'range') return row[data.timeField] >= cond.start && row[data.timeField] <= cond.end;
  return String(row[cond.field] == null ? '' : row[cond.field]) === String(cond.value);
}
function rowMatchesCross(row, cross, data) {
  if (!cross) return true;
  if (cross.kind === 'value') {
    const v = String(row[cross.field] == null ? '' : row[cross.field]);
    return cross.values.includes(v);
  }
  if (cross.kind === 'timeRange') {
    const t = row[data.timeField];
    return t >= cross.start && t <= cross.end;
  }
  if (cross.kind === 'pairs') {
    return cross.pairs.some((pair) => pair.conditions.every((cond) => rowMatchesCondition(row, cond, data)));
  }
  return true;
}
function applyCrossFilter(rows, cross, data) {
  if (!cross) return rows;
  return rows.filter((row) => rowMatchesCross(row, cross, data));
}
function rowsForCard(ctx, card) {
  const cross = ctx.state.filters.cross;
  if (cross && cross.sourceId === card.id) return ctx.baseRows;
  return ctx.filteredRows;
}
function buildContext() {
  const t0 = performance.now();
  const data = state.data;
  const baseRows = applyBaseFilters(data, state.filters);
  const cross = state.filters.cross;
  const filteredRows = applyCrossFilter(baseRows, cross, data);
  return { data, state, baseRows, filteredRows, t0 };
}

/* Shift cross filter for comparison windows (month-based buckets for monthly/quarterly data) */
function shiftCrossFilter(cross, deltaDays, deltaMonths) {
  if (!cross) return null;
  const monthsApprox = deltaMonths || Math.trunc(deltaDays / 30.44);
  if (cross.kind === 'timeRange') {
    return Object.assign({}, cross, { start: addDays(cross.start, deltaDays), end: addDays(cross.end, deltaDays) });
  }
  if (cross.kind === 'pairs') {
    return Object.assign({}, cross, {
      pairs: cross.pairs.map((pair) => ({
        conditions: pair.conditions.map((cond) => {
          if (cond.match === 'day') return Object.assign({}, cond, { value: addDays(cond.value, deltaDays) });
          if (cond.match === 'month') return Object.assign({}, cond, { value: addMonths(cond.value + '-01', monthsApprox).slice(0, 7) });
          if (cond.match === 'quarter') return Object.assign({}, cond, { value: quarterOf(addMonths(startOfQuarter(cond.value.slice(0, 4) + '-01-01'), monthsApprox + (Number(cond.value.slice(-1)) - 1) * 3)).key });
          if (cond.match === 'week') return Object.assign({}, cond, { value: addDays(cond.value, deltaDays) });
          if (cond.match === 'range') return Object.assign({}, cond, { start: addDays(cond.start, deltaDays), end: addDays(cond.end, deltaDays) });
          return cond;
        })
      }))
    });
  }
  return cross;
}
function comparisonPeriod(data, filters, compare) {
  if (!filters.start || !filters.end) return null;
  const freq = data.frequency || 'day';
  const start = filters.start, end = filters.end;
  let prevStart, prevEnd, deltaDays, deltaMonths;
  if (compare === 'yoy') {
    prevStart = addYears(start, -1);
    prevEnd = addYears(end, -1);
    deltaDays = diffDays(prevStart, start);
    deltaMonths = freq === 'day' ? -12 : -12;
  } else if (freq === 'month') {
    const n = Math.max(1, monthDiff(startOfMonth(start), startOfMonth(end)) + 1);
    prevStart = addMonths(start, -n);
    prevEnd = addMonths(end, -n);
    deltaMonths = -n;
    deltaDays = diffDays(prevStart, start);
  } else if (freq === 'quarter') {
    const nq = Math.max(1, Math.round(monthDiff(startOfQuarter(start), startOfQuarter(end)) / 3) + 1);
    const shift = nq * 3;
    prevStart = addMonths(start, -shift);
    prevEnd = addMonths(end, -shift);
    deltaMonths = -shift;
    deltaDays = diffDays(prevStart, start);
  } else {
    const len = diffDays(start, end) + 1;
    prevEnd = addDays(start, -1);
    prevStart = addDays(prevEnd, -(len - 1));
    deltaDays = -len;
    deltaMonths = 0;
  }
  return { start: prevStart, end: prevEnd, deltaDays, deltaMonths, compare };
}
function rowsForComparison(data, filters, period) {
  if (!period) return [];
  const range = { start: period.start, end: period.end };
  const base = applyBaseFilters(data, filters, range);
  const shiftedCross = shiftCrossFilter(filters.cross, period.deltaDays, period.deltaMonths);
  return applyCrossFilter(base, shiftedCross, data);
}

/* ---------- KPI computation ---------- */
function computeAggValue(rows, def) {
  if (!rows || !rows.length) return 0;
  switch (def.agg) {
    case 'sum': return sum(rows, (r) => Number(r[def.field]) || 0);
    case 'count': return rows.length;
    case 'diffSum': return sum(rows, (r) => (Number(r[def.field]) || 0) - (Number(r[def.otherField]) || 0));
    case 'avg': return sum(rows, (r) => Number(r[def.field]) || 0) / rows.length;
    case 'ratio': {
      const den = sum(rows, (r) => Number(r[def.denomField]) || 0);
      return den ? (sum(rows, (r) => Number(r[def.field]) || 0) / den) * (def.scale || 1) : 0;
    }
    case 'perUnit': {
      const den = sum(rows, (r) => Number(r[def.denomField]) || 0);
      return den ? (sum(rows, (r) => Number(r[def.field]) || 0) / den) * (def.scale || 1) : 0;
    }
    case 'weightedRatio': {
      const w = sum(rows, (r) => Number(r[def.weightField]) || 0);
      return w ? (sum(rows, (r) => (Number(r[def.field]) || 0) * (Number(r[def.weightField]) || 0)) / w) * (def.scale || 1) : 0;
    }
    case 'weightedAvg': {
      const w = sum(rows, (r) => Number(r[def.weightField]) || 0);
      return w ? sum(rows, (r) => (Number(r[def.field]) || 0) * (Number(r[def.weightField]) || 0)) / w : 0;
    }
    default: return sum(rows, (r) => Number(r[def.field]) || 0);
  }
}
function kpiFormatMeta(def) {
  return { format: def.format || 'number', currency: def.currency || 'USD' };
}
function kpiSeries(rows, def, data, points = 16) {
  if (!rows.length) return [];
  const times = rows.map((r) => parseISO(r[data.timeField]).getTime());
  const min = Math.min(...times), max = Math.max(...times);
  if (min === max) return [computeAggValue(rows, def)];
  const buckets = Array.from({ length: points }, () => []);
  const span = max - min + 1;
  rows.forEach((r, i) => {
    const t = times[i];
    const idx = Math.min(points - 1, Math.floor(((t - min) / span) * points));
    buckets[idx].push(r);
  });
  return buckets.filter((b) => b.length).map((b) => computeAggValue(b, def));
}
function computeKpiCards(ctx) {
  const data = ctx.data, filters = ctx.state.filters;
  return data.kpis.map((def) => {
    const value = computeAggValue(ctx.filteredRows, def);
    const period = comparisonPeriod(data, filters, def.compare || 'mom');
    const priorRows = period ? rowsForComparison(data, filters, period) : [];
    const priorValue = priorRows.length ? computeAggValue(priorRows, def) : null;
    let delta = null;
    if (priorValue != null && isFinite(priorValue)) {
      const abs = value - priorValue;
      let text, pct = null;
      if (def.format === 'percent') {
        text = `${abs > 0 ? '+' : abs < 0 ? '−' : ''}${Math.abs(abs).toFixed(1)}pp`;
      } else if (def.format === 'nps') {
        text = `${abs > 0 ? '+' : abs < 0 ? '−' : ''}${Math.abs(abs).toFixed(1)}pt`;
      } else if (priorValue === 0) {
        text = isFinite(abs) ? (abs === 0 ? '0.0%' : '新增') : '—';
      } else {
        pct = (abs / Math.abs(priorValue)) * 100;
        text = `${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct).toFixed(1)}%`;
      }
      delta = { abs, pct, text, direction: abs > 1e-9 ? 'up' : abs < -1e-9 ? 'down' : 'flat' };
    }
    return {
      def, value, priorValue, delta,
      display: fmtValue(value, kpiFormatMeta(def), { compact: true, currency: def.currency || data.currency }),
      compareWord: def.compare === 'yoy' ? '同比' : '环比',
      compareSub: def.compare === 'yoy' ? '较去年同期' : '较上期',
      spark: kpiSeries(ctx.filteredRows, def, data, 18),
      meta: kpiFormatMeta(def)
    };
  });
}

/* ---------- Generic aggregation helpers ---------- */
function aggregateBy(rows, dim, metricKey, data) {
  const map = new Map();
  rows.forEach((r) => {
    const name = String(r[dim] == null || r[dim] === '' ? '未分类' : r[dim]);
    if (!map.has(name)) map.set(name, { name, value: 0, count: 0 });
    const entry = map.get(name);
    entry.value += Number(r[metricKey]) || 0;
    entry.count++;
  });
  const arr = Array.from(map.values()).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'zh-Hans-CN'));
  const total = sum(arr, (x) => x.value);
  arr.forEach((x, i) => { x.rank = i + 1; x.share = total ? (x.value / total) * 100 : 0; x.total = total; });
  return arr;
}
function computeFunnelData(rows, data) {
  const baseField = data.funnelBase;
  const base = baseField ? sum(rows, (r) => Number(r[baseField]) || 0) : rows.length;
  let quality = 1;
  if (data.id === 'ecommerce') {
    const orders = sum(rows, (r) => Number(r.orders) || 0);
    const ret = orders ? sum(rows, (r) => (Number(r.returnFlag) || 0) * (Number(r.orders) || 0)) / orders : 0;
    quality = 1 - ret * 0.65;
  } else if (data.id === 'saas') {
    const npsDef = data.kpis.find((k) => k.agg === 'weightedAvg');
    const w = sum(rows, (r) => Number(r.activeSeats) || 0);
    const nps = w ? sum(rows, (r) => (Number(r.nps) || 0) * (Number(r.activeSeats) || 0)) / w : 48;
    quality = 0.88 + (nps / 100) * 0.24;
  } else if (data.id === 'auto') {
    const del = sum(rows, (r) => Number(r.deliveries) || 0);
    const lead = del ? sum(rows, (r) => (Number(r.leadDays) || 0) * (Number(r.deliveries) || 0)) / del : 38;
    quality = 1 + clamp((42 - lead) / 160, -0.08, 0.09);
  }
  const weights = [1, 0.62, 0.39, 0.263 * quality, 0.171 * quality, 0.078 * quality];
  const stages = weights.map((w, i) => ({ name: data.funnelStages[i], value: base * w }));
  for (let i = 0; i < stages.length; i++) {
    if (i === 0) {
      stages[i].convFromPrev = null; stages[i].churnFromPrev = null;
      stages[i].convToNext = stages[1].value ? (stages[1].value / stages[i].value) * 100 : 0;
    } else {
      stages[i].convFromPrev = stages[i - 1].value ? (stages[i].value / stages[i - 1].value) * 100 : 0;
      stages[i].churnFromPrev = 100 - stages[i].convFromPrev;
      stages[i].convToNext = i < stages.length - 1 && stages[i].value ? (stages[i + 1].value / stages[i].value) * 100 : null;
    }
  }
  let worstIdx = 0, worstChurn = -1;
  for (let i = 1; i < stages.length; i++) {
    if (stages[i].churnFromPrev > worstChurn) { worstChurn = stages[i].churnFromPrev; worstIdx = i; }
  }
  return {
    base, stages, format: funnelFormatMeta(data),
    overallConversion: stages[0].value ? (stages[stages.length - 1].value / stages[0].value) * 100 : 0,
    worstIdx, worstChurn
  };
}
function computeBubbleData(rows, data, card) {
  const b = data.bubble || { xDim: data.rankDim, yDim: data.groupDim, metric: data.primaryMetric, sizeMetric: data.primaryMetric, yMode: 'count', yLabel: '记录数', yFormat: 'int' };
  const xKey = b.xDim, yKey = b.yDim, xMetric = card.metric || b.metric || data.primaryMetric;
  const map = new Map();
  rows.forEach((r) => {
    const xName = String(r[xKey] == null ? '未分类' : r[xKey]);
    const yName = String(r[yKey] == null ? '未分类' : r[yKey]);
    const key = `${xName}|||${yName}`;
    if (!map.has(key)) map.set(key, { xName, yName, label: `${xName} · ${yName}`, xVal: 0, yNum: 0, yDen: 0, sizeVal: 0, count: 0 });
    const p = map.get(key);
    p.xVal += Number(r[xMetric]) || 0;
    p.sizeVal += Number(r[b.sizeMetric || xMetric]) || 0;
    p.count++;
    if (b.yMode === 'ratio' || b.yMode === 'perUnit') {
      p.yNum += Number(r[b.yField]) || 0;
      p.yDen += Number(r[b.yDenom]) || 0;
    } else if (b.yMode === 'weightedAvg') {
      p.yNum += (Number(r[b.yField]) || 0) * (Number(r[b.yWeight]) || 0);
      p.yDen += Number(r[b.yWeight]) || 0;
    }
  });
  const points = Array.from(map.values()).map((p) => {
    let yVal = 0;
    if (b.yMode === 'ratio' || b.yMode === 'perUnit') yVal = p.yDen ? (p.yNum / p.yDen) * (b.yScale || 1) : 0;
    else if (b.yMode === 'weightedAvg') yVal = p.yDen ? p.yNum / p.yDen : 0;
    else yVal = p.count;
    return Object.assign(p, { yVal });
  });
  const xField = getField(data, xMetric);
  return {
    b, points, xKey, yKey, xMetric,
    xLabel: metricLabelOf(data, xMetric),
    xFormat: formatMetaForField(xField),
    xCurrency: xField.currency || data.currency || 'USD',
    yLabel: b.yLabel || '指标',
    yFormat: b.yFormat || 'decimal',
    yCurrency: b.yCurrency || xField.currency || data.currency || 'USD',
    sizeLabel: metricLabelOf(data, b.sizeMetric || xMetric)
  };
}
function bubblePairCondition(point, b) {
  return { conditions: [{ field: b.xDim, value: point.xName }, { field: b.yDim, value: point.yName }] };
}
function computeTimeSeries(rows, data, metricKey, gran) {
  const buckets = new Map();
  rows.forEach((r) => {
    const date = r[data.timeField];
    if (!date) return;
    const b = timeBucketFor(date, gran);
    if (!buckets.has(b.key)) buckets.set(b.key, Object.assign({ value: 0, count: 0 }, b));
    const entry = buckets.get(b.key);
    entry.value += Number(r[metricKey]) || 0;
    entry.count++;
  });
  let arr = Array.from(buckets.values()).sort((a, b) => a.key.localeCompare(b.key));
  if (data.frequency === 'day' && gran === 'day' && arr.length > 1 && arr.length < 400) {
    // fill gaps inside the active display window for a continuous time axis
    const start = state.filters.start && state.filters.start > data.minDate ? state.filters.start : data.minDate;
    const end = state.filters.end && state.filters.end < data.maxDate ? state.filters.end : data.maxDate;
    const filled = [];
    let cur = start, guard = 0;
    const map = new Map(arr.map((x) => [x.key, x]));
    while (cur <= end && guard++ < 500) {
      if (map.has(cur)) filled.push(map.get(cur));
      else filled.push({ key: cur, start: cur, end: cur, label: dateShort(cur), full: dateLongCN(cur), short: cur, value: 0, count: 0 });
      cur = addDays(cur, 1);
    }
    arr = filled;
  }
  return arr;
}
function computeHeatmapData(rows, data, card, ctx) {
  const hm = data.heatmap || { mode: 'matrix', rowDim: data.rankDim, bucket: 'month', rowLabel: dimLabelOf(data, data.rankDim) };
  const metricKey = card.metric || data.primaryMetric;
  const field = getField(data, metricKey);
  const format = formatMetaForField(field);
  const currency = field.currency || data.currency || 'USD';
  const rowDim = hm.rowDim;
  const rowLabel = hm.rowLabel || dimLabelOf(data, rowDim);
  const total = sum(rows, (r) => Number(r[metricKey]) || 0);
  if (hm.mode === 'calendar') {
    const startBound = state.filters.start && state.filters.start > data.minDate ? state.filters.start : data.minDate;
    const endBound = state.filters.end && state.filters.end < data.maxDate ? state.filters.end : data.maxDate;
    const dayMap = new Map();
    rows.forEach((r) => {
      const d = r[data.timeField];
      if (!d) return;
      if (!dayMap.has(d)) dayMap.set(d, { value: 0, count: 0 });
      const e = dayMap.get(d); e.value += Number(r[metricKey]) || 0; e.count++;
    });
    const gridStart = weekStart(startBound);
    const gridEnd = addDays(weekStart(endBound), 6);
    const weeks = [];
    let cur = gridStart, guard = 0;
    while (cur <= gridEnd && guard++ < 120) {
      const days = [];
      for (let i = 0; i < 7; i++) {
        const iso = addDays(cur, i);
        days.push({ date: iso, value: (dayMap.get(iso) || { value: 0, count: 0 }).value, count: (dayMap.get(iso) || { count: 0 }).count, inRange: iso >= startBound && iso <= endBound });
      }
      weeks.push({ start: cur, days });
      cur = addDays(cur, 7);
    }
    let maxCell = 0, peak = null, low = null, weekendTotal = 0, weekdayTotal = 0;
    const validDays = [];
    weeks.forEach((w) => w.days.forEach((d) => {
      if (!d.inRange) return;
      validDays.push(d);
      if (d.value > maxCell) { maxCell = d.value; peak = d; }
      if (d.value > 0 && (!low || d.value < low.value)) low = d;
      if (weekdayIndex(d.date) >= 5) weekendTotal += d.value; else weekdayTotal += d.value;
    }));
    // Week sums for peak week comparison
    const weekSums = weeks.map((w) => ({ start: w.start, value: sum(w.days.filter((d) => d.inRange), (d) => d.value) }));
    let peakWeekIdx = 0;
    weekSums.forEach((w, i) => { if (w.value > weekSums[peakWeekIdx].value) peakWeekIdx = i; });
    const prevWeek = weekSums[peakWeekIdx - 1];
    const peakWeekDelta = prevWeek && prevWeek.value ? ((weekSums[peakWeekIdx].value - prevWeek.value) / prevWeek.value) * 100 : null;
    const avgDay = validDays.length ? sum(validDays, (d) => d.value) / validDays.length : 0;
    return {
      mode: 'calendar', weeks, maxCell, total, format, currency, metricKey, peak, low, avgDay,
      peakWeekDelta, weekendShare: total ? weekendTotal / total * 100 : 0,
      weekdayShare: total ? weekdayTotal / total * 100 : 0,
      insight: {
        peakText: peak ? `${dateLongCN(peak.date)} 峰值 ${fmtValue(peak.value, format, { compact: true, currency })}` : '暂无峰值',
        weekendText: `周末贡献 ${total ? (weekendTotal / total * 100).toFixed(1) : '0.0'}%（工作日 ${total ? (weekdayTotal / total * 100).toFixed(1) : '0.0'}%）`,
        lowText: low ? `${dateLongCN(low.date)} 低谷，仅为日均的 ${avgDay ? (low.value / avgDay * 100).toFixed(0) : '0'}%` : '窗口内暂无低谷',
        promoText: peakWeekDelta != null ? `峰值周环比 ${fmtSignedPct(peakWeekDelta)}` : '峰值周无上一周基数'
      }
    };
  }
  // Matrix mode
  const bucket = hm.bucket || 'month';
  const startBound = state.filters.start && state.filters.start > data.minDate ? state.filters.start : data.minDate;
  const endBound = state.filters.end && state.filters.end < data.maxDate ? state.filters.end : data.maxDate;
  let cols = [];
  if (bucket === 'quarter') {
    cols = quarterRange(startBound, endBound).map((start) => { const q = quarterOf(start); return { key: q.key, label: `${String(q.year).slice(2)} Q${q.q}`, full: q.label, condition: { field: data.timeField, match: 'quarter', value: q.key } }; });
  } else if (bucket === 'month') {
    cols = monthRange(startBound, endBound).map((ym) => ({ key: ym, label: monthLongCN(ym).replace(/^\d{2}(\d{2})年/, '$1年'), full: monthLongCN(ym), condition: { field: data.timeField, match: 'month', value: ym } }));
  } else if (bucket === 'week') {
    let cur = weekStart(startBound), guard = 0;
    while (cur <= endBound && guard++ < 120) {
      const end = addDays(cur, 6);
      cols.push({ key: cur, label: dateShort(cur), full: `${dateLongCN(cur)}–${dateShort(end)}`, condition: { field: data.timeField, match: 'range', start: cur, end } });
      cur = addDays(cur, 7);
    }
  } else {
    cols = dateSpan(startBound, endBound).map((iso) => ({ key: iso, label: dateShort(iso), full: dateLongCN(iso), condition: { field: data.timeField, match: 'day', value: iso } }));
  }
  // Rows ordered by appearance in the dataset (stable for presets) then by total
  const orderNames = [];
  data.rows.forEach((r) => { const v = String(r[rowDim] == null ? '未分类' : r[rowDim]); if (!orderNames.includes(v)) orderNames.push(v); });
  const valueMap = new Map();
  const rowTotals = new Map();
  rows.forEach((r) => {
    const rn = String(r[rowDim] == null ? '未分类' : r[rowDim]);
    const t = r[data.timeField];
    let colKey = null;
    if (bucket === 'quarter') colKey = quarterOf(t).key;
    else if (bucket === 'month') colKey = t.slice(0, 7);
    else if (bucket === 'week') colKey = weekStart(t);
    else colKey = t;
    const key = `${rn}|||${colKey}`;
    const cur = valueMap.get(key) || { value: 0, count: 0 };
    cur.value += Number(r[metricKey]) || 0; cur.count++;
    valueMap.set(key, cur);
    rowTotals.set(rn, (rowTotals.get(rn) || 0) + (Number(r[metricKey]) || 0));
  });
  const rowNames = orderNames.filter((n) => rowTotals.has(n) || rows.length === 0)
    .sort((a, b) => (rowTotals.get(b) || 0) - (rowTotals.get(a) || 0));
  let maxCell = 0, peak = null, low = null;
  const matrix = rowNames.map((rn) => cols.map((col) => {
    const entry = valueMap.get(`${rn}|||${col.key}`) || { value: 0, count: 0 };
    const cell = { row: rn, col, value: entry.value, count: entry.count };
    if (entry.value > maxCell) { maxCell = entry.value; peak = cell; }
    if (entry.count > 0 && entry.value > 0 && (!low || entry.value < low.value)) low = cell;
    return cell;
  }));
  return {
    mode: 'matrix', rowNames, cols, matrix, maxCell, total, format, currency, metricKey, rowDim, rowLabel, peak, low,
    insight: {
      peakText: peak ? `${peak.row} · ${peak.col.full} 峰值 ${fmtValue(peak.value, format, { compact: true, currency })}` : '暂无峰值',
      lowText: low ? `${low.row} · ${low.col.full} 低谷 ${fmtValue(low.value, format, { compact: true, currency })}` : '暂无低谷',
      avgText: `覆盖 ${rowNames.length} 个${rowLabel} × ${cols.length} 个周期`,
      focusText: `合计 ${fmtValue(total, format, { compact: true, currency })}`
    }
  };
}

/* ---------- Dynamic executive insights ---------- */
function fmtSigned(value, digits = 1) {
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(digits)}%`;
}
function primaryMetricName(data) {
  return metricLabelOf(data, data.primaryMetric);
}
function computeGlobalInsight(ctx) {
  const data = ctx.data, rows = ctx.filteredRows;
  if (!rows.length) return { sentence: '当前筛选条件下没有匹配记录，请放宽筛选条件以恢复洞察。', stats: [] };
  const metricKey = data.primaryMetric;
  const metricLabel = primaryMetricName(data);
  const dim = data.insightDim;
  const dimLabel = dimLabelOf(data, dim);
  const groups = aggregateBy(rows, dim, metricKey, data);
  const top = groups[0];
  // YoY overall
  const period = comparisonPeriod(data, state.filters, 'yoy');
  const priorRows = period ? rowsForComparison(data, state.filters, period) : [];
  const curTotal = sum(rows, (r) => Number(r[metricKey]) || 0);
  const priorTotal = sum(priorRows, (r) => Number(r[metricKey]) || 0);
  const yoy = priorTotal > 0 ? ((curTotal - priorTotal) / priorTotal) * 100 : null;
  // Monthly valley (use monthly aggregation so day count differences don't distort)
  const monthMap = new Map();
  rows.forEach((r) => {
    const ym = String(r[data.timeField]).slice(0, 7);
    monthMap.set(ym, (monthMap.get(ym) || 0) + (Number(r[metricKey]) || 0));
  });
  let low = null;
  const monthly = Array.from(monthMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  if (monthly.length >= 2) {
    const avg = sum(monthly, (m) => m[1]) / monthly.length;
    monthly.forEach(([ym, v]) => { if (!low || v < low.value) low = { ym, value: v, avg }; });
  }
  const topShare = sharePct(top.value, curTotal);
  const parts = [];
  parts.push(`${top.name}是${dimLabel}第一贡献来源，占${metricLabel}的 ${topShare.toFixed(1)}%`);
  if (yoy != null) parts.push(`整体${metricLabel}同比${yoy >= 0 ? '增长' : '下降'} ${Math.abs(yoy).toFixed(1)}%`);
  let lowText = '';
  if (low && low.avg > 0) {
    const dev = ((low.value - low.avg) / low.avg) * 100;
    if (dev < -2) {
      lowText = `${monthLongCN(low.ym)}${metricLabel}较月均低 ${Math.abs(dev).toFixed(1)}%，构成期内异常低谷`;
      parts.push(lowText);
    }
  }
  if (!lowText && monthly.length >= 2) {
    const high = monthly.slice().sort((a, b) => b[1] - a[1])[0];
    parts.push(`${monthLongCN(high[0])}为期内峰值月份`);
  }
  return {
    sentence: parts.join('；') + '。',
    top, topShare, yoy, low, monthly, dimLabel, metricLabel
  };
}
function computeSlideInsight(card, ctx) {
  const data = ctx.data, rows = rowsForCard(ctx, card);
  if (!rows.length) return '当前筛选无匹配数据，暂无本页解读。';
  const mLabel = metricLabelOf(data, card.metric);
  const fmtCell = (key, val, compact = true) => fmtValue(val, formatMetaForField(getField(data, key)), { compact, currency: getField(data, key).currency || data.currency });
  if (card.type === 'trend') {
    const series = computeTimeSeries(rows, data, card.metric, card.granularity).filter((x) => x.count > 0);
    if (!series.length) return '当前粒度下暂无时间序列数据。';
    const peak = series.reduce((a, b) => (b.value > a.value ? b : a));
    const low = series.reduce((a, b) => (b.value < a.value ? b : a));
    const first = series[0], last = series[series.length - 1];
    const growth = first.value ? ((last.value - first.value) / Math.abs(first.value)) * 100 : null;
    return `${peak.full}录得${mLabel}峰值 ${fmtCell(card.metric, peak.value)}，${low.full}为阶段低谷 ${fmtCell(card.metric, low.value)}${growth != null ? `；期末较期初${growth >= 0 ? '提升' : '回落'} ${Math.abs(growth).toFixed(1)}%` : ''}。`;
  }
  if (card.type === 'funnel') {
    const f = computeFunnelData(rows, data);
    const worstNext = f.stages[f.worstIdx].name;
    const prev = f.stages[f.worstIdx - 1].name;
    return `从${f.stages[0].name}到${f.stages[f.stages.length - 1].name}的整体转化率为 ${f.overallConversion.toFixed(1)}%，最大流失发生在「${prev} → ${worstNext}」，流失占比 ${f.worstChurn.toFixed(1)}%，是优先优化环节。`;
  }
  if (card.type === 'bar') {
    const groups = aggregateBy(rows, card.dimension, card.metric, data);
    if (!groups.length) return '当前维度下暂无排行数据。';
    const top = groups[0];
    const top3 = sum(groups.slice(0, 3), (g) => g.value);
    const top3Share = groups[0].total ? (top3 / groups[0].total) * 100 : 0;
    return `${top.name}以 ${fmtCell(card.metric, top.value)} 的${mLabel}位居${dimLabelOf(data, card.dimension)}第一，贡献 ${top.share.toFixed(1)}%；Top 3 合计占比 ${top3Share.toFixed(1)}%，头部集中度${top3Share >= 60 ? '较高' : '均衡'}。`;
  }
  if (card.type === 'donut') {
    const groups = aggregateBy(rows, card.dimension, card.metric, data);
    if (!groups.length) return '当前维度下暂无构成数据。';
    const top = groups[0];
    const top2 = sharePct(sum(groups.slice(0, 2), (g) => g.value), top.total);
    return `${top.name}贡献 ${top.share.toFixed(1)}% 的${mLabel}，为${dimLabelOf(data, card.dimension)}第一大来源；前两大分项合计占比 ${top2.toFixed(1)}%。`;
  }
  if (card.type === 'bubble') {
    if (rows.length < 1) return '当前筛选下暂无气泡细分。';
    const bd = computeBubbleData(rows, data, card);
    if (!bd.points.length) return '当前筛选下暂无气泡细分。';
    const maxX = bd.points.reduce((a, b) => (b.xVal > a.xVal ? b : a));
    const maxY = bd.points.reduce((a, b) => (b.yVal > a.yVal ? b : a));
    const yFmt = (v) => fmtValue(v, bd.yFormat, { compact: true, currency: bd.yCurrency });
    const xFmt = (v) => fmtValue(v, bd.xFormat, { compact: true, currency: bd.xCurrency });
    if (maxX === maxY) return `${maxX.label} 同时拥有最高规模（${bd.xLabel} ${xFmt(maxX.xVal)}）与最高${bd.yLabel}（${yFmt(maxX.yVal)}），规模与效率兼备。`;
    return `${maxX.label} 的${bd.xLabel}规模最高（${xFmt(maxX.xVal)}，${bd.yLabel} ${yFmt(maxX.yVal)}）；${maxY.label} 的${bd.yLabel}最高（${yFmt(maxY.yVal)}），但规模为 ${xFmt(maxY.xVal)}，属于效率型细分。`;
  }
  if (card.type === 'heatmap') {
    const hd = computeHeatmapData(rows, data, card, ctx);
    if (hd.mode === 'calendar') {
      return `${hd.insight.peakText}，${hd.insight.promoText}；${hd.insight.weekendText}，周内消费节奏差异明显。`;
    }
    return `${hd.insight.peakText}；${hd.insight.lowText}；矩阵覆盖 ${hd.rowNames.length} 个${hd.rowLabel}与 ${hd.cols.length} 个周期，${hd.insight.focusText}。`;
  }
  if (card.type === 'table') {
    const groups = aggregateBy(rows, card.dimension, card.metric, data);
    if (!groups.length) return '当前筛选下暂无明细数据。';
    const top = groups[0];
    return `当前视图共聚合 ${groups.length} 个${dimLabelOf(data, card.dimension)}分组；${top.name}贡献最高，占${mLabel}的 ${top.share.toFixed(1)}%，金额为 ${fmtCell(card.metric, top.value)}。`;
  }
  return '当前卡片暂无洞察摘要。';
}