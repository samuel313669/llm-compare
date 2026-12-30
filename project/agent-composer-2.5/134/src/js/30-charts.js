const SlideCharts = (() => {
  function drawBar(svg, w, h, rows, colors, animT) {
    const pad = { t: 20, r: 16, b: 36, l: 44 };
    const iw = w - pad.l - pad.r;
    const ih = h - pad.t - pad.b;
    const max = Math.max(...rows.map((r) => r.value), 1);
    const bw = iw / rows.length;
    rows.forEach((row, i) => {
      const bh = (row.value / max) * ih * (animT !== undefined ? animT : 1);
      const x = pad.l + i * bw + bw * 0.15;
      const y = pad.t + ih - bh;
      const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      rect.setAttribute("x", String(x));
      rect.setAttribute("y", String(y));
      rect.setAttribute("width", String(bw * 0.7));
      rect.setAttribute("height", String(bh));
      rect.setAttribute("fill", colors[i % colors.length]);
      rect.setAttribute("rx", "4");
      svg.appendChild(rect);
      const tx = document.createElementNS("http://www.w3.org/2000/svg", "text");
      tx.setAttribute("x", String(x + bw * 0.35));
      tx.setAttribute("y", String(h - 8));
      tx.setAttribute("text-anchor", "middle");
      tx.setAttribute("fill", "currentColor");
      tx.setAttribute("font-size", "12");
      tx.textContent = row.label;
      svg.appendChild(tx);
    });
  }

  function drawLine(svg, w, h, rows, color, animT) {
    const pad = { t: 20, r: 16, b: 36, l: 44 };
    const iw = w - pad.l - pad.r;
    const ih = h - pad.t - pad.b;
    const max = Math.max(...rows.map((r) => r.line ?? r.value), 1);
    const pts = rows.map((row, i) => {
      const v = row.line ?? row.value;
      const t = animT !== undefined ? animT : 1;
      const x = pad.l + (i / Math.max(rows.length - 1, 1)) * iw;
      const y = pad.t + ih - (v / max) * ih * t;
      return `${x},${y}`;
    });
    const poly = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
    poly.setAttribute("points", pts.join(" "));
    poly.setAttribute("fill", "none");
    poly.setAttribute("stroke", color || "#e63946");
    poly.setAttribute("stroke-width", "3");
    poly.setAttribute("stroke-linecap", "round");
    svg.appendChild(poly);
  }

  function drawDonut(svg, w, h, rows, colors, animT) {
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.36;
    const ir = r * 0.55;
    const total = rows.reduce((s, r) => s + r.value, 0) || 1;
    let angle = -Math.PI / 2;
    const t = animT !== undefined ? animT : 1;
    rows.forEach((row, i) => {
      const sweep = (row.value / total) * Math.PI * 2 * t;
      const x1 = cx + Math.cos(angle) * r;
      const y1 = cy + Math.sin(angle) * r;
      const x2 = cx + Math.cos(angle + sweep) * r;
      const y2 = cy + Math.sin(angle + sweep) * r;
      const large = sweep > Math.PI ? 1 : 0;
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      const d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
      path.setAttribute("d", d);
      path.setAttribute("fill", colors[i % colors.length]);
      path.setAttribute("opacity", "0.92");
      svg.appendChild(path);
      angle += sweep;
    });
    const hole = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    hole.setAttribute("cx", String(cx));
    hole.setAttribute("cy", String(cy));
    hole.setAttribute("r", String(ir));
    hole.setAttribute("fill", "var(--bg-slide)");
    svg.appendChild(hole);
  }

  function renderChart(el, animT) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `0 0 ${el.w} ${el.h}`);
    const colors = el.colors || ["#3d8bfd", "#e63946", "#2a9d8f", "#f4a261"];
    if (el.chartType === "bar") {
      drawBar(svg, el.w, el.h, el.rows, colors, animT);
    } else if (el.chartType === "line") {
      drawLine(svg, el.w, el.h, el.rows, colors[0], animT);
    } else if (el.chartType === "donut") {
      drawDonut(svg, el.w, el.h, el.rows, colors, animT);
    } else if (el.chartType === "combo") {
      drawBar(svg, el.w, el.h, el.rows, colors, animT);
      drawLine(svg, el.w, el.h, el.rows, colors[1] || "#e63946", animT);
    }
    return svg;
  }

  function highlightCode(code, lang) {
    const esc = (s) =>
      s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    let html = esc(code);
    if (lang === "javascript" || lang === "js") {
      html = html
        .replace(
          /\b(async|function|return|const|let|await|for|of|if|else)\b/g,
          '<span class="tok-kw">$1</span>'
        )
        .replace(/(\/\/[^\n]*)/g, '<span class="tok-cm">$1</span>')
        .replace(/\b(\d+)\b/g, '<span class="tok-num">$1</span>');
    }
    return html;
  }

  return { renderChart, highlightCode };
})();