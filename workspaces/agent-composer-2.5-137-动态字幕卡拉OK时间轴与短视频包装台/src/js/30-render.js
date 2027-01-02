(function (global) {
  "use strict";

  var CF = global.CF || (global.CF = {});

  var FONT_ZH = '"Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif';
  var FONT_UI = '"Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif';
  var FONT_SERIF = 'Georgia, "Times New Roman", "Songti SC", serif';
  var FONT_MONO = 'Consolas, "Cascadia Mono", "Courier New", monospace';

  var PARTICLE_COUNT = 54;
  var particles = null;

  function clamp(n, a, b) {
    if (typeof CF.clamp === "function") return CF.clamp(n, a, b);
    return Math.max(a, Math.min(b, n));
  }

  function lerp(a, b, t) {
    if (typeof CF.lerp === "function") return CF.lerp(a, b, t);
    return a + (b - a) * t;
  }

  function hash01(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  function hexToRgb(hex) {
    var s = String(hex || "#ffffff").replace("#", "");
    if (s.length === 3) s = s.charAt(0) + s.charAt(0) + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2);
    var n = parseInt(s, 16);
    if (!isFinite(n)) return { r: 255, g: 255, b: 255 };
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgba(hex, a) {
    var c = hexToRgb(hex);
    return "rgba(" + c.r + "," + c.g + "," + c.b + "," + a + ")";
  }

  function mixHex(a, b, t) {
    var A = hexToRgb(a);
    var B = hexToRgb(b);
    var r = Math.round(lerp(A.r, B.r, t));
    var g = Math.round(lerp(A.g, B.g, t));
    var bl = Math.round(lerp(A.b, B.b, t));
    return "rgb(" + r + "," + g + "," + bl + ")";
  }

  function isCjk(ch) {
    return /[\u3400-\u9fff\u3000-\u303f\uff00-\uffef]/.test(ch);
  }

  function styleOf() {
    var st = (CF.state && CF.state.style) || {};
    return {
      fontSize: st.fontSize == null ? 58 : Number(st.fontSize) || 58,
      posY: st.posY == null ? 0.7 : Number(st.posY),
      primary: st.primary || "#ffffff",
      highlight: st.highlight || "#ffe14a",
      stroke: st.stroke,
      shadow: st.shadow,
      capsule: !!st.capsule,
      strokeColor: st.strokeColor || "#000000"
    };
  }

  function posYOf(style) {
    var y = style.posY;
    if (!isFinite(y)) y = 0.7;
    if (y > 1) y = y / 100;
    return clamp(y, 0.08, 0.94);
  }

  function layoutScale(w, h) {
    return Math.min(w, h) / 720;
  }

  function strokeWidthOf(style, scale, tpl) {
    var n = style.stroke;
    if (typeof n === "string" && n.charAt(0) === "#") n = tpl === "mrbeast" ? 8 : 4;
    n = Number(n);
    if (!isFinite(n)) n = tpl === "mrbeast" ? 8 : 3;
    if (tpl === "mrbeast") n = Math.max(n, 5);
    if (tpl === "cinema") n = Math.min(n, 3);
    if (tpl === "news") n = Math.min(n, 2);
    return Math.max(0, n * scale);
  }

  function strokeColorOf(style) {
    if (typeof style.stroke === "string" && style.stroke.charAt(0) === "#") return style.stroke;
    return style.strokeColor || "#000000";
  }

  function shadowBlurOf(style, scale) {
    var n = style.shadow;
    if (typeof n === "string") n = 12;
    n = Number(n);
    if (!isFinite(n)) n = 12;
    return Math.max(0, n * scale);
  }

  function fontPx(style, w, h, mul) {
    return Math.max(16, style.fontSize * layoutScale(w, h) * (mul || 1));
  }

  if (typeof CF.easeOutCubic !== "function") {
    CF.easeOutCubic = function (t) {
      t = clamp(t, 0, 1);
      return 1 - Math.pow(1 - t, 3);
    };
  }

  if (typeof CF.spring !== "function") {
    CF.spring = function (t) {
      t = clamp(t, 0, 1);
      return 1 - Math.exp(-6.4 * t) * Math.cos(10.2 * t);
    };
  }

  if (typeof CF.roundRect !== "function") {
    CF.roundRect = function (ctx, x, y, w, h, r) {
      var rr = Math.max(0, Math.min(r || 0, Math.abs(w) / 2, Math.abs(h) / 2));
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    };
  }

  function tokenText(tok) {
    if (tok == null) return "";
    if (typeof tok === "string") return tok;
    return String(tok.text || tok.word || tok.zh || "");
  }

  if (typeof CF.wrapTokens !== "function") {
    CF.wrapTokens = function (ctx, tokens, maxWidth, gap) {
      tokens = tokens || [];
      gap = gap == null ? 0 : gap;
      var lines = [];
      var line = [];
      var lineW = 0;
      function pushLine() {
        if (line.length) lines.push(line);
        line = [];
        lineW = 0;
      }
      for (var i = 0; i < tokens.length; i++) {
        var tok = tokens[i];
        var text = tokenText(tok);
        if (!text) continue;
        var tw = ctx.measureText(text).width;
        if (tw > maxWidth && text.length > 1) {
          pushLine();
          var buf = "";
          for (var c = 0; c < text.length; c++) {
            var next = buf + text.charAt(c);
            if (buf && ctx.measureText(next).width > maxWidth) {
              var piece = typeof tok === "string" ? buf : Object.assign({}, tok, { text: buf });
              lines.push([piece]);
              buf = text.charAt(c);
            } else {
              buf = next;
            }
          }
          if (buf) {
            var last = typeof tok === "string" ? buf : Object.assign({}, tok, { text: buf });
            line = [last];
            lineW = ctx.measureText(buf).width;
          }
          continue;
        }
        var add = (line.length ? gap : 0) + tw;
        if (line.length && lineW + add > maxWidth) pushLine();
        line.push(tok);
        lineW += (line.length > 1 ? gap : 0) + tw;
      }
      pushLine();
      return lines;
    };
  }

  function localGetCueAt(cues, t) {
    cues = cues || [];
    t = Number(t) || 0;
    var hit = null;
    for (var i = 0; i < cues.length; i++) {
      var c = cues[i];
      if (!c) continue;
      var start = c.start != null ? c.start : c.s;
      var end = c.end != null ? c.end : c.e;
      start = Number(start) || 0;
      end = Number(end) || 0;
      if (t >= start && t <= end) hit = c;
    }
    return hit;
  }

  function cueWords(cue) {
    if (!cue) return [];
    if (Array.isArray(cue.words) && cue.words.length) {
      return cue.words.map(function (w, i) {
        var text = tokenText(w);
        var start = w.start != null ? Number(w.start) : Number(cue.start) || 0;
        var end = w.end != null ? Number(w.end) : start + 0.12;
        return {
          text: text,
          start: start,
          end: Math.max(start + 0.04, end),
          highlight: !!(w.highlight || w.hl || w.emphasis),
          index: i
        };
      }).filter(function (w) { return w.text; });
    }
    var zh = String(cue.zh || cue.text || "");
    var clean = zh.replace(/\*/g, "");
    var start = Number(cue.start) || 0;
    var end = Number(cue.end) || start + 1;
    var chars = [];
    var marked = false;
    for (var i = 0; i < zh.length; i++) {
      var ch = zh.charAt(i);
      if (ch === "*") {
        marked = !marked;
        continue;
      }
      if (/\s/.test(ch)) continue;
      chars.push({ ch: ch, highlight: marked });
    }
    if (!chars.length) {
      for (var k = 0; k < clean.length; k++) {
        if (!/\s/.test(clean.charAt(k))) chars.push({ ch: clean.charAt(k), highlight: false });
      }
    }
    var dur = Math.max(0.12, end - start);
    return chars.map(function (item, idx) {
      var a = start + (idx / chars.length) * dur;
      var b = start + ((idx + 1) / chars.length) * dur;
      return { text: item.ch, start: a, end: b, highlight: item.highlight, index: idx };
    });
  }

  function localGetWordAt(cue, t) {
    var words = cueWords(cue);
    t = Number(t) || 0;
    var last = null;
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (t >= w.start && t < w.end) return w;
      if (t >= w.end) last = w;
    }
    if (cue && t >= (Number(cue.start) || 0) && t <= (Number(cue.end) || 0)) return last;
    return null;
  }

  if (typeof CF.getCueAt !== "function") {
    CF.getCueAt = function (cues, t) {
      if (typeof cues === "number" && t == null) {
        t = cues;
        cues = (CF.state && CF.state.cues) || [];
      }
      if (!Array.isArray(cues)) {
        t = cues;
        cues = (CF.state && CF.state.cues) || [];
      }
      return localGetCueAt(cues, t);
    };
  }

  if (typeof CF.getWordAt !== "function") {
    CF.getWordAt = function (cue, t) {
      if (cue && typeof cue === "object" && cue.words) return localGetWordAt(cue, t);
      if (typeof cue === "number") {
        t = cue;
        cue = resolveCue(t);
      }
      return localGetWordAt(cue, t);
    };
  }

  function resolveCue(t) {
    var cues = (CF.state && CF.state.cues) || [];
    if (typeof CF.getCueAt === "function") {
      var r = null;
      try {
        r = CF.getCueAt(cues, t);
      } catch (err) {
        r = null;
      }
      if (r && typeof r === "object" && !Array.isArray(r)) return r;
      if (r == null) {
        try {
          var alt = CF.getCueAt(t);
          if (alt && typeof alt === "object" && !Array.isArray(alt) && (alt.zh || alt.words || alt.start != null)) {
            return alt;
          }
        } catch (err2) {}
        if (CF.getCueAt.length >= 2) return null;
      }
    }
    return localGetCueAt(cues, t);
  }

  function resolveWord(cue, t) {
    if (!cue) return null;
    if (typeof CF.getWordAt === "function") {
      var r = null;
      try {
        if (CF.getWordAt.length >= 2) r = CF.getWordAt(cue, t);
        else r = CF.getWordAt(t);
      } catch (err) {
        try { r = CF.getWordAt(cue, t); } catch (err2) { r = null; }
      }
      if (r && typeof r === "object") return r;
    }
    return localGetWordAt(cue, t);
  }

  function wordProgress(word, t) {
    if (!word) return 0;
    if (t <= word.start) return 0;
    if (t >= word.end) return 1;
    return clamp((t - word.start) / Math.max(0.04, word.end - word.start), 0, 1);
  }

  function activeWordIndex(words, t) {
    var idx = -1;
    for (var i = 0; i < words.length; i++) {
      if (t >= words[i].start && t < words[i].end) return i;
      if (t >= words[i].end) idx = i;
    }
    return idx;
  }

  CF.previewSize = function () {
    var aspect = (CF.state && CF.state.aspect) || "9:16";
    if (aspect === "16:9") return { w: 1280, h: 720 };
    if (aspect === "1:1") return { w: 1080, h: 1080 };
    return { w: 720, h: 1280 };
  };

  function ensureParticles() {
    if (particles) return particles;
    particles = [];
    for (var i = 0; i < PARTICLE_COUNT; i++) {
      particles.push({
        x: hash01(i * 3.1 + 0.2),
        y: hash01(i * 5.7 + 1.4),
        z: 0.35 + hash01(i * 9.2) * 0.65,
        s: 0.6 + hash01(i * 2.8) * 1.8,
        p: hash01(i * 11.3) * Math.PI * 2,
        vx: (hash01(i * 4.4) - 0.5) * 0.035,
        vy: -0.012 - hash01(i * 6.6) * 0.03
      });
    }
    return particles;
  }

  function coverRect(sw, sh, dw, dh, zoom, panX, panY) {
    zoom = zoom || 1;
    var scale = Math.max(dw / Math.max(1, sw), dh / Math.max(1, sh)) * zoom;
    var w = sw * scale;
    var h = sh * scale;
    return {
      x: (dw - w) / 2 + (panX || 0),
      y: (dh - h) / 2 + (panY || 0),
      w: w,
      h: h
    };
  }

  function drawVignette(ctx, w, h, strength) {
    var g = ctx.createRadialGradient(w * 0.5, h * 0.46, Math.min(w, h) * 0.18, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(0.62, "rgba(0,0,0," + (0.12 * strength) + ")");
    g.addColorStop(1, "rgba(0,0,0," + (0.62 * strength) + ")");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function drawMediaCover(ctx, t, w, h) {
    var media = (CF.state && CF.state.media) || {};
    if (media.kind === "video" && media.videoEl) {
      var v = media.videoEl;
      if (v.readyState >= 2 && v.videoWidth > 0) {
        var box = coverRect(v.videoWidth, v.videoHeight, w, h, 1, 0, 0);
        try {
          ctx.drawImage(v, box.x, box.y, box.w, box.h);
          ctx.fillStyle = "rgba(4,8,16,0.18)";
          ctx.fillRect(0, 0, w, h);
          drawVignette(ctx, w, h, 0.85);
          return true;
        } catch (err) {
          return false;
        }
      }
    }
    if (media.kind === "image" && media.image) {
      var img = media.image;
      var iw = img.naturalWidth || img.width;
      var ih = img.naturalHeight || img.height;
      if (iw > 0 && ih > 0 && img.complete !== false) {
        var zoom = 1.05 + 0.07 * (0.5 + 0.5 * Math.sin(t * 0.17));
        var panX = Math.sin(t * 0.09) * w * 0.028;
        var panY = Math.cos(t * 0.07) * h * 0.022;
        var ibox = coverRect(iw, ih, w, h, zoom, panX, panY);
        try {
          ctx.drawImage(img, ibox.x, ibox.y, ibox.w, ibox.h);
          ctx.fillStyle = "rgba(4,8,16,0.16)";
          ctx.fillRect(0, 0, w, h);
          drawVignette(ctx, w, h, 0.9);
          return true;
        } catch (err2) {
          return false;
        }
      }
    }
    return false;
  }

  function drawPerspectiveGrid(ctx, t, w, h) {
    var horizon = h * 0.58;
    var vanishX = w * 0.5;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizon, w, h - horizon);
    ctx.clip();

    var floor = ctx.createLinearGradient(0, horizon, 0, h);
    floor.addColorStop(0, "rgba(18, 42, 78, 0.0)");
    floor.addColorStop(0.18, "rgba(12, 36, 68, 0.28)");
    floor.addColorStop(1, "rgba(4, 10, 22, 0.55)");
    ctx.fillStyle = floor;
    ctx.fillRect(0, horizon, w, h - horizon);

    ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.0014);
    var cols = 18;
    for (var i = -cols; i <= cols; i++) {
      var xBottom = vanishX + i * (w / 11);
      var alpha = 0.08 + 0.1 * (1 - Math.abs(i) / cols);
      ctx.strokeStyle = "rgba(92, 196, 255," + alpha + ")";
      ctx.beginPath();
      ctx.moveTo(vanishX, horizon);
      ctx.lineTo(xBottom, h + 8);
      ctx.stroke();
    }

    var rows = 16;
    var drift = (t * 0.18) % 1;
    for (var r = 0; r < rows; r++) {
      var u = (r + drift) / rows;
      var y = horizon + Math.pow(u, 1.55) * (h - horizon);
      var fade = 0.05 + u * 0.22;
      ctx.strokeStyle = "rgba(110, 210, 255," + fade + ")";
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();

    var haze = ctx.createLinearGradient(0, horizon - h * 0.08, 0, horizon + h * 0.1);
    haze.addColorStop(0, "rgba(40, 90, 150, 0)");
    haze.addColorStop(0.5, "rgba(70, 150, 210, 0.12)");
    haze.addColorStop(1, "rgba(20, 40, 70, 0)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, horizon - h * 0.08, w, h * 0.18);
  }

  function drawLattice(ctx, t, w, h) {
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = "rgba(120, 210, 255, 0.55)";
    ctx.lineWidth = 1;
    var step = Math.max(28, Math.min(w, h) * 0.055);
    var ox = (t * 8) % step;
    var oy = (t * 5) % step;
    ctx.beginPath();
    for (var x = -step + ox; x < w + step; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x + h * 0.18, h * 0.56);
    }
    for (var y = -step + oy; y < h * 0.58; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawParticles(ctx, t, w, h) {
    var list = ensureParticles();
    var pts = [];
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      var x = ((p.x + p.vx * t + Math.sin(t * 0.23 + p.p) * 0.02) % 1 + 1) % 1;
      var y = ((p.y + p.vy * t + Math.cos(t * 0.19 + p.p) * 0.015) % 1 + 1) % 1;
      pts.push({
        x: x * w,
        y: y * h,
        z: p.z,
        s: p.s * (0.7 + p.z),
        a: 0.25 + p.z * 0.55
      });
    }
    ctx.save();
    var maxDist = Math.min(w, h) * 0.16;
    for (var a = 0; a < pts.length; a++) {
      for (var b = a + 1; b < pts.length; b++) {
        var dx = pts[a].x - pts[b].x;
        var dy = pts[a].y - pts[b].y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < maxDist) {
          var la = (1 - d / maxDist) * 0.22 * Math.min(pts[a].z, pts[b].z);
          ctx.strokeStyle = "rgba(90, 200, 255," + la + ")";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(pts[a].x, pts[a].y);
          ctx.lineTo(pts[b].x, pts[b].y);
          ctx.stroke();
        }
      }
    }
    for (var k = 0; k < pts.length; k++) {
      var q = pts[k];
      var rad = q.s * layoutScale(w, h) * 1.6;
      var glow = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, rad * 4);
      glow.addColorStop(0, "rgba(180, 230, 255," + (0.55 * q.a) + ")");
      glow.addColorStop(0.35, "rgba(70, 170, 255," + (0.18 * q.a) + ")");
      glow.addColorStop(1, "rgba(40, 90, 160, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(q.x, q.y, rad * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(220, 242, 255," + (0.55 + q.a * 0.35) + ")";
      ctx.beginPath();
      ctx.arc(q.x, q.y, Math.max(1.1, rad * 0.55), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawScanBeams(ctx, t, w, h) {
    ctx.save();
    var y1 = ((t * 0.065) % 1.25 - 0.12) * h;
    var band = ctx.createLinearGradient(0, y1 - h * 0.08, 0, y1 + h * 0.08);
    band.addColorStop(0, "rgba(80, 180, 255, 0)");
    band.addColorStop(0.5, "rgba(120, 210, 255, 0.10)");
    band.addColorStop(1, "rgba(80, 180, 255, 0)");
    ctx.fillStyle = band;
    ctx.fillRect(0, y1 - h * 0.08, w, h * 0.16);

    var x2 = ((t * 0.04 + 0.35) % 1.3 - 0.15) * w;
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(-0.42);
    ctx.translate(-w * 0.5, -h * 0.5);
    var beam = ctx.createLinearGradient(x2 - w * 0.08, 0, x2 + w * 0.08, 0);
    beam.addColorStop(0, "rgba(90, 160, 255, 0)");
    beam.addColorStop(0.5, "rgba(160, 220, 255, 0.08)");
    beam.addColorStop(1, "rgba(90, 160, 255, 0)");
    ctx.fillStyle = beam;
    ctx.fillRect(x2 - w * 0.08, -h, w * 0.16, h * 3);
    ctx.restore();
  }

  function drawOrbs(ctx, t, w, h) {
    var orbs = [
      { x: 0.22 + Math.sin(t * 0.11) * 0.04, y: 0.2 + Math.cos(t * 0.09) * 0.03, r: 0.42, c: "rgba(36, 92, 168, 0.28)" },
      { x: 0.78 + Math.cos(t * 0.08) * 0.03, y: 0.28 + Math.sin(t * 0.12) * 0.04, r: 0.36, c: "rgba(18, 120, 140, 0.18)" },
      { x: 0.5 + Math.sin(t * 0.06) * 0.05, y: 0.72, r: 0.5, c: "rgba(20, 40, 90, 0.22)" }
    ];
    for (var i = 0; i < orbs.length; i++) {
      var o = orbs[i];
      var g = ctx.createRadialGradient(o.x * w, o.y * h, 0, o.x * w, o.y * h, o.r * Math.max(w, h));
      g.addColorStop(0, o.c);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  }

  CF.drawBackground = function (ctx, t, w, h) {
    t = Number(t) || 0;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (drawMediaCover(ctx, t, w, h)) {
      ctx.restore();
      return;
    }

    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#05070d");
    bg.addColorStop(0.38, "#0a1424");
    bg.addColorStop(0.7, "#07101c");
    bg.addColorStop(1, "#03050a");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    drawOrbs(ctx, t, w, h);
    drawLattice(ctx, t, w, h);
    drawPerspectiveGrid(ctx, t, w, h);
    drawParticles(ctx, t, w, h);
    drawScanBeams(ctx, t, w, h);

    var topFade = ctx.createLinearGradient(0, 0, 0, h * 0.18);
    topFade.addColorStop(0, "rgba(0,0,0,0.28)");
    topFade.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = topFade;
    ctx.fillRect(0, 0, w, h * 0.18);

    drawVignette(ctx, w, h, 1);
    ctx.restore();
  };

  function gapBetween(a, b, fontSize, tpl) {
    if (!b) return 0;
    var last = tokenText(a).slice(-1);
    var first = tokenText(b).slice(0, 1);
    if (tpl === "mrbeast") return fontSize * 0.22;
    if (tpl === "cinema") return fontSize * 0.18;
    if (tpl === "karaoke") return isCjk(last) && isCjk(first) ? fontSize * 0.1 : fontSize * 0.22;
    if (tpl === "typewriter") return isCjk(last) && isCjk(first) ? fontSize * 0.02 : fontSize * 0.18;
    if (tpl === "cyber") return fontSize * 0.14;
    return isCjk(last) && isCjk(first) ? fontSize * 0.08 : fontSize * 0.2;
  }

  function measureLine(ctx, items, fontSize, tpl) {
    var w = 0;
    for (var i = 0; i < items.length; i++) {
      var tw = ctx.measureText(tokenText(items[i])).width;
      items[i]._w = tw;
      w += tw;
      if (i < items.length - 1) w += gapBetween(items[i], items[i + 1], fontSize, tpl);
    }
    return w;
  }

  function wrapWords(ctx, words, maxWidth, fontSize, tpl) {
    var lines = [];
    var line = [];
    var lineW = 0;
    for (var i = 0; i < words.length; i++) {
      var word = words[i];
      var tw = ctx.measureText(word.text).width;
      var gap = line.length ? gapBetween(line[line.length - 1], word, fontSize, tpl) : 0;
      if (line.length && lineW + gap + tw > maxWidth) {
        lines.push({ items: line, width: lineW });
        line = [word];
        lineW = tw;
      } else {
        line.push(word);
        lineW += gap + tw;
      }
    }
    if (line.length) lines.push({ items: line, width: lineW });
    for (var li = 0; li < lines.length; li++) {
      lines[li].width = measureLine(ctx, lines[li].items, fontSize, tpl);
    }
    return lines;
  }

  function wrapPlain(ctx, text, maxWidth) {
    text = String(text || "").trim();
    if (!text) return [];
    var latin = /[A-Za-z]/.test(text) && text.indexOf(" ") >= 0;
    var tokens = latin ? text.split(/\s+/) : text.split("");
    var lines = [];
    var cur = "";
    for (var i = 0; i < tokens.length; i++) {
      var piece = latin ? (cur ? cur + " " + tokens[i] : tokens[i]) : cur + tokens[i];
      if (cur && ctx.measureText(piece).width > maxWidth) {
        lines.push(cur);
        cur = tokens[i];
      } else {
        cur = piece;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function applyShadow(ctx, style, scale, color) {
    var blur = shadowBlurOf(style, scale);
    if (blur <= 0) {
      ctx.shadowBlur = 0;
      ctx.shadowColor = "transparent";
      return;
    }
    ctx.shadowColor = color || "rgba(0,0,0,0.72)";
    ctx.shadowBlur = blur;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(1, scale * 2);
  }

  function clearShadow(ctx) {
    ctx.shadowBlur = 0;
    ctx.shadowColor = "transparent";
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }

  function strokeFillText(ctx, text, x, y, fill, strokeW, strokeColor) {
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    ctx.lineCap = "round";
    if (strokeW > 0) {
      ctx.strokeStyle = strokeColor || "#000";
      ctx.lineWidth = strokeW;
      ctx.strokeText(text, x, y);
    }
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
  }

  function drawCapsule(ctx, cx, cy, bw, bh, radius, alpha) {
    ctx.save();
    clearShadow(ctx);
    CF.roundRect(ctx, cx - bw / 2, cy - bh / 2, bw, bh, radius);
    ctx.fillStyle = "rgba(6, 10, 18," + (alpha == null ? 0.48 : alpha) + ")";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.restore();
  }

  function cueEnvelope(cue, t) {
    var start = Number(cue.start) || 0;
    var end = Number(cue.end) || start + 1;
    if (t < start || t > end + 0.001) return 0;
    var inn = t - start < 0.08 ? 0.72 + 0.28 * ((t - start) / 0.08) : 1;
    var out = end - t < 0.1 ? Math.max(0.35, (end - t) / 0.1) : 1;
    return Math.min(inn, out);
  }

  function englishOf(cue) {
    return String((cue && (cue.en || cue.english || cue.enText)) || "").trim();
  }

  function maxTextWidth(w) {
    var aspect = (CF.state && CF.state.aspect) || "9:16";
    if (aspect === "9:16") return w * 0.74;
    return w * 0.86;
  }

  function blockMetrics(zhLines, enLines, zhSize, enSize, zhLH, enLH, gap) {
    var zhH = zhLines.length * zhLH;
    var enH = enLines.length * enLH;
    return {
      zhH: zhH,
      enH: enH,
      total: zhH + (zhLines.length && enLines.length ? gap : 0) + enH
    };
  }

  function drawEnglishLines(ctx, lines, cx, y, lineH, fill, strokeW, strokeColor) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (var i = 0; i < lines.length; i++) {
      strokeFillText(ctx, lines[i], cx, y + i * lineH, fill, strokeW, strokeColor);
    }
  }

  function layoutCaption(ctx, cue, t, w, h, tpl) {
    var style = styleOf();
    var scale = layoutScale(w, h);
    var zhSize = fontPx(style, w, h, tpl === "mrbeast" ? 1.08 : tpl === "news" ? 0.86 : 1);
    var enSize = zhSize * (tpl === "cinema" ? 0.42 : tpl === "mrbeast" ? 0.38 : 0.4);
    var words = cueWords(cue);
    var maxW = maxTextWidth(w);
    if (tpl === "mrbeast") {
      ctx.font = "900 " + zhSize + "px " + FONT_ZH;
    } else if (tpl === "typewriter") {
      ctx.font = "700 " + zhSize + "px " + FONT_MONO;
    } else if (tpl === "cinema") {
      ctx.font = "600 " + zhSize + "px " + FONT_ZH;
    } else if (tpl === "news") {
      ctx.font = "800 " + zhSize + "px " + FONT_ZH;
    } else {
      ctx.font = "800 " + zhSize + "px " + FONT_ZH;
    }
    var zhLines = wrapWords(ctx, words, maxW, zhSize, tpl);
    var enFont = tpl === "cinema"
      ? "italic 500 " + enSize + "px " + FONT_SERIF
      : (tpl === "typewriter" ? "500 " + enSize + "px " + FONT_MONO : "600 " + enSize + "px " + FONT_UI);
    ctx.font = enFont;
    var enLines = wrapPlain(ctx, englishOf(cue), maxW);
    var zhLH = zhSize * (tpl === "mrbeast" ? 1.34 : 1.28);
    var enLH = enSize * 1.34;
    var gap = zhSize * 0.34;
    var metrics = blockMetrics(zhLines, enLines, zhSize, enSize, zhLH, enLH, gap);
    var cy = h * posYOf(style);
    var maxLine = 0;
    for (var i = 0; i < zhLines.length; i++) maxLine = Math.max(maxLine, zhLines[i].width);
    ctx.font = enFont;
    for (var j = 0; j < enLines.length; j++) maxLine = Math.max(maxLine, ctx.measureText(enLines[j]).width);
    return {
      style: style,
      scale: scale,
      zhSize: zhSize,
      enSize: enSize,
      words: words,
      zhLines: zhLines,
      enLines: enLines,
      enFont: enFont,
      zhLH: zhLH,
      enLH: enLH,
      gap: gap,
      metrics: metrics,
      cx: w * 0.5,
      cy: cy,
      maxLine: maxLine,
      maxW: maxW,
      strokeW: strokeWidthOf(style, scale, tpl),
      strokeColor: strokeColorOf(style),
      active: activeWordIndex(words, t),
      current: resolveWord(cue, t),
      alpha: cueEnvelope(cue, t)
    };
  }

  function drawMrBeast(ctx, cue, t, w, h) {
    var L = layoutCaption(ctx, cue, t, w, h, "mrbeast");
    var style = L.style;
    ctx.save();
    ctx.globalAlpha = L.alpha;
    var top = L.cy - L.metrics.total / 2;
    if (style.capsule) {
      drawCapsule(ctx, L.cx, L.cy, Math.min(w * 0.92, L.maxLine + L.zhSize * 1.15), L.metrics.total + L.zhSize * 0.7, L.zhSize * 0.38, 0.5);
    }
    ctx.font = "900 " + L.zhSize + "px " + FONT_ZH;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    var y = top + L.zhLH / 2;
    for (var li = 0; li < L.zhLines.length; li++) {
      var line = L.zhLines[li];
      var x = L.cx - line.width / 2;
      for (var i = 0; i < line.items.length; i++) {
        var word = line.items[i];
        var tw = word._w;
        var isNow = L.words[L.active] === word || (L.current && L.current.text === word.text && t >= word.start && t < word.end);
        if (L.active >= 0) isNow = word.index === L.words[L.active].index && t >= word.start && t <= word.end + 0.001;
        var fill = (isNow || word.highlight) ? style.highlight : style.primary;
        var scale = 1;
        if (isNow) {
          var popT = clamp((t - word.start) / 0.18, 0, 1);
          scale = 1 + 0.28 * CF.spring(popT);
        } else if (word.highlight) {
          scale = 1.04;
        }
        var cx = x + tw / 2;
        ctx.save();
        ctx.translate(cx, y);
        ctx.scale(scale, scale);
        applyShadow(ctx, style, L.scale, "rgba(0,0,0,0.78)");
        strokeFillText(ctx, word.text, 0, 0, fill, L.strokeW, L.strokeColor);
        ctx.restore();
        x += tw + (i < line.items.length - 1 ? gapBetween(word, line.items[i + 1], L.zhSize, "mrbeast") : 0);
      }
      y += L.zhLH;
    }
    if (L.enLines.length) {
      ctx.font = L.enFont;
      applyShadow(ctx, style, L.scale * 0.7, "rgba(0,0,0,0.7)");
      drawEnglishLines(ctx, L.enLines, L.cx, y - L.zhLH / 2 + L.gap + L.enLH / 2, L.enLH, "rgba(255,255,255,0.92)", Math.max(2, L.strokeW * 0.35), L.strokeColor);
    }
    ctx.restore();
  }

  function drawKaraoke(ctx, cue, t, w, h) {
    var L = layoutCaption(ctx, cue, t, w, h, "karaoke");
    var style = L.style;
    ctx.save();
    ctx.globalAlpha = L.alpha;
    var top = L.cy - L.metrics.total / 2;
    if (style.capsule) {
      drawCapsule(ctx, L.cx, L.cy, Math.min(w * 0.92, L.maxLine + L.zhSize * 1.05), L.metrics.total + L.zhSize * 0.62, L.zhSize * 0.34, 0.46);
    }
    ctx.font = "800 " + L.zhSize + "px " + FONT_ZH;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    var y = top + L.zhLH / 2;
    var beat = 1 + 0.035 * Math.sin(t * Math.PI * 4);
    for (var li = 0; li < L.zhLines.length; li++) {
      var line = L.zhLines[li];
      var x = L.cx - line.width / 2;
      for (var i = 0; i < line.items.length; i++) {
        var word = line.items[i];
        var tw = word._w;
        var prog = wordProgress(word, t);
        var spoken = t >= word.end;
        var current = t >= word.start && t < word.end;
        ctx.save();
        if (current) {
          ctx.translate(x + tw / 2, y);
          ctx.scale(beat, beat);
          ctx.translate(-(x + tw / 2), -y);
        }
        applyShadow(ctx, style, L.scale, "rgba(0,0,0,0.7)");
        strokeFillText(ctx, word.text, x, y, style.primary, L.strokeW, L.strokeColor);
        var fillAmt = spoken ? 1 : (current ? prog : 0);
        if (fillAmt > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x - L.strokeW, y - L.zhSize * 0.7, tw * fillAmt + L.strokeW, L.zhSize * 1.4);
          ctx.clip();
          clearShadow(ctx);
          ctx.fillStyle = word.highlight ? mixHex(style.highlight, "#ffffff", 0.12) : style.highlight;
          ctx.fillText(word.text, x, y);
          ctx.restore();
          if (L.strokeW > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(x - L.strokeW, y - L.zhSize * 0.7, tw * fillAmt + L.strokeW, L.zhSize * 1.4);
            ctx.clip();
            ctx.lineJoin = "round";
            ctx.strokeStyle = L.strokeColor;
            ctx.lineWidth = L.strokeW;
            ctx.strokeText(word.text, x, y);
            ctx.fillStyle = word.highlight ? mixHex(style.highlight, "#ffffff", 0.12) : style.highlight;
            ctx.fillText(word.text, x, y);
            ctx.restore();
          }
        }
        if (current) {
          clearShadow(ctx);
          ctx.fillStyle = rgba(style.highlight, 0.9);
          ctx.fillRect(x, y + L.zhSize * 0.52, tw * prog, Math.max(3, L.scale * 3.2));
        }
        ctx.restore();
        x += tw + (i < line.items.length - 1 ? gapBetween(word, line.items[i + 1], L.zhSize, "karaoke") : 0);
      }
      y += L.zhLH;
    }
    if (L.enLines.length) {
      ctx.font = L.enFont;
      ctx.textAlign = "center";
      applyShadow(ctx, style, L.scale * 0.6, "rgba(0,0,0,0.65)");
      var cueProg = clamp((t - cue.start) / Math.max(0.1, cue.end - cue.start), 0, 1);
      drawEnglishLines(ctx, L.enLines, L.cx, y - L.zhLH / 2 + L.gap + L.enLH / 2, L.enLH, rgba(style.primary, 0.55 + 0.4 * cueProg), Math.max(1.5, L.strokeW * 0.3), L.strokeColor);
    }
    ctx.restore();
  }

  function drawCinema(ctx, cue, t, w, h) {
    var L = layoutCaption(ctx, cue, t, w, h, "cinema");
    var style = L.style;
    ctx.save();
    ctx.globalAlpha = L.alpha;
    var maskTop = Math.min(h * 0.52, L.cy - L.metrics.total * 1.15);
    var mask = ctx.createLinearGradient(0, maskTop, 0, h);
    mask.addColorStop(0, "rgba(0,0,0,0)");
    mask.addColorStop(0.28, "rgba(0,0,0,0.28)");
    mask.addColorStop(0.62, "rgba(0,0,0,0.58)");
    mask.addColorStop(1, "rgba(0,0,0,0.72)");
    ctx.fillStyle = mask;
    ctx.fillRect(0, maskTop, w, h - maskTop);

    if (style.capsule) {
      drawCapsule(ctx, L.cx, L.cy, Math.min(w * 0.9, L.maxLine + L.zhSize * 1.3), L.metrics.total + L.zhSize * 0.55, L.zhSize * 0.18, 0.28);
    }

    var tracking = L.zhSize * 0.16;
    ctx.font = "600 " + L.zhSize + "px " + FONT_ZH;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    var top = L.cy - L.metrics.total / 2;
    var y = top + L.zhLH / 2 + (1 - L.alpha) * L.zhSize * 0.18;
    for (var li = 0; li < L.zhLines.length; li++) {
      var chars = [];
      var line = L.zhLines[li];
      for (var i = 0; i < line.items.length; i++) {
        var tx = line.items[i].text;
        for (var c = 0; c < tx.length; c++) chars.push({ ch: tx.charAt(c), word: line.items[i] });
        if (i < line.items.length - 1) chars.push({ ch: "", gap: true, word: line.items[i] });
      }
      var totalW = 0;
      for (var k = 0; k < chars.length; k++) {
        if (chars[k].gap) totalW += L.zhSize * 0.18;
        else totalW += ctx.measureText(chars[k].ch).width + tracking;
      }
      totalW -= tracking;
      var x = L.cx - totalW / 2;
      for (var n = 0; n < chars.length; n++) {
        if (chars[n].gap) {
          x += L.zhSize * 0.18;
          continue;
        }
        var word = chars[n].word;
        var isNow = t >= word.start && t < word.end;
        var fill = (isNow || word.highlight) ? style.highlight : style.primary;
        applyShadow(ctx, style, L.scale * 0.85, "rgba(0,0,0,0.8)");
        strokeFillText(ctx, chars[n].ch, x, y, fill, L.strokeW, L.strokeColor);
        x += ctx.measureText(chars[n].ch).width + tracking;
      }
      y += L.zhLH;
    }
    if (L.enLines.length) {
      ctx.font = L.enFont;
      ctx.textAlign = "center";
      applyShadow(ctx, style, L.scale * 0.55, "rgba(0,0,0,0.75)");
      drawEnglishLines(ctx, L.enLines, L.cx, y - L.zhLH / 2 + L.gap + L.enLH / 2, L.enLH, "rgba(236, 232, 220, 0.9)", Math.max(1, L.strokeW * 0.4), "rgba(0,0,0,0.7)");
    }
    ctx.restore();
  }

  function drawCyber(ctx, cue, t, w, h) {
    var L = layoutCaption(ctx, cue, t, w, h, "cyber");
    var style = L.style;
    var breath = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 3.1));
    ctx.save();
    ctx.globalAlpha = L.alpha;
    var top = L.cy - L.metrics.total / 2;
    if (style.capsule) {
      drawCapsule(ctx, L.cx, L.cy, Math.min(w * 0.92, L.maxLine + L.zhSize * 1.1), L.metrics.total + L.zhSize * 0.66, L.zhSize * 0.22, 0.42);
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top - L.zhSize * 0.4, w, L.metrics.total + L.zhSize * 0.9);
    ctx.clip();
    ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
    for (var sy = Math.floor(top - L.zhSize); sy < top + L.metrics.total + L.zhSize; sy += 3) {
      ctx.fillRect(0, sy, w, 1);
    }
    ctx.restore();

    ctx.font = "800 " + L.zhSize + "px " + FONT_ZH;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    var y = top + L.zhLH / 2;
    var glitchGate = Math.sin(t * 41.7) * Math.sin(t * 17.3);
    for (var li = 0; li < L.zhLines.length; li++) {
      var line = L.zhLines[li];
      var x = L.cx - line.width / 2;
      for (var i = 0; i < line.items.length; i++) {
        var word = line.items[i];
        var tw = word._w;
        var isNow = t >= word.start && t < word.end;
        var fill = (isNow || word.highlight) ? style.highlight : style.primary;
        var gx = 0;
        var gy = 0;
        if (isNow && glitchGate > 0.86) {
          gx = (hash01(Math.floor(t * 30) + i) > 0.5 ? 1 : -1) * (1 + Math.floor(hash01(t * 9 + i) * 2));
          gy = hash01(t * 11 + i) > 0.5 ? 1 : -1;
        }
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(0, 240, 255, 0.55)";
        ctx.fillText(word.text, x - 1.6 + gx, y + gy);
        ctx.fillStyle = "rgba(255, 40, 180, 0.5)";
        ctx.fillText(word.text, x + 1.6 - gx, y - gy);
        ctx.restore();

        ctx.save();
        ctx.shadowColor = isNow || word.highlight ? style.highlight : "#3cf0ff";
        ctx.shadowBlur = (10 + shadowBlurOf(style, L.scale) * 0.65) * breath;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        strokeFillText(ctx, word.text, x + gx, y + gy, fill, Math.max(1.5, L.strokeW * 0.7), "rgba(4, 10, 22, 0.9)");
        ctx.restore();
        x += tw + (i < line.items.length - 1 ? gapBetween(word, line.items[i + 1], L.zhSize, "cyber") : 0);
      }
      y += L.zhLH;
    }
    if (L.enLines.length) {
      ctx.font = L.enFont;
      ctx.textAlign = "center";
      ctx.shadowColor = "#ff4fd8";
      ctx.shadowBlur = 10 * breath;
      drawEnglishLines(ctx, L.enLines, L.cx, y - L.zhLH / 2 + L.gap + L.enLH / 2, L.enLH, "#d7fbff", 2, "rgba(0,0,0,0.7)");
    }
    ctx.restore();
  }

  function revealCount(cue, words, t) {
    var total = 0;
    for (var i = 0; i < words.length; i++) total += words[i].text.length;
    if (!total) return 0;
    var shown = 0;
    for (var w = 0; w < words.length; w++) {
      var word = words[w];
      if (t >= word.end) shown += word.text.length;
      else if (t > word.start) {
        var p = wordProgress(word, t);
        shown += Math.max(1, Math.ceil(p * word.text.length));
        break;
      } else break;
    }
    if (shown === 0) {
      var cueP = clamp((t - cue.start) / Math.max(0.08, cue.end - cue.start), 0, 1);
      shown = Math.floor(cueP * total);
    }
    return clamp(shown, 0, total);
  }

  function drawTypewriter(ctx, cue, t, w, h) {
    var L = layoutCaption(ctx, cue, t, w, h, "typewriter");
    var style = L.style;
    var shown = revealCount(cue, L.words, t);
    ctx.save();
    ctx.globalAlpha = Math.max(0.2, L.alpha);
    var top = L.cy - L.metrics.total / 2;
    if (style.capsule) {
      drawCapsule(ctx, L.cx, L.cy, Math.min(w * 0.92, Math.max(L.maxLine, L.zhSize * 6) + L.zhSize * 1.1), L.metrics.total + L.zhSize * 0.7, L.zhSize * 0.16, 0.58);
    }
    ctx.font = "700 " + L.zhSize + "px " + FONT_MONO;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    var remain = shown;
    var caretX = L.cx;
    var caretY = top + L.zhLH / 2;
    var y = top + L.zhLH / 2;
    var zhDone = shown >= L.words.reduce(function (n, wd) { return n + wd.text.length; }, 0);
    for (var li = 0; li < L.zhLines.length; li++) {
      var line = L.zhLines[li];
      var visible = [];
      var visW = 0;
      for (var i = 0; i < line.items.length; i++) {
        var word = line.items[i];
        if (remain <= 0) break;
        var take = Math.min(remain, word.text.length);
        var piece = {
          text: word.text.slice(0, take),
          highlight: word.highlight,
          start: word.start,
          end: word.end,
          full: take === word.text.length
        };
        visible.push(piece);
        remain -= take;
      }
      ctx.font = "700 " + L.zhSize + "px " + FONT_MONO;
      visW = measureLine(ctx, visible, L.zhSize, "typewriter");
      var x = L.cx - visW / 2;
      for (var k = 0; k < visible.length; k++) {
        var item = visible[k];
        var tw = item._w;
        var isNow = t >= item.start && t < item.end;
        var fill = (isNow || item.highlight) ? style.highlight : style.primary;
        applyShadow(ctx, style, L.scale * 0.6, "rgba(0,0,0,0.7)");
        strokeFillText(ctx, item.text, x, y, fill, Math.max(1, L.strokeW * 0.45), L.strokeColor);
        x += tw + (k < visible.length - 1 ? gapBetween(item, visible[k + 1], L.zhSize, "typewriter") : 0);
      }
      caretX = x;
      caretY = y;
      y += L.zhLH;
    }

    var blink = Math.floor(t * 2.4) % 2 === 0;
    if (blink) {
      clearShadow(ctx);
      ctx.fillStyle = style.highlight;
      var caretH = L.zhSize * 0.78;
      ctx.fillRect(caretX + L.zhSize * 0.08, caretY - caretH / 2, Math.max(2, L.scale * 3), caretH);
    }

    if (L.enLines.length && zhDone) {
      var enText = englishOf(cue);
      var enProg = clamp((t - cue.start) / Math.max(0.1, cue.end - cue.start), 0, 1);
      var enShown = Math.floor(lerp(0, enText.length, clamp((enProg - 0.55) / 0.4, 0, 1)));
      ctx.font = L.enFont;
      ctx.textAlign = "center";
      var enY = y - L.zhLH / 2 + L.gap + L.enLH / 2;
      var drawn = enText.slice(0, enShown);
      applyShadow(ctx, style, L.scale * 0.45, "rgba(0,0,0,0.65)");
      strokeFillText(ctx, drawn, L.cx, enY, "rgba(226,232,240,0.92)", 1.5, L.strokeColor);
    }
    ctx.restore();
  }

  function drawNews(ctx, cue, t, w, h) {
    var L = layoutCaption(ctx, cue, t, w, h, "news");
    var style = L.style;
    var slide = CF.easeOutCubic(clamp((t - cue.start) / 0.34, 0, 1));
    var out = clamp((cue.end - t) / 0.18, 0, 1);
    ctx.save();
    ctx.globalAlpha = Math.min(slide, out);

    var aspect = (CF.state && CF.state.aspect) || "9:16";
    var barMax = aspect === "9:16" ? w * 0.78 : w * 0.92;
    var barW = Math.min(barMax, Math.max(w * 0.62, L.maxLine + L.zhSize * 4.2));
    var badgeW = L.zhSize * 2.15;
    var textLeftGuess = badgeW + L.zhSize * 0.9;
    var textMaxGuess = barW - textLeftGuess - L.zhSize * 0.45;
    ctx.font = "800 " + L.zhSize + "px " + FONT_ZH;
    var newsWordLines = wrapWords(ctx, L.words, textMaxGuess, L.zhSize, "news");
    if (newsWordLines.length > 2) newsWordLines = newsWordLines.slice(0, 2);
    var zhRows = Math.max(1, newsWordLines.length);
    var barH = L.zhSize * (zhRows > 1 ? 3.15 : (L.enLines.length ? 2.55 : 1.85));
    var barX = (aspect === "9:16" ? w * 0.06 : (w - barW) / 2) - (1 - slide) * w * 0.18;
    var barY = L.cy - barH / 2;

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = shadowBlurOf(style, L.scale);
    ctx.shadowOffsetY = 6 * L.scale;
    ctx.fillStyle = rgba(style.highlight, 0.95);
    ctx.fillRect(barX, barY, Math.max(8, L.scale * 10), barH);
    ctx.fillStyle = "rgba(10, 16, 28, 0.88)";
    ctx.fillRect(barX + Math.max(8, L.scale * 10), barY, barW - Math.max(8, L.scale * 10), barH);
    ctx.fillStyle = rgba(style.highlight, 0.92);
    ctx.fillRect(barX, barY + barH - Math.max(4, L.scale * 5), barW * slide, Math.max(4, L.scale * 5));
    ctx.restore();

    var bx = barX + Math.max(10, L.scale * 12);
    var by = barY + barH * 0.16;
    var bh = barH * 0.68;
    CF.roundRect(ctx, bx, by, badgeW, bh, 6 * L.scale);
    ctx.fillStyle = "#d3122a";
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 " + (L.zhSize * 0.42) + "px " + FONT_UI;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("CF", bx + badgeW / 2, by + bh * 0.36);
    ctx.font = "700 " + (L.zhSize * 0.26) + "px " + FONT_UI;
    ctx.fillStyle = "#ffe14a";
    ctx.fillText("LIVE", bx + badgeW / 2, by + bh * 0.7);

    if (style.capsule) {
      ctx.save();
      CF.roundRect(ctx, barX + badgeW + L.zhSize * 0.7, barY + barH * 0.14, barW - badgeW - L.zhSize * 1.1, barH * 0.72, 8 * L.scale);
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fill();
      ctx.restore();
    }

    var textLeft = bx + badgeW + L.zhSize * 0.42;
    var textMax = barX + barW - textLeft - L.zhSize * 0.3;
    ctx.font = "800 " + L.zhSize + "px " + FONT_ZH;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    newsWordLines = wrapWords(ctx, L.words, textMax, L.zhSize, "news");
    if (newsWordLines.length > 2) newsWordLines = newsWordLines.slice(0, 2);
    applyShadow(ctx, style, L.scale * 0.5, "rgba(0,0,0,0.55)");
    var titleBase = L.enLines.length
      ? (newsWordLines.length > 1 ? barY + barH * 0.28 : barY + barH * 0.38)
      : (newsWordLines.length > 1 ? barY + barH * 0.38 : barY + barH * 0.5);
    for (var zi = 0; zi < newsWordLines.length; zi++) {
      var line = newsWordLines[zi];
      var titleY = titleBase + zi * L.zhSize * 1.12;
      var x = textLeft;
      for (var wi = 0; wi < line.items.length; wi++) {
        var word = line.items[wi];
        var tw = word._w;
        var isNow = t >= word.start && t < word.end;
        var wordFill = (isNow || word.highlight) ? style.highlight : style.primary;
        strokeFillText(ctx, word.text, x, titleY, wordFill, Math.max(0, L.strokeW * 0.35), "rgba(0,0,0,0.55)");
        if (isNow) {
          clearShadow(ctx);
          ctx.fillStyle = style.highlight;
          ctx.fillRect(x, titleY + L.zhSize * 0.48, tw * wordProgress(word, t), Math.max(3, L.scale * 3));
        }
        x += tw + (wi < line.items.length - 1 ? gapBetween(word, line.items[wi + 1], L.zhSize, "news") : 0);
      }
    }

    if (L.enLines.length) {
      ctx.font = "600 " + (L.enSize * 0.95) + "px " + FONT_UI;
      ctx.fillStyle = "rgba(210, 222, 240, 0.92)";
      clearShadow(ctx);
      var en = L.enLines[0];
      if (ctx.measureText(en).width > textMax) {
        while (en.length > 1 && ctx.measureText(en + "…").width > textMax) en = en.slice(0, -1);
        en += "…";
      }
      ctx.fillText(en, textLeft, barY + barH * (newsWordLines.length > 1 ? 0.82 : 0.7));
    }
    ctx.restore();
  }

  CF.drawCaptions = function (ctx, t, w, h) {
    t = t == null ? ((CF.state && CF.state.currentTime) || 0) : Number(t) || 0;
    var cue = resolveCue(t);
    if (!cue) return;
    var tpl = (CF.state && CF.state.template) || "mrbeast";
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (tpl === "karaoke" || tpl === "tiktok") drawKaraoke(ctx, cue, t, w, h);
    else if (tpl === "cinema") drawCinema(ctx, cue, t, w, h);
    else if (tpl === "cyber") drawCyber(ctx, cue, t, w, h);
    else if (tpl === "typewriter") drawTypewriter(ctx, cue, t, w, h);
    else if (tpl === "news" || tpl === "lowerthird") drawNews(ctx, cue, t, w, h);
    else drawMrBeast(ctx, cue, t, w, h);
    ctx.restore();
  };

  function drawSafeLabel(ctx, text, x, y, size, align) {
    ctx.save();
    ctx.font = "700 " + size + "px " + FONT_ZH;
    ctx.textAlign = align || "left";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(3, size * 0.18);
    ctx.strokeStyle = "rgba(0,0,0,0.55)";
    ctx.strokeText(text, x, y);
    ctx.fillStyle = "rgba(255, 236, 210, 0.95)";
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  CF.drawSafeZone = function (ctx, w, h) {
    var aspect = (CF.state && CF.state.aspect) || "9:16";
    var label = Math.max(16, Math.min(w, h) * 0.028);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    var topH = aspect === "9:16" ? h * 0.09 : h * 0.08;
    var botH = aspect === "9:16" ? h * 0.18 : aspect === "16:9" ? h * 0.14 : h * 0.15;
    var railW = aspect === "9:16" ? w * 0.16 : aspect === "1:1" ? w * 0.12 : w * 0.09;
    var railTop = aspect === "9:16" ? h * 0.42 : h * 0.34;
    var railH = aspect === "9:16" ? h * 0.38 : h * 0.4;

    ctx.fillStyle = "rgba(255, 92, 108, 0.16)";
    ctx.fillRect(0, 0, w, topH);
    ctx.fillRect(0, h - botH, w, botH);
    ctx.fillRect(w - railW, railTop, railW, railH);

    ctx.setLineDash([12, 8]);
    ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.0032);
    ctx.strokeStyle = "rgba(255, 196, 120, 0.9)";
    ctx.strokeRect(1, 1, w - 2, topH);
    ctx.strokeRect(1, h - botH, w - 2, botH - 1);
    ctx.strokeRect(w - railW, railTop, railW - 1, railH);

    ctx.strokeStyle = "rgba(90, 230, 170, 0.88)";
    var safeX = w * (aspect === "16:9" ? 0.06 : 0.05);
    var safeY = topH + h * 0.015;
    var safeW = w - railW - safeX - w * 0.02;
    var safeH = h - botH - safeY - h * 0.015;
    ctx.strokeRect(safeX, safeY, safeW, safeH);
    ctx.setLineDash([]);

    drawSafeLabel(ctx, "顶部状态栏", w * 0.04, topH * 0.52, label, "left");
    drawSafeLabel(ctx, "底部文案区", w * 0.04, h - botH * 0.48, label, "left");
    ctx.save();
    ctx.translate(w - railW * 0.5, railTop + railH * 0.5);
    ctx.rotate(-Math.PI / 2);
    drawSafeLabel(ctx, "点赞评论栏", 0, 0, label, "center");
    ctx.restore();

    ctx.restore();
  };

  function canvasById(id) {
    if (typeof document === "undefined") return null;
    return document.getElementById(id);
  }

  function fitCanvas(canvas, w, h) {
    if (!canvas) return null;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return canvas.getContext("2d");
  }

  CF.renderFrame = function (t, opt) {
    opt = opt || {};
    t = t == null ? ((CF.state && CF.state.currentTime) || 0) : Number(t) || 0;
    var size = CF.previewSize();
    var w = size.w;
    var h = size.h;
    var preview = canvasById("previewCanvas");
    var overlay = canvasById("overlayCanvas");
    var ctx = fitCanvas(preview, w, h);
    if (!ctx) return size;

    var transparent = !!opt.transparent || !!CF._forceTransparent;
    var overlayOn = opt.overlay;
    if (overlayOn == null) overlayOn = !!(CF.state && CF.state.safeZone);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (transparent) {
      CF.drawCaptions(ctx, t, w, h);
    } else {
      CF.drawBackground(ctx, t, w, h);
      CF.drawCaptions(ctx, t, w, h);
    }

    var octx = fitCanvas(overlay, w, h);
    if (octx) {
      octx.setTransform(1, 0, 0, 1, 0, 0);
      octx.clearRect(0, 0, w, h);
      if (overlayOn && !transparent) CF.drawSafeZone(octx, w, h);
    }
    CF._lastRender = { t: t, transparent: transparent, w: w, h: h };
    return size;
  };

  CF.samplePreview = function () {
    var size = CF.previewSize();
    var canvas = canvasById("previewCanvas");
    var w = canvas ? canvas.width : size.w;
    var h = canvas ? canvas.height : size.h;
    var empty = { w: w, h: h, nonZero: 0, avgLuma: 0, captionPixels: 0 };
    if (!canvas) return empty;
    var ctx = canvas.getContext("2d");
    if (!ctx) return empty;
    var img;
    try {
      img = ctx.getImageData(0, 0, w, h);
    } catch (err) {
      return empty;
    }
    var data = img.data;
    var nonZero = 0;
    var lumaSum = 0;
    var captionPixels = 0;
    var style = styleOf();
    var hi = hexToRgb(style.highlight);
    var pr = hexToRgb(style.primary);
    var n = w * h;
    var transparent = CF._lastRender && CF._lastRender.transparent;
    for (var i = 0; i < data.length; i += 4) {
      var r = data[i];
      var g = data[i + 1];
      var b = data[i + 2];
      var a = data[i + 3];
      if (r | g | b | a) nonZero++;
      var luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      lumaSum += luma * (a / 255);
      var maxc = Math.max(r, g, b);
      var minc = Math.min(r, g, b);
      var sat = maxc === 0 ? 0 : (maxc - minc) / maxc;
      var dHi = Math.abs(r - hi.r) + Math.abs(g - hi.g) + Math.abs(b - hi.b);
      var dPr = Math.abs(r - pr.r) + Math.abs(g - pr.g) + Math.abs(b - pr.b);
      var captionLike = false;
      if (transparent) captionLike = a > 18;
      else if (a > 20 && (luma >= 148 || (luma >= 96 && sat >= 0.32) || dHi < 90 || (dPr < 70 && luma > 120))) captionLike = true;
      if (captionLike) captionPixels++;
    }
    return {
      w: w,
      h: h,
      nonZero: nonZero,
      avgLuma: n ? lumaSum / n : 0,
      captionPixels: captionPixels
    };
  };
})(window);
