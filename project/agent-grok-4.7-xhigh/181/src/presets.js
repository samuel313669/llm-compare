/* 三套示范对局：以显示坐标给出主线，启动时按规则内核重放校验 */
(function (root) {
  'use strict';

  root.ZenGoPresets = {
    midgame13: {
      key: 'midgame13',
      size: 13,
      komi: 7.5,
      title: '十三路中盘厚势攻防',
      comment: '中盘胶着，含叫吃与潜在劫争',
      moves: [
        'D4','K10','D11','K4','K11','D3','C7','L8','G7','G11',
        'G3','C11','J8','D8','J6','D6','H9','F5','E9','H5',
        'C9','L5','J10','D10','F8','H7','E6','J4','C5','L11',
        'H11','F3','B2','B3','A2','C3','B1','A3','C2','A4',
        'B4','C1'
      ],
    },
    ko9: {
      key: 'ko9',
      size: 9,
      komi: 6.5,
      title: '九路对杀与打劫教学',
      comment: '紧凑对杀，演示打劫与找劫材',
      moves: [
        'E5','E6','D5','F5','E4','E7','C5','G5','F6','D6',
        'D4','F4','C6','G4','G6','C4','E3','E8','B5','H5',
        'F7','D7','F3','D3'
      ],
    },
    fuseki19: {
      key: 'fuseki19',
      size: 19,
      komi: 7.5,
      title: '十九路经典布局序盘',
      comment: '星小目配合的常见序盘骨架',
      moves: [
        'Q16','D4','Q4','D16','R14','C6','Q14','D10','O17','C10',
        'R6','C14','P3','F17','C8','E3','Q10','D6','O3','R9'
      ],
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
