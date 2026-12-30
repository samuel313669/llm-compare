import { initialBoard, cloneBoard, RED, BLACK, opposite } from './constants.js';
import {
  applyMove,
  isLegalMove,
  legalMovesForColor,
  isInCheck,
  gameStatus,
} from './rules.js';
import { moveToChinese } from './notation.js';

/**
 * @typedef {{
 *   board: import('./constants.js').Piece[][],
 *   turn: import('./constants.js').Color,
 *   lastMove: import('./moves.js').Move | null,
 *   result: { outcome: 'checkmate'|'stalemate', winner: import('./constants.js').Color } | null,
 *   consecutiveChecks: { red: number, black: number },
 *   inCheck: boolean,
 * }} GameSnapshot
 */

export class Game {
  constructor() {
    /** @type {GameSnapshot} */
    this.state = this._freshState();
    /** @type {{ state: GameSnapshot, notation: string }[]} */
    this.history = [];
  }

  _freshState() {
    return {
      board: initialBoard(),
      turn: RED,
      lastMove: null,
      result: null,
      consecutiveChecks: { red: 0, black: 0 },
      inCheck: false,
    };
  }

  get board() {
    return this.state.board;
  }

  get turn() {
    return this.state.turn;
  }

  /**
   * @param {import('./moves.js').Move} move
   */
  play(move) {
    if (this.state.result) return { ok: false, reason: 'ended' };
    const color = this.state.turn;
    if (!isLegalMove(this.state.board, move, color)) {
      return { ok: false, reason: 'illegal' };
    }
    const notation = moveToChinese(this.state.board, move);
    this.history.push({
      state: {
        ...this.state,
        board: cloneBoard(this.state.board),
        consecutiveChecks: { ...this.state.consecutiveChecks },
      },
      notation,
    });
    const nextBoard = applyMove(this.state.board, move);
    const nextTurn = opposite(color);
    const oppStatus = gameStatus(nextBoard, nextTurn);
    const gaveCheck = isInCheck(nextBoard, nextTurn);
    const consecutiveChecks = {
      red: this.state.consecutiveChecks.red,
      black: this.state.consecutiveChecks.black,
    };
    if (gaveCheck) {
      consecutiveChecks[color] = consecutiveChecks[color] + 1;
    } else {
      consecutiveChecks[color] = 0;
    }

    this.state = {
      board: nextBoard,
      turn: nextTurn,
      lastMove: move,
      inCheck: gaveCheck,
      consecutiveChecks,
      result:
        oppStatus === 'playing'
          ? null
          : {
              outcome: oppStatus,
              winner: oppStatus === 'checkmate' ? color : opposite(color),
            },
    };
    return {
      ok: true,
      notation,
      check: gaveCheck,
      consecutiveChecks: consecutiveChecks[color],
    };
  }

  undo(count = 1) {
    if (this.history.length === 0) return false;
    const steps = Math.min(count, this.history.length);
    for (let i = 0; i < steps; i++) this.history.pop();
    if (this.history.length === 0) {
      this.state = this._freshState();
    } else {
      const prev = this.history[this.history.length - 1].state;
      this.state = {
        ...prev,
        board: cloneBoard(prev.board),
        consecutiveChecks: { ...prev.consecutiveChecks },
      };
    }
    return true;
  }

  legalMoves() {
    if (this.state.result) return [];
    return legalMovesForColor(this.state.board, this.state.turn);
  }

  notations() {
    return this.history.map((h, i) => `${i + 1}. ${h.notation}`);
  }
}