import {
  FILES,
  RANKS,
  opposite,
  cloneBoard,
  kingPosition,
} from './constants.js';
import {
  pseudoLegalMovesFrom,
  pseudoLegalMovesForColor,
} from './moves.js';

/**
 * @param {import('./constants.js').Piece[][]} board
 */
export function applyMove(board, move) {
  const next = cloneBoard(board);
  const piece = next[move.fromRank][move.fromFile];
  next[move.fromRank][move.fromFile] = null;
  next[move.toRank][move.toFile] = piece;
  return next;
}

/**
 * Kings face each other on same file with no pieces between.
 * @param {import('./constants.js').Piece[][]} board
 */
export function kingsFacing(board) {
  const rk = kingPosition(board, 'red');
  const bk = kingPosition(board, 'black');
  if (!rk || !bk || rk.file !== bk.file) return false;
  const f = rk.file;
  const lo = Math.min(rk.rank, bk.rank);
  const hi = Math.max(rk.rank, bk.rank);
  for (let r = lo + 1; r < hi; r++) {
    if (board[r][f]) return false;
  }
  return true;
}

/**
 * Is `color`'s king attacked?
 * @param {import('./constants.js').Piece[][]} board
 * @param {import('./constants.js').Color} color
 */
export function isInCheck(board, color) {
  const k = kingPosition(board, color);
  if (!k) return false;
  const attacker = opposite(color);
  for (let r = 0; r < RANKS; r++) {
    for (let f = 0; f < FILES; f++) {
      const p = board[r][f];
      if (!p || p.color !== attacker) continue;
      const moves = pseudoLegalMovesFrom(board, f, r);
      if (moves.some((m) => m.toFile === k.file && m.toRank === k.rank)) {
        return true;
      }
    }
  }
  if (kingsFacing(board)) return true;
  return false;
}

/**
 * @param {import('./constants.js').Piece[][]} board
 * @param {import('./moves.js').Move} move
 * @param {import('./constants.js').Color} color
 */
export function isLegalMove(board, move, color) {
  const piece = board[move.fromRank]?.[move.fromFile];
  if (!piece || piece.color !== color) return false;
  const pseudo = pseudoLegalMovesFrom(board, move.fromFile, move.fromRank);
  const match = pseudo.find(
    (m) => m.toFile === move.toFile && m.toRank === move.toRank,
  );
  if (!match) return false;
  if (match.capture?.type === 'king') return false;
  const after = applyMove(board, move);
  if (kingsFacing(after)) return false;
  if (isInCheck(after, color)) return false;
  return true;
}

/**
 * @param {import('./constants.js').Piece[][]} board
 * @param {import('./constants.js').Color} color
 */
export function legalMovesForColor(board, color) {
  const pseudo = pseudoLegalMovesForColor(board, color);
  return pseudo.filter((m) => isLegalMove(board, m, color));
}

/**
 * @param {import('./constants.js').Piece[][]} board
 * @param {import('./constants.js').Color} color
 * @returns {'playing'|'checkmate'|'stalemate'}
 */
export function gameStatus(board, color) {
  const legal = legalMovesForColor(board, color);
  const inCheck = isInCheck(board, color);
  if (legal.length === 0) {
    return inCheck ? 'checkmate' : 'stalemate';
  }
  return 'playing';
}