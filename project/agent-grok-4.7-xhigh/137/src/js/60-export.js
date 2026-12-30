(function (global) {
  "use strict";
  const CF = global.CF;

  function pickMime() {
    const types = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm"
    ];
    for (let i = 0; i < types.length; i++) {
      if (window.MediaRecorder && MediaRecorder.isTypeSupported(types[i])) return types[i];
    }
    return "video/webm";
  }

  CF.exportPNG = function (opts) {
    opts = opts || {};
    CF.renderFrame(CF.state.currentTime, { overlay: false });
    const canvas = document.getElementById("previewCanvas");
    return new Promise(function (resolve) {
      canvas.toBlob(function (blob) {
        if (!opts.silent) CF.downloadBlob(blob, "captionflow-cover.png");
        resolve(blob);
      }, "image/png");
    });
  };

  CF.exportTransparent = function (opts) {
    opts = opts || {};
    const size = CF.previewSize();
    const canvas = document.createElement("canvas");
    canvas.width = size.w;
    canvas.height = size.h;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, size.w, size.h);
    const prev = CF._forceTransparent;
    CF._forceTransparent = true;
    CF.drawCaptions(ctx, CF.state.currentTime, size.w, size.h);
    CF._forceTransparent = prev;
    return new Promise(function (resolve) {
      canvas.toBlob(function (blob) {
        if (!opts.silent) CF.downloadBlob(blob, "captionflow-caption.png");
        resolve(blob);
      }, "image/png");
    });
  };

  CF.exportSRTFile = function (opts) {
    opts = opts || {};
    const text = CF.exportSRT(CF.state.cues);
    if (!opts.silent) CF.downloadText(text, "captionflow.srt", "application/x-subrip");
    return text;
  };

  CF.exportVTTFile = function (opts) {
    opts = opts || {};
    const text = CF.exportVTT(CF.state.cues);
    if (!opts.silent) CF.downloadText(text, "captionflow.vtt", "text/vtt");
    return text;
  };

  function setExportUI(p, status) {
    const bar = document.getElementById("exportBar");
    const st = document.getElementById("exportStatus");
    if (bar) bar.style.width = Math.round(p * 100) + "%";
    if (st && status) st.textContent = status;
  }

  CF.exportWebM = function (opts) {
    opts = opts || {};
    const modal = document.getElementById("exportModal");
    const preview = document.getElementById("exportPreview");
    const dl = document.getElementById("btnDownloadExport");
    if (modal && !opts.silent) modal.classList.add("show");
    if (preview) {
      preview.classList.add("hidden");
      preview.removeAttribute("src");
    }
    if (dl) dl.classList.add("hidden");
    setExportUI(0.02, "正在准备 30fps 画布流与音频混流…");

    return new Promise(function (resolve, reject) {
      if (!window.MediaRecorder) {
        reject(new Error("MediaRecorder unavailable"));
        return;
      }
      const canvas = document.getElementById("previewCanvas");
      const maxDur = opts.maxDuration || CF.state.duration;
      const startTime = opts.startTime || 0;
      CF.pause();
      CF.seek(startTime);
      CF.ensureAudioContext();

      const canvasStream = canvas.captureStream(30);
      const audioStream = CF.createExportAudioStream();
      const mixed = new MediaStream();
      canvasStream.getVideoTracks().forEach(function (t) { mixed.addTrack(t); });
      audioStream.getAudioTracks().forEach(function (t) { mixed.addTrack(t); });

      const mime = pickMime();
      const rec = new MediaRecorder(mixed, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
      const chunks = [];
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onerror = function (e) { reject(e.error || new Error("recorder error")); };
      rec.onstop = function () {
        const blob = new Blob(chunks, { type: "video/webm" });
        CF._lastExportBlob = blob;
        if (!opts.silent) {
          const url = URL.createObjectURL(blob);
          if (preview) {
            preview.src = url;
            preview.classList.remove("hidden");
          }
          if (dl) {
            dl.classList.remove("hidden");
            dl.onclick = function () { CF.downloadBlob(blob, "captionflow-burnin.webm"); };
          }
          setExportUI(1, "烧录完成，可预览或下载 .webm");
          CF.downloadBlob(blob, "captionflow-burnin.webm");
        }
        CF.pause();
        CF.seek(startTime);
        resolve({ blob: blob, mime: mime, size: blob.size, duration: maxDur });
      };

      rec.start(100);
      CF.play();
      const t0 = performance.now();
      const tick = function () {
        const elapsed = CF.state.currentTime - startTime;
        const p = CF.clamp(elapsed / maxDur, 0, 1);
        setExportUI(0.05 + p * 0.9, "正在烧录动态字幕 " + elapsed.toFixed(1) + "s / " + maxDur.toFixed(1) + "s");
        CF.renderFrame(CF.state.currentTime, { overlay: false });
        if (elapsed >= maxDur - 0.03 || CF.state.currentTime >= CF.state.duration - 0.02) {
          CF.pause();
          setTimeout(function () { if (rec.state !== "inactive") rec.stop(); }, 120);
          return;
        }
        if (performance.now() - t0 > (maxDur + 8) * 1000) {
          CF.pause();
          if (rec.state !== "inactive") rec.stop();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  };
})(window);
