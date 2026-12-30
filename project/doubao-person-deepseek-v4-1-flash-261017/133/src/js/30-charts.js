/* ---------- Six interactive SVG/HTML chart renderers + chart event bindings ---------- */

/* Tooltip helpers */
function tipHtml(title, sub, rows, hint) {
  return `<div class="tt-title">${esc(title)}</div>${sub ? `<div class="tt-sub">${esc(sub)}</div>` : ''}` +
    rows.map((r) => `<div class="tt-row"><span>${r.swatch ? `<i class="tt-swatch" style="background:${r.swatch}"></i>` : ''}${esc(r.label)}</span><b>${esc(r.value)}</b></div>`).join('') +
    (hint ? `<div class="tt-hint">${esc(hint)}</div>` : '');
}
function tipAttr(html) { return ` data-tip="${esc(html)}"`; }
function emptyChartHtml(title, sub) {
  return `<div class="empty-chart">
    <div class="empty-icon">${icon('search', 20)}</div>
    <b>${esc(title || '当前筛选下暂无数据')}</b>
    <span>${esc(sub || '请调整筛选条件，或点击顶部「清空全部」恢复默认视图')}</span>
  </div>`;
}
function truncateLabel(str, maxChars) {
  const s = String(str);
  if (s.length <= maxChars) return s;
  return s.slice(0, Math.max(1, maxChars - 1)) + '…';
}
function svgClusterGradient(id, colorVar) {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="${colorVar}" stop-opacity=".30"></stop>
    <stop offset="72%" stop-color="${colorVar}" stop-opacity=".06"></stop>
    <stop offset="100%" stop-color="${colorVar}" stop-opacity="0"></stop>
  </linearGradient>`;
}
function polarPoint(cx, cy, r, angleDeg) {
  const rad = angleDeg * Math.PI / 180;
  return { x: cx + r * Math.sin(rad), y: cy - r * Math.cos(rad) };
}
function donutArcPath(cx, cy, rOuter, rInner, startAngle, endAngle) {
  const span = Math.max(0.01, endAngle - startAngle);
  if (span >= 359.9) endAngle = startAngle + 359.9;
  const p1 = polarPoint(cx, cy, rOuter, startAngle);
  const p2 = polarPoint(cx, cy, rOuter, endAngle);
  const p3 = polarPoint(cx, cy, rInner, endAngle);
  const p4 = polarPoint(cx, cy, rInner, startAngle);
  const large = endAngle - startAngle > 180 ? 1 : 0;
  return `M${p1.x.toFixed(2)},${p1.y.toFixed(2)} A${rOuter},${rOuter} 0 ${large} 1 ${p2.x.toFixed(2)},${p2.y.toFixed(2)} L${p3.x.toFixed(2)},${p3.y.toFixed(2)} A${rInner},${rInner} 0 ${large} 0 ${p4.x.toFixed(2)},${p4.y.toFixed(2)} Z`;
}
function heatLevel(value, max) {
  if (!value || value <= 0 || !max) return 0;
  const f = value / max;
  if (f <= 0.12) return 1;
  if (f <= 0.28) return 2;
  if (f <= 0.5) return 3;
  if (f <= 0.78) return 4;
  return 5;
}

/* ================= 1. Smooth area trend ================= */
function renderTrendChart(card, ctx, W, H) {
  const data = ctx.data;
  const rows = rowsForCard(ctx, card);
  const gran = card.granularity || data.defaultGranularity;
  const series = computeTimeSeries(rows, data, card.metric, gran);
  if (!series.length || series.every((s) => !s.count)) return emptyChartHtml();
  const field = getField(data, card.metric);
  const format = formatMetaForField(field);
  const currency = field.currency || data.currency || 'USD';
  const values = series.map((s) => s.value);
  const tickInfo = niceTicks(Math.min(0, ...values), Math.max(1, ...values), 4);
  const m = { l: W < 460 ? 44 : 54, r: 18, t: 14, b: 28 };
  const plotW = Math.max(80, W - m.l - m.r);
  const plotH = Math.max(70, H - m.t - m.b);
  const xAt = (i) => series.length === 1 ? m.l + plotW / 2 : m.l + (i / (series.length - 1)) * plotW;
  const yAt = (v) => m.t + plotH - ((v - tickInfo.min) / (tickInfo.max - tickInfo.min || 1)) * plotH;
  const pts = series.map((d, i) => ({ x: xAt(i), y: yAt(d.value), value: d.value, count: d.count, key: d.key, start: d.start, end: d.end, label: d.label, full: d.full }));
  const linePath = smoothPath(pts, 0.82);
  const baseY = m.t + plotH;
  const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(2)},${baseY.toFixed(2)} L${pts[0].x.toFixed(2)},${baseY.toFixed(2)} Z`;
  const gradId = `trend-grad-${card.id}-${ctx.renderSuffix || 'g'}`;
  const cross = ctx.state.filters.cross;
  const ownSel = cross && cross.sourceId === card.id && cross.kind === 'timeRange';
  const step = series.length > 1 ? plotW / (series.length - 1) : plotW;

  // Selection band + point
  let highlightSvg = '';
  let selPts = [];
  if (ownSel) selPts = pts.filter((p) => p.start <= cross.end && p.end >= cross.start);
  if (selPts.length) {
    const first = selPts[0], last = selPts[selPts.length - 1];
    const x1 = clamp(first.x - step / 2, m.l, m.l + plotW);
    const x2 = clamp(last.x + step / 2, m.l, m.l + plotW);
    highlightSvg = `<rect x="${x1.toFixed(1)}" y="${m.t}" width="${Math.max(2, x2 - x1).toFixed(1)}" height="${plotH}" fill="var(--accent)" opacity=".085"></rect>
      <line x1="${last.x.toFixed(2)}" y1="${m.t}" x2="${last.x.toFixed(2)}" y2="${baseY}" stroke="var(--accent)" stroke-width="1.2" stroke-dasharray="3 3" opacity=".70"></line>
      <circle cx="${last.x.toFixed(2)}" cy="${last.y.toFixed(2)}" r="4.6" fill="var(--series-1)" stroke="var(--surface)" stroke-width="2"></circle>`;
  }

  // Grid + y labels
  const gridSvg = tickInfo.ticks.map((t) => {
    const y = yAt(t);
    return `<line x1="${m.l}" y1="${y.toFixed(2)}" x2="${m.l + plotW}" y2="${y.toFixed(2)}" stroke="var(--grid)" stroke-width="1"></line>
      <text x="${m.l - 8}" y="${(y + 3.4).toFixed(2)}" text-anchor="end" font-size="10" fill="var(--muted)" style="font-family:var(--font-num)">${esc(axisFmt(t, format.format, currency))}</text>`;
  }).join('');

  // X labels
  const maxLabels = Math.max(3, Math.floor(plotW / 88));
  const labelIdxs = [];
  if (series.length <= maxLabels) {
    for (let i = 0; i < series.length; i++) labelIdxs.push(i);
  } else {
    for (let i = 0; i < maxLabels; i++) labelIdxs.push(Math.round(i * (series.length - 1) / (maxLabels - 1)));
  }
  const xLabels = unique(labelIdxs).map((i) => {
    const x = xAt(i);
    const anchor = i === 0 ? 'start' : i === series.length - 1 ? 'end' : 'middle';
    return `<text x="${x.toFixed(2)}" y="${H - 7}" text-anchor="${anchor}" font-size="10" fill="var(--muted)" style="font-family:var(--font-num)">${esc(series[i].label)}</text>`;
  }).join('');

  const svg = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(chartTitle(card, data))}折线面积图" preserveAspectRatio="none">
    <defs>${svgClusterGradient(gradId, 'var(--series-1)')}</defs>
    ${highlightSvg}
    ${gridSvg}
    <line x1="${m.l}" y1="${baseY}" x2="${m.l + plotW}" y2="${baseY}" stroke="var(--line)" stroke-width="1"></line>
    <path d="${areaPath}" fill="url(#${gradId})"></path>
    <path d="${linePath}" fill="none" stroke="var(--series-1)" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round"></path>
    ${selPts.length ? '' : `<circle cx="${pts[pts.length - 1].x.toFixed(2)}" cy="${pts[pts.length - 1].y.toFixed(2)}" r="3.2" fill="var(--series-1)" stroke="var(--surface)" stroke-width="1.6"></circle>`}
    ${xLabels}
    <g class="trend-crosshair" opacity="0" pointer-events="none">
      <line class="trend-cross-line" x1="0" y1="${m.t}" x2="0" y2="${baseY}" stroke="var(--line-strong)" stroke-width="1" stroke-dasharray="3 3"></line>
      <circle class="trend-cross-dot" cx="0" cy="0" r="4.2" fill="var(--series-1)" stroke="var(--surface)" stroke-width="2"></circle>
    </g>
  </svg>`;

  // Store layout for bindings via a tiny JSON-safe dataset on wrapper
  return `<div class="trend-wrap" data-trend-wrap="1" data-trend-l="${m.l}" data-trend-w="${plotW}" data-trend-h="${plotH}" data-trend-top="${m.t}" data-trend-n="${series.length}">${svg}</div>
    <div class="chart-payload trend-data" hidden>${esc(JSON.stringify({ pts, gran, format, currency }))}</div>`;
}

function bindTrendEvents(card, canvas, ctx, W, H) {
  const wrap = canvas.querySelector('.trend-wrap');
  if (!wrap) return;
  const svg = wrap.querySelector('svg');
  const dataEl = canvas.querySelector('.trend-data');
  if (!svg || !dataEl) return;
  let payload;
  try { payload = JSON.parse(dataEl.textContent); } catch (e) { return; }
  const { pts, gran, format, currency } = payload;
  const l = +wrap.dataset.trendL, plotW = +wrap.dataset.trendW, top = +wrap.dataset.trendTop, plotH = +wrap.dataset.trendH, n = +wrap.dataset.trendN;
  const crossLine = svg.querySelector('.trend-cross-line');
  const crossDot = svg.querySelector('.trend-cross-dot');
  const crossGroup = svg.querySelector('.trend-crosshair');
  const data = ctx.data;
  const metricLabel = metricLabelOf(data, card.metric);
  const idxFromEvent = (e) => {
    const rect = svg.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (W / rect.width);
    if (x < l - 6 || x > l + plotW + 6) return -1;
    if (n <= 1) return 0;
    return clamp(Math.round(((x - l) / plotW) * (n - 1)), 0, n - 1);
  };
  const showForIndex = (idx, clientX, clientY) => {
    const d = pts[idx];
    crossGroup.setAttribute('opacity', '1');
    crossLine.setAttribute('x1', d.x); crossLine.setAttribute('x2', d.x);
    crossDot.setAttribute('cx', d.x); crossDot.setAttribute('cy', d.y);
    const prev = idx > 0 ? pts[idx - 1].value : null;
    const chg = prev ? ((d.value - prev) / Math.abs(prev)) * 100 : null;
    const html = tipHtml(d.full, `${GRAN_LABELS[gran] || ''}粒度 · ${data.name}`, [
      { label: metricLabel, value: fmtValue(d.value, format, { currency }) },
      { label: '环比上一点', value: chg == null ? '—' : fmtSignedPct(chg) },
      { label: '明细条数', value: (d.count || 0).toLocaleString('en-US') }
    ], '点击该时间点，联动筛选其余图表与 KPI');
    showTooltipHtml(html, clientX, clientY);
  };
  svg.addEventListener('pointermove', (e) => {
    const idx = idxFromEvent(e);
    if (idx < 0) {
      crossGroup.setAttribute('opacity', '0');
      hideTooltip();
      return;
    }
    showForIndex(idx, e.clientX, e.clientY);
  });
  svg.addEventListener('pointerleave', () => {
    crossGroup.setAttribute('opacity', '0');
    hideTooltip();
  });
  svg.addEventListener('click', (e) => {
    const idx = idxFromEvent(e);
    if (idx < 0) return;
    const d = pts[idx];
    applyCrossSelection({
      kind: 'timeRange', field: data.timeField, start: d.start, end: d.end,
      label: `时间 · ${d.full}`, sourceId: card.id
    });
  });
}

/* ================= 2. Conversion funnel ================= */
function renderFunnelChart(card, ctx, W, H) {
  const data = ctx.data;
  const rows = rowsForCard(ctx, card);
  const fd = computeFunnelData(rows, data);
  if (!fd.base || fd.base <= 0) return emptyChartHtml();
  const footerH = 24;
  const chartH = Math.max(150, H - footerH);
  const n = fd.stages.length;
  const leftW = W < 560 ? 68 : 82;
  const rightW = W < 560 ? 128 : 154;
  const funnelW = Math.max(120, W - leftW - rightW - 18);
  const cx = leftW + funnelW / 2;
  const gap = 5;
  const stageH = clamp((chartH - 12 - gap * (n - 1)) / n, 20, ctx.presentation ? 84 : 44);
  const totalH = stageH * n + gap * (n - 1);
  const startY = Math.max(4, (chartH - totalH) / 2);
  const fmt = fd.format;
  const cross = ctx.state.filters.cross;
  const ownSel = cross && cross.sourceId === card.id && cross.kind === 'value' && cross.field === 'dropStage';
  const selectedName = ownSel && cross.values.length === 1 ? cross.values[0] : null;
  const maxVal = fd.stages[0].value || 1;

  const rowsSvg = fd.stages.map((st, i) => {
    const y = startY + i * (stageH + gap);
    const topVal = st.value, bottomVal = i < n - 1 ? fd.stages[i + 1].value : st.value * 0.86;
    const wTop = Math.max(8, (topVal / maxVal) * funnelW);
    const wBottom = Math.max(7, (bottomVal / maxVal) * funnelW);
    const isSel = selectedName === st.name;
    const dimmed = selectedName && !isSel;
    const opacity = dimmed ? 0.22 : (0.92 - i * 0.105);
    const poly = `${(cx - wTop / 2).toFixed(1)},${y.toFixed(1)} ${(cx + wTop / 2).toFixed(1)},${y.toFixed(1)} ${(cx + wBottom / 2).toFixed(1)},${(y + stageH).toFixed(1)} ${(cx - wBottom / 2).toFixed(1)},${(y + stageH).toFixed(1)}`;
    const valueStr = fmtValue(st.value, fmt, { compact: true });
    const subLine = i === 0
      ? '起始阶段 · 100%'
      : `↓${st.convFromPrev.toFixed(1)}% · 流失 ${(st.churnFromPrev).toFixed(1)}%`;
    const tip = tipHtml(st.name, i === 0 ? '漏斗起点' : `相对上一阶段「${fd.stages[i - 1].name}」`, [
      { label: '阶段规模', value: fmtValue(st.value, fmt, {}) },
      { label: i === 0 ? '起始占比' : '相邻转化率', value: i === 0 ? '100.0%' : `${st.convFromPrev.toFixed(1)}%` },
      { label: i === 0 ? '阶段序号' : '流失占比', value: i === 0 ? `1 / ${n}` : `${st.churnFromPrev.toFixed(1)}%` }
    ], selectedName === st.name ? '再次点击取消筛选' : '点击筛选「主要流失阶段」为该阶段的客群');
    return `<g class="funnel-stage${isSel ? ' selected' : ''}${dimmed ? ' dimmed' : ''}" data-funnel-stage="${esc(st.name)}" data-stage-index="${i}" role="button" tabindex="0" aria-label="${esc(st.name)}，规模 ${esc(valueStr)}${i === 0 ? '' : `，转化率 ${st.convFromPrev.toFixed(1)}%`}"${tipAttr(tip)}>
      <rect x="${leftW - 2}" y="${y.toFixed(1)}" width="${funnelW + 4 + rightW + 14}" height="${stageH.toFixed(1)}" fill="transparent" pointer-events="all"></rect>
      <text x="${leftW - 12}" y="${(y + stageH / 2 + 4).toFixed(1)}" text-anchor="end" font-size="${W < 560 ? 10.5 : 11.5}" font-weight="600" fill="var(--ink-2)" class="svg-label">${esc(truncateLabel(st.name, 6))}</text>
      <polygon points="${poly}" fill="var(--series-1)" fill-opacity="${opacity.toFixed(2)}" stroke="${isSel ? 'var(--ink)' : 'var(--surface)'}" stroke-width="${isSel ? 1.8 : 1.1}" stroke-linejoin="round"></polygon>
      <text x="${leftW + funnelW + 14}" y="${(y + stageH / 2 - 2).toFixed(1)}" font-size="${W < 560 ? 11.5 : 12.5}" font-weight="650" fill="var(--ink)" style="font-family:var(--font-num)">${esc(valueStr)}</text>
      <text x="${leftW + funnelW + 14}" y="${(y + stageH / 2 + 11).toFixed(1)}" font-size="${W < 560 ? 8.8 : 9.5}" fill="${i > 0 && i === fd.worstIdx ? 'var(--up)' : 'var(--muted)'}">${esc(subLine)}</text>
    </g>`;
  }).join('');

  const worst = fd.stages[fd.worstIdx];
  const footer = `<div class="funnel-foot">
    <span>整体转化 <b>${fd.overallConversion.toFixed(1)}%</b></span>
    <span class="funnel-sep"></span>
    <span>最大流失 <b>${esc(fd.stages[fd.worstIdx - 1].name)} → ${esc(worst.name)}</b>（${fd.worstChurn.toFixed(1)}%）</span>
  </div>`;

  const svg = `<svg viewBox="0 0 ${W} ${chartH}" width="${W}" height="${chartH}" role="img" aria-label="转化漏斗图" preserveAspectRatio="none">
    ${rowsSvg}
  </svg>`;
  return `<div class="funnel-wrap"><div class="funnel-svg" style="height:calc(100% - 24px)">${svg}</div>${footer}</div>`;
}

/* ================= 3. Horizontal ranking bars ================= */
function renderBarChart(card, ctx, W, H) {
  const data = ctx.data;
  const rows = rowsForCard(ctx, card);
  const all = aggregateBy(rows, card.dimension, card.metric, data);
  if (!all.length) return emptyChartHtml();
  const topN = card.topN >= 99 ? all.length : Math.min(card.topN, all.length);
  const topGroups = all.slice(0, topN);
  const groups = card.barSort === 'asc' ? topGroups.slice().reverse() : topGroups;
  const field = getField(data, card.metric);
  const format = formatMetaForField(field);
  const currency = field.currency || data.currency || 'USD';
  const dimLabel = dimLabelOf(data, card.dimension);
  const metricLabel = metricLabelOf(data, card.metric);
  const maxV = Math.max(...groups.map((g) => g.value), 1);
  const leftW = clamp(W * 0.19, 72, 112);
  const rightW = clamp(W * 0.13, 62, 86);
  const topPad = 15;
  const plotW = Math.max(60, W - leftW - rightW - 4);
  const plotH = Math.max(40, H - topPad - 4);
  const rowStep = plotH / groups.length;
  const barH = clamp(rowStep * 0.5, 8, 18);
  const startY = topPad + Math.max(0, (plotH - rowStep * groups.length) / 2);
  const maxChars = Math.max(3, Math.floor((leftW - 10) / 11.5));
  const cross = ctx.state.filters.cross;
  const ownSel = cross && cross.sourceId === card.id && cross.kind === 'value' && cross.field === card.dimension;
  const selectedVals = ownSel ? cross.values : [];

  const gridSvg = [0, 0.5, 1].map((frac, i) => {
    const x = leftW + frac * plotW;
    return `<line x1="${x.toFixed(1)}" y1="${topPad - 3}" x2="${x.toFixed(1)}" y2="${topPad + plotH}" stroke="var(--grid)" stroke-width="1" ${frac === 0 ? '' : 'stroke-dasharray="3 4"'}></line>
      ${i === 0 ? '' : `<text x="${x.toFixed(1)}" y="${topPad - 6}" text-anchor="${frac === 1 ? 'end' : 'middle'}" font-size="9" fill="var(--faint)" style="font-family:var(--font-num)">${esc(axisFmt(maxV * frac, format.format, currency))}</text>`}`;
  }).join('');

  const rowsSvg = groups.map((g) => {
    const colorIdx = (all.findIndex((a) => a.name === g.name) % 7) + 1;
    const y = startY + (groups.indexOf(g)) * rowStep;
    const cy = y + rowStep / 2;
    const barW = Math.max(2.5, (g.value / maxV) * plotW);
    const isSel = selectedVals.includes(g.name);
    const dimmed = ownSel && !isSel;
    const dimmedClass = dimmed ? ' dimmed' : '';
    const tip = tipHtml(g.name, `${dimLabel} · 排名第 ${g.rank} / ${all.length}`, [
      { label: metricLabel, value: fmtValue(g.value, format, { currency }) },
      { label: '占比', value: `${g.share.toFixed(1)}%` },
      { label: '明细条数', value: g.count.toLocaleString('en-US') }
    ], isSel ? '再次点击取消筛选' : `点击仅保留「${g.name}」，联动其余图表与 KPI`);
    return `<g class="bar-row${isSel ? ' selected' : ''}${dimmedClass}" data-bar-row="1" data-bar-value="${esc(g.name)}" data-bar-dim="${esc(card.dimension)}" role="button" tabindex="0" aria-label="${esc(g.name)}，${esc(metricLabel)} ${esc(fmtValue(g.value, format, { currency }))}"${tipAttr(tip)}>
      <rect x="0" y="${y.toFixed(1)}" width="${W}" height="${rowStep.toFixed(1)}" fill="transparent" pointer-events="all"></rect>
      <text x="${leftW - 10}" y="${(cy + 3.6).toFixed(1)}" text-anchor="end" font-size="11.5" font-weight="600" fill="${isSel ? 'var(--accent-strong)' : 'var(--ink-2)'}" class="svg-label">${esc(truncateLabel(g.name, maxChars))}</text>
      <rect class="bar-track" x="${leftW}" y="${(cy - barH / 2).toFixed(1)}" width="${plotW}" height="${barH.toFixed(1)}" rx="${(barH / 2).toFixed(1)}" fill="var(--surface-2)"></rect>
      <rect class="bar-rect" x="${leftW}" y="${(cy - barH / 2).toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="${(barH / 2).toFixed(1)}" fill="var(--series-${colorIdx})"></rect>
      <text x="${W - 2}" y="${(cy + 3.8).toFixed(1)}" text-anchor="end" font-size="11.5" font-weight="650" fill="var(--ink)" style="font-family:var(--font-num)">${esc(fmtValue(g.value, format, { compact: true, currency }))}</text>
    </g>`;
  }).join('');

  return `<div class="bar-wrap"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(chartTitle(card, data))}" preserveAspectRatio="none">
    ${gridSvg}
    ${rowsSvg}
  </svg></div>`;
}

/* ================= 4. Donut composition ================= */
function renderDonutChart(card, ctx, W, H) {
  const data = ctx.data;
  const rows = rowsForCard(ctx, card);
  const all = aggregateBy(rows, card.dimension, card.metric, data);
  if (!all.length) return emptyChartHtml();
  let items = all.map((x) => Object.assign({}, x, { members: [x.name] }));
  if (items.length > 6) {
    const rest = items.slice(5);
    items = items.slice(0, 5).concat([{
      name: '其他', value: sum(rest, (r) => r.value), share: sum(rest, (r) => r.share), count: sum(rest, (r) => r.count),
      members: rest.map((r) => r.name), rank: 6, colorIdx: 6
    }]);
  }
  const total = sum(items, (x) => x.value);
  if (!total) return emptyChartHtml();
  const field = getField(data, card.metric);
  const format = formatMetaForField(field);
  const currency = field.currency || data.currency || 'USD';
  const dimLabel = dimLabelOf(data, card.dimension);
  const metricLabel = metricLabelOf(data, card.metric);
  const cross = ctx.state.filters.cross;
  const ownSel = cross && cross.sourceId === card.id && cross.kind === 'value' && cross.field === card.dimension;
  const selectedVals = ownSel ? cross.values : [];
  const isSelectedItem = (it) => ownSel && it.members.some((m) => selectedVals.includes(m)) && selectedVals.length <= it.members.length;
  const selectedItem = ownSel ? items.find((it) => it.members.some((m) => selectedVals.includes(m)) && selectedVals.length === 1) : null;

  const size = 200, cx = 100, cy = 100, rOuter = 86, rInner = 57;
  let angle = 0;
  const gapDeg = items.length > 1 ? 1.4 : 0;
  const arcs = items.map((it) => {
    const frac = it.value / total;
    const start = angle + gapDeg / 2;
    angle += frac * 360;
    const end = Math.max(start + 1.2, angle - gapDeg / 2);
    const colorIdx = (it.colorIdx || ((all.findIndex((a) => a.name === it.name) % 7) + 1));
    return Object.assign({}, it, { start, end, colorIdx, share: frac * 100 });
  });

  const slicesSvg = arcs.map((it) => {
    const sel = isSelectedItem(it);
    const dimmed = ownSel && !sel;
    const tip = tipHtml(it.name, `${dimLabel} · ${metricLabel}占比`, [
      { label: metricLabel, value: fmtValue(it.value, format, { currency }) },
      { label: '占比', value: `${it.share.toFixed(1)}%` },
      { label: '明细条数', value: it.count.toLocaleString('en-US') }
    ], sel ? '再次点击取消钻取' : '点击扇区联动筛选其余图表与 KPI');
    return `<path class="donut-slice${sel ? ' selected' : ''}${dimmed ? ' dimmed' : ''}" d="${donutArcPath(cx, cy, rOuter, rInner, it.start, it.end)}" fill="var(--series-${it.colorIdx})" role="button" tabindex="0" aria-label="${esc(it.name)}，占比 ${it.share.toFixed(1)}%" data-donut-slice="1" data-donut-name="${esc(it.name)}" data-donut-members="${esc(encodeURIComponent(JSON.stringify(it.members)))}"${tipAttr(tip)}></path>`;
  }).join('');

  const centerMain = selectedItem ? `${selectedItem.share.toFixed(1)}%` : fmtValue(total, format, { compact: true, currency });
  const centerSub = selectedItem ? truncateLabel(selectedItem.name, 6) : metricLabel;
  const centerSub2 = selectedItem ? metricLabel : '合计';

  const legendHtml = arcs.map((it) => {
    const sel = isSelectedItem(it);
    const dimmed = ownSel && !sel;
    return `<button class="legend-row${sel ? ' selected' : ''}${dimmed ? ' dimmed' : ''}" type="button" data-donut-legend="1" data-donut-name="${esc(it.name)}" data-donut-members="${esc(encodeURIComponent(JSON.stringify(it.members)))}" aria-pressed="${sel ? 'true' : 'false'}">
      <span class="legend-swatch" style="background:var(--series-${it.colorIdx})"></span>
      <span class="legend-name">${esc(it.name)}</span>
      <span class="legend-val">${esc(fmtValue(it.value, format, { compact: true, currency }))}</span>
      <span class="legend-pct">${it.share.toFixed(1)}%</span>
    </button>`;
  }).join('');

  const narrow = W < 450;
  return `<div class="donut-layout${narrow ? ' stacked' : ''}">
    <div class="donut-svg-wrap">
      <svg viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(chartTitle(card, data))}" class="donut-svg">
        <circle cx="${cx}" cy="${cy}" r="${(rOuter + rInner) / 2}" fill="none" stroke="var(--surface-2)" stroke-width="${rOuter - rInner}"></circle>
        ${slicesSvg}
        <circle cx="${cx}" cy="${cy}" r="${rInner - 2}" fill="var(--surface)" pointer-events="none"></circle>
        <text x="${cx}" y="${cy - 5}" text-anchor="middle" font-size="${selectedItem ? 24 : 20}" font-weight="650" fill="var(--ink)" style="font-family:var(--font-num)">${esc(centerMain)}</text>
        <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="10.5" fill="var(--muted)">${esc(centerSub)}</text>
        <text x="${cx}" y="${cy + 27}" text-anchor="middle" font-size="8.5" fill="var(--faint)">${esc(centerSub2)}</text>
      </svg>
    </div>
    <div class="donut-legend">${legendHtml}</div>
  </div>`;
}

/* ================= 5. Bubble scatter with brush selection ================= */
function renderBubbleChart(card, ctx, W, H) {
  const data = ctx.data;
  const rows = rowsForCard(ctx, card);
  const bd = computeBubbleData(rows, data, card);
  const points = bd.points.filter((p) => p.xVal > 0);
  if (!points.length) return emptyChartHtml();
  const cross = ctx.state.filters.cross;
  const ownSel = cross && cross.sourceId === card.id && cross.kind === 'pairs';
  const ownPairs = ownSel ? cross.pairs : [];
  const pointSelected = (p) => ownPairs.some((pair) => pair.conditions.some((c) => c.field === bd.xKey && c.value === p.xName) && pair.conditions.some((c) => c.field === bd.yKey && c.value === p.yName));
  const anySelected = ownSel && points.some(pointSelected);

  const xNames = [];
  points.forEach((p) => { if (!xNames.includes(p.xName)) xNames.push(p.xName); });
  const colorFor = (name) => `var(--series-${(xNames.indexOf(name) % 7) + 1})`;

  const legendH = Math.min(40, 20 + Math.ceil(xNames.length / 5) * 0) || 22;
  const chartH = Math.max(140, H - 24);
  const m = { l: W < 500 ? 44 : 54, r: 14, t: 12, b: 28 };
  const plotW = Math.max(80, W - m.l - m.r);
  const plotH = Math.max(70, chartH - m.t - m.b);
  const xs = points.map((p) => p.xVal), ys = points.map((p) => p.yVal);
  const xMin = 0;
  const xMax = Math.max(...xs) * 1.06 || 1;
  const yMinRaw = Math.min(...ys), yMaxRaw = Math.max(...ys);
  const yPad = (yMaxRaw - yMinRaw) * 0.12 || Math.abs(yMaxRaw) * 0.1 || 1;
  const yMin = bd.yFormat === 'percent' ? Math.max(0, yMinRaw - yPad) : yMinRaw - yPad;
  const yMax = yMaxRaw + yPad;
  const xTicks = niceTicks(xMin, xMax, 4);
  const yTicks = niceTicks(yMin, yMax, 4);
  const xTickLo = xMin, xTickHi = Math.max(xTicks.max, xMax);
  const yTickLo = yTicks.min, yTickHi = yTicks.max;
  const xAt = (v) => m.l + ((v - xTickLo) / (xTickHi - xTickLo || 1)) * plotW;
  const yAt = (v) => m.t + plotH - ((v - yTickLo) / (yTickHi - yTickLo || 1)) * plotH;
  const maxSize = Math.max(...points.map((p) => p.sizeVal), 1);
  const maxR = clamp(Math.min(plotW, plotH) * (ctx.presentation ? 0.11 : 0.09), 16, ctx.presentation ? 42 : 28);
  const minR = Math.max(4.5, maxR * 0.26);
  const radius = (s) => minR + Math.sqrt(Math.max(0, s) / maxSize) * (maxR - minR);
  const px = (p) => xAt(p.xVal), py = (p) => yAt(p.yVal), pr = (p) => radius(p.sizeVal);

  const meanX = sum(points, (p) => p.xVal) / points.length;
  const meanY = sum(points, (p) => p.yVal) / points.length;

  const gridSvg = yTicks.ticks.filter((t) => t >= yTickLo - 1e-6 && t <= yTickHi + 1e-6).map((t) => {
    const y = yAt(t);
    return `<line x1="${m.l}" y1="${y.toFixed(1)}" x2="${m.l + plotW}" y2="${y.toFixed(1)}" stroke="var(--grid)" stroke-width="1"></line>
      <text x="${m.l - 7}" y="${(y + 3.3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--muted)" style="font-family:var(--font-num)">${esc(axisFmt(t, bd.yFormat, bd.yCurrency))}</text>`;
  }).join('');
  const xTicksSvg = xTicks.ticks.filter((t) => t >= xTickLo - 1e-6 && t <= xTickHi + 1e-6).map((t) => {
    const x = xAt(t);
    return `<line x1="${x.toFixed(1)}" y1="${m.t}" x2="${x.toFixed(1)}" y2="${(m.t + plotH).toFixed(1)}" stroke="var(--grid)" stroke-width="1" stroke-dasharray="2 4"></line>
      <text x="${x.toFixed(1)}" y="${chartH - 7}" text-anchor="middle" font-size="9.5" fill="var(--muted)" style="font-family:var(--font-num)">${esc(axisFmt(t, bd.xFormat.format, bd.xCurrency))}</text>`;
  }).join('');

  const meanSvg = `<line x1="${m.l}" y1="${yAt(meanY).toFixed(1)}" x2="${m.l + plotW}" y2="${yAt(meanY).toFixed(1)}" stroke="var(--accent-3)" stroke-width="1" stroke-dasharray="5 4" opacity=".65"></line>
    <line x1="${xAt(meanX).toFixed(1)}" y1="${m.t}" x2="${xAt(meanX).toFixed(1)}" y2="${m.t + plotH}" stroke="var(--accent-3)" stroke-width="1" stroke-dasharray="5 4" opacity=".55"></line>
    <text x="${(m.l + plotW - 2).toFixed(1)}" y="${(yAt(meanY) - 4).toFixed(1)}" text-anchor="end" font-size="8.5" fill="var(--faint)">均值 ${esc(axisFmt(meanY, bd.yFormat, bd.yCurrency))}</text>`;

  const sorted = points.slice().sort((a, b) => b.sizeVal - a.sizeVal);
  const dotsSvg = sorted.map((p) => {
    const sel = pointSelected(p);
    const dimmed = anySelected && !sel;
    const tip = tipHtml(`${p.xName} · ${p.yName}`, `${bd.xLabel} vs ${bd.yLabel}`, [
      { label: bd.xLabel, value: fmtValue(p.xVal, bd.xFormat, { currency: bd.xCurrency }), swatch: colorFor(p.xName) },
      { label: bd.yLabel, value: fmtValue(p.yVal, bd.yFormat, { currency: bd.yCurrency }) },
      { label: bd.sizeLabel, value: fmtValue(p.sizeVal, formatMetaForField(getField(data, bd.b.sizeMetric || bd.xMetric)), { currency: data.currency }) }
    ], sel ? '再次点击取消选择 · 拖拽空白可重新框选' : '点击气泡筛选 · 在空白处拖拽框选多个细分');
    const key = `${p.xName}|||${p.yName}`;
    return `<g class="bubble-point${sel ? ' selected' : ''}${dimmed ? ' dimmed' : ''}" data-bubble-x="${esc(p.xName)}" data-bubble-y="${esc(p.yName)}" data-bubble-key="${esc(key)}" role="button" tabindex="0" aria-label="${esc(p.label)}，${esc(bd.xLabel)} ${esc(fmtValue(p.xVal, bd.xFormat, { currency: bd.xCurrency }))}"${tipAttr(tip)}>
      ${sel ? `<circle cx="${px(p).toFixed(1)}" cy="${py(p).toFixed(1)}" r="${(pr(p) + 3.5).toFixed(1)}" fill="none" stroke="var(--ink)" stroke-width="1.4" pointer-events="none"></circle>` : ''}
      <circle class="bubble-dot" cx="${px(p).toFixed(1)}" cy="${py(p).toFixed(1)}" r="${pr(p).toFixed(1)}" fill="${colorFor(p.xName)}" fill-opacity="${sel ? '.82' : '.72'}" stroke="var(--surface)" stroke-width="1.4" pointer-events="all"></circle>
      ${sel ? `<text x="${(px(p) + pr(p) + 5).toFixed(1)}" y="${(py(p) - pr(p) - 2).toFixed(1)}" font-size="9.5" font-weight="600" fill="var(--ink)" pointer-events="none">${esc(truncateLabel(p.yName, 6))}</text>` : ''}
    </g>`;
  }).join('');

  const legendHtml = xNames.map((name) => `<span class="bubble-legend-item"><i style="background:${colorFor(name)}"></i>${esc(name)}</span>`).join('');
  const svg = `<svg class="bubble-svg" viewBox="0 0 ${W} ${chartH}" width="${W}" height="${chartH}" role="img" aria-label="${esc(chartTitle(card, data))}气泡散点图" preserveAspectRatio="none">
    <rect class="bubble-plot-bg" x="${m.l}" y="${m.t}" width="${plotW}" height="${plotH}" fill="var(--surface-2)" fill-opacity=".38" rx="8" pointer-events="none"></rect>
    ${gridSvg}
    ${xTicksSvg}
    ${meanSvg}
    ${dotsSvg}
    <rect class="bubble-brush" x="0" y="0" width="0" height="0" fill="var(--accent)" fill-opacity=".12" stroke="var(--accent)" stroke-width="1.2" stroke-dasharray="4 3" pointer-events="none" opacity="0"></rect>
  </svg>`;
  return `<div class="bubble-wrap">
    <div class="bubble-legend">${legendHtml}<span class="bubble-legend-hint">${esc(bd.sizeLabel)} → 气泡大小</span></div>
    <div class="bubble-svg-wrap" style="height:calc(100% - 24px)">${svg}</div>
    <div class="chart-payload bubble-data" hidden>${esc(JSON.stringify({
      plot: { l: m.l, t: m.t, w: plotW, h: plotH },
      vb: { w: W, h: chartH },
      points: points.map((p) => ({ xName: p.xName, yName: p.yName, x: px(p), y: py(p), r: pr(p), xVal: p.xVal, yVal: p.yVal, sizeVal: p.sizeVal, label: p.label })),
      xKey: bd.xKey, yKey: bd.yKey
    }))}</div>
  </div>`;
}

function bindBubbleEvents(card, canvas, ctx, W, H) {
  const svg = canvas.querySelector('.bubble-svg');
  const dataEl = canvas.querySelector('.bubble-data');
  const brush = canvas.querySelector('.bubble-brush');
  if (!svg || !dataEl) return;
  let payload;
  try { payload = JSON.parse(dataEl.textContent); } catch (e) { return; }
  const points = payload.points, plot = payload.plot, vb = payload.vb, xKey = payload.xKey, yKey = payload.yKey;
  const cross = ctx.state.filters.cross;
  const ownSel = cross && cross.sourceId === card.id;
  const pointFromNames = (x, y) => points.find((p) => p.xName === x && p.yName === y);
  const pairFor = (p) => ({ conditions: [{ field: xKey, value: p.xName }, { field: yKey, value: p.yName }] });
  const selectPoint = (p) => {
    if (!p) return;
    applyCrossSelection({ kind: 'pairs', pairs: [pairFor(p)], label: `细分 · ${p.xName} × ${p.yName}`, sourceId: card.id });
  };
  const toLocal = (e) => {
    const rect = svg.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * (vb.w / rect.width), y: (e.clientY - rect.top) * (vb.h / rect.height) };
  };
  let drag = null;
  svg.addEventListener('pointerdown', (e) => {
    if (e.button != null && e.button !== 0) return;
    const p = toLocal(e);
    drag = { x: p.x, y: p.y, cx: e.clientX, cy: e.clientY, target: e.target, pointerId: e.pointerId, moved: false };
    try { svg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (Math.hypot(e.clientX - drag.cx, e.clientY - drag.cy) > 5) drag.moved = true;
    if (!drag.moved) return;
    hideTooltip();
    const p = toLocal(e);
    const x1 = clamp(Math.min(drag.x, p.x), plot.l, plot.l + plot.w);
    const x2 = clamp(Math.max(drag.x, p.x), plot.l, plot.l + plot.w);
    const y1 = clamp(Math.min(drag.y, p.y), plot.t, plot.t + plot.h);
    const y2 = clamp(Math.max(drag.y, p.y), plot.t, plot.t + plot.h);
    brush.setAttribute('opacity', '1');
    brush.setAttribute('x', x1.toFixed(1)); brush.setAttribute('y', y1.toFixed(1));
    brush.setAttribute('width', Math.max(0, x2 - x1).toFixed(1)); brush.setAttribute('height', Math.max(0, y2 - y1).toFixed(1));
  });
  const finishDrag = (e, cancelled) => {
    if (!drag) return;
    const d = drag; drag = null;
    try { svg.releasePointerCapture(d.pointerId); } catch (err) { /* ignore */ }
    brush.setAttribute('opacity', '0');
    if (cancelled) return;
    if (d.moved) {
      const p = toLocal(e);
      const x1 = Math.min(d.x, p.x), x2 = Math.max(d.x, p.x), y1 = Math.min(d.y, p.y), y2 = Math.max(d.y, p.y);
      const selected = points.filter((pt) => pt.x >= x1 && pt.x <= x2 && pt.y >= y1 && pt.y <= y2);
      if (selected.length) {
        const cf = selected.length === 1
          ? { kind: 'pairs', pairs: [pairFor(selected[0])], label: `细分 · ${selected[0].xName} × ${selected[0].yName}`, sourceId: card.id }
          : { kind: 'pairs', pairs: selected.map(pairFor), label: `框选 · ${selected.length} 个细分`, sourceId: card.id };
        applyCrossSelection(cf);
      } else if (ownSel) {
        applyCrossSelection(null);
      }
      return;
    }
    const targetEl = d.target && d.target.closest ? d.target.closest('[data-bubble-x]') : null;
    if (targetEl) {
      selectPoint(pointFromNames(targetEl.getAttribute('data-bubble-x'), targetEl.getAttribute('data-bubble-y')));
    } else if (ownSel) {
      applyCrossSelection(null);
    }
  };
  svg.addEventListener('pointerup', (e) => finishDrag(e, false));
  svg.addEventListener('pointercancel', (e) => finishDrag(e, true));
}

/* ================= 6. Calendar / matrix heatmap ================= */
function heatSideHtml(items) {
  return `<aside class="heat-side">
    <div class="heat-side-title"><span>热力速览</span><small>LIVE READOUT</small></div>
    ${items.map((it, i) => `<div class="heat-insight-item">
      <span class="heat-insight-idx">0${i + 1}</span>
      <div><small>${esc(it.label)}</small><b>${esc(it.value)}</b></div>
    </div>`).join('')}
  </aside>`;
}
function renderHeatmapChart(card, ctx, W, H) {
  const data = ctx.data;
  const rows = rowsForCard(ctx, card);
  const hd = computeHeatmapData(rows, data, card, ctx);
  if (!rows.length) return emptyChartHtml();
  const metricLabel = metricLabelOf(data, card.metric);
  const useSide = W >= 760 && !ctx.presentation;
  const sideW = useSide ? 238 : 0;
  const mainW = Math.max(200, W - sideW - (useSide ? 12 : 0));
  const cross = ctx.state.filters.cross;
  const ownSel = cross && cross.sourceId === card.id;

  if (hd.mode === 'calendar') {
    const weeks = hd.weeks;
    const nWeeks = weeks.length;
    const leftPad = 26, rightPad = 8, topPad = 22, bottomPad = 24;
    const availW = mainW - leftPad - rightPad;
    const gap = nWeeks > 30 ? 2.5 : 4;
    const maxCellW = nWeeks > 30 ? 19 : nWeeks > 18 ? 24 : 32;
    const cellW = clamp((availW - (nWeeks - 1) * gap) / nWeeks, 6, maxCellW);
    const cellH = clamp(Math.round(cellW * 1.14), 7, 32);
    const gridW = nWeeks * cellW + (nWeeks - 1) * gap;
    const gridH = 7 * cellH + 6 * gap;
    const gridX = leftPad + Math.max(0, (availW - gridW) / 2);
    const gridY = topPad + Math.max(0, (H - topPad - bottomPad - gridH) / 2);
    const years = unique(weeks.flatMap((w) => w.days.filter((d) => d.inRange).map((d) => d.date.slice(0, 4))));
    const monthLabels = [];
    let lastMonth = null;
    weeks.forEach((w, wi) => {
      const firstIn = w.days.find((d) => d.inRange) || w.days[0];
      const ym = firstIn.date.slice(0, 7);
      if (ym !== lastMonth) {
        const x = gridX + wi * (cellW + gap);
        if (x <= gridX + gridW - 26) monthLabels.push({ x, label: years.length > 1 ? `${ym.slice(2, 4)}/${Number(ym.slice(5, 7))}月` : `${Number(ym.slice(5, 7))}月` });
        lastMonth = ym;
      }
    });
    const weekdayYs = [0, 2, 4, 6];
    const weekdayNames = ['一', '三', '五', '日'];
    let cellsSvg = '';
    weeks.forEach((w, wi) => {
      w.days.forEach((d, di) => {
        if (!d.inRange) return;
        const x = gridX + wi * (cellW + gap);
        const y = gridY + di * (cellH + gap);
        const lvl = heatLevel(d.value, hd.maxCell);
        const sel = ownSel && cross.kind === 'timeRange' && d.date >= cross.start && d.date <= cross.end;
        const dimmed = ownSel && !sel;
        const tip = tipHtml(dateLongCN(d.date), `${metricLabel} · 日热力`, [
          { label: metricLabel, value: fmtValue(d.value, hd.format, { currency: hd.currency }) },
          { label: '日明细条数', value: d.count.toLocaleString('en-US') },
          { label: '相对峰值', value: hd.maxCell ? `${((d.value / hd.maxCell) * 104 - 4).toFixed(0)}%` : '—' }
        ], sel ? '再次点击取消日期下钻' : '点击日期，联动筛选其余图表与 KPI');
        cellsSvg += `<rect class="heat-cell${sel ? ' selected' : ''}${dimmed ? ' dimmed' : ''}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cellW.toFixed(1)}" height="${cellH.toFixed(1)}" rx="${clamp(cellW * 0.2, 2, 4).toFixed(1)}" fill="var(--heat-${lvl})" stroke="${sel ? 'var(--ink)' : 'transparent'}" stroke-width="${sel ? 1.8 : 0}" data-heat-date="${d.date}" role="button" tabindex="0" aria-label="${d.date}，${esc(metricLabel)} ${esc(fmtValue(d.value, hd.format, { compact: true, currency: hd.currency }))}"${tipAttr(tip)}></rect>`;
      });
    });
    const monthsSvg = monthLabels.map((m) => `<text x="${m.x.toFixed(1)}" y="${gridY - 7}" font-size="9.5" fill="var(--muted)" font-weight="600">${esc(m.label)}</text>`).join('');
    const daysTextSvg = weekdayYs.map((di, i) => `<text x="${leftPad - 8}" y="${(gridY + di * (cellH + gap) + cellH / 2 + 3.2).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--muted)">${weekdayNames[i]}</text>`).join('');
    const legendY = H - 12;
    const legendCells = [0, 1, 2, 3, 4, 5].map((lv, i) => `<rect x="${leftPad + 22 + i * 13}" y="${legendY - 8}" width="9" height="9" rx="2" fill="var(--heat-${lv})"></rect>`).join('');
    const svg = `<svg viewBox="0 0 ${mainW} ${H}" width="${mainW}" height="${H}" role="img" aria-label="日历热力图" preserveAspectRatio="none">
      <g class="heat-months">${monthsSvg}</g>
      <g class="heat-weekdays">${daysTextSvg}</g>
      <g class="heat-cells">${cellsSvg}</g>
      <g class="heat-legend">
        <text x="${leftPad}" y="${legendY}" font-size="9.5" fill="var(--faint)">低</text>
        ${legendCells}
        <text x="${leftPad + 104}" y="${legendY}" font-size="9.5" fill="var(--faint)">高</text>
        <text x="${leftPad + 126}" y="${legendY}" font-size="9.5" fill="var(--faint)">按${esc(metricLabel)}着色 · 覆盖 ${weeks.length} 周 · 点击日期下钻</text>
      </g>
    </svg>`;
    const side = useSide ? heatSideHtml([
      { label: '峰值日', value: hd.insight.peakText },
      { label: '大促动能', value: hd.insight.promoText },
      { label: '周末贡献', value: hd.insight.weekendText },
      { label: '阶段低谷', value: hd.insight.lowText }
    ]) : '';
    return `<div class="heat-wrap"><div class="heat-main" style="flex:1;min-width:0">${svg}</div>${side}</div>`;
  }

  // Matrix heatmap
  const { rowNames, cols, matrix } = hd;
  if (!rowNames.length || !cols.length) return emptyChartHtml();
  const pres = !!ctx.presentation;
  const labelW = pres ? 108 : 78, rightPad = 8, topPad = 24, bottomPad = pres ? 28 : 22, gapX = pres ? 6 : 5, gapY = pres ? 7 : 6;
  const availW = mainW - labelW - rightPad;
  const colW = clamp((availW - (cols.length - 1) * gapX) / cols.length, 30, pres ? 112 : 96);
  const gridW = cols.length * colW + (cols.length - 1) * gapX;
  const gridX = labelW + Math.max(0, (availW - gridW) / 2);
  const availH = H - topPad - bottomPad;
  const rowH = clamp((availH - (rowNames.length - 1) * gapY) / rowNames.length, 24, pres ? 92 : 46);
  const gridH = rowNames.length * rowH + (rowNames.length - 1) * gapY;
  const gridY = topPad + Math.max(0, (availH - gridH) / 2);

  const condMatches = (cond, target) => {
    if (!cond || !target) return false;
    if (cond.match) {
      if (cond.match !== target.match) return false;
      if (cond.match === 'range') return cond.start === target.start && cond.end === target.end;
      return cond.value === target.value;
    }
    return cond.field === target.field && cond.value === target.value;
  };
  let cellsSvg = '';
  matrix.forEach((rowCells, ri) => {
    rowCells.forEach((cell, ci) => {
      const x = gridX + ci * (colW + gapX);
      const y = gridY + ri * (rowH + gapY);
      const lvl = heatLevel(cell.value, hd.maxCell);
      const sel = ownSel && cross.kind === 'pairs' && cross.pairs.some((pair) =>
        pair.conditions.some((c) => condMatches(c, { field: hd.rowDim, value: cell.row })) &&
        pair.conditions.some((c) => condMatches(c, cell.col.condition))
      );
      const dimmed = ownSel && !sel;
      const compactVal = cell.value > 0 ? fmtValue(cell.value, hd.format, { compact: true, currency: hd.currency }) : '—';
      const tip = tipHtml(`${cell.row} · ${cell.col.full}`, `${metricLabel} · 矩阵热力`, [
        { label: metricLabel, value: fmtValue(cell.value, hd.format, { currency: hd.currency }) },
        { label: '明细条数', value: cell.count.toLocaleString('en-US') },
        { label: '全表占比', value: hd.total ? `${((cell.value / hd.total) * 100).toFixed(1)}%` : '—' }
      ], sel ? '再次点击取消单元格钻取' : '点击单元格，联动筛选其余图表与 KPI');
      cellsSvg += `<g class="heat-mcell${sel ? ' selected' : ''}${dimmed ? ' dimmed' : ''}" data-heat-cell="1" data-heat-row="${esc(cell.row)}" data-heat-col="${esc(cell.col.key)}" data-heat-ri="${ri}" data-heat-ci="${ci}" role="button" tabindex="0" aria-label="${esc(cell.row)} ${esc(cell.col.full)}，${esc(metricLabel)} ${esc(compactVal)}"${tipAttr(tip)}>
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${colW.toFixed(1)}" height="${rowH.toFixed(1)}" rx="6" fill="var(--heat-${lvl})" stroke="${sel ? 'var(--ink)' : 'transparent'}" stroke-width="${sel ? 1.8 : 0}"></rect>
        <text x="${(x + colW / 2).toFixed(1)}" y="${(y + rowH / 2 + 3.6).toFixed(1)}" text-anchor="middle" font-size="${colW < 52 ? 9.5 : (pres ? 13 : 10.5)}" font-weight="600" fill="${lvl >= ((ctx.presentation ? 'dark' : state.theme) === 'dark' ? 4 : 3) ? 'var(--heat-text-hi)' : 'var(--ink-2)'}" style="font-family:var(--font-num)" pointer-events="none">${esc(compactVal)}</text>
      </g>`;
    });
  });
  const colLabels = cols.map((col, ci) => {
    const x = gridX + ci * (colW + gapX) + colW / 2;
    return `<text x="${x.toFixed(1)}" y="${gridY - 8}" text-anchor="middle" font-size="${pres ? 11.5 : 9.5}" fill="var(--muted)" font-weight="600">${esc(col.label)}</text>`;
  }).join('');
  const rowLabels = rowNames.map((rn, ri) => {
    const y = gridY + ri * (rowH + gapY) + rowH / 2 + 3.8;
    return `<text x="${labelW - 10}" y="${y.toFixed(1)}" text-anchor="end" font-size="${pres ? 13 : 11}" font-weight="600" fill="var(--ink-2)">${esc(truncateLabel(rn, 6))}</text>`;
  }).join('');
  const legendY = H - 10;
  const legendSvg = `<g>
    <text x="${labelW}" y="${legendY}" font-size="9" fill="var(--faint)">低</text>
    ${[0, 1, 2, 3, 4, 5].map((lv, i) => `<rect x="${labelW + 18 + i * 12}" y="${legendY - 8}" width="8" height="8" rx="2" fill="var(--heat-${lv})"></rect>`).join('')}
    <text x="${labelW + 96}" y="${legendY}" font-size="9" fill="var(--faint)">高 · 颜色按${esc(metricLabel)}映射</text>
  </g>`;
  const svg = `<svg viewBox="0 0 ${mainW} ${H}" width="${mainW}" height="${H}" role="img" aria-label="矩阵热力图" preserveAspectRatio="none">
    ${colLabels}${rowLabels}${cellsSvg}${legendSvg}
  </svg>`;
  const side = useSide ? heatSideHtml([
    { label: '峰值单元格', value: hd.insight.peakText },
    { label: '最低单元格', value: hd.insight.lowText },
    { label: '矩阵覆盖', value: hd.insight.avgText },
    { label: '筛选合计', value: hd.insight.focusText }
  ]) : '';
  return `<div class="heat-wrap"><div class="heat-main" style="flex:1;min-width:0">${svg}</div>${side}</div>`;
}

/* ================= 7. Compact table view ================= */
function renderTableChart(card, ctx, W, H) {
  const data = ctx.data;
  const rows = rowsForCard(ctx, card);
  const groups = aggregateBy(rows, card.dimension, card.metric, data);
  if (!groups.length) return emptyChartHtml();
  const field = getField(data, card.metric);
  const format = formatMetaForField(field);
  const currency = field.currency || data.currency || 'USD';
  const shown = groups.slice(0, 12);
  const dimLabel = dimLabelOf(data, card.dimension);
  const metricLabel = metricLabelOf(data, card.metric);
  const trs = shown.map((g) => `<tr data-table-row="${esc(g.name)}">
    <td class="num idx">${g.rank}</td>
    <td><span class="table-dim-name">${esc(g.name)}</span></td>
    <td class="num">${esc(fmtValue(g.value, format, { compact: true, currency }))}</td>
    <td class="num">${g.share.toFixed(1)}%</td>
    <td class="share-cell"><span class="share-track"><i style="width:${clamp(g.share, 0, 100).toFixed(1)}%;background:var(--series-${(g.rank % 7) + 1})"></i></span></td>
  </tr>`).join('');
  return `<div class="chart-table-wrap">
    <table class="data-table">
      <thead><tr><th class="num">#</th><th>${esc(dimLabel)}</th><th class="num">${esc(metricLabel)}</th><th class="num">占比</th><th>贡献</th></tr></thead>
      <tbody>${trs}</tbody>
    </table>
    ${groups.length > shown.length ? `<div class="table-more">仅展示前 ${shown.length} / ${groups.length} 个分组 · 切换「数据透视」查看全部明细</div>` : ''}
  </div>`;
}

/* ================= Dispatcher ================= */
function renderChart(card, ctx, W, H) {
  switch (card.type) {
    case 'trend': return renderTrendChart(card, ctx, W, H);
    case 'funnel': return renderFunnelChart(card, ctx, W, H);
    case 'bar': return renderBarChart(card, ctx, W, H);
    case 'donut': return renderDonutChart(card, ctx, W, H);
    case 'bubble': return renderBubbleChart(card, ctx, W, H);
    case 'heatmap': return renderHeatmapChart(card, ctx, W, H);
    case 'table': return renderTableChart(card, ctx, W, H);
    default: return emptyChartHtml('未知图表类型', '请切换为受支持的图表类型');
  }
}

function toggleValueCross(card, field, values, label) {
  applyCrossSelection({ kind: 'value', field, values: values.slice(), label, sourceId: card.id });
}

function bindChartEvents(card, canvas, ctx, dims) {
  const W = dims.W, H = dims.H;
  const data = ctx.data;
  if (card.type === 'trend') bindTrendEvents(card, canvas, ctx, W, H);
  if (card.type === 'bubble') bindBubbleEvents(card, canvas, ctx, W, H);

  // Funnel stages
  canvas.querySelectorAll('[data-funnel-stage]').forEach((el) => {
    el.addEventListener('click', () => {
      const stage = el.getAttribute('data-funnel-stage');
      toggleValueCross(card, 'dropStage', [stage], `漏斗 · ${stage}流失客群`);
    });
  });
  // Ranking bars
  canvas.querySelectorAll('[data-bar-row]').forEach((el) => {
    el.addEventListener('click', () => {
      const val = el.getAttribute('data-bar-value');
      const field = el.getAttribute('data-bar-dim') || card.dimension;
      toggleValueCross(card, field, [val], `${dimLabelOf(data, field)} · ${val}`);
    });
  });
  // Donut slices + legend rows
  canvas.querySelectorAll('[data-donut-slice], [data-donut-legend]').forEach((el) => {
    el.addEventListener('click', () => {
      const name = el.getAttribute('data-donut-name');
      let members = [name];
      try { members = JSON.parse(decodeURIComponent(el.getAttribute('data-donut-members') || '')); } catch (e) { /* keep single */ }
      if (!members || !members.length) members = [name];
      const label = members.length === 1 ? `${dimLabelOf(data, card.dimension)} · ${members[0]}` : `${dimLabelOf(data, card.dimension)} · ${name}（${members.length} 项）`;
      toggleValueCross(card, card.dimension, members, label);
    });
  });
  // Calendar cells
  canvas.querySelectorAll('[data-heat-date]').forEach((el) => {
    el.addEventListener('click', () => {
      const day = el.getAttribute('data-heat-date');
      applyCrossSelection({ kind: 'timeRange', field: data.timeField, start: day, end: day, label: `日期 · ${dateLongCN(day)}`, sourceId: card.id });
    });
  });
  // Matrix cells
  canvas.querySelectorAll('[data-heat-cell]').forEach((el) => {
    el.addEventListener('click', () => {
      const ri = +el.getAttribute('data-heat-ri'), ci = +el.getAttribute('data-heat-ci');
      const hd = computeHeatmapData(rowsForCard(ctx, card), data, card, ctx);
      const cell = hd.matrix && hd.matrix[ri] && hd.matrix[ri][ci];
      if (!cell) return;
      applyCrossSelection({
        kind: 'pairs',
        pairs: [{ conditions: [{ field: hd.rowDim, value: cell.row }, cell.col.condition] }],
        label: `热力 · ${cell.row} · ${cell.col.full}`,
        sourceId: card.id
      });
    });
  });

  // Keyboard activation for SVG interactive elements
  canvas.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const target = e.target && e.target.closest ? e.target.closest('[role="button"][tabindex]') : null;
    if (!target) return;
    e.preventDefault();
    if (card.type === 'bubble' && target.matches('[data-bubble-x]')) {
      const x = target.getAttribute('data-bubble-x'), y = target.getAttribute('data-bubble-y');
      const el = canvas.querySelector('.bubble-data');
      let p = null;
      try { p = JSON.parse(el.textContent).points.find((pt) => pt.xName === x && pt.yName === y); } catch (err) { /* ignore */ }
      if (p) {
        const payload = JSON.parse(el.textContent);
        applyCrossSelection({ kind: 'pairs', pairs: [{ conditions: [{ field: payload.xKey, value: x }, { field: payload.yKey, value: y }] }], label: `细分 · ${x} × ${y}`, sourceId: card.id });
      }
      return;
    }
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
  if (card.type === 'bubble') {
    // A separate handler is needed because bindBubbleEvents consumes pointerup for click selection.
    // Keyboard "click" dispatches a synthetic click event handled above only for bubble via direct call.
  }
}

/* ================= Card shell + board renderer ================= */
function renderCardTools(card, data) {
  if (card.type === 'trend') {
    const freq = data.frequency || 'day';
    const labels = { day: '日', week: '周', month: '月', quarter: '季' };
    const opts = validGranOptions(data).map((g) => [g, labels[g] || g]);
    const cur = card.granularity || data.defaultGranularity;
    return `<div class="mini-seg" role="group" aria-label="时间粒度">${opts.map(([g, lbl]) =>
      `<button type="button" class="${cur === g ? 'active' : ''}" data-card-action="gran" data-value="${g}" aria-pressed="${cur === g ? 'true' : 'false'}">${lbl}</button>`).join('')}</div>`;
  }
  if (card.type === 'bar') {
    const topOpts = [[3, 'Top 3'], [5, 'Top 5'], [99, '全部']];
    const seg = `<div class="mini-seg" role="group" aria-label="Top-N">${topOpts.map(([n, lbl]) =>
      `<button type="button" class="${(card.topN >= 99 ? n === 99 : card.topN === n) ? 'active' : ''}" data-card-action="topn" data-value="${n}" aria-pressed="${(card.topN >= 99 ? n === 99 : card.topN === n) ? 'true' : 'false'}">${lbl}</button>`).join('')}</div>`;
    const sortBtn = `<button class="icon-mini" type="button" data-card-action="bar-sort" aria-label="切换升序或降序" title="${card.barSort === 'asc' ? '当前升序 · 点击切换为降序' : '当前降序 · 点击切换为升序'}">${icon(card.barSort === 'asc' ? 'arrowUp' : 'arrowDown', 14)}</button>`;
    return seg + sortBtn;
  }
  return '';
}
function renderCardShell(card, ctx) {
  const data = ctx.data;
  const isSource = !!(ctx.state.filters.cross && ctx.state.filters.cross.sourceId === card.id);
  const tools = renderCardTools(card, data);
  return `<article class="chart-card span-${card.span} h-${card.h}${isSource ? ' is-source' : ''}" data-card-id="${esc(card.id)}" data-card-type="${esc(card.type)}">
    <div class="card-head">
      <div class="card-heading">
        <div class="drag-handle" data-drag-handle="${esc(card.id)}" title="拖拽调整顺序" aria-label="拖拽调整顺序">${icon('grip', 16)}</div>
        <div class="card-title-wrap">
          <h3 class="card-title">${esc(chartTitle(card, data))}</h3>
          <p class="card-subtitle">${esc(chartSubtitle(card, data))}</p>
        </div>
      </div>
      <div class="card-tools">${tools}</div>
    </div>
    ${state.editMode ? renderCardEditStrip(card, ctx) : ''}
    <div class="chart-body"><div class="chart-canvas" data-chart-canvas="${esc(card.id)}"></div></div>
  </article>`;
}
function renderCardCanvas(card, canvas, ctx) {
  const W = Math.max(240, canvas.clientWidth || 560);
  const H = Math.max(150, canvas.clientHeight || 250);
  ctx.renderSuffix = ctx.renderSuffix || 'g';
  canvas.innerHTML = renderChart(card, ctx, W, H);
  bindChartEvents(card, canvas, ctx, { W, H });
}
function renderBoard(ctx) {
  const grid = $('#chartGrid');
  const toolbar = $('#boardToolbar');
  if (toolbar) toolbar.hidden = !state.editMode;
  hideTooltip();
  if (!state.cards.length) {
    grid.innerHTML = `<div class="board-empty">
      <div class="empty-icon">${icon('layers', 22)}</div>
      <b>当前看板暂无图表卡片</b>
      <span>开启「编辑看板」后点击「新增图表卡片」重新搭建分析画布。</span>
      ${state.editMode ? '<button class="btn btn-primary btn-sm" type="button" data-board-action="add-card">新增图表卡片</button>' : ''}
    </div>`;
    return;
  }
  grid.innerHTML = state.cards.map((card) => renderCardShell(card, ctx)).join('');
  renderAllCanvases(ctx);
}
function renderAllCanvases(ctx) {
  ctx.renderSuffix = 'g';
  state.cards.forEach((card) => {
    const canvas = $(`[data-chart-canvas="${card.id}"]`, $('#chartGrid'));
    if (canvas) renderCardCanvas(card, canvas, ctx);
  });
}

/* Cross selection toggle + signature */
function crossFilterSignature(cf) {
  if (!cf) return '';
  if (cf.kind === 'value') return `v|${cf.field}|${cf.values.slice().sort().join('\u0001')}`;
  if (cf.kind === 'timeRange') return `t|${cf.start}|${cf.end}`;
  if (cf.kind === 'pairs') {
    return 'p|' + cf.pairs.map((pair) => pair.conditions.map((c) => {
      if (c.match === 'range') return `${c.field}:range:${c.start}:${c.end}`;
      return `${c.field}:${c.match || 'eq'}:${c.value}`;
    }).sort().join(',')).sort().join(';');
  }
  return cf.kind;
}
function applyCrossSelection(cf) {
  const cur = state.filters.cross;
  if (!cf) state.filters.cross = null;
  else if (cur && cf && cur.sourceId === cf.sourceId && crossFilterSignature(cur) === crossFilterSignature(cf)) state.filters.cross = null;
  else state.filters.cross = cf;
  renderAll();
}

/* Card tool actions (delegated once from app) */
function handleCardToolAction(btn) {
  const cardEl = btn.closest('[data-card-id]');
  if (!cardEl) return;
  const card = state.cards.find((c) => c.id === cardEl.dataset.cardId);
  if (!card) return;
  const action = btn.dataset.cardAction;
  if (action === 'gran') {
    const g = btn.dataset.value;
    if (card.granularity === g) return;
    card.granularity = g;
    if (state.filters.cross && state.filters.cross.sourceId === card.id && state.filters.cross.kind === 'timeRange') state.filters.cross = null;
    renderAll();
  } else if (action === 'topn') {
    const n = +btn.dataset.value;
    if (card.topN === n) return;
    card.topN = n;
    renderAll();
  } else if (action === 'bar-sort') {
    card.barSort = card.barSort === 'desc' ? 'asc' : 'desc';
    renderAll();
  }
}