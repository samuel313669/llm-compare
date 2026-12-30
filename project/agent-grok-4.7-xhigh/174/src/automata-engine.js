(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.AutomataCore = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var EPS_SET = { '': true, 'ε': true, eps: true, epsilon: true, EPS: true, EPSILON: true, 'ϵ': true };

  function isEpsilon(sym) {
    if (sym == null) return true;
    return EPS_SET[String(sym)] === true;
  }

  function cmpId(a, b) {
    var sa = String(a);
    var sb = String(b);
    var ra = sa.match(/^(.*?)(\d+)$/);
    var rb = sb.match(/^(.*?)(\d+)$/);
    if (ra && rb && ra[1] === rb[1]) {
      var d = Number(ra[2]) - Number(rb[2]);
      if (d) return d;
    }
    if (sa < sb) return -1;
    if (sa > sb) return 1;
    return 0;
  }

  function uniqueSorted(ids) {
    var seen = Object.create(null);
    var out = [];
    var i;
    for (i = 0; i < ids.length; i++) {
      var id = ids[i];
      if (id == null) continue;
      var key = String(id);
      if (!seen[key]) {
        seen[key] = true;
        out.push(id);
      }
    }
    out.sort(cmpId);
    return out;
  }

  function cloneState(s) {
    return {
      id: s.id,
      label: s.label != null ? String(s.label) : String(s.id),
      x: typeof s.x === 'number' ? s.x : 0,
      y: typeof s.y === 'number' ? s.y : 0,
      accept: !!s.accept,
      start: !!s.start
    };
  }

  function cloneTrans(t, idx) {
    return {
      id: t.id != null ? t.id : 'e' + idx,
      from: t.from,
      to: t.to,
      symbol: t.symbol == null ? '' : t.symbol
    };
  }

  function cloneFA(fa) {
    fa = fa || {};
    var states = (fa.states || []).map(cloneState);
    var transitions = (fa.transitions || []).map(cloneTrans);
    var alphabet = (fa.alphabet || []).filter(function (sym) {
      return !isEpsilon(sym);
    }).map(String);
    var accepts = Array.isArray(fa.accepts) ? fa.accepts.slice() : [];
    var tests = (fa.tests || []).map(function (t) {
      return { input: t.input == null ? '' : String(t.input), expected: !!t.expected };
    });
    var cloned = {
      states: states,
      transitions: transitions,
      alphabet: alphabet,
      start: fa.start,
      accepts: accepts,
      tests: tests
    };
    syncMeta(cloned);
    return cloned;
  }

  function stateById(fa) {
    var map = Object.create(null);
    var i;
    for (i = 0; i < fa.states.length; i++) {
      map[String(fa.states[i].id)] = fa.states[i];
    }
    return map;
  }

  function labelOf(fa, id) {
    var st = stateById(fa)[String(id)];
    if (st && st.label != null) return String(st.label);
    return String(id);
  }

  function labelsOf(fa, ids) {
    return uniqueSorted(ids).map(function (id) {
      return labelOf(fa, id);
    });
  }

  function syncMeta(fa) {
    var i;
    var startFromFlag = null;
    var acceptFromFlag = [];
    for (i = 0; i < fa.states.length; i++) {
      var s = fa.states[i];
      if (s.label == null) s.label = String(s.id);
      if (s.start) startFromFlag = s.id;
      if (s.accept) acceptFromFlag.push(s.id);
    }
    if (fa.start == null || fa.start === '') {
      fa.start = startFromFlag != null ? startFromFlag : (fa.states[0] ? fa.states[0].id : null);
    }
    if (!fa.accepts || !fa.accepts.length) {
      fa.accepts = uniqueSorted(acceptFromFlag);
    } else {
      fa.accepts = uniqueSorted(fa.accepts);
    }
    var acc = Object.create(null);
    for (i = 0; i < fa.accepts.length; i++) acc[String(fa.accepts[i])] = true;
    for (i = 0; i < fa.states.length; i++) {
      fa.states[i].start = String(fa.states[i].id) === String(fa.start);
      fa.states[i].accept = !!acc[String(fa.states[i].id)];
    }
    if (!fa.alphabet) fa.alphabet = [];
    fa.alphabet = alphabetOf(fa);
    if (!fa.tests) fa.tests = [];
    return fa;
  }

  function alphabetOf(fa) {
    var seen = Object.create(null);
    var out = [];
    function add(sym) {
      if (isEpsilon(sym)) return;
      var s = String(sym);
      if (!seen[s]) {
        seen[s] = true;
        out.push(s);
      }
    }
    var i;
    var alph = (fa && fa.alphabet) || [];
    for (i = 0; i < alph.length; i++) add(alph[i]);
    var trans = (fa && fa.transitions) || [];
    for (i = 0; i < trans.length; i++) add(trans[i].symbol);
    return out;
  }

  function outgoing(fa, fromId, pred) {
    var out = [];
    var i;
    for (i = 0; i < fa.transitions.length; i++) {
      var t = fa.transitions[i];
      if (String(t.from) === String(fromId) && pred(t)) out.push(t);
    }
    return out;
  }

  function analyzeType(fa) {
    fa = fa || { states: [], transitions: [], alphabet: [] };
    var hasEpsilon = false;
    var nondeterministic = false;
    var buckets = Object.create(null);
    var i;
    for (i = 0; i < (fa.transitions || []).length; i++) {
      var t = fa.transitions[i];
      if (isEpsilon(t.symbol)) {
        hasEpsilon = true;
        var ek = String(t.from) + '\u0000ε';
        buckets[ek] = (buckets[ek] || 0) + 1;
        if (buckets[ek] > 1) nondeterministic = true;
      } else {
        var k = String(t.from) + '\u0000' + String(t.symbol);
        buckets[k] = (buckets[k] || 0) + 1;
        if (buckets[k] > 1) nondeterministic = true;
      }
    }
    var type = 'DFA';
    if (hasEpsilon) type = 'e-NFA';
    else if (nondeterministic) type = 'NFA';
    return {
      type: type,
      isNfa: type !== 'DFA',
      hasEpsilon: hasEpsilon,
      nondeterministic: nondeterministic || hasEpsilon
    };
  }

  function epsilonClosureDetailed(fa, stateIds) {
    var startIds = uniqueSorted(Array.isArray(stateIds) ? stateIds : [stateIds]);
    var seen = Object.create(null);
    var stack = [];
    var usedEdges = [];
    var usedSeen = Object.create(null);
    var i;
    for (i = 0; i < startIds.length; i++) {
      var sid = startIds[i];
      if (sid == null) continue;
      var key = String(sid);
      if (!seen[key]) {
        seen[key] = true;
        stack.push(sid);
      }
    }
    while (stack.length) {
      var cur = stack.pop();
      var edges = outgoing(fa, cur, function (t) {
        return isEpsilon(t.symbol);
      });
      for (i = 0; i < edges.length; i++) {
        var e = edges[i];
        var eid = e.id != null ? String(e.id) : String(e.from) + '>' + String(e.to) + ':ε';
        if (!usedSeen[eid]) {
          usedSeen[eid] = true;
          usedEdges.push(e.id != null ? e.id : eid);
        }
        var toKey = String(e.to);
        if (!seen[toKey]) {
          seen[toKey] = true;
          stack.push(e.to);
        }
      }
    }
    var ids = Object.keys(seen);
    ids.sort(cmpId);
    return { ids: ids, usedEdges: usedEdges };
  }

  function epsilonClosure(fa, stateIds) {
    return epsilonClosureDetailed(fa, stateIds).ids;
  }

  function moveDetailed(fa, stateIds, symbol) {
    var idsIn = uniqueSorted(Array.isArray(stateIds) ? stateIds : [stateIds]);
    var out = [];
    var usedEdges = [];
    var usedSeen = Object.create(null);
    var wantEps = isEpsilon(symbol);
    var i;
    var j;
    for (i = 0; i < idsIn.length; i++) {
      var edges = outgoing(fa, idsIn[i], function (t) {
        if (wantEps) return isEpsilon(t.symbol);
        return !isEpsilon(t.symbol) && String(t.symbol) === String(symbol);
      });
      for (j = 0; j < edges.length; j++) {
        var e = edges[j];
        out.push(e.to);
        var eid = e.id != null ? String(e.id) : String(e.from) + '>' + String(e.to) + ':' + String(e.symbol);
        if (!usedSeen[eid]) {
          usedSeen[eid] = true;
          usedEdges.push(e.id != null ? e.id : eid);
        }
      }
    }
    return { ids: uniqueSorted(out), usedEdges: usedEdges };
  }

  function move(fa, stateIds, symbol) {
    return moveDetailed(fa, stateIds, symbol).ids;
  }

  function acceptSetOf(fa) {
    var set = Object.create(null);
    var i;
    var acc = fa.accepts && fa.accepts.length ? fa.accepts : [];
    for (i = 0; i < acc.length; i++) set[String(acc[i])] = true;
    for (i = 0; i < fa.states.length; i++) {
      if (fa.states[i].accept) set[String(fa.states[i].id)] = true;
    }
    return set;
  }

  function anyAccept(fa, ids) {
    var acc = acceptSetOf(fa);
    var i;
    for (i = 0; i < ids.length; i++) {
      if (acc[String(ids[i])]) return true;
    }
    return false;
  }

  function formatSet(fa, ids) {
    var labs = labelsOf(fa, ids);
    if (!labs.length) return '∅';
    return '{' + labs.join(',') + '}';
  }

  function simulate(fa, input) {
    fa = fa || {};
    var text = input == null ? '' : String(input);
    var start = fa.start;
    if (start == null) {
      var i0;
      for (i0 = 0; i0 < (fa.states || []).length; i0++) {
        if (fa.states[i0].start) {
          start = fa.states[i0].id;
          break;
        }
      }
    }
    var init = start == null ? { ids: [], usedEdges: [] } : epsilonClosureDetailed(fa, [start]);
    var active = init.ids;
    var via0 = active.filter(function (id) {
      return String(id) !== String(start);
    });
    var trace = [
      {
        step: 0,
        cursor: 0,
        read: '',
        active: active.slice(),
        activeLabels: labelsOf(fa, active),
        viaEpsilon: via0,
        usedEdges: init.usedEdges.slice(),
        note: '初始 ε-闭包 ' + formatSet(fa, active)
      }
    ];
    var i;
    for (i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      var moved = moveDetailed(fa, active, ch);
      var closed = epsilonClosureDetailed(fa, moved.ids);
      var movedSet = Object.create(null);
      var mi;
      for (mi = 0; mi < moved.ids.length; mi++) movedSet[String(moved.ids[mi])] = true;
      var via = closed.ids.filter(function (id) {
        return !movedSet[String(id)];
      });
      active = closed.ids;
      trace.push({
        step: i + 1,
        cursor: i + 1,
        read: ch,
        active: active.slice(),
        activeLabels: labelsOf(fa, active),
        viaEpsilon: via,
        usedEdges: moved.usedEdges.concat(closed.usedEdges),
        note: '读取 “' + ch + '” 后活跃集 ' + formatSet(fa, active)
      });
    }
    var accepted = anyAccept(fa, active);
    if (trace.length) trace[trace.length - 1].acceptedFinal = accepted;
    return {
      accepted: accepted,
      trace: trace,
      finalActive: active.slice()
    };
  }

  function accepts(fa, input) {
    return simulate(fa, input).accepted;
  }

  function subsetKey(ids) {
    return uniqueSorted(ids).join('\u0001');
  }

  function subsetLabel(fa, ids) {
    var labs = labelsOf(fa, ids);
    if (!labs.length) return '∅';
    return '{' + labs.join(',') + '}';
  }

  function snapshotDfa(dfa) {
    return cloneFA(dfa);
  }

  function makeDfaState(id, label, accept, start, x, y) {
    return {
      id: id,
      label: label,
      x: x || 0,
      y: y || 0,
      accept: !!accept,
      start: !!start
    };
  }

  function ensureDfaMeta(dfa) {
    dfa.start = null;
    dfa.accepts = [];
    var i;
    for (i = 0; i < dfa.states.length; i++) {
      if (dfa.states[i].start) dfa.start = dfa.states[i].id;
      if (dfa.states[i].accept) dfa.accepts.push(dfa.states[i].id);
    }
    if (dfa.start == null && dfa.states[0]) {
      dfa.states[0].start = true;
      dfa.start = dfa.states[0].id;
    }
    dfa.accepts = uniqueSorted(dfa.accepts);
    return dfa;
  }

  function buildSubsetSteps(fa) {
    fa = syncMeta(cloneFA(fa));
    var alphabet = alphabetOf(fa);
    var acc = acceptSetOf(fa);
    var startClosure = fa.start == null ? [] : epsilonClosure(fa, [fa.start]);
    var startKey = subsetKey(startClosure);
    var startLabel = subsetLabel(fa, startClosure);
    var startAccept = startClosure.some(function (id) {
      return acc[String(id)];
    });

    var dfa = {
      states: [makeDfaState(startLabel, startLabel, startAccept, true, 80, 160)],
      transitions: [],
      alphabet: alphabet.slice(),
      start: startLabel,
      accepts: startAccept ? [startLabel] : [],
      tests: (fa.tests || []).map(function (t) {
        return { input: t.input, expected: t.expected };
      })
    };

    var discovered = Object.create(null);
    discovered[startKey] = { ids: startClosure.slice(), label: startLabel };
    var queue = [startKey];
    var processed = [];
    var steps = [];
    var stepNo = 0;
    var transSeq = 0;
    var SINK_KEY = '__SINK__';
    var SINK_LABEL = '∅';

    function queueView() {
      return queue.map(function (k) {
        return discovered[k].label;
      });
    }
    function processedView() {
      return processed.map(function (k) {
        return discovered[k].label;
      });
    }
    function pushStep(kind, current, currentLabel, symbol, target, targetLabel, message) {
      steps.push({
        step: stepNo++,
        kind: kind,
        current: current ? current.slice() : [],
        currentLabel: currentLabel || '',
        symbol: symbol == null ? '' : symbol,
        target: target ? target.slice() : [],
        targetLabel: targetLabel || '',
        queue: queueView(),
        processed: processedView(),
        dfa: snapshotDfa(dfa),
        message: message
      });
    }

    pushStep(
      'init',
      startClosure,
      startLabel,
      '',
      startClosure,
      startLabel,
      '从起始 ε-闭包 ' + startLabel + ' 开始子集构造'
    );

    function addSinkIfNeeded() {
      if (discovered[SINK_KEY]) return;
      discovered[SINK_KEY] = { ids: [], label: SINK_LABEL };
      dfa.states.push(makeDfaState(SINK_LABEL, SINK_LABEL, false, false, 80, 320));
    }

    while (queue.length) {
      var curKey = queue.shift();
      processed.push(curKey);
      var cur = discovered[curKey];
      var a;
      for (a = 0; a < alphabet.length; a++) {
        var sym = alphabet[a];
        var moved = move(fa, cur.ids, sym);
        var targetIds = epsilonClosure(fa, moved);
        var empty = targetIds.length === 0;
        var tKey;
        var tLabel;
        if (empty) {
          tKey = SINK_KEY;
          tLabel = SINK_LABEL;
          targetIds = [];
        } else {
          tKey = subsetKey(targetIds);
          tLabel = subsetLabel(fa, targetIds);
        }
        var isNew = !discovered[tKey];
        if (isNew) {
          if (empty) {
            addSinkIfNeeded();
          } else {
            var tAccept = targetIds.some(function (id) {
              return acc[String(id)];
            });
            discovered[tKey] = { ids: targetIds.slice(), label: tLabel };
            dfa.states.push(
              makeDfaState(tLabel, tLabel, tAccept, false, 80 + dfa.states.length * 40, 160)
            );
            if (tAccept) dfa.accepts.push(tLabel);
          }
          queue.push(tKey);
        }
        dfa.transitions.push({
          id: 'd' + transSeq++,
          from: cur.label,
          to: tLabel,
          symbol: sym
        });
        ensureDfaMeta(dfa);
        if (empty) {
          pushStep(
            'skip-empty',
            cur.ids,
            cur.label,
            sym,
            [],
            SINK_LABEL,
            '子集 ' + cur.label + ' 读入 ' + sym + ' 后为空，转入陷阱态 ∅'
          );
        } else {
          pushStep(
            'expand',
            cur.ids,
            cur.label,
            sym,
            targetIds,
            tLabel,
            '子集 ' +
              cur.label +
              ' 读入 ' +
              sym +
              ' 到达 ' +
              tLabel +
              (isNew ? '（新发现，入队）' : '（已存在）')
          );
        }
      }
    }

    ensureDfaMeta(dfa);
    layoutLayered(dfa);
    pushStep('done', [], '', '', [], '', '子集构造完成，得到 ' + dfa.states.length + ' 个 DFA 状态');
    return steps;
  }

  function subsetConstruct(fa) {
    var steps = buildSubsetSteps(fa);
    var last = steps[steps.length - 1];
    return cloneFA(last.dfa);
  }

  function findTransition(fa, from, symbol) {
    var i;
    for (i = 0; i < fa.transitions.length; i++) {
      var t = fa.transitions[i];
      if (String(t.from) === String(from) && !isEpsilon(t.symbol) && String(t.symbol) === String(symbol)) {
        return t;
      }
    }
    return null;
  }

  function completeDFA(fa) {
    var dfa = syncMeta(cloneFA(fa));
    var alphabet = alphabetOf(dfa);
    dfa.alphabet = alphabet.slice();
    var sinkId = '∅';
    var ids = Object.create(null);
    var i;
    for (i = 0; i < dfa.states.length; i++) ids[String(dfa.states[i].id)] = true;
    if (ids[sinkId]) sinkId = nextStateId(dfa) + '_trap';

    var missing = false;
    var s;
    var a;
    for (s = 0; s < dfa.states.length; s++) {
      for (a = 0; a < alphabet.length; a++) {
        if (!findTransition(dfa, dfa.states[s].id, alphabet[a])) {
          missing = true;
          break;
        }
      }
      if (missing) break;
    }

    var transSeq = dfa.transitions.length;
    if (missing) {
      dfa.states.push({
        id: sinkId,
        label: sinkId === '∅' ? '∅' : sinkId,
        x: 40,
        y: 40,
        accept: false,
        start: false
      });
      for (s = 0; s < dfa.states.length; s++) {
        var fromId = dfa.states[s].id;
        for (a = 0; a < alphabet.length; a++) {
          if (!findTransition(dfa, fromId, alphabet[a])) {
            dfa.transitions.push({
              id: 'c' + transSeq++,
              from: fromId,
              to: sinkId,
              symbol: alphabet[a]
            });
          }
        }
      }
    }
    syncMeta(dfa);
    return dfa;
  }

  function reachableStates(fa) {
    fa = fa || {};
    var start = fa.start;
    if (start == null) {
      var i;
      for (i = 0; i < (fa.states || []).length; i++) {
        if (fa.states[i].start) {
          start = fa.states[i].id;
          break;
        }
      }
    }
    if (start == null) return [];
    var seen = Object.create(null);
    var stack = [start];
    seen[String(start)] = true;
    while (stack.length) {
      var cur = stack.pop();
      var j;
      for (j = 0; j < (fa.transitions || []).length; j++) {
        var t = fa.transitions[j];
        if (String(t.from) === String(cur) && !seen[String(t.to)]) {
          seen[String(t.to)] = true;
          stack.push(t.to);
        }
      }
    }
    return uniqueSorted(Object.keys(seen).map(function (k) {
      var found = null;
      var n;
      for (n = 0; n < fa.states.length; n++) {
        if (String(fa.states[n].id) === k) {
          found = fa.states[n].id;
          break;
        }
      }
      return found != null ? found : k;
    }));
  }

  function restrictReachable(fa) {
    var g = syncMeta(cloneFA(fa));
    var reach = reachableStates(g);
    var keep = Object.create(null);
    var i;
    for (i = 0; i < reach.length; i++) keep[String(reach[i])] = true;
    g.states = g.states.filter(function (s) {
      return keep[String(s.id)];
    });
    g.transitions = g.transitions.filter(function (t) {
      return keep[String(t.from)] && keep[String(t.to)];
    });
    g.accepts = g.accepts.filter(function (id) {
      return keep[String(id)];
    });
    syncMeta(g);
    return g;
  }

  function asDeterministicComplete(fa) {
    var info = analyzeType(fa);
    var dfa = info.isNfa ? subsetConstruct(fa) : syncMeta(cloneFA(fa));
    dfa = restrictReachable(dfa);
    dfa = completeDFA(dfa);
    dfa = restrictReachable(dfa);
    return dfa;
  }

  function destOf(dfa, stateId, symbol) {
    var t = findTransition(dfa, stateId, symbol);
    return t ? t.to : null;
  }

  function partitionView(blocks) {
    return blocks.map(function (b) {
      return {
        id: b.id,
        members: b.members.slice(),
        colorIndex: b.colorIndex
      };
    });
  }

  function blockIndexOf(blocks, stateId) {
    var i;
    var j;
    for (i = 0; i < blocks.length; i++) {
      for (j = 0; j < blocks[i].members.length; j++) {
        if (String(blocks[i].members[j]) === String(stateId)) return i;
      }
    }
    return -1;
  }

  function membersLabel(dfa, members) {
    return '{' + labelsOf(dfa, members).join(',') + '}';
  }

  function buildMinDfaFromPartition(dfa, blocks) {
    var startBlock = null;
    var i;
    for (i = 0; i < blocks.length; i++) {
      if (blocks[i].members.some(function (m) { return String(m) === String(dfa.start); })) {
        startBlock = blocks[i];
        break;
      }
    }
    if (!startBlock && blocks[0]) startBlock = blocks[0];
    var acc = acceptSetOf(dfa);
    var states = [];
    var accepts = [];
    for (i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      var id = membersLabel(dfa, b.members);
      var isAcc = b.members.some(function (m) { return acc[String(m)]; });
      var isStart = startBlock && b.id === startBlock.id;
      states.push(makeDfaState(id, id, isAcc, isStart, 0, 0));
      if (isAcc) accepts.push(id);
    }
    var alphabet = alphabetOf(dfa);
    var transitions = [];
    var seq = 0;
    for (i = 0; i < blocks.length; i++) {
      var fromId = membersLabel(dfa, blocks[i].members);
      var rep = blocks[i].members[0];
      var a;
      for (a = 0; a < alphabet.length; a++) {
        var dest = destOf(dfa, rep, alphabet[a]);
        var destIdx = dest == null ? -1 : blockIndexOf(blocks, dest);
        var toId = destIdx >= 0 ? membersLabel(dfa, blocks[destIdx].members) : fromId;
        transitions.push({
          id: 'm' + seq++,
          from: fromId,
          to: toId,
          symbol: alphabet[a]
        });
      }
    }
    var minDfa = {
      states: states,
      transitions: transitions,
      alphabet: alphabet.slice(),
      start: startBlock ? membersLabel(dfa, startBlock.members) : (states[0] ? states[0].id : null),
      accepts: uniqueSorted(accepts),
      tests: (dfa.tests || []).map(function (t) {
        return { input: t.input, expected: t.expected };
      })
    };
    syncMeta(minDfa);
    layoutCircle(minDfa, 280, 200, 120);
    return minDfa;
  }

  function buildHopcroftSteps(fa) {
    var original = syncMeta(cloneFA(fa));
    var dfa = asDeterministicComplete(original);
    var alphabet = alphabetOf(dfa);
    var acc = acceptSetOf(dfa);
    var accepting = [];
    var rejecting = [];
    var i;
    for (i = 0; i < dfa.states.length; i++) {
      if (acc[String(dfa.states[i].id)]) accepting.push(dfa.states[i].id);
      else rejecting.push(dfa.states[i].id);
    }
    accepting = uniqueSorted(accepting);
    rejecting = uniqueSorted(rejecting);

    var nextColor = 0;
    var nextPid = 0;
    var blocks = [];
    if (accepting.length) {
      blocks.push({ id: 'P' + nextPid++, members: accepting, colorIndex: nextColor++ });
    }
    if (rejecting.length) {
      blocks.push({ id: 'P' + nextPid++, members: rejecting, colorIndex: nextColor++ });
    }

    var steps = [];
    var stepNo = 0;
    function pushHop(kind, splitter, splitDetail, message, minDfa) {
      steps.push({
        step: stepNo++,
        kind: kind,
        partition: partitionView(blocks),
        splitter: splitter,
        splitDetail: splitDetail,
        message: message,
        minDfa: minDfa ? cloneFA(minDfa) : null
      });
    }

    pushHop(
      'init',
      null,
      null,
      '初始划分：接受态 ' +
        membersLabel(dfa, accepting) +
        ' 与非接受态 ' +
        membersLabel(dfa, rejecting),
      null
    );

    var guard = 0;
    var changed = true;
    while (changed && guard < 10000) {
      guard++;
      changed = false;
      var bi;
      var ai;
      scan:
      for (bi = 0; bi < blocks.length; bi++) {
        for (ai = 0; ai < alphabet.length; ai++) {
          var block = blocks[bi];
          var sym = alphabet[ai];
          var groups = [];
          var groupIndex = Object.create(null);
          var m;
          for (m = 0; m < block.members.length; m++) {
            var sid = block.members[m];
            var dest = destOf(dfa, sid, sym);
            var destBlock = dest == null ? -1 : blockIndexOf(blocks, dest);
            var gk = String(destBlock);
            if (groupIndex[gk] == null) {
              groupIndex[gk] = groups.length;
              groups.push({ destBlock: destBlock, members: [sid] });
            } else {
              groups[groupIndex[gk]].members.push(sid);
            }
          }
          var splitter = { blockMembers: block.members.slice(), symbol: sym };
          if (groups.length <= 1) {
            pushHop(
              'nosplit',
              splitter,
              null,
              '块 ' + membersLabel(dfa, block.members) + ' 在符号 ' + sym + ' 上目标同属一块，不拆分',
              null
            );
            continue;
          }
          groups.forEach(function (g) {
            g.members = uniqueSorted(g.members);
          });
          groups.sort(function (a, b) {
            return cmpId(a.members[0], b.members[0]);
          });
          var kept = groups[0].members.slice();
          var moved = [];
          var gi;
          for (gi = 1; gi < groups.length; gi++) {
            moved = moved.concat(groups[gi].members);
          }
          moved = uniqueSorted(moved);
          var newBlocks = [];
          for (i = 0; i < blocks.length; i++) {
            if (i !== bi) newBlocks.push(blocks[i]);
            else {
              newBlocks.push({
                id: block.id,
                members: kept,
                colorIndex: block.colorIndex
              });
              for (gi = 1; gi < groups.length; gi++) {
                newBlocks.push({
                  id: 'P' + nextPid++,
                  members: groups[gi].members.slice(),
                  colorIndex: nextColor++
                });
              }
            }
          }
          blocks = newBlocks;
          pushHop(
            'split',
            splitter,
            {
              from: block.members.slice(),
              kept: kept,
              moved: moved,
              reason:
                '块 ' +
                membersLabel(dfa, block.members) +
                ' 读入 ' +
                sym +
                ' 后落入不同等价类，拆出 ' +
                membersLabel(dfa, moved)
            },
            '按符号 ' + sym + ' 拆分 ' + membersLabel(dfa, block.members),
            null
          );
          changed = true;
          break scan;
        }
      }
    }

    var minDfa = buildMinDfaFromPartition(dfa, blocks);
    var before = dfa.states.length;
    var after = minDfa.states.length;
    pushHop(
      'done',
      null,
      null,
      '分区细化结束：' + before + ' → ' + after + ' 个状态',
      minDfa
    );
    return {
      steps: steps,
      dfa: cloneFA(dfa),
      minDfa: minDfa,
      stats: {
        before: before,
        after: after,
        reduction: before ? (before - after) / before : 0
      }
    };
  }

  function hopcroftMinimize(fa) {
    return cloneFA(buildHopcroftSteps(fa).minDfa);
  }

  function checkEquivalence(faA, faB, inputs) {
    var list = inputs || [];
    var mismatches = [];
    var i;
    for (i = 0; i < list.length; i++) {
      var input = list[i] == null ? '' : String(list[i]);
      var a = accepts(faA, input);
      var b = accepts(faB, input);
      if (a !== b) mismatches.push({ input: input, a: a, b: b });
    }
    return { equivalent: mismatches.length === 0, mismatches: mismatches };
  }

  function languageEquivalent(faA, faB) {
    var A = asDeterministicComplete(faA);
    var B = asDeterministicComplete(faB);
    var accA = acceptSetOf(A);
    var accB = acceptSetOf(B);
    var alphabet = uniqueSorted(alphabetOf(A).concat(alphabetOf(B)));
    function pairKey(a, b) {
      return String(a) + '\u0001' + String(b);
    }
    var startA = A.start;
    var startB = B.start;
    if (startA == null || startB == null) {
      var emptyA = startA == null ? false : !!accA[String(startA)];
      var emptyB = startB == null ? false : !!accB[String(startB)];
      if (emptyA !== emptyB) return { equivalent: false, counterexample: '' };
      return { equivalent: emptyA === emptyB, counterexample: emptyA === emptyB ? null : '' };
    }
    var queue = [{ a: startA, b: startB, path: '' }];
    var seen = Object.create(null);
    seen[pairKey(startA, startB)] = true;
    var qi = 0;
    while (qi < queue.length) {
      var cur = queue[qi++];
      var aAcc = !!accA[String(cur.a)];
      var bAcc = !!accB[String(cur.b)];
      if (aAcc !== bAcc) {
        return { equivalent: false, counterexample: cur.path };
      }
      var i;
      for (i = 0; i < alphabet.length; i++) {
        var sym = alphabet[i];
        var na = destOf(A, cur.a, sym);
        var nb = destOf(B, cur.b, sym);
        if (na == null || nb == null) continue;
        var k = pairKey(na, nb);
        if (!seen[k]) {
          seen[k] = true;
          queue.push({ a: na, b: nb, path: cur.path + sym });
        }
      }
    }
    return { equivalent: true, counterexample: null };
  }

  function layoutCircle(fa, cx, cy, r) {
    fa = fa || { states: [] };
    cx = typeof cx === 'number' ? cx : 280;
    cy = typeof cy === 'number' ? cy : 200;
    r = typeof r === 'number' ? r : 140;
    var n = fa.states.length;
    var i;
    if (n === 1) {
      fa.states[0].x = cx;
      fa.states[0].y = cy;
      return fa;
    }
    for (i = 0; i < n; i++) {
      var ang = -Math.PI / 2 + (2 * Math.PI * i) / n;
      fa.states[i].x = cx + r * Math.cos(ang);
      fa.states[i].y = cy + r * Math.sin(ang);
    }
    return fa;
  }

  function layoutLayered(fa) {
    fa = fa || { states: [], transitions: [] };
    var start = fa.start;
    var i;
    if (start == null) {
      for (i = 0; i < fa.states.length; i++) {
        if (fa.states[i].start) {
          start = fa.states[i].id;
          break;
        }
      }
    }
    var layerOf = Object.create(null);
    var layers = [];
    if (start != null) {
      var q = [start];
      layerOf[String(start)] = 0;
      var qi = 0;
      while (qi < q.length) {
        var cur = q[qi++];
        var L = layerOf[String(cur)];
        if (!layers[L]) layers[L] = [];
        layers[L].push(cur);
        var j;
        for (j = 0; j < fa.transitions.length; j++) {
          var t = fa.transitions[j];
          if (String(t.from) === String(cur) && layerOf[String(t.to)] == null) {
            layerOf[String(t.to)] = L + 1;
            q.push(t.to);
          }
        }
      }
    }
    var unreachable = [];
    for (i = 0; i < fa.states.length; i++) {
      if (layerOf[String(fa.states[i].id)] == null) unreachable.push(fa.states[i].id);
    }
    if (unreachable.length) {
      var extra = layers.length;
      layers[extra] = unreachable;
      for (i = 0; i < unreachable.length; i++) layerOf[String(unreachable[i])] = extra;
    }
    var map = stateById(fa);
    var dx = 160;
    var dy = 90;
    var x0 = 90;
    var y0 = 180;
    var li;
    for (li = 0; li < layers.length; li++) {
      var col = layers[li] || [];
      col = uniqueSorted(col);
      var n = col.length;
      for (i = 0; i < n; i++) {
        var st = map[String(col[i])];
        if (!st) continue;
        st.x = x0 + li * dx;
        st.y = y0 + (i - (n - 1) / 2) * dy;
      }
    }
    return fa;
  }

  function nextStateId(fa) {
    fa = fa || { states: [] };
    var max = -1;
    var i;
    for (i = 0; i < fa.states.length; i++) {
      var m = String(fa.states[i].id).match(/(\d+)$/);
      if (m) {
        var n = Number(m[1]);
        if (n > max) max = n;
      }
    }
    if (max < 0) return fa.states.length ? 'q' + fa.states.length : 'q0';
    return 'q' + (max + 1);
  }

  return {
    cloneFA: cloneFA,
    isEpsilon: isEpsilon,
    alphabetOf: alphabetOf,
    analyzeType: analyzeType,
    epsilonClosure: epsilonClosure,
    move: move,
    simulate: simulate,
    accepts: accepts,
    buildSubsetSteps: buildSubsetSteps,
    subsetConstruct: subsetConstruct,
    completeDFA: completeDFA,
    reachableStates: reachableStates,
    buildHopcroftSteps: buildHopcroftSteps,
    hopcroftMinimize: hopcroftMinimize,
    checkEquivalence: checkEquivalence,
    languageEquivalent: languageEquivalent,
    layoutCircle: layoutCircle,
    layoutLayered: layoutLayered,
    nextStateId: nextStateId
  };
});
