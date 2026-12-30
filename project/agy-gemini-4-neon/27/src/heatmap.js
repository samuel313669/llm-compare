/**
 * Transformer Self-Attention Interactive Lab — Attention Matrix Heatmap View
 * Pure zero-dependency vanilla JavaScript (ES6+, compatible with inline single-file HTML).
 *
 * Exposes window.AttnLab.HeatmapView = { mount(container, callbacks), update(state) }
 */
(function (global) {
  'use strict';

  const AttnLab = (global.AttnLab = global.AttnLab || {});

  const ALL_HEADS_META = {
    id: 'all',
    key: 'all',
    name: 'All Heads',
    title: '4-Head 均值',
    color: '#4353B8',
    darkColor: '#8192EE',
    rgb: [67, 83, 184],
    darkRgb: [129, 146, 238],
  };

  // =========================================================================
  // Color Science & WCAG Contrast Helpers
  // =========================================================================

  function srgbToLinear(channel) {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }

  function relativeLuminance(r, g, b) {
    return (
      0.2126 * srgbToLinear(r) +
      0.7152 * srgbToLinear(g) +
      0.0722 * srgbToLinear(b)
    );
  }

  function contrastRatio(lumA, lumB) {
    const lighter = Math.max(lumA, lumB);
    const darker = Math.min(lumA, lumB);
    return (lighter + 0.05) / (darker + 0.05);
  }

  const LUM_WHITE = 1.0;
  const LUM_DARK_INK = relativeLuminance(11, 17, 32); // #0B1120

  /**
   * Compute academic-quality sequential heatmap fill & WCAG-guaranteed text color.
   * Uses Math.pow(weight, 0.72) perceptual scaling so medium weights (15-30%)
   * and peak weights (50%+) exhibit clear visual separation in both themes.
   */
  function computeCellAppearance(weight, headMeta, isDark) {
    const w = Math.max(0, Math.min(1, Number(weight) || 0));
    const t = Math.pow(w, 0.72);
    // Smooth concave ease on t (monotone to 1.0, never clips early)
    const ease = 1 - Math.pow(1 - t, 1.35);
    const rgb = isDark ? headMeta.darkRgb : headMeta.rgb;

    let r = rgb[0];
    let g = rgb[1];
    let b = rgb[2];
    let alpha;
    let compR;
    let compG;
    let compB;

    if (isDark) {
      alpha = w < 0.002 ? 0.025 : 0.04 + 0.90 * ease;
      // Composite over dark card surface (#12192B)
      compR = r * alpha + 18 * (1 - alpha);
      compG = g * alpha + 25 * (1 - alpha);
      compB = b * alpha + 43 * (1 - alpha);
    } else {
      alpha = w < 0.002 ? 0.015 : 0.03 + 0.95 * ease;
      // Gently deepen peak cells so bold weights feel rich and crisp white text pops
      const deepen = t > 0.42 ? 1 - 0.20 * ((t - 0.42) / 0.58) : 1;
      r = Math.round(r * deepen);
      g = Math.round(g * deepen);
      b = Math.round(b * deepen);
      // Composite over light surface (#FFFFFF)
      compR = r * alpha + 255 * (1 - alpha);
      compG = g * alpha + 255 * (1 - alpha);
      compB = b * alpha + 255 * (1 - alpha);
    }

    const bg = 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha.toFixed(3) + ')';
    const lum = relativeLuminance(compR, compG, compB);
    const cw = contrastRatio(LUM_WHITE, lum);
    const cd = contrastRatio(lum, LUM_DARK_INK);

    let textColor;
    if (w < 0.005) {
      textColor = isDark ? 'rgba(148, 163, 184, 0.42)' : 'rgba(100, 116, 139, 0.52)';
    } else if (t > 0.48) {
      if (isDark) {
        // Switch to deep dark ink when bright dark-mode fill crosses contrast threshold
        textColor = cd >= cw ? '#0B1120' : '#FFFFFF';
      } else {
        // Prefer crisp white on saturated light-mode fills when WCAG contrast is strong
        textColor = cw >= 4.0 || cw >= cd ? '#FFFFFF' : '#0F172A';
      }
    } else {
      textColor = isDark
        ? (w < 0.05 ? '#94A3B8' : '#E2E8F0')
        : (w < 0.05 ? '#475569' : '#0F172A');
    }

    return { bg, textColor, intensity: t };
  }

  function buildColorbarGradient(headMeta, isDark) {
    const stops = [0, 0.15, 0.35, 0.6, 0.85, 1.0];
    const parts = stops.map(function (w) {
      const app = computeCellAppearance(w, headMeta, isDark);
      return app.bg + ' ' + Math.round(w * 100) + '%';
    });
    return 'linear-gradient(90deg, ' + parts.join(', ') + ')';
  }

  // =========================================================================
  // Formatting & State Helpers
  // =========================================================================

  function safeCall(fn) {
    if (typeof fn !== 'function') return;
    const args = Array.prototype.slice.call(arguments, 1);
    fn.apply(null, args);
  }

  function formatNum(val, digits) {
    const n = Number(val);
    if (!Number.isFinite(n)) return '0.00';
    const clean = Math.abs(n) < 0.00005 ? 0 : n;
    return clean.toFixed(digits === undefined ? 2 : digits);
  }

  function formatCellPercent(weight, compactNoSign) {
    const w = Math.max(0, Number(weight) || 0);
    if (w < 0.005) return '·';
    if (w < 0.01) return compactNoSign ? '<1' : '<1%';
    const rounded = Math.round(w * 100);
    return compactNoSign ? String(rounded) : rounded + '%';
  }

  function clampIndex(idx, n) {
    if (idx === null || idx === undefined || n <= 0) return null;
    const num = Number(idx);
    if (!Number.isFinite(num)) return null;
    return Math.max(0, Math.min(n - 1, Math.floor(num)));
  }

  function normalizeHead(state, numHeads) {
    let raw = state.activeHead;
    if (raw === undefined) raw = state.headIndex;
    if (raw === undefined) raw = state.selectedHead;
    if (raw === 'all' || raw === -1 || raw === null) return 'all';
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return 0;
    return Math.max(0, Math.min(numHeads - 1, Math.floor(parsed)));
  }

  function detectDarkTheme(state) {
    if (state && state.theme === 'dark') return true;
    if (state && state.theme === 'light') return false;
    if (typeof document !== 'undefined') {
      const rootEl = document.documentElement;
      if (rootEl && rootEl.getAttribute('data-theme') === 'dark') return true;
      if (rootEl && rootEl.classList && rootEl.classList.contains('dark')) return true;
      if (document.body && document.body.getAttribute('data-theme') === 'dark') return true;
    }
    return false;
  }

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  // =========================================================================
  // HeatmapView Stateful Implementation
  // =========================================================================

  let mounted = false;
  let rootContainer = null;
  let callbacks = {};

  // Static layout DOM references
  let rootEl = null;
  let inspectorEl = null;
  let inspectorPairEl = null;
  let pairQEl = null;
  let pairArrowEl = null;
  let pairKEl = null;
  let inspectorMathEl = null;

  let scrollEl = null;
  let tableWrapEl = null;
  let gridEl = null;

  let colorbarEl = null;
  let colorbarTrackEl = null;
  let colorbarHeadBadgeEl = null;
  let domLegendEl = null;
  let maskLegendEl = null;
  let maskSwatchEl = null;

  // Cached grid nodes (rebuilt ONLY when token sequence changes)
  let cachedTokenKey = null;
  let cachedN = 0;
  let cornerEl = null;
  let colHeaders = [];
  let rowHeaders = [];
  let cellMatrix = []; // N x N of { el, valEl, dotEl }

  // Cached signatures to avoid unnecessary DOM writes on hover
  let lastMatrixSig = null;
  let lastActiveQuery = null;
  let lastActiveKey = null;
  let lastPinnedQuery = null;
  let lastPinnedKey = null;
  let lastInspectorSig = null;

  function resetInternalState() {
    cachedTokenKey = null;
    cachedN = 0;
    cornerEl = null;
    colHeaders = [];
    rowHeaders = [];
    cellMatrix = [];
    lastMatrixSig = null;
    lastActiveQuery = null;
    lastActiveKey = null;
    lastPinnedQuery = null;
    lastPinnedKey = null;
    lastInspectorSig = null;
  }

  /**
   * Mount the HeatmapView skeleton into container.
   */
  function mount(container, cbs) {
    if (!container) return;

    rootContainer = container;
    callbacks = cbs || {};
    resetInternalState();
    container.textContent = '';

    rootEl = createEl('div', 'hm-root');

    // 1. Top Live Cell Inspector Bar
    inspectorEl = createEl('div', 'hm-inspector');
    inspectorEl.setAttribute('aria-live', 'polite');

    inspectorPairEl = createEl('div', 'hm-inspector-pair');
    pairQEl = createEl('span', 'hm-pair-q');
    pairArrowEl = createEl('span', 'hm-pair-arrow', ' → ');
    pairKEl = createEl('span', 'hm-pair-k');
    inspectorPairEl.appendChild(pairQEl);
    inspectorPairEl.appendChild(pairArrowEl);
    inspectorPairEl.appendChild(pairKEl);

    inspectorMathEl = createEl('div', 'hm-inspector-math');

    inspectorEl.appendChild(inspectorPairEl);
    inspectorEl.appendChild(inspectorMathEl);

    // 2. Scrollable N x N Interactive Heatmap Grid
    scrollEl = createEl('div', 'hm-scroll');
    tableWrapEl = createEl('div', 'hm-table-wrap');
    gridEl = createEl('div', 'hm-grid');
    gridEl.setAttribute('role', 'grid');
    gridEl.setAttribute('aria-label', '注意力权重热力图矩阵');

    gridEl.addEventListener('mouseleave', function () {
      safeCall(callbacks.onHoverCell, null, null);
    });

    tableWrapEl.appendChild(gridEl);
    scrollEl.appendChild(tableWrapEl);

    // 3. Bottom Color Scale Bar & Legend
    colorbarEl = createEl('div', 'hm-colorbar');

    const scaleGroup = createEl('div', 'hm-colorbar-scale');
    colorbarHeadBadgeEl = createEl('span', 'hm-colorbar-head');

    const rampWrap = createEl('div', 'hm-colorbar-ramp');
    const tick0 = createEl('span', 'hm-colorbar-tick', '0%');
    colorbarTrackEl = createEl('span', 'hm-colorbar-track');
    colorbarTrackEl.setAttribute('aria-hidden', 'true');
    const tick50 = createEl('span', 'hm-colorbar-tick hm-colorbar-mid', '50%');
    const tick100 = createEl('span', 'hm-colorbar-tick', '100%');

    const trackBarWrap = createEl('div', 'hm-colorbar-bar-wrap');
    const ticksRow = createEl('div', 'hm-colorbar-ticks');
    ticksRow.appendChild(tick0);
    ticksRow.appendChild(tick50);
    ticksRow.appendChild(tick100);
    trackBarWrap.appendChild(colorbarTrackEl);
    trackBarWrap.appendChild(ticksRow);

    rampWrap.appendChild(trackBarWrap);
    scaleGroup.appendChild(colorbarHeadBadgeEl);
    scaleGroup.appendChild(rampWrap);

    const legendGroup = createEl('div', 'hm-colorbar-legends');

    // All-Heads dominant dot legend (visible only in 'all' mode)
    domLegendEl = createEl('span', 'hm-dom-legend');
    domLegendEl.style.display = 'none';
    const domDotsWrap = createEl('span', 'hm-dom-legend-dots');
    domDotsWrap.setAttribute('aria-hidden', 'true');
    const headsList = (AttnLab.Engine && AttnLab.Engine.HEADS) || [];
    for (let h = 0; h < headsList.length; h++) {
      const miniDot = createEl('span', 'hm-dom-legend-dot');
      miniDot.setAttribute('data-head', String(h));
      domDotsWrap.appendChild(miniDot);
    }
    domLegendEl.appendChild(domDotsWrap);
    domLegendEl.appendChild(createEl('span', 'hm-dom-legend-text', '角点 = 主导头 (≥8%)'));

    // Causal Mask hatched gray swatch (visible only when causalMask is ON)
    maskLegendEl = createEl('span', 'hm-mask-legend');
    maskLegendEl.style.display = 'none';
    maskSwatchEl = createEl('span', 'hm-mask-swatch');
    maskSwatchEl.setAttribute('aria-hidden', 'true');
    maskLegendEl.appendChild(maskSwatchEl);
    maskLegendEl.appendChild(createEl('span', 'hm-mask-legend-text', '-∞ → 0% (因果掩码)'));

    legendGroup.appendChild(domLegendEl);
    legendGroup.appendChild(maskLegendEl);

    colorbarEl.appendChild(scaleGroup);
    colorbarEl.appendChild(legendGroup);

    // Assemble root
    rootEl.appendChild(inspectorEl);
    rootEl.appendChild(scrollEl);
    rootEl.appendChild(colorbarEl);
    container.appendChild(rootEl);

    mounted = true;
  }

  /**
   * Build the N x N grid DOM once per unique token sequence so hover/slider updates
   * NEVER destroy or recreate DOM nodes under the cursor.
   */
  function rebuildGrid(tokens) {
    const N = tokens.length;
    cachedN = N;
    colHeaders = new Array(N);
    rowHeaders = new Array(N);
    cellMatrix = new Array(N);

    gridEl.textContent = '';
    gridEl.style.setProperty('--n', String(N));
    gridEl.setAttribute('data-size', String(N));

    const frag = document.createDocumentFragment();

    // Top-left corner cell
    cornerEl = createEl('div', 'hm-corner', N > 13 ? 'Q \\ K %' : 'Q \\ K');
    cornerEl.setAttribute('title', '行 = Query (查询词)，列 = Key (被关注词)');
    frag.appendChild(cornerEl);

    // Top Column Headers (Keys)
    const cjkRe = /[\u4e00-\u9fff]/;
    for (let j = 0; j < N; j++) {
      const colCls = cjkRe.test(tokens[j]) ? 'hm-col-header is-cjk' : 'hm-col-header';
      const colEl = createEl('div', colCls, tokens[j]);
      colEl.setAttribute('role', 'columnheader');
      colEl.setAttribute('data-key-index', String(j));
      colEl.setAttribute('title', 'Key [' + j + ']: "' + tokens[j] + '"');

      (function (colIdx) {
        colEl.addEventListener('click', function () {
          const qi = lastActiveQuery !== null ? lastActiveQuery : 0;
          safeCall(callbacks.onPinCell, qi, colIdx);
        });
      })(j);

      colHeaders[j] = colEl;
      frag.appendChild(colEl);
    }

    // Rows: Row Header (Query) + N Matrix Cells
    for (let i = 0; i < N; i++) {
      const rowEl = createEl('div', 'hm-row-header', tokens[i]);
      rowEl.setAttribute('role', 'rowheader');
      rowEl.setAttribute('tabindex', '0');
      rowEl.setAttribute('data-query-index', String(i));
      rowEl.setAttribute('title', 'Query [' + i + ']: "' + tokens[i] + '"（悬停预览 / 点击固定）');

      (function (rowIdx) {
        rowEl.addEventListener('mouseenter', function () {
          safeCall(callbacks.onHoverQuery, rowIdx);
        });
        rowEl.addEventListener('mouseleave', function () {
          safeCall(callbacks.onHoverQuery, null);
        });
        rowEl.addEventListener('click', function () {
          safeCall(callbacks.onPinQuery, rowIdx);
        });
        rowEl.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            safeCall(callbacks.onPinQuery, rowIdx);
          }
        });
      })(i);

      rowHeaders[i] = rowEl;
      frag.appendChild(rowEl);

      const rowCells = new Array(N);
      for (let j = 0; j < N; j++) {
        const cellEl = createEl('div', 'hm-cell');
        cellEl.setAttribute('role', 'gridcell');
        cellEl.setAttribute('tabindex', '0');
        cellEl.setAttribute('data-row', String(i));
        cellEl.setAttribute('data-col', String(j));
        cellEl.setAttribute('data-weight', '0');
        cellEl.setAttribute('data-masked', 'false');

        const valEl = createEl('span', 'hm-cell-val');
        const dotEl = createEl('span', 'hm-cell-dom-dot');
        dotEl.setAttribute('aria-hidden', 'true');
        dotEl.style.display = 'none';

        cellEl.appendChild(valEl);
        cellEl.appendChild(dotEl);

        (function (rowIdx, colIdx) {
          cellEl.addEventListener('mouseenter', function () {
            safeCall(callbacks.onHoverCell, rowIdx, colIdx);
          });
          cellEl.addEventListener('click', function () {
            safeCall(callbacks.onPinCell, rowIdx, colIdx);
          });
          cellEl.addEventListener('keydown', function (ev) {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              safeCall(callbacks.onPinCell, rowIdx, colIdx);
            }
          });
        })(i, j);

        rowCells[j] = { el: cellEl, valEl: valEl, dotEl: dotEl };
        frag.appendChild(cellEl);
      }

      cellMatrix[i] = rowCells;
    }

    gridEl.appendChild(frag);
  }

  /**
   * Update all N x N cell styles, text values, masks, dominant dots, and colorbar.
   */
  function updateMatrixCells(evaluation, activeHead, isDark) {
    const tokens = evaluation.model.tokens;
    const N = tokens.length;
    const causalMask = Boolean(evaluation.causalMask);
    const isAllMode = activeHead === 'all';
    const headResults = evaluation.headResults;
    const activeHeadResult = isAllMode ? null : headResults[activeHead];
    const headMeta = isAllMode ? ALL_HEADS_META : activeHeadResult.head;
    const weightsMatrix = isAllMode ? evaluation.combinedWeights : activeHeadResult.weights;
    const domMatrix = evaluation.dominantHead;
    const compactNoSign = N > 13;

    rootEl.setAttribute('data-head', String(activeHead));
    rootEl.setAttribute('data-causal', causalMask ? 'true' : 'false');
    rootEl.setAttribute('data-theme', isDark ? 'dark' : 'light');

    for (let i = 0; i < N; i++) {
      const qTok = tokens[i];
      const rowCells = cellMatrix[i];

      for (let j = 0; j < N; j++) {
        const cell = rowCells[j];
        const cellEl = cell.el;
        const valEl = cell.valEl;
        const dotEl = cell.dotEl;
        const kTok = tokens[j];
        const isMasked = causalMask && j > i;

        if (isMasked) {
          cellEl.classList.add('is-masked');
          cellEl.style.backgroundColor = '';
          cellEl.setAttribute('data-masked', 'true');
          cellEl.setAttribute('data-weight', '0');
          cellEl.setAttribute('title', 'j > i 已遮蔽: -∞ → 0%');
          cellEl.setAttribute(
            'aria-label',
            'Query ' + i + ' ' + qTok + ' 到 Key ' + j + ' ' + kTok + '，未来词已遮蔽，权重 0%'
          );

          valEl.textContent = '-∞';
          valEl.style.color = '';
          dotEl.style.display = 'none';
          continue;
        }

        const w = weightsMatrix[i][j];
        const app = computeCellAppearance(w, headMeta, isDark);

        cellEl.classList.remove('is-masked');
        cellEl.style.backgroundColor = app.bg;
        cellEl.setAttribute('data-masked', 'false');
        cellEl.setAttribute('data-weight', w.toFixed(4));

        valEl.textContent = formatCellPercent(w, compactNoSign);
        valEl.style.color = app.textColor;

        if (isAllMode) {
          const domH = domMatrix[i][j];
          const domHeadMeta =
            domH >= 0 && domH < headResults.length ? headResults[domH].head : null;

          if (domHeadMeta && w >= 0.08) {
            dotEl.style.display = 'block';
            dotEl.style.backgroundColor = isDark ? domHeadMeta.darkColor : domHeadMeta.color;
            dotEl.setAttribute('data-head', String(domH));
          } else {
            dotEl.style.display = 'none';
          }

          const domText = domHeadMeta ? ' · 主导: ' + domHeadMeta.name + ' ' + domHeadMeta.title : '';
          cellEl.setAttribute(
            'title',
            'Q[' + i + '] "' + qTok + '" → K[' + j + '] "' + kTok + '" | 4-Head 均值 = ' +
              (w * 100).toFixed(1) + '%' + domText
          );
          cellEl.setAttribute(
            'aria-label',
            'Query ' + i + ' ' + qTok + ' 到 Key ' + j + ' ' + kTok + '，4头平均注意力 ' +
              (w * 100).toFixed(1) + '%'
          );
        } else {
          dotEl.style.display = 'none';
          const rawDot = activeHeadResult.rawDots[i][j];
          const scaled = activeHeadResult.scaledScores[i][j];
          cellEl.setAttribute(
            'title',
            'Q[' + i + '] "' + qTok + '" → K[' + j + '] "' + kTok + '" | q·k = ' +
              formatNum(rawDot, 2) + ', ÷(τ√d_k) = ' + formatNum(scaled, 2) +
              ', Softmax = ' + (w * 100).toFixed(1) + '%'
          );
          cellEl.setAttribute(
            'aria-label',
            'Query ' + i + ' ' + qTok + ' 到 Key ' + j + ' ' + kTok + '，注意力权重 ' +
              (w * 100).toFixed(1) + '%'
          );
        }
      }
    }

    // Update Bottom Color Scale Bar & Legends
    colorbarTrackEl.style.background = buildColorbarGradient(headMeta, isDark);
    colorbarHeadBadgeEl.textContent = isAllMode
      ? '4-Head 均值'
      : headMeta.name + ' · ' + headMeta.title;
    colorbarHeadBadgeEl.style.color = isDark ? headMeta.darkColor : headMeta.color;

    // All-Heads dominant dot legend
    if (isAllMode) {
      domLegendEl.style.display = '';
      const miniDots = domLegendEl.querySelectorAll('.hm-dom-legend-dot');
      for (let h = 0; h < miniDots.length && h < headResults.length; h++) {
        miniDots[h].style.backgroundColor = isDark
          ? headResults[h].head.darkColor
          : headResults[h].head.color;
      }
    } else {
      domLegendEl.style.display = 'none';
    }

    // Causal Mask hatched legend swatch
    if (causalMask) {
      maskLegendEl.style.display = '';
      maskSwatchEl.style.backgroundImage = isDark
        ? 'repeating-linear-gradient(-45deg, rgba(148,163,184,0.12) 0px, rgba(148,163,184,0.12) 3px, rgba(30,41,59,0.55) 3px, rgba(30,41,59,0.55) 6px)'
        : 'repeating-linear-gradient(-45deg, rgba(148,163,184,0.28) 0px, rgba(148,163,184,0.28) 3px, rgba(241,245,249,0.92) 3px, rgba(241,245,249,0.92) 6px)';
    } else {
      maskLegendEl.style.display = 'none';
    }
  }

  /**
   * Update crosshair classes (.is-row-hl, .is-col-hl, .is-active, .is-pinned)
   * and row/column header highlights efficiently in O(N) delta updates.
   */
  function updateHighlights(activeQ, activeK, pinnedQ, pinnedK) {
    const N = cachedN;

    // Clear previous row highlights & header
    if (lastActiveQuery !== null && lastActiveQuery < N && lastActiveQuery !== activeQ) {
      rowHeaders[lastActiveQuery].classList.remove('is-active');
      const prevRow = cellMatrix[lastActiveQuery];
      for (let j = 0; j < N; j++) {
        prevRow[j].el.classList.remove('is-row-hl');
      }
    }

    // Clear previous column highlights & header
    if (lastActiveKey !== null && lastActiveKey < N && lastActiveKey !== activeK) {
      colHeaders[lastActiveKey].classList.remove('is-active');
      for (let i = 0; i < N; i++) {
        cellMatrix[i][lastActiveKey].el.classList.remove('is-col-hl');
      }
    }

    // Clear previous active cell
    if (
      lastActiveQuery !== null &&
      lastActiveKey !== null &&
      lastActiveQuery < N &&
      lastActiveKey < N &&
      (lastActiveQuery !== activeQ || lastActiveKey !== activeK)
    ) {
      cellMatrix[lastActiveQuery][lastActiveKey].el.classList.remove('is-active');
    }

    // Clear previous pinned cell & row header
    if (lastPinnedQuery !== null && lastPinnedQuery < N && lastPinnedQuery !== pinnedQ) {
      rowHeaders[lastPinnedQuery].classList.remove('is-pinned');
    }
    if (
      lastPinnedQuery !== null &&
      lastPinnedKey !== null &&
      lastPinnedQuery < N &&
      lastPinnedKey < N &&
      (lastPinnedQuery !== pinnedQ || lastPinnedKey !== pinnedK)
    ) {
      cellMatrix[lastPinnedQuery][lastPinnedKey].el.classList.remove('is-pinned');
    }

    // Apply new active row highlights
    if (activeQ !== null && activeQ < N) {
      rowHeaders[activeQ].classList.add('is-active');
      const currRow = cellMatrix[activeQ];
      for (let j = 0; j < N; j++) {
        currRow[j].el.classList.add('is-row-hl');
      }
    }

    // Apply new active col highlights
    if (activeK !== null && activeK < N) {
      colHeaders[activeK].classList.add('is-active');
      for (let i = 0; i < N; i++) {
        cellMatrix[i][activeK].el.classList.add('is-col-hl');
      }
    }

    // Apply active cell outline
    if (activeQ !== null && activeK !== null && activeQ < N && activeK < N) {
      cellMatrix[activeQ][activeK].el.classList.add('is-active');
    }

    // Apply pinned cell & row marker
    if (pinnedQ !== null && pinnedQ < N) {
      rowHeaders[pinnedQ].classList.add('is-pinned');
      if (pinnedK !== null && pinnedK < N) {
        cellMatrix[pinnedQ][pinnedK].el.classList.add('is-pinned');
      }
    }

    lastActiveQuery = activeQ;
    lastActiveKey = activeK;
    lastPinnedQuery = pinnedQ;
    lastPinnedKey = pinnedK;
  }

  /**
   * Update the Top Live Cell Inspector Bar with exact live math (XSS-safe DOM nodes).
   */
  function updateInspector(evaluation, activeHead, qi, kj, isDark, activeStep) {
    const tokens = evaluation.model.tokens;
    const qTok = tokens[qi];
    const kTok = tokens[kj];
    const causalMask = Boolean(evaluation.causalMask);
    const isMasked = causalMask && kj > qi;
    const isAllMode = activeHead === 'all';

    const inspSig =
      cachedTokenKey +
      '|' + activeHead +
      '|' + qi +
      '|' + kj +
      '|' + evaluation.temperature +
      '|' + (causalMask ? '1' : '0') +
      '|' + (isDark ? 'd' : 'l') +
      '|' + (activeStep || '');

    if (inspSig === lastInspectorSig) return;
    lastInspectorSig = inspSig;

    // Pair display: Q[7] "it" → K[1] "animal"
    pairQEl.textContent = 'Q[' + qi + '] "' + qTok + '"';
    pairKEl.textContent = 'K[' + kj + '] "' + kTok + '"';

    // Math readout
    inspectorMathEl.textContent = '';
    inspectorMathEl.classList.toggle('is-masked', isMasked);

    if (isMasked) {
      const maskedSpan = createEl(
        'span',
        'hm-math-masked',
        '未来词已遮蔽 (j > i): score = -∞ → Softmax = 0.0%'
      );
      inspectorMathEl.appendChild(maskedSpan);
      return;
    }

    if (isAllMode) {
      const avgW = evaluation.combinedWeights[qi][kj];
      const domH = evaluation.dominantHead[qi][kj];
      const avgSpan = createEl('span', 'hm-math-avg');
      avgSpan.appendChild(document.createTextNode('4-Head 均值 = '));
      const avgVal = createEl('strong', 'hm-math-prob', (avgW * 100).toFixed(1) + '%');
      avgVal.style.color = isDark ? ALL_HEADS_META.darkColor : ALL_HEADS_META.color;
      avgSpan.appendChild(avgVal);
      inspectorMathEl.appendChild(avgSpan);
      inspectorMathEl.appendChild(document.createTextNode(' '));

      const headsWrap = createEl('span', 'hm-inspector-heads');
      const headResults = evaluation.headResults;
      for (let h = 0; h < headResults.length; h++) {
        const hr = headResults[h];
        const hw = hr.weights[qi][kj];
        const hColor = isDark ? hr.head.darkColor : hr.head.color;
        const hRgb = isDark ? hr.head.darkRgb : hr.head.rgb;

        const pill = createEl('span', 'hm-head-pill');
        if (h === domH) pill.classList.add('is-dominant');
        pill.style.setProperty('--head-color', hColor);
        pill.style.borderColor =
          'rgba(' + hRgb[0] + ', ' + hRgb[1] + ', ' + hRgb[2] + ', ' + (h === domH ? '0.75' : '0.32') + ')';
        pill.style.backgroundColor =
          'rgba(' + hRgb[0] + ', ' + hRgb[1] + ', ' + hRgb[2] + ', ' + (h === domH ? (isDark ? '0.24' : '0.14') : (isDark ? '0.10' : '0.06')) + ')';
        pill.style.color = hColor;
        pill.textContent = 'H' + (h + 1) + ': ' + Math.round(hw * 100) + '%';
        pill.setAttribute('title', hr.head.name + ' (' + hr.head.title + '): ' + (hw * 100).toFixed(1) + '%');
        if (h > 0) headsWrap.appendChild(document.createTextNode(' '));
        headsWrap.appendChild(pill);
      }

      inspectorMathEl.appendChild(headsWrap);
      return;
    }

    // Single Head live math: q·k = 13.92 → ÷(τ√d_k) = 4.92 → Softmax = 57.0%
    const res = evaluation.headResults[activeHead];
    const headColor = isDark ? res.head.darkColor : res.head.color;
    const rawDot = res.rawDots[qi][kj];
    const scaled = res.scaledScores[qi][kj];
    const weight = res.weights[qi][kj];

    const dotSeg = createEl('span', 'hm-math-seg hm-math-dot');
    dotSeg.appendChild(document.createTextNode('q·k = '));
    dotSeg.appendChild(createEl('strong', 'hm-math-num', formatNum(rawDot, 2)));

    const arrow1 = createEl('span', 'hm-math-arrow', ' → ');

    const scaleSeg = createEl('span', 'hm-math-seg hm-math-scaled');
    scaleSeg.appendChild(document.createTextNode('÷(τ√d'));
    scaleSeg.appendChild(createEl('sub', '', 'k'));
    scaleSeg.appendChild(document.createTextNode(') = '));
    scaleSeg.appendChild(createEl('strong', 'hm-math-num', formatNum(scaled, 2)));

    const arrow2 = createEl('span', 'hm-math-arrow', ' → ');

    const probSeg = createEl('span', 'hm-math-seg hm-math-softmax');
    probSeg.appendChild(document.createTextNode('Softmax = '));
    const probStrong = createEl('strong', 'hm-math-prob', (weight * 100).toFixed(1) + '%');
    probStrong.style.color = headColor;
    probSeg.appendChild(probStrong);

    if (activeStep === 3 || activeStep === 'dot' || activeStep === 'scale') {
      dotSeg.classList.add('is-step-hl');
      scaleSeg.classList.add('is-step-hl');
    } else if (activeStep === 4 || activeStep === 'softmax') {
      probSeg.classList.add('is-step-hl');
    }

    inspectorMathEl.appendChild(dotSeg);
    inspectorMathEl.appendChild(arrow1);
    inspectorMathEl.appendChild(scaleSeg);
    inspectorMathEl.appendChild(arrow2);
    inspectorMathEl.appendChild(probSeg);
  }

  /**
   * Synchronize the heatmap visualization with application state.
   */
  function update(state) {
    if (!mounted || !state || !state.evaluation || !state.evaluation.model) return;

    const evaluation = state.evaluation;
    const model = evaluation.model;
    const tokens = model.tokens;
    if (!tokens || tokens.length === 0) return;

    const N = tokens.length;
    const tokenKey = tokens.join('\u0001');
    const isDark = detectDarkTheme(state);
    const activeHead = normalizeHead(state, evaluation.headResults.length);

    // 1. Rebuild grid ONLY when token sequence changes
    let rebuilt = false;
    if (tokenKey !== cachedTokenKey) {
      cachedTokenKey = tokenKey;
      rebuildGrid(tokens);
      lastMatrixSig = null;
      lastActiveQuery = null;
      lastActiveKey = null;
      lastPinnedQuery = null;
      lastPinnedKey = null;
      lastInspectorSig = null;
      rebuilt = true;
    }

    // 2. Resolve & clamp query/key indices safely
    const pinnedQ = clampIndex(state.pinnedQueryIndex, N);
    const pinnedK = clampIndex(state.pinnedKeyIndex, N);

    let activeQ = clampIndex(state.activeQueryIndex, N);
    if (activeQ === null) activeQ = clampIndex(state.hoveredQueryIndex, N);
    if (activeQ === null) activeQ = pinnedQ;
    if (activeQ === null) activeQ = clampIndex(model.defaultQueryIndex, N);
    if (activeQ === null) activeQ = 0;

    let activeK = clampIndex(state.activeKeyIndex, N);
    if (activeK === null) activeK = clampIndex(state.hoveredKeyIndex, N);
    if (activeK === null) activeK = pinnedK;
    if (activeK === null) activeK = clampIndex(model.defaultKeyIndex, N);
    if (activeK === null) activeK = 0;

    // 3. Update N x N cell fills, text, dots & colorbar only when matrix inputs changed
    const matrixSig =
      tokenKey +
      '|' + (model.presetId || '') +
      '|' + (model.rawText || '') +
      '|' + activeHead +
      '|' + evaluation.temperature +
      '|' + (evaluation.causalMask ? '1' : '0') +
      '|' + (isDark ? 'd' : 'l');

    if (rebuilt || matrixSig !== lastMatrixSig) {
      updateMatrixCells(evaluation, activeHead, isDark);
      lastMatrixSig = matrixSig;
    }

    // 4. Update crosshair & header highlights (in-place, zero DOM churn)
    updateHighlights(activeQ, activeK, pinnedQ, pinnedK);

    // 5. Update top live cell inspector bar
    updateInspector(evaluation, activeHead, activeQ, activeK, isDark, state.activeStep);
  }

  AttnLab.HeatmapView = {
    mount: mount,
    update: update,
  };
})(typeof window !== 'undefined' ? window : globalThis);
