/* Parchment chart, tracks, dead reckoning */
(function () {
  AOS.Chart = {
    init() {
      this.track = [];
      this.drTrack = [];
      this.showDR = true;
      this.lastDr = { x: 0, y: 0, t: 0 };
      this.userFix = null;
    },

    recordPoint(world, boat, sog, cog) {
      const p = { x: world.x, y: world.y, t: performance.now(), sog, cog, hdg: boat.hdg };
      if (!this.track.length || Math.hypot(p.x - this.track.at(-1).x, p.y - this.track.at(-1).y) > 0.08) {
        this.track.push(p);
        if (this.track.length > 800) this.track.shift();
      }
    },

    tickDR(world, boat, dt, drift = 0.02) {
      const r = AOS.degToRad(boat.hdg);
      const spd = boat.stw * AOS.World.nmScale * 6 * dt;
      this.lastDr.x += Math.sin(r) * spd + drift;
      this.lastDr.y += Math.cos(r) * spd;
      if (!this.drTrack.length || performance.now() - this.drTrack.at(-1).t > 400) {
        this.drTrack.push({ x: this.lastDr.x, y: this.lastDr.y, t: performance.now() });
        if (this.drTrack.length > 400) this.drTrack.shift();
      }
    },

    resetDR(x, y) {
      this.lastDr = { x, y, t: performance.now() };
      this.drTrack = [{ x, y, t: performance.now() }];
    },

    setUserFix(lat, lon) {
      this.userFix = { lat, lon, t: Date.now() };
    },

    /** Game coords → pseudo lat/lon around 24°N 118°E */
    toLatLon(x, y) {
      return { lat: 24 + y * 0.042, lon: 118 + x * 0.048 };
    },

    fromLatLon(lat, lon) {
      return { x: (lon - 118) / 0.048, y: (lat - 24) / 0.042 };
    },

    fixErrorNm(user, truth) {
      const dlatNm = (user.lat - truth.lat) * 60;
      const midLat = AOS.degToRad((user.lat + truth.lat) * 0.5);
      const dlonNm = (user.lon - truth.lon) * 60 * Math.cos(midLat);
      return Math.hypot(dlatNm, dlonNm);
    },

    ratingNm(nm) {
      if (nm < 2) return '大师航海长';
      if (nm < 6) return '资深航海士';
      if (nm < 12) return '合格海员';
      return '见习水手';
    },
  };

  AOS.Chart.init();
})();