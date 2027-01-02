(function (global) {
  "use strict";

  const SC = global.SC;
  const KEY = "slidecraft-deck";
  const THEME_KEY = "slidecraft-theme";
  let saveTimer = 0;
  let historyLock = false;

  SC.pushHistory = function () {
    if (historyLock) return;
    SC.state.history.push(SC.deepClone(SC.state.deck));
    if (SC.state.history.length > 60) SC.state.history.shift();
    SC.state.future = [];
  };

  SC.commitChange = function () {
    SC.save();
    SC.syncChrome();
  };

  SC.undo = function () {
    if (!SC.state.history.length) return;
    SC.state.future.push(SC.deepClone(SC.state.deck));
    historyLock = true;
    SC.state.deck = SC.state.history.pop();
    historyLock = false;
    SC.state.slideIndex = SC.clamp(SC.state.slideIndex, 0, SC.state.deck.slides.length - 1);
    SC.state.selectedIds = [];
    SC.save();
    SC.renderAll();
  };

  SC.redo = function () {
    if (!SC.state.future.length) return;
    SC.state.history.push(SC.deepClone(SC.state.deck));
    historyLock = true;
    SC.state.deck = SC.state.future.pop();
    historyLock = false;
    SC.state.slideIndex = SC.clamp(SC.state.slideIndex, 0, SC.state.deck.slides.length - 1);
    SC.state.selectedIds = [];
    SC.save();
    SC.renderAll();
  };

  SC.save = function () {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        localStorage.setItem(KEY, JSON.stringify(SC.state.deck));
        localStorage.setItem(THEME_KEY, SC.state.deck.theme);
      } catch (err) {}
    }, 80);
  };

  SC.load = function () {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const deck = JSON.parse(raw);
      if (!deck || !Array.isArray(deck.slides) || !deck.slides.length) return null;
      return deck;
    } catch (err) {
      return null;
    }
  };

  SC.exportJSON = function () {
    const blob = new Blob([JSON.stringify(SC.state.deck, null, 2)], { type: "application/json" });
    SC.download((SC.state.deck.title || "slidecraft") + ".json", blob);
    return SC.deepClone(SC.state.deck);
  };

  SC.importJSON = function (obj) {
    const deck = typeof obj === "string" ? JSON.parse(obj) : obj;
    if (!deck || !Array.isArray(deck.slides)) throw new Error("无效工程文件");
    SC.pushHistory();
    SC.state.deck = deck;
    SC.state.slideIndex = 0;
    SC.state.selectedIds = [];
    SC.setTheme(deck.theme || "swiss");
    SC.commitChange();
    SC.renderAll();
  };

  SC.resetDemo = function () {
    SC.state.deck = SC.createDemoDeck();
    SC.state.slideIndex = 0;
    SC.state.selectedIds = [];
    SC.state.history = [];
    SC.state.future = [];
    SC.setTheme(SC.state.deck.theme);
    SC.save();
    SC.renderAll();
  };

  function wrapText(ctx, text, x, y, maxW, lineH, align) {
    const paragraphs = String(text || "").split("\n");
    let yy = y;
    paragraphs.forEach(function (para) {
      const chars = para.split("");
      let line = "";
      chars.forEach(function (ch) {
        const test = line + ch;
        if (ctx.measureText(test).width > maxW && line) {
          drawLine(ctx, line, x, yy, maxW, align);
          line = ch;
          yy += lineH;
        } else line = test;
      });
      drawLine(ctx, line, x, yy, maxW, align);
      yy += lineH;
    });
  }

  function drawLine(ctx, line, x, y, maxW, align) {
    let dx = x;
    if (align === "center") dx = x + maxW / 2;
    if (align === "right") dx = x + maxW;
    ctx.textAlign = align || "left";
    ctx.fillText(line, dx, y);
  }

  SC.renderSlideToCanvas = function (slide, scale) {
    scale = scale || 2;
    const theme = SC.themeOf(SC.state.deck);
    const canvas = document.createElement("canvas");
    canvas.width = SC.SLIDE_W * scale;
    canvas.height = SC.SLIDE_H * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    ctx.fillStyle = slide.background || theme.bg;
    ctx.fillRect(0, 0, SC.SLIDE_W, SC.SLIDE_H);
    const els = (slide.elements || []).slice().sort(function (a, b) { return (a.z || 0) - (b.z || 0); });
    els.forEach(function (el) {
      ctx.save();
      ctx.globalAlpha = el.opacity == null ? 1 : el.opacity;
      if (el.type === "shape") {
        ctx.fillStyle = SC.resolvePaint(el.fill, theme) || theme.accent;
        if (el.shape === "ellipse") {
          ctx.beginPath();
          ctx.ellipse(el.x + el.w / 2, el.y + el.h / 2, el.w / 2, el.h / 2, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (el.shape === "arrow") {
          ctx.beginPath();
          ctx.moveTo(el.x, el.y + el.h * 0.35);
          ctx.lineTo(el.x + el.w * 0.72, el.y + el.h * 0.35);
          ctx.lineTo(el.x + el.w * 0.72, el.y + el.h * 0.1);
          ctx.lineTo(el.x + el.w, el.y + el.h * 0.5);
          ctx.lineTo(el.x + el.w * 0.72, el.y + el.h * 0.9);
          ctx.lineTo(el.x + el.w * 0.72, el.y + el.h * 0.65);
          ctx.lineTo(el.x, el.y + el.h * 0.65);
          ctx.closePath();
          ctx.fill();
        } else {
          const r = el.shape === "roundrect" ? el.radius || 16 : el.radius || 0;
          roundRect(ctx, el.x, el.y, el.w, el.h, r);
          ctx.fill();
          if (el.strokeWidth) {
            ctx.strokeStyle = SC.resolvePaint(el.stroke, theme) || theme.line;
            ctx.lineWidth = el.strokeWidth;
            ctx.stroke();
          }
        }
      } else if (el.type === "text") {
        ctx.fillStyle = SC.resolvePaint(el.color, theme) || theme.ink;
        ctx.font = (el.fontWeight || 500) + " " + (el.fontSize || 28) + "px " + (el.fontFamily || theme.font);
        ctx.textBaseline = "top";
        wrapText(ctx, el.text, el.x, el.y, el.w, (el.fontSize || 28) * (el.lineHeight || 1.25), el.align || "left");
      } else if (el.type === "kpi") {
        ctx.fillStyle = SC.resolvePaint(el.fill, theme) || theme.card;
        roundRect(ctx, el.x, el.y, el.w, el.h, el.radius != null ? el.radius : theme.radius);
        ctx.fill();
        ctx.fillStyle = theme.muted;
        ctx.font = "700 20px " + theme.font;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(el.label || "", el.x + 28, el.y + 36);
        ctx.fillStyle = SC.resolvePaint(el.color, theme) || theme.accent;
        ctx.font = "780 64px " + theme.display;
        ctx.fillText((el.prefix || "") + SC.formatNumber(el.value, el.decimals) + (el.suffix || ""), el.x + 28, el.y + 90);
        ctx.fillStyle = theme.muted;
        ctx.font = "400 20px " + theme.font;
        ctx.fillText(el.caption || "", el.x + 28, el.y + el.h - 56);
      } else if (el.type === "chart") {
        ctx.fillStyle = theme.card;
        roundRect(ctx, el.x, el.y, el.w, el.h, theme.radius);
        ctx.fill();
        drawChart(ctx, el, theme);
      } else if (el.type === "code") {
        ctx.fillStyle = theme.codeBg;
        roundRect(ctx, el.x, el.y, el.w, el.h, el.radius || 10);
        ctx.fill();
        ctx.fillStyle = theme.codeInk;
        ctx.font = "18px Consolas, monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        String(el.code || "").split("\n").forEach(function (line, i) {
          ctx.fillText(line, el.x + 20, el.y + 48 + i * 26);
        });
      }
      ctx.restore();
    });
    return canvas;
  };

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r || 0, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawChart(ctx, el, theme) {
    const labels = el.labels || [];
    const series = el.series || [];
    ctx.fillStyle = theme.ink;
    ctx.font = "700 20px " + theme.font;
    ctx.textAlign = "left";
    ctx.fillText(el.title || "", el.x + 24, el.y + 28);
    if (el.chartType === "donut") {
      const values = (series[0] && series[0].values) || [];
      const total = values.reduce(function (a, b) { return a + (Number(b) || 0); }, 0) || 1;
      let a = -Math.PI / 2;
      const cx = el.x + el.w / 2;
      const cy = el.y + el.h / 2 + 10;
      const r = Math.min(el.w, el.h) * 0.28;
      values.forEach(function (v, i) {
        const sweep = ((Number(v) || 0) / total) * Math.PI * 2;
        ctx.beginPath();
        ctx.strokeStyle = theme.chart[i % theme.chart.length];
        ctx.lineWidth = Math.max(18, r * 0.38);
        ctx.arc(cx, cy, r, a, a + sweep);
        ctx.stroke();
        a += sweep;
      });
      return;
    }
    const pad = { t: 56, r: 28, b: 48, l: 52 };
    const plotW = el.w - pad.l - pad.r;
    const plotH = el.h - pad.t - pad.b;
    let ymax = 1;
    series.forEach(function (s) { (s.values || []).forEach(function (v) { if (v > ymax) ymax = v; }); });
    ymax *= 1.08;
    const n = Math.max(labels.length, 1);
    if (el.chartType === "line") {
      series.forEach(function (s, si) {
        ctx.beginPath();
        ctx.strokeStyle = theme.chart[si % theme.chart.length];
        ctx.lineWidth = 3;
        (s.values || []).forEach(function (v, i) {
          const x = el.x + pad.l + ((i + 0.5) * plotW) / n;
          const y = el.y + pad.t + plotH - ((Number(v) || 0) / ymax) * plotH;
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        });
        ctx.stroke();
      });
    } else {
      const group = series.length || 1;
      labels.forEach(function (_, i) {
        series.forEach(function (s, si) {
          const v = Number((s.values || [])[i]) || 0;
          const bh = (v / ymax) * plotH;
          const gap = plotW / n;
          const barW = Math.max(8, (gap * 0.62) / group);
          const x = el.x + pad.l + i * gap + (gap - barW * group) / 2 + si * barW;
          const y = el.y + pad.t + plotH - bh;
          ctx.fillStyle = theme.chart[si % theme.chart.length];
          ctx.fillRect(x, y, barW - 4, bh);
        });
      });
    }
  }

  SC.exportPNG = function (slideIndex) {
    const i = slideIndex == null ? SC.state.slideIndex : slideIndex;
    const canvas = SC.renderSlideToCanvas(SC.state.deck.slides[i], 2);
    return new Promise(function (resolve) {
      canvas.toBlob(function (blob) {
        SC.download((SC.state.deck.slides[i].name || "slide") + ".png", blob);
        resolve({ width: canvas.width, height: canvas.height, bytes: blob.size });
      }, "image/png");
    });
  };

  SC.bindPersist = function () {
    SC.qs("#btn-undo").addEventListener("click", SC.undo);
    SC.qs("#btn-redo").addEventListener("click", SC.redo);
    SC.qs("#btn-export").addEventListener("click", function () { SC.exportJSON(); });
    SC.qs("#btn-png").addEventListener("click", function () { SC.exportPNG(); });
    SC.qs("#btn-import").addEventListener("click", function () { SC.qs("#file-import").click(); });
    SC.qs("#file-import").addEventListener("change", function (evt) {
      const file = evt.target.files && evt.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        try { SC.importJSON(String(reader.result)); }
        catch (err) { alert("无法导入该 JSON 工程文件"); }
      };
      reader.readAsText(file);
      evt.target.value = "";
    });
  };
})(window);
