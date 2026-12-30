/* ===== K8S_ENGINE_START ===== */
(function (root) {
  'use strict';

  const K8S_CONST = Object.freeze({
    NODE_IDS: ['node-1', 'node-2', 'node-3', 'node-4'],
    NODE_SPECS: [
      { id: 'node-1', cpu: 4, mem: 8192, zone: 'az-a' },
      { id: 'node-2', cpu: 4, mem: 8192, zone: 'az-b' },
      { id: 'node-3', cpu: 2, mem: 4096, zone: 'az-a' },
      { id: 'node-4', cpu: 2, mem: 4096, zone: 'az-b' }
    ],
    PRESETS: [
      { name: 'gateway', replicas: 2, version: 'v1', cpuReq: 0.35, cpuLim: 0.8, memReq: 192, memLim: 384 },
      { name: 'order', replicas: 3, version: 'v1', cpuReq: 0.4, cpuLim: 0.9, memReq: 256, memLim: 512 },
      { name: 'payment', replicas: 2, version: 'v1', cpuReq: 0.32, cpuLim: 0.75, memReq: 224, memLim: 448 },
      { name: 'cache', replicas: 2, version: 'v1', cpuReq: 0.22, cpuLim: 0.55, memReq: 384, memLim: 768 }
    ],
    MAX_EVENTS: 1600,
    MAX_METRIC_POINTS: 240,
    MAX_PACKETS: 180,
    BASE_RPS: 56,
    IMAGE_PULL_SEC: 0.55,
    PROBE_SEC: 0.4,
    TERM_GRACE_SEC: 0.7,
    NODE_EVICT_GRACE: 2.4,
    BACKOFF_BASE: 2,
    BACKOFF_MAX: 16,
    METRIC_INTERVAL: 0.25,
    HPA_SYNC_PERIOD: 1.0
  });

  const POD_PHASE = Object.freeze({
    Pending: 'Pending',
    ContainerCreating: 'ContainerCreating',
    Running: 'Running',
    Terminating: 'Terminating',
    Evicted: 'Evicted',
    OOMKilled: 'OOMKilled',
    CrashLoopBackOff: 'CrashLoopBackOff'
  });

  const PHASE_LABEL = Object.freeze({
    Pending: '待调度',
    ContainerCreating: '创建中',
    Running: '运行中',
    Terminating: '终止中',
    Evicted: '已驱逐',
    OOMKilled: '内存溢出',
    CrashLoopBackOff: '退避重启'
  });

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function rngFactory(seed) {
    let a = (seed >>> 0) || 0x9e3779b9;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashName(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36).slice(0, 5);
  }

  class K8sSimulator {
    constructor(options) {
      options = options || {};
      this.seed = (options.seed !== undefined ? Number(options.seed) : Date.now()) >>> 0;
      this.rng = rngFactory(this.seed);
      this.onEvent = typeof options.onEvent === 'function' ? options.onEvent : null;
      this.simTime = 0;
      this.paused = false;
      this.speed = 1;
      this.nextPodSeq = 1;
      this.nextEvtId = 1;
      this.nextPktId = 1;
      this.events = [];
      this.packets = [];
      this.pending = [];
      this.pods = new Map();
      this.workloads = new Map();
      this.rollouts = new Map();
      this.nodes = {};
      this.controlPlane = {
        apiServer: { ok: true, beat: 0 },
        scheduler: { ok: true, beat: 0 },
        controller: { ok: true, beat: 0 },
        etcd: { ok: true, beat: 0 }
      };
      this.canary = {
        active: false,
        workload: null,
        stable: 'v1',
        canary: 'v2',
        weight: 0,
        stats: {
          stable: { req: 0, err: 0, latSum: 0 },
          canary: { req: 0, err: 0, latSum: 0 }
        }
      };
      this.traffic = { multiplier: 1, spikeUntil: 0, failed: 0, ok: 0 };
      this.metrics = { t: [], rps: [], cpu: [], mem: [], healthy: [], success: [] };
      this._metricAccum = 0;
      this._hpaAccum = 0;
      this._pktCarry = 0;
      this._chaos = { oomPods: new Set(), nodeKill: {} };
      this._initCluster();
      if (options.bootstrap !== false) this._bootstrapPresets(options.warmStart !== false);
    }

    _initCluster() {
      K8S_CONST.NODE_SPECS.forEach((s) => {
        this.nodes[s.id] = {
          id: s.id,
          zone: s.zone,
          cpuCap: s.cpu,
          memCap: s.mem,
          cpuAlloc: 0,
          memAlloc: 0,
          cpuUse: 0,
          memUse: 0,
          ready: true,
          cordoned: false,
          unreachableSince: null,
          pods: []
        };
      });
      this._emit('Normal', 'Node', 'cluster', '控制平面就绪：API Server / Scheduler / Controller / etcd 心跳正常', {});
    }

    _bootstrapPresets(warmStart) {
      K8S_CONST.PRESETS.forEach((p) => this.applyWorkload(p, { silent: true, schedule: !warmStart }));
      if (warmStart) this._warmPlaceAll();
      this._emit('Normal', 'Cluster', 'prod', '健康生产集群开局：四节点均衡运行多副本服务', {});
    }

    _warmPlaceAll() {
      const pending = [];
      this.pods.forEach((p) => {
        if (p.phase === POD_PHASE.Pending) pending.push(p);
      });
      pending.forEach((pod) => {
        const node = this._pickBalancedNode(pod) || this._pickNode(pod);
        if (!node) return;
        this._bindPod(pod, node);
        pod.phase = POD_PHASE.Running;
        pod.ready = true;
        pod.reason = '';
        pod.pullLeft = 0;
        pod.probeLeft = 0;
        pod.cpuUse = pod.cpuReq * 0.42;
        pod.memUse = pod.memReq * 0.55;
        this._emit('Normal', 'Pod', pod.id, `Started container ${pod.workload}:${pod.version} on ${node.id}`, { node: node.id });
        this._emit('Normal', 'Pod', pod.id, 'Readiness probe succeeded', {});
      });
      this._recomputeNodeUsage();
    }

    _emit(type, kind, name, message, extra) {
      const e = {
        id: this.nextEvtId++,
        time: this.simTime,
        type: type,
        involvedKind: kind,
        involvedName: name,
        message: message,
        extra: extra || {}
      };
      this.events.push(e);
      if (this.events.length > K8S_CONST.MAX_EVENTS) this.events.shift();
      const pod = this.pods.get(name);
      if (pod) {
        pod.historyEvents.push(e);
        if (pod.historyEvents.length > 40) pod.historyEvents.shift();
      }
      if (this.onEvent) this.onEvent(e);
      return e;
    }

    applyWorkload(spec, opts) {
      opts = opts || {};
      const name = String(spec.name || '').trim();
      if (!name) return null;
      const prev = this.workloads.get(name);
      const w = {
        name: name,
        replicas: Math.max(0, spec.replicas | 0),
        desiredReplicas: Math.max(0, spec.replicas | 0),
        version: spec.version || (prev && prev.version) || 'v1',
        cpuReq: Number(spec.cpuReq),
        cpuLim: Number(spec.cpuLim),
        memReq: Number(spec.memReq),
        memLim: Number(spec.memLim),
        hpa: prev
          ? prev.hpa
          : { enabled: false, min: 1, max: 12, targetCpu: 0.65, cooldown: 6, lastScaleAt: -1e9 }
      };
      if (spec.hpa) Object.assign(w.hpa, spec.hpa);
      this.workloads.set(name, w);
      this.pods.forEach((p) => {
        if (p.workload !== name) return;
        if (p.phase === POD_PHASE.Terminating || p.phase === POD_PHASE.Evicted) return;
        const dCpu = w.cpuReq - p.cpuReq;
        const dMem = w.memReq - p.memReq;
        if (p.node && (dCpu !== 0 || dMem !== 0)) {
          const n = this.nodes[p.node];
          if (n.cpuAlloc + dCpu > n.cpuCap + 1e-9 || n.memAlloc + dMem > n.memCap + 1e-9) {
            this._unbindPod(p);
            p.phase = POD_PHASE.Pending;
            p.ready = false;
            p.reason = this._failReason(p);
            if (this.pending.indexOf(p) < 0) this.pending.push(p);
            this._emit('Warning', 'Pod', p.id, '资源配额上调后重新调度: ' + p.reason, {});
          } else {
            n.cpuAlloc += dCpu;
            n.memAlloc += dMem;
          }
        }
        p.cpuReq = w.cpuReq;
        p.cpuLim = w.cpuLim;
        p.memReq = w.memReq;
        p.memLim = w.memLim;
        if (!this.rollouts.has(name) && !(this.canary.active && this.canary.workload === name)) {
          p.version = w.version;
        }
      });
      if (opts.schedule !== false) this._syncReplicaSet(name);
      else this._ensureReplicaCount(name, false);
      if (!opts.silent) {
        this._emit('Normal', 'Deployment', name, `应用工作负载 replicas=${w.desiredReplicas} version=${w.version}`, {});
      }
      return w;
    }

    _ensureReplicaCount(name, doSchedule) {
      const w = this.workloads.get(name);
      if (!w) return;
      const live = this._livePods(name);
      const need = w.desiredReplicas - live.length;
      if (need > 0) {
        for (let i = 0; i < need; i++) this._createPod(name, w.version, doSchedule);
      } else if (need < 0) {
        const victims = live
          .filter((p) => p.phase === POD_PHASE.Running || p.phase === POD_PHASE.Pending || p.phase === POD_PHASE.ContainerCreating)
          .slice(0, -need);
        victims.forEach((p) => this._terminatePod(p, 'ScaleDown'));
      }
    }

    scaleWorkload(name, replicas) {
      const w = this.workloads.get(name);
      if (!w) return false;
      w.desiredReplicas = Math.max(0, replicas | 0);
      w.replicas = w.desiredReplicas;
      this._syncReplicaSet(name);
      this._emit('Normal', 'Deployment', name, `伸缩期望副本数 → ${w.desiredReplicas}`, {});
      return true;
    }

    configureHPA(name, cfg) {
      const w = this.workloads.get(name);
      if (!w) return false;
      w.hpa.enabled = !!cfg.enabled;
      if (cfg.min !== undefined) w.hpa.min = Math.max(0, cfg.min | 0);
      if (cfg.max !== undefined) w.hpa.max = Math.max(w.hpa.min, cfg.max | 0);
      if (cfg.targetCpu !== undefined) w.hpa.targetCpu = clamp(Number(cfg.targetCpu), 0.1, 0.99);
      if (cfg.cooldown !== undefined) w.hpa.cooldown = Math.max(1, Number(cfg.cooldown));
      this._emit(
        'Normal',
        'HorizontalPodAutoscaler',
        name,
        w.hpa.enabled
          ? `HPA 启用 min=${w.hpa.min} max=${w.hpa.max} target=${Math.round(w.hpa.targetCpu * 100)}% cooldown=${w.hpa.cooldown}s`
          : 'HPA 已关闭',
        {}
      );
      return true;
    }

    _livePods(name) {
      const out = [];
      this.pods.forEach((p) => {
        if (p.workload !== name) return;
        if (p.phase === POD_PHASE.Terminating || p.phase === POD_PHASE.Evicted) return;
        out.push(p);
      });
      return out;
    }

    _syncReplicaSet(name) {
      this._ensureReplicaCount(name, true);
      this._drainPending();
    }

    _createPod(workload, version, doSchedule) {
      const w = this.workloads.get(workload);
      const seq = this.nextPodSeq++;
      const id = workload + '-' + hashName(workload + ':' + seq) + '-' + seq.toString(36);
      const pod = {
        id: id,
        workload: workload,
        version: version || w.version,
        node: null,
        phase: POD_PHASE.Pending,
        reason: '',
        cpuReq: w.cpuReq,
        cpuLim: w.cpuLim,
        memReq: w.memReq,
        memLim: w.memLim,
        cpuUse: 0.02,
        memUse: w.memReq * 0.35,
        restarts: 0,
        ready: false,
        terminating: false,
        pullLeft: K8S_CONST.IMAGE_PULL_SEC,
        probeLeft: K8S_CONST.PROBE_SEC,
        termLeft: 0,
        backoffLeft: 0,
        oomLeak: false,
        createdAt: this.simTime,
        lastProbeOk: false,
        cpuHist: [],
        memHist: [],
        historyEvents: []
      };
      this.pods.set(id, pod);
      if (doSchedule !== false) this._schedulePod(pod);
      else {
        this.pending.push(pod);
        pod.reason = 'queued';
      }
      return pod;
    }

    _schedulePod(pod) {
      if (pod.phase !== POD_PHASE.Pending && pod.phase !== POD_PHASE.CrashLoopBackOff) {
        if (pod.node) return true;
      }
      const node = this._pickNode(pod);
      if (!node) {
        pod.phase = POD_PHASE.Pending;
        pod.node = null;
        pod.ready = false;
        pod.reason = this._failReason(pod);
        if (this.pending.indexOf(pod) < 0) this.pending.push(pod);
        this._emit('Warning', 'Pod', pod.id, 'FailedScheduling: ' + pod.reason, { reason: pod.reason });
        return false;
      }
      this._bindPod(pod, node);
      pod.phase = POD_PHASE.ContainerCreating;
      pod.pullLeft = K8S_CONST.IMAGE_PULL_SEC;
      pod.probeLeft = K8S_CONST.PROBE_SEC;
      pod.ready = false;
      pod.reason = '';
      this._emit('Normal', 'Pod', pod.id, 'Scheduled → ' + node.id, { node: node.id });
      this._emit('Normal', 'Pod', pod.id, 'Pulling image "' + pod.workload + ':' + pod.version + '"', {});
      return true;
    }

    _bindPod(pod, node) {
      const idx = this.pending.indexOf(pod);
      if (idx >= 0) this.pending.splice(idx, 1);
      if (pod.node && pod.node !== node.id) this._unbindPod(pod);
      if (!pod.node) {
        node.pods.push(pod.id);
        node.cpuAlloc += pod.cpuReq;
        node.memAlloc += pod.memReq;
        pod.node = node.id;
      }
    }

    _unbindPod(pod) {
      if (!pod.node) return;
      const n = this.nodes[pod.node];
      if (n) {
        n.pods = n.pods.filter((id) => id !== pod.id);
        n.cpuAlloc = Math.max(0, n.cpuAlloc - pod.cpuReq);
        n.memAlloc = Math.max(0, n.memAlloc - pod.memReq);
      }
      pod.node = null;
    }

    _failReason(pod) {
      let anyReady = false;
      let cpuFit = false;
      let memFit = false;
      let bothFit = false;
      K8S_CONST.NODE_IDS.forEach((id) => {
        const n = this.nodes[id];
        if (!n.ready || n.cordoned) return;
        anyReady = true;
        const cpuOk = n.cpuCap - n.cpuAlloc + 1e-9 >= pod.cpuReq;
        const memOk = n.memCap - n.memAlloc + 1e-9 >= pod.memReq;
        if (cpuOk) cpuFit = true;
        if (memOk) memFit = true;
        if (cpuOk && memOk) bothFit = true;
      });
      if (!anyReady) return '0/4 nodes are available: node(s) were not ready or unschedulable';
      if (bothFit) return 'unfit for other constraints';
      if (!cpuFit && !memFit) return 'Insufficient cpu, Insufficient memory';
      if (!cpuFit) return 'Insufficient cpu';
      if (!memFit) return 'Insufficient memory';
      return 'Insufficient cpu, Insufficient memory';
    }

    _pickBalancedNode(pod) {
      let best = null;
      let bestCount = 1e9;
      K8S_CONST.NODE_IDS.forEach((id) => {
        const n = this.nodes[id];
        if (!n.ready || n.cordoned) return;
        if (n.cpuCap - n.cpuAlloc + 1e-9 < pod.cpuReq) return;
        if (n.memCap - n.memAlloc + 1e-9 < pod.memReq) return;
        if (n.pods.length < bestCount) {
          bestCount = n.pods.length;
          best = n;
        }
      });
      return best;
    }

    _pickNode(pod) {
      let best = null;
      let bestScore = -1e9;
      K8S_CONST.NODE_IDS.forEach((id) => {
        const n = this.nodes[id];
        if (!n.ready || n.cordoned) return;
        if (n.cpuCap - n.cpuAlloc + 1e-9 < pod.cpuReq) return;
        if (n.memCap - n.memAlloc + 1e-9 < pod.memReq) return;
        const cpuRemain = (n.cpuCap - n.cpuAlloc - pod.cpuReq) / n.cpuCap;
        const memRemain = (n.memCap - n.memAlloc - pod.memReq) / n.memCap;
        let same = 0;
        n.pods.forEach((pid) => {
          const p = this.pods.get(pid);
          if (p && p.workload === pod.workload) same++;
        });
        const spread = 1 / (1 + same);
        const occupancy = n.pods.length / 6;
        const score = cpuRemain * 34 + memRemain * 28 + spread * 22 - occupancy * 18;
        if (score > bestScore) {
          bestScore = score;
          best = n;
        }
      });
      return best;
    }

    _terminatePod(pod, reason) {
      if (!pod || pod.terminating || pod.phase === POD_PHASE.Terminating) return;
      pod.terminating = true;
      pod.ready = false;
      pod.phase = POD_PHASE.Terminating;
      pod.termLeft = K8S_CONST.TERM_GRACE_SEC;
      const idx = this.pending.indexOf(pod);
      if (idx >= 0) this.pending.splice(idx, 1);
      this._emit('Normal', 'Pod', pod.id, 'Killing container: ' + reason, {});
    }

    _evictPod(pod) {
      if (!pod || pod.phase === POD_PHASE.Evicted) return;
      this._unbindPod(pod);
      const idx = this.pending.indexOf(pod);
      if (idx >= 0) this.pending.splice(idx, 1);
      pod.phase = POD_PHASE.Evicted;
      pod.ready = false;
      pod.terminating = false;
      this._emit('Warning', 'Pod', pod.id, 'Evicted: node not ready', {});
      const w = this.workloads.get(pod.workload);
      if (w) {
        const live = this._livePods(pod.workload).length;
        if (live < w.desiredReplicas) this._createPod(pod.workload, pod.version, true);
      }
    }

    _drainPending() {
      const copy = this.pending.slice();
      copy.forEach((p) => {
        if (p.phase === POD_PHASE.Pending) this._schedulePod(p);
      });
    }

    startRollingUpdate(name, newVersion, maxSurge, maxUnavailable) {
      const w = this.workloads.get(name);
      if (!w) return false;
      maxSurge = maxSurge === undefined ? 1 : Math.max(0, maxSurge | 0);
      maxUnavailable = maxUnavailable === undefined ? 0 : Math.max(0, maxUnavailable | 0);
      this.rollouts.set(name, {
        newVersion: newVersion || 'v2',
        oldVersion: w.version,
        maxSurge: maxSurge,
        maxUnavailable: maxUnavailable,
        startedAt: this.simTime
      });
      w.version = newVersion || 'v2';
      this._emit(
        'Normal',
        'Deployment',
        name,
        `滚动更新开始 ${this.rollouts.get(name).oldVersion} → ${w.version} maxSurge=${maxSurge} maxUnavailable=${maxUnavailable}`,
        {}
      );
      this._advanceRollout(name);
      return true;
    }

    _advanceRollout(name) {
      const ro = this.rollouts.get(name);
      const w = this.workloads.get(name);
      if (!ro || !w) return;
      const all = this._livePods(name);
      const desired = w.desiredReplicas;
      const newPods = all.filter((p) => p.version === ro.newVersion);
      const oldReady = all.filter((p) => p.version === ro.oldVersion && p.phase === POD_PHASE.Running && p.ready);
      const newReady = newPods.filter((p) => p.phase === POD_PHASE.Running && p.ready);
      const totalLive = all.length;
      const maxTotal = desired + ro.maxSurge;
      if (newPods.length < desired && totalLive < maxTotal) {
        const canCreate = Math.min(desired - newPods.length, maxTotal - totalLive, Math.max(1, ro.maxSurge || 1));
        for (let i = 0; i < canCreate; i++) this._createPod(name, ro.newVersion, true);
      }
      const available = oldReady.length + newReady.length;
      const minAvailable = Math.max(0, desired - ro.maxUnavailable);
      if (newReady.length > 0 && oldReady.length > 0 && available > minAvailable) {
        const victim = oldReady[0];
        this._terminatePod(victim, 'RollingUpdate');
      }
      const oldLeft = this._livePods(name).filter((p) => p.version === ro.oldVersion).length;
      const readyNew = this._livePods(name).filter((p) => p.version === ro.newVersion && p.ready && p.phase === POD_PHASE.Running).length;
      if (oldLeft === 0 && readyNew >= desired) {
        this.rollouts.delete(name);
        this._emit('Normal', 'Deployment', name, '滚动更新完成 ' + ro.newVersion, {});
      }
    }

    setCanary(workload, weightPct, canaryVer) {
      const w = this.workloads.get(workload);
      if (!w) return false;
      canaryVer = canaryVer || 'v2';
      this.canary.active = true;
      this.canary.workload = workload;
      this.canary.stable = w.version === canaryVer ? 'v1' : w.version;
      this.canary.canary = canaryVer;
      this.canary.weight = clamp(weightPct | 0, 0, 100);
      const have = this._livePods(workload).some((p) => p.version === canaryVer);
      if (!have) this._createPod(workload, canaryVer, true);
      this._emit('Normal', 'Deployment', workload, `金丝雀权重 ${this.canary.weight}% → ${canaryVer}`, {});
      return true;
    }

    promoteCanary() {
      if (!this.canary.active || !this.canary.workload) return false;
      const name = this.canary.workload;
      const w = this.workloads.get(name);
      if (!w) return false;
      w.version = this.canary.canary;
      this._livePods(name)
        .filter((p) => p.version === this.canary.stable)
        .forEach((p) => this._terminatePod(p, 'CanaryPromote'));
      const need = w.desiredReplicas - this._livePods(name).filter((p) => p.version === w.version).length;
      for (let i = 0; i < Math.max(0, need); i++) this._createPod(name, w.version, true);
      this.canary.weight = 100;
      this._emit('Normal', 'Deployment', name, '金丝雀全量晋级至 ' + w.version, {});
      return true;
    }

    rollbackCanary() {
      if (!this.canary.active || !this.canary.workload) return false;
      const name = this.canary.workload;
      this._livePods(name)
        .filter((p) => p.version === this.canary.canary)
        .forEach((p) => this._terminatePod(p, 'CanaryRollback'));
      this.canary.weight = 0;
      this.canary.active = false;
      this._emit('Warning', 'Deployment', name, '金丝雀秒级回滚至 ' + this.canary.stable, {});
      this._syncReplicaSet(name);
      return true;
    }

    killNode(nodeId) {
      const n = this.nodes[nodeId];
      if (!n) return false;
      n.ready = false;
      n.unreachableSince = this.simTime;
      this._chaos.nodeKill[nodeId] = true;
      this.controlPlane.controller.ok = true;
      this._emit('Warning', 'Node', nodeId, 'NodeNotReady: 节点失联', {});
      return true;
    }

    recoverNode(nodeId) {
      const n = this.nodes[nodeId];
      if (!n) return false;
      n.ready = true;
      n.cordoned = false;
      n.unreachableSince = null;
      delete this._chaos.nodeKill[nodeId];
      this._emit('Normal', 'Node', nodeId, 'NodeReady: 节点恢复并参与再均衡', {});
      this._drainPending();
      this._rebalance();
      return true;
    }

    cordonNode(nodeId, flag) {
      const n = this.nodes[nodeId];
      if (!n) return false;
      n.cordoned = !!flag;
      this._emit('Normal', 'Node', nodeId, n.cordoned ? 'Node cordoned' : 'Node uncordoned', {});
      return true;
    }

    _rebalance() {
      this.pending.slice().forEach((p) => {
        if (p.phase === POD_PHASE.Pending) this._schedulePod(p);
      });
    }

    injectOOM(podId) {
      const p = this.pods.get(podId);
      if (!p) return false;
      p.oomLeak = true;
      this._chaos.oomPods.add(podId);
      this._emit('Warning', 'Pod', podId, '混沌注入：内存泄漏开始', {});
      return true;
    }

    clearOOM(podId) {
      const ids = podId ? [podId] : Array.from(this._chaos.oomPods);
      ids.forEach((id) => {
        const p = this.pods.get(id);
        if (p) {
          p.oomLeak = false;
          p.memUse = Math.min(p.memUse, p.memReq * 0.6);
        }
        this._chaos.oomPods.delete(id);
      });
      this._emit('Normal', 'Pod', podId || 'cluster', '内存泄漏已清理', {});
      return true;
    }

    raiseMemLimit(podId, memLim) {
      const p = this.pods.get(podId);
      if (!p) return false;
      const next = Math.max(p.memReq, Number(memLim));
      p.memLim = next;
      const w = this.workloads.get(p.workload);
      if (w) w.memLim = Math.max(w.memLim, next);
      this._emit('Normal', 'Pod', podId, `内存上限调整为 ${next}Mi`, {});
      return true;
    }

    trafficSpike(mult, durationSec) {
      mult = mult === undefined ? 5 : Number(mult);
      durationSec = durationSec === undefined ? 14 : Number(durationSec);
      this.traffic.multiplier = mult;
      this.traffic.spikeUntil = this.simTime + durationSec;
      this._emit('Warning', 'Ingress', 'gateway', `${mult}× 流量洪峰注入，持续 ${durationSec}s`, {});
      this.workloads.forEach((w, name) => {
        if (!w.hpa.enabled) {
          this.configureHPA(name, {
            enabled: true,
            min: w.desiredReplicas,
            max: Math.max(w.hpa.max, w.desiredReplicas * 3, 8),
            targetCpu: w.hpa.targetCpu,
            cooldown: Math.min(w.hpa.cooldown, 4)
          });
        }
      });
      return true;
    }

    clearSpike() {
      this.traffic.multiplier = 1;
      this.traffic.spikeUntil = 0;
      this._emit('Normal', 'Ingress', 'gateway', '流量洪峰已手动解除', {});
    }

    _readyBackends(workload) {
      const list = [];
      this.pods.forEach((p) => {
        if (workload && p.workload !== workload) return;
        if (p.ready && p.phase === POD_PHASE.Running && !p.terminating) list.push(p);
      });
      return list;
    }

    _pickBackend(workload) {
      const ready = this._readyBackends(workload);
      if (!ready.length) return null;
      if (this.canary.active && this.canary.workload === workload) {
        const stable = ready.filter((p) => p.version === this.canary.stable);
        const can = ready.filter((p) => p.version === this.canary.canary);
        const roll = this.rng() * 100;
        if (can.length && roll < this.canary.weight) return can[Math.floor(this.rng() * can.length)];
        if (stable.length) return stable[Math.floor(this.rng() * stable.length)];
        return ready[Math.floor(this.rng() * ready.length)];
      }
      return ready[Math.floor(this.rng() * ready.length)];
    }

    _oomKill(pod) {
      pod.restarts += 1;
      pod.ready = false;
      pod.phase = POD_PHASE.OOMKilled;
      this._emit('Warning', 'Pod', pod.id, 'OOMKilled exit code 137', { exitCode: 137 });
      const backoff = Math.min(K8S_CONST.BACKOFF_MAX, K8S_CONST.BACKOFF_BASE * Math.pow(2, Math.min(pod.restarts - 1, 3)));
      pod.backoffLeft = backoff;
      pod.phase = POD_PHASE.CrashLoopBackOff;
      pod.memUse = pod.memReq * 0.3;
      pod.cpuUse = 0.02;
      this._emit(
        'Warning',
        'Pod',
        pod.id,
        `Back-off restarting failed container，CrashLoopBackOff ${backoff.toFixed(0)}s，重启 #${pod.restarts}`,
        { backoff: backoff }
      );
    }

    step(dt) {
      if (this.paused) return;
      dt = clamp(dt, 0.001, 0.25) * (this.speed || 1);
      this.simTime += dt;
      this._stepControlPlane(dt);
      this._stepNodes(dt);
      this._stepPods(dt);
      this._hpaAccum += dt;
      if (this._hpaAccum >= K8S_CONST.HPA_SYNC_PERIOD) {
        this._hpaAccum = 0;
        this._stepHPA();
      }
      this.rollouts.forEach((_, name) => this._advanceRollout(name));
      this._stepTraffic(dt);
      this._recomputeNodeUsage();
      this._stepMetrics(dt);
      this._drainPending();
    }

    _stepControlPlane(dt) {
      const keys = ['apiServer', 'scheduler', 'controller', 'etcd'];
      keys.forEach((k, i) => {
        this.controlPlane[k].beat = (this.controlPlane[k].beat + dt * (2.2 + i * 0.15)) % (Math.PI * 2);
        this.controlPlane[k].ok = true;
      });
    }

    _stepNodes(dt) {
      K8S_CONST.NODE_IDS.forEach((id) => {
        const n = this.nodes[id];
        if (n.unreachableSince === null) return;
        if (this.simTime - n.unreachableSince < K8S_CONST.NODE_EVICT_GRACE) return;
        n.pods.slice().forEach((pid) => {
          const p = this.pods.get(pid);
          if (p && p.phase !== POD_PHASE.Evicted) this._evictPod(p);
        });
      });
    }

    _stepPods(dt) {
      const dead = [];
      this.pods.forEach((pod) => {
        if (pod.phase === POD_PHASE.Terminating) {
          pod.termLeft -= dt;
          if (pod.termLeft <= 0) {
            this._unbindPod(pod);
            dead.push(pod.id);
          }
          return;
        }
        if (pod.phase === POD_PHASE.Evicted) {
          dead.push(pod.id);
          return;
        }
        if (pod.phase === POD_PHASE.CrashLoopBackOff) {
          pod.backoffLeft -= dt;
          if (pod.backoffLeft <= 0) {
            if (pod.node && this.nodes[pod.node] && this.nodes[pod.node].ready) {
              pod.phase = POD_PHASE.ContainerCreating;
              pod.pullLeft = K8S_CONST.IMAGE_PULL_SEC * 0.6;
              pod.ready = false;
              this._emit('Normal', 'Pod', pod.id, 'Restarting container after back-off', {});
            } else {
              this._unbindPod(pod);
              pod.phase = POD_PHASE.Pending;
              this._schedulePod(pod);
            }
          }
          return;
        }
        if (pod.phase === POD_PHASE.ContainerCreating) {
          pod.pullLeft -= dt;
          if (pod.pullLeft <= 0) {
            pod.phase = POD_PHASE.Running;
            pod.probeLeft = K8S_CONST.PROBE_SEC;
            pod.ready = false;
            this._emit('Normal', 'Pod', pod.id, 'Created container ' + pod.workload, {});
            this._emit('Normal', 'Pod', pod.id, 'Started container ' + pod.workload, {});
          }
          return;
        }
        if (pod.phase === POD_PHASE.Running) {
          if (!pod.ready) {
            pod.probeLeft -= dt;
            if (pod.probeLeft <= 0) {
              pod.ready = true;
              pod.lastProbeOk = true;
              this._emit('Normal', 'Pod', pod.id, 'Readiness probe succeeded', {});
            }
          }
          if (pod.oomLeak) {
            pod.memUse += dt * Math.max(40, pod.memLim * 0.42);
          } else {
            const targetMem = pod.memReq * (0.48 + pod.cpuUse * 0.25);
            pod.memUse += (targetMem - pod.memUse) * Math.min(1, dt * 1.4);
          }
          if (pod.memUse >= pod.memLim) this._oomKill(pod);
          pod.cpuHist.push(pod.cpuUse);
          pod.memHist.push(pod.memUse);
          if (pod.cpuHist.length > 48) pod.cpuHist.shift();
          if (pod.memHist.length > 48) pod.memHist.shift();
        }
      });
      dead.forEach((id) => this.pods.delete(id));
    }

    _stepHPA() {
      this.workloads.forEach((w, name) => {
        if (!w.hpa.enabled) return;
        if (this.simTime - w.hpa.lastScaleAt < w.hpa.cooldown) return;
        const running = this._livePods(name).filter((p) => p.phase === POD_PHASE.Running);
        if (!running.length) return;
        let util = 0;
        running.forEach((p) => {
          util += p.cpuUse / Math.max(0.05, p.cpuReq);
        });
        util /= running.length;
        let desired = Math.ceil(running.length * (util / Math.max(0.05, w.hpa.targetCpu)));
        desired = clamp(desired, w.hpa.min, w.hpa.max);
        if (desired !== w.desiredReplicas) {
          const from = w.desiredReplicas;
          w.desiredReplicas = desired;
          w.replicas = desired;
          w.hpa.lastScaleAt = this.simTime;
          this._emit(
            'Normal',
            'HorizontalPodAutoscaler',
            name,
            `HPA 伸缩 ${from} → ${desired}（CPU 利用率 ${(util * 100).toFixed(0)}% / 目标 ${(w.hpa.targetCpu * 100).toFixed(0)}%）`,
            { from: from, to: desired, util: util }
          );
          this._syncReplicaSet(name);
        }
      });
    }

    _workloadList() {
      return Array.from(this.workloads.keys());
    }

    _stepTraffic(dt) {
      if (this.traffic.spikeUntil > 0 && this.simTime >= this.traffic.spikeUntil) {
        this.traffic.multiplier = 1;
        this.traffic.spikeUntil = 0;
        this._emit('Normal', 'Ingress', 'gateway', '流量洪峰退去，恢复基线 RPS', {});
      }
      const names = this._workloadList();
      if (!names.length) return;
      const rps = K8S_CONST.BASE_RPS * this.traffic.multiplier;
      this._pktCarry += rps * dt;
      let n = Math.floor(this._pktCarry);
      this._pktCarry -= n;
      n = Math.min(n, 48);
      const loadGain = 0.018 * this.traffic.multiplier;
      this.pods.forEach((p) => {
        if (p.phase === POD_PHASE.Running) {
          const idle = p.cpuReq * 0.18;
          p.cpuUse += (idle - p.cpuUse) * Math.min(1, dt * 1.1);
        }
      });
      for (let i = 0; i < n; i++) {
        const wl = names[Math.floor(this.rng() * names.length)];
        const pod = this._pickBackend(wl);
        const latency = 12 + this.rng() * 18 + (this.traffic.multiplier - 1) * 9;
        const errP = 0.006 * this.traffic.multiplier + (pod && pod.oomLeak ? 0.08 : 0);
        const ok = !!pod && this.rng() >= errP;
        if (!pod) {
          this.traffic.failed += 1;
        } else {
          pod.cpuUse = clamp(pod.cpuUse + loadGain * (0.6 + this.rng() * 0.8), 0.02, pod.cpuLim * 1.08);
          if (ok) this.traffic.ok += 1;
          else this.traffic.failed += 1;
          if (this.canary.active && wl === this.canary.workload) {
            const bucket = pod.version === this.canary.canary ? this.canary.stats.canary : this.canary.stats.stable;
            bucket.req += 1;
            bucket.latSum += latency + (pod.version === this.canary.canary ? 4 : 0);
            if (!ok) bucket.err += 1;
          }
        }
        this.packets.push({
          id: this.nextPktId++,
          t: this.simTime,
          workload: wl,
          podId: pod ? pod.id : null,
          nodeId: pod ? pod.node : null,
          version: pod ? pod.version : null,
          ok: ok,
          latencyMs: latency,
          born: this.simTime
        });
        if (this.packets.length > K8S_CONST.MAX_PACKETS) this.packets.shift();
      }
    }

    _recomputeNodeUsage() {
      K8S_CONST.NODE_IDS.forEach((id) => {
        const n = this.nodes[id];
        let cpu = 0;
        let mem = 0;
        n.pods.forEach((pid) => {
          const p = this.pods.get(pid);
          if (!p) return;
          cpu += p.cpuUse;
          mem += p.memUse;
        });
        n.cpuUse = cpu;
        n.memUse = mem;
      });
    }

    _stepMetrics(dt) {
      this._metricAccum += dt;
      if (this._metricAccum < K8S_CONST.METRIC_INTERVAL) return;
      this._metricAccum = 0;
      let cpuUse = 0;
      let memUse = 0;
      let cpuCap = 0;
      let memCap = 0;
      let readyN = 0;
      let totalN = 0;
      K8S_CONST.NODE_IDS.forEach((id) => {
        const n = this.nodes[id];
        cpuCap += n.cpuCap;
        memCap += n.memCap;
        if (n.ready) {
          cpuUse += n.cpuUse;
          memUse += n.memUse;
        }
      });
      this.pods.forEach((p) => {
        if (p.phase === POD_PHASE.Evicted) return;
        totalN += 1;
        if (p.ready && p.phase === POD_PHASE.Running) readyN += 1;
      });
      const recent = this.packets.slice(-60);
      const ok = recent.filter((p) => p.ok).length;
      const success = recent.length ? ok / recent.length : 1;
      const healthy = totalN ? readyN / totalN : 1;
      const rps = K8S_CONST.BASE_RPS * this.traffic.multiplier;
      const row = {
        t: this.simTime,
        rps: rps,
        cpu: cpuCap ? cpuUse / cpuCap : 0,
        mem: memCap ? memUse / memCap : 0,
        healthy: healthy,
        success: success
      };
      ['t', 'rps', 'cpu', 'mem', 'healthy', 'success'].forEach((k) => {
        this.metrics[k].push(row[k]);
        if (this.metrics[k].length > K8S_CONST.MAX_METRIC_POINTS) this.metrics[k].shift();
      });
    }

    kubectl(cmd) {
      const raw = String(cmd || '').trim().replace(/^kubectl\s+/i, '').replace(/^:/, '');
      const parts = raw.split(/\s+/).filter(Boolean);
      if (!parts.length) return '用法: get nodes | get pods | get events | describe pod <id> | describe node <id>';
      const verb = parts[0].toLowerCase();
      const noun = (parts[1] || '').toLowerCase();
      if (verb === 'get' && (noun === 'nodes' || noun === 'node' || noun === 'no')) {
        return K8S_CONST.NODE_IDS.map((id) => {
          const n = this.nodes[id];
          const st = n.ready ? (n.cordoned ? 'Ready,SchedulingDisabled' : 'Ready') : 'NotReady';
          return `${id}\t${st}\tcpu ${n.cpuAlloc.toFixed(2)}/${n.cpuCap}\tmem ${n.memAlloc.toFixed(0)}/${n.memCap}Mi\tpods ${n.pods.length}`;
        }).join('\n');
      }
      if (verb === 'get' && (noun === 'pods' || noun === 'pod' || noun === 'po')) {
        const lines = [];
        this.pods.forEach((p) => {
          lines.push(`${p.id}\t${p.phase}\t${p.ready ? '1/1' : '0/1'}\t↺${p.restarts}\t${p.node || '<none>'}\t${p.workload}:${p.version}`);
        });
        this.pending.forEach((p) => {
          if (!lines.some((l) => l.indexOf(p.id) === 0)) {
            lines.push(`${p.id}\tPending\t0/1\t↺${p.restarts}\t<none>\t${p.reason}`);
          }
        });
        return lines.join('\n') || 'No resources found';
      }
      if (verb === 'get' && (noun === 'events' || noun === 'event' || noun === 'ev')) {
        return this.events
          .slice(-30)
          .map((e) => `${e.time.toFixed(1)}\t${e.type}\t${e.involvedKind}/${e.involvedName}\t${e.message}`)
          .join('\n');
      }
      if (verb === 'describe' && (noun === 'pod' || noun === 'po')) {
        return this.describePod(parts[2]);
      }
      if (verb === 'describe' && (noun === 'node' || noun === 'no')) {
        return this.describeNode(parts[2]);
      }
      if (verb === 'get' && noun === 'deploy') {
        const lines = [];
        this.workloads.forEach((w) => {
          const ready = this._livePods(w.name).filter((p) => p.ready).length;
          lines.push(`${w.name}\t${ready}/${w.desiredReplicas}\t${w.version}\tcpu ${w.cpuReq}/${w.cpuLim}\tmem ${w.memReq}/${w.memLim}`);
        });
        return lines.join('\n');
      }
      return '未知命令。支持: get nodes, get pods, get events, get deploy, describe pod <id>, describe node <id>';
    }

    describePod(id) {
      const p = this.pods.get(id);
      if (!p) return 'Error from server (NotFound): pods "' + id + '" not found';
      return [
        'Name:         ' + p.id,
        'Workload:     ' + p.workload,
        'Version:      ' + p.version,
        'Node:         ' + (p.node || '<none>'),
        'Status:       ' + p.phase + (p.ready ? ' (Ready)' : ''),
        'Reason:       ' + (p.reason || '-'),
        'Restarts:     ' + p.restarts,
        'CPU:          req ' + p.cpuReq + ' lim ' + p.cpuLim + ' use ' + p.cpuUse.toFixed(3),
        'Memory:       req ' + p.memReq + 'Mi lim ' + p.memLim + 'Mi use ' + p.memUse.toFixed(1) + 'Mi',
        'OOM leak:     ' + (p.oomLeak ? 'yes' : 'no'),
        'Backoff left: ' + (p.backoffLeft > 0 ? p.backoffLeft.toFixed(1) + 's' : '-')
      ].join('\n');
    }

    describeNode(id) {
      const n = this.nodes[id];
      if (!n) return 'Error from server (NotFound): nodes "' + id + '" not found';
      return [
        'Name:     ' + n.id,
        'Zone:     ' + n.zone,
        'Ready:    ' + n.ready,
        'Cordon:   ' + n.cordoned,
        'CPU:      alloc ' + n.cpuAlloc.toFixed(2) + ' / cap ' + n.cpuCap + ' / use ' + n.cpuUse.toFixed(2),
        'Memory:   alloc ' + n.memAlloc.toFixed(0) + ' / cap ' + n.memCap + ' / use ' + n.memUse.toFixed(0),
        'Pods:     ' + n.pods.join(', ')
      ].join('\n');
    }

    snapshot() {
      const nodeSnap = {};
      K8S_CONST.NODE_IDS.forEach((id) => {
        const n = this.nodes[id];
        nodeSnap[id] = {
          id: n.id,
          zone: n.zone,
          cpuCap: n.cpuCap,
          memCap: n.memCap,
          cpuAlloc: n.cpuAlloc,
          memAlloc: n.memAlloc,
          cpuUse: n.cpuUse,
          memUse: n.memUse,
          cpuReqPct: n.cpuCap ? n.cpuAlloc / n.cpuCap : 0,
          memReqPct: n.memCap ? n.memAlloc / n.memCap : 0,
          cpuUsePct: n.cpuCap ? n.cpuUse / n.cpuCap : 0,
          memUsePct: n.memCap ? n.memUse / n.memCap : 0,
          ready: n.ready,
          cordoned: n.cordoned,
          podCount: n.pods.length
        };
      });
      const pods = [];
      this.pods.forEach((p) => {
        pods.push({
          id: p.id,
          workload: p.workload,
          version: p.version,
          node: p.node,
          phase: p.phase,
          phaseLabel: PHASE_LABEL[p.phase] || p.phase,
          reason: p.reason,
          ready: p.ready,
          restarts: p.restarts,
          cpuUse: p.cpuUse,
          memUse: p.memUse,
          cpuReq: p.cpuReq,
          memReq: p.memReq,
          cpuLim: p.cpuLim,
          memLim: p.memLim,
          oomLeak: p.oomLeak,
          backoffLeft: p.backoffLeft,
          cpuHist: p.cpuHist.slice(),
          memHist: p.memHist.slice(),
          historyEvents: p.historyEvents.slice(-12)
        });
      });
      const pending = this.pending.map((p) => ({
        id: p.id,
        workload: p.workload,
        version: p.version,
        reason: p.reason,
        cpuReq: p.cpuReq,
        memReq: p.memReq
      }));
      const workloads = [];
      this.workloads.forEach((w) => {
        const live = this._livePods(w.name);
        workloads.push({
          name: w.name,
          replicas: w.desiredReplicas,
          desiredReplicas: w.desiredReplicas,
          ready: live.filter((p) => p.ready && p.phase === POD_PHASE.Running).length,
          version: w.version,
          cpuReq: w.cpuReq,
          cpuLim: w.cpuLim,
          memReq: w.memReq,
          memLim: w.memLim,
          hpa: Object.assign({}, w.hpa)
        });
      });
      const cstat = this.canary.stats;
      const canaryView = {
        active: this.canary.active,
        workload: this.canary.workload,
        stable: this.canary.stable,
        canary: this.canary.canary,
        weight: this.canary.weight,
        stableLatency: cstat.stable.req ? cstat.stable.latSum / cstat.stable.req : 0,
        canaryLatency: cstat.canary.req ? cstat.canary.latSum / cstat.canary.req : 0,
        stableError: cstat.stable.req ? cstat.stable.err / cstat.stable.req : 0,
        canaryError: cstat.canary.req ? cstat.canary.err / cstat.canary.req : 0
      };
      return {
        simTime: this.simTime,
        paused: this.paused,
        speed: this.speed,
        controlPlane: {
          apiServer: this.controlPlane.apiServer.ok,
          scheduler: this.controlPlane.scheduler.ok,
          controller: this.controlPlane.controller.ok,
          etcd: this.controlPlane.etcd.ok,
          beats: {
            apiServer: this.controlPlane.apiServer.beat,
            scheduler: this.controlPlane.scheduler.beat,
            controller: this.controlPlane.controller.beat,
            etcd: this.controlPlane.etcd.beat
          }
        },
        nodes: nodeSnap,
        workloads: workloads,
        pods: pods,
        pending: pending,
        canary: canaryView,
        traffic: Object.assign({}, this.traffic),
        packets: this.packets.slice(-40),
        metrics: {
          t: this.metrics.t.slice(),
          rps: this.metrics.rps.slice(),
          cpu: this.metrics.cpu.slice(),
          mem: this.metrics.mem.slice(),
          healthy: this.metrics.healthy.slice(),
          success: this.metrics.success.slice()
        },
        events: this.events.slice(-240),
        rollouts: Array.from(this.rollouts.entries()).map(([name, ro]) => Object.assign({ name: name }, ro))
      };
    }
  }

  const api = {
    K8sSimulator: K8sSimulator,
    K8S_CONST: K8S_CONST,
    POD_PHASE: POD_PHASE,
    PHASE_LABEL: PHASE_LABEL
  };
  root.__K8S_ENGINE_EXPORT__ = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
/* ===== K8S_ENGINE_END ===== */
