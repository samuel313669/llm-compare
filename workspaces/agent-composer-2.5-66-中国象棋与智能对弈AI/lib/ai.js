import { RED, opposite } from './constants.js';
import { legalMovesForColor, applyMove, gameStatus } from './rules.js';
import { evaluate, captureValue } from './eval.js';

/** @typedef {import('./moves.js').Move} Move */

const DEPTH_BY_LEVEL = { easy: 2, medium: 3, hard: 4 };

function orderMoves(moves) {
  return [...moves].sort((a, b) => {
    const ca = a.capture ? captureValue(a.capture) : 0;
    const cb = b.capture ? captureValue(b.capture) : 0;
    return cb - ca;
  });
}

/**
 * @param {import('./constants.js').Piece[][]} board
 * @param {import('./constants.js').Color} color side to move
 */
function terminalScore(board, color) {
  const status = gameStatus(board, color);
  if (status === 'checkmate') {
    const winner = opposite(color);
    return winner === RED ? 100000 : -100000;
  }
  if (status === 'stalemate') {
    return color === RED ? -50000 : 50000;
  }
  return evaluate(board);
}

/**
 * @param {import('./constants.js').Piece[][]} board
 * @param {import('./constants.js').Color} color
 * @param {number} depth
 * @param {number} alpha
 * @param {number} beta
 */
function negamax(board, color, depth, alpha, beta) {
  const status = gameStatus(board, color);
  if (depth === 0 || status !== 'playing') {
    const base = terminalScore(board, color);
    return color === RED ? base : -base;
  }

  let moves = orderMoves(legalMovesForColor(board, color));
  let best = -Infinity;
  const next = opposite(color);

  for (const m of moves) {
    const child = applyMove(board, m);
    const score = -negamax(child, next, depth - 1, -beta, -alpha);
    best = Math.max(best, score);
    alpha = Math.max(alpha, score);
    if (alpha >= beta) break;
  }
  return best;
}

/**
 * @param {import('./constants.js').Piece[][]} board
 * @param {import('./constants.js').Color} aiColor
 * @param {'easy'|'medium'|'hard'} level
 */
export function pickBestMove(board, aiColor, level = 'medium') {
  const depth = DEPTH_BY_LEVEL[level] ?? 3;
  let moves = orderMoves(legalMovesForColor(board, aiColor));
  if (moves.length === 0) return null;

  let best = moves[0];
  let bestScore = -Infinity;
  const next = opposite(aiColor);

  for (const m of moves) {
    const child = applyMove(board, m);
    const score = -negamax(child, next, depth - 1, -Infinity, Infinity);
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

/**
 * @returns {Promise<Move | null>}
 */
export function pickBestMoveAsync(board, aiColor, level = 'medium') {
  return new Promise((resolve) => {
    const run = () => resolve(pickBestMove(board, aiColor, level));
    if (typeof globalThis.requestIdleCallback === 'function') {
      globalThis.requestIdleCallback(run, { timeout: 200 });
    } else {
      setTimeout(run, 0);
    }
  });
}