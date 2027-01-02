(function () {
  'use strict';

  var ChessApp = (window.ChessApp = window.ChessApp || {});

  var START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  var FLAG_NONE = 0;
  var FLAG_EP_CAPTURE = 1;
  var FLAG_CASTLE_K = 2;
  var FLAG_CASTLE_Q = 4;
  var FLAG_DOUBLE_PUSH = 8;

  var CASTLE_WK = 1;
  var CASTLE_WQ = 2;
  var CASTLE_BK = 4;
  var CASTLE_BQ = 8;

  var MATERIAL_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };
  var STANDARD_POINTS = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  var SORT_ORDER = { q: 5, r: 4, b: 3, n: 2, p: 1, k: 0 };

  var FILES = 'abcdefgh';
  var RANKS = '87654321';

  // Castling rights mask cleared when a piece moves from or is captured on a square
  var CASTLE_MASK = new Array(64);
  for (var ci = 0; ci < 64; ci++) CASTLE_MASK[ci] = 15;
  CASTLE_MASK[0] = ~CASTLE_BQ & 15;  // a8
  CASTLE_MASK[4] = ~(CASTLE_BK | CASTLE_BQ) & 15; // e8
  CASTLE_MASK[7] = ~CASTLE_BK & 15;  // h8
  CASTLE_MASK[56] = ~CASTLE_WQ & 15; // a1
  CASTLE_MASK[60] = ~(CASTLE_WK | CASTLE_WQ) & 15; // e1
  CASTLE_MASK[63] = ~CASTLE_WK & 15; // h1

  var KNIGHT_DELTAS = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1]
  ];
  var BISHOP_DELTAS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  var ROOK_DELTAS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  var QUEEN_DELTAS = BISHOP_DELTAS.concat(ROOK_DELTAS);
  var KING_DELTAS = QUEEN_DELTAS;
  var PROMO_PIECES = ['q', 'r', 'b', 'n'];

  var FEN_TO_PIECE = {
    P: 'wp', N: 'wn', B: 'wb', R: 'wr', Q: 'wq', K: 'wk',
    p: 'bp', n: 'bn', b: 'bb', r: 'br', q: 'bq', k: 'bk'
  };
  var PIECE_TO_FEN = {
    wp: 'P', wn: 'N', wb: 'B', wr: 'R', wq: 'Q', wk: 'K',
    bp: 'p', bn: 'n', bb: 'b', br: 'r', bq: 'q', bk: 'k'
  };

  function oppositeColor(color) {
    return color === 'w' ? 'b' : 'w';
  }

  function indexToSquare(idx) {
    if (idx < 0 || idx > 63 || (idx | 0) !== idx) return '';
    return FILES[idx & 7] + RANKS[idx >> 3];
  }

  function squareToIndex(sq) {
    if (typeof sq === 'number') {
      return sq >= 0 && sq <= 63 ? sq : -1;
    }
    if (typeof sq !== 'string' || sq.length !== 2) return -1;
    var f = FILES.indexOf(sq[0]);
    var r = RANKS.indexOf(sq[1]);
    if (f === -1 || r === -1) return -1;
    return (r << 3) | f;
  }

  function boardToPlacement(board) {
    var rows = [];
    for (var r = 0; r < 8; r++) {
      var empty = 0;
      var line = '';
      for (var c = 0; c < 8; c++) {
        var p = board[(r << 3) | c];
        if (!p) {
          empty++;
        } else {
          if (empty > 0) {
            line += empty;
            empty = 0;
          }
          line += PIECE_TO_FEN[p];
        }
      }
      if (empty > 0) line += empty;
      rows.push(line);
    }
    return rows.join('/');
  }

  function castlingToStr(castling) {
    var s = '';
    if (castling & CASTLE_WK) s += 'K';
    if (castling & CASTLE_WQ) s += 'Q';
    if (castling & CASTLE_BK) s += 'k';
    if (castling & CASTLE_BQ) s += 'q';
    return s || '-';
  }

  function parseFen(fen) {
    if (typeof fen !== 'string') throw new Error('Invalid FEN: must be a string');
    var parts = fen.trim().split(/\s+/);
    if (parts.length < 4) throw new Error('Invalid FEN: expected at least 4 fields');

    var placement = parts[0];
    var ranks = placement.split('/');
    if (ranks.length !== 8) throw new Error('Invalid FEN: expected 8 ranks');

    var board = new Array(64);
    for (var i = 0; i < 64; i++) board[i] = null;

    var kingPos = { w: -1, b: -1 };
    for (var r = 0; r < 8; r++) {
      var rankStr = ranks[r];
      var col = 0;
      for (var j = 0; j < rankStr.length; j++) {
        var ch = rankStr[j];
        if (ch >= '1' && ch <= '8') {
          col += parseInt(ch, 10);
        } else if (FEN_TO_PIECE[ch]) {
          if (col > 7) throw new Error('Invalid FEN: rank overflow at rank ' + (8 - r));
          var piece = FEN_TO_PIECE[ch];
          var idx = (r << 3) | col;
          board[idx] = piece;
          if (piece === 'wk') {
            if (kingPos.w !== -1) throw new Error('Invalid FEN: multiple white kings');
            kingPos.w = idx;
          } else if (piece === 'bk') {
            if (kingPos.b !== -1) throw new Error('Invalid FEN: multiple black kings');
            kingPos.b = idx;
          }
          col++;
        } else {
          throw new Error('Invalid FEN: unknown symbol "' + ch + '"');
        }
      }
      if (col !== 8) throw new Error('Invalid FEN: incomplete rank ' + (8 - r));
    }

    if (kingPos.w === -1 || kingPos.b === -1) {
      throw new Error('Invalid FEN: missing king');
    }

    var turn = parts[1];
    if (turn !== 'w' && turn !== 'b') {
      throw new Error('Invalid FEN: invalid active color "' + turn + '"');
    }

    var castling = 0;
    var castleStr = parts[2];
    if (castleStr !== '-') {
      for (var k = 0; k < castleStr.length; k++) {
        var cc = castleStr[k];
        if (cc === 'K') castling |= CASTLE_WK;
        else if (cc === 'Q') castling |= CASTLE_WQ;
        else if (cc === 'k') castling |= CASTLE_BK;
        else if (cc === 'q') castling |= CASTLE_BQ;
        else throw new Error('Invalid FEN: invalid castling symbol "' + cc + '"');
      }
    }

    // Sanitize impossible castling rights if king/rook not on home square
    if (board[60] !== 'wk') castling &= ~(CASTLE_WK | CASTLE_WQ);
    if (board[63] !== 'wr') castling &= ~CASTLE_WK;
    if (board[56] !== 'wr') castling &= ~CASTLE_WQ;
    if (board[4] !== 'bk') castling &= ~(CASTLE_BK | CASTLE_BQ);
    if (board[7] !== 'br') castling &= ~CASTLE_BK;
    if (board[0] !== 'br') castling &= ~CASTLE_BQ;

    var epSquare = -1;
    if (parts[3] !== '-') {
      epSquare = squareToIndex(parts[3]);
      if (epSquare === -1) throw new Error('Invalid FEN: invalid en passant square "' + parts[3] + '"');
    }

    var halfmove = parts.length >= 5 ? parseInt(parts[4], 10) : 0;
    var fullmove = parts.length >= 6 ? parseInt(parts[5], 10) : 1;
    if (isNaN(halfmove) || halfmove < 0) halfmove = 0;
    if (isNaN(fullmove) || fullmove < 1) fullmove = 1;

    var state = {
      board: board,
      turn: turn,
      castling: castling,
      epSquare: epSquare,
      halfmove: halfmove,
      fullmove: fullmove,
      kingPos: kingPos,
      hash: ''
    };
    state.hash = computePositionKey(state);
    return state;
  }

  function createState(fen) {
    return parseFen(fen || START_FEN);
  }

  function cloneState(state) {
    return {
      board: state.board.slice(),
      turn: state.turn,
      castling: state.castling,
      epSquare: state.epSquare,
      halfmove: state.halfmove,
      fullmove: state.fullmove,
      kingPos: { w: state.kingPos.w, b: state.kingPos.b },
      hash: state.hash
    };
  }

  function stateToFen(state) {
    var ep = state.epSquare >= 0 ? indexToSquare(state.epSquare) : '-';
    return (
      boardToPlacement(state.board) + ' ' +
      state.turn + ' ' +
      castlingToStr(state.castling) + ' ' +
      ep + ' ' +
      state.halfmove + ' ' +
      state.fullmove
    );
  }

  function isSquareAttacked(state, sq, byColor) {
    var board = state.board;
    var r = sq >> 3;
    var c = sq & 7;
    var i, nr, nc, p, d;

    // Pawn attacks
    var pawnPiece = byColor + 'p';
    // White pawns attack from row+1 (south) to row (north); Black pawns attack from row-1 (north) to row (south)
    var pawnRow = byColor === 'w' ? r + 1 : r - 1;
    if (pawnRow >= 0 && pawnRow < 8) {
      if (c > 0 && board[(pawnRow << 3) | (c - 1)] === pawnPiece) return true;
      if (c < 7 && board[(pawnRow << 3) | (c + 1)] === pawnPiece) return true;
    }

    // Knight attacks
    var knightPiece = byColor + 'n';
    for (i = 0; i < 8; i++) {
      d = KNIGHT_DELTAS[i];
      nr = r + d[0];
      nc = c + d[1];
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        if (board[(nr << 3) | nc] === knightPiece) return true;
      }
    }

    // King attacks
    var kingPiece = byColor + 'k';
    for (i = 0; i < 8; i++) {
      d = KING_DELTAS[i];
      nr = r + d[0];
      nc = c + d[1];
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        if (board[(nr << 3) | nc] === kingPiece) return true;
      }
    }

    // Diagonal sliders (bishop / queen)
    var bishopPiece = byColor + 'b';
    var queenPiece = byColor + 'q';
    for (i = 0; i < 4; i++) {
      d = BISHOP_DELTAS[i];
      nr = r + d[0];
      nc = c + d[1];
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        p = board[(nr << 3) | nc];
        if (p) {
          if (p === bishopPiece || p === queenPiece) return true;
          break;
        }
        nr += d[0];
        nc += d[1];
      }
    }

    // Orthogonal sliders (rook / queen)
    var rookPiece = byColor + 'r';
    for (i = 0; i < 4; i++) {
      d = ROOK_DELTAS[i];
      nr = r + d[0];
      nc = c + d[1];
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        p = board[(nr << 3) | nc];
        if (p) {
          if (p === rookPiece || p === queenPiece) return true;
          break;
        }
        nr += d[0];
        nc += d[1];
      }
    }

    return false;
  }

  function isInCheck(state, color) {
    var c = color || state.turn;
    return isSquareAttacked(state, state.kingPos[c], oppositeColor(c));
  }

  function makeMoveFast(state, move) {
    var board = state.board;
    var from = move.from;
    var to = move.to;
    var piece = move.piece;
    var color = piece[0];
    var type = piece[1];
    var flags = move.flags || 0;

    var undo = {
      capturedSquare: to,
      capturedPiece: board[to],
      prevCastling: state.castling,
      prevEpSquare: state.epSquare,
      prevHalfmove: state.halfmove,
      prevFullmove: state.fullmove,
      prevKingPos: state.kingPos[color],
      prevHash: state.hash,
      rookFrom: -1,
      rookTo: -1
    };

    board[from] = null;

    if (flags & FLAG_EP_CAPTURE) {
      var capSq = color === 'w' ? to + 8 : to - 8;
      undo.capturedSquare = capSq;
      undo.capturedPiece = board[capSq];
      board[capSq] = null;
    }

    board[to] = move.promotion ? color + move.promotion : piece;

    if (type === 'k') {
      state.kingPos[color] = to;
      if (flags & FLAG_CASTLE_K) {
        var krFrom = color === 'w' ? 63 : 7;
        var krTo = color === 'w' ? 61 : 5;
        board[krTo] = board[krFrom];
        board[krFrom] = null;
        undo.rookFrom = krFrom;
        undo.rookTo = krTo;
      } else if (flags & FLAG_CASTLE_Q) {
        var qrFrom = color === 'w' ? 56 : 0;
        var qrTo = color === 'w' ? 59 : 3;
        board[qrTo] = board[qrFrom];
        board[qrFrom] = null;
        undo.rookFrom = qrFrom;
        undo.rookTo = qrTo;
      }
    }

    // Update castling rights when king/rook moves or a rook is captured on its corner
    state.castling &= CASTLE_MASK[from] & CASTLE_MASK[to];

    // Update en passant square
    if (flags & FLAG_DOUBLE_PUSH) {
      state.epSquare = color === 'w' ? to + 8 : to - 8;
    } else {
      state.epSquare = -1;
    }

    // Update halfmove clock & fullmove number
    if (type === 'p' || move.captured) {
      state.halfmove = 0;
    } else {
      state.halfmove++;
    }
    if (color === 'b') {
      state.fullmove++;
    }

    state.turn = oppositeColor(color);
    return undo;
  }

  function unmakeMoveFast(state, move, undo) {
    var board = state.board;
    var color = move.piece[0];

    state.turn = color;
    state.castling = undo.prevCastling;
    state.epSquare = undo.prevEpSquare;
    state.halfmove = undo.prevHalfmove;
    state.fullmove = undo.prevFullmove;
    state.kingPos[color] = undo.prevKingPos;
    state.hash = undo.prevHash;

    if (undo.rookFrom !== -1) {
      board[undo.rookFrom] = board[undo.rookTo];
      board[undo.rookTo] = null;
    }

    board[move.from] = move.piece;
    if (move.flags & FLAG_EP_CAPTURE) {
      board[move.to] = null;
      board[undo.capturedSquare] = undo.capturedPiece;
    } else {
      board[move.to] = undo.capturedPiece;
    }
  }

  function pushPawnMove(moves, from, to, piece, captured, flags, onlyCaptures) {
    var toRow = to >> 3;
    if (toRow === 0 || toRow === 7) {
      for (var i = 0; i < 4; i++) {
        moves.push({
          from: from,
          to: to,
          piece: piece,
          captured: captured,
          promotion: PROMO_PIECES[i],
          flags: flags
        });
      }
    } else if (!onlyCaptures || captured) {
      moves.push({
        from: from,
        to: to,
        piece: piece,
        captured: captured,
        promotion: null,
        flags: flags
      });
    }
  }

  function generatePseudoMoves(state, onlyCaptures, fromFilter) {
    var board = state.board;
    var color = state.turn;
    var enemy = oppositeColor(color);
    var moves = [];

    var startIdx = fromFilter !== undefined && fromFilter !== null ? fromFilter : 0;
    var endIdx = fromFilter !== undefined && fromFilter !== null ? fromFilter + 1 : 64;

    for (var idx = startIdx; idx < endIdx; idx++) {
      var piece = board[idx];
      if (!piece || piece[0] !== color) continue;

      var type = piece[1];
      var r = idx >> 3;
      var c = idx & 7;
      var i, d, nr, nc, targetIdx, target;

      if (type === 'p') {
        var dir = color === 'w' ? -1 : 1;
        var startRow = color === 'w' ? 6 : 1;
        var nextRow = r + dir;

        // Forward moves (always check promotion even when onlyCaptures is true)
        if (nextRow >= 0 && nextRow < 8) {
          var oneStep = (nextRow << 3) | c;
          if (!board[oneStep]) {
            var isPromoRow = nextRow === 0 || nextRow === 7;
            if (!onlyCaptures || isPromoRow) {
              pushPawnMove(moves, idx, oneStep, piece, null, FLAG_NONE, onlyCaptures);
            }
            if (!onlyCaptures && r === startRow) {
              var twoStep = ((r + dir * 2) << 3) | c;
              if (!board[twoStep]) {
                moves.push({
                  from: idx,
                  to: twoStep,
                  piece: piece,
                  captured: null,
                  promotion: null,
                  flags: FLAG_DOUBLE_PUSH
                });
              }
            }
          }

          // Diagonal captures & en passant
          for (var dc = -1; dc <= 1; dc += 2) {
            nc = c + dc;
            if (nc < 0 || nc > 7) continue;
            targetIdx = (nextRow << 3) | nc;
            target = board[targetIdx];
            if (target && target[0] === enemy) {
              pushPawnMove(moves, idx, targetIdx, piece, target, FLAG_NONE, onlyCaptures);
            } else if (targetIdx === state.epSquare) {
              var epCapIdx = color === 'w' ? targetIdx + 8 : targetIdx - 8;
              var epCapPiece = board[epCapIdx];
              if (epCapPiece === enemy + 'p') {
                moves.push({
                  from: idx,
                  to: targetIdx,
                  piece: piece,
                  captured: epCapPiece,
                  promotion: null,
                  flags: FLAG_EP_CAPTURE
                });
              }
            }
          }
        }
      } else if (type === 'n') {
        for (i = 0; i < 8; i++) {
          d = KNIGHT_DELTAS[i];
          nr = r + d[0];
          nc = c + d[1];
          if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
          targetIdx = (nr << 3) | nc;
          target = board[targetIdx];
          if (target && target[0] === color) continue;
          if (onlyCaptures && !target) continue;
          moves.push({
            from: idx,
            to: targetIdx,
            piece: piece,
            captured: target || null,
            promotion: null,
            flags: FLAG_NONE
          });
        }
      } else if (type === 'b' || type === 'r' || type === 'q') {
        var deltas = type === 'b' ? BISHOP_DELTAS : type === 'r' ? ROOK_DELTAS : QUEEN_DELTAS;
        for (i = 0; i < deltas.length; i++) {
          d = deltas[i];
          nr = r + d[0];
          nc = c + d[1];
          while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
            targetIdx = (nr << 3) | nc;
            target = board[targetIdx];
            if (!target) {
              if (!onlyCaptures) {
                moves.push({
                  from: idx,
                  to: targetIdx,
                  piece: piece,
                  captured: null,
                  promotion: null,
                  flags: FLAG_NONE
                });
              }
            } else {
              if (target[0] === enemy) {
                moves.push({
                  from: idx,
                  to: targetIdx,
                  piece: piece,
                  captured: target,
                  promotion: null,
                  flags: FLAG_NONE
                });
              }
              break;
            }
            nr += d[0];
            nc += d[1];
          }
        }
      } else if (type === 'k') {
        for (i = 0; i < 8; i++) {
          d = KING_DELTAS[i];
          nr = r + d[0];
          nc = c + d[1];
          if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
          targetIdx = (nr << 3) | nc;
          target = board[targetIdx];
          if (target && target[0] === color) continue;
          if (onlyCaptures && !target) continue;
          moves.push({
            from: idx,
            to: targetIdx,
            piece: piece,
            captured: target || null,
            promotion: null,
            flags: FLAG_NONE
          });
        }

        // Castling (only when not requesting captures only)
        if (!onlyCaptures) {
          if (color === 'w' && idx === 60) {
            if (
              (state.castling & CASTLE_WK) &&
              board[63] === 'wr' &&
              !board[61] && !board[62] &&
              !isSquareAttacked(state, 60, 'b') &&
              !isSquareAttacked(state, 61, 'b') &&
              !isSquareAttacked(state, 62, 'b')
            ) {
              moves.push({
                from: 60,
                to: 62,
                piece: 'wk',
                captured: null,
                promotion: null,
                flags: FLAG_CASTLE_K
              });
            }
            if (
              (state.castling & CASTLE_WQ) &&
              board[56] === 'wr' &&
              !board[59] && !board[58] && !board[57] &&
              !isSquareAttacked(state, 60, 'b') &&
              !isSquareAttacked(state, 59, 'b') &&
              !isSquareAttacked(state, 58, 'b')
            ) {
              moves.push({
                from: 60,
                to: 58,
                piece: 'wk',
                captured: null,
                promotion: null,
                flags: FLAG_CASTLE_Q
              });
            }
          } else if (color === 'b' && idx === 4) {
            if (
              (state.castling & CASTLE_BK) &&
              board[7] === 'br' &&
              !board[5] && !board[6] &&
              !isSquareAttacked(state, 4, 'w') &&
              !isSquareAttacked(state, 5, 'w') &&
              !isSquareAttacked(state, 6, 'w')
            ) {
              moves.push({
                from: 4,
                to: 6,
                piece: 'bk',
                captured: null,
                promotion: null,
                flags: FLAG_CASTLE_K
              });
            }
            if (
              (state.castling & CASTLE_BQ) &&
              board[0] === 'br' &&
              !board[3] && !board[2] && !board[1] &&
              !isSquareAttacked(state, 4, 'w') &&
              !isSquareAttacked(state, 3, 'w') &&
              !isSquareAttacked(state, 2, 'w')
            ) {
              moves.push({
                from: 4,
                to: 2,
                piece: 'bk',
                captured: null,
                promotion: null,
                flags: FLAG_CASTLE_Q
              });
            }
          }
        }
      }
    }

    return moves;
  }

  function generateLegalMoves(state, onlyCaptures) {
    var color = state.turn;
    var pseudo = generatePseudoMoves(state, !!onlyCaptures, null);
    var legal = [];
    for (var i = 0; i < pseudo.length; i++) {
      var m = pseudo[i];
      var undo = makeMoveFast(state, m);
      var illegal = isInCheck(state, color);
      unmakeMoveFast(state, m, undo);
      if (!illegal) {
        legal.push(m);
      }
    }
    return legal;
  }

  function generateLegalMovesFrom(state, fromIdx) {
    var idx = squareToIndex(fromIdx);
    if (idx === -1) return [];
    var piece = state.board[idx];
    if (!piece || piece[0] !== state.turn) return [];

    var color = state.turn;
    var pseudo = generatePseudoMoves(state, false, idx);
    var legal = [];
    for (var i = 0; i < pseudo.length; i++) {
      var m = pseudo[i];
      var undo = makeMoveFast(state, m);
      var illegal = isInCheck(state, color);
      unmakeMoveFast(state, m, undo);
      if (!illegal) legal.push(m);
    }
    return legal;
  }

  function hasLegalEnPassant(state) {
    if (state.epSquare < 0) return false;
    var color = state.turn;
    var epSq = state.epSquare;
    var epRow = epSq >> 3;
    var epCol = epSq & 7;
    var srcRow = color === 'w' ? epRow + 1 : epRow - 1;
    if (srcRow < 0 || srcRow > 7) return false;
    var myPawn = color + 'p';
    var enemyPawn = oppositeColor(color) + 'p';
    var capSq = color === 'w' ? epSq + 8 : epSq - 8;
    if (state.board[capSq] !== enemyPawn) return false;

    for (var dc = -1; dc <= 1; dc += 2) {
      var c = epCol + dc;
      if (c < 0 || c > 7) continue;
      var from = (srcRow << 3) | c;
      if (state.board[from] !== myPawn) continue;
      var m = {
        from: from,
        to: epSq,
        piece: myPawn,
        captured: enemyPawn,
        promotion: null,
        flags: FLAG_EP_CAPTURE
      };
      var undo = makeMoveFast(state, m);
      var legal = !isInCheck(state, color);
      unmakeMoveFast(state, m, undo);
      if (legal) return true;
    }
    return false;
  }

  function computePositionKey(state) {
    var ep = hasLegalEnPassant(state) ? indexToSquare(state.epSquare) : '-';
    return (
      boardToPlacement(state.board) + ' ' +
      state.turn + ' ' +
      castlingToStr(state.castling) + ' ' +
      ep
    );
  }

  function isInsufficientMaterial(state) {
    var board = state.board;
    var bishops = [];
    var knights = 0;

    for (var i = 0; i < 64; i++) {
      var p = board[i];
      if (!p) continue;
      var t = p[1];
      if (t === 'p' || t === 'r' || t === 'q') return false;
      if (t === 'n') {
        knights++;
        if (knights > 1) return false;
      } else if (t === 'b') {
        var sqColor = ((i >> 3) + (i & 7)) & 1;
        bishops.push({ color: p[0], sqColor: sqColor });
      }
    }

    var minorTotal = knights + bishops.length;
    if (minorTotal <= 1) return true; // K vs K, K+B vs K, K+N vs K
    if (knights > 0 && bishops.length > 0) return false; // K+B+N vs K or K+B vs K+N
    // Only bishops remain (>= 2)
    var firstColor = bishops[0].sqColor;
    for (var b = 1; b < bishops.length; b++) {
      if (bishops[b].sqColor !== firstColor) return false;
    }
    return true; // All bishops on same square color
  }

  function formatSan(state, move, legalMoves) {
    if (move.flags & FLAG_CASTLE_K) {
      return appendCheckSuffix(state, move, 'O-O');
    }
    if (move.flags & FLAG_CASTLE_Q) {
      return appendCheckSuffix(state, move, 'O-O-O');
    }

    var type = move.piece[1];
    var fromSq = indexToSquare(move.from);
    var toSq = indexToSquare(move.to);
    var san = '';

    if (type === 'p') {
      if (move.captured) {
        san += fromSq[0] + 'x';
      }
      san += toSq;
      if (move.promotion) {
        san += '=' + move.promotion.toUpperCase();
      }
    } else {
      san += type.toUpperCase();
      var candidates = legalMoves || generateLegalMoves(state, false);
      var sameFile = false;
      var sameRank = false;
      var conflict = false;

      for (var i = 0; i < candidates.length; i++) {
        var other = candidates[i];
        if (other.from === move.from) continue;
        if (other.to === move.to && other.piece === move.piece) {
          conflict = true;
          if ((other.from & 7) === (move.from & 7)) sameFile = true;
          if ((other.from >> 3) === (move.from >> 3)) sameRank = true;
        }
      }

      if (conflict) {
        if (!sameFile) {
          san += fromSq[0];
        } else if (!sameRank) {
          san += fromSq[1];
        } else {
          san += fromSq;
        }
      }

      if (move.captured) san += 'x';
      san += toSq;
    }

    return appendCheckSuffix(state, move, san);
  }

  function appendCheckSuffix(state, move, baseSan) {
    var undo = makeMoveFast(state, move);
    var enemyChecked = isInCheck(state, state.turn);
    var suffix = '';
    if (enemyChecked) {
      var responses = generateLegalMoves(state, false);
      suffix = responses.length === 0 ? '#' : '+';
    }
    unmakeMoveFast(state, move, undo);
    return baseSan + suffix;
  }

  function moveToUci(move) {
    return (
      indexToSquare(move.from) +
      indexToSquare(move.to) +
      (move.promotion ? move.promotion : '')
    );
  }

  function perft(state, depth) {
    if (depth === 0) return 1;
    var moves = generateLegalMoves(state, false);
    if (depth === 1) return moves.length;
    var nodes = 0;
    for (var i = 0; i < moves.length; i++) {
      var undo = makeMoveFast(state, moves[i]);
      nodes += perft(state, depth - 1);
      unmakeMoveFast(state, moves[i], undo);
    }
    return nodes;
  }

  function perftDivide(state, depth) {
    var result = {};
    var moves = generateLegalMoves(state, false);
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      var undo = makeMoveFast(state, m);
      result[moveToUci(m)] = depth <= 1 ? 1 : perft(state, depth - 1);
      unmakeMoveFast(state, m, undo);
    }
    return result;
  }

  function evaluateBoardStatus(state, positionCounts) {
    var legal = generateLegalMoves(state, false);
    var inCheck = isInCheck(state, state.turn);

    if (legal.length === 0) {
      if (inCheck) {
        var winner = oppositeColor(state.turn);
        return {
          state: 'checkmate',
          isGameOver: true,
          winner: winner,
          inCheck: true,
          reason: winner === 'w' ? '将死 — 白方胜' : '将死 — 黑方胜'
        };
      }
      return {
        state: 'stalemate',
        isGameOver: true,
        winner: null,
        inCheck: false,
        reason: '逼和 — 无子可动'
      };
    }

    if (isInsufficientMaterial(state)) {
      return {
        state: 'draw_insufficient',
        isGameOver: true,
        winner: null,
        inCheck: inCheck,
        reason: '和棋 — 子力不足'
      };
    }

    if (state.halfmove >= 100) {
      return {
        state: 'draw_fifty',
        isGameOver: true,
        winner: null,
        inCheck: inCheck,
        reason: '和棋 — 五十回合规则'
      };
    }

    if (positionCounts) {
      var key = state.hash || computePositionKey(state);
      if ((positionCounts.get(key) || 0) >= 3) {
        return {
          state: 'draw_threefold',
          isGameOver: true,
          winner: null,
          inCheck: inCheck,
          reason: '和棋 — 三次重复局面'
        };
      }
    }

    return {
      state: inCheck ? 'check' : 'playing',
      isGameOver: false,
      winner: null,
      inCheck: inCheck,
      reason: inCheck
        ? (state.turn === 'w' ? '白方被将军' : '黑方被将军')
        : (state.turn === 'w' ? '白方走棋' : '黑方走棋')
    };
  }

  function ChessGame(fen) {
    this.initialFen = fen || START_FEN;
    this.state = null;
    this.history = [];
    this.positionCounts = new Map();
    this.reset(this.initialFen);
  }

  ChessGame.prototype.reset = function (fen) {
    this.initialFen = fen || START_FEN;
    this.state = createState(this.initialFen);
    this.history = [];
    this.positionCounts = new Map();
    this.positionCounts.set(this.state.hash, 1);
  };

  ChessGame.prototype.getState = function () {
    return this.state;
  };

  ChessGame.prototype.getTurn = function () {
    return this.state.turn;
  };

  ChessGame.prototype.getFen = function () {
    return stateToFen(this.state);
  };

  ChessGame.prototype.getLegalMoves = function () {
    return generateLegalMoves(this.state, false);
  };

  ChessGame.prototype.getLegalMovesFrom = function (from) {
    return generateLegalMovesFrom(this.state, from);
  };

  ChessGame.prototype.getKingSquare = function (color) {
    return this.state.kingPos[color || this.state.turn];
  };

  ChessGame.prototype.isInCheck = function (color) {
    return isInCheck(this.state, color || this.state.turn);
  };

  ChessGame.prototype.isPromotionMove = function (from, to) {
    var fromIdx = squareToIndex(from);
    var toIdx = squareToIndex(to);
    if (fromIdx === -1 || toIdx === -1) return false;
    var legal = generateLegalMovesFrom(this.state, fromIdx);
    for (var i = 0; i < legal.length; i++) {
      if (legal[i].to === toIdx && legal[i].promotion) return true;
    }
    return false;
  };

  ChessGame.prototype.move = function (from, to, promotion) {
    var fromIdx = squareToIndex(from);
    var toIdx = squareToIndex(to);
    if (fromIdx === -1 || toIdx === -1) return null;

    var legal = generateLegalMoves(this.state, false);
    var wantedPromo = promotion ? promotion.toLowerCase() : null;
    var chosen = null;

    for (var i = 0; i < legal.length; i++) {
      var m = legal[i];
      if (m.from === fromIdx && m.to === toIdx) {
        if (m.promotion) {
          if (m.promotion === (wantedPromo || 'q')) {
            chosen = m;
            break;
          }
        } else {
          chosen = m;
          break;
        }
      }
    }

    if (!chosen) return null;

    var prevKey = this.state.hash;
    var movingTurn = this.state.turn;
    var moveNumber = this.state.fullmove;
    var san = formatSan(this.state, chosen, legal);
    var undoInfo = makeMoveFast(this.state, chosen);
    var newKey = computePositionKey(this.state);
    this.state.hash = newKey;

    var moveCopy = {
      from: chosen.from,
      to: chosen.to,
      piece: chosen.piece,
      captured: chosen.captured,
      promotion: chosen.promotion,
      flags: chosen.flags,
      san: san
    };

    this.positionCounts.set(newKey, (this.positionCounts.get(newKey) || 0) + 1);

    var entry = {
      move: moveCopy,
      undoInfo: undoInfo,
      san: san,
      turn: movingTurn,
      moveNumber: moveNumber,
      prevKey: prevKey,
      newKey: newKey,
      fenAfter: stateToFen(this.state)
    };
    this.history.push(entry);

    var status = this.getStatus();
    return {
      move: moveCopy,
      san: san,
      captured: moveCopy.captured,
      isCheck: status.inCheck,
      status: status
    };
  };

  ChessGame.prototype.undo = function () {
    if (this.history.length === 0) return null;
    var entry = this.history.pop();
    var count = this.positionCounts.get(entry.newKey) || 0;
    if (count <= 1) {
      this.positionCounts.delete(entry.newKey);
    } else {
      this.positionCounts.set(entry.newKey, count - 1);
    }
    unmakeMoveFast(this.state, entry.move, entry.undoInfo);
    return entry;
  };

  ChessGame.prototype.canUndo = function () {
    return this.history.length > 0;
  };

  ChessGame.prototype.getLastMove = function () {
    if (this.history.length === 0) return null;
    return this.history[this.history.length - 1].move;
  };

  ChessGame.prototype.getHistory = function () {
    return this.history.map(function (h) {
      return {
        san: h.san,
        move: h.move,
        fenAfter: h.fenAfter,
        turn: h.turn,
        moveNumber: h.moveNumber
      };
    });
  };

  ChessGame.prototype.getMovePairs = function () {
    var pairs = [];
    for (var i = 0; i < this.history.length; i++) {
      var h = this.history[i];
      if (h.turn === 'w') {
        pairs.push({ number: h.moveNumber, white: h.san, black: '' });
      } else {
        if (pairs.length === 0 || pairs[pairs.length - 1].black !== '') {
          pairs.push({ number: h.moveNumber, white: '...', black: h.san });
        } else {
          pairs[pairs.length - 1].black = h.san;
        }
      }
    }
    return pairs;
  };

  ChessGame.prototype.getCapturedPieces = function () {
    var capturedByWhite = [];
    var capturedByBlack = [];
    for (var i = 0; i < this.history.length; i++) {
      var m = this.history[i].move;
      if (m.captured) {
        if (m.piece[0] === 'w') {
          capturedByWhite.push(m.captured);
        } else {
          capturedByBlack.push(m.captured);
        }
      }
    }

    var sortPieces = function (a, b) {
      return SORT_ORDER[b[1]] - SORT_ORDER[a[1]];
    };
    capturedByWhite.sort(sortPieces);
    capturedByBlack.sort(sortPieces);

    var pointsWhite = 0;
    var pointsBlack = 0;
    var cpWhite = 0;
    var cpBlack = 0;
    var board = this.state.board;
    for (var sq = 0; sq < 64; sq++) {
      var p = board[sq];
      if (!p) continue;
      var t = p[1];
      if (p[0] === 'w') {
        pointsWhite += STANDARD_POINTS[t];
        if (t !== 'k') cpWhite += MATERIAL_VALUES[t];
      } else {
        pointsBlack += STANDARD_POINTS[t];
        if (t !== 'k') cpBlack += MATERIAL_VALUES[t];
      }
    }

    return {
      w: capturedByWhite,
      b: capturedByBlack,
      pointsWhite: pointsWhite,
      pointsBlack: pointsBlack,
      diffPoints: pointsWhite - pointsBlack,
      diffCentipawns: cpWhite - cpBlack
    };
  };

  ChessGame.prototype.getStatus = function () {
    return evaluateBoardStatus(this.state, this.positionCounts);
  };

  ChessApp.Engine = {
    START_FEN: START_FEN,
    FLAG_NONE: FLAG_NONE,
    FLAG_EP_CAPTURE: FLAG_EP_CAPTURE,
    FLAG_CASTLE_K: FLAG_CASTLE_K,
    FLAG_CASTLE_Q: FLAG_CASTLE_Q,
    FLAG_DOUBLE_PUSH: FLAG_DOUBLE_PUSH,
    CASTLE_WK: CASTLE_WK,
    CASTLE_WQ: CASTLE_WQ,
    CASTLE_BK: CASTLE_BK,
    CASTLE_BQ: CASTLE_BQ,
    MATERIAL_VALUES: MATERIAL_VALUES,
    oppositeColor: oppositeColor,
    indexToSquare: indexToSquare,
    squareToIndex: squareToIndex,
    parseFen: parseFen,
    createState: createState,
    cloneState: cloneState,
    stateToFen: stateToFen,
    isSquareAttacked: isSquareAttacked,
    isInCheck: isInCheck,
    generateLegalMoves: generateLegalMoves,
    generateLegalMovesFrom: generateLegalMovesFrom,
    makeMoveFast: makeMoveFast,
    unmakeMoveFast: unmakeMoveFast,
    computePositionKey: computePositionKey,
    formatSan: formatSan,
    isInsufficientMaterial: isInsufficientMaterial,
    moveToUci: moveToUci,
    perft: perft,
    perftDivide: perftDivide,
    evaluateBoardStatus: evaluateBoardStatus,
    ChessGame: ChessGame
  };
})();
