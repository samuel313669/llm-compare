(function (root, factory) {
  var presets = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = presets;
  }
  if (root) {
    root.AUTOMATA_PRESETS = presets;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function S(id, label, x, y, accept, start) {
    return { id: id, label: label, x: x, y: y, accept: !!accept, start: !!start };
  }

  function T(id, from, to, symbol) {
    return { id: id, from: from, to: to, symbol: symbol };
  }

  var end01 = {
    key: 'end01',
    name: '以 01 结尾的 NFA',
    desc: '字母表 {0,1} 上识别所有以 01 结尾的二进制串。起始态对 0 同时走向自身与“已读到 0”分支，体现非确定性并行。',
    defaultInput: '0101',
    data: {
      states: [
        S('q0', 'q0', 120, 180, false, true),
        S('q1', 'q1', 280, 180, false, false),
        S('q2', 'q2', 440, 180, true, false)
      ],
      transitions: [
        T('e0', 'q0', 'q0', '0'),
        T('e1', 'q0', 'q1', '0'),
        T('e2', 'q0', 'q0', '1'),
        T('e3', 'q1', 'q2', '1'),
        T('e4', 'q2', 'q0', '0'),
        T('e5', 'q2', 'q1', '0'),
        T('e6', 'q2', 'q0', '1')
      ],
      alphabet: ['0', '1'],
      start: 'q0',
      accepts: ['q2'],
      tests: [
        { input: '01', expected: true },
        { input: '101', expected: true },
        { input: '1101', expected: true },
        { input: '0', expected: false },
        { input: '1', expected: false },
        { input: '10', expected: false },
        { input: '11', expected: false },
        { input: '', expected: false }
      ]
    }
  };

  var abb = {
    key: 'abb',
    name: '(a|b)*abb 的 ε-NFA',
    desc: 'Thompson 风格 ε-NFA，识别正则式 (a|b)*abb。含空转移，仿真时需先做 ε-闭包再按字符转移。',
    defaultInput: 'ababb',
    data: {
      states: [
        S('q0', 'q0', 70, 180, false, true),
        S('q1', 'q1', 160, 180, false, false),
        S('q2', 'q2', 250, 100, false, false),
        S('q3', 'q3', 340, 100, false, false),
        S('q4', 'q4', 250, 260, false, false),
        S('q5', 'q5', 340, 260, false, false),
        S('q6', 'q6', 430, 180, false, false),
        S('q7', 'q7', 520, 180, false, false),
        S('q8', 'q8', 610, 180, false, false),
        S('q9', 'q9', 700, 180, false, false),
        S('q10', 'q10', 790, 180, true, false)
      ],
      transitions: [
        T('t0', 'q0', 'q1', 'ε'),
        T('t1', 'q0', 'q7', 'ε'),
        T('t2', 'q1', 'q2', 'ε'),
        T('t3', 'q1', 'q4', 'ε'),
        T('t4', 'q2', 'q3', 'a'),
        T('t5', 'q3', 'q6', 'ε'),
        T('t6', 'q4', 'q5', 'b'),
        T('t7', 'q5', 'q6', 'ε'),
        T('t8', 'q6', 'q1', 'ε'),
        T('t9', 'q6', 'q7', 'ε'),
        T('t10', 'q7', 'q8', 'a'),
        T('t11', 'q8', 'q9', 'b'),
        T('t12', 'q9', 'q10', 'b')
      ],
      alphabet: ['a', 'b'],
      start: 'q0',
      accepts: ['q10'],
      tests: [
        { input: 'abb', expected: true },
        { input: 'aabb', expected: true },
        { input: 'babb', expected: true },
        { input: 'ababb', expected: true },
        { input: '', expected: false },
        { input: 'a', expected: false },
        { input: 'ab', expected: false },
        { input: 'abba', expected: false },
        { input: 'bb', expected: false }
      ]
    }
  };

  var mod3 = {
    key: 'mod3',
    name: '二进制模 3 的 DFA',
    desc: '把输入看成二进制整数，接受能被 3 整除的串。空串视为 0，因此接受。三个状态分别表示余数 0、1、2。',
    defaultInput: '110',
    data: {
      states: [
        S('r0', 'r0', 160, 180, true, true),
        S('r1', 'r1', 320, 100, false, false),
        S('r2', 'r2', 320, 260, false, false)
      ],
      transitions: [
        T('m0', 'r0', 'r0', '0'),
        T('m1', 'r0', 'r1', '1'),
        T('m2', 'r1', 'r2', '0'),
        T('m3', 'r1', 'r0', '1'),
        T('m4', 'r2', 'r1', '0'),
        T('m5', 'r2', 'r2', '1')
      ],
      alphabet: ['0', '1'],
      start: 'r0',
      accepts: ['r0'],
      tests: [
        { input: '', expected: true },
        { input: '0', expected: true },
        { input: '11', expected: true },
        { input: '110', expected: true },
        { input: '1001', expected: true },
        { input: '1', expected: false },
        { input: '10', expected: false },
        { input: '111', expected: false }
      ]
    }
  };

  var hopcroft = {
    key: 'hopcroft',
    name: '含冗余等价态的模 3 DFA',
    desc: '语言仍是“二进制值能被 3 整除”，但把余数 0/1/2 拆成 7 个可达状态。Hopcroft 分区细化会把等价状态合并回 3 类。',
    defaultInput: '110',
    data: {
      states: [
        S('q0', 'q0', 80, 180, true, true),
        S('r0', 'r0', 200, 80, true, false),
        S('s0', 's0', 200, 280, true, false),
        S('q1', 'q1', 340, 80, false, false),
        S('r1', 'r1', 340, 280, false, false),
        S('q2', 'q2', 480, 80, false, false),
        S('r2', 'r2', 480, 280, false, false)
      ],
      transitions: [
        T('h0', 'q0', 'r0', '0'),
        T('h1', 'q0', 'q1', '1'),
        T('h2', 'r0', 's0', '0'),
        T('h3', 'r0', 'r1', '1'),
        T('h4', 's0', 'q0', '0'),
        T('h5', 's0', 'q1', '1'),
        T('h6', 'q1', 'q2', '0'),
        T('h7', 'q1', 'r0', '1'),
        T('h8', 'r1', 'r2', '0'),
        T('h9', 'r1', 's0', '1'),
        T('h10', 'q2', 'r1', '0'),
        T('h11', 'q2', 'q2', '1'),
        T('h12', 'r2', 'q1', '0'),
        T('h13', 'r2', 'r2', '1')
      ],
      alphabet: ['0', '1'],
      start: 'q0',
      accepts: ['q0', 'r0', 's0'],
      tests: [
        { input: '', expected: true },
        { input: '0', expected: true },
        { input: '11', expected: true },
        { input: '110', expected: true },
        { input: '1001', expected: true },
        { input: '1', expected: false },
        { input: '10', expected: false },
        { input: '111', expected: false },
        { input: '000', expected: true },
        { input: '010', expected: false }
      ]
    }
  };

  return [end01, abb, mod3, hopcroft];
});
