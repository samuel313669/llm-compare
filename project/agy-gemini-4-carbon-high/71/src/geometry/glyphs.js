// Chinese & Multi-line Text Engine, Per-Character/Word/Line Text Animators,
// Built-in Calligraphic Stroke Glyph Vectorizer & Offscreen Canvas2D Arbitrary Font Contour Extractor

import { clamp, lerp, smoothstep, DEG2RAD } from '../math/vecMat.js';
import {
  strokePolylineToClosedContour,
  traceBinaryMaskContours,
  simplifyClosedPolygonRDP,
  polygonSignedArea,
  booleanCombineContours
} from './vector2d.js';

export const FONT_CATALOG = [
  {
    id: 'forge-stroke',
    label: '锻造精修笔画体 (内置顺序笔画 + 系统补全)',
    cssFamily: '"Noto Serif CJK SC", "Source Han Serif SC", "Songti SC", "SimSun", serif',
    coverage: '精修逐笔顺序字库（锻、铸、钢、铁、金、火、剑、鼎、魂、道、刃、力、工、龙、心、王、田、回、中等）+ 系统汉字全集自动轮廓矢量化（GB2312/CJK 基本区 20902 字及英文数字）'
  },
  {
    id: 'noto-serif',
    label: '重宋衬线体 (Noto Serif CJK Bold)',
    cssFamily: 'bold "Noto Serif CJK SC", "Source Han Serif SC", "Songti SC", serif',
    coverage: 'CJK 统一表意文字全集（含简繁汉字、标点、拉丁字母与数字），支持直接转三维几何与孔洞保留'
  },
  {
    id: 'noto-sans',
    label: '现代黑体 (Noto Sans CJK)',
    cssFamily: '700 "Noto Sans CJK SC", "Source Han Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif',
    coverage: 'CJK 统一表意文字全集（含简繁汉字、标点、拉丁字母与数字），适合硬朗现代立体字块'
  }
];

// Normalized [-100..100] x [-100..100] authentic stroke-ordered vector glyphs (+X right, +Y down)
export const BUILTIN_STROKE_GLYPHS = {
  // 「锻」: 钅 (5 strokes) + 段-left (5 strokes) + 殳-right (4 strokes) = 14 strokes, distinct concavities & inner cavities
  '锻': {
    strokeWidth: 15.5,
    strokes: [
      // 钅 (金字旁)
      [[-58, -84], [-72, -52], [-90, -20]],
      [[-64, -56], [-34, -56]],
      [[-74, -28], [-36, -28]],
      [[-82, 2], [-34, 2]],
      [[-56, -54], [-56, 66], [-34, 48]],
      // 段 (左半：撇、竖、横、横、提)
      [[4, -80], [-22, -64]],
      [[-22, -66], [-22, 74]],
      [[-22, -32], [8, -32]],
      [[-22, 2], [8, 2]],
      [[-28, 44], [12, 26]],
      // 殳 (右半：撇、横折弯钩/横折弯、横撇、捺)
      [[28, -76], [26, -34], [16, -8]],
      [[28, -76], [64, -76], [64, -26], [88, -26]],
      [[24, 6], [70, 6], [48, 48], [14, 80]],
      [[22, 18], [52, 52], [90, 82]]
    ]
  },
  '铸': {
    strokeWidth: 16,
    strokes: [
      [[-58, -84], [-74, -50], [-90, -18]],
      [[-64, -56], [-34, -56]],
      [[-74, -28], [-36, -28]],
      [[-82, 2], [-34, 2]],
      [[-56, -54], [-56, 68], [-34, 50]],
      [[-14, -62], [74, -62]],
      [[-8, -34], [68, -34]],
      [[-22, -6], [84, -6]],
      [[28, -86], [24, -10], [-8, 44], [-26, 76]],
      [[6, 28], [76, 28]],
      [[54, 4], [54, 78], [34, 66]],
      [[10, 52], [28, 68]]
    ]
  },
  '钢': {
    strokeWidth: 16,
    strokes: [
      [[-58, -84], [-74, -50], [-90, -18]],
      [[-64, -56], [-34, -56]],
      [[-74, -28], [-36, -28]],
      [[-82, 2], [-34, 2]],
      [[-56, -54], [-56, 68], [-34, 50]],
      [[-14, -72], [-14, 80]],
      [[-14, -72], [80, -72], [80, 78], [58, 64]],
      [[8, -42], [36, 4], [58, 36]],
      [[58, -42], [32, 6], [6, 42]]
    ]
  },
  '铁': {
    strokeWidth: 16,
    strokes: [
      [[-58, -84], [-74, -50], [-90, -18]],
      [[-64, -56], [-34, -56]],
      [[-74, -28], [-36, -28]],
      [[-82, 2], [-34, 2]],
      [[-56, -54], [-56, 68], [-34, 50]],
      [[2, -68], [-16, -26]],
      [[-4, -44], [72, -44]],
      [[-18, -2], [84, -2]],
      [[32, -84], [30, 8], [4, 54], [-22, 82]],
      [[32, 8], [62, 52], [88, 82]]
    ]
  },
  '金': {
    strokeWidth: 17,
    strokes: [
      [[0, -86], [-44, -36], [-88, 4]],
      [[0, -86], [44, -36], [88, 4]],
      [[-42, -22], [42, -22]],
      [[-54, 14], [54, 14]],
      [[0, -22], [0, 76]],
      [[-48, 38], [-28, 62]],
      [[48, 36], [26, 62]],
      [[-76, 76], [76, 76]]
    ]
  },
  '火': {
    strokeWidth: 18,
    strokes: [
      [[-62, -28], [-38, 6]],
      [[66, -32], [34, 4]],
      [[0, -84], [-4, -4], [-34, 50], [-78, 82]],
      [[0, -2], [36, 48], [82, 82]]
    ]
  },
  '剑': {
    strokeWidth: 16,
    strokes: [
      [[-42, -82], [-66, -38], [-88, -4]],
      [[-42, -82], [-14, -40], [10, -10]],
      [[-64, -24], [-18, -24]],
      [[-76, 12], [-56, 48]],
      [[-46, 8], [-30, 44]],
      [[-12, 6], [-32, 54], [-82, 78]],
      [[-78, 76], [-6, 66]],
      [[34, -56], [34, 40]],
      [[72, -82], [72, 78], [48, 64]]
    ]
  },
  '鼎': {
    strokeWidth: 14.5,
    strokes: [
      [[-36, -84], [-36, -18]],
      [[-36, -84], [36, -84], [36, -18]],
      [[-36, -62], [36, -62]],
      [[-36, -40], [36, -40]],
      [[-36, -18], [36, -18]],
      [[-74, -4], [-74, 30], [-24, 30], [-24, 82]],
      [[-86, 50], [-24, 50]],
      [[74, -4], [74, 30], [24, 30], [24, 82]],
      [[24, 50], [86, 50]]
    ]
  },
  '魂': {
    strokeWidth: 15.5,
    strokes: [
      [[-82, -52], [-32, -52]],
      [[-88, -14], [-26, -14]],
      [[-56, -14], [-78, 46], [-28, 36]],
      [[-36, 16], [-20, 54]],
      [[26, -86], [10, -60]],
      [[-8, -58], [-8, 4]],
      [[-8, -58], [68, -58], [68, 4]],
      [[30, -58], [30, 2]],
      [[-8, -28], [68, -28]],
      [[-8, 4], [68, 4]],
      [[16, 6], [6, 52], [-22, 82]],
      [[42, 6], [42, 68], [84, 68], [84, 46]],
      [[64, 24], [52, 48], [76, 48]]
    ]
  },
  '道': {
    strokeWidth: 15.5,
    strokes: [
      [[0, -84], [16, -64]],
      [[56, -86], [40, -64]],
      [[-18, -60], [80, -60]],
      [[28, -60], [18, -38]],
      [[0, -36], [0, 38]],
      [[0, -36], [64, -36], [64, 38]],
      [[0, -12], [64, -12]],
      [[0, 12], [64, 12]],
      [[0, 38], [64, 38]],
      [[-76, -68], [-52, -46]],
      [[-84, -14], [-54, -14], [-64, 14], [-50, 36], [-64, 62]],
      [[-88, 62], [-44, 64], [16, 76], [88, 76]]
    ]
  },
  '刃': {
    strokeWidth: 18,
    strokes: [
      [[-66, -68], [58, -68], [52, 54], [24, 78], [0, 58]],
      [[2, -68], [-12, 6], [-48, 56], [-80, 82]],
      [[-46, -18], [16, 26]]
    ]
  },
  '力': {
    strokeWidth: 18,
    strokes: [
      [[-74, -34], [64, -34], [54, 64], [24, 80], [4, 60]],
      [[4, -84], [-6, -8], [-38, 48], [-78, 82]]
    ]
  },
  '工': {
    strokeWidth: 18,
    strokes: [
      [[-68, -64], [68, -64]],
      [[0, -64], [0, 68]],
      [[-84, 68], [84, 68]]
    ]
  },
  '田': {
    strokeWidth: 16,
    strokes: [
      [[-68, -68], [-68, 68]],
      [[-68, -68], [68, -68], [68, 68]],
      [[0, -68], [0, 68]],
      [[-68, 0], [68, 0]],
      [[-68, 68], [68, 68]]
    ]
  },
  '回': {
    strokeWidth: 15,
    strokes: [
      [[-76, -76], [-76, 76]],
      [[-76, -76], [76, -76], [76, 76]],
      [[-32, -32], [-32, 32]],
      [[-32, -32], [32, -32], [32, 32]],
      [[-32, 32], [32, 32]],
      [[-76, 76], [76, 76]]
    ]
  },
  '龙': {
    strokeWidth: 16.5,
    strokes: [
      [[-78, -36], [76, -36]],
      [[-14, -84], [-18, -10], [-48, 46], [-84, 80]],
      [[10, -36], [10, 66], [42, 76], [82, 76], [84, 48]],
      [[64, -10], [24, 30]],
      [[34, -74], [56, -56]]
    ]
  },
  '心': {
    strokeWidth: 17,
    strokes: [
      [[-76, 4], [-86, 48]],
      [[-42, -16], [-34, 54], [12, 74], [66, 70], [74, 40]],
      [[-6, -54], [16, -22]],
      [[56, -22], [84, 18]]
    ]
  },
  '中': {
    strokeWidth: 17,
    strokes: [
      [[-68, -38], [-68, 22]],
      [[-68, -38], [68, -38], [68, 22]],
      [[-68, 22], [68, 22]],
      [[0, -86], [0, 86]]
    ]
  },
  '王': {
    strokeWidth: 18,
    strokes: [
      [[-66, -68], [66, -68]],
      [[0, -68], [0, 68]],
      [[-58, 0], [58, 0]],
      [[-82, 68], [82, 68]]
    ]
  }
};

const _glyphContourCache = new Map();
let _offscreenCanvas = null;
let _offscreenCtx = null;

function getOffscreen2D(size = 192) {
  if (typeof document === 'undefined') return null;
  if (!_offscreenCanvas) {
    _offscreenCanvas = document.createElement('canvas');
    _offscreenCtx = _offscreenCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (_offscreenCanvas.width !== size || _offscreenCanvas.height !== size) {
    _offscreenCanvas.width = size;
    _offscreenCanvas.height = size;
  }
  return _offscreenCtx;
}

// Vectorize any Unicode character via Canvas2D rasterization + Marching Squares contour/hole extraction
function vectorizeSystemFontGlyph(ch, fontId) {
  const fontEntry = FONT_CATALOG.find((f) => f.id === fontId) || FONT_CATALOG[1];
  const S = 180;
  const ctx = getOffscreen2D(S);
  if (!ctx) return [];

  ctx.clearRect(0, 0, S, S);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${Math.round(S * 0.78)}px ${fontEntry.cssFamily}`;
  ctx.fillText(ch, S * 0.5, S * 0.52);

  const img = ctx.getImageData(0, 0, S, S).data;
  const mask = new Uint8Array(S * S);
  let filledCount = 0;
  for (let i = 0; i < S * S; i++) {
    if (img[i * 4 + 3] >= 118) {
      mask[i] = 1;
      filledCount++;
    }
  }
  if (filledCount < 12) return [];

  // Map [0..S] -> normalized [-100..100] glyph space
  const step = 200 / S;
  const rawLoops = traceBinaryMaskContours(mask, S, S, -100, -100, step, step);
  const contours = [];
  for (const loop of rawLoops) {
    const simp = simplifyClosedPolygonRDP(loop, 1.15);
    if (simp.length < 3) continue;
    const area = polygonSignedArea(simp);
    if (Math.abs(area) < 6) continue;
    contours.push({
      closed: true,
      isHole: area < 0,
      vertices: simp,
      inTangents: simp.map(() => [0, 0]),
      outTangents: simp.map(() => [0, 0])
    });
  }
  return contours;
}

// Get normalized [-100..100] glyph contours:
// - mode === 'strokes': returns ordered stroke contours (with strokeCenterline attached for authentic Trim writing!)
// - mode === 'solid': returns boolean-unioned clean outer & hole contours ready for 3D extrusion!
export function getNormalizedGlyphContours(ch, fontId = 'forge-stroke', mode = 'solid') {
  if (ch === ' ' || ch === '\t' || ch === '\r') return [];
  const cacheKey = `${fontId}|${mode}|${ch}`;
  if (_glyphContourCache.has(cacheKey)) {
    return _glyphContourCache.get(cacheKey);
  }

  let result = [];
  const builtin = fontId === 'forge-stroke' ? BUILTIN_STROKE_GLYPHS[ch] : null;

  if (builtin) {
    const strokeContours = [];
    for (const s of builtin.strokes) {
      const c = strokePolylineToClosedContour(s, builtin.strokeWidth || 16);
      if (c) strokeContours.push(c);
    }
    if (mode === 'strokes') {
      result = strokeContours;
    } else {
      // Union all strokes into clean merged character outlines + holes!
      if (strokeContours.length > 0) {
        let acc = [strokeContours[0]];
        for (let i = 1; i < strokeContours.length; i++) {
          acc = booleanCombineContours(acc, [strokeContours[i]], 'union');
        }
        result = acc;
      }
    }
  } else {
    // Extract from system CJK/Unicode font via Canvas2D Marching Squares
    const sysContours = vectorizeSystemFontGlyph(ch, fontId);
    result = sysContours;
  }

  if (_glyphContourCache.size > 512) _glyphContourCache.clear();
  _glyphContourCache.set(cacheKey, result);
  return result;
}

// Compute Text Animator selection weight in [0..1] for unit index i out of totalCount
export function computeAnimatorSelectorWeight(index, totalCount, selector) {
  if (totalCount <= 0) return 0;
  const startPct = selector.start ?? 0;
  const endPct = selector.end ?? 100;
  const offsetPct = selector.offset ?? 0;
  const smoothPct = clamp(selector.smoothness ?? 25, 0, 100);

  const s = clamp(startPct + offsetPct, -200, 300) / 100;
  const e = clamp(endPct + offsetPct, -200, 300) / 100;
  const lo = Math.min(s, e);
  const hi = Math.max(s, e);
  if (hi - lo < 1e-5) return 0;

  // Unit center normalized in [0, 1]
  const u = (index + 0.5) / totalCount;
  const feather = Math.max(0.001, (smoothPct / 100) * 0.35);
  const wIn = smoothstep(lo - feather, lo + feather, u);
  const wOut = 1 - smoothstep(hi - feather, hi + feather, u);
  return clamp(wIn * wOut, 0, 1);
}

// Layout multi-line text into positioned per-character records with Text Animators applied around each character's own center!
export function layoutTextGlyphs(textConfig, animators = [], mode = 'solid') {
  const rawText = String(textConfig.text ?? '');
  if (!rawText.length) return { chars: [], contours: [], bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 } };

  const fontId = textConfig.fontFamily || 'forge-stroke';
  const fontSize = Math.max(4, Number(textConfig.fontSize) || 120);
  const lineHeight = Number(textConfig.lineHeight) || 1.25;
  const tracking = Number(textConfig.letterSpacing) || 0;
  const align = textConfig.align || 'center'; // 'left' | 'center' | 'right'
  const scaleFromNorm = fontSize / 200;

  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const charRecords = [];
  const wordIndices = [];
  let globalWordIdx = 0;

  const totalLineSpan = (lines.length - 1) * fontSize * lineHeight;
  const startY = -totalLineSpan * 0.5;

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const lineStr = Array.from(lines[lineIdx]);
    // Compute advance width per char (ASCII narrower, CJK full em)
    const advances = lineStr.map((ch) => {
      const code = ch.charCodeAt(0);
      const baseAdv = code <= 0x00ff ? fontSize * 0.62 : fontSize * 1.0;
      return baseAdv + tracking;
    });
    const lineWidth = advances.reduce((a, b) => a + b, 0) - (lineStr.length > 0 ? tracking : 0);
    let cursorX = 0;
    if (align === 'center') cursorX = -lineWidth * 0.5;
    else if (align === 'right') cursorX = -lineWidth;

    let inWord = false;
    for (let cIdx = 0; cIdx < lineStr.length; cIdx++) {
      const ch = lineStr[cIdx];
      const isSpace = ch === ' ' || ch === '\t';
      const isCJK = ch.charCodeAt(0) > 0x2e80;
      if (isSpace) {
        inWord = false;
      } else if (isCJK) {
        // In Chinese/mixed text, each CJK char or contiguous Latin token can act as a word token
        globalWordIdx++;
        inWord = false;
      } else if (!inWord) {
        globalWordIdx++;
        inWord = true;
      }

      const adv = advances[cIdx];
      const baseAdvNoTrack = adv - tracking;
      const cx = cursorX + baseAdvNoTrack * 0.5;
      const cy = startY + lineIdx * fontSize * lineHeight;
      cursorX += adv;

      if (isSpace) continue;
      charRecords.push({
        ch,
        charIndex: charRecords.length,
        wordIndex: Math.max(0, globalWordIdx - 1),
        lineIndex: lineIdx,
        cx,
        cy,
        posOffset: [0, 0],
        rotDeg: 0,
        scalePct: [100, 100],
        opacity: 100
      });
      wordIndices.push(Math.max(0, globalWordIdx - 1));
    }
  }

  const totalChars = charRecords.length;
  const totalWords = Math.max(1, globalWordIdx);
  const totalLines = Math.max(1, lines.length);

  // Apply Text Animators around each character's own center (cx, cy)!
  for (const anim of animators) {
    if (!anim || anim.enabled === false) continue;
    const unit = anim.unit || 'char'; // 'char' | 'word' | 'line'
    for (const rec of charRecords) {
      const idx = unit === 'line' ? rec.lineIndex : unit === 'word' ? rec.wordIndex : rec.charIndex;
      const tot = unit === 'line' ? totalLines : unit === 'word' ? totalWords : totalChars;
      const w = computeAnimatorSelectorWeight(idx, tot, anim);
      if (w <= 1e-5) continue;

      if (anim.position) {
        rec.posOffset[0] += (anim.position[0] || 0) * w;
        rec.posOffset[1] += (anim.position[1] || 0) * w;
      }
      if (anim.rotation) {
        rec.rotDeg += anim.rotation * w;
      }
      if (anim.scale) {
        rec.scalePct[0] *= lerp(1, (anim.scale[0] ?? 100) / 100, w);
        rec.scalePct[1] *= lerp(1, (anim.scale[1] ?? 100) / 100, w);
      }
      if (anim.opacity !== undefined) {
        const targetOp = clamp(anim.opacity, 0, 100) / 100;
        rec.opacity *= lerp(1, targetOp, w);
      }
    }
  }

  const allContours = [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

  for (const rec of charRecords) {
    if (rec.opacity <= 0.2) continue;
    const sx = (rec.scalePct[0] / 100) * scaleFromNorm;
    const sy = (rec.scalePct[1] / 100) * scaleFromNorm;
    if (Math.abs(sx) < 1e-4 || Math.abs(sy) < 1e-4) continue;

    const rad = rec.rotDeg * DEG2RAD;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const tx = rec.cx + rec.posOffset[0];
    const ty = rec.cy + rec.posOffset[1];

    const transformLocal = (pt) => {
      const lx = pt[0] * sx;
      const ly = pt[1] * sy;
      const wx = lx * cos - ly * sin + tx;
      const wy = lx * sin + ly * cos + ty;
      minX = Math.min(minX, wx);
      minY = Math.min(minY, wy);
      maxX = Math.max(maxX, wx);
      maxY = Math.max(maxY, wy);
      return [wx, wy];
    };

    const normContours = getNormalizedGlyphContours(rec.ch, fontId, mode);
    const charContours = [];
    for (const nc of normContours) {
      const verts = nc.vertices.map(transformLocal);
      const outC = {
        closed: nc.closed,
        isHole: nc.isHole,
        charOpacity: rec.opacity / 100,
        vertices: verts,
        inTangents: verts.map(() => [0, 0]),
        outTangents: verts.map(() => [0, 0])
      };
      if (nc.strokeCenterline) {
        outC.strokeCenterline = nc.strokeCenterline.map(transformLocal);
        outC.strokeWidth = (nc.strokeWidth || 16) * ((Math.abs(sx) + Math.abs(sy)) * 0.5);
      }
      charContours.push(outC);
      allContours.push(outC);
    }
    rec.contours = charContours;
  }

  if (!Number.isFinite(minX)) {
    minX = -50; minY = -50; maxX = 50; maxY = 50;
  }

  return {
    chars: charRecords,
    contours: allContours,
    bounds: { minX, minY, maxX, maxY }
  };
}
