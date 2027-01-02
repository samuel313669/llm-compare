import { BLACK, MATERIAL, QUEEN, WHITE, typeOf, EMPTY } from '../chess/constants.js';
import { generatesLegalMoves, makeMove } from '../chess/moves.js';
import { getGameStatus } from '../chess/game.js';
import { evaluate } from './evaluate.js';

function moveScore(state, move) {
  const board = state.board;
  const captured = board[move.to];
  const attacker = typeOf(board[move.from]);
  let score = 0;
  if (captured !== EMPTY || move.flag === 'ep') {
    const capType = move.flag === 'ep' ? 1 : typeOf(captured);
    score += 10000 + MATERIAL[capType] * 10 - MATERIAL[attacker];
  }
  if (move.promotion) score += MATERIAL[move.promotion];
  if (move.flag === 'castle') score += 30;
  return score;
}

function orderMoves(state, moves) {
  return moves
    .map((m, i) => ({ m, i, s: moveScore(state, m) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.m);
}

function terminalScore(state) {
  const st = getGameStatus(state);
  const side = state.turn;
  if (st.status === 'checkmate') {
    return side === WHITE ? -500000 : 500000;
  }
  if (st.status === 'stalemate' || st.status === 'draw_insufficient') {
    return 0;
  }
  return null;
}

export function alphabeta(state, depth, alpha, beta, maximizing) {
  const term = terminalScore(state);
  if (term !== null) return term;
  if (depth === 0) return evaluate(state);

  const moves = orderMoves(state, generatesLegalMoves(state));
  if (moves.length === 0) {
    return evaluate(state);
  }

  if (maximizing) {
    let value = -Infinity;
    for (const m of moves) {
      const child = makeMove(state, m);
      value = Math.max(value, alphabeta(child, depth - 1, alpha, beta, false));
      alpha = Math.max(alpha, value);
      if (beta <= alpha) break;
    }
    return value;
  }
  let value = Infinity;
  for (const m of moves) {
    const child = makeMove(state, m);
    value = Math.min(value, alphabeta(child, depth - 1, alpha, beta, true));
    beta = Math.min(beta, value);
    if (beta <= alpha) break;
  }
  return value;
}

/**
 * @param {import('../chess/state.js').GameState} state
 * @param {import('../chess/constants.js').Color} aiColor
 * @param {'beginner'|'intermediate'|'master'} difficulty
 */
export function pickBestMove(state, aiColor, difficulty) {
  const depthMap = { beginner: 2, intermediate: 3, master: 4 };
  const depth = depthMap[difficulty] ?? 3;
  const moves = orderMoves(state, generatesLegalMoves(state));
  if (moves.length === 0) return null;

  const maximizing = state.turn === WHITE;
  let best = moves[0];
  let bestScore = maximizing ? -Infinity : Infinity;

  const candidates = [];
  for (const m of moves) {
    const applied = m.promotion ? { ...m, promotion: QUEEN } : m;
    const childState = makeMove(state, applied);
    const score = alphabeta(childState, depth - 1, -Infinity, Infinity, !maximizing);
    candidates.push({ m: applied, score });
    if (maximizing) {
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    } else if (score < bestScore) {
      bestScore = score;
      best = m;
    }
  }

  if (difficulty === 'beginner') {
    candidates.sort((a, b) => b.score - a.score);
    const top = candidates.slice(0, Math.min(3, candidates.length));
  const pick = top[Math.floor(Math.random() * top.length)];
    return pick.m.promotion ? { ...pick.m, promotion: QUEEN } : pick.m;
  }

  return best.promotion ? { ...best, promotion: QUEEN } : best;
}