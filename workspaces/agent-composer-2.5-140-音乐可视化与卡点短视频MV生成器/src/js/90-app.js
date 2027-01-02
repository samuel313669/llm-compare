(function (global) {
  "use strict";
  const BV = global.BV;
  let raf = 0;

  BV.play = function () {
    BV.ensureAudio();
    BV.state.awakened = true;
    document.getElementById("wakeOverlay").classList.add("hidden");
    BV.audioPlay();
    BV.syncHud();
  };

  BV.pause = function () {
    BV.audioPause();
    BV.syncHud();
  };

  BV.toggle = function () {
    if (!BV.state.awakened) {
      BV.play();
      return;
    }
    if (BV.state.playing) BV.pause();
    else BV.play();
  };

  BV.wakeAndPlay = function () {
    BV.play();
  };

  function loop() {
    BV.state.currentTime = BV.getCurrentTime();
    BV.analyzeFrame();
    BV.renderVisual(document.getElementById("stageCanvas"), BV.state.currentTime);
    BV.syncHud();
    raf = global.requestAnimationFrame(loop);
  }

  BV.renderFrame = function () {
    BV.analyzeFrame();
    BV.renderVisual(document.getElementById("stageCanvas"), BV.state.currentTime);
    return BV.sampleCanvas(document.getElementById("stageCanvas"));
  };

  function expose() {
    const api = {
      get ready() { return true; },
      get state() { return BV.state; },
      play: BV.play,
      pause: BV.pause,
      toggle: BV.toggle,
      setTrack: function (id) { BV.setTrack(id); BV.fillLyricEditor(); BV.syncHud(); },
      setBPM: function (bpm) {
        const base = BV.track().bpm;
        BV.setBPMOffset(Number(bpm) - base);
        const slider = document.getElementById("sliderBpm");
        if (slider) slider.value = String(BV.state.bpmOffset);
        BV.syncHud();
      },
      setMute: BV.setMute,
      setTemplate: BV.applyTemplate,
      setTheme: BV.applyTheme,
      setAspect: BV.applyAspect,
      setParticleDensity: function (v) { BV.state.particles = BV.clamp(v, 0.2, 1.6); },
      setSmoothness: function (v) { BV.state.smoothness = BV.clamp(v, 0.1, 0.92); },
      setGlow: function (v) { BV.state.glow = BV.clamp(v, 0, 1.8); },
      setPunch: function (v) { BV.state.punch = BV.clamp(v, 0, 1.6); },
      getSpectrum: BV.getSpectrum,
      getBands: BV.getBands,
      getBeat: BV.getBeat,
      getAudioStats: BV.getAudioStats,
      loadLocalAudio: BV.loadLocalAudio,
      loadCover: BV.loadCoverFile,
      setMeta: BV.setMeta,
      setLyrics: BV.setLyrics,
      getLyrics: function () { return BV.state.lyrics.slice(); },
      startRecord: BV.startRecord,
      stopRecord: BV.stopRecord,
      exportWebM: BV.exportWebM,
      renderFrame: BV.renderFrame,
      sampleCanvas: function () { return BV.sampleCanvas(document.getElementById("stageCanvas")); },
      listTracks: function () { return Object.keys(BV.TRACKS); },
      listTemplates: function () { return BV.TEMPLATES.map(function (t) { return t.id; }); }
    };
    global.BeatViz = api;
  }

  function boot() {
    BV.drawCoverArt("synthwave");
    BV.applyThemeCss();
    BV.applyAspect("16:9");
    BV.fillLyricEditor();
    BV.bindUI();
    expose();
    BV.renderFrame();
    loop();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window);
