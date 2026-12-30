/* PNG snapshot and deterministic WebM export */
(function (MA) {
  const $ = (id) => document.getElementById(id);
  let recorder = null;
  let chunks = [];
  let cancelled = false;
  let blobUrl = "";
  let lastBlob = null;
  let running = false;

  function pickMime() {
    const types = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
    ];
    return types.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || "video/webm";
  }

  function setProgress(p, frames, total, elapsed, status) {
    const bar = $("exportBar");
    if (!bar) return;
    bar.style.width = `${Math.round(p * 100)}%`;
    $("exportPct").textContent = `${Math.round(p * 100)}%`;
    $("exportFrames").textContent = `${frames} / ${total}`;
    $("exportTime").textContent = `${elapsed.toFixed(1)}s`;
    $("exportState").textContent = status;
  }

  function resetModal() {
    $("previewVideo").style.display = "none";
    $("previewVideo").removeAttribute("src");
    $("downloadExportBtn").hidden = true;
    $("cancelExportBtn").hidden = false;
    setProgress(0, 0, 0, 0, "待命");
  }

  function waitFrame(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function downloadBlob(blob, name) {
    const a = document.createElement("a");
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  MA.exporter = {
    exportPNG() {
      const api = window.MathAnim;
      api.renderFrame(api.state.time);
      api.canvas.toBlob((blob) => {
        if (!blob) return;
        const aspect = api.state.aspect.replace(":", "x");
        downloadBlob(blob, `mathanim-${api.state.filmId}-${aspect}.png`);
      }, "image/png");
    },

    open() {
      $("exportModal").classList.add("show");
      if (!running) resetModal();
    },

    close() {
      if (running) return;
      $("exportModal").classList.remove("show");
    },

    async start() {
      if (running) return lastBlob;
      const api = window.MathAnim;
      const canvas = api.canvas;
      api.pause();
      if (MA.audio && MA.audio.unlock) MA.audio.unlock();

      cancelled = false;
      running = true;
      chunks = [];
      lastBlob = null;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      blobUrl = "";
      resetModal();
      $("exportModal").classList.add("show");

      const fps = 30;
      const duration = api.state.duration;
      const total = Math.max(1, Math.round(duration * fps));
      const mime = pickMime();
      const videoStream = canvas.captureStream(30);
      const tracks = [...videoStream.getVideoTracks()];
      const audioStream = MA.audio && MA.audio.getExportStream ? MA.audio.getExportStream() : null;
      if (audioStream) tracks.push(...audioStream.getAudioTracks());
      const mixed = new MediaStream(tracks);
      recorder = new MediaRecorder(mixed, { mimeType: mime, videoBitsPerSecond: 8000000 });
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size) chunks.push(ev.data);
      };
      const stopped = new Promise((resolve) => {
        recorder.onstop = resolve;
      });
      api.renderFrame(0);
      recorder.start(100);
      if (MA.audio && MA.audio.playExportBed) MA.audio.playExportBed(duration);

      const t0 = performance.now();
      api.state.exporting = true;
      for (let i = 0; i <= total; i++) {
        if (cancelled) break;
        const t = Math.min(duration, i / fps);
        api.renderFrame(t);
        const elapsed = (performance.now() - t0) / 1000;
        setProgress(i / total, i, total, elapsed, "逐帧渲染中");
        const target = t0 + ((i + 1) * 1000) / fps;
        const delay = target - performance.now();
        if (delay > 0) await waitFrame(delay);
        else await waitFrame(0);
      }

      if (recorder.state !== "inactive") recorder.stop();
      await stopped;
      videoStream.getTracks().forEach((tr) => tr.stop());
      api.state.exporting = false;
      running = false;

      if (cancelled) {
        setProgress(0, 0, total, (performance.now() - t0) / 1000, "已取消");
        $("cancelExportBtn").hidden = true;
        api.seek(0);
        return null;
      }

      lastBlob = new Blob(chunks, { type: "video/webm" });
      blobUrl = URL.createObjectURL(lastBlob);
      const video = $("previewVideo");
      video.src = blobUrl;
      video.style.display = "block";
      video.onloadedmetadata = () => {
        const jump = Math.min(Math.max(0.2, (video.duration || 1) * 0.35), Math.max(0, (video.duration || 1) - 0.05));
        if (isFinite(jump)) video.currentTime = jump;
      };
      $("downloadExportBtn").hidden = false;
      $("cancelExportBtn").hidden = true;
      setProgress(1, total, total, (performance.now() - t0) / 1000, "完成");
      if (MA.audio && MA.audio.cueDone) MA.audio.cueDone();
      api.seek(0);
      return lastBlob;
    },

    cancel() {
      cancelled = true;
      if (recorder && recorder.state !== "inactive") recorder.stop();
    },

    download() {
      if (!lastBlob) return;
      const api = window.MathAnim;
      const aspect = api.state.aspect.replace(":", "x");
      downloadBlob(lastBlob, `mathanim-${api.state.filmId}-${aspect}.webm`);
    },

    getLastBlob() {
      return lastBlob;
    },

    isRunning() {
      return running;
    },
  };

  window.MathAnim.exportPNG = () => MA.exporter.exportPNG();
  window.MathAnim.exportWebM = () => MA.exporter.start();
})(window.MathAnimCore);
