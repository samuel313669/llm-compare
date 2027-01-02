(function () {
  const themes = [
    { id: "swiss", name: "瑞士浅色" },
    { id: "cosmos", name: "深空科技" },
    { id: "sandstone", name: "暖砂杂志" },
  ];

  const stored = SlidePersist.load();
  const deck = stored || SlideDeckFactory.createPresetDeck();
  const history = SlidePersist.createHistory(deck);

  const state = {
    deck,
    slideIndex: 0,
    selectedId: null,
    themes,
    present: false,
    presentStep: 99,
    canvasScale: 1,
    kpiAnim: {},
    thumbScale: 200 / SlideUtil.SLIDE_W,
  };

  const dom = {
    canvas: document.getElementById("slideCanvas"),
    thumbs: document.getElementById("thumbStrip"),
    guides: document.getElementById("guides"),
    overlay: document.getElementById("selectionOverlay"),
    inspector: document.getElementById("inspectorBody"),
    stage: document.getElementById("stage"),
    presentRoot: document.getElementById("presentRoot"),
    presentStage: document.getElementById("presentStage"),
    laserCanvas: document.getElementById("laserCanvas"),
    inkCanvas: document.getElementById("inkCanvas"),
    progress: document.querySelector("#presentProgress .bar"),
    timer: document.getElementById("presentTimer"),
    speakerNotes: document.getElementById("speakerNotes"),
    overview: document.getElementById("overviewGrid"),
  };

  let laser, ink;
  let presentStart = 0;
  let timerIv;

  function commit(pushHist) {
    if (pushHist !== false) history.push(state.deck);
    SlidePersist.save(state.deck);
    refresh();
  }

  function currentSlide() {
    return state.deck.slides[state.slideIndex];
  }

  function getElement(elId) {
    const slide = currentSlide();
    return slide && slide.elements.find((e) => e.id === elId);
  }

  function calcCanvasScale() {
    const r = dom.stage.getBoundingClientRect();
    state.canvasScale = Math.min(r.width / SlideUtil.SLIDE_W, r.height / SlideUtil.SLIDE_H);
    return state.canvasScale;
  }

  function refreshCanvas() {
    const scale = calcCanvasScale();
    dom.canvas.innerHTML = "";
    dom.canvas.style.position = "absolute";
    dom.canvas.style.left = "50%";
    dom.canvas.style.top = "50%";
    dom.canvas.style.transform = "translate(-50%, -50%)";
    const innerW = SlideUtil.SLIDE_W * scale;
    const innerH = SlideUtil.SLIDE_H * scale;
    dom.canvas.style.width = `${innerW}px`;
    dom.canvas.style.height = `${innerH}px`;
    dom.overlay.style.width = `${innerW}px`;
    dom.overlay.style.height = `${innerH}px`;
    dom.overlay.style.left = "50%";
    dom.overlay.style.top = "50%";
    dom.overlay.style.transform = "translate(-50%, -50%)";
    dom.overlay.style.position = "absolute";
    dom.guides.style.width = `${innerW}px`;
    dom.guides.style.height = `${innerH}px`;
    dom.guides.style.left = "50%";
    dom.guides.style.top = "50%";
    dom.guides.style.transform = "translate(-50%, -50%)";
    dom.guides.style.position = "absolute";
    SlideRender.renderSlide(currentSlide(), dom.canvas, {
      scale,
      selectedId: state.selectedId,
      editable: true,
    });
    wireCanvasInteraction();
    renderSelectionHandles(scale);
  }

  function renderSelectionHandles(scale) {
    dom.overlay.innerHTML = "";
    const el = state.selectedId && getElement(state.selectedId);
    if (!el) return;
    dom.overlay.style.pointerEvents = "none";
    const box = document.createElement("div");
    box.style.cssText = `position:absolute;left:${el.x * scale}px;top:${el.y * scale}px;width:${el.w * scale}px;height:${el.h * scale}px;border:1px dashed var(--accent);pointer-events:none;`;
    ["nw", "ne", "sw", "se"].forEach((corner) => {
      const h = document.createElement("div");
      h.className = `resize-handle ${corner}`;
      h.dataset.corner = corner;
      h.style.pointerEvents = "auto";
      box.appendChild(h);
    });
    dom.overlay.appendChild(box);
    wireResize(el, box, scale);
  }

  function wireCanvasInteraction() {
    dom.canvas.querySelectorAll(".el").forEach((node) => {
      node.style.pointerEvents = "auto";
      node.addEventListener("mousedown", (ev) => {
        if (ev.target.classList.contains("resize-handle")) return;
        ev.stopPropagation();
        const id = node.dataset.elId;
        state.selectedId = id;
        const el = getElement(id);
        if (!el) return;
        const scale = state.canvasScale;
        const startX = ev.clientX;
        const startY = ev.clientY;
        const ox = el.x;
        const oy = el.y;
        const others = currentSlide().elements;

        function onMove(e) {
          let nx = ox + (e.clientX - startX) / scale;
          let ny = oy + (e.clientY - startY) / scale;
          const probe = { ...el, x: nx, y: ny };
          const ag = SlideEdit.alignGuides(others, probe, 8 / scale);
          if (ag.snapX !== null) nx = ag.snapX;
          if (ag.snapY !== null) ny = ag.snapY;
          nx = SlideEdit.snap(nx);
          ny = SlideEdit.snap(ny);
          el.x = SlideUtil.clamp(nx, 0, SlideUtil.SLIDE_W - el.w);
          el.y = SlideUtil.clamp(ny, 0, SlideUtil.SLIDE_H - el.h);
          SlideEdit.showGuides(dom.guides, ag.lines, scale);
          refreshCanvas();
          refreshInspector();
        }
        function onUp() {
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
          dom.guides.innerHTML = "";
          commit();
        }
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
        refreshCanvas();
        refreshInspector();
      });
      node.addEventListener("dblclick", (ev) => {
        ev.stopPropagation();
        if (node.dataset.type !== "text") return;
        state.selectedId = node.dataset.elId;
        refreshCanvas();
        const editable = dom.canvas.querySelector(`[data-el-id="${state.selectedId}"]`);
        if (editable) {
          editable.focus();
          editable.addEventListener(
            "blur",
            () => {
              const el = getElement(state.selectedId);
              if (el) el.content = editable.textContent;
              commit();
            },
            { once: true }
          );
        }
      });
    });
    dom.canvas.addEventListener("mousedown", () => {
      state.selectedId = null;
      refreshCanvas();
      refreshInspector();
    });
  }

  function wireResize(el, box, scale) {
    box.querySelectorAll(".resize-handle").forEach((handle) => {
      handle.addEventListener("mousedown", (ev) => {
        ev.stopPropagation();
        const corner = handle.dataset.corner;
        const sx = ev.clientX;
        const sy = ev.clientY;
        const start = { x: el.x, y: el.y, w: el.w, h: el.h };
        function onMove(e) {
          const dx = (e.clientX - sx) / scale;
          const dy = (e.clientY - sy) / scale;
          if (corner.includes("e")) el.w = Math.max(40, start.w + dx);
          if (corner.includes("s")) el.h = Math.max(40, start.h + dy);
          if (corner.includes("w")) {
            el.w = Math.max(40, start.w - dx);
            el.x = start.x + (start.w - el.w);
          }
          if (corner.includes("n")) {
            el.h = Math.max(40, start.h - dy);
            el.y = start.y + (start.h - el.h);
          }
          refreshCanvas();
          refreshInspector();
        }
        function onUp() {
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
          commit();
        }
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
      });
    });
  }

  function refreshThumbs() {
    dom.thumbs.innerHTML = "";
    state.deck.slides.forEach((slide, i) => {
      const card = document.createElement("div");
      card.className = `thumb-card${i === state.slideIndex ? " active" : ""}`;
      card.dataset.index = String(i);
      SlideRender.renderThumb(slide, card, state.thumbScale);
      const label = document.createElement("div");
      label.style.fontSize = "0.7rem";
      label.style.color = "var(--fg-muted)";
      label.textContent = `${i + 1}. ${slide.name}`;
      const actions = document.createElement("div");
      actions.className = "thumb-actions";
      actions.innerHTML = `<button type="button" data-act="dup">复制</button><button type="button" data-act="del">删</button>`;
      card.append(label, actions);
      card.addEventListener("click", (ev) => {
        if (ev.target.closest("button")) return;
        state.slideIndex = i;
        state.selectedId = null;
        refresh();
      });
      actions.querySelector('[data-act="dup"]').addEventListener("click", (e) => {
        e.stopPropagation();
        const copy = SlideUtil.deepClone(slide);
        copy.id = SlideUtil.genId("s");
        copy.elements.forEach((el) => {
          el.id = SlideUtil.genId(el.type);
        });
        state.deck.slides.splice(i + 1, 0, copy);
        state.slideIndex = i + 1;
        commit();
      });
      actions.querySelector('[data-act="del"]').addEventListener("click", (e) => {
        e.stopPropagation();
        if (state.deck.slides.length <= 1) return;
        state.deck.slides.splice(i, 1);
        state.slideIndex = Math.min(state.slideIndex, state.deck.slides.length - 1);
        commit();
      });
      card.draggable = true;
      card.addEventListener("dragstart", () => {
        card.dataset.dragIndex = String(i);
      });
      card.addEventListener("dragover", (e) => e.preventDefault());
      card.addEventListener("drop", (e) => {
        e.preventDefault();
        const from = +card.dataset.dragIndex;
        const to = i;
        if (from === to) return;
        const moved = state.deck.slides.splice(from, 1)[0];
        state.deck.slides.splice(to, 0, moved);
        state.slideIndex = to;
        commit();
      });
      dom.thumbs.appendChild(card);
    });
    const add = document.createElement("button");
    add.type = "button";
    add.textContent = "+ 新幻灯片";
    add.style.cssText = "padding:0.5rem;border:1px dashed var(--border);background:transparent;border-radius:6px;cursor:pointer;";
    add.addEventListener("click", () => {
      state.deck.slides.push({
        id: SlideUtil.genId("s"),
        name: "空白",
        transition: "fade",
        notes: "",
        elements: [
          SlideEdit.insertElement("text", null),
        ],
      });
      state.slideIndex = state.deck.slides.length - 1;
      commit();
    });
    dom.thumbs.appendChild(add);
  }

  function refreshInspector() {
    const slide = currentSlide();
    const el = state.selectedId && getElement(state.selectedId);
    dom.inspector.innerHTML = SlideEdit.buildInspector(el, slide);
    SlideEdit.wireInspector(dom.inspector, el, slide, {
      onPatch(patch) {
        if (!el) return;
        Object.assign(el, patch);
        refreshCanvas();
        refreshInspector();
        commit(false);
      },
      onSlideField(field, val) {
        slide[field] = val;
        commit();
      },
      onZ(mode) {
        const elems = slide.elements;
        const zvals = elems.map((e) => e.z || 0);
        if (mode === "front") el.z = Math.max(...zvals) + 1;
        else el.z = Math.min(...zvals) - 1;
        commit();
      },
      onDelete() {
        slide.elements = slide.elements.filter((e) => e.id !== el.id);
        state.selectedId = null;
        commit();
      },
    });
  }

  function refresh() {
    document.getElementById("deckTitle").textContent = state.deck.title;
    document.documentElement.dataset.theme = state.deck.theme || "swiss";
    document.querySelectorAll("#themePicker button").forEach((b) => {
      b.classList.toggle("active", b.dataset.theme === state.deck.theme);
    });
    refreshThumbs();
    refreshCanvas();
    refreshInspector();
  }

  function setTheme(id) {
    state.deck.theme = id;
    commit();
  }

  function moveElement(elId, patch) {
    const el = getElement(elId);
    if (!el) return;
    Object.assign(el, patch);
    commit();
  }

  function resizeElement(elId, patch) {
    moveElement(elId, patch);
  }

  function setChartData(elId, rows) {
    const el = getElement(elId);
    if (el && el.type === "chart") {
      el.rows = rows;
      commit();
    }
  }

  function getMagicMovePairs(fromIdx, toIdx) {
    const a = state.deck.slides[fromIdx];
    const b = state.deck.slides[toIdx];
    return SlideMagic.pairsForTransition(a, b);
  }

  function showPresentSlide(index, opts) {
    const slide = state.deck.slides[index];
    const scale = Math.min(window.innerWidth / SlideUtil.SLIDE_W, window.innerHeight / SlideUtil.SLIDE_H);
    dom.presentStage.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "present-slide";
    const inner = document.createElement("div");
    inner.className = "slide-inner";
    inner.style.transform = `translate(-50%, -50%) scale(${scale})`;
    inner.style.width = `${SlideUtil.SLIDE_W}px`;
    inner.style.height = `${SlideUtil.SLIDE_H}px`;
    wrap.appendChild(inner);
    const step = opts && opts.step !== undefined ? opts.step : state.presentStep;
    SlideRender.renderSlide(slide, inner, {
      scale: 1,
      present: true,
      stepVisible: step,
      kpiValues: state.kpiAnim,
    });
    const tr = slide.transition || "fade";
    wrap.classList.add(`slide-transition-${tr === "magic" ? "fade" : tr}`);
    dom.presentStage.appendChild(wrap);
    if (dom.progress) dom.progress.style.width = `${((index + 1) / state.deck.slides.length) * 100}%`;
    if (dom.speakerNotes && !dom.speakerNotes.classList.contains("hidden")) {
      dom.speakerNotes.textContent = slide.notes || "";
    }
    SlidePresent.animateKpiCounts(slide, state.kpiAnim).then(() => {
      if (inner.parentElement) SlideRender.renderSlide(slide, inner, { scale: 1, present: true, stepVisible: step, kpiValues: state.kpiAnim });
    });
  }

  function startPresent() {
    state.present = true;
    state.presentStep = 0;
    state.kpiAnim = {};
    dom.presentRoot.classList.remove("hidden");
    dom.presentRoot.setAttribute("aria-hidden", "false");
    laser = SlidePresent.initLaser(dom.laserCanvas);
    ink = SlidePresent.initInk(dom.inkCanvas);
    presentStart = Date.now();
    timerIv = setInterval(() => {
      const sec = Math.floor((Date.now() - presentStart) / 1000);
      if (dom.timer) dom.timer.textContent = SlidePresent.formatTime(sec);
    }, 500);
    showPresentSlide(state.slideIndex);
    document.documentElement.requestFullscreen?.().catch(() => {});
  }

  function exitPresent() {
    state.present = false;
    dom.presentRoot.classList.add("hidden");
    dom.overview.classList.add("hidden");
    dom.speakerNotes.classList.add("hidden");
    if (timerIv) clearInterval(timerIv);
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    refresh();
  }

  function advanceSlide(dir) {
    const maxStep = Math.max(0, ...currentSlide().elements.map((e) => e.step || 0));
    if (dir > 0 && state.presentStep < maxStep) {
      state.presentStep += 1;
      showPresentSlide(state.slideIndex);
      return;
    }
    const next = state.slideIndex + dir;
    if (next < 0 || next >= state.deck.slides.length) return;
    const from = state.deck.slides[state.slideIndex];
    const to = state.deck.slides[next];
    const pairs = SlideMagic.pairsForTransition(from, to);
    const doMagic = SlideMagic.shouldMagic(from, to, to.transition) && pairs.length && dir > 0;
    state.slideIndex = next;
    state.presentStep = 0;
    state.kpiAnim = {};
    if (doMagic) {
      const inner = dom.presentStage.querySelector(".slide-inner");
      const scale = inner ? Math.min(window.innerWidth / SlideUtil.SLIDE_W, window.innerHeight / SlideUtil.SLIDE_H) : 1;
      SlideMagic.runMagicMove(pairs, inner || dom.presentStage, scale, 650, () => showPresentSlide(state.slideIndex));
    } else {
      showPresentSlide(state.slideIndex);
    }
  }

  function exportJSON(download) {
    const text = SlidePersist.exportJSON(state.deck);
    if (download !== false) SlideUtil.downloadText("slidecraft-deck.json", text);
    return text;
  }

  function importJSON(text) {
    state.deck = SlidePersist.importJSON(text);
    state.slideIndex = 0;
    history.push(state.deck);
    commit();
  }

  function undo() {
    const d = history.undo();
    if (d) {
      state.deck = d;
      SlidePersist.save(state.deck);
      refresh();
    }
  }

  function redo() {
    const d = history.redo();
    if (d) {
      state.deck = d;
      SlidePersist.save(state.deck);
      refresh();
    }
  }

  async function renderSlideToPNG(slideIndex) {
    const idx = slideIndex === undefined ? state.slideIndex : slideIndex;
    const blob = await SlidePersist.renderSlideToPNG(state.deck.slides[idx], state.deck.theme);
    if (blob) SlideUtil.downloadBlob(`slide-${idx + 1}.png`, blob);
    return blob;
  }

  document.getElementById("themePicker").addEventListener("click", (ev) => {
    const btn = ev.target.closest("button[data-theme]");
    if (btn) setTheme(btn.dataset.theme);
  });
  document.getElementById("btnPresent").addEventListener("click", startPresent);
  document.getElementById("btnExitPresent").addEventListener("click", exitPresent);
  document.getElementById("btnUndo").addEventListener("click", undo);
  document.getElementById("btnRedo").addEventListener("click", redo);
  document.getElementById("btnExportJson").addEventListener("click", exportJSON);
  document.getElementById("btnExportPng").addEventListener("click", () => renderSlideToPNG());
  document.getElementById("btnImportJson").addEventListener("click", () => document.getElementById("importFile").click());
  document.getElementById("importFile").addEventListener("change", (ev) => {
    const f = ev.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => importJSON(reader.result);
    reader.readAsText(f);
    ev.target.value = "";
  });
  ["btnInsertText", "btnInsertKpi", "btnInsertChart", "btnInsertCode", "btnInsertShape"].forEach((id) => {
    document.getElementById(id).addEventListener("click", () => {
      const type = id.replace("btnInsert", "").toLowerCase();
      const el = SlideEdit.insertElement(type, currentSlide());
      if (el) {
        currentSlide().elements.push(el);
        state.selectedId = el.id;
        commit();
      }
    });
  });
  document.getElementById("btnLaser").addEventListener("click", function () {
    if (!laser) return;
    const on = !this.classList.contains("active");
    this.classList.toggle("active", on);
    laser.setEnabled(on);
  });
  document.getElementById("btnInk").addEventListener("click", function () {
    if (!ink) return;
    const on = !this.classList.contains("active");
    this.classList.toggle("active", on);
    ink.setEnabled(on);
  });
  document.getElementById("btnInkClear").addEventListener("click", () => ink && ink.clear());
  document.getElementById("btnNotes").addEventListener("click", () => dom.speakerNotes.classList.toggle("hidden"));
  document.getElementById("btnOverview").addEventListener("click", () => {
    dom.overview.classList.toggle("hidden");
    if (!dom.overview.classList.contains("hidden")) {
      dom.overview.innerHTML = "";
      state.deck.slides.forEach((slide, i) => {
        const cell = document.createElement("div");
        cell.className = "overview-cell";
        SlideRender.renderThumb(slide, cell, 280 / SlideUtil.SLIDE_W);
        cell.addEventListener("click", () => {
          state.slideIndex = i;
          dom.overview.classList.add("hidden");
          showPresentSlide(i);
        });
        dom.overview.appendChild(cell);
      });
    }
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "F5" && !state.present) {
      ev.preventDefault();
      startPresent();
    }
    if (!state.present) {
      if ((ev.ctrlKey || ev.metaKey) && ev.key === "z") {
        ev.preventDefault();
        ev.shiftKey ? redo() : undo();
      }
      return;
    }
    if (ev.key === "Escape") exitPresent();
    if (ev.key === "ArrowRight" || ev.key === " " || ev.key === "PageDown") {
      ev.preventDefault();
      advanceSlide(1);
    }
    if (ev.key === "ArrowLeft" || ev.key === "PageUp") {
      ev.preventDefault();
      advanceSlide(-1);
    }
  });

  window.addEventListener("resize", () => {
    if (!state.present) refreshCanvas();
  });

  window.SlideEdit = SlideEdit;
  window.SlideMagic = SlideMagic;
  window.SlideCharts = SlideCharts;

  window.SlideCraft = {
    state,
    getDeck: () => SlideUtil.deepClone(state.deck),
    setTheme,
    selectElement: (id) => {
      state.selectedId = id;
      refresh();
    },
    getElement,
    moveElement,
    resizeElement,
    setChartData,
    startPresent,
    exitPresent,
    advanceSlide,
    getMagicMovePairs,
    exportJSON,
    importJSON,
    undo,
    redo,
    renderSlideToPNG,
  };

  refresh();
  history.push(state.deck);
})();