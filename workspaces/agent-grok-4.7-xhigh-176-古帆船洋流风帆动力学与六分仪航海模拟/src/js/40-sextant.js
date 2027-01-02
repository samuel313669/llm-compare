/* AgeOfSail Nav — brass sextant, noon sight, GMT chronometer. */
(function (AOS) {
  const SD_ARCMIN = 16.0;
  const DEFAULT_LAT = 24.4;
  const DEFAULT_LON = 118.2;
  const DEG = Math.PI / 180;

  function clamp(v, a, b) {
    if (AOS.clamp) return AOS.clamp(v, a, b);
    return Math.max(a, Math.min(b, v));
  }

  function finite(v, fallback) {
    if (v == null || v === "") return fallback;
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function simEnv() {
    return window.AgeOfSail && AgeOfSail.sim && AgeOfSail.sim.env ? AgeOfSail.sim.env : null;
  }

  function worldState() {
    return AOS.World && AOS.World.state ? AOS.World.state : null;
  }

  function lat0() {
    return AOS.World && Number.isFinite(AOS.World.LAT0) ? AOS.World.LAT0 : DEFAULT_LAT;
  }

  function lon0() {
    return AOS.World && Number.isFinite(AOS.World.LON0) ? AOS.World.LON0 : DEFAULT_LON;
  }

  function toLatLonSafe(x, y) {
    if (AOS.World && typeof AOS.World.toLatLon === "function") {
      try {
        const p = AOS.World.toLatLon(x, y);
        if (p && Number.isFinite(p.lat) && Number.isFinite(p.lon)) return p;
      } catch (_) {}
    }
    const lat = lat0() + finite(y, 0) / 60;
    const lon = lon0() + finite(x, 0) / (60 * Math.cos(lat * DEG));
    return { lat, lon };
  }

  function shipLatLon() {
    const st = worldState();
    if (st && Number.isFinite(st.lat) && Number.isFinite(st.lon)) {
      return { lat: st.lat, lon: st.lon };
    }
    if (st && Number.isFinite(st.x) && Number.isFinite(st.y)) {
      return toLatLonSafe(st.x, st.y);
    }
    return { lat: lat0(), lon: lon0() };
  }

  function drLat() {
    if (AOS.World && AOS.World.dr && Number.isFinite(AOS.World.dr.x) && Number.isFinite(AOS.World.dr.y)) {
      return toLatLonSafe(AOS.World.dr.x, AOS.World.dr.y).lat;
    }
    if (Nav.lastFix && Number.isFinite(Nav.lastFix.lat)) return Nav.lastFix.lat;
    return lat0();
  }

  function currentDay() {
    const env = simEnv();
    if (env && Number.isFinite(env.dayOfYear)) return env.dayOfYear;
    if (AOS.World && Number.isFinite(AOS.World.dayOfYear)) return AOS.World.dayOfYear;
    return finite(Nav.dayOfYear, 172);
  }

  function hideTruthNow() {
    if (Nav.hideTruth) return true;
    const st = worldState();
    if (st && st.hideTruth) return true;
    const env = simEnv();
    if (env && env.hideTruth) return true;
    if (AOS.Scenarios && AOS.Scenarios.mission && AOS.Scenarios.mission.hideTruth) return true;
    return false;
  }

  function waveAmp() {
    const env = simEnv();
    const wave = env && Number.isFinite(env.wave) ? clamp(env.wave, 0, 1) : 0.45;
    return 0.035 + 0.055 * wave;
  }

  function rockDeg(t) {
    const time = Number.isFinite(t) ? t : Nav.simTime;
    const amp = waveAmp();
    const bob = 0.74 * Math.sin(time * 1.65) + 0.26 * Math.sin(time * 2.85 + 0.9);
    return amp * bob;
  }

  function parseGmtHours(value) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string") {
      const s = value.trim();
      if (!s) return NaN;
      if (s.indexOf(":") >= 0) {
        const parts = s.split(":");
        const hh = Number(parts[0]);
        const mm = Number(parts[1] || 0);
        const ss = Number(parts[2] || 0);
        if (Number.isFinite(hh) && Number.isFinite(mm) && Number.isFinite(ss)) {
          return hh + mm / 60 + ss / 3600;
        }
        return NaN;
      }
      const n = Number(s);
      return Number.isFinite(n) ? n : NaN;
    }
    return NaN;
  }

  function readNoonInput() {
    if (typeof document === "undefined") return NaN;
    const el = document.getElementById("noon-gmt");
    if (!el) return NaN;
    return parseGmtHours(el.value);
  }

  function ratingFor(nm) {
    if (AOS.Chart && typeof AOS.Chart.ratingNm === "function") return AOS.Chart.ratingNm(nm);
    if (nm <= 1.5) return "大师航海长";
    if (nm <= 4) return "资深航海士";
    if (nm <= 10) return "合格海员";
    return "见习水手";
  }

  function nmBetween(a, b) {
    if (AOS.nmBetween) return AOS.nmBetween(a.lat, a.lon, b.lat, b.lon);
    const dLat = (b.lat - a.lat) * 60;
    const dLon = (b.lon - a.lon) * 60 * Math.cos(((a.lat + b.lat) * 0.5) * DEG);
    return Math.hypot(dLat, dLon);
  }

  function storeFix(lat, lon) {
    Nav.userFix = { lat, lon };
    if (AOS.Chart && typeof AOS.Chart.setUserFix === "function") {
      return;
    }
  }

  function panelEl() {
    return typeof document !== "undefined" ? document.getElementById("sextant-panel") : null;
  }

  function setPanelOpen(open) {
    const p = panelEl();
    if (!p) return;
    if (open) {
      p.classList.add("open");
      p.hidden = false;
      p.setAttribute("data-open", "true");
      p.setAttribute("aria-hidden", "false");
    } else {
      p.classList.remove("open");
      p.hidden = true;
      p.setAttribute("data-open", "false");
      p.setAttribute("aria-hidden", "true");
    }
  }

  function limbAngle(deg) {
    return -Math.PI * 0.06 - (clamp(deg, 0, 120) / 120) * Math.PI * 0.58;
  }

  function brassFill(ctx, x0, y0, x1, y1) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, "#6a4a16");
    g.addColorStop(0.28, "#c9a24a");
    g.addColorStop(0.52, "#f0d78a");
    g.addColorStop(0.78, "#a67c2a");
    g.addColorStop(1, "#5a3c10");
    return g;
  }

  const Nav = {
    sextantOpen: false,
    armDeg: 30,
    indexErr: 1.2,
    eyeHeightM: 4.2,
    lockedAlt: null,
    localNoonOffsetMs: 0,
    noonGmtHours: 12 - DEFAULT_LON / 15,
    hideTruth: false,
    dayOfYear: 172,
    gmtHours: 12 - DEFAULT_LON / 15,
    gmt0: 12 - DEFAULT_LON / 15,
    simTime: 0,
    lastFix: null,
    userFix: null,
    fixErrorNm: null,
    rating: null,
    _rockBypass: false,
    _boundInputs: false,

    sunDeclination(dayOfYear) {
      const day = finite(dayOfYear, currentDay());
      return 23.44 * Math.sin((2 * Math.PI * (284 + day)) / 365);
    },

    dipArcmin() {
      return 1.76 * Math.sqrt(Math.max(0.2, finite(this.eyeHeightM, 4.2)));
    },

    refractArcmin(hsDeg) {
      const h = Math.max(0.15, finite(hsDeg, this.armDeg));
      const r = 1 / Math.tan((h + 7.31 / (h + 4.4)) * DEG);
      return Math.max(0, r);
    },

    horizonCorr() {
      return this.dipArcmin() + this.refractArcmin(this.armDeg);
    },

    /**
     * Index-error convention: the arc reads high by IE, so observed = true + IE
     * and Ho = Hs − IE. Dip and refraction are subtracted. Returned Ho is the
     * horizon-corrected altitude of the sighted limb.
     */
    trueAltitude(hsDeg) {
      const hs = finite(hsDeg, this.armDeg);
      return hs - this.dipArcmin() / 60 - this.refractArcmin(hs) / 60 - finite(this.indexErr, 0) / 60;
    },

    centerFromLimb(hoLimb) {
      return hoLimb + SD_ARCMIN / 60;
    },

    trueSunAltitude(lat, lon, dayOfYear) {
      const la = finite(lat, shipLatLon().lat);
      const day = finite(dayOfYear, currentDay());
      const dec = this.sunDeclination(day);
      return 90 - Math.abs(la - dec);
    },

    inverseHsFromHo(hoLimb) {
      const dip = this.dipArcmin() / 60;
      const ie = finite(this.indexErr, 0) / 60;
      let hs = hoLimb + dip + ie + 0.02;
      for (let i = 0; i < 5; i++) {
        hs = hoLimb + dip + this.refractArcmin(hs) / 60 + ie;
      }
      return hs;
    },

    correctHs(lat, lon, dayOfYear) {
      const ll = lat == null || lon == null ? shipLatLon() : { lat, lon };
      const hoCenter = this.trueSunAltitude(ll.lat, ll.lon, dayOfYear == null ? currentDay() : dayOfYear);
      const hoLimb = hoCenter - SD_ARCMIN / 60;
      return this.inverseHsFromHo(hoLimb);
    },

    rockOffset(t) {
      if (this._rockBypass) return 0;
      return rockDeg(t);
    },

    measuredAltitude() {
      return this.armDeg + this.rockOffset(this.simTime);
    },

    setArm(deg) {
      this.armDeg = clamp(finite(deg, this.armDeg), 0, 120);
      this._rockBypass = false;
      return this.armDeg;
    },

    setIndexErr(arcmin) {
      const v = finite(arcmin, this.indexErr);
      this.indexErr = clamp(v, -30, 30);
      return this.indexErr;
    },

    setNoonGmt(hours) {
      let h = parseGmtHours(hours);
      if (!Number.isFinite(h)) {
        const fromDom = readNoonInput();
        if (Number.isFinite(fromDom) && Math.abs(fromDom - 12) > 1 / 3600) h = fromDom;
      }
      if (!Number.isFinite(h)) return this.noonGmtHours;
      h = ((h % 24) + 24) % 24;
      this.noonGmtHours = h;
      this.localNoonOffsetMs = (h - 12) * 3600000;
      this._noonTouched = true;
      return this.noonGmtHours;
    },

    lockReading() {
      this.lockedAlt = this.measuredAltitude();
      return this.lockedAlt;
    },

    bindInputs() {
      if (this._boundInputs || typeof document === "undefined") return;
      const noon = document.getElementById("noon-gmt");
      if (noon) {
        const apply = () => this.setNoonGmt(noon.value);
        noon.addEventListener("input", apply);
        noon.addEventListener("change", apply);
        if (!this._noonTouched && (noon.value === "12:00" || noon.value === "12:00:00" || !noon.value)) {
          let h = ((this.noonGmtHours % 24) + 24) % 24;
          let hh = Math.floor(h);
          let mm = Math.floor((h - hh) * 60);
          let ss = Math.round((((h - hh) * 60) - mm) * 60);
          if (ss === 60) {
            ss = 0;
            mm += 1;
          }
          if (mm === 60) {
            mm = 0;
            hh = (hh + 1) % 24;
          }
          const pad = (n) => (n < 10 ? "0" + n : String(n));
          noon.value = pad(hh) + ":" + pad(mm) + ":" + pad(ss);
        }
      }
      const ie = document.getElementById("index-err");
      if (ie) {
        ie.addEventListener("input", () => this.setIndexErr(Number(ie.value)));
      }
      const eye = document.getElementById("eye-height");
      if (eye) {
        eye.addEventListener("input", () => {
          this.eyeHeightM = clamp(finite(eye.value, this.eyeHeightM), 0.5, 30);
        });
      }
      this._boundInputs = true;
    },

    open() {
      this.sextantOpen = true;
      this.bindInputs();
      const truth = shipLatLon();
      const target = this.correctHs(truth.lat, truth.lon, currentDay());
      this.armDeg = clamp(target - 3.6, 0, 120);
      this.lockedAlt = null;
      setPanelOpen(true);
      return true;
    },

    close() {
      this.sextantOpen = false;
      setPanelOpen(false);
      return false;
    },

    openSextant() {
      return this.open();
    },

    closeSextant() {
      return this.close();
    },

    step(dt, simTime) {
      const d = finite(dt, 0);
      if (Number.isFinite(simTime)) {
        this.simTime = simTime > 1e6 ? simTime / 1000 : simTime;
        this.gmtHours = this.gmt0 + this.simTime / 3600;
      } else {
        this.simTime += d;
        this.gmtHours += d / 3600;
      }
      this.dayOfYear = currentDay();
      this.hideTruth = hideTruthNow();
      return this.gmtHours;
    },

    noonLatitude(hoCenter, dec, estLat) {
      const zd = 90 - hoCenter;
      const latGuess = finite(estLat, drLat());
      const lat = latGuess >= dec ? dec + zd : dec - zd;
      return { lat, zd };
    },

    longitudeFromNoon(noonGmtHours) {
      return (12.0 - noonGmtHours) * 15;
    },

    solvePosition(opts) {
      if (opts && (opts.x != null || opts.lat != null) && opts.autoAlign == null && opts.perfect == null && opts.hs == null) {
        opts = {};
      }
      opts = opts || {};
      this.bindInputs();
      this.dayOfYear = currentDay();
      this.hideTruth = hideTruthNow();

      const truth = shipLatLon();
      const day = currentDay();
      const dec = this.sunDeclination(day);
      const perfect = !!opts.perfect;
      const autoAlign = !!opts.autoAlign;
      const bypassRock = autoAlign || perfect;

      if (autoAlign) {
        this.armDeg = clamp(this.correctHs(truth.lat, truth.lon, day), 0, 120);
        this.setNoonGmt(12 - truth.lon / 15);
      } else if (!Number.isFinite(this.noonGmtHours)) {
        const fromDom = readNoonInput();
        if (Number.isFinite(fromDom) && Math.abs(fromDom - 12) > 0.02) this.setNoonGmt(fromDom);
      }

      this._rockBypass = bypassRock;
      let hs;
      if (opts.hs != null && Number.isFinite(opts.hs)) hs = opts.hs;
      else if (this.lockedAlt != null && !autoAlign && !perfect) hs = this.lockedAlt;
      else hs = bypassRock ? this.armDeg : this.measuredAltitude();
      this.lockedAlt = hs;
      this._rockBypass = false;

      const hoLimb = this.trueAltitude(hs);
      const ho = this.centerFromLimb(hoLimb);
      const sight = this.noonLatitude(ho, dec, drLat());
      const lat = sight.lat;
      const zd = sight.zd;
      const lon = this.longitudeFromNoon(this.noonGmtHours);

      this.lastFix = { lat, lon, hs, ho, dec, zd, hoLimb };
      storeFix(lat, lon);

      const err = nmBetween(this.lastFix, truth);
      this.fixErrorNm = err;
      this.rating = ratingFor(err);

      return { ok: Number.isFinite(lat) && Number.isFinite(lon), lat, lon, hs, ho, dec, zd };
    },

    inspect() {
      this.hideTruth = hideTruthNow();
      let err = this.fixErrorNm;
      let rating = this.rating;
      const truth = shipLatLon();
      if (this.lastFix && Number.isFinite(this.lastFix.lat)) {
        err = nmBetween(this.lastFix, truth);
        rating = ratingFor(err);
        this.fixErrorNm = err;
        this.rating = rating;
      } else if (AOS.Chart && AOS.Chart.userFix && AOS.Chart.lastError != null) {
        err = AOS.Chart.lastError;
        rating = AOS.Chart.lastRating || ratingFor(err);
      }
      let muted;
      if (AOS.Audio && typeof AOS.Audio.muted === "boolean") muted = AOS.Audio.muted;
      return {
        sextantOpen: !!this.sextantOpen,
        hideTruth: !!this.hideTruth,
        gmtHours: this.gmtHours,
        armDeg: this.armDeg,
        lockedAlt: this.lockedAlt,
        lastFix: this.lastFix,
        fixErrorNm: err,
        rating,
        muted,
        noonGmtHours: this.noonGmtHours,
        indexErr: this.indexErr,
        eyeHeightM: this.eyeHeightM,
        dayOfYear: currentDay(),
      };
    },

    drawSextant(ctx, w, h, t) {
      if (!ctx || !w || !h) return;
      const time = Number.isFinite(t) ? t : this.simTime;
      this.bindInputs();

      ctx.save();
      ctx.clearRect(0, 0, w, h);

      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#1a140c");
      bg.addColorStop(0.45, "#24180e");
      bg.addColorStop(1, "#120e0a");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = "rgba(80, 52, 18, 0.18)";
      for (let i = 0; i < 18; i++) {
        const yy = ((i * 47 + time * 8) % (h + 20)) - 10;
        ctx.fillRect(0, yy, w, 1.2);
      }

      const pivotX = w * 0.20;
      const pivotY = h * 0.78;
      const limbR = Math.min(w * 0.52, h * 0.70);

      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.arc(pivotX, pivotY, limbR + 16, limbAngle(0) - 0.04, limbAngle(120) + 0.04, true);
      ctx.closePath();
      ctx.fillStyle = brassFill(ctx, pivotX - limbR, pivotY - limbR, pivotX + 20, pivotY + 10);
      ctx.fill();
      ctx.strokeStyle = "#3a260c";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pivotX, pivotY, limbR - 18, limbAngle(0), limbAngle(120), true);
      ctx.strokeStyle = "rgba(60, 38, 12, 0.55)";
      ctx.lineWidth = 10;
      ctx.stroke();

      ctx.font = "10px Palatino, 'Songti SC', serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let d = 0; d <= 120; d += 1) {
        const a = limbAngle(d);
        const major = d % 10 === 0;
        const mid = d % 5 === 0;
        const inner = major ? limbR - 16 : mid ? limbR - 11 : limbR - 7;
        ctx.strokeStyle = major ? "#2a1a08" : "#4a3210";
        ctx.lineWidth = major ? 1.6 : 1;
        ctx.beginPath();
        ctx.moveTo(pivotX + Math.cos(a) * inner, pivotY + Math.sin(a) * inner);
        ctx.lineTo(pivotX + Math.cos(a) * (limbR - 1), pivotY + Math.sin(a) * (limbR - 1));
        ctx.stroke();
        if (major) {
          ctx.fillStyle = "#2a1a08";
          ctx.fillText(String(d), pivotX + Math.cos(a) * (limbR - 28), pivotY + Math.sin(a) * (limbR - 28));
        }
      }

      const armA = limbAngle(this.armDeg);
      ctx.save();
      ctx.translate(pivotX, pivotY);
      ctx.rotate(armA);
      ctx.fillStyle = brassFill(ctx, 0, -8, limbR, 8);
      ctx.beginPath();
      ctx.moveTo(10, -5);
      ctx.lineTo(limbR - 8, -3.2);
      ctx.lineTo(limbR + 6, 0);
      ctx.lineTo(limbR - 8, 3.2);
      ctx.lineTo(10, 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#3a260c";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "#efe0b0";
      ctx.fillRect(limbR - 34, -11, 28, 22);
      ctx.strokeStyle = "#5a3c10";
      ctx.strokeRect(limbR - 34, -11, 28, 22);
      ctx.strokeStyle = "#2a1a08";
      ctx.lineWidth = 1;
      for (let v = 0; v <= 10; v++) {
        const vx = limbR - 32 + v * 2.4;
        ctx.beginPath();
        ctx.moveTo(vx, v % 5 === 0 ? -9 : -6);
        ctx.lineTo(vx, 9);
        ctx.stroke();
      }
      ctx.restore();

      ctx.beginPath();
      ctx.arc(pivotX, pivotY, 11, 0, Math.PI * 2);
      ctx.fillStyle = brassFill(ctx, pivotX - 11, pivotY - 11, pivotX + 11, pivotY + 11);
      ctx.fill();
      ctx.strokeStyle = "#2a1a08";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, 4, 0, Math.PI * 2);
      ctx.fillStyle = "#3a2a12";
      ctx.fill();

      const frameX = pivotX - 18;
      const frameY = h * 0.10;
      ctx.strokeStyle = "#c9a24a";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY - 12);
      ctx.lineTo(frameX + 8, frameY + h * 0.28);
      ctx.lineTo(w * 0.46, frameY + 18);
      ctx.stroke();

      ctx.fillStyle = brassFill(ctx, w * 0.40, frameY, w * 0.52, frameY + 36);
      ctx.fillRect(w * 0.40, frameY + 8, w * 0.10, 16);
      ctx.strokeStyle = "#3a260c";
      ctx.strokeRect(w * 0.40, frameY + 8, w * 0.10, 16);

      const tx = w * 0.50;
      const ty = h * 0.10;
      const tw = w * 0.46;
      const th = h * 0.52;
      ctx.fillStyle = "#0b1016";
      ctx.fillRect(tx - 8, ty - 8, tw + 16, th + 16);
      ctx.strokeStyle = "#d4b46a";
      ctx.lineWidth = 4;
      ctx.strokeRect(tx - 8, ty - 8, tw + 16, th + 16);

      ctx.save();
      ctx.beginPath();
      ctx.rect(tx, ty, tw, th);
      ctx.clip();

      const sky = ctx.createLinearGradient(tx, ty, tx, ty + th);
      sky.addColorStop(0, "#7eb4d4");
      sky.addColorStop(0.55, "#c5dce8");
      sky.addColorStop(1, "#e7f1f4");
      ctx.fillStyle = sky;
      ctx.fillRect(tx, ty, tw, th);

      const rock = rockDeg(time);
      const pxPerDeg = th / 7.2;
      const horizon = ty + th * 0.62 + rock * pxPerDeg * 0.35;
      ctx.fillStyle = "#1a5a78";
      ctx.fillRect(tx, horizon, tw, ty + th - horizon);
      ctx.fillStyle = "rgba(20, 70, 96, 0.45)";
      for (let i = 0; i < 7; i++) {
        const wy = horizon + 8 + i * 9 + Math.sin(time * 1.4 + i) * 1.5;
        ctx.fillRect(tx, wy, tw, 1.4);
      }

      const split = tx + tw * 0.48;
      ctx.fillStyle = "rgba(190, 214, 224, 0.22)";
      ctx.fillRect(split, ty, tx + tw - split, th);
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(split, ty);
      ctx.lineTo(split, ty + th);
      ctx.stroke();

      ctx.strokeStyle = "#f4fbff";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(tx, horizon);
      ctx.lineTo(tx + tw, horizon);
      ctx.stroke();

      const truth = shipLatLon();
      const correct = this.correctHs(truth.lat, truth.lon, currentDay());
      const sunR = Math.max(11, th * 0.055);
      const opticalErr = this.armDeg - correct + rock;
      const sunX = split + (tx + tw - split) * 0.48;
      const sunY = horizon - sunR + opticalErr * pxPerDeg;

      const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 2.1);
      glow.addColorStop(0, "rgba(255, 236, 160, 0.95)");
      glow.addColorStop(0.45, "rgba(255, 196, 70, 0.55)");
      glow.addColorStop(1, "rgba(255, 180, 40, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffe08a";
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#e0a020";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.beginPath();
      ctx.arc(sunX - sunR * 0.28, sunY - sunR * 0.28, sunR * 0.28, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      ctx.strokeStyle = "rgba(20, 12, 6, 0.65)";
      ctx.lineWidth = 2;
      ctx.strokeRect(tx, ty, tw, th);

      const hsRead = this.armDeg;
      const deg = Math.floor(hsRead);
      const minutes = (hsRead - deg) * 60;
      ctx.fillStyle = "#f0e2b0";
      ctx.font = "13px Palatino, 'Songti SC', serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillText("黄铜六分仪  Hs " + deg + "° " + minutes.toFixed(1) + "′", 14, 22);
      ctx.font = "11px Palatino, 'Songti SC', serif";
      ctx.fillText(
        "眼高 " +
          this.eyeHeightM.toFixed(1) +
          " m   俯角 " +
          this.dipArcmin().toFixed(2) +
          "′   折光 " +
          this.refractArcmin(this.armDeg).toFixed(2) +
          "′   指标差 " +
          this.indexErr.toFixed(1) +
          "′",
        14,
        40
      );

      const aligned = Math.abs(opticalErr) < 0.08;
      ctx.fillStyle = aligned ? "#b8f0b0" : "#e8d7a8";
      ctx.fillText(aligned ? "下沿与水天线相切" : "拖动指标臂，使太阳下沿切于水天线", 14, h - 16);

      if (this.lockedAlt != null) {
        ctx.fillStyle = "#f0e2b0";
        ctx.fillText("锁定 Hs " + this.lockedAlt.toFixed(3) + "°", w * 0.50, h - 16);
      }

      if (!hideTruthNow()) {
        ctx.fillStyle = "rgba(240, 226, 176, 0.7)";
        ctx.fillText("航位推算纬度用于正午公式取号", 14, h - 34);
      } else {
        ctx.fillStyle = "rgba(240, 226, 176, 0.7)";
        ctx.fillText("真实经纬已屏蔽 · 以光学对准为准", 14, h - 34);
      }

      ctx.restore();
    },

    drawChronometer(ctx, w, h) {
      if (!ctx || !w || !h) return;
      ctx.save();
      ctx.clearRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.5;
      const R = Math.min(w, h) * 0.46;

      const caseG = ctx.createRadialGradient(cx - R * 0.2, cy - R * 0.25, R * 0.1, cx, cy, R * 1.08);
      caseG.addColorStop(0, "#f0d78a");
      caseG.addColorStop(0.45, "#b8882e");
      caseG.addColorStop(1, "#5a3c10");
      ctx.fillStyle = "#120e0a";
      ctx.fillRect(0, 0, w, h);
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.06, 0, Math.PI * 2);
      ctx.fillStyle = caseG;
      ctx.fill();
      ctx.strokeStyle = "#3a260c";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.90, 0, Math.PI * 2);
      const dial = ctx.createRadialGradient(cx, cy, 4, cx, cy, R * 0.9);
      dial.addColorStop(0, "#f7efd4");
      dial.addColorStop(1, "#e2d0a0");
      ctx.fillStyle = dial;
      ctx.fill();

      ctx.strokeStyle = "#5a3c10";
      ctx.lineWidth = 1;
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
        const inner = i % 5 === 0 ? R * 0.74 : R * 0.80;
        ctx.lineWidth = i % 5 === 0 ? 1.8 : 1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        ctx.lineTo(cx + Math.cos(a) * R * 0.86, cy + Math.sin(a) * R * 0.86);
        ctx.stroke();
      }

      ctx.fillStyle = "#2a1a08";
      ctx.font = Math.max(9, R * 0.13) + "px Palatino, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let n = 1; n <= 12; n++) {
        const a = (n / 12) * Math.PI * 2 - Math.PI / 2;
        ctx.fillText(String(n), cx + Math.cos(a) * R * 0.62, cy + Math.sin(a) * R * 0.62);
      }

      const hrs = ((this.gmtHours % 24) + 24) % 24;
      const hAng = ((hrs % 12) / 12) * Math.PI * 2 - Math.PI / 2;
      const mAng = (((hrs * 60) % 60) / 60) * Math.PI * 2 - Math.PI / 2;
      const sFrac = (hrs * 3600) % 60;
      const sAng = (sFrac / 60) * Math.PI * 2 - Math.PI / 2;

      function hand(ang, len, wid, col) {
        ctx.strokeStyle = col;
        ctx.lineWidth = wid;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(ang) * len * 0.12, cy - Math.sin(ang) * len * 0.12);
        ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
        ctx.stroke();
      }
      hand(hAng, R * 0.42, 3.2, "#2a1a08");
      hand(mAng, R * 0.62, 2.2, "#2a1a08");
      hand(sAng, R * 0.70, 1.2, "#8a1e1e");

      ctx.beginPath();
      ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = "#8a1e1e";
      ctx.fill();

      ctx.fillStyle = "#5a3c10";
      ctx.font = Math.max(9, R * 0.12) + "px Palatino, serif";
      ctx.fillText("GMT", cx, cy + R * 0.34);

      const hh = Math.floor(hrs);
      const mm = Math.floor((hrs - hh) * 60);
      const ss = Math.floor((((hrs - hh) * 60) - mm) * 60);
      const pad = (n) => (n < 10 ? "0" + n : String(n));
      ctx.fillStyle = "#2a1a08";
      ctx.font = Math.max(8, R * 0.11) + "px Palatino, serif";
      ctx.fillText(pad(hh) + ":" + pad(mm) + ":" + pad(ss), cx, cy + R * 0.48);

      ctx.restore();
    },
  };

  Nav.localNoonOffsetMs = (Nav.noonGmtHours - 12) * 3600000;

  AOS.Nav = Nav;
})(window.AOS || (window.AOS = {}));
