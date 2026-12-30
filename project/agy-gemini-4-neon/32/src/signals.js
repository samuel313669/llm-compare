// ============================================================================
// Module 2: Traffic Signal Controller State Machine (4 Conflict-Free Phases)
// Strict green -> yellow -> allRed (intersection clearance lock) -> green
// Supports Fixed-Time mode, Adaptive AI delegation, and Manual Click Override
// ============================================================================
(function (global) {
  'use strict';

  const YELLOW_DURATION = 2.5;
  const ALL_RED_MIN = 1.5;
  const FIXED_DURATIONS = Object.freeze([16, 10, 16, 10]);

  const MANUAL_YELLOW_DURATION = 1.2;
  const MANUAL_ALL_RED_MIN = 0.6;
  const MANUAL_GREEN_DURATIONS = [14, 10, 14, 10];
  const MAX_CLEARANCE_TIMEOUT = 8.0;
  const PHASE_COUNT = 4;
  const EPS = 1e-6;

  // Fallback phase metadata if TrafficGeo is not loaded yet
  const FALLBACK_PHASES = [
    { id: 0, key: 'EW_SR', name: '东西直行/右转', shortName: '东西直右', defaultGreen: 16 },
    { id: 1, key: 'EW_LEFT', name: '东西左转', shortName: '东西左转', defaultGreen: 10 },
    { id: 2, key: 'NS_SR', name: '南北直行/右转', shortName: '南北直右', defaultGreen: 16 },
    { id: 3, key: 'NS_LEFT', name: '南北左转', shortName: '南北左转', defaultGreen: 10 }
  ];

  function getPhases() {
    if (global.TrafficGeo && Array.isArray(global.TrafficGeo.PHASES) && global.TrafficGeo.PHASES.length === PHASE_COUNT) {
      return global.TrafficGeo.PHASES;
    }
    return FALLBACK_PHASES;
  }

  function isValidPhaseId(phaseId) {
    return typeof phaseId === 'number' && Number.isInteger(phaseId) && phaseId >= 0 && phaseId < PHASE_COUNT;
  }

  function getPhaseMeta(phaseId) {
    const phases = getPhases();
    return phases[isValidPhaseId(phaseId) ? phaseId : 0];
  }

  function createController(options) {
    const opts = options && typeof options === 'object' ? options : {};

    const fixedDurations =
      Array.isArray(opts.fixedDurations) && opts.fixedDurations.length === PHASE_COUNT
        ? opts.fixedDurations.map(function (v, idx) {
            return typeof v === 'number' && isFinite(v) && v > 0 ? v : FIXED_DURATIONS[idx];
          })
        : FIXED_DURATIONS.slice();

    const yellowDuration =
      typeof opts.yellowDuration === 'number' && isFinite(opts.yellowDuration) && opts.yellowDuration > 0
        ? opts.yellowDuration
        : YELLOW_DURATION;

    const allRedMin =
      typeof opts.allRedMin === 'number' && isFinite(opts.allRedMin) && opts.allRedMin > 0
        ? opts.allRedMin
        : ALL_RED_MIN;

    const initialPhaseId = isValidPhaseId(opts.initialPhaseId) ? opts.initialPhaseId : 0;
    const customAdaptive = opts.adaptiveController || null;

    let mode = opts.mode === 'adaptive' ? 'adaptive' : 'fixed';
    let activePhaseId = initialPhaseId;
    let nextPhaseId = (initialPhaseId + 1) % PHASE_COUNT;
    let subState = 'green'; // 'green' | 'yellow' | 'allRed'
    let plannedGreen = fixedDurations[initialPhaseId];
    let plannedNextGreen = fixedDurations[nextPhaseId];
    let timer = plannedGreen;
    let phaseElapsed = 0;
    let allRedElapsed = 0;
    let elapsedTotal = 0;

    let manualOverride = false;
    let pendingManualPhase = null;
    let currentYellowDuration = yellowDuration;
    let currentAllRedMin = allRedMin;

    let phaseSwitchCount = 0;
    let skippedCount = 0;
    let lastServedAt = [0, 0, 0, 0];
    let aiDecision = '';
    let pendingNextReason = '';

    function getAdaptive() {
      return customAdaptive || global.AdaptiveController || null;
    }

    function getManualGreenDuration(phaseId) {
      return isValidPhaseId(phaseId) ? MANUAL_GREEN_DURATIONS[phaseId] : MANUAL_GREEN_DURATIONS[0];
    }

    function setInitialDecision() {
      const phase = getPhaseMeta(activePhaseId);
      if (mode === 'adaptive') {
        aiDecision = '智能感应：' + phase.name + ' 放行中（实时监测各车道排队）';
      } else {
        aiDecision = '固定配时：' + phase.name + ' 放行中（机械定周期循环）';
      }
    }

    function buildAdaptiveState() {
      return {
        mode: mode,
        activePhaseId: activePhaseId,
        nextPhaseId: nextPhaseId,
        subState: subState,
        timer: Math.max(0, timer),
        phaseElapsed: phaseElapsed,
        greenElapsed: phaseElapsed,
        plannedGreen: plannedGreen,
        remainingGreen: subState === 'green' ? Math.max(0, timer) : 0,
        manualOverride: manualOverride,
        phaseSwitchCount: phaseSwitchCount,
        skippedCount: skippedCount,
        lastServedAt: lastServedAt.slice(),
        simTime: elapsedTotal,
        fixedDurations: fixedDurations.slice(),
        phases: getPhases()
      };
    }

    function enterYellow(telemetry, isManualFast) {
      subState = 'yellow';
      allRedElapsed = 0;

      if (isManualFast && pendingManualPhase !== null) {
        currentYellowDuration = MANUAL_YELLOW_DURATION;
        currentAllRedMin = MANUAL_ALL_RED_MIN;
        nextPhaseId = pendingManualPhase;
        plannedNextGreen = getManualGreenDuration(nextPhaseId);
        timer = currentYellowDuration;
        return;
      }

      // Normal scheduled end of green (also clears completed manual green override)
      if (manualOverride && pendingManualPhase === null) {
        manualOverride = false;
      }

      currentYellowDuration = yellowDuration;
      currentAllRedMin = allRedMin;
      timer = currentYellowDuration;

      const defaultNext = (activePhaseId + 1) % PHASE_COUNT;
      const adaptive = getAdaptive();

      if (mode === 'adaptive' && adaptive && typeof adaptive.chooseNextPhase === 'function') {
        const decision = adaptive.chooseNextPhase(buildAdaptiveState(), telemetry || null);
        if (decision && typeof decision === 'object') {
          nextPhaseId = isValidPhaseId(decision.nextPhaseId) ? decision.nextPhaseId : defaultNext;
          plannedNextGreen =
            typeof decision.greenDuration === 'number' && isFinite(decision.greenDuration) && decision.greenDuration > 0
              ? decision.greenDuration
              : fixedDurations[nextPhaseId];

          if (Array.isArray(decision.skippedPhases) && decision.skippedPhases.length > 0) {
            let validSkipped = 0;
            for (let i = 0; i < decision.skippedPhases.length; i++) {
              if (isValidPhaseId(decision.skippedPhases[i])) validSkipped++;
            }
            skippedCount += validSkipped;
          }

          if (typeof decision.reason === 'string' && decision.reason.length > 0) {
            aiDecision = decision.reason;
            pendingNextReason = decision.reason;
          } else {
            aiDecision = '智能感应：黄灯警示，下一放行 ' + getPhaseMeta(nextPhaseId).name;
            pendingNextReason = '';
          }
          return;
        }
      }

      // Fixed-time mode or graceful fallback when AdaptiveController is not loaded
      nextPhaseId = defaultNext;
      plannedNextGreen = fixedDurations[nextPhaseId];
      pendingNextReason = '';
      if (mode === 'fixed') {
        aiDecision = '固定配时：黄灯警示，即将切换至 ' + getPhaseMeta(nextPhaseId).name;
      } else {
        aiDecision = '智能感应(默认配时)：黄灯警示，即将切换至 ' + getPhaseMeta(nextPhaseId).name;
      }
    }

    function enterAllRed() {
      subState = 'allRed';
      allRedElapsed = 0;
      timer = currentAllRedMin;
    }

    function enterNextGreen() {
      const isManualTarget = pendingManualPhase !== null;
      const targetPhase = isValidPhaseId(nextPhaseId) ? nextPhaseId : (activePhaseId + 1) % PHASE_COUNT;

      pendingManualPhase = null;
      activePhaseId = targetPhase;
      subState = 'green';
      phaseElapsed = 0;
      allRedElapsed = 0;
      phaseSwitchCount += 1;
      lastServedAt[activePhaseId] = elapsedTotal;

      // Reset transition timings back to standard for subsequent normal phases
      currentYellowDuration = yellowDuration;
      currentAllRedMin = allRedMin;

      if (isManualTarget) {
        manualOverride = true;
        plannedGreen = getManualGreenDuration(activePhaseId);
        timer = plannedGreen;
        aiDecision =
          '手动放行：' +
          getPhaseMeta(activePhaseId).name +
          '（结束后自动恢复' +
          (mode === 'adaptive' ? '智能感应' : '固定配时') +
          '）';
      } else {
        manualOverride = false;
        plannedGreen =
          typeof plannedNextGreen === 'number' && isFinite(plannedNextGreen) && plannedNextGreen > 0
            ? plannedNextGreen
            : fixedDurations[activePhaseId];
        timer = plannedGreen;
        if (mode === 'fixed') {
          aiDecision = '固定配时：' + getPhaseMeta(activePhaseId).name + ' 放行中';
        } else if (pendingNextReason) {
          aiDecision = pendingNextReason;
        } else if (!aiDecision || aiDecision.indexOf('安全清空锁') === 0 || aiDecision.indexOf('手动') === 0) {
          aiDecision = '智能感应：' + getPhaseMeta(activePhaseId).name + ' 动态放行中';
        }
      }

      pendingNextReason = '';
      nextPhaseId = (activePhaseId + 1) % PHASE_COUNT;
      plannedNextGreen = fixedDurations[nextPhaseId];
    }

    function update(dt, telemetry) {
      if (typeof dt !== 'number' || !isFinite(dt) || dt <= 0) {
        return getSnapshot();
      }

      elapsedTotal += dt;
      const inBox =
        telemetry && typeof telemetry.totalInBox === 'number' && isFinite(telemetry.totalInBox)
          ? Math.max(0, Math.floor(telemetry.totalInBox))
          : 0;

      if (subState === 'green') {
        phaseElapsed += dt;
        lastServedAt[activePhaseId] = elapsedTotal;
        timer = Math.max(0, plannedGreen - phaseElapsed);

        let shouldEndNow = false;
        const adaptive = getAdaptive();

        if (mode === 'adaptive' && !manualOverride && adaptive && typeof adaptive.evaluateActiveGreen === 'function') {
          const evalRes = adaptive.evaluateActiveGreen(buildAdaptiveState(), telemetry || null);
          if (evalRes && typeof evalRes === 'object') {
            if (
              typeof evalRes.targetGreenDuration === 'number' &&
              isFinite(evalRes.targetGreenDuration) &&
              evalRes.targetGreenDuration > 0
            ) {
              plannedGreen = evalRes.targetGreenDuration;
              timer = Math.max(0, plannedGreen - phaseElapsed);
            }
            if (isValidPhaseId(evalRes.nextPhaseId) && evalRes.nextPhaseId !== activePhaseId) {
              nextPhaseId = evalRes.nextPhaseId;
            }
            if (typeof evalRes.reason === 'string' && evalRes.reason.length > 0) {
              aiDecision = evalRes.reason;
            }
            if (evalRes.shouldEnd === true) {
              shouldEndNow = true;
            }
          }
        }

        if (shouldEndNow || timer <= EPS) {
          enterYellow(telemetry, false);
        }
      } else if (subState === 'yellow') {
        timer = Math.max(0, timer - dt);
        if (timer <= EPS) {
          enterAllRed();
        }
      } else if (subState === 'allRed') {
        allRedElapsed += dt;
        timer = Math.max(0, timer - dt);

        if (timer <= EPS) {
          timer = 0;
          if (inBox > 0 && allRedElapsed < MAX_CLEARANCE_TIMEOUT - EPS) {
            // Intersection Box Clearance Safety Lock active: hold all-red until box clears
            aiDecision = '安全清空锁：等待路口内 ' + inBox + ' 辆车完全驶离';
          } else {
            enterNextGreen();
          }
        }
      }

      return getSnapshot();
    }

    function requestPhase(targetPhaseId) {
      if (!isValidPhaseId(targetPhaseId)) {
        return false;
      }

      // Case A: Clicking an ALREADY active green phase toggles it safely to yellow -> next phase
      if (targetPhaseId === activePhaseId && subState === 'green') {
        const nextTarget = (activePhaseId + 1) % PHASE_COUNT;
        pendingManualPhase = nextTarget;
        nextPhaseId = nextTarget;
        manualOverride = true;
        aiDecision =
          '手动切换：结束 ' +
          getPhaseMeta(activePhaseId).shortName +
          '，安全切换至 ' +
          getPhaseMeta(nextTarget).name;
        enterYellow(null, true);
        return true;
      }

      // Case B: Requesting a non-green phase (or re-targeting during yellow/allRed)
      pendingManualPhase = targetPhaseId;
      nextPhaseId = targetPhaseId;
      plannedNextGreen = getManualGreenDuration(targetPhaseId);
      manualOverride = true;
      aiDecision = '手动指令：安全切换至 ' + getPhaseMeta(targetPhaseId).name;

      if (subState === 'green') {
        enterYellow(null, true);
      }
      // If currently in 'yellow' or 'allRed', keep current clearance timers safe and simply redirect nextPhaseId
      return true;
    }

    function getMode() {
      return mode;
    }

    function setMode(newMode) {
      if (newMode !== 'fixed' && newMode !== 'adaptive') {
        return mode;
      }

      mode = newMode;
      manualOverride = false;
      pendingManualPhase = null;

      if (mode === 'fixed') {
        if (subState === 'green') {
          plannedGreen = fixedDurations[activePhaseId];
          timer = Math.max(0, plannedGreen - phaseElapsed);
          nextPhaseId = (activePhaseId + 1) % PHASE_COUNT;
        }
        plannedNextGreen = fixedDurations[nextPhaseId];
        pendingNextReason = '';
        aiDecision = '已切换至固定配时模式：按固定秒数周期轮转';
      } else {
        aiDecision = '已切换至智能感应模式：AI 动态检测排队并优化绿灯';
      }

      return mode;
    }

    function getPhaseColor(phaseId) {
      if (!isValidPhaseId(phaseId)) return 'red';
      if (phaseId !== activePhaseId) return 'red';
      if (subState === 'green') return 'green';
      if (subState === 'yellow') return 'yellow';
      return 'red';
    }

    function computePhaseCountdowns() {
      const rem = Math.max(0, timer);
      const countdowns = [null, null, null, null];

      // Active phase countdown
      countdowns[activePhaseId] = subState === 'allRed' ? 0 : rem;

      // Time until nextPhaseId turns green
      let timeToNextGreen;
      if (subState === 'green') {
        timeToNextGreen = rem + yellowDuration + allRedMin;
      } else if (subState === 'yellow') {
        timeToNextGreen = rem + currentAllRedMin;
      } else {
        timeToNextGreen = rem;
      }

      if (mode === 'fixed') {
        // Exact remaining red seconds around the fixed cycle starting from nextPhaseId
        const firstNextGreen =
          pendingManualPhase !== null
            ? getManualGreenDuration(nextPhaseId)
            : fixedDurations[nextPhaseId];
        let acc = timeToNextGreen;
        for (let step = 0; step < PHASE_COUNT; step++) {
          const pid = (nextPhaseId + step) % PHASE_COUNT;
          if (pid !== activePhaseId && countdowns[pid] === null) {
            countdowns[pid] = acc;
          }
          const greenDur = step === 0 ? firstNextGreen : fixedDurations[pid];
          acc += greenDur + yellowDuration + allRedMin;
        }
      } else {
        // Adaptive mode: show countdown for nextPhaseId; null ('--') for dynamically scheduled others
        if (isValidPhaseId(nextPhaseId) && nextPhaseId !== activePhaseId) {
          countdowns[nextPhaseId] = timeToNextGreen;
        }
      }

      return countdowns;
    }

    function getSnapshot() {
      const countdowns = computePhaseCountdowns();
      const phaseStates = [];

      for (let i = 0; i < PHASE_COUNT; i++) {
        phaseStates.push({
          phaseId: i,
          color: getPhaseColor(i),
          countdown: countdowns[i],
          isActive: i === activePhaseId
        });
      }

      return {
        mode: mode,
        activePhaseId: activePhaseId,
        nextPhaseId: nextPhaseId,
        subState: subState,
        isClearing: subState === 'allRed',
        timer: Math.max(0, timer),
        phaseElapsed: phaseElapsed,
        plannedGreen: plannedGreen,
        manualOverride: manualOverride,
        aiDecision: aiDecision,
        phaseSwitchCount: phaseSwitchCount,
        skippedCount: skippedCount,
        phaseStates: phaseStates
      };
    }

    function reset(resetOpts) {
      if (resetOpts && (resetOpts.mode === 'fixed' || resetOpts.mode === 'adaptive')) {
        mode = resetOpts.mode;
      }
      activePhaseId = initialPhaseId;
      nextPhaseId = (initialPhaseId + 1) % PHASE_COUNT;
      subState = 'green';
      plannedGreen = fixedDurations[initialPhaseId];
      plannedNextGreen = fixedDurations[nextPhaseId];
      timer = plannedGreen;
      phaseElapsed = 0;
      allRedElapsed = 0;
      elapsedTotal = 0;
      manualOverride = false;
      pendingManualPhase = null;
      currentYellowDuration = yellowDuration;
      currentAllRedMin = allRedMin;
      phaseSwitchCount = 0;
      skippedCount = 0;
      lastServedAt = [0, 0, 0, 0];
      pendingNextReason = '';
      setInitialDecision();
      return getSnapshot();
    }

    setInitialDecision();

    return {
      update: update,
      getMode: getMode,
      setMode: setMode,
      requestPhase: requestPhase,
      getPhaseColor: getPhaseColor,
      getSnapshot: getSnapshot,
      reset: reset
    };
  }

  global.TrafficSignals = {
    createController: createController,
    YELLOW_DURATION: YELLOW_DURATION,
    ALL_RED_MIN: ALL_RED_MIN,
    FIXED_DURATIONS: FIXED_DURATIONS
  };
})(typeof window !== 'undefined' ? window : globalThis);
