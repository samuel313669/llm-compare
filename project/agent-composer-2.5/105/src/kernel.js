/* ==== CRDT-KERNEL-START ==== */
(function (root) {
  'use strict';

  var ROOT = 'ROOT';

  function makeId(clock, site) {
    return clock + '@' + site;
  }

  function parseId(id) {
    if (id === ROOT) return { clock: 0, site: '' };
    var at = id.indexOf('@');
    return { clock: Number(id.slice(0, at)), site: id.slice(at + 1) };
  }

  // RGA 全序比较：先比 Lamport 时钟，再比站点标识（字典序）
  function cmpId(a, b) {
    if (a === b) return 0;
    if (a === ROOT) return -1;
    if (b === ROOT) return 1;
    var pa = parseId(a), pb = parseId(b);
    if (pa.clock !== pb.clock) return pa.clock < pb.clock ? -1 : 1;
    if (pa.site === pb.site) return 0;
    return pa.site < pb.site ? -1 : 1;
  }

  // 双通道 32-bit 混合哈希 → 16 位十六进制字符串，用于一致性校验徽章
  function hashString(str) {
    var s = String(str);
    var h1 = 0x811c9dc5 >>> 0;
    var h2 = 0x9e3779b9 >>> 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 = (h2 + c) >>> 0;
      h2 = Math.imul(h2 ^ (c << 8), 0x85ebca6b) >>> 0;
      h2 ^= h2 >>> 13;
    }
    h1 ^= h1 >>> 16; h1 = Math.imul(h1, 0x7feb352d) >>> 0; h1 ^= h1 >>> 15;
    h2 ^= h2 >>> 16; h2 = Math.imul(h2, 0xc2b2ae35) >>> 0; h2 ^= h2 >>> 16;
    function hex(n) { return (n >>> 0).toString(16).padStart(8, '0'); }
    return hex(h1) + hex(h2);
  }

  function Replica(site) {
    this.site = site;
    this.clock = 0;
    this.seq = [];          // 全序节点链（含墓碑）
    this.seen = new Set();  // 已收到过的 op id（含因果暂存），用于幂等去重
    this.applied = new Set(); // 已应用 op id
    this.pending = new Map(); // 因果暂存：opId -> op（前驱/目标尚未到达）
  }

  Replica.prototype._indexOf = function (id) {
    for (var i = 0; i < this.seq.length; i++) {
      if (this.seq[i].id === id) return i;
    }
    return -1;
  };

  Replica.prototype.getNode = function (id) {
    var i = this._indexOf(id);
    return i === -1 ? null : this.seq[i];
  };

  Replica.prototype.visibleNodes = function () {
    var out = [];
    for (var i = 0; i < this.seq.length; i++) {
      if (!this.seq[i].deleted) out.push(this.seq[i]);
    }
    return out;
  };

  Replica.prototype.visibleString = function () {
    var s = '';
    for (var i = 0; i < this.seq.length; i++) {
      if (!this.seq[i].deleted) s += this.seq[i].char;
    }
    return s;
  };

  Replica.prototype.stats = function () {
    var tombstones = 0;
    for (var i = 0; i < this.seq.length; i++) {
      if (this.seq[i].deleted) tombstones++;
    }
    return { nodes: this.seq.length, alive: this.seq.length - tombstones, tombstones: tombstones };
  };

  // 包含墓碑顺序与 origin 的完整结构指纹：证明“序列级收敛”，而不仅仅是可见字符串相等
  Replica.prototype.fingerprint = function () {
    var parts = new Array(this.seq.length);
    for (var i = 0; i < this.seq.length; i++) {
      var n = this.seq[i];
      parts[i] = n.id + ':' + (n.deleted ? '†' : '') + n.char + '<' + n.originId;
    }
    return parts.join('|');
  };

  Replica.prototype._applyOp = function (op) {
    if (op.type === 'INS') {
      if (this._indexOf(op.id) !== -1) return false;
      var start;
      if (op.originId === ROOT) {
        start = 0;
      } else {
        var oi = this._indexOf(op.originId);
        if (oi === -1) return 'not-ready';
        start = oi + 1;
      }
      // RGA 插入：从锚点之后起，跳过所有全序 ID 大于新节点的节点
      var i = start;
      while (i < this.seq.length && cmpId(this.seq[i].id, op.id) > 0) i++;
      this.seq.splice(i, 0, {
        id: op.id,
        clock: op.clock,
        site: op.site,
        char: op.char,
        originId: op.originId,
        deleted: false
      });
      return true;
    }
    if (op.type === 'DEL') {
      var ti = this._indexOf(op.targetId);
      if (ti === -1) return 'not-ready';
      this.seq[ti].deleted = true; // 墓碑删除：不抹去节点
      return true;
    }
    return false;
  };

  // 接收远端操作：Lamport 时钟取 max → 去重 → 因果缓冲 → 应用并级联释放暂存区
  Replica.prototype.receive = function (op) {
    if (!op || typeof op.id !== 'string') return { status: 'duplicate', applied: [] };
    if (op.clock > this.clock) this.clock = op.clock;
    if (this.seen.has(op.id)) {
      return { status: 'duplicate', applied: [] };
    }
    this.seen.add(op.id);
    var first = this._applyOp(op);
    if (first === 'not-ready') {
      this.pending.set(op.id, op);
      return { status: 'held', applied: [] };
    }
    var applied = [op];
    if (first === true) this.applied.add(op.id);
    var progress = true;
    while (progress && this.pending.size) {
      progress = false;
      var ids = Array.from(this.pending.keys()).sort(cmpId);
      for (var k = 0; k < ids.length; k++) {
        var pid = ids[k];
        var p = this.pending.get(pid);
        var r = this._applyOp(p);
        if (r !== 'not-ready') {
          this.pending.delete(pid);
          this.applied.add(pid);
          applied.push(p);
          progress = true;
        }
      }
    }
    return { status: 'applied', applied: applied };
  };

  Replica.prototype._nextClock = function () {
    this.clock += 1;
    return this.clock;
  };

  Replica.prototype.localInsert = function (originId, ch) {
    var clock = this._nextClock();
    var id = makeId(clock, this.site);
    var op = { id: id, type: 'INS', clock: clock, site: this.site, char: ch, originId: originId || ROOT };
    var r = this._applyOp(op);
    if (r !== true) throw new Error('localInsert: origin not found: ' + originId);
    this.seen.add(id);
    this.applied.add(id);
    return op;
  };

  Replica.prototype.localInsertAt = function (index, text) {
    var visible = this.visibleNodes();
    var idx = Math.max(0, Math.min(index, visible.length));
    var anchor = idx === 0 ? ROOT : visible[idx - 1].id;
    var ops = [];
    var chars = Array.from(String(text));
    for (var i = 0; i < chars.length; i++) {
      var op = this.localInsert(anchor, chars[i]);
      ops.push(op);
      anchor = op.id;
    }
    return ops;
  };

  Replica.prototype.localDelete = function (targetId) {
    var idx = this._indexOf(targetId);
    if (idx === -1 || this.seq[idx].deleted) return null;
    var clock = this._nextClock();
    var id = makeId(clock, this.site);
    var op = { id: id, type: 'DEL', clock: clock, site: this.site, targetId: targetId };
    this.seq[idx].deleted = true;
    this.seen.add(id);
    this.applied.add(id);
    return op;
  };

  Replica.prototype.localDeleteAt = function (index) {
    var visible = this.visibleNodes();
    if (index < 0 || index >= visible.length) return null;
    return this.localDelete(visible[index].id);
  };

  Replica.prototype.localDeleteRange = function (start, end) {
    var visible = this.visibleNodes();
    var s = Math.max(0, Math.min(start, visible.length));
    var e = Math.max(s, Math.min(end, visible.length));
    var ops = [];
    for (var i = s; i < e; i++) {
      var op = this.localDelete(visible[i].id);
      if (op) ops.push(op);
    }
    return ops;
  };

  // 墓碑压缩：两端收敛后确定性执行。把存活节点的 origin 重定向到最近存活前驱，再移除墓碑。
  Replica.prototype.gc = function () {
    var redirect = new Map();
    var next = [];
    var lastAlive = ROOT;
    var removed = 0, remapped = 0, before = this.seq.length;
    for (var i = 0; i < this.seq.length; i++) {
      var node = this.seq[i];
      if (node.deleted) {
        redirect.set(node.id, lastAlive);
        removed++;
        continue;
      }
      var o = node.originId;
      while (redirect.has(o)) o = redirect.get(o);
      if (o !== node.originId) {
        node.originId = o;
        remapped++;
      }
      next.push(node);
      lastAlive = node.id;
    }
    this.seq = next;
    return { removed: removed, remapped: remapped, before: before, after: next.length };
  };

  // 按行指定作者，生成一份确定性种子文档的操作流（用于开屏初稿与冲突演示重置）
  function buildSeedOps(text, authorForLine) {
    var authorFn = typeof authorForLine === 'function' ? authorForLine : function () { return 'A'; };
    var ops = [];
    var clock = 0, prev = ROOT, line = 0;
    var chars = Array.from(String(text));
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      var site = authorFn(line, ch) || 'A';
      clock += 1;
      var id = makeId(clock, site);
      ops.push({ id: id, type: 'INS', clock: clock, site: site, char: ch, originId: prev });
      prev = id;
      if (ch === '\n') line += 1;
    }
    return ops;
  }

  function seedReplica(replica, ops) {
    for (var i = 0; i < ops.length; i++) replica.receive(ops[i]);
    return replica;
  }

  // 码点级字符串差异（用于 IME 合成结束 / 原生 DOM 变更回退对齐）
  function diffCodePoints(oldStr, newStr) {
    var a = Array.from(String(oldStr));
    var b = Array.from(String(newStr));
    var p = 0;
    while (p < a.length && p < b.length && a[p] === b[p]) p++;
    var s = 0;
    while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
    return { prefix: p, removed: a.slice(p, a.length - s), inserted: b.slice(p, b.length - s) };
  }

  function statesEqual(a, b) {
    return a.fingerprint() === b.fingerprint();
  }

  root.CrdtCore = {
    ROOT: ROOT,
    makeId: makeId,
    parseId: parseId,
    cmpId: cmpId,
    hashString: hashString,
    Replica: Replica,
    createReplica: function (site) { return new Replica(site); },
    buildSeedOps: buildSeedOps,
    seedReplica: seedReplica,
    diffCodePoints: diffCodePoints,
    statesEqual: statesEqual
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
/* ==== CRDT-KERNEL-END ==== */
