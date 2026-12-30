(function (global) {
  "use strict";

  const SC = global.SC;
  const SNAP_DIST = 6;

  function currentSlide() {
    return SC.state.deck.slides[SC.state.slideIndex];
  }

  function selectedEls() {
    const slide = currentSlide();
    return SC.state.selectedIds.map(function (id) { return SC.findElement(slide, id); }).filter(Boolean);
  }

  SC.selectElement = function (id, additive) {
    if (!id) {
      SC.state.selectedIds = [];
    } else if (additive) {
      const i = SC.state.selectedIds.indexOf(id);
      if (i >= 0) SC.state.selectedIds.splice(i, 1);
      else SC.state.selectedIds.push(id);
    } else if (SC.state.selectedIds.indexOf(id) < 0) {
      SC.state.selectedIds = [id];
    }
    SC.refreshSelection();
    SC.renderInspector();
  };

  SC.getSelected = function () {
    return selectedEls();
  };

  SC.refreshSelection = function () {
    const canvas = SC.qs("#slide-canvas");
    const layer = SC.qs("#select-layer");
    if (!canvas || !layer) return;
    SC.qsa(".sl-el", canvas).forEach(function (n) {
      n.classList.toggle("is-selected", SC.state.selectedIds.indexOf(n.dataset.id) >= 0);
    });
    layer.innerHTML = "";
    if (SC.state.selectedIds.length === 1) {
      const el = SC.findElement(currentSlide(), SC.state.selectedIds[0]);
      if (!el) return;
      const box = document.createElement("div");
      box.style.cssText = "position:absolute;left:" + el.x + "px;top:" + el.y + "px;width:" + el.w + "px;height:" + el.h + "px;pointer-events:none;";
      ["nw", "ne", "sw", "se"].forEach(function (h) {
        const handle = document.createElement("div");
        handle.className = "handle " + h;
        handle.dataset.handle = h;
        handle.style.pointerEvents = "auto";
        box.appendChild(handle);
      });
      layer.appendChild(box);
      layer.style.pointerEvents = "none";
      box.querySelectorAll(".handle").forEach(function (hd) {
        hd.addEventListener("pointerdown", onHandleDown);
      });
    }
  };

  function showGuides(guides) {
    const layer = SC.qs("#guide-layer");
    layer.innerHTML = "";
    guides.forEach(function (g) {
      const line = document.createElement("div");
      line.className = "guide-line " + g.axis;
      if (g.axis === "v") line.style.left = g.pos + "px";
      else line.style.top = g.pos + "px";
      layer.appendChild(line);
    });
  }

  function collectGuides(moving, others) {
    const xs = [0, SC.SLIDE_W / 2, SC.SLIDE_W];
    const ys = [0, SC.SLIDE_H / 2, SC.SLIDE_H];
    others.forEach(function (o) {
      xs.push(o.x, o.x + o.w / 2, o.x + o.w);
      ys.push(o.y, o.y + o.h / 2, o.y + o.h);
    });
    return { xs: xs, ys: ys };
  }

  function snapMove(el, nx, ny, others) {
    const guides = [];
    const pack = collectGuides(el, others);
    const edgesX = [
      { v: nx, apply: function (d) { nx += d; } },
      { v: nx + el.w / 2, apply: function (d) { nx += d; } },
      { v: nx + el.w, apply: function (d) { nx += d; } },
    ];
    const edgesY = [
      { v: ny, apply: function (d) { ny += d; } },
      { v: ny + el.h / 2, apply: function (d) { ny += d; } },
      { v: ny + el.h, apply: function (d) { ny += d; } },
    ];
    let snappedX = false;
    let snappedY = false;
    pack.xs.forEach(function (gx) {
      edgesX.forEach(function (e) {
        const d = gx - e.v;
        if (!snappedX && Math.abs(d) <= SNAP_DIST) {
          e.apply(d);
          snappedX = true;
          guides.push({ axis: "v", pos: gx });
        }
      });
    });
    pack.ys.forEach(function (gy) {
      edgesY.forEach(function (e) {
        const d = gy - e.v;
        if (!snappedY && Math.abs(d) <= SNAP_DIST) {
          e.apply(d);
          snappedY = true;
          guides.push({ axis: "h", pos: gy });
        }
      });
    });
    if (!snappedX) nx = SC.snap(nx);
    if (!snappedY) ny = SC.snap(ny);
    return { x: nx, y: ny, guides: guides };
  }

  let drag = null;

  function onHandleDown(evt) {
    evt.preventDefault();
    evt.stopPropagation();
    const el = SC.findElement(currentSlide(), SC.state.selectedIds[0]);
    if (!el) return;
    SC.pushHistory();
    const pt = SC.canvasPoint(evt);
    drag = {
      kind: "resize",
      handle: evt.currentTarget.dataset.handle,
      id: el.id,
      ox: pt.x,
      oy: pt.y,
      x: el.x,
      y: el.y,
      w: el.w,
      h: el.h,
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  }

  function onCanvasDown(evt) {
    if (SC.state.mode !== "edit") return;
    if (evt.target.closest(".handle")) return;
    const node = evt.target.closest(".sl-el");
    const pt = SC.canvasPoint(evt);
    if (node) {
      const id = node.dataset.id;
      SC.selectElement(id, evt.shiftKey);
      const slide = currentSlide();
      const moving = selectedEls();
      SC.pushHistory();
      drag = {
        kind: "move",
        ox: pt.x,
        oy: pt.y,
        origins: moving.map(function (e) { return { id: e.id, x: e.x, y: e.y }; }),
      };
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
    } else {
      SC.selectElement(null);
      drag = { kind: "marquee", x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y };
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
    }
  }

  function onPointerMove(evt) {
    if (!drag) return;
    const pt = SC.canvasPoint(evt);
    const slide = currentSlide();
    if (drag.kind === "move") {
      const dx = pt.x - drag.ox;
      const dy = pt.y - drag.oy;
      let guides = [];
      drag.origins.forEach(function (o, idx) {
        const el = SC.findElement(slide, o.id);
        if (!el) return;
        let nx = o.x + dx;
        let ny = o.y + dy;
        if (idx === 0) {
          const others = slide.elements.filter(function (e) { return SC.state.selectedIds.indexOf(e.id) < 0; });
          const snapped = snapMove(el, nx, ny, others);
          const adx = snapped.x - nx;
          const ady = snapped.y - ny;
          nx = snapped.x;
          ny = snapped.y;
          guides = snapped.guides;
          drag.adjust = { x: adx, y: ady };
        } else if (drag.adjust) {
          nx += drag.adjust.x;
          ny += drag.adjust.y;
        }
        el.x = nx;
        el.y = ny;
      });
      showGuides(guides);
      SC.renderCanvas(false);
      SC.refreshSelection();
    } else if (drag.kind === "resize") {
      const el = SC.findElement(slide, drag.id);
      if (!el) return;
      const dx = pt.x - drag.ox;
      const dy = pt.y - drag.oy;
      let x = drag.x, y = drag.y, w = drag.w, h = drag.h;
      if (drag.handle.indexOf("e") >= 0) w = Math.max(40, drag.w + dx);
      if (drag.handle.indexOf("s") >= 0) h = Math.max(32, drag.h + dy);
      if (drag.handle.indexOf("w") >= 0) {
        w = Math.max(40, drag.w - dx);
        x = drag.x + drag.w - w;
      }
      if (drag.handle.indexOf("n") >= 0) {
        h = Math.max(32, drag.h - dy);
        y = drag.y + drag.h - h;
      }
      el.x = SC.snap(x);
      el.y = SC.snap(y);
      el.w = SC.snap(w);
      el.h = SC.snap(h);
      SC.renderCanvas(false);
      SC.refreshSelection();
    } else if (drag.kind === "marquee") {
      drag.x1 = pt.x;
      drag.y1 = pt.y;
      const layer = SC.qs("#select-layer");
      layer.innerHTML = "";
      const box = document.createElement("div");
      box.className = "marquee";
      const x = Math.min(drag.x0, drag.x1);
      const y = Math.min(drag.y0, drag.y1);
      box.style.left = x + "px";
      box.style.top = y + "px";
      box.style.width = Math.abs(drag.x1 - drag.x0) + "px";
      box.style.height = Math.abs(drag.y1 - drag.y0) + "px";
      layer.appendChild(box);
    }
  }

  function onPointerUp() {
    if (drag && drag.kind === "marquee") {
      const x = Math.min(drag.x0, drag.x1);
      const y = Math.min(drag.y0, drag.y1);
      const w = Math.abs(drag.x1 - drag.x0);
      const h = Math.abs(drag.y1 - drag.y0);
      if (w > 4 && h > 4) {
        SC.state.selectedIds = currentSlide().elements.filter(function (e) {
          return SC.rectsOverlap({ x: x, y: y, w: w, h: h }, e);
        }).map(function (e) { return e.id; });
      }
      SC.refreshSelection();
      SC.renderInspector();
    }
    if (drag && (drag.kind === "move" || drag.kind === "resize")) {
      SC.commitChange();
    }
    drag = null;
    showGuides([]);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
  }

  function onDblClick(evt) {
    const node = evt.target.closest(".sl-el");
    if (!node) return;
    const el = SC.findElement(currentSlide(), node.dataset.id);
    if (!el) return;
    if (el.type !== "text" && el.type !== "kpi") return;
    SC.pushHistory();
    node.classList.add("is-editing");
    const target = el.type === "text" ? node.querySelector(".sl-text-inner") : node.querySelector(".kpi-label");
    if (!target) return;
    target.contentEditable = "true";
    target.focus();
    const finish = function () {
      target.contentEditable = "false";
      node.classList.remove("is-editing");
      if (el.type === "text") el.text = target.innerText;
      else el.label = target.innerText;
      target.removeEventListener("blur", finish);
      SC.commitChange();
      SC.renderAll();
    };
    target.addEventListener("blur", finish);
  }

  SC.moveElement = function (id, x, y) {
    const el = SC.findElement(currentSlide(), id);
    if (!el) return;
    SC.pushHistory();
    el.x = x;
    el.y = y;
    SC.commitChange();
    SC.renderAll();
  };

  SC.resizeElement = function (id, w, h) {
    const el = SC.findElement(currentSlide(), id);
    if (!el) return;
    SC.pushHistory();
    el.w = w;
    el.h = h;
    SC.commitChange();
    SC.renderAll();
  };

  SC.updateElement = function (id, patch) {
    const slide = currentSlide();
    const el = SC.findElement(slide, id);
    if (!el) return;
    SC.pushHistory();
    Object.assign(el, patch);
    SC.commitChange();
    SC.renderAll();
  };

  SC.addElement = function (type, extra) {
    const slide = currentSlide();
    SC.pushHistory();
    const maxZ = slide.elements.reduce(function (m, e) { return Math.max(m, e.z || 0); }, 0);
    const created = SC.createElement(type, Object.assign({ x: 160, y: 160, z: maxZ + 1 }, extra || {}));
    slide.elements.push(created);
    SC.state.selectedIds = [created.id];
    SC.commitChange();
    SC.renderAll();
    return created;
  };

  SC.deleteElement = function (id) {
    const slide = currentSlide();
    SC.pushHistory();
    slide.elements = slide.elements.filter(function (e) { return e.id !== id; });
    SC.state.selectedIds = SC.state.selectedIds.filter(function (x) { return x !== id; });
    SC.commitChange();
    SC.renderAll();
  };

  SC.bringToFront = function (id) {
    const slide = currentSlide();
    const el = SC.findElement(slide, id || SC.state.selectedIds[0]);
    if (!el) return;
    SC.pushHistory();
    const maxZ = slide.elements.reduce(function (m, e) { return Math.max(m, e.z || 0); }, 0);
    el.z = maxZ + 1;
    SC.commitChange();
    SC.renderAll();
  };

  SC.sendToBack = function (id) {
    const slide = currentSlide();
    const el = SC.findElement(slide, id || SC.state.selectedIds[0]);
    if (!el) return;
    SC.pushHistory();
    const minZ = slide.elements.reduce(function (m, e) { return Math.min(m, e.z || 0); }, 0);
    el.z = minZ - 1;
    SC.commitChange();
    SC.renderAll();
  };

  SC.alignSelected = function (mode) {
    const els = selectedEls();
    if (els.length < 1) return;
    SC.pushHistory();
    if (els.length === 1) {
      const e = els[0];
      if (mode === "left") e.x = 80;
      if (mode === "center") e.x = (SC.SLIDE_W - e.w) / 2;
      if (mode === "right") e.x = SC.SLIDE_W - 80 - e.w;
      if (mode === "top") e.y = 64;
      if (mode === "middle") e.y = (SC.SLIDE_H - e.h) / 2;
      if (mode === "bottom") e.y = SC.SLIDE_H - 64 - e.h;
    } else {
      const minX = Math.min.apply(null, els.map(function (e) { return e.x; }));
      const maxR = Math.max.apply(null, els.map(function (e) { return e.x + e.w; }));
      const minY = Math.min.apply(null, els.map(function (e) { return e.y; }));
      const maxB = Math.max.apply(null, els.map(function (e) { return e.y + e.h; }));
      const cx = (minX + maxR) / 2;
      const cy = (minY + maxB) / 2;
      els.forEach(function (e) {
        if (mode === "left") e.x = minX;
        if (mode === "right") e.x = maxR - e.w;
        if (mode === "center") e.x = cx - e.w / 2;
        if (mode === "top") e.y = minY;
        if (mode === "bottom") e.y = maxB - e.h;
        if (mode === "middle") e.y = cy - e.h / 2;
      });
    }
    SC.commitChange();
    SC.renderAll();
  };

  SC.updateChartData = function (id, payload) {
    const el = SC.findElement(currentSlide(), id);
    if (!el || el.type !== "chart") return;
    SC.pushHistory();
    if (payload.labels) el.labels = payload.labels;
    if (payload.series) el.series = payload.series;
    if (payload.chartType) el.chartType = payload.chartType;
    if (payload.title != null) el.title = payload.title;
    SC.commitChange();
    SC.renderAll();
  };

  SC.bindEditor = function () {
    const canvas = SC.qs("#slide-canvas");
    canvas.addEventListener("pointerdown", onCanvasDown);
    canvas.addEventListener("dblclick", onDblClick);
    window.addEventListener("keydown", function (evt) {
      if (SC.state.mode !== "edit") return;
      const tag = (evt.target && evt.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || evt.target.isContentEditable) return;
      if ((evt.ctrlKey || evt.metaKey) && evt.key.toLowerCase() === "z") {
        evt.preventDefault();
        if (evt.shiftKey) SC.redo();
        else SC.undo();
      } else if ((evt.ctrlKey || evt.metaKey) && evt.key.toLowerCase() === "y") {
        evt.preventDefault();
        SC.redo();
      } else if (evt.key === "Delete" || evt.key === "Backspace") {
        if (SC.state.selectedIds.length) {
          evt.preventDefault();
          SC.state.selectedIds.slice().forEach(SC.deleteElement);
        }
      } else if (evt.key.startsWith("Arrow") && SC.state.selectedIds.length) {
        evt.preventDefault();
        const step = evt.shiftKey ? 16 : 8;
        SC.pushHistory();
        selectedEls().forEach(function (e) {
          if (evt.key === "ArrowLeft") e.x -= step;
          if (evt.key === "ArrowRight") e.x += step;
          if (evt.key === "ArrowUp") e.y -= step;
          if (evt.key === "ArrowDown") e.y += step;
        });
        SC.commitChange();
        SC.renderAll();
      }
    });
  };
})(window);
