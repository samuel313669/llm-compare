/**
 * Luxury Openworked Tourbillon Mechanical Watch Simulator
 * 6 o'clock Flying/Bridge Tourbillon Escapement Kinematic Engine
 *
 * Pure vanilla JavaScript (IIFE, zero external dependencies).
 * Attaches `TourbillonEngine` onto `window.WatchApp`.
 */
(function (root) {
  'use strict';

  var WatchApp = (root.WatchApp = root.WatchApp || {});

  var TWO_PI = Math.PI * 2;
  var DEG_TO_RAD = Math.PI / 180;

  // Horological kinematic constants
  var CAGE_RAD_PER_SIM_SEC = TWO_PI / 60; // 1 RPM = 6 deg/s
  var REALTIME_BALANCE_FREQ_HZ = 4.0;     // 4.0 Hz = 8 beats/s = 28,800 vph
  var DEMO_BALANCE_FREQ_HZ = 11.3;        // Expressive non-aliased visual frequency at 60fps
  var MAX_BALANCE_AMPLITUDE_RAD = 245 * DEG_TO_RAD; // ~4.276 rad authentic Swiss balance amplitude
  var PALLET_MAX_ANGLE_RAD = 0.18;        // +/- 0.18 rad (~ +/- 10.31 deg)
  var IMPULSE_WINDOW_FRACTION = 0.28;     // Crisp impulse across first 28% of each beat
  var HAIRSPRING_INNER_RADIUS = 5.5;
  var HAIRSPRING_OUTER_RADIUS = 23.5;
  var HAIRSPRING_DEFAULT_TURNS = 4.5;
  var HAIRSPRING_DEFAULT_SAMPLES = 180;
  var HAIRSPRING_BREATHING_AMP = 2.2;
  var HAIRSPRING_TWIST_FACTOR = 0.55;
  // Upper-left stud position cleanly separated from pallet fork (6, -20) & escape wheel (16, -11)
  var HAIRSPRING_OUTER_ANCHOR_ANGLE = -Math.PI * 0.72;

  /**
   * Normalize any angle in radians into [0, 2*PI).
   * @param {number} rad
   * @returns {number}
   */
  function normalizeAngle(rad) {
    var wrapped = rad % TWO_PI;
    return wrapped < 0 ? wrapped + TWO_PI : wrapped;
  }

  /**
   * Quintic smootherstep for crisp, zero-jerk mechanical impulse transitions.
   * @param {number} t Normalized progress in [0, 1]
   * @returns {number}
   */
  function smootherstep(t) {
    if (t <= 0) {
      return 0;
    }
    if (t >= 1) {
      return 1;
    }
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  /**
   * Extract continuous seconds in [0, 60) from a TimekeepingEngine snapshot
   * so the tourbillon carriage pointer aligns cleanly with the current seconds on startup.
   * @param {Object} snap
   * @returns {number}
   */
  function extractCurrentSeconds(snap) {
    if (!snap || typeof snap !== 'object') {
      var nowFallback = new Date();
      return nowFallback.getSeconds() + nowFallback.getMilliseconds() / 1000;
    }

    if (typeof snap.smoothSeconds === 'number' && isFinite(snap.smoothSeconds)) {
      return ((snap.smoothSeconds % 60) + 60) % 60;
    }
    if (typeof snap.continuousSeconds === 'number' && isFinite(snap.continuousSeconds)) {
      return ((snap.continuousSeconds % 60) + 60) % 60;
    }
    if (typeof snap.secondsFloat === 'number' && isFinite(snap.secondsFloat)) {
      return ((snap.secondsFloat % 60) + 60) % 60;
    }

    var secVal = null;
    if (typeof snap.seconds === 'number' && isFinite(snap.seconds)) {
      secVal = snap.seconds;
    } else if (typeof snap.second === 'number' && isFinite(snap.second)) {
      secVal = snap.second;
    }

    if (secVal !== null) {
      var msVal = 0;
      if (typeof snap.milliseconds === 'number' && isFinite(snap.milliseconds)) {
        msVal = snap.milliseconds;
      } else if (typeof snap.ms === 'number' && isFinite(snap.ms)) {
        msVal = snap.ms;
      }
      // Only add milliseconds if seconds appears to be an integer count
      if (msVal > 0 && Math.floor(secVal) === secVal) {
        secVal += msVal / 1000;
      }
      return ((secVal % 60) + 60) % 60;
    }

    if (typeof snap.smoothSecondAngle === 'number' && isFinite(snap.smoothSecondAngle)) {
      return (normalizeAngle(snap.smoothSecondAngle) / TWO_PI) * 60;
    }
    if (typeof snap.secondAngle === 'number' && isFinite(snap.secondAngle)) {
      return (normalizeAngle(snap.secondAngle) / TWO_PI) * 60;
    }

    var dateObj = snap.simDate instanceof Date
      ? snap.simDate
      : (snap.date instanceof Date ? snap.date : null);
    if (dateObj) {
      return dateObj.getSeconds() + dateObj.getMilliseconds() / 1000;
    }

    var tsMs = null;
    if (typeof snap.simTimeMs === 'number' && isFinite(snap.simTimeMs)) {
      tsMs = snap.simTimeMs;
    } else if (typeof snap.timestampMs === 'number' && isFinite(snap.timestampMs)) {
      tsMs = snap.timestampMs;
    } else if (typeof snap.timestamp === 'number' && isFinite(snap.timestamp)) {
      tsMs = snap.timestamp;
    }
    if (tsMs !== null) {
      return (((tsMs % 60000) + 60000) % 60000) / 1000;
    }

    var now = new Date();
    return now.getSeconds() + now.getMilliseconds() / 1000;
  }

  /**
   * 6 o'clock Tourbillon Escapement Engine.
   * Models the rotating carriage, free-sprung balance wheel, breathing Breguet/Archimedean
   * hairspring, 15-tooth Swiss lever escape wheel, and rocking pallet fork.
   *
   * @constructor
   * @param {Object} [options] Optional geometry or kinematic overrides.
   */
  function TourbillonEngine(options) {
    var opts = options || {};

    // Canonical dial coordinates (6 o'clock aperture)
    this.cx = typeof opts.cx === 'number' ? opts.cx : 0;
    this.cy = typeof opts.cy === 'number' ? opts.cy : 102;
    this.apertureRadius = typeof opts.apertureRadius === 'number' ? opts.apertureRadius : 54;
    this.cageRadius = typeof opts.cageRadius === 'number' ? opts.cageRadius : 45;
    this.balanceRadius = typeof opts.balanceRadius === 'number' ? opts.balanceRadius : 34;

    // Escapement geometry inside rotating cage local coordinates
    this.escapeWheelRadius = typeof opts.escapeWheelRadius === 'number' ? opts.escapeWheelRadius : 14.5;
    this.escapeTeeth = typeof opts.escapeTeeth === 'number' ? opts.escapeTeeth : 15;
    this.escapeOffset = opts.escapeOffset
      ? { x: opts.escapeOffset.x, y: opts.escapeOffset.y }
      : { x: 16, y: -11 };
    this.palletPivotOffset = opts.palletPivotOffset
      ? { x: opts.palletPivotOffset.x, y: opts.palletPivotOffset.y }
      : { x: 6, y: -20 };

    // Hairspring geometry inside rotating cage local coordinates
    this.hairspringInnerRadius = typeof opts.hairspringInnerRadius === 'number'
      ? opts.hairspringInnerRadius
      : HAIRSPRING_INNER_RADIUS;
    this.hairspringOuterRadius = typeof opts.hairspringOuterRadius === 'number'
      ? opts.hairspringOuterRadius
      : HAIRSPRING_OUTER_RADIUS;
    this.hairspringTurns = typeof opts.hairspringTurns === 'number'
      ? opts.hairspringTurns
      : HAIRSPRING_DEFAULT_TURNS;
    this.outerAnchorAngle = typeof opts.outerAnchorAngle === 'number'
      ? opts.outerAnchorAngle
      : HAIRSPRING_OUTER_ANCHOR_ANGLE;

    // Kinematic tuning constants
    this.maxAmplitude = typeof opts.maxAmplitude === 'number'
      ? opts.maxAmplitude
      : MAX_BALANCE_AMPLITUDE_RAD;
    this.realtimeBalanceFreqHz = REALTIME_BALANCE_FREQ_HZ;
    this.demoBalanceFreqHz = DEMO_BALANCE_FREQ_HZ;
    this.palletMaxAngle = PALLET_MAX_ANGLE_RAD;
    this.impulseWindow = IMPULSE_WINDOW_FRACTION;

    // Live kinematic state
    this.cageAngle = 0;
    this.cageRpm = 1;
    this.balancePhase = 0;
    this.balanceAngle = 0;
    this.balanceNorm = 0;
    this.balanceFreqHz = REALTIME_BALANCE_FREQ_HZ;
    this.escapeAngle = 0;
    this.palletAngle = -this.palletMaxAngle;
    this.beatIndex = 0;

    // Internal synchronization bookkeeping
    this._initialCageOffsetRad = null;
    this._fallbackElapsedSimSec = 0;
    this._lastMode = 'realtime';
  }

  /**
   * Reset initial cage synchronization and internal phase state.
   */
  TourbillonEngine.prototype.reset = function () {
    this.cageAngle = 0;
    this.cageRpm = 1;
    this.balancePhase = 0;
    this.balanceAngle = 0;
    this.balanceNorm = 0;
    this.balanceFreqHz = this.realtimeBalanceFreqHz;
    this.escapeAngle = 0;
    this.palletAngle = -this.palletMaxAngle;
    this.beatIndex = 0;
    this._initialCageOffsetRad = null;
    this._fallbackElapsedSimSec = 0;
    this._lastMode = 'realtime';
  };

  /**
   * Advance tourbillon kinematics from a TimekeepingEngine snapshot.
   *
   * @param {Object} timeSnapshot Snapshot produced by WatchApp.TimekeepingEngine
   * @returns {Object} Current kinematic state (same structure as getState())
   */
  TourbillonEngine.prototype.update = function (timeSnapshot) {
    if (!timeSnapshot || typeof timeSnapshot !== 'object') {
      return this.getState();
    }

    var speedMultiplier = (
      typeof timeSnapshot.speedMultiplier === 'number' &&
      isFinite(timeSnapshot.speedMultiplier) &&
      timeSnapshot.speedMultiplier > 0
    )
      ? timeSnapshot.speedMultiplier
      : (timeSnapshot.mode === 'demo' ? 60 : 1);

    var isDemo = timeSnapshot.mode === 'demo' || speedMultiplier > 1.5;

    var dtSimSeconds = (
      typeof timeSnapshot.dtSimSeconds === 'number' &&
      isFinite(timeSnapshot.dtSimSeconds) &&
      timeSnapshot.dtSimSeconds >= 0
    )
      ? timeSnapshot.dtSimSeconds
      : 0;

    var elapsedSimSeconds;
    if (typeof timeSnapshot.elapsedSimSeconds === 'number' && isFinite(timeSnapshot.elapsedSimSeconds)) {
      elapsedSimSeconds = timeSnapshot.elapsedSimSeconds;
      this._fallbackElapsedSimSec = elapsedSimSeconds;
    } else {
      this._fallbackElapsedSimSec += dtSimSeconds;
      elapsedSimSeconds = this._fallbackElapsedSimSec;
    }

    var dtRealSec;
    if (typeof timeSnapshot.dtRealSeconds === 'number' && isFinite(timeSnapshot.dtRealSeconds) && timeSnapshot.dtRealSeconds >= 0) {
      dtRealSec = timeSnapshot.dtRealSeconds;
    } else {
      dtRealSec = speedMultiplier > 0 ? dtSimSeconds / speedMultiplier : 0;
    }
    // Prevent large jumps after background-tab suspension during incremental demo integration
    var clampedDtRealSec = Math.min(dtRealSec, 0.1);

    // -------------------------------------------------------------------------
    // 1. Rotating Tourbillon Carriage (1 RPM realtime, 60 RPM in 60x demo)
    // -------------------------------------------------------------------------
    var returnedToRealtime = !isDemo && this._lastMode === 'demo';
    if (this._initialCageOffsetRad === null || returnedToRealtime) {
      var initialSeconds = extractCurrentSeconds(timeSnapshot);
      this._initialCageOffsetRad =
        (initialSeconds * CAGE_RAD_PER_SIM_SEC) -
        (elapsedSimSeconds * CAGE_RAD_PER_SIM_SEC);
    }

    var rawCageAngle = this._initialCageOffsetRad + elapsedSimSeconds * CAGE_RAD_PER_SIM_SEC;
    this.cageAngle = normalizeAngle(rawCageAngle);
    this.cageRpm = 1 * speedMultiplier;

    // -------------------------------------------------------------------------
    // 2. Oscillating Free-Sprung Balance Wheel
    // -------------------------------------------------------------------------
    if (!isDemo) {
      // True 4.0 Hz sinusoidal oscillation (= 8 beats/sec = 28,800 vph)
      this.balanceFreqHz = this.realtimeBalanceFreqHz;
      this.balancePhase = TWO_PI * this.realtimeBalanceFreqHz * elapsedSimSeconds;
    } else {
      // Expressive 11.3 Hz real-time visual oscillation avoids 60fps Nyquist aliasing
      this.balanceFreqHz = this.demoBalanceFreqHz;
      this.balancePhase += TWO_PI * this.demoBalanceFreqHz * clampedDtRealSec;
    }
    this._lastMode = isDemo ? 'demo' : 'realtime';

    this.balanceNorm = Math.sin(this.balancePhase);
    this.balanceAngle = this.maxAmplitude * this.balanceNorm;

    // -------------------------------------------------------------------------
    // 3. 15-Tooth Swiss Lever Escape Wheel & Rocking Pallet Fork
    //    Synchronized 1:1 with balance zero-crossings (2 beats per full cycle = 8 Hz in realtime)
    // -------------------------------------------------------------------------
    var continuousBeats = this.balancePhase / Math.PI;
    var beatIndex = Math.floor(continuousBeats);
    var beatFraction = continuousBeats - beatIndex; // in [0, 1)

    // Crisp mechanical impulse over the impulse window, then locked through supplementary arc
    var impulseProgress;
    if (beatFraction < this.impulseWindow) {
      impulseProgress = smootherstep(beatFraction / this.impulseWindow);
    } else {
      impulseProgress = 1;
    }

    // Each beat advances escape wheel by half a tooth pitch: 2*PI / (15 * 2) = 12 degrees
    var stepRad = TWO_PI / (this.escapeTeeth * 2);
    this.escapeAngle = normalizeAngle((beatIndex + impulseProgress) * stepRad);

    // Pallet fork rocks cleanly between -0.18 rad and +0.18 rad on alternating beats
    var isEvenBeat = ((beatIndex % 2) + 2) % 2 === 0;
    var startPallet = isEvenBeat ? -this.palletMaxAngle : this.palletMaxAngle;
    var endPallet = isEvenBeat ? this.palletMaxAngle : -this.palletMaxAngle;
    this.palletAngle = startPallet + (endPallet - startPallet) * impulseProgress;

    this.beatIndex = beatIndex;

    return this.getState();
  };

  /**
   * Compute breathing Archimedean / Breguet hairspring polyline points in cage-local coordinates.
   *
   * - Inner collet end (u = 0) rotates with `balanceAngle * 0.55` at `innerR = 5.5`.
   * - Outer stud end (u = 1) stays pinned at `(angle = outerAnchorAngle, radius = outerR = 23.5)`.
   * - Intermediate coils expand and contract concentrically (`balanceNorm * 2.2 * sin(PI * u)`)
   *   with strictly monotonic radius and angle, mathematically guaranteeing zero self-intersection.
   *
   * @param {number} [turns=4.5] Number of spiral turns
   * @param {number} [samples=180] Number of polyline sample points
   * @returns {Array<{x: number, y: number}>} Cage-local polyline coordinates
   */
  TourbillonEngine.prototype.computeHairspringPoints = function (turns, samples) {
    var numTurns = (typeof turns === 'number' && isFinite(turns) && turns > 0.5)
      ? turns
      : this.hairspringTurns;
    var sampleCount = (typeof samples === 'number' && isFinite(samples) && samples >= 16)
      ? Math.floor(samples)
      : HAIRSPRING_DEFAULT_SAMPLES;

    var innerR = this.hairspringInnerRadius;
    var outerR = this.hairspringOuterRadius;
    var radialSpan = outerR - innerR;
    var totalTurnsRad = numTurns * TWO_PI;

    // Inner collet angular twist; outer stud stays pinned at outerAnchorAngle
    var innerTwist = this.balanceAngle * HAIRSPRING_TWIST_FACTOR;

    // Clamp breathing amplitude safely so dr/du > 0 strictly holds even for custom radii
    var maxSafeAmp = (radialSpan / Math.PI) * 0.85;
    var breathingAmp = Math.min(HAIRSPRING_BREATHING_AMP, maxSafeAmp);
    var breathingScale = this.balanceNorm * breathingAmp;

    var points = new Array(sampleCount);
    var denom = sampleCount - 1;

    for (var i = 0; i < sampleCount; i++) {
      var u = i / denom; // 0 at inner collet, 1 at outer stud
      var oneMinusU = 1 - u;

      var breathingDelta = breathingScale * Math.sin(Math.PI * u);
      var r = innerR + radialSpan * u + breathingDelta;

      // Uniform bending-moment twist distribution: pins u=1 to outerAnchorAngle,
      // twists u=0 by +innerTwist, and smoothly adjusts coil pitch in exact phase
      var angle = this.outerAnchorAngle - (totalTurnsRad - innerTwist) * oneMinusU;

      points[i] = {
        x: r * Math.cos(angle),
        y: r * Math.sin(angle)
      };
    }

    return points;
  };

  /**
   * Return the fixed outer hairspring stud position in cage-local coordinates.
   * Matches the final point (u = 1) of `computeHairspringPoints()`.
   *
   * @returns {{x: number, y: number, angle: number, radius: number}}
   */
  TourbillonEngine.prototype.getHairspringStudPoint = function () {
    return {
      x: this.hairspringOuterRadius * Math.cos(this.outerAnchorAngle),
      y: this.hairspringOuterRadius * Math.sin(this.outerAnchorAngle),
      angle: this.outerAnchorAngle,
      radius: this.hairspringOuterRadius
    };
  };

  /**
   * Return an immutable snapshot of the current tourbillon geometry and kinematic state.
   *
   * @returns {Object}
   */
  TourbillonEngine.prototype.getState = function () {
    return {
      cx: this.cx,
      cy: this.cy,
      apertureRadius: this.apertureRadius,
      cageRadius: this.cageRadius,
      balanceRadius: this.balanceRadius,
      cageAngle: this.cageAngle,
      cageRpm: this.cageRpm,
      balanceAngle: this.balanceAngle,
      balanceNorm: this.balanceNorm,
      balanceAmplitudeRad: this.maxAmplitude,
      balanceFreqHz: this.balanceFreqHz,
      escapeAngle: this.escapeAngle,
      escapeTeeth: this.escapeTeeth,
      palletAngle: this.palletAngle,
      beatIndex: this.beatIndex,
      // Additional cage-local geometry helpers for renderers
      escapeWheelRadius: this.escapeWheelRadius,
      escapeOffset: {
        x: this.escapeOffset.x,
        y: this.escapeOffset.y
      },
      palletPivotOffset: {
        x: this.palletPivotOffset.x,
        y: this.palletPivotOffset.y
      },
      outerAnchorAngle: this.outerAnchorAngle,
      hairspringInnerRadius: this.hairspringInnerRadius,
      hairspringOuterRadius: this.hairspringOuterRadius
    };
  };

  WatchApp.TourbillonEngine = TourbillonEngine;
})(typeof window !== 'undefined' ? window : globalThis);
