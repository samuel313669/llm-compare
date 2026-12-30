(function (global) {
  "use strict";
  const CF = global.CF;

  function $(id) { return document.getElementById(id); }

  CF.layoutPreview = function () {
    const viewer = $("viewer");
    const phone = $("phone");
    const size = CF.previewSize();
    const pad = 28;
    const maxW = Math.max(120, viewer.clientWidth - pad * 2);
    const maxH = Math.max(120, viewer.clientHeight - pad * 2);
    const scale = Math.min(maxW / size.w, maxH / size.h);
    phone.style.width = Math.round(size.w * scale) + "px";
    phone.style.height = Math.round(size.h * scale) + "px";
    const preview = $("previewCanvas");
    const overlay = $("overlayCanvas");
    preview.width = size.w;
    preview.height = size.h;
    overlay.width = size.w;
    overlay.height = size.h;
    CF.renderFrame(CF.state.currentTime);
  };

  CF.renderCueList = function () {
    const root = $("cueList");
    if (!root) return;
    const t = CF.state.currentTime;
    root.innerHTML = "";
    CF.state.cues.forEach(function (cue, idx) {
      const el = document.createElement("div");
      el.className = "cue" + (cue.id === CF.state.selectedId ? " on" : "");
      el.dataset.id = cue.id;
      const activeWord = CF.getWordAt ? CF.getWordAt(cue, t) : null;
      el.innerHTML =
        '<div class="cue-head"><span class="idx">' + (idx + 1) + "</span>" +
        '<input data-k="start" value="' + cue.start.toFixed(2) + '">' +
        '<input data-k="end" value="' + cue.end.toFixed(2) + '"></div>' +
        '<textarea data-k="zh"></textarea>' +
        '<textarea class="en" data-k="en"></textarea>' +
        '<div class="words"></div>';
      el.querySelector('[data-k="zh"]').value = cue.zh;
      el.querySelector('[data-k="en"]').value = cue.en;
      const words = el.querySelector(".words");
      (cue.words || []).forEach(function (w, wi) {
        const chip = document.createElement("button");
        chip.className = "chip" + (w.highlight ? " hl" : "") + (activeWord === w ? " now" : "");
        chip.textContent = w.text;
        chip.addEventListener("click", function (ev) {
          ev.stopPropagation();
          CF.toggleWordHighlight(cue, wi);
          CF.state.selectedId = cue.id;
          CF.renderCueList();
          CF.renderFrame(CF.state.currentTime);
        });
        words.appendChild(chip);
      });
      el.addEventListener("click", function () {
        CF.state.selectedId = cue.id;
        CF.renderCueList();
        CF.drawTimeline();
      });
      el.querySelectorAll("input").forEach(function (inp) {
        inp.addEventListener("change", function () {
          const v = parseFloat(inp.value);
          if (!isFinite(v)) return;
          if (inp.dataset.k === "start") CF.resizeCue(cue, "start", v, CF.state.duration);
          else CF.resizeCue(cue, "end", v, CF.state.duration);
          CF.renderCueList();
          CF.drawTimeline();
          CF.renderFrame(CF.state.currentTime);
        });
        inp.addEventListener("click", function (e) { e.stopPropagation(); });
      });
      el.querySelectorAll("textarea").forEach(function (ta) {
        ta.addEventListener("click", function (e) { e.stopPropagation(); });
        ta.addEventListener("change", function () {
          cue[ta.dataset.k] = ta.value;
          if (ta.dataset.k === "zh") {
            CF.applyHighlights(cue);
            CF.rebuildCueWords(cue);
          }
          CF.renderCueList();
          CF.drawTimeline();
          CF.renderFrame(CF.state.currentTime);
        });
      });
      root.appendChild(el);
    });
  };

  function bindStyle() {
    const map = [
      ["stSize", "fontSize", "stSizeVal", 1],
      ["stY", "posY", "stYVal", 0.01],
      ["stStroke", "stroke", "stStrokeVal", 1],
      ["stShadow", "shadow", "stShadowVal", 1]
    ];
    map.forEach(function (m) {
      $(m[0]).addEventListener("input", function () {
        CF.state.style[m[1]] = parseFloat(this.value) * m[3];
        $(m[2]).textContent = this.value;
        CF.renderFrame(CF.state.currentTime);
      });
    });
    $("stPrimary").addEventListener("input", function () {
      CF.state.style.primary = this.value;
      CF.renderFrame(CF.state.currentTime);
    });
    $("stHighlight").addEventListener("input", function () {
      CF.state.style.highlight = this.value;
      CF.renderFrame(CF.state.currentTime);
    });
    $("btnCapsule").addEventListener("click", function () {
      CF.state.style.capsule = !CF.state.style.capsule;
      this.classList.toggle("on", CF.state.style.capsule);
      CF.renderFrame(CF.state.currentTime);
    });
  }

  function readFile(file) {
    return new Promise(function (resolve, reject) {
      const r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = reject;
      r.readAsArrayBuffer(file);
    });
  }

  function readText(file) {
    return new Promise(function (resolve, reject) {
      const r = new FileReader();
      r.onload = function () { resolve(String(r.result || "")); };
      r.onerror = reject;
      r.readAsText(file);
    });
  }

  CF.ingestMediaFile = async function (file) {
    if (!file) return;
    const name = file.name || "media";
    const lower = name.toLowerCase();
    if (/\.(png|jpg|jpeg|webp|gif)$/.test(lower) || (file.type || "").indexOf("image/") === 0) {
      const url = URL.createObjectURL(file);
      const img = new Image();
      await new Promise(function (res, rej) { img.onload = res; img.onerror = rej; img.src = url; });
      CF.state.media = { kind: "image", name: name, image: img, videoEl: null };
      CF.renderFrame(CF.state.currentTime);
      return;
    }
    if (/\.(mp3|wav|ogg|m4a)$/.test(lower) || (file.type || "").indexOf("audio/") === 0) {
      const buf = await CF.decodeAudioFile(await readFile(file));
      CF.useBufferPlayback();
      CF.setBuffer(buf);
      CF.state.duration = buf.duration;
      CF.state.media = { kind: "demo", name: name, image: null, videoEl: null };
      CF.drawTimeline();
      CF.renderFrame(CF.state.currentTime);
      return;
    }
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.src = url;
    video.playsInline = true;
    video.preload = "auto";
    await new Promise(function (res, rej) {
      video.onloadedmetadata = res;
      video.onerror = rej;
    });
    CF.state.duration = video.duration || CF.state.duration;
    CF.state.media = { kind: "video", name: name, videoEl: video, image: null };
    try {
      const buf = await CF.decodeAudioFile(await readFile(file));
      CF.setBuffer(buf);
    } catch (err) {
      CF.analyzeMediaPeaksFallback(CF.state.duration);
    }
    CF.useMediaElement(video);
    CF.drawTimeline();
    CF.renderFrame(CF.state.currentTime);
  };

  CF.bindUI = function () {
    $("btnPlay").addEventListener("click", function () { CF.play(); });
    $("btnPause").addEventListener("click", function () { CF.pause(); });
    $("btnStop").addEventListener("click", function () { CF.pause(); CF.seek(0); });
    $("btnSplit").addEventListener("click", function () {
      const cue = CF.getCueAt(CF.state.cues, CF.state.currentTime) || CF.selectedCue();
      if (!cue) return;
      const parts = CF.splitCueAt(cue, CF.state.currentTime);
      if (!parts) return;
      const i = CF.state.cues.indexOf(cue);
      CF.state.cues.splice(i, 1, parts[0], parts[1]);
      CF.state.selectedId = parts[1].id;
      CF.renderCueList();
      CF.drawTimeline();
      CF.renderFrame(CF.state.currentTime);
    });
    $("btnMerge").addEventListener("click", function () {
      const cue = CF.selectedCue();
      if (!cue) return;
      const i = CF.state.cues.indexOf(cue);
      const next = CF.state.cues[i + 1];
      if (!next) return;
      const merged = CF.mergeCueWithNext(cue, next);
      CF.state.cues.splice(i, 2, merged);
      CF.state.selectedId = merged.id;
      CF.renderCueList();
      CF.drawTimeline();
      CF.renderFrame(CF.state.currentTime);
    });
    $("zoomRange").addEventListener("input", function () { CF.setZoom(parseFloat(this.value)); });
    $("btnSafeZone").addEventListener("click", function () {
      CF.setSafeZone(!CF.state.safeZone);
    });
    document.querySelectorAll("#aspectSeg button").forEach(function (btn) {
      btn.addEventListener("click", function () { CF.setAspect(btn.dataset.aspect); });
    });
    document.querySelectorAll("#tplList .tpl").forEach(function (btn) {
      btn.addEventListener("click", function () { CF.setTemplate(btn.dataset.tpl); });
    });
    $("btnImportSrt").addEventListener("click", function () { $("fileSrt").click(); });
    $("btnImportVtt").addEventListener("click", function () { $("fileVtt").click(); });
    $("fileSrt").addEventListener("change", async function () {
      const f = this.files && this.files[0];
      if (!f) return;
      CF.setCues(CF.parseSRT(await readText(f)));
      this.value = "";
    });
    $("fileVtt").addEventListener("change", async function () {
      const f = this.files && this.files[0];
      if (!f) return;
      CF.setCues(CF.parseVTT(await readText(f)));
      this.value = "";
    });
    $("btnExportSrt").addEventListener("click", function () { CF.exportSRTFile(); });
    $("btnExportVtt").addEventListener("click", function () { CF.exportVTTFile(); });
    $("btnExportPng").addEventListener("click", function () { CF.exportPNG(); });
    $("btnExportAlpha").addEventListener("click", function () { CF.exportTransparent(); });
    $("btnExportWebm").addEventListener("click", function () { CF.exportWebM(); });
    $("btnCloseExport").addEventListener("click", function () { $("exportModal").classList.remove("show"); });
    $("btnUploadMedia").addEventListener("click", function () { $("fileMedia").click(); });
    $("fileMedia").addEventListener("change", function () {
      const f = this.files && this.files[0];
      CF.ingestMediaFile(f);
      this.value = "";
    });
    $("btnReloadDemo").addEventListener("click", function () { CF.loadDemo(); });
    const drop = $("dropZone");
    ["dragenter", "dragover"].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("drag"); });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("drag"); });
    });
    drop.addEventListener("drop", function (e) {
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      CF.ingestMediaFile(f);
    });
    drop.addEventListener("click", function () { $("fileMedia").click(); });
    bindStyle();
  };

  CF.setTemplate = function (id) {
    CF.state.template = id;
    document.querySelectorAll("#tplList .tpl").forEach(function (btn) {
      btn.classList.toggle("on", btn.dataset.tpl === id);
    });
    CF.renderFrame(CF.state.currentTime);
  };

  CF.setAspect = function (aspect) {
    CF.state.aspect = aspect;
    document.querySelectorAll("#aspectSeg button").forEach(function (btn) {
      btn.classList.toggle("on", btn.dataset.aspect === aspect);
    });
    CF.layoutPreview();
  };

  CF.setSafeZone = function (on) {
    CF.state.safeZone = !!on;
    $("btnSafeZone").classList.toggle("on", CF.state.safeZone);
    CF.renderFrame(CF.state.currentTime);
  };

  CF.setStyle = function (partial) {
    Object.assign(CF.state.style, partial || {});
    CF.renderFrame(CF.state.currentTime);
  };

  CF.updateHud = function () {
    const t = CF.state.currentTime;
    $("hudTime").textContent = CF.formatClock(t);
    $("timeLabel").textContent = CF.formatClock(t) + " / " + CF.formatClock(CF.state.duration);
    const cue = CF.getCueAt(CF.state.cues, t);
    $("hudCue").textContent = cue ? cue.zh : "—";
    $("btnPlay").classList.toggle("on", CF.state.playing);
  };
})(window);
