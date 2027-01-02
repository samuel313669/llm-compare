/* ZenGo AI：启发式候选 + 轻量 UCT/MCTS，支持时间片异步推进 */
(function (root) {
  'use strict';

  const BLACK = 1;
  const WHITE = 2;
  const EMPTY = 0;
  const STAR = {
    9: [[2, 2], [6, 2], [4, 4], [2, 6], [6, 6]],
    13: [[3, 3], [9, 3], [6, 6], [3, 9], [9, 9]],
    19: [[3, 3], [9, 3], [15, 3], [3, 9], [9, 9], [15, 9], [3, 15], [9, 15], [15, 15]],
  };

  function engine() {
    return root.ZenGo && root.ZenGo.GoEngine;
  }

  function opponent(c) {
    return c === BLACK ? WHITE : BLACK;
  }

  function neighborsOf(size, pos) {
    return engine().getNeighbors(size)[pos];
  }

  function edgeDist(pos, size) {
    const x = pos % size;
    const y = (pos / size) | 0;
    return Math.min(x, y, size - 1 - x, size - 1 - y);
  }

  function countStones(board) {
    let n = 0;
    for (let i = 0; i < board.length; i++) if (board[i]) n++;
    return n;
  }

  function emptyTrianglePenalty(board, size, pos, color) {
    const x = pos % size;
    const y = (pos / size) | 0;
    const diags = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    let n = 0;
    for (let i = 0; i < 4; i++) {
      const nx = x + diags[i][0];
      const ny = y + diags[i][1];
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      if (board[ny * size + nx] !== color) continue;
      const s1 = board[y * size + nx] === color ? 1 : 0;
      const s2 = board[ny * size + x] === color ? 1 : 0;
      if (s1 + s2 === 2) n++;
    }
    return n;
  }

  function groupLibsIfPlayed(board, size, pos, color) {
    const E = engine();
    const tmp = new Uint8Array(board);
    tmp[pos] = color;
    return E.getGroupAt(tmp, size, pos).libertyCount;
  }

  function heuristicMoves(board, size, color, koPoint, lastMove, maxCandidates, hashState) {
    const E = engine();
    const n = size * size;
    const enemy = opponent(color);
    const scored = [];
    const stones = countStones(board);
    const hi = hashState && hashState.hi != null ? hashState.hi : 0;
    const lo = hashState && hashState.lo != null ? hashState.lo : 0;
    const anc = hashState && hashState.ancestors ? hashState.ancestors : new Set();
    const useHash = !!(hashState && hashState.hi != null);

    const nearStone = new Uint8Array(n);
    if (stones > 0) {
      const nbrs = E.getNeighbors(size);
      for (let p = 0; p < n; p++) {
        if (!board[p]) continue;
        nearStone[p] = 1;
        const nb = nbrs[p];
        for (let i = 0; i < nb.length; i++) nearStone[nb[i]] = 1;
      }
    }

    for (let pos = 0; pos < n; pos++) {
      if (board[pos] !== EMPTY) continue;
      if (koPoint >= 0 && pos === koPoint) continue;
      if (E.isLikelyEye(board, size, pos, color)) continue;

      let result;
      if (useHash) {
        result = E.tryPlay(board, size, hi, lo, pos, color, anc, koPoint, false);
        if (!result.ok) continue;
      } else {
        const tmp = new Uint8Array(board);
        const fast = E.playInPlaceFast(tmp, size, pos, color, koPoint);
        if (!fast) continue;
        result = { ok: true, board: tmp, captured: fast.captured, group: E.getGroupAt(tmp, size, pos) };
      }

      const capN = result.captured ? result.captured.length : 0;
      const selfLib = result.group ? result.group.libertyCount : E.countLibertiesFast(result.board, size, pos);
      let h = 0.15;
      h += capN * 14.5;
      if (capN >= 2) h += 4;

      const nb = neighborsOf(size, pos);
      let ownAdjGroups = 0;
      let enemyAdjGroups = 0;
      let atariEnemy = 0;
      let savedOwn = 0;
      const seenOwn = [];
      const seenEn = [];
      for (let i = 0; i < nb.length; i++) {
        const q = nb[i];
        if (board[q] === color) {
          const g = E.getGroupAt(board, size, q);
          if (seenOwn.indexOf(g.stones[0]) < 0) {
            seenOwn.push(g.stones[0]);
            ownAdjGroups++;
            if (g.libertyCount === 1) savedOwn += g.stones.length;
          }
        } else if (board[q] === enemy) {
          const g = E.getGroupAt(board, size, q);
          if (seenEn.indexOf(g.stones[0]) < 0) {
            seenEn.push(g.stones[0]);
            enemyAdjGroups++;
            const after = E.getGroupAt(result.board, size, g.stones[0] === q && result.board[q] === enemy ? q : (result.board[q] === enemy ? q : g.stones[0]));
            const live = result.board[q] === enemy ? E.getGroupAt(result.board, size, q) : null;
            if (live && live.libertyCount === 1) atariEnemy++;
          }
        }
      }
      if (savedOwn > 0) h += 8 + savedOwn * 1.4;
      if (atariEnemy > 0) h += 5.2 * atariEnemy;
      if (atariEnemy >= 2) h += 6.5;
      if (enemyAdjGroups >= 2) h += 2.2;
      if (ownAdjGroups >= 2) h += 1.6;

      if (selfLib === 1 && capN === 0) h -= 12;
      else if (selfLib === 2 && capN === 0 && savedOwn === 0 && atariEnemy === 0) h -= 1.1;

      if (capN === 0 && savedOwn === 0 && atariEnemy === 0) {
        h -= emptyTrianglePenalty(board, size, pos, color) * 1.5;
      }

      if (lastMove != null && lastMove >= 0) {
        const lx = lastMove % size;
        const ly = (lastMove / size) | 0;
        const x = pos % size;
        const y = (pos / size) | 0;
        const dist = Math.abs(x - lx) + Math.abs(y - ly);
        if (dist === 1) h += 2.6;
        else if (dist === 2) h += 2.0;
        else if (dist === 3) h += 1.0;
      }

      const ed = edgeDist(pos, size);
      if (stones < (size === 9 ? 10 : size === 13 ? 18 : 28)) {
        const pref = size === 9 ? 2 : 3;
        if (ed === pref || ed === pref - 1) h += 2.2;
        else if (ed === 0) h -= 4.4;
        else if (ed === 1 && !nearStone[pos]) h -= 2.2;
        const stars = STAR[size] || [];
        const x = pos % size;
        const y = (pos / size) | 0;
        for (let s = 0; s < stars.length; s++) {
          if (stars[s][0] === x && stars[s][1] === y) h += 1.7;
        }
      } else {
        if (ed === 0 && enemyAdjGroups === 0 && capN === 0) h -= 3.0;
        else if (ed === 1 && enemyAdjGroups === 0 && ownAdjGroups === 0) h -= 1.1;
      }

      if (selfLib >= 3) h += Math.min(2.0, selfLib * 0.3);
      if (stones === 0 && ed >= 2) h += 0.4;

      scored.push({
        pos: pos,
        h: h,
        capturedCount: capN,
        prior: 0,
        visits: 0,
        winrate: 0.5,
      });
    }

    scored.sort(function (a, b) { return b.h - a.h; });
    const topN = Math.max(1, maxCandidates || 16);
    const top = scored.slice(0, Math.min(topN, scored.length));
    if (top.length > 0) {
      const maxH = top[0].h;
      let sumE = 0;
      for (let i = 0; i < top.length; i++) {
        top[i].prior = Math.exp((top[i].h - maxH) * 0.16);
        sumE += top[i].prior;
      }
      for (let i = 0; i < top.length; i++) top[i].prior /= sumE;
    }
    return top;
  }

  function influenceEval(board, size, komi) {
    if (root.ZenGoHeatmap && typeof root.ZenGoHeatmap.computeInfluence === 'function') {
      const inf = root.ZenGoHeatmap.computeInfluence(board, size, komi);
      return { winrateBlack: inf.winrateEst, leadBlack: inf.leadBlack };
    }
    const n = size * size;
    const field = new Float32Array(n);
    for (let p = 0; p < n; p++) {
      if (!board[p]) continue;
      const sign = board[p] === BLACK ? 1 : -1;
      const x = p % size;
      const y = (p / size) | 0;
      for (let q = 0; q < n; q++) {
        const qx = q % size;
        const qy = (q / size) | 0;
        const d = Math.abs(x - qx) + Math.abs(y - qy);
        field[q] += sign * Math.exp(-d / 2.6);
      }
    }
    let black = 0;
    let white = 0;
    for (let p = 0; p < n; p++) {
      if (board[p] === BLACK) black += 1;
      else if (board[p] === WHITE) white += 1;
      else if (field[p] > 0.18) black += 0.85;
      else if (field[p] < -0.18) white += 0.85;
    }
    const lead = black - (white + (komi || 7.5));
    const wr = 1 / (1 + Math.exp(-lead / 9));
    return { winrateBlack: wr, leadBlack: lead };
  }

  function rollout(startBoard, size, startColor, startKo, maxDepth, komi) {
    const E = engine();
    const b = new Uint8Array(startBoard);
    const n = size * size;
    let c = startColor;
    let ko = startKo;
    let passes = 0;
    for (let d = 0; d < maxDepth; d++) {
      let bestPos = -1;
      let bestScore = -999;
      const trials = Math.min(16, Math.max(8, (n * 0.12) | 0));
      const enemy = opponent(c);
      for (let t = 0; t < trials; t++) {
        const p = (Math.random() * n) | 0;
        if (b[p] !== EMPTY || p === ko) continue;
        if (E.isLikelyEye(b, size, p, c)) continue;
        let sc = Math.random() * 1.3;
        const nb = neighborsOf(size, p);
        let adjE = 0;
        let adjO = 0;
        let adjEmpty = 0;
        for (let i = 0; i < nb.length; i++) {
          const q = b[nb[i]];
          if (q === enemy) adjE++;
          else if (q === c) adjO++;
          else adjEmpty++;
        }
        if (adjE > 0) sc += 0.9;
        if (adjO >= 1 && adjO <= 2) sc += 0.4;
        if (adjEmpty === 0 && adjE === 0) sc -= 5;
        if (sc > bestScore) {
          bestScore = sc;
          bestPos = p;
        }
      }
      if (bestPos < 0) {
        passes++;
        if (passes >= 2) break;
        c = opponent(c);
        ko = -1;
        continue;
      }
      const r = E.playInPlaceFast(b, size, bestPos, c, ko);
      if (r) {
        passes = 0;
        ko = r.koPoint;
      } else {
        passes++;
        if (passes >= 2) break;
        ko = -1;
      }
      c = opponent(c);
    }
    return influenceEval(b, size, komi);
  }

  function makeNode(pos, parent, prior, colorToPlay) {
    return {
      pos: pos,
      parent: parent,
      children: null,
      visits: 0,
      wins: 0,
      prior: prior || 0,
      colorToPlay: colorToPlay,
      untried: null,
    };
  }

  function puct(child, parentVisits, cPuct) {
    const q = child.visits > 0 ? child.wins / child.visits : 0.5;
    const u = cPuct * child.prior * Math.sqrt(parentVisits + 1) / (1 + child.visits);
    return q + u;
  }

  function expand(node, board, size, color, ko, hashState, maxCand) {
    const moves = heuristicMoves(board, size, color, ko, node.pos, maxCand, hashState);
    node.untried = moves.slice();
    node.children = [];
    return moves;
  }

  function applyMoveOnState(state, pos) {
    const E = engine();
    if (pos < 0) {
      state.toPlay = opponent(state.toPlay);
      state.ko = -1;
      state.passes++;
      state.lastMove = -1;
      return true;
    }
    const r = E.tryPlay(state.board, state.size, state.hi, state.lo, pos, state.toPlay, state.ancestors, state.ko, false);
    if (!r.ok) {
      const fastBoard = new Uint8Array(state.board);
      const fast = E.playInPlaceFast(fastBoard, state.size, pos, state.toPlay, state.ko);
      if (!fast) return false;
      state.board = fastBoard;
      const h = E.computeFullHash(fastBoard, state.size);
      state.hi = h.hi;
      state.lo = h.lo;
      state.ko = fast.koPoint;
    } else {
      state.board = r.board;
      state.hi = r.hi;
      state.lo = r.lo;
      state.ko = r.koPoint;
      state.ancestors.add(r.hashKey);
    }
    state.toPlay = opponent(state.toPlay);
    state.passes = 0;
    state.lastMove = pos;
    return true;
  }

  function cloneSearchState(src) {
    return {
      size: src.size,
      board: new Uint8Array(src.board),
      hi: src.hi,
      lo: src.lo,
      toPlay: src.toPlay,
      ko: src.ko,
      ancestors: new Set(src.ancestors),
      passes: src.passes || 0,
      lastMove: src.lastMove,
      komi: src.komi,
    };
  }

  function tierParams(tierLevel, size) {
    const t = tierLevel == null ? 1 : tierLevel;
    if (t <= 0) return { cPuct: 1.1, maxCand: 10, rollout: size === 19 ? 10 : 14, slice: 8 };
    if (t === 1) return { cPuct: 1.25, maxCand: 14, rollout: size === 19 ? 16 : 22, slice: 12 };
    return { cPuct: 1.35, maxCand: 18, rollout: size === 19 ? 24 : 32, slice: 14 };
  }

  function searchOnce(rootState, budget, tierLevel, onProgress) {
    const params = tierParams(tierLevel, rootState.size);
    const rootColor = rootState.toPlay;
    const tree = makeNode(-2, null, 1, rootColor);
    const hashState = { hi: rootState.hi, lo: rootState.lo, ancestors: rootState.ancestors };
    expand(tree, rootState.board, rootState.size, rootColor, rootState.ko, hashState, params.maxCand);

    if (tierLevel <= 0 && tree.untried.length) {
      const best = tree.untried[0];
      const ev = influenceEval(rootState.board, rootState.size, rootState.komi);
      const candidates = tree.untried.slice(0, 3).map(function (m) {
        return {
          pos: m.pos,
          coord: root.ZenGo.posToCoord(m.pos, rootState.size),
          visits: 1,
          winrate: ev.winrateBlack,
          prior: m.prior,
        };
      });
      return {
        bestMove: best.pos,
        sims: 0,
        totalSims: 0,
        winrateBlack: ev.winrateBlack,
        leadBlack: ev.leadBlack,
        candidates: candidates,
      };
    }

    let sims = 0;
    const target = Math.max(1, budget | 0);
    while (sims < target) {
      const state = cloneSearchState(rootState);
      let node = tree;
      const path = [tree];

      while (node.children && node.untried && node.untried.length === 0 && node.children.length > 0) {
        let best = node.children[0];
        let bestScore = -1e9;
        const maximize = node.colorToPlay === rootColor;
        for (let i = 0; i < node.children.length; i++) {
          const ch = node.children[i];
          let sc = puct(ch, node.visits, params.cPuct);
          if (!maximize) sc = (1 - (ch.visits ? ch.wins / ch.visits : 0.5)) + (sc - (ch.visits ? ch.wins / ch.visits : 0.5));
          if (sc > bestScore) {
            bestScore = sc;
            best = ch;
          }
        }
        if (!applyMoveOnState(state, best.pos)) break;
        node = best;
        path.push(node);
      }

      if (node.untried && node.untried.length) {
        const mv = node.untried.shift();
        if (applyMoveOnState(state, mv.pos)) {
          const child = makeNode(mv.pos, node, mv.prior, state.toPlay);
          node.children.push(child);
          node = child;
          path.push(node);
        }
      }

      if (!node.untried && state.passes < 2) {
        const hs = { hi: state.hi, lo: state.lo, ancestors: state.ancestors };
        expand(node, state.board, state.size, state.toPlay, state.ko, hs, params.maxCand);
      }

      const ev = rollout(state.board, state.size, state.toPlay, state.ko, params.rollout, state.komi);
      const blackWin = ev.winrateBlack;
      for (let i = 0; i < path.length; i++) {
        const nd = path[i];
        nd.visits++;
        nd.wins += blackWin;
      }
      sims++;
      if (onProgress && (sims % 8 === 0 || sims === target)) {
        onProgress({ sims: sims, total: target });
      }
    }

    const kids = (tree.children || []).slice().sort(function (a, b) { return b.visits - a.visits; });
    let bestMove = -1;
    if (kids.length) bestMove = kids[0].pos;
    else if (tree.untried && tree.untried.length) bestMove = tree.untried[0].pos;

    const wr = tree.visits ? tree.wins / tree.visits : 0.5;
    const candidates = kids.slice(0, 3).map(function (ch) {
      return {
        pos: ch.pos,
        coord: root.ZenGo.posToCoord(ch.pos, rootState.size),
        visits: ch.visits,
        winrate: ch.visits ? ch.wins / ch.visits : 0.5,
        prior: ch.prior,
      };
    });
    const evRoot = influenceEval(rootState.board, rootState.size, rootState.komi);
    return {
      bestMove: bestMove,
      sims: sims,
      totalSims: sims,
      winrateBlack: wr,
      leadBlack: evRoot.leadBlack,
      candidates: candidates,
    };
  }

  let activeToken = 0;

  function cancel() {
    activeToken++;
  }

  function searchAsync(params, onProgress, onDone) {
    const token = ++activeToken;
    const game = root.ZenGo.getSearchState ? root.ZenGo.getSearchState() : null;
    if (!game) {
      if (onDone) onDone({ bestMove: -1, sims: 0, totalSims: 0, winrateBlack: 0.5, candidates: [] });
      return;
    }
    const budget = (params && params.budget) || 80;
    const tier = params && params.tierLevel != null ? params.tierLevel : 1;
    const slice = tierParams(tier, game.size).slice;
    const rootState = cloneSearchState(game);

    if (tier <= 0) {
      const res = searchOnce(rootState, budget, 0, onProgress);
      if (token === activeToken && onDone) onDone(res);
      return;
    }

    const paramsT = tierParams(tier, game.size);
    const rootColor = rootState.toPlay;
    const tree = makeNode(-2, null, 1, rootColor);
    expand(tree, rootState.board, rootState.size, rootColor, rootState.ko, { hi: rootState.hi, lo: rootState.lo, ancestors: rootState.ancestors }, paramsT.maxCand);
    let sims = 0;

    function step() {
      if (token !== activeToken) return;
      const t0 = performance.now();
      while (sims < budget && performance.now() - t0 < slice) {
        const state = cloneSearchState(rootState);
        let node = tree;
        const path = [tree];
        while (node.children && node.untried && node.untried.length === 0 && node.children.length > 0) {
          let best = node.children[0];
          let bestScore = -1e9;
          for (let i = 0; i < node.children.length; i++) {
            const ch = node.children[i];
            const sc = puct(ch, node.visits, paramsT.cPuct);
            if (sc > bestScore) {
              bestScore = sc;
              best = ch;
            }
          }
          if (!applyMoveOnState(state, best.pos)) break;
          node = best;
          path.push(node);
        }
        if (node.untried && node.untried.length) {
          const mv = node.untried.shift();
          if (applyMoveOnState(state, mv.pos)) {
            const child = makeNode(mv.pos, node, mv.prior, state.toPlay);
            node.children.push(child);
            node = child;
            path.push(node);
          }
        }
        if (!node.untried && state.passes < 2) {
          expand(node, state.board, state.size, state.toPlay, state.ko, { hi: state.hi, lo: state.lo, ancestors: state.ancestors }, paramsT.maxCand);
        }
        const ev = rollout(state.board, state.size, state.toPlay, state.ko, paramsT.rollout, state.komi);
        for (let i = 0; i < path.length; i++) {
          path[i].visits++;
          path[i].wins += ev.winrateBlack;
        }
        sims++;
      }
      if (onProgress) onProgress({ sims: sims, total: budget });
      if (sims < budget) {
        setTimeout(step, 0);
        return;
      }
      const kids = (tree.children || []).slice().sort(function (a, b) { return b.visits - a.visits; });
      let bestMove = kids.length ? kids[0].pos : (tree.untried && tree.untried[0] ? tree.untried[0].pos : -1);
      const wr = tree.visits ? tree.wins / tree.visits : 0.5;
      const candidates = kids.slice(0, 3).map(function (ch) {
        return {
          pos: ch.pos,
          coord: root.ZenGo.posToCoord(ch.pos, rootState.size),
          visits: ch.visits,
          winrate: ch.visits ? ch.wins / ch.visits : 0.5,
          prior: ch.prior,
        };
      });
      if (onDone) {
        onDone({
          bestMove: bestMove,
          sims: sims,
          totalSims: sims,
          winrateBlack: wr,
          leadBlack: influenceEval(rootState.board, rootState.size, rootState.komi).leadBlack,
          candidates: candidates,
        });
      }
    }
    setTimeout(step, 0);
  }

  function searchSync(params) {
    const game = root.ZenGo.getSearchState();
    const budget = (params && params.budget) || 80;
    const tier = params && params.tierLevel != null ? params.tierLevel : 1;
    return searchOnce(cloneSearchState(game), budget, tier, null);
  }

  root.ZenGoAI = {
    heuristicMoves: heuristicMoves,
    searchAsync: searchAsync,
    searchSync: searchSync,
    cancel: cancel,
    influenceEval: influenceEval,
    rollout: rollout,
  };
})(typeof window !== 'undefined' ? window : globalThis);
