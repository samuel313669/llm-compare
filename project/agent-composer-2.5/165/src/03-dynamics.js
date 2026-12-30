(function () {
  "use strict";
  const { G, vSub, vLen, vDot, clamp, lerp, DEG } = window.BM;
  const { BODY_MASS, MUSCLES, EXERCISES, px, m } = window.BMAnthro;

  function totalMass(loadKg, exercise) {
    const bw = BODY_MASS;
    const extra = exercise === "run" ? loadKg * EXERCISES.run.bwFactor : loadKg;
    return bw + extra;
  }

  function comUpper(joints, bar, fraction) {
    const sh = joints.shoulder;
    const hip = joints.hip;
    const l5 = joints.l5;
    const cx = lerp(hip.x, sh.x, 0.55);
    const cy = lerp(hip.y, sh.y, 0.45);
    const bx = bar.x;
    const by = bar.y;
    const f = fraction || 0.62;
    return {
      x: cx * (1 - f) + bx * f,
      y: cy * (1 - f) + by * f,
    };
  }

  function cop(joints, exercise, flight) {
    if (flight || exercise === "bench") {
      return {
        x: (joints.toe.x + joints.heel.x) / 2,
        y: joints.ankle.y,
      };
    }
    return {
      x: joints.ankle.x + px(0.02),
      y: joints.ankle.y,
    };
  }

  function solveDynamics(pose, params, exercise, phase, phaseVel) {
    const j = pose.joints;
    const load = params.load;
    const M = totalMass(load, exercise);
    const W = M * G;
    const flight = pose.flight && exercise === "run";

    const vcom = comUpper(j, pose.bar, exercise === "deadlift" ? 0.72 : 0.58);
    const copPt = cop(j, exercise, flight);

    const rH = { x: vcom.x - j.hip.x, y: vcom.y - j.hip.y };
    const rK = { x: vcom.x - j.knee.x, y: vcom.y - j.knee.y };
    const rA = { x: vcom.x - copPt.x, y: vcom.y - copPt.y };

    const armH = Math.abs(rH.x);
    const armK = Math.abs(rK.x);
    const armA = Math.abs(rA.x);

    const accel = phaseVel * 3.2 + (exercise === "run" ? 2.5 : 1.2);
    const vertFactor = flight ? 0.25 : 1 + 0.35 * Math.sin(phase * Math.PI * 2);
    const grfY = flight ? M * G * 0.35 : W * vertFactor + M * accel * 0.4;
    const grfX = flight ? M * 0.15 : (params.torsoLean * DEG * W * 0.35 + (params.compare === "compensated" ? 0.18 * W : 0));

    const tauH = armH * grfY * 0.001 * (exercise === "bench" ? 0.4 : 1);
    const tauK = armK * grfY * 0.001 * (params.kneeTravel > 8 ? 1.15 : 1);
    const tauA = armA * grfY * 0.0008;

    const trunkLean = params.torsoLean + (params.compare === "compensated" ? 22 : 0);
    const flex = trunkLean * DEG;
    const upperW = (BODY_MASS * 0.55 + load) * G;
    const shear = upperW * Math.sin(flex) * 1.15;
    const compressCore = upperW * (0.72 + 0.62 * Math.sin(flex));
    const erector = upperW * 0.14 + shear * 0.95 + Math.abs(params.torsoLean) * 12;
    const lumbarCompression = compressCore + erector;
    const lumbarShear = shear;

    let risk = "safe";
    if (lumbarCompression > 5500 || lumbarShear > 1800) risk = "danger";
    else if (lumbarCompression > 4200 || lumbarShear > 1200) risk = "caution";

    const bwMult = grfY / (BODY_MASS * G);

    const muscles = {};
    const quadTorque = tauK * (params.kneeTravel > 5 ? 1.1 : 1);
    const hipTorque = tauH * (params.stance / 100 > 1.15 ? 0.92 : 1);
    muscles.quad = clamp((Math.abs(quadTorque) / 280) * 100, 0, 100);
    muscles.ham = clamp((Math.abs(hipTorque) * 0.65 / 220) * 100, 0, 100);
    muscles.glute = clamp((Math.abs(hipTorque) * 0.85 / 260) * 100, 0, 100);
    muscles.erector = clamp((Math.abs(erector) / 1200) * 100, 0, 100);
    muscles.pec = clamp((exercise === "bench" ? Math.abs(tauH) * 4 / 200 : Math.abs(tauH) * 0.2 / 200) * 100, 0, 100);
    muscles.delt = clamp((exercise === "bench" ? Math.abs(tauH) * 2.5 / 150 : 0.15 * muscles.pec), 0, 100);
    muscles.calf = clamp((Math.abs(tauA) * 3 / 180) * 100, 0, 100);

    return {
      M,
      W,
      grf: { x: grfX, y: grfY, bw: bwMult },
      cop: copPt,
      com: vcom,
      momentArms: { hip: armH, knee: armK, ankle: armA },
      torques: {
        hip: tauH,
        knee: tauK,
        ankle: tauA,
        shoulder: exercise === "bench" ? tauH * 1.6 : tauH * 0.35,
        elbow: exercise === "bench" ? tauK * 1.2 : tauK * 0.15,
      },
      lumbar: { compression: lumbarCompression, shear: lumbarShear, risk },
      muscles,
      flight,
    };
  }

  function boundaryHint(params, exercise, dyn) {
    const hints = [];
    if (params.kneeTravel > 9 && exercise !== "bench")
      hints.push("膝前移过大：髌股骨关节应力升高。");
    if (params.torsoLean > 40 && exercise !== "bench")
      hints.push("躯干过度前倾：腰椎剪切力显著增加。");
    if (params.stance < 85 && exercise === "squat") hints.push("站距偏窄：髋外展力矩不足。");
    if (dyn.lumbar.risk === "danger") hints.push("L5/S1 处于高风险区，请纠正姿态。");
    return hints.join(" ");
  }

  window.BMDyn = { solveDynamics, totalMass, boundaryHint };
})();