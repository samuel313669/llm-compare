export const LEVELS = [
  {
    id: 0,
    badge: "第 1 关 · 初试小溪",
    name: "初试小溪",
    desc: "跨度 8m · 单轿车通行 · 用三角桁架均匀传递弯矩至两岸锚点",
    budget: 3200,
    starThresholds: [2750, 3000, 3200],
    waterY: -3.6,
    worldBounds: { minX: -9.5, maxX: 9.5, minY: -4.8, maxY: 5.5 },
    leftDeckY: 0,
    rightDeckY: 0,
    leftSpanX: -4,
    rightSpanX: 4,
    finishX: 6.4,
    spawnX: -7.0,
    pier: null,
    anchors: [
      { id: "aL0", x: -4, y: 0, fixed: true },
      { id: "aL1", x: -4, y: -2, fixed: true },
      { id: "aR0", x: 4, y: 0, fixed: true },
      { id: "aR1", x: 4, y: -2, fixed: true }
    ],
    fleet: [{ type: "sedan", delay: 0.15 }],
    demoBridge: {
      nodes: [
        { id: "n1", x: -2, y: 0 },
        { id: "n2", x: 0, y: 0 },
        { id: "n3", x: 2, y: 0 },
        { id: "n4", x: -2, y: 1.5 },
        { id: "n5", x: 0, y: 1.5 },
        { id: "n6", x: 2, y: 1.5 }
      ],
      members: [
        ["aL0", "n1", "road"], ["n1", "n2", "road"], ["n2", "n3", "road"], ["n3", "aR0", "road"],
        ["aL0", "n4", "wood"], ["n4", "n5", "wood"], ["n5", "n6", "wood"], ["n6", "aR0", "wood"],
        ["n1", "n4", "wood"], ["n2", "n5", "wood"], ["n3", "n6", "wood"],
        ["n4", "n2", "wood"], ["n2", "n6", "wood"]
      ]
    }
  },
  {
    id: 1,
    badge: "第 2 关 · 峡谷中墩",
    name: "峡谷中墩",
    desc: "跨度 14m · 河心石墩固定锚点 · 双车先后连续压测",
    budget: 5600,
    starThresholds: [4950, 5250, 5600],
    waterY: -3.9,
    worldBounds: { minX: -12.5, maxX: 12.5, minY: -5.2, maxY: 6.2 },
    leftDeckY: 0,
    rightDeckY: 0,
    leftSpanX: -7,
    rightSpanX: 7,
    finishX: 9.4,
    spawnX: -9.8,
    pier: { x1: -1.4, x2: 1.4, topY: -2.0 },
    anchors: [
      { id: "aL0", x: -7, y: 0, fixed: true },
      { id: "aL1", x: -7, y: -2, fixed: true },
      { id: "aP0", x: -1, y: -2, fixed: true },
      { id: "aP1", x: 1, y: -2, fixed: true },
      { id: "aR0", x: 7, y: 0, fixed: true },
      { id: "aR1", x: 7, y: -2, fixed: true }
    ],
    fleet: [
      { type: "sedan", delay: 0.1 },
      { type: "van", delay: 3.1 }
    ],
    demoBridge: {
      nodes: [
        { id: "d1", x: -5, y: 0 },
        { id: "d2", x: -3, y: 0 },
        { id: "d3", x: -1, y: 0 },
        { id: "d4", x: 1, y: 0 },
        { id: "d5", x: 3, y: 0 },
        { id: "d6", x: 5, y: 0 },
        { id: "u1", x: -5, y: 1.5 },
        { id: "u2", x: -3, y: 1.5 },
        { id: "u3", x: 3, y: 1.5 },
        { id: "u4", x: 5, y: 1.5 }
      ],
      members: [
        ["aL0", "d1", "road"], ["d1", "d2", "road"], ["d2", "d3", "road"],
        ["d3", "d4", "road"], ["d4", "d5", "road"], ["d5", "d6", "road"], ["d6", "aR0", "road"],
        ["aL0", "u1", "wood"], ["u1", "d1", "wood"], ["u1", "u2", "wood"],
        ["u1", "d2", "wood"], ["u2", "d2", "wood"], ["u2", "d3", "wood"],
        ["aP0", "d2", "wood"], ["aP0", "d3", "wood"], ["aP0", "d4", "wood"],
        ["aP1", "d4", "wood"], ["aP1", "d5", "wood"],
        ["d4", "u3", "wood"], ["u3", "d5", "wood"], ["u3", "u4", "wood"],
        ["d5", "u4", "wood"], ["u4", "d6", "wood"], ["u4", "aR0", "wood"]
      ]
    }
  },
  {
    id: 2,
    badge: "第 3 关 · 斜拉巨跨",
    name: "斜拉巨跨",
    desc: "无中墩 16m 长跨 · 高强钢塔 + 仅受拉悬索钢缆挑战",
    budget: 9200,
    starThresholds: [8550, 8900, 9200],
    waterY: -4.2,
    worldBounds: { minX: -14.0, maxX: 14.0, minY: -5.4, maxY: 7.4 },
    leftDeckY: 0,
    rightDeckY: 0,
    leftSpanX: -8,
    rightSpanX: 8,
    finishX: 10.6,
    spawnX: -11.8,
    pier: null,
    anchors: [
      { id: "aLB", x: -10, y: 0, fixed: true },
      { id: "aL0", x: -8, y: 0, fixed: true },
      { id: "aL1", x: -8, y: -2, fixed: true },
      { id: "aR0", x: 8, y: 0, fixed: true },
      { id: "aR1", x: 8, y: -2, fixed: true },
      { id: "aRB", x: 10, y: 0, fixed: true }
    ],
    fleet: [{ type: "van", delay: 0.15 }],
    demoBridge: {
      nodes: [
        { id: "d1", x: -6, y: 0 },
        { id: "d2", x: -4, y: 0 },
        { id: "d3", x: -2, y: 0 },
        { id: "d4", x: 0, y: 0 },
        { id: "d5", x: 2, y: 0 },
        { id: "d6", x: 4, y: 0 },
        { id: "d7", x: 6, y: 0 },
        { id: "tL", x: -8, y: 4.0 },
        { id: "tR", x: 8, y: 4.0 },
        { id: "b1", x: -4, y: -1.0 },
        { id: "b2", x: 0, y: -1.0 },
        { id: "b3", x: 4, y: -1.0 }
      ],
      members: [
        ["aL0", "d1", "road"], ["d1", "d2", "road"], ["d2", "d3", "road"], ["d3", "d4", "road"],
        ["d4", "d5", "road"], ["d5", "d6", "road"], ["d6", "d7", "road"], ["d7", "aR0", "road"],
        // Twin Steel Pylons
        ["aL0", "tL", "steel"],
        ["aR0", "tR", "steel"],
        // Backstay Cables (tension-only!)
        ["aLB", "tL", "cable"],
        ["aRB", "tR", "cable"],
        // Fan Stay Cables
        ["tL", "d2", "cable"], ["tL", "d3", "cable"], ["tL", "d4", "cable"],
        ["tR", "d6", "cable"], ["tR", "d5", "cable"], ["tR", "d4", "cable"],
        // Under-deck light wood stiffening truss
        ["aL1", "d1", "wood"], ["d1", "b1", "wood"], ["b1", "d2", "wood"], ["b1", "d3", "wood"],
        ["d3", "b2", "wood"], ["b2", "d4", "wood"], ["b2", "d5", "wood"],
        ["d5", "b3", "wood"], ["b3", "d6", "wood"], ["b3", "d7", "wood"], ["d7", "aR1", "wood"],
        ["b1", "b2", "wood"], ["b2", "b3", "wood"]
      ]
    }
  },
  {
    id: 3,
    badge: "第 4 关 · 重卡坡道",
    name: "重卡坡道",
    desc: "高低落差 3m 斜坡跨度 12m · 4.8t 双轴重型卡车爬坡压测",
    budget: 9400,
    starThresholds: [8600, 9000, 9400],
    waterY: -4.2,
    worldBounds: { minX: -11.5, maxX: 11.5, minY: -5.4, maxY: 6.4 },
    leftDeckY: -1.0,
    rightDeckY: 2.0,
    leftSpanX: -6,
    rightSpanX: 6,
    finishX: 8.4,
    spawnX: -9.0,
    pier: null,
    anchors: [
      { id: "aL0", x: -6, y: -1.0, fixed: true },
      { id: "aL1", x: -6, y: -3.0, fixed: true },
      { id: "aR0", x: 6, y: 2.0, fixed: true },
      { id: "aR1", x: 6, y: 0.0, fixed: true }
    ],
    fleet: [{ type: "truck", delay: 0.15 }],
    demoBridge: {
      nodes: [
        { id: "r1", x: -4, y: -0.5 },
        { id: "r2", x: -2, y: 0.0 },
        { id: "r3", x: 0, y: 0.5 },
        { id: "r4", x: 2, y: 1.0 },
        { id: "r5", x: 4, y: 1.5 },
        { id: "s1", x: -4, y: -2.0 },
        { id: "s2", x: -2, y: -1.5 },
        { id: "s3", x: 0, y: -1.0 },
        { id: "s4", x: 2, y: -0.5 },
        { id: "s5", x: 4, y: 0.0 }
      ],
      members: [
        // Sloped Road Ramp
        ["aL0", "r1", "road"], ["r1", "r2", "road"], ["r2", "r3", "road"],
        ["r3", "r4", "road"], ["r4", "r5", "road"], ["r5", "aR0", "road"],
        // Lower Steel Compression Arch
        ["aL1", "s1", "steel"], ["s1", "s2", "steel"], ["s2", "s3", "steel"],
        ["s3", "s4", "steel"], ["s4", "s5", "steel"], ["s5", "aR1", "steel"],
        // Heavy Truck Webs (Steel main struts/diagonals + Wood secondary diagonals)
        ["aL0", "s1", "steel"], ["s1", "r1", "steel"],
        ["r1", "s2", "steel"], ["s2", "r2", "steel"],
        ["r2", "s3", "wood"], ["s3", "r3", "steel"],
        ["s3", "r4", "steel"], ["r4", "s4", "steel"],
        ["s4", "r5", "steel"], ["r5", "s5", "steel"],
        ["s5", "aR0", "steel"]
      ]
    }
  }
];
