// Built-in Vector Font Engine:
// 1. Loads native OpenType Bezier vector glyph packs:
//    - 'serif': 思源宋体 Bold (./assets/fonts/glyphs-serif.json, 424 native glyphs)
//    - 'sans':  思源黑体 Bold (./assets/fonts/glyphs-sans.json, 424 native glyphs)
// 2. For ANY character outside the built-in pack (arbitrary CJK/Unicode), falls back to
//    deterministic high-res offscreen Canvas2D + Marching Squares + Hole Topology + RDP simplification
//    so changing text to ANY Chinese/Latin character regenerates real outer+hole vector geometry!
// 3. Supports Chinese multiline layout, fontSize, lineHeight, alignment, tracking (letterSpacing),
//    and per-character/word/line Text Animator with range start/end/offset/softness around each glyph's own center.

import { clamp, lerp, smoothstep } from './math.js';

export const BUILTIN_FONTS = {
  serif: {
    id: 'serif',
    label: '思源宋体 Bold (内置矢量)',
    cssFamily: '"Noto Serif CJK SC", "Songti SC", "SimSun", serif',
    url: './assets/fonts/glyphs-serif.json',
    data: null,
  },
  sans: {
    id: 'sans',
    label: '思源黑体 Bold (内置矢量)',
    cssFamily: '"Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif',
    url: './assets/fonts/glyphs-sans.json',
    data: null,
  },
};

const dynamicGlyphCache = new Map();
let fontsReadyPromise = null;

export function loadBuiltinFonts() {
  if (fontsReadyPromise) return fontsReadyPromise;
  fontsReadyPromise = Promise.all(
    Object.values(BUILTIN_FONTS).map(async (f) => {
      try {
        const res = await fetch(f.url);
        if (res.ok) {
          f.data = await res.json();
        }
      } catch (err) {
        console.warn('Font load fallback for', f.id, err);
      }
    })
  );
  return fontsReadyPromise;
}

export function getBuiltinCharInfo(fontId = 'serif') {
  const f = BUILTIN_FONTS[fontId] || BUILTIN_FONTS.serif;
  if (!f.data) return { count: 0, sample: '' };
  const keys = Object.keys(f.data.glyphs);
  const cjk = keys.filter(ch => ch.charCodeAt(0) > 127 && !'，。、！？：；“”‘’（）《》【】—…·'.includes(ch));
  return {
    count: keys.length,
    cjkCount: cjk.length,
    sample: cjk.slice(0, 36).join(''),
  };
}

// Convert compact FreeType command array ['M',x,y,'C',...] into normalized contour point arrays
// In font units (upem=1000, Y-up) -> converted to Y-down local coords scaled by fontSize / upem
function flattenFontCommandList(cmdList, scale, offsetX, offsetY, curveSteps = 6) {
  const pts = [];
  let i = 0;
  let cx = 0, cy = 0;
  while (i < cmdList.length) {
    const op = cmdList[i++];
    if (op === 'M') {
      cx = cmdList[i++]; cy = cmdList[i++];
      pts.push([offsetX + cx * scale, offsetY - cy * scale]);
    } else if (op === 'L') {
      cx = cmdList[i++]; cy = cmdList[i++];
      pts.push([offsetX + cx * scale, offsetY - cy * scale]);
    } else if (op === 'Q') {
      const qx = cmdList[i++], qy = cmdList[i++];
      const x1 = cmdList[i++], y1 = cmdList[i++];
      const x0 = cx, y0 = cy;
      for (let s = 1; s <= curveSteps; s++) {
        const t = s / curveSteps, mt = 1 - t;
        const px = mt * mt * x0 + 2 * mt * t * qx + t * t * x1;
        const py = mt * mt * y0 + 2 * mt * t * qy + t * t * y1;
        pts.push([offsetX + px * scale, offsetY - py * scale]);
      }
      cx = x1; cy = y1;
    } else if (op === 'C') {
      const c1x = cmdList[i++], c1y = cmdList[i++];
      const c2x = cmdList[i++], c2y = cmdList[i++];
      const x1 = cmdList[i++], y1 = cmdList[i++];
      const x0 = cx, y0 = cy;
      for (let s = 1; s <= curveSteps; s++) {
        const t = s / curveSteps, mt = 1 - t;
        const px = mt * mt * mt * x0 + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * x1;
        const py = mt * mt * mt * y0 + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * y1;
        pts.push([offsetX + px * scale, offsetY - py * scale]);
      }
      cx = x1; cy = y1;
    }
  }
  // Remove duplicate closing point or tiny collinear steps
  if (pts.length > 2) {
    const first = pts[0], last = pts[pts.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-4) pts.pop();
  }
  return pts;
}

// --- Real-time Marching Squares vectorizer fallback for ANY Unicode char not in bundled JSON ---
let _vecCanvas = null;
function vectorizeCharViaCanvas(ch, fontId = 'serif') {
  const key = `${fontId}:${ch}`;
  if (dynamicGlyphCache.has(key)) return dynamicGlyphCache.get(key);

  const f = BUILTIN_FONTS[fontId] || BUILTIN_FONTS.serif;
  const W = 128, H = 128;
  if (!_vecCanvas) {
    _vecCanvas = document.createElement('canvas');
    _vecCanvas.width = W;
    _vecCanvas.height = H;
  }
  const ctx = _vecCanvas.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 96px ${f.cssFamily}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const metrics = ctx.measureText(ch);
  const advPx = metrics.width || 96;
  const drawX = Math.max(8, (W - advPx) * 0.5);
  const baseY = 98;
  ctx.fillText(ch, drawX, baseY);

  const img = ctx.getImageData(0, 0, W, H).data;
  const alphaAt = (x, y) => (x >= 0 && y >= 0 && x < W && y < H) ? img[(y * W + x) * 4 + 3] / 255 : 0;

  // Extract iso-contour segments at alpha = 0.5 using Marching Squares
  const segs = [];
  const iso = 0.5;
  const interp = (a, b) => clamp((iso - a) / ((b - a) || 1e-6), 0, 1);

  for (let y = 0; y < H - 1; y++) {
    for (let x = 0; x < W - 1; x++) {
      const tl = alphaAt(x, y);
      const tr = alphaAt(x + 1, y);
      const br = alphaAt(x + 1, y + 1);
      const bl = alphaAt(x, y + 1);
      const idx = (tl >= iso ? 8 : 0) | (tr >= iso ? 4 : 0) | (br >= iso ? 2 : 0) | (bl >= iso ? 1 : 0);
      if (idx === 0 || idx === 15) continue;

      const top = [x + interp(tl, tr), y];
      const right = [x + 1, y + interp(tr, br)];
      const bottom = [x + interp(bl, br), y + 1];
      const left = [x, y + interp(tl, bl)];

      switch (idx) {
        case 1: segs.push([left, bottom]); break;
        case 2: segs.push([bottom, right]); break;
        case 3: segs.push([left, right]); break;
        case 4: segs.push([top, right]); break;
        case 5: segs.push([left, top], [bottom, right]); break;
        case 6: segs.push([top, bottom]); break;
        case 7: segs.push([left, top]); break;
        case 8: segs.push([top, left]); break;
        case 9: segs.push([top, bottom]); break;
        case 10: segs.push([top, right], [left, bottom]); break;
        case 11: segs.push([top, right]); break;
        case 12: segs.push([right, left]); break;
        case 13: segs.push([right, bottom]); break;
        case 14: segs.push([bottom, left]); break;
      }
    }
  }

  // Stitch segments into closed loops via spatial hash
  const keyPt = (p) => `${Math.round(p[0] * 16)},${Math.round(p[1] * 16)}`;
  const adj = new Map();
  for (let i = 0; i < segs.length; i++) {
    const k0 = keyPt(segs[i][0]), k1 = keyPt(segs[i][1]);
    if (!adj.has(k0)) adj.set(k0, []);
    if (!adj.has(k1)) adj.set(k1, []);
    adj.get(k0).push({ idx: i, to: segs[i][1], from: segs[i][0] });
    adj.get(k1).push({ idx: i, to: segs[i][0], from: segs[i][1] });
  }
  const used = new Uint8Array(segs.length);
  const loops = [];
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const loop = [segs[i][0], segs[i][1]];
    let cur = segs[i][1];
    for (let guard = 0; guard < 2000; guard++) {
      const edges = adj.get(keyPt(cur));
      let next = null;
      if (edges) {
        for (const e of edges) {
          if (!used[e.idx]) { used[e.idx] = 1; next = e.to; break; }
        }
      }
      if (!next) break;
      if (Math.hypot(next[0] - loop[0][0], next[1] - loop[0][1]) < 0.2) break;
      loop.push(next);
      cur = next;
    }
    if (loop.length >= 6) loops.push(loop);
  }

  // Simplify with Ramer-Douglas-Peucker and convert to font-unit commands (upem=1000, Y-up)
  const rdp = (pts, eps) => {
    if (pts.length <= 3) return pts;
    let maxD = 0, idx = 0;
    const a = pts[0], b = pts[pts.length - 1];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const lenSq = dx * dx + dy * dy || 1e-6;
    for (let i = 1; i < pts.length - 1; i++) {
      const t = clamp(((pts[i][0] - a[0]) * dx + (pts[i][1] - a[1]) * dy) / lenSq, 0, 1);
      const d = Math.hypot(pts[i][0] - (a[0] + t * dx), pts[i][1] - (a[1] + t * dy));
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > eps) {
      return [...rdp(pts.slice(0, idx + 1), eps).slice(0, -1), ...rdp(pts.slice(idx), eps)];
    }
    return [a, b];
  };

  const toFontScale = 1000 / 96;
  const contours = [];
  for (const loop of loops) {
    const simp = rdp([...loop, loop[0]], 0.65);
    simp.pop();
    if (simp.length < 3) continue;
    const cmd = [];
    for (let i = 0; i < simp.length; i++) {
      const fx = Math.round((simp[i][0] - drawX) * toFontScale);
      const fy = Math.round((baseY - simp[i][1]) * toFontScale);
      cmd.push(i === 0 ? 'M' : 'L', fx, fy);
    }
    contours.push(cmd);
  }

  const glyph = { a: Math.round(advPx * toFontScale), c: contours };
  dynamicGlyphCache.set(key, glyph);
  return glyph;
}

export function getGlyph(ch, fontId = 'serif') {
  const f = BUILTIN_FONTS[fontId] || BUILTIN_FONTS.serif;
  if (f.data && f.data.glyphs[ch]) {
    return { glyph: f.data.glyphs[ch], upem: f.data.upem || 1000, asc: f.data.asc || 880, desc: f.data.desc || -120 };
  }
  return { glyph: vectorizeCharViaCanvas(ch, fontId), upem: 1000, asc: 880, desc: -120 };
}

// Evaluate Text Animator weight in [0, 1] for unit index i out of total count N
function evalAnimatorWeight(index, count, startPct, endPct, offsetPct, softnessPct) {
  if (count <= 0) return 0;
  const u = (index + 0.5) / count; // [0,1] center of unit
  const s = (startPct + offsetPct) / 100;
  const e = (endPct + offsetPct) / 100;
  const lo = Math.min(s, e);
  const hi = Math.max(s, e);
  const soft = Math.max(0.001, softnessPct / 100);
  if (u < lo - soft || u > hi + soft) return 0;
  const wIn = smoothstep(lo - soft, lo + soft * 0.5, u);
  const wOut = 1 - smoothstep(hi - soft * 0.5, hi + soft, u);
  return clamp(wIn * wOut, 0, 1);
}

// Lay out multiline text into positioned vector character polygons with Text Animator transforms applied!
// Returns { polygons: [{ points: [[x,y],...], closed: true, charIndex, opacity }], bounds, charEntries }
export function layoutTextGeometry(textCfg, animState = null) {
  const content = String(textCfg.content ?? '锻');
  const fontId = textCfg.font || 'serif';
  const fontSize = Math.max(12, Number(textCfg.fontSize) || 260);
  const lineHeight = Number(textCfg.lineHeight) || 1.2;
  const letterSpacing = Number(textCfg.letterSpacing) || 0;
  const align = textCfg.align || 'center';
  const curveSteps = textCfg.curveSteps || 6;

  const lines = content.split(/\r?\n/);
  const upem = BUILTIN_FONTS[fontId]?.data?.upem || 1000;
  const scale = fontSize / upem;

  // Measure line widths
  const lineData = lines.map((lineText) => {
    const chars = Array.from(lineText);
    let width = 0;
    const glyphs = chars.map((ch, idx) => {
      const { glyph } = getGlyph(ch, fontId);
      const adv = (glyph.a || upem) * scale;
      const x = width;
      width += adv + (idx < chars.length - 1 ? letterSpacing : 0);
      return { ch, glyph, x, adv };
    });
    return { text: lineText, glyphs, width };
  });

  const totalHeight = lines.length * fontSize * lineHeight;
  // Center the text block around (0, 0) vertically & according to align horizontally
  const startY = -totalHeight * 0.5 + fontSize * 0.82;

  // Build unit list for Text Animator (character / word / line)
  const anim = animState && animState.enabled ? animState : null;
  const unitMode = anim?.basedOn || 'character';

  const charEntries = [];
  let charCounter = 0;
  let wordCounter = 0;

  for (let li = 0; li < lineData.length; li++) {
    const ld = lineData[li];
    const lineY = startY + li * fontSize * lineHeight;
    let lineStartX = 0;
    if (align === 'center') lineStartX = -ld.width * 0.5;
    else if (align === 'right') lineStartX = -ld.width;

    let inWord = false;
    for (let ci = 0; ci < ld.glyphs.length; ci++) {
      const g = ld.glyphs[ci];
      const isSpace = /\s/.test(g.ch);
      if (!isSpace && !inWord) { inWord = true; wordCounter++; }
      else if (isSpace) { inWord = false; }

      if (!isSpace && g.glyph.c && g.glyph.c.length > 0) {
        charEntries.push({
          ch: g.ch,
          glyph: g.glyph,
          baseX: lineStartX + g.x,
          baseY: lineY,
          adv: g.adv,
          charIdx: charCounter++,
          wordIdx: Math.max(0, wordCounter - 1),
          lineIdx: li,
        });
      }
    }
  }

  const totalUnits = unitMode === 'line' ? lines.length
    : unitMode === 'word' ? Math.max(1, wordCounter)
    : Math.max(1, charEntries.length);

  const contoursOut = [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

  for (const ce of charEntries) {
    const rawContours = [];
    let cMinX = Infinity, cMinY = Infinity, cMaxX = -Infinity, cMaxY = -Infinity;
    for (const cmdList of ce.glyph.c) {
      const pts = flattenFontCommandList(cmdList, scale, ce.baseX, ce.baseY, curveSteps);
      if (pts.length < 3) continue;
      for (const p of pts) {
        if (p[0] < cMinX) cMinX = p[0];
        if (p[1] < cMinY) cMinY = p[1];
        if (p[0] > cMaxX) cMaxX = p[0];
        if (p[1] > cMaxY) cMaxY = p[1];
      }
      rawContours.push(pts);
    }
    if (rawContours.length === 0) continue;

    // Character own center for Text Animator transform!
    const cx = (cMinX + cMaxX) * 0.5;
    const cy = (cMinY + cMaxY) * 0.5;

    let dx = 0, dy = 0, rot = 0, sc = 1, op = 1;
    if (anim) {
      const uIdx = unitMode === 'line' ? ce.lineIdx : unitMode === 'word' ? ce.wordIdx : ce.charIdx;
      const w = evalAnimatorWeight(uIdx, totalUnits, anim.start, anim.end, anim.offset, anim.softness);
      dx = (anim.position?.[0] || 0) * w;
      dy = (anim.position?.[1] || 0) * w;
      rot = ((anim.rotation || 0) * Math.PI / 180) * w;
      sc = lerp(1, (anim.scale ?? 100) / 100, w);
      op = lerp(1, clamp((anim.opacity ?? 100) / 100, 0, 1), w);
    }

    const cosR = Math.cos(rot), sinR = Math.sin(rot);
    for (const pts of rawContours) {
      const transformed = pts.map(([px, py]) => {
        const rx = (px - cx) * sc;
        const ry = (py - cy) * sc;
        const nx = cx + rx * cosR - ry * sinR + dx;
        const ny = cy + rx * sinR + ry * cosR + dy;
        if (nx < minX) minX = nx;
        if (ny < minY) minY = ny;
        if (nx > maxX) maxX = nx;
        if (ny > maxY) maxY = ny;
        return [nx, ny];
      });
      contoursOut.push({
        points: transformed,
        closed: true,
        opacity: op,
        charIndex: ce.charIdx,
      });
    }
  }

  if (!Number.isFinite(minX)) { minX = -50; minY = -50; maxX = 50; maxY = 50; }
  return {
    contours: contoursOut,
    bounds: { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY },
    charCount: charEntries.length,
  };
}
