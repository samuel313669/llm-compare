/* ==========================================================================
 * 国粹弈林 · 中国象棋博弈 AI 引擎（纯手写，零外部依赖）
 * --------------------------------------------------------------------------
 * 算法：Minimax（Negamax 形式） + Alpha-Beta 剪枝 + 迭代加深
 * 排序：吃子优先（MVV-LVA）+ 杀手着法 + 历史启发
 * 评估：经典子力价值 + 分位置权重表（鼓励过河兵 / 当头炮 / 屏风马 / 车占肋道 / 护将）
 * 难度：业余入门 2 层 / 棋社好手 3 层 / 象棋大师 4 层
 * 异步：searchGenerator 每搜索若干节点 yield 一次；searchAsync 按时间片驱动，
 *       配合 setTimeout 让出主线程，界面在“思考中…”时保持丝滑不冻结，并支持取消。
 * ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.XQAI = factory(root.XQEngine);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (E) {
  'use strict';

  const K = E.K, A = E.A, B = E.B, N = E.N, R = E.R, C = E.C, P = E.P;

  const INF = 1e9;
  const MATE = 100000;
  const MAX_PLY = 32;
  const QMAX = 4;          // 静态搜索（仅吃子）最大延伸层数
  const YIELD_MASK = 511;  // 每 512 个节点让出一次

  const DIFFICULTIES = {
    easy: { key: 'easy', label: '业余入门', depth: 2, desc: '2 层推演' },
    medium: { key: 'medium', label: '棋社好手', depth: 3, desc: '3 层推演' },
    hard: { key: 'hard', label: '象棋大师', depth: 4, desc: '4 层推演' }
  };

  /* ------------------------------ 子力价值 ------------------------------ */
  const VALUES = {};
  VALUES[K] = 10000;
  VALUES[A] = 200;
  VALUES[B] = 200;
  VALUES[N] = 400;
  VALUES[R] = 900;
  VALUES[C] = 450;
  VALUES[P] = 100;

  /* ------------------------------ 分位置权重表（红方视角） ------------------------------ */
  // 行 0 = 黑方底线（红方最前线），行 9 = 红方底线。黑方使用上下镜像表。
  // 左右对称，鼓励中路与肋道。
  const PST_ROWS = {
    [K]: [
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, -30, -35, -30, 0, 0, 0],
      [0, 0, 0, -15, -10, -15, 0, 0, 0],
      [0, 0, 0, 0, 5, 0, 0, 0, 0]
    ],
    [A]: [
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 6, 0, 6, 0, 0, 0],
      [0, 0, 0, 0, 24, 0, 0, 0, 0],
      [0, 0, 0, 12, 0, 12, 0, 0, 0]
    ],
    [B]: [
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 4, 0, 0, 0, 4, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [6, 0, 0, 0, 20, 0, 0, 0, 6],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 12, 0, 0, 0, 12, 0, 0]
    ],
    [N]: [
      [15, 20, 25, 30, 30, 30, 25, 20, 15],
      [25, 40, 55, 65, 70, 65, 55, 40, 25],
      [30, 50, 70, 85, 90, 85, 70, 50, 30],
      [30, 50, 75, 95, 105, 95, 75, 50, 30],
      [25, 50, 75, 95, 110, 95, 75, 50, 25],
      [20, 40, 60, 80, 90, 80, 60, 40, 20],
      [15, 35, 55, 70, 75, 70, 55, 35, 15],
      [10, 25, 60, 75, 80, 75, 60, 25, 10],
      [0, 12, 25, 35, 40, 35, 25, 12, 0],
      [0, 8, 12, 15, 15, 15, 12, 8, 0]
    ],
    [R]: [
      [15, 25, 35, 40, 40, 40, 35, 25, 15],
      [30, 40, 55, 70, 75, 70, 55, 40, 30],
      [30, 45, 65, 85, 90, 85, 65, 45, 30],
      [25, 40, 60, 80, 85, 80, 60, 40, 25],
      [20, 35, 55, 75, 80, 75, 55, 35, 20],
      [15, 25, 40, 55, 60, 55, 40, 25, 15],
      [8, 18, 28, 42, 46, 42, 28, 18, 8],
      [0, 10, 25, 50, 55, 50, 25, 10, 0],
      [0, 0, 10, 20, 24, 20, 10, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0]
    ],
    [C]: [
      [8, 12, 16, 20, 22, 20, 16, 12, 8],
      [12, 18, 26, 32, 36, 32, 26, 18, 12],
      [12, 20, 30, 40, 44, 40, 30, 20, 12],
      [12, 18, 28, 38, 42, 38, 28, 18, 12],
      [12, 18, 28, 38, 42, 38, 28, 18, 12],
      [10, 18, 28, 38, 42, 38, 28, 18, 10],
      [8, 16, 26, 36, 40, 36, 26, 16, 8],
      [4, 12, 22, 38, 50, 38, 22, 12, 4],
      [0, 8, 16, 26, 32, 26, 16, 8, 0],
      [0, 0, 6, 12, 16, 12, 6, 0, 0]
    ],
    [P]: [
      [60, 70, 85, 100, 110, 100, 85, 70, 60],
      [75, 95, 115, 140, 170, 140, 115, 95, 75],
      [80, 100, 120, 150, 160, 150, 120, 100, 80],
      [55, 75, 90, 110, 120, 110, 90, 75, 55],
      [30, 40, 50, 62, 72, 62, 50, 40, 30],
      [10, 12, 14, 16, 20, 16, 14, 12, 10],
      [0, 0, 0, 2, 6, 2, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0]
    ]
  };

  const PST_RED = {};
  const PST_BLACK = {};
  for (const key of Object.keys(PST_ROWS)) {
    const type = Number(key);
    const rows = PST_ROWS[key];
    const red = new Int16Array(90);
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 9; c++) red[r * 9 + c] = rows[r][c];
    }
    const black = new Int16Array(90);
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 9; c++) black[r * 9 + c] = rows[9 - r][c];
    }
    PST_RED[type] = red;
    PST_BLACK[type] = black;
  }

  /* ------------------------------ 局面评估 ------------------------------ */
  /** 红方视角静态评估（正数利好红方） */
  function evaluateRed(board) {
    let score = 0;
    for (let s = 0; s < 90; s++) {
      const p = board[s];
      if (p > 0) {
        score += VALUES[p] + PST_RED[p][s];
      } else if (p < 0) {
        const t = -p;
        score -= VALUES[t] + PST_BLACK[t][s];
      }
    }
    return score;
  }

  /** 当前行棋方视角静态评估（Negamax 约定：正数利好行棋方） */
  function evaluate(pos) {
    const v = pos.turn * evaluateRed(pos.board);
    return v === 0 ? 0 : v; // 归一化 -0
  }

  /* ------------------------------ 着法排序 ------------------------------ */
  /** 单步着法排序分：吃子（MVV-LVA）绝对优先于安静着法 */
  function moveScore(board, move) {
    const from = move & 0xff;
    const to = (move >> 8) & 0xff;
    const victim = board[to];
    if (victim !== 0) {
      const victimValue = VALUES[Math.abs(victim)] || 0;
      const attackerValue = VALUES[Math.abs(board[from])] || 0;
      return 1000000 + victimValue * 16 - attackerValue;
    }
    return 0;
  }

  /**
   * 生成排序后的着法副本（不修改入参）。
   * 吃子按 MVV-LVA（优先吃大子、优先用小子吃）排在最前；
   * 传入 ctx 时，安静着法按 杀手着法 + 历史启发 排序。
   */
  function orderMoves(board, moves, ctx, ply) {
    const n = moves.length;
    const items = new Array(n);
    for (let i = 0; i < n; i++) {
      const m = moves[i];
      let s = moveScore(board, m);
      if (s === 0 && ctx) {
        const from = m & 0xff;
        const to = (m >> 8) & 0xff;
        if (ctx.history) s += ctx.history[from * 90 + to];
        const k = ctx.killers && ctx.killers[ply || 0];
        if (k) {
          if (k[0] === m) s += 50000;
          else if (k[1] === m) s += 40000;
        }
      }
      items[i] = { m: m, s: s, i: i };
    }
    items.sort((a, b) => (b.s - a.s) || (a.i - b.i));
    const out = new Array(n);
    for (let i = 0; i < n; i++) out[i] = items[i].m;
    return out;
  }

  /** 生成全部合法吃子着法，并按 MVV-LVA 降序排列（用于静态搜索） */
  function generateLegalCaptures(pos) {
    const board = pos.board;
    const side = pos.turn;
    const pseudo = E.generatePseudoMoves(board, side);
    const caps = [];
    for (let i = 0; i < pseudo.length; i++) {
      const m = pseudo[i];
      if (board[(m >> 8) & 0xff] !== 0) caps.push(m);
    }
    if (caps.length === 0) return caps;
    const scored = caps.map(function (m) { return { m: m, s: moveScore(board, m) }; });
    scored.sort(function (a, b) { return b.s - a.s; });
    const legal = [];
    for (let i = 0; i < scored.length; i++) {
      const m = scored[i].m;
      const cap = E.doMove(pos, m);
      if (!E.isKingInCheck(pos, side)) legal.push(m);
      E.undoMove(pos, m, cap);
    }
    return legal;
  }

  /* ------------------------------ Minimax + Alpha-Beta ------------------------------ */
  /**
   * 静态搜索（Quiescence，仅吃子）：主搜索到达深度边界后继续穷尽吃子交换，
   * 消除“地平线效应”（例如只看到吃子、看不到对方回吃）。被将军时搜索全部应将着法。
   */
  function* quiesce(pos, alpha, beta, ply, ctx, qdepth) {
    ctx.nodes++;
    if ((ctx.nodes & YIELD_MASK) === 0) yield;
    if (ctx.aborted) return 0;

    const side = pos.turn;
    const inCheck = E.isKingInCheck(pos, side);

    if (inCheck) {
      const evasions = E.generateLegalMoves(pos);
      if (evasions.length === 0) return -MATE + ply;
      if (qdepth <= 0) return side * evaluateRed(pos.board);
      const ordered = orderMoves(pos.board, evasions, ctx, Math.min(ply, MAX_PLY - 1));
      let best = -INF;
      let a = alpha;
      for (let i = 0; i < ordered.length; i++) {
        const m = ordered[i];
        const cap = E.doMove(pos, m);
        const score = -(yield* quiesce(pos, -beta, -a, ply + 1, ctx, qdepth - 1));
        E.undoMove(pos, m, cap);
        if (ctx.aborted) return 0;
        if (score > best) best = score;
        if (score > a) a = score;
        if (a >= beta) break;
      }
      return best;
    }

    const stand = side * evaluateRed(pos.board);
    if (qdepth <= 0 || stand >= beta) return stand;
    let a = alpha > stand ? alpha : stand;

    const captures = generateLegalCaptures(pos);
    for (let i = 0; i < captures.length; i++) {
      const m = captures[i];
      const cap = E.doMove(pos, m);
      const score = -(yield* quiesce(pos, -beta, -a, ply + 1, ctx, qdepth - 1));
      E.undoMove(pos, m, cap);
      if (ctx.aborted) return 0;
      if (score > a) a = score;
      if (a >= beta) break;
    }
    return a;
  }

  /**
   * Negamax（Minimax 的等价形式） + Alpha-Beta 剪枝 + 静态搜索。
   * 生成器：每 512 个节点 yield 一次，便于异步分片调度。
   * 返回当前行棋方视角的分数；将死/困毙均返回 -MATE + ply（越快杀越优）。
   */
  function* negamax(pos, depth, alpha, beta, ply, ctx) {
    ctx.nodes++;
    if ((ctx.nodes & YIELD_MASK) === 0) yield;
    if (ctx.aborted) return 0;

    const side = pos.turn;

    if (depth <= 0) {
      if (ctx.useQ) return yield* quiesce(pos, alpha, beta, ply, ctx, ctx.qmax);
      // 无静态搜索模式（用于与朴素 Minimax 对照）：仍做终局判定避免漏掉叶节点将死
      if (E.isKingInCheck(pos, side)) {
        const evasions = E.generateLegalMoves(pos);
        if (evasions.length === 0) return -MATE + ply;
      }
      return side * evaluateRed(pos.board);
    }

    const moves = E.generateLegalMoves(pos);
    if (moves.length === 0) return -MATE + ply; // 将死或困毙：当前行棋方负

    const ordered = orderMoves(pos.board, moves, ctx, ply);
    let best = -INF;
    let alphaLocal = alpha;

    for (let i = 0; i < ordered.length; i++) {
      const m = ordered[i];
      const from = m & 0xff;
      const to = (m >> 8) & 0xff;
      const cap = E.doMove(pos, m);
      const score = -(yield* negamax(pos, depth - 1, -beta, -alphaLocal, ply + 1, ctx));
      E.undoMove(pos, m, cap);
      if (ctx.aborted) return 0;

      if (score > best) best = score;
      if (score > alphaLocal) alphaLocal = score;
      if (alphaLocal >= beta) {
        ctx.cutoffs++;
        if (cap === 0) {
          // 杀手着法
          let k = ctx.killers[ply];
          if (!k) { k = ctx.killers[ply] = [0, 0]; }
          if (k[0] !== m) { k[1] = k[0]; k[0] = m; }
          // 历史启发（封顶，保持在安静着法区间内）
          const idx = from * 90 + to;
          const v = ctx.history[idx] + depth * depth;
          ctx.history[idx] = v > 40000 ? 40000 : v;
        }
        break;
      }
    }
    return best;
  }

  function createContext(options) {
    const opts = options || {};
    return {
      nodes: 0,
      cutoffs: 0,
      history: new Int32Array(8100),
      killers: new Array(MAX_PLY).fill(null),
      aborted: false,
      useQ: opts.quiescence !== false,
      qmax: typeof opts.qmax === 'number' ? opts.qmax : QMAX
    };
  }

  /**
   * 搜索生成器：每轮 yield 表示让出事件循环。
   * 迭代加深 1..depth，返回 { move, score, depth, nodes, cutoffs }。
   * 不修改传入的 position。
   */
  function* searchGenerator(position, options) {
    const opts = options || {};
    const maxDepth = Math.max(1, Math.min(8, Math.floor(opts.depth || 3)));
    const pos = E.clonePosition(position);
    const ctx = createContext(opts);

    const rootMoves = E.generateLegalMoves(pos);
    if (rootMoves.length === 0) {
      return { move: null, score: -MATE, depth: 0, nodes: 0, cutoffs: 0, legalCount: 0 };
    }

    let bestMove = rootMoves[0];
    let bestScore = 0;
    let completedDepth = 0;
    let hasPrevious = false;

    for (let depth = 1; depth <= maxDepth; depth++) {
      let alpha = -INF;
      const beta = INF;
      let iterBest = 0;
      let iterScore = -INF;

      // 根节点排序：上一轮最佳着法优先；其余延续吃子优先 + 历史启发
      let ordered = orderMoves(pos.board, rootMoves, ctx, 0);
      if (hasPrevious) {
        const rest = [];
        for (let i = 0; i < ordered.length; i++) if (ordered[i] !== bestMove) rest.push(ordered[i]);
        ordered = [bestMove].concat(rest);
      }

      for (let i = 0; i < ordered.length; i++) {
        const m = ordered[i];
        const cap = E.doMove(pos, m);
        const score = -(yield* negamax(pos, depth - 1, -beta, -alpha, 1, ctx));
        E.undoMove(pos, m, cap);
        if (ctx.aborted) break;

        if (score > iterScore) { iterScore = score; iterBest = m; }
        if (score > alpha) alpha = score;
      }
      if (ctx.aborted) break;

      bestMove = iterBest;
      bestScore = iterScore;
      completedDepth = depth;
      hasPrevious = true;
    }

    return {
      move: bestMove,
      score: bestScore === 0 ? 0 : bestScore,
      depth: completedDepth,
      nodes: ctx.nodes,
      cutoffs: ctx.cutoffs,
      legalCount: rootMoves.length
    };
  }

  /* ------------------------------ 同步 / 异步驱动 ------------------------------ */
  function nowMs() {
    if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') return performance.now();
    return Date.now();
  }

  /** 同步搜索（测试/基准用）：不修改传入的 position */
  function search(position, options) {
    const gen = searchGenerator(position, options);
    let step = gen.next();
    while (!step.done) step = gen.next();
    return step.value;
  }

  /**
   * 异步分片搜索：每片最多运行 sliceMs 毫秒后让出主线程（默认 setTimeout 0）。
   * 通过 signal.cancelled 取消搜索。
   * @param {{board: Int8Array, turn: number}} position
   * @param {{depth?: number, sliceMs?: number, signal?: {cancelled: boolean}, scheduler?: Function, onSlice?: Function}} [options]
   * @returns {Promise<object>}
   */
  async function searchAsync(position, options) {
    const opts = options || {};
    const gen = searchGenerator(position, opts);
    const sliceMs = opts.sliceMs || 12;
    const schedule = opts.scheduler || function (fn) { return setTimeout(fn, 0); };
    const signal = opts.signal || null;
    const start = nowMs();
    let yields = 0;
    let chunks = 0;

    while (true) {
      if (signal && signal.cancelled) {
        try { gen.return(); } catch (e) { /* ignore */ }
        return { cancelled: true, move: null, nodes: 0, slices: chunks, timeMs: nowMs() - start };
      }
      const t0 = nowMs();
      let step;
      do {
        step = gen.next();
        chunks++;
        if (step.done) {
          const out = step.value;
          out.slices = chunks;
          out.timeMs = nowMs() - start;
          if (opts.onProgress) opts.onProgress(out);
          return out;
        }
        yields++;
        if (signal && signal.cancelled) {
          try { gen.return(); } catch (e) { /* ignore */ }
          return { cancelled: true, move: null, nodes: 0, slices: chunks, timeMs: nowMs() - start };
        }
      } while (nowMs() - t0 < sliceMs);
      if (opts.onSlice) opts.onSlice(chunks);
      await new Promise(function (resolve) { schedule(resolve); });
    }
  }

  return {
    DIFFICULTIES: DIFFICULTIES,
    VALUES: VALUES,
    PST_RED: PST_RED,
    PST_BLACK: PST_BLACK,
    INF: INF,
    MATE: MATE,
    evaluateRed: evaluateRed,
    evaluate: evaluate,
    moveScore: moveScore,
    orderMoves: orderMoves,
    generateLegalCaptures: generateLegalCaptures,
    quiesce: quiesce,
    negamax: negamax,
    searchGenerator: searchGenerator,
    search: search,
    searchAsync: searchAsync
  };
});