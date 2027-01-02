(() => {
  'use strict';
  const RI = (window.ReefEcoInternal = window.ReefEcoInternal || {});

  RI.P = 0; RI.C = 1; RI.A = 2; RI.U = 3; RI.F = 4; RI.S = 5; RI.D = 6;
  RI.SPECIES = ['浮游/虫黄藻', '造礁珊瑚', '大型藻类', '海胆', '鹦嘴鱼', '礁鲨', '分解者'];
  RI.SPECIES_SHORT = ['P', 'C', 'A', 'U', 'F', 'S', 'D'];
  RI.SPECIES_COLORS = ['#7ee8ff', '#ff8a78', '#62e07a', '#d2b07a', '#4ad0f0', '#b9a6ff', '#e0c49a'];
  RI.TROPHIC = ['初级生产者', '栖息地工程师', '竞争大型藻', '底栖刮食者', '关键草食鱼', '顶级掠食者', '分解循环'];
  RI.EFFICIENCY = 0.1;

  RI.BASE_SST = 27.2;
  RI.MMM = 27.4;
  RI.BASE_PCO2 = 420;
  RI.WORLD_W = 1200;
  RI.WORLD_H = 680;

  RI.ZONES = [
    { id: 'photic', name: '表层光合带', y0: 0.00, y1: 0.22 },
    { id: 'terrace', name: '浅礁珊瑚台地', y0: 0.22, y1: 0.58 },
    { id: 'slope', name: '陡坡海草区', y0: 0.58, y1: 0.78 },
    { id: 'sand', name: '砂质沉积底床', y0: 0.78, y1: 1.00 }
  ];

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
  RI.sat = (v) => RI.clamp(v, 0, 1);
  RI.smooth = (e0, e1, x) => {
    const t = RI.sat((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  };

  RI.PRESETS = {
    balanced: {
      name: '健康平衡礁盘',
      deltaSst: 0, pco2: 420, fishParrot: 0, fishShark: 0, mpa: false
    },
    elNino: {
      name: '厄尔尼诺热浪白化',
      deltaSst: 2.6, pco2: 460, fishParrot: 0.04, fishShark: 0.04, mpa: false
    },
    acidification: {
      name: '高碳排酸化世纪',
      deltaSst: 0.9, pco2: 920, fishParrot: 0.08, fishShark: 0.08, mpa: false
    },
    overfish: {
      name: '过度捕捞级联',
      deltaSst: 0.3, pco2: 450, fishParrot: 0.82, fishShark: 0.88, mpa: false
    },
    mpa: {
      name: 'MPA 保护区奇迹',
      deltaSst: 0.8, pco2: 470, fishParrot: 0.18, fishShark: 0.22, mpa: true
    }
  };

  RI.defaultBiomass = () => [1.18, 1.08, 0.28, 0.46, 0.76, 0.17, 0.48];
})();
