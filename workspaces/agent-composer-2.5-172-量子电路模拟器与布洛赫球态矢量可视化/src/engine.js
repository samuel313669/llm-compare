import {
  complex,
  cadd,
  cmul,
  cscale,
  cabs2,
  carg,
  cexpI,
  C0,
  C1,
  CI,
  formatComplex,
} from './complex.js';

const SQRT2_INV = 1 / Math.sqrt(2);
const MAX_QUBITS = 5;

/** @typedef {import('./complex.js').Complex} Complex */

/** @typedef {{ type: string, q?: number, target?: number, control?: number, control2?: number, angle?: number, q1?: number, q2?: number }} GateOp */

/**
 * @typedef {{
 *   numQubits: number,
 *   columns: GateOp[][],
 * }} QuantumCircuit
 */

export function createCircuit(numQubits = 1) {
  const n = Math.max(1, Math.min(MAX_QUBITS, numQubits | 0));
  return { numQubits: n, columns: [] };
}

export function emptyState(numQubits) {
  const dim = 1 << numQubits;
  const amplitudes = new Array(dim);
  for (let i = 0; i < dim; i++) amplitudes[i] = C0;
  amplitudes[0] = C1;
  return amplitudes;
}

export function cloneState(state) {
  return state.map((c) => complex(c.re, c.im));
}

export function normalizationError(state) {
  let sum = 0;
  for (const a of state) sum += cabs2(a);
  return Math.abs(sum - 1);
}

export function normalizeState(state) {
  let sum = 0;
  for (const a of state) sum += cabs2(a);
  if (sum < 1e-20) return state.map(() => C0);
  const inv = 1 / Math.sqrt(sum);
  return state.map((a) => cscale(a, inv));
}

function bitAt(index, q) {
  return (index >> q) & 1;
}

function flipBit(index, q) {
  return index ^ (1 << q);
}

const GATE_MATRICES = {
  I: [
    [C1, C0],
    [C0, C1],
  ],
  X: [
    [C0, C1],
    [C1, C0],
  ],
  Y: [
    [C0, cscale(CI, -1)],
    [CI, C0],
  ],
  Z: [
    [C1, C0],
    [C0, cscale(C1, -1)],
  ],
  H: [
    [complex(SQRT2_INV, 0), complex(SQRT2_INV, 0)],
    [complex(SQRT2_INV, 0), complex(-SQRT2_INV, 0)],
  ],
  S: [
    [C1, C0],
    [C0, CI],
  ],
  T: [
    [C1, C0],
    [C0, cexpI(Math.PI / 4)],
  ],
};

export function matrixRX(theta) {
  const c = Math.cos(theta / 2);
  const s = Math.sin(theta / 2);
  return [
    [complex(c, 0), complex(0, -s)],
    [complex(0, -s), complex(c, 0)],
  ];
}

export function matrixRY(theta) {
  const c = Math.cos(theta / 2);
  const s = Math.sin(theta / 2);
  return [
    [complex(c, 0), complex(-s, 0)],
    [complex(s, 0), complex(c, 0)],
  ];
}

export function matrixRZ(theta) {
  const e0 = cexpI(-theta / 2);
  const e1 = cexpI(theta / 2);
  return [
    [e0, C0],
    [C0, e1],
  ];
}

function gateMatrix(op) {
  const t = op.type;
  if (t === 'RX') return matrixRX(op.angle ?? 0);
  if (t === 'RY') return matrixRY(op.angle ?? 0);
  if (t === 'RZ') return matrixRZ(op.angle ?? 0);
  if (GATE_MATRICES[t]) return GATE_MATRICES[t];
  return GATE_MATRICES.I;
}

export function applySingleQubitGate(state, numQubits, q, matrix) {
  const dim = 1 << numQubits;
  const next = new Array(dim);
  const stride = 1 << q;
  for (let block = 0; block < dim; block += stride * 2) {
    for (let off = 0; off < stride; off++) {
      const i0 = block + off;
      const i1 = i0 + stride;
      const a0 = state[i0];
      const a1 = state[i1];
      next[i0] = cadd(cmul(matrix[0][0], a0), cmul(matrix[0][1], a1));
      next[i1] = cadd(cmul(matrix[1][0], a0), cmul(matrix[1][1], a1));
    }
  }
  return next;
}

export function applyCNOT(state, numQubits, control, target) {
  const dim = 1 << numQubits;
  const next = new Array(dim);
  for (let i = 0; i < dim; i++) {
    const j = bitAt(i, control) === 1 ? flipBit(i, target) : i;
    next[j] = state[i];
  }
  return next;
}

export function applyCZ(state, numQubits, control, target) {
  const dim = 1 << numQubits;
  const next = cloneState(state);
  for (let i = 0; i < dim; i++) {
    if (bitAt(i, control) === 1 && bitAt(i, target) === 1) {
      next[i] = cscale(state[i], -1);
    }
  }
  return next;
}

function swapBitsIndex(i, q1, q2) {
  if (q1 === q2) return i;
  const b1 = bitAt(i, q1);
  const b2 = bitAt(i, q2);
  if (b1 === b2) return i;
  return flipBit(flipBit(i, q1), q2);
}

export function applySWAP(state, numQubits, q1, q2) {
  const dim = 1 << numQubits;
  const next = new Array(dim);
  for (let i = 0; i < dim; i++) {
    next[swapBitsIndex(i, q1, q2)] = state[i];
  }
  return next;
}

export function applyToffoli(state, numQubits, c1, c2, target) {
  const dim = 1 << numQubits;
  const next = new Array(dim);
  for (let i = 0; i < dim; i++) {
    const j =
      bitAt(i, c1) === 1 && bitAt(i, c2) === 1 ? flipBit(i, target) : i;
    next[j] = state[i];
  }
  return next;
}

export function applyGate(state, numQubits, op) {
  const t = op.type;
  if (['I', 'H', 'X', 'Y', 'Z', 'S', 'T', 'RX', 'RY', 'RZ'].includes(t)) {
    const q = op.q ?? op.target ?? 0;
    return applySingleQubitGate(state, numQubits, q, gateMatrix(op));
  }
  if (t === 'CNOT') return applyCNOT(state, numQubits, op.control ?? 0, op.target ?? 1);
  if (t === 'CZ') return applyCZ(state, numQubits, op.control ?? 0, op.target ?? 1);
  if (t === 'SWAP') return applySWAP(state, numQubits, op.q1 ?? 0, op.q2 ?? 1);
  if (t === 'TOFFOLI' || t === 'CCX') {
    return applyToffoli(state, numQubits, op.control ?? 0, op.control2 ?? 1, op.target ?? 2);
  }
  return cloneState(state);
}

export function applyColumn(state, numQubits, column) {
  let s = state;
  for (const gate of column) s = applyGate(s, numQubits, gate);
  return normalizeState(s);
}

export function simulateCircuit(circuit, options = {}) {
  const { upToColumn = circuit.columns.length } = options;
  const history = [emptyState(circuit.numQubits)];
  let state = history[0];
  const cols = Math.min(upToColumn, circuit.columns.length);
  for (let c = 0; c < cols; c++) {
    state = applyColumn(state, circuit.numQubits, circuit.columns[c]);
    history.push(cloneState(state));
  }
  return { state, history, step: cols };
}

export function addColumn(circuit) {
  circuit.columns.push([]);
  return circuit.columns.length - 1;
}

export function placeGate(circuit, colIndex, gate) {
  while (circuit.columns.length <= colIndex) circuit.columns.push([]);
  circuit.columns[colIndex].push(gate);
}

export function removeGate(circuit, colIndex, gateIndex) {
  if (!circuit.columns[colIndex]) return;
  circuit.columns[colIndex].splice(gateIndex, 1);
}

export function clearCircuit(circuit) {
  circuit.columns = [];
}

export function resizeQubits(circuit, newN) {
  const n = Math.max(1, Math.min(MAX_QUBITS, newN | 0));
  circuit.numQubits = n;
  circuit.columns = circuit.columns
    .map((col) =>
      col.filter((g) => {
        const qs = gateQubits(g);
        return qs.every((q) => q < n);
      }),
    )
  return circuit;
}

function gateQubits(g) {
  const list = [];
  if (g.q != null) list.push(g.q);
  if (g.target != null) list.push(g.target);
  if (g.control != null) list.push(g.control);
  if (g.control2 != null) list.push(g.control2);
  if (g.q1 != null) list.push(g.q1);
  if (g.q2 != null) list.push(g.q2);
  return list;
}

export function basisLabel(index, numQubits) {
  const bits = [];
  for (let q = numQubits - 1; q >= 0; q--) bits.push(bitAt(index, q));
  return `|${bits.join('')}⟩`;
}

export function hammingWeight(index) {
  let w = 0;
  let x = index;
  while (x) {
    w += x & 1;
    x >>= 1;
  }
  return w;
}

export function stateAmplitudeDetails(state, numQubits, threshold = 1e-12) {
  const dim = 1 << numQubits;
  const rows = [];
  for (let i = 0; i < dim; i++) {
    const a = state[i];
    const p = cabs2(a);
    if (p < threshold && cabs2(a) < threshold) continue;
    rows.push({
      index: i,
      label: basisLabel(i, numQubits),
      amplitude: complex(a.re, a.im),
      prob: p,
      phase: carg(a),
      formatted: formatComplex(a),
    });
  }
  rows.sort((a, b) => b.prob - a.prob);
  return rows;
}

export function probabilities(state) {
  return state.map((a) => cabs2(a));
}

/** Single-shot projective measurement in computational basis */
export function measureOnce(state, rng = Math.random) {
  const probs = probabilities(state);
  let r = rng();
  for (let i = 0; i < probs.length; i++) {
    r -= probs[i];
    if (r <= 0) {
      const collapsed = state.map(() => C0);
      collapsed[i] = C1;
      return { outcome: i, state: collapsed, prob: probs[i] };
    }
  }
  const last = probs.length - 1;
  const collapsed = state.map(() => C0);
  collapsed[last] = C1;
  return { outcome: last, state: collapsed, prob: probs[last] };
}

export function circuitToJSON(circuit) {
  return JSON.stringify(circuit);
}

export function circuitFromJSON(json) {
  const c = JSON.parse(json);
  if (!c.numQubits || !c.columns) throw new Error('Invalid circuit JSON');
  return c;
}

export const GATE_INFO = {
  H: { name: 'Hadamard', matrix: '[[1,1],[1,-1]]/√2' },
  X: { name: 'Pauli-X', matrix: '[[0,1],[1,0]]' },
  Y: { name: 'Pauli-Y', matrix: '[[0,-i],[i,0]]' },
  Z: { name: 'Pauli-Z', matrix: '[[1,0],[0,-1]]' },
  S: { name: 'Phase S', matrix: '[[1,0],[0,i]]' },
  T: { name: 'T gate', matrix: '[[1,0],[0,e^{iπ/4}]]' },
  RX: { name: 'Rotate X', matrix: 'RX(θ)' },
  RY: { name: 'Rotate Y', matrix: 'RY(θ)' },
  RZ: { name: 'Rotate Z', matrix: 'RZ(θ)' },
  CNOT: { name: 'CNOT', matrix: 'controlled-X' },
  CZ: { name: 'CZ', matrix: 'controlled-Z' },
  SWAP: { name: 'SWAP', matrix: 'swap qubits' },
  TOFFOLI: { name: 'Toffoli', matrix: 'CCX' },
};

export { MAX_QUBITS, formatComplex };