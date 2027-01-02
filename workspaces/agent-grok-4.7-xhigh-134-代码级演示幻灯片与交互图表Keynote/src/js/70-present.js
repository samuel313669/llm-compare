(function (global) {
  "use strict";

  const SC = global.SC;
  let laserPts = [];
  let laserRaf = 0;
  let drawing = false;
  let inkStrokes = [];
  let timerId = 0;
  let transitioning = false;

  function slide() {
    return SC.state.deck.slides[SC.state.present.index];
  }

  function maxStep(s) {
    return (s.elements || []).reduce(function (m, e) { return Math.max(m, e.step || 0); }, 0);
  }

  function fitPresent() {
    const stage = SC.qs("#present-stage");
    if (!stage) return;
    const scale = stage.clientWidth / SC.SLIDE_W;
    ["#present-from", "#present-to", "#magic-layer"].forEach(function (sel) {
      const n = SC.qs(sel);
      n.style.transform = "scale(" + scale + ")";
      n.style.transformOrigin = "top left";
      n.style.width = SC.SLIDE_W + "px";
      n.style.height = SC.SLIDE_H + "px";
    });
    resizeCanvases();
  }

  function resizeCanvases() {
    const stage = SC.qs("#present-stage");
    ["#laser-canvas", "#ink-canvas"].forEach(function (sel) {
      const c = SC.qs(sel);
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.floor(stage.clientWidth * dpr);
      c.height = Math.floor(stage.clientHeight * dpr);
      c.style.width = stage.clientWidth + "px";
      c.style.height = stage.clientHeight + "px";
      const ctx = c.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    });
    redrawInk();
  }

  function updateChrome() {
    const total = SC.state.deck.slides.length;
    const i = SC.state.present.index;
    SC.qs("#present-progress i").style.width = ((i + 1) / total) * 100 + "%";
    SC.qs("#notes-float-body").textContent = slide().notes || "（本页无备注）";
    const ov = SC.qs("#overview-grid");
    if (!SC.qs("#overview").hidden) renderOverview();
  }

  function renderOverview() {
    const grid = SC.qs("#overview-grid");
    grid.innerHTML = "";
    const theme = SC.themeOf(SC.state.deck);
    SC.state.deck.slides.forEach(function (s, i) {
      const card = document.createElement("div");
      card.className = "overview-card" + (i === SC.state.present.index ? " is-active" : "");
      const frame = document.createElement("div");
      frame.className = "thumb-frame";
      const root = document.createElement("div");
      SC.renderSlide(s, theme, root, {});
      frame.appendChild(root);
      card.appendChild(frame);
      const meta = document.createElement("div");
      meta.className = "thumb-meta";
      meta.style.color = "#ddd";
      meta.textContent = i + 1 + "  " + (s.name || "");
      card.appendChild(meta);
      card.addEventListener("click", function () {
        SC.state.present.index = i;
        SC.state.present.step = maxStep(s);
        SC.toggleOverview(false);
        SC.showPresentSlide(s, { step: SC.state.present.step });
        updateChrome();
      });
      grid.appendChild(card);
      requestAnimationFrame(function () {
        root.style.transform = "scale(" + frame.clientWidth / SC.SLIDE_W + ")";
        root.style.transformOrigin = "top left";
      });
    });
  }

  function tickTimer() {
    const sec = Math.floor((Date.now() - SC.state.present.startedAt) / 1000);
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    SC.qs("#present-timer").textContent = m + ":" + s;
  }

  SC.startPresent = function () {
    SC.state.mode = "present";
    SC.state.present = {
      index: SC.state.slideIndex,
      step: 0,
      laser: false,
      ink: false,
      startedAt: Date.now(),
    };
    const root = SC.qs("#present-root");
    root.hidden = false;
    document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(function () {});
    inkStrokes = [];
    laserPts = [];
    fitPresent();
    const s = slide();
    const ms = maxStep(s);
    SC.state.present.step = ms || 99;
    SC.showPresentSlide(s, { step: SC.state.present.step });
    updateChrome();
    tickTimer();
    timerId = setInterval(tickTimer, 500);
    loopLaser();
  };

  SC.exitPresent = function () {
    SC.state.mode = "edit";
    SC.qs("#present-root").hidden = true;
    SC.qs("#present-root").classList.remove("tool-laser", "tool-ink");
    SC.state.slideIndex = SC.state.present.index;
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    clearInterval(timerId);
    cancelAnimationFrame(laserRaf);
    SC.renderAll();
  };

  let pendingDelta = 0;

  function go(delta) {
    if (transitioning) {
      pendingDelta = delta;
      return;
    }
    const s = slide();
    const ms = maxStep(s);
    if (delta > 0 && ms && SC.state.present.step < ms) {
      SC.state.present.step += 1;
      SC.showPresentSlide(s, { step: SC.state.present.step });
      return;
    }
    if (delta < 0 && ms && SC.state.present.step > 0 && SC.state.present.step !== 99) {
      SC.state.present.step -= 1;
      SC.showPresentSlide(s, { step: SC.state.present.step });
      return;
    }
    const next = SC.state.present.index + delta;
    if (next < 0 || next >= SC.state.deck.slides.length) return;
    const from = slide();
    SC.state.present.index = next;
    const to = slide();
    const nextMax = maxStep(to);
    SC.state.present.step = delta > 0 ? (nextMax ? 0 : 99) : (nextMax || 99);
    transitioning = true;
    SC.runTransition(from, to, to.transition, function () {
      transitioning = false;
      if (delta > 0 && nextMax) SC.showPresentSlide(to, { step: 0 });
      updateChrome();
      if (pendingDelta) {
        const d = pendingDelta;
        pendingDelta = 0;
        go(d);
      }
    });
    updateChrome();
  }

  SC.nextPresent = function () { go(1); };
  SC.prevPresent = function () { go(-1); };

  SC.setLaser = function (on) {
    SC.state.present.laser = !!on;
    if (on) SC.setHighlighter(false);
    SC.qs("#present-root").classList.toggle("tool-laser", !!on);
    SC.qs("#tool-laser").classList.toggle("is-on", !!on);
  };

  SC.setHighlighter = function (on) {
    SC.state.present.ink = !!on;
    if (on) SC.setLaser(false);
    SC.qs("#present-root").classList.toggle("tool-ink", !!on);
    SC.qs("#tool-ink").classList.toggle("is-on", !!on);
  };

  SC.clearAnnotations = function () {
    inkStrokes = [];
    redrawInk();
  };

  SC.toggleNotes = function (force) {
    const n = SC.qs("#notes-float");
    n.hidden = force == null ? !n.hidden : !force;
  };

  SC.toggleOverview = function (force) {
    const n = SC.qs("#overview");
    const show = force == null ? n.hidden : !!force;
    n.hidden = !show;
    if (show) renderOverview();
  };

  function loopLaser() {
    const canvas = SC.qs("#laser-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    const now = SC.now();
    laserPts = laserPts.filter(function (p) { return now - p.t < 520; });
    laserPts.forEach(function (p, i) {
      const age = (now - p.t) / 520;
      const r = 10 + (1 - age) * 10;
      ctx.beginPath();
      ctx.fillStyle = "rgba(255, 40, 40," + (0.55 * (1 - age)) + ")";
      ctx.shadowColor = "rgba(255, 30, 30, 0.9)";
      ctx.shadowBlur = 18;
      ctx.arc(p.x, p.y, r * (0.4 + 0.6 * (i / Math.max(1, laserPts.length))), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.shadowBlur = 0;
    laserRaf = requestAnimationFrame(loopLaser);
  }

  function redrawInk() {
    const canvas = SC.qs("#ink-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    inkStrokes.forEach(function (st) {
      if (st.pts.length < 2) return;
      ctx.beginPath();
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.globalAlpha = 0.55;
      ctx.moveTo(st.pts[0].x, st.pts[0].y);
      for (let i = 1; i < st.pts.length; i++) ctx.lineTo(st.pts[i].x, st.pts[i].y);
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
  }

  function stagePoint(evt) {
    const rect = SC.qs("#present-stage").getBoundingClientRect();
    return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
  }

  SC.bindPresent = function () {
    SC.qs("#btn-play").addEventListener("click", SC.startPresent);
    SC.qs("#tool-exit").addEventListener("click", SC.exitPresent);
    SC.qs("#tool-laser").addEventListener("click", function () { SC.setLaser(!SC.state.present.laser); });
    SC.qs("#tool-ink").addEventListener("click", function () { SC.setHighlighter(!SC.state.present.ink); });
    SC.qs("#tool-clear").addEventListener("click", SC.clearAnnotations);
    SC.qs("#tool-notes").addEventListener("click", function () { SC.toggleNotes(); });
    SC.qs("#tool-overview").addEventListener("click", function () { SC.toggleOverview(); });

    const stage = SC.qs("#present-stage");
    stage.addEventListener("pointermove", function (evt) {
      if (SC.state.mode !== "present") return;
      const p = stagePoint(evt);
      if (SC.state.present.laser) laserPts.push({ x: p.x, y: p.y, t: SC.now() });
      if (drawing && SC.state.present.ink) {
        inkStrokes[inkStrokes.length - 1].pts.push(p);
        redrawInk();
      }
    });
    stage.addEventListener("pointerdown", function (evt) {
      if (SC.state.mode !== "present") return;
      if (SC.state.present.ink) {
        drawing = true;
        inkStrokes.push({
          color: SC.qs("#ink-color").value,
          width: Number(SC.qs("#ink-width").value) || 12,
          pts: [stagePoint(evt)],
        });
      } else if (!SC.state.present.laser && !evt.target.closest(".present-toolbar")) {
        SC.nextPresent();
      }
    });
    window.addEventListener("pointerup", function () { drawing = false; });

    window.addEventListener("keydown", function (evt) {
      if (evt.key === "F5") {
        evt.preventDefault();
        if (SC.state.mode === "present") SC.exitPresent();
        else SC.startPresent();
        return;
      }
      if (SC.state.mode !== "present") return;
      if (evt.key === "Escape") {
        if (!SC.qs("#overview").hidden) SC.toggleOverview(false);
        else SC.exitPresent();
      } else if (evt.key === "ArrowRight" || evt.key === " " || evt.key === "PageDown") {
        evt.preventDefault();
        SC.nextPresent();
      } else if (evt.key === "ArrowLeft" || evt.key === "PageUp") {
        evt.preventDefault();
        SC.prevPresent();
      } else if (evt.key.toLowerCase() === "l") {
        SC.setLaser(!SC.state.present.laser);
      } else if (evt.key.toLowerCase() === "n") {
        SC.toggleNotes();
      } else if (evt.key.toLowerCase() === "o") {
        SC.toggleOverview();
      }
    });

    window.addEventListener("resize", function () {
      if (SC.state.mode === "present") fitPresent();
    });
  };
})(window);
