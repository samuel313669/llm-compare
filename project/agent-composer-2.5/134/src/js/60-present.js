const SlidePresent = (() => {
  function animateKpiCounts(slide, values, duration) {
    const dur = duration || 1200;
    const start = performance.now();
    const kpis = slide.elements.filter((e) => e.type === "kpi");
    const from = {};
    kpis.forEach((k) => {
      from[k.id] = 0;
      values[k.id] = 0;
    });
    return new Promise((resolve) => {
      function frame(now) {
        const t = Math.min(1, (now - start) / dur);
        const e = 1 - Math.pow(1 - t, 3);
        kpis.forEach((k) => {
          values[k.id] = k.value * e;
        });
        if (t < 1) requestAnimationFrame(frame);
        else {
          kpis.forEach((k) => {
            values[k.id] = k.value;
          });
          resolve();
        }
      }
      requestAnimationFrame(frame);
    });
  }

  function initLaser(canvas) {
    const ctx = canvas.getContext("2d");
    const pts = [];
    let enabled = false;

    function resize() {
      canvas.width = canvas.offsetWidth * devicePixelRatio;
      canvas.height = canvas.offsetHeight * devicePixelRatio;
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (pts.length < 2) {
        requestAnimationFrame(draw);
        return;
      }
      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        const age = performance.now() - p1.t;
        const alpha = Math.max(0, 1 - age / 480);
        ctx.strokeStyle = `rgba(255,40,40,${alpha * 0.85})`;
        ctx.lineWidth = 4 * alpha + 1;
        ctx.shadowColor = "rgba(255,80,80,0.9)";
        ctx.shadowBlur = 12 * alpha;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
      const cutoff = performance.now() - 500;
      while (pts.length && pts[0].t < cutoff) pts.shift();
      requestAnimationFrame(draw);
    }
    draw();

    canvas.parentElement.addEventListener("mousemove", (ev) => {
      if (!enabled) return;
      const r = canvas.getBoundingClientRect();
      pts.push({ x: ev.clientX - r.left, y: ev.clientY - r.top, t: performance.now() });
      if (pts.length > 80) pts.shift();
    });

    return {
      setEnabled(v) {
        enabled = v;
        if (!v) pts.length = 0;
      },
    };
  }

  function initInk(canvas) {
    const ctx = canvas.getContext("2d");
    let drawing = false;
    let enabled = false;
    let color = "#ffe566";
    let width = 4;

    function resize() {
      canvas.width = canvas.offsetWidth * devicePixelRatio;
      canvas.height = canvas.offsetHeight * devicePixelRatio;
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    }
    resize();

    function pos(ev) {
      const r = canvas.getBoundingClientRect();
      return { x: ev.clientX - r.left, y: ev.clientY - r.top };
    }

    canvas.addEventListener("pointerdown", (ev) => {
      if (!enabled) return;
      drawing = true;
      const p = pos(ev);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
    });
    canvas.addEventListener("pointermove", (ev) => {
      if (!drawing || !enabled) return;
      const p = pos(ev);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    });
    window.addEventListener("pointerup", () => {
      drawing = false;
    });

    return {
      setEnabled(v) {
        enabled = v;
        canvas.classList.toggle("drawing", v);
      },
      clear() {
        ctx.clearRect(0, 0, canvas.width / devicePixelRatio, canvas.height / devicePixelRatio);
      },
      setColor(c) {
        color = c;
      },
      setWidth(w) {
        width = w;
      },
    };
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  return { animateKpiCounts, initLaser, initInk, formatTime };
})();