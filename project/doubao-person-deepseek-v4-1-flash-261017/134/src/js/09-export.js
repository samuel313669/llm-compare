/* ============================================================
   09 · Persistence & output: JSON export/import, reset to sample,
        Canvas2D 2× PNG renderer driven by the unified primitives
   ============================================================ */
'use strict';

/* ---------------- Download helpers ---------------- */
function safeFileName(base, ext) {
  const clean = String(base || 'slidecraft')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'slidecraft';
  return clean + (ext || '');
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(function () {
    if (a.parentNode) a.parentNode.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
}

/* ---------------- JSON export ---------------- */
function buildDeckExportPayload() {
  return {
    app: 'SlideCraft Studio',
    format: 'slidecraft-deck',
    version: 1,
    exportedAt: new Date().toISOString(),
    meta: {
      title: S.deck.meta.title,
      theme: S.deck.meta.theme,
      version: 1,
      updatedAt: S.deck.meta.updatedAt || Date.now()
    },
    slides: U.clone(S.deck.slides)
  };
}

function exportDeckJSON() {
  flushPendingCommit();
  const payload = buildDeckExportPayload();
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  downloadBlob(blob, safeFileName(S.deck.meta.title || 'slidecraft', '.slidecraft.json'));
  showToast('已导出 JSON 工程文件（' + S.deck.slides.length + ' 页）');
}

/* ---------------- JSON import & validation ---------------- */
function validateDeckPayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: '文件内容不是有效的工程对象' };
  }
  if (!Array.isArray(raw.slides) || !raw.slides.length) {
    return { ok: false, error: '缺少 slides 数组或页面为空' };
  }
  for (let i = 0; i < raw.slides.length; i++) {
    const sl = raw.slides[i];
    if (!sl || typeof sl !== 'object' || Array.isArray(sl)) {
      return { ok: false, error: '第 ' + (i + 1) + ' 页数据格式错误' };
    }
    if (!Array.isArray(sl.elements)) {
      return { ok: false, error: '第 ' + (i + 1) + ' 页缺少 elements 数组' };
    }
    for (let j = 0; j < sl.elements.length; j++) {
      const el = sl.elements[j];
      if (!el || typeof el !== 'object' || Array.isArray(el)) {
        return { ok: false, error: '第 ' + (i + 1) + ' 页第 ' + (j + 1) + ' 个元素格式错误' };
      }
      if (VALID_ELEMENT_TYPES.indexOf(el.type) === -1) {
        return { ok: false, error: '第 ' + (i + 1) + ' 页第 ' + (j + 1) + ' 个元素类型不受支持：' + String(el.type) };
      }
      const nums = [el.x, el.y, el.w, el.h];
      if (!nums.every(function (v) { return typeof v === 'number' && isFinite(v); })) {
        return { ok: false, error: '第 ' + (i + 1) + ' 页第 ' + (j + 1) + ' 个元素缺少有效坐标尺寸' };
      }
      if (!(el.w > 0) || !(el.h > 0)) {
        return { ok: false, error: '第 ' + (i + 1) + ' 页第 ' + (j + 1) + ' 个元素尺寸必须大于 0' };
      }
    }
  }
  const deck = normalizeDeck(raw);
  if (!deck) return { ok: false, error: '规范化工程数据失败' };
  return { ok: true, deck: deck };
}

function applyImportedDeck(deck) {
  if (typeof PS !== 'undefined' && PS.active) exitPresentation();
  flushPendingCommit();
  S.deck = deck;
  S.currentSlideId = deck.slides[0].id;
  S.selection = [];
  S.editingId = null;
  S._inline = null;
  applyTheme(deck.meta.theme || 'swiss');
  S.history.undo.length = 0;
  S.history.redo.length = 0;
  S.history.last = serializeDeck();
  renderAll();
  saveDeckNow();
}

function resetImportInput() {
  const inp = el('importFile');
  if (inp) inp.value = '';
}

function importDeckObject(raw, sourceName) {
  const res = validateDeckPayload(raw);
  if (!res.ok || !res.deck) {
    showToast('导入失败：' + (res.error || '结构校验未通过'), true);
    return false;
  }
  applyImportedDeck(res.deck);
  showToast('已导入工程「' + res.deck.meta.title + '」 · ' + res.deck.slides.length + ' 页' + (sourceName ? '' : ''));
  return true;
}

function importDeckJSON(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function () {
    let parsed;
    try {
      parsed = JSON.parse(String(reader.result || ''));
    } catch (err) {
      showToast('导入失败：不是合法的 JSON 文件', true);
      resetImportInput();
      return;
    }
    importDeckObject(parsed, file.name || '');
    resetImportInput();
  };
  reader.onerror = function () {
    showToast('导入失败：文件读取错误', true);
    resetImportInput();
  };
  reader.readAsText(file);
}

/* ---------------- Reset to sample deck ---------------- */
function resetToSampleDeck() {
  if (typeof PS !== 'undefined' && PS.active) exitPresentation();
  flushPendingCommit();
  const sample = buildSampleDeck();
  S.deck = sample;
  S.currentSlideId = sample.slides[0].id;
  S.selection = [];
  S.editingId = null;
  S._inline = null;
  S._lastClick = null;
  applyTheme(sample.meta.theme || 'swiss');
  commitState();
  renderAll();
  saveDeckNow();
  showToast('已重置为示例文稿');
}

/* ============================================================
   Canvas2D renderer (2× = 2560×1440)
   ============================================================ */
function exportPalette() {
  const cs = getComputedStyle(document.documentElement);
  const readV = function (name) { return cs.getPropertyValue(name).trim(); };
  return {
    theme: currentThemeId(),
    token: function (t, fallback) {
      if (!t || t === 'none' || t === 'transparent') return 'transparent';
      if (U.isHex(t) || /^(rgb|hsl)/.test(t)) return t;
      const v = readV('--t-' + t);
      if (v && !/gradient/i.test(v)) return v;
      return fallback || '#808080';
    },
    tk: function (name) { return readV('--tk-' + name) || '#e7ecf4'; },
    font: function (fam) { return U.resolveFont(fam); },
    uiFont: readV('--ui-font') || U.resolveFont('body')
  };
}

function colorWithAlpha(hex, alpha) {
  const rgb = U.hexToRgb(hex);
  if (!rgb) return hex;
  return 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + alpha + ')';
}

function pathRoundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(Number(r) || 0, Math.min(w, h) / 2));
  ctx.beginPath();
  if (rr <= 0.01) { ctx.rect(x, y, w, h); return; }
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function setCardShadow(ctx, palette, strong) {
  ctx.shadowColor = palette.theme === 'space' ? 'rgba(0,0,0,0.8)'
    : palette.theme === 'sand' ? 'rgba(70,48,24,0.34)' : 'rgba(20,20,20,0.28)';
  ctx.shadowBlur = strong ? 46 : 38;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 20;
}
function clearCanvasShadow(ctx) {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

/* ---------------- SVG path → Canvas2D ---------------- */
function traceSvgPath(ctx, d) {
  if (!d) return;
  const tokens = String(d).match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || [];
  let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0;
  const num = function () { return parseFloat(tokens[i++]); };
  ctx.beginPath();
  while (i < tokens.length) {
    const t = tokens[i];
    if (/^[a-zA-Z]$/.test(t)) {
      cmd = t;
      i++;
      if (cmd === 'Z' || cmd === 'z') { ctx.closePath(); x = sx; y = sy; }
      continue;
    }
    switch (cmd) {
      case 'M': x = num(); y = num(); ctx.moveTo(x, y); sx = x; sy = y; cmd = 'L'; break;
      case 'L': x = num(); y = num(); ctx.lineTo(x, y); break;
      case 'H': x = num(); ctx.lineTo(x, y); break;
      case 'V': y = num(); ctx.lineTo(x, y); break;
      case 'Q': {
        const cx = num(), cy = num(), ex = num(), ey = num();
        ctx.quadraticCurveTo(cx, cy, ex, ey); x = ex; y = ey; break;
      }
      case 'C': {
        const c1x = num(), c1y = num(), c2x = num(), c2y = num(), ex = num(), ey = num();
        ctx.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey); x = ex; y = ey; break;
      }
      case 'A': {
        num(); num(); num(); num(); num();
        const ex = num(), ey = num();
        ctx.lineTo(ex, ey); x = ex; y = ey; break;
      }
      case 'Z': case 'z': ctx.closePath(); break;
      default: i++; break;
    }
  }
}

function applyDash(ctx, dash) {
  const arr = String(dash).trim().split(/[\s,]+/).map(Number).filter(function (v) { return isFinite(v) && v >= 0; });
  ctx.setLineDash(arr.length ? arr : []);
}

/* ---------------- Primitives → Canvas2D ---------------- */
function drawPrimitivesToCanvas(ctx, prims, palette) {
  if (!prims || !prims.length) return;
  const baseAlpha = ctx.globalAlpha;
  ctx.save();
  ctx.lineJoin = 'round';
  for (let k = 0; k < prims.length; k++) {
    const p = prims[k];
    const op = p.opacity === undefined ? 1 : Number(p.opacity);
    ctx.globalAlpha = baseAlpha * U.clamp(op, 0, 1);
    const hasFill = p.fill !== undefined && p.fill !== 'none' && p.fill !== 'transparent';
    const sw = p.strokeWidth === undefined ? 1 : Number(p.strokeWidth);
    const hasStroke = p.stroke && p.stroke !== 'none' && p.stroke !== 'transparent' && sw > 0;
    const fillStyle = hasFill ? palette.token(p.fill, '#141414') : null;
    const strokeStyle = hasStroke ? palette.token(p.stroke, '#141414') : null;
    ctx.setLineDash([]);
    switch (p.kind) {
      case 'rect':
        pathRoundRect(ctx, p.x, p.y, Math.max(0, p.w), Math.max(0, p.h), p.rx || 0);
        if (hasFill) { ctx.fillStyle = fillStyle; ctx.fill(); }
        if (hasStroke) { ctx.strokeStyle = strokeStyle; ctx.lineWidth = sw; ctx.stroke(); }
        break;
      case 'circle':
        ctx.beginPath();
        ctx.arc(p.cx, p.cy, Math.max(0, p.r), 0, Math.PI * 2);
        if (hasFill) { ctx.fillStyle = fillStyle; ctx.fill(); }
        if (hasStroke) { ctx.strokeStyle = strokeStyle; ctx.lineWidth = sw; ctx.stroke(); }
        break;
      case 'ellipse':
        ctx.beginPath();
        ctx.ellipse(p.cx, p.cy, Math.max(0, p.rx), Math.max(0, p.ry), 0, 0, Math.PI * 2);
        if (hasFill) { ctx.fillStyle = fillStyle; ctx.fill(); }
        if (hasStroke) { ctx.strokeStyle = strokeStyle; ctx.lineWidth = sw; ctx.stroke(); }
        break;
      case 'arc':
        ctx.beginPath();
        ctx.arc(p.cx, p.cy, p.r, p.start, p.end, false);
        ctx.strokeStyle = palette.token(p.stroke || 'accent', '#e5372c');
        ctx.lineWidth = Number(p.strokeWidth) || 1;
        ctx.lineCap = 'butt';
        ctx.stroke();
        break;
      case 'line':
        ctx.beginPath();
        ctx.moveTo(p.x1, p.y1);
        ctx.lineTo(p.x2, p.y2);
        ctx.strokeStyle = palette.token(p.stroke || 'ink', '#141414');
        ctx.lineWidth = sw;
        ctx.lineCap = p.linecap || 'round';
        if (p.dash) applyDash(ctx, p.dash);
        ctx.stroke();
        ctx.setLineDash([]);
        break;
      case 'path':
        traceSvgPath(ctx, p.d);
        if (hasFill) { ctx.fillStyle = fillStyle; ctx.fill(); }
        if (hasStroke) {
          ctx.strokeStyle = strokeStyle;
          ctx.lineWidth = sw;
          ctx.lineCap = p.linecap || 'round';
          ctx.lineJoin = 'round';
          if (p.dash) applyDash(ctx, p.dash);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        break;
      case 'poly': {
        const pts = String(p.points || '').trim().split(/[\s,]+/).map(Number);
        ctx.beginPath();
        for (let q = 0; q + 1 < pts.length; q += 2) {
          if (q === 0) ctx.moveTo(pts[q], pts[q + 1]);
          else ctx.lineTo(pts[q], pts[q + 1]);
        }
        ctx.closePath();
        if (hasFill) { ctx.fillStyle = fillStyle; ctx.fill(); }
        if (hasStroke) { ctx.strokeStyle = strokeStyle; ctx.lineWidth = sw; ctx.stroke(); }
        break;
      }
      case 'text': {
        ctx.font = (p.weight || 400) + ' ' + p.size + 'px ' + palette.font(p.font || 'body');
        ctx.fillStyle = palette.token(p.fill || 'ink', '#141414');
        ctx.textAlign = p.anchor === 'middle' ? 'center' : p.anchor === 'end' ? 'right' : 'left';
        ctx.textBaseline = 'alphabetic';
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
        ctx.fillText(String(p.text === undefined ? '' : p.text), p.x, p.y);
        break;
      }
    }
  }
  ctx.restore();
  ctx.globalAlpha = baseAlpha;
}

/* ---------------- Rich text layout & drawing ---------------- */
function fontString(weight, size, family) {
  return (Number(weight) || 400) + ' ' + size + 'px ' + family;
}
function setCanvasLetterSpacing(ctx, px) {
  try {
    if ('letterSpacing' in ctx) ctx.letterSpacing = (Math.abs(px) < 0.001 ? '0px' : px + 'px');
  } catch (err) { /* unsupported */ }
}
function measureTextWith(ctx, text, font, lsPx) {
  ctx.save();
  ctx.font = font;
  setCanvasLetterSpacing(ctx, lsPx || 0);
  const w = ctx.measureText(text).width;
  ctx.restore();
  return w;
}
function wrapTokens(text) {
  const tokens = [];
  const re = /[A-Za-z0-9$%+\-.,:_'"\/#@&()\[\]×]+|\s+|[\s\S]/g;
  let m;
  while ((m = re.exec(text))) tokens.push(m[0]);
  return tokens;
}
function truncateText(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
  return s + '…';
}

function layoutRichText(ctx, text, opts) {
  const palette = opts.palette;
  const size = Number(opts.size) || 16;
  const baseWeight = Number(opts.weight) || 400;
  const family = palette.font(opts.font || 'body');
  const baseColor = palette.token(opts.color || 'ink', '#141414');
  const accentColor = palette.token('accent', '#e5372c');
  const lineHeight = (Number(opts.lineHeight) || 1.4) * size;
  const lsPx = (Number(opts.letterSpacing) || 0) * size;
  const maxWidth = Math.max(8, opts.maxWidth);
  const bulletWidth = 1.05 * size;
  const lines = parseRichLines(text);
  const rows = [];
  const styleFor = function (seg) {
    const weight = seg.a ? 700 : seg.b ? Math.max(800, baseWeight) : baseWeight;
    const color = seg.a ? accentColor : baseColor;
    const font = fontString(weight, size, family);
    return { weight: weight, color: color, font: font, key: weight + '|' + color };
  };
  const measure = function (tok, st) { return measureTextWith(ctx, tok, st.font, lsPx); };
  const pushRun = function (row, st, tok, w) {
    const last = row.runs[row.runs.length - 1];
    if (last && last.styleKey === st.key) { last.text += tok; last.w += w; }
    else row.runs.push({ text: tok, w: w, style: st, styleKey: st.key });
    row.width += w;
  };
  lines.forEach(function (line) {
    const contentMax = line.bullet ? Math.max(16, maxWidth - bulletWidth) : maxWidth;
    let row = { runs: [], width: 0, bullet: line.bullet };
    const newRow = function () { row = { runs: [], width: 0, bullet: line.bullet }; };
    if (!line.segs.length) { rows.push(row); return; }
    line.segs.forEach(function (seg) {
      const st = styleFor(seg);
      const tokens = wrapTokens(seg.t || '');
      tokens.forEach(function (tok) {
        const w = measure(tok, st);
        const isSpace = /^\s+$/.test(tok);
        const noLineStart = tok.length === 1 && '，。、；：！？）】》」』”’%,.;:!?)'.indexOf(tok) !== -1;
        if (row.width + w > contentMax + 0.5 && row.width > 0 && !isSpace && !noLineStart) {
          rows.push(row);
          newRow();
        }
        if (isSpace) {
          if (row.width === 0) {
            if (w <= contentMax) pushRun(row, st, tok, w);
          } else if (row.width + w <= contentMax + 0.5) {
            pushRun(row, st, tok, w);
          } else {
            rows.push(row);
            newRow();
          }
          return;
        }
        if (w > contentMax && row.width === 0) {
          let chunk = '';
          for (let ci = 0; ci < tok.length; ci++) {
            const test = chunk + tok.charAt(ci);
            if (measure(test, st) > contentMax && chunk) {
              pushRun(row, st, chunk, measure(chunk, st));
              rows.push(row);
              newRow();
              chunk = tok.charAt(ci);
            } else {
              chunk = test;
            }
          }
          if (chunk) pushRun(row, st, chunk, measure(chunk, st));
          return;
        }
        pushRun(row, st, tok, w);
      });
    });
    rows.push(row);
  });
  return {
    rows: rows, lineHeight: lineHeight, size: size, bulletWidth: bulletWidth,
    family: family, accentColor: accentColor, lsPx: lsPx
  };
}

function drawRichText(ctx, text, box, opts) {
  const palette = opts.palette;
  const padX = Number(opts.padX) || 0;
  const padY = Number(opts.padY) || 0;
  const maxWidth = box.w - padX * 2;
  if (maxWidth <= 4) return null;
  const layout = layoutRichText(ctx, text, {
    palette: palette, maxWidth: maxWidth, size: opts.size, weight: opts.weight, color: opts.color,
    font: opts.font || 'body', lineHeight: opts.lineHeight || 1.4, letterSpacing: opts.letterSpacing || 0
  });
  const lineH = layout.lineHeight;
  const totalH = layout.rows.length * lineH;
  const align = opts.align || 'left';
  const size = layout.size;
  const baselineOffset = lineH / 2 + size * 0.33;
  const startY = opts.valign === 'middle'
    ? box.y + Math.max(padY, (box.h - totalH) / 2)
    : box.y + padY;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  layout.rows.forEach(function (row, ri) {
    const rowTop = startY + ri * lineH;
    if (rowTop > box.y + box.h + lineH) return;
    const contentOffset = row.bullet ? layout.bulletWidth : 0;
    const contentWidth = maxWidth - contentOffset;
    const x0 = box.x + padX + contentOffset;
    let x = x0;
    if (align === 'center') x = x0 + (contentWidth - row.width) / 2;
    else if (align === 'right') x = x0 + contentWidth - row.width;
    const baseY = rowTop + baselineOffset;
    if (row.bullet) {
      ctx.font = fontString(800, size, layout.family);
      ctx.fillStyle = layout.accentColor;
      setCanvasLetterSpacing(ctx, 0);
      ctx.fillText('•', box.x + padX, baseY);
    }
    row.runs.forEach(function (run) {
      ctx.font = run.style.font;
      ctx.fillStyle = run.style.color;
      setCanvasLetterSpacing(ctx, layout.lsPx);
      ctx.fillText(run.text, x, baseY);
      x += run.w;
    });
  });
  ctx.restore();
  return layout;
}

/* ---------------- Element renderers ---------------- */
function drawTextToCanvas(ctx, el, palette) {
  const w = Number(el.w) || 0, h = Number(el.h) || 0;
  const radius = Number(el.radius) || 0;
  const bg = el.bg && el.bg !== 'transparent' && el.bg !== 'none' ? palette.token(el.bg) : null;
  if (el.shadow && bg) {
    ctx.save();
    setCardShadow(ctx, palette, false);
    pathRoundRect(ctx, 0, 0, w, h, radius);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  pathRoundRect(ctx, 0, 0, w, h, radius);
  ctx.clip();
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); }
  const pad = Number(el.padding) || 0;
  drawRichText(ctx, el.text, { x: 0, y: 0, w: w, h: h }, {
    palette: palette, padX: pad, padY: pad, size: el.size, weight: el.weight,
    color: el.color || 'ink', font: el.font || 'body', lineHeight: el.lineHeight || 1.4,
    letterSpacing: el.letterSpacing || 0, align: el.align || 'left', valign: 'top'
  });
  ctx.restore();
}

function drawKpiToCanvas(ctx, el, palette) {
  const w = Number(el.w) || 0, h = Number(el.h) || 0;
  const radius = Number(el.radius) || 0;
  const accent = palette.token(el.color || 'accent', '#e5372c');
  const bg = palette.token(el.bg || 'surface', '#ffffff');
  const muted = palette.token('muted', '#6e6a60');
  const fontBody = palette.font('body');
  const fontDisplay = palette.font('display');

  ctx.save();
  if (el.shadow) setCardShadow(ctx, palette, false);
  pathRoundRect(ctx, 0, 0, w, h, radius);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.restore();

  ctx.save();
  pathRoundRect(ctx, 0, 0, w, h, radius);
  ctx.clip();

  /* decorative glow */
  ctx.save();
  ctx.globalAlpha *= 0.09;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(w * 0.82, -0.02 * w, 0.36 * w, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const sz = kpiSizes(el);
  const titleSize = sz.titleSize;
  const trend = el.trend || 'up';
  let deltaW = 0, deltaH = 0;
  if (el.delta) {
    const sym = trend === 'up' ? '▲ ' : trend === 'down' ? '▼ ' : '';
    const deltaText = sym + el.delta;
    const deltaFont = fontString(700, sz.deltaSize, fontBody);
    const tw = measureTextWith(ctx, deltaText, deltaFont, 0);
    deltaW = tw + 16;
    deltaH = Math.round(sz.deltaSize * 1.45 + 4);
    const dColor = palette.token(trend === 'down' ? 'accent2' : trend === 'flat' ? 'muted' : 'accent', '#e5372c');
    const px = w - sz.padX - deltaW;
    const py = sz.padY + Math.max(0, (titleSize * 1.45 - deltaH) / 2);
    pathRoundRect(ctx, px, py, deltaW, deltaH, deltaH / 2);
    ctx.fillStyle = colorWithAlpha(dColor, 0.13);
    ctx.fill();
    ctx.font = deltaFont;
    ctx.fillStyle = dColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    setCanvasLetterSpacing(ctx, 0);
    ctx.fillText(deltaText, px + deltaW / 2, py + deltaH / 2 + 0.5);
  }

  /* title row */
  const headMidY = sz.padY + titleSize * 0.72;
  const dotR = titleSize * 0.275;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(sz.padX + dotR, headMidY, dotR, 0, Math.PI * 2);
  ctx.fill();
  const titleX = sz.padX + dotR * 2 + 7;
  const titleMaxW = Math.max(10, w - sz.padX - titleX - deltaW - (deltaW ? 8 : 0));
  ctx.font = fontString(600, titleSize, fontBody);
  ctx.fillStyle = muted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  setCanvasLetterSpacing(ctx, 0.01 * titleSize);
  ctx.fillText(truncateText(ctx, String(el.title || ''), titleMaxW), titleX, headMidY + 0.5);

  /* value metrics */
  const prefix = el.prefix ? String(el.prefix) : '';
  const suffix = el.suffix ? String(el.suffix) : '';
  const numText = U.formatNumber(el.value, el.decimals);
  const vs = sz.valueSize;
  const affixSize = vs * 0.34;
  const numFont = fontString(800, vs, fontDisplay);
  const affixFont = fontString(700, affixSize, fontDisplay);
  const lsNum = -0.035 * vs;
  const wPrefix = prefix ? measureTextWith(ctx, prefix, affixFont, 0) : 0;
  const wNum = measureTextWith(ctx, numText, numFont, lsNum);
  const wSuffix = suffix ? measureTextWith(ctx, suffix, affixFont, 0) : 0;
  const gap = 0.1 * vs;

  /* description layout (bottom) */
  const hasSpark = !!(el.spark && el.spark.length >= 2);
  const desc = el.desc ? String(el.desc) : '';
  const descW = Math.max(20, (w - sz.padX * 2) * (hasSpark ? 0.68 : 1));
  const descLineH = sz.descSize * 1.45;
  let descRows = [];
  if (desc) {
    descRows = layoutRichText(ctx, desc, {
      palette: palette, maxWidth: descW, size: sz.descSize, weight: 400, color: 'muted',
      font: 'body', lineHeight: 1.45, letterSpacing: 0
    }).rows;
  }
  const descH = descRows.length * descLineH;
  const descTop = h - sz.padY - descH;
  const valueLineH = vs * 1.02;
  const valueBottom = descTop - (desc ? 8 : 0);
  const valueTop = valueBottom - valueLineH;
  const valueBaseline = valueTop + valueLineH * 0.5 + vs * 0.35;

  let vx = sz.padX;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if (prefix) {
    ctx.save();
    ctx.globalAlpha *= 0.88;
    ctx.font = affixFont;
    ctx.fillStyle = accent;
    setCanvasLetterSpacing(ctx, 0);
    ctx.fillText(prefix, vx, valueBaseline);
    ctx.restore();
    vx += wPrefix + gap;
  }
  ctx.save();
  ctx.font = numFont;
  ctx.fillStyle = accent;
  setCanvasLetterSpacing(ctx, lsNum);
  ctx.fillText(numText, vx, valueBaseline);
  ctx.restore();
  vx += wNum + gap;
  if (suffix) {
    ctx.save();
    ctx.globalAlpha *= 0.88;
    ctx.font = affixFont;
    ctx.fillStyle = accent;
    setCanvasLetterSpacing(ctx, 0);
    ctx.fillText(suffix, vx, valueBaseline);
    ctx.restore();
  }

  /* description */
  if (descRows.length) {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    descRows.forEach(function (row, ri) {
      let dx = sz.padX;
      const baseY = descTop + ri * descLineH + descLineH / 2 + sz.descSize * 0.33;
      row.runs.forEach(function (run) {
        ctx.font = run.style.font;
        ctx.fillStyle = run.style.color;
        setCanvasLetterSpacing(ctx, 0);
        ctx.fillText(run.text, dx, baseY);
        dx += run.w;
      });
    });
    ctx.restore();
  }

  /* sparkline */
  if (hasSpark) {
    const sw = w * 0.32, sh = h * 0.24;
    const sx = w - w * 0.07 - sw;
    const sy = h - h * 0.08 - sh;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(sw / 100, sh / 50);
    drawPrimitivesToCanvas(ctx, sparkGeometry(el.spark, 100, 50, el.color || 'accent'), palette);
    ctx.restore();
  }
  ctx.restore();
}

function drawChartToCanvas(ctx, el, palette) {
  const w = Number(el.w) || 0, h = Number(el.h) || 0;
  const radius = Number(el.radius) || 0;
  const bg = palette.token(el.bg || 'surface', '#ffffff');
  ctx.save();
  if (el.shadow) setCardShadow(ctx, palette, false);
  pathRoundRect(ctx, 0, 0, w, h, radius);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.restore();
  ctx.save();
  pathRoundRect(ctx, 0, 0, w, h, radius);
  ctx.clip();
  drawPrimitivesToCanvas(ctx, chartGeometry(el), palette);
  ctx.restore();
}

function drawCodeToCanvas(ctx, el, palette) {
  const w = Number(el.w) || 0, h = Number(el.h) || 0;
  const radius = Number(el.radius) || 0;
  const bg = palette.token('code-bg', '#15171c');
  ctx.save();
  if (el.shadow) setCardShadow(ctx, palette, false);
  pathRoundRect(ctx, 0, 0, w, h, radius);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.restore();

  ctx.save();
  pathRoundRect(ctx, 0, 0, w, h, radius);
  ctx.clip();
  const headH = 38;
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, headH - 0.5);
  ctx.lineTo(w, headH - 0.5);
  ctx.stroke();

  /* window dots */
  const dotColors = ['#ff5f57', '#febc2e', '#28c840'];
  const uiFont = palette.uiFont;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(20.5 + i * 15, 19, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = dotColors[i];
    ctx.fill();
  }

  /* language badge */
  const meta = LANG_META[el.language] || { label: 'CODE' };
  const badgeText = String(meta.label || 'CODE').toUpperCase();
  const badgeFont = fontString(700, 10, uiFont);
  const bw = measureTextWith(ctx, badgeText, badgeFont, 0.8);
  const badgeW = bw + 14, badgeH = 18;
  const badgeX = w - 16 - badgeW, badgeY = (headH - badgeH) / 2;
  pathRoundRect(ctx, badgeX, badgeY, badgeW, badgeH, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  ctx.font = badgeFont;
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  setCanvasLetterSpacing(ctx, 0.8);
  ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.5);

  /* title */
  const titleX = 67;
  const titleMaxW = Math.max(10, badgeX - 8 - titleX);
  ctx.font = fontString(600, 11.5, uiFont);
  ctx.fillStyle = 'rgba(255,255,255,0.52)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  setCanvasLetterSpacing(ctx, 0.23);
  ctx.fillText(truncateText(ctx, String(el.title || ''), titleMaxW - 2), titleX, 19.5);

  /* code body */
  const fs = Number(el.fontSize) || 15;
  const lineH = fs * 1.55;
  const mono = palette.font('mono');
  const lines = tokenizeCode(el.code, el.language);
  const showLn = el.showLineNumbers !== false;
  const bodyTop = headH + 12;
  const bodyLeft = 16;
  const lnW = 2.1 * fs;
  const codeX = bodyLeft + (showLn ? lnW + 14 : 0);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  setCanvasLetterSpacing(ctx, 0);
  for (let li = 0; li < lines.length; li++) {
    const lineTop = bodyTop + li * lineH;
    if (lineTop > h + 4) break;
    const baseY = lineTop + lineH / 2 + fs * 0.34;
    if (showLn) {
      ctx.font = fontString(400, fs, mono);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.textAlign = 'right';
      ctx.fillText(String(li + 1), bodyLeft + lnW, baseY);
      ctx.textAlign = 'left';
    }
    let x = codeX;
    const toks = lines[li] || [];
    for (let ti = 0; ti < toks.length; ti++) {
      const tk = toks[ti];
      const cls = tk.c || 'txt';
      const color = cls === 'txt' ? palette.tk('txt') : palette.tk(cls);
      ctx.font = (cls === 'com' ? 'italic ' : '') + '400 ' + fs + 'px ' + mono;
      ctx.fillStyle = color;
      ctx.fillText(tk.t, x, baseY);
      x += ctx.measureText(tk.t).width;
      if (x > w + 20) break;
    }
  }
  ctx.restore();
}

function drawShapeToCanvas(ctx, el, palette) {
  const w = Number(el.w) || 0, h = Number(el.h) || 0;
  let prims;
  if (el.shapeType === 'ring') prims = ringGeometry(el);
  else if (el.shapeType === 'line' || el.shapeType === 'connector') prims = lineGeometry(el);
  else prims = polyShapeGeometry(el);
  ctx.save();
  if (el.shadow) setCardShadow(ctx, palette, false);
  drawPrimitivesToCanvas(ctx, prims, palette);
  ctx.restore();
  if (el.label && el.shapeType !== 'ring' && el.shapeType !== 'line' && el.shapeType !== 'connector') {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    drawRichText(ctx, el.label, { x: 0, y: 0, w: w, h: h }, {
      palette: palette, padX: w * 0.11, padY: h * 0.09,
      size: Number(el.labelSize) || 20, weight: Number(el.labelWeight) || 600,
      color: el.labelColor || 'ink', font: 'body', lineHeight: 1.35, letterSpacing: 0,
      align: 'center', valign: 'middle'
    });
    ctx.restore();
  }
}

/* ---------------- Slide background & entry ---------------- */
function paintHeroBackground(ctx, theme, w, h) {
  if (theme === 'space') {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#080d1b');
    g.addColorStop(0.55, '#0a1226');
    g.addColorStop(1, '#070b17');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    let rg = ctx.createRadialGradient(w * 0.84, h * 0.16, 0, w * 0.84, h * 0.16, 560);
    rg.addColorStop(0, 'rgba(57,216,255,0.22)');
    rg.addColorStop(0.62, 'rgba(57,216,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
    rg = ctx.createRadialGradient(w * 0.08, h * 0.98, 0, w * 0.08, h * 0.98, 520);
    rg.addColorStop(0, 'rgba(148,136,255,0.24)');
    rg.addColorStop(0.62, 'rgba(148,136,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  const cols = theme === 'sand' ? ['#f4ecda', '#ecdfc6', '#e6d5b7'] : ['#f4f1e9', '#ece8dc', '#e3ded0'];
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, cols[0]);
  g.addColorStop(0.52, cols[1]);
  g.addColorStop(1, cols[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function paintSlideBackground(ctx, slide, palette) {
  const bg = slide.bg || 'paper';
  if (bg === 'hero') {
    paintHeroBackground(ctx, palette.theme, STAGE_W, STAGE_H);
    return;
  }
  ctx.fillStyle = palette.token(bg, '#f1eee6');
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
}

function renderSlideToCanvas(slide, scale) {
  const sc = Number(scale) || 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(STAGE_W * sc);
  canvas.height = Math.round(STAGE_H * sc);
  const ctx = canvas.getContext('2d');
  const palette = exportPalette();
  ctx.save();
  ctx.scale(sc, sc);
  paintSlideBackground(ctx, slide, palette);
  (slide.elements || []).forEach(function (el) {
    if (!el) return;
    const op = el.opacity === undefined ? 1 : Number(el.opacity);
    if (!(op > 0)) return;
    ctx.save();
    ctx.globalAlpha = U.clamp(op, 0, 1);
    ctx.translate(Number(el.x) || 0, Number(el.y) || 0);
    if (el.type === 'text') drawTextToCanvas(ctx, el, palette);
    else if (el.type === 'kpi') drawKpiToCanvas(ctx, el, palette);
    else if (el.type === 'chart') drawChartToCanvas(ctx, el, palette);
    else if (el.type === 'code') drawCodeToCanvas(ctx, el, palette);
    else if (el.type === 'shape') drawShapeToCanvas(ctx, el, palette);
    ctx.restore();
  });
  ctx.restore();
  return canvas;
}

function exportCurrentPNG() {
  flushPendingCommit();
  const slide = currentSlide();
  if (!slide) return;
  const canvas = renderSlideToCanvas(slide, 2);
  const idx = currentSlideIndex();
  const num = (idx + 1 < 10 ? '0' : '') + (idx + 1);
  const filename = safeFileName((S.deck.meta.title || 'slidecraft') + '-' + num, '.png');
  const finish = function (blob) {
    if (!blob) { showToast('PNG 导出失败', true); return; }
    downloadBlob(blob, filename);
    showToast('已导出 2560×1440 高清 PNG');
  };
  if (canvas.toBlob) {
    canvas.toBlob(finish, 'image/png');
  } else {
    try {
      const bin = atob(canvas.toDataURL('image/png').split(',')[1]);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      finish(new Blob([arr], { type: 'image/png' }));
    } catch (err) {
      showToast('PNG 导出失败', true);
    }
  }
}