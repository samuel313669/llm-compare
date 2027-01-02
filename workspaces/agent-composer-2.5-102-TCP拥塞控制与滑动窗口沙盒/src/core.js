/* ===== TCP_ENGINE_START ===== */
(function () {
  'use strict';

  const TCP_CONST = Object.freeze({
    MSS: 1,
    INIT_CWND: 1,
    INIT_SSTHRESH: 64,
    MIN_SSTHRESH: 2,
    INIT_RTO: 0.6,
    MIN_RTO: 0.2,
    DUP_ACK_THRESHOLD: 3,
    MAX_FLIGHT_DISPLAY: 48,
    MAX_CHART_POINTS: 2400,
    DEFAULT_RTT: 0.12,
    DEFAULT_BANDWIDTH: 80,
    DEFAULT_QUEUE: 8,
    MAX_EVENTS: 500,
  });

  function tcpClamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function tcpCreateRng(seed) {
    let a = (seed >>> 0) || 0xcafebabe;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  let _uid = 1;
  function tcpUid() {
    return _uid++;
  }

  function tcpPushEvent(sim, type, detail) {
    sim.events.push({ t: sim.time, type: type, detail: detail || {} });
    if (sim.events.length > TCP_CONST.MAX_EVENTS) sim.events.shift();
  }

  function tcpRecordChart(sim, tag) {
    const pt = {
      t: sim.time,
      cwnd: sim.cwnd,
      ssthresh: sim.ssthresh,
      phase: sim.ccPhase,
      tag: tag || null,
    };
    sim.chart.push(pt);
    if (sim.chart.length > TCP_CONST.MAX_CHART_POINTS) sim.chart.shift();
  }

  class TcpFlowSimulator {
    constructor(opts) {
      opts = opts || {};
      this.rng = tcpCreateRng(opts.seed != null ? opts.seed : Date.now() & 0xffff);
      this.algorithm = opts.algorithm === 'reno' ? 'reno' : 'tahoe';
      this.rtt = opts.rtt != null ? opts.rtt : TCP_CONST.DEFAULT_RTT;
      this.bandwidth = opts.bandwidth != null ? opts.bandwidth : TCP_CONST.DEFAULT_BANDWIDTH;
      this.queueMax = opts.queueMax != null ? opts.queueMax : TCP_CONST.DEFAULT_QUEUE;
      this.randomDrop = tcpClamp(opts.randomDrop != null ? opts.randomDrop : 0, 0, 0.8);
      this.timeScale = 1;
      this.paused = false;
      this.time = 0;
      this.nextSeq = 1;
      this.sndUna = 0;
      this.cwnd = TCP_CONST.INIT_CWND;
      this.ssthresh = opts.ssthresh != null ? opts.ssthresh : TCP_CONST.INIT_SSTHRESH;
      this.ccPhase = 'ss';
      this.dupAckCount = 0;
      this.lastAck = 0;
      this.rto = TCP_CONST.INIT_RTO;
      this.rttEstimate = this.rtt;
      this.rtoTimer = this.rto;
      this.retxSeq = null;
      this.retxBlink = 0;
      this.inFastRecovery = false;
      this.recoveryExitOn = null;

      this.stats = {
        sent: 0,
        acked: 0,
        lost: 0,
        retx: 0,
        dupAcks: 0,
        bytesDelivered: 0,
      };

      this.receiverNext = 1;
      this.receiverBuffer = new Map();
      this.receiverDupStreak = 0;

      this.routerQueue = [];
      this.pipeFwd = [];
      this.pipeBack = [];
      this.flight = new Map();
      this.visualPackets = [];

      this.events = [];
      this.chart = [];
      this._sendCredit = 0;
      this._autoRun = opts.autoRun !== false;

      tcpRecordChart(this, 'init');
      if (this._autoRun) tcpPushEvent(this, 'boot', { algorithm: this.algorithm });
    }

    setAlgorithm(name) {
      this.algorithm = name === 'reno' ? 'reno' : 'tahoe';
      tcpPushEvent(this, 'algo', { algorithm: this.algorithm });
    }

    configure(partial) {
      if (partial.rtt != null) this.rtt = Math.max(0.04, partial.rtt);
      if (partial.bandwidth != null) this.bandwidth = Math.max(4, partial.bandwidth);
      if (partial.queueMax != null) this.queueMax = Math.max(1, partial.queueMax | 0);
      if (partial.randomDrop != null) this.randomDrop = tcpClamp(partial.randomDrop, 0, 0.8);
      if (partial.timeScale != null) this.timeScale = partial.timeScale;
      if (partial.paused != null) this.paused = !!partial.paused;
    }

    halfRtt() {
      return this.rtt * 0.5;
    }

    flightsCount() {
      return this.flight.size;
    }

    canSendNew() {
      const limit = Math.floor(this.cwnd);
      const inFlight = this.flightsCount();
      return inFlight < limit && this.nextSeq - this.sndUna < TCP_CONST.MAX_FLIGHT_DISPLAY;
    }

    onLossResponse(reason) {
      const newSs = Math.max(this.cwnd / 2, TCP_CONST.MIN_SSTHRESH);
      this.ssthresh = newSs;
      if (this.algorithm === 'reno' && reason === 'dup3') {
        this.inFastRecovery = true;
        this.recoveryExitOn = null;
        this.cwnd = this.ssthresh + TCP_CONST.DUP_ACK_THRESHOLD;
        this.ccPhase = 'fr';
        tcpPushEvent(this, 'fast-retransmit', { cwnd: this.cwnd, ssthresh: this.ssthresh });
        tcpRecordChart(this, 'FR');
      } else {
        this.inFastRecovery = false;
        this.cwnd = TCP_CONST.INIT_CWND;
        this.ccPhase = 'ss';
        const tag = reason === 'rto' ? 'RTO' : 'FR-loss';
        tcpPushEvent(this, reason === 'rto' ? 'timeout' : 'fast-retransmit-tahoe', {
          cwnd: this.cwnd,
          ssthresh: this.ssthresh,
        });
        tcpRecordChart(this, tag);
      }
    }

    fastRetransmit() {
      let minSeq = null;
      for (const seq of this.flight.keys()) {
        if (minSeq == null || seq < minSeq) minSeq = seq;
      }
      if (minSeq != null) this.sendDataPacket(minSeq, true);
    }

    handleAck(ackNum, isDup, dupOrdinal) {
      if (isDup) {
        if (ackNum !== this.sndUna) return;
        this.stats.dupAcks++;
        this.dupAckCount++;
        if (this.dupAckCount === TCP_CONST.DUP_ACK_THRESHOLD) {
          this.fastRetransmit();
          this.onLossResponse('dup3');
          if (this.algorithm === 'reno') {
            let maxSeq = this.sndUna;
            for (const s of this.flight.keys()) if (s > maxSeq) maxSeq = s;
            this.recoveryExitOn = maxSeq;
          }
        } else if (this.inFastRecovery && this.algorithm === 'reno') {
          this.cwnd += TCP_CONST.MSS;
        }
        return;
      }

      if (ackNum <= this.sndUna) return;

      const newlyAcked = ackNum - this.sndUna;
      this.dupAckCount = 0;
      this.lastAck = ackNum;

      if (this.inFastRecovery && this.algorithm === 'reno') {
        if (ackNum >= this.recoveryExitOn || this.recoveryExitOn == null) {
          this.cwnd = this.ssthresh;
          this.inFastRecovery = false;
          this.ccPhase = 'ca';
          tcpRecordChart(this, 'CA');
        }
      } else {
        for (let i = 0; i < newlyAcked; i++) {
          if (this.ccPhase === 'ss') {
            this.cwnd += TCP_CONST.MSS;
            if (this.cwnd >= this.ssthresh) {
              this.ccPhase = 'ca';
              tcpRecordChart(this, 'CA');
            }
          } else {
            this.cwnd += TCP_CONST.MSS / this.cwnd;
          }
        }
      }

      for (let s = this.sndUna + 1; s <= ackNum; s++) {
        if (this.flight.has(s)) {
          this.flight.delete(s);
          this.stats.acked++;
          this.stats.bytesDelivered++;
        }
      }
      this.sndUna = ackNum;
      this.rtoTimer = this.rto;
    }

    sendDataPacket(seq, isRetx) {
      if (this.flight.has(seq) && !isRetx) return;
      const uid = tcpUid();
      const half = this.halfRtt();
      const pkt = {
        uid: uid,
        kind: 'data',
        seq: seq,
        isRetx: !!isRetx,
        born: this.time,
        arriveRouter: this.time + half * 0.55,
        arriveReceiver: null,
        killed: false,
        x: 0,
        leg: 'fwd',
      };
      this.pipeFwd.push(pkt);
      this.flight.set(seq, { uid: uid, sentAt: this.time, retx: isRetx });
      this.stats.sent++;
      if (isRetx) this.stats.retx++;
      this.addVisual(pkt);
    }

    trySend() {
      const limit = Math.floor(this.cwnd);
      while (this.flightsCount() < limit && this.nextSeq <= this.sndUna + TCP_CONST.MAX_FLIGHT_DISPLAY) {
        const seq = this.nextSeq;
        if (this.flight.has(seq)) {
          this.nextSeq++;
          continue;
        }
        this.sendDataPacket(seq, false);
        this.nextSeq++;
      }
    }

    enqueueOrDrop(seq) {
      if (this.routerQueue.length >= this.queueMax) {
        this.markLost(seq, 'tail-drop');
        return false;
      }
      this.routerQueue.push(seq);
      return true;
    }

    markLost(seq, reason) {
      this.stats.lost++;
      tcpPushEvent(this, 'loss', { seq: seq, reason: reason });
      for (const v of this.visualPackets) {
        if (v.kind === 'data' && v.seq === seq) {
          v.killed = true;
          v.lostFx = { t: this.time, reason: reason };
        }
      }
    }

    emitAck(ackNum, isDup) {
      const uid = tcpUid();
      const dupOrdinal = isDup ? this.receiverDupStreak : 0;
      const pkt = {
        uid: uid,
        kind: 'ack',
        ackNum: ackNum,
        isDup: isDup,
        dupOrdinal: dupOrdinal,
        born: this.time,
        arriveSender: this.time + this.halfRtt(),
        killed: false,
        x: 0,
        leg: 'back',
      };
      this.pipeBack.push(pkt);
      this.addVisual(pkt);
    }

    receiverOnData(seq) {
      const cumAck = this.receiverNext - 1;
      if (seq < this.receiverNext) {
        this.receiverDupStreak++;
        this.emitAck(cumAck, true);
        return;
      }
      if (seq > this.receiverNext) {
        this.receiverBuffer.set(seq, true);
        this.receiverDupStreak++;
        this.emitAck(cumAck, true);
        return;
      }
      this.receiverDupStreak = 0;
      this.receiverNext++;
      while (this.receiverBuffer.has(this.receiverNext)) {
        this.receiverBuffer.delete(this.receiverNext);
        this.receiverNext++;
      }
      const ack = this.receiverNext - 1;
      this.emitAck(ack, false);
    }

    deliverFwd() {
      const half = this.halfRtt();
      const deliver = [];
      const stay = [];
      for (const p of this.pipeFwd) {
        if (p.killed) continue;
        if (this.time >= p.arriveRouter) {
          deliver.push(p);
        } else stay.push(p);
      }
      this.pipeFwd = stay;
      for (const p of deliver) {
        if (this.randomDrop > 0 && this.rng() < this.randomDrop) {
          this.markLost(p.seq, 'random');
          continue;
        }
        if (!this.enqueueOrDrop(p.seq)) continue;
      }
      const release = [];
      const hold = [];
      const bwStep = this.bandwidth * (1 / 60);
      let released = 0;
      for (const seq of this.routerQueue) {
        if (released < bwStep) {
          release.push(seq);
          released++;
        } else hold.push(seq);
      }
      this.routerQueue = hold;
      for (const seq of release) {
        const arriveRecv = this.time + half * 0.45;
        const vp = this.visualPackets.find(function (v) {
          return v.kind === 'data' && v.seq === seq && !v.killed;
        });
        if (vp) vp.arriveReceiver = arriveRecv;
        this._pendingRecv = this._pendingRecv || [];
        this._pendingRecv.push({ seq: seq, at: arriveRecv });
      }
    }

    deliverRecv() {
      if (!this._pendingRecv) this._pendingRecv = [];
      const now = this.time;
      const next = [];
      for (const item of this._pendingRecv) {
        if (now >= item.at) this.receiverOnData(item.seq);
        else next.push(item);
      }
      this._pendingRecv = next;
    }

    deliverBack() {
      const stay = [];
      for (const p of this.pipeBack) {
        if (p.killed) continue;
        if (this.time >= p.arriveSender) {
          const isDup = p.isDup;
          const ackBefore = this.sndUna;
          if (isDup) {
            this.handleAck(p.ackNum, true, p.dupOrdinal);
          } else {
            this.handleAck(p.ackNum, false, 0);
          }
          if (!isDup && p.ackNum > ackBefore) {
            const sample = this.time - p.born;
            this.rttEstimate = this.rttEstimate * 0.8 + sample * 0.2;
            this.rto = Math.max(TCP_CONST.MIN_RTO, this.rttEstimate * 2.5);
          }
        } else stay.push(p);
      }
      this.pipeBack = stay;
    }

    addVisual(pkt) {
      this.visualPackets.push(pkt);
      if (this.visualPackets.length > 120) {
        this.visualPackets = this.visualPackets.filter(function (p) {
          return !p.killed || (p.lostFx && this.time - p.lostFx.t < 1.2);
        }, this);
      }
    }

    killPacket(uid) {
      for (const p of this.visualPackets) {
        if (p.uid !== uid) continue;
        p.killed = true;
        p.lostFx = { t: this.time, reason: 'click' };
        if (p.kind === 'data') this.markLost(p.seq, 'click');
        else p.killed = true;
        tcpPushEvent(this, 'click-kill', { uid: uid, kind: p.kind });
        return true;
      }
      for (const p of this.pipeFwd) {
        if (p.uid === uid) {
          p.killed = true;
          this.markLost(p.seq, 'click');
          return true;
        }
      }
      for (const p of this.pipeBack) {
        if (p.uid === uid) {
          p.killed = true;
          return true;
        }
      }
      return false;
    }

    dropDataSeq(seq) {
      for (const p of this.pipeFwd) {
        if (p.seq === seq && !p.killed) {
          p.killed = true;
          this.markLost(seq, 'inject');
          return true;
        }
      }
      const idx = this.routerQueue.indexOf(seq);
      if (idx >= 0) {
        this.routerQueue.splice(idx, 1);
        this.markLost(seq, 'inject');
        return true;
      }
      return false;
    }

    burstCongestion() {
      const n = Math.max(2, this.queueMax - 1);
      for (let i = 0; i < n; i++) {
        this.enqueueOrDrop(900000 + i);
      }
      tcpPushEvent(this, 'burst', { filled: n });
    }

    step(dt) {
      if (this.paused) return;
      const scale = this.timeScale > 0 ? this.timeScale : 1;
      dt = dt * scale;
      this.time += dt;
      this.trySend();
      this.deliverFwd();
      this.deliverRecv();
      this.deliverBack();
      this.checkRto(dt);
      if (this.retxBlink > 0) this.retxBlink -= dt;
      if (this.chart.length === 0 || this.time - this.chart[this.chart.length - 1].t > 0.05) {
        tcpRecordChart(this, null);
      }
      this.updateVisuals(dt);
    }

    checkRto(dt) {
      if (this.flight.size === 0) {
        this.rtoTimer = this.rto;
        return;
      }
      this.rtoTimer -= dt;
      if (this.rtoTimer > 0) return;
      let oldest = null;
      let oldestT = Infinity;
      for (const [seq, meta] of this.flight) {
        if (meta.sentAt < oldestT) {
          oldestT = meta.sentAt;
          oldest = seq;
        }
      }
      if (oldest != null) {
        this.onLossResponse('rto');
        this.fastRetransmit();
        this.retxSeq = oldest;
        this.retxBlink = 0.45;
      }
      this.rtoTimer = this.rto;
    }

    updateVisuals(dt) {
      const half = this.halfRtt();
      for (const p of this.visualPackets) {
        if (p.killed && p.lostFx) continue;
        if (p.kind === 'data') {
          if (this.time < p.arriveRouter) {
            p.leg = 'fwd';
            p.x = (this.time - p.born) / (half * 0.55);
          } else if (p.arriveReceiver != null && this.time < p.arriveReceiver) {
            p.leg = 'mid';
            p.x = (this.time - p.arriveRouter) / (p.arriveReceiver - p.arriveRouter);
          } else if (p.arriveReceiver != null) {
            p.leg = 'done';
            p.x = 1;
          }
        } else {
          p.leg = 'back';
          p.x = tcpClamp((this.time - p.born) / half, 0, 1);
        }
      }
    }

    snapshot() {
      return {
        time: this.time,
        algorithm: this.algorithm,
        rtt: this.rtt,
        bandwidth: this.bandwidth,
        queueMax: this.queueMax,
        randomDrop: this.randomDrop,
        cwnd: this.cwnd,
        ssthresh: this.ssthresh,
        ccPhase: this.ccPhase,
        sndUna: this.sndUna,
        nextSeq: this.nextSeq,
        receiverNext: this.receiverNext,
        dupAckCount: this.dupAckCount,
        inFastRecovery: this.inFastRecovery,
        routerQLen: this.routerQueue.length,
        flight: Array.from(this.flight.keys()).sort(function (a, b) {
          return a - b;
        }),
        stats: Object.assign({}, this.stats),
        visualPackets: this.visualPackets.map(function (p) {
          return Object.assign({}, p);
        }),
        chartLen: this.chart.length,
      };
    }

    windowState() {
      const winEnd = this.sndUna + Math.max(1, Math.floor(this.cwnd));
      const cells = [];
      for (let s = this.sndUna + 1; s <= winEnd + 4; s++) {
        let state = 'locked';
        if (s <= this.sndUna) state = 'acked';
        else if (s <= winEnd) {
          if (this.flight.has(s)) state = 'flight';
          else state = 'ready';
        }
        if (this.retxSeq === s && this.retxBlink > 0) state = 'retx';
        cells.push({ seq: s, state: state });
      }
      return cells;
    }
  }

  globalThis.__TCP_ENGINE_EXPORT__ = {
    TcpFlowSimulator: TcpFlowSimulator,
    TCP_CONST: TCP_CONST,
    tcpClamp: tcpClamp,
  };
})();
/* ===== TCP_ENGINE_END ===== */