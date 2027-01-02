(function (global) {
  "use strict";

  const SC = global.SC;

  SC.magicPairs = function (fromSlide, toSlide) {
    const fromMap = {};
    (fromSlide.elements || []).forEach(function (e) {
      if (e.magicId) fromMap[e.magicId] = e;
    });
    const pairs = [];
    (toSlide.elements || []).forEach(function (e) {
      if (e.magicId && fromMap[e.magicId]) {
        pairs.push({ magicId: e.magicId, from: fromMap[e.magicId], to: e });
      }
    });
    return pairs;
  };

  SC.interpolateMagic = function (fromEl, toEl, t) {
    const theme = SC.themeOf(SC.state.deck);
    const fromColor = SC.resolvePaint(fromEl.color || fromEl.fill, theme) || theme.accent;
    const toColor = SC.resolvePaint(toEl.color || toEl.fill, theme) || theme.accent;
    return {
      x: SC.lerp(fromEl.x, toEl.x, t),
      y: SC.lerp(fromEl.y, toEl.y, t),
      w: SC.lerp(fromEl.w, toEl.w, t),
      h: SC.lerp(fromEl.h, toEl.h, t),
      opacity: SC.lerp(fromEl.opacity == null ? 1 : fromEl.opacity, toEl.opacity == null ? 1 : toEl.opacity, t),
      fontSize: SC.lerp(fromEl.fontSize || 32, toEl.fontSize || fromEl.fontSize || 32, t),
      color: SC.lerpColor(fromColor, toColor, t),
    };
  };

  function hideMagic(root, ids) {
    ids.forEach(function (id) {
      const n = root.querySelector('[data-magic-id="' + id + '"]');
      if (n) n.style.visibility = "hidden";
    });
  }

  SC.runTransition = function (fromSlide, toSlide, transition, done) {
    const fromRoot = SC.qs("#present-from");
    const toRoot = SC.qs("#present-to");
    const magicLayer = SC.qs("#magic-layer");
    const theme = SC.themeOf(SC.state.deck);
    const stage = SC.qs("#present-stage");
    const scale = stage.clientWidth / SC.SLIDE_W;

    fromRoot.innerHTML = "";
    toRoot.innerHTML = "";
    magicLayer.innerHTML = "";
    fromRoot.style.transform = "scale(" + scale + ")";
    toRoot.style.transform = "scale(" + scale + ")";
    magicLayer.style.transform = "scale(" + scale + ")";
    magicLayer.style.transformOrigin = "top left";
    fromRoot.style.transformOrigin = "top left";
    toRoot.style.transformOrigin = "top left";
    fromRoot.style.width = SC.SLIDE_W + "px";
    fromRoot.style.height = SC.SLIDE_H + "px";
    toRoot.style.width = SC.SLIDE_W + "px";
    toRoot.style.height = SC.SLIDE_H + "px";
    magicLayer.style.width = SC.SLIDE_W + "px";
    magicLayer.style.height = SC.SLIDE_H + "px";

    const fromInner = document.createElement("div");
    const toInner = document.createElement("div");
    SC.renderSlide(fromSlide, theme, fromInner, { present: true, step: 99, animateCharts: false });
    SC.renderSlide(toSlide, theme, toInner, { present: true, step: SC.state.present.step, animateCharts: true, countUp: true });
    fromRoot.appendChild(fromInner);
    toRoot.appendChild(toInner);

    const kind = transition || toSlide.transition || "fade";
    const pairs = kind === "magic" ? SC.magicPairs(fromSlide, toSlide) : [];

    fromRoot.className = "present-slide from-slide";
    toRoot.className = "present-slide to-slide";

    if (kind === "magic" && pairs.length) {
      const ids = pairs.map(function (p) { return p.magicId; });
      hideMagic(fromInner, ids);
      hideMagic(toInner, ids);
      toRoot.style.opacity = "0";
      fromRoot.style.opacity = "1";

      const ghosts = pairs.map(function (p) {
        const ghost = SC.renderElement(p.from, theme, {});
        ghost.classList.add("magic-ghost");
        ghost.style.visibility = "visible";
        magicLayer.appendChild(ghost);
        const incoming = SC.renderElement(p.to, theme, { animateCharts: true });
        incoming.classList.add("magic-ghost");
        incoming.style.opacity = "0";
        magicLayer.appendChild(incoming);
        return { pair: p, fromNode: ghost, toNode: incoming };
      });

      const start = SC.now();
      const dur = 780;
      function frame(now) {
        const raw = SC.clamp((now - start) / dur, 0, 1);
        const t = SC.easeInOut(raw);
        fromRoot.style.opacity = String(1 - t);
        toRoot.style.opacity = String(t);
        ghosts.forEach(function (g) {
          const m = SC.interpolateMagic(g.pair.from, g.pair.to, t);
          [g.fromNode, g.toNode].forEach(function (node) {
            node.style.left = m.x + "px";
            node.style.top = m.y + "px";
            node.style.width = m.w + "px";
            node.style.height = m.h + "px";
          });
          g.fromNode.style.opacity = String((g.pair.from.opacity == null ? 1 : g.pair.from.opacity) * (1 - t));
          g.toNode.style.opacity = String((g.pair.to.opacity == null ? 1 : g.pair.to.opacity) * t);
          if (g.pair.from.fontSize || g.pair.to.fontSize) {
            g.fromNode.style.fontSize = m.fontSize + "px";
          }
          g.toNode.style.color = m.color;
        });
        if (raw < 1) requestAnimationFrame(frame);
        else {
          magicLayer.innerHTML = "";
          fromRoot.innerHTML = "";
          toRoot.style.opacity = "1";
          ids.forEach(function (id) {
            const n = toInner.querySelector('[data-magic-id="' + id + '"]');
            if (n) n.style.visibility = "visible";
          });
          SC.countUpKpis(toInner, 800);
          if (done) done();
        }
      }
      requestAnimationFrame(frame);
      return;
    }

    toRoot.style.opacity = "1";
    fromRoot.style.opacity = "1";
    if (kind === "push") {
      fromRoot.classList.add("is-push-out");
      toRoot.classList.add("is-push-in");
    } else if (kind === "zoom") {
      fromRoot.classList.add("is-zoom-out");
      toRoot.classList.add("is-zoom-in");
    } else {
      fromRoot.classList.add("is-fade-out");
      toRoot.classList.add("is-fade-in");
    }
    setTimeout(function () {
      fromRoot.innerHTML = "";
      fromRoot.className = "present-slide from-slide";
      toRoot.className = "present-slide to-slide";
      SC.countUpKpis(toInner, 800);
      if (done) done();
    }, 520);
  };

  SC.showPresentSlide = function (slide, opts) {
    opts = opts || {};
    const toRoot = SC.qs("#present-to");
    const fromRoot = SC.qs("#present-from");
    const magicLayer = SC.qs("#magic-layer");
    const theme = SC.themeOf(SC.state.deck);
    const stage = SC.qs("#present-stage");
    const scale = stage.clientWidth / SC.SLIDE_W;
    fromRoot.innerHTML = "";
    magicLayer.innerHTML = "";
    toRoot.innerHTML = "";
    toRoot.style.opacity = "1";
    toRoot.style.transform = "scale(" + scale + ")";
    toRoot.style.transformOrigin = "top left";
    toRoot.style.width = SC.SLIDE_W + "px";
    toRoot.style.height = SC.SLIDE_H + "px";
    const inner = document.createElement("div");
    SC.renderSlide(slide, theme, inner, {
      present: true,
      step: opts.step == null ? 99 : opts.step,
      animateCharts: true,
      countUp: true,
    });
    toRoot.appendChild(inner);
    SC.countUpKpis(inner, 800);
  };
})(window);
