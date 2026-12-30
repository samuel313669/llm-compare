(function () {
  'use strict';

  var ChessApp = (window.ChessApp = window.ChessApp || {});
  var E = ChessApp.Engine;
  var AI = ChessApp.AI;
  var Pieces = ChessApp.Pieces;
  var Audio = ChessApp.Audio;

  var FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  var RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

  var uiState = {
    game: null,
    mode: 'hvai',        // 'hvai' | 'hvh'
    humanColor: 'w',     // 'w' | 'b'
    difficulty: 'medium', // 'easy' | 'medium' | 'hard'
    theme: 'wood',       // 'wood' | 'green'
    flipped: false,
    selectedSq: -1,
    legalMoves: [],
    pendingPromotion: null, // { from, to, color }
    aiThinking: false,
    aiCancelToken: null,
    aiCancelFn: null,
    drag: null,          // { fromSq, piece, startX, startY, active, ghostEl, hoverSq }
    suppressClick: false
  };

  var dom = {};

  function cacheDom() {
    dom.body = document.body;
    dom.boardFrame = document.getElementById('board-frame');
    dom.boardGrid = document.getElementById('board-grid');
    dom.filesTop = document.getElementById('files-top');
    dom.filesBottom = document.getElementById('files-bottom');
    dom.ranksLeft = document.getElementById('ranks-left');
    dom.ranksRight = document.getElementById('ranks-right');

    dom.promoOverlay = document.getElementById('promotion-overlay');
    dom.promoOptions = document.getElementById('promotion-options');
    dom.promoCancel = document.getElementById('promotion-cancel');

    dom.brandMark = document.getElementById('brand-mark');
    dom.statusBanner = document.getElementById('status-banner');
    dom.statusIndicator = document.getElementById('status-indicator');
    dom.statusPrimary = document.getElementById('status-primary');
    dom.statusSecondary = document.getElementById('status-secondary');
    dom.aiBadge = document.getElementById('ai-badge');

    dom.btnModeHvai = document.getElementById('btn-mode-hvai');
    dom.btnModeHvh = document.getElementById('btn-mode-hvh');
    dom.rowColor = document.getElementById('row-color');
    dom.btnColorW = document.getElementById('btn-color-w');
    dom.btnColorB = document.getElementById('btn-color-b');
    dom.rowDifficulty = document.getElementById('row-difficulty');
    dom.btnDiffEasy = document.getElementById('btn-diff-easy');
    dom.btnDiffMedium = document.getElementById('btn-diff-medium');
    dom.btnDiffHard = document.getElementById('btn-diff-hard');
    dom.btnThemeWood = document.getElementById('btn-theme-wood');
    dom.btnThemeGreen = document.getElementById('btn-theme-green');

    dom.capturedBlack = document.getElementById('captured-pieces-black');
    dom.capturedWhite = document.getElementById('captured-pieces-white');
    dom.matBadgeBlack = document.getElementById('mat-badge-black');
    dom.matBadgeWhite = document.getElementById('mat-badge-white');

    dom.moveCount = document.getElementById('move-count');
    dom.historyScroll = document.getElementById('history-scroll');
    dom.historyEmpty = document.getElementById('history-empty');
    dom.historyTable = document.getElementById('history-table');
    dom.historyBody = document.getElementById('history-body');
    dom.historyResult = document.getElementById('history-result');

    dom.btnUndo = document.getElementById('btn-undo');
    dom.btnFlip = document.getElementById('btn-flip');
    dom.btnNewGame = document.getElementById('btn-new-game');
    dom.btnSound = document.getElementById('btn-sound');
  }

  function isHumanTurn() {
    if (uiState.game.getStatus().isGameOver) return false;
    if (uiState.pendingPromotion) return false;
    if (uiState.mode === 'hvh') return true;
    return !uiState.aiThinking && uiState.game.getTurn() === uiState.humanColor;
  }

  function isAiTurn() {
    if (uiState.mode !== 'hvai') return false;
    if (uiState.game.getStatus().isGameOver) return false;
    if (uiState.pendingPromotion) return false;
    return uiState.game.getTurn() !== uiState.humanColor;
  }

  function cancelAi() {
    if (uiState.aiCancelToken) {
      uiState.aiCancelToken.cancelled = true;
      uiState.aiCancelToken = null;
    }
    if (uiState.aiCancelFn) {
      uiState.aiCancelFn();
      uiState.aiCancelFn = null;
    }
    uiState.aiThinking = false;
  }

  function clearSelection() {
    uiState.selectedSq = -1;
    uiState.legalMoves = [];
  }

  function playSoundForResult(result) {
    if (!Audio || !result) return;
    var status = result.status;
    var move = result.move;
    if (status && status.isGameOver) {
      Audio.playMove();
      Audio.playGameOver(status.state === 'checkmate');
    } else if (status && status.inCheck) {
      Audio.playCheck();
    } else if (move && move.promotion) {
      Audio.playPromote();
    } else if (move && (move.flags & (E.FLAG_CASTLE_K | E.FLAG_CASTLE_Q))) {
      Audio.playCastle();
    } else if (move && move.captured) {
      Audio.playCapture();
    } else {
      Audio.playMove();
    }
  }

  function renderCoordinates() {
    var files = uiState.flipped ? FILES.slice().reverse() : FILES;
    var ranks = uiState.flipped ? RANKS.slice().reverse() : RANKS;

    var fileHtml = files.map(function (f) { return '<span>' + f + '</span>'; }).join('');
    var rankHtml = ranks.map(function (r) { return '<span>' + r + '</span>'; }).join('');

    dom.filesTop.innerHTML = fileHtml;
    dom.filesBottom.innerHTML = fileHtml;
    dom.ranksLeft.innerHTML = rankHtml;
    dom.ranksRight.innerHTML = rankHtml;
  }

  function getVisualIndexOrder() {
    var order = [];
    for (var i = 0; i < 64; i++) {
      order.push(uiState.flipped ? (63 - i) : i);
    }
    return order;
  }

  function renderBoard() {
    var state = uiState.game.getState();
    var board = state.board;
    var status = uiState.game.getStatus();
    var lastMove = uiState.game.getLastMove();
    var checkKingSq = status.inCheck ? uiState.game.getKingSquare(state.turn) : -1;
    var canInteract = isHumanTurn();

    var legalMap = {};
    for (var lm = 0; lm < uiState.legalMoves.length; lm++) {
      var m = uiState.legalMoves[lm];
      var isCap = !!m.captured || !!(m.flags & E.FLAG_EP_CAPTURE);
      if (!legalMap[m.to]) {
        legalMap[m.to] = { isCapture: isCap };
      } else if (isCap) {
        legalMap[m.to].isCapture = true;
      }
    }

    var order = getVisualIndexOrder();
    var frag = document.createDocumentFragment();

    for (var vi = 0; vi < 64; vi++) {
      var sq = order[vi];
      var r = sq >> 3;
      var c = sq & 7;
      var isLight = ((r + c) & 1) === 0;
      var piece = board[sq];
      var sqName = E.indexToSquare(sq);

      var cell = document.createElement('div');
      var classes = ['square', isLight ? 'is-light' : 'is-dark'];

      if (lastMove && (sq === lastMove.from || sq === lastMove.to)) {
        classes.push('is-last-move');
      }
      if (sq === uiState.selectedSq) {
        classes.push('is-selected');
      }
      if (sq === checkKingSq) {
        classes.push('is-check');
      }
      if (legalMap[sq]) {
        classes.push(legalMap[sq].isCapture ? 'is-legal-capture' : 'is-legal-target');
      }
      if (piece && canInteract && piece[0] === state.turn) {
        classes.push('is-draggable');
      }

      cell.className = classes.join(' ');
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('data-sq', String(sq));
      cell.setAttribute('data-square', sqName);
      var ariaLabel = sqName;
      if (piece) {
        ariaLabel += ' ' + Pieces.getLabel(piece);
      }
      cell.setAttribute('aria-label', ariaLabel);

      if (piece) {
        var wrap = document.createElement('div');
        wrap.className = 'piece-wrap';
        wrap.setAttribute('data-piece', piece);
        wrap.innerHTML = Pieces.getSvg(piece);
        cell.appendChild(wrap);
      }

      frag.appendChild(cell);
    }

    dom.boardGrid.innerHTML = '';
    dom.boardGrid.appendChild(frag);
  }

  function renderStatus() {
    var status = uiState.game.getStatus();
    var turn = uiState.game.getTurn();
    var fullmove = uiState.game.getState().fullmove;

    dom.statusBanner.classList.remove('is-check', 'is-gameover');
    dom.statusIndicator.classList.remove('is-black', 'is-thinking');
    dom.aiBadge.hidden = true;

    if (turn === 'b') {
      dom.statusIndicator.classList.add('is-black');
    }

    if (status.isGameOver) {
      dom.statusBanner.classList.add('is-gameover');
      dom.statusPrimary.textContent = status.reason;
      dom.statusSecondary.textContent = '共 ' + uiState.game.getHistory().length + ' 步，可点击“新对局”或“悔棋”';
      return;
    }

    if (uiState.aiThinking) {
      dom.statusIndicator.classList.add('is-thinking');
      dom.aiBadge.hidden = false;
      dom.statusPrimary.textContent = 'AI 思考中...';
      var diffObj = AI.DIFFICULTIES[uiState.difficulty] || AI.DIFFICULTIES.medium;
      dom.statusSecondary.textContent = (turn === 'w' ? '白方' : '黑方') + ' · ' + diffObj.label + '（' + diffObj.depth + ' 层）';
      return;
    }

    if (status.inCheck) {
      dom.statusBanner.classList.add('is-check');
      dom.statusPrimary.textContent = (turn === 'w' ? '白方' : '黑方') + '被将军！';
      dom.statusSecondary.textContent = '必须应将 · 第 ' + fullmove + ' 回合';
      return;
    }

    var roleText = '';
    if (uiState.mode === 'hvai') {
      roleText = turn === uiState.humanColor ? '（轮到你）' : '（AI）';
    }
    dom.statusPrimary.textContent = (turn === 'w' ? '白方走棋' : '黑方走棋') + roleText;
    dom.statusSecondary.textContent = '第 ' + fullmove + ' 回合';
  }

  function renderCaptured() {
    var data = uiState.game.getCapturedPieces();

    dom.capturedBlack.innerHTML = data.b.map(function (code) {
      return '<span class="captured-piece-icon" title="' + Pieces.getLabel(code) + '">' +
        Pieces.getSvg(code, { size: 24 }) + '</span>';
    }).join('');

    dom.capturedWhite.innerHTML = data.w.map(function (code) {
      return '<span class="captured-piece-icon" title="' + Pieces.getLabel(code) + '">' +
        Pieces.getSvg(code, { size: 24 }) + '</span>';
    }).join('');

    if (data.diffPoints > 0) {
      dom.matBadgeWhite.hidden = false;
      dom.matBadgeWhite.textContent = '+' + data.diffPoints;
      dom.matBadgeBlack.hidden = true;
    } else if (data.diffPoints < 0) {
      dom.matBadgeBlack.hidden = false;
      dom.matBadgeBlack.textContent = '+' + Math.abs(data.diffPoints);
      dom.matBadgeWhite.hidden = true;
    } else {
      dom.matBadgeWhite.hidden = true;
      dom.matBadgeBlack.hidden = true;
    }
  }

  function renderHistory() {
    var hist = uiState.game.getHistory();
    var pairs = uiState.game.getMovePairs();
    var status = uiState.game.getStatus();

    dom.moveCount.textContent = hist.length + ' 步';

    if (hist.length === 0) {
      dom.historyEmpty.hidden = false;
      dom.historyTable.hidden = true;
      dom.historyBody.innerHTML = '';
      dom.historyResult.hidden = true;
      return;
    }

    dom.historyEmpty.hidden = true;
    dom.historyTable.hidden = false;

    var rowsHtml = '';
    for (var i = 0; i < pairs.length; i++) {
      var p = pairs[i];
      var isLastPair = i === pairs.length - 1;
      var wLatest = isLastPair && p.black === '' && p.white !== '...';
      var bLatest = isLastPair && p.black !== '';

      rowsHtml +=
        '<tr>' +
        '<td class="move-num">' + p.number + '.</td>' +
        '<td class="move-san' + (wLatest ? ' is-latest' : '') + '">' + p.white + '</td>' +
        '<td class="move-san' + (bLatest ? ' is-latest' : '') + '">' + p.black + '</td>' +
        '</tr>';
    }
    dom.historyBody.innerHTML = rowsHtml;

    if (status.isGameOver) {
      dom.historyResult.hidden = false;
      if (status.winner === 'w') dom.historyResult.textContent = '1-0 · 白方胜';
      else if (status.winner === 'b') dom.historyResult.textContent = '0-1 · 黑方胜';
      else dom.historyResult.textContent = '½-½ · 和棋';
    } else {
      dom.historyResult.hidden = true;
    }

    dom.historyScroll.scrollTop = dom.historyScroll.scrollHeight;
  }

  function renderControls() {
    dom.body.setAttribute('data-theme', uiState.theme);

    dom.btnModeHvai.classList.toggle('is-active', uiState.mode === 'hvai');
    dom.btnModeHvh.classList.toggle('is-active', uiState.mode === 'hvh');

    var isHvai = uiState.mode === 'hvai';
    dom.rowColor.classList.toggle('is-disabled', !isHvai);
    dom.rowDifficulty.classList.toggle('is-disabled', !isHvai);
    dom.btnColorW.disabled = !isHvai;
    dom.btnColorB.disabled = !isHvai;
    dom.btnDiffEasy.disabled = !isHvai;
    dom.btnDiffMedium.disabled = !isHvai;
    dom.btnDiffHard.disabled = !isHvai;

    dom.btnColorW.classList.toggle('is-active', uiState.humanColor === 'w');
    dom.btnColorB.classList.toggle('is-active', uiState.humanColor === 'b');

    dom.btnDiffEasy.classList.toggle('is-active', uiState.difficulty === 'easy');
    dom.btnDiffMedium.classList.toggle('is-active', uiState.difficulty === 'medium');
    dom.btnDiffHard.classList.toggle('is-active', uiState.difficulty === 'hard');

    dom.btnThemeWood.classList.toggle('is-active', uiState.theme === 'wood');
    dom.btnThemeGreen.classList.toggle('is-active', uiState.theme === 'green');

    var undoDisabled = !uiState.game.canUndo() && !uiState.pendingPromotion;
    if (
      !undoDisabled &&
      !uiState.pendingPromotion &&
      !uiState.aiThinking &&
      uiState.mode === 'hvai' &&
      uiState.humanColor === 'b' &&
      uiState.game.history.length === 1 &&
      uiState.game.history[0].turn === 'w'
    ) {
      undoDisabled = true;
    }
    dom.btnUndo.disabled = undoDisabled;

    var muted = Audio ? Audio.isMuted() : false;
    dom.btnSound.setAttribute('aria-pressed', String(muted));
    dom.btnSound.textContent = muted ? '音效：关' : '音效：开';
  }

  function renderAll() {
    renderCoordinates();
    renderBoard();
    renderStatus();
    renderCaptured();
    renderHistory();
    renderControls();
  }

  function openPromotionModal(from, to, color) {
    uiState.pendingPromotion = { from: from, to: to, color: color };
    var options = [
      { code: 'q', label: '后' },
      { code: 'r', label: '车' },
      { code: 'b', label: '象' },
      { code: 'n', label: '马' }
    ];
    dom.promoOptions.innerHTML = options.map(function (opt) {
      var full = color + opt.code;
      return (
        '<button type="button" class="promo-btn" data-promo="' + opt.code + '" aria-label="升变为' + opt.label + '">' +
        '<span class="promo-btn-piece">' + Pieces.getSvg(full, { size: 52 }) + '</span>' +
        '<span class="promo-btn-label">' + opt.label + '</span>' +
        '</button>'
      );
    }).join('');
    dom.promoOverlay.hidden = false;
    renderControls();
  }

  function closePromotionModal() {
    uiState.pendingPromotion = null;
    dom.promoOverlay.hidden = true;
    renderControls();
  }

  function executeMove(from, to, promotion) {
    var result = uiState.game.move(from, to, promotion);
    if (!result) return false;
    clearSelection();
    closePromotionModal();
    playSoundForResult(result);
    renderAll();
    maybeTriggerAi();
    return true;
  }

  function tryHumanMove(from, to) {
    if (!isHumanTurn()) return false;
    var legalFrom = uiState.game.getLegalMovesFrom(from);
    var match = null;
    for (var i = 0; i < legalFrom.length; i++) {
      if (legalFrom[i].to === to) {
        match = legalFrom[i];
        break;
      }
    }
    if (!match) return false;

    if (uiState.game.isPromotionMove(from, to)) {
      openPromotionModal(from, to, uiState.game.getTurn());
      return true;
    }

    return executeMove(from, to, null);
  }

  function maybeTriggerAi() {
    if (!isAiTurn() || uiState.aiThinking) return;

    var token = { cancelled: false };
    uiState.aiThinking = true;
    uiState.aiCancelToken = token;
    renderStatus();
    renderBoard();

    uiState.aiCancelFn = AI.chooseMoveAsync(
      uiState.game.getState(),
      {
        difficulty: uiState.difficulty,
        positionCounts: uiState.game.positionCounts
      },
      function (aiRes) {
        if (token.cancelled) return;
        uiState.aiThinking = false;
        uiState.aiCancelToken = null;
        uiState.aiCancelFn = null;

        if (!aiRes || !aiRes.move) {
          renderAll();
          return;
        }
        var m = aiRes.move;
        var res = uiState.game.move(m.from, m.to, m.promotion || null);
        clearSelection();
        if (res) {
          playSoundForResult(res);
        }
        renderAll();
      },
      token
    );
  }

  function handleSquareClick(sq) {
    if (uiState.suppressClick) {
      uiState.suppressClick = false;
      return;
    }
    if (Audio) Audio.unlock();
    if (!isHumanTurn()) return;

    var state = uiState.game.getState();
    var clickedPiece = state.board[sq];

    if (uiState.selectedSq !== -1) {
      if (sq === uiState.selectedSq) {
        clearSelection();
        renderBoard();
        return;
      }
      if (tryHumanMove(uiState.selectedSq, sq)) {
        return;
      }
      if (clickedPiece && clickedPiece[0] === state.turn) {
        uiState.selectedSq = sq;
        uiState.legalMoves = uiState.game.getLegalMovesFrom(sq);
        renderBoard();
        return;
      }
      clearSelection();
      renderBoard();
      return;
    }

    if (clickedPiece && clickedPiece[0] === state.turn) {
      uiState.selectedSq = sq;
      uiState.legalMoves = uiState.game.getLegalMovesFrom(sq);
      renderBoard();
    }
  }

  function getSquareElFromPoint(x, y) {
    var el = document.elementFromPoint(x, y);
    if (!el) return null;
    return el.closest ? el.closest('.square') : null;
  }

  function setDragHoverSq(sq) {
    if (uiState.drag && uiState.drag.hoverSq === sq) return;
    var prev = dom.boardGrid.querySelector('.square.is-drag-over');
    if (prev) prev.classList.remove('is-drag-over');
    if (uiState.drag) uiState.drag.hoverSq = sq;
    if (sq !== -1) {
      var next = dom.boardGrid.querySelector('.square[data-sq="' + sq + '"]');
      if (next) next.classList.add('is-drag-over');
    }
  }

  function cleanupDrag() {
    if (!uiState.drag) return;
    if (uiState.drag.ghostEl && uiState.drag.ghostEl.parentNode) {
      uiState.drag.ghostEl.parentNode.removeChild(uiState.drag.ghostEl);
    }
    var src = dom.boardGrid.querySelector('.square.is-dragging-source');
    if (src) src.classList.remove('is-dragging-source');
    setDragHoverSq(-1);
    uiState.drag = null;
  }

  function onBoardPointerDown(evt) {
    if (evt.button !== undefined && evt.button !== 0) return;
    if (Audio) Audio.unlock();

    var sqEl = evt.target.closest ? evt.target.closest('.square') : null;
    if (!sqEl) return;
    var sq = parseInt(sqEl.getAttribute('data-sq'), 10);
    if (isNaN(sq)) return;

    if (!isHumanTurn()) return;
    var piece = uiState.game.getState().board[sq];
    if (!piece || piece[0] !== uiState.game.getTurn()) return;

    var wasSelected = uiState.selectedSq === sq;
    uiState.selectedSq = sq;
    uiState.legalMoves = uiState.game.getLegalMovesFrom(sq);
    renderBoard();

    uiState.drag = {
      fromSq: sq,
      piece: piece,
      startX: evt.clientX,
      startY: evt.clientY,
      active: false,
      wasSelected: wasSelected,
      ghostEl: null,
      hoverSq: -1,
      pointerId: evt.pointerId
    };
  }

  function onWindowPointerMove(evt) {
    var d = uiState.drag;
    if (!d || evt.pointerId !== d.pointerId) return;

    var dx = evt.clientX - d.startX;
    var dy = evt.clientY - d.startY;
    if (!d.active) {
      if (dx * dx + dy * dy < 36) return;
      d.active = true;
      var srcCell = dom.boardGrid.querySelector('.square[data-sq="' + d.fromSq + '"]');
      if (srcCell) srcCell.classList.add('is-dragging-source');

      var sqRect = srcCell ? srcCell.getBoundingClientRect() : { width: 64 };
      var ghost = document.createElement('div');
      ghost.className = 'drag-ghost';
      ghost.style.width = Math.round(sqRect.width * 0.92) + 'px';
      ghost.style.height = Math.round(sqRect.width * 0.92) + 'px';
      ghost.innerHTML = Pieces.getSvg(d.piece);
      document.body.appendChild(ghost);
      d.ghostEl = ghost;
    }

    if (d.ghostEl) {
      d.ghostEl.style.left = evt.clientX + 'px';
      d.ghostEl.style.top = evt.clientY + 'px';
    }

    var overEl = getSquareElFromPoint(evt.clientX, evt.clientY);
    var overSq = overEl ? parseInt(overEl.getAttribute('data-sq'), 10) : -1;
    setDragHoverSq(isNaN(overSq) ? -1 : overSq);
  }

  function onWindowPointerUp(evt) {
    var d = uiState.drag;
    if (!d || evt.pointerId !== d.pointerId) return;

    var wasActive = d.active;
    var wasSelected = d.wasSelected;
    var fromSq = d.fromSq;
    cleanupDrag();

    uiState.suppressClick = true;
    setTimeout(function () {
      uiState.suppressClick = false;
    }, 0);

    if (!wasActive) {
      if (wasSelected) {
        clearSelection();
        renderBoard();
      }
      return;
    }

    var targetEl = getSquareElFromPoint(evt.clientX, evt.clientY);
    var targetSq = targetEl ? parseInt(targetEl.getAttribute('data-sq'), 10) : -1;
    if (!isNaN(targetSq) && targetSq !== -1 && targetSq !== fromSq) {
      if (tryHumanMove(fromSq, targetSq)) {
        return;
      }
    }
    renderBoard();
  }

  function onUndo() {
    if (Audio) Audio.unlock();
    if (uiState.pendingPromotion) {
      closePromotionModal();
      clearSelection();
      renderBoard();
      return;
    }

    var wasThinking = uiState.aiThinking;
    cancelAi();
    clearSelection();

    if (!uiState.game.canUndo()) {
      renderAll();
      return;
    }

    if (uiState.mode === 'hvh') {
      uiState.game.undo();
    } else {
      // In HvAI, return cleanly to the human player's turn whenever possible
      var hist = uiState.game.history;
      var last = hist[hist.length - 1];
      if (wasThinking || (last && last.turn === uiState.humanColor)) {
        uiState.game.undo();
      } else {
        uiState.game.undo();
        if (uiState.game.canUndo() && uiState.game.getTurn() !== uiState.humanColor) {
          uiState.game.undo();
        }
      }
    }

    renderAll();
    if (uiState.mode === 'hvai' && !uiState.game.canUndo() && uiState.humanColor === 'b') {
      maybeTriggerAi();
    }
  }

  function onNewGame() {
    if (Audio) Audio.unlock();
    cancelAi();
    closePromotionModal();
    clearSelection();
    cleanupDrag();
    uiState.game.reset();
    uiState.flipped = uiState.mode === 'hvai' && uiState.humanColor === 'b';
    renderAll();
    maybeTriggerAi();
  }

  function onFlip() {
    uiState.flipped = !uiState.flipped;
    renderCoordinates();
    renderBoard();
  }

  function onSetMode(mode) {
    if (mode !== 'hvai' && mode !== 'hvh') return;
    if (uiState.mode === mode) return;
    cancelAi();
    closePromotionModal();
    clearSelection();
    uiState.mode = mode;
    renderAll();
    maybeTriggerAi();
  }

  function onSetHumanColor(color) {
    if (color !== 'w' && color !== 'b') return;
    cancelAi();
    closePromotionModal();
    clearSelection();
    uiState.humanColor = color;
    uiState.flipped = uiState.mode === 'hvai' && color === 'b';
    renderAll();
    maybeTriggerAi();
  }

  function onSetDifficulty(diff) {
    if (!AI.DIFFICULTIES[diff]) return;
    uiState.difficulty = diff;
    renderControls();
    renderStatus();
  }

  function onSetTheme(theme) {
    if (theme !== 'wood' && theme !== 'green') return;
    uiState.theme = theme;
    renderControls();
  }

  function onToggleSound() {
    if (!Audio) return;
    Audio.unlock();
    var muted = Audio.toggleMute();
    if (!muted) Audio.playMove();
    renderControls();
  }

  function bindEvents() {
    dom.boardGrid.addEventListener('click', function (evt) {
      var sqEl = evt.target.closest ? evt.target.closest('.square') : null;
      if (!sqEl) return;
      var sq = parseInt(sqEl.getAttribute('data-sq'), 10);
      if (!isNaN(sq)) handleSquareClick(sq);
    });

    dom.boardGrid.addEventListener('pointerdown', onBoardPointerDown);
    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', function () {
      cleanupDrag();
      renderBoard();
    });

    dom.promoOptions.addEventListener('click', function (evt) {
      var btn = evt.target.closest ? evt.target.closest('.promo-btn') : null;
      if (!btn || !uiState.pendingPromotion) return;
      var promo = btn.getAttribute('data-promo');
      executeMove(uiState.pendingPromotion.from, uiState.pendingPromotion.to, promo);
    });

    dom.promoCancel.addEventListener('click', function () {
      closePromotionModal();
      clearSelection();
      renderBoard();
    });

    dom.promoOverlay.addEventListener('click', function (evt) {
      if (evt.target === dom.promoOverlay) {
        closePromotionModal();
        clearSelection();
        renderBoard();
      }
    });

    dom.btnModeHvai.addEventListener('click', function () { onSetMode('hvai'); });
    dom.btnModeHvh.addEventListener('click', function () { onSetMode('hvh'); });
    dom.btnColorW.addEventListener('click', function () { onSetHumanColor('w'); });
    dom.btnColorB.addEventListener('click', function () { onSetHumanColor('b'); });
    dom.btnDiffEasy.addEventListener('click', function () { onSetDifficulty('easy'); });
    dom.btnDiffMedium.addEventListener('click', function () { onSetDifficulty('medium'); });
    dom.btnDiffHard.addEventListener('click', function () { onSetDifficulty('hard'); });
    dom.btnThemeWood.addEventListener('click', function () { onSetTheme('wood'); });
    dom.btnThemeGreen.addEventListener('click', function () { onSetTheme('green'); });

    dom.btnUndo.addEventListener('click', onUndo);
    dom.btnFlip.addEventListener('click', onFlip);
    dom.btnNewGame.addEventListener('click', onNewGame);
    dom.btnSound.addEventListener('click', onToggleSound);

    document.addEventListener('keydown', function (evt) {
      if (evt.key === 'Escape' && uiState.pendingPromotion) {
        closePromotionModal();
        clearSelection();
        renderBoard();
      } else if ((evt.ctrlKey || evt.metaKey) && evt.key.toLowerCase() === 'z') {
        evt.preventDefault();
        onUndo();
      } else if (!evt.ctrlKey && !evt.metaKey && !evt.altKey && evt.key.toLowerCase() === 'f') {
        onFlip();
      }
    });
  }

  function loadPosition(fen) {
    cancelAi();
    closePromotionModal();
    clearSelection();
    cleanupDrag();
    uiState.game.reset(fen);
    renderAll();
  }

  function init() {
    cacheDom();
    uiState.game = new E.ChessGame();
    dom.brandMark.innerHTML = Pieces.getSvg('wn', { size: 28 });
    bindEvents();
    renderAll();
  }

  ChessApp.getGame = function () {
    return uiState.game;
  };

  ChessApp.UI = {
    init: init,
    renderAll: renderAll,
    loadPosition: loadPosition,
    getState: function () {
      return {
        mode: uiState.mode,
        humanColor: uiState.humanColor,
        difficulty: uiState.difficulty,
        theme: uiState.theme,
        flipped: uiState.flipped,
        aiThinking: uiState.aiThinking,
        pendingPromotion: uiState.pendingPromotion ? Object.assign({}, uiState.pendingPromotion) : null
      };
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
