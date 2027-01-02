(function (global) {
  "use strict";

  const MC = global.MetroCraftCore;

  MC.snapGrid = function (x, y) {
    return { x: Math.round(x), y: Math.round(y) };
  };

  MC.segmentKind = function (a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);
    if (adx < 1e-6 && ady < 1e-6) return "point";
    if (ady < 1e-6) return "h";
    if (adx < 1e-6) return "v";
    if (Math.abs(adx - ady) < 1e-6) return "d";
    return "free";
  };

  MC.octilinearPair = function (a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const sx = Math.sign(dx) || 0;
    const sy = Math.sign(dy) || 0;
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);
    const pts = [{ x: a.x, y: a.y }];
    if (adx < 1e-9 && ady < 1e-9) return pts;
    if (adx < 1e-9 || ady < 1e-9 || Math.abs(adx - ady) < 1e-9) {
      pts.push({ x: b.x, y: b.y });
      return pts;
    }
    if (adx > ady) {
      const mid = { x: a.x + sx * (adx - ady), y: a.y };
      pts.push(mid);
    } else {
      const mid = { x: a.x, y: a.y + sy * (ady - adx) };
      pts.push(mid);
    }
    pts.push({ x: b.x, y: b.y });
    return pts;
  };

  MC.octilinearPath = function (points) {
    if (!points || points.length === 0) return [];
    const out = [{ x: points[0].x, y: points[0].y }];
    for (let i = 1; i < points.length; i++) {
      const pair = MC.octilinearPair(points[i - 1], points[i]);
      for (let j = 1; j < pair.length; j++) out.push(pair[j]);
    }
    return MC.dedupePath(out);
  };

  MC.dedupePath = function (pts) {
    const out = [];
    pts.forEach(function (p) {
      const last = out[out.length - 1];
      if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 1e-6) out.push({ x: p.x, y: p.y });
    });
    return out;
  };

  MC.polylineLength = function (pts) {
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += MC.dist(pts[i - 1], pts[i]);
    return len;
  };

  MC.pointAlong = function (pts, t) {
    if (!pts.length) return { x: 0, y: 0, angle: 0 };
    if (pts.length === 1) return { x: pts[0].x, y: pts[0].y, angle: 0 };
    const total = MC.polylineLength(pts);
    let remain = MC.clamp(t, 0, 1) * total;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const d = MC.dist(a, b);
      if (remain <= d || i === pts.length - 1) {
        const u = d < 1e-9 ? 0 : remain / d;
        return {
          x: MC.lerp(a.x, b.x, u),
          y: MC.lerp(a.y, b.y, u),
          angle: Math.atan2(b.y - a.y, b.x - a.x),
        };
      }
      remain -= d;
    }
    const last = pts[pts.length - 1];
    return { x: last.x, y: last.y, angle: 0 };
  };

  function lineIntersect(p1, p2, p3, p4) {
    const d = (p1.x - p2.x) * (p3.y - p4.y) - (p1.y - p2.y) * (p3.x - p4.x);
    if (Math.abs(d) < 1e-9) return { x: p2.x, y: p2.y };
    const t = ((p1.x - p3.x) * (p3.y - p4.y) - (p1.y - p3.y) * (p3.x - p4.x)) / d;
    return { x: p1.x + t * (p2.x - p1.x), y: p1.y + t * (p2.y - p1.y) };
  }

  MC.offsetPolyline = function (pts, dist) {
    if (!pts || pts.length < 2 || Math.abs(dist) < 1e-9) {
      return (pts || []).map(function (p) { return { x: p.x, y: p.y }; });
    }
    const segs = [];
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i].x - pts[i - 1].x;
      const dy = pts[i].y - pts[i - 1].y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * dist;
      const ny = (dx / len) * dist;
      segs.push({
        a: { x: pts[i - 1].x + nx, y: pts[i - 1].y + ny },
        b: { x: pts[i].x + nx, y: pts[i].y + ny },
      });
    }
    const out = [{ x: segs[0].a.x, y: segs[0].a.y }];
    for (let i = 1; i < segs.length; i++) {
      out.push(lineIntersect(segs[i - 1].a, segs[i - 1].b, segs[i].a, segs[i].b));
    }
    const last = segs[segs.length - 1].b;
    out.push({ x: last.x, y: last.y });
    return out;
  };

  MC.bevelPath = function (pts, radius) {
    if (!pts || pts.length < 3) return (pts || []).map(function (p) { return { x: p.x, y: p.y, bevel: false }; });
    const r = radius == null ? MC.BEVEL : radius;
    const out = [{ x: pts[0].x, y: pts[0].y, bevel: false }];
    for (let i = 1; i < pts.length - 1; i++) {
      const prev = pts[i - 1];
      const cur = pts[i];
      const next = pts[i + 1];
      const d1 = MC.dist(prev, cur);
      const d2 = MC.dist(cur, next);
      const cut = Math.min(r, d1 * 0.45, d2 * 0.45);
      if (cut < 0.02) {
        out.push({ x: cur.x, y: cur.y, bevel: false });
        continue;
      }
      const a = {
        x: cur.x - ((cur.x - prev.x) / d1) * cut,
        y: cur.y - ((cur.y - prev.y) / d1) * cut,
      };
      const b = {
        x: cur.x + ((next.x - cur.x) / d2) * cut,
        y: cur.y + ((next.y - cur.y) / d2) * cut,
      };
      out.push({ x: a.x, y: a.y, bevel: false });
      out.push({ x: cur.x, y: cur.y, bevel: true, qx: b.x, qy: b.y });
    }
    const last = pts[pts.length - 1];
    out.push({ x: last.x, y: last.y, bevel: false });
    return out;
  };

  MC.traceBevel = function (ctx, bevelPts) {
    if (!bevelPts.length) return;
    ctx.beginPath();
    ctx.moveTo(bevelPts[0].x, bevelPts[0].y);
    for (let i = 1; i < bevelPts.length; i++) {
      const p = bevelPts[i];
      if (p.bevel) ctx.quadraticCurveTo(p.x, p.y, p.qx, p.qy);
      else ctx.lineTo(p.x, p.y);
    }
  };

  MC.edgeKey = function (a, b) {
    return a < b ? a + "|" + b : b + "|" + a;
  };

  MC.corridorIndex = function () {
    const groups = Object.create(null);
    (MC.state.network.lines || []).forEach(function (line) {
      const ids = line.stations.slice();
      if (line.loop && ids.length > 2) ids.push(ids[0]);
      for (let i = 1; i < ids.length; i++) {
        const key = MC.edgeKey(ids[i - 1], ids[i]);
        if (!groups[key]) groups[key] = [];
        if (groups[key].indexOf(line.id) < 0) groups[key].push(line.id);
      }
    });
    Object.keys(groups).forEach(function (k) {
      groups[k].sort();
    });
    return groups;
  };

  MC.lineOffsetOnEdge = function (lineId, a, b, groups) {
    const key = MC.edgeKey(a, b);
    const list = groups[key] || [lineId];
    const n = list.length;
    const idx = Math.max(0, list.indexOf(lineId));
    return (idx - (n - 1) / 2) * MC.OFFSET;
  };

  MC.buildLineGeometry = function (line, stations, groups) {
    const ids = line.stations.slice();
    if (line.loop && ids.length > 2) ids.push(ids[0]);
    const raw = [];
    const hops = [];
    for (let i = 1; i < ids.length; i++) {
      const sa = stations[ids[i - 1]];
      const sb = stations[ids[i]];
      if (!sa || !sb) continue;
      const pair = MC.octilinearPair(sa, sb);
      const offset = MC.lineOffsetOnEdge(line.id, sa.id, sb.id, groups);
      const shifted = MC.offsetPolyline(pair, offset);
      hops.push({
        from: sa.id,
        to: sb.id,
        points: shifted,
        offset: offset,
        kinds: pair.slice(1).map(function (p, idx) {
          return MC.segmentKind(pair[idx], p);
        }),
      });
      shifted.forEach(function (p, idx) {
        if (raw.length && idx === 0) return;
        raw.push(p);
      });
    }
    const clean = MC.dedupePath(raw);
    return {
      lineId: line.id,
      points: clean,
      bevel: MC.bevelPath(clean, MC.BEVEL),
      hops: hops,
    };
  };

  MC.inspectGeometry = function () {
    const stations = MC.stationMap();
    const groups = MC.corridorIndex();
    const lines = (MC.state.network.lines || []).map(function (line) {
      return MC.buildLineGeometry(line, stations, groups);
    });
    const corridors = Object.keys(groups)
      .filter(function (k) { return groups[k].length > 1; })
      .map(function (k) {
        return { key: k, lineIds: groups[k].slice(), offsets: groups[k].map(function (id, i, arr) {
          return (i - (arr.length - 1) / 2) * MC.OFFSET;
        }) };
      });
    return { lines: lines, corridors: corridors, groups: groups };
  };

  MC.worldToScreen = function (x, y, canvas) {
    const cam = MC.state.camera;
    const cx = canvas.width / (window.devicePixelRatio || 1) / 2;
    const cy = canvas.height / (window.devicePixelRatio || 1) / 2;
    return {
      x: cx + (x * MC.CELL + cam.x) * cam.scale,
      y: cy + (y * MC.CELL + cam.y) * cam.scale,
    };
  };

  MC.screenToWorld = function (sx, sy, canvas) {
    const cam = MC.state.camera;
    const cx = canvas.width / (window.devicePixelRatio || 1) / 2;
    const cy = canvas.height / (window.devicePixelRatio || 1) / 2;
    return {
      x: ((sx - cx) / cam.scale - cam.x) / MC.CELL,
      y: ((sy - cy) / cam.scale - cam.y) / MC.CELL,
    };
  };

  MC.fitCamera = function (canvas) {
    const sts = MC.state.network.stations || [];
    if (!sts.length) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    sts.forEach(function (s) {
      minX = Math.min(minX, s.x);
      minY = Math.min(minY, s.y);
      maxX = Math.max(maxX, s.x);
      maxY = Math.max(maxY, s.y);
    });
    const w = canvas.clientWidth || 800;
    const h = canvas.clientHeight || 600;
    const pad = 90;
    const sx = (w - pad * 2) / Math.max(1, (maxX - minX) * MC.CELL);
    const sy = (h - pad * 2) / Math.max(1, (maxY - minY) * MC.CELL);
    const scale = MC.clamp(Math.min(sx, sy), 0.45, 1.8);
    const midX = ((minX + maxX) / 2) * MC.CELL;
    const midY = ((minY + maxY) / 2) * MC.CELL;
    MC.state.camera.scale = scale;
    MC.state.camera.x = -midX;
    MC.state.camera.y = -midY;
  };
})(window);
