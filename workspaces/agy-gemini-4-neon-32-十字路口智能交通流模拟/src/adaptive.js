// ============================================================================
// Module 3: Adaptive AI Traffic Signal Optimizer (智能感应自适应配时引擎)
// Switch-loss-aware max-pressure & platoon-batching actuated controller:
// - Dynamically extends green while busy platoons actively discharge
// - Uses upstream radar lookahead (totalIncoming) to avoid cutting off moving waves
// - Terminates green early on genuine gap-out & skips empty zero-demand phases
// - Batches light side-street arrivals (anti-thrashing) while guaranteeing fairness
// - Prioritizes waiting ambulances & enforces strict anti-starvation bounds
// ============================================================================
(function (global) {
  'use strict';

  const PHASE_COUNT = 4;

  // Per-phase adaptive timing bounds [EW_SR, EW_LEFT, NS_SR, NS_LEFT]
  const CONFIG = {
    minGreen:  [4.0, 3.2, 4.0, 3.2],
    baseGreen: [8.0, 5.5, 8.0, 5.5],
    maxGreen:  [36.0, 18.0, 36.0, 18.0],
    starvationMaxWait: 46.0,     // Fairness cap so light-flow directions never starve
    ambulanceBonus: 28.0,        // Priority boost for queued ambulances
    extensionStep: 3.5           // Lookahead extension buffer while platoon discharges
  };

  function clamp(val, lo, hi) {
    return val < lo ? lo : (val > hi ? hi : val);
  }

  function getPhaseMeta(phases, pid) {
    if (Array.isArray(phases) && phases[pid]) return phases[pid];
    if (global.TrafficGeo && global.TrafficGeo.PHASES && global.TrafficGeo.PHASES[pid]) {
      return global.TrafficGeo.PHASES[pid];
    }
    const fallback = [
      { id: 0, shortName: '东西直右', name: '东西直行/右转' },
      { id: 1, shortName: '东西左转', name: '东西左转' },
      { id: 2, shortName: '南北直右', name: '南北直行/右转' },
      { id: 3, shortName: '南北左转', name: '南北左转' }
    ];
    return fallback[pid] || fallback[0];
  }

  function getDemand(telemetry, pid) {
    if (telemetry && Array.isArray(telemetry.phaseDemand) && telemetry.phaseDemand[pid]) {
      return telemetry.phaseDemand[pid];
    }
    return {
      phaseId: pid,
      queue: 0,
      approaching: 0,
      totalIncoming: 0,
      totalWait: 0,
      maxWait: 0,
      hasAmbulance: false
    };
  }

  function hasNearDemand(d) {
    return d.queue > 0 || d.approaching > 0;
  }

  function hasAnyIncoming(d) {
    return d.queue > 0 || d.approaching > 0 || (d.totalIncoming || 0) > 0;
  }

  function computePressure(d, state, pid) {
    if (!hasNearDemand(d)) return 0;

    // Max-pressure urgency: heavily rewards clearing dense queues & accumulated delay
    // Note: approaching includes queued cars, so count moving approaching separately to avoid double-counting.
    const movingAppr = Math.max(0, d.approaching - d.queue);
    let score =
      d.queue * 9.0 +
      Math.pow(d.queue, 1.35) * 1.5 +
      movingAppr * 2.8 +
      d.totalWait * 0.55 +
      Math.pow(Math.max(0, d.maxWait), 1.25) * 0.35;

    if (d.hasAmbulance) {
      score += CONFIG.ambulanceBonus;
    }

    // Anti-starvation escalation guarantees timely service to low-volume approaches
    if (d.maxWait >= CONFIG.starvationMaxWait) {
      score += 75 + (d.maxWait - CONFIG.starvationMaxWait) * 7.0;
    }

    if (state && Array.isArray(state.lastServedAt) && typeof state.simTime === 'number') {
      const since = Math.max(0, state.simTime - (state.lastServedAt[pid] || 0));
      if (since > 38 && d.queue > 0) {
        score += (since - 38) * 0.6;
      }
    }

    return score;
  }

  function computeInitialGreen(pid, d) {
    const minG = CONFIG.minGreen[pid];
    const maxG = CONFIG.maxGreen[pid];
    const isSR = pid === 0 || pid === 2;
    const movingAppr = Math.max(0, d.approaching - d.queue);
    const est = (isSR ? 3.8 : 3.2) + d.queue * (isSR ? 1.85 : 1.65) + movingAppr * 1.1;
    return clamp(est, minG + 0.5, maxG);
  }

  function pickBestOtherPhase(state, telemetry) {
    const activeId = state.activePhaseId;
    let bestId = -1;
    let bestScore = -1;
    let bestDemand = null;

    for (let offset = 1; offset < PHASE_COUNT; offset++) {
      const pid = (activeId + offset) % PHASE_COUNT;
      const d = getDemand(telemetry, pid);
      const sc = computePressure(d, state, pid);
      if (sc > bestScore) {
        bestScore = sc;
        bestId = pid;
        bestDemand = d;
      }
    }

    return {
      phaseId: bestId,
      score: bestScore,
      demand: bestDemand
    };
  }

  function evaluateActiveGreen(state, telemetry) {
    const activeId = state.activePhaseId;
    const elapsed = state.phaseElapsed;
    const minG = CONFIG.minGreen[activeId];
    const baseG = CONFIG.baseGreen[activeId];
    const maxG = CONFIG.maxGreen[activeId];

    const cur = getDemand(telemetry, activeId);
    const curScore = computePressure(cur, state, activeId);
    const bestOther = pickBestOtherPhase(state, telemetry);
    const otherId = bestOther.phaseId;
    const otherDemand = bestOther.demand;
    const otherScore = bestOther.score;

    const curMeta = getPhaseMeta(state.phases, activeId);
    const otherMeta = getPhaseMeta(state.phases, otherId);
    const plannedNext = otherScore > 0 ? otherId : (activeId + 1) % PHASE_COUNT;

    // 1. Absolute maxGreen cap when another phase actually has queued/approaching demand
    if (elapsed >= maxG && otherScore > 0) {
      return {
        shouldEnd: true,
        targetGreenDuration: elapsed,
        nextPhaseId: plannedNext,
        reason: 'AI 达到最大绿灯(' + Math.round(maxG) + 's) → 切换放行 ' + otherMeta.shortName
      };
    }

    // 2. Minimum green safety window
    if (elapsed < minG) {
      const target = Math.max(state.plannedGreen || baseG, minG);
      return {
        shouldEnd: false,
        targetGreenDuration: clamp(target, minG, maxG),
        nextPhaseId: plannedNext,
        reason: 'AI 智能放行 ' + curMeta.shortName + '（排队 ' + cur.queue + ' 辆，感应检测中）'
      };
    }

    // 3. Anti-starvation cap: guarantee service to long-waiting side streets
    if (
      otherScore > 0 &&
      otherDemand.maxWait >= CONFIG.starvationMaxWait &&
      elapsed >= baseG + 1.5
    ) {
      return {
        shouldEnd: true,
        targetGreenDuration: elapsed,
        nextPhaseId: otherId,
        reason: otherMeta.shortName + ' 等待已达 ' + Math.round(otherDemand.maxWait) + 's → AI 公平防饿死切换'
      };
    }

    // 4. Ambulance preemption once current queue is not mid-heavy burst
    if (
      otherScore > 0 &&
      otherDemand.hasAmbulance &&
      !cur.hasAmbulance &&
      elapsed >= baseG &&
      cur.queue <= 2
    ) {
      return {
        shouldEnd: true,
        targetGreenDuration: elapsed,
        nextPhaseId: otherId,
        reason: '检测到 ' + otherMeta.shortName + ' 救护车等待 → AI 优先切换放行'
      };
    }

    // 5. Genuine Gap-Out Termination (using upstream lookahead to prevent cutting off moving waves):
    if (!hasNearDemand(cur)) {
      // If a vehicle just entered the outer approach edge and opposing demand is tiny, wait for it
      const hasUpstreamCar = (cur.totalIncoming || 0) > 0;
      const otherIsUrgent =
        otherScore > 0 &&
        (otherDemand.queue >= 2 || otherDemand.maxWait >= 12 || otherDemand.hasAmbulance);

      if (otherScore > 0 && (!hasUpstreamCar || otherIsUrgent)) {
        // Avoid thrashing for a single distant non-queued approaching car
        if (otherDemand.queue > 0 || otherDemand.maxWait >= 4 || otherDemand.approaching >= 2) {
          return {
            shouldEnd: true,
            targetGreenDuration: elapsed,
            nextPhaseId: otherId,
            reason: curMeta.shortName + ' 已放行清空 → 提前结束绿灯，转放 ' + otherMeta.shortName
          };
        }
      }
      // Entire intersection quiet (or waiting 0.3s for incoming car): hold green without wasting switch time
      return {
        shouldEnd: false,
        targetGreenDuration: Math.min(maxG, Math.max(baseG, elapsed + 3.5)),
        nextPhaseId: plannedNext,
        reason: otherScore > 0
          ? 'AI 感应跟踪 ' + curMeta.shortName + ' 尾车通过 → 即将切换 ' + otherMeta.shortName
          : '路口畅通无排队 → AI 保持绿灯待命监听'
      };
    }

    // 6. Switch-loss-aware discharge protection:
    // Keep discharging active platoons smoothly up to maxGreen; only yield mid-wave if
    // active queue is already empty (single distant approaching car) AND another phase has heavy buildup.
    if (
      otherScore > 0 &&
      cur.queue === 0 &&
      cur.approaching <= 1 &&
      elapsed >= baseG + 2.0 &&
      otherDemand.queue >= 4 &&
      otherScore > curScore * 2.5
    ) {
      return {
        shouldEnd: true,
        targetGreenDuration: elapsed,
        nextPhaseId: otherId,
        reason: curMeta.shortName + ' 队列已疏散 → 及时切换高排队 ' + otherMeta.shortName
      };
    }

    // Extend green smoothly to discharge busy tidal platoon!
    const needed = computeInitialGreen(activeId, cur);
    const dynamicTarget = clamp(
      Math.max(needed, elapsed + CONFIG.extensionStep),
      minG,
      maxG
    );

    const fixedRef = activeId === 0 || activeId === 2 ? 15.5 : 9.5;
    const reason =
      elapsed > fixedRef
        ? '检测到 ' + curMeta.shortName + ' 潮汐大流量(排队 ' + cur.queue + ' 辆) → 动态延绿持续疏导'
        : 'AI 感应放行 ' + curMeta.shortName + '（排队 ' + cur.queue + ' / 来车 ' + cur.approaching + '）';

    return {
      shouldEnd: false,
      targetGreenDuration: dynamicTarget,
      nextPhaseId: plannedNext,
      reason: reason
    };
  }

  function chooseNextPhase(state, telemetry) {
    const activeId = state.activePhaseId;
    const bestOther = pickBestOtherPhase(state, telemetry);

    if (bestOther.score <= 0) {
      const nextId = (activeId + 1) % PHASE_COUNT;
      return {
        nextPhaseId: nextId,
        greenDuration: CONFIG.baseGreen[nextId],
        skippedPhases: [],
        reason: '路口畅通无车 → 常规轮转 ' + getPhaseMeta(state.phases, nextId).shortName
      };
    }

    const chosenId = bestOther.phaseId;
    const chosenDemand = bestOther.demand;
    const chosenMeta = getPhaseMeta(state.phases, chosenId);

    // Record empty phases skipped in cyclic order between activeId and chosenId
    const skippedPhases = [];
    const skippedNames = [];
    for (let offset = 1; offset < PHASE_COUNT; offset++) {
      const pid = (activeId + offset) % PHASE_COUNT;
      if (pid === chosenId) break;
      const d = getDemand(telemetry, pid);
      if (!hasAnyIncoming(d)) {
        skippedPhases.push(pid);
        skippedNames.push(getPhaseMeta(state.phases, pid).shortName);
      }
    }

    const greenDuration = computeInitialGreen(chosenId, chosenDemand);
    let reason;
    if (chosenDemand.hasAmbulance) {
      reason = '检测到救护车 → 优先放行 ' + chosenMeta.shortName + '（预测绿灯 ' + Math.round(greenDuration) + 's）';
    } else if (skippedPhases.length > 0) {
      reason =
        '自动跳过空相位(' +
        skippedNames.join('、') +
        ') → 切换 ' +
        chosenMeta.shortName +
        '（排队 ' +
        chosenDemand.queue +
        ' 辆）';
    } else {
      reason =
        'AI 优先放行 ' +
        chosenMeta.shortName +
        '（排队 ' +
        chosenDemand.queue +
        ' 辆，预测绿灯 ' +
        Math.round(greenDuration) +
        's）';
    }

    return {
      nextPhaseId: chosenId,
      greenDuration: greenDuration,
      skippedPhases: skippedPhases,
      reason: reason
    };
  }

  global.AdaptiveController = {
    CONFIG: CONFIG,
    computePressure: computePressure,
    evaluateActiveGreen: evaluateActiveGreen,
    chooseNextPhase: chooseNextPhase
  };
})(typeof window !== 'undefined' ? window : globalThis);
