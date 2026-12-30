/* AgeOfSail Nav — parchment nautical chart, fixes, and ratings. */
(function (AOS) {
  const INK = "#1c2c4a";
  const INK_SOFT = "rgba(28,44,74,0.58)";
  const INK_FAINT = "rgba(28,44,74,0.2)";
  const BRASS = "#c4a046";
  const BRASS_DK = "#7a5a18";
  const BRASS_LT = "#e8d48a";
  const LAND_DK = "#b39a68";
  const SHOAL = "rgba(46,92,108,0.55)";
  const TRACK_INK = "#1a2744";
  const DR_INK = "#7a3b28";
  const FIX_INK = "#8c1f1f";

  const Chart = {
    view: {
      cx: AOS.World ? AOS.World.state.x : -3.15,
      cy: AOS.World ? AOS.World.state.y : -6.35,
      scale: 18,
      showDR: true,
      showTrack: true,
    },
    userFix: null,
    revealed: false,
    lastError: null,
    lastErrorNm: null,
    lastRating: null,
    rating: null,
    _w: 640,
    _h: 480,
    _coast: {},
    _userView: false,

    fixErrorNm(a, b) {
      if (!a || !b) return null;
      const lat1 = a.lat != null ? a.lat : a[0];
      const lon1 = a.lon != null ? a.lon : a[1];
      const lat2 = b.lat != null ? b.lat : b[0];
      const lon2 = b.lon != null ? b.lon : b[1];
      return AOS.nmBetween(lat1, lon1, lat2, lon2);
    },

    ratingNm(err) {
      const e = Math.abs(Number(err) || 0);
      if (e <= 1.5) return "大师航海长";
      if (e <= 4) return "资深航海士";
      if (e <= 10) return "合格海员";
      return "见习水手";
    },

    trueLatLon() {
      return AOS.World.toLatLon(AOS.World.state.x, AOS.World.state.y);
    },

    setUserFix(lat, lon) {
      this.userFix = { lat, lon };
      const truth = this.trueLatLon();
      this.lastError = this.fixErrorNm(this.userFix, truth);
      this.lastErrorNm = this.lastError;
      this.lastRating = this.ratingNm(this.lastError);
      this.rating = this.lastRating;
      this.revealed = true;
      if (AOS.Nav) {
        AOS.Nav.lastFix = AOS.Nav.lastFix || { lat, lon };
        AOS.Nav.fixErrorNm = this.lastError;
        AOS.Nav.rating = this.lastRating;
      }
      return { error: this.lastError, errorNm: this.lastError, rating: this.lastRating, userFix: this.userFix };
    },

    worldToScreen(x, y, w, h) {
      w = w == null ? this._w : w;
      h = h == null ? this._h : h;
      return {
        x: w * 0.5 + (x - this.view.cx) * this.view.scale,
        y: h * 0.5 - (y - this.view.cy) * this.view.scale,
      };
    },

    screenToWorld(sx, sy, w, h) {
      w = w == null ? this._w : w;
      h = h == null ? this._h : h;
      return {
        x: this.view.cx + (sx - w * 0.5) / this.view.scale,
        y: this.view.cy - (sy - h * 0.5) / this.view.scale,
      };
    },

    fitScale(w, h) {
      return AOS.clamp(Math.min(w, h) / 17.5, 9, 20);
    },

    zoom(factor) {
      this._userView = true;
      this.view.scale = AOS.clamp(this.view.scale * factor, 5, 72);
      return this.view.scale;
    },

    pan(dx, dy) {
      this._userView = true;
      this.view.cx -= dx / this.view.scale;
      this.view.cy += dy / this.view.scale;
      return { cx: this.view.cx, cy: this.view.cy };
    },

    resetView() {
      this._userView = false;
      this.view.cx = AOS.World.state.x;
      this.view.cy = AOS.World.state.y;
      this.view.scale = this.fitScale(this._w, this._h);
      this.view.showDR = true;
      this.view.showTrack = true;
      return this.view;
    },

    coastOf(isl) {
      if (!this._coast[isl.id]) this._coast[isl.id] = AOS.World.coastOutline(isl, 64);
      return this._coast[isl.id];
    },

    pathWorld(ctx, pts, w, h, close) {
      if (!pts.length) return;
      const p0 = this.worldToScreen(pts[0].x, pts[0].y, w, h);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      for (let i = 1; i < pts.length; i++) {
        const p = this.worldToScreen(pts[i].x, pts[i].y, w, h);
        ctx.lineTo(p.x, p.y);
      }
      if (close) ctx.closePath();
    },

    visibleBox(w, h) {
      const a = this.screenToWorld(0, 0, w, h);
      const b = this.screenToWorld(w, h, w, h);
      return {
        x0: Math.min(a.x, b.x) - 1,
        x1: Math.max(a.x, b.x) + 1,
        y0: Math.min(a.y, b.y) - 1,
        y1: Math.max(a.y, b.y) + 1,
      };
    },

    drawParchment(ctx, w, h) {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, "#e8d7a8");
      g.addColorStop(0.45, "#dcc48c");
      g.addColorStop(1, "#cbb27a");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      for (let i = 0; i < 70; i++) {
        const x = AOS.hash2(i, 1.7) * w;
        const y = AOS.hash2(i, 4.3) * h;
        const rw = 10 + AOS.hash2(i, 8.1) * 46;
        const rh = 1.1 + AOS.hash2(i, 2.9) * 2.4;
        ctx.globalAlpha = 0.05 + AOS.hash2(i, 6.6) * 0.07;
        ctx.fillStyle = i % 3 === 0 ? "#fff4d2" : "#6a4a22";
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((AOS.hash2(i, 9.2) - 0.5) * 0.5);
        ctx.fillRect(-rw * 0.5, -rh * 0.5, rw, rh);
        ctx.restore();
      }
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = 0.1;
      ctx.strokeStyle = "#6a5428";
      ctx.lineWidth = 0.6;
      for (let i = 0; i < 36; i++) {
        const y = AOS.hash2(i, 2.2) * h;
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= w; x += 16) {
          ctx.lineTo(x, y + (AOS.noise2(x * 0.04, i) - 0.5) * 3.4);
        }
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      for (let i = 0; i < 8; i++) {
        const sx = AOS.hash2(i, 11) * w;
        const sy = AOS.hash2(i, 19) * h;
        const rr = 26 + AOS.hash2(i, 7) * 74;
        const rg = ctx.createRadialGradient(sx, sy, 2, sx, sy, rr);
        rg.addColorStop(0, "rgba(92,58,22,0.16)");
        rg.addColorStop(1, "rgba(92,58,22,0)");
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(sx, sy, rr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      const vg = ctx.createRadialGradient(
        w * 0.5,
        h * 0.5,
        Math.min(w, h) * 0.28,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.72
      );
      vg.addColorStop(0, "rgba(80,50,16,0)");
      vg.addColorStop(1, "rgba(62,38,12,0.36)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "rgba(70,46,16,0.55)";
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.strokeStyle = "rgba(196,160,70,0.45)";
      ctx.lineWidth = 1.4;
      ctx.strokeRect(12, 12, w - 24, h - 24);
    },

    drawGraticule(ctx, w, h) {
      const W = AOS.World;
      const box = this.visibleBox(w, h);
      const ll0 = W.toLatLon(box.x0, box.y0);
      const ll1 = W.toLatLon(box.x1, box.y1);
      const latMin = Math.min(ll0.lat, ll1.lat);
      const latMax = Math.max(ll0.lat, ll1.lat);
      const lonMin = Math.min(ll0.lon, ll1.lon);
      const lonMax = Math.max(ll0.lon, ll1.lon);
      const pxPerDegLat = 60 * this.view.scale;
      const step = pxPerDegLat > 220 ? 1 / 12 : pxPerDegLat > 110 ? 1 / 6 : 0.25;

      ctx.save();
      ctx.strokeStyle = INK_FAINT;
      ctx.fillStyle = INK_SOFT;
      ctx.lineWidth = 0.8;
      ctx.font = "10px Palatino, 'Songti SC', 'Noto Serif SC', serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";

      const latStart = Math.floor(latMin / step) * step;
      let lastLatY = -999;
      for (let lat = latStart; lat <= latMax + 1e-9; lat += step) {
        const y = (lat - W.LAT0) * 60;
        const pL = this.worldToScreen(box.x0, y, w, h);
        const pR = this.worldToScreen(box.x1, y, w, h);
        ctx.beginPath();
        ctx.moveTo(pL.x, pL.y);
        ctx.lineTo(pR.x, pR.y);
        ctx.stroke();
        if (pL.y > 78 && pL.y < h - 22 && Math.abs(pL.y - lastLatY) > 16) {
          ctx.fillText(AOS.formatLat(lat), 16, pL.y - 2);
          lastLatY = pL.y;
        }
      }

      const lonStart = Math.floor(lonMin / step) * step;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      const midLat = (latMin + latMax) * 0.5;
      let lastLonX = -999;
      for (let lon = lonStart; lon <= lonMax + 1e-9; lon += step) {
        const xy = W.toXY(midLat, lon);
        const pT = this.worldToScreen(xy.x, box.y1, w, h);
        const pB = this.worldToScreen(xy.x, box.y0, w, h);
        ctx.beginPath();
        ctx.moveTo(pT.x, pT.y);
        ctx.lineTo(pB.x, pB.y);
        ctx.stroke();
        if (pB.x > 54 && pB.x < w - 28 && Math.abs(pB.x - lastLonX) > 72) {
          ctx.fillText(AOS.formatLon(lon), pB.x, h - 24);
          lastLonX = pB.x;
        }
      }
      ctx.restore();
    },

    drawShoals(ctx, w, h) {
      const W = AOS.World;
      const box = this.visibleBox(w, h);
      const step = Math.max(0.26, 7 / this.view.scale);
      ctx.save();
      for (let x = box.x0; x <= box.x1; x += step) {
        for (let y = box.y0; y <= box.y1; y += step) {
          const d = W.depthAt(x, y);
          if (d >= 7.5 || d < 0.45) continue;
          const p = this.worldToScreen(x, y, w, h);
          const jx = (AOS.hash2(x * 3.1, y * 2.7) - 0.5) * 3;
          const jy = (AOS.hash2(x * 2.2, y * 4.4) - 0.5) * 3;
          ctx.fillStyle = d < 3 ? SHOAL : "rgba(46,92,108,0.28)";
          ctx.beginPath();
          ctx.arc(p.x + jx, p.y + jy, d < 3 ? 1.35 : 0.95, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      const reefs = W.reefs || W.shoals || [];
      ctx.save();
      ctx.fillStyle = INK_SOFT;
      ctx.font = "10px Palatino, 'Songti SC', serif";
      ctx.textAlign = "center";
      for (let i = 0; i < reefs.length; i++) {
        const rf = reefs[i];
        const p = this.worldToScreen(rf.x, rf.y, w, h);
        if (rf.name) ctx.fillText(rf.name, p.x, p.y + 12);
        ctx.strokeStyle = "rgba(28,44,74,0.45)";
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, rf.r * this.view.scale, rf.r * this.view.scale * 0.82, 0.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    },

    drawHachures(ctx, isl, w, h) {
      const pts = this.coastOf(isl);
      ctx.save();
      ctx.strokeStyle = "rgba(28,44,74,0.55)";
      ctx.lineWidth = 0.9;
      for (let i = 0; i < pts.length; i += 2) {
        const a = pts[i];
        const dx = isl.x - a.x;
        const dy = isl.y - a.y;
        const L = Math.hypot(dx, dy) || 1;
        const inner = 0.16 + (i % 4 === 0 ? 0.1 : 0);
        const b = { x: a.x + (dx / L) * inner * isl.r, y: a.y + (dy / L) * inner * isl.r };
        const p0 = this.worldToScreen(a.x, a.y, w, h);
        const p1 = this.worldToScreen(b.x, b.y, w, h);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
      ctx.restore();
    },

    drawLighthouse(ctx, x, y, w, h) {
      const p = this.worldToScreen(x, y, w, h);
      ctx.save();
      ctx.translate(p.x, p.y - 8);
      ctx.fillStyle = BRASS;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-3.2, 8);
      ctx.lineTo(3.2, 8);
      ctx.lineTo(2.1, -4);
      ctx.lineTo(-2.1, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f3e2a0";
      ctx.fillRect(-2.4, -7.2, 4.8, 3.4);
      ctx.strokeRect(-2.4, -7.2, 4.8, 3.4);
      ctx.strokeStyle = "rgba(196,160,70,0.75)";
      ctx.beginPath();
      ctx.moveTo(0, -5.5);
      ctx.lineTo(11, -10);
      ctx.moveTo(0, -5.5);
      ctx.lineTo(11, -2);
      ctx.stroke();
      ctx.restore();
    },

    drawPortMark(ctx, x, y, w, h) {
      const p = this.worldToScreen(x, y, w, h);
      ctx.save();
      ctx.translate(p.x + 8, p.y + 8);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, -4, 2.1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.lineTo(0, 6);
      ctx.moveTo(-4.5, 2);
      ctx.quadraticCurveTo(0, 8, 4.5, 2);
      ctx.stroke();
      ctx.restore();
    },

    drawIslands(ctx, w, h) {
      const W = AOS.World;
      for (let i = 0; i < W.islands.length; i++) {
        const isl = W.islands[i];
        const pts = this.coastOf(isl);
        this.pathWorld(ctx, pts, w, h, true);
        const c = this.worldToScreen(isl.x, isl.y, w, h);
        const fill = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, isl.r * this.view.scale * 1.2);
        fill.addColorStop(0, isl.shoal || isl.peak < 20 ? "#b7c4a4" : "#d8c79a");
        fill.addColorStop(1, LAND_DK);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        this.pathWorld(ctx, pts, w, h, true);
        ctx.strokeStyle = "rgba(28,44,74,0.28)";
        ctx.lineWidth = 3.2;
        ctx.stroke();

        this.drawHachures(ctx, isl, w, h);

        if (isl.peak >= 20) {
          ctx.fillStyle = INK;
          ctx.beginPath();
          ctx.moveTo(c.x, c.y - 6);
          ctx.lineTo(c.x + 4.5, c.y + 3);
          ctx.lineTo(c.x - 4.5, c.y + 3);
          ctx.closePath();
          ctx.fill();
          ctx.font = "9px Palatino, serif";
          ctx.fillStyle = INK_SOFT;
          ctx.textAlign = "center";
          ctx.fillText(String(isl.peak), c.x, c.y + 13);
        }

        const lab = this.worldToScreen(isl.x, isl.y + isl.r + 0.35, w, h);
        ctx.fillStyle = INK;
        ctx.font = "13px Palatino, 'Songti SC', serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(isl.name, lab.x, lab.y);

        if (isl.lighthouse) this.drawLighthouse(ctx, isl.x + isl.r * 0.35, isl.y + isl.r * 0.15, w, h);
        if (isl.port) this.drawPortMark(ctx, isl.x - isl.r * 0.25, isl.y - isl.r * 0.2, w, h);
      }
    },

    drawRhumbAndRose(ctx, w, h) {
      const R = Math.max(18, Math.min(34, Math.min(w, h) * 0.078));
      const c = { x: w - R - 16, y: R + 18 };

      ctx.save();
      ctx.strokeStyle = "rgba(28,44,74,0.14)";
      ctx.lineWidth = 0.8;
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(
          c.x + Math.sin(a) * Math.max(w, h) * 1.4,
          c.y - Math.cos(a) * Math.max(w, h) * 1.4
        );
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(232,214,160,0.72)";
      ctx.fill();
      ctx.strokeStyle = BRASS_DK;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.78, 0, Math.PI * 2);
      ctx.strokeStyle = BRASS;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        const long = i % 4 === 0;
        const r0 = R * (long ? 0.62 : 0.7);
        ctx.strokeStyle = i % 8 === 0 ? BRASS_DK : BRASS;
        ctx.lineWidth = long ? 1.6 : 0.8;
        ctx.beginPath();
        ctx.moveTo(Math.sin(a) * r0, -Math.cos(a) * r0);
        ctx.lineTo(Math.sin(a) * R, -Math.cos(a) * R);
        ctx.stroke();
      }

      const petal = (rot, len, wid, fill) => {
        ctx.save();
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(wid, -len * 0.38);
        ctx.lineTo(0, -len);
        ctx.lineTo(-wid, -len * 0.38);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = BRASS_DK;
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.restore();
      };
      petal(0, R * 0.72, R * 0.09, BRASS_LT);
      petal(Math.PI, R * 0.62, R * 0.08, BRASS);
      petal(Math.PI / 2, R * 0.62, R * 0.08, BRASS);
      petal(-Math.PI / 2, R * 0.62, R * 0.08, BRASS);
      petal(Math.PI / 4, R * 0.42, R * 0.055, "#d8bc6a");
      petal((3 * Math.PI) / 4, R * 0.42, R * 0.055, "#d8bc6a");
      petal((-3 * Math.PI) / 4, R * 0.42, R * 0.055, "#d8bc6a");
      petal(-Math.PI / 4, R * 0.42, R * 0.055, "#d8bc6a");

      ctx.fillStyle = INK;
      ctx.font = "bold 10px Palatino, 'Songti SC', serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("北", 0, -R - 8);
      ctx.fillText("南", 0, R + 8);
      ctx.fillText("东", R + 8, 0);
      ctx.fillText("西", -R - 8, 0);
      ctx.beginPath();
      ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = BRASS_DK;
      ctx.fill();
      ctx.restore();
    },

    drawPolyline(ctx, pts, w, h, dashed) {
      if (!pts || pts.length < 2) return;
      ctx.beginPath();
      const p0 = this.worldToScreen(pts[0].x, pts[0].y, w, h);
      ctx.moveTo(p0.x, p0.y);
      for (let i = 1; i < pts.length; i++) {
        const p = this.worldToScreen(pts[i].x, pts[i].y, w, h);
        ctx.lineTo(p.x, p.y);
      }
      if (dashed) ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    },

    drawTracks(ctx, w, h) {
      const W = AOS.World;
      if (this.view.showTrack && W.track.length) {
        ctx.save();
        ctx.strokeStyle = TRACK_INK;
        ctx.lineWidth = 1.7;
        ctx.lineJoin = "round";
        this.drawPolyline(ctx, W.track, w, h, false);
        ctx.restore();
      }
      if (this.view.showDR && W.drTrack.length) {
        ctx.save();
        ctx.strokeStyle = DR_INK;
        ctx.lineWidth = 1.35;
        this.drawPolyline(ctx, W.drTrack, w, h, true);
        ctx.restore();
      }
    },

    drawShip(ctx, w, h, hideTrue) {
      const W = AOS.World;
      const st = W.state;
      let x = st.x;
      let y = st.y;
      const hdg = st.hdg != null ? st.hdg : st.cog;
      if (hideTrue && W.dr) {
        x = W.dr.x;
        y = W.dr.y;
      }
      const p = this.worldToScreen(x, y, w, h);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(AOS.degToRad(hdg || 0));
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(5.2, 7);
      ctx.lineTo(0, 4.2);
      ctx.lineTo(-5.2, 7);
      ctx.closePath();
      ctx.fillStyle = hideTrue ? DR_INK : INK;
      ctx.fill();
      ctx.strokeStyle = BRASS_LT;
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    },

    drawFix(ctx, w, h) {
      if (!this.userFix) return;
      const W = AOS.World;
      const xy = W.toXY(this.userFix.lat, this.userFix.lon);
      const p = this.worldToScreen(xy.x, xy.y, w, h);
      ctx.save();
      ctx.strokeStyle = FIX_INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x - 8, p.y);
      ctx.lineTo(p.x + 8, p.y);
      ctx.moveTo(p.x, p.y - 8);
      ctx.lineTo(p.x, p.y + 8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = FIX_INK;
      ctx.font = "11px Palatino, 'Songti SC', serif";
      ctx.textAlign = "left";
      ctx.fillText("测位", p.x + 9, p.y - 8);

      if (this.revealed) {
        const t = this.worldToScreen(W.state.x, W.state.y, w, h);
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(t.x, t.y);
        ctx.stroke();
        ctx.setLineDash([]);
        const err = this.lastError == null ? this.fixErrorNm(this.userFix, this.trueLatLon()) : this.lastError;
        ctx.fillText(err.toFixed(2) + " 海里  " + (this.lastRating || this.ratingNm(err)), (p.x + t.x) * 0.5 + 6, (p.y + t.y) * 0.5 - 6);
      }
      ctx.restore();
    },

    roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    },

    drawCartouche(ctx, w, h) {
      const W = AOS.World;
      const st = W.state;
      const hideNums = !!(st.hideTruth && !this.revealed);
      ctx.save();
      ctx.fillStyle = "rgba(232,214,168,0.88)";
      ctx.strokeStyle = BRASS_DK;
      ctx.lineWidth = 1.2;
      this.roundRect(ctx, 14, 14, 188, hideNums ? 50 : 68, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.font = "bold 12px Palatino, 'Songti SC', serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("闽海茶路 · 群岛海图", 22, 20);
      ctx.font = "10px Palatino, 'Songti SC', serif";
      ctx.fillStyle = INK_SOFT;
      ctx.fillText("水深以米计 · 方位真北", 22, 36);
      if (!hideNums) {
        const ll = W.toLatLon(st.x, st.y);
        ctx.fillStyle = INK;
        ctx.fillText(AOS.formatLat(ll.lat) + "   " + AOS.formatLon(ll.lon), 22, 52);
      } else {
        ctx.fillStyle = DR_INK;
        ctx.fillText("真位遮蔽 · 依航位推算", 22, 52);
      }
      ctx.restore();

      ctx.save();
      ctx.fillStyle = INK_SOFT;
      ctx.font = "11px Palatino, 'Songti SC', serif";
      ctx.textAlign = "right";
      ctx.fillText("实航 墨线    推算 朱虚线", w - 18, h - 18);
      ctx.restore();
    },

    draw(ctx, w, h, viewOverride) {
      if (!ctx) return;
      if (w == null) w = ctx.canvas ? ctx.canvas.clientWidth || ctx.canvas.width : this._w;
      if (h == null) h = ctx.canvas ? ctx.canvas.clientHeight || ctx.canvas.height : this._h;
      this._w = w;
      this._h = h;
      if (!this._userView && AOS.World) {
        this.view.cx = AOS.World.state.x;
        this.view.cy = AOS.World.state.y;
        this.view.scale = this.fitScale(w, h);
      }
      if (viewOverride) {
        if (viewOverride.cx != null) this.view.cx = viewOverride.cx;
        if (viewOverride.cy != null) this.view.cy = viewOverride.cy;
        if (viewOverride.scale != null) this.view.scale = viewOverride.scale;
        if (viewOverride.showDR != null) this.view.showDR = viewOverride.showDR;
        if (viewOverride.showTrack != null) this.view.showTrack = viewOverride.showTrack;
      }

      ctx.save();
      this.drawParchment(ctx, w, h);
      this.drawGraticule(ctx, w, h);
      this.drawRhumbAndRose(ctx, w, h);
      this.drawShoals(ctx, w, h);
      this.drawIslands(ctx, w, h);
      this.drawTracks(ctx, w, h);
      const hideTrue = !!(AOS.World.state.hideTruth && !this.revealed);
      this.drawShip(ctx, w, h, hideTrue);
      this.drawFix(ctx, w, h);
      this.drawCartouche(ctx, w, h);
      ctx.restore();
    },
  };

  AOS.Chart = Chart;
})(window.AOS || (window.AOS = {}));
