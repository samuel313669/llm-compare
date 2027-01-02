(function () {
  "use strict";
  const { G, clamp, lerp, DEG, vDist } = window.BM;
  const { BODY_MASS, MASS_FRAC, COM_FRAC, MUSCLES, SEG } = window.BMAnthro;

  function mid(a, b, t) {
    return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
  }

  function addMass(acc, p, m) {
    acc.x += p.x * m;
    acc.y += p.y * m;
    acc.m += m;
  }

  function wholeBodyCom(pose, loadKg, exercise) {
    const j = pose.joints;
    const acc = { x: 0, y: 0, m: 0 };
    const M = BODY_MASS;
    addMass(acc, mid(j.heel, j.toe, COM_FRAC.foot), M * MASS_FRAC.foot * 2);
    addMass(acc, mid(j.knee, j.ankle, COM_FRAC.shank), M * MASS_FRAC.shank * 2);
    addMass(acc, mid(j.hip, j.knee, COM_FRAC.thigh), M * MASS_FRAC.thigh * 2);
    addMass(acc, mid(j.hip, j.l5, 0.5), M * MASS_FRAC.pelvis);
    addMass(acc, mid(j.l5, j.shoulder, 0.48), M * MASS_FRAC.trunk);
    addMass(acc, mid(j.shoulder, j.elbow, COM_FRAC.ua), M * MASS_FRAC.ua * 2);
    addMass(acc, mid(j.elbow, j.wrist, COM_FRAC.fa), M * (MASS_FRAC.fa + MASS_FRAC.hand) * 2);
    addMass(acc, mid(j.neck, j.head, 0.55), M * MASS_FRAC.head);
    const extra = exercise === "run" ? 0 : loadKg;
    if (extra > 0 && pose.bar && !pose.bar.hidden) {
      addMass(acc, pose.bar, extra);
    }
    return { x: acc.x / acc.m, y: acc.y / acc.m, mass: acc.m };
  }

  function hatCom(pose, loadKg, exercise) {
    const j = pose.joints;
    const acc = { x: 0, y: 0, m: 0 };
    const M = BODY_MASS;
    addMass(acc, mid(j.l5, j.shoulder, 0.42), M * (MASS_FRAC.trunk + MASS_FRAC.pelvis * 0.35));
    addMass(acc, mid(j.shoulder, j.elbow, 0.4), M * MASS_FRAC.ua * 2);
    addMass(acc, mid(j.elbow, j.wrist, 0.4), M * (MASS_FRAC.fa + MASS_FRAC.hand) * 2);
    addMass(acc, mid(j.neck, j.head, 0.5), M * MASS_FRAC.head);
    const extra = exercise === "run" ? 0 : loadKg;
    if (extra > 0 && pose.bar && !pose.bar.hidden) addMass(acc, pose.bar, extra);
    return { x: acc.x / acc.m, y: acc.y / acc.m, mass: acc.m };
  }

  function copOf(pose, exercise, flight) {
    const j = pose.joints;
    if (exercise === "bench") {
      return { x: (j.shoulder.x + j.hip.x) * 0.5, y: pose.bench ? pose.bench.y : 0.42 };
    }
    if (flight) {
      return { x: (j.heel.x + j.toe.x) * 0.5, y: 0 };
    }
    if (exercise === "run") {
      if (pose.contact === "heel") return { x: j.heel.x + 0.03, y: 0 };
      if (pose.contact === "fore") return { x: j.toe.x - 0.04, y: 0 };
      return { x: lerp(j.heel.x, j.toe.x, 0.55), y: 0 };
    }
    const kneeBias = 0;
    return {
      x: lerp(j.heel.x, j.toe.x, 0.48 + kneeBias),
      y: 0,
    };
  }

  function grfModel(pose, params, exercise, phase, phaseVel, totalMass) {
    const W = totalMass * G;
    const flight = !!pose.flight && exercise === "run";
    if (flight) {
      return { x: 0, y: 0, bw: 0, flight: true };
    }
    let vert = 1;
    let horiz = 0;
    if (exercise === "squat") {
      const d = pose.depth;
      const descending = phase < 0.40;
      const ascending = phase >= 0.55;
      vert = 1.0 - 0.12 * d + (ascending ? 0.22 : 0) - (descending ? 0.08 : 0);
      vert += Math.abs(phaseVel) * 0.08;
      horiz = (params.torsoLean / 55) * 0.08 * W / Math.max(W, 1) * W;
    } else if (exercise === "deadlift") {
      const pulling = phase < 0.42;
      vert = pulling ? 1.08 + 0.18 * (1 - pose.depth) : 0.96 + 0.10 * pose.depth;
      horiz = (pose.bar.x - pose.joints.ankle.x) * 0.35 * W;
    } else if (exercise === "bench") {
      vert = 0.15 * W;
      horiz = 0;
      const press = 1.0 + 0.25 * (1 - pose.depth);
      return {
        x: 0,
        y: (BODY_MASS * 0.12 + params.load) * G * press,
        bw: ((BODY_MASS * 0.12 + params.load) * press) / BODY_MASS,
        flight: false,
        benchForce: true,
      };
    } else if (exercise === "run") {
      const impact = 1.55 + params.load / 220 * 1.15;
      if (phase < 0.12) vert = impact * (0.85 + phase / 0.12 * 0.4);
      else if (phase < 0.28) vert = impact * 1.15;
      else if (phase < 0.42) vert = impact * 0.95;
      else vert = 1.2;
      horiz = (phase < 0.18 ? -0.22 : 0.28) * W;
      const bwFactor = 0.55 + params.load / 280;
      vert *= bwFactor;
    }
    if (params.compare === "compensated" && exercise !== "run") {
      horiz += 0.06 * W;
    }
    const y = W * vert;
    return { x: horiz, y: y, bw: y / (BODY_MASS * G), flight: false };
  }

  function lumbarModel(pose, params, exercise, hat) {
    const j = pose.joints;
    const extra = exercise === "run" ? 0 : params.load;
    const hatW = hat.mass * G;
    const trunkAng = Math.atan2(j.shoulder.y - j.l5.y, j.shoulder.x - j.l5.x);
    const fromVert = Math.PI / 2 - trunkAng;
    const flex = clamp(fromVert, -0.2, 1.25);
    const lever = Math.abs(hat.x - j.l5.x);
    const erectorArm = 0.058;
    const moment = hatW * Math.max(lever, 0.02);
    const fErector = moment / erectorArm;
    const compression = hatW * Math.cos(flex) + fErector * 0.92 + Math.abs(params.kneeTravel) * 8;
    const shear = Math.abs(hatW * Math.sin(flex)) + (params.compare === "compensated" ? 180 : 0);
    let risk = "safe";
    if (compression > 6400 || shear > 1000) risk = "danger";
    else if (compression > 3400 || shear > 500) risk = "caution";
    if (exercise === "run") {
      risk = compression > 2800 ? "caution" : "safe";
    }
    if (exercise === "bench") {
      const benchComp = (BODY_MASS * 0.35 + extra) * G * (0.55 + params.torsoLean / 120);
      return {
        compression: benchComp,
        shear: benchComp * 0.12,
        risk: benchComp > 3400 ? "caution" : "safe",
        erector: fErector * 0.25,
        lever: lever,
        hatW: hatW,
        flex: flex,
      };
    }
    return {
      compression: compression,
      shear: shear,
      risk: risk,
      erector: fErector,
      lever: lever,
      hatW: hatW,
      flex: flex,
    };
  }

  function solveDynamics(pose, params, exercise, phase, phaseVel) {
    const extra = exercise === "run" ? 0 : params.load;
    const totalMass = BODY_MASS + extra;
    const com = wholeBodyCom(pose, params.load, exercise);
    const hat = hatCom(pose, params.load, exercise);
    const flight = !!pose.flight && exercise === "run";
    const cop = copOf(pose, exercise, flight);
    const grf = grfModel(pose, params, exercise, phase, phaseVel || 0, totalMass);
    const j = pose.joints;

    const loadLineX = exercise === "bench" ? pose.bar.x : (flight ? com.x : cop.x);
    const maHip = Math.abs(j.hip.x - (exercise === "bench" ? pose.bar.x : com.x));
    const maKnee = Math.abs(j.knee.x - loadLineX);
    const maAnkle = Math.abs(j.ankle.x - loadLineX);
    const maShoulder = Math.abs(j.shoulder.x - pose.bar.x);
    const maElbow = Math.abs(j.elbow.x - pose.bar.x);
    const maL5 = Math.abs(hat.x - j.l5.x);

    const Fv = Math.max(grf.y, 0);
    const squatLike = exercise === "squat" || exercise === "deadlift";
    const hipForce = squatLike ? (hat.mass * G + Fv * 0.15) : Fv;
    let tauHip = maHip * hipForce;
    let tauKnee = maKnee * Fv;
    let tauAnkle = maAnkle * Fv;
    let tauShoulder = maShoulder * (exercise === "bench" ? params.load * G : Fv * 0.12);
    let tauElbow = maElbow * (exercise === "bench" ? params.load * G * 0.85 : Fv * 0.06);

    if (exercise === "deadlift") {
      tauHip = Math.abs(j.hip.x - pose.bar.x) * (params.load + BODY_MASS * 0.45) * G;
      tauKnee = maKnee * Fv * 0.72;
    }
    if (exercise === "run") {
      tauHip = maHip * Fv * 0.55;
      tauKnee = maKnee * Fv * 0.62;
      tauAnkle = maAnkle * Fv * 0.70;
    }
    if (exercise === "bench") {
      tauHip = 18;
      tauKnee = 12;
      tauAnkle = 8;
      tauShoulder = Math.max(maShoulder, 0.08) * params.load * G;
      tauElbow = Math.max(vDist(j.elbow, pose.bar) * 0.35, 0.06) * params.load * G;
    }

    if (params.kneeTravel > 7 && squatLike) {
      tauKnee *= 1.08 + (params.kneeTravel - 7) * 0.02;
      tauHip *= 0.94;
    }
    if (params.stance < 88 && exercise === "squat") tauHip *= 1.06;
    if (params.stance > 118 && exercise === "squat") tauHip *= 1.10;

    const lumbar = lumbarModel(pose, params, exercise, hat);

    const muscles = {};
    const depthBoost = 0.55 + 0.45 * (pose.depth || 0);
    muscles.quad = clamp((Math.abs(tauKnee) / MUSCLES[0].mvc) * 100 * (exercise === "bench" ? 0.15 : 1), 0, 100);
    muscles.ham = clamp((Math.abs(tauHip) * 0.55 / MUSCLES[1].mvc) * 100, 0, 100);
    muscles.glute = clamp((Math.abs(tauHip) * 0.82 / MUSCLES[2].mvc) * 100 * depthBoost, 0, 100);
    muscles.erector = clamp((lumbar.erector / 1800) * 100, 0, 100);
    if (exercise === "bench") {
      muscles.pec = clamp((Math.abs(tauShoulder) / MUSCLES[4].mvc) * 100, 0, 100);
      muscles.delt = clamp((Math.abs(tauElbow) * 0.7 / MUSCLES[5].mvc) * 100, 0, 100);
      muscles.quad = clamp(18 + pose.depth * 10, 0, 100);
    } else {
      muscles.pec = clamp(8 + params.load * 0.04, 0, 40);
      muscles.delt = clamp(10 + params.load * 0.05, 0, 45);
    }
    muscles.calf = clamp((Math.abs(tauAnkle) / MUSCLES[6].mvc) * 100 * (exercise === "run" ? 1.15 : 0.85), 0, 100);

    if (exercise === "squat" && params.kneeTravel < 4) {
      muscles.glute = clamp(muscles.glute * 1.12, 0, 100);
      muscles.ham = clamp(muscles.ham * 1.10, 0, 100);
    }

    return {
      M: totalMass,
      W: totalMass * G,
      grf: grf,
      cop: cop,
      com: com,
      hat: hat,
      momentArms: {
        hip: maHip,
        knee: maKnee,
        ankle: maAnkle,
        shoulder: maShoulder,
        elbow: maElbow,
        l5: maL5,
      },
      torques: {
        hip: tauHip,
        knee: tauKnee,
        ankle: tauAnkle,
        shoulder: tauShoulder,
        elbow: tauElbow,
        l5: lumbar.hatW * lumbar.lever,
      },
      lumbar: {
        compression: lumbar.compression,
        shear: lumbar.shear,
        risk: lumbar.risk,
        erector: lumbar.erector,
      },
      muscles: muscles,
      flight: flight,
    };
  }

  function boundaryHint(params, exercise, dyn) {
    const hints = [];
    if (exercise !== "bench" && exercise !== "run") {
      if (params.kneeTravel > 9) hints.push("膝前移过大：髌股关节应力升高，股四头肌需求上升。");
      if (params.torsoLean > 38) hints.push("躯干过度前倾：L5/S1 力臂与剪切力显著增加。");
      if (params.stance < 85 && exercise === "squat") hints.push("站距偏窄：髋外展稳定力矩不足。");
      if (params.stance > 128 && exercise === "squat") hints.push("站距过宽：内收肌与髋关节剪切需求上升。");
      if (params.load > 180) hints.push("大重量区间：建议确认杠铃轨迹仍穿过足底支撑面。");
    }
    if (exercise === "bench") {
      if (params.stance < 82) hints.push("握距偏窄：肘关节伸力矩增大。");
      if (params.stance > 128) hints.push("握距过宽：肩水平外展应力升高。");
      if (params.torsoLean < 4) hints.push("拱背不足：触胸行程偏长，肩峰压力增加。");
    }
    if (exercise === "run") {
      if (params.load > 160) hints.push("冲击系数偏高：着地峰值 GRF 接近跑步损伤阈值。");
      if (params.torsoLean > 28) hints.push("跑步过度前倾：腰椎与髋伸肌代偿增加。");
    }
    if (params.compare === "compensated") {
      hints.push("当前为错误代偿预设：请对照标准动作观察腰椎压缩变化。");
    }
    if (dyn && dyn.lumbar.risk === "danger") hints.push("L5/S1 处于高风险红区，请减小前倾或缩短杠铃力臂。");
    else if (dyn && dyn.lumbar.risk === "caution") hints.push("L5/S1 进入谨慎琥珀区，注意维持脊柱中立。");
    if (!hints.length) hints.push("姿态处于常用安全边界内。");
    return hints.join(" ");
  }

  function sliderMeta(exercise) {
    if (exercise === "run") {
      return {
        load: "体重 / 冲击系数",
        torso: "躯干前倾角",
        knee: "着地膝屈曲倾向",
        stance: "步幅宽度",
        loadUnit: "idx",
      };
    }
    if (exercise === "bench") {
      return {
        load: "杠铃负重",
        torso: "起桥拱背角",
        knee: "肘部落位",
        stance: "握距 / 肩肘夹角",
        loadUnit: "kg",
      };
    }
    return {
      load: "负重 / 载荷",
      torso: "躯干前倾角",
      knee: "膝关节前移",
      stance: "站距 / 步幅",
      loadUnit: "kg",
    };
  }

  window.BMDyn = {
    solveDynamics: solveDynamics,
    boundaryHint: boundaryHint,
    sliderMeta: sliderMeta,
    wholeBodyCom: wholeBodyCom,
  };
})();
