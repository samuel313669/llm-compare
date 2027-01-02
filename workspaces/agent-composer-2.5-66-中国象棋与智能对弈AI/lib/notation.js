import { PIECE_CHARS, RED } from './constants.js';

/** Red view: file 0 = 九 … file 8 = 一 */
const RED_FILES = ['九', '八', '七', '六', '五', '四', '三', '二', '一'];
const BLACK_FILES = ['１', '２', '３', '４', '５', '６', '７', '８', '９'];

const PIECE_NOTATION = {
  red: { king: '帅', advisor: '仕', elephant: '相', horse: '马', rook: '车', cannon: '炮', pawn: '兵' },
  black: { king: '将', advisor: '士', elephant: '象', horse: '马', rook: '车', cannon: '炮', pawn: '卒' },
};

function fileLabel(file, color) {
  return color === RED ? RED_FILES[file] : BLACK_FILES[file];
}

/**
 * @param {import('./constants.js').Piece[][]} board
 * @param {import('./moves.js').Move} move
 */
export function moveToChinese(board, move) {
  const piece = board[move.fromRank][move.fromFile];
  if (!piece) return '';
  const name = PIECE_NOTATION[piece.color][piece.type];
  const fromF = fileLabel(move.fromFile, piece.color);
  const df = move.toFile - move.fromFile;
  const dr = move.toRank - move.fromRank;
  const forward = piece.color === RED ? -dr : dr;

  if (df === 0) {
    return `${name}${fromF}${forward > 0 ? '进' : '退'}${Math.abs(forward)}`;
  }
  if (dr === 0) {
    return `${name}${fromF}平${fileLabel(move.toFile, piece.color)}`;
  }
  const diag = `${name}${fromF}${forward > 0 ? '进' : '退'}${fileLabel(move.toFile, piece.color)}`;
  return diag;
}