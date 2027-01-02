"use strict";

function setStatus(msg) {
  const el = document.getElementById("status-line");
  if (el) el.textContent = msg;
}

function selectGlyph(key) {
  if (!STATE.masters[key]) return;
  STATE.activeKey = key;
  STATE.selected.clear();
  updateAllViews();
}

function syncAxesUI() {
  document.getElementById("axis-weight").value = String(STATE.axes.weight);
  document.getElementById("axis-width").value = String(STATE.axes.width);
  document.getElementById("axis-slant").value = String(STATE.axes.slant);
  document.getElementById("out-weight").textContent = String(Math.round(STATE.axes.weight));
  document.getElementById("out-width").textContent = String(STATE.axes.width);
  document.getElementById("out-slant").textContent = String(STATE.axes.slant);
}

function syncKernUI() {
  const pair = currentKernPair();
  const v = STATE.kerning[pair] || 0;
  document.getElementById("kern-slider").value = String(v);
  document.getElementById("kern-value").value = String(v);
}

function syncInspector() {
  const master = currentMaster();
  if (!master) return;
  const display = currentDisplayGlyph();
  const box = glyphBBox(display);
  document.getElementById("metric-lsb").value = String(Math.round(box.minX));
  document.getElementById("metric-rsb").value = String(Math.round(display.advance - box.maxX));
  document.getElementById("metric-adv").value = String(Math.round(master.advance));
  let type = "—";
  if (STATE.selected.size === 1) {
    const [ci, pi] = [...STATE.selected][0].split(":").map(Number);
    type = master.contours[ci]?.points[pi]?.type || "—";
  } else if (STATE.selected.size > 1) type = STATE.selected.size + " nodes";
  document.getElementById("metric-node").value = type;
}

function setViewMode(mode) {
  STATE.viewMode = mode;
  const map = {
    fill: "vm-fill",
    wireframe: "vm-wireframe",
    handles: "vm-handles",
    counter: "vm-counter",
    metrics: "vm-metrics",
  };
  Object.entries(map).forEach(([m, id]) => {
    document.getElementById(id).classList.toggle("active", m === mode);
  });
  updateAllViews();
}

function applyTheme(theme) {
  STATE.theme = theme;
  document.documentElement.setAttribute("data-theme", theme);
  document.getElementById("btn-theme").textContent = theme === "dark" ? "绘图纸模式" : "蓝图模式";
  updateAllViews();
}

function bindUI() {
  document.getElementById("btn-undo").onclick = () => undo();
  document.getElementById("btn-redo").onclick = () => redo();
  document.getElementById("btn-select").onclick = () => {
    STATE.selected.clear();
    STATE.drag = null;
    setStatus("选择 / 拖拽：单击节点，框选多点，曲线段单击加點");
    renderEditorCanvas();
    syncInspector();
  };
  document.getElementById("btn-delete").onclick = () => deleteSelection();
  document.getElementById("btn-reverse").onclick = () => reverseActiveContour();
  document.getElementById("btn-center").onclick = () => centerGlyph();
  document.getElementById("btn-snap").onclick = () => {
    STATE.snap = !STATE.snap;
    document.getElementById("btn-snap").setAttribute("aria-pressed", String(STATE.snap));
    document.getElementById("btn-snap").classList.toggle("active", STATE.snap);
  };
  document.getElementById("btn-curvature").onclick = () => {
    STATE.showComb = !STATE.showComb;
    document.getElementById("btn-curvature").setAttribute("aria-pressed", String(STATE.showComb));
    document.getElementById("btn-curvature").classList.toggle("active", STATE.showComb);
    renderEditorCanvas();
  };
  document.getElementById("btn-extrema").onclick = () => {
    STATE.showExtrema = !STATE.showExtrema;
    document.getElementById("btn-extrema").classList.toggle("active", STATE.showExtrema);
    renderEditorCanvas();
  };
  document.getElementById("btn-winding").onclick = () => {
    STATE.showWinding = !STATE.showWinding;
    document.getElementById("btn-winding").classList.toggle("active", STATE.showWinding);
    renderEditorCanvas();
  };
  document.getElementById("vm-fill").onclick = () => setViewMode("fill");
  document.getElementById("vm-wireframe").onclick = () => setViewMode("wireframe");
  document.getElementById("vm-handles").onclick = () => setViewMode("handles");
  document.getElementById("vm-counter").onclick = () => setViewMode("counter");
  document.getElementById("vm-metrics").onclick = () => setViewMode("metrics");
  document.getElementById("fill-rule").onchange = (e) => {
    STATE.fillRule = e.target.value;
    updateAllViews();
  };

  const axisBind = (id, key, parse) => {
    document.getElementById(id).addEventListener("input", (e) => {
      STATE.axes[key] = parse(e.target.value);
      syncAxesUI();
      updateAllViews();
    });
  };
  axisBind("axis-weight", "weight", (v) => Number(v));
  axisBind("axis-width", "width", (v) => Number(v));
  axisBind("axis-slant", "slant", (v) => Number(v));

  const presetMap = {
    "preset-thin": PRESETS.thin,
    "preset-light": PRESETS.light,
    "preset-regular": PRESETS.regular,
    "preset-medium": PRESETS.medium,
    "preset-bold": PRESETS.bold,
    "preset-black": PRESETS.black,
    "preset-condensed": PRESETS.condensed,
    "preset-wide-italic": PRESETS.wideItalic,
  };
  Object.entries(presetMap).forEach(([id, axes]) => {
    document.getElementById(id).onclick = () => {
      STATE.axes = { ...axes };
      syncAxesUI();
      updateAllViews();
    };
  });

  document.getElementById("btn-breathe").onclick = () => {
    STATE.breathing = !STATE.breathing;
    document.getElementById("btn-breathe").classList.toggle("active", STATE.breathing);
  };

  document.getElementById("sample-text").addEventListener("input", (e) => {
    STATE.sampleText = e.target.value;
    renderWaterfall();
  });
  document.getElementById("kern-text").addEventListener("input", (e) => {
    STATE.kernText = e.target.value;
    STATE.activeKernPair = currentKernPair();
    syncKernUI();
    updateAllViews();
  });
  document.getElementById("kern-slider").addEventListener("input", (e) => {
    const pair = currentKernPair();
    STATE.kerning[pair] = Number(e.target.value);
    syncKernUI();
    updateAllViews();
  });
  document.getElementById("kern-value").addEventListener("change", (e) => {
    const pair = currentKernPair();
    STATE.kerning[pair] = Number(e.target.value) || 0;
    syncKernUI();
    updateAllViews();
  });

  document.getElementById("metric-adv").addEventListener("change", (e) => {
    pushUndo();
    currentMaster().advance = Math.max(40, Number(e.target.value) || 40);
    updateAllViews();
  });
  document.getElementById("metric-lsb").addEventListener("change", (e) => {
    pushUndo();
    const master = currentMaster();
    const box = glyphBBox(master);
    translateGlyph(master, Number(e.target.value) - box.minX, 0);
    updateAllViews();
  });
  document.getElementById("metric-rsb").addEventListener("change", (e) => {
    pushUndo();
    const master = currentMaster();
    const box = glyphBBox(master);
    master.advance = box.maxX + (Number(e.target.value) || 0);
    updateAllViews();
  });

  document.getElementById("btn-new").onclick = () => {
    pushUndo();
    const key = "uni" + STATE.variantSeq++;
    STATE.masters[key] = makeBlankGlyph(key);
    STATE.defaults[key] = cloneGlyph(STATE.masters[key]);
    STATE.glyphOrder.splice(STATE.glyphOrder.length - 1, 0, key);
    selectGlyph(key);
  };
  document.getElementById("btn-dup").onclick = () => {
    pushUndo();
    const src = currentMaster();
    const key = src.key + "." + STATE.variantSeq++;
    STATE.masters[key] = cloneGlyph(src);
    STATE.masters[key].key = key;
    STATE.masters[key].name = key;
    STATE.defaults[key] = cloneGlyph(STATE.masters[key]);
    STATE.glyphOrder.splice(STATE.glyphOrder.length - 1, 0, key);
    selectGlyph(key);
  };
  document.getElementById("btn-reset").onclick = () => {
    if (!STATE.defaults[STATE.activeKey]) return;
    pushUndo();
    STATE.masters[STATE.activeKey] = cloneGlyph(STATE.defaults[STATE.activeKey]);
    updateAllViews();
  };
  document.getElementById("btn-overlay").onclick = () => {
    STATE.overlay = !STATE.overlay;
    document.getElementById("btn-overlay").classList.toggle("active", STATE.overlay);
    renderEditorCanvas();
  };

  document.getElementById("btn-export-svg").onclick = () => {
    downloadText(`glyph-${STATE.activeKey}.svg`, buildSingleGlyphSVG(STATE.activeKey, true), "image/svg+xml");
  };
  document.getElementById("btn-export-sheet").onclick = () => {
    downloadText("glyphforge-specimen.svg", buildSpecimenSheetSVG(), "image/svg+xml");
  };
  document.getElementById("btn-copy-d").onclick = () => copyPathD();
  document.getElementById("btn-export-json").onclick = () => {
    downloadText("glyphforge-project.json", exportProjectPayload(), "application/json");
  };
  document.getElementById("btn-import-json").onclick = () => document.getElementById("file-json").click();
  document.getElementById("file-json").onchange = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const text = await file.text();
    try {
      importProjectPayload(text);
      setStatus("工程 JSON 已导入");
    } catch (_) {
      setStatus("工程 JSON 无法解析");
    }
    e.target.value = "";
  };
  document.getElementById("btn-theme").onclick = () => {
    applyTheme(STATE.theme === "dark" ? "light" : "dark");
  };

  window.addEventListener("keydown", (ev) => {
    const tag = (ev.target && ev.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
      ev.preventDefault();
      if (ev.shiftKey) redo();
      else undo();
    } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "y") {
      ev.preventDefault();
      redo();
    } else if (ev.key === "Delete" || ev.key === "Backspace") {
      ev.preventDefault();
      deleteSelection();
    } else if (ev.key.startsWith("Arrow")) {
      ev.preventDefault();
      const step = ev.shiftKey ? 10 : 1;
      const dx = ev.key === "ArrowLeft" ? -step : ev.key === "ArrowRight" ? step : 0;
      const dy = ev.key === "ArrowUp" ? step : ev.key === "ArrowDown" ? -step : 0;
      nudgeSelection(dx, dy);
    }
  });
}

let breathRAF = 0;
function breathLoop(ts) {
  if (STATE.breathing) {
    STATE.breathT = ts / 1000;
    const w = 0.5 + 0.5 * Math.sin(STATE.breathT * 1.3);
    const d = 0.5 + 0.5 * Math.sin(STATE.breathT * 0.9 + 1.2);
    STATE.axes.weight = Math.round(180 + w * 640);
    STATE.axes.width = Math.round((82 + d * 36) * 10) / 10;
    syncAxesUI();
    updateAllViews();
  }
  breathRAF = requestAnimationFrame(breathLoop);
}

function updateAllViews() {
  renderGlyphStrip();
  renderEditorCanvas();
  renderWaterfall();
  renderKerning();
  renderDesignPad();
  syncInspector();
  syncKernUI();
}
