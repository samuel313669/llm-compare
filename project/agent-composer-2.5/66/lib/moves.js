import {
  FILES,
  RANKS,
  RED,
  BLACK,
  inPalace,
  crossedRiver,
} from './constants.js';

function empty(board, f, r) {
  return f >= 0 && f < FILES && r >= 0 && r < RANKS && board[r][f] === null;
}

function enemy(board, f, r, color) {
  const p = board[r]?.[f];
  return p && p.color !== color ? p : null;
}

function ally(board, f, r, color) {
  const p = board[r]?.[f];
  return p && p.color === color;
}

/** @typedef {{ fromFile: number, fromRank: number, toFile: number, toRank: number, capture?: Piece }} Move */

/**
 * @param {import('./constants.js').Piece[][]} board
 * @param {number} fromFile
 * @param {number} fromRank
 * @returns {Move[]}
 */
export function pseudoLegalMovesFrom(board, fromFile, fromRank) {
  const piece = board[fromRank][fromFile];
  if (!piece) return [];
  switch (piece.type) {
    case 'rook':
      return rookMoves(board, fromFile, fromRank, piece.color);
    case 'horse':
      return horseMoves(board, fromFile, fromRank, piece.color);
    case 'elephant':
      return elephantMoves(board, fromFile, fromRank, piece.color);
    case 'advisor':
      return advisorMoves(board, fromFile, fromRank, piece.color);
    case 'king':
      return kingMoves(board, fromFile, fromRank, piece.color);
    case 'cannon':
      return cannonMoves(board, fromFile, fromRank, piece.color);
    case 'pawn':
      return pawnMoves(board, fromFile, fromRank, piece.color);
    default:
      return [];
  }
}

function rookMoves(board, ff, fr, color) {
  const moves = [];
  const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
  for (const [df, dr] of dirs) {
    let f = ff + df;
    let r = fr + dr;
    while (empty(board, f, r)) {
      moves.push({ fromFile: ff, fromRank: fr, toFile: f, toRank: r });
      f += df;
      r += dr;
    }
    if (enemy(board, f, r, color)) {
      moves.push({
        fromFile: ff,
        fromRank: fr,
        toFile: f,
        toRank: r,
        capture: board[r][f],
      });
    }
  }
  return moves;
}

function horseMoves(board, ff, fr, color) {
  const moves = [];
  const legs = [
    { leg: [0, 1], jumps: [[1, 2], [-1, 2]] },
    { leg: [0, -1], jumps: [[1, -2], [-1, -2]] },
    { leg: [1, 0], jumps: [[2, 1], [2, -1]] },
    { leg: [-1, 0], jumps: [[-2, 1], [-2, -1]] },
  ];
  for (const { leg, jumps } of legs) {
    const lf = ff + leg[0];
    const lr = fr + leg[1];
    if (lf < 0 || lf >= FILES || lr < 0 || lr >= RANKS) continue;
    if (board[lr][lf]) continue;
    for (const [jf, jr] of jumps) {
      const tf = ff + jf;
      const tr = fr + jr;
      if (tf < 0 || tf >= FILES || tr < 0 || tr >= RANKS) continue;
      if (ally(board, tf, tr, color)) continue;
      const cap = enemy(board, tf, tr, color);
      moves.push({
        fromFile: ff,
        fromRank: fr,
        toFile: tf,
        toRank: tr,
        ...(cap ? { capture: cap } : {}),
      });
    }
  }
  return moves;
}

function elephantMoves(board, ff, fr, color) {
  const moves = [];
  const deltas = [[2, 2], [2, -2], [-2, 2], [-2, -2]];
  for (const [df, dr] of deltas) {
    const tf = ff + df;
    const tr = fr + dr;
    if (tf < 0 || tf >= FILES || tr < 0 || tr >= RANKS) continue;
    if (color === RED && tr <= 4) continue;
    if (color === BLACK && tr >= 5) continue;
    const eyeF = ff + df / 2;
    const eyeR = fr + dr / 2;
    if (board[eyeR][eyeF]) continue;
    if (ally(board, tf, tr, color)) continue;
    const cap = enemy(board, tf, tr, color);
    moves.push({
      fromFile: ff,
      fromRank: fr,
      toFile: tf,
      toRank: tr,
      ...(cap ? { capture: cap } : {}),
    });
  }
  return moves;
}

function advisorMoves(board, ff, fr, color) {
  const moves = [];
  const deltas = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (const [df, dr] of deltas) {
    const tf = ff + df;
    const tr = fr + dr;
    if (!inPalace(tf, tr, color)) continue;
    if (ally(board, tf, tr, color)) continue;
    const cap = enemy(board, tf, tr, color);
    moves.push({
      fromFile: ff,
      fromRank: fr,
      toFile: tf,
      toRank: tr,
      ...(cap ? { capture: cap } : {}),
    });
  }
  return moves;
}

function kingMoves(board, ff, fr, color) {
  const moves = [];
  const deltas = [[0, 1], [0, -1], [1, 0], [-1, 0]];
  for (const [df, dr] of deltas) {
    const tf = ff + df;
    const tr = fr + dr;
    if (!inPalace(tf, tr, color)) continue;
    if (ally(board, tf, tr, color)) continue;
    const cap = enemy(board, tf, tr, color);
    moves.push({
      fromFile: ff,
      fromRank: fr,
      toFile: tf,
      toRank: tr,
      ...(cap ? { capture: cap } : {}),
    });
  }
  return moves;
}

function cannonMoves(board, ff, fr, color) {
  const moves = [];
  const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
  for (const [df, dr] of dirs) {
    let f = ff + df;
    let r = fr + dr;
    while (empty(board, f, r)) {
      moves.push({ fromFile: ff, fromRank: fr, toFile: f, toRank: r });
      f += df;
      r += dr;
    }
    if (f < 0 || f >= FILES || r < 0 || r >= RANKS) continue;
    f += df;
    r += dr;
    while (empty(board, f, r)) {
      f += df;
      r += dr;
    }
    if (f < 0 || f >= FILES || r < 0 || r >= RANKS) continue;
    const cap = enemy(board, f, r, color);
    if (cap) {
      moves.push({
        fromFile: ff,
        fromRank: fr,
        toFile: f,
        toRank: r,
        capture: cap,
      });
    }
  }
  return moves;
}

function pawnMoves(board, ff, fr, color) {
  const moves = [];
  const forward = color === RED ? -1 : 1;
  const trF = fr + forward;
  if (trF >= 0 && trF < RANKS && !ally(board, ff, trF, color)) {
    const cap = enemy(board, ff, trF, color);
    moves.push({
      fromFile: ff,
      fromRank: fr,
      toFile: ff,
      toRank: trF,
      ...(cap ? { capture: cap } : {}),
    });
  }
  if (crossedRiver(fr, color)) {
    for (const df of [-1, 1]) {
      const tf = ff + df;
      const tr = fr;
      if (tf < 0 || tf >= FILES) continue;
      if (ally(board, tf, tr, color)) continue;
      const cap = enemy(board, tf, tr, color);
      moves.push({
        fromFile: ff,
        fromRank: fr,
        toFile: tf,
        toRank: tr,
        ...(cap ? { capture: cap } : {}),
      });
    }
  }
  return moves;
}

/**
 * @param {import('./constants.js').Piece[][]} board
 */
export function pseudoLegalMovesForColor(board, color) {
  const all = [];
  for (let r = 0; r < RANKS; r++) {
    for (let f = 0; f < FILES; f++) {
      const p = board[r][f];
      if (p && p.color === color) {
        all.push(...pseudoLegalMovesFrom(board, f, r));
      }
    }
  }
  return all;
}