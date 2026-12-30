import {
  createCircuit,
  placeGate,
  simulateCircuit,
  basisBits,
  bitAt,
} from './engine.js';
import { blochVectorForQubit } from './bloch.js';
import { cabs2 } from './complex.js';

export const PRESET_IDS = ['bell', 'ghz', 'teleport', 'deutsch', 'grover'];

function add(circuit, col, gate) {
  placeGate(circuit, col, gate);
}

export function buildBellPreset() {
  const circuit = createCircuit(2);
  add(circuit, 0, { type: 'H', q: 0 });
  add(circuit, 1, { type: 'CNOT', control: 0, target: 1 });
  return {
    circuit,
    initialStep: 2,
    focusQubit: 0,
    notes: 'H + CNOT 制备贝尔态 (|00⟩+|11⟩)/√2。单比特偏迹为完全混态，布洛赫矢量缩至球心，纯度 1/2。',
  };
}

export function buildGHZPreset() {
  const circuit = createCircuit(3);
  add(circuit, 0, { type: 'H', q: 0 });
  add(circuit, 1, { type: 'CNOT', control: 0, target: 1 });
  add(circuit, 2, { type: 'CNOT', control: 1, target: 2 });
  return {
    circuit,
    initialStep: 3,
    focusQubit: 0,
    notes: '三比特 GHZ 态 (|000⟩+|111⟩)/√2。Q 球上仅南北两极节点发光，任意单比特约化后均为混态。',
  };
}

/** Teleport |+⟩ from q0 to Bob q2 via Bell measurement + coherent Pauli corrections. */
export function buildTeleportPreset() {
  const circuit = createCircuit(3);
  add(circuit, 0, { type: 'H', q: 0 });
  add(circuit, 1, { type: 'H', q: 1 });
  add(circuit, 2, { type: 'CNOT', control: 1, target: 2 });
  add(circuit, 3, { type: 'CNOT', control: 0, target: 1 });
  add(circuit, 4, { type: 'H', q: 0 });
  add(circuit, 5, { type: 'CNOT', control: 1, target: 2 });
  add(circuit, 6, { type: 'CZ', control: 0, target: 2 });
  return {
    circuit,
    initialStep: 7,
    focusQubit: 2,
    notes: '待传态 |+⟩ 在 q0。q1–q2 制备贝尔对后做贝尔基旋转，并以 CNOT/CZ 实现经典修正的相干等价，最终 q2 还原为 |+⟩。',
  };
}

/**
 * Deutsch–Jozsa with 2 input qubits + ancilla.
 * constant: f=0 (identity) or f=1 (X on ancilla)
 * balanced: f(x)=x0  or  f(x)=x0⊕x1
 */
export function buildDeutschPreset(opts = {}) {
  const balanced = Boolean(opts.balanced);
  const variant = opts.variant ?? (balanced ? 'xor' : 'zero');
  const circuit = createCircuit(3);
  add(circuit, 0, { type: 'X', q: 2 });
  add(circuit, 1, { type: 'H', q: 0 });
  add(circuit, 1, { type: 'H', q: 1 });
  add(circuit, 1, { type: 'H', q: 2 });

  if (!balanced) {
    if (variant === 'one') add(circuit, 2, { type: 'X', q: 2 });
    else add(circuit, 2, { type: 'I', q: 0 });
  } else if (variant === 'x0') {
    add(circuit, 2, { type: 'CNOT', control: 0, target: 2 });
  } else {
    add(circuit, 2, { type: 'CNOT', control: 0, target: 2 });
    add(circuit, 3, { type: 'CNOT', control: 1, target: 2 });
  }

  const hCol = balanced && variant !== 'x0' ? 4 : 3;
  add(circuit, hCol, { type: 'H', q: 0 });
  add(circuit, hCol, { type: 'H', q: 1 });

  return {
    circuit,
    initialStep: circuit.columns.length,
    focusQubit: 0,
    balanced,
    variant,
    notes: balanced
      ? '平衡黑盒：干涉后输入寄存器不会落在 |00⟩，一拍即可判定为平衡函数。'
      : '常数黑盒：相位回踢后输入寄存器回到 |00⟩，一拍即可判定为常函数。',
  };
}

function applyPhaseOracle(circuit, startCol, target, n) {
  let col = startCol;
  const zeros = [];
  for (let q = 0; q < n; q++) {
    if (bitAt(target, q) === 0) {
      add(circuit, col, { type: 'X', q });
      zeros.push(q);
    }
  }
  if (zeros.length) col += 1;
  if (n === 2) {
    add(circuit, col, { type: 'CZ', control: 0, target: 1 });
    col += 1;
  } else if (n === 3) {
    add(circuit, col, { type: 'H', q: 2 });
    col += 1;
    add(circuit, col, { type: 'TOFFOLI', control: 0, control2: 1, target: 2 });
    col += 1;
    add(circuit, col, { type: 'H', q: 2 });
    col += 1;
  } else {
    throw new Error('Grover oracle implemented for 2 or 3 qubits');
  }
  if (zeros.length) {
    for (const q of zeros) add(circuit, col, { type: 'X', q });
    col += 1;
  }
  return col;
}

function applyDiffusion(circuit, startCol, n) {
  let col = startCol;
  for (let q = 0; q < n; q++) add(circuit, col, { type: 'H', q });
  col += 1;
  for (let q = 0; q < n; q++) add(circuit, col, { type: 'X', q });
  col += 1;
  if (n === 2) {
    add(circuit, col, { type: 'CZ', control: 0, target: 1 });
    col += 1;
  } else {
    add(circuit, col, { type: 'H', q: 2 });
    col += 1;
    add(circuit, col, { type: 'TOFFOLI', control: 0, control2: 1, target: 2 });
    col += 1;
    add(circuit, col, { type: 'H', q: 2 });
    col += 1;
  }
  for (let q = 0; q < n; q++) add(circuit, col, { type: 'X', q });
  col += 1;
  for (let q = 0; q < n; q++) add(circuit, col, { type: 'H', q });
  col += 1;
  return col;
}

/** Grover search. Default 3 qubits so amplitude can be watched climbing over two iterations. */
export function buildGroverPreset(opts = {}) {
  const n = opts.numQubits === 2 ? 2 : 3;
  const dim = 1 << n;
  const target = Math.max(0, Math.min(dim - 1, opts.target ?? (n === 2 ? 3 : 5)));
  const iterations = opts.iterations ?? (n === 2 ? 1 : 2);
  const circuit = createCircuit(n);
  let col = 0;
  for (let q = 0; q < n; q++) add(circuit, col, { type: 'H', q });
  col += 1;
  for (let k = 0; k < iterations; k++) {
    col = applyPhaseOracle(circuit, col, target, n);
    col = applyDiffusion(circuit, col, n);
  }
  const bits = basisBits(target, n);
  return {
    circuit,
    initialStep: circuit.columns.length,
    focusQubit: 0,
    target,
    numQubits: n,
    iterations,
    notes: `Grover 搜索目标 |${bits}⟩。Oracle 标记相位后经扩散算子放大振幅，可单步观察目标概率上升。`,
  };
}

/** First-screen showcase: 3-qubit entanglement plus phase interference. */
export function defaultDemoCircuit() {
  const circuit = createCircuit(3);
  add(circuit, 0, { type: 'H', q: 0 });
  add(circuit, 0, { type: 'H', q: 1 });
  add(circuit, 1, { type: 'T', q: 0 });
  add(circuit, 1, { type: 'S', q: 1 });
  add(circuit, 1, { type: 'H', q: 2 });
  add(circuit, 2, { type: 'CNOT', control: 0, target: 1 });
  add(circuit, 3, { type: 'CNOT', control: 1, target: 2 });
  add(circuit, 4, { type: 'RZ', q: 2, angle: Math.PI / 3 });
  add(circuit, 5, { type: 'H', q: 0 });
  add(circuit, 5, { type: 'T', q: 1 });
  add(circuit, 6, { type: 'CZ', control: 0, target: 2 });
  return {
    circuit,
    initialStep: 6,
    focusQubit: 0,
    notes: '默认演示：三比特叠加、T/S/RZ 相位与 CNOT 纠缠交织，推进至 H/T 干涉步，布洛赫球上可见旋转轨迹。可拖动时间光标回看每一步。',
  };
}

export const PRESETS = [
  { id: 'bell', name: '贝尔纠缠', description: '两比特最大纠缠与混态收缩', build: buildBellPreset },
  { id: 'ghz', name: 'GHZ 纠缠', description: '三比特全局相关 GHZ 态', build: buildGHZPreset },
  { id: 'teleport', name: '量子隐形传态', description: '贝尔测量与条件修正', build: buildTeleportPreset },
  { id: 'deutsch', name: 'Deutsch–Jozsa', description: '常函数 / 平衡函数一拍区分', build: buildDeutschPreset },
  { id: 'grover', name: 'Grover 搜索', description: 'Oracle 标记与振幅放大', build: buildGroverPreset },
];

export function getPreset(id) {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}

export function loadPreset(id, options = {}) {
  const preset = getPreset(id);
  const built = preset.build(options);
  const sim = simulateCircuit(built.circuit);
  return { ...built, preset, simulation: sim };
}

export function verifyTeleportFidelity(tolerance = 0.08) {
  const { simulation } = loadPreset('teleport');
  const b = blochVectorForQubit(simulation.state, 3, 2);
  return b.x > 1 - tolerance && Math.abs(b.y) < tolerance && Math.abs(b.z) < tolerance && b.purity > 1 - tolerance;
}

function inputRegisterZeroProb(state) {
  // q0,q1 are inputs; success if both are 0, regardless of ancilla q2
  let p = 0;
  for (let i = 0; i < state.length; i++) {
    if (bitAt(i, 0) === 0 && bitAt(i, 1) === 0) p += cabs2(state[i]);
  }
  return p;
}

export function deutschConstantIsZero() {
  const { simulation } = loadPreset('deutsch', { balanced: false });
  return inputRegisterZeroProb(simulation.state) > 0.99;
}

export function deutschBalancedAvoidsZero() {
  const built = buildDeutschPreset({ balanced: true, variant: 'xor' });
  const { state } = simulateCircuit(built.circuit);
  return inputRegisterZeroProb(state) < 0.01;
}

export function groverTargetPeak(opts = {}) {
  const built = buildGroverPreset(opts);
  const { state } = simulateCircuit(built.circuit);
  return cabs2(state[built.target]) > (built.numQubits === 2 ? 0.99 : 0.9);
}

export function groverClimbs(opts = {}) {
  const built = buildGroverPreset({ numQubits: 3, target: 5, ...opts });
  const { history } = simulateCircuit(built.circuit);
  const p0 = cabs2(history[1][built.target]);
  const pEnd = cabs2(history[history.length - 1][built.target]);
  return pEnd > p0 + 0.4;
}
