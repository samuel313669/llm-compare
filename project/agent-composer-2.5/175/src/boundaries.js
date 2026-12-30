/** Simplified plate boundaries for visualization & focus switching */
export const BOUNDARY_SEGMENTS = [
  {
    id: 'mid-atlantic',
    type: 'divergent',
    label: '大西洋中脊',
    lon: -32,
    lat: 30,
    pts: [
      [-60, 60], [-50, 50], [-40, 40], [-32, 30], [-28, 20], [-25, 10], [-22, 0], [-20, -10],
    ],
  },
  {
    id: 'pacific-sub',
    type: 'convergent',
    label: '环太平洋俯冲带',
    lon: -120,
    lat: 45,
    pts: [
      [-170, 55], [-160, 52], [-150, 48], [-140, 44], [-130, 40], [-122, 36], [-115, 32],
    ],
  },
  {
    id: 'himalaya',
    type: 'convergent-continent',
    label: '喜马拉雅碰撞带',
    lon: 84,
    lat: 28,
    pts: [
      [68, 34], [74, 32], [80, 30], [86, 28], [92, 26], [98, 24],
    ],
  },
  {
    id: 'san-andreas',
    type: 'transform',
    label: '圣安德烈斯断层',
    lon: -118,
    lat: 34,
    pts: [
      [-122, 38], [-120, 36], [-118, 34], [-116, 32], [-115, 30],
    ],
  },
  {
    id: 'east-pacific-rise',
    type: 'divergent',
    label: '东太平洋海隆',
    lon: -110,
    lat: -10,
    pts: [
      [-115, 10], [-112, 0], [-110, -10], [-108, -20], [-106, -30],
    ],
  },
];

export function nearestBoundary(lon, lat) {
  let best = BOUNDARY_SEGMENTS[0];
  let bestD = Infinity;
  for (const seg of BOUNDARY_SEGMENTS) {
    const d = (seg.lon - lon) ** 2 + (seg.lat - lat) ** 2;
    if (d < bestD) {
      bestD = d;
      best = seg;
    }
  }
  return best;
}

export function boundaryColor(type) {
  if (type === 'divergent') return '#4da3ff';
  if (type === 'transform') return '#f0d060';
  if (type === 'convergent-continent') return '#ff7b4d';
  return '#ff5c5c';
}