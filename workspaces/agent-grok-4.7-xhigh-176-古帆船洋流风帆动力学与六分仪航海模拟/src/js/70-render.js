/* Sea, instruments, wake and current visualization */
(function (AOS) {
  const wake = [];
  const foam = [];

  function fitCanvas(c) {
    if (!c) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = c.getBoundingClientRect();
    const w = Math.max(2, Math.floor(rect.width));
    const h = Math.max(2, Math.floor(rect.height));
    if (c.width !== Math.floor(w * dpr) || c.height !== Math.floor(h * dpr)) {
      c.width = Math.floor(w * dpr);
      c.height = Math.floor(h * dpr);
    }
    const ctx = c.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function seaColor(depth, night) {
    const t = AOS.clamp(depth / 50, 0, 1);
    if (night) {
      const r = 6 + t * 8;
      const g = 16 + t * 22;
      const b = 32 + t * 40;
      return `rgb(${r | 0},${g | 0},${b | 0})`;
    }
    const r = 18 + (1 - t) * 70;
    const g = 70 + t * 40 + (1 - t) * 50;
    const b = 92 + t * 50;
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }

  function drawSea(sim) {
    const pack = fitCanvas(document.getElementById("sea-canvas"));
    if (!pack) return;
    const { ctx, w, h } = pack;
    const night = !!sim.env.night;
    const t = sim.time;
    const ship = AOS.World.state;
    const cam = sim.cam;
    const scale = cam.scale;

    const g = ctx.createLinearGradient(0, 0, 0, h);
    if (night) {
      g.addColorStop(0, "#071422");
      g.addColorStop(1, "#0a1c30");
    } else {
      g.addColorStop(0, "#1a6f8c");
      g.addColorStop(0.55, "#0e4d6c");
      g.addColorStop(1, "#0a334c");
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const cell = 18;
    for (let sy = 0; sy < h + cell; sy += cell) {
      for (let sx = 0; sx < w + cell; sx += cell) {
        const wx = ship.x + (sx - w * 0.5) / scale;
        const wy = ship.y - (sy - h * 0.55) / scale;
        const d = AOS.World.depthAt(wx, wy);
        ctx.fillStyle = seaColor(d, night);
        ctx.globalAlpha = 0.55;
        ctx.fillRect(sx, sy, cell + 1, cell + 1);
      }
    }
    ctx.globalAlpha = 1;

    ctx.strokeStyle = night ? "rgba(140,190,210,0.12)" : "rgba(210,240,255,0.16)";
    ctx.lineWidth = 1;
    for (let k = 0; k < 7; k++) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const yy =
          h * 0.2 +
          k * (h / 8) +
          Math.sin(x * 0.02 + t * 1.3 + k) * (4 + sim.env.wave * 8) +
          Math.sin(x * 0.05 - t * 0.8) * 2;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }

    function toScreen(x, y) {
      return {
        x: w * 0.5 + (x - ship.x) * scale,
        y: h * 0.55 - (y - ship.y) * scale,
      };
    }

    if (AOS.World.particles) {
      ctx.lineWidth = 1.6;
      for (const p of AOS.World.particles) {
        const a = toScreen(p.x, p.y);
        if (a.x < -20 || a.y < -20 || a.x > w + 20 || a.y > h + 20) continue;
        const cur = AOS.World.currentAt(p.x, p.y, t);
        const b = toScreen(p.x + cur.x * 0.42, p.y + cur.y * 0.42);
        const c = toScreen(p.x + cur.x * 0.78, p.y + cur.y * 0.78);
        ctx.strokeStyle = night ? "rgba(140,220,235,0.42)" : "rgba(210,250,255,0.55)";
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(b.x, b.y, c.x, c.y);
        ctx.stroke();
      }
    }

    function traceCoast(isl, mul) {
      const pts = AOS.World.coastOutline ? AOS.World.coastOutline(isl, 56) : null;
      ctx.beginPath();
      if (pts && pts.length) {
        pts.forEach((pt, i) => {
          const s = toScreen(isl.x + (pt.x - isl.x) * mul, isl.y + (pt.y - isl.y) * mul);
          if (i === 0) ctx.moveTo(s.x, s.y);
          else ctx.lineTo(s.x, s.y);
        });
        ctx.closePath();
      } else {
        const c = toScreen(isl.x, isl.y);
        ctx.ellipse(c.x, c.y, isl.r * scale * mul, isl.r * scale * mul * 0.82, 0, 0, Math.PI * 2);
      }
    }

    const reefs = AOS.World.reefs || AOS.World.shoals || [];
    for (const rf of reefs) {
      const c = toScreen(rf.x, rf.y);
      const rr = (rf.r || 0.6) * scale;
      ctx.fillStyle = night ? "rgba(70,110,90,0.35)" : "rgba(90,150,120,0.38)";
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, rr * 1.3, rr, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = night ? "rgba(210,230,210,0.35)" : "rgba(230,245,230,0.55)";
      for (let i = 0; i < 8; i++) {
        ctx.fillRect(c.x + (AOS.hash2(i, rf.x) - 0.5) * rr * 1.6, c.y + (AOS.hash2(i, rf.y) - 0.5) * rr, 2, 2);
      }
    }

    const islands = AOS.World.islands || [];
    for (const isl of islands) {
      const c = toScreen(isl.x, isl.y);
      const rr = isl.r * scale;
      [1.62, 1.34, 1.12].forEach((m, i) => {
        traceCoast(isl, m);
        ctx.strokeStyle = `rgba(230,220,170,${0.14 + i * 0.1})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });
      const grd = ctx.createRadialGradient(c.x - rr * 0.2, c.y - rr * 0.2, rr * 0.1, c.x, c.y, rr * 1.15);
      grd.addColorStop(0, night ? "#4a5638" : "#d2be84");
      grd.addColorStop(0.45, night ? "#31402c" : "#7d9450");
      grd.addColorStop(1, night ? "#1c2a20" : "#3d5a32");
      ctx.fillStyle = grd;
      traceCoast(isl, 1);
      ctx.fill();
      ctx.strokeStyle = "rgba(40,30,16,0.55)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      if (isl.lighthouse) {
        ctx.fillStyle = "#d9c27a";
        ctx.fillRect(c.x - 2.4, c.y - rr * 0.72, 4.8, rr * 0.42);
        ctx.fillStyle = night ? "#ffe9a0" : "#fff4c8";
        ctx.beginPath();
        ctx.arc(c.x, c.y - rr * 0.78, 4, 0, Math.PI * 2);
        ctx.fill();
        if (night) {
          ctx.fillStyle = "rgba(255,230,150,0.18)";
          ctx.beginPath();
          ctx.moveTo(c.x, c.y - rr * 0.78);
          ctx.arc(c.x, c.y - rr * 0.78, 46, -0.4, 0.5);
          ctx.fill();
        }
      }
      ctx.fillStyle = night ? "#efe0b4" : "#1b140c";
      ctx.font = "12px Palatino, 'Songti SC', serif";
      ctx.textAlign = "center";
      ctx.fillText(isl.name, c.x, c.y + rr * 0.92);
    }

    for (let i = 1; i < wake.length; i++) {
      const a = toScreen(wake[i - 1].x, wake[i - 1].y);
      const b = toScreen(wake[i].x, wake[i].y);
      const age = (t - wake[i].t) / 8;
      const alpha = AOS.clamp(0.62 - age * 0.5, 0, 0.62);
      ctx.strokeStyle = `rgba(236,248,255,${alpha})`;
      ctx.lineWidth = 3 + (1 - age) * 9;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.55})`;
      ctx.lineWidth = 1.4 + (1 - age) * 3;
      ctx.beginPath();
      ctx.moveTo(a.x + 3, a.y + 2);
      ctx.lineTo(b.x + 3, b.y + 2);
      ctx.stroke();
    }

    const sp = toScreen(ship.x, ship.y);
    const hdg = sim.phys.hdg;
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate(AOS.degToRad(hdg));
    ctx.scale(1.55, 1.55);
    const heel = AOS.degToRad(sim.phys.heel || 0);
    ctx.transform(1, 0, Math.sin(heel) * 0.28, 1, 0, 0);
    ctx.fillStyle = "rgba(8,16,24,0.28)";
    ctx.beginPath();
    ctx.ellipse(2, 4, 12, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#4a2c16";
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.quadraticCurveTo(11, -6, 9, 17);
    ctx.lineTo(-9, 17);
    ctx.quadraticCurveTo(-11, -6, 0, -24);
    ctx.fill();
    ctx.strokeStyle = "#c9a15a";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = "#d8b56a";
    ctx.fillRect(-1.4, -20, 2.8, 32);
    ctx.fillRect(-7, 8, 14, 2);
    const flap = sim.phys.luffing ? Math.sin(t * 22) * 8 : 0;
    const sail = 12 + sim.phys.mainArea * 12;
    ctx.fillStyle = sim.phys.luffing ? "rgba(245,236,210,0.72)" : "rgba(248,240,220,0.95)";
    ctx.beginPath();
    ctx.moveTo(1.4, -18);
    ctx.quadraticCurveTo(sail + flap, -5, 2.2, 13);
    ctx.quadraticCurveTo(sail * 0.45, 2, 1.4, -18);
    ctx.fill();
    ctx.fillStyle = "rgba(236,226,200,0.92)";
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(-10 - flap * 0.35, -3);
    ctx.lineTo(0, 3);
    ctx.fill();
    ctx.restore();

    function arrow(fromDeg, len, color, label) {
      const to = AOS.normDeg(fromDeg + 180);
      const v = AOS.hdgVec(to);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(sp.x + v.x * len, sp.y - v.y * len);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sp.x + v.x * len, sp.y - v.y * len, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "11px sans-serif";
      ctx.fillText(label, sp.x + v.x * (len + 10), sp.y - v.y * (len + 10));
    }
    arrow(sim.env.trueWindDir, 46, "#7fd0ff", "真风");
    arrow(sim.aw.dirFrom, 38, "#ffd27a", "视风");
    const cogv = AOS.hdgVec(ship.cog || hdg);
    ctx.strokeStyle = "#9dffb0";
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(sp.x, sp.y);
    ctx.lineTo(sp.x + cogv.x * 34, sp.y - cogv.y * 34);
    ctx.stroke();
    ctx.setLineDash([]);

    if (night) {
      ctx.fillStyle = "rgba(4,10,22,0.16)";
      ctx.fillRect(0, 0, w, h);
    }
  }

  function drawCompass(sim) {
    const pack = fitCanvas(document.getElementById("compass-canvas"));
    if (!pack) return;
    const { ctx, w, h } = pack;
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const R = Math.min(w, h) * 0.42;
    const brass = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.15);
    brass.addColorStop(0, "#3a2a12");
    brass.addColorStop(0.7, "#8a6a2a");
    brass.addColorStop(1, "#d4b46a");
    ctx.fillStyle = brass;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0d1c2e";
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#e6d3a0";
    ctx.lineWidth = 1;
    for (let d = 0; d < 360; d += 10) {
      const a = AOS.degToRad(d);
      const inner = d % 30 === 0 ? R * 0.82 : R * 0.9;
      ctx.beginPath();
      ctx.moveTo(cx + Math.sin(a) * inner, cy - Math.cos(a) * inner);
      ctx.lineTo(cx + Math.sin(a) * R * 0.98, cy - Math.cos(a) * R * 0.98);
      ctx.stroke();
    }
    ctx.fillStyle = "#f0e2b8";
    ctx.font = "11px Palatino, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    [["N", 0], ["E", 90], ["S", 180], ["W", 270]].forEach(([lab, d]) => {
      const a = AOS.degToRad(d);
      ctx.fillText(lab, cx + Math.sin(a) * R * 0.7, cy - Math.cos(a) * R * 0.7);
    });

    function needle(deg, color, len, width) {
      const a = AOS.degToRad(deg);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.sin(a) * R * len, cy - Math.cos(a) * R * len);
      ctx.stroke();
    }
    needle(sim.phys.hdg, "#f4efe2", 0.78, 3);
    needle(AOS.World.state.cog || sim.phys.hdg, "#8dffb0", 0.62, 2);
    needle(sim.env.trueWindDir, "#7fd0ff", 0.88, 2);
    needle(sim.aw.dirFrom, "#ffd27a", 0.8, 2);
    ctx.fillStyle = "#c9a227";
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPolar(sim) {
    const pack = fitCanvas(document.getElementById("polar-canvas"));
    if (!pack) return;
    const { ctx, w, h } = pack;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#102033";
    ctx.fillRect(0, 0, w, h);
    const cx = w * 0.5;
    const cy = h * 0.92;
    const R = Math.min(w * 0.46, h * 0.84);
    const polar = AOS.Physics.inspectPolar(sim.phys, sim.env);
    const maxB = Math.max(polar.hullMax, 1);
    ctx.strokeStyle = "rgba(230,210,160,0.18)";
    for (let k = 1; k <= 4; k++) {
      ctx.beginPath();
      ctx.arc(cx, cy, (R * k) / 4, Math.PI, 0);
      ctx.stroke();
    }
    for (let twa = 0; twa <= 180; twa += 30) {
      const a = AOS.degToRad(twa);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.sin(a) * R, cy - Math.cos(a) * R);
      ctx.stroke();
      ctx.fillStyle = "#cbb98a";
      ctx.font = "10px sans-serif";
      ctx.fillText(String(twa), cx + Math.sin(a) * (R + 10), cy - Math.cos(a) * (R + 10));
    }
    ctx.beginPath();
    polar.samples.forEach((s, i) => {
      const a = AOS.degToRad(s.twa);
      const rr = (s.bsp / maxB) * R;
      const x = cx + Math.sin(a) * rr;
      const y = cy - Math.cos(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = "#e0b15a";
    ctx.lineWidth = 2;
    ctx.stroke();

    function mark(twa, color) {
      const bsp = AOS.Physics.polarSpeed(twa, sim.env.trueWindSpd, sim.ctrl.reef);
      const a = AOS.degToRad(twa);
      const rr = (bsp / maxB) * R;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx + Math.sin(a) * rr, cy - Math.cos(a) * rr, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    mark(polar.vmgUp.twa, "#7fd0ff");
    mark(polar.vmgDown.twa, "#9dffb0");
    const twaAbs = Math.abs(AOS.degDiff(sim.env.trueWindDir, sim.phys.hdg));
    mark(twaAbs, "#ff8a6a");
    ctx.fillStyle = "#e8d7a8";
    ctx.font = "11px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`VMG↑ ${polar.vmgUp.twa.toFixed(0)}°  VMG↓ ${polar.vmgDown.twa.toFixed(0)}°`, 8, 14);
  }

  function drawHelm(sim) {
    const pack = fitCanvas(document.getElementById("helm-wheel"));
    if (!pack) return;
    const { ctx, w, h } = pack;
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const R = Math.min(w, h) * 0.42;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sim.phys.rudder * 0.9);
    ctx.strokeStyle = "#c9a15a";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
      ctx.lineTo(Math.cos(a) * (R + 10), Math.sin(a) * (R + 10));
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (R + 12), Math.sin(a) * (R + 12), 4, 0, Math.PI * 2);
      ctx.fillStyle = "#e6d3a0";
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = "#8a6a2a";
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  AOS.Render = {
    pushWake(sim) {
      const w = AOS.World.state;
      if (!wake.length || Math.hypot(w.x - wake[wake.length - 1].x, w.y - wake[wake.length - 1].y) > 0.04) {
        wake.push({ x: w.x, y: w.y, t: sim.time });
      }
      while (wake.length && sim.time - wake[0].t > 9) wake.shift();
    },
    draw(sim) {
      drawSea(sim);
      drawCompass(sim);
      drawPolar(sim);
      drawHelm(sim);
      const chart = document.getElementById("chart-canvas");
      if (chart && AOS.Chart && AOS.Chart.draw) {
        const pack = fitCanvas(chart);
        if (pack) AOS.Chart.draw(pack.ctx, pack.w, pack.h);
      }
      if (AOS.Nav && AOS.Nav.sextantOpen) {
        const sx = document.getElementById("sextant-canvas");
        if (sx && AOS.Nav.drawSextant) {
          const pack = fitCanvas(sx);
          if (pack) AOS.Nav.drawSextant(pack.ctx, pack.w, pack.h, sim.time);
        }
      }
      const ch = document.getElementById("chrono-canvas");
      if (ch && AOS.Nav && AOS.Nav.drawChronometer) {
        const pack = fitCanvas(ch);
        if (pack) AOS.Nav.drawChronometer(pack.ctx, pack.w, pack.h);
      }
    },
    canvasStats(selector) {
      const c = document.querySelector(selector);
      if (!c) return { nonBlank: 0, colors: 0 };
      const ctx = c.getContext("2d");
      const w = c.width;
      const h = c.height;
      if (!w || !h) return { nonBlank: 0, colors: 0 };
      const data = ctx.getImageData(0, 0, w, h).data;
      const seen = new Set();
      let nonBlank = 0;
      const step = Math.max(4, Math.floor((w * h) / 8000)) * 4;
      for (let i = 0; i < data.length; i += step) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const a = data[i + 3];
        if (a > 8 && (r > 8 || g > 8 || b > 8)) nonBlank++;
        seen.add((r >> 4) + "," + (g >> 4) + "," + (b >> 4));
      }
      return { nonBlank, colors: seen.size, w, h };
    },
  };
})(window.AOS);
