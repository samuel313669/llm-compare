import {
  algToSq,
  BLACK,
  BISHOP,
  EMPTY,
  KING,
  KNIGHT,
  PAWN,
  piece,
  QUEEN,
  ROOK,
  sq,
  WHITE,
} from './constants.js';

/**
 * @typedef {Object} CastlingRights
 * @property {boolean} wK @property {boolean} wQ @property {boolean} bK @property {boolean} bQ
 */

/**
 * @typedef {Object} GameState
 * @property {Int8Array} board length 64
 * @property {import('./constants.js').Color} turn
 * @property {CastlingRights} castling
 * @property {number} enPassant -1 or target square index
 * @property {number} halfmove plies since capture/pawn move
 * @property {number} fullmove
 */

export function createInitialState() {
  /** @type {GameState} */
  const state = {
    board: new Int8Array(64),
    turn: WHITE,
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: -1,
    halfmove: 0,
    fullmove: 1,
  };
  const setup = [
    ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'],
    ['p', 'p', 'p', 'p', 'p', 'p', 'p', 'p'],
    ['.', '.', '.', '.', '.', '.', '.', '.'],
    ['.', '.', '.', '.', '.', '.', '.', '.'],
    ['.', '.', '.', '.', '.', '.', '.', '.'],
    ['.', '.', '.', '.', '.', '.', '.', '.'],
    ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
    ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'],
  ];
  const map = {
    p: piece(BLACK, PAWN),
    n: piece(BLACK, KNIGHT),
    b: piece(BLACK, BISHOP),
    r: piece(BLACK, ROOK),
    q: piece(BLACK, QUEEN),
    k: piece(BLACK, KING),
    P: piece(WHITE, PAWN),
    N: piece(WHITE, KNIGHT),
    B: piece(WHITE, BISHOP),
    R: piece(WHITE, ROOK),
    Q: piece(WHITE, QUEEN),
    K: piece(WHITE, KING),
  };
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const c = setup[r][f];
      state.board[sq(f, r)] = c === '.' ? EMPTY : map[c];
    }
  }
  return state;
}

/** Deep clone game state */
export function cloneState(state) {
  return {
    board: new Int8Array(state.board),
    turn: state.turn,
    castling: { ...state.castling },
    enPassant: state.enPassant,
    halfmove: state.halfmove,
    fullmove: state.fullmove,
  };
}

export function boardFromFen(fen) {
  const parts = fen.trim().split(/\s+/);
  const rows = parts[0].split('/');
  const state = createInitialState();
  state.board.fill(EMPTY);
  const map = {
    p: piece(BLACK, PAWN),
    n: piece(BLACK, KNIGHT),
    b: piece(BLACK, BISHOP),
    r: piece(BLACK, ROOK),
    q: piece(BLACK, QUEEN),
    k: piece(BLACK, KING),
    P: piece(WHITE, PAWN),
    N: piece(WHITE, KNIGHT),
    B: piece(WHITE, BISHOP),
    R: piece(WHITE, ROOK),
    Q: piece(WHITE, QUEEN),
    K: piece(WHITE, KING),
  };
  for (let r = 0; r < 8; r++) {
    let f = 0;
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '8') {
        f += parseInt(ch, 10);
      } else {
        state.board[sq(f, r)] = map[ch];
        f++;
      }
    }
  }
  if (parts[1]) state.turn = parts[1] === 'w' ? WHITE : BLACK;
  if (parts[2]) {
    state.castling = { wK: false, wQ: false, bK: false, bQ: false };
    for (const c of parts[2]) {
      if (c === 'K') state.castling.wK = true;
      if (c === 'Q') state.castling.wQ = true;
      if (c === 'k') state.castling.bK = true;
      if (c === 'q') state.castling.bQ = true;
    }
  }
  if (parts[3] && parts[3] !== '-') state.enPassant = algToSq(parts[3]);
  else state.enPassant = -1;
  if (parts[4]) state.halfmove = parseInt(parts[4], 10);
  if (parts[5]) state.fullmove = parseInt(parts[5], 10);
  return state;
}

export function fenFromState(state) {
  let fen = '';
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = state.board[sq(f, r)];
      if (p === EMPTY) empty++;
      else {
        if (empty) {
          fen += empty;
          empty = 0;
        }
        const ch = 'PNBRQKpnbrqk'[
          Math.abs(p) - 1 + (p > 0 ? 0 : 6)
        ];
        fen += ch;
      }
    }
    if (empty) fen += empty;
    if (r < 7) fen += '/';
  }
  fen += state.turn === WHITE ? ' w ' : ' b ';
  const cr = [];
  if (state.castling.wK) cr.push('K');
  if (state.castling.wQ) cr.push('Q');
  if (state.castling.bK) cr.push('k');
  if (state.castling.bQ) cr.push('q');
  fen += cr.length ? cr.join('') : '-';
  fen += ' ';
  fen += state.enPassant >= 0 ? sqToAlgLocal(state.enPassant) : '-';
  fen += ` ${state.halfmove} ${state.fullmove}`;
  return fen;
}

function sqToAlgLocal(s) {
  const f = s & 7;
  const r = s >> 3;
  return 'abcdefgh'[f] + String(8 - r);
}