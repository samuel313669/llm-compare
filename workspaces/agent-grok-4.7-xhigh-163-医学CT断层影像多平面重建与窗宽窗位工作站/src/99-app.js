"use strict";

(() => {
  const C = MedScanCore;
  const views = {
    axial: document.getElementById("viewAxial"),
    sagittal: document.getElementById("viewSagittal"),
    coronal: document.getElementById("viewCoronal"),
    mip: document.getElementById("viewMip3d"),
  };

  const state = {
    preset: "chest",
    ww: 1500,
    wl: -600,
    windowName: "lung",
    tool: "locate",
    probeOn: false,
    quizOn: false,
    revealLesions: false,
    cross: { x: 64, y: 64, z: 48 },
    lesions: [],
    userMarks: [],
    rulers: [],
    rulerDraft: null,
    mipMode: "mip",
    yaw: 0.55,
    pitch: 0.28,
    caseSeed: 16301,
    hover: null,
    lastReport: null,
  };

  let volume = null;
  const scratch = {};
  let drag = null;
  let renderQueued = false;
  let histBins = null;

  const MedScan = {
    ready: false,
    volume: null,
    state,
    loadPreset,
    newCase,
    setCross,
    setWindow,
    huAt,
  };
  window.MedScan = MedScan;

  function setBoot(p, text) {
    document.querySelector("#bootBar > i").style.width = `${Math.round(p * 100)}%`;
    document.getElementById("bootText").textContent = text;
  }

  function huAt(x, y, z) {
    if (!volume) return -1000;
    return MedScanVolume.sampleHU(volume.data, x, y, z);
  }

  function setCross(x, y, z) {
    if (!volume) return;
    state.cross.x = C.clamp(x, 0, volume.nx - 1);
    state.cross.y = C.clamp(y, 0, volume.ny - 1);
    state.cross.z = C.clamp(z, 0, volume.nz - 1);
    renderAll();
  }

  function setWindow(ww, wl, name) {
    state.ww = C.clamp(ww, 1, 4000);
    state.wl = C.clamp(wl, -1000, 3000);
    if (name) state.windowName = name;
    document.querySelectorAll("[data-window]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.window === state.windowName);
    });
    queueRender();
  }

  function queueRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => {
      renderQueued = false;
      renderAll();
    });
  }

  function computeHistogram() {
    const bins = new Uint32Array(256);
    if (!volume) return bins;
    const d = volume.data;
    const step = 7;
    for (let i = 0; i < d.length; i += step) {
      const t = C.clamp((d[i] + 1024) / 2048, 0, 0.999);
      bins[(t * 256) | 0]++;
    }
    return bins;
  }

  function drawHistogram() {
    const canvas = document.getElementById("histCanvas");
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = "#080a0d";
    ctx.fillRect(0, 0, w, h);
    if (!histBins) histBins = computeHistogram();
    let max = 1;
    for (let i = 0; i < histBins.length; i++) if (histBins[i] > max) max = histBins[i];
    ctx.fillStyle = "#6f8f78";
    for (let i = 0; i < 256; i++) {
      const bh = (histBins[i] / max) * (h - 8);
      const x = (i / 256) * w;
      ctx.fillRect(x, h - bh, Math.max(1, w / 256), bh);
    }
    const lo = state.wl - state.ww * 0.5;
    const hi = state.wl + state.ww * 0.5;
    const x0 = C.clamp((lo + 1024) / 2048, 0, 1) * w;
    const x1 = C.clamp((hi + 1024) / 2048, 0, 1) * w;
    ctx.fillStyle = "rgba(58,208,208,0.16)";
    ctx.fillRect(x0, 0, Math.max(1, x1 - x0), h);
    ctx.strokeStyle = "#3ad0d0";
    ctx.beginPath();
    ctx.moveTo(x0, h);
    ctx.lineTo((x0 + x1) * 0.5, 4);
    ctx.lineTo(x1, h);
    ctx.stroke();
    document.getElementById("wwReadout").innerHTML =
      `WW ${state.ww | 0}<br>WL ${state.wl | 0}<br>${C.WINDOWS[state.windowName] ? C.WINDOWS[state.windowName].name : "自定义窗"}`;
    document.getElementById("histMeta").textContent =
      `窗区间 ${lo.toFixed(0)} … ${hi.toFixed(0)} HU`;
  }

  function updateStatus() {
    if (!volume) return;
    const name = volume.preset === "brain" ? "颅脑 CT" : "胸部高分辨 CT";
    document.getElementById("stCase").innerHTML = `病例 <b>${name}</b>  seed ${volume.seed}`;
    document.getElementById("stSlices").innerHTML =
      `层数 <b>${volume.nx}×${volume.ny}×${volume.nz}</b>  间距 ${volume.spacingMm.map((v) => v.toFixed(2)).join("×")} mm`;
    document.getElementById("stWindow").innerHTML = `WW/WL <b>${state.ww | 0} / ${state.wl | 0}</b>`;
    if (state.hover && state.probeOn) {
      const roi = MedScanMPR.roiStats(volume, state.hover.x, state.hover.y, state.hover.z);
      document.getElementById("stProbe").innerHTML =
        `探针 <b>${roi.hu} HU</b> ${roi.tissue}  ROI μ=${roi.mean.toFixed(1)} σ=${roi.std.toFixed(1)}  ` +
        `X${state.hover.x.toFixed(1)} Y${state.hover.y.toFixed(1)} Z${state.hover.z.toFixed(1)}`;
    } else {
      document.getElementById("stProbe").innerHTML =
        `探针 <b>X${Math.round(state.cross.x)} Y${Math.round(state.cross.y)} Z${Math.round(state.cross.z)}</b>`;
    }
  }

  function renderAll() {
    if (!volume) return;
    MedScanMPR.renderView(views.axial, volume, state, scratch);
    MedScanMPR.renderView(views.sagittal, volume, state, scratch);
    MedScanMPR.renderView(views.coronal, volume, state, scratch);
    MedScan3D.render(views.mip, volume, state);
    drawHistogram();
    updateStatus();
  }

  async function loadPreset(preset) {
    MedScan.ready = false;
    document.getElementById("bootOverlay").classList.remove("hidden");
    setBoot(0.02, "准备重建体数据");
    state.preset = preset;
    volume = await MedScanVolume.build(preset, state.caseSeed, setBoot);
    MedScan.volume = volume;
    state.lesions = volume.lesions;
    state.userMarks = [];
    state.rulers = [];
    state.rulerDraft = null;
    state.revealLesions = false;
    state.lastReport = null;
    document.getElementById("quizReport").classList.remove("visible");
    state.cross = { x: volume.nx / 2, y: volume.ny / 2, z: volume.nz / 2 };
    histBins = computeHistogram();
    document.getElementById("btnPresetChest").classList.toggle("active", preset === "chest");
    document.getElementById("btnPresetBrain").classList.toggle("active", preset === "brain");
    if (preset === "brain") setWindow(80, 40, "brain");
    else setWindow(1500, -600, "lung");
    setBoot(1, "完成");
    document.getElementById("bootOverlay").classList.add("hidden");
    MedScan.ready = true;
    renderAll();
  }

  async function newCase() {
    state.caseSeed = (state.caseSeed + 9973 + ((Math.random() * 1000) | 0)) >>> 0;
    await loadPreset(state.preset);
  }

  function eventToVoxel(view, ev) {
    const canvas = view.querySelector("canvas.slice-canvas");
    const rect = canvas.getBoundingClientRect();
    const lay = view._lay || MedScanMPR.layout(canvas, volume, view.dataset.plane);
    const dpr = lay.dpr || 1;
    const px = (ev.clientX - rect.left) * (canvas.width / rect.width);
    const py = (ev.clientY - rect.top) * (canvas.height / rect.height);
    return MedScanMPR.canvasToVoxel(volume, view.dataset.plane, state.cross, lay, px, py);
  }

  function bindMpr(view) {
    const canvas = view.querySelector("canvas.slice-canvas");
    const plane = view.dataset.plane;

    canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    canvas.addEventListener("mousedown", (e) => {
      if (!volume) return;
      view.parentElement.querySelectorAll(".mpr-view").forEach((v) => v.classList.remove("focused"));
      view.classList.add("focused");
      const vox = eventToVoxel(view, e);
      if (e.button === 2 || state.tool === "window") {
        drag = { kind: "window", x: e.clientX, y: e.clientY, ww: state.ww, wl: state.wl };
        return;
      }
      if (state.tool === "ruler") {
        drag = { kind: "ruler", plane, start: vox, view };
        state.rulerDraft = {
          plane, x0: vox.x, y0: vox.y, z0: vox.z, x1: vox.x, y1: vox.y, z1: vox.z, mm: 0,
        };
        queueRender();
        return;
      }
      if (state.tool === "mark" || state.quizOn) {
        state.userMarks.push({ x: vox.x, y: vox.y, z: vox.z, plane });
        setCross(vox.x, vox.y, vox.z);
        return;
      }
      drag = { kind: "locate", view };
      setCross(vox.x, vox.y, vox.z);
    });

    canvas.addEventListener("mousemove", (e) => {
      if (!volume) return;
      const vox = eventToVoxel(view, e);
      state.hover = vox;
      if (state.probeOn) {
        const roi = MedScanMPR.roiStats(volume, vox.x, vox.y, vox.z);
        const tip = document.getElementById("probeTip");
        tip.style.display = "block";
        tip.style.left = `${e.clientX + 14}px`;
        tip.style.top = `${e.clientY + 14}px`;
        tip.innerHTML =
          `${roi.hu} HU · ${roi.tissue}<br>3×3 ROI 均值 ${roi.mean.toFixed(1)}  SD ${roi.std.toFixed(1)}<br>` +
          `X${vox.x.toFixed(1)} Y${vox.y.toFixed(1)} Z${vox.z.toFixed(1)}`;
        updateStatus();
      }
      if (drag) {
        window.dispatchEvent(new MouseEvent("mousemove", {
          clientX: e.clientX, clientY: e.clientY, buttons: e.buttons, bubbles: true,
        }));
      }
    });

    canvas.addEventListener("mouseleave", () => {
      document.getElementById("probeTip").style.display = "none";
    });

    canvas.addEventListener("wheel", (e) => {
      if (!volume) return;
      e.preventDefault();
      const dir = e.deltaY > 0 ? 1 : -1;
      if (plane === "axial") setCross(state.cross.x, state.cross.y, state.cross.z + dir);
      else if (plane === "sagittal") setCross(state.cross.x + dir, state.cross.y, state.cross.z);
      else setCross(state.cross.x, state.cross.y + dir, state.cross.z);
    }, { passive: false });
  }

  function bind3d() {
    const view = views.mip;
    const canvas = view.querySelector("canvas.slice-canvas");
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("mousedown", (e) => {
      drag = { kind: "orbit", x: e.clientX, y: e.clientY, yaw: state.yaw, pitch: state.pitch };
    });
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const dir = e.deltaY > 0 ? 1 : -1;
      setCross(state.cross.x, state.cross.y, state.cross.z + dir);
    }, { passive: false });
  }

  window.addEventListener("mousemove", (e) => {
    if (!drag || !volume) return;
    if (drag.kind === "window") {
      const ww = drag.ww + (e.clientX - drag.x) * 4;
      const wl = drag.wl - (e.clientY - drag.y) * 3;
      setWindow(ww, wl, "custom");
    } else if (drag.kind === "orbit") {
      state.yaw = drag.yaw + (e.clientX - drag.x) * 0.01;
      state.pitch = C.clamp(drag.pitch + (e.clientY - drag.y) * 0.01, -1.2, 1.2);
      queueRender();
    } else if (drag.kind === "locate" && drag.view) {
      const vox = eventToVoxel(drag.view, e);
      setCross(vox.x, vox.y, vox.z);
    } else if (drag.kind === "ruler" && state.rulerDraft && drag.view) {
      const vox = eventToVoxel(drag.view, e);
      state.rulerDraft.x1 = vox.x;
      state.rulerDraft.y1 = vox.y;
      state.rulerDraft.z1 = vox.z;
      state.rulerDraft.mm = MedScanMPR.rulerLengthMm(volume, {
        x: state.rulerDraft.x0, y: state.rulerDraft.y0, z: state.rulerDraft.z0,
      }, vox);
      queueRender();
    }
  });

  window.addEventListener("mouseup", () => {
    if (drag && drag.kind === "ruler" && state.rulerDraft) {
      if (state.rulerDraft.mm > 0.4) state.rulers.push({ ...state.rulerDraft });
      state.rulerDraft = null;
      queueRender();
    }
    drag = null;
  });

  function bindToolbar() {
    document.getElementById("btnPresetChest").onclick = () => loadPreset("chest");
    document.getElementById("btnPresetBrain").onclick = () => loadPreset("brain");
    document.getElementById("btnNewCase").onclick = () => newCase();
    document.querySelectorAll("[data-window]").forEach((btn) => {
      btn.onclick = () => {
        const w = C.WINDOWS[btn.dataset.window];
        setWindow(w.ww, w.wl, btn.dataset.window);
      };
    });
    document.querySelectorAll("[data-tool]").forEach((btn) => {
      btn.onclick = () => {
        state.tool = btn.dataset.tool;
        document.querySelectorAll("[data-tool]").forEach((b) => b.classList.toggle("active", b === btn));
      };
    });
    document.getElementById("btnProbe").onclick = () => {
      state.probeOn = !state.probeOn;
      document.getElementById("btnProbe").classList.toggle("active", state.probeOn);
      if (!state.probeOn) document.getElementById("probeTip").style.display = "none";
      updateStatus();
    };
    document.getElementById("btnClearRulers").onclick = () => {
      state.rulers = [];
      state.rulerDraft = null;
      queueRender();
    };
    document.getElementById("btnMip").onclick = () => {
      state.mipMode = "mip";
      document.getElementById("btnMip").classList.add("active");
      document.getElementById("btnVr").classList.remove("active");
      queueRender();
    };
    document.getElementById("btnVr").onclick = () => {
      state.mipMode = "vr";
      document.getElementById("btnVr").classList.add("active");
      document.getElementById("btnMip").classList.remove("active");
      queueRender();
    };
    document.getElementById("btnQuiz").onclick = () => {
      state.quizOn = !state.quizOn;
      document.getElementById("btnQuiz").classList.toggle("active", state.quizOn);
      if (state.quizOn) {
        state.userMarks = [];
        state.revealLesions = false;
        state.tool = "mark";
        document.querySelectorAll("[data-tool]").forEach((b) => b.classList.toggle("active", b.dataset.tool === "mark"));
        document.getElementById("quizReport").classList.remove("visible");
      }
      queueRender();
    };
    document.getElementById("btnSubmitReport").onclick = () => {
      const result = MedScanQuiz.matchMarks(state.lesions, state.userMarks, volume.spacingMm, 6);
      state.lastReport = result;
      state.revealLesions = true;
      MedScanQuiz.renderReport(result, state.lesions);
      document.getElementById("quizReport").classList.add("visible");
      document.querySelectorAll("#quizList li").forEach((li) => {
        li.onclick = () => setCross(+li.dataset.x, +li.dataset.y, +li.dataset.z);
      });
      queueRender();
    };
    document.getElementById("btnCloseReport").onclick = () => {
      document.getElementById("quizReport").classList.remove("visible");
    };
  }

  window.addEventListener("resize", () => queueRender());
  window.addEventListener("keydown", (e) => {
    if (!volume) return;
    if (e.key === "1") setWindow(1500, -600, "lung");
    if (e.key === "2") setWindow(350, 40, "mediastinum");
    if (e.key === "3") setWindow(2000, 450, "bone");
    if (e.key === "4") setWindow(80, 40, "brain");
    if (e.key === "ArrowUp") setCross(state.cross.x, state.cross.y, state.cross.z + 1);
    if (e.key === "ArrowDown") setCross(state.cross.x, state.cross.y, state.cross.z - 1);
  });

  Object.values(views).forEach((v) => {
    if (v.dataset.plane !== "mip") bindMpr(v);
  });
  bind3d();
  bindToolbar();
  loadPreset("chest");
})();
