// 文字：内置字体解析、字形轮廓转几何、多行排版、文字动画器

import { parse as parseFont } from '../../vendor/opentype.mjs';
import { flattenContour, contourBounds } from './bezier.js';
import { clamp, smoothstep } from './util.js';

const fontRegistry = new Map();

export function registerFont(name, font) { fontRegistry.set(name, font); }
export function getFont(name) { return fontRegistry.get(name) || null; }
export function hasFont(name) { return fontRegistry.has(name); }
export function parseFontBuffer(buffer) { return parseFont(buffer); }

export async function loadFontFromUrl(name, url) {
  if (fontRegistry.has(name)) return fontRegistry.get(name);
  const res = await fetch(url);
  if (!res.ok) throw new Error('字体加载失败: ' + url);
  const buf = await res.arrayBuffer();
  const font = parseFont(buf);
  fontRegistry.set(name, font);
  return font;
}

export const FONT_INFO = {
  name: 'ForgeSerif',
  label: '锻宋 · 思源宋体子集 (Bold)',
  file: './assets/fonts/ForgeSerif-Bold.ttf',
  charsetFile: './assets/fonts/charset.txt',
  coverage: 'GB2312 全部 6763 个汉字 + ASCII + 常用中文标点符号（共 7545 个字符）'
};

// 字形轮廓（opentype 路径命令 -> 贝塞尔轮廓列表，坐标：x 向右、y 向下，基线 y=0）
const _glyphContourCache = new WeakMap();
export function glyphContours(font, ch, fontSize) {
  if (!font) return [];
  let cache = _glyphContourCache.get(font);
  if (!cache) { cache = new Map(); _glyphContourCache.set(font, cache); }
  const key = ch + '|' + fontSize;
  if (cache.has(key)) return cache.get(key);
  let glyph;
  try { glyph = font.charToGlyph(ch); } catch (e) { return []; }
  if (!glyph || glyph.index === 0 && ch !== ' ' && ch !== '\u3000') return [];
  let path;
  try { path = glyph.getPath(0, 0, fontSize); } catch (e) { return []; }
  const out = pathToContours(path);
  if (cache.size > 600) cache.clear();
  cache.set(key, out);
  return out;
}

export function pathToContours(path) {
  const contours = [];
  let cur = null;
  let last = null;
  const startNew = (x, y) => {
    cur = { closed: false, vertices: [{ v: [x, y], in: [0, 0], out: [0, 0] }] };
    contours.push(cur);
    last = cur.vertices[0];
  };
  const cmds = path.commands || [];
  for (const c of cmds) {
    if (c.type === 'M') {
      if (cur && cur.vertices.length > 1) cur.closed = true;
      startNew(c.x, c.y);
    } else if (c.type === 'L') {
      if (!cur) startNew(c.x, c.y);
      else {
        const nv = { v: [c.x, c.y], in: [0, 0], out: [0, 0] };
        cur.vertices.push(nv); last = nv;
      }
    } else if (c.type === 'C') {
      if (!cur) startNew(c.x, c.y);
      else {
        last.out = [c.x1 - last.v[0], c.y1 - last.v[1]];
        const nv = { v: [c.x, c.y], in: [c.x2 - c.x, c.y2 - c.y], out: [0, 0] };
        cur.vertices.push(nv); last = nv;
      }
    } else if (c.type === 'Q') {
      if (!cur) startNew(c.x, c.y);
      else {
        // 二次转三次
        const p0 = last.v;
        const c1 = [p0[0] + (2 / 3) * (c.x1 - p0[0]), p0[1] + (2 / 3) * (c.y1 - p0[1])];
        const c2 = [c.x + (2 / 3) * (c.x1 - c.x), c.y + (2 / 3) * (c.y1 - c.y)];
        last.out = [c1[0] - p0[0], c1[1] - p0[1]];
        const nv = { v: [c.x, c.y], in: [c2[0] - c.x, c2[1] - c.y], out: [0, 0] };
        cur.vertices.push(nv); last = nv;
      }
    } else if (c.type === 'Z') {
      if (cur && cur.vertices.length > 1) {
        cur.closed = true;
        // 若最后一个点与起点重合，合并
        const first = cur.vertices[0], lastV = cur.vertices[cur.vertices.length - 1];
        if (Math.hypot(first.v[0] - lastV.v[0], first.v[1] - lastV.v[1]) < 1e-6) {
          first.in = [lastV.in[0], lastV.in[1]];
          cur.vertices.pop();
        }
      }
      cur = null; last = null;
    }
  }
  if (cur && cur.vertices.length > 2) cur.closed = true;
  return contours.filter(c => c.vertices.length >= 2);
}

// 分词：连续 ASCII 字母数字为一个词；CJK 每字一词；空白分隔
function isAsciiWordChar(ch) { return /[A-Za-z0-9_']/.test(ch); }

export function layoutText(font, text, opts = {}) {
  text = String(text ?? '');
  if (!font) return { glyphs: [], lines: [], width: 0, height: 0, bounds: { x: 0, y: 0, w: 0, h: 0 } };
  const fontSize = Number(opts.fontSize) || 100;
  const lineHeightMul = Number(opts.lineHeight) || 1.15;
  const tracking = (Number(opts.tracking) || 0) / 1000 * fontSize;
  const align = opts.align || 'center';
  const upm = font.unitsPerEm || 1000;
  const asc = (font.ascender / upm) * fontSize;
  const desc = (font.descender / upm) * fontSize;
  const lineStep = fontSize * lineHeightMul;
  const rawLines = text.split('\n');
  const lineLayouts = [];
  let gi = 0, wordCounter = 0, prevWasWordChar = false;
  for (let li = 0; li < rawLines.length; li++) {
    const line = rawLines[li];
    const chars = Array.from(line);
    let penX = 0;
    const items = [];
    let prevAscii = false;
    for (const ch of chars) {
      const glyph = font.charToGlyph(ch);
      const adv = (glyph && glyph.advanceWidth ? glyph.advanceWidth : upm * 0.5) / upm * fontSize;
      let wordIndex;
      if (/\s/.test(ch)) { wordIndex = -1; prevAscii = false; }
      else if (isAsciiWordChar(ch)) {
        if (!prevAscii) { wordIndex = wordCounter++; }
        else wordIndex = wordCounter - 1;
        prevAscii = true;
      } else { wordIndex = wordCounter++; prevAscii = false; }
      items.push({ ch, adv, x: penX, wordIndex, glyph });
      penX += adv + tracking;
    }
    const width = Math.max(0, penX - tracking);
    lineLayouts.push({ items, width, lineIndex: li });
    void prevWasWordChar;
  }
  const numLines = lineLayouts.length;
  const totalH = (numLines - 1) * lineStep + (asc - desc);
  const top = -totalH / 2;
  const glyphs = [];
  let maxWidth = 0;
  for (let li = 0; li < lineLayouts.length; li++) {
    const L = lineLayouts[li];
    maxWidth = Math.max(maxWidth, L.width);
    let x0 = 0;
    if (align === 'center') x0 = -L.width / 2;
    else if (align === 'right') x0 = -L.width;
    const baseline = top + asc + li * lineStep;
    for (const it of L.items) {
      if (/\s/.test(it.ch)) { gi++; continue; }
      const contours = glyphContours(font, it.ch, fontSize).map(c => ({
        closed: c.closed !== false,
        vertices: c.vertices.map(v => ({ v: [v.v[0] + x0 + it.x, v.v[1] + baseline], in: [v.in[0], v.in[1]], out: [v.out[0], v.out[1]] }))
      }));
      glyphs.push({
        char: it.ch, index: gi, line: li, word: it.wordIndex, x: x0 + it.x, y: baseline, advance: it.adv,
        contours
      });
      gi++;
    }
  }
  const allContours = glyphs.flatMap(g => g.contours);
  const bounds = allContours.length ? boundsOfContours(allContours) : { x: -maxWidth / 2, y: -totalH / 2, w: maxWidth, h: totalH };
  const wordCount = wordCounter;
  return { glyphs, width: maxWidth, height: totalH, bounds, numLines, wordCount, fontSize, asc, desc, baselineTop: top };
}

function boundsOfContours(contours) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of contours) {
    for (const p of flattenContour(c, 1)) {
      if (p[0] < x0) x0 = p[0]; if (p[1] < y0) y0 = p[1];
      if (p[0] > x1) x1 = p[0]; if (p[1] > y1) y1 = p[1];
    }
  }
  if (!isFinite(x0)) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

// 范围选择器权重
export function rangeWeight(unitIndex, unitCount, sel) {
  if (unitCount <= 0) return 0;
  const start = Number(sel.start) || 0, end = Number(sel.end) || 0, offset = Number(sel.offset) || 0;
  const softness = Math.max(0, Number(sel.softness) || 0);
  const rawLen = end - start;
  if (rawLen >= 100 - 1e-6) {
    // 整个范围
    return 1;
  }
  let len = ((rawLen % 100) + 100) % 100;
  if (len < 1e-6) return 0;
  const s = ((start + offset) % 100 + 100) % 100;
  const pos = ((unitIndex + 0.5) / unitCount) * 100;
  const d = ((pos - s) % 100 + 100) % 100; // 距离范围起点的顺时针距离
  if (softness <= 1e-6) return d <= len ? 1 : 0;
  const soft = Math.min(softness, len * 0.5);
  if (d <= len) {
    const edge = Math.min(d, len - d);
    return smoothstep(0, soft, edge + soft * 0.0001);
  }
  // 范围外软边
  const outside = d - len;
  if (outside < soft) return 1 - smoothstep(0, soft, outside);
  return 0;
}

function transformContoursAround(contours, cx, cy, scale, rotDeg, tx, ty) {
  const a = rotDeg * Math.PI / 180, co = Math.cos(a) * scale, si = Math.sin(a) * scale;
  const tf = (p) => [cx + (p[0] - cx) * co - (p[1] - cy) * si + tx, cy + (p[0] - cx) * si + (p[1] - cy) * co + ty];
  return contours.map(c => ({
    closed: c.closed !== false,
    vertices: c.vertices.map(v => {
      const nv = tf(v.v);
      const pin = tf([v.v[0] + v.in[0], v.v[1] + v.in[1]]);
      const pout = tf([v.v[0] + v.out[0], v.v[1] + v.out[1]]);
      return { v: nv, in: [pin[0] - nv[0], pin[1] - nv[1]], out: [pout[0] - nv[0], pout[1] - nv[1]] };
    })
  }));
}

// evaluatedAnimators: [{range, start, end, offset, softness, position:[x,y], rotation, scale, opacity, enabled}]
export function applyTextAnimators(layout, animators) {
  const active = (animators || []).filter(a => a && a.enabled !== false);
  const glyphs = layout.glyphs.map(g => {
    let opacity = 1;
    let contours = g.contours;
    let cx = g.x + g.advance / 2, cy = g.y - layout.fontSize * 0.36;
    if (g.contours.length) {
      const bb = boundsOfContours(g.contours);
      cx = bb.x + bb.w / 2; cy = bb.y + bb.h / 2;
    }
    let dx = 0, dy = 0, rot = 0, scaleMul = 1;
    for (const an of active) {
      let unitIndex, unitCount;
      if (an.range === 'word') { unitIndex = g.word; unitCount = layout.wordCount; }
      else if (an.range === 'line') { unitIndex = g.line; unitCount = layout.numLines; }
      else { unitIndex = g.index; unitCount = layout.glyphs.length; }
      if (unitIndex < 0) continue;
      const w = rangeWeight(unitIndex, unitCount, an);
      if (w <= 1e-5) continue;
      dx += (an.position?.[0] || 0) * w;
      dy += (an.position?.[1] || 0) * w;
      rot += (an.rotation || 0) * w;
      scaleMul *= 1 + ((an.scale ?? 100) / 100 - 1) * w;
      opacity *= 1 + ((an.opacity ?? 100) / 100 - 1) * w;
    }
    if (dx || dy || rot || scaleMul !== 1) {
      contours = transformContoursAround(contours, cx, cy, scaleMul, rot, dx, dy);
    }
    return { ...g, contours, opacity: clamp(opacity, 0, 1) };
  });
  const allContours = glyphs.flatMap(g => g.contours);
  return { ...layout, glyphs, contours: allContours, bounds: allContours.length ? boundsOfContours(allContours) : layout.bounds };
}

export function glyphBoundsOf(contours) { return boundsOfContours(contours); }

// 将轮廓组按整体缩放/定位（返回新轮廓）
export function transformContours2D(contours, { tx = 0, ty = 0, sx = 1, sy = 1 } = {}) {
  return contours.map(c => ({
    closed: c.closed !== false,
    vertices: c.vertices.map(v => ({
      v: [v.v[0] * sx + tx, v.v[1] * sy + ty],
      in: [v.in[0] * sx, v.in[1] * sy],
      out: [v.out[0] * sx, v.out[1] * sy]
    }))
  }));
}

export { contourBounds };