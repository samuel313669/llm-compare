/* =====================================================================
 * TetriEvo AI — Stage 1: Pure deterministic Tetris core engine
 * 10x20 board · 7-Bag PRNG · SRS rotation + wall kicks · Hold · Scoring
 * No DOM / no timers / no external dependencies.
 * ===================================================================== */
(function (global) {
  'use strict';
  var TE = global.TetriEvo || (global.TetriEvo = {});

  var COLS = 10;
  var ROWS = 20;

  // Piece ids: 1=I 2=O 3=T 4=S 5=Z 6=J 7=L
  var TYPE_NAMES = [null, 'I', 'O', 'T', 'S', 'Z', 'J', 'L'];
  var COLORS = [null,
    '#18e4ff', // I  electric cyan
    '#ffd21f', // O  solar yellow
    '#b45cff', // T  neon violet
    '#3dff8f', // S  spring green
    '#ff4060', // Z  crimson
    '#3f7dff', // J  cobalt blue
    '#ff9a2e'  // L  ember orange
  ];

  // SRS shapes in N x N bounding boxes (x right, y down), 4 rotation states.
  var SHAPES = [null, null, null, null, null, null, null, null];
  function defShape(type, rots) {
    SHAPES[type] = rots.map(function (flat) {
      var n = flat.length / 2;
      var xs = new Int8Array(n), ys = new Int8Array(n);
      for (var i = 0; i < n; i++) { xs[i] = flat[i * 2]; ys[i] = flat[i * 2 + 1]; }
      return { n: n, xs: xs, ys: ys };
    });
  }
  defShape(1, [ // I
    [0, 1, 1, 1, 2, 1, 3, 1],
    [2, 0, 2, 1, 2, 2, 2, 3],
    [0, 2, 1, 2, 2, 2, 3, 2],
    [1, 0, 1, 1, 1, 2, 1, 3]
  ]);
  defShape(2, [ // O
    [1, 0, 2, 0, 1, 1, 2, 1],
    [1, 0, 2, 0, 1, 1, 2, 1],
    [1, 0, 2, 0, 1, 1, 2, 1],
    [1, 0, 2, 0, 1, 1, 2, 1]
  ]);
  defShape(3, [ // T
    [1, 0, 0, 1, 1, 1, 2, 1],
    [1, 0, 1, 1, 2, 1, 1, 2],
    [0, 1, 1, 1, 2, 1, 1, 2],
    [1, 0, 0, 1, 1, 1, 1, 2]
  ]);
  defShape(4, [ // S
    [1, 0, 2, 0, 0, 1, 1, 1],
    [1, 0, 1, 1, 2, 1, 2, 2],
    [1, 1, 2, 1, 0, 2, 1, 2],
    [0, 0, 0, 1, 1, 1, 1, 2]
  ]);
  defShape(5, [ // Z
    [0, 0, 1, 0, 1, 1, 2, 1],
    [2, 0, 1, 1, 2, 1, 1, 2],
    [0, 1, 1, 1, 1, 2, 2, 2],
    [1, 0, 0, 1, 1, 1, 0, 2]
  ]);
  defShape(6, [ // J
    [0, 0, 0, 1, 1, 1, 2, 1],
    [1, 0, 2, 0, 1, 1, 1, 2],
    [0, 1, 1, 1, 2, 1, 2, 2],
    [1, 0, 1, 1, 0, 2, 1, 2]
  ]);
  defShape(7, [ // L
    [2, 0, 0, 1, 1, 1, 2, 1],
    [1, 0, 1, 1, 1, 2, 2, 2],
    [0, 1, 1, 1, 2, 1, 0, 2],
    [0, 0, 1, 0, 1, 1, 1, 2]
  ]);

  // SRS wall-kick tables, converted to y-down screen coordinates.
  var KICK_JLSTZ = {
    '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]]
  };
  var KICK_I = {
    '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
    '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
    '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
    '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
    '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
    '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
    '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
    '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]]
  };
  var KICK_O = {
    '0>1': [[0, 0]], '1>0': [[0, 0]], '1>2': [[0, 0]], '2>1': [[0, 0]],
    '2>3': [[0, 0]], '3>2': [[0, 0]], '3>0': [[0, 0]], '0>3': [[0, 0]]
  };

  var LINE_SCORES = [0, 100, 300, 500, 800];

  // Deterministic 32-bit PRNG (mulberry32).
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashSeed(seed) {
    if (typeof seed === 'number' && isFinite(seed)) return (seed >>> 0) || 0x9E3779B9;
    var str = String(seed == null ? 'tetrievo' : seed);
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) || 0x9E3779B9;
  }

  function TetrisEngine(seed) {
    this.reset(seed == null ? 20261224 : seed);
  }

  TetrisEngine.prototype.reset = function (seed) {
    this.seed = hashSeed(seed);
    this.rng = mulberry32(this.seed);
    this.board = new Uint8Array(ROWS * COLS);
    this.bag = [];
    this.queue = [];
    this.holdType = 0;
    this.holdUsed = false;
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.combo = 0;
    this.maxCombo = 0;
    this.pieces = 0;
    this.tetrisCount = 0;
    this.linesByClear = [0, 0, 0, 0, 0];
    this.gameOver = false;
    this.current = null;
    this.lastEvent = null;
    this.spawnPiece();
  };

  TetrisEngine.prototype.refillBag = function () {
    var bag = [1, 2, 3, 4, 5, 6, 7];
    for (var i = 6; i > 0; i--) {
      var j = Math.floor(this.rng() * (i + 1));
      var tmp = bag[i]; bag[i] = bag[j]; bag[j] = tmp;
    }
    for (var k = 0; k < 7; k++) this.bag.push(bag[k]);
  };

  TetrisEngine.prototype.takeNext = function () {
    while (this.queue.length < 8) {
      if (this.bag.length === 0) this.refillBag();
      this.queue.push(this.bag.shift());
    }
    return this.queue.shift();
  };

  TetrisEngine.prototype.getNext = function (n) {
    return this.queue.slice(0, n == null ? 3 : n);
  };

  TetrisEngine.prototype.spawnPiece = function (forcedType) {
    if (this.gameOver) return false;
    var t = forcedType || this.takeNext();
    this.current = { type: t, rot: 0, x: 3, y: 0 };
    this.holdUsed = false;
    if (this.collides(t, 0, 3, 0)) {
      this.current = null;
      this.gameOver = true;
      this.lastEvent = { type: 'gameover', reason: 'blockout' };
      return false;
    }
    return true;
  };

  TetrisEngine.prototype.collides = function (type, rot, x, y) {
    var sh = SHAPES[type][rot & 3];
    var board = this.board;
    for (var i = 0; i < sh.n; i++) {
      var cx = x + sh.xs[i];
      var cy = y + sh.ys[i];
      if (cx < 0 || cx >= COLS || cy >= ROWS) return true;
      if (cy >= 0 && board[cy * COLS + cx] !== 0) return true;
    }
    return false;
  };

  TetrisEngine.prototype.tryMove = function (dx, dy) {
    var cur = this.current;
    if (!cur || this.gameOver) return false;
    if (this.collides(cur.type, cur.rot, cur.x + dx, cur.y + dy)) return false;
    cur.x += dx;
    cur.y += dy;
    return true;
  };

  TetrisEngine.prototype.tryRotate = function (dir) {
    var cur = this.current;
    if (!cur || this.gameOver) return false;
    var from = cur.rot;
    var to = (from + (dir >= 0 ? 1 : 3)) & 3;
    if (to === from) return false;
    var table = cur.type === 1 ? KICK_I : (cur.type === 2 ? KICK_O : KICK_JLSTZ);
    var kicks = table[from + '>' + to] || KICK_JLSTZ[from + '>' + to];
    for (var i = 0; i < kicks.length; i++) {
      var kx = kicks[i][0], ky = kicks[i][1];
      if (!this.collides(cur.type, to, cur.x + kx, cur.y + ky)) {
        cur.rot = to;
        cur.x += kx;
        cur.y += ky;
        return true;
      }
    }
    return false;
  };

  TetrisEngine.prototype.softDrop = function () {
    if (!this.current || this.gameOver) return false;
    if (this.collides(this.current.type, this.current.rot, this.current.x, this.current.y + 1)) return false;
    this.current.y += 1;
    this.score += 1;
    return true;
  };

  TetrisEngine.prototype.getGhostY = function () {
    var cur = this.current;
    if (!cur) return 0;
    var y = cur.y;
    while (!this.collides(cur.type, cur.rot, cur.x, y + 1)) y++;
    return y;
  };

  TetrisEngine.prototype.hardDrop = function () {
    var cur = this.current;
    if (!cur || this.gameOver) return null;
    var y = cur.y;
    while (!this.collides(cur.type, cur.rot, cur.x, y + 1)) y++;
    var dist = y - cur.y;
    cur.y = y;
    var dropScore = dist * 2;
    this.score += dropScore;
    var ev = this.lockPiece();
    if (ev) ev.dropScore = dropScore;
    return ev;
  };

  TetrisEngine.prototype.lockPiece = function () {
    var cur = this.current;
    if (!cur || this.gameOver) return null;
    var sh = SHAPES[cur.type][cur.rot];
    var board = this.board;
    var lockedCells = [];
    var above = 0;
    for (var i = 0; i < sh.n; i++) {
      var cx = cur.x + sh.xs[i];
      var cy = cur.y + sh.ys[i];
      if (cy < 0) { above++; continue; }
      board[cy * COLS + cx] = cur.type;
      lockedCells.push([cx, cy]);
    }

    // Locate complete rows.
    var clearedRows = [];
    var fullFlags = new Uint8Array(ROWS);
    for (var r = 0; r < ROWS; r++) {
      var base = r * COLS;
      var full = true;
      for (var c = 0; c < COLS; c++) {
        if (board[base + c] === 0) { full = false; break; }
      }
      if (full) { fullFlags[r] = 1; clearedRows.push(r); }
    }
    var n = clearedRows.length;

    // Collapse board (rows above shift down, top rows zeroed).
    if (n > 0) {
      var write = ROWS - 1;
      for (var rr = ROWS - 1; rr >= 0; rr--) {
        if (fullFlags[rr]) continue;
        if (write !== rr) board.copyWithin(write * COLS, rr * COLS, rr * COLS + COLS);
        write--;
      }
      if (write >= 0) board.fill(0, 0, (write + 1) * COLS);
    }

    // Scoring.
    var prevLevel = this.level;
    var gained = LINE_SCORES[n] * prevLevel;
    if (n > 0) {
      this.combo++;
      if (this.combo > 1) gained += 50 * (this.combo - 1) * prevLevel;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.lines += n;
      this.linesByClear[n]++;
      if (n === 4) this.tetrisCount++;
      this.level = Math.floor(this.lines / 10) + 1;
    } else {
      this.combo = 0;
    }
    this.score += gained;
    this.pieces++;

    var event = {
      type: 'lock',
      pieceType: cur.type,
      cells: lockedCells,
      clearedRows: clearedRows,
      count: n,
      combo: this.combo,
      scoreGained: gained,
      tetris: n === 4,
      levelUp: this.level > prevLevel,
      level: this.level,
      pieces: this.pieces,
      above: above
    };
    this.lastEvent = event;
    this.current = null;

    if (above === sh.n) {
      // Lock-out: entire piece froze above the visible field.
      this.gameOver = true;
      event.lockout = true;
    } else {
      this.spawnPiece();
    }
    return event;
  };

  TetrisEngine.prototype.hold = function () {
    var cur = this.current;
    if (!cur || this.holdUsed || this.gameOver) return false;
    var curType = cur.type;
    var incoming;
    if (this.holdType === 0) {
      incoming = this.takeNext();
      this.holdType = curType;
    } else {
      incoming = this.holdType;
      this.holdType = curType;
    }
    this.current = { type: incoming, rot: 0, x: 3, y: 0 };
    this.holdUsed = true;
    this.lastEvent = { type: 'hold', from: curType, to: incoming };
    if (this.collides(incoming, 0, 3, 0)) {
      this.current = null;
      this.gameOver = true;
      this.lastEvent = { type: 'gameover', reason: 'blockout' };
    }
    return true;
  };

  // Reset the active piece back to its spawn pose (used when live weights change).
  TetrisEngine.prototype.respawnCurrent = function () {
    var cur = this.current;
    if (!cur || this.gameOver) return false;
    cur.rot = 0; cur.x = 3; cur.y = 0;
    if (this.collides(cur.type, 0, 3, 0)) {
      this.gameOver = true;
      this.current = null;
      return false;
    }
    return true;
  };

  TetrisEngine.prototype.tetrisRate = function () {
    if (this.lines <= 0) return 0;
    return (this.linesByClear[4] * 4) / this.lines;
  };

  TetrisEngine.prototype.heights = function () {
    var hs = new Int16Array(COLS);
    for (var c = 0; c < COLS; c++) {
      for (var r = 0; r < ROWS; r++) {
        if (this.board[r * COLS + c] !== 0) { hs[c] = ROWS - r; break; }
      }
    }
    return hs;
  };

  TE.COLS = COLS;
  TE.ROWS = ROWS;
  TE.TYPE_NAMES = TYPE_NAMES;
  TE.COLORS = COLORS;
  TE.SHAPES = SHAPES;
  TE.KICK_JLSTZ = KICK_JLSTZ;
  TE.KICK_I = KICK_I;
  TE.mulberry32 = mulberry32;
  TE.hashSeed = hashSeed;
  TE.TetrisEngine = TetrisEngine;

  if (typeof module !== 'undefined' && module.exports) module.exports = TE;
})(typeof globalThis !== 'undefined' ? globalThis : this);