(function () {
  "use strict";

  const Core = window.LoomCore;
  const Presets = window.LoomPresets;
  const Renderer = window.LoomRenderer;
  const Exporter = window.LoomExport;

  const PALETTE = [
    { hex: "#1b1916", name: "墨黑" },
    { hex: "#f0e8d8", name: "本白" },
    { hex: "#d8cbb4", name: "原麻" },
    { hex: "#1f3b5c", name: "靛蓝" },
    { hex: "#8f1d24", name: "绛红" },
    { hex: "#1a1d26", name: "玄青" },
    { hex: "#d4af57", name: "织金", metallic: true },
    { hex: "#1d4a34", name: "松绿" },
    { hex: "#c9a227", name: "泥金" },
    { hex: "#6b4423", name: "胡桃" },
  ];

  const draftCanvas = document.getElementById("draft-canvas");
  const fabricCanvas = document.getElementById("fabric-canvas");
  const dctx = draftCanvas.getContext("2d");

  const state = {
    draft: Presets.buildPreset("houndstooth"),
    drawdown: [],
    warpUpRatio: 0.5,
    weftUpRatio: 0.5,
    floats: null,
    floatCheck: true,
    floatThreshold: 7,
    mirror: false,
    activeColor: "#1b1916",
    activeMetal: false,
    zoom: 1,
    viewMode: "panorama",
    panX: 0,
    panY: 0,
    playing: false,
    wovenPicks: 32,
    shuttlePick: 0,
    shuttleT: 0,
    shuttleDir: 1,
    speed: 4,
    sound: false,
    layout: null,
    painting: false,
    paintButton: 0,
    lastCell: "",
  };

  let audioCtx = null;
  let raf = 0;
  let lastTs = 0;

  function $(id) {
    return document.getElementById(id);
  }

  function recompute() {
    const r = Core.computeDrawdown(state.draft);
    state.drawdown = r.drawdown;
    state.warpUpRatio = r.warpUpRatio;
    state.weftUpRatio = r.weftUpRatio;
    state.floats = Core.analyzeFloats(state.drawdown, state.floatThreshold);
    if (!state.playing && state.wovenPicks >= state.draft.picks) {
      state.wovenPicks = state.draft.picks;
    }
  }

  function fitCanvas(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(2, Math.round(rect.width * dpr));
    const h = Math.max(2, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return { dpr, w, h, cssW: rect.width, cssH: rect.height };
  }

  function layoutDraft(cssW, cssH) {
    const d = state.draft;
    const pad = 28;
    const gap = 10;
    const color = 18;
    const availW = cssW - pad * 2;
    const availH = cssH - pad * 2;
    const cols = d.ends + 1 + d.treadles;
    const rows = 1 + d.shafts + d.picks;
    const cell = Math.max(6, Math.floor(Math.min(availW / (cols + 0.8), availH / (rows + 1.6))));
    const warpY = pad;
    const threadY = warpY + color + 6;
    const drawY = threadY + d.shafts * cell + gap;
    const left = pad;
    const tieX = left + d.ends * cell + gap;
    const weftX = tieX;
    const treadX = weftX + color + 6;
    return { cell, color, pad, left, warpY, threadY, drawY, tieX, weftX, treadX, cssW, cssH };
  }

  function hitDraft(x, y) {
    const L = state.layout;
    const d = state.draft;
    if (!L) return null;
    const { cell, color, left, warpY, threadY, drawY, tieX, weftX, treadX } = L;
    if (y >= warpY && y < warpY + color && x >= left && x < left + d.ends * cell) {
      return { zone: "warpColor", c: Math.floor((x - left) / cell) };
    }
    if (y >= threadY && y < threadY + d.shafts * cell && x >= left && x < left + d.ends * cell) {
      const row = Math.floor((y - threadY) / cell);
      const shaft = d.shafts - 1 - row;
      return { zone: "threading", c: Math.floor((x - left) / cell), s: shaft };
    }
    if (y >= threadY && y < threadY + d.shafts * cell && x >= tieX && x < tieX + d.treadles * cell) {
      const row = Math.floor((y - threadY) / cell);
      const shaft = d.shafts - 1 - row;
      return { zone: "tieup", t: Math.floor((x - tieX) / cell), s: shaft };
    }
    if (y >= drawY && y < drawY + d.picks * cell && x >= weftX && x < weftX + color) {
      return { zone: "weftColor", r: Math.floor((y - drawY) / cell) };
    }
    if (y >= drawY && y < drawY + d.picks * cell && x >= treadX && x < treadX + d.treadles * cell) {
      return { zone: "treadling", r: Math.floor((y - drawY) / cell), t: Math.floor((x - treadX) / cell) };
    }
    if (y >= drawY && y < drawY + d.picks * cell && x >= left && x < left + d.ends * cell) {
      return { zone: "drawdown", r: Math.floor((y - drawY) / cell), c: Math.floor((x - left) / cell) };
    }
    return null;
  }

  function drawGrid(x, y, cols, rows, cell, fillFn) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        dctx.fillStyle = fillFn(r, c);
        dctx.fillRect(x + c * cell, y + r * cell, cell - 1, cell - 1);
      }
    }
  }

  function renderDraft() {
    const fit = fitCanvas(draftCanvas);
    const L = layoutDraft(fit.cssW, fit.cssH);
    state.layout = L;
    dctx.setTransform(fit.dpr, 0, 0, fit.dpr, 0, 0);
    dctx.fillStyle = "#f3eadc";
    dctx.fillRect(0, 0, fit.cssW, fit.cssH);
    const d = state.draft;
    const { cell, color, left, warpY, threadY, drawY, tieX, weftX, treadX } = L;

    dctx.fillStyle = "#6b5e53";
    dctx.font = "11px sans-serif";
    dctx.fillText("经纱色序", left, warpY - 6);
    for (let c = 0; c < d.ends; c++) {
      dctx.fillStyle = d.warpColors[c];
      dctx.fillRect(left + c * cell, warpY, cell - 1, color - 1);
      dctx.strokeStyle = "rgba(80,64,48,0.35)";
      dctx.strokeRect(left + c * cell + 0.5, warpY + 0.5, cell - 2, color - 2);
      if (d.metallicWarp[c]) {
        dctx.strokeStyle = "#f3e0a0";
        dctx.strokeRect(left + c * cell + 0.5, warpY + 0.5, cell - 2, color - 2);
      }
    }

    dctx.fillStyle = "#6b4423";
    dctx.fillText("穿综", left, threadY - 4);
    drawGrid(left, threadY, d.ends, d.shafts, cell, (row, c) => {
      const s = d.shafts - 1 - row;
      return d.threading[s][c] ? "#2c241c" : "#efe6d6";
    });
    dctx.fillStyle = "#8a7b6c";
    for (let s = 0; s < d.shafts; s++) {
      const row = d.shafts - 1 - s;
      dctx.fillText(String(s + 1), left - 14, threadY + row * cell + cell * 0.72);
    }

    dctx.fillStyle = "#6b4423";
    dctx.fillText("捆综", tieX, threadY - 4);
    drawGrid(tieX, threadY, d.treadles, d.shafts, cell, (row, t) => {
      const s = d.shafts - 1 - row;
      return d.tieup[t][s] ? "#2c241c" : "#efe6d6";
    });

    dctx.fillStyle = "#6b4423";
    dctx.fillText("组织图", left, drawY - 4);
    const hazard = state.floatCheck && state.floats ? state.floats.hazard : null;
    drawGrid(left, drawY, d.ends, d.picks, cell, (r, c) => {
      if (hazard && hazard[r][c]) return "#e08a3c";
      return state.drawdown[r][c] ? "#2c241c" : "#f7f1e6";
    });

    dctx.fillStyle = "#6b4423";
    dctx.fillText("纬", weftX - 2, drawY - 4);
    for (let r = 0; r < d.picks; r++) {
      dctx.fillStyle = d.weftColors[r];
      dctx.fillRect(weftX, drawY + r * cell, color - 1, cell - 1);
      dctx.strokeStyle = "rgba(80,64,48,0.35)";
      dctx.strokeRect(weftX + 0.5, drawY + r * cell + 0.5, color - 2, cell - 2);
      if (state.playing && r === state.shuttlePick) {
        dctx.strokeStyle = "#d9772c";
        dctx.strokeRect(weftX + 0.5, drawY + r * cell + 0.5, color - 2, cell - 2);
      }
    }

    dctx.fillStyle = "#6b4423";
    dctx.fillText("踏脚", treadX, drawY - 4);
    drawGrid(treadX, drawY, d.treadles, d.picks, cell, (r, t) => {
      if (state.playing && r === state.shuttlePick && d.treadling[r] === t) return "#c45c26";
      return d.treadling[r] === t ? "#2c241c" : "#efe6d6";
    });
  }

  function fabricPayload() {
    const d = state.draft;
    return {
      cssWidth: fabricCanvas.clientWidth,
      cssHeight: fabricCanvas.clientHeight,
      ends: d.ends,
      picks: d.picks,
      drawdown: state.drawdown,
      warpColors: d.warpColors,
      weftColors: d.weftColors,
      metallicWarp: d.metallicWarp,
      metallicWeft: d.metallicWeft,
      zoom: state.zoom,
      thickness: d.physics.thickness,
      sett: d.physics.sett,
      twist: d.physics.twist,
      lightAngle: d.physics.lightAngle,
      viewMode: state.viewMode,
      wovenPicks: state.wovenPicks,
      panX: state.panX,
      panY: state.panY,
      shuttle: state.playing
        ? { active: true, pick: state.shuttlePick, t: state.shuttleT, dir: state.shuttleDir }
        : null,
    };
  }

  function renderFabric() {
    Renderer.renderFabric(fabricCanvas, fabricPayload());
  }

  function renderStats() {
    const d = state.draft;
    $("st-ends").textContent = String(d.ends);
    $("st-picks").textContent = String(d.picks);
    $("st-warp-ratio").textContent = (state.warpUpRatio * 100).toFixed(1) + "%";
    $("st-weft-ratio").textContent = (state.weftUpRatio * 100).toFixed(1) + "%";
    $("st-float").textContent = String(state.floats.maxFloat);
    const bal = Math.abs(state.warpUpRatio - 0.5);
    $("st-balance").textContent = bal < 0.08 ? "平衡" : bal < 0.2 ? "偏经/纬" : "强偏向";
    $("st-float-card").classList.toggle("warn", state.floats.maxFloat > state.floatThreshold);
    const colors = Core.yarnStats(d);
    const box = $("color-bars");
    box.innerHTML = colors
      .slice(0, 8)
      .map((c) => {
        const pct = (c.ratio * 100).toFixed(1);
        return `<div class="bar"><i style="background:${c.hex}"></i><em><b style="width:${pct}%"></b></em><span>${c.count} · ${pct}%</span></div>`;
      })
      .join("");
  }

  function syncInputs() {
    const d = state.draft;
    $("inp-ends").value = d.ends;
    $("inp-picks").value = d.picks;
    $("inp-shafts").value = d.shafts;
    $("inp-treadles").value = d.treadles;
    $("rng-thickness").value = d.physics.thickness;
    $("val-thickness").textContent = Number(d.physics.thickness).toFixed(2);
    $("rng-sett").value = d.physics.sett;
    $("val-sett").textContent = Number(d.physics.sett).toFixed(2);
    $("rng-twist").value = d.physics.twist;
    $("val-twist").textContent = Number(d.physics.twist).toFixed(2);
    $("rng-light").value = d.physics.lightAngle;
    $("val-light").textContent = d.physics.lightAngle + "°";
    $("rng-zoom").value = state.zoom;
    $("val-zoom").textContent = state.zoom.toFixed(1) + "×";
    $("inp-float-th").value = state.floatThreshold;
    $("val-float-th").textContent = String(state.floatThreshold);
    $("btn-mirror").setAttribute("aria-pressed", String(state.mirror));
    $("btn-float").setAttribute("aria-pressed", String(state.floatCheck));
    $("btn-sound").setAttribute("aria-pressed", String(state.sound));
    $("btn-view-panorama").setAttribute("aria-pressed", String(state.viewMode === "panorama"));
    $("btn-view-macro").setAttribute("aria-pressed", String(state.viewMode === "macro"));
    $("btn-view-grid").setAttribute("aria-pressed", String(state.viewMode === "grid"));
    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.preset === d.preset));
    });
  }

  function refresh() {
    recompute();
    renderDraft();
    renderFabric();
    renderStats();
    syncInputs();
  }

  function applyMirrorThreading(c, s) {
    Core.setThreading(state.draft, c, s);
    if (state.mirror) Core.setThreading(state.draft, state.draft.ends - 1 - c, s);
  }

  function applyMirrorTreadling(r, t) {
    Core.setTreadling(state.draft, r, t);
    if (state.mirror) Core.setTreadling(state.draft, state.draft.picks - 1 - r, t);
  }

  function applyMirrorTieup(t, s, value) {
    Core.setTieup(state.draft, t, s, value);
    if (state.mirror) Core.setTieup(state.draft, state.draft.treadles - 1 - t, s, value);
  }

  function paintHit(hit, button) {
    if (!hit) return;
    const d = state.draft;
    const erase = button === 2;
    if (hit.zone === "threading") {
      applyMirrorThreading(hit.c, erase ? 0 : hit.s);
    } else if (hit.zone === "tieup") {
      applyMirrorTieup(hit.t, hit.s, erase ? 0 : 1);
    } else if (hit.zone === "treadling") {
      applyMirrorTreadling(hit.r, erase ? 0 : hit.t);
    } else if (hit.zone === "warpColor") {
      d.warpColors[hit.c] = erase ? "#d8cbb4" : state.activeColor;
      d.metallicWarp[hit.c] = erase ? 0 : state.activeMetal ? 1 : 0;
      if (state.mirror) {
        const m = d.ends - 1 - hit.c;
        d.warpColors[m] = d.warpColors[hit.c];
        d.metallicWarp[m] = d.metallicWarp[hit.c];
      }
    } else if (hit.zone === "weftColor") {
      d.weftColors[hit.r] = erase ? "#efe6d6" : state.activeColor;
      d.metallicWeft[hit.r] = erase ? 0 : state.activeMetal ? 1 : 0;
      if (state.mirror) {
        const m = d.picks - 1 - hit.r;
        d.weftColors[m] = d.weftColors[hit.r];
        d.metallicWeft[m] = d.metallicWeft[hit.r];
      }
    }
    d.preset = "custom";
  }

  function canvasPoint(ev, canvas) {
    const rect = canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  function onDraftPointer(ev, painting) {
    const p = canvasPoint(ev, draftCanvas);
    const hit = hitDraft(p.x, p.y);
    const key = hit ? JSON.stringify(hit) : "";
    if (painting && key && key === state.lastCell && hit && hit.zone !== "tieup") return;
    state.lastCell = key;
    if (hit && hit.zone !== "drawdown") {
      paintHit(hit, state.paintButton);
      refresh();
    }
  }

  function ensureAudio() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }

  function playShuttleClick() {
    if (!state.sound) return;
    const ctx = ensureAudio();
    const t = ctx.currentTime;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.06), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.exp(-i / (ctx.sampleRate * 0.012));
      data[i] = (Math.random() * 2 - 1) * env * 0.35;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1400;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(t);
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(90, t + 0.05);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.08, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    osc.connect(og);
    og.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  function tick(ts) {
    if (!state.playing) return;
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    state.shuttleT += dt * state.speed * 0.55;
    if (state.shuttleT >= 1) {
      state.shuttleT = 0;
      state.wovenPicks = Math.min(state.draft.picks, state.shuttlePick + 1);
      playShuttleClick();
      state.shuttlePick += 1;
      state.shuttleDir *= -1;
      if (state.shuttlePick >= state.draft.picks) {
        state.playing = false;
        state.wovenPicks = state.draft.picks;
        state.shuttlePick = state.draft.picks - 1;
        refresh();
        return;
      }
    }
    renderDraft();
    renderFabric();
    raf = requestAnimationFrame(tick);
  }

  function startWeave() {
    state.playing = true;
    state.wovenPicks = 0;
    state.shuttlePick = 0;
    state.shuttleT = 0;
    state.shuttleDir = 1;
    lastTs = 0;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  }

  function loadPreset(key) {
    state.draft = Presets.buildPreset(key);
    state.zoom = 1;
    state.panX = 0;
    state.panY = 0;
    state.playing = false;
    cancelAnimationFrame(raf);
    state.wovenPicks = state.draft.picks;
    refresh();
  }

  function pauseWeave() {
    state.playing = false;
    cancelAnimationFrame(raf);
    renderDraft();
    renderFabric();
    syncInputs();
  }

  function currentStats() {
    return {
      warpUpRatio: state.warpUpRatio,
      weftUpRatio: state.weftUpRatio,
      maxFloat: state.floats.maxFloat,
      colors: Core.yarnStats(state.draft),
    };
  }

  function bind() {
    const row = $("preset-row");
    Presets.PRESET_LIST.forEach((p) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.dataset.preset = p.key;
      btn.textContent = p.name;
      btn.addEventListener("click", () => loadPreset(p.key));
      row.appendChild(btn);
    });

    const pal = $("palette");
    PALETTE.forEach((item) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "swatch";
      b.style.background = item.hex;
      b.dataset.hex = item.hex;
      b.title = item.name;
      b.setAttribute("aria-pressed", String(item.hex === state.activeColor));
      b.addEventListener("click", () => {
        state.activeColor = item.hex;
        state.activeMetal = !!item.metallic;
        pal.querySelectorAll(".swatch").forEach((s) => s.setAttribute("aria-pressed", String(s.dataset.hex === item.hex)));
      });
      pal.appendChild(b);
    });
    const custom = document.createElement("input");
    custom.type = "color";
    custom.value = state.activeColor;
    custom.title = "自定义纱色";
    custom.addEventListener("input", () => {
      state.activeColor = custom.value;
      state.activeMetal = false;
    });
    pal.appendChild(custom);

    ["inp-ends", "inp-picks", "inp-shafts", "inp-treadles"].forEach((id) => {
      $(id).addEventListener("change", () => {
        Core.resizeDraft(state.draft, {
          ends: $("inp-ends").value,
          picks: $("inp-picks").value,
          shafts: $("inp-shafts").value,
          treadles: $("inp-treadles").value,
        });
        state.wovenPicks = state.draft.picks;
        refresh();
      });
    });

    $("btn-mirror").addEventListener("click", () => {
      state.mirror = !state.mirror;
      syncInputs();
    });
    $("btn-shift-warp-l").addEventListener("click", () => {
      Core.shiftWarp(state.draft, 1);
      refresh();
    });
    $("btn-shift-warp-r").addEventListener("click", () => {
      Core.shiftWarp(state.draft, -1);
      refresh();
    });
    $("btn-shift-weft-u").addEventListener("click", () => {
      Core.shiftWeft(state.draft, 1);
      refresh();
    });
    $("btn-shift-weft-d").addEventListener("click", () => {
      Core.shiftWeft(state.draft, -1);
      refresh();
    });
    $("btn-flip-h").addEventListener("click", () => {
      Core.flipHorizontal(state.draft);
      refresh();
    });
    $("btn-flip-v").addEventListener("click", () => {
      Core.flipVertical(state.draft);
      refresh();
    });
    $("btn-invert").addEventListener("click", () => {
      Core.invertWeave(state.draft);
      refresh();
    });
    $("btn-random").addEventListener("click", () => {
      Core.randomJacquard(state.draft);
      refresh();
    });
    $("btn-float").addEventListener("click", () => {
      state.floatCheck = !state.floatCheck;
      refresh();
    });
    $("inp-float-th").addEventListener("input", () => {
      state.floatThreshold = Number($("inp-float-th").value);
      refresh();
    });

    $("btn-stripe-warp").addEventListener("click", () => {
      Core.fillStripe(
        state.draft.warpColors,
        state.draft.metallicWarp,
        Number($("stripe-a").value),
        Number($("stripe-b").value),
        state.activeColor,
        $("stripe-b-color").value,
        state.activeMetal,
        false
      );
      state.draft.preset = "custom";
      refresh();
    });
    $("btn-stripe-weft").addEventListener("click", () => {
      Core.fillStripe(
        state.draft.weftColors,
        state.draft.metallicWeft,
        Number($("stripe-a").value),
        Number($("stripe-b").value),
        state.activeColor,
        $("stripe-b-color").value,
        state.activeMetal,
        false
      );
      state.draft.preset = "custom";
      refresh();
    });

    function setView(mode) {
      state.viewMode = mode;
      if (mode === "macro") state.zoom = Math.max(state.zoom, 3);
      if (mode === "panorama") state.zoom = 1;
      refresh();
    }
    $("btn-view-panorama").addEventListener("click", () => setView("panorama"));
    $("btn-view-macro").addEventListener("click", () => setView("macro"));
    $("btn-view-grid").addEventListener("click", () => setView("grid"));

    $("rng-zoom").addEventListener("input", () => {
      state.zoom = Number($("rng-zoom").value);
      $("val-zoom").textContent = state.zoom.toFixed(1) + "×";
      renderFabric();
    });
    $("rng-thickness").addEventListener("input", () => {
      state.draft.physics.thickness = Number($("rng-thickness").value);
      $("val-thickness").textContent = state.draft.physics.thickness.toFixed(2);
      renderFabric();
    });
    $("rng-sett").addEventListener("input", () => {
      state.draft.physics.sett = Number($("rng-sett").value);
      $("val-sett").textContent = state.draft.physics.sett.toFixed(2);
      renderFabric();
    });
    $("rng-twist").addEventListener("input", () => {
      state.draft.physics.twist = Number($("rng-twist").value);
      $("val-twist").textContent = state.draft.physics.twist.toFixed(2);
      renderFabric();
    });
    $("rng-light").addEventListener("input", () => {
      state.draft.physics.lightAngle = Number($("rng-light").value);
      $("val-light").textContent = state.draft.physics.lightAngle + "°";
      renderFabric();
    });
    $("rng-speed").addEventListener("input", () => {
      state.speed = Number($("rng-speed").value);
      $("val-speed").textContent = String(state.speed);
    });

    $("btn-play").addEventListener("click", startWeave);
    $("btn-pause").addEventListener("click", pauseWeave);
    $("btn-sound").addEventListener("click", () => {
      state.sound = !state.sound;
      if (state.sound) ensureAudio();
      syncInputs();
    });

    $("btn-export-tile").addEventListener("click", () => {
      const tile = Renderer.renderSeamlessTile(
        {
          ends: state.draft.ends,
          picks: state.draft.picks,
          drawdown: state.drawdown,
          warpColors: state.draft.warpColors,
          weftColors: state.draft.weftColors,
          metallicWarp: state.draft.metallicWarp,
          metallicWeft: state.draft.metallicWeft,
          thickness: state.draft.physics.thickness,
          sett: state.draft.physics.sett,
          twist: state.draft.physics.twist,
          lightAngle: state.draft.physics.lightAngle,
        },
        14
      );
      Exporter.downloadDataUrl(tile.toDataURL("image/png"), "loomweaver-seamless-tile.png");
    });
    $("btn-export-sheet-png").addEventListener("click", () => {
      Exporter.exportCraftPng(state.draft, state.drawdown, currentStats(), fabricCanvas);
    });
    $("btn-export-sheet-svg").addEventListener("click", () => {
      Exporter.exportCraftSvg(state.draft, state.drawdown, currentStats());
    });
    $("btn-export-json").addEventListener("click", () => Exporter.exportJson(state.draft));
    $("btn-import-json").addEventListener("click", () => $("file-json").click());
    $("file-json").addEventListener("change", async (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      const text = await file.text();
      state.draft = Core.parseDraft(JSON.parse(text));
      refresh();
      ev.target.value = "";
    });

    draftCanvas.addEventListener("contextmenu", (ev) => ev.preventDefault());
    draftCanvas.addEventListener("pointerdown", (ev) => {
      draftCanvas.setPointerCapture(ev.pointerId);
      state.painting = true;
      state.paintButton = ev.button;
      state.lastCell = "";
      onDraftPointer(ev, false);
    });
    draftCanvas.addEventListener("pointermove", (ev) => {
      if (!state.painting) return;
      onDraftPointer(ev, true);
    });
    draftCanvas.addEventListener("pointerup", () => {
      state.painting = false;
      state.lastCell = "";
    });

    let fabricDrag = null;
    fabricCanvas.addEventListener("pointerdown", (ev) => {
      fabricCanvas.setPointerCapture(ev.pointerId);
      fabricDrag = { x: ev.clientX, y: ev.clientY, panX: state.panX, panY: state.panY };
    });
    fabricCanvas.addEventListener("pointermove", (ev) => {
      if (!fabricDrag) return;
      state.panX = fabricDrag.panX + (ev.clientX - fabricDrag.x);
      state.panY = fabricDrag.panY + (ev.clientY - fabricDrag.y);
      renderFabric();
    });
    fabricCanvas.addEventListener("pointerup", () => {
      fabricDrag = null;
    });
    fabricCanvas.addEventListener(
      "wheel",
      (ev) => {
        ev.preventDefault();
        const next = Core.clampInt((state.zoom + (ev.deltaY < 0 ? 0.2 : -0.2)) * 20, 20, 120) / 20;
        state.zoom = Math.max(1, Math.min(6, state.zoom + (ev.deltaY < 0 ? 0.15 : -0.15)));
        $("rng-zoom").value = state.zoom;
        $("val-zoom").textContent = state.zoom.toFixed(1) + "×";
        renderFabric();
      },
      { passive: false }
    );

    window.addEventListener("resize", () => refresh());
  }

  function sampleFabric() {
    return Renderer.sampleVariance(fabricCanvas);
  }

  function edgeSeamDelta(tile) {
    const ctx = tile.getContext("2d");
    const w = tile.width;
    const h = tile.height;
    const img = ctx.getImageData(0, 0, w, h).data;
    let sum = 0;
    let n = 0;
    for (let y = 0; y < h; y++) {
      const a = (y * w + 0) * 4;
      const b = (y * w + (w - 1)) * 4;
      sum += Math.abs(img[a] - img[b]) + Math.abs(img[a + 1] - img[b + 1]) + Math.abs(img[a + 2] - img[b + 2]);
      n += 3;
    }
    for (let x = 0; x < w; x++) {
      const a = x * 4;
      const b = ((h - 1) * w + x) * 4;
      sum += Math.abs(img[a] - img[b]) + Math.abs(img[a + 1] - img[b + 1]) + Math.abs(img[a + 2] - img[b + 2]);
      n += 3;
    }
    return sum / n;
  }

  window.__lw = {
    getState() {
      return {
        preset: state.draft.preset,
        name: state.draft.name,
        ends: state.draft.ends,
        picks: state.draft.picks,
        shafts: state.draft.shafts,
        treadles: state.draft.treadles,
        threading: state.draft.threading,
        tieup: state.draft.tieup,
        treadling: state.draft.treadling,
        warpColors: state.draft.warpColors,
        weftColors: state.draft.weftColors,
        drawdown: state.drawdown,
        warpUpRatio: state.warpUpRatio,
        weftUpRatio: state.weftUpRatio,
        maxFloat: state.floats.maxFloat,
        hazardCount: state.floats.hazardCount,
        floatCheck: state.floatCheck,
        zoom: state.zoom,
        viewMode: state.viewMode,
        thickness: state.draft.physics.thickness,
        sett: state.draft.physics.sett,
        twist: state.draft.physics.twist,
        lightAngle: state.draft.physics.lightAngle,
        playing: state.playing,
        wovenPicks: state.wovenPicks,
        sound: state.sound,
        bg: getComputedStyle(document.body).backgroundColor,
      };
    },
    loadPreset,
    setDimensions(dims) {
      Core.resizeDraft(state.draft, dims);
      refresh();
    },
    paintThreading(end, shaft) {
      Core.setThreading(state.draft, end, shaft);
      refresh();
    },
    toggleTieup(treadle, shaft) {
      Core.toggleTieup(state.draft, treadle, shaft);
      refresh();
    },
    paintTreadling(pick, treadle) {
      Core.setTreadling(state.draft, pick, treadle);
      refresh();
    },
    setWarpColor(i, hex) {
      state.draft.warpColors[i] = hex;
      refresh();
    },
    setWeftColor(i, hex) {
      state.draft.weftColors[i] = hex;
      refresh();
    },
    fillWarpStripe(a, b, ca, cb) {
      Core.fillStripe(state.draft.warpColors, state.draft.metallicWarp, a, b, ca, cb, false, false);
      refresh();
    },
    invert() {
      Core.invertWeave(state.draft);
      refresh();
    },
    flipH() {
      Core.flipHorizontal(state.draft);
      refresh();
    },
    flipV() {
      Core.flipVertical(state.draft);
      refresh();
    },
    shiftWarp(d) {
      Core.shiftWarp(state.draft, d);
      refresh();
    },
    randomize() {
      Core.randomJacquard(state.draft);
      refresh();
    },
    setFloatCheck(on) {
      state.floatCheck = !!on;
      refresh();
    },
    setPhysics(p) {
      Object.assign(state.draft.physics, p);
      refresh();
    },
    setZoom(z) {
      state.zoom = Math.max(1, Math.min(6, z));
      refresh();
    },
    setViewMode(mode) {
      state.viewMode = mode;
      refresh();
    },
    play: startWeave,
    pause: pauseWeave,
    setSound(on) {
      state.sound = !!on;
      syncInputs();
    },
    exportJson() {
      return JSON.stringify(Core.serializeDraft(state.draft));
    },
    importJson(text) {
      state.draft = Core.parseDraft(typeof text === "string" ? JSON.parse(text) : text);
      refresh();
    },
    makeSeamlessTile() {
      return Renderer.renderSeamlessTile(
        {
          ends: state.draft.ends,
          picks: state.draft.picks,
          drawdown: state.drawdown,
          warpColors: state.draft.warpColors,
          weftColors: state.draft.weftColors,
          metallicWarp: state.draft.metallicWarp,
          metallicWeft: state.draft.metallicWeft,
          thickness: state.draft.physics.thickness,
          sett: state.draft.physics.sett,
          twist: state.draft.physics.twist,
          lightAngle: state.draft.physics.lightAngle,
        },
        10
      );
    },
    seamDelta() {
      return edgeSeamDelta(this.makeSeamlessTile());
    },
    fabricVariance: sampleFabric,
    formulaCheck() {
      const d = state.draft;
      for (let r = 0; r < d.picks; r++) {
        const t = d.treadling[r];
        for (let c = 0; c < d.ends; c++) {
          let up = 0;
          for (let s = 0; s < d.shafts; s++) {
            if (d.tieup[t][s] && d.threading[s][c]) {
              up = 1;
              break;
            }
          }
          if (state.drawdown[r][c] !== up) return false;
        }
      }
      return true;
    },
    refresh,
  };

  bind();
  refresh();
})();
