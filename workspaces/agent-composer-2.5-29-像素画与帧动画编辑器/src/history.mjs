/**
 * Undo/redo stack for frame pixel buffers (RGBA clones).
 */
export class HistoryStack {
  /**
   * @param {number} maxSteps default 30
   */
  constructor(maxSteps = 30) {
    this.maxSteps = maxSteps;
    this.undo = [];
    this.redo = [];
  }

  /**
   * @param {Uint8ClampedArray} data current buffer to snapshot before mutation
   */
  pushSnapshot(data) {
    this.undo.push(new Uint8ClampedArray(data));
    if (this.undo.length > this.maxSteps) {
      this.undo.shift();
    }
    this.redo.length = 0;
  }

  canUndo() {
    return this.undo.length > 0;
  }

  canRedo() {
    return this.redo.length > 0;
  }

  /**
   * @param {Uint8ClampedArray} current present buffer; receives restored bytes on undo
   * @returns {boolean}
   */
  undoStep(current) {
    if (!this.canUndo()) return false;
    this.redo.push(new Uint8ClampedArray(current));
    const prev = this.undo.pop();
    current.set(prev);
    return true;
  }

  /**
   * @param {Uint8ClampedArray} current
   * @returns {boolean}
   */
  redoStep(current) {
    if (!this.canRedo()) return false;
    this.undo.push(new Uint8ClampedArray(current));
    const next = this.redo.pop();
    current.set(next);
    return true;
  }

  clear() {
    this.undo.length = 0;
    this.redo.length = 0;
  }
}