(() => {
  'use strict';
  window.ReefEcoInternal = window.ReefEcoInternal || {};

  const RI = window.ReefEcoInternal;

  RI.P = 0; RI.C = 1; RI.A = 2; RI.U = 3; RI.F = 4; RI.S = 5; RI.D = 6;
  RI.SPECIES = ['浮游/虫黄藻 P', '造礁珊瑚 C', '大型藻 A', '海胆 U', '鹦嘴鱼 F', '礁鲨 S', '分解者 D'];
  RI.SPECIES_COLORS = ['#7ee0ff', '#ff7b6e', '#5ee06a', '#b8956a', '#4ec9f5', '#9b8cff', '#c4a882'];
  RI.TROPHIC_LABELS = ['生产者', '珊瑚 Engineers', '竞争藻', '刮食者', '草食鱼', '顶级捕食', '分解者'];
  RI.EFFICIENCY = 0.1;

  RI.BASE_SST = 27.2;
  RI.BASE_PH = 8.05;
  RI.BASE_OMEGA = 3.6;
  RI.BASE_DO = 7.2;

  RI.WORLD_W = 1100;
  RI.WORLD_H = 620;

  RI.makeRng = function makeRng(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  RI.clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  RI.lerp = (a, b, t) => a + (b - a) * t;

  RI.PRESETS = {
    balanced: {
      name: '健康平衡礁盘',
      deltaSst: 0, co2: 0, fishParrot: 0, fishShark: 0, mpa: false
    },
    elNino: {
      name: '厄尔尼诺热浪白化',
      deltaSst: 2.2, co2: 80, fishParrot: 0.05, fishShark: 0.05, mpa: false
    },
    acidification: {
      name: '高碳排酸化世纪',
      deltaSst: 0.8, co2: 480, fishParrot: 0.1, fishShark: 0.1, mpa: false
    },
    overfish: {
      name: '过度捕捞级联',
      deltaSst: 0.3, co2: 40, fishParrot: 0.75, fishShark: 0.85, mpa: false
    },
    mpa: {
      name: 'MPA 保护区奇迹',
      deltaSst: 1.0, co2: 60, fishParrot: 0.15, fishShark: 0.2, mpa: true
    }
  };
})();