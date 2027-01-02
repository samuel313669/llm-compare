/* ZenGo 规则内核：棋块、气、提子、劫/超劫、中国规则数子 */
(function (root) {
  'use strict';

  const EMPTY = 0;
  const BLACK = 1;
  const WHITE = 2;
  const COLS = 'ABCDEFGHJKLMNOPQRST';

  const NEIGHBOR_CACHE = Object.create(null);
  const ZOBRIST = Object.create(null);

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return (t ^ (t >>> 14)) >>> 0;
    };
  }

  function opponent(color) {
    return color === BLACK ? WHITE : BLACK;
  }

  function getNeighbors(size) {
    if (NEIGHBOR_CACHE[size]) return NEIGHBOR_CACHE[size];
    const n = size * size;
    const arr = new Array(n);
    for (let p = 0; p < n; p++) {
      const x = p % size;
      const y = (p / size) | 0;
      const nb = [];
      if (x > 0) nb.push(p - 1);
      if (x + 1 < size) nb.push(p + 1);
      if (y > 0) nb.push(p - size);
      if (y + 1 < size) nb.push(p + size);
      arr[p] = nb;
    }
    NEIGHBOR_CACHE[size] = arr;
    return arr;
  }

  function ensureZobrist(size) {
    if (ZOBRIST[size]) return ZOBRIST[size];
    const rng = mulberry32((0x9e3779b9 ^ Math.imul(size, 0x85ebca6b)) >>> 0);
    const n = size * size;
    const table = new Array(n);
    for (let p = 0; p < n; p++) {
      table[p] = [
        null,
        { hi: rng() | 0, lo: rng() | 0 },
        { hi: rng() | 0, lo: rng() | 0 },
      ];
    }
    ZOBRIST[size] = table;
    return table;
  }

  function hashKeyOf(hi, lo) {
    return (hi >>> 0) + ':' + (lo >>> 0);
  }

  function computeFullHash(board, size) {
    const zob = ensureZobrist(size);
    let hi = 0;
    let lo = 0;
    const n = size * size;
    for (let p = 0; p < n; p++) {
      const c = board[p];
      if (!c) continue;
      hi ^= zob[p][c].hi;
      lo ^= zob[p][c].lo;
    }
    return { hi: hi | 0, lo: lo | 0, key: hashKeyOf(hi, lo) };
  }

  function xorStone(hi, lo, size, pos, color) {
    const z = ensureZobrist(size)[pos][color];
    return { hi: (hi ^ z.hi) | 0, lo: (lo ^ z.lo) | 0 };
  }

  function coordToPosSized(coord, size) {
    if (!coord || typeof coord !== 'string') return -1;
    const col = coord[0].toUpperCase();
    const x = COLS.indexOf(col);
    const row = parseInt(coord.slice(1), 10);
    if (x < 0 || x >= size || !row || row < 1 || row > size) return -1;
    const y = size - row;
    return y * size + x;
  }

  function posToCoord(pos, size) {
    if (pos < 0) return 'pass';
    const x = pos % size;
    const y = (pos / size) | 0;
    return COLS[x] + String(size - y);
  }

  function sgfToPos(s, size) {
    if (!s || s.length < 2) return -1;
    const x = s.charCodeAt(0) - 97;
    const y = s.charCodeAt(1) - 97;
    if (x < 0 || y < 0 || x >= size || y >= size) return -1;
    return y * size + x;
  }

  function posToSgf(pos, size) {
    if (pos < 0) return '';
    const x = pos % size;
    const y = (pos / size) | 0;
    return String.fromCharCode(97 + x) + String.fromCharCode(97 + y);
  }

  function getGroupAt(board, size, pos) {
    const color = board[pos];
    if (!color) {
      return { color: 0, stones: [], liberties: [], libertyCount: 0 };
    }
    const n = size * size;
    const seen = new Uint8Array(n);
    const libSeen = new Uint8Array(n);
    const stones = [];
    const liberties = [];
    const stack = [pos];
    seen[pos] = 1;
    const nbrs = getNeighbors(size);
    while (stack.length) {
      const p = stack.pop();
      stones.push(p);
      const nb = nbrs[p];
      for (let i = 0; i < nb.length; i++) {
        const q = nb[i];
        const v = board[q];
        if (v === EMPTY) {
          if (!libSeen[q]) {
            libSeen[q] = 1;
            liberties.push(q);
          }
        } else if (v === color && !seen[q]) {
          seen[q] = 1;
          stack.push(q);
        }
      }
    }
    return { color, stones, liberties, libertyCount: liberties.length };
  }

  function countLibertiesFast(board, size, pos) {
    return getGroupAt(board, size, pos).libertyCount;
  }

  function collectGroups(board, size) {
    const n = size * size;
    const seen = new Uint8Array(n);
    const groups = [];
    for (let p = 0; p < n; p++) {
      if (!board[p] || seen[p]) continue;
      const g = getGroupAt(board, size, p);
      for (let i = 0; i < g.stones.length; i++) seen[g.stones[i]] = 1;
      groups.push(g);
    }
    return groups;
  }

  function tryPlay(board, size, hi, lo, pos, color, ancestorHashes, koPoint, allowSuicide) {
    const n = size * size;
    if (pos < 0 || pos >= n) return { ok: false, reason: 'offboard' };
    if (board[pos] !== EMPTY) return { ok: false, reason: 'occupied' };
    if (koPoint >= 0 && pos === koPoint) return { ok: false, reason: 'ko' };

    const next = new Uint8Array(board);
    next[pos] = color;
    let nhi = hi | 0;
    let nlo = lo | 0;
    let hx = xorStone(nhi, nlo, size, pos, color);
    nhi = hx.hi;
    nlo = hx.lo;

    const captured = [];
    const enemy = opponent(color);
    const nbrs = getNeighbors(size);
    const checked = new Uint8Array(n);
    const adj = nbrs[pos];
    for (let i = 0; i < adj.length; i++) {
      const q = adj[i];
      if (next[q] !== enemy || checked[q]) continue;
      const g = getGroupAt(next, size, q);
      for (let k = 0; k < g.stones.length; k++) checked[g.stones[k]] = 1;
      if (g.libertyCount === 0) {
        for (let k = 0; k < g.stones.length; k++) {
          const s = g.stones[k];
          next[s] = EMPTY;
          captured.push(s);
          hx = xorStone(nhi, nlo, size, s, enemy);
          nhi = hx.hi;
          nlo = hx.lo;
        }
      }
    }

    const own = getGroupAt(next, size, pos);
    if (own.libertyCount === 0 && !allowSuicide) {
      return { ok: false, reason: 'suicide' };
    }

    const key = hashKeyOf(nhi, nlo);
    if (ancestorHashes && ancestorHashes.has(key)) {
      return { ok: false, reason: 'superko' };
    }

    let newKo = -1;
    if (captured.length === 1 && own.stones.length === 1 && own.libertyCount === 1) {
      newKo = captured[0];
    }

    return {
      ok: true,
      board: next,
      captured,
      hi: nhi,
      lo: nlo,
      hashKey: key,
      koPoint: newKo,
      group: own,
    };
  }

  function playInPlaceFast(board, size, pos, color, koPoint) {
    if (board[pos] !== EMPTY) return null;
    if (koPoint >= 0 && pos === koPoint) return null;
    board[pos] = color;
    const captured = [];
    const enemy = opponent(color);
    const nbrs = getNeighbors(size);
    const n = size * size;
    const checked = new Uint8Array(n);
    const adj = nbrs[pos];
    for (let i = 0; i < adj.length; i++) {
      const q = adj[i];
      if (board[q] !== enemy || checked[q]) continue;
      const g = getGroupAt(board, size, q);
      for (let k = 0; k < g.stones.length; k++) checked[g.stones[k]] = 1;
      if (g.libertyCount === 0) {
        for (let k = 0; k < g.stones.length; k++) {
          board[g.stones[k]] = EMPTY;
          captured.push(g.stones[k]);
        }
      }
    }
    const own = getGroupAt(board, size, pos);
    if (own.libertyCount === 0) {
      board[pos] = EMPTY;
      for (let k = 0; k < captured.length; k++) board[captured[k]] = enemy;
      return null;
    }
    let newKo = -1;
    if (captured.length === 1 && own.stones.length === 1 && own.libertyCount === 1) {
      newKo = captured[0];
    }
    return { captured, koPoint: newKo, selfLib: own.libertyCount };
  }

  function isLikelyEye(board, size, pos, color) {
    if (board[pos] !== EMPTY) return false;
    const nbrs = getNeighbors(size)[pos];
    for (let i = 0; i < nbrs.length; i++) {
      if (board[nbrs[i]] !== color) return false;
    }
    const x = pos % size;
    const y = (pos / size) | 0;
    let enemyDiag = 0;
    let diagCount = 0;
    const diags = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (let i = 0; i < 4; i++) {
      const nx = x + diags[i][0];
      const ny = y + diags[i][1];
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      diagCount++;
      if (board[ny * size + nx] === opponent(color)) enemyDiag++;
    }
    if (diagCount <= 2) return enemyDiag === 0;
    return enemyDiag <= 1;
  }

  function computeChineseScore(board, size, deadSet, komi) {
    const n = size * size;
    const b = new Uint8Array(board);
    const dead = deadSet || new Set();
    if (dead.forEach) {
      dead.forEach(function (p) {
        if (p >= 0 && p < n) b[p] = EMPTY;
      });
    } else {
      for (let i = 0; i < dead.length; i++) {
        const p = dead[i];
        if (p >= 0 && p < n) b[p] = EMPTY;
      }
    }

    let blackAlive = 0;
    let whiteAlive = 0;
    for (let p = 0; p < n; p++) {
      if (b[p] === BLACK) blackAlive++;
      else if (b[p] === WHITE) whiteAlive++;
    }

    const seen = new Uint8Array(n);
    const nbrs = getNeighbors(size);
    let blackTerr = 0;
    let whiteTerr = 0;
    let dame = 0;
    const owner = new Int8Array(n);
    for (let p = 0; p < n; p++) {
      if (b[p] === BLACK) owner[p] = 1;
      else if (b[p] === WHITE) owner[p] = -1;
    }

    for (let p = 0; p < n; p++) {
      if (b[p] !== EMPTY || seen[p]) continue;
      const region = [];
      const stack = [p];
      seen[p] = 1;
      let touchB = false;
      let touchW = false;
      while (stack.length) {
        const q = stack.pop();
        region.push(q);
        const nb = nbrs[q];
        for (let i = 0; i < nb.length; i++) {
          const r = nb[i];
          if (b[r] === EMPTY) {
            if (!seen[r]) {
              seen[r] = 1;
              stack.push(r);
            }
          } else if (b[r] === BLACK) touchB = true;
          else if (b[r] === WHITE) touchW = true;
        }
      }
      let mark = 0;
      if (touchB && !touchW) {
        blackTerr += region.length;
        mark = 1;
      } else if (touchW && !touchB) {
        whiteTerr += region.length;
        mark = -1;
      } else {
        dame += region.length;
        mark = 0;
      }
      for (let i = 0; i < region.length; i++) owner[region[i]] = mark;
    }

    const k = typeof komi === 'number' ? komi : 7.5;
    const blackScore = blackAlive + blackTerr;
    const whiteScore = whiteAlive + whiteTerr + k;
    const diff = blackScore - whiteScore;
    let winner = 0;
    if (diff > 0) winner = BLACK;
    else if (diff < 0) winner = WHITE;
    return {
      blackAlive,
      whiteAlive,
      blackTerr,
      whiteTerr,
      dame,
      blackScore,
      whiteScore,
      komi: k,
      diff,
      winner,
      owner,
    };
  }

  function findActiveKoPoint(board, size, lastCaptured, lastMoveColor) {
    if (!lastCaptured || lastCaptured.length !== 1) return -1;
    return lastCaptured[0];
  }

  const GoEngine = {
    EMPTY,
    BLACK,
    WHITE,
    opponent,
    getNeighbors,
    getGroupAt,
    countLibertiesFast,
    collectGroups,
    tryPlay,
    playInPlaceFast,
    isLikelyEye,
    computeChineseScore,
    findActiveKoPoint,
    computeFullHash,
  };

  const api = {
    EMPTY,
    BLACK,
    WHITE,
    COLS,
    opponent,
    getNeighbors,
    ensureZobrist,
    computeFullHash,
    coordToPosSized,
    posToCoord,
    sgfToPos,
    posToSgf,
    GoEngine,
  };
  root.ZenGoEngineCore = api;
  root.ZenGo = Object.assign(root.ZenGo || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
