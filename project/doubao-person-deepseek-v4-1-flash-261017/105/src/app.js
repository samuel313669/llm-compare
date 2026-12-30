/* =====================================================================
   CRDT Sync Lab · 应用层
   双端本地副本 · 虚拟网络模拟器 · 飞包动画 · 白盒透视台
   ===================================================================== */
(function () {
  'use strict';

  var C = window.CrdtCore;
  if (!C) throw new Error('CrdtCore kernel is missing');

  // ---------- 基础工具 ----------
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }
  var SITES = ['A', 'B'];
  var OTHER = { A: 'B', B: 'A' };
  var NAMES = { A: 'Alice', B: 'Bob' };
  function cpArr(s) { return Array.from(String(s)); }
  function cpLen(s) { return Array.from(String(s)).length; }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function randInt(min, max) { return min + Math.floor(Math.random() * (max - min + 1)); }
  function shuffleArr(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  // 恶劣网络排序：先随机打乱；若打乱后所有同站点的后继包仍排在前驱包之后（纯巧合），
  // 则刻意交换一对同站点包，确保后续一定能观察到“后继先到 → 因果暂存(held) → 前驱到达后连锁应用”。
  function adversarialOrder(packets) {
    var a = shuffleArr(packets);
    for (var i = 0; i < a.length; i++) {
      for (var j = i + 1; j < a.length; j++) {
        if (a[i].op.site === a[j].op.site && a[i].op.clock > a[j].op.clock) return a;
      }
    }
    for (var x = 0; x < a.length; x++) {
      for (var y = x + 1; y < a.length; y++) {
        if (a[x].op.site === a[y].op.site && a[x].op.clock < a[y].op.clock) {
          var t = a[x]; a[x] = a[y]; a[y] = t;
          return a;
        }
      }
    }
    return a;
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }
  function displayChar(ch) {
    if (ch === ' ') return '␣';
    if (ch === '\n') return '↵';
    return ch;
  }

  var PRESET_TEXT = [
    '《协同笔记 · 第 07 稿》',
    '',
    '凌晨两点，机房的灯还亮着。Alice 与 Bob 隔着看不见的网络，在同一页文档上各自落笔。',
    '',
    'RGA 把每个字符都变成一枚带着 {Lamport@Site} 印记的节点：插入循着 originId 找到锚点，删除不抹去记忆，只立一块墓碑（Tombstone）。',
    '',
    '现在轮到你了：断开网络，在同一位置同时敲下不同的句子；再点「恢复联网一键合并」，看分叉文本毫秒间收敛为唯一答案。'
  ].join('\n');
  function presetAuthor(line) { return (line === 2 || line === 6) ? 'B' : 'A'; }

  var STATUS_LABEL = { queued: '待发送', inflight: '飞行中', held: '因果暂存', delivered: '已投递' };

  // ---------- DOM 引用 ----------
  var dom = {
    stage: $('#stage'), fxLayer: $('#fx-layer'),
    badge: $('#badge'), badgeStatus: $('#badge-status'), hashAlice: $('#hash-alice'), hashBob: $('#hash-bob'),
    topLinkState: $('#top-link-state'),
    banner: $('#offline-banner'), bannerSub: $('#banner-sub'), bannerA: $('#banner-alice-count'), bannerB: $('#banner-bob-count'),
    panel: { A: $('#panel-alice'), B: $('#panel-bob') },
    wrap: { A: $('#wrap-alice'), B: $('#wrap-bob') },
    doc: { A: $('#doc-alice'), B: $('#doc-bob') },
    empty: { A: $('#empty-alice'), B: $('#empty-bob') },
    caret: { A: $('#caret-a-in-b'), B: $('#caret-b-in-a') },
    status: { A: $('#status-alice'), B: $('#status-bob') },
    clock: { A: $('#clock-alice'), B: $('#clock-bob') },
    metaChars: { A: $('#meta-chars-alice'), B: $('#meta-chars-bob') },
    metaNodes: { A: $('#meta-nodes-alice'), B: $('#meta-nodes-bob') },
    metaTombs: { A: $('#meta-tombs-alice'), B: $('#meta-tombs-bob') },
    metaClock: { A: $('#meta-clock-alice'), B: $('#meta-clock-bob') },
    metaOutbox: { A: $('#meta-outbox-alice'), B: $('#meta-outbox-bob') },
    consoleEl: $('#network-console'), consoleStatus: $('#console-status'), consoleStatusText: $('#console-status-text'),
    modeBtns: $$('.mode-btn'),
    btnMerge: $('#btn-merge'), mergeSub: $('#merge-sub'),
    linkVisual: $('#link-visual'),
    statQueue: $('#stat-queue'), statInflight: $('#stat-inflight'), statHeld: $('#stat-held'), statDup: $('#stat-dup'),
    advToggle: $('#adv-toggle'),
    btnDemo: $('#btn-demo'), demoTrace: $('#demo-trace'), demoStepText: $('#demo-step-text'), demoSteps: $$('.dstep'),
    itabs: $$('.itab'),
    tabBadgeChain: $('#tab-badge-chain'), tabBadgeOps: $('#tab-badge-ops'),
    seqStat: $('#seq-stat'), btnGc: $('#btn-gc'),
    paneChain: $('#pane-chain'), paneOplog: $('#pane-oplog'),
    lane: { A: $('#lane-alice'), B: $('#lane-bob') },
    laneStats: { A: $('#lane-stats-alice'), B: $('#lane-stats-bob') },
    chain: { A: $('#chain-alice'), B: $('#chain-bob') },
    oplogBody: $('#oplog-body'),
    toastStack: $('#toast-stack')
  };

  // ---------- 应用状态 ----------
  var state = {
    replicas: { A: null, B: null },
    mode: 'online',              // online | slow | offline
    adversarial: false,          // 随机乱序 & 重复投递
    queues: { A: [], B: [] },    // 离线发件箱（待发送）
    inflight: [],                // 在途数据包
    log: [],                     // { kind:'op', op, status, duplicates, createdAt, serial } | { kind:'sys', ... }
    logIndex: new Map(),         // op.id -> entry
    cursor: {
      A: { anchorId: null, offset: 0, endAnchorId: null, endOffset: 0, valid: false },
      B: { anchorId: null, offset: 0, endAnchorId: null, endOffset: 0, valid: false }
    },
    fresh: { A: new Set(), B: new Set() },
    composing: { A: false, B: false },
    pendingRender: { A: false, B: false },
    activeTab: 'chain',
    demoRunning: false,
    epoch: 0,
    timers: new Set(),
    packetSeq: 0,
    opSerial: 0,
    stats: { duplicates: 0, heldEver: 0 },
    gcCount: 0,
    prevConverged: true,
    divergeAt: 0,
    followChain: { A: true, B: true },
    rafCaret: 0
  };

  // ---------- 通知 ----------
  function toast(msg, type) {
    var el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.textContent = msg;
    dom.toastStack.appendChild(el);
    setTimeout(function () { el.classList.add('out'); }, 2400);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2760);
    while (dom.toastStack.children.length > 3) dom.toastStack.removeChild(dom.toastStack.firstChild);
  }

  // ---------- 可取消定时器（reset 时整个 epoch 失效） ----------
  function netTimeout(fn, ms) {
    var epoch = state.epoch;
    var id = setTimeout(function () {
      state.timers.delete(id);
      if (epoch !== state.epoch) return;
      fn();
    }, ms);
    state.timers.add(id);
    return id;
  }
  function clearNetTimers() {
    state.epoch++;
    state.timers.forEach(function (id) { clearTimeout(id); });
    state.timers.clear();
    PacketFX.cancelAll();
  }
  function wait(ms) { return new Promise(function (resolve) { netTimeout(resolve, ms); }); }
  function waitFor(cond, timeout) {
    return new Promise(function (resolve) {
      var t0 = performance.now();
      (function poll() {
        if (cond()) return resolve(true);
        if (performance.now() - t0 >= timeout) return resolve(false);
        netTimeout(poll, 45);
      })();
    });
  }

  // ---------- 数据包飞行动画（二次贝塞尔 + rAF） ----------
  var PacketFX = (function () {
    var active = [];
    function cancelAll() {
      for (var i = 0; i < active.length; i++) {
        var a = active[i];
        a.cancelled = true;
        if (a.raf) cancelAnimationFrame(a.raf);
        if (a.el && a.el.parentNode) a.el.parentNode.removeChild(a.el);
      }
      active = [];
    }
    function bezier(p0, p1, p2, t) {
      var u = 1 - t;
      return {
        x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
        y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y
      };
    }
    function spawn(pkt, duration) {
      if (!dom.stage || !dom.fxLayer) return;
      var sr = dom.stage.getBoundingClientRect();
      var fromPanel = dom.panel[pkt.from], toPanel = dom.panel[pkt.to];
      if (!fromPanel || !toPanel) return;
      var fr = fromPanel.getBoundingClientRect(), tr = toPanel.getBoundingClientRect();
      if (fr.width === 0 || tr.width === 0) return; // 窄屏单列布局下不强行飞越
      var op = pkt.op;
      var seed = (op.clock * 37 + (pkt.from === 'A' ? 11 : 29) + (pkt.isDup ? 53 : 0)) % 70;
      var start = { x: fr.right - sr.left - 38, y: fr.top - sr.top + 104 + (seed - 35) * 0.95 };
      var end = { x: tr.left - sr.left + 38, y: tr.top - sr.top + 104 + (((seed * 7) % 70) - 35) * 0.95 };
      var mid = { x: (start.x + end.x) / 2, y: Math.min(start.y, end.y) - 46 - (seed % 26) + (pkt.isDup ? 34 : 0) };
      var el = document.createElement('div');
      el.className = 'packet from-' + pkt.from + (pkt.isDup ? ' dup' : '');
      var desc;
      if (op.type === 'INS') desc = "'" + displayChar(op.char) + "'";
      else desc = '†' + op.targetId;
      el.innerHTML = '<span class="pkt-dot"></span><span class="pkt-type">' + op.type + '</span>' +
        '<span class="pkt-op">' + escapeHtml(desc) + '</span>' +
        '<span class="pkt-id">' + escapeHtml(op.id) + (pkt.isDup ? ' ×2' : '') + '</span>';
      dom.fxLayer.appendChild(el);
      var item = { el: el, raf: 0, cancelled: false };
      active.push(item);
      var t0 = performance.now();
      var dur = Math.max(260, duration || 430);
      var dir = pkt.from === 'A' ? 1 : -1;
      function frame(now) {
        if (item.cancelled) return;
        var t = Math.min(1, (now - t0) / dur);
        var e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        var pos = bezier(start, mid, end, e);
        var rot = Math.sin(t * Math.PI) * 5 * dir * (pkt.isDup ? -0.9 : 1);
        var scale = 0.82 + 0.18 * Math.min(1, t * 7);
        var opac = (t < 0.07 ? t / 0.07 : t > 0.9 ? (1 - t) / 0.1 : 1) * (pkt.isDup ? 0.78 : 1);
        el.style.transform = 'translate(' + pos.x.toFixed(1) + 'px,' + pos.y.toFixed(1) + 'px) translate(-50%,-50%) rotate(' + rot.toFixed(2) + 'deg) scale(' + scale.toFixed(2) + ')';
        el.style.opacity = opac.toFixed(2);
        if (t < 1) {
          item.raf = requestAnimationFrame(frame);
        } else {
          item.raf = 0;
          if (el.parentNode) el.parentNode.removeChild(el);
          var idx = active.indexOf(item);
          if (idx !== -1) active.splice(idx, 1);
        }
      }
      item.raf = requestAnimationFrame(frame);
    }
    return { spawn: spawn, cancelAll: cancelAll };
  })();

  // =====================================================================
  // 光标 / 选区映射（DOM 可见字符偏移 <-> CRDT 节点锚点）
  // =====================================================================
  function cpLenBefore(doc, node, offset) {
    var r = document.createRange();
    r.selectNodeContents(doc);
    r.setEnd(node, offset);
    return cpLen(r.toString());
  }

  function readDomSelection(site) {
    var doc = dom.doc[site];
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    var range = sel.getRangeAt(0);
    if (!doc.contains(range.startContainer) || !doc.contains(range.endContainer)) return null;
    var start, end;
    try {
      start = cpLenBefore(doc, range.startContainer, range.startOffset);
      end = cpLenBefore(doc, range.endContainer, range.endOffset);
    } catch (e) { return null; }
    if (end < start) { var t = start; start = end; end = t; }
    var spans = doc.children;
    function anchorOf(idx) {
      return (idx > 0 && spans[idx - 1]) ? (spans[idx - 1].dataset.id || C.ROOT) : C.ROOT;
    }
    return { start: start, end: end, startAnchorId: anchorOf(start), endAnchorId: anchorOf(end) };
  }

  function resolveAnchorIndex(replica, anchorId, fallback) {
    var visible = replica.visibleNodes();
    if (anchorId === C.ROOT) return 0;
    if (!anchorId) return clamp(fallback, 0, visible.length);
    for (var i = 0; i < visible.length; i++) {
      if (visible[i].id === anchorId) return i + 1;
    }
    var count = 0;
    for (var j = 0; j < replica.seq.length; j++) {
      var n = replica.seq[j];
      if (!n.deleted) count++;
      if (n.id === anchorId) return count;
    }
    return clamp(fallback, 0, visible.length);
  }

  function peerCursorIndex(replica, cursor) {
    if (!cursor || cursor.valid !== true) return null;
    if (!cursor.anchorId || cursor.anchorId === C.ROOT) return 0;
    return resolveAnchorIndex(replica, cursor.anchorId, cursor.offset);
  }

  function pointForOffset(doc, idx) {
    var spans = doc.children;
    var len = spans.length;
    if (len === 0) return [doc, 0];
    if (idx >= len) {
      var last = spans[len - 1];
      var lt = (last.firstChild && last.firstChild.nodeType === 3) ? last.firstChild : last;
      return [lt, lt.nodeType === 3 ? lt.data.length : 0];
    }
    var span = spans[Math.max(0, idx)];
    var t = (span.firstChild && span.firstChild.nodeType === 3) ? span.firstChild : span;
    return [t, 0];
  }

  function setCaretRaw(site, offset) {
    var doc = dom.doc[site];
    var pos = clamp(offset, 0, doc.children.length);
    var pt = pointForOffset(doc, pos);
    var range = document.createRange();
    range.setStart(pt[0], pt[1]);
    range.collapse(true);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function setRangeRaw(site, start, end) {
    var doc = dom.doc[site];
    var len = doc.children.length;
    var s = clamp(start, 0, len);
    var e = clamp(Math.max(start, end), 0, len);
    var p1 = pointForOffset(doc, s);
    var p2 = pointForOffset(doc, e);
    var range = document.createRange();
    range.setStart(p1[0], p1[1]);
    range.setEnd(p2[0], p2[1]);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function setCaret(site, offset) {
    var doc = dom.doc[site];
    if (document.activeElement !== doc) doc.focus({ preventScroll: true });
    var len = doc.children.length;
    var pos = clamp(offset, 0, len);
    setCaretRaw(site, pos);
    var spans = doc.children;
    var anchor = (pos === 0 || !spans[pos - 1]) ? C.ROOT : spans[pos - 1].dataset.id;
    state.cursor[site] = { anchorId: anchor, offset: pos, endAnchorId: anchor, endOffset: pos, valid: true };
    scheduleRemoteCarets();
  }

  function setRangeSelection(site, start, end) {
    var doc = dom.doc[site];
    if (document.activeElement !== doc) doc.focus({ preventScroll: true });
    var len = doc.children.length;
    var s = clamp(start, 0, len);
    var e = clamp(Math.max(start, end), 0, len);
    setRangeRaw(site, s, e);
    var spans = doc.children;
    function anchorOf(idx) { return (idx > 0 && spans[idx - 1]) ? spans[idx - 1].dataset.id : C.ROOT; }
    state.cursor[site] = { anchorId: anchorOf(s), offset: s, endAnchorId: anchorOf(e), endOffset: e, valid: true };
    scheduleRemoteCarets();
  }

  function updateCursorFromDom(site) {
    var info = readDomSelection(site);
    if (!info) return;
    state.cursor[site] = {
      anchorId: info.startAnchorId, offset: info.start,
      endAnchorId: info.endAnchorId, endOffset: info.end, valid: true
    };
    scheduleRemoteCarets();
  }

  function scheduleRemoteCarets() {
    if (state.rafCaret) return;
    state.rafCaret = requestAnimationFrame(function () {
      state.rafCaret = 0;
      renderRemoteCarets();
    });
  }

  function renderRemoteCarets() {
    for (var k = 0; k < SITES.length; k++) {
      var owner = SITES[k];
      var el = dom.caret[owner];
      if (!el) continue;
      var targetSite = OTHER[owner];
      var replica = state.replicas[targetSite];
      if (!replica) { el.dataset.show = 'false'; continue; }
      var pos = peerCursorIndex(replica, state.cursor[owner]);
      if (pos === null) { el.dataset.show = 'false'; continue; }
      var wrap = dom.wrap[targetSite];
      var doc = dom.doc[targetSite];
      var spans = doc.children;
      var len = spans.length;
      var wrapRect = wrap.getBoundingClientRect();
      var padLeft = 20, padTop = 15;
      var x, y, h;
      if (len === 0) {
        x = padLeft; y = padTop; h = 23;
      } else if (pos < len) {
        var rect = spans[pos].getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) { x = padLeft; y = padTop; h = 23; }
        else {
          x = rect.left - wrapRect.left + wrap.scrollLeft;
          y = rect.top - wrapRect.top + wrap.scrollTop;
          h = Math.max(20, rect.height);
        }
      } else {
        var last = spans[len - 1];
        var lr = last.getBoundingClientRect();
        if (last.textContent === '\n') {
          x = padLeft; y = lr.bottom - wrapRect.top + wrap.scrollTop; h = 23;
        } else if (lr.width === 0 && lr.height === 0) {
          x = padLeft; y = padTop; h = 23;
        } else {
          x = lr.right - wrapRect.left + wrap.scrollLeft;
          y = lr.top - wrapRect.top + wrap.scrollTop;
          h = Math.max(20, lr.height);
        }
      }
      el.style.height = h + 'px';
      el.style.transform = 'translate(' + (x - 1).toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
      el.classList.toggle('label-below', y < 23);
      el.dataset.show = 'true';
      el.dataset.offline = String(state.mode === 'offline');
      var label = el.querySelector('.peer-caret-label');
      if (label) label.textContent = state.mode === 'offline' ? NAMES[owner] + ' · 离线' : NAMES[owner];
    }
  }

  // =====================================================================
  // 编辑器渲染与本地输入
  // =====================================================================
  function renderEditor(site) {
    if (state.composing[site]) { state.pendingRender[site] = true; return; }
    var doc = dom.doc[site];
    var replica = state.replicas[site];
    var hadFocus = document.activeElement === doc;
    var saved = hadFocus ? readDomSelection(site) : null;
    var visible = replica.visibleNodes();
    var fresh = state.fresh[site];
    var frag = document.createDocumentFragment();
    for (var i = 0; i < visible.length; i++) {
      var n = visible[i];
      var span = document.createElement('span');
      span.className = 'ch' + (fresh.has(n.id) ? ' fresh' : '');
      span.dataset.id = n.id;
      span.dataset.site = n.site;
      span.textContent = n.char;
      frag.appendChild(span);
    }
    doc.replaceChildren(frag);
    if (hadFocus && saved) {
      var ns = resolveAnchorIndex(replica, saved.startAnchorId, saved.start);
      var ne = resolveAnchorIndex(replica, saved.endAnchorId, saved.end);
      if (ns === ne) setCaretRaw(site, ns); else setRangeRaw(site, ns, ne);
      var spans = doc.children;
      function anchorOf(idx) { return (idx > 0 && spans[idx - 1]) ? spans[idx - 1].dataset.id : C.ROOT; }
      state.cursor[site] = { anchorId: anchorOf(ns), offset: ns, endAnchorId: anchorOf(ne), endOffset: ne, valid: true };
    }
    dom.empty[site].dataset.show = String(visible.length === 0);
    state.pendingRender[site] = false;
  }

  function commitLocalOps(site, ops) {
    if (!ops || !ops.length) return;
    for (var i = 0; i < ops.length; i++) {
      var op = ops[i];
      var entry = { kind: 'op', op: op, status: 'queued', duplicates: 0, createdAt: Date.now(), serial: ++state.opSerial };
      state.log.push(entry);
      state.logIndex.set(op.id, entry);
    }
    if (state.mode === 'offline') {
      Array.prototype.push.apply(state.queues[site], ops);
    } else {
      sendOps(site, ops);
    }
  }

  function insertTextAtSelection(site, text) {
    var replica = state.replicas[site];
    var chars = cpArr(text);
    if (!chars.length) return;
    var doc = dom.doc[site];
    if (document.activeElement !== doc) doc.focus({ preventScroll: true });
    var sel = readDomSelection(site);
    var len = replica.visibleNodes().length;
    if (!sel) sel = { start: len, end: len };
    var start = clamp(sel.start, 0, len);
    var end = clamp(Math.max(sel.start, sel.end), 0, len);
    var ops = [];
    if (end > start) Array.prototype.push.apply(ops, replica.localDeleteRange(start, end));
    var visible = replica.visibleNodes();
    var anchor = start === 0 ? C.ROOT : visible[start - 1].id;
    for (var i = 0; i < chars.length; i++) {
      var op = replica.localInsert(anchor, chars[i]);
      ops.push(op);
      anchor = op.id;
    }
    commitLocalOps(site, ops);
    renderAll();
    setCaret(site, Math.min(start + chars.length, dom.doc[site].children.length));
    renderRemoteCarets();
  }

  function deleteSelection(site, dir) {
    var replica = state.replicas[site];
    var visible = replica.visibleNodes();
    var n = visible.length;
    var sel = readDomSelection(site);
    if (!sel) return;
    var start = clamp(sel.start, 0, n);
    var end = clamp(Math.max(sel.start, sel.end), 0, n);
    if (start === end) {
      if (dir === 'backward') { if (start === 0) return; start -= 1; }
      else if (dir === 'forward') { if (end >= n) return; end += 1; }
      else if (dir === 'wordBackward') {
        var i = start;
        while (i > 0 && /\s/.test(visible[i - 1].char)) i--;
        while (i > 0 && !/\s/.test(visible[i - 1].char)) i--;
        if (i === start) return;
        start = i;
      } else if (dir === 'wordForward') {
        var i2 = end;
        while (i2 < n && !/\s/.test(visible[i2].char)) i2++;
        while (i2 < n && /\s/.test(visible[i2].char)) i2++;
        if (i2 === end) return;
        end = i2;
      } else if (dir === 'lineBackward') {
        var i3 = start;
        while (i3 > 0 && visible[i3 - 1].char !== '\n') i3--;
        if (i3 === start) return;
        start = i3;
      } else if (dir === 'lineForward') {
        var i4 = end;
        while (i4 < n && visible[i4].char !== '\n') i4++;
        if (i4 < n) i4 += 1;
        if (i4 === end) return;
        end = i4;
      } else { return; }
    }
    if (end <= start) return;
    var ops = replica.localDeleteRange(start, end);
    if (!ops.length) return;
    commitLocalOps(site, ops);
    renderAll();
    setCaret(site, start);
    renderRemoteCarets();
  }

  function getSelectedText(site) {
    var sel = readDomSelection(site);
    if (!sel || sel.end <= sel.start) return '';
    return cpArr(state.replicas[site].visibleString()).slice(sel.start, sel.end).join('');
  }

  function reconcileFromDom(site) {
    var doc = dom.doc[site];
    var replica = state.replicas[site];
    var domStr = doc.textContent || '';
    var modelStr = replica.visibleString();
    if (domStr === modelStr) {
      var spans = doc.children;
      var ok = spans.length === cpLen(modelStr);
      if (ok) {
        for (var i = 0; i < spans.length; i++) {
          if (!spans[i].classList || !spans[i].classList.contains('ch')) { ok = false; break; }
        }
      }
      if (!ok) renderAll();
      return false;
    }
    var diff = C.diffCodePoints(modelStr, domStr);
    var ops = [];
    if (diff.removed.length) Array.prototype.push.apply(ops, replica.localDeleteRange(diff.prefix, diff.prefix + diff.removed.length));
    var visible = replica.visibleNodes();
    var anchor = diff.prefix === 0 ? C.ROOT : visible[Math.min(diff.prefix - 1, visible.length - 1)].id;
    for (var k = 0; k < diff.inserted.length; k++) {
      var op = replica.localInsert(anchor, diff.inserted[k]);
      ops.push(op);
      anchor = op.id;
    }
    if (ops.length) commitLocalOps(site, ops);
    renderAll();
    setCaret(site, diff.prefix + diff.inserted.length);
    renderRemoteCarets();
    return true;
  }

  function handleBeforeInput(site, e) {
    var doc = dom.doc[site];
    if (document.activeElement !== doc) return;
    var type = e.inputType || '';
    // IME 合成期间让浏览器自由绘制候选文本，compositionend 时统一 diff 对齐
    if (state.composing[site] || e.isComposing) return;
    if (type === 'insertText') {
      e.preventDefault();
      if (e.data) insertTextAtSelection(site, e.data);
      else if (e.dataTransfer) {
        var t = e.dataTransfer.getData('text/plain');
        if (t) insertTextAtSelection(site, t);
      }
      return;
    }
    if (type === 'insertReplacementText' || type === 'insertFromComposition') {
      e.preventDefault();
      if (e.data) insertTextAtSelection(site, e.data);
      else reconcileFromDom(site);
      return;
    }
    if (type === 'insertParagraph' || type === 'insertLineBreak') {
      e.preventDefault();
      insertTextAtSelection(site, '\n');
      return;
    }
    if (type === 'deleteContentBackward') { e.preventDefault(); deleteSelection(site, 'backward'); return; }
    if (type === 'deleteContentForward') { e.preventDefault(); deleteSelection(site, 'forward'); return; }
    if (type === 'deleteWordBackward') { e.preventDefault(); deleteSelection(site, 'wordBackward'); return; }
    if (type === 'deleteWordForward') { e.preventDefault(); deleteSelection(site, 'wordForward'); return; }
    if (type === 'deleteSoftLineBackward' || type === 'deleteHardLineBackward') { e.preventDefault(); deleteSelection(site, 'lineBackward'); return; }
    if (type === 'deleteSoftLineForward' || type === 'deleteHardLineForward') { e.preventDefault(); deleteSelection(site, 'lineForward'); return; }
    if (type === 'deleteByCut' || type === 'deleteByDrag') { e.preventDefault(); deleteSelection(site, 'forward'); return; }
    if (type === 'historyUndo' || type === 'historyRedo') {
      e.preventDefault();
      toast('演示台聚焦 CRDT 收敛：请用退格删除，或点击自动演示重置', 'warn');
      return;
    }
    if (type === 'insertFromPaste' || type === 'insertFromDrop') return; // 交给 paste / drop 事件或回退对齐
    if (type) e.preventDefault();
  }

  function bindEditor(site) {
    var doc = dom.doc[site];
    doc.addEventListener('beforeinput', function (e) { handleBeforeInput(site, e); });
    doc.addEventListener('input', function (e) {
      if (state.composing[site] || e.isComposing) return;
      reconcileFromDom(site);
    });
    doc.addEventListener('compositionstart', function () { state.composing[site] = true; });
    doc.addEventListener('compositionend', function () {
      state.composing[site] = false;
      var changed = reconcileFromDom(site);
      if (!changed) {
        state.pendingRender[site] = false;
        renderAll();
        updateCursorFromDom(site);
      }
      renderRemoteCarets();
    });
    doc.addEventListener('paste', function (e) {
      e.preventDefault();
      var text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
      if (text) insertTextAtSelection(site, text);
    });
    doc.addEventListener('cut', function (e) {
      e.preventDefault();
      var text = getSelectedText(site);
      if (text && e.clipboardData) e.clipboardData.setData('text/plain', text);
      deleteSelection(site, 'forward');
    });
    doc.addEventListener('copy', function (e) {
      var text = getSelectedText(site);
      if (text && e.clipboardData) {
        e.preventDefault();
        e.clipboardData.setData('text/plain', text);
      }
    });
    doc.addEventListener('drop', function (e) { e.preventDefault(); });
    doc.addEventListener('dragstart', function (e) { e.preventDefault(); });
    doc.addEventListener('focus', function () { updateCursorFromDom(site); renderRemoteCarets(); });
    doc.addEventListener('keyup', function () { updateCursorFromDom(site); });
    doc.addEventListener('mouseup', function () { setTimeout(function () { updateCursorFromDom(site); }, 0); });
  }

  // =====================================================================
  // 虚拟网络：发送、在途、投递、乱序/重复、合并
  // =====================================================================
  function totalQueued() { return state.queues.A.length + state.queues.B.length; }
  function totalPending() {
    var n = totalQueued();
    for (var i = 0; i < state.inflight.length; i++) if (!state.inflight[i].isDup) n++;
    return n;
  }

  function sendOps(from, ops) {
    var list = ops.slice();
    if (state.adversarial && list.length > 1) list = adversarialOrder(list);
    var latency = state.mode === 'slow' ? 800 : 0;
    for (var i = 0; i < list.length; i++) {
      var op = list[i];
      var entry = state.logIndex.get(op.id);
      var delay = latency;
      if (state.mode === 'slow' && state.adversarial) delay = Math.max(140, 800 + randInt(-260, 340));
      schedulePacket({ from: from, to: OTHER[from], op: op, entry: entry }, Math.max(0, delay));
    }
  }

  function schedulePacket(p, delay) {
    var pkt = {
      id: 'pk' + (++state.packetSeq), from: p.from, to: p.to, op: p.op, entry: p.entry, isDup: false
    };
    state.inflight.push(pkt);
    if (p.entry && p.entry.status !== 'delivered') p.entry.status = 'inflight';
    PacketFX.spawn(pkt, Math.max(430, delay));
    netTimeout(function () { deliverPacket(pkt); }, delay);
    if (state.adversarial) {
      var dupDelay = delay + randInt(110, 280);
      var dup = {
        id: 'pk' + (++state.packetSeq), from: p.from, to: p.to, op: p.op, entry: p.entry, isDup: true
      };
      state.inflight.push(dup);
      PacketFX.spawn(dup, Math.max(430, dupDelay));
      netTimeout(function () { deliverPacket(dup); }, dupDelay);
    }
  }

  function markFresh(site, ids) {
    for (var i = 0; i < ids.length; i++) state.fresh[site].add(ids[i]);
    netTimeout(function () {
      for (var j = 0; j < ids.length; j++) state.fresh[site].delete(ids[j]);
    }, 1300);
  }

  function pulsePanel(site) {
    var el = dom.panel[site];
    if (!el) return;
    el.classList.remove('pulse-in');
    void el.offsetWidth;
    el.classList.add('pulse-in');
    setTimeout(function () { el.classList.remove('pulse-in'); }, 640);
  }

  function deliverPacket(pkt) {
    var idx = state.inflight.indexOf(pkt);
    if (idx !== -1) state.inflight.splice(idx, 1);
    var targetSite = pkt.to;
    var replica = state.replicas[targetSite];
    var entry = state.logIndex.get(pkt.op.id);
    var res = replica.receive(pkt.op);
    if (res.status === 'duplicate') {
      state.stats.duplicates++;
      if (entry) entry.duplicates = (entry.duplicates || 0) + 1;
    } else if (res.status === 'held') {
      state.stats.heldEver++;
      if (entry) entry.status = 'held';
    } else {
      var ids = [];
      for (var i = 0; i < res.applied.length; i++) {
        var op = res.applied[i];
        ids.push(op.id);
        var e = state.logIndex.get(op.id);
        if (e && e.kind === 'op') e.status = 'delivered';
      }
      markFresh(targetSite, ids);
      if (entry) entry.status = 'delivered';
    }
    pulsePanel(targetSite);
    renderAll();
  }

  function flushQueues(opts) {
    opts = opts || {};
    var latency = state.mode === 'slow' ? 800 : 0;
    var packets = [];
    for (var s = 0; s < SITES.length; s++) {
      var from = SITES[s];
      var q = state.queues[from].splice(0);
      for (var i = 0; i < q.length; i++) {
        packets.push({ from: from, to: OTHER[from], op: q[i], entry: state.logIndex.get(q[i].id) });
      }
    }
    if (!packets.length) return 0;
    var list = state.adversarial ? adversarialOrder(packets) : packets;
    for (var k = 0; k < list.length; k++) {
      var delay;
      if (opts.merge) {
        // 按乱序后的队列次序依次到达（叠加小幅抖动）：既保留随机性，又让乱序真正落在投递时刻上
        delay = state.adversarial ? (470 + Math.min(k, 20) * 22 + randInt(0, 70)) : (420 + Math.min(k, 18) * 24 + randInt(0, 50));
      } else {
        delay = state.mode === 'slow' ? Math.max(160, 800 + (state.adversarial ? randInt(-280, 300) : 0)) : 0;
      }
      schedulePacket(list[k], Math.max(0, delay));
    }
    return packets.length;
  }

  function setMode(mode, opts) {
    opts = opts || {};
    if (!opts.force && state.demoRunning) return;
    if (mode !== 'online' && mode !== 'slow' && mode !== 'offline') return;
    var prev = state.mode;
    if (prev === mode) {
      if (mode === 'offline' && !opts.silent) toast('当前已是断网离线分区模式', 'warn');
      return;
    }
    state.mode = mode;
    applyModeUI();
    if (prev === 'offline' && mode !== 'offline') flushQueues({ merge: !!opts.merge });
    renderAll();
    if (opts.silent) return;
    if (mode === 'offline') toast('已断网：分区离线，两端修改进入本地发件箱', 'warn');
    else if (mode === 'slow') toast('已切换：高延迟慢网（每包 800ms 延迟）', 'warn');
    else toast('已切换：在线实时同步', 'ok');
  }

  function syncAndMerge(opts) {
    opts = opts || {};
    if (!opts.force && state.demoRunning) return;
    var q = totalQueued();
    if (state.mode === 'offline') {
      state.mode = 'online';
      applyModeUI();
      flushQueues({ merge: true });
      renderAll();
      if (!opts.silent) toast(q > 0 ? '恢复联网：' + q + ' 个积压操作包交叉飞越对端，正在合并…' : '恢复联网：链路已恢复，两端内容一致', 'ok');
      return;
    }
    if (q > 0) {
      flushQueues({ merge: true });
      renderAll();
      if (!opts.silent) toast('重新发送 ' + q + ' 个积压操作包…', 'ok');
      return;
    }
    dom.badge.classList.remove('flash');
    void dom.badge.offsetWidth;
    dom.badge.classList.add('flash');
    if (!opts.silent) toast('两端已实时一致 · 哈希校验通过 ✓', 'ok');
    renderAll();
  }

  // =====================================================================
  // 经典并发冲突自动演示
  // =====================================================================
  function demoLocalInsert(site, index, text) {
    var ops = state.replicas[site].localInsertAt(index, text);
    commitLocalOps(site, ops);
  }
  function demoLocalDelete(site, index) {
    var op = state.replicas[site].localDeleteAt(index);
    if (op) commitLocalOps(site, [op]);
  }
  function updateDemoTrace(status, step, text) {
    dom.demoTrace.dataset.status = status;
    dom.demoStepText.textContent = text || '';
    for (var i = 0; i < dom.demoSteps.length; i++) {
      var el = dom.demoSteps[i];
      var n = Number(el.dataset.step);
      var s = '';
      if (status === 'done') s = 'done';
      else if (status === 'running') s = n < step ? 'done' : n === step ? 'active' : '';
      el.dataset.state = s;
    }
  }
  function updateDemoControls() {
    var busy = state.demoRunning;
    dom.btnDemo.disabled = busy;
    dom.advToggle.disabled = busy;
    dom.btnMerge.disabled = busy;
    dom.btnGc.disabled = busy;
    for (var i = 0; i < dom.modeBtns.length; i++) dom.modeBtns[i].disabled = busy;
  }

  async function runAutoDemo() {
    if (state.demoRunning) return;
    state.demoRunning = true;
    resetWorkspace({ text: 'Hello World', authorFn: function () { return 'A'; }, adversarial: true, keepDemo: true });
    var epoch = state.epoch;
    function alive() { return epoch === state.epoch && state.demoRunning; }
    updateDemoControls();
    updateDemoTrace('running', 1, '① 重置文档为 “Hello World”，两端序列一致');
    await wait(480); if (!alive()) return;

    state.mode = 'offline';
    applyModeUI();
    renderAll();
    updateDemoTrace('running', 2, '② 断网分区：红色横幅亮起，两端进入离线并发编辑');
    await wait(580); if (!alive()) return;

    updateDemoTrace('running', 3, '③ Alice 离线：在 “Hello” 后插入 “ Beautiful”，并删除 “World” 中的 o');
    await wait(220); if (!alive()) return;
    demoLocalInsert('A', 5, ' Beautiful');
    (function () {
      var str = state.replicas.A.visibleString();
      var idx = str.indexOf('o', str.indexOf('World') + 1);
      if (idx >= 0) demoLocalDelete('A', idx);
    })();
    renderAll();
    await wait(540); if (!alive()) return;

    updateDemoTrace('running', 4, '④ Bob 离线：在同一位置插入 “ Cruel”，并删除末尾的 d');
    await wait(220); if (!alive()) return;
    demoLocalInsert('B', 5, ' Cruel');
    demoLocalDelete('B', state.replicas.B.visibleNodes().length - 1);
    renderAll();
    await wait(580); if (!alive()) return;

    updateDemoTrace('running', 5, '⑤ 恢复联网：乱序 + 重复投递，两股积压数据包交叉飞越对端');
    state.mode = 'online';
    applyModeUI();
    flushQueues({ merge: true });
    renderAll();
    await waitFor(function () { return totalPending() === 0; }, 4200);
    if (!alive()) return;
    await wait(280); if (!alive()) return;

    var a = state.replicas.A, b = state.replicas.B;
    var ha = C.hashString(a.visibleString()), hb = C.hashString(b.visibleString());
    var ok = ha === hb && a.fingerprint() === b.fingerprint();
    updateDemoTrace('done', 6, ok
      ? '⑥ ✓ 收敛成功 · 哈希 ' + ha.slice(0, 10) + '… 两端完全一致 · 最终文本「' + a.visibleString() + '」'
      : '⑥ ✗ 校验失败：两端尚未收敛');
    if (ok) {
      dom.badge.classList.remove('flash');
      void dom.badge.offsetWidth;
      dom.badge.classList.add('flash');
    }
    state.demoRunning = false;
    updateDemoControls();
    renderAll();
  }

  // =====================================================================
  // 墓碑 GC
  // =====================================================================
  function runGC() {
    if (state.demoRunning) return;
    var a = state.replicas.A, b = state.replicas.B;
    var pending = totalPending() + a.pending.size + b.pending.size;
    var seqEqual = a.fingerprint() === b.fingerprint();
    var hashEqual = C.hashString(a.visibleString()) === C.hashString(b.visibleString());
    if (pending > 0 || !seqEqual || !hashEqual) {
      dom.btnGc.classList.remove('shake');
      void dom.btnGc.offsetWidth;
      dom.btnGc.classList.add('shake');
      toast('GC 已中止：两端尚未收敛或仍有在途操作，请先合并同步', 'err');
      return;
    }
    var tombs = a.stats().tombstones;
    if (tombs === 0) {
      toast('当前没有墓碑可清除 · 文档已是紧凑状态', 'warn');
      return;
    }
    var beforeText = a.visibleString();
    var gcA = a.gc();
    var gcB = b.gc();
    var afterText = a.visibleString();
    if (JSON.stringify(gcA) !== JSON.stringify(gcB) || afterText !== beforeText || a.fingerprint() !== b.fingerprint()) {
      toast('GC 校验异常，已中止', 'err');
      return;
    }
    state.gcCount++;
    state.prevConverged = true;
    state.divergeAt = 0;
    addSystemLog('GC 墓碑压缩 #' + state.gcCount + '：移除 ' + gcA.removed + ' 个墓碑，重定向 ' + gcA.remapped +
      ' 个 origin 引用，节点 ' + gcA.before + ' → ' + gcA.after + '，双方 SEQ#' + seqHash(a) +
      ' 与文本哈希 ' + C.hashString(afterText).slice(0, 8) + '… 保持一致', 'gc');
    renderAll();
    for (var i = 0; i < SITES.length; i++) {
      var lane = dom.lane[SITES[i]];
      lane.classList.remove('gc-flash');
      void lane.offsetWidth;
      lane.classList.add('gc-flash');
    }
    toast('GC 完成：清除 ' + gcA.removed + ' 个墓碑，节点 ' + gcA.before + ' → ' + gcA.after + '，内容与收敛状态不变 ✓', 'ok');
  }

  // =====================================================================
  // 渲染层
  // =====================================================================
  function seqHash(replica) {
    return C.hashString(replica.fingerprint()).slice(0, 6);
  }
  function addSystemLog(text, type) {
    state.log.push({ kind: 'sys', type: type || 'info', text: text, createdAt: Date.now() });
  }

  function applyModeUI() {
    for (var i = 0; i < dom.modeBtns.length; i++) {
      dom.modeBtns[i].dataset.active = String(dom.modeBtns[i].dataset.mode === state.mode);
    }
    dom.consoleEl.dataset.mode = state.mode;
    dom.consoleStatus.dataset.mode = state.mode;
    dom.linkVisual.dataset.mode = state.mode;
    var label = state.mode === 'offline' ? '本地副本 · 离线编辑中' : state.mode === 'slow' ? '本地副本 · 慢网同步' : '本地副本 · 在线';
    dom.status.A.textContent = label;
    dom.status.B.textContent = label;
    dom.panel.A.dataset.net = state.mode;
    dom.panel.B.dataset.net = state.mode;
    var txt = { online: '链路在线 · 实时同步', slow: '高延迟慢网 · 800 ms', offline: '分区离线 · 本地暂存' };
    dom.consoleStatusText.textContent = txt[state.mode];
  }

  function renderHeaderState() {
    var a = state.replicas.A, b = state.replicas.B;
    var ha = C.hashString(a.visibleString()), hb = C.hashString(b.visibleString());
    var converged = ha === hb;
    var pending = totalPending();
    dom.badge.dataset.state = converged ? 'converged' : 'diverged';
    dom.badgeStatus.textContent = converged ? 'CONVERGED ✓' : 'DIVERGED (待同步 ' + pending + ' ops)';
    dom.hashAlice.textContent = ha;
    dom.hashBob.textContent = hb;
    var linkMap = { online: 'LINK · ONLINE', slow: 'LINK · 800ms LAG', offline: 'LINK · SEVERED' };
    dom.topLinkState.textContent = linkMap[state.mode];
    var seqEqual = a.fingerprint() === b.fingerprint();
    dom.seqStat.textContent = seqEqual ? '序列一致 ✓' : '序列分叉 · 待同步 ' + pending;
    dom.seqStat.dataset.ok = String(seqEqual);
    if (state.prevConverged && !converged) state.divergeAt = Date.now();
    if (state.prevConverged === false && converged && pending === 0) {
      dom.badge.classList.remove('flash');
      void dom.badge.offsetWidth;
      dom.badge.classList.add('flash');
      // 在线逐字键入时两端毫秒级内即收敛，不必每次敲键都弹通知；只有真正持续过的分叉（离线/慢网/合并）才播报
      if (Date.now() - state.divergeAt >= 180) {
        toast('两端收敛 ✓ 哈希完全一致 · ' + ha.slice(0, 8) + '…', 'ok');
      }
      state.divergeAt = 0;
    }
    state.prevConverged = converged;
  }

  function bumpBubble(el) {
    var p = el.closest ? el.closest('.pending-bubble') : el;
    if (!p) return;
    p.classList.remove('bumped');
    void p.offsetWidth;
    p.classList.add('bumped');
  }

  function renderBanner() {
    var offline = state.mode === 'offline';
    dom.banner.dataset.show = String(offline);
    var qa = state.queues.A.length, qb = state.queues.B.length;
    if (dom.bannerA.textContent !== String(qa)) bumpBubble(dom.bannerA);
    if (dom.bannerB.textContent !== String(qb)) bumpBubble(dom.bannerB);
    dom.bannerA.textContent = qa;
    dom.bannerB.textContent = qb;
    var converged = C.hashString(state.replicas.A.visibleString()) === C.hashString(state.replicas.B.visibleString());
    dom.bannerSub.textContent = converged
      ? '链路已切断 · 并发编辑将暂存本地发件箱'
      : '两端文本已分叉 · 共 ' + (qa + qb) + ' 个操作等待跨端合并';
  }

  function renderEditorMeta() {
    var tombsTotal = 0;
    for (var i = 0; i < SITES.length; i++) {
      var site = SITES[i];
      var r = state.replicas[site];
      var st = r.stats();
      var chars = cpLen(r.visibleString());
      dom.metaChars[site].textContent = chars;
      dom.metaNodes[site].textContent = st.nodes;
      dom.metaTombs[site].textContent = st.tombstones;
      dom.metaClock[site].textContent = r.clock;
      dom.metaOutbox[site].textContent = state.queues[site].length;
      dom.clock[site].textContent = r.clock;
      tombsTotal += st.tombstones;
      dom.empty[site].dataset.show = String(chars === 0);
    }
    dom.tabBadgeChain.textContent = '墓碑 ' + tombsTotal;
    dom.tabBadgeOps.textContent = state.opSerial + ' ops';
  }

  function setStat(el, val) {
    if (el.textContent === val) return;
    el.textContent = val;
    var cell = el.parentElement;
    if (cell) {
      cell.classList.remove('bump');
      void cell.offsetWidth;
      cell.classList.add('bump');
    }
  }

  function renderConsole() {
    var qa = state.queues.A.length, qb = state.queues.B.length;
    setStat(dom.statQueue, qa + ' / ' + qb);
    setStat(dom.statInflight, String(state.inflight.length));
    setStat(dom.statHeld, String(state.replicas.A.pending.size + state.replicas.B.pending.size));
    setStat(dom.statDup, String(state.stats.duplicates));
    dom.advToggle.checked = state.adversarial;
    var pendingQ = qa + qb;
    dom.mergeSub.textContent = state.mode === 'offline'
      ? '积压 ' + pendingQ + ' 个操作 · 点击交叉飞越对端'
      : state.mode === 'slow'
        ? '慢网链路 · 点击可立即合并全部'
        : '实时同步中 · 点击可重新校验';
  }

  function renderInspector() {
    for (var i = 0; i < dom.itabs.length; i++) {
      dom.itabs[i].dataset.active = String(dom.itabs[i].dataset.tab === state.activeTab);
    }
    dom.paneChain.dataset.active = String(state.activeTab === 'chain');
    dom.paneOplog.dataset.active = String(state.activeTab === 'oplog');
    var a = state.replicas.A, b = state.replicas.B;
    var seqEqual = a.fingerprint() === b.fingerprint();
    dom.lane.A.classList.toggle('diverged', !seqEqual);
    dom.lane.B.classList.toggle('diverged', !seqEqual);
    if (state.activeTab === 'chain') {
      renderChain('A');
      renderChain('B');
    } else {
      renderOpLog();
    }
  }

  function renderChain(site) {
    var el = dom.chain[site];
    var replica = state.replicas[site];
    var st = replica.stats();
    var fresh = state.fresh[site];
    dom.laneStats[site].textContent = '节点 ' + st.nodes + ' · 存活 ' + st.alive + ' · 墓碑 ' + st.tombstones + ' · SEQ#' + seqHash(replica);
    var follow = state.followChain[site];
    var prevLeft = el.scrollLeft;
    var frag = document.createDocumentFragment();
    if (!replica.seq.length) {
      var empty = document.createElement('div');
      empty.className = 'chain-empty';
      empty.textContent = '空文档 · 等待第一个字符节点…';
      frag.appendChild(empty);
    } else {
      for (var i = 0; i < replica.seq.length; i++) {
        var n = replica.seq[i];
        var box = document.createElement('div');
        box.className = 'node-box site-' + n.site + (n.deleted ? ' tombstone' : '') + (fresh.has(n.id) ? ' fresh-node' : '');
        box.dataset.id = n.id;
        box.dataset.deleted = String(n.deleted);
        box.dataset.site = n.site;
        box.title = 'ID ' + n.id + ' · origin ' + n.originId + ' · ' + (n.deleted ? '墓碑 deleted=true' : '存活') + ' · char ' + JSON.stringify(n.char);
        var c = document.createElement('span');
        c.className = 'nc';
        c.textContent = displayChar(n.char);
        var idEl = document.createElement('span');
        idEl.className = 'nid';
        idEl.textContent = n.id;
        box.appendChild(c);
        box.appendChild(idEl);
        frag.appendChild(box);
      }
    }
    el.replaceChildren(frag);
    try { el.scrollLeft = follow ? el.scrollWidth : prevLeft; } catch (e) { /* noop */ }
  }

  function tableCell(text, cls) {
    var td = document.createElement('td');
    if (cls) td.className = cls;
    td.textContent = text;
    return td;
  }

  function renderOpLog() {
    var body = dom.oplogBody;
    var frag = document.createDocumentFragment();
    var entries = state.log;
    var maxRows = 320;
    var shown = 0;
    var now = Date.now();
    for (var i = entries.length - 1; i >= 0 && shown < maxRows; i--) {
      var e = entries[i];
      if (e.kind === 'sys') {
        var sysTr = document.createElement('tr');
        sysTr.className = 'op-sys';
        var sysTd = document.createElement('td');
        sysTd.colSpan = 7;
        var ico = document.createElement('span');
        ico.className = 'sys-ico';
        ico.textContent = e.type === 'gc' ? '✦' : '◇';
        sysTd.appendChild(ico);
        sysTd.appendChild(document.createTextNode(e.text));
        sysTr.appendChild(sysTd);
        frag.appendChild(sysTr);
        shown++;
        continue;
      }
      var op = e.op;
      var tr = document.createElement('tr');
      tr.className = 'op-row' + (now - e.createdAt < 700 ? ' new' : '');
      tr.dataset.opId = op.id;
      tr.dataset.site = op.site;
      tr.dataset.type = op.type;
      tr.dataset.status = e.status;

      var tdSerial = tableCell('#' + String(e.serial).padStart(3, '0'), 'op-serial');
      var tdSite = document.createElement('td');
      var sitePill = document.createElement('span');
      sitePill.className = 'pill pill-site-' + op.site;
      sitePill.textContent = op.site;
      tdSite.appendChild(sitePill);
      var tdType = document.createElement('td');
      var typePill = document.createElement('span');
      typePill.className = 'pill ' + (op.type === 'INS' ? 'pill-ins' : 'pill-del');
      typePill.textContent = op.type;
      tdType.appendChild(typePill);
      var tdClock = tableCell(String(op.clock));
      var tdChar = document.createElement('td');
      var charSpan = document.createElement('span');
      charSpan.className = 'op-char';
      if (op.type === 'INS') charSpan.textContent = "'" + displayChar(op.char) + "'";
      else charSpan.textContent = '† 墓碑';
      tdChar.appendChild(charSpan);
      var tdTarget = tableCell(op.type === 'INS' ? 'origin ' + op.originId : 'target ' + op.targetId, 'op-target');
      var tdStatus = document.createElement('td');
      var stPill = document.createElement('span');
      stPill.className = 'pill pill-status';
      stPill.dataset.s = e.status;
      stPill.textContent = STATUS_LABEL[e.status] || e.status;
      tdStatus.appendChild(stPill);
      if (e.duplicates > 0) {
        var dPill = document.createElement('span');
        dPill.className = 'pill pill-dup';
        dPill.textContent = '去重 ×' + e.duplicates;
        tdStatus.appendChild(dPill);
      }
      tr.appendChild(tdSerial);
      tr.appendChild(tdSite);
      tr.appendChild(tdType);
      tr.appendChild(tdClock);
      tr.appendChild(tdChar);
      tr.appendChild(tdTarget);
      tr.appendChild(tdStatus);
      frag.appendChild(tr);
      shown++;
    }
    if (!entries.length) {
      var emptyTr = document.createElement('tr');
      emptyTr.className = 'op-cap';
      var emptyTd = document.createElement('td');
      emptyTd.colSpan = 7;
      emptyTd.textContent = '暂无操作记录';
      emptyTr.appendChild(emptyTd);
      frag.appendChild(emptyTr);
    } else if (entries.length > maxRows) {
      var capTr = document.createElement('tr');
      capTr.className = 'op-cap';
      var capTd = document.createElement('td');
      capTd.colSpan = 7;
      capTd.textContent = '… 仅显示最近 ' + maxRows + ' 条，共 ' + entries.length + ' 条记录';
      capTr.appendChild(capTd);
      frag.appendChild(capTr);
    }
    body.replaceChildren(frag);
  }

  function renderAll() {
    if (!state.replicas.A) return;
    renderEditor('A');
    renderEditor('B');
    renderHeaderState();
    renderBanner();
    renderEditorMeta();
    renderConsole();
    renderInspector();
    renderRemoteCarets();
  }

  // =====================================================================
  // 重置 / 初始化 / 调试接口
  // =====================================================================
  function resetWorkspace(opts) {
    opts = opts || {};
    clearNetTimers();
    state.demoRunning = !!opts.keepDemo;
    state.mode = 'online';
    if (typeof opts.adversarial === 'boolean') state.adversarial = opts.adversarial;
    state.queues = { A: [], B: [] };
    state.inflight = [];
    state.log = [];
    state.logIndex = new Map();
    state.opSerial = 0;
    state.stats = { duplicates: 0, heldEver: 0 };
    state.gcCount = 0;
    state.cursor = {
      A: { anchorId: null, offset: 0, endAnchorId: null, endOffset: 0, valid: false },
      B: { anchorId: null, offset: 0, endAnchorId: null, endOffset: 0, valid: false }
    };
    state.fresh = { A: new Set(), B: new Set() };
    state.composing = { A: false, B: false };
    state.pendingRender = { A: false, B: false };
    state.followChain = { A: true, B: true };
    state.prevConverged = true;
    state.divergeAt = 0;
    state.divergeAt = 0;

    var alice = C.createReplica('A');
    var bob = C.createReplica('B');
    state.replicas = { A: alice, B: bob };
    var text = opts.text != null ? String(opts.text) : PRESET_TEXT;
    var authorFn = opts.authorFn || (opts.text != null ? function () { return 'A'; } : presetAuthor);
    var seedOps = C.buildSeedOps(text, authorFn);
    C.seedReplica(alice, seedOps);
    C.seedReplica(bob, seedOps);
    addSystemLog('Base 初稿载入：' + cpLen(text) + ' 字符 · 两端节点链一致 · SEQ#' + seqHash(alice), opts.fromDemo ? 'demo' : 'seed');
    applyModeUI();
    updateDemoTrace('idle', 0, '待命 · 一键自动演示并发冲突与收敛');
    if (opts.text == null) state.activeTab = 'chain';
    updateDemoControls();
    if (dom.fxLayer) dom.fxLayer.replaceChildren();
    try { var sel = window.getSelection(); if (sel) sel.removeAllRanges(); } catch (e) { /* noop */ }
    renderAll();
  }

  function bindUI() {
    for (var i = 0; i < dom.modeBtns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          if (state.demoRunning) return;
          setMode(btn.dataset.mode);
        });
      })(dom.modeBtns[i]);
    }
    dom.btnMerge.addEventListener('click', function () {
      if (!state.demoRunning) syncAndMerge({});
    });
    dom.advToggle.addEventListener('change', function () {
      if (state.demoRunning) { dom.advToggle.checked = state.adversarial; return; }
      state.adversarial = dom.advToggle.checked;
      renderConsole();
      toast(state.adversarial ? '恶劣网络已开启：乱序投递 + 每包重复投递 ×2' : '恶劣网络已关闭：恢复顺序单次投递', state.adversarial ? 'warn' : 'ok');
    });
    dom.btnDemo.addEventListener('click', function () {
      if (!state.demoRunning) runAutoDemo();
    });
    for (var t = 0; t < dom.itabs.length; t++) {
      (function (tab) {
        tab.addEventListener('click', function () {
          if (state.activeTab === tab.dataset.tab) return;
          state.activeTab = tab.dataset.tab;
          renderInspector();
        });
      })(dom.itabs[t]);
    }
    dom.btnGc.addEventListener('click', function () { runGC(); });
    for (var s = 0; s < SITES.length; s++) {
      (function (site) {
        var el = dom.chain[site];
        el.addEventListener('scroll', function () {
          state.followChain[site] = (el.scrollLeft + el.clientWidth >= el.scrollWidth - 30);
        });
      })(SITES[s]);
    }
    window.addEventListener('resize', function () { scheduleRemoteCarets(); });
    document.addEventListener('selectionchange', function () {
      for (var k = 0; k < SITES.length; k++) {
        var site = SITES[k];
        if (document.activeElement === dom.doc[site]) updateCursorFromDom(site);
      }
    });
  }

  function getSnapshot() {
    var a = state.replicas.A, b = state.replicas.B;
    var ha = C.hashString(a.visibleString()), hb = C.hashString(b.visibleString());
    return {
      mode: state.mode,
      adversarial: state.adversarial,
      demoRunning: state.demoRunning,
      pending: totalPending(),
      queued: { A: state.queues.A.length, B: state.queues.B.length },
      inflight: state.inflight.length,
      held: a.pending.size + b.pending.size,
      duplicates: state.stats.duplicates,
      heldEver: state.stats.heldEver,
      text: { A: a.visibleString(), B: b.visibleString() },
      hash: { A: ha, B: hb },
      converged: ha === hb,
      seqEqual: a.fingerprint() === b.fingerprint(),
      clock: { A: a.clock, B: b.clock },
      stats: { A: a.stats(), B: b.stats() },
      seqHash: { A: seqHash(a), B: seqHash(b) },
      opCount: state.opSerial,
      logLength: state.log.length,
      gcCount: state.gcCount,
      activeTab: state.activeTab,
      demoStatus: dom.demoTrace.dataset.status
    };
  }

  window.SyncLab = {
    snapshot: getSnapshot,
    getText: function (site) { return state.replicas[site].visibleString(); },
    getHash: function (site) { return C.hashString(state.replicas[site].visibleString()); },
    getNodes: function (site) {
      return state.replicas[site].seq.map(function (n) {
        return { id: n.id, clock: n.clock, site: n.site, char: n.char, originId: n.originId, deleted: n.deleted };
      });
    },
    getOps: function () {
      var out = [];
      for (var i = 0; i < state.log.length; i++) {
        var e = state.log[i];
        if (e.kind !== 'op') continue;
        var rec = {};
        for (var k in e.op) if (Object.prototype.hasOwnProperty.call(e.op, k)) rec[k] = e.op[k];
        rec.status = e.status;
        rec.duplicates = e.duplicates;
        out.push(rec);
      }
      return out;
    },
    setCaret: function (site, offset) { setCaret(site, offset); },
    insertAt: function (site, index, text) {
      var ops = state.replicas[site].localInsertAt(index, text);
      commitLocalOps(site, ops);
      renderAll();
      return ops.map(function (o) { return o.id; });
    },
    deleteAt: function (site, index) {
      var op = state.replicas[site].localDeleteAt(index);
      if (op) { commitLocalOps(site, [op]); renderAll(); }
      return op ? op.id : null;
    },
    setMode: setMode,
    syncAndMerge: syncAndMerge,
    runGC: function () { runGC(); },
    runAutoDemo: runAutoDemo,
    reset: function (opts) { resetWorkspace(opts || {}); },
    waitForIdle: function (timeout) { return waitFor(function () { return totalPending() === 0; }, timeout || 5000); }
  };

  function init() {
    for (var i = 0; i < SITES.length; i++) bindEditor(SITES[i]);
    bindUI();
    resetWorkspace({});
    window.__CRDT_LAB_READY__ = true;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
