/* ===== RAFT_ENGINE_START ===== */
(function () {
  'use strict';

  const RAFT_CONST = Object.freeze({
    NODE_IDS: ['S1', 'S2', 'S3', 'S4', 'S5'],
    QUORUM: 3,
    ELECTION_MIN: 1.5,
    ELECTION_MAX: 3.0,
    HEARTBEAT_INTERVAL: 0.4,
    DEFAULT_LATENCY: 0.11,
    DEFAULT_DROP: 0.0,
    MAX_DROP: 0.4,
    PRESET_A: ['S1', 'S2'],
    PRESET_B: ['S3', 'S4', 'S5'],
    MAX_EVENTS: 700,
    NOOP: 'NOOP'
  });

  function raftClamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function raftCreateRng(seed) {
    let a = (seed >>> 0) || 0x9e3779b9;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function raftPairKey(a, b) {
    return a < b ? (a + '|' + b) : (b + '|' + a);
  }

  function raftLogSignature(entry) {
    return entry ? (entry.term + ':' + entry.command) : '';
  }

  function raftLogFingerprint(log) {
    return log.map(function (e) { return e.term + ':' + e.command; }).join('|');
  }

  const RAFT_PRESET_CUT_KEYS = (function () {
    const keys = [];
    for (const a of RAFT_CONST.PRESET_A) {
      for (const b of RAFT_CONST.PRESET_B) keys.push(raftPairKey(a, b));
    }
    return keys;
  })();

  class RaftSimulator {
    constructor(options) {
      options = options || {};
      this.onEvent = null;
      this.autoSample = options.autoSample !== false;
      this.latency = raftClamp(options.latency !== undefined ? Number(options.latency) : RAFT_CONST.DEFAULT_LATENCY, 0.01, 2.0);
      this.dropRate = raftClamp(options.dropRate !== undefined ? Number(options.dropRate) : RAFT_CONST.DEFAULT_DROP, 0, RAFT_CONST.MAX_DROP);
      this.heartbeatInterval = RAFT_CONST.HEARTBEAT_INTERVAL;
      this.sessionId = 0;
      this._init(options.seed);
    }

    _init(seed) {
      this.seed = (seed !== undefined ? Number(seed) : ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0)) >>> 0;
      this.rng = raftCreateRng(this.seed);
      this.sessionId += 1;
      this.simTime = 0;
      this.nextEventId = 1;
      this.events = [];
      this.nextPacketId = 1;
      this.inflight = [];
      this.cutLinks = new Set();
      this.scheduled = [];
      this._sampleScheduled = false;
      this._dropLogAt = Object.create(null);
      this._lastConvergeKey = null;
      this._termLeaders = new Map();
      this.audit = {
        twoLeadersInTerm: [],
        committedConflicts: [],
        safetyWarnings: []
      };

      this.nodes = {};
      const bases = [1.50, 1.90, 2.20, 2.50, 2.80];
      RAFT_CONST.NODE_IDS.forEach(function (id, idx) {
        const timeout = bases[idx] + this.rng() * 0.14;
        this.nodes[id] = this._makeNode(id, idx, timeout);
      }, this);

      this._emit('BOOT', '系统启动：5 节点 Raft 集群上线（选举超时 1.50s–3.00s，心跳 0.40s），等待首个节点选举超时…', { tone: 'cyan' });
    }

    _makeNode(id, idx, timeout) {
      return {
        id: id,
        index: idx,
        alive: true,
        role: 'Follower',
        currentTerm: 0,
        votedFor: null,
        log: [],
        commitIndex: 0,
        lastApplied: 0,
        kv: {},
        leaderId: null,
        votes: [],
        electionTimeout: timeout,
        electionElapsed: 0,
        heartbeatElapsed: 0,
        nextIndex: Object.create(null),
        matchIndex: Object.create(null),
        pendingAE: Object.create(null),
        rpcSeq: 0,
        lastHbLogAt: -1e9
      };
    }

    reset(options) {
      options = options || {};
      if (options.latency !== undefined) this.latency = raftClamp(Number(options.latency), 0.01, 2.0);
      if (options.dropRate !== undefined) this.dropRate = raftClamp(Number(options.dropRate), 0, RAFT_CONST.MAX_DROP);
      if (options.autoSample !== undefined) this.autoSample = !!options.autoSample;
      this._init(options.seed);
    }

    maxTerm() {
      let m = 0;
      for (const id of RAFT_CONST.NODE_IDS) {
        const n = this.nodes[id];
        if (n && n.currentTerm > m) m = n.currentTerm;
      }
      return m;
    }

    _emit(kind, text, opts) {
      opts = opts || {};
      const ev = {
        id: this.nextEventId++,
        sessionId: this.sessionId,
        t: this.simTime,
        term: opts.term !== undefined ? opts.term : this.maxTerm(),
        kind: kind,
        tone: opts.tone || 'gray',
        text: text
      };
      this.events.push(ev);
      if (this.events.length > RAFT_CONST.MAX_EVENTS) {
        this.events.splice(0, this.events.length - RAFT_CONST.MAX_EVENTS);
      }
      if (typeof this.onEvent === 'function') {
        try { this.onEvent(ev); } catch (err) { /* listener errors never break the simulation */ }
      }
      return ev;
    }

    _schedule(delay, fn) {
      this.scheduled.push({ at: this.simTime + delay, fn: fn });
    }

    _processScheduled() {
      if (!this.scheduled.length) return;
      this.scheduled.sort(function (a, b) { return a.at - b.at; });
      let guard = 0;
      while (this.scheduled.length && this.scheduled[0].at <= this.simTime + 1e-9 && guard++ < 64) {
        const item = this.scheduled.shift();
        item.fn();
      }
    }

    _randTimeout() {
      return RAFT_CONST.ELECTION_MIN + this.rng() * (RAFT_CONST.ELECTION_MAX - RAFT_CONST.ELECTION_MIN);
    }

    isLinkCut(a, b) {
      return this.cutLinks.has(raftPairKey(a, b));
    }

    isConnected(a, b) {
      return a !== b && !this.isLinkCut(a, b);
    }

    isPresetPartitionActive() {
      for (const key of RAFT_PRESET_CUT_KEYS) {
        if (!this.cutLinks.has(key)) return false;
      }
      return true;
    }

    getAuthoritativeLeader() {
      const leaders = [];
      for (const id of RAFT_CONST.NODE_IDS) {
        const n = this.nodes[id];
        if (n && n.alive && n.role === 'Leader') leaders.push(n);
      }
      leaders.sort(function (a, b) {
        if (b.currentTerm !== a.currentTerm) return b.currentTerm - a.currentTerm;
        if (b.log.length !== a.log.length) return b.log.length - a.log.length;
        if (b.commitIndex !== a.commitIndex) return b.commitIndex - a.commitIndex;
        return a.id < b.id ? -1 : 1;
      });
      return leaders[0] || null;
    }

    getClusterSummary() {
      const nodes = RAFT_CONST.NODE_IDS.map(function (id) { return this.nodes[id]; }, this);
      const alive = nodes.filter(function (n) { return n && n.alive; });
      const leaders = alive.filter(function (n) { return n.role === 'Leader'; });
      const maxTerm = Math.max.apply(null, nodes.map(function (n) { return n.currentTerm; }));
      const maxCommit = Math.max.apply(null, nodes.map(function (n) { return n.commitIndex; }));
      const maxLen = Math.max.apply(null, nodes.map(function (n) { return n.log.length; }));
      const sigCount = new Map();
      for (const n of nodes) {
        const sig = raftLogFingerprint(n.log);
        sigCount.set(sig, (sigCount.get(sig) || 0) + 1);
      }
      let maxSame = 0;
      for (const v of sigCount.values()) maxSame = Math.max(maxSame, v);
      const allSame = maxSame === nodes.length;
      return {
        aliveCount: alive.length,
        leaders: leaders.map(function (n) { return n.id; }),
        maxTerm: maxTerm,
        maxCommit: maxCommit,
        maxLen: maxLen,
        partitionActive: this.isPresetPartitionActive(),
        anyCut: this.cutLinks.size > 0,
        cutCount: this.cutLinks.size,
        brainSplit: leaders.length > 1,
        consistency: {
          count: maxSame,
          total: nodes.length,
          percent: Math.round((maxSame / nodes.length) * 100),
          allSame: allSame
        }
      };
    }

    /* ---------------- Network layer ---------------- */

    _replyTimeout() {
      return Math.max(0.85, this.latency * 2.2 + 0.5);
    }

    _transmit(fromId, toId, type, payload, meta) {
      meta = meta || {};
      const from = this.nodes[fromId];
      const to = this.nodes[toId];
      if (!from || !to || !from.alive || !to.alive || this.isLinkCut(fromId, toId)) return null;
      const dropped = this.rng() < this.dropRate;
      const jitter = this.latency > 0 ? this.latency * (0.86 + this.rng() * 0.28) : 0.002;
      const travel = Math.max(0.002, jitter);
      const pkt = {
        id: this.nextPacketId++,
        from: fromId,
        to: toId,
        type: type,
        payload: payload,
        kind: meta.kind || 'hb',
        label: meta.label || type,
        rpc: meta.rpc || type,
        sentAt: this.simTime,
        arriveAt: this.simTime + travel,
        travel: travel,
        dropped: dropped,
        dropAt: dropped ? this.simTime + travel * 0.62 : null
      };
      this.inflight.push(pkt);
      if (dropped && meta.logDrop !== false) this._maybeDropLog(pkt);
      return pkt;
    }

    _maybeDropLog(pkt) {
      const key = pkt.from + '->' + pkt.to + ':' + pkt.rpc;
      const last = this._dropLogAt[key];
      if (last !== undefined && this.simTime - last < 0.9) return;
      this._dropLogAt[key] = this.simTime;
      const term = this.nodes[pkt.from] ? this.nodes[pkt.from].currentTerm : 0;
      this._emit('DROP', pkt.from + ' → ' + pkt.to + ' ' + pkt.rpc + ' 丢包丢失（随机丢包率 ' + (this.dropRate * 100).toFixed(0) + '%）', { term: term, tone: 'red' });
    }

    _purgePackets(predicate) {
      const removed = new Set();
      this.inflight = this.inflight.filter(function (p) {
        if (predicate(p)) { removed.add(p.id); return false; }
        return true;
      });
      if (!removed.size) return;
      for (const id of RAFT_CONST.NODE_IDS) {
        const n = this.nodes[id];
        if (!n || n.role !== 'Leader' || !n.pendingAE) continue;
        for (const peerId of Object.keys(n.pendingAE)) {
          if (removed.has(n.pendingAE[peerId].packetId)) delete n.pendingAE[peerId];
        }
      }
    }

    _purgeCutPackets() {
      this._purgePackets(function (p) { return this.isLinkCut(p.from, p.to); }.bind(this));
    }

    _nudgeLeaders() {
      for (const id of RAFT_CONST.NODE_IDS) {
        const n = this.nodes[id];
        if (n && n.alive && n.role === 'Leader') n.heartbeatElapsed = this.heartbeatInterval;
      }
    }

    setLatency(seconds) {
      this.latency = raftClamp(Number(seconds), 0.01, 2.0);
    }

    setDropRate(rate) {
      this.dropRate = raftClamp(Number(rate), 0, RAFT_CONST.MAX_DROP);
    }

    /* ---------------- Main tick ---------------- */

    step(dt) {
      if (!(dt > 0)) return;
      dt = Math.min(dt, 0.25);
      this.simTime += dt;
      this._processScheduled();
      for (const id of RAFT_CONST.NODE_IDS) {
        const n = this.nodes[id];
        if (!n || !n.alive) continue;
        if (n.role === 'Follower' || n.role === 'Candidate') {
          n.electionElapsed += dt;
          if (n.electionElapsed >= n.electionTimeout) {
            this._startElection(n);
          }
        } else if (n.role === 'Leader') {
          let timedOut = false;
          const pendIds = Object.keys(n.pendingAE);
          for (const peerId of pendIds) {
            const pend = n.pendingAE[peerId];
            if (!pend) continue;
            if (this.simTime - pend.sentAt >= this._replyTimeout()) {
              this._purgePackets(function (p) { return p.id === pend.packetId; }.bind(this));
              delete n.pendingAE[peerId];
              timedOut = true;
              this._emit('TIMEOUT', n.id + ' → ' + peerId + ' ' + (pend.kind === 'hb' ? '心跳 AppendEntries' : '日志 AppendEntries') + ' 等待确认超时 (' + (this.simTime - pend.sentAt).toFixed(2) + 's)，重新发送', { term: n.currentTerm, tone: 'red' });
            }
          }
          if (timedOut) n.heartbeatElapsed = Math.max(n.heartbeatElapsed, this.heartbeatInterval - 1e-6);
          n.heartbeatElapsed += dt;
          if (n.heartbeatElapsed >= this.heartbeatInterval) {
            n.heartbeatElapsed = 0;
            this._replicateToAll(n, true);
          }
        }
      }
      this._deliverDuePackets();
      const stopAt = this.simTime;
      this.inflight = this.inflight.filter(function (p) {
        if (p.dropped) return p.dropAt > stopAt;
        return p.arriveAt > stopAt + 1e-9;
      });
      this._checkConvergence();
    }

    _deliverDuePackets() {
      const now = this.simTime + 1e-9;
      const due = this.inflight.filter(function (p) { return !p.dropped && p.arriveAt <= now; })
        .sort(function (a, b) { return (a.arriveAt - b.arriveAt) || (a.id - b.id); });
      this.inflight = this.inflight.filter(function (p) { return p.dropped || p.arriveAt > now; });
      for (const pkt of due) {
        if (!this.isConnected(pkt.from, pkt.to)) continue;
        const from = this.nodes[pkt.from];
        const to = this.nodes[pkt.to];
        if (!from || !to || !from.alive || !to.alive) continue;
        this._handlePacket(pkt);
      }
    }

    _handlePacket(pkt) {
      switch (pkt.type) {
        case 'RequestVote': this._onRequestVote(pkt.from, pkt.to, pkt.payload); break;
        case 'RequestVoteReply': this._onRequestVoteReply(pkt.from, pkt.to, pkt.payload); break;
        case 'AppendEntries': this._onAppendEntries(pkt.from, pkt.to, pkt.payload); break;
        case 'AppendEntriesReply': this._onAppendEntriesReply(pkt.from, pkt.to, pkt.payload); break;
        default: break;
      }
    }

    /* ---------------- Elections ---------------- */

    _startElection(n) {
      n.role = 'Candidate';
      n.currentTerm += 1;
      n.votedFor = n.id;
      n.votes = [n.id];
      n.leaderId = null;
      n.electionElapsed = 0;
      n.electionTimeout = this._randTimeout();
      n.pendingAE = Object.create(null);
      n.heartbeatElapsed = 0;
      const term = n.currentTerm;
      const lastLogIndex = n.log.length;
      const lastLogTerm = lastLogIndex > 0 ? n.log[lastLogIndex - 1].term : 0;
      this._emit('ELECTION', n.id + ' 选举超时 → 晋升 Candidate，term ' + (term - 1) + '→' + term + '，自投 1 票', { term: term, tone: 'amber' });
      const targets = [];
      for (const peerId of RAFT_CONST.NODE_IDS) {
        if (peerId === n.id) continue;
        const peer = this.nodes[peerId];
        if (!peer || !peer.alive || !this.isConnected(n.id, peerId)) continue;
        const pkt = this._transmit(n.id, peerId, 'RequestVote', {
          term: term,
          candidateId: n.id,
          lastLogIndex: lastLogIndex,
          lastLogTerm: lastLogTerm
        }, {
          kind: 'rv',
          label: 'ReqVote T' + term,
          rpc: 'RequestVote',
          logDrop: true
        });
        if (pkt) targets.push(peerId);
      }
      if (targets.length) {
        this._emit('VOTE_REQ', n.id + ' 广播 RequestVote{term:' + term + ', lastLog:' + lastLogIndex + '/' + lastLogTerm + '} → ' + targets.join(', '), { term: term, tone: 'cyan' });
      } else {
        this._emit('VOTE_REQ', n.id + ' 发起 RequestVote{term:' + term + '}，但 0 个节点可达，无法凑齐 3 票', { term: term, tone: 'red' });
      }
    }

    _becomeFollower(n, newTerm, leaderId) {
      const wasRole = n.role;
      if (newTerm > n.currentTerm) {
        n.currentTerm = newTerm;
        n.votedFor = null;
      }
      n.role = 'Follower';
      n.votes = [];
      n.leaderId = leaderId !== undefined ? leaderId : null;
      n.pendingAE = Object.create(null);
      n.heartbeatElapsed = 0;
      return wasRole;
    }

    _onRequestVote(fromId, toId, p) {
      const n = this.nodes[toId];
      if (!n || !n.alive) return;
      let granted = false;
      let reason = '';
      if (p.term < n.currentTerm) {
        reason = 'term ' + p.term + ' < 本机 term ' + n.currentTerm;
      } else {
        if (p.term > n.currentTerm) {
          const was = n.role;
          this._becomeFollower(n, p.term, null);
          n.electionElapsed = 0;
          if (was === 'Leader') {
            this._emit('STEPDOWN', n.id + ' 收到 ' + fromId + ' 更高任期 T' + p.term + ' 的 RequestVote → 立即退位为 Follower', { term: p.term, tone: 'amber' });
          }
        }
        const myLastIdx = n.log.length;
        const myLastTerm = myLastIdx > 0 ? n.log[myLastIdx - 1].term : 0;
        const upToDate = p.lastLogTerm > myLastTerm || (p.lastLogTerm === myLastTerm && p.lastLogIndex >= myLastIdx);
        if (p.term === n.currentTerm && (n.votedFor === null || n.votedFor === p.candidateId) && upToDate) {
          granted = true;
          n.votedFor = p.candidateId;
          n.electionElapsed = 0;
          reason = 'votedFor=' + p.candidateId;
        } else if (!upToDate) {
          reason = '候选人日志 (' + p.lastLogIndex + '/' + p.lastLogTerm + ') 落后于本机 (' + myLastIdx + '/' + myLastTerm + ')';
        } else if (n.votedFor && n.votedFor !== p.candidateId) {
          reason = '本任期已投给 ' + n.votedFor;
        } else {
          reason = '同任期竞争';
        }
      }
      this._emit(granted ? 'VOTE_YES' : 'VOTE_NO', n.id + ' ' + (granted ? '授予 ' : '拒绝 ') + p.candidateId + ' RequestVote(T' + p.term + ') · ' + reason, { term: Math.max(n.currentTerm, p.term), tone: granted ? 'green' : 'red' });
      this._transmit(toId, fromId, 'RequestVoteReply', {
        term: n.currentTerm,
        voteGranted: granted,
        voterId: toId
      }, {
        kind: granted ? 'rvYes' : 'rvNo',
        label: 'Vote' + (granted ? '✓' : '✗') + ' T' + n.currentTerm,
        rpc: 'RequestVoteReply',
        logDrop: true
      });
    }

    _onRequestVoteReply(fromId, toId, p) {
      const n = this.nodes[toId];
      if (!n || !n.alive) return;
      if (p.term > n.currentTerm) {
        const was = n.role;
        this._becomeFollower(n, p.term, null);
        n.electionElapsed = 0;
        if (was === 'Leader') {
          this._emit('STEPDOWN', n.id + ' 收到 ' + fromId + ' 更高任期 T' + p.term + ' 的 RequestVoteReply → 退位为 Follower', { term: p.term, tone: 'amber' });
        } else if (was === 'Candidate') {
          this._emit('STEPDOWN', n.id + ' 发现更高任期 T' + p.term + '（来自 ' + fromId + '）→ 结束竞选并退回 Follower', { term: p.term, tone: 'amber' });
        }
        return;
      }
      if (n.role !== 'Candidate' || p.term !== n.currentTerm) return;
      if (p.voteGranted) {
        if (n.votes.indexOf(fromId) === -1) n.votes.push(fromId);
        if (n.votes.length >= RAFT_CONST.QUORUM) {
          this._becomeLeader(n);
        }
      }
    }

    _becomeLeader(n) {
      n.role = 'Leader';
      n.leaderId = n.id;
      n.heartbeatElapsed = 0;
      n.electionElapsed = 0;
      n.nextIndex = Object.create(null);
      n.matchIndex = Object.create(null);
      n.pendingAE = Object.create(null);
      n.rpcSeq = 0;
      n.lastHbLogAt = -1e9;
      for (const id of RAFT_CONST.NODE_IDS) {
        if (id === n.id) continue;
        n.nextIndex[id] = n.log.length + 1;
        n.matchIndex[id] = 0;
      }
      const prevLeader = this._termLeaders.get(n.currentTerm);
      if (prevLeader && prevLeader !== n.id) {
        this.audit.twoLeadersInTerm.push({ term: n.currentTerm, first: prevLeader, second: n.id });
        this._emit('WARN', '选举安全告警：term ' + n.currentTerm + ' 出现第二位 Leader ' + n.id + '（此前 ' + prevLeader + '）', { term: n.currentTerm, tone: 'red' });
      }
      this._termLeaders.set(n.currentTerm, n.id);
      n.log.push({ term: n.currentTerm, index: n.log.length + 1, command: RAFT_CONST.NOOP });
      this._emit('LEADER', n.id + ' 获得 ' + n.votes.length + '/5 票当选 Leader (term ' + n.currentTerm + ')，追加 NOOP #' + n.log.length + ' 就任屏障并启动心跳', { term: n.currentTerm, tone: 'gold' });
      this._replicateToAll(n, false);
      if (this.autoSample && !this._sampleScheduled) {
        this._sampleScheduled = true;
        this._schedule(0.55, function () { this._autoSampleSubmit('SET x=42'); }.bind(this));
        this._schedule(1.25, function () { this._autoSampleSubmit('SET y=7'); }.bind(this));
        this._emit('INFO', '演示脚本已排程：Leader 就绪后自动提交示例日志 SET x=42、SET y=7', { tone: 'gray' });
      }
    }

    _autoSampleSubmit(cmd) {
      const leader = this.getAuthoritativeLeader();
      if (!leader) {
        this._schedule(0.45, function () { this._autoSampleSubmit(cmd); }.bind(this));
        return;
      }
      this.clientSubmit(cmd, leader.id, { auto: true });
    }

    /* ---------------- Log replication ---------------- */

    _sendAppendEntries(leader, peer) {
      if (!leader || !peer || !leader.alive || !peer.alive || leader.role !== 'Leader') return null;
      if (leader.id === peer.id || !this.isConnected(leader.id, peer.id)) return null;
      const nextIdx = Math.min(leader.nextIndex[peer.id] || (leader.log.length + 1), leader.log.length + 1);
      const prevIdx = Math.max(0, nextIdx - 1);
      const prevTerm = prevIdx > 0 && leader.log[prevIdx - 1] ? leader.log[prevIdx - 1].term : 0;
      const entries = leader.log.slice(prevIdx).map(function (e) { return { term: e.term, index: e.index, command: e.command }; });
      const isHb = entries.length === 0;
      const seq = ++leader.rpcSeq;
      const payload = {
        term: leader.currentTerm,
        leaderId: leader.id,
        prevLogIndex: prevIdx,
        prevLogTerm: prevTerm,
        entries: entries,
        leaderCommit: leader.commitIndex,
        requestSeq: seq,
        heartbeat: isHb
      };
      const label = isHb
        ? 'HB T' + leader.currentTerm
        : 'Append T' + leader.currentTerm + ' #' + (prevIdx + 1) + (entries.length > 1 ? ('+' + (entries.length - 1)) : '');
      const pkt = this._transmit(leader.id, peer.id, 'AppendEntries', payload, {
        kind: isHb ? 'hb' : 'append',
        label: label,
        rpc: 'AppendEntries',
        logDrop: true,
        seq: seq
      });
      if (!pkt) return null;
      if (!pkt.dropped) {
        leader.pendingAE[peer.id] = {
          seq: seq,
          packetId: pkt.id,
          sentAt: this.simTime,
          prevLogIndex: prevIdx,
          entriesCount: entries.length,
          kind: isHb ? 'hb' : 'append'
        };
      }
      if (!isHb && !pkt.dropped) {
        const detail = entries.map(function (e) { return '#' + e.index + '=' + e.command + '(T' + e.term + ')'; }).join(', ');
        this._emit('APPEND', leader.id + ' → ' + peer.id + ' AppendEntries{term:' + leader.currentTerm + ', prev:' + prevIdx + '/' + prevTerm + ', entries:[' + detail + '], commit:' + leader.commitIndex + '}', { term: leader.currentTerm, tone: 'orange' });
      }
      return pkt;
    }

    _replicateToAll(leader, isHeartbeat) {
      const hbPeers = [];
      for (const peerId of RAFT_CONST.NODE_IDS) {
        if (peerId === leader.id) continue;
        const peer = this.nodes[peerId];
        if (!peer || !peer.alive) continue;
        if (!this.isConnected(leader.id, peerId)) continue;
        if (leader.pendingAE[peerId]) continue;
        const pkt = this._sendAppendEntries(leader, peer);
        if (pkt && isHeartbeat) hbPeers.push(peerId);
      }
      if (isHeartbeat && hbPeers.length) {
        const last = leader.lastHbLogAt !== undefined ? leader.lastHbLogAt : -1e9;
        if (this.simTime - last >= 0.8) {
          leader.lastHbLogAt = this.simTime;
          this._emit('HB', leader.id + ' 广播心跳 AppendEntries{term:' + leader.currentTerm + ', prev:' + leader.log.length + ', commit:' + leader.commitIndex + '} → ' + hbPeers.join(', '), { term: leader.currentTerm, tone: 'yellow' });
        }
      }
    }

    _sendAppendReply(n, toId, data) {
      const isLogAck = (data.logEntriesCount || 0) > 0;
      const payload = Object.assign({
        term: n.currentTerm,
        followerId: n.id,
        commitIndex: n.commitIndex,
        success: false,
        matchIndex: 0,
        conflictIndex: null,
        conflictTerm: null,
        requestSeq: 0,
        logEntriesCount: 0
      }, data);
      let kind;
      let label;
      if (payload.success) {
        kind = isLogAck ? 'ack' : 'hbAck';
        label = isLogAck ? ('ACK T' + n.currentTerm + ' #' + payload.matchIndex) : ('HB✓ T' + n.currentTerm);
      } else {
        kind = 'nack';
        label = 'NACK T' + n.currentTerm;
      }
      return this._transmit(n.id, toId, 'AppendEntriesReply', payload, {
        kind: kind,
        label: label,
        rpc: 'AppendEntriesReply',
        logDrop: isLogAck
      });
    }

    _onAppendEntries(fromId, toId, p) {
      const n = this.nodes[toId];
      const leader = this.nodes[fromId];
      if (!n || !n.alive || !leader || !leader.alive) return;

      if (p.term < n.currentTerm) {
        this._sendAppendReply(n, fromId, {
          success: false,
          requestSeq: p.requestSeq,
          logEntriesCount: p.entries.length,
          conflictIndex: null,
          conflictTerm: null,
          matchIndex: 0
        });
        return;
      }

      if (p.term > n.currentTerm) {
        const was = n.role;
        this._becomeFollower(n, p.term, fromId);
        n.electionElapsed = 0;
        if (was === 'Leader') {
          this._emit('STEPDOWN', n.id + ' 收到 ' + fromId + ' 更高任期 T' + p.term + ' AppendEntries → 立即退位为 Follower，旧分支失去权威', { term: p.term, tone: 'amber' });
        } else if (was === 'Candidate') {
          this._emit('INFO', n.id + ' 收到 ' + fromId + ' 更高任期 T' + p.term + ' AppendEntries → Candidate 退回 Follower', { term: p.term, tone: 'gray' });
        }
      } else {
        if (n.role !== 'Follower') {
          const was = n.role;
          n.role = 'Follower';
          n.votes = [];
          n.pendingAE = Object.create(null);
          n.heartbeatElapsed = 0;
          if (was === 'Leader') {
            this._emit('STEPDOWN', n.id + ' 收到同任期 ' + fromId + ' 的 AppendEntries → 退位为 Follower', { term: p.term, tone: 'amber' });
          }
        }
        n.leaderId = fromId;
      }
      n.electionElapsed = 0;

      const prevIdx = p.prevLogIndex;
      if (prevIdx > n.log.length) {
        this._sendAppendReply(n, fromId, {
          success: false,
          requestSeq: p.requestSeq,
          logEntriesCount: p.entries.length,
          conflictIndex: n.log.length + 1,
          conflictTerm: null,
          matchIndex: 0
        });
        return;
      }
      if (prevIdx > 0 && n.log[prevIdx - 1].term !== p.prevLogTerm) {
        const cterm = n.log[prevIdx - 1].term;
        let cidx = prevIdx;
        while (cidx > 1 && n.log[cidx - 2].term === cterm) cidx--;
        this._sendAppendReply(n, fromId, {
          success: false,
          requestSeq: p.requestSeq,
          logEntriesCount: p.entries.length,
          conflictIndex: cidx,
          conflictTerm: cterm,
          matchIndex: 0
        });
        return;
      }

      let conflictAt = null;
      for (let i = 0; i < p.entries.length; i++) {
        const idx = prevIdx + i + 1;
        const e = p.entries[i];
        if (idx <= n.log.length) {
          const ex = n.log[idx - 1];
          if (ex.term !== e.term || ex.command !== e.command) { conflictAt = idx; break; }
        } else {
          break;
        }
      }
      if (conflictAt !== null && conflictAt <= n.commitIndex) {
        this.audit.committedConflicts.push({ node: n.id, index: conflictAt, commitIndex: n.commitIndex, term: p.term });
        this._emit('WARN', n.id + ' 拒绝与已提交日志冲突的 AppendEntries（#' + conflictAt + ' ≤ commitIndex ' + n.commitIndex + '）', { term: n.currentTerm, tone: 'red' });
        this._sendAppendReply(n, fromId, {
          success: false,
          requestSeq: p.requestSeq,
          logEntriesCount: p.entries.length,
          conflictIndex: conflictAt,
          conflictTerm: n.log[conflictAt - 1].term,
          matchIndex: 0
        });
        return;
      }

      let truncated = null;
      if (conflictAt !== null) {
        truncated = n.log.slice(conflictAt - 1).map(function (e) { return { term: e.term, index: e.index, command: e.command }; });
        n.log.splice(conflictAt - 1);
        const startI = conflictAt - prevIdx - 1;
        for (let i = startI; i < p.entries.length; i++) {
          const e = p.entries[i];
          n.log.push({ term: e.term, index: prevIdx + i + 1, command: e.command });
        }
      } else {
        for (let i = 0; i < p.entries.length; i++) {
          const idx = prevIdx + i + 1;
          if (idx > n.log.length) {
            const e = p.entries[i];
            n.log.push({ term: e.term, index: idx, command: e.command });
          }
        }
      }

      if (truncated && truncated.length) {
        const oldTxt = truncated.map(function (e) { return '#' + e.index + ' ' + e.command + '(T' + e.term + ')'; }).join(', ');
        const newTxt = p.entries.map(function (e) { return '#' + e.index + ' ' + e.command + '(T' + e.term + ')'; }).join(', ');
        this._emit('OVERWRITE', n.id + ' 日志冲突回滚：截断旧分支 [' + oldTxt + '] → 写入权威日志 [' + newTxt + ']', { term: p.term, tone: 'red' });
      }

      const lastNew = prevIdx + p.entries.length;
      const oldCommit = n.commitIndex;
      const candCommit = Math.min(p.leaderCommit, lastNew);
      if (candCommit > n.commitIndex) {
        n.commitIndex = candCommit;
        this._applyCommitted(n);
        this._emit('COMMIT', n.id + ' 推进 commitIndex ' + oldCommit + '→' + n.commitIndex + '（leaderCommit=' + p.leaderCommit + ', lastNew=' + lastNew + '）', { term: n.currentTerm, tone: 'green' });
      }

      this._sendAppendReply(n, fromId, {
        success: true,
        requestSeq: p.requestSeq,
        logEntriesCount: p.entries.length,
        conflictIndex: null,
        conflictTerm: null,
        matchIndex: lastNew,
        commitIndex: n.commitIndex
      });
    }

    _onAppendEntriesReply(fromId, toId, p) {
      const leader = this.nodes[toId];
      if (!leader || !leader.alive) return;

      if (p.term > leader.currentTerm) {
        const was = leader.role;
        this._becomeFollower(leader, p.term, null);
        leader.electionElapsed = 0;
        if (was === 'Leader') {
          this._emit('STEPDOWN', leader.id + ' 收到 ' + fromId + ' 更高任期 T' + p.term + ' 的 AppendEntries 确认 → 自动退位为 Follower', { term: p.term, tone: 'amber' });
        }
        return;
      }
      if (leader.role !== 'Leader' || p.term !== leader.currentTerm) return;
      const pend = leader.pendingAE[fromId];
      if (!pend || pend.seq !== p.requestSeq) return;
      delete leader.pendingAE[fromId];

      if (p.success) {
        const match = Math.max(leader.matchIndex[fromId] || 0, p.matchIndex);
        leader.matchIndex[fromId] = match;
        leader.nextIndex[fromId] = Math.max(1, match + 1);
        if (p.logEntriesCount > 0) {
          this._emit('ACK', fromId + ' 确认 AppendEntries：matchIndex=' + match + ', commit=' + p.commitIndex + ' (term ' + leader.currentTerm + ')', { term: leader.currentTerm, tone: 'white' });
        }
        const committed = this._updateCommitIndex(leader);
        if (committed) this._broadcastCommitUpdate(leader);
        if (leader.nextIndex[fromId] <= leader.log.length) {
          this._sendAppendEntries(leader, this.nodes[fromId]);
        } else if (p.commitIndex < leader.commitIndex) {
          this._sendAppendEntries(leader, this.nodes[fromId]);
        }
      } else {
        let next = leader.nextIndex[fromId] || 1;
        if (p.conflictTerm !== null && p.conflictTerm !== undefined) {
          let lastIdx = 0;
          for (let i = leader.log.length - 1; i >= 0; i--) {
            if (leader.log[i].term === p.conflictTerm) { lastIdx = i + 1; break; }
          }
          if (lastIdx > 0) next = lastIdx + 1;
          else next = Math.max(1, p.conflictIndex || (next - 1));
        } else {
          next = Math.max(1, Math.min(next - 1, p.conflictIndex || (next - 1)));
        }
        leader.nextIndex[fromId] = Math.max(1, next);
        if (pend.entriesCount > 0 || p.higherTermReject) {
          // diagnostic detail retained in message below
        }
        this._emit('NACK', fromId + ' 拒绝 AppendEntries(prev=' + pend.prevLogIndex + ') · 回退 nextIndex→' + leader.nextIndex[fromId], { term: leader.currentTerm, tone: 'red' });
        if (leader.nextIndex[fromId] <= leader.log.length) {
          const peer = this.nodes[fromId];
          if (peer && peer.alive && this.isConnected(leader.id, fromId)) {
            this._sendAppendEntries(leader, peer);
          }
        }
      }
    }

    _quorumCountFor(leader, index) {
      let count = 1;
      for (const peerId of RAFT_CONST.NODE_IDS) {
        if (peerId === leader.id) continue;
        if ((leader.matchIndex[peerId] || 0) >= index) count++;
      }
      return count;
    }

    _updateCommitIndex(leader) {
      const prevCommit = leader.commitIndex;
      for (let N = leader.log.length; N > leader.commitIndex; N--) {
        const entry = leader.log[N - 1];
        if (entry.term !== leader.currentTerm) continue;
        if (this._quorumCountFor(leader, N) >= RAFT_CONST.QUORUM) {
          leader.commitIndex = N;
          break;
        }
      }
      if (leader.commitIndex > prevCommit) {
        const entry = leader.log[leader.commitIndex - 1];
        this._emit('COMMIT', 'Leader ' + leader.id + ' 日志 #' + leader.commitIndex + ' (term ' + entry.term + ', "' + entry.command + '") 获 ' + this._quorumCountFor(leader, leader.commitIndex) + '/5 确认 → commitIndex ' + prevCommit + '→' + leader.commitIndex, { term: leader.currentTerm, tone: 'green' });
        this._applyCommitted(leader);
        return true;
      }
      return false;
    }

    _broadcastCommitUpdate(leader) {
      for (const peerId of RAFT_CONST.NODE_IDS) {
        if (peerId === leader.id) continue;
        const peer = this.nodes[peerId];
        if (!peer || !peer.alive || !this.isConnected(leader.id, peerId)) continue;
        if (leader.pendingAE[peerId]) continue;
        this._sendAppendEntries(leader, peer);
      }
    }

    _applyCommitted(n) {
      while (n.lastApplied < n.commitIndex) {
        const idx = n.lastApplied + 1;
        const entry = n.log[idx - 1];
        if (!entry) break;
        n.lastApplied = idx;
        const cmd = String(entry.command || '').trim();
        const setMatch = /^SET\s+([^\s=]+)\s*=\s*(.+)$/i.exec(cmd);
        if (setMatch) {
          n.kv[setMatch[1]] = setMatch[2];
        } else {
          const delMatch = /^DEL\s+([^\s=]+)$/i.exec(cmd);
          if (delMatch) delete n.kv[delMatch[1]];
        }
      }
    }

    _checkConvergence() {
      const summary = this.getClusterSummary();
      if (summary.aliveCount !== 5 || summary.leaders.length !== 1 || !summary.consistency.allSame) {
        this._lastConvergeKey = null;
        return;
      }
      const leader = this.getAuthoritativeLeader();
      if (!leader) { this._lastConvergeKey = null; return; }
      const allApplied = RAFT_CONST.NODE_IDS.every(function (id) {
        const n = this.nodes[id];
        return n.alive && n.commitIndex === leader.log.length && n.lastApplied === leader.log.length && n.commitIndex === n.lastApplied;
      }, this);
      if (!allApplied || !leader.log.some(function (e) { return e.command !== RAFT_CONST.NOOP; })) {
        this._lastConvergeKey = null;
        return;
      }
      const key = leader.currentTerm + '|' + raftLogFingerprint(leader.log) + '|' + leader.log.length;
      if (this._lastConvergeKey !== key) {
        this._lastConvergeKey = key;
        this._emit('CONVERGE', '全局一致：5/5 节点日志与状态机完全一致（共 ' + leader.log.length + ' 条，commit=' + leader.commitIndex + '，Leader ' + leader.id + ' T' + leader.currentTerm + '）', { term: leader.currentTerm, tone: 'green' });
      }
    }

    /* ---------------- Client & fault injection ---------------- */

    clientSubmit(command, leaderId, opts) {
      opts = opts || {};
      const cmd = String(command === undefined || command === null ? '' : command).trim();
      if (!cmd) return { ok: false, reason: 'empty' };
      if (cmd.length > 96) return { ok: false, reason: 'too_long' };
      let leader = null;
      if (leaderId) {
        const wanted = this.nodes[leaderId];
        if (wanted && wanted.alive && wanted.role === 'Leader') leader = wanted;
      }
      if (!leader) leader = this.getAuthoritativeLeader();
      if (!leader) {
        this._emit('CLIENT', '客户端提交 "' + cmd + '" 失败：当前无可用的存活 Leader', { tone: 'red' });
        return { ok: false, reason: 'no_leader' };
      }
      const entry = { term: leader.currentTerm, index: leader.log.length + 1, command: cmd };
      leader.log.push(entry);
      const who = opts.auto ? '示例脚本' : '客户端';
      this._emit('CLIENT', who + ' → ' + leader.id + '(Leader, T' + leader.currentTerm + ') 提交日志 #' + entry.index + ' "' + cmd + '"', { term: leader.currentTerm, tone: 'orange' });
      this._replicateToAll(leader, false);
      return { ok: true, leaderId: leader.id, entry: { term: entry.term, index: entry.index, command: entry.command } };
    }

    toggleNode(id) {
      const n = this.nodes[id];
      if (!n) return null;
      return n.alive ? this.killNode(id) : this.restartNode(id);
    }

    killNode(id) {
      const n = this.nodes[id];
      if (!n || !n.alive) return false;
      const wasLeader = n.role === 'Leader';
      const term = n.currentTerm;
      const logLen = n.log.length;
      n.alive = false;
      n.role = 'Follower';
      n.leaderId = null;
      n.votes = [];
      n.pendingAE = Object.create(null);
      n.heartbeatElapsed = 0;
      this._purgePackets(function (p) { return p.from === id || p.to === id; });
      for (const otherId of RAFT_CONST.NODE_IDS) {
        const other = this.nodes[otherId];
        if (other && other.pendingAE && other.pendingAE[id]) delete other.pendingAE[id];
      }
      this._emit('KILL', '⚡ 切断 ' + id + ' 电源，节点宕机' + (wasLeader ? ('（原 Leader，term ' + term + '；剩余节点将在选举超时后重新选主）') : ('（离线前 term ' + term + '，日志 ' + logLen + ' 条保留）')), { term: term, tone: 'red' });
      return true;
    }

    restartNode(id) {
      const n = this.nodes[id];
      if (!n || n.alive) return false;
      n.alive = true;
      n.role = 'Follower';
      n.commitIndex = 0;
      n.lastApplied = 0;
      n.kv = {};
      n.leaderId = null;
      n.votes = [];
      n.electionElapsed = 0;
      n.electionTimeout = this._randTimeout();
      n.heartbeatElapsed = 0;
      n.pendingAE = Object.create(null);
      this._emit('RESTART', '↻ ' + id + ' 重启上线：持久化 term=' + n.currentTerm + '、votedFor=' + (n.votedFor === null ? '∅' : n.votedFor) + '、日志 ' + n.log.length + ' 条保留；角色重置为 Follower（commitIndex=0 待 Leader 同步）', { term: n.currentTerm, tone: 'green' });
      this._nudgeLeaders();
      return true;
    }

    applyPartition() {
      if (this.isPresetPartitionActive()) return false;
      for (const key of RAFT_PRESET_CUT_KEYS) this.cutLinks.add(key);
      this._purgeCutPackets();
      this._emit('PARTITION', '⚡ 网络分区生效：切断 [S1,S2] ↔ [S3,S4,S5] 全部 6 条跨区链路，隔离为 2 节点少数派 vs 3 节点多数派', { term: this.maxTerm(), tone: 'red' });
      this._nudgeLeaders();
      return true;
    }

    healPartition() {
      if (!this.cutLinks.size) return false;
      const count = this.cutLinks.size;
      this.cutLinks.clear();
      this._emit('HEAL', '网络分区愈合：恢复全部 ' + count + ' 条被切断链路，Leader 心跳恢复扩散，等待任期裁决与日志对齐', { term: this.maxTerm(), tone: 'green' });
      this._nudgeLeaders();
      return true;
    }

    toggleLink(a, b) {
      if (!this.nodes[a] || !this.nodes[b] || a === b) return null;
      const key = raftPairKey(a, b);
      const wasPreset = this.isPresetPartitionActive();
      const nowCut = !this.cutLinks.has(key);
      if (nowCut) {
        this.cutLinks.add(key);
        this._purgeCutPackets();
        this._emit('LINK', '链路 ' + a + ' ↔ ' + b + ' 已手动切断', { term: this.maxTerm(), tone: 'red' });
        if (!wasPreset && this.isPresetPartitionActive()) {
          this._emit('PARTITION', '⚡ 全部跨区链路已切断，形成 [S1,S2] vs [S3,S4,S5] 脑裂网络分区', { term: this.maxTerm(), tone: 'red' });
        }
      } else {
        this.cutLinks.delete(key);
        this._emit('LINK', '链路 ' + a + ' ↔ ' + b + ' 已恢复连通', { term: this.maxTerm(), tone: 'green' });
      }
      this._nudgeLeaders();
      return nowCut;
    }

    /* ---------------- Introspection for tests & UI ---------------- */

    snapshot() {
      const nodes = {};
      for (const id of RAFT_CONST.NODE_IDS) {
        const n = this.nodes[id];
        nodes[id] = {
          id: n.id,
          alive: n.alive,
          role: n.role,
          currentTerm: n.currentTerm,
          votedFor: n.votedFor,
          log: n.log.map(function (e) { return { term: e.term, index: e.index, command: e.command }; }),
          commitIndex: n.commitIndex,
          lastApplied: n.lastApplied,
          kv: Object.assign({}, n.kv),
          leaderId: n.leaderId,
          votes: n.votes.slice(),
          electionTimeout: n.electionTimeout,
          electionElapsed: n.electionElapsed
        };
      }
      return {
        simTime: this.simTime,
        seed: this.seed,
        latency: this.latency,
        dropRate: this.dropRate,
        cutLinks: Array.from(this.cutLinks),
        presetPartition: this.isPresetPartitionActive(),
        summary: this.getClusterSummary(),
        nodes: nodes,
        audit: this.audit
      };
    }
  }

  const RAFT_EXPORT = {
    RaftSimulator: RaftSimulator,
    RAFT_CONST: RAFT_CONST,
    raftPairKey: raftPairKey,
    raftLogSignature: raftLogSignature,
    raftLogFingerprint: raftLogFingerprint,
    RAFT_PRESET_CUT_KEYS: RAFT_PRESET_CUT_KEYS
  };
  if (typeof window !== 'undefined') {
    window.RaftSimulator = RaftSimulator;
    window.RAFT_CONST = RAFT_CONST;
    window.RaftEngine = RAFT_EXPORT;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = RAFT_EXPORT;
  }
  if (typeof globalThis !== 'undefined') {
    globalThis.__RAFT_ENGINE_EXPORT__ = RAFT_EXPORT;
  }
})();
/* ===== RAFT_ENGINE_END ===== */
