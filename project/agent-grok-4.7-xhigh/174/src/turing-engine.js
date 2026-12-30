/**
 * Turing-machine kernel: bidirectional infinite tape, 5-tuple steps, snapshots.
 * UMD: Node module.exports and browser root.TuringCore
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.TuringCore = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STATUS = {
    RUNNING: 'RUNNING',
    ACCEPT: 'ACCEPT',
    REJECT: 'REJECT',
    HALT: 'HALT',
    NO_RULE: 'NO_RULE',
    MAX_STEPS: 'MAX_STEPS'
  };

  var DEFAULT_BLANK = '_';
  var DEFAULT_MAX_STEPS = 100000;

  function isHaltedStatus(status) {
    return status !== STATUS.RUNNING;
  }

  function isIndexKey(key) {
    return /^-?\d+$/.test(String(key));
  }

  function attachTapeString(tape) {
    if (!tape || typeof tape !== 'object') return tape;
    if (typeof tape.toString === 'function' && tape.toString !== Object.prototype.toString && tape.toString !== Map.prototype.toString) {
      return tape;
    }
    try {
      Object.defineProperty(tape, 'toString', {
        configurable: true,
        enumerable: false,
        writable: true,
        value: function () {
          return tapeToString(this, this.blank);
        }
      });
    } catch (err) {
      tape.toString = function () {
        return tapeToString(this, this.blank);
      };
    }
    return tape;
  }

  function createTape(input, blank) {
    blank = blank == null ? DEFAULT_BLANK : String(blank);
    var tape = {};
    var text = input == null ? '' : String(input);
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (ch !== blank) tape[i] = ch;
    }
    tape.blank = blank;
    try {
      Object.defineProperty(tape, 'blank', {
        configurable: true,
        enumerable: false,
        writable: true,
        value: blank
      });
    } catch (err2) {
      tape.blank = blank;
    }
    return attachTapeString(tape);
  }

  function tapeBlank(tape, blank) {
    if (blank != null) return String(blank);
    if (tape && tape.blank != null) return String(tape.blank);
    return DEFAULT_BLANK;
  }

  function readRaw(tape, index) {
    if (!tape) return undefined;
    if (typeof Map !== 'undefined' && tape instanceof Map) {
      if (tape.has(index)) return tape.get(index);
      if (tape.has(String(index))) return tape.get(String(index));
      return undefined;
    }
    if (tape.cells) {
      return readRaw(tape.cells, index);
    }
    if (Object.prototype.hasOwnProperty.call(tape, index)) return tape[index];
    var key = String(index);
    if (Object.prototype.hasOwnProperty.call(tape, key)) return tape[key];
    return undefined;
  }

  function writeRaw(tape, index, symbol, blank) {
    var key = String(index);
    var isBlank = symbol == null || symbol === blank;
    if (typeof Map !== 'undefined' && tape instanceof Map) {
      if (isBlank) {
        tape.delete(index);
        tape.delete(key);
      } else {
        tape.set(index, symbol);
      }
      return;
    }
    if (tape.cells) {
      writeRaw(tape.cells, index, symbol, blank);
      return;
    }
    if (isBlank) {
      delete tape[index];
      delete tape[key];
    } else {
      tape[key] = symbol;
    }
  }

  function readCell(tape, index, blank) {
    var b = tapeBlank(tape, blank);
    var v = readRaw(tape, index);
    if (v == null || v === '') return b;
    return v;
  }

  function writeCell(tape, index, symbol, blank) {
    writeRaw(tape, index, symbol, tapeBlank(tape, blank));
  }

  function forEachCell(tape, fn) {
    if (!tape) return;
    if (typeof Map !== 'undefined' && tape instanceof Map) {
      tape.forEach(function (sym, key) {
        if (isIndexKey(key)) fn(Number(key), sym);
      });
      return;
    }
    var src = tape.cells ? tape.cells : tape;
    if (typeof Map !== 'undefined' && src instanceof Map) {
      forEachCell(src, fn);
      return;
    }
    var keys = Object.keys(src);
    for (var i = 0; i < keys.length; i++) {
      if (!isIndexKey(keys[i])) continue;
      fn(Number(keys[i]), src[keys[i]]);
    }
  }

  function cloneTape(tape) {
    var blank = tapeBlank(tape);
    var out = createTape('', blank);
    forEachCell(tape, function (idx, sym) {
      if (sym != null && sym !== blank) writeRaw(out, idx, sym, blank);
    });
    return out;
  }

  function nonBlankBounds(tape, blank) {
    var b = tapeBlank(tape, blank);
    var min = Infinity;
    var max = -Infinity;
    forEachCell(tape, function (idx, sym) {
      if (sym == null || sym === b) return;
      if (idx < min) min = idx;
      if (idx > max) max = idx;
    });
    if (min === Infinity) return null;
    return { min: min, max: max };
  }

  function tapeToString(tape, blank) {
    var b = tapeBlank(tape, blank);
    var bounds = nonBlankBounds(tape, b);
    if (!bounds) return '';
    var out = '';
    for (var i = bounds.min; i <= bounds.max; i++) {
      out += readCell(tape, i, b);
    }
    return out;
  }

  function tapeWindow(tape, head, radius, blank) {
    var b = tapeBlank(tape, blank);
    var r = radius == null ? 8 : Math.max(0, radius | 0);
    var h = head | 0;
    var min = h - r;
    var max = h + r;
    var cells = [];
    for (var i = min; i <= max; i++) {
      cells.push({
        index: i,
        symbol: readCell(tape, i, b),
        isHead: i === h
      });
    }
    return { cells: cells, min: min, max: max };
  }

  function expandTapeView(tape, head, radius, blank) {
    return tapeWindow(tape, head, radius, blank);
  }

  function countSymbol(tape, symbol) {
    var n = 0;
    var want = String(symbol);
    forEachCell(tape, function (_idx, sym) {
      if (String(sym) === want) n++;
    });
    return n;
  }

  function cloneMachine(machine) {
    if (!machine) return null;
    return {
      name: machine.name || '',
      blank: machine.blank == null ? DEFAULT_BLANK : machine.blank,
      states: (machine.states || []).map(function (s) {
        return {
          id: s.id,
          label: s.label != null ? s.label : s.id,
          accept: !!s.accept,
          reject: !!s.reject,
          halt: !!s.halt
        };
      }),
      start: machine.start,
      accept: (machine.accept || []).slice(),
      reject: (machine.reject || []).slice(),
      halt: (machine.halt || []).slice(),
      alphabet: (machine.alphabet || []).slice(),
      tapeAlphabet: (machine.tapeAlphabet || []).slice(),
      rules: (machine.rules || []).map(function (r, i) {
        return {
          id: r.id != null ? r.id : 'r' + i,
          state: r.state,
          read: r.read,
          write: r.write,
          move: r.move,
          next: r.next
        };
      }),
      input: machine.input == null ? '' : String(machine.input),
      maxSteps: machine.maxSteps == null ? DEFAULT_MAX_STEPS : machine.maxSteps
    };
  }

  function unwrapMachine(preset) {
    if (!preset) return cloneMachine({});
    if (preset.data && (preset.data.rules || preset.data.start)) {
      var m = cloneMachine(preset.data);
      if (!m.name && preset.name) m.name = preset.name;
      if ((m.input == null || m.input === '') && preset.defaultInput != null) {
        m.input = String(preset.defaultInput);
      }
      if (preset.data.maxSteps == null && preset.maxSteps != null) {
        m.maxSteps = preset.maxSteps;
      }
      return m;
    }
    return cloneMachine(preset);
  }

  function listHas(list, id) {
    if (!list) return false;
    for (var i = 0; i < list.length; i++) {
      if (list[i] === id) return true;
    }
    return false;
  }

  function findState(machine, id) {
    var states = machine && machine.states ? machine.states : [];
    for (var i = 0; i < states.length; i++) {
      if (states[i].id === id) return states[i];
    }
    return null;
  }

  function terminalKind(machine, stateId) {
    if (!machine) return null;
    if (listHas(machine.accept, stateId)) return STATUS.ACCEPT;
    if (listHas(machine.reject, stateId)) return STATUS.REJECT;
    if (listHas(machine.halt, stateId)) return STATUS.HALT;
    var st = findState(machine, stateId);
    if (st) {
      if (st.accept) return STATUS.ACCEPT;
      if (st.reject) return STATUS.REJECT;
      if (st.halt) return STATUS.HALT;
    }
    return null;
  }

  function matchRuleIndex(machine, state, read) {
    var rules = machine && machine.rules ? machine.rules : [];
    var s = String(state);
    var r = String(read);
    for (var i = 0; i < rules.length; i++) {
      var rule = rules[i];
      if (String(rule.state) === s && String(rule.read) === r) return i;
    }
    return -1;
  }

  function findRule(machine, state, read) {
    var idx = matchRuleIndex(machine, state, read);
    if (idx < 0) return null;
    return machine.rules[idx];
  }

  function cloneState(machineState) {
    if (!machineState) return null;
    return {
      machine: machineState.machine,
      tape: cloneTape(machineState.tape),
      head: machineState.head,
      state: machineState.state,
      step: machineState.step,
      status: machineState.status,
      lastRule: machineState.lastRule
        ? {
            id: machineState.lastRule.id,
            state: machineState.lastRule.state,
            read: machineState.lastRule.read,
            write: machineState.lastRule.write,
            move: machineState.lastRule.move,
            next: machineState.lastRule.next
          }
        : null,
      lastRuleIndex: machineState.lastRuleIndex,
      ruleIndex: machineState.ruleIndex,
      lastRead: machineState.lastRead,
      lastWrite: machineState.lastWrite,
      lastMove: machineState.lastMove,
      noRule: !!machineState.noRule,
      maxSteps: machineState.maxSteps
    };
  }

  function snapshot(machineState) {
    return cloneState(machineState);
  }

  function applyTerminalIfNeeded(ms) {
    var kind = terminalKind(ms.machine, ms.state);
    if (kind) {
      ms.status = kind;
      return true;
    }
    return false;
  }

  function loadMachine(preset, inputOverride) {
    var machine = unwrapMachine(preset);
    var input;
    if (inputOverride !== undefined) {
      input = inputOverride == null ? '' : String(inputOverride);
    } else if (preset && preset.defaultInput != null && preset.data) {
      input = String(preset.defaultInput);
    } else {
      input = machine.input == null ? '' : String(machine.input);
    }
    machine.input = input;
    var maxSteps = machine.maxSteps == null ? DEFAULT_MAX_STEPS : machine.maxSteps;
    var ms = {
      machine: machine,
      tape: createTape(input, machine.blank),
      head: 0,
      state: machine.start,
      step: 0,
      status: STATUS.RUNNING,
      lastRule: null,
      lastRuleIndex: -1,
      ruleIndex: -1,
      lastRead: null,
      lastWrite: null,
      lastMove: null,
      noRule: false,
      maxSteps: maxSteps
    };
    applyTerminalIfNeeded(ms);
    if (ms.status === STATUS.RUNNING && ms.step >= maxSteps) {
      ms.status = STATUS.MAX_STEPS;
    }
    return ms;
  }

  function step(machineState) {
    var ms = cloneState(machineState);
    if (!ms) return ms;
    if (ms.status !== STATUS.RUNNING) return ms;

    if (applyTerminalIfNeeded(ms)) return ms;

    var maxSteps = ms.maxSteps == null
      ? (ms.machine && ms.machine.maxSteps != null ? ms.machine.maxSteps : DEFAULT_MAX_STEPS)
      : ms.maxSteps;
    if (ms.step >= maxSteps) {
      ms.status = STATUS.MAX_STEPS;
      return ms;
    }

    var blank = ms.machine && ms.machine.blank != null ? ms.machine.blank : DEFAULT_BLANK;
    var read = readCell(ms.tape, ms.head, blank);
    var ruleIndex = matchRuleIndex(ms.machine, ms.state, read);
    ms.lastRead = read;

    if (ruleIndex < 0) {
      ms.status = STATUS.REJECT;
      ms.noRule = true;
      ms.lastRule = null;
      ms.lastRuleIndex = -1;
      ms.ruleIndex = -1;
      ms.lastWrite = null;
      ms.lastMove = null;
      return ms;
    }

    var rule = ms.machine.rules[ruleIndex];
    var write = rule.write == null ? read : rule.write;
    writeCell(ms.tape, ms.head, write, blank);

    var move = rule.move;
    if (move === 'L') ms.head -= 1;
    else if (move === 'R') ms.head += 1;

    ms.state = rule.next;
    ms.step += 1;
    ms.lastRule = {
      id: rule.id,
      state: rule.state,
      read: rule.read,
      write: rule.write,
      move: rule.move,
      next: rule.next
    };
    ms.lastRuleIndex = ruleIndex;
    ms.ruleIndex = ruleIndex;
    ms.lastWrite = write;
    ms.lastMove = move;
    ms.noRule = false;

    if (!applyTerminalIfNeeded(ms) && ms.step >= maxSteps) {
      ms.status = STATUS.MAX_STEPS;
    }
    return ms;
  }

  function simulate(machine, input, maxSteps) {
    var preset = machine;
    var loaded;
    if (machine && machine.machine && machine.tape && machine.state != null && machine.status) {
      loaded = cloneState(machine);
    } else {
      loaded = loadMachine(preset, input);
    }
    if (maxSteps != null) {
      loaded.maxSteps = maxSteps;
      if (loaded.machine) loaded.machine.maxSteps = maxSteps;
    }
    var guard = (loaded.maxSteps == null ? DEFAULT_MAX_STEPS : loaded.maxSteps) + 2;
    var n = 0;
    while (loaded.status === STATUS.RUNNING && n < guard) {
      loaded = step(loaded);
      n++;
    }
    if (loaded.status === STATUS.RUNNING) {
      loaded.status = STATUS.MAX_STEPS;
    }
    var ones = countSymbol(loaded.tape, '1');
    attachTapeString(loaded.tape);
    return {
      status: loaded.status,
      step: loaded.step,
      state: loaded.state,
      head: loaded.head,
      tape: loaded.tape,
      ones: ones,
      historyLength: loaded.step,
      halted: isHaltedStatus(loaded.status),
      noRule: !!loaded.noRule,
      tapeString: tapeToString(loaded.tape, loaded.machine && loaded.machine.blank)
    };
  }

  function tapesEqual(a, b) {
    var as = tapeToString(a);
    var bs = tapeToString(b);
    if (as !== bs) return false;
    var ab = nonBlankBounds(a);
    var bb = nonBlankBounds(b);
    if (!ab && !bb) return true;
    if (!ab || !bb) return false;
    return ab.min === bb.min && ab.max === bb.max;
  }

  function Simulator(machine, input) {
    this._machine = machine;
    this._input = input;
    this.reset();
  }

  Simulator.prototype.reset = function () {
    this.current = loadMachine(this._machine, this._input);
    this.stack = [];
    this._history = [cloneState(this.current)];
    return this.getState();
  };

  Simulator.prototype.getState = function () {
    return this.current;
  };

  Simulator.prototype.step = function () {
    if (this.current.status !== STATUS.RUNNING) {
      return this.getState();
    }
    this.stack.push(cloneState(this.current));
    this.current = step(this.current);
    this._history.push(cloneState(this.current));
    return this.getState();
  };

  Simulator.prototype.stepBack = function () {
    if (!this.stack.length) return this.getState();
    this.current = this.stack.pop();
    if (this._history.length > 1) this._history.pop();
    return this.getState();
  };

  Simulator.prototype.run = function (n) {
    var limit = n == null ? (this.current.maxSteps || DEFAULT_MAX_STEPS) : n;
    var i = 0;
    while (i < limit && this.current.status === STATUS.RUNNING) {
      this.step();
      i++;
    }
    return this.getState();
  };

  Simulator.prototype.history = function () {
    return this._history.slice();
  };

  Simulator.prototype.historyLength = function () {
    return this.stack.length;
  };

  function createSimulator(machine, input) {
    return new Simulator(machine, input);
  }

  return {
    STATUS: STATUS,
    DEFAULT_BLANK: DEFAULT_BLANK,
    DEFAULT_MAX_STEPS: DEFAULT_MAX_STEPS,
    createTape: createTape,
    tapeToString: tapeToString,
    tapeWindow: tapeWindow,
    expandTapeView: expandTapeView,
    countSymbol: countSymbol,
    readCell: readCell,
    writeCell: writeCell,
    cloneTape: cloneTape,
    loadMachine: loadMachine,
    findRule: findRule,
    matchRuleIndex: matchRuleIndex,
    step: step,
    cloneState: cloneState,
    snapshot: snapshot,
    simulate: simulate,
    tapesEqual: tapesEqual,
    isHaltedStatus: isHaltedStatus,
    terminalKind: terminalKind,
    Simulator: Simulator,
    createSimulator: createSimulator
  };
});
