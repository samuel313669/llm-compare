/* ==========================================================================
 * 国粹弈林 · 中国象棋标准纵线记谱（中文记谱法）
 * --------------------------------------------------------------------------
 * 规则：
 *  - 红方纵线自右向左用中文数字 一~九；黑方纵线自其右向左用阿拉伯数字 1~9（现代通行标准）。
 *  - 格式：[棋子][起始纵线][进/退/平][终点纵线或步数]
 *      · 车、炮、帅(将)、兵(卒) 直行：进/退后写步数（中文/阿拉伯数字），平后写终点纵线。
 *      · 马、相(象)、仕(士) 斜行：进/退后一律写终点纵线。
 *  - 同一纵线上有多个同兵种己方棋子时：以“前/后/中…”替代起始纵线，如 前车进一、后炮平四。
 *      · 兵(卒) 同线 2 枚：前/后；3 枚：前/中/后；4 枚：前/二/三/后；5 枚：前/二/三/四/后。
 * ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.XQNotation = factory(root.XQEngine);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (E) {
  'use strict';

  const RED = E.RED;
  const BLACK = E.BLACK;
  const K = E.K, A = E.A, B = E.B, N = E.N, R = E.R, C = E.C, P = E.P;

  const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const RED_NAMES = { 1: '帅', 2: '仕', 3: '相', 4: '马', 5: '车', 6: '炮', 7: '兵' };
  const BLACK_NAMES = { 1: '将', 2: '士', 3: '象', 4: '马', 5: '车', 6: '炮', 7: '卒' };

  function numeralText(side, n, style) {
    if (side === RED || style === 'chinese') return CN_NUM[n] || String(n);
    return String(n);
  }

  /** 纵线编号文字：红方 9-col（中文数字），黑方 col+1（阿拉伯数字；style=chinese 时也用中文数字） */
  function fileText(side, col, style) {
    const n = side === RED ? 9 - col : col + 1;
    return numeralText(side, n, style);
  }

  function pieceName(side, type) {
    return (side === RED ? RED_NAMES : BLACK_NAMES)[type] || '';
  }

  function positionalPrefix(type, count, idx) {
    // idx：按“前 → 后”排序后的序号（0 为最靠近对方底线者）
    if (count === 2) return idx === 0 ? '前' : '后';
    if (count === 3) return idx === 0 ? '前' : (idx === 1 ? '中' : '后');
    if (type === P) {
      if (idx === 0) return '前';
      if (idx === count - 1) return '后';
      const mid = ['二', '三', '四', '五'];
      return mid[idx - 1] || String(idx + 1);
    }
    // 其他兵种同线最多两枚；异常情况下兜底为 前/中/后
    if (idx === 0) return '前';
    return idx === count - 1 ? '后' : '中';
  }

  /**
   * 将一步走法转为标准中文记谱。
   * @param {{board: Int8Array, turn: number}} pos 走子前的局面
   * @param {number} move 走法编码
   * @param {{numerals?: 'standard'|'chinese'}} [options]
   */
  function moveToNotation(pos, move, options) {
    const style = options && options.numerals === 'chinese' ? 'chinese' : 'standard';
    const board = pos.board;
    const from = E.moveFrom(move);
    const to = E.moveTo(move);
    const piece = board[from];
    if (!piece) throw new Error('起始格没有棋子，无法记谱');
    const side = E.sideOf(piece);
    const type = E.typeOf(piece);
    const fr = E.rowOf(from), fc = E.colOf(from);
    const tr = E.rowOf(to), tc = E.colOf(to);

    const name = pieceName(side, type);
    if (!name) throw new Error('未知兵种：' + type);

    // 同纵线同兵种（同方同类型）棋子
    const sameFile = [];
    for (let r = 0; r < 10; r++) {
      const s = r * 9 + fc;
      if (board[s] === piece) sameFile.push(s);
    }

    let leadText;
    if (sameFile.length <= 1) {
      // 常规格式：[棋子][起始纵线]，如 炮二平五、马八进七
      leadText = name + fileText(side, fc, style);
    } else {
      // 同线消歧：[前/后/中…][棋子]，如 前车进一、后炮平四
      sameFile.sort((a, b) => (side === RED ? E.rowOf(a) - E.rowOf(b) : E.rowOf(b) - E.rowOf(a)));
      const idx = sameFile.indexOf(from);
      leadText = positionalPrefix(type, sameFile.length, idx) + name;
    }

    let dirText;
    if (tr === fr) dirText = '平';
    else {
      const forward = side === RED ? tr < fr : tr > fr;
      dirText = forward ? '进' : '退';
    }

    let destText;
    if (dirText === '平' || type === N || type === B || type === A) {
      destText = fileText(side, tc, style);
    } else {
      destText = numeralText(side, Math.abs(tr - fr), style);
    }

    return leadText + dirText + destText;
  }

  return {
    moveToNotation,
    moveToChinese: moveToNotation,
    fileText,
    pieceName
  };
});