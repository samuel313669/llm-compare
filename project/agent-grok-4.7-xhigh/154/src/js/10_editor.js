"use strict";

function handlesInteractive() {
  return STATE.viewMode === "handles" || STATE.viewMode === "counter" || STATE.viewMode === "metrics";
}

function hitTest(sx, sy) {
  const glyph = currentDisplayGlyph();
  const hs = HANDLE_HIT;
  const as = ANCHOR_HIT;
  if (handlesInteractive()) {
    for (let ci = glyph.contours.length - 1; ci >= 0; ci--) {
      const pts = glyph.contours[ci].points;
      for (let pi = pts.length - 1; pi >= 0; pi--) {
        const p = pts[pi];
        if (dist(sx, sy, mapX(p.x), mapY(p.y)) <= as) return { kind: "anchor", ci, pi };
      }
    }
    for (let ci = glyph.contours.length - 1; ci >= 0; ci--) {
      const pts = glyph.contours[ci].points;
      for (let pi = pts.length - 1; pi >= 0; pi--) {
        const p = pts[pi];
        const ox = mapX(p.ox);
        const oy = mapY(p.oy);
        const ix = mapX(p.ix);
        const iy = mapY(p.iy);
        const ax = mapX(p.x);
        const ay = mapY(p.y);
        if (dist(ox, oy, ax, ay) > 3 && dist(sx, sy, ox, oy) <= hs) return { kind: "handle", ci, pi, which: "out" };
        if (dist(ix, iy, ax, ay) > 3 && dist(sx, sy, ix, iy) <= hs) return { kind: "handle", ci, pi, which: "in" };
      }
    }
  }
  const box = glyphBBox(glyph);
  if (Math.abs(sx - mapX(0)) <= 6) return { kind: "lsb" };
  if (Math.abs(sx - mapX(glyph.advance)) <= 6) return { kind: "advance" };
  if (Math.abs(sx - mapX(box.minX)) <= 5) return { kind: "lsb-guide" };

  if (handlesInteractive()) {
    for (let ci = 0; ci < glyph.contours.length; ci++) {
      const hit = closestOnContour(glyph.contours[ci], unmapX(sx), unmapY(sy));
      if (hit.d * VIEW.scale <= 7) return { kind: "curve", ci, seg: hit.i, t: hit.t };
    }
  }
  return { kind: "empty" };
}

function canvasPos(ev, canvas) {
  const r = canvas.getBoundingClientRect();
  return { x: ev.clientX - r.left, y: ev.clientY - r.top };
}

function applyMasterDeltaToSelection(dx, dy) {
  const master = currentMaster();
  if (!master) return;
  for (const key of STATE.selected) {
    const [ci, pi] = key.split(":").map(Number);
    const p = master.contours[ci]?.points[pi];
    if (p) moveAnchor(p, p.x + dx, p.y + dy);
  }
}

function bindEditor() {
  const canvas = document.getElementById("editor-canvas");

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    const { x, y } = canvasPos(ev, canvas);
    const hit = hitTest(x, y);
    STATE.pointerFont = { x: unmapX(x), y: unmapY(y) };

    if (hit.kind === "anchor") {
      const key = hit.ci + ":" + hit.pi;
      if (ev.shiftKey) {
        if (STATE.selected.has(key)) STATE.selected.delete(key);
        else STATE.selected.add(key);
      } else if (!STATE.selected.has(key)) {
        STATE.selected.clear();
        STATE.selected.add(key);
      }
      pushUndo();
      STATE.drag = { kind: "anchor", lastX: x, lastY: y };
    } else if (hit.kind === "handle") {
      STATE.selected.clear();
      STATE.selected.add(hit.ci + ":" + hit.pi);
      pushUndo();
      STATE.drag = { kind: "handle", ci: hit.ci, pi: hit.pi, which: hit.which };
    } else if (hit.kind === "lsb" || hit.kind === "lsb-guide") {
      pushUndo();
      STATE.drag = { kind: "lsb", lastX: x };
    } else if (hit.kind === "advance") {
      pushUndo();
      STATE.drag = { kind: "advance", lastX: x };
    } else if (hit.kind === "curve") {
      pushUndo();
      const master = currentMaster();
      const idx = insertPointOnSegment(master.contours[hit.ci], hit.seg, hit.t);
      STATE.selected.clear();
      STATE.selected.add(hit.ci + ":" + idx);
      STATE.drag = { kind: "anchor", lastX: x, lastY: y };
      updateAllViews();
    } else {
      if (!ev.shiftKey) STATE.selected.clear();
      STATE.drag = { kind: "box", x0: x, y0: y, x1: x, y1: y };
    }
    renderEditorCanvas();
    syncInspector();
  });

  canvas.addEventListener("pointermove", (ev) => {
    const { x, y } = canvasPos(ev, canvas);
    STATE.pointerFont = { x: unmapX(x), y: unmapY(y) };
    const readout = document.getElementById("stage-readout");
    if (readout) readout.textContent = `x ${STATE.pointerFont.x.toFixed(1)} · y ${STATE.pointerFont.y.toFixed(1)}`;
    if (!STATE.drag) return;
    const master = currentMaster();
    if (!master) return;

    if (STATE.drag.kind === "anchor") {
      const dxs = x - STATE.drag.lastX;
      const dys = y - STATE.drag.lastY;
      const d = displayDeltaToMaster(dxs / VIEW.scale, -dys / VIEW.scale, STATE.axes);
      let mx = d.dx;
      let my = d.dy;
      if (STATE.snap) {
        const first = STATE.selected.values().next().value;
        if (first) {
          const [ci, pi] = first.split(":").map(Number);
          const p = master.contours[ci].points[pi];
          mx = snapValue(p.x + mx, GRID, true) - p.x;
          my = snapValue(p.y + my, GRID, true) - p.y;
        }
      }
      applyMasterDeltaToSelection(mx, my);
      STATE.drag.lastX = x;
      STATE.drag.lastY = y;
      updateAllViews();
    } else if (STATE.drag.kind === "handle") {
      const fx = snapValue(unmapX(x), GRID, STATE.snap);
      const fy = snapValue(unmapY(y), GRID, STATE.snap);
      // Convert display coords approximately back: invert slant/width around current display.
      const display = currentDisplayGlyph();
      const dp = display.contours[STATE.drag.ci].points[STATE.drag.pi];
      const ddx = fx - (STATE.drag.which === "out" ? dp.ox : dp.ix);
      const ddy = fy - (STATE.drag.which === "out" ? dp.oy : dp.iy);
      const md = displayDeltaToMaster(ddx, ddy, STATE.axes);
      const mp = master.contours[STATE.drag.ci].points[STATE.drag.pi];
      if (STATE.drag.which === "out") moveHandleSmooth(mp, "out", mp.ox + md.dx, mp.oy + md.dy);
      else moveHandleSmooth(mp, "in", mp.ix + md.dx, mp.iy + md.dy);
      updateAllViews();
    } else if (STATE.drag.kind === "lsb") {
      const dx = (x - STATE.drag.lastX) / VIEW.scale;
      translateGlyph(master, dx, 0);
      STATE.drag.lastX = x;
      updateAllViews();
    } else if (STATE.drag.kind === "advance") {
      master.advance = Math.max(40, master.advance + (x - STATE.drag.lastX) / VIEW.scale);
      STATE.drag.lastX = x;
      updateAllViews();
    } else if (STATE.drag.kind === "box") {
      STATE.drag.x1 = x;
      STATE.drag.y1 = y;
      renderEditorCanvas();
    }
  });

  canvas.addEventListener("pointerup", () => {
    if (STATE.drag && STATE.drag.kind === "box") {
      const x0 = Math.min(STATE.drag.x0, STATE.drag.x1);
      const x1 = Math.max(STATE.drag.x0, STATE.drag.x1);
      const y0 = Math.min(STATE.drag.y0, STATE.drag.y1);
      const y1 = Math.max(STATE.drag.y0, STATE.drag.y1);
      const glyph = currentDisplayGlyph();
      glyph.contours.forEach((c, ci) => {
        c.points.forEach((p, pi) => {
          const sx = mapX(p.x);
          const sy = mapY(p.y);
          if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) STATE.selected.add(ci + ":" + pi);
        });
      });
    }
    STATE.drag = null;
    renderEditorCanvas();
    syncInspector();
  });

  canvas.addEventListener("dblclick", (ev) => {
    const { x, y } = canvasPos(ev, canvas);
    const hit = hitTest(x, y);
    if (hit.kind === "anchor") {
      pushUndo();
      const p = currentMaster().contours[hit.ci].points[hit.pi];
      togglePointType(p);
      updateAllViews();
    }
  });
}

function nudgeSelection(dx, dy) {
  if (!STATE.selected.size) return false;
  pushUndo();
  applyMasterDeltaToSelection(dx, dy);
  updateAllViews();
  return true;
}

function deleteSelection() {
  const master = currentMaster();
  if (!master || !STATE.selected.size) return;
  pushUndo();
  const byContour = {};
  for (const key of STATE.selected) {
    const [ci, pi] = key.split(":").map(Number);
    (byContour[ci] ||= []).push(pi);
  }
  Object.keys(byContour)
    .map(Number)
    .sort((a, b) => b - a)
    .forEach((ci) => {
      const pts = master.contours[ci].points;
      byContour[ci].sort((a, b) => b - a).forEach((pi) => {
        if (pts.length > 3) pts.splice(pi, 1);
      });
    });
  STATE.selected.clear();
  updateAllViews();
}

function reverseActiveContour() {
  const master = currentMaster();
  if (!master || !master.contours.length) return;
  pushUndo();
  let ci = 0;
  if (STATE.selected.size) ci = Number([...STATE.selected][0].split(":")[0]);
  reverseContour(master.contours[ci]);
  updateAllViews();
}

function centerGlyph() {
  const master = currentMaster();
  if (!master) return;
  pushUndo();
  const box = glyphBBox(master);
  const width = box.maxX - box.minX;
  const targetLsb = (master.advance - width) / 2;
  translateGlyph(master, targetLsb - box.minX, 0);
  updateAllViews();
}
