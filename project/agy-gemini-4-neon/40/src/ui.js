// ============================================================================
// UI & Interaction Controller (Click-to-Move, Drag-and-Drop, Promotion Modal,
// Game Controls, SAN History, Captures & Material Advantage, Theme & Sound)
// Pure Vanilla JS, Zero Dependencies
// ============================================================================

// #region node-imports
if (typeof module !== 'undefined' && module.exports) {
  var {
    PIECE,
    COLOR,
    MOVE_FLAG,
    FILES,
    RANKS,
    sqToAlg,
    pieceToCode,
    ChessEngine,
  } = require('./engine.js');
  var { ChessAI } = require('./ai.js');
  var { getPieceSvg, PIECE_NAMES_ZH } = require('./pieces.js');
  var { ChessAudio } = require('./audio.js');
}
// #endregion node-imports

const DIFFICULTY_LABELS = Object.freeze({
  beginner: '入门 (1-2层)',
  intermediate: '进阶 (3层)',
  master: '大师 (4层)',
});

const SOUND_ICON_ON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>' +
  '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>' +
  '<path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>' +
  '</svg>';

const SOUND_ICON_OFF =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>' +
  '<line x1="23" y1="9" x2="17" y2="15"></line>' +
  '<line x1="17" y1="9" x2="23" y2="15"></line>' +
  '</svg>';

class ChessAppController {
  constructor() {
    this.engine = new ChessEngine();
    this.ai = new ChessAI();
    this.audio = new ChessAudio();

    // Game settings
    this.mode = 'pve'; // 'pve' | 'pvp'
    this.humanColor = COLOR.WHITE;
    this.difficulty = 'intermediate'; // 'beginner' | 'intermediate' | 'master'
    this.theme = 'wood'; // 'wood' | 'green'
    this.flipped = false;

    // Interaction state
    this.selectedSq = -1;
    this.legalFromSelected = [];
    this.pendingPromotion = null; // { from, to, color }
    this.dragState = null; // { fromSq, pieceCode, startX, startY, active, wasAlreadySelected, hoveredSq }
    this.aiThinking = false;
    this.aiSessionToken = 0;
    this.aiDelayTimer = null;
    this.aiMoveDelayMs = 170;
    this.lastAiTelemetry = null;
    this.gameoverDismissed = false;

    // DOM cache
    this.dom = {};
    this.squareEls = new Array(64);
  }

  init() {
    this._cacheDom();
    this._buildBoardGrid();
    this._renderBrandEmblem();
    this._bindEvents();
    this._applyTheme(this.theme);
    this._updateSoundButton();
    this.renderAll();
  }

  _cacheDom() {
    const $ = (id) => document.getElementById(id);
    this.dom = {
      appShell: $('app-shell'),
      brandEmblem: $('brand-emblem'),
      board: $('chess-board'),
      boardFrame: $('board-frame'),
      coordTop: $('coord-top'),
      coordBottom: $('coord-bottom'),
      coordLeft: $('coord-left'),
      coordRight: $('coord-right'),
      dragGhost: $('drag-ghost'),

      // Player strips
      stripTop: $('player-strip-top'),
      stripBottom: $('player-strip-bottom'),

      // Header utility controls
      btnThemeWood: $('btn-theme-wood'),
      btnThemeGreen: $('btn-theme-green'),
      btnSound: $('btn-sound'),

      // Status card
      statusDot: $('status-dot'),
      statusText: $('status-text'),
      thinkingPill: $('thinking-pill'),
      statusSubtext: $('status-subtext'),
      statusMessage: $('status-message'),
      aiTelemetry: $('ai-telemetry'),

      // Mode / Side / Difficulty controls
      btnModePve: $('btn-mode-pve'),
      btnModePvp: $('btn-mode-pvp'),
      rowPlayerSide: $('row-player-side'),
      btnSideWhite: $('btn-side-white'),
      btnSideBlack: $('btn-side-black'),
      rowDifficulty: $('row-difficulty'),
      btnDiffBeginner: $('btn-diff-beginner'),
      btnDiffIntermediate: $('btn-diff-intermediate'),
      btnDiffMaster: $('btn-diff-master'),

      // Captures & Material
      capturedWhite: $('captured-white'),
      capturedBlack: $('captured-black'),
      matAdvWhite: $('mat-adv-white'),
      matAdvBlack: $('mat-adv-black'),

      // Move History
      moveCountBadge: $('move-count-badge'),
      moveList: $('move-list'),

      // Action bar
      btnUndo: $('btn-undo'),
      btnFlip: $('btn-flip'),
      btnNewGame: $('btn-new-game'),

      // Promotion Modal
      promoModal: $('promo-modal'),
      promoChoices: $('promo-choices'),
      btnPromoCancel: $('btn-promo-cancel'),

      // Game Over Overlay
      gameoverOverlay: $('gameover-overlay'),
      gameoverIcon: $('gameover-icon'),
      gameoverTitle: $('gameover-title'),
      gameoverSubtitle: $('gameover-subtitle'),
      btnGameoverNew: $('btn-gameover-new'),
      btnGameoverUndo: $('btn-gameover-undo'),
      btnGameoverDismiss: $('btn-gameover-dismiss'),
    };
  }

  _renderBrandEmblem() {
    if (this.dom.brandEmblem) {
      this.dom.brandEmblem.innerHTML = getPieceSvg('wN', 'emblem-svg');
    }
  }

  _buildBoardGrid() {
    const boardEl = this.dom.board;
    boardEl.innerHTML = '';
    for (let v = 0; v < 64; v++) {
      const cell = document.createElement('div');
      cell.className = 'square';
      cell.setAttribute('role', 'gridcell');
      cell.dataset.visual = String(v);
      boardEl.appendChild(cell);
      this.squareEls[v] = cell;
    }
  }

  _bindEvents() {
    // Pointer events for smooth unified click-to-move + drag-and-drop
    this.dom.board.addEventListener('pointerdown', (e) => this._onBoardPointerDown(e));
    window.addEventListener('pointermove', (e) => this._onWindowPointerMove(e));
    window.addEventListener('pointerup', (e) => this._onWindowPointerUp(e));
    window.addEventListener('pointercancel', () => this._cancelDrag());

    // Keyboard Escape closes promotion modal or clears selection
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.pendingPromotion) {
          this._closePromotionModal();
        } else if (this.dragState) {
          this._cancelDrag();
        } else if (this.selectedSq !== -1) {
          this._clearSelection();
          this._renderBoard();
        }
      }
    });

    // Theme switch
    this.dom.btnThemeWood.addEventListener('click', () => this._applyTheme('wood'));
    this.dom.btnThemeGreen.addEventListener('click', () => this._applyTheme('green'));

    // Sound mute/unmute
    this.dom.btnSound.addEventListener('click', () => {
      this.audio.toggleMute();
      this._updateSoundButton();
      if (!this.audio.isMuted()) {
        this.audio.playMove();
      }
    });

    // Mode switch
    this.dom.btnModePve.addEventListener('click', () => this.setMode('pve'));
    this.dom.btnModePvp.addEventListener('click', () => this.setMode('pvp'));

    // Player side switch
    this.dom.btnSideWhite.addEventListener('click', () => this.setHumanColor(COLOR.WHITE));
    this.dom.btnSideBlack.addEventListener('click', () => this.setHumanColor(COLOR.BLACK));

    // Difficulty switch
    this.dom.btnDiffBeginner.addEventListener('click', () => this.setDifficulty('beginner'));
    this.dom.btnDiffIntermediate.addEventListener('click', () => this.setDifficulty('intermediate'));
    this.dom.btnDiffMaster.addEventListener('click', () => this.setDifficulty('master'));

    // Primary actions
    this.dom.btnUndo.addEventListener('click', () => this.handleUndo());
    this.dom.btnFlip.addEventListener('click', () => this.toggleFlip());
    this.dom.btnNewGame.addEventListener('click', () => this.startNewGame());

    // Promotion modal
    this.dom.promoModal.addEventListener('click', (e) => {
      if (e.target === this.dom.promoModal) {
        this._closePromotionModal();
      }
    });
    this.dom.btnPromoCancel.addEventListener('click', () => this._closePromotionModal());

    // Game over overlay
    this.dom.btnGameoverNew.addEventListener('click', () => this.startNewGame());
    this.dom.btnGameoverUndo.addEventListener('click', () => this.handleUndo());
    this.dom.btnGameoverDismiss.addEventListener('click', () => {
      this.gameoverDismissed = true;
      this.dom.gameoverOverlay.classList.add('hidden');
    });
  }

  // --------------------------------------------------------------------------
  // Public Control APIs
  // --------------------------------------------------------------------------
  _applyTheme(theme) {
    this.theme = theme === 'green' ? 'green' : 'wood';
    document.documentElement.setAttribute('data-theme', this.theme);
    this.dom.btnThemeWood.classList.toggle('active', this.theme === 'wood');
    this.dom.btnThemeGreen.classList.toggle('active', this.theme === 'green');
  }

  _updateSoundButton() {
    const muted = this.audio.isMuted();
    this.dom.btnSound.setAttribute('aria-pressed', String(!muted));
    this.dom.btnSound.innerHTML = (muted ? SOUND_ICON_OFF : SOUND_ICON_ON) +
      `<span>${muted ? '音效已静音' : '木质音效'}</span>`;
  }

  setMode(mode) {
    const next = mode === 'pvp' ? 'pvp' : 'pve';
    if (this.mode === next) return;
    this._cancelAi();
    this._closePromotionModal();
    this._clearSelection();
    this.mode = next;
    this.renderAll();
    this._maybeTriggerAiTurn();
  }

  setHumanColor(color) {
    const next = color === COLOR.BLACK ? COLOR.BLACK : COLOR.WHITE;
    if (this.humanColor === next) return;
    this._cancelAi();
    this._closePromotionModal();
    this._clearSelection();
    this.humanColor = next;
    this.flipped = next === COLOR.BLACK;
    this.renderAll();
    this._maybeTriggerAiTurn();
  }

  setDifficulty(diff) {
    if (!DIFFICULTY_LABELS[diff] || this.difficulty === diff) return;
    const wasThinking = this.aiThinking;
    this.difficulty = diff;
    this._renderSettings();
    if (wasThinking) {
      this._cancelAi();
      this._maybeTriggerAiTurn();
    }
  }

  toggleFlip() {
    this._cancelDrag();
    this.flipped = !this.flipped;
    this.renderAll();
  }

  startNewGame() {
    this._cancelAi();
    this._cancelDrag();
    this._closePromotionModal();
    this._clearSelection();
    this.engine.reset();
    this.lastAiTelemetry = null;
    this.gameoverDismissed = false;
    this.renderAll();
    this._maybeTriggerAiTurn();
  }

  /**
   * Load an arbitrary FEN position (useful for testing & debugging).
   */
  loadFen(fen, options = {}) {
    this._cancelAi();
    this._cancelDrag();
    this._closePromotionModal();
    this._clearSelection();
    this.engine.loadFen(fen);
    this.lastAiTelemetry = null;
    this.gameoverDismissed = false;
    this.renderAll();
    if (options.triggerAi !== false) {
      this._maybeTriggerAiTurn();
    }
  }

  handleUndo() {
    const wasThinking = this.aiThinking;
    this._cancelAi();
    this._cancelDrag();
    this._closePromotionModal();
    this._clearSelection();
    this.gameoverDismissed = false;

    if (this.engine.history.length === 0) {
      this.renderAll();
      return;
    }

    if (this.mode === 'pvp') {
      this.engine.undoMove();
    } else {
      // PvE smart undo: return control to human cleanly
      this.engine.undoMove();
      if (!wasThinking && this.engine.turn !== this.humanColor && this.engine.history.length > 0) {
        this.engine.undoMove();
      }
    }

    this.lastAiTelemetry = null;
    this.renderAll();
    this._maybeTriggerAiTurn();
  }

  // --------------------------------------------------------------------------
  // Coordinate Mapping Helpers
  // --------------------------------------------------------------------------
  _visualToSq(v) {
    return this.flipped ? 63 - v : v;
  }

  _sqToVisual(sq) {
    return this.flipped ? 63 - sq : sq;
  }

  _isHumanInteractiveTurn() {
    if (this.pendingPromotion) return false;
    if (this.aiThinking) return false;
    const status = this.engine.getGameStatus();
    if (status.over) return false;
    if (this.mode === 'pve' && this.engine.turn !== this.humanColor) return false;
    return true;
  }

  // --------------------------------------------------------------------------
  // Pointer Interaction: Unified Click-to-Move & Smooth Drag-and-Drop
  // --------------------------------------------------------------------------
  _clearSelection() {
    this.selectedSq = -1;
    this.legalFromSelected = [];
  }

  _selectSquare(sq) {
    this.selectedSq = sq;
    this.legalFromSelected = this.engine.getLegalMovesFrom(sq);
  }

  _getSquareFromClientPoint(clientX, clientY) {
    const el = document.elementFromPoint(clientX, clientY);
    if (!el) return -1;
    const sqEl = el.closest ? el.closest('.square') : null;
    if (!sqEl || sqEl.parentElement !== this.dom.board) return -1;
    const sq = Number(sqEl.dataset.sq);
    return Number.isInteger(sq) && sq >= 0 && sq < 64 ? sq : -1;
  }

  _onBoardPointerDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (!this._isHumanInteractiveTurn()) return;

    const sqEl = e.target.closest ? e.target.closest('.square') : null;
    if (!sqEl) return;
    const sq = Number(sqEl.dataset.sq);
    if (!Number.isInteger(sq) || sq < 0 || sq > 63) return;

    // Case 1: Clicked a legal target square for currently selected piece -> execute move immediately!
    if (this.selectedSq !== -1 && this.legalFromSelected.some((m) => m.to === sq)) {
      e.preventDefault();
      this._attemptHumanMove(this.selectedSq, sq);
      return;
    }

    // Case 2: Clicked a friendly piece of current turn -> select & arm drag
    const piece = this.engine.getPiece(sq);
    if (piece && (piece & 24) === this.engine.turn) {
      e.preventDefault();
      const wasAlreadySelected = this.selectedSq === sq;
      this._selectSquare(sq);

      const rect = sqEl.getBoundingClientRect();
      this.dragState = {
        fromSq: sq,
        pieceCode: pieceToCode(piece),
        startX: e.clientX,
        startY: e.clientY,
        squareSize: rect.width || 64,
        active: false,
        wasAlreadySelected,
        hoveredSq: -1,
      };
      this._renderBoard();
      return;
    }

    // Case 3: Clicked empty or non-target enemy square -> deselect
    if (this.selectedSq !== -1) {
      this._clearSelection();
      this._renderBoard();
    }
  }

  _onWindowPointerMove(e) {
    if (!this.dragState) return;
    const dx = e.clientX - this.dragState.startX;
    const dy = e.clientY - this.dragState.startY;

    if (!this.dragState.active) {
      if (dx * dx + dy * dy < 25) return; // 5px drag threshold
      this.dragState.active = true;
      this._startDragGhost(this.dragState.pieceCode, this.dragState.squareSize);
      const originEl = this.squareEls[this._sqToVisual(this.dragState.fromSq)];
      if (originEl) originEl.classList.add('dragging-origin');
    }

    e.preventDefault();
    this._positionDragGhost(e.clientX, e.clientY, this.dragState.squareSize);

    const hoveredSq = this._getSquareFromClientPoint(e.clientX, e.clientY);
    if (hoveredSq !== this.dragState.hoveredSq) {
      this._updateDragHover(hoveredSq);
    }
  }

  _onWindowPointerUp(e) {
    if (!this.dragState) return;
    const drag = this.dragState;
    const wasDragging = drag.active;

    if (wasDragging) {
      const targetSq = this._getSquareFromClientPoint(e.clientX, e.clientY);
      this._cleanupDragVisuals();
      this.dragState = null;

      if (targetSq !== -1 && targetSq !== drag.fromSq && this.legalFromSelected.some((m) => m.to === targetSq)) {
        this._attemptHumanMove(drag.fromSq, targetSq);
        return;
      }

      if (targetSq !== drag.fromSq) {
        this._clearSelection();
      }
      this._renderBoard();
      return;
    }

    // Click without drag
    this.dragState = null;
    if (drag.wasAlreadySelected) {
      this._clearSelection();
      this._renderBoard();
    }
  }

  _startDragGhost(pieceCode, squareSize) {
    const ghost = this.dom.dragGhost;
    const size = Math.round(squareSize * 1.06);
    ghost.style.width = `${size}px`;
    ghost.style.height = `${size}px`;
    ghost.innerHTML = getPieceSvg(pieceCode, 'drag-ghost-svg');
    ghost.classList.remove('hidden');
  }

  _positionDragGhost(clientX, clientY, squareSize) {
    const size = Math.round(squareSize * 1.06);
    const x = Math.round(clientX - size / 2);
    const y = Math.round(clientY - size / 2);
    this.dom.dragGhost.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }

  _updateDragHover(nextSq) {
    if (this.dragState && this.dragState.hoveredSq !== -1) {
      const prevEl = this.squareEls[this._sqToVisual(this.dragState.hoveredSq)];
      if (prevEl) prevEl.classList.remove('drag-over');
    }
    if (!this.dragState) return;
    this.dragState.hoveredSq = nextSq;
    if (nextSq !== -1 && this.legalFromSelected.some((m) => m.to === nextSq)) {
      const nextEl = this.squareEls[this._sqToVisual(nextSq)];
      if (nextEl) nextEl.classList.add('drag-over');
    }
  }

  _cleanupDragVisuals() {
    this.dom.dragGhost.classList.add('hidden');
    this.dom.dragGhost.innerHTML = '';
    for (let v = 0; v < 64; v++) {
      this.squareEls[v].classList.remove('dragging-origin', 'drag-over');
    }
  }

  _cancelDrag() {
    if (!this.dragState) return;
    this._cleanupDragVisuals();
    this.dragState = null;
  }

  // --------------------------------------------------------------------------
  // Move Execution, Pawn Promotion Modal & AI Orchestration
  // --------------------------------------------------------------------------
  _attemptHumanMove(fromSq, toSq) {
    const matches = this.legalFromSelected.filter((m) => m.from === fromSq && m.to === toSq);
    if (matches.length === 0) return;

    // Pawn promotion? Show floating selection dialog!
    if (matches.length > 1 || matches[0].promotion) {
      this._openPromotionModal(fromSq, toSq, this.engine.turn);
      return;
    }

    this._commitMove(matches[0]);
  }

  _openPromotionModal(fromSq, toSq, color) {
    this.pendingPromotion = { from: fromSq, to: toSq, color };
    const prefix = color === COLOR.WHITE ? 'w' : 'b';
    const options = [
      { key: 'q', code: prefix + 'Q', label: `${PIECE_NAMES_ZH.Q} Q` },
      { key: 'r', code: prefix + 'R', label: `${PIECE_NAMES_ZH.R} R` },
      { key: 'b', code: prefix + 'B', label: `${PIECE_NAMES_ZH.B} B` },
      { key: 'n', code: prefix + 'N', label: `${PIECE_NAMES_ZH.N} N` },
    ];

    this.dom.promoChoices.innerHTML = '';
    for (const opt of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'promo-btn';
      btn.dataset.promo = opt.key;
      btn.setAttribute('aria-label', `升变为${opt.label}`);
      btn.innerHTML = `${getPieceSvg(opt.code, 'promo-piece-svg')}<span class="promo-btn-label">${opt.label}</span>`;
      btn.addEventListener('click', () => {
        const pending = this.pendingPromotion;
        this._closePromotionModal();
        if (pending) {
          this._commitMove({ from: pending.from, to: pending.to, promotion: opt.key });
        }
      });
      this.dom.promoChoices.appendChild(btn);
    }

    this.dom.promoModal.classList.remove('hidden');
  }

  _closePromotionModal() {
    this.pendingPromotion = null;
    if (this.dom.promoModal) {
      this.dom.promoModal.classList.add('hidden');
    }
  }

  _commitMove(moveInput, isAiMove = false) {
    const record = this.engine.makeMove(moveInput);
    if (!record) return false;

    this._clearSelection();
    this.gameoverDismissed = false;

    const status = this.engine.getGameStatus();

    // Synthesize appropriate Web Audio wood sound
    let gameOverOutcome = null;
    if (status.over) {
      if (status.status === 'checkmate') {
        if (this.mode === 'pve') {
          gameOverOutcome = status.winner === this.humanColor ? 'win' : 'loss';
        } else {
          gameOverOutcome = 'win';
        }
      } else {
        gameOverOutcome = 'draw';
      }
    }

    const flags = record.move.flags;
    this.audio.playEvent({
      isCastle: (flags & (MOVE_FLAG.CASTLE_KING | MOVE_FLAG.CASTLE_QUEEN)) !== 0,
      isPromotion: (flags & MOVE_FLAG.PROMOTION) !== 0,
      isCapture: (flags & MOVE_FLAG.CAPTURE) !== 0,
      isCheck: record.inCheck,
      gameOverOutcome,
    });

    this.renderAll();

    if (!status.over && !isAiMove) {
      this._maybeTriggerAiTurn();
    }

    return true;
  }

  _cancelAi() {
    this.aiSessionToken++;
    if (this.aiDelayTimer !== null) {
      clearTimeout(this.aiDelayTimer);
      this.aiDelayTimer = null;
    }
    this.ai.cancelCurrent();
    this.aiThinking = false;
  }

  _maybeTriggerAiTurn() {
    if (this.mode !== 'pve') return;
    const status = this.engine.getGameStatus();
    if (status.over) return;
    if (this.engine.turn === this.humanColor) return;

    this._cancelAi();
    const token = ++this.aiSessionToken;
    this.aiThinking = true;
    this._renderStatusAndStrips();

    const startTime = Date.now();
    this.aiDelayTimer = setTimeout(() => {
      this.aiDelayTimer = null;
      if (token !== this.aiSessionToken) return;

      this.ai.findBestMoveAsync(this.engine, this.difficulty, (result) => {
        if (token !== this.aiSessionToken) return;

        const elapsedSinceStart = Date.now() - startTime;
        const remainingDelay = Math.max(0, this.aiMoveDelayMs - elapsedSinceStart);

        const applyAiResult = () => {
          if (token !== this.aiSessionToken) return;
          this.aiThinking = false;
          if (!result || !result.move) {
            this.renderAll();
            return;
          }
          this.lastAiTelemetry = {
            depth: result.depth,
            nodes: result.nodes,
            elapsedMs: result.elapsedMs,
          };
          this._commitMove(result.move, true);
        };

        if (remainingDelay > 0) {
          this.aiDelayTimer = setTimeout(applyAiResult, remainingDelay);
        } else {
          applyAiResult();
        }
      });
    }, 35);
  }

  // --------------------------------------------------------------------------
  // Rendering
  // --------------------------------------------------------------------------
  renderAll() {
    this._renderCoordinates();
    this._renderBoard();
    this._renderStatusAndStrips();
    this._renderSettings();
    this._renderCapturesAndMaterial();
    this._renderMoveHistory();
    this._renderActions();
    this._renderGameOverOverlay();
  }

  _renderCoordinates() {
    const files = this.flipped ? [...FILES].reverse() : [...FILES];
    const ranks = this.flipped ? [...RANKS].reverse() : [...RANKS];

    const filesHtml = files.map((f) => `<span>${f}</span>`).join('');
    const ranksHtml = ranks.map((r) => `<span>${r}</span>`).join('');

    this.dom.coordTop.innerHTML = filesHtml;
    this.dom.coordBottom.innerHTML = filesHtml;
    this.dom.coordLeft.innerHTML = ranksHtml;
    this.dom.coordRight.innerHTML = ranksHtml;
  }

  _renderBoard() {
    const status = this.engine.getGameStatus();
    const lastRec = this.engine.getLastMove();
    const lastFrom = lastRec ? lastRec.move.from : -1;
    const lastTo = lastRec ? lastRec.move.to : -1;
    const interactive = this._isHumanInteractiveTurn();

    // Build fast lookup maps for legal targets of selected piece
    const legalQuietSet = new Set();
    const legalCaptureSet = new Set();
    for (let i = 0; i < this.legalFromSelected.length; i++) {
      const m = this.legalFromSelected[i];
      if (m.flags & MOVE_FLAG.CAPTURE) {
        legalCaptureSet.add(m.to);
      } else {
        legalQuietSet.add(m.to);
      }
    }

    for (let v = 0; v < 64; v++) {
      const sq = this._visualToSq(v);
      const r = sq >> 3;
      const c = sq & 7;
      const cell = this.squareEls[v];
      const alg = sqToAlg(sq);
      const piece = this.engine.getPiece(sq);
      const pieceCode = pieceToCode(piece);

      cell.dataset.sq = String(sq);
      cell.dataset.alg = alg;
      cell.dataset.piece = pieceCode || '';

      let cls = `square ${((r + c) & 1) === 0 ? 'light' : 'dark'}`;
      if (sq === lastFrom || sq === lastTo) cls += ' last-move';
      if (sq === this.selectedSq) cls += ' selected';
      if (sq === status.checkedKingSq) cls += ' in-check';
      if (legalCaptureSet.has(sq)) cls += ' legal-capture';
      else if (legalQuietSet.has(sq)) cls += ' legal-move';
      if (interactive && piece && (piece & 24) === this.engine.turn) cls += ' movable';
      if (this.dragState && this.dragState.active && this.dragState.fromSq === sq) {
        cls += ' dragging-origin';
      }
      if (this.dragState && this.dragState.active && this.dragState.hoveredSq === sq &&
          (legalQuietSet.has(sq) || legalCaptureSet.has(sq))) {
        cls += ' drag-over';
      }

      cell.className = cls;

      // Update piece SVG only if changed to keep rendering snappy
      const prevRendered = cell.dataset.renderedPiece || '';
      const nextRendered = pieceCode || '';
      if (prevRendered !== nextRendered) {
        cell.dataset.renderedPiece = nextRendered;
        if (pieceCode) {
          cell.innerHTML = `<div class="piece-wrap">${getPieceSvg(pieceCode)}</div>`;
        } else {
          cell.innerHTML = '';
        }
      }
    }
  }

  _renderStatusAndStrips() {
    const status = this.engine.getGameStatus();
    const mat = this.engine.getCapturedAndMaterial();
    const isWhiteTurn = status.turn === COLOR.WHITE;

    // Status Card
    let dotClass = 'status-dot';
    let mainText = '';
    let subText = '';

    if (status.over) {
      dotClass += ' gameover';
      if (status.status === 'checkmate') {
        mainText = status.winner === COLOR.WHITE ? '白方将死胜出' : '黑方将死胜出';
        subText = '对局结束 · 将死 (Checkmate)';
      } else if (status.status === 'stalemate') {
        mainText = '和棋 · 逼和';
        subText = '无子可动且未被将军 (Stalemate)';
      } else if (status.status === 'draw_insufficient') {
        mainText = '和棋 · 子力不足';
        subText = '双方剩余子力无法将死对方';
      } else if (status.status === 'draw_repetition') {
        mainText = '和棋 · 三次重复局面';
        subText = '相同局面累计出现三次';
      } else {
        mainText = '和棋 · 50 回合规则';
        subText = '连续 50 回合无吃子且无兵移动';
      }
    } else {
      if (!isWhiteTurn) dotClass += ' black';
      if (status.inCheck) dotClass += ' check';

      mainText = isWhiteTurn ? '白方走棋' : '黑方走棋';
      if (status.inCheck) {
        subText = `${isWhiteTurn ? '白王' : '黑王'}正在被将军！仅限应将着法`;
      } else if (this.aiThinking) {
        subText = `Alpha-Beta ${DIFFICULTY_LABELS[this.difficulty]} 计算中...`;
      } else if (this.mode === 'pve') {
        const isHumanTurn = status.turn === this.humanColor;
        subText = isHumanTurn ? '轮到您落子（支持点击或拖拽）' : '等待 AI 落子...';
      } else {
        subText = '双人本地对弈（支持点击或拖拽）';
      }
    }

    this.dom.statusDot.className = dotClass;
    this.dom.statusText.textContent = mainText;
    this.dom.thinkingPill.classList.toggle('hidden', !this.aiThinking);
    this.dom.statusSubtext.classList.toggle('is-check', !status.over && status.inCheck);
    this.dom.statusMessage.textContent = subText;

    if (this.lastAiTelemetry && this.mode === 'pve') {
      const { depth, nodes, elapsedMs } = this.lastAiTelemetry;
      const nodeLabel = nodes >= 1000 ? `${(nodes / 1000).toFixed(1)}k` : String(nodes);
      this.dom.aiTelemetry.textContent = `D${depth} · ${nodeLabel}节点 · ${elapsedMs}ms`;
    } else {
      this.dom.aiTelemetry.textContent = '';
    }

    // Top & Bottom Player Strips (aligned to board flip)
    const topColor = this.flipped ? COLOR.WHITE : COLOR.BLACK;
    const bottomColor = this.flipped ? COLOR.BLACK : COLOR.WHITE;
    this._renderPlayerStrip(this.dom.stripTop, topColor, status, mat);
    this._renderPlayerStrip(this.dom.stripBottom, bottomColor, status, mat);
  }

  _renderPlayerStrip(stripEl, color, status, mat) {
    const isWhite = color === COLOR.WHITE;
    const isAiSide = this.mode === 'pve' && color !== this.humanColor;
    const isActive = !status.over && status.turn === color;
    const captured = isWhite ? mat.capturedByWhite : mat.capturedByBlack;
    const adv = isWhite ? mat.whiteAdvantage : mat.blackAdvantage;

    stripEl.classList.toggle('active-turn', isActive);

    const name = isWhite ? '白方 (White)' : '黑方 (Black)';
    const role = isAiSide
      ? `AI · ${DIFFICULTY_LABELS[this.difficulty].split(' ')[0]}`
      : (this.mode === 'pve' ? '玩家' : '本地棋手');

    const capturedHtml = captured
      .map((code) => `<span class="mini-piece">${getPieceSvg(code, 'mini-svg')}</span>`)
      .join('');

    stripEl.innerHTML =
      `<div class="player-meta">` +
        `<span class="player-swatch ${isWhite ? 'white' : 'black'}"></span>` +
        `<span class="player-name">${name}</span>` +
        `<span class="player-role">${role}</span>` +
      `</div>` +
      `<div class="strip-right">` +
        `<div class="strip-captured">${capturedHtml}</div>` +
        `<span class="material-badge">${adv > 0 ? `+${adv}` : ''}</span>` +
      `</div>`;
  }

  _renderSettings() {
    const isPve = this.mode === 'pve';
    this.dom.btnModePve.classList.toggle('active', isPve);
    this.dom.btnModePvp.classList.toggle('active', !isPve);

    this.dom.rowPlayerSide.classList.toggle('disabled', !isPve);
    this.dom.rowDifficulty.classList.toggle('disabled', !isPve);

    this.dom.btnSideWhite.classList.toggle('active', this.humanColor === COLOR.WHITE);
    this.dom.btnSideBlack.classList.toggle('active', this.humanColor === COLOR.BLACK);

    this.dom.btnDiffBeginner.classList.toggle('active', this.difficulty === 'beginner');
    this.dom.btnDiffIntermediate.classList.toggle('active', this.difficulty === 'intermediate');
    this.dom.btnDiffMaster.classList.toggle('active', this.difficulty === 'master');
  }

  _renderCapturesAndMaterial() {
    const mat = this.engine.getCapturedAndMaterial();

    const renderList = (codes) => {
      if (codes.length === 0) return '<span class="capture-empty">暂无</span>';
      return codes
        .map((code) => `<span class="mini-piece">${getPieceSvg(code, 'mini-svg')}</span>`)
        .join('');
    };

    this.dom.capturedWhite.innerHTML = renderList(mat.capturedByWhite);
    this.dom.capturedBlack.innerHTML = renderList(mat.capturedByBlack);
    this.dom.matAdvWhite.textContent = mat.whiteAdvantage > 0 ? `+${mat.whiteAdvantage}` : '';
    this.dom.matAdvBlack.textContent = mat.blackAdvantage > 0 ? `+${mat.blackAdvantage}` : '';
  }

  _renderMoveHistory() {
    const history = this.engine.history;
    const totalPlies = history.length;
    this.dom.moveCountBadge.textContent = totalPlies > 0 ? `共 ${totalPlies} 步` : '0 步';

    if (totalPlies === 0) {
      this.dom.moveList.innerHTML = '<div class="move-empty">等待白方开局...</div>';
      return;
    }

    // Group plies into numbered move rows (handles starting from Black FEN too)
    const rows = [];
    for (let i = 0; i < history.length; i++) {
      const rec = history[i];
      if (rec.color === COLOR.WHITE) {
        rows.push({
          num: rec.moveNumber,
          white: { san: rec.san, ply: i },
          black: null,
        });
      } else {
        if (rows.length > 0 && rows[rows.length - 1].black === null && rows[rows.length - 1].num === rec.moveNumber) {
          rows[rows.length - 1].black = { san: rec.san, ply: i };
        } else {
          rows.push({
            num: rec.moveNumber,
            white: null,
            black: { san: rec.san, ply: i },
          });
        }
      }
    }

    const latestPly = totalPlies - 1;
    this.dom.moveList.innerHTML = rows
      .map((row) => {
        const wSan = row.white
          ? `<span class="move-san${row.white.ply === latestPly ? ' latest' : ''}">${row.white.san}</span>`
          : `<span class="move-san">...</span>`;
        const bSan = row.black
          ? `<span class="move-san${row.black.ply === latestPly ? ' latest' : ''}">${row.black.san}</span>`
          : `<span class="move-san"></span>`;
        return `<div class="move-row"><span class="move-num">${row.num}.</span>${wSan}${bSan}</div>`;
      })
      .join('');

    this.dom.moveList.scrollTop = this.dom.moveList.scrollHeight;
  }

  _renderActions() {
    this.dom.btnUndo.disabled = this.engine.history.length === 0;
  }

  _renderGameOverOverlay() {
    const status = this.engine.getGameStatus();
    if (!status.over || this.gameoverDismissed) {
      this.dom.gameoverOverlay.classList.add('hidden');
      return;
    }

    let iconCode = 'wK';
    let title = '';
    let subtitle = '';

    if (status.status === 'checkmate') {
      iconCode = status.winner === COLOR.WHITE ? 'wK' : 'bK';
      title = status.winner === COLOR.WHITE ? '白方胜利！' : '黑方胜利！';
      subtitle = '绝妙将死 (Checkmate) · 对方国王无路可逃';
    } else if (status.status === 'stalemate') {
      iconCode = 'wQ';
      title = '逼和 (Stalemate)';
      subtitle = '走子方未被将军，但已无任何合法着法';
    } else if (status.status === 'draw_insufficient') {
      iconCode = 'wB';
      title = '子力不足和棋';
      subtitle = '棋盘剩余子力在理论上无法完成将死';
    } else if (status.status === 'draw_repetition') {
      iconCode = 'wN';
      title = '三次重复局面和棋';
      subtitle = '同一局面已重复出现三次';
    } else {
      iconCode = 'wR';
      title = '50 回合规则和棋';
      subtitle = '连续 50 回合未吃子且未动兵';
    }

    this.dom.gameoverIcon.innerHTML = getPieceSvg(iconCode, 'gameover-svg');
    this.dom.gameoverTitle.textContent = title;
    this.dom.gameoverSubtitle.textContent = subtitle;
    this.dom.gameoverOverlay.classList.remove('hidden');
  }
}

function bootstrapChessApp() {
  const controller = new ChessAppController();
  controller.init();
  if (typeof window !== 'undefined') {
    window.__CHESS_APP__ = {
      controller,
      engine: controller.engine,
      ai: controller.ai,
      audio: controller.audio,
      PIECE,
      COLOR,
      MOVE_FLAG,
    };
  }
  return controller;
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrapChessApp);
  } else {
    bootstrapChessApp();
  }
}

// #region node-exports
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { ChessAppController, DIFFICULTY_LABELS };
}
// #endregion node-exports
