(function (global) {
  "use strict";
  const BV = global.BV;

  const rec = BV.rec = {
    media: null,
    chunks: [],
    started: 0,
    timer: 0,
    blob: null,
    url: ""
  };

  function pickMime() {
    const types = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm"
    ];
    for (let i = 0; i < types.length; i++) {
      if (global.MediaRecorder && MediaRecorder.isTypeSupported(types[i])) return types[i];
    }
    return "video/webm";
  }

  BV.startRecord = function () {
    if (BV.state.recording) return;
    BV.ensureAudio();
    if (!BV.state.playing) BV.play();
    const canvas = document.getElementById("stageCanvas");
    const vstream = canvas.captureStream(30);
    const dest = BV.getRecordDestination();
    const mixed = new MediaStream();
    vstream.getVideoTracks().forEach(function (t) { mixed.addTrack(t); });
    dest.stream.getAudioTracks().forEach(function (t) { mixed.addTrack(t); });
    rec.chunks = [];
    rec.media = new MediaRecorder(mixed, { mimeType: pickMime(), videoBitsPerSecond: 6000000 });
    rec.media.ondataavailable = function (e) {
      if (e.data && e.data.size) rec.chunks.push(e.data);
    };
    rec.media.onstop = function () { BV.finishRecord(); };
    rec.media.start(200);
    rec.started = performance.now();
    BV.state.recording = true;
    document.getElementById("recHud").classList.add("show");
    rec.timer = global.setInterval(function () {
      BV.state.recSeconds = (performance.now() - rec.started) / 1000;
      document.getElementById("recTime").textContent = BV.fmtTime(BV.state.recSeconds);
      const stats = BV.getAudioStats();
      document.getElementById("recVu").style.width = Math.round(BV.clamp(stats.peak, 0, 1) * 100) + "%";
    }, 120);
  };

  BV.stopRecord = function () {
    if (!BV.state.recording || !rec.media) return Promise.resolve(rec.blob);
    return new Promise(function (resolve) {
      rec._resolve = resolve;
      if (rec.media.state !== "inactive") rec.media.stop();
      else BV.finishRecord();
    });
  };

  BV.finishRecord = function () {
    BV.state.recording = false;
    if (rec.timer) {
      global.clearInterval(rec.timer);
      rec.timer = 0;
    }
    document.getElementById("recHud").classList.remove("show");
    rec.blob = new Blob(rec.chunks, { type: rec.media && rec.media.mimeType ? rec.media.mimeType : "video/webm" });
    if (rec.url) URL.revokeObjectURL(rec.url);
    rec.url = URL.createObjectURL(rec.blob);
    const video = document.getElementById("exportPreview");
    const link = document.getElementById("btnDownloadWebm");
    video.src = rec.url;
    link.href = rec.url;
    document.getElementById("exportModal").classList.remove("hidden");
    if (rec._resolve) {
      rec._resolve({ blob: rec.blob, size: rec.blob.size, mime: rec.blob.type, url: rec.url });
      rec._resolve = null;
    }
  };

  BV.exportWebM = function (opts) {
    opts = opts || {};
    const maxDuration = opts.maxDuration || 1.6;
    return new Promise(function (resolve, reject) {
      try {
        BV.startRecord();
        setTimeout(function () {
          BV.stopRecord().then(resolve).catch(reject);
        }, Math.max(400, maxDuration * 1000));
      } catch (err) {
        reject(err);
      }
    });
  };
})(window);
