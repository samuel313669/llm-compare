/* Wheels, curves, sliders, media bin */
(function (global) {
  "use strict";

  function $(id) { return document.getElementById(id); }

  function drawWheel(canvas, wheel) {
    const ctx = canvas.getContext("2d");
    const w = canvas.width, h = canvas.height;
    const cx = w / 2, cy = h / 2, R = w * 0.42;
    ctx.clearRect(0, 0, w, h);
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x - cx) / R, dy = (y - cy) / R;
        const rad = Math.hypot(dx, dy);
        const i = (y * w + x) * 4;
        if (rad > 1.02) { img.data[i + 3] = 0; continue; }
        let hue = Math.atan2(dy, dx) / (Math.PI * 2);
        if (hue < 0) hue += 1;
        const sat = Math.min(1, rad);
        const rgb = global.CineMath.hsv2rgb(hue, sat, rad > 0.92 ? 0.55 : 0.92);
        img.data[i] = rgb.r * 255;
        img.data[i + 1] = rgb.g * 255;
        img.data[i + 2] = rgb.b * 255;
        img.data[i + 3] = rad > 1 ? 0 : 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,.18)";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,.35)";
    ctx.fill();
    const px = cx + wheel.x * R;
    const py = cy + wheel.y * R;
    ctx.beginPath();
    ctx.arc(px, py, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#111";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#f0c27a";
    ctx.stroke();
  }

  function bindWheel(canvas, key, app) {
    let dragging = false;
    function pos(ev) {
      const r = canvas.getBoundingClientRect();
      const x = ((ev.clientX - r.left) / r.width) * 2 - 1;
      const y = ((ev.clientY - r.top) / r.height) * 2 - 1;
      const R = 0.84;
      let nx = x / R, ny = y / R;
      const m = Math.hypot(nx, ny);
      if (m > 1) { nx /= m; ny /= m; }
      app.state.grade[key].x = nx;
      app.state.grade[key].y = ny;
      app.state.grade.preset = null;
      app.syncUI();
    }
    canvas.addEventListener("pointerdown", function (ev) {
      dragging = true;
      canvas.setPointerCapture(ev.pointerId);
      pos(ev);
    });
    canvas.addEventListener("pointermove", function (ev) { if (dragging) pos(ev); });
    canvas.addEventListener("pointerup", function () { dragging = false; });
    canvas.addEventListener("dblclick", function () {
      app.state.grade[key].x = 0;
      app.state.grade[key].y = 0;
      app.state.grade[key].m = 0;
      app.state.grade.preset = null;
      app.syncUI();
    });
  }

  function drawCurves(canvas, grade, channel) {
    const ctx = canvas.getContext("2d");
    const w = canvas.width, h = canvas.height;
    ctx.fillStyle = "#0b0d12";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(255,255,255,.06)";
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo((w * i) / 4, 0); ctx.lineTo((w * i) / 4, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, (h * i) / 4); ctx.lineTo(w, (h * i) / 4); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,255,255,.18)";
    ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(w, 0); ctx.stroke();
    const lut = global.CineMath.buildCurveLUT(grade.curves[channel]);
    ctx.beginPath();
    const colors = { master: "#f0c27a", r: "#ef5b5b", g: "#4ade80", b: "#60a5fa" };
    ctx.strokeStyle = colors[channel] || "#f0c27a";
    ctx.lineWidth = 2;
    for (let i = 0; i < 256; i++) {
      const x = (i / 255) * (w - 1);
      const y = (1 - lut[i]) * (h - 1);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    const pts = grade.curves[channel];
    for (let i = 0; i < pts.length; i++) {
      ctx.beginPath();
      ctx.arc(pts[i].x * (w - 1), (1 - pts[i].y) * (h - 1), 5, 0, Math.PI * 2);
      ctx.fillStyle = "#111";
      ctx.fill();
      ctx.strokeStyle = colors[channel];
      ctx.stroke();
    }
  }

  function bindCurves(canvas, app) {
    let drag = -1;
    function local(ev) {
      const r = canvas.getBoundingClientRect();
      return {
        x: global.CineMath.clamp((ev.clientX - r.left) / r.width, 0, 1),
        y: global.CineMath.clamp(1 - (ev.clientY - r.top) / r.height, 0, 1)
      };
    }
    function hit(p) {
      const pts = app.state.grade.curves[app.state.curveChannel];
      let best = -1, bd = 0.045;
      for (let i = 0; i < pts.length; i++) {
        const d = Math.hypot(pts[i].x - p.x, pts[i].y - p.y);
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    }
    canvas.addEventListener("pointerdown", function (ev) {
      if (ev.button === 2) return;
      const p = local(ev);
      const pts = app.state.grade.curves[app.state.curveChannel];
      let i = hit(p);
      if (i < 0) {
        pts.push({ x: p.x, y: p.y });
        app.state.grade.curves[app.state.curveChannel] = global.CineMath.sortCurve(pts);
        i = hit(p);
      }
      drag = i;
      canvas.setPointerCapture(ev.pointerId);
      app.state.grade.preset = null;
      app.rebuildCurves();
      app.syncUI();
    });
    canvas.addEventListener("pointermove", function (ev) {
      if (drag < 0) return;
      const p = local(ev);
      const pts = app.state.grade.curves[app.state.curveChannel];
      if (!pts[drag]) return;
      if (drag === 0) pts[drag] = { x: 0, y: p.y };
      else if (drag === pts.length - 1) pts[drag] = { x: 1, y: p.y };
      else pts[drag] = { x: p.x, y: p.y };
      app.state.grade.curves[app.state.curveChannel] = global.CineMath.sortCurve(pts);
      drag = hit(p);
      app.state.grade.preset = null;
      app.rebuildCurves();
      app.syncUI();
    });
    canvas.addEventListener("pointerup", function () { drag = -1; });
    canvas.addEventListener("contextmenu", function (ev) {
      ev.preventDefault();
      const p = local(ev);
      const i = hit(p);
      const pts = app.state.grade.curves[app.state.curveChannel];
      if (i > 0 && i < pts.length - 1) {
        pts.splice(i, 1);
        app.state.grade.preset = null;
        app.rebuildCurves();
        app.syncUI();
      }
    });
    canvas.addEventListener("dblclick", function (ev) {
      const p = local(ev);
      const i = hit(p);
      const pts = app.state.grade.curves[app.state.curveChannel];
      if (i > 0 && i < pts.length - 1) {
        pts.splice(i, 1);
        app.rebuildCurves();
        app.syncUI();
      }
    });
  }

  function bindSlider(id, key, scale, app) {
    const el = $(id);
    el.addEventListener("input", function () {
      app.state.grade[key] = Number(el.value) / scale;
      app.state.grade.preset = null;
      app.syncUI();
    });
  }

  function fillMediaList(app) {
    const box = $("mediaList");
    box.innerHTML = "";
    global.CineScenes.list.forEach(function (sc) {
      const btn = document.createElement("button");
      btn.className = "scene" + (app.state.sceneId === sc.id && app.state.sourceKind === "proc" ? " on" : "");
      btn.dataset.scene = sc.id;
      const cv = document.createElement("canvas");
      cv.width = 144; cv.height = 84;
      global.CineScenes.draw(cv.getContext("2d"), sc.id, 1.2, 144, 84);
      const meta = document.createElement("div");
      meta.innerHTML = "<b>" + sc.name + "</b><span>" + sc.desc + "</span>";
      btn.appendChild(cv);
      btn.appendChild(meta);
      btn.addEventListener("click", function () { app.setScene(sc.id); });
      box.appendChild(btn);
    });
  }

  function bindUI(app) {
    bindWheel($("wheelLift"), "lift", app);
    bindWheel($("wheelGamma"), "gamma", app);
    bindWheel($("wheelGain"), "gain", app);
    bindCurves($("curveCanvas"), app);

    ["lift", "gamma", "gain"].forEach(function (k) {
      $(k + "Master").addEventListener("input", function () {
        app.state.grade[k].m = Number($(k + "Master").value) / 100;
        app.state.grade.preset = null;
        app.syncUI();
      });
    });

    bindSlider("exposure", "exposure", 100, app);
    bindSlider("contrast", "contrast", 100, app);
    bindSlider("highlights", "highlights", 100, app);
    bindSlider("shadows", "shadows", 100, app);
    bindSlider("temperature", "temperature", 100, app);
    bindSlider("tint", "tint", 100, app);
    bindSlider("saturation", "saturation", 100, app);
    bindSlider("vibrance", "vibrance", 100, app);
    bindSlider("vignette", "vignette", 100, app);
    bindSlider("grain", "grain", 100, app);
    $("letterbox").addEventListener("change", function () {
      app.state.grade.letterbox = $("letterbox").checked;
      app.state.grade.preset = null;
      app.syncUI();
    });

    $("sourceSeg").addEventListener("click", function (ev) {
      const b = ev.target.closest("button");
      if (b) app.setScene(b.dataset.scene);
    });
    $("scopeSeg").addEventListener("click", function (ev) {
      const b = ev.target.closest("button");
      if (b) app.setScopeLayout(b.dataset.scope);
    });
    $("curveSeg").addEventListener("click", function (ev) {
      const b = ev.target.closest("button");
      if (!b) return;
      app.state.curveChannel = b.dataset.curve;
      app.syncUI();
    });
    $("presetBar").addEventListener("click", function (ev) {
      const b = ev.target.closest("button");
      if (b) app.applyPreset(b.dataset.preset);
    });

    $("btnBypass").addEventListener("click", function () { app.setBypass(!app.state.bypass); });
    $("btnReset").addEventListener("click", function () { app.resetGrade(); });
    $("btnWipe").addEventListener("click", function () {
      app.state.wipeEnabled = !app.state.wipeEnabled;
      app.syncUI();
    });
    $("btnUpload").addEventListener("click", function () { $("fileInput").click(); });
    $("fileInput").addEventListener("change", function () {
      if ($("fileInput").files[0]) app.loadFile($("fileInput").files[0]);
    });
    $("btnCamera").addEventListener("click", function () { app.toggleCamera(); });
    $("btnExportCube").addEventListener("click", function () { app.exportCube(); });
    $("btnExportPNG").addEventListener("click", function () { app.exportPNG(); });
    $("btnExportWebM").addEventListener("click", function () { app.exportWebM(); });

    const drop = $("dropZone");
    ["dragenter", "dragover"].forEach(function (n) {
      drop.addEventListener(n, function (ev) { ev.preventDefault(); drop.classList.add("hot"); });
      $("viewer").addEventListener(n, function (ev) { ev.preventDefault(); });
    });
    ["dragleave", "drop"].forEach(function (n) {
      drop.addEventListener(n, function () { drop.classList.remove("hot"); });
    });
    drop.addEventListener("drop", function (ev) {
      ev.preventDefault();
      if (ev.dataTransfer.files[0]) app.loadFile(ev.dataTransfer.files[0]);
    });
    $("viewer").addEventListener("drop", function (ev) {
      ev.preventDefault();
      if (ev.dataTransfer.files[0]) app.loadFile(ev.dataTransfer.files[0]);
    });

    const wipe = $("wipeHandle");
    let wiping = false;
    function wipePos(ev) {
      const stage = $("viewerStage").getBoundingClientRect();
      const canvas = $("outCanvas").getBoundingClientRect();
      const x = global.CineMath.clamp((ev.clientX - canvas.left) / canvas.width, 0, 1);
      app.setWipe(x);
      wipe.style.left = (canvas.left - stage.left + x * canvas.width) + "px";
    }
    wipe.addEventListener("pointerdown", function (ev) {
      wiping = true; wipe.setPointerCapture(ev.pointerId); wipePos(ev);
    });
    wipe.addEventListener("pointermove", function (ev) { if (wiping) wipePos(ev); });
    wipe.addEventListener("pointerup", function () { wiping = false; });
    $("outCanvas").addEventListener("pointerdown", function (ev) {
      if (!app.state.wipeEnabled) return;
      wiping = true; wipePos(ev);
    });
    window.addEventListener("pointermove", function (ev) { if (wiping && app.state.wipeEnabled) wipePos(ev); });
    window.addEventListener("pointerup", function () { wiping = false; });

    fillMediaList(app);
  }

  function syncUI(app) {
    const g = app.state.grade;
    drawWheel($("wheelLift"), g.lift);
    drawWheel($("wheelGamma"), g.gamma);
    drawWheel($("wheelGain"), g.gain);
    $("liftMaster").value = Math.round(g.lift.m * 100);
    $("gammaMaster").value = Math.round(g.gamma.m * 100);
    $("gainMaster").value = Math.round(g.gain.m * 100);
    const map = {
      exposure: 100, contrast: 100, highlights: 100, shadows: 100,
      temperature: 100, tint: 100, saturation: 100, vibrance: 100,
      vignette: 100, grain: 100
    };
    Object.keys(map).forEach(function (k) {
      $(k).value = Math.round(g[k] * map[k]);
      $(k + "Out").textContent = Number(g[k]).toFixed(2);
    });
    $("letterbox").checked = !!g.letterbox;
    $("letterboxOut").textContent = g.letterbox ? "ON" : "OFF";
    drawCurves($("curveCanvas"), g, app.state.curveChannel);
    document.querySelectorAll("#curveSeg button").forEach(function (b) {
      b.classList.toggle("on", b.dataset.curve === app.state.curveChannel);
    });
    document.querySelectorAll("#presetBar button").forEach(function (b) {
      b.classList.toggle("on", b.dataset.preset === g.preset);
    });
    document.querySelectorAll("#sourceSeg button").forEach(function (b) {
      b.classList.toggle("on", app.state.sourceKind === "proc" && b.dataset.scene === app.state.sceneId);
    });
    document.querySelectorAll("#mediaList .scene").forEach(function (b) {
      b.classList.toggle("on", app.state.sourceKind === "proc" && b.dataset.scene === app.state.sceneId);
    });
    document.querySelectorAll("#scopeSeg button").forEach(function (b) {
      b.classList.toggle("on", b.dataset.scope === app.state.scopeLayout);
    });
    $("btnBypass").classList.toggle("on", app.state.bypass);
    $("btnWipe").classList.toggle("on", app.state.wipeEnabled);
    $("wipeHandle").classList.toggle("hidden", !app.state.wipeEnabled);
    $("gradeBadge").textContent = app.state.bypass ? "BYPASS" : (app.state.wipeEnabled ? "WIPE" : "GRADE");
    $("presetLabel").textContent = g.preset ? (global.CineMath.PRESETS[g.preset].name) : "Neutral";
    const scene = global.CineScenes.list.find(function (s) { return s.id === app.state.sceneId; });
    $("viewerTitle").textContent = app.state.sourceKind === "proc" ? scene.name
      : app.state.sourceKind === "camera" ? "本地摄像头"
      : app.state.sourceName || "外部素材";
    $("srcLabel").textContent = app.state.sourceKind.toUpperCase();
    $("pipeStatus").textContent = app.pipeline.useGL ? "WebGL" : "CPU";

    const grid = $("scopeGrid");
    grid.classList.toggle("single", app.state.scopeLayout !== "quad");
    grid.querySelectorAll(".scope-card").forEach(function (card) {
      const show = app.state.scopeLayout === "quad" || card.dataset.card === app.state.scopeLayout;
      card.classList.toggle("hidden", !show);
    });
  }

  global.CineUI = { bindUI: bindUI, syncUI: syncUI, fillMediaList: fillMediaList };
})(window);
