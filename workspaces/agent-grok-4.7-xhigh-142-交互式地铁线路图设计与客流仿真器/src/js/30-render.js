(function (global) {
  "use strict";

  const MC = global.MetroCraftCore;

  function cssSize(canvas) {
    return {
      w: canvas.clientWidth || 800,
      h: canvas.clientHeight || 600,
    };
  }

  MC.resizeCanvas = function (canvas) {
    const dpr = window.devicePixelRatio || 1;
    const size = cssSize(canvas);
    const w = Math.max(1, Math.floor(size.w * dpr));
    const h = Math.max(1, Math.floor(size.h * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  };

  function drawRiver(ctx, canvas, pts, name, theme) {
    if (!pts || pts.length < 2) return;
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    const p0 = MC.worldToScreen(pts[0].x, pts[0].y, canvas);
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i < pts.length; i++) {
      const p = MC.worldToScreen(pts[i].x, pts[i].y, canvas);
      const prev = MC.worldToScreen(pts[i - 1].x, pts[i - 1].y, canvas);
      const mx = (prev.x + p.x) / 2;
      ctx.quadraticCurveTo(prev.x, prev.y, mx, (prev.y + p.y) / 2);
      ctx.quadraticCurveTo(p.x, p.y, p.x, p.y);
    }
    ctx.strokeStyle = theme.waterDeep;
    ctx.lineWidth = 34 * MC.state.camera.scale;
    ctx.stroke();
    ctx.strokeStyle = theme.water;
    ctx.lineWidth = 22 * MC.state.camera.scale;
    ctx.stroke();
    const mid = pts[Math.floor(pts.length / 2)];
    const lab = MC.worldToScreen(mid.x, mid.y - 0.35, canvas);
    ctx.fillStyle = theme.riverName;
    ctx.font = "600 13px 'Segoe UI','Microsoft YaHei',sans-serif";
    ctx.fillText(name || "河流", lab.x, lab.y);
    ctx.restore();
  }

  function drawLandmarks(ctx, canvas, theme) {
    const net = MC.state.network;
    (net.districts || []).forEach(function (d) {
      const a = MC.worldToScreen(d.x - d.w / 2, d.y - d.h / 2, canvas);
      const b = MC.worldToScreen(d.x + d.w / 2, d.y + d.h / 2, canvas);
      ctx.fillStyle = theme.district;
      ctx.strokeStyle = theme.districtStroke;
      ctx.lineWidth = 1;
      roundRect(ctx, a.x, a.y, b.x - a.x, b.y - a.y, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = theme.label;
      ctx.font = "600 12px 'Segoe UI','Microsoft YaHei',sans-serif";
      ctx.fillText(d.name, a.x + 10, a.y + 18);
    });
    (net.parks || []).forEach(function (p) {
      const c = MC.worldToScreen(p.x, p.y, canvas);
      ctx.beginPath();
      ctx.fillStyle = theme.park;
      ctx.ellipse(c.x, c.y, p.r * MC.CELL * MC.state.camera.scale, p.r * 0.72 * MC.CELL * MC.state.camera.scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.label;
      ctx.font = "12px 'Segoe UI','Microsoft YaHei',sans-serif";
      ctx.fillText(p.name, c.x - 24, c.y + 4);
    });
    drawRiver(ctx, canvas, net.river, net.riverName, theme);
    if (net.river2) drawRiver(ctx, canvas, net.river2, "南江", theme);
    (net.bridges || []).forEach(function (b) {
      const c = MC.worldToScreen(b.x, b.y, canvas);
      ctx.fillStyle = theme.label;
      ctx.font = "11px 'Segoe UI','Microsoft YaHei',sans-serif";
      ctx.fillText(b.name, c.x + 8, c.y - 8);
      ctx.strokeStyle = theme.label;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(c.x - 10, c.y);
      ctx.lineTo(c.x + 10, c.y);
      ctx.stroke();
    });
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

  function toScreenPath(canvas, pts) {
    return pts.map(function (p) {
      const s = MC.worldToScreen(p.x, p.y, canvas);
      return { x: s.x, y: s.y, bevel: p.bevel, qx: p.qx, qy: p.qy };
    }).map(function (p) {
      if (!p.bevel) return p;
      const q = MC.worldToScreen(p.qx, p.qy, canvas);
      return { x: p.x, y: p.y, bevel: true, qx: q.x, qy: q.y };
    });
  }

  function heatColor(v) {
    const t = MC.clamp(v, 0, 1);
    if (t < 0.33) {
      const u = t / 0.33;
      return [Math.round(46 + u * 180), Math.round(170 - u * 20), Math.round(90 - u * 40)];
    }
    if (t < 0.66) {
      const u = (t - 0.33) / 0.33;
      return [Math.round(226 + u * 20), Math.round(150 - u * 50), Math.round(50 - u * 10)];
    }
    const u = (t - 0.66) / 0.34;
    return [Math.round(246 - u * 20), Math.round(100 - u * 50), Math.round(40 - u * 10)];
  }

  function drawHeat(ctx, canvas) {
    if (!MC.state.heatmap) return;
    const stations = MC.state.network.stations || [];
    stations.forEach(function (s) {
      const load = MC.stationLoad ? MC.stationLoad(s) : Math.min(1, (s.waiting || 0) / 80);
      if (load < 0.08) return;
      const c = MC.worldToScreen(s.x, s.y, canvas);
      const r = (42 + load * 70) * MC.state.camera.scale;
      const col = heatColor(load);
      const g = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, r);
      g.addColorStop(0, "rgba(" + col[0] + "," + col[1] + "," + col[2] + ",0.72)");
      g.addColorStop(1, "rgba(" + col[0] + "," + col[1] + "," + col[2] + ",0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawOD(ctx, canvas, theme) {
    const sid = MC.state.selectedStationId;
    if (!sid) return;
    const flows = (MC.state.odFlows || []).filter(function (f) {
      return f.from === sid || f.to === sid;
    }).slice(0, 8);
    const stations = MC.stationMap();
    flows.forEach(function (f) {
      const a = stations[f.from];
      const b = stations[f.to];
      if (!a || !b) return;
      const p = MC.worldToScreen(a.x, a.y, canvas);
      const q = MC.worldToScreen(b.x, b.y, canvas);
      ctx.strokeStyle = "rgba(196,69,54," + MC.clamp(0.25 + f.count / 40, 0.25, 0.8) + ")";
      ctx.lineWidth = 1.4 + Math.min(4, f.count / 8);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.quadraticCurveTo((p.x + q.x) / 2, (p.y + q.y) / 2 - 28, q.x, q.y);
      ctx.stroke();
    });
  }

  function drawTypeGlyph(ctx, s, x, y, r, theme) {
    ctx.save();
    ctx.strokeStyle = theme.stationStroke;
    ctx.fillStyle = theme.stationStroke;
    ctx.lineWidth = 1.3;
    if (s.type === "commercial") {
      ctx.strokeRect(x - r * 0.38, y - r * 0.38, r * 0.76, r * 0.76);
    } else if (s.type === "hub") {
      ctx.beginPath();
      ctx.moveTo(x, y - r * 0.48);
      ctx.lineTo(x + r * 0.42, y);
      ctx.lineTo(x, y + r * 0.48);
      ctx.lineTo(x - r * 0.42, y);
      ctx.closePath();
      ctx.stroke();
    } else if (s.type === "campus") {
      ctx.beginPath();
      ctx.moveTo(x, y - r * 0.46);
      ctx.lineTo(x + r * 0.42, y + r * 0.34);
      ctx.lineTo(x - r * 0.42, y + r * 0.34);
      ctx.closePath();
      ctx.stroke();
    } else if (s.type === "airport") {
      ctx.beginPath();
      ctx.moveTo(x - r * 0.5, y);
      ctx.lineTo(x + r * 0.5, y);
      ctx.moveTo(x, y - r * 0.42);
      ctx.lineTo(x + r * 0.28, y + r * 0.28);
      ctx.moveTo(x, y - r * 0.42);
      ctx.lineTo(x - r * 0.28, y + r * 0.28);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  MC.render = function (canvas) {
    const ctx = MC.resizeCanvas(canvas);
    const theme = MC.theme();
    const size = cssSize(canvas);
    ctx.clearRect(0, 0, size.w, size.h);
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, size.w, size.h);

    ctx.save();
    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    const step = MC.CELL * MC.state.camera.scale;
    if (step > 18) {
      const origin = MC.worldToScreen(0, 0, canvas);
      const ox = ((origin.x % step) + step) % step;
      const oy = ((origin.y % step) + step) % step;
      for (let x = ox; x < size.w; x += step) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, size.h); ctx.stroke();
      }
      for (let y = oy; y < size.h; y += step) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size.w, y); ctx.stroke();
      }
    }
    ctx.restore();

    drawLandmarks(ctx, canvas, theme);
    drawHeat(ctx, canvas);

    const stations = MC.stationMap();
    const groups = MC.corridorIndex();
    const geoms = (MC.state.network.lines || []).map(function (line) {
      return { line: line, geom: MC.buildLineGeometry(line, stations, groups) };
    });

    geoms.forEach(function (item) {
      const line = item.line;
      const screen = toScreenPath(canvas, item.geom.bevel);
      const load = MC.lineLoad ? MC.lineLoad(line.id) : 0;
      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      MC.traceBevel(ctx, screen);
      ctx.strokeStyle = load > 0.82 ? "#e23b3b" : line.color;
      ctx.lineWidth = (line.id === MC.state.selectedLineId ? 8.5 : 6.4) * Math.max(0.75, MC.state.camera.scale);
      ctx.stroke();
      if (load > 0.82) {
        ctx.strokeStyle = "rgba(226,59,59,0.35)";
        ctx.lineWidth = 14 * MC.state.camera.scale;
        ctx.stroke();
      }
      ctx.restore();
    });

    drawOD(ctx, canvas, theme);

    (MC.state.trains || []).forEach(function (tr) {
      const line = MC.lineMap()[tr.lineId];
      if (!line) return;
      const geom = geoms.find(function (g) { return g.line.id === line.id; });
      if (!geom) return;
      const pos = MC.pointAlong(geom.geom.points, tr.progress);
      const p = MC.worldToScreen(pos.x, pos.y, canvas);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(pos.angle + (tr.dir < 0 ? Math.PI : 0));
      const w = (16 + tr.consist * 1.4) * Math.max(0.85, MC.state.camera.scale);
      const h = 9 * Math.max(0.85, MC.state.camera.scale);
      ctx.fillStyle = line.color;
      ctx.strokeStyle = "#fffdf8";
      ctx.lineWidth = 1.8;
      roundRect(ctx, -w / 2, -h / 2, w, h, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(255,253,248,0.9)";
      const cars = Math.max(2, Math.round(tr.consist / 2));
      for (let i = 0; i < cars; i++) {
        const cx = -w / 2 + 4 + i * ((w - 8) / cars);
        ctx.fillRect(cx, -h / 2 + 2.2, Math.max(2.2, (w - 10) / cars - 2), h - 4.4);
      }
      ctx.restore();
    });

    (MC.state.network.stations || []).forEach(function (s) {
      const p = MC.worldToScreen(s.x, s.y, canvas);
      const interchange = MC.isInterchange(s.id);
      const selected = s.id === MC.state.selectedStationId || (MC.state.focus && MC.state.focus.stationId === s.id);
      const r = (interchange ? 11 : 7.2) * Math.max(0.8, MC.state.camera.scale);
      ctx.save();
      if (selected) {
        ctx.beginPath();
        ctx.strokeStyle = "#f0c14b";
        ctx.lineWidth = 3;
        ctx.arc(p.x, p.y, r + 7, 0, Math.PI * 2);
        ctx.stroke();
      }
      const load = MC.stationLoad ? MC.stationLoad(s) : 0;
      if (load > 0.78) {
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 180);
        ctx.beginPath();
        ctx.strokeStyle = "rgba(226,59,59," + (0.35 + pulse * 0.45) + ")";
        ctx.lineWidth = 3;
        ctx.arc(p.x, p.y, r + 10 + pulse * 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.fillStyle = theme.stationFill;
      ctx.strokeStyle = theme.stationStroke;
      ctx.lineWidth = interchange ? 2.4 : 1.8;
      if (interchange) {
        roundRect(ctx, p.x - r - 3, p.y - r + 1, (r + 3) * 2, (r - 1) * 2, r);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(p.x, p.y, r - 2.2, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      drawTypeGlyph(ctx, s, p.x, p.y, r * 1.15, theme);
      const typeColor = { residential: "#3d8f62", commercial: "#d0892b", hub: "#c44536", campus: "#2f6fdb", airport: "#8a5ad6" }[s.type] || theme.label;
      ctx.fillStyle = typeColor;
      ctx.beginPath();
      ctx.arc(p.x + r + 8, p.y - 10, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.text;
      ctx.font = (interchange ? "700 " : "600 ") + "12px 'Segoe UI','Microsoft YaHei',sans-serif";
      ctx.fillText(s.name, p.x + r + 14, p.y - 2);
      if ((s.waiting || 0) > 0) {
        ctx.fillStyle = load > 0.75 ? "#c44536" : theme.label;
        ctx.font = "11px 'Segoe UI','Microsoft YaHei',sans-serif";
        ctx.fillText(String(Math.round(s.waiting)), p.x + r + 6, p.y + 12);
      }
      ctx.restore();
    });
  };

  MC.canvasStats = function (canvas) {
    canvas = canvas || MC.canvasEl;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    const data = ctx.getImageData(0, 0, w, h).data;
    let nonBlank = 0;
    const colors = new Set();
    for (let i = 0; i < data.length; i += 16) {
      const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
      if (a > 8 && (r < 250 || g < 250 || b < 250)) nonBlank++;
      colors.add((r << 16) | (g << 8) | b);
    }
    return { nonBlank: nonBlank, colors: colors.size, w: w, h: h };
  };

  MC.sampleHash = function (canvas) {
    canvas = canvas || MC.canvasEl;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    const data = ctx.getImageData(0, 0, w, h).data;
    let acc = "";
    for (let i = 0; i < data.length; i += 97 * 4) {
      acc += data[i] + "," + data[i + 1] + "," + data[i + 2] + ";";
    }
    return MC.hashString(acc);
  };
})(window);
