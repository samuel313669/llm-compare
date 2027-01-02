/* Director console: transport, timeline, params, export chrome */
(function (MA) {
  const $ = (id) => document.getElementById(id);
  const api = () => window.MathAnim;

  function fmt(t) {
    t = Math.max(0, t || 0);
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return `${String(m).padStart(2, "0")}:${s.toFixed(2).padStart(5, "0")}`;
  }

  function filmButtons() {
    const host = $("filmTabs");
    host.innerHTML = "";
    api().getFilms().forEach((f) => {
      if (f.id === "primitives") return;
      const btn = document.createElement("button");
      btn.className = "film-tab" + (api().state.filmId === f.id ? " active" : "");
      btn.dataset.film = f.id;
      btn.textContent = f.title;
      btn.addEventListener("click", () => {
        api().setFilm(f.id);
        api().play();
      });
      host.appendChild(btn);
    });
  }

  function renderTimeline() {
    const scenes = api().getScenes();
    const total = api().state.duration || 1;
    const track = $("sceneTrack");
    const caps = $("captionTrack");
    track.innerHTML = "";
    caps.innerHTML = "";
    const palette = ["#58c4dd", "#ffd166", "#ff6b6b", "#4ade80", "#c4b5fd", "#7dd3fc"];
    scenes.forEach((sc, i) => {
      const w = (sc.duration / total) * 100;
      const block = document.createElement("button");
      block.className = "scene-block";
      block.style.width = w + "%";
      block.style.background = palette[i % palette.length];
      block.title = sc.title;
      block.innerHTML = `<span>S${i + 1}</span><em>${sc.title}</em>`;
      block.addEventListener("click", (ev) => {
        ev.stopPropagation();
        api().seek(sc.start + 0.001);
      });
      track.appendChild(block);

      const cap = document.createElement("div");
      cap.className = "caption-block";
      cap.style.width = w + "%";
      cap.textContent = sc.caption;
      caps.appendChild(cap);
    });
    syncPlayhead();
  }

  function syncPlayhead() {
    const total = api().state.duration || 1;
    const p = MA.clamp(api().state.time / total, 0, 1);
    $("playhead").style.left = p * 100 + "%";
    $("timeLabel").textContent = `${fmt(api().state.time)} / ${fmt(total)}`;
    $("btnPlay").textContent = api().state.playing ? "暂停" : "播放";
    $("btnLoop").classList.toggle("active", api().state.loopScene);
    const loc = api().locate(api().state.time);
    document.querySelectorAll(".scene-block").forEach((el, i) => {
      el.classList.toggle("current", loc.index === i);
    });
  }

  function renderParams() {
    const film = MA.films[api().state.filmId];
    const host = $("paramFields");
    host.innerHTML = "";
    $("filmTitle").textContent = film ? film.title : "";
    const params = api().getParams();
    (film && film.paramFields ? film.paramFields : []).forEach((field) => {
      const row = document.createElement("label");
      row.className = "param-row";
      const name = document.createElement("span");
      name.textContent = field.label;
      row.appendChild(name);
      if (field.type === "matrix") {
        const grid = document.createElement("div");
        grid.className = "matrix-grid";
        ["a", "b", "c", "d"].forEach((k) => {
          const inp = document.createElement("input");
          inp.type = "number";
          inp.step = field.step || 0.1;
          inp.value = params[k];
          inp.dataset.key = k;
          inp.addEventListener("change", () => api().setParam(k, Number(inp.value)));
          grid.appendChild(inp);
        });
        row.appendChild(grid);
      } else if (field.type === "text") {
        const inp = document.createElement("input");
        inp.type = "text";
        inp.value = params[field.key];
        inp.addEventListener("change", () => api().setParam(field.key, inp.value));
        row.appendChild(inp);
      } else {
        const wrap = document.createElement("div");
        wrap.className = "param-edit";
        const range = document.createElement("input");
        range.type = "range";
        range.min = field.min;
        range.max = field.max;
        range.step = field.step || 0.1;
        range.value = params[field.key];
        const num = document.createElement("input");
        num.type = "number";
        num.min = field.min;
        num.max = field.max;
        num.step = field.step || 0.1;
        num.value = params[field.key];
        const apply = (v) => {
          const n = Number(v);
          range.value = n;
          num.value = n;
          api().setParam(field.key, n);
        };
        range.addEventListener("input", () => apply(range.value));
        num.addEventListener("change", () => apply(num.value));
        wrap.appendChild(range);
        wrap.appendChild(num);
        row.appendChild(wrap);
      }
      host.appendChild(row);
    });

    const scenesHost = $("sceneEditors");
    scenesHost.innerHTML = "";
    api().getScenes().forEach((sc, i) => {
      const card = document.createElement("div");
      card.className = "scene-card";
      card.innerHTML = `<header>第 ${i + 1} 幕 · ${sc.title}</header>`;
      const cap = document.createElement("textarea");
      cap.rows = 2;
      cap.value = sc.caption;
      cap.addEventListener("change", () => api().setSceneMeta(i, { caption: cap.value }));
      const dur = document.createElement("input");
      dur.type = "number";
      dur.min = 0.4;
      dur.step = 0.1;
      dur.value = Number(sc.duration).toFixed(2);
      dur.addEventListener("change", () => api().setSceneMeta(i, { duration: Number(dur.value) }));
      const durRow = document.createElement("label");
      durRow.className = "mini-row";
      durRow.innerHTML = "<span>时长 (秒)</span>";
      durRow.appendChild(dur);
      card.appendChild(cap);
      card.appendChild(durRow);
      scenesHost.appendChild(card);
    });
  }

  function bindTimelineDrag() {
    const rail = $("timelineRail");
    const seekFromEvent = (ev) => {
      const rect = rail.getBoundingClientRect();
      const x = ("touches" in ev ? ev.touches[0].clientX : ev.clientX) - rect.left;
      const p = MA.clamp(x / rect.width, 0, 1);
      api().seek(p * api().state.duration);
    };
    let dragging = false;
    let moved = false;
    let downX = 0;
    let downScene = -1;
    rail.addEventListener("pointerdown", (ev) => {
      dragging = true;
      moved = false;
      downX = ev.clientX;
      const block = ev.target.closest(".scene-block");
      downScene = block ? [...rail.querySelectorAll(".scene-block")].indexOf(block) : -1;
      rail.setPointerCapture(ev.pointerId);
      api().pause();
    });
    rail.addEventListener("pointermove", (ev) => {
      if (!dragging) return;
      if (Math.abs(ev.clientX - downX) > 4) moved = true;
      if (moved) seekFromEvent(ev);
    });
    rail.addEventListener("pointerup", (ev) => {
      if (!dragging) return;
      dragging = false;
      if (!moved && downScene >= 0) {
        const sc = api().getScenes()[downScene];
        if (sc) api().seek(sc.start + 0.001);
      } else {
        seekFromEvent(ev);
      }
    });
  }

  function bind() {
    $("btnPlay").addEventListener("click", () => {
      if (MA.audio && MA.audio.unlock) MA.audio.unlock();
      api().toggle();
    });
    $("btnLoop").addEventListener("click", () => {
      api().setLoopScene(!api().state.loopScene);
      syncPlayhead();
    });
    $("speedSelect").addEventListener("change", (e) => api().setSpeed(Number(e.target.value)));
    $("btnAspect").addEventListener("click", () => {
      api().setAspect(api().state.aspect === "16:9" ? "9:16" : "16:9");
      $("btnAspect").textContent = api().state.aspect;
      document.body.dataset.aspect = api().state.aspect;
    });
    $("btnPng").addEventListener("click", () => MA.exporter.exportPNG());
    $("btnExport").addEventListener("click", () => {
      MA.exporter.open();
      MA.exporter.start();
    });
    $("cancelExportBtn").addEventListener("click", () => MA.exporter.cancel());
    $("closeExportBtn").addEventListener("click", () => MA.exporter.close());
    $("downloadExportBtn").addEventListener("click", () => MA.exporter.download());
    $("audioToggle").addEventListener("change", (e) => MA.audio.setEnabled(e.target.checked));
    window.addEventListener("keydown", (ev) => {
      if (ev.code === "Space" && ev.target.tagName !== "INPUT" && ev.target.tagName !== "TEXTAREA") {
        ev.preventDefault();
        if (MA.audio && MA.audio.unlock) MA.audio.unlock();
        api().toggle();
      }
    });
    bindTimelineDrag();
  }

  MA.ui = {
    rebuild() {
      filmButtons();
      renderTimeline();
      renderParams();
      $("btnAspect").textContent = api().state.aspect;
      document.body.dataset.aspect = api().state.aspect;
      syncPlayhead();
    },
    sync: syncPlayhead,
  };

  MA.bootUI = function () {
    bind();
    MA.ui.rebuild();
  };

  function boot() {
    MA.bootEngine();
    MA.bootUI();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window.MathAnimCore);
