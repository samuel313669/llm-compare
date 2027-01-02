/* Media import, camera, PNG / WebM export */
(function (global) {
  "use strict";

  const CVFX = global.CVFX;
  const { state, $, W, H, EXPORT_W, EXPORT_H } = CVFX;

  const Export = {
    mediaUrl: null,
    image: null,
    stream: null,
    recorder: null,
    chunks: [],

    videoEl() { return $("mediaVideo"); },

    clearMedia() {
      const video = this.videoEl();
      video.pause();
      video.removeAttribute("src");
      video.srcObject = null;
      if (this.mediaUrl) {
        URL.revokeObjectURL(this.mediaUrl);
        this.mediaUrl = null;
      }
      this.image = null;
      if (this.stream) {
        this.stream.getTracks().forEach((t) => t.stop());
        this.stream = null;
      }
    },

    loadMediaFile(file) {
      this.clearMedia();
      state.sourceMode = "file";
      state.fgId = "media";
      const url = URL.createObjectURL(file);
      this.mediaUrl = url;
      if (file.type.startsWith("image/")) {
        const img = new Image();
        img.onload = () => { this.image = img; };
        img.src = url;
      } else {
        const video = this.videoEl();
        video.srcObject = null;
        video.src = url;
        video.play().catch(() => {});
      }
      $("stFg").textContent = "外部素材";
    },

    async startCamera() {
      this.clearMedia();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 1280, height: 720 },
          audio: false,
        });
        this.stream = stream;
        const video = this.videoEl();
        video.src = "";
        video.srcObject = stream;
        await video.play();
        state.sourceMode = "camera";
        state.fgId = "media";
        $("stFg").textContent = "摄像头";
        $("stExport").textContent = "摄像头已开启";
      } catch (err) {
        $("stExport").textContent = "无法开启摄像头：" + (err && err.message ? err.message : "权限被拒绝");
      }
    },

    stopCamera() {
      if (state.sourceMode === "camera" || state.sourceMode === "file") {
        this.clearMedia();
        state.sourceMode = "builtin";
        CVFX.App.setForeground("astronaut");
        $("stExport").textContent = "已恢复内置前景";
      }
    },

    drawMediaTo(ctx, w, h) {
      ctx.fillStyle = "#1a8a38";
      ctx.fillRect(0, 0, w, h);
      if (this.image) {
        const img = this.image;
        const s = Math.max(w / img.width, h / img.height);
        const dw = img.width * s, dh = img.height * s;
        ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
        return true;
      }
      const video = this.videoEl();
      if (video && video.readyState >= 2) {
        const s = Math.max(w / video.videoWidth, h / video.videoHeight);
        const dw = video.videoWidth * s, dh = video.videoHeight * s;
        ctx.drawImage(video, (w - dw) / 2, (h - dh) / 2, dw, dh);
        return true;
      }
      return false;
    },

    downloadBlob(blob, name) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    },

    exportPNG() {
      const canvas = $("exportCanvas");
      canvas.width = EXPORT_W;
      canvas.height = EXPORT_H;
      const prevView = state.view;
      state.view = "final";
      CVFX.App.renderFrame(state.time);
      CVFX.Keyer.blitTo(canvas);
      state.view = prevView;
      canvas.toBlob((blob) => {
        if (!blob) return;
        this.downloadBlob(blob, "chromavfx-comp.png");
        $("stExport").textContent = "已导出 PNG 静帧";
      }, "image/png");
    },

    exportWebM() {
      if (state.exporting) return;
      const canvas = $("viewCanvas");
      if (!canvas.captureStream || typeof MediaRecorder === "undefined") {
        $("stExport").textContent = "当前浏览器不支持 WebM 录制";
        return;
      }
      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : (MediaRecorder.isTypeSupported("video/webm;codecs=vp8") ? "video/webm;codecs=vp8" : "video/webm");
      const stream = canvas.captureStream(30);
      this.chunks = [];
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
      this.recorder = rec;
      state.exporting = true;
      $("exportProgress").classList.add("show");
      $("exportBar").style.width = "0%";
      $("stExport").textContent = "正在录制 WebM…";
      $("btnWebm").classList.add("active");

      rec.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
      rec.onstop = () => {
        const blob = new Blob(this.chunks, { type: "video/webm" });
        this.downloadBlob(blob, "chromavfx-comp.webm");
        state.exporting = false;
        $("exportProgress").classList.remove("show");
        $("btnWebm").classList.remove("active");
        $("stExport").textContent = `已导出 WebM（${Math.round(blob.size / 1024)} KB）`;
        stream.getTracks().forEach((t) => t.stop());
      };

      rec.start(100);
      const duration = 3000;
      const t0 = performance.now();
      const tick = () => {
        const p = Math.min(1, (performance.now() - t0) / duration);
        $("exportBar").style.width = `${Math.round(p * 100)}%`;
        if (p < 1 && rec.state === "recording") requestAnimationFrame(tick);
        else if (rec.state === "recording") rec.stop();
      };
      requestAnimationFrame(tick);
    },
  };

  CVFX.Export = Export;
})(window);
