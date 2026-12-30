/* Deterministic film engine and public MathAnim API */
(function (MA) {
  const FILM_ORDER = ["pythagoras", "matrix", "taylor", "search", "primitives"];

  const state = {
    filmId: "pythagoras",
    time: 0,
    playing: false,
    speed: 1,
    aspect: "16:9",
    loopScene: false,
    exporting: false,
    paramsByFilm: {},
    sceneMetaByFilm: {},
    built: null,
    duration: 0,
    lastTs: 0,
  };

  let canvas = null;
  let ctx = null;
  let raf = 0;

  function filmIds() {
    return FILM_ORDER.filter((id) => MA.films[id]);
  }

  function currentFilm() {
    return MA.films[state.filmId] || MA.films[filmIds()[0]];
  }

  function ensureParams(film) {
    if (!state.paramsByFilm[film.id]) {
      state.paramsByFilm[film.id] = MA.deepClone(film.defaultParams || {});
    }
    return state.paramsByFilm[film.id];
  }

  function ensureMeta(film, scenes) {
    if (!state.sceneMetaByFilm[film.id]) state.sceneMetaByFilm[film.id] = {};
    const bag = state.sceneMetaByFilm[film.id];
    scenes.forEach((sc, i) => {
      const key = sc.id || String(i);
      if (!bag[key]) bag[key] = { caption: sc.caption, duration: sc.duration };
    });
    return bag;
  }

  function rebuild() {
    const film = currentFilm();
    if (!film) {
      state.built = { scenes: [] };
      state.duration = 0;
      return;
    }
    state.filmId = film.id;
    const params = ensureParams(film);
    const built = film.build(params, state.aspect) || { scenes: [] };
    const meta = ensureMeta(film, built.scenes);
    let t = 0;
    built.scenes = built.scenes.map((sc, i) => {
      const key = sc.id || String(i);
      const over = meta[key] || {};
      const duration = Math.max(0.4, Number(over.duration != null ? over.duration : sc.duration) || sc.duration);
      const caption = over.caption != null ? over.caption : sc.caption;
      const item = Object.assign({}, sc, { duration, caption, start: t, index: i, key });
      t += duration;
      return item;
    });
    built.duration = t;
    state.built = built;
    state.duration = t;
    if (state.time > t) state.time = t;
  }

  function locate(time) {
    const scenes = (state.built && state.built.scenes) || [];
    if (!scenes.length) return { scene: null, u: 0, local: 0, index: 0 };
    const t = MA.clamp(time, 0, state.duration);
    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i];
      const end = sc.start + sc.duration;
      if (t < end || i === scenes.length - 1) {
        const local = MA.clamp(t - sc.start, 0, sc.duration);
        const u = sc.duration <= 0 ? 1 : local / sc.duration;
        return { scene: sc, u, local, index: i };
      }
    }
    const last = scenes[scenes.length - 1];
    return { scene: last, u: 1, local: last.duration, index: scenes.length - 1 };
  }

  function canvasSize() {
    return state.aspect === "9:16" ? { w: 1080, h: 1920 } : { w: 1920, h: 1080 };
  }

  function resizeCanvas() {
    if (!canvas) return;
    const { w, h } = canvasSize();
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function drawChapter(ctx, w, layout, scene, u) {
    if (!scene) return;
    const fade = MA.clamp(u / 0.18, 0, 1) * (u > 0.92 ? MA.clamp((1 - u) / 0.08, 0, 1) : 1);
    ctx.save();
    ctx.globalAlpha = 0.25 + 0.75 * fade;
    const label = `SCENE ${scene.index + 1}  ·  ${scene.title}`;
    ctx.font = `600 ${layout.portrait ? 26 : 20}px "Microsoft YaHei", "Segoe UI", sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const x = layout.portrait ? 56 : 48;
    const y = layout.chapterY + 10;
    ctx.fillStyle = "rgba(13, 17, 23, 0.55)";
    const tw = ctx.measureText(label).width;
    roundRect(ctx, x - 12, y - 18, tw + 28, 36, 8);
    ctx.fill();
    ctx.fillStyle = MA.colors.gold;
    ctx.shadowColor = MA.colors.gold;
    ctx.shadowBlur = 10;
    ctx.fillText(label, x, y);
    ctx.restore();
  }

  function drawSubtitle(ctx, w, h, layout, scene, u) {
    if (!scene || !scene.caption) return;
    const fadeIn = MA.clamp(u / 0.12, 0, 1);
    const fadeOut = u > 0.94 ? MA.clamp((1 - u) / 0.06, 0, 1) : 1;
    const alpha = fadeIn * fadeOut;
    const barH = layout.subtitleH;
    const y = layout.subtitleY;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgba(6, 9, 14, 0.72)";
    roundRect(ctx, w * 0.08, y, w * 0.84, barH, 12);
    ctx.fill();
    ctx.strokeStyle = "rgba(88, 196, 221, 0.28)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = MA.colors.ink;
    ctx.font = `600 ${layout.portrait ? 32 : 26}px "Microsoft YaHei", "Segoe UI", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    wrapText(ctx, scene.caption, w / 2, y + barH / 2, w * 0.78, layout.portrait ? 38 : 32);
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapText(ctx, text, x, y, maxW, lineH) {
    const chars = String(text).split("");
    const lines = [];
    let line = "";
    for (const ch of chars) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxW && line) {
        lines.push(line);
        line = ch;
      } else line = test;
    }
    if (line) lines.push(line);
    const start = y - ((lines.length - 1) * lineH) / 2;
    lines.forEach((ln, i) => ctx.fillText(ln, x, start + i * lineH));
  }

  function renderFrame(time) {
    if (!canvas) return;
    resizeCanvas();
    const w = canvas.width;
    const h = canvas.height;
    const t = MA.clamp(time == null ? state.time : time, 0, Math.max(state.duration, 0));
    MA.clearStage(ctx, w, h);
    MA.drawBackdropGrid(ctx, w, h);
    const layout = MA.stageLayout(w, h, state.aspect);
    const loc = locate(t);
    const film = currentFilm();
    const params = film ? ensureParams(film) : {};
    if (loc.scene && typeof loc.scene.render === "function") {
      loc.scene.render(ctx, {
        t,
        u: loc.u,
        local: loc.local,
        globalT: t,
        width: w,
        height: h,
        aspect: state.aspect,
        params,
        sceneIndex: loc.index,
        sceneCount: state.built.scenes.length,
        scene: loc.scene,
        layout,
        colors: MA.colors,
        filmId: state.filmId,
      });
    }
    drawChapter(ctx, w, layout, loc.scene, loc.u);
    drawSubtitle(ctx, w, h, layout, loc.scene, loc.u);
    state.time = t;
  }

  function tick(ts) {
    raf = requestAnimationFrame(tick);
    if (!state.lastTs) state.lastTs = ts;
    const dt = Math.min(0.05, (ts - state.lastTs) / 1000);
    state.lastTs = ts;
    if (state.playing && !state.exporting) {
      let next = state.time + dt * state.speed;
      if (state.loopScene) {
        const loc = locate(state.time);
        if (loc.scene) {
          const end = loc.scene.start + loc.scene.duration;
          if (next >= end) next = loc.scene.start;
        }
      } else if (next >= state.duration) {
        next = state.duration;
        state.playing = false;
      }
      state.time = next;
      renderFrame(state.time);
      if (MA.ui && MA.ui.sync) MA.ui.sync();
    }
  }

  function parseQuery() {
    const q = new URLSearchParams(location.search);
    const film = q.get("film");
    if (film && MA.films[film]) state.filmId = film;
    if (q.get("aspect") === "9:16" || q.get("aspect") === "16:9") state.aspect = q.get("aspect");
    const t = q.get("t");
    const paused = q.get("paused");
    return { t: t == null ? null : Number(t), paused: paused === "1" || paused === "true" };
  }

  const api = {
    get ready() {
      return !!canvas;
    },
    get canvas() {
      return canvas;
    },
    state,
    play() {
      if (state.time >= state.duration - 1e-4) state.time = 0;
      state.playing = true;
      if (MA.ui && MA.ui.sync) MA.ui.sync();
    },
    pause() {
      state.playing = false;
      if (MA.ui && MA.ui.sync) MA.ui.sync();
    },
    toggle() {
      if (state.playing) api.pause();
      else api.play();
    },
    seek(t) {
      state.time = MA.clamp(Number(t) || 0, 0, state.duration);
      renderFrame(state.time);
      if (MA.ui && MA.ui.sync) MA.ui.sync();
    },
    setSpeed(s) {
      state.speed = MA.clamp(Number(s) || 1, 0.25, 2);
    },
    setFilm(id) {
      if (!MA.films[id]) return;
      state.filmId = id;
      state.time = 0;
      rebuild();
      renderFrame(0);
      if (MA.ui && MA.ui.rebuild) MA.ui.rebuild();
    },
    setAspect(aspect) {
      state.aspect = aspect === "9:16" ? "9:16" : "16:9";
      rebuild();
      renderFrame(state.time);
      if (MA.ui && MA.ui.rebuild) MA.ui.rebuild();
    },
    setParam(key, value) {
      const film = currentFilm();
      if (!film) return;
      const params = ensureParams(film);
      params[key] = value;
      rebuild();
      renderFrame(state.time);
      if (MA.ui && MA.ui.rebuild) MA.ui.rebuild();
    },
    setParams(patch) {
      const film = currentFilm();
      if (!film) return;
      Object.assign(ensureParams(film), patch || {});
      rebuild();
      renderFrame(state.time);
      if (MA.ui && MA.ui.rebuild) MA.ui.rebuild();
    },
    setSceneMeta(index, patch) {
      const film = currentFilm();
      if (!film || !state.built) return;
      const sc = state.built.scenes[index];
      if (!sc) return;
      const bag = ensureMeta(film, state.built.scenes);
      bag[sc.key] = Object.assign({}, bag[sc.key], patch);
      const keep = state.time;
      rebuild();
      state.time = MA.clamp(keep, 0, state.duration);
      renderFrame(state.time);
      if (MA.ui && MA.ui.rebuild) MA.ui.rebuild();
    },
    setLoopScene(on) {
      state.loopScene = !!on;
    },
    renderFrame,
    rebuild,
    getFilms() {
      return filmIds().map((id) => ({ id, title: MA.films[id].title }));
    },
    getScenes() {
      return ((state.built && state.built.scenes) || []).map((sc) => ({
        id: sc.id,
        title: sc.title,
        duration: sc.duration,
        caption: sc.caption,
        start: sc.start,
      }));
    },
    getParams() {
      const film = currentFilm();
      return film ? MA.deepClone(ensureParams(film)) : {};
    },
    sampleHash() {
      return canvas ? MA.hashString(canvas.toDataURL("image/png")) : "";
    },
    canvasStats() {
      if (!canvas) return { nonBlank: 0, colors: 0 };
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let nonBlank = 0;
      const seen = new Set();
      for (let i = 0; i < data.length; i += 16) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (Math.abs(r - 13) + Math.abs(g - 17) + Math.abs(b - 23) > 18) nonBlank++;
        seen.add((r << 16) | (g << 8) | b);
      }
      return { nonBlank, colors: seen.size, w: canvas.width, h: canvas.height };
    },
    locate,
  };

  MA.engine = { state, renderFrame, rebuild, locate };
  window.MathAnim = api;

  MA.bootEngine = function () {
    canvas = document.getElementById("stage");
    ctx = canvas.getContext("2d", { alpha: false });
    api.canvas = canvas;
    const ids = filmIds();
    if (!MA.films[state.filmId]) state.filmId = ids[0];
    const q = parseQuery();
    rebuild();
    if (q.t != null && isFinite(q.t)) state.time = MA.clamp(q.t, 0, state.duration);
    renderFrame(state.time);
    if (!q.paused && q.t == null) api.play();
    else state.playing = false;
    state.lastTs = 0;
    raf = requestAnimationFrame(tick);
    api.ready = true;
  };
})(window.MathAnimCore);
