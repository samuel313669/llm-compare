import { createSortContext, SORTERS } from './sorters.mjs';

/**
 * Animation runner with pause / reset / cancel (no overlapping timers).
 */
export class SortRunner {
  /** @param {{ onStep: (s: object) => void, onDone?: () => void, onIdle?: () => void }} hooks */
  constructor(hooks) {
    this.hooks = hooks;
    this.state = 'idle'; // idle | running | paused | verifying
    this._gen = null;
    this._ctx = null;
    this._raf = null;
    this._timer = null;
    this._speedMs = 16;
    this._abort = false;
    this._drainPromise = null;
    this._runId = 0;
    /** @type {(() => void) | null} */
    this._completeRun = null;
  }

  get running() {
    return this.state === 'running' || this.state === 'verifying';
  }

  setSpeedMs(ms) {
    this._speedMs = Math.max(0, ms);
  }

  reset() {
    this._abort = true;
    this._clearSchedulers();
    this._gen = null;
    this._ctx = null;
    this.state = 'idle';
    this._runId += 1;
    if (this._completeRun) {
      const done = this._completeRun;
      this._completeRun = null;
      done();
    }
    this.hooks.onIdle?.();
  }

  pause() {
    if (this.state === 'running') {
      this.state = 'paused';
      this._clearSchedulers();
    }
  }

  resume() {
    if (this.state === 'paused' && this._gen) {
      this.state = 'running';
      this._schedulePump(this._runId);
    }
  }

  /**
   * @param {string} algoId
   * @param {number[]} array
   */
  async start(algoId, array) {
    this.reset();
    const runId = this._runId;
    this._abort = false;
    const factory = SORTERS[algoId];
    if (!factory) throw new Error(`Unknown algorithm: ${algoId}`);
    this._ctx = createSortContext(array);
    this._gen = factory(this._ctx);
    this.state = 'running';
    await new Promise((resolve) => {
      this._completeRun = resolve;
      void this._pump(runId);
    });
  }

  _clearSchedulers() {
    if (this._raf != null) {
      cancelAnimationFrame(this._raf);
      this._raf = null;
    }
    if (this._timer != null) {
      clearTimeout(this._timer);
      this._timer = null;
    }
  }

  _schedulePump(runId) {
    this._clearSchedulers();
    if (this._speedMs === 0) {
      this._raf = requestAnimationFrame(() => this._pump(runId));
    } else {
      this._timer = setTimeout(() => this._pump(runId), this._speedMs);
    }
  }

  async _pump(runId) {
    if (runId !== this._runId || this._abort || this.state !== 'running' || !this._gen) return;
    const next = await this._gen.next();
    if (next.done) {
      this._gen = null;
      this.state = 'verifying';
      await this._runVerifySweep(runId);
      if (runId !== this._runId) return;
      this.state = 'idle';
      this.hooks.onDone?.();
      this.hooks.onIdle?.();
      if (this._completeRun) {
        const done = this._completeRun;
        this._completeRun = null;
        done();
      }
      return;
    }
    const step = next.value;
    this.hooks.onStep({
      ...step,
      array: this._ctx.array.slice(),
      stats: { ...this._ctx.stats },
    });
    this._schedulePump(runId);
  }

  async _runVerifySweep(runId) {
    const arr = this._ctx.array;
    const n = arr.length;
    for (let i = 0; i < n; i++) {
      if (runId !== this._runId || this._abort) return;
      this.hooks.onStep({
        kind: 'verify',
        indices: [i],
        array: arr.slice(),
        stats: { ...this._ctx.stats },
        verifyIndex: i,
      });
      await this._delay(this._speedMs || 16);
    }
  }

  _delay(ms) {
    return new Promise((resolve) => {
      this._timer = setTimeout(resolve, ms);
    });
  }
}

// Node shim for requestAnimationFrame in tests
if (typeof globalThis.requestAnimationFrame === 'undefined') {
  globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
}
if (typeof globalThis.cancelAnimationFrame === 'undefined') {
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
}