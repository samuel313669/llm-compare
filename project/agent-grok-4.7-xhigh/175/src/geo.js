(function (root) {
  const TS = (root.TectonicSim = root.TectonicSim || {});
  const M = TS.math;

  const KEY_AGES = [250, 200, 150, 100, 66, 40, 20, 0];

  const LANDS = [
    {
      id: 'na',
      name: '北美板块',
      color: '#c4a36a',
      poly: [
        [-168, 65.5], [-166, 60], [-153, 58], [-135, 57], [-130, 54], [-125, 49], [-124.5, 40],
        [-120, 34.5], [-117, 32.4], [-114, 31.5], [-110, 24], [-106, 22.5], [-97, 26], [-97.2, 28],
        [-90, 29], [-84, 30], [-81.2, 25.2], [-80.1, 25.8], [-81, 31], [-75.5, 35.2], [-74, 40.5],
        [-70, 42], [-67, 45], [-60, 47], [-56, 52], [-64, 60], [-78, 62.5], [-80, 73], [-95, 72],
        [-110, 73.5], [-125, 71], [-140, 70], [-156, 71.2], [-165, 68.5],
      ],
    },
    {
      id: 'sa',
      name: '南美板块',
      color: '#b89258',
      poly: [
        [-79.8, 8.6], [-77, 8], [-75, 11], [-71.5, 12.2], [-67, 11], [-62, 10.5], [-60, 8.4],
        [-50.2, 0.2], [-48, -1.5], [-44, -2.4], [-35.2, -5.2], [-34.8, -7.2], [-38.5, -13],
        [-39, -17.5], [-40.5, -21], [-48, -25.5], [-48.6, -28.4], [-52, -32.2], [-53.4, -33.7],
        [-58.4, -38.6], [-62.3, -40.5], [-65, -43], [-65.2, -47], [-68.2, -52.3], [-68.6, -55],
        [-71.5, -53.8], [-73.5, -50], [-74.2, -45], [-73.2, -37], [-71.6, -30], [-71.3, -18],
        [-76.5, -14], [-79.4, -6.5], [-80.8, -2.2], [-80, 1.2],
      ],
    },
    {
      id: 'af',
      name: '非洲板块',
      color: '#c9a05c',
      poly: [
        [-5.6, 35.8], [-9.8, 31.4], [-13.2, 27.6], [-16.8, 21.4], [-16.4, 16], [-17.5, 14.7],
        [-16.6, 12.2], [-13.6, 9.5], [-8.5, 4.4], [-7.6, 4.4], [-4.4, 5.2], [4.4, 6.2], [8.5, 4.4],
        [9.8, 3.8], [9.4, -1.2], [12.2, -5.8], [13.6, -12.4], [12.2, -16.8], [11.8, -18],
        [14.4, -22.2], [14.6, -28.6], [16.5, -28.6], [18.4, -33.9], [20, -34.8], [26.2, -33.9],
        [28.2, -32.8], [32.4, -28.6], [32.6, -26], [35.6, -22], [35.8, -16], [40.4, -15.2],
        [40.6, -10.6], [43.4, -11.4], [48,  -5], [51.2, 11.8], [43.2, 12.6], [43.1, 11.5],
        [39.2, 15.4], [37.4, 18], [32.6, 29.9], [32.4, 31.2], [25, 31.6], [20, 32.2], [10, 33.8],
        [10, 37.1], [3, 36.8], [-2, 35.2],
      ],
    },
    {
      id: 'eu',
      name: '欧亚板块',
      color: '#d0ae74',
      poly: [
        [-9.4, 38.7], [-9.3, 41.8], [-8.8, 43.2], [-1.8, 43.4], [-1.2, 46], [-4.6, 48.4],
        [-1.6, 49.6], [1.4, 51], [4.2, 52], [8.1, 53.6], [8.6, 57], [10.5, 57.6], [12.6, 56],
        [12, 58.8], [18.6, 62.8], [21.5, 65.2], [24, 70.2], [28.2, 71], [31, 70], [40, 67.8],
        [44, 68.4], [55, 71.5], [69, 73], [80, 73.4], [100, 76.2], [113, 73.8], [130, 71],
        [140, 72.4], [160, 69.5], [170, 66], [180, 65.2], [179.8, 62], [163, 59.6], [156.6, 51],
        [142.6, 47], [140.8, 41.6], [139.8, 35.2], [135.2, 34.4], [129.6, 33], [126.6, 34.8],
        [122.2, 31.2], [121.8, 29.2], [119.4, 25.6], [110.4, 20.2], [109.4, 13.6], [105.2, 10],
        [102.2, 6.2], [100.2, 7.4], [98.4, 8.2], [97.2, 16.4], [94.2, 16], [92.2, 21],
        [88.6, 26.6], [84.2, 28.2], [80.2, 30.4], [76.4, 34.2], [72.6, 33.8],
        [68.4, 29.2], [64.2, 26.8], [60.4, 26.6], [56.4, 27.2], [51.2, 27.8],
        [48.6, 29.8], [44.2, 38.2], [36.2, 36.2], [32.4, 31.2], [28, 36.6], [26.2, 38.2],
        [23.6, 37.8], [22, 37], [19.4, 40.2], [16, 41.2], [12.4, 41.8], [10, 44], [8.6, 44.2],
        [3.2, 42.4], [-0.2, 39.4], [-5.4, 36],
      ],
    },
    {
      id: 'in',
      name: '印度板块',
      color: '#c49a55',
      poly: [
        [68.2, 23.6], [70.2, 21], [72.8, 19], [72.8, 15.6], [74.8, 13.2], [76.4, 8.6],
        [77.5, 8], [79.8, 10.2], [80.2, 13.2], [80.3, 15.8], [82.2, 16.8], [85.2, 19.8],
        [87, 21.4], [88.1, 21.7], [89.8, 22], [88.4, 24.2], [88.2, 26.4], [80.2, 26.8],
        [77.8, 30.2], [76.8, 32.4], [74.4, 32.6], [73.8, 30], [71.2, 27.8], [68.8, 24.4],
      ],
    },
    {
      id: 'au',
      name: '澳大利亚板块',
      color: '#be9854',
      poly: [
        [113.2, -22], [113.6, -26], [114.8, -34.2], [118, -35], [123.6, -33.8], [128.8, -31.8],
        [134, -32.6], [137.6, -35.4], [140.2, -38.2], [145, -38.6], [147.6, -37.8], [150.2, -37.4],
        [153.4, -28.2], [153.2, -25], [146.2, -19], [145.6, -15], [142.4, -10.8], [136, -12.2],
        [132.2, -11.4], [129.6, -14.6], [125.6, -14.2], [122, -18], [114.2, -21.6],
      ],
    },
    {
      id: 'an',
      name: '南极板块',
      color: '#d8c7a4',
      poly: [
        [-180, -68], [-150, -72], [-120, -71], [-90, -70], [-70, -66], [-62, -63], [-55, -64],
        [-40, -70], [-20, -71], [0, -70], [25, -69], [50, -66], [80, -66], [110, -65.5],
        [140, -66.5], [165, -70], [180, -69], [180, -86], [-180, -86],
      ],
    },
  ];

  const POSES = {
    na: {
      250: { lon: -28, lat: 18, rot: -18 },
      200: { lon: -38, lat: 22, rot: -14 },
      150: { lon: -52, lat: 28, rot: -10 },
      100: { lon: -68, lat: 34, rot: -7 },
      66: { lon: -80, lat: 38, rot: -4 },
      40: { lon: -90, lat: 41, rot: -2 },
      20: { lon: -96, lat: 43, rot: -1 },
      0: { lon: null, lat: null, rot: 0 },
    },
    sa: {
      250: { lon: -8, lat: -18, rot: 22 },
      200: { lon: -14, lat: -20, rot: 16 },
      150: { lon: -24, lat: -20, rot: 10 },
      100: { lon: -36, lat: -18, rot: 6 },
      66: { lon: -46, lat: -17, rot: 3 },
      40: { lon: -52, lat: -16, rot: 1.5 },
      20: { lon: -57, lat: -15.5, rot: 0.6 },
      0: { lon: null, lat: null, rot: 0 },
    },
    af: {
      250: { lon: 18, lat: 2, rot: 8 },
      200: { lon: 20, lat: 1, rot: 6 },
      150: { lon: 22, lat: 2, rot: 4 },
      100: { lon: 22, lat: 3, rot: 2 },
      66: { lon: 21, lat: 4, rot: 1 },
      40: { lon: 20.5, lat: 4.5, rot: 0.4 },
      20: { lon: 20.2, lat: 4.8, rot: 0.2 },
      0: { lon: null, lat: null, rot: 0 },
    },
    eu: {
      250: { lon: 18, lat: 32, rot: -12 },
      200: { lon: 24, lat: 36, rot: -8 },
      150: { lon: 34, lat: 40, rot: -5 },
      100: { lon: 44, lat: 44, rot: -3 },
      66: { lon: 52, lat: 47, rot: -1.5 },
      40: { lon: 56, lat: 48.5, rot: -0.6 },
      20: { lon: 59, lat: 49.4, rot: -0.2 },
      0: { lon: null, lat: null, rot: 0 },
    },
    in: {
      250: { lon: 42, lat: -38, rot: 28 },
      200: { lon: 46, lat: -42, rot: 22 },
      150: { lon: 50, lat: -40, rot: 16 },
      100: { lon: 56, lat: -28, rot: 10 },
      66: { lon: 64, lat: -8, rot: 5 },
      40: { lon: 72, lat: 10, rot: 2 },
      20: { lon: 76, lat: 18, rot: 0.6 },
      0: { lon: null, lat: null, rot: 0 },
    },
    au: {
      250: { lon: 52, lat: -52, rot: -24 },
      200: { lon: 58, lat: -54, rot: -18 },
      150: { lon: 72, lat: -52, rot: -12 },
      100: { lon: 92, lat: -48, rot: -8 },
      66: { lon: 112, lat: -40, rot: -4 },
      40: { lon: 124, lat: -32, rot: -2 },
      20: { lon: 130, lat: -27, rot: -0.6 },
      0: { lon: null, lat: null, rot: 0 },
    },
    an: {
      250: { lon: 0, lat: -62, rot: 0 },
      200: { lon: 0, lat: -66, rot: 0 },
      150: { lon: 0, lat: -70, rot: 0 },
      100: { lon: 0, lat: -74, rot: 0 },
      66: { lon: 0, lat: -78, rot: 0 },
      40: { lon: 0, lat: -80, rot: 0 },
      20: { lon: 0, lat: -81, rot: 0 },
      0: { lon: null, lat: null, rot: 0 },
    },
  };

  const MODERN_CENTROIDS = {};
  for (const land of LANDS) {
    MODERN_CENTROIDS[land.id] = M.centroid(land.poly);
    const pose0 = POSES[land.id][0];
    pose0.lon = MODERN_CENTROIDS[land.id][0];
    pose0.lat = MODERN_CENTROIDS[land.id][1];
  }

  function bracketAge(ageMa) {
    const age = M.clamp(ageMa, 0, 250);
    for (let i = 0; i < KEY_AGES.length - 1; i++) {
      const a0 = KEY_AGES[i];
      const a1 = KEY_AGES[i + 1];
      if (age <= a0 && age >= a1) {
        const t = (a0 - age) / (a0 - a1);
        return { a0, a1, t: M.smoothstep(t) };
      }
    }
    return { a0: 0, a1: 0, t: 1 };
  }

  function poseAt(id, ageMa) {
    const { a0, a1, t } = bracketAge(ageMa);
    const p0 = POSES[id][a0];
    const p1 = POSES[id][a1];
    return {
      lon: M.lerp(p0.lon, p1.lon, t),
      lat: M.lerp(p0.lat, p1.lat, t),
      rot: M.lerp(p0.rot, p1.rot, t),
    };
  }

  function landsAt(ageMa) {
    return LANDS.map((land) => {
      const pose = poseAt(land.id, ageMa);
      const poly = M.transformPolygon(land.poly, MODERN_CENTROIDS[land.id], pose.lon, pose.lat, pose.rot);
      return {
        id: land.id,
        name: land.name,
        color: land.color,
        poly,
        centroid: [pose.lon, pose.lat],
        pose,
      };
    });
  }

  function lerpLine(lineA, lineB, t) {
    const n = Math.max(lineA.length, lineB.length);
    const out = [];
    for (let i = 0; i < n; i++) {
      const ia = Math.round((i / (n - 1)) * (lineA.length - 1));
      const ib = Math.round((i / (n - 1)) * (lineB.length - 1));
      out.push([
        M.lerp(lineA[ia][0], lineB[ib][0], t),
        M.lerp(lineA[ia][1], lineB[ib][1], t),
      ]);
    }
    return out;
  }

  const BOUNDARY_KEYS = {
    mar: {
      id: 'mar',
      name: '大西洋洋中脊',
      type: 'divergent',
      focus: 'atlantic-ridge',
      mode: 'divergent',
      lines: {
        250: [[-12, 40], [-8, 20], [-6, 0], [-4, -20], [-2, -40]],
        150: [[-18, 55], [-22, 30], [-20, 8], [-16, -12], [-12, -32]],
        100: [[-24, 62], [-30, 38], [-28, 12], [-22, -10], [-16, -34]],
        0: [[-18, 72], [-28, 52], [-34, 28], [-30, 8], [-18, -12], [-14, -32], [-8, -48]],
      },
    },
    epr: {
      id: 'epr',
      name: '东太平洋海隆',
      type: 'divergent',
      focus: 'east-pacific-rise',
      mode: 'divergent',
      lines: {
        250: [[-90, 10], [-92, -10], [-94, -30]],
        150: [[-100, 20], [-104, 0], [-108, -22]],
        100: [[-108, 28], [-112, 4], [-114, -20]],
        0: [[-108, 48], [-104, 22], [-102, 8], [-108, -8], [-114, -22], [-112, -40], [-110, -54]],
      },
    },
    himalaya: {
      id: 'himalaya',
      name: '喜马拉雅汇聚带',
      type: 'convergent',
      focus: 'himalaya',
      mode: 'convergent-continent',
      lines: {
        250: [[38, -18], [48, -22], [58, -20]],
        150: [[50, -16], [60, -18], [70, -14]],
        100: [[62, 2], [72, 0], [82, 4]],
        66: [[70, 18], [80, 20], [90, 22]],
        40: [[74, 28], [84, 29], [94, 28]],
        0: [[74, 34], [82, 30.5], [90, 28], [96, 28.4]],
      },
    },
    andes: {
      id: 'andes',
      name: '安第斯俯冲带',
      type: 'convergent',
      focus: 'andes',
      mode: 'convergent-ocean-continent',
      lines: {
        250: [[-20, 4], [-18, -12], [-16, -28]],
        150: [[-36, 2], [-34, -14], [-32, -30]],
        100: [[-50, 4], [-52, -14], [-54, -32]],
        0: [[-78, 8], [-80, -4], [-76, -16], [-72, -30], [-73, -44], [-74, -52]],
      },
    },
    japan: {
      id: 'japan',
      name: '日本—马里亚纳岛弧',
      type: 'convergent',
      focus: 'pacific-sub',
      mode: 'convergent-ocean-ocean',
      lines: {
        250: [[70, 20], [78, 8], [82, -4]],
        150: [[100, 28], [108, 14], [112, 0]],
        100: [[122, 36], [128, 22], [132, 8]],
        0: [[146, 44], [142, 36], [140, 28], [142, 18], [146, 12], [144, 6]],
      },
    },
    aleut: {
      id: 'aleut',
      name: '阿留申俯冲带',
      type: 'convergent',
      focus: 'pacific-sub',
      mode: 'convergent-ocean-continent',
      lines: {
        250: [[20, 48], [8, 46], [-4, 44]],
        150: [[-20, 52], [-40, 50], [-55, 48]],
        100: [[-80, 54], [-110, 52], [-140, 50]],
        0: [[-165, 54], [-175, 52], [175, 51], [165, 53], [155, 55]],
      },
    },
    sanandreas: {
      id: 'sanandreas',
      name: '圣安德烈斯转换断层',
      type: 'transform',
      focus: 'san-andreas',
      mode: 'transform',
      lines: {
        250: [[-18, 28], [-16, 22], [-14, 16]],
        150: [[-48, 32], [-50, 26], [-52, 20]],
        100: [[-78, 36], [-82, 30], [-86, 24]],
        0: [[-124.2, 40.2], [-122.4, 37.6], [-120.4, 35.6], [-118.2, 34], [-116.4, 33.2]],
      },
    },
    alpine: {
      id: 'alpine',
      name: '新西兰阿尔卑斯断层',
      type: 'transform',
      focus: 'alpine-fault',
      mode: 'transform',
      lines: {
        250: [[70, -40], [74, -44], [78, -48]],
        150: [[100, -42], [108, -46], [114, -50]],
        100: [[130, -40], [138, -44], [146, -48]],
        0: [[166.6, -45.2], [168.8, -44.2], [171.4, -42.6], [174, -41.2]],
      },
    },
  };

  function boundaryLineAt(def, ageMa) {
    const ages = Object.keys(def.lines).map(Number).sort((a, b) => b - a);
    const age = M.clamp(ageMa, 0, 250);
    if (age >= ages[0]) return def.lines[ages[0]].map((p) => p.slice());
    if (age <= ages[ages.length - 1]) return def.lines[ages[ages.length - 1]].map((p) => p.slice());
    for (let i = 0; i < ages.length - 1; i++) {
      const a0 = ages[i];
      const a1 = ages[i + 1];
      if (age <= a0 && age >= a1) {
        const t = M.smoothstep((a0 - age) / (a0 - a1));
        return lerpLine(def.lines[a0], def.lines[a1], t);
      }
    }
    return def.lines[0].map((p) => p.slice());
  }

  function boundariesAt(ageMa) {
    return Object.values(BOUNDARY_KEYS).map((def) => ({
      id: def.id,
      name: def.name,
      type: def.type,
      focus: def.focus,
      mode: def.mode,
      line: boundaryLineAt(def, ageMa),
    }));
  }

  const HOTSPOTS = [
    { id: 'hawaii', name: '夏威夷热点', lon: -155.4, lat: 19.4, plate: 'pacific' },
    { id: 'iceland', name: '冰岛热点', lon: -19.0, lat: 64.9, plate: 'ridge' },
    { id: 'yellowstone', name: '黄石热点', lon: -110.6, lat: 44.4, plate: 'na' },
    { id: 'reunion', name: '留尼汪热点', lon: 55.5, lat: -21.1, plate: 'af' },
  ];

  function hawaiiChain(ageMa) {
    const pts = [];
    const n = 9;
    for (let i = 0; i < n; i++) {
      const age = i * 5.2;
      const lon = -155.4 - i * 3.4 - M.clamp(100 - ageMa, 0, 80) * 0.01;
      const lat = 19.4 + i * 2.15;
      pts.push({ lon, lat, ageMyr: age, r: 3.2 - i * 0.18 });
    }
    return pts;
  }

  function historicalQuakes(ageMa, lands) {
    const bounds = boundariesAt(ageMa);
    const quakes = [];
    let k = 0;
    for (const b of bounds) {
      for (let i = 0; i < b.line.length; i++) {
        const p = b.line[i];
        const depth = b.type === 'convergent' ? 18 + ((i * 37 + k * 13) % 520) : 8 + ((i * 11) % 28);
        quakes.push({
          lon: p[0] + Math.sin(k * 1.7) * 0.8,
          lat: p[1] + Math.cos(k * 1.3) * 0.6,
          depth,
          mag: 4.6 + ((k * 17) % 30) / 10,
        });
        k++;
      }
    }
    return quakes;
  }

  function landSeaRatio(ageMa) {
    const lands = landsAt(ageMa);
    let land = 0;
    for (const L of lands) land += M.polygonAreaKm2(L.poly);
    const earth = 4 * Math.PI * M.EARTH_KM * M.EARTH_KM;
    land = M.clamp(land, earth * 0.18, earth * 0.42);
    const sea = earth - land;
    return { landKm2: land, seaKm2: sea, ratio: sea / land, landFrac: land / earth };
  }

  function eraNote(ageMa) {
    if (ageMa >= 230) return '晚二叠世：盘古超大陆尚未全面裂解';
    if (ageMa >= 180) return '侏罗纪：劳亚与冈瓦纳沿特提斯洋分离';
    if (ageMa >= 120) return '早白垩世：南大西洋开始张开';
    if (ageMa >= 80) return '白垩纪：大西洋持续扩张，印度板块北漂';
    if (ageMa >= 23) return '古近纪：印度逼近欧亚，新特提斯闭合';
    if (ageMa >= 2.6) return '新近纪：喜马拉雅强烈隆升，环太平洋火山弧活跃';
    return '现代：七大板块格局与洋中脊—海沟体系';
  }

  function project(lon, lat, w, h) {
    return [((lon + 180) / 360) * w, ((90 - lat) / 180) * h];
  }

  function unproject(x, y, w, h) {
    return [(x / w) * 360 - 180, 90 - (y / h) * 180];
  }

  function antarcticaCoastLat(centroidLat, lon) {
    return Math.min(-56, centroidLat + 11) + 2.2 * Math.sin(lon * 0.07) + 1.1 * Math.sin(lon * 0.19);
  }

  function hitTest(lon, lat, ageMa) {
    const bounds = boundariesAt(ageMa);
    let bestB = null;
    let bestD = 3.2;
    for (const b of bounds) {
      const d = M.distToPolyline(lon, lat, b.line);
      if (d < bestD) {
        bestD = d;
        bestB = b;
      }
    }
    if (bestB) {
      return {
        kind: 'boundary',
        id: bestB.focus,
        label: bestB.name,
        mode: bestB.mode,
        type: bestB.type,
      };
    }
    const lands = landsAt(ageMa);
    for (const L of lands) {
      if (L.id === 'an') {
        if (lat <= antarcticaCoastLat(L.centroid[1], lon)) {
          return { kind: 'plate', id: L.id, label: L.name, mode: null, type: 'plate' };
        }
        continue;
      }
      const copies = [L.poly];
      const lons = L.poly.map((p) => p[0]);
      if (Math.max.apply(null, lons) > 180) copies.push(L.poly.map((p) => [p[0] - 360, p[1]]));
      if (Math.min.apply(null, lons) < -180) copies.push(L.poly.map((p) => [p[0] + 360, p[1]]));
      for (const poly of copies) {
        if (M.pointInPoly(lon, lat, poly)) {
          return { kind: 'plate', id: L.id, label: L.name, mode: null, type: 'plate' };
        }
      }
    }
    return { kind: 'ocean', id: 'ocean', label: '大洋岩石圈', mode: 'divergent', type: 'ocean' };
  }

  function motionVectors(ageMa) {
    const lands = landsAt(ageMa);
    const dt = 4;
    const older = landsAt(M.clamp(ageMa + dt, 0, 250));
    return lands.map((L, i) => {
      const a = older[i].centroid;
      const b = L.centroid;
      return {
        id: L.id,
        lon: L.centroid[0],
        lat: L.centroid[1],
        dLon: M.wrapLon(b[0] - a[0]),
        dLat: b[1] - a[1],
      };
    });
  }

  TS.geo = {
    KEY_AGES,
    LANDS,
    HOTSPOTS,
    landsAt,
    poseAt,
    boundariesAt,
    hawaiiChain,
    historicalQuakes,
    landSeaRatio,
    eraNote,
    project,
    unproject,
    hitTest,
    motionVectors,
    bracketAge,
    antarcticaCoastLat,
  };
})(globalThis);
