import {
  BISHOP,
  BLACK,
  EMPTY,
  fileOf,
  KING,
  KNIGHT,
  PAWN,
  piece,
  QUEEN,
  rankOf,
  ROOK,
  sq,
  typeOf,
  WHITE,
} from './constants.js';

export const KNIGHT_DELTAS = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

export const KING_DELTAS = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

export const ROOK_DIRS = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
];
export const BISHOP_DIRS = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

function onBoard(f, r) {
  return f >= 0 && f < 8 && r >= 0 && r < 8;
}

/**
 * @param {Int8Array} board
 * @param {import('./constants.js').Color} byColor
 * @param {number} targetSq
 */
export function isSquareAttacked(board, byColor, targetSq) {
  const tf = fileOf(targetSq);
  const tr = rankOf(targetSq);
  const pawnDir = byColor === WHITE ? 1 : -1;
  for (const df of [-1, 1]) {
    const f = tf + df;
    const r = tr - pawnDir;
    if (!onBoard(f, r)) continue;
    const p = board[sq(f, r)];
    if (p !== EMPTY && typeOf(p) === PAWN && (p > 0 ? WHITE : BLACK) === byColor) {
      return true;
    }
  }

  for (const [df, dr] of KNIGHT_DELTAS) {
    const f = tf + df;
    const r = tr + dr;
    if (!onBoard(f, r)) continue;
    const p = board[sq(f, r)];
    if (p !== EMPTY && typeOf(p) === KNIGHT && (p > 0 ? WHITE : BLACK) === byColor) {
      return true;
    }
  }

  for (const [df, dr] of KING_DELTAS) {
    const f = tf + df;
    const r = tr + dr;
    if (!onBoard(f, r)) continue;
    const p = board[sq(f, r)];
    if (p !== EMPTY && typeOf(p) === KING && (p > 0 ? WHITE : BLACK) === byColor) {
      return true;
    }
  }

  for (const [df, dr] of ROOK_DIRS) {
    let f = tf + df;
    let r = tr + dr;
    while (onBoard(f, r)) {
      const p = board[sq(f, r)];
      if (p !== EMPTY) {
        const c = p > 0 ? WHITE : BLACK;
        if (c === byColor) {
          const t = typeOf(p);
          if (t === ROOK || t === QUEEN) return true;
        }
        break;
      }
      f += df;
      r += dr;
    }
  }

  for (const [df, dr] of BISHOP_DIRS) {
    let f = tf + df;
    let r = tr + dr;
    while (onBoard(f, r)) {
      const p = board[sq(f, r)];
      if (p !== EMPTY) {
        const c = p > 0 ? WHITE : BLACK;
        if (c === byColor) {
          const t = typeOf(p);
          if (t === BISHOP || t === QUEEN) return true;
        }
        break;
      }
      f += df;
      r += dr;
    }
  }

  return false;
}

/** Find king square for color; -1 if missing */
export function findKing(board, color) {
  const target = piece(color, KING);
  for (let i = 0; i < 64; i++) {
    if (board[i] === target) return i;
  }
  return -1;
}

export function isInCheck(board, color) {
  const k = findKing(board, color);
  if (k < 0) return false;
  const opp = color === WHITE ? BLACK : WHITE;
  return isSquareAttacked(board, opp, k);
}