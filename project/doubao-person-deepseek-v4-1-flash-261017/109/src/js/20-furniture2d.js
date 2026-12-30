/* ============================================================
   20-furniture2d.js · 9 类建筑平面家具符号绘制
   所有绘制函数在「米」为单位的局部坐标系内作图：
   原点为家具中心，-y 为默认朝前方向；画布已缩放 (px/m)。
   ============================================================ */

const PAL = {
  wood: '#d9a86c',
  woodDark: '#a9794a',
  woodDeep: '#77512e',
  woodLight: '#eac594',
  cream: '#f2ead9',
  white: '#fbf9f4',
  fabric: '#d2c8b7',
  fabricDark: '#b3a795',
  sage: '#8fae93',
  sageDark: '#607e67',
  mustard: '#e6b35c',
  mustardDark: '#b0843d',
  terracotta: '#d8896a',
  terracottaDark: '#a65f45',
  dark: '#273142',
  slate: '#3c4658',
  metal: '#c3cdd9',
  metalDark: '#8794a6',
  glass: '#bfe6f2',
  water: '#8ed7ee',
  green: '#5f9d70',
  greenDark: '#3c7050',
  greenLight: '#93c39c',
  brass: '#e0b56c',
};

function rrPath(c, x, y, w, h, r) {
  const rr = Math.min(Math.abs(r), Math.abs(w) / 2, Math.abs(h) / 2);
  c.beginPath();
  c.moveTo(x + rr, y);
  c.lineTo(x + w - rr, y);
  c.arcTo(x + w, y, x + w, y + rr, rr);
  c.lineTo(x + w, y + h - rr);
  c.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  c.lineTo(x + rr, y + h);
  c.arcTo(x, y + h, x, y + h - rr, rr);
  c.lineTo(x, y + rr);
  c.arcTo(x, y, x + rr, y, rr);
  c.closePath();
}

function fillRR(c, x, y, w, h, r, fill, stroke, lwPX, PX) {
  rrPath(c, x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lwPX * PX; c.stroke(); }
}

function fillCircle(c, x, y, r, fill, stroke, lwPX, PX) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lwPX * PX; c.stroke(); }
}

function fillEllipse(c, x, y, rx, ry, fill, stroke, lwPX, PX, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lwPX * PX; c.stroke(); }
}

function strokeLine(c, x0, y0, x1, y1, color, lwPX, PX, dash) {
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.strokeStyle = color;
  c.lineWidth = lwPX * PX;
  c.lineCap = 'round';
  if (dash) c.setLineDash(dash.map((v) => v * PX));
  c.stroke();
  if (dash) c.setLineDash([]);
}

function strokeCurve(c, x0, y0, cx, cy, x1, y1, color, lwPX, PX) {
  c.beginPath();
  c.moveTo(x0, y0);
  c.quadraticCurveTo(cx, cy, x1, y1);
  c.strokeStyle = color;
  c.lineWidth = lwPX * PX;
  c.lineCap = 'round';
  c.stroke();
}

/** 朝向标识：琥珀色小三角，dir = -1 指向 -y，dir = 1 指向 +y */
function frontMarker(c, x, y, dir, PX, color = '#ffc56e') {
  c.beginPath();
  c.moveTo(x, y + dir * 0.075);
  c.lineTo(x - 0.06, y - dir * 0.015);
  c.lineTo(x + 0.06, y - dir * 0.015);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  c.strokeStyle = 'rgba(26, 19, 10, 0.55)';
  c.lineWidth = 0.8 * PX;
  c.lineJoin = 'round';
  c.stroke();
}

function woodGrain(c, x, y, w, h, PX, horizontal = true, alpha = 0.22, lines = 5) {
  c.save();
  c.strokeStyle = `rgba(104, 68, 36, ${alpha})`;
  c.lineWidth = 0.8 * PX;
  c.lineCap = 'round';
  for (let i = 0; i < lines; i++) {
    const t = (i + 0.5) / lines;
    c.beginPath();
    if (horizontal) {
      const yy = y + h * t;
      c.moveTo(x + w * 0.06, yy);
      c.bezierCurveTo(x + w * 0.34, yy - h * 0.045, x + w * 0.62, yy + h * 0.05, x + w * 0.94, yy);
    } else {
      const xx = x + w * t;
      c.moveTo(xx, y + h * 0.06);
      c.bezierCurveTo(xx - w * 0.045, y + h * 0.34, xx + w * 0.05, y + h * 0.62, xx, y + h * 0.94);
    }
    c.stroke();
  }
  c.restore();
}

/* ------------------------------------------------------------
   1. 双人床 · 1.8 × 2.0 m（床头 -y，朝向 +y）
   ------------------------------------------------------------ */
function drawDoubleBed(c, PX) {
  fillRR(c, -0.86, -0.95, 1.78, 1.98, 0.1, 'rgba(0,0,0,0.28)', null, 0, PX);
  // 床架与床头板
  fillRR(c, -0.9, -1.0, 1.8, 2.0, 0.07, PAL.woodDark, PAL.woodDeep, 1.2, PX);
  fillRR(c, -0.93, -1.03, 1.86, 0.19, 0.06, '#bd8c57', PAL.woodDeep, 1.1, PX);
  strokeLine(c, -0.8, -0.95, 0.8, -0.95, 'rgba(255,255,255,0.3)', 1.5, PX);
  // 床垫
  fillRR(c, -0.82, -0.8, 1.64, 1.72, 0.1, PAL.white, '#cfc5b3', 1.0, PX);
  // 被子与翻折边
  fillRR(c, -0.82, -0.14, 1.64, 0.96, 0.09, PAL.sage, PAL.sageDark, 1.0, PX);
  fillRR(c, -0.82, -0.27, 1.64, 0.18, 0.05, '#b9cfba', null, 0, PX);
  // 绗缝线
  for (const qx of [-0.55, -0.18, 0.18, 0.55]) {
    strokeLine(c, qx, -0.02, qx, 0.72, 'rgba(255,255,255,0.16)', 0.9, PX);
  }
  // 床尾搭毯
  fillRR(c, -0.82, 0.58, 1.64, 0.2, 0.04, PAL.mustard, PAL.mustardDark, 0.8, PX);
  // 枕头
  fillRR(c, -0.74, -0.74, 0.66, 0.42, 0.13, '#f8f2e5', '#cfc4b0', 1.0, PX);
  strokeCurve(c, -0.67, -0.54, -0.41, -0.47, -0.15, -0.54, 'rgba(150,128,98,0.45)', 0.9, PX);
  fillRR(c, 0.08, -0.74, 0.66, 0.42, 0.13, '#f8f2e5', '#cfc4b0', 1.0, PX);
  strokeCurve(c, 0.15, -0.54, 0.41, -0.47, 0.67, -0.54, 'rgba(150,128,98,0.45)', 0.9, PX);
  // 装饰靠枕
  c.save();
  c.translate(0, -0.42);
  c.rotate(-0.1);
  fillRR(c, -0.21, -0.12, 0.42, 0.24, 0.08, PAL.terracotta, PAL.terracottaDark, 0.9, PX);
  strokeLine(c, -0.12, -0.12, -0.12, 0.12, 'rgba(255,255,255,0.22)', 0.8, PX);
  strokeLine(c, 0.12, -0.12, 0.12, 0.12, 'rgba(255,255,255,0.22)', 0.8, PX);
  c.restore();
  frontMarker(c, 0, 1.04, 1, PX);
}

/* ------------------------------------------------------------
   2. L 型沙发 · 2.6 × 1.8 m（靠背 +y，面向 -y，贵妃榻在左）
   ------------------------------------------------------------ */
function drawLSofa(c, PX) {
  // 投影
  fillRR(c, -1.27, -0.87, 1.16, 1.78, 0.12, 'rgba(0,0,0,0.25)', null, 0, PX);
  fillRR(c, -0.11, -0.02, 1.4, 0.92, 0.12, 'rgba(0,0,0,0.25)', null, 0, PX);
  // 底座
  fillRR(c, -1.3, -0.9, 1.16, 1.8, 0.13, '#c9beac', '#8a7f6d', 1.2, PX);
  fillRR(c, -0.14, -0.05, 1.44, 0.95, 0.13, '#c9beac', '#8a7f6d', 1.2, PX);
  // 靠背横条
  fillRR(c, -1.3, 0.57, 2.6, 0.33, 0.1, '#b4a894', '#857a68', 1.2, PX);
  // 靠背软垫 × 3
  for (const bx of [-1.21, -0.4, 0.41]) {
    fillRR(c, bx, 0.51, 0.79, 0.27, 0.08, '#d5cbb9', '#9d917e', 0.9, PX);
  }
  // 贵妃榻坐垫
  fillRR(c, -1.18, -0.84, 0.96, 1.38, 0.12, '#f0e8d8', '#a29683', 1.0, PX);
  strokeLine(c, -1.12, -0.1, -0.28, -0.1, 'rgba(120,104,82,0.28)', 0.9, PX);
  // 左侧扶手
  fillRR(c, -1.3, -0.86, 0.13, 1.45, 0.05, '#bfb3a0', '#857a68', 1.0, PX);
  // 主座双坐垫
  fillRR(c, -0.03, -0.03, 0.54, 0.57, 0.1, '#f0e8d8', '#a29683', 1.0, PX);
  fillRR(c, 0.54, -0.03, 0.54, 0.57, 0.1, '#f0e8d8', '#a29683', 1.0, PX);
  // 右侧扶手
  fillRR(c, 1.08, -0.05, 0.22, 0.94, 0.08, '#bfb3a0', '#857a68', 1.2, PX);
  // 抱枕
  c.save();
  c.translate(-0.74, 0.26);
  c.rotate(-0.16);
  fillRR(c, -0.19, -0.19, 0.38, 0.38, 0.1, PAL.mustard, PAL.mustardDark, 1.0, PX);
  fillCircle(c, 0, 0, 0.035, 'rgba(255,255,255,0.3)', null, 0, PX);
  c.restore();
  c.save();
  c.translate(0.84, 0.26);
  c.rotate(0.18);
  fillRR(c, -0.17, -0.17, 0.34, 0.34, 0.09, PAL.sage, PAL.sageDark, 1.0, PX);
  fillCircle(c, 0, 0, 0.03, 'rgba(255,255,255,0.28)', null, 0, PX);
  c.restore();
  // 朝向标识（放在 L 型内侧空角）
  frontMarker(c, 0.56, -0.15, -1, PX);
}

/* ------------------------------------------------------------
   3. 茶几 · 1.2 × 0.6 m
   ------------------------------------------------------------ */
function drawCoffeeTable(c, PX) {
  fillRR(c, -0.56, -0.26, 1.18, 0.6, 0.09, 'rgba(0,0,0,0.25)', null, 0, PX);
  fillRR(c, -0.6, -0.3, 1.2, 0.6, 0.09, PAL.wood, PAL.woodDeep, 1.3, PX);
  woodGrain(c, -0.56, -0.26, 1.12, 0.52, PX, true, 0.2, 5);
  // 玻璃台面区域
  fillRR(c, -0.48, -0.21, 0.96, 0.42, 0.06, 'rgba(190,233,240,0.32)', 'rgba(255,255,255,0.28)', 0.9, PX);
  // 杂志书叠
  fillRR(c, -0.45, -0.16, 0.3, 0.22, 0.02, PAL.terracotta, PAL.terracottaDark, 0.8, PX);
  fillRR(c, -0.42, -0.13, 0.24, 0.16, 0.015, PAL.cream, null, 0, PX);
  strokeLine(c, -0.37, -0.06, -0.23, -0.06, 'rgba(120,104,82,0.5)', 0.8, PX);
  // 咖啡杯
  fillCircle(c, 0.27, 0.02, 0.075, PAL.white, '#c5bcab', 1.0, PX);
  fillCircle(c, 0.27, 0.02, 0.048, '#6b4a32', null, 0, PX);
  c.beginPath();
  c.arc(0.345, 0.02, 0.035, -Math.PI * 0.45, Math.PI * 0.45);
  c.strokeStyle = PAL.white;
  c.lineWidth = 1.6 * PX;
  c.stroke();
  // 小托盘绿植
  fillCircle(c, 0.02, -0.05, 0.085, '#dcd5c7', '#9e9280', 0.9, PX);
  fillCircle(c, -0.01, -0.07, 0.032, PAL.green, null, 0, PX);
  fillCircle(c, 0.04, -0.06, 0.028, PAL.greenLight, null, 0, PX);
  fillCircle(c, 0.01, -0.015, 0.025, PAL.greenDark, null, 0, PX);
  frontMarker(c, 0, -0.39, -1, PX);
}

/* ------------------------------------------------------------
   4. 餐桌椅组 · 1.5 × 1.9 m（桌 1.4 × 0.8 m，四把餐椅）
   ------------------------------------------------------------ */
function drawDiningSet(c, PX) {
  const chair = (cx, cy, backDir) => {
    fillRR(c, cx - 0.21, cy - 0.21, 0.42, 0.42, 0.1, 'rgba(0,0,0,0.2)', null, 0, PX);
    fillRR(c, cx - 0.21, cy - 0.19, 0.42, 0.38, 0.09, PAL.sage, PAL.sageDark, 1.0, PX);
    strokeCurve(c, cx - 0.12, cy, cx, cy + backDir * 0.06, cx + 0.12, cy, 'rgba(255,255,255,0.26)', 0.8, PX);
    const by = backDir < 0 ? cy - 0.33 : cy + 0.25;
    fillRR(c, cx - 0.24, by, 0.48, 0.1, 0.05, PAL.woodDark, PAL.woodDeep, 1.0, PX);
  };
  chair(-0.38, -0.62, -1);
  chair(0.38, -0.62, -1);
  chair(-0.38, 0.62, 1);
  chair(0.38, 0.62, 1);
  // 桌面投影
  fillRR(c, -0.66, -0.37, 1.42, 0.82, 0.07, 'rgba(0,0,0,0.28)', null, 0, PX);
  // 桌面
  fillRR(c, -0.7, -0.4, 1.4, 0.8, 0.07, PAL.wood, PAL.woodDeep, 1.4, PX);
  woodGrain(c, -0.64, -0.34, 1.28, 0.68, PX, true, 0.22, 6);
  // 桌旗
  fillRR(c, -0.1, -0.4, 0.2, 0.8, 0.02, 'rgba(143,174,147,0.62)', 'rgba(255,255,255,0.2)', 0.7, PX);
  // 四套餐垫与餐盘
  for (const [px, py] of [[-0.4, -0.23], [0.4, -0.23], [-0.4, 0.23], [0.4, 0.23]]) {
    fillRR(c, px - 0.17, py - 0.13, 0.34, 0.26, 0.04, 'rgba(245,240,228,0.55)', 'rgba(255,255,255,0.25)', 0.7, PX);
    fillCircle(c, px, py, 0.1, '#faf6ee', '#c2b7a2', 0.9, PX);
    fillCircle(c, px, py, 0.06, 'rgba(0,0,0,0.06)', '#d6ccb9', 0.7, PX);
  }
  // 中心果盘
  fillCircle(c, 0, 0, 0.115, '#efe6d5', '#b8ac98', 1.0, PX);
  fillCircle(c, -0.04, -0.02, 0.042, PAL.terracotta, null, 0, PX);
  fillCircle(c, 0.04, -0.025, 0.038, PAL.mustard, null, 0, PX);
  fillCircle(c, 0.015, 0.045, 0.04, '#7fae78', null, 0, PX);
  fillCircle(c, -0.05, 0.04, 0.032, '#e7c37e', null, 0, PX);
  frontMarker(c, 0, -1.0, -1, PX);
}

/* ------------------------------------------------------------
   5. 书桌电脑 · 1.4 × 1.2 m（显示器在 -y 靠墙，座椅在 +y）
   ------------------------------------------------------------ */
function drawDeskComputer(c, PX) {
  // 桌面
  fillRR(c, -0.68, -0.48, 1.38, 0.64, 0.06, 'rgba(0,0,0,0.25)', null, 0, PX);
  fillRR(c, -0.7, -0.5, 1.4, 0.62, 0.06, PAL.wood, PAL.woodDeep, 1.3, PX);
  woodGrain(c, -0.64, -0.44, 1.28, 0.5, PX, true, 0.2, 5);
  // 桌垫
  fillRR(c, -0.32, -0.3, 0.64, 0.28, 0.04, PAL.slate, '#232c3a', 0.9, PX);
  // 显示器（俯视窄条）与屏光
  fillRR(c, -0.36, -0.45, 0.72, 0.09, 0.03, '#1d2634', '#0e1520', 1.0, PX);
  strokeLine(c, -0.31, -0.405, 0.31, -0.405, 'rgba(120,205,255,0.75)', 1.6, PX);
  fillRR(c, -0.04, -0.37, 0.08, 0.07, 0.02, '#5a667a', null, 0, PX);
  // 键盘
  fillRR(c, -0.28, -0.23, 0.56, 0.16, 0.03, '#e9edf4', '#96a2b4', 0.9, PX);
  for (let i = 0; i < 5; i++) {
    strokeLine(c, -0.22 + i * 0.1, -0.2, -0.22 + i * 0.1, -0.1, 'rgba(88,102,124,0.55)', 0.8, PX);
  }
  strokeLine(c, -0.23, -0.15, 0.23, -0.15, 'rgba(88,102,124,0.4)', 0.7, PX);
  // 鼠标
  fillEllipse(c, 0.38, -0.14, 0.055, 0.088, PAL.cream, '#96a2b4', 0.9, PX);
  // 笔记本与笔
  c.save();
  c.translate(0.5, -0.34);
  c.rotate(0.12);
  fillRR(c, -0.09, -0.12, 0.18, 0.24, 0.02, PAL.terracotta, PAL.terracottaDark, 0.8, PX);
  strokeLine(c, -0.05, -0.04, 0.05, -0.04, 'rgba(255,255,255,0.5)', 0.8, PX);
  strokeLine(c, -0.05, 0.02, 0.03, 0.02, 'rgba(255,255,255,0.4)', 0.8, PX);
  c.restore();
  // 台灯
  fillCircle(c, -0.55, -0.34, 0.105, 'rgba(255,205,125,0.28)', null, 0, PX);
  fillCircle(c, -0.55, -0.34, 0.07, '#fff1d4', '#d9a85c', 1.0, PX);
  fillCircle(c, -0.55, -0.34, 0.025, PAL.dark, null, 0, PX);
  strokeLine(c, -0.52, -0.31, -0.45, -0.24, PAL.dark, 2.0, PX);
  // 人体工学椅
  fillEllipse(c, 0, 0.33, 0.28, 0.29, 'rgba(0,0,0,0.22)', null, 0, PX);
  fillRR(c, -0.25, 0.1, 0.5, 0.46, 0.12, PAL.fabric, '#8f8473', 1.0, PX);
  strokeCurve(c, -0.17, 0.25, 0, 0.3, 0.17, 0.25, 'rgba(255,255,255,0.35)', 0.9, PX);
  fillRR(c, -0.25, 0.47, 0.5, 0.14, 0.06, PAL.sageDark, '#4f6c57', 1.0, PX);
  frontMarker(c, 0, 0.63, 1, PX);
}

/* ------------------------------------------------------------
   6. 浴缸 · 1.7 × 0.8 m
   ------------------------------------------------------------ */
function drawBathtub(c, PX) {
  fillRR(c, -0.82, -0.37, 1.7, 0.8, 0.26, 'rgba(0,0,0,0.25)', null, 0, PX);
  fillRR(c, -0.85, -0.4, 1.7, 0.8, 0.24, PAL.white, '#c2bcae', 1.4, PX);
  // 缸内水面
  fillRR(c, -0.75, -0.3, 1.5, 0.6, 0.2, PAL.water, '#74bdd6', 1.1, PX);
  // 水波纹
  strokeCurve(c, -0.52, -0.13, -0.32, -0.19, -0.12, -0.13, 'rgba(255,255,255,0.6)', 1.0, PX);
  strokeCurve(c, -0.42, -0.01, -0.14, -0.06, 0.12, -0.01, 'rgba(255,255,255,0.42)', 0.9, PX);
  strokeCurve(c, 0.12, 0.13, 0.3, 0.08, 0.48, 0.13, 'rgba(255,255,255,0.42)', 0.9, PX);
  // 泡泡
  fillCircle(c, -0.36, 0.12, 0.052, 'rgba(255,255,255,0.78)', 'rgba(255,255,255,0.9)', 0.7, PX);
  fillCircle(c, -0.23, 0.17, 0.033, 'rgba(255,255,255,0.72)', null, 0, PX);
  fillCircle(c, -0.46, 0.17, 0.027, 'rgba(255,255,255,0.65)', null, 0, PX);
  fillCircle(c, 0.24, -0.16, 0.03, 'rgba(255,255,255,0.65)', null, 0, PX);
  // 排水口
  fillCircle(c, 0.55, 0.0, 0.046, '#c9d3df', '#8794a5', 1.0, PX);
  fillCircle(c, 0.55, 0.0, 0.02, '#5c6776', null, 0, PX);
  // 龙头
  fillRR(c, -0.82, -0.07, 0.11, 0.14, 0.035, '#d4dce6', '#8794a5', 1.0, PX);
  strokeLine(c, -0.78, 0.0, -0.65, 0.0, '#d4dce6', 3.0, PX);
  fillCircle(c, -0.64, 0.0, 0.032, '#d4dce6', '#8794a5', 0.8, PX);
  // 卷起的毛巾
  fillRR(c, 0.63, -0.35, 0.16, 0.23, 0.06, PAL.cream, '#c7bca8', 1.0, PX);
  strokeCurve(c, 0.68, -0.31, 0.69, -0.23, 0.68, -0.16, 'rgba(150,130,100,0.4)', 0.8, PX);
  frontMarker(c, 0, -0.48, -1, PX);
}

/* ------------------------------------------------------------
   7. 马桶 · 0.45 × 0.7 m（水箱在 +y 靠墙，坐便朝 -y）
   ------------------------------------------------------------ */
function drawToilet(c, PX) {
  fillEllipse(c, 0, -0.05, 0.22, 0.31, 'rgba(0,0,0,0.22)', null, 0, PX);
  // 水箱
  fillRR(c, -0.21, 0.13, 0.42, 0.22, 0.06, PAL.white, '#bdb7a8', 1.3, PX);
  strokeLine(c, -0.16, 0.19, 0.16, 0.19, 'rgba(0,0,0,0.08)', 1.0, PX);
  fillCircle(c, 0, 0.21, 0.026, '#cdd7e2', '#8794a5', 0.8, PX);
  // 坐便圈
  fillEllipse(c, 0, -0.06, 0.19, 0.27, PAL.white, '#bdb7a8', 1.4, PX);
  fillEllipse(c, 0, -0.08, 0.152, 0.225, '#eef4f8', '#b3bec9', 1.0, PX);
  fillEllipse(c, 0, -0.1, 0.108, 0.16, PAL.glass, '#93c3d3', 0.9, PX);
  fillEllipse(c, 0, -0.16, 0.036, 0.052, 'rgba(255,255,255,0.5)', null, 0, PX);
  frontMarker(c, 0, -0.43, -1, PX);
}

/* ------------------------------------------------------------
   8. 绿植盆栽 · 0.6 × 0.6 m
   ------------------------------------------------------------ */
function drawPlant(c, PX) {
  fillCircle(c, 0.035, 0.045, 0.235, 'rgba(0,0,0,0.25)', null, 0, PX);
  // 叶片
  const leaf = (ang, len, wid, color) => {
    c.save();
    c.rotate(ang);
    c.beginPath();
    c.moveTo(0.015, 0);
    c.bezierCurveTo(len * 0.35, -wid, len * 0.88, -wid * 0.72, len, 0);
    c.bezierCurveTo(len * 0.88, wid * 0.72, len * 0.35, wid, 0.015, 0);
    c.closePath();
    c.fillStyle = color;
    c.fill();
    c.strokeStyle = 'rgba(20, 48, 32, 0.72)';
    c.lineWidth = 0.9 * PX;
    c.stroke();
    c.beginPath();
    c.moveTo(0.03, 0);
    c.lineTo(len * 0.86, 0);
    c.strokeStyle = 'rgba(255,255,255,0.2)';
    c.lineWidth = 0.7 * PX;
    c.stroke();
    c.restore();
  };
  for (let i = 0; i < 8; i++) {
    leaf((i * 45 + 10) * DEG, 0.292, 0.082, i % 2 ? PAL.greenDark : PAL.green);
  }
  for (let i = 0; i < 6; i++) {
    leaf((i * 60 + 42) * DEG, 0.21, 0.066, i % 2 ? PAL.greenLight : '#6faa7c');
  }
  // 陶盆
  fillCircle(c, 0, 0, 0.165, '#b97b58', '#84543a', 1.3, PX);
  fillCircle(c, 0, 0, 0.128, '#5a4636', null, 0, PX);
  fillCircle(c, 0, 0, 0.092, '#6e5742', null, 0, PX);
  fillCircle(c, 0, 0, 0.045, '#8ec49a', null, 0, PX);
  frontMarker(c, 0, -0.37, -1, PX);
}

/* ------------------------------------------------------------
   9. 暖光落地灯 · 0.45 × 0.45 m
   ------------------------------------------------------------ */
function drawFloorLamp(c, PX) {
  // 暖光光晕
  const gr = c.createRadialGradient(0, 0, 0.02, 0, 0, 0.45);
  gr.addColorStop(0, 'rgba(255,210,135,0.58)');
  gr.addColorStop(0.42, 'rgba(255,190,100,0.2)');
  gr.addColorStop(1, 'rgba(255,190,100,0)');
  c.fillStyle = gr;
  c.beginPath();
  c.arc(0, 0, 0.45, 0, Math.PI * 2);
  c.fill();
  // 底座与放射纹
  fillCircle(c, 0, 0, 0.155, 'rgba(52, 44, 34, 0.55)', 'rgba(255,196,120,0.55)', 1.2, PX);
  for (let i = 0; i < 8; i++) {
    const a = (i * 45 + 22.5) * DEG;
    strokeLine(c, Math.cos(a) * 0.13, Math.sin(a) * 0.13, Math.cos(a) * 0.21, Math.sin(a) * 0.21, 'rgba(255,202,128,0.56)', 1.2, PX);
  }
  // 灯罩
  const g2 = c.createRadialGradient(0, 0, 0.01, 0, 0, 0.12);
  g2.addColorStop(0, '#fff9e8');
  g2.addColorStop(0.55, '#ffe2a8');
  g2.addColorStop(1, '#efb25c');
  c.fillStyle = g2;
  c.beginPath();
  c.arc(0, 0, 0.115, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#dba24e';
  c.lineWidth = 1.2 * PX;
  c.stroke();
  fillCircle(c, 0, 0, 0.032, '#fffdf5', null, 0, PX);
  frontMarker(c, 0, -0.36, -1, PX, '#ffd28a');
}

const FURNITURE_DRAWERS = {
  doubleBed: drawDoubleBed,
  lSofa: drawLSofa,
  coffeeTable: drawCoffeeTable,
  diningSet: drawDiningSet,
  deskComputer: drawDeskComputer,
  bathtub: drawBathtub,
  toilet: drawToilet,
  plant: drawPlant,
  floorLamp: drawFloorLamp,
};

/** 在独立小画布上绘制家具库图标 */
function renderPaletteIcon(canvasEl, typeId) {
  const t = FURNITURE_TYPES[typeId];
  if (!t || !FURNITURE_DRAWERS[typeId]) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = 44;
  canvasEl.width = W * dpr;
  canvasEl.height = W * dpr;
  canvasEl.style.width = `${W}px`;
  canvasEl.style.height = `${W}px`;
  const g = canvasEl.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, W);
  const span = Math.max(t.w, t.d) * 1.14;
  const s = W / span;
  g.save();
  g.translate(W / 2, W / 2);
  g.scale(s, s);
  g.lineJoin = 'round';
  FURNITURE_DRAWERS[typeId](g, 1 / s);
  g.restore();
}