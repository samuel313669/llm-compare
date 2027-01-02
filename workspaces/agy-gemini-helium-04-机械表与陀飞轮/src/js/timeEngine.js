/**
 * High-precision mechanical watch & tourbillon time engine.
 * Zero external or DOM dependencies.
 * Exposes `WatchApp.TimeEngine.createTimeEngine(options)`.
 */
(function (root) {
  'use strict';

  var MAX_POWER_RESERVE_HOURS = 72;
  var MAX_DT_SEC = 0.25;
  var DAMP_WINDOW_MS = 18;
  var WIND_PULSE_MS = 900;
  var MODE_SYNC_DURATION_SEC = 0.32;
  var PALLET_FORK_AMPLITUDE_DEG = 6.5;

  var DEFAULTS = {
    initialMode: 'realtime',
    initialPowerReserve: 62.4,
    demoSpeed: 60,
    baseGearSpeedDegPerSec: 1.6,
    beatHz: 8,
    escapeTeeth: 15,
    balanceAmplitudeDeg: 215,
    tourbillonPeriodSec: 60,
    lowPowerThreshold: 12
  };

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function normalizeDeg(deg) {
    var result = deg % 360;
    if (result < 0) result += 360;
    return result === 0 ? 0 : result;
  }

  function shortestAngleDelta(fromDeg, toDeg) {
    return ((toDeg - fromDeg + 540) % 360) - 180;
  }

  function lerpAngleDeg(fromDeg, toDeg, t) {
    return normalizeDeg(fromDeg + shortestAngleDelta(fromDeg, toDeg) * t);
  }

  function easeOutCubic(t) {
    var inv = 1 - t;
    return 1 - inv * inv * inv;
  }

  function finiteOr(value, fallback) {
    return typeof value === 'number' && isFinite(value) ? value : fallback;
  }

  function positiveOr(value, fallback) {
    return typeof value === 'number' && isFinite(value) && value > 0 ? value : fallback;
  }

  function getNowMs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  /**
   * Create a watch time & escapement simulation engine.
   * Note: `month` in the frame snapshot is 1-based (1..12).
   *
   * @param {Object} [options]
   * @returns {Object} engine instance
   */
  function createTimeEngine(options) {
    var opts = options && typeof options === 'object' ? options : {};

    var mode = opts.initialMode === 'demo' ? 'demo' : DEFAULTS.initialMode;
    var demoSpeed = positiveOr(opts.demoSpeed, DEFAULTS.demoSpeed);
    var baseGearSpeedDegPerSec = finiteOr(opts.baseGearSpeedDegPerSec, DEFAULTS.baseGearSpeedDegPerSec);
    var beatHz = positiveOr(opts.beatHz, DEFAULTS.beatHz);
    var escapeTeeth = positiveOr(opts.escapeTeeth, DEFAULTS.escapeTeeth);
    var balanceAmplitudeDeg = Math.max(0, finiteOr(opts.balanceAmplitudeDeg, DEFAULTS.balanceAmplitudeDeg));
    var tourbillonPeriodSec = positiveOr(opts.tourbillonPeriodSec, DEFAULTS.tourbillonPeriodSec);
    var lowPowerThreshold = clamp(
      finiteOr(opts.lowPowerThreshold, DEFAULTS.lowPowerThreshold),
      0,
      MAX_POWER_RESERVE_HOURS
    );

    var powerReserveHours = clamp(
      finiteOr(opts.initialPowerReserve, DEFAULTS.initialPowerReserve),
      0,
      MAX_POWER_RESERVE_HOURS
    );

    var beatsPerMinute = 60 * beatHz;
    var secondStepDeg = 360 / beatsPerMinute;
    var beatDurationMs = 1000 / beatHz;
    var secondDampMs = Math.min(DAMP_WINDOW_MS, beatDurationMs * 0.5);
    var escapeStepDeg = 360 / (escapeTeeth * 2);
    var escapeTransFrac = Math.min(0.45, DAMP_WINDOW_MS / beatDurationMs);
    var beatWrapCycle = Math.floor(escapeTeeth) === escapeTeeth ? escapeTeeth * 2 : 0;

    var lastNowMs = null;
    var lastSystemDateMs = null;
    var demoTimeMs = null;
    var gearBaseAngleDeg = 0;
    var beatProgress = null;

    var lastWindAtMs = null;
    var pendingWindPulse = false;

    var syncActive = false;
    var syncElapsedSec = 0;
    var syncStartAngles = null;
    var lastOutputAngles = null;

    function computePowerState() {
      return {
        hours: powerReserveHours,
        ratio: powerReserveHours / MAX_POWER_RESERVE_HOURS,
        isLow: powerReserveHours <= lowPowerThreshold
      };
    }

    function setMode(nextMode) {
      if (nextMode !== 'realtime' && nextMode !== 'demo') {
        return mode;
      }
      if (nextMode === mode) {
        return mode;
      }

      if (nextMode === 'demo') {
        // Anchor demo clock to the latest known real time for seamless continuation.
        demoTimeMs = lastSystemDateMs !== null ? lastSystemDateMs : null;
        syncActive = false;
        syncElapsedSec = 0;
        syncStartAngles = null;
      } else {
        // Smoothly glide hands back to real system time over MODE_SYNC_DURATION_SEC.
        if (lastOutputAngles !== null) {
          syncStartAngles = {
            hourAngleDeg: lastOutputAngles.hourAngleDeg,
            minuteAngleDeg: lastOutputAngles.minuteAngleDeg,
            secondAngleDeg: lastOutputAngles.secondAngleDeg,
            secondContinuousDeg: lastOutputAngles.secondContinuousDeg,
            tourbillonAngleDeg: lastOutputAngles.tourbillonAngleDeg
          };
          syncActive = true;
          syncElapsedSec = 0;
        } else {
          syncActive = false;
        }
      }

      mode = nextMode;
      return mode;
    }

    function getMode() {
      return mode;
    }

    function wind(hours) {
      var addHours = hours === undefined ? 18 : hours;
      if (typeof addHours === 'number' && isFinite(addHours)) {
        powerReserveHours = clamp(powerReserveHours + addHours, 0, MAX_POWER_RESERVE_HOURS);
      }

      if (lastNowMs !== null) {
        lastWindAtMs = lastNowMs;
        pendingWindPulse = false;
      } else {
        pendingWindPulse = true;
      }
      return powerReserveHours;
    }

    function setPowerReserve(hours) {
      if (typeof hours === 'number' && isFinite(hours)) {
        powerReserveHours = clamp(hours, 0, MAX_POWER_RESERVE_HOURS);
      }
      return powerReserveHours;
    }

    function getPowerReserve() {
      return computePowerState();
    }

    function resetDemoClock(dateObj) {
      if (dateObj instanceof Date && !isNaN(dateObj.getTime())) {
        demoTimeMs = dateObj.getTime();
      } else if (typeof dateObj === 'number' && isFinite(dateObj)) {
        demoTimeMs = dateObj;
      } else if (dateObj === undefined) {
        demoTimeMs = lastSystemDateMs !== null ? lastSystemDateMs : Date.now();
      } else {
        return demoTimeMs !== null ? new Date(demoTimeMs) : null;
      }
      syncActive = false;
      return new Date(demoTimeMs);
    }

    function computeSteppedSecondAngle(secondStepIndex, stepLocalMs) {
      var targetDeg = secondStepIndex * secondStepDeg;
      if (stepLocalMs >= secondDampMs) {
        return normalizeDeg(targetDeg);
      }
      var u = clamp(stepLocalMs / secondDampMs, 0, 1);
      var eased = easeOutCubic(u);
      return normalizeDeg((secondStepIndex - 1 + eased) * secondStepDeg);
    }

    function step(nowMs, systemDate) {
      var tMs = typeof nowMs === 'number' && isFinite(nowMs) ? nowMs : getNowMs();
      var sysDate =
        systemDate instanceof Date && !isNaN(systemDate.getTime()) ? systemDate : new Date();
      var sysMs = sysDate.getTime();

      var dtSec = 0;
      if (lastNowMs === null) {
        lastNowMs = tMs;
      } else {
        var rawDt = (tMs - lastNowMs) / 1000;
        lastNowMs = tMs;
        if (isFinite(rawDt) && rawDt > 0) {
          dtSec = Math.min(rawDt, MAX_DT_SEC);
        }
      }

      if (pendingWindPulse) {
        lastWindAtMs = tMs;
        pendingWindPulse = false;
      }

      lastSystemDateMs = sysMs;

      var speedFactor = mode === 'demo' ? demoSpeed : 1;
      var displayDate;
      if (mode === 'demo') {
        if (demoTimeMs === null) {
          demoTimeMs = sysMs;
        } else {
          demoTimeMs += dtSec * demoSpeed * 1000;
        }
        displayDate = new Date(demoTimeMs);
      } else {
        displayDate = new Date(sysMs);
      }

      var year = displayDate.getFullYear();
      var month = displayDate.getMonth() + 1;
      var dayOfMonth = displayDate.getDate();
      var hours = displayDate.getHours();
      var minutes = displayDate.getMinutes();
      var seconds = displayDate.getSeconds();
      var milliseconds = displayDate.getMilliseconds();

      var totalSeconds = seconds + milliseconds / 1000;
      var totalMinutes = minutes + totalSeconds / 60;
      var totalHours12 = (hours % 12) + totalMinutes / 60;

      var rawHourAngleDeg = normalizeDeg(totalHours12 * 30);
      var rawMinuteAngleDeg = normalizeDeg(totalMinutes * 6);
      var rawSecondContinuousDeg = normalizeDeg(totalSeconds * 6);

      var exactBeatPos = totalSeconds * beatHz;
      var rawStepFloor = Math.floor(exactBeatPos);
      var secondStepIndex = ((rawStepFloor % beatsPerMinute) + beatsPerMinute) % beatsPerMinute;
      var stepLocalMs = (exactBeatPos - rawStepFloor) * beatDurationMs;

      var rawSecondAngleDeg =
        mode === 'realtime'
          ? computeSteppedSecondAngle(secondStepIndex, stepLocalMs)
          : rawSecondContinuousDeg;

      var rawTourbillonAngleDeg =
        tourbillonPeriodSec === 60
          ? rawSecondContinuousDeg
          : normalizeDeg(
              (((hours * 3600 + minutes * 60 + totalSeconds) % tourbillonPeriodSec) /
                tourbillonPeriodSec) *
                360
            );

      var hourAngleDeg = rawHourAngleDeg;
      var minuteAngleDeg = rawMinuteAngleDeg;
      var secondAngleDeg = rawSecondAngleDeg;
      var secondContinuousDeg = rawSecondContinuousDeg;
      var tourbillonAngleDeg = rawTourbillonAngleDeg;

      if (mode === 'realtime' && syncActive && syncStartAngles !== null) {
        syncElapsedSec += dtSec;
        var syncRatio = clamp(syncElapsedSec / MODE_SYNC_DURATION_SEC, 0, 1);
        if (syncRatio >= 1) {
          syncActive = false;
          syncStartAngles = null;
        } else {
          var syncEase = easeOutCubic(syncRatio);
          hourAngleDeg = lerpAngleDeg(syncStartAngles.hourAngleDeg, rawHourAngleDeg, syncEase);
          minuteAngleDeg = lerpAngleDeg(
            syncStartAngles.minuteAngleDeg,
            rawMinuteAngleDeg,
            syncEase
          );
          secondAngleDeg = lerpAngleDeg(
            syncStartAngles.secondAngleDeg,
            rawSecondAngleDeg,
            syncEase
          );
          secondContinuousDeg = lerpAngleDeg(
            syncStartAngles.secondContinuousDeg,
            rawSecondContinuousDeg,
            syncEase
          );
          tourbillonAngleDeg = lerpAngleDeg(
            syncStartAngles.tourbillonAngleDeg,
            rawTourbillonAngleDeg,
            syncEase
          );
        }
      }

      lastOutputAngles = {
        hourAngleDeg: hourAngleDeg,
        minuteAngleDeg: minuteAngleDeg,
        secondAngleDeg: secondAngleDeg,
        secondContinuousDeg: secondContinuousDeg,
        tourbillonAngleDeg: tourbillonAngleDeg
      };

      // Escapement stays at real 8 beats/sec (4Hz balance wheel) in both modes to avoid aliasing.
      if (beatProgress === null) {
        beatProgress = totalSeconds * beatHz;
      } else {
        beatProgress += dtSec * beatHz;
      }
      if (beatWrapCycle > 0) {
        beatProgress = beatProgress % beatWrapCycle;
        if (beatProgress < 0) beatProgress += beatWrapCycle;
      }

      var beatIndex = Math.floor(beatProgress);
      var beatFrac = beatProgress - beatIndex;
      var balancePhaseNorm = Math.sin(beatProgress * Math.PI);

      // Gently taper amplitude only below lowPowerThreshold (down to 85% at 0h) so it remains lively.
      var ampFactor = 1;
      if (lowPowerThreshold > 0 && powerReserveHours < lowPowerThreshold) {
        ampFactor = 0.85 + 0.15 * clamp(powerReserveHours / lowPowerThreshold, 0, 1);
      }
      var balanceAngleDeg = balancePhaseNorm * balanceAmplitudeDeg * ampFactor;

      var escapeEase =
        beatFrac < escapeTransFrac ? easeOutCubic(beatFrac / escapeTransFrac) : 1;
      var escapeWheelAngleDeg = normalizeDeg((beatIndex - 1 + escapeEase) * escapeStepDeg);

      var targetForkSign = beatIndex % 2 === 0 ? 1 : -1;
      var prevForkSign = -targetForkSign;
      var palletForkAngleDeg =
        (prevForkSign + (targetForkSign - prevForkSign) * escapeEase) * PALLET_FORK_AMPLITUDE_DEG;

      // Unbounded continuous gear base angle prevents jumps for fractional gear tooth ratios.
      gearBaseAngleDeg += dtSec * baseGearSpeedDegPerSec * speedFactor;

      // Power reserve consumption (clamped at 0; never freezes the display watch).
      if (dtSec > 0 && powerReserveHours > 0) {
        powerReserveHours = clamp(
          powerReserveHours - (dtSec * speedFactor) / 3600,
          0,
          MAX_POWER_RESERVE_HOURS
        );
      }

      var powerReserveRatio = powerReserveHours / MAX_POWER_RESERVE_HOURS;
      var isLowPower = powerReserveHours <= lowPowerThreshold;

      var justWound = false;
      var windPulse = 0;
      if (lastWindAtMs !== null) {
        var sinceWindMs = tMs - lastWindAtMs;
        if (sinceWindMs >= 0 && sinceWindMs < WIND_PULSE_MS) {
          justWound = true;
          var remaining = 1 - sinceWindMs / WIND_PULSE_MS;
          windPulse = remaining * remaining;
        }
      }

      return {
        mode: mode,
        date: displayDate,
        year: year,
        month: month,
        dayOfMonth: dayOfMonth,
        hours: hours,
        minutes: minutes,
        seconds: seconds,
        milliseconds: milliseconds,
        hourAngleDeg: hourAngleDeg,
        minuteAngleDeg: minuteAngleDeg,
        secondAngleDeg: secondAngleDeg,
        secondContinuousDeg: secondContinuousDeg,
        secondStepIndex: secondStepIndex,
        tourbillonAngleDeg: tourbillonAngleDeg,
        balanceAngleDeg: balanceAngleDeg,
        balancePhaseNorm: balancePhaseNorm,
        escapeWheelAngleDeg: escapeWheelAngleDeg,
        palletForkAngleDeg: palletForkAngleDeg,
        gearBaseAngleDeg: gearBaseAngleDeg,
        powerReserveHours: powerReserveHours,
        powerReserveRatio: powerReserveRatio,
        isLowPower: isLowPower,
        justWound: justWound,
        windPulse: windPulse
      };
    }

    return {
      setMode: setMode,
      getMode: getMode,
      wind: wind,
      setPowerReserve: setPowerReserve,
      getPowerReserve: getPowerReserve,
      resetDemoClock: resetDemoClock,
      step: step
    };
  }

  var app = (root.WatchApp = root.WatchApp || {});
  app.TimeEngine = {
    createTimeEngine: createTimeEngine,
    DEFAULTS: DEFAULTS,
    MAX_POWER_RESERVE_HOURS: MAX_POWER_RESERVE_HOURS
  };
})(
  typeof window !== 'undefined'
    ? window
    : typeof globalThis !== 'undefined'
      ? globalThis
      : this
);
