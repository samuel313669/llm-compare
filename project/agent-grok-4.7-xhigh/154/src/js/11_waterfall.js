"use strict";

function kernValue(a, b) {
  return STATE.kerning[a + b] || 0;
}

function layoutLine(text, size) {
  const scale = size / UPM;
  const glyphs = [];
  let x = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const g = glyphByChar(ch);
    glyphs.push({ ch, g, x });
    const next = text[i + 1];
    x += g.advance * scale + (next ? kernValue(ch, next) * scale : 0);
  }
  return { glyphs, width: x, scale };
}

function drawGlyphAt(ctx, glyph, x, baseline, scale, fillRule) {
  const mapX = (gx) => x + gx * scale;
  const mapY = (gy) => baseline - gy * scale;
  traceGlyphPath(ctx, glyph, mapX, mapY);
  ctx.fill(fillRule || STATE.fillRule);
}

function renderWaterfall() {
  const canvas = document.getElementById("waterfall-canvas");
  const { ctx, w, h } = fitCanvas(canvas);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = cssVar("--bg-paper");
  ctx.fillRect(0, 0, w, h);
  const lines = (STATE.sampleText || "").split(/\r?\n/).filter((line) => line.length);
  const rawTotal = WATERFALL_SIZES.reduce((sum, size) => sum + size * 1.18, 12);
  const fit = rawTotal > h ? Math.max(0.28, (h - 8) / rawTotal) : 1;
  let y = 8;
  ctx.fillStyle = cssVar("--glyph-fill");
  WATERFALL_SIZES.forEach((size0, idx) => {
    const size = size0 * fit;
    const line = lines.length ? lines[Math.min(idx, lines.length - 1)] : "RAGE";
    const layout = layoutLine(line, size);
    const baseline = y + size * 0.82;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y - 2, w, size * 1.16);
    ctx.clip();
    for (const item of layout.glyphs) {
      drawGlyphAt(ctx, item.g, 12 + item.x, baseline, layout.scale);
    }
    ctx.restore();
    y += size * 1.18;
  });
}

function renderGlyphStrip() {
  const strip = document.getElementById("glyph-strip");
  const keys = STATE.glyphOrder.filter((k) => k !== " ");
  if (strip.childElementCount !== keys.length) {
    strip.innerHTML = "";
    for (const key of keys) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "glyph-tile";
      btn.dataset.key = key;
      const c = document.createElement("canvas");
      c.width = 88;
      c.height = 88;
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = key;
      btn.appendChild(c);
      btn.appendChild(tag);
      btn.addEventListener("click", () => selectGlyph(key));
      strip.appendChild(btn);
    }
  }
  [...strip.querySelectorAll(".glyph-tile")].forEach((btn) => {
    const key = btn.dataset.key;
    btn.classList.toggle("active", key === STATE.activeKey);
    const canvas = btn.querySelector("canvas");
    const ctx = canvas.getContext("2d");
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 44, 44);
    ctx.fillStyle = cssVar("--bg-panel");
    ctx.fillRect(0, 0, 44, 44);
    const g = interpolateGlyph(STATE.masters[key], STATE.axes);
    const box = glyphBBox(g);
    const gw = Math.max(1, box.maxX - box.minX);
    const gh = Math.max(1, box.maxY - box.minY);
    const scale = Math.min(32 / gw, 32 / gh);
    const ox = 22 - ((box.minX + box.maxX) / 2) * scale;
    const oy = 24 + ((box.minY + box.maxY) / 2) * scale;
    ctx.fillStyle = cssVar("--glyph-fill");
    traceGlyphPath(ctx, g, (x) => ox + x * scale, (y) => oy - y * scale);
    ctx.fill(STATE.fillRule);
  });
}

function renderDesignPad() {
  const canvas = document.getElementById("design-pad");
  const { ctx, w, h } = fitCanvas(canvas);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = cssVar("--bg-paper");
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = cssVar("--line");
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  ctx.strokeStyle = cssVar("--grid-maj");
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo((w * i) / 4, 0);
    ctx.lineTo((w * i) / 4, h);
    ctx.moveTo(0, (h * i) / 4);
    ctx.lineTo(w, (h * i) / 4);
    ctx.stroke();
  }
  const x = ((STATE.axes.weight - 100) / 800) * w;
  const y = (1 - (STATE.axes.width - 75) / 50) * h;
  ctx.strokeStyle = cssVar("--verm");
  ctx.beginPath();
  ctx.moveTo(x, 0); ctx.lineTo(x, h);
  ctx.moveTo(0, y); ctx.lineTo(w, y);
  ctx.stroke();
  ctx.fillStyle = cssVar("--verm");
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = cssVar("--ink-3");
  ctx.font = "10px Cascadia Mono, Consolas, monospace";
  ctx.fillText("Weight →", 6, h - 6);
  ctx.fillText("Width ↑", 6, 12);
}

function bindDesignPad() {
  const canvas = document.getElementById("design-pad");
  const apply = (ev) => {
    const r = canvas.getBoundingClientRect();
    const x = clamp((ev.clientX - r.left) / r.width, 0, 1);
    const y = clamp((ev.clientY - r.top) / r.height, 0, 1);
    STATE.axes.weight = Math.round(100 + x * 800);
    STATE.axes.width = Math.round((75 + (1 - y) * 50) * 10) / 10;
    syncAxesUI();
    updateAllViews();
  };
  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    apply(ev);
  });
  canvas.addEventListener("pointermove", (ev) => {
    if (ev.buttons) apply(ev);
  });
}
