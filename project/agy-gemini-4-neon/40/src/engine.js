// ============================================================================
// Chess Rules Engine (100% Vanilla JS, Zero Dependencies)
// Supports full FIDE rules: all piece movements & blocking, strict pin/check
// filtering, castling (O-O / O-O-O), en passant (incl. horizontal pin),
// pawn promotion (Q/R/B/N), checkmate, stalemate, insufficient material,
// threefold repetition, 50-move rule, FEN, SAN, Perft, and infinite Undo.
// ============================================================================

const PIECE = Object.freeze({
  EMPTY: 0,
  PAWN: 1,
  KNIGHT: 2,
  BISHOP: 3,
  ROOK: 4,
  QUEEN: 5,
  KING: 6,
});

const COLOR = Object.freeze({
  WHITE: 8,
  BLACK: 16,
});

const CASTLE = Object.freeze({
  WK: 1, // White Kingside (O-O)
  WQ: 2, // White Queenside (O-O-O)
  BK: 4, // Black Kingside (O-O)
  BQ: 8, // Black Queenside (O-O-O)
});

const MOVE_FLAG = Object.freeze({
  NORMAL: 0,
  DOUBLE_PAWN: 1,
  EN_PASSANT: 2,
  CASTLE_KING: 4,
  CASTLE_QUEEN: 8,
  PROMOTION: 16,
  CAPTURE: 32,
});

const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const FILES = 'abcdefgh';
const RANKS = '87654321';

const PROMO_TYPES = Object.freeze([
  PIECE.QUEEN,
  PIECE.ROOK,
  PIECE.BISHOP,
  PIECE.KNIGHT,
]);

const PIECE_SAN_CHAR = Object.freeze({
  [PIECE.PAWN]: '',
  [PIECE.KNIGHT]: 'N',
  [PIECE.BISHOP]: 'B',
  [PIECE.ROOK]: 'R',
  [PIECE.QUEEN]: 'Q',
  [PIECE.KING]: 'K',
});

const DISPLAY_MATERIAL_WEIGHT = Object.freeze({
  [PIECE.PAWN]: 1,
  [PIECE.KNIGHT]: 3,
  [PIECE.BISHOP]: 3,
  [PIECE.ROOK]: 5,
  [PIECE.QUEEN]: 9,
  [PIECE.KING]: 0,
});

const KNIGHT_OFFSETS = Object.freeze([
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
]);

const KING_OFFSETS = Object.freeze([
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
]);

const ORTHO_DIRS = Object.freeze([[-1, 0], [1, 0], [0, -1], [0, 1]]);
const DIAG_DIRS = Object.freeze([[-1, -1], [-1, 1], [1, -1], [1, 1]]);
const ALL_DIRS = Object.freeze([
  [-1, 0], [1, 0], [0, -1], [0, 1],
  [-1, -1], [-1, 1], [1, -1], [1, 1],
]);

// Castling mask per square: ANDed with from and to on every move
const CASTLE_MASK = new Uint8Array(64);
CASTLE_MASK.fill(15);
CASTLE_MASK[0] = 15 & ~CASTLE.BQ;                  // a8
CASTLE_MASK[4] = 15 & ~(CASTLE.BK | CASTLE.BQ);    // e8
CASTLE_MASK[7] = 15 & ~CASTLE.BK;                  // h8
CASTLE_MASK[56] = 15 & ~CASTLE.WQ;                 // a1
CASTLE_MASK[60] = 15 & ~(CASTLE.WK | CASTLE.WQ);   // e1
CASTLE_MASK[63] = 15 & ~CASTLE.WK;                 // h1

// Deterministic 64-bit (2x32-bit) Zobrist hashing tables
const ZOBRIST = (() => {
  let seed = 0x9e3779b9;
  function nextU32() {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0);
  }

  // Indexed by piece (0..23) * 64 + sq
  const pieceHi = new Uint32Array(24 * 64);
  const pieceLo = new Uint32Array(24 * 64);
  for (let i = 0; i < 24 * 64; i++) {
    pieceHi[i] = nextU32();
    pieceLo[i] = nextU32();
  }

  const castleHi = new Uint32Array(16);
  const castleLo = new Uint32Array(16);
  for (let i = 0; i < 16; i++) {
    castleHi[i] = nextU32();
    castleLo[i] = nextU32();
  }

  const epHi = new Uint32Array(8);
  const epLo = new Uint32Array(8);
  for (let i = 0; i < 8; i++) {
    epHi[i] = nextU32();
    epLo[i] = nextU32();
  }

  const turnHi = nextU32();
  const turnLo = nextU32();

  return { pieceHi, pieceLo, castleHi, castleLo, epHi, epLo, turnHi, turnLo };
})();

function pieceType(p) {
  return p & 7;
}

function pieceColor(p) {
  return p & 24;
}

function oppositeColor(c) {
  return c ^ 24;
}

function sqRow(sq) {
  return sq >> 3;
}

function sqCol(sq) {
  return sq & 7;
}

function sqToAlg(sq) {
  if (sq < 0 || sq > 63) return '-';
  return FILES[sq & 7] + RANKS[sq >> 3];
}

function algToSq(alg) {
  if (!alg || alg.length !== 2) return -1;
  const col = FILES.indexOf(alg[0].toLowerCase());
  const row = RANKS.indexOf(alg[1]);
  if (col === -1 || row === -1) return -1;
  return (row << 3) | col;
}

function pieceToCode(p) {
  if (!p) return null;
  const c = (p & 24) === COLOR.WHITE ? 'w' : 'b';
  const map = ['', 'P', 'N', 'B', 'R', 'Q', 'K'];
  return c + map[p & 7];
}

function codeToPiece(code) {
  if (!code || code.length !== 2) return PIECE.EMPTY;
  const c = code[0] === 'w' ? COLOR.WHITE : code[0] === 'b' ? COLOR.BLACK : 0;
  const map = { P: 1, N: 2, B: 3, R: 4, Q: 5, K: 6 };
  const t = map[code[1].toUpperCase()] || 0;
  return c && t ? (c | t) : PIECE.EMPTY;
}

function pieceToFenChar(p) {
  if (!p) return '';
  const map = ['', 'p', 'n', 'b', 'r', 'q', 'k'];
  const ch = map[p & 7];
  return (p & 24) === COLOR.WHITE ? ch.toUpperCase() : ch;
}

function fenCharToPiece(ch) {
  const lower = ch.toLowerCase();
  const map = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };
  const t = map[lower];
  if (!t) return PIECE.EMPTY;
  return (ch === lower ? COLOR.BLACK : COLOR.WHITE) | t;
}

function promoCharToType(ch) {
  if (!ch) return 0;
  if (typeof ch === 'number') return ch;
  const map = { q: PIECE.QUEEN, r: PIECE.ROOK, b: PIECE.BISHOP, n: PIECE.KNIGHT };
  return map[String(ch).toLowerCase()] || 0;
}

class ChessEngine {
  constructor(fen = INITIAL_FEN) {
    this.board = new Uint8Array(64);
    this.kingSq = { [COLOR.WHITE]: -1, [COLOR.BLACK]: -1 };
    this.turn = COLOR.WHITE;
    this.castling = 0;
    this.epSquare = -1;
    this.halfmove = 0;
    this.fullmove = 1;
    this.hashHi = 0;
    this.hashLo = 0;
    this.history = [];
    this.positionCounts = new Map();
    this.initialFen = INITIAL_FEN;
    this.loadFen(fen);
  }

  reset() {
    this.loadFen(INITIAL_FEN);
  }

  clone() {
    const copy = new ChessEngine(this.toFen());
    copy.history = this.history.map((h) => ({
      ...h,
      move: { ...h.move },
      undo: { ...h.undo, move: { ...h.undo.move } },
    }));
    copy.positionCounts = new Map(this.positionCounts);
    copy.initialFen = this.initialFen;
    return copy;
  }

  loadFen(fen) {
    const parts = fen.trim().split(/\s+/);
    if (parts.length < 4) {
      throw new Error(`Invalid FEN: ${fen}`);
    }

    this.board.fill(0);
    this.kingSq[COLOR.WHITE] = -1;
    this.kingSq[COLOR.BLACK] = -1;

    const rows = parts[0].split('/');
    if (rows.length !== 8) {
      throw new Error(`Invalid FEN board rows: ${fen}`);
    }

    for (let r = 0; r < 8; r++) {
      let c = 0;
      for (const ch of rows[r]) {
        if (ch >= '1' && ch <= '8') {
          c += ch.charCodeAt(0) - 48;
        } else {
          const p = fenCharToPiece(ch);
          if (!p || c >= 8) {
            throw new Error(`Invalid FEN piece '${ch}' in row ${r}`);
          }
          const sq = (r << 3) | c;
          this.board[sq] = p;
          if ((p & 7) === PIECE.KING) {
            this.kingSq[p & 24] = sq;
          }
          c++;
        }
      }
      if (c !== 8) {
        throw new Error(`Invalid FEN row width at row ${r}: ${rows[r]}`);
      }
    }

    this.turn = parts[1] === 'b' ? COLOR.BLACK : COLOR.WHITE;

    this.castling = 0;
    if (parts[2] !== '-') {
      if (parts[2].includes('K')) this.castling |= CASTLE.WK;
      if (parts[2].includes('Q')) this.castling |= CASTLE.WQ;
      if (parts[2].includes('k')) this.castling |= CASTLE.BK;
      if (parts[2].includes('q')) this.castling |= CASTLE.BQ;
    }

    this.epSquare = parts[3] === '-' ? -1 : algToSq(parts[3]);
    this.halfmove = parts[4] ? parseInt(parts[4], 10) || 0 : 0;
    this.fullmove = parts[5] ? parseInt(parts[5], 10) || 1 : 1;

    this.history = [];
    this.initialFen = fen.trim();
    this._computeFullHash();
    this.positionCounts = new Map();
    this._incrementPositionCount();
  }

  toFen() {
    const rowStrs = [];
    for (let r = 0; r < 8; r++) {
      let empty = 0;
      let str = '';
      for (let c = 0; c < 8; c++) {
        const p = this.board[(r << 3) | c];
        if (!p) {
          empty++;
        } else {
          if (empty > 0) {
            str += empty;
            empty = 0;
          }
          str += pieceToFenChar(p);
        }
      }
      if (empty > 0) str += empty;
      rowStrs.push(str);
    }

    let castleStr = '';
    if (this.castling & CASTLE.WK) castleStr += 'K';
    if (this.castling & CASTLE.WQ) castleStr += 'Q';
    if (this.castling & CASTLE.BK) castleStr += 'k';
    if (this.castling & CASTLE.BQ) castleStr += 'q';
    if (!castleStr) castleStr = '-';

    const turnStr = this.turn === COLOR.WHITE ? 'w' : 'b';
    const epStr = this.epSquare === -1 ? '-' : sqToAlg(this.epSquare);
    return `${rowStrs.join('/')} ${turnStr} ${castleStr} ${epStr} ${this.halfmove} ${this.fullmove}`;
  }

  getHashKey() {
    return `${this.hashHi}_${this.hashLo}`;
  }

  _computeFullHash() {
    let hi = 0;
    let lo = 0;
    for (let sq = 0; sq < 64; sq++) {
      const p = this.board[sq];
      if (p) {
        const idx = p * 64 + sq;
        hi = (hi ^ ZOBRIST.pieceHi[idx]) >>> 0;
        lo = (lo ^ ZOBRIST.pieceLo[idx]) >>> 0;
      }
    }
    hi = (hi ^ ZOBRIST.castleHi[this.castling]) >>> 0;
    lo = (lo ^ ZOBRIST.castleLo[this.castling]) >>> 0;
    if (this.epSquare !== -1) {
      const file = this.epSquare & 7;
      hi = (hi ^ ZOBRIST.epHi[file]) >>> 0;
      lo = (lo ^ ZOBRIST.epLo[file]) >>> 0;
    }
    if (this.turn === COLOR.BLACK) {
      hi = (hi ^ ZOBRIST.turnHi) >>> 0;
      lo = (lo ^ ZOBRIST.turnLo) >>> 0;
    }
    this.hashHi = hi;
    this.hashLo = lo;
  }

  _incrementPositionCount() {
    const key = this.getHashKey();
    this.positionCounts.set(key, (this.positionCounts.get(key) || 0) + 1);
  }

  _decrementPositionCount() {
    const key = this.getHashKey();
    const cur = this.positionCounts.get(key) || 0;
    if (cur <= 1) {
      this.positionCounts.delete(key);
    } else {
      this.positionCounts.set(key, cur - 1);
    }
  }

  getPiece(sq) {
    return this.board[sq];
  }

  /**
   * Returns true if `sq` is attacked by any piece of `byColor`.
   */
  isSquareAttacked(sq, byColor) {
    const board = this.board;
    const r = sq >> 3;
    const c = sq & 7;

    // 1. Pawn attacks
    const enemyPawn = byColor | PIECE.PAWN;
    if (byColor === COLOR.WHITE) {
      // White pawns stand on r+1 and attack upward to r
      const pr = r + 1;
      if (pr < 8) {
        if (c > 0 && board[(pr << 3) | (c - 1)] === enemyPawn) return true;
        if (c < 7 && board[(pr << 3) | (c + 1)] === enemyPawn) return true;
      }
    } else {
      // Black pawns stand on r-1 and attack downward to r
      const pr = r - 1;
      if (pr >= 0) {
        if (c > 0 && board[(pr << 3) | (c - 1)] === enemyPawn) return true;
        if (c < 7 && board[(pr << 3) | (c + 1)] === enemyPawn) return true;
      }
    }

    // 2. Knight attacks
    const enemyKnight = byColor | PIECE.KNIGHT;
    for (let i = 0; i < 8; i++) {
      const nr = r + KNIGHT_OFFSETS[i][0];
      const nc = c + KNIGHT_OFFSETS[i][1];
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        if (board[(nr << 3) | nc] === enemyKnight) return true;
      }
    }

    // 3. King attacks (O(1) via kingSq)
    const ksq = this.kingSq[byColor];
    if (ksq !== -1) {
      const dr = (ksq >> 3) - r;
      const dc = (ksq & 7) - c;
      if (dr >= -1 && dr <= 1 && dc >= -1 && dc <= 1 && (dr !== 0 || dc !== 0)) {
        return true;
      }
    }

    // 4. Orthogonal sliding attacks (Rook / Queen)
    const enemyRook = byColor | PIECE.ROOK;
    const enemyQueen = byColor | PIECE.QUEEN;
    for (let d = 0; d < 4; d++) {
      const dr = ORTHO_DIRS[d][0];
      const dc = ORTHO_DIRS[d][1];
      let nr = r + dr;
      let nc = c + dc;
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = board[(nr << 3) | nc];
        if (p !== 0) {
          if (p === enemyRook || p === enemyQueen) return true;
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    // 5. Diagonal sliding attacks (Bishop / Queen)
    const enemyBishop = byColor | PIECE.BISHOP;
    for (let d = 0; d < 4; d++) {
      const dr = DIAG_DIRS[d][0];
      const dc = DIAG_DIRS[d][1];
      let nr = r + dr;
      let nc = c + dc;
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = board[(nr << 3) | nc];
        if (p !== 0) {
          if (p === enemyBishop || p === enemyQueen) return true;
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    return false;
  }

  isInCheck(color = this.turn) {
    const ksq = this.kingSq[color];
    if (ksq === -1) return false;
    return this.isSquareAttacked(ksq, oppositeColor(color));
  }

  /**
   * Generate all pseudo-legal moves for the side to move.
   * Options:
   *  - capturesOnly: boolean (for quiescence search)
   *  - queenPromoOnly: boolean (optional pruning for AI search)
   */
  generatePseudoLegalMoves(options = {}) {
    const capturesOnly = !!options.capturesOnly;
    const queenPromoOnly = !!options.queenPromoOnly;
    const promoList = queenPromoOnly ? [PIECE.QUEEN] : PROMO_TYPES;

    const moves = [];
    const board = this.board;
    const us = this.turn;
    const them = oppositeColor(us);

    for (let sq = 0; sq < 64; sq++) {
      const p = board[sq];
      if (!p || (p & 24) !== us) continue;

      const type = p & 7;
      const r = sq >> 3;
      const c = sq & 7;

      if (type === PIECE.PAWN) {
        const dir = us === COLOR.WHITE ? -1 : 1;
        const startRank = us === COLOR.WHITE ? 6 : 1;
        const promoRank = us === COLOR.WHITE ? 0 : 7;
        const nr = r + dir;

        if (nr >= 0 && nr < 8) {
          // Single push (and double push)
          const pushSq = (nr << 3) | c;
          if (board[pushSq] === 0) {
            if (nr === promoRank) {
              for (let i = 0; i < promoList.length; i++) {
                moves.push({
                  from: sq,
                  to: pushSq,
                  piece: p,
                  captured: 0,
                  promotion: promoList[i],
                  flags: MOVE_FLAG.PROMOTION,
                });
              }
            } else if (!capturesOnly) {
              moves.push({
                from: sq,
                to: pushSq,
                piece: p,
                captured: 0,
                promotion: 0,
                flags: MOVE_FLAG.NORMAL,
              });
              // Double push from starting rank
              if (r === startRank) {
                const dblSq = ((r + dir * 2) << 3) | c;
                if (board[dblSq] === 0) {
                  moves.push({
                    from: sq,
                    to: dblSq,
                    piece: p,
                    captured: 0,
                    promotion: 0,
                    flags: MOVE_FLAG.DOUBLE_PAWN,
                  });
                }
              }
            }
          }

          // Diagonal captures (normal & en passant)
          for (let dc = -1; dc <= 1; dc += 2) {
            const nc = c + dc;
            if (nc < 0 || nc > 7) continue;
            const capSq = (nr << 3) | nc;
            const target = board[capSq];

            if (target !== 0 && (target & 24) === them) {
              if (nr === promoRank) {
                for (let i = 0; i < promoList.length; i++) {
                  moves.push({
                    from: sq,
                    to: capSq,
                    piece: p,
                    captured: target,
                    promotion: promoList[i],
                    flags: MOVE_FLAG.CAPTURE | MOVE_FLAG.PROMOTION,
                  });
                }
              } else {
                moves.push({
                  from: sq,
                  to: capSq,
                  piece: p,
                  captured: target,
                  promotion: 0,
                  flags: MOVE_FLAG.CAPTURE,
                });
              }
            } else if (capSq === this.epSquare) {
              // En passant capture: enemy pawn stands on (r, nc)
              const epPawnSq = (r << 3) | nc;
              const epPawn = board[epPawnSq];
              if (epPawn === (them | PIECE.PAWN)) {
                moves.push({
                  from: sq,
                  to: capSq,
                  piece: p,
                  captured: epPawn,
                  promotion: 0,
                  flags: MOVE_FLAG.EN_PASSANT | MOVE_FLAG.CAPTURE,
                });
              }
            }
          }
        }
      } else if (type === PIECE.KNIGHT) {
        for (let i = 0; i < 8; i++) {
          const nr = r + KNIGHT_OFFSETS[i][0];
          const nc = c + KNIGHT_OFFSETS[i][1];
          if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
          const to = (nr << 3) | nc;
          const target = board[to];
          if (target === 0) {
            if (!capturesOnly) {
              moves.push({
                from: sq, to, piece: p, captured: 0, promotion: 0, flags: MOVE_FLAG.NORMAL,
              });
            }
          } else if ((target & 24) === them) {
            moves.push({
              from: sq, to, piece: p, captured: target, promotion: 0, flags: MOVE_FLAG.CAPTURE,
            });
          }
        }
      } else if (type === PIECE.BISHOP || type === PIECE.ROOK || type === PIECE.QUEEN) {
        const dirs =
          type === PIECE.BISHOP ? DIAG_DIRS :
          type === PIECE.ROOK ? ORTHO_DIRS : ALL_DIRS;

        for (let d = 0; d < dirs.length; d++) {
          const dr = dirs[d][0];
          const dc = dirs[d][1];
          let nr = r + dr;
          let nc = c + dc;
          while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
            const to = (nr << 3) | nc;
            const target = board[to];
            if (target === 0) {
              if (!capturesOnly) {
                moves.push({
                  from: sq, to, piece: p, captured: 0, promotion: 0, flags: MOVE_FLAG.NORMAL,
                });
              }
            } else {
              if ((target & 24) === them) {
                moves.push({
                  from: sq, to, piece: p, captured: target, promotion: 0, flags: MOVE_FLAG.CAPTURE,
                });
              }
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
      } else if (type === PIECE.KING) {
        for (let i = 0; i < 8; i++) {
          const nr = r + KING_OFFSETS[i][0];
          const nc = c + KING_OFFSETS[i][1];
          if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
          const to = (nr << 3) | nc;
          const target = board[to];
          if (target === 0) {
            if (!capturesOnly) {
              moves.push({
                from: sq, to, piece: p, captured: 0, promotion: 0, flags: MOVE_FLAG.NORMAL,
              });
            }
          } else if ((target & 24) === them) {
            moves.push({
              from: sq, to, piece: p, captured: target, promotion: 0, flags: MOVE_FLAG.CAPTURE,
            });
          }
        }

        // Castling (only when not capturesOnly)
        if (!capturesOnly) {
          if (us === COLOR.WHITE && sq === 60) {
            // Kingside O-O: e1 -> g1
            if (
              (this.castling & CASTLE.WK) &&
              board[63] === (COLOR.WHITE | PIECE.ROOK) &&
              board[61] === 0 &&
              board[62] === 0 &&
              !this.isSquareAttacked(60, COLOR.BLACK) &&
              !this.isSquareAttacked(61, COLOR.BLACK) &&
              !this.isSquareAttacked(62, COLOR.BLACK)
            ) {
              moves.push({
                from: 60, to: 62, piece: p, captured: 0, promotion: 0, flags: MOVE_FLAG.CASTLE_KING,
              });
            }
            // Queenside O-O-O: e1 -> c1
            if (
              (this.castling & CASTLE.WQ) &&
              board[56] === (COLOR.WHITE | PIECE.ROOK) &&
              board[59] === 0 &&
              board[58] === 0 &&
              board[57] === 0 &&
              !this.isSquareAttacked(60, COLOR.BLACK) &&
              !this.isSquareAttacked(59, COLOR.BLACK) &&
              !this.isSquareAttacked(58, COLOR.BLACK)
            ) {
              moves.push({
                from: 60, to: 58, piece: p, captured: 0, promotion: 0, flags: MOVE_FLAG.CASTLE_QUEEN,
              });
            }
          } else if (us === COLOR.BLACK && sq === 4) {
            // Kingside O-O: e8 -> g8
            if (
              (this.castling & CASTLE.BK) &&
              board[7] === (COLOR.BLACK | PIECE.ROOK) &&
              board[5] === 0 &&
              board[6] === 0 &&
              !this.isSquareAttacked(4, COLOR.WHITE) &&
              !this.isSquareAttacked(5, COLOR.WHITE) &&
              !this.isSquareAttacked(6, COLOR.WHITE)
            ) {
              moves.push({
                from: 4, to: 6, piece: p, captured: 0, promotion: 0, flags: MOVE_FLAG.CASTLE_KING,
              });
            }
            // Queenside O-O-O: e8 -> c8
            if (
              (this.castling & CASTLE.BQ) &&
              board[0] === (COLOR.BLACK | PIECE.ROOK) &&
              board[3] === 0 &&
              board[2] === 0 &&
              board[1] === 0 &&
              !this.isSquareAttacked(4, COLOR.WHITE) &&
              !this.isSquareAttacked(3, COLOR.WHITE) &&
              !this.isSquareAttacked(2, COLOR.WHITE)
            ) {
              moves.push({
                from: 4, to: 2, piece: p, captured: 0, promotion: 0, flags: MOVE_FLAG.CASTLE_QUEEN,
              });
            }
          }
        }
      }
    }

    return moves;
  }

  /**
   * Generate strictly legal moves (strict Pin & Check validation).
   * Zero illegal moves can ever pass this filter.
   */
  generateLegalMoves(options = {}) {
    const us = this.turn;
    const pseudo = this.generatePseudoLegalMoves(options);
    const legal = [];

    for (let i = 0; i < pseudo.length; i++) {
      const m = pseudo[i];
      const undo = this.makeMoveRaw(m);
      if (!this.isInCheck(us)) {
        legal.push(m);
      }
      this.unmakeMoveRaw(undo);
    }

    return legal;
  }

  /**
   * Get legal moves originating from a specific square.
   */
  getLegalMovesFrom(sq) {
    const idx = typeof sq === 'string' ? algToSq(sq) : sq;
    if (idx < 0 || idx > 63) return [];
    const p = this.board[idx];
    if (!p || (p & 24) !== this.turn) return [];
    return this.generateLegalMoves().filter((m) => m.from === idx);
  }

  /**
   * Fast low-level move execution for search & validation (no SAN/history).
   * Returns an undo record for `unmakeMoveRaw`.
   */
  makeMoveRaw(move) {
    const undo = {
      move,
      castling: this.castling,
      epSquare: this.epSquare,
      halfmove: this.halfmove,
      fullmove: this.fullmove,
      hashHi: this.hashHi,
      hashLo: this.hashLo,
    };

    const board = this.board;
    const { from, to, piece, captured, promotion, flags } = move;
    const us = piece & 24;
    let hi = this.hashHi;
    let lo = this.hashLo;

    // Remove previous ep & castling from hash
    if (this.epSquare !== -1) {
      const f = this.epSquare & 7;
      hi = (hi ^ ZOBRIST.epHi[f]) >>> 0;
      lo = (lo ^ ZOBRIST.epLo[f]) >>> 0;
    }
    hi = (hi ^ ZOBRIST.castleHi[this.castling]) >>> 0;
    lo = (lo ^ ZOBRIST.castleLo[this.castling]) >>> 0;

    // Remove moving piece from `from`
    board[from] = 0;
    hi = (hi ^ ZOBRIST.pieceHi[piece * 64 + from]) >>> 0;
    lo = (lo ^ ZOBRIST.pieceLo[piece * 64 + from]) >>> 0;

    // Remove captured piece
    if (flags & MOVE_FLAG.EN_PASSANT) {
      const capSq = (from & 56) | (to & 7); // same row as from, same col as to
      board[capSq] = 0;
      hi = (hi ^ ZOBRIST.pieceHi[captured * 64 + capSq]) >>> 0;
      lo = (lo ^ ZOBRIST.pieceLo[captured * 64 + capSq]) >>> 0;
    } else if (captured !== 0) {
      hi = (hi ^ ZOBRIST.pieceHi[captured * 64 + to]) >>> 0;
      lo = (lo ^ ZOBRIST.pieceLo[captured * 64 + to]) >>> 0;
    }

    // Place piece (or promoted piece) on `to`
    const placedPiece = promotion ? (us | promotion) : piece;
    board[to] = placedPiece;
    hi = (hi ^ ZOBRIST.pieceHi[placedPiece * 64 + to]) >>> 0;
    lo = (lo ^ ZOBRIST.pieceLo[placedPiece * 64 + to]) >>> 0;

    // Update king position
    if ((piece & 7) === PIECE.KING) {
      this.kingSq[us] = to;
    }

    // Move rook for castling
    if (flags & MOVE_FLAG.CASTLE_KING) {
      const rookFrom = us === COLOR.WHITE ? 63 : 7;
      const rookTo = us === COLOR.WHITE ? 61 : 5;
      const rook = us | PIECE.ROOK;
      board[rookFrom] = 0;
      board[rookTo] = rook;
      hi = (hi ^ ZOBRIST.pieceHi[rook * 64 + rookFrom] ^ ZOBRIST.pieceHi[rook * 64 + rookTo]) >>> 0;
      lo = (lo ^ ZOBRIST.pieceLo[rook * 64 + rookFrom] ^ ZOBRIST.pieceLo[rook * 64 + rookTo]) >>> 0;
    } else if (flags & MOVE_FLAG.CASTLE_QUEEN) {
      const rookFrom = us === COLOR.WHITE ? 56 : 0;
      const rookTo = us === COLOR.WHITE ? 59 : 3;
      const rook = us | PIECE.ROOK;
      board[rookFrom] = 0;
      board[rookTo] = rook;
      hi = (hi ^ ZOBRIST.pieceHi[rook * 64 + rookFrom] ^ ZOBRIST.pieceHi[rook * 64 + rookTo]) >>> 0;
      lo = (lo ^ ZOBRIST.pieceLo[rook * 64 + rookFrom] ^ ZOBRIST.pieceLo[rook * 64 + rookTo]) >>> 0;
    }

    // Update castling rights
    this.castling &= CASTLE_MASK[from] & CASTLE_MASK[to];
    hi = (hi ^ ZOBRIST.castleHi[this.castling]) >>> 0;
    lo = (lo ^ ZOBRIST.castleLo[this.castling]) >>> 0;

    // Update en passant square
    if (flags & MOVE_FLAG.DOUBLE_PAWN) {
      this.epSquare = (from + to) >> 1;
      const f = this.epSquare & 7;
      hi = (hi ^ ZOBRIST.epHi[f]) >>> 0;
      lo = (lo ^ ZOBRIST.epLo[f]) >>> 0;
    } else {
      this.epSquare = -1;
    }

    // Halfmove & fullmove clocks
    if ((piece & 7) === PIECE.PAWN || captured !== 0) {
      this.halfmove = 0;
    } else {
      this.halfmove++;
    }
    if (us === COLOR.BLACK) {
      this.fullmove++;
    }

    // Flip turn
    this.turn = oppositeColor(us);
    hi = (hi ^ ZOBRIST.turnHi) >>> 0;
    lo = (lo ^ ZOBRIST.turnLo) >>> 0;

    this.hashHi = hi;
    this.hashLo = lo;

    return undo;
  }

  /**
   * Fast lossless revert of `makeMoveRaw`.
   */
  unmakeMoveRaw(undo) {
    const board = this.board;
    const { from, to, piece, captured, flags } = undo.move;
    const us = piece & 24;

    // Restore turn & clocks & flags & hash
    this.turn = us;
    this.castling = undo.castling;
    this.epSquare = undo.epSquare;
    this.halfmove = undo.halfmove;
    this.fullmove = undo.fullmove;
    this.hashHi = undo.hashHi;
    this.hashLo = undo.hashLo;

    // Move piece back to `from` (restoring pawn if promoted)
    board[from] = piece;

    // Restore `to` and captured piece
    if (flags & MOVE_FLAG.EN_PASSANT) {
      board[to] = 0;
      const capSq = (from & 56) | (to & 7);
      board[capSq] = captured;
    } else {
      board[to] = captured;
    }

    // Restore king position
    if ((piece & 7) === PIECE.KING) {
      this.kingSq[us] = from;
    }

    // Restore rook if castled
    if (flags & MOVE_FLAG.CASTLE_KING) {
      const rookFrom = us === COLOR.WHITE ? 63 : 7;
      const rookTo = us === COLOR.WHITE ? 61 : 5;
      board[rookTo] = 0;
      board[rookFrom] = us | PIECE.ROOK;
    } else if (flags & MOVE_FLAG.CASTLE_QUEEN) {
      const rookFrom = us === COLOR.WHITE ? 56 : 0;
      const rookTo = us === COLOR.WHITE ? 59 : 3;
      board[rookTo] = 0;
      board[rookFrom] = us | PIECE.ROOK;
    }
  }

  /**
   * Format Standard Algebraic Notation (SAN) for a legal move.
   * Must be called BEFORE executing the move on `this`.
   */
  _formatSanBeforeMove(move, allLegalMoves) {
    if (move.flags & MOVE_FLAG.CASTLE_KING) return 'O-O';
    if (move.flags & MOVE_FLAG.CASTLE_QUEEN) return 'O-O-O';

    const type = move.piece & 7;
    const isCapture = (move.flags & MOVE_FLAG.CAPTURE) !== 0;
    const toAlg = sqToAlg(move.to);
    let san = '';

    if (type === PIECE.PAWN) {
      if (isCapture) {
        san += FILES[move.from & 7] + 'x';
      }
      san += toAlg;
      if (move.promotion) {
        san += '=' + PIECE_SAN_CHAR[move.promotion];
      }
    } else {
      san += PIECE_SAN_CHAR[type];
      // Disambiguation: find other legal moves of same piece type to same target square
      const ambiguous = allLegalMoves.filter(
        (m) => m.piece === move.piece && m.to === move.to && m.from !== move.from
      );
      if (ambiguous.length > 0) {
        const fromFile = move.from & 7;
        const fromRank = move.from >> 3;
        const sameFile = ambiguous.some((m) => (m.from & 7) === fromFile);
        const sameRank = ambiguous.some((m) => (m.from >> 3) === fromRank);
        if (!sameFile) {
          san += FILES[fromFile];
        } else if (!sameRank) {
          san += RANKS[fromRank];
        } else {
          san += FILES[fromFile] + RANKS[fromRank];
        }
      }
      if (isCapture) san += 'x';
      san += toAlg;
    }

    return san;
  }

  /**
   * Execute a validated move on the game state, recording SAN & history.
   * Accepts a generated Move object OR { from, to, promotion }.
   * Returns the history record on success, or null if the move is illegal.
   */
  makeMove(moveInput) {
    if (!moveInput) return null;
    const from = typeof moveInput.from === 'string' ? algToSq(moveInput.from) : moveInput.from;
    const to = typeof moveInput.to === 'string' ? algToSq(moveInput.to) : moveInput.to;
    const promo = promoCharToType(moveInput.promotion);

    const allLegal = this.generateLegalMoves();
    const matched = allLegal.find((m) => {
      if (m.from !== from || m.to !== to) return false;
      if (m.promotion) {
        // Default to Queen only if caller explicitly omitted promotion on a promotion move?
        // No: require exact match if promotion is specified, or match Queen if caller passed 0?
        // Better: if promo is provided match exact, if promo === 0 match Queen if only expecting default,
        // otherwise callers should pass explicit promotion. Let's match exact if promo !== 0 else Queen.
        return promo ? m.promotion === promo : m.promotion === PIECE.QUEEN;
      }
      return promo === 0;
    });

    if (!matched) return null;

    const moverColor = this.turn;
    const moveNumber = this.fullmove;
    let san = this._formatSanBeforeMove(matched, allLegal);

    const undo = this.makeMoveRaw(matched);
    this._incrementPositionCount();

    const oppInCheck = this.isInCheck(this.turn);
    let oppHasLegal = true;
    if (oppInCheck) {
      oppHasLegal = this.generateLegalMoves().length > 0;
      san += oppHasLegal ? '+' : '#';
    }

    const record = {
      move: matched,
      undo,
      san,
      color: moverColor,
      moveNumber,
      inCheck: oppInCheck,
      isCheckmate: oppInCheck && !oppHasLegal,
    };

    this.history.push(record);
    return record;
  }

  /**
   * Undo the most recent move (supports infinite undo all the way to move 0).
   * Returns the undone history record, or null if history is empty.
   */
  undoMove() {
    if (this.history.length === 0) return null;
    this._decrementPositionCount();
    const record = this.history.pop();
    this.unmakeMoveRaw(record.undo);
    return record;
  }

  /**
   * Check whether current board has insufficient mating material (FIDE dead position).
   */
  isInsufficientMaterial() {
    const board = this.board;
    let knights = 0;
    let bishops = 0;
    let bishopSquareColor = -1;
    let allBishopsSameColor = true;

    for (let sq = 0; sq < 64; sq++) {
      const p = board[sq];
      if (!p) continue;
      const t = p & 7;
      if (t === PIECE.PAWN || t === PIECE.ROOK || t === PIECE.QUEEN) {
        return false;
      }
      if (t === PIECE.KNIGHT) {
        knights++;
      } else if (t === PIECE.BISHOP) {
        bishops++;
        const sqColor = ((sq >> 3) + (sq & 7)) & 1;
        if (bishopSquareColor === -1) {
          bishopSquareColor = sqColor;
        } else if (bishopSquareColor !== sqColor) {
          allBishopsSameColor = false;
        }
      }
    }

    const totalMinor = knights + bishops;
    if (totalMinor <= 1) return true; // K vs K, K+N vs K, K+B vs K
    if (knights === 0 && allBishopsSameColor) return true; // Only bishops on same square color
    return false;
  }

  isThreefoldRepetition() {
    return (this.positionCounts.get(this.getHashKey()) || 0) >= 3;
  }

  isFiftyMoveDraw() {
    return this.halfmove >= 100;
  }

  /**
   * Compute full game state: playing, check, checkmate, stalemate, or draw.
   */
  getGameStatus() {
    const inCheck = this.isInCheck(this.turn);
    const legalMoves = this.generateLegalMoves();
    const checkedKingSq = inCheck ? this.kingSq[this.turn] : -1;

    if (legalMoves.length === 0) {
      if (inCheck) {
        return {
          over: true,
          status: 'checkmate',
          winner: oppositeColor(this.turn),
          inCheck: true,
          checkedKingSq,
          turn: this.turn,
        };
      }
      return {
        over: true,
        status: 'stalemate',
        winner: null,
        inCheck: false,
        checkedKingSq: -1,
        turn: this.turn,
      };
    }

    if (this.isInsufficientMaterial()) {
      return {
        over: true,
        status: 'draw_insufficient',
        winner: null,
        inCheck,
        checkedKingSq,
        turn: this.turn,
      };
    }

    if (this.isThreefoldRepetition()) {
      return {
        over: true,
        status: 'draw_repetition',
        winner: null,
        inCheck,
        checkedKingSq,
        turn: this.turn,
      };
    }

    if (this.isFiftyMoveDraw()) {
      return {
        over: true,
        status: 'draw_fifty',
        winner: null,
        inCheck,
        checkedKingSq,
        turn: this.turn,
      };
    }

    return {
      over: false,
      status: inCheck ? 'check' : 'playing',
      winner: null,
      inCheck,
      checkedKingSq,
      turn: this.turn,
    };
  }

  /**
   * Returns captured pieces list per side (ordered Q, R, B, N, P) and
   * net material difference in standard chess units (P=1, N/B=3, R=5, Q=9).
   */
  getCapturedAndMaterial() {
    const capturedByWhite = []; // Black pieces captured by White
    const capturedByBlack = []; // White pieces captured by Black

    for (let i = 0; i < this.history.length; i++) {
      const cap = this.history[i].move.captured;
      if (cap) {
        if (this.history[i].color === COLOR.WHITE) {
          capturedByWhite.push(cap);
        } else {
          capturedByBlack.push(cap);
        }
      }
    }

    const orderVal = (p) => {
      const t = p & 7;
      if (t === PIECE.QUEEN) return 5;
      if (t === PIECE.ROOK) return 4;
      if (t === PIECE.BISHOP) return 3;
      if (t === PIECE.KNIGHT) return 2;
      return 1;
    };

    capturedByWhite.sort((a, b) => orderVal(b) - orderVal(a));
    capturedByBlack.sort((a, b) => orderVal(b) - orderVal(a));

    let whiteMat = 0;
    let blackMat = 0;
    for (let sq = 0; sq < 64; sq++) {
      const p = this.board[sq];
      if (!p) continue;
      const w = DISPLAY_MATERIAL_WEIGHT[p & 7] || 0;
      if ((p & 24) === COLOR.WHITE) whiteMat += w;
      else blackMat += w;
    }

    const diff = whiteMat - blackMat; // >0 White ahead, <0 Black ahead

    return {
      capturedByWhite: capturedByWhite.map(pieceToCode),
      capturedByBlack: capturedByBlack.map(pieceToCode),
      whiteMaterial: whiteMat,
      blackMaterial: blackMat,
      whiteAdvantage: diff > 0 ? diff : 0,
      blackAdvantage: diff < 0 ? -diff : 0,
      diff,
    };
  }

  getLastMove() {
    return this.history.length > 0 ? this.history[this.history.length - 1] : null;
  }

  /**
   * Standard Perft node counter for rigorous move-generator verification.
   */
  perft(depth) {
    if (depth === 0) return 1;
    const moves = this.generateLegalMoves();
    if (depth === 1) return moves.length;
    let nodes = 0;
    for (let i = 0; i < moves.length; i++) {
      const undo = this.makeMoveRaw(moves[i]);
      nodes += this.perft(depth - 1);
      this.unmakeMoveRaw(undo);
    }
    return nodes;
  }
}

// #region node-exports
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    PIECE,
    COLOR,
    CASTLE,
    MOVE_FLAG,
    INITIAL_FEN,
    FILES,
    RANKS,
    PROMO_TYPES,
    DISPLAY_MATERIAL_WEIGHT,
    pieceType,
    pieceColor,
    oppositeColor,
    sqRow,
    sqCol,
    sqToAlg,
    algToSq,
    pieceToCode,
    codeToPiece,
    pieceToFenChar,
    fenCharToPiece,
    promoCharToType,
    ChessEngine,
  };
}
// #endregion node-exports
