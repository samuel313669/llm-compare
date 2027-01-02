// 撤销 / 重做：基于工程 JSON 快照，一次完整操作（拖动、输入、接线）为一步

import { serializeProject, attachProject } from './project.js';

export class History {
  constructor(project, limit = 80) {
    this.project = project;
    this.limit = limit;
    this.undoStack = [];
    this.redoStack = [];
    this.tx = null;
  }
  snapshot() { return serializeProject(this.project); }
  restore(json) {
    const data = JSON.parse(json);
    for (const k of Object.keys(this.project)) delete this.project[k];
    Object.assign(this.project, data);
    attachProject(this.project);
  }
  begin(label = '编辑') {
    if (this.tx) return; // 嵌套事务并入外层
    this.tx = { label, before: this.snapshot() };
  }
  commit() {
    if (!this.tx) return false;
    const after = this.snapshot();
    const tx = this.tx;
    this.tx = null;
    if (after === tx.before) return false;
    this.undoStack.push({ label: tx.label, before: tx.before, after });
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack.length = 0;
    return true;
  }
  cancel() {
    if (!this.tx) return;
    const tx = this.tx; this.tx = null;
    this.restore(tx.before);
  }
  // 执行一次完整操作并记为一步
  record(label, fn) {
    if (this.tx) return fn(); // 已在外层事务中
    this.begin(label);
    try {
      const r = fn();
      this.commit();
      return r;
    } catch (e) {
      this.cancel();
      throw e;
    }
  }
  canUndo() { return this.undoStack.length > 0; }
  canRedo() { return this.redoStack.length > 0; }
  undo() {
    if (!this.undoStack.length) return null;
    const entry = this.undoStack.pop();
    this.restore(entry.before);
    this.redoStack.push(entry);
    return entry.label;
  }
  redo() {
    if (!this.redoStack.length) return null;
    const entry = this.redoStack.pop();
    this.restore(entry.after);
    this.undoStack.push(entry);
    return entry.label;
  }
  clear() { this.undoStack.length = 0; this.redoStack.length = 0; this.tx = null; }
}