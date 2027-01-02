/**
 * Classic Turing-machine presets with real transition tables.
 * UMD: Node module.exports and browser root.TURING_PRESETS
 */
(function (root, factory) {
  var presets = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = presets;
  }
  if (root) {
    root.TURING_PRESETS = presets;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function S(id, label, flags) {
    flags = flags || {};
    return {
      id: id,
      label: label || id,
      accept: !!flags.accept,
      reject: !!flags.reject,
      halt: !!flags.halt
    };
  }

  function rulesFrom(prefix, rows) {
    var rules = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      rules.push({
        id: prefix + '-' + i,
        state: r[0],
        read: r[1],
        write: r[2],
        move: r[3],
        next: r[4]
      });
    }
    return rules;
  }

  function collectIds(states, flag) {
    var ids = [];
    for (var i = 0; i < states.length; i++) {
      if (states[i][flag]) ids.push(states[i].id);
    }
    return ids;
  }

  function machine(opts) {
    var states = opts.states;
    return {
      name: opts.name,
      blank: opts.blank || '_',
      states: states,
      start: opts.start,
      accept: opts.accept || collectIds(states, 'accept'),
      reject: opts.reject || collectIds(states, 'reject'),
      halt: opts.halt || collectIds(states, 'halt'),
      alphabet: opts.alphabet,
      tapeAlphabet: opts.tapeAlphabet,
      rules: opts.rules,
      input: opts.input || '',
      maxSteps: opts.maxSteps == null ? 100000 : opts.maxSteps
    };
  }

  /* ---------- 1. Binary increment ---------- */
  var binIncStates = [
    S('scan', '扫描至右端'),
    S('carry', '进位回传'),
    S('accept', '接受', { accept: true, halt: true }),
    S('reject', '拒绝', { reject: true, halt: true })
  ];
  var binInc = {
    key: 'bin-inc',
    name: '二进制加一',
    desc: '读写头先扫到二进制串右端，再向左传播进位：遇 1 写 0 继续左移，遇 0 写 1 停机。最高位全部为 1 时向左扩展一位写出 1。空带视为 0，结果为 1。',
    defaultInput: '1011',
    expectedNote: "'1011'→'1100'；'111'→'1000'；'0'→'1'；空串或空白→'1'。接受停机。",
    tests: [
      { input: '1011', status: 'ACCEPT', tape: '1100' },
      { input: '111', status: 'ACCEPT', tape: '1000' },
      { input: '0', status: 'ACCEPT', tape: '1' },
      { input: '', status: 'ACCEPT', tape: '1' },
      { input: '_', status: 'ACCEPT', tape: '1' },
      { input: '1', status: 'ACCEPT', tape: '10' },
      { input: '1010', status: 'ACCEPT', tape: '1011' }
    ],
    data: machine({
      name: '二进制加一',
      start: 'scan',
      alphabet: ['0', '1'],
      tapeAlphabet: ['0', '1', '_'],
      states: binIncStates,
      input: '1011',
      rules: rulesFrom('bin', [
        ['scan', '0', '0', 'R', 'scan'],
        ['scan', '1', '1', 'R', 'scan'],
        ['scan', '_', '_', 'L', 'carry'],
        ['scan', 'a', 'a', 'S', 'reject'],
        ['carry', '1', '0', 'L', 'carry'],
        ['carry', '0', '1', 'S', 'accept'],
        ['carry', '_', '1', 'S', 'accept']
      ])
    })
  };

  /* ---------- 2. Palindrome ---------- */
  var palStates = [
    S('start', '取左端符号'),
    S('seekA', '向右找配对 a'),
    S('seekB', '向右找配对 b'),
    S('matchA', '核对右端是否为 a'),
    S('matchB', '核对右端是否为 b'),
    S('back', '回到剩余左端'),
    S('acceptOdd', '奇数长度回文', { accept: true, halt: true }),
    S('acceptEven', '偶数长度回文', { accept: true, halt: true }),
    S('reject', '拒绝', { reject: true, halt: true })
  ];
  var palindrome = {
    key: 'palindrome',
    name: '回文检测',
    desc: '在字母表 {a,b} 上检测回文。每轮擦除最左未匹配符号，向右走到末端核对并擦除配对符号，再折返。奇数长度时中间字符被当作左端擦除后右端为空；偶数长度时全部配对后纸带为空。两端标记消去，是真正的往返图灵机而非脚本判断。',
    defaultInput: 'abba',
    expectedNote: "接受：'abba','aba','aa','a',''（区分奇偶：奇数进入 acceptOdd，偶数进入 acceptEven）。拒绝：'abca','ab'。",
    tests: [
      { input: 'abba', status: 'ACCEPT' },
      { input: 'aba', status: 'ACCEPT' },
      { input: 'aa', status: 'ACCEPT' },
      { input: 'a', status: 'ACCEPT' },
      { input: '', status: 'ACCEPT' },
      { input: 'abca', status: 'REJECT' },
      { input: 'ab', status: 'REJECT' },
      { input: 'ba', status: 'REJECT' },
      { input: 'abb', status: 'REJECT' }
    ],
    data: machine({
      name: '回文检测',
      start: 'start',
      alphabet: ['a', 'b'],
      tapeAlphabet: ['a', 'b', '_'],
      states: palStates,
      input: 'abba',
      rules: rulesFrom('pal', [
        ['start', '_', '_', 'S', 'acceptEven'],
        ['start', 'a', '_', 'R', 'seekA'],
        ['start', 'b', '_', 'R', 'seekB'],
        ['start', '0', '0', 'S', 'reject'],
        ['start', '1', '1', 'S', 'reject'],

        ['seekA', 'a', 'a', 'R', 'seekA'],
        ['seekA', 'b', 'b', 'R', 'seekA'],
        ['seekA', '_', '_', 'L', 'matchA'],
        ['seekA', 'c', 'c', 'S', 'reject'],

        ['seekB', 'a', 'a', 'R', 'seekB'],
        ['seekB', 'b', 'b', 'R', 'seekB'],
        ['seekB', '_', '_', 'L', 'matchB'],
        ['seekB', 'c', 'c', 'S', 'reject'],

        ['matchA', '_', '_', 'S', 'acceptOdd'],
        ['matchA', 'a', '_', 'L', 'back'],
        ['matchA', 'b', 'b', 'S', 'reject'],
        ['matchA', 'c', 'c', 'S', 'reject'],

        ['matchB', '_', '_', 'S', 'acceptOdd'],
        ['matchB', 'b', '_', 'L', 'back'],
        ['matchB', 'a', 'a', 'S', 'reject'],
        ['matchB', 'c', 'c', 'S', 'reject'],

        ['back', 'a', 'a', 'L', 'back'],
        ['back', 'b', 'b', 'L', 'back'],
        ['back', '_', '_', 'R', 'start']
      ])
    })
  };

  /* ---------- 3. Unary multiply ----------
   * Layout: 1^n * 1^m
   * For each left 1 (marked X), copy the m-block (marked Y) to the right of '#'.
   * Cleanup erases X, *, original m ones and '#'; only product 1s remain.
   * Empty operand ('11*' or '*11') ACCEPT with 0 ones.
   */
  var mulStates = [
    S('start', '检查左操作数'),
    S('scanStar', '寻找分隔符 *'),
    S('checkM', '检查右操作数'),
    S('seekEnd', '定位右端写 #'),
    S('rewind', '回到纸带左端'),
    S('findN', '取下一个未乘的 1'),
    S('toStar', '前往右操作数'),
    S('copyFind', '复制右操作数'),
    S('copyRun', '把 1 写到乘积区'),
    S('copyBack', '返回当前 Y'),
    S('restore', '还原右操作数'),
    S('erase0L', '零积：向左清带'),
    S('erase0R', '零积：擦除全带'),
    S('cleanL', '清理：回到左端'),
    S('cleanR', '清理辅助标记'),
    S('accept', '接受', { accept: true, halt: true }),
    S('reject', '拒绝', { reject: true, halt: true })
  ];
  var unaryMul = {
    key: 'unary-mul',
    name: '一元乘法',
    desc: '输入 1^n * 1^m 表示 n×m。对左操作数每一个 1，把右操作数整段复制到 # 右侧；Y 标记复制进度，X 标记已处理的左因子。停机前擦除 X、*、右操作数与 #，只保留乘积个 1。空操作数按 n×0=0 或 0×m=0 接受，纸带 0 个 1。',
    defaultInput: '11*111',
    expectedNote: "清理约定：ACCEPT 后辅助记号 X/Y/# 与两个操作数均被擦除，纸带仅剩乘积个 1。'11*111'→6 个 1；'111*11'→6；'1*1'→1；'11*' 与 '*11' 接受且 0 个 1。",
    tests: [
      { input: '11*111', status: 'ACCEPT', ones: 6 },
      { input: '111*11', status: 'ACCEPT', ones: 6 },
      { input: '1*1', status: 'ACCEPT', ones: 1 },
      { input: '11*', status: 'ACCEPT', ones: 0 },
      { input: '*11', status: 'ACCEPT', ones: 0 },
      { input: '1*', status: 'ACCEPT', ones: 0 },
      { input: '111*', status: 'ACCEPT', ones: 0 },
      { input: '111*111', status: 'ACCEPT', ones: 9 },
      { input: '*', status: 'ACCEPT', ones: 0 }
    ],
    data: machine({
      name: '一元乘法',
      start: 'start',
      alphabet: ['1', '*'],
      tapeAlphabet: ['1', '*', 'X', 'Y', '#', '_'],
      states: mulStates,
      input: '11*111',
      rules: rulesFrom('mul', [
        ['start', '1', '1', 'R', 'scanStar'],
        ['start', '*', '*', 'S', 'erase0L'],
        ['start', '_', '_', 'S', 'reject'],
        ['start', 'X', 'X', 'S', 'reject'],
        ['start', 'a', 'a', 'S', 'reject'],

        ['scanStar', '1', '1', 'R', 'scanStar'],
        ['scanStar', '*', '*', 'R', 'checkM'],
        ['scanStar', '_', '_', 'S', 'reject'],
        ['scanStar', 'X', 'X', 'S', 'reject'],

        ['checkM', '1', '1', 'R', 'seekEnd'],
        ['checkM', '_', '_', 'L', 'erase0L'],
        ['checkM', '*', '*', 'S', 'reject'],
        ['checkM', '#', '#', 'S', 'reject'],

        ['seekEnd', '1', '1', 'R', 'seekEnd'],
        ['seekEnd', '_', '#', 'L', 'rewind'],
        ['seekEnd', '*', '*', 'S', 'reject'],

        ['rewind', '1', '1', 'L', 'rewind'],
        ['rewind', '*', '*', 'L', 'rewind'],
        ['rewind', 'X', 'X', 'L', 'rewind'],
        ['rewind', 'Y', 'Y', 'L', 'rewind'],
        ['rewind', '#', '#', 'L', 'rewind'],
        ['rewind', '_', '_', 'R', 'findN'],

        ['findN', 'X', 'X', 'R', 'findN'],
        ['findN', '1', 'X', 'R', 'toStar'],
        ['findN', '*', '*', 'S', 'cleanL'],
        ['findN', '_', '_', 'S', 'reject'],

        ['toStar', 'X', 'X', 'R', 'toStar'],
        ['toStar', '1', '1', 'R', 'toStar'],
        ['toStar', '*', '*', 'R', 'copyFind'],
        ['toStar', '_', '_', 'S', 'reject'],

        ['copyFind', 'Y', 'Y', 'R', 'copyFind'],
        ['copyFind', '1', 'Y', 'R', 'copyRun'],
        ['copyFind', '#', '#', 'L', 'restore'],
        ['copyFind', '_', '_', 'S', 'reject'],

        ['copyRun', '1', '1', 'R', 'copyRun'],
        ['copyRun', 'Y', 'Y', 'R', 'copyRun'],
        ['copyRun', '#', '#', 'R', 'copyRun'],
        ['copyRun', '_', '1', 'L', 'copyBack'],

        ['copyBack', '1', '1', 'L', 'copyBack'],
        ['copyBack', '#', '#', 'L', 'copyBack'],
        ['copyBack', 'Y', 'Y', 'R', 'copyFind'],
        ['copyBack', '_', '_', 'S', 'reject'],

        ['restore', 'Y', '1', 'L', 'restore'],
        ['restore', '1', '1', 'L', 'restore'],
        ['restore', '*', '*', 'L', 'rewind'],
        ['restore', '#', '#', 'L', 'restore'],

        ['erase0L', '1', '1', 'L', 'erase0L'],
        ['erase0L', '*', '*', 'L', 'erase0L'],
        ['erase0L', 'X', 'X', 'L', 'erase0L'],
        ['erase0L', 'Y', 'Y', 'L', 'erase0L'],
        ['erase0L', '#', '#', 'L', 'erase0L'],
        ['erase0L', '_', '_', 'R', 'erase0R'],

        ['erase0R', '1', '_', 'R', 'erase0R'],
        ['erase0R', '*', '_', 'R', 'erase0R'],
        ['erase0R', 'X', '_', 'R', 'erase0R'],
        ['erase0R', 'Y', '_', 'R', 'erase0R'],
        ['erase0R', '#', '_', 'R', 'erase0R'],
        ['erase0R', '_', '_', 'S', 'accept'],

        ['cleanL', 'X', 'X', 'L', 'cleanL'],
        ['cleanL', '1', '1', 'L', 'cleanL'],
        ['cleanL', '*', '*', 'L', 'cleanL'],
        ['cleanL', 'Y', 'Y', 'L', 'cleanL'],
        ['cleanL', '#', '#', 'L', 'cleanL'],
        ['cleanL', '_', '_', 'R', 'cleanR'],

        ['cleanR', 'X', '_', 'R', 'cleanR'],
        ['cleanR', '*', '_', 'R', 'cleanR'],
        ['cleanR', '1', '_', 'R', 'cleanR'],
        ['cleanR', 'Y', '_', 'R', 'cleanR'],
        ['cleanR', '#', '_', 'S', 'accept'],
        ['cleanR', '_', '_', 'S', 'accept']
      ])
    })
  };

  /* ---------- 4. Busy beaver 3 / 4 ---------- */
  var bb3States = [
    S('A', 'A'),
    S('B', 'B'),
    S('C', 'C'),
    S('H', '停机', { accept: true, halt: true })
  ];
  var bb3 = {
    key: 'bb3',
    name: '三态忙碌海狸',
    desc: '经典 3 态 2 符号忙碌海狸，从空白纸带出发。规则：A0→1RB，A1→1LC，B0→1LA，B1→1RB，C0→1LB，C1→1RH。C 读到 1 后写入 1、右移并进入接受停机态 H。',
    defaultInput: '',
    expectedNote: '空白带启动，ACCEPT，纸带 6 个 1。步数按实际执行的转移次数计：进入 H 的那一次转移计入，随后因已停机不再步进。本实现为 13 步。',
    tests: [
      { input: '', status: 'ACCEPT', ones: 6 }
    ],
    data: machine({
      name: '三态忙碌海狸',
      start: 'A',
      alphabet: ['0', '1'],
      tapeAlphabet: ['0', '1', '_'],
      states: bb3States,
      input: '',
      maxSteps: 1000,
      rules: rulesFrom('bb3', [
        ['A', '_', '1', 'R', 'B'],
        ['A', '0', '1', 'R', 'B'],
        ['A', '1', '1', 'L', 'C'],
        ['B', '_', '1', 'L', 'A'],
        ['B', '0', '1', 'L', 'A'],
        ['B', '1', '1', 'R', 'B'],
        ['C', '_', '1', 'L', 'B'],
        ['C', '0', '1', 'L', 'B'],
        ['C', '1', '1', 'R', 'H']
      ])
    })
  };

  var bb4States = [
    S('A', 'A'),
    S('B', 'B'),
    S('C', 'C'),
    S('D', 'D'),
    S('H', '停机', { accept: true, halt: true })
  ];
  var bb4 = {
    key: 'bb4',
    name: '四态忙碌海狸',
    desc: '经典 4 态 2 符号忙碌海狸冠军机：A0 1RB，A1 1LB，B0 1LA，B1 0LC，C0 1RH，C1 1LD，D0 1RD，D1 0RA。空白带上写出 13 个 1 后停机。',
    defaultInput: '',
    expectedNote: '空白带启动，ACCEPT，13 个 1。步数按转移次数计，本实现为 107 步；maxSteps≥200。',
    variants: [
      { key: 'bb3', name: '三态忙碌海狸' },
      { key: 'bb4', name: '四态忙碌海狸' }
    ],
    tests: [
      { input: '', status: 'ACCEPT', ones: 13 }
    ],
    data: machine({
      name: '四态忙碌海狸',
      start: 'A',
      alphabet: ['0', '1'],
      tapeAlphabet: ['0', '1', '_'],
      states: bb4States,
      input: '',
      maxSteps: 200,
      rules: rulesFrom('bb4', [
        ['A', '_', '1', 'R', 'B'],
        ['A', '0', '1', 'R', 'B'],
        ['A', '1', '1', 'L', 'B'],
        ['B', '_', '1', 'L', 'A'],
        ['B', '0', '1', 'L', 'A'],
        ['B', '1', '0', 'L', 'C'],
        ['C', '_', '1', 'R', 'H'],
        ['C', '0', '1', 'R', 'H'],
        ['C', '1', '1', 'L', 'D'],
        ['D', '_', '1', 'R', 'D'],
        ['D', '0', '1', 'R', 'D'],
        ['D', '1', '0', 'R', 'A']
      ])
    })
  };

  bb3.variants = [
    { key: 'bb3', name: '三态忙碌海狸' },
    { key: 'bb4', name: '四态忙碌海狸' }
  ];

  /* ---------- 5. Parenthesis matcher ---------- */
  var parenStates = [
    S('scan', '向右扫描'),
    S('findOpen', '向左找未匹配的 ('),
    S('checkLeft', '检查残留括号'),
    S('accept', '接受', { accept: true, halt: true }),
    S('reject', '拒绝', { reject: true, halt: true })
  ];
  var paren = {
    key: 'paren',
    name: '括号匹配',
    desc: '识别嵌套与并列的圆括号串。向右扫描，遇到 ) 便改写为 X 并向左寻找最近未匹配的 ( 同样改写为 X；若左侧耗尽仍无 ( 则拒绝。扫描到末端后检查是否残留 ( 。空串接受。',
    defaultInput: '(())()',
    expectedNote: "接受：'(())()','()','', '()()'。拒绝：'(()', ')(', '((', ')()'。匹配过程真实改写纸带为 X。",
    tests: [
      { input: '(())()', status: 'ACCEPT' },
      { input: '()', status: 'ACCEPT' },
      { input: '', status: 'ACCEPT' },
      { input: '()()', status: 'ACCEPT' },
      { input: '(()', status: 'REJECT' },
      { input: ')(', status: 'REJECT' },
      { input: '((', status: 'REJECT' },
      { input: ')()', status: 'REJECT' },
      { input: '(())', status: 'ACCEPT' },
      { input: '())', status: 'REJECT' }
    ],
    data: machine({
      name: '括号匹配',
      start: 'scan',
      alphabet: ['(', ')'],
      tapeAlphabet: ['(', ')', 'X', '_'],
      states: parenStates,
      input: '(())()',
      rules: rulesFrom('paren', [
        ['scan', '(', '(', 'R', 'scan'],
        ['scan', 'X', 'X', 'R', 'scan'],
        ['scan', ')', 'X', 'L', 'findOpen'],
        ['scan', '_', '_', 'L', 'checkLeft'],
        ['scan', 'a', 'a', 'S', 'reject'],

        ['findOpen', 'X', 'X', 'L', 'findOpen'],
        ['findOpen', '(', 'X', 'R', 'scan'],
        ['findOpen', ')', ')', 'S', 'reject'],
        ['findOpen', '_', '_', 'S', 'reject'],

        ['checkLeft', 'X', 'X', 'L', 'checkLeft'],
        ['checkLeft', '_', '_', 'S', 'accept'],
        ['checkLeft', '(', '(', 'S', 'reject'],
        ['checkLeft', ')', ')', 'S', 'reject']
      ])
    })
  };

  var presets = [binInc, palindrome, unaryMul, bb3, bb4, paren];
  for (var i = 0; i < presets.length; i++) {
    presets[presets[i].key] = presets[i];
  }
  presets.byKey = function (key) {
    return presets[key] || null;
  };
  return presets;
});
