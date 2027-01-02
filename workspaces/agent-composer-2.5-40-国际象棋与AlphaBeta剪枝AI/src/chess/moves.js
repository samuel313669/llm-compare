import {
  BISHOP,
  BLACK,
  EMPTY,
  fileOf,
  KING,
  KNIGHT,
  OPPONENT,
  PAWN,
  piece,
  QUEEN,
  rankOf,
  ROOK,
  sq,
  typeOf,
  WHITE,
} from './constants.js';
import {
  BISHOP_DIRS,
  findKing,
  isInCheck,
  isSquareAttacked,
  KING_DELTAS,
  KNIGHT_DELTAS,
  ROOK_DIRS,
} from './attacks.js';
import { cloneState } from './state.js';

function squareOnBoard(f, r) {
  return f >= 0 && f < 8 && r >= 0 && r < 8;
}

/**
 * @typedef {Object} Move
 * @property {number} from
 * @property {number} to
 * @property {number} [promotion] piece type QUEEN etc
 * @property {string} [flag] 'castle'|'ep'|'capture'|''
 */

function addQuiet(list, from, to) {
  list.push({ from, to });
}

function addCapture(list, from, to) {
  list.push({ from, to, flag: 'capture' });
}

function addPromotion(list, from, to, promotions) {
  for (const promo of promotions) {
    list.push({ from, to, promotion: promo, flag: 'capture' });
  }
}

function slidingMoves(board, color, from, dirs, moves, capturesOnly) {
  const ff = fileOf(from);
  const rr = rankOf(from);
  for (const [df, dr] of dirs) {
    let f = ff + df;
    let r = rr + dr;
    while (squareOnBoard(f, r)) {
      const t = sq(f, r);
      const target = board[t];
      if (target === EMPTY) {
        if (!capturesOnly) addQuiet(moves, from, t);
      } else {
        const tc = target > 0 ? WHITE : BLACK;
        if (tc !== color) addCapture(moves, from, t);
        break;
      }
      f += df;
      r += dr;
    }
  }
}

/** Pseudo-legal moves (may leave king in check) */
export function generatePseudoLegalMoves(state, squareFilter = -1) {
  const { board, turn: color, castling, enPassant } = state;
  /** @type {Move[]} */
  const moves = [];
  const start = squareFilter >= 0 ? squareFilter : 0;
  const end = squareFilter >= 0 ? squareFilter + 1 : 64;

  for (let from = start; from < end; from++) {
    const p = board[from];
    if (p === EMPTY) continue;
    const pc = p > 0 ? WHITE : BLACK;
    if (pc !== color) continue;
    const pt = typeOf(p);
    const f0 = fileOf(from);
    const r0 = rankOf(from);

    if (pt === PAWN) {
      const forward = color === WHITE ? -1 : 1;
      const startRank = color === WHITE ? 6 : 1;
      const promoRank = color === WHITE ? 0 : 7;
      const r1 = r0 + forward;
      if (squareOnBoard(f0, r1)) {
        const to = sq(f0, r1);
        if (board[to] === EMPTY) {
          if (r1 === promoRank) addPromotion(moves, from, to, [QUEEN, ROOK, BISHOP, KNIGHT]);
          else addQuiet(moves, from, to);
          if (r0 === startRank) {
            const r2 = r0 + 2 * forward;
            const to2 = sq(f0, r2);
            if (board[to2] === EMPTY) addQuiet(moves, from, to2);
          }
        }
      }
      for (const df of [-1, 1]) {
        const f = f0 + df;
        const r = r0 + forward;
        if (!squareOnBoard(f, r)) continue;
        const to = sq(f, r);
        const target = board[to];
        if (target !== EMPTY && (target > 0 ? WHITE : BLACK) !== color) {
          if (r === promoRank) addPromotion(moves, from, to, [QUEEN, ROOK, BISHOP, KNIGHT]);
          else addCapture(moves, from, to);
        } else if (to === enPassant && enPassant >= 0) {
          moves.push({ from, to, flag: 'ep' });
        }
      }
    } else if (pt === KNIGHT) {
      for (const [df, dr] of KNIGHT_DELTAS) {
        const f = f0 + df;
        const r = r0 + dr;
        if (!squareOnBoard(f, r)) continue;
        const to = sq(f, r);
        const target = board[to];
        if (target === EMPTY) addQuiet(moves, from, to);
        else if ((target > 0 ? WHITE : BLACK) !== color) addCapture(moves, from, to);
      }
    } else if (pt === BISHOP) {
      slidingMoves(board, color, from, BISHOP_DIRS, moves, false);
    } else if (pt === ROOK) {
      slidingMoves(board, color, from, ROOK_DIRS, moves, false);
    } else if (pt === QUEEN) {
      slidingMoves(board, color, from, ROOK_DIRS, moves, false);
      slidingMoves(board, color, from, BISHOP_DIRS, moves, false);
    } else if (pt === KING) {
      for (const [df, dr] of KING_DELTAS) {
        const f = f0 + df;
        const r = r0 + dr;
        if (!squareOnBoard(f, r)) continue;
        const to = sq(f, r);
        const target = board[to];
        if (target === EMPTY) addQuiet(moves, from, to);
        else if ((target > 0 ? WHITE : BLACK) !== color) addCapture(moves, from, to);
      }
      if (!isInCheck(board, color)) {
        const rank = color === WHITE ? 7 : 0;
        const kFrom = sq(4, rank);
        if (from === kFrom) {
          if (color === WHITE && castling.wK) {
            const rFrom = sq(7, rank);
            const rTo = sq(5, rank);
            if (
              board[sq(5, rank)] === EMPTY &&
              board[sq(6, rank)] === EMPTY &&
              board[rFrom] === piece(WHITE, ROOK)
            ) {
              moves.push({ from: kFrom, to: sq(6, rank), flag: 'castle', castleRook: rFrom, castleRookTo: rTo });
            }
          }
          if (color === WHITE && castling.wQ) {
            const rFrom = sq(0, rank);
            if (
              board[sq(1, rank)] === EMPTY &&
              board[sq(2, rank)] === EMPTY &&
              board[sq(3, rank)] === EMPTY &&
              board[rFrom] === piece(WHITE, ROOK)
            ) {
              moves.push({ from: kFrom, to: sq(2, rank), flag: 'castle', castleRook: rFrom, castleRookTo: sq(3, rank) });
            }
          }
          if (color === BLACK && castling.bK) {
            const rFrom = sq(7, rank);
            if (
              board[sq(5, rank)] === EMPTY &&
              board[sq(6, rank)] === EMPTY &&
              board[rFrom] === piece(BLACK, ROOK)
            ) {
              moves.push({ from: kFrom, to: sq(6, rank), flag: 'castle', castleRook: rFrom, castleRookTo: sq(5, rank) });
            }
          }
          if (color === BLACK && castling.bQ) {
            const rFrom = sq(0, rank);
            if (
              board[sq(1, rank)] === EMPTY &&
              board[sq(2, rank)] === EMPTY &&
              board[sq(3, rank)] === EMPTY &&
              board[rFrom] === piece(BLACK, ROOK)
            ) {
              moves.push({ from: kFrom, to: sq(2, rank), flag: 'castle', castleRook: rFrom, castleRookTo: sq(3, rank) });
            }
          }
        }
      }
    }
  }
  return moves;
}

/** Filter castle paths attacked */
function filterCastleSafety(state, moves) {
  const { board, turn: color } = state;
  const opp = OPPONENT[color];
  return moves.filter((m) => {
    if (m.flag !== 'castle') return true;
    const rank = color === WHITE ? 7 : 0;
    const kFrom = sq(4, rank);
  const paths =
      m.to === sq(6, rank)
        ? [kFrom, sq(5, rank), sq(6, rank)]
        : [kFrom, sq(3, rank), sq(2, rank)];
    return paths.every((s) => !isSquareAttacked(board, opp, s));
  });
}

export function makeMove(state, move) {
  const next = cloneState(state);
  const { board } = next;
  const color = state.turn;
  const opp = OPPONENT[color];
  const moving = board[move.from];
  const pt = typeOf(moving);

  board[move.from] = EMPTY;
  if (move.flag === 'ep') {
    const capSq = sq(fileOf(move.to), rankOf(move.from));
    board[capSq] = EMPTY;
    board[move.to] = moving;
  } else if (move.flag === 'castle') {
    board[move.to] = moving;
    board[move.castleRookTo] = board[move.castleRook];
    board[move.castleRook] = EMPTY;
  } else {
    board[move.to] = move.promotion ? piece(color, move.promotion) : moving;
  }

  next.enPassant = -1;
  if (pt === PAWN) {
    const diff = Math.abs(rankOf(move.to) - rankOf(move.from));
    if (diff === 2) next.enPassant = sq(fileOf(move.from), (rankOf(move.from) + rankOf(move.to)) / 2);
    next.halfmove = 0;
  } else if (move.flag === 'capture' || move.flag === 'ep') {
    next.halfmove = 0;
  } else {
    next.halfmove = state.halfmove + 1;
  }

  if (pt === KING) {
    if (color === WHITE) {
      next.castling.wK = false;
      next.castling.wQ = false;
    } else {
      next.castling.bK = false;
      next.castling.bQ = false;
    }
  }
  if (pt === ROOK) {
    if (move.from === sq(0, 7)) next.castling.wQ = false;
    if (move.from === sq(7, 7)) next.castling.wK = false;
    if (move.from === sq(0, 0)) next.castling.bQ = false;
    if (move.from === sq(7, 0)) next.castling.bK = false;
  }
  if (move.flag === 'castle') {
    if (color === WHITE) {
      next.castling.wK = false;
      next.castling.wQ = false;
    } else {
      next.castling.bK = false;
      next.castling.bQ = false;
    }
  }

  if (color === BLACK) next.fullmove = state.fullmove + 1;
  next.turn = opp;
  return next;
}

export function generatesLegalMoves(state, squareFilter = -1) {
  let pseudo = generatePseudoLegalMoves(state, squareFilter);
  pseudo = filterCastleSafety(state, pseudo);
  const color = state.turn;
  /** @type {Move[]} */
  const legal = [];
  for (const m of pseudo) {
    const after = makeMove(state, m);
    if (!isInCheck(after.board, color)) legal.push(m);
  }
  return legal;
}

export function hasLegalMove(state) {
  return generatesLegalMoves(state).length > 0;
}