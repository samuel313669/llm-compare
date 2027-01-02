import { complex, cadd, cmul, cconj } from './complex.js';

/** @typedef {import('./complex.js').Complex} Complex */

/** Outer product |ψ⟩⟨ψ| for pure state amplitude vector (dim 2^n) */
export function densityMatrixFromState(state) {
  const dim = state.length;
  const rho = Array.from({ length: dim }, () =>
    Array.from({ length: dim }, () => complex(0, 0)),
  );
  for (let i = 0; i < dim; i++) {
    for (let j = 0; j < dim; j++) {
      rho[i][j] = cmul(state[i], cconj(state[j]));
    }
  }
  return rho;
}

function bitAt(index, q) {
  return (index >> q) & 1;
}

/**
 * Partial trace over all qubits except `focusQubit`.
 * @param {Complex[]} state
 * @param {number} numQubits
 * @param {number} focusQubit
 * @returns {Complex[][]} 2×2 reduced density matrix
 */
export function reducedDensityMatrix(state, numQubits, focusQubit) {
  const dim = 1 << numQubits;
  const rho = densityMatrixFromState(state);
  const red = [
    [complex(0, 0), complex(0, 0)],
    [complex(0, 0), complex(0, 0)],
  ];
  for (let i = 0; i < dim; i++) {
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
      const ai = bitAt(i, focusQubit);
      const aj = bitAt(j, focusQubit);
      red[ai][aj] = cadd(red[ai][aj], rho[i][j]);
    }
  }
  return red;
}

/** Bloch vector (x,y,z) for single-qubit 2×2 density matrix */
export function blochVectorFromRho(rho) {
  const x = cadd(rho[0][1], rho[1][0]).re;
  const y = cadd(cmul(rho[0][1], complex(0, -1)), cmul(rho[1][0], complex(0, 1))).re;
  const z = rho[0][0].re - rho[1][1].re;
  return { x, y, z, purity: purityFromRho(rho) };
}

export function blochVectorForQubit(state, numQubits, focusQubit) {
  const rho = reducedDensityMatrix(state, numQubits, focusQubit);
  return blochVectorFromRho(rho);
}

export function purityFromRho(rho) {
  let sum = 0;
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      for (let k = 0; k < 2; k++) {
        sum += cmul(rho[i][k], rho[k][j]).re;
      }
    }
  }
  return Math.min(1, Math.max(0, sum));
}

/** Pure-state shortcut when numQubits === 1 */
export function blochVectorPure(state) {
  const rho = [
    [cmul(state[0], cconj(state[0])), cmul(state[0], cconj(state[1]))],
    [cmul(state[1], cconj(state[0])), cmul(state[1], cconj(state[1]))],
  ];
  return blochVectorFromRho(rho);
}

export function blochLength(vec) {
  return Math.sqrt(vec.x * vec.x + vec.y * vec.y + vec.z * vec.z);
}

/** Reference poles on Bloch sphere */
export const BLOCH_POLES = {
  '0': { x: 0, y: 0, z: 1, label: '|0⟩' },
  '1': { x: 0, y: 0, z: -1, label: '|1⟩' },
  '+': { x: 1, y: 0, z: 0, label: '|+⟩' },
  '-': { x: -1, y: 0, z: 0, label: '|-⟩' },
  'i': { x: 0, y: 1, z: 0, label: '|i⟩' },
  '-i': { x: 0, y: -1, z: 0, label: '|-i⟩' },
};

/** 3D project unit vector with camera yaw/pitch */
export function project3D(x, y, z, yaw, pitch, scale) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const y1 = y * cp - z1 * sp;
  const z2 = y * sp + z1 * cp;
  const f = 1 / (2.5 + z2);
  return { px: x1 * scale * f, py: -y1 * scale * f, depth: z2 };
}

/** Geodesic arc points between two unit Bloch vectors */
export function blochGeodesic(from, to, segments = 24) {
  const f = normalizeBloch(from);
  const t = normalizeBloch(to);
  let dot = f.x * t.x + f.y * t.y + f.z * t.z;
  dot = Math.max(-1, Math.min(1, dot));
  const omega = Math.acos(dot);
  if (omega < 1e-8) return [f];
  const pts = [];
  for (let s = 0; s <= segments; s++) {
    const u = s / segments;
    const a = Math.sin((1 - u) * omega) / Math.sin(omega);
    const b = Math.sin(u * omega) / Math.sin(omega);
    pts.push({
      x: a * f.x + b * t.x,
      y: a * f.y + b * t.y,
      z: a * f.z + b * t.z,
    });
  }
  return pts;
}

export function normalizeBloch(v) {
  const len = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  if (len < 1e-12) return { x: 0, y: 0, z: 1 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

/** Track bloch before/after single-qubit gate (compare reduced states) */
export function singleQubitGateBlochArc(stateBefore, stateAfter, numQubits, qubit) {
  const b0 = blochVectorForQubit(stateBefore, numQubits, qubit);
  const b1 = blochVectorForQubit(stateAfter, numQubits, qubit);
  const v0 = { x: b0.x, y: b0.y, z: b0.z };
  const v1 = { x: b1.x, y: b1.y, z: b1.z };
  return { from: v0, to: v1, arc: blochGeodesic(v0, v1), purityBefore: b0.purity, purityAfter: b1.purity };
}