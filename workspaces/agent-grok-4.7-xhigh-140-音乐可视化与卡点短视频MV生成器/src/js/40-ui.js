(function (global) {
  "use strict";
  const BV = global.BV;

  function $(id) { return document.getElementById(id); }

  function setActive(selector, attr, value) {
    document.querySelectorAll(selector).forEach(function (el) {
      el.classList.toggle("is-active", el.getAttribute(attr) === value);
    });
  }

  BV.syncHud = function () {
    const lamp = $("beatLamp");
    if (lamp) lamp.classList.toggle("on", BV.state.beatFlash > 0.35);
    const bands = BV.getBands();
    const setM = function (id, v) {
      const el = $(id);
      if (el) el.style.height = Math.round(BV.clamp(v, 0, 1) * 100) + "%";
    };
    setM("meterBass", bands.bass);
    setM("meterMid", bands.mid);
    setM("meterHigh", bands.high);
    const hudTrack = $("hudTrack");
    if (hudTrack) {
      hudTrack.textContent = (BV.state.localMode ? "本地音频" : BV.track().name) + " · " + Math.round(BV.currentBpm()) + " BPM";
    }
    $("nowTitle").textContent = BV.state.title;
    $("nowArtist").textContent = BV.state.artist;
    $("bpmValue").textContent = String(Math.round(BV.currentBpm()));
    $("btnPlay").textContent = BV.state.playing ? "暂停" : "播放";
    $("btnMute").textContent = BV.state.muted ? "取消静音" : "静音预览";
    const dur = BV.state.localMode ? BV.state.duration : BV.loopDuration();
    const t = BV.state.currentTime;
    $("timeNow").textContent = BV.fmtTime(t);
    $("timeDur").textContent = BV.state.localMode ? BV.fmtTime(dur) : "循环 " + BV.fmtTime(dur);
    if (dur > 0) $("seekBar").value = String(Math.round((t / dur) * 1000));
    $("valParticles").textContent = Number(BV.state.particles).toFixed(2);
    $("valSmooth").textContent = Number(BV.state.smoothness).toFixed(2);
    $("valGlow").textContent = Number(BV.state.glow).toFixed(2);
    $("valPunch").textContent = Number(BV.state.punch).toFixed(2);
  };

  BV.fillLyricEditor = function () {
    $("lyricEditor").value = BV.formatLyrics(BV.state.lyrics);
    $("inputTitle").value = BV.state.title;
    $("inputArtist").value = BV.state.artist;
  };

  BV.applyAspect = function (aspect) {
    if (!BV.ASPECTS[aspect]) return;
    BV.state.aspect = aspect;
    const size = BV.ASPECTS[aspect];
    const canvas = $("stageCanvas");
    canvas.width = size.w;
    canvas.height = size.h;
    setActive(".aspect-btn", "data-aspect", aspect);
  };

  BV.applyTemplate = function (id) {
    BV.state.template = id;
    setActive(".tpl-btn", "data-template", id);
  };

  BV.applyTheme = function (id) {
    if (!BV.THEMES[id]) return;
    BV.state.theme = id;
    BV.applyThemeCss();
    if (!BV.coverImage) BV.drawCoverArt(BV.state.trackId);
    setActive(".theme-btn", "data-theme", id);
  };

  BV.loadCoverFile = function (file) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error("no cover"));
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = function () {
        BV.coverImage = img;
        BV.bgImage = img;
        const c = BV.coverCanvas;
        const g = c.getContext("2d");
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        g.clearRect(0, 0, c.width, c.height);
        g.drawImage(img, sx, sy, side, side, 0, 0, c.width, c.height);
        resolve({ width: img.width, height: img.height });
      };
      img.onerror = function () { reject(new Error("image failed")); };
      img.src = url;
    });
  };

  BV.bindUI = function () {
    $("btnPlay").addEventListener("click", function () { BV.toggle(); });
    $("btnWake").addEventListener("click", function () { BV.wakeAndPlay(); });
    $("btnMute").addEventListener("click", function () { BV.setMute(!BV.state.muted); BV.syncHud(); });
    $("btnRecord").addEventListener("click", function () { BV.startRecord(); });
    $("btnStopRecord").addEventListener("click", function () { BV.stopRecord(); });
    $("btnCloseExport").addEventListener("click", function () { $("exportModal").classList.add("hidden"); });
    $("btnPure").addEventListener("click", function () { BV.togglePure(); });
    $("btnApplyLyrics").addEventListener("click", function () {
      BV.setLyrics(BV.parseLyrics($("lyricEditor").value));
      BV.setMeta($("inputTitle").value, $("inputArtist").value);
    });
    $("inputTitle").addEventListener("change", function () { BV.setMeta($("inputTitle").value, $("inputArtist").value); });
    $("inputArtist").addEventListener("change", function () { BV.setMeta($("inputTitle").value, $("inputArtist").value); });

    document.querySelectorAll(".track-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        BV.setTrack(btn.getAttribute("data-track"));
        setActive(".track-btn", "data-track", BV.state.trackId);
        BV.fillLyricEditor();
        BV.syncHud();
      });
    });
    document.querySelectorAll(".tpl-btn").forEach(function (btn) {
      btn.addEventListener("click", function () { BV.applyTemplate(btn.getAttribute("data-template")); });
    });
    document.querySelectorAll(".theme-btn").forEach(function (btn) {
      btn.addEventListener("click", function () { BV.applyTheme(btn.getAttribute("data-theme")); });
    });
    document.querySelectorAll(".aspect-btn").forEach(function (btn) {
      btn.addEventListener("click", function () { BV.applyAspect(btn.getAttribute("data-aspect")); });
    });

    $("sliderParticles").addEventListener("input", function () {
      BV.state.particles = Number(this.value);
      BV.syncHud();
    });
    $("sliderSmooth").addEventListener("input", function () {
      BV.state.smoothness = Number(this.value);
      BV.syncHud();
    });
    $("sliderGlow").addEventListener("input", function () {
      BV.state.glow = Number(this.value);
      BV.syncHud();
    });
    $("sliderPunch").addEventListener("input", function () {
      BV.state.punch = Number(this.value);
      BV.syncHud();
    });
    $("sliderBpm").addEventListener("input", function () {
      BV.setBPMOffset(Number(this.value));
      BV.syncHud();
    });
    $("seekBar").addEventListener("input", function () {
      const dur = BV.state.localMode ? BV.state.duration : BV.loopDuration();
      BV.audioSeek((Number(this.value) / 1000) * dur);
    });

    $("dropAudio").addEventListener("click", function () { $("fileAudio").click(); });
    $("dropCover").addEventListener("click", function () { $("fileCover").click(); });
    $("fileAudio").addEventListener("change", function () {
      if (this.files && this.files[0]) BV.loadLocalAudio(this.files[0]).then(function () { BV.syncHud(); });
    });
    $("fileCover").addEventListener("change", function () {
      if (this.files && this.files[0]) BV.loadCoverFile(this.files[0]);
    });

    function bindDrop(el, handler) {
      el.addEventListener("dragover", function (e) { e.preventDefault(); el.classList.add("drag"); });
      el.addEventListener("dragleave", function () { el.classList.remove("drag"); });
      el.addEventListener("drop", function (e) {
        e.preventDefault();
        el.classList.remove("drag");
        const f = e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) handler(f);
      });
    }
    bindDrop($("dropAudio"), function (f) { BV.loadLocalAudio(f).then(function () { BV.syncHud(); }); });
    bindDrop($("dropCover"), function (f) { BV.loadCoverFile(f); });
    bindDrop($("stageWrap"), function (f) {
      if (f.type.indexOf("audio") === 0 || /\.(mp3|wav|ogg)$/i.test(f.name)) {
        BV.loadLocalAudio(f).then(function () { BV.syncHud(); });
      } else if (f.type.indexOf("image") === 0) {
        BV.loadCoverFile(f);
      }
    });

    let idleTimer = 0;
    function bumpIdle() {
      document.body.classList.remove("ui-idle");
      clearTimeout(idleTimer);
      if (BV.state.pure) idleTimer = setTimeout(function () { document.body.classList.add("ui-idle"); }, 1800);
    }
    ["mousemove", "click", "keydown"].forEach(function (ev) {
      window.addEventListener(ev, bumpIdle);
    });
    window.addEventListener("keydown", function (e) {
      if (e.code === "Space") {
        e.preventDefault();
        BV.toggle();
      }
      if (e.code === "Escape" && BV.state.pure) BV.togglePure(false);
    });
  };

  BV.togglePure = function (force) {
    BV.state.pure = typeof force === "boolean" ? force : !BV.state.pure;
    document.body.classList.toggle("pure-mode", BV.state.pure);
    $("btnPure").textContent = BV.state.pure ? "退出纯净" : "纯净观赏";
    if (BV.state.pure && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(function () {});
    } else if (!BV.state.pure && document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
    }
  };

  BV.setMeta = function (title, artist) {
    BV.state.title = String(title || BV.state.title).slice(0, 48);
    BV.state.artist = String(artist || BV.state.artist).slice(0, 48);
    BV.fillLyricEditor();
    BV.syncHud();
  };

  BV.setLyrics = function (cues) {
    BV.state.lyrics = Array.isArray(cues) ? cues : BV.parseLyrics(cues);
    BV.fillLyricEditor();
  };
})(window);
