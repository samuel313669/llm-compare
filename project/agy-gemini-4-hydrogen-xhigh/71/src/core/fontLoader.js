/**
 * Bundled vector font outline loader & multi-line text layout engine.
 * Loads compressed binary AEF1 font packs from ./assets/fonts/ using relative paths.
 */

export const FONT_CATALOG = [
  {
    id: 'serif-cjk',
    name: '思源宋体 Bold',
    path: './assets/fonts/serif-cjk.bin.z',
    coverage: 'GB2312 全量 6,763 汉字 + 扩充字 + ASCII/标点',
  },
  {
    id: 'sans-cjk',
    name: '文泉驿正黑',
    path: './assets/fonts/sans-cjk.bin.z',
    coverage: 'GB2312 全量 6,763 汉字 + 扩充字 + ASCII/标点',
  },
  {
    id: 'mono-latin',
    name: 'Liberation 等宽粗体',
    path: './assets/fonts/mono-latin.bin.z',
    coverage: 'ASCII 字母、数字与常用符号（中文自动回退正黑）',
  },
];

const loadedFonts = new Map();
let preloadPromise = null;

async function decompressDeflateRaw(arrayBuffer) {
  const ds = new DecompressionStream('deflate-raw');
  const stream = new Blob([arrayBuffer]).stream().pipeThrough(ds);
  const resp = new Response(stream);
  return await resp.arrayBuffer();
}

function parseAEF1(buffer) {
  const dv = new DataView(buffer);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'AEF1') {
    throw new Error(`Invalid font magic: ${magic}`);
  }
  const unitsPerEm = dv.getUint16(4, true);
  const ascender = dv.getInt16(6, true);
  const descender = dv.getInt16(8, true);
  const glyphCount = dv.getUint32(10, true);

  let off = 14;
  const glyphs = new Map();
  for (let i = 0; i < glyphCount; i++) {
    const cp = dv.getUint32(off, true); off += 4;
    const advanceWidth = dv.getUint16(off, true); off += 2;
    const xMin = dv.getInt16(off, true); off += 2;
    const yMin = dv.getInt16(off, true); off += 2;
    const xMax = dv.getInt16(off, true); off += 2;
    const yMax = dv.getInt16(off, true); off += 2;
    const numContours = dv.getUint16(off, true); off += 2;

    const contours = [];
    for (let c = 0; c < numContours; c++) {
      const numCmds = dv.getUint16(off, true); off += 2;
      const cmds = [];
      for (let k = 0; k < numCmds; k++) {
        const op = dv.getUint8(off++);
        if (op === 0) {
          const x = dv.getInt16(off, true); off += 2;
          const y = dv.getInt16(off, true); off += 2;
          cmds.push({ op: 'M', x, y });
        } else if (op === 1) {
          const x = dv.getInt16(off, true); off += 2;
          const y = dv.getInt16(off, true); off += 2;
          cmds.push({ op: 'L', x, y });
        } else if (op === 2) {
          const cx = dv.getInt16(off, true); off += 2;
          const cy = dv.getInt16(off, true); off += 2;
          const x = dv.getInt16(off, true); off += 2;
          const y = dv.getInt16(off, true); off += 2;
          cmds.push({ op: 'Q', cx, cy, x, y });
        } else if (op === 3) {
          const c1x = dv.getInt16(off, true); off += 2;
          const c1y = dv.getInt16(off, true); off += 2;
          const c2x = dv.getInt16(off, true); off += 2;
          const c2y = dv.getInt16(off, true); off += 2;
          const x = dv.getInt16(off, true); off += 2;
          const y = dv.getInt16(off, true); off += 2;
          cmds.push({ op: 'C', c1x, c1y, c2x, c2y, x, y });
        }
      }
      contours.push(cmds);
    }
    glyphs.set(cp, {
      cp,
      advanceWidth,
      bbox: [xMin, yMin, xMax, yMax],
      contours,
    });
  }
  return { unitsPerEm, ascender, descender, glyphs };
}

export async function loadAllFonts() {
  if (preloadPromise) return preloadPromise;
  preloadPromise = (async () => {
    await Promise.all(
      FONT_CATALOG.map(async (meta) => {
        const res = await fetch(meta.path);
        if (!res.ok) throw new Error(`Failed to fetch font ${meta.path}: ${res.status}`);
        const compressed = await res.arrayBuffer();
        const raw = await decompressDeflateRaw(compressed);
        const fontData = parseAEF1(raw);
        loadedFonts.set(meta.id, { ...meta, ...fontData });
      })
    );
    return loadedFonts;
  })();
  return preloadPromise;
}

export function getFont(fontId) {
  return loadedFonts.get(fontId) || loadedFonts.get('serif-cjk') || null;
}

export function isCharSupported(fontId, ch) {
  const f = getFont(fontId);
  if (!f) return false;
  const cp = ch.codePointAt(0);
  if (f.glyphs.has(cp)) return true;
  if (fontId === 'mono-latin') {
    const fb = loadedFonts.get('sans-cjk');
    return fb ? fb.glyphs.has(cp) : false;
  }
  return false;
}

/**
 * Resolves glyph data for a single character, with graceful fallback.
 */
export function resolveGlyph(fontId, ch) {
  const primary = getFont(fontId);
  if (!primary) return null;
  const cp = ch.codePointAt(0);
  let g = primary.glyphs.get(cp);
  let sourceFont = primary;
  if (!g && fontId === 'mono-latin') {
    const fb = loadedFonts.get('sans-cjk');
    if (fb && fb.glyphs.has(cp)) {
      g = fb.glyphs.get(cp);
      sourceFont = fb;
    }
  }
  if (!g) {
    // Fallback tofu box scaled to unitsPerEm
    const u = primary.unitsPerEm;
    const m = Math.round(u * 0.12);
    const w = Math.round(u * 0.85);
    const h = Math.round(u * 0.78);
    const t = Math.round(u * 0.08);
    g = {
      cp,
      advanceWidth: u,
      bbox: [m, 0, w, h],
      isFallback: true,
      contours: [
        [
          { op: 'M', x: m, y: 0 },
          { op: 'L', x: w, y: 0 },
          { op: 'L', x: w, y: h },
          { op: 'L', x: m, y: h },
        ],
        [
          { op: 'M', x: m + t, y: t },
          { op: 'L', x: m + t, y: h - t },
          { op: 'L', x: w - t, y: h - t },
          { op: 'L', x: w - t, y: t },
        ],
      ],
    };
  }
  return { glyph: g, unitsPerEm: sourceFont.unitsPerEm, ascender: sourceFont.ascender, descender: sourceFont.descender };
}

/**
 * Computes flattened 2D contours in local comp-pixel space (Y-down or Y-up specified)
 * for multi-line text, supporting tracking, lineHeight, alignment, and Text Animator transforms!
 */
export function buildTextGlyphUnits(textParams, animatorEval = null) {
  const {
    text = '锻',
    fontId = 'serif-cjk',
    fontSize = 360,
    lineHeight = 1.25,
    tracking = 0,
    align = 'center',
  } = textParams || {};

  const primary = getFont(fontId);
  if (!primary) return { units: [], bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0 }, unsupported: [] };

  const lines = String(text).split('\n');
  const lineAdvancePx = fontSize * lineHeight;
  const unsupported = [];

  // Layout pass: compute line widths and individual glyph boxes in Y-up font coords first, then convert to comp Y-down
  const laidOutLines = [];
  let wordCounter = 0;

  for (let li = 0; li < lines.length; li++) {
    const lineStr = lines[li];
    const chars = Array.from(lineStr);
    const items = [];
    let cursorX = 0;
    let inLatinWord = false;
    let currentWordIdx = wordCounter;

    for (let ci = 0; ci < chars.length; ci++) {
      const ch = chars[ci];
      const isSpace = /\s/.test(ch);
      const isAsciiWord = /[A-Za-z0-9_]/.test(ch);
      if (isSpace) {
        inLatinWord = false;
      } else if (isAsciiWord) {
        if (!inLatinWord) {
          currentWordIdx = wordCounter++;
          inLatinWord = true;
        }
      } else {
        inLatinWord = false;
        currentWordIdx = wordCounter++;
      }

      const resolved = resolveGlyph(fontId, ch);
      if (resolved.glyph.isFallback && !isSpace) {
        unsupported.push(ch);
      }
      const scale = fontSize / resolved.unitsPerEm;
      const advPx = resolved.glyph.advanceWidth * scale;

      items.push({
        ch,
        lineIndex: li,
        wordIndex: isSpace ? -1 : currentWordIdx,
        xOffset: cursorX,
        advPx,
        scale,
        glyph: resolved.glyph,
      });

      cursorX += advPx + (ci < chars.length - 1 ? tracking : 0);
    }

    laidOutLines.push({ items, width: cursorX });
    if (inLatinWord) wordCounter++;
  }

  const totalHeight = Math.max(1, lines.length) * lineAdvancePx;
  const baselineStartY = -((lines.length - 1) * lineAdvancePx) * 0.5 + fontSize * 0.34;

  // Flatten all non-space glyph units with sequential index
  const units = [];
  let charIndex = 0;
  let totalMinX = Infinity, totalMinY = Infinity, totalMaxX = -Infinity, totalMaxY = -Infinity;

  for (let li = 0; li < laidOutLines.length; li++) {
    const line = laidOutLines[li];
    let alignShiftX = 0;
    if (align === 'center') alignShiftX = -line.width * 0.5;
    else if (align === 'right') alignShiftX = -line.width;

    const lineY = baselineStartY + li * lineAdvancePx;

    for (const item of line.items) {
      if (item.glyph.contours.length === 0) continue;
      const baseX = alignShiftX + item.xOffset;
      const s = item.scale;
      const [gx0, gy0, gx1, gy1] = item.glyph.bbox;
      // Convert glyph font coords (Y-up) -> comp local coords (Y-down): y_comp = lineY - y_font * s
      const minX = baseX + gx0 * s;
      const maxX = baseX + gx1 * s;
      const minY = lineY - gy1 * s;
      const maxY = lineY - gy0 * s;
      const cx = (minX + maxX) * 0.5;
      const cy = (minY + maxY) * 0.5;

      totalMinX = Math.min(totalMinX, minX);
      totalMinY = Math.min(totalMinY, minY);
      totalMaxX = Math.max(totalMaxX, maxX);
      totalMaxY = Math.max(totalMaxY, maxY);

      units.push({
        charIndex,
        wordIndex: item.wordIndex,
        lineIndex: li,
        ch: item.ch,
        baseX,
        lineY,
        scale: s,
        center: [cx, cy],
        bbox: { minX, minY, maxX, maxY },
        rawContours: item.glyph.contours,
      });
      charIndex++;
    }
  }

  // Normalize indices for Text Animator range evaluation
  const totalChars = units.length;
  const totalWords = Math.max(1, wordCounter);
  const totalLines = Math.max(1, lines.length);

  for (const u of units) {
    let anim = { pos: [0, 0], rotDeg: 0, scale: [1, 1], opacity: 1, weight: 0 };
    if (animatorEval) {
      anim = animatorEval(u, { totalChars, totalWords, totalLines });
    }
    u.anim = anim;
  }

  if (totalMinX === Infinity) {
    totalMinX = totalMinY = totalMaxX = totalMaxY = 0;
  }

  return {
    units,
    bbox: { minX: totalMinX, minY: totalMinY, maxX: totalMaxX, maxY: totalMaxY },
    unsupported: [...new Set(unsupported)],
  };
}
