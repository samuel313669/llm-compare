/* DataMotion Studio · deterministic core */
const DM = (window.DM = window.DM || {});

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const invLerp = (a, b, v) => (b === a ? 0 : clamp((v - a) / (b - a), 0, 1));
const fract = (x) => x - Math.floor(x);
const saturate = (v) => clamp(v, 0, 1);

function hashStr(s) {
  let h = 2166136261;
  const str = String(s);
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function parseHex(hex) {
  if (typeof hex !== "string") return null;
  let h = hex.trim();
  if (h[0] === "#") h = h.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  if (h.length !== 6 || /[^0-9a-fA-F]/.test(h)) return null;
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

function withAlpha(color, a) {
  const c = parseHex(color);
  if (!c) return color;
  return `rgba(${c.r},${c.g},${c.b},${saturate(a).toFixed(4)})`;
}

function mixHex(a, b, t) {
  const ca = parseHex(a);
  const cb = parseHex(b);
  if (!ca || !cb) return a;
  const k = saturate(t);
  const to = (v) => Math.round(v).toString(16).padStart(2, "0");
  return "#" + to(lerp(ca.r, cb.r, k)) + to(lerp(ca.g, cb.g, k)) + to(lerp(ca.b, cb.b, k));
}

const Easing = {
  cubic(t) {
    const x = saturate(t);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  },
  spring(t) {
    const x = saturate(t);
    if (x === 0 || x === 1) return x;
    const y = 1 - Math.exp(-6.2 * x) * Math.cos(x * Math.PI * 3.15);
    const y1 = 1 - Math.exp(-6.2) * Math.cos(Math.PI * 3.15);
    return y / y1;
  },
  elastic(t) {
    const x = saturate(t);
    if (x === 0 || x === 1) return x;
    return Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
  },
  outCubic(t) {
    return 1 - Math.pow(1 - saturate(t), 3);
  },
  outBack(t) {
    const x = saturate(t);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  },
  inOut(name, t) {
    const fn = Easing[name] || Easing.cubic;
    return fn(t);
  },
};

const THEMES = {
  "deep-space": {
    id: "deep-space",
    name: "极客深空蓝",
    bg0: "#050814",
    bg1: "#0b1730",
    bg2: "#122544",
    ink: "#eaf3ff",
    muted: "#8aa0c2",
    grid: "rgba(120,170,230,0.12)",
    axis: "rgba(180,210,255,0.45)",
    panel: "rgba(8,16,32,0.72)",
    accent: "#3ee0c5",
    accent2: "#ff7a59",
    glow: "#4dc4ff",
    title: "#f4fbff",
    paper: false,
  },
  economist: {
    id: "economist",
    name: "经济学人经典纸媒",
    bg0: "#f4efe4",
    bg1: "#efe6d4",
    bg2: "#e6dcc8",
    ink: "#1c1915",
    muted: "#6b6156",
    grid: "rgba(70,50,30,0.12)",
    axis: "rgba(40,30,20,0.45)",
    panel: "rgba(255,250,240,0.86)",
    accent: "#e3120b",
    accent2: "#0d3b66",
    glow: "#e3120b",
    title: "#1c1915",
    paper: true,
  },
  "dark-gold": {
    id: "dark-gold",
    name: "金融暗金",
    bg0: "#0c0a07",
    bg1: "#17130c",
    bg2: "#241c10",
    ink: "#f6ecd4",
    muted: "#b7a27a",
    grid: "rgba(224,177,90,0.12)",
    axis: "rgba(224,177,90,0.4)",
    panel: "rgba(18,14,8,0.78)",
    accent: "#e0b15a",
    accent2: "#f3d7a1",
    glow: "#e0b15a",
    title: "#fff4d8",
    paper: false,
  },
  "cyber-purple": {
    id: "cyber-purple",
    name: "荧光赛博紫",
    bg0: "#090014",
    bg1: "#160428",
    bg2: "#24083d",
    ink: "#f6e9ff",
    muted: "#c3a4e0",
    grid: "rgba(210,123,255,0.14)",
    axis: "rgba(92,240,255,0.4)",
    panel: "rgba(16,4,28,0.76)",
    accent: "#d27bff",
    accent2: "#5cf0ff",
    glow: "#d27bff",
    title: "#ffffff",
    paper: false,
  },
};

const SERIES_COLORS = [
  "#3ee0c5", "#ff7a59", "#6ea8ff", "#f0c36a", "#d27bff",
  "#5cf0ff", "#ff5d8f", "#9be564", "#ff9f43", "#7d8cff",
];

function formatNumber(v, digits) {
  const n = Number(v) || 0;
  const abs = Math.abs(n);
  if (abs >= 1e12) return (n / 1e12).toFixed(digits == null ? 2 : digits) + "T";
  if (abs >= 1e9) return (n / 1e9).toFixed(digits == null ? 2 : digits) + "B";
  if (abs >= 1e6) return (n / 1e6).toFixed(digits == null ? 2 : digits) + "M";
  if (abs >= 1e4) return (n / 1e3).toFixed(digits == null ? 1 : digits) + "K";
  if (abs >= 100) return n.toFixed(digits == null ? 0 : digits);
  if (abs >= 10) return n.toFixed(digits == null ? 1 : digits);
  return n.toFixed(digits == null ? 2 : digits);
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawBackground(ctx, env) {
  const { width: w, height: h, theme, t } = env;
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, theme.bg0);
  g.addColorStop(0.55, theme.bg1);
  g.addColorStop(1, theme.bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalAlpha = theme.paper ? 0.18 : 0.28;
  for (let i = 0; i < 18; i++) {
    const px = ((hashStr("bg" + i) % 1000) / 1000) * w;
    const py = ((hashStr("by" + i) % 1000) / 1000) * h;
    const pr = 40 + (hashStr("br" + i) % 90);
    const drift = Math.sin(t * 0.35 + i) * 18;
    const rg = ctx.createRadialGradient(px + drift, py, 0, px + drift, py, pr);
    rg.addColorStop(0, withAlpha(i % 2 ? theme.accent : theme.glow, theme.paper ? 0.18 : 0.22));
    rg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(px + drift, py, pr, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = theme.grid;
  ctx.lineWidth = 1;
  const step = env.portrait ? 72 : 80;
  ctx.beginPath();
  for (let x = 0; x <= w; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
  }
  for (let y = 0; y <= h; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
  }
  ctx.stroke();
}

function layoutMetrics(env) {
  const p = env.portrait;
  return {
    padL: p ? 78 : 96,
    padR: p ? 78 : 280,
    padT: p ? 168 : 118,
    padB: p ? 210 : 92,
    titleSize: p ? 54 : 46,
    yearSize: p ? 92 : 108,
    labelSize: p ? 22 : 18,
  };
}

function defaultMarkers(duration) {
  const d = duration || 18;
  return {
    titles: [
      {
        id: "title-open",
        kind: "title",
        start: 0,
        duration: Math.min(2.4, d * 0.16),
        heading: "全球算力权力转移",
        sub: "2016 — 2026 芯片收入竞速",
        watermark: "DATAMOTION",
      },
      {
        id: "title-end",
        kind: "outro",
        start: Math.max(0, d - 2.4),
        duration: 2.4,
        heading: "数据会说话",
        sub: "DataMotion Studio · 可改数据 · 可导演运镜",
        watermark: "DATAMOTION",
      },
    ],
    focus: [
      {
        id: "focus-1",
        start: d * 0.42,
        duration: d * 0.16,
        target: "leader",
        zoom: 1.18,
        dim: 0.42,
      },
    ],
    milestones: [
      {
        id: "ms-1",
        start: d * 0.33,
        duration: 1.6,
        yearLabel: "转折点",
        title: "关键转折点",
        body: "领先者完成交叉换位，赛道斜率陡然抬升。",
        slow: 0.38,
      },
    ],
  };
}

function markerWeight(t, start, duration, easeName) {
  if (duration <= 0) return 0;
  const u = (t - start) / duration;
  if (u <= 0 || u >= 1) return 0;
  const fade = 0.18;
  let w = 1;
  if (u < fade) w = Easing.inOut(easeName, u / fade);
  else if (u > 1 - fade) w = Easing.inOut(easeName, (1 - u) / fade);
  return w;
}

function buildStoryMap(duration, milestones) {
  const samples = 720;
  const speeds = new Float64Array(samples + 1);
  for (let i = 0; i <= samples; i++) {
    const t = (i / samples) * duration;
    let speed = 1;
    for (const m of milestones || []) {
      const u = (t - m.start) / Math.max(0.001, m.duration);
      if (u >= 0 && u <= 1) {
        const dip = Math.sin(u * Math.PI);
        speed *= 1 - (1 - (m.slow == null ? 0.4 : m.slow)) * dip;
      }
    }
    speeds[i] = Math.max(0.08, speed);
  }
  const cum = new Float64Array(samples + 1);
  for (let i = 1; i <= samples; i++) {
    cum[i] = cum[i - 1] + (speeds[i - 1] + speeds[i]) * 0.5;
  }
  const total = cum[samples] || 1;
  return { samples, duration, cum, total };
}

function storyProgress(map, t, introEnd, outroStart) {
  const duration = map.duration;
  const tt = clamp(t, 0, duration);
  if (tt <= introEnd) return 0;
  if (tt >= outroStart) return 1;
  const a = introEnd / duration;
  const b = outroStart / duration;
  const ia = Math.round(a * map.samples);
  const ib = Math.round(b * map.samples);
  const i = clamp((tt / duration) * map.samples, ia, ib);
  const i0 = Math.floor(i);
  const i1 = Math.min(map.samples, i0 + 1);
  const f = i - i0;
  const c = lerp(map.cum[i0], map.cum[i1], f);
  const c0 = map.cum[ia];
  const c1 = map.cum[ib];
  return saturate((c - c0) / Math.max(1e-6, c1 - c0));
}

function yearAt(progress, years) {
  if (!years || !years.length) return { year: 0, y0: 0, y1: 0, u: 0, index: 0 };
  if (years.length === 1) return { year: years[0], y0: years[0], y1: years[0], u: 0, index: 0 };
  const x = saturate(progress) * (years.length - 1);
  const i = Math.min(years.length - 2, Math.floor(x));
  const u = x - i;
  return { year: lerp(years[i], years[i + 1], u), y0: years[i], y1: years[i + 1], u, index: i };
}

function interpolateSeries(values, years, yearInfo, easeName) {
  const u = Easing.inOut(easeName, yearInfo.u);
  const a = values[yearInfo.index];
  const b = values[Math.min(values.length - 1, yearInfo.index + 1)];
  return lerp(a, b, u);
}

function beatPulse(t, bpm) {
  const beat = fract((t * (bpm || 120)) / 60);
  return Math.exp(-beat * 9);
}

function findFocusTarget(anchors, target) {
  if (!anchors) return null;
  if (target && anchors[target]) return anchors[target];
  if (anchors.leader) return anchors.leader;
  const keys = Object.keys(anchors);
  return keys.length ? anchors[keys[0]] : null;
}

function computeCamera(env, anchors) {
  let zoom = 1;
  let fx = env.width / 2;
  let fy = env.height / 2;
  let dim = 0;
  let weight = 0;
  let targetId = null;
  for (const f of env.markers.focus || []) {
    const w = markerWeight(env.t, f.start, f.duration, env.easing);
    if (w <= 0) continue;
    const anchor = findFocusTarget(anchors, f.target);
    if (!anchor) continue;
    weight = Math.max(weight, w);
    zoom = lerp(zoom, Math.min(f.zoom || 1.18, 1.2), w);
    fx = lerp(fx, anchor.x, w);
    fy = lerp(fy, anchor.y, w);
    dim = Math.max(dim, (f.dim == null ? 0.4 : f.dim) * w);
    targetId = f.target;
  }
  const halfW = env.width / (2 * Math.max(1.001, zoom));
  const halfH = env.height / (2 * Math.max(1.001, zoom));
  fx = clamp(fx, halfW, env.width - halfW);
  fy = clamp(fy, halfH, env.height - halfH);
  return { zoom, fx, fy, dim, weight, targetId };
}

function applyCamera(ctx, env, camera) {
  const pulse = 1 + 0.012 * env.beat;
  ctx.translate(env.width / 2, env.height / 2);
  ctx.scale(pulse, pulse);
  ctx.translate(-env.width / 2, -env.height / 2);
  ctx.translate(env.width / 2, env.height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.fx, -camera.fy);
}

function drawTitleCard(ctx, env, card, kind) {
  const w = markerWeight(env.t, card.start, card.duration, "spring");
  if (w <= 0) return;
  const { width, height, theme } = env;
  ctx.save();
  ctx.globalAlpha = w;
  ctx.fillStyle = withAlpha(theme.bg0, theme.paper ? 0.55 : 0.62);
  ctx.fillRect(0, 0, width, height);

  const rise = (1 - Easing.outBack(w)) * 40;
  ctx.textAlign = "center";
  ctx.fillStyle = theme.accent;
  ctx.font = `700 ${env.portrait ? 18 : 16}px ${env.font}`;
  ctx.fillText(kind === "outro" ? "END CARD" : "DATA STORY", width / 2, height * 0.38 + rise);

  ctx.fillStyle = theme.title;
  ctx.font = `800 ${env.portrait ? 58 : 68}px ${env.font}`;
  wrapFillText(ctx, card.heading || "", width / 2, height * 0.48 + rise, width * 0.82, env.portrait ? 66 : 76);

  ctx.fillStyle = theme.muted;
  ctx.font = `500 ${env.portrait ? 24 : 26}px ${env.font}`;
  ctx.fillText(card.sub || "", width / 2, height * 0.62 + rise);

  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 80, height * 0.54 + rise);
  ctx.lineTo(width / 2 + 80, height * 0.54 + rise);
  ctx.stroke();
  ctx.restore();
}

function wrapFillText(ctx, text, x, y, maxWidth, lineHeight) {
  const chars = String(text).split("");
  let line = "";
  let yy = y;
  for (const ch of chars) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = ch;
      yy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}

function drawWatermark(ctx, env, text) {
  ctx.save();
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = env.theme.muted;
  ctx.font = `700 ${env.portrait ? 16 : 14}px ${env.font}`;
  ctx.textAlign = "left";
  ctx.fillText(text || "DATAMOTION", env.portrait ? 36 : 40, env.portrait ? 48 : 42);
  ctx.textAlign = "right";
  ctx.fillText(env.theme.name, env.width - (env.portrait ? 36 : 40), env.portrait ? 48 : 42);
  ctx.restore();
}

function drawProgressBar(ctx, env) {
  const x = env.portrait ? 36 : 40;
  const y = env.height - (env.portrait ? 42 : 34);
  const w = env.width - x * 2;
  ctx.fillStyle = withAlpha(env.theme.ink, 0.12);
  roundRect(ctx, x, y, w, 6, 3);
  ctx.fill();
  ctx.fillStyle = env.theme.accent;
  roundRect(ctx, x, y, Math.max(6, w * (env.t / env.duration)), 6, 3);
  ctx.fill();
}

function drawCallouts(ctx, env, anchors) {
  for (const m of env.markers.milestones || []) {
    const w = markerWeight(env.t, m.start, m.duration, env.easing);
    if (w <= 0.02) continue;
    const anchor = findFocusTarget(anchors, m.target || "leader") || {
      x: env.width * 0.62,
      y: env.height * 0.42,
    };
    const cardW = env.portrait ? 420 : 380;
    const cardH = env.portrait ? 150 : 132;
    let cx = clamp(anchor.x + 36, 24, env.width - cardW - 24);
    let cy = clamp(anchor.y - cardH - 28, 70, env.height - cardH - 70);
    if (env.portrait) {
      cx = (env.width - cardW) / 2;
      cy = env.height - cardH - 120;
    }
    ctx.save();
    ctx.globalAlpha = w;
    ctx.strokeStyle = env.theme.accent2;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y);
    ctx.lineTo(cx + 24, cy + cardH);
    ctx.stroke();
    ctx.fillStyle = env.theme.accent2;
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, 6, 0, TAU);
    ctx.fill();

    ctx.fillStyle = env.theme.panel;
    roundRect(ctx, cx, cy, cardW, cardH, 16);
    ctx.fill();
    ctx.strokeStyle = withAlpha(env.theme.accent2, 0.8);
    ctx.stroke();
    ctx.fillStyle = env.theme.accent2;
    ctx.font = `700 14px ${env.font}`;
    ctx.textAlign = "left";
    ctx.fillText((m.yearLabel || "MILESTONE") + "  ·  " + (m.title || "事件"), cx + 18, cy + 28);
    ctx.fillStyle = env.theme.ink;
    ctx.font = `600 22px ${env.font}`;
    ctx.fillText(m.title || "", cx + 18, cy + 58);
    ctx.fillStyle = env.theme.muted;
    ctx.font = `500 16px ${env.font}`;
    wrapFillTextLeft(ctx, m.body || "", cx + 18, cy + 86, cardW - 36, 22);
    ctx.restore();
  }
}

function wrapFillTextLeft(ctx, text, x, y, maxWidth, lineHeight) {
  const chars = String(text).split("");
  let line = "";
  let yy = y;
  for (const ch of chars) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = ch;
      yy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}

function dimScene(ctx, env, camera) {
  if (camera.dim <= 0.01) return;
  ctx.save();
  ctx.fillStyle = withAlpha(env.theme.bg0, camera.dim * 0.55);
  ctx.fillRect(0, 0, env.width, env.height);
  ctx.restore();
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let cur = "";
  let q = false;
  const src = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") {
      row.push(cur.trim());
      cur = "";
    } else if (ch === "\n") {
      row.push(cur.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cur = "";
    } else if (ch !== "\r") cur += ch;
  }
  row.push(cur.trim());
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

function csvEscape(v) {
  const s = String(v == null ? "" : v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

DM.TAU = TAU;
DM.clamp = clamp;
DM.lerp = lerp;
DM.invLerp = invLerp;
DM.fract = fract;
DM.saturate = saturate;
DM.hashStr = hashStr;
DM.parseHex = parseHex;
DM.withAlpha = withAlpha;
DM.mixHex = mixHex;
DM.Easing = Easing;
DM.THEMES = THEMES;
DM.SERIES_COLORS = SERIES_COLORS;
DM.formatNumber = formatNumber;
DM.roundRect = roundRect;
DM.drawBackground = drawBackground;
DM.layoutMetrics = layoutMetrics;
DM.defaultMarkers = defaultMarkers;
DM.markerWeight = markerWeight;
DM.buildStoryMap = buildStoryMap;
DM.storyProgress = storyProgress;
DM.yearAt = yearAt;
DM.interpolateSeries = interpolateSeries;
DM.beatPulse = beatPulse;
DM.computeCamera = computeCamera;
DM.applyCamera = applyCamera;
DM.drawTitleCard = drawTitleCard;
DM.drawWatermark = drawWatermark;
DM.drawProgressBar = drawProgressBar;
DM.drawCallouts = drawCallouts;
DM.dimScene = dimScene;
DM.parseCSV = parseCSV;
DM.csvEscape = csvEscape;
DM.templates = DM.templates || {};
