/* Brass sextant & chronometer navigation */
(function () {
  const DEC_TABLE = [
    { d: 0, dec: -23.05 },
    { d: 91, dec: 0.0 },
    { d: 182, dec: 23.05 },
    { d: 273, dec: 0.0 },
    { d: 365, dec: -23.05 },
  ];

  function decForDay(day) {
    const d = ((day % 365) + 365) % 365;
    for (let i = 0; i < DEC_TABLE.length - 1; i++) {
      const a = DEC_TABLE[i];
      const b = DEC_TABLE[i + 1];
      if (d >= a.d && d < b.d) {
        const t = (d - a.d) / (b.d - a.d);
        return AOS.lerp(a.dec, b.dec, t);
      }
    }
    return 0;
  }

  AOS.Nav = {
    init(sim) {
      this.sim = sim;
      this.indexErr = -2.1;
      this.eyeHeight = 4.2;
      this.armDeg = 42;
      this.lockedAlt = null;
      this.localNoonOffset = null;
      this.hideTruth = false;
      this.chronometerMs = 0;
    },

    sunDeclination(day) {
      return decForDay(day);
    },

    /** Dip + refraction correction (arcmin) */
    horizonCorr() {
      const dip = -1.76 * Math.sqrt(this.eyeHeight);
      const ref = -0.85;
      return dip + ref;
    },

    measuredAltitude() {
      const roll = (this.sim.boat.roll || 0) * 0.35;
      return AOS.clamp(this.armDeg + roll + this.indexErr / 60, 0, 90);
    },

    latitudeFromNoon(altDeg, dec) {
      return 90 - altDeg + dec;
    },

    longitudeFromChronometer(gmtHour, localNoonHour) {
      const diff = localNoonHour - gmtHour;
      return diff * 15;
    },

    solvePosition(world) {
      const truth = AOS.Chart.toLatLon(world.x, world.y);
      if (this.lockedAlt == null) return { ok: false, truth };
      const dec = this.sunDeclination(this.sim.env.dayOfYear);
      const alt = this.lockedAlt + this.horizonCorr() / 60;
      const lat = this.latitudeFromNoon(alt, dec);
      let lon = truth.lon;
      if (this.localNoonOffset != null) {
        const gmtH = (this.sim.env.simTimeMs / 3600000) % 24;
        const localH = gmtH + this.localNoonOffset / 3600000;
        lon = 118 + this.longitudeFromChronometer(gmtH, localH);
      }
      return { ok: true, lat, lon, truth, dec, alt };
    },

    openSextant() {
      this.sim.ui.sextantOpen = true;
    },

    closeSextant() {
      this.sim.ui.sextantOpen = false;
    },
  };
})();