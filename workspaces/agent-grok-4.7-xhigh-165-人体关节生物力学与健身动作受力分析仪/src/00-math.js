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

  function invLerp(a, b, v) {
    return (v - a) / ((b - a) || 1);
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
    t = clamp(t, 0, 1);
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function vec(x, y) {
    return { x: x, y: y };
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

  function vDist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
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

  function vPerp(a) {
    return { x: -a.y, y: a.x };
  }

  function vRot(v, ang) {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
  }

  function polar(len, ang) {
    return { x: Math.cos(ang) * len, y: Math.sin(ang) * len };
  }

  function angOf(a, b) {
    return Math.atan2(b.y - a.y, b.x - a.x);
  }

  function lerpAngle(a, b, t) {
    let d = ((b - a + Math.PI) % TAU) - Math.PI;
    if (d < -Math.PI) d += TAU;
    return a + d * t;
  }

  function wrap01(p) {
    p = p % 1;
    return p < 0 ? p + 1 : p;
  }

  function fmtN(n, d) {
    if (!Number.isFinite(n)) return "—";
    return n.toFixed(d == null ? 0 : d);
  }

  function ik2(root, target, l1, l2, bendSign) {
    const dx = target.x - root.x;
    const dy = target.y - root.y;
    let dist = Math.hypot(dx, dy);
    const maxD = l1 + l2 - 1e-5;
    const minD = Math.abs(l1 - l2) + 1e-5;
    dist = clamp(dist, minD, maxD);
    const base = Math.atan2(dy, dx);
    const cosA = clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
    const a = Math.acos(cosA);
    const ang = base + (bendSign >= 0 ? a : -a);
    const joint = {
      x: root.x + Math.cos(ang) * l1,
      y: root.y + Math.sin(ang) * l1,
    };
    const reach = {
      x: root.x + Math.cos(base) * dist,
      y: root.y + Math.sin(base) * dist,
    };
    return { joint: joint, end: reach, dist: dist };
  }

  window.BM = {
    TAU: TAU,
    DEG: DEG,
    G: G,
    clamp: clamp,
    lerp: lerp,
    invLerp: invLerp,
    smoothstep: smoothstep,
    smootherstep: smootherstep,
    easeInOut: easeInOut,
    vec: vec,
    vAdd: vAdd,
    vSub: vSub,
    vScale: vScale,
    vLen: vLen,
    vDist: vDist,
    vNorm: vNorm,
    vDot: vDot,
    vCross2: vCross2,
    vPerp: vPerp,
    vRot: vRot,
    polar: polar,
    angOf: angOf,
    lerpAngle: lerpAngle,
    wrap01: wrap01,
    fmtN: fmtN,
    ik2: ik2,
  };
})();
