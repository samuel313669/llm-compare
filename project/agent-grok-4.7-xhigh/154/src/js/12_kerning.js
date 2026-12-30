"use strict";

function currentKernPair() {
  const t = (STATE.kernText || "").replace(/\s+/g, "");
  if (t.length >= 2) return t[0] + t[1];
  return STATE.activeKernPair;
}

function renderKerning() {
  const canvas = document.getElementById("kern-canvas");
  const { ctx, w, h } = fitCanvas(canvas);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = cssVar("--bg-paper");
  ctx.fillRect(0, 0, w, h);
  const text = STATE.kernText || "AV";
  const size = Math.min(84, Math.max(28, h * 0.52));
  const layout = layoutLine(text, size);
  const baseline = Math.min(h - 18, Math.max(size * 0.92, h * 0.7));
  const ox = Math.max(16, (w - layout.width) / 2);
  ctx.fillStyle = cssVar("--glyph-fill");
  layout.glyphs.forEach((item, i) => {
    drawGlyphAt(ctx, item.g, ox + item.x, baseline, layout.scale);
    if (i === 1) {
      ctx.strokeStyle = cssVar("--verm");
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(ox + item.x, 8);
      ctx.lineTo(ox + item.x, h - 8);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  });
  ctx.fillStyle = cssVar("--ink-3");
  ctx.font = "11px Cascadia Mono, Consolas, monospace";
  const pair = currentKernPair();
  ctx.fillText(`${pair}  kern ${STATE.kerning[pair] || 0}`, 10, 16);
}

function bindKerning() {
  const pairs = document.getElementById("kern-pairs");
  pairs.innerHTML = "";
  for (const pair of KERN_PAIRS) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = pair;
    b.addEventListener("click", () => {
      STATE.activeKernPair = pair;
      STATE.kernText = pair;
      document.getElementById("kern-text").value = pair;
      syncKernUI();
      updateAllViews();
    });
    pairs.appendChild(b);
  }

  const canvas = document.getElementById("kern-canvas");
  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    STATE.drag = { kind: "kern", lastX: ev.clientX };
  });
  canvas.addEventListener("pointermove", (ev) => {
    if (!STATE.drag || STATE.drag.kind !== "kern") return;
    const pair = currentKernPair();
    const dx = ev.clientX - STATE.drag.lastX;
    STATE.kerning[pair] = Math.round((STATE.kerning[pair] || 0) + dx);
    STATE.drag.lastX = ev.clientX;
    syncKernUI();
    updateAllViews();
  });
  canvas.addEventListener("pointerup", () => {
    if (STATE.drag && STATE.drag.kind === "kern") STATE.drag = null;
  });
}

function setKern(pair, value) {
  STATE.kerning[pair] = Number(value) || 0;
  STATE.activeKernPair = pair;
  STATE.kernText = pair;
  const inp = document.getElementById("kern-text");
  if (inp) inp.value = pair;
  syncKernUI();
  updateAllViews();
}
