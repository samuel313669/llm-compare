(function () {
  "use strict";

  const TAU = Math.PI * 2;
  const DEG = Math.PI / 180;
  const G = 9.81;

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

  function smootherstep(t) {
    t = clamp(t, 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function easeInOut(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function vec(x, y) {
    return { x, y };
  }

  function vAdd(a, b) {
    return { x: a.x + b.x, y: a.y + b.y };
  }

  function vSub(a, b) {
    return { x: a.x - b.x, y: a.y - b.y };
  }

  function vScale(a, s) {
    return { x: a.x * s, y: a.y * s };
  }

  function vLen(a) {
    return Math.hypot(a.x, a.y);
  }

  function vNorm(a) {
    const L = vLen(a) || 1;
    return { x: a.x / L, y: a.y / L };
  }

  function vDot(a, b) {
    return a.x * b.x + a.y * b.y;
  }

  function vCross2(a, b) {
    return a.x * b.y - a.y * b.x;
  }

  function vRot(v, ang) {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
  }

  function polar(len, ang) {
    return { x: Math.cos(ang) * len, y: Math.sin(ang) * len };
  }

  function lerpAngle(a, b, t) {
    let d = ((b - a + Math.PI) % TAU) - Math.PI;
    return a + d * t;
  }

  function fmtN(n, d) {
    if (!Number.isFinite(n)) return "—";
    return n.toFixed(d == null ? 0 : d);
  }

  window.BM = {
    TAU,
    DEG,
    G,
    clamp,
    lerp,
    smoothstep,
    smootherstep,
    easeInOut,
    vec,
    vAdd,
    vSub,
    vScale,
    vLen,
    vNorm,
    vDot,
    vCross2,
    vRot,
    polar,
    lerpAngle,
    fmtN,
  };
})();