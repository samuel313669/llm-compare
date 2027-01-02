(function () {
  "use strict";
  const {
    clamp, lerp, smootherstep, polar, vAdd, vSub, vDist, DEG, ik2, wrap01,
  } = window.BM;
  const { SEG, ANKLE_H } = window.BMAnthro;

  const TRUNK = SEG.pelvis + SEG.lumbar + SEG.thorax;

  function depthSquat(phase) {
    if (phase < 0.40) return smootherstep(phase / 0.40);
    if (phase < 0.55) return 1;
    return 1 - smootherstep((phase - 0.55) / 0.45);
  }

  function depthDeadlift(phase) {
    if (phase < 0.42) return 1 - smootherstep(phase / 0.42);
    if (phase < 0.55) return 0;
    return smootherstep((phase - 0.55) / 0.45);
  }

  function depthBench(phase) {
    if (phase < 0.38) return smootherstep(phase / 0.38);
    if (phase < 0.50) return 1;
    return 1 - smootherstep((phase - 0.50) / 0.50);
  }

  function plantFoot(ankle) {
    return {
      heel: { x: ankle.x - SEG.heelBack, y: 0 },
      toe: { x: ankle.x + SEG.toeFront, y: 0 },
    };
  }

  function pitchedFoot(ankle, pitch) {
    const c = Math.cos(pitch);
    const s = Math.sin(pitch);
    return {
      heel: {
        x: ankle.x - SEG.heelBack * c,
        y: Math.max(0.012, ankle.y - 0.046 - SEG.heelBack * s),
      },
      toe: {
        x: ankle.x + SEG.toeFront * c,
        y: Math.max(0.012, ankle.y - 0.050 + SEG.toeFront * s),
      },
    };
  }

  function placeSpine(hip, trunkAng, leanFlex) {
    const pelvis = vAdd(hip, polar(SEG.pelvis, trunkAng - 0.08));
    const l5 = vAdd(hip, polar(SEG.pelvis, trunkAng));
    const lumbarAng = trunkAng + leanFlex;
    const t12 = vAdd(l5, polar(SEG.lumbar, lumbarAng));
    const thoraxAng = lumbarAng + 0.035;
    const shoulder = vAdd(t12, polar(SEG.thorax, thoraxAng));
    const neck = vAdd(shoulder, polar(SEG.neck, thoraxAng + 0.16));
    const head = vAdd(neck, polar(SEG.head * 0.72, thoraxAng + 0.20));
    return {
      pelvis: pelvis,
      l5: l5,
      t12: t12,
      shoulder: shoulder,
      neck: neck,
      head: head,
      thoraxAng: thoraxAng,
    };
  }

  function armToTarget(shoulder, target, bendSign) {
    const solved = ik2(shoulder, target, SEG.ua, SEG.fa, bendSign);
    return {
      elbow: solved.joint,
      wrist: solved.end,
      hand: vAdd(solved.end, polar(SEG.hand * 0.35, Math.atan2(solved.end.y - solved.joint.y, solved.end.x - solved.joint.x))),
    };
  }

  function hangArm(shoulder, ang) {
    const elbow = vAdd(shoulder, polar(SEG.ua, ang));
    const wrist = vAdd(elbow, polar(SEG.fa, ang - 0.04));
    const hand = vAdd(wrist, polar(SEG.hand * 0.7, ang - 0.02));
    return { elbow: elbow, wrist: wrist, hand: hand };
  }

  function legIk(ankle, hip, kneeForward) {
    const solved = ik2(ankle, hip, SEG.shank, SEG.thigh, kneeForward ? -1 : 1);
    const kneeA = solved.joint;
    const solvedB = ik2(ankle, hip, SEG.shank, SEG.thigh, kneeForward ? 1 : -1);
    const kneeB = solvedB.joint;
    const knee = kneeA.x >= kneeB.x ? kneeA : kneeB;
    const hipOut = vDist(knee, hip) > vDist(kneeA, hip) - 1e-6 && knee === kneeA ? solved.end : solvedB.end;
    return { knee: knee, hip: hipOut.x === hip.x && hipOut.y === hip.y ? hip : hip };
  }

  function solveLeg(ankle, hip, prefer) {
    const a = ik2(ankle, hip, SEG.shank, SEG.thigh, -1);
    const b = ik2(ankle, hip, SEG.shank, SEG.thigh, 1);
    let knee;
    if (prefer === "up") knee = a.joint.y >= b.joint.y ? a.joint : b.joint;
    else knee = a.joint.x >= b.joint.x ? a.joint : b.joint;
    return { knee: knee, hip: hip };
  }

  function squatArms(shoulder, bar) {
    return armToTarget(shoulder, { x: bar.x - 0.01, y: bar.y - 0.005 }, 1);
  }

  function buildSquat(params, phase) {
    const depth = depthSquat(phase);
    const compensated = params.compare === "compensated";
    const kneeCm = params.kneeTravel;
    const stance = params.stance / 100;
    let torsoDeg = params.torsoLean + (compensated ? 16 : 0);
    torsoDeg += depth * (compensated ? 10 : 3);

    const ankleDorsi = lerp(0.05, 0.22, depth) + (kneeCm / 100) * 1.55 * lerp(0.25, 1, depth);
    const kneeFlex = lerp(0.10, 1.88, depth) + (kneeCm / 100) * 0.35 * depth;
    const ankle = { x: 0.02 * (stance - 1), y: ANKLE_H };
    const shankAng = Math.PI / 2 - ankleDorsi;
    const knee = vAdd(ankle, polar(SEG.shank, shankAng));
    const thighAng = shankAng + kneeFlex;
    const hip = vAdd(knee, polar(SEG.thigh, thighAng));

    const trunkAng = Math.PI / 2 - torsoDeg * DEG;
    const leanFlex = compensated ? 0.22 + depth * 0.12 : 0.03;
    const spine = placeSpine(hip, trunkAng, leanFlex);
    const bar = {
      x: spine.shoulder.x - 0.035 + (compensated ? 0.07 : 0),
      y: spine.shoulder.y + 0.042,
      loadKg: params.load,
      vertical: false,
    };
    const arm = squatArms(spine.shoulder, bar);
    const foot = plantFoot(ankle);

    return {
      exercise: "squat",
      phase: phase,
      flight: false,
      depth: depth,
      stance: stance,
      joints: {
        heel: foot.heel,
        toe: foot.toe,
        ankle: ankle,
        knee: knee,
        hip: hip,
        pelvis: spine.pelvis,
        l5: spine.l5,
        t12: spine.t12,
        shoulder: spine.shoulder,
        elbow: arm.elbow,
        wrist: arm.wrist,
        hand: arm.hand,
        neck: spine.neck,
        head: spine.head,
      },
      far: null,
      bar: bar,
      angles: {
        kneeFlex: kneeFlex,
        ankleDorsi: ankleDorsi,
        trunkAng: trunkAng,
        torsoDeg: torsoDeg,
      },
    };
  }

  function buildDeadlift(params, phase) {
    const depth = depthDeadlift(phase);
    const compensated = params.compare === "compensated";
    const stance = params.stance / 100;
    const ankle = { x: 0.012 * (stance - 1), y: ANKLE_H };
    const barAway = compensated ? 0.15 : 0.02;
    const bar = {
      x: ankle.x + 0.115 + barAway,
      y: lerp(0.80, 0.225, depth),
      loadKg: params.load,
      vertical: false,
    };

    let torsoDeg = params.torsoLean + lerp(4, 46, depth) + (compensated ? 12 : 0);
    torsoDeg = clamp(torsoDeg, 2, 72);
    const trunkAng = Math.PI / 2 - torsoDeg * DEG;
    const shoulder = {
      x: bar.x - 0.012,
      y: bar.y + lerp(0.545, 0.555, depth),
    };
    const hip = {
      x: shoulder.x - Math.cos(trunkAng) * TRUNK,
      y: shoulder.y - Math.sin(trunkAng) * TRUNK,
    };

    const reachHip = vDist(ankle, hip);
    const maxReach = SEG.shank + SEG.thigh - 0.012;
    let hipUsed = hip;
    if (reachHip > maxReach) {
      const dir = {
        x: (hip.x - ankle.x) / reachHip,
        y: (hip.y - ankle.y) / reachHip,
      };
      hipUsed = {
        x: ankle.x + dir.x * maxReach,
        y: ankle.y + dir.y * maxReach,
      };
    }
    const leg = solveLeg(ankle, hipUsed);
    const leanFlex = compensated ? 0.26 + depth * 0.10 : 0.035;
    const spine = placeSpine(hipUsed, trunkAng, leanFlex);
    const arm = armToTarget(spine.shoulder, { x: bar.x, y: bar.y + 0.018 }, 1);
    const foot = plantFoot(ankle);

    return {
      exercise: "deadlift",
      phase: phase,
      flight: false,
      depth: depth,
      stance: stance,
      joints: {
        heel: foot.heel,
        toe: foot.toe,
        ankle: ankle,
        knee: leg.knee,
        hip: hipUsed,
        pelvis: spine.pelvis,
        l5: spine.l5,
        t12: spine.t12,
        shoulder: spine.shoulder,
        elbow: arm.elbow,
        wrist: arm.wrist,
        hand: { x: bar.x, y: bar.y },
        neck: spine.neck,
        head: spine.head,
      },
      far: null,
      bar: bar,
      angles: { trunkAng: trunkAng, torsoDeg: torsoDeg },
    };
  }

  function buildBench(params, phase) {
    const depth = depthBench(phase);
    const compensated = params.compare === "compensated";
    const grip = params.stance / 100;
    const arch = clamp(params.torsoLean / 55, 0, 1) * 0.055 + (compensated ? 0.008 : 0.028);
    const benchY = 0.455;
    const shoulder = { x: -0.20, y: benchY + 0.085 + arch };
    const hip = { x: 0.26, y: benchY + 0.070 };
    const l5 = { x: 0.08, y: benchY + 0.078 + arch * 0.85 };
    const t12 = { x: -0.06, y: benchY + 0.086 + arch };
    const pelvis = { x: 0.18, y: benchY + 0.072 };
    const neck = { x: -0.32, y: benchY + 0.090 };
    const head = { x: -0.44, y: benchY + 0.100 };
    const thighDx = 0.30;
    const thighDy = -Math.sqrt(Math.max(0.0001, SEG.thigh * SEG.thigh - thighDx * thighDx));
    const kneeFix = { x: hip.x + thighDx, y: hip.y + thighDy };
    const ankleY = 0.078;
    const shankDy = ankleY - kneeFix.y;
    const shankDx = Math.sqrt(Math.max(0.0001, SEG.shank * SEG.shank - shankDy * shankDy));
    const ankle = { x: kneeFix.x + shankDx, y: ankleY };
    const foot = plantFoot(ankle);

    const chestY = shoulder.y + 0.195;
    const lockY = shoulder.y + 0.405;
    const barY = lerp(lockY, chestY, depth);
    const wrist = {
      x: shoulder.x + 0.012 + (compensated ? 0.035 : 0) + (1 - grip) * 0.02,
      y: barY,
    };
    const armPref = ik2(shoulder, wrist, SEG.ua, SEG.fa, -1);
    const armAlt = ik2(shoulder, wrist, SEG.ua, SEG.fa, 1);
    const usePref = armPref.joint.x >= armAlt.joint.x;
    const elbow = usePref ? armPref.joint : armAlt.joint;
    const wristOut = usePref ? armPref.end : armAlt.end;

    return {
      exercise: "bench",
      phase: phase,
      flight: false,
      depth: depth,
      stance: grip,
      bench: { x: -0.62, y: benchY, w: 1.22, h: 0.065 },
      joints: {
        heel: foot.heel,
        toe: foot.toe,
        ankle: ankle,
        knee: kneeFix,
        hip: hip,
        pelvis: pelvis,
        l5: l5,
        t12: t12,
        shoulder: shoulder,
        elbow: elbow,
        wrist: wristOut,
        hand: { x: wristOut.x, y: wristOut.y + 0.015 },
        neck: neck,
        head: head,
      },
      far: null,
      bar: {
        x: wristOut.x,
        y: wristOut.y + 0.028,
        loadKg: params.load,
        vertical: true,
      },
      angles: { benchDepth: depth, arch: arch },
    };
  }

  function runLeg(hip, phase, stanceScale) {
    const p = wrap01(phase);
    const stride = 0.20 * stanceScale;
    let ankle;
    let planted = false;
    let pitch = 0;
    if (p < 0.40) {
      const t = p / 0.40;
      ankle = {
        x: hip.x + lerp(stride * 1.05, -stride * 1.05, t),
        y: ANKLE_H,
      };
      planted = true;
      pitch = lerp(-0.16, 0.38, t);
    } else {
      const t = (p - 0.40) / 0.60;
      ankle = {
        x: hip.x + lerp(-stride * 1.05, stride * 1.05, t),
        y: ANKLE_H + Math.sin(Math.min(1, t) * Math.PI) * 0.15,
      };
      pitch = lerp(0.32, -0.18, t);
    }

    const maxR = SEG.shank + SEG.thigh - 0.01;
    let dx = ankle.x - hip.x;
    let dy = ankle.y - hip.y;
    let dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      ankle = {
        x: hip.x + dx / dist * maxR,
        y: hip.y + dy / dist * maxR,
      };
      planted = ankle.y <= ANKLE_H + 0.01;
    }
    if (planted) ankle.y = ANKLE_H;

    const leg = solveLeg(ankle, hip);
    const foot = planted ? plantFoot(ankle) : pitchedFoot(ankle, pitch);
    return {
      ankle: ankle,
      knee: leg.knee,
      hip: hip,
      heel: foot.heel,
      toe: foot.toe,
      planted: planted,
    };
  }

  function buildRun(params, phase) {
    const stance = params.stance / 100;
    const lean = params.torsoLean;
    const compensated = params.compare === "compensated";
    const flight = (phase >= 0.40 && phase < 0.52) || phase >= 0.90;
    const hipBob = flight ? 0.038 : 0.010 * Math.sin(phase * Math.PI * 4);
    const hip = { x: 0.0, y: 0.895 + hipBob };

    const near = runLeg(hip, phase, stance);
    hip.x = near.hip.x;
    hip.y = near.hip.y;
    const far = runLeg(hip, phase + 0.5, stance);

    const torsoDeg = 7 + lean * 0.32 + (compensated ? 11 : 0);
    const trunkAng = Math.PI / 2 - torsoDeg * DEG;
    const spine = placeSpine(hip, trunkAng, compensated ? 0.14 : 0.03);
    const swing = Math.sin(phase * Math.PI * 2);
    const uaAng = -Math.PI / 2 + 0.55 + swing * 0.70;
    const arm = hangArm(spine.shoulder, uaAng);
    const elbow = arm.elbow;
    const wrist = vAdd(elbow, polar(SEG.fa, uaAng + 0.95));
    const hand = vAdd(wrist, polar(SEG.hand * 0.65, uaAng + 1.05));

    return {
      exercise: "run",
      phase: phase,
      flight: flight,
      depth: 0.3,
      stance: stance,
      joints: {
        heel: near.heel,
        toe: near.toe,
        ankle: near.ankle,
        knee: near.knee,
        hip: hip,
        pelvis: spine.pelvis,
        l5: spine.l5,
        t12: spine.t12,
        shoulder: spine.shoulder,
        elbow: elbow,
        wrist: wrist,
        hand: hand,
        neck: spine.neck,
        head: spine.head,
      },
      far: far,
      bar: {
        x: spine.shoulder.x,
        y: spine.shoulder.y,
        loadKg: params.load,
        vertical: false,
        hidden: true,
      },
      contact: phase < 0.12 ? "heel" : phase < 0.30 ? "mid" : phase < 0.42 ? "fore" : "air",
      angles: { trunkAng: trunkAng, torsoDeg: torsoDeg },
    };
  }

  function phaseLabel(exercise, phase) {
    if (exercise === "run") {
      if (phase < 0.12) return "触地 · 足跟";
      if (phase < 0.28) return "缓冲 · 承重";
      if (phase < 0.40) return "蹬伸 · 推进";
      if (phase < 0.52) return "腾空期";
      if (phase < 0.78) return "摆动 · 前摆";
      return "触地准备";
    }
    if (exercise === "bench") {
      if (phase < 0.38) return "离心下放";
      if (phase < 0.50) return "胸口最低点";
      return "向心推起";
    }
    if (exercise === "deadlift") {
      if (phase < 0.42) return "向心拉起";
      if (phase < 0.55) return "锁定站立";
      return "离心下放";
    }
    if (phase < 0.40) return "离心下放";
    if (phase < 0.55) return "动作最低点";
    return "向心推起";
  }

  function phaseTicks(exercise) {
    if (exercise === "run") {
      return [
        { p: 0.00, name: "触地" },
        { p: 0.20, name: "缓冲" },
        { p: 0.35, name: "蹬伸" },
        { p: 0.50, name: "腾空" },
      ];
    }
    if (exercise === "deadlift") {
      return [
        { p: 0.00, name: "起拉" },
        { p: 0.42, name: "锁定" },
        { p: 0.78, name: "下放" },
      ];
    }
    if (exercise === "bench") {
      return [
        { p: 0.00, name: "下放" },
        { p: 0.44, name: "触胸" },
        { p: 0.75, name: "推起" },
      ];
    }
    return [
      { p: 0.00, name: "下放" },
      { p: 0.48, name: "最低点" },
      { p: 0.78, name: "推起" },
    ];
  }

  function segmentLengths(joints) {
    return {
      shank: vDist(joints.ankle, joints.knee),
      thigh: vDist(joints.knee, joints.hip),
      foot: vDist(joints.heel, joints.toe),
      ua: vDist(joints.shoulder, joints.elbow),
      fa: vDist(joints.elbow, joints.wrist),
      trunk: vDist(joints.hip, joints.shoulder),
    };
  }

  function solvePose(state) {
    const p = state.params;
    const phase = wrap01(state.phase);
    const ex = state.exercise;
    let pose;
    if (ex === "deadlift") pose = buildDeadlift(p, phase);
    else if (ex === "bench") pose = buildBench(p, phase);
    else if (ex === "run") pose = buildRun(p, phase);
    else pose = buildSquat(p, phase);
    pose.phaseName = phaseLabel(ex, phase);
    pose.lengths = segmentLengths(pose.joints);
    return pose;
  }

  window.BMKin = {
    solvePose: solvePose,
    phaseLabel: phaseLabel,
    phaseTicks: phaseTicks,
    segmentLengths: segmentLengths,
    depthSquat: depthSquat,
  };
})();
