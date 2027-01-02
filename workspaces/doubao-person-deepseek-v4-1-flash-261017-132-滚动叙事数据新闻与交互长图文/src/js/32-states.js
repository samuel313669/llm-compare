/* ============================================================
   32 · 五种延伸形态：洲际分面 / 时代轨迹 / 桑基流向 / 异常值聚焦 / 自由探索
   每个状态返回统一的「形态快照」：
   { marks{id:{pts[16],opacity,stroke,sw}}, trails, back, front, clip, deck, chip, yearLabel, legend... }
   由此同一组 40 条路径可在任意两章之间逐点插值。
   ============================================================ */

function compactGdp(v) {
  if (!isFinite(v)) return '—';
  if (v >= 10000) return '$' + (v / 10000).toFixed(1) + '万';
  if (v >= 1000) return '$' + (v / 1000).toFixed(1) + 'k';
  return '$' + Math.round(v);
}
function getValF(c, metricId, yearFloat) {
  const y0 = Math.floor(yearFloat);
  const y1 = Math.min(y0 + 1, DATA.years[DATA.years.length - 1]);
  const t = yearFloat - y0;
  if (t < 1e-6) return getVal(c, metricId, y0);
  return lerp(getVal(c, metricId, y0), getVal(c, metricId, y1), t);
}
function smoothstep(t) { return t * t * (3 - 2 * t); }

function unavailableState(ch, kind, title, detail) {
  const base = bubbleState(ch);
  const W = state.W;
  const H = state.H;
  const marks = {};
  Object.keys(base.marks).forEach((id) => {
    marks[id] = Object.assign({}, base.marks[id], { opacity: base.marks[id].opacity * 0.1, stroke: '', sw: 0 });
  });
  const cw = Math.min(340, Math.max(220, W - 24));
  const chh = 78;
  return Object.assign({}, base, {
    kind, chartKind: kind, marks, trails: '', front: '',
    deck: detail,
    chip: '',
    legendMode: 'none',
    legendNote: '',
    back: (base.back || '') +
      '<rect class="callout-bg" x="' + n2(W / 2 - cw / 2) + '" y="' + n2(H / 2 - chh / 2) + '" width="' + n2(cw) + '" height="' + chh + '" rx="14"/>' +
      '<text class="t-anno-strong" x="' + n2(W / 2) + '" y="' + n2(H / 2 - 6) + '" text-anchor="middle" style="font-size:13.5px">' + esc(title) + '</text>' +
      '<text class="t-anno" x="' + n2(W / 2) + '" y="' + n2(H / 2 + 16) + '" text-anchor="middle">可改用其它图表形态，或导入包含该指标的 CSV</text>'
  });
}

/* ============================================================
   通用：标注卡片布局
   ============================================================ */
function rectOverlap(a, b, pad) {
  pad = pad || 0;
  return !(a.x + a.w + pad <= b.x || b.x + b.w + pad <= a.x || a.y + a.h + pad <= b.y || b.y + b.h + pad <= a.y);
}
function wrapCJK(text, maxChars) {
  const s = String(text == null ? '' : text);
  const chars = Array.from(s);
  if (chars.length <= maxChars) return [s];
  const parts = s.split(/\s*·\s*/);
  if (parts.length === 2) return [parts[0], parts[1]];
  const out = [];
  let cur = '';
  for (let i = 0; i < chars.length; i++) {
    cur += chars[i];
    if (Array.from(cur).length >= maxChars) { out.push(cur); cur = ''; }
  }
  if (cur) out.push(cur);
  return out.slice(0, 2);
}

/** items: {id,x,y,r,w,h,title,tag,lines,colorClass,obstacles} → 自动避让的引线标注 */
function buildCalloutsHTML(items, bounds) {
  if (!items.length) return { html: '', rects: [], byId: {} };
  const placed = [];
  items.slice().sort((a, b) => a.x - b.x).forEach((it) => {
    const w = it.w;
    const h = it.h;
    const cx = it.x;
    const cy = it.y;
    const r = it.r || 6;
    const cands = [];
    [r + 14, r + 62, r + 116, r + 180, r + 250].forEach((off) => {
      cands.push({ x: cx + off, y: cy - h - 8 });
      cands.push({ x: cx + off, y: cy + 10 });
      cands.push({ x: cx - off - w, y: cy - h - 8 });
      cands.push({ x: cx - off - w, y: cy + 10 });
    });
    cands.push({ x: cx - w / 2, y: cy - r - h - 24 });
    cands.push({ x: cx - w / 2, y: cy + r + 24 });
    cands.push({ x: cx + r + 30, y: cy - h / 2 });
    cands.push({ x: cx - r - 30 - w, y: cy - h / 2 });
    /* 窄屏（卡片几乎占满宽度）时补充整幅网格候选，保证 6 张卡能排成 2 列 × 3 行 */
    if (bounds.w < 520) {
      const gx = [bounds.x + 4, bounds.x + bounds.w - w - 4];
      if (bounds.w - w - 8 > 40) gx.push(bounds.x + (bounds.w - w) / 2);
      const rowStep = h + 8;
      const rows = Math.max(1, Math.floor((bounds.h - 4) / rowStep));
      for (let ri = 0; ri < rows; ri++) {
        gx.forEach((x0) => {
          cands.push({ x: x0, y: bounds.y + 4 + ri * rowStep });
        });
      }
    }
    const maxX = Math.max(bounds.x + 4, bounds.x + bounds.w - w - 4);
    const maxY = Math.max(bounds.y + 4, bounds.y + bounds.h - h - 4);
    let best = null;
    let bestScore = Infinity;
    cands.forEach((cand) => {
      let score = 0;
      const x = clamp(cand.x, bounds.x + 4, maxX);
      const y = clamp(cand.y, bounds.y + 4, maxY);
      score += (Math.abs(x - cand.x) + Math.abs(y - cand.y)) * 1.6;
      placed.forEach((pl) => {
        if (rectOverlap({ x, y, w, h }, pl, 7)) score += 6000;
      });
      (it.obstacles || []).forEach((o) => {
        if (o.id !== it.id && rectOverlap({ x, y, w, h }, { x: o.x - o.r - 2, y: o.y - o.r - 2, w: o.r * 2 + 4, h: o.r * 2 + 4 }, 1)) {
          score += 150;
        }
      });
      if (score < bestScore) { bestScore = score; best = { x, y, w, h, id: it.id, item: it }; }
    });
    placed.push(best);
  });
  let html = '';
  const byId = {};
  placed.forEach((pl) => {
    const it = pl.item;
    byId[it.id] = pl;
    const ax = it.x;
    const ay = it.y;
    const px = clamp(ax, pl.x, pl.x + pl.w);
    const py = clamp(ay, pl.y, pl.y + pl.h);
    const dx = ax - px;
    const dy = ay - py;
    const len = Math.hypot(dx, dy) || 1;
    const ex = ax - (dx / len) * (it.r || 5);
    const ey = ay - (dy / len) * (it.r || 5);
    html += '<line class="leader-strong" x1="' + n2(px) + '" y1="' + n2(py) + '" x2="' + n2(ex) + '" y2="' + n2(ey) + '"/>';
    html += '<rect class="callout-bg" x="' + n2(pl.x) + '" y="' + n2(pl.y) + '" width="' + n2(pl.w) + '" height="' + n2(pl.h) + '" rx="8"/>';
    html += '<rect class="f-' + it.colorClass + '" x="' + n2(pl.x) + '" y="' + n2(pl.y + 7) + '" width="3" height="' + n2(pl.h - 14) + '" rx="1.5"/>';
    if (it.tag) {
      html += '<text class="t-callout-title" x="' + n2(pl.x + 12) + '" y="' + n2(pl.y + 18) + '">' + esc(it.title) + '</text>';
      html += '<text class="t-callout-tag t-accent-' + it.colorClass + '" x="' + n2(pl.x + pl.w - 9) + '" y="' + n2(pl.y + 17) + '" text-anchor="end">' + esc(it.tag) + '</text>';
      (it.lines || []).forEach((ln, li) => {
        html += '<text class="t-callout-body" x="' + n2(pl.x + 12) + '" y="' + n2(pl.y + 34 + li * 13) + '">' + esc(ln) + '</text>';
      });
    } else {
      html += '<text class="t-callout-title t-accent-' + it.colorClass + '" x="' + n2(pl.x + 12) + '" y="' + n2(pl.y + 17) + '">' + esc(it.title) + '</text>';
      (it.lines || []).forEach((ln, li) => {
        html += '<text class="t-callout-body" x="' + n2(pl.x + 12) + '" y="' + n2(pl.y + 31 + li * 13) + '">' + esc(ln) + '</text>';
      });
    }
  });
  return { html, rects: items.map((it) => byId[it.id]).filter(Boolean), byId };
}

/* ============================================================
   时间轨迹状态机（按章节 id 存储）
   ============================================================ */
function tlEntry(ch) {
  if (!state.tl[ch.id]) state.tl[ch.id] = { progress: 0, started: false, startTime: 0, manual: false };
  return state.tl[ch.id];
}
function tlDurationMs(ch) {
  if (state.mode === 'present') return clamp((ch.duration || 7) * 1000 * 0.72, 1600, 6500);
  return 6500;
}
function getTlProgress(ch) {
  const e = state.tl[ch.id];
  return e ? clamp(e.progress, 0, 1) : 0;
}
function ensureTimelineStarted(ch, now) {
  if (!ch || ch.chart !== 'trajectory') return;
  const e = tlEntry(ch);
  if (!e.started && !e.manual) {
    e.started = true;
    e.startTime = now || performance.now();
    e.progress = 0;
    state.dirty = true;
  }
}
function replayTimeline() {
  const ch = state.chapters[state.activeIndex];
  if (!ch || ch.chart !== 'trajectory') return;
  const e = tlEntry(ch);
  e.started = true;
  e.startTime = performance.now();
  e.progress = 0;
  e.manual = false;
  state.dirty = true;
}
function tickTimelines(now) {
  const P = state.P;
  state.chapters.forEach((ch, j) => {
    if (ch.chart !== 'trajectory') return;
    const e = tlEntry(ch);
    if (P < j - 0.55) {
      if (e.progress !== 0 || e.started || e.manual) { e.progress = 0; e.started = false; e.manual = false; state.dirty = true; }
      return;
    }
    if (P > j + 0.16) {
      if (e.progress !== 1) { e.progress = 1; e.started = true; state.dirty = true; }
      return;
    }
    if (e.manual) {
      if (e.progress !== 1) { e.progress = 1; state.dirty = true; }
      return;
    }
    const near = Math.abs(P - j) <= 0.56 || state.ioActive === j;
    if (!near) return;
    if (!e.started) {
      e.started = true;
      e.startTime = now;
      e.progress = 0;
    }
    const dur = tlDurationMs(ch);
    const p = clamp((now - e.startTime) / dur, 0, 1);
    if (p !== e.progress) {
      e.progress = p;
      state.dirty = true;
    }
  });
}
function updateTimelinePanel(st) {
  const fill = $('#tlFill');
  const yr = $('#tlYear');
  if (fill) fill.style.width = (clamp(st.tlProgress || 0, 0, 1) * 100).toFixed(2) + '%';
  if (yr && yr.textContent !== String(st.yearLabel)) yr.textContent = String(st.yearLabel);
}
function initChartControls() {
  const replay = $('#tlReplay');
  if (replay) replay.addEventListener('click', () => replayTimeline());
}

/* ============================================================
   章节状态 2 · 洲际分层（五条大洲泳道 + 均值锚点）
   ============================================================ */
function facetsState(ch) {
  const W = state.W;
  const H = state.H;
  const p = plotRect(W, H);
  const mX = pickMetric(['gdp']);
  const mY = pickMetric(['life']);
  const mSize = metricById('pop');
  const year = ch.focusYear;
  const narrow = W < 560;
  const pf = { l: narrow ? 52 : 74, r: p.r, t: p.t, b: p.b, W, H };
  const conts = DATA.continents;
  const n = conts.length || 1;
  const laneH = (pf.b - pf.t) / n;
  const compact = laneH < 68;
  const focus = focusIdsOf(ch);
  const focusSet = {};
  focus.forEach((id) => { focusSet[id] = true; });
  const marks = {};
  const statsX = continentStats(mX.id, year);
  const statsY = continentStats(mY.id, year);
  let back = '';
  let front = '';

  // 纵向网格与 X 轴
  (mX.ticks || []).forEach((t) => {
    const x = pf.l + metricPct(mX, t.v) * (pf.r - pf.l);
    if (x < pf.l - 1 || x > pf.r + 1) return;
    back += '<line class="grid-line" x1="' + n2(x) + '" y1="' + n2(pf.t) + '" x2="' + n2(x) + '" y2="' + n2(pf.b) + '"/>';
    back += '<text class="t-tick" x="' + n2(x) + '" y="' + n2(pf.b + 15) + '" text-anchor="middle">' + esc(t.label) + '</text>';
  });
  back += '<line class="axis-line" x1="' + n2(pf.l) + '" y1="' + n2(pf.b) + '" x2="' + n2(pf.r) + '" y2="' + n2(pf.b) + '"/>';
  back += '<text class="t-axis-strong" x="' + n2((pf.l + pf.r) / 2) + '" y="' + n2(H - 11) + '" text-anchor="middle">' + esc(mX.axisTitle) + ' · 纵轴为洲内' + esc(mY.short) + '</text>';

  conts.forEach((cont, ci) => {
    const top = pf.t + ci * laneH;
    const allowed = continentAllowed(ch, cont.id);
    const laneAlpha = allowed ? 1 : 0.2;
    const list = DATA.countries.filter((c) => c.cont === cont.id);
    back += '<g opacity="' + laneAlpha + '">' +
      '<rect class="lane-bg" x="' + n2(pf.l - 2) + '" y="' + n2(top + 3) + '" width="' + n2(pf.r - pf.l + 2) + '" height="' + n2(laneH - 6) + '" rx="10" fill-opacity="' + (compact ? 0.42 : 0.55) + '"/>' +
      '<rect class="' + contFillClass(cont.id) + '" x="' + n2(pf.l - 2) + '" y="' + n2(top + 3) + '" width="4" height="' + n2(laneH - 6) + '" rx="2" opacity="0.9"/>' +
      '</g>';

    // 左侧大洲泳道标签
    const labelX = pf.l - 10;
    const cyLane = top + laneH / 2;
    front += '<g opacity="' + laneAlpha + '">' +
      '<text class="t-lane' + (narrow ? ' is-narrow' : '') + (compact && !narrow ? ' is-compact' : '') + '" x="' + n2(labelX) + '" y="' + n2(compact ? cyLane + 4 : cyLane - 2) + '" text-anchor="end">' + esc(cont.name) + '</text>' +
      (!compact ? '<text class="t-lane-en" x="' + n2(labelX) + '" y="' + n2(cyLane + 13) + '" text-anchor="end">' + esc(cont.en) + '</text>' : '') +
      '</g>';

    // 泳道内气泡
    if (list.length) {
      const innerTop = top + (compact ? 4 : 38);
      const innerBot = top + laneH - (compact ? 4 : 7);
      const c0 = innerTop + (innerBot - innerTop) / 2;
      const half = Math.max(4, (innerBot - innerTop) / 2);
      const rK = compact ? clamp(laneH / 70, 0.45, 0.75) : clamp(laneH / 112, 0.5, 0.95);
      list.forEach((c) => {
        const vx = getVal(c, mX.id, year);
        const vy = getVal(c, mY.id, year);
        const vp = mSize ? getVal(c, 'pop', year) : 120;
        const cx = pf.l + metricPct(mX, vx) * (pf.r - pf.l);
        const jit = (hash01(c.id + '|lane') - 0.5) * (compact ? 2 : 5);
        const cy = clamp(c0 - (metricPct(mY, vy) - 0.5) * (half * 1.58) + jit, innerTop + 1, innerBot - 1);
        const r = mSize ? (1.1 + 0.31 * Math.sqrt(Math.max(1, vp))) * rK : 4.2;
        let op = 0.86;
        if (!allowed) op = 0.05;
        const isF = allowed && focusSet[c.id];
        marks[c.id] = {
          pts: circlePoints(cx, cy, r), opacity: op,
          stroke: isF ? 'var(--gold)' : '', sw: isF ? 1.6 : 0,
          cx, cy, r
        };
      });
    }

    if (!compact) {
      const sx = statsX[cont.id] || { mean: 0 };
      const sy = statsY[cont.id] || { mean: 0 };
      const gmin = list.length ? Math.min.apply(null, list.map((c) => getVal(c, mX.id, year))) : 0;
      const gmax = list.length ? Math.max.apply(null, list.map((c) => getVal(c, mX.id, year))) : 0;
      const lmin = list.length ? Math.min.apply(null, list.map((c) => getVal(c, mY.id, year))) : 0;
      const lmax = list.length ? Math.max.apply(null, list.map((c) => getVal(c, mY.id, year))) : 0;
      front += '<g opacity="' + laneAlpha + '">' +
        '<text class="t-anno" x="' + n2(pf.r - 10) + '" y="' + n2(top + 16) + '" text-anchor="end">均值 人均GDP ' + esc(compactGdp(sx.mean)) + ' · 预期寿命 ' + sy.mean.toFixed(1) + ' 岁</text>' +
        '<text class="t-anno-muted" x="' + n2(pf.r - 10) + '" y="' + n2(top + 30) + '" text-anchor="end">' + list.length + ' 个经济体 · 人均GDP ' + esc(compactGdp(gmin)) + '–' + esc(compactGdp(gmax)) + ' · 寿命 ' + lmin.toFixed(1) + '–' + lmax.toFixed(1) + ' 岁</text>' +
        '</g>';
      // 均值锚点
      const ax = pf.l + metricPct(mX, sx.mean) * (pf.r - pf.l);
      const innerTop2 = top + 38;
      const innerBot2 = top + laneH - 7;
      const c02 = (innerTop2 + innerBot2) / 2;
      const half2 = Math.max(4, (innerBot2 - innerTop2) / 2);
      const ay = c02 - (metricPct(mY, sy.mean) - 0.5) * (half2 * 1.58);
      const sc = contStrokeClass(cont.id);
      const accent = 't-accent-' + (CONT_NAMES[cont.id] ? cont.id : 'other');
      front += '<g opacity="' + laneAlpha + '">' +
        '<line class="leader" x1="' + n2(ax) + '" y1="' + n2(top + 36) + '" x2="' + n2(ax) + '" y2="' + n2(top + laneH - 6) + '"/>' +
        '<line class="' + sc + '" x1="' + n2(ax - 12) + '" y1="' + n2(ay) + '" x2="' + n2(ax + 12) + '" y2="' + n2(ay) + '" stroke-width="1.2" opacity="0.85"/>' +
        '<line class="' + sc + '" x1="' + n2(ax) + '" y1="' + n2(ay - 12) + '" x2="' + n2(ax) + '" y2="' + n2(ay + 12) + '" stroke-width="1.2" opacity="0.85"/>' +
        '<circle class="anchor-ring ' + sc + '" cx="' + n2(ax) + '" cy="' + n2(ay) + '" r="7.5"/>' +
        '<circle class="anchor-core" cx="' + n2(ax) + '" cy="' + n2(ay) + '" r="2.4"/>' +
        '<text class="t-cname ' + accent + '" x="' + n2(ax + 11) + '" y="' + n2(ay - 9) + '">均值</text>' +
        '</g>';
    }
  });

  return {
    kind: 'facets', chartKind: 'facets',
    yearLabel: String(year), yearTitle: '聚焦年份',
    deck: year + ' 年 · 五条泳道各为一个大洲 · 横向人均 GDP（对数） · 纵向洲内预期寿命',
    chip: ch.hint || '洲际分面',
    marks, trails: '', back, front,
    clip: { x: 0, y: 0, w: W, h: H },
    legendMode: 'static', legendNote: '◇ 洲均值锚点',
    plot: pf
  };
}

/* ============================================================
   章节状态 3 · 时代轨迹（焦点国家发光尾迹 + 关键节点标注）
   ============================================================ */
function trajectoryState(ch) {
  const W = state.W;
  const H = state.H;
  const p = plotRect(W, H);
  const mX = pickMetric(['gdp']);
  const mY = pickMetric(['life']);
  const mSize = metricById('pop');
  const y0 = DATA.years[0];
  const yLast = DATA.years[DATA.years.length - 1];
  const yEnd = clamp(Math.round(ch.focusYear), y0, yLast);
  const e = tlEntry(ch);
  const pe = easeInOutCubic(clamp(e.progress, 0, 1));
  const yearFloat = lerp(y0, yEnd, pe);
  let focus = focusIdsOf(ch);
  if (!focus.length) focus = ['CHN', 'IND', 'KOR', 'NGA', 'USA'].filter((id) => DATA.byId[id]);
  if (!focus.length) focus = DATA.countries.slice(0, 5).map((c) => c.id);
  const focusSet = {};
  focus.forEach((id) => { focusSet[id] = true; });

  const xOf = (v) => p.l + metricPct(mX, v) * (p.r - p.l);
  const yOf = (v) => p.b - metricPct(mY, v) * (p.b - p.t);
  const marks = {};

  DATA.countries.forEach((c) => {
    const vx = getValF(c, mX.id, yearFloat);
    const vy = getValF(c, mY.id, yearFloat);
    const vp = mSize ? getVal(c, 'pop', yearFloat) : 120;
    const cx = xOf(vx);
    const cy = yOf(vy);
    const allowed = continentAllowed(ch, c.cont);
    const isF = !!focusSet[c.id] && allowed;
    const r = popRadius(vp, W, H, isF ? 1.0 : 0.74);
    let op = isF ? 0.96 : 0.2;
    if (!allowed) op = 0.05;
    marks[c.id] = {
      pts: circlePoints(cx, cy, r), opacity: op,
      stroke: isF ? 'var(--panel-solid)' : '', sw: isF ? 1.6 : 0,
      cx, cy, r
    };
  });

  let trails = '';
  let front = '';
  const events = [];
  const obstacles = [];
  focus.forEach((id) => {
    const c = DATA.byId[id];
    const m = marks[id];
    if (!c || !m || m.opacity < 0.2) return;
    obstacles.push({ id: c.id, x: m.cx, y: m.cy, r: m.r });
  });
  focus.forEach((id) => {
    const c = DATA.byId[id];
    const m = marks[id];
    if (!c || !m || m.opacity < 0.2) return;
    // 尾迹：整数年份 + 当前分数年份
    if (yearFloat > y0 + 0.02) {
      const pts = [];
      const floorY = Math.floor(yearFloat + 1e-6);
      for (let yy = y0; yy <= Math.min(floorY, yEnd); yy++) {
        pts.push([xOf(getVal(c, mX.id, yy)), yOf(getVal(c, mY.id, yy))]);
      }
      if (yearFloat - floorY > 0.02 && floorY < yEnd) {
        pts.push([xOf(getValF(c, mX.id, yearFloat)), yOf(getValF(c, mY.id, yearFloat))]);
      }
      if (pts.length >= 2) {
        const d = openCurvePath(pts);
        const sc = contStrokeClass(c.cont);
        trails += '<path class="trail trail-glow ' + sc + '" filter="url(#softGlow)" d="' + d + '"/>' +
          '<path class="trail trail-mid ' + sc + '" d="' + d + '"/>' +
          '<path class="trail trail-core ' + sc + '" d="' + d + '"/>';
      }
    }
    // 事件节点与标注
    (c.events || []).forEach((ev) => {
      if (ev.year > yearFloat + 0.001) return;
      const evx = xOf(getVal(c, mX.id, ev.year));
      const evy = yOf(getVal(c, mY.id, ev.year));
      front += '<circle class="event-dot ' + contStrokeClass(c.cont) + '" cx="' + n2(evx) + '" cy="' + n2(evy) + '" r="3.2"/>';
      const dy = yearFloat - ev.year;
      if (dy <= 4.8) {
        let alpha = clamp(dy / 0.45, 0, 1) * clamp((4.8 - dy) / 0.9, 0, 1);
        if (dy < 0.45) alpha = 1;
        if (alpha > 0.02) {
          const lines = wrapCJK(ev.label, 12);
          events.push({
            id: c.id + '-' + ev.year, x: evx, y: evy, r: 4, alpha,
            w: 160, h: 30 + lines.length * 13 + 4,
            title: ev.year + ' 年 · ' + c.name, tag: '', lines,
            colorClass: CONT_NAMES[c.cont] ? c.cont : 'other',
            obstacles
          });
        }
      }
    });
  });

  // 标注（按 alpha 淡入淡出）
  let eventRects = [];
  if (events.length) {
    const built = buildCalloutsHTML(events, { x: 8, y: p.t, w: W - 16, h: p.b - p.t });
    let alpha = 1;
    let any = false;
    events.forEach((ev) => {
      if (!built.byId[ev.id]) return;
      if (!any) { alpha = ev.alpha; any = true; } else alpha = Math.min(alpha, ev.alpha);
    });
    front += '<g opacity="' + alpha.toFixed(3) + '">' + built.html + '</g>';
    eventRects = built.rects;
  }

  // 焦点国家标签（跟随气泡头部）
  focus.forEach((id) => {
    const c = DATA.byId[id];
    const m = marks[id];
    if (!c || !m || m.opacity < 0.2) return;
    const leftSide = m.cx > p.r - 56;
    const lx = leftSide ? m.cx - m.r - 5 : m.cx + m.r + 5;
    const anchor = leftSide ? 'end' : 'start';
    front += '<text class="t-cname is-focus" x="' + n2(lx) + '" y="' + n2(clamp(m.cy + 4, p.t + 10, p.b - 4)) + '" text-anchor="' + anchor + '">' + esc(c.name) + '</text>';
  });

  return {
    kind: 'trajectory', chartKind: 'trajectory',
    yearLabel: String(Math.round(yearFloat)), yearTitle: '时间演进',
    deck: y0 + ' → ' + yEnd + ' 年 · 焦点：' + focus.map((id) => (DATA.byId[id] ? DATA.byId[id].name : id)).join('、'),
    chip: ch.hint || '轨迹自动演进',
    marks, trails, back: scatterDecor(p, mX, mY), front,
    clip: { x: 0, y: 0, w: W, h: H },
    legendMode: 'static', legendNote: '发光轨迹 = 焦点经济体 ' + y0 + ' 年起路径',
    plot: p,
    tlProgress: e.progress,
    yearFloat,
    eventRects,
    meta: { mX: mX.id, mY: mY.id, yearFloat, focus }
  };
}

/* ============================================================
   章节状态 4 · 分化与占比（桑基流向条带）
   ============================================================ */
function layoutBands(items, total, Hs, minH) {
  const raw = items.map((it) => Math.max(minH, total > 0 ? (it.value / total) * Hs : Hs / Math.max(1, items.length)));
  const sum = raw.reduce((a, b) => a + b, 0) || 1;
  const k = Hs / sum;
  const out = {};
  let y = 0;
  items.forEach((it, i) => {
    const h = raw[i] * k;
    out[it.id] = { y0: y, y1: y + h, h };
    y += h;
  });
  return out;
}
function ribbonPoints8(xL, xR, yTL, yBL, yTR, yBR) {
  const pts = [];
  for (let k = 0; k < 8; k++) {
    const t = k / 7;
    pts.push([lerp(xL, xR, t), lerp(yTL, yTR, smoothstep(t))]);
  }
  for (let k = 0; k < 8; k++) {
    const t = 1 - k / 7;
    pts.push([lerp(xL, xR, t), lerp(yBL, yBR, smoothstep(t))]);
  }
  return pts;
}
function relaxPositions(items, minGap, minY, maxY) {
  const arr = items.map((it) => Object.assign({}, it)).sort((a, b) => a.target - b.target);
  arr.forEach((it) => { it.y = it.target; });
  for (let i = 1; i < arr.length; i++) {
    if (arr[i].y - arr[i - 1].y < minGap) arr[i].y = arr[i - 1].y + minGap;
  }
  if (arr.length && arr[arr.length - 1].y > maxY) {
    arr[arr.length - 1].y = maxY;
    for (let i = arr.length - 2; i >= 0; i--) {
      if (arr[i + 1].y - arr[i].y < minGap) arr[i].y = arr[i + 1].y - minGap;
    }
  }
  if (arr.length && arr[0].y < minY) {
    arr[0].y = minY;
    for (let i = 1; i < arr.length; i++) {
      if (arr[i].y - arr[i - 1].y < minGap) arr[i].y = arr[i - 1].y + minGap;
    }
  }
  return arr;
}

function compositionState(ch) {
  const W = state.W;
  const H = state.H;
  const p = plotRect(W, H);
  const mCo2 = metricById('co2');
  const mPop = metricById('pop');
  if (!mCo2 || !mPop) return unavailableState(ch, 'composition', '无法绘制流向条带', '缺少指标：人均碳排放 / 人口');
  const year = ch.focusYear;
  const narrow = W < 560;
  const barW = narrow ? 9 : 14;
  const inset = clamp(W * 0.27, 92, W * 0.31);
  const leftX = inset;
  const rightX = W - inset;
  const top = p.t + (narrow ? 14 : 28);
  const bottom = p.b - (narrow ? 14 : 24);
  const Hs = Math.max(80, bottom - top);
  const xL = leftX + barW / 2 + 1;
  const xR = rightX - barW / 2 - 1;
  const focus = focusIdsOf(ch);
  const focusSet = {};
  focus.forEach((id) => { focusSet[id] = true; });

  const rows = DATA.countries.map((c) => {
    const pop = Math.max(0, getVal(c, 'pop', year));
    const co2pc = Math.max(0, getVal(c, 'co2', year));
    return { id: c.id, c, co2: co2pc * pop, pop };
  });
  const totalCo2 = rows.reduce((a, r) => a + r.co2, 0) || 1;
  const totalPop = rows.reduce((a, r) => a + r.pop, 0) || 1;

  const contOrder = DATA.continents.map((c) => c.id);
  const orderedLeft = [];
  const orderedRight = [];
  contOrder.forEach((cid) => {
    const inC = rows.filter((r) => r.c.cont === cid);
    inC.slice().sort((a, b) => b.co2 - a.co2 || b.pop - a.pop).forEach((r) => orderedLeft.push({ id: r.id, value: r.co2 }));
    inC.slice().sort((a, b) => b.pop - a.pop || b.co2 - a.co2).forEach((r) => orderedRight.push({ id: r.id, value: r.pop }));
  });
  // 其他大洲（CSV 未知分类）兜底追加
  rows.forEach((r) => {
    if (contOrder.indexOf(r.c.cont) >= 0) return;
    orderedLeft.push({ id: r.id, value: r.co2 });
    orderedRight.push({ id: r.id, value: r.pop });
  });
  const bandL = layoutBands(orderedLeft, totalCo2, Hs, narrow ? 1.8 : 2.4);
  const bandR = layoutBands(orderedRight, totalPop, Hs, narrow ? 1.8 : 2.4);

  const marks = {};
  rows.forEach((r) => {
    const bl = bandL[r.id];
    const br = bandR[r.id];
    const pts = ribbonPoints8(xL, xR, top + bl.y0, top + bl.y1, top + br.y0, top + br.y1);
    const allowed = continentAllowed(ch, r.c.cont);
    let op = 0.54;
    if (!allowed) op = 0.05;
    else if (focusSet[r.id]) op = 0.86;
    marks[r.id] = {
      pts, opacity: op,
      stroke: allowed && focusSet[r.id] ? 'var(--gold)' : 'none',
      sw: allowed && focusSet[r.id] ? 1.3 : 0
    };
  });

  // 各大洲份额
  const shares = {};
  contOrder.forEach((cid) => {
    let co2 = 0;
    let pop = 0;
    rows.forEach((r) => { if (r.c.cont === cid) { co2 += r.co2; pop += r.pop; } });
    shares[cid] = { name: continentName(cid), co2: co2 / totalCo2, pop: pop / totalPop };
  });

  let back = '';
  let front = '';
  // 表头
  back += '<text class="t-axis-strong" x="' + n2(leftX) + '" y="' + n2(top - 15) + '" text-anchor="middle">碳排放份额</text>';
  back += '<text class="t-axis-strong" x="' + n2(rightX) + '" y="' + n2(top - 15) + '" text-anchor="middle">人口份额</text>';
  if (!narrow) {
    back += '<text class="t-anno-muted" x="' + n2(leftX) + '" y="' + n2(top - 3) + '" text-anchor="middle">' + year + ' 年 · 人均 × 人口</text>';
    back += '<text class="t-anno-muted" x="' + n2(rightX) + '" y="' + n2(top - 3) + '" text-anchor="middle">' + year + ' 年 · 常住人口</text>';
  }

  // 两端堆叠条 + 国家标签
  const leftSorted = rows.slice().sort((a, b) => (top + bandL[a.id].y0) - (top + bandL[b.id].y0));
  rows.forEach((r) => {
    const bl = bandL[r.id];
    const br = bandR[r.id];
    const allowed = continentAllowed(ch, r.c.cont);
    const op = allowed ? 0.94 : 0.18;
    front += '<rect class="' + contFillClass(r.c.cont) + '" x="' + n2(leftX - barW / 2) + '" y="' + n2(top + bl.y0) + '" width="' + barW + '" height="' + n2(Math.max(1, bl.h - 0.4)) + '" rx="' + n2(Math.min(2.5, bl.h / 2)) + '" opacity="' + op + '"/>';
    front += '<rect class="' + contFillClass(r.c.cont) + '" x="' + n2(rightX - barW / 2) + '" y="' + n2(top + br.y0) + '" width="' + barW + '" height="' + n2(Math.max(1, br.h - 0.4)) + '" rx="' + n2(Math.min(2.5, br.h / 2)) + '" opacity="' + op + '"/>';
  });
  if (!narrow) {
    leftSorted.forEach((r) => {
      const bl = bandL[r.id];
      if (bl.h < 19 || !continentAllowed(ch, r.c.cont)) return;
      const ly = top + bl.y0 + bl.h / 2 + 3.6;
      front += '<text class="t-cname" x="' + n2(leftX + barW / 2 + 6) + '" y="' + n2(ly) + '">' + esc(r.c.name) + '</text>';
    });
    const rightSorted = rows.slice().sort((a, b) => (top + bandR[a.id].y0) - (top + bandR[b.id].y0));
    rightSorted.forEach((r) => {
      const br = bandR[r.id];
      if (br.h < 19 || !continentAllowed(ch, r.c.cont)) return;
      const ry = top + br.y0 + br.h / 2 + 3.6;
      front += '<text class="t-cname" x="' + n2(rightX - barW / 2 - 6) + '" y="' + n2(ry) + '" text-anchor="end">' + esc(r.c.name) + '</text>';
    });
  }

  // 大洲分组标签（自动避让）
  const groupMinGap = 17;
  const leftTargets = [];
  const rightTargets = [];
  contOrder.forEach((cid) => {
    const inC = rows.filter((r) => r.c.cont === cid);
    if (!inC.length) return;
    let minL = Infinity;
    let maxL = -Infinity;
    let minR = Infinity;
    let maxR = -Infinity;
    inC.forEach((r) => {
      if (top + bandL[r.id].y0 < minL) minL = top + bandL[r.id].y0;
      if (top + bandL[r.id].y1 > maxL) maxL = top + bandL[r.id].y1;
      if (top + bandR[r.id].y0 < minR) minR = top + bandR[r.id].y0;
      if (top + bandR[r.id].y1 > maxR) maxR = top + bandR[r.id].y1;
    });
    const sh = shares[cid];
    const pctL = narrow ? Math.round(sh.co2 * 100) + '%' : (sh.co2 * 100).toFixed(1) + '%';
    const pctR = narrow ? Math.round(sh.pop * 100) + '%' : (sh.pop * 100).toFixed(1) + '%';
    leftTargets.push({ id: cid, target: (minL + maxL) / 2, text: sh.name + ' ' + pctL, allowed: continentAllowed(ch, cid) });
    rightTargets.push({ id: cid, target: (minR + maxR) / 2, text: sh.name + ' ' + pctR, allowed: continentAllowed(ch, cid) });
  });
  const leftPos = relaxPositions(leftTargets, groupMinGap, top + 8, top + Hs - 8);
  const rightPos = relaxPositions(rightTargets, groupMinGap, top + 8, top + Hs - 8);
  const grpFont = narrow ? 9 : 10.5;
  leftPos.forEach((it) => {
    const lx = leftX - barW / 2 - 8;
    const op = it.allowed ? 1 : 0.25;
    if (Math.abs(it.y - it.target) > 1.5) {
      front += '<line class="leader" opacity="' + (op * 0.8) + '" x1="' + n2(leftX - barW / 2 - 1) + '" y1="' + n2(it.target) + '" x2="' + n2(lx + 1) + '" y2="' + n2(it.y) + '"/>';
    }
    front += '<text class="t-anno-strong" x="' + n2(lx) + '" y="' + n2(it.y + 3.5) + '" text-anchor="end" style="font-size:' + grpFont + 'px" opacity="' + op + '">' + esc(it.text) + '</text>';
  });
  rightPos.forEach((it) => {
    const rx = rightX + barW / 2 + 8;
    const op = it.allowed ? 1 : 0.25;
    if (Math.abs(it.y - it.target) > 1.5) {
      front += '<line class="leader" opacity="' + (op * 0.8) + '" x1="' + n2(rightX + barW / 2 + 1) + '" y1="' + n2(it.target) + '" x2="' + n2(rx - 1) + '" y2="' + n2(it.y) + '"/>';
    }
    front += '<text class="t-anno-strong" x="' + n2(rx) + '" y="' + n2(it.y + 3.5) + '" style="font-size:' + grpFont + 'px" opacity="' + op + '">' + esc(it.text) + '</text>';
  });

  // 中心洞察标注（桌面端）
  const insights = [];
  let hi = null;
  let lo = null;
  Object.keys(shares).forEach((cid) => {
    const sh = shares[cid];
    const d = sh.co2 - sh.pop;
    const item = { id: cid, name: sh.name, co2: sh.co2, pop: sh.pop, d };
    insights.push(item);
    if (!hi || d > hi.d) hi = item;
    if (!lo || d < lo.d) lo = item;
  });
  if (!narrow && hi && lo) {
    const cw = 224;
    const chh = 46;
    const cxm = (leftX + rightX) / 2;
    const cx0 = clamp(cxm - cw / 2, leftX + 16, rightX - 16 - cw);
    const cards = [
      { x: cx0, y: top + Hs * 0.14, color: 'red', title: '排放份额高于人口份额', body: hi.name + '：人口 ' + (hi.pop * 100).toFixed(1) + '% → 碳排放 ' + (hi.co2 * 100).toFixed(1) + '%' },
      { x: cx0, y: top + Hs * 0.70, color: 'teal', title: '排放份额低于人口份额', body: lo.name + '：人口 ' + (lo.pop * 100).toFixed(1) + '% → 碳排放 ' + (lo.co2 * 100).toFixed(1) + '%' }
    ];
    cards.forEach((cd) => {
      front += '<g>' +
        '<rect class="callout-bg" x="' + n2(cd.x) + '" y="' + n2(cd.y) + '" width="' + cw + '" height="' + chh + '" rx="9" fill-opacity="0.93"/>' +
        '<rect class="f-' + cd.color + '" x="' + n2(cd.x) + '" y="' + n2(cd.y + 8) + '" width="3" height="' + (chh - 16) + '" rx="1.5"/>' +
        '<text class="t-callout-tag t-accent-' + cd.color + '" x="' + n2(cd.x + 12) + '" y="' + n2(cd.y + 17) + '">' + esc(cd.title) + '</text>' +
        '<text class="t-anno" x="' + n2(cd.x + 12) + '" y="' + n2(cd.y + 34) + '">' + esc(cd.body) + '</text>' +
        '</g>';
    });
  }

  return {
    kind: 'composition', chartKind: 'composition',
    yearLabel: String(year), yearTitle: '聚焦年份',
    deck: '左 碳排放份额 → 右 人口份额 · 条带宽度与份额成比例 · ' + year + ' 年',
    chip: ch.hint || '桑基流向条带',
    marks, trails: '', back, front,
    clip: { x: 0, y: 0, w: W, h: H },
    legendMode: 'static', legendNote: '条带颜色 = 大洲',
    plot: p,
    insights: { hi, lo, shares }
  };
}

/* ============================================================
   章节状态 5 · 异常值聚焦（拉近 + OLS 拟合 + 引线标注）
   ============================================================ */
const OUTLIER_META = {
  SGP: { tag: '高收入 · 低排放', color: 'teal' },
  NOR: { tag: '高收入 · 低排放', color: 'teal' },
  FRA: { tag: '高收入 · 低排放', color: 'teal' },
  CRI: { tag: '高寿 · 低碳典范', color: 'gold' },
  CHL: { tag: '高寿 · 低碳典范', color: 'gold' },
  SAU: { tag: '高排放对照', color: 'red' }
};
const OUTLIER_DEFAULT = ['SGP', 'NOR', 'FRA', 'CRI', 'CHL', 'SAU'];

function olsFit(points) {
  const n = points.length;
  if (n < 3) return { a: 0, b: 0 };
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  points.forEach((pt) => { sx += pt.x; sy += pt.y; sxx += pt.x * pt.x; sxy += pt.x * pt.y; });
  const mx = sx / n;
  const my = sy / n;
  const den = sxx - n * mx * mx;
  const b = Math.abs(den) < 1e-9 ? 0 : (sxy - n * mx * my) / den;
  return { a: my - b * mx, b };
}

function pickOutliers(ch, year, mX, mY) {
  let ids = focusIdsOf(ch);
  if (!ids.length) ids = OUTLIER_DEFAULT.filter((id) => DATA.byId[id]);
  if (!ids.length) {
    // 自定义数据：按残差自动挑选 4 个低排放离群 + 2 个高排放离群
    const pts = DATA.countries.map((c) => ({ c, x: Math.log10(Math.max(1, getVal(c, mX.id, year))), y: getVal(c, mY.id, year) }));
    const fit = olsFit(pts);
    pts.forEach((pt) => { pt.r = pt.y - (fit.a + fit.b * pt.x); });
    pts.sort((p1, p2) => p1.r - p2.r);
    const low = pts.slice(0, Math.min(4, pts.length)).map((pt) => ({ c: pt.c, meta: { tag: '低排放离群', color: 'teal' }, auto: true }));
    const high = pts.slice(-2).reverse().map((pt) => ({ c: pt.c, meta: { tag: '高排放离群', color: 'red' }, auto: true }));
    const seen = {};
    return low.concat(high).filter((o) => {
      if (seen[o.c.id]) return false;
      seen[o.c.id] = true;
      return true;
    });
  }
  return ids.map((id) => DATA.byId[id]).filter(Boolean).map((c) => ({
    c,
    meta: OUTLIER_META[c.id] || { tag: '重点关注', color: 'gold' }
  }));
}

function outliersState(ch) {
  const W = state.W;
  const H = state.H;
  const p = plotRect(W, H);
  const mX = pickMetric(['gdp']);
  const mY = pickMetric(['co2']);
  const mSize = metricById('pop');
  const year = ch.focusYear;
  const narrow = W < 560;
  if (!metricById('co2')) return unavailableState(ch, 'outliers', '无法绘制异常值图', '缺少指标：人均碳排放');

  const allX = DATA.countries.map((c) => getVal(c, mX.id, year)).filter((v) => v > 0);
  const loRaw = 8000;
  const hiRaw = Math.max(165000, (allX.length ? Math.max.apply(null, allX) : 165000) * 1.06);
  const X0 = Math.log10(loRaw);
  const X1 = Math.log10(hiRaw);
  const xOf = (v) => p.l + ((Math.log10(Math.max(1, v)) - X0) / (X1 - X0)) * (p.r - p.l);
  const yOf = (v) => p.b - metricPct(mY, v) * (p.b - p.t);

  // OLS：人均碳排放 ~ log10(人均 GDP)
  const fitPts = [];
  DATA.countries.forEach((c) => {
    const vx = getVal(c, mX.id, year);
    if (vx > 0) fitPts.push({ x: Math.log10(vx), y: getVal(c, mY.id, year) });
  });
  const fit = olsFit(fitPts);
  const fitAt = (v) => fit.a + fit.b * Math.log10(v);

  const chosen = pickOutliers(ch, year, mX, mY);
  const chosenMap = {};
  chosen.forEach((o) => { chosenMap[o.c.id] = o.meta; });
  const marks = {};
  const obstacles = [];
  const calloutItems = [];

  DATA.countries.forEach((c) => {
    const vx = getVal(c, mX.id, year);
    const vy = getVal(c, mY.id, year);
    const vp = mSize ? getVal(c, 'pop', year) : 120;
    const cx = xOf(vx);
    const cy = yOf(vy);
    const r = mSize ? popRadius(vp, W, H, 0.78) : 6.2;
    const meta = chosenMap[c.id];
    const allowed = continentAllowed(ch, c.cont);
    const inside = vx > 0 && Math.log10(Math.max(1, vx)) >= X0 - 0.02;
    let op = inside ? 0.42 : 0;
    if (!allowed) op = 0;
    if (meta && allowed) op = 0.97;
    const ringColor = meta ? (['teal', 'gold', 'red'].indexOf(meta.color) >= 0 ? 'var(--' + meta.color + ')' : 'var(--ink)') : '';
    marks[c.id] = {
      pts: circlePoints(cx, cy, inside ? r : 0.01), opacity: op,
      stroke: ringColor, sw: meta && allowed ? 2.1 : 0,
      cx, cy, r
    };
    if (inside) obstacles.push({ id: c.id, x: cx, y: cy, r });
    if (meta && allowed && inside) {
      let lines;
      if (meta.color === 'gold') {
        const mLife = metricById('life') || mX;
        const mCo2 = metricById('co2') || mY;
        lines = [mLife.short + ' ' + mLife.fmt(getVal(c, mLife.id, year)), mCo2.short + ' ' + mCo2.fmt(getVal(c, mCo2.id, year))];
      } else {
        lines = [mX.short + ' ' + mX.fmt(vx), mY.short + ' ' + mY.fmt(vy)];
      }
      calloutItems.push({
        id: c.id, x: cx, y: cy, r: r + 5,
        w: narrow ? 156 : 178, h: 56,
        title: c.name, tag: meta.tag, lines,
        colorClass: meta.color,
        obstacles
      });
    }
  });

  // 坐标轴：横轴为拉近后的对数收入区间
  let back = '<g class="grid">';
  (mY.ticks || []).forEach((t) => {
    const y = yOf(t.v);
    if (y < p.t - 1 || y > p.b + 1) return;
    back += '<line class="grid-line" x1="' + n2(p.l) + '" y1="' + n2(y) + '" x2="' + n2(p.r) + '" y2="' + n2(y) + '"/>';
    back += '<text class="t-tick" x="' + n2(p.l - 8) + '" y="' + n2(y + 3.5) + '" text-anchor="end">' + esc(t.label) + '</text>';
  });
  [10000, 20000, 50000, 100000, 200000].forEach((v) => {
    if (v < loRaw || v > hiRaw) return;
    const x = xOf(v);
    if (x < p.l - 1 || x > p.r + 1) return;
    back += '<line class="grid-line" x1="' + n2(x) + '" y1="' + n2(p.t) + '" x2="' + n2(x) + '" y2="' + n2(p.b) + '"/>';
    back += '<text class="t-tick" x="' + n2(x) + '" y="' + n2(p.b + 15) + '" text-anchor="middle">' + esc(mX.tick(v)) + '</text>';
  });
  back += '<line class="axis-line" x1="' + n2(p.l) + '" y1="' + n2(p.b) + '" x2="' + n2(p.r) + '" y2="' + n2(p.b) + '"/>';
  back += '<line class="axis-line" x1="' + n2(p.l) + '" y1="' + n2(p.t) + '" x2="' + n2(p.l) + '" y2="' + n2(p.b) + '"/>';
  back += '<text class="t-axis-strong" x="' + n2((p.l + p.r) / 2) + '" y="' + n2(H - 11) + '" text-anchor="middle">' + esc(mX.axisTitle) + ' · 拉近 8k–' + Math.round(hiRaw / 1000) + 'k</text>';
  back += '<text class="t-axis-strong" transform="translate(15 ' + n2((p.t + p.b) / 2) + ') rotate(-90)" text-anchor="middle">' + esc(mY.axisTitle) + '</text>';
  back += '</g>';

  // 拟合线
  const fx0 = xOf(loRaw);
  const fx1 = xOf(hiRaw);
  const fy0 = clamp(yOf(fitAt(loRaw)), p.t, p.b);
  const fy1 = clamp(yOf(fitAt(hiRaw)), p.t, p.b);
  back += '<line class="fit-line" x1="' + n2(fx0) + '" y1="' + n2(fy0) + '" x2="' + n2(fx1) + '" y2="' + n2(fy1) + '"/>';
  back += '<text class="t-anno-muted" x="' + n2(p.r - 6) + '" y="' + n2(clamp(fy1 - 8, p.t + 12, p.b - 8)) + '" text-anchor="end">OLS 拟合：排放随收入上升</text>';

  // 残差连线（标注国家到拟合线）
  chosen.forEach((o) => {
    if (!chosenMap[o.c.id]) return;
    const vx = getVal(o.c, mX.id, year);
    const vy = getVal(o.c, mY.id, year);
    if (vx <= 0 || Math.log10(vx) < X0 - 0.02) return;
    if (!continentAllowed(ch, o.c.cont)) return;
    const cx = xOf(vx);
    const cy = yOf(vy);
    const fy = clamp(yOf(fitAt(vx)), p.t, p.b);
    if (Math.abs(cy - fy) < 4) return;
    back += '<line class="resid-line" x1="' + n2(cx) + '" y1="' + n2(cy) + '" x2="' + n2(cx) + '" y2="' + n2(fy) + '"/>';
  });

  // 环 + 标注
  let front = '';
  chosen.forEach((o) => {
    const m = marks[o.c.id];
    if (!m || m.opacity < 0.2) return;
    const ringCls = ['teal', 'gold', 'red'].indexOf(o.meta.color) >= 0 ? 'st-' + o.meta.color : 'st-ink';
    front += '<circle class="aria-ring ' + ringCls + '" cx="' + n2(m.cx) + '" cy="' + n2(m.cy) + '" r="' + n2(m.r + 5) + '" opacity="0.75"/>';
  });
  const built = buildCalloutsHTML(calloutItems, { x: 8, y: p.t, w: W - 16, h: p.b - p.t });
  front += built.html;

  return {
    kind: 'outliers', chartKind: 'outliers',
    yearLabel: String(year), yearTitle: '聚焦年份',
    deck: 'X ' + mX.short + '（对数，拉近） · Y ' + mY.short + ' · 虚线为 OLS 拟合 · 残差越大越反常',
    chip: ch.hint || '异常值聚焦',
    marks, trails: '', back, front,
    clip: { x: p.l - 2, y: p.t - 2, w: p.r - p.l + 4, h: p.b - p.t + 4 },
    legendMode: 'static', legendNote: '虚线 = 拟合线 · 空心环 = 离群点',
    plot: p,
    callouts: built.rects,
    fit: { a: fit.a, b: fit.b, slope: fit.b }
  };
}

/* ============================================================
   章节状态 6 · 自由探索
   ============================================================ */
function defaultExploreFor(ch) {
  const yMin = DATA.years[0];
  const yMax = DATA.years[DATA.years.length - 1];
  const hasX = metricById('gdp');
  const hasY = metricById('life');
  const fallback = DATA.metrics[0] ? DATA.metrics[0].id : 'gdp';
  return {
    chapterId: ch.id,
    year: clamp(Math.round(ch.focusYear), yMin, yMax),
    x: hasX ? 'gdp' : fallback,
    y: hasY ? 'life' : (DATA.metrics[1] ? DATA.metrics[1].id : fallback),
    continents: new Set((ch.continents || []).filter((id) => DATA.continents.some((c) => c.id === id))),
    playing: false,
    lastTick: 0
  };
}
function syncExploreWithChapter(ch, force) {
  const yMin = DATA.years[0];
  const yMax = DATA.years[DATA.years.length - 1];
  if (!state.explore || state.explore.chapterId !== ch.id || force) {
    state.explore = defaultExploreFor(ch);
    state.lastExploreKey = '';
  } else {
    const ex = state.explore;
    if (!metricById(ex.x)) ex.x = defaultExploreFor(ch).x;
    if (!metricById(ex.y)) ex.y = defaultExploreFor(ch).y;
    ex.year = clamp(ex.year, yMin, yMax);
  }
  return state.explore;
}
function onPanelModeChange(kind) {
  if (kind === 'explore') {
    if (typeof syncExploreControls === 'function') syncExploreControls();
  } else if (state.explore && state.explore.playing) {
    state.explore.playing = false;
    if (typeof syncExploreControls === 'function') syncExploreControls();
  }
}

function exploreState(ch) {
  const ex = syncExploreWithChapter(ch);
  const W = state.W;
  const H = state.H;
  const p = plotRect(W, H);
  const mX = metricById(ex.x) || DATA.metrics[0];
  const mY = metricById(ex.y) || DATA.metrics[0];
  const mSize = metricById('pop');
  const year = ex.year;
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
    const r = mSize ? popRadius(vp, W, H, 0.9) : 6.5;
    let op = 0.84;
    if (ex.continents.size > 0 && !ex.continents.has(c.cont)) op = 0.05;
    const isF = op > 0.2 && focusSet[c.id];
    marks[c.id] = {
      pts: circlePoints(cx, cy, r), opacity: op,
      stroke: isF ? 'var(--gold)' : '', sw: isF ? 1.7 : 0,
      cx, cy, r
    };
  });

  // 国家标签
  const labelSet = {};
  const narrow = W < 560;
  (narrow ? ['CHN', 'IND', 'USA', 'JPN', 'NGA'] : DEFAULT_BUBBLE_LABELS).forEach((id) => {
    if (DATA.byId[id]) labelSet[id] = 'default';
  });
  if (!Object.keys(labelSet).length) DATA.countries.slice(0, narrow ? 3 : 5).forEach((c) => { labelSet[c.id] = 'default'; });
  focus.forEach((id) => { labelSet[id] = 'focus'; });
  let front = '';
  Object.keys(labelSet).forEach((id) => {
    const c = DATA.byId[id];
    const m = marks[id];
    if (!c || !m || m.opacity < 0.2) return;
    let anchor = 'start';
    let lx = m.cx + m.r + 5;
    if (lx > p.r - 42) { anchor = 'end'; lx = m.cx - m.r - 5; }
    front += '<text class="t-cname' + (labelSet[id] === 'focus' ? ' is-focus' : '') + '" x="' + n2(lx) + '" y="' + n2(clamp(m.cy + 4, p.t + 10, p.b - 4)) + '" text-anchor="' + anchor + '">' + esc(c.name) + '</text>';
  });

  return {
    kind: 'explore', chartKind: 'explore',
    yearLabel: String(year), yearTitle: '探索年份',
    deck: 'X ' + mX.short + ' · Y ' + mY.short + ' · 面积 人口 · 颜色 大洲 · 交互已全部解锁',
    chip: ch.hint || '自由探索已解锁',
    marks, trails: '',
    back: scatterDecor(p, mX, mY, { strongZero: mY.id === 'co2' }),
    front,
    clip: { x: 0, y: 0, w: W, h: H },
    legendMode: 'filter', filterSet: ex.continents, legendNote: '点选图例筛选大洲',
    plot: p,
    explore: { year, x: mX.id, y: mY.id }
  };
}