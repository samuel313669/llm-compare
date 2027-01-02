/* DataMotion Studio · application shell */
(function () {
  const DM = window.DM;
  const canvas = document.getElementById("stage");
  const ctx = canvas.getContext("2d", { alpha: false });
  const $ = (id) => document.getElementById(id);

  const state = {
    playing: true,
    time: 0,
    duration: 18,
    fps: 30,
    speed: 1,
    loop: true,
    template: "line-race",
    theme: "deep-space",
    aspect: "16:9",
    easing: "cubic",
    muted: false,
    volume: 0.72,
    format: "csv",
    selectedMarker: null,
    lastTs: 0,
    dataByTemplate: {},
    markersByTemplate: {},
  };

  let lastEnv = null;
  let storyMap = null;
  let exporting = false;

  function template() {
    return DM.templates[state.template];
  }

  function cloneMarkers(src) {
    return JSON.parse(JSON.stringify(src || DM.defaultMarkers(state.duration)));
  }

  function ensureData() {
    const tpl = template();
    if (!state.dataByTemplate[state.template]) {
      state.dataByTemplate[state.template] = tpl.clone(tpl.defaultData);
    }
    if (!state.markersByTemplate[state.template]) {
      const marks = cloneMarkers(tpl.markers || DM.defaultMarkers(state.duration));
      state.markersByTemplate[state.template] = marks;
    }
    return state.dataByTemplate[state.template];
  }

  function markers() {
    ensureData();
    return state.markersByTemplate[state.template];
  }

  function canvasSize() {
    return state.aspect === "9:16" ? { w: 1080, h: 1920 } : { w: 1920, h: 1080 };
  }

  function resizeCanvas() {
    const { w, h } = canvasSize();
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    $("stageSpec").textContent = `${w} × ${h} · ${state.fps} fps`;
    fitCanvas();
  }

  function fitCanvas() {
    const frame = document.querySelector(".stage-frame");
    if (!frame) return;
    const fw = Math.max(40, frame.clientWidth - 8);
    const fh = Math.max(40, frame.clientHeight - 8);
    const aspect = canvas.width / canvas.height;
    let dw = fw;
    let dh = fw / aspect;
    if (dh > fh) {
      dh = fh;
      dw = fh * aspect;
    }
    canvas.style.width = `${Math.floor(dw)}px`;
    canvas.style.height = `${Math.floor(dh)}px`;
  }

  function introOutroBounds() {
    const m = markers();
    const intro = (m.titles || []).find((x) => x.kind === "title");
    const outro = (m.titles || []).find((x) => x.kind === "outro");
    const introEnd = intro ? intro.start + intro.duration : 2.2;
    const outroStart = outro ? outro.start : Math.max(introEnd + 1, state.duration - 2.4);
    return { introEnd, outroStart };
  }

  function rebuildStoryMap() {
    storyMap = DM.buildStoryMap(state.duration, markers().milestones || []);
  }

  function makeEnv(t) {
    const data = ensureData();
    const size = canvasSize();
    const theme = DM.THEMES[state.theme] || DM.THEMES["deep-space"];
    const { introEnd, outroStart } = introOutroBounds();
    if (!storyMap || storyMap.duration !== state.duration) rebuildStoryMap();
    const progress = DM.storyProgress(storyMap, t, introEnd, outroStart);
    return {
      t,
      duration: state.duration,
      progress,
      width: size.w,
      height: size.h,
      portrait: state.aspect === "9:16",
      theme,
      font: '"Segoe UI","Microsoft YaHei UI","Microsoft YaHei",sans-serif',
      easing: state.easing,
      beat: DM.beatPulse(t, 120),
      data,
      markers: markers(),
      template: state.template,
    };
  }

  function renderFrame(t) {
    const tt = DM.clamp(t, 0, state.duration);
    state.time = tt;
    resizeCanvas();
    const env = makeEnv(tt);
    DM.drawBackground(ctx, env);
    ctx.save();
    const previewAnchors = template().render(ctx, env) || {};
    ctx.restore();

    const camera = DM.computeCamera(env, previewAnchors);
    DM.drawBackground(ctx, env);
    ctx.save();
    DM.applyCamera(ctx, env, camera);
    const chartEnv = { ...env, chartOnly: true };
    const anchors = template().render(ctx, chartEnv) || {};
    ctx.restore();
    DM.dimScene(ctx, env, camera);
    template().render(ctx, { ...env, hudOnly: true });
    DM.drawCallouts(ctx, env, anchors);
    (env.markers.titles || []).forEach((card) => DM.drawTitleCard(ctx, env, card, card.kind));
    const wm = ((env.markers.titles || [])[0] || {}).watermark || "DATAMOTION";
    DM.drawWatermark(ctx, env, wm);
    DM.drawProgressBar(ctx, env);

    lastEnv = { ...env, camera, anchors, focusWeight: camera.weight };
    syncChrome();
    if (DM.audio && DM.audio.onFrame) DM.audio.onFrame(lastEnv, state);
    return lastEnv;
  }

  function formatTime(t) {
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return `${String(m).padStart(2, "0")}:${s.toFixed(2).padStart(5, "0")}`;
  }

  function syncChrome() {
    $("timecode").textContent = `${formatTime(state.time)} / ${formatTime(state.duration)}`;
    $("playBtn").textContent = state.playing ? "❚❚" : "▶";
    const x = (state.time / state.duration) * $("timeline").clientWidth;
    $("playhead").style.left = `${x}px`;
    $("stageCaption").textContent = template().caption || template().name;
    document.body.dataset.theme = state.theme;
  }

  function seek(t) {
    renderFrame(t);
  }

  function play() {
    state.playing = true;
    state.lastTs = 0;
    if (DM.audio && DM.audio.resume) DM.audio.resume(state);
  }

  function pause() {
    state.playing = false;
    if (DM.audio && DM.audio.pause) DM.audio.pause();
  }

  function tick(ts) {
    if (!state.lastTs) state.lastTs = ts;
    const dt = Math.min(0.05, (ts - state.lastTs) / 1000);
    state.lastTs = ts;
    if (state.playing && !exporting && !state.exporting) {
      let next = state.time + dt * state.speed;
      if (next >= state.duration) {
        if (state.loop) next = next % state.duration;
        else {
          next = state.duration;
          state.playing = false;
        }
      }
      renderFrame(next);
    }
    requestAnimationFrame(tick);
  }

  function setAspect(aspect) {
    state.aspect = aspect === "9:16" ? "9:16" : "16:9";
    document.querySelectorAll("#aspectSwitch .chip").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.aspect === state.aspect);
    });
    renderFrame(state.time);
  }

  function setTheme(theme) {
    if (!DM.THEMES[theme]) return;
    state.theme = theme;
    $("themeSelect").value = theme;
    renderFrame(state.time);
  }

  function setTemplate(id) {
    if (!DM.templates[id]) return;
    state.template = id;
    document.querySelectorAll("#templateSwitch .chip").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.template === id);
    });
    rebuildStoryMap();
    fillEditor();
    ensureScaleSwitch();
    renderTimeline();
    renderFrame(0);
    if (state.playing) play();
  }

  function fillEditor() {
    const ed = $("dataEditor");
    if (!ed || $("dataSide").hidden) return;
    const tpl = template();
    const data = ensureData();
    ed.value = state.format === "json" ? tpl.toJSON(data) : tpl.toCSV(data);
    $("dataError").textContent = "";
  }

  function applyEditor() {
    const tpl = template();
    const text = $("dataEditor").value;
    try {
      const data = state.format === "json" ? tpl.fromJSON(text) : tpl.fromCSV(text);
      state.dataByTemplate[state.template] = data;
      $("dataError").textContent = "";
      renderFrame(state.time);
      return true;
    } catch (err) {
      $("dataError").textContent = err.message || String(err);
      return false;
    }
  }

  function resetData() {
    const tpl = template();
    state.dataByTemplate[state.template] = tpl.clone(tpl.defaultData);
    fillEditor();
    renderFrame(state.time);
  }

  function renderRuler() {
    const ruler = $("ruler");
    ruler.innerHTML = "";
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const tickEl = document.createElement("div");
      tickEl.className = "tick";
      tickEl.style.left = `${(i / steps) * 100}%`;
      tickEl.textContent = formatTime((state.duration * i) / steps).slice(0, 5);
      ruler.appendChild(tickEl);
    }
  }

  function markerList() {
    const m = markers();
    return [
      ...(m.titles || []).map((x) => ({ ...x, track: "title", label: x.kind === "outro" ? "片尾" : "片头" })),
      ...(m.focus || []).map((x) => ({ ...x, track: "focus", kind: "focus", label: "运镜" })),
      ...(m.milestones || []).map((x) => ({ ...x, track: "milestone", kind: "milestone", label: "事件" })),
    ];
  }

  function renderTimeline() {
    renderRuler();
    document.querySelectorAll(".marker").forEach((n) => n.remove());
    const width = $("tracks").clientWidth || 1;
    markerList().forEach((mk) => {
      const el = document.createElement("div");
      el.className = `marker ${mk.kind}${state.selectedMarker === mk.id ? " selected" : ""}`;
      el.dataset.id = mk.id;
      el.dataset.kind = mk.kind;
      el.style.left = `${(mk.start / state.duration) * width}px`;
      el.style.width = `${Math.max(18, (mk.duration / state.duration) * width)}px`;
      el.textContent = mk.label;
      const track = document.querySelector(`.track[data-track="${mk.track}"]`);
      if (track) track.appendChild(el);
    });
    const audioTrack = document.querySelector('.track[data-track="audio"]');
    if (audioTrack) {
      const beats = Math.floor(state.duration * 2);
      for (let i = 0; i <= beats; i++) {
        const pip = document.createElement("div");
        pip.className = "beat-pip";
        pip.style.left = `${((i * 0.5) / state.duration) * width}px`;
        pip.style.width = "6px";
        pip.style.opacity = i % 4 === 0 ? "0.95" : "0.35";
        pip.title = "节拍";
        audioTrack.appendChild(pip);
      }
    }
  }

  function bindTimeline() {
    const timeline = $("timeline");
    let dragging = null;

    function timeFromEvent(ev) {
      const rect = timeline.getBoundingClientRect();
      return DM.clamp(((ev.clientX - rect.left) / rect.width) * state.duration, 0, state.duration);
    }

    timeline.addEventListener("pointerdown", (ev) => {
      const markerEl = ev.target.closest(".marker");
      if (markerEl && !$("inspector").hidden) {
        dragging = { type: "marker", id: markerEl.dataset.id, kind: markerEl.dataset.kind, dx: ev.clientX };
        state.selectedMarker = markerEl.dataset.id;
        renderTimeline();
        fillInspector();
        try { markerEl.setPointerCapture(ev.pointerId); } catch (err) {}
        return;
      }
      dragging = { type: "playhead" };
      pause();
      seek(timeFromEvent(ev));
      try { timeline.setPointerCapture(ev.pointerId); } catch (err) {}
    });
    timeline.addEventListener("pointermove", (ev) => {
      if (!dragging) return;
      if (dragging.type === "playhead") seek(timeFromEvent(ev));
      else if (dragging.type === "marker") {
        const dt = ((ev.clientX - dragging.dx) / timeline.clientWidth) * state.duration;
        dragging.dx = ev.clientX;
        nudgeMarker(dragging.id, dragging.kind, dt);
      }
    });
    timeline.addEventListener("pointerup", () => {
      dragging = null;
    });
  }

  function findMarker(id, kind) {
    const m = markers();
    const bags = kind === "focus" ? m.focus : kind === "milestone" ? m.milestones : m.titles;
    return (bags || []).find((x) => x.id === id);
  }

  function nudgeMarker(id, kind, dt) {
    const mk = findMarker(id, kind);
    if (!mk) return;
    mk.start = DM.clamp(mk.start + dt, 0, Math.max(0, state.duration - mk.duration));
    rebuildStoryMap();
    renderTimeline();
    renderFrame(state.time);
  }

  function fillInspector() {
    const box = $("inspector");
    if (!box.classList.contains("show") && box.hidden) return;
    const mk = markerList().find((x) => x.id === state.selectedMarker);
    if (!mk) {
      box.innerHTML = "";
      return;
    }
    box.innerHTML = `
      <label>开始<input data-k="start" type="number" step="0.1" value="${mk.start.toFixed(2)}"></label>
      <label>时长<input data-k="duration" type="number" step="0.1" value="${mk.duration.toFixed(2)}"></label>
      <label>主标题<input data-k="heading" type="text" value="${mk.heading || mk.title || ""}"></label>
      <label>副标题 / 解说<input data-k="sub" type="text" value="${mk.sub || mk.body || ""}"></label>
      <label>目标<input data-k="target" type="text" value="${mk.target || "leader"}"></label>
      <label>水印<input data-k="watermark" type="text" value="${mk.watermark || "DATAMOTION"}"></label>
    `;
    box.querySelectorAll("input").forEach((inp) => {
      inp.addEventListener("change", () => {
        const live = findMarker(mk.id, mk.kind);
        if (!live) return;
        const k = inp.dataset.k;
        if (k === "start" || k === "duration") live[k] = Number(inp.value);
        else if (k === "heading") {
          if (live.heading != null || live.kind === "title" || live.kind === "outro") live.heading = inp.value;
          else live.title = inp.value;
        } else if (k === "sub") {
          if (live.sub != null || live.kind === "title" || live.kind === "outro") live.sub = inp.value;
          else live.body = inp.value;
        } else live[k] = inp.value;
        rebuildStoryMap();
        renderTimeline();
        renderFrame(state.time);
      });
    });
  }

  function ensureScaleSwitch() {
    let box = document.getElementById("scaleSwitch");
    if (state.template !== "bubble") {
      if (box) box.hidden = true;
      return;
    }
    if (!box) {
      box = document.createElement("div");
      box.id = "scaleSwitch";
      box.className = "top-group";
      box.innerHTML = `
        <button class="chip active" data-scale="log" type="button">对数坐标</button>
        <button class="chip" data-scale="linear" type="button">线性坐标</button>
      `;
      $("aspectSwitch").before(box);
      box.querySelectorAll(".chip").forEach((btn) => {
        btn.addEventListener("click", () => {
          const data = ensureData();
          data.scale = btn.dataset.scale;
          box.querySelectorAll(".chip").forEach((b) => b.classList.toggle("active", b === btn));
          fillEditor();
          renderFrame(state.time);
        });
      });
    }
    box.hidden = false;
    const scale = ensureData().scale === "linear" ? "linear" : "log";
    box.querySelectorAll(".chip").forEach((b) => b.classList.toggle("active", b.dataset.scale === scale));
  }

  function unlockFeatures() {
    if (DM.templates.bubble && DM.templates.sankey && DM.templates.treemap) {
      const sw = $("templateSwitch");
      sw.hidden = false;
      sw.innerHTML = "";
      ["line-race", "bubble", "sankey", "treemap"].forEach((id) => {
        const btn = document.createElement("button");
        btn.className = "chip" + (id === state.template ? " active" : "");
        btn.dataset.template = id;
        btn.type = "button";
        btn.textContent = DM.templates[id].name;
        btn.addEventListener("click", () => setTemplate(id));
        sw.appendChild(btn);
      });
      $("dataSide").hidden = false;
      fillEditor();
      ensureScaleSwitch();
    }
    if (DM.audio) {
      $("easingSelect").hidden = false;
      $("durationWrap").hidden = false;
      $("muteBtn").hidden = false;
      $("volumeInput").hidden = false;
      $("inspector").classList.add("show");
      $("inspector").hidden = false;
      document.querySelector(".app").style.gridTemplateRows = "64px 1fr 228px";
    }
    if (DM.exporter) $("exportBtn").hidden = false;
  }

  function bindUI() {
    $("playBtn").addEventListener("click", () => (state.playing ? pause() : play()));
    $("prevFrameBtn").addEventListener("click", () => {
      pause();
      seek(state.time - 1 / state.fps);
    });
    $("nextFrameBtn").addEventListener("click", () => {
      pause();
      seek(state.time + 1 / state.fps);
    });
    $("loopBtn").addEventListener("click", () => {
      state.loop = !state.loop;
      $("loopBtn").classList.toggle("active", state.loop);
    });
    $("speedSelect").addEventListener("change", (e) => {
      state.speed = Number(e.target.value);
    });
    $("themeSelect").addEventListener("change", (e) => setTheme(e.target.value));
    document.querySelectorAll("#aspectSwitch .chip").forEach((btn) => {
      btn.addEventListener("click", () => setAspect(btn.dataset.aspect));
    });
    $("easingSelect").addEventListener("change", (e) => {
      state.easing = e.target.value;
      renderFrame(state.time);
    });
    $("durationInput").addEventListener("change", (e) => {
      const d = DM.clamp(Number(e.target.value) || 18, 6, 36);
      state.duration = d;
      e.target.value = String(d);
      const m = markers();
      const outro = (m.titles || []).find((x) => x.kind === "outro");
      if (outro) {
        outro.duration = 2.4;
        outro.start = Math.max(0, d - 2.4);
      }
      if (state.time > d) state.time = d;
      rebuildStoryMap();
      renderTimeline();
      renderFrame(state.time);
    });
    $("muteBtn").addEventListener("click", () => {
      state.muted = !state.muted;
      $("muteBtn").textContent = state.muted ? "静音" : "声音开";
      if (DM.audio && DM.audio.setMuted) DM.audio.setMuted(state.muted);
    });
    $("volumeInput").addEventListener("input", (e) => {
      state.volume = Number(e.target.value);
      if (DM.audio && DM.audio.setVolume) DM.audio.setVolume(state.volume);
    });
    document.querySelectorAll("#dataSide .tabs .chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.format = btn.dataset.format;
        document.querySelectorAll("#dataSide .tabs .chip").forEach((b) => b.classList.toggle("active", b === btn));
        fillEditor();
      });
    });
    $("applyDataBtn").addEventListener("click", applyEditor);
    $("resetDataBtn").addEventListener("click", resetData);
    $("exportBtn").addEventListener("click", () => {
      if (DM.exporter && DM.exporter.open) DM.exporter.open();
    });
    window.addEventListener("keydown", (ev) => {
      if (ev.code === "Space") {
        ev.preventDefault();
        state.playing ? pause() : play();
      } else if (ev.code === "ArrowLeft") {
        pause();
        seek(state.time - 1 / state.fps);
      } else if (ev.code === "ArrowRight") {
        pause();
        seek(state.time + 1 / state.fps);
      } else if (ev.key === "m" || ev.key === "M") {
        $("muteBtn").click();
      }
    });
    window.addEventListener("pointerdown", () => {
      if (DM.audio && DM.audio.unlock) DM.audio.unlock(state);
    }, { once: false });
    window.addEventListener("resize", () => {
      fitCanvas();
      renderTimeline();
    });
    bindTimeline();
  }

  function boot() {
    ensureData();
    rebuildStoryMap();
    bindUI();
    unlockFeatures();
    renderTimeline();
    renderFrame(0);
    play();
    requestAnimationFrame(tick);
  }

  const api = {
    state,
    renderFrame,
    seek,
    play,
    pause,
    setTemplate,
    setTheme,
    setAspect,
    applyEditor,
    resetData,
    getLastEnv: () => lastEnv,
    getWorkspace: () => ({
      data: ensureData(),
      markers: markers(),
      template: state.template,
    }),
    getCanvas: () => canvas,
    exportVideo: () => (DM.exporter ? DM.exporter.start() : Promise.resolve(null)),
    canvasStats() {
      const { width, height } = canvas;
      const sample = ctx.getImageData(0, 0, width, height).data;
      const colors = new Set();
      let nonBlank = 0;
      for (let i = 0; i < sample.length; i += 16) {
        const r = sample[i], g = sample[i + 1], b = sample[i + 2];
        if (r + g + b > 18) nonBlank++;
        colors.add((r << 16) | (g << 8) | b);
      }
      return { nonBlank, colors: colors.size, width, height };
    },
  };

  window.DataMotion = api;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
