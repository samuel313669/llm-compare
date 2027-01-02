const wallBox = (x1, y1, x2, y2, thick = 0.16) => {
  const cx = (x1 + x2) * 0.5;
  const cy = (y1 + y2) * 0.5;
  const len = Math.hypot(x2 - x1, y2 - y1);
  const ang = Math.atan2(y2 - y1, x2 - x1);
  return {
    kind: "rect",
    isWall: true,
    movable: false,
    dynamic: false,
    x: cx,
    y: cy,
    w: len + thick * 0.5,
    h: thick,
    angle: ang,
    color: "#475569",
    label: "",
  };
};

const rectFurn = (id, label, x, y, w, h, angle, color, style = "wood", movable = true) => ({
  id,
  kind: "rect",
  isWall: false,
  movable,
  dynamic: false,
  label,
  x,
  y,
  w,
  h,
  angle,
  color,
  style,
});

const circFurn = (id, label, x, y, r, color, style = "round", movable = true) => ({
  id,
  kind: "circle",
  isWall: false,
  movable,
  dynamic: false,
  label,
  x,
  y,
  r,
  color,
  style,
});

export const PRESETS = {
  apartment: {
    name: "标准两居室公寓",
    summary: "客厅 · 主卧 · 书房 · 厨房走廊 · 门洞",
    dock: { x: 1.05, y: 7.56, angle: -Math.PI / 2, approachX: 1.05, approachY: 7.05 },
    start: { x: 1.05, y: 7.02, theta: 0.0 },
    walls: [
      wallBox(0.16, 0.16, 11.84, 0.16, 0.18),
      wallBox(11.84, 0.16, 11.84, 7.84, 0.18),
      wallBox(11.84, 7.84, 0.16, 7.84, 0.18),
      wallBox(0.16, 7.84, 0.16, 0.16, 0.18),
      wallBox(0.16, 3.45, 3.35, 3.45, 0.15),
      wallBox(4.45, 3.45, 5.10, 3.45, 0.15),
      wallBox(5.10, 0.16, 5.10, 3.45, 0.15),
      wallBox(5.10, 3.45, 5.85, 3.45, 0.15),
      wallBox(6.95, 3.45, 9.15, 3.45, 0.15),
      wallBox(9.15, 0.16, 9.15, 3.45, 0.15),
      wallBox(9.15, 3.95, 9.75, 3.95, 0.15),
      wallBox(10.85, 3.95, 11.84, 3.95, 0.15),
      wallBox(6.45, 5.85, 6.45, 7.84, 0.15),
    ],
    furniture: [
      rectFurn("sofa-main", "沙发", 2.35, 4.95, 2.10, 0.82, 0, "#3b5978", "sofa"),
      circFurn("dining-tbl", "圆餐桌", 9.15, 5.75, 0.62, "#a16e44", "wood"),
    ],
  },
  lstudio: {
    name: "复杂 L 型工作室",
    summary: "L型走廊 · 开放办公区 · 会议室",
    dock: { x: 1.05, y: 7.56, angle: -Math.PI / 2 },
    start: { x: 1.05, y: 7.02, theta: 0.0 },
    walls: [
      wallBox(0.16, 0.16, 6.20, 0.16, 0.18),
      wallBox(6.20, 0.16, 6.20, 3.85, 0.18),
      wallBox(6.20, 3.85, 11.84, 3.85, 0.18),
      wallBox(11.84, 3.85, 11.84, 7.84, 0.18),
      wallBox(11.84, 7.84, 0.16, 7.84, 0.18),
      wallBox(0.16, 7.84, 0.16, 0.16, 0.18),
    ],
    furniture: [rectFurn("workbench-1", "工位A", 2.05, 5.15, 1.75, 0.65, 0, "#855e3c", "desk")],
  },
  cafe: {
    name: "密集桌椅咖啡馆",
    summary: "吧台区 · 卡座 · 密集散座",
    dock: { x: 1.05, y: 7.56, angle: -Math.PI / 2 },
    start: { x: 1.05, y: 7.02, theta: 0.0 },
    walls: [
      wallBox(0.16, 0.16, 11.84, 0.16, 0.18),
      wallBox(11.84, 0.16, 11.84, 7.84, 0.18),
      wallBox(11.84, 7.84, 0.16, 7.84, 0.18),
      wallBox(0.16, 7.84, 0.16, 0.16, 0.18),
    ],
    furniture: [circFurn("ctbl-1", "圆桌1", 5.25, 1.75, 0.42, "#a16e44", "wood")],
  },
};

export const PRESET_KEYS = Object.keys(PRESETS);