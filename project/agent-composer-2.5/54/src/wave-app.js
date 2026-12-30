import { WaveEngine } from "./wave-engine.js";
import {
  renderField,
  SCHEME_DEEP,
  SCHEME_PHASE,
  SCHEME_NEON,
  accumulateColumnIntensity,
  drawIntensityStrip,
} from "./wave-renderer.js";
import {
  setupDoubleSlit,
  setupTwoPointSources,
  setupSingleSlit,
  setupDoppler,
  setupEllipseFocus,
} from "./presets.js";

const GW = 240;
const GH = 180;
const STRIP_W = 56;

export function createWaveTankApp(root) {
  const engine = new WaveEngine(GW, GH, { c: 0.42, gamma: 0.016 });
  const state = {
    paused: false,
    singleStep: false,
    tool: "poke",
    scheme: SCHEME_DEEP,
    preset: "double-slit",
    showStrip: true,
    draggingSource: -1,
    lastGx: -1,
    lastGy: -1,
    slitWidth: 6,
    sourceFreq: 0.3,
    sourceAmp: 0.7,
    sourcePhase: 0,
    dopplerSpeed: 0.35,
  };

  root.innerHTML = `
<style>
  :root { --bg:#0b1220; --panel:#141e33; --accent:#3eb8ff; --text:#e8f1ff; }
  * { box-sizing:border-box; }
  html, body { margin:0; min-height:100%; font-family:"Segoe UI",system-ui,sans-serif; background:var(--bg); color:var(--text); }
  #app { min-height:100vh; }
  .wrap { display:flex; flex-direction:column; min-height:100vh; }
  header { padding:10px 16px; background:linear-gradient(90deg,#0f1a2e,#132844); border-bottom:1px solid #243552; }
  h1 { margin:0; font-size:1.15rem; font-weight:600; letter-spacing:.02em; }
  .sub { font-size:.78rem; opacity:.75; margin-top:4px; }
  .bar { display:flex; flex-wrap:wrap; gap:10px; align-items:center; padding:10px 16px; background:var(--panel); border-bottom:1px solid #243552; }
  .bar label { font-size:.75rem; display:flex; align-items:center; gap:6px; }
  .bar input[type=range] { width:90px; }
  button, select { background:#1c2d4a; color:var(--text); border:1px solid #345; border-radius:6px; padding:6px 10px; cursor:pointer; font-size:.78rem; }
  button.active, button:hover { border-color:var(--accent); color:#fff; }
  main { flex:1; display:flex; justify-content:center; align-items:center; padding:12px; }
  canvas { image-rendering:pixelated; border-radius:8px; box-shadow:0 8px 32px #0008; max-width:100%; background:#000; }
</style>
<div class="wrap">
  <header>
    <h1>WaveTank Lab · 水波干涉 / 双缝衍射 / 多普勒</h1>
    <div class="sub">二维波动方程有限差分 · 纯 Canvas 实时渲染</div>
  </header>
  <div class="bar presets">
    <span style="font-size:.75rem;opacity:.8">实验预设</span>
    <button data-preset="double-slit" class="active">双缝干涉+探测屏</button>
    <button data-preset="two-point">双点相干</button>
    <button data-preset="single-slit">单缝衍射</button>
    <button data-preset="doppler">多普勒 / 马赫锥</button>
    <button data-preset="ellipse">椭圆聚焦</button>
  </div>
  <div class="bar controls">
    <button id="btn-pause">暂停</button>
    <button id="btn-step">单步</button>
    <button id="btn-clear">清空水面</button>
    <label>阻尼 γ <input id="rng-gamma" type="range" min="0" max="0.08" step="0.002" value="0.016"></label>
    <label>波速 c <input id="rng-c" type="range" min="0.15" max="0.85" step="0.01" value="0.42"></label>
    <label>频率 <input id="rng-freq" type="range" min="0.08" max="0.65" step="0.01" value="0.3"></label>
    <label>相位差 <input id="rng-phase" type="range" min="0" max="6.28" step="0.1" value="0"></label>
    <label>振幅 <input id="rng-amp" type="range" min="0.2" max="1.2" step="0.05" value="0.7"></label>
    <label>缝宽 <input id="rng-slit" type="range" min="2" max="16" step="1" value="6"></label>
    <label>多普勒 vx <input id="rng-doppler" type="range" min="-1.2" max="1.2" step="0.05" value="0.35"></label>
    <select id="sel-scheme">
      <option value="deep">深海碧蓝</option>
      <option value="phase">红蓝相位</option>
      <option value="neon">霓虹热力</option>
    </select>
    <button data-tool="poke" class="active">拨水</button>
    <button data-tool="source">放波源</button>
    <button data-tool="wall">画墙</button>
    <button data-tool="eraser">橡皮</button>
  </div>
  <main><canvas id="cv"></canvas></main>
</div>`;

  const canvas = root.querySelector("#cv");
  const ctx = canvas.getContext("2d", { alpha: false });
  const pixelScale = 3;
  const stripScale = 3;
  canvas.width = GW * pixelScale + (state.showStrip ? STRIP_W * stripScale : 0);
  canvas.height = GH * pixelScale;

  const fieldImg = ctx.createImageData(GW, GH);
  const fieldPx = new Uint32Array(fieldImg.data.buffer);
  const stripImg = ctx.createImageData(STRIP_W, GH);
  const stripPx = new Uint32Array(stripImg.data.buffer);
  const intensity = new Float32Array(GH);
  const screenCol = GW - 8;

  function applyPreset(name) {
    state.preset = name;
    state.showStrip = name === "double-slit";
    canvas.width = GW * pixelScale + (state.showStrip ? STRIP_W * stripScale : 0);
    root.querySelectorAll("[data-preset]").forEach((b) => {
      b.classList.toggle("active", b.dataset.preset === name);
    });
    if (name === "double-slit") setupDoubleSlit(engine, 14, 3);
    else if (name === "two-point") setupTwoPointSources(engine);
    else if (name === "single-slit") setupSingleSlit(engine, state.slitWidth);
    else if (name === "doppler") {
      setupDoppler(engine);
      engine.setDriverVelocity(0, state.dopplerSpeed, 0);
    } else if (name === "ellipse") setupEllipseFocus(engine);
    intensity.fill(0);
  }

  applyPreset("double-slit");

  function clientToGrid(ex, ey) {
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    const px = (ex - rect.left) * sx;
    const py = (ey - rect.top) * sy;
    const gx = Math.floor(px / pixelScale);
    const gy = Math.floor(py / pixelScale);
    if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) return null;
    return { gx, gy, px, py };
  }

  function paintCell(gx, gy) {
    if (state.tool === "wall") {
      engine.setWall(gx, gy, 1);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) engine.setWall(gx + dx, gy + dy, 1);
    } else if (state.tool === "eraser") {
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) engine.setWall(gx + dx, gy + dy, 0);
    } else if (state.tool === "source") {
      engine.addDriver({
        x: gx,
        y: gy,
        freq: state.sourceFreq,
        amp: state.sourceAmp,
        phase: state.sourcePhase,
      });
    } else if (state.tool === "poke") {
      engine.addImpulse(gx, gy, 5, 1.4);
    }
  }

  let painting = false;
  canvas.addEventListener("pointerdown", (e) => {
    painting = true;
    canvas.setPointerCapture(e.pointerId);
    const g = clientToGrid(e.clientX, e.clientY);
    if (!g) return;
    if (state.preset === "doppler" && state.tool === "poke") {
      state.draggingSource = 0;
      engine.drivers[0].x = g.gx;
      engine.drivers[0].y = g.gy;
    }
    paintCell(g.gx, g.gy);
    state.lastGx = g.gx;
    state.lastGy = g.gy;
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!painting) return;
    const g = clientToGrid(e.clientX, e.clientY);
    if (!g) return;
    if (state.draggingSource >= 0 && engine.drivers[state.draggingSource]) {
      engine.drivers[state.draggingSource].x = g.gx;
      engine.drivers[state.draggingSource].y = g.gy;
    }
    if (state.tool === "poke" && state.lastGx >= 0) {
      const dx = g.gx - state.lastGx;
      const dy = g.gy - state.lastGy;
      if (dx * dx + dy * dy >= 1) {
        engine.addImpulse(g.gx, g.gy, 4, 0.9);
        state.lastGx = g.gx;
        state.lastGy = g.gy;
      }
    } else paintCell(g.gx, g.gy);
  });
  canvas.addEventListener("pointerup", () => {
    painting = false;
    state.draggingSource = -1;
    state.lastGx = -1;
  });

  root.querySelector("#btn-pause").onclick = () => {
    state.paused = !state.paused;
    root.querySelector("#btn-pause").textContent = state.paused ? "继续" : "暂停";
  };
  root.querySelector("#btn-step").onclick = () => {
    state.singleStep = true;
  };
  root.querySelector("#btn-clear").onclick = () => {
    engine.clearField();
    intensity.fill(0);
  };

  root.querySelector("#rng-gamma").oninput = (e) => {
    engine.gamma = +e.target.value;
  };
  root.querySelector("#rng-c").oninput = (e) => {
    engine.c = +e.target.value;
  };
  root.querySelector("#rng-freq").oninput = (e) => {
    state.sourceFreq = +e.target.value;
    for (const d of engine.drivers) d.freq = state.sourceFreq;
  };
  root.querySelector("#rng-phase").oninput = (e) => {
    state.sourcePhase = +e.target.value;
    engine.drivers.forEach((d, i) => {
      d.phase = i === 1 ? state.sourcePhase : 0;
    });
  };
  root.querySelector("#rng-amp").oninput = (e) => {
    state.sourceAmp = +e.target.value;
    for (const d of engine.drivers) d.amp = state.sourceAmp;
  };
  root.querySelector("#rng-slit").oninput = (e) => {
    state.slitWidth = +e.target.value;
    if (state.preset === "single-slit") setupSingleSlit(engine, state.slitWidth);
  };
  root.querySelector("#rng-doppler").oninput = (e) => {
    state.dopplerSpeed = +e.target.value;
    if (state.preset === "doppler" && engine.drivers[0]) {
      engine.setDriverVelocity(0, state.dopplerSpeed, 0);
    }
  };
  root.querySelector("#sel-scheme").onchange = (e) => {
    state.scheme = e.target.value;
  };

  root.querySelectorAll("[data-tool]").forEach((btn) => {
    btn.onclick = () => {
      state.tool = btn.dataset.tool;
      root.querySelectorAll("[data-tool]").forEach((b) => b.classList.toggle("active", b === btn));
    };
  });
  root.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.onclick = () => applyPreset(btn.dataset.preset);
  });

  let last = performance.now();
  let frames = 0;
  let fps = 60;

  function tick(now) {
    if (!state.paused || state.singleStep) {
      engine.step(1);
      state.singleStep = false;
      if (state.showStrip) {
        accumulateColumnIntensity(engine, intensity, screenCol, 0.08);
      }
    }
    renderField(engine, fieldPx, state.scheme);
    ctx.imageSmoothingEnabled = false;
    ctx.putImageData(fieldImg, 0, 0, 0, 0, GW, GH, 0, 0, GW * pixelScale, GH * pixelScale);
    if (state.showStrip) {
      drawIntensityStrip(intensity, stripPx, STRIP_W, GH);
      ctx.putImageData(
        stripImg,
        0,
        0,
        0,
        0,
        STRIP_W,
        GH,
        GW * pixelScale,
        0,
        STRIP_W * stripScale,
        GH * pixelScale
      );
    }
    frames++;
    if (now - last > 500) {
      fps = (frames * 1000) / (now - last);
      frames = 0;
      last = now;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  return { engine, state, getFps: () => fps };
}

if (typeof window !== "undefined") {
  window.__WaveTankTest__ = { WaveEngine, createWaveTankApp };
}