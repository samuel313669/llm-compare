const SlideRender = (() => {
  const { SLIDE_W, SLIDE_H } = SlideUtil;

  function elStyle(el, scale) {
    const s = scale || 1;
    return {
      left: `${el.x * s}px`,
      top: `${el.y * s}px`,
      width: `${el.w * s}px`,
      height: `${el.h * s}px`,
      zIndex: String(el.z || 1),
    };
  }

  function applyBox(dom, el, scale) {
    const st = elStyle(el, scale);
    Object.assign(dom.style, st);
    dom.dataset.elId = el.id;
    dom.dataset.type = el.type;
  }

  function renderElement(el, opts) {
    const scale = (opts && opts.scale) || 1;
    const selected = opts && opts.selectedId === el.id;
    const present = opts && opts.present;
    const stepVisible = opts && opts.stepVisible;
    const wrapper = document.createElement("div");
    wrapper.className = `el el-${el.type}${selected ? " selected" : ""}`;
    if (el.step && present && stepVisible !== undefined && el.step > stepVisible) {
      wrapper.style.opacity = "0";
      wrapper.style.pointerEvents = "none";
    }
    applyBox(wrapper, el, scale);

    if (el.type === "text") {
      wrapper.classList.add("el-text");
      wrapper.style.fontSize = `${el.fontSize * scale}px`;
      wrapper.style.fontWeight = String(el.fontWeight || 400);
      if (el.color) wrapper.style.color = el.color;
      wrapper.style.textAlign = el.align || "left";
      wrapper.textContent = el.content || "";
      if (opts && opts.editable && selected) {
        wrapper.contentEditable = "true";
      }
    } else if (el.type === "kpi") {
      wrapper.classList.add("el-kpi");
      const val = document.createElement("div");
      val.className = "kpi-value";
      val.style.fontSize = `${el.fontSize * scale}px`;
      if (el.color) val.style.color = el.color;
      const display = opts && opts.kpiValues && opts.kpiValues[el.id] !== undefined
        ? opts.kpiValues[el.id]
        : el.value;
      val.textContent = `${display}${el.suffix || ""}`;
      const lab = document.createElement("div");
      lab.className = "kpi-label";
      lab.textContent = el.label || "";
      wrapper.append(val, lab);
    } else if (el.type === "chart") {
      wrapper.classList.add("el-chart");
      const svg = SlideCharts.renderChart(el, opts && opts.chartAnim);
      wrapper.appendChild(svg);
    } else if (el.type === "code") {
      wrapper.classList.add("el-code");
      wrapper.style.fontSize = `${(el.fontSize || 22) * scale}px`;
      wrapper.innerHTML = SlideCharts.highlightCode(el.code || "", el.lang || "text");
    } else if (el.type === "shape") {
      wrapper.classList.add("el-shape");
      if (el.shape === "round") wrapper.classList.add("round");
      wrapper.style.background = el.fill || "transparent";
      wrapper.style.border = `${el.strokeWidth || 2}px solid ${el.stroke || "var(--border)"}`;
      if (el.label) {
        const lbl = document.createElement("span");
        lbl.style.display = "flex";
        lbl.style.alignItems = "center";
        lbl.style.justifyContent = "center";
        lbl.style.height = "100%";
        lbl.style.fontWeight = "600";
        lbl.textContent = el.label;
        wrapper.appendChild(lbl);
      }
    } else if (el.type === "arrow") {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("width", "100%");
      svg.setAttribute("height", "100%");
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", String(el.x1 * scale));
      line.setAttribute("y1", String(el.y1 * scale));
      line.setAttribute("x2", String(el.x2 * scale));
      line.setAttribute("y2", String(el.y2 * scale));
      line.setAttribute("stroke", el.stroke || "var(--accent)");
      line.setAttribute("stroke-width", String(el.strokeWidth || 3));
      line.setAttribute("marker-end", "url(#arrowHead)");
      svg.appendChild(line);
      wrapper.appendChild(svg);
    }
    if (el.magicId) wrapper.dataset.magicId = el.magicId;
    return wrapper;
  }

  function renderSlide(slide, container, opts) {
    container.innerHTML = "";
    const scale = (opts && opts.scale) || 1;
    if (scale !== 1) {
      container.style.width = `${SLIDE_W * scale}px`;
      container.style.height = `${SLIDE_H * scale}px`;
    } else {
      container.style.width = "100%";
      container.style.height = "100%";
    }
    const inner = document.createElement("div");
    inner.className = "slide-inner";
    inner.style.position = "relative";
    inner.style.width = `${SLIDE_W * scale}px`;
    inner.style.height = `${SLIDE_H * scale}px`;
    const defs =
      slide.elements.some((e) => e.type === "arrow") &&
      (() => {
        const d = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        d.style.position = "absolute";
        d.style.width = "0";
        d.style.height = "0";
        d.innerHTML =
          '<defs><marker id="arrowHead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" fill="var(--accent)"/></marker></defs>';
        return d;
      })();
    if (defs) inner.appendChild(defs);
    const sorted = [...slide.elements].sort((a, b) => (a.z || 0) - (b.z || 0));
    sorted.forEach((el) => {
      inner.appendChild(renderElement(el, { ...opts, scale }));
    });
    container.appendChild(inner);
    return inner;
  }

  function renderThumb(slide, card, scale) {
    let inner = card.querySelector(".thumb-inner");
    if (!inner) {
      inner = document.createElement("div");
      inner.className = "thumb-inner";
      card.insertBefore(inner, card.firstChild);
    }
    inner.innerHTML = "";
    inner.style.width = `${SLIDE_W}px`;
    inner.style.height = `${SLIDE_H}px`;
    inner.style.transform = `scale(${scale})`;
    const fake = document.createElement("div");
    fake.style.width = `${SLIDE_W}px`;
    fake.style.height = `${SLIDE_H}px`;
    fake.style.position = "relative";
    fake.style.background = "var(--slide-gradient)";
    const sorted = [...slide.elements].sort((a, b) => (a.z || 0) - (b.z || 0));
    sorted.forEach((el) => {
      fake.appendChild(renderElement(el, { scale: 1 }));
    });
    inner.appendChild(fake);
  }

  return { SLIDE_W, SLIDE_H, renderSlide, renderThumb, renderElement, elStyle, applyBox };
})();