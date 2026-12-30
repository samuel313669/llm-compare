/* Frame-accurate WebM export with mixed Web Audio */
(function () {
  const DM = window.DM;
  const exporter = (DM.exporter = {});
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
      "video/webm",
    ];
    return types.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || "video/webm";
  }

  function setProgress(p, frames, total, elapsed, status) {
    $("exportBar").style.width = `${Math.round(p * 100)}%`;
    $("exportPct").textContent = `${Math.round(p * 100)}%`;
    $("exportFrames").textContent = `${frames} / ${total}`;
    $("exportTime").textContent = `${elapsed.toFixed(1)}s`;
    $("exportState").textContent = status;
  }

  function resetModal() {
    $("previewVideo").style.display = "none";
    $("previewVideo").removeAttribute("src");
    $("downloadExportBtn").hidden = true;
    $("shareExportBtn").hidden = true;
    $("cancelExportBtn").hidden = false;
    setProgress(0, 0, 0, 0, "待命");
  }

  exporter.open = function () {
    $("exportModal").classList.add("show");
    if (!running) resetModal();
  };

  exporter.close = function () {
    if (running) return;
    $("exportModal").classList.remove("show");
  };

  function waitFrame(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  exporter.start = async function () {
    if (running) return lastBlob;
    const api = window.DataMotion;
    const canvas = api.getCanvas();
    const state = api.state;
    api.pause();
    if (DM.audio && DM.audio.unlock) DM.audio.unlock({ ...state, playing: true, time: 0 });

    cancelled = false;
    running = true;
    chunks = [];
    lastBlob = null;
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = "";
    $("previewVideo").style.display = "none";
    $("downloadExportBtn").hidden = true;
    $("shareExportBtn").hidden = true;
    $("cancelExportBtn").hidden = false;

    const fps = state.fps || 30;
    const duration = state.duration;
    const total = Math.max(1, Math.round(duration * fps));
    const mime = pickMime();
    const videoStream = canvas.captureStream(0);
    const tracks = [...videoStream.getVideoTracks()];
    if (DM.audio && DM.audio.getExportStream) {
      tracks.push(...DM.audio.getExportStream().getAudioTracks());
    }
    const mixed = new MediaStream(tracks);
    recorder = new MediaRecorder(mixed, { mimeType: mime, videoBitsPerSecond: 8000000 });
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size) chunks.push(ev.data);
    };
    const stopped = new Promise((resolve) => {
      recorder.onstop = resolve;
    });
    recorder.start(100);
    if (DM.audio && DM.audio.playExportBed) DM.audio.playExportBed(duration);

    const videoTrack = videoStream.getVideoTracks()[0];
    const t0 = performance.now();
    api.state.exporting = true;
    for (let i = 0; i <= total; i++) {
      if (cancelled) break;
      const t = Math.min(duration, i / fps);
      api.renderFrame(t);
      if (videoTrack && videoTrack.requestFrame) videoTrack.requestFrame();
      const elapsed = (performance.now() - t0) / 1000;
      setProgress(i / total, i, total, elapsed, "渲染中");
      const target = t0 + ((i + 1) * 1000) / fps;
      const delay = target - performance.now();
      if (delay > 0) await waitFrame(delay);
      else await waitFrame(0);
    }

    if (recorder.state !== "inactive") recorder.stop();
    await stopped;
    videoStream.getTracks().forEach((tr) => tr.stop());
    if (DM.audio && DM.audio.pause) DM.audio.pause();
    api.state.exporting = false;
    running = false;

    if (cancelled) {
      setProgress(0, 0, total, (performance.now() - t0) / 1000, "已取消");
      $("cancelExportBtn").hidden = true;
      return null;
    }

    lastBlob = new Blob(chunks, { type: "video/webm" });
    blobUrl = URL.createObjectURL(lastBlob);
    const video = $("previewVideo");
    video.src = blobUrl;
    video.style.display = "block";
    video.onloadedmetadata = () => {
      if (!isFinite(video.duration) || video.duration === 0) {
        const fix = () => {
          video.ontimeupdate = null;
          video.currentTime = 0;
        };
        video.ontimeupdate = fix;
        video.currentTime = 1e101;
      }
    };
    $("downloadExportBtn").hidden = false;
    $("shareExportBtn").hidden = false;
    $("cancelExportBtn").hidden = true;
    setProgress(1, total, total, (performance.now() - t0) / 1000, "完成");
    api.seek(0);
    return lastBlob;
  };

  exporter.cancel = function () {
    cancelled = true;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  };

  exporter.download = function () {
    if (!lastBlob) return;
    const a = document.createElement("a");
    const aspect = window.DataMotion.state.aspect.replace(":", "x");
    a.href = blobUrl;
    a.download = `datamotion-${window.DataMotion.state.template}-${aspect}.webm`;
    a.click();
  };

  exporter.share = async function () {
    if (!lastBlob) return;
    const file = new File([lastBlob], "datamotion.webm", { type: "video/webm" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "DataMotion Studio 成片" });
      return;
    }
    exporter.download();
  };

  exporter.getLastBlob = function () {
    return lastBlob;
  };

  exporter.isRunning = function () {
    return running;
  };

  function bind() {
    $("exportBtn").addEventListener("click", () => {
      exporter.open();
      exporter.start();
    });
    $("cancelExportBtn").addEventListener("click", () => exporter.cancel());
    $("closeExportBtn").addEventListener("click", () => exporter.close());
    $("downloadExportBtn").addEventListener("click", () => exporter.download());
    $("shareExportBtn").addEventListener("click", () => exporter.share());
    $("exportModal").addEventListener("click", (ev) => {
      if (ev.target.id === "exportModal") exporter.close();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();
