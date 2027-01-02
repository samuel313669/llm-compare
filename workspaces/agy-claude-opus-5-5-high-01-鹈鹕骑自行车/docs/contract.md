# 实现契约（Implementation Contract）

本文件把 `docs/plan.md` 的需求拆成 5 个阶段，并定义实现（`pelican-bicycle.html`）与测试（`tests/`）之间共享的 DOM / JS 接口。
实现与测试都必须严格遵守本契约。

## 阶段划分

| 阶段 | 内容 | 对应 plan.md | 测试文件 |
|---|---|---|---|
| 1 | 单文件骨架、响应式居中、背景（天空/太阳/云/海/浪/公路/虚线）、JS API 骨架 | 4（居中响应式、单文件）、3（背景元素存在） | `tests/test_phase1_scene.py` |
| 2 | 自行车结构：带辐条车轮、三角车架、车座、车把、牙盘、链条、曲柄、脚踏；无穿模、无悬空 | 2 | `tests/test_phase2_bicycle.py` |
| 3 | 鹈鹕：长喙、喉囊、眼睛、羽毛层次、翅膀扶车把、双腿（IK）脚蹼踩在脚踏上 | 1 | `tests/test_phase3_pelican.py` |
| 4 | 动画：车轮顺时针、曲柄带动双腿连贯圆周蹬踏、云/浪/公路虚线移动、无打滑 | 3 | `tests/test_phase4_animation.py` |
| 5 | 视觉打磨：渐变、阴影、高光、性能、截图验收 | 4 | `tests/test_phase5_polish.py` |

运行：`python -m pytest tests/test_phaseN_*.py -q`（使用 Playwright 自带 Chromium，headless）。

## 文件

- 实现：仓库根目录 `pelican-bicycle.html`（单文件，无任何外部资源：无 `<img>`、无 `<link>`、无 `<script src>`、无 `@import`、无 `http(s)://` 资源引用；`xmlns` 命名空间 URI 除外）。
- 根 SVG：`<svg id="scene" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid meet">`。

## 坐标约定

- 所有坐标均为 SVG 用户坐标（viewBox 0 0 1200 800），y 向下。
- 角度为弧度；在屏幕坐标中**角度增大 = 顺时针**。
- **元素"原点"(origin)**：某元素本地坐标 (0,0) 在根 SVG 用户坐标中的位置，测试统一这样计算：
  ```js
  (sel) => { const el = document.querySelector(sel), svg = document.getElementById('scene');
    const m = svg.getScreenCTM().inverse().multiply(el.getScreenCTM());
    return { x: m.e, y: m.f, angle: Math.atan2(m.b, m.a) }; }
  ```
  `angle` 为该元素本地 x 轴在用户坐标中的方向。

## JS API：`window.pelicanScene`

```js
pelicanScene.geometry = {
  viewBox: [0, 0, 1200, 800],
  roadY: 690,                 // 轮胎与路面接触线
  wheelRadius: 105,           // 轮胎外缘半径
  rearHub:  {x: 415, y: 585},
  frontHub: {x: 800, y: 585},
  bb:       {x: 580, y: 600}, // 五通（牙盘中心）
  seatTop:  {x: 545, y: 420}, // 座管顶端
  headTop:  {x: 740, y: 430}, // 头管上端
  headBottom: {x: 752, y: 470},
  saddleTop: {x: 536, y: 382},// 车座顶面中心
  gripNear: {x: 700, y: 388}, // 近侧车把握把中心
  gripFar:  {x: 712, y: 381}, // 远侧车把握把中心
  crankLength: 38,
  chainringRadius: 26,
  cogRadius: 11,
  hip: {x: 544, y: 366},      // 两腿髋关节（近/远相同）
  thighLength: 132,
  shinLength: 140,
  ankleOffset: {x: -4, y: -13}, // 踝关节 = 脚踏中心 + ankleOffset
  crankPeriod: 2.4,           // 曲柄转一圈的秒数
  dashPeriod: 160             // 公路虚线图案周期(px)
};
pelicanScene.getState() => {
  t,                // 当前时间(秒)
  crankAngle,       // 近侧曲柄角 = 2π·t/crankPeriod（随 t 单调增大）
  wheelAngle,       // = crankAngle · chainringRadius / cogRadius
  roadOffset,       // 路面已行进距离 = wheelAngle · wheelRadius（无打滑）
  pedals: { near:{x,y}, far:{x,y} }, // near = bb + crankLength·(cos a, sin a)；far 用 a+π
  legs: { near:{hip:{x,y}, knee:{x,y}, ankle:{x,y}}, far:{...} }
};
pelicanScene.pause(); pelicanScene.play(); pelicanScene.isPaused();
pelicanScene.setTime(seconds); // 同步渲染该时刻的所有 JS 驱动部件（车轮、曲柄、脚踏、腿、路面虚线）
```

腿部 IK：膝盖位于 hip→ankle 连线的**前方**（+x 一侧，即车头方向），|hip-knee| = thighLength，|knee-ankle| = shinLength。

## DOM 契约（id / class）

### 阶段 1 背景
- `#sky`、`#sun`、`#sea`、`#road`
- `.cloud`：≥3 个 `<g>`，CSS 动画，线性向左（-x）缓慢漂移，`animation-duration` ≥ 20s
- `.wave`：≥2 个，CSS 动画（位移变化）
- `#road-dashes`：`<g>`，含 ≥5 个 `.dash`；由 JS 平移，原点 x = −(roadOffset mod dashPeriod)（±1px）

### 阶段 2 自行车
- `#bicycle` 组
- `#wheel-rear` / `#wheel-front`：原点 = 对应轮毂中心；内含 `.tire`（`<circle>`，r + stroke-width/2 = wheelRadius ±1）、`.hub`、≥16 个 `.spoke`
- `#wheel-rear-rot` / `#wheel-front-rot`：原点 = 轮毂中心，`angle` ≡ wheelAngle (mod 2π)
- 车架管（`<line>` 或 `<path>`，测试用 `getPointAtLength(0)` 与 `getPointAtLength(getTotalLength())` 并经 CTM 转换，端点误差 ≤1.5px，方向不限）：
  - `#tube-seat` bb↔seatTop；`#tube-top` seatTop↔headTop；`#tube-down` headBottom↔bb；`#tube-head` headTop↔headBottom
  - `#stay-chain` bb↔rearHub；`#stay-seat` seatTop↔rearHub；`#fork` headBottom↔frontHub
- `#seatpost`：一端 = seatTop，另一端距 saddleTop ≤ 12px；`#saddle` 原点 = saddleTop
- `#stem`：一端 = headTop；`#handlebar-near`：一端距 `#stem` 另一端 ≤ 2px，另一端 = gripNear；`#handlebar-far` 同理到 gripFar
- `#grip-near` / `#grip-far` 原点 = gripNear / gripFar
- `#chainring`：圆心 = bb，半径 = chainringRadius ±1（圆形元素，取 cx/cy/r 经 CTM 或 getBBox）
- `#cog`：圆心 = rearHub，半径 = cogRadius ±1
- `#chain`：闭合路径；采样点到 bb 的最小距离 ≈ chainringRadius（±2.5），到 rearHub 的最小距离 ≈ cogRadius（±2.5）；最大 x ≈ bb.x+chainringRadius（±3），最小 x ≈ rearHub.x−cogRadius（±3）
- `#crank-rot`：原点 = bb，angle ≡ crankAngle
- `#pedal-near` / `#pedal-far`：原点 = 对应脚踏中心，angle ≈ 0（脚踏保持水平，±0.05rad）
- 几何约束：两轮不重叠；轮胎底部 = roadY；脚踏扫掠圆（crankLength+12）不与后轮相交；脚踏扫掠圆+脚长45 不与前轮相交

### 阶段 3 鹈鹕
- `#pelican` 组（前景层：身体、颈、头、近侧翅膀与腿）；`#pelican-back` 组（远侧层，绘制在 `#bicycle` 之前以正确被车架遮挡：远侧翅膀、远侧腿脚）。下列部件位于二者之一即可；
- `#head`、`#beak`（bbox 宽 ≥ 2.2 × `#head` bbox 宽）、`#pouch`（bbox 高 ≥ 25）、`#eye`、`#eye-highlight`
- `.feather` ≥ 15 个（羽毛层次）
- `#wing-near` / `#wing-far`；`#wing-near-tip` 原点距 `#grip-near` 原点 ≤ 8px；`#wing-far-tip` 原点距 `#grip-far` 原点 ≤ 8px
- `#leg-near-thigh` 原点 = hip，angle 指向 knee（原点 + thighLength·(cos,sin) = knee，±1.5px）
- `#leg-near-shin` 原点 = knee，angle 指向 ankle（±1.5px）
- `#foot-near` 原点 = 近侧脚踏中心（±1.5px）；far 同理（`#leg-far-thigh`、`#leg-far-shin`、`#foot-far`）
- 鹈鹕各部件 bbox 不超出 viewBox

### 阶段 4 动画
- 车轮、曲柄、腿、路面虚线由 JS（requestAnimationFrame）驱动；云、浪由 CSS 动画驱动
- 加载后默认播放；`play()` 后真实时间流逝 → `t` 增加

### 阶段 5 视觉
- 渐变（linearGradient + radialGradient）≥ 6；含阴影（`.shadow` ≥ 2 或 `<filter>`）；`.highlight` ≥ 4
- 文件 < 200KB；运行中无 console error
