export const TAU = Math.PI * 2;
export const VP_KM_S = 6;
export const VS_KM_S = 3.45;
export const VP_VS = VP_KM_S / VS_KM_S;

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/** Equirectangular: lon/lat degrees → canvas xy in [0,w]×[0,h] */
export function projectMap(lon, lat, w, h) {
  const x = ((lon + 180) / 360) * w;
  const y = ((90 - lat) / 180) * h;
  return { x, y };
}

export function unprojectMap(x, y, w, h) {
  const lon = (x / w) * 360 - 180;
  const lat = 90 - (y / h) * 180;
  return { lon, lat };
}

export function interpPoints(a, b, t) {
  const n = Math.min(a.length, b.length);
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = [lerp(a[i][0], b[i][0], t), lerp(a[i][1], b[i][1], t)];
  }
  return out;
}

export function polygonAreaDeg(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const [lon1, lat1] = ring[i];
    const [lon2, lat2] = ring[(i + 1) % ring.length];
    sum += (lon2 - lon1) * (lat2 + lat1);
  }
  return Math.abs(sum) * 0.5;
}

export function pointInPolygon(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function richterEnergyJoules(ml) {
  return 10 ** (1.5 * ml + 4.8);
}

export function mlFromMomentJ(E) {
  return (Math.log10(Math.max(E, 1)) - 4.8) / 1.5;
}

/** Haversine distance km (approx for epicentral distance) */
export function haversineKm(lon1, lat1, lon2, lat2) {
  const R = 6371;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}