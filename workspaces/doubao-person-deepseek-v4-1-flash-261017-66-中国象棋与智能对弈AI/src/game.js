/* ==========================================================================
 * 国粹弈林 · 对局状态机（走子、记谱、无限悔棋、连续将军检测）
 * --------------------------------------------------------------------------
 * 依赖：XQEngine（规则引擎）、XQNotation（记谱）
 * ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./engine.js'), require('./notation.js'));
  } else {
    root.XQGame = factory(root.XQEngine, root.XQNotation);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (E, Notation) {
  'use strict';

  const RED = E.RED;
  const BLACK = E.BLACK;
  const PERPETUAL_CHECK_THRESHOLD = 3;

  const MODES = { AI: 'ai', LOCAL: 'local' };
  const DIFFICULTY_KEYS = ['easy', 'medium', 'hard'];

  function sideName(side) { return side === RED ? '红方' : '黑方'; }

  class XQGame {
    /**
     * @param {{mode?: 'ai'|'local', humanSide?: number, difficulty?: string, fen?: string}} options
     */
    constructor(options) {
      const opts = options || {};
      this.mode = opts.mode === MODES.LOCAL ? MODES.LOCAL : MODES.AI;
      this.humanSide = opts.humanSide === BLACK ? BLACK : RED;
      this.difficulty = DIFFICULTY_KEYS.indexOf(opts.difficulty) >= 0 ? opts.difficulty : 'medium';
      this.reset(opts.fen);
    }

    /** 重开一局（可指定 FEN 残局/测试局面） */
    reset(fen) {
      this.pos = fen ? E.parseFen(fen) : E.createInitialPosition();
      this.history = [];
      this.lastMove = null;
      this.streaks = { [RED]: 0, [BLACK]: 0 };
      this.status = E.getGameStatus(this.pos);
    }

    /** 更新对局设置并重开一局 */
    setup(options) {
      const opts = options || {};
      if (opts.mode !== undefined) this.mode = opts.mode === MODES.LOCAL ? MODES.LOCAL : MODES.AI;
      if (opts.humanSide !== undefined) this.humanSide = opts.humanSide === BLACK ? BLACK : RED;
      if (opts.difficulty !== undefined) {
        if (DIFFICULTY_KEYS.indexOf(opts.difficulty) >= 0) this.difficulty = opts.difficulty;
      }
      this.reset(opts.fen);
    }

    /** 仅调整难度，不影响当前局面 */
    setDifficulty(key) {
      if (DIFFICULTY_KEYS.indexOf(key) >= 0) this.difficulty = key;
    }

    get board() { return this.pos.board; }
    get turn() { return this.pos.turn; }
    get over() { return this.status.over; }
    get winner() { return this.status.winner; }
    get reason() { return this.status.reason; }
    get inCheck() { return this.status.inCheck; }
    get legalMoves() { return this.status.legalMoves; }
    get aiSide() { return -this.humanSide; }

    isAIControlled(side) {
      return this.mode === MODES.AI && side === -this.humanSide;
    }

    isHumanTurn() {
      return !this.isAIControlled(this.pos.turn);
    }

    legalMovesFrom(from) {
      return this.status.legalMoves.filter(m => (m & 0xff) === from);
    }

    hasLegalMove(move) {
      return this.status.legalMoves.indexOf(move) >= 0;
    }

    /**
     * 落子。严格校验：对局未结束 + 走法在合法着法集合内。
     * @returns {{ok: boolean, error?: string, ...}}
     */
    playMove(move) {
      if (this.status.over) return { ok: false, error: 'game-over' };
      if (this.status.legalMoves.indexOf(move) === -1) return { ok: false, error: 'illegal' };

      const board = this.pos.board;
      const from = E.moveFrom(move);
      const to = E.moveTo(move);
      const piece = board[from];
      const side = E.sideOf(piece);
      const captured = board[to];
      const notation = Notation.moveToNotation(this.pos, move);

      E.doMove(this.pos, move);
      const status = E.getGameStatus(this.pos);

      // 连续将军：同一方连续各自回合均将军则累加；一旦该方某回合未将军则清零
      if (status.inCheck) this.streaks[side] = (this.streaks[side] || 0) + 1;
      else this.streaks[side] = 0;

      const entry = {
        move: move,
        from: from,
        to: to,
        piece: piece,
        captured: captured,
        side: side,
        notation: notation,
        check: status.inCheck,
        over: status.over,
        winner: status.winner,
        reason: status.reason
      };
      this.history.push(entry);
      this.lastMove = entry;
      this.status = status;

      return Object.assign({ ok: true }, entry, { status: status, perpetualHint: this.getPerpetualHint() });
    }

    /** 回退指定步数（受历史长度限制），返回实际回退步数 */
    undo(steps) {
      const n = steps === undefined ? 1 : steps;
      let undone = 0;
      for (let i = 0; i < n && this.history.length > 0; i++) {
        const entry = this.history.pop();
        E.undoMove(this.pos, entry.move, entry.captured);
        undone++;
      }
      if (undone > 0) {
        this.lastMove = this.history.length ? this.history[this.history.length - 1] : null;
        this._recomputeStreaks();
        this.status = E.getGameStatus(this.pos);
      }
      return undone;
    }

    _recomputeStreaks() {
      this.streaks = { [RED]: 0, [BLACK]: 0 };
      for (let i = 0; i < this.history.length; i++) {
        const e = this.history[i];
        if (e.check) this.streaks[e.side] = (this.streaks[e.side] || 0) + 1;
        else this.streaks[e.side] = 0;
      }
    }

    /** 当前是否可悔棋 */
    canUndo() {
      if (this.history.length === 0) return false;
      if (this.mode === MODES.LOCAL) return true;
      // 人机模式：至少已经下过一步“人类方”的棋（执黑时仅 AI 开局一步不可悔）
      return this.history.some(e => e.side === this.humanSide);
    }

    /**
     * 悔棋：
     *  - 本地双人：精准回退一步；
     *  - 人机对战：精准回退到人类方上一次落子之前（通常为两步；人类落子即终局时为一步；
     *    若 AI 刚回应完，则连同 AI 回应一并撤掉，保证仍轮到人类走子）。
     * @returns {number} 实际回退步数
     */
    undoForHuman() {
      if (!this.canUndo()) return 0;
      if (this.mode === MODES.LOCAL) return this.undo(1);
      let undone = this.undo(1);
      while (this.history.length > 0 && this.pos.turn !== this.humanSide) {
        undone += this.undo(1);
      }
      return undone;
    }

    /** 连续将军提示（同一方连续将军达到阈值时触发；仅为提示，不强制判罚） */
    getPerpetualHint() {
      const lastSide = this.lastMove ? this.lastMove.side : 0;
      if (lastSide && this.streaks[lastSide] >= PERPETUAL_CHECK_THRESHOLD) {
        return {
          active: true,
          side: lastSide,
          count: this.streaks[lastSide],
          message: sideName(lastSide) + '已连续将军 ' + this.streaks[lastSide] + ' 次，长将须变着'
        };
      }
      for (const side of [RED, BLACK]) {
        if (this.streaks[side] >= PERPETUAL_CHECK_THRESHOLD) {
          return {
            active: true,
            side: side,
            count: this.streaks[side],
            message: sideName(side) + '已连续将军 ' + this.streaks[side] + ' 次，长将须变着'
          };
        }
      }
      return { active: false, side: 0, count: 0, message: '' };
    }

    getCheckStreak(side) {
      return this.streaks[side] || 0;
    }

    /** 供界面/测试读取的完整快照 */
    getState() {
      return {
        mode: this.mode,
        humanSide: this.humanSide,
        aiSide: this.aiSide,
        difficulty: this.difficulty,
        turn: this.pos.turn,
        board: Array.from(this.pos.board),
        history: this.history.map(e => ({
          move: e.move, from: e.from, to: e.to, piece: e.piece, captured: e.captured,
          side: e.side, notation: e.notation, check: e.check, over: e.over, winner: e.winner, reason: e.reason
        })),
        lastMove: this.lastMove ? {
          from: this.lastMove.from, to: this.lastMove.to, side: this.lastMove.side,
          notation: this.lastMove.notation, check: this.lastMove.check
        } : null,
        over: this.status.over,
        winner: this.status.winner,
        reason: this.status.reason,
        inCheck: this.status.inCheck,
        legalMoves: this.status.legalMoves.slice(),
        canUndo: this.canUndo(),
        streaks: { red: this.streaks[RED] || 0, black: this.streaks[BLACK] || 0 },
        perpetualHint: this.getPerpetualHint()
      };
    }
  }

  return {
    XQGame: XQGame,
    Game: XQGame,
    PERPETUAL_CHECK_THRESHOLD: PERPETUAL_CHECK_THRESHOLD,
    sideName: sideName,
    MODES: MODES,
    DIFFICULTY_KEYS: DIFFICULTY_KEYS
  };
});