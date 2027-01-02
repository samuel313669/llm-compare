/**
 * LogicCraft simulation kernel — event-stable propagation with iteration cap.
 * Zero external dependencies; usable in Node tests and browser bundle.
 */

export const MAX_PROPAGATION_STEPS = 256;

export const GATE_TYPES = new Set([
  'and', 'or', 'not', 'xor', 'nand', 'nor',
]);

export const COMPONENT_META = {
  toggle: { inputs: 0, outputs: 1 },
  clock: { inputs: 0, outputs: 1 },
  button: { inputs: 0, outputs: 1 },
  and: { inputs: 2, outputs: 1 },
  or: { inputs: 2, outputs: 1 },
  not: { inputs: 1, outputs: 1 },
  xor: { inputs: 2, outputs: 1 },
  nand: { inputs: 2, outputs: 1 },
  nor: { inputs: 2, outputs: 1 },
  led: { inputs: 1, outputs: 0 },
  segment7: { inputs: 4, outputs: 0 },
};

/** @typedef {{ id: string, type: string, state?: Record<string, unknown> }} Component */
/** @typedef {{ id: string, from: { componentId: string, pin: number }, to: { componentId: string, pin: number } }} Wire */

export function createCircuit(components = [], wires = []) {
  return {
    components: components.map((c) => ({ ...c, state: { ...(c.state || {}) } })),
    wires: wires.map((w) => ({ ...w })),
    pinValues: new Map(),
    _stepCount: 0,
    _propagationExhausted: false,
  };
}

export function getMeta(type) {
  const m = COMPONENT_META[type];
  if (!m) throw new Error(`Unknown component type: ${type}`);
  return m;
}

function pinKey(componentId, pin, dir) {
  return `${componentId}:${dir}:${pin}`;
}

function readWireValue(circuit, fromCompId, fromPin) {
  const src = circuit.components.find((c) => c.id === fromCompId);
  if (!src) return 0;
  const meta = getMeta(src.type);
  if (meta.outputs > 0 && meta.inputs === 0) {
    return src.state.value ? 1 : 0;
  }
  const key = pinKey(fromCompId, fromPin, 'out');
  if (!circuit.pinValues.has(key)) return 0;
  return circuit.pinValues.get(key) ? 1 : 0;
}

function readInput(circuit, comp, pin) {
  const wiresIn = circuit.wires.filter(
    (w) => w.to.componentId === comp.id && w.to.pin === pin,
  );
  if (wiresIn.length === 0) return 0;
  let v = 0;
  for (const w of wiresIn) {
    v = v || readWireValue(circuit, w.from.componentId, w.from.pin);
  }
  return v ? 1 : 0;
}

export function resolveOutputValue(circuit, componentId, pin = 0) {
  const comp = circuit.components.find((c) => c.id === componentId);
  if (!comp) return 0;
  const key = pinKey(componentId, pin, 'out');
  if (circuit.pinValues.has(key)) return circuit.pinValues.get(key) ? 1 : 0;
  const meta = getMeta(comp.type);
  if (meta.outputs === 0) return 0;
  if (meta.inputs === 0) return comp.state.value ? 1 : 0;
  propagate(circuit);
  if (circuit.pinValues.has(key)) return circuit.pinValues.get(key) ? 1 : 0;
  return 0;
}

function evaluateComponentOutput(circuit, comp, outPin = 0) {
  const t = comp.type;
  if (t === 'toggle' || t === 'clock' || t === 'button') {
    return comp.state.value ? 1 : 0;
  }
  if (t === 'not') {
    return readInput(circuit, comp, 0) ? 0 : 1;
  }
  const a = readInput(circuit, comp, 0);
  const b = readInput(circuit, comp, 1);
  switch (t) {
    case 'and': return a && b ? 1 : 0;
    case 'or': return a || b ? 1 : 0;
    case 'xor': return a !== b ? 1 : 0;
    case 'nand': return !(a && b) ? 1 : 0;
    case 'nor': return !(a || b) ? 1 : 0;
    default:
      return 0;
  }
}

export function invalidateOutputs(circuit) {
  circuit.pinValues.clear();
}

export function propagate(circuit) {
  invalidateOutputs(circuit);
  circuit._stepCount = 0;
  circuit._propagationExhausted = false;

  const prev = new Map();

  while (circuit._stepCount < MAX_PROPAGATION_STEPS) {
    circuit._stepCount += 1;
    const snapshot = new Map();
    for (const comp of circuit.components) {
      const meta = getMeta(comp.type);
      if (meta.outputs === 0) continue;
      for (let p = 0; p < meta.outputs; p += 1) {
        const key = pinKey(comp.id, p, 'out');
        const val = evaluateComponentOutput(circuit, comp, p);
        snapshot.set(key, val);
      }
    }
    let stable = true;
    for (const [k, v] of snapshot) {
      if (prev.get(k) !== v) stable = false;
    }
    if (stable && prev.size === snapshot.size) break;
    prev.clear();
    for (const [k, v] of snapshot) prev.set(k, v);
    circuit.pinValues = new Map(snapshot);
  }

  if (circuit._stepCount >= MAX_PROPAGATION_STEPS) {
    circuit._propagationExhausted = true;
  } else {
    circuit.pinValues = prev;
  }
  return circuit;
}

export function getInputValue(circuit, componentId, pin = 0) {
  const comp = circuit.components.find((c) => c.id === componentId);
  if (!comp || !getMeta(comp.type).outputs) return readInput(circuit, comp, pin);
  return readInput(circuit, comp, pin);
}

export function getLedState(circuit, componentId) {
  const comp = circuit.components.find((c) => c.id === componentId);
  if (!comp || comp.type !== 'led') return 0;
  return readInput(circuit, comp, 0) ? 1 : 0;
}

const SEGMENT_MAP = {
  0: 0x3f, 1: 0x06, 2: 0x5b, 3: 0x4f, 4: 0x66,
  5: 0x6d, 6: 0x7d, 7: 0x07, 8: 0x7f, 9: 0x6f,
  10: 0x77, 11: 0x7c, 12: 0x39, 13: 0x5e, 14: 0x79, 15: 0x71,
};

export function getSegment7Hex(circuit, componentId) {
  const comp = circuit.components.find((c) => c.id === componentId);
  if (!comp || comp.type !== 'segment7') return 0;
  let n = 0;
  for (let i = 0; i < 4; i += 1) {
    if (readInput(circuit, comp, i)) n |= 1 << i;
  }
  return SEGMENT_MAP[n] ?? 0x00;
}

export function getSegment7Char(circuit, componentId) {
  const comp = circuit.components.find((c) => c.id === componentId);
  if (!comp || comp.type !== 'segment7') return '?';
  let n = 0;
  for (let i = 0; i < 4; i += 1) {
    if (readInput(circuit, comp, i)) n |= 1 << i;
  }
  if (n <= 9) return String(n);
  if (n <= 15) return String.fromCharCode(55 + n);
  return '?';
}

export function setToggleValue(circuit, componentId, value) {
  const comp = circuit.components.find((c) => c.id === componentId);
  if (comp && (comp.type === 'toggle' || comp.type === 'clock' || comp.type === 'button')) {
    comp.state.value = value ? 1 : 0;
  }
  return propagate(circuit);
}

export function tickClock(circuit, componentId) {
  const comp = circuit.components.find((c) => c.id === componentId);
  if (comp?.type === 'clock') {
    comp.state.value = comp.state.value ? 0 : 1;
  }
  return propagate(circuit);
}

/** Validate wire: output → input only; no duplicate same target pin from same source rule is fan-in OR - we allow multiple wires to one input (wired-OR) */
export function canConnect(circuit, fromCompId, fromPin, toCompId, toPin) {
  if (fromCompId === toCompId) return false;
  const fromComp = circuit.components.find((c) => c.id === fromCompId);
  const toComp = circuit.components.find((c) => c.id === toCompId);
  if (!fromComp || !toComp) return false;
  const fromMeta = getMeta(fromComp.type);
  const toMeta = getMeta(toComp.type);
  if (fromPin >= fromMeta.outputs || toPin >= toMeta.inputs) return false;
  if (fromMeta.outputs === 0 || toMeta.inputs === 0) return false;
  const exists = circuit.wires.some(
    (w) =>
      w.from.componentId === fromCompId &&
      w.from.pin === fromPin &&
      w.to.componentId === toCompId &&
      w.to.pin === toPin,
  );
  return !exists;
}

export function addWire(circuit, fromCompId, fromPin, toCompId, toPin, wireId) {
  if (!canConnect(circuit, fromCompId, fromPin, toCompId, toPin)) return null;
  const wire = {
    id: wireId || `w_${circuit.wires.length + 1}`,
    from: { componentId: fromCompId, pin: fromPin },
    to: { componentId: toCompId, pin: toPin },
  };
  circuit.wires.push(wire);
  propagate(circuit);
  return wire;
}

export function circuitToJSON(circuit) {
  return {
    version: 1,
    components: circuit.components.map(({ id, type, state, x, y }) => ({
      id, type, state, x, y,
    })),
    wires: circuit.wires,
  };
}

export function circuitFromJSON(data) {
  const c = createCircuit(data.components || [], data.wires || []);
  propagate(c);
  return c;
}

/** Enumerate all input combinations for challenge verification */
export function enumerateInputs(toggleIds) {
  const n = toggleIds.length;
  const rows = [];
  const total = 1 << n;
  for (let mask = 0; mask < total; mask += 1) {
    const values = {};
    for (let i = 0; i < n; i += 1) {
      values[toggleIds[i]] = (mask >> i) & 1;
    }
    rows.push(values);
  }
  return rows;
}

export function simulateWithInputs(circuit, inputMap) {
  const copy = createCircuit(
    JSON.parse(JSON.stringify(circuit.components)),
    JSON.parse(JSON.stringify(circuit.wires)),
  );
  for (const [id, v] of Object.entries(inputMap)) {
    setToggleValue(copy, id, v);
  }
  propagate(copy);
  return copy;
}