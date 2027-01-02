import { BLACK, BISHOP, EMPTY, KING, KNIGHT, PAWN, QUEEN, ROOK, typeOf, WHITE } from './constants.js';
import { isInCheck } from './attacks.js';
import { generatesLegalMoves } from './moves.js';

/** @typedef {'playing'|'checkmate'|'stalemate'|'draw_insufficient'} GameResult */

export function insufficientMaterial(board) {
  let whiteMinors = 0;
  let blackMinors = 0;
  let bishops = /** @type {number[]} */ ([]);
  let knights = /** @type {{color: import('./constants.js').Color, sq: number}[]} */ ([]);
  let pawnsRooksQueens = 0;

  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p === EMPTY) continue;
    const t = typeOf(p);
    const c = p > 0 ? WHITE : BLACK;
    if (t === KING) continue;
    if (t === PAWN || t === ROOK || t === QUEEN) {
      pawnsRooksQueens++;
      continue;
    }
    if (t === KNIGHT) knights.push({ color: c, sq: i });
    if (t === BISHOP) bishops.push({ sq: i, color: c });
    if (c === WHITE) whiteMinors++;
    else blackMinors++;
  }
  if (pawnsRooksQueens > 0) return false;

  const totalMinors = whiteMinors + blackMinors;
  if (totalMinors === 0) return true;
  if (totalMinors === 1 && knights.length === 1) return true;
  if (totalMinors === 1 && bishops.length === 1) return true;
  if (totalMinors === 2 && bishops.length === 2) {
    const [b1, b2] = bishops;
    const color1 = (b1.sq + (b1.sq >> 3)) & 1;
    const color2 = (b2.sq + (b2.sq >> 3)) & 1;
    if (b1.color !== b2.color && color1 === color2) return true;
  }
  return false;
}

/**
 * @param {import('./state.js').GameState} state
 * @returns {{ status: GameResult, winner: import('./constants.js').Color|null, inCheck: boolean }}
 */
export function getGameStatus(state) {
  const color = state.turn;
  const legal = generatesLegalMoves(state);
  const inCheck = isInCheck(state.board, color);
  if (insufficientMaterial(state.board)) {
    return { status: 'draw_insufficient', winner: null, inCheck };
  }
  if (legal.length > 0) {
    return { status: 'playing', winner: null, inCheck };
  }
  if (inCheck) {
    return { status: 'checkmate', winner: color === WHITE ? BLACK : WHITE, inCheck: true };
  }
  return { status: 'stalemate', winner: null, inCheck: false };
}