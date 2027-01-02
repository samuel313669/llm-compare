(function (global) {
  "use strict";

  const SC = global.SC;

  function maxOf(series) {
    let m = 0;
    series.forEach(function (s) {
      (s.values || []).forEach(function (v) {
        if (v > m) m = v;
      });
    });
    return m || 1;
  }

  function niceMax(v) {
    if (v <= 0) return 1;
    const exp = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / exp;
    const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
    return nice * exp;
  }

  function seriesColor(series, i, theme, el) {
    if (series.color) return SC.resolvePaint(series.color, theme) || series.color;
    return theme.chart[i % theme.chart.length];
  }

  SC.renderChartSVG = function (element, theme, opts) {
    opts = opts || {};
    const w = Math.max(80, element.w);
    const h = Math.max(80, element.h);
    const pad = { t: 56, r: 28, b: 52, l: 56 };
    const labels = element.labels || [];
    const series = element.series || [];
    const type = element.chartType || "bar";
    const ink = theme.ink;
    const muted = theme.muted;
    const line = theme.line;
    const title = element.title || "";
    const animate = !!opts.animate;
    let body = "";

    if (type === "donut") {
      const cx = w / 2;
      const cy = h / 2 + 10;
      const r = Math.min(w, h) * 0.28;
      const thick = Math.max(18, r * 0.38);
      const values = (series[0] && series[0].values) || [];
      const total = values.reduce(function (a, b) { return a + (Number(b) || 0); }, 0) || 1;
      let angle = -Math.PI / 2;
      values.forEach(function (raw, i) {
        const v = Number(raw) || 0;
        const sweep = (v / total) * Math.PI * 2;
        const a0 = angle;
        const a1 = angle + sweep;
        const large = sweep > Math.PI ? 1 : 0;
        const x0 = cx + Math.cos(a0) * r;
        const y0 = cy + Math.sin(a0) * r;
        const x1 = cx + Math.cos(a1) * r;
        const y1 = cy + Math.sin(a1) * r;
        const color = theme.chart[i % theme.chart.length];
        body +=
          '<path class="chart-arc" d="M ' + x0 + " " + y0 + " A " + r + " " + r + " 0 " + large + " 1 " + x1 + " " + y1 +
          '" fill="none" stroke="' + color + '" stroke-width="' + thick + '" stroke-linecap="butt"' +
          (animate ? ' pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"><animate attributeName="stroke-dashoffset" from="1" to="0" dur="0.8s" fill="freeze"/></path>' : "/>");
        const mid = a0 + sweep / 2;
        const lx = cx + Math.cos(mid) * (r + thick * 1.15);
        const ly = cy + Math.sin(mid) * (r + thick * 1.15);
        const anchor = Math.cos(mid) > 0.25 ? "start" : Math.cos(mid) < -0.25 ? "end" : "middle";
        body +=
          '<text x="' + lx + '" y="' + ly + '" fill="' + muted + '" font-size="15" text-anchor="' + anchor + '" dominant-baseline="middle">' +
          SC.escapeHtml(labels[i] || "") + " " + Math.round((v / total) * 100) + "%</text>";
        angle = a1;
      });
      const center = values.reduce(function (a, b) { return a + (Number(b) || 0); }, 0);
      body +=
        '<text x="' + cx + '" y="' + (cy - 8) + '" fill="' + ink + '" font-size="36" font-weight="700" text-anchor="middle">' +
        SC.escapeHtml(String(center)) + "</text>" +
        '<text x="' + cx + '" y="' + (cy + 24) + '" fill="' + muted + '" font-size="14" text-anchor="middle">合计</text>';
    } else {
      const plotW = w - pad.l - pad.r;
      const plotH = h - pad.t - pad.b;
      const ymax = niceMax(maxOf(series) * 1.08);
      const n = Math.max(labels.length, 1);
      const ticks = 4;
      for (let i = 0; i <= ticks; i++) {
        const y = pad.t + plotH - (plotH * i) / ticks;
        const val = (ymax * i) / ticks;
        body += '<line x1="' + pad.l + '" y1="' + y + '" x2="' + (w - pad.r) + '" y2="' + y + '" stroke="' + line + '" stroke-width="1"/>';
        body += '<text x="' + (pad.l - 10) + '" y="' + (y + 4) + '" fill="' + muted + '" font-size="13" text-anchor="end">' + (Math.round(val * 10) / 10) + "</text>";
      }
      labels.forEach(function (lb, i) {
        const x = pad.l + ((i + 0.5) * plotW) / n;
        body += '<text x="' + x + '" y="' + (h - 18) + '" fill="' + muted + '" font-size="14" text-anchor="middle">' + SC.escapeHtml(lb) + "</text>";
      });

      if (type === "line") {
        series.forEach(function (s, si) {
          const color = seriesColor(s, si, theme, element);
          const pts = (s.values || []).map(function (v, i) {
            const x = pad.l + ((i + 0.5) * plotW) / n;
            const y = pad.t + plotH - (Math.max(0, Number(v) || 0) / ymax) * plotH;
            return [x, y];
          });
          if (!pts.length) return;
          const d = pts.map(function (p, i) { return (i ? "L " : "M ") + p[0] + " " + p[1]; }).join(" ");
          const area =
            d +
            " L " + pts[pts.length - 1][0] + " " + (pad.t + plotH) +
            " L " + pts[0][0] + " " + (pad.t + plotH) + " Z";
          body += '<path d="' + area + '" fill="' + color + '" opacity="0.12"/>';
          body += '<path class="chart-line" d="' + d + '" fill="none" stroke="' + color + '" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"' +
            (animate ? ' pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"><animate attributeName="stroke-dashoffset" from="1" to="0" dur="0.9s" fill="freeze"/></path>' : "/>");
          pts.forEach(function (p) {
            body += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="5" fill="' + theme.bg + '" stroke="' + color + '" stroke-width="3"/>';
          });
        });
      } else {
        const group = series.length || 1;
        const gap = plotW / n;
        const barW = Math.max(8, (gap * 0.62) / group);
        labels.forEach(function (_, i) {
          series.forEach(function (s, si) {
            const v = Number((s.values || [])[i]) || 0;
            const bh = (Math.max(0, v) / ymax) * plotH;
            const x = pad.l + i * gap + (gap - barW * group) / 2 + si * barW;
            const y = pad.t + plotH - bh;
            const color = seriesColor(s, si, theme, element);
            body +=
              '<rect class="chart-bar" x="' + x + '" y="' + (animate ? pad.t + plotH : y) + '" width="' + (barW - 4) + '" height="' + (animate ? 0 : bh) +
              '" rx="3" fill="' + color + '">' +
              (animate
                ? '<animate attributeName="y" from="' + (pad.t + plotH) + '" to="' + y + '" dur="0.7s" fill="freeze"/>' +
                  '<animate attributeName="height" from="0" to="' + bh + '" dur="0.7s" fill="freeze"/>'
                : "") +
              "</rect>";
          });
        });
      }

      if (series.length > 1) {
        series.forEach(function (s, si) {
          const x = pad.l + si * 120;
          body += '<rect x="' + x + '" y="18" width="12" height="12" rx="2" fill="' + seriesColor(s, si, theme) + '"/>';
          body += '<text x="' + (x + 18) + '" y="29" fill="' + muted + '" font-size="13">' + SC.escapeHtml(s.name || "系列") + "</text>";
        });
      }
    }

    return (
      '<svg class="chart-svg" viewBox="0 0 ' + w + " " + h + '" width="100%" height="100%" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">' +
      '<text x="24" y="34" fill="' + ink + '" font-size="20" font-weight="700">' + SC.escapeHtml(title) + "</text>" +
      body +
      "</svg>"
    );
  };

  SC.chartTableModel = function (element) {
    const labels = element.labels || [];
    const series = element.series || [];
    return { labels: labels, series: series };
  };
})(window);
