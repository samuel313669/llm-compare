(function (global) {
  "use strict";
  const CF = global.CF;

  const TL = {
    canvas: null,
    ctx: null,
    dpr: 1,
    dragging: null
  };

  function cssSize() {
    const wrap = document.getElementById("timelineWrap");
    return { w: wrap.clientWidth, h: wrap.clientHeight };
  }

  function timeToX(t, w) {
    const dur = Math.max(0.001, CF.state.duration);
    const zoom = CF.state.zoom || 1;
    const vis = dur / zoom;
    return ((t - CF.state.scroll) / vis) * w;
  }

  function xToTime(x, w) {
    const dur = Math.max(0.001, CF.state.duration);
    const zoom = CF.state.zoom || 1;
    const vis = dur / zoom;
    return CF.state.scroll + (x / w) * vis;
  }

  function clampScroll() {
    const dur = CF.state.duration;
    const vis = dur / (CF.state.zoom || 1);
    CF.state.scroll = CF.clamp(CF.state.scroll, 0, Math.max(0, dur - vis));
  }

  CF.resizeTimeline = function () {
    const canvas = TL.canvas || document.getElementById("timelineCanvas");
    if (!canvas) return;
    TL.canvas = canvas;
    const { w, h } = cssSize();
    TL.dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.floor(w * TL.dpr));
    canvas.height = Math.max(1, Math.floor(h * TL.dpr));
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    TL.ctx = canvas.getContext("2d");
    CF.drawTimeline();
  };

  CF.drawTimeline = function () {
    const canvas = TL.canvas || document.getElementById("timelineCanvas");
    if (!canvas) return;
    if (!TL.ctx) CF.resizeTimeline();
    const ctx = TL.ctx;
    const dpr = TL.dpr;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0b1018";
    ctx.fillRect(0, 0, w, h);

    const cueTop = 10;
    const cueH = 46;
    const waveTop = 68;
    const waveH = h - waveTop - 10;
    const mid = waveTop + waveH / 2;

    ctx.fillStyle = "#101826";
    ctx.fillRect(0, cueTop, w, cueH);

    const cues = CF.state.cues || [];
    cues.forEach(function (cue) {
      const x1 = timeToX(cue.start, w);
      const x2 = timeToX(cue.end, w);
      if (x2 < 0 || x1 > w) return;
      const selected = cue.id === CF.state.selectedId;
      ctx.fillStyle = selected ? "#1d4f86" : "#17324f";
      ctx.strokeStyle = selected ? "#7cbcff" : "#4ea2ff66";
      const rw = Math.max(4, x2 - x1);
      roundRect(ctx, x1, cueTop + 6, rw, cueH - 12, 6);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.beginPath();
      ctx.rect(Math.max(0, x1 + 4), cueTop + 6, Math.max(0, rw - 8), cueH - 12);
      ctx.clip();
      ctx.fillStyle = "#d7e8ff";
      ctx.font = "11px Microsoft YaHei, sans-serif";
      let label = cue.zh || "";
      while (label.length > 1 && ctx.measureText(label).width > rw - 14) label = label.slice(0, -1);
      if (label !== cue.zh) label = label.slice(0, Math.max(1, label.length - 1)) + "…";
      ctx.fillText(label, x1 + 8, cueTop + 28);
      ctx.restore();
      ctx.fillStyle = "#7cbcff";
      ctx.fillRect(x1, cueTop + 6, 3, cueH - 12);
      ctx.fillRect(x2 - 3, cueTop + 6, 3, cueH - 12);
    });

    const peaks = (CF.audio && CF.audio.peaks) || [];
    ctx.strokeStyle = "rgba(78,162,255,.18)";
    ctx.beginPath();
    ctx.moveTo(0, mid);
    ctx.lineTo(w, mid);
    ctx.stroke();

    if (peaks.length) {
      const dur = CF.state.duration;
      for (let x = 0; x < w; x++) {
        const t0 = xToTime(x, w);
        const t1 = xToTime(x + 1, w);
        const i0 = CF.clamp(Math.floor((t0 / dur) * peaks.length), 0, peaks.length - 1);
        const i1 = CF.clamp(Math.ceil((t1 / dur) * peaks.length), 0, peaks.length - 1);
        let p = 0;
        for (let i = i0; i <= i1; i++) p = Math.max(p, peaks[i] || 0);
        const bh = Math.max(1, p * (waveH * 0.46));
        ctx.fillStyle = p > 0.55 ? "#7cbcff" : "#3b8dff";
        ctx.fillRect(x, mid - bh, 1, bh * 2);
      }
    } else {
      ctx.fillStyle = "#3b4a63";
      ctx.font = "12px Microsoft YaHei, sans-serif";
      ctx.fillText("波形将在音频就绪后显示", 12, mid + 4);
    }

    const px = timeToX(CF.state.currentTime, w);
    ctx.strokeStyle = "#ff4d5e";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();
    ctx.fillStyle = "#ff4d5e";
    ctx.beginPath();
    ctx.moveTo(px - 6, 0);
    ctx.lineTo(px + 6, 0);
    ctx.lineTo(px, 8);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 1;

    ctx.fillStyle = "#6d7b93";
    ctx.font = "10px Consolas, monospace";
    const vis = CF.state.duration / (CF.state.zoom || 1);
    const step = vis > 20 ? 5 : vis > 8 ? 1 : 0.5;
    const tStart = Math.floor(CF.state.scroll / step) * step;
    for (let t = tStart; t <= CF.state.scroll + vis + 0.001; t += step) {
      const x = timeToX(t, w);
      ctx.fillRect(x, h - 8, 1, 8);
      ctx.fillText(t.toFixed(step < 1 ? 1 : 0) + "s", x + 3, h - 10);
    }
  };

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function hitCue(t, x, w) {
    const cues = CF.state.cues;
    for (let i = cues.length - 1; i >= 0; i--) {
      const cue = cues[i];
      const x1 = timeToX(cue.start, w);
      const x2 = timeToX(cue.end, w);
      if (x >= x1 - 4 && x <= x2 + 4) {
        if (Math.abs(x - x1) <= 6) return { cue: cue, mode: "start" };
        if (Math.abs(x - x2) <= 6) return { cue: cue, mode: "end" };
        if (t >= cue.start && t <= cue.end) return { cue: cue, mode: "move" };
      }
    }
    return null;
  }

  CF.bindTimeline = function () {
    const canvas = document.getElementById("timelineCanvas");
    TL.canvas = canvas;
    CF.resizeTimeline();

    canvas.addEventListener("pointerdown", function (ev) {
      const rect = canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      const w = rect.width;
      const t = CF.clamp(xToTime(x, w), 0, CF.state.duration);
      canvas.setPointerCapture(ev.pointerId);
      if (y < 62) {
        const hit = hitCue(t, x, w);
        if (hit) {
          CF.state.selectedId = hit.cue.id;
          TL.dragging = {
            mode: hit.mode,
            id: hit.cue.id,
            originX: x,
            start0: hit.cue.start,
            end0: hit.cue.end,
            t0: t
          };
          if (typeof CF.renderCueList === "function") CF.renderCueList();
          CF.drawTimeline();
          return;
        }
      }
      TL.dragging = { mode: "playhead" };
      CF.seek(t);
    });

    canvas.addEventListener("pointermove", function (ev) {
      if (!TL.dragging) return;
      const rect = canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const w = rect.width;
      const t = CF.clamp(xToTime(x, w), 0, CF.state.duration);
      const cue = CF.findCue(TL.dragging.id);
      if (TL.dragging.mode === "playhead") {
        CF.seek(t);
      } else if (cue && TL.dragging.mode === "move") {
        const dt = t - TL.dragging.t0;
        CF.shiftCue(cue, (TL.dragging.start0 + dt) - cue.start, CF.state.duration);
        if (typeof CF.renderCueList === "function") CF.renderCueList();
        CF.drawTimeline();
        CF.renderFrame(CF.state.currentTime);
      } else if (cue && (TL.dragging.mode === "start" || TL.dragging.mode === "end")) {
        CF.resizeCue(cue, TL.dragging.mode, t, CF.state.duration);
        if (typeof CF.renderCueList === "function") CF.renderCueList();
        CF.drawTimeline();
        CF.renderFrame(CF.state.currentTime);
      }
    });

    function endDrag() { TL.dragging = null; }
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);

    canvas.addEventListener("wheel", function (ev) {
      ev.preventDefault();
      if (ev.ctrlKey || ev.metaKey) {
        const next = CF.clamp((CF.state.zoom || 1) + (ev.deltaY < 0 ? 0.2 : -0.2), 1, 8);
        CF.setZoom(next);
      } else {
        const vis = CF.state.duration / (CF.state.zoom || 1);
        CF.state.scroll += (ev.deltaY > 0 ? 1 : -1) * vis * 0.08;
        clampScroll();
        CF.drawTimeline();
      }
    }, { passive: false });

    window.addEventListener("resize", function () {
      CF.resizeTimeline();
      if (typeof CF.layoutPreview === "function") CF.layoutPreview();
    });
  };

  CF.setZoom = function (z) {
    const oldVis = CF.state.duration / (CF.state.zoom || 1);
    const center = CF.state.scroll + oldVis / 2;
    CF.state.zoom = CF.clamp(z, 1, 8);
    const vis = CF.state.duration / CF.state.zoom;
    CF.state.scroll = center - vis / 2;
    clampScroll();
    const zr = document.getElementById("zoomRange");
    const zv = document.getElementById("zoomVal");
    if (zr) zr.value = String(CF.state.zoom);
    if (zv) zv.textContent = CF.state.zoom.toFixed(1) + "x";
    CF.drawTimeline();
  };
})(window);
