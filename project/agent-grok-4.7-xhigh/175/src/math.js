(function (root) {
  const TS = (root.TectonicSim = root.TectonicSim || {});
  const DEG = Math.PI / 180;
  const RAD = 180 / Math.PI;
  const EARTH_KM = 6371;

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(t) {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  }

  function wrapLon(lon) {
    let x = lon;
    while (x > 180) x -= 360;
    while (x < -180) x += 360;
    return x;
  }

  function hypot2(x, y) {
    return Math.sqrt(x * x + y * y);
  }

  function lonLatToVec(lon, lat) {
    const lam = lon * DEG;
    const phi = lat * DEG;
    const c = Math.cos(phi);
    return [c * Math.cos(lam), c * Math.sin(lam), Math.sin(phi)];
  }

  function vecToLonLat(v) {
    const lon = Math.atan2(v[1], v[0]) * RAD;
    const lat = Math.asin(clamp(v[2], -1, 1)) * RAD;
    return [lon, lat];
  }

  function rotateAroundPole(lon, lat, poleLon, poleLat, angleDeg) {
    const p = lonLatToVec(poleLon, poleLat);
    const v = lonLatToVec(lon, lat);
    const a = angleDeg * DEG;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const dot = p[0] * v[0] + p[1] * v[1] + p[2] * v[2];
    const cx = p[1] * v[2] - p[2] * v[1];
    const cy = p[2] * v[0] - p[0] * v[2];
    const cz = p[0] * v[1] - p[1] * v[0];
    return vecToLonLat([
      v[0] * c + cx * s + p[0] * dot * (1 - c),
      v[1] * c + cy * s + p[1] * dot * (1 - c),
      v[2] * c + cz * s + p[2] * dot * (1 - c),
    ]);
  }

  function centroid(poly) {
    let x = 0;
    let y = 0;
    let w = 0;
    for (let i = 0; i < poly.length; i++) {
      const lat = poly[i][1];
      const ww = Math.max(0.15, Math.cos(lat * DEG));
      x += poly[i][0] * ww;
      y += lat;
      w += ww;
    }
    return [x / Math.max(w, 1e-6), y / poly.length];
  }

  function transformPolygon(poly, fromC, toLon, toLat, rotDeg) {
    const out = new Array(poly.length);
    const r = rotDeg * DEG;
    const cs = Math.cos(r);
    const sn = Math.sin(r);
    for (let i = 0; i < poly.length; i++) {
      const dx = poly[i][0] - fromC[0];
      const dy = poly[i][1] - fromC[1];
      const xr = dx * cs - dy * sn;
      const yr = dx * sn + dy * cs;
      out[i] = [toLon + xr, clamp(toLat + yr, -89.5, 89.5)];
    }
    return out;
  }

  function pointInPoly(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0];
      const yi = poly[i][1];
      const xj = poly[j][0];
      const yj = poly[j][1];
      const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function polygonAreaKm2(poly) {
    if (poly.length < 3) return 0;
    let acc = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      acc += (a[0] * DEG) * Math.sin(b[1] * DEG) - (b[0] * DEG) * Math.sin(a[1] * DEG);
    }
    return Math.abs(acc) * 0.5 * EARTH_KM * EARTH_KM;
  }

  function distPointSeg(px, py, ax, ay, bx, by) {
    const vx = bx - ax;
    const vy = by - ay;
    const wx = px - ax;
    const wy = py - ay;
    const c1 = vx * wx + vy * wy;
    if (c1 <= 0) return hypot2(px - ax, py - ay);
    const c2 = vx * vx + vy * vy;
    if (c2 <= c1) return hypot2(px - bx, py - by);
    const t = c1 / c2;
    return hypot2(px - (ax + t * vx), py - (ay + t * vy));
  }

  function distToPolyline(px, py, line) {
    let best = Infinity;
    for (let i = 0; i < line.length - 1; i++) {
      const d = distPointSeg(px, py, line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]);
      if (d < best) best = d;
    }
    return best;
  }

  function hash2(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  function noise2(x, y) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = hash2(x0, y0);
    const b = hash2(x0 + 1, y0);
    const c = hash2(x0, y0 + 1);
    const d = hash2(x0 + 1, y0 + 1);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }

  function fbm(x, y) {
    let v = 0;
    let a = 0.5;
    let f = 1;
    for (let i = 0; i < 5; i++) {
      v += a * noise2(x * f, y * f);
      f *= 2.03;
      a *= 0.5;
    }
    return v;
  }

  TS.math = {
    DEG,
    RAD,
    EARTH_KM,
    clamp,
    lerp,
    smoothstep,
    wrapLon,
    hypot2,
    lonLatToVec,
    vecToLonLat,
    rotateAroundPole,
    centroid,
    transformPolygon,
    pointInPoly,
    polygonAreaKm2,
    distPointSeg,
    distToPolyline,
    hash2,
    noise2,
    fbm,
  };
})(globalThis);
