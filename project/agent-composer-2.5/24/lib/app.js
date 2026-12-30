import {
  createGrid,
  setCell,
  getCell,
  step,
  clearGrid,
  countLiving,
  stampPattern,
  randomSeed,
} from "./life-core.js";
import { drawGrid } from "./life-render.js";
import { PATTERNS, PATTERN_ORDER } from "./patterns.js";

const DEFAULT_W = 160;
const DEFAULT_H = 100;
const MIN_CELL = 4;
const MAX_CELL = 32;

export function initApp(root = document) {
  const canvas = root.getElementById("world");
  const ctx = canvas.getContext("2d", { alpha: false });
  const state = {
    grid: createGrid(DEFAULT_W, DEFAULT_H, true),
    running: false,
    cellSize: 10,
    offsetX: 0,
    offsetY: 0,
    panning: false,
    drawing: false,
    drawValue: 1,
    lastCell: null,
    ageHeat: true,
    wrap: true,
    gensPerSec: 15,
    raf: null,
    lastTick: 0,
    accum: 0,
    stampId: "glider",
  };

  const els = {
    btnPlay: root.getElementById("btnPlay"),
    btnStep: root.getElementById("btnStep"),
    btnRandom: root.getElementById("btnRandom"),
    btnClear: root.getElementById("btnClear"),
    speed: root.getElementById("speed"),
    speedLabel: root.getElementById("speedLabel"),
    gen: root.getElementById("genStat"),
    pop: root.getElementById("popStat"),
    wrap: root.getElementById("wrapToggle"),
    ageHeat: root.getElementById("ageHeatToggle"),
    stampSelect: root.getElementById("stampSelect"),
  };

  for (const id of PATTERN_ORDER) {
    const opt = root.createElement("option");
    opt.value = id;
    opt.textContent = PATTERNS[id].name;
    els.stampSelect.appendChild(opt);
  }

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = Math.floor(rect.width * devicePixelRatio);
    canvas.height = Math.floor(rect.height * devicePixelRatio);
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    render();
  }

  function render() {
    const w = canvas.width / devicePixelRatio;
    const h = canvas.height / devicePixelRatio;
    ctx.fillStyle = "#0a0e14";
    ctx.fillRect(0, 0, w, h);
    drawGrid(ctx, state.grid, {
      cellSize: state.cellSize,
      offsetX: state.offsetX,
      offsetY: state.offsetY,
      ageHeatEnabled: state.ageHeat,
      showGrid: state.cellSize >= 8,
    });
    els.gen.textContent = String(state.grid.generation);
    els.pop.textContent = String(countLiving(state.grid));
  }

  function screenToCell(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const x = Math.floor((clientX - r.left - state.offsetX) / state.cellSize);
    const y = Math.floor((clientY - r.top - state.offsetY) / state.cellSize);
    return { x, y };
  }

  function paintAt(x, y, value) {
    if (x < 0 || y < 0 || x >= state.grid.width || y >= state.grid.height)
      return;
    const key = `${x},${y}`;
    if (state.lastCell === key) return;
    state.lastCell = key;
    setCell(state.grid, x, y, value);
    render();
  }

  function stampAt(clientX, clientY) {
    const { x, y } = screenToCell(clientX, clientY);
    const pat = PATTERNS[state.stampId];
    if (!pat) return;
    stampPattern(state.grid, pat, x, y);
    render();
  }

  function loop(ts) {
    state.raf = requestAnimationFrame(loop);
    if (!state.running) return;
    if (!state.lastTick) state.lastTick = ts;
    const dt = (ts - state.lastTick) / 1000;
    state.lastTick = ts;
    state.accum += dt;
    const interval = 1 / state.gensPerSec;
    let stepped = 0;
    while (state.accum >= interval && stepped < 4) {
      step(state.grid);
      state.accum -= interval;
      stepped++;
    }
    render();
  }

  els.btnPlay.addEventListener("click", () => {
    state.running = !state.running;
    els.btnPlay.textContent = state.running ? "暂停" : "播放";
    state.lastTick = 0;
    state.accum = 0;
  });

  els.btnStep.addEventListener("click", () => {
    step(state.grid);
    render();
  });

  els.btnRandom.addEventListener("click", () => {
    randomSeed(state.grid, 0.28);
    render();
  });

  els.btnClear.addEventListener("click", () => {
    clearGrid(state.grid);
    render();
  });

  els.speed.addEventListener("input", () => {
    state.gensPerSec = Number(els.speed.value);
    els.speedLabel.textContent = `${state.gensPerSec} 代/秒`;
  });

  els.wrap.addEventListener("change", () => {
    state.wrap = els.wrap.checked;
    state.grid.wrap = state.wrap;
  });

  els.ageHeat.addEventListener("change", () => {
    state.ageHeat = els.ageHeat.checked;
    render();
  });

  els.stampSelect.addEventListener("change", () => {
    state.stampId = els.stampSelect.value;
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  canvas.addEventListener("mousedown", (e) => {
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      state.panning = true;
      state.panStart = { x: e.clientX, y: e.clientY, ox: state.offsetX, oy: state.offsetY };
      return;
    }
    if (e.button === 2) {
      state.drawing = true;
      state.drawValue = 0;
      state.lastCell = null;
      const { x, y } = screenToCell(e.clientX, e.clientY);
      paintAt(x, y, 0);
      return;
    }
    if (e.button === 0 && e.shiftKey) {
      stampAt(e.clientX, e.clientY);
      return;
    }
    if (e.button === 0) {
      state.drawing = true;
      state.drawValue = 1;
      state.lastCell = null;
      const { x, y } = screenToCell(e.clientX, e.clientY);
      paintAt(x, y, 1);
    }
  });

  root.addEventListener("mousemove", (e) => {
    if (state.panning && state.panStart) {
      state.offsetX = state.panStart.ox + (e.clientX - state.panStart.x);
      state.offsetY = state.panStart.oy + (e.clientY - state.panStart.y);
      render();
      return;
    }
    if (state.drawing) {
      const { x, y } = screenToCell(e.clientX, e.clientY);
      paintAt(x, y, state.drawValue);
    }
  });

  root.addEventListener("mouseup", () => {
    state.drawing = false;
    state.panning = false;
    state.lastCell = null;
  });

  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 0.9 : 1.1;
      const r = canvas.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      const beforeX = (mx - state.offsetX) / state.cellSize;
      const beforeY = (my - state.offsetY) / state.cellSize;
      state.cellSize = Math.min(
        MAX_CELL,
        Math.max(MIN_CELL, state.cellSize * factor)
      );
      state.offsetX = mx - beforeX * state.cellSize;
      state.offsetY = my - beforeY * state.cellSize;
      render();
    },
    { passive: false }
  );

  root.addEventListener("keydown", (e) => {
    if (e.code === "Space" && !e.repeat) {
      e.preventDefault();
      state.panning = true;
      canvas.style.cursor = "grabbing";
    }
  });
  root.addEventListener("keyup", (e) => {
    if (e.code === "Space") {
      state.panning = false;
      canvas.style.cursor = "crosshair";
    }
  });

  root.getElementById("btnStamp")?.addEventListener("click", () => {
    const r = canvas.getBoundingClientRect();
    stampAt(r.left + r.width / 2, r.top + r.height / 2);
  });

  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  state.raf = requestAnimationFrame(loop);
  render();

  return { state, render };
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => initApp());
}