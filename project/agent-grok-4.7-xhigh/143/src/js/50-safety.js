(function (global) {
  "use strict";

  const SR = global.SkyRadarCore;
  const seenRa = {};
  const seenTa = {};
  const seenStorm = {};

  function vel(f) {
    return {
      x: Math.sin(f.track * SR.DEG) * f.gs / 3600,
      y: Math.cos(f.track * SR.DEG) * f.gs / 3600,
    };
  }

  SR.cpaPair = function (a, b) {
    const rx = b.x - a.x;
    const ry = b.y - a.y;
    const va = vel(a);
    const vb = vel(b);
    const vx = vb.x - va.x;
    const vy = vb.y - va.y;
    const v2 = vx * vx + vy * vy;
    let t = v2 < 1e-10 ? 0 : -((rx * vx + ry * vy) / v2);
    t = SR.clamp(t, 0, SR.PRED_SEC);
    const cx = rx + vx * t;
    const cy = ry + vy * t;
    const dist = SR.hypot(cx, cy);
    const vert = Math.abs((b.alt + b.vs * t / 60) - (a.alt + a.vs * t / 60));
    return { t: t, dist: dist, vert: vert };
  };

  SR.seedStorms = function (intense) {
    const base = intense
      ? [
          { x: -18, y: 16, r: 7.5, peak: 58, vx: 0.012, vy: -0.008 },
          { x: 16, y: 14, r: 6.8, peak: 54, vx: -0.01, vy: -0.01 },
          { x: 14, y: -15, r: 7.2, peak: 56, vx: -0.008, vy: 0.01 },
          { x: -16, y: -14, r: 6.4, peak: 52, vx: 0.01, vy: 0.008 },
          { x: 4, y: 22, r: 5.6, peak: 49, vx: 0.006, vy: -0.012 },
        ]
      : [
          { x: -24, y: 20, r: 5.4, peak: 46, vx: 0.01, vy: -0.006 },
          { x: 26, y: -18, r: 5.0, peak: 42, vx: -0.008, vy: 0.007 },
          { x: 8, y: 28, r: 4.6, peak: 38, vx: 0.005, vy: -0.009 },
        ];
    SR.storms = base.map(function (s, i) {
      return {
        id: "CB" + (i + 1),
        x: s.x,
        y: s.y,
        r: s.r,
        peak: s.peak,
        vx: s.vx,
        vy: s.vy,
        phase: i * 0.7,
      };
    });
  };

  function stormDbz(st, x, y) {
    const d = SR.hypot(x - st.x, y - st.y);
    if (d > st.r) return 0;
    return st.peak * (1 - d / st.r);
  }

  SR.stormAt = function (x, y) {
    let best = 0;
    SR.storms.forEach(function (st) {
      best = Math.max(best, stormDbz(st, x, y));
    });
    return best;
  };

  SR.tickSafety = function (dt) {
    if (dt <= 0) return;
    SR.storms.forEach(function (st) {
      st.phase += dt * 0.35;
      st.x += st.vx * dt * 8 + Math.sin(st.phase) * 0.01;
      st.y += st.vy * dt * 8 + Math.cos(st.phase * 0.8) * 0.01;
      st.r = SR.clamp(st.r + Math.sin(st.phase * 0.6) * 0.01, 3.6, 9.2);
      if (Math.abs(st.x) > 50) st.vx *= -1;
      if (Math.abs(st.y) > 50) st.vy *= -1;
    });

    SR.flights.forEach(function (f) {
      const dbz = SR.stormAt(f.x, f.y);
      f.inStorm = dbz >= 40;
      f.stormWarn = dbz >= 30;
      f.dbz = dbz;
      if (f.inStorm) {
        const key = f.id;
        if (!seenStorm[key] || SR.state.simTime - seenStorm[key] > 12) {
          seenStorm[key] = SR.state.simTime;
          SR.state.stats.stormHits += 1;
          SR.logAtc(f.callsign + " 误入强雷暴区，注意颠簸并引导绕飞", "ta");
          if (SR.playAlert) SR.playAlert("storm");
        }
      }
    });

    const next = [];
    for (let i = 0; i < SR.flights.length; i++) {
      for (let j = i + 1; j < SR.flights.length; j++) {
        const a = SR.flights[i];
        const b = SR.flights[j];
        if (!a.alive || !b.alive) continue;
        if (a.phase === "着陆" || b.phase === "着陆") continue;
        const horiz = SR.dist(a, b);
        const vert = Math.abs(a.alt - b.alt);
        const cpa = SR.cpaPair(a, b);
        let level = null;
        if (horiz < SR.SEP_NM && vert < SR.SEP_FT) level = "RA";
        else if (cpa.dist < SR.SEP_NM && cpa.vert < SR.SEP_FT && cpa.t <= SR.PRED_SEC) level = "TA";
        if (!level) continue;
        const pair = a.id < b.id ? a.id + "-" + b.id : b.id + "-" + a.id;
        next.push({
          a: a.id,
          b: b.id,
          callA: a.callsign,
          callB: b.callsign,
          level: level,
          horiz: horiz,
          vert: vert,
          cpa: cpa.dist,
          tau: cpa.t,
        });
        if (level === "RA") {
          if (!seenRa[pair] || SR.state.simTime - seenRa[pair] > 8) {
            seenRa[pair] = SR.state.simTime;
            SR.state.stats.ra += 1;
            SR.state.stats.violations += 1;
            SR.logAtc("RA " + a.callsign + " / " + b.callsign + " 间隔 " + horiz.toFixed(1) + "nm / " + Math.round(vert) + "ft", "ra");
            if (SR.playAlert) SR.playAlert("ra");
          }
        } else if (!seenTa[pair] || SR.state.simTime - seenTa[pair] > 10) {
          seenTa[pair] = SR.state.simTime;
          SR.state.stats.ta += 1;
          SR.logAtc("TA " + a.callsign + " / " + b.callsign + " CPA " + cpa.dist.toFixed(1) + "nm / " + cpa.t.toFixed(0) + "s", "ta");
          if (SR.playAlert) SR.playAlert("ta");
        }
      }
    }
    SR.conflicts = next;
    SR.updateScore();
  };

  SR.updateScore = function () {
    const st = SR.state.stats;
    const emergOpen = SR.flights.filter(function (f) { return f.emergency && f.phase !== "着陆"; }).length;
    let score = 100 - st.violations * 6 - st.stormHits * 2 - emergOpen * 3 + Math.min(8, st.landings);
    score = SR.clamp(score, 0, 100);
    SR.state.score = score;
    SR.state.grade = score >= 92 ? "S" : score >= 82 ? "A" : score >= 70 ? "B" : score >= 55 ? "C" : "D";
  };

  SR.injectEmergency = function (id, kind) {
    let f = id ? SR.getFlight(id) : SR.getFlight(SR.state.selectedId);
    if (!f) {
      f = SR.flights.find(function (x) { return !x.emergency && x.role === "ARR"; }) || SR.flights[0];
    }
    if (!f) return null;
    const mayday = kind === "MAYDAY" || kind === "FUEL" || kind === "ENGINE";
    f.emergency = mayday ? "MAYDAY" : "PANPAN";
    f.emergencyKind = kind === "PANPAN" || kind === "MEDICAL" ? "MEDICAL" : kind === "ENGINE" ? "ENGINE" : "FUEL";
    if (f.emergencyKind === "FUEL") {
      f.fuelMin = Math.min(f.fuelMin, 11);
      f.fuelPct = Math.min(f.fuelPct, 12);
    }
    f.role = "ARR";
    f.phase = "紧急";
    const rec = SR.activeRunways();
    f.runway = rec.left;
    SR.selectFlight(f.id);
    SR.logAtc(f.emergency + " " + f.callsign + " " + (f.emergencyKind === "FUEL" ? "紧急油量" : f.emergencyKind === "ENGINE" ? "单发故障" : "机上医疗优先") + "，优先引导", "em");
    if (SR.playAlert) SR.playAlert("em");
    SR.updateScore();
    return SR.publicFlight(f);
  };

  SR.drawStorms = function (ctx) {
    SR.storms.forEach(function (st) {
      const p = SR.nmToPx(st.x, st.y);
      const layers = [
        { k: 1.0, c: "rgba(40, 180, 90, 0.16)", d: 28 },
        { k: 0.68, c: "rgba(230, 200, 50, 0.18)", d: 40 },
        { k: 0.38, c: "rgba(230, 70, 60, 0.22)", d: 50 },
      ];
      layers.forEach(function (ly) {
        ctx.beginPath();
        ctx.fillStyle = ly.c;
        ctx.arc(p.x, p.y, st.r * ly.k * SR.view.px, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = "rgba(255, 210, 120, 0.7)";
      ctx.font = 10 * SR.view.dpr + "px Consolas, monospace";
      ctx.fillText(st.id + " " + Math.round(st.peak) + "dBZ", p.x + 6 * SR.view.dpr, p.y - 6 * SR.view.dpr);
    });
  };

  SR.drawConflicts = function (ctx) {
    SR.conflicts.forEach(function (c) {
      const a = SR.getFlight(c.a);
      const b = SR.getFlight(c.b);
      if (!a || !b) return;
      const pa = SR.nmToPx(a.x, a.y);
      const pb = SR.nmToPx(b.x, b.y);
      ctx.save();
      ctx.strokeStyle = c.level === "RA" ? "rgba(255, 80, 96, 0.95)" : "rgba(240, 193, 74, 0.9)";
      ctx.lineWidth = (c.level === "RA" ? 2.2 : 1.5) * SR.view.dpr;
      if (c.level === "RA" && Math.floor(SR.state.time * 6) % 2 === 0) ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.font = 10 * SR.view.dpr + "px Consolas, monospace";
      ctx.fillText(c.level + " CPA " + c.cpa.toFixed(1) + "nm " + c.tau.toFixed(0) + "s", (pa.x + pb.x) / 2 + 6, (pa.y + pb.y) / 2 - 6);
      ctx.restore();
    });
  };
})(window);
