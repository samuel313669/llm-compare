/* ============================================================
   20 · 故事配置 / 全局状态 / 叙事列 / 滚动与章节坐标 / 主题
   ============================================================ */

const CHART_TYPES = [
  { id: 'bubble', label: '气泡散点', tag: '气泡散点', fig: 'FIG' },
  { id: 'facets', label: '洲际分面', tag: '洲际分面', fig: 'FIG' },
  { id: 'trajectory', label: '时代轨迹', tag: '时代轨迹', fig: 'FIG' },
  { id: 'composition', label: '桑基流向', tag: '桑基流向', fig: 'FIG' },
  { id: 'outliers', label: '异常值聚焦', tag: '异常值聚焦', fig: 'FIG' },
  { id: 'explore', label: '自由探索', tag: '自由探索', fig: 'FIG' }
];
const CHART_LABELS = {};
CHART_TYPES.forEach((c) => { CHART_LABELS[c.id] = c.label; });

function makeDefaultChapters() {
  return [
    {
      id: 'ch-global', kicker: '全球全景', title: '更富有，也更长寿',
      chart: 'bubble', focusYear: 2025, continents: [],
      countries: ['CHN', 'IND', 'USA', 'JPN', 'NOR'], duration: 7,
      hint: '悬停气泡 · 查看 35 年走势',
      body: '把 2025 年的世界摊平在一张图上：横轴是人均 GDP（购买力平价，对数刻度），纵轴是预期寿命，每个气泡是一个经济体，面积大小代表人口。\n\n从左下到右上，一条并不整齐的斜线浮现出来——收入更高的地方，人们往往活得更久。但这条线周围散落着大量偏离者：有的穷而长寿，有的富却短命；气泡的大小，也在提醒我们不要忽视十几亿人的分量。'
    },
    {
      id: 'ch-facets', kicker: '洲际分层', title: '五大洲，五条不同的台阶',
      chart: 'facets', focusYear: 2025, continents: [], countries: [], duration: 7,
      hint: '同一批气泡 · 滑入五条大洲泳道',
      body: '同一个坐标系里，大洲之间的差距比国与国之间更醒目。把 40 个经济体按大洲分进五条泳道，各大洲的均值锚点随即浮现：欧洲整体高居右上，非洲仍在左下追赶，亚洲内部则从数千美元横跨到十万美元量级。\n\n分面之后还能看到，洲内的分化同样惊人——亚洲的离散程度最大，欧洲的台阶最整齐；大洋洲只有两个经济体，却都站在高收入、高寿命的一端。'
    },
    {
      id: 'ch-traj', kicker: '时代轨迹', title: '三十五年，谁在加速追赶',
      chart: 'trajectory', focusYear: 2025, continents: [],
      countries: ['CHN', 'IND', 'KOR', 'NGA', 'USA'], duration: 8,
      hint: '轨迹自动从 1990 演进到 2025 · 可重播',
      body: '1990 年的世界与 2025 年截然不同。让时间缓缓向前：自 1990 年起，中国、印度、韩国、尼日利亚与美国五条轨迹同时出发，在收入与寿命的坐标系里拖出发光的尾迹。\n\n2001 年加入 WTO 之后，中国轨迹陡然抬升；1997 年与 2008 年的两场危机，让韩国与中国先后经历短暂顿挫；而美国在 2008 年之后几乎沿着一条缓慢的斜线前行。'
    },
    {
      id: 'ch-comp', kicker: '分化与占比', title: '排放与人口的错位',
      chart: 'composition', focusYear: 2025, continents: [], countries: [], duration: 7,
      hint: '同一条路径从气泡拉长成流向条带',
      body: '把同一批经济体从气泡拉成长带：左端是碳排放份额，右端是常住人口份额，每一条带子都是一个经济体，同色带子属于同一个大洲。\n\n最刺眼的反差来自非洲——它拥有全球 12.6% 的人口，却只贡献了 3.3% 的碳排放；美洲则相反，人口占 14.9%，碳排放却高达 21.9%。当带子从左向右变宽或变窄，发展的不平衡就被画了出来。'
    },
    {
      id: 'ch-outliers', kicker: '异常值聚焦', title: '谁打破了「越富越排」的定律',
      chart: 'outliers', focusYear: 2025, continents: [],
      countries: ['SGP', 'NOR', 'FRA', 'CRI', 'CHL', 'SAU'], duration: 8,
      hint: '镜头拉近 · 引线标注离群点',
      body: '用对数人均 GDP 去预测人均碳排放，大多数经济体落在这条虚线附近。但总有人偏离：新加坡、挪威与法国以高收入挤进低排放区间；哥斯达黎加和智利靠清洁电力，在中等收入水平上活得更久、排得更少。\n\n镜头拉近，这些偏离者的名字被逐一标出；虚线下方是「低排放样板」，线上方则站着沙特阿拉伯这样的高排放对照。'
    },
    {
      id: 'ch-explore', kicker: '自由探索', title: '现在，轮到你提问',
      chart: 'explore', focusYear: 2025, continents: [], countries: [], duration: 8,
      hint: '解锁年份滑块 · 轴切换 · 大洲筛选',
      body: '叙事到此结束，探索才刚刚开始。拖动年份滑块让世界回溯，切换 X 轴与 Y 轴的指标，点选大洲胶囊过滤，再把鼠标悬停在任意一个气泡上——查看它 35 年来的完整轨迹。\n\n所有数据与图形都在你的浏览器里：打开右上角「编导」可以修改每一章文案、图表形态与筛选条件，也可以粘贴自己的 CSV 替换全部数据。'
    }
  ];
}

/* ---------- 全局状态 ---------- */
const state = {
  mode: 'reader',
  theme: 'paper',
  pal: null,
  chapters: [],
  activeIndex: 0,
  P: 0,
  ioActive: 0,
  scrollY: 0,
  stops: [],
  scrollyTop: 0,
  scrollyH: 0,
  vh: 0,
  vw: 0,
  W: 0,
  H: 0,
  dirty: true,
  markPool: [],
  stageReady: false,
  lastHeaderKey: '',
  lastLegendKey: '',
  lastPanelKey: '',
  hoverId: null,
  pinnedId: null,
  pointer: null,
  tl: {},            // 按章节 id：{ progress, started, startTime, manual }
  explore: null,     // 自由探索运行时状态
  exploreTween: null,
  present: { playing: false, index: 0, phase: 'idle', t0: 0, fromY: 0, toY: 0, moveStart: 0, moveDur: 1400, dwell: 7000, dwellInitial: 7000 },
  editor: { open: false, selectedId: null },
  cacheVersion: 0,
  rebuildTimer: 0
};

/* ---------- 文本富化（**粗体** / *强调* / 段落） ---------- */
function richText(text) {
  const raw = String(text == null ? '' : text);
  const paras = raw.split(/\n\s*\n|\n/).map((p) => p.trim()).filter(Boolean);
  return paras.map((p) => {
    let s = esc(p);
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*(?!\s)(.+?)(?<!\s)\*/g, '$1<em>$2</em>');
    return '<p>' + s + '</p>';
  }).join('');
}

function pad2(n) { return (n < 10 ? '0' : '') + n; }
function chapterNum(i) { return pad2(i + 1); }

/* ============================================================
   叙事列 / 封面色卡 / 顶部章节指示
   ============================================================ */
function buildNarrative() {
  const nar = $('#narrative');
  const html = state.chapters.map((ch, i) => {
    const chartLabel = CHART_LABELS[ch.chart] || ch.chart;
    return '' +
      '<article class="step" data-index="' + i + '" data-id="' + esc(ch.id) + '">' +
        '<div class="card">' +
          '<div class="card-top"><span class="card-num">' + chapterNum(i) + '</span>' +
            '<span class="card-kicker">第 ' + (i + 1) + ' 章 · ' + esc(ch.kicker || '') + '</span></div>' +
          '<h3 class="card-title">' + esc(ch.title || '未命名章节') + '</h3>' +
          '<div class="card-body">' + richText(ch.body) + '</div>' +
          '<div class="card-foot"><span class="card-tag">FIG. ' + chapterNum(i) + ' · ' + esc(chartLabel) + '</span>' +
            '<span class="card-hint">' + esc(ch.hint || '') + '</span></div>' +
        '</div>' +
      '</article>';
  }).join('');
  nar.innerHTML = html;
  state.steps = $$('#narrative .step');
  state.activeIndex = clamp(state.activeIndex, 0, Math.max(0, state.chapters.length - 1));
  observeSteps();
  buildRuler();
  updateTopbarChapter(state.activeIndex);
  if (typeof updatePresentDots === 'function') updatePresentDots();
}

function updateCardStates(activeIdx) {
  if (!state.steps) return;
  state.steps.forEach((step, i) => {
    step.classList.toggle('is-active', i === activeIdx);
    step.classList.toggle('is-past', i < activeIdx);
  });
}

function updateTopbarChapter(idx) {
  const total = state.chapters.length;
  const ch = state.chapters[idx];
  const numEl = $('#tbChapterNum');
  const totEl = $('#tbChapterTotal');
  const ttlEl = $('#tbChapterTitle');
  if (!totEl) return;
  totEl.textContent = pad2(total);
  if (!ch) {
    numEl.textContent = '序';
    ttlEl.textContent = '导语';
    return;
  }
  numEl.textContent = chapterNum(idx);
  ttlEl.textContent = ch.title || '';
}

/* ---------- 封面数据速览 ---------- */
function median(arr) {
  if (!arr.length) return 0;
  const a = arr.slice().sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
function buildCoverStats() {
  const box = $('#coverStats');
  if (!box) return;
  const y0 = DATA.years[0];
  const y1 = DATA.years[DATA.years.length - 1];
  const rows = [];
  const col = (mid, y) => DATA.countries.map((c) => getVal(c, mid, y));
  const has = (id) => !!metricById(id);

  if (has('gdp')) {
    const gdp0 = median(col('gdp', y0));
    const gdp1 = median(col('gdp', y1));
    rows.push({
      k: '中位人均 GDP（PPP）', v: fmtGdpShort(gdp1), old: fmtGdpShort(gdp0),
      delta: gdp0 > 0 ? (gdp1 / gdp0 - 1) * 100 : 0, tone: 'up'
    });
  }
  if (has('life')) {
    const life0 = median(col('life', y0));
    const life1 = median(col('life', y1));
    rows.push({
      k: '中位预期寿命', v: life1.toFixed(1) + '<small>岁</small>', old: life0.toFixed(1) + ' 岁',
      deltaAbs: life1 - life0, tone: 'up'
    });
  }
  if (has('co2')) {
    const co20 = median(col('co2', y0));
    const co21 = median(col('co2', y1));
    rows.push({
      k: '中位人均碳排放', v: co21.toFixed(1) + '<small>吨</small>', old: co20.toFixed(1) + ' 吨',
      delta: co20 > 0 ? (co21 / co20 - 1) * 100 : 0, tone: co21 >= co20 ? 'down' : 'up'
    });
  }
  if (has('pop')) {
    const pop0 = col('pop', y0).reduce((a, b) => a + b, 0);
    const pop1 = col('pop', y1).reduce((a, b) => a + b, 0);
    rows.push({
      k: DATA.countries.length + ' 国总人口', v: (pop1 / 100).toFixed(1) + '<small>亿</small>', old: (pop0 / 100).toFixed(1) + ' 亿',
      delta: pop0 > 0 ? (pop1 / pop0 - 1) * 100 : 0, tone: 'up'
    });
  }
  if (!rows.length && DATA.metrics.length) {
    const m = DATA.metrics[0];
    const v0 = median(col(m.id, y0));
    const v1 = median(col(m.id, y1));
    rows.push({
      k: '中位' + m.label, v: esc(m.fmt(v1)), old: m.fmt(v0),
      delta: v0 > 0 ? (v1 / v0 - 1) * 100 : 0, tone: 'up'
    });
  }

  box.innerHTML = rows.map((r) => {
    const deltaTxt = r.deltaAbs != null
      ? '<b>' + (r.deltaAbs >= 0 ? '+' : '') + r.deltaAbs.toFixed(1) + ' 岁</b>'
      : '<b>' + (r.delta >= 0 ? '+' : '') + Math.round(r.delta) + '%</b>';
    const share = r.delta != null
      ? clamp(r.delta >= 0 ? 55 + Math.min(45, Math.abs(r.delta) * 0.16) : 45 - Math.min(40, Math.abs(r.delta) * 0.16), 8, 96)
      : clamp(55 + r.deltaAbs * 4, 10, 95);
    return '<div class="cc-stat" data-tone="' + r.tone + '">' +
      '<span class="k">' + r.k + '</span>' +
      '<span class="v">' + r.v + '</span>' +
      '<span class="delta">' + r.old + ' → ' + deltaTxt + '<span class="cc-bar"><i style="width:' + share.toFixed(1) + '%"></i></span></span>' +
      '</div>';
  }).join('');
  const obs = $('#coverObs');
  if (obs) obs.textContent = fmtInt(DATA.obsCount);
}
function fmtGdpShort(v) {
  if (v >= 10000) return '$' + (v / 1000).toFixed(1) + '<small>k</small>';
  return '$' + fmtInt(v);
}

/* ============================================================
   阅读标尺
   ============================================================ */
function buildRuler() {
  const ruler = $('#ruler');
  if (!ruler) return;
  let html = '<span class="rl-line"></span><i class="rl-fill"></i><span class="rl-thumb"></span>';
  state.chapters.forEach((ch, i) => {
    html += '<span class="rl-tick" data-i="' + i + '"></span>' +
      '<span class="rl-num" data-i="' + i + '">' + chapterNum(i) + '</span>';
  });
  ruler.innerHTML = html;
  positionRulerTicks();
}
function positionRulerTicks() {
  const ruler = $('#ruler');
  if (!ruler || !state.steps || !state.steps.length) return;
  state.steps.forEach((step, i) => {
    const r = step.getBoundingClientRect();
    const center = r.top + window.scrollY + r.height / 2 - state.scrollyTop;
    const tick = ruler.querySelector('.rl-tick[data-i="' + i + '"]');
    const num = ruler.querySelector('.rl-num[data-i="' + i + '"]');
    if (tick) tick.style.top = center + 'px';
    if (num) num.style.top = center + 'px';
  });
}
function updateRulerVisual(activeIdx) {
  const ruler = $('#ruler');
  if (!ruler || !state.scrollyH) return;
  const lineTop = state.vh * 0.04;
  const lineBottom = state.vh * 0.10;
  const usable = Math.max(1, state.scrollyH - lineTop - lineBottom);
  const rel = clamp(state.scrollY + state.vh / 2 - state.scrollyTop - lineTop, 0, usable);
  const fill = ruler.querySelector('.rl-fill');
  const thumb = ruler.querySelector('.rl-thumb');
  if (fill) {
    fill.style.top = lineTop + 'px';
    fill.style.height = rel + 'px';
  }
  if (thumb) thumb.style.top = (lineTop + rel) + 'px';
  ruler.querySelectorAll('.rl-tick, .rl-num').forEach((el) => {
    el.classList.toggle('is-active', Number(el.getAttribute('data-i')) === activeIdx);
  });
}

/* ============================================================
   滚动几何：每章停留点 stops / 连续章节坐标 P
   ============================================================ */
function computeStops() {
  if (!state.steps || !state.steps.length) return;
  const scrolly = $('#scrolly');
  if (!scrolly) return;
  state.vh = window.innerHeight;
  state.vw = window.innerWidth;
  state.scrollyTop = scrolly.getBoundingClientRect().top + window.scrollY;
  state.scrollyH = scrolly.offsetHeight;
  const stacked = window.matchMedia('(max-width: 1060px)').matches;
  const anchorRatio = stacked ? 0.81 : 0.5;
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - state.vh);
  const stops = state.steps.map((step) => {
    const r = step.getBoundingClientRect();
    const top = r.top + window.scrollY;
    const center = top + r.height / 2;
    return Math.round(clamp(center - state.vh * anchorRatio, 0, maxScroll));
  });
  for (let i = 1; i < stops.length; i++) {
    if (stops[i] < stops[i - 1] + 8) stops[i] = Math.min(maxScroll, stops[i - 1] + 8);
  }
  state.stops = stops;
  /* 窄屏下舞台高度会随形态切换（探索章 60vh）而改变，步骤整体位移；
     若刚通过标尺/章节点击/演讲跳转到达某章，重算后把滚动位置重新对齐到目标停留点。 */
  const nt = state._navTarget;
  if (nt && performance.now() - nt.t < 1400 && nt.idx >= 0 && nt.idx < stops.length) {
    const targetY = stops[nt.idx];
    const diff = Math.abs(window.scrollY - targetY);
    if (diff > 1 && diff < state.vh * 0.5) {
      window.scrollTo(0, targetY);
      state.scrollY = targetY;
    }
    if (performance.now() - nt.t > 1200) state._navTarget = null;
  }
  positionRulerTicks();
  state.dirty = true;
  // 布局变化后让当前章节重新对齐（避免编辑文案/开关抽屉后 P 漂移）
  if (state._lastP != null && state.mode === 'reader' && state._keepP !== false) {
    // 保持当前滚动位置不动，仅重算 P
  }
}

function computeStoryPosition(scrollY) {
  const stops = state.stops;
  const n = stops.length;
  if (!n) return 0;
  if (n === 1) return 0;
  const y = scrollY;
  if (y <= stops[0]) return 0;
  if (y >= stops[n - 1]) return n - 1;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (stops[mid] <= y) lo = mid; else hi = mid;
  }
  return lo + (y - stops[lo]) / Math.max(1, stops[hi] - stops[lo]);
}

function scrollToY(y, smooth) {
  if (smooth) window.scrollTo({ top: y, behavior: 'smooth' });
  else window.scrollTo(0, y);
}
function scrollToChapter(idx, smooth) {
  idx = clamp(idx, 0, Math.max(0, state.stops.length - 1));
  const target = { idx, t: performance.now() };
  state._navTarget = target;
  scrollToY(state.stops[idx], smooth !== false);
  /* 舞台高度切换有 0.3s 过渡；过渡结束后再对齐一次，避免停在两章之间 */
  setTimeout(() => {
    if (state._navTarget !== target) return;
    computeStops();
    state.dirty = true;
  }, 520);
}

/* ---------- IntersectionObserver：与滚动比例联合驱动 ---------- */
let stepObserver = null;
function observeSteps() {
  if (stepObserver) stepObserver.disconnect();
  if (!('IntersectionObserver' in window)) return;
  stepObserver = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      const idx = Number(en.target.getAttribute('data-index'));
      if (en.isIntersecting) {
        state.ioActive = idx;
        en.target.setAttribute('data-inview', '1');
        onStepInView(idx);
      } else {
        en.target.removeAttribute('data-inview');
      }
    });
  }, { rootMargin: '-42% 0px -42% 0px', threshold: 0.01 });
  state.steps.forEach((s) => stepObserver.observe(s));
}

function onStepInView(idx) {
  const ch = state.chapters[idx];
  if (!ch) return;
  if (ch.chart === 'trajectory' && typeof ensureTimelineStarted === 'function') {
    ensureTimelineStarted(ch, performance.now());
  }
}

/* ---------- 滚动监听 ---------- */
let scrollQueued = false;
function onScroll() {
  state.scrollY = window.scrollY;
  state.dirty = true;
  if (scrollQueued) return;
  scrollQueued = true;
  requestAnimationFrame(() => {
    scrollQueued = false;
    const max = Math.max(1, document.documentElement.scrollHeight - state.vh);
    const fill = $('#topProgressFill');
    if (fill) fill.style.width = clamp((state.scrollY / max) * 100, 0, 100).toFixed(2) + '%';
  });
}

/* ============================================================
   主题
   ============================================================ */
function setTheme(theme) {
  state.theme = theme === 'night' ? 'night' : 'paper';
  document.documentElement.setAttribute('data-theme', state.theme);
  try { localStorage.setItem('scrollydata-theme', state.theme); } catch (e) { /* file:// 下可能受限 */ }
  state.pal = palette();
  const btn = $('#themeToggle');
  if (btn) {
    btn.setAttribute('aria-label', state.theme === 'paper' ? '切换到深夜刊物主题' : '切换到纸媒暖白主题');
    btn.setAttribute('aria-pressed', state.theme === 'night' ? 'true' : 'false');
  }
  invalidateChartCache();
  state.dirty = true;
  renderStage(performance.now());
}
function initTheme() {
  let t = 'paper';
  try {
    const saved = localStorage.getItem('scrollydata-theme');
    if (saved === 'night' || saved === 'paper') t = saved;
  } catch (e) { /* ignore */ }
  setTheme(t);
}

/* ---------- 图表状态缓存失效（供各阶段模块覆盖/调用） ---------- */
function invalidateChartCache() {
  state.cacheVersion = (state.cacheVersion || 0) + 1;
  state._stateCache = {};
  state._canvasKey = '';
  state._decorKeys = {};
  state._markD = {};
  state.lastLegendKey = '';
  state.lastHeaderKey = '';
  state.lastExploreKey = '';
  state._exStructKey = '';
  state.pinnedId = null;
  if (state.exploreTween) state.exploreTween = null;
}