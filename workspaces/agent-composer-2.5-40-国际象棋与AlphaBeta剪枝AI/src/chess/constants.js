/** @typedef {'w'|'b'} Color */

export const WHITE = 'w';
export const BLACK = 'b';

/** Piece on board: positive = white, negative = black; magnitude = type */
export const EMPTY = 0;
export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;

export const PIECE_CHARS = {
  [PAWN]: 'P',
  [KNIGHT]: 'N',
  [BISHOP]: 'B',
  [ROOK]: 'R',
  [QUEEN]: 'Q',
  [KING]: 'K',
};

export const MATERIAL = {
  [PAWN]: 100,
  [KNIGHT]: 320,
  [BISHOP]: 330,
  [ROOK]: 500,
  [QUEEN]: 900,
  [KING]: 20000,
};

export const OPPONENT = { w: 'b', b: 'w' };

export const RANK = [8, 7, 6, 5, 4, 3, 2, 1];
export const FILE = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

/** @param {number} file 0-7 @param {number} rank 0-7 */
export function sq(file, rank) {
  return rank * 8 + file;
}

export function fileOf(s) {
  return s & 7;
}

export function rankOf(s) {
  return s >> 3;
}

export function colorOf(piece) {
  return piece > 0 ? WHITE : piece < 0 ? BLACK : null;
}

export function typeOf(piece) {
  return piece === 0 ? 0 : Math.abs(piece);
}

export function piece(color, type) {
  return color === WHITE ? type : -type;
}

/** @param {string} alg e.g. "e4" */
export function algToSq(alg) {
  const f = alg.charCodeAt(0) - 97;
  const r = 8 - parseInt(alg[1], 10);
  return sq(f, r);
}

export function sqToAlg(s) {
  return FILE[fileOf(s)] + RANK[rankOf(s)];
}