/* AgeOfSail Nav — math helpers. Compass: 0=N, clockwise. World: x=east nm, y=north nm. */
(function (AOS) {
  const DEG = Math.PI / 180;
  const RAD = 180 / Math.PI;
  AOS.TIME_SCALE = 140;

  AOS.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  AOS.lerp = (a, b, t) => a + (b - a) * t;
  AOS.degToRad = (d) => d * DEG;
  AOS.radToDeg = (r) => r * RAD;
  AOS.normDeg = (d) => ((d % 360) + 360) % 360;
  AOS.degDiff = (a, b) => {
    let d = AOS.normDeg(a) - AOS.normDeg(b);
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    return d;
  };
  AOS.wrapPi = (r) => {
    while (r > Math.PI) r -= Math.PI * 2;
    while (r < -Math.PI) r += Math.PI * 2;
    return r;
  };
  AOS.hypot = Math.hypot;
  AOS.vec = (x, y) => ({ x, y });
  AOS.vecAdd = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
  AOS.vecSub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
  AOS.vecScale = (a, s) => ({ x: a.x * s, y: a.y * s });
  AOS.vecLen = (a) => Math.hypot(a.x, a.y);
  AOS.vecDot = (a, b) => a.x * b.x + a.y * b.y;
  AOS.vecNorm = (a) => {
    const L = AOS.vecLen(a) || 1;
    return { x: a.x / L, y: a.y / L };
  };
  /** Heading / course to unit vector (x east, y north). */
  AOS.hdgVec = (hdgDeg) => {
    const r = AOS.degToRad(hdgDeg);
    return { x: Math.sin(r), y: Math.cos(r) };
  };
  AOS.velFromHdg = (hdgDeg, spd) => AOS.vecScale(AOS.hdgVec(hdgDeg), spd);
  /** Meteorological wind FROM direction → air-mass velocity (where air is going). */
  AOS.windVelFrom = (fromDeg, spd) => AOS.velFromHdg(AOS.normDeg(fromDeg + 180), spd);
  AOS.vecAngleDeg = (v) => AOS.normDeg(AOS.radToDeg(Math.atan2(v.x, v.y)));
  AOS.smoothstep = (e0, e1, x) => {
    const t = AOS.clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  AOS.hash2 = (x, y) => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  AOS.noise2 = (x, y) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = AOS.hash2(x0, y0);
    const b = AOS.hash2(x0 + 1, y0);
    const c = AOS.hash2(x0, y0 + 1);
    const d = AOS.hash2(x0 + 1, y0 + 1);
    return AOS.lerp(AOS.lerp(a, b, u), AOS.lerp(c, d, u), v);
  };
  AOS.fbm = (x, y, oct = 4) => {
    let a = 0;
    let amp = 0.5;
    let f = 1;
    let n = 0;
    for (let i = 0; i < oct; i++) {
      a += amp * AOS.noise2(x * f, y * f);
      n += amp;
      amp *= 0.5;
      f *= 2;
    }
    return a / n;
  };
  AOS.formatLat = (lat) => {
    const h = lat >= 0 ? "N" : "S";
    const a = Math.abs(lat);
    const d = Math.floor(a);
    const m = (a - d) * 60;
    return `${d}°${m.toFixed(2)}′${h}`;
  };
  AOS.formatLon = (lon) => {
    const h = lon >= 0 ? "E" : "W";
    const a = Math.abs(lon);
    const d = Math.floor(a);
    const m = (a - d) * 60;
    return `${d}°${m.toFixed(2)}′${h}`;
  };
  AOS.nmBetween = (lat1, lon1, lat2, lon2) => {
    const dLat = (lat2 - lat1) * 60;
    const dLon = (lon2 - lon1) * 60 * Math.cos(AOS.degToRad((lat1 + lat2) * 0.5));
    return Math.hypot(dLat, dLon);
  };
})(window.AOS || (window.AOS = {}));
