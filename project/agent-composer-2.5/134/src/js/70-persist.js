const SlidePersist = (() => {
  const STORAGE_KEY = "slidecraft-studio-v1";
  const MAX_UNDO = 60;

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function save(deck) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(deck));
    } catch {
      /* quota */
    }
  }

  function createHistory(deck) {
    return {
      stack: [JSON.stringify(deck)],
      index: 0,
      push(deck) {
        const snap = JSON.stringify(deck);
        if (this.stack[this.index] === snap) return;
        this.stack = this.stack.slice(0, this.index + 1);
        this.stack.push(snap);
        if (this.stack.length > MAX_UNDO) this.stack.shift();
        this.index = this.stack.length - 1;
      },
      undo() {
        if (this.index <= 0) return null;
        this.index -= 1;
        return JSON.parse(this.stack[this.index]);
      },
      redo() {
        if (this.index >= this.stack.length - 1) return null;
        this.index += 1;
        return JSON.parse(this.stack[this.index]);
      },
      canUndo() {
        return this.index > 0;
      },
      canRedo() {
        return this.index < this.stack.length - 1;
      },
    };
  }

  function exportJSON(deck) {
    return JSON.stringify(deck, null, 2);
  }

  function importJSON(text) {
    const data = JSON.parse(text);
    if (!data.slides || !Array.isArray(data.slides)) throw new Error("invalid deck");
    return data;
  }

  function rasterSlide(slide, theme) {
    const { SLIDE_W, SLIDE_H } = SlideRender;
    const prev = document.documentElement.dataset.theme;
    document.documentElement.dataset.theme = theme || "swiss";
    const canvas = document.createElement("canvas");
    canvas.width = SLIDE_W;
    canvas.height = SLIDE_H;
    const ctx = canvas.getContext("2d");
    const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg-slide").trim() || "#fafaf8";
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);
    const fg = getComputedStyle(document.documentElement).getPropertyValue("--fg").trim() || "#1a1a1a";
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#e63946";
    const accentSoft = getComputedStyle(document.documentElement).getPropertyValue("--accent-soft").trim() || "rgba(230,57,70,0.15)";
    slide.elements.forEach((el) => {
      if (el.type === "text") {
        ctx.fillStyle = el.color && !el.color.startsWith("var") ? el.color : fg;
        ctx.font = `${el.fontWeight || 400} ${el.fontSize || 32}px system-ui,sans-serif`;
        ctx.textAlign = el.align || "left";
        (el.content || "").split("\n").forEach((line, i) => {
          ctx.fillText(line, el.x, el.y + (el.fontSize || 32) * (i + 1));
        });
      } else if (el.type === "kpi") {
        ctx.fillStyle = accentSoft;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.fillRect(el.x, el.y, el.w, el.h);
        ctx.strokeRect(el.x, el.y, el.w, el.h);
        ctx.fillStyle = fg;
        ctx.font = `800 ${el.fontSize || 48}px system-ui,sans-serif`;
        ctx.fillText(`${el.value}${el.suffix || ""}`, el.x + 20, el.y + (el.fontSize || 48) + 10);
        ctx.font = "400 22px system-ui,sans-serif";
        ctx.fillStyle = "#666";
        ctx.fillText(el.label || "", el.x + 20, el.y + el.h - 24);
      } else if (el.type === "chart") {
        ctx.strokeStyle = "#ccc";
        ctx.strokeRect(el.x, el.y, el.w, el.h);
        const max = Math.max(...el.rows.map((r) => r.value), 1);
        const bw = el.w / el.rows.length;
        el.rows.forEach((row, i) => {
          const bh = (row.value / max) * (el.h - 40);
          ctx.fillStyle = (el.colors && el.colors[i % el.colors.length]) || accent;
          ctx.fillRect(el.x + i * bw + bw * 0.1, el.y + el.h - bh - 20, bw * 0.8, bh);
        });
      } else if (el.type === "shape") {
        ctx.fillStyle = accentSoft;
        ctx.strokeStyle = accent;
        ctx.lineWidth = el.strokeWidth || 2;
        if (el.shape === "round") {
          ctx.beginPath();
          ctx.ellipse(el.x + el.w / 2, el.y + el.h / 2, el.w / 2, el.h / 2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillRect(el.x, el.y, el.w, el.h);
          ctx.strokeRect(el.x, el.y, el.w, el.h);
        }
        if (el.label) {
          ctx.fillStyle = fg;
          ctx.font = "600 24px system-ui,sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(el.label, el.x + el.w / 2, el.y + el.h / 2 + 8);
          ctx.textAlign = "left";
        }
      }
    });
    document.documentElement.dataset.theme = prev;
    return canvas;
  }

  async function renderSlideToPNG(slide, theme) {
    const canvas = rasterSlide(slide, theme);
    return new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b), "image/png");
    });
  }

  return { load, save, createHistory, exportJSON, importJSON, renderSlideToPNG, rasterSlide, STORAGE_KEY };
})();