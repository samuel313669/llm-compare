/* Canvas rendering: sea, particles, ship, polar, sextant overlay */
(function () {
  const particles = [];
  const wake = [];

  AOS.Render = {
    init(sim) {
      this.sim = sim;
      this.sea = document.getElementById('sea-canvas');
      this.polar = document.getElementById('polar-canvas');
      this.chart = document.getElementById('chart-canvas');
      this.sctx = this.sea.getContext('2d');
      this.pctx = this.polar.getContext('2d');
      this.cctx = this.chart.getContext('2d');
      for (let i = 0; i < 220; i++) {
        particles.push({
          x: Math.random() * 800 - 400,
          y: Math.random() * 600 - 300,
          life: Math.random(),
        });
      }
    },

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const id of ['sea-canvas', 'polar-canvas', 'chart-canvas']) {
        const c = document.getElementById(id);
        const r = c.parentElement.getBoundingClientRect();
        c.width = Math.max(120, r.width * dpr);
        c.height = Math.max(120, r.height * dpr);
        c.style.width = `${r.width}px`;
        c.style.height = `${r.height}px`;
        c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    },

    drawSea(t) {
      const ctx = this.sctx;
      const w = this.sea.clientWidth;
      const h = this.sea.clientHeight;
      const sim = this.sim;
      const env = sim.env;
      const boat = sim.boat;
      const wx = AOS.World.state;

      const sky = env.night
        ? ['#020818', '#0b1d3a']
        : ['#1a4a7a', '#0e3358', '#062842'];
      const g = ctx.createLinearGradient(0, 0, 0, h * 0.55);
      sky.forEach((c, i) => g.addColorStop(i / (sky.length - 1), c));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      const seaTop = h * 0.42;
      const seaG = ctx.createLinearGradient(0, seaTop, 0, h);
      seaG.addColorStop(0, env.night ? '#0a2640' : '#1e6f9f');
      seaG.addColorStop(1, env.night ? '#041018' : '#0a3a5a');
      ctx.fillStyle = seaG;
      ctx.fillRect(0, seaTop, w, h - seaTop);

      ctx.save();
      ctx.translate(w / 2, h * 0.62);
      const zoom = 22;
      ctx.scale(zoom, zoom);
      ctx.translate(-wx.x, -wx.y);

      for (const isl of AOS.World.islands) {
        const depth = AOS.World.depthAt(isl.x, isl.y);
        ctx.fillStyle = depth < 3 ? '#b9a273' : '#2d6b3f';
        ctx.beginPath();
        ctx.arc(isl.x, isl.y, isl.r, 0, AOS.TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(80,50,20,0.45)';
        ctx.stroke();
      }

      const cur = AOS.World.sampleCurrent(wx.x, wx.y, env.currentStrength);
      for (const p of particles) {
        p.life += 0.008 + env.currentStrength * 0.004;
        const ang = Math.atan2(cur.y, cur.x) + Math.sin(t * 0.001 + p.life) * 0.2;
        p.x += Math.cos(ang) * 0.09;
        p.y += Math.sin(ang) * 0.09;
        if (p.life > 1) {
          p.life = 0;
          p.x = wx.x + (Math.random() - 0.5) * 18;
          p.y = wx.y + (Math.random() - 0.5) * 12;
        }
        ctx.strokeStyle = `rgba(180,220,255,${0.08 + p.life * 0.12})`;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(ang) * 0.5, p.y - Math.sin(ang) * 0.5);
        ctx.stroke();
      }

      ctx.restore();

      this.drawShip(ctx, w, h, boat, t);
      if (boat.stw > 0.4) {
        wake.push({ x: w / 2, y: h * 0.62 + 18, a: boat.hdg, life: 1 });
        if (wake.length > 40) wake.shift();
      }
      for (const ww of wake) {
        ww.life -= 0.02;
        ctx.fillStyle = `rgba(255,255,255,${ww.life * 0.35})`;
        ctx.beginPath();
        ctx.ellipse(ww.x, ww.y, 12 * ww.life, 4 * ww.life, 0, 0, AOS.TAU);
        ctx.fill();
      }
      wake.filter((w) => w.life > 0);
    },

    drawShip(ctx, w, h, boat, t) {
      const cx = w / 2;
      const cy = h * 0.62;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(AOS.degToRad(boat.hdg));
      ctx.rotate(AOS.degToRad(-boat.heel * 0.15));

      const rock = boat.luffing ? Math.sin(t * 0.02) * 3 : Math.sin(t * 0.004) * 1.2;
      ctx.translate(rock, 0);

      ctx.fillStyle = '#3a2510';
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(8, 12);
      ctx.lineTo(-8, 12);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#d4b483';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(0, -36 - boat.mainArea * 8);
      ctx.stroke();

      const sailW = 6 + boat.mainArea * 10;
      ctx.fillStyle = boat.luffing ? 'rgba(240,230,200,0.55)' : 'rgba(245,238,215,0.92)';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      const flutter = boat.luffing ? Math.sin(t * 0.05) * 4 : 0;
      ctx.quadraticCurveTo(sailW + flutter, -20, flutter, -34 - boat.mainArea * 6);
      ctx.lineTo(0, -38 - boat.mainArea * 6);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    },

    drawPolar() {
      const ctx = this.pctx;
      const w = this.polar.clientWidth;
      const h = this.polar.clientHeight;
      const cx = w / 2;
      const cy = h / 2;
      const R = Math.min(w, h) * 0.42;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(8,18,36,0.85)';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(201,162,39,0.35)';
      ctx.lineWidth = 1;
      for (let ring = 0.25; ring <= 1; ring += 0.25) {
        ctx.beginPath();
        ctx.arc(cx, cy, R * ring, 0, AOS.TAU);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx - R, cy);
      ctx.lineTo(cx + R, cy);
      ctx.moveTo(cx, cy - R);
      ctx.lineTo(cx, cy + R);
      ctx.stroke();

      const sim = this.sim;
      const tws = sim.env.trueWindSpd;
      const reef = sim.ctrl.reef;
      ctx.strokeStyle = 'rgba(120,200,255,0.55)';
      ctx.beginPath();
      for (let twa = 0; twa <= 180; twa += 2) {
        const spd = AOS.Physics.polarSpeed(twa, tws, reef);
        const r = (spd / AOS.Physics.hullSpeedKnots()) * R;
        const ang = AOS.degToRad(twa - 90);
        const x = cx + Math.cos(ang) * r;
        const y = cy + Math.sin(ang) * r;
        if (twa === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let twa = 180; twa >= 0; twa -= 2) {
        const spd = AOS.Physics.polarSpeed(twa, tws, reef);
        const r = (spd / AOS.Physics.hullSpeedKnots()) * R;
        const ang = AOS.degToRad(-twa - 90);
        const x = cx + Math.cos(ang) * r;
        const y = cy + Math.sin(ang) * r;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();

      const vmg = AOS.Physics.vmgAngles(tws, reef);
      ctx.fillStyle = '#7dffb2';
      for (const mark of [vmg.upwind, vmg.downwind]) {
        const spd = AOS.Physics.polarSpeed(mark.twa, tws, reef);
        const r = (spd / AOS.Physics.hullSpeedKnots()) * R;
        const ang = AOS.degToRad(mark.twa - 90);
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, 4, 0, AOS.TAU);
        ctx.fill();
      }

      const twa = Math.abs(AOS.degDiff(sim.env.trueWindDir, sim.boat.hdg));
      const bsp = sim.boat.stw;
      const rr = (bsp / AOS.Physics.hullSpeedKnots()) * R;
      const side = AOS.degDiff(sim.env.trueWindDir, sim.boat.hdg) >= 0 ? 1 : -1;
      const ang = AOS.degToRad(side * twa - 90);
      ctx.fillStyle = '#f0c14a';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, 5, 0, AOS.TAU);
      ctx.fill();
    },

    drawChart() {
      const ctx = this.cctx;
      const w = this.chart.clientWidth;
      const h = this.chart.clientHeight;
      ctx.clearRect(0, 0, w, h);
      const grd = ctx.createLinearGradient(0, 0, w, h);
      grd.addColorStop(0, '#e8d3a8');
      grd.addColorStop(1, '#c8a96b');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(60,40,15,0.25)';
      for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo(i * (w / 7), 0);
        ctx.lineTo(i * (w / 7), h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * (h / 7));
        ctx.lineTo(w, i * (h / 7));
        ctx.stroke();
      }

      const wx = AOS.World.state;
      const cx = w / 2;
      const cy = h / 2;
      const scale = 4.5;

      const toS = (p) => ({ x: cx + p.x * scale, y: cy - p.y * scale });

      for (const isl of AOS.World.islands) {
        const s = toS(isl);
        ctx.fillStyle = 'rgba(45,80,45,0.35)';
        ctx.beginPath();
        ctx.arc(s.x, s.y, isl.r * scale, 0, AOS.TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(40,25,10,0.7)';
        ctx.font = '11px serif';
        ctx.fillText(isl.name, s.x - 14, s.y - isl.r * scale - 4);
      }

      if (AOS.Chart.showDR && AOS.Chart.drTrack.length > 1) {
        ctx.strokeStyle = 'rgba(80,80,140,0.6)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        AOS.Chart.drTrack.forEach((p, i) => {
          const s = toS(p);
          if (i === 0) ctx.moveTo(s.x, s.y);
          else ctx.lineTo(s.x, s.y);
        });
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (AOS.Chart.track.length > 1) {
        ctx.strokeStyle = 'rgba(120,40,20,0.75)';
        ctx.beginPath();
        AOS.Chart.track.forEach((p, i) => {
          const s = toS(p);
          if (i === 0) ctx.moveTo(s.x, s.y);
          else ctx.lineTo(s.x, s.y);
        });
        ctx.stroke();
      }

      const ship = toS(wx);
      ctx.fillStyle = '#2a1810';
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, 5, 0, AOS.TAU);
      ctx.fill();

      if (AOS.Chart.userFix && !AOS.Nav.hideTruth) {
        const uf = AOS.Chart.fromLatLon(AOS.Chart.userFix.lat, AOS.Chart.userFix.lon);
        const us = toS(uf);
        const truth = AOS.Chart.toLatLon(wx.x, wx.y);
        const ts = toS({ x: (uf.x + wx.x) / 2, y: (uf.y + wx.y) / 2 });
        ctx.strokeStyle = '#aa2222';
        ctx.beginPath();
        ctx.moveTo(us.x, us.y);
        ctx.lineTo(ship.x, ship.y);
        ctx.stroke();
        const err = AOS.Chart.fixErrorNm(AOS.Chart.userFix, truth);
        ctx.fillStyle = '#4a2010';
        ctx.fillText(`${err.toFixed(1)} 海里 · ${AOS.Chart.ratingNm(err)}`, ts.x - 40, ts.y - 8);
      }
    },

    frame(t) {
      this.drawSea(t);
      this.drawPolar();
      this.drawChart();
    },
  };
})();