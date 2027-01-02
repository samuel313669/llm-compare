/** Virtual breadboard circuit netlist and DC solver. Pure ES module, zero deps. */

export const COLS = 30;
export const ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
export const MCU_PINS = ['5V', 'GND', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9', 'D10', 'D11', 'D12', 'D13', 'A0', 'A1', 'A2', 'A3'];
export const PWM_PINS = ['D3', 'D5', 'D6', 'D9', 'D10', 'D11'];
export const VF = { red: 1.9, yellow: 2.0, green: 2.1, blue: 3.0 };
export const LED_BARE_OHM = 8;
export const I_MAX = 0.03;

const TOP_ROWS = ['A', 'B', 'C', 'D', 'E'];
const BOT_ROWS = ['F', 'G', 'H', 'I', 'J'];
const RAIL_SIDES = ['top', 'bot'];
const RAIL_POLS = ['+', '-'];

const MCU_DIGITAL = ['D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9', 'D10', 'D11', 'D12', 'D13'];
const MCU_ANALOG = ['A0', 'A1', 'A2', 'A3'];

const LED_VF = VF;
const UNLIMITED_OHMS = LED_BARE_OHM;
const OVERCURRENT_A = I_MAX;
const FULL_BRIGHT_A = 0.02;
const PULLUP_OHMS = 20000;
const SEVEN_VF = 2.0;
const SEVEN_OHMS = 220;
const FAN_MAX_RPM = 4000;
const TEMP_OFFSET_V = 0.5;
const TEMP_V_PER_C = 0.01;

const TYPE_PINS = {
  led: ['A', 'C'],
  resistor: ['1', '2'],
  button: ['1A', '1B', '2A', '2B'],
  pot: ['GND', 'VCC', 'WIPER'],
  sevenseg: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP', 'COM'],
  buzzer: ['1', '2'],
  servo: ['GND', 'VCC', 'SIG'],
  temp: ['GND', 'VCC', 'OUT'],
  ultrasonic: ['VCC', 'TRIG', 'ECHO', 'GND'],
  fan: ['GND', 'VCC', 'PWM'],
};

export class UnionFind {
  constructor() {
    this.parent = new Map();
    this.rank = new Map();
    this.p = this.parent;
    this.r = this.rank;
  }

  add(x) {
    this._ensure(x);
  }

  _ensure(x) {
    if (!this.parent.has(x)) {
      this.parent.set(x, x);
      this.rank.set(x, 0);
    }
  }

  find(x) {
    this._ensure(x);
    let root = this.parent.get(x);
    if (root !== x) {
      root = this.find(root);
      this.parent.set(x, root);
    }
    return root;
  }

  union(a, b) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) return ra;
    const ka = this.rank.get(ra);
    const kb = this.rank.get(rb);
    if (ka < kb) {
      this.parent.set(ra, rb);
      return rb;
    }
    if (ka > kb) {
      this.parent.set(rb, ra);
      return ra;
    }
    this.parent.set(rb, ra);
    this.rank.set(ra, ka + 1);
    return ra;
  }

  connected(a, b) {
    return this.find(a) === this.find(b);
  }

  groups() {
    const map = new Map();
    for (const node of this.parent.keys()) {
      const root = this.find(node);
      let list = map.get(root);
      if (!list) {
        list = [];
        map.set(root, list);
      }
      list.push(node);
    }
    return map;
  }
}

export function holeId(col, row) {
  return `bb:${col}:${row}`;
}

export function railId(side, pol, col) {
  return `rail:${side}:${pol}:${col}`;
}

export function mcuId(pin) {
  return `mcu:${pin}`;
}

export function compId(id, pin) {
  return `comp:${id}:${pin}`;
}

export function compPinId(id, pin) {
  return compId(id, pin);
}

export function parseNode(id) {
  if (typeof id !== 'string' || id.length === 0) return null;
  if (id.startsWith('bb:')) {
    const parts = id.split(':');
    if (parts.length !== 3) return null;
    const col = Number(parts[1]);
    const row = parts[2];
    if (!Number.isInteger(col) || !ROWS.includes(row)) return null;
    return { kind: 'bb', col, row, id };
  }
  if (id.startsWith('rail:')) {
    const parts = id.split(':');
    if (parts.length !== 4) return null;
    const side = parts[1];
    const pol = parts[2];
    const col = Number(parts[3]);
    if (!RAIL_SIDES.includes(side) || !RAIL_POLS.includes(pol) || !Number.isInteger(col)) return null;
    return { kind: 'rail', side, pol, col, id };
  }
  if (id.startsWith('mcu:')) {
    const pin = id.slice(4);
    if (!pin) return null;
    return { kind: 'mcu', pin, id };
  }
  if (id.startsWith('comp:')) {
    const rest = id.slice(5);
    const cut = rest.lastIndexOf(':');
    if (cut <= 0 || cut === rest.length - 1) return null;
    return { kind: 'comp', id: rest.slice(0, cut), pin: rest.slice(cut + 1), nodeId: id };
  }
  return { kind: 'unknown', id };
}

export function breadboardInternalUnions(uf) {
  for (let col = 1; col <= COLS; col++) {
    for (let i = 1; i < TOP_ROWS.length; i++) {
      uf.union(holeId(col, TOP_ROWS[0]), holeId(col, TOP_ROWS[i]));
    }
    for (let i = 1; i < BOT_ROWS.length; i++) {
      uf.union(holeId(col, BOT_ROWS[0]), holeId(col, BOT_ROWS[i]));
    }
  }
  for (const side of RAIL_SIDES) {
    for (const pol of RAIL_POLS) {
      const head = railId(side, pol, 1);
      uf.find(head);
      for (let col = 2; col <= COLS; col++) uf.union(head, railId(side, pol, col));
    }
  }
  for (const pin of MCU_PINS) uf.find(mcuId(pin));
}

export function equipotentialNodes(uf, nodeId) {
  if (!uf || nodeId == null) return [];
  const root = uf.find(nodeId);
  const keys = uf.parent ? uf.parent.keys() : uf.p.keys();
  const out = [];
  for (const node of keys) {
    if (uf.find(node) === root) out.push(node);
  }
  out.sort();
  return out;
}

function defaultMcuPins() {
  const pins = {
    '5V': { mode: 'POWER', v: 5 },
    GND: { mode: 'GND', v: 0 },
  };
  for (const pin of MCU_DIGITAL) pins[pin] = { mode: 'INPUT', value: 0, pwm: 0 };
  for (const pin of MCU_ANALOG) pins[pin] = { mode: 'INPUT', value: 0, analog: 0 };
  return pins;
}

function normalizeState(raw) {
  const state = raw && typeof raw === 'object' ? raw : {};
  const mcuIn = state.mcu && typeof state.mcu === 'object' ? state.mcu : {};
  const pinSrc = mcuIn.pins || state.mcuPins || {};
  const pins = defaultMcuPins();
  for (const [name, spec] of Object.entries(pinSrc)) {
    pins[name] = { ...(pins[name] || {}), ...(spec || {}) };
  }
  return {
    powerOn: !!state.powerOn,
    mcuTripped: !!state.mcuTripped,
    wires: Array.isArray(state.wires) ? state.wires : [],
    components: Array.isArray(state.components) ? state.components : [],
    mcu: { ...mcuIn, pins },
    buttonsPressed:
      state.buttonsPressed && typeof state.buttonsPressed === 'object' ? state.buttonsPressed : {},
    extras: state.extras && typeof state.extras === 'object' ? state.extras : {},
  };
}

function pinNamesOf(comp) {
  const names = new Set(TYPE_PINS[comp.type] || []);
  if (comp.pins && typeof comp.pins === 'object') {
    for (const name of Object.keys(comp.pins)) names.add(name);
  }
  if (comp.snap && typeof comp.snap === 'object') {
    for (const name of Object.keys(comp.snap)) names.add(name);
  }
  return [...names];
}

function snapOf(comp, pin) {
  if (comp.pins && comp.pins[pin]) return comp.pins[pin];
  if (comp.snap && comp.snap[pin]) return comp.snap[pin];
  return null;
}

function isPressed(state, comp) {
  if (state.buttonsPressed && state.buttonsPressed[comp.id]) return true;
  if (comp.pressed) return true;
  if (comp.props && (comp.props.pressed || comp.props.down)) return true;
  return false;
}

function registerBoard(uf) {
  for (let col = 1; col <= COLS; col++) {
    for (const row of ROWS) uf.find(holeId(col, row));
    for (const side of RAIL_SIDES) {
      for (const pol of RAIL_POLS) uf.find(railId(side, pol, col));
    }
  }
  for (const pin of MCU_PINS) uf.find(mcuId(pin));
}

export function buildNetlist(state) {
  const st = normalizeState(state);
  const uf = new UnionFind();
  registerBoard(uf);
  breadboardInternalUnions(uf);

  for (const pin of Object.keys(st.mcu.pins)) uf.find(mcuId(pin));

  for (const wire of st.wires) {
    if (!wire || !wire.a || !wire.b) continue;
    uf.union(wire.a, wire.b);
  }

  for (const comp of st.components) {
    if (!comp || !comp.id) continue;
    for (const pin of pinNamesOf(comp)) {
      const cid = compId(comp.id, pin);
      uf.find(cid);
      const snap = snapOf(comp, pin);
      if (snap) uf.union(cid, snap);
    }
    if (comp.type === 'button') {
      uf.union(compId(comp.id, '1A'), compId(comp.id, '1B'));
      uf.union(compId(comp.id, '2A'), compId(comp.id, '2B'));
      if (isPressed(st, comp)) uf.union(compId(comp.id, '1A'), compId(comp.id, '2A'));
    }
  }
  return uf;
}

export function createCircuit(state) {
  const src = state && typeof state === 'object' ? state : {};
  const uf = buildNetlist(src);
  return { state: src, uf, simMillis: 0, lastSolve: null };
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function asNum(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function netOf(uf, node) {
  return uf.find(node);
}

function pinNet(uf, comp, pin) {
  return netOf(uf, compId(comp.id, pin));
}

function pinSpec(state, pin) {
  return (state.mcu.pins && state.mcu.pins[pin]) || { mode: 'INPUT', value: 0, pwm: 0 };
}

function emptyDrive() {
  return {
    strong5: false,
    strong0: false,
    pwm: null,
    analog: null,
    pullup: false,
  };
}

function collectDrivers(state, uf, powered) {
  const drivers = new Map();
  const bag = (net) => {
    let d = drivers.get(net);
    if (!d) {
      d = emptyDrive();
      drivers.set(net, d);
    }
    return d;
  };

  for (const node of uf.parent.keys()) bag(netOf(uf, node));

  bag(netOf(uf, mcuId('GND'))).strong0 = true;
  if (powered) bag(netOf(uf, mcuId('5V'))).strong5 = true;
  if (!powered) return drivers;

  for (const pin of [...MCU_DIGITAL, ...MCU_ANALOG]) {
    const spec = pinSpec(state, pin);
    const mode = spec.mode || 'INPUT';
    const d = bag(netOf(uf, mcuId(pin)));
    if (mode === 'OUTPUT') {
      if (MCU_ANALOG.includes(pin) && spec.analog != null && spec.value == null) {
        d.analog = clamp(asNum(spec.analog, 0), 0, 1023) / 1023 * 5;
      } else if (spec.value === 1 || spec.value === true) {
        d.strong5 = true;
      } else {
        d.strong0 = true;
      }
    } else if (mode === 'PWM') {
      const duty = clamp(asNum(spec.pwm, spec.value ? 255 : 0), 0, 255);
      d.pwm = d.pwm == null ? duty : Math.max(d.pwm, duty);
    } else if (mode === 'INPUT_PULLUP') {
      d.pullup = true;
    }
  }
  return drivers;
}

function addEdge(graph, a, b, ohms, meta) {
  if (!a || !b || a === b) return;
  const r = Math.max(1e-9, ohms);
  if (!graph.has(a)) graph.set(a, []);
  if (!graph.has(b)) graph.set(b, []);
  graph.get(a).push({ to: b, ohms: r, meta });
  graph.get(b).push({ to: a, ohms: r, meta });
}

function resistorGraph(state, uf) {
  const graph = new Map();
  for (const comp of state.components) {
    if (!comp || comp.type !== 'resistor') continue;
    const n1 = pinNet(uf, comp, '1');
    const n2 = pinNet(uf, comp, '2');
    const ohms = asNum(comp.props && comp.props.ohms, 220);
    addEdge(graph, n1, n2, ohms, { type: 'resistor', id: comp.id });
  }
  return collapseParallel(graph);
}

function collapseParallel(graph) {
  const out = new Map();
  for (const [from, edges] of graph.entries()) {
    const byTo = new Map();
    for (const e of edges) {
      const prev = byTo.get(e.to);
      if (!prev) byTo.set(e.to, { to: e.to, ohms: e.ohms, meta: e.meta });
      else byTo.set(e.to, { to: e.to, ohms: 1 / (1 / prev.ohms + 1 / e.ohms), meta: prev.meta });
    }
    out.set(from, [...byTo.values()]);
  }
  return out;
}

function minResistanceToSet(graph, start, targets) {
  if (!start) return null;
  if (targets.has(start)) return { ohms: 0, target: start };
  const dist = new Map([[start, 0]]);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => dist.get(a) - dist.get(b));
    const node = queue.shift();
    const d = dist.get(node);
    if (targets.has(node)) return { ohms: d, target: node };
    for (const e of graph.get(node) || []) {
      const nd = d + e.ohms;
      if (!dist.has(e.to) || nd < dist.get(e.to)) {
        dist.set(e.to, nd);
        queue.push(e.to);
      }
    }
  }
  return null;
}

function detectShort(uf) {
  const n5 = netOf(uf, mcuId('5V'));
  const nG = netOf(uf, mcuId('GND'));
  if (n5 === nG) return true;

  const plus = [
    netOf(uf, railId('top', '+', 1)),
    netOf(uf, railId('bot', '+', 1)),
  ];
  const minus = [
    netOf(uf, railId('top', '-', 1)),
    netOf(uf, railId('bot', '-', 1)),
  ];
  for (const p of plus) {
    for (const m of minus) {
      if (p === m && (p === n5 || uf.connected(p, mcuId('5V')))) return true;
    }
  }
  return false;
}

function assignBaseVoltages(drivers, powered) {
  const netVoltage = new Map();
  const netPwm = new Map();
  for (const [net, d] of drivers.entries()) {
    let v = null;
    let pwm = 0;
    if (d.strong5 && d.strong0) {
      v = 0;
    } else if (d.strong0) {
      v = 0;
    } else if (d.strong5) {
      v = 5;
    } else if (d.pwm != null) {
      pwm = d.pwm;
      v = 5 * (d.pwm / 255);
    } else if (d.analog != null) {
      v = d.analog;
    } else if (d.pullup && powered) {
      v = 5;
    }
    netVoltage.set(net, v);
    netPwm.set(net, pwm);
  }
  return { netVoltage, netPwm };
}

function isFixedNet(drivers, net) {
  const d = drivers.get(net);
  return !!(d && (d.strong0 || d.strong5 || d.pwm != null || d.analog != null));
}

function propagateResistors(graph, netVoltage, drivers) {
  const unknown = [];
  for (const net of netVoltage.keys()) {
    if (!isFixedNet(drivers, net)) unknown.push(net);
  }
  for (let iter = 0; iter < 40; iter++) {
    for (const net of unknown) {
      const edges = graph.get(net) || [];
      let gSum = 0;
      let vg = 0;
      for (const e of edges) {
        const nv = netVoltage.get(e.to);
        if (nv == null) continue;
        const g = 1 / e.ohms;
        gSum += g;
        vg += g * nv;
      }
      const d = drivers.get(net);
      if (d && d.pullup) {
        gSum += 1 / PULLUP_OHMS;
        vg += 5 / PULLUP_OHMS;
      }
      if (gSum > 0) netVoltage.set(net, vg / gSum);
    }
  }
}

function applyAnalogSources(state, uf, netVoltage, powered) {
  if (!powered) return;
  const extras = state.extras || {};
  for (const comp of state.components) {
    if (!comp) continue;
    if (comp.type === 'pot') {
      const nG = pinNet(uf, comp, 'GND');
      const nV = pinNet(uf, comp, 'VCC');
      const nW = pinNet(uf, comp, 'WIPER');
      const vg = netVoltage.get(nG);
      const vv = netVoltage.get(nV);
      if (vg == null || vv == null || Math.abs(vv - vg) < 0.3) continue;
      let w = extras.potWiper && extras.potWiper[comp.id];
      if (w == null) w = comp.props && comp.props.wiper;
      w = clamp(asNum(w, 0.5), 0, 1);
      const vw = vg + (vv - vg) * w;
      const existing = netVoltage.get(nW);
      const hardRail = existing != null && (Math.abs(existing - 0) < 0.05 || Math.abs(existing - 5) < 0.05);
      if (!hardRail) netVoltage.set(nW, vw);
    }
    if (comp.type === 'temp') {
      const nG = pinNet(uf, comp, 'GND');
      const nV = pinNet(uf, comp, 'VCC');
      const nO = pinNet(uf, comp, 'OUT');
      const vg = netVoltage.get(nG);
      const vv = netVoltage.get(nV);
      if (vg == null || vv == null || vv - vg < 3) continue;
      let t = extras.temperatureC;
      if (t == null) t = comp.props && comp.props.temperatureC;
      t = asNum(t, 25);
      const vout = vg + TEMP_OFFSET_V + TEMP_V_PER_C * t;
      const existing = netVoltage.get(nO);
      const hardRail = existing != null && (Math.abs(existing - 0) < 0.05 || Math.abs(existing - 5) < 0.05);
      if (!hardRail) netVoltage.set(nO, vout);
    }
  }
}

function highNetsOf(drivers) {
  const high = new Set();
  for (const [net, d] of drivers.entries()) {
    if (d.strong5 || (d.pwm != null && d.pwm > 0) || (d.analog != null && d.analog >= 2.4)) {
      high.add(net);
    }
  }
  return high;
}

function lowNetsOf(drivers) {
  const low = new Set();
  for (const [net, d] of drivers.entries()) {
    if (d.strong0 || (d.analog != null && d.analog <= 0.4)) low.add(net);
  }
  return low;
}

function solveLedLike({
  anodeNet,
  cathodeNet,
  vf,
  extraR,
  graph,
  highNets,
  lowNets,
  netVoltage,
  blown,
}) {
  const va = netVoltage.get(anodeNet);
  const vc = netVoltage.get(cathodeNet);
  const dark = {
    on: false,
    brightness: 0,
    current: 0,
    reverse: false,
    overcurrent: false,
    va,
    vc,
    rTotal: extraR || UNLIMITED_OHMS,
  };
  if (blown) return dark;

  const anodeHigh = minResistanceToSet(graph, anodeNet, highNets);
  const cathodeLow = minResistanceToSet(graph, cathodeNet, lowNets);
  const cathodeHigh = minResistanceToSet(graph, cathodeNet, highNets);
  const anodeLow = minResistanceToSet(graph, anodeNet, lowNets);

  const reverseByVolt = va != null && vc != null && vc - va > 0.5 && vc >= 2.0;
  const reverseByPath = !!(cathodeHigh && anodeLow) && !(anodeHigh && cathodeLow && (va == null || vc == null || va >= vc));
  if (reverseByVolt || reverseByPath) {
    return { ...dark, reverse: true };
  }

  if (!anodeHigh || !cathodeLow) return dark;

  const rAnode = anodeHigh.ohms;
  const rCath = cathodeLow.ohms;
  let rTotal = rAnode + rCath + (extraR || 0);
  if (rAnode === 0 && rCath === 0 && !(extraR > 0)) rTotal = UNLIMITED_OHMS;
  if (rTotal <= 0) rTotal = UNLIMITED_OHMS;

  let vDrive = 5;
  const dv = netVoltage.get(anodeHigh.target);
  if (dv != null) vDrive = dv;
  else if (va != null) vDrive = va;

  let vReturn = 0;
  const rv = netVoltage.get(cathodeLow.target);
  if (rv != null) vReturn = rv;
  else if (vc != null) vReturn = vc;

  const vDrop = vDrive - vReturn;
  const current = vDrop > vf ? (vDrop - vf) / rTotal : 0;
  const brightness = current <= 0 ? 0 : clamp(current / FULL_BRIGHT_A, 0, 1);
  const on = current > 0.0005;
  let vaOut = va;
  let vcOut = vc;
  if (on) {
    vcOut = vReturn + current * rCath;
    vaOut = vcOut + vf;
  }
  return {
    on,
    brightness,
    current,
    reverse: false,
    overcurrent: current > OVERCURRENT_A,
    va: vaOut,
    vc: vcOut,
    rTotal,
  };
}

function pairPowered(netVoltage, nVcc, nGnd) {
  const vv = netVoltage.get(nVcc);
  const vg = netVoltage.get(nGnd);
  return vv != null && vg != null && vv - vg >= 3;
}

function dutyOf(netPwm, netVoltage, net) {
  const pwm = netPwm.get(net) || 0;
  if (pwm > 0) return pwm;
  const v = netVoltage.get(net);
  if (v == null) return 0;
  return clamp(Math.round((v / 5) * 255), 0, 255);
}

function solveLoads(state, uf, graph, drivers, netVoltage, netPwm, powered, simMillis) {
  const extras = state.extras || {};
  const highNets = highNetsOf(drivers);
  const lowNets = lowNetsOf(drivers);
  const faults = [];
  const solved = {};
  const overlays = [];

  for (const comp of state.components) {
    if (!comp || !comp.id) continue;
    const props = comp.props || {};
    const info = { id: comp.id, type: comp.type };

    if (comp.type === 'led') {
      const anodeNet = pinNet(uf, comp, 'A');
      const cathodeNet = pinNet(uf, comp, 'C');
      const vf = LED_VF[props.color] || LED_VF.red;
      const led = solveLedLike({
        anodeNet,
        cathodeNet,
        vf,
        extraR: 0,
        graph,
        highNets,
        lowNets,
        netVoltage,
        blown: !!props.blown,
      });
      info.color = props.color || 'red';
      info.blown = !!props.blown;
      info.brightness = powered ? led.brightness : 0;
      info.current = powered ? led.current : 0;
      info.on = !!(powered && led.on);
      info.vf = vf;
      if (powered && led.reverse) {
        faults.push({ type: 'reverse', componentId: comp.id, message: '极性反接' });
        info.brightness = 0;
        info.current = 0;
        info.on = false;
      } else if (powered && led.overcurrent && !props.blown) {
        faults.push({
          type: 'overcurrent',
          componentId: comp.id,
          message: '电流过大，请串联 220Ω 限流电阻',
        });
      }
      if (powered && led.on && !led.reverse) {
        overlays.push({
          anodeNet,
          cathodeNet,
          va: led.va,
          vc: led.vc,
          current: led.current,
        });
      }
    } else if (comp.type === 'resistor') {
      const n1 = pinNet(uf, comp, '1');
      const n2 = pinNet(uf, comp, '2');
      const ohms = asNum(props.ohms, 220);
      const v1 = netVoltage.get(n1);
      const v2 = netVoltage.get(n2);
      info.ohms = ohms;
      info.current = v1 != null && v2 != null && ohms > 0 ? (v1 - v2) / ohms : 0;
    } else if (comp.type === 'button') {
      info.pressed = isPressed(state, comp);
      info.debounce = !!props.debounce;
    } else if (comp.type === 'pot') {
      let w = extras.potWiper && extras.potWiper[comp.id];
      if (w == null) w = props.wiper;
      info.wiper = clamp(asNum(w, 0.5), 0, 1);
      info.voltage = netVoltage.get(pinNet(uf, comp, 'WIPER'));
    } else if (comp.type === 'sevenseg') {
      const comNet = pinNet(uf, comp, 'COM');
      const segments = {};
      let any = false;
      for (const seg of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP']) {
        const aNet = pinNet(uf, comp, seg);
        const led = solveLedLike({
          anodeNet: aNet,
          cathodeNet: comNet,
          vf: SEVEN_VF,
          extraR: SEVEN_OHMS,
          graph,
          highNets,
          lowNets,
          netVoltage,
          blown: false,
        });
        const on = !!(powered && led.on && !led.reverse);
        segments[seg] = on;
        if (on) {
          any = true;
          overlays.push({ anodeNet: aNet, cathodeNet: comNet, va: led.va, vc: led.vc, current: led.current });
        }
      }
      info.segments = segments;
      info.on = any;
    } else if (comp.type === 'buzzer') {
      const n1 = pinNet(uf, comp, '1');
      const n2 = pinNet(uf, comp, '2');
      const v1 = netVoltage.get(n1);
      const v2 = netVoltage.get(n2);
      const p1 = netPwm.get(n1) || 0;
      const p2 = netPwm.get(n2) || 0;
      const pwm = Math.max(p1, p2);
      const dv = v1 != null && v2 != null ? Math.abs(v1 - v2) : 0;
      const tone = asNum(props.toneHz, asNum(extras.toneHz, 0));
      info.active = !!(powered && (pwm > 0 || tone > 0) && (dv > 0.3 || pwm > 0));
      info.on = info.active;
      info.pwm = pwm;
      info.toneHz = info.active ? (tone || 880) : 0;
    } else if (comp.type === 'servo') {
      const nV = pinNet(uf, comp, 'VCC');
      const nG = pinNet(uf, comp, 'GND');
      const nS = pinNet(uf, comp, 'SIG');
      const on = powered && pairPowered(netVoltage, nV, nG);
      let angle = props.angle;
      if (angle == null && extras.servoAngle && extras.servoAngle[comp.id] != null) {
        angle = extras.servoAngle[comp.id];
      }
      if (angle == null) {
        const duty = dutyOf(netPwm, netVoltage, nS);
        angle = duty > 0 ? (duty / 255) * 180 : 90;
      }
      info.powered = on;
      info.angle = clamp(asNum(angle, 90), 0, 180);
      info.sig = netVoltage.get(nS);
    } else if (comp.type === 'temp') {
      let t = extras.temperatureC;
      if (t == null) t = props.temperatureC;
      t = asNum(t, 25);
      const on = powered && pairPowered(netVoltage, pinNet(uf, comp, 'VCC'), pinNet(uf, comp, 'GND'));
      info.temperatureC = t;
      info.powered = on;
      info.voltage = on ? TEMP_OFFSET_V + TEMP_V_PER_C * t : netVoltage.get(pinNet(uf, comp, 'OUT')) ?? null;
      info.volts = info.voltage;
    } else if (comp.type === 'ultrasonic') {
      let dist = extras.baffleCm;
      if (dist == null) dist = props.distanceCm;
      dist = clamp(asNum(dist, 100), 2, 400);
      const on = powered && pairPowered(netVoltage, pinNet(uf, comp, 'VCC'), pinNet(uf, comp, 'GND'));
      const trigV = netVoltage.get(pinNet(uf, comp, 'TRIG'));
      const trigHigh = trigV != null && trigV >= 2.4;
      const echoUs = dist * 58;
      info.distanceCm = dist;
      info.powered = on;
      info.trig = trigHigh;
      info.echoUs = echoUs;
      info.echo = !!(on && trigHigh);
      const echoNet = pinNet(uf, comp, 'ECHO');
      if (on && trigHigh) netVoltage.set(echoNet, 5);
      else if (on && netVoltage.get(echoNet) == null) netVoltage.set(echoNet, 0);
      void simMillis;
    } else if (comp.type === 'fan') {
      const nV = pinNet(uf, comp, 'VCC');
      const nG = pinNet(uf, comp, 'GND');
      const nP = pinNet(uf, comp, 'PWM');
      const on = powered && pairPowered(netVoltage, nV, nG);
      let duty = netPwm.get(nP) || 0;
      if (duty <= 0) duty = dutyOf(netPwm, netVoltage, nP);
      info.powered = on;
      info.duty = on ? duty : 0;
      info.rpm = on ? (duty / 255) * FAN_MAX_RPM : 0;
      info.on = info.rpm > 0;
    }

    solved[comp.id] = info;
  }

  for (const ov of overlays) {
    if (ov.va != null) netVoltage.set(ov.anodeNet, ov.va);
    if (ov.vc != null) netVoltage.set(ov.cathodeNet, ov.vc);
  }

  return { faults, solved, overlays };
}

function fillProbes(uf, netVoltage, netPwm, overlays, state) {
  const nodeVoltage = {};
  const nodeCurrent = {};
  const nodePwm = {};
  const netCurrent = new Map();

  for (const ov of overlays) {
    netCurrent.set(ov.anodeNet, (netCurrent.get(ov.anodeNet) || 0) + ov.current);
    netCurrent.set(ov.cathodeNet, (netCurrent.get(ov.cathodeNet) || 0) + ov.current);
  }

  for (const comp of state.components) {
    if (!comp || comp.type !== 'resistor') continue;
    const n1 = pinNet(uf, comp, '1');
    const n2 = pinNet(uf, comp, '2');
    const ohms = asNum(comp.props && comp.props.ohms, 220);
    const v1 = netVoltage.get(n1);
    const v2 = netVoltage.get(n2);
    if (v1 == null || v2 == null || ohms <= 0) continue;
    const i = Math.abs((v1 - v2) / ohms);
    netCurrent.set(n1, Math.max(netCurrent.get(n1) || 0, i));
    netCurrent.set(n2, Math.max(netCurrent.get(n2) || 0, i));
  }

  for (const node of uf.parent.keys()) {
    const net = netOf(uf, node);
    const v = netVoltage.has(net) ? netVoltage.get(net) : null;
    nodeVoltage[node] = v == null ? null : v;
    nodeCurrent[node] = netCurrent.get(net) || 0;
    nodePwm[node] = netPwm.get(net) || 0;
  }
  return { nodeVoltage, nodeCurrent, nodePwm };
}

function listNets(uf, netVoltage, netPwm) {
  const nets = [];
  for (const [root, nodes] of uf.groups().entries()) {
    nets.push({
      id: root,
      nodes: nodes.slice().sort(),
      voltage: netVoltage.has(root) ? netVoltage.get(root) : null,
      pwm: netPwm.get(root) || 0,
    });
  }
  return nets;
}

function digitalAnalogReads(state, uf, netVoltage) {
  const digitalReads = {};
  const analogReads = {};
  for (const pin of [...MCU_DIGITAL, ...MCU_ANALOG]) {
    const net = netOf(uf, mcuId(pin));
    let v = netVoltage.get(net);
    const spec = pinSpec(state, pin);
    if (v == null && spec.mode === 'INPUT_PULLUP') v = 5;
    if (v == null) v = 0;
    digitalReads[pin] = v >= 2.5 ? 1 : 0;
    analogReads[pin] = clamp(Math.round((v / 5) * 1023), 0, 1023);
  }
  return { digitalReads, analogReads };
}

export function solveCircuit(circuit, simMillis = 0) {
  const raw = circuit && circuit.state ? circuit.state : circuit;
  const state = normalizeState(raw);
  const uf = buildNetlist(raw);
  if (circuit && typeof circuit === 'object') {
    circuit.uf = uf;
    circuit.simMillis = simMillis;
  }

  const shortCircuit = detectShort(uf);
  const mcuTripped = !!(state.mcuTripped || (shortCircuit && state.powerOn));
  const powered = !!state.powerOn && !mcuTripped && !shortCircuit;

  const drivers = collectDrivers(state, uf, powered);
  if (shortCircuit) {
    const nShort = netOf(uf, mcuId('5V'));
    const d = drivers.get(nShort) || emptyDrive();
    d.strong0 = true;
    d.strong5 = false;
    drivers.set(nShort, d);
  }

  const graph = resistorGraph(state, uf);
  if (powered) {
    const n5 = netOf(uf, mcuId('5V'));
    for (const pin of MCU_DIGITAL) {
      if ((pinSpec(state, pin).mode || 'INPUT') === 'INPUT_PULLUP') {
        addEdge(graph, netOf(uf, mcuId(pin)), n5, PULLUP_OHMS, { type: 'pullup', pin });
      }
    }
  }

  const { netVoltage, netPwm } = assignBaseVoltages(drivers, powered);
  propagateResistors(graph, netVoltage, drivers);
  applyAnalogSources(state, uf, netVoltage, powered);
  propagateResistors(graph, netVoltage, drivers);

  const { faults, solved, overlays } = solveLoads(
    state,
    uf,
    graph,
    drivers,
    netVoltage,
    netPwm,
    powered,
    simMillis,
  );

  if (shortCircuit) {
    faults.unshift({
      type: 'short',
      componentId: null,
      message: '短路：5V 与 GND 直连，MCU 过流保护',
    });
  }

  const probes = fillProbes(uf, netVoltage, netPwm, overlays, state);
  const reads = digitalAnalogReads(state, uf, netVoltage);
  const result = {
    nets: listNets(uf, netVoltage, netPwm),
    nodeVoltage: probes.nodeVoltage,
    nodeCurrent: probes.nodeCurrent,
    nodePwm: probes.nodePwm,
    faults,
    components: solved,
    shortCircuit,
    mcuTripped,
    uf,
    digitalReads: reads.digitalReads,
    analogReads: reads.analogReads,
    simMillis: simMillis || 0,
  };
  if (circuit && typeof circuit === 'object') circuit.lastSolve = result;
  return result;
}

export function readDigital(result, pin) {
  return result && result.digitalReads && result.digitalReads[pin] ? 1 : 0;
}

export function readAnalog(result, pin) {
  if (!result || !result.analogReads) return 0;
  return result.analogReads[pin] || 0;
}
