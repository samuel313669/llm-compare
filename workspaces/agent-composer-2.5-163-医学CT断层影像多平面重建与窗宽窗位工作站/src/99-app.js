"use strict";

const MedScan = (() => {
  const { NX, NY, NZ, SPACING, WINDOWS, clamp, dist3 } = MedScanCore;
  const { buildVolume, sampleHU, roiStats, classifyHU } = MedScanVolume;
  const R = MedScanRender;
  const { View } = MedScanMPR;
  const D3 = MedScan3D;

  const state = {
    preset: "chest",
    seed: 163001,
    ww: WINDOWS.lung.ww,
    wl: WINDOWS.lung.wl,
    cross: { x: 64, y: 64, z: 48 },
    tool: "navigate",
    probeOn: false,
    quizOn: false,
    mipMode: "mip",
    yaw: 0.55,
    pitch: 0.35,
    lesions: [],
    userMarks: [],
    rulers: [],
    windowDrag: null,
    pointer: null,
    rulerDraft: null,
  };

  let volume = null;
  let ready = false;
  let views = [];
  const els = {};

  function $(id) {
    return document.getElementById(id);
  }

  function setStatus() {
    $("stSpacing").textContent = `${SPACING} mm`;
    $("stWindow").textContent = `${state.ww} / ${state.wl}`;
    const c = state.cross;
    $("stCross").textContent = `${Math.round(c.x)}, ${Math.round(c.y)}, ${Math.round(c.z)}`;
  }

  function setHint() {
    const hints = {
      navigate: "滚轮翻层 · 拖拽定位十字线 · 右键调窗",
      window: "左键拖拽：横向 WW · 纵向 WL",
      ruler: "拖拽两点测距（mm）",
      mark: state.quizOn ? "左键点击可疑结节位置标记" : "开启诊断考核后可标记",
    };
    $("stHint").textContent = hints[state.tool] || hints.navigate;
  }

  function renderAll() {
    for (const v of views) v.renderSlice();
    const hist = $("histCanvas");
    if (hist && volume) {
      R.drawHistogram(hist, volume.data, state.ww, state.wl);
      $("histPanel").classList.add("visible");
    }
    setStatus();
  }

  function render3D(ctx, w, h) {
    const img =
      state.mipMode === "mip"
        ? D3.renderMIP(volume.data, state.ww, state.wl, w, h, state.yaw, state.pitch, state.cross)
        : D3.renderVR(volume.data, state.ww, state.wl, w, h, state.yaw, state.pitch, state.cross);
    R.putImage(ctx, img, w, h);
    const octx = views[3].overlayCtx;
    octx.clearRect(0, 0, w, h);
    D3.drawBoxOverlay(octx, w, h, state.cross);
  }

  function setCross(x, y, z) {
    state.cross.x = clamp(x, 0, NX - 1);
    state.cross.y = clamp(y, 0, NY - 1);
    state.cross.z = clamp(z, 0, NZ - 1);
    renderAll();
  }

  function nudgeSlice(plane, delta) {
    const c = state.cross;
    if (plane === "axial") setCross(c.x, c.y, c.z + delta);
    else if (plane === "sagittal") setCross(c.x + delta, c.y, c.z);
    else if (plane === "coronal") setCross(c.x, c.y + delta, c.z);
  }

  function onWheel(view, e) {
    e.preventDefault();
    const d = e.deltaY > 0 ? 1 : -1;
    nudgeSlice(view.plane, d);
  }

  function isWindowing(e) {
    return state.tool === "window" || e.button === 2;
  }

  function onPointerDown(view, e) {
    if (view.plane === "mip3d") {
      state.pointer = { view, x: e.clientX, y: e.clientY, mode: "rotate" };
      return;
    }
    const { w, h } = view.resize();
    const rect = view.sliceCanvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    if (state.tool === "mark" && e.button === 0 && state.quizOn) {
      const v = view.voxelFromPixel(px, py, w, h);
      state.userMarks.push({ x: v.x, y: v.y, z: v.z, plane: view.plane });
      renderAll();
      return;
    }

    if (state.tool === "ruler" && e.button === 0) {
      state.rulerDraft = { view, x: px, y: py, w, h };
      state.pointer = { view, mode: "ruler" };
      return;
    }

    if (isWindowing(e) && e.button !== 1) {
      state.windowDrag = { x: e.clientX, y: e.clientY, ww: state.ww, wl: state.wl };
      state.pointer = { view, mode: "window" };
      return;
    }

    if (state.tool === "navigate" && e.button === 0) {
      const v = view.voxelFromPixel(px, py, w, h);
      setCross(v.x, v.y, v.z);
      state.pointer = { view, mode: "cross" };
    }
  }

  function onPointerMove(view, e) {
    if (!volume) return;
    const { w, h } = view.resize();
    const rect = view.sliceCanvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    if (state.probeOn && view.plane !== "mip3d") {
      const v = view.voxelFromPixel(px, py, w, h);
      const hu = sampleHU(volume.data, v.x, v.y, v.z);
      const stats = roiStats(volume.data, v.x, v.y, v.z);
      const tissue = classifyHU(hu);
      $("stProbe").style.display = "inline";
      $("stProbe").textContent = `HU ${hu} (${tissue}) · ROI μ${stats.mean} σ${stats.std}`;
    } else {
      $("stProbe").style.display = state.probeOn ? "inline" : "none";
    }

    if (state.pointer && state.pointer.view === view && view.plane === "mip3d") {
      const dx = e.clientX - state.pointer.x;
      const dy = e.clientY - state.pointer.y;
      state.pointer.x = e.clientX;
      state.pointer.y = e.clientY;
      state.yaw += dx * 0.01;
      state.pitch = clamp(state.pitch + dy * 0.01, -1.2, 1.2);
      renderAll();
      return;
    }

    if (state.pointer && state.pointer.mode === "window" && state.windowDrag) {
      const dx = e.clientX - state.windowDrag.x;
      const dy = e.clientY - state.windowDrag.y;
      state.ww = clamp(Math.round(state.windowDrag.ww + dx * 4), 40, 3500);
      state.wl = clamp(Math.round(state.windowDrag.wl - dy * 2), -1200, 1200);
      renderAll();
      return;
    }

    if (state.pointer && state.pointer.mode === "cross" && e.buttons === 1) {
      const v = view.voxelFromPixel(px, py, w, h);
      setCross(v.x, v.y, v.z);
      return;
    }

    if (state.pointer && state.pointer.mode === "ruler" && state.rulerDraft && state.rulerDraft.view === view) {
      state.rulerDraft.x2 = px;
      state.rulerDraft.y2 = py;
      renderAll();
    }
  }

  function onPointerUp(view, e) {
    if (state.pointer && state.pointer.mode === "ruler" && state.rulerDraft && state.rulerDraft.view === view) {
      const d = state.rulerDraft;
      const v1 = view.voxelFromPixel(d.x, d.y, d.w, d.h);
      const v2 = view.voxelFromPixel(d.x2 ?? d.x, d.y2 ?? d.y, d.w, d.h);
      const mm =
        dist3(v1.x, v1.y, v1.z, v2.x, v2.y, v2.z) *
        SPACING *
        (view.plane === "axial" ? 1 : view.plane === "sagittal" ? 1 : 1);
      if (mm > 0.4) {
        state.rulers.push({
          plane: view.plane,
          v1,
          v2,
          mm: Math.round(mm * 10) / 10,
        });
      }
      state.rulerDraft = null;
      renderAll();
    }
    state.pointer = null;
    state.windowDrag = null;
  }

  function drawToolOverlay(view, ctx, w, h) {
    ctx.lineWidth = 1.5;
    for (const r of state.rulers) {
      if (r.plane !== view.plane) continue;
      const p1 = view.pixelFromVoxel(r.v1, w, h);
      const p2 = view.pixelFromVoxel(r.v2, w, h);
      ctx.strokeStyle = "#fbbf24";
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      ctx.fillStyle = "#fbbf24";
      ctx.font = "11px Consolas, monospace";
      ctx.fillText(`${r.mm} mm`, mx + 4, my - 4);
    }
    if (state.rulerDraft && state.rulerDraft.view === view && state.rulerDraft.x2 != null) {
      ctx.strokeStyle = "rgba(251,191,36,0.7)";
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(state.rulerDraft.x, state.rulerDraft.y);
      ctx.lineTo(state.rulerDraft.x2, state.rulerDraft.y2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const m of state.userMarks) {
      if (m.plane !== view.plane) continue;
      const p = view.pixelFromVoxel(m, w, h);
      ctx.strokeStyle = "#f472b6";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function toggleQuiz(on) {
    state.quizOn = on;
    $("btnQuiz").classList.toggle("active", on);
    $("btnSubmitReport").disabled = !on;
    if (on) {
      state.tool = "mark";
      document.querySelectorAll(".tool-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.tool === "mark");
      });
    }
    setHint();
  }

  function submitQuizReport() {
    const tol = 5.5;
    const results = [];
    let hits = 0;
    const matchedLesions = new Set();

    for (let i = 0; i < state.userMarks.length; i++) {
      const m = state.userMarks[i];
      let best = null;
      let bestD = Infinity;
      for (let j = 0; j < state.lesions.length; j++) {
        const L = state.lesions[j];
        const d = dist3(m.x, m.y, m.z, L.x, L.y, L.z);
        if (d < bestD) {
          bestD = d;
          best = { L, j };
        }
      }
      const ok = best && bestD <= best.L.r + tol;
      if (ok) {
        hits++;
        matchedLesions.add(best.j);
      }
      results.push({
        mark: m,
        lesion: best ? best.L : null,
        dist: Math.round(bestD * 10) / 10,
        hit: ok,
      });
    }

    const missed = state.lesions.length - matchedLesions.size;
    const falsePos = state.userMarks.length - hits;
    const sensitivity =
      state.lesions.length === 0
        ? 100
        : Math.round((hits / state.lesions.length) * 1000) / 10;

    $("quizScore").textContent = `命中 ${hits}/${state.lesions.length} · 漏诊 ${missed} · 误报 ${falsePos} · 敏感度 ${sensitivity}%`;

    const ul = $("quizList");
    ul.innerHTML = "";
    state.lesions.forEach((L, j) => {
      const li = document.createElement("li");
      const hit = matchedLesions.has(j);
      const diam = (L.r * 2 * SPACING).toFixed(1);
      li.textContent = `${hit ? "✓" : "○"} ${L.label} · Ø≈${diam} mm · HU≈${Math.round(L.hu)}`;
      li.dataset.lx = L.x;
      li.dataset.ly = L.y;
      li.dataset.lz = L.z;
      li.addEventListener("click", () => {
        setCross(+li.dataset.lx, +li.dataset.ly, +li.dataset.lz);
      });
      ul.appendChild(li);
    });
    for (const r of results.filter((x) => !x.hit)) {
      const li = document.createElement("li");
      li.textContent = `误报标记 · 距最近灶 ${r.dist} mm`;
      li.style.color = "#f87171";
      ul.appendChild(li);
    }
    $("quizReport").classList.add("visible");
  }

  async function showLoading(p) {
    const overlay = $("loadingOverlay");
    const bar = $("loadBar");
    overlay.classList.remove("hidden");
    bar.style.width = `${Math.round(p * 100)}%`;
    if (p >= 1) overlay.classList.add("hidden");
  }

  async function loadPreset(preset) {
    ready = false;
    state.preset = preset;
    $("btnPresetChest").classList.toggle("active", preset === "chest");
    $("btnPresetBrain").classList.toggle("active", preset === "brain");
    const vol = await buildVolume(preset, state.seed, showLoading);
    volume = vol;
    state.lesions = vol.lesions.map((l) => ({ ...l }));
    state.userMarks = [];
    state.rulers = [];
    if (preset === "brain") applyWindow("brain");
    else applyWindow("lung");
    ready = true;
    renderAll();
  }

  async function newCase() {
    state.seed = (state.seed * 16807 + 7) % 2147483647;
    await loadPreset(state.preset);
  }

  function applyWindow(name) {
    const w = WINDOWS[name];
    if (!w) return;
    state.ww = w.ww;
    state.wl = w.wl;
    document.querySelectorAll(".win-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.window === name);
    });
    renderAll();
  }

  function bindUI() {
    $("btnPresetChest").addEventListener("click", () => loadPreset("chest"));
    $("btnPresetBrain").addEventListener("click", () => loadPreset("brain"));
    $("btnNewCase").addEventListener("click", () => newCase());
    document.querySelectorAll(".win-btn").forEach((b) => {
      b.addEventListener("click", () => applyWindow(b.dataset.window));
    });
    document.querySelectorAll(".tool-btn").forEach((b) => {
      b.addEventListener("click", () => {
        state.tool = b.dataset.tool;
        document.querySelectorAll(".tool-btn").forEach((x) => x.classList.toggle("active", x === b));
        setHint();
      });
    });
    $("btnProbe").addEventListener("click", () => {
      state.probeOn = !state.probeOn;
      $("btnProbe").classList.toggle("active", state.probeOn);
      if (!state.probeOn) $("stProbe").style.display = "none";
    });
    $("btnQuiz").addEventListener("click", () => toggleQuiz(!state.quizOn));
    $("btnSubmitReport").addEventListener("click", () => submitQuizReport());
    $("btnClearRulers").addEventListener("click", () => {
      state.rulers = [];
      renderAll();
    });
    $("btnMip").addEventListener("click", () => {
      state.mipMode = "mip";
      $("btnMip").classList.add("active");
      $("btnVr").classList.remove("active");
      renderAll();
    });
    $("btnVr").addEventListener("click", () => {
      state.mipMode = "vr";
      $("btnVr").classList.add("active");
      $("btnMip").classList.remove("active");
      renderAll();
    });
    window.addEventListener("resize", () => renderAll());
  }

  async function init() {
    views = [
      new View($("viewAxial"), "axial", api),
      new View($("viewSagittal"), "sagittal", api),
      new View($("viewCoronal"), "coronal", api),
      new View($("viewMip3d"), "mip3d", api),
    ];
    bindUI();
    setHint();
    await loadPreset("chest");
  }

  const api = {
    state,
    get volume() {
      return volume;
    },
    get ready() {
      return ready;
    },
    setCross,
    onWheel,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    render3D,
    drawToolOverlay,
    renderAll,
    loadPreset,
    newCase,
    submitQuizReport,
  };

  init().catch((err) => {
    console.error(err);
  });

  return api;
})();

window.MedScan = MedScan;