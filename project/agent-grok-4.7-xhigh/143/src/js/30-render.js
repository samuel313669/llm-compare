(function (global) {
  "use strict";

  const SR = global.SkyRadarCore;

  function strokePoly(ctx, pts, close) {
    if (!pts.length) return;
    ctx.beginPath();
    const p0 = SR.nmToPx(pts[0][0], pts[0][1]);
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i < pts.length; i++) {
      const p = SR.nmToPx(pts[i][0], pts[i][1]);
      ctx.lineTo(p.x, p.y);
    }
    if (close) ctx.closePath();
    ctx.stroke();
  }

  function drawTerrain(ctx) {
    ctx.save();
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(70, 160, 120, 0.28)";
    ctx.lineWidth = 1.4 * SR.view.dpr;
    strokePoly(ctx, SR.COAST, false);
    ctx.strokeStyle = "rgba(70, 160, 120, 0.2)";
    strokePoly(ctx, SR.COAST2, false);

    ctx.fillStyle = "rgba(18, 48, 38, 0.28)";
    ctx.beginPath();
    const c0 = SR.nmToPx(SR.COAST[0][0], SR.COAST[0][1]);
    ctx.moveTo(c0.x, c0.y);
    for (let i = 1; i < SR.COAST.length; i++) {
      const p = SR.nmToPx(SR.COAST[i][0], SR.COAST[i][1]);
      ctx.lineTo(p.x, p.y);
    }
    const last = SR.nmToPx(58, 58);
    const first = SR.nmToPx(-58, 58);
    ctx.lineTo(last.x, last.y);
    ctx.lineTo(first.x, first.y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(90, 170, 130, 0.16)";
    ctx.lineWidth = 1 * SR.view.dpr;
    SR.CONTOURS.forEach(function (ring) {
      strokePoly(ctx, ring, true);
    });
    ctx.restore();
  }

  function drawRings(ctx) {
    const v = SR.view;
    ctx.save();
    ctx.strokeStyle = "rgba(93, 255, 176, 0.22)";
    ctx.fillStyle = "rgba(125, 230, 180, 0.55)";
    ctx.font = 11 * v.dpr + "px Consolas, monospace";
    ctx.textAlign = "left";
    SR.RINGS.forEach(function (nm) {
      ctx.beginPath();
      ctx.arc(v.cx, v.cy, nm * v.px, 0, Math.PI * 2);
      ctx.lineWidth = (nm === 60 ? 1.6 : 1) * v.dpr;
      ctx.stroke();
      const lab = SR.nmToPx(1.2, nm - 0.6);
      ctx.fillText(nm + " NM", lab.x, lab.y);
    });

    ctx.strokeStyle = "rgba(93, 255, 176, 0.18)";
    for (let a = 0; a < 360; a += 5) {
      const rad = (a - 90) * SR.DEG;
      const inner = v.r * (a % 30 === 0 ? 0.955 : a % 10 === 0 ? 0.972 : 0.984);
      ctx.beginPath();
      ctx.moveTo(v.cx + Math.cos(rad) * inner, v.cy + Math.sin(rad) * inner);
      ctx.lineTo(v.cx + Math.cos(rad) * v.r, v.cy + Math.sin(rad) * v.r);
      ctx.lineWidth = (a % 30 === 0 ? 1.5 : 1) * v.dpr;
      ctx.stroke();
      if (a % 30 === 0) {
        const tx = v.cx + Math.cos(rad) * (v.r + 14 * v.dpr);
        const ty = v.cy + Math.sin(rad) * (v.r + 14 * v.dpr);
        ctx.fillStyle = "rgba(160, 240, 200, 0.7)";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(a).padStart(3, "0"), tx, ty);
      }
    }
    ctx.restore();
  }

  function drawRoutes(ctx) {
    ctx.save();
    ctx.setLineDash([6 * SR.view.dpr, 5 * SR.view.dpr]);
    ctx.lineWidth = 1.15 * SR.view.dpr;
    ctx.strokeStyle = "rgba(110, 231, 255, 0.28)";
    SR.STARS.forEach(function (star) {
      ctx.beginPath();
      star.wps.forEach(function (id, i) {
        const w = SR.wpById(id);
        const p = SR.nmToPx(w.x, w.y);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    });
    ctx.strokeStyle = "rgba(240, 193, 74, 0.28)";
    SR.SIDS.forEach(function (sid) {
      ctx.beginPath();
      sid.wps.forEach(function (id, i) {
        const w = SR.wpById(id);
        const p = SR.nmToPx(w.x, w.y);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawWaypoint(ctx, wp) {
    const p = SR.nmToPx(wp.x, wp.y);
    const s = 6.2 * SR.view.dpr;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.strokeStyle = wp.kind === "VOR" ? "#7dffc4" : "#9ad7ff";
    ctx.fillStyle = "rgba(8, 28, 22, 0.7)";
    ctx.lineWidth = 1.3 * SR.view.dpr;
    ctx.beginPath();
    if (wp.kind === "VOR") {
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.9, s * 0.7);
      ctx.lineTo(-s * 0.9, s * 0.7);
      ctx.closePath();
    } else {
      for (let i = 0; i < 5; i++) {
        const a = (-90 + i * 72) * SR.DEG;
        const x = Math.cos(a) * s;
        const y = Math.sin(a) * s;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(190, 255, 220, 0.82)";
    ctx.font = 10 * SR.view.dpr + "px Consolas, monospace";
    ctx.textAlign = "left";
    ctx.fillText(wp.id, s + 3 * SR.view.dpr, 3 * SR.view.dpr);
    ctx.restore();
  }

  function drawIlsCone(ctx, rwyId) {
    const ils = SR.ilsGeometry(rwyId);
    const rwy = ils.runway;
    const back = ils.back * SR.DEG;
    const len = ils.lengthNm;
    const half = ils.coneDeg * SR.DEG;
    const origin = SR.nmToPx(rwy.threshold.x, rwy.threshold.y);
    const left = {
      x: rwy.threshold.x + Math.sin(ils.back - ils.coneDeg) * len,
      y: rwy.threshold.y + Math.cos(ils.back - ils.coneDeg) * len,
    };
    const right = {
      x: rwy.threshold.x + Math.sin(ils.back + ils.coneDeg) * len,
      y: rwy.threshold.y + Math.cos(ils.back + ils.coneDeg) * len,
    };
    const lp = SR.nmToPx(left.x, left.y);
    const rp = SR.nmToPx(right.x, right.y);
    ctx.save();
    ctx.fillStyle = "rgba(110, 231, 255, 0.07)";
    ctx.strokeStyle = "rgba(110, 231, 255, 0.35)";
    ctx.lineWidth = 1 * SR.view.dpr;
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    ctx.lineTo(lp.x, lp.y);
    ctx.lineTo(rp.x, rp.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.setLineDash([4 * SR.view.dpr, 4 * SR.view.dpr]);
    ctx.strokeStyle = "rgba(240, 193, 74, 0.35)";
    ctx.beginPath();
    const far = {
      x: rwy.threshold.x + Math.sin(ils.back) * len,
      y: rwy.threshold.y + Math.cos(ils.back) * len,
    };
    const fp = SR.nmToPx(far.x, far.y);
    ctx.moveTo(origin.x, origin.y);
    ctx.lineTo(fp.x, fp.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    void back;
    void half;
  }

  function drawRunways(ctx) {
    const active = SR.activeRunways();
    SR.RUNWAYS.forEach(function (rwy) {
      const ends = SR.runwayEnds(rwy);
      const a = SR.nmToPx(ends.west.x, ends.west.y);
      const b = SR.nmToPx(ends.east.x, ends.east.y);
      ctx.save();
      ctx.strokeStyle = "#d7ffe9";
      ctx.lineWidth = 4.2 * SR.view.dpr;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.strokeStyle = "rgba(215, 255, 233, 0.35)";
      ctx.lineWidth = 1 * SR.view.dpr;
      ctx.setLineDash([5 * SR.view.dpr, 4 * SR.view.dpr]);
      const ext = 10;
      const h = rwy.heading * SR.DEG;
      const wExt = SR.nmToPx(ends.west.x - Math.sin(h) * ext, ends.west.y - Math.cos(h) * ext);
      const eExt = SR.nmToPx(ends.east.x + Math.sin(h) * ext, ends.east.y + Math.cos(h) * ext);
      ctx.beginPath();
      ctx.moveTo(wExt.x, wExt.y);
      ctx.lineTo(eExt.x, eExt.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#f0c14a";
      ctx.font = "bold " + 11 * SR.view.dpr + "px Consolas, monospace";
      ctx.textAlign = "center";
      const n09 = SR.nmToPx(ends.west.x - 0.7, rwy.y + 0.55);
      const n27 = SR.nmToPx(ends.east.x + 0.7, rwy.y + 0.55);
      ctx.fillText("09" + rwy.id.slice(-1), n09.x, n09.y);
      ctx.fillText("27" + rwy.pair.slice(-1), n27.x, n27.y);
      ctx.restore();
    });
    drawIlsCone(ctx, active.left);
    drawIlsCone(ctx, active.right);
  }

  function drawPhosphor(ctx, dt) {
    const p = SR.phosphor;
    const pctx = p.getContext("2d");
    const v = SR.view;
    const fade = 1 - Math.exp(-dt / 1.15);
    pctx.fillStyle = "rgba(5, 17, 14, " + SR.clamp(fade * 0.55, 0.04, 0.22) + ")";
    pctx.fillRect(0, 0, p.width, p.height);

    const ang = (SR.state.sweepDeg - 90) * SR.DEG;
    const trail = 22 * SR.DEG;
    pctx.save();
    pctx.translate(v.cx, v.cy);
    pctx.rotate(ang);
    const grad = pctx.createRadialGradient(0, 0, 0, 0, 0, v.r);
    grad.addColorStop(0, "rgba(125, 255, 196, 0.0)");
    grad.addColorStop(0.15, "rgba(93, 255, 176, 0.05)");
    grad.addColorStop(1, "rgba(93, 255, 176, 0.16)");
    pctx.fillStyle = grad;
    pctx.beginPath();
    pctx.moveTo(0, 0);
    pctx.arc(0, 0, v.r, -trail, 0);
    pctx.closePath();
    pctx.fill();

    pctx.strokeStyle = "rgba(190, 255, 220, 0.9)";
    pctx.lineWidth = 1.8 * v.dpr;
    pctx.beginPath();
    pctx.moveTo(0, 0);
    pctx.lineTo(v.r, 0);
    pctx.stroke();
    pctx.restore();

    if (SR.flights && SR.paintBlips) SR.paintBlips(pctx);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(p, 0, 0);
    ctx.restore();
  }

  function aircraftColor(f) {
    if (f.emergency === "MAYDAY") return "#ff5d6c";
    if (f.emergency === "PANPAN") return "#f0c14a";
    if (f.id === SR.state.selectedId) return "#6ee7ff";
    if (f.role === "DEP") return "#f0c14a";
    if (f.role === "OVF") return "#9ad7ff";
    return "#7dffc4";
  }

  SR.paintBlips = function (pctx) {
    SR.flights.forEach(function (f) {
      const brg = SR.bearing(0, 0, f.x, f.y);
      const d = Math.abs(SR.angDiff(SR.state.sweepDeg, brg));
      if (d > 7) return;
      const p = SR.nmToPx(f.x, f.y);
      const glow = 1 - d / 7;
      pctx.fillStyle = "rgba(170, 255, 210, " + (0.25 + glow * 0.7) + ")";
      pctx.beginPath();
      pctx.arc(p.x, p.y, (3.2 + glow * 2.4) * SR.view.dpr, 0, Math.PI * 2);
      pctx.fill();
    });
  };

  function occupy(boxes, box) {
    return boxes.some(function (b) {
      return !(box.x + box.w < b.x || b.x + b.w < box.x || box.y + box.h < b.y || b.y + b.h < box.y);
    });
  }

  function clampBox(box) {
    const canvas = SR.canvasEl;
    box.x = SR.clamp(box.x, 6, canvas.width - box.w - 6);
    box.y = SR.clamp(box.y, 6, canvas.height - box.h - 6);
    return box;
  }

  function placeLabel(f, boxes) {
    const p = SR.nmToPx(f.x, f.y);
    const w = 108 * SR.view.dpr;
    const h = 40 * SR.view.dpr;
    const candidates = [f.labelOffset];
    const rings = [16, 28, 42, 58];
    rings.forEach(function (r) {
      [[r, -22], [r, 10], [-r - 108, -22], [-r - 108, 10], [12, -r - 28], [-96, r + 8], [r, -r], [-r - 100, r]].forEach(function (c) {
        candidates.push({ x: c[0], y: c[1] });
      });
    });
    let chosen = clampBox({ x: p.x + f.labelOffset.x * SR.view.dpr, y: p.y + f.labelOffset.y * SR.view.dpr, w: w, h: h });
    if (!SR.state.labelDrag || SR.state.labelDrag.id !== f.id) {
      let placed = false;
      for (let i = 0; i < candidates.length; i++) {
        const c = candidates[i];
        const box = clampBox({ x: p.x + c.x * SR.view.dpr, y: p.y + c.y * SR.view.dpr, w: w, h: h });
        if (!occupy(boxes, box)) {
          chosen = box;
          if (i > 0) f.labelOffset = { x: c.x, y: c.y };
          placed = true;
          break;
        }
      }
      if (!placed) chosen = clampBox(chosen);
    } else {
      chosen = clampBox({ x: p.x + f.labelOffset.x * SR.view.dpr, y: p.y + f.labelOffset.y * SR.view.dpr, w: w, h: h });
    }
    boxes.push(chosen);
    f.labelBox = chosen;
    f.labelAnchor = p;
    return chosen;
  }

  SR.drawFlights = function (ctx) {
    const boxes = [];
    SR.flights.forEach(function (f) {
      const p = SR.nmToPx(f.x, f.y);
      const col = aircraftColor(f);
      ctx.save();
      f.history.forEach(function (h, i) {
        const hp = SR.nmToPx(h.x, h.y);
        const a = 0.18 + (i / Math.max(1, f.history.length)) * 0.45;
        ctx.fillStyle = "rgba(125, 255, 196, " + a + ")";
        ctx.beginPath();
        ctx.arc(hp.x, hp.y, (1.4 + i * 0.18) * SR.view.dpr, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.translate(p.x, p.y);
      ctx.rotate(f.heading * SR.DEG);
      ctx.fillStyle = col;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.3 * SR.view.dpr;
      ctx.beginPath();
      ctx.moveTo(0, -7.5 * SR.view.dpr);
      ctx.lineTo(5.2 * SR.view.dpr, 6.2 * SR.view.dpr);
      ctx.lineTo(0, 3.2 * SR.view.dpr);
      ctx.lineTo(-5.2 * SR.view.dpr, 6.2 * SR.view.dpr);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      if (f.id === SR.state.selectedId) {
        const pred = SR.predictPoint(f, 60);
        const q = SR.nmToPx(pred.x, pred.y);
        ctx.save();
        ctx.strokeStyle = "rgba(110, 231, 255, 0.9)";
        ctx.lineWidth = 1.6 * SR.view.dpr;
        ctx.setLineDash([5 * SR.view.dpr, 4 * SR.view.dpr]);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      const box = placeLabel(f, boxes);
      const arrow = f.vs > 150 ? "↑" : f.vs < -150 ? "↓" : "=";
      ctx.save();
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(box.x + 8, box.y + box.h / 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      const flash = f.emergency && Math.floor(SR.state.time * 4) % 2 === 0;
      ctx.fillStyle = f.emergency ? (flash ? "rgba(90, 16, 22, 0.88)" : "rgba(50, 10, 14, 0.78)") : "rgba(5, 17, 14, 0.72)";
      ctx.strokeStyle = flash ? "#ffd0d4" : col;
      ctx.lineWidth = 1 * SR.view.dpr;
      ctx.strokeRect(box.x, box.y, box.w, box.h);
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.fillStyle = col;
      ctx.font = "bold " + 11 * SR.view.dpr + "px Consolas, monospace";
      ctx.fillText(f.callsign + (f.emergency ? " " + f.emergency : ""), box.x + 4 * SR.view.dpr, box.y + 12 * SR.view.dpr);
      ctx.font = 10 * SR.view.dpr + "px Consolas, monospace";
      ctx.fillText(SR.fmtAlt(f.alt) + arrow + SR.fmtAlt(f.targetAlt) + " " + Math.round(f.ias), box.x + 4 * SR.view.dpr, box.y + 24 * SR.view.dpr);
      ctx.fillText((f.runway || f.dest) + " " + f.phase, box.x + 4 * SR.view.dpr, box.y + 35 * SR.view.dpr);
      ctx.restore();
    });
  };

  SR.drawVectorPreview = function (ctx) {
    const drag = SR.state.vectorDrag;
    if (!drag) return;
    const f = SR.getFlight(drag.id);
    if (!f) return;
    const p = SR.nmToPx(f.x, f.y);
    ctx.save();
    ctx.strokeStyle = "rgba(93, 255, 176, 0.95)";
    ctx.lineWidth = 2 * SR.view.dpr;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(drag.x, drag.y);
    ctx.stroke();
    ctx.restore();
  };

  SR.inspectRadar = function () {
    return {
      bg: SR.BG,
      rings: SR.RINGS.slice(),
      sweepDeg: SR.state.sweepDeg,
      phosphor: true,
      azimuth: true,
      coastline: SR.COAST.length > 4,
      contours: SR.CONTOURS.length,
      waypoints: SR.WAYPOINTS.length,
      vors: SR.WAYPOINTS.filter(function (w) { return w.kind === "VOR"; }).length,
      fixes: SR.WAYPOINTS.filter(function (w) { return w.kind === "FIX"; }).length,
      stars: SR.STARS.length,
      sids: SR.SIDS.length,
      runways: ["09L", "09R", "27L", "27R"],
      ils: true,
      airport: SR.AIRPORT.id,
    };
  };

  SR.render = function (dt) {
    const canvas = SR.canvasEl;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = SR.BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.beginPath();
    ctx.arc(SR.view.cx, SR.view.cy, SR.view.r + 2, 0, Math.PI * 2);
    ctx.clip();

    drawTerrain(ctx);
    drawRings(ctx);
    drawRoutes(ctx);
    SR.WAYPOINTS.forEach(function (wp) { drawWaypoint(ctx, wp); });
    drawRunways(ctx);
    if (SR.drawStorms) SR.drawStorms(ctx);
    drawPhosphor(ctx, dt);
    if (SR.drawConflicts) SR.drawConflicts(ctx);
    ctx.restore();
    if (SR.drawFlights) SR.drawFlights(ctx);
    if (SR.drawVectorPreview) SR.drawVectorPreview(ctx);

    ctx.save();
    ctx.strokeStyle = "rgba(93, 255, 176, 0.45)";
    ctx.lineWidth = 2 * SR.view.dpr;
    ctx.beginPath();
    ctx.arc(SR.view.cx, SR.view.cy, SR.view.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  };

  SR.drawWindCompass = function () {
    const c = document.getElementById("windCompass");
    if (!c) return;
    const ctx = c.getContext("2d");
    const w = c.width;
    const h = c.height;
    const cx = w / 2;
    const cy = h / 2;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#071410";
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(93,255,176,0.4)";
    ctx.stroke();
    ctx.fillStyle = "#7eaa96";
    ctx.font = "10px Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText("N", cx, 12);
    const wind = SR.state.wind;
    function arrow(dir, kt, color, scale) {
      const rad = (dir - 90) * SR.DEG;
      const len = 12 + Math.min(26, kt * scale);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(rad) * len, cy + Math.sin(rad) * len);
      ctx.stroke();
    }
    arrow(wind.surfaceDir, wind.surfaceKt + wind.gustKt, "#5dffb0", 1.1);
    arrow(wind.upperDir, wind.upperKt, "#6ee7ff", 0.7);
  };
})(window);
