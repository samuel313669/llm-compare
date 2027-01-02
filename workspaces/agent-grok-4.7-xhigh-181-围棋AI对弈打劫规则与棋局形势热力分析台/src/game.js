/* ZenGo 对局状态：落子、虚着、悔棋历史、模式与搜索快照 */
(function (root) {
  'use strict';

  const BLACK = 1;
  const WHITE = 2;

  function E() {
    return root.ZenGo.GoEngine;
  }

  function createGame(size, komi) {
    const n = size * size;
    const board = new Uint8Array(n);
    const hash = root.ZenGo.computeFullHash(board, size);
    return {
      size: size,
      komi: komi == null ? 7.5 : komi,
      board: board,
      hi: hash.hi,
      lo: hash.lo,
      hashKey: hash.key,
      toPlay: BLACK,
      koPoint: -1,
      ancestors: new Set([hash.key]),
      hashHistory: [hash.key],
      captures: { 1: 0, 2: 0 },
      moveNum: 0,
      lastMove: -1,
      passes: 0,
      history: [],
      scoring: false,
      dead: new Set(),
      over: false,
    };
  }

  function cloneGame(g) {
    return {
      size: g.size,
      komi: g.komi,
      board: new Uint8Array(g.board),
      hi: g.hi,
      lo: g.lo,
      hashKey: g.hashKey,
      toPlay: g.toPlay,
      koPoint: g.koPoint,
      ancestors: new Set(g.ancestors),
      hashHistory: g.hashHistory.slice(),
      captures: { 1: g.captures[1], 2: g.captures[2] },
      moveNum: g.moveNum,
      lastMove: g.lastMove,
      passes: g.passes,
      history: g.history.slice(),
      scoring: g.scoring,
      dead: new Set(g.dead),
      over: g.over,
    };
  }

  function snapshotRecord(g) {
    return {
      board: new Uint8Array(g.board),
      hi: g.hi,
      lo: g.lo,
      hashKey: g.hashKey,
      toPlay: g.toPlay,
      koPoint: g.koPoint,
      ancestors: new Set(g.ancestors),
      hashHistory: g.hashHistory.slice(),
      captures: { 1: g.captures[1], 2: g.captures[2] },
      moveNum: g.moveNum,
      lastMove: g.lastMove,
      passes: g.passes,
      scoring: g.scoring,
      dead: new Set(g.dead),
    };
  }

  function restoreRecord(g, rec) {
    g.board = new Uint8Array(rec.board);
    g.hi = rec.hi;
    g.lo = rec.lo;
    g.hashKey = rec.hashKey;
    g.toPlay = rec.toPlay;
    g.koPoint = rec.koPoint;
    g.ancestors = new Set(rec.ancestors);
    g.hashHistory = rec.hashHistory.slice();
    g.captures = { 1: rec.captures[1], 2: rec.captures[2] };
    g.moveNum = rec.moveNum;
    g.lastMove = rec.lastMove;
    g.passes = rec.passes;
    g.scoring = rec.scoring;
    g.dead = new Set(rec.dead);
  }

  function playPos(g, pos) {
    if (g.scoring) return { ok: false, reason: 'scoring' };
    const r = E().tryPlay(g.board, g.size, g.hi, g.lo, pos, g.toPlay, g.ancestors, g.koPoint, false);
    if (!r.ok) return r;
    g.history.push(snapshotRecord(g));
    const mover = g.toPlay;
    g.board = r.board;
    g.hi = r.hi;
    g.lo = r.lo;
    g.hashKey = r.hashKey;
    g.ancestors.add(r.hashKey);
    g.hashHistory.push(r.hashKey);
    g.captures[mover] += r.captured.length;
    g.koPoint = r.koPoint;
    g.lastMove = pos;
    g.moveNum++;
    g.passes = 0;
    g.toPlay = mover === BLACK ? WHITE : BLACK;
    return {
      ok: true,
      captured: r.captured,
      koPoint: r.koPoint,
      color: mover,
      pos: pos,
    };
  }

  function passMove(g) {
    if (g.scoring) return { ok: false, reason: 'scoring' };
    g.history.push(snapshotRecord(g));
    g.passes++;
    g.moveNum++;
    g.lastMove = -1;
    g.koPoint = -1;
    const mover = g.toPlay;
    g.toPlay = mover === BLACK ? WHITE : BLACK;
    if (g.passes >= 2) {
      g.scoring = true;
    }
    return { ok: true, pass: true, color: mover, scoring: g.scoring };
  }

  function undo(g) {
    if (!g.history.length) return false;
    const rec = g.history.pop();
    restoreRecord(g, rec);
    g.over = false;
    return true;
  }

  function resumeFromScoring(g) {
    g.scoring = false;
    g.passes = 0;
    g.dead = new Set();
    g.over = false;
  }

  function toggleDeadGroup(g, pos) {
    if (!g.board[pos]) return;
    const grp = E().getGroupAt(g.board, g.size, pos);
    let allDead = true;
    for (let i = 0; i < grp.stones.length; i++) {
      if (!g.dead.has(grp.stones[i])) {
        allDead = false;
        break;
      }
    }
    for (let i = 0; i < grp.stones.length; i++) {
      if (allDead) g.dead.delete(grp.stones[i]);
      else g.dead.add(grp.stones[i]);
    }
  }

  function scoreNow(g) {
    return E().computeChineseScore(g.board, g.size, g.dead, g.komi);
  }

  root.ZenGoGame = {
    createGame: createGame,
    cloneGame: cloneGame,
    playPos: playPos,
    passMove: passMove,
    undo: undo,
    resumeFromScoring: resumeFromScoring,
    toggleDeadGroup: toggleDeadGroup,
    scoreNow: scoreNow,
  };
})(typeof window !== 'undefined' ? window : globalThis);
