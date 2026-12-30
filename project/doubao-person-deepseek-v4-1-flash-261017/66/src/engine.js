/* ==========================================================================
 * 国粹弈林 · 中国象棋规则引擎（纯原生 JavaScript，零外部依赖）
 * --------------------------------------------------------------------------
 * 棋盘：9 列 × 10 行交叉点，board 为 Int8Array(90)，index = row * 9 + col
 *       行 0 为黑方底线（上方），行 9 为红方底线（下方）
 * 棋子：红方为正、黑方为负：K=1 帅, A=2 仕, B=3 相, N=4 马, R=5 车, C=6 炮, P=7 兵
 * 走法：整数编码 move = from | (to << 8)
 * 局面：{ board: Int8Array(90), turn: RED | BLACK }
 * ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.XQEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ------------------------------ 常量 ------------------------------ */
  const RED = 1;
  const BLACK = -1;
  const K = 1; // 帅 / 将
  const A = 2; // 仕 / 士
  const B = 3; // 相 / 象
  const N = 4; // 马
  const R = 5; // 车
  const C = 6; // 炮
  const P = 7; // 兵 / 卒

  const START_FEN = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w';

  const PIECE_CHARS = {
    1: '帅', 2: '仕', 3: '相', 4: '马', 5: '车', 6: '炮', 7: '兵',
    '-1': '将', '-2': '士', '-3': '象', '-4': '马', '-5': '车', '-6': '炮', '-7': '卒'
  };
  const PIECE_NAMES = {
    K: '帅', A: '仕', B: '相', N: '马', R: '车', C: '炮', P: '兵'
  };

  const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ELEPHANT_OFFSETS = [[-2, -2], [-2, 2], [2, -2], [2, 2]];
  // [dr, dc, 马腿行偏移, 马腿列偏移]
  const HORSE_OFFSETS = [
    [-2, -1, -1, 0], [-2, 1, -1, 0],
    [-1, -2, 0, -1], [-1, 2, 0, 1],
    [1, -2, 0, -1], [1, 2, 0, 1],
    [2, -1, 1, 0], [2, 1, 1, 0]
  ];
  const HORSE_ATTACK_OFFSETS = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1]
  ];

  const FEN_PIECES = {
    k: -K, a: -A, b: -B, e: -B, n: -N, h: -N, r: -R, c: -C, p: -P,
    K: K, A: A, B: B, E: B, N: N, H: N, R: R, C: C, P: P
  };
  const FEN_CHARS = {
    1: 'K', 2: 'A', 3: 'B', 4: 'N', 5: 'R', 6: 'C', 7: 'P',
    '-1': 'k', '-2': 'a', '-3': 'b', '-4': 'n', '-5': 'r', '-6': 'c', '-7': 'p'
  };

  /* ------------------------------ 基础工具 ------------------------------ */
  function sq(row, col) { return row * 9 + col; }
  function rowOf(s) { return (s / 9) | 0; }
  function colOf(s) { return s % 9; }
  function inBoard(r, c) { return r >= 0 && r < 10 && c >= 0 && c < 9; }
  function sideOf(p) { return p > 0 ? RED : (p < 0 ? BLACK : 0); }
  function typeOf(p) { return p > 0 ? p : -p; }
  function encodeMove(from, to) { return from | (to << 8); }
  function moveFrom(m) { return m & 0xff; }
  function moveTo(m) { return (m >> 8) & 0xff; }
  function moveToRC(fromRow, fromCol, toRow, toCol) { return encodeMove(sq(fromRow, fromCol), sq(toRow, toCol)); }
  function pieceChar(piece) { return PIECE_CHARS[piece] || ''; }
  function pieceAt(piece) { return PIECE_CHARS[piece] || ''; }

  function inPalace(side, r, c) {
    if (c < 3 || c > 5) return false;
    return side === RED ? (r >= 7 && r <= 9) : (r >= 0 && r <= 2);
  }

  /* ------------------------------ FEN / 局面 ------------------------------ */
  function parseFen(fen) {
    const parts = String(fen).trim().split(/\s+/);
    const rows = parts[0].split('/');
    if (rows.length !== 10) throw new Error('无效 FEN：需要 10 行');
    const board = new Int8Array(90);
    for (let r = 0; r < 10; r++) {
      let c = 0;
      for (const ch of rows[r]) {
        if (ch >= '1' && ch <= '9') {
          c += Number(ch);
        } else {
          const p = FEN_PIECES[ch];
          if (p === undefined) throw new Error('无效 FEN 棋子字符：' + ch);
          if (c > 8) throw new Error('无效 FEN：第 ' + (r + 1) + ' 行超出 9 列');
          board[r * 9 + c] = p;
          c++;
        }
      }
      if (c !== 9) throw new Error('无效 FEN：第 ' + (r + 1) + ' 行有 ' + c + ' 列');
    }
    const turn = parts[1] === 'b' ? BLACK : RED;
    return { board, turn };
  }

  function toFen(pos) {
    const rows = [];
    for (let r = 0; r < 10; r++) {
      let row = '';
      let empty = 0;
      for (let c = 0; c < 9; c++) {
        const p = pos.board[r * 9 + c];
        if (p === 0) { empty++; continue; }
        if (empty > 0) { row += String(empty); empty = 0; }
        row += FEN_CHARS[String(p)];
      }
      if (empty > 0) row += String(empty);
      rows.push(row);
    }
    return rows.join('/') + ' ' + (pos.turn === BLACK ? 'b' : 'w');
  }

  function createInitialPosition() { return parseFen(START_FEN); }
  function createEmptyPosition(turn) { return { board: new Int8Array(90), turn: turn === BLACK ? BLACK : RED }; }
  function clonePosition(pos) { return { board: pos.board.slice(), turn: pos.turn }; }

  /* ------------------------------ 伪着法生成 ------------------------------ */
  function generatePseudoMovesFrom(board, from, side) {
    const moves = [];
    const p = board[from];
    if (p === 0 || sideOf(p) !== side) return moves;
    const type = typeOf(p);
    const r = (from / 9) | 0;
    const c = from % 9;
    const enemy = -side;

    const tryAdd = (to) => {
      const t = board[to];
      if (t === 0) { moves.push(from | (to << 8)); return true; }
      if (sideOf(t) === enemy && typeOf(t) !== K) { moves.push(from | (to << 8)); return true; }
      return false;
    };

    switch (type) {
      case R: {
        for (let d = 0; d < 4; d++) {
          const dr = ORTHO[d][0], dc = ORTHO[d][1];
          let rr = r + dr, cc = c + dc;
          while (inBoard(rr, cc)) {
            const to = rr * 9 + cc;
            if (!tryAdd(to)) break;
            if (board[to] !== 0) break;
            rr += dr; cc += dc;
          }
        }
        break;
      }
      case C: {
        // 不吃子：沿直线走空位，不可越子；吃子：必须恰好越过唯一一个炮架，落在其后的第一个敌子上
        for (let d = 0; d < 4; d++) {
          const dr = ORTHO[d][0], dc = ORTHO[d][1];
          let rr = r + dr, cc = c + dc;
          while (inBoard(rr, cc) && board[rr * 9 + cc] === 0) {
            moves.push(from | ((rr * 9 + cc) << 8));
            rr += dr; cc += dc;
          }
          if (!inBoard(rr, cc)) continue; // 一路无子
          // (rr, cc) 为炮架，越过炮架继续寻找其后的第一个棋子
          rr += dr; cc += dc;
          while (inBoard(rr, cc) && board[rr * 9 + cc] === 0) {
            rr += dr; cc += dc;
          }
          if (inBoard(rr, cc)) {
            const t = board[rr * 9 + cc];
            if (sideOf(t) === enemy && typeOf(t) !== K) {
              moves.push(from | ((rr * 9 + cc) << 8));
            }
          }
        }
        break;
      }
      case N: {
        for (let i = 0; i < 8; i++) {
          const dr = HORSE_OFFSETS[i][0], dc = HORSE_OFFSETS[i][1];
          const lr = HORSE_OFFSETS[i][2], lc = HORSE_OFFSETS[i][3];
          const rr = r + dr, cc = c + dc;
          if (!inBoard(rr, cc)) continue;
          if (board[(r + lr) * 9 + (c + lc)] !== 0) continue; // 蹩马腿
          tryAdd(rr * 9 + cc);
        }
        break;
      }
      case B: {
        for (let i = 0; i < 4; i++) {
          const dr = ELEPHANT_OFFSETS[i][0], dc = ELEPHANT_OFFSETS[i][1];
          const rr = r + dr, cc = c + dc;
          if (!inBoard(rr, cc)) continue;
          if (side === RED ? rr < 5 : rr > 4) continue; // 相/象不可过河
          if (board[(r + dr / 2) * 9 + (c + dc / 2)] !== 0) continue; // 塞象眼
          tryAdd(rr * 9 + cc);
        }
        break;
      }
      case A: {
        for (let i = 0; i < 4; i++) {
          const rr = r + DIAG[i][0], cc = c + DIAG[i][1];
          if (!inPalace(side, rr, cc)) continue;
          tryAdd(rr * 9 + cc);
        }
        break;
      }
      case K: {
        for (let i = 0; i < 4; i++) {
          const rr = r + ORTHO[i][0], cc = c + ORTHO[i][1];
          if (!inPalace(side, rr, cc)) continue;
          tryAdd(rr * 9 + cc);
        }
        break;
      }
      case P: {
        const fr = r - side; // 红方 r-1，黑方 r+1
        if (inBoard(fr, c)) tryAdd(fr * 9 + c);
        const crossed = side === RED ? r <= 4 : r >= 5;
        if (crossed) { // 过河后可横走一步，永不后退
          if (c - 1 >= 0) tryAdd(r * 9 + c - 1);
          if (c + 1 < 9) tryAdd(r * 9 + c + 1);
        }
        break;
      }
      default:
        break;
    }
    return moves;
  }

  function generatePseudoMoves(board, side) {
    const moves = [];
    for (let from = 0; from < 90; from++) {
      const p = board[from];
      if (p === 0 || sideOf(p) !== side) continue;
      const ms = generatePseudoMovesFrom(board, from, side);
      for (let i = 0; i < ms.length; i++) moves.push(ms[i]);
    }
    return moves;
  }

  /* ------------------------------ 攻击 / 将军检测 ------------------------------ */
  /**
   * 判断 square 是否正被 bySide 一方攻击（用于将帅受将检测）。
   * 士/相永远无法越宫/过河攻击到对方将帅，因此只需检测：车、炮、马（含蹩腿反向校验）、
   * 兵/卒、将帅照面（飞将）与贴面将。
   */
  function isSquareAttacked(board, target, bySide) {
    const r = (target / 9) | 0;
    const c = target % 9;

    // 1) 车、炮、将帅照面（同纵线无遮挡）
    for (let d = 0; d < 4; d++) {
      const dr = ORTHO[d][0], dc = ORTHO[d][1];
      let rr = r + dr, cc = c + dc;
      let firstFound = false;
      while (inBoard(rr, cc)) {
        const p = board[rr * 9 + cc];
        if (p !== 0) {
          if (!firstFound) {
            firstFound = true;
            if (sideOf(p) === bySide) {
              const t = typeOf(p);
              if (t === R) return true;
              if (t === K) {
                if (dc === 0) return true; // 同纵线且中间无子：将帅照面
                if (Math.abs(rr - r) + Math.abs(cc - c) === 1) return true; // 贴面将（兜底）
              }
            }
          } else {
            // 第二枚棋子：若为对方炮，则恰好隔着唯一炮架，构成炮将
            if (sideOf(p) === bySide && typeOf(p) === C) return true;
            break;
          }
        }
        rr += dr; cc += dc;
      }
    }

    // 2) 马：反向校验马腿是否被蹩
    for (let i = 0; i < 8; i++) {
      const dr = HORSE_ATTACK_OFFSETS[i][0];
      const dc = HORSE_ATTACK_OFFSETS[i][1];
      const hr = r + dr, hc = c + dc;
      if (!inBoard(hr, hc)) continue;
      if (board[hr * 9 + hc] !== bySide * N) continue;
      const legR = r + Math.sign(dr);
      const legC = c + Math.sign(dc);
      if (board[legR * 9 + legC] === 0) return true;
    }

    // 3) 兵 / 卒
    if (bySide === RED) {
      if (r + 1 < 10 && board[(r + 1) * 9 + c] === RED * P) return true; // 正下方红兵向前
      if (r <= 4) { // 过河红兵可横走
        if (c - 1 >= 0 && board[r * 9 + c - 1] === RED * P) return true;
        if (c + 1 < 9 && board[r * 9 + c + 1] === RED * P) return true;
      }
    } else {
      if (r - 1 >= 0 && board[(r - 1) * 9 + c] === BLACK * P) return true; // 正上方黑卒向前
      if (r >= 5) { // 过河黑卒可横走
        if (c - 1 >= 0 && board[r * 9 + c - 1] === BLACK * P) return true;
        if (c + 1 < 9 && board[r * 9 + c + 1] === BLACK * P) return true;
      }
    }
    return false;
  }

  function findKing(board, side) {
    const r0 = side === RED ? 7 : 0;
    for (let r = r0; r < r0 + 3; r++) {
      for (let c = 3; c <= 5; c++) {
        if (board[r * 9 + c] === side * K) return r * 9 + c;
      }
    }
    // 兜底：异常局面下扫描全盘
    for (let s = 0; s < 90; s++) if (board[s] === side * K) return s;
    return -1;
  }

  function isKingInCheck(pos, side) {
    const s = side === undefined ? pos.turn : side;
    const ks = findKing(pos.board, s);
    if (ks < 0) return true;
    return isSquareAttacked(pos.board, ks, -s);
  }

  /* ------------------------------ 走子 / 悔子 ------------------------------ */
  /** 执行一步棋（不校验合法性），返回被吃棋子编码（0 表示空位） */
  function doMove(pos, move) {
    const from = move & 0xff;
    const to = (move >> 8) & 0xff;
    const board = pos.board;
    const captured = board[to];
    board[to] = board[from];
    board[from] = 0;
    pos.turn = -pos.turn;
    return captured;
  }

  function undoMove(pos, move, captured) {
    const from = move & 0xff;
    const to = (move >> 8) & 0xff;
    const board = pos.board;
    board[from] = board[to];
    board[to] = captured;
    pos.turn = -pos.turn;
  }

  /* ------------------------------ 合法着法 ------------------------------ */
  function generateLegalMoves(pos) {
    const side = pos.turn;
    const pseudo = generatePseudoMoves(pos.board, side);
    const legal = [];
    for (let i = 0; i < pseudo.length; i++) {
      const m = pseudo[i];
      const cap = doMove(pos, m);
      if (!isKingInCheck(pos, side)) legal.push(m); // 过滤送将、照面、未应将
      undoMove(pos, m, cap);
    }
    return legal;
  }

  function generateLegalMovesFrom(pos, from) {
    const side = pos.turn;
    const p = pos.board[from];
    if (p === 0 || sideOf(p) !== side) return [];
    const pseudo = generatePseudoMovesFrom(pos.board, from, side);
    const legal = [];
    for (let i = 0; i < pseudo.length; i++) {
      const m = pseudo[i];
      const cap = doMove(pos, m);
      if (!isKingInCheck(pos, side)) legal.push(m);
      undoMove(pos, m, cap);
    }
    return legal;
  }

  function isLegalMove(pos, move) {
    if (typeof move !== 'number' || !Number.isInteger(move) || move < 0) return false;
    const from = move & 0xff;
    const to = (move >> 8) & 0xff;
    if (from >= 90 || to >= 90 || from === to) return false;
    const board = pos.board;
    const p = board[from];
    if (p === 0 || sideOf(p) !== pos.turn) return false;
    const t = board[to];
    if (t !== 0 && (sideOf(t) === pos.turn || typeOf(t) === K)) return false;
    const pseudo = generatePseudoMovesFrom(board, from, pos.turn);
    if (pseudo.indexOf(move) === -1) return false;
    const cap = doMove(pos, move);
    const ok = !isKingInCheck(pos, -pos.turn);
    undoMove(pos, move, cap);
    return ok;
  }

  /* ------------------------------ 局面状态 ------------------------------ */
  /**
   * 返回 { over, winner, reason, inCheck, legalMoves }
   * 中国象棋：将死（checkmate）与困毙（stalemate，无子可走）均判当前行棋方负。
   */
  function getGameStatus(pos) {
    const inCheck = isKingInCheck(pos, pos.turn);
    const legalMoves = generateLegalMoves(pos);
    if (legalMoves.length === 0) {
      return {
        over: true,
        winner: -pos.turn,
        reason: inCheck ? 'checkmate' : 'stalemate',
        inCheck,
        legalMoves
      };
    }
    return { over: false, winner: 0, reason: null, inCheck, legalMoves };
  }

  /* ------------------------------ 性能基准 perft ------------------------------ */
  function perft(pos, depth) {
    if (depth <= 0) return 1;
    const moves = generateLegalMoves(pos);
    if (depth === 1) return moves.length;
    let nodes = 0;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const cap = doMove(pos, m);
      nodes += perft(pos, depth - 1);
      undoMove(pos, m, cap);
    }
    return nodes;
  }

  function perftDivide(pos, depth) {
    const result = {};
    const moves = generateLegalMoves(pos);
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const cap = doMove(pos, m);
      result[m] = perft(pos, depth - 1);
      undoMove(pos, m, cap);
    }
    return result;
  }

  return {
    RED, BLACK,
    K, A, B, N, R, C, P,
    START_FEN,
    PIECE_CHARS, PIECE_NAMES,
    sq, rowOf, colOf, inBoard, sideOf, typeOf,
    encodeMove, moveFrom, moveTo, moveToRC,
    pieceChar, pieceAt, inPalace,
    parseFen, toFen, createInitialPosition, createEmptyPosition, clonePosition,
    generatePseudoMoves, generatePseudoMovesFrom,
    isSquareAttacked, findKing, isKingInCheck,
    doMove, undoMove,
    generateLegalMoves, generateLegalMovesFrom, isLegalMove,
    getGameStatus, perft, perftDivide
  };
});