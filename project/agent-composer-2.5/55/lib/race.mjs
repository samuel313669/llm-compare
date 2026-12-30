import { SortRunner } from './engine.mjs';
import { ALGORITHM_META } from './sorters.mjs';

/**
 * Four-lane race coordinator sharing the same initial array snapshot.
 */
export class RaceArena {
  constructor(hooks) {
    this.hooks = hooks;
    this.lanes = [0, 1, 2, 3].map(() => ({
      runner: new SortRunner({
        onStep: (s) => {},
        onDone: () => {},
      }),
      algoId: 'bubble',
      finished: false,
      rank: null,
      stats: { compares: 0, reads: 0, writes: 0 },
    }));
    this.finishOrder = [];
    this._sharedArray = [];
    this._running = false;
    this._paused = false;
  }

  setAlgorithms(ids) {
    ids.slice(0, 4).forEach((id, i) => {
      this.lanes[i].algoId = id;
    });
  }

  resetAll() {
    this.finishOrder = [];
    this._running = false;
    for (const lane of this.lanes) {
      lane.runner.reset();
      lane.finished = false;
      lane.rank = null;
      lane.stats = { compares: 0, reads: 0, writes: 0 };
    }
  }

  async start(sharedArray, speedMs) {
    this.resetAll();
    this._sharedArray = sharedArray.slice();
    this._running = true;
    const promises = this.lanes.map((lane, li) => this._runLane(lane, li, speedMs));
    await Promise.all(promises);
    this._running = false;
    this.hooks.onRaceEnd?.(this.finishOrder.map((li) => ({
      lane: li,
      algoId: this.lanes[li].algoId,
      rank: this.lanes[li].rank,
      stats: { ...this.lanes[li].stats },
      name: ALGORITHM_META[this.lanes[li].algoId]?.name || this.lanes[li].algoId,
    })));
  }

  pauseAll() {
    this._paused = true;
    for (const lane of this.lanes) lane.runner.pause();
  }

  resumeAll() {
    this._paused = false;
    for (const lane of this.lanes) lane.runner.resume();
  }

  reset() {
    this.resetAll();
    this.hooks.onRaceEnd?.([]);
  }

  async _runLane(lane, laneIndex, speedMs) {
    lane.runner = new SortRunner({
      onStep: (s) => {
        lane.stats = { ...s.stats };
        this.hooks.onLaneStep?.(laneIndex, s);
      },
      onDone: () => {
        if (lane.finished) return;
        lane.finished = true;
        this.finishOrder.push(laneIndex);
        lane.rank = this.finishOrder.length;
        this.hooks.onLaneFinish?.(laneIndex, lane.rank, lane.stats);
      },
    });
    lane.runner.setSpeedMs(speedMs);
    await lane.runner.start(lane.algoId, this._sharedArray.slice());
  }
}