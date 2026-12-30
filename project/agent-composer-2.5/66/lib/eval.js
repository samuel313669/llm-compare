import { FILES, RANKS, RED, crossedRiver } from './constants.js';

const PIECE_VALUE = {
  king: 10000,
  rook: 450,
  cannon: 220,
  horse: 200,
  elephant: 120,
  advisor: 120,
  pawn: 30,
};

/** @param {number} file @param {number} rank @param {import('./constants.js').Piece} piece */
function pst(file, rank, piece) {
  const mirror = piece.color === RED ? rank : 9 - rank;
  const side = mirror <= 4 ? 'attack' : 'defense';
  let bonus = 0;
  switch (piece.type) {
    case 'pawn':
      if (crossedRiver(rank, piece.color)) bonus += 25;
      if (file === 4) bonus += 8;
      break;
    case 'horse':
      if (file === 1 || file === 7) bonus += 12;
      break;
    case 'rook':
      if (file === 4 || file === 5) bonus += 15;
      break;
    case 'cannon':
      if (rank === (piece.color === RED ? 7 : 2)) bonus += 10;
      break;
    case 'king':
      bonus += side === 'defense' ? 0 : -50;
      break;
    default:
      break;
  }
  return bonus;
}

/**
 * Positive score favors red.
 * @param {import('./constants.js').Piece[][]} board
 */
export function evaluate(board) {
  let score = 0;
  for (let r = 0; r < RANKS; r++) {
    for (let f = 0; f < FILES; f++) {
      const p = board[r][f];
      if (!p) continue;
      const v = PIECE_VALUE[p.type] + pst(f, r, p);
      score += p.color === RED ? v : -v;
    }
  }
  return score;
}

export function captureValue(piece) {
  return PIECE_VALUE[piece.type];
}