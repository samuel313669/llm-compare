/* CineGrade Studio application */
(function (global) {
  "use strict";

  const W = 1280, H = 720;

  function downloadBlob(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  function toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.style.display = "block";
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.style.display = "none"; }, 2200);
  }

  const app = {
    state: {
      sceneId: "rain",
      sourceKind: "proc",
      sourceName: "",
      imageEl: null,
      videoEl: null,
      grade: global.CineMath.defaultGrade(),
      curveLUTs: null,
      bypass: false,
      wipe: 0.5,
      wipeEnabled: false,
      scopeLayout: "quad",
      curveChannel: "master",
      cameraStream: null
    },
    pipeline: null,
    lastScopeStats: null,
    fps: 0
  };

  app.rebuildCurves = function () {
    app.state.curveLUTs = global.CineMath.buildAllLUTs(app.state.grade);
  };

  app.syncUI = function () {
    global.CineUI.syncUI(app);
  };

  app.setScene = function (id) {
    app.stopCamera();
    app.state.sceneId = id;
    app.state.sourceKind = "proc";
    app.state.sourceName = "";
    app.syncUI();
  };

  app.setGrade = function (partial) {
    Object.keys(partial || {}).forEach(function (k) {
      app.state.grade[k] = partial[k];
    });
    app.rebuildCurves();
    app.syncUI();
  };

  app.getGrade = function () { return global.CineMath.cloneGrade(app.state.grade); };

  app.applyPreset = function (id) {
    app.state.grade = global.CineMath.applyPreset(app.state.grade, id);
    app.rebuildCurves();
    app.syncUI();
  };

  app.resetGrade = function () {
    app.state.grade = global.CineMath.defaultGrade();
    app.state.bypass = false;
    app.state.wipeEnabled = false;
    app.state.wipe = 0.5;
    app.rebuildCurves();
    app.syncUI();
  };

  app.setBypass = function (v) {
    app.state.bypass = !!v;
    app.syncUI();
  };

  app.setWipe = function (x) {
    app.state.wipe = global.CineMath.clamp(x, 0, 1);
    app.state.wipeEnabled = true;
    app.syncUI();
  };

  app.setLetterbox = function (v) {
    app.state.grade.letterbox = !!v;
    app.syncUI();
  };

  app.setScopeLayout = function (mode) {
    app.state.scopeLayout = mode;
    app.syncUI();
  };

  app.gradePixel = function (r, g, b) {
    return global.CineMath.gradeRGB(r, g, b, app.state.grade, app.state.curveLUTs);
  };

  app.sampleOutput = function () {
    return app.pipeline.sampleScopes();
  };

  app.getScopeStats = function () {
    return app.lastScopeStats;
  };

  app.getViewerStats = function () {
    const img = app.pipeline.sampleScopes();
    return global.CineScopes.analyze(img);
  };

  app.exportCubeText = function (size) {
    return global.CineMath.generateCube(app.state.grade, size || Number(document.getElementById("lutSize").value) || 17);
  };

  app.exportCube = function () {
    const size = Number(document.getElementById("lutSize").value) || 17;
    const text = app.exportCubeText(size);
    downloadBlob(new Blob([text], { type: "text/plain" }), "CineGrade_" + size + ".cube");
    toast("已导出 " + size + "³ .cube LUT");
  };

  app.snapshotCanvas = function () {
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    c.getContext("2d").drawImage(document.getElementById("outCanvas"), 0, 0);
    return c;
  };

  app.exportPNG = function () {
    app.snapshotCanvas().toBlob(function (blob) {
      downloadBlob(blob, "CineGrade_still.png");
      toast("已导出 PNG 快照");
    });
  };

  app.exportWebM = function () {
    const canvas = document.getElementById("outCanvas");
    if (!canvas.captureStream || typeof MediaRecorder === "undefined") {
      toast("当前浏览器不支持 WebM 导出");
      return;
    }
    const stream = canvas.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm" });
    const chunks = [];
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = function () {
      downloadBlob(new Blob(chunks, { type: "video/webm" }), "CineGrade_5s.webm");
      toast("已导出 5 秒 WebM");
    };
    rec.start();
    toast("正在录制 5 秒样片…");
    setTimeout(function () { rec.stop(); stream.getTracks().forEach(function (t) { t.stop(); }); }, 5000);
  };

  app.loadImageBitmap = function (img) {
    app.stopCamera();
    app.state.imageEl = img;
    app.state.sourceKind = "image";
    app.state.sourceName = "本地图片";
    app.syncUI();
  };

  app.loadFile = function (file) {
    const url = URL.createObjectURL(file);
    if (file.type.indexOf("image/") === 0) {
      const img = new Image();
      img.onload = function () { app.loadImageBitmap(img); };
      img.src = url;
    } else if (file.type.indexOf("video/") === 0 || /\.(mp4|webm)$/i.test(file.name)) {
      const v = document.getElementById("mediaVideo");
      app.stopCamera();
      v.src = url;
      v.muted = true;
      v.loop = true;
      v.play().catch(function () {});
      app.state.videoEl = v;
      app.state.sourceKind = "video";
      app.state.sourceName = file.name;
      app.syncUI();
    } else {
      toast("仅支持图片或 mp4/webm");
    }
  };

  app.stopCamera = function () {
    if (app.state.cameraStream) {
      app.state.cameraStream.getTracks().forEach(function (t) { t.stop(); });
      app.state.cameraStream = null;
    }
  };

  app.toggleCamera = function () {
    if (app.state.sourceKind === "camera") {
      app.stopCamera();
      app.setScene(app.state.sceneId);
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast("浏览器不支持摄像头");
      return;
    }
    navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: false }).then(function (stream) {
      const v = document.getElementById("mediaVideo");
      v.srcObject = stream;
      v.muted = true;
      v.play().catch(function () {});
      app.state.cameraStream = stream;
      app.state.videoEl = v;
      app.state.sourceKind = "camera";
      app.syncUI();
    }).catch(function () {
      toast("无法打开摄像头");
    });
  };

  function drawScopes() {
    const img = app.pipeline.sampleScopes();
    app.lastScopeStats = global.CineScopes.analyze(img);
    const layout = app.state.scopeLayout;
    if (layout === "quad" || layout === "parade") global.CineScopes.drawParade(document.getElementById("scopeParade"), img);
    if (layout === "quad" || layout === "wave") global.CineScopes.drawWaveform(document.getElementById("scopeWave"), img);
    if (layout === "quad" || layout === "vector") global.CineScopes.drawVectorscope(document.getElementById("scopeVector"), img);
    if (layout === "quad" || layout === "hist") global.CineScopes.drawHistogram(document.getElementById("scopeHist"), img);
  }

  function placeWipe() {
    if (!app.state.wipeEnabled) return;
    const stage = document.getElementById("viewerStage").getBoundingClientRect();
    const canvas = document.getElementById("outCanvas").getBoundingClientRect();
    const wipe = document.getElementById("wipeHandle");
    wipe.style.left = (canvas.left - stage.left + app.state.wipe * canvas.width) + "px";
    wipe.style.top = (canvas.top - stage.top) + "px";
    wipe.style.height = canvas.height + "px";
    wipe.style.bottom = "auto";
  }

  let last = performance.now();
  let frames = 0, fpsT = last;
  function loop(now) {
    try {
      const t = now / 1000;
      app.pipeline.render(app.state, t);
      drawScopes();
      placeWipe();
      frames++;
      if (now - fpsT > 500) {
        app.fps = Math.round(frames * 1000 / (now - fpsT));
        document.getElementById("fpsLabel").textContent = app.fps + " fps";
        frames = 0; fpsT = now;
      }
      last = now;
    } catch (err) {
      console.error(err);
    }
    requestAnimationFrame(loop);
  }

  function boot() {
    const src = document.getElementById("srcCanvas");
    const out = document.getElementById("outCanvas");
    app.pipeline = new global.CinePipeline(src, out);
    app.pipeline.resize(W, H);
    app.rebuildCurves();
    global.CineUI.bindUI(app);
    app.syncUI();
    requestAnimationFrame(loop);

    global.CineGrade = {
      state: app.state,
      setScene: app.setScene,
      getScene: function () { return app.state.sceneId; },
      setGrade: app.setGrade,
      getGrade: app.getGrade,
      applyPreset: app.applyPreset,
      resetGrade: app.resetGrade,
      setBypass: app.setBypass,
      setWipe: app.setWipe,
      setLetterbox: app.setLetterbox,
      setScopeLayout: app.setScopeLayout,
      gradePixel: app.gradePixel,
      sampleOutput: app.sampleOutput,
      getScopeStats: app.getScopeStats,
      getViewerStats: app.getViewerStats,
      exportCubeText: app.exportCubeText,
      exportPNG: app.exportPNG,
      loadImageBitmap: app.loadImageBitmap,
      loadFile: app.loadFile,
      pipeline: app.pipeline
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window);
