import { BOUNDARY_SEGMENTS } from './boundaries.js';

export const PRESETS = {
  pangaea: {
    name: '250 Ma 盘古裂解',
    ageMa: 250,
    mode: 'divergent',
    focusId: 'mid-atlantic',
    drift: 0.6,
    mantle: 0.9,
    friction: 0.7,
    event: '超大陆开始裂解，大西洋雏形开启',
  },
  himalaya: {
    name: '喜马拉雅造山',
    ageMa: 35,
    mode: 'convergent-continent',
    focusId: 'himalaya',
    drift: 1.1,
    mantle: 1.2,
    friction: 0.58,
    event: '印度-欧亚陆陆碰撞，地壳增厚与逆冲造山',
  },
  atlantic: {
    name: '大西洋海底扩张',
    ageMa: 80,
    mode: 'divergent',
    focusId: 'mid-atlantic',
    drift: 1.3,
    mantle: 1.4,
    friction: 0.62,
    geomag: true,
    event: '洋中脊对称扩张与地磁条带记录',
  },
  'san-andreas': {
    name: '圣安德烈斯走滑强震',
    ageMa: 0,
    mode: 'transform',
    focusId: 'san-andreas',
    drift: 1,
    mantle: 0.9,
    friction: 0.48,
    event: '太平洋/北美转换边界剪应力累积',
    rupture: true,
  },
  'pacific-ring': {
    name: '环太平洋俯冲火山弧',
    ageMa: 5,
    mode: 'convergent-ocean-continent',
    focusId: 'pacific-sub',
    drift: 1.2,
    mantle: 1.5,
    friction: 0.65,
    event: '洋壳俯冲、贝尼奥夫带与弧前火山',
  },
};

export function focusById(id) {
  return BOUNDARY_SEGMENTS.find((s) => s.id === id) || BOUNDARY_SEGMENTS[0];
}

export function geologicEvent(ageMa) {
  if (ageMa >= 240) return '盘古超大陆鼎盛';
  if (ageMa >= 180) return '劳亚/冈瓦纳裂解';
  if (ageMa >= 120) return '大西洋持续张开';
  if (ageMa >= 65) return '印度始北漂';
  if (ageMa >= 30) return '喜马拉雅快速隆升';
  if (ageMa >= 10) return '新生代山脉定型';
  return '现代板块格局';
}