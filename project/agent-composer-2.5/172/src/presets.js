import { createCircuit, placeGate, simulateCircuit } from './engine.js';
import { blochVectorForQubit } from './bloch.js';

/**
 * @typedef {{
 *   id: string,
 *   name: string,
 *   description: string,
 *   build: (opts?: object) => { circuit: import('./engine.js').QuantumCircuit, initialStep?: number, focusQubit?: number, notes?: string },
 * }} PresetDef
 */

export const PRESET_IDS = ['bell', 'ghz', 'teleport', 'deutsch', 'grover'];

export function buildBellPreset() {
  const circuit = createCircuit(2);
  placeGate(circuit, 0, { type: 'H', q: 0 });
  placeGate(circuit, 1, { type: 'CNOT', control: 0, target: 1 });
  return {
    circuit,
    initialStep: 2,
    focusQubit: 0,
    notes: 'Hadamard + CNOT 制备 (|00⟩+|11⟩)/√2；单比特偏迹为完全混合态。',
  };
}

export function buildGHZPreset() {
  const circuit = createCircuit(3);
  placeGate(circuit, 0, { type: 'H', q: 0 });
  placeGate(circuit, 1, { type: 'CNOT', control: 0, target: 1 });
  placeGate(circuit, 2, { type: 'CNOT', control: 0, target: 2 });
  return {
    circuit,
    initialStep: 3,
    focusQubit: 0,
    notes: '三比特 GHZ：|000⟩+|111⟩ 全局纠缠。',
  };
}

/** Quantum teleportation through Bell measurement + corrections (circuit form) */
export function buildTeleportPreset() {
  const circuit = createCircuit(3);
  // q0 message (|+⟩), q1-q2 EPR pair
  placeGate(circuit, 0, { type: 'H', q: 0 });
  placeGate(circuit, 1, { type: 'H', q: 1 });
  placeGate(circuit, 2, { type: 'CNOT', control: 1, target: 2 });
  // Bell measure on q0,q1 -> CNOT + H on message+alice
  placeGate(circuit, 3, { type: 'CNOT', control: 0, target: 1 });
  placeGate(circuit, 4, { type: 'H', q: 0 });
  // classical Pauli feed-forward onto Bob q2
  placeGate(circuit, 5, { type: 'CNOT', control: 1, target: 2 });
  placeGate(circuit, 6, { type: 'CZ', control: 0, target: 2 });
  return {
    circuit,
    initialStep: 7,
    focusQubit: 2,
    notes: '待传态 |+⟩ 经纠缠与条件修正后落在 Bob 的 q2。',
  };
}

/** 2-qubit Deutsch–Jozsa: constant f (all 0) vs balanced f */
export function buildDeutschPreset(opts = {}) {
  const balanced = typeof opts === 'boolean' ? opts : opts.balanced ?? false;
  const circuit = createCircuit(2);
  placeGate(circuit, 0, { type: 'X', q: 1 });
  placeGate(circuit, 1, { type: 'H', q: 0 });
  placeGate(circuit, 1, { type: 'H', q: 1 });
  placeGate(
    circuit,
    2,
    balanced
      ? { type: 'CNOT', control: 0, target: 1 }
      : { type: 'I', q: 0 },
  );
  placeGate(circuit, 3, { type: 'H', q: 0 });
  return {
    circuit,
    initialStep: 4,
    focusQubit: 0,
    balanced,
    notes: balanced
      ? '平衡黑盒：输出 |1⟩ 概率≈1。'
      : '常数黑盒：输出回到 |0⟩。',
  };
}

/** 2-qubit Grover search for |11⟩ */
export function buildGroverPreset(_opts = {}) {
  const target = 3;
  const circuit = createCircuit(2);
  placeGate(circuit, 0, { type: 'H', q: 0 });
  placeGate(circuit, 0, { type: 'H', q: 1 });
  // Oracle: flip phase of |11⟩
  placeGate(circuit, 1, { type: 'CZ', control: 0, target: 1 });
  // Diffusion
  placeGate(circuit, 3, { type: 'H', q: 0 });
  placeGate(circuit, 3, { type: 'H', q: 1 });
  placeGate(circuit, 4, { type: 'X', q: 0 });
  placeGate(circuit, 4, { type: 'X', q: 1 });
  placeGate(circuit, 5, { type: 'CZ', control: 0, target: 1 });
  placeGate(circuit, 6, { type: 'X', q: 0 });
  placeGate(circuit, 6, { type: 'X', q: 1 });
  placeGate(circuit, 7, { type: 'H', q: 0 });
  placeGate(circuit, 7, { type: 'H', q: 1 });
  return {
    circuit,
    initialStep: 8,
    focusQubit: 0,
    target,
    notes: `振幅放大后目标基态 |${target.toString(2).padStart(2, '0')}⟩ 概率显著提高。`,
  };
}

export const PRESETS = [
  { id: 'bell', name: 'Bell 纠缠', description: '最大两比特纠缠与混态收缩', build: buildBellPreset },
  { id: 'ghz', name: 'GHZ 纠缠', description: '三比特全局 GHZ 态', build: buildGHZPreset },
  { id: 'teleport', name: '量子隐形传态', description: 'Bell 测量 + 经典修正', build: buildTeleportPreset },
  { id: 'deutsch', name: 'Deutsch–Jozsa', description: '常数 / 平衡黑盒一拍区分', build: buildDeutschPreset },
  { id: 'grover', name: 'Grover 搜索', description: 'Oracle + 扩散振幅放大', build: buildGroverPreset },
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

/** Verify teleport restores |+⟩ on Bob (q2) */
export function verifyTeleportFidelity(tolerance = 0.08) {
  const { simulation } = loadPreset('teleport');
  const b = blochVectorForQubit(simulation.state, 3, 2);
  return b.x > 1 - tolerance && Math.abs(b.z) < tolerance;
}

function marginalQubitZero(state, qubit) {
  let p = 0;
  for (let i = 0; i < state.length; i++) {
    if (((i >> qubit) & 1) === 0) {
      const a = state[i];
      p += a.re * a.re + a.im * a.im;
    }
  }
  return p;
}

export function deutschConstantIsZero() {
  const { simulation } = loadPreset('deutsch', { balanced: false });
  return marginalQubitZero(simulation.state, 0) > 0.99;
}

export function deutschBalancedPeaksOne() {
  const built = buildDeutschPreset({ balanced: true });
  const { state } = simulateCircuit(built.circuit);
  return marginalQubitZero(state, 0) < 0.01;
}

export function groverTargetPeak() {
  const built = buildGroverPreset();
  const { state } = simulateCircuit(built.circuit);
  const p11 = state[3].re * state[3].re + state[3].im * state[3].im;
  return p11 > 0.9;
}

/** Demo showcase circuit on load: Bell at full depth */
export function defaultDemoCircuit() {
  return buildBellPreset();
}