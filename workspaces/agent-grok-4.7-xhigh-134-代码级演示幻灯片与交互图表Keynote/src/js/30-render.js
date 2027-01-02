(function (global) {
  "use strict";

  const SC = global.SC;

  function paint(el, theme, fallback) {
    const v = SC.resolvePaint(el, theme);
    return v || fallback || "";
  }

  function fontStack(element, theme) {
    if (element.fontFamily) return element.fontFamily;
    if ((element.fontSize || 0) >= 40) return theme.display;
    return theme.font;
  }

  SC.applyThemeVars = function (node, theme) {
    node.style.setProperty("--sl-bg", theme.bg);
    node.style.setProperty("--sl-ink", theme.ink);
    node.style.setProperty("--sl-muted", theme.muted);
    node.style.setProperty("--sl-faint", theme.faint);
    node.style.setProperty("--sl-accent", theme.accent);
    node.style.setProperty("--sl-card", theme.card);
    node.style.setProperty("--sl-line", theme.line);
    node.style.setProperty("--sl-code-bg", theme.codeBg);
    node.style.setProperty("--sl-code-ink", theme.codeInk);
    node.style.fontFamily = theme.font;
    node.style.background = theme.bg;
    node.style.color = theme.ink;
    node.dataset.theme = theme.id;
  };

  function shadowCss(on, theme) {
    if (!on) return "none";
    if (theme.id === "deep") return "0 18px 50px rgba(0,0,0,.45)";
    if (theme.id === "sand") return "0 16px 36px rgba(70,48,24,.14)";
    return "0 14px 32px rgba(20,16,10,.10)";
  }

  SC.renderElement = function (element, theme, opts) {
    opts = opts || {};
    const node = document.createElement("div");
    node.className = "sl-el sl-" + element.type;
    node.dataset.id = element.id;
    node.dataset.type = element.type;
    if (element.magicId) node.dataset.magicId = element.magicId;
    node.style.left = element.x + "px";
    node.style.top = element.y + "px";
    node.style.width = element.w + "px";
    node.style.height = element.h + "px";
    node.style.zIndex = String(element.z || 1);
    node.style.opacity = String(element.opacity == null ? 1 : element.opacity);
    if (element.rotate) node.style.transform = "rotate(" + element.rotate + "deg)";

    const hiddenStep = opts.present && element.step && opts.step < element.step;
    if (hiddenStep) node.classList.add("is-step-hidden");

    if (element.type === "text") {
      node.style.color = paint(element.color, theme, theme.ink);
      node.style.fontSize = (element.fontSize || 28) + "px";
      node.style.fontWeight = String(element.fontWeight || 500);
      node.style.fontFamily = fontStack(element, theme);
      node.style.textAlign = element.align || "left";
      node.style.lineHeight = String(element.lineHeight || 1.25);
      node.style.letterSpacing = (element.letterSpacing || 0) + "px";
      node.style.background = paint(element.fill, theme, "transparent");
      node.style.borderRadius = (element.radius || 0) + "px";
      node.style.boxShadow = shadowCss(element.shadow, theme);
      node.style.whiteSpace = "pre-wrap";
      node.style.overflow = "hidden";
      const inner = document.createElement("div");
      inner.className = "sl-text-inner";
      inner.textContent = element.text || "";
      node.appendChild(inner);
    } else if (element.type === "kpi") {
      node.style.background = paint(element.fill, theme, theme.card);
      node.style.borderRadius = (element.radius != null ? element.radius : theme.radius) + "px";
      node.style.boxShadow = shadowCss(element.shadow !== false, theme);
      node.style.border = "1px solid " + theme.line;
      node.style.color = paint(element.color, theme, theme.ink);
      const label = document.createElement("div");
      label.className = "kpi-label";
      label.textContent = element.label || "";
      const value = document.createElement("div");
      value.className = "kpi-value";
      value.dataset.value = String(element.value);
      const shownNum = opts.countUp && element.countUp !== false ? 0 : element.value;
      value.textContent = (element.prefix || "") + SC.formatNumber(shownNum, element.decimals) + (element.suffix || "");
      value.style.color = paint(element.color, theme, theme.accent);
      const shownText = (element.prefix || "") + SC.formatNumber(element.value, element.decimals) + (element.suffix || "");
      const fit = Math.min((element.w - 56) / Math.max(3.6, shownText.length * 0.58), element.h / 3.2);
      value.style.fontSize = Math.max(22, Math.min(78, fit)) + "px";
      const cap = document.createElement("div");
      cap.className = "kpi-caption";
      cap.textContent = element.caption || "";
      node.appendChild(label);
      node.appendChild(value);
      node.appendChild(cap);
    } else if (element.type === "chart") {
      node.style.background = paint(element.fill, theme, theme.card);
      node.style.borderRadius = (element.radius != null ? element.radius : theme.radius) + "px";
      node.style.boxShadow = shadowCss(element.shadow !== false, theme);
      node.style.border = "1px solid " + theme.line;
      node.style.overflow = "hidden";
      node.innerHTML = SC.renderChartSVG(element, theme, { animate: !!opts.animateCharts });
    } else if (element.type === "code") {
      node.style.background = paint(element.fill, theme, theme.codeBg);
      node.style.color = theme.codeInk;
      node.style.borderRadius = (element.radius != null ? element.radius : 10) + "px";
      node.style.overflow = "hidden";
      const head = document.createElement("div");
      head.className = "code-head";
      head.innerHTML = "<span></span><span></span><span></span><em>" + SC.escapeHtml(element.language || "javascript") + "</em>";
      const pre = document.createElement("pre");
      pre.className = "code-body";
      pre.innerHTML = SC.highlightCode(element.code || "", element.language || "javascript");
      node.appendChild(head);
      node.appendChild(pre);
    } else if (element.type === "shape") {
      const fill = paint(element.fill, theme, theme.accent);
      const stroke = paint(element.stroke, theme, "transparent");
      node.style.background = element.shape === "arrow" || element.shape === "line" ? "transparent" : fill;
      node.style.border = (element.strokeWidth || 0) + "px solid " + stroke;
      node.style.boxShadow = shadowCss(element.shadow, theme);
      if (element.shape === "ellipse") node.style.borderRadius = "50%";
      else if (element.shape === "roundrect") node.style.borderRadius = (element.radius || 16) + "px";
      else node.style.borderRadius = (element.radius || 0) + "px";
      if (element.shape === "arrow") {
        node.innerHTML =
          '<svg viewBox="0 0 100 24" width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true">' +
          '<path d="M0 8 H72 V2 L100 12 L72 22 V16 H0 Z" fill="' + fill + '"/></svg>';
      } else if (element.shape === "triangle") {
        node.style.background = "transparent";
        node.innerHTML =
          '<svg viewBox="0 0 100 100" width="100%" height="100%" preserveAspectRatio="none"><polygon points="50,4 96,96 4,96" fill="' +
          fill +
          '"/></svg>';
      } else if (element.shape === "line") {
        node.style.background = fill;
        node.style.height = Math.max(2, element.strokeWidth || element.h) + "px";
      }
    }
    return node;
  };

  SC.renderSlide = function (slide, theme, target, opts) {
    opts = opts || {};
    target.innerHTML = "";
    target.classList.add("slide-root");
    SC.applyThemeVars(target, theme);
    if (slide.background) target.style.background = slide.background;
    const sorted = (slide.elements || []).slice().sort(function (a, b) {
      return (a.z || 0) - (b.z || 0);
    });
    sorted.forEach(function (element) {
      target.appendChild(SC.renderElement(element, theme, opts));
    });
    return target;
  };

  SC.countUpKpis = function (root, duration) {
    const nodes = root.querySelectorAll(".kpi-value");
    const start = SC.now();
    const dur = duration || 900;
    function frame(now) {
      const t = SC.clamp((now - start) / dur, 0, 1);
      const e = SC.easeInOut(t);
      nodes.forEach(function (n) {
        const host = n.closest(".sl-kpi");
        if (!host) return;
        const id = host.dataset.id;
        const el = SC._lookupElement && SC._lookupElement(id);
        if (!el) return;
        const v = (Number(el.value) || 0) * e;
        n.textContent = (el.prefix || "") + SC.formatNumber(v, el.decimals) + (el.suffix || "");
      });
      if (t < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };

  SC.fitStage = function () {
    const wrap = SC.qs("#stage-wrap");
    const scaler = SC.qs("#stage-scaler");
    if (!wrap || !scaler) return 1;
    const pad = 36;
    const sw = Math.max(120, wrap.clientWidth - pad);
    const sh = Math.max(80, wrap.clientHeight - pad);
    const scale = Math.min(sw / SC.SLIDE_W, sh / SC.SLIDE_H);
    const sizer = SC.qs("#stage-sizer");
    scaler.style.width = SC.SLIDE_W + "px";
    scaler.style.height = SC.SLIDE_H + "px";
    scaler.style.transform = "scale(" + scale + ")";
    scaler.dataset.scale = String(scale);
    if (sizer) {
      sizer.style.width = SC.SLIDE_W * scale + "px";
      sizer.style.height = SC.SLIDE_H * scale + "px";
    }
    return scale;
  };

  SC.canvasPoint = function (evt) {
    const scaler = SC.qs("#stage-scaler");
    const rect = scaler.getBoundingClientRect();
    const scale = Number(scaler.dataset.scale || 1) || 1;
    return {
      x: (evt.clientX - rect.left) / scale,
      y: (evt.clientY - rect.top) / scale,
      scale: scale,
    };
  };
})(window);
