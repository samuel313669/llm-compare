(function () {
  "use strict";
  const { clamp, lerp, smoothstep, easeInOut, polar, vAdd, vRot, DEG, lerpAngle } = window.BM;
  const { SEG, px, SCALE } = window.BMAnthro;

  function chainFK(root, segments) {
    let p = { x: root.x, y: root.y };
    let ang = root.ang;
    const pts = [{ ...p, name: "root" }];
    for (const s of segments) {
      ang += s.da;
      p = vAdd(p, polar(s.len, ang));
      pts.push({ x: p.x, y: p.y, name: s.name, ang });
    }
    return pts;
  }

  function buildStanding(params, phase, exercise) {
    const stance = params.stance / 100;
    const kneeCm = params.kneeTravel;
    let torsoDeg = params.torsoLean + (params.compare === "compensated" ? 18 : 0);
    const load = params.load;

    let depth = 0;
    let armRaise = 0;
    let runOffset = 0;
    let flight = false;

    if (exercise === "squat") {
      const p = phase;
      if (p < 0.4) depth = smoothstep(p / 0.4);
      else if (p < 0.55) depth = 1;
      else depth = 1 - smoothstep((p - 0.55) / 0.45);
      armRaise = lerp(0.15, 0.45, depth);
    } else if (exercise === "deadlift") {
      const p = phase;
      if (p < 0.35) depth = 1 - smoothstep(p / 0.35);
      else if (p < 0.5) depth = 0.15;
      else depth = smoothstep((p - 0.5) / 0.5) * 0.85 + 0.15;
      torsoDeg += lerp(35, 8, 1 - depth);
      if (params.compare === "compensated") torsoDeg += 12;
    } else if (exercise === "bench") {
      depth = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(phase * Math.PI * 2 - Math.PI / 2));
      armRaise = depth;
    } else if (exercise === "run") {
      const stride = phase;
      runOffset = Math.sin(stride * Math.PI * 2) * px(0.35 * stance);
      flight = stride > 0.42 && stride < 0.58;
      depth = flight ? 0.1 : smoothstep(Math.sin(stride * Math.PI * 2) * 0.5 + 0.5);
    }

    const ankleX = px(0.48 * stance) + (kneeCm / 100) * px(0.08) + runOffset * 0.3;
    const groundY = 0;

  if (exercise === "bench") {
      return buildBenchPose(params, phase, depth, armRaise);
    }

    const kneeFlex = lerp(8 * DEG, 98 * DEG, depth);
    const hipFlex = lerp(5 * DEG, 88 * DEG, depth);
    const ankleFlex = lerp(-5 * DEG, 22 * DEG, depth) + (kneeCm / 100) * 0.35;
    let trunkAng = -Math.PI / 2 + torsoDeg * DEG + lerp(0, 0.35, depth);

    if (exercise === "deadlift") {
      trunkAng = -Math.PI / 2 + (torsoDeg + lerp(45, 5, 1 - depth)) * DEG;
    }

    const shankAng = -Math.PI / 2 + ankleFlex;
    const footLen = px(SEG.foot);
    const ankle = { x: ankleX, y: groundY };
    const heel = { x: ankle.x - footLen * 0.55, y: ankle.y };
    const toe = { x: ankle.x + footLen * 0.45, y: ankle.y + px(0.02) };

    let dir = shankAng;
    const knee = vAdd(ankle, polar(px(SEG.shank), dir));
    dir = dir + kneeFlex;
    const hip = vAdd(knee, polar(px(SEG.thigh), dir));
    dir = dir - hipFlex + trunkAng + Math.PI / 2;

    const pelvis = vAdd(hip, polar(px(SEG.pelvis * 0.5), dir - 0.15));
    const l5 = vAdd(pelvis, polar(px(SEG.lumbar), dir));
    const t12 = vAdd(l5, polar(px(SEG.thorax * 0.55), dir + 0.04));
    const shoulder = vAdd(t12, polar(px(SEG.thorax * 0.45), dir + 0.08));
    const neck = vAdd(shoulder, polar(px(SEG.neck), dir + 0.35));
    const head = vAdd(neck, polar(px(SEG.head), dir + 0.42));

    const uaAng = dir + 1.35 - armRaise * 1.1;
    const elbow = vAdd(shoulder, polar(px(SEG.ua), uaAng));
    const wrist = vAdd(elbow, polar(px(SEG.fa), uaAng + 0.25));

    const barY = wrist.y - px(0.04);
    const barX = lerp(shoulder.x, hip.x + px(0.05), exercise === "deadlift" ? lerp(0.2, 0.85, 1 - depth) : 0.35);

    return {
      exercise,
      phase,
      flight,
      joints: {
        heel,
        toe,
        ankle,
        knee,
        hip,
        pelvis,
        l5,
        t12,
        shoulder,
        elbow,
        wrist,
        neck,
        head,
      },
      bar: {
        x: barX,
        y: barY - (exercise === "squat" ? px(0.12) : px(0.08)),
        loadKg: load,
      },
      angles: { kneeFlex, hipFlex, trunkAng, ankleFlex },
      depth,
      stance,
    };
  }

  function buildBenchPose(params, phase, depth, armRaise) {
    const cx = px(1.1);
    const cy = px(0.38);
    const benchTop = cy;
    const torsoAng = 0;
    const shoulder = { x: cx - px(0.15), y: benchTop - px(0.12) };
    const hip = { x: cx + px(0.42), y: benchTop - px(0.06) };
    const knee = { x: hip.x + px(0.22), y: benchTop - px(0.32) };
    const ankle = { x: knee.x + px(0.05), y: benchTop };
    const elbowDrop = lerp(px(0.32), px(0.08), depth);
    const elbow = { x: shoulder.x, y: shoulder.y + elbowDrop };
    const wrist = { x: shoulder.x, y: elbow.y + px(SEG.fa) * 0.9 };
    const head = { x: shoulder.x - px(0.18), y: shoulder.y - px(0.05) };
    const l5 = { x: hip.x - px(0.08), y: hip.y - px(0.08) };
    return {
      exercise: "bench",
      phase,
      flight: false,
      bench: { x: cx - px(0.35), y: benchTop, w: px(1.25), h: px(0.08) },
      joints: {
        heel: ankle,
        toe: { x: ankle.x + px(0.12), y: ankle.y },
        ankle,
        knee,
        hip,
        pelvis: hip,
        l5,
        t12: shoulder,
        shoulder,
        elbow,
        wrist,
        neck: head,
        head,
      },
      bar: {
        x: shoulder.x,
        y: wrist.y - px(0.06) - lerp(0, px(0.18), 1 - depth),
        loadKg: params.load,
        vertical: true,
      },
      angles: { benchDepth: depth },
      depth,
      stance: params.stance / 100,
    };
  }

  function phaseLabel(exercise, phase) {
    if (exercise === "run") {
      if (phase < 0.12) return "触地 · 足跟";
      if (phase < 0.28) return "缓冲 · 承重";
      if (phase < 0.42) return "蹬伸 · 推进";
      if (phase < 0.58) return "腾空期";
      if (phase < 0.72) return "触地 · 前掌";
      return "推进 · 摆动";
    }
    if (exercise === "bench") {
      if (phase < 0.25) return "离心下放";
      if (phase < 0.45) return "胸口最低点";
      return "向心推起";
    }
    if (phase < 0.35) return "离心下放";
    if (phase < 0.55) return "动作最低点";
    return "向心推起";
  }

  function solvePose(state) {
    const p = state.params;
    const phase = state.phase;
    const ex = state.exercise;
    const pose = buildStanding(p, phase, ex);
    pose.phaseName = phaseLabel(ex, phase);
    return pose;
  }

  window.BMKin = { solvePose, phaseLabel, buildStanding };
})();