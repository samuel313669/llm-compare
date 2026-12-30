/* Deterministic Manim-like primitives: Create, Write, Morph, Indicate */
(function (MA) {
  const C = MA.colors;

  MA.withGlow = function (ctx, color, blur, fn) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = blur == null ? 14 : blur;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    fn(ctx);
    ctx.restore();
  };

  MA.clearStage = function (ctx, w, h) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  };

  MA.drawBackdropGrid = function (ctx, w, h) {
    ctx.save();
    ctx.strokeStyle = "rgba(88, 196, 221, 0.055)";
    ctx.lineWidth = 1;
    const step = w > h ? 48 : 42;
    ctx.beginPath();
    for (let x = 0.5; x <= w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = 0.5; y <= h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    const g = ctx.createRadialGradient(w * 0.5, h * 0.42, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    g.addColorStop(0, "rgba(88, 196, 221, 0.045)");
    g.addColorStop(1, "rgba(0, 0, 0, 0.28)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  };

  MA.strokePoly = function (ctx, pts, style) {
    if (!pts || pts.length < 2) return;
    const color = (style && style.color) || C.cyan;
    const width = (style && style.width) || 2.6;
    const glow = style && style.glow != null ? style.glow : 12;
    const close = style && style.close;
    const dash = style && style.dash;
    MA.withGlow(ctx, color, glow, () => {
      ctx.lineWidth = width;
      if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      if (close) ctx.closePath();
      ctx.stroke();
    });
  };

  MA.fillPoly = function (ctx, pts, fill, alpha) {
    if (!pts || pts.length < 3) return;
    ctx.save();
    ctx.globalAlpha = alpha == null ? 0.18 : alpha;
    ctx.fillStyle = fill || C.cyan;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  MA.StrokeDraw = function (ctx, pts, u, style) {
    u = MA.clamp(u, 0, 1);
    if (!pts || pts.length < 2 || u <= 0) return;
    if (u >= 0.999) {
      MA.strokePoly(ctx, pts, style);
      return;
    }
    const total = MA.polyLength(pts);
    const target = total * MA.easeOut(u);
    const drawn = [pts[0]];
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const seg = MA.dist(pts[i - 1], pts[i]);
      if (acc + seg >= target) {
        const t = seg < 1e-9 ? 0 : (target - acc) / seg;
        drawn.push(MA.lerpV(pts[i - 1], pts[i], t));
        break;
      }
      drawn.push(pts[i]);
      acc += seg;
    }
    MA.strokePoly(ctx, drawn, style);
    const tip = drawn[drawn.length - 1];
    const color = (style && style.color) || C.cyan;
    MA.withGlow(ctx, color, 16, () => {
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 3.2, 0, MA.TAU);
      ctx.fill();
    });
  };

  MA.Create = MA.StrokeDraw;

  MA.drawArrow = function (ctx, from, to, u, style) {
    u = u == null ? 1 : MA.clamp(u, 0, 1);
    const color = (style && style.color) || C.gold;
    const width = (style && style.width) || 3;
    const head = (style && style.head) || 14;
    const p = MA.lerpV(from, to, MA.easeOut(u));
    MA.StrokeDraw(ctx, [from, p], 1, { color, width, glow: 14 });
    if (u < 0.08) return;
    const dir = MA.norm(MA.sub(to, from));
    const left = MA.add(p, MA.rot(MA.mul(dir, -head), 0.42));
    const right = MA.add(p, MA.rot(MA.mul(dir, -head), -0.42));
    MA.withGlow(ctx, color, 12, () => {
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(left.x, left.y);
      ctx.lineTo(p.x, p.y);
      ctx.lineTo(right.x, right.y);
      ctx.stroke();
    });
  };

  MA.WriteText = function (ctx, text, x, y, u, style) {
    u = MA.clamp(u == null ? 1 : u, 0, 1);
    if (u <= 0 || text == null) return;
    const size = (style && style.size) || 28;
    const color = (style && style.color) || C.ink;
    const align = (style && style.align) || "center";
    const baseline = (style && style.baseline) || "middle";
    const font = (style && style.font) || `"Microsoft YaHei", "Segoe UI", sans-serif`;
    const weight = (style && style.weight) || "600";
    const glow = style && style.glow != null ? style.glow : 0;
    ctx.save();
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    const reveal = MA.easeOut(u);
    ctx.globalAlpha = 0.18 + 0.82 * reveal;
    if (glow) {
      ctx.shadowColor = color;
      ctx.shadowBlur = glow;
    }
    ctx.fillStyle = color;
    ctx.fillText(String(text), x, y + (1 - reveal) * 8);
    ctx.restore();
  };

  MA.Reveal = MA.WriteText;

  function isNode(v) {
    return v && typeof v === "object" && v.kind;
  }

  MA.M = {
    t: (text, opt) => ({ kind: "t", text: String(text), color: opt && opt.color, italic: opt && opt.italic }),
    sup: (base, exp) => ({ kind: "sup", base: wrap(base), exp: wrap(exp) }),
    sub: (base, sub) => ({ kind: "sub", base: wrap(base), sub: wrap(sub) }),
    frac: (num, den) => ({ kind: "frac", num: wrap(num), den: wrap(den) }),
    row: (...parts) => ({ kind: "row", parts: parts.map(wrap) }),
  };

  function wrap(v) {
    if (v == null) return MA.M.t("");
    if (isNode(v)) return v;
    return MA.M.t(v);
  }

  function measureNode(ctx, node, size) {
    if (!node) return { w: 0, h: size, a: size * 0.8 };
    if (node.kind === "t") {
      ctx.font = `${node.italic ? "italic " : ""}600 ${size}px "Times New Roman", "Microsoft YaHei", serif`;
      const w = ctx.measureText(node.text).width;
      return { w, h: size, a: size * 0.78 };
    }
    if (node.kind === "row") {
      let w = 0;
      let h = size;
      let a = size * 0.78;
      for (const p of node.parts) {
        const m = measureNode(ctx, p, size);
        w += m.w;
        h = Math.max(h, m.h);
        a = Math.max(a, m.a);
      }
      return { w, h, a };
    }
    if (node.kind === "sup") {
      const b = measureNode(ctx, node.base, size);
      const e = measureNode(ctx, node.exp, size * 0.62);
      return { w: b.w + e.w + size * 0.04, h: b.h + e.h * 0.45, a: b.a + e.h * 0.35 };
    }
    if (node.kind === "sub") {
      const b = measureNode(ctx, node.base, size);
      const s = measureNode(ctx, node.sub, size * 0.62);
      return { w: b.w + s.w + size * 0.04, h: b.h + s.h * 0.28, a: b.a };
    }
    if (node.kind === "frac") {
      const n = measureNode(ctx, node.num, size * 0.78);
      const d = measureNode(ctx, node.den, size * 0.78);
      return { w: Math.max(n.w, d.w) + size * 0.28, h: n.h + d.h + size * 0.28, a: n.h + size * 0.18 };
    }
    return { w: 0, h: size, a: size * 0.8 };
  }

  function drawNode(ctx, node, x, y, size, color, alpha) {
    if (!node) return 0;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = (node && node.color) || color;
    ctx.strokeStyle = (node && node.color) || color;
    if (node.kind === "t") {
      ctx.font = `${node.italic ? "italic " : ""}600 ${size}px "Times New Roman", "Microsoft YaHei", serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 8;
      ctx.fillText(node.text, x, y);
      const w = ctx.measureText(node.text).width;
      ctx.restore();
      return w;
    }
    if (node.kind === "row") {
      let dx = 0;
      for (const p of node.parts) dx += drawNode(ctx, p, x + dx, y, size, color, alpha);
      ctx.restore();
      return dx;
    }
    if (node.kind === "sup") {
      const bw = drawNode(ctx, node.base, x, y, size, color, alpha);
      const m = measureNode(ctx, node.exp, size * 0.62);
      drawNode(ctx, node.exp, x + bw + size * 0.04, y - size * 0.48, size * 0.62, color, alpha);
      ctx.restore();
      return bw + m.w + size * 0.04;
    }
    if (node.kind === "sub") {
      const bw = drawNode(ctx, node.base, x, y, size, color, alpha);
      const m = measureNode(ctx, node.sub, size * 0.62);
      drawNode(ctx, node.sub, x + bw + size * 0.04, y + size * 0.28, size * 0.62, color, alpha);
      ctx.restore();
      return bw + m.w + size * 0.04;
    }
    if (node.kind === "frac") {
      const n = measureNode(ctx, node.num, size * 0.78);
      const d = measureNode(ctx, node.den, size * 0.78);
      const w = Math.max(n.w, d.w) + size * 0.28;
      drawNode(ctx, node.num, x + (w - n.w) / 2, y - size * 0.22, size * 0.78, color, alpha);
      drawNode(ctx, node.den, x + (w - d.w) / 2, y + size * 0.72, size * 0.78, color, alpha);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.4, size * 0.06);
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(x + size * 0.06, y + size * 0.08);
      ctx.lineTo(x + w - size * 0.06, y + size * 0.08);
      ctx.stroke();
      ctx.restore();
      return w;
    }
    ctx.restore();
    return 0;
  }

  MA.measureMath = function (ctx, node, size) {
    return measureNode(ctx, wrap(node), size || 32);
  };

  MA.drawMath = function (ctx, node, x, y, u, style) {
    u = MA.clamp(u == null ? 1 : u, 0, 1);
    if (u <= 0) return;
    const size = (style && style.size) || 34;
    const color = (style && style.color) || C.ink;
    const align = (style && style.align) || "center";
    const m = measureNode(ctx, wrap(node), size);
    let left = x;
    if (align === "center") left = x - m.w / 2;
    if (align === "right") left = x - m.w;
    const reveal = MA.easeOut(u);
    ctx.save();
    drawNode(ctx, wrap(node), left, y + (1 - reveal) * 10, size, color, 0.16 + 0.84 * reveal);
    ctx.restore();
    return m;
  };

  MA.Morph = function (ctx, fromPts, toPts, u, style) {
    const pts = MA.lerpPolys(fromPts, toPts, MA.easeInOut(u));
    if (style && style.fill) MA.fillPoly(ctx, pts, style.fill, style.alpha);
    MA.strokePoly(ctx, pts, Object.assign({ close: true }, style || {}));
    return pts;
  };

  MA.Transform = MA.Morph;

  MA.Indicate = function (ctx, pts, u, style) {
    u = MA.clamp(u, 0, 1);
    const color = (style && style.color) || C.gold;
    const p = MA.pulse(u, (style && style.cycles) || 2);
    const scale = 1 + 0.045 * p;
    const c = MA.centroid(pts);
    const grown = pts.map((pt) => MA.add(c, MA.mul(MA.sub(pt, c), scale)));
    ctx.save();
    ctx.globalAlpha = 0.18 + 0.28 * p;
    MA.fillPoly(ctx, grown, color, 0.22 + 0.18 * p);
    ctx.restore();
    MA.strokePoly(ctx, grown, {
      color,
      width: 2.4 + 2.2 * p,
      glow: 10 + 18 * p,
      close: style && style.close !== false,
    });
  };

  MA.Highlight = MA.Indicate;

  MA.drawCartesian = function (ctx, cam, range, style) {
    const r = range || 6;
    ctx.save();
    ctx.strokeStyle = "rgba(88, 196, 221, 0.13)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = -r; i <= r; i++) {
      const a = cam.p(i, -r);
      const b = cam.p(i, r);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      const c = cam.p(-r, i);
      const d = cam.p(r, i);
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
    }
    ctx.stroke();
    ctx.restore();
    const axis = (style && style.axis) || "rgba(232, 238, 246, 0.55)";
    MA.strokePoly(ctx, [cam.p(-r, 0), cam.p(r, 0)], { color: axis, width: 1.6, glow: 0 });
    MA.strokePoly(ctx, [cam.p(0, -r), cam.p(0, r)], { color: axis, width: 1.6, glow: 0 });
  };

  MA.worldStrokeDraw = function (ctx, cam, worldPts, u, style) {
    MA.StrokeDraw(ctx, cam.poly(worldPts), u, style);
  };

  MA.circlePoly = function (cx, cy, r, n) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * MA.TAU - Math.PI / 2;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
    return pts;
  };

  MA.rectPoly = function (x, y, w, h) {
    return [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ];
  };

  MA.regularPoly = function (cx, cy, r, n, rot) {
    const pts = [];
    const a0 = rot == null ? -Math.PI / 2 : rot;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * MA.TAU;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
    return pts;
  };
})(window.MathAnimCore);
