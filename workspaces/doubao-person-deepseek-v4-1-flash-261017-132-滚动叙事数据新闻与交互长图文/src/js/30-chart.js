/* ============================================================
   30 · 图表舞台：SVG 骨架 / 几何 / 气泡散点状态 / 渲染入口
   ============================================================ */
const N_PTS = 16;

function plotRect(W, H) {
  const narrow = W < 520;
  return {
    l: narrow ? 46 : 68,
    r: W - (narrow ? 14 : 24),
    t: narrow ? 22 : 30,
    b: H - (narrow ? 46 : 60),
    W,
    H
  };
}

function measureStage(force) {
  const wrap = $('#chartWrap');
  if (!wrap) return { W: state.W, H: state.H, changed: false };
  const r = wrap.getBoundingClientRect();
  const W = Math.max(300, Math.round(r.width));
  const H = Math.max(160, Math.round(r.height));
  const changed = force || W !== state.W || H !== state.H;
  if (changed) {
    state.W = W;
    state.H = H;
    const svg = $('#chart');
    if (svg) svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    state._stateCache = {};
    state.dirty = true;
  }
  return { W, H, changed };
}

function ensureSvg(force) {
  const svg = $('#chart');
  if (!svg) return;
  if (state.stageReady && !force) return;
  let marks = '';
  DATA.countries.forEach((c) => {
    marks += '<path class="mark ' + contClass(c.cont) + '" data-id="' + esc(c.id) + '" d=""></path>';
  });
  svg.innerHTML =
    '<defs>' +
      '<clipPath id="plotClip"><rect id="plotClipRect" x="0" y="0" width="' + state.W + '" height="' + state.H + '"/></clipPath>' +
      '<filter id="softGlow" x="-40%" y="-40%" width="180%" height="180%">' +
        '<feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>' +
      '</filter>' +
    '</defs>' +
    '<g id="decorBackA"></g>' +
    '<g id="decorBackB"></g>' +
    '<g id="markClip" clip-path="url(#plotClip)">' +
      '<g id="layerTrails"></g>' +
      '<g id="layerMarks">' + marks + '</g>' +
    '</g>' +
    '<g id="decorFrontA"></g>' +
    '<g id="decorFrontB"></g>';
  state.markPool = $$('#layerMarks .mark');
  state.stageReady = true;
  state._markMap = {};
  DATA.countries.forEach((c, i) => { state._markMap[c.id] = state.markPool[i]; });
}

/* ---------- 通用散点坐标轴的装饰（网格 / 刻度 / 轴标题） ---------- */
function scatterDecor(p, mX, mY, opts) {
  opts = opts || {};
  let s = '<g class="grid">';
  (mY.ticks || []).forEach((t) => {
    const y = p.b - metricPct(mY, t.v) * (p.b - p.t);
    if (y < p.t - 1 || y > p.b + 1) return;
    s += '<line class="grid-line' + (opts.strongZero && t.v === 0 ? ' is-strong' : '') + '" x1="' + n2(p.l) + '" y1="' + n2(y) + '" x2="' + n2(p.r) + '" y2="' + n2(y) + '"/>';
    s += '<text class="t-tick" x="' + n2(p.l - 8) + '" y="' + n2(y + 3.5) + '" text-anchor="end">' + esc(t.label) + '</text>';
  });
  (mX.ticks || []).forEach((t) => {
    const x = p.l + metricPct(mX, t.v) * (p.r - p.l);
    if (x < p.l - 1 || x > p.r + 1) return;
    s += '<line class="grid-line" x1="' + n2(x) + '" y1="' + n2(p.t) + '" x2="' + n2(x) + '" y2="' + n2(p.b) + '"/>';
    s += '<text class="t-tick" x="' + n2(x) + '" y="' + n2(p.b + 15) + '" text-anchor="middle">' + esc(t.label) + '</text>';
  });
  s += '<line class="axis-line" x1="' + n2(p.l) + '" y1="' + n2(p.b) + '" x2="' + n2(p.r) + '" y2="' + n2(p.b) + '"/>';
  s += '<line class="axis-line" x1="' + n2(p.l) + '" y1="' + n2(p.t) + '" x2="' + n2(p.l) + '" y2="' + n2(p.b) + '"/>';
  if (opts.xTitle !== false) {
    s += '<text class="t-axis-strong" x="' + n2((p.l + p.r) / 2) + '" y="' + n2(p.H - 11) + '" text-anchor="middle">' + esc(mX.axisTitle) + '</text>';
  }
  if (opts.yTitle !== false) {
    s += '<text class="t-axis-strong" transform="translate(15 ' + n2((p.t + p.b) / 2) + ') rotate(-90)" text-anchor="middle">' + esc(mY.axisTitle) + '</text>';
  }
  s += '</g>';
  return s;
}

/* ---------- 状态辅助 ---------- */
function emptyMarks() {
  const marks = {};
  DATA.countries.forEach((c) => {
    marks[c.id] = { pts: circlePoints(-100, -100, 0.01), opacity: 0, stroke: '', sw: 0 };
  });
  return marks;
}

function popRadius(pop, W, H, scale) {
  const k = clamp(Math.min(W, H) / 760, 0.64, 1.16) * (scale || 1);
  return (2.1 + 0.45 * Math.sqrt(Math.max(1, pop))) * k;
}

function focusIdsOf(ch) {
  const out = [];
  (ch.countries || []).forEach((id) => {
    if (DATA.byId[id] && out.indexOf(id) < 0) out.push(id);
  });
  return out;
}

function continentAllowed(ch, cont) {
  const f = ch.continents || [];
  return !f.length || f.indexOf(cont) >= 0;
}

/* ============================================================
   章节状态 1 · 全球全景（Gapminder 气泡散点）
   ============================================================ */
const DEFAULT_BUBBLE_LABELS = ['CHN', 'IND', 'USA', 'JPN', 'DEU', 'BRA', 'NGA', 'RUS', 'NOR'];

function bubbleState(ch) {
  const W = state.W;
  const H = state.H;
  const p = plotRect(W, H);
  const mX = pickMetric(['gdp']);
  const mY = pickMetric(['life']);
  const mSize = metricById('pop');
  const year = ch.focusYear;
  const focus = focusIdsOf(ch);
  const focusSet = {};
  focus.forEach((id) => { focusSet[id] = true; });
  const marks = {};

  DATA.countries.forEach((c) => {
    const vx = getVal(c, mX.id, year);
    const vy = getVal(c, mY.id, year);
    const vp = mSize ? getVal(c, 'pop', year) : 120;
    const cx = p.l + metricPct(mX, vx) * (p.r - p.l);
    const cy = p.b - metricPct(mY, vy) * (p.b - p.t);
    const r = mSize ? popRadius(vp, W, H, 1) : 6.5;
    let op = 0.84;
    if (!continentAllowed(ch, c.cont)) op = 0.07;
    marks[c.id] = {
      pts: circlePoints(cx, cy, r),
      opacity: op,
      stroke: op > 0.2 && focusSet[c.id] ? 'var(--gold)' : '',
      sw: op > 0.2 && focusSet[c.id] ? 1.7 : 0,
      cx,
      cy,
      r
    };
  });

  // 国家名标注：默认大经济体 + 章节指定国家（自定义数据集回退到前几个经济体）
  const labelSet = {};
  const narrow = W < 560;
  (narrow ? ['CHN', 'IND', 'USA', 'JPN', 'NGA'] : DEFAULT_BUBBLE_LABELS).forEach((id) => {
    if (DATA.byId[id]) labelSet[id] = 'default';
  });
  if (!Object.keys(labelSet).length) DATA.countries.slice(0, narrow ? 3 : 5).forEach((c) => { labelSet[c.id] = 'default'; });
  focus.forEach((id) => { labelSet[id] = 'focus'; });
  let labels = '';
  Object.keys(labelSet).forEach((id) => {
    const c = DATA.byId[id];
    const m = marks[id];
    if (!c || !m || m.opacity < 0.2) return;
    let anchor = 'start';
    let lx = m.cx + m.r + 5;
    if (lx > p.r - 42) {
      anchor = 'end';
      lx = m.cx - m.r - 5;
    }
    const ly = clamp(m.cy + 4, p.t + 10, p.b - 4);
    labels += '<text class="t-cname' + (labelSet[id] === 'focus' ? ' is-focus' : '') + '" x="' + n2(lx) + '" y="' + n2(ly) + '" text-anchor="' + anchor + '">' + esc(c.name) + '</text>';
  });

  return {
    kind: 'bubble',
    chartKind: 'bubble',
    yearLabel: String(year),
    yearTitle: '聚焦年份',
    deck: 'X ' + mX.short + '（对数） · Y ' + mY.short + ' · 面积 ' + (mSize ? mSize.short : '—') + ' · 颜色 大洲',
    chip: ch.hint || '悬停气泡 · 查看 35 年走势',
    marks,
    trails: '',
    back: scatterDecor(p, mX, mY),
    front: labels,
    clip: { x: 0, y: 0, w: W, h: H },
    legendMode: 'static',
    legendContinents: DATA.continents.map((c) => c.id),
    legendNote: '面积 ∝ 人口',
    plot: p,
    meta: { mX: mX.id, mY: mY.id }
  };
}

/* chapterState / 渲染入口 / applyMarksWithClip 见 35-engine.js */

/* ============================================================
   舞台外壳：标题 / 年份 / 图例 / 面板
   ============================================================ */
function setText(el, txt) {
  if (el && el.textContent !== txt) el.textContent = txt;
}

function renderLegend(st) {
  const box = $('#legend');
  if (!box) return;
  const mode = st.legendMode || 'static';
  const filterSet = st.filterSet || null;
  const conts = DATA.continents;
  const key = mode + '|' + (filterSet ? Array.from(filterSet).sort().join(',') : '') + '|' + conts.map((c) => c.id).join(',') + '|' + st.legendNote;
  if (state.lastLegendKey === key) return;
  state.lastLegendKey = key;
  if (mode === 'none') {
    box.innerHTML = '';
    return;
  }
  let html = '<span class="lg-title">大洲</span>';
  conts.forEach((c) => {
    const dot = '<span class="dot ' + contDotClass(c.id) + '"></span>';
    if (mode === 'filter') {
      const on = !filterSet || filterSet.size === 0 || filterSet.has(c.id);
      const pressed = filterSet && filterSet.has(c.id) ? 'true' : 'false';
      html += '<button type="button" class="lg-item is-interactive' + (pressed === 'true' ? ' is-on' : '') + (on ? '' : ' is-off') + '" data-cont="' + c.id + '" aria-pressed="' + pressed + '">' + dot + esc(c.name) + '</button>';
    } else {
      html += '<span class="lg-item">' + dot + esc(c.name) + '</span>';
    }
  });
  if (st.legendNote) html += '<span class="lg-note">' + esc(st.legendNote) + '</span>';
  box.innerHTML = html;
}

function updateStageChrome(st, ch, idx) {
  setText($('#stageKicker'), 'FIG. ' + chapterNum(idx) + ' — ' + (ch.kicker || ''));
  setText($('#stageTitle'), ch.title || '');
  setText($('#stageDeck'), st.deck || '');
  setText($('#stageYear'), st.yearLabel || String(ch.focusYear));
  setText($('#stageYearLabel'), st.yearTitle || '聚焦年份');
  const chip = $('#chartChip');
  if (chip) setText(chip, st.chip || '');
  renderLegend(st);

  const panelKey = st.kind;
  if (state.lastPanelKey !== panelKey) {
    state.lastPanelKey = panelKey;
    const tl = $('#timelinePanel');
    const ex = $('#explorePanel');
    if (tl) tl.hidden = st.kind !== 'trajectory';
    if (ex) ex.hidden = st.kind !== 'explore';
    document.body.classList.toggle('chart-explore', st.kind === 'explore');
    if (typeof onPanelModeChange === 'function') onPanelModeChange(st.kind);
  }
  if (st.kind === 'trajectory' && typeof updateTimelinePanel === 'function') updateTimelinePanel(st);
}

