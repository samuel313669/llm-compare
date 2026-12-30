"use strict";

/* ============================================================================
 * 5. AUDIO ENGINE (Pure Web Audio API procedural soundscape)
 * ============================================================================ */
const AudioEngine = {
  ctx: null,
  enabled: true,
  noiseBuf: null,
  brushGain: null,
  brushFilter: null,
  brushSrc: null,

  ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      const len = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.04 * white) / 1.04;
        lastOut = data[i];
        data[i] *= 2.8;
      }
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  },

  startBrush() {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuf) return;
    this.stopBrush();
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1100;
    filter.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
    this.brushSrc = src;
    this.brushFilter = filter;
    this.brushGain = gain;
  },

  modulateBrush(speed, pressure) {
    if (!this.ctx || !this.brushGain || !this.brushFilter) return;
    const now = this.ctx.currentTime;
    const vol = clamp((speed * 0.06 + pressure * 0.015), 0.002, 0.075);
    const freq = clamp(720 + speed * 850 + (1 - pressure) * 400, 620, 2900);
    this.brushGain.gain.setTargetAtTime(vol, now, 0.03);
    this.brushFilter.frequency.setTargetAtTime(freq, now, 0.04);
  },

  stopBrush() {
    if (!this.brushSrc) return;
    try {
      const now = this.ctx.currentTime;
      if (this.brushGain) this.brushGain.gain.setTargetAtTime(0.0001, now, 0.03);
      const src = this.brushSrc;
      setTimeout(() => { try { src.stop(); } catch (_) {} }, 90);
    } catch (_) {}
    this.brushSrc = null;
    this.brushGain = null;
    this.brushFilter = null;
  },

  playDip() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  },

  playStamp() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Wooden desk low thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.1);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
    // Dry seal paper tap
    if (this.noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = "bandpass";
      flt.frequency.value = 1400;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.09, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      src.connect(flt).connect(ng).connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.07);
    }
  },

  playTick() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(410, now + 0.045);
    gain.gain.setValueAtTime(0.03, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }
};

/* ============================================================================
 * 6. PROCEDURAL XUAN PAPER TEXTURE GENERATOR
 * ============================================================================ */
const PAPER_THEMES = {
  raw: {
    name: "生宣",
    base: "#f5efe2",
    edge: "#e7dcc5",
    fiber: "rgba(138, 121, 94, 0.11)",
    fiberLight: "rgba(255, 252, 244, 0.34)",
    laid: "rgba(140, 122, 92, 0.045)",
    gridColor: "rgba(184, 50, 39, 0.36)",
    bleed: 1.0,
    goldFlecks: false
  },
  gold: {
    name: "仿古洒金宣",
    base: "#efe0bf",
    edge: "#dbc393",
    fiber: "rgba(128, 98, 56, 0.14)",
    fiberLight: "rgba(255, 244, 210, 0.32)",
    laid: "rgba(126, 98, 52, 0.055)",
    gridColor: "rgba(164, 48, 32, 0.38)",
    bleed: 0.72,
    goldFlecks: true
  },
  celadon: {
    name: "淡青笺纸",
    base: "#e6eee8",
    edge: "#d1dfd5",
    fiber: "rgba(92, 114, 102, 0.12)",
    fiberLight: "rgba(248, 255, 250, 0.36)",
    laid: "rgba(88, 112, 98, 0.05)",
    gridColor: "rgba(76, 106, 96, 0.38)",
    bleed: 0.56,
    goldFlecks: false
  }
};

const PaperCache = new Map();
function generatePaperCanvas(themeKey, size) {
  const key = `${themeKey}:${size}`;
  if (PaperCache.has(key)) return PaperCache.get(key);
  const theme = PAPER_THEMES[themeKey] || PAPER_THEMES.raw;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const rng = mulberry32(hashString(`xuan-${themeKey}-paper`));

  // Base gradient wash
  const grad = ctx.createRadialGradient(size * 0.48, size * 0.46, size * 0.12, size * 0.5, size * 0.5, size * 0.78);
  grad.addColorStop(0, theme.base);
  grad.addColorStop(1, theme.edge);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle laid bamboo screen lines (帘纹)
  ctx.strokeStyle = theme.laid;
  ctx.lineWidth = 1;
  const step = Math.max(4, Math.round(size / 95));
  for (let y = 0; y < size; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(size, y + 0.5);
    ctx.stroke();
  }

  // Organic fine rice-paper speckle grain
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rng() - 0.5) * 14;
    d[i] = clamp(d[i] + n, 0, 255);
    d[i + 1] = clamp(d[i + 1] + n * 0.95, 0, 255);
    d[i + 2] = clamp(d[i + 2] + n * 0.85, 0, 255);
  }
  ctx.putImageData(img, 0, 0);

  // Long mulberry bark fibers (青檀皮纤维)
  const fiberCount = Math.round(size * 0.48);
  for (let i = 0; i < fiberCount; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 10 + rng() * 34;
    const ang = rng() * Math.PI * 2;
    const mx = x + Math.cos(ang) * len * 0.5 + (rng() - 0.5) * 10;
    const my = y + Math.sin(ang) * len * 0.5 + (rng() - 0.5) * 10;
    const ex = x + Math.cos(ang) * len;
    const ey = y + Math.sin(ang) * len;
    ctx.strokeStyle = i % 3 === 0 ? theme.fiberLight : theme.fiber;
    ctx.lineWidth = 0.4 + rng() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();
  }

  // Subtle tea-stain clouds
  for (let i = 0; i < 6; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const r = size * (0.12 + rng() * 0.22);
    const sg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    sg.addColorStop(0, themeKey === "celadon" ? "rgba(116,142,126,0.035)" : "rgba(156,120,72,0.035)");
    sg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, size, size);
  }

  // Antique gold leaf flecks for 洒金宣
  if (theme.goldFlecks) {
    for (let i = 0; i < 95; i++) {
      const gx = rng() * size;
      const gy = rng() * size;
      const gw = 1.5 + rng() * 7;
      const gh = 1.2 + rng() * 5.5;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(rng() * Math.PI);
      const gg = ctx.createLinearGradient(-gw, -gh, gw, gh);
      gg.addColorStop(0, "rgba(218, 178, 86, 0.58)");
      gg.addColorStop(0.5, "rgba(246, 222, 144, 0.72)");
      gg.addColorStop(1, "rgba(166, 124, 46, 0.46)");
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.moveTo(-gw * 0.5, -gh * 0.3);
      ctx.lineTo(gw * 0.5, -gh * 0.45);
      ctx.lineTo(gw * 0.38, gh * 0.5);
      ctx.lineTo(-gw * 0.42, gh * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  PaperCache.set(key, c);
  return c;
}

function paintBackdropPaper() {
  const bg = document.getElementById("bg-paper-texture");
  const w = Math.max(window.innerWidth, 320);
  const h = Math.max(window.innerHeight, 320);
  bg.width = w;
  bg.height = h;
  const ctx = bg.getContext("2d");
  const tile = generatePaperCanvas("raw", 320);
  const pat = ctx.createPattern(tile, "repeat");
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, w, h);
}

/* ============================================================================
 * 7. SEAL CARVING ENGINE (朱文阳刻 / 白文阴刻 + 残石崩口质感)
 * ============================================================================ */
function drawSeal(ctx, opts) {
  const text = (opts.text || "墨韵").trim().slice(0, 4) || "墨";
  const style = opts.style || "bai"; // "zhu" (yang) or "bai" (yin)
  const size = opts.size || 120;
  const wear = clamp(opts.wear ?? 0.48, 0, 1);
  const rng = mulberry32(hashString(`${text}|${style}|${Math.round(wear * 100)}|${opts.seed || 7}`));

  const off = document.createElement("canvas");
  off.width = size;
  off.height = size;
  const o = off.getContext("2d");

  const pad = size * 0.05;
  const inner = size - pad * 2;
  const rad = size * 0.06;
  const sealRed = "#b82c21";
  const chars = Array.from(text);

  function roundedRectPath(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  // Slight organic carved edge wobble
  function drawLayout(c, fillStyle) {
    c.fillStyle = fillStyle;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const fontFamily = `"Noto Serif CJK SC", "Songti SC", "STSong", "FangSong", serif`;
    if (chars.length === 1) {
      c.font = `700 ${Math.round(inner * 0.68)}px ${fontFamily}`;
      c.save();
      c.translate(size / 2, size / 2 + inner * 0.02);
      c.scale(0.92, 1.08);
      c.fillText(chars[0], 0, 0);
      c.restore();
    } else if (chars.length === 2) {
      c.font = `700 ${Math.round(inner * 0.42)}px ${fontFamily}`;
      // Right-to-left vertical reading order or top-bottom
      c.save();
      c.translate(size / 2, pad + inner * 0.29);
      c.scale(1.06, 0.94);
      c.fillText(chars[0], 0, 0);
      c.restore();
      c.save();
      c.translate(size / 2, pad + inner * 0.72);
      c.scale(1.06, 0.94);
      c.fillText(chars[1], 0, 0);
      c.restore();
    } else if (chars.length === 3) {
      c.font = `700 ${Math.round(inner * 0.36)}px ${fontFamily}`;
      // Traditional: right column 2 chars, left column 1 tall char
      c.fillText(chars[0], pad + inner * 0.70, pad + inner * 0.29);
      c.fillText(chars[1], pad + inner * 0.70, pad + inner * 0.72);
      c.save();
      c.translate(pad + inner * 0.29, size / 2 + 2);
      c.scale(0.95, 1.32);
      c.fillText(chars[2], 0, 0);
      c.restore();
    } else {
      c.font = `700 ${Math.round(inner * 0.36)}px ${fontFamily}`;
      // Traditional 2x2: top-right, bottom-right, top-left, bottom-left
      c.fillText(chars[0], pad + inner * 0.71, pad + inner * 0.30);
      c.fillText(chars[1], pad + inner * 0.71, pad + inner * 0.72);
      c.fillText(chars[2], pad + inner * 0.29, pad + inner * 0.30);
      c.fillText(chars[3], pad + inner * 0.29, pad + inner * 0.72);
    }
  }

  if (style === "bai") {
    // Solid vermilion block with carved negative white glyphs
    roundedRectPath(o, pad, pad, inner, inner, rad);
    o.fillStyle = sealRed;
    o.fill();

    // Subtle thin recessed inner groove
    o.globalCompositeOperation = "destination-out";
    drawLayout(o, "#000");
    o.globalCompositeOperation = "source-over";
  } else {
    // Zhuwen (朱文 阳刻): red frame + red carved glyphs
    roundedRectPath(o, pad, pad, inner, inner, rad);
    o.strokeStyle = sealRed;
    o.lineWidth = Math.max(3, size * 0.068);
    o.stroke();
    drawLayout(o, sealRed);
  }

  // Procedural weathered stone chips (残石崩口) along border & micro cinnabar grain
  if (wear > 0.01) {
    o.globalCompositeOperation = "destination-out";
    const chipCount = Math.round(wear * 24);
    for (let i = 0; i < chipCount; i++) {
      const side = Math.floor(rng() * 4);
      let cx = 0, cy = 0;
      if (side === 0) { cx = pad + rng() * inner; cy = pad + rng() * size * 0.04; }
      else if (side === 1) { cx = pad + rng() * inner; cy = size - pad - rng() * size * 0.04; }
      else if (side === 2) { cx = pad + rng() * size * 0.04; cy = pad + rng() * inner; }
      else { cx = size - pad - rng() * size * 0.04; cy = pad + rng() * inner; }
      const r = size * (0.014 + rng() * 0.036 * wear);
      o.beginPath();
      o.moveTo(cx, cy);
      const pts = 5;
      for (let p = 0; p < pts; p++) {
        const a = (p / pts) * Math.PI * 2 + rng() * 0.6;
        const rr = r * (0.5 + rng() * 0.7);
        o.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      o.closePath();
      o.fill();
    }

    // Fine cinnabar dry-ink stippling specks
    const specks = Math.round(wear * size * 2.1);
    for (let i = 0; i < specks; i++) {
      const sx = pad + rng() * inner;
      const sy = pad + rng() * inner;
      const sr = 0.6 + rng() * (size * 0.016);
      o.beginPath();
      o.arc(sx, sy, sr, 0, Math.PI * 2);
      o.fillStyle = `rgba(0,0,0,${0.35 + rng() * 0.65})`;
      o.fill();
    }
    o.globalCompositeOperation = "source-over";
  }

  ctx.save();
  ctx.drawImage(off, 0, 0);
  ctx.restore();
}

/* ============================================================================
 * 8. PHYSICAL CALLIGRAPHY BRUSH ENGINE (Velocity/Pressure, Feibai, Wet Bleed)
 * ============================================================================ */
const BRUSH_PRESETS = {
  wolf: {
    name: "狼毫",
    bristles: 18,
    stiffness: 0.72,
    widthMul: 0.86,
    feibaiThreshold: 0.54,
    bleedMul: 0.68,
    taper: 0.9
  },
  mixed: {
    name: "兼毫",
    bristles: 22,
    stiffness: 0.5,
    widthMul: 1.0,
    feibaiThreshold: 0.64,
    bleedMul: 1.0,
    taper: 0.74
  },
  goat: {
    name: "羊毫",
    bristles: 28,
    stiffness: 0.3,
    widthMul: 1.24,
    feibaiThreshold: 0.78,
    bleedMul: 1.38,
    taper: 0.56
  }
};

function inkDensityLabel(val) {
  if (val >= 90) return `焦墨 ${val}%`;
  if (val >= 70) return `浓墨 ${val}%`;
  if (val >= 45) return `重墨 ${val}%`;
  return `淡墨 ${val}%`;
}

function inkColorRGBA(densityPct, alpha) {
  const d = densityPct / 100;
  // Dense pine-soot = rich warm jet black; dilute = translucent smoky gray
  const r = Math.round(lerp(66, 16, d));
  const g = Math.round(lerp(64, 15, d));
  const b = Math.round(lerp(60, 14, d));
  const a = clamp(alpha * lerp(0.55, 0.98, d), 0.03, 0.99);
  return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

/* ============================================================================
 * 9. APPLICATION STATE
 * ============================================================================ */
const state = {
  view: "evolution",
  charId: 1, // Default hero: 水
  filterCat: "全部",
  filterDiff: "全部",
  searchQuery: "",
  morphT: 0, // 0..500
  isPlaying: false,
  playDir: 1,
  highlightParts: false,
  showSkeleton: false,

  // Studio
  tplEra: "regular",
  tplStyle: "red",
  tplOpacity: 0.32,
  brushType: "mixed",
  brushSize: 26,
  inkDensity: 78,
  inkLevel: 96,
  autoDip: true,
  paperTheme: "raw",
  gridType: "mi",
  showColophon: true,
  colophonText: "临池学书 · 静心养气",
  lunarDate: getGanzhiYear(),

  // Strokes & history (normalized coords 0..1 for clean resize + 2x export!)
  strokes: [],
  redoStack: [],
  activeStroke: null,

  // Seals
  stampMode: false,
  sealText: "墨韵",
  sealStyle: "bai",
  sealSize: 54,
  sealWear: 48,
  stamps: [], // [{text, style, nx, ny, sizeRatio, angle, seed}]

  // Stroke-order guide animation
  guidePlaying: false,
  guideStep: -1,
  guideProgress: 0
};

function currentChar() {
  return CHAR_DB.find(c => c.id === state.charId) || CHAR_DB[0];
}

/* ============================================================================
 * 10. DOM BINDING & EVOLUTION THEATRE RENDERING
 * ============================================================================ */
const dom = {};

function syncSliderVars(el) {
  if (!el) return;
  el.style.setProperty("--attr-min", el.min || 0);
  el.style.setProperty("--attr-max", el.max || 100);
  el.style.setProperty("--control-value", el.value);
}

function renderLexicon() {
  const q = state.searchQuery.trim().toLowerCase();
  const list = CHAR_DB.filter(c => {
    if (state.filterCat !== "全部" && c.category !== state.filterCat) return false;
    if (state.filterDiff !== "全部" && c.difficulty !== state.filterDiff) return false;
    if (q) {
      const hay = `${c.char} ${c.pinyin} ${c.gloss} ${c.category} ${c.related.join("")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  dom.lexiconCount.textContent = `${list.length} / ${CHAR_DB.length} 字`;
  dom.charGrid.innerHTML = "";
  if (list.length === 0) {
    dom.charGrid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--ink-muted);padding:18px 8px;font-size:12px;">未检索到匹配字例</div>`;
    return;
  }
  const frag = document.createDocumentFragment();
  for (const ch of list) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `char-tile${ch.id === state.charId ? " active" : ""}`;
    btn.dataset.id = ch.id;
    btn.setAttribute("aria-label", `${ch.char} (${ch.pinyin}) ${ch.category}`);
    btn.innerHTML = `
      <span class="char-tile-glyph">${ch.char}</span>
      <span class="char-tile-meta"><span class="cat-dot" data-cat="${ch.category}"></span>${ch.pinyin}</span>
    `;
    btn.addEventListener("click", () => selectChar(ch.id));
    frag.appendChild(btn);
  }
  dom.charGrid.appendChild(frag);
}

function renderMorphBackdrop(eraIndex) {
  let html = "";
  if (eraIndex < 0.8) {
    // Subtle Oracle Bone crack lines (兆纹)
    const op = (1 - eraIndex / 0.8) * 0.22;
    html = `
      <g stroke="#8e7750" stroke-width="0.9" fill="none" stroke-opacity="${op.toFixed(2)}">
        <path d="M 18 28 L 54 64 L 46 112 L 22 146"/>
        <path d="M 54 64 L 78 58"/>
        <path d="M 176 42 L 152 88 L 164 148"/>
        <path d="M 152 88 L 136 96"/>
      </g>`;
  } else if (eraIndex < 1.8) {
    // Bronze vessel medallion subtle ring
    const op = (1 - Math.abs(eraIndex - 1) / 0.8) * 0.18;
    html = `<circle cx="100" cy="100" r="88" fill="none" stroke="#6d644f" stroke-width="1" stroke-dasharray="3 4" stroke-opacity="${op.toFixed(2)}"/>
            <circle cx="100" cy="100" r="82" fill="none" stroke="#6d644f" stroke-width="0.7" stroke-opacity="${(op * 0.8).toFixed(2)}"/>`;
  } else if (eraIndex >= 2.6) {
    // Faint scholar rice-grid crosshair
    const op = clamp((eraIndex - 2.6) * 0.16, 0, 0.22);
    html = `
      <g stroke="#b83227" stroke-width="0.7" stroke-opacity="${op.toFixed(2)}" fill="none">
        <rect x="16" y="16" width="168" height="168" stroke-dasharray="none"/>
        <line x1="100" y1="16" x2="100" y2="184" stroke-dasharray="3 3"/>
        <line x1="16" y1="100" x2="184" y2="100" stroke-dasharray="3 3"/>
        <line x1="16" y1="16" x2="184" y2="184" stroke-dasharray="3 4" stroke-opacity="${(op * 0.65).toFixed(2)}"/>
        <line x1="184" y1="16" x2="16" y2="184" stroke-dasharray="3 4" stroke-opacity="${(op * 0.65).toFixed(2)}"/>
      </g>`;
  }
  dom.morphBackdrop.innerHTML = html;
}

function renderMorphStage() {
  const ch = currentChar();
  const { strokes, eraFloat } = getMorphedStrokes(ch, state.morphT);
  const nearestIdx = Math.round(eraFloat);
  const i0 = Math.floor(eraFloat);
  const i1 = Math.min(5, i0 + 1);
  const frac = eraFloat - i0;
  const era = ERAS[nearestIdx];
  const inkHex = blendHex(ERAS[i0].strokeColor, ERAS[i1].strokeColor, frac);

  dom.stagePlate.dataset.eraTheme = era.key;
  dom.eraName.textContent = era.label;
  dom.eraDynasty.textContent = era.dynasty;
  dom.eraNote.textContent = era.note;
  dom.stageCornerStamp.textContent = ch.char;
  dom.stageMorphPct.textContent = era.yearText;
  const activeCount = strokes.filter(s => s.w > 0.15).length;
  dom.stageStrokeStat.textContent = `重采样矢量 · ${activeCount} 画`;

  renderMorphBackdrop(eraFloat);

  // Subtle Running-script ligature threads (牵丝) fade in as eraFloat approaches 5
  const ligOp = smoothstep(4.15, 4.95, eraFloat);
  let ligHtml = "";
  if (ligOp > 0.01) {
    for (let i = 0; i < strokes.length - 1; i++) {
      if (strokes[i].w < 0.2 || strokes[i + 1].w < 0.2) continue;
      const pEnd = strokes[i].pts[RESAMPLE_N - 1];
      const pStart = strokes[i + 1].pts[0];
      const dist = Math.hypot(pEnd[0] - pStart[0], pEnd[1] - pStart[1]);
      if (dist < 105 && dist > 6) {
        const mx = (pEnd[0] + pStart[0]) / 2 + (i % 2 === 0 ? 4 : -4);
        const my = (pEnd[1] + pStart[1]) / 2 + 2;
        ligHtml += `<path d="M ${pEnd[0].toFixed(1)} ${pEnd[1].toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${pStart[0].toFixed(1)} ${pStart[1].toFixed(1)}" fill="none" stroke="${inkHex}" stroke-width="1.35" stroke-opacity="${(ligOp * 0.36).toFixed(2)}" stroke-linecap="round"/>`;
      }
    }
  }
  dom.morphLigatures.innerHTML = ligHtml;

  // Render calligraphic ribbon paths
  let pathsHtml = "";
  let skelHtml = "";
  for (let i = 0; i < strokes.length; i++) {
    const st = strokes[i];
    if (st.w < 0.04) continue;
    const d = buildRibbonPath(st.pts, eraFloat, st.type, st.w);
    if (!d) continue;
    const fill = roleColor(st.role, inkHex, state.highlightParts);
    const alpha = clamp(st.w < 0.45 ? st.w / 0.45 : 1, 0, 1);
    pathsHtml += `<path d="${d}" fill="${fill}" fill-opacity="${alpha.toFixed(2)}"/>`;
    if (state.showSkeleton) {
      const poly = st.pts.map((p, idx) => `${idx === 0 ? "M" : "L"} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
      skelHtml += `<path d="${poly}" fill="none" stroke="#b83227" stroke-width="1" stroke-dasharray="2.5 2"/>`;
      skelHtml += `<circle cx="${st.pts[0][0].toFixed(1)}" cy="${st.pts[0][1].toFixed(1)}" r="2.6" fill="#fff" stroke="#b83227" stroke-width="1.1"/>`;
      skelHtml += `<circle cx="${st.pts[st.pts.length - 1][0].toFixed(1)}" cy="${st.pts[st.pts.length - 1][1].toFixed(1)}" r="2.1" fill="#3c6a61"/>`;
    }
  }
  dom.morphStrokes.innerHTML = pathsHtml;
  dom.morphSkeleton.innerHTML = skelHtml;

  // Update tick buttons & era comparison strip highlight
  document.querySelectorAll("#timeline-ticks .tick-btn").forEach((btn, idx) => {
    btn.classList.toggle("active", idx === nearestIdx);
  });
  document.querySelectorAll("#era-strip .era-thumb").forEach((btn, idx) => {
    btn.classList.toggle("active", idx === nearestIdx);
  });
}

function renderEraStrip() {
  const ch = currentChar();
  dom.eraStrip.innerHTML = "";
  const nearestIdx = Math.round(state.morphT / 100);
  ERAS.forEach((era, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `era-thumb${idx === nearestIdx ? " active" : ""}`;
    btn.dataset.eraIdx = idx;
    btn.setAttribute("aria-label", `切换至${ch.char}的${era.label}`);
    btn.innerHTML = `
      <svg class="era-thumb-svg" viewBox="0 0 200 200" aria-hidden="true">${renderEraSvgMarkup(ch, idx)}</svg>
      <span class="era-thumb-label">${era.short}</span>
      <span class="era-thumb-yr">${era.shortYear}</span>
    `;
    btn.addEventListener("click", () => {
      AudioEngine.playTick();
      animateMorphTo(idx * 100);
    });
    dom.eraStrip.appendChild(btn);
  });
}

function renderEtymologyCard() {
  const ch = currentChar();
  dom.etymId.textContent = `NO. ${String(ch.id).padStart(2, "0")}`;
  dom.etymChar.textContent = ch.char;
  dom.etymPinyin.textContent = ch.pinyin;
  dom.etymGloss.textContent = ch.gloss;
  dom.etymCat.textContent = ch.category;
  dom.etymCat.dataset.cat = ch.category;
  dom.etymDiff.textContent = ch.difficulty;
  const regStrokes = ch.eras.regular.filter(s => s.w > 0.15).length;
  dom.etymStrokes.textContent = `${regStrokes} 画`;
  dom.headerCharBadge.textContent = ch.char;

  dom.etymParts.innerHTML = ch.parts.map(p =>
    `<span class="part-pill" data-role="${p.role}"><b>${p.glyph}</b><span style="opacity:.75;font-size:10px;">${p.desc}</span></span>`
  ).join("");
  dom.etymStory.textContent = ch.story;
  dom.etymSenses.innerHTML = ch.senses.map((s, idx) =>
    `<span class="sense-node">${s}</span>${idx < ch.senses.length - 1 ? `<span class="sense-arrow">→</span>` : ""}`
  ).join("");
  dom.etymQuote.textContent = ch.quote;

  dom.etymRelated.innerHTML = "";
  for (const r of ch.related) {
    const match = CHAR_DB.find(item => item.char === r);
    const btn = document.createElement(match ? "button" : "span");
    btn.className = `related-chip${match ? " clickable" : ""}`;
    btn.textContent = r;
    if (match) {
      btn.type = "button";
      btn.title = `切换至「${r}」字演变`;
      btn.addEventListener("click", () => selectChar(match.id));
    }
    dom.etymRelated.appendChild(btn);
  }
}

let morphAnimId = null;
function animateMorphTo(targetT) {
  stopPlay();
  cancelAnimationFrame(morphAnimId);
  const startT = state.morphT;
  const diff = targetT - startT;
  if (Math.abs(diff) < 1) {
    state.morphT = targetT;
    dom.eraSlider.value = Math.round(targetT);
    syncSliderVars(dom.eraSlider);
    renderMorphStage();
    return;
  }
  const dur = Math.min(580, 220 + Math.abs(diff) * 0.9);
  const t0 = performance.now();
  function step(now) {
    const p = clamp((now - t0) / dur, 0, 1);
    const e = 1 - Math.pow(1 - p, 3);
    state.morphT = startT + diff * e;
    dom.eraSlider.value = Math.round(state.morphT);
    syncSliderVars(dom.eraSlider);
    renderMorphStage();
    if (p < 1) morphAnimId = requestAnimationFrame(step);
  }
  morphAnimId = requestAnimationFrame(step);
}

let playRafId = null;
let lastPlayTs = 0;
function stopPlay() {
  state.isPlaying = false;
  cancelAnimationFrame(playRafId);
  if (dom.btnPlay) {
    dom.btnPlay.textContent = "▶";
    dom.btnPlay.setAttribute("aria-label", "播放演变动画");
  }
}

function togglePlay() {
  if (state.isPlaying) {
    stopPlay();
    return;
  }
  cancelAnimationFrame(morphAnimId);
  if (state.morphT >= 498) state.morphT = 0;
  state.isPlaying = true;
  dom.btnPlay.textContent = "❚❚";
  dom.btnPlay.setAttribute("aria-label", "暂停演变动画");
  lastPlayTs = performance.now();
  function tick(now) {
    if (!state.isPlaying) return;
    const dt = Math.min(50, now - lastPlayTs);
    lastPlayTs = now;
    state.morphT += dt * 0.082; // ~6.1 seconds across 3200 years!
    if (state.morphT >= 500) {
      state.morphT = 500;
      dom.eraSlider.value = 500;
      syncSliderVars(dom.eraSlider);
      renderMorphStage();
      stopPlay();
      return;
    }
    dom.eraSlider.value = Math.round(state.morphT);
    syncSliderVars(dom.eraSlider);
    renderMorphStage();
    playRafId = requestAnimationFrame(tick);
  }
  playRafId = requestAnimationFrame(tick);
}

function selectChar(id) {
  state.charId = id;
  dom.studioCharSelect.value = String(id);
  document.querySelectorAll("#char-grid .char-tile").forEach(el => {
    el.classList.toggle("active", Number(el.dataset.id) === id);
  });
  renderEraStrip();
  renderMorphStage();
  renderEtymologyCard();
  if (state.view === "studio") {
    stopGuide();
    renderGridAndTemplate();
    updateScore();
  }
  AudioEngine.playTick();
}

function switchView(viewKey) {
  state.view = viewKey;
  document.querySelectorAll(".mode-tab").forEach(btn => {
    const active = btn.dataset.view === viewKey;
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
  document.getElementById("view-evolution").classList.toggle("active", viewKey === "evolution");
  document.getElementById("view-studio").classList.toggle("active", viewKey === "studio");
  if (viewKey === "evolution") {
    renderMorphStage();
  } else {
    stopPlay();
    resizeStudioCanvases();
    renderSealPreview();
    updateScore();
  }
}

function loadCharToStudio(eraKey) {
  state.tplEra = eraKey === "seal" ? "seal" : "regular";
  dom.btnTplRegular.classList.toggle("active", state.tplEra === "regular");
  dom.btnTplSeal.classList.toggle("active", state.tplEra === "seal");
  dom.studioCharSelect.value = String(state.charId);
  switchView("studio");
  renderGridAndTemplate();
  showToast(`已将「${currentChar().char}」${state.tplEra === "seal" ? "小篆" : "楷书"}范字载入临摹台`);
}

/* ============================================================================
 * 11. STUDIO CANVAS SYSTEM (High-DPI aligned layers)
 * ============================================================================ */
let studioLogicalSize = 520;
let studioDpr = 1;
const wetAnims = []; // active capillary ink spread halos
let wetRafId = null;

function resizeStudioCanvases() {
  const mount = dom.paperMount;
  const rect = mount.getBoundingClientRect();
  const sz = Math.max(240, Math.round(rect.width || 480));
  studioLogicalSize = sz;
  studioDpr = clamp(window.devicePixelRatio || 1, 1, 2.5);

  const ids = ["canvas-paper", "canvas-grid", "canvas-ink", "canvas-wet", "canvas-guide", "canvas-stamps"];
  for (const id of ids) {
    const cv = document.getElementById(id);
    cv.width = Math.round(sz * studioDpr);
    cv.height = Math.round(sz * studioDpr);
  }
  renderPaperLayer();
  renderGridAndTemplate();
  redrawAllStrokes();
  redrawAllStamps();
  updateStampGhost();
}

function renderPaperLayer() {
  const cv = dom.canvasPaper;
  const ctx = cv.getContext("2d");
  const tex = generatePaperCanvas(state.paperTheme, Math.min(cv.width, 1024));
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.drawImage(tex, 0, 0, cv.width, cv.height);
}

function drawGridOnCtx(ctx, size, gridType, paperTheme) {
  if (gridType === "none") return;
  const theme = PAPER_THEMES[paperTheme] || PAPER_THEMES.raw;
  const pad = size * 0.065;
  const inner = size - pad * 2;
  ctx.save();
  ctx.strokeStyle = theme.gridColor;
  ctx.lineWidth = Math.max(1.2, size * 0.0028);
  ctx.strokeRect(pad, pad, inner, inner);

  // Subtle double outer frame
  ctx.lineWidth = Math.max(0.7, size * 0.0014);
  ctx.strokeRect(pad - size * 0.01, pad - size * 0.01, inner + size * 0.02, inner + size * 0.02);

  ctx.setLineDash([size * 0.012, size * 0.01]);
  ctx.lineWidth = Math.max(0.8, size * 0.0018);

  if (gridType === "mi") {
    ctx.beginPath();
    ctx.moveTo(pad + inner / 2, pad); ctx.lineTo(pad + inner / 2, pad + inner);
    ctx.moveTo(pad, pad + inner / 2); ctx.lineTo(pad + inner, pad + inner / 2);
    ctx.moveTo(pad, pad); ctx.lineTo(pad + inner, pad + inner);
    ctx.moveTo(pad + inner, pad); ctx.lineTo(pad, pad + inner);
    ctx.stroke();
  } else if (gridType === "jiu") {
    for (let k = 1; k <= 2; k++) {
      ctx.beginPath();
      ctx.moveTo(pad + (inner * k) / 3, pad); ctx.lineTo(pad + (inner * k) / 3, pad + inner);
      ctx.moveTo(pad, pad + (inner * k) / 3); ctx.lineTo(pad + inner, pad + (inner * k) / 3);
      ctx.stroke();
    }
  } else if (gridType === "hui") {
    ctx.beginPath();
    ctx.moveTo(pad + inner / 2, pad); ctx.lineTo(pad + inner / 2, pad + inner);
    ctx.moveTo(pad, pad + inner / 2); ctx.lineTo(pad + inner, pad + inner / 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const ix = inner * 0.22;
    const iy = inner * 0.19;
    ctx.strokeRect(pad + ix, pad + iy, inner - ix * 2, inner - iy * 2);
  }
  ctx.restore();
}

function drawTemplateGlyphOnCtx(ctx, size, ch, eraKey, colorStyle, opacity) {
  if (opacity <= 0.005) return;
  const data = getResampledChar(ch);
  const eraIdx = eraKey === "seal" ? 2 : 4;
  const strokes = data[eraKey];
  const color = colorStyle === "red"
    ? `rgba(196, 62, 50, ${opacity.toFixed(3)})`
    : `rgba(88, 86, 82, ${opacity.toFixed(3)})`;

  const pad = size * 0.095;
  const scale = (size - pad * 2) / 200;

  ctx.save();
  ctx.translate(pad, pad);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  for (const st of strokes) {
    if (st.w < 0.08) continue;
    const d = buildRibbonPath(st.pts, eraIdx, st.type, st.w);
    if (!d) continue;
    const p2d = new Path2D(d);
    ctx.fill(p2d);
  }
  ctx.restore();
}

function renderGridAndTemplate() {
  const cv = dom.canvasGrid;
  const ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, cv.width, cv.height);
  drawGridOnCtx(ctx, cv.width, state.gridType, state.paperTheme);
  drawTemplateGlyphOnCtx(ctx, cv.width, currentChar(), state.tplEra, state.tplStyle, state.tplOpacity);
}

/* ---------------- PHYSICAL MULTI-BRISTLE BRUSH RENDERER ---------------- */
function drawStrokeSegment(ctx, size, stroke, segIdx) {
  const pt = stroke.points[segIdx];
  const preset = BRUSH_PRESETS[stroke.brush] || BRUSH_PRESETS.mixed;
  const rng = mulberry32(stroke.seed + segIdx * 131);

  const px = pt.nx * size;
  const py = pt.ny * size;
  const radius = pt.r * size;
  const alpha = pt.alpha;

  if (segIdx === 0) {
    // Initial angled brush press landing (起笔顿锋)
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.PI * -0.24);
    ctx.fillStyle = inkColorRGBA(stroke.density, alpha * 0.94);
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 1.18, radius * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const prev = stroke.points[segIdx - 1];
  const x0 = prev.nx * size;
  const y0 = prev.ny * size;
  const r0 = prev.r * size;
  const dist = Math.hypot(px - x0, py - y0);
  const steps = Math.max(1, Math.ceil(dist / Math.max(1.2, radius * 0.22)));

  // Calculate stroke angle normal for bristle fan
  const dx = px - x0;
  const dy = py - y0;
  const dLen = Math.hypot(dx, dy) || 1;
  const nx = -dy / dLen;
  const ny = dx / dLen;

  // Feibai (飞白) dryness factor: high speed OR low ink reservoir tears bristle gaps!
  const speedNorm = clamp(pt.speed / 1.15, 0, 1.5);
  const inkDryness = clamp((0.76 - pt.ink) / 0.62, 0, 1);
  const feibai = clamp(
    Math.max(0, speedNorm - preset.feibaiThreshold * 0.48) * 0.92 + inkDryness * 1.12,
    0,
    1
  );

  // Core wet ink body (recedes sharply on feibai so paper fibers peek through!)
  const coreAlpha = alpha * Math.pow(1 - feibai, 1.35);
  if (coreAlpha > 0.14) {
    ctx.fillStyle = inkColorRGBA(stroke.density, coreAlpha);
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const cx = lerp(x0, px, f);
      const cy = lerp(y0, py, f);
      const cr = lerp(r0, radius, f) * (1 - feibai * 0.42);
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(0.8, cr), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Individual bristle filaments (multi-bristle streaks = authentic dry-brush 飞白!)
  const bristles = preset.bristles;
  for (let b = 0; b < bristles; b++) {
    const lane = (b / (bristles - 1) - 0.5) * 2; // -1..1 across brush tip
    const laneAbs = Math.abs(lane);
    // Deterministic per-bristle dryness bias creates coherent continuous streaks rather than random confetti
    const laneBias = Math.sin(stroke.seed * 0.01 + b * 2.17) * 0.5 + 0.5;
    const dryCut = feibai * (0.38 + laneAbs * 0.52 + laneBias * 0.42);
    if (feibai > 0.28 && dryCut > 0.72 && rng() < 0.78) continue;

    // Slight sinusoidal bristle drag wobble
    const offScale = lane * 0.96 + (rng() - 0.5) * 0.12;
    const bw = Math.max(0.65, (radius * 2.15) / bristles * lerp(1.55, 0.72, feibai) * (1 - laneAbs * 0.24));
    const ba = alpha * lerp(0.86, 0.58 + (1 - laneAbs) * 0.34, feibai);

    ctx.strokeStyle = inkColorRGBA(stroke.density, ba);
    ctx.lineWidth = bw;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x0 + nx * offScale * r0, y0 + ny * offScale * r0);
    ctx.lineTo(px + nx * offScale * radius, py + ny * offScale * radius);
    ctx.stroke();
  }
}

function redrawAllStrokes() {
  const cv = dom.canvasInk;
  const ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, cv.width, cv.height);
  for (const st of state.strokes) {
    for (let i = 0; i < st.points.length; i++) {
      drawStrokeSegment(ctx, cv.width, st, i);
    }
    if (st.tailBleed && st.tailBleed.length) {
      drawDriedBleeds(ctx, cv.width, st);
    }
  }
}

function drawDriedBleeds(ctx, size, stroke) {
  const theme = PAPER_THEMES[state.paperTheme] || PAPER_THEMES.raw;
  const preset = BRUSH_PRESETS[stroke.brush] || BRUSH_PRESETS.mixed;
  const densityFactor = (100 - stroke.density) / 80;
  const spreadMul = theme.bleed * preset.bleedMul * (0.45 + densityFactor * 0.85);
  for (const bl of stroke.tailBleed) {
    const r = bl.r * size * (1 + spreadMul * 0.58);
    const g = ctx.createRadialGradient(bl.nx * size, bl.ny * size, bl.r * size * 0.25, bl.nx * size, bl.ny * size, r);
    g.addColorStop(0, inkColorRGBA(stroke.density, 0.08 * spreadMul));
    g.addColorStop(0.65, inkColorRGBA(stroke.density, 0.04 * spreadMul));
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bl.nx * size, bl.ny * size, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function spawnWetBleed(nx, ny, rNorm, density, brush) {
  const theme = PAPER_THEMES[state.paperTheme] || PAPER_THEMES.raw;
  const preset = BRUSH_PRESETS[brush] || BRUSH_PRESETS.mixed;
  const dil = (100 - density) / 80;
  const strength = theme.bleed * preset.bleedMul * (0.4 + dil * 0.9);
  if (strength < 0.15) return;
  wetAnims.push({
    nx, ny, rNorm, density,
    strength,
    born: performance.now(),
    dur: 650 + strength * 420
  });
  if (!wetRafId) wetRafId = requestAnimationFrame(tickWetBleeds);
}

function tickWetBleeds(now) {
  const cv = dom.canvasWet;
  const ctx = cv.getContext("2d");
  const size = cv.width;
  ctx.clearRect(0, 0, size, size);

  for (let i = wetAnims.length - 1; i >= 0; i--) {
    const a = wetAnims[i];
    const p = (now - a.born) / a.dur;
    if (p >= 1) {
      wetAnims.splice(i, 1);
      continue;
    }
    const grow = 1 + (1 - Math.pow(1 - p, 2.2)) * (0.42 * a.strength);
    const fade = (1 - p) * 0.16 * a.strength;
    const rr = a.rNorm * size * grow;
    const gr = ctx.createRadialGradient(a.nx * size, a.ny * size, a.rNorm * size * 0.2, a.nx * size, a.ny * size, rr);
    gr.addColorStop(0, inkColorRGBA(a.density, fade));
    gr.addColorStop(0.7, inkColorRGBA(a.density, fade * 0.45));
    gr.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(a.nx * size, a.ny * size, rr, 0, Math.PI * 2);
    ctx.fill();
  }

  if (wetAnims.length > 0) {
    wetRafId = requestAnimationFrame(tickWetBleeds);
  } else {
    wetRafId = null;
  }
}

/* ---------------- INKSTONE UI & DIPPING ---------------- */
function updateInkstoneUI() {
  const pct = Math.round(clamp(state.inkLevel, 0, 100));
  dom.valInkLevel.textContent = `${pct}%`;
  dom.inkstoneFill.style.height = `${Math.max(8, pct)}%`;
  dom.inkstoneBarFill.style.width = `${pct}%`;
}

function dipInk() {
  state.inkLevel = 100;
  updateInkstoneUI();
  dom.btnDipWell.classList.remove("dipping");
  void dom.btnDipWell.offsetWidth;
  dom.btnDipWell.classList.add("dipping");
  AudioEngine.playDip();
  showToast("已重新蘸饱松烟浓墨");
}

/* ---------------- POINTER EVENTS FOR BRUSH & STAMPS ---------------- */
let activePointerId = null;
let lastPtTime = 0;
let smoothWidth = 0.025;
let lastNx = 0;
let lastNy = 0;
let dwellTimer = null;

function pointerNorm(e) {
  const rect = dom.paperMount.getBoundingClientRect();
  return {
    nx: clamp((e.clientX - rect.left) / rect.width, 0, 1),
    ny: clamp((e.clientY - rect.top) / rect.height, 0, 1)
  };
}

function calcBrushRadius(e, speed, isStart) {
  const preset = BRUSH_PRESETS[state.brushType] || BRUSH_PRESETS.mixed;
  const basePx = state.brushSize * preset.widthMul;
  const baseNorm = (basePx / Math.max(studioLogicalSize, 320)) * 0.56;

  // Detect real stylus pressure vs default mouse (0 or 0.5 constant)
  const hasRealPressure = e.pointerType === "pen" && e.pressure > 0 && e.pressure !== 0.5;
  let pressureFactor;
  if (hasRealPressure) {
    pressureFactor = clamp(0.28 + e.pressure * 1.12, 0.25, 1.48);
  } else {
    // Inverse velocity physics: slow = thick full press, fast flick = sharp lean sweep!
    pressureFactor = clamp(1.26 - speed * 0.68, 0.28, 1.3);
  }
  if (isStart) pressureFactor = Math.max(pressureFactor, 0.96);
  const inkThin = lerp(0.72, 1.04, clamp(state.inkLevel / 100, 0, 1));
  return clamp(baseNorm * pressureFactor * inkThin, 0.0045, 0.095);
}

function onOverlayPointerDown(e) {
  if (e.button !== 0 && e.pointerType === "mouse") return;
  e.preventDefault();
  const { nx, ny } = pointerNorm(e);

  if (state.stampMode) {
    placeStamp(nx, ny);
    return;
  }

  // Clear animated or single-step stroke-order guide when user begins writing
  stopGuide();

  // Auto-dip if enabled & ink running low
  if (state.autoDip && state.inkLevel < 52) {
    state.inkLevel = 98;
    updateInkstoneUI();
  }

  activePointerId = e.pointerId;
  dom.inputOverlay.setPointerCapture(e.pointerId);
  lastPtTime = performance.now();
  lastNx = nx;
  lastNy = ny;
  const r0 = calcBrushRadius(e, 0, true);
  smoothWidth = r0;

  const stroke = {
    brush: state.brushType,
    density: state.inkDensity,
    seed: Math.floor(Math.random() * 999999),
    points: [{ nx, ny, r: r0, speed: 0, ink: state.inkLevel / 100, alpha: 0.96 }],
    tailBleed: [{ nx, ny, r: r0 * 1.1 }]
  };
  state.activeStroke = stroke;
  state.redoStack = [];
  updateUndoRedoUI();

  drawStrokeSegment(dom.canvasInk.getContext("2d"), dom.canvasInk.width, stroke, 0);
  spawnWetBleed(nx, ny, r0 * 1.2, stroke.density, stroke.brush);
  AudioEngine.startBrush();

  // Dwelling expands wet ink pooling gently!
  clearInterval(dwellTimer);
  dwellTimer = setInterval(() => {
    if (!state.activeStroke) return;
    const last = state.activeStroke.points[state.activeStroke.points.length - 1];
    const now = performance.now();
    if (now - lastPtTime > 75) {
      const poolR = Math.min(last.r * 1.09, 0.088);
      if (poolR > last.r + 0.0005) {
        const pt = { nx: last.nx, ny: last.ny, r: poolR, speed: 0, ink: state.inkLevel / 100, alpha: 0.55 };
        state.activeStroke.points.push(pt);
        drawStrokeSegment(dom.canvasInk.getContext("2d"), dom.canvasInk.width, state.activeStroke, state.activeStroke.points.length - 1);
        spawnWetBleed(last.nx, last.ny, poolR * 1.15, state.activeStroke.density, state.activeStroke.brush);
        last.r = poolR;
      }
    }
  }, 85);
}

function onOverlayPointerMove(e) {
  const { nx, ny } = pointerNorm(e);
  if (state.stampMode) {
    positionStampGhost(nx, ny);
    return;
  }
  if (!state.activeStroke || e.pointerId !== activePointerId) return;

  const now = performance.now();
  const dt = Math.max(4, now - lastPtTime);
  const dist = Math.hypot(nx - lastNx, ny - lastNy);
  if (dist < 0.0018) return;

  const speed = clamp((dist / dt) * 160, 0, 2.2); // normalized velocity metric
  const targetR = calcBrushRadius(e, speed, false);
  smoothWidth = lerp(smoothWidth, targetR, 0.34);

  // Deplete ink slightly faster when auto-dip is OFF so user enjoys authentic feibai!
  const drainRate = state.autoDip ? 0.38 : 1.95;
  state.inkLevel = clamp(state.inkLevel - dist * 16 * drainRate, state.autoDip ? 58 : 8, 100);
  updateInkstoneUI();

  const pt = {
    nx,
    ny,
    r: smoothWidth,
    speed,
    ink: state.inkLevel / 100,
    alpha: clamp(0.95 - speed * 0.14, 0.58, 0.96)
  };
  state.activeStroke.points.push(pt);
  const segIdx = state.activeStroke.points.length - 1;
  drawStrokeSegment(dom.canvasInk.getContext("2d"), dom.canvasInk.width, state.activeStroke, segIdx);

  if (speed < 0.45 && segIdx % 3 === 0) {
    state.activeStroke.tailBleed.push({ nx, ny, r: smoothWidth });
    spawnWetBleed(nx, ny, smoothWidth, state.activeStroke.density, state.activeStroke.brush);
  }
  AudioEngine.modulateBrush(speed, smoothWidth * 18);

  lastNx = nx;
  lastNy = ny;
  lastPtTime = now;
}

function finishActiveStroke() {
  clearInterval(dwellTimer);
  AudioEngine.stopBrush();
  if (!state.activeStroke) return;
  const st = state.activeStroke;
  // Subtle closing taper / press (收锋)
  if (st.points.length >= 2) {
    const last = st.points[st.points.length - 1];
    const prev = st.points[st.points.length - 2];
    const preset = BRUSH_PRESETS[st.brush] || BRUSH_PRESETS.mixed;
    const tx = last.nx - prev.nx;
    const ty = last.ny - prev.ny;
    const td = Math.hypot(tx, ty);
    if (td > 0.002 && last.speed > 0.4) {
      const tipPt = {
        nx: clamp(last.nx + tx * 0.45, 0, 1),
        ny: clamp(last.ny + ty * 0.45, 0, 1),
        r: Math.max(0.003, last.r * (1 - preset.taper * 0.55)),
        speed: last.speed * 1.15,
        ink: last.ink * 0.85,
        alpha: 0.65
      };
      st.points.push(tipPt);
      drawStrokeSegment(dom.canvasInk.getContext("2d"), dom.canvasInk.width, st, st.points.length - 1);
    }
  }
  state.strokes.push(st);
  state.activeStroke = null;
  updateUndoRedoUI();
  updateScore();
}

function updateUndoRedoUI() {
  dom.btnUndo.disabled = state.strokes.length === 0;
  dom.btnRedo.disabled = state.redoStack.length === 0;
}

function undoStroke() {
  if (!state.strokes.length) return;
  state.redoStack.push(state.strokes.pop());
  redrawAllStrokes();
  updateUndoRedoUI();
  updateScore();
}

function redoStroke() {
  if (!state.redoStack.length) return;
  state.strokes.push(state.redoStack.pop());
  redrawAllStrokes();
  updateUndoRedoUI();
  updateScore();
}

function clearPaper() {
  if (!state.strokes.length && !state.stamps.length) return;
  state.strokes = [];
  state.redoStack = [];
  state.stamps = [];
  wetAnims.length = 0;
  redrawAllStrokes();
  dom.canvasWet.getContext("2d").clearRect(0, 0, dom.canvasWet.width, dom.canvasWet.height);
  redrawAllStamps();
  updateUndoRedoUI();
  updateStampUI();
  updateScore();
  showToast("宣纸已清空，可重新落墨");
}

/* ============================================================================
 * 12. SEAL STAMPS PLACEMENT & PREVIEW
 * ============================================================================ */
function renderSealPreview() {
  const cv = dom.sealPreview;
  const ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, cv.width, cv.height);
  drawSeal(ctx, {
    text: state.sealText,
    style: state.sealStyle,
    size: cv.width,
    wear: state.sealWear / 100,
    seed: 17
  });
  updateStampGhost();
}

function updateStampGhost() {
  const g = dom.stampGhost;
  const sz = Math.round((state.sealSize / 500) * studioLogicalSize);
  g.width = Math.max(36, sz * 2);
  g.height = Math.max(36, sz * 2);
  g.style.width = `${sz}px`;
  g.style.height = `${sz}px`;
  const ctx = g.getContext("2d");
  ctx.clearRect(0, 0, g.width, g.height);
  drawSeal(ctx, {
    text: state.sealText,
    style: state.sealStyle,
    size: g.width,
    wear: state.sealWear / 100,
    seed: 17
  });
}

function positionStampGhost(nx, ny) {
  dom.stampGhost.style.left = `${(nx * 100).toFixed(2)}%`;
  dom.stampGhost.style.top = `${(ny * 100).toFixed(2)}%`;
  dom.stampGhost.style.display = "block";
}

function setStampMode(enabled) {
  state.stampMode = enabled;
  dom.btnStampMode.classList.toggle("active", enabled);
  dom.btnStampMode.setAttribute("aria-pressed", enabled ? "true" : "false");
  dom.btnStampTogglePanel.textContent = enabled ? "退出盖章模式 · 返回挥毫" : "启用盖章模式 · 点击落印";
  dom.paperMount.classList.toggle("stamp-mode", enabled);
  if (!enabled) dom.stampGhost.style.display = "none";
  updateDeskStatus();
}

function placeStamp(nx, ny) {
  const stamp = {
    text: (state.sealText || "墨韵").trim().slice(0, 4) || "墨",
    style: state.sealStyle,
    nx,
    ny,
    sizeRatio: state.sealSize / 500,
    angle: (Math.random() - 0.5) * 0.08,
    seed: Math.floor(Math.random() * 99999)
  };
  state.stamps.push(stamp);
  redrawAllStamps();
  updateStampUI();
  AudioEngine.playStamp();
  showToast(`已落下「${stamp.text}」${stamp.style === "bai" ? "白文" : "朱文"}印`);
}

function drawStampsOnCtx(ctx, size) {
  for (const st of state.stamps) {
    const px = st.sizeRatio * size;
    const cx = st.nx * size;
    const cy = st.ny * size;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(st.angle);
    ctx.translate(-px / 2, -px / 2);
    const stampCv = document.createElement("canvas");
    stampCv.width = Math.max(48, Math.round(px * 1.4));
    stampCv.height = stampCv.width;
    drawSeal(stampCv.getContext("2d"), {
      text: st.text,
      style: st.style,
      size: stampCv.width,
      wear: state.sealWear / 100,
      seed: st.seed
    });
    ctx.globalAlpha = 0.92;
    ctx.drawImage(stampCv, 0, 0, px, px);
    ctx.restore();
  }
}

function redrawAllStamps() {
  const cv = dom.canvasStamps;
  const ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, cv.width, cv.height);
  drawStampsOnCtx(ctx, cv.width);
}

function updateStampUI() {
  dom.stampCount.textContent = `已盖 ${state.stamps.length} 枚`;
  dom.btnStampUndo.disabled = state.stamps.length === 0;
  dom.btnStampClear.disabled = state.stamps.length === 0;
}

function updateDeskStatus() {
  const bp = BRUSH_PRESETS[state.brushType] || BRUSH_PRESETS.mixed;
  dom.studioBrushSummary.textContent = `${bp.name} · ${inkDensityLabel(state.inkDensity).split(" ")[0]}`;
  dom.deskStatus.textContent = state.stampMode
    ? `盖章模式 · 点击宣纸落印`
    : `挥毫模式 · ${bp.name}${state.autoDip ? "" : " · 手动蓄墨"}`;
}

/* ============================================================================
 * 13. LIVE TRACING SIMILARITY SCORE ENGINE (Offscreen Raster Overlap + Balance)
 * ============================================================================ */
function updateScore() {
  const ch = currentChar();
  const targetCount = ch.eras[state.tplEra].filter(s => s.w > 0.15).length;
  dom.metricStrokes.textContent = `${state.strokes.length}/${targetCount}`;

  if (state.strokes.length === 0) {
    dom.scoreNum.textContent = "--";
    dom.scoreArc.style.strokeDashoffset = "150.8";
    dom.scoreRank.textContent = "待落墨";
    dom.scoreTip.textContent = "落笔临摹当前范字，实时评估契合度与重心平衡。";
    dom.metricFit.textContent = "--";
    dom.metricCenter.textContent = "--";
    return;
  }

  const N = 128;
  const tCv = document.createElement("canvas");
  tCv.width = N; tCv.height = N;
  const uCv = document.createElement("canvas");
  uCv.width = N; uCv.height = N;

  // Render target mask
  const tCtx = tCv.getContext("2d");
  const pad = N * 0.095;
  const scale = (N - pad * 2) / 200;
  const eraIdx = state.tplEra === "seal" ? 2 : 4;
  tCtx.save();
  tCtx.translate(pad, pad);
  tCtx.scale(scale, scale);
  tCtx.fillStyle = "#000";
  for (const st of getResampledChar(ch)[state.tplEra]) {
    if (st.w < 0.08) continue;
    const d = buildRibbonPath(st.pts, eraIdx, st.type, st.w * 1.32); // forgiving slight dilation
    if (d) tCtx.fill(new Path2D(d));
  }
  tCtx.restore();

  // Render user ink mask
  const uCtx = uCv.getContext("2d");
  uCtx.drawImage(dom.canvasInk, 0, 0, N, N);

  const td = tCtx.getImageData(0, 0, N, N).data;
  const ud = uCtx.getImageData(0, 0, N, N).data;
  let inter = 0, tSum = 0, uSum = 0;
  let tCx = 0, tCy = 0, uCx = 0, uCy = 0;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const idx = (y * N + x) * 4 + 3;
      const tv = td[idx] > 40 ? 1 : 0;
      const uv = ud[idx] > 32 ? 1 : 0;
      if (tv) { tSum++; tCx += x; tCy += y; }
      if (uv) { uSum++; uCx += x; uCy += y; }
      if (tv && uv) inter++;
    }
  }

  if (uSum < 15 || tSum < 15) return;

  const recall = inter / tSum;
  const precision = inter / uSum;
  const dice = (2 * inter) / (tSum + uSum);
  const fitScore = clamp(Math.round((dice * 0.65 + recall * 0.25 + precision * 0.1) * 128), 18, 99);

  const distCenter = Math.hypot(tCx / tSum - uCx / uSum, tCy / tSum - uCy / uSum) / N;
  const centerScore = clamp(Math.round((1 - distCenter * 2.8) * 100), 25, 100);

  const strokeDiff = Math.abs(state.strokes.length - targetCount);
  const strokeScore = clamp(100 - strokeDiff * 14, 40, 100);

  const total = clamp(Math.round(fitScore * 0.68 + centerScore * 0.18 + strokeScore * 0.14), 22, 99);

  let rank = "初窥门径";
  let tip = "多参考米字格中轴定位，缓按起笔稳健行锋。";
  if (total >= 86) { rank = "神品"; tip = "结体严整、形神兼备，已得此字筋骨韵味！"; }
  else if (total >= 72) { rank = "妙品"; tip = "布局匀称流畅，可留意转折处提按节奏。"; }
  else if (total >= 56) { rank = "能品"; tip = "主脉清晰，再贴合范字比例与起收锋芒更佳。"; }
  else if (recall < 0.35) { rank = "尚需续笔"; tip = "尚有笔画未落齐，点击「笔顺示范」可循序临写。"; }

  dom.scoreNum.textContent = String(total);
  dom.scoreArc.style.strokeDashoffset = String((150.8 * (1 - total / 100)).toFixed(1));
  dom.scoreRank.textContent = rank;
  dom.scoreTip.textContent = tip;
  dom.metricFit.textContent = `${fitScore}%`;
  dom.metricCenter.textContent = `${centerScore}%`;
}

/* ============================================================================
 * 14. ANIMATED KAITI STROKE-ORDER GUIDE (起笔 → 行笔 → 收锋)
 * ============================================================================ */
let guideRafId = null;
function stopGuide() {
  state.guidePlaying = false;
  cancelAnimationFrame(guideRafId);
  dom.btnGuidePlay.classList.remove("active");
  dom.btnGuidePlay.textContent = "笔顺示范";
  dom.guideBadge.classList.remove("visible");
  dom.canvasGuide.getContext("2d").clearRect(0, 0, dom.canvasGuide.width, dom.canvasGuide.height);
}

function activeGuideStrokes() {
  const ch = currentChar();
  const data = getResampledChar(ch)[state.tplEra];
  return data.filter(s => s.w > 0.15);
}

function drawGuideFrame(strokes, upToIdx, progress) {
  const cv = dom.canvasGuide;
  const ctx = cv.getContext("2d");
  const size = cv.width;
  ctx.clearRect(0, 0, size, size);
  const pad = size * 0.095;
  const scale = (size - pad * 2) / 200;
  ctx.save();
  ctx.translate(pad, pad);
  ctx.scale(scale, scale);

  // Draw completed strokes softly in jade teal
  for (let i = 0; i < upToIdx; i++) {
    const st = strokes[i];
    ctx.strokeStyle = "rgba(60, 106, 97, 0.55)";
    ctx.lineWidth = 4.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    st.pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]));
    ctx.stroke();

    // Stroke number badge
    ctx.fillStyle = "rgba(60, 106, 97, 0.9)";
    ctx.beginPath();
    ctx.arc(st.pts[0][0], st.pts[0][1], 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "bold 8px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i + 1), st.pts[0][0], st.pts[0][1] + 0.5);
  }

  // Draw active animated stroke with moving glowing vermilion brush tip
  const cur = strokes[upToIdx];
  if (cur) {
    const maxPt = Math.max(1, Math.floor(progress * (cur.pts.length - 1)));
    // Faint guide track
    ctx.strokeStyle = "rgba(184, 50, 39, 0.25)";
    ctx.lineWidth = 4.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    cur.pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]));
    ctx.stroke();
    ctx.setLineDash([]);

    // Swept stroke path
    ctx.strokeStyle = "rgba(184, 50, 39, 0.88)";
    ctx.lineWidth = 6.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let k = 0; k <= maxPt; k++) {
      const p = cur.pts[k];
      if (k === 0) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    }
    ctx.stroke();

    // Animated brush tip dot
    const tip = cur.pts[maxPt];
    ctx.fillStyle = "rgba(184, 50, 39, 0.25)";
    ctx.beginPath();
    ctx.arc(tip[0], tip[1], 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#b83227";
    ctx.beginPath();
    ctx.arc(tip[0], tip[1], 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(tip[0], tip[1], 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const phase = progress < 0.2 ? "起笔" : progress > 0.82 ? "收锋" : "行笔";
  dom.guideBadge.textContent = `${phase} · 第 ${upToIdx + 1} / ${strokes.length} 笔`;
  dom.guideBadge.classList.add("visible");
}

function toggleGuidePlay() {
  if (state.guidePlaying) {
    stopGuide();
    return;
  }
  const strokes = activeGuideStrokes();
  if (!strokes.length) return;
  state.guidePlaying = true;
  state.guideStep = 0;
  state.guideProgress = 0;
  dom.btnGuidePlay.classList.add("active");
  dom.btnGuidePlay.textContent = "停止示范";
  let last = performance.now();
  function tick(now) {
    if (!state.guidePlaying) return;
    const dt = Math.min(50, now - last);
    last = now;
    state.guideProgress += dt / 980;
    if (state.guideProgress >= 1) {
      state.guideProgress = 0;
      state.guideStep++;
      if (state.guideStep >= strokes.length) {
        drawGuideFrame(strokes, strokes.length - 1, 1);
        setTimeout(() => { if (state.guidePlaying) stopGuide(); }, 700);
        return;
      }
      AudioEngine.playTick();
    }
    drawGuideFrame(strokes, state.guideStep, state.guideProgress);
    guideRafId = requestAnimationFrame(tick);
  }
  guideRafId = requestAnimationFrame(tick);
}

function stepGuideOnce() {
  cancelAnimationFrame(guideRafId);
  state.guidePlaying = false;
  dom.btnGuidePlay.classList.remove("active");
  dom.btnGuidePlay.textContent = "笔顺示范";
  const strokes = activeGuideStrokes();
  if (!strokes.length) return;
  state.guideStep = (state.guideStep + 1) % strokes.length;
  drawGuideFrame(strokes, state.guideStep, 1);
  AudioEngine.playTick();
}

/* ============================================================================
 * 15. HIGH-RES 2× PNG EXPORT ENGINE (横幅 & 装裱立轴)
 * ============================================================================ */
function drawColophonOnCanvas(ctx, x, yStart, maxH, scale) {
  if (!state.showColophon) return;
  const text = (state.colophonText || "").trim();
  const dateStr = state.lunarDate;
  ctx.save();
  ctx.fillStyle = "rgba(30, 28, 26, 0.84)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const fSize = Math.round(24 * scale);
  ctx.font = `${fSize}px "Kaiti SC", "STKaiti", "Noto Serif CJK SC", serif`;
  let curY = yStart;
  for (const ch of Array.from(text)) {
    if (ch === " ") { curY += fSize * 0.6; continue; }
    ctx.fillText(ch, x, curY);
    curY += fSize * 1.24;
    if (curY > maxH) break;
  }
  const dfSize = Math.round(18 * scale);
  ctx.font = `${dfSize}px "Kaiti SC", "STKaiti", "Noto Serif CJK SC", serif`;
  ctx.fillStyle = "rgba(74, 69, 63, 0.82)";
  curY += dfSize * 0.8;
  for (const ch of Array.from(dateStr)) {
    if (curY > maxH) break;
    ctx.fillText(ch, x, curY);
    curY += dfSize * 1.18;
  }
  ctx.restore();
}

function renderExportCanvas(mode) {
  const ch = currentChar();
  const out = document.createElement("canvas");
  if (mode === "scroll") {
    // Museum Hanging Scroll (装裱立轴 2x)
    const W = 1200;
    const H = 1680;
    out.width = W;
    out.height = H;
    const ctx = out.getContext("2d");

    // Silk brocade background (青灰绫边)
    const brocade = ctx.createLinearGradient(0, 0, W, H);
    brocade.addColorStop(0, "#d7d4c6");
    brocade.addColorStop(0.5, "#cbc8b8");
    brocade.addColorStop(1, "#bbb7a5");
    ctx.fillStyle = brocade;
    ctx.fillRect(0, 0, W, H);

    // Subtle woven silk pattern
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 1;
    for (let y = 0; y < H; y += 6) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // Wooden dowel rod top & bottom (天杆/地轴)
    const rodGrad = ctx.createLinearGradient(0, 0, 0, 34);
    rodGrad.addColorStop(0, "#5c422c"); rodGrad.addColorStop(0.45, "#876342"); rodGrad.addColorStop(1, "#3d2b1d");
    ctx.fillStyle = rodGrad;
    ctx.fillRect(0, 0, W, 34);
    const botGrad = ctx.createLinearGradient(0, H - 46, 0, H);
    botGrad.addColorStop(0, "#3d2b1d"); botGrad.addColorStop(0.5, "#7d5b3b"); botGrad.addColorStop(1, "#2f2115");
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, H - 46, W, 46);

    // Top title slip (签条)
    ctx.fillStyle = "#f2ead8";
    ctx.fillRect(W / 2 - 140, 88, 280, 62);
    ctx.strokeStyle = "#9a7c48";
    ctx.lineWidth = 2;
    ctx.strokeRect(W / 2 - 140, 88, 280, 62);
    ctx.fillStyle = "#2b2620";
    ctx.font = `700 30px "Noto Serif CJK SC", "Songti SC", serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`六书临帖 · 「${ch.char}」`, W / 2, 120);

    // Inner artwork mount mat (宣纸画心)
    const artSz = 960;
    const ax = (W - artSz) / 2;
    const ay = 260;
    ctx.fillStyle = "rgba(42,32,20,0.22)";
    ctx.fillRect(ax + 6, ay + 8, artSz, artSz);
    ctx.strokeStyle = "#a38a59";
    ctx.lineWidth = 5;
    ctx.strokeRect(ax - 8, ay - 8, artSz + 16, artSz + 16);

    ctx.save();
    ctx.translate(ax, ay);
    ctx.drawImage(generatePaperCanvas(state.paperTheme, 960), 0, 0, artSz, artSz);
    drawGridOnCtx(ctx, artSz, state.gridType, state.paperTheme);
    drawTemplateGlyphOnCtx(ctx, artSz, ch, state.tplEra, state.tplStyle, state.tplOpacity * 0.65);
    // Ink strokes
    for (const st of state.strokes) {
      for (let i = 0; i < st.points.length; i++) drawStrokeSegment(ctx, artSz, st, i);
      if (st.tailBleed && st.tailBleed.length) drawDriedBleeds(ctx, artSz, st);
    }
    drawColophonOnCanvas(ctx, 56, 86, artSz - 64, 1.0);
    drawStampsOnCtx(ctx, artSz);
    ctx.restore();

    // Footer museum inscription
    ctx.fillStyle = "rgba(62, 56, 48, 0.72)";
    ctx.font = `22px "Noto Serif CJK SC", "Songti SC", serif`;
    ctx.fillText(`HanziOrigin Studio · ${ch.category} · ${ch.pinyin} · ${state.lunarDate}`, W / 2, ay + artSz + 115);
  } else {
    // Crisp 2x Horizontal Sheet (当前画布 2x)
    const sz = Math.max(1024, Math.round(studioLogicalSize * 2));
    out.width = sz;
    out.height = sz;
    const ctx = out.getContext("2d");
    ctx.drawImage(generatePaperCanvas(state.paperTheme, 1024), 0, 0, sz, sz);
    drawGridOnCtx(ctx, sz, state.gridType, state.paperTheme);
    drawTemplateGlyphOnCtx(ctx, sz, ch, state.tplEra, state.tplStyle, state.tplOpacity * 0.55);
    for (const st of state.strokes) {
      for (let i = 0; i < st.points.length; i++) drawStrokeSegment(ctx, sz, st, i);
      if (st.tailBleed && st.tailBleed.length) drawDriedBleeds(ctx, sz, st);
    }
    drawColophonOnCanvas(ctx, sz * 0.06, sz * 0.09, sz * 0.92, sz / 960);
    drawStampsOnCtx(ctx, sz);
  }
  return out;
}

function exportArtwork(mode) {
  dom.exportMenu.classList.remove("open");
  dom.btnExportToggle.setAttribute("aria-expanded", "false");
  const cv = renderExportCanvas(mode);
  const ch = currentChar();
  const fname = `HanziOrigin-${ch.char}-${mode === "scroll" ? "立轴" : "横幅"}.png`;
  cv.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast(`已导出高清作品：${fname} (${cv.width}×${cv.height})`);
  }, "image/png");
}

/* ============================================================================
 * 16. INITIALIZATION & EVENT WIRING
 * ============================================================================ */
function bindAll() {
  const ids = [
    "lexiconCount", "charSearch", "charGrid", "stagePlate", "eraName", "eraDynasty",
    "eraNote", "morphSvg", "morphBackdrop", "morphLigatures", "morphStrokes", "morphSkeleton",
    "stageCornerStamp", "stageMorphPct", "stageStrokeStat", "btnPlay", "eraSlider",
    "eraStrip", "etymId", "etymChar", "etymPinyin", "etymGloss", "etymCat", "etymDiff",
    "etymStrokes", "etymParts", "etymStory", "etymSenses", "etymQuote", "etymRelated",
    "headerCharBadge", "btnPartColor", "btnSkeleton", "btnStageTrace", "btnLoadSeal",
    "btnLoadRegular", "studioCharSelect", "btnTplRegular", "btnTplSeal", "btnTplRed",
    "btnTplGray", "sliderTplOpacity", "valTplOpacity", "sliderBrushSize", "valBrushSize",
    "sliderInkDensity", "valInkDensity", "btnDipWell", "btnDipInk", "inkstoneFill",
    "valInkLevel", "inkstoneBarFill", "chkAutoDip", "chkColophon", "inputColophon",
    "colophonOverlay", "colophonText", "colophonDate", "colophonLunarNote", "btnUndo",
    "btnRedo", "btnClear", "btnGuidePlay", "btnGuideStep", "btnStampMode",
    "btnStampTogglePanel", "btnExportToggle", "exportMenu", "paperMount",
    "canvasPaper", "canvasGrid", "canvasInk", "canvasWet", "canvasGuide", "canvasStamps",
    "stampGhost", "guideBadge", "deskStatus", "scoreNum", "scoreArc", "scoreRank",
    "scoreTip", "metricFit", "metricStrokes", "metricCenter",
    "inputSealText", "valSealStyle", "btnSealZhu", "btnSealBai", "sliderSealSize",
    "valSealSize", "sliderSealWear", "valSealWear", "stampCount", "btnStampUndo",
    "btnStampClear", "btnSound", "soundIcon", "soundLabel", "studioBrushSummary",
    "btnPrevChar", "btnNextChar", "btnRescore"
  ];
  for (const k of ids) {
    const htmlId = k.replace(/([A-Z])/g, m => "-" + m.toLowerCase());
    dom[k] = document.getElementById(htmlId);
  }
  dom.sealPreview = document.getElementById("seal-preview-canvas");
  dom.inputOverlay = document.getElementById("canvas-input-overlay");

  // Populate studio character dropdown
  dom.studioCharSelect.innerHTML = CHAR_DB.map(c =>
    `<option value="${c.id}">${c.char} · ${c.pinyin}（${c.category}）</option>`
  ).join("");
  dom.studioCharSelect.value = String(state.charId);

  // Set dynamic Ganzhi Lunar date
  dom.colophonDate.textContent = state.lunarDate;
  dom.colophonLunarNote.textContent = `款识：${state.lunarDate}`;

  // Sync all range slider visual fills
  document.querySelectorAll('input[type="range"].studio-slider').forEach(el => {
    syncSliderVars(el);
    el.addEventListener("input", () => syncSliderVars(el));
  });

  // Main view tabs
  document.querySelectorAll(".mode-tab").forEach(btn => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  // Sound toggle
  dom.btnSound.addEventListener("click", () => {
    AudioEngine.enabled = !AudioEngine.enabled;
    dom.btnSound.classList.toggle("active", AudioEngine.enabled);
    dom.btnSound.setAttribute("aria-pressed", AudioEngine.enabled ? "true" : "false");
    dom.soundIcon.textContent = AudioEngine.enabled ? "♪" : "✕";
    dom.soundLabel.textContent = AudioEngine.enabled ? "墨韵音效" : "已静音";
  });

  document.getElementById("btn-quick-char").addEventListener("click", () => {
    switchView(state.view === "evolution" ? "studio" : "evolution");
  });

  // Filters
  dom.charSearch.addEventListener("input", e => {
    state.searchQuery = e.target.value;
    renderLexicon();
  });
  document.querySelectorAll("#filter-category .filter-chip").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#filter-category .filter-chip").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.filterCat = btn.dataset.cat;
      renderLexicon();
    });
  });
  document.querySelectorAll("#filter-diff .filter-chip").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#filter-diff .filter-chip").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.filterDiff = btn.dataset.diff;
      renderLexicon();
    });
  });

  // Evolution stage controls
  dom.eraSlider.addEventListener("input", e => {
    stopPlay();
    cancelAnimationFrame(morphAnimId);
    state.morphT = Number(e.target.value);
    renderMorphStage();
  });
  document.querySelectorAll("#timeline-ticks .tick-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      AudioEngine.playTick();
      animateMorphTo(Number(btn.dataset.t));
    });
  });
  dom.btnPlay.addEventListener("click", togglePlay);
  dom.btnPartColor.addEventListener("click", () => {
    state.highlightParts = !state.highlightParts;
    dom.btnPartColor.classList.toggle("active", state.highlightParts);
    dom.btnPartColor.setAttribute("aria-pressed", state.highlightParts ? "true" : "false");
    renderMorphStage();
  });
  dom.btnSkeleton.addEventListener("click", () => {
    state.showSkeleton = !state.showSkeleton;
    dom.btnSkeleton.classList.toggle("active", state.showSkeleton);
    dom.btnSkeleton.setAttribute("aria-pressed", state.showSkeleton ? "true" : "false");
    renderMorphStage();
  });
  dom.btnStageTrace.addEventListener("click", () => loadCharToStudio(Math.round(state.morphT / 100) === 2 ? "seal" : "regular"));
  dom.btnLoadRegular.addEventListener("click", () => loadCharToStudio("regular"));
  dom.btnLoadSeal.addEventListener("click", () => loadCharToStudio("seal"));

  // Studio left panel
  dom.studioCharSelect.addEventListener("change", e => selectChar(Number(e.target.value)));
  dom.btnPrevChar.addEventListener("click", () => {
    const idx = CHAR_DB.findIndex(c => c.id === state.charId);
    selectChar(CHAR_DB[(idx - 1 + CHAR_DB.length) % CHAR_DB.length].id);
  });
  dom.btnNextChar.addEventListener("click", () => {
    const idx = CHAR_DB.findIndex(c => c.id === state.charId);
    selectChar(CHAR_DB[(idx + 1) % CHAR_DB.length].id);
  });

  [dom.btnTplRegular, dom.btnTplSeal].forEach(btn => {
    btn.addEventListener("click", () => {
      state.tplEra = btn.dataset.tplEra;
      dom.btnTplRegular.classList.toggle("active", state.tplEra === "regular");
      dom.btnTplSeal.classList.toggle("active", state.tplEra === "seal");
      stopGuide();
      renderGridAndTemplate();
      updateScore();
    });
  });
  [dom.btnTplRed, dom.btnTplGray].forEach(btn => {
    btn.addEventListener("click", () => {
      state.tplStyle = btn.dataset.tplStyle;
      dom.btnTplRed.classList.toggle("active", state.tplStyle === "red");
      dom.btnTplGray.classList.toggle("active", state.tplStyle === "gray");
      renderGridAndTemplate();
    });
  });
  dom.sliderTplOpacity.addEventListener("input", e => {
    const v = Number(e.target.value);
    state.tplOpacity = v / 100;
    dom.valTplOpacity.textContent = `${v}%`;
    renderGridAndTemplate();
  });
  dom.sliderBrushSize.addEventListener("input", e => {
    state.brushSize = Number(e.target.value);
    dom.valBrushSize.textContent = `${state.brushSize} px`;
  });
  document.querySelectorAll("#brush-type-row .seg-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#brush-type-row .seg-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.brushType = btn.dataset.brush;
      updateDeskStatus();
    });
  });
  dom.sliderInkDensity.addEventListener("input", e => {
    state.inkDensity = Number(e.target.value);
    dom.valInkDensity.textContent = inkDensityLabel(state.inkDensity);
    updateDeskStatus();
  });
  dom.btnDipWell.addEventListener("click", dipInk);
  dom.btnDipInk.addEventListener("click", dipInk);
  dom.chkAutoDip.addEventListener("change", e => {
    state.autoDip = e.target.checked;
    updateDeskStatus();
  });
  document.querySelectorAll("#paper-tint-row .seg-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#paper-tint-row .seg-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.paperTheme = btn.dataset.paper;
      dom.paperMount.style.background = PAPER_THEMES[state.paperTheme].base;
      renderPaperLayer();
      renderGridAndTemplate();
    });
  });
  document.querySelectorAll("#grid-type-row .seg-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#grid-type-row .seg-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.gridType = btn.dataset.grid;
      renderGridAndTemplate();
    });
  });
  dom.chkColophon.addEventListener("change", e => {
    state.showColophon = e.target.checked;
    dom.colophonOverlay.classList.toggle("visible", state.showColophon);
  });
  dom.inputColophon.addEventListener("input", e => {
    state.colophonText = e.target.value;
    dom.colophonText.textContent = state.colophonText || "静心临池";
  });

  // Canvas pointer wiring
  dom.inputOverlay.addEventListener("pointerdown", onOverlayPointerDown);
  dom.inputOverlay.addEventListener("pointermove", onOverlayPointerMove);
  dom.inputOverlay.addEventListener("pointerup", finishActiveStroke);
  dom.inputOverlay.addEventListener("pointercancel", finishActiveStroke);
  dom.inputOverlay.addEventListener("pointerleave", () => {
    if (state.stampMode) dom.stampGhost.style.display = "none";
  });

  // Toolbar actions
  dom.btnUndo.addEventListener("click", undoStroke);
  dom.btnRedo.addEventListener("click", redoStroke);
  dom.btnClear.addEventListener("click", clearPaper);
  dom.btnGuidePlay.addEventListener("click", toggleGuidePlay);
  dom.btnGuideStep.addEventListener("click", stepGuideOnce);
  dom.btnStampMode.addEventListener("click", () => setStampMode(!state.stampMode));
  dom.btnStampTogglePanel.addEventListener("click", () => setStampMode(!state.stampMode));
  dom.btnRescore.addEventListener("click", () => {
    updateScore();
    showToast(state.strokes.length ? "已重新评定临摹分数" : "请先落墨临写再评卷");
  });

  // Seal controls
  dom.inputSealText.addEventListener("input", e => {
    state.sealText = e.target.value;
    renderSealPreview();
  });
  document.querySelectorAll(".seal-preset-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      state.sealText = btn.dataset.seal;
      dom.inputSealText.value = state.sealText;
      renderSealPreview();
      AudioEngine.playTick();
    });
  });
  [dom.btnSealZhu, dom.btnSealBai].forEach(btn => {
    btn.addEventListener("click", () => {
      state.sealStyle = btn.dataset.sealStyle;
      dom.btnSealZhu.classList.toggle("active", state.sealStyle === "zhu");
      dom.btnSealBai.classList.toggle("active", state.sealStyle === "bai");
      dom.valSealStyle.textContent = state.sealStyle === "bai" ? "白文阴刻" : "朱文阳刻";
      renderSealPreview();
    });
  });
  dom.sliderSealSize.addEventListener("input", e => {
    state.sealSize = Number(e.target.value);
    dom.valSealSize.textContent = `${state.sealSize} px`;
    updateStampGhost();
  });
  dom.sliderSealWear.addEventListener("input", e => {
    state.sealWear = Number(e.target.value);
    dom.valSealWear.textContent = `${state.sealWear}%`;
    renderSealPreview();
  });
  dom.btnStampUndo.addEventListener("click", () => {
    if (!state.stamps.length) return;
    state.stamps.pop();
    redrawAllStamps();
    updateStampUI();
  });
  dom.btnStampClear.addEventListener("click", () => {
    state.stamps = [];
    redrawAllStamps();
    updateStampUI();
    showToast("已清空所有印章");
  });

  // Export menu
  dom.btnExportToggle.addEventListener("click", e => {
    e.stopPropagation();
    const open = !dom.exportMenu.classList.contains("open");
    dom.exportMenu.classList.toggle("open", open);
    dom.btnExportToggle.setAttribute("aria-expanded", open ? "true" : "false");
  });
  document.getElementById("export-horizontal").addEventListener("click", () => exportArtwork("horizontal"));
  document.getElementById("export-scroll").addEventListener("click", () => exportArtwork("scroll"));
  document.addEventListener("click", () => {
    dom.exportMenu.classList.remove("open");
    dom.btnExportToggle.setAttribute("aria-expanded", "false");
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", e => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA") return;
    if (state.view === "evolution" && e.code === "Space") {
      e.preventDefault();
      togglePlay();
    } else if (state.view === "studio" && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) redoStroke();
      else undoStroke();
    } else if (state.view === "studio" && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
      e.preventDefault();
      redoStroke();
    }
  });

  // Responsive resize
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      paintBackdropPaper();
      if (state.view === "studio") resizeStudioCanvases();
    }, 140);
  });

  // Initial render
  paintBackdropPaper();
  renderLexicon();
  renderEraStrip();
  renderMorphStage();
  renderEtymologyCard();
  updateInkstoneUI();
  updateDeskStatus();
  renderSealPreview();
  updateScore();
}

document.addEventListener("DOMContentLoaded", bindAll);

// Expose minimal read-only handle for clean inspection & deterministic testing
window.HanziStudio = {
  getState: () => ({
    view: state.view,
    char: currentChar().char,
    morphT: state.morphT,
    strokes: state.strokes.length,
    stamps: state.stamps.length,
    inkLevel: Math.round(state.inkLevel),
    paperTheme: state.paperTheme,
    gridType: state.gridType,
    totalChars: CHAR_DB.length
  }),
  renderContactSheet: () => CHAR_DB.map(c => ({
    char: c.char,
    cat: c.category,
    eras: ERAS.slice(0, 5).map((_, idx) => renderEraSvgMarkup(c, idx))
  }))
};