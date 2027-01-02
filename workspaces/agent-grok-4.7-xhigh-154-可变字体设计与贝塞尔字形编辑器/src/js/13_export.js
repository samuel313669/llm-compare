"use strict";

function downloadText(filename, text, mime) {
  const blob = new Blob([text], { type: mime || "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
}

function buildSingleGlyphSVG(key, withMetrics) {
  const master = STATE.masters[key] || currentMaster();
  const glyph = interpolateGlyph(master, STATE.axes);
  const box = glyphBBox(glyph);
  const pad = 40;
  const minX = Math.min(0, box.minX) - pad;
  const maxX = Math.max(glyph.advance, box.maxX) + pad;
  const minY = METRICS.descender - pad;
  const maxY = METRICS.ascender + pad;
  const width = maxX - minX;
  const height = maxY - minY;
  const d = glyphToSvgPathD(glyph, maxY, 1, -minX);
  let metrics = "";
  if (withMetrics) {
    const y = (fy) => (maxY - fy).toFixed(2);
    const x = (fx) => (fx - minX).toFixed(2);
    metrics = `
  <g fill="none" stroke="#0d6e96" stroke-width="1">
    <line x1="0" y1="${y(METRICS.baseline)}" x2="${width}" y2="${y(METRICS.baseline)}" />
    <line x1="0" y1="${y(METRICS.xHeight)}" x2="${width}" y2="${y(METRICS.xHeight)}" />
    <line x1="0" y1="${y(METRICS.capHeight)}" x2="${width}" y2="${y(METRICS.capHeight)}" />
    <line x1="${x(0)}" y1="0" x2="${x(0)}" y2="${height}" />
    <line x1="${x(glyph.advance)}" y1="0" x2="${x(glyph.advance)}" y2="${height}" />
  </g>`;
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width.toFixed(2)} ${height.toFixed(2)}" width="${width.toFixed(2)}" height="${height.toFixed(2)}">
  <title>GlyphForge ${master.key}</title>
  ${metrics}
  <path d="${d}" fill="#1a1814" fill-rule="${STATE.fillRule}"/>
</svg>`;
}

function buildSpecimenSheetSVG() {
  const keys = STATE.glyphOrder.filter((k) => k !== " ");
  const cols = 8;
  const cell = 90;
  const rows = Math.ceil(keys.length / cols);
  const width = 80 + cols * cell;
  const height = 220 + rows * cell + 180;
  const parts = [];
  parts.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`);
  parts.push(`<rect width="100%" height="100%" fill="#f6f4ef"/>`);
  parts.push(`<text x="32" y="42" font-family="Georgia, serif" font-size="22" fill="#1a1814">GlyphForge Type Specimen</text>`);
  parts.push(`<text x="32" y="66" font-family="Consolas, monospace" font-size="12" fill="#534e45">Weight ${STATE.axes.weight} · Width ${STATE.axes.width} · Slant ${STATE.axes.slant}</text>`);
  keys.forEach((key, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = 40 + col * cell;
    const y = 100 + row * cell;
    const g = interpolateGlyph(STATE.masters[key], STATE.axes);
    const d = glyphToSvgPathD(g, y + 68, 0.08, x + 8);
    parts.push(`<rect x="${x}" y="${y}" width="${cell - 8}" height="${cell - 8}" fill="none" stroke="#d4cdbf"/>`);
    parts.push(`<path d="${d}" fill="#1a1814" fill-rule="${STATE.fillRule}"/>`);
  });
  let baseline = 120 + rows * cell;
  const sample = "RAGE TYPE gorge";
  for (const size of [56, 32, 18]) {
    const layout = layoutLine(sample, size);
    let x = 40;
    for (const item of layout.glyphs) {
      const d = glyphToSvgPathD(item.g, baseline, layout.scale, x + item.x);
      parts.push(`<path d="${d}" fill="#1a1814" fill-rule="${STATE.fillRule}"/>`);
    }
    baseline += size * 1.2;
  }
  parts.push(`</svg>`);
  return parts.join("\n");
}

function exportProjectPayload() {
  return JSON.stringify(
    {
      format: "GlyphForgeType",
      version: 1,
      axes: STATE.axes,
      fillRule: STATE.fillRule,
      glyphOrder: STATE.glyphOrder,
      glyphs: STATE.masters,
      kerning: STATE.kerning,
      sampleText: STATE.sampleText,
    },
    null,
    2
  );
}

function importProjectPayload(text) {
  const data = typeof text === "string" ? JSON.parse(text) : text;
  if (!data || !data.glyphs) throw new Error("invalid project");
  pushUndo();
  STATE.masters = data.glyphs;
  STATE.glyphOrder = data.glyphOrder || Object.keys(data.glyphs);
  STATE.kerning = data.kerning || {};
  if (data.axes) STATE.axes = { ...STATE.axes, ...data.axes };
  if (data.fillRule) STATE.fillRule = data.fillRule;
  if (data.sampleText) STATE.sampleText = data.sampleText;
  if (!STATE.masters[STATE.activeKey]) STATE.activeKey = STATE.glyphOrder.find((k) => k !== " ") || "R";
  updateAllViews();
  return true;
}

async function copyPathD() {
  const d = glyphToSvgPathD(currentDisplayGlyph());
  try {
    await navigator.clipboard.writeText(d);
    setStatus("已复制 path d");
  } catch (_) {
    const ta = document.createElement("textarea");
    ta.value = d;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    setStatus("已复制 path d");
  }
}
