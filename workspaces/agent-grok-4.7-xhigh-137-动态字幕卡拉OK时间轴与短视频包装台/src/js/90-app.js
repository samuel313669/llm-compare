(function (global) {
  "use strict";
  const CF = global.CF;

  let raf = 0;

  CF.seek = function (t) {
    t = CF.clamp(t, 0, CF.state.duration);
    CF.state.currentTime = t;
    if (CF.audio) {
      if (typeof CF.audioSeek === "function") CF.audioSeek(t);
      else if (typeof CF.seekAudio === "function") CF.seekAudio(t);
    }
    CF.renderFrame(t);
    CF.drawTimeline();
    CF.updateHud();
  };

  CF.play = function () {
    CF.ensureAudioContext();
    if (typeof CF.audioPlay === "function") CF.audioPlay();
    else if (CF.audio && typeof CF.audio.play === "function") CF.audio.play();
    CF.state.playing = true;
    loop();
  };

  CF.pause = function () {
    if (typeof CF.audioPause === "function") CF.audioPause();
    else if (CF.audio && typeof CF.audio.pause === "function") CF.audio.pause();
    CF.state.playing = false;
    CF.state.currentTime = CF.getCurrentTime ? CF.getCurrentTime() : CF.state.currentTime;
    CF.updateHud();
  };

  function loop() {
    if (!CF.state.playing) return;
    const t = CF.getCurrentTime ? CF.getCurrentTime() : CF.state.currentTime;
    CF.state.currentTime = t;
    if (CF.state.media.kind === "video" && CF.state.media.videoEl) {
      const v = CF.state.media.videoEl;
      if (Math.abs(v.currentTime - t) > 0.12) v.currentTime = t;
    }
    CF.renderFrame(t);
    CF.drawTimeline();
    CF.updateHud();
    if (t >= CF.state.duration - 0.02) {
      CF.pause();
      CF.seek(CF.state.duration);
      return;
    }
    raf = requestAnimationFrame(loop);
  }

  CF.loadDemo = async function () {
    CF.pause();
    CF.loadDemoData();
    if (typeof CF.useBufferPlayback === "function") CF.useBufferPlayback();
    const buf = CF.synthesizeDemoBuffer(CF.state.cues, 30, 44100);
    CF.setBuffer(buf);
    CF.layoutPreview();
    CF.renderCueList();
    CF.drawTimeline();
    CF.seek(0);
  };

  CF.boot = async function () {
    CF.bindUI();
    CF.bindTimeline();
    CF.layoutPreview();
    await CF.loadDemo();
    CF.seek(0.35);
    CF.updateHud();
    idle();
  };

  function idle() {
    if (!CF.state.playing && typeof CF.renderFrame === "function") {
      CF.renderFrame(CF.state.currentTime);
    }
    requestAnimationFrame(idle);
  }

  global.CaptionFlow = {
    state: CF.state,
    getCues: function () { return CF.getCues(); },
    setCues: function (c) { return CF.setCues(c); },
    getCueAt: function (t) { return CF.getCueAt(CF.state.cues, t == null ? CF.state.currentTime : t); },
    parseSRT: function (s) { return CF.parseSRT(s); },
    parseVTT: function (s) { return CF.parseVTT(s); },
    exportSRT: function () { return CF.exportSRT(CF.state.cues); },
    exportVTT: function () { return CF.exportVTT(CF.state.cues); },
    splitWords: function (text, start, end) { return CF.splitWords(text, start, end); },
    applyHighlights: function (cue) { return CF.applyHighlights(cue); },
    toggleWordHighlight: function (id, idx) {
      const cue = typeof id === "string" ? CF.findCue(id) : CF.state.cues[id];
      return CF.toggleWordHighlight(cue, idx);
    },
    splitCueAt: function (t) {
      const cue = CF.getCueAt(CF.state.cues, t == null ? CF.state.currentTime : t) || CF.selectedCue();
      return CF.splitCueAt(cue, t == null ? CF.state.currentTime : t);
    },
    mergeCueWithNext: function () {
      const cue = CF.selectedCue();
      const i = CF.state.cues.indexOf(cue);
      return CF.mergeCueWithNext(cue, CF.state.cues[i + 1]);
    },
    shiftCue: function (id, delta) { return CF.shiftCue(CF.findCue(id) || CF.state.cues[id], delta, CF.state.duration); },
    resizeCue: function (id, edge, time) { return CF.resizeCue(CF.findCue(id) || CF.state.cues[id], edge, time, CF.state.duration); },
    seek: function (t) { return CF.seek(t); },
    play: function () { return CF.play(); },
    pause: function () { return CF.pause(); },
    setTemplate: function (id) { return CF.setTemplate(id); },
    setAspect: function (a) { return CF.setAspect(a); },
    setSafeZone: function (on) { return CF.setSafeZone(on); },
    setStyle: function (p) { return CF.setStyle(p); },
    getPeaks: function () { return CF.audio && CF.audio.peaks; },
    getAudioStats: function () { return CF.getAudioStats(); },
    renderFrame: function (t, opt) { return CF.renderFrame(t == null ? CF.state.currentTime : t, opt); },
    samplePreview: function () { return CF.samplePreview(); },
    exportSRTFile: function () { return CF.exportSRTFile(); },
    exportVTTFile: function () { return CF.exportVTTFile(); },
    exportPNG: function (opts) { return CF.exportPNG(opts); },
    exportTransparent: function (opts) { return CF.exportTransparent(opts); },
    exportWebM: function (opts) { return CF.exportWebM(opts); },
    loadDemo: function () { return CF.loadDemo(); },
    ingestMediaFile: function (f) { return CF.ingestMediaFile(f); },
    cf: CF
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { CF.boot(); });
  } else {
    CF.boot();
  }
})(window);
