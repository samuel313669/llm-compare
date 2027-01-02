(function () {
  "use strict";

  const ENG = globalThis.__HANZI_ENGINE_EXPORT__;
  const {
    CHAR_DB, ERAS, ERA_KEYS, findChar, getMorphedStrokes, getResampledChar,
    buildRibbonPath, eraKeyFromMorphT, getStrokeGuide, clamp,
  } = ENG;

  const $ = (id) => document.getElementById(id);

  const state = {
    mode: "evolution",
    char: "日",
    morphT: 0,
    playing: false,
    playDir: 1,
    filterLiushu: "all",
    filterDiff: "all",
    query: "",
    traceStyle: "regular",
    studioChar: "日",
    brush: "wolf",
    inkDensity: 62,
    inkLevel: 1,
    autoDip: true,
    grid: "mi",
    traceMode: "red",
    traceOpacity: 0.28,
    sfx: true,
    paper: "raw",
    inscription: false,
    strokeGuide: false,
    sealMode: false,
    sealStyle: "zhu",
    sealText: "清赏",
    stamps: [],
    strokes: [],
    redo: [],
    drawing: false,
    exportOrient: "scroll",
  };

  let playRaf = 0;
  let lastPlayTs = 0;

  function currentRec() {
    return findChar(state.char);
  }

  function eraInfo(morphT) {
    const key = eraKeyFromMorphT(morphT);
    return ERAS.find((e) => e.key === key) || ERAS[0];
  }

  function renderStrokeGroup(svgGroup, rec, morphT, fill) {
    const { strokes, eraFloat } = getMorphedStrokes(rec, morphT);
    const ns = "http://www.w3.org/2000/svg";
    while (svgGroup.firstChild) svgGroup.removeChild(svgGroup.firstChild);
    strokes.forEach((st) => {
      const d = buildRibbonPath(st.pts, eraFloat, st.closed, st.w);
      if (!d) return;
      const p = document.createElementNS(ns, "path");
      p.setAttribute("d", d);
      p.setAttribute("fill", fill || "#1e1c1a");
      p.setAttribute("fill-rule", "evenodd");
      svgGroup.appendChild(p);
    });
  }

  function makeThumbSvg(rec, eraKey) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 200 200");
    const g = document.createElementNS(ns, "g");
    svg.appendChild(g);
    const t = ERA_KEYS.indexOf(eraKey) * 250;
    renderStrokeGroup(g, rec, t, "#1e1c1a");
    return svg;
  }

  function foldPinyin(s) {
    return String(s || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/ü/g, "v");
  }

  function filteredChars() {
    const raw = state.query.trim();
    const q = foldPinyin(raw);
    return CHAR_DB.filter((c) => {
      if (state.filterLiushu !== "all" && c.liushu !== state.filterLiushu) return false;
      if (state.filterDiff !== "all" && c.difficulty !== state.filterDiff) return false;
      if (!q) return true;
      return (
        c.char.indexOf(raw) >= 0 ||
        foldPinyin(c.pinyin).indexOf(q) >= 0 ||
        c.benyi.indexOf(raw) >= 0 ||
        c.liushu.indexOf(raw) >= 0
      );
    });
  }

  function renderCharGrid() {
    const grid = $("char-grid");
    const list = filteredChars();
    $("char-count").textContent = list.length + " 字";
    grid.innerHTML = "";
    list.forEach((c) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "char-cell" + (c.char === state.char ? " active" : "");
      btn.setAttribute("role", "option");
      btn.dataset.char = c.char;
      btn.innerHTML = c.char + "<small>" + c.liushu + "</small>";
      btn.addEventListener("click", () => selectChar(c.char));
      grid.appendChild(btn);
    });
  }

  function renderEraStrip() {
    const rec = currentRec();
    const strip = $("era-strip");
    strip.innerHTML = "";
    ERAS.forEach((era, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "era-thumb" + (eraKeyFromMorphT(state.morphT) === era.key ? " active" : "");
      btn.dataset.era = era.key;
      btn.appendChild(makeThumbSvg(rec, era.key));
      const name = document.createElement("span");
      name.textContent = era.name;
      const years = document.createElement("em");
      years.textContent = era.span;
      btn.appendChild(name);
      btn.appendChild(years);
      btn.addEventListener("click", () => animateMorphTo(idx * 250));
      strip.appendChild(btn);
    });
  }

  function renderTimelineLabels() {
    const box = $("timeline-labels");
    box.innerHTML = ERAS.map((e) => "<span>" + e.short + "</span>").join("");
    const grid = $("morph-grid");
    const ns = "http://www.w3.org/2000/svg";
    while (grid.firstChild) grid.removeChild(grid.firstChild);
    [50, 100, 150].forEach((v) => {
      const h = document.createElementNS(ns, "line");
      h.setAttribute("x1", "16"); h.setAttribute("x2", "184");
      h.setAttribute("y1", String(v)); h.setAttribute("y2", String(v));
      const w = document.createElementNS(ns, "line");
      w.setAttribute("y1", "16"); w.setAttribute("y2", "184");
      w.setAttribute("x1", String(v)); w.setAttribute("x2", String(v));
      grid.appendChild(h); grid.appendChild(w);
    });
  }

  function renderOrigin() {
    const rec = currentRec();
    $("stage-char-title").textContent = rec.char;
    $("stage-pinyin").textContent = rec.pinyin;
    $("stage-liushu").textContent = rec.liushu;
    const era = eraInfo(state.morphT);
    $("stage-era-label").textContent = era.name + " · " + era.span;
    $("timeline-year").textContent = era.years;
    $("origin-liushu").textContent = rec.liushu;
    $("origin-structure").textContent = rec.structure;
    $("origin-diff").textContent = rec.difficulty;
    $("origin-benyi").textContent = rec.benyi;
    $("origin-yinshen").textContent = rec.yinshen;
    $("origin-explain").textContent = rec.explain;
    $("origin-classics").textContent = rec.classics;
    $("origin-radicals").innerHTML = rec.radicals.map((r) => "<span>" + r + "</span>").join("");
  }

  function renderMorph() {
    renderStrokeGroup($("morph-strokes"), currentRec(), state.morphT, "#1e1c1a");
    $("era-slider").value = String(Math.round(state.morphT));
    const key = eraKeyFromMorphT(state.morphT);
    document.querySelectorAll(".era-thumb").forEach((el) => {
      el.classList.toggle("active", el.dataset.era === key);
    });
    const era = eraInfo(state.morphT);
    $("stage-era-label").textContent = era.name + " · " + era.span;
    $("timeline-year").textContent = era.years;
  }

  function selectChar(ch) {
    state.char = ch;
    renderCharGrid();
    renderEraStrip();
    renderOrigin();
    renderMorph();
  }

  function setMorphT(t) {
    state.morphT = clamp(t, 0, 1000);
    renderMorph();
  }

  function animateMorphTo(target) {
    stopPlay();
    const from = state.morphT;
    const start = performance.now();
    const dur = 520;
    function step(now) {
      const t = clamp((now - start) / dur, 0, 1);
      const e = 1 - Math.pow(1 - t, 3);
      setMorphT(from + (target - from) * e);
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function stopPlay() {
    state.playing = false;
    $("btn-play").textContent = "播放演进";
    if (playRaf) cancelAnimationFrame(playRaf);
    playRaf = 0;
  }

  function togglePlay() {
    if (state.playing) {
      stopPlay();
      return;
    }
    state.playing = true;
    $("btn-play").textContent = "暂停演进";
    lastPlayTs = performance.now();
    const tick = (now) => {
      if (!state.playing) return;
      const dt = now - lastPlayTs;
      lastPlayTs = now;
      let next = state.morphT + state.playDir * dt * 0.12;
      if (next >= 1000) { next = 1000; state.playDir = -1; }
      if (next <= 0) { next = 0; state.playDir = 1; }
      setMorphT(next);
      playRaf = requestAnimationFrame(tick);
    };
    playRaf = requestAnimationFrame(tick);
  }

  function setMode(mode) {
    state.mode = mode;
    const evo = mode === "evolution";
    $("view-evolution").classList.toggle("active", evo);
    $("view-studio").classList.toggle("active", !evo);
    $("tab-evolution").classList.toggle("active", evo);
    $("tab-studio").classList.toggle("active", !evo);
    $("tab-evolution").setAttribute("aria-selected", evo ? "true" : "false");
    $("tab-studio").setAttribute("aria-selected", evo ? "false" : "true");
    if (!evo && window.HanziStudio && typeof window.HanziStudio._onEnterStudio === "function") {
      window.HanziStudio._onEnterStudio();
    }
    if (!evo) {
      requestAnimationFrame(() => resizeStudio());
    }
  }

  function loadToStudio() {
    state.studioChar = state.char;
    state.traceStyle = $("trace-style").value;
    $("studio-char").textContent = state.studioChar;
    $("studio-style").textContent = state.traceStyle === "seal" ? "小篆" : "楷书";
    setMode("studio");
  }

  function bindMuseum() {
    $("tab-evolution").addEventListener("click", () => setMode("evolution"));
    $("tab-studio").addEventListener("click", () => setMode("studio"));
    $("char-search").addEventListener("input", (e) => {
      state.query = e.target.value;
      renderCharGrid();
    });
    $("filter-liushu").addEventListener("change", (e) => {
      state.filterLiushu = e.target.value;
      renderCharGrid();
    });
    $("filter-diff").addEventListener("change", (e) => {
      state.filterDiff = e.target.value;
      renderCharGrid();
    });
    $("era-slider").addEventListener("input", (e) => {
      stopPlay();
      setMorphT(Number(e.target.value));
    });
    $("btn-play").addEventListener("click", togglePlay);
    $("btn-load-studio").addEventListener("click", loadToStudio);
    $("trace-style").addEventListener("change", (e) => {
      state.traceStyle = e.target.value;
    });
  }

  const BRUSHES = {
    wolf: { base: 8.5, min: 1.3, max: 17, drySpeed: 1.35, strands: 5 },
    sheep: { base: 14, min: 3.2, max: 30, drySpeed: 1.85, strands: 4 },
    mixed: { base: 11, min: 2.1, max: 23, drySpeed: 1.55, strands: 4 },
  };

  const studio = {
    ready: false,
    cssW: 0,
    cssH: 0,
    dpr: 1,
    paperCanvas: null,
    inkCanvas: null,
    overlayCanvas: null,
    paperCtx: null,
    inkCtx: null,
    overlayCtx: null,
    lastPt: null,
    lastTs: 0,
    current: null,
    audio: null,
    bleedRaf: 0,
    guideIdx: 0,
    guideT: 0,
    guideRaf: 0,
  };

  function hash2(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function inkLabel(v) {
    if (v < 34) return "淡墨";
    if (v < 70) return "浓墨";
    return "焦墨";
  }

  function inkRGBA(density, alpha) {
    const d = density / 100;
    const c = Math.round(18 + (1 - d) * 70);
    return "rgba(" + c + "," + Math.round(c * 0.96) + "," + Math.round(c * 0.9) + "," + alpha + ")";
  }

  function ensureAudio() {
    if (!state.sfx) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!studio.audio) studio.audio = new AC();
    if (studio.audio.state === "suspended") studio.audio.resume();
    return studio.audio;
  }

  function playTone(kind) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (kind === "ink") {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(180, now);
      o.frequency.exponentialRampToValueAtTime(90, now + 0.08);
      g.gain.setValueAtTime(0.03, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      o.connect(g); g.connect(ctx.destination);
      o.start(now); o.stop(now + 0.13);
    } else if (kind === "erase") {
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.18, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const src = ctx.createBufferSource();
      const f = ctx.createBiquadFilter();
      const g = ctx.createGain();
      src.buffer = buffer;
      f.type = "bandpass";
      f.frequency.value = 900;
      g.gain.value = 0.05;
      src.connect(f); f.connect(g); g.connect(ctx.destination);
      src.start();
    } else if (kind === "stamp") {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(420, now);
      o.frequency.exponentialRampToValueAtTime(140, now + 0.09);
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      o.connect(g); g.connect(ctx.destination);
      o.start(now); o.stop(now + 0.13);
    }
  }

  function paperPalette() {
    if (state.paper === "gold") return { base: "#efe0b8", fiber: "rgba(120,86,32,0.10)", speck: "rgba(154,124,72,0.28)" };
    if (state.paper === "blue") return { base: "#e4ece8", fiber: "rgba(70,96,90,0.10)", speck: "rgba(90,120,112,0.16)" };
    return { base: "#f3ead8", fiber: "rgba(92,74,46,0.11)", speck: "rgba(80,64,40,0.12)" };
  }

  function drawPaper() {
    const ctx = studio.paperCtx;
    const w = studio.cssW;
    const h = studio.cssH;
    if (!ctx || !w || !h) return;
    const pal = paperPalette();
    ctx.setTransform(studio.dpr, 0, 0, studio.dpr, 0, 0);
    ctx.fillStyle = pal.base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      const x = hash2(i, 2.2) * w;
      const y = hash2(i, 7.7) * h;
      const len = 6 + hash2(i, 3.1) * 16;
      const ang = hash2(i, 9.4) * Math.PI;
      ctx.strokeStyle = pal.fiber;
      ctx.lineWidth = 0.6 + hash2(i, 1.4) * 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(ang) * len * 0.5, y + Math.sin(ang) * len * 0.4, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
    for (let i = 0; i < 900; i++) {
      const x = hash2(i, 11.1) * w;
      const y = hash2(i, 13.3) * h;
      ctx.fillStyle = pal.speck;
      ctx.fillRect(x, y, 1.1, 1.1);
    }
    if (state.paper === "gold") {
      for (let i = 0; i < 80; i++) {
        ctx.fillStyle = "rgba(196,154,64," + (0.18 + hash2(i, 4) * 0.25) + ")";
        ctx.beginPath();
        ctx.arc(hash2(i, 21) * w, hash2(i, 22) * h, 0.8 + hash2(i, 23) * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const vg = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.2, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vg.addColorStop(0, "rgba(255,255,255,0)");
    vg.addColorStop(1, "rgba(80,60,30,0.08)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  function paperSquare() {
    const s = Math.min(studio.cssW, studio.cssH) * 0.78;
    return {
      x: (studio.cssW - s) / 2,
      y: (studio.cssH - s) / 2,
      s: s,
    };
  }

  function drawGrid(ctx) {
    const box = paperSquare();
    ctx.save();
    ctx.strokeStyle = "rgba(184, 50, 39, 0.28)";
    ctx.lineWidth = 1;
    if (state.grid === "none") {
      ctx.restore();
      return;
    }
    ctx.strokeRect(box.x, box.y, box.s, box.s);
    if (state.grid === "mi" || state.grid === "jiu") {
      ctx.beginPath();
      ctx.moveTo(box.x + box.s / 2, box.y);
      ctx.lineTo(box.x + box.s / 2, box.y + box.s);
      ctx.moveTo(box.x, box.y + box.s / 2);
      ctx.lineTo(box.x + box.s, box.y + box.s / 2);
      ctx.stroke();
    }
    if (state.grid === "mi") {
      ctx.beginPath();
      ctx.moveTo(box.x, box.y);
      ctx.lineTo(box.x + box.s, box.y + box.s);
      ctx.moveTo(box.x + box.s, box.y);
      ctx.lineTo(box.x, box.y + box.s);
      ctx.stroke();
    }
    if (state.grid === "jiu") {
      ctx.beginPath();
      for (let i = 1; i <= 2; i++) {
        ctx.moveTo(box.x + (box.s * i) / 3, box.y);
        ctx.lineTo(box.x + (box.s * i) / 3, box.y + box.s);
        ctx.moveTo(box.x, box.y + (box.s * i) / 3);
        ctx.lineTo(box.x + box.s, box.y + (box.s * i) / 3);
      }
      ctx.stroke();
    }
    if (state.grid === "hui") {
      const m = box.s * 0.18;
      ctx.strokeRect(box.x + m, box.y + m, box.s - m * 2, box.s - m * 2);
      ctx.beginPath();
      ctx.moveTo(box.x + box.s / 2, box.y + m);
      ctx.lineTo(box.x + box.s / 2, box.y + box.s - m);
      ctx.moveTo(box.x + m, box.y + box.s / 2);
      ctx.lineTo(box.x + box.s - m, box.y + box.s / 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTraceChar(ctx) {
    if (state.traceMode === "off") return;
    const rec = findChar(state.studioChar);
    const morphT = state.traceStyle === "seal" ? 500 : 1000;
    const { strokes, eraFloat } = getMorphedStrokes(rec, morphT);
    const box = paperSquare();
    const scale = (box.s * 0.78) / 200;
    const ox = box.x + box.s * 0.11;
    const oy = box.y + box.s * 0.11;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    ctx.globalAlpha = state.traceOpacity;
    ctx.fillStyle = state.traceMode === "gray" ? "#6d675f" : "#b83227";
    strokes.forEach((st) => {
      const d = buildRibbonPath(st.pts, eraFloat, st.closed, st.w);
      if (d) ctx.fill(new Path2D(d), "evenodd");
    });
    ctx.restore();
  }

  function drawGuide(ctx) {
    if (!state.strokeGuide) return;
    const rec = findChar(state.studioChar);
    const guides = getStrokeGuide(rec);
    const box = paperSquare();
    const scale = (box.s * 0.78) / 200;
    const ox = box.x + box.s * 0.11;
    const oy = box.y + box.s * 0.11;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    guides.forEach((g, idx) => {
      ctx.beginPath();
      const pts = g.pts;
      if (!pts.length) return;
      ctx.moveTo(pts[0][0], pts[0][1]);
      const upto = idx < studio.guideIdx ? pts.length - 1 : idx === studio.guideIdx ? Math.floor(studio.guideT * (pts.length - 1)) : -1;
      for (let i = 1; i <= upto; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.strokeStyle = idx < studio.guideIdx ? "rgba(30,28,26,0.45)" : "rgba(184,50,39,0.85)";
      ctx.lineWidth = idx === studio.guideIdx ? 3.2 : 2.2;
      if (upto >= 1) ctx.stroke();
      if (idx === studio.guideIdx && upto >= 0) {
        const p = pts[Math.max(0, upto)];
        ctx.fillStyle = "#b83227";
        ctx.beginPath();
        ctx.arc(p[0], p[1], 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.restore();
  }

  function drawInscription(ctx) {
    if (!state.inscription) return;
    const text = ($("inscription-text").value || "临古一过").slice(0, 16);
    const year = ganzhiYear(new Date().getFullYear()) + "年";
    ctx.save();
    ctx.fillStyle = "rgba(30,28,26,0.78)";
    ctx.font = "18px KaiTi, STKaiti, serif";
    ctx.textAlign = "center";
    const x = studio.cssW - 28;
    let y = 36;
    for (let i = 0; i < text.length; i++) {
      ctx.fillText(text[i], x, y);
      y += 22;
    }
    y += 10;
    ctx.font = "14px KaiTi, STKaiti, serif";
    for (let i = 0; i < year.length; i++) {
      ctx.fillText(year[i], x, y);
      y += 18;
    }
    ctx.restore();
  }

  function ganzhiYear(year) {
    const gan = "甲乙丙丁戊己庚辛壬癸";
    const zhi = "子丑寅卯辰巳午未申酉戌亥";
    return gan[(year - 4) % 10] + zhi[(year - 4) % 12];
  }

  function drawStamps(ctx) {
    state.stamps.forEach((st) => {
      if (st.img) ctx.drawImage(st.img, st.x, st.y, st.size, st.size);
    });
  }

  function drawOverlay() {
    const ctx = studio.overlayCtx;
    if (!ctx) return;
    ctx.setTransform(studio.dpr, 0, 0, studio.dpr, 0, 0);
    ctx.clearRect(0, 0, studio.cssW, studio.cssH);
    drawGrid(ctx);
    drawTraceChar(ctx);
    drawGuide(ctx);
    drawInscription(ctx);
    drawStamps(ctx);
  }

  function stampBrush(ctx, p, stroke, prev) {
    const dens = stroke.density;
    const dry = p.speed > BRUSHES[stroke.brush].drySpeed || p.ink < 0.24;
    const alpha = 0.16 + (dens / 100) * 0.62;
    if (dry) {
      const strands = BRUSHES[stroke.brush].strands;
      let ang = 0;
      if (prev) ang = Math.atan2(p.y - prev.y, p.x - prev.x);
      const nx = Math.cos(ang + Math.PI / 2);
      const ny = Math.sin(ang + Math.PI / 2);
      for (let i = 0; i < strands; i++) {
        const n = hash2(p.x * 0.17 + i, p.y * 0.13);
        if (n < 0.18) continue;
        const off = (i - (strands - 1) / 2) * p.w * 0.16;
        ctx.fillStyle = inkRGBA(dens, alpha * (0.35 + n * 0.4));
        ctx.beginPath();
        ctx.ellipse(p.x + nx * off, p.y + ny * off, Math.max(0.6, p.w * 0.11), Math.max(0.4, p.w * 0.07), ang, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const g = ctx.createRadialGradient(p.x, p.y, p.w * 0.08, p.x, p.y, p.w * 0.58);
      g.addColorStop(0, inkRGBA(dens, alpha));
      g.addColorStop(0.7, inkRGBA(dens, alpha * 0.45));
      g.addColorStop(1, inkRGBA(dens, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.w * 0.52, p.w * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function paintStroke(ctx, stroke) {
    const pts = stroke.points;
    if (!pts.length) return;
    stampBrush(ctx, pts[0], stroke, null);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(1, Math.ceil(dist / 1.35));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        stampBrush(ctx, {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          w: a.w + (b.w - a.w) * t,
          speed: a.speed + (b.speed - a.speed) * t,
          ink: a.ink + (b.ink - a.ink) * t,
        }, stroke, a);
      }
    }
  }

  function replayInk() {
    const ctx = studio.inkCtx;
    if (!ctx) return;
    ctx.setTransform(studio.dpr, 0, 0, studio.dpr, 0, 0);
    ctx.clearRect(0, 0, studio.cssW, studio.cssH);
    state.strokes.forEach((st) => paintStroke(ctx, st));
  }

  function resizeStudio() {
    const wrap = $("paper-wrap");
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(320, Math.floor(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    studio.cssW = w;
    studio.cssH = h;
    studio.dpr = dpr;
    [studio.paperCanvas, studio.inkCanvas, studio.overlayCanvas].forEach((c) => {
      c.width = Math.floor(w * dpr);
      c.height = Math.floor(h * dpr);
    });
    studio.paperCtx = studio.paperCanvas.getContext("2d");
    studio.inkCtx = studio.inkCanvas.getContext("2d");
    studio.overlayCtx = studio.overlayCanvas.getContext("2d");
    drawPaper();
    replayInk();
    drawOverlay();
  }

  function canvasPoint(e) {
    const r = studio.overlayCanvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * studio.cssW,
      y: ((e.clientY - r.top) / r.height) * studio.cssH,
    };
  }

  function widthFrom(e, speed, pressHold) {
    const b = BRUSHES[state.brush];
    let pressure;
    if (e && e.pointerType === "pen" && e.pressure > 0) pressure = e.pressure;
    else pressure = clamp(0.92 - speed * 0.22, 0.16, 0.96);
    if (pressHold) pressure = Math.min(1, pressure + 0.18);
    const w = b.min + (b.max - b.min) * pressure * (0.55 + state.inkLevel * 0.45);
    return clamp(w, b.min, b.max);
  }

  function updateInkUI() {
    $("ink-level").style.width = Math.round(state.inkLevel * 100) + "%";
    $("ink-level-text").textContent = Math.round(state.inkLevel * 100) + "%";
    $("ink-density-val").textContent = inkLabel(state.inkDensity);
  }

  function dipInk() {
    state.inkLevel = 1;
    updateInkUI();
    playTone("ink");
  }

  function sealChars(text) {
    const chars = Array.from((text || "印").replace(/\s/g, "")).slice(0, 4);
    return chars.length ? chars : ["印"];
  }

  function drawSealGlyphs(ctx, chars, size, color) {
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const n = chars.length;
    ctx.font = "bold " + Math.round(size * (n === 1 ? 0.52 : n === 2 ? 0.34 : 0.28)) + "px KaiTi, STKaiti, serif";
    if (n === 1) {
      ctx.fillText(chars[0], size / 2, size / 2 + size * 0.03);
    } else if (n === 2) {
      ctx.fillText(chars[0], size / 2, size * 0.34);
      ctx.fillText(chars[1], size / 2, size * 0.68);
    } else if (n === 3) {
      ctx.fillText(chars[0], size * 0.34, size * 0.36);
      ctx.fillText(chars[1], size * 0.66, size * 0.36);
      ctx.fillText(chars[2], size / 2, size * 0.68);
    } else {
      ctx.fillText(chars[0], size * 0.34, size * 0.34);
      ctx.fillText(chars[1], size * 0.66, size * 0.34);
      ctx.fillText(chars[2], size * 0.34, size * 0.68);
      ctx.fillText(chars[3], size * 0.66, size * 0.68);
    }
  }

  function carveSealCanvas(text, style, size) {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    const chars = sealChars(text);
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    const m = size * 0.08;
    const steps = 56;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      let x, y;
      if (t < 0.25) { x = m + (size - 2 * m) * (t / 0.25); y = m; }
      else if (t < 0.5) { x = size - m; y = m + (size - 2 * m) * ((t - 0.25) / 0.25); }
      else if (t < 0.75) { x = size - m - (size - 2 * m) * ((t - 0.5) / 0.25); y = size - m; }
      else { x = m; y = size - m - (size - 2 * m) * ((t - 0.75) / 0.25); }
      const j = (hash2(i, text.length + 2.7) - 0.5) * size * 0.03;
      const k = (hash2(i, 8.1) - 0.5) * size * 0.03;
      if (i === 0) ctx.moveTo(x + j, y + k);
      else ctx.lineTo(x + j, y + k);
    }
    ctx.closePath();
    if (style === "bai") {
      ctx.fillStyle = "#b83227";
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawSealGlyphs(ctx, chars, size, "#f6efe2");
      ctx.restore();
    } else {
      ctx.strokeStyle = "#b83227";
      ctx.lineWidth = Math.max(3, size * 0.045);
      ctx.stroke();
      drawSealGlyphs(ctx, chars, size, "#b83227");
    }
    ctx.restore();
    ctx.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 28; i++) {
      const edge = hash2(i, 4.4);
      let x, y;
      if (edge < 0.25) { x = hash2(i, 1) * size; y = m + (hash2(i, 2) - 0.5) * 8; }
      else if (edge < 0.5) { x = hash2(i, 1) * size; y = size - m + (hash2(i, 2) - 0.5) * 8; }
      else if (edge < 0.75) { x = m + (hash2(i, 2) - 0.5) * 8; y = hash2(i, 1) * size; }
      else { x = size - m + (hash2(i, 2) - 0.5) * 8; y = hash2(i, 1) * size; }
      ctx.beginPath();
      ctx.arc(x, y, 1.2 + hash2(i, 6) * 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
    return c;
  }

  let carvedSeal = null;

  function refreshSealPreview() {
    const preview = $("seal-preview");
    if (!preview) return;
    carvedSeal = carveSealCanvas(state.sealText, state.sealStyle, 160);
    const ctx = preview.getContext("2d");
    ctx.clearRect(0, 0, preview.width, preview.height);
    ctx.drawImage(carvedSeal, 0, 0, preview.width, preview.height);
  }

  function placeStamp(e) {
    if (!carvedSeal) refreshSealPreview();
    const pt = canvasPoint(e);
    const size = Math.min(studio.cssW, studio.cssH) * 0.16;
    const img = new Image();
    img.src = carvedSeal.toDataURL("image/png");
    const stamp = { x: pt.x - size / 2, y: pt.y - size / 2, size: size, img: carvedSeal, text: state.sealText, style: state.sealStyle };
    const finish = () => {
      state.stamps.push(stamp);
      drawOverlay();
      playTone("stamp");
    };
    if (img.complete) finish();
    else img.onload = finish;
  }

  function undoStamp() {
    if (!state.stamps.length) return;
    state.stamps.pop();
    drawOverlay();
    playTone("erase");
  }

  function paintPaperTo(ctx, w, h, scale) {
    const pal = paperPalette();
    ctx.fillStyle = pal.base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      const x = hash2(i, 2.2) * w;
      const y = hash2(i, 7.7) * h;
      const len = (6 + hash2(i, 3.1) * 16) * scale;
      const ang = hash2(i, 9.4) * Math.PI;
      ctx.strokeStyle = pal.fiber;
      ctx.lineWidth = (0.6 + hash2(i, 1.4) * 0.8) * scale;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(ang) * len * 0.5, y + Math.sin(ang) * len * 0.4, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = pal.speck;
      ctx.fillRect(hash2(i, 11.1) * w, hash2(i, 13.3) * h, 1.1 * scale, 1.1 * scale);
    }
    if (state.paper === "gold") {
      for (let i = 0; i < 80; i++) {
        ctx.fillStyle = "rgba(196,154,64," + (0.18 + hash2(i, 4) * 0.25) + ")";
        ctx.beginPath();
        ctx.arc(hash2(i, 21) * w, hash2(i, 22) * h, (0.8 + hash2(i, 23) * 1.6) * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function exportPNG() {
    const scale = 2;
    const banner = state.exportOrient === "banner";
    const srcW = studio.cssW;
    const srcH = studio.cssH;
    const padX = banner ? 80 : 36;
    const padY = banner ? 36 : 90;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round((srcW + padX * 2) * scale);
    canvas.height = Math.round((srcH + padY * 2) * scale);
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    ctx.fillStyle = state.paper === "blue" ? "#d7e2de" : state.paper === "gold" ? "#e6d3a4" : "#efe4cf";
    ctx.fillRect(0, 0, srcW + padX * 2, srcH + padY * 2);
    ctx.save();
    ctx.translate(padX, padY);
    paintPaperTo(ctx, srcW, srcH, 1);
    ctx.drawImage(studio.inkCanvas, 0, 0, srcW, srcH);
    ctx.drawImage(studio.overlayCanvas, 0, 0, srcW, srcH);
    ctx.restore();
    ctx.strokeStyle = "rgba(126,141,131,0.7)";
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, srcW + padX * 2 - 20, srcH + padY * 2 - 20);
    const a = document.createElement("a");
    a.download = "HanziOrigin-" + (state.studioChar || "作品") + (banner ? "-横幅" : "-立轴") + ".png";
    a.href = canvas.toDataURL("image/png");
    a.click();
    state.lastExport = { width: canvas.width, height: canvas.height, orient: state.exportOrient };
  }

  function bindPhase4() {
    document.querySelectorAll("#paper-themes .chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.paper = btn.dataset.paper;
        setChipGroup("#paper-themes .chip", "paper", state.paper);
        drawPaper();
      });
    });
    $("chk-inscription").addEventListener("change", (e) => {
      state.inscription = e.target.checked;
      drawOverlay();
    });
    $("inscription-text").addEventListener("input", () => drawOverlay());
    $("chk-stroke-guide").addEventListener("change", (e) => {
      state.strokeGuide = e.target.checked;
      startGuide();
    });
    $("export-orient").addEventListener("change", (e) => {
      state.exportOrient = e.target.value;
    });
    $("btn-export").addEventListener("click", exportPNG);
    $("seal-text").addEventListener("input", (e) => {
      state.sealText = e.target.value.slice(0, 4);
      refreshSealPreview();
    });
    $("seal-zhu").addEventListener("click", () => {
      state.sealStyle = "zhu";
      setChipGroup("#seal-zhu, #seal-bai", "seal", "zhu");
      refreshSealPreview();
    });
    $("seal-bai").addEventListener("click", () => {
      state.sealStyle = "bai";
      setChipGroup("#seal-zhu, #seal-bai", "seal", "bai");
      refreshSealPreview();
    });
    $("btn-carve").addEventListener("click", () => {
      state.sealText = $("seal-text").value.slice(0, 4) || "印";
      refreshSealPreview();
      playTone("stamp");
    });
    $("btn-stamp").addEventListener("click", () => {
      state.sealMode = !state.sealMode;
      $("btn-stamp").classList.toggle("active", state.sealMode);
      $("btn-stamp").textContent = state.sealMode ? "退出落印" : "落印模式";
      $("studio-hint").textContent = state.sealMode
        ? "落印模式：点击宣纸任意位置盖下朱砂印。可连续叠盖多枚。"
        : "按住纸面即可挥毫。起笔按压成墨晕，疾扫则见飞白。盖章模式下点击纸角落印。";
    });
    $("btn-unstamp").addEventListener("click", undoStamp);
    $("ganzhi-label").textContent = "当前年款：" + ganzhiYear(new Date().getFullYear()) + "年 · 竖排题记随落款边栏排布。";
    refreshSealPreview();
  }

  function beginStroke(e) {
    if (state.sealMode) {
      placeStamp(e);
      return;
    }
    studio.overlayCanvas.setPointerCapture(e.pointerId);
    const pt = canvasPoint(e);
    const now = performance.now();
    studio.drawing = true;
    state.drawing = true;
    studio.lastPt = pt;
    studio.lastTs = now;
    if (state.inkLevel < 0.08 && state.autoDip) dipInk();
    const w = widthFrom(e, 0, true);
    studio.current = {
      brush: state.brush,
      density: state.inkDensity,
      points: [{ x: pt.x, y: pt.y, w: w, speed: 0, ink: state.inkLevel }],
    };
    studio.inkCtx.setTransform(studio.dpr, 0, 0, studio.dpr, 0, 0);
    stampBrush(studio.inkCtx, studio.current.points[0], studio.current, null);
    playTone("ink");
  }

  function moveStroke(e) {
    if (!studio.drawing || !studio.current) return;
    const pt = canvasPoint(e);
    const now = performance.now();
    const dt = Math.max(8, now - studio.lastTs);
    const dist = Math.hypot(pt.x - studio.lastPt.x, pt.y - studio.lastPt.y);
    const speed = dist / dt * 16;
    const w = widthFrom(e, speed, false);
    const sample = { x: pt.x, y: pt.y, w: w, speed: speed, ink: state.inkLevel };
    studio.current.points.push(sample);
    studio.inkCtx.setTransform(studio.dpr, 0, 0, studio.dpr, 0, 0);
    const prev = studio.current.points[studio.current.points.length - 2];
    const steps = Math.max(1, Math.ceil(dist / 1.35));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      stampBrush(studio.inkCtx, {
        x: prev.x + (pt.x - prev.x) * t,
        y: prev.y + (pt.y - prev.y) * t,
        w: prev.w + (w - prev.w) * t,
        speed: prev.speed + (speed - prev.speed) * t,
        ink: state.inkLevel,
      }, studio.current, prev);
    }
    state.inkLevel = clamp(state.inkLevel - dist * 0.0018 * (0.6 + state.inkDensity / 140), 0, 1);
    if (state.inkLevel < 0.06 && state.autoDip) dipInk();
    updateInkUI();
    studio.lastPt = pt;
    studio.lastTs = now;
  }

  function bleedCurrent(stroke) {
    let frame = 0;
    const tick = () => {
      frame++;
      studio.inkCtx.save();
      studio.inkCtx.setTransform(studio.dpr, 0, 0, studio.dpr, 0, 0);
      studio.inkCtx.globalAlpha = 0.045;
      studio.inkCtx.filter = "blur(1.4px)";
      paintStroke(studio.inkCtx, stroke);
      studio.inkCtx.restore();
      studio.inkCtx.filter = "none";
      if (frame < 7) studio.bleedRaf = requestAnimationFrame(tick);
    };
    studio.bleedRaf = requestAnimationFrame(tick);
  }

  function endStroke() {
    if (!studio.drawing || !studio.current) return;
    studio.drawing = false;
    state.drawing = false;
    const last = studio.current.points[studio.current.points.length - 1];
    last.w *= 1.18;
    stampBrush(studio.inkCtx, last, studio.current, last);
    state.strokes.push(studio.current);
    state.redo = [];
    bleedCurrent(studio.current);
    studio.current = null;
  }

  function undoStroke() {
    if (!state.strokes.length) return;
    state.redo.push(state.strokes.pop());
    replayInk();
    playTone("erase");
  }
  function redoStroke() {
    if (!state.redo.length) return;
    state.strokes.push(state.redo.pop());
    replayInk();
  }
  function clearPaper() {
    state.strokes = [];
    state.redo = [];
    state.stamps = [];
    replayInk();
    drawOverlay();
    playTone("erase");
  }

  function setChipGroup(selector, attr, value) {
    document.querySelectorAll(selector).forEach((el) => {
      el.classList.toggle("active", el.dataset[attr] === value);
    });
  }

  function startGuide() {
    if (studio.guideRaf) cancelAnimationFrame(studio.guideRaf);
    studio.guideIdx = 0;
    studio.guideT = 0;
    if (!state.strokeGuide) {
      drawOverlay();
      return;
    }
    const rec = findChar(state.studioChar);
    const guides = getStrokeGuide(rec);
    let last = performance.now();
    const tick = (now) => {
      if (!state.strokeGuide) return;
      const dt = now - last;
      last = now;
      studio.guideT += dt / 700;
      if (studio.guideT >= 1) {
        studio.guideT = 0;
        studio.guideIdx++;
        if (studio.guideIdx >= guides.length) studio.guideIdx = 0;
      }
      drawOverlay();
      studio.guideRaf = requestAnimationFrame(tick);
    };
    studio.guideRaf = requestAnimationFrame(tick);
  }

  function bindStudio() {
    studio.paperCanvas = $("paper-canvas");
    studio.inkCanvas = $("ink-canvas");
    studio.overlayCanvas = $("overlay-canvas");
    const ov = studio.overlayCanvas;
    ov.addEventListener("pointerdown", beginStroke);
    ov.addEventListener("pointermove", moveStroke);
    ov.addEventListener("pointerup", endStroke);
    ov.addEventListener("pointercancel", endStroke);
    ov.addEventListener("pointerleave", () => { if (studio.drawing) endStroke(); });

    document.querySelectorAll("#brush-group .chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.brush = btn.dataset.brush;
        setChipGroup("#brush-group .chip", "brush", state.brush);
      });
    });
    document.querySelectorAll("#grid-group .chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.grid = btn.dataset.grid;
        setChipGroup("#grid-group .chip", "grid", state.grid);
        drawOverlay();
      });
    });
    $("ink-density").addEventListener("input", (e) => {
      state.inkDensity = Number(e.target.value);
      updateInkUI();
    });
    $("btn-dip").addEventListener("click", dipInk);
    $("inkstone").addEventListener("click", dipInk);
    $("auto-dip").addEventListener("change", (e) => { state.autoDip = e.target.checked; });
    $("trace-mode").addEventListener("change", (e) => {
      state.traceMode = e.target.value;
      drawOverlay();
    });
    $("trace-opacity").addEventListener("input", (e) => {
      state.traceOpacity = Number(e.target.value) / 100;
      drawOverlay();
    });
    $("btn-undo").addEventListener("click", undoStroke);
    $("btn-redo").addEventListener("click", redoStroke);
    $("btn-clear").addEventListener("click", clearPaper);
    $("sfx-toggle").addEventListener("change", (e) => { state.sfx = e.target.checked; });
    window.addEventListener("resize", () => {
      if (state.mode === "studio") resizeStudio();
    });
    bindPhase4();
    updateInkUI();
  }

  function enterStudio() {
    if (!studio.ready) {
      bindStudio();
      studio.ready = true;
    }
    requestAnimationFrame(() => {
      resizeStudio();
      startGuide();
    });
  }

  function bootMuseum() {
    renderTimelineLabels();
    renderCharGrid();
    renderEraStrip();
    renderOrigin();
    renderMorph();
    bindMuseum();
    $("studio-char").textContent = state.studioChar;
  }

  window.HanziStudio = {
    getState() {
      return {
        mode: state.mode,
        char: state.char,
        morphT: state.morphT,
        playing: state.playing,
        totalChars: CHAR_DB.length,
        liushu: currentRec().liushu,
        studioChar: state.studioChar,
        traceStyle: state.traceStyle,
        brush: state.brush,
        inkDensity: state.inkDensity,
        inkLevel: state.inkLevel,
        grid: state.grid,
        paper: state.paper,
        strokeCount: state.strokes.length,
        stampCount: state.stamps.length,
        sealMode: state.sealMode,
        filterLiushu: state.filterLiushu,
        visibleChars: filteredChars().length,
      };
    },
    selectChar,
    setMorphT,
    setMode,
    loadToStudio,
    getEngine: () => ENG,
    _state: state,
    _studio: studio,
    _onEnterStudio: enterStudio,
    undoStroke,
    redoStroke,
    clearPaper,
    dipInk,
    replayInk,
    exportPNG,
    refreshSealPreview,
    undoStamp,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootMuseum);
  } else {
    bootMuseum();
  }
})();
