/** @typedef {'red'|'black'} Color */
/** @typedef {'king'|'advisor'|'elephant'|'horse'|'rook'|'cannon'|'pawn'} PieceType */
/** @typedef {{ type: PieceType, color: Color }} Piece */

export const FILES = 9;
export const RANKS = 10;

/** rank 0 = black home row, rank 9 = red home row */
export const RED = 'red';
export const BLACK = 'black';

export const PIECE_CHARS = {
  red: { king: '帅', advisor: '仕', elephant: '相', horse: '马', rook: '车', cannon: '炮', pawn: '兵' },
  black: { king: '将', advisor: '士', elephant: '象', horse: '马', rook: '车', cannon: '炮', pawn: '卒' },
};

export function opposite(color) {
  return color === RED ? BLACK : RED;
}

export function inPalace(file, rank, color) {
  if (file < 3 || file > 5) return false;
  if (color === RED) return rank >= 7 && rank <= 9;
  return rank >= 0 && rank <= 2;
}

export function crossedRiver(rank, color) {
  if (color === RED) return rank <= 4;
  return rank >= 5;
}

export function initialBoard() {
  const b = Array.from({ length: RANKS }, () => Array(FILES).fill(null));
  const place = (rank, file, type, color) => {
    b[rank][file] = { type, color };
  };
  const back = (backRank, cannonRank, color) => {
    place(backRank, 0, 'rook', color);
    place(backRank, 1, 'horse', color);
    place(backRank, 2, 'elephant', color);
    place(backRank, 3, 'advisor', color);
    place(backRank, 5, 'advisor', color);
    place(backRank, 6, 'elephant', color);
    place(backRank, 7, 'horse', color);
    place(backRank, 8, 'rook', color);
    place(backRank, 4, 'king', color);
    place(cannonRank, 1, 'cannon', color);
    place(cannonRank, 7, 'cannon', color);
  };
  back(0, 2, BLACK);
  back(9, 7, RED);
  for (let f = 0; f < FILES; f += 2) {
    place(3, f, 'pawn', BLACK);
    place(6, f, 'pawn', RED);
  }
  return b;
}

export function cloneBoard(board) {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function kingPosition(board, color) {
  for (let r = 0; r < RANKS; r++) {
    for (let f = 0; f < FILES; f++) {
      const p = board[r][f];
      if (p && p.type === 'king' && p.color === color) return { file: f, rank: r };
    }
  }
  return null;
}