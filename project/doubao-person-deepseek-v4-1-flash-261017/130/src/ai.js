/* =====================================================================
 * TetriEvo AI — Stage 2: El-Tetris evaluator, placement enumeration,
 * Top-3 candidate planner, instant executor and timed AutoPlayer.
 * Pure logic (no DOM / no timers). Depends on TE from engine.js.
 * ===================================================================== */
(function (global) {
  'use strict';
  var TE = global.TetriEvo || (global.TetriEvo = {});
  var COLS = TE.COLS, ROWS = TE.ROWS, SHAPES = TE.SHAPES;

  // Classic El-Tetris champion weights (rounded to slider precision 0.001).
  var CHAMPION_WEIGHTS = { wH: -0.510, wL: 0.761, wHoles: -0.357, wB: -0.184 };

  // Slider / gene metadata, ordered as the four heuristic features.
  var GENE_META = [
    { key: 'wH', symbol: 'wH', feature: '总高度和', short: '高度惩罚', color: '#38e8ff', min: -1.0, max: 0.5, step: 0.001,
      hint: 'Σ 每列已堆叠高度 · 负值 = 惩罚堆高' },
    { key: 'wL', symbol: 'wL', feature: '消行数', short: '消行奖励', color: '#ffd24a', min: 0, max: 2.0, step: 0.001,
      hint: '0–4 行 · 正值 = 奖励消行 / Tetris；归零 = 不再为消行买单' },
    { key: 'wHoles', symbol: 'wHoles', feature: '空洞数', short: '空洞惩罚', color: '#ff3ea5', min: -1.0, max: 1.0, step: 0.001,
      hint: '被方块掩埋的空格 · 负值 = 重罚挖洞' },
    { key: 'wB', symbol: 'wB', feature: '凹凸度', short: '凹凸惩罚', color: '#4dffa0', min: -1.0, max: 1.0, step: 0.001,
      hint: 'Σ 相邻列高度差 · 负值 = 惩罚崎岖地形' }
  ];

  function cloneWeights(w) {
    return { wH: +w.wH, wL: +w.wL, wHoles: +w.wHoles, wB: +w.wB };
  }

  function weightsEqual(a, b, eps) {
    var e = eps == null ? 1e-9 : eps;
    return Math.abs(a.wH - b.wH) <= e && Math.abs(a.wL - b.wL) <= e &&
      Math.abs(a.wHoles - b.wHoles) <= e && Math.abs(a.wB - b.wB) <= e;
  }

  /**
   * Compute El-Tetris terrain features on a board (Uint8Array 20×10).
   *  - height: aggregate column height (sum of heights)
   *  - holes: empty cells buried under the topmost filled cell of each column
   *  - bumpiness: sum of |h[c] - h[c+1]|
   */
  function computeFeatures(board) {
    var aggregateHeight = 0, holes = 0, bumpiness = 0;
    var prevH = -1;
    for (var c = 0; c < COLS; c++) {
      var h = 0, seenBlock = false, colHoles = 0;
      for (var r = 0; r < ROWS; r++) {
        var v = board[r * COLS + c];
        if (v !== 0) {
          if (!seenBlock) { seenBlock = true; h = ROWS - r; }
        } else if (seenBlock) {
          colHoles++;
        }
      }
      aggregateHeight += h;
      holes += colHoles;
      if (prevH >= 0) bumpiness += Math.abs(h - prevH);
      prevH = h;
    }
    return { height: aggregateHeight, holes: holes, bumpiness: bumpiness };
  }

  /**
   * Virtual hard drop simulation on a copied board.
   *  1. Lock the piece into a copy of the board.
   *  2. Measure the 4 heuristic features on that locked snapshot
   *     (height / buried holes / bumpiness include the just-completed rows;
   *      `cleared` is the number of complete lines produced by this lock).
   *  3. Collapse the completed rows to produce the post-clear board preview.
   * Returns { board: collapsedBoard, cleared, features: {height, holes, bumpiness} }.
   * The real board is never mutated.
   */
  function simulatePlacement(board, type, rot, x, landY) {
    var nb = board.slice();
    var sh = SHAPES[type][rot & 3];
    var i, cx, cy;
    for (i = 0; i < sh.n; i++) {
      cx = x + sh.xs[i]; cy = landY + sh.ys[i];
      if (cy >= 0) nb[cy * COLS + cx] = type;
    }
    var preFeatures = computeFeatures(nb);
    var fullFlags = new Uint8Array(ROWS);
    var cleared = 0;
    for (var r = 0; r < ROWS; r++) {
      var base = r * COLS, ok = true;
      for (var c = 0; c < COLS; c++) if (nb[base + c] === 0) { ok = false; break; }
      if (ok) { fullFlags[r] = 1; cleared++; }
    }
    if (cleared > 0) {
      var write = ROWS - 1;
      for (var rr = ROWS - 1; rr >= 0; rr--) {
        if (fullFlags[rr]) continue;
        if (write !== rr) nb.copyWithin(write * COLS, rr * COLS, rr * COLS + COLS);
        write--;
      }
      if (write >= 0) nb.fill(0, 0, (write + 1) * COLS);
    }
    return { board: nb, cleared: cleared, features: preFeatures };
  }

  /**
   * Full enumeration of every legal placement for the active piece AND
   * (when hold is available) the hold-swapped piece:
   *   all 4 rotations × all legal horizontal columns → virtual hard drop.
   * Candidates are scored by  score = wH·H + wL·L + wHoles·Holes + wB·B.
   * Returns array sorted best-first, optionally truncated to `limit`.
   */
  function enumeratePlacements(engine, weights, limit) {
    var results = [];
    if (!engine || !engine.current || engine.gameOver) return results;
    var board = engine.board;
    var wH = +weights.wH, wL = +weights.wL, wHoles = +weights.wHoles, wB = +weights.wB;
    var sources = [{ type: engine.current.type, useHold: false }];
    if (!engine.holdUsed) {
      var holdTarget = engine.holdType !== 0 ? engine.holdType : engine.queue[0];
      if (holdTarget && holdTarget !== engine.current.type) {
        sources.push({ type: holdTarget, useHold: true });
      }
    }
    var seen = new Set();
    for (var s = 0; s < sources.length; s++) {
      var type = sources[s].type, useHold = sources[s].useHold;
      for (var rot = 0; rot < 4; rot++) {
        var sh = SHAPES[type][rot];
        for (var x = -2; x < COLS; x++) {
          // Must be placeable at spawn row (top) — excludes columns that are blocked at the top.
          if (engine.collides(type, rot, x, 0)) continue;
          var y = 0;
          while (!engine.collides(type, rot, x, y + 1)) y++;
          var cells = [];
          for (var i = 0; i < sh.n; i++) {
            cells.push((y + sh.ys[i]) * COLS + (x + sh.xs[i]));
          }
          cells.sort(function (a, b) { return a - b; });
          var sig = cells.join(',');
          if (seen.has(sig)) continue; // symmetric rotations (O, S/Z, I vertical flips) dedupe
          seen.add(sig);

          var sim = simulatePlacement(board, type, rot, x, y);
          var f = sim.features;
          var contrib = {
            h: wH * f.height,
            l: wL * sim.cleared,
            holes: wHoles * f.holes,
            b: wB * f.bumpiness
          };
          results.push({
            useHold: useHold,
            type: type,
            rot: rot,
            x: x,
            landY: y,
            cells: cells,
            cleared: sim.cleared,
            features: { height: f.height, lines: sim.cleared, holes: f.holes, bumpiness: f.bumpiness },
            contrib: contrib,
            score: contrib.h + contrib.l + contrib.holes + contrib.b
          });
        }
      }
    }
    results.sort(function (a, b) {
      var d = b.score - a.score;
      if (Math.abs(d) > 1e-12) return d;
      if (a.useHold !== b.useHold) return a.useHold ? 1 : -1; // prefer keeping the hold slot free
      if (a.landY !== b.landY) return b.landY - a.landY;       // then prefer deeper landing
      if (a.clear === b.clear) { /* noop to keep stable */ }
      if (a.cleared !== b.cleared) return b.cleared - a.cleared;
      return a.x - b.x;
    });
    if (limit && limit > 0 && results.length > limit) results.length = limit;
    return results;
  }

  /**
   * Execute a previously computed candidate atomically (used by evolution arena).
   * Returns the engine lock event (or null).
   */
  function executePlan(engine, plan) {
    if (!engine || !engine.current || engine.gameOver || !plan) return null;
    if (plan.useHold) {
      if (!engine.hold()) return null;
      if (engine.gameOver || !engine.current) return null;
    }
    var guard = 0;
    while (engine.current.rot !== plan.rot && guard++ < 6) {
      if (!engine.tryRotate(1)) break;
    }
    guard = 0;
    while (engine.current.x !== plan.x && guard++ < 14) {
      var dx = plan.x > engine.current.x ? 1 : -1;
      if (!engine.tryMove(dx, 0)) break;
    }
    return engine.hardDrop();
  }

  /**
   * Timed micro-action auto player for the Master board (1x / 10x / 100x)
   * and for the AI opponent in Human vs AI.
   * All timing is expressed in "1x milliseconds" and scaled by `speed`.
   * Each update(dtMs) returns the list of engine lock events produced.
   */
  function AutoPlayer(engine, getWeights, opts) {
    opts = opts || {};
    this.engine = engine;
    this.getWeights = typeof getWeights === 'function' ? getWeights : function () { return getWeights; };
    this.speed = opts.speed || 1;
    this.stepMs = opts.stepMs || 64;
    this.fallMs = opts.fallMs || 150;
    this.maxStepsPerFrame = opts.maxStepsPerFrame || 420;
    this.budget = 0;
    this.plan = null;
    this.top3 = [];
    this.totalCandidates = 0;
    this.actions = [];
    this.phase = 'idle'; // idle | actions | falling | dead
    this.fallT = 0;
    this.fallFromY = 0;
    this.fallToY = 0;
    this.visualY = 0;
    this.falling = false;
    this.decisionSeq = 0;
    this.onDecision = opts.onDecision || null;
    this.lastDecision = null;
    this.recompute();
  }

  AutoPlayer.prototype.setSpeed = function (speed) {
    this.speed = speed;
    this.budget = 0;
  };

  AutoPlayer.prototype.reset = function () {
    this.budget = 0;
    this.plan = null;
    this.top3 = [];
    this.totalCandidates = 0;
    this.actions = [];
    this.phase = 'idle';
    this.fallT = 0; this.fallFromY = 0; this.fallToY = 0; this.visualY = 0; this.falling = false;
    this.lastDecision = null;
    this.recompute();
  };

  AutoPlayer.prototype.recompute = function () {
    var eng = this.engine;
    if (!eng || !eng.current || eng.gameOver) {
      this.top3 = []; this.plan = null; this.totalCandidates = 0;
      this.phase = (eng && eng.gameOver) ? 'dead' : 'idle';
      this.falling = false;
      return null;
    }
    var weights = this.getWeights();
    var all = enumeratePlacements(eng, weights);
    this.totalCandidates = all.length;
    this.top3 = all.slice(0, 3);
    this.plan = this.top3[0] || null;
    if (!this.plan) { this.phase = 'dead'; return null; }
    this.buildActions();
    this.decisionSeq++;
    this.lastDecision = {
      seq: this.decisionSeq,
      plan: this.plan,
      top3: this.top3,
      total: this.totalCandidates,
      weights: cloneWeights(weights)
    };
    if (this.onDecision) this.onDecision(this.lastDecision);
    return this.plan;
  };

  AutoPlayer.prototype.buildActions = function () {
    var eng = this.engine, p = this.plan, cur = eng.current;
    var actions = [];
    if (p.useHold) actions.push('hold');
    var cw = (p.rot - cur.rot + 4) & 3;
    if (cw === 1 || cw === 2) {
      for (var i = 0; i < cw; i++) actions.push('cw');
    } else if (cw === 3) {
      actions.push('ccw');
    }
    var dx = p.x - cur.x;
    for (var k = 0; k < Math.abs(dx); k++) actions.push(dx > 0 ? 'right' : 'left');
    this.actions = actions;
    this.phase = 'actions';
  };

  AutoPlayer.prototype.beginFall = function () {
    var eng = this.engine, cur = eng.current;
    this.phase = 'falling';
    this.fallT = 0;
    this.fallFromY = cur.y;
    this.fallToY = eng.getGhostY();
    this.visualY = cur.y;
    this.falling = true;
  };

  AutoPlayer.prototype.finishFall = function () {
    this.falling = false;
    var ev = this.engine.hardDrop();
    this.plan = null;
    this.actions = [];
    this.top3 = [];
    this.phase = 'idle';
    this.visualY = 0;
    return ev;
  };

  AutoPlayer.prototype.execAction = function (act) {
    var eng = this.engine;
    if (act === 'hold') {
      if (!eng.hold()) { this.plan = null; this.phase = 'idle'; return; }
      if (eng.gameOver) { this.phase = 'dead'; return; }
      return;
    }
    var ok = false;
    if (act === 'cw') ok = eng.tryRotate(1);
    else if (act === 'ccw') ok = eng.tryRotate(-1);
    else if (act === 'left') ok = eng.tryMove(-1, 0);
    else if (act === 'right') ok = eng.tryMove(1, 0);
    if (!ok) {
      // Path blocked (extremely high stack) → replan from the current pose.
      this.plan = null;
      this.actions = [];
      this.phase = 'idle';
    }
  };

  AutoPlayer.prototype.update = function (dtMs) {
    var events = [];
    var eng = this.engine;
    if (!eng || eng.gameOver) {
      this.phase = 'dead'; this.falling = false;
      return events;
    }
    var dt = Math.max(0, Math.min(dtMs, 60));
    this.budget += dt * this.speed;
    if (this.budget > 80000) this.budget = 80000;
    var iter = 0;
    while (iter++ < this.maxStepsPerFrame) {
      if (eng.gameOver) { this.phase = 'dead'; this.falling = false; break; }
      if (!this.plan) {
        if (!this.recompute()) break;
      }
      if (this.phase === 'actions') {
        if (this.actions.length === 0) { this.beginFall(); continue; }
        if (this.budget < this.stepMs) break;
        this.budget -= this.stepMs;
        this.execAction(this.actions.shift());
        if (this.phase === 'actions' && this.actions.length === 0) this.beginFall();
        continue;
      }
      if (this.phase === 'falling') {
        var need = this.fallMs - this.fallT;
        if (need <= 0) {
          var ev0 = this.finishFall();
          if (ev0) events.push(ev0);
          continue;
        }
        var use = Math.min(this.budget, need);
        this.budget -= use;
        this.fallT += use;
        this.visualY = this.fallFromY + (this.fallToY - this.fallFromY) * Math.min(1, this.fallT / this.fallMs);
        if (this.fallT >= this.fallMs) {
          var ev1 = this.finishFall();
          if (ev1) events.push(ev1);
          continue;
        }
        break;
      }
      if (this.phase === 'dead') break;
    }
    if (iter >= this.maxStepsPerFrame) this.budget = 0;
    return events;
  };

  // Live weight edit: reset active piece to spawn pose and re-plan immediately.
  AutoPlayer.prototype.invalidate = function () {
    var eng = this.engine;
    if (!eng || eng.gameOver) return;
    eng.respawnCurrent();
    this.plan = null;
    this.actions = [];
    this.budget = 0;
    this.phase = 'idle';
    this.fallT = 0; this.fallFromY = 0; this.fallToY = 0; this.visualY = 0; this.falling = false;
    this.top3 = [];
    if (eng.gameOver) { this.phase = 'dead'; return; }
    this.recompute();
  };

  // Render y-coordinate for the active piece (float rows during falling animation).
  AutoPlayer.prototype.getRenderY = function () {
    if (!this.engine || !this.engine.current) return 0;
    if (this.phase === 'falling') return this.visualY;
    return this.engine.current.y;
  };

  TE.CHAMPION_WEIGHTS = CHAMPION_WEIGHTS;
  TE.GENE_META = GENE_META;
  TE.cloneWeights = cloneWeights;
  TE.weightsEqual = weightsEqual;
  TE.computeFeatures = computeFeatures;
  TE.simulatePlacement = simulatePlacement;
  TE.enumeratePlacements = enumeratePlacements;
  TE.executePlan = executePlan;
  TE.AutoPlayer = AutoPlayer;

  if (typeof module !== 'undefined' && module.exports) module.exports = TE;
})(typeof globalThis !== 'undefined' ? globalThis : this);