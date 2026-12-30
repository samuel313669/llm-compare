(function () {
  "use strict";
  const { G } = window.BM;

  const SCALE = 210;
  const BODY_MASS = 75;

  const SEG = {
    foot: 0.26,
    shank: 0.43,
    thigh: 0.44,
    pelvis: 0.2,
    lumbar: 0.11,
    thorax: 0.3,
    neck: 0.08,
    head: 0.22,
    ua: 0.3,
    fa: 0.27,
  };

  const MASS_FRAC = {
    foot: 0.0145,
    shank: 0.0465,
    thigh: 0.1416,
    pelvis: 0.142,
    trunk: 0.4346,
    ua: 0.028,
    fa: 0.016,
    head: 0.081,
    bar: 0,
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
    squat: { label: "杠铃深蹲", bwFactor: 1 },
    deadlift: { label: "传统硬拉", bwFactor: 1 },
    bench: { label: "平板卧推", bwFactor: 1 },
    run: { label: "跑步步态", bwFactor: 0.35 },
  };

  function mFromKg(kg) {
    return kg;
  }

  window.BMAnthro = {
    SCALE,
    BODY_MASS,
    G,
    SEG,
    MASS_FRAC,
    MUSCLES,
    EXERCISES,
    mFromKg,
    px: (m) => m * SCALE,
    m: (px) => px / SCALE,
  };
})();