import { COLS, ROWS, SPAWN_X } from "./constants.js";

const BASE_SHAPES = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
};

function rotateMatrixCW(matrix) {
  const n = matrix.length;
  const out = Array.from({ length: n }, () => Array(n).fill(0));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      out[r][c] = matrix[n - 1 - c][r];
    }
  }
  return out;
}

const SHAPES = {};
for (const type of Object.keys(BASE_SHAPES)) {
  const states = [BASE_SHAPES[type].map((row) => row.slice())];
  for (let i = 1; i < 4; i++) states.push(rotateMatrixCW(states[i - 1]));
  SHAPES[type] = states;
}

export const KICKS_JLSTZ = {
  "01": [
    [0, 0],
    [-1, 0],
    [-1, 1],
    [0, -2],
    [-1, -2],
  ],
  "10": [
    [0, 0],
    [1, 0],
    [1, -1],
    [0, 2],
    [1, 2],
  ],
  "12": [
    [0, 0],
    [1, 0],
    [1, -1],
    [0, 2],
    [1, 2],
  ],
  "21": [
    [0, 0],
    [-1, 0],
    [-1, 1],
    [0, -2],
    [-1, -2],
  ],
  "23": [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, -2],
    [1, -2],
  ],
  "32": [
    [0, 0],
    [-1, 0],
    [-1, -1],
    [0, 2],
    [-1, 2],
  ],
  "30": [
    [0, 0],
    [-1, 0],
    [-1, -1],
    [0, 2],
    [-1, 2],
  ],
  "03": [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, -2],
    [1, -2],
  ],
};

export const KICKS_I = {
  "01": [
    [0, 0],
    [-2, 0],
    [1, 0],
    [-2, -1],
    [1, 2],
  ],
  "10": [
    [0, 0],
    [2, 0],
    [-1, 0],
    [2, 1],
    [-1, -2],
  ],
  "12": [
    [0, 0],
    [-1, 0],
    [2, 0],
    [-1, 2],
    [2, -1],
  ],
  "21": [
    [0, 0],
    [1, 0],
    [-2, 0],
    [1, -2],
    [-2, 1],
  ],
  "23": [
    [0, 0],
    [2, 0],
    [-1, 0],
    [2, 1],
    [-1, -2],
  ],
  "32": [
    [0, 0],
    [-2, 0],
    [1, 0],
    [-2, -1],
    [1, 2],
  ],
  "30": [
    [0, 0],
    [1, 0],
    [-2, 0],
    [1, -2],
    [-2, 1],
  ],
  "03": [
    [0, 0],
    [-1, 0],
    [2, 0],
    [-1, 2],
    [2, -1],
  ],
};

export const COLORS = {
  I: { base: "#00d4ff", light: "#b8f5ff", dark: "#007a99" },
  J: { base: "#3a6cff", light: "#c5d4ff", dark: "#1a3ca8" },
  L: { base: "#ff9a2e", light: "#ffe2b8", dark: "#b45f00" },
  O: { base: "#ffd600", light: "#fff6a8", dark: "#a88c00" },
  S: { base: "#3dff8a", light: "#c8ffe0", dark: "#00a84e" },
  T: { base: "#b84dff", light: "#e8c8ff", dark: "#6e1fad" },
  Z: { base: "#ff3d6e", light: "#ffc8d8", dark: "#a8003a" },
};

export function shapeMatrix(type, rot) {
  return SHAPES[type][((rot % 4) + 4) % 4];
}

export function pieceCells(type, rot, px, py) {
  const matrix = shapeMatrix(type, rot);
  const cells = [];
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix.length; c++) {
      if (matrix[r][c]) cells.push({ x: px + c, y: py + r });
    }
  }
  return cells;
}

export function emptyBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

export function cloneBoard(board) {
  return board.map((row) => row.slice());
}

export function boardCellFilled(board, x, y) {
  if (x < 0 || x >= COLS || y >= ROWS) return true;
  if (y < 0) return false;
  return board[y][x] !== 0;
}

export function canPlace(board, type, rot, px, py) {
  const matrix = shapeMatrix(type, rot);
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix.length; c++) {
      if (!matrix[r][c]) continue;
      const bx = px + c;
      const by = py + r;
      if (bx < 0 || bx >= COLS || by >= ROWS) return false;
      if (by >= 0 && board[by][bx] !== 0) return false;
    }
  }
  return true;
}

export function ghostY(board, type, rot, px, startY) {
  let gy = startY;
  while (canPlace(board, type, rot, px, gy + 1)) gy++;
  return gy;
}

export function spawnY(type) {
  return 0;
}

export function spawnX(type) {
  return SPAWN_X[type];
}

export function tryRotate(board, piece, dir) {
  if (piece.type === "O") return null;
  const from = piece.rot;
  const to = (from + dir + 4) % 4;
  const table = piece.type === "I" ? KICKS_I : KICKS_JLSTZ;
  const kicks = table[`${from}${to}`] || [[0, 0]];
  for (const [kx, kyUp] of kicks) {
    const nx = piece.x + kx;
    const ny = piece.y - kyUp;
    if (canPlace(board, piece.type, to, nx, ny)) {
      return { type: piece.type, rot: to, x: nx, y: ny };
    }
  }
  return null;
}