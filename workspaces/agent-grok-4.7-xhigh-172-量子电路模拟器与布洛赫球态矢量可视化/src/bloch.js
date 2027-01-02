import { complex, cadd, cmul, cconj, cscale } from './complex.js';
import { bitAt } from './engine.js';

/** @typedef {import('./complex.js').Complex} Complex */

/**
 * Reduced 2×2 density matrix of `focusQubit` by partial trace.
 * ρ_ab = Σ_k ψ(a,k) conj(ψ(b,k))
 * @param {Complex[]} state
 * @param {number} numQubits
 * @param {number} focusQubit
 * @returns {Complex[][]}
 */
export function reducedDensityMatrix(state, numQubits, focusQubit) {
  const dim = 1 << numQubits;
  const red = [
    [complex(0, 0), complex(0, 0)],
    [complex(0, 0), complex(0, 0)],
  ];
  for (let i = 0; i < dim; i++) {
    const ai = bitAt(i, focusQubit);
    for (let j = 0; j < dim; j++) {
      let sameOther = true;
      for (let q = 0; q < numQubits; q++) {
        if (q === focusQubit) continue;
        if (bitAt(i, q) !== bitAt(j, q)) {
          sameOther = false;
          break;
        }
      }
      if (!sameOther) continue;
      const aj = bitAt(j, focusQubit);
      red[ai][aj] = cadd(red[ai][aj], cmul(state[i], cconj(state[j])));
    }
  }
  return red;
}

export function purityFromRho(rho) {
  // Tr(ρ²) for 2×2 Hermitian ρ
  let sum = 0;
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      const prod = cmul(rho[i][0], rho[0][j]);
      const prod2 = cmul(rho[i][1], rho[1][j]);
      if (i === j) sum += prod.re + prod2.re;
    }
  }
  return Math.min(1, Math.max(0, sum));
}

/** Bloch vector (x,y,z) and purity from a 2×2 density matrix. */
export function blochVectorFromRho(rho) {
  const x = 2 * rho[0][1].re;
  const y = 2 * rho[1][0].im;
  const z = rho[0][0].re - rho[1][1].re;
  return { x, y, z, purity: purityFromRho(rho) };
}

export function blochVectorForQubit(state, numQubits, focusQubit) {
  return blochVectorFromRho(reducedDensityMatrix(state, numQubits, focusQubit));
}

export function blochVectorPure(state) {
  return blochVectorForQubit(state, 1, 0);
}

export function blochLength(vec) {
  return Math.hypot(vec.x, vec.y, vec.z);
}

export function allBlochVectors(state, numQubits) {
  const out = [];
  for (let q = 0; q < numQubits; q++) out.push(blochVectorForQubit(state, numQubits, q));
  return out;
}

export const BLOCH_POLES = [
  { key: '0', x: 0, y: 0, z: 1, label: '|0⟩' },
  { key: '1', x: 0, y: 0, z: -1, label: '|1⟩' },
  { key: '+', x: 1, y: 0, z: 0, label: '|+⟩' },
  { key: '-', x: -1, y: 0, z: 0, label: '|-⟩' },
  { key: 'i', x: 0, y: 1, z: 0, label: '|i⟩' },
  { key: '-i', x: 0, y: -1, z: 0, label: '|-i⟩' },
];

/**
 * Camera: yaw around Z, pitch around X', then weak perspective.
 * World: X right, Y depth-ish, Z up.
 */
export function project3D(x, y, z, yaw, pitch, scale, perspective = 3.2) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const x1 = x * cy - y * sy;
  const y1 = x * sy + y * cy;
  const y2 = y1 * cp - z * sp;
  const z2 = y1 * sp + z * cp;
  const f = perspective / (perspective + y2);
  return { px: x1 * scale * f, py: -z2 * scale * f, depth: y2, factor: f };
}

export function normalizeBloch(v) {
  const len = blochLength(v);
  if (len < 1e-12) return { x: 0, y: 0, z: 1 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

/** Spherical linear interpolation of two Bloch vectors (works inside the ball). */
export function blochGeodesic(from, to, segments = 28) {
  const f = { x: from.x, y: from.y, z: from.z };
  const t = { x: to.x, y: to.y, z: to.z };
  const lf = blochLength(f);
  const lt = blochLength(t);
  if (lf < 1e-10 && lt < 1e-10) return [{ x: 0, y: 0, z: 0 }];
  const nf = lf < 1e-10 ? normalizeBloch(t) : { x: f.x / lf, y: f.y / lf, z: f.z / lf };
  const nt = lt < 1e-10 ? nf : { x: t.x / lt, y: t.y / lt, z: t.z / lt };
  let dot = nf.x * nt.x + nf.y * nt.y + nf.z * nt.z;
  dot = Math.max(-1, Math.min(1, dot));
  const omega = Math.acos(dot);
  const pts = [];
  if (omega < 1e-8) {
    for (let s = 0; s <= segments; s++) {
      const u = s / segments;
      const r = lf + (lt - lf) * u;
      pts.push({ x: nf.x * r, y: nf.y * r, z: nf.z * r });
    }
    return pts;
  }
  const so = Math.sin(omega);
  for (let s = 0; s <= segments; s++) {
    const u = s / segments;
    const a = Math.sin((1 - u) * omega) / so;
    const b = Math.sin(u * omega) / so;
    const r = lf + (lt - lf) * u;
    pts.push({
      x: (a * nf.x + b * nt.x) * r,
      y: (a * nf.y + b * nt.y) * r,
      z: (a * nf.z + b * nt.z) * r,
    });
  }
  return pts;
}

export function rotateAroundAxis(v, axis, angle) {
  const n = normalizeBloch(axis);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dot = n.x * v.x + n.y * v.y + n.z * v.z;
  const cx = n.y * v.z - n.z * v.y;
  const cy = n.z * v.x - n.x * v.z;
  const cz = n.x * v.y - n.y * v.x;
  return {
    x: v.x * c + cx * s + n.x * dot * (1 - c),
    y: v.y * c + cy * s + n.y * dot * (1 - c),
    z: v.z * c + cz * s + n.z * dot * (1 - c),
  };
}

/** Axis-angle of a named single-qubit gate on the Bloch ball. */
export function gateBlochRotation(op) {
  const t = op.type;
  if (t === 'RX') return { axis: { x: 1, y: 0, z: 0 }, angle: op.angle ?? 0 };
  if (t === 'RY') return { axis: { x: 0, y: 1, z: 0 }, angle: op.angle ?? 0 };
  if (t === 'RZ') return { axis: { x: 0, y: 0, z: 1 }, angle: op.angle ?? 0 };
  if (t === 'X') return { axis: { x: 1, y: 0, z: 0 }, angle: Math.PI };
  if (t === 'Y') return { axis: { x: 0, y: 1, z: 0 }, angle: Math.PI };
  if (t === 'Z') return { axis: { x: 0, y: 0, z: 1 }, angle: Math.PI };
  if (t === 'S') return { axis: { x: 0, y: 0, z: 1 }, angle: Math.PI / 2 };
  if (t === 'T') return { axis: { x: 0, y: 0, z: 1 }, angle: Math.PI / 4 };
  if (t === 'H') return { axis: { x: Math.SQRT1_2, y: 0, z: Math.SQRT1_2 }, angle: Math.PI };
  return null;
}

export function blochRotationArc(from, op, segments = 28) {
  const rot = gateBlochRotation(op);
  if (!rot) return blochGeodesic(from, from, 1);
  const pts = [];
  for (let s = 0; s <= segments; s++) {
    pts.push(rotateAroundAxis(from, rot.axis, (rot.angle * s) / segments));
  }
  return pts;
}

export function singleQubitGateBlochArc(stateBefore, stateAfter, numQubits, qubit, op) {
  const b0 = blochVectorForQubit(stateBefore, numQubits, qubit);
  const b1 = blochVectorForQubit(stateAfter, numQubits, qubit);
  const from = { x: b0.x, y: b0.y, z: b0.z };
  const to = { x: b1.x, y: b1.y, z: b1.z };
  const arc = op ? blochRotationArc(from, op) : blochGeodesic(from, to);
  return { from, to, arc, purityBefore: b0.purity, purityAfter: b1.purity, qubit };
}

export function densityTrace(rho) {
  return rho[0][0].re + rho[1][1].re;
}

export function rhoIsHermitian(rho, eps = 1e-9) {
  return (
    Math.abs(rho[0][1].re - rho[1][0].re) < eps &&
    Math.abs(rho[0][1].im + rho[1][0].im) < eps
  );
}

/** Expectation ⟨σ⟩ helpers kept for tests / HUD. */
export function blochFromAmplitudes(alpha, beta) {
  const rho00 = cmul(alpha, cconj(alpha)).re;
  const rho11 = cmul(beta, cconj(beta)).re;
  const rho01 = cmul(alpha, cconj(beta));
  return {
    x: 2 * rho01.re,
    y: 2 * rho01.im,
    z: rho00 - rho11,
    purity: 1,
  };
}

export { cscale };
