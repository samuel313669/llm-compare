/** Classic demo circuits for LogicCraft */

export const PRESET_NAMES = {
  gates: '基础门体验',
  halfAdder: '半加器（Half Adder）',
  fullAdder: '全加器（Full Adder）',
  srLatch: 'SR 锁存器记忆单元',
  hex7seg: '4 位二进制译码驱动七段数码管',
};

let _id = 0;
function nid(prefix) {
  _id += 1;
  return `${prefix}_${_id}`;
}

export function resetPresetIds() {
  _id = 0;
}

export function presetGatesDemo() {
  resetPresetIds();
  const s1 = nid('sw');
  const s2 = nid('sw');
  const gAnd = nid('g');
  const gOr = nid('g');
  const gXor = nid('g');
  const l1 = nid('led');
  const l2 = nid('led');
  const l3 = nid('led');
  return {
    name: PRESET_NAMES.gates,
    components: [
      { id: s1, type: 'toggle', state: { value: 0 }, x: 80, y: 120 },
      { id: s2, type: 'toggle', state: { value: 1 }, x: 80, y: 220 },
      { id: gAnd, type: 'and', state: {}, x: 280, y: 80 },
      { id: gOr, type: 'or', state: {}, x: 280, y: 180 },
      { id: gXor, type: 'xor', state: {}, x: 280, y: 280 },
      { id: l1, type: 'led', state: { color: 'green' }, x: 480, y: 80 },
      { id: l2, type: 'led', state: { color: 'amber' }, x: 480, y: 180 },
      { id: l3, type: 'led', state: { color: 'cyan' }, x: 480, y: 280 },
    ],
    wires: [
      { id: 'w1', from: { componentId: s1, pin: 0 }, to: { componentId: gAnd, pin: 0 } },
      { id: 'w2', from: { componentId: s2, pin: 0 }, to: { componentId: gAnd, pin: 1 } },
      { id: 'w3', from: { componentId: s1, pin: 0 }, to: { componentId: gOr, pin: 0 } },
      { id: 'w4', from: { componentId: s2, pin: 0 }, to: { componentId: gOr, pin: 1 } },
      { id: 'w5', from: { componentId: s1, pin: 0 }, to: { componentId: gXor, pin: 0 } },
      { id: 'w6', from: { componentId: s2, pin: 0 }, to: { componentId: gXor, pin: 1 } },
      { id: 'w7', from: { componentId: gAnd, pin: 0 }, to: { componentId: l1, pin: 0 } },
      { id: 'w8', from: { componentId: gOr, pin: 0 }, to: { componentId: l2, pin: 0 } },
      { id: 'w9', from: { componentId: gXor, pin: 0 }, to: { componentId: l3, pin: 0 } },
    ],
  };
}

export function presetHalfAdder() {
  resetPresetIds();
  const a = nid('a');
  const b = nid('b');
  const xor = nid('xor');
  const and = nid('and');
  const sum = nid('sum');
  const carry = nid('carry');
  return {
    name: PRESET_NAMES.halfAdder,
    components: [
      { id: a, type: 'toggle', state: { value: 0 }, x: 60, y: 100 },
      { id: b, type: 'toggle', state: { value: 0 }, x: 60, y: 200 },
      { id: xor, type: 'xor', state: {}, x: 260, y: 90 },
      { id: and, type: 'and', state: {}, x: 260, y: 210 },
      { id: sum, type: 'led', state: { color: 'green' }, x: 480, y: 90 },
      { id: carry, type: 'led', state: { color: 'red' }, x: 480, y: 210 },
    ],
    wires: [
      { id: 'w1', from: { componentId: a, pin: 0 }, to: { componentId: xor, pin: 0 } },
      { id: 'w2', from: { componentId: b, pin: 0 }, to: { componentId: xor, pin: 1 } },
      { id: 'w3', from: { componentId: a, pin: 0 }, to: { componentId: and, pin: 0 } },
      { id: 'w4', from: { componentId: b, pin: 0 }, to: { componentId: and, pin: 1 } },
      { id: 'w5', from: { componentId: xor, pin: 0 }, to: { componentId: sum, pin: 0 } },
      { id: 'w6', from: { componentId: and, pin: 0 }, to: { componentId: carry, pin: 0 } },
    ],
    probes: { inputs: [a, b], outputs: { sum, carry } },
  };
}

export function presetFullAdder() {
  resetPresetIds();
  const a = nid('a');
  const b = nid('b');
  const cin = nid('cin');
  const xor1 = nid('xor');
  const xor2 = nid('xor');
  const and1 = nid('and');
  const and2 = nid('and');
  const or1 = nid('or');
  const sum = nid('sum');
  const cout = nid('cout');
  return {
    name: PRESET_NAMES.fullAdder,
    components: [
      { id: a, type: 'toggle', state: { value: 1 }, x: 40, y: 80 },
      { id: b, type: 'toggle', state: { value: 0 }, x: 40, y: 160 },
      { id: cin, type: 'toggle', state: { value: 1 }, x: 40, y: 240 },
      { id: xor1, type: 'xor', state: {}, x: 220, y: 100 },
      { id: xor2, type: 'xor', state: {}, x: 400, y: 100 },
      { id: and1, type: 'and', state: {}, x: 220, y: 260 },
      { id: and2, type: 'and', state: {}, x: 400, y: 220 },
      { id: or1, type: 'or', state: {}, x: 560, y: 260 },
      { id: sum, type: 'led', state: { color: 'green' }, x: 560, y: 100 },
      { id: cout, type: 'led', state: { color: 'red' }, x: 720, y: 260 },
    ],
    wires: [
      { id: 'w1', from: { componentId: a, pin: 0 }, to: { componentId: xor1, pin: 0 } },
      { id: 'w2', from: { componentId: b, pin: 0 }, to: { componentId: xor1, pin: 1 } },
      { id: 'w3', from: { componentId: xor1, pin: 0 }, to: { componentId: xor2, pin: 0 } },
      { id: 'w4', from: { componentId: cin, pin: 0 }, to: { componentId: xor2, pin: 1 } },
      { id: 'w5', from: { componentId: xor2, pin: 0 }, to: { componentId: sum, pin: 0 } },
      { id: 'w6', from: { componentId: xor1, pin: 0 }, to: { componentId: and2, pin: 0 } },
      { id: 'w7', from: { componentId: cin, pin: 0 }, to: { componentId: and2, pin: 1 } },
      { id: 'w8', from: { componentId: a, pin: 0 }, to: { componentId: and1, pin: 0 } },
      { id: 'w9', from: { componentId: b, pin: 0 }, to: { componentId: and1, pin: 1 } },
      { id: 'w10', from: { componentId: and1, pin: 0 }, to: { componentId: or1, pin: 0 } },
      { id: 'w11', from: { componentId: and2, pin: 0 }, to: { componentId: or1, pin: 1 } },
      { id: 'w12', from: { componentId: or1, pin: 0 }, to: { componentId: cout, pin: 0 } },
    ],
    probes: { inputs: [a, b, cin], outputs: { sum, cout } },
  };
}

export function presetSRLatch() {
  resetPresetIds();
  const s = nid('s');
  const r = nid('r');
  const nor1 = nid('nor');
  const nor2 = nid('nor');
  const q = nid('q');
  const qb = nid('qb');
  return {
    name: PRESET_NAMES.srLatch,
    components: [
      { id: s, type: 'toggle', state: { value: 0 }, x: 80, y: 100 },
      { id: r, type: 'toggle', state: { value: 0 }, x: 80, y: 240 },
      { id: nor1, type: 'nor', state: {}, x: 280, y: 100 },
      { id: nor2, type: 'nor', state: {}, x: 280, y: 240 },
      { id: q, type: 'led', state: { color: 'green' }, x: 500, y: 100 },
      { id: qb, type: 'led', state: { color: 'red' }, x: 500, y: 240 },
    ],
    wires: [
      { id: 'w1', from: { componentId: s, pin: 0 }, to: { componentId: nor1, pin: 0 } },
      { id: 'w2', from: { componentId: nor2, pin: 0 }, to: { componentId: nor1, pin: 1 } },
      { id: 'w3', from: { componentId: r, pin: 0 }, to: { componentId: nor2, pin: 0 } },
      { id: 'w4', from: { componentId: nor1, pin: 0 }, to: { componentId: nor2, pin: 1 } },
      { id: 'w5', from: { componentId: nor1, pin: 0 }, to: { componentId: q, pin: 0 } },
      { id: 'w6', from: { componentId: nor2, pin: 0 }, to: { componentId: qb, pin: 0 } },
    ],
  };
}

export function presetHex7Seg() {
  resetPresetIds();
  const toggles = [];
  for (let i = 0; i < 4; i += 1) {
    toggles.push({
      id: nid('bit'),
      type: 'toggle',
      state: { value: i === 0 ? 1 : 0 },
      x: 80,
      y: 80 + i * 70,
    });
  }
  const seg = nid('seg');
  return {
    name: PRESET_NAMES.hex7seg,
    components: [
      ...toggles,
      { id: seg, type: 'segment7', state: {}, x: 320, y: 140 },
    ],
    wires: toggles.map((t, i) => ({
      id: `w${i}`,
      from: { componentId: t.id, pin: 0 },
      to: { componentId: seg, pin: i },
    })),
  };
}

export function getPreset(key) {
  switch (key) {
    case 'gates': return presetGatesDemo();
    case 'halfAdder': return presetHalfAdder();
    case 'fullAdder': return presetFullAdder();
    case 'srLatch': return presetSRLatch();
    case 'hex7seg': return presetHex7Seg();
    default: return presetFullAdder();
  }
}

export const CHALLENGES = [
  {
    id: 'ch_half_adder',
    title: '搭建半加器',
    description: '用开关 A、B 驱动：和位 = A⊕B，进位 = A·B（可用真值表自动校验）。',
    inputIds: ['a', 'b'],
    expected(circuit, { getLedState, simulateWithInputs, enumerateInputs }) {
      const leds = circuit.components.filter((c) => c.type === 'led');
      if (leds.length < 2) return { ok: false, msg: '需要至少 2 个 LED 作为 Sum 与 Carry' };
      const inputs = circuit.components.filter((c) => c.type === 'toggle');
      if (inputs.length < 2) return { ok: false, msg: '需要 2 个拨动开关' };
      const [ta, tb] = inputs.slice(0, 2).map((c) => c.id);
      const rows = enumerateInputs([ta, tb]);
      const [sumLed, carryLed] = leds.slice(0, 2).map((c) => c.id);
      for (const row of rows) {
        const sim = simulateWithInputs(circuit, row);
        const av = row[ta];
        const bv = row[tb];
        if (getLedState(sim, sumLed) !== (av ^ bv)) {
          return { ok: false, msg: '和位不符合半加器真值表' };
        }
        if (getLedState(sim, carryLed) !== (av & bv)) {
          return { ok: false, msg: '进位不符合半加器真值表' };
        }
      }
      return { ok: true, msg: '半加器通关！' };
    },
  },
  {
    id: 'ch_not_chain',
    title: '奇数次反相',
    description: '单个开关经奇数个 NOT 门应输出取反；偶数个 NOT 应恢复原值。',
    inputIds: ['in'],
    expected(circuit, { setToggleValue, propagate, getLedState, resolveOutputValue }) {
      const sw = circuit.components.find((c) => c.type === 'toggle');
      const led = circuit.components.find((c) => c.type === 'led');
      const nots = circuit.components.filter((c) => c.type === 'not');
      if (!sw || !led || nots.length === 0) return { ok: false, msg: '需要开关、NOT 链与 LED' };
      setToggleValue(circuit, sw.id, 1);
      propagate(circuit);
      const out = getLedState(circuit, led.id);
      const expect = nots.length % 2 === 1 ? 0 : 1;
      if (out !== expect) return { ok: false, msg: `NOT 级数=${nots.length} 时输出应为 ${expect}` };
      return { ok: true, msg: '反相链通关！' };
    },
  },
];