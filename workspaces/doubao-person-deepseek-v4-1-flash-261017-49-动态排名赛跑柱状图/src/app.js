/*
 * Bar Chart Race Studio — Application
 * --------------------------------------------------------------
 * Phase 2: Full 60 FPS dual-interpolation canvas engine.
 *   • Values ease continuously between keyframes (bar length)
 *   • Rank slots are smoothly interpolated by damped springs (vertical Y)
 *   • Animated "nice" x-axis domain & sliding dashed grid lines
 *   • Vector initial badges, tabular value labels, rank gutter
 *   • Milestone subtitle bar + giant translucent year watermark
 * The DOM controls (timeline, focus panel, CSV modal) are wired in Phase 3.
 */
(function () {
  'use strict';

  var Core = window.BCRCore;
  var RAW = window.BCR_DATASETS || [];
  var FONT_MONO = '"JetBrains Mono", "SF Mono", "Cascadia Mono", "Cascadia Code", Consolas, "Liberation Mono", monospace';
  var FONT_SANS = '"Inter", "SF Pro Display", "Segoe UI Variable Display", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  var BASE_YEARS_PER_SEC = 1.4;

  function $(id) { return document.getElementById(id); }

  /* ============================================================
   * Canvas theme palettes (synced with CSS variables)
   * ============================================================ */
  var THEMES = {
    dark: {
      grid: 'rgba(255,255,255,0.075)',
      gridStrong: 'rgba(255,255,255,0.13)',
      axisText: 'rgba(188,200,222,0.66)',
      rankText: 'rgba(166,180,206,0.62)',
      barTrack: 'rgba(255,255,255,0.035)',
      valueText: '#f8fafc',
      nameText: 'rgba(238,243,252,0.92)',
      badgeText: '#ffffff',
      highlight: 'rgba(255,255,255,0.26)',
      shadow: 'rgba(0,0,0,0.4)',
      shadowSoft: 'rgba(0,0,0,0.2)',
      families: {
        system: ['#ff7456', '#ff9270', '#f25b3f'],
        enterprise: ['#6d86ff', '#95a5ff', '#5c73f2'],
        script: ['#34d399', '#2dd4bf', '#86efac'],
        frontend: ['#fbbf24', '#fb923c', '#f472b6'],
        software: ['#60a5fa', '#38bdf8', '#818cf8'],
        chip: ['#fbbf24', '#f59e0b', '#fb923c'],
        platform: ['#34d399', '#2dd4bf', '#4ade80'],
        hardware: ['#fb7185', '#f472b6', '#f43f5e']
      },
      general: ['#818cf8', '#34d399', '#fbbf24', '#fb7185', '#38bdf8', '#c084fc', '#fb923c', '#2dd4bf']
    },
    light: {
      grid: 'rgba(17,24,39,0.09)',
      gridStrong: 'rgba(17,24,39,0.17)',
      axisText: 'rgba(62,74,94,0.68)',
      rankText: 'rgba(90,100,118,0.64)',
      barTrack: 'rgba(17,24,39,0.035)',
      valueText: '#11141b',
      nameText: 'rgba(17,20,27,0.84)',
      badgeText: '#ffffff',
      highlight: 'rgba(255,255,255,0.34)',
      shadow: 'rgba(31,35,60,0.24)',
      shadowSoft: 'rgba(31,35,60,0.11)',
      families: {
        system: ['#e5533a', '#ee744b', '#d44329'],
        enterprise: ['#4a5be0', '#6b7cf2', '#3d4fcc'],
        script: ['#0d9b72', '#0f9186', '#1a9a76'],
        frontend: ['#c88600', '#cf6a20', '#c92266'],
        software: ['#2563eb', '#0284c7', '#4f46e5'],
        chip: ['#d97706', '#b45309', '#ea580c'],
        platform: ['#059669', '#0d9488', '#16a34a'],
        hardware: ['#e11d48', '#db2777', '#dc2626']
      },
      general: ['#4f5fe8', '#0d9b72', '#d98e00', '#e11d48', '#0284c7', '#9333ea', '#ea580c', '#0d9488']
    }
  };

  function hexToRgb(hex) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (!isFinite(n)) return { r: 124, g: 140, b: 255 };
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function mixHex(hex, targetHex, amount) {
    var a = hexToRgb(hex), b = hexToRgb(targetHex);
    var r = Math.round(Core.lerp(a.r, b.r, amount));
    var g = Math.round(Core.lerp(a.g, b.g, amount));
    var bl = Math.round(Core.lerp(a.b, b.b, amount));
    // Always return a #rrggbb string so downstream color math (gradients/strokes) can parse it again.
    return '#' + [r, g, bl].map(function (n) { return n.toString(16).padStart(2, '0'); }).join('');
  }

  function hexA(hex, alpha) {
    var c = hexToRgb(hex);
    return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + alpha + ')';
  }

  function colorForItem(dataset, itemIndex, themeName) {
    var theme = THEMES[themeName];
    var item = dataset.items[itemIndex];
    var family = theme.families[item.categoryId];
    var sameCatIdx = 0;
    for (var i = 0; i < itemIndex; i++) {
      if (dataset.items[i].categoryId === item.categoryId) sameCatIdx++;
    }
    if (family) return family[sameCatIdx % family.length];
    var catIndex = 0;
    for (var c = 0; c < dataset.categories.length; c++) {
      if (dataset.categories[c].id === item.categoryId) { catIndex = c; break; }
    }
    var base = theme.general[catIndex % theme.general.length];
    if (sameCatIdx === 0) return base;
    var shift = Math.min(0.42, 0.14 * sameCatIdx);
    return mixHex(base, themeName === 'dark' ? '#ffffff' : '#000000', shift);
  }

  function applyPalette(dataset, themeName) {
    if (!dataset) return;
    dataset.items.forEach(function (item, idx) {
      item.color = colorForItem(dataset, idx, themeName);
    });
    dataset.categories.forEach(function (cat) {
      var first = null;
      for (var i = 0; i < dataset.items.length; i++) {
        if (dataset.items[i].categoryId === cat.id) { first = dataset.items[i]; break; }
      }
      cat.color = first ? first.color : '#7c8cff';
    });
  }

  /* ============================================================
   * State
   * ============================================================ */
  var state = {
    datasetId: 'languages',
    dataset: null,
    datasets: {},
    customDataset: null,
    theme: 'dark',
    year: 1995,
    playing: false,
    speed: 1,
    topN: 8,
    focusId: null
  };

  var view = { w: 0, h: 0, dpr: 1 };
  var lastDisplayYear = null;
  var lastDisplayDataset = null;
  var isScrubbing = false;
  var stats = { raf: 0, draws: 0 };

  function initDatasets() {
    RAW.forEach(function (def) {
      state.datasets[def.id] = Core.materializeDataset(def);
    });
    state.dataset = state.datasets.languages;
  }

  /* ============================================================
   * DOM helpers & shell rendering
   * ============================================================ */
  var tabsEl = $('datasetTabs');
  var legendEl = $('legend');
  var titleEl = $('datasetTitle');
  var subtitleEl = $('datasetSubtitle');
  var eyebrowEl = $('stageEyebrow');
  var subtitleBar = $('subtitleBar');
  var subtitleYearEl = $('subtitleYear');
  var subtitleTextEl = $('subtitleText');
  var watermarkEl = $('watermark');
  var yearReadoutEl = $('yearReadout');
  var sliderEl = $('timelineSlider');
  var marksEl = $('scrubMarks');
  var playBtn = $('playBtn');
  var statusPulse = $('statusPulse');
  var playStatusEl = $('playStatus');
  var liveDot = $('liveDot');
  var workspaceEl = $('workspace');
  var hoverTipEl = $('hoverTip');
  var focusPillEl = $('focusPill');
  var focusPillDotEl = $('focusPillDot');
  var focusPillTextEl = $('focusPillText');
  var focusPanelEl = $('focusPanel');
  var focusBadgeEl = $('focusBadge');
  var focusNameEl = $('focusName');
  var focusCatEl = $('focusCat');
  var focusStatsEl = $('focusStats');
  var focusChartShellEl = $('focusChartShell');
  var focusChartEl = $('focusChart');
  var focusTipEl = $('focusTip');
  var scrubberEl = $('scrubber');
  var scrubBubbleEl = $('scrubBubble');
  var importModalEl = $('importModal');
  var csvInputEl = $('csvInput');
  var importErrorsEl = $('importErrors');
  var importDropZoneEl = $('importDropZone');
  var speedSegEl = $('speedSeg');
  var topNSegEl = $('topNSeg');
  var replayBtnEl = $('replayBtn');
  var importBtnEl = $('importBtn');
  var themeToggleEl = $('themeToggle');

  var focusState = { history: null, item: null, itemIndex: -1, geom: null, hoverIndex: -1, lastCursorKey: '', lastHoverKey: '' };
  var pointerState = { x: 0, y: 0, inside: false };
  var resumeAfterScrub = false;

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function renderTabs() {
    if (!tabsEl) return;
    var html = '';
    var tabs = [
      { id: 'languages', label: '编程语言', color: '#7c8cff', index: '01' },
      { id: 'marketcap', label: '科技巨头', color: '#f59e0b', index: '02' }
    ];
    if (state.customDataset) {
      tabs.push({ id: 'custom', label: '自定义数据', color: '#34d399', index: '03' });
    }
    tabs.forEach(function (t) {
      var active = state.datasetId === t.id;
      html += '<button class="dataset-tab' + (active ? ' is-active' : '') + '" type="button" data-dataset="' + t.id +
        '" style="--tab-color:' + t.color + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
        '<span class="tab-index">' + t.index + '</span><span class="tab-spark"></span><span>' + t.label + '</span></button>';
    });
    html += '<button class="dataset-tab import-tab" type="button" data-dataset="__import" title="粘贴或上传自定义 CSV">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg><span>' +
      (state.customDataset ? '重新导入 CSV' : '自定义 CSV') + '</span></button>';
    tabsEl.innerHTML = html;
  }

  function renderLegend() {
    if (!legendEl || !state.dataset) return;
    var html = '';
    state.dataset.categories.forEach(function (cat) {
      html += '<span class="legend-chip" style="--dot-color:' + cat.color + '"><span class="legend-dot"></span>' + escapeHtml(cat.label) + '</span>';
    });
    legendEl.innerHTML = html;
  }

  function defaultSubtitle(ds, year) {
    var leader = Core.getLeader(ds, year);
    if (!leader) return year + ' · 暂无数据';
    return '当前领跑：' + leader.item.name + ' · ' + Core.formatValue(leader.value, ds.format);
  }

  function buildScrubMarks() {
    if (!marksEl || !state.dataset) return;
    var ds = state.dataset;
    var count = 5;
    var html = '';
    for (var i = 0; i < count; i++) {
      var frac = i / (count - 1);
      var yr = Math.round(Core.lerp(ds.startYear, ds.endYear, frac));
      var style = i === 0 ? ' style="transform:translateX(-50%)"' : i === count - 1 ? ' style="transform:translateX(50%)"' : '';
      html += '<span class="scrub-mark"' + style + '>' + yr + '</span>';
    }
    marksEl.innerHTML = html;
  }

  function getDisplayYear() {
    var ds = state.dataset;
    if (!ds) return 0;
    if (state.year <= ds.startYear) return ds.startYear;
    if (state.year >= ds.endYear) return ds.endYear;
    return Math.round(state.year);
  }

  function syncSlider() {
    if (!state.dataset || !sliderEl) return;
    var ds = state.dataset;
    var span = ds.endYear - ds.startYear || 1;
    var frac = Core.clamp((state.year - ds.startYear) / span, 0, 1);
    if (!isScrubbing) sliderEl.value = String(Math.round(frac * 1000));
    sliderEl.style.setProperty('--progress', (frac * 100).toFixed(2) + '%');
  }

  function retriggerSubtitleAnimation() {
    if (!subtitleBar) return;
    subtitleBar.classList.remove('is-switching');
    // Force reflow so the CSS animation restarts on every year change.
    void subtitleBar.offsetWidth;
    subtitleBar.classList.add('is-switching');
  }

  function syncYearUI(displayYear, force) {
    var ds = state.dataset;
    if (!ds) return;
    var display = displayYear === undefined ? getDisplayYear() : displayYear;
    if (!force && display === lastDisplayYear && state.datasetId === lastDisplayDataset) return;
    var changed = display !== lastDisplayYear || state.datasetId !== lastDisplayDataset;
    lastDisplayYear = display;
    lastDisplayDataset = state.datasetId;
    if (watermarkEl) watermarkEl.textContent = String(display);
    if (subtitleYearEl) subtitleYearEl.textContent = String(display);
    if (yearReadoutEl) yearReadoutEl.textContent = String(display);
    var text = (ds.events && ds.events[String(display)]) || defaultSubtitle(ds, display);
    if (subtitleTextEl) {
      if (subtitleTextEl.textContent !== text) subtitleTextEl.textContent = text;
    }
    if (changed) retriggerSubtitleAnimation();
  }

  function updateHeader() {
    var ds = state.dataset;
    if (!ds) return;
    if (titleEl) titleEl.textContent = ds.title;
    if (subtitleEl) subtitleEl.textContent = ds.subtitle;
    if (eyebrowEl) eyebrowEl.textContent = 'DATA STORY · ' + ds.startYear + '—' + ds.endYear;
    buildScrubMarks();
    syncYearUI(getDisplayYear(), true);
    syncSlider();
  }

  function updateThemeAttr() {
    document.documentElement.setAttribute('data-theme', state.theme);
  }

  function updatePlayUI() {
    if (playBtn) {
      playBtn.classList.toggle('is-playing', state.playing);
      playBtn.setAttribute('aria-label', state.playing ? '暂停' : '播放');
    }
    if (statusPulse) statusPulse.classList.toggle('is-on', state.playing);
    if (liveDot) liveDot.classList.toggle('is-playing', state.playing);
    if (playStatusEl) {
      var ended = state.dataset && !state.playing && state.year >= state.dataset.endYear - 1e-6;
      playStatusEl.textContent = state.playing ? '播放中' : (ended ? '已结束' : '已暂停');
    }
  }

  /* ============================================================
   * Layout & drawing primitives
   * ============================================================ */
  function computeLayout(w, h) {
    var compact = w < 640;
    var short = h < 470;
    var padL = compact ? 12 : 26;
    var padR = compact ? 12 : 22;
    var plotTop = short ? 72 : (compact ? 114 : 102);
    var bottomReserve = short ? 62 : (compact ? 82 : 86);
    var plotBottom = Math.max(plotTop + 88, h - bottomReserve);
    var plotHeight = Math.max(60, plotBottom - plotTop);
    var barLeft = padL + (compact ? 20 : 26);
    var labelZone = compact ? 130 : Math.max(176, Math.min(300, w * 0.235));
    var maxBarWidth = Math.max(48, w - barLeft - padR - labelZone);
    return {
      w: w, h: h,
      compact: compact, short: short,
      padL: padL, padR: padR, barLeft: barLeft,
      plotTop: plotTop, plotBottom: plotBottom, plotHeight: plotHeight,
      labelZone: labelZone, maxBarWidth: maxBarWidth,
      axisFontSize: compact ? 9.5 : 10.5,
      labelGap: compact ? 7 : 10
    };
  }

  function roundRectPath(c, x, y, w, h, r) {
    var rr = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  function fitText(c, text, maxWidth) {
    text = String(text == null ? '' : text);
    if (maxWidth <= 0) return '';
    if (c.measureText(text).width <= maxWidth) return text;
    var ellipsis = '…';
    var chars = Array.from(text);
    while (chars.length > 0) {
      chars.pop();
      var candidate = chars.join('') + ellipsis;
      if (c.measureText(candidate).width <= maxWidth) return candidate;
    }
    return c.measureText(ellipsis).width <= maxWidth ? ellipsis : '';
  }

  function drawBadge(c, x, y, size, item, theme) {
    var color = item.color || '#7c8cff';
    var r = size * 0.3;
    var grad = c.createLinearGradient(x, y, x + size, y + size);
    grad.addColorStop(0, mixHex(color, '#ffffff', 0.2));
    grad.addColorStop(1, mixHex(color, '#000000', 0.14));
    // cheap offset shadow (canvas shadowBlur is very slow under software rasterization)
    roundRectPath(c, x, y + 1.5, size, size, r);
    c.fillStyle = theme.shadowSoft || 'rgba(0,0,0,0.2)';
    c.fill();
    roundRectPath(c, x, y, size, size, r);
    c.fillStyle = grad;
    c.fill();
    c.save();
    roundRectPath(c, x + 1, y + 1, Math.max(0, size - 2), Math.max(0, size - 2), Math.max(0, r - 0.5));
    c.strokeStyle = 'rgba(255,255,255,0.28)';
    c.lineWidth = 1;
    c.stroke();
    c.restore();
    c.save();
    c.fillStyle = theme.badgeText;
    var len = String(item.badge || '').length;
    var fs = len <= 1 ? size * 0.44 : len === 2 ? size * 0.36 : len === 3 ? size * 0.28 : size * 0.24;
    c.font = '700 ' + fs.toFixed(1) + 'px ' + FONT_MONO;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(item.badge || ''), x + size / 2, y + size / 2 + size * 0.03);
    c.restore();
  }

  /* ============================================================
   * The engine
   * ============================================================ */
  var canvas = $('raceCanvas');
  var ctx = canvas ? canvas.getContext('2d') : null;

  var engine = {
    layout: null,
    items: [],
    slots: null,
    domainMax: null,
    domainTarget: null,
    frame: null,
    hitboxes: [],
    dirty: true,
    hoverId: null,

    resize: function (w, h) {
      this.layout = computeLayout(w, h);
      this.dirty = true;
    },

    reset: function () {
      var ds = state.dataset;
      this.items = ds.items.map(function (it) {
        return { id: it.id, y: 0, alpha: 0, targetY: 0, targetAlpha: 0, slotTarget: 0, rank: 0, value: 0, active: false, hit: null };
      });
      this.frame = null;
      this.slots = null;
      this.domainMax = null;
      this.domainTarget = null;
      this.hoverId = null;
      this.update(0, true);
      this.draw();
    },

    /**
     * Build one frame of targets:
     *  - values: cubic-eased sample between keyframe years
     *  - ranks: sorted current values (1-based)
     *  - slots: top-N (+ focused item pinned if outside top N)
     *  - alpha: focus dimming
     *  - axis domain: nice ceiling above current leader
     */
    computeFrame: function (t) {
      var ds = state.dataset;
      var values = Core.sampleValues(ds, t);
      var ranked = Core.rankValues(values);
      var baseSlots = Math.max(1, Math.min(state.topN, Math.max(4, ds.items.length)));
      var topList = ranked.order.slice(0, baseSlots);
      var focusIdx = -1;
      if (state.focusId) {
        for (var fi = 0; fi < ds.items.length; fi++) {
          if (ds.items[fi].id === state.focusId) { focusIdx = fi; break; }
        }
      }
      var extra = (focusIdx >= 0 && values[focusIdx] > 0 && topList.indexOf(focusIdx) === -1) ? focusIdx : -1;
      var layoutList = extra >= 0 ? topList.concat([extra]) : topList.slice();
      var totalSlots = baseSlots + (extra >= 0 ? 1 : 0);
      var slotOf = new Array(ds.items.length).fill(baseSlots);
      var alphaTarget = new Array(ds.items.length).fill(0);
      for (var k = 0; k < topList.length; k++) {
        slotOf[topList[k]] = k;
        alphaTarget[topList[k]] = 1;
      }
      if (extra >= 0) {
        slotOf[extra] = baseSlots;
        alphaTarget[extra] = 1;
      }
      if (focusIdx >= 0) {
        for (var i = 0; i < ds.items.length; i++) {
          if (alphaTarget[i] > 0 && i !== focusIdx) alphaTarget[i] = 0.14;
        }
      }
      var maxValue = ranked.order.length ? values[ranked.order[0]] : 0;
      var domainTarget = Core.niceCeil(maxValue, 1.06);
      return {
        values: values,
        order: ranked.order,
        ranks: ranked.ranks,
        topList: topList,
        layoutList: layoutList,
        extra: extra,
        focusIdx: focusIdx,
        baseSlots: baseSlots,
        totalSlots: totalSlots,
        slotOf: slotOf,
        alphaTarget: alphaTarget,
        maxValue: maxValue,
        domainTarget: domainTarget
      };
    },

    /**
     * Advance springs (dtAnim in "data years" ~ 1.4 * real seconds) and
     * compute the frame for the current continuous year. `snap` jumps
     * straight to targets (used for seeking / dataset switch).
     */
    update: function (dtAnim, snap) {
      var ds = state.dataset;
      if (!ds) return null;
      var f = this.computeFrame(state.year);
      this.frame = f;
      var L = this.layout;
      if (!L) return f;
      var instant = !!snap || this.slots === null || this.domainMax === null;
      if (instant) {
        this.slots = f.totalSlots;
        this.domainMax = f.domainTarget;
        this.domainTarget = f.domainTarget;
      } else {
        var ks = 1 - Math.exp(-dtAnim * 7.5);
        this.slots += (f.totalSlots - this.slots) * ks;
        this.domainTarget = f.domainTarget;
        var kd = 1 - Math.exp(-dtAnim * 3.4);
        this.domainMax += (f.domainTarget - this.domainMax) * kd;
      }
      this.domainMax = Math.max(this.domainMax, f.maxValue * 1.02, 1e-6);
      var rowH = L.plotHeight / this.slots;
      var kpos = instant ? 1 : 1 - Math.exp(-dtAnim * 8.5);
      var kalpha = instant ? 1 : 1 - Math.exp(-dtAnim * 10);
      for (var i = 0; i < this.items.length; i++) {
        var st = this.items[i];
        var slot = f.slotOf[i];
        var ty = L.plotTop + (slot + 0.5) * rowH;
        var ta = f.alphaTarget[i];
        if (instant) {
          st.y = ty;
          st.alpha = ta;
        } else {
          st.y += (ty - st.y) * kpos;
          st.alpha += (ta - st.alpha) * kalpha;
        }
        st.targetY = ty;
        st.targetAlpha = ta;
        st.slotTarget = slot;
        st.rank = f.ranks[i];
        st.value = f.values[i];
        st.active = f.values[i] > 0;
        if (Math.abs(st.y - ty) < 0.015) st.y = ty;
        if (Math.abs(st.alpha - ta) < 0.002) st.alpha = ta;
      }
      return f;
    },

    isSettled: function (f) {
      if (!f || !this.layout) return true;
      if (Math.abs(this.slots - f.totalSlots) > 0.003) return false;
      if (Math.abs(this.domainMax - f.domainTarget) > 0.05) return false;
      for (var i = 0; i < this.items.length; i++) {
        var st = this.items[i];
        if (Math.abs(st.y - st.targetY) > 0.03) return false;
        if (Math.abs(st.alpha - st.targetAlpha) > 0.004) return false;
      }
      return true;
    },

    draw: function () {
      if (!canvas || !ctx || !state.dataset || !this.layout || !this.frame) return;
      var L = this.layout;
      var theme = THEMES[state.theme];
      var ds = state.dataset;
      var f = this.frame;
      var w = view.w, h = view.h;
      ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      /* ----- axis & sliding dashed grid ----- */
      var domainMax = this.domainMax;
      var domainTarget = this.domainTarget || domainMax;
      var step = Core.niceStep(domainTarget / 5);
      var ticks = [];
      for (var t = 0; t <= domainTarget + 1e-6; t += step) ticks.push(Math.round(t * 1e6) / 1e6);

      ctx.save();
      ctx.beginPath();
      ctx.rect(L.barLeft, L.plotTop - 12, L.maxBarWidth, L.plotHeight + 26);
      ctx.clip();
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 6]);
      ctx.strokeStyle = theme.grid;
      ticks.forEach(function (tv) {
        var gx = L.barLeft + (tv / domainMax) * L.maxBarWidth;
        ctx.beginPath();
        ctx.moveTo(gx + 0.5, L.plotTop - 8);
        ctx.lineTo(gx + 0.5, L.plotBottom + 5);
        ctx.stroke();
      });
      ctx.restore();

      // solid baseline & y-start hairline
      ctx.save();
      ctx.strokeStyle = theme.gridStrong;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(L.barLeft + 0.5, L.plotTop - 4);
      ctx.lineTo(L.barLeft + 0.5, L.plotBottom + 0.5);
      ctx.lineTo(L.barLeft + L.maxBarWidth, L.plotBottom + 0.5);
      ctx.stroke();
      ctx.restore();

      // tick labels
      ctx.save();
      ctx.font = '600 ' + L.axisFontSize.toFixed(1) + 'px ' + FONT_MONO;
      ctx.fillStyle = theme.axisText;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ticks.forEach(function (tv) {
        var gx = L.barLeft + (tv / domainMax) * L.maxBarWidth;
        if (gx > L.barLeft + L.maxBarWidth + 1 || gx < L.barLeft - 1) return;
        ctx.fillText(Core.formatAxisTick(tv, ds.format, step), gx, L.plotBottom + 11);
      });
      ctx.restore();

      /* ----- bars ----- */
      var rowH = L.plotHeight / Math.max(0.001, this.slots);
      var barH = Math.max(8, Math.min(56, rowH * 0.6));
      var valueFont = Core.clamp(rowH * 0.36, 10.5, 21);
      var nameFont = Core.clamp(rowH * 0.30, 9.8, 16);
      var badgeSize = Core.clamp(rowH * 0.48, 15, 30);
      var rankFont = Core.clamp(rowH * 0.21, 9, 13);
      var gap = L.labelGap;
      var drawList = [];
      for (var i = 0; i < this.items.length; i++) {
        var st0 = this.items[i];
        if (st0.alpha <= 0.004 || st0.value <= 0) { st0.hit = null; continue; }
        drawList.push({ idx: i, st: st0, item: ds.items[i] });
      }
      drawList.sort(function (a, b) {
        var af = state.focusId === a.item.id ? 1 : 0;
        var bf = state.focusId === b.item.id ? 1 : 0;
        if (af !== bf) return af - bf;
        return b.st.y - a.st.y;
      });

      this.hitboxes = [];
      for (var k = 0; k < drawList.length; k++) {
        var entry = drawList[k];
        var st = entry.st;
        var item = entry.item;
        var idx = entry.idx;
        var cy = st.y;
        var y = cy - barH / 2;
        var bw = Core.clamp((st.value / this.domainMax) * L.maxBarWidth, 1.5, L.maxBarWidth);
        var alpha = st.alpha;
        var isFocus = state.focusId === item.id;
        var isHover = this.hoverId === item.id;
        var x0 = L.barLeft;

        ctx.save();
        ctx.globalAlpha = alpha;

        // rank gutter
        if (st.rank > 0) {
          ctx.font = '650 ' + rankFont.toFixed(1) + 'px ' + FONT_MONO;
          ctx.fillStyle = theme.rankText;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(st.rank).padStart(2, '0'), x0 - (L.compact ? 6 : 11), cy + 1);
        }

        // soft offset shadow + bar body with gradient
        var radius = Math.min(9, barH * 0.28);
        ctx.save();
        roundRectPath(ctx, x0 + 1, y + 3.5, bw, barH, radius);
        ctx.fillStyle = theme.shadowSoft || 'rgba(0,0,0,0.2)';
        ctx.fill();
        ctx.restore();
        ctx.save();
        var grad = ctx.createLinearGradient(x0, 0, x0 + Math.max(bw, 1), 0);
        grad.addColorStop(0, mixHex(item.color, '#000000', state.theme === 'dark' ? 0.18 : 0.06));
        grad.addColorStop(0.55, item.color);
        grad.addColorStop(1, mixHex(item.color, '#ffffff', state.theme === 'dark' ? 0.14 : 0.08));
        roundRectPath(ctx, x0, y, bw, barH, radius);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();

        // inner top highlight
        ctx.save();
        roundRectPath(ctx, x0 + 1, y + 1, Math.max(0, bw - 2), Math.max(0, barH - 2), Math.min(8, barH * 0.26));
        ctx.strokeStyle = isHover && !state.focusId ? 'rgba(255,255,255,0.55)' : theme.highlight;
        ctx.lineWidth = isHover && !state.focusId ? 1.6 : 1;
        ctx.stroke();
        ctx.restore();

        if (isFocus) {
          ctx.save();
          roundRectPath(ctx, x0 - 2.5, y - 2.5, bw + 5, barH + 5, Math.min(11, barH * 0.32));
          ctx.strokeStyle = hexA(item.color, 0.3);
          ctx.lineWidth = 5;
          ctx.stroke();
          roundRectPath(ctx, x0 - 1.5, y - 1.5, bw + 3, barH + 3, Math.min(10, barH * 0.3));
          ctx.strokeStyle = mixHex(item.color, '#ffffff', 0.55);
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }

        // value number + name + vector badge
        var tx = x0 + bw + gap;
        var valueStr = Core.formatValue(st.value, ds.format);
        ctx.font = '750 ' + valueFont.toFixed(1) + 'px ' + FONT_MONO;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = theme.valueText;
        ctx.fillText(valueStr, tx, cy + 0.5);
        var vw = ctx.measureText(valueStr).width;
        var nx = tx + vw + gap * 0.72;
        ctx.font = '650 ' + nameFont.toFixed(1) + 'px ' + FONT_SANS;
        ctx.fillStyle = theme.nameText;
        var avail = w - L.padR - nx;
        var canBadge = avail > badgeSize + 10;
        var nameAvail = avail - (canBadge ? badgeSize + 7 : 0);
        var nameStr = fitText(ctx, item.name, Math.max(0, nameAvail));
        var nw = 0;
        if (nameStr) {
          ctx.fillText(nameStr, nx, cy + 0.5);
          nw = ctx.measureText(nameStr).width;
        }
        var bx = nx + (nameStr ? nw + 7 : 0);
        if (canBadge) drawBadge(ctx, bx, cy - badgeSize / 2, badgeSize, item, theme);

        var labelRight = canBadge ? bx + badgeSize : (nameStr ? nx + nw : tx + vw);
        if (alpha >= 0.3 && st.value > 0) {
          var hit = {
            id: item.id,
            idx: idx,
            x: x0 - 2,
            y: cy - Math.max(rowH * 0.44, barH * 0.72),
            w: Math.max(8, labelRight - x0 + 4),
            h: Math.max(rowH * 0.88, barH * 1.44),
            rect: { x: x0, y: y, w: bw, h: barH },
            rowH: rowH
          };
          st.hit = hit;
          this.hitboxes.push(hit);
        } else {
          st.hit = null;
        }
        ctx.restore();
      }
      // Draw topmost hit last so hit testing can iterate from end
      this.hitboxes.sort(function (a, b) { return a.y - b.y; });
    },

    getSnapshot: function () {
      var ds = state.dataset;
      if (!ds) return null;
      var f = this.frame;
      return {
        year: state.year,
        displayYear: getDisplayYear(),
        playing: state.playing,
        speed: state.speed,
        topN: state.topN,
        focusId: state.focusId,
        theme: state.theme,
        datasetId: state.datasetId,
        datasetTitle: ds.title,
        startYear: ds.startYear,
        endYear: ds.endYear,
        layout: this.layout ? Object.assign({}, this.layout) : null,
        slots: this.slots,
        domainMax: this.domainMax,
        domainTarget: this.domainTarget,
        totalSlots: f ? f.totalSlots : null,
        baseSlots: f ? f.baseSlots : null,
        topList: f ? f.topList.slice() : [],
        layoutList: f ? f.layoutList.slice() : [],
        maxValue: f ? f.maxValue : 0,
        frameValues: f ? f.values.slice() : [],
        frameRanks: f ? f.ranks.slice() : [],
        items: ds.items.map(function (item, i) {
          var st = this.items[i] || {};
          return {
            id: item.id,
            name: item.name,
            index: i,
            color: item.color,
            value: st.value || 0,
            rank: st.rank || 0,
            y: st.y || 0,
            targetY: st.targetY || 0,
            alpha: st.alpha || 0,
            targetAlpha: st.targetAlpha || 0,
            slotTarget: st.slotTarget || 0,
            active: !!st.active,
            hit: st.hit ? { x: st.hit.x, y: st.hit.y, w: st.hit.w, h: st.hit.h, rect: Object.assign({}, st.hit.rect), rowH: st.hit.rowH } : null
          };
        }, this),
        hitboxes: this.hitboxes.map(function (hb) {
          return { id: hb.id, idx: hb.idx, x: hb.x, y: hb.y, w: hb.w, h: hb.h, rect: Object.assign({}, hb.rect) };
        }),
        stats: { raf: stats.raf, draws: stats.draws },
        subtitleText: subtitleTextEl ? subtitleTextEl.textContent : '',
        subtitleYear: subtitleYearEl ? subtitleYearEl.textContent : '',
        watermark: watermarkEl ? watermarkEl.textContent : ''
      };
    }
  };

  /* ============================================================
   * Canvas sizing & resize observation
   * ============================================================ */
  function resizeCanvas() {
    if (!canvas || !ctx) return;
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var w = Math.max(1, Math.round(rect.width));
    var h = Math.max(1, Math.round(rect.height));
    if (w === view.w && h === view.h && dpr === view.dpr) return;
    view = { w: w, h: h, dpr: dpr };
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    engine.resize(w, h);
    if (state.dataset && engine.items.length) {
      engine.dirty = true;
    }
  }

  /* ============================================================
   * Actions
   * ============================================================ */
  function setPlaying(next) {
    var ds = state.dataset;
    if (!ds) return;
    if (next && state.year >= ds.endYear - 1e-6) {
      // Restart from the beginning when pressing play on the final year.
      state.year = ds.startYear;
      engine.update(0, true);
      lastDisplayYear = null;
      syncYearUI(ds.startYear, true);
    }
    state.playing = !!next;
    updatePlayUI();
  }

  function play() {
    if (!state.dataset) return;
    if (state.playing) return;
    setPlaying(true);
  }

  function pause() {
    if (!state.playing) return;
    state.playing = false;
    updatePlayUI();
  }

  function togglePlay() {
    if (state.playing) pause(); else play();
  }

  function replay() {
    var ds = state.dataset;
    if (!ds) return;
    state.year = ds.startYear;
    engine.update(0, true);
    engine.dirty = true;
    lastDisplayYear = null;
    syncYearUI(ds.startYear, true);
    syncSlider();
    state.playing = true;
    updatePlayUI();
    // Ensure first frame renders immediately
    engine.update(0, true);
    engine.draw();
    stats.draws++;
  }

  function seek(year, opts) {
    var ds = state.dataset;
    if (!ds) return;
    var y = Core.clamp(Number(year), ds.startYear, ds.endYear);
    if (!isFinite(y)) return;
    state.year = y;
    var snap = !opts || opts.snap !== false;
    engine.update(0, snap);
    engine.dirty = true;
    lastDisplayYear = null;
    syncYearUI(getDisplayYear(), false);
    syncSlider();
    engine.draw();
    stats.draws++;
    updatePlayUI();
    if (state.focusId) updateFocusLive();
    if (pointerState.inside) refreshHoverAtPointer();
  }

  function setSpeed(speed) {
    var sp = Number(speed);
    if (!isFinite(sp) || sp <= 0) return;
    state.speed = sp;
    updatePlayUI();
    updateSegUI();
  }

  function setTopN(n) {
    var val = Number(n);
    if (!isFinite(val) || val <= 0) return;
    state.topN = Math.round(val);
    engine.dirty = true;
    updateSegUI();
  }

  function setFocus(id) {
    if (id && !state.dataset.items.some(function (it) { return it.id === id; })) id = null;
    var next = id || null;
    if (next === state.focusId) return state.focusId;
    state.focusId = next;
    engine.dirty = true;
    syncFocusUI(true);
    return state.focusId;
  }

  function updateSegUI() {
    if (speedSegEl) {
      Array.prototype.forEach.call(speedSegEl.querySelectorAll('button[data-speed]'), function (btn) {
        var active = Number(btn.getAttribute('data-speed')) === Number(state.speed);
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
    if (topNSegEl) {
      Array.prototype.forEach.call(topNSegEl.querySelectorAll('button[data-topn]'), function (btn) {
        var active = Number(btn.getAttribute('data-topn')) === Number(state.topN);
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
  }

  function setTheme(next, opts) {
    state.theme = next === 'light' ? 'light' : 'dark';
    updateThemeAttr();
    Object.keys(state.datasets).forEach(function (k) { applyPalette(state.datasets[k], state.theme); });
    if (state.customDataset) applyPalette(state.customDataset, state.theme);
    renderLegend();
    if (!opts || opts.persist !== false) {
      try { window.localStorage.setItem('bcr-studio-theme', state.theme); } catch (e) {}
    }
    engine.dirty = true;
    if (state.dataset && engine.items.length) {
      engine.update(0, false);
      engine.draw();
      stats.draws++;
    }
    if (state.focusId) syncFocusUI(false);
    if (engine.hoverId) refreshHoverAtPointer();
  }

  function selectDataset(id) {
    var ds = id === 'custom' ? state.customDataset : state.datasets[id];
    if (!ds) return false;
    state.datasetId = id;
    state.dataset = ds;
    applyPalette(ds, state.theme);
    state.year = ds.startYear;
    state.playing = false;
    state.focusId = null;
    engine.hoverId = null;
    pointerState.inside = false;
    hideHoverTip();
    syncFocusUI(false);
    renderTabs();
    renderLegend();
    lastDisplayYear = null;
    lastDisplayDataset = null;
    updateHeader();
    if (engine.layout) {
      engine.reset();
    }
    updatePlayUI();
    updateSegUI();
    if (window.BCR_STUDIO) window.BCR_STUDIO.state = state;
    return true;
  }

  function showToast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(function () { el.hidden = true; }, 2200);
  }

  /* ============================================================
   * Canvas hover tooltip & click-to-focus
   * ============================================================ */
  var lastHoverTipKey = '';

  function hitTestCanvas(x, y) {
    var hbs = engine.hitboxes;
    for (var i = hbs.length - 1; i >= 0; i--) {
      var hb = hbs[i];
      if (x >= hb.x && x <= hb.x + hb.w && y >= hb.y && y <= hb.y + hb.h) return hb;
    }
    return null;
  }

  function getCategoryLabel(ds, item) {
    if (!item) return '';
    for (var i = 0; i < ds.categories.length; i++) {
      if (ds.categories[i].id === item.categoryId) return ds.categories[i].label;
    }
    return '';
  }

  function hideHoverTip() {
    lastHoverTipKey = '';
    if (hoverTipEl) hoverTipEl.hidden = true;
  }

  function refreshHoverAtPointer() {
    if (!canvas || !state.dataset || !pointerState.inside) { hideHoverTip(); if (engine) engine.hoverId = null; return; }
    var rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    var x = Core.clamp((pointerState.clientX - rect.left) * (view.w / rect.width), 0, view.w);
    var y = Core.clamp((pointerState.clientY - rect.top) * (view.h / rect.height), 0, view.h);
    var hb = hitTestCanvas(x, y);
    if (!hb) {
      if (engine.hoverId !== null) { engine.hoverId = null; engine.dirty = true; }
      hideHoverTip();
      if (canvas) canvas.style.cursor = 'default';
      return;
    }
    if (engine.hoverId !== hb.id) { engine.hoverId = hb.id; engine.dirty = true; }
    if (canvas) canvas.style.cursor = 'pointer';
    var ds = state.dataset;
    var st = engine.items[hb.idx];
    var item = ds.items[hb.idx];
    if (!st || !item) { hideHoverTip(); return; }
    var below = hb.rect.y < 116;
    var left = Core.clamp(x, 118, Math.max(118, view.w - 118));
    var anchorTop = below ? (hb.rect.y + hb.rect.h + 6) : (hb.rect.y - 4);
    var key = [hb.id, Math.round(st.value * 100), st.rank, Math.round(left), Math.round(anchorTop), state.focusId === item.id ? 1 : 0, state.theme].join('|');
    if (key === lastHoverTipKey && hoverTipEl && !hoverTipEl.hidden) return;
    lastHoverTipKey = key;
    if (hoverTipEl) {
      hoverTipEl.innerHTML =
        '<div class="ht-title"><span style="width:8px;height:8px;border-radius:50%;display:inline-block;background:' + item.color + '"></span>' + escapeHtml(item.name) + '</div>' +
        '<div class="ht-row">当前数值 <b>' + escapeHtml(Core.formatValue(st.value, ds.format)) + '</b></div>' +
        '<div class="ht-row">当前排名 <b>#' + st.rank + '</b><span style="opacity:.55">·</span>' + escapeHtml(getCategoryLabel(ds, item) || '数据系列') + '</div>' +
        '<div class="ht-hint">' + (state.focusId === item.id ? '再次点击取消聚焦' : '点击柱条聚焦追踪') + '</div>';
      hoverTipEl.classList.toggle('is-below', below);
      hoverTipEl.style.left = left + 'px';
      hoverTipEl.style.top = anchorTop + 'px';
      hoverTipEl.hidden = false;
    }
  }

  function updateHoverFromEvent(e) {
    pointerState.clientX = e.clientX;
    pointerState.clientY = e.clientY;
    pointerState.inside = true;
    refreshHoverAtPointer();
  }

  function bindCanvasEvents() {
    if (!canvas) return;
    canvas.addEventListener('pointermove', updateHoverFromEvent);
    canvas.addEventListener('pointerleave', function () {
      pointerState.inside = false;
      engine.hoverId = null;
      hideHoverTip();
      canvas.style.cursor = 'default';
      engine.dirty = true;
    });
    canvas.addEventListener('click', function (e) {
      var rect = canvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      var x = Core.clamp((e.clientX - rect.left) * (view.w / rect.width), 0, view.w);
      var y = Core.clamp((e.clientY - rect.top) * (view.h / rect.height), 0, view.h);
      var hb = hitTestCanvas(x, y);
      if (!hb) return;
      var next = state.focusId === hb.id ? null : hb.id;
      pointerState.inside = false;
      engine.hoverId = null;
      hideHoverTip();
      canvas.style.cursor = 'default';
      setFocus(next);
    });
  }

  /* ============================================================
   * Focus panel: stats cards + dual-axis history SVG chart
   * ============================================================ */
  function fmtSvg(n) { return String(Math.round(n * 10) / 10); }

  function syncFocusUI() {
    var ds = state.dataset;
    var id = state.focusId;
    if (!id || !ds) {
      if (focusPanelEl) {
        focusPanelEl.classList.remove('is-open');
        focusPanelEl.setAttribute('aria-hidden', 'true');
      }
      if (workspaceEl) workspaceEl.classList.remove('has-focus');
      if (focusPillEl) focusPillEl.hidden = true;
      hideFocusHover();
      focusState.history = null;
      focusState.item = null;
      focusState.itemIndex = -1;
      focusState.geom = null;
      focusState.lastCursorKey = '';
      return;
    }
    var idx = -1;
    for (var i = 0; i < ds.items.length; i++) if (ds.items[i].id === id) { idx = i; break; }
    if (idx < 0) return;
    var item = ds.items[idx];
    var history = Core.buildHistory(ds, idx);
    focusState.history = history;
    focusState.item = item;
    focusState.itemIndex = idx;
    focusState.lastCursorKey = '';
    focusState.hoverIndex = -1;

    if (workspaceEl) workspaceEl.classList.add('has-focus');
    if (focusPanelEl) {
      focusPanelEl.classList.add('is-open');
      focusPanelEl.setAttribute('aria-hidden', 'false');
      var inner = focusPanelEl.querySelector('.focus-inner');
      if (inner) inner.style.setProperty('--focus-color', item.color);
    }
    if (focusPillEl) {
      focusPillEl.hidden = false;
      focusPillEl.style.setProperty('--focus-color', item.color);
    }
    if (focusPillDotEl) focusPillDotEl.style.background = item.color;
    if (focusPillTextEl) focusPillTextEl.textContent = '聚焦追踪：' + item.name;
    if (focusBadgeEl) {
      focusBadgeEl.textContent = item.badge || Core.autoBadge(item.name);
      focusBadgeEl.style.setProperty('--badge-color', item.color);
    }
    if (focusNameEl) focusNameEl.textContent = item.name;
    if (focusCatEl) focusCatEl.textContent = getCategoryLabel(ds, item) || '数据系列';

    renderFocusStats();
    hideFocusHover();
    renderFocusChart();
    updateFocusLive();
  }

  function renderFocusStats() {
    if (!focusStatsEl || !focusState.item || !focusState.history) return;
    var ds = state.dataset;
    var hist = focusState.history;
    var peak = null, best = null, activeCount = 0;
    hist.forEach(function (p) {
      if (!p.active) return;
      activeCount++;
      if (!peak || p.value > peak.value) peak = p;
      if (!best || p.rank < best.rank || (p.rank === best.rank && p.year < best.year)) best = p;
    });
    if (!peak) peak = { value: 0, year: ds.startYear };
    if (!best) best = { rank: 0, year: ds.startYear };
    focusState.peak = peak;
    focusState.best = best;
    focusState.activeCount = activeCount;
    focusStatsEl.innerHTML =
      '<div class="stat-card"><span class="stat-label">当前数值</span><span class="stat-value" id="statCurrentValue">—</span><span class="stat-sub" id="statCurrentRank">—</span></div>' +
      '<div class="stat-card"><span class="stat-label">历史峰值</span><span class="stat-value">' + escapeHtml(Core.formatValue(peak.value, ds.format)) + '</span><span class="stat-sub">' + peak.year + ' 年</span></div>' +
      '<div class="stat-card"><span class="stat-label">最佳排名</span><span class="stat-value">#' + best.rank + '</span><span class="stat-sub">' + best.year + ' 年</span></div>' +
      '<div class="stat-card"><span class="stat-label">活跃年份</span><span class="stat-value">' + activeCount + ' / ' + hist.length + '</span><span class="stat-sub">' + ds.startYear + '—' + ds.endYear + '</span></div>';
  }

  function renderFocusChart() {
    if (!focusChartEl) return;
    if (!state.focusId || !focusState.item || !focusState.history) {
      focusChartEl.innerHTML = '';
      return;
    }
    var ds = state.dataset;
    var hist = focusState.history;
    var item = focusState.item;
    var color = item.color;
    var theme = THEMES[state.theme];
    var shell = focusChartShellEl;
    var w = shell ? shell.clientWidth : 0;
    var h = shell ? shell.clientHeight : 0;
    if (w < 60 || h < 48) {
      focusState.geom = null;
      return;
    }
    var compact = w < 560;
    var padL = compact ? 38 : 50;
    var padR = compact ? 30 : 42;
    var padT = 16;
    var padB = 24;
    var plotW = Math.max(40, w - padL - padR);
    var plotH = Math.max(30, h - padT - padB);
    var startYear = ds.startYear;
    var endYear = ds.endYear;
    var span = Math.max(1e-9, endYear - startYear);

    var peakVal = 0;
    hist.forEach(function (p) { if (p.value > peakVal) peakVal = p.value; });
    var valTop = Core.niceCeil(Math.max(peakVal, 1e-9), 1.08);
    var valStep = Core.niceStep(valTop / 4);
    var tickCount = Math.max(1, Math.round(valTop / valStep));
    var valTicks = [];
    for (var ti = 0; ti <= tickCount; ti++) valTicks.push(Math.round(ti * valStep * 1e6) / 1e6);

    var maxRank = Math.max(1, ds.items.length);
    var rankTicks = [1];
    if (maxRank > 1) {
      var r1 = Math.round(1 + maxRank / 3);
      var r2 = Math.round(1 + 2 * maxRank / 3);
      [r1, r2, maxRank].forEach(function (r) {
        if (r >= 1 && r <= maxRank && rankTicks.indexOf(r) < 0) rankTicks.push(r);
      });
      rankTicks.sort(function (a, b) { return a - b; });
    }

    function xOfYear(y) { return padL + ((y - startYear) / span) * plotW; }
    function yOfValue(v) { return padT + plotH - (Core.clamp(v, 0, valTop) / valTop) * plotH; }
    function yOfRank(r) { return padT + ((Core.clamp(r, 1, maxRank) - 1) / Math.max(1, maxRank - 1)) * plotH; }

    focusState.geom = {
      w: w, h: h, padL: padL, padR: padR, padT: padT, padB: padB,
      plotW: plotW, plotH: plotH, startYear: startYear, endYear: endYear,
      valTop: valTop, maxRank: maxRank,
      xOfYear: xOfYear, yOfValue: yOfValue, yOfRank: yOfRank
    };

    var monoFamily = "font-family='" + FONT_MONO.replace(/'/g, '') + "'";
    var svg = '';
    svg += '<defs><linearGradient id="fc-area-grad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + color + '" stop-opacity="' + (state.theme === 'dark' ? 0.28 : 0.2) + '"/>' +
      '<stop offset="1" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>';

    // value ticks (left axis) + horizontal grid
    valTicks.forEach(function (tv) {
      var gy = yOfValue(tv);
      svg += '<line x1="' + fmtSvg(padL) + '" y1="' + fmtSvg(gy) + '" x2="' + fmtSvg(padL + plotW) + '" y2="' + fmtSvg(gy) + '" stroke="' + theme.grid + '" stroke-width="1" stroke-dasharray="3 5"/>';
      svg += '<text x="' + fmtSvg(padL - 6) + '" y="' + fmtSvg(gy + 3) + '" text-anchor="end" ' + monoFamily + ' font-size="' + (compact ? 8.5 : 9.5) + '" font-weight="600" fill="' + theme.axisText + '">' + escapeHtml(Core.formatAxisTick(tv, ds.format, valStep)) + '</text>';
    });

    // rank ticks (right axis, inverted)
    rankTicks.forEach(function (r) {
      var gy = yOfRank(r);
      svg += '<line x1="' + fmtSvg(padL) + '" y1="' + fmtSvg(gy) + '" x2="' + fmtSvg(padL + plotW) + '" y2="' + fmtSvg(gy) + '" stroke="' + theme.grid + '" stroke-width="1" stroke-dasharray="2 6" opacity="0.6"/>';
      svg += '<text x="' + fmtSvg(padL + plotW + 6) + '" y="' + fmtSvg(gy + 3) + '" text-anchor="start" ' + monoFamily + ' font-size="' + (compact ? 8.5 : 9.5) + '" font-weight="600" fill="' + theme.axisText + '">#' + r + '</text>';
    });

    // year ticks + vertical grid
    var yearTicks = [startYear];
    var midCount = compact ? 2 : 3;
    for (var yi = 1; yi < midCount; yi++) {
      var yy = Math.round(startYear + span * yi / midCount);
      if (yy > startYear && yy < endYear && yearTicks.indexOf(yy) < 0) yearTicks.push(yy);
    }
    if (endYear > startYear) yearTicks.push(endYear);
    var xLabels = '';
    yearTicks.forEach(function (yr) {
      var gx = xOfYear(yr);
      var anchor = yr === startYear ? 'start' : yr === endYear ? 'end' : 'middle';
      svg += '<line x1="' + fmtSvg(gx) + '" y1="' + fmtSvg(padT) + '" x2="' + fmtSvg(gx) + '" y2="' + fmtSvg(padT + plotH) + '" stroke="' + theme.grid + '" stroke-width="1" opacity="0.5"/>';
      xLabels += '<text x="' + fmtSvg(gx) + '" y="' + fmtSvg(padT + plotH + 15) + '" text-anchor="' + anchor + '" ' + monoFamily + ' font-size="9.5" font-weight="600" fill="' + theme.axisText + '">' + yr + '</text>';
    });

    // contiguous active segments (handles items that enter late or have gaps)
    var segs = [];
    var cur = [];
    hist.forEach(function (p) {
      if (p.active && p.rank > 0) cur.push(p);
      else if (cur.length) { segs.push(cur); cur = []; }
    });
    if (cur.length) segs.push(cur);

    var areaSvg = '', lineSvg = '', dotsSvg = '', rankSvg = '';
    segs.forEach(function (seg) {
      var ptsArr = seg.map(function (p) { return fmtSvg(xOfYear(p.year)) + ',' + fmtSvg(yOfValue(p.value)); });
      lineSvg += '<polyline class="fc-value-line" points="' + ptsArr.join(' ') + '" fill="none" stroke="' + color + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>';
      var areaPts = ptsArr.join(' L ');
      areaSvg += '<path class="fc-area" d="M ' + fmtSvg(xOfYear(seg[0].year)) + ',' + fmtSvg(padT + plotH) + ' L ' + areaPts + ' L ' + fmtSvg(xOfYear(seg[seg.length - 1].year)) + ',' + fmtSvg(padT + plotH) + ' Z" fill="url(#fc-area-grad)"/>';
      seg.forEach(function (p) {
        dotsSvg += '<circle class="fc-value-point" data-year="' + p.year + '" cx="' + fmtSvg(xOfYear(p.year)) + '" cy="' + fmtSvg(yOfValue(p.value)) + '" r="' + (hist.length > 20 ? 1.9 : 2.6) + '" fill="' + color + '" fill-opacity="0.86"/>';
      });
      var rankPts = seg.map(function (p) { return fmtSvg(xOfYear(p.year)) + ',' + fmtSvg(yOfRank(p.rank)); });
      rankSvg += '<polyline class="fc-rank-line" points="' + rankPts.join(' ') + '" fill="none" stroke="' + (state.theme === 'dark' ? 'rgba(214,222,238,0.74)' : 'rgba(71,85,105,0.72)') + '" stroke-width="1.8" stroke-dasharray="4 4" stroke-linecap="round" stroke-linejoin="round"/>';
    });

    var hoverSvg = '<g class="fc-hover" style="display:none">' +
      '<line class="fc-hover-line" x1="0" y1="' + fmtSvg(padT) + '" x2="0" y2="' + fmtSvg(padT + plotH) + '" stroke="' + (state.theme === 'dark' ? 'rgba(255,255,255,0.3)' : 'rgba(17,24,39,0.3)') + '" stroke-width="1" stroke-dasharray="3 3"/>' +
      '<circle class="fc-hover-rank" r="3.8" fill="' + theme.axisText + '" stroke="#ffffff" stroke-width="1.3"/>' +
      '<circle class="fc-hover-value" r="4.6" fill="' + color + '" stroke="#ffffff" stroke-width="1.6"/></g>';
    var cursorSvg = '<g class="fc-cursor">' +
      '<line class="fc-cursor-line" x1="0" y1="' + fmtSvg(padT) + '" x2="0" y2="' + fmtSvg(padT + plotH) + '" stroke="' + color + '" stroke-width="1.3" stroke-opacity="0.62" stroke-dasharray="2 3"/>' +
      '<circle class="fc-cursor-rank" r="3.6" fill="' + (state.theme === 'dark' ? '#0c1322' : '#ffffff') + '" stroke="' + (state.theme === 'dark' ? 'rgba(214,222,238,0.85)' : 'rgba(71,85,105,0.85)') + '" stroke-width="1.8"/>' +
      '<circle class="fc-cursor-value" r="4.4" fill="' + color + '" stroke="' + (state.theme === 'dark' ? '#0c1322' : '#ffffff') + '" stroke-width="2"/></g>';

    svg += '<line x1="' + fmtSvg(padL) + '" y1="' + fmtSvg(padT + plotH) + '" x2="' + fmtSvg(padL + plotW) + '" y2="' + fmtSvg(padT + plotH) + '" stroke="' + theme.gridStrong + '" stroke-width="1"/>';
    svg += xLabels + areaSvg + dotsSvg + rankSvg + lineSvg + hoverSvg + cursorSvg;

    focusChartEl.innerHTML = '<svg viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + escapeHtml(item.name) + ' 历年数值与排名折线图">' + svg + '</svg>';
    focusState.lastCursorKey = '';
    updateFocusLive();
  }

  function updateFocusLive() {
    if (!state.focusId) return;
    var ds = state.dataset;
    var idx = focusState.itemIndex;
    var f = engine.frame;
    var value = f && f.values ? f.values[idx] : 0;
    var rank = f && f.ranks ? f.ranks[idx] : 0;
    var active = value > 0 && rank > 0;

    var sv = $('statCurrentValue');
    var sr = $('statCurrentRank');
    if (sv) {
      var txtV = active ? Core.formatValue(value, ds.format) : '—';
      if (sv.textContent !== txtV) sv.textContent = txtV;
    }
    if (sr) {
      var txtR = active ? ('当前第 ' + rank + ' 名') : '未激活';
      if (sr.textContent !== txtR) sr.textContent = txtR;
    }

    var geom = focusState.geom;
    if (!geom) return;
    var x = Core.clamp(geom.xOfYear(state.year), geom.padL, geom.padL + geom.plotW);
    var yv = geom.padT + geom.plotH - (Core.clamp(value, 0, geom.valTop) / geom.valTop) * geom.plotH;
    var yr = active ? geom.padT + ((Core.clamp(rank, 1, geom.maxRank) - 1) / Math.max(1, geom.maxRank - 1)) * geom.plotH : geom.padT + geom.plotH;
    var key = Math.round(x * 10) + '|' + Math.round(yv * 10) + '|' + Math.round(yr * 10) + '|' + (active ? 1 : 0);
    if (key === focusState.lastCursorKey) return;
    focusState.lastCursorKey = key;
    if (!focusChartEl) return;
    var g = focusChartEl.querySelector('.fc-cursor');
    if (!g) return;
    var line = g.querySelector('.fc-cursor-line');
    var cv = g.querySelector('.fc-cursor-value');
    var cr = g.querySelector('.fc-cursor-rank');
    if (line) { line.setAttribute('x1', fmtSvg(x)); line.setAttribute('x2', fmtSvg(x)); }
    if (cv) { cv.setAttribute('cx', fmtSvg(x)); cv.setAttribute('cy', fmtSvg(yv)); }
    if (cr) {
      cr.setAttribute('cx', fmtSvg(x));
      cr.setAttribute('cy', fmtSvg(yr));
      cr.style.display = active ? '' : 'none';
    }
  }

  function hideFocusHover() {
    focusState.hoverIndex = -1;
    focusState.lastHoverKey = '';
    if (focusTipEl) focusTipEl.hidden = true;
    if (focusChartEl) {
      var hg = focusChartEl.querySelector('.fc-hover');
      if (hg) hg.style.display = 'none';
    }
  }

  function onFocusChartPointerMove(e) {
    if (!state.focusId || !focusState.geom || !focusState.history || !focusChartEl) return;
    var rect = focusChartShellEl.getBoundingClientRect();
    var x = e.clientX - rect.left;
    var y = e.clientY - rect.top;
    var g = focusState.geom;
    if (x < g.padL - 6 || x > g.padL + g.plotW + 6 || y < g.padT - 6 || y > g.padT + g.plotH + 24) {
      hideFocusHover();
      return;
    }
    var best = -1, bestD = Infinity;
    for (var i = 0; i < focusState.history.length; i++) {
      var p = focusState.history[i];
      if (!p.active || p.rank <= 0) continue;
      var px = g.xOfYear(p.year);
      var d = Math.abs(px - x);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best < 0) { hideFocusHover(); return; }
    var pt = focusState.history[best];
    var cx = g.xOfYear(pt.year);
    var pyv = g.yOfValue(pt.value);
    var pyr = g.yOfRank(pt.rank);
    focusState.hoverIndex = best;
    var key = best + '|' + Math.round(x) + '|' + Math.round(y);
    if (key === focusState.lastHoverKey) return;
    focusState.lastHoverKey = key;
    var hg = focusChartEl.querySelector('.fc-hover');
    if (hg) {
      hg.style.display = '';
      var hl = hg.querySelector('.fc-hover-line');
      var hv = hg.querySelector('.fc-hover-value');
      var hr = hg.querySelector('.fc-hover-rank');
      if (hl) { hl.setAttribute('x1', fmtSvg(cx)); hl.setAttribute('x2', fmtSvg(cx)); }
      if (hv) { hv.setAttribute('cx', fmtSvg(cx)); hv.setAttribute('cy', fmtSvg(pyv)); }
      if (hr) { hr.setAttribute('cx', fmtSvg(cx)); hr.setAttribute('cy', fmtSvg(pyr)); }
    }
    if (focusTipEl) {
      focusTipEl.innerHTML = '<b>' + pt.year + '</b> 年 · 数值 <b>' + escapeHtml(Core.formatValue(pt.value, state.dataset.format)) + '</b> · 排名 <b>#' + pt.rank + '</b> / ' + pt.totalActive;
      var below = pyv < 74;
      var tipLeft = Core.clamp(cx, 96, Math.max(96, g.w - 96));
      focusTipEl.classList.toggle('is-below', below);
      focusTipEl.style.left = tipLeft + 'px';
      focusTipEl.style.top = (below ? pyv : pyv - 4) + 'px';
      focusTipEl.hidden = false;
    }
  }

  function bindFocusPanelEvents() {
    var pc = $('focusPillClose');
    if (pc) pc.addEventListener('click', function () { setFocus(null); });
    var fc = $('focusClose');
    if (fc) fc.addEventListener('click', function () { setFocus(null); });
    if (focusChartShellEl) {
      focusChartShellEl.addEventListener('pointermove', onFocusChartPointerMove);
      focusChartShellEl.addEventListener('pointerleave', hideFocusHover);
    }
  }

  /* ============================================================
   * CSV import modal
   * ============================================================ */
  function clearImportErrors() {
    if (importErrorsEl) {
      importErrorsEl.hidden = true;
      importErrorsEl.innerHTML = '';
    }
    if (csvInputEl) csvInputEl.removeAttribute('aria-invalid');
  }

  function showImportErrors(errors) {
    if (!importErrorsEl) return;
    var list = (errors && errors.length ? errors : ['CSV 解析失败，请检查数据格式']);
    importErrorsEl.innerHTML = '<ul>' + list.map(function (err) { return '<li>' + escapeHtml(err) + '</li>'; }).join('') + '</ul>';
    importErrorsEl.hidden = false;
    if (csvInputEl) csvInputEl.setAttribute('aria-invalid', 'true');
    var dialog = importModalEl ? importModalEl.querySelector('.import-dialog') : null;
    if (dialog) {
      dialog.style.animation = 'none';
      void dialog.offsetWidth;
      dialog.style.animation = '';
    }
  }

  function openImportModal(prefill) {
    if (!importModalEl) return;
    if (typeof prefill === 'string' && csvInputEl) csvInputEl.value = prefill;
    clearImportErrors();
    importModalEl.hidden = false;
    importModalEl.setAttribute('aria-hidden', 'false');
    setTimeout(function () {
      if (csvInputEl && importModalEl && !importModalEl.hidden) csvInputEl.focus();
    }, 50);
  }

  function closeImportModal() {
    if (!importModalEl) return;
    importModalEl.hidden = true;
    importModalEl.setAttribute('aria-hidden', 'true');
    clearImportErrors();
  }

  function submitImportText(raw) {
    var res = Core.parseCSV(raw);
    if (!res.ok) {
      showImportErrors(res.errors);
      return false;
    }
    var ds = res.dataset;
    applyPalette(ds, state.theme);
    state.customDataset = ds;
    closeImportModal();
    selectDataset('custom');
    play();
    var msg = '已导入自定义数据：' + ds.items.length + ' 个条目 · ' + ds.years.length + ' 个年份';
    if (res.warnings && res.warnings.length) msg += '（' + res.warnings.length + ' 条提示）';
    showToast(msg);
    return true;
  }

  function handleImportSubmit() {
    var raw = csvInputEl ? csvInputEl.value : '';
    if (!raw || !raw.trim()) {
      showImportErrors(['请先粘贴 CSV 数据，或选择 / 拖入一个 CSV 文件']);
      return;
    }
    submitImportText(raw);
  }

  function readImportFile(file, autoSubmit) {
    if (!file) return;
    function accept(text) {
      if (csvInputEl) csvInputEl.value = text;
      clearImportErrors();
      if (autoSubmit) submitImportText(text);
    }
    if (typeof file.text === 'function') {
      file.text().then(accept).catch(function () {
        showImportErrors(['读取文件失败，请确认文件为文本格式 CSV']);
      });
    } else if (window.FileReader) {
      var fr = new FileReader();
      fr.onload = function () { accept(String(fr.result || '')); };
      fr.onerror = function () { showImportErrors(['读取文件失败，请确认文件为文本格式 CSV']); };
      fr.readAsText(file);
    }
  }

  function bindImportModalEvents() {
    if (!importModalEl) return;
    importModalEl.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('[data-close-import]')) closeImportModal();
    });
    var ico = $('importClose');
    if (ico) ico.addEventListener('click', closeImportModal);
    var icc = $('importCancel');
    if (icc) icc.addEventListener('click', closeImportModal);
    var submit = $('importSubmit');
    if (submit) submit.addEventListener('click', handleImportSubmit);
    var sample = $('loadSampleBtn');
    if (sample) sample.addEventListener('click', function () {
      if (csvInputEl) {
        csvInputEl.value = Core.SAMPLE_CSV;
        clearImportErrors();
        csvInputEl.focus();
      }
    });
    if (csvInputEl) {
      csvInputEl.addEventListener('input', function () {
        if (importErrorsEl && !importErrorsEl.hidden) clearImportErrors();
      });
      csvInputEl.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          handleImportSubmit();
        }
      });
    }
    var fileInput = $('csvFile');
    if (fileInput) fileInput.addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (f) readImportFile(f, true);
      e.target.value = '';
    });
    if (importDropZoneEl) {
      ['dragenter', 'dragover'].forEach(function (evt) {
        importDropZoneEl.addEventListener(evt, function (e) {
          e.preventDefault();
          e.stopPropagation();
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
          importDropZoneEl.classList.add('is-dragover');
        });
      });
      ['dragleave', 'dragend'].forEach(function (evt) {
        importDropZoneEl.addEventListener(evt, function (e) {
          e.preventDefault();
          importDropZoneEl.classList.remove('is-dragover');
        });
      });
      importDropZoneEl.addEventListener('drop', function (e) {
        e.preventDefault();
        e.stopPropagation();
        importDropZoneEl.classList.remove('is-dragover');
        var dt = e.dataTransfer;
        if (!dt) return;
        var file = dt.files && dt.files[0];
        if (file) {
          readImportFile(file, true);
        } else {
          var text = '';
          try { text = dt.getData('text/plain') || dt.getData('text') || ''; } catch (err) {}
          if (text && text.trim()) {
            if (csvInputEl) csvInputEl.value = text;
            clearImportErrors();
            submitImportText(text);
          }
        }
      });
    }
    window.addEventListener('dragover', function (e) {
      if (importModalEl && !importModalEl.hidden) e.preventDefault();
    });
    window.addEventListener('drop', function (e) {
      if (importModalEl && !importModalEl.hidden) e.preventDefault();
    });
  }

  /* ============================================================
   * Timeline controller (play / pause / replay / scrub / speed / topN)
   * ============================================================ */
  function updateScrubBubble() {
    if (!scrubBubbleEl || !state.dataset) return;
    var ds = state.dataset;
    var span = ds.endYear - ds.startYear || 1;
    var frac = Core.clamp((state.year - ds.startYear) / span, 0, 1);
    scrubBubbleEl.textContent = String(getDisplayYear());
    var width = scrubberEl ? scrubberEl.clientWidth : 100;
    var leftPx = 9 + frac * Math.max(0, width - 18);
    scrubBubbleEl.style.left = leftPx + 'px';
  }

  function endScrub() {
    if (!isScrubbing) return;
    isScrubbing = false;
    if (scrubBubbleEl) scrubBubbleEl.hidden = true;
    var resume = resumeAfterScrub;
    resumeAfterScrub = false;
    engine.dirty = true;
    if (resume) play();
  }

  function bindTimelineEvents() {
    if (playBtn) playBtn.addEventListener('click', togglePlay);
    if (replayBtnEl) replayBtnEl.addEventListener('click', replay);
    if (speedSegEl) {
      speedSegEl.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-speed]');
        if (!btn) return;
        setSpeed(Number(btn.getAttribute('data-speed')));
      });
    }
    if (topNSegEl) {
      topNSegEl.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-topn]');
        if (!btn) return;
        setTopN(Number(btn.getAttribute('data-topn')));
      });
    }
    if (sliderEl) {
      sliderEl.addEventListener('pointerdown', function () {
        isScrubbing = true;
        resumeAfterScrub = state.playing;
        if (state.playing) pause();
        if (scrubBubbleEl) {
          scrubBubbleEl.hidden = false;
          updateScrubBubble();
        }
      });
      sliderEl.addEventListener('input', function () {
        if (!state.dataset) return;
        var frac = Number(sliderEl.value) / 1000;
        var year = state.dataset.startYear + frac * (state.dataset.endYear - state.dataset.startYear);
        if (state.playing) pause();
        isScrubbing = true;
        seek(year, { snap: true });
        if (scrubBubbleEl) {
          scrubBubbleEl.hidden = false;
          updateScrubBubble();
        }
      });
      sliderEl.addEventListener('change', endScrub);
      window.addEventListener('pointerup', endScrub);
      window.addEventListener('pointercancel', endScrub);
      window.addEventListener('blur', endScrub);
    }
  }

  /* ============================================================
   * Keyboard shortcuts
   * ============================================================ */
  function globalKeydown(e) {
    if (importModalEl && !importModalEl.hidden) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeImportModal();
      }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    var tag = t && t.tagName ? t.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) {
      // Native range inputs / text fields keep their own keyboard handling.
      return;
    }
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      togglePlay();
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      var ds = state.dataset;
      if (!ds) return;
      if (state.playing) pause();
      var base = getDisplayYear();
      var next = Core.clamp(base + (e.key === 'ArrowRight' ? 1 : -1), ds.startYear, ds.endYear);
      seek(next, { snap: true });
      return;
    }
    if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      replay();
      return;
    }
    if (e.key === 't' || e.key === 'T') {
      e.preventDefault();
      setTheme(state.theme === 'dark' ? 'light' : 'dark');
      return;
    }
    if (e.key === 'Escape') {
      if (state.focusId) {
        e.preventDefault();
        setFocus(null);
      }
      return;
    }
  }

  /* ============================================================
   * Shell event bindings
   * ============================================================ */
  function bindShellEvents() {
    if (tabsEl) {
      tabsEl.addEventListener('click', function (e) {
        var btn = e.target.closest('.dataset-tab');
        if (!btn) return;
        var id = btn.getAttribute('data-dataset');
        if (id === '__import') {
          openImportModal();
          return;
        }
        selectDataset(id);
      });
    }
    if (themeToggleEl) {
      themeToggleEl.addEventListener('click', function () {
        setTheme(state.theme === 'dark' ? 'light' : 'dark');
      });
    }
    if (importBtnEl) importBtnEl.addEventListener('click', function () { openImportModal(); });
    bindTimelineEvents();
    bindCanvasEvents();
    bindFocusPanelEvents();
    bindImportModalEvents();
    document.addEventListener('keydown', globalKeydown);
  }

  /* ============================================================
   * Main loop
   * ============================================================ */
  var lastTs = 0;

  function tick(ts) {
    var now = ts / 1000;
    if (!lastTs) lastTs = now;
    var dtReal = Math.min(0.05, Math.max(0.0005, now - lastTs));
    lastTs = now;
    stats.raf++;
    var ds = state.dataset;
    if (ds) {
      var needsTick = state.playing || engine.dirty || lastDisplayYear === null || !engine.isSettled(engine.frame);
      if (needsTick) {
        if (state.playing) {
          var dtPlay = dtReal * state.speed * BASE_YEARS_PER_SEC;
          var next = state.year + dtPlay;
          if (next >= ds.endYear) {
            state.year = ds.endYear;
            state.playing = false;
            updatePlayUI();
          } else {
            state.year = next;
          }
        }
        var speedFactor = 0.72 + 0.28 * state.speed;
        var dtAnim = dtReal * BASE_YEARS_PER_SEC * speedFactor;
        var f = engine.update(dtAnim, false);
        var display = getDisplayYear();
        syncSlider();
        if (state.playing || !engine.isSettled(f) || engine.dirty || display !== lastDisplayYear) {
          engine.draw();
          engine.dirty = false;
          stats.draws++;
          syncYearUI(display, false);
        }
        if (state.focusId) updateFocusLive();
        if (pointerState.inside && engine.hoverId) refreshHoverAtPointer();
      }
    }
    requestAnimationFrame(tick);
  }

  /* ============================================================
   * Boot
   * ============================================================ */
  function boot() {
    initDatasets();
    var savedTheme = 'dark';
    try {
      var t = window.localStorage.getItem('bcr-studio-theme');
      if (t === 'light' || t === 'dark') savedTheme = t;
    } catch (e) {}
    state.theme = savedTheme;
    updateThemeAttr();
    applyPalette(state.dataset, state.theme);
    bindShellEvents();
    renderTabs();
    renderLegend();
    updateSegUI();

    if (window.ResizeObserver && canvas) {
      new ResizeObserver(function () { resizeCanvas(); }).observe($('stage'));
    }
    if (window.ResizeObserver && focusChartShellEl) {
      new ResizeObserver(function () {
        if (state.focusId) renderFocusChart();
      }).observe(focusChartShellEl);
    }
    window.addEventListener('resize', function () {
      resizeCanvas();
      if (state.focusId) renderFocusChart();
    });
    resizeCanvas();
    state.year = state.dataset.startYear;
    selectDataset('languages');
    requestAnimationFrame(tick);
  }

  window.BCR_STUDIO = {
    core: Core,
    state: state,
    themes: THEMES,
    engine: engine,
    stats: stats,
    actions: {
      selectDataset: selectDataset,
      setTheme: setTheme,
      seek: seek,
      play: play,
      pause: pause,
      togglePlay: togglePlay,
      replay: replay,
      setSpeed: setSpeed,
      setTopN: setTopN,
      setFocus: setFocus,
      openImportModal: openImportModal,
      closeImportModal: closeImportModal,
      importCSV: submitImportText,
      showToast: showToast,
      getSnapshot: function () { return engine.getSnapshot(); }
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();