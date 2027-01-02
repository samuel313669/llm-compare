import { judgeDeltaMs } from './audioClock.js';
import { JUDGE_WINDOWS } from './constants.js';

/** @typedef {'PERFECT'|'GREAT'|'GOOD'|'MISS'} Judgment */

const JUDGE_SCORE = { PERFECT: 300, GREAT: 200, GOOD: 100, MISS: 0 };

export function createStats() {
  return {
    perfect: 0,
    great: 0,
    good: 0,
    miss: 0,
    combo: 0,
    maxCombo: 0,
    score: 0,
    holdTicks: 0,
  };
}

export function accuracyPercent(stats) {
  const hit = stats.perfect + stats.great + stats.good;
  const total = hit + stats.miss;
  if (total === 0) return 100;
  const weighted = stats.perfect * 1 + stats.great * 0.8 + stats.good * 0.5;
  return Math.round((weighted / total) * 1000) / 10;
}

export function letterGrade(stats, fullCombo) {
  const acc = accuracyPercent(stats);
  if (fullCombo && acc >= 98) return 'S+';
  if (acc >= 97) return 'S';
  if (acc >= 92) return 'A';
  if (acc >= 85) return 'B';
  if (acc >= 70) return 'C';
  return 'D';
}

/**
 * Runtime note state for one chart note.
 * @param {import('./charts.js').GameNote} note
 */
export function createNoteState(note) {
  return {
    note,
    status: 'pending', // pending | active_hold | done | missed
    headJudgment: null,
    holdReleased: false,
  };
}

export class GameplayEngine {
  /** @param {import('./charts.js').GameNote[]} chartNotes */
  constructor(chartNotes) {
    this.noteStates = chartNotes.map(createNoteState);
    this.stats = createStats();
    this.lateWindowMs = JUDGE_WINDOWS.GOOD;
    /** @type {Map<number, { state: ReturnType<typeof createNoteState> }>} */
    this.activeHolds = new Map();
  }

  reset() {
    this.noteStates = this.noteStates.map((s) => createNoteState(s.note));
    this.stats = createStats();
    this.activeHolds.clear();
  }

  /** Notes that can still be hit on this lane */
  _candidates(lane, nowMs) {
    return this.noteStates.filter((s) => {
      if (s.note.lane !== lane || s.status === 'done' || s.status === 'missed') return false;
      const delta = nowMs - s.note.timeMs;
      if (s.status === 'pending') return Math.abs(delta) <= this.lateWindowMs + 50;
      return false;
    });
  }

  /**
   * @returns {{ judgment: Judgment, state: ReturnType<typeof createNoteState> } | null}
   */
  tryHit(lane, nowMs) {
    const candidates = this._candidates(lane, nowMs);
    if (!candidates.length) return null;
    candidates.sort((a, b) => Math.abs(nowMs - a.note.timeMs) - Math.abs(nowMs - b.note.timeMs));
    const state = candidates[0];
    const delta = nowMs - state.note.timeMs;
    const j = judgeDeltaMs(delta, JUDGE_WINDOWS);
    if (!j) {
      this._registerMiss(state, nowMs);
      return { judgment: 'MISS', state };
    }
    state.headJudgment = j;
    state.status = state.note.type === 'hold' ? 'active_hold' : 'done';
    this._addJudge(j);
    if (state.note.type === 'hold') {
      this.activeHolds.set(lane, { state });
    }
    return { judgment: j, state };
  }

  releaseHold(lane, nowMs) {
    const active = this.activeHolds.get(lane);
    if (!active) return null;
    const { state } = active;
    if (state.note.holdEndMs != null && nowMs < state.note.holdEndMs - JUDGE_WINDOWS.GOOD) {
      state.holdReleased = true;
      this._registerMiss(state, nowMs, true);
      this.activeHolds.delete(lane);
      return 'MISS';
    }
    state.status = 'done';
    this.activeHolds.delete(lane);
    return state.headJudgment;
  }

  /** Per-frame hold sustain scoring */
  updateHolds(nowMs) {
    for (const [lane, { state }] of this.activeHolds) {
      if (state.holdReleased) continue;
      if (nowMs > state.note.holdEndMs + JUDGE_WINDOWS.GOOD) {
        state.status = 'done';
        this.activeHolds.delete(lane);
        continue;
      }
      if (nowMs >= state.note.timeMs && nowMs <= state.note.holdEndMs) {
        this.stats.holdTicks++;
        this.stats.score += 2;
        this.stats.combo++;
        if (this.stats.combo > this.stats.maxCombo) this.stats.maxCombo = this.stats.combo;
      }
      void lane;
    }
  }

  /** Auto miss notes that passed the late window */
  updateMisses(nowMs) {
    for (const state of this.noteStates) {
      if (state.status !== 'pending') continue;
      if (nowMs - state.note.timeMs > this.lateWindowMs) {
        this._registerMiss(state, nowMs);
      }
    }
    for (const [lane, { state }] of [...this.activeHolds]) {
      if (nowMs - state.note.holdEndMs > this.lateWindowMs) {
        this._registerMiss(state, nowMs, true);
        this.activeHolds.delete(lane);
      }
    }
  }

  _registerMiss(state, _nowMs, holdBreak = false) {
    state.status = holdBreak ? 'missed' : 'missed';
    state.headJudgment = 'MISS';
    this.stats.miss++;
    this.stats.combo = 0;
    if (!holdBreak) this.stats.score += JUDGE_SCORE.MISS;
  }

  _addJudge(j) {
    const key = j.toLowerCase();
    if (key in this.stats) this.stats[key]++;
    this.stats.score += JUDGE_SCORE[j];
    this.stats.combo++;
    if (this.stats.combo > this.stats.maxCombo) this.stats.maxCombo = this.stats.combo;
  }

  isFullCombo() {
    return this.stats.miss === 0 && this.noteStates.every((s) => s.status === 'done' || s.status === 'active_hold');
  }

  /** AutoPlay: perfect hit when note crosses line */
  autoplayTick(nowMs) {
    for (const state of this.noteStates) {
      if (state.status !== 'pending') continue;
      if (nowMs >= state.note.timeMs && nowMs < state.note.timeMs + 8) {
        const lane = state.note.lane;
        this.tryHit(lane, state.note.timeMs);
      }
    }
    for (const [lane, { state }] of [...this.activeHolds]) {
      if (state.note.holdEndMs != null && nowMs >= state.note.holdEndMs - 2) {
        this.activeHolds.delete(lane);
        state.status = 'done';
      } else if (!this.activeHolds.has(lane)) {
        this.activeHolds.set(lane, { state });
      }
    }
    this.updateMisses(nowMs);
  }
}