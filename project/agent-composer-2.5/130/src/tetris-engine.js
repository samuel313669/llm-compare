import {
  COLS,
  ROWS,
  TYPE_INDEX,
  LINE_SCORES,
  LINES_PER_LEVEL,
} from "./constants.js";
import { SevenBag } from "./bag.js";
import { createRng } from "./prng.js";
import {
  emptyBoard,
  cloneBoard,
  canPlace,
  pieceCells,
  ghostY,
  spawnX,
  spawnY,
  tryRotate,
} from "./shapes.js";

export class TetrisEngine {
  constructor(options = {}) {
    this.pieceSource = options.pieceSource ?? null;
    this.sharedBag = options.bag ?? null;
    this.rng = options.rng ?? (options.seed != null ? createRng(options.seed) : Math.random);
    this.bag = this.sharedBag ?? new SevenBag(this.rng);
    this.autoPlay = options.autoPlay ?? false;
    this.onEvent = options.onEvent ?? (() => {});
    this.reset(options);
  }

  reset(options = {}) {
    if (options.seed != null) {
      this.rng = createRng(options.seed);
      if (!this.sharedBag) this.bag = new SevenBag(this.rng);
    }
    this.board = emptyBoard();
    this.queue = [];
    this.hold = null;
    this.holdUsed = false;
    this.current = null;
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.combo = 0;
    this.pieces = 0;
    this.tetrisCount = 0;
    this.lineClearEvents = 0;
    this.alive = true;
    this.lineFlash = [];
    this.particles = [];
    this.time = 0;
    this.ensureQueue(3);
    this.spawnNext();
  }

  pullPiece() {
    if (this.pieceSource) return this.pieceSource.next();
    return this.bag.next();
  }

  ensureQueue(n) {
    while (this.queue.length < n) this.queue.push(this.pullPiece());
  }

  peekQueue(n = 3) {
    this.ensureQueue(n);
    return this.queue.slice(0, n);
  }

  spawnPiece(type) {
    const piece = { type, rot: 0, x: spawnX(type), y: spawnY(type) };
    if (!canPlace(this.board, type, 0, piece.x, piece.y)) {
      this.current = null;
      this.alive = false;
      this.onEvent("gameover", { score: this.score, lines: this.lines });
      return false;
    }
    this.current = piece;
    return true;
  }

  spawnNext() {
    this.ensureQueue(1);
    const type = this.queue.shift();
    this.ensureQueue(3);
    this.holdUsed = false;
    return this.spawnPiece(type);
  }

  tryHold() {
    if (!this.alive || !this.current || this.holdUsed) return false;
    const cur = this.current.type;
    if (this.hold === null) {
      this.hold = cur;
      this.ensureQueue(1);
      const incoming = this.queue.shift();
      this.ensureQueue(3);
      this.spawnPiece(incoming);
    } else {
      const swap = this.hold;
      this.hold = cur;
      this.spawnPiece(swap);
    }
    this.holdUsed = true;
    return true;
  }

  move(dx) {
    if (!this.current || !this.alive) return false;
    const nx = this.current.x + dx;
    if (!canPlace(this.board, this.current.type, this.current.rot, nx, this.current.y)) {
      return false;
    }
    this.current.x = nx;
    return true;
  }

  softDrop() {
    if (!this.current || !this.alive) return false;
    const ny = this.current.y + 1;
    if (!canPlace(this.board, this.current.type, this.current.rot, this.current.x, ny)) {
      return false;
    }
    this.current.y = ny;
    this.score += 1;
    return true;
  }

  hardDrop() {
    if (!this.current || !this.alive) return false;
    let dist = 0;
    while (canPlace(this.board, this.current.type, this.current.rot, this.current.x, this.current.y + 1)) {
      this.current.y++;
      dist++;
    }
    if (dist > 0) this.score += dist * 2;
    this.lockCurrent("hard");
    return true;
  }

  rotate(dir) {
    if (!this.current || !this.alive) return false;
    const next = tryRotate(this.board, this.current, dir);
    if (!next) return false;
    this.current = next;
    return true;
  }

  lockCurrent(reason = "lock") {
    if (!this.current || !this.alive) return;
    const piece = this.current;
    let topOut = false;
    for (const cell of pieceCells(piece.type, piece.rot, piece.x, piece.y)) {
      if (cell.y < 0) {
        topOut = true;
        continue;
      }
      if (cell.y < ROWS && cell.x >= 0 && cell.x < COLS) {
        this.board[cell.y][cell.x] = TYPE_INDEX[piece.type];
      }
    }
    this.current = null;
    if (topOut) {
      this.alive = false;
      this.onEvent("gameover", { score: this.score, lines: this.lines });
      return;
    }

    const fullRows = [];
    for (let r = 0; r < ROWS; r++) {
      if (this.board[r].every((v) => v !== 0)) fullRows.push(r);
    }

    if (fullRows.length > 0) {
      this.combo += 1;
      const cleared = fullRows.length;
      if (cleared === 4) this.tetrisCount += 1;
      const base = LINE_SCORES[cleared] || 0;
      const gain = base * this.level + 50 * Math.max(0, this.combo - 1) * this.level;
      this.score += gain;
      this.lines += cleared;
      this.lineClearEvents += 1;
      this.lineFlash = fullRows.slice();
      const rowSet = new Set(fullRows);
      this.board = this.board.filter((_, idx) => !rowSet.has(idx));
      while (this.board.length < ROWS) this.board.unshift(Array(COLS).fill(0));
      const prevLevel = this.level;
      this.level = Math.floor(this.lines / LINES_PER_LEVEL) + 1;
      this.onEvent("clear", {
        rows: cleared,
        combo: this.combo,
        tetris: cleared === 4,
        gain,
        levelUp: this.level > prevLevel,
      });
    } else {
      this.combo = 0;
    }

    this.pieces += 1;
    this.holdUsed = false;
    if (!this.alive) return;
    this.spawnNext();
    this.onEvent("lock", { reason, piece: piece.type });
  }

  getGhost() {
    if (!this.current) return null;
    const y = ghostY(this.board, this.current.type, this.current.rot, this.current.x, this.current.y);
    return { ...this.current, y };
  }

  applyAIMove(rot, x) {
    if (!this.current || !this.alive) return false;
    this.current.rot = rot;
    this.current.x = x;
  while (canPlace(this.board, this.current.type, this.current.rot, this.current.x, this.current.y + 1)) {
      this.current.y++;
    }
    this.lockCurrent("ai");
    return true;
  }

  tickGravity() {
    if (!this.current || !this.alive) return;
    if (canPlace(this.board, this.current.type, this.current.rot, this.current.x, this.current.y + 1)) {
      this.current.y++;
    } else {
      this.lockCurrent("gravity");
    }
  }

  exportBoard() {
    return cloneBoard(this.board);
  }
}

export function lockPieceOnBoard(board, type, rot, x, y) {
  const b = cloneBoard(board);
  let topOut = false;
  for (const cell of pieceCells(type, rot, x, y)) {
    if (cell.y < 0) {
      topOut = true;
      continue;
    }
    if (cell.y < ROWS && cell.x >= 0 && cell.x < COLS) {
      b[cell.y][cell.x] = TYPE_INDEX[type];
    }
  }
  return { board: b, topOut };
}

export function clearFullLines(board) {
  const b = cloneBoard(board);
  const fullRows = [];
  for (let r = 0; r < ROWS; r++) {
    if (b[r].every((v) => v !== 0)) fullRows.push(r);
  }
  if (fullRows.length === 0) return { board: b, cleared: 0 };
  const rowSet = new Set(fullRows);
  const next = b.filter((_, idx) => !rowSet.has(idx));
  while (next.length < ROWS) next.unshift(Array(COLS).fill(0));
  return { board: next, cleared: fullRows.length };
}

export function simulateHardDrop(board, type, rot, x, startY = 0) {
  if (!canPlace(board, type, rot, x, startY)) return null;
  const y = ghostY(board, type, rot, x, startY);
  const locked = lockPieceOnBoard(board, type, rot, x, y);
  if (locked.topOut) return { gameOver: true, board, cleared: 0, y };
  const cleared = clearFullLines(locked.board);
  return {
    gameOver: false,
    board: cleared.board,
    cleared: cleared.cleared,
    y,
    rot,
    x,
  };
}