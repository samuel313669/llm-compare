/* ============================================================
   36 · 读者交互层
   - 悬停 / 钉住 Tooltip：当前年份全指标 + 全周期 Sparkline + 最近节点
   - 自由探索面板：年份滑块 / 自动播放 / X-Y 指标切换（补间）/ 大洲胶囊 / 重置
   - 图例按钮筛选、标尺跳转、Esc 取消钉住
   ============================================================ */

/* ---------- 工具 ---------- */
function exploreChapter() {
  for (let i = 0; i < state.chapters.length; i++) {
    if (state.chapters[i].chart === 'explore') return state.chapters[i];
  }
  return null;
}
function tooltipYear(st) {
  if (!st) return DATA.years[DATA.years.length - 1];
  if (st.kind === 'explore' && state.explore) return state.explore.year;
  if (st.kind === 'trajectory' && typeof st.yearFloat === 'number') return Math.round(st.yearFloat);
  const ch = state.chapters[state.activeIndex];
  return ch ? clamp(ch.focusYear, DATA.years[0], DATA.years[DATA.years.length - 1]) : DATA.years[DATA.years.length - 1];
}
function yearIndex(year) {
  const yi = DATA.yIndex && DATA.yIndex[year];
  if (yi != null) return yi;
  return clamp(Math.round(year) - DATA.years[0], 0, DATA.years.length - 1);
}

function buildSparkSVG(series, curIdx) {
  const w = 220;
  const h = 46;
  const px = 4;
  const pt = 5;
  const pb = 5;
  const n = series.length;
  if (!n) return '';
  if (n === 1) {
    return '<svg viewBox="0 0 220 46" aria-hidden="true"><circle cx="110" cy="23" r="4" fill="var(--gold)"/></svg>';
  }
  let mn = Infinity;
  let mx = -Infinity;
  series.forEach((v) => { if (v < mn) mn = v; if (v > mx) mx = v; });
  const span = (mx - mn) || Math.abs(mx) || 1;
  const pts = series.map((v, i) => [px + (i / (n - 1)) * (w - 2 * px), pt + (1 - (v - mn) / span) * (h - pt - pb)]);
  const d = openCurvePath(pts);
  const area = d + ' L ' + n2(pts[n - 1][0]) + ' ' + (h - 1) + ' L ' + n2(pts[0][0]) + ' ' + (h - 1) + ' Z';
  const ci = clamp(curIdx, 0, n - 1);
  const cp = pts[ci];
  return '<svg viewBox="0 0 220 46" aria-hidden="true">' +
    '<path d="' + area + '" fill="var(--gold-soft)" opacity="0.55"/>' +
    '<path d="' + d + '" fill="none" stroke="var(--gold)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<line x1="' + n2(cp[0]) + '" y1="2" x2="' + n2(cp[0]) + '" y2="' + (h - 2) + '" stroke="var(--tooltip-ink)" stroke-width="1" stroke-dasharray="2 3" opacity="0.4"/>' +
    '<circle cx="' + n2(cp[0]) + '" cy="' + n2(cp[1]) + '" r="3.4" fill="var(--tooltip-ink)" stroke="var(--gold)" stroke-width="1.8"/>' +
    '<circle cx="' + n2(pts[n - 1][0]) + '" cy="' + n2(pts[n - 1][1]) + '" r="2" fill="var(--gold)"/>' +
    '</svg>';
}

function buildTooltipHTML(id) {
  const c = DATA.byId[id];
  if (!c) return '';
  const st = state.currentState;
  const kind = st ? st.kind : 'bubble';
  const year = clamp(tooltipYear(st), DATA.years[0], DATA.years[DATA.years.length - 1]);
  const yi = yearIndex(year);
  const pinned = state.pinnedId === id;
  let heroId = 'gdp';
  if (kind === 'explore' && state.explore) heroId = state.explore.x;
  const heroM = metricById(heroId) || DATA.metrics[0];
  const sparkM = metricById(heroId) ? heroM
    : (metricById('gdp') || DATA.metrics[0]);
  const cells = DATA.metrics.slice(0, 4).map((m) => {
    const v = getVal(c, m.id, year);
    const hero = (m.id === (heroM ? heroM.id : '')) ? ' is-hero' : '';
    return '<div class="tt-cell' + hero + '"><div class="tt-k">' + esc(m.short || m.label) + '</div><div class="tt-v">' + esc(m.fmt(v)) + '</div></div>';
  }).join('');
  const series = (sparkM && c.series[sparkM.id]) ? c.series[sparkM.id] : [];
  let changeTxt = '';
  if (series.length > 1) {
    const first = series[0];
    const last = series[series.length - 1];
    const pct = first ? ((last - first) / first) * 100 : 0;
    changeTxt = (pct >= 0 ? '+' : '−') + Math.abs(pct).toFixed(pct >= 100 ? 2 : 1) + '%';
  }
  let note = '';
  if (series.length > 1) {
    note = DATA.years[0] + ' ' + esc(sparkM.fmt(series[0])) + ' → ' + DATA.years[DATA.years.length - 1] + ' ' + esc(sparkM.fmt(series[series.length - 1]));
  }
  let evLine = '';
  if (c.events && c.events.length) {
    let lastEv = null;
    c.events.forEach((ev) => { if (ev.year <= year) lastEv = ev; });
    if (lastEv) evLine = '<br>节点 · ' + lastEv.year + ' 年 ' + esc(lastEv.label);
  }
  const pinTxt = pinned ? '<span class="tt-pin">已钉住</span>' : '';
  return '<div class="tt-head"><span class="tt-name">' + esc(c.name) + '</span><span class="tt-en">' + esc(c.en || '') + '</span></div>' +
    '<div class="tt-sub"><span class="tt-dot ' + contDotClass(c.cont) + '"></span>' + esc(continentName(c.cont)) + ' · ' + year + ' 年' + pinTxt + '</div>' +
    '<div class="tt-grid">' + cells + '</div>' +
    '<div class="tt-spark">' +
      '<div class="tt-spark-head"><span>' + esc(sparkM ? sparkM.short : '') + ' · ' + DATA.years[0] + '–' + DATA.years[DATA.years.length - 1] + '</span><span>' + changeTxt + '</span></div>' +
      buildSparkSVG(series, yi) +
    '</div>' +
    (note ? '<div class="tt-note">' + note + evLine + '</div>' : '');
}

function tooltipAnchorRect(id) {
  const st = state.currentState;
  const m = st && st.marks ? st.marks[id] : null;
  const svg = $('#chart');
  if (!m || !svg || !state.W || !state.H) return null;
  const r = svg.getBoundingClientRect();
  const cx = m.cx != null ? m.cx : (m.pts && m.pts[0] ? m.pts[0][0] : 0);
  const cy = m.cy != null ? m.cy : (m.pts && m.pts[0] ? m.pts[0][1] : 0);
  const rr = (m.r != null ? m.r : 8) * (r.width / state.W);
  return { cx: r.left + cx * (r.width / state.W), cy: r.top + cy * (r.height / state.H), r: rr };
}

function positionTooltip() {
  const tip = $('#tooltip');
  if (!tip || tip.getAttribute('aria-hidden') === 'true') return;
  const w = tip.offsetWidth || 252;
  const h = tip.offsetHeight || 240;
  let x = null;
  let y = null;
  if (!state.hoverId && state.pinnedId) {
    const a = tooltipAnchorRect(state.pinnedId);
    if (a) {
      x = a.cx + a.r + 16;
      y = a.cy - h / 2;
      if (x + w > window.innerWidth - 10) x = a.cx - a.r - 16 - w;
    }
  } else if (state.pointer) {
    x = state.pointer.x + 18;
    y = state.pointer.y - h / 2;
    if (x + w > window.innerWidth - 10) x = state.pointer.x - w - 18;
  }
  if (x == null) return;
  x = clamp(x, 8, Math.max(8, window.innerWidth - w - 8));
  y = clamp(y, 62, Math.max(62, window.innerHeight - h - 10));
  tip.style.left = Math.round(x) + 'px';
  tip.style.top = Math.round(y) + 'px';
}

function hideTooltip() {
  const tip = $('#tooltip');
  if (!tip) return;
  tip.classList.remove('is-on');
  tip.setAttribute('aria-hidden', 'true');
  state._tipKey = '';
}

/* ---------- 命中检测 ---------- */
function ribbonHitInfo(pts, x, y, pad) {
  const eps = 0.01;
  let yT = null;
  let yB = null;
  for (let k = 0; k < 7; k++) {
    const a = pts[k];
    const b = pts[k + 1];
    if (x >= Math.min(a[0], b[0]) - eps && x <= Math.max(a[0], b[0]) + eps) {
      const t = Math.abs(b[0] - a[0]) < eps ? 0.5 : (x - a[0]) / (b[0] - a[0]);
      yT = a[1] + (b[1] - a[1]) * clamp(t, 0, 1);
      break;
    }
  }
  for (let k = 8; k < 15; k++) {
    const a = pts[k];
    const b = pts[k + 1];
    if (x >= Math.min(a[0], b[0]) - eps && x <= Math.max(a[0], b[0]) + eps) {
      const t = Math.abs(b[0] - a[0]) < eps ? 0.5 : (x - a[0]) / (b[0] - a[0]);
      yB = a[1] + (b[1] - a[1]) * clamp(t, 0, 1);
      break;
    }
  }
  if (yT == null || yB == null) return null;
  if (y < yT - pad || y > yB + pad) return null;
  const top = Math.min(yT, yB);
  const bot = Math.max(yT, yB);
  return { mid: (top + bot) / 2, thick: bot - top };
}

function hitTestChart(x, y) {
  const st = state.currentState;
  if (!st || !st.marks) return null;
  const kind = st.kind;
  if (kind === 'composition') {
    let best = null;
    let bestScore = Infinity;
    DATA.countries.forEach((c) => {
      const m = st.marks[c.id];
      if (!m || m.opacity < 0.12) return;
      const info = ribbonHitInfo(m.pts, x, y, 2.6);
      if (!info) return;
      const score = Math.abs(y - info.mid) / Math.max(4, info.thick);
      if (score < bestScore) { bestScore = score; best = c.id; }
    });
    return best;
  }
  let best = null;
  let bestScore = Infinity;
  DATA.countries.forEach((c) => {
    const m = st.marks[c.id];
    if (!m || m.opacity < 0.12 || m.cx == null || m.cy == null) return;
    const clip = st.clip;
    if (clip && (m.cx < clip.x - m.r || m.cx > clip.x + clip.w + m.r || m.cy < clip.y - m.r || m.cy > clip.y + clip.h + m.r)) return;
    const dx = x - m.cx;
    const dy = y - m.cy;
    const dist = Math.hypot(dx, dy);
    const reach = m.r + (kind === 'explore' ? 7 : 6);
    if (dist > reach) return;
    const score = dist / Math.max(5, m.r);
    if (score < bestScore) { bestScore = score; best = c.id; }
  });
  return best;
}

/* ---------- 图表指针事件 ---------- */
function chartCoordsFromEvent(ev) {
  const svg = $('#chart');
  const r = svg.getBoundingClientRect();
  if (!r.width || !r.height || !state.W || !state.H) return null;
  return {
    x: (ev.clientX - r.left) * (state.W / r.width),
    y: (ev.clientY - r.top) * (state.H / r.height)
  };
}

function onChartPointerMove(ev) {
  state.pointer = { x: ev.clientX, y: ev.clientY };
  if (!state.settled) {
    if (state.hoverId) state.hoverId = null;
    positionTooltip();
    return;
  }
  const pt = chartCoordsFromEvent(ev);
  let id = null;
  if (pt) {
    if (state.exploreTween) id = state.hoverId || null;
    else id = hitTestChart(pt.x, pt.y);
  }
  const cur = state.currentState;
  if (id && cur && cur.kind !== 'explore') {
    // 非探索章节允许悬停，但不改变光标为手型以外的样式
  }
  if (id !== state.hoverId) {
    state.hoverId = id;
    state.dirty = true;
  } else if (state.hoverId) {
    positionTooltip();
  }
  const chart = $('#chart');
  if (chart) chart.style.cursor = id ? 'pointer' : '';
}

function onChartPointerLeave() {
  if (state.hoverId) {
    state.hoverId = null;
    state.dirty = true;
  }
  if (!state.pinnedId) hideTooltip();
  const chart = $('#chart');
  if (chart) chart.style.cursor = '';
}

function onChartClick(ev) {
  if (!state.settled) return;
  const cur = state.currentState;
  if (!cur || cur.kind !== 'explore') return;
  const pt = chartCoordsFromEvent(ev);
  const id = pt ? hitTestChart(pt.x, pt.y) : null;
  if (id) {
    state.pinnedId = (state.pinnedId === id) ? null : id;
  } else {
    state.pinnedId = null;
  }
  state.dirty = true;
  if (!state.pinnedId && !state.hoverId) hideTooltip();
}

/* ---------- 渲染后同步（由 35-engine 调用） ---------- */
function onStageRendered() {
  const cur = state.current;
  const tip = $('#tooltip');
  if (!cur || !tip) return;
  const st = state.currentState;
  if (state.hoverId) {
    const m = st && st.marks ? st.marks[state.hoverId] : null;
    if (!m || m.opacity < 0.12) state.hoverId = null;
  }
  if (state.pinnedId) {
    const m = st && st.marks ? st.marks[state.pinnedId] : null;
    if (cur.kind !== 'explore' || !m || m.opacity < 0.12) state.pinnedId = null;
  }
  if (state.hoverId && cur.kind === 'explore' && state.explore && state.explore.playing) {
    // 自动播放时保持悬停明细更新
  }
  const id = state.hoverId || state.pinnedId;
  if (id) {
    const key = [id, cur.kind, state.cacheVersion, tooltipYear(st), state.explore ? state.explore.x : '', state.pinnedId === id ? 'p' : 'h'].join('|');
    if (state._tipKey !== key) {
      tip.innerHTML = buildTooltipHTML(id);
      state._tipKey = key;
      tip.setAttribute('aria-hidden', 'false');
      tip.classList.add('is-on');
    } else if (!tip.classList.contains('is-on')) {
      tip.setAttribute('aria-hidden', 'false');
      tip.classList.add('is-on');
    }
    positionTooltip();
  } else if (tip.classList.contains('is-on')) {
    hideTooltip();
  }
}

/* ============================================================
   自由探索面板
   ============================================================ */
function updateExploreYearUI() {
  const ex = state.explore;
  if (!ex) return;
  const yr = $('#exYear');
  if (yr && Number(yr.value) !== ex.year) yr.value = String(ex.year);
  const out = $('#exYearOut');
  if (out && out.textContent !== String(ex.year)) out.textContent = String(ex.year);
}

function syncExploreControls() {
  const panel = $('#explorePanel');
  if (!panel) return;
  const ch = exploreChapter();
  if (!ch) return;
  let ex = state.explore;
  if (!ex || ex.chapterId !== ch.id) ex = syncExploreWithChapter(ch);
  const yMin = DATA.years[0];
  const yMax = DATA.years[DATA.years.length - 1];
  const structKey = [state.cacheVersion, ch.id, DATA.metrics.map((m) => m.id).join(','), DATA.continents.map((c) => c.id).join(',')].join('|');
  if (state._exStructKey !== structKey) {
    state._exStructKey = structKey;
    ['#exX', '#exY'].forEach((sel) => {
      const el = $(sel);
      if (!el) return;
      el.innerHTML = DATA.metrics.map((m) => '<option value="' + esc(m.id) + '">' + esc(m.short || m.label) + '</option>').join('');
    });
    const pills = $('#exPills');
    if (pills) {
      pills.innerHTML = DATA.continents.map((c) =>
        '<button type="button" class="ex-pill" data-cont="' + esc(c.id) + '" aria-pressed="false"><span class="dot ' + contDotClass(c.id) + '"></span>' + esc(c.name) + '</button>'
      ).join('');
    }
    const yr = $('#exYear');
    if (yr) {
      yr.min = String(yMin);
      yr.max = String(yMax);
      yr.step = '1';
    }
    const singleYear = yMin === yMax;
    setText($('#exTickMin'), String(yMin));
    setText($('#exTickMax'), singleYear ? '' : String(yMax));
    setText($('#exTickMid'), singleYear ? '' : ((yMin === 1990 && yMax === 2025) ? '2007' : String(Math.round((yMin + yMax) / 2))));
  }
  const selX = $('#exX');
  const selY = $('#exY');
  if (selX && selX.value !== ex.x) selX.value = ex.x;
  if (selY && selY.value !== ex.y) selY.value = ex.y;
  updateExploreYearUI();
  const play = $('#exPlay');
  if (play) {
    play.classList.toggle('is-playing', !!ex.playing);
    play.textContent = ex.playing ? '⏸' : '▶';
    play.setAttribute('aria-label', ex.playing ? '暂停年份演进' : '播放年份演进');
    play.setAttribute('aria-pressed', ex.playing ? 'true' : 'false');
  }
  document.querySelectorAll('#exPills .ex-pill').forEach((btn) => {
    const on = ex.continents.has(btn.getAttribute('data-cont'));
    btn.classList.toggle('is-on', on);
    btn.classList.toggle('is-off', ex.continents.size > 0 && !on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  state.lastExploreKey = [structKey, ex.year, ex.x, ex.y, Array.from(ex.continents).sort().join(','), ex.playing ? 1 : 0].join('|');
}

function snapshotExploreMarks() {
  const st = state.currentState;
  if (st && st.kind === 'explore' && state.settled) return snapshotMarks(st.marks);
  return null;
}

function toggleExploreContinent(contId) {
  const ch = exploreChapter();
  if (!ch) return;
  let ex = state.explore;
  if (!ex || ex.chapterId !== ch.id) ex = syncExploreWithChapter(ch);
  const next = new Set(ex.continents);
  if (next.has(contId)) next.delete(contId); else next.add(contId);
  ex.continents = next;
  state.dirty = true;
  syncExploreControls();
}

function changeExploreMetric(axis, value) {
  const ch = exploreChapter();
  if (!ch) return;
  let ex = state.explore;
  if (!ex || ex.chapterId !== ch.id) ex = syncExploreWithChapter(ch);
  if (!metricById(value)) return;
  if (ex[axis] === value) return;
  const from = snapshotExploreMarks();
  ex[axis] = value;
  if (from) state.exploreTween = { from, start: performance.now(), dur: 560 };
  state.dirty = true;
  syncExploreControls();
}

function toggleExplorePlay() {
  const ch = exploreChapter();
  if (!ch) return;
  let ex = state.explore;
  if (!ex || ex.chapterId !== ch.id) ex = syncExploreWithChapter(ch);
  ex.playing = !ex.playing;
  ex.lastTick = performance.now();
  if (ex.playing) {
    const yMin = DATA.years[0];
    const yMax = DATA.years[DATA.years.length - 1];
    if (ex.year >= yMax) {
      ex.year = yMin;
      state.dirty = true;
    }
  }
  syncExploreControls();
  state.dirty = true;
}

function resetExplore() {
  const ch = exploreChapter();
  if (!ch) return;
  const from = snapshotExploreMarks();
  syncExploreWithChapter(ch, true);
  if (from) state.exploreTween = { from, start: performance.now(), dur: 560 };
  state.dirty = true;
  syncExploreControls();
}

function initExploreControls() {
  const yr = $('#exYear');
  if (yr) {
    yr.addEventListener('input', () => {
      const ch = exploreChapter();
      if (!ch) return;
      let ex = state.explore;
      if (!ex || ex.chapterId !== ch.id) ex = syncExploreWithChapter(ch);
      const yMin = DATA.years[0];
      const yMax = DATA.years[DATA.years.length - 1];
      ex.year = clamp(Math.round(Number(yr.value) || yMin), yMin, yMax);
      ex.playing = false;
      ex.lastTick = 0;
      state.dirty = true;
      syncExploreControls();
    });
  }
  const play = $('#exPlay');
  if (play) play.addEventListener('click', toggleExplorePlay);
  const selX = $('#exX');
  if (selX) selX.addEventListener('change', () => changeExploreMetric('x', selX.value));
  const selY = $('#exY');
  if (selY) selY.addEventListener('change', () => changeExploreMetric('y', selY.value));
  const reset = $('#exReset');
  if (reset) reset.addEventListener('click', resetExplore);
  const pills = $('#exPills');
  if (pills) {
    pills.addEventListener('click', (ev) => {
      const btn = ev.target.closest ? ev.target.closest('.ex-pill') : null;
      if (!btn) return;
      toggleExploreContinent(btn.getAttribute('data-cont'));
    });
  }
  const legend = $('#legend');
  if (legend) {
    legend.addEventListener('click', (ev) => {
      const btn = ev.target.closest ? ev.target.closest('button.lg-item.is-interactive') : null;
      if (!btn) return;
      toggleExploreContinent(btn.getAttribute('data-cont'));
    });
  }
}

/* ---------- 标尺跳转 ---------- */
function initRulerClicks() {
  const ruler = $('#ruler');
  if (!ruler) return;
  ruler.addEventListener('click', (ev) => {
    const el = ev.target.closest ? ev.target.closest('.rl-num, .rl-tick') : null;
    if (!el) return;
    const idx = Number(el.getAttribute('data-i'));
    if (!Number.isFinite(idx)) return;
    const step = state.steps && state.steps[idx];
    scrollToChapter(idx, true);
    if (state.mode === 'present' && typeof presentJumpTo === 'function') presentJumpTo(idx, false);
  });
}

/* ---------- 指针 / 键盘 / 模式按钮 ---------- */
function initTooltipEvents() {
  const chart = $('#chart');
  if (!chart) return;
  chart.addEventListener('pointermove', onChartPointerMove, { passive: true });
  chart.addEventListener('pointerdown', onChartPointerMove, { passive: true });
  chart.addEventListener('pointerleave', onChartPointerLeave);
  chart.addEventListener('click', onChartClick);
  window.addEventListener('scroll', () => {
    if (state.hoverId || state.pinnedId) positionTooltip();
  }, { passive: true });
  ['wheel', 'touchstart'].forEach((evName) => {
    window.addEventListener(evName, () => { state._navTarget = null; }, { passive: true });
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      if (state.pinnedId || state.hoverId) {
        state.pinnedId = null;
        state.hoverId = null;
        state.dirty = true;
        hideTooltip();
      }
    }
  });
}

function initModeButtons() {
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-mode');
      if (typeof setMode === 'function') setMode(mode);
    });
  });
}

function initInteractions() {
  initTooltipEvents();
  initExploreControls();
  initRulerClicks();
  initModeButtons();
}