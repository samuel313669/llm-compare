// ============================================================================
// Pure Hand-Written Alpha-Beta Pruning Chess AI (Zero External Dependencies)
// Features:
// - Material + Classic Piece-Square Tables (MG & EG King PST, vertical mirror)
// - Negamax with Alpha-Beta Pruning, Iterative Deepening, Transposition Table
// - Move Ordering (PV/TT Move, Promotions, MVV-LVA, Killers, Castling, PST)
// - Quiescence Search (captures, queen promotions & check evasions)
// - 3 Difficulty Levels: beginner (1-2 ply + randomness), intermediate (3 ply),
//   master (4 ply + soft time safety guard)
// - Non-blocking chunked setTimeout Async API with clean cancellation
// ============================================================================

// #region node-imports
if (typeof module !== 'undefined' && module.exports) {
  var { PIECE, COLOR, MOVE_FLAG, oppositeColor, ChessEngine } = require('./engine.js');
}
// #endregion node-imports

// Exact Material Values (centipawns)
const PIECE_VALUES = Object.freeze({
  [PIECE.EMPTY]: 0,
  [PIECE.PAWN]: 100,
  [PIECE.KNIGHT]: 320,
  [PIECE.BISHOP]: 330,
  [PIECE.ROOK]: 500,
  [PIECE.QUEEN]: 900,
  [PIECE.KING]: 20000,
});

// Classic Piece-Square Tables from White's perspective (row 0 = rank 8, row 7 = rank 1)
// Mirrored vertically for Black via `sq ^ 56`.

const PST_PAWN = new Int16Array([
   0,  0,  0,  0,  0,  0,  0,  0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
   5,  5, 10, 25, 25, 10,  5,  5,
   0,  0,  0, 20, 20,  0,  0,  0,
   5, -5,-10,  0,  0,-10, -5,  5,
   5, 10, 10,-20,-20, 10, 10,  5,
   0,  0,  0,  0,  0,  0,  0,  0,
]);

const PST_KNIGHT = new Int16Array([
 -50,-40,-30,-30,-30,-30,-40,-50,
 -40,-20,  0,  0,  0,  0,-20,-40,
 -30,  0, 10, 15, 15, 10,  0,-30,
 -30,  5, 15, 20, 20, 15,  5,-30,
 -30,  0, 15, 20, 20, 15,  0,-30,
 -30,  5, 10, 15, 15, 10,  5,-30,
 -40,-20,  0,  5,  5,  0,-20,-40,
 -50,-40,-30,-30,-30,-30,-40,-50,
]);

const PST_BISHOP = new Int16Array([
 -20,-10,-10,-10,-10,-10,-10,-20,
 -10,  0,  0,  0,  0,  0,  0,-10,
 -10,  0,  5, 10, 10,  5,  0,-10,
 -10,  5,  5, 10, 10,  5,  5,-10,
 -10,  0, 10, 10, 10, 10,  0,-10,
 -10, 10, 10, 10, 10, 10, 10,-10,
 -10,  5,  0,  0,  0,  0,  5,-10,
 -20,-10,-10,-10,-10,-10,-10,-20,
]);

const PST_ROOK = new Int16Array([
   0,  0,  0,  0,  0,  0,  0,  0,
   5, 10, 10, 10, 10, 10, 10,  5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
   0,  0,  0,  5,  5,  0,  0,  0,
]);

const PST_QUEEN = new Int16Array([
 -20,-10,-10, -5, -5,-10,-10,-20,
 -10,  0,  0,  0,  0,  0,  0,-10,
 -10,  0,  5,  5,  5,  5,  0,-10,
  -5,  0,  5,  5,  5,  5,  0, -5,
  -5,  0,  5,  5,  5,  5,  0, -5,
 -10,  0,  5,  5,  5,  5,  0,-10,
 -10,  0,  5,  0,  0,  5,  0,-10,
 -20,-10,-10, -5, -5,-10,-10,-20,
]);

const PST_KING_MG = new Int16Array([
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -20,-30,-30,-40,-40,-30,-30,-20,
 -10,-20,-20,-20,-20,-20,-20,-10,
  20, 20,  0,  0,  0,  0, 20, 20,
  20, 30, 15,  0,  0, 10, 30, 20,
]);

const PST_KING_EG = new Int16Array([
 -50,-40,-30,-20,-20,-30,-40,-50,
 -30,-20,-10,  0,  0,-10,-20,-30,
 -30,-10, 20, 30, 30, 20,-10,-30,
 -30,-10, 30, 40, 40, 30,-10,-30,
 -30,-10, 30, 40, 40, 30,-10,-30,
 -30,-10, 20, 30, 30, 20,-10,-30,
 -30,-30,  0,  0,  0,  0,-30,-30,
 -50,-30,-30,-30,-30,-30,-30,-50,
]);

const PST_BY_TYPE = Object.freeze({
  [PIECE.PAWN]: PST_PAWN,
  [PIECE.KNIGHT]: PST_KNIGHT,
  [PIECE.BISHOP]: PST_BISHOP,
  [PIECE.ROOK]: PST_ROOK,
  [PIECE.QUEEN]: PST_QUEEN,
  [PIECE.KING]: PST_KING_MG,
});

const MATE_SCORE = 100000;
const MATE_THRESHOLD = 90000;
const INFINITY_SCORE = 1000000;
const ENDGAME_MATERIAL_THRESHOLD = 2600;
const MAX_Q_DEPTH = 6;
const MAX_PLY = 64;

// Transposition Table constants (65,536 entries ~ 1 MB flat typed arrays)
const TT_SIZE = 1 << 16;
const TT_MASK = TT_SIZE - 1;
const TT_EMPTY = 0;
const TT_EXACT = 1;
const TT_LOWER = 2;
const TT_UPPER = 3;

const AI_DIFFICULTY = Object.freeze({
  beginner: Object.freeze({
    id: 'beginner',
    depth: 2,
    useQuiescence: false,
    useTT: false,
    randomMargin: 130,
    maxCandidates: 5,
    softTimeLimitMs: 0,
  }),
  intermediate: Object.freeze({
    id: 'intermediate',
    depth: 3,
    useQuiescence: true,
    useTT: true,
    randomMargin: 0,
    maxCandidates: 1,
    softTimeLimitMs: 0,
  }),
  master: Object.freeze({
    id: 'master',
    depth: 4,
    useQuiescence: true,
    useTT: true,
    randomMargin: 0,
    maxCandidates: 1,
    softTimeLimitMs: 4500,
  }),
});

/**
 * Determine if the board is in the endgame phase:
 * Queens are off the board OR total non-pawn non-king material <= 2600.
 */
function isEndgamePosition(engine) {
  const board = engine.board;
  let nonPawnMaterial = 0;
  let queens = 0;

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (p === 0) continue;
    const type = p & 7;
    if (type !== PIECE.PAWN && type !== PIECE.KING) {
      nonPawnMaterial += PIECE_VALUES[type];
      if (type === PIECE.QUEEN) queens++;
    }
  }

  return queens === 0 || nonPawnMaterial <= ENDGAME_MATERIAL_THRESHOLD;
}

/**
 * Static board evaluation from White's perspective (centipawns).
 * Positive favors White, negative favors Black.
 * Vertically symmetric positions evaluate to exact opposite scores.
 */
function evaluateWhite(engine) {
  const board = engine.board;
  let score = 0;
  let nonPawnMaterial = 0;
  let queens = 0;
  let wKingSq = -1;
  let bKingSq = -1;

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (p === 0) continue;

    const type = p & 7;
    const isWhite = (p & 24) === COLOR.WHITE;

    if (type === PIECE.KING) {
      if (isWhite) {
        wKingSq = sq;
        score += PIECE_VALUES[PIECE.KING];
      } else {
        bKingSq = sq;
        score -= PIECE_VALUES[PIECE.KING];
      }
      continue;
    }

    const val = PIECE_VALUES[type];
    if (type !== PIECE.PAWN) {
      nonPawnMaterial += val;
      if (type === PIECE.QUEEN) queens++;
    }

    const pst = PST_BY_TYPE[type];
    if (isWhite) {
      score += val + pst[sq];
    } else {
      score -= val + pst[sq ^ 56];
    }
  }

  const kingPst = (queens === 0 || nonPawnMaterial <= ENDGAME_MATERIAL_THRESHOLD)
    ? PST_KING_EG
    : PST_KING_MG;

  if (wKingSq !== -1) score += kingPst[wKingSq];
  if (bKingSq !== -1) score -= kingPst[bKingSq ^ 56];

  return score === 0 ? 0 : score;
}

/**
 * Static board evaluation from the side-to-move's perspective (for Negamax).
 * Positive favors `engine.turn`, negative favors opponent.
 */
function evaluateForSideToMove(engine) {
  const wScore = evaluateWhite(engine);
  const s = engine.turn === COLOR.WHITE ? wScore : -wScore;
  return s === 0 ? 0 : s;
}

// ----------------------------------------------------------------------------
// Transposition Table & Search Context Helpers
// ----------------------------------------------------------------------------

function createTranspositionTable() {
  return {
    keyHi: new Uint32Array(TT_SIZE),
    keyLo: new Uint32Array(TT_SIZE),
    depth: new Int8Array(TT_SIZE),
    flag: new Uint8Array(TT_SIZE),
    score: new Int32Array(TT_SIZE),
    move: new Uint16Array(TT_SIZE),
  };
}

function clearTranspositionTable(tt) {
  tt.flag.fill(TT_EMPTY);
}

function scoreToTT(score, ply) {
  if (score > MATE_THRESHOLD) return score + ply;
  if (score < -MATE_THRESHOLD) return score - ply;
  return score;
}

function scoreFromTT(score, ply) {
  if (score > MATE_THRESHOLD) return score - ply;
  if (score < -MATE_THRESHOLD) return score + ply;
  return score;
}

function encodeMove(move) {
  return ((move.from << 6) | move.to) & 0xfff;
}

function createSearchContext(engine, options = {}) {
  const useRepetition = options.useRepetition !== false;

  // Snapshot existing game repetition table once (zero per-node string allocs)
  const gameHi = [];
  const gameLo = [];
  const gameCounts = [];

  if (useRepetition && engine.positionCounts) {
    const rootHi = engine.hashHi;
    const rootLo = engine.hashLo;
    for (const [key, count] of engine.positionCounts.entries()) {
      const sep = key.indexOf('_');
      if (sep === -1) continue;
      const hi = Number(key.slice(0, sep)) >>> 0;
      const lo = Number(key.slice(sep + 1)) >>> 0;
      // Subtract 1 from root position since ply=0 is tracked in pathHi/pathLo
      const adjusted = (hi === rootHi && lo === rootLo) ? count - 1 : count;
      if (adjusted > 0) {
        gameHi.push(hi);
        gameLo.push(lo);
        gameCounts.push(adjusted);
      }
    }
  }

  const pathHi = new Uint32Array(MAX_PLY + 8);
  const pathLo = new Uint32Array(MAX_PLY + 8);
  pathHi[0] = engine.hashHi;
  pathLo[0] = engine.hashLo;

  const tt = options.useTT ? (options.tt || createTranspositionTable()) : null;
  if (tt && options.clearTT !== false) {
    clearTranspositionTable(tt);
  }

  return {
    nodes: 0,
    useQuiescence: !!options.useQuiescence,
    maxQDepth: options.maxQDepth != null ? options.maxQDepth : MAX_Q_DEPTH,
    useTT: !!options.useTT,
    tt,
    useRepetition,
    gameHi,
    gameLo,
    gameCounts,
    pathHi,
    pathLo,
    killer1: new Uint16Array(MAX_PLY + 8),
    killer2: new Uint16Array(MAX_PLY + 8),
    checkTime: false,
    deadline: 0,
    aborted: false,
    isEndgame: isEndgamePosition(engine),
  };
}

/**
 * Fast repetition detection inside search (zero heap allocations).
 * Detects 2-fold repetition within the search path or 3-fold including game history.
 */
function isSearchRepetition(engine, ply, ctx) {
  if (engine.halfmove < 4) return false;
  const hi = engine.hashHi;
  const lo = engine.hashLo;

  // Check current search path (only same side-to-move plies, stepping by 2)
  const minPly = Math.max(0, ply - engine.halfmove);
  for (let p = ply - 2; p >= minPly; p -= 2) {
    if (ctx.pathHi[p] === hi && ctx.pathLo[p] === lo) {
      return true;
    }
  }

  // Check pre-search game history (2 prior occurrences + current = FIDE threefold draw)
  const gHi = ctx.gameHi;
  const gLo = ctx.gameLo;
  const gCounts = ctx.gameCounts;
  for (let i = 0; i < gHi.length; i++) {
    if (gHi[i] === hi && gLo[i] === lo && gCounts[i] >= 2) {
      return true;
    }
  }

  return false;
}

// ----------------------------------------------------------------------------
// Move Ordering (PV/TT, Promotions, MVV-LVA, Killers, Castling, PST Delta)
// ----------------------------------------------------------------------------

function scoreMove(move, isWhite, isEndgame, ttMoveCode, k1, k2) {
  const code = encodeMove(move);
  if (ttMoveCode !== 0 && code === ttMoveCode) {
    return 1000000;
  }

  let score = 0;
  const flags = move.flags;

  // 1. Promotions highest
  if (flags & MOVE_FLAG.PROMOTION) {
    score += 90000 + PIECE_VALUES[move.promotion];
  }

  // 2. Captures ordered by MVV-LVA (10 * victim - attacker; cap King attacker at 1000)
  if (flags & MOVE_FLAG.CAPTURE) {
    const victimType = move.captured & 7;
    const attackerType = move.piece & 7;
    const attackerVal = attackerType === PIECE.KING ? 1000 : PIECE_VALUES[attackerType];
    score += 10000 + 10 * PIECE_VALUES[victimType] - attackerVal;
    return score;
  }

  if (score > 0) return score;

  // 3. Killer quiet moves
  if (k1 !== 0 && code === k1) return 5000;
  if (k2 !== 0 && code === k2) return 4500;

  // 4. Castling bonus
  if (flags & (MOVE_FLAG.CASTLE_KING | MOVE_FLAG.CASTLE_QUEEN)) {
    score += 500;
  }

  // 5. Piece-Square Table delta heuristic
  const type = move.piece & 7;
  const pst = type === PIECE.KING
    ? (isEndgame ? PST_KING_EG : PST_KING_MG)
    : PST_BY_TYPE[type];
  if (isWhite) {
    score += pst[move.to] - pst[move.from];
  } else {
    score += pst[move.to ^ 56] - pst[move.from ^ 56];
  }

  return score;
}

function scoreMoveList(moves, engine, ply, ttMoveCode, ctx) {
  const len = moves.length;
  const scores = new Int32Array(len);
  const isWhite = engine.turn === COLOR.WHITE;
  const isEndgame = ctx.isEndgame;
  const k1 = ply < MAX_PLY ? ctx.killer1[ply] : 0;
  const k2 = ply < MAX_PLY ? ctx.killer2[ply] : 0;

  for (let i = 0; i < len; i++) {
    scores[i] = scoreMove(moves[i], isWhite, isEndgame, ttMoveCode, k1, k2);
  }
  return scores;
}

/**
 * Incremental selection sort step: brings highest-scored remaining move to index `idx`.
 * Faster than full Array.sort when Alpha-Beta cuts off early.
 */
function pickBestMove(moves, scores, idx) {
  let bestIdx = idx;
  let bestScore = scores[idx];
  const len = moves.length;

  for (let j = idx + 1; j < len; j++) {
    if (scores[j] > bestScore) {
      bestScore = scores[j];
      bestIdx = j;
    }
  }

  if (bestIdx !== idx) {
    const tmpMove = moves[idx];
    moves[idx] = moves[bestIdx];
    moves[bestIdx] = tmpMove;

    const tmpScore = scores[idx];
    scores[idx] = scores[bestIdx];
    scores[bestIdx] = tmpScore;
  }
}

function recordKiller(ctx, ply, move) {
  if (ply >= MAX_PLY) return;
  const code = encodeMove(move);
  if (ctx.killer1[ply] !== code) {
    ctx.killer2[ply] = ctx.killer1[ply];
    ctx.killer1[ply] = code;
  }
}

// ----------------------------------------------------------------------------
// Core Search Routines: Plain Minimax, Quiescence, Alpha-Beta Negamax
// ----------------------------------------------------------------------------

function plainNegamax(engine, depth, ply, state) {
  state.nodes++;

  if (ply > 0 && (engine.halfmove >= 100 || engine.isInsufficientMaterial())) {
    return 0;
  }

  if (depth === 0) {
    if (engine.isInCheck(engine.turn)) {
      const evasions = engine.generateLegalMoves({ queenPromoOnly: true });
      if (evasions.length === 0) {
        return -MATE_SCORE + ply;
      }
    }
    return evaluateForSideToMove(engine);
  }

  const moves = engine.generateLegalMoves({ queenPromoOnly: true });
  if (moves.length === 0) {
    return engine.isInCheck(engine.turn) ? (-MATE_SCORE + ply) : 0;
  }

  let bestScore = -INFINITY_SCORE;
  for (let i = 0; i < moves.length; i++) {
    const undo = engine.makeMoveRaw(moves[i]);
    const raw = -plainNegamax(engine, depth - 1, ply + 1, state);
    const score = raw === 0 ? 0 : raw;
    engine.unmakeMoveRaw(undo);
    if (score > bestScore) {
      bestScore = score;
    }
  }

  return bestScore === 0 ? 0 : bestScore;
}

/**
 * Plain Minimax (Negamax) without Alpha-Beta pruning.
 * Used as a ground-truth reference to verify Alpha-Beta score equivalence & pruning ratio.
 */
function searchPlainMinimax(engine, depth) {
  const t0 = Date.now();
  const snap = engine.clone();
  const state = { nodes: 1 };

  if (depth <= 0) {
    return {
      move: null,
      score: evaluateForSideToMove(snap),
      depth: 0,
      nodes: 1,
      elapsedMs: Date.now() - t0,
    };
  }

  const moves = snap.generateLegalMoves({ queenPromoOnly: true });
  if (moves.length === 0) {
    return {
      move: null,
      score: snap.isInCheck(snap.turn) ? -MATE_SCORE : 0,
      depth: 0,
      nodes: 1,
      elapsedMs: Date.now() - t0,
    };
  }

  let bestScore = -INFINITY_SCORE;
  let bestMove = moves[0];

  for (let i = 0; i < moves.length; i++) {
    const move = moves[i];
    const undo = snap.makeMoveRaw(move);
    const raw = -plainNegamax(snap, depth - 1, 1, state);
    const score = raw === 0 ? 0 : raw;
    snap.unmakeMoveRaw(undo);

    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }

  return {
    move: bestMove,
    score: bestScore === 0 ? 0 : bestScore,
    depth,
    nodes: state.nodes,
    elapsedMs: Date.now() - t0,
  };
}

/**
 * Quiescence Search at horizon (depth === 0):
 * Resolves captures, queen promotions, and checks to avoid horizon-effect blunders.
 */
function quiescence(engine, alpha, beta, ply, qDepth, ctx) {
  ctx.nodes++;

  if (engine.halfmove >= 100 || engine.isInsufficientMaterial()) {
    return 0;
  }

  if (ctx.checkTime && (ctx.nodes & 2047) === 0 && Date.now() >= ctx.deadline) {
    ctx.aborted = true;
    return 0;
  }

  const inCheck = engine.isInCheck(engine.turn);

  if (inCheck) {
    const evasions = engine.generateLegalMoves({ queenPromoOnly: true });
    if (evasions.length === 0) {
      return -MATE_SCORE + ply;
    }
    if (qDepth <= 0) {
      return evaluateForSideToMove(engine);
    }

    const moveScores = scoreMoveList(evasions, engine, ply, 0, ctx);
    for (let i = 0; i < evasions.length; i++) {
      pickBestMove(evasions, moveScores, i);
      const move = evasions[i];
      const undo = engine.makeMoveRaw(move);
      const raw = -quiescence(engine, -beta, -alpha, ply + 1, qDepth - 1, ctx);
      const score = raw === 0 ? 0 : raw;
      engine.unmakeMoveRaw(undo);

      if (ctx.aborted) return 0;

      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha === 0 ? 0 : alpha;
  }

  // Stand-pat cutoff when not in check
  const standPat = evaluateForSideToMove(engine);
  if (standPat >= beta) {
    return beta;
  }
  if (standPat > alpha) {
    alpha = standPat;
  }

  if (qDepth <= 0) {
    return alpha === 0 ? 0 : alpha;
  }

  const tacticalMoves = engine.generateLegalMoves({ capturesOnly: true, queenPromoOnly: true });
  if (tacticalMoves.length === 0) {
    return alpha === 0 ? 0 : alpha;
  }

  const moveScores = scoreMoveList(tacticalMoves, engine, ply, 0, ctx);
  for (let i = 0; i < tacticalMoves.length; i++) {
    pickBestMove(tacticalMoves, moveScores, i);
    const move = tacticalMoves[i];

    const undo = engine.makeMoveRaw(move);
    const raw = -quiescence(engine, -beta, -alpha, ply + 1, qDepth - 1, ctx);
    const score = raw === 0 ? 0 : raw;
    engine.unmakeMoveRaw(undo);

    if (ctx.aborted) return 0;

    if (score >= beta) {
      return beta;
    }
    if (score > alpha) {
      alpha = score;
    }
  }

  return alpha === 0 ? 0 : alpha;
}

/**
 * Negamax with Alpha-Beta Pruning, Move Ordering, optional TT & Quiescence.
 */
function alphaBetaNegamax(engine, depth, alpha, beta, ply, ctx) {
  ctx.nodes++;

  if (ply > 0) {
    if (engine.halfmove >= 100 || engine.isInsufficientMaterial()) {
      return 0;
    }
    if (ctx.useRepetition && isSearchRepetition(engine, ply, ctx)) {
      return 0;
    }
  }

  if (ctx.checkTime && (ctx.nodes & 2047) === 0 && Date.now() >= ctx.deadline) {
    ctx.aborted = true;
    return 0;
  }

  const origAlpha = alpha;
  let ttMoveCode = 0;

  if (ctx.useTT && ctx.tt && ply > 0) {
    const tt = ctx.tt;
    const idx = engine.hashLo & TT_MASK;
    if (tt.flag[idx] !== TT_EMPTY && tt.keyHi[idx] === engine.hashHi && tt.keyLo[idx] === engine.hashLo) {
      ttMoveCode = tt.move[idx];
      if (tt.depth[idx] >= depth) {
        const ttVal = scoreFromTT(tt.score[idx], ply);
        const flag = tt.flag[idx];
        if (flag === TT_EXACT) return ttVal === 0 ? 0 : ttVal;
        if (flag === TT_LOWER && ttVal >= beta) return ttVal === 0 ? 0 : ttVal;
        if (flag === TT_UPPER && ttVal <= alpha) return ttVal === 0 ? 0 : ttVal;
      }
    }
  }

  if (depth === 0) {
    if (ctx.useQuiescence) {
      return quiescence(engine, alpha, beta, ply, ctx.maxQDepth, ctx);
    }
    if (engine.isInCheck(engine.turn)) {
      const evasions = engine.generateLegalMoves({ queenPromoOnly: true });
      if (evasions.length === 0) {
        return -MATE_SCORE + ply;
      }
    }
    return evaluateForSideToMove(engine);
  }

  const moves = engine.generateLegalMoves({ queenPromoOnly: true });
  if (moves.length === 0) {
    return engine.isInCheck(engine.turn) ? (-MATE_SCORE + ply) : 0;
  }

  const moveScores = scoreMoveList(moves, engine, ply, ttMoveCode, ctx);
  let bestScore = -INFINITY_SCORE;
  let bestMove = moves[0];

  for (let i = 0; i < moves.length; i++) {
    pickBestMove(moves, moveScores, i);
    const move = moves[i];

    const undo = engine.makeMoveRaw(move);
    if (ctx.useRepetition && ply + 1 < ctx.pathHi.length) {
      ctx.pathHi[ply + 1] = engine.hashHi;
      ctx.pathLo[ply + 1] = engine.hashLo;
    }

    const raw = -alphaBetaNegamax(engine, depth - 1, -beta, -alpha, ply + 1, ctx);
    const score = raw === 0 ? 0 : raw;
    engine.unmakeMoveRaw(undo);

    if (ctx.aborted) return 0;

    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }

    if (score > alpha) {
      alpha = score;
      if (alpha >= beta) {
        if (!(move.flags & (MOVE_FLAG.CAPTURE | MOVE_FLAG.PROMOTION))) {
          recordKiller(ctx, ply, move);
        }
        break;
      }
    }
  }

  if (ctx.useTT && ctx.tt && !ctx.aborted && ply > 0) {
    const tt = ctx.tt;
    const idx = engine.hashLo & TT_MASK;
    if (tt.flag[idx] === TT_EMPTY || tt.depth[idx] <= depth) {
      let flag = TT_EXACT;
      if (bestScore <= origAlpha) flag = TT_UPPER;
      else if (bestScore >= beta) flag = TT_LOWER;

      tt.keyHi[idx] = engine.hashHi;
      tt.keyLo[idx] = engine.hashLo;
      tt.depth[idx] = depth;
      tt.flag[idx] = flag;
      tt.score[idx] = scoreToTT(bestScore, ply);
      tt.move[idx] = bestMove ? encodeMove(bestMove) : 0;
    }
  }

  return bestScore === 0 ? 0 : bestScore;
}

/**
 * Single fixed-depth Alpha-Beta search helper (ideal for apples-to-apples testing
 * against `searchPlainMinimax` when called with `{ useQuiescence: false, useTT: false }`).
 */
function searchAlphaBeta(engine, depth, options = {}) {
  const t0 = Date.now();
  const snap = engine.clone();

  if (depth <= 0) {
    return {
      move: null,
      score: evaluateForSideToMove(snap),
      depth: 0,
      nodes: 1,
      elapsedMs: Date.now() - t0,
    };
  }

  const moves = snap.generateLegalMoves({ queenPromoOnly: true });
  if (moves.length === 0) {
    return {
      move: null,
      score: snap.isInCheck(snap.turn) ? -MATE_SCORE : 0,
      depth: 0,
      nodes: 1,
      elapsedMs: Date.now() - t0,
    };
  }

  const ctx = createSearchContext(snap, {
    useQuiescence: options.useQuiescence !== undefined ? options.useQuiescence : false,
    useTT: options.useTT !== undefined ? options.useTT : false,
    useRepetition: options.useRepetition !== undefined ? options.useRepetition : false,
    maxQDepth: options.maxQDepth,
    tt: options.tt,
  });
  ctx.nodes = 1;

  const moveScores = scoreMoveList(moves, snap, 0, 0, ctx);
  let alpha = -INFINITY_SCORE;
  const beta = INFINITY_SCORE;
  let bestScore = -INFINITY_SCORE;
  let bestMove = moves[0];

  for (let i = 0; i < moves.length; i++) {
    pickBestMove(moves, moveScores, i);
    const move = moves[i];

    const undo = snap.makeMoveRaw(move);
    if (ctx.useRepetition) {
      ctx.pathHi[1] = snap.hashHi;
      ctx.pathLo[1] = snap.hashLo;
    }
    const raw = -alphaBetaNegamax(snap, depth - 1, -beta, -alpha, 1, ctx);
    const score = raw === 0 ? 0 : raw;
    snap.unmakeMoveRaw(undo);

    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
    if (score > alpha) {
      alpha = score;
    }
  }

  return {
    move: bestMove,
    score: bestScore === 0 ? 0 : bestScore,
    depth,
    nodes: ctx.nodes,
    elapsedMs: Date.now() - t0,
  };
}

/**
 * Evaluate a single forced root move (when only 1 legal move exists).
 */
function evaluateForcedMove(snap, move, t0) {
  const undo = snap.makeMoveRaw(move);
  let score;
  if (snap.halfmove >= 100 || snap.isInsufficientMaterial()) {
    score = 0;
  } else {
    const replies = snap.generateLegalMoves({ queenPromoOnly: true });
    if (replies.length === 0) {
      score = snap.isInCheck(snap.turn) ? (MATE_SCORE - 1) : 0;
    } else {
      const raw = -evaluateForSideToMove(snap);
      score = raw === 0 ? 0 : raw;
    }
  }
  snap.unmakeMoveRaw(undo);

  return {
    move,
    score,
    depth: 1,
    nodes: 1,
    elapsedMs: Date.now() - t0,
  };
}

/**
 * Select a move for Beginner difficulty from scored root moves with controlled randomness.
 * Always picks a 100% legal move; delivers Mate-in-1 when available; otherwise picks
 * with score-weighted randomness among top moves within `randomMargin` centipawns.
 */
function selectBeginnerMove(scoredMoves, cfg) {
  scoredMoves.sort((a, b) => b.score - a.score);
  const best = scoredMoves[0];

  // Always take immediate forced mate
  if (best.score >= MATE_THRESHOLD) {
    return best;
  }

  const cutoff = best.score - cfg.randomMargin;
  const candidates = [];
  for (let i = 0; i < scoredMoves.length && candidates.length < cfg.maxCandidates; i++) {
    if (scoredMoves[i].score >= cutoff) {
      candidates.push(scoredMoves[i]);
    } else {
      break;
    }
  }

  if (candidates.length === 1) return candidates[0];

  // Weighted random selection favoring higher-scored candidates
  let totalWeight = 0;
  const weights = new Float64Array(candidates.length);
  for (let i = 0; i < candidates.length; i++) {
    const diff = best.score - candidates[i].score;
    const w = 1 / (1 + diff / 45);
    weights[i] = w;
    totalWeight += w;
  }

  let r = Math.random() * totalWeight;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }

  return candidates[0];
}

/**
 * Order root moves placing `pvMove` first, followed by MVV-LVA / PST score.
 */
function orderRootMoves(moves, engine, pvMove, ctx) {
  const pvCode = pvMove ? encodeMove(pvMove) : 0;
  const scores = scoreMoveList(moves, engine, 0, pvCode, ctx);
  const paired = moves.map((m, i) => ({ move: m, score: scores[i] }));
  paired.sort((a, b) => b.score - a.score);
  for (let i = 0; i < paired.length; i++) {
    moves[i] = paired[i].move;
  }
}

// ----------------------------------------------------------------------------
// ChessAI Class (Synchronous + Non-blocking Chunked Async API with Cancel)
// ----------------------------------------------------------------------------

class ChessAI {
  constructor() {
    this._tt = createTranspositionTable();
    this._activeJobs = new Set();
    this._nextJobId = 1;
  }

  evaluateWhite(engine) {
    return evaluateWhite(engine);
  }

  evaluateForSideToMove(engine) {
    return evaluateForSideToMove(engine);
  }

  searchPlainMinimax(engine, depth) {
    return searchPlainMinimax(engine, depth);
  }

  searchAlphaBeta(engine, depth, options) {
    return searchAlphaBeta(engine, depth, options);
  }

  /**
   * Cancel all currently running asynchronous searches on this AI instance.
   */
  cancelCurrent() {
    for (const job of Array.from(this._activeJobs)) {
      job.cancel();
    }
  }

  /**
   * Synchronous best-move search for 'beginner', 'intermediate', or 'master'.
   * Does not mutate `engine`.
   * Returns `{ move, score, depth, nodes, elapsedMs }`.
   */
  findBestMove(engine, difficulty = 'intermediate') {
    const cfg = AI_DIFFICULTY[difficulty] || AI_DIFFICULTY.intermediate;
    const t0 = Date.now();
    const snap = engine.clone();
    const rootMoves = snap.generateLegalMoves({ queenPromoOnly: true });

    if (rootMoves.length === 0) {
      return {
        move: null,
        score: snap.isInCheck(snap.turn) ? -MATE_SCORE : 0,
        depth: 0,
        nodes: 0,
        elapsedMs: Date.now() - t0,
      };
    }

    if (rootMoves.length === 1) {
      return evaluateForcedMove(snap, rootMoves[0], t0);
    }

    const ctx = createSearchContext(snap, {
      useQuiescence: cfg.useQuiescence,
      useTT: cfg.useTT,
      useRepetition: true,
      tt: cfg.useTT ? this._tt : null,
      clearTT: true,
    });

    // Beginner mode: score all root moves at depth 2 and pick with controlled randomness
    if (cfg.randomMargin > 0) {
      ctx.nodes = 1;
      orderRootMoves(rootMoves, snap, null, ctx);
      const scored = [];

      for (let i = 0; i < rootMoves.length; i++) {
        const move = rootMoves[i];
        const undo = snap.makeMoveRaw(move);
        ctx.pathHi[1] = snap.hashHi;
        ctx.pathLo[1] = snap.hashLo;
        const raw = -alphaBetaNegamax(snap, cfg.depth - 1, -INFINITY_SCORE, INFINITY_SCORE, 1, ctx);
        const score = raw === 0 ? 0 : raw;
        snap.unmakeMoveRaw(undo);
        scored.push({ move, score });
      }

      const chosen = selectBeginnerMove(scored, cfg);
      return {
        move: chosen.move,
        score: chosen.score,
        depth: cfg.depth,
        nodes: ctx.nodes,
        elapsedMs: Date.now() - t0,
      };
    }

    // Intermediate / Master mode: Iterative Deepening from depth 1 to cfg.depth
    orderRootMoves(rootMoves, snap, null, ctx);
    let completedMove = rootMoves[0];
    let completedScore = 0;
    let completedDepth = 0;

    for (let d = 1; d <= cfg.depth; d++) {
      // Soft time safety guard activates only on depth >= 4 after depth 3 completed
      if (cfg.softTimeLimitMs > 0 && d >= 4 && completedDepth >= 3) {
        ctx.checkTime = true;
        ctx.deadline = t0 + cfg.softTimeLimitMs;
        if (Date.now() >= ctx.deadline) break;
      } else {
        ctx.checkTime = false;
      }

      ctx.aborted = false;
      ctx.nodes++;

      if (d > 1) {
        orderRootMoves(rootMoves, snap, completedMove, ctx);
      }

      let alpha = -INFINITY_SCORE;
      const beta = INFINITY_SCORE;
      let iterBestMove = rootMoves[0];
      let iterBestScore = -INFINITY_SCORE;

      for (let i = 0; i < rootMoves.length; i++) {
        const move = rootMoves[i];
        const undo = snap.makeMoveRaw(move);
        ctx.pathHi[1] = snap.hashHi;
        ctx.pathLo[1] = snap.hashLo;

        const raw = -alphaBetaNegamax(snap, d - 1, -beta, -alpha, 1, ctx);
        const score = raw === 0 ? 0 : raw;
        snap.unmakeMoveRaw(undo);

        if (ctx.aborted) break;

        if (score > iterBestScore) {
          iterBestScore = score;
          iterBestMove = move;
        }
        if (score > alpha) {
          alpha = score;
        }
      }

      if (ctx.aborted) {
        // Keep last fully completed iteration (depth >= 3)
        break;
      }

      completedMove = iterBestMove;
      completedScore = iterBestScore === 0 ? 0 : iterBestScore;
      completedDepth = d;

      // Early exit if a forced winning mate is already found
      if (completedScore > MATE_THRESHOLD) {
        break;
      }
    }

    return {
      move: completedMove,
      score: completedScore,
      depth: completedDepth,
      nodes: ctx.nodes,
      elapsedMs: Date.now() - t0,
    };
  }

  /**
   * Non-blocking asynchronous search using chunked setTimeout slices so browser UI
   * rendering and thinking animations remain smooth.
   * Clones `engine` immediately so external mutations cannot corrupt search state.
   * Returns `{ cancel() }` to abort search cleanly without invoking `onDone`.
   */
  findBestMoveAsync(engine, difficulty = 'intermediate', onDone) {
    if (typeof difficulty === 'function') {
      onDone = difficulty;
      difficulty = 'intermediate';
    }

    const cfg = AI_DIFFICULTY[difficulty] || AI_DIFFICULTY.intermediate;
    const t0 = Date.now();
    // Snapshot immediately so UI/user mutations never corrupt search state
    const snap = engine.clone();

    // Reuse instance TT if no concurrent async job is active, otherwise isolate
    const tt = cfg.useTT
      ? (this._activeJobs.size === 0 ? this._tt : createTranspositionTable())
      : null;

    const job = {
      id: this._nextJobId++,
      cancelled: false,
      timerId: null,
      cancel: () => {
        if (job.cancelled) return;
        job.cancelled = true;
        if (job.timerId !== null) {
          clearTimeout(job.timerId);
          job.timerId = null;
        }
        this._activeJobs.delete(job);
      },
    };

    this._activeJobs.add(job);

    const finish = (result) => {
      if (job.cancelled) return;
      job.timerId = null;
      this._activeJobs.delete(job);
      if (typeof onDone === 'function') {
        onDone(result);
      }
    };

    const CHUNK_BUDGET_MS = 12;

    let initialized = false;
    let rootMoves = null;
    let ctx = null;

    // State for Beginner mode
    let beginnerIdx = 0;
    let beginnerScored = null;

    // State for Iterative Deepening mode
    let currentDepth = 1;
    let rootIdx = 0;
    let alpha = -INFINITY_SCORE;
    let iterBestMove = null;
    let iterBestScore = -INFINITY_SCORE;
    let completedMove = null;
    let completedScore = 0;
    let completedDepth = 0;

    const step = () => {
      job.timerId = null;
      if (job.cancelled) return;

      if (!initialized) {
        initialized = true;
        rootMoves = snap.generateLegalMoves({ queenPromoOnly: true });

        if (rootMoves.length === 0) {
          finish({
            move: null,
            score: snap.isInCheck(snap.turn) ? -MATE_SCORE : 0,
            depth: 0,
            nodes: 0,
            elapsedMs: Date.now() - t0,
          });
          return;
        }

        if (rootMoves.length === 1) {
          finish(evaluateForcedMove(snap, rootMoves[0], t0));
          return;
        }

        ctx = createSearchContext(snap, {
          useQuiescence: cfg.useQuiescence,
          useTT: cfg.useTT,
          useRepetition: true,
          tt,
          clearTT: true,
        });

        orderRootMoves(rootMoves, snap, null, ctx);

        if (cfg.randomMargin > 0) {
          ctx.nodes = 1;
          beginnerIdx = 0;
          beginnerScored = [];
        } else {
          currentDepth = 1;
          rootIdx = 0;
          alpha = -INFINITY_SCORE;
          iterBestMove = rootMoves[0];
          iterBestScore = -INFINITY_SCORE;
          completedMove = rootMoves[0];
          completedScore = 0;
          completedDepth = 0;
          ctx.nodes++;
        }
      }

      const chunkStart = Date.now();

      // Beginner chunked execution
      if (cfg.randomMargin > 0) {
        while (beginnerIdx < rootMoves.length) {
          if (job.cancelled) return;
          const move = rootMoves[beginnerIdx++];
          const undo = snap.makeMoveRaw(move);
          ctx.pathHi[1] = snap.hashHi;
          ctx.pathLo[1] = snap.hashLo;
          const raw = -alphaBetaNegamax(snap, cfg.depth - 1, -INFINITY_SCORE, INFINITY_SCORE, 1, ctx);
          const score = raw === 0 ? 0 : raw;
          snap.unmakeMoveRaw(undo);
          beginnerScored.push({ move, score });

          if (beginnerIdx < rootMoves.length && Date.now() - chunkStart >= CHUNK_BUDGET_MS) {
            job.timerId = setTimeout(step, 0);
            return;
          }
        }

        const chosen = selectBeginnerMove(beginnerScored, cfg);
        finish({
          move: chosen.move,
          score: chosen.score,
          depth: cfg.depth,
          nodes: ctx.nodes,
          elapsedMs: Date.now() - t0,
        });
        return;
      }

      // Intermediate / Master chunked iterative deepening
      while (currentDepth <= cfg.depth) {
        if (job.cancelled) return;

        if (cfg.softTimeLimitMs > 0 && currentDepth >= 4 && completedDepth >= 3) {
          ctx.checkTime = true;
          ctx.deadline = t0 + cfg.softTimeLimitMs;
          if (Date.now() >= ctx.deadline) {
            break;
          }
        } else {
          ctx.checkTime = false;
        }

        while (rootIdx < rootMoves.length) {
          if (job.cancelled) return;
          const move = rootMoves[rootIdx++];

          const undo = snap.makeMoveRaw(move);
          ctx.pathHi[1] = snap.hashHi;
          ctx.pathLo[1] = snap.hashLo;

          const raw = -alphaBetaNegamax(snap, currentDepth - 1, -INFINITY_SCORE, -alpha, 1, ctx);
          const score = raw === 0 ? 0 : raw;
          snap.unmakeMoveRaw(undo);

          if (ctx.aborted) {
            finish({
              move: completedMove,
              score: completedScore,
              depth: completedDepth,
              nodes: ctx.nodes,
              elapsedMs: Date.now() - t0,
            });
            return;
          }

          if (score > iterBestScore) {
            iterBestScore = score;
            iterBestMove = move;
          }
          if (score > alpha) {
            alpha = score;
          }

          if (rootIdx < rootMoves.length && Date.now() - chunkStart >= CHUNK_BUDGET_MS) {
            job.timerId = setTimeout(step, 0);
            return;
          }
        }

        // Completed depth `currentDepth`
        completedMove = iterBestMove;
        completedScore = iterBestScore === 0 ? 0 : iterBestScore;
        completedDepth = currentDepth;

        if (completedScore > MATE_THRESHOLD || currentDepth >= cfg.depth) {
          break;
        }

        // Advance to next depth and yield to browser event loop
        currentDepth++;
        orderRootMoves(rootMoves, snap, completedMove, ctx);
        rootIdx = 0;
        alpha = -INFINITY_SCORE;
        iterBestMove = rootMoves[0];
        iterBestScore = -INFINITY_SCORE;
        ctx.aborted = false;
        ctx.nodes++;

        job.timerId = setTimeout(step, 0);
        return;
      }

      finish({
        move: completedMove,
        score: completedScore,
        depth: completedDepth,
        nodes: ctx.nodes,
        elapsedMs: Date.now() - t0,
      });
    };

    // Always start asynchronously on a future tick so callers can attach/cancel safely
    job.timerId = setTimeout(step, 0);

    return {
      cancel: () => job.cancel(),
    };
  }
}

// #region node-exports
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    PIECE_VALUES,
    PST_PAWN,
    PST_KNIGHT,
    PST_BISHOP,
    PST_ROOK,
    PST_QUEEN,
    PST_KING_MG,
    PST_KING_EG,
    PST_BY_TYPE,
    MATE_SCORE,
    MATE_THRESHOLD,
    AI_DIFFICULTY,
    isEndgamePosition,
    evaluateWhite,
    evaluateForSideToMove,
    searchPlainMinimax,
    searchAlphaBeta,
    ChessAI,
  };
}
// #endregion node-exports
