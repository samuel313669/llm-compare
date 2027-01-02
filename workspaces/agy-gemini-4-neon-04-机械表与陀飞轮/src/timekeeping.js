/**
 * Luxury Mechanical Watch Simulator — Horological Timekeeping Engine
 *
 * Pure vanilla JS (IIFE) attaching `TimekeepingEngine` onto `window.WatchApp`.
 * Features:
 * - Real-time system clock (`Date.now()`) and 60x continuous demo mode
 * - Exact continuous hour, minute, and continuous second hand angles in [0, 2*PI)
 * - Authentic 8Hz (28,800 vph, 480 beats/min) high-beat mechanical sweeping seconds
 *   with smooth zero-overshoot cubic impulse easing in realtime mode
 * - Real calendar date tracking with 2-minute pre-midnight calendar-disc roll progress
 * - 72-hour mainspring power reserve simulation with tactile exponential crown winding
 */
(function (global) {
  'use strict';

  var WatchApp = (global.WatchApp = global.WatchApp || {});

  var TWO_PI = Math.PI * 2;
  var DEFAULT_BEAT_FREQ_HZ = 8; // 28,800 vph
  var DEFAULT_DEMO_SPEED = 60;
  var DEFAULT_MAX_POWER_RESERVE_HOURS = 72;
  var DEFAULT_INITIAL_POWER_RESERVE = 0.78; // ~56.16 hours
  var DEFAULT_MIN_POWER_RESERVE = 0.02;
  var DEFAULT_WIND_AMOUNT = 0.14;
  var MAX_FRAME_DT_MS = 100; // Clamp background-tab spikes cleanly

  // Mechanical escapement impulse parameters:
  // First 42% of each 125ms beat (52.5ms) executes a crisp ease-out-cubic impulse;
  // remaining 58% settles cleanly onto the next 1/8-second detent with zero overshoot.
  var IMPULSE_DUTY_RATIO = 0.42;

  // Mainspring crown-winding exponential smoothing (~98.7% settled in 0.35s)
  var WIND_TIME_CONSTANT_SEC = 0.08;
  var WIND_SNAP_EPSILON = 5e-4;

  // Pre-midnight calendar disc creep window: 23:58:00 to 00:00:00 (120s)
  var SECONDS_PER_DAY = 86400;
  var DATE_ROLL_WINDOW_SEC = 120;
  var DATE_ROLL_START_SEC = SECONDS_PER_DAY - DATE_ROLL_WINDOW_SEC; // 86280

  /**
   * Wrap an angle in radians strictly into [0, 2*PI) without -0.
   * @param {number} rad
   * @returns {number}
   */
  function normalizeAngle(rad) {
    var wrapped = rad % TWO_PI;
    if (wrapped < 0) {
      wrapped += TWO_PI;
    }
    if (wrapped >= TWO_PI || wrapped === 0) {
      return 0;
    }
    return wrapped;
  }

  /**
   * Clamp a numeric value into [min, max].
   * @param {number} value
   * @param {number} min
   * @param {number} max
   * @returns {number}
   */
  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  /**
   * High-beat mechanical impulse easing curve for a single 125ms escapement beat.
   * Maps beatFrac in [0, 1) -> [0, 1] using ease-out-cubic over the first 42%
   * of the beat, then locks onto 1.0 (next 1/8s detent) with zero overshoot.
   *
   * @param {number} beatFrac Fractional progress within current beat [0, 1)
   * @returns {number} Normalized step progress [0, 1]
   */
  function mechanicalImpulseEase(beatFrac) {
    if (beatFrac <= 0) return 0;
    if (beatFrac >= IMPULSE_DUTY_RATIO) return 1;
    var u = beatFrac / IMPULSE_DUTY_RATIO;
    var inv = 1 - u;
    return 1 - inv * inv * inv;
  }

  /**
   * Default monotonic performance timestamp provider.
   * @returns {number}
   */
  function defaultPerfNow() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  /**
   * Horological timekeeping engine driving watch hands, date disc, and power reserve.
   * @class
   */
  class TimekeepingEngine {
    /**
     * @param {Object} [options]
     * @param {'realtime'|'demo'} [options.mode='realtime']
     * @param {number} [options.maxPowerReserveHours=72]
     * @param {number} [options.initialPowerReserve=0.78]
     * @param {boolean} [options.allowZeroReserve=false]
     * @param {number} [options.minPowerReserve]
     * @param {number} [options.beatFrequencyHz=8]
     * @param {number} [options.demoSpeedMultiplier=60]
     * @param {number} [options.initialSimTimeMs]
     * @param {function(): number} [options.nowProvider]
     * @param {function(): number} [options.perfNowProvider]
     */
    constructor(options) {
      var opts = options || {};

      this._nowProvider = typeof opts.nowProvider === 'function' ? opts.nowProvider : Date.now;
      this._perfNowProvider =
        typeof opts.perfNowProvider === 'function' ? opts.perfNowProvider : defaultPerfNow;

      this._beatFrequencyHz =
        typeof opts.beatFrequencyHz === 'number' && opts.beatFrequencyHz > 0
          ? opts.beatFrequencyHz
          : DEFAULT_BEAT_FREQ_HZ;
      this._demoSpeedMultiplier =
        typeof opts.demoSpeedMultiplier === 'number' && opts.demoSpeedMultiplier > 0
          ? opts.demoSpeedMultiplier
          : DEFAULT_DEMO_SPEED;
      this._maxPowerReserveHours =
        typeof opts.maxPowerReserveHours === 'number' && opts.maxPowerReserveHours > 0
          ? opts.maxPowerReserveHours
          : DEFAULT_MAX_POWER_RESERVE_HOURS;

      this._allowZeroReserve = Boolean(opts.allowZeroReserve);
      if (this._allowZeroReserve) {
        this._minPowerReserve = 0;
      } else if (typeof opts.minPowerReserve === 'number' && Number.isFinite(opts.minPowerReserve)) {
        this._minPowerReserve = clamp(opts.minPowerReserve, 0, 1);
      } else {
        this._minPowerReserve = DEFAULT_MIN_POWER_RESERVE;
      }

      var initReserve =
        typeof opts.initialPowerReserve === 'number' && Number.isFinite(opts.initialPowerReserve)
          ? opts.initialPowerReserve
          : DEFAULT_INITIAL_POWER_RESERVE;
      this._powerReserve = clamp(initReserve, 0, 1);
      this._targetPowerReserve = this._powerReserve;
      this._isWinding = false;

      var initialMode = opts.mode === 'demo' ? 'demo' : 'realtime';
      this._mode = initialMode;
      this._speedMultiplier = initialMode === 'demo' ? this._demoSpeedMultiplier : 1;

      if (typeof opts.initialSimTimeMs === 'number' && Number.isFinite(opts.initialSimTimeMs)) {
        this._simTimeMs = opts.initialSimTimeMs;
        this._manualClock = true;
      } else {
        this._simTimeMs = this._nowProvider();
        this._manualClock = false;
      }

      this._lastPerfMs = null;
      this._elapsedSimSeconds = 0;
      this._dtSimSeconds = 0;
      this._snapshot = this._buildSnapshot();
    }

    /**
     * Switch timekeeping mode between `'realtime'` (1x system clock) and `'demo'` (60x).
     * Switching to `'realtime'` snaps cleanly to the live system clock (`Date.now()`).
     * Switching to `'demo'` advances smoothly at 60x from the switch instant.
     *
     * @param {'realtime'|'demo'} mode
     * @returns {Object} Latest timekeeping snapshot
     */
    setMode(mode) {
      if (mode !== 'realtime' && mode !== 'demo') {
        throw new RangeError(
          'Invalid TimekeepingEngine mode "' + String(mode) + '". Expected "realtime" or "demo".'
        );
      }

      if (mode === 'realtime') {
        this._mode = 'realtime';
        this._speedMultiplier = 1;
        this._manualClock = false;
        this._simTimeMs = this._nowProvider();
      } else {
        if (this._mode === 'realtime' && !this._manualClock) {
          // Capture exact live wall-clock switch point before accelerating
          this._simTimeMs = this._nowProvider();
        }
        this._mode = 'demo';
        this._speedMultiplier = this._demoSpeedMultiplier;
      }

      this._dtSimSeconds = 0;
      this._snapshot = this._buildSnapshot();
      return this.getSnapshot();
    }

    /**
     * Return the active timekeeping mode (`'realtime'` or `'demo'`).
     * @returns {'realtime'|'demo'}
     */
    getMode() {
      return this._mode;
    }

    /**
     * Tactile mainspring winding via the crown.
     * Smoothly eases power reserve upward toward `min(1.0, target + amount)` over ~0.35s.
     *
     * @param {number} [amount=0.14] Fractional reserve increment in (0, 1]
     * @returns {Object} Latest timekeeping snapshot
     */
    wind(amount) {
      var delta =
        typeof amount === 'number' && Number.isFinite(amount) ? amount : DEFAULT_WIND_AMOUNT;
      if (delta <= 0) {
        return this.getSnapshot();
      }

      var baseTarget = Math.max(this._powerReserve, this._targetPowerReserve);
      this._targetPowerReserve = clamp(baseTarget + delta, 0, 1);
      this._isWinding = this._targetPowerReserve - this._powerReserve > WIND_SNAP_EPSILON;
      if (!this._isWinding) {
        this._powerReserve = this._targetPowerReserve;
      }

      this._snapshot = this._buildSnapshot();
      return this.getSnapshot();
    }

    /**
     * Deterministically set mainspring power reserve (primarily for unit testing).
     * Cancels any in-progress winding animation.
     *
     * @param {number} value Normalized reserve in [0, 1]
     * @returns {Object} Latest timekeeping snapshot
     */
    setPowerReserve(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new TypeError('setPowerReserve expects a finite number in [0, 1].');
      }
      var clamped = clamp(value, 0, 1);
      this._powerReserve = clamped;
      this._targetPowerReserve = clamped;
      this._isWinding = false;
      this._snapshot = this._buildSnapshot();
      return this.getSnapshot();
    }

    /**
     * Deterministically set simulated Unix timestamp in milliseconds (primarily for unit testing).
     * Subsequent `update()` calls advance smoothly from this timestamp until `setMode('realtime')`
     * re-locks to the live system clock.
     *
     * @param {number} ms Unix timestamp in milliseconds
     * @returns {Object} Latest timekeeping snapshot
     */
    setSimTimeMs(ms) {
      if (typeof ms !== 'number' || !Number.isFinite(ms)) {
        throw new TypeError('setSimTimeMs expects a finite timestamp in milliseconds.');
      }
      this._simTimeMs = ms;
      this._manualClock = true;
      this._lastPerfMs = null;
      this._dtSimSeconds = 0;
      this._snapshot = this._buildSnapshot();
      return this.getSnapshot();
    }

    /**
     * Advance timekeeping, power reserve depletion, and crown winding animation.
     *
     * @param {number} [nowPerfMs] High-resolution monotonic timestamp in ms (e.g. rAF callback arg)
     * @returns {Object} Freshly computed horological snapshot
     */
    update(nowPerfMs) {
      var perfMs =
        typeof nowPerfMs === 'number' && Number.isFinite(nowPerfMs)
          ? nowPerfMs
          : this._perfNowProvider();

      var dtRealMs = 0;
      if (this._lastPerfMs !== null) {
        var rawDt = perfMs - this._lastPerfMs;
        dtRealMs = rawDt > 0 ? Math.min(rawDt, MAX_FRAME_DT_MS) : 0;
      }
      this._lastPerfMs = perfMs;

      var dtRealSec = dtRealMs / 1000;
      var dtSimMs = dtRealMs * this._speedMultiplier;
      var dtSimSec = dtSimMs / 1000;

      if (this._mode === 'realtime' && !this._manualClock) {
        this._simTimeMs = this._nowProvider();
      } else {
        this._simTimeMs += dtSimMs;
      }

      this._dtSimSeconds = dtSimSec;
      this._elapsedSimSeconds += dtSimSec;

      // 1. Linear mainspring depletion with simulated time
      if (dtSimSec > 0) {
        var depletion = dtSimSec / (this._maxPowerReserveHours * 3600);
        // Preserve any explicit sub-floor reserve set via setPowerReserve()
        var reserveFloor = Math.min(this._minPowerReserve, this._powerReserve);
        this._powerReserve = Math.max(reserveFloor, this._powerReserve - depletion);
        var targetFloor = Math.min(this._minPowerReserve, this._targetPowerReserve);
        this._targetPowerReserve = Math.max(targetFloor, this._targetPowerReserve - depletion);
      }

      // 2. Smooth exponential crown winding easing (~0.35s settle in real time)
      var gap = this._targetPowerReserve - this._powerReserve;
      if (gap > WIND_SNAP_EPSILON) {
        if (dtRealSec > 0) {
          var alpha = 1 - Math.exp(-dtRealSec / WIND_TIME_CONSTANT_SEC);
          this._powerReserve = Math.min(this._targetPowerReserve, this._powerReserve + gap * alpha);
        }
        var remainingGap = this._targetPowerReserve - this._powerReserve;
        if (remainingGap <= WIND_SNAP_EPSILON) {
          this._powerReserve = this._targetPowerReserve;
          this._isWinding = false;
        } else {
          this._isWinding = true;
        }
      } else {
        if (gap > 0) {
          this._powerReserve = this._targetPowerReserve;
        }
        this._isWinding = false;
      }

      this._snapshot = this._buildSnapshot();
      return this.getSnapshot();
    }

    /**
     * Return a shallow copy of the latest computed horological snapshot.
     * @returns {Object}
     */
    getSnapshot() {
      return Object.assign({}, this._snapshot);
    }

    /**
     * Compute all horological fields from current internal state.
     * @private
     * @returns {Object}
     */
    _buildSnapshot() {
      var simTimeMs = this._simTimeMs;
      var floorMs = Math.floor(simTimeMs);
      var fracMs = simTimeMs - floorMs;
      if (fracMs < 0 || fracMs >= 1) {
        fracMs = 0;
      }

      var date = new Date(floorMs);
      var year = date.getFullYear();
      var month = date.getMonth() + 1; // 1..12
      var dayOfMonth = date.getDate(); // 1..31
      var weekday = date.getDay(); // 0..6 (Sun..Sat)

      var hours24 = date.getHours(); // 0..23
      var hours12 = hours24 % 12; // 0..11
      var minutes = date.getMinutes(); // 0..59
      var seconds = date.getSeconds(); // 0..59
      var milliseconds = date.getMilliseconds() + fracMs; // [0, 1000)
      var continuousSeconds = seconds + milliseconds / 1000; // [0, 60)

      // Exact continuous hand angles in radians [0, 2*PI), 0 = 12 o'clock top, clockwise
      var hourAngle = normalizeAngle(
        ((hours12 + minutes / 60 + seconds / 3600 + milliseconds / 3600000) / 12) * TWO_PI
      );
      var minuteAngle = normalizeAngle(
        ((minutes + seconds / 60 + milliseconds / 60000) / 60) * TWO_PI
      );
      var secondAngleContinuous = normalizeAngle((continuousSeconds / 60) * TWO_PI);

      // Authentic 8Hz (28,800 vph, 480 beats/min) mechanical escapement beat computation
      var beatFreq = this._beatFrequencyHz;
      var beatsPerMinute = 60 * beatFreq;
      var totalBeats = continuousSeconds * beatFreq;
      if (totalBeats >= beatsPerMinute) {
        totalBeats = 0;
      }
      var beatIndex = Math.floor(totalBeats);
      var beatFrac = totalBeats - beatIndex;

      var secondAngle;
      if (this._mode === 'demo') {
        // Pure smooth sweep in 60x demo mode to avoid temporal aliasing
        secondAngle = secondAngleContinuous;
      } else {
        var easedBeats = beatIndex + mechanicalImpulseEase(beatFrac);
        secondAngle = normalizeAngle((easedBeats / beatsPerMinute) * TWO_PI);
      }

      // Subtle pre-midnight calendar disc creep during 23:58:00..00:00:00
      var secondsOfDay = hours24 * 3600 + minutes * 60 + continuousSeconds;
      var dateRollProgress = 0;
      if (secondsOfDay >= DATE_ROLL_START_SEC) {
        dateRollProgress = clamp((secondsOfDay - DATE_ROLL_START_SEC) / DATE_ROLL_WINDOW_SEC, 0, 1);
      }

      var powerReserve = this._powerReserve;
      var powerReserveHours = powerReserve * this._maxPowerReserveHours;

      return {
        simTimeMs: simTimeMs,
        year: year,
        month: month,
        dayOfMonth: dayOfMonth,
        weekday: weekday,
        hours24: hours24,
        hours12: hours12,
        minutes: minutes,
        seconds: seconds,
        milliseconds: milliseconds,
        continuousSeconds: continuousSeconds,
        hourAngle: hourAngle,
        minuteAngle: minuteAngle,
        secondAngle: secondAngle,
        secondAngleContinuous: secondAngleContinuous,
        beatIndex: beatIndex,
        beatFrac: beatFrac,
        beatFrequencyHz: beatFreq,
        dateRollProgress: dateRollProgress,
        mode: this._mode,
        speedMultiplier: this._speedMultiplier,
        powerReserve: powerReserve,
        powerReserveHours: powerReserveHours,
        maxPowerReserveHours: this._maxPowerReserveHours,
        elapsedSimSeconds: this._elapsedSimSeconds,
        dtSimSeconds: this._dtSimSeconds,
        isWinding: this._isWinding
      };
    }
  }

  TimekeepingEngine.mechanicalImpulseEase = mechanicalImpulseEase;
  TimekeepingEngine.DEFAULTS = Object.freeze({
    beatFrequencyHz: DEFAULT_BEAT_FREQ_HZ,
    demoSpeedMultiplier: DEFAULT_DEMO_SPEED,
    maxPowerReserveHours: DEFAULT_MAX_POWER_RESERVE_HOURS,
    initialPowerReserve: DEFAULT_INITIAL_POWER_RESERVE,
    minPowerReserve: DEFAULT_MIN_POWER_RESERVE,
    windAmount: DEFAULT_WIND_AMOUNT,
    impulseDutyRatio: IMPULSE_DUTY_RATIO,
    maxFrameDtMs: MAX_FRAME_DT_MS
  });

  WatchApp.TimekeepingEngine = TimekeepingEngine;
})(typeof window !== 'undefined' ? window : globalThis);
