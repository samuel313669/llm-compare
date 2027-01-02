import {
  complex,
  cadd,
  cmul,
  cscale,
  cabs2,
  carg,
  cexpI,
  cloneComplex,
  formatComplex,
  C0,
  C1,
  CI,
} from './complex.js';

const SQRT2_INV = Math.SQRT1_2;
export const MAX_QUBITS = 5;

/** @typedef {import('./complex.js').Complex} Complex */

/**
 * @typedef {{
 *   type: string,
 *   q?: number,
 *   target?: number,
 *   control?: number,
 *   control2?: number,
 *   angle?: number,
 *   q1?: number,
 *   q2?: number,
 * }} GateOp
 */

/**
 * @typedef {{
 *   numQubits: number,
 *   columns: GateOp[][],
 * }} QuantumCircuit
 */

export const SINGLE_GATES = ['I', 'H', 'X', 'Y', 'Z', 'S', 'T', 'RX', 'RY', 'RZ'];
export const MULTI_GATES = ['CNOT', 'CZ', 'SWAP', 'TOFFOLI'];
export const PARAM_GATES = ['RX', 'RY', 'RZ'];

export function createCircuit(numQubits = 1) {
  const n = clampQubits(numQubits);
  return { numQubits: n, columns: [] };
}

export function clampQubits(n) {
  return Math.max(1, Math.min(MAX_QUBITS, n | 0));
}

export function emptyState(numQubits) {
  const dim = 1 << clampQubits(numQubits);
  const amplitudes = new Array(dim);
  for (let i = 0; i < dim; i++) amplitudes[i] = cloneComplex(C0);
  amplitudes[0] = cloneComplex(C1);
  return amplitudes;
}

export function cloneState(state) {
  return state.map((c) => cloneComplex(c));
}

export function totalProbability(state) {
  let sum = 0;
  for (const a of state) sum += cabs2(a);
  return sum;
}

export function normalizationError(state) {
  return Math.abs(totalProbability(state) - 1);
}

export function normalizeState(state) {
  const sum = totalProbability(state);
  if (sum < 1e-20) return state.map(() => cloneComplex(C0));
  const inv = 1 / Math.sqrt(sum);
  return state.map((a) => cscale(a, inv));
}

export function bitAt(index, q) {
  return (index >> q) & 1;
}

export function flipBit(index, q) {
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
    [C0, complex(0, -1)],
    [CI, C0],
  ],
  Z: [
    [C1, C0],
    [C0, complex(-1, 0)],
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
  return [
    [cexpI(-theta / 2), cloneComplex(C0)],
    [cloneComplex(C0), cexpI(theta / 2)],
  ];
}

export function gateMatrix(op) {
  const t = op.type;
  if (t === 'RX') return matrixRX(op.angle ?? 0);
  if (t === 'RY') return matrixRY(op.angle ?? 0);
  if (t === 'RZ') return matrixRZ(op.angle ?? 0);
  if (GATE_MATRICES[t]) return GATE_MATRICES[t];
  throw new Error(`Unknown single-qubit gate: ${t}`);
}

export function applySingleQubitGate(state, numQubits, q, matrix) {
  if (q < 0 || q >= numQubits) throw new Error(`Qubit ${q} out of range`);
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
  assertDistinct(control, target, numQubits);
  const dim = 1 << numQubits;
  const next = new Array(dim);
  for (let i = 0; i < dim; i++) {
    const j = bitAt(i, control) === 1 ? flipBit(i, target) : i;
    next[j] = cloneComplex(state[i]);
  }
  return next;
}

export function applyCZ(state, numQubits, control, target) {
  assertDistinct(control, target, numQubits);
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
  assertDistinct(q1, q2, numQubits);
  const dim = 1 << numQubits;
  const next = new Array(dim);
  for (let i = 0; i < dim; i++) {
    next[swapBitsIndex(i, q1, q2)] = cloneComplex(state[i]);
  }
  return next;
}

export function applyToffoli(state, numQubits, c1, c2, target) {
  if (c1 === c2 || c1 === target || c2 === target) {
    throw new Error('Toffoli qubits must be distinct');
  }
  if ([c1, c2, target].some((q) => q < 0 || q >= numQubits)) {
    throw new Error('Toffoli qubit out of range');
  }
  const dim = 1 << numQubits;
  const next = new Array(dim);
  for (let i = 0; i < dim; i++) {
    const j = bitAt(i, c1) === 1 && bitAt(i, c2) === 1 ? flipBit(i, target) : i;
    next[j] = cloneComplex(state[i]);
  }
  return next;
}

function assertDistinct(a, b, numQubits) {
  if (a === b) throw new Error('Control and target must differ');
  if (a < 0 || b < 0 || a >= numQubits || b >= numQubits) {
    throw new Error('Qubit index out of range');
  }
}

export function applyGate(state, numQubits, op) {
  const t = op.type;
  if (SINGLE_GATES.includes(t)) {
    const q = op.q ?? op.target ?? 0;
    return applySingleQubitGate(state, numQubits, q, gateMatrix(op));
  }
  if (t === 'CNOT') return applyCNOT(state, numQubits, op.control ?? 0, op.target ?? 1);
  if (t === 'CZ') return applyCZ(state, numQubits, op.control ?? 0, op.target ?? 1);
  if (t === 'SWAP') return applySWAP(state, numQubits, op.q1 ?? 0, op.q2 ?? 1);
  if (t === 'TOFFOLI' || t === 'CCX') {
    return applyToffoli(state, numQubits, op.control ?? 0, op.control2 ?? 1, op.target ?? 2);
  }
  throw new Error(`Unknown gate: ${t}`);
}

export function gateQubits(g) {
  const list = [];
  if (g.q != null) list.push(g.q);
  if (g.target != null) list.push(g.target);
  if (g.control != null) list.push(g.control);
  if (g.control2 != null) list.push(g.control2);
  if (g.q1 != null) list.push(g.q1);
  if (g.q2 != null) list.push(g.q2);
  return [...new Set(list)];
}

export function occupiedQubits(column, exceptIndex = -1) {
  const set = new Set();
  column.forEach((g, i) => {
    if (i === exceptIndex) return;
    for (const q of gateQubits(g)) set.add(q);
  });
  return set;
}

export function canPlaceGate(circuit, colIndex, gate, replaceIndex = -1) {
  const qs = gateQubits(gate);
  if (qs.some((q) => q < 0 || q >= circuit.numQubits)) return false;
  if (new Set(qs).size !== qs.length) return false;
  const col = circuit.columns[colIndex] ?? [];
  const occ = occupiedQubits(col, replaceIndex);
  return qs.every((q) => !occ.has(q));
}

export function applyColumn(state, numQubits, column) {
  let s = state;
  for (const gate of column) s = applyGate(s, numQubits, gate);
  return normalizeState(s);
}

export function simulateCircuit(circuit, options = {}) {
  const upToColumn = options.upToColumn ?? circuit.columns.length;
  const history = [emptyState(circuit.numQubits)];
  let state = history[0];
  const cols = Math.max(0, Math.min(upToColumn, circuit.columns.length));
  for (let c = 0; c < cols; c++) {
    state = applyColumn(state, circuit.numQubits, circuit.columns[c]);
    history.push(cloneState(state));
  }
  return { state, history, step: cols };
}

export function ensureColumn(circuit, colIndex) {
  while (circuit.columns.length <= colIndex) circuit.columns.push([]);
}

export function placeGate(circuit, colIndex, gate) {
  ensureColumn(circuit, colIndex);
  if (!canPlaceGate(circuit, colIndex, gate)) {
    throw new Error('Gate qubits conflict with existing gates in this column');
  }
  circuit.columns[colIndex].push({ ...gate });
  return circuit.columns[colIndex].length - 1;
}

export function tryPlaceGate(circuit, colIndex, gate) {
  try {
    return placeGate(circuit, colIndex, gate);
  } catch {
    return -1;
  }
}

export function removeGate(circuit, colIndex, gateIndex) {
  if (!circuit.columns[colIndex]) return false;
  if (gateIndex < 0 || gateIndex >= circuit.columns[colIndex].length) return false;
  circuit.columns[colIndex].splice(gateIndex, 1);
  trimEmptyTail(circuit);
  return true;
}

export function replaceGate(circuit, colIndex, gateIndex, gate) {
  if (!circuit.columns[colIndex] || !circuit.columns[colIndex][gateIndex]) return false;
  if (!canPlaceGate(circuit, colIndex, gate, gateIndex)) return false;
  circuit.columns[colIndex][gateIndex] = { ...gate };
  return true;
}

export function moveGate(circuit, fromCol, fromIdx, toCol) {
  const gate = circuit.columns[fromCol]?.[fromIdx];
  if (!gate) return false;
  if (fromCol === toCol) return true;
  ensureColumn(circuit, toCol);
  if (!canPlaceGate(circuit, toCol, gate)) return false;
  circuit.columns[fromCol].splice(fromIdx, 1);
  circuit.columns[toCol].push({ ...gate });
  trimEmptyTail(circuit);
  return true;
}

export function trimEmptyTail(circuit) {
  while (circuit.columns.length && circuit.columns[circuit.columns.length - 1].length === 0) {
    circuit.columns.pop();
  }
}

export function clearCircuit(circuit) {
  circuit.columns = [];
}

export function resizeQubits(circuit, newN) {
  const n = clampQubits(newN);
  circuit.numQubits = n;
  circuit.columns = circuit.columns
    .map((col) => col.filter((g) => gateQubits(g).every((q) => q < n)))
    .filter((col, i, arr) => col.length > 0 || i < arr.length);
  trimEmptyTail(circuit);
  return circuit;
}

export function basisBits(index, numQubits) {
  let s = '';
  for (let q = numQubits - 1; q >= 0; q--) s += bitAt(index, q);
  return s;
}

export function basisLabel(index, numQubits) {
  return `|${basisBits(index, numQubits)}⟩`;
}

export function hammingWeight(index) {
  let w = 0;
  let x = index >>> 0;
  while (x) {
    w += x & 1;
    x >>>= 1;
  }
  return w;
}

export function stateAmplitudeDetails(state, numQubits, threshold = 0) {
  const dim = 1 << numQubits;
  const rows = [];
  for (let i = 0; i < dim; i++) {
    const a = state[i];
    const p = cabs2(a);
    if (p < threshold && cabs(a) < threshold) continue;
    rows.push({
      index: i,
      bits: basisBits(i, numQubits),
      label: basisLabel(i, numQubits),
      amplitude: cloneComplex(a),
      prob: p,
      mag: Math.sqrt(p),
      phase: carg(a),
      formatted: formatComplex(a),
    });
  }
  return rows;
}

function cabs(a) {
  return Math.hypot(a.re, a.im);
}

export function probabilities(state) {
  return state.map((a) => cabs2(a));
}

/** Projective measurement in the computational basis. */
export function measureOnce(state, rng = Math.random) {
  const probs = probabilities(state);
  let r = rng();
  for (let i = 0; i < probs.length; i++) {
    r -= probs[i];
    if (r <= 0) {
      const collapsed = state.map(() => cloneComplex(C0));
      collapsed[i] = cloneComplex(C1);
      return { outcome: i, state: collapsed, prob: probs[i] };
    }
  }
  const last = probs.length - 1;
  const collapsed = state.map(() => cloneComplex(C0));
  collapsed[last] = cloneComplex(C1);
  return { outcome: last, state: collapsed, prob: probs[last] };
}

export function circuitToJSON(circuit) {
  return JSON.stringify(circuit);
}

export function circuitFromJSON(json) {
  const c = JSON.parse(json);
  if (!c.numQubits || !Array.isArray(c.columns)) throw new Error('Invalid circuit JSON');
  return c;
}

export function cloneCircuit(circuit) {
  return {
    numQubits: circuit.numQubits,
    columns: circuit.columns.map((col) => col.map((g) => ({ ...g }))),
  };
}

export function isSingleQubitGate(type) {
  return SINGLE_GATES.includes(type);
}

export function gateLabel(op) {
  if (PARAM_GATES.includes(op.type)) {
    const a = op.angle ?? 0;
    const pi = a / Math.PI;
    let tag;
    if (Math.abs(pi - 0.25) < 1e-6) tag = 'π/4';
    else if (Math.abs(pi - 0.5) < 1e-6) tag = 'π/2';
    else if (Math.abs(pi - 1) < 1e-6) tag = 'π';
    else if (Math.abs(pi + 1) < 1e-6) tag = '-π';
    else tag = a.toFixed(2);
    return `${op.type}(${tag})`;
  }
  if (op.type === 'TOFFOLI') return 'CCX';
  return op.type;
}

export const GATE_INFO = {
  H: { name: 'Hadamard', matrix: '1/√2 · [[1, 1], [1, −1]]', blurb: '将计算基映射到叠加基 |±⟩。' },
  X: { name: 'Pauli-X', matrix: '[[0, 1], [1, 0]]', blurb: '比特翻转，布洛赫球绕 X 轴旋转 π。' },
  Y: { name: 'Pauli-Y', matrix: '[[0, −i], [i, 0]]', blurb: '绕 Y 轴旋转 π，同时翻转比特与相位。' },
  Z: { name: 'Pauli-Z', matrix: '[[1, 0], [0, −1]]', blurb: '相位翻转，|1⟩ 获得 −1 相位。' },
  S: { name: 'Phase S', matrix: '[[1, 0], [0, i]]', blurb: '绕 Z 轴旋转 π/2。' },
  T: { name: 'T 门', matrix: '[[1, 0], [0, e^{iπ/4}]]', blurb: '绕 Z 轴旋转 π/4，引入 π/4 相对相位。' },
  RX: { name: 'RX(θ)', matrix: '[[cos(θ/2), −i sin(θ/2)], [−i sin(θ/2), cos(θ/2)]]', blurb: '绕布洛赫球 X 轴旋转 θ。' },
  RY: { name: 'RY(θ)', matrix: '[[cos(θ/2), −sin(θ/2)], [sin(θ/2), cos(θ/2)]]', blurb: '绕布洛赫球 Y 轴旋转 θ。' },
  RZ: { name: 'RZ(θ)', matrix: '[[e^{−iθ/2}, 0], [0, e^{iθ/2}]]', blurb: '绕布洛赫球 Z 轴旋转 θ。' },
  CNOT: { name: 'CNOT', matrix: '控制-X', blurb: '控制位为 |1⟩ 时翻转目标位，可产生纠缠。' },
  CZ: { name: 'CZ', matrix: '控制-Z', blurb: '仅当两比特均为 |1⟩ 时施加 −1 相位。' },
  SWAP: { name: 'SWAP', matrix: '交换两比特', blurb: '交换两个量子比特的状态。' },
  TOFFOLI: { name: 'Toffoli / CCX', matrix: '双控制-X', blurb: '两个控制位均为 |1⟩ 时翻转目标位。' },
  I: { name: 'Identity', matrix: '[[1, 0], [0, 1]]', blurb: '恒等操作。' },
};

export { formatComplex };
