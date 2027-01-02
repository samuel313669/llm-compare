const SlideMagic = (() => {
  const { lerp, lerpColor, deepClone } = SlideUtil;

  function pairsForTransition(fromSlide, toSlide) {
    const pairs = [];
    if (!fromSlide || !toSlide) return pairs;
    const byMagic = (slide) => {
      const map = {};
      slide.elements.forEach((el) => {
        if (el.magicId) map[el.magicId] = el;
      });
      return map;
    };
    const a = byMagic(fromSlide);
    const b = byMagic(toSlide);
    Object.keys(a).forEach((mid) => {
      if (b[mid]) pairs.push({ magicId: mid, from: deepClone(a[mid]), to: deepClone(b[mid]) });
    });
    return pairs;
  }

  function interpolateElement(from, to, t) {
    const out = deepClone(to);
    out.x = lerp(from.x, to.x, t);
    out.y = lerp(from.y, to.y, t);
    out.w = lerp(from.w, to.w, t);
    out.h = lerp(from.h, to.h, t);
    if (from.fontSize && to.fontSize) out.fontSize = lerp(from.fontSize, to.fontSize, t);
    if (from.type === "kpi" && to.type === "kpi") {
      out.value = lerp(from.value, to.value, t);
    }
    out._opacity = t < 1 ? 1 : 1;
    return out;
  }

  function runMagicMove(pairs, container, scale, duration, onDone) {
    const dur = duration || 650;
    const start = performance.now();
    const ghosts = [];
    const layer = document.createElement("div");
    layer.className = "magic-layer";
    layer.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:200;";
    container.appendChild(layer);

    pairs.forEach(({ from, to }) => {
      const g = document.createElement("div");
      g.className = "magic-ghost";
      const el = SlideRender.renderElement(interpolateElement(from, to, 0), { scale });
      g.appendChild(el);
      layer.appendChild(g);
      ghosts.push({ g, from, to, el });
    });

    function frame(now) {
      const t = Math.min(1, (now - start) / dur);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      ghosts.forEach(({ g, from, to }) => {
        const mid = interpolateElement(from, to, ease);
        Object.assign(g.style, {
          left: `${mid.x * scale}px`,
          top: `${mid.y * scale}px`,
          width: `${mid.w * scale}px`,
          height: `${mid.h * scale}px`,
        });
        g.style.opacity = String(lerp(0.85, 1, ease));
      });
      if (t < 1) requestAnimationFrame(frame);
      else {
        layer.remove();
        if (onDone) onDone();
      }
    }
    requestAnimationFrame(frame);
  }

  function shouldMagic(fromSlide, toSlide, transition) {
    if (transition === "magic") return true;
    return pairsForTransition(fromSlide, toSlide).length > 0 && transition !== "fade";
  }

  return { pairsForTransition, interpolateElement, runMagicMove, shouldMagic };
})();