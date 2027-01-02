(function () {
  'use strict';

  var ChessApp = (window.ChessApp = window.ChessApp || {});
  var E = ChessApp.Engine;

  if (!E) {
    throw new Error('ChessApp.Engine must be loaded before ChessApp.AI');
  }

  var MATE_SCORE = 100000;
  var INF = 1000000;

  var PIECE_VALUES = {
    p: 100,
    n: 320,
    b: 330,
    r: 500,
    q: 900,
    k: 20000
  };

  // Classic Simplified Evaluation Function Piece-Square Tables (White's perspective, a8=0 .. h1=63)
  var PST = {
    p: [
       0,  0,  0,  0,  0,  0,  0,  0,
      50, 50, 50, 50, 50, 50, 50, 50,
      10, 10, 20, 30, 30, 20, 10, 10,
       5,  5, 10, 25, 25, 10,  5,  5,
       0,  0,  0, 20, 20,  0,  0,  0,
       5, -5,-10,  0,  0,-10, -5,  5,
       5, 10, 10,-20,-20, 10, 10,  5,
       0,  0,  0,  0,  0,  0,  0,  0
    ],
    n: [
      -50,-40,-30,-30,-30,-30,-40,-50,
      -40,-20,  0,  0,  0,  0,-20,-40,
      -30,  0, 10, 15, 15, 10,  0,-30,
      -30,  5, 15, 20, 20, 15,  5,-30,
      -30,  0, 15, 20, 20, 15,  0,-30,
      -30,  5, 10, 15, 15, 10,  5,-30,
      -40,-20,  0,  5,  5,  0,-20,-40,
      -50,-40,-30,-30,-30,-30,-40,-50
    ],
    b: [
      -20,-10,-10,-10,-10,-10,-10,-20,
      -10,  0,  0,  0,  0,  0,  0,-10,
      -10,  0,  5, 10, 10,  5,  0,-10,
      -10,  5,  5, 10, 10,  5,  5,-10,
      -10,  0, 10, 10, 10, 10,  0,-10,
      -10, 10, 10, 10, 10, 10, 10,-10,
      -10,  5,  0,  0,  0,  0,  5,-10,
      -20,-10,-10,-10,-10,-10,-10,-20
    ],
    r: [
       0,  0,  0,  0,  0,  0,  0,  0,
       5, 10, 10, 10, 10, 10, 10,  5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
       0,  0,  0,  5,  5,  0,  0,  0
    ],
    q: [
      -20,-10,-10, -5, -5,-10,-10,-20,
      -10,  0,  0,  0,  0,  0,  0,-10,
      -10,  0,  5,  5,  5,  5,  0,-10,
       -5,  0,  5,  5,  5,  5,  0, -5,
        0,  0,  5,  5,  5,  5,  0, -5,
      -10,  5,  5,  5,  5,  5,  0,-10,
      -10,  0,  5,  0,  0,  0,  0,-10,
      -20,-10,-10, -5, -5,-10,-10,-20
    ],
    k_mg: [
      -30,-40,-40,-50,-50,-40,-40,-30,
      -30,-40,-40,-50,-50,-40,-40,-30,
      -30,-40,-40,-50,-50,-40,-40,-30,
      -30,-40,-40,-50,-50,-40,-40,-30,
      -20,-30,-30,-40,-40,-30,-30,-20,
      -10,-20,-20,-20,-20,-20,-20,-10,
       20, 20,  0,  0,  0,  0, 20, 20,
       20, 30, 10,  0,  0, 10, 30, 20
    ],
    k_eg: [
      -50,-40,-30,-20,-20,-30,-40,-50,
      -30,-20,-10,  0,  0,-10,-20,-30,
      -30,-10, 20, 30, 30, 20,-10,-30,
      -30,-10, 30, 40, 40, 30,-10,-30,
      -30,-10, 30, 40, 40, 30,-10,-30,
      -30,-10, 20, 30, 30, 20,-10,-30,
      -30,-30,  0,  0,  0,  0,-30,-30,
      -50,-30,-30,-30,-30,-30,-30,-50
    ]
  };

  // Phase weights matching starting non-pawn material: 4*N(1) + 4*B(1) + 4*R(2) + 2*Q(4) = 24
  var PHASE_WEIGHTS = { p: 0, n: 1, b: 1, r: 2, q: 4, k: 0 };
  var MAX_PHASE = 24;

  var DIFFICULTIES = {
    easy: {
      id: 'easy',
      label: '入门',
      depth: 2,
      randomTopK: 4,
      blunderWindow: 160,
      useQuiescence: false,
      qDepth: 0
    },
    medium: {
      id: 'medium',
      label: '进阶',
      depth: 3,
      randomTopK: 1,
      blunderWindow: 0,
      useQuiescence: true,
      qDepth: 2
    },
    hard: {
      id: 'hard',
      label: '大师',
      depth: 4,
      randomTopK: 1,
      blunderWindow: 0,
      useQuiescence: true,
      qDepth: 3
    }
  };

  /**
   * Static evaluation from White's perspective (positive favors White, negative favors Black).
   * Combines material values with Piece-Square Tables and middlegame/endgame king interpolation.
   */
  function evaluate(state) {
    var board = state.board;
    var score = 0;
    var phase = 0;
    var wkIdx = -1;
    var bkIdx = -1;

    for (var i = 0; i < 64; i++) {
      var p = board[i];
      if (!p) continue;
      var color = p[0];
      var type = p[1];
      var val = PIECE_VALUES[type];
      var pstIdx = color === 'w' ? i : (i ^ 56);

      if (type === 'k') {
        if (color === 'w') wkIdx = i;
        else bkIdx = i;
        continue;
      }

      phase += PHASE_WEIGHTS[type];
      var positional = PST[type][pstIdx];
      if (color === 'w') {
        score += val + positional;
      } else {
        score -= val + positional;
      }
    }

    var mgPhase = phase > MAX_PHASE ? MAX_PHASE : phase;
    var egPhase = MAX_PHASE - mgPhase;

    if (wkIdx !== -1) {
      var wkScore = (PST.k_mg[wkIdx] * mgPhase + PST.k_eg[wkIdx] * egPhase) / MAX_PHASE;
      score += wkScore;
    }
    if (bkIdx !== -1) {
      var bkMirrored = bkIdx ^ 56;
      var bkScore = (PST.k_mg[bkMirrored] * mgPhase + PST.k_eg[bkMirrored] * egPhase) / MAX_PHASE;
      score -= bkScore;
    }

    return Math.round(score);
  }

  function evaluateRelative(state) {
    var s = evaluate(state);
    return state.turn === 'w' ? s : -s;
  }

  function moveKey(move) {
    return (move.from << 8) | (move.to << 2) | (move.promotion ? 1 : 0);
  }

  function scoreMoveForOrdering(move, pvKey, killerA, killerB) {
    if (pvKey && moveKey(move) === pvKey) return 1000000;

    var score = 0;
    // MVV-LVA for captures
    if (move.captured) {
      var victimVal = PIECE_VALUES[move.captured[1]] || 0;
      var attackerVal = PIECE_VALUES[move.piece[1]] || 0;
      score += 100000 + victimVal * 10 - attackerVal;
    }

    // Promotion bonus (default Queen promo prioritized high)
    if (move.promotion) {
      score += move.promotion === 'q' ? 90000 : 10000 + (PIECE_VALUES[move.promotion] || 0);
    }

    // Killer moves for quiet beta cutoffs
    if (!move.captured && !move.promotion) {
      var mk = moveKey(move);
      if (mk === killerA) score += 8000;
      else if (mk === killerB) score += 7000;
    }

    // Castling encourages king safety & improves search ordering
    if (move.flags & (E.FLAG_CASTLE_K | E.FLAG_CASTLE_Q)) {
      score += 600;
    }

    // Small PST delta heuristic for quiet moves
    var type = move.piece[1];
    var table = type === 'k' ? PST.k_mg : PST[type];
    if (table) {
      var isWhite = move.piece[0] === 'w';
      var fromIdx = isWhite ? move.from : (move.from ^ 56);
      var toIdx = isWhite ? move.to : (move.to ^ 56);
      score += (table[toIdx] - table[fromIdx]);
    }

    return score;
  }

  function orderMoves(moves, pvKey, killerA, killerB) {
    var scored = new Array(moves.length);
    for (var i = 0; i < moves.length; i++) {
      scored[i] = {
        move: moves[i],
        score: scoreMoveForOrdering(moves[i], pvKey, killerA, killerB)
      };
    }
    scored.sort(function (a, b) {
      return b.score - a.score;
    });
    for (var j = 0; j < scored.length; j++) {
      moves[j] = scored[j].move;
    }
    return moves;
  }

  // Filter promotions to Queen-only for faster search and satisfying "AI 默认升变皇后"
  function filterAiMoves(moves, allowUnderpromotions) {
    if (allowUnderpromotions) return moves;
    var out = [];
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      if (!m.promotion || m.promotion === 'q') {
        out.push(m);
      }
    }
    return out;
  }

  function quiescence(state, alpha, beta, qDepth, ply, ctx) {
    ctx.nodes++;
    if (ctx.stop) return 0;
    if (ctx.deadline && (ctx.nodes & 2047) === 0 && performance.now() > ctx.deadline) {
      ctx.stop = true;
      return 0;
    }

    var inCheck = E.isInCheck(state, state.turn);
    if (!inCheck) {
      var standPat = evaluateRelative(state);
      if (standPat >= beta) {
        ctx.pruned++;
        return beta;
      }
      if (standPat > alpha) {
        alpha = standPat;
      }
      if (qDepth <= 0) return alpha;
    } else if (qDepth <= -1) {
      return evaluateRelative(state);
    }

    var rawMoves = inCheck
      ? E.generateLegalMoves(state, false)
      : E.generateLegalMoves(state, true);
    var moves = filterAiMoves(rawMoves, false);

    if (inCheck && moves.length === 0) {
      return -(MATE_SCORE - ply);
    }
    if (moves.length === 0) {
      return alpha;
    }

    orderMoves(moves, 0, 0, 0);

    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      var undo = E.makeMoveFast(state, m);
      var score = -quiescence(state, -beta, -alpha, qDepth - 1, ply + 1, ctx);
      E.unmakeMoveFast(state, m, undo);

      if (ctx.stop) return 0;

      if (score >= beta) {
        ctx.pruned++;
        return beta;
      }
      if (score > alpha) {
        alpha = score;
      }
    }

    return alpha;
  }

  function negamax(state, depth, alpha, beta, ply, ctx, pvLine) {
    ctx.nodes++;
    if (ctx.stop) return 0;
    if (ctx.deadline && (ctx.nodes & 2047) === 0 && performance.now() > ctx.deadline) {
      ctx.stop = true;
      return 0;
    }

    if (state.halfmove >= 100 || E.isInsufficientMaterial(state)) {
      return 0;
    }

    if (depth <= 0) {
      if (ctx.useQuiescence && ctx.qDepth > 0) {
        return quiescence(state, alpha, beta, ctx.qDepth, ply, ctx);
      }
      return evaluateRelative(state);
    }

    var rawMoves = E.generateLegalMoves(state, false);
    var moves = filterAiMoves(rawMoves, ctx.allowUnderpromotions);

    if (moves.length === 0) {
      if (E.isInCheck(state, state.turn)) {
        return -(MATE_SCORE - ply);
      }
      return 0; // Stalemate
    }

    var pvKey = ctx.pvTable[ply] || 0;
    var kSlot = ctx.killers[ply] || [0, 0];
    orderMoves(moves, pvKey, kSlot[0], kSlot[1]);

    var bestScore = -INF;
    var localPv = null;

    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      var childPv = [];
      var undo = E.makeMoveFast(state, m);
      var score = -negamax(state, depth - 1, -beta, -alpha, ply + 1, ctx, childPv);
      E.unmakeMoveFast(state, m, undo);

      if (ctx.stop) return 0;

      if (score > bestScore) {
        bestScore = score;
        localPv = [m].concat(childPv);
      }
      if (score > alpha) {
        alpha = score;
      }
      if (alpha >= beta) {
        ctx.pruned++;
        if (!m.captured && !m.promotion) {
          var mk = moveKey(m);
          if (!ctx.killers[ply]) ctx.killers[ply] = [0, 0];
          if (ctx.killers[ply][0] !== mk) {
            ctx.killers[ply][1] = ctx.killers[ply][0];
            ctx.killers[ply][0] = mk;
          }
        }
        break;
      }
    }

    if (pvLine && localPv) {
      pvLine.length = 0;
      for (var p = 0; p < localPv.length; p++) pvLine.push(localPv[p]);
    }
    if (localPv && localPv[0]) {
      ctx.pvTable[ply] = moveKey(localPv[0]);
    }

    return bestScore;
  }

  function resolveOptions(difficultyOrOptions) {
    if (typeof difficultyOrOptions === 'string') {
      var preset = DIFFICULTIES[difficultyOrOptions] || DIFFICULTIES.medium;
      return Object.assign({
        allowUnderpromotions: false,
        timeLimitMs: 0,
        randomFn: Math.random,
        positionCounts: null,
        iterativeDeepening: true
      }, preset);
    }
    var opts = difficultyOrOptions || {};
    var base = DIFFICULTIES[opts.difficulty] || DIFFICULTIES.medium;
    return {
      id: opts.difficulty || base.id,
      depth: opts.depth !== undefined ? opts.depth : base.depth,
      randomTopK: opts.randomTopK !== undefined ? opts.randomTopK : (opts.depth !== undefined ? 1 : base.randomTopK),
      blunderWindow: opts.blunderWindow !== undefined ? opts.blunderWindow : (opts.depth !== undefined ? 0 : base.blunderWindow),
      useQuiescence: opts.useQuiescence !== undefined ? opts.useQuiescence : base.useQuiescence,
      qDepth: opts.qDepth !== undefined ? opts.qDepth : base.qDepth,
      allowUnderpromotions: !!opts.allowUnderpromotions,
      timeLimitMs: opts.timeLimitMs !== undefined ? opts.timeLimitMs : 0,
      randomFn: typeof opts.randomFn === 'function' ? opts.randomFn : Math.random,
      positionCounts: opts.positionCounts || null,
      iterativeDeepening: opts.iterativeDeepening !== undefined ? opts.iterativeDeepening : true
    };
  }

  function searchRootAtDepth(state, rootMoves, depth, ctx) {
    var scoredMoves = [];
    var alpha = -INF;
    var beta = INF;
    var pvKey = ctx.pvTable[0] || 0;
    var kSlot = ctx.killers[0] || [0, 0];

    orderMoves(rootMoves, pvKey, kSlot[0], kSlot[1]);

    for (var i = 0; i < rootMoves.length; i++) {
      var m = rootMoves[i];
      var childPv = [];
      var undo = E.makeMoveFast(state, m);
      var score = -negamax(state, depth - 1, -beta, -alpha, 1, ctx, childPv);
      var newKey = ctx.positionCounts ? E.computePositionKey(state) : null;
      E.unmakeMoveFast(state, m, undo);

      if (ctx.stop) return null;

      if (score === 0) score = 0;

      // Mild repetition avoidance so AI doesn't lazily shuffle when ahead
      if (ctx.positionCounts && newKey) {
        var seen = ctx.positionCounts.get(newKey) || 0;
        if (seen >= 2) {
          // Avoid immediate threefold draw if we have a winning score
          if (score > 40) score -= 180;
          else if (score >= -20) score -= 15;
        } else if (seen === 1 && score > 30) {
          score -= 20;
        }
      }

      var isExact = ctx.randomTopK > 1 || i === 0 || score > alpha;
      scoredMoves.push({ move: m, score: score, exact: isExact, pv: [m].concat(childPv) });
      if (score > alpha && ctx.randomTopK <= 1) {
        alpha = score;
      }
    }

    scoredMoves.sort(function (a, b) {
      if (a.exact !== b.exact) return a.exact ? -1 : 1;
      if (b.score !== a.score) return b.score - a.score;
      return 0;
    });

    if (scoredMoves.length > 0 && scoredMoves[0].move) {
      ctx.pvTable[0] = moveKey(scoredMoves[0].move);
      for (var p = 0; p < scoredMoves[0].pv.length; p++) {
        ctx.pvTable[p] = moveKey(scoredMoves[0].pv[p]);
      }
    }

    return scoredMoves;
  }

  function searchBestMove(state, difficultyOrOptions) {
    var t0 = performance.now();
    var opts = resolveOptions(difficultyOrOptions);
    var workState = E.cloneState(state);
    var rootMoves = filterAiMoves(E.generateLegalMoves(workState, false), opts.allowUnderpromotions);

    if (rootMoves.length === 0) {
      return {
        move: null,
        score: E.isInCheck(workState, workState.turn) ? -MATE_SCORE : 0,
        nodes: 0,
        pruned: 0,
        depth: 0,
        elapsedMs: Math.round(performance.now() - t0)
      };
    }

    if (rootMoves.length === 1) {
      return {
        move: rootMoves[0],
        score: evaluateRelative(workState),
        nodes: 1,
        pruned: 0,
        depth: 1,
        elapsedMs: Math.round(performance.now() - t0)
      };
    }

    var ctx = {
      nodes: 0,
      pruned: 0,
      useQuiescence: !!opts.useQuiescence,
      qDepth: opts.qDepth || 0,
      allowUnderpromotions: !!opts.allowUnderpromotions,
      randomTopK: opts.randomTopK || 1,
      positionCounts: opts.positionCounts || null,
      pvTable: [],
      killers: [],
      stop: false,
      deadline: opts.timeLimitMs > 0 ? t0 + opts.timeLimitMs : 0
    };

    var targetDepth = Math.max(1, opts.depth | 0);
    var lastCompleted = null;
    var completedDepth = 0;

    if (opts.iterativeDeepening && targetDepth > 1) {
      for (var d = 1; d <= targetDepth; d++) {
        // Only enable full quiescence at the final depth so intermediate PV passes stay super fast
        ctx.useQuiescence = d === targetDepth && !!opts.useQuiescence;
        var res = searchRootAtDepth(workState, rootMoves, d, ctx);
        if (!res) break;
        lastCompleted = res;
        completedDepth = d;
        // Stop early if forced mate found at or faster than this depth
        if (Math.abs(res[0].score) >= MATE_SCORE - 50) {
          break;
        }
      }
    } else {
      lastCompleted = searchRootAtDepth(workState, rootMoves, targetDepth, ctx);
      completedDepth = lastCompleted ? targetDepth : 0;
    }

    if (!lastCompleted || lastCompleted.length === 0) {
      return {
        move: rootMoves[0],
        score: 0,
        nodes: ctx.nodes,
        pruned: ctx.pruned,
        depth: completedDepth,
        elapsedMs: Math.round(performance.now() - t0)
      };
    }

    var chosen = lastCompleted[0];
    var bestScore = chosen.score;

    // Controlled randomness for Beginner mode (never throws away a forced mate!)
    if (opts.randomTopK > 1 && Math.abs(bestScore) < MATE_SCORE - 50) {
      var candidates = [];
      var maxK = Math.min(opts.randomTopK, lastCompleted.length);
      for (var c = 0; c < maxK; c++) {
        if (bestScore - lastCompleted[c].score <= opts.blunderWindow) {
          candidates.push(lastCompleted[c]);
        }
      }
      if (candidates.length > 1) {
        var rIdx = Math.floor(opts.randomFn() * candidates.length);
        if (rIdx >= candidates.length) rIdx = candidates.length - 1;
        if (rIdx < 0) rIdx = 0;
        chosen = candidates[rIdx];
      }
    } else {
      // Subtle random tie-breaking only among exact equal-best moves (never fail-low pruned moves!)
      var ties = [lastCompleted[0]];
      for (var t = 1; t < lastCompleted.length; t++) {
        if (lastCompleted[t].exact && lastCompleted[t].score === bestScore) ties.push(lastCompleted[t]);
        else break;
      }
      if (ties.length > 1) {
        var tIdx = Math.floor(opts.randomFn() * ties.length);
        if (tIdx >= ties.length) tIdx = ties.length - 1;
        if (tIdx < 0) tIdx = 0;
        chosen = ties[tIdx];
      }
    }

    return {
      move: chosen.move,
      score: chosen.score,
      nodes: ctx.nodes,
      pruned: ctx.pruned,
      depth: completedDepth,
      elapsedMs: Math.round(performance.now() - t0)
    };
  }

  /**
   * Asynchronous AI move selection using setTimeout so the browser paints before search begins.
   * Returns a cancel function; also honors cancelToken.cancelled.
   */
  function chooseMoveAsync(state, difficultyOrOptions, callback, cancelToken) {
    var snapshot = E.cloneState(state);
    var opts = resolveOptions(difficultyOrOptions);
    var localCancelled = false;

    var timerId = setTimeout(function () {
      if (localCancelled || (cancelToken && cancelToken.cancelled)) return;
      var result = searchBestMove(snapshot, opts);
      if (localCancelled || (cancelToken && cancelToken.cancelled)) return;
      if (typeof callback === 'function') {
        callback(result);
      }
    }, 25);

    return function cancel() {
      localCancelled = true;
      clearTimeout(timerId);
    };
  }

  ChessApp.AI = {
    MATE_SCORE: MATE_SCORE,
    PIECE_VALUES: PIECE_VALUES,
    PST: PST,
    DIFFICULTIES: DIFFICULTIES,
    evaluate: evaluate,
    orderMoves: orderMoves,
    searchBestMove: searchBestMove,
    chooseMoveAsync: chooseMoveAsync
  };
})();
