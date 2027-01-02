/**
 * Interactive Color Interaction Matrix Editor for Particle Life.
 * Pure vanilla JS, zero external dependencies.
 *
 * Exposes window.ParticleLifeMatrixUI = { ColorMatrixEditor, valueToColor }.
 */
(function (global) {
  'use strict';

  const DEFAULT_MAX_SPECIES = 6;
  const DRAG_THRESHOLD_PX = 4;
  const DRAG_SENSITIVITY = 0.011;
  const DRAG_X_WEIGHT = 0.4;
  const CYCLE_STOPS = [0, 0.5, 0.9, -0.5, -0.9];

  const DEFAULT_PALETTE = [
    { color: '#38e8ff', name: '青', en: 'Cyan' },
    { color: '#ff4fd8', name: '品', en: 'Magenta' },
    { color: '#4dff91', name: '翠', en: 'Lime' },
    { color: '#ffbe3b', name: '琥', en: 'Amber' },
    { color: '#a66bff', name: '紫', en: 'Violet' },
    { color: '#ff5e6c', name: '绯', en: 'Coral' },
  ];

  function normalizeValue(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return 0;
    const clamped = Math.max(-1, Math.min(1, num));
    const rounded = Math.round(clamped * 100) / 100;
    return Object.is(rounded, -0) || Math.abs(rounded) < 0.005 ? 0 : rounded;
  }

  function valueToColor(val) {
    const v = normalizeValue(val);
    if (v === 0) {
      return {
        bg: 'rgba(26, 34, 52, 0.72)',
        border: 'rgba(138, 158, 194, 0.20)',
        glow: 'none',
        text: 'rgba(182, 198, 224, 0.58)',
      };
    }

    const t = Math.min(1, Math.abs(v));
    // Perceptual curve keeps low magnitudes like +-0.2 clearly recognizable.
    const p = Math.pow(t, 0.72);
    const bgAlpha = (0.18 + 0.70 * p).toFixed(3);
    const borderAlpha = (0.34 + 0.54 * p).toFixed(3);
    const glowAlpha = (0.12 + 0.36 * t).toFixed(2);
    const glowRadius = (5 + t * 10).toFixed(1);
    const hasGlow = t > 0.12;

    if (v < 0) {
      return {
        bg: 'rgba(255, 59, 92, ' + bgAlpha + ')',
        border: 'rgba(255, 96, 126, ' + borderAlpha + ')',
        glow: hasGlow ? '0 0 ' + glowRadius + 'px rgba(255, 59, 92, ' + glowAlpha + ')' : 'none',
        text: t > 0.45 ? '#fff5f7' : 'rgba(255, 222, 229, 0.94)',
      };
    }

    return {
      bg: 'rgba(30, 230, 138, ' + bgAlpha + ')',
      border: 'rgba(66, 244, 164, ' + borderAlpha + ')',
      glow: hasGlow ? '0 0 ' + glowRadius + 'px rgba(30, 230, 138, ' + glowAlpha + ')' : 'none',
      text: t > 0.58 ? '#041f13' : 'rgba(218, 255, 238, 0.95)',
    };
  }

  function formatCellText(val) {
    const v = normalizeValue(val);
    if (Math.abs(v) < 0.05) return '0';
    const absStr = Math.abs(v).toFixed(1);
    const sign = v > 0 ? '+' : '-';
    if (absStr === '1.0') {
      return sign + '1';
    }
    return sign + absStr.slice(1);
  }

  function formatSigned(val) {
    const v = normalizeValue(val);
    if (v === 0) return '0.00';
    return (v > 0 ? '+' : '') + v.toFixed(2);
  }

  function getValueTag(val) {
    const v = normalizeValue(val);
    if (v > 0) return { label: '吸引', cls: 'is-attract', color: '#5ef5b2' };
    if (v < 0) return { label: '排斥', cls: 'is-repel', color: '#ff7a92' };
    return { label: '中性', cls: 'is-neutral', color: 'rgba(182, 198, 224, 0.78)' };
  }

  function nextCycleValue(val) {
    const v = normalizeValue(val);
    for (let i = 0; i < CYCLE_STOPS.length; i++) {
      if (Math.abs(v - CYCLE_STOPS[i]) <= 0.04) {
        return CYCLE_STOPS[(i + 1) % CYCLE_STOPS.length];
      }
    }
    if (v > 0 && v < 0.5) return 0.5;
    if (v >= 0.5 && v < 0.9) return 0.9;
    if (v >= 0.9) return -0.5;
    if (v < 0 && v > -0.5) return -0.5;
    if (v <= -0.5 && v > -0.9) return -0.9;
    return 0;
  }

  function normalizePalette(palette) {
    const source = Array.isArray(palette) && palette.length > 0 ? palette : DEFAULT_PALETTE;
    const count = Math.max(DEFAULT_MAX_SPECIES, source.length);
    const out = [];
    for (let i = 0; i < count; i++) {
      const fallback = DEFAULT_PALETTE[i % DEFAULT_PALETTE.length];
      const item = source[i];
      if (typeof item === 'string') {
        out.push({ color: item, name: fallback.name, en: fallback.en });
      } else if (item && typeof item === 'object') {
        const color = item.color || item.hex || item.fill || fallback.color;
        const name = item.shortName || item.cn || item.label || item.name || fallback.name;
        const en = item.en || item.english || item.id || fallback.en;
        out.push({ color: String(color), name: String(name), en: String(en) });
      } else {
        out.push({ color: fallback.color, name: fallback.name, en: fallback.en });
      }
    }
    return out;
  }

  function createBlankMatrix(size) {
    const mat = [];
    for (let r = 0; r < size; r++) {
      const row = new Array(size).fill(0);
      mat.push(row);
    }
    return mat;
  }

  function cloneMatrix(matrix, size) {
    const out = createBlankMatrix(size);
    if (!Array.isArray(matrix)) return out;
    const rows = Math.min(size, matrix.length);
    for (let r = 0; r < rows; r++) {
      const srcRow = matrix[r];
      if (!srcRow || typeof srcRow.length !== 'number') continue;
      const cols = Math.min(size, srcRow.length);
      for (let c = 0; c < cols; c++) {
        out[r][c] = normalizeValue(srcRow[c]);
      }
    }
    return out;
  }

  class ColorMatrixEditor {
    /**
     * @param {HTMLElement} container
     * @param {Object} [options]
     * @param {number} [options.speciesCount=6]
     * @param {Array}  [options.palette]
     * @param {Array}  [options.matrix]
     * @param {Function} [options.onChange]  (row, col, value) => void
     */
    constructor(container, options) {
      if (!container) {
        throw new Error('ColorMatrixEditor requires a valid container element.');
      }

      const opts = options || {};
      this.container = container;
      this.onChange = typeof opts.onChange === 'function' ? opts.onChange : null;

      const requestedCount = Number.isFinite(opts.speciesCount) ? Math.floor(opts.speciesCount) : DEFAULT_MAX_SPECIES;
      this.matrixSize = Math.max(
        DEFAULT_MAX_SPECIES,
        requestedCount,
        Array.isArray(opts.matrix) ? opts.matrix.length : 0
      );
      this.speciesCount = Math.max(1, Math.min(this.matrixSize, requestedCount));
      this.palette = normalizePalette(opts.palette);
      this.matrix = cloneMatrix(opts.matrix, this.matrixSize);

      this._addedContainerClass = !this.container.classList.contains('matrix-container');
      if (this._addedContainerClass) {
        this.container.classList.add('matrix-container');
      }

      this._gridEl = null;
      this._readoutEl = null;
      this._legendEl = null;
      this._rowHeaders = [];
      this._colHeaders = [];
      this._cellEls = [];
      this._readoutParts = null;

      this._hoverPair = null;
      this._focusPair = null;
      this._dragState = null;
      this._suppressClickTimer = null;
      this._suppressClick = false;
      this._destroyed = false;

      this._boundPointerDown = this._onPointerDown.bind(this);
      this._boundPointerMove = this._onPointerMove.bind(this);
      this._boundPointerUp = this._onPointerUp.bind(this);
      this._boundPointerCancel = this._onPointerCancel.bind(this);
      this._boundPointerOver = this._onPointerOver.bind(this);
      this._boundPointerLeave = this._onPointerLeave.bind(this);
      this._boundClick = this._onClick.bind(this);
      this._boundDblClick = this._onDblClick.bind(this);
      this._boundKeyDown = this._onKeyDown.bind(this);
      this._boundFocusIn = this._onFocusIn.bind(this);
      this._boundFocusOut = this._onFocusOut.bind(this);

      this._buildStaticShell();
      this._buildGrid();
      this._renderReadout();
    }

    _buildStaticShell() {
      this.container.textContent = '';

      const grid = document.createElement('div');
      grid.className = 'matrix-grid';
      grid.setAttribute('role', 'grid');
      grid.setAttribute('aria-label', '颜色交互力矩阵');

      grid.addEventListener('pointerdown', this._boundPointerDown);
      grid.addEventListener('pointermove', this._boundPointerMove);
      grid.addEventListener('pointerup', this._boundPointerUp);
      grid.addEventListener('pointercancel', this._boundPointerCancel);
      grid.addEventListener('pointerover', this._boundPointerOver);
      grid.addEventListener('pointerleave', this._boundPointerLeave);
      grid.addEventListener('click', this._boundClick);
      grid.addEventListener('dblclick', this._boundDblClick);
      grid.addEventListener('keydown', this._boundKeyDown);
      grid.addEventListener('focusin', this._boundFocusIn);
      grid.addEventListener('focusout', this._boundFocusOut);

      const readout = document.createElement('div');
      readout.className = 'matrix-readout';
      readout.setAttribute('aria-live', 'polite');

      const legend = document.createElement('div');
      legend.className = 'matrix-legend';
      legend.setAttribute('aria-hidden', 'true');

      const negLabel = document.createElement('span');
      negLabel.className = 'matrix-legend-label-neg';
      negLabel.textContent = '排斥 -1';

      const bar = document.createElement('div');
      bar.className = 'matrix-legend-bar';

      const posLabel = document.createElement('span');
      posLabel.className = 'matrix-legend-label-pos';
      posLabel.textContent = '+1 吸引';

      legend.appendChild(negLabel);
      legend.appendChild(bar);
      legend.appendChild(posLabel);

      this.container.appendChild(grid);
      this.container.appendChild(readout);
      this.container.appendChild(legend);

      this._gridEl = grid;
      this._readoutEl = readout;
      this._legendEl = legend;
      this._buildReadoutParts();
    }

    _buildReadoutParts() {
      const readout = this._readoutEl;
      readout.textContent = '';

      const hintEl = document.createElement('span');
      hintEl.className = 'matrix-readout-hint';
      hintEl.textContent = '拖动微调 · 点击循环 · 双击归零';

      const pairEl = document.createElement('span');
      pairEl.className = 'matrix-readout-pair';

      const dotA = document.createElement('span');
      dotA.className = 'matrix-readout-dot';
      const nameA = document.createElement('span');
      const arrow = document.createElement('span');
      arrow.className = 'matrix-readout-arrow';
      arrow.textContent = '←';
      const dotB = document.createElement('span');
      dotB.className = 'matrix-readout-dot';
      const nameB = document.createElement('span');

      pairEl.appendChild(dotA);
      pairEl.appendChild(nameA);
      pairEl.appendChild(arrow);
      pairEl.appendChild(dotB);
      pairEl.appendChild(nameB);

      const statsEl = document.createElement('span');
      statsEl.className = 'matrix-readout-stats';

      const valEl = document.createElement('span');
      valEl.className = 'matrix-readout-val';

      const tagEl = document.createElement('span');
      tagEl.className = 'matrix-readout-tag';

      statsEl.appendChild(valEl);
      statsEl.appendChild(tagEl);

      readout.appendChild(hintEl);
      readout.appendChild(pairEl);
      readout.appendChild(statsEl);

      this._readoutParts = { hintEl, pairEl, dotA, nameA, dotB, nameB, statsEl, valEl, tagEl };
    }

    _buildGrid() {
      const grid = this._gridEl;
      const k = this.speciesCount;
      grid.textContent = '';
      grid.style.gridTemplateColumns = '22px repeat(' + k + ', minmax(0, 1fr))';
      grid.style.gridTemplateRows = '22px repeat(' + k + ', minmax(0, 1fr))';

      this._rowHeaders = [];
      this._colHeaders = [];
      this._cellEls = [];

      const corner = document.createElement('div');
      corner.className = 'matrix-corner';
      corner.title = '行：受作用者 A · 列：施力者 B';
      corner.textContent = 'A\\B';
      corner.setAttribute('aria-hidden', 'true');
      grid.appendChild(corner);

      for (let c = 0; c < k; c++) {
        const colHeader = this._createHeaderDot('col', c);
        this._colHeaders.push(colHeader);
        grid.appendChild(colHeader);
      }

      for (let r = 0; r < k; r++) {
        const rowHeader = this._createHeaderDot('row', r);
        this._rowHeaders.push(rowHeader);
        grid.appendChild(rowHeader);

        const rowCells = [];
        for (let c = 0; c < k; c++) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'matrix-cell';
          btn.dataset.row = String(r);
          btn.dataset.col = String(c);
          btn.setAttribute('role', 'gridcell');
          rowCells.push(btn);
          grid.appendChild(btn);
        }
        this._cellEls.push(rowCells);
      }

      this._applyAllCells();
      this._syncCrosshair();
    }

    _createHeaderDot(axis, index) {
      const species = this.palette[index] || DEFAULT_PALETTE[index % DEFAULT_PALETTE.length];
      const header = document.createElement('div');
      header.className = 'matrix-header-dot';
      header.dataset.axis = axis;
      header.dataset.index = String(index);
      header.setAttribute('role', axis === 'col' ? 'columnheader' : 'rowheader');
      header.title = (axis === 'col' ? '施力者 B: ' : '受作用者 A: ') + species.name;

      const glyph = document.createElement('span');
      glyph.className = 'matrix-dot-glyph';
      glyph.style.setProperty('--species-color', species.color);

      header.appendChild(glyph);
      return header;
    }

    _getSpecies(index) {
      return this.palette[index] || DEFAULT_PALETTE[index % DEFAULT_PALETTE.length];
    }

    _applyCellVisual(row, col) {
      if (row < 0 || row >= this.speciesCount || col < 0 || col >= this.speciesCount) return;
      const cell = this._cellEls[row] && this._cellEls[row][col];
      if (!cell) return;

      const val = normalizeValue(this.matrix[row][col]);
      this.matrix[row][col] = val;
      const style = valueToColor(val);
      const spA = this._getSpecies(row);
      const spB = this._getSpecies(col);
      const tag = getValueTag(val);

      cell.dataset.value = val.toFixed(2);
      cell.textContent = formatCellText(val);
      cell.style.background = style.bg;
      cell.style.borderColor = style.border;
      cell.style.boxShadow = style.glow;
      cell.style.color = style.text;
      cell.setAttribute(
        'aria-label',
        spA.name + ' 受 ' + spB.name + ' 作用力 ' + formatSigned(val) + '（' + tag.label + '）'
      );
    }

    _applyAllCells() {
      for (let r = 0; r < this.speciesCount; r++) {
        for (let c = 0; c < this.speciesCount; c++) {
          this._applyCellVisual(r, c);
        }
      }
    }

    _applyHeaderColors() {
      for (let c = 0; c < this._colHeaders.length; c++) {
        const sp = this._getSpecies(c);
        const hdr = this._colHeaders[c];
        hdr.title = '施力者 B: ' + sp.name;
        const glyph = hdr.firstChild;
        if (glyph) glyph.style.setProperty('--species-color', sp.color);
      }
      for (let r = 0; r < this._rowHeaders.length; r++) {
        const sp = this._getSpecies(r);
        const hdr = this._rowHeaders[r];
        hdr.title = '受作用者 A: ' + sp.name;
        const glyph = hdr.firstChild;
        if (glyph) glyph.style.setProperty('--species-color', sp.color);
      }
    }

    _getActivePair() {
      if (this._dragState) return { row: this._dragState.row, col: this._dragState.col };
      if (this._hoverPair) return this._hoverPair;
      if (this._focusPair) return this._focusPair;
      return null;
    }

    _syncCrosshair() {
      const pair = this._getActivePair();
      const activeRow = pair ? pair.row : -1;
      const activeCol = pair ? pair.col : -1;

      for (let r = 0; r < this._rowHeaders.length; r++) {
        this._rowHeaders[r].classList.toggle('is-crosshair', r === activeRow);
      }
      for (let c = 0; c < this._colHeaders.length; c++) {
        this._colHeaders[c].classList.toggle('is-crosshair', c === activeCol);
      }
    }

    _renderReadout() {
      const parts = this._readoutParts;
      if (!parts) return;

      const pair = this._getActivePair();
      if (!pair || pair.row >= this.speciesCount || pair.col >= this.speciesCount) {
        this._readoutEl.classList.remove('is-active');
        parts.hintEl.hidden = false;
        parts.pairEl.hidden = true;
        parts.statsEl.hidden = true;
        return;
      }

      const spA = this._getSpecies(pair.row);
      const spB = this._getSpecies(pair.col);
      const val = normalizeValue(this.matrix[pair.row][pair.col]);
      const tag = getValueTag(val);

      this._readoutEl.classList.add('is-active');
      parts.hintEl.hidden = true;
      parts.pairEl.hidden = false;
      parts.statsEl.hidden = false;

      parts.dotA.style.background = spA.color;
      parts.dotA.style.boxShadow = '0 0 6px ' + spA.color;
      parts.nameA.textContent = spA.name;
      parts.pairEl.title = spA.name + ' 受 ' + spB.name;

      parts.dotB.style.background = spB.color;
      parts.dotB.style.boxShadow = '0 0 6px ' + spB.color;
      parts.nameB.textContent = spB.name;

      parts.valEl.textContent = formatSigned(val);
      parts.valEl.style.color = tag.color;

      parts.tagEl.textContent = tag.label;
      parts.tagEl.className = 'matrix-readout-tag ' + tag.cls;
    }

    _getCellFromEvent(e) {
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return null;
      const cell = target.closest('.matrix-cell');
      if (!cell || !this._gridEl.contains(cell)) return null;
      const row = Number(cell.dataset.row);
      const col = Number(cell.dataset.col);
      if (!Number.isInteger(row) || !Number.isInteger(col)) return null;
      if (row < 0 || row >= this.speciesCount || col < 0 || col >= this.speciesCount) return null;
      return { cell, row, col };
    }

    _commitValue(row, col, nextVal, emit) {
      const val = normalizeValue(nextVal);
      const prev = this.matrix[row][col];
      this.matrix[row][col] = val;
      this._applyCellVisual(row, col);
      this._renderReadout();
      if (emit && val !== prev && this.onChange) {
        this.onChange(row, col, val);
      }
      return val;
    }

    _armClickSuppression() {
      this._suppressClick = true;
      if (this._suppressClickTimer !== null) {
        clearTimeout(this._suppressClickTimer);
      }
      this._suppressClickTimer = setTimeout(() => {
        this._suppressClick = false;
        this._suppressClickTimer = null;
      }, 0);
    }

    _onPointerDown(e) {
      if (this._destroyed) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      const hit = this._getCellFromEvent(e);
      if (!hit) return;

      e.preventDefault();
      if (typeof hit.cell.focus === 'function') {
        hit.cell.focus({ preventScroll: true });
      }

      if (typeof hit.cell.setPointerCapture === 'function') {
        try {
          hit.cell.setPointerCapture(e.pointerId);
        } catch (_) {
          // Ignore synthetic events without active pointer ids.
        }
      }

      this._dragState = {
        row: hit.row,
        col: hit.col,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startVal: normalizeValue(this.matrix[hit.row][hit.col]),
        currentVal: normalizeValue(this.matrix[hit.row][hit.col]),
        moved: false,
        cell: hit.cell,
      };
      this._hoverPair = { row: hit.row, col: hit.col };
      hit.cell.classList.add('is-dragging');
      this._syncCrosshair();
      this._renderReadout();
    }

    _onPointerMove(e) {
      const ds = this._dragState;
      if (!ds || e.pointerId !== ds.pointerId) return;

      const dx = e.clientX - ds.startX;
      const dy = e.clientY - ds.startY;
      if (!ds.moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
        ds.moved = true;
      }
      if (!ds.moved) return;

      const delta = (-dy + dx * DRAG_X_WEIGHT) * DRAG_SENSITIVITY;
      const nextVal = normalizeValue(ds.startVal + delta);
      if (nextVal !== ds.currentVal) {
        ds.currentVal = nextVal;
        this._commitValue(ds.row, ds.col, nextVal, true);
      }
    }

    _finishPointer(e, isCancel) {
      const ds = this._dragState;
      if (!ds || e.pointerId !== ds.pointerId) return;

      ds.cell.classList.remove('is-dragging');
      if (typeof ds.cell.releasePointerCapture === 'function') {
        try {
          if (typeof ds.cell.hasPointerCapture !== 'function' || ds.cell.hasPointerCapture(e.pointerId)) {
            ds.cell.releasePointerCapture(e.pointerId);
          }
        } catch (_) {
          // Ignore already-released capture.
        }
      }

      this._dragState = null;

      if (!isCancel) {
        this._armClickSuppression();
        if (!ds.moved) {
          const nextVal = nextCycleValue(this.matrix[ds.row][ds.col]);
          this._commitValue(ds.row, ds.col, nextVal, true);
        }
      }

      this._syncCrosshair();
      this._renderReadout();
    }

    _onPointerUp(e) {
      this._finishPointer(e, false);
    }

    _onPointerCancel(e) {
      this._finishPointer(e, true);
    }

    _onPointerOver(e) {
      const hit = this._getCellFromEvent(e);
      if (!hit) return;
      if (!this._hoverPair || this._hoverPair.row !== hit.row || this._hoverPair.col !== hit.col) {
        this._hoverPair = { row: hit.row, col: hit.col };
        this._syncCrosshair();
        this._renderReadout();
      }
    }

    _onPointerLeave() {
      if (this._dragState) return;
      this._hoverPair = null;
      this._syncCrosshair();
      this._renderReadout();
    }

    _onClick(e) {
      if (this._suppressClick) {
        this._suppressClick = false;
        if (this._suppressClickTimer !== null) {
          clearTimeout(this._suppressClickTimer);
          this._suppressClickTimer = null;
        }
        return;
      }
      const hit = this._getCellFromEvent(e);
      if (!hit) return;
      const nextVal = nextCycleValue(this.matrix[hit.row][hit.col]);
      this._commitValue(hit.row, hit.col, nextVal, true);
    }

    _onDblClick(e) {
      const hit = this._getCellFromEvent(e);
      if (!hit) return;
      e.preventDefault();
      this._hoverPair = { row: hit.row, col: hit.col };
      this.matrix[hit.row][hit.col] = 0;
      this._applyCellVisual(hit.row, hit.col);
      this._renderReadout();
      if (this.onChange) {
        this.onChange(hit.row, hit.col, 0);
      }
    }

    _onKeyDown(e) {
      const hit = this._getCellFromEvent(e);
      if (!hit) return;

      const cur = normalizeValue(this.matrix[hit.row][hit.col]);
      let next = null;

      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
        next = cur + 0.1;
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
        next = cur - 0.1;
      } else if (e.key === '0' || e.key === 'Backspace' || e.key === 'Delete') {
        next = 0;
      }

      if (next !== null) {
        e.preventDefault();
        this._focusPair = { row: hit.row, col: hit.col };
        this._commitValue(hit.row, hit.col, next, true);
        this._syncCrosshair();
      }
    }

    _onFocusIn(e) {
      const hit = this._getCellFromEvent(e);
      if (!hit) return;
      this._focusPair = { row: hit.row, col: hit.col };
      this._syncCrosshair();
      this._renderReadout();
    }

    _onFocusOut(e) {
      const nextTarget = e.relatedTarget;
      if (nextTarget && this._gridEl.contains(nextTarget)) return;
      this._focusPair = null;
      this._syncCrosshair();
      this._renderReadout();
    }

    setMatrix(matrix) {
      if (this._destroyed || !Array.isArray(matrix)) return;
      if (matrix.length > this.matrixSize) {
        this.matrix = cloneMatrix(matrix, matrix.length);
        this.matrixSize = matrix.length;
      } else {
        for (let r = 0; r < this.matrixSize; r++) {
          const srcRow = matrix[r];
          for (let c = 0; c < this.matrixSize; c++) {
            if (srcRow && typeof srcRow.length === 'number' && c < srcRow.length) {
              this.matrix[r][c] = normalizeValue(srcRow[c]);
            }
          }
        }
      }
      this._applyAllCells();
      this._renderReadout();
    }

    setSpeciesCount(k) {
      if (this._destroyed) return;
      const next = Math.floor(Number(k));
      if (!Number.isFinite(next) || next < 1) return;
      const bounded = Math.min(this.matrixSize, next);
      if (bounded === this.speciesCount) return;

      this.speciesCount = bounded;
      if (this._hoverPair && (this._hoverPair.row >= bounded || this._hoverPair.col >= bounded)) {
        this._hoverPair = null;
      }
      if (this._focusPair && (this._focusPair.row >= bounded || this._focusPair.col >= bounded)) {
        this._focusPair = null;
      }
      if (this._dragState) {
        this._dragState.cell.classList.remove('is-dragging');
        this._dragState = null;
      }
      this._buildGrid();
      this._renderReadout();
    }

    setPalette(palette) {
      if (this._destroyed) return;
      this.palette = normalizePalette(palette);
      this._applyHeaderColors();
      this._applyAllCells();
      this._renderReadout();
    }

    updateCell(row, col, value) {
      if (this._destroyed) return;
      const r = Math.floor(Number(row));
      const c = Math.floor(Number(col));
      if (!Number.isInteger(r) || !Number.isInteger(c)) return;
      if (r < 0 || r >= this.matrixSize || c < 0 || c >= this.matrixSize) return;
      this.matrix[r][c] = normalizeValue(value);
      if (r < this.speciesCount && c < this.speciesCount) {
        this._applyCellVisual(r, c);
      }
      this._renderReadout();
    }

    getMatrix() {
      const size = Math.max(DEFAULT_MAX_SPECIES, this.matrixSize);
      return cloneMatrix(this.matrix, size);
    }

    destroy() {
      if (this._destroyed) return;
      this._destroyed = true;

      if (this._suppressClickTimer !== null) {
        clearTimeout(this._suppressClickTimer);
        this._suppressClickTimer = null;
      }

      if (this._gridEl) {
        this._gridEl.removeEventListener('pointerdown', this._boundPointerDown);
        this._gridEl.removeEventListener('pointermove', this._boundPointerMove);
        this._gridEl.removeEventListener('pointerup', this._boundPointerUp);
        this._gridEl.removeEventListener('pointercancel', this._boundPointerCancel);
        this._gridEl.removeEventListener('pointerover', this._boundPointerOver);
        this._gridEl.removeEventListener('pointerleave', this._boundPointerLeave);
        this._gridEl.removeEventListener('click', this._boundClick);
        this._gridEl.removeEventListener('dblclick', this._boundDblClick);
        this._gridEl.removeEventListener('keydown', this._boundKeyDown);
        this._gridEl.removeEventListener('focusin', this._boundFocusIn);
        this._gridEl.removeEventListener('focusout', this._boundFocusOut);
      }

      if (this._dragState && this._dragState.cell) {
        this._dragState.cell.classList.remove('is-dragging');
      }
      this._dragState = null;
      this._rowHeaders = [];
      this._colHeaders = [];
      this._cellEls = [];
      this._readoutParts = null;

      this.container.textContent = '';
      if (this._addedContainerClass) {
        this.container.classList.remove('matrix-container');
      }
    }
  }

  global.ParticleLifeMatrixUI = {
    ColorMatrixEditor,
    valueToColor,
  };
})(typeof window !== 'undefined' ? window : globalThis);
