(function () {
  "use strict";
  const { G } = window.BM;

  const HEIGHT = 1.75;
  const BODY_MASS = 75;
  const ANKLE_H = 0.072;

  const SEG = {
    foot: 0.266,
    heelBack: 0.068,
    toeFront: 0.198,
    shank: 0.430,
    thigh: 0.428,
    pelvis: 0.108,
    lumbar: 0.152,
    thorax: 0.246,
    neck: 0.092,
    head: 0.128,
    ua: 0.326,
    fa: 0.256,
    hand: 0.092,
  };

  const MASS_FRAC = {
    foot: 0.0145,
    shank: 0.0465,
    thigh: 0.1000,
    pelvis: 0.1420,
    trunk: 0.3550,
    ua: 0.0280,
    fa: 0.0160,
    hand: 0.0060,
    head: 0.0810,
  };

  const COM_FRAC = {
    foot: 0.50,
    shank: 0.433,
    thigh: 0.433,
    pelvis: 0.50,
    lumbar: 0.50,
    thorax: 0.50,
    ua: 0.436,
    fa: 0.430,
    head: 0.50,
  };

  const MUSCLES = [
    { id: "quad", name: "股四头肌", mvc: 280 },
    { id: "ham", name: "腘绳肌", mvc: 220 },
    { id: "glute", name: "臀大肌", mvc: 260 },
    { id: "erector", name: "竖脊肌", mvc: 240 },
    { id: "pec", name: "胸大肌", mvc: 200 },
    { id: "delt", name: "三角肌", mvc: 150 },
    { id: "calf", name: "小腿三头肌", mvc: 180 },
  ];

  const EXERCISES = {
    squat: { label: "杠铃深蹲", cycle: 2.8 },
    deadlift: { label: "传统硬拉", cycle: 3.1 },
    bench: { label: "平板卧推", cycle: 2.6 },
    run: { label: "跑步步态", cycle: 0.78 },
  };

  window.BMAnthro = {
    HEIGHT: HEIGHT,
    BODY_MASS: BODY_MASS,
    ANKLE_H: ANKLE_H,
    G: G,
    SEG: SEG,
    MASS_FRAC: MASS_FRAC,
    COM_FRAC: COM_FRAC,
    MUSCLES: MUSCLES,
    EXERCISES: EXERCISES,
  };
})();
