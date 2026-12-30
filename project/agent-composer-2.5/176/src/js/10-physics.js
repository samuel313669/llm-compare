/* Sailing aerodynamics & hull dynamics */
(function () {
  const IN_IRONS_DEG = 35;
  const HULL_LEN = 18; // nominal LWL ft scale → max hull speed factor

  AOS.Physics = {
    /** Apparent wind: true wind velocity minus boat velocity through water */
    apparentWind(trueFromDeg, tws, boatHdgDeg, stw) {
      const tw = AOS.windVelFrom(trueFromDeg, tws);
      const bv = AOS.velFromHdg(boatHdgDeg, stw);
      const aw = AOS.vecSub(tw, bv);
      const spd = AOS.vecLen(aw);
      const dirFrom = AOS.normDeg(AOS.vecAngleDeg(aw) + 180);
      const twa = AOS.degDiff(trueFromDeg, boatHdgDeg);
      return { vx: aw.x, vy: aw.y, spd, dirFrom, twa };
    },

    sailCoeffs(twaDeg, sailArea) {
      const twa = Math.abs(AOS.degDiff(twaDeg, 0));
      const rad = AOS.degToRad(AOS.clamp(twa, 0, 180));
      const base = Math.sin(rad) * (1.2 - 0.35 * Math.cos(rad * 2));
      const lift = base * sailArea * 0.85;
      const drag = (0.35 + 0.65 * Math.sin(rad * 0.5) ** 2) * sailArea * 0.55;
      return { lift, drag };
    },

    hullSpeedKnots() {
      return 1.34 * Math.sqrt(HULL_LEN);
    },

    polarSpeed(twaDeg, tws, reef = 1) {
      const twa = Math.abs(AOS.degDiff(twaDeg, 0));
      if (twa < IN_IRONS_DEG) return 0;
      const hullMax = AOS.Physics.hullSpeedKnots() * reef;
      const twaR = AOS.degToRad(AOS.clamp(twa, 0, 180));
      const reach = Math.sin(twaR) ** 0.65 * (0.55 + 0.45 * Math.sin(twaR));
      const windFactor = Math.sqrt(AOS.clamp(tws, 0.5, 28) / 8);
      let spd = hullMax * reach * windFactor * reef;
      if (twa > 140) spd *= 0.88 + 0.12 * Math.cos(AOS.degToRad(twa - 140));
      return AOS.clamp(spd, 0, hullMax);
    },

    vmgAngles(tws, reef = 1) {
      let bestUp = { twa: 45, vmg: 0 };
      let bestDown = { twa: 150, vmg: 0 };
      for (let twa = IN_IRONS_DEG + 1; twa <= 90; twa += 1) {
        const bsp = AOS.Physics.polarSpeed(twa, tws, reef);
        const vmg = bsp * Math.cos(AOS.degToRad(twa));
        if (vmg > bestUp.vmg) bestUp = { twa, vmg };
      }
      for (let twa = 90; twa <= 180; twa += 1) {
        const bsp = AOS.Physics.polarSpeed(twa, tws, reef);
        const vmg = bsp * Math.cos(AOS.degToRad(180 - twa));
        if (vmg > bestDown.vmg) bestDown = { twa, vmg };
      }
      return { upwind: bestUp, downwind: bestDown };
    },

    /** One integration step — returns partial derivatives for state */
    step(state, ctrl, env, dt) {
      const {
        hdg,
        stw,
        heel,
        tackSide,
        luffing,
        rudder,
        mainArea,
        jibArea,
        sailAngle,
      } = state;
      const tws = env.trueWindSpd;
      const twd = env.trueWindDir;
      const sailArea = (mainArea + jibArea * 0.65) * ctrl.reef;
      const aw = AOS.Physics.apparentWind(twd, tws, hdg, stw);
      const twa = AOS.degDiff(twd, hdg);
      const absTwa = Math.abs(twa);
      const inIrons = absTwa < IN_IRONS_DEG;

      const { lift, drag } = AOS.Physics.sailCoeffs(twa, sailArea);
      const awAngle = AOS.degToRad(AOS.degDiff(aw.dirFrom, hdg));
      const drive = lift * Math.sin(awAngle) - drag * Math.cos(awAngle);
      const side = lift * Math.cos(awAngle) + drag * Math.sin(awAngle);

      let thrust = inIrons ? drive * 0.08 : drive * 0.12 * AOS.clamp(tws / 10, 0.4, 1.8);
      if (inIrons) thrust = Math.min(thrust, 0.15);

      const targetPolar = AOS.Physics.polarSpeed(absTwa, tws, ctrl.reef);
      const polarPull = (targetPolar - stw) * 0.35;

      const resist = 0.18 * stw * stw + 0.04 * stw;
      let dstw = (thrust + polarPull - resist) * dt;
      if (inIrons && stw > 0.3) dstw -= stw * 1.8 * dt;

      const heelTarget = AOS.clamp((side / (sailArea + 0.5)) * 28, 0, 42);
      const dheel = (heelTarget - heel) * 2.2 * dt;
      const heelWarn = heel > 32;

      const rudderEff = AOS.clamp(stw / 4, 0.15, 1) * (heelWarn ? 0.55 : 1);
      const turnRate = rudder * 14 * rudderEff * (1 + 0.25 * Math.sin(AOS.degToRad(twa))) * dt;

      const leeway = (side / (18 + stw * 2)) * (inIrons ? 1.4 : 0.35);
      const leewayHdg = hdg + (twa >= 0 ? 90 : -90);

      const newLuff = inIrons;
      let newTack = tackSide;
      if (Math.sign(twa) !== 0 && absTwa > IN_IRONS_DEG + 5) {
        newTack = twa > 0 ? 1 : -1;
      }

      return {
        dstw,
        dhdg: turnRate,
        dheel,
        leewaySpd: leeway * stw * 0.12,
        leewayHdg,
        inIrons,
        luffing: newLuff,
        tackSide: newTack,
        aw,
        twa,
        lift,
        drag,
        thrust,
        targetPolar,
        heelWarn,
        sailArea,
      };
    },
  };
})();