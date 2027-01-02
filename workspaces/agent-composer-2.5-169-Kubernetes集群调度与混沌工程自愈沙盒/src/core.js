/* ===== K8S_ENGINE_START ===== */
(function () {
  'use strict';

  const K8S_CONST = Object.freeze({
    NODE_IDS: ['node-1', 'node-2', 'node-3', 'node-4'],
    MAX_EVENTS: 1200,
    MAX_METRIC_POINTS: 240,
    BASE_RPS: 48,
    IMAGE_PULL_SEC: 0.45,
    PROBE_INTERVAL: 0.35,
    NODE_NOT_READY_GRACE: 2.2,
    BACKOFF_BASE: 2.0,
    BACKOFF_MAX: 60,
    PRESETS: [
      { name: 'gateway', replicas: 2, version: 'v1', cpuReq: 0.15, cpuLim: 0.4, memReq: 128, memLim: 256 },
      { name: 'order', replicas: 3, version: 'v1', cpuReq: 0.2, cpuLim: 0.5, memReq: 192, memLim: 384 },
      { name: 'payment', replicas: 2, version: 'v1', cpuReq: 0.18, cpuLim: 0.45, memReq: 160, memLim: 320 },
      { name: 'cache', replicas: 2, version: 'v1', cpuReq: 0.12, cpuLim: 0.35, memReq: 256, memLim: 512 }
    ]
  });

  function k8sClamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function k8sRng(seed) {
    let a = (seed >>> 0) || 0x6c078965;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function k8sUid(prefix) {
    return prefix + '-' + Math.random().toString(36).slice(2, 8);
  }

  const POD_PHASE = Object.freeze({
    Pending: 'Pending',
    ContainerCreating: 'ContainerCreating',
    Running: 'Running',
    Terminating: 'Terminating',
    Evicted: 'Evicted',
    OOMKilled: 'OOMKilled',
    CrashLoopBackOff: 'CrashLoopBackOff'
  });

  class K8sSimulator {
    constructor(options) {
      options = options || {};
      this.onEvent = typeof options.onEvent === 'function' ? options.onEvent : null;
      this.seed = (options.seed !== undefined ? Number(options.seed) : Date.now()) >>> 0;
      this.rng = k8sRng(this.seed);
      this.simTime = 0;
      this.nextPodSeq = 1;
      this.nextEvtId = 1;
      this.events = [];
      this.packets = [];
      this.pending = [];
      this.pods = new Map();
      this.workloads = new Map();
      this.rollouts = new Map();
      this.canary = { active: false, workload: null, stable: 'v1', canary: 'v2', weight: 0 };
      this.traffic = { multiplier: 1, spikeUntil: 0 };
      this.metrics = { rps: [], cpu: [], mem: [], healthy: [], success: [], t: [] };
      this._metricAccum = 0;
      this._chaos = { oomPod: null, node2Kill: false, node2RecoverAt: 0 };
      this._initCluster();
      if (options.bootstrap !== false) this._bootstrapPresets();
    }

    _initCluster() {
      const specs = [
        { id: 'node-1', cpu: 4, mem: 8192 },
        { id: 'node-2', cpu: 4, mem: 8192 },
        { id: 'node-3', cpu: 2, mem: 4096 },
        { id: 'node-4', cpu: 2, mem: 4096 }
      ];
      this.controlPlane = {
        apiServer: true,
        scheduler: true,
        controller: true,
        etcd: true,
        heartbeatPhase: 0
      };
      this.nodes = {};
      specs.forEach((s) => {
        this.nodes[s.id] = {
          id: s.id,
          cpuCap: s.cpu,
          memCap: s.mem,
          cpuAlloc: 0,
          memAlloc: 0,
          ready: true,
          cordoned: false,
          unreachableSince: null,
          pods: []
        };
      });
      this._emit('Normal', 'cluster', 'Cluster', 'K8sChaos Sim 控制平面就绪，四节点生产集群上线', {});
    }

    _bootstrapPresets() {
      K8S_CONST.PRESETS.forEach((p) => this.applyWorkloadSpec(p.name, p));
      this._reconcileAll();
    }

    _emit(type, involvedKind, involvedName, message, extra) {
      const e = {
        id: this.nextEvtId++,
        time: this.simTime,
        type,
        involvedKind,
        involvedName,
        message,
        extra: extra || {}
      };
      this.events.push(e);
      if (this.events.length > K8S_CONST.MAX_EVENTS) this.events.shift();
      if (this.onEvent) this.onEvent(e);
      return e;
    }

    applyWorkloadSpec(name, spec) {
      const w = {
        name,
        replicas: spec.replicas | 0,
        version: spec.version || 'v1',
        cpuReq: Number(spec.cpuReq),
        cpuLim: Number(spec.cpuLim),
        memReq: Number(spec.memReq),
        memLim: Number(spec.memLim),
        hpa: spec.hpa
          ? Object.assign(
              { enabled: false, min: 1, max: 10, targetCpu: 0.65, cooldown: 8, lastScaleAt: -1e9 },
              spec.hpa
            )
          : { enabled: false, min: 1, max: 10, targetCpu: 0.65, cooldown: 8, lastScaleAt: -1e9 },
        desiredReplicas: spec.replicas | 0
      };
      this.workloads.set(name, w);
      this._syncReplicaSet(name);
      return w;
    }

    scaleWorkload(name, replicas) {
      const w = this.workloads.get(name);
      if (!w) return false;
      w.desiredReplicas = Math.max(0, replicas | 0);
      w.replicas = w.desiredReplicas;
      this._syncReplicaSet(name);
      this._emit('Normal', 'deployment', name, `伸缩期望副本数 → ${w.desiredReplicas}`, {});
      return true;
    }

    setWorkloadResources(name, cpuReq, cpuLim, memReq, memLim) {
      const w = this.workloads.get(name);
      if (!w) return false;
      w.cpuReq = cpuReq;
      w.cpuLim = cpuLim;
      w.memReq = memReq;
      w.memLim = memLim;
      this.pods.forEach((p) => {
        if (p.workload === name && p.phase !== POD_PHASE.Terminating) {
          p.cpuReq = cpuReq;
          p.cpuLim = cpuLim;
          p.memReq = memReq;
          p.memLim = memLim;
        }
      });
      return true;
    }

    configureHPA(name, cfg) {
      const w = this.workloads.get(name);
      if (!w) return false;
      Object.assign(w.hpa, cfg);
      w.hpa.enabled = !!cfg.enabled;
      return true;
    }

    _syncReplicaSet(name) {
      const w = this.workloads.get(name);
      if (!w) return;
      const live = [];
      this.pods.forEach((p) => {
        if (p.workload === name && p.phase !== POD_PHASE.Terminating && p.phase !== POD_PHASE.Evicted) live.push(p);
      });
      const need = w.desiredReplicas - live.length;
      if (need > 0) {
        for (let i = 0; i < need; i++) this._createPod(name, w.version);
      } else if (need < 0) {
        const victims = live.filter((p) => p.phase === POD_PHASE.Running || p.phase === POD_PHASE.Pending).slice(0, -need);
        victims.forEach((p) => this._terminatePod(p, 'scale down'));
      }
    }

    _createPod(workload, version, opts) {
      opts = opts || {};
      const w = this.workloads.get(workload);
      const id = `${workload}-${this.nextPodSeq++}`;
      const pod = {
        id,
        workload,
        version: version || w.version,
        node: null,
        phase: POD_PHASE.Pending,
        reason: '',
        cpuReq: w.cpuReq,
        cpuLim: w.cpuLim,
        memReq: w.memReq,
        memLim: w.memLim,
        cpuUse: 0.02,
        memUse: w.memReq * 0.4,
        restarts: 0,
        ready: false,
        terminating: false,
        pullLeft: K8S_CONST.IMAGE_PULL_SEC,
        probeTimer: 0,
        backoffUntil: 0,
        oomLeak: false,
        createdAt: this.simTime,
        labels: { app: workload, version: version || w.version }
      };
      this.pods.set(id, pod);
      if (opts.schedule !== false) this._schedulePod(pod);
      else this.pending.push(pod);
      return pod;
    }

    _schedulePod(pod) {
      const node = this._pickNode(pod);
      if (!node) {
        pod.phase = POD_PHASE.Pending;
        pod.node = null;
        if (!this.pending.includes(pod)) this.pending.push(pod);
        const why = this._scheduleFailReason(pod);
        pod.reason = why;
        this._emit('Warning', 'pod', pod.id, `调度失败: ${why}`, { reason: why });
        return false;
      }
      const idx = this.pending.indexOf(pod);
      if (idx >= 0) this.pending.splice(idx, 1);
      pod.node = node.id;
      pod.phase = POD_PHASE.ContainerCreating;
      pod.pullLeft = K8S_CONST.IMAGE_PULL_SEC;
      pod.ready = false;
      node.pods.push(pod.id);
      node.cpuAlloc += pod.cpuReq;
      node.memAlloc += pod.memReq;
      pod.reason = '';
      this._emit('Normal', 'pod', pod.id, `Scheduled → ${node.id}`, { node: node.id });
      return true;
    }

    _scheduleFailReason(pod) {
      let cpuOk = false;
      let memOk = false;
      K8S_CONST.NODE_IDS.forEach((nid) => {
        const n = this.nodes[nid];
        if (!n.ready || n.cordoned || n.unreachableSince) return;
        if (n.cpuCap - n.cpuAlloc >= pod.cpuReq) cpuOk = true;
        if (n.memCap - n.memAlloc >= pod.memReq) memOk = true;
      });
      if (!cpuOk && !memOk) return 'Insufficient cpu, Insufficient memory';
      if (!cpuOk) return 'Insufficient cpu';
      if (!memOk) return 'Insufficient memory';
      return 'no nodes available';
    }

    _pickNode(pod) {
      let best = null;
      let bestScore = -1;
      K8S_CONST.NODE_IDS.forEach((nid) => {
        const n = this.nodes[nid];
        if (!n.ready || n.cordoned || n.unreachableSince) return;
        if (n.cpuCap - n.cpuAlloc < pod.cpuReq) return;
        if (n.memCap - n.memAlloc < pod.memReq) return;
        const cpuRem = n.cpuCap - n.cpuAlloc;
        const memRem = n.memCap - n.memAlloc;
        const score = cpuRem + memRem * 0.001;
        if (score > bestScore) {
          bestScore = score;
          best = n;
        }
      });
      return best;
    }

    _terminatePod(pod, reason) {
      if (pod.terminating) return;
      pod.terminating = true;
      pod.phase = POD_PHASE.Terminating;
      pod.ready = false;
      this._emit('Normal', 'pod', pod.id, `终止中: ${reason}`, {});
    }

    _removePodFromNode(pod) {
      if (pod.node) {
        const n = this.nodes[pod.node];
        if (n) {
          n.pods = n.pods.filter((id) => id !== pod.id);
          n.cpuAlloc = Math.max(0, n.cpuAlloc - pod.cpuReq);
          n.memAlloc = Math.max(0, n.memAlloc - pod.memReq);
        }
        pod.node = null;
      }
    }

    _evictPod(pod) {
      this._removePodFromNode(pod);
      pod.phase = POD_PHASE.Evicted;
      pod.ready = false;
      this._emit('Warning', 'pod', pod.id, 'Evicted（节点失联）', {});
      const w = this.workloads.get(pod.workload);
      const np = this._createPod(pod.workload, pod.version, { schedule: true });
      np.restarts = pod.restarts;
    }

    _reconcileAll() {
      this.workloads.forEach((_, name) => this._syncReplicaSet(name));
      this._drainPending();
    }

    _drainPending() {
      const copy = this.pending.slice();
      copy.forEach((p) => {
        if (p.phase === POD_PHASE.Pending) this._schedulePod(p);
      });
    }

    step(dt) {
      dt = k8sClamp(dt, 0.001, 0.5);
      this.simTime += dt;
      this.controlPlane.heartbeatPhase = (this.controlPlane.heartbeatPhase + dt * 2.5) % (Math.PI * 2);
      this._stepNodes(dt);
      this._stepPods(dt);
      this._stepHPA(dt);
      this._stepRollouts(dt);
      this._stepTraffic(dt);
      this._stepMetrics(dt);
      this._drainPending();
    }

    _stepNodes(dt) {
      const n2 = this.nodes['node-2'];
      if (this._chaos.node2Kill && n2.unreachableSince === null) {
        n2.unreachableSince = this.simTime;
        n2.ready = false;
        this._emit('Warning', 'node', 'node-2', 'Node NotReady（混沌：节点击杀）', {});
      }
      if (n2.unreachableSince !== null) {
        const gone = this.simTime - n2.unreachableSince;
        if (gone >= K8S_CONST.NODE_NOT_READY_GRACE) {
          n2.pods.slice().forEach((pid) => {
            const p = this.pods.get(pid);
            if (p && !p.terminating) this._evictPod(p);
          });
          n2.pods = [];
        }
      }
      if (this._chaos.node2RecoverAt && this.simTime >= this._chaos.node2RecoverAt) {
        n2.ready = true;
        n2.unreachableSince = null;
        this._chaos.node2Kill = false;
        this._chaos.node2RecoverAt = 0;
        this._emit('Normal', 'node', 'node-2', 'Node Ready（节点恢复参与调度）', {});
      }
    }

    _stepPods(dt) {
      this.pods.forEach((pod) => {
        if (pod.phase === POD_PHASE.Terminating) {
          pod.pullLeft -= dt;
          if (pod.pullLeft <= 0) {
            this._removePodFromNode(pod);
            this.pods.delete(pod.id);
          }
          return;
        }
        if (pod.phase === POD_PHASE.Evicted) return;

        if (pod.phase === POD_PHASE.CrashLoopBackOff) {
          if (this.simTime < pod.backoffUntil) return;
          pod.phase = POD_PHASE.ContainerCreating;
          pod.pullLeft = K8S_CONST.IMAGE_PULL_SEC;
          pod.ready = false;
          this._emit('Normal', 'pod', pod.id, '重启容器（退避结束）', {});
        }

        if (pod.phase === POD_PHASE.ContainerCreating) {
          if (pod.pullLeft > 0) {
            pod.pullLeft -= dt;
            if (pod.pullLeft <= K8S_CONST.IMAGE_PULL_SEC * 0.5 && pod.pullLeft > 0) {
              if (!pod._pullLogged) {
                pod._pullLogged = true;
                this._emit('Normal', 'pod', pod.id, 'Pulling image', {});
              }
            }
          } else {
            pod.phase = POD_PHASE.Running;
            pod.probeTimer = K8S_CONST.PROBE_INTERVAL;
            this._emit('Normal', 'pod', pod.id, 'Created container', {});
          }
          return;
        }

        if (pod.phase === POD_PHASE.Running) {
          pod.probeTimer -= dt;
          if (pod.probeTimer <= 0) {
            pod.probeTimer = K8S_CONST.PROBE_INTERVAL;
            if (!pod.ready) {
              pod.ready = true;
              this._emit('Normal', 'pod', pod.id, 'Readiness probe succeeded', {});
            }
          }
          if (pod.oomLeak || this._chaos.oomPod === pod.id) {
            pod.memUse += dt * pod.memLim * 0.55;
          } else {
            pod.memUse = Math.max(pod.memReq * 0.35, pod.memUse * 0.995 + pod.cpuUse * pod.memReq * 0.02);
          }
          if (pod.memUse >= pod.memLim) {
            this._oomKill(pod);
          }
        }
      });
    }

    _oomKill(pod) {
      pod.restarts += 1;
      pod.phase = POD_PHASE.OOMKilled;
      pod.ready = false;
      const backoff = Math.min(K8S_CONST.BACKOFF_MAX, K8S_CONST.BACKOFF_BASE ** Math.min(pod.restarts, 6));
      pod.backoffUntil = this.simTime + backoff;
      pod.phase = POD_PHASE.CrashLoopBackOff;
      pod.memUse = pod.memReq * 0.3;
      this._emit(
        'Warning',
        'pod',
        pod.id,
        `OOMKilled exit code 137，重启 #${pod.restarts}，CrashLoopBackOff ${backoff.toFixed(0)}s`,
        { exitCode: 137 }
      );
    }

    _stepHPA(dt) {
      this.workloads.forEach((w, name) => {
        if (!w.hpa.enabled) return;
        if (this.simTime - w.hpa.lastScaleAt < w.hpa.cooldown) return;
        const pods = this._podsOf(name).filter((p) => p.phase === POD_PHASE.Running);
        if (!pods.length) return;
        let cpuRatio = 0;
        pods.forEach((p) => {
          cpuRatio += p.cpuUse / Math.max(0.01, p.cpuLim);
        });
        cpuRatio /= pods.length;
        let desired = Math.ceil(pods.length * (cpuRatio / w.hpa.targetCpu));
        desired = k8sClamp(desired, w.hpa.min, w.hpa.max);
        if (desired !== w.desiredReplicas) {
          w.desiredReplicas = desired;
          w.replicas = desired;
          w.hpa.lastScaleAt = this.simTime;
          this._emit('Normal', 'hpa', name, `HPA 伸缩 ${pods.length} → ${desired}（CPU 利用率 ${(cpuRatio * 100).toFixed(0)}%）`, {
            from: pods.length,
            to: desired
          });
          this._syncReplicaSet(name);
        }
      });
    }

    _podsOf(name) {
      const out = [];
      this.pods.forEach((p) => {
        if (p.workload === name) out.push(p);
      });
      return out;
    }

    startRollingUpdate(name, newVersion, maxSurge, maxUnavailable) {
      const w = this.workloads.get(name);
      if (!w) return false;
      maxSurge = maxSurge !== undefined ? maxSurge : 1;
      maxUnavailable = maxUnavailable !== undefined ? maxUnavailable : 0;
      this.rollouts.set(name, {
        newVersion,
        maxSurge,
        maxUnavailable,
        oldVersion: w.version,
        stage: 'surge'
      });
      w.version = newVersion;
      this._emit('Normal', 'deployment', name, `滚动更新开始 → ${newVersion}`, { maxSurge, maxUnavailable });
      this._advanceRollout(name);
      return true;
    }

    _advanceRollout(name) {
      const ro = this.rollouts.get(name);
      const w = this.workloads.get(name);
      if (!ro || !w) return;
      const all = this._podsOf(name).filter((p) => p.phase !== POD_PHASE.Terminating && p.phase !== POD_PHASE.Evicted);
      const oldP = all.filter((p) => p.version === ro.oldVersion && p.phase === POD_PHASE.Running && p.ready);
      const newP = all.filter((p) => p.version === ro.newVersion);
      const newReady = newP.filter((p) => p.ready && p.phase === POD_PHASE.Running);
      const runningNew = newP.filter((p) => p.phase !== POD_PHASE.Terminating).length;
      const needNew = w.desiredReplicas - newReady.length;
      if (runningNew < w.desiredReplicas + ro.maxSurge && needNew > 0) {
        for (let i = 0; i < Math.min(needNew, ro.maxSurge); i++) this._createPod(name, ro.newVersion);
      }
      if (newReady.length >= 1 && oldP.length > 0) {
        const canKill = Math.max(0, oldP.length - ro.maxUnavailable);
        if (canKill > 0 && newReady.length >= w.desiredReplicas - ro.maxUnavailable) {
          this._terminatePod(oldP[0], '滚动更新替换');
        }
      }
      const oldLeft = this._podsOf(name).filter((p) => p.version === ro.oldVersion && p.phase !== POD_PHASE.Terminating).length;
      if (oldLeft === 0 && newReady.length >= w.desiredReplicas) {
        this.rollouts.delete(name);
        this._emit('Normal', 'deployment', name, `滚动更新完成 ${ro.newVersion}`, {});
      }
    }

    _stepRollouts() {
      this.rollouts.forEach((_, name) => this._advanceRollout(name));
    }

    setCanary(workload, stableVer, canaryVer, weightPct) {
      this.canary.active = true;
      this.canary.workload = workload;
      this.canary.stable = stableVer;
      this.canary.canary = canaryVer;
      this.canary.weight = k8sClamp(weightPct, 0, 100);
      const w = this.workloads.get(workload);
      if (w) {
        const haveCanary = this._podsOf(workload).some((p) => p.version === canaryVer);
        if (!haveCanary) this._createPod(workload, canaryVer);
      }
    }

    promoteCanary() {
      if (!this.canary.active || !this.canary.workload) return;
      const name = this.canary.workload;
      const w = this.workloads.get(name);
      w.version = this.canary.canary;
      this._podsOf(name)
        .filter((p) => p.version === this.canary.stable && p.phase === POD_PHASE.Running)
        .forEach((p) => this._terminatePod(p, '金丝雀全量晋级'));
      this.canary.weight = 100;
      this._emit('Normal', 'deployment', name, '金丝雀 100% 全量晋级', {});
    }

    rollbackCanary() {
      if (!this.canary.active || !this.canary.workload) return;
      const name = this.canary.workload;
      this._podsOf(name)
        .filter((p) => p.version === this.canary.canary)
        .forEach((p) => this._terminatePod(p, '金丝雀回滚'));
      this.canary.weight = 0;
      this._emit('Warning', 'deployment', name, '金丝雀秒级回滚至稳定版', {});
    }

    _readyPods() {
      const list = [];
      this.pods.forEach((p) => {
        if (p.ready && p.phase === POD_PHASE.Running && !p.terminating) list.push(p);
      });
      return list;
    }

    _trafficTargets() {
      const ready = this._readyPods();
      if (!this.canary.active || !this.canary.workload) return ready;
      const stable = ready.filter((p) => p.workload !== this.canary.workload || p.version === this.canary.stable);
      const can = ready.filter((p) => p.workload === this.canary.workload && p.version === this.canary.canary);
      const w = this.canary.weight / 100;
      return { stable, canary: can, weight: w, all: ready };
    }

    _stepTraffic(dt) {
      if (this.traffic.spikeUntil > 0 && this.simTime >= this.traffic.spikeUntil) {
        this.traffic.multiplier = 1;
        this.traffic.spikeUntil = 0;
        this._emit('Normal', 'ingress', 'gateway', '流量洪峰退去，恢复基线 RPS', {});
      }
      const baseRps = K8S_CONST.BASE_RPS * this.traffic.multiplier;
      const burst = Math.floor(baseRps * dt + this.rng() * 2);
      const t = this._trafficTargets();
      let pool = [];
      if (Array.isArray(t)) pool = t;
      else if (t.all) pool = t.all;
      else {
        const nCan = Math.round(burst * (t.weight || 0));
        const nSt = burst - nCan;
        for (let i = 0; i < nSt && t.stable.length; i++) pool.push(t.stable[i % t.stable.length]);
        for (let i = 0; i < nCan && t.canary.length; i++) pool.push(t.canary[i % t.canary.length]);
      }
      if (!pool.length) return;
      for (let i = 0; i < burst; i++) {
        const pod = pool[i % pool.length];
        if (!pod || !pod.ready) continue;
        const load = 0.08 + this.traffic.multiplier * 0.04;
        pod.cpuUse = k8sClamp(pod.cpuUse + load * dt * 3, 0.02, pod.cpuLim * 1.05);
        const err = this.rng() < 0.008 * this.traffic.multiplier;
        this.packets.push({
          id: k8sUid('pkt'),
          t: this.simTime,
          podId: pod.id,
          workload: pod.workload,
          ok: !err,
          version: pod.version
        });
        if (this.packets.length > 400) this.packets.shift();
      }
    }

    _stepMetrics(dt) {
      this._metricAccum += dt;
      if (this._metricAccum < 0.25) return;
      this._metricAccum = 0;
      const ready = this._readyPods();
      const all = [];
      this.pods.forEach((p) => all.push(p));
      let cpuSum = 0;
      let memSum = 0;
      let capCpu = 0;
      let capMem = 0;
      K8S_CONST.NODE_IDS.forEach((id) => {
        const n = this.nodes[id];
        capCpu += n.cpuCap;
        capMem += n.memCap;
        cpuSum += n.cpuAlloc;
        memSum += n.memAlloc;
      });
      const rps = K8S_CONST.BASE_RPS * this.traffic.multiplier;
      const recent = this.packets.slice(-80);
      const ok = recent.filter((p) => p.ok).length;
      const success = recent.length ? ok / recent.length : 1;
      const healthy = all.length ? ready.length / all.length : 1;
      const pt = {
        t: this.simTime,
        rps,
        cpu: capCpu ? cpuSum / capCpu : 0,
        mem: capMem ? memSum / capMem : 0,
        healthy,
        success
      };
      const keys = ['t', 'rps', 'cpu', 'mem', 'healthy', 'success'];
      keys.forEach((k) => {
        this.metrics[k].push(pt[k]);
        if (this.metrics[k].length > K8S_CONST.MAX_METRIC_POINTS) this.metrics[k].shift();
      });
    }

    chaosKillNode2() {
      this._chaos.node2Kill = true;
      this._chaos.node2RecoverAt = 0;
    }

    recoverNode2(delaySec) {
      delaySec = delaySec === undefined ? 0 : Number(delaySec);
      this._chaos.node2RecoverAt = this.simTime + delaySec;
    }

    chaosOOM(podId) {
      this._chaos.oomPod = podId;
      const p = this.pods.get(podId);
      if (p) p.oomLeak = true;
    }

    clearOOM() {
      if (this._chaos.oomPod) {
        const p = this.pods.get(this._chaos.oomPod);
        if (p) {
          p.oomLeak = false;
          p.memUse = p.memReq * 0.5;
        }
      }
      this._chaos.oomPod = null;
    }

    chaosTrafficSpike(mult, durationSec) {
      mult = mult !== undefined ? mult : 5;
      durationSec = durationSec !== undefined ? durationSec : 12;
      this.traffic.multiplier = mult;
      this.traffic.spikeUntil = this.simTime + durationSec;
      this._emit('Warning', 'ingress', 'gateway', `${mult}x 流量洪峰注入 ${durationSec}s`, {});
      K8S_CONST.PRESETS.forEach((p) => {
        const w = this.workloads.get(p.name);
        if (w && !w.hpa.enabled)
          this.configureHPA(p.name, { enabled: true, min: w.desiredReplicas, max: Math.max(12, w.desiredReplicas * 3) });
      });
    }

    snapshot() {
      const nodeSnap = {};
      K8S_CONST.NODE_IDS.forEach((id) => {
        const n = this.nodes[id];
        nodeSnap[id] = {
          id: n.id,
          cpuCap: n.cpuCap,
          memCap: n.memCap,
          cpuAlloc: n.cpuAlloc,
          memAlloc: n.memAlloc,
          cpuUsePct: n.cpuCap ? n.cpuAlloc / n.cpuCap : 0,
          memUsePct: n.memCap ? n.memAlloc / n.memCap : 0,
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
          reason: p.reason,
          ready: p.ready,
          restarts: p.restarts,
          cpuUse: p.cpuUse,
          memUse: p.memUse,
          cpuReq: p.cpuReq,
          memReq: p.memReq,
          cpuLim: p.cpuLim,
          memLim: p.memLim
        });
      });
      const pending = this.pending.map((p) => ({ id: p.id, workload: p.workload, reason: p.reason }));
      return {
        simTime: this.simTime,
        controlPlane: Object.assign({}, this.controlPlane),
        nodes: nodeSnap,
        workloads: Array.from(this.workloads.values()),
        pods,
        pending,
        canary: Object.assign({}, this.canary),
        traffic: Object.assign({}, this.traffic),
        packets: this.packets.slice(-30),
        metrics: this.metrics,
        events: this.events.slice(-50)
      };
    }
  }

  globalThis.__K8S_ENGINE_EXPORT__ = {
    K8sSimulator,
    K8S_CONST,
    POD_PHASE
  };
})();
/* ===== K8S_ENGINE_END ===== */