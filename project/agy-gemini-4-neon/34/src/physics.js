import { GRAVITY, SECTION_META } from './track.js';
import { clamp01, smoothstep01 } from './terrain.js';

export const CAR_COUNT = 4;      // 1 lead car + 3 trailing connected cars
export const CAR_SPACING = 3.15; // Arc-length spacing between consecutive car centers (m)

function physClamp(value, minVal, maxVal) {
  return Math.max(minVal, Math.min(maxVal, value));
}

function physWrapS(s, totalLength) {
  return ((s % totalLength) + totalLength) % totalLength;
}

function physForwardDist(fromS, toS, totalLength) {
  return (((toS - fromS) % totalLength) + totalLength) % totalLength;
}

/**
 * 1D arc-length roller coaster train physics solver with:
 * - Connected 4-car slope averaging across the closed track loop
 * - Constant-speed chain lift & dramatic high-altitude sunset crest hover
 * - Free-gravity mechanical energy conservation with air drag & rolling resistance
 * - Smooth eddy-current magnetic trim braking back to station entry speed
 * - Real-time front-row rider G-force decomposition (normal, lateral, longitudinal)
 * - Dynamic first-person FOV & speed/G-force camera vibration telemetry
 */
export class CoasterPhysics {
  constructor(track, options = {}) {
    this.track = track;

    this.vLift = options.vLift ?? 6.2;          // Chain lift & station speed (m/s, ~22.3 km/h)
    this.vHover = options.vHover ?? 4.2;        // High-altitude crest hover speed (m/s, ~15.1 km/h)
    this.cDrag = options.cDrag ?? 0.00020;      // Aerodynamic drag coefficient (1/m)
    this.muRoll = options.muRoll ?? 0.0036;     // Wheel-rail rolling resistance coefficient
    this.minSpeed = options.minSpeed ?? 4.0;    // Anti-stall safety speed floor (m/s)
    this.maxSubDt = options.maxSubDt ?? 1 / 180;

    // Precompute closed-loop regime anchor arc lengths
    const L = track.totalLength;
    this._stationStartS = track.ranges.station ? track.ranges.station.startS : 0;
    this._summitS = track.summitS;
    this._hoverTargetS = physWrapS(this._summitS + 4.0, L);
    this._releaseS = physWrapS(this._summitS + 5.0, L);
    this._hoverWindowLen = 32.0;
    this._brakeZoneLen = 65.0;

    // Ascent span from station start to gravity release right past summit
    const stationToRelease = physForwardDist(this._stationStartS, this._releaseS, L);
    const liftRange = track.ranges.lift;
    const liftSpan = liftRange ? Math.max(0, liftRange.endS - liftRange.startS) : 130.0;
    this._ascentSpan = Math.max(stationToRelease + 2.0, liftSpan + 55.0);

    // Initial position near station departure heading into the chain lift
    const initialS = options.startS ?? (this._stationStartS + 14.0);
    this.s = physWrapS(initialS, L);
    this.speed = options.initialSpeed ?? this.vLift;
    this.lapCount = 0;
    this.totalDistance = 0;
    this.chainDistanceAccum = 0;

    // Active regime & acceleration state
    this.isOnChainLift = false;
    this.isBraking = false;
    this.isHovering = false;
    this.lastTangentialAcc = 0;

    // Rider G-force & mechanical energy state
    this.gNormal = 1.0;
    this.smoothedGNormal = 1.0;
    this.gLateral = 0.0;
    this.gLongitudinal = 0.0;
    this.energyHeight = 0;

    // Session peak telemetry
    this.maxSpeedKmh = 0;
    this.peakPositiveG = -Infinity;
    this.minG = Infinity;

    // First-person camera immersion outputs
    this.targetFov = 72.0;
    this.shakeIntensity = 0.0;

    // Preallocate 4 car track sample structures (reused every substep with zero GC churn)
    this.cars = new Array(CAR_COUNT);
    for (let k = 0; k < CAR_COUNT; k++) {
      this.cars[k] = track.sampleAtS(this.s - k * CAR_SPACING);
    }

    // Compute exact initial kinematics, G-forces, and immersion state immediately
    this._updateKinematics(0);
  }

  /**
   * Samples all 4 coupled cars along the track arc length into preallocated objects.
   */
  _sampleCars() {
    for (let k = 0; k < CAR_COUNT; k++) {
      this.track.sampleAtS(this.s - k * CAR_SPACING, this.cars[k]);
    }
  }

  /**
   * Evaluates the active physics regime and tangential acceleration for the current
   * sampled 4-car train configuration.
   */
  _evaluateRegimeAndAcc() {
    const L = this.track.totalLength;
    const lead = this.cars[0];
    const secId = lead.sectionId;
    const v = this.speed;

    // Effective 4-car center-of-mass slope along track
    let avgTangentY = 0.0;
    for (let k = 0; k < CAR_COUNT; k++) {
      avgTangentY += this.cars[k].tangent.y;
    }
    avgTangentY /= CAR_COUNT;

    const normalG = (v * v * lead.dTds.dot(lead.normal) + GRAVITY * lead.normal.y) / GRAVITY;

    // Regime (a): Station dispatch, Chain Lift Hill & High-Altitude Crest Hover
    const distToRelease = physForwardDist(this.s, this._releaseS, L);
    const inAscentSection = secId === 'station' || secId === 'lift' || secId === 'crest';
    const inLiftOrHover = inAscentSection && distToRelease > 0.0 && distToRelease <= this._ascentSpan;

    // Regime (c): Eddy-current Magnetic Brake Run approaching station
    const distToStation = physForwardDist(this.s, this._stationStartS, L);
    const inBrakeZone =
      secId === 'brake_run' && distToStation > 0.0 && distToStation <= this._brakeZoneLen;

    let isOnChainLift = false;
    let isHovering = false;
    let isBraking = false;
    let aTangential = 0.0;

    if (inLiftOrHover) {
      isOnChainLift = secId === 'lift';

      // Smooth slowdown within 32m before (summitS + 4.0) down to vHover = 4.2 m/s,
      // holding vHover across the 1m sunset overlook lip until release at (summitS + 5.0).
      const hoverTriggerSpan = this._hoverWindowLen + 1.0;
      if (secId === 'crest' && distToRelease <= hoverTriggerSpan) {
        isHovering = true;
        const remHoverDist = Math.max(0.0, distToRelease - 1.0);
        const blend = smoothstep01(remHoverDist / this._hoverWindowLen);
        const targetSpeed = this.vHover + (this.vLift - this.vHover) * blend;
        aTangential = physClamp((targetSpeed - v) * 4.5, -4.5, 3.5);
      } else {
        aTangential = physClamp((this.vLift - v) * 4.5, -4.5, 4.5);
      }
    } else if (inBrakeZone) {
      isBraking = true;
      const stopMargin = 3.0;
      const remBrakeDist = Math.max(0.0, distToStation - stopMargin);

      if (remBrakeDist <= 0.0 || v <= this.vLift) {
        aTangential = physClamp((this.vLift - v) * 4.0, -7.2, 3.0);
      } else {
        // Kinematic deceleration profile to reach vLift cleanly before station entry
        const aReq = -(v * v - this.vLift * this.vLift) / (2.0 * remBrakeDist);
        const aFree =
          -GRAVITY * avgTangentY -
          this.cDrag * v * v -
          this.muRoll * GRAVITY * Math.max(0.2, normalG);
        const aBrake = physClamp(aReq * 1.08, -7.2, -0.4);
        const entryBlend = smoothstep01((this._brakeZoneLen - distToStation) / 8.0);
        aTangential = aFree + (aBrake - aFree) * entryBlend;
      }
    } else {
      // Regime (b): Free Gravity Conservation of Energy with mild drag & rolling friction
      aTangential =
        -GRAVITY * avgTangentY -
        this.cDrag * v * v -
        this.muRoll * GRAVITY * Math.max(0.2, normalG);
    }

    return { aTangential, isOnChainLift, isHovering, isBraking, normalG };
  }

  /**
   * Advances physics simulation by `dt` seconds using fixed-ceiling substeps
   * for accurate mechanical energy conservation and smooth G-force transitions.
   */
  step(dt) {
    const clampedDt = physClamp(Number.isFinite(dt) ? dt : 0, 0.0, 0.08);
    if (clampedDt <= 0.0) {
      this._updateKinematics(0);
      return;
    }

    const L = this.track.totalLength;
    const subSteps = Math.max(1, Math.ceil(clampedDt / this.maxSubDt));
    const subDt = clampedDt / subSteps;

    for (let stepIdx = 0; stepIdx < subSteps; stepIdx++) {
      this._sampleCars();
      const { aTangential, isOnChainLift } = this._evaluateRegimeAndAcc();

      const vPrev = this.speed;
      const vNext = Math.max(this.minSpeed, vPrev + aTangential * subDt);
      const dsStep = 0.5 * (vPrev + vNext) * subDt;

      this.speed = vNext;
      this.lastTangentialAcc = (vNext - vPrev) / subDt;
      this.totalDistance += dsStep;

      if (isOnChainLift) {
        this.chainDistanceAccum += dsStep;
      }

      let nextS = this.s + dsStep;
      if (nextS >= L) {
        const lapsWrapped = Math.floor(nextS / L);
        this.lapCount += lapsWrapped;
        nextS -= lapsWrapped * L;
      }
      this.s = nextS;
    }

    this._updateKinematics(clampedDt);
  }

  /**
   * Teleports the train cleanly to arc-length `s` (wrapping seamlessly on the closed loop),
   * sets speed from `overrideSpeed` or `track.refSpeed`, and refreshes all cars & telemetry immediately.
   */
  setPositionS(s, overrideSpeed = null) {
    const L = this.track.totalLength;
    this.s = physWrapS(s, L);

    const idx = Math.floor(this.s / this.track.ds) % this.track.N;
    const fallbackSpeed =
      this.track.refSpeed && Number.isFinite(this.track.refSpeed[idx])
        ? this.track.refSpeed[idx]
        : this.vLift;
    this.speed = overrideSpeed ?? fallbackSpeed;

    this._updateKinematics(0);
  }

  /**
   * Synchronizes all 4 car frames, regime flags, rider G-forces, energy height,
   * session peaks, and first-person immersion outputs at the current `(this.s, this.speed)`.
   */
  _updateKinematics(dt) {
    this._sampleCars();
    const regime = this._evaluateRegimeAndAcc();

    this.isOnChainLift = regime.isOnChainLift;
    this.isHovering = regime.isHovering;
    this.isBraking = regime.isBraking;
    if (dt <= 0) {
      this.lastTangentialAcc = regime.aTangential;
    }

    const lead = this.cars[0];
    const v = this.speed;
    const v2 = v * v;

    // Exact front-row rider G-forces in local track orthonormal frame (Normal, Right, Tangent)
    this.gNormal = (v2 * lead.dTds.dot(lead.normal) + GRAVITY * lead.normal.y) / GRAVITY;
    this.gLateral = (v2 * lead.dTds.dot(lead.right) + GRAVITY * lead.right.y) / GRAVITY;
    this.gLongitudinal = this.lastTangentialAcc / GRAVITY;

    if (dt > 0) {
      const alpha = 1.0 - Math.exp(-dt / 0.055);
      this.smoothedGNormal += (this.gNormal - this.smoothedGNormal) * alpha;
    } else {
      this.smoothedGNormal = this.gNormal;
    }

    // Explicit mechanical energy height H = y + v^2 / (2g)
    this.energyHeight = lead.pos.y + v2 / (2.0 * GRAVITY);

    // Session peak tracking
    const speedKmh = v * 3.6;
    if (speedKmh > this.maxSpeedKmh) this.maxSpeedKmh = speedKmh;
    if (this.gNormal > this.peakPositiveG) this.peakPositiveG = this.gNormal;
    if (this.gNormal < this.minG) this.minG = this.gNormal;

    // Dynamic FOV mapping: 22 km/h -> 72 deg smoothly up to 122 km/h -> 92 deg
    this.targetFov = 72.0 + 20.0 * smoothstep01((speedKmh - 22.0) / 100.0);

    // Rail rumble / micro-shake intensity in [0, 1]
    if (lead.sectionId === 'station') {
      this.shakeIntensity = 0.0;
    } else if (this.isOnChainLift) {
      this.shakeIntensity = 0.08;
    } else {
      const speedRatio = v / 34.0;
      const rawShake = speedRatio * speedRatio * (0.5 + 0.3 * Math.abs(this.gNormal - 1.0));
      this.shakeIntensity = clamp01(rawShake);
    }
  }

  /**
   * Returns a snapshot of live coaster physics, G-force, section, and immersion telemetry.
   */
  getTelemetry() {
    const lead = this.cars[0];
    const secMeta = lead.section || SECTION_META[lead.sectionId] || SECTION_META.station;
    const speedKmh = this.speed * 3.6;

    return {
      s: this.s,
      speedMs: this.speed,
      speedKmh,
      altitudeM: lead.pos.y,
      gNormal: this.gNormal,
      smoothedGNormal: this.smoothedGNormal,
      gLateral: this.gLateral,
      gLongitudinal: this.gLongitudinal,
      pitchDeg: lead.pitchDeg,
      bankDeg: lead.bankDeg,
      sectionId: lead.sectionId,
      sectionName: secMeta.name,
      sectionEn: secMeta.en,
      sectionColor: secMeta.color,
      isOnChainLift: this.isOnChainLift,
      isBraking: this.isBraking,
      isHovering: this.isHovering,
      lapCount: this.lapCount,
      maxSpeedKmh: this.maxSpeedKmh,
      peakPositiveG: this.peakPositiveG,
      minG: this.minG,
      targetFov: this.targetFov,
      shakeIntensity: this.shakeIntensity,
      energyHeight: this.energyHeight,
    };
  }
}
