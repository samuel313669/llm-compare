"use strict";

function pushUndo() {
  STATE.undoStack.push(snapshot());
  if (STATE.undoStack.length > 80) STATE.undoStack.shift();
  STATE.redoStack.length = 0;
}

function undo() {
  if (!STATE.undoStack.length) return false;
  STATE.redoStack.push(snapshot());
  restoreSnapshot(STATE.undoStack.pop());
  STATE.selected.clear();
  updateAllViews();
  return true;
}

function redo() {
  if (!STATE.redoStack.length) return false;
  STATE.undoStack.push(snapshot());
  restoreSnapshot(STATE.redoStack.pop());
  STATE.selected.clear();
  updateAllViews();
  return true;
}
