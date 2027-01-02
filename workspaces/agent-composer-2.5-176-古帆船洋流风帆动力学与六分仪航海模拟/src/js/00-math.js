/* AgeOfSail Nav — math & angles (nautical: 0°=N, clockwise) */
const AOS = (typeof window !== 'undefined' ? (window.AOS = window.AOS || {}) : {});

AOS.TAU = Math.PI * 2;
AOS.DEG = Math.PI / 180;
AOS.RAD = 180 / Math.PI;

AOS.normDeg = (d) => ((d % 360) + 360) % 360;
AOS.normRad = (r) => {
  let x = r % AOS.TAU;
  if (x < 0) x += AOS.TAU;
  return x;
};
AOS.degDiff = (a, b) => {
  let d = AOS.normDeg(a - b);
  if (d > 180) d -= 360;
  return d;
};
AOS.degToRad = (d) => d * AOS.DEG;
AOS.radToDeg = (r) => r * AOS.RAD;

/** Velocity from heading (deg) and speed (knots game units). +x east, +y north */
AOS.velFromHdg = (hdgDeg, spd) => {
  const r = AOS.degToRad(hdgDeg);
  return { x: Math.sin(r) * spd, y: Math.cos(r) * spd };
};

/** Wind blows FROM hdgDeg; returns velocity vector (direction wind moves). */
AOS.windVelFrom = (fromDeg, tws) => {
  const to = AOS.normDeg(fromDeg + 180);
  return AOS.velFromHdg(to, tws);
};

AOS.vecLen = (v) => Math.hypot(v.x, v.y);
AOS.vecSub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
AOS.vecAdd = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });

AOS.vecAngleDeg = (v) => AOS.normDeg(AOS.radToDeg(Math.atan2(v.x, v.y)));

AOS.clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
AOS.lerp = (a, b, t) => a + (b - a) * t;