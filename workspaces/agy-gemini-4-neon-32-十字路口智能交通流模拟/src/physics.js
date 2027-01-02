// ============================================================================
// Module 4: Traffic Physics, IDM Car-Following, Deterministic Spawning & OBB SAT
// Pure deterministic simulation engine, zero external dependencies
// ============================================================================
(function (global) {
  'use strict';

  const BASE_ARRIVAL_RATE = 0.135;  // vehicles/sec per approach at 1.0x (Fixed saturates at 3x tidal while Adaptive drains cleanly!)
  const MIN_SPAWN_HEADWAY = 1.0;    // minimum seconds between spawns on same lane
  const MAX_SUB_DT = 0.02;          // ensures 1x/2x/4x at 60fps share exact subDt <= 0.025
  const IDM_MIN_GAP = 14;           // s0: minimum jam bumper gap (px)
  const HARD_LEADER_GAP = 7;        // minimum hard kinematic bumper clearance (px)
  const RIGHT_TURN_CURVE_GAP = 11;  // extra bumper clearance on tight right-turn curves
  const MAX_LANE_QUEUE_CAP = 10;    // hard safety cap per incoming lane before stop line

  // Vehicle type spawn distribution (sums to 1.00)
  const TYPE_DISTRIBUTION = [
    { type: 'sedan',     weight: 0.62 },
    { type: 'suv',       weight: 0.22 },
    { type: 'bus',       weight: 0.11 },
    { type: 'ambulance', weight: 0.05 }
  ];

  // Fallback specs if VehicleRenderer is not loaded (mirrors VehicleRenderer.VEHICLE_SPECS)
  const FALLBACK_SPECS = {
    sedan:     { type: 'sedan',     length: 38, width: 18, maxSpeed: 165, accel: 95,  decel: 165 },
    suv:       { type: 'suv',       length: 44, width: 20, maxSpeed: 152, accel: 82,  decel: 150 },
    bus:       { type: 'bus',       length: 68, width: 22, maxSpeed: 118, accel: 52,  decel: 115 },
    ambulance: { type: 'ambulance', length: 50, width: 20, maxSpeed: 182, accel: 108, decel: 175 }
  };

  // --------------------------------------------------------------------------
  // 1. Deterministic Mulberry32 PRNG
  // --------------------------------------------------------------------------
  function createMulberry32(seed) {
    let a = (seed === undefined || seed === null ? 42 : seed) >>> 0;
    return function nextRand() {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function sampleUnitExp(rng) {
    // -ln(1 - U), guarded strictly away from 0
    const u = rng();
    return -Math.log(u >= 0.999999 ? 1e-6 : 1 - u);
  }

  function pickVehicleType(rng) {
    const r = rng();
    let acc = 0;
    for (let i = 0; i < TYPE_DISTRIBUTION.length; i++) {
      acc += TYPE_DISTRIBUTION[i].weight;
      if (r < acc) return TYPE_DISTRIBUTION[i].type;
    }
    return 'sedan';
  }

  function getVehicleSpec(type) {
    const vr = global.VehicleRenderer;
    if (vr && vr.VEHICLE_SPECS && vr.VEHICLE_SPECS[type]) {
      return vr.VEHICLE_SPECS[type];
    }
    return FALLBACK_SPECS[type] || FALLBACK_SPECS.sedan;
  }

  function getVehicleAppearance(type, rng) {
    const vr = global.VehicleRenderer;
    if (vr && typeof vr.pickAppearance === 'function') {
      return vr.pickAppearance(type, rng);
    }
    // Consume one RNG draw even in headless fallback to keep PRNG stream identical
    rng();
    return { color: '#3b82f6', accentColor: '#1d4ed8', variantName: 'default' };
  }

  // --------------------------------------------------------------------------
  // 2. Exact 2D Oriented Bounding Box (OBB) Overlap via Separating Axis Theorem
  // --------------------------------------------------------------------------
  function checkOBBOverlap(a, b, pad) {
    if (!a || !b) return false;
    const p = typeof pad === 'number' && Number.isFinite(pad) ? pad : 0;

    const aHL = a.length * 0.5;
    const aHW = a.width * 0.5;
    const bHL = b.length * 0.5;
    const bHW = b.width * 0.5;

    const dx = b.x - a.x;
    const dy = b.y - a.y;

    // Fast bounding-circle early rejection
    const maxR = Math.hypot(aHL, aHW) + Math.hypot(bHL, bHW) + (p > 0 ? p : 0);
    if (dx * dx + dy * dy >= maxR * maxR) return false;

    const ax = Math.cos(a.angle);
    const ay = Math.sin(a.angle);
    const bx = Math.cos(b.angle);
    const by = Math.sin(b.angle);

    const c = Math.abs(ax * bx + ay * by);
    const s = Math.abs(ax * by - ay * bx);

    // Axis 1: A forward (ax, ay)
    if (Math.abs(dx * ax + dy * ay) >= aHL + (bHL * c + bHW * s) + p) return false;

    // Axis 2: A right (-ay, ax)
    if (Math.abs(-dx * ay + dy * ax) >= aHW + (bHL * s + bHW * c) + p) return false;

    // Axis 3: B forward (bx, by)
    if (Math.abs(dx * bx + dy * by) >= (aHL * c + aHW * s) + bHL + p) return false;

    // Axis 4: B right (-by, bx)
    if (Math.abs(-dx * by + dy * bx) >= (aHL * s + aHW * c) + bHW + p) return false;

    return true;
  }

  // --------------------------------------------------------------------------
  // 3. Intelligent Driver Model (IDM) Acceleration
  // --------------------------------------------------------------------------
  function idmAccel(v, v0, aMax, bComf, s0, T, gap, dv) {
    const freeTerm = 1 - Math.pow(Math.max(0, v) / Math.max(1, v0), 4);
    if (gap === Infinity) return aMax * freeTerm;
    const effGap = Math.max(0.5, gap);
    const sStar = s0 + Math.max(0, v * T + (v * dv) / (2 * Math.sqrt(aMax * bComf)));
    return aMax * (freeTerm - Math.pow(sStar / effGap, 2));
  }

  // Smoothly blend desired speed down while approaching & traversing turns
  function computeDesiredSpeed(v) {
    const path = v.path;
    if (path.turn === 'straight') return v.maxSpeed;

    const s = v.s;
    const enterStart = path.sStop - 50;
    const enterFull = path.sStop - 10;
    const exitStart = path.sExitStart - 10;
    const exitEnd = path.sExitStart + 10;

    if (s <= enterStart || s >= exitEnd) return v.maxSpeed;

    const turnFactor = path.turn === 'right' ? 0.64 : 0.74;
    let blend = 1;
    if (s < enterFull) {
      blend = (s - enterStart) / (enterFull - enterStart);
    } else if (s > exitStart) {
      blend = (exitEnd - s) / (exitEnd - exitStart);
    }
    const factor = 1 - blend * (1 - turnFactor);
    return v.maxSpeed * factor;
  }

  // Default fallback fixed-cycle signal controller if none is supplied
  function createFallbackSignalController(Geo) {
    let phaseId = 0;
    let state = 'green';
    let timer = Geo.PHASES[0].defaultGreen;
    const YELLOW_DUR = 3.0;
    const ALL_RED_DUR = 1.0;

    return {
      update: function (dt, telemetry) {
        timer -= dt;
        if (state === 'green' && timer <= 0) {
          state = 'yellow';
          timer = YELLOW_DUR;
        } else if (state === 'yellow' && timer <= 0) {
          state = 'allred';
          timer = ALL_RED_DUR;
        } else if (state === 'allred' && timer <= 0) {
          const inBox = telemetry && telemetry.boxStatus ? telemetry.boxStatus.totalInBox : 0;
          if (inBox === 0) {
            phaseId = (phaseId + 1) % Geo.PHASES.length;
            state = 'green';
            timer = Geo.PHASES[phaseId].defaultGreen;
          }
        }
      },
      getPhaseColor: function (pid) {
        if (pid !== phaseId) return 'red';
        if (state === 'green') return 'green';
        if (state === 'yellow') return 'yellow';
        return 'red';
      }
    };
  }

  // --------------------------------------------------------------------------
  // 4. Simulation Factory
  // --------------------------------------------------------------------------
  function createSimulation(arg0, arg1) {
    const Geo = global.TrafficGeo;
    if (!Geo) {
      throw new Error('TrafficPhysics requires TrafficGeo (src/geometry.js) to be loaded first.');
    }

    // Support both createSimulation(signalController, options) and createSimulation(options)
    let signalController = null;
    let options = {};
    if (arg0 && (typeof arg0.getPhaseColor === 'function' || typeof arg0.update === 'function')) {
      signalController = arg0;
      options = arg1 || {};
    } else {
      options = arg0 || {};
      signalController = options.signalController || null;
    }
    if (!signalController) {
      signalController = createFallbackSignalController(Geo);
    }

    const incomingLaneIds = Object.keys(Geo.INCOMING_LANES);
    const outgoingLaneIds = Object.keys(Geo.OUTGOING_LANES);

    let initialSeed = options.seed !== undefined ? (options.seed >>> 0) : 42;
    let currentSeed = initialSeed;
    let rng = createMulberry32(currentSeed);

    const flowRates = {
      ew: clamp(options.ew !== undefined ? options.ew : (options.flowRates && options.flowRates.ew !== undefined ? options.flowRates.ew : 1.0), 0.0, 3.5),
      ns: clamp(options.ns !== undefined ? options.ns : (options.flowRates && options.flowRates.ns !== undefined ? options.flowRates.ns : 1.0), 0.0, 3.5),
      leftRatio: clamp(options.leftRatio !== undefined ? options.leftRatio : (options.flowRates && options.flowRates.leftRatio !== undefined ? options.flowRates.leftRatio : 0.28), 0.0, 0.7)
    };

    let vehicles = [];
    let nextVehicleId = 1;
    let simTime = 0;

    // Throughput & wait statistics
    let throughput = 0;
    let completedCount = 0;
    let completedWaitSum = 0;
    let totalSpawned = 0;
    let ambulanceThroughput = 0;
    let ambulanceWaitSum = 0;
    let maxInBoxTime = 0;

    // Per-lane Poisson spawn budgets (unit exponential), headway timers & pending candidates
    const spawnBudget = Object.create(null);
    const timeSinceSpawn = Object.create(null);
    const pendingSpawn = Object.create(null);

    function initSpawnTimers() {
      for (let i = 0; i < incomingLaneIds.length; i++) {
        const lid = incomingLaneIds[i];
        // Stagger initial spawn budgets deterministically so traffic enters promptly
        spawnBudget[lid] = 0.25 + sampleUnitExp(rng) * 0.65;
        timeSinceSpawn[lid] = MIN_SPAWN_HEADWAY;
        pendingSpawn[lid] = null;
      }
    }

    initSpawnTimers();

    // ------------------------------------------------------------------------
    // Telemetry Helpers
    // ------------------------------------------------------------------------
    function computeTelemetry() {
      const laneStats = Object.create(null);
      for (let i = 0; i < incomingLaneIds.length; i++) {
        laneStats[incomingLaneIds[i]] = {
          queue: 0,
          approaching: 0,
          totalIncoming: 0,
          waiting: 0,
          totalWait: 0,
          maxWait: 0,
          hasAmbulance: false
        };
      }

      const byPhase = [0, 0, 0, 0];
      let totalInBox = 0;

      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        const path = v.path;

        if (!v.committed) {
          const st = laneStats[v.inLaneId];
          const distCenterToStop = path.sStop - v.s;
          st.totalIncoming += 1;
          if (v.speed < 25 && distCenterToStop < 340) {
            st.queue += 1;
          }
          if (distCenterToStop < 330) {
            st.approaching += 1;
          }
          st.totalWait += v.waitTime;
          if (v.waitTime > st.maxWait) {
            st.maxWait = v.waitTime;
            st.waiting = v.waitTime;
          }
          if (v.type === 'ambulance') {
            st.hasAmbulance = true;
          }
        } else if (v.s < path.sExitStart + v.length * 0.55) {
          byPhase[v.phaseId] += 1;
          totalInBox += 1;
        }
      }

      const phaseDemand = new Array(Geo.PHASES.length);
      let totalQueue = 0;
      for (let p = 0; p < Geo.PHASES.length; p++) {
        const phase = Geo.PHASES[p];
        let q = 0;
        let appr = 0;
        let incoming = 0;
        let tWait = 0;
        let mWait = 0;
        let amb = false;
        for (let k = 0; k < phase.lanes.length; k++) {
          const st = laneStats[phase.lanes[k]];
          q += st.queue;
          appr += st.approaching;
          incoming += st.totalIncoming;
          tWait += st.totalWait;
          if (st.maxWait > mWait) mWait = st.maxWait;
          if (st.hasAmbulance) amb = true;
        }
        totalQueue += q;
        phaseDemand[p] = {
          phaseId: phase.id,
          key: phase.key,
          name: phase.name,
          lanes: phase.lanes.slice(),
          queue: q,
          approaching: appr,
          totalIncoming: incoming,
          waiting: mWait,
          totalWait: tWait,
          maxWait: mWait,
          hasAmbulance: amb
        };
      }

      return {
        simTime: simTime,
        laneStats: laneStats,
        phaseDemand: phaseDemand,
        boxStatus: {
          totalInBox: totalInBox,
          byPhase: byPhase
        },
        totalInBox: totalInBox,
        byPhase: byPhase,
        totalQueue: totalQueue,
        vehicleCount: vehicles.length
      };
    }

    function getLaneStats() {
      return computeTelemetry().laneStats;
    }

    function getPhaseDemand() {
      return computeTelemetry().phaseDemand;
    }

    function getIntersectionBoxStatus() {
      return computeTelemetry().boxStatus;
    }

    // ------------------------------------------------------------------------
    // Spawning Logic (with Hard Spawn Safety Check)
    // ------------------------------------------------------------------------
    function findRearmostOnLane(laneId) {
      let rearmost = null;
      let uncommittedCount = 0;
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        if (v.inLaneId !== laneId) continue;
        if (!v.committed) uncommittedCount += 1;
        if (!rearmost || v.s < rearmost.s) {
          rearmost = v;
        }
      }
      return { rearmost: rearmost, uncommittedCount: uncommittedCount };
    }

    function canSpawnOnLane(laneId, newLength) {
      const info = findRearmostOnLane(laneId);
      if (info.uncommittedCount >= MAX_LANE_QUEUE_CAP) return { ok: false, rearmost: info.rearmost };
      const r = info.rearmost;
      if (!r) return { ok: true, rearmost: null };
      // Hard Spawn Safety Check: never overlap & hold cleanly if queue reaches spawn edge
      if (r.s - r.length * 0.5 <= newLength * 0.5 + 30) {
        return { ok: false, rearmost: r };
      }
      if (r.s < newLength + 25) {
        return { ok: false, rearmost: r };
      }
      return { ok: true, rearmost: r };
    }

    function createVehicleOnPath(pathKey, forcedType) {
      const path = Geo.PATHS[pathKey];
      if (!path) return null;

      const type = forcedType || pickVehicleType(rng);
      const spec = getVehicleSpec(type);
      const check = canSpawnOnLane(path.inLaneId, spec.length);
      if (!check.ok) return null;

      const appearance = getVehicleAppearance(type, rng);
      const speedJitter = 0.94 + rng() * 0.10;
      const maxSpeed = spec.maxSpeed * speedJitter;

      // Safe entry speed matched to any vehicle ahead near the spawn edge
      let initSpeed = maxSpeed * 0.85;
      if (check.rearmost) {
        const r = check.rearmost;
        const gap = (r.s - r.length * 0.5) - spec.length * 0.5;
        if (gap < 190) {
          const safeApproach = Math.sqrt(Math.max(0, 2 * spec.decel * 0.55 * Math.max(0, gap - 18)));
          initSpeed = Math.min(initSpeed, Math.max(r.speed, safeApproach));
          if (gap < 55) {
            initSpeed = Math.min(initSpeed, r.speed);
          }
        }
      }

      const pose = Geo.samplePath(path, 0);
      const v = {
        id: nextVehicleId++,
        type: type,
        pathKey: pathKey,
        path: path,
        inLaneId: path.inLaneId,
        outLaneId: path.outLaneId,
        approach: path.approach,
        phaseId: path.phaseId,
        turn: path.turn,
        length: spec.length,
        width: spec.width,
        maxSpeed: maxSpeed,
        maxAccel: spec.accel,
        maxDecel: spec.decel,
        accel: 0,
        color: appearance.color,
        accentColor: appearance.accentColor,
        variantName: appearance.variantName,
        s: 0,
        speed: initSpeed,
        x: pose.x,
        y: pose.y,
        angle: pose.angle,
        committed: false,
        isBraking: false,
        turnSignal: null,
        waitTime: 0,
        inBoxTime: 0,
        countedThroughput: false
      };

      vehicles.push(v);
      totalSpawned += 1;
      return v;
    }

    function getLaneArrivalRate(lane) {
      const mult = (lane.approach === 'W' || lane.approach === 'E') ? flowRates.ew : flowRates.ns;
      if (mult <= 0) return 0;
      const share = lane.type === 'L' ? flowRates.leftRatio : (1 - flowRates.leftRatio);
      return BASE_ARRIVAL_RATE * mult * share;
    }

    function updateSpawners(subDt) {
      for (let i = 0; i < incomingLaneIds.length; i++) {
        const lid = incomingLaneIds[i];
        const lane = Geo.INCOMING_LANES[lid];
        timeSinceSpawn[lid] += subDt;

        const rate = getLaneArrivalRate(lane);
        if (rate <= 0) continue;

        spawnBudget[lid] -= rate * subDt;
        if (spawnBudget[lid] <= 0 && timeSinceSpawn[lid] >= MIN_SPAWN_HEADWAY) {
          // Draw candidate once per arrival event so long vehicles (buses) are never biased out when queued
          if (!pendingSpawn[lid]) {
            const pathKey = lane.type === 'L'
              ? (lane.approach + '_left')
              : (rng() < 0.72 ? (lane.approach + '_straight') : (lane.approach + '_right'));
            const type = pickVehicleType(rng);
            pendingSpawn[lid] = { pathKey: pathKey, type: type };
          }

          const cand = pendingSpawn[lid];
          const spawned = createVehicleOnPath(cand.pathKey, cand.type);
          if (spawned) {
            pendingSpawn[lid] = null;
            timeSinceSpawn[lid] = 0;
            spawnBudget[lid] = sampleUnitExp(rng);
          } else {
            // Queue reached spawn edge: hold cleanly without stacking debt or dropping candidate
            spawnBudget[lid] = 0;
          }
        }
      }
    }

    // ------------------------------------------------------------------------
    // Physics Substep (IDM + Signal Stop Line + Conflict Guard + Hard Clamps)
    // ------------------------------------------------------------------------
    function isInConflictBox(v) {
      return v.committed && v.s < v.path.sExitStart + v.length * 0.6;
    }

    function sameIncomingLaneConstrains(v, leader) {
      if (leader.pathKey === v.pathKey) return true;
      // Different path on same SR lane (straight vs right turn):
      // Keep following until the leader's rear body has physically cleared the shared corridor.
      if (leader.path.turn === 'right') {
        const clearS = leader.path.sBoxEnd + Math.max(8, leader.length * 0.5 - 16);
        return leader.s < clearS;
      }
      // leader is straight, v is right-turn:
      const straightClearS = leader.path.sStop + 112 + leader.length * 0.5;
      return leader.s < straightClearS && v.s < v.path.sBoxEnd;
    }

    function stepSub(subDt) {
      // 1. Gather telemetry BEFORE calling signalController.update
      const telemetry = computeTelemetry();
      if (signalController && typeof signalController.update === 'function') {
        signalController.update(subDt, telemetry);
      }

      simTime += subDt;

      // 2. Spawn new vehicles according to configured flow rates
      updateSpawners(subDt);

      const n = vehicles.length;
      if (n === 0) return;

      // 3. Index vehicles by incoming & outgoing lanes + live intersection box counts
      const byInLane = Object.create(null);
      const byOutLane = Object.create(null);
      for (let i = 0; i < incomingLaneIds.length; i++) byInLane[incomingLaneIds[i]] = [];
      for (let i = 0; i < outgoingLaneIds.length; i++) byOutLane[outgoingLaneIds[i]] = [];

      const boxCounts = [0, 0, 0, 0];
      let totalBoxConflictCount = 0;

      // Topological update order:
      // Group A: vehicles already past sExitStart, sorted by exitPos descending
      // Group B: vehicles still before sExitStart, sorted by s descending
      const groupA = [];
      const groupB = [];

      for (let i = 0; i < n; i++) {
        const v = vehicles[i];
        byInLane[v.inLaneId].push(v);
        byOutLane[v.outLaneId].push(v);

        if (isInConflictBox(v)) {
          boxCounts[v.phaseId] += 1;
          totalBoxConflictCount += 1;
        }

        if (v.s >= v.path.sExitStart) {
          groupA.push(v);
        } else {
          groupB.push(v);
        }
      }

      groupA.sort(function (a, b) {
        return (b.s - b.path.sExitStart) - (a.s - a.path.sExitStart);
      });
      groupB.sort(function (a, b) {
        return b.s - a.s;
      });

      const ordered = groupA.length > 0 ? groupA.concat(groupB) : groupB;

      // Pre-query current signal colors once per phase for this substep
      const phaseColors = [
        signalController.getPhaseColor(0),
        signalController.getPhaseColor(1),
        signalController.getPhaseColor(2),
        signalController.getPhaseColor(3)
      ];

      // Track updated set for final OBB curve safety guard
      const updatedMap = Object.create(null);

      // 4. Update each vehicle strictly from front-most leader to rear-most follower
      for (let idx = 0; idx < ordered.length; idx++) {
        const v = ordered[idx];
        const path = v.path;
        const wasInBox = isInConflictBox(v);

        const v0 = computeDesiredSpeed(v);
        const aMax = v.maxAccel;
        const bComf = v.maxDecel * 0.75;
        const T = v.type === 'bus' ? 1.05 : 0.85;

        // Free-flow IDM acceleration
        let a = idmAccel(v.speed, v0, aMax, bComf, IDM_MIN_GAP, T, Infinity, 0);

        let minLeaderFrontLimit = Infinity;
        let limitLeaderSpeed = Infinity;

        // --- Constraint A: Same Incoming Lane Leader ---
        const sameIn = byInLane[v.inLaneId];
        let bestInLeader = null;
        let bestInGap = Infinity;
        for (let j = 0; j < sameIn.length; j++) {
          const other = sameIn[j];
          if (other === v || other.s <= v.s) continue;
          if (!sameIncomingLaneConstrains(v, other)) continue;
          const gap = (other.s - other.length * 0.5) - (v.s + v.length * 0.5);
          if (gap < bestInGap) {
            bestInGap = gap;
            bestInLeader = other;
          }
        }

        if (bestInLeader) {
          const bothTightRight =
            path.turn === 'right' &&
            bestInLeader.path.turn === 'right' &&
            v.s > path.sBoxStart - 45 &&
            bestInLeader.s < bestInLeader.path.sBoxEnd + 45;
          const s0Eff = bothTightRight ? IDM_MIN_GAP + 5 : IDM_MIN_GAP;
          const hardGap = bothTightRight ? RIGHT_TURN_CURVE_GAP : HARD_LEADER_GAP;
          const dv = v.speed - bestInLeader.speed;
          const aIn = idmAccel(v.speed, v0, aMax, bComf, s0Eff, T, bestInGap, dv);
          if (aIn < a) a = aIn;

          const limitS = bestInLeader.s - bestInLeader.length * 0.5 - hardGap - v.length * 0.5;
          if (limitS < minLeaderFrontLimit) {
            minLeaderFrontLimit = limitS;
            limitLeaderSpeed = bestInLeader.speed;
          }
        }

        // --- Constraint B: Same Outgoing Exit Lane Leader (Cross-phase merge safety) ---
        const egoExitPos = v.s - path.sExitStart;
        const sameOut = byOutLane[v.outLaneId];
        let bestOutLeader = null;
        let bestOutGap = Infinity;
        let bestOutExitPos = Infinity;

        for (let j = 0; j < sameOut.length; j++) {
          const other = sameOut[j];
          if (other === v || other.inLaneId === v.inLaneId) continue;
          // Only follow cross-approach vehicles that have actually entered/committed toward this exit lane
          if (!other.committed) continue;
          const otherExitPos = other.s - other.path.sExitStart;
          if (otherExitPos <= egoExitPos) continue;
          if (!(v.s > path.sStop - 30 || otherExitPos > -60)) continue;

          const gap = (otherExitPos - other.length * 0.5) - (egoExitPos + v.length * 0.5);
          if (gap < bestOutGap) {
            bestOutGap = gap;
            bestOutLeader = other;
            bestOutExitPos = otherExitPos;
          }
        }

        if (bestOutLeader) {
          const dv = v.speed - bestOutLeader.speed;
          const aOut = idmAccel(v.speed, v0, aMax, bComf, IDM_MIN_GAP, T, bestOutGap, dv);
          if (aOut < a) a = aOut;

          const limitExitPos = bestOutExitPos - bestOutLeader.length * 0.5 - HARD_LEADER_GAP - v.length * 0.5;
          const limitS = limitExitPos + path.sExitStart;
          if (limitS < minLeaderFrontLimit) {
            minLeaderFrontLimit = limitS;
            limitLeaderSpeed = bestOutLeader.speed;
          }
        }

        // --- Constraint C: Traffic Signal Stop Line & Anti-Deadlock Commit Rule ---
        const frontS = v.s + v.length * 0.5;
        const distToStop = path.sStop - frontS;
        if (!v.committed && frontS >= path.sStop - 2) {
          v.committed = true;
        }

        let mustStop = false;
        if (!v.committed) {
          const sigColor = phaseColors[v.phaseId];
          const conflictInBox = (totalBoxConflictCount - boxCounts[v.phaseId]) > 0;
          const stopDistYellow = (v.speed * v.speed) / (2 * v.maxDecel * 0.95) - 4;
          const stopOnYellow = sigColor === 'yellow' && distToStop >= stopDistYellow;

          if (sigColor === 'red' || conflictInBox || stopOnYellow) {
            mustStop = true;
            const stopS = path.sStop - 4;
            const gapStop = stopS - frontS;
            const aStop = idmAccel(v.speed, v0, aMax, bComf, 3.5, 0.55, gapStop, v.speed);
            if (aStop < a) a = aStop;
          }
        }

        // --- Hard Kinematic Safety Clamp ---
        a = clamp(a, -v.maxDecel * 2.2, aMax);
        const oldSpeed = v.speed;
        const oldS = v.s;
        let newSpeed = Math.max(0, oldSpeed + a * subDt);
        let newS = oldS + 0.5 * (oldSpeed + newSpeed) * subDt;

        // Hard stop-line guard (stops cleanly at sStop - 3 so committed flag never trips on red)
        if (mustStop) {
          const maxStopS = path.sStop - 3 - v.length * 0.5;
          if (newS > maxStopS) {
            newS = Math.max(oldS, maxStopS);
            newSpeed = 0;
          }
        }

        // Hard leader bumper guard
        if (newS > minLeaderFrontLimit) {
          newS = Math.max(oldS, minLeaderFrontLimit);
          newSpeed = Math.min(newSpeed, Math.max(0, limitLeaderSpeed));
        }

        // Defense-in-depth 2D OBB guard against close already-updated leaders on curves/merges
        let pose = Geo.samplePath(path, newS);
        if (newS > oldS) {
          const closeNeighbors = [];
          for (let j = 0; j < sameIn.length; j++) {
            const o = sameIn[j];
            if (o !== v && updatedMap[o.id]) closeNeighbors.push(o);
          }
          for (let j = 0; j < sameOut.length; j++) {
            const o = sameOut[j];
            if (o !== v && o.inLaneId !== v.inLaneId && updatedMap[o.id]) closeNeighbors.push(o);
          }

          if (closeNeighbors.length > 0) {
            const cand = { x: pose.x, y: pose.y, angle: pose.angle, length: v.length, width: v.width };
            let hits = false;
            for (let j = 0; j < closeNeighbors.length; j++) {
              if (checkOBBOverlap(cand, closeNeighbors[j], 1.2)) {
                hits = true;
                break;
              }
            }
            if (hits) {
              // Binary search highest non-overlapping s in [oldS, newS]
              let lo = oldS;
              let hi = newS;
              for (let iter = 0; iter < 5; iter++) {
                const mid = 0.5 * (lo + hi);
                const mp = Geo.samplePath(path, mid);
                cand.x = mp.x;
                cand.y = mp.y;
                cand.angle = mp.angle;
                let midHit = false;
                for (let j = 0; j < closeNeighbors.length; j++) {
                  if (checkOBBOverlap(cand, closeNeighbors[j], 1.2)) {
                    midHit = true;
                    break;
                  }
                }
                if (midHit) hi = mid;
                else lo = mid;
              }
              newS = lo;
              pose = Geo.samplePath(path, newS);
              newSpeed = Math.min(newSpeed, Math.max(0, (newS - oldS) / subDt));
            }
          }
        }

        const effectiveAccel = subDt > 1e-6 ? (newSpeed - oldSpeed) / subDt : a;

        v.s = newS;
        v.speed = newSpeed;
        v.accel = effectiveAccel;
        v.x = pose.x;
        v.y = pose.y;
        v.angle = pose.angle;

        // Commit once front bumper crosses stop line (only when not held by mustStop)
        if (!v.committed && !mustStop && v.s + v.length * 0.5 >= path.sStop - 2) {
          v.committed = true;
        }

        // Maintain live intersection box conflict counters
        const nowInBox = isInConflictBox(v);
        if (wasInBox !== nowInBox) {
          if (nowInBox) {
            boxCounts[v.phaseId] += 1;
            totalBoxConflictCount += 1;
          } else {
            boxCounts[v.phaseId] -= 1;
            totalBoxConflictCount -= 1;
          }
        }

        // --- Visual State Fields ---
        v.isBraking =
          v.accel < -15 ||
          (v.speed < 12 && !v.committed && (path.sStop - (v.s + v.length * 0.5)) < 280) ||
          v.speed < 6;

        if (path.turn === 'left' && v.s >= path.sStop - 175 && v.s <= path.sExitStart + 15) {
          v.turnSignal = 'left';
        } else if (path.turn === 'right' && v.s >= path.sStop - 175 && v.s <= path.sExitStart + 15) {
          v.turnSignal = 'right';
        } else {
          v.turnSignal = null;
        }

        // --- Wait Time & In-Box Time Tracking ---
        if (!v.committed && v.speed < 18) {
          v.waitTime += subDt;
        }
        if (v.committed && v.s < path.sExitStart + v.length * 0.5) {
          v.inBoxTime += subDt;
          if (v.inBoxTime > maxInBoxTime) {
            maxInBoxTime = v.inBoxTime;
          }
        }

        // --- Throughput Accounting ---
        if (!v.countedThroughput && v.s >= path.sExitStart) {
          v.countedThroughput = true;
          throughput += 1;
          completedCount += 1;
          completedWaitSum += v.waitTime;
          if (v.type === 'ambulance') {
            ambulanceThroughput += 1;
            ambulanceWaitSum += v.waitTime;
          }
        }

        updatedMap[v.id] = true;
      }

      // 5. Despawn vehicles that have reached the end of their outgoing path
      let writeIdx = 0;
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        if (v.s < v.path.totalLength) {
          vehicles[writeIdx++] = v;
        }
      }
      vehicles.length = writeIdx;
    }

    // ------------------------------------------------------------------------
    // Public Simulation Methods
    // ------------------------------------------------------------------------
    function step(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      const steps = dt > MAX_SUB_DT ? Math.ceil(dt / MAX_SUB_DT) : 1;
      const subDt = dt / steps;
      for (let s = 0; s < steps; s++) {
        stepSub(subDt);
      }
    }

    function reset(newSeed) {
      if (newSeed !== undefined && newSeed !== null) {
        currentSeed = newSeed >>> 0;
        initialSeed = currentSeed;
      } else {
        currentSeed = initialSeed;
      }
      rng = createMulberry32(currentSeed);
      vehicles = [];
      nextVehicleId = 1;
      simTime = 0;
      throughput = 0;
      completedCount = 0;
      completedWaitSum = 0;
      totalSpawned = 0;
      ambulanceThroughput = 0;
      ambulanceWaitSum = 0;
      maxInBoxTime = 0;
      initSpawnTimers();
    }

    function setFlowRates(rates) {
      if (!rates) return;
      if (rates.ew !== undefined && Number.isFinite(rates.ew)) {
        flowRates.ew = clamp(rates.ew, 0.0, 3.5);
      }
      if (rates.ns !== undefined && Number.isFinite(rates.ns)) {
        flowRates.ns = clamp(rates.ns, 0.0, 3.5);
      }
      if (rates.leftRatio !== undefined && Number.isFinite(rates.leftRatio)) {
        flowRates.leftRatio = clamp(rates.leftRatio, 0.0, 0.7);
      }
    }

    function getFlowRates() {
      return {
        ew: flowRates.ew,
        ns: flowRates.ns,
        leftRatio: flowRates.leftRatio
      };
    }

    function getStats() {
      let activeWaitSum = 0;
      let activeWaitingCount = 0;
      let maxCurrentWait = 0;
      let currentQueue = 0;

      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        if (!v.committed) {
          const distCenterToStop = v.path.sStop - v.s;
          if (v.speed < 25 && distCenterToStop < 340) {
            currentQueue += 1;
          }
          if (v.waitTime > 0) {
            activeWaitSum += v.waitTime;
            activeWaitingCount += 1;
            if (v.waitTime > maxCurrentWait) maxCurrentWait = v.waitTime;
          }
        }
      }

      const avgCompletedWait = completedCount > 0 ? completedWaitSum / completedCount : 0;
      const denom = completedCount + activeWaitingCount;
      const avgWaitTime = denom > 0 ? (completedWaitSum + activeWaitSum) / denom : 0;

      return {
        simTime: simTime,
        throughput: throughput,
        completedCount: completedCount,
        completedWaitSum: completedWaitSum,
        avgWaitTime: avgWaitTime,
        avgCompletedWait: avgCompletedWait,
        maxCurrentWait: maxCurrentWait,
        currentQueue: currentQueue,
        vehicleCount: vehicles.length,
        totalSpawned: totalSpawned,
        ambulanceThroughput: ambulanceThroughput,
        avgAmbulanceWait: ambulanceThroughput > 0 ? ambulanceWaitSum / ambulanceThroughput : 0,
        maxInBoxTime: maxInBoxTime
      };
    }

    function getSnapshot() {
      const tele = computeTelemetry();
      return {
        simTime: simTime,
        vehicles: vehicles,
        laneStats: tele.laneStats,
        phaseDemand: tele.phaseDemand,
        boxStatus: tele.boxStatus,
        stats: getStats()
      };
    }

    const sim = {
      step: step,
      reset: reset,
      setFlowRates: setFlowRates,
      getFlowRates: getFlowRates,
      setSignalController: function (ctrl) {
        if (ctrl) signalController = ctrl;
      },
      getSignalController: function () {
        return signalController;
      },
      getVehicles: function () {
        return vehicles;
      },
      getLaneStats: getLaneStats,
      getPhaseDemand: getPhaseDemand,
      getIntersectionBoxStatus: getIntersectionBoxStatus,
      getStats: getStats,
      getMetrics: getStats,
      getSnapshot: getSnapshot,
      spawnVehicle: function (pathKey, type) {
        return createVehicleOnPath(pathKey, type);
      }
    };

    Object.defineProperties(sim, {
      vehicles: {
        get: function () { return vehicles; },
        enumerable: true
      },
      simTime: {
        get: function () { return simTime; },
        enumerable: true
      },
      throughput: {
        get: function () { return throughput; },
        enumerable: true
      },
      seed: {
        get: function () { return currentSeed; },
        enumerable: true
      }
    });

    return sim;
  }

  global.TrafficPhysics = {
    createSimulation: createSimulation,
    checkOBBOverlap: checkOBBOverlap
  };
})(window);
